/**
 * 狂夏侯渊 · 神速 UI（只读 UI 层，不改任何技能逻辑）
 *
 * 做了什么：武将牌上方一行四个阶段槽「判 / 摸 / 出 / 弃」：
 *  - 默认灰色；本轮内跳过对应阶段后点亮（金色实心 + 发光）
 *  - 数据源 storage.hfhy_shensu_skipped（每轮开始由技能自行清空，UI 同步熄灭）
 *
 * 刷新钩子：game.log（技能 content 里有播报，覆盖最全）+ useCard（视为牌结算）
 * + Player.update（护甲/翻面变动），全部防抖合并刷新。
 *
 * 不会做的事：不改 skill.js，不触发/拦截任何事件，不写入 storage。
 */
import { lib, game, ui, get, ai, _status } from "noname";

const KEY = "_hfhySsUI";
const STYLE_ID = "hfhy-ss-ui-style";
const SKILL = "hfhy_shensu";
const PHASES = [["phaseJudge", "判"], ["phaseDraw", "摸"], ["phaseUse", "出"], ["phaseDiscard", "弃"]];

const CSS = `
.hfhy-ss-ui{
    position:absolute; left:50%; top:-25px; transform:translateX(-50%);
    display:none; align-items:center; gap:3px;
    padding:1px 5px; border-radius:999px;
    background:rgba(0,0,0,.66);
    box-shadow:0 0 0 1px rgba(255,255,255,.12), 0 1px 4px rgba(0,0,0,.6);
    pointer-events:none; z-index:20; white-space:nowrap;
}
.hfhy-ss-ui .lab{ color:#b9a06a; font-size:10px; font-weight:bold; }
.hfhy-ss-ui .ph{
    min-width:15px; height:16px; line-height:15px; text-align:center;
    padding:0 3px; border-radius:4px; font-size:11px; font-weight:bold;
    color:#5d6673; border:1px solid rgba(130,140,155,.4); background:rgba(255,255,255,.05);
    transition:color .25s, background .25s, border-color .25s, box-shadow .25s;
}
.hfhy-ss-ui .ph.on{
    color:#3a2c08; border-color:rgba(255,205,90,.85);
    background:linear-gradient(180deg, #ffcf5e, #e8a02e);
    box-shadow:0 0 6px rgba(255,190,60,.7);
}
.player.dead > .hfhy-ss-ui{ display:none !important; }
`;

function ensureStyle() {
    if (!document.getElementById(STYLE_ID)) {
        const style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = CSS;
        document.head.appendChild(style);
    }
}

/** 确保阶段槽行存在（武将牌上方） */
function ensureUI(player) {
    let c = player[KEY];
    if (!c || !c.el || !c.el.isConnected) {
        if (c && c.el) c.el.remove();
        const el = document.createElement("div");
        el.className = "hfhy-ss-ui";
        const lab = document.createElement("span");
        lab.className = "lab";
        lab.textContent = "速";
        el.appendChild(lab);
        const slots = {};
        for (const [ph, ch] of PHASES) {
            const s = document.createElement("span");
            s.className = "ph";
            s.textContent = ch;
            s.title = { phaseJudge: "判定", phaseDraw: "摸牌", phaseUse: "出牌", phaseDiscard: "弃牌" }[ph] + "阶段：跳过后点亮";
            el.appendChild(s);
            slots[ph] = s;
        }
        player.appendChild(el);
        c = player[KEY] = { el, slots };
    }
    return c;
}

function sync(player) {
    try {
        if (!player || typeof player.hasSkill != "function") return;
        if (!player.hasSkill(SKILL)) {
            const old = player[KEY];
            if (old) {
                old.el.remove();
                player[KEY] = null;
            }
            return;
        }
        const c = ensureUI(player);
        const skipped = Array.isArray(player.storage.hfhy_shensu_skipped) ? player.storage.hfhy_shensu_skipped : [];
        for (const [ph] of PHASES) {
            c.slots[ph].classList.toggle("on", skipped.includes(ph));
        }
        c.el.style.display = "flex";
    } catch (e) {
        console.error("[神速UI]", e);
    }
}

let syncTimer = 0;
function scheduleSyncAll() {
    if (syncTimer) return;
    syncTimer = setTimeout(() => {
        syncTimer = 0;
        for (const p of (game.players || []).concat(game.dead || [])) {
            sync(p);
        }
    }, 30);
}

function wrap(target, name, after) {
    const orig = target[name];
    if (typeof orig !== "function" || orig._hfhySs) return;
    const wrapped = function (...args) {
        const result = orig.apply(this, args);
        try {
            after(this, args);
        } catch (e) {
            console.error("[神速UI]", e);
        }
        return result;
    };
    wrapped._hfhySs = true;
    target[name] = wrapped;
}

/** 在 extension 的 precontent 里调用一次 */
export function initXiahouyuanUI() {
    ensureStyle();
    // 新版 lib.element.Player 是 class，旧版是 lib.element.player 对象，两个都尝试
    const targets = new Set([lib.element && lib.element.Player && lib.element.Player.prototype, lib.element && lib.element.player].filter(Boolean));
    for (const target of targets) {
        // 视为牌结算 / 护甲与翻面引起的 UI 刷新
        wrap(target, "useCard", () => scheduleSyncAll());
        wrap(target, "update", player => scheduleSyncAll());
    }
    // 技能 content 里的 game.log 播报（"跳过了X阶段"）是最即时的存储变更信号
    if (typeof game.log === "function") {
        wrap(game, "log", () => scheduleSyncAll());
    }
}
