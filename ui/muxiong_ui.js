/**
 * 狂黄忠 · 暮雄/定军 UI（只读 UI 层，不改任何技能逻辑）
 *
 * 做了什么：
 *  - 暮雄：在拥有 hfhy_muxiong 的角色武将牌右上角实时显示攻击距离（包装 Player.update 刷新）
 *  - 暮雄：本方选择手牌【杀】的目标时，在可选目标武将牌上显示“无法响应”（其攻击距离<x）
 *    与“加伤”（其体力值≥x）提示，条件同时满足时换行显示（包装 game.Check.processSelection）
 *  - 定军：杀死角色触发额外回合（insertPhase("hfhy_dingjun")）时，被杀武将牌立绘
 *    居中放大，一箭穿心射杀后倒下，浮现『定军』题字（3.2 秒）
 *
 * 不会做的事：不改 skill.js 的技能逻辑，不触发/拦截任何事件，不写入 storage。
 * （skill.js 中 insertPhase 的实参由 "event.name" 修正为真实技能名，属于既有笔误修复）
 */
import { lib, game, ui, get, ai, _status } from "noname";

const SKILL = "hfhy_muxiong";
const DINGJUN_PHASE = "hfhy_dingjun";
const RANGE_KEY = "_hfhyMxRange";
const HINT_KEY = "_hfhyMxHint";
const STYLE_ID = "hfhy-mx-ui-style";
const DJ_FX_MS = 3200; // 定军特效停留时长

// 瞄准镜图标（攻击距离徽标用）
const CROSSHAIR_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">' +
    '<circle cx="12" cy="12" r="7"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5"/>' +
    '<circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/></svg>';

