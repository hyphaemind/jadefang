const Stage = (() => {
  const $ = selector => document.querySelector(selector);
  const field = $('#magic'), ctx = field?.getContext('2d'), seal = $('#seal');
  const grid = $('#grid'), portrait = $('.portrait'), plateEl = $('.plate'), wyrmSvg = $('.plate > svg'), head = $('#wyrm-head');
  const neck = $('#wyrm-neck'), wing = $('#wyrm-wing'), jaw = $('#wyrm-jaw');
  const tongue = $('#wyrm-tongue'), brow = $('#wyrm-brow');
  const eye = $('#wyrm-eye'), gazeEl = $('#wyrm-gaze'), pupilEl = $('#wyrm-pupil'), glintEl = $('#wyrm-glint');
  const throatFire = $('#wyrm-throat-fire');
  const horns = $('#wyrm-horns'), fins = $('#wyrm-fins'), sail = $('#wyrm-sail');
  const spines = $('#wyrm-spines'), claw = $('#wyrm-claw');
  const smoke = $('#wyrm-idle-smoke'), flame = $('#wyrm-idle-flame'), spinButton = $('#spin');
  const mainEl = $('main');
  const muzzle = $('#muzzle'), muzzleBase = $('#muzzle-base');
  const pref = matchMedia('(prefers-reduced-motion: reduce)');
  let active = null, quick = false, canSkip = true;
  let fieldBox = null, gridRect = null, plateBox = null, headCTM = null, headCTMTime = 0, winW = 0, winH = 0;

  const VB_X = 30, VB_Y = 68, VB_W = 390, VB_H = 458;
  const PUPPET_PARTS = [
    ['wing', [18, 60, 176, 360]],
    ['wingT2', [24, 74, 102, 298]],
    ['wingT1', [24, 74, 102, 298]],
    ['wingT0', [24, 74, 102, 298]],
    ['spines', [70, 220, 136, 254]],
    ['neck', [112, 232, 292, 318]],
    ['fissure0', [186, 300, 114, 204]],
    ['fissure1', [186, 300, 114, 204]],
    ['fissure2', [186, 300, 114, 204]],
    ['plate0', [186, 300, 114, 204]],
    ['plate1', [186, 300, 114, 204]],
    ['plate2', [186, 300, 114, 204]],
    ['claw', [62, 404, 158, 134]],
    ['horns', [86, 66, 190, 146]],
    ['fins', [102, 194, 106, 112]],
    ['maw', [238, 228, 156, 92]],
    ['jaw', [226, 240, 178, 96]],
    ['skull', [160, 160, 258, 160]],
    ['crestT2', [88, 66, 176, 136]],
    ['crestT1', [88, 66, 176, 136]],
    ['crestT0', [88, 66, 176, 136]],
    ['brow', [206, 180, 108, 42]],
    ['smoke', [372, 176, 56, 56]],
    ['flame', [372, 228, 56, 34]]
  ];
  const puppet = {
    canvas: null,
    ctx: null,
    decoding: false,
    imagesReady: false,
    ready: false,
    images: new Map(),
    bitmaps: new Map(),
    bakeKey: '',
    W: 0, H: 0, s: 1, ox: 0, oy: 0, sxCss: 1, syCss: 1, dpr: 1,
    smokeOp: 0, smokeU: 0,
    flameOp: 0, flameFlick: 0
  };
  const eyeRimPath = typeof Path2D === 'function' ? new Path2D('M224,212 Q246,195 280,202 L284,207 Q270,223 247,223 Q232,221 224,212 Z') : null;
  const eyeIrisPath = typeof Path2D === 'function' ? new Path2D('M227,212 Q248,197 278,204 Q268,221 247,221 Q234,219 227,212 Z') : null;
  const eyePupilOuter = typeof Path2D === 'function' ? new Path2D('M255,199 Q260,210 254,223 Q250,211 255,199 Z') : null;
  const eyePupilInner = typeof Path2D === 'function' ? new Path2D('M255,203 Q257,210 254,218 Q253,211 255,203 Z') : null;
  const eyeLidShade = typeof Path2D === 'function' ? new Path2D('M225,210 Q250,196 282,205 L280,210 Q250,202 228,214 Z') : null;
  const irisPalettes = [
    ['#ffffff', '#fff494', '#ffa029', '#cf3016'],
    ['#ffffff', '#ffdc5e', '#ff691f', '#a61e18'],
    ['#fff8cc', '#ffc245', '#f0541a', '#821b1e'],
    ['#fffbe0', '#ffc938', '#f25618', '#851518']
  ];

  function loadSvgImg(svgMarkup) {
    const img = new Image();
    img.src = 'data:image/svg+xml,' + encodeURIComponent(svgMarkup);
    return img.decode().then(() => img);
  }

  function initPuppet() {
    if (puppet.decoding || puppet.imagesReady || !plateEl || !wyrmSvg || !eyeRimPath) return;
    puppet.decoding = true;
    if (typeof Evolution !== 'undefined' && Evolution.ensureArmor) Evolution.ensureArmor();
    if (!puppet.canvas) {
      const c = document.createElement('canvas');
      c.className = 'wyrm-canvas';
      c.setAttribute('aria-hidden', 'true');
      plateEl.append(c);
      puppet.canvas = c;
      puppet.ctx = c.getContext('2d');
    }
    const clone = wyrmSvg.cloneNode(true);
    for (const n of clone.querySelectorAll('[style]')) n.removeAttribute('style');
    for (const n of clone.querySelectorAll('.is-broken')) n.classList.remove('is-broken');
    const defs = clone.querySelector('defs')?.outerHTML || '';
    const pick = sel => {
      const node = clone.querySelector(sel);
      if (!node) return '';
      const copy = node.cloneNode(true);
      copy.removeAttribute('opacity');
      copy.removeAttribute('transform');
      return copy.outerHTML;
    };
    const pickClean = (sel, stripSels) => {
      const node = clone.querySelector(sel);
      if (!node) return '';
      const copy = node.cloneNode(true);
      copy.removeAttribute('opacity');
      copy.removeAttribute('transform');
      for (const s of stripSels) copy.querySelectorAll(s).forEach(el => el.remove());
      return copy.outerHTML;
    };
    const bodies = {
      wing: pickClean('#wyrm-sail', ['#wyrm-wing-aura']),
      wingT2: pick('.evo-wing-t2'),
      wingT1: pick('.evo-wing-t1'),
      wingT0: pick('.evo-wing-t0'),
      spines: pick('#wyrm-spines'),
      neck: pickClean('#wyrm-neck', ['#wyrm-spines', '#wyrm-armor', '#wyrm-claw']),
      fissure0: pick('.evo-fissure-1'),
      fissure1: pick('.evo-fissure-2'),
      fissure2: pick('.evo-fissure-3'),
      plate0: pick('.evo-plate[data-plate="0"]'),
      plate1: pick('.evo-plate[data-plate="1"]'),
      plate2: pick('.evo-plate[data-plate="2"]'),
      claw: pick('#wyrm-claw'),
      horns: pick('#wyrm-horns'),
      fins: pick('#wyrm-fins'),
      maw: pickClean('#wyrm-maw', ['#wyrm-throat-fire']),
      jaw: pick('#wyrm-jaw'),
      skull: pickClean('#wyrm-head', ['#wyrm-horns', '#wyrm-fins', '#wyrm-maw', '#wyrm-jaw', '#wyrm-crest-aura', '#wyrm-eye', '#wyrm-brow', '#wyrm-idle-smoke', '#wyrm-idle-flame']),
      crestT2: pick('.evo-crest-t2'),
      crestT1: pick('.evo-crest-t1'),
      crestT0: pick('.evo-crest-t0'),
      brow: pick('#wyrm-brow'),
      smoke: pick('#wyrm-idle-smoke'),
      flame: pick('#wyrm-idle-flame')
    };
    const jobs = PUPPET_PARTS.map(([key, box]) => {
      const body = bodies[key];
      if (!body) return Promise.resolve();
      const [bx, by, bw, bh] = box;
      const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="${bw}" height="${bh}" viewBox="${bx} ${by} ${bw} ${bh}" stroke-linejoin="round" stroke-linecap="round">${defs}${body}</svg>`;
      return loadSvgImg(markup).then(img => puppet.images.set(key, { img, bx, by, bw, bh }));
    });
    Promise.all(jobs).then(() => {
      puppet.imagesReady = true;
      puppet.decoding = false;
      syncPuppet();
    }).catch(() => {
      puppet.decoding = false;
    });
  }

  function syncPuppet() {
    if (!puppet.imagesReady || !plateEl || !puppet.canvas) return;
    const W = plateEl.clientWidth, H = plateEl.clientHeight;
    if (!W || !H) return;
    plateBox = plateEl.getBoundingClientRect();
    const s = Math.min(W / VB_W, H / VB_H);
    const ox = (W - VB_W * s) * .5 - VB_X * s;
    const oy = (H - VB_H * s) - VB_Y * s;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    puppet.W = W; puppet.H = H; puppet.s = s; puppet.ox = ox; puppet.oy = oy;
    puppet.sxCss = plateBox.width / W; puppet.syCss = plateBox.height / H; puppet.dpr = dpr;

    const cw = Math.max(1, Math.round(W * 1.36 * dpr));
    const ch = Math.max(1, Math.round(H * 1.18 * dpr));
    if (puppet.canvas.width !== cw) puppet.canvas.width = cw;
    if (puppet.canvas.height !== ch) puppet.canvas.height = ch;

    const scaleKey = `${Math.round(s * dpr * 40)}`;
    if (puppet.bakeKey !== scaleKey) {
      puppet.bakeKey = scaleKey;
      const mult = s * dpr;
      for (const [key, entry] of puppet.images) {
        let bmp = puppet.bitmaps.get(key);
        if (!bmp) {
          bmp = document.createElement('canvas');
          puppet.bitmaps.set(key, bmp);
        }
        const pw = Math.max(4, Math.ceil(entry.bw * mult));
        const ph = Math.max(4, Math.ceil(entry.bh * mult));
        if (bmp.width !== pw || bmp.height !== ph) { bmp.width = pw; bmp.height = ph; }
        const bctx = bmp.getContext('2d');
        bctx.clearRect(0, 0, pw, ph);
        bctx.drawImage(entry.img, 0, 0, pw, ph);
      }
    }
    if (!puppet.ready) {
      puppet.ready = true;
      plateEl.classList.add('puppet-ready');
      clearRigInline();
    }
  }

  function refreshLayout() {
    winW = innerWidth;
    winH = innerHeight;
    if (field) fieldBox = field.getBoundingClientRect();
    if (grid) gridRect = grid.getBoundingClientRect();
    if (plateEl) plateBox = plateEl.getBoundingClientRect();
    headCTM = null;
    headCTMTime = 0;
    syncPuppet();
  }
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(refreshLayout);
    if (field) ro.observe(field);
    if (grid) ro.observe(grid);
    if (plateEl) ro.observe(plateEl);
  }
  addEventListener('resize', refreshLayout);
  setTimeout(initPuppet, 0);

  function options(fast, allowSkip) {
    quick = fast; canSkip = allowSkip;
    document.body.classList.toggle('fast', fast);
  }
  const quiet = () => pref.matches;
  const unavailable = () => quiet() || document.hidden;

  const rig = {
    raf: 0,
    last: 0,
    phase: 0,
    blinkTimer: 2.8,
    blinkState: 0,
    idleLookTimer: 1.6,
    gazeTarget: null,
    gazeExpire: 0,
    gaze: { x: 0, y: 0 },
    pupil: 1,
    pupilTarget: 1,
    jaw: 0,
    jawTarget: 0,
    throat: 0,
    throatTarget: 0,
    brow: 0,
    browTarget: 0,
    headX: 0, headY: 0, headRot: 0,
    headXTarget: 0, headYTarget: 0, headRotTarget: 0,
    neckRot: 0, neckScale: 1,
    neckRotTarget: 0, neckScaleTarget: 1,
    wingRot: 0, wingScale: 1,
    wingRotTarget: 0, wingScaleTarget: 1,
    override: null,
    lastFire: null,
    breathAge: 0,
    spinEngage: 0,
    crown: { angle: 0, velocity: 0 },
    frill: { angle: 0, velocity: 0 },
    membrane: { angle: 0, velocity: 0 },
    dorsal: { angle: 0, velocity: 0 },
    talon: { angle: 0, velocity: 0 }
  };

  function currentArmor() {
    const raw = Number(portrait?.dataset.armor);
    return Number.isInteger(raw) && raw >= 0 && raw <= 3 ? raw : 3;
  }

  function clearRigInline() {
    for (const el of [neck, head, wing, jaw, tongue, brow, eye, gazeEl, pupilEl, glintEl, horns, fins, sail, spines, claw, smoke, flame]) {
      if (el) { el.style.transform = ''; el.removeAttribute('transform'); }
    }
    if (throatFire) throatFire.style.opacity = '0';
    clearBreath();
  }

  function resetRig() {
    rig.override = null;
    rig.gazeTarget = null;
    rig.gazeExpire = 0;
    rig.gaze.x = rig.gaze.y = 0;
    rig.pupil = rig.pupilTarget = 1;
    rig.jaw = rig.jawTarget = 0;
    rig.throat = rig.throatTarget = 0;
    rig.brow = rig.browTarget = 0;
    rig.headX = rig.headY = rig.headRot = 0;
    rig.headXTarget = rig.headYTarget = rig.headRotTarget = 0;
    rig.neckRot = rig.neckRotTarget = 0;
    rig.neckScale = rig.neckScaleTarget = 1;
    rig.wingRot = rig.wingRotTarget = 0;
    rig.wingScale = rig.wingScaleTarget = 1;
    rig.spinEngage = 0;
    for (const hinge of [rig.crown, rig.frill, rig.membrane, rig.dorsal, rig.talon]) {
      hinge.angle = hinge.velocity = 0;
    }
    if (portrait) portrait.classList.remove('hurt', 'hurt-1', 'hurt-2', 'hurt-3', 'charge', 'breach', 'yield', 'guard');
    clearRigInline();
    ensureRigLoop();
  }

  function lookAtScreen(x, y, holdMs = 1400, pupil = 0.78) {
    rig.gazeTarget = { x, y };
    rig.gazeExpire = performance.now() + holdMs;
    rig.pupilTarget = pupil;
    headCTM = null;
  }

  function lookAtEl(el, holdMs = 1400, pupil = 0.78) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    lookAtScreen(r.left + r.width * .5, r.top + r.height * .5, holdMs, pupil);
  }

  function watchReel(colEl, colIndex) {
    if (unavailable() || !colEl) return;
    const r = colEl.getBoundingClientRect();
    if (!r.width) return;
    lookAtScreen(r.left + r.width * .5, r.top + r.height * (.35 + (colIndex % 2) * .28), 750, 0.74);
    rig.browTarget = 2.2;
  }

  function focusBoard(cells) {
    if (unavailable()) return;
    if (cells && cells.length) {
      let sx = 0, sy = 0, n = 0;
      for (const c of cells) {
        const r = c.getBoundingClientRect();
        if (r.width) { sx += r.left + r.width * .5; sy += r.top + r.height * .5; n++; }
      }
      if (n) {
        lookAtScreen(sx / n, sy / n, 1500, 0.62);
        rig.browTarget = 3.2;
        return;
      }
    }
    rig.gazeTarget = null;
    rig.pupilTarget = 1;
    rig.browTarget = 0;
  }

  function xformPt(x, y, px, py, deg, sx = 1, sy = 1, tx = 0, ty = 0) {
    const rad = deg * Math.PI / 180, c = Math.cos(rad), sn = Math.sin(rad);
    const dx = (x - px) * sx, dy = (y - py) * sy;
    return { x: px + tx + dx * c - dy * sn, y: py + ty + dx * sn + dy * c };
  }

  function viewToScreen(vx, vy) {
    if (!plateBox || !plateBox.width) plateBox = plateEl?.getBoundingClientRect();
    if (!plateBox || !plateBox.width) return null;
    return {
      x: plateBox.left + (puppet.ox + vx * puppet.s) * puppet.sxCss,
      y: plateBox.top + (puppet.oy + vy * puppet.s) * puppet.syCss,
      size: puppet.s * puppet.sxCss
    };
  }

  function neckToScreen(lx, ly) {
    const p = xformPt(lx, ly, 245, 510, rig.neckRot, rig.neckScale, 1 + (rig.neckScale - 1) * .45);
    const s = viewToScreen(p.x, p.y);
    return s && { ...s, angle: rig.neckRot * Math.PI / 180 };
  }

  function headToScreen(lx, ly) {
    const p = xformPt(lx, ly, 214, 258, rig.headRot, 1, 1, rig.headX, rig.headY);
    const s = viewToScreen(p.x, p.y);
    return s && { ...s, angle: rig.headRot * Math.PI / 180 };
  }

  function jawToScreen(lx, ly) {
    const j = xformPt(lx, ly, 244, 294, rig.jaw);
    return headToScreen(j.x, j.y);
  }

  function dragonPoint(lx, ly) {
    if (puppet.ready && !quiet()) return neckToScreen(lx, ly);
    return null;
  }

  function worldToLocalGaze(screenX, screenY, m) {
    if (puppet.ready && !quiet() && plateBox && plateBox.width) {
      const eyeS = headToScreen(255, 211);
      if (!eyeS) return { x: 2, y: 0 };
      const dx = (screenX - eyeS.x) / (puppet.s * puppet.sxCss || 1);
      const dy = (screenY - eyeS.y) / (puppet.s * puppet.syCss || 1);
      const rad = -rig.headRot * Math.PI / 180, c = Math.cos(rad), sn = Math.sin(rad);
      const lx = dx * c - dy * sn, ly = dx * sn + dy * c;
      const len = Math.hypot(lx, ly) || 1;
      const strength = Math.min(1, len / 180);
      return {
        x: Math.max(-5.2, Math.min(6.2, (lx / len) * 6.0 * strength)),
        y: Math.max(-3.0, Math.min(4.2, (ly / len) * 4.0 * strength))
      };
    }
    if (!m) return { x: 2, y: 0 };
    const eyeSX = m.a * 255 + m.c * 211 + m.e;
    const eyeSY = m.b * 255 + m.d * 211 + m.f;
    const dx = screenX - eyeSX;
    const dy = screenY - eyeSY;
    const det = m.a * m.d - m.b * m.c;
    if (Math.abs(det) < 1e-6) return { x: 0, y: 0 };
    const lx = (m.d * dx - m.c * dy) / det;
    const ly = (-m.b * dx + m.a * dy) / det;
    const len = Math.hypot(lx, ly) || 1;
    const strength = Math.min(1, len / 180);
    return {
      x: Math.max(-5.2, Math.min(6.2, (lx / len) * 6.0 * strength)),
      y: Math.max(-3.0, Math.min(4.2, (ly / len) * 4.0 * strength))
    };
  }

  function clearBreath() {
    rig.breathAge = 0;
    puppet.smokeOp = 0; puppet.smokeU = 0;
    puppet.flameOp = 0; puppet.flameFlick = 0;
    if (!puppet.ready) {
      for (const el of [smoke, flame]) if (el) { el.style.opacity = '0'; el.style.transform = ''; }
    }
  }

  function breathe(dt) {
    if (spinButton?.disabled || active || rig.override) {
      if (rig.breathAge) clearBreath();
      return 0;
    }
    rig.breathAge += dt;
    const drift = rig.breathAge % 4.6 - 1.5;
    const u = clamp(drift / 1.48);
    puppet.smokeU = u;
    puppet.smokeOp = .72 * Math.sin(Math.PI * u) ** 1.4;
    if (!puppet.ready && smoke) {
      smoke.style.opacity = puppet.smokeOp.toFixed(3);
      if (u > 0 && u < 1) {
        smoke.style.transform = `translate(${(12 * u).toFixed(2)}px,${(-17 * u).toFixed(2)}px) scale(${(.38 + .62 * u).toFixed(3)})`;
      }
    }
    const phase = rig.breathAge % 12.8 - 3.85;
    if (phase >= 0 && phase < dt && !document.querySelector('dialog[open]')) LairAudio.play('puff');
    const flick = clamp(phase / .72);
    const tongueWave = Math.sin(Math.PI * flick) ** .75;
    puppet.flameFlick = flick;
    puppet.flameOp = tongueWave;
    if (!puppet.ready && flame) {
      flame.style.opacity = tongueWave.toFixed(3);
      if (tongueWave > .005) {
        flame.style.transform = `rotate(${(-3 + 7 * Math.sin(flick * 13)).toFixed(2)}deg) scale(${(.23 + 1.33 * tongueWave).toFixed(3)},${(.5 + .82 * tongueWave).toFixed(3)})`;
      }
    }
    return 6 * tongueWave + .9 * Math.sin(Math.PI * clamp(drift / .84));
  }

  function drawPart(wctx, key, alpha = 1) {
    if (alpha <= .005) return;
    const bmp = puppet.bitmaps.get(key), meta = puppet.images.get(key);
    if (!bmp || !meta) return;
    if (alpha < .999) {
      wctx.save();
      wctx.globalAlpha *= alpha;
      wctx.drawImage(bmp, meta.bx, meta.by, meta.bw, meta.bh);
      wctx.restore();
    } else {
      wctx.drawImage(bmp, meta.bx, meta.by, meta.bw, meta.bh);
    }
  }

  function drawPuppet(now, armor, lidSquint, crownAngle, frillAngle, sailSkew, dorsalAngle, talonAngle) {
    const wctx = puppet.ctx;
    if (!wctx || !puppet.W || !puppet.H) return;
    const dpr = puppet.dpr, s = puppet.s;
    const padX = puppet.W * .18, padY = puppet.H * .14;
    wctx.setTransform(1, 0, 0, 1, 0, 0);
    wctx.clearRect(0, 0, puppet.canvas.width, puppet.canvas.height);
    wctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (padX + puppet.ox), dpr * (padY + puppet.oy));

    const broken = 3 - armor;
    const magmaPulse = .94 + .06 * Math.sin(now * .00262);
    const crestPulse = .92 + .08 * Math.sin(now * .00299);
    const hotThroat = armor === 0 || portrait.classList.contains('charge') || portrait.classList.contains('hurt-2') || portrait.classList.contains('hurt-3') || portrait.classList.contains('breach') || document.body.classList.contains('vault');

    // 1. Wing + Sail + Wing Aura
    wctx.save();
    wctx.translate(168, 378);
    wctx.rotate(rig.wingRot * Math.PI / 180);
    wctx.scale(rig.wingScale, 1);
    wctx.translate(-168, -378);
    wctx.translate(150, 260);
    wctx.transform(1, 0, Math.tan(sailSkew * Math.PI / 180), 1, 0, 0);
    wctx.translate(-150, -260);
    drawPart(wctx, 'wing');
    if (armor === 2) drawPart(wctx, 'wingT2');
    else if (armor === 1) drawPart(wctx, 'wingT1');
    else if (armor === 0) drawPart(wctx, 'wingT0', crestPulse);
    wctx.restore();

    // 2. Neck + Dorsal Spines + Fissures + Destructible Plates + Foreclaw
    wctx.save();
    wctx.translate(245, 510);
    wctx.rotate(rig.neckRot * Math.PI / 180);
    wctx.scale(rig.neckScale, 1 + (rig.neckScale - 1) * .45);
    wctx.translate(-245, -510);

    wctx.save();
    wctx.translate(158, 340);
    wctx.rotate(dorsalAngle * Math.PI / 180);
    wctx.translate(-158, -340);
    drawPart(wctx, 'spines');
    wctx.restore();

    drawPart(wctx, 'neck');

    for (let i = 0; i < 3; i++) {
      if (i < broken) drawPart(wctx, `fissure${i}`, magmaPulse);
    }
    for (let i = 2; i >= 0; i--) {
      if (i >= broken) drawPart(wctx, `plate${i}`);
    }

    wctx.save();
    wctx.translate(168, 456);
    wctx.rotate(talonAngle * Math.PI / 180);
    wctx.translate(-168, -456);
    drawPart(wctx, 'claw');
    wctx.restore();
    wctx.restore();

    // 3. Head + Horns + Cheek Fins + Maw/Throat Fire + Articulated Jaw + Skull + Crest Aura + Live Eye + Brow + Idle Smoke/Flame
    wctx.save();
    wctx.translate(214 + rig.headX, 258 + rig.headY);
    wctx.rotate(rig.headRot * Math.PI / 180);
    wctx.translate(-214, -258);

    wctx.save();
    wctx.translate(224, 190);
    wctx.rotate(crownAngle * Math.PI / 180);
    wctx.translate(-224, -190);
    drawPart(wctx, 'horns');
    wctx.restore();

    wctx.save();
    wctx.translate(184, 252);
    wctx.rotate(frillAngle * Math.PI / 180);
    wctx.translate(-184, -252);
    drawPart(wctx, 'fins');
    wctx.restore();

    drawPart(wctx, 'maw');
    const throatAlpha = clamp(rig.throat);
    if (throatAlpha > .005) {
      wctx.save();
      wctx.globalAlpha = throatAlpha;
      wctx.translate(306, 268);
      wctx.rotate(-11 * Math.PI / 180);
      wctx.scale(54, 22);
      const tg = wctx.createRadialGradient(-.12, 0, 0, 0, 0, 1.15);
      if (hotThroat) {
        tg.addColorStop(0, '#fff8c4');
        tg.addColorStop(.34, '#ffb02e');
        tg.addColorStop(.7, 'rgba(240,77,22,.78)');
        tg.addColorStop(1, 'rgba(130,30,10,0)');
      } else {
        tg.addColorStop(0, '#f7ffe0');
        tg.addColorStop(.34, '#52ffa8');
        tg.addColorStop(.7, 'rgba(18,184,112,.75)');
        tg.addColorStop(1, 'rgba(6,61,44,0)');
      }
      wctx.fillStyle = tg;
      wctx.beginPath();
      wctx.arc(0, 0, 1.15, 0, Math.PI * 2);
      wctx.fill();
      wctx.restore();
    }

    wctx.save();
    wctx.translate(244, 294);
    wctx.rotate(rig.jaw * Math.PI / 180);
    wctx.translate(-244, -294);
    drawPart(wctx, 'jaw');
    wctx.restore();

    drawPart(wctx, 'skull');
    if (armor === 2) drawPart(wctx, 'crestT2');
    else if (armor === 1) drawPart(wctx, 'crestT1');
    else if (armor === 0) drawPart(wctx, 'crestT0', crestPulse);

    // Live Crisp Canvas Eye (tracks gaze, dilates pupil, blinks, shifts molten color by armor)
    wctx.save();
    wctx.translate(255, 211);
    wctx.scale(1, Math.max(.06, lidSquint));
    wctx.translate(-255, -211);

    const haloAlpha = [1, .88, .68, .46][armor] ?? .46;
    wctx.save();
    wctx.globalAlpha = haloAlpha;
    wctx.translate(256, 211);
    wctx.scale(34, 18);
    const eg = wctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    eg.addColorStop(0, 'rgba(255,228,122,.92)');
    eg.addColorStop(.48, 'rgba(255,119,28,.48)');
    eg.addColorStop(1, 'rgba(255,51,0,0)');
    wctx.fillStyle = eg;
    wctx.beginPath();
    wctx.arc(0, 0, 1, 0, Math.PI * 2);
    wctx.fill();
    wctx.restore();

    wctx.fillStyle = '#110812';
    wctx.strokeStyle = '#08121c';
    wctx.lineWidth = 2.4;
    wctx.fill(eyeRimPath);
    wctx.stroke(eyeRimPath);

    const pal = irisPalettes[armor] || irisPalettes[3];
    const ig = wctx.createLinearGradient(238, 197, 268, 221);
    ig.addColorStop(0, pal[0]);
    ig.addColorStop(.33, pal[1]);
    ig.addColorStop(.67, pal[2]);
    ig.addColorStop(1, pal[3]);
    wctx.fillStyle = ig;
    wctx.strokeStyle = '#ffbf48';
    wctx.lineWidth = 1.05;
    wctx.fill(eyeIrisPath);
    wctx.stroke(eyeIrisPath);

    wctx.save();
    wctx.clip(eyeIrisPath);
    wctx.save();
    wctx.translate(rig.gaze.x, rig.gaze.y);
    wctx.strokeStyle = 'rgba(255,247,188,.88)';
    wctx.lineWidth = 1.3;
    wctx.setLineDash([2.2, 2.8]);
    wctx.beginPath();
    wctx.arc(255, 211, 13.5, 0, Math.PI * 2);
    wctx.stroke();
    wctx.strokeStyle = 'rgba(255,92,20,.8)';
    wctx.lineWidth = 1.5;
    wctx.setLineDash([1.6, 2.2]);
    wctx.beginPath();
    wctx.arc(255, 211, 8.5, 0, Math.PI * 2);
    wctx.stroke();
    wctx.setLineDash([]);
    wctx.fillStyle = 'rgba(255,245,170,.55)';
    wctx.beginPath();
    wctx.arc(255, 211, 5, 0, Math.PI * 2);
    wctx.fill();

    wctx.translate(255, 211);
    wctx.scale(rig.pupil, 1);
    wctx.translate(-255, -211);
    wctx.fillStyle = '#0b050e';
    wctx.fill(eyePupilOuter);
    wctx.fillStyle = 'rgba(82,29,22,.68)';
    wctx.fill(eyePupilInner);
    wctx.restore();

    wctx.save();
    wctx.translate(rig.gaze.x * .22, rig.gaze.y * .22);
    wctx.fillStyle = 'rgba(58,13,18,.46)';
    wctx.fill(eyeLidShade);
    wctx.save();
    wctx.translate(247, 206);
    wctx.rotate(-16 * Math.PI / 180);
    wctx.fillStyle = 'rgba(255,255,255,.96)';
    wctx.beginPath();
    wctx.ellipse(0, 0, 3.8, 2.2, 0, 0, Math.PI * 2);
    wctx.fill();
    wctx.restore();
    wctx.fillStyle = 'rgba(255,246,189,.88)';
    wctx.beginPath();
    wctx.arc(263, 215, 1.5, 0, Math.PI * 2);
    wctx.fill();
    wctx.restore();
    wctx.restore();
    wctx.restore();

    wctx.save();
    wctx.translate(256, 198 + rig.brow * .28);
    wctx.rotate(rig.brow * Math.PI / 180);
    wctx.translate(-256, -198);
    drawPart(wctx, 'brow');
    wctx.restore();

    if (puppet.smokeOp > .005 && puppet.smokeU > 0 && puppet.smokeU < 1) {
      const su = puppet.smokeU;
      wctx.save();
      wctx.translate(383 + 12 * su, 248 - 17 * su);
      wctx.scale(.38 + .62 * su, .38 + .62 * su);
      wctx.translate(-383, -248);
      drawPart(wctx, 'smoke', puppet.smokeOp);
      wctx.restore();
    }
    if (puppet.flameOp > .005) {
      const fw = puppet.flameOp, fl = puppet.flameFlick;
      wctx.save();
      wctx.translate(382, 249);
      wctx.rotate((-3 + 7 * Math.sin(fl * 13)) * Math.PI / 180);
      wctx.scale(.23 + 1.33 * fw, .5 + .82 * fw);
      wctx.translate(-382, -249);
      drawPart(wctx, 'flame', fw);
      wctx.restore();
    }
    wctx.restore();
  }

  function flex(hinge, target, stiffness, friction, dt) {
    hinge.velocity = (hinge.velocity + (target - hinge.angle) * stiffness * dt) * Math.exp(-friction * dt);
    hinge.angle += hinge.velocity * dt;
    return hinge.angle;
  }

  function stepRig(now) {
    rig.raf = 0;
    if (unavailable() || !head || (mainEl && mainEl.hidden)) {
      clearRigInline();
      return;
    }
    const dt = rig.last ? Math.min(0.05, Math.max(0.001, (now - rig.last) / 1000)) : 0.016;
    rig.last = now;

    const armor = currentArmor();
    const rage = 3 - armor;
    const spent = armor === 0 && !rig.override;
    const speedFactor = spent ? .57 : 1 + rage * .22;
    rig.phase += dt * (Math.PI * 2 / 4.8) * speedFactor;

    const breathNeck = Math.sin(rig.phase);
    const breathHead = Math.sin(rig.phase - 0.75);
    const breathWing = Math.sin(rig.phase - 0.35);

    rig.blinkTimer -= dt;
    if (rig.blinkTimer <= 0 && !rig.override?.noBlink) {
      rig.blinkState = 1;
      rig.blinkTimer = 3.2 + (Math.sin(now * 0.0017) * .5 + .5) * 3.8;
    }
    if (rig.blinkState > 0) {
      rig.blinkState = Math.max(0, rig.blinkState - dt * 5.8);
    }

    if (!rig.override && (!rig.gazeTarget || now > rig.gazeExpire)) {
      rig.idleLookTimer -= dt;
      if (rig.idleLookTimer <= 0 && grid) {
        const gr = gridRect && gridRect.width > 0 ? gridRect : (gridRect = grid.getBoundingClientRect());
        if (gr.width > 0) {
          const rx = gr.left + gr.width * (.22 + ((Math.sin(now * 0.0009) * .5 + .5) * .56));
          const ry = gr.top + gr.height * (.24 + ((Math.cos(now * 0.0013) * .5 + .5) * .52));
          rig.gazeTarget = { x: rx, y: ry };
          rig.gazeExpire = now + 2200;
        }
        rig.idleLookTimer = 3.2 + (Math.cos(now * 0.0011) * .5 + .5) * 2.8;
      }
      if (!rig.gazeTarget || now > rig.gazeExpire) {
        rig.pupilTarget = 1 - rage * 0.09;
      }
    }

    const stance = [
      { headRot: 7.4, headX: -5, headY: 11, neckRot: 2.8, wingRot: 6.2, wingScale: .93, jaw: 3.2, throat: .18, brow: 1.3, lid: .66 },
      { headRot: -3.1, headX: 6, headY: -1, neckRot: 1.8, wingRot: -3.2, wingScale: 1.07, jaw: 8.6, throat: .62, brow: 5.8, lid: .84 },
      { headRot: -2.4, headX: 1, headY: -2, neckRot: -.6, wingRot: -1.6, wingScale: 1.03, jaw: 3.0, throat: .22, brow: 2.8, lid: .93 },
      { headRot: -.6, headX: 0, headY: 0, neckRot: 0, wingRot: .6, wingScale: 1.0, jaw: 1.2, throat: .12, brow: .9, lid: 1 }
    ][armor];
    const exhale = breathe(dt);

    let targetGaze = { x: 0, y: 0 };
    if (rig.gazeTarget) {
      if (!puppet.ready && (!headCTM || now - headCTMTime > 180)) {
        headCTM = head.getScreenCTM();
        headCTMTime = now;
      }
      targetGaze = worldToLocalGaze(rig.gazeTarget.x, rig.gazeTarget.y, headCTM);
    }

    const damp = (cur, tgt, rate) => cur + (tgt - cur) * (1 - Math.exp(-dt * rate));
    rig.spinEngage = damp(rig.spinEngage, films !== null && !rig.override ? 1 : 0, 9);

    if (rig.override) {
      const ov = rig.override;
      rig.headXTarget = ov.headX ?? stance.headX;
      rig.headYTarget = ov.headY ?? stance.headY;
      rig.headRotTarget = ov.headRot ?? stance.headRot;
      rig.neckRotTarget = ov.neckRot ?? stance.neckRot;
      rig.neckScaleTarget = ov.neckScale ?? 1;
      rig.wingRotTarget = ov.wingRot ?? stance.wingRot;
      rig.wingScaleTarget = ov.wingScale ?? stance.wingScale;
      rig.jawTarget = ov.jaw ?? stance.jaw;
      rig.throatTarget = ov.throat ?? stance.throat;
      rig.browTarget = ov.brow ?? stance.brow;
      if (ov.pupil !== undefined) rig.pupilTarget = ov.pupil;
    } else {
      const gazeHeadBias = targetGaze.y * .45;
      const se = rig.spinEngage;
      rig.headXTarget = stance.headX + breathHead * 2.2 + 4.2 * se;
      rig.headYTarget = stance.headY - breathHead * 3.0 - 2.2 * se;
      rig.headRotTarget = stance.headRot - breathHead * (2.4 + rage * .4) + gazeHeadBias - 2.5 * se;
      rig.neckRotTarget = stance.neckRot - breathNeck * (1.4 + rage * .38);
      rig.neckScaleTarget = 1 + (breathNeck * .5 + .5) * (.018 + rage * .006) + .014 * se;
      rig.wingRotTarget = stance.wingRot - breathWing * (3.2 + rage * .75) - 4.2 * se;
      rig.wingScaleTarget = stance.wingScale + (breathWing * .5 + .5) * .038 + .055 * se;
      rig.jawTarget = stance.jaw + exhale + (breathHead * .5 + .5) * (1.8 + rage * .38) + 3.6 * se;
      rig.throatTarget = stance.throat * (.76 + .24 * breathNeck) + exhale * .15 + .18 * se;
      rig.browTarget = stance.brow + 2.4 * se;
    }

    const rate = rig.override?.snapRate || 10.5;
    rig.gaze.x = damp(rig.gaze.x, targetGaze.x, 13);
    rig.gaze.y = damp(rig.gaze.y, targetGaze.y, 13);
    rig.pupil = damp(rig.pupil, rig.pupilTarget, 12);
    rig.jaw = damp(rig.jaw, rig.jawTarget, rate);
    rig.throat = damp(rig.throat, rig.throatTarget, 11);
    rig.brow = damp(rig.brow, rig.browTarget, 11);
    rig.headX = damp(rig.headX, rig.headXTarget, rate);
    rig.headY = damp(rig.headY, rig.headYTarget, rate);
    rig.headRot = damp(rig.headRot, rig.headRotTarget, rate);
    rig.neckRot = damp(rig.neckRot, rig.neckRotTarget, rate);
    rig.neckScale = damp(rig.neckScale, rig.neckScaleTarget, 8.5);
    const yielding = portrait.classList.contains('yield');
    const wingAngle = yielding ? 9 : Math.max(-20, Math.min(12, rig.wingRotTarget));
    const span = yielding ? .91 : Math.max(.88, Math.min(1.25, rig.wingScaleTarget));
    rig.wingRot = damp(rig.wingRot, wingAngle, 7.6);
    rig.wingScale = damp(rig.wingScale, span, 6.2);
    const crown = flex(rig.crown, rig.headRot - .75 * breathNeck, 95, 13, dt);
    const frill = flex(rig.frill, rig.headRot + .3 * rig.jaw, 115, 11, dt);
    const membrane = flex(rig.membrane, rig.wingRot - .72 * breathWing, 70, 10, dt);
    const dorsal = flex(rig.dorsal, rig.neckRot + .42 * rig.headRot, 88, 12, dt);
    const talon = flex(rig.talon, -3.2 * rig.spinEngage - Math.max(0, -rig.headRot) * .22 + breathNeck * .8, 92, 11, dt);

    const lidSquint = rig.override?.eyeScaleY ?? (rig.blinkState > 0 ? stance.lid * (1 - Math.sin(rig.blinkState * Math.PI) * .92) : (yielding ? .52 : stance.lid));
    const crownAngle = Math.max(-3.6, Math.min(3.6, (crown - rig.headRot) * .38));
    const frillAngle = Math.max(-6.5, Math.min(6.5, (frill - rig.headRot) * .72));
    const sailSkew = Math.max(-2.2, Math.min(2.2, (rig.wingRot - membrane) * -.52));
    const dorsalAngle = Math.max(-3.2, Math.min(3.2, (dorsal - rig.neckRot) * .42));
    const talonAngle = Math.max(-5, Math.min(4, talon));

    if (!puppet.ready) {
      if (puppet.imagesReady) syncPuppet();
      else if (!puppet.decoding) initPuppet();
    }

    if (puppet.ready) {
      if (winW !== innerWidth || winH !== innerHeight) refreshLayout();
      drawPuppet(now, armor, lidSquint, crownAngle, frillAngle, sailSkew, dorsalAngle, talonAngle);
    } else {
      if (neck) neck.style.transform = `rotate(${rig.neckRot.toFixed(2)}deg) scale(${rig.neckScale.toFixed(4)},${(1 + (rig.neckScale - 1) * .45).toFixed(4)})`;
      if (head) head.style.transform = `translate(${rig.headX.toFixed(2)}px,${rig.headY.toFixed(2)}px) rotate(${rig.headRot.toFixed(2)}deg)`;
      if (wing) wing.style.transform = `rotate(${rig.wingRot.toFixed(2)}deg) scaleX(${rig.wingScale.toFixed(4)})`;
      if (horns) horns.style.transform = `rotate(${crownAngle.toFixed(2)}deg)`;
      if (fins) fins.style.transform = `rotate(${frillAngle.toFixed(2)}deg)`;
      if (sail) sail.style.transform = `skewX(${sailSkew.toFixed(2)}deg)`;
      if (spines) spines.style.transform = `rotate(${dorsalAngle.toFixed(2)}deg)`;
      if (claw) claw.style.transform = `rotate(${talonAngle.toFixed(2)}deg)`;
      if (jaw) jaw.style.transform = `rotate(${rig.jaw.toFixed(2)}deg)`;
      if (tongue) tongue.style.transform = `translateY(${(rig.jaw * .12).toFixed(2)}px)`;
      if (brow) brow.style.transform = `rotate(${rig.brow.toFixed(2)}deg) translateY(${(rig.brow * .28).toFixed(2)}px)`;
      if (eye) eye.style.transform = `scaleY(${Math.max(0.06, lidSquint).toFixed(3)})`;
      if (gazeEl) gazeEl.style.transform = `translate(${rig.gaze.x.toFixed(2)}px,${rig.gaze.y.toFixed(2)}px)`;
      if (pupilEl) pupilEl.style.transform = `scaleX(${rig.pupil.toFixed(3)})`;
      if (glintEl) glintEl.style.transform = `translate(${(rig.gaze.x * .22).toFixed(2)}px,${(rig.gaze.y * .22).toFixed(2)}px)`;
      if (throatFire) throatFire.style.opacity = clamp(rig.throat).toFixed(3);
    }

    rig.raf = requestAnimationFrame(stepRig);
  }

  function ensureRigLoop() {
    if (!rig.raf && !unavailable() && head) {
      rig.last = 0;
      rig.raf = requestAnimationFrame(stepRig);
    }
  }

  function settleMotion() {
    active?.();
    rig.override = null;
    for (const animation of document.getAnimations()) {
      if (!animation.effect?.target?.closest?.('#grid .film, #grid .reel, #grid .strip-shell')) continue;
      if (animation.effect.getComputedTiming().endTime !== Infinity) animation.finish();
    }
  }
  function sync() {
    document.body.classList.toggle('quiet', quiet());
    if (quiet()) {
      settleMotion();
      if (rig.raf) { cancelAnimationFrame(rig.raf); rig.raf = 0; }
      clearRigInline();
    } else {
      ensureRigLoop();
    }
  }
  let skipAfter = Infinity, skipped = false;
  let films = null;
  function skip() {
    if (!canSkip) return;
    if (films) {
      films.hurry = true;
      for (const a of films) a.updatePlaybackRate(3);
    } else if (active && performance.now() >= skipAfter) {
      skipped = true;
      LairAudio.cut();
      active();
    }
  }

  function rolling(on) { films = on ? [] : null; }
  function addFilm(animation) {
    if (!films) return;
    films.push(animation);
    if (films.hurry) animation.updatePlaybackRate(3);
  }
  document.addEventListener('click', e => { if (!e.target.closest('button,dialog')) skip(); });
  document.addEventListener('keydown', e => {
    if (!e.repeat && e.key === 'Escape' && !$('#guide').open) skip();
  });
  pref.addEventListener('change', sync);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      settleMotion();
      if (rig.raf) { cancelAnimationFrame(rig.raf); rig.raf = 0; }
      clearRigInline();
    } else {
      ensureRigLoop();
    }
  });
  sync();

  const ease = k => 1 - (1 - k) ** 3;
  const columns = 5;

  function frame(duration, draw, cleanup = () => {}) {
    return new Promise((resolve, reject) => {
      let id, previous, done = false;
      const start = performance.now();
      function end(error) {
        if (done) return;
        done = true;
        cancelAnimationFrame(id);
        active = null;
        ctx.clearRect(0, 0, field.width, field.height);
        if (seal) seal.style.opacity = '0';
        cleanup();
        if (error) reject(error); else resolve();
      }
      function tick(now) {
        if (unavailable()) return end();
        if (previous !== undefined) density(now - previous);
        previous = now;
        const elapsed = Math.max(0, now - start) * (quick ? 2.6 : 1);
        try { draw(clamp(elapsed / duration), elapsed, space()); }
        catch (error) { return end(error); }
        if (elapsed < duration) id = requestAnimationFrame(tick);
        else end();
      }
      active = end;
      if (unavailable()) end();
      else {
        refreshLayout();
        id = requestAnimationFrame(tick);
      }
    });
  }

  function space() {
    if (!fieldBox || !fieldBox.width || winW !== innerWidth || winH !== innerHeight) {
      refreshLayout();
    }
    const b = fieldBox || field.getBoundingClientRect();
    surface(ctx, b.width, b.height);
    return b;
  }
  function center(el, b) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2 - b.left, y: r.top + r.height / 2 - b.top, w: r.width, h: r.height };
  }
  function svgPoint(lx, ly, b, node = head) {
    const matrix = node?.getScreenCTM();
    return matrix && {
      x: matrix.a * lx + matrix.c * ly + matrix.e - b.left,
      y: matrix.b * lx + matrix.d * ly + matrix.f - b.top,
      size: Math.hypot(matrix.a, matrix.b),
      angle: Math.atan2(matrix.b, matrix.a)
    };
  }
  function plateAnchor(brokenIndex, b) {
    const pt = typeof Evolution !== 'undefined' && Evolution.platePoint
      ? Evolution.platePoint(brokenIndex)
      : { cx: 218, cy: 334 };
    if (puppet.ready && !quiet()) {
      const s = neckToScreen(pt.cx, pt.cy);
      if (s) return { x: s.x - b.left, y: s.y - b.top, size: s.size, angle: s.angle };
    }
    return svgPoint(pt.cx, pt.cy, b, neck || head);
  }
  function muzzleVector(b, jawDeg = 16) {
    const bx = Number(muzzleBase?.getAttribute('cx')) || 326;
    const by = Number(muzzleBase?.getAttribute('cy')) || 260;
    const mx = Number(muzzle?.getAttribute('cx')) || 376;
    const my = (Number(muzzle?.getAttribute('cy')) || 255) + jawDeg * .32;
    const p0 = svgPoint(bx, by, b);
    const p1 = svgPoint(mx, my, b);
    if (!p0 || !p1) {
      const m = muzzle ? center(muzzle, b) : { x: b.width * .25, y: b.height * .4 };
      return { x: m.x, y: m.y, ux: 1, uy: 0, size: 1 };
    }
    const dx = p1.x - p0.x, dy = p1.y - p0.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: p1.x, y: p1.y, ux: dx / len, uy: dy / len, size: p1.size };
  }
  function title(small, strong) {
    if (!seal) return;
    seal.querySelector('small').textContent = small;
    seal.querySelector('strong').textContent = strong;
    seal.querySelector('b').textContent = '';
  }
  function showTitle(b, opacity) {
    if (!seal || opacity <= 0) return;
    const board = center(grid, b);
    seal.style.left = `${board.x}px`;
    seal.style.top = `${board.y + board.h * .26}px`;
    seal.style.opacity = opacity;
  }

  const star = (...args) => drawStar(ctx, ...args);

  const linePalette = {
    S: ['#9ff6ff', '#45d4ff'],
    C: ['#fff0a6', '#ffb732'],
    E: ['#98ffcf', '#25e08a'],
    T: ['#ffd092', '#ff7b24'],
    K: ['#ffe6a8', '#e8a238'],
    O: ['#f0c4ff', '#b95cff']
  };

  function paylines(rows, b, elapsed) {
    const opacity = clamp((620 - elapsed) / 280);
    if (!rows.length || !opacity) return;
    for (const cells of rows) {
      const sym = cells[0]?.dataset.relic;
      const [core, glow] = linePalette[sym] || ['#ffe69c', '#ffce59'];
      const a = center(cells[0], b), z = center(cells.at(-1), b);
      const reach = ease(clamp(elapsed / 230));
      const x = mix(a.x, z.x, reach);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalAlpha = opacity * .26;
      ctx.strokeStyle = glow;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(x, a.y);
      ctx.stroke();

      ctx.globalAlpha = opacity * .72;
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(x, a.y);
      ctx.stroke();

      ctx.globalAlpha = opacity * .98;
      ctx.strokeStyle = core;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(x, a.y);
      ctx.stroke();

      for (let i = 0; i < cells.length; i++) {
        const pt = center(cells[i], b);
        if (pt.x > x + 4) continue;
        const nsz = 5.2;
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y - nsz);
        ctx.lineTo(pt.x + nsz, pt.y);
        ctx.lineTo(pt.x, pt.y + nsz);
        ctx.lineTo(pt.x - nsz, pt.y);
        ctx.closePath();
        ctx.fill();
      }
      star(x, a.y, 8, '#fff9d6', opacity);
      ctx.restore();
    }
  }

  function streak(from, target, p, index, count, length) {
    const spread = (index - (count - 1) / 2) * 8;
    const arch = Math.min(74, Math.hypot(target.x - from.x, target.y - from.y) * .23);
    const path = u => ({
      x: mix(from.x, target.x, u) + spread * Math.sin(u * Math.PI),
      y: mix(from.y, target.y, u) - (arch + spread) * Math.sin(u * Math.PI)
    });
    const tip = path(p), prev = path(p - .006);
    const angle = Math.atan2(tip.y - prev.y, tip.x - prev.x);
    const tail = path(Math.max(0, p - .32)), gradient = ctx.createLinearGradient(tail.x, tail.y, tip.x, tip.y);
    gradient.addColorStop(0, '#85e4ff00');
    gradient.addColorStop(.55, '#ffd786aa');
    gradient.addColorStop(1, '#fff8de');
    ctx.save();
    ctx.lineCap = 'round';
    const w = 1.8 + Math.sin(Math.PI * p) * 2.8;
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    for (let k = 1; k <= 8; k++) {
      const q = path(mix(Math.max(0, p - .32), p, k / 8));
      ctx.lineTo(q.x, q.y);
    }
    ctx.globalAlpha = .32;
    ctx.strokeStyle = '#ffb65e';
    ctx.lineWidth = w + 6.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = gradient;
    ctx.lineWidth = w;
    ctx.stroke();

    ctx.translate(tip.x, tip.y);
    ctx.rotate(angle);
    ctx.scale(length, length);
    ctx.fillStyle = '#fff5cb';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-.22, -.095);
    ctx.lineTo(-.72, -.085);
    ctx.lineTo(-.72, .085);
    ctx.lineTo(-.22, .095);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffc96e';
    ctx.fillRect(-.79, -.17, .07, .34);
    ctx.fillRect(-.97, -.036, .18, .072);
    ctx.restore();
  }

  function slash(at, u, tier = 1) {
    if (u >= 1) return;
    const size = Math.max(32 + tier * 5, at.size * (53 + tier * 13));
    const sweep = ease(clamp(u / .42));
    const fade = (1 - u) ** 1.19;
    const cut = (angle, scale, alpha, jade) => {
      if (alpha <= 0) return;
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.rotate(at.angle + angle + (sweep - .5) * .72);
      const r = size * scale;
      ctx.scale(r, r);
      ctx.globalAlpha = fade * alpha;
      const edge = ctx.createLinearGradient(-.9, .38, .6, -.36);
      edge.addColorStop(0, jade ? '#23544764' : '#a9562180');
      edge.addColorStop(.34, jade ? '#399b7d' : '#e47b35');
      edge.addColorStop(.62, jade ? '#87e9bd' : '#ffb54e');
      edge.addColorStop(1, '#ffffe9');
      ctx.beginPath();
      ctx.moveTo(-1.24, .26);
      ctx.bezierCurveTo(-.61, .58, .58, .26, 1.02, -.64);
      ctx.bezierCurveTo(.87, .29, .22, .79, -1.24, .26);
      ctx.fillStyle = jade ? '#19574a' : '#a14322';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-1.24, .26);
      ctx.bezierCurveTo(-.5, .38, .55, .05, 1.02, -.64);
      ctx.bezierCurveTo(.8, .21, .04, .59, -1.24, .26);
      ctx.fillStyle = edge;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-.76, .3);
      ctx.bezierCurveTo(-.08, .33, .65, -.04, 1.02, -.64);
      ctx.strokeStyle = '#fff9dd';
      ctx.lineWidth = .028;
      ctx.stroke();
      ctx.restore();
    };
    if (tier > 1) cut(.48, .74 + tier * .06, .86 * clamp(u * 13), true);
    cut(-.8, .82 + sweep * .21, 1, false);
    if (tier === 3) cut(-1.03, 1.23, .43 * clamp(u * 9), false);
  }

  const hotSpill = ['#fff1b6bb', '#ff9a4a62', '#f34a2430', '#f34a2400'];
  const jadeSpill = ['#ffedafbd', '#e0aa5290', '#35c99342', '#18785a00'];
  const hotEdge = ['#fffce9', '#fff1b2', '#ffb055', '#ff632e'];
  const jadeEdge = ['#e4ffe2', '#89e8ab', '#33ad82', '#105945'];

  function impactWave(x, y, radius, angle, life, tier) {
    if (life >= 1) return;
    const grow = ease(life), r = radius * (.32 + grow * 1.3);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(1, .64);
    ctx.globalAlpha = (1 - life) ** 1.6;
    ctx.lineWidth = 2.1 + tier * .6;
    ctx.strokeStyle = '#cf642d';
    ctx.beginPath();
    ctx.arc(0, 0, r, .45, 3.2);
    ctx.moveTo(Math.cos(3.5) * r, Math.sin(3.5) * r);
    ctx.arc(0, 0, r, 3.5, 5.8);
    ctx.stroke();
    ctx.lineWidth = 1.2 + tier * .3;
    ctx.strokeStyle = '#ffd584';
    ctx.beginPath();
    ctx.arc(0, 0, r - 1, .65, 2.62);
    ctx.stroke();
    ctx.strokeStyle = '#9ff3ba';
    ctx.beginPath();
    ctx.arc(0, 0, r - 2, 3.67, 5.78);
    ctx.stroke();
    if (tier > 1) {
      ctx.globalAlpha *= .63;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.2, 3.46, 4.84);
      ctx.stroke();
    }
    ctx.restore();
  }

  function shard(x, y, r, angle, jade) {
    const dx = Math.cos(angle) * r, dy = Math.sin(angle) * r;
    const nx = -dy * .53, ny = dx * .53;
    const edge = jade ? jadeEdge : hotEdge;
    ctx.beginPath();
    ctx.moveTo(x + dx, y + dy);
    ctx.lineTo(x + nx, y + ny);
    ctx.lineTo(x - dx * .84, y - dy * .84);
    ctx.lineTo(x - dx * .35 - nx * .65, y - dy * .35 - ny * .65);
    ctx.closePath();
    ctx.fillStyle = edge[3];
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + dx, y + dy);
    ctx.lineTo(x + nx, y + ny);
    ctx.lineTo(x - dx * .84, y - dy * .84);
    ctx.lineTo(x + dx * .13 - nx * .19, y + dy * .13 - ny * .19);
    ctx.closePath();
    ctx.fillStyle = edge[1];
    ctx.fill();
    ctx.strokeStyle = edge[0];
    ctx.lineWidth = .86;
    ctx.beginPath();
    ctx.moveTo(x + nx, y + ny);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
  }

  function impactDebris(x, y, scale, angle, life, count, fan) {
    if (life >= 1) return;
    const travel = 1 - (1 - life) ** 2;
    ctx.save();
    for (let i = 0; i < count; i++) {
      const a = angle + (fan ? Math.sin(i * 7.2) * 1.25 : i * 2.39996);
      const r = scale * (.18 + travel * (.54 + i % 7 * .19));
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r + life * life * scale * .35;
      const size = (1.9 + i % 5 * .86) * Math.max(.8, scale / 49) * (1 - life * .57);
      ctx.globalAlpha = (1 - life) ** 1.38;
      if (i % 3 !== 2) shard(px, py, size, a + life * (i % 2 ? 4 : -5), i % 4 !== 0);
      else {
        ctx.strokeStyle = i % 2 ? '#ffb267' : '#fff1bd';
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - Math.cos(a) * size * 2.9, py - Math.sin(a) * size * 2.9);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function sparks(at, u, count, colorA = '#ffe39b', colorB = '#ffa64e') {
    for (let i = 0; i < count; i++) {
      const angle = i * 2.4, dist = (18 + i % 8 * 9) * ease(u);
      const x = at.x + Math.cos(angle) * dist, y = at.y + Math.sin(angle) * dist + u * u * 20;
      star(x, y, (1.6 + i % 4) * (1 - u), i % 3 ? colorA : colorB, 1 - u);
    }
  }

  function strike(blades, rows, armor) {
    const brokenIndex = Math.max(0, Math.min(2, 2 - armor));
    const tier = brokenIndex + 1;
    const contact = 520;
    const totalDur = tier === 3 ? 1320 : tier === 2 ? 1160 : 1080;
    const headings = [
      ['FIRST SCALE CRACKED', 'Blade Strike'],
      ['SECOND SCALE BROKEN', 'Blade Strike'],
      ['FINAL SCALE SHATTERED', 'Armor Breached']
    ];
    let impact;
    title(headings[brokenIndex][0], headings[brokenIndex][1]);
    focusBoard(blades);

    return frame(totalDur, (_, elapsed, b) => {
      paylines(rows, b, elapsed);
      const target = plateAnchor(brokenIndex, b);
      if (!target) return;
      if (elapsed < contact) {
        const pre = clamp(elapsed / contact);
        rig.override = {
          headRot: -2.2 * pre,
          headX: -3 * pre,
          jaw: 2 + pre * 4,
          brow: 3 + pre * 3,
          pupil: 0.56,
          wingRot: -3 * pre,
          wingScale: 1 + pre * .04,
          snapRate: 14
        };
        blades.forEach((cell, i) => {
          const from = center(cell, b), launch = 173 + i / Math.max(1, blades.length - 1) * 102;
          if (elapsed < launch) {
            star(from.x, from.y, 7 + elapsed / 24, '#fff2c4', clamp(elapsed / 72));
            return;
          }
          cell.classList.add('blade-flight');
          const u = clamp((elapsed - launch) / (contact - launch));
          streak(from, target, u * (.55 + .45 * u), i, blades.length, Math.min(44, from.h * .56));
        });
        return;
      }
      if (!impact) {
        impact = { x: target.x + b.left, y: target.y + b.top, w: b.width, h: b.height };
        portrait.classList.add('hurt', `hurt-${tier}`);
        LairAudio.play('strike', tier);
        Evolution.setArmor(armor, true);
      }
      const t = elapsed - contact;
      const post = clamp(t / (totalDur - contact));

      if (tier === 1) {
        const kick = Math.sin(clamp(post / .36) * Math.PI);
        const settle = clamp((post - .36) / .64);
        rig.override = {
          headX: -14 * kick + 2 * Math.sin(settle * Math.PI),
          headY: -8 * kick,
          headRot: -7.5 * kick + 2.5 * Math.sin(settle * Math.PI),
          neckRot: -2.2 * kick,
          wingRot: -6 * kick,
          wingScale: 1.07,
          jaw: 9 * kick + 3 * (1 - settle),
          brow: 5.5,
          pupil: .52,
          eyeScaleY: post < .2 ? .14 : 1,
          throat: .12 * kick,
          snapRate: 22
        };
      } else if (tier === 2) {
        const stagger = Math.sin(clamp(post / .44) * Math.PI);
        const snapBack = Math.sin(clamp((post - .38) / .62) * Math.PI);
        rig.override = {
          headX: -22 * stagger + 7 * snapBack,
          headY: 5 * stagger - 3 * snapBack,
          headRot: -12.5 * stagger + 6.5 * snapBack,
          neckRot: -4.2 * stagger + 2.2 * snapBack,
          neckScale: 1.03,
          wingRot: -11 * stagger + 4 * snapBack,
          wingScale: 1.15,
          jaw: 15 * stagger + 9 * snapBack,
          brow: 6.5,
          pupil: .46,
          eyeScaleY: post < .24 ? .1 : 1,
          throat: .62 * Math.max(stagger, snapBack * .7),
          snapRate: 20
        };
      } else {
        const recoil = Math.sin(clamp(post / .34) * Math.PI);
        const roar = clamp((post - .24) / .38) * (1 - clamp((post - .84) / .16));
        rig.override = {
          headX: -26 * recoil + 9 * roar,
          headY: -12 * recoil + 3 * roar,
          headRot: -15.5 * recoil + 7.5 * roar,
          neckRot: -7.2 * recoil + 2.5 * roar,
          neckScale: 1 + .05 * Math.max(recoil, roar),
          wingRot: -15 * Math.max(recoil, roar * .9),
          wingScale: 1 + .22 * Math.max(recoil, roar),
          jaw: 22 * Math.max(recoil * .85, roar),
          brow: 7.5,
          pupil: .42,
          eyeScaleY: post < .18 ? .09 : 1,
          throat: Math.max(.45, roar * 1.0),
          snapRate: 20
        };
      }

      const resized = Math.abs(impact.w - b.width) + Math.abs(impact.h - b.height) > 16;
      const x = resized ? target.x : impact.x - b.left;
      const y = resized ? target.y : impact.y - b.top;
      const radius = Math.max(29 + tier * 6, target.size * (38 + tier * 15));
      const pulse = 1 - clamp(t / (155 + tier * 52));
      if (pulse > 0) Forge.glow(ctx, x, y, radius * (1.1 + tier * .14), jadeSpill, pulse * .9);
      impactWave(x, y, radius, target.angle - .8, clamp(t / (180 + tier * 55)), tier);
      slash(target, clamp(t / (tier === 3 ? 460 : 350)), tier);
      impactDebris(x, y, radius, target.angle - .8, clamp(t / (tier === 3 ? 520 : 400)), 7 + tier * 4, false);
      showTitle(b, clamp((t - 65) / 110) * clamp(((totalDur - contact) - t) / 150));
    }, () => {
      rig.override = null;
      portrait.classList.remove('hurt', 'hurt-1', 'hurt-2', 'hurt-3');
      for (const cell of blades) cell.classList.remove('blade-flight');
    });
  }

  const jetSteps = 58;
  const foilColors = ['#ff5b2d', '#ffa32f', '#ffcd59', '#ffed9b', '#ff7b38', '#ffd678'];

  function mouthAnchor(b) {
    if (puppet.ready && !quiet()) {
      const bx = Number(muzzleBase?.getAttribute('cx')) || 330;
      const by = Number(muzzleBase?.getAttribute('cy')) || 254;
      const mx = Number(muzzle?.getAttribute('cx')) || 388;
      const my = Number(muzzle?.getAttribute('cy')) || 251;
      const p0 = headToScreen(bx, by);
      const up = headToScreen(mx, my);
      const lo = jawToScreen(mx, my);
      if (p0 && up && lo) {
        const rad = rig.headRot * Math.PI / 180;
        const x = mix(up.x, lo.x, .45) - Math.cos(rad) * 9 * up.size - b.left;
        const y = mix(up.y, lo.y, .45) - Math.sin(rad) * 9 * up.size - b.top;
        const dx = up.x - p0.x, dy = up.y - p0.y;
        const len = Math.hypot(dx, dy) || 1;
        return { x, y, ux: dx / len, uy: dy / len, size: up.size };
      }
    }
    const m = muzzleVector(b, 0);
    const upper = head?.getScreenCTM(), lower = jaw?.getScreenCTM();
    if (!upper || !lower) return m;
    const x = Number(muzzle.getAttribute('cx')), y = Number(muzzle.getAttribute('cy'));
    const lowerX = lower.a * x + lower.c * y + lower.e - b.left;
    const lowerY = lower.b * x + lower.d * y + lower.f - b.top;
    m.x = mix(m.x, lowerX, .45) - upper.a * 9;
    m.y = mix(m.y, lowerY, .45) - upper.b * 9;
    const dx = upper.a * 47 + upper.c * 3, dy = upper.b * 47 + upper.d * 3;
    const len = Math.hypot(dx, dy) || 1;
    m.ux = dx / len;
    m.uy = dy / len;
    return m;
  }

  function paintJet(m, x, y, b, cell, adv, fade, t, flow) {
    if (fade <= 0 || adv <= .01) return;
    const distance = Math.hypot(x - m.x, y - m.y);
    const bend = Math.min(distance * .36, 116, Math.max(23, (b.width - m.x) * .8));
    const ax = m.x + m.ux * bend, ay = m.y + m.uy * bend;
    const bx = mix(ax, x, .69) + (x < m.x ? bend * .37 : 0);
    const by = mix(ay, y, .73) - Math.min(37, distance * .075);
    const scale = Math.max(15, Math.min(39, cell * .31, 10 + distance * .073));
    const [px, py, nx, ny, wide] = flow;
    const phase = t * 16.7;
    for (let i = 0; i <= jetSteps; i++) {
      const k = i / jetSteps, s = k * adv, u = 1 - s;
      const c0 = u * u * u, c1 = 3 * u * u * s, c2 = 3 * u * s * s, c3 = s * s * s;
      const dx = u * u * (ax - m.x) + 2 * u * s * (bx - ax) + s * s * (x - bx);
      const dy = u * u * (ay - m.y) + 2 * u * s * (by - ay) + s * s * (y - by);
      const len = Math.hypot(dx, dy) || 1;
      nx[i] = -dy / len;
      ny[i] = dx / len;
      const stir = Math.sin(s * 15 - phase) * Math.sin(s * Math.PI) * scale * .11;
      px[i] = c0 * m.x + c1 * ax + c2 * bx + c3 * x + nx[i] * stir;
      py[i] = c0 * m.y + c1 * ay + c2 * by + c3 * y + ny[i] * stir;
      wide[i] = (.26 + Math.sin(Math.PI * k) ** .76 * (.52 + s * .9)) * scale;
      if (i === jetSteps) wide[i] *= clamp((adv - .87) / .13) + .08;
    }
    const point = (i, offset, first) => {
      const xx = px[i] + nx[i] * offset, yy = py[i] + ny[i] * offset;
      if (first) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    };
    const band = (first, last, gain, twist, weight, skew) => {
      ctx.beginPath();
      for (let i = first; i <= last; i++) {
        const k = (i - first) / (last - first), w = wide[i];
        const fold = Math.sin(i * .39 * adv - phase + twist);
        const fringe = skew ? Math.sin(i * .95 * adv - phase * .96) * .08 : 0;
        point(i, w * (fold * gain + weight * (skew ? 1 + fold * .38 + fringe : Math.sin(k * Math.PI) ** .74)), i === first);
      }
      for (let i = last; i >= first; i--) {
        const k = (i - first) / (last - first), w = wide[i];
        const fold = Math.sin(i * .39 * adv - phase + twist);
        const fringe = skew ? Math.sin(i * .83 * adv - phase * 1.08 + 1.4) * .13 : 0;
        point(i, w * (fold * gain - weight * (skew ? 1 - fold * .29 + fringe : Math.sin(k * Math.PI) ** .74) * (skew ? .77 : 1)), false);
      }
      ctx.closePath();
      ctx.fill();
    };
    ctx.save();
    ctx.globalAlpha = fade * .56;
    for (let i = 0; i < 6; i++) {
      const k = (t * (.55 + i % 3 * .06) + i * .171) % 1;
      const j = Math.min(jetSteps, Math.round(k * jetSteps));
      if (k < .17) continue;
      const side = i % 2 ? 1 : -1, r = scale * (.3 + k * .9);
      const sx = px[j] + nx[j] * side * (wide[j] + r * .42);
      const sy = py[j] + ny[j] * side * (wide[j] + r * .42) - r * k * .63;
      ctx.fillStyle = i % 2 ? '#382027a8' : '#221e2ab8';
      ctx.beginPath();
      ctx.moveTo(sx - r, sy + r * .24);
      ctx.bezierCurveTo(sx - r * .47, sy + r * .44, sx - r * .32, sy - r * .6, sx + r * .22, sy - r * .7);
      ctx.bezierCurveTo(sx + r * .82, sy - r * .76, sx + r * .95, sy - r * .21, sx + r * .5, sy - r * .07);
      ctx.bezierCurveTo(sx + r * .45, sy - r * .44, sx + r * .14, sy - r * .45, sx + r * .06, sy - r * .05);
      ctx.bezierCurveTo(sx - r * .19, sy + r * .39, sx - r * .59, sy + r * .44, sx - r, sy + r * .24);
      ctx.fill();
    }
    const middle = Math.round(jetSteps * .5), tip = adv > .95 ? 1 : 0;
    ctx.globalAlpha = 1;
    Forge.glow(ctx, px[middle], py[middle], scale * 2.7, hotSpill, fade * .49);
    Forge.glow(ctx, m.x, m.y, Math.max(18, m.size * 30), hotSpill, fade * .88);
    const mantle = ctx.createLinearGradient(m.x, m.y, px[jetSteps] + .01, py[jetSteps]);
    mantle.addColorStop(0, '#ff9a29');
    mantle.addColorStop(.23, '#ff8e34');
    mantle.addColorStop(.55, '#fc4215');
    mantle.addColorStop(1, tip ? '#ff9b48' : '#f9632c');
    ctx.globalAlpha = fade * .66;
    ctx.fillStyle = '#a43125';
    band(0, jetSteps, .41, -.6, 1.27, true);
    ctx.fillStyle = mantle;
    ctx.globalAlpha = fade * .96;
    band(0, jetSteps, .23, 0, .97, true);
    for (let j = 0; j < 13; j++) {
      const k = (t * (.61 + (j % 3) * .1) + j * .618) % 1;
      const i = Math.floor(3 + k * (jetSteps - 10));
      const side = j % 2 ? 1 : -1;
      const w = wide[i], l = Math.min(scale * (1.1 + j % 4 * .36), distance * adv * .22);
      ctx.save();
      ctx.globalAlpha = fade * Math.sin(k * Math.PI) ** .6;
      ctx.translate(px[i], py[i]);
      ctx.transform(ny[i], -nx[i], nx[i] * side, ny[i] * side, 0, 0);
      ctx.scale(l, w);
      ctx.fillStyle = foilColors[j % foilColors.length];
      ctx.beginPath();
      ctx.moveTo(-.36, .2);
      ctx.bezierCurveTo(-.09, 1.15, .15, .84, .28, 1.39);
      ctx.quadraticCurveTo(.31, 1.14, .23, .97);
      ctx.bezierCurveTo(.56, 1.44, .7, .93, 1.06, 1.66 + .24 * Math.sin(phase + j));
      ctx.bezierCurveTo(.8, .73, .44, 1.1, .42, .41);
      ctx.lineTo(.34, .62);
      ctx.quadraticCurveTo(.09, .24, -.36, .2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#ffd77e';
    ctx.globalAlpha = fade;
    band(0, jetSteps, .18, .74, .42, true);
    const molten = ctx.createLinearGradient(m.x, m.y, px[jetSteps] + .01, py[jetSteps]);
    molten.addColorStop(0, '#fff8d3');
    molten.addColorStop(.43, '#ffffef');
    molten.addColorStop(.68, '#fffacb');
    molten.addColorStop(1, '#ffe57e');
    ctx.fillStyle = molten;
    band(0, jetSteps, .18, .74, .21, true);
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(Math.atan2(m.uy, m.ux));
    ctx.scale(m.size, m.size);
    Forge.glow(ctx, -21, 0, 49, hotSpill, .93);
    const throat = ctx.createLinearGradient(-56, 0, 11, 0);
    throat.addColorStop(0, '#ef3a0c00');
    throat.addColorStop(.38, '#ff761df2');
    throat.addColorStop(.77, '#ffeb8d');
    throat.addColorStop(1, '#fff9de00');
    ctx.fillStyle = throat;
    ctx.beginPath();
    ctx.moveTo(-57, -1);
    ctx.bezierCurveTo(-31, -18, -26, -6, -19, -13);
    ctx.quadraticCurveTo(-20, -8, -25, -6);
    ctx.quadraticCurveTo(-8, -11, 12, -5);
    ctx.lineTo(12, 5);
    ctx.bezierCurveTo(-24, 12, -20, 5, -44, 11);
    ctx.quadraticCurveTo(-39, 6, -34, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    for (let j = 0; j < 5; j++) {
      const k = (t * .48 + j * .213) % 1;
      const f = 4 + k * (jetSteps - 8), i = f | 0, a = f - i;
      const fx = mix(nx[i], nx[i + 1], a), fy = mix(ny[i], ny[i + 1], a);
      const side = j % 2 ? 1 : -1, w = scale * side, h = mix(wide[i], wide[i + 1], a) * side;
      const cx = mix(px[i], px[i + 1], a) + fx * h, cy = mix(py[i], py[i + 1], a) + fy * h;
      const tx = fy * w * side, ty = -fx * w * side;
      const dx = fx * w, dy = fy * w;
      ctx.globalAlpha = fade * Math.sin(k * Math.PI) * .89;
      ctx.fillStyle = j % 2 ? '#ffda7a' : '#ff8246';
      ctx.beginPath();
      ctx.moveTo(cx - tx * .6, cy - ty * .6);
      ctx.bezierCurveTo(cx + dx * .55, cy + dy * .55, cx + tx * .84 + dx * 1.32, cy + ty * .84 + dy * 1.32, cx + tx * 1.2 + dx * .52, cy + ty * 1.2 + dy * .52);
      ctx.bezierCurveTo(cx + tx * 1.23 + dx * .9, cy + ty * 1.23 + dy * .9, cx + dx * .74, cy + dy * .74, cx - tx * .6, cy - ty * .6);
      ctx.fill();
    }
    for (let j = 0; j < 23; j++) {
      const u = (t * (.83 + j % 6 * .049) + j * .618) % 1;
      const i = Math.round(u * jetSteps), off = Math.sin(j * 7.7 + u * 4) * wide[i] * (1.1 + u * 1.25);
      const cx = px[i] + nx[i] * off, cy = py[i] + ny[i] * off - u * u * 11;
      const r = 2.4 + j % 5 * 1.63;
      ctx.globalAlpha = fade * Math.sin(u * Math.PI) * .86;
      ctx.fillStyle = j % 3 ? '#ffb460' : '#fff3b4';
      ctx.beginPath();
      ctx.moveTo(cx + ny[i] * r, cy - nx[i] * r);
      ctx.lineTo(cx + nx[i] * 1.65, cy + ny[i] * 1.65);
      ctx.lineTo(cx - ny[i] * r * .72, cy + nx[i] * r * .72);
      ctx.lineTo(cx - nx[i] * .64, cy - ny[i] * .64);
      ctx.fill();
    }
    ctx.restore();
  }

  function fireBloom(x, y, angle, size, u, full) {
    if (u < 0 || u >= 1) return;
    const intensity = (1 - u) ** 1.35, flare = (.56 + ease(u) * .57) * size;
    Forge.glow(ctx, x, y, size * (full ? 1.9 : 1.43), full ? hotSpill : jadeSpill, intensity * .86);
    if (full) impactWave(x, y, size * .81, angle, clamp(u * 2.6), 2);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(flare, flare);
    ctx.globalAlpha = intensity;
    for (let j = 0; j < (full ? 7 : 4); j++) {
      const dir = (j - (full ? 3 : 1.5)) * .51;
      const reach = .58 + (j * 7 % 5) * .12;
      ctx.save();
      ctx.rotate(dir);
      ctx.fillStyle = j % 3 === 1 ? '#ff7033' : '#ffa73d';
      ctx.beginPath();
      ctx.moveTo(-.32, 0);
      ctx.bezierCurveTo(.17, -.33, reach * .53, -.02, reach, -.31);
      ctx.bezierCurveTo(reach * .87, -.02, reach * .67, .16, .26, .14);
      ctx.quadraticCurveTo(-.02, .24, -.32, 0);
      ctx.fill();
      ctx.fillStyle = j % 2 ? '#ffd47a' : '#fff5b7';
      ctx.beginPath();
      ctx.moveTo(-.14, 0);
      ctx.bezierCurveTo(.16, -.16, reach * .45, .05, reach * .89, -.22);
      ctx.quadraticCurveTo(reach * .57, .12, -.14, 0);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    impactDebris(x, y, size, angle, u, full ? 16 : 4, true);
  }

  function breath(rows) {
    const crowns = [...grid.querySelectorAll('.cell[data-relic="C"]')];
    const emeralds = [...grid.querySelectorAll('.cell[data-relic="E"]')];
    const targets = crowns.length ? crowns : emeralds;
    const xy = new Float32Array(targets.length * 2);
    const flow = Array.from({ length: 5 }, () => new Float32Array(jetSteps + 1));
    let primary = -1, exhaled = false;
    title('JADEFANG BREATHES', 'Dragonfire');
    portrait.classList.add('charge');
    focusBoard(targets);

    return frame(1930, (p, elapsed, b) => {
      if (!exhaled && p >= .13) {
        exhaled = true;
        LairAudio.play('fire', crowns.length);
      }
      paylines(rows, b, elapsed);
      const t = elapsed / 1000;
      const board = center(grid, b);
      const inhale = clamp(p / .15);
      const exhaleEnv = clamp((p - .09) / .16) * (1 - clamp((p - .8) / .2));
      const jawAngle = (inhale * 8 + exhaleEnv * 15) * (1 - clamp((p - .8) / .2) * .65);
      const portraitMode = b.height > b.width;
      rig.override = {
        headRot: -8 * inhale * (1 - exhaleEnv) + (portraitMode ? 11 : 3.5) * exhaleEnv,
        headX: -5 * inhale * (1 - exhaleEnv) + 5 * exhaleEnv,
        headY: -4 * inhale * (1 - exhaleEnv) + (portraitMode ? 5 : 1) * exhaleEnv,
        neckRot: -3.5 * inhale * (1 - exhaleEnv) + 2.5 * exhaleEnv,
        neckScale: 1 + .042 * Math.max(inhale, exhaleEnv),
        wingRot: -8 * Math.max(inhale * .7, exhaleEnv),
        wingScale: 1 + .14 * Math.max(inhale * .7, exhaleEnv),
        jaw: jawAngle,
        throat: Math.min(1, inhale * .75 + exhaleEnv * .95),
        brow: 5.5,
        pupil: .45,
        noBlink: true,
        snapRate: 15
      };
      const m = mouthAnchor(b);
      let sx = 0, sy = 0;
      for (let i = 0; i < targets.length; i++) {
        const r = targets[i].getBoundingClientRect();
        sx += xy[i * 2] = r.left + r.width * .5 - b.left;
        sy += xy[i * 2 + 1] = r.top + r.height * .5 - b.top;
      }
      if (primary < 0 && targets.length) {
        sx /= targets.length;
        sy /= targets.length;
        let best = Infinity;
        for (let i = 0; i < targets.length; i++) {
          const cost = Math.hypot(xy[i * 2] - sx, xy[i * 2 + 1] - sy) + Math.hypot(xy[i * 2] - m.x, xy[i * 2 + 1] - m.y) * .12;
          if (cost < best) { best = cost; primary = i; }
        }
      }
      const x = primary < 0 ? board.x : xy[primary * 2];
      const y = primary < 0 ? board.y : xy[primary * 2 + 1];
      if (p >= .15 && p <= .7) {
        rig.lastFire = { x: m.x, y: m.y, ux: m.ux, uy: m.uy, dx: x - m.x, dy: y - m.y, portrait: portraitMode };
      }
      if (p < .24) {
        const pull = clamp(p / .24);
        const alpha = Math.sin(pull * Math.PI) * .7;
        for (const eCell of emeralds) {
          const ep = center(eCell, b);
          star(mix(ep.x, m.x, pull * .27), mix(ep.y, m.y, pull * .27), 4 + pull * 3, '#a3ffc0', alpha);
        }
      }
      const cell = Math.min(board.w / 5, board.h / 4);
      const flight = clamp((p - .13) / .232), adv = flight * (1.23 - .23 * flight);
      const fade = clamp(flight * 5) * (1 - ease(clamp((p - .69) / .22)));
      paintJet(m, x, y, b, cell, adv, fade, t, flow);
      const life = (p - .362) / .33;
      if (life >= 0 && life < 1) {
        const angle = Math.atan2(y - m.y, x - m.x);
        fireBloom(x, y, angle, cell * .53, life, true);
        for (let i = 0; i < targets.length; i++) {
          if (i === primary) continue;
          const tx = xy[i * 2], ty = xy[i * 2 + 1];
          const dist = Math.hypot(tx - x, ty - y);
          const u = (life - .12 - Math.min(.34, dist / (cell * 10))) * 1.84;
          if (u < 0 || u >= 1) continue;
          const a = Math.atan2(ty - y, tx - x);
          fireBloom(tx, ty, a, cell * .3, u, false);
        }
      }
      showTitle(b, clamp((p - .46) * 6) * clamp((1 - p) * 8));
    }, () => {
      rig.override = null;
      portrait.classList.remove('charge');
    });
  }

  const crest = $('#crest'), regalia = crest.querySelector('.regalia');
  const rays = crest.querySelector('.beams'), vanes = regalia.querySelector('.vanes');
  const shower = crest.querySelector('canvas'), ink = shower.getContext('2d');
  const ranks = [
    [Math.round(config.max * 100), 'peak', config.demo ? 'Demo maximum' : 'Maximum win', 'C'],
    [10000, 'dragon', 'Dragon win', 'C'],
    [5000, 'mythic', 'Mythic win', 'T'],
    [2500, 'royal', 'Royal win', 'O'],
    [1000, 'big', 'Big win', 'E'],
    [0, 'hunt', 'Hunt total', 'S']
  ];

  const tierFx = {
    hunt: { count: 48, coinMod: 4, sA: '#ffdd90', sB: '#a4ffdc', spinSpeed: 14 },
    big: { count: 72, coinMod: 3, sA: '#ffe596', sB: '#6bf5b0', spinSpeed: 18 },
    royal: { count: 88, coinMod: 3, sA: '#ffd894', sB: '#e3a6ff', spinSpeed: 22 },
    mythic: { count: 102, coinMod: 2, sA: '#ffe59c', sB: '#ff8744', spinSpeed: 28 },
    dragon: { count: 118, coinMod: 2, sA: '#fff0a8', sB: '#ffb338', spinSpeed: 34 },
    peak: { count: 136, coinMod: 2, sA: '#fff8c4', sB: '#66ffca', spinSpeed: 42 }
  };

  function scatter(p, award, tier = 'hunt') {
    if (!ink) return;
    const fx = tierFx[tier] || tierFx.hunt;
    const w = innerWidth, h = innerHeight, radius = Math.min(w, h) * .016;
    surface(ink, w, h);
    const total = award ? fx.count : 48;
    for (let i = 0; i < total; i++) {
      const u = (p * (.7 + i % 5 * .09) + i * .618) % 1, a = i * 1.93;
      const x = w * (.5 + Math.cos(a) * (.16 + u * .46)), r = radius * (.35 + i % 7 * .14);
      const alpha = Math.sin(Math.PI * u);
      if (award && i % fx.coinMod === 0) {
        const y = h * (u * 1.3 - .14) - r * 4 * Math.sin(a + p * 5);
        const emerald = (tier === 'peak' || tier === 'dragon' || tier === 'big') && i % 4 === 0;
        Forge.coin(ink, x, y, r * 1.15, a + p * 5.2, emerald, alpha);
      } else {
        const y = h * (.5 + Math.sin(a) * (.1 + .56 * u));
        drawStar(ink, x, y, r * 1.45, i % 2 ? fx.sA : fx.sB, alpha);
      }
    }
  }

  async function emblem(phase, tier, icon, title, amount, note, duration, sound, soundArg) {
    if (skipped || document.hidden) return;
    LairAudio.play(sound, soundArg);
    if (quiet()) return;
    const award = phase === 'award';
    crest.dataset.phase = phase; crest.dataset.tier = tier;
    regalia.querySelector('i').className = icon;
    const labels = [...regalia.querySelectorAll('strong,b,small')];
    [title, amount, note].forEach((s, i) => { labels[i].textContent = s; labels[i].style.fontSize = ''; });
    crest.style.opacity = '0'; crest.hidden = false;
    for (const el of labels) {
      if (el.scrollWidth > el.clientWidth) {
        const fit = parseFloat(getComputedStyle(el).fontSize) / el.scrollWidth;
        el.style.fontSize = `${fit * 68}cqi`;
      }
    }
    const fx = tierFx[tier] || tierFx.hunt;
    const [rise, tilt, zoom, flare] = {
      hunt: [12, 0, .24, .06], big: [27, -7, .29, .09], royal: [-21, 0, .14, .04],
      mythic: [5, 13, .5, .1], dragon: [18, -4, -.31, .065], peak: [0, 0, .64, .13]
    }[tier];
    skipAfter = performance.now() + 400;
    await frame(duration, p => {
      const reveal = clamp(p * 4.4), exit = clamp((p - .83) / .17);
      const lift = 1 - ease(reveal);
      const scale = 1 - zoom * lift + flare * Math.sin(reveal * Math.PI) - .09 * exit ** 2;
      crest.style.opacity = clamp(p * 8) * (1 - exit ** 2);
      regalia.style.transform = `translateY(${rise * lift + .6 * Math.sin(6 * p)}%) rotate(${tilt * lift}deg) scale(${scale})`;
      vanes.style.transform = `scaleX(${.35 + .65 * ease(clamp(p * 3.3))})`;
      rays.style.transform = `rotate(${p * fx.spinSpeed}deg)`;
      scatter(p, award, tier);
    }, () => {
      crest.hidden = true; crest.style.opacity = '0';
      shower.width = shower.height = 1;
    });
  }

  function enterHunt(spins, multiplier) {
    return emblem('entry', 'hunt', 'S', 'Dragon hunt', `${spins} free spins`, `${multiplier}× lines · Break scales`, 1950, 'hold');
  }

  async function close(ending, label, freeSpins) {
    const [, tier, titleText, icon] = ranks.find(([floor]) => ending.marks >= floor);
    if (tier === 'hunt' && !freeSpins) return;
    const note = freeSpins ? `${freeSpins} free spins · ${ending.victory ? 'Vault opened' : 'Hunt over'}` : `${ending.marks / 100}× play amount`;
    const pose = ending.victory ? 'yield' : 'guard';
    if (freeSpins) {
      portrait.classList.add(pose);
      rig.override = ending.victory
        ? { headRot: 9, headX: -3, headY: 9, neckRot: 3, jaw: 4, brow: 1, pupil: .9, snapRate: 6 }
        : { headRot: -6, headX: 3, headY: -4, neckRot: -2.5, wingRot: -6, wingScale: 1.09, jaw: 5, brow: 4.5, pupil: .65, snapRate: 6 };
    }
    try {
      await emblem('award', tier, icon, titleText, label, note, tier === 'hunt' ? 1650 : ending.marks >= 5000 ? 3050 : 2350, tier === 'hunt' ? 'hold' : 'finish', tier);
    } finally {
      rig.override = null;
      portrait.classList.remove(pose);
    }
  }

  async function present(res, cues) {
    skipped = false;
    if (quiet() && !document.hidden) {
      for (const cue of cues) {
        const sound = { bladeStrike: 'strike', dragonfire: 'fire', vaultEnter: 'vault', orb: 'orb', chest: 'chest', ignite: 'ignite' }[cue.type];
        if (sound) LairAudio.play(sound, cue.type === 'bladeStrike' ? 3 - res.next.armor : 0);
      }
    }
    const entering = cues.some(c => c.type === 'vaultEnter');
    const giftCue = cues.find(c => c.type === 'vaultGift');
    const powers = cues.filter(c => ['chest', 'orb', 'ignite'].includes(c.type));
    let exposed = false;
    function enter() {
      if (!exposed) Evolution.setVault(true);
      exposed = true;
    }
    try {
      await play(res, cues, entering, powers, giftCue, enter);
    } finally {
      rig.override = null;
      if (res.damage) Evolution.setArmor(res.next.armor);
      if (entering) { Forge.releaseWing(); enter(); }
    }
  }

  async function play(res, cues, entering, powers, giftCue, enter) {
    if (!ctx || !grid || unavailable()) return;
    skipAfter = performance.now() + 400;
    skipped = false;
    const reels = [...grid.querySelectorAll('.reel')];
    const flat = [...grid.querySelectorAll('.cell[data-relic]')];
    const at = (row, col) => reels.length === columns ? reels[col].querySelectorAll('.cell[data-relic]')[row] : flat[row * columns + col];
    const rows = [], blades = new Set();
    for (const { row, n, symbol } of res.hits) {
      const cells = Array.from({ length: Math.min(columns, n) }, (_, col) => at(row, col)).filter(Boolean);
      if (symbol === 'S' && res.damage > 0) {
        for (const cell of cells) if (cell.dataset.relic === 'S') blades.add(cell);
      } else if (res.line > 0 && cells.length >= 3) rows.push(cells);
    }
    if (rows.length) focusBoard(rows[0]);
    const strikeReady = cues.some(c => c.type === 'bladeStrike') && blades.size > 0 && portrait && head;
    const fireReady = cues.some(c => c.type === 'dragonfire') && portrait && muzzle;
    if (strikeReady) await strike([...blades], rows, res.next.armor);
    if (skipped || unavailable()) return;
    if (fireReady) await breath(strikeReady ? [] : rows);
    else if (!strikeReady && rows.length && !powers.length) {
      await frame(740, (p, elapsed, b) => {
        paylines(rows, b, elapsed);
        for (const line of rows) for (const [i, cell] of line.entries()) {
          const pt = center(cell, b), u = clamp((p - i * .065) * 1.35);
          const [cA, cB] = linePalette[cell.dataset.relic] || ['#ffe39b', '#ffa64e'];
          if (u > 0 && u < 1) sparks(pt, u, 7, cA, cB);
        }
      });
    }
    if (powers.length && !skipped && !unavailable()) {
      for (const cue of powers) LairAudio.play(cue.type);
      await frame(1450, (p, elapsed, b) => {
        if (!strikeReady && !fireReady) paylines(rows, b, elapsed);
        Evolution.relics(p, powers);
      }, () => Evolution.relics(1, powers));
    }
    if (entering && !skipped && !unavailable()) {
      skipAfter = performance.now() + 400;
      LairAudio.play('vault');
      portrait.classList.add('breach');
      await frame(2400, p => {
        const surge = clamp(p / .32) * (1 - clamp((p - .58) / .28));
        rig.override = {
          headRot: -12 * surge + 6 * (1 - surge),
          headX: -10 * surge,
          headY: -8 * surge + 6 * (1 - surge),
          neckRot: -6.5 * surge,
          neckScale: 1 + .05 * surge,
          wingRot: -18 * surge + 6 * (1 - surge),
          wingScale: 1 + .26 * surge,
          jaw: 22 * surge + 5 * (1 - surge),
          throat: Math.max(.35, surge),
          brow: 7,
          pupil: .42,
          noBlink: true,
          snapRate: 14
        };
        Evolution.sweep(p);
        if (p >= .48) enter();
      }, () => {
        rig.override = null;
        portrait.classList.remove('breach');
        Evolution.sweep(1);
      });
    }
    if (giftCue && !skipped && !unavailable()) {
      skipAfter = performance.now() + 400;
      LairAudio.play('hoard', giftCue.marks);
      portrait.classList.add('yield');
      title('VAULT HOARD UNSEALED', 'Ember Vault');
      focusBoard([grid]);
      await frame(2100, (p, _, b) => {
        const bow = Math.sin(clamp(p / .78) * Math.PI);
        rig.override = {
          headRot: 10 * bow + 4,
          headX: -4 * bow,
          headY: 9 * bow + 4,
          neckRot: 3.5 * bow,
          wingRot: 8 * bow,
          wingScale: 1.08,
          jaw: 8 * bow + 3,
          throat: .32 * (1 - bow * .5),
          brow: 2,
          pupil: .85,
          snapRate: 8
        };
        Evolution.vaultHoard(p, giftCue.marks);
        showTitle(b, clamp((p - .16) * 5) * clamp((.92 - p) * 7));
      }, () => {
        rig.override = null;
        portrait.classList.remove('yield');
        Evolution.vaultHoard(1);
      });
    }
  }

  function debugMetrics() {
    return {
      rigActive: Boolean(rig.raf),
      jaw: rig.jaw,
      gaze: { ...rig.gaze },
      pupil: rig.pupil,
      lastFire: rig.lastFire
    };
  }

  return { quiet, present, enterHunt, close, options, rolling, addFilm, watchReel, focusBoard, resetRig, dragonPoint, debugMetrics, skipped: () => skipped };
})();