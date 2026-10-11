/**
 * 勇黄月英 · 天工/巧思 UI（只读 UI 层，不改任何技能逻辑）
 *
 * 做了什么：
 *  - 天工：出牌阶段武将牌上沿显示三类型槽（基/锦/装）——所选类型金色带“摸”角标
 *    （使用摸牌），其余类型带“∞”角标（无距离限制）；本阶段已用过的类型转实心，
 *    提示“三种类型全用 → 结束阶段赠装备”的进度。随 hfhy_tiangong_effect 临时技自动消失。
 *  - 巧思：出牌阶段显示本阶段已复用的牌名 chips（storage.hfhy_qiaosi_used），
 *    换玩家回合自动收起。
 *  - 刷新钩子：markSkill/unmarkSkill/removeSkill（天工临时技）+ useCard 后（storage 推进）
 *
 * 不会做的事：不改 skill.js，不触发/拦截任何事件，不写入 storage。
 */
import { lib, game, ui, get, ai, _status } from "noname";

const KEY = "_hfhyHyyUI";
const STYLE_ID = "hfhy-hyy-ui-style";
const TG_SKILL = "hfhy_tiangong";
const TG_EFFECT = "hfhy_tiangong_effect";
const QS_SKILL = "hfhy_qiaosi";
const TYPES = [["basic", "基"], ["trick", "锦"], ["equip", "装"]];

const CSS = `
/* 天工行：悬浮在武将牌上方 */
.hfhy-hyy-row{
    position:absolute; left:50%; transform:translateX(-50%);
    display:none; align-items:center; gap:3px;
    padding:1px 5px; border-radius:999px;
    background:rgba(0,0,0,.66);
    box-shadow:0 0 0 1px rgba(255,255,255,.12), 0 1px 4px rgba(0,0,0,.6);
    pointer-events:none; z-index:20; white-space:nowrap;
}
.hfhy-hyy-tg{ top:-25px; }
/* 巧思行：贴在武将牌表面（牌顶内侧居中），牌名过多时在牌内换行 */
.hfhy-hyy-qs{ top:5px; max-width:96%; }
.hfhy-hyy-lab{ color:#b9a06a; font-size:10px; font-weight:bold; }
/* 天工类型槽 */
.hfhy-hyy-type{
    position:relative; min-width:15px; height:16px; line-height:15px; text-align:center;
    margin-top:6px; padding:0 3px; border-radius:4px; font-size:11px; font-weight:bold; font-style:normal;
    color:#8fa3b8; border:1px solid rgba(110,150,190,.45); background:transparent;
    transition:background .2s, color .2s;
}
.hfhy-hyy-type.used{ background:rgba(70,100,140,.6); color:#dceaff; }
.hfhy-hyy-type.chosen{
    color:#ffd766; border-color:rgba(255,205,90,.8); background:rgba(64,46,10,.7);
    box-shadow:0 0 5px rgba(255,190,60,.45);
}
.hfhy-hyy-type .b{
    position:absolute; right:-6px; top:-7px;
    font-size:8px; line-height:1; font-style:normal; font-weight:bold;
    color:#8fc4ff; text-shadow:0 0 3px rgba(0,0,0,.9), 0 0 4px rgba(90,160,255,.9);
}
.hfhy-hyy-type.chosen .b{
    color:#ffd766; text-shadow:0 0 3px rgba(0,0,0,.9), 0 0 4px rgba(255,190,60,.9);
}
/* 巧思牌名 chips */
.hfhy-hyy-name{
    height:16px; line-height:15px; padding:0 6px; border-radius:8px;
    font-size:10px; font-weight:bold; color:#ffe9b0;
    background:rgba(64,46,10,.7); border:1px solid rgba(255,205,90,.55);
    animation:hfhy-hyy-pop .3s cubic-bezier(.2,1.4,.4,1);
}
@keyframes hfhy-hyy-pop{ from{ transform:scale(.4); opacity:0; } to{ transform:scale(1); opacity:1; } }
.player.dead > .hfhy-hyy-row{ display:none !important; }
`;

function ensureStyle() {
    if (!document.getElementById(STYLE_ID)) {
        const style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = CSS;
        document.head.appendChild(style);
    }
}

