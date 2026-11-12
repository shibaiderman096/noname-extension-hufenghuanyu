/** 孤胆的胆数进度、解锁节点和满胆特效。 */
import { lib, ui } from "noname";

const SKILL = "hfhy_gudan";
const KEY = "_hfhyGudanUI";
const STYLE_ID = "hfhy-gudan-ui-style";
const MAX = 14; // 胆标记上限

// 需解锁的技能节点：达到 need 枚“胆”时解锁
const NODES = [
    { name: "龙胆", need: 2 },
    { name: "绝境", need: 6 },
    { name: "怀幼", need: 10 },
    { name: "破围", need: 14 },
];

// 火焰图形（外焰 + 内焰，双层渐变），替代原先的 CSS 水滴形
const FLAME_BODY = `M12 1c.5 4.8 4 6.9 6.1 9.8C19.7 12.9 21 15 21 17.3c0 4.9-4 8.9-9 8.9s-9-4-9-8.9c0-2.4 1.2-4.3 2.6-6.4C7.9 8 11.5 5.8 12 1z`;
const FLAME_CORE = `M12 10.5c.3 2.6 2.3 3.7 3.5 5.3.6 1 1.2 2 1.2 3.2 0 2.6-2.1 4.7-4.7 4.7s-4.7-2.1-4.7-4.7c0-1.2.6-2.3 1.3-3.3C9.8 14.2 11.7 13.1 12 10.5z`;
function flameSvg(outer, core) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 30"><defs>` +
        `<linearGradient id="fo" x1="0" y1="1" x2="0" y2="0">${outer}</linearGradient>` +
        `<linearGradient id="fi" x1="0" y1="1" x2="0" y2="0">${core}</linearGradient>` +
        `</defs><path fill="url(#fo)" d="${FLAME_BODY}"/><path fill="url(#fi)" d="${FLAME_CORE}"/></svg>`;
}
const FLAME_URL = (outer, core) => `url("data:image/svg+xml,${encodeURIComponent(flameSvg(outer, core))}")`;
const FLAME_ORANGE = FLAME_URL(
    `<stop offset="0" stop-color="#ff5e00"/><stop offset=".55" stop-color="#ff9d2e"/><stop offset="1" stop-color="#ffdc7a"/>`,
    `<stop offset="0" stop-color="#ffd76a"/><stop offset="1" stop-color="#fff6d0"/>`
);
const FLAME_GOLD = FLAME_URL(
    `<stop offset="0" stop-color="#e8a800"/><stop offset=".55" stop-color="#ffd24a"/><stop offset="1" stop-color="#fff4c2"/>`,
    `<stop offset="0" stop-color="#fff0b0"/><stop offset="1" stop-color="#ffffff"/>`
);

// 屏幕正中特效用的金色火焰：只保留外焰一层
const FLAME_OUTER_GOLD = `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 30"><defs>` +
    `<linearGradient id="fo" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#e8a800"/><stop offset=".55" stop-color="#ffd24a"/><stop offset="1" stop-color="#fff4c2"/></linearGradient>` +
    `</defs><path fill="url(#fo)" d="${FLAME_BODY}"/></svg>`
)}")`;

