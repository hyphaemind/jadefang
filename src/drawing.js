const clamp = n => Math.max(0, Math.min(1, n));
const mix = (a, b, k) => a + (b - a) * k;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a || 1)); return t * t * (3 - 2 * t); };
const easeBack = k => { const c = 1.70158, t = k - 1; return 1 + (c + 1) * t * t * t + c * t * t; };
function drawStar(ctx, x, y, r, color, opacity = 1) {
    ctx.save();
    ctx.globalAlpha = clamp(opacity);
    ctx.fillStyle = color;
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * .12, -r * .12, r * .73, 0);
    ctx.quadraticCurveTo(r * .14, r * .15, 0, r);
    ctx.quadraticCurveTo(-r * .16, r * .1, -r * .73, 0);
    ctx.quadraticCurveTo(-r * .1, -r * .14, 0, -r);
    ctx.fill();
    ctx.restore();
  }

function densityBudget() {
  let ceiling = 2, elapsed = 0, good = 0;
  const samples = [];
  return (dt) => {
    if (dt > 0 && dt < 1000) {
      samples.push(dt);
      elapsed += dt;
      if (elapsed >= 1000) {
        samples.sort((a, b) => a - b);
        const p95 = samples[Math.ceil(samples.length * .95) - 1];
        if (p95 > 24) ceiling = Math.max(1, ceiling - .5);
        good = p95 < 19 ? good + 1 : 0;
        if (good === 4) { ceiling = Math.min(2, ceiling + .5); good = 0; }
        samples.length = elapsed = 0;
      }
    }
    return Math.min(devicePixelRatio || 1, ceiling);
  };
}
const density = densityBudget();

function surface(ctx, width, height) {
  const d = density(), canvas = ctx.canvas;
  const w = Math.max(1, Math.round(width * d)), h = Math.max(1, Math.round(height * d));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, width, height);
}