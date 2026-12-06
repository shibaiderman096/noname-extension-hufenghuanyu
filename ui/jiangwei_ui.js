/**
 * 命姜维 · 继志/九伐 UI（只读 UI 层，不改任何技能逻辑）
 *
 * 做了什么：武将牌右侧竖立进度条（与武将牌同高，9 格，从下往上填充）：
 *  - 继志期（未觉醒）：旗帜图标 + 「志」进度，9 枚时金光提示准备阶段觉醒
 *  - 觉醒获得九伐后：火焰图标 + 「九伐」进度，9 枚时金光（势力变魏 + 获得绝计/困奋）
 *  - 颜色随数值动态变化：1-3 红、4-6 橙、7-8 金、9 强金光；使命失败后自动隐藏
 *
 * 刷新钩子：addMark/clearMark/removeMark（志/九伐标记变动）+ addSkill/removeSkill
 * （九伐获得）+ useSkill（防抖兜底）。
 *
 * 不会做的事：不改 skill.js，不触发/拦截任何事件，不写入 storage。
 */
import { lib, game, ui, get, ai, _status } from "noname";

const KEY = "_hfhyJwUI";
const STYLE_ID = "hfhy-jw-ui-style";
const JW_ZHI = "hfhy_jizhi";
const JW_JIUFA = "hfhy_jiufa";

// 图标：令旗（志）/ 火焰（九伐）
const ICON_ZHI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M6 21 V3"/><path d="M6 4 H18 L15 8 L18 12 H6"/></svg>';
const ICON_JIUFA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M12 2.5 C 15 6.5 19 9 19 13.5 A 7 7 0 0 1 5 13.5 C 5 10.5 6.8 8.6 8.4 6.6 C 9.6 8.8 11.2 9.4 12.1 7.8 C 12.9 6.4 12.6 4.4 12 2.5 Z"/></svg>';

const CSS = `
/* 武将牌右侧：竖立进度条（与武将牌同高，9 格），颜色随数值变化 */
.hfhy-jw-bar{
    position:absolute; right:-14px; top:0; bottom:0;
    display:none; flex-direction:column; align-items:center; gap:3px;
    padding:4px 2px; border-radius:7px;
    background:rgba(0,0,0,.66);
    box-shadow:0 0 0 1px rgba(255,255,255,.12), 0 1px 4px rgba(0,0,0,.6);
    pointer-events:none; z-index:20;
}
.hfhy-jw-bar svg{ width:12px; height:12px; display:block; color:#c9b98a; flex-shrink:0; transition:color .2s; }
/* 平滑进度轨道：单一连续填充，非分格 */
.hfhy-jw-bar .track{
    flex:1; width:9px; border-radius:5px;
    background:rgba(255,255,255,.1);
    border:1px solid rgba(255,255,255,.2);
    overflow:hidden;
    display:flex; flex-direction:column; justify-content:flex-end;
}
.hfhy-jw-bar .fill{
    width:100%; height:0%;
    border-radius:5px;
    background:#ff6b5c; box-shadow:0 0 4px rgba(255,107,92,.5);
    transition:height .35s cubic-bezier(.3,.8,.3,1), background .3s, box-shadow .3s;
}
.hfhy-jw-bar .y{ font-size:10px; font-weight:bold; font-style:normal; color:#c9b98a; transition:color .2s; }
/* 1-3：红（默认即红） */
/* 4-6：橙 */
.hfhy-jw-bar[data-lv="2"] .fill{
    background:linear-gradient(180deg, #ffcf5e, #ff9a3d); box-shadow:0 0 5px rgba(255,177,74,.6);
}
/* 7-8：金 */
.hfhy-jw-bar[data-lv="3"] .fill{
    background:linear-gradient(180deg, #ffe08a, #e8a02e); box-shadow:0 0 6px rgba(255,190,60,.75);
}
/* 9：满槽强金光（可觉醒 / 可变魏） */
.hfhy-jw-bar[data-lv="4"] .fill{
    background:linear-gradient(180deg, #fff3c4, #ffcf5e); box-shadow:0 0 9px rgba(255,200,80,1);
}
.hfhy-jw-bar[data-lv="4"] svg{ color:#ffd766; }
.hfhy-jw-bar[data-lv="4"] .y{ color:#ffe9b0; text-shadow:0 0 4px rgba(255,190,60,.9); }
.player.dead > .hfhy-jw-bar{ display:none !important; }
`;