const CSS = `
.hfhy-gudan-ui{
    --hfhy-gudan-flame:${FLAME_ORANGE};
    position:absolute !important; left:50%; top:var(--hfhy-gudan-top,-20px);
    transform:translateX(-50%);
    display:flex !important; flex-direction:row !important; align-items:center; justify-content:center;
    padding:5px 9px; border-radius:999px;
    background:rgba(0,0,0,.58);
    box-shadow:0 0 0 1px rgba(255,255,255,.12), 0 1px 4px rgba(0,0,0,.6);
    pointer-events:none; z-index:20 !important; white-space:nowrap;
    opacity:0; transition:opacity .25s, background .3s, box-shadow .3s;
    width:auto !important; height:auto !important; box-sizing:border-box !important;
}
.hfhy-gudan-ui.show{ opacity:1; }
.hfhy-gudan-ui.complete{
    --hfhy-gudan-flame:${FLAME_GOLD};
    background:rgba(46,34,0,.75);
    box-shadow:0 0 0 1px rgba(255,214,92,.8), 0 0 10px rgba(255,196,60,.55);
}
.player.dead > .hfhy-gudan-ui{ display:none !important; }

.hfhy-gudan-track{
    position:relative !important; left:auto !important; top:auto !important; right:auto !important; bottom:auto !important;
    display:block !important; flex:0 0 auto !important; margin:0 3px !important;
    width:var(--hfhy-gudan-width,190px) !important; height:6px !important;
    border-radius:999px; background:rgba(255,255,255,.16);
    box-shadow:inset 0 0 2px rgba(0,0,0,.6);
    transition:box-shadow .3s;
}
.hfhy-gudan-ui.complete .hfhy-gudan-track{
    box-shadow:inset 0 0 2px rgba(0,0,0,.6), 0 0 6px rgba(255,196,60,.6);
}

.hfhy-gudan-fill{
    position:absolute !important; left:0; top:0; bottom:0;
    width:0; border-radius:999px;
    background:linear-gradient(to right,#8a8a8a,#bcbcbc);
    transition:width .3s ease, background .3s;
}
.hfhy-gudan-ui.complete .hfhy-gudan-fill{
    background:linear-gradient(to right,#ffd76a,#ffb300);
}

.hfhy-gudan-node{
    position:absolute !important; top:50%; margin:0 !important;
    display:flex !important; align-items:center !important; justify-content:center !important;
    width:17px !important; height:17px !important;
    border-radius:50%;
    transform:translate(-50%,-50%);
    font-size:11px; line-height:1; font-weight:bold;
    background:#6f6f6f; color:#d8d8d8;
    text-shadow:0 1px 1px rgba(0,0,0,.55);
    box-shadow:0 0 0 1px rgba(0,0,0,.55), inset 0 0 2px rgba(0,0,0,.5);
    transition:background .3s, box-shadow .3s, transform .3s, color .3s;
}
/* 达到解锁数：点亮节点和火苗 */
.hfhy-gudan-node[data-state="unlocked"]{
    background:radial-gradient(circle at 50% 72%, #ffe08a 0%, #ff9d2e 48%, #ff6a00 100%);
    color:#401f00; text-shadow:0 1px 0 rgba(255,235,190,.6);
    box-shadow:0 0 0 1px rgba(120,40,0,.6), 0 0 5px 1px rgba(255,140,0,.7), 0 0 10px 3px rgba(255,90,0,.3);
    transform:translate(-50%,-50%) scale(1.12);
}
.hfhy-gudan-node[data-state="unlocked"]::after{
    content:""; position:absolute !important; left:50%; top:50%;
    width:21px; height:29px;
    transform:translate(-50%,-55%);
    transform-origin:50% 80%;
    pointer-events:none;
    background-image:var(--hfhy-gudan-flame);
    z-index:-1;
    background-repeat:no-repeat; background-position:center; background-size:contain;
    /* 火焰轮廓与节点圆重合，节点盖住火焰下半部，上端露出一截火苗头 */
    filter:drop-shadow(0 0 2px rgba(255,120,0,.9)) drop-shadow(0 0 4px rgba(255,80,0,.45));
    animation:hfhy-gudan-node-flicker 1.6s ease-in-out infinite;
}
.hfhy-gudan-node[data-state="unlocked"]:nth-child(even)::after{ animation-delay:-.7s; }
@keyframes hfhy-gudan-node-flicker{
    0%,100%{ transform:translate(-50%,-55%); }
    35%{ transform:translate(-50%,-55%) rotate(-4deg) scale(.96,1.09); }
    70%{ transform:translate(-50%,-55%) rotate(3deg) scale(1.04,.94); }
}
@media (prefers-reduced-motion:reduce){
    .hfhy-gudan-node[data-state="unlocked"]::after{ animation:none; }
}
/* 全部解锁：进度条与节点转金色 */
.hfhy-gudan-ui.complete .hfhy-gudan-node[data-state="unlocked"]{
    background:radial-gradient(circle at 50% 72%, #fff6c9 0%, #ffd24a 48%, #f0a500 100%);
    color:#4a3200; text-shadow:0 1px 0 rgba(255,255,255,.6);
    box-shadow:0 0 0 1px rgba(120,80,0,.7), 0 0 5px 1px rgba(255,214,92,.85), 0 0 11px 3px rgba(255,196,60,.45);
}

/* 14 枚达成：进度条金光一闪 */
.hfhy-gudan-ui.surge{ animation:hfhy-gudan-surge 1s ease-out; }

/* 屏幕正中的“一身是胆”特效（与游戏自带觉醒动画同处）。--hfhy-gudan-fx-y 可调垂直位置 */
.hfhy-gudan-fx{
    position:absolute !important; left:50%; top:var(--hfhy-gudan-fx-y,50%); width:0; height:0;
    pointer-events:none; z-index:50;
    animation:hfhy-gudan-fxlife 3.2s linear forwards;
}
.hfhy-gudan-fx > div{ position:absolute !important; pointer-events:none; }
.hfhy-gudan-shock{
    left:-60px; top:-60px; width:120px !important; height:120px !important; border-radius:50%;
    border:3px solid #ffd24a; box-shadow:0 0 14px #ffc83c, inset 0 0 14px #ffc83c;
    opacity:0; animation:hfhy-gudan-shock 1.1s ease-out forwards;
}
.hfhy-gudan-bigflame{
    bottom:-30px; background-image:${FLAME_OUTER_GOLD}; background-repeat:no-repeat;
    background-position:center bottom; background-size:contain;
    transform-origin:50% 100%; opacity:0;
    filter:drop-shadow(0 0 8px #ffc83c) drop-shadow(0 0 18px #ff9d2e);
    animation:hfhy-gudan-grow .8s cubic-bezier(.2,1.2,.4,1) var(--d,0s) forwards, hfhy-gudan-flicker .6s ease-in-out calc(var(--d,0s) + .8s) infinite;
}
.hfhy-gudan-ember{
    left:var(--ex); top:0; width:5px !important; height:5px !important; border-radius:50%;
    background:var(--ec); box-shadow:0 0 6px 2px var(--ec); opacity:0;
    animation:hfhy-gudan-ember var(--et) ease-out var(--ed) forwards;
}
.hfhy-gudan-title{
    left:0; top:42px; transform:translateX(-50%); white-space:nowrap;
    font-size:28px; font-weight:bold; letter-spacing:8px; color:#fff6d0;
    text-shadow:0 0 8px #ffc83c, 0 0 18px #ff9d2e, 0 2px 2px rgba(0,0,0,.7);
    opacity:0; animation:hfhy-gudan-title .7s ease-out .55s forwards;
}
.hfhy-gudan-title::after{
    content:""; position:absolute; left:0; right:0; bottom:-6px; height:3px; border-radius:3px;
    background:linear-gradient(90deg,#ffb81f,#fff4c2,#ffb81f);
}
@keyframes hfhy-gudan-surge{ 0%{filter:brightness(2.2)} 100%{filter:none} }
@keyframes hfhy-gudan-flicker{
    0%,100%{ transform:scale(1,1) rotate(0deg); }
    25%{ transform:scale(.92,1.1) rotate(-2.5deg); }
    50%{ transform:scale(1.07,.93) rotate(0deg); }
    75%{ transform:scale(.95,1.06) rotate(2.5deg); }
}
@keyframes hfhy-gudan-grow{ 0%{opacity:0;transform:scale(.1,.05)} 60%{opacity:1;transform:scale(1.15,1.25)} 100%{opacity:1;transform:scale(1,1)} }
@keyframes hfhy-gudan-shock{ 0%{opacity:.95;transform:scale(.3)} 100%{opacity:0;transform:scale(5.5)} }
@keyframes hfhy-gudan-ember{ 0%{opacity:0;transform:translateY(20px)} 15%{opacity:1} 100%{opacity:0;transform:translateY(-150px) translateX(var(--ex2))} }
@keyframes hfhy-gudan-title{ 0%{opacity:0;transform:translateX(-50%) scale(.5)} 60%{opacity:1;transform:translateX(-50%) scale(1.15)} 100%{opacity:1;transform:translateX(-50%) scale(1)} }
@keyframes hfhy-gudan-fxlife{ 0%,82%{opacity:1} 100%{opacity:0} }
`;

