const Evolution = (() => {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a || 1));
    return t * t * (3 - 2 * t);
  };
  const easeBack = k => {
    const c = 1.70158;
    const t = k - 1;
    return 1 + (c + 1) * t * t * t + c * t * t;
  };
  const isQuiet = () =>
    document.body.classList.contains('quiet') ||
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
    (typeof Stage !== 'undefined' && Boolean(Stage.quiet?.()));

  function roundBox(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * .5, h * .5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.arcTo(x + w, y, x + w, y + rad, rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
    ctx.lineTo(x + rad, y + h);
    ctx.arcTo(x, y + h, x, y + h - rad, rad);
    ctx.lineTo(x, y + rad);
    ctx.arcTo(x, y, x + rad, y, rad);
    ctx.closePath();
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  let currentArmor = 3;
  let armorReady = false;
  let plateNodes = [];
  let shardLayer = null;

  const PLATE_SPECS = [
    {
      id: 0,
      cx: 277,
      cy: 249,
      base: 'M256,238 L279,230 L299,243 L292,265 L268,272 L254,257 Z',
      rim: 'M259,239 L278,233 L296,244 L290,263 L269,269 L257,256 Z',
      facets: [
        { d: 'M259,239 L278,233 L276,249 Z', fill: 'url(#evo-jade-hi)' },
        { d: 'M278,233 L296,244 L276,249 Z', fill: 'url(#evo-jade-bright)' },
        { d: 'M296,244 L290,263 L276,249 Z', fill: 'url(#evo-jade-mid)' },
        { d: 'M290,263 L269,269 L276,249 Z', fill: 'url(#evo-jade-deep)' },
        { d: 'M269,269 L257,256 L259,239 L276,249 Z', fill: 'url(#evo-jade-mid)' }
      ],
      glint: 'M264,240 L278,235 L291,244',
      rivets: [[262, 241], [278, 235], [293, 245], [270, 266]]
    },
    {
      id: 1,
      cx: 241,
      cy: 266,
      base: 'M213,253 L242,237 L267,249 L262,282 L233,294 L212,276 Z',
      rim: 'M216,254 L242,240 L264,251 L259,280 L234,291 L215,274 Z',
      facets: [
        { d: 'M216,254 L242,240 L240,265 Z', fill: 'url(#evo-jade-hi)' },
        { d: 'M242,240 L264,251 L240,265 Z', fill: 'url(#evo-jade-bright)' },
        { d: 'M264,251 L259,280 L240,265 Z', fill: 'url(#evo-jade-mid)' },
        { d: 'M259,280 L234,291 L240,265 Z', fill: 'url(#evo-jade-deep)' },
        { d: 'M234,291 L215,274 L216,254 L240,265 Z', fill: 'url(#evo-jade-shadow)' }
      ],
      glint: 'M221,254 L242,242 L260,252',
      rivets: [[219, 255], [242, 242], [260, 252], [235, 287]]
    },
    {
      id: 2,
      cx: 199,
      cy: 294,
      base: 'M169,278 L201,259 L231,275 L227,315 L193,332 L168,308 Z',
      rim: 'M173,280 L201,263 L227,277 L223,312 L194,328 L172,306 Z',
      facets: [
        { d: 'M173,280 L201,263 L199,294 Z', fill: 'url(#evo-jade-hi)' },
        { d: 'M201,263 L227,277 L199,294 Z', fill: 'url(#evo-jade-bright)' },
        { d: 'M227,277 L223,312 L199,294 Z', fill: 'url(#evo-jade-mid)' },
        { d: 'M223,312 L194,328 L199,294 Z', fill: 'url(#evo-jade-deep)' },
        { d: 'M194,328 L172,306 L173,280 L199,294 Z', fill: 'url(#evo-jade-shadow)' }
      ],
      glint: 'M178,280 L201,266 L223,278',
      rivets: [[176, 281], [201, 266], [223, 279], [195, 323]]
    }
  ];

  const FISSURE_PATHS = [
    [
      'M261,246 L274,243 L283,249 L295,246',
      'M274,243 L280,235 L289,236',
      'M283,249 L287,259 L278,268',
      'M267,254 L276,258 L282,251'
    ],
    [
      'M219,264 L234,259 L246,267 L262,262',
      'M234,259 L241,247 L253,245',
      'M246,267 L252,281 L241,289',
      'M224,276 L236,278 L244,269'
    ],
    [
      'M174,294 L192,286 L206,296 L224,291',
      'M192,286 L201,271 L216,268',
      'M206,296 L212,314 L198,324',
      'M180,310 L194,309 L204,298'
    ]
  ];

  function platePoint(index) {
    const spec = PLATE_SPECS[Math.max(0, Math.min(PLATE_SPECS.length - 1, Math.trunc(Number(index) || 0)))];
    return { cx: spec.cx, cy: spec.cy };
  }

  function ensureDefs(svg) {
    let defs = svg.querySelector('defs');
    if (!defs) {
      defs = svgEl('defs');
      svg.prepend(defs);
    }
    if (defs.querySelector('#evo-gold-rim')) return;

    const addGrad = (id, x1, y1, x2, y2, stops) => {
      const g = svgEl('linearGradient', { id, x1, y1, x2, y2 });
      for (const [offset, color] of stops) {
        g.append(svgEl('stop', { offset, 'stop-color': color }));
      }
      defs.append(g);
    };

    addGrad('evo-gold-rim', '0%', '0%', '100%', '100%', [
      ['0%', '#fff3bd'],
      ['28%', '#e9b75b'],
      ['62%', '#96611c'],
      ['88%', '#f4cc77'],
      ['100%', '#b57b28']
    ]);
    addGrad('evo-jade-hi', '0%', '0%', '100%', '100%', [
      ['0%', '#6bf2ab'],
      ['55%', '#269462'],
      ['100%', '#0f4a33']
    ]);
    addGrad('evo-jade-bright', '0%', '0%', '100%', '100%', [
      ['0%', '#b0ffd2'],
      ['38%', '#3cc784'],
      ['100%', '#156243']
    ]);
    addGrad('evo-jade-mid', '0%', '0%', '100%', '100%', [
      ['0%', '#288f62'],
      ['100%', '#0b3826']
    ]);
    addGrad('evo-jade-deep', '0%', '0%', '100%', '100%', [
      ['0%', '#176645'],
      ['100%', '#072419']
    ]);
    addGrad('evo-jade-shadow', '0%', '0%', '100%', '100%', [
      ['0%', '#1c7550'],
      ['100%', '#061f15']
    ]);
    addGrad('evo-crest-blaze', '0%', '100%', '100%', '0%', [
      ['0%', '#ff5514'],
      ['48%', '#ffae34'],
      ['100%', '#fff3a8']
    ]);
  }

  function buildFissures() {
    const group = svgEl('g', { class: 'evo-fissures' });
    FISSURE_PATHS.forEach((paths, idx) => {
      const cluster = svgEl('g', { class: `evo-fissure evo-fissure-${idx + 1}` });
      for (const d of paths) {
        cluster.append(svgEl('path', {
          d,
          fill: 'none',
          stroke: '#ff5214',
          'stroke-opacity': '.38',
          'stroke-width': '6.5',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round'
        }));
        cluster.append(svgEl('path', {
          d,
          fill: 'none',
          stroke: '#ff9f2b',
          'stroke-opacity': '.9',
          'stroke-width': '2.8',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round'
        }));
        cluster.append(svgEl('path', {
          d,
          fill: 'none',
          stroke: '#fff6be',
          'stroke-width': '1.2',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round'
        }));
      }
      group.append(cluster);
    });
    return group;
  }

  function buildPlates() {
    const group = svgEl('g', { class: 'evo-plates' });
    plateNodes = [];
    for (let idx = PLATE_SPECS.length - 1; idx >= 0; idx--) {
      const spec = PLATE_SPECS[idx];
      const plate = svgEl('g', {
        class: 'evo-plate',
        'data-plate': spec.id
      });
      plate.append(svgEl('path', {
        d: spec.base,
        fill: '#07140f',
        stroke: '#07140f',
        'stroke-width': '2.4',
        'stroke-linejoin': 'round',
        transform: 'translate(-1.5, 2.5)',
        opacity: '.78'
      }));
      plate.append(svgEl('path', {
        d: spec.base,
        fill: 'url(#evo-gold-rim)',
        stroke: '#5e3910',
        'stroke-width': '1',
        'stroke-linejoin': 'round'
      }));
      const inner = svgEl('g');
      for (const f of spec.facets) {
        inner.append(svgEl('path', {
          d: f.d,
          fill: f.fill,
          stroke: '#0c3323',
          'stroke-width': '.7',
          'stroke-linejoin': 'round'
        }));
      }
      inner.append(svgEl('path', {
        d: spec.rim,
        fill: 'none',
        stroke: '#ffe59c',
        'stroke-width': '.85',
        'stroke-opacity': '.75',
        'stroke-linejoin': 'round'
      }));
      inner.append(svgEl('path', {
        d: spec.glint,
        fill: 'none',
        stroke: '#ffffff',
        'stroke-width': '1.1',
        'stroke-opacity': '.65',
        'stroke-linecap': 'round'
      }));
      for (const [rx, ry] of spec.rivets) {
        inner.append(svgEl('circle', {
          cx: rx,
          cy: ry,
          r: '1.6',
          fill: '#fff1b5',
          stroke: '#704412',
          'stroke-width': '.65'
        }));
      }
      plate.append(inner);
      group.append(plate);
      plateNodes[spec.id] = plate;
    }
    return group;
  }

  function buildCrestAura() {
    const crest = svgEl('g', { id: 'wyrm-crest-aura' });
    const t2 = svgEl('g', { class: 'evo-crest-tier evo-crest-t2' });
    t2.append(svgEl('path', {
      d: 'M218,195 Q206,184 198,176 M198,214 Q185,203 176,196',
      fill: 'none',
      stroke: 'url(#evo-crest-blaze)',
      'stroke-width': '2.2',
      'stroke-linecap': 'round',
      opacity: '.72'
    }));

    const t1 = svgEl('g', { class: 'evo-crest-tier evo-crest-t1' });
    t1.append(svgEl('path', {
      d: 'M214,188 Q195,168 182,152 M184,212 Q165,194 150,180 M208,314 Q194,327 184,337',
      fill: 'none',
      stroke: 'url(#evo-crest-blaze)',
      'stroke-width': '2.6',
      'stroke-linecap': 'round',
      opacity: '.82'
    }));

    const t0 = svgEl('g', { class: 'evo-crest-tier evo-crest-t0' });
    t0.append(svgEl('path', {
      d: 'M234,184 Q220,160 212,140 M196,184 Q174,155 156,132 M168,224 Q146,204 128,186 M194,318 Q176,336 164,348',
      fill: 'none',
      stroke: 'url(#evo-crest-blaze)',
      'stroke-width': '3',
      'stroke-linecap': 'round',
      opacity: '.88'
    }));
    t0.append(svgEl('path', {
      d: 'M242,196 Q256,194 266,204 Q256,201 244,204 Z',
      fill: '#fff1a6',
      opacity: '.85'
    }));

    crest.append(t2, t1, t0);
    return crest;
  }

  function buildWingAura() {
    const aura = svgEl('g', { id: 'wyrm-wing-aura' });
    const t2 = svgEl('g', { class: 'evo-wing-tier evo-wing-t2' });
    t2.append(svgEl('path', {
      d: 'M158,330 Q130,272 104,218 M152,338 Q116,304 82,276 M146,348 Q110,335 76,326',
      fill: 'none',
      stroke: '#ff9c38',
      'stroke-width': '1.7',
      'stroke-linecap': 'round',
      opacity: '.58'
    }));

    const t1 = svgEl('g', { class: 'evo-wing-tier evo-wing-t1' });
    t1.append(svgEl('path', {
      d: 'M160,322 Q132,250 106,174 M152,332 Q112,282 70,242 M146,344 Q104,324 62,312',
      fill: 'none',
      stroke: '#ffd364',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      opacity: '.72'
    }));

    const t0 = svgEl('g', { class: 'evo-wing-tier evo-wing-t0' });
    t0.append(svgEl('path', {
      d: 'M162,318 Q138,242 114,158 M156,328 Q114,274 68,230 M148,342 Q104,320 58,304',
      fill: 'none',
      stroke: '#ff8a28',
      'stroke-width': '4.2',
      'stroke-opacity': '.38',
      'stroke-linecap': 'round'
    }));
    t0.append(svgEl('path', {
      d: 'M162,318 Q138,242 114,158 M156,328 Q114,274 68,230 M148,342 Q104,320 58,304',
      fill: 'none',
      stroke: '#ffe794',
      'stroke-width': '1.6',
      'stroke-opacity': '.82',
      'stroke-linecap': 'round'
    }));

    aura.append(t2, t1, t0);
    return aura;
  }

  function ensureArmorNodes() {
    if (armorReady && document.getElementById('wyrm-armor')?.isConnected) return true;
    const svg = document.querySelector('.portrait .plate > svg');
    const head = document.getElementById('wyrm-head');
    const wing = document.getElementById('wyrm-wing');
    const eye = document.getElementById('wyrm-eye');
    if (!svg || !head) return false;

    ensureDefs(svg);
    const armor = svgEl('g', { id: 'wyrm-armor' });
    shardLayer = svgEl('g', { class: 'evo-shards' });
    armor.append(buildFissures(), buildPlates(), shardLayer);

    const crest = buildCrestAura();
    if (eye && eye.parentNode === head) {
      head.insertBefore(crest, eye);
      head.insertBefore(armor, eye);
    } else {
      head.append(crest, armor);
    }

    if (wing) wing.append(buildWingAura());
    armorReady = true;
    return true;
  }

  function spawnShatter(spec, tier = 1) {
    if (!shardLayer) return;
    const scaleBoost = 1 + (tier - 1) * .35;
    const flash = svgEl('path', {
      d: 'M0,-28 L5,-5 L28,0 L5,5 L0,28 L-5,5 L-28,0 L-5,-5 Z',
      fill: tier >= 3 ? '#fff3a8' : '#fff7cc',
      transform: `translate(${spec.cx}, ${spec.cy})`
    });
    shardLayer.append(flash);
    if (typeof flash.animate === 'function') {
      flash.animate(
        [
          { opacity: 1, transform: `translate(${spec.cx}px, ${spec.cy}px) scale(${(.45 * scaleBoost).toFixed(2)}) rotate(0deg)` },
          { opacity: .98, transform: `translate(${spec.cx}px, ${spec.cy}px) scale(${(1.3 * scaleBoost).toFixed(2)}) rotate(24deg)`, offset: .28 },
          { opacity: 0, transform: `translate(${spec.cx}px, ${spec.cy}px) scale(.18) rotate(52deg)` }
        ],
        { duration: 420 + tier * 70, easing: 'ease-out', fill: 'both' }
      ).finished.then(() => flash.remove()).catch(() => flash.remove());
    } else {
      flash.remove();
    }

    if (tier >= 2) {
      const ringCount = tier === 3 ? 2 : 1;
      for (let r = 0; r < ringCount; r++) {
        const ring = svgEl('circle', {
          cx: 0,
          cy: 0,
          r: 18,
          fill: 'none',
          stroke: r === 0 ? (tier === 3 ? '#ffd97a' : '#ffaa44') : '#ff641c',
          'stroke-width': tier === 3 ? '3.4' : '2.4'
        });
        shardLayer.append(ring);
        if (typeof ring.animate === 'function') {
          ring.animate(
            [
              { opacity: .95, transform: `translate(${spec.cx}px, ${spec.cy}px) scale(.45)` },
              { opacity: 0, transform: `translate(${spec.cx}px, ${spec.cy}px) scale(${(2.4 + tier * .5 + r * .6).toFixed(2)})` }
            ],
            { duration: 460 + r * 140, delay: r * 70, easing: 'cubic-bezier(.16,.84,.36,1)', fill: 'both' }
          ).finished.then(() => ring.remove()).catch(() => ring.remove());
        } else {
          ring.remove();
        }
      }
    }

    const shardCount = tier === 1 ? 8 : tier === 2 ? 12 : 16;
    for (let i = 0; i < shardCount; i++) {
      const angle = -2.25 + (i / Math.max(1, shardCount - 1)) * 4.5 + (i % 2 ? .18 : -.12);
      const dist = (30 + (i % 4) * 19) * scaleBoost;
      const tx = Math.cos(angle) * dist;
      const ty = Math.sin(angle) * dist + 14 + tier * 6;
      const rot = (i % 2 ? 1 : -1) * (65 + i * 27);
      const fill = tier === 3 && i % 4 === 1 ? '#ff9836' : i % 3 === 0 ? '#f6d177' : '#35b97b';
      const shard = svgEl('polygon', {
        points: i % 2 ? '0,-9 8,2 -6,8' : '-7,-6 7,-2 3,8 -5,4',
        fill,
        stroke: '#fff0ad',
        'stroke-width': '.75'
      });
      shardLayer.append(shard);
      if (typeof shard.animate === 'function') {
        shard.animate(
          [
            { opacity: 1, transform: `translate(${spec.cx}px, ${spec.cy}px) rotate(0deg) scale(${(.95 + tier * .12).toFixed(2)})` },
            { opacity: .94, transform: `translate(${(spec.cx + tx * .55).toFixed(1)}px, ${(spec.cy + ty * .42).toFixed(1)}px) rotate(${(rot * .5).toFixed(1)}deg) scale(${(1.08 + tier * .08).toFixed(2)})`, offset: .45 },
            { opacity: 0, transform: `translate(${(spec.cx + tx).toFixed(1)}px, ${(spec.cy + ty).toFixed(1)}px) rotate(${rot}deg) scale(.32)` }
          ],
          { duration: 480 + tier * 55 + (i % 3) * 55, easing: 'cubic-bezier(.16,.78,.32,1)', fill: 'both' }
        ).finished.then(() => shard.remove()).catch(() => shard.remove());
      } else {
        shard.remove();
      }
    }
  }

  function setArmor(n, animate = false) {
    const raw = Number(n);
    const next = Math.max(0, Math.min(3, Math.round(Number.isFinite(raw) ? raw : 3)));
    const prev = currentArmor;
    currentArmor = next;

    if (!ensureArmorNodes()) return;

    const portrait = document.querySelector('.portrait');
    const svg = document.querySelector('.portrait .plate > svg');
    if (portrait) portrait.dataset.armor = String(next);
    if (svg) svg.dataset.armor = String(next);

    const brokenCount = 3 - next;
    for (let i = 0; i < plateNodes.length; i++) {
      plateNodes[i].classList.toggle('is-broken', i < brokenCount);
    }

    if (animate && !isQuiet() && next < prev) {
      const prevBroken = 3 - prev;
      for (let i = prevBroken; i < brokenCount; i++) {
        if (PLATE_SPECS[i]) spawnShatter(PLATE_SPECS[i], i + 1);
      }
    } else if (shardLayer) {
      shardLayer.replaceChildren();
    }
  }

  let vaultBg = null;

  function ensureVaultBg() {
    if (vaultBg && vaultBg.isConnected) return;
    vaultBg = document.createElement('div');
    vaultBg.id = 'evo-vault-bg';
    vaultBg.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 26; i++) {
      const ember = document.createElement('span');
      ember.className = 'evo-ember';
      const x = ((i * 37 + 11) % 96) + 2;
      const s = 3 + (i % 4) * 1.8;
      const drift = ((i % 2 ? 1 : -1) * (14 + (i % 5) * 9));
      const dur = 3.4 + (i % 6) * .65;
      const delay = -((i * .53) % dur);
      const rest = 8 + (i * 19) % 72;
      ember.style.setProperty('--x', `${x}%`);
      ember.style.setProperty('--s', `${s}px`);
      ember.style.setProperty('--d', `${drift}px`);
      ember.style.setProperty('--dur', `${dur}s`);
      ember.style.setProperty('--delay', `${delay}s`);
      ember.style.setProperty('--rest', `${rest}%`);
      vaultBg.append(ember);
    }
    document.body.prepend(vaultBg);
  }

  function setVault(on) {
    const active = Boolean(on);
    document.body.classList.toggle('vault', active);
    if (active) {
      ensureVaultBg();
    } else if (vaultBg) {
      vaultBg.remove();
      vaultBg = null;
    }
  }

  let sweepLayer = null;
  let sweepCanvas = null;
  let sweepTitle = null;

  function ensureSweepNodes() {
    if (sweepLayer && sweepLayer.isConnected) return;
    sweepLayer = document.createElement('div');
    sweepLayer.className = 'evo-sweep-layer';
    sweepLayer.setAttribute('aria-hidden', 'true');

    sweepCanvas = document.createElement('canvas');
    sweepCanvas.className = 'evo-sweep-canvas';

    sweepTitle = document.createElement('div');
    sweepTitle.className = 'evo-sweep-title';
    const small = document.createElement('small');
    small.textContent = '+1 FREE SPIN · 5× LINES';
    const strong = document.createElement('strong');
    strong.textContent = 'Ember Vault';
    sweepTitle.append(small, strong);

    sweepLayer.append(sweepCanvas, sweepTitle);
    document.body.append(sweepLayer);
  }

  function sizeCanvas(canvas) {
    const w = Math.max(1, innerWidth);
    const h = Math.max(1, innerHeight);
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const cw = Math.round(w * dpr);
    const ch = Math.round(h * dpr);
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function drawBreachShock(ctx, w, h, p, origin) {
    const burst = smoothstep(0, .38, p) * (1 - smoothstep(.32, .62, p));
    if (burst <= 0) return;
    const diag = Math.hypot(w, h);
    const radius = diag * (.12 + smoothstep(0, .5, p) * .95);
    ctx.save();
    const glow = ctx.createRadialGradient(origin.x, origin.y, 4, origin.x, origin.y, radius * .85);
    glow.addColorStop(0, `rgba(255, 232, 148, ${(burst * .72).toFixed(3)})`);
    glow.addColorStop(.32, `rgba(255, 118, 28, ${(burst * .45).toFixed(3)})`);
    glow.addColorStop(.7, `rgba(110, 22, 12, ${(burst * .2).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(18, 6, 8, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = `rgba(255, 198, 96, ${(burst * .75).toFixed(3)})`;
    ctx.lineWidth = Math.max(2, diag * .005) * (1 - p * .6);
    ctx.beginPath();
    ctx.arc(origin.x, origin.y, radius * .62, 0, Math.PI * 2);
    ctx.stroke();

    const crackReach = smoothstep(.02, .36, p) * diag * .78;
    for (let i = 0; i < 8; i++) {
      const a = -1.1 + i * .78;
      ctx.save();
      ctx.globalAlpha = burst * .85;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(origin.x, origin.y);
      let px = origin.x;
      let py = origin.y;
      for (let s = 1; s <= 5; s++) {
        const u = s / 5;
        const jag = Math.sin(i * 4.7 + s * 2.9) * 26 * u;
        px = origin.x + Math.cos(a) * crackReach * u - Math.sin(a) * jag;
        py = origin.y + Math.sin(a) * crackReach * u + Math.cos(a) * jag;
        ctx.lineTo(px, py);
      }
      ctx.strokeStyle = 'rgba(255, 88, 20, 0.55)';
      ctx.lineWidth = 6.5;
      ctx.stroke();
      ctx.strokeStyle = '#ffe99e';
      ctx.lineWidth = 1.9;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawOrganicRib(ctx, ax, ay, cx, cy, bx, by, wStart, wEnd, lit) {
    const steps = 14;
    const leftPts = [];
    const rightPts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const it = 1 - t;
      const x = it * it * ax + 2 * it * t * cx + t * t * bx;
      const y = it * it * ay + 2 * it * t * cy + t * t * by;
      const tx = 2 * it * (cx - ax) + 2 * t * (bx - cx);
      const ty = 2 * it * (cy - ay) + 2 * t * (by - cy);
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len;
      const ny = tx / len;
      const rad = mix(wStart, wEnd, t);
      leftPts.push([x + nx * rad, y + ny * rad]);
      rightPts.push([x - nx * rad, y - ny * rad]);
    }
    const g = ctx.createLinearGradient(ax, ay, bx, by);
    g.addColorStop(0, '#0d261f');
    g.addColorStop(.45, lit ? '#2d7a59' : '#1b4739');
    g.addColorStop(.82, lit ? '#d99848' : '#7a522a');
    g.addColorStop(1, '#ffe29c');

    ctx.beginPath();
    ctx.moveTo(leftPts[0][0], leftPts[0][1]);
    for (let i = 1; i <= steps; i++) ctx.lineTo(leftPts[i][0], leftPts[i][1]);
    for (let i = steps; i >= 0; i--) ctx.lineTo(rightPts[i][0], rightPts[i][1]);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#091118';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.strokeStyle = lit ? 'rgba(255, 224, 146, 0.72)' : 'rgba(232, 184, 118, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(leftPts[0][0], leftPts[0][1]);
    for (let i = 1; i <= steps; i++) ctx.lineTo(leftPts[i][0], leftPts[i][1]);
    ctx.stroke();
  }

  function drawOrganicWingSweep(ctx, w, h, p, origin) {
    const wingP = clamp((p - .1) / .76);
    if (wingP <= 0 || wingP >= 1) return;
    const diag = Math.hypot(w, h);
    const portraitMode = h > w;
    const sweepEase = smoothstep(0, 1, wingP);
    const alpha = smoothstep(0, .14, wingP) * (1 - smoothstep(.84, 1, wingP));
    const heat = smoothstep(.24, .65, p);

    ctx.save();
    ctx.globalAlpha = alpha;

    const sx = portraitMode
      ? mix(origin.x - w * .55, w * 1.35, sweepEase)
      : mix(-diag * .52, w + diag * .78, sweepEase);
    const sy = portraitMode
      ? mix(-h * .12, h * 1.15, sweepEase)
      : origin.y - h * .14 - Math.sin(wingP * Math.PI) * h * .16;

    const wrist = { x: sx, y: sy };
    const elbow = {
      x: wrist.x - diag * (portraitMode ? .24 : .32),
      y: wrist.y + diag * (portraitMode ? .06 : .15)
    };
    const shoulder = {
      x: elbow.x - diag * .34,
      y: elbow.y - diag * .06
    };

    const fanTilt = mix(portraitMode ? .35 : -.22, portraitMode ? 1.02 : .5, sweepEase);
    const fingerSpecs = [
      { ang: -1.04, len: .66, bend: .16 },
      { ang: -.52, len: .82, bend: .22 },
      { ang: .02, len: .76, bend: .26 },
      { ang: .54, len: .62, bend: .28 }
    ];
    const fingers = fingerSpecs.map((spec) => {
      const a = spec.ang + fanTilt;
      const len = diag * spec.len;
      const ctrl = {
        x: wrist.x + Math.cos(a - spec.bend * .45) * len * .54,
        y: wrist.y + Math.sin(a - spec.bend * .45) * len * .54
      };
      const tip = {
        x: wrist.x + Math.cos(a + spec.bend * .35) * len,
        y: wrist.y + Math.sin(a + spec.bend * .35) * len
      };
      return { ctrl, tip, a };
    });

    const trailBase = { x: elbow.x - diag * .16, y: elbow.y + diag * .44 };

    // Layered scalloped membranes matching Jadefang's dark indigo/emerald/molten palette
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i];
      const nextTip = i < fingers.length - 1 ? fingers[i + 1].tip : trailBase;
      const scallopX = (f.tip.x + nextTip.x) * .5 - (nextTip.y - f.tip.y) * .22;
      const scallopY = (f.tip.y + nextTip.y) * .5 + (nextTip.x - f.tip.x) * .22;

      const mg = ctx.createLinearGradient(wrist.x, wrist.y, nextTip.x, nextTip.y);
      mg.addColorStop(0, heat > .5 ? '#203b31' : '#13372c');
      mg.addColorStop(.48, '#231d32');
      mg.addColorStop(.82, heat > .4 ? '#6e2816' : '#392842');
      mg.addColorStop(1, heat > .4 ? '#ff7d2a' : '#734a3a');

      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.moveTo(wrist.x, wrist.y);
      ctx.quadraticCurveTo(f.ctrl.x, f.ctrl.y, f.tip.x, f.tip.y);
      ctx.quadraticCurveTo(scallopX, scallopY, nextTip.x, nextTip.y);
      if (i === fingers.length - 1) ctx.lineTo(elbow.x, elbow.y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = heat > .4 ? 'rgba(255, 174, 76, 0.72)' : 'rgba(218, 170, 108, 0.55)';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Organic heat-lit membrane folds
      for (let v = 1; v <= 4; v++) {
        const u = v / 5;
        const bx = mix(wrist.x, f.tip.x, u);
        const by = mix(wrist.y, f.tip.y, u);
        const ex = mix(bx, scallopX, .78);
        const ey = mix(by, scallopY, .78);
        ctx.strokeStyle = v % 2 ? `rgba(255, 168, 72, ${(0.22 + heat * .24).toFixed(2)})` : 'rgba(84, 214, 148, 0.24)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo((bx + ex) * .5 + Math.sin(i + v) * 14, (by + ey) * .5 + 12, ex, ey);
        ctx.stroke();
      }
    }

    // Inner wing shadow fold
    const innerGrad = ctx.createLinearGradient(shoulder.x, shoulder.y, trailBase.x, trailBase.y);
    innerGrad.addColorStop(0, '#091815');
    innerGrad.addColorStop(.58, '#1b1424');
    innerGrad.addColorStop(1, '#4c1a10');
    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y);
    ctx.lineTo(elbow.x, elbow.y);
    ctx.lineTo(wrist.x, wrist.y);
    ctx.lineTo(trailBase.x, trailBase.y);
    ctx.quadraticCurveTo(shoulder.x, trailBase.y + diag * .1, shoulder.x - diag * .24, shoulder.y + diag * .34);
    ctx.closePath();
    ctx.fill();

    // Curved organic leading arm & fingers
    const armW = Math.max(10, diag * .017);
    drawOrganicRib(ctx, shoulder.x, shoulder.y, (shoulder.x + elbow.x) * .5, (shoulder.y + elbow.y) * .5 - 14, elbow.x, elbow.y, armW * 1.15, armW * .88, heat > .35);
    drawOrganicRib(ctx, elbow.x, elbow.y, (elbow.x + wrist.x) * .5, (elbow.y + wrist.y) * .5 - 14, wrist.x, wrist.y, armW * .88, armW * .7, true);
    // Smooth organic elbow joint scale cap
    ctx.fillStyle = '#1b5d44';
    ctx.strokeStyle = '#ffd57a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(elbow.x, elbow.y, armW * .92, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Armored emerald scales along the curved forearm
    for (let s = 0; s < 8; s++) {
      const t = (s + .5) / 8;
      const sx2 = mix(elbow.x, wrist.x, t);
      const sy2 = mix(elbow.y, wrist.y, t) - Math.sin(t * Math.PI) * 8;
      const ang = Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x);
      const sz = Math.max(7, diag * .014) * (1 - t * .22);
      ctx.save();
      ctx.translate(sx2, sy2);
      ctx.rotate(ang);
      ctx.fillStyle = s % 2 ? '#299e6e' : '#176646';
      ctx.strokeStyle = '#ffd57a';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(sz * 1.15, 0);
      ctx.lineTo(0, -sz * .64);
      ctx.lineTo(-sz * .92, 0);
      ctx.lineTo(0, sz * .64);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    for (const f of fingers) {
      drawOrganicRib(ctx, wrist.x, wrist.y, f.ctrl.x, f.ctrl.y, f.tip.x, f.tip.y, armW * .52, armW * .16, heat > .3);
    }

    // Ivory-gold wing spur claw at wrist
    ctx.save();
    ctx.translate(wrist.x, wrist.y);
    ctx.rotate(fanTilt - 1.38);
    const cl = Math.max(28, diag * .045);
    const cg = ctx.createLinearGradient(0, 0, cl, 0);
    cg.addColorStop(0, '#ffeab0');
    cg.addColorStop(.55, '#a87038');
    cg.addColorStop(1, '#2a1612');
    ctx.fillStyle = cg;
    ctx.strokeStyle = '#140c10';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-cl * .12, -cl * .18);
    ctx.quadraticCurveTo(cl * .52, -cl * .26, cl, cl * .12);
    ctx.quadraticCurveTo(cl * .45, cl * .05, -cl * .1, cl * .16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Trailing volcanic wind & gust ribbons behind the wing
    for (let g = 0; g < 12; g++) {
      const gx = wrist.x - diag * (.05 + (g % 5) * .12);
      const gy = wrist.y + (g - 5.5) * diag * .065;
      const glen = diag * (.14 + (g % 3) * .06);
      const lg = ctx.createLinearGradient(gx, gy, gx - glen, gy + glen * .2);
      lg.addColorStop(0, g % 2 ? 'rgba(255, 198, 92, 0.45)' : 'rgba(92, 240, 168, 0.34)');
      lg.addColorStop(1, 'rgba(255, 96, 24, 0)');
      ctx.strokeStyle = lg;
      ctx.lineWidth = 2.5 + (g % 3);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.quadraticCurveTo(gx - glen * .5, gy + Math.sin(g + p * 8) * 26, gx - glen, gy + glen * .18);
      ctx.stroke();
    }

    ctx.restore();
  }

  function sweep(p) {
    const progress = clamp(Number(p) || 0);
    if (progress >= 1) {
      if (sweepLayer) {
        sweepLayer.remove();
        sweepLayer = null;
        sweepCanvas = null;
        sweepTitle = null;
      }
      return;
    }

    ensureSweepNodes();
    const { ctx, w, h } = sizeCanvas(sweepCanvas);
    const quiet = isQuiet();
    const portraitRect = document.querySelector('.portrait')?.getBoundingClientRect();
    const origin = portraitRect && portraitRect.width > 0
      ? { x: portraitRect.left + portraitRect.width * .52, y: portraitRect.top + portraitRect.height * .48 }
      : { x: w * .22, y: h * .45 };

    if (!quiet) drawBreachShock(ctx, w, h, progress, origin);

    const veilIn = smoothstep(.18, .44, progress);
    const veilOut = 1 - smoothstep(.55, .85, progress);
    const veilAlpha = (progress <= .5 ? veilIn : veilOut) * .92;

    if (veilAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = veilAlpha;
      const g = ctx.createRadialGradient(origin.x, origin.y, 12, w * .5, h * .5, Math.hypot(w, h) * .72);
      g.addColorStop(0, progress < .48 ? '#182b20' : '#4a170a');
      g.addColorStop(.52, progress < .48 ? '#0a1414' : '#1b0908');
      g.addColorStop(1, '#070306');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    if (!quiet) {
      drawOrganicWingSweep(ctx, w, h, progress, origin);
      const emberFade = smoothstep(.06, .24, progress) * (1 - smoothstep(.8, .98, progress));
      if (emberFade > 0) {
        for (let i = 0; i < 46; i++) {
          const t = (progress * 1.45 + i * .031) % 1;
          const x = mix(-30, w + 30, t);
          const y = ((i * 97 + 41) % h) + Math.sin(progress * 11 + i) * 24;
          const r = 1.6 + (i % 4) * 1.15;
          drawStar(ctx, x, y, r * 1.8, i % 3 === 0 ? '#fff2b0' : i % 3 === 1 ? '#ff942e' : '#6cf5a6', emberFade * (.48 + (i % 3) * .2));
        }
      }
    }

    const titleIn = smoothstep(.5, .62, progress);
    const titleOut = 1 - smoothstep(.84, .97, progress);
    const titleAlpha = titleIn * titleOut;
    const scale = mix(.92, 1.03, smoothstep(.5, .95, progress));
    sweepTitle.style.opacity = String(titleAlpha);
    sweepTitle.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(4)})`;
  }

  let hoardCanvas = null;

  function ensureHoardCanvas() {
    if (hoardCanvas && hoardCanvas.isConnected) return;
    hoardCanvas = document.createElement('canvas');
    hoardCanvas.className = 'evo-hoard-canvas';
    hoardCanvas.setAttribute('aria-hidden', 'true');
    document.body.append(hoardCanvas);
  }

  function vaultHoard(p, marks = 600) {
    const progress = clamp(Number(p) || 0);
    if (progress >= 1) {
      if (hoardCanvas) {
        hoardCanvas.remove();
        hoardCanvas = null;
      }
      return;
    }
    const grid = document.getElementById('grid');
    if (!grid) return;

    ensureHoardCanvas();
    const { ctx } = sizeCanvas(hoardCanvas);
    const quiet = isQuiet();
    const gr = grid.getBoundingClientRect();
    const cx = gr.left + gr.width * .5;
    const cy = gr.top + gr.height * .48;
    const size = Math.max(96, Math.min(gr.width * .34, gr.height * .52));
    const tier = marks >= 110000 ? 4 : marks >= 12000 ? 3 : marks >= 4000 ? 2 : marks >= 1500 ? 1 : 0;

    const fade = smoothstep(0, .12, progress) * (1 - smoothstep(.84, 1, progress));
    const rise = quiet ? 1 : easeBack(clamp(progress / .22));
    const open = quiet ? 1 : smoothstep(.2, .48, progress);

    ctx.save();
    ctx.translate(cx, cy + (1 - Math.min(1, rise)) * 22);
    ctx.globalAlpha = fade;

    // Volcanic reliquary seal & sunburst rays behind coffer
    const raysR = size * (1.05 + open * (.45 + tier * .16));
    const halo = ctx.createRadialGradient(0, 0, size * .12, 0, 0, raysR);
    halo.addColorStop(0, tier >= 3 ? 'rgba(255, 248, 184, 0.92)' : 'rgba(255, 224, 126, 0.8)');
    halo.addColorStop(.45, tier >= 2 ? 'rgba(255, 134, 34, 0.45)' : 'rgba(42, 214, 136, 0.36)');
    halo.addColorStop(1, 'rgba(18, 6, 8, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, raysR, 0, Math.PI * 2);
    ctx.fill();

    if (open > .05) {
      ctx.save();
      ctx.rotate(quiet ? 0 : progress * .75);
      const beamCount = 10 + tier * 2;
      for (let i = 0; i < beamCount; i++) {
        const a = (i / beamCount) * Math.PI * 2;
        ctx.fillStyle = i % 2 ? `rgba(255, 228, 128, ${(0.28 * open).toFixed(3)})` : `rgba(88, 246, 174, ${(0.22 * open).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, raysR * .95, a, a + .12);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Volcanic rune ring
    const ringR = size * .72;
    ctx.save();
    ctx.rotate(quiet ? 0 : -progress * 1.1);
    ctx.strokeStyle = '#ffdc82';
    ctx.lineWidth = 2.2;
    ctx.shadowColor = '#ff7d24';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#5cf5aa';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, ringR * .88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Forged Ember Vault Reliquary Coffer
    const w = size * .94;
    const h = size * .58;
    const lidLift = open * h * .56;

    // Light pillar erupting from open vault
    if (open > 0) {
      const pillar = ctx.createLinearGradient(0, -h * .12, 0, -h * 1.65);
      pillar.addColorStop(0, `rgba(255, 248, 186, ${(0.92 * open).toFixed(3)})`);
      pillar.addColorStop(.45, `rgba(74, 242, 162, ${(0.48 * open).toFixed(3)})`);
      pillar.addColorStop(1, 'rgba(255, 164, 42, 0)');
      ctx.fillStyle = pillar;
      ctx.beginPath();
      ctx.moveTo(-w * .4, -h * .1);
      ctx.lineTo(-w * .72, -h * 1.55);
      ctx.lineTo(w * .72, -h * 1.55);
      ctx.lineTo(w * .4, -h * .1);
      ctx.closePath();
      ctx.fill();
    }

    // Back cavity
    ctx.fillStyle = '#240b09';
    ctx.strokeStyle = '#e5a43f';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-w * .5, -h * .08 - lidLift * .5);
    ctx.quadraticCurveTo(0, -h * .62 - lidLift, w * .5, -h * .08 - lidLift * .5);
    ctx.lineTo(w * .5, -h * .08);
    ctx.lineTo(-w * .5, -h * .08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Coffer body (volcanic obsidian + hammered gold bands)
    const bodyGrad = ctx.createLinearGradient(-w * .5, -h * .1, w * .5, h * .56);
    bodyGrad.addColorStop(0, '#5a1e16');
    bodyGrad.addColorStop(.5, '#2b0e12');
    bodyGrad.addColorStop(1, '#16070a');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#ffd56e';
    ctx.lineWidth = 2.6;
    roundBox(ctx, -w * .5, -h * .1, w, h * .66, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f2be55';
    for (const bx of [-w * .32, w * .32]) {
      ctx.fillRect(bx - 5, -h * .1, 10, h * .66);
    }

    // Domed dragon-scale lid
    const lidGrad = ctx.createLinearGradient(-w * .5, -h * .6 - lidLift, w * .5, -h * .08);
    lidGrad.addColorStop(0, '#1a6b4a');
    lidGrad.addColorStop(.5, '#f7c85c');
    lidGrad.addColorStop(1, '#783412');
    ctx.fillStyle = lidGrad;
    ctx.strokeStyle = '#fff0b0';
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(-w * .52, -h * .08 - lidLift * .44);
    ctx.quadraticCurveTo(0, -h * .58 - lidLift, w * .52, -h * .08 - lidLift * .44);
    ctx.lineTo(w * .47, -h * .08 - lidLift * .18);
    ctx.quadraticCurveTo(0, -h * .2 - lidLift * .44, -w * .47, -h * .08 - lidLift * .18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Emerald core crest clasp
    ctx.fillStyle = '#ffdf78';
    ctx.strokeStyle = '#5e310c';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -h * .22);
    ctx.lineTo(13, -h * .05);
    ctx.lineTo(0, h * .14);
    ctx.lineTo(-13, -h * .05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#38f59d';
    ctx.beginPath();
    ctx.moveTo(0, -h * .15);
    ctx.lineTo(7, -h * .05);
    ctx.lineTo(0, h * .06);
    ctx.lineTo(-7, -h * .05);
    ctx.closePath();
    ctx.fill();

    // Erupting gold coins & faceted emeralds
    if (open > .12) {
      const count = 26 + tier * 10;
      const geyser = quiet ? .6 : smoothstep(.22, .94, progress);
      for (let i = 0; i < count; i++) {
        const delay = (i % 7) * .048;
        const t = clamp((geyser - delay) / .68);
        if (t <= 0) continue;
        const angle = -Math.PI * .5 + (((i * 31) % 100) / 100 - .5) * 1.9;
        const speed = w * (.58 + (i % 5) * .22);
        const px = Math.cos(angle) * speed * t;
        const py = -h * .15 + Math.sin(angle) * speed * t + t * t * h * 1.6;
        const pAlpha = fade * (1 - smoothstep(.78, 1, t));
        ctx.save();
        ctx.globalAlpha = pAlpha;
        ctx.translate(px, py);
        if (i % 4 === 0) {
          ctx.rotate(t * 5 + i);
          const gsz = 6 + (i % 3) * 1.5;
          ctx.fillStyle = '#47f7a2';
          ctx.strokeStyle = '#d4ffea';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(0, -gsz);
          ctx.lineTo(gsz * .78, 0);
          ctx.lineTo(0, gsz);
          ctx.lineTo(-gsz * .78, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          const spinX = Math.max(.22, Math.abs(Math.cos(t * 10 + i)));
          const cr = 5.4 + (i % 3) * 1.4;
          ctx.scale(spinX, 1);
          ctx.fillStyle = '#ffd55e';
          ctx.strokeStyle = '#9f6114';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, cr, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fff9d6';
          ctx.beginPath();
          ctx.arc(-cr * .25, -cr * .25, cr * .32, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Forged multiplier badge above the hoard
    const badgeAlpha = smoothstep(.28, .44, progress) * (1 - smoothstep(.82, .96, progress));
    if (badgeAlpha > 0) {
      const multLabel = `${Number((marks / 100).toFixed(2))}×`;
      ctx.save();
      ctx.globalAlpha = badgeAlpha;
      const bw = Math.max(76, multLabel.length * 18 + 26);
      const bh = 34;
      const by = -h * .92 - open * 16;
      ctx.fillStyle = 'rgba(26, 10, 12, 0.92)';
      ctx.strokeStyle = '#ffe18e';
      ctx.lineWidth = 2.2;
      ctx.shadowColor = '#ff7b24';
      ctx.shadowBlur = 14;
      roundBox(ctx, -bw * .5, by - bh * .5, bw, bh, 17);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff4c4';
      ctx.font = '900 20px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(multLabel, 0, by + 1);
      ctx.restore();
    }

    ctx.restore();
  }

  let relicsCanvas = null;

  function ensureRelicsCanvas() {
    if (relicsCanvas && relicsCanvas.isConnected) return;
    relicsCanvas = document.createElement('canvas');
    relicsCanvas.className = 'evo-relics-canvas';
    relicsCanvas.setAttribute('aria-hidden', 'true');
    document.body.append(relicsCanvas);
  }

  function drawColumnIgnite(ctx, rect, p, quiet) {
    const fade = smoothstep(0, .16, p) * (1 - smoothstep(.8, 1, p));
    if (fade <= 0) return;
    const { left, top, width, height } = rect;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left - 6, top - 16, width + 12, height + 24);
    ctx.clip();

    const colGlow = ctx.createLinearGradient(left, top + height, left, top);
    colGlow.addColorStop(0, `rgba(255, 112, 24, ${(0.42 * fade).toFixed(3)})`);
    colGlow.addColorStop(.55, `rgba(255, 174, 48, ${(0.22 * fade).toFixed(3)})`);
    colGlow.addColorStop(1, `rgba(255, 224, 120, ${(0.12 * fade).toFixed(3)})`);
    ctx.fillStyle = colGlow;
    ctx.fillRect(left, top, width, height);

    ctx.strokeStyle = `rgba(255, 212, 108, ${(0.88 * fade).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(left + 1, top + 1, Math.max(2, width - 2), Math.max(2, height - 2));

    const rise = quiet ? .65 : smoothstep(.04, .72, p);
    const layers = [
      { color: 'rgba(255, 78, 16, 0.56)', scale: 1 },
      { color: 'rgba(255, 156, 36, 0.68)', scale: .74 },
      { color: 'rgba(255, 240, 156, 0.82)', scale: .42 }
    ];
    for (let j = 0; j < layers.length; j++) {
      const layer = layers[j];
      ctx.fillStyle = layer.color;
      ctx.globalAlpha = fade;
      const cx = left + width * .5;
      const baseY = top + height;
      const tipY = mix(baseY - height * .1, top + 6, rise);
      const span = width * .46 * layer.scale;
      ctx.beginPath();
      ctx.moveTo(cx - span, baseY);
      const steps = 14;
      for (let i = 1; i <= steps; i++) {
        const u = i / steps;
        const y = mix(baseY, tipY, u);
        const taper = Math.sin(u * Math.PI * .82 + .18);
        const wave = quiet ? 0 : Math.sin(u * 11 - p * 18 + j * 1.4) * span * .28;
        ctx.lineTo(cx - span * taper * (1 - u * .45) + wave, y);
      }
      ctx.lineTo(cx + (quiet ? 0 : Math.sin(p * 16 + j) * 5), tipY - 8 * layer.scale);
      for (let i = steps; i >= 1; i--) {
        const u = i / steps;
        const y = mix(baseY, tipY, u);
        const taper = Math.sin(u * Math.PI * .82 + .18);
        const wave = quiet ? 0 : Math.cos(u * 10 - p * 17 + j * 1.1) * span * .28;
        ctx.lineTo(cx + span * taper * (1 - u * .45) + wave, y);
      }
      ctx.lineTo(cx + span, baseY);
      ctx.closePath();
      ctx.fill();
    }

    if (!quiet) {
      for (let i = 0; i < 14; i++) {
        const t = (p * 1.4 + i * .071) % 1;
        const x = left + width * (.16 + ((i * 37) % 68) / 100) + Math.sin(t * 9 + i) * 6;
        const y = mix(top + height - 6, top + 6, t);
        drawStar(ctx, x, y, 2 + (i % 3), i % 2 ? '#fff4b8' : '#ff9b30', fade * Math.sin(t * Math.PI));
      }
    }
    ctx.restore();
  }

  function drawOrbHalo(ctx, anchor, factor, p, quiet, allAnchors) {
    const fade = smoothstep(0, .14, p) * (1 - smoothstep(.82, 1, p));
    if (fade <= 0) return;
    const pop = quiet ? 1 : easeBack(clamp(p / .24));
    const spin = quiet ? 0 : p * Math.PI * 2.2;

    for (const pt of allAnchors) {
      const rr = Math.min(pt.w, pt.h) * .45;
      ctx.save();
      ctx.globalAlpha = fade * .65;
      ctx.strokeStyle = '#c978ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const r = Math.max(36, Math.min(anchor.w, anchor.h) * .56) * mix(.75, 1.04, clamp(pop));
    ctx.save();
    ctx.translate(anchor.x, anchor.y);
    ctx.globalAlpha = fade;

    const halo = ctx.createRadialGradient(0, 0, r * .25, 0, 0, r * 1.35);
    halo.addColorStop(0, 'rgba(176, 86, 255, 0.25)');
    halo.addColorStop(.65, 'rgba(148, 44, 232, 0.42)');
    halo.addColorStop(1, 'rgba(120, 24, 210, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(spin);
    ctx.strokeStyle = '#e7b3ff';
    ctx.shadowColor = '#b44dff';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#9e38ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * .84, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#f4d9ff';
      ctx.beginPath();
      ctx.moveTo(0, -r - 4);
      ctx.lineTo(3.5, -r + 2);
      ctx.lineTo(0, -r + 8);
      ctx.lineTo(-3.5, -r + 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    const badgeY = -r * .88;
    const bw = 46;
    const bh = 28;
    ctx.fillStyle = '#250c3e';
    ctx.strokeStyle = '#f1c7ff';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#b95cff';
    ctx.shadowBlur = 10;
    roundBox(ctx, -bw * .5, badgeY - bh * .5, bw, bh, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff3ff';
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`x${factor}`, 0, badgeY + 1);
    ctx.restore();
  }

  function drawChest(ctx, anchor, size, p, quiet) {
    const fade = smoothstep(0, .14, p) * (1 - smoothstep(.84, 1, p));
    if (fade <= 0) return;
    const scale = quiet ? 1 : easeBack(clamp(p / .2));
    const open = quiet ? 1 : smoothstep(.18, .44, p);
    const w = size * .86;
    const h = size * .54;

    ctx.save();
    ctx.translate(anchor.x, anchor.y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = fade;

    const shadow = ctx.createRadialGradient(0, h * .55, 6, 0, h * .55, w * .85);
    shadow.addColorStop(0, 'rgba(10, 4, 8, 0.72)');
    shadow.addColorStop(1, 'rgba(10, 4, 8, 0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(0, h * .55, w * .82, h * .34, 0, 0, Math.PI * 2);
    ctx.fill();

    if (open > 0) {
      const beam = ctx.createRadialGradient(0, -h * .12, 4, 0, -h * .42, w * .86);
      beam.addColorStop(0, `rgba(255, 248, 186, ${(0.9 * open).toFixed(3)})`);
      beam.addColorStop(.5, `rgba(255, 196, 68, ${(0.45 * open).toFixed(3)})`);
      beam.addColorStop(1, 'rgba(255, 160, 32, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(-w * .42, -h * .12);
      ctx.lineTo(-w * .78, -h * 1.45);
      ctx.lineTo(w * .78, -h * 1.45);
      ctx.lineTo(w * .42, -h * .12);
      ctx.closePath();
      ctx.fill();
    }

    const lidLift = open * h * .52;
    const lidCurve = mix(h * .48, h * .24, open);

    ctx.fillStyle = '#38160c';
    ctx.strokeStyle = '#d49a3c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-w * .48, -h * .08 - lidLift * .55);
    ctx.quadraticCurveTo(0, -h * .55 - lidLift, w * .48, -h * .08 - lidLift * .55);
    ctx.lineTo(w * .48, -h * .08);
    ctx.lineTo(-w * .48, -h * .08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const bodyGrad = ctx.createLinearGradient(-w * .5, -h * .1, w * .5, h * .55);
    bodyGrad.addColorStop(0, '#6b2c15');
    bodyGrad.addColorStop(.55, '#42180c');
    bodyGrad.addColorStop(1, '#260c07');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#f5c763';
    ctx.lineWidth = 2.4;
    roundBox(ctx, -w * .48, -h * .1, w * .96, h * .64, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e7b14c';
    for (const sx of [-w * .3, w * .3]) {
      ctx.fillRect(sx - 4, -h * .1, 8, h * .64);
    }

    const lidGrad = ctx.createLinearGradient(-w * .5, -h * .55 - lidLift, w * .5, -h * .08);
    lidGrad.addColorStop(0, '#873818');
    lidGrad.addColorStop(.5, '#f2c15c');
    lidGrad.addColorStop(1, '#8c5316');
    ctx.fillStyle = lidGrad;
    ctx.strokeStyle = '#ffe99d';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-w * .5, -h * .08 - lidLift * .42);
    ctx.quadraticCurveTo(0, -h * .1 - lidCurve - lidLift, w * .5, -h * .08 - lidLift * .42);
    ctx.lineTo(w * .46, -h * .08 - lidLift * .16);
    ctx.quadraticCurveTo(0, -h * .16 - lidLift * .45, -w * .46, -h * .08 - lidLift * .16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe283';
    ctx.strokeStyle = '#6d3e0c';
    ctx.lineWidth = 1.6;
    roundBox(ctx, -9, -h * .16, 18, 20, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2bd484';
    ctx.beginPath();
    ctx.arc(0, -h * .16 + 9, 4, 0, Math.PI * 2);
    ctx.fill();

    if (open > .15) {
      const coinProgress = quiet ? .6 : smoothstep(.24, .92, p);
      for (let i = 0; i < 24; i++) {
        const delay = (i % 6) * .055;
        const t = clamp((coinProgress - delay) / .72);
        if (t <= 0) continue;
        const angle = -Math.PI * .5 + (((i * 29) % 100) / 100 - .5) * 1.65;
        const speed = w * (.52 + (i % 5) * .16);
        const cx = Math.cos(angle) * speed * t;
        const cy = -h * .14 + Math.sin(angle) * speed * t + t * t * h * 1.45;
        const spinX = Math.max(.22, Math.abs(Math.cos(t * 9 + i)));
        const cr = 5.5 + (i % 3) * 1.3;
        const cAlpha = 1 - smoothstep(.78, 1, t);

        ctx.save();
        ctx.globalAlpha = fade * cAlpha;
        ctx.translate(cx, cy);
        ctx.scale(spinX, 1);
        ctx.fillStyle = '#ffd55e';
        ctx.strokeStyle = '#9f6114';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, cr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff8cf';
        ctx.beginPath();
        ctx.arc(-cr * .25, -cr * .25, cr * .32, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  function cellCenter(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width * .5, y: r.top + r.height * .5, w: r.width, h: r.height };
  }

  function relics(p, cues) {
    const progress = clamp(Number(p) || 0);
    const list = Array.isArray(cues) ? cues.filter(Boolean) : [];
    if (progress >= 1 || !list.length) {
      if (relicsCanvas) {
        relicsCanvas.remove();
        relicsCanvas = null;
      }
      return;
    }

    const grid = document.getElementById('grid');
    if (!grid) return;

    ensureRelicsCanvas();
    const { ctx } = sizeCanvas(relicsCanvas);
    const quiet = isQuiet();
    const gr = grid.getBoundingClientRect();
    const cols = [...grid.querySelectorAll('.reel')];

    const igniteCues = list.filter(c => c.type === 'ignite');
    const litCols = new Set();
    for (const c of igniteCues) {
      if (Array.isArray(c.columns)) {
        for (const col of c.columns) {
          const idx = Math.trunc(Number(col));
          if (Number.isInteger(idx) && idx >= 0 && idx < cols.length) litCols.add(idx);
        }
      }
    }
    for (const idx of litCols) {
      drawColumnIgnite(ctx, cols[idx].getBoundingClientRect(), progress, quiet);
    }

    const orbCue = list.find(c => c.type === 'orb');
    let orbAnchor = null;
    if (orbCue) {
      const orbCells = [...grid.querySelectorAll('.cell.hit[data-relic="O"]')];
      const fallbackOrb = orbCells.length ? orbCells : [...grid.querySelectorAll('.cell[data-relic="O"]')];
      const anchors = fallbackOrb.map(cellCenter);
      orbAnchor = anchors.length
        ? anchors[Math.floor(anchors.length / 2)]
        : { x: gr.left + gr.width * .28, y: gr.top + gr.height * .36, w: gr.width / 5, h: gr.height / 4 };
      drawOrbHalo(ctx, orbAnchor, orbCue.factor ?? 2, progress, quiet, anchors);
    }

    const chestCue = list.find(c => c.type === 'chest');
    if (chestCue) {
      const keyCells = [...grid.querySelectorAll('.cell.hit[data-relic="K"]')];
      const fallbackKey = keyCells.length ? keyCells : [...grid.querySelectorAll('.cell[data-relic="K"]')];
      const size = Math.max(78, Math.min(gr.width * .24, gr.height * .36));
      let anchor = fallbackKey.length
        ? cellCenter(fallbackKey[Math.floor(fallbackKey.length / 2)])
        : { x: gr.left + gr.width * .5, y: gr.top + gr.height * .62, w: size, h: size };

      if (orbAnchor && Math.hypot(anchor.x - orbAnchor.x, anchor.y - orbAnchor.y) < size * 1.55) {
        const onLeft = orbAnchor.x < gr.left + gr.width * .5;
        anchor = {
          x: gr.left + gr.width * (onLeft ? .73 : .27),
          y: gr.top + gr.height * .66,
          w: size,
          h: size
        };
      }
      drawChest(ctx, anchor, size, progress, quiet);
    }
  }

  return { setArmor, setVault, sweep, relics, platePoint, vaultHoard };
})();
