/**
 * 狂吕布 · 无双/逞凶/恃勇 UI（只读 UI 层，不改任何技能逻辑）
 *
 * 做了什么：
 *  - 武将牌上方：两个图标徽标（图案代替文字）
 *      · 交叉双刃 + X：本轮发动无双的次数（= 无双的 X 值，每轮清零）
 *      · 长剑 + N：此阶段还可发动逞凶的次数（视为牌剩余次数 = 1 + 无双背水加成 − 已用）
 *  - 武将牌左侧：竖立的「勇」进度条（盾形图标 + 3 格，恃勇需 ≥3 枚），
 *    颜色随数值动态变化：1=红 2=橙 3=金光
 *
 * 刷新钩子：addMark/clearMark/removeMark（无双/勇标记变动）+ useSkill（逞凶/恃勇使用后）
 *
 * 不会做的事：不改 skill.js，不触发/拦截任何事件，不写入 storage。
 */
import { lib, game, ui, get, ai, _status } from "noname";
import { showHalberdFx } from "./lvbu_halberd_fx.js";

const KEY = "_hfhyLvbuUI";
const STYLE_ID = "hfhy-lb-ui-style";
const WS = "hfhy_wushuang";
const CX = "hfhy_chengxiong";
const SY = "hfhy_shiyong";

// 图标：交叉双刃（无双）/ 长剑（逞凶）/ 盾（勇）
const ICON_WS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">' +
    '<path d="M4.5 4.5 L19.5 19.5 M19.5 4.5 L4.5 19.5"/>' +
    '<path d="M3.2 8.2 L8.2 3.2 M20.8 8.2 L15.8 3.2" stroke-width="1.6"/></svg>';
const ICON_CX = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M12 2 L15.5 9 L15.5 15 L8.5 15 L8.5 9 Z"/>' +
    '<path d="M6 15 H18"/><path d="M12 15 V21"/><path d="M9.8 21 H14.2"/></svg>';
const ICON_SY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">' +
    '<path d="M12 2.5 L20 5.5 V11 C20 16 16.5 19.8 12 21.5 C7.5 19.8 4 16 4 11 V5.5 Z"/></svg>';

const CSS = `
/* 武将牌上方：无双 X / 逞凶 N 图标徽标 */
.hfhy-lb-ui{
    position:absolute; left:50%; top:-25px; transform:translateX(-50%);
    display:none; align-items:center; gap:6px;
    padding:1px 6px; border-radius:999px;
    background:rgba(0,0,0,.66);
    box-shadow:0 0 0 1px rgba(255,255,255,.12), 0 1px 4px rgba(0,0,0,.6);
    pointer-events:none; z-index:20; white-space:nowrap;
}
.hfhy-lb-ui .g{ display:flex; align-items:center; gap:2px; }
.hfhy-lb-ui .g svg{ width:12px; height:12px; display:block; color:#c9b98a; }
.hfhy-lb-ui .v{ font-size:12px; font-weight:bold; font-style:normal; color:#ffd766; min-width:8px; text-align:center; }
.hfhy-lb-ui .v.dim{ color:#8a7a56; }
/* 武将牌右侧：竖立勇进度条（与武将牌同高），颜色随数值变化 */
.hfhy-lb-bar{
    position:absolute; right:-14px; top:0; bottom:0;
    display:none; flex-direction:column; align-items:center; gap:3px;
    padding:4px 2px; border-radius:7px;
    background:rgba(0,0,0,.66);
    box-shadow:0 0 0 1px rgba(255,255,255,.12), 0 1px 4px rgba(0,0,0,.6);
    pointer-events:none; z-index:20;
}
.hfhy-lb-bar svg{ width:12px; height:12px; display:block; color:#c9b98a; transition:color .2s; flex-shrink:0; }
.hfhy-lb-bar .segs{ flex:1; display:flex; flex-direction:column-reverse; gap:2px; width:10px; }
.hfhy-lb-bar .segs i{
    flex:1; min-height:6px; width:10px; border-radius:2px; font-style:normal;
    background:rgba(255,255,255,.14); border:1px solid rgba(255,255,255,.2);
    transition:background .2s, box-shadow .2s, border-color .2s;
}
.hfhy-lb-bar .y{ font-size:10px; font-weight:bold; font-style:normal; color:#c9b98a; transition:color .2s; flex-shrink:0; }
/* 1 枚：红 */
.hfhy-lb-bar[data-lv="1"] .segs i.on{
    background:#ff6b5c; border-color:rgba(255,120,100,.8); box-shadow:0 0 4px rgba(255,107,92,.55);
}
/* 2 枚：橙 */
.hfhy-lb-bar[data-lv="2"] .segs i.on{
    background:#ffb14a; border-color:rgba(255,180,80,.8); box-shadow:0 0 4px rgba(255,177,74,.55);
}
/* 3 枚以上：金光（恃勇可发动） */
.hfhy-lb-bar[data-lv="3"] .segs i.on{
    background:linear-gradient(180deg, #ffe08a, #e8a02e);
    border-color:rgba(255,210,110,.9); box-shadow:0 0 6px rgba(255,190,60,.9);
}
.hfhy-lb-bar[data-lv="3"] svg{ color:#ffd766; }
.hfhy-lb-bar[data-lv="3"] .y{ color:#ffe9b0; text-shadow:0 0 4px rgba(255,190,60,.9); }
.player.dead > .hfhy-lb-ui, .player.dead > .hfhy-lb-bar{ display:none !important; }

.hfhy-lb-halberd{
    position:absolute; inset:0; width:100%; height:100%;
    display:block; pointer-events:none; z-index:60;
}

/* ---- 逞凶伤害：受击者武将牌劈砍特效 ---- */
.hfhy-lb-slash{
    position:absolute; inset:0; border-radius:8px; overflow:hidden;
    pointer-events:none; z-index:30;
    animation:hfhy-lb-slife 900ms linear forwards;
}
.hfhy-lb-slash::before{
    content:""; position:absolute; left:-20%; top:38%; width:140%; height:6px; border-radius:3px;
    background:linear-gradient(90deg, transparent, #fff 40%, #ff6b5c 60%, transparent);
    box-shadow:0 0 12px rgba(255,80,60,.9);
    transform:rotate(-28deg) translateX(-95%);
    opacity:0;
    animation:hfhy-lb-slashmove .42s cubic-bezier(.3,.6,.3,1) forwards;
}
.hfhy-lb-slash::after{
    content:""; position:absolute; inset:0;
    background:linear-gradient(180deg, rgba(255,60,40,.3), rgba(120,0,0,.45));
    opacity:0;
    animation:hfhy-lb-sflash .6s ease-out .12s forwards;
}
@keyframes hfhy-lb-slife{ 0%,80%{ opacity:1; } 100%{ opacity:0; } }
@keyframes hfhy-lb-slashmove{
    from{ transform:rotate(-28deg) translateX(-95%); opacity:0; }
    45%{ opacity:1; }
    to{ transform:rotate(-28deg) translateX(0); opacity:1; }
}
@keyframes hfhy-lb-sflash{ 0%{ opacity:0; } 25%{ opacity:1; } 100%{ opacity:0; } }
`;

