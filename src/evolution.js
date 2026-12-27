const Evolution = (() => {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const isQuiet = () =>
    document.body.classList.contains('quiet') ||
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
    (typeof Stage !== 'undefined' && Boolean(Stage.quiet?.()));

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
      ['28%', '#dda151'],
      ['62%', '#704021'],
      ['88%', '#ffd287'],
      ['100%', '#b57b28']
    ]);
    addGrad('evo-jade-hi', '0%', '0%', '100%', '100%', [
      ['0%', '#8aefbc'],
      ['55%', '#247f69'],
      ['100%', '#0f4a33']
    ]);
    addGrad('evo-jade-bright', '0%', '0%', '100%', '100%', [
      ['0%', '#b0ffd2'],
      ['38%', '#3cc784'],
      ['100%', '#156243']
    ]);
    addGrad('evo-jade-mid', '0%', '0%', '100%', '100%', [
      ['0%', '#288f62'],
      ['100%', '#0f2a2b']
    ]);
    addGrad('evo-jade-deep', '0%', '0%', '100%', '100%', [
      ['0%', '#176645'],
      ['100%', '#101b22']
    ]);
    addGrad('evo-jade-shadow', '0%', '0%', '100%', '100%', [
      ['0%', '#1c7550'],
      ['100%', '#061f15']
    ]);
    const heat = svgEl('radialGradient', { id: 'evo-rupture', cx: '49%', cy: '46%', r: '57%' });
    for (const [offset, color] of [['0%', '#e27a37'], ['30%', '#7d3928'], ['67%', '#352225'], ['100%', '#19202b']]) {
      heat.append(svgEl('stop', { offset, 'stop-color': color }));
    }
    defs.append(heat);
    addGrad('evo-crest-blaze', '0%', '100%', '100%', '0%', [
      ['0%', '#ff5514'],
      ['48%', '#ffae34'],
      ['100%', '#fff3a8']
    ]);
  }

  function buildFissures() {
    const group = svgEl('g', { class: 'evo-fissures' });
    const chipFacets = [
      'M257 244l10-7 9-3-4 5-8 2Zm33 5 4-3-3 12-5 4 3-8Zm-22 17 10-2-7 5Z',
      'M216 261l14-9 10-7-1 6-14 8Zm42 3 5-7-2 15-6 10 1-10Zm-24 22 7 1-6 4Z',
      'M173 288l16-12 10-7-3 8-17 7Zm47 10 5-10-3 18-8 9 4-11Zm-26 22 7-3-6 8-4-6Z'
    ];
    FISSURE_PATHS.forEach((paths, idx) => {
      const spec = PLATE_SPECS[idx];
      const cluster = svgEl('g', { class: `evo-fissure evo-fissure-${idx + 1}` });
      cluster.append(svgEl('path', {
        d: spec.rim, fill: 'url(#evo-rupture)', stroke: '#391e1d', 'stroke-width': '2.4', opacity: '.90'
      }));
      cluster.append(svgEl('path', {
        d: chipFacets[idx], fill: '#5f372b', stroke: '#e18647', 'stroke-width': '.65', 'stroke-opacity': '.73'
      }));
      const d = paths.join(' ');
      for (const [stroke, width, opacity] of [
        ['#9b2717', 8.8, .65], ['#ef531a', 5.4, .83], ['#ffc14e', 2.5, .98], ['#fff7ce', .92, .98]
      ]) {
        cluster.append(svgEl('path', { d, fill: 'none', stroke, 'stroke-width': width, opacity }));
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

    if (wing) (wing.querySelector('#wyrm-sail') || wing).append(buildWingAura());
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
    if (animate && next === 0 && !isQuiet()) Forge.warmWing();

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
      if (!isQuiet()) Forge.warmChest(hoardWidth(document.getElementById('grid').getBoundingClientRect()));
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
    const ctx = canvas.getContext('2d');
    surface(ctx, w, h);
    return { ctx, w, h };
  }

  function drawBreachShock(ctx, w, h, p, origin) {
    const reveal = smoothstep(0, .095, p);
    const burst = reveal * (1 - smoothstep(.22, .59, p));
    if (burst <= 0) return;
    const plate = platePoint(2);
    const m = document.getElementById('wyrm-head')?.getScreenCTM();
    const ox = m ? m.a * plate.cx + m.c * plate.cy + m.e : origin.x;
    const oy = m ? m.b * plate.cx + m.d * plate.cy + m.f : origin.y;
    const scale = Math.max(79, Math.min(240, Math.min(w, h) * .32));
    const out = smoothstep(0, .43, p);
    const r = scale * (.31 + out * 1.06);
    const split = smoothstep(0, .28, p);
    const rot = -.52 + out * .13;
    const tau = Math.PI * 2;
    ctx.save();
    ctx.translate(ox, oy);
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, scale * 1.39);
    glow.addColorStop(0, '#ffbb62ca');
    glow.addColorStop(.22, '#f68f465f');
    glow.addColorStop(.61, '#4ac6a229');
    glow.addColorStop(1, '#100c2100');
    ctx.globalAlpha = burst * .88;
    ctx.fillStyle = glow;
    ctx.fillRect(-scale * 1.39, -scale * 1.39, scale * 2.78, scale * 2.78);
    ctx.rotate(rot);
    ctx.scale(1, .77);

    for (let i = 0; i < 13; i++) {
      const a = i * tau / 13 + out * .1;
      const gap = .035 + split * (.015 + (i * 3 % 5) * .013);
      const hi = a + tau / 13 - gap;
      const lo = a + gap;
      const mid = (hi + lo) / 2;
      const edge = 1 + Math.sin(i * 3.12) * .064;
      const rim = r * edge, base = rim * (.83 + .025 * Math.sin(i * 2.1));
      const panel = i !== 4 && i !== 10;
      if (panel) {
        ctx.globalAlpha = burst * .9;
        ctx.fillStyle = i % 3 ? '#17252a' : '#2e2629';
        ctx.beginPath();
        ctx.moveTo(Math.cos(lo) * rim, Math.sin(lo) * rim);
        ctx.lineTo(Math.cos(mid) * (rim + scale * .036), Math.sin(mid) * (rim + scale * .036));
        ctx.lineTo(Math.cos(hi) * (rim - scale * .028), Math.sin(hi) * (rim - scale * .028));
        ctx.lineTo(Math.cos(hi - .038) * base, Math.sin(hi - .038) * base);
        ctx.lineTo(Math.cos(mid) * (base - scale * .021), Math.sin(mid) * (base - scale * .021));
        ctx.lineTo(Math.cos(lo + .025) * (base + scale * .031), Math.sin(lo + .025) * (base + scale * .031));
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = Math.max(1, scale * .009);
        ctx.strokeStyle = i % 3 ? '#a78b55' : '#6e987f';
        ctx.stroke();
        ctx.globalAlpha = burst * .88;
        ctx.strokeStyle = i % 4 === 2 ? '#9ceccb' : '#ffe3a0';
        ctx.beginPath();
        ctx.moveTo(Math.cos(lo + .019) * rim, Math.sin(lo + .019) * rim);
        ctx.lineTo(Math.cos(mid) * (rim + scale * .035), Math.sin(mid) * (rim + scale * .035));
        ctx.stroke();
        ctx.save();
        ctx.rotate(mid);
        const glyph = Math.max(4.5, scale * .036);
        ctx.translate((base + rim) * .5, 0);
        ctx.scale(glyph, glyph);
        ctx.strokeStyle = i % 3 ? '#efd488' : '#96e9ba';
        ctx.lineWidth = .14;
        ctx.beginPath();
        ctx.moveTo(-.8, -.64);
        ctx.lineTo(.7, 0);
        ctx.lineTo(-.8, .64);
        ctx.moveTo(-.43, -.42);
        ctx.lineTo(-.43, .46);
        if (i % 2) {
          ctx.moveTo(.14, -.49);
          ctx.lineTo(.66, -.75);
        } else {
          ctx.moveTo(.14, .49);
          ctx.lineTo(.66, .75);
        }
        ctx.stroke();
        ctx.restore();
      }
      if (i % 3 === 0) {
        ctx.lineWidth = Math.max(1, scale * .008);
        ctx.globalAlpha = burst * .53;
        ctx.strokeStyle = i % 2 ? '#efae6d' : '#8ee5b9';
        ctx.beginPath();
        ctx.arc(0, 0, rim * (1.12 + split * .07), lo - .13, hi + .12);
        ctx.stroke();
      }
    }

    const crack = (stretch, width, offset, angle, seed) => {
      ctx.save();
      ctx.rotate(angle);
      ctx.translate(0, offset);
      const path = (sign, short) => {
        for (let j = 0; j <= 5; j++) {
          const i = sign > 0 ? j : 5 - j;
          const z = i / 5;
          const x = (short ? .29 + z * .68 : z) * stretch;
          const jag = Math.sin(seed * 5.9 + i * 3.13) * stretch * .075 * (i ? .97 - z * .62 : 0);
          const y = jag + sign * width * (1 - z) * (i % 2 ? .49 : .28);
          if (j || sign < 0) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
      };
      ctx.globalAlpha = Math.min(1, burst * 1.2);
      ctx.beginPath();
      path(1, false);
      path(-1, false);
      ctx.closePath();
      ctx.fillStyle = '#110e19';
      ctx.fill();
      ctx.beginPath();
      path(1, false);
      ctx.strokeStyle = '#e3753d';
      ctx.lineWidth = Math.max(1.2, width * .2);
      ctx.stroke();
      ctx.beginPath();
      path(1, true);
      ctx.strokeStyle = seed % 4 ? '#ffd886' : '#a2f3c8';
      ctx.lineWidth = Math.max(.85, width * .065);
      ctx.stroke();
      const fork = stretch * .52;
      ctx.beginPath();
      ctx.moveTo(fork * .58, 0);
      ctx.lineTo(fork, -width * .6);
      ctx.lineTo(fork * 1.37, -width * 1.6);
      ctx.lineTo(fork * 1.26, -width * 1.12);
      ctx.lineTo(fork * .99, -width * .26);
      ctx.closePath();
      ctx.fillStyle = '#1b141e';
      ctx.fill();
      ctx.strokeStyle = '#d08d58';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    };
    for (let i = 0; i < 8; i++) {
      const a = -.86 + i * tau / 8 + Math.sin(i * 7.957) * .3;
      const reach = scale * (.55 + split * (1.06 + (i * 5 % 7) * .106));
      crack(reach, scale * (.043 + (i % 3) * .014) * reveal, Math.sin(i * 2.7) * 8, a, i);
    }
    ctx.restore();
  }

  function sweep(p) {
    const progress = clamp(Number(p) || 0);
    if (progress >= 1) {
      Forge.releaseWing();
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
      Forge.wing(ctx, w, h, progress);
      const emberFade = smoothstep(.06, .24, progress) * (1 - smoothstep(.8, .98, progress));
      if (emberFade > 0) {
        for (let i = 0; i < 46; i++) {
          const t = (progress * 1.45 + i * .031) % 1;
          const x = mix(-30, w + 30, t);
          const y = ((i * 97 + 41) % h) + Math.sin(progress * 11 + i) * 24;
          const r = (1.6 + (i % 4) * 1.15) * clamp(Math.hypot(w, h) / 1300 + .15);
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

  const hoardWidth = r => Math.min(r.width * .56, r.height * .72);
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
    const tier = marks >= 110000 ? 4 : marks >= 12000 ? 3 : marks >= 4000 ? 2 : marks >= 1500 ? 1 : 0;
    const width = hoardWidth(gr) * (1 + tier * .035);
    const cx = gr.left + gr.width * .5;
    const cy = gr.top + gr.height * .67;
    const fade = smoothstep(0, .1, progress) * (1 - smoothstep(.88, 1, progress));
    const land = quiet ? 1 : easeBack(clamp(progress / .17));
    const unlock = quiet ? 1 : smoothstep(.16, .3, progress);
    const open = quiet ? 1 : easeBack(smoothstep(.27, .56, progress));

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.save();
    ctx.beginPath();
    ctx.rect(gr.left, gr.top, gr.width, gr.height);
    ctx.clip();
    const shade = ctx.createRadialGradient(cx, cy, width * .3, cx, cy, Math.hypot(gr.width, gr.height) * .72);
    shade.addColorStop(0, 'rgba(30, 9, 10, .74)');
    shade.addColorStop(1, 'rgba(9, 4, 10, .9)');
    ctx.fillStyle = shade;
    ctx.fillRect(gr.left, gr.top, gr.width, gr.height);
    const heat = clamp(open) * (.55 + tier * .11);
    Forge.rays(ctx, cx, cy - width * .16, Math.max(gr.width, gr.height) * (.46 + tier * .05), quiet ? 0 : progress * .5, 14 + tier * 2, heat, tier > 2);
    Forge.glow(ctx, cx, cy - width * .12, width * (.8 + tier * .06), ['rgba(255,236,158,.85)', 'rgba(255,142,44,.4)', tier > 1 ? 'rgba(255,82,22,.16)' : 'rgba(40,190,120,.14)', 'rgba(20,6,8,0)'], heat);
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy - (1 - land) * width * .22);
    if (unlock < 1) ctx.rotate(Math.sin(unlock * 24) * .012 * Math.sin(unlock * Math.PI));
    Forge.chest(ctx, width, {
      open: Math.max(0, open),
      unlock,
      heap: .6 + tier * .1,
      wealth: tier,
      light: .62 + tier * .09,
      burst: quiet ? 0 : clamp((progress - .36) / .56),
      count: 16 + tier * 9
    });
    ctx.restore();

    const shown = quiet ? 1 : smoothstep(.4, .52, progress);
    if (shown > 0) {
      ctx.globalAlpha = fade * shown;
      const size = Math.max(15, Math.min(44, width * .115)) * mix(1.35, 1, easeBack(shown));
      Forge.plaque(ctx, cx, Math.min(cy + width * .42, gr.bottom - size), `${Number((marks / 100).toFixed(2))}×`, size);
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

  function drawColumnIgnite(ctx, reel, col, p, quiet) {
    const fade = smoothstep(0, .12, p) * (1 - smoothstep(.82, 1, p));
    if (fade <= 0) return;
    const r = reel.getBoundingClientRect();
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.left, r.top, r.width, r.height);
    ctx.clip();
    ctx.globalAlpha = fade;
    const wash = ctx.createLinearGradient(0, r.bottom, 0, r.top);
    wash.addColorStop(0, 'rgba(255, 112, 24, .5)');
    wash.addColorStop(1, 'rgba(255, 188, 72, .08)');
    ctx.fillStyle = wash;
    ctx.fillRect(r.left, r.top, r.width, r.height);
    const t = p * 1.45;
    for (const [i, cell] of [...reel.querySelectorAll('.cell[data-relic="C"]')].entries()) {
      const c = cellCenter(cell);
      const base = c.y + c.h * .5, grow = quiet ? 1 : easeBack(smoothstep(.05 + col * .025, .3 + col * .025, p));
      Forge.glow(ctx, c.x, c.y, c.w * .8, ['rgba(255,214,110,.7)', 'rgba(255,120,30,.3)', 'rgba(255,80,20,0)'], grow);
      for (const [k, [dx, size]] of [[-.36, .36], [.37, .34], [-.15, .27], [.17, .28]].entries()) {
        Forge.flame(ctx, c.x + dx * c.w, base, c.w * size * Math.max(0, grow), t, k + i * 3 + col, quiet);
      }
    }
    if (!quiet) for (let i = 0; i < 9; i++) {
      const k = (p * 1.3 + i * .113) % 1;
      drawStar(ctx, r.left + r.width * (.12 + (i * 37 % 76) / 100) + Math.sin(k * 8 + i) * 5, mix(r.bottom, r.top, k), 2 + i % 3, i % 2 ? '#fff0b0' : '#ff9d3c', fade * Math.sin(k * Math.PI));
    }
    ctx.restore();
  }

  function drawOrb(ctx, anchor, factor, p, quiet, anchors) {
    const fade = smoothstep(0, .12, p) * (1 - smoothstep(.84, 1, p));
    if (fade <= 0) return;
    const pop = quiet ? 1 : easeBack(smoothstep(0, .28, p));
    ctx.save();
    ctx.globalAlpha = fade;
    for (const [i, pt] of anchors.entries()) {
      const r = Math.min(pt.w, pt.h);
      Forge.glow(ctx, pt.x, pt.y, r * .72, ['rgba(226,176,255,.5)', 'rgba(150,60,240,.34)', 'rgba(96,20,190,0)']);
      if (pt === anchor || quiet) continue;
      for (let k = 0; k < 3; k++) {
        const u = clamp(p * 2.1 - k * .08);
        if (u <= 0 || u >= 1) continue;
        drawStar(ctx, mix(pt.x, anchor.x, u), mix(pt.y, anchor.y, u) - Math.sin(u * Math.PI) * r * (.2 + k * .12), 4 + k, i % 2 ? '#f3d4ff' : '#c98cff', fade);
      }
    }
    const r = Math.min(anchor.w, anchor.h) * .5 * pop;
    Forge.sigil(ctx, anchor.x, anchor.y, r, quiet ? 0 : p * 1.5);
    const size = Math.max(13, Math.min(26, anchor.h * .2));
    Forge.plaque(ctx, anchor.x, anchor.y + Math.min(anchor.w, anchor.h) * .37, `×${factor}`, size, ['#5a2596', '#250c3e', '#fbe9ff']);
    ctx.restore();
  }

  function drawChest(ctx, anchor, size, p, quiet) {
    const fade = smoothstep(0, .1, p) * (1 - smoothstep(.86, 1, p));
    if (fade <= 0) return;
    const land = quiet ? 1 : easeBack(clamp(p / .16));
    const open = quiet ? 1 : easeBack(smoothstep(.2, .46, p));
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(anchor.x, anchor.y);
    Forge.glow(ctx, 0, size * .1, size * .95, ['rgba(14,5,10,.88)', 'rgba(14,5,10,.6)', 'rgba(14,5,10,0)']);
    Forge.rays(ctx, 0, -size * .12, size * 1.05, quiet ? 0 : p * .5, 14, clamp(open) * .5, true);
    ctx.translate(0, -(1 - land) * size * .2);
    Forge.chest(ctx, size, {
      kind: 'oak',
      open: Math.max(0, open),
      unlock: quiet ? 1 : smoothstep(.1, .24, p),
      heap: .5,
      light: .6,
      burst: quiet ? 0 : clamp((p - .28) / .6),
      count: 13
    });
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
      drawColumnIgnite(ctx, cols[idx], idx, progress, quiet);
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
      drawOrb(ctx, orbAnchor, orbCue.factor ?? 2, progress, quiet, anchors);
    }

    const chestCue = list.find(c => c.type === 'chest');
    if (chestCue) {
      const keyCells = [...grid.querySelectorAll('.cell.hit[data-relic="K"]')];
      const fallbackKey = keyCells.length ? keyCells : [...grid.querySelectorAll('.cell[data-relic="K"]')];
      const size = Math.max(70, Math.min(gr.width * .3, gr.height * .4));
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