const CSS = `
/* ---- 暮雄：攻击距离徽标（武将牌右上角） ---- */
.hfhy-mx-range{
    position:absolute; right:2px; top:-15px; z-index:20;
    display:flex; align-items:center; gap:2px;
    padding:0 6px; border-radius:9px;
    background:rgba(26,17,4,.8);
    border:1px solid rgba(255,205,90,.55);
    box-shadow:0 1px 3px rgba(0,0,0,.6), 0 0 6px rgba(255,190,60,.28);
    color:#ffd766; font-size:12px; font-weight:bold; line-height:16px; white-space:nowrap;
    pointer-events:none;
    opacity:0; transition:opacity .25s;
}
.hfhy-mx-range.show{ opacity:1; }
.hfhy-mx-range svg{ width:11px; height:11px; display:block; }
.hfhy-mx-range b{ font-size:13px; }
.player.dead > .hfhy-mx-range{ display:none; }

/* ---- 暮雄：选【杀】目标时的提示（目标武将牌上沿，逐行显示） ---- */
.hfhy-mx-hint{
    position:absolute; left:50%; top:-24px; transform:translateX(-50%);
    display:flex; flex-direction:column; align-items:center; gap:2px;
    pointer-events:none; z-index:21; white-space:nowrap;
}
.hfhy-mx-hint span{
    padding:0 6px; border-radius:8px; font-size:12px; font-weight:bold; line-height:18px;
    background:rgba(0,0,0,.74); box-shadow:0 1px 3px rgba(0,0,0,.6);
    animation:hfhy-mx-hintin .25s cubic-bezier(.2,1.4,.4,1);
}
.hfhy-mx-hint .noresp{ color:#7ecbff; border:1px solid rgba(90,170,255,.6); text-shadow:0 0 5px rgba(80,160,255,.85); }
.hfhy-mx-hint .dmgup{ color:#ff8a5c; border:1px solid rgba(255,120,60,.6); text-shadow:0 0 5px rgba(255,110,50,.85); }
@keyframes hfhy-mx-hintin{ from{ transform:scale(.5); opacity:0; } to{ transform:scale(1); opacity:1; } }

/* ---- 定军：屏幕正中特效（金刀斩击 + 标靶被箭射穿 + 『定军』题字） ---- */
.hfhy-dj-fx{
    position:absolute; left:50%; top:50%; width:0; height:0;
    pointer-events:none; z-index:60;
    animation:hfhy-dj-life ${DJ_FX_MS}ms linear forwards;
}
.hfhy-dj-fx > div{ position:absolute; pointer-events:none; }
/* 全屏金色微闪 */
.hfhy-dj-flash{
    left:-2000px; top:-2000px; width:4000px; height:4000px;
    background:radial-gradient(circle at 50% 50%, rgba(255,230,150,.34), rgba(255,150,40,.12) 32%, transparent 62%);
    opacity:0; animation:hfhy-dj-flash .55s ease-out forwards;
}
/* 两道交错刀光 */
.hfhy-dj-slash{
    left:-700px; top:-3px; width:1400px; height:6px; border-radius:3px;
    background:linear-gradient(90deg, transparent, rgba(255,215,120,.15) 15%, #fff 50%, rgba(255,215,120,.15) 85%, transparent);
    box-shadow:0 0 14px rgba(255,200,90,.9), 0 0 40px rgba(255,160,40,.5);
    transform-origin:50% 50%; opacity:0;
}
.hfhy-dj-slash.s1{ --r:-24deg; animation:hfhy-dj-slash .42s cubic-bezier(.15,.75,.3,1) .05s forwards; }
.hfhy-dj-slash.s2{ --r:16deg; left:-600px; width:1200px; animation:hfhy-dj-slash .4s cubic-bezier(.15,.75,.3,1) .22s forwards; }
/* 被击杀武将牌（居中复刻立绘，中箭后倒下） */
.hfhy-dj-victim{
    border-radius:8px; border:2px solid rgba(230,200,140,.55);
    background-size:cover; background-position:center; overflow:hidden;
    box-shadow:0 0 22px rgba(255,150,40,.35), 0 10px 26px rgba(0,0,0,.7);
    transform:scale(.5); opacity:0;
    animation:hfhy-dj-victimin .3s cubic-bezier(.25,1.2,.4,1) .12s forwards, hfhy-dj-tshake .3s linear .84s, hfhy-dj-victimdie .8s ease-in 1.25s forwards;
}
.hfhy-dj-victim::after{
    content:""; position:absolute; inset:0;
    background:linear-gradient(180deg, rgba(0,0,0,.12), rgba(90,0,0,.38));
}
/* 穿靶之箭：从左侧飞入，箭头穿出靶背 */
.hfhy-dj-arrow{
    left:-140px; top:-33px; width:280px; height:6px; border-radius:2px;
    background:linear-gradient(90deg, #7a4a22, #c9985a 30%, #e8c98a 52%, #c9985a 74%, #7a4a22);
    opacity:0;
    animation:hfhy-dj-arrow .4s cubic-bezier(.55,.06,.75,.55) .42s both;
}
.hfhy-dj-arrow::before{
    content:""; position:absolute; right:-16px; top:-6px;
    border-left:18px solid #ffd766; border-top:9px solid transparent; border-bottom:9px solid transparent;
    filter:drop-shadow(0 0 4px rgba(255,200,90,.9));
}
.hfhy-dj-arrow::after{
    content:""; position:absolute; left:-3px; top:-8px; width:24px; height:22px;
    background:linear-gradient(#e8564a,#c0392b);
    clip-path:polygon(0 0, 45% 40%, 100% 42%, 100% 58%, 45% 60%, 0 100%);
}
/* 命中冲击波（以靶心为圆心） */
.hfhy-dj-ring{
    left:-60px; top:-90px; width:120px; height:120px; border-radius:50%;
    border:3px solid rgba(255,205,110,.9);
    box-shadow:0 0 18px rgba(255,190,80,.7), inset 0 0 12px rgba(255,190,80,.5);
    opacity:0; animation:hfhy-dj-ring .9s cubic-bezier(.15,.7,.3,1) .88s forwards;
}
/* 『定军』题字 */
.hfhy-dj-title{
    left:0; top:96px; white-space:nowrap;
    font-size:74px; font-weight:bold; letter-spacing:14px; color:#ffd766;
    font-family:"STKaiti","KaiTi","SimSun",serif;
    text-shadow:0 0 14px rgba(255,190,70,.95), 0 0 30px rgba(255,140,40,.6), 0 3px 4px rgba(0,0,0,.7);
    transform:translateX(-50%) scale(2.4); opacity:0;
    animation:hfhy-dj-title .45s cubic-bezier(.3,1.2,.4,1) .98s forwards;
}
@keyframes hfhy-dj-life{ 0%,88%{ opacity:1; } 100%{ opacity:0; } }
@keyframes hfhy-dj-flash{ 0%{ opacity:0; } 18%{ opacity:1; } 100%{ opacity:0; } }
@keyframes hfhy-dj-slash{
    0%{ transform:rotate(var(--r)) scaleX(.05); opacity:0; }
    25%{ opacity:1; }
    100%{ transform:rotate(var(--r)) scaleX(1); opacity:1; }
}
@keyframes hfhy-dj-victimin{
    from{ transform:scale(.5); opacity:0; }
    70%{ opacity:1; }
    to{ transform:scale(1); opacity:1; }
}
@keyframes hfhy-dj-victimdie{
    to{ transform:scale(.9) rotate(7deg) translateY(34px); opacity:0; filter:grayscale(1) brightness(.45); }
}
@keyframes hfhy-dj-tshake{
    0%,100%{ transform:scale(1) translate(0,0); }
    25%{ transform:scale(1) translate(-5px,2px); }
    50%{ transform:scale(1) translate(4px,-2px); }
    75%{ transform:scale(1) translate(-2px,1px); }
}
@keyframes hfhy-dj-arrow{
    from{ transform:rotate(-6deg) translateX(-680px); opacity:1; }
    to{ transform:rotate(-6deg) translateX(0); opacity:1; }
}
@keyframes hfhy-dj-ring{ 0%{ transform:scale(.15); opacity:.95; } 100%{ transform:scale(4.2); opacity:0; } }
@keyframes hfhy-dj-title{
    from{ transform:translateX(-50%) scale(2.4); opacity:0; }
    55%{ opacity:1; }
    to{ transform:translateX(-50%) scale(1); opacity:1; }
}
`;