function ensureStyle() {
    if (!document.getElementById(STYLE_ID)) {
        const style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = CSS;
        document.head.appendChild(style);
    }
}

/** 确保两块元素存在：上方图标徽标行 + 左侧竖立勇进度条 */
function ensureUI(player) {
    let c = player[KEY];
    if (!c || !c.el || !c.el.isConnected || !c.bar || !c.bar.isConnected) {
        if (c) {
            if (c.el) c.el.remove();
            if (c.bar) c.bar.remove();
        }
        const el = document.createElement("div");
        el.className = "hfhy-lb-ui";
        // 无双 X
        const gx = document.createElement("span");
        gx.className = "g";
        gx.title = "无双：本轮发动次数（X 值，每轮清零）";
        gx.innerHTML = ICON_WS + '<b class="v x">0</b>';
        // 逞凶 N
        const gn = document.createElement("span");
        gn.className = "g";
        gn.title = "逞凶：此阶段还可发动的视为牌次数（背水 +1）";
        gn.innerHTML = ICON_CX + '<b class="v n">1</b>';
        el.appendChild(gx);
        el.appendChild(gn);
        // 勇竖条
        const bar = document.createElement("div");
        bar.className = "hfhy-lb-bar";
        bar.title = "恃勇：攒满 3 枚“勇”可发动";
        bar.innerHTML = ICON_SY + '<span class="segs"><i></i><i></i><i></i></span><b class="y">0</b>';
        player.appendChild(el);
        player.appendChild(bar);
        c = player[KEY] = {
            el,
            x: el.querySelector(".v.x"),
            n: el.querySelector(".v.n"),
            bar,
            segs: Array.from(bar.querySelectorAll(".segs i")),
            y: bar.querySelector(".y"),
        };
    }
    return c;
}

/** 逞凶本回合已用次数：只数视为牌的发动（本体或 _backup），不含 mark 等子技能日志 */
function chengxiongUsed(player) {
    let n = 0;
    try {
        const stat = player.getStat("skill");
        if (stat) {
            n = Math.max(stat[CX] || 0, stat[CX + "_backup"] || 0);
        }
        // 精确匹配：前缀匹配会把 hfhy_chengxiong_mark（伤害得勇日志）误计进来
        const hist = player.getHistory("useSkill", evt => evt.skill === CX || evt.skill === CX + "_backup");
        if (Array.isArray(hist)) n = Math.max(n, hist.length);
    } catch (e) {}
    return n;
}

