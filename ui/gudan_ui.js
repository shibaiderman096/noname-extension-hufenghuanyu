/** 孤胆的胆数、解锁进度和满胆特效。 */
import { lib, ui } from "noname";

const SKILL = "hfhy_gudan";
const KEY = "_hfhyGudanUI";
const STYLE_ID = "hfhy-gudan-ui-style";

const STAGES = [
    { name: "龙胆", need: 2 },
    { name: "绝境", need: 6 },
    { name: "怀幼", need: 10 },
    { name: "破围", need: 14 },
];
const MAX = STAGES[STAGES.length - 1].need;

const FLAME_BODY = `M12 1c.5 4.8 4 6.9 6.1 9.8C19.7 12.9 21 15 21 17.3c0 4.9-4 8.9-9 8.9s-9-4-9-8.9c0-2.4 1.2-4.3 2.6-6.4C7.9 8 11.5 5.8 12 1z`;
const FLAME_OUTER_GOLD = `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 30"><defs>` +
    `<linearGradient id="fo" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#e8a800"/><stop offset=".55" stop-color="#ffd24a"/><stop offset="1" stop-color="#fff4c2"/></linearGradient>` +
    `</defs><path fill="url(#fo)" d="${FLAME_BODY}"/></svg>`
)}")`;

const CSS = `
.hfhy-gudan-ui{
    --hfhy-gudan-accent:#ffc57f;
    --hfhy-gudan-fill:linear-gradient(90deg,#d96e33,#ffc57f);
    position:absolute !important; left:50%; top:var(--hfhy-gudan-top,-22px);
    transform:translateX(-50%);
    display:grid !important; gap:2px; width:min(calc(100% - 8px),172px) !important;
    height:auto !important; box-sizing:border-box; padding:3px 5px; border-radius:6px;
    background:rgba(27,20,18,.94); color:#fff0df;
    box-shadow:0 0 0 1px rgba(238,189,147,.38), 0 2px 6px rgba(0,0,0,.5);
    pointer-events:none; z-index:20 !important; white-space:nowrap;
    font-size:10px; line-height:12px; font-variant-numeric:tabular-nums;
    transition:background .3s, box-shadow .3s;
}
.hfhy-gudan-ui.complete{
    --hfhy-gudan-accent:#ffe5a0;
    --hfhy-gudan-fill:linear-gradient(90deg,#e5a42f,#ffe5a0);
    background:rgba(55,39,9,.96);
    box-shadow:0 0 0 1px rgba(255,214,92,.8), 0 0 9px rgba(255,196,60,.55);
}
.player.dead > .hfhy-gudan-ui{ display:none !important; }

.hfhy-gudan-summary{ display:flex; justify-content:space-between; align-items:baseline; gap:3px; }
.hfhy-gudan-count{ font-weight:bold; }
.hfhy-gudan-next{ color:var(--hfhy-gudan-accent); }
.hfhy-gudan-stages{ display:grid; grid-auto-flow:column; grid-auto-columns:minmax(0,1fr); gap:3px; }
.hfhy-gudan-stage{
    position:relative; padding-top:5px; text-align:center; color:#bdaca1;
}
.hfhy-gudan-stage::before, .hfhy-gudan-stage::after{
    content:""; position:absolute; top:0; left:0; height:3px; border-radius:3px;
}
.hfhy-gudan-stage::before{ width:100%; background:#554139; }
.hfhy-gudan-stage::after{
    width:var(--hfhy-gudan-progress,0%); background:var(--hfhy-gudan-fill);
    transition:width .25s ease-out;
}
.hfhy-gudan-stage[data-state="unlocked"]{ color:var(--hfhy-gudan-accent); }
.hfhy-gudan-stage[data-state="next"]{ color:#fff0df; font-weight:bold; }
.hfhy-gudan-stage[data-state="next"]::before{ box-shadow:inset 0 0 0 1px rgba(255,197,127,.65); }
@media (prefers-reduced-motion:reduce){
    .hfhy-gudan-ui, .hfhy-gudan-stage::after{ transition:none; }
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

    const summary = document.createElement("span");
    summary.className = "hfhy-gudan-summary";
    const count = document.createElement("span");
    count.className = "hfhy-gudan-count";
    const next = document.createElement("span");
    next.className = "hfhy-gudan-next";
    summary.append(count, next);

    const stages = document.createElement("span");
    stages.className = "hfhy-gudan-stages";
    const slots = STAGES.map(({ name }) => {
        const slot = document.createElement("span");
        slot.className = "hfhy-gudan-stage";
        slot.textContent = name;
        stages.appendChild(slot);
        return slot;
    });

    el.append(summary, stages);
    player.appendChild(el);
    return { el, count, next, slots };
}

function paint(c, marks) {
    const next = STAGES.findIndex(({ need }) => marks < need);
    const complete = next === -1;
    const countText = `胆 ${marks}/${MAX}`;
    const nextText = complete ? "全部解锁" : `${STAGES[next].name}还差 ${STAGES[next].need - marks}`;
    c.count.textContent = countText;
    c.next.textContent = nextText;
    c.el.setAttribute("aria-valuenow", marks);
    c.el.setAttribute("aria-valuetext", `${countText}，${nextText}`);
    c.el.classList.toggle("complete", complete);

    STAGES.forEach(({ need }, i) => {
        const start = i === 0 ? 0 : STAGES[i - 1].need;
        const progress = Math.min(1, Math.max(0, (marks - start) / (need - start)));
        const slot = c.slots[i];
        slot.style.setProperty("--hfhy-gudan-progress", progress * 100 + "%");
        slot.dataset.state = marks >= need ? "unlocked" : i === next ? "next" : "locked";
    });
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