function ensureStyle() {
    if (!document.getElementById(STYLE_ID)) {
        const style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = CSS;
        document.head.appendChild(style);
    }
}

/** 暮雄的攻击距离 x = max(1, floor(体力上限/2))，与技能内算法一致 */
function muxiongX(player) {
    return Math.max(1, Math.floor(player.maxHp / 2));
}

/** 武将牌右上角的攻击距离徽标（拥有暮雄才显示） */
function syncRangeBadge(player) {
    const show = player.hasSkill && player.hasSkill(SKILL);
    let el = player[RANGE_KEY];
    if (!show) {
        if (el) {
            el.remove();
            player[RANGE_KEY] = null;
        }
        return;
    }
    if (!el || !el.isConnected) {
        if (el) el.remove();
        el = document.createElement("div");
        el.className = "hfhy-mx-range";
        el.innerHTML = CROSSHAIR_SVG + "<span>距</span><b></b>";
        player.appendChild(el);
        player[RANGE_KEY] = el;
    }
    const range = player.getAttackRange ? player.getAttackRange() : 1;
    const b = el.querySelector("b");
    if (b && b.textContent !== String(range)) b.textContent = String(range);
    el.classList.add("show");
}

/** 目标武将牌上的提示（逐行），lines 为空时移除 */
function setHint(target, lines) {
    let el = target[HINT_KEY];
    if (!lines.length) {
        if (el) {
            el.remove();
            target[HINT_KEY] = null;
        }
        return;
    }
    if (!el || !el.isConnected) {
        if (el) el.remove();
        el = document.createElement("div");
        el.className = "hfhy-mx-hint";
        target.appendChild(el);
        target[HINT_KEY] = el;
    }
    const html = lines
        .map(l => (l === "无法响应" ? '<span class="noresp">无法响应</span>' : '<span class="dmgup">加伤</span>'))
        .join("");
    if (el.dataset.h !== html) {
        el.dataset.h = html;
        el.innerHTML = html;
    }
}

function allPlayers() {
    return (game.players || []).concat(game.dead || []);
}

function clearAllHints() {
    for (const p of allPlayers()) setHint(p, []);
}

/** 目选检查后刷新提示：仅本方、拥有暮雄、正在为手牌【杀】选目标时显示 */
function onTargetCheck(opts) {
    if (!opts || opts.type !== "target") {
        clearAllHints();
        return;
    }
    const event = opts.event;
    const player = event && event.player;
    const card = get.card();
    const active = !!(
        player &&
        !player.isDead() &&
        player.hasSkill(SKILL) &&
        event.isMine &&
        event.isMine() &&
        card &&
        card.name === "sha" &&
        typeof event.filterTarget === "function"
    );
    if (!active) {
        clearAllHints();
        return;
    }
    const x = muxiongX(player);
    (opts.items || []).forEach(t => {
        const selectable = t.classList && (t.classList.contains("selectable") || t.classList.contains("selected"));
        if (!selectable) {
            setHint(t, []);
            return;
        }
        const lines = [];
        const targetRange = typeof t.getAttackRange === "function" ? t.getAttackRange() : 1;
        if (targetRange < x) lines.push("无法响应");
        if (t.hp >= x) lines.push("加伤");
        setHint(t, lines);
    });
}

