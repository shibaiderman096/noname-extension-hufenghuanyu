const WINDUP = 220;
const SWEEP = 410;
const FADE = 510;
const SWING_EASE = 1.55;
const START = .12;
const REDUCED_DURATION = 360;

const CRESCENT = "M-12 -5C-13 -16 -25 -27 -39 -29C-17 -36 10 -31 29 -16C16 -18 6 -14 4 -5Z";
const SPEAR = "M-10 -5L22 -6L54 0L22 6L-10 5Z";

// 二次曲线从左缘外起笔，贴着牌桌中央掠到右缘外。
function sweepPoint(t, width, height) {
    const rest = 1 - t;
    const middle = 2 * rest * t;
    return {
        x: (-.06 * rest * rest + .46 * middle + 1.06 * t * t) * width,
        y: (.53 * rest * rest + .84 * middle + .37 * t * t) * height,
    };
}

function gradient(ctx, x0, y0, x1, y1, stops) {
    const color = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [offset, value] of stops) color.addColorStop(offset, value);
    return color;
}

function ribbon(ctx, arc, end, thickness, offset, color) {
    const segments = 28;
    const edge = Array.from({ length: segments + 1 }, (_, i) => {
        const fraction = i / segments;
        const { x, y } = arc(end * fraction);
        return { x, y: y + offset, taper: Math.sin(Math.PI * fraction) ** .8 * thickness };
    });
    ctx.beginPath();
    ctx.moveTo(edge[0].x, edge[0].y);
    for (const { x, y, taper } of edge) ctx.lineTo(x, y - taper);
    for (let i = edge.length - 1; i >= 0; i--) {
        const { x, y, taper } = edge[i];
        ctx.lineTo(x, y + taper);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
}

function drawSweep(ctx, arc, tip, size, opacity) {
    const startX = arc(0).x;
    const endX = arc(tip).x;
    const red = gradient(ctx, startX, 0, endX, 0, [
        [0, "#56081700"], [.22, "#890e29b8"], [.68, "#e33035dc"], [1, "#ff9d5a"],
    ]);
    const gold = gradient(ctx, startX, 0, endX, 0, [
        [0, "#cc411900"], [.24, "#f57732b3"], [.65, "#ffbe62"], [1, "#fff2bc"],
    ]);
    const edge = gradient(ctx, startX, 0, endX, 0, [
        [0, "#ffb56500"], [.35, "#ffc26a50"], [.76, "#fff0b9"], [1, "#fffbed"],
    ]);
    ctx.globalAlpha = opacity * .36;
    ribbon(ctx, arc, tip * .94, size * .018, size * .059, red);
    ribbon(ctx, arc, tip * .87, size * .016, -size * .048, red);
    ctx.globalAlpha = opacity;
    ribbon(ctx, arc, tip, size * .058, size * .012, red);
    ribbon(ctx, arc, tip, size * .036, 0, gold);
    ribbon(ctx, arc, tip, size * .008, -size * .018, edge);
    ctx.globalAlpha = 1;
}

function drawHalberd(ctx, weapon, point, size, angle, opacity, flutter) {
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(angle);
    const scale = size * .43 / 250;
    ctx.scale(scale, scale);
    ctx.globalAlpha = opacity;

    // 红缨在戟头后方展开，戟杆、双月刃和枪尖共用同一转轴。
    ctx.fillStyle = "#b91e3d";
    ctx.beginPath();
    ctx.moveTo(-18, -4);
    ctx.bezierCurveTo(-25, 18, -56, 21 + flutter, -53, 53 + flutter);
    ctx.bezierCurveTo(-32, 43 + flutter, -24, 29, -12, 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = gradient(ctx, 0, -5, 0, 5, [
        [0, "#efb772"], [.28, "#76503d"], [.7, "#23161b"], [1, "#995337"],
    ]);
    ctx.fillRect(-193, -5, 202, 10);
    ctx.fillStyle = "#c58d53";
    ctx.fillRect(-197, -6, 7, 12);
    ctx.fillRect(-28, -6, 12, 12);
    ctx.strokeStyle = "#d98456";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let x = -172; x < -122; x += 7) {
        ctx.moveTo(x, -4);
        ctx.lineTo(x - 3, 4);
    }
    ctx.stroke();

    ctx.lineJoin = "round";
    ctx.strokeStyle = "#ca9055";
    for (const side of [1, -1]) {
        ctx.save();
        ctx.scale(1, side);
        ctx.fillStyle = gradient(ctx, 0, -32, 0, -4, [
            [0, "#fff5d8"], [.26, "#dbe4ee"], [.58, "#687386"], [1, "#22252e"],
        ]);
        ctx.fill(weapon.crescent);
        ctx.stroke(weapon.crescent);
        ctx.restore();
    }
    ctx.fillStyle = gradient(ctx, 0, -6, 0, 6, [
        [0, "#fff5dc"], [.48, "#8797ab"], [.52, "#3d495e"], [1, "#e4e9ee"],
    ]);
    ctx.fill(weapon.spear);
    ctx.stroke(weapon.spear);
    ctx.restore();
}

function drawSparks(ctx, arc, size, elapsed) {
    ctx.lineCap = "round";
    for (let i = 0; i < 26; i++) {
        const fraction = i / 25;
        const position = START + (.045 + .92 * fraction) * (1 - START);
        const emitted = WINDUP + SWEEP * ((position - START) / (1 - START)) ** (1 / SWING_EASE);
        const seed = ((i * 17) % 23) / 23;
        const age = (elapsed - emitted) / (215 + seed * 160);
        if (age <= 0 || age >= 1) continue;

        const origin = arc(position);
        const dx = (.033 + seed * .12) * size;
        const dy = (.04 + seed * .12) * size * (i % 3 ? -1 : 1);
        const x = origin.x + dx * age;
        const y = origin.y + dy * age + size * .033 * age * age;
        const length = .22 * (1 - age);
        ctx.globalAlpha = (1 - age) ** 1.35;
        ctx.strokeStyle = i % 3 ? "#ffbd68" : "#fff1b9";
        ctx.lineWidth = Math.max(1, size * (.002 + seed * .002));
        ctx.beginPath();
        ctx.moveTo(x - dx * length, y - dy * length);
        ctx.lineTo(x, y);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
}

function paint(ctx, width, height, elapsed, weapon) {
    const size = Math.min(width, height);
    const arc = t => sweepPoint(t, width, height);
    ctx.clearRect(0, 0, width, height);

    if (!weapon) {
        drawSweep(ctx, arc, 1, size, .75 * (1 - elapsed / REDUCED_DURATION));
        return;
    }

    const windup = Math.min(elapsed / WINDUP, 1);
    const swing = Math.max(0, Math.min((elapsed - WINDUP) / SWEEP, 1)) ** SWING_EASE;
    const fade = 1 - Math.max(0, (elapsed - WINDUP - SWEEP) / FADE);
    const tip = START + (1 - START) * swing;
    ctx.fillStyle = "rgba(26, 7, 15, " + (.24 * windup * fade) + ")";
    ctx.fillRect(0, 0, width, height);

    if (elapsed >= WINDUP) {
        const opacity = Math.min(1, (elapsed - WINDUP) / 65) * fade ** 1.7;
        drawSweep(ctx, arc, tip, size, opacity);
        drawSparks(ctx, arc, size, elapsed);
    }

    const head = arc(tip + .095 * (1 - windup));
    const angle = (-112 - 30 * windup + 123 * swing) * Math.PI / 180;
    drawHalberd(ctx, weapon, head, size, angle, windup * fade ** 3, Math.sin(elapsed / 75) * 8);
}

export function showHalberdFx(host, fromRight) {
    if (host.querySelector(".hfhy-lb-halberd")) return;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const weapon = reduceMotion ? null : { crescent: new Path2D(CRESCENT), spear: new Path2D(SPEAR) };
    const duration = reduceMotion ? REDUCED_DURATION : WINDUP + SWEEP + FADE;
    canvas.className = "hfhy-lb-halberd";
    canvas.setAttribute("aria-hidden", "true");
    host.appendChild(canvas);
    const started = performance.now();

    function frame(now) {
        const elapsed = now - started;
        if (!canvas.isConnected || elapsed >= duration) {
            canvas.remove();
            return;
        }
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (width && height) {
            // 限制短时全屏画布的像素量，桌面缩放和横竖屏均以宿主尺寸为准。
            const ratio = Math.min(window.devicePixelRatio || 1, 1.5, 1920 / Math.max(width, height), 1080 / Math.min(width, height));
            const pixelsWide = Math.max(1, Math.round(width * ratio));
            const pixelsHigh = Math.max(1, Math.round(height * ratio));
            if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
            if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
            const scaleX = pixelsWide / width;
            ctx.setTransform(fromRight ? -scaleX : scaleX, 0, 0, pixelsHigh / height, fromRight ? pixelsWide : 0, 0);
            paint(ctx, width, height, elapsed, weapon);
        }
        requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
    setTimeout(() => canvas.remove(), duration + 100);
}