function ensureStyle() {
    if (!document.getElementById(STYLE_ID)) {
        const style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent = CSS;
        document.head.appendChild(style);
    }
}

function build(player) {
    const el = document.createElement("div");
    el.className = "hfhy-gudan-ui";
    el.setAttribute("role", "progressbar");
    el.setAttribute("aria-label", "孤胆");
    el.setAttribute("aria-valuemax", MAX);
    const width = player.offsetWidth || 220;
    el.style.setProperty("--hfhy-gudan-width", Math.max(70, Math.min(width - 18, 210)) + "px");

    const track = document.createElement("div");
    track.className = "hfhy-gudan-track";
    const fill = document.createElement("div");
    fill.className = "hfhy-gudan-fill";
    track.appendChild(fill);

    const nodes = NODES.map(node => {
        const dot = document.createElement("div");
        dot.className = "hfhy-gudan-node";
        dot.dataset.state = "locked";
        dot.style.left = ((node.need / MAX) * 100).toFixed(2) + "%";
        dot.title = `${node.name}（${node.need}胆）`;
        // 节点上显示技能首字
        dot.textContent = node.name[0];
        track.appendChild(dot);
        return dot;
    });

    el.appendChild(track);
    player.appendChild(el);
    requestAnimationFrame(() => el.classList.add("show"));
    return { el, fill, nodes };
}

