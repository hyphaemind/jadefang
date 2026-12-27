const Forge = (() => {
  const oak = {
    '#7fe0a4': '#d49a62', '#2f8f68': '#94562f', '#14504a': '#4b2720',
    '#4fbd88': '#b57a48', '#1d6a55': '#7a4329', '#103a3e': '#3c1e1d',
    '#2f7f64': '#8a5232', '#164a47': '#5d3122', '#0d2831': '#2f181a',
    '#d8ffe2': '#e2f4ff', '#4ee79a': '#5aa8ff', '#128a5c': '#1f52c4', '#074236': '#12245f',
    '#a8f0b8': '#f3c78c', '#0f3437': '#3d1d16', '#1f7d60': '#2a5fc0', '#d5ffd9': '#ffe5bd'
  };
  const art = {};
  const rasters = new Map();
  const shared = new Set(['vault-coin', 'vault-flame', 'E', 'C']);

  function load(key, src, w, h) {
    const img = new Image(w, h);
    art[key] = { img, w, h, ready: false };
    img.onload = () => { art[key].ready = true; };
    img.src = src;
  }

  function sheet(svg, prefix, palette = {}) {
    const defs = svg.querySelector('defs').innerHTML;
    for (const part of svg.querySelectorAll('g[data-box]')) {
      const [x, y, w, h] = part.dataset.box.split(' ').map(Number);
      let text = `<svg xmlns="http://www.w3.org/2000/svg" stroke-linejoin="round" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}"><defs>${defs}</defs>${part.innerHTML}</svg>`;
      text = text.replace(/#[0-9a-f]{6}\b/g, c => palette[c] ?? c);
      load(prefix + part.id.slice(2), 'data:image/svg+xml,' + encodeURIComponent(text), w, h);
      Object.assign(art[prefix + part.id.slice(2)], { x, y });
    }
  }

  function boot() {
    const parts = document.getElementById('reliquary-art').content.querySelector('svg');
    sheet(parts, 'vault-');
    sheet(parts, 'oak-', oak);
    const wing = document.getElementById('wing-art').content.querySelector('svg');
    wing.setAttribute('width', 1760);
    wing.setAttribute('height', 1260);
    load('wing', 'data:image/svg+xml,' + encodeURIComponent(wing.outerHTML), 1760, 1260);
    const probe = document.createElement('i');
    document.body.append(probe);
    for (const key of 'EC') {
      probe.className = key;
      load(key, getComputedStyle(probe).getPropertyValue('--img').replace(/^\s*url\(["']?|["']?\)\s*$/g, ''), 256, 256);
    }
    probe.remove();
    idle(() => { raster('vault-coin', .9); raster('E', .38); });
  }

  // SVG images are expensive to redraw, so each part is rasterized once per size.
  function raster(key, scale, paint) {
    const part = art[key];
    if (!part?.ready) return null;
    const px = Math.min(6144, Math.max(8, Math.ceil(part.w * scale * density() / 8) * 8));
    const cached = rasters.get(key);
    if (cached?.width === px) return cached;
    const canvas = document.createElement('canvas');
    canvas.width = px;
    canvas.height = Math.max(1, Math.round(px * part.h / part.w));
    const ink = canvas.getContext('2d');
    ink.drawImage(part.img, 0, 0, canvas.width, canvas.height);
    paint?.(ink, canvas);
    rasters.set(key, canvas);
    return canvas;
  }

  function draw(ctx, key, scale, dx = 0, dy = 0, sx = 1, sy = 1) {
    const image = shared.has(key) ? rasters.get(key) ?? raster(key, scale) : raster(key, scale);
    if (!image) return;
    const { x = -128, y = -128, w, h } = art[key];
    ctx.drawImage(image, dx + x * scale * sx, dy + y * scale * sy, w * scale * sx, h * scale * sy);
  }

  const idle = globalThis.requestIdleCallback ?? (fn => setTimeout(fn, 60));

  // Rasterizes one part per idle slot so that the first frame of a feature does not stall.
  function warm(jobs) {
    const next = () => {
      const job = jobs.shift();
      if (!job) return;
      raster(...job);
      idle(next);
    };
    idle(next);
  }
  let wingTicket = 0;
  function warmWing() {
    const ticket = ++wingTicket;
    idle(() => { if (ticket === wingTicket) raster('wing', span(innerWidth, innerHeight), heatWing); });
  }
  function releaseWing() {
    wingTicket++;
    const wing = rasters.get('wing');
    if (wing) wing.width = wing.height = 1;
    rasters.delete('wing');
  }
  function warmChest(width) {
    const u = width / 440;
    warm([...['cavity', 'inner', 'heap', 'body', 'lid', 'chin', 'jaw'].map(k => [`vault-${k}`, u * (k === 'chin' || k === 'jaw' ? 1.05 : 1)]), ['vault-coin', u], ['E', u * .36], ['C', u * .5]]);
  }

  function glow(ctx, x, y, r, stops, alpha = 1) {
    if (alpha <= 0 || r <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }

  function rays(ctx, x, y, r, turn, count, alpha, hot) {
    if (alpha <= 0) return;
    const size = 256;
    const id = `rays${count}${hot}`;
    let disc = rasters.get(id);
    if (!disc) {
      disc = document.createElement('canvas');
      disc.width = disc.height = size * 2;
      const ink = disc.getContext('2d');
      const cone = ink.createConicGradient(0, size, size);
      for (let i = 0; i < count; i++) {
        const at = i / count, wide = (.3 + (i * 7 % 5) * .07) / count;
        cone.addColorStop(at, 'rgba(255,214,120,0)');
        cone.addColorStop(at + wide * .5, i % 3 === 1 && !hot ? 'rgba(120,255,190,.85)' : 'rgba(255,226,140,.95)');
        cone.addColorStop(at + wide, 'rgba(255,214,120,0)');
      }
      ink.fillStyle = cone;
      ink.fillRect(0, 0, size * 2, size * 2);
      ink.globalCompositeOperation = 'destination-in';
      const fade = ink.createRadialGradient(size, size, size * .08, size, size, size);
      fade.addColorStop(0, '#000');
      fade.addColorStop(.4, 'rgba(0,0,0,.55)');
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      ink.fillStyle = fade;
      ink.fillRect(0, 0, size * 2, size * 2);
      rasters.set(id, disc);
    }
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.drawImage(disc, -r, -r, r * 2, r * 2);
    ctx.restore();
  }

  function treasure(ctx, scale, t, i, reach, lift) {
    const angle = -Math.PI / 2 + ((i * 31 % 100) / 100 - .5) * 1.75;
    const speed = reach * (.62 + (i % 5) * .16);
    const x = Math.cos(angle) * speed * t;
    const y = Math.sin(angle) * speed * t * lift + t * t * reach * 1.12;
    ctx.save();
    ctx.globalAlpha *= 1 - clamp((t - .8) / .2);
    ctx.translate(x, y);
    if (i % 5 === 0) {
      ctx.rotate(Math.sin(t * 5 + i) * .7);
      draw(ctx, 'E', scale * (.15 + (i % 3) * .03));
    } else {
      ctx.rotate(i + t * 2.4);
      const turn = Math.cos(t * 11 + i * 1.7);
      draw(ctx, 'vault-coin', scale * (.62 + (i % 3) * .12), 0, 0, Math.max(.16, Math.abs(turn)));
    }
    ctx.restore();
  }

  // The lid turns on its back edge. Heights come from projecting that arc at a 20 degree camera.
  function chest(ctx, width, { open, kind = 'vault', heap = .5, wealth = 0, burst = 0, count = 20, light = .5, unlock = 1 }) {
    const u = width / 440;
    const key = name => `${kind}-${name}`;
    const angle = open * 1.86;
    const lift = (r, a) => r * (Math.sin(a) * .94 - Math.cos(a) * .342) + 50;
    const lip = lift(146, angle);
    const crown = Math.max(lip, lift(152, angle + 1.065));
    const hinge = 50;
    draw(ctx, key('cavity'), u, -220 * u, -100 * u);
    if (lip > hinge) {
      const h = lip - hinge + 8;
      draw(ctx, key('inner'), u, -220 * u, (-hinge - 150 * h / 160) * u, 1, h / 160);
      const shade = 1 - open;
      if (shade > .02) {
        ctx.save();
        ctx.globalAlpha *= shade * .8;
        ctx.fillStyle = '#12050f';
        ctx.fillRect(-172 * u, -lip * u, 344 * u, h * u);
        ctx.restore();
      }
    }
    const shine = clamp(open * 1.4) * light;
    glow(ctx, 0, -40 * u, 230 * u, ['rgba(255,247,196,.95)', 'rgba(255,190,72,.55)', 'rgba(255,120,32,.16)', 'rgba(255,90,20,0)'], shine);
    if (open > .12) {
      const rise = heap * clamp((open - .12) / .6);
      ctx.save();
      ctx.beginPath();
      ctx.rect(-300 * u, -400 * u, 600 * u, 412 * u);
      ctx.clip();
      if (wealth >= 3) {
        const at = clamp((open - .35) / .5);
        draw(ctx, 'C', u * .5, 0, (-62 - 78 * at * heap) * u);
      }
      if (wealth >= 1) for (const [x, turn, size] of [[-92, -.35, .34], [104, .4, .38]].slice(0, wealth)) {
        ctx.save();
        ctx.translate(x * u, (-8 - 58 * rise) * u);
        ctx.rotate(turn);
        draw(ctx, 'E', u * size);
        ctx.restore();
      }
      draw(ctx, 'vault-heap', u, -220 * u, (16 - 96 - 4) * u + (1 - rise) * 76 * u);
      ctx.restore();
    }
    if (burst > 0) for (let i = 0; i < count; i++) {
      const t = clamp((burst - (i % 9) * .045) / .64);
      if (t > 0 && t < 1) {
        ctx.save();
        ctx.translate(((i * 53 % 100) / 100 - .5) * 210 * u, -30 * u);
        treasure(ctx, u, t, i, 250 * u, 1.25 + wealth * .1);
        ctx.restore();
      }
    }
    draw(ctx, key('body'), u, -220 * u, -14 * u);
    const jolt = Math.sin(clamp(unlock) * Math.PI) * 5;
    if (crown > lip + 1) {
      const h = (crown - lip) / 150, near = 1 - open * .06;
      draw(ctx, key('lid'), u, -220 * u * near, (-lip - 150 * h + 4) * u, near, h);
      if (h > .2) draw(ctx, key('jaw'), u * 1.05, 0, (-lip + 14 - jolt) * u, 1, Math.min(1, .3 + h * .7));
    }
    draw(ctx, key('chin'), u * 1.05, 0, (18 + jolt + open * 5) * u);
  }

  const heatWing = (ink, { width, height }) => {
    ink.globalCompositeOperation = 'source-atop';
    const g = ink.createLinearGradient(width * .2, height, width, height * .15);
    g.addColorStop(0, 'rgba(255,92,24,.3)');
    g.addColorStop(.5, 'rgba(190,48,22,.1)');
    g.addColorStop(1, 'rgba(255,150,52,.26)');
    ink.fillStyle = g;
    ink.fillRect(0, 0, width, height);
  };

  const span = (w, h) => Math.hypot(w, h) * (h > w ? 1.32 : 1.18) / 1760;

  function wing(ctx, w, h, p) {
    const upright = h > w, scale = span(w, h);
    const ease = (a, b) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };
    const enter = ease(.06, .42), leave = ease(.47, .88);
    if (!enter || leave >= 1) return;
    ctx.save();
    ctx.translate(w * (upright ? -.2 : -.1), h * (upright ? 1.02 : 1.16));
    ctx.rotate(mix(-1.95, upright ? -.24 : .02, enter) + leave * 1.9);
    ctx.scale(1, .72 + .28 * Math.sin(Math.PI * clamp(enter * .5 + leave * .4)));
    const image = raster('wing', scale, heatWing);
    if (image) ctx.drawImage(image, -40 * scale, -1120 * scale, 1760 * scale, 1260 * scale);
    ctx.restore();
  }

  function flame(ctx, x, y, width, t, seed, still) {
    const u = width / 112;
    const beat = still ? 0 : Math.sin(t * 13 + seed * 2.3), sway = still ? 0 : Math.sin(t * 8 + seed);
    ctx.save();
    ctx.translate(x, y);
    ctx.transform(seed % 2 ? 1 : -1, 0, sway * .16, 1, 0, 0);
    draw(ctx, 'vault-flame', u, 0, 0, 1 - beat * .05, 1 + beat * .11);
    ctx.restore();
  }

  function sigil(ctx, x, y, r, turn) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    draw(ctx, 'vault-sigil', r / 89);
    ctx.restore();
  }

  function plaque(ctx, x, y, text, size, tone = ['#3b1610', '#1a0a0d', '#ffdf96']) {
    ctx.save();
    ctx.font = `900 ${size}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + size * 1.7, h = size * 1.62, cut = h * .34;
    ctx.translate(x, y);
    const edge = d => {
      ctx.beginPath();
      ctx.moveTo(-w / 2 - d, 0);
      ctx.lineTo(-w / 2 + cut, -h / 2 - d); ctx.lineTo(w / 2 - cut, -h / 2 - d);
      ctx.lineTo(w / 2 + d, 0);
      ctx.lineTo(w / 2 - cut, h / 2 + d); ctx.lineTo(-w / 2 + cut, h / 2 + d);
      ctx.closePath();
    };
    const fill = ctx.createLinearGradient(0, -h / 2, 0, h / 2), rim = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    fill.addColorStop(0, tone[0]); fill.addColorStop(1, tone[1]);
    rim.addColorStop(0, '#fff3bd'); rim.addColorStop(.5, '#a9682c'); rim.addColorStop(1, '#f2c56a');
    edge(size * .16); ctx.fillStyle = '#151b24'; ctx.fill();
    edge(size * .08); ctx.fillStyle = rim; ctx.fill();
    edge(-size * .03); ctx.fillStyle = fill; ctx.fill();
    ctx.fillStyle = '#0b0608'; ctx.fillText(text, 0, size * .14);
    ctx.fillStyle = tone[2]; ctx.fillText(text, 0, size * .06);
    ctx.restore();
  }

  function coin(ctx, x, y, r, spin, emerald = false, alpha = 1) {
    if (alpha <= 0 || r <= 0) return;
    ctx.save();
    ctx.globalAlpha *= clamp(alpha);
    ctx.translate(x, y);
    if (emerald) {
      ctx.rotate(spin * .55);
      const image = rasters.get('E') ?? raster('E', .38);
      if (image) {
        const s = r * 2.2;
        ctx.drawImage(image, -s * .5, -s * .5, s, s);
      } else {
        drawStar(ctx, 0, 0, r * 1.15, '#52ffa8', 1);
      }
    } else {
      ctx.rotate(spin * .35);
      const sx = .18 + .82 * Math.abs(Math.cos(spin * 2.6));
      const image = rasters.get('vault-coin') ?? raster('vault-coin', .9);
      if (image) {
        const s = r * 2.25;
        ctx.drawImage(image, -s * .5 * sx, -s * .5, s * sx, s);
      } else {
        ctx.scale(sx, 1);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = '#e3932c';
        ctx.fill();
        ctx.lineWidth = r * .22;
        ctx.strokeStyle = '#ffe190';
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  addEventListener('load', () => idle(boot), { once: true });
  return { chest, wing, flame, sigil, plaque, rays, glow, coin, warmWing, releaseWing, warmChest };
})();