function sync(player) {
    try {
        if (!player || typeof player.hasSkill != "function") return;
        if (!player.hasSkill(WS)) {
            const old = player[KEY];
            if (old) {
                if (old.el) old.el.remove();
                if (old.bar) old.bar.remove();
                player[KEY] = null;
            }
            return;
        }
        const c = ensureUI(player);

        // 无双 X：本轮无双次数（= 下次无双的 X 值）
        const x = player.countMark(WS);
        if (c.x.textContent !== String(x)) c.x.textContent = String(x);

        // 逞凶 N：此阶段剩余的视为牌次数（1 + 背水加成 - 已用）
        const total = 1 + (player.storage._wushuang_chengxiong_buff || 0);
        const remain = Math.max(0, total - chengxiongUsed(player));
        if (c.n.textContent !== String(remain)) c.n.textContent = String(remain);
        c.n.classList.toggle("dim", remain <= 0);

        // 勇竖条：颜色随数值变化（1 红 / 2 橙 / 3+ 金光）
        const yong = player.countMark(CX);
        const segs = Math.min(3, yong);
        c.segs.forEach((s, i) => s.classList.toggle("on", i < segs));
        if (c.y.textContent !== String(yong)) c.y.textContent = String(yong);
        c.bar.dataset.lv = String(segs);

        c.el.style.display = "flex";
        c.bar.style.display = "flex";
    } catch (e) {
        console.error("[无双UI]", e);
    }
}

let syncTimer = 0;function scheduleSyncAll() {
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

function sweepFromRight(player, table) {
    if (player === game.me || (!game.me && player.dataset?.position === "0")) return true;

    const seat = player.getBoundingClientRect?.();
    const area = table.getBoundingClientRect();
    if (!seat?.width || !area.width) return false;
    const horizontal = seat.left + seat.width / 2 - (area.left + area.width / 2);
    if (Math.abs(horizontal) > area.width * .04) return horizontal > 0;

    // 中线附近的座位按上下半场决定出手方向。
    return seat.top + seat.height / 2 > area.top + area.height / 2;
}

/** 逞凶伤害（得勇）时：受击者武将牌劈砍特效 */
function showSlashFx(victim) {
    if (!victim || typeof victim.querySelector != "function") return;
    if (victim.querySelector(".hfhy-lb-slash")) return;
    const fx = document.createElement("div");
    fx.className = "hfhy-lb-slash";
    victim.appendChild(fx);
    setTimeout(() => fx.remove(), 1000);
}

/** 从当前事件栈取刚被逞凶相关伤害打中的角色（mark 子技能 content 执行中）。
 * 注意：新版 GameEvent 只有 _trigger 属性，没有 .trigger 访问器。 */
function currentDamageVictim() {
    try {
        const evt = _status.event;
        if (!evt || evt.name !== CX + "_mark") return null;
        const dmg = evt._trigger || (typeof evt.getTrigger == "function" ? evt.getTrigger() : null);
        if (dmg && dmg.player) return dmg.player;
    } catch (e) {}
    return null;
}

function wrap(target, name, after) {
    const orig = target[name];
    if (typeof orig !== "function" || orig._hfhyLb) return;
    const wrapped = function (...args) {
        const result = orig.apply(this, args);
        try {
            after(this, args);
        } catch (e) {
            console.error("[无双UI]", e);
        }
        return result;
    };
    wrapped._hfhyLb = true;
    target[name] = wrapped;
}

/** 在 extension 的 precontent 里调用一次 */
export function initLvbuUI() {
    ensureStyle();
    // 新版 lib.element.Player 是 class，旧版是 lib.element.player 对象，两个都尝试
    const targets = new Set([lib.element && lib.element.Player && lib.element.Player.prototype, lib.element && lib.element.player].filter(Boolean));
    for (const target of targets) {
        // 标记变动：无双 X（每轮清零）/ 勇（逞凶伤害获得、恃勇清空）
        for (const method of ["addMark", "clearMark", "removeMark"]) {
            wrap(target, method, (player, args) => {
                if (args[0] === CX) {
                    scheduleSync(player);
                    // 得勇 = 逞凶相关伤害结算：对受击者武将牌播放劈砍特效
                    if (method === "addMark") {
                        const victim = currentDamageVictim();
                        if (victim && victim !== player) showSlashFx(victim);
                    }
                } else if (args[0] === WS) {
                    scheduleSync(player);
                }
            });
        }
        // 技能使用后：逞凶次数消耗 / 恃勇清空勇 / 背水加成变更
        wrap(target, "useSkill", () => scheduleSyncAll());
        // 无双选项一（含背水）：方天画戟横扫特效
        wrap(target, "addTempSkill", (player, args) => {
            if (args[0] !== "hfhy_wushuang_multi") return;
            const host = ui.window || ui.arena || document.body;
            showHalberdFx(host, sweepFromRight(player, ui.arena || host));
        });
    }
}