function ensureStyle() {
    if (!document.getElementById(STYLE_ID)) {
        const style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = CSS;
        document.head.appendChild(style);
    }
}

/** 使命技是否已觉醒（成功/失败都算） */
function isAwakened(player, skill) {
    try {
        if (player.awakenedSkills && typeof player.awakenedSkills.has == "function" && player.awakenedSkills.has(skill)) return true;
        if (player.storage && player.storage[skill] === true) return true;
    } catch (e) {}
    return false;
}

/** 确保右侧进度条存在 */
function ensureUI(player) {
    let c = player[KEY];
    if (!c || !c.bar || !c.bar.isConnected) {
        if (c && c.bar) c.bar.remove();
        const bar = document.createElement("div");
        bar.className = "hfhy-jw-bar";
        bar.dataset.lv = "0";
        bar.innerHTML = ICON_ZHI + '<span class="track"><span class="fill"></span></span><b class="y">0</b>';
        player.appendChild(bar);
        c = player[KEY] = {
            bar,
            icon: bar.querySelector("svg"),
            fill: bar.querySelector(".fill"),
            y: bar.querySelector(".y"),
        };
    }
    return c;
}

function sync(player) {
    try {
        if (!player || typeof player.hasSkill != "function") return;
        const hasJiufa = player.hasSkill(JW_JIUFA);
        const missionActive = player.hasSkill(JW_ZHI) && !isAwakened(player, JW_ZHI);
        if (!hasJiufa && !missionActive) {
            const old = player[KEY];
            if (old) {
                old.bar.remove();
                player[KEY] = null;
            }
            return;
        }
        const c = ensureUI(player);
        const isJiufa = hasJiufa;
        const count = Math.min(9, player.countMark(isJiufa ? JW_JIUFA : JW_ZHI));
        c.icon.outerHTML = isJiufa ? ICON_JIUFA : ICON_ZHI;
        // outerHTML 替换后重新引用图标节点
        c.icon = c.bar.querySelector("svg");
        c.bar.title = isJiufa
            ? "九伐：攒满 9 枚变势力为魏并获得〖绝计〗〖困奋〗"
            : "继志：攒满 9 枚“志”，准备阶段觉醒获得〖九伐〗";
        c.fill.style.height = (count / 9 * 100).toFixed(1) + "%";
        if (c.y.textContent !== String(count)) c.y.textContent = String(count);
        c.bar.dataset.lv = String(count >= 9 ? 4 : Math.ceil(count / 3));
        c.bar.style.display = "flex";
    } catch (e) {
        console.error("[继志UI]", e);
    }
}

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
    if (typeof orig !== "function" || orig._hfhyJw) return;
    const wrapped = function (...args) {
        const result = orig.apply(this, args);
        try {
            after(this, args);
        } catch (e) {
            console.error("[继志UI]", e);
        }
        return result;
    };
    wrapped._hfhyJw = true;
    target[name] = wrapped;
}

/** 在 extension 的 precontent 里调用一次 */
export function initJiangweiUI() {
    ensureStyle();
    // 新版 lib.element.Player 是 class，旧版是 lib.element.player 对象，两个都尝试
    const targets = new Set([lib.element && lib.element.Player && lib.element.Player.prototype, lib.element && lib.element.player].filter(Boolean));
    for (const target of targets) {
        // 标记变动：志（用杀/被杀指定/开场赠送）/ 九伐（发动/濒死补两枚）
        for (const method of ["addMark", "clearMark", "removeMark"]) {
            wrap(target, method, (player, args) => {
                if (args[0] === JW_ZHI || args[0] === JW_JIUFA) scheduleSync(player);
            });
        }
        // 觉醒获得九伐 / 使命失败失去
        for (const method of ["addSkill", "removeSkill"]) {
            wrap(target, method, (player, args) => {
                if (args[0] === JW_JIUFA || args[0] === JW_ZHI) scheduleSync(player);
            });
        }
        // 兜底：九伐发动 / 觉醒 / 势力变更
        wrap(target, "useSkill", () => scheduleSyncAll());
        wrap(target, "awakenSkill", (player, args) => {
            if (args[0] === JW_ZHI) scheduleSync(player);
        });
    }
}