/** 定军击杀触发额外回合：被杀武将牌居中，一箭射杀 + 『定军』题字 */
function showDingjunFx(victim) {
    // 只创建一次，避免连续触发叠加
    if (document.querySelector(".hfhy-dj-fx")) return;
    const fx = document.createElement("div");
    fx.className = "hfhy-dj-fx";
    (ui.window || ui.arena || document.body).appendChild(fx);
    setTimeout(() => fx.remove(), DJ_FX_MS + 200);

    const flash = document.createElement("div");
    flash.className = "hfhy-dj-flash";
    fx.appendChild(flash);

    const slash1 = document.createElement("div");
    slash1.className = "hfhy-dj-slash s1";
    fx.appendChild(slash1);
    const slash2 = document.createElement("div");
    slash2.className = "hfhy-dj-slash s2";
    fx.appendChild(slash2);

    // 复刻被击杀武将牌：立绘在 player.node.avatar 子节点上（player 元素本身背景为空）
    const card = document.createElement("div");
    card.className = "hfhy-dj-victim";
    let w = 120, h = 160;
    if (victim && victim.offsetWidth && victim.offsetHeight) {
        w = victim.offsetWidth;
        h = victim.offsetHeight;
        const hasArt = n => {
            const bi = getComputedStyle(n).backgroundImage;
            return bi && bi !== "none";
        };
        const bgSrc = [victim.node && victim.node.avatar, victim.node && victim.node.avatar2, victim]
            .filter(Boolean)
            .find(hasArt);
        if (bgSrc) {
            const cs = getComputedStyle(bgSrc);
            card.style.backgroundImage = cs.backgroundImage;
            card.style.backgroundSize = cs.backgroundSize;
            card.style.backgroundPosition = cs.backgroundPosition;
        }
    }
    card.style.left = -(w / 2) + "px";
    card.style.top = -(h / 2) + "px";
    card.style.width = w + "px";
    card.style.height = h + "px";
    fx.appendChild(card);

    const arrow = document.createElement("div");
    arrow.className = "hfhy-dj-arrow";
    fx.appendChild(arrow);

    const ring = document.createElement("div");
    ring.className = "hfhy-dj-ring";
    fx.appendChild(ring);

    const title = document.createElement("div");
    title.className = "hfhy-dj-title";
    title.textContent = "定军";
    title.style.top = Math.round(h / 2 + 26) + "px";
    fx.appendChild(title);
}

/** 刚被杀死的角色（dieAfter 与 insertPhase 同步执行，dead 末位即最近阵亡者） */
function pickVictim() {
    const dead = game.dead || [];
    return dead.length ? dead[dead.length - 1] : null;
}

function wrap(target, name, after) {
    const orig = target[name];
    if (typeof orig !== "function" || orig._hfhyMx) return;
    const wrapped = function (...args) {
        const result = orig.apply(this, args);
        try {
            after(this, args);
        } catch (e) {
            console.error("[暮雄UI]", e);
        }
        return result;
    };
    wrapped._hfhyMx = true;
    target[name] = wrapped;
}

/** 在 extension 的 precontent 里调用一次 */
export function initMuxiongUI() {
    ensureStyle();
    // 新版 lib.element.Player 是 class，旧版是 lib.element.player 对象，两个都尝试
    const targets = new Set([lib.element && lib.element.Player && lib.element.Player.prototype, lib.element && lib.element.player].filter(Boolean));
    for (const target of targets) {
        // 攻击距离徽标：任何 UI 刷新时同步（体力上限/技能变动都会走 update）
        wrap(target, "update", player => syncRangeBadge(player));
        // 定军额外回合特效（复刻刚阵亡角色的武将牌）
        wrap(target, "insertPhase", (player, args) => {
            if (args[0] === DINGJUN_PHASE) showDingjunFx(pickVictim());
        });
    }
    // 选杀目标提示：包装目标选检的统一入口
    // 注意：game.Check 是 new Check() 的实例（game/index.js），不是类，要在其原型上包装
    const checkObj = game.Check;
    const checkProto = checkObj && Object.getPrototypeOf(checkObj);
    if (checkProto && typeof checkProto.processSelection === "function") {
        wrap(checkProto, "processSelection", (ctx, args) => onTargetCheck(args[0]));
    }
}