/** 确保两行元素存在：天工行悬浮牌上方，巧思行贴在牌表面 */
function ensureUI(player) {
    let c = player[KEY];
    if (!c || !c.tg || !c.tg.isConnected || !c.qs || !c.qs.isConnected) {
        if (c) {
            if (c.tg) c.tg.remove();
            if (c.qs) c.qs.remove();
        }
        const tg = document.createElement("div");
        tg.className = "hfhy-hyy-row hfhy-hyy-tg";
        const tgLab = document.createElement("span");
        tgLab.className = "hfhy-hyy-lab";
        tgLab.textContent = "工";
        tg.appendChild(tgLab);
        const slots = {};
        for (const [t, ch] of TYPES) {
            const s = document.createElement("span");
            s.className = "hfhy-hyy-type";
            s.innerHTML = ch + '<i class="b"></i>';
            tg.appendChild(s);
            slots[t] = s;
        }
        const qs = document.createElement("div");
        qs.className = "hfhy-hyy-row hfhy-hyy-qs";
        const qsLab = document.createElement("span");
        qsLab.className = "hfhy-hyy-lab";
        qsLab.textContent = "巧";
        const namesBox = document.createElement("span");
        namesBox.className = "hfhy-hyy-names";
        namesBox.style.cssText = "display:flex;gap:3px;align-items:center;flex-wrap:wrap;justify-content:center;";
        qs.appendChild(qsLab);
        qs.appendChild(namesBox);
        player.appendChild(tg);
        player.appendChild(qs);
        c = player[KEY] = { tg, qs, slots, namesBox };
    }
    return c;
}

function sync(player) {
    try {
        if (!player || typeof player.hasSkill != "function") return;
        const hasTg = player.hasSkill(TG_SKILL);
        const hasQs = player.hasSkill(QS_SKILL);
        if (!hasTg && !hasQs) {
            const old = player[KEY];
            if (old) {
                if (old.tg) old.tg.remove();
                if (old.qs) old.qs.remove();
                player[KEY] = null;
            }
            return;
        }
        const c = ensureUI(player);

        // 天工：所选类型（摸牌）金色；其余类型（无距离限制）蓝∞；已用类型实心
        const tgActive = hasTg && player.hasSkill(TG_EFFECT) && !!player.storage.hfhy_tiangong_type;
        const usedTypes = Array.isArray(player.storage.hfhy_tiangong_types) ? player.storage.hfhy_tiangong_types : [];
        c.tg.style.display = tgActive ? "flex" : "none";
        if (tgActive) {
            for (const [t] of TYPES) {
                const s = c.slots[t];
                const chosen = player.storage.hfhy_tiangong_type == t;
                const used = usedTypes.includes(t);
                s.classList.toggle("chosen", chosen);
                s.classList.toggle("used", used && !chosen);
                s.querySelector(".b").textContent = chosen ? "摸" : "∞";
            }
        }

        // 巧思：本阶段已复用的牌名（换玩家回合自动收起）
        const qsNames = Array.isArray(player.storage.hfhy_qiaosi_used) ? player.storage.hfhy_qiaosi_used : [];
        const qsActive = hasQs && _status.currentPhase == player && qsNames.length > 0;
        c.qs.style.display = qsActive ? "flex" : "none";
        if (qsActive) {
            const html = qsNames.map(n => '<span class="hfhy-hyy-name">' + get.translation(n) + "</span>").join("");
            if (c.namesBox.dataset.h !== html) {
                c.namesBox.dataset.h = html;
                c.namesBox.innerHTML = html;
            }
        }
    } catch (e) {
        console.error("[黄月英UI]", e);
    }
}

/** 全场已挂 UI 的玩家统一刷新（useCard 后调用，覆盖回合切换时旧 chips 收起） */
let syncTimer = 0;
function scheduleSyncAll() {
    if (syncTimer) return;
    syncTimer = setTimeout(() => {
        syncTimer = 0;
        for (const p of (game.players || []).concat(game.dead || [])) {
            if (p && p[KEY]) sync(p);
        }
    }, 30);
}

function scheduleSync(player) {
    setTimeout(() => sync(player), 30);
}

function wrap(target, name, after) {
    const orig = target[name];
    if (typeof orig !== "function" || orig._hfhyHyy) return;
    const wrapped = function (...args) {
        const result = orig.apply(this, args);
        try {
            after(this, args);
        } catch (e) {
            console.error("[黄月英UI]", e);
        }
        return result;
    };
    wrapped._hfhyHyy = true;
    target[name] = wrapped;
}

/** 在 extension 的 precontent 里调用一次 */
export function initHuangyueyingUI() {
    ensureStyle();
    // 新版 lib.element.Player 是 class，旧版是 lib.element.player 对象，两个都尝试
    const targets = new Set([lib.element && lib.element.Player && lib.element.Player.prototype, lib.element && lib.element.player].filter(Boolean));
    for (const target of targets) {
        // 天工临时技的挂/卸 → 行的显隐与类型刷新
        wrap(target, "markSkill", (player, args) => {
            if (args[0] === TG_EFFECT) scheduleSync(player);
        });
        wrap(target, "unmarkSkill", (player, args) => {
            if (args[0] === TG_EFFECT) scheduleSync(player);
        });
        wrap(target, "removeSkill", (player, args) => {
            const n = args[0];
            if (n === TG_EFFECT || (Array.isArray(n) && n.includes(TG_EFFECT))) scheduleSync(player);
        });
        // 用牌后 storage 推进（天工类型进度 / 巧思牌名），并兜底刷新全场
        wrap(target, "useCard", () => scheduleSyncAll());
    }
}