function paint(c, marks) {
    c.nodes.forEach((dot, i) => {
        const state = marks >= NODES[i].need ? "unlocked" : "locked";
        if (dot.dataset.state !== state) dot.dataset.state = state;
    });
    c.fill.style.width = marks / MAX * 100 + "%";
    c.el.setAttribute("aria-valuenow", marks);
    c.el.classList.toggle("complete", marks >= MAX);
}

function destroy(player) {
    const c = player[KEY];
    if (!c) return;
    c.el.remove();
    delete player[KEY];
}

/** 胆满 14 枚：屏幕正中升起金焰，与游戏自带的觉醒动画同处 */
function playFull(c) {
    c.el.classList.add("surge");
    setTimeout(() => c.el.classList.remove("surge"), 1000);

    const fx = document.createElement("div");
    fx.className = "hfhy-gudan-fx";

    [0, 0.18].forEach(delay => {
        const ring = document.createElement("div");
        ring.className = "hfhy-gudan-shock";
        ring.style.animationDelay = delay + "s";
        fx.appendChild(ring);
    });

    // 三团金焰：中央最大，两侧略小
    [[0, 1.5, 0.1], [-70, 1, 0.25], [70, 1, 0.37]].forEach(([x, scale, delay]) => {
        const f = document.createElement("div");
        f.className = "hfhy-gudan-bigflame";
        f.style.width = 90 * scale + "px";
        f.style.height = 117 * scale + "px";
        f.style.left = `calc(${x}px - ${45 * scale}px)`;
        f.style.setProperty("--d", delay + "s");
        fx.appendChild(f);
    });

    const emberColors = ["#fff4c2", "#ffd24a", "#ffb81f"];
    for (let i = 0; i < 12; i++) {
        const e = document.createElement("div");
        e.className = "hfhy-gudan-ember";
        e.style.setProperty("--ex", ((i * 37) % 140) - 70 + "px");
        e.style.setProperty("--ex2", (((i * 53) % 40) - 20) + "px");
        e.style.setProperty("--ec", emberColors[i % emberColors.length]);
        e.style.setProperty("--et", 1.4 + (i % 4) * 0.25 + "s");
        e.style.setProperty("--ed", 0.4 + (i % 5) * 0.2 + "s");
        fx.appendChild(e);
    }

    const title = document.createElement("div");
    title.className = "hfhy-gudan-title";
    title.textContent = "一身是胆";
    fx.appendChild(title);

    (ui.window || ui.arena || document.body).appendChild(fx);
    setTimeout(() => fx.remove(), 3300);
}

/** 根据标记数同步 UI（只读） */
function sync(player) {
    if (!player || !player.node) return;
    if (typeof player.hasSkill == "function" && !player.hasSkill(SKILL)) {
        destroy(player);
        return;
    }
    const marks = Math.min(MAX, Math.max(0, player.countMark?.(SKILL) || 0));
    const c = player[KEY] ?? (player[KEY] = build(player));
    const prev = c.prevMarks; // 首次建 UI 时为 undefined（如读档），不触发特效
    if (marks === prev) return;
    paint(c, marks);
    c.prevMarks = marks;
    if (prev !== undefined && prev < MAX && marks === MAX) playFull(c);
}

function wrap(target, name, after) {
    const orig = target[name];
    if (typeof orig !== "function" || orig._hfhyGudan) return;
    const wrapped = function (...args) {
        const result = orig.apply(this, args);
        try {
            after(this, args);
        } catch (e) {
            console.error("[孤胆UI]", e);
        }
        return result;
    };
    wrapped._hfhyGudan = true;
    target[name] = wrapped;
}

/** 在 extension 的 precontent 里调用一次（必须早于玩家节点创建） */
export function initGudanUI() {
    ensureStyle();
    // 新版 lib.element.Player 是 class，旧版是 lib.element.player 对象，两个都尝试
    const targets = new Set([lib.element && lib.element.Player && lib.element.Player.prototype, lib.element && lib.element.player].filter(Boolean));
    for (const target of targets) {
        wrap(target, "markSkill", (player, args) => {
            if (args[0] === SKILL) sync(player);
        });
        // 联机广播直接更新原生标记，最终调用 updateMark。
        wrap(target, "updateMark", (player, args) => {
            if (args[0] === SKILL && player.marks?.[SKILL]) sync(player);
        });
        wrap(target, "unmarkSkill", (player, args) => {
            if (args[0] === SKILL) destroy(player);
        });
        wrap(target, "removeSkill", (player, args) => {
            const name = args[0];
            if (name === SKILL || (Array.isArray(name) && name.includes(SKILL))) destroy(player);
        });
    }
    // 远端移除原生标记后只重排标记栏。
    wrap(ui, "updatem", (_, [player]) => {
        if (player?.[KEY] && !player.marks?.[SKILL]) destroy(player);
    });
}
