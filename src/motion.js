const Stage = (() => {
  const $ = selector => document.querySelector(selector);
  const field = $('#magic'), ctx = field?.getContext('2d'), seal = $('#seal');
  const grid = $('#grid'), portrait = $('.portrait'), head = $('#wyrm-head');
  const neck = $('#wyrm-neck'), wing = $('#wyrm-wing'), jaw = $('#wyrm-jaw');
  const tongue = $('#wyrm-tongue'), brow = $('#wyrm-brow');
  const eye = $('#wyrm-eye'), gazeEl = $('#wyrm-gaze'), pupilEl = $('#wyrm-pupil'), glintEl = $('#wyrm-glint');
  const throatFire = $('#wyrm-throat-fire');
  const muzzle = $('#muzzle'), muzzleBase = $('#muzzle-base');
  const pref = matchMedia('(prefers-reduced-motion: reduce)');
  let active = null, quick = false, canSkip = true;

  function options(fast, allowSkip) {
    quick = fast; canSkip = allowSkip;
    document.body.classList.toggle('fast', fast);
  }
  const quiet = () => pref.matches;
  const unavailable = () => quiet() || document.hidden;

  // --- Living Dragon Rig Controller ---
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
    lastFire: null
  };

  function currentArmor() {
    const raw = Number(portrait?.dataset.armor);
    return Number.isFinite(raw) ? raw : 3;
  }

  function clearRigInline() {
    for (const el of [neck, head, wing, jaw, tongue, brow, eye, gazeEl, pupilEl, glintEl]) {
      if (el) el.style.transform = '';
    }
    if (throatFire) throatFire.style.opacity = '0';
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
    if (portrait) portrait.classList.remove('hurt', 'hurt-1', 'hurt-2', 'hurt-3', 'charge', 'breach', 'yield', 'guard');
    clearRigInline();
    ensureRigLoop();
  }

  function lookAtScreen(x, y, holdMs = 1400, pupil = 0.78) {
    rig.gazeTarget = { x, y };
    rig.gazeExpire = performance.now() + holdMs;
    rig.pupilTarget = pupil;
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

  function worldToLocalGaze(screenX, screenY) {
    const m = head?.getScreenCTM();
    if (!m) return { x: 2, y: 0 };
    const eyeSX = m.a * 254 + m.c * 215 + m.e;
    const eyeSY = m.b * 254 + m.d * 215 + m.f;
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

  function stepRig(now) {
    rig.raf = 0;
    const mainEl = document.querySelector('main');
    if (unavailable() || !head || (mainEl && mainEl.hidden)) {
      if (quiet()) clearRigInline();
      return;
    }
    const dt = rig.last ? Math.min(0.05, Math.max(0.001, (now - rig.last) / 1000)) : 0.016;
    rig.last = now;

    const armor = currentArmor();
    const rage = 3 - armor; // 0, 1, 2, 3
    const speedFactor = 1 + rage * .22;
    rig.phase += dt * (Math.PI * 2 / 4.8) * speedFactor;

    const breathNeck = Math.sin(rig.phase);
    const breathHead = Math.sin(rig.phase - 0.75);
    const breathWing = Math.sin(rig.phase - 0.35);

    // Natural irregular blinking
    rig.blinkTimer -= dt;
    if (rig.blinkTimer <= 0 && !rig.override?.noBlink) {
      rig.blinkState = 1;
      rig.blinkTimer = 3.2 + (Math.sin(now * 0.0017) * .5 + .5) * 3.8;
    }
    if (rig.blinkState > 0) {
      rig.blinkState = Math.max(0, rig.blinkState - dt * 5.8);
    }

    // Idle board glance when no explicit gaze target is active
    if (!rig.override && (!rig.gazeTarget || now > rig.gazeExpire)) {
      rig.idleLookTimer -= dt;
      if (rig.idleLookTimer <= 0 && grid) {
        const gr = grid.getBoundingClientRect();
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

    // Compute baseline posture by armor damage state
    const stance = [
      { headRot: 5.5, headX: -2, headY: 7, neckRot: 2.2, wingRot: 5, wingScale: 1.08, jaw: 4.8, throat: .26, brow: 4.5 }, // armor 0
      { headRot: 2.8, headX: -1, headY: 3, neckRot: 1.2, wingRot: -4.5, wingScale: 1.05, jaw: 2.6, throat: .1, brow: 2.8 }, // armor 1
      { headRot: -1.5, headX: 0, headY: 0, neckRot: -0.6, wingRot: -2.2, wingScale: 1.02, jaw: 1.1, throat: 0, brow: 1.4 }, // armor 2
      { headRot: 0, headX: 0, headY: 0, neckRot: 0, wingRot: 0, wingScale: 1, jaw: 0.2, throat: 0, brow: 0 } // armor 3
    ][armor];

    let targetGaze = { x: 0, y: 0 };
    if (rig.gazeTarget) {
      targetGaze = worldToLocalGaze(rig.gazeTarget.x, rig.gazeTarget.y);
    }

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
      rig.headXTarget = stance.headX + breathHead * 1.8;
      rig.headYTarget = stance.headY - breathHead * 2.6;
      rig.headRotTarget = stance.headRot - breathHead * (2.2 + rage * .35) + gazeHeadBias;
      rig.neckRotTarget = stance.neckRot - breathNeck * (1.2 + rage * .35);
      rig.neckScaleTarget = 1 + (breathNeck * .5 + .5) * (.016 + rage * .005);
      rig.wingRotTarget = stance.wingRot - breathWing * (2.6 + rage * .6);
      rig.wingScaleTarget = stance.wingScale + (breathWing * .5 + .5) * .03;
      rig.jawTarget = stance.jaw + (breathHead * .5 + .5) * (1.3 + rage * .55);
      rig.throatTarget = stance.throat ? stance.throat * (.78 + .22 * breathNeck) : 0;
      rig.browTarget = stance.brow;
    }

    const damp = (cur, tgt, rate) => cur + (tgt - cur) * (1 - Math.exp(-dt * rate));
    const rate = rig.override?.snapRate || 9.5;
    rig.gaze.x = damp(rig.gaze.x, targetGaze.x, 12);
    rig.gaze.y = damp(rig.gaze.y, targetGaze.y, 12);
    rig.pupil = damp(rig.pupil, rig.pupilTarget, 11);
    rig.jaw = damp(rig.jaw, rig.jawTarget, rate);
    rig.throat = damp(rig.throat, rig.throatTarget, 10);
    rig.brow = damp(rig.brow, rig.browTarget, 10);
    rig.headX = damp(rig.headX, rig.headXTarget, rate);
    rig.headY = damp(rig.headY, rig.headYTarget, rate);
    rig.headRot = damp(rig.headRot, rig.headRotTarget, rate);
    rig.neckRot = damp(rig.neckRot, rig.neckRotTarget, rate);
    rig.neckScale = damp(rig.neckScale, rig.neckScaleTarget, 8);
    rig.wingRot = damp(rig.wingRot, rig.wingRotTarget, rate);
    rig.wingScale = damp(rig.wingScale, rig.wingScaleTarget, 8);

    const lidSquint = rig.override?.eyeScaleY ?? (rig.blinkState > 0 ? 1 - Math.sin(rig.blinkState * Math.PI) * .92 : 1);

    if (neck) neck.style.transform = `rotate(${rig.neckRot.toFixed(2)}deg) scale(${rig.neckScale.toFixed(4)},${(1 + (rig.neckScale - 1) * .45).toFixed(4)})`;
    if (head) head.style.transform = `translate(${rig.headX.toFixed(2)}px,${rig.headY.toFixed(2)}px) rotate(${rig.headRot.toFixed(2)}deg)`;
    if (wing) wing.style.transform = `rotate(${rig.wingRot.toFixed(2)}deg) scaleX(${rig.wingScale.toFixed(4)})`;
    if (jaw) jaw.style.transform = `rotate(${rig.jaw.toFixed(2)}deg)`;
    if (tongue) tongue.style.transform = `translateY(${(rig.jaw * .12).toFixed(2)}px)`;
    if (brow) brow.style.transform = `rotate(${rig.brow.toFixed(2)}deg) translateY(${(rig.brow * .28).toFixed(2)}px)`;
    if (eye) eye.style.transform = `scaleY(${Math.max(0.06, lidSquint).toFixed(3)})`;
    if (gazeEl) gazeEl.style.transform = `translate(${rig.gaze.x.toFixed(2)}px,${rig.gaze.y.toFixed(2)}px)`;
    if (pupilEl) pupilEl.style.transform = `scaleX(${rig.pupil.toFixed(3)})`;
    if (glintEl) glintEl.style.transform = `translate(${(rig.gaze.x * .22).toFixed(2)}px,${(rig.gaze.y * .22).toFixed(2)}px)`;
    if (throatFire) throatFire.style.opacity = clamp(rig.throat).toFixed(3);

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
  // Reels in motion. A tap on the scene shortens the drop without revealing or changing the result.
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
    } else {
      ensureRigLoop();
    }
  });
  sync();

  const ease = k => 1 - (1 - k) ** 3;
  const columns = 5;

  function frame(duration, draw, cleanup = () => {}) {
    return new Promise((resolve, reject) => {
      let id, done = false;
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
        const elapsed = Math.max(0, now - start) * (quick ? 2.6 : 1);
        try { draw(clamp(elapsed / duration), elapsed, space()); }
        catch (error) { return end(error); }
        if (elapsed < duration) id = requestAnimationFrame(tick);
        else end();
      }
      active = end;
      if (unavailable()) end();
      else id = requestAnimationFrame(tick);
    });
  }

  function space() {
    const b = field.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 1.5);
    const w = Math.round(b.width * d), h = Math.round(b.height * d);
    if (field.width !== w) field.width = w;
    if (field.height !== h) field.height = h;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, b.width, b.height);
    return b;
  }
  function center(el, b) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2 - b.left, y: r.top + r.height / 2 - b.top, w: r.width, h: r.height };
  }
  function svgPoint(lx, ly, b) {
    const matrix = head?.getScreenCTM();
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
      : { cx: 277, cy: 249 };
    return svgPoint(pt.cx, pt.cy, b);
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
      ctx.globalAlpha = opacity * .9;
      ctx.shadowColor = glow;
      ctx.shadowBlur = 12;
      ctx.strokeStyle = glow;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(x, a.y);
      ctx.stroke();

      ctx.strokeStyle = core;
      ctx.lineWidth = 2.1;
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
    ctx.strokeStyle = gradient;
    ctx.lineCap = 'round';
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#ffb65e';
    ctx.lineWidth = 1.8 + Math.sin(Math.PI * p) * 2.8;
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    for (let k = 1; k <= 8; k++) {
      const q = path(mix(Math.max(0, p - .32), p, k / 8));
      ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();

    ctx.translate(tip.x, tip.y);
    ctx.rotate(angle);
    ctx.scale(length, length);
    ctx.shadowBlur = 10;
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
    const size = Math.max(18, at.size * (46 + tier * 11));
    const fade = (1 - u) ** 1.5;
    const drawCut = (rotOffset, scale) => {
      const s = size * scale;
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.rotate(at.angle + rotOffset);
      ctx.globalAlpha = fade;
      ctx.shadowColor = tier === 3 ? '#ff8b2b' : '#ffc46d';
      ctx.shadowBlur = 12 + tier * 4;
      ctx.fillStyle = tier === 3 ? '#fff6ce' : '#fff4c4';
      ctx.beginPath();
      ctx.moveTo(-s, s * .18);
      ctx.quadraticCurveTo(-s * .04, -s * .16, s, -s * .10);
      ctx.quadraticCurveTo(s * .05, s * .15, -s, s * .18);
      ctx.fill();
      ctx.restore();
    };
    drawCut(-.72, 1);
    if (tier >= 2) drawCut(.42, .88);
    if (tier >= 3) {
      drawCut(-.12, 1.15);
      // Expanding volcanic armor-breach shockwave ring
      ctx.save();
      ctx.globalAlpha = fade * .85;
      ctx.strokeStyle = '#ffcb68';
      ctx.lineWidth = 3.5 * (1 - u * .6);
      ctx.shadowColor = '#ff6b1c';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(at.x, at.y, size * (.35 + ease(u) * 1.45), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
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
    const tier = brokenIndex + 1; // 1 = first, 2 = second, 3 = final scale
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
          const from = center(cell, b), launch = 78 + i / Math.max(1, blades.length - 1) * 102;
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
        impact = { x: target.x + b.left, y: target.y + b.top };
        portrait.classList.add('hurt', `hurt-${tier}`);
        LairAudio.play('strike', tier);
        Evolution.setArmor(armor, true);
      }
      const t = elapsed - contact;
      const post = clamp(t / (totalDur - contact));

      // Distinct physical character reaction for Impact 1 vs Impact 2 vs Impact 3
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
        // Impact 3: Cataclysmic final scale breach & roaring surge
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

      slash(plateAnchor(brokenIndex, b) || target, clamp(t / (tier === 3 ? 460 : 350)), tier);
      sparks(
        { x: impact.x - b.left, y: impact.y - b.top },
        clamp(t / (tier === 3 ? 520 : 400)),
        Math.min(30, 10 + blades.length * 3 + tier * 4),
        tier === 3 ? '#fff3a8' : '#ffe39b',
        tier === 3 ? '#ff691c' : '#6af2a8'
      );
      showTitle(b, clamp((t - 65) / 110) * clamp(((totalDur - contact) - t) / 150));
    }, () => {
      rig.override = null;
      portrait.classList.remove('hurt', 'hurt-1', 'hurt-2', 'hurt-3');
      for (const cell of blades) cell.classList.remove('blade-flight');
    });
  }

  function rune(at, radius, t, opacity) {
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(t * .36);
    ctx.globalAlpha = clamp(opacity);
    ctx.strokeStyle = '#ffe68e';
    ctx.lineWidth = 1.6;
    for (const r of [radius, radius * .86]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath();
      ctx.moveTo(0, -radius);
      ctx.lineTo(3, -radius * .94);
      ctx.lineTo(0, -radius * .88);
      ctx.lineTo(-3, -radius * .94);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  function evalCubic(p0, p1, p2, p3, s) {
    const u = 1 - s;
    const x = u * u * u * p0.x + 3 * u * u * s * p1.x + 3 * u * s * s * p2.x + s * s * s * p3.x;
    const y = u * u * u * p0.y + 3 * u * u * s * p1.y + 3 * u * s * s * p2.y + s * s * s * p3.y;
    const tx = 3 * u * u * (p1.x - p0.x) + 6 * u * s * (p2.x - p1.x) + 3 * s * s * (p3.x - p2.x);
    const ty = 3 * u * u * (p1.y - p0.y) + 6 * u * s * (p2.y - p1.y) + 3 * s * s * (p3.y - p2.y);
    return { x, y, tx, ty };
  }

  function breath(rows) {
    const crowns = [...grid.querySelectorAll('.cell[data-relic="C"]')];
    const emeralds = [...grid.querySelectorAll('.cell[data-relic="E"]')];
    const colors = ['#128255', '#22c277', '#61ef84', '#c5fa91', '#fff5b3'];
    title('JADEFANG BREATHES', 'Dragonfire');
    portrait.classList.add('charge');
    focusBoard(crowns.length ? crowns : emeralds);
    let exhaled = false;

    return frame(1930, (p, elapsed, b) => {
      if (!exhaled && p >= .13) {
        exhaled = true;
        LairAudio.play('fire', crowns.length);
      }
      paylines(rows, b, elapsed);
      const t = elapsed / 1000;
      const board = center(grid, b);

      // Dragon inhale -> wide-jaw roar exhale -> smooth recovery
      const inhale = clamp(p / .15);
      const exhaleEnv = clamp((p - .12) / .14) * (1 - clamp((p - .8) / .2));
      const jawAngle = inhale * 7 + exhaleEnv * 12;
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

      const m = muzzleVector(b, rig.jaw);
      let dest;
      if (crowns.length) {
        let sx = 0, sy = 0;
        for (const c of crowns) { const pt = center(c, b); sx += pt.x; sy += pt.y; }
        dest = { x: sx / crowns.length, y: sy / crowns.length };
      } else {
        dest = { x: board.x + board.w * .08, y: board.y };
      }
      if (p >= .15 && p <= .7) {
        rig.lastFire = {
          x: m.x, y: m.y, ux: m.ux, uy: m.uy,
          dx: dest.x - m.x, dy: dest.y - m.y,
          portrait: portraitMode
        };
      }

      // Inhale emerald energy pulses from trigger Emeralds on the board
      if (p < .26 && emeralds.length) {
        const pull = clamp(p / .24);
        const alpha = Math.sin(pull * Math.PI) * .85;
        for (const eCell of emeralds) {
          const ep = center(eCell, b);
          const mx = mix(ep.x, m.x, pull * .32);
          const my = mix(ep.y, m.y, pull * .32);
          star(mx, my, 5 + pull * 4, '#7dffb9', alpha);
        }
      }

      // Orientation-proof cubic Bezier flame exiting strictly along snout vector U
      const dist = Math.hypot(dest.x - m.x, dest.y - m.y);
      const throwLen = Math.max(46, Math.min(148, dist * .46));
      const p0 = { x: m.x, y: m.y };
      const p1 = { x: m.x + m.ux * throwLen, y: m.y + m.uy * throwLen };
      const p2 = portraitMode
        ? { x: mix(p1.x, dest.x, .58) + 28, y: mix(p1.y, dest.y, .45) }
        : { x: mix(p1.x, dest.x, .62), y: Math.min(m.y, dest.y) - Math.min(b.height * .15, 58) };
      const p3 = dest;

      const adv = clamp((p - .13) * 3.7), fade = clamp((.85 - p) * 5) * clamp(adv * 6);

      // Muzzle throat bloom right inside the open fanged jaws
      if (fade > 0) {
        const bloomR = Math.max(14, m.size * 28) * (.85 + .2 * Math.sin(t * 28));
        ctx.save();
        const mg = ctx.createRadialGradient(m.x, m.y, 1, m.x, m.y, bloomR);
        mg.addColorStop(0, `rgba(255, 252, 200, ${(fade * .95).toFixed(3)})`);
        mg.addColorStop(.45, `rgba(98, 245, 152, ${(fade * .68).toFixed(3)})`);
        mg.addColorStop(1, 'rgba(22, 137, 90, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(m.x, m.y, bloomR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const sample = (s, offset = 0) => {
        const pt = evalCubic(p0, p1, p2, p3, s);
        const nLen = Math.hypot(pt.tx, pt.ty) || 1;
        const nx = -pt.ty / nLen, ny = pt.tx / nLen;
        const arch = Math.sin(s * Math.PI);
        const flutter = Math.sin(s * 11 - t * 16) * arch * 8 + offset;
        return { x: pt.x + nx * flutter, y: pt.y + ny * flutter, nx, ny };
      };

      for (let j = 0; adv && fade && j < colors.length; j++) {
        ctx.save();
        ctx.fillStyle = colors[j];
        ctx.globalAlpha = fade * (j === 0 ? .3 : .7);
        ctx.beginPath();
        for (const side of [1, -1]) for (let i = 0; i <= 44; i++) {
          const s = adv * (side === 1 ? i / 44 : 1 - i / 44);
          const taper = Math.sin(Math.PI * s / adv);
          const width = (2.5 + Math.max(0, taper) ** .72 * (15 + 28 * s)) * (1 - j * .2);
          const wave = 1 + .26 * Math.sin(s * 27 - t * 22 + j * .45) + .11 * Math.sin(s * 60 + t * 7);
          const q = sample(s);
          const ox = q.x + side * q.nx * width * wave;
          const oy = q.y + side * q.ny * width * wave;
          if (side === 1 && i === 0) ctx.moveTo(ox, oy);
          else ctx.lineTo(ox, oy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      for (let j = 0; fade && j < 40; j++) {
        const s = (t * (.62 + j % 7 * .05) + j * .618) % 1;
        if (s > adv) continue;
        const q = sample(s, Math.sin(j * 7.12 + s * 3) * s * (16 + j % 14 * 3));
        star(q.x, q.y, 1.8 + j % 4, j % 3 ? '#9af779' : '#ffbd58', fade * Math.sin(s * Math.PI));
      }

      // Impact rune & crown-by-crown fire cascade so every visible Crown visually fuels the bonus
      const impact = clamp((p - .38) * 2.65);
      if (impact > 0 && impact < 1) {
        rune(dest, Math.min(86, board.w * .15) * (.3 + impact), t, 1 - impact);
        sparks(dest, impact, 22, '#9af779', '#ffcf64');
        for (let ci = 0; ci < crowns.length; ci++) {
          const cp = center(crowns[ci], b);
          const cu = clamp((impact - ci * .07) * 1.25);
          if (cu <= 0 || cu >= 1) continue;
          ctx.save();
          ctx.globalAlpha = (1 - cu) * .9;
          ctx.strokeStyle = '#ffdf7e';
          ctx.shadowColor = '#3be88c';
          ctx.shadowBlur = 10;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(cp.x, cp.y, Math.min(cp.w, cp.h) * (.3 + cu * .35), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          sparks(cp, cu, 6, '#fff4b0', '#5cf5a6');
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
    if (shower.width !== w || shower.height !== h) { shower.width = w; shower.height = h; }
    ink.clearRect(0, 0, w, h);
    const total = award ? fx.count : 48;
    for (let i = 0; i < total; i++) {
      const u = (p * (.7 + i % 5 * .09) + i * .618) % 1, a = i * 1.93;
      const x = w * (.5 + Math.cos(a) * (.16 + u * .46)), r = radius * (.35 + i % 7 * .14);
      const alpha = Math.sin(Math.PI * u);
      if (award && i % fx.coinMod === 0) {
        const y = h * (u * 1.3 - .14) - r * 4 * Math.sin(a + p * 5);
        ink.save();
        ink.translate(x, y); ink.rotate(a + p * 4); ink.scale(.15 + .85 * Math.abs(Math.cos(a + p * 13)), 1);
        ink.globalAlpha = alpha;
        ink.beginPath(); ink.arc(0, 0, r, 0, Math.PI * 2);
        ink.fillStyle = tier === 'peak' && i % 4 === 0 ? '#32e89d' : '#e3932c'; ink.fill();
        ink.lineWidth = r * .22; ink.strokeStyle = '#ffe190'; ink.stroke();
        drawStar(ink, 0, 0, r * .87, '#fff5b9', alpha); ink.restore();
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
    skipAfter = performance.now() + 400;
    await frame(duration, p => {
      const reveal = clamp(p * 4.4), exit = clamp((p - .83) / .17);
      const scale = .76 + .24 * ease(reveal) + .065 * Math.sin(reveal * Math.PI) - .09 * exit ** 2;
      crest.style.opacity = clamp(p * 8) * (1 - exit ** 2);
      regalia.style.transform = `translateY(${(1 - ease(reveal)) * 9 + .6 * Math.sin(6 * p)}%) scale(${scale})`;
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
      if (entering) enter();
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

  return { quiet, present, enterHunt, close, options, rolling, addFilm, watchReel, focusBoard, resetRig, debugMetrics, skipped: () => skipped };
})();
