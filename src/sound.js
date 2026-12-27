const LairAudio = (() => {
  const STORAGE_KEY = 'jadefang_muted';
  const MASTER_GAIN = 0.88;
  const MAX_VOICES = 24;

  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let satNode = null;
  let mixBus = null;
  let bedDuckGain = null;
  let sfxBus = null;
  let roomImpulse = null;
  let roomReturn = null;
  let whiteBuf = null;
  let pinkBuf = null;
  let brownBuf = null;
  let crackleBuf = null;
  let breathBuf = null;
  let coinBuf = null;
  let crystalBuf = null;
  let mechBuf = null;
  let unlocked = false;
  let isMuted = readMuted();
  const activeVoices = new Set();
  let bed = null;
  let level = -1;
  let live = false;
  let lastTickAt = 0;

  function readMuted() {
    try {
      const v = globalThis.localStorage && globalThis.localStorage.getItem(STORAGE_KEY);
      return v === '1' || v === 'true';
    } catch (_) {
      return false;
    }
  }

  function writeMuted(next) {
    try {
      if (globalThis.localStorage) {
        globalThis.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      }
    } catch (_) {}
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function jitter(val, pct) {
    return val * (1 + (Math.random() * 2 - 1) * pct);
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function wrapCrossfade(data, fadeLen) {
    const n = data.length;
    const f = Math.min(fadeLen, Math.floor(n * 0.1));
    for (let i = 0; i < f; i++) {
      const k = i / f;
      const gIn = Math.sin(k * Math.PI * 0.5);
      const gOut = Math.cos(k * Math.PI * 0.5);
      const tailIdx = n - f + i;
      const blended = data[i] * gIn + data[tailIdx] * gOut;
      data[i] = blended;
      data[tailIdx] = data[tailIdx] * gIn + data[i] * gOut;
    }
  }

  function normalizeRms(data, targetRms) {
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    const rms = Math.sqrt(sum / data.length) || 1;
    const scale = targetRms / rms;
    for (let i = 0; i < data.length; i++) {
      data[i] = clamp(data[i] * scale, -0.95, 0.95);
    }
  }

  function normalizePeak(data, targetPeak) {
    let peak = 0;
    for (let i = 0; i < data.length; i++) {
      const a = Math.abs(data[i]);
      if (a > peak) peak = a;
    }
    if (peak <= 0) return;
    const scale = targetPeak / peak;
    for (let i = 0; i < data.length; i++) data[i] *= scale;
  }

  function buildNoiseBuffers(audioCtx) {
    const sr = audioCtx.sampleRate || 44100;

    const pLen = Math.floor(sr * 2.0);
    const pb = audioCtx.createBuffer(1, pLen, sr);
    const pd = pb.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < pLen; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    normalizeRms(pd, 0.28);
    wrapCrossfade(pd, 512);

    const brLen = Math.floor(sr * 2.0);
    const brb = audioCtx.createBuffer(1, brLen, sr);
    const brd = brb.getChannelData(0);
    let acc = 0;
    let dc = 0;
    for (let i = 0; i < brLen; i++) {
      const w = Math.random() * 2 - 1;
      acc = (acc + 0.025 * w) / 1.025;
      dc = dc * 0.998 + acc * 0.002;
      brd[i] = acc - dc;
    }
    normalizeRms(brd, 0.32);
    wrapCrossfade(brd, 512);

    const wLen = Math.floor(sr * 1.6);
    const wb = audioCtx.createBuffer(1, wLen, sr);
    const wd = wb.getChannelData(0);
    for (let i = 0; i < wLen; i++) {
      wd[i] = (Math.random() * 2 - 1) * 0.58 + pd[i % pLen] * 0.42;
    }
    normalizeRms(wd, 0.28);

    const cLen = Math.floor(sr * 1.6);
    const cb = audioCtx.createBuffer(1, cLen, sr);
    const cd = cb.getChannelData(0);
    for (let i = 0; i < cLen; i++) {
      const r = Math.random();
      if (r > 0.9935) {
        const amp = (0.35 + Math.random() * 0.65) * (Math.random() < 0.5 ? -1 : 1);
        cd[i] = amp;
        if (i + 1 < cLen) cd[i + 1] += amp * 0.42;
        if (i + 2 < cLen) cd[i + 2] -= amp * 0.16;
      }
      cd[i] += brd[i % brLen] * 0.06;
    }
    normalizePeak(cd, 0.75);

    const bLen = Math.floor(sr * 2.4);
    const bhb = audioCtx.createBuffer(1, bLen, sr);
    const bhd = bhb.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < bLen; i++) {
      const t = i / sr;
      const raw = pd[i % pLen] * 0.55 + brd[i % brLen] * 0.45;
      lp = lp * 0.86 + raw * 0.14;
      const rasp = 0.76 + 0.24 * Math.sin(2 * Math.PI * 56 * t + Math.sin(2 * Math.PI * 11 * t) * 1.4);
      const swell = 0.82 + 0.18 * Math.sin(2 * Math.PI * (t / 2.4));
      bhd[i] = (raw * 0.45 + lp * 0.55) * rasp * swell;
    }
    normalizeRms(bhd, 0.30);
    wrapCrossfade(bhd, 1024);

    const coinLen = Math.floor(sr * 0.16);
    const coinb = audioCtx.createBuffer(1, coinLen, sr);
    const coind = coinb.getChannelData(0);
    const coinRatios = [1.0, 1.52, 2.13, 2.86, 3.71];
    const coinGains = [0.42, 0.28, 0.18, 0.09, 0.04];
    const coinDecays = [0.13, 0.095, 0.06, 0.038, 0.022];
    const coinPhases = coinRatios.map(() => Math.random() * Math.PI * 2);
    for (let i = 0; i < coinLen; i++) {
      const t = i / sr;
      const att = t < 0.0015 ? t / 0.0015 : 1;
      let s = 0;
      for (let m = 0; m < coinRatios.length; m++) {
        s += coinGains[m] * Math.sin(2 * Math.PI * 1860 * coinRatios[m] * t + coinPhases[m]) * Math.exp(-t / coinDecays[m]);
      }
      const fmIdx = 2.4 * Math.exp(-t / 0.0045);
      const strike = 0.32 * Math.sin(2 * Math.PI * 2120 * t + fmIdx * Math.sin(2 * Math.PI * 5110 * t)) * Math.exp(-t / 0.011);
      const rel = i > coinLen - 400 ? (coinLen - i) / 400 : 1;
      coind[i] = (s + strike) * att * rel;
    }
    normalizePeak(coind, 0.72);

    const crysLen = Math.floor(sr * 0.28);
    const crysb = audioCtx.createBuffer(1, crysLen, sr);
    const crysd = crysb.getChannelData(0);
    const crysRatios = [1.0, 1.41, 2.18, 2.94, 4.12];
    const crysGains = [0.44, 0.30, 0.20, 0.11, 0.05];
    const crysDecays = [0.22, 0.17, 0.11, 0.065, 0.032];
    const crysPhases = crysRatios.map(() => Math.random() * Math.PI * 2);
    for (let i = 0; i < crysLen; i++) {
      const t = i / sr;
      const att = t < 0.0015 ? t / 0.0015 : 1;
      let s = 0;
      for (let m = 0; m < crysRatios.length; m++) {
        s += crysGains[m] * Math.sin(2 * Math.PI * 620 * crysRatios[m] * t + crysPhases[m]) * Math.exp(-t / crysDecays[m]);
      }
      const crackEnv = Math.exp(-t / 0.014) + 0.55 * Math.exp(-Math.abs(t - 0.008) / 0.004) + 0.35 * Math.exp(-Math.abs(t - 0.018) / 0.005);
      const grit = (Math.random() * 2 - 1) * 0.36 * crackEnv;
      const rel = i > crysLen - 600 ? (crysLen - i) / 600 : 1;
      crysd[i] = (s + grit) * att * rel;
    }
    normalizePeak(crysd, 0.76);

    const mechLen = Math.floor(sr * 0.09);
    const mechb = audioCtx.createBuffer(1, mechLen, sr);
    const mechd = mechb.getChannelData(0);
    const mechRatios = [1.0, 1.73, 2.65];
    const mechGains = [0.42, 0.24, 0.12];
    const mechDecays = [0.042, 0.025, 0.014];
    for (let i = 0; i < mechLen; i++) {
      const t = i / sr;
      const att = t < 0.0012 ? t / 0.0012 : 1;
      let s = 0;
      for (let m = 0; m < mechRatios.length; m++) {
        s += mechGains[m] * Math.sin(2 * Math.PI * 760 * mechRatios[m] * t) * Math.exp(-t / mechDecays[m]);
      }
      const bodyF = 152 - 90 * Math.min(1, t / 0.032);
      const body = 0.55 * Math.sin(2 * Math.PI * bodyF * t) * Math.exp(-t / 0.028);
      const click = (Math.random() * 2 - 1) * 0.28 * Math.exp(-t / 0.004);
      const rel = i > mechLen - 300 ? (mechLen - i) / 300 : 1;
      mechd[i] = (s + body + click) * att * rel;
    }
    normalizePeak(mechd, 0.74);

    whiteBuf = wb;
    pinkBuf = pb;
    brownBuf = brb;
    crackleBuf = cb;
    breathBuf = bhb;
    coinBuf = coinb;
    crystalBuf = crysb;
    mechBuf = mechb;
  }

  function buildRoomImpulse(audioCtx) {
    const sr = audioCtx.sampleRate || 44100;
    const decay = 0.44;
    const predelay = 0.011;
    const dur = 0.54;
    const n = Math.floor(sr * dur);
    const ir = audioCtx.createBuffer(2, n, sr);
    const preSamples = Math.floor(sr * predelay);

    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = preSamples; i < n; i++) {
        const t = (i - preSamples) / sr;
        const env = Math.exp(-6.9 * t / decay);
        const raw = (Math.random() * 2 - 1) * env;
        const damp = clamp(0.45 + 0.48 * (t / dur), 0.45, 0.93);
        lp = lp * damp + raw * (1 - damp);
        d[i] = lp * 0.78 + raw * 0.22 * Math.exp(-6.9 * t / (decay * 0.35));
      }
      for (let e = 0; e < 14; e++) {
        const k = preSamples + Math.floor(sr * (0.002 + Math.random() * 0.056));
        if (k < n) {
          const et = (k - preSamples) / sr;
          d[k] += (Math.random() * 2 - 1) * 0.65 * Math.exp(-et / 0.08);
        }
      }
    }

    let energy = 0;
    const ch0 = ir.getChannelData(0);
    const ch1 = ir.getChannelData(1);
    for (let i = 0; i < n; i++) {
      energy += ch0[i] * ch0[i] + ch1[i] * ch1[i];
    }
    const norm = 1 / (Math.sqrt(energy * 0.5) || 1);
    for (let i = 0; i < n; i++) {
      ch0[i] *= norm;
      ch1[i] *= norm;
    }
    return ir;
  }

  function makeSaturatorCurve(drive) {
    const n = 2048;
    const curve = new Float32Array(n);
    const norm = Math.tanh(drive);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(drive * x) / norm;
    }
    return curve;
  }

  function makeSfxBus(audioCtx) {
    const bus = audioCtx.createGain();
    bus.gain.setValueAtTime(1, audioCtx.currentTime);
    bus.connect(mixBus);
    return bus;
  }

  function startRoom() {
    if (!roomImpulse || roomReturn) return;
    try {
      const send = ctx.createBiquadFilter();
      send.type = 'lowpass';
      send.frequency.setValueAtTime(3800, ctx.currentTime);
      send.Q.setValueAtTime(0.7, ctx.currentTime);
      const convolver = ctx.createConvolver();
      convolver.buffer = roomImpulse;
      const output = ctx.createGain();
      output.gain.setValueAtTime(0.15, ctx.currentTime);
      send.connect(convolver);
      convolver.connect(output);
      output.connect(mixBus);
      sfxBus.connect(send);
      roomReturn = output;
    } catch (_) {}
  }

  function ensureGraph() {
    if (ctx && ctx.state !== 'closed') return true;
    const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctor) return false;
    try {
      ctx = new Ctor();
      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(isMuted ? 0 : MASTER_GAIN, ctx.currentTime);

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, ctx.currentTime);
      compressor.knee.setValueAtTime(12, ctx.currentTime);
      compressor.ratio.setValueAtTime(4.2, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.18, ctx.currentTime);

      mixBus = ctx.createGain();
      mixBus.gain.setValueAtTime(1, ctx.currentTime);

      bedDuckGain = ctx.createGain();
      bedDuckGain.gain.setValueAtTime(1, ctx.currentTime);
      bedDuckGain.connect(mixBus);

      buildNoiseBuffers(ctx);

      roomImpulse = null;
      roomReturn = null;
      if (typeof ctx.createConvolver === 'function') {
        try {
          roomImpulse = buildRoomImpulse(ctx);
        } catch (_) {}
      }

      satNode = null;
      if (typeof ctx.createWaveShaper === 'function') {
        try {
          satNode = ctx.createWaveShaper();
          satNode.curve = makeSaturatorCurve(1.15);
        } catch (_) {
          satNode = null;
        }
      }

      mixBus.connect(compressor);
      if (satNode) {
        compressor.connect(satNode);
        satNode.connect(masterGain);
      } else {
        compressor.connect(masterGain);
      }
      masterGain.connect(ctx.destination);

      sfxBus = makeSfxBus(ctx);
      startRoom();
      return true;
    } catch (_) {
      ctx = null;
      masterGain = null;
      compressor = null;
      satNode = null;
      mixBus = null;
      bedDuckGain = null;
      sfxBus = null;
      roomImpulse = null;
      roomReturn = null;
      return false;
    }
  }

  function unlock() {
    if (!ensureGraph()) return;
    unlocked = true;
    try {
      if (masterGain && ctx.state !== 'closed') {
        masterGain.gain.setValueAtTime(isMuted ? 0 : MASTER_GAIN, ctx.currentTime);
      }
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        const p = ctx.resume();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            unlocked = false;
            stopAll();
          });
        }
      }
      startBed();
    } catch (_) {
      unlocked = false;
    }
  }

  function muted() {
    return isMuted;
  }

  function createPanner(panVal = 0) {
    const p = clamp(panVal, -1, 1);
    if (ctx && typeof ctx.createStereoPanner === 'function') {
      try {
        const node = ctx.createStereoPanner();
        node.pan.setValueAtTime(p, ctx.currentTime);
        return node;
      } catch (_) {}
    }
    if (ctx && typeof ctx.createChannelMerger === 'function') {
      try {
        const inGain = ctx.createGain();
        const lGain = ctx.createGain();
        const rGain = ctx.createGain();
        const merger = ctx.createChannelMerger(2);
        const setLaw = (v, t, linear) => {
          const angle = (clamp(v, -1, 1) + 1) * Math.PI * 0.25;
          const lv = Math.cos(angle);
          const rv = Math.sin(angle);
          if (linear) {
            lGain.gain.linearRampToValueAtTime(lv, t);
            rGain.gain.linearRampToValueAtTime(rv, t);
          } else {
            lGain.gain.setValueAtTime(lv, t);
            rGain.gain.setValueAtTime(rv, t);
          }
        };
        setLaw(p, ctx.currentTime, false);
        inGain.connect(lGain);
        inGain.connect(rGain);
        lGain.connect(merger, 0, 0);
        rGain.connect(merger, 0, 1);
        return {
          pan: {
            value: p,
            setValueAtTime: (v, t) => setLaw(v, t, false),
            linearRampToValueAtTime: (v, t) => setLaw(v, t, true),
            exponentialRampToValueAtTime: (v, t) => setLaw(v, t, true),
            setTargetAtTime: (v, t) => setLaw(v, t, true),
            cancelScheduledValues: (t) => {
              lGain.gain.cancelScheduledValues(t);
              rGain.gain.cancelScheduledValues(t);
            }
          },
          connect: (dest) => merger.connect(dest),
          disconnect: () => {
            try {
              inGain.disconnect();
              lGain.disconnect();
              rGain.disconnect();
              merger.disconnect();
            } catch (_) {}
          },
          _in: inGain
        };
      } catch (_) {}
    }
    const bypass = ctx.createGain();
    return {
      pan: {
        value: p,
        setValueAtTime: () => {},
        linearRampToValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
        setTargetAtTime: () => {},
        cancelScheduledValues: () => {}
      },
      connect: (dest) => bypass.connect(dest),
      disconnect: () => {
        try { bypass.disconnect(); } catch (_) {}
      },
      _in: bypass
    };
  }

  function pannerIn(panner) {
    return panner._in || panner;
  }

  function sweepPan(panner, pan0, pan1, t0, t1) {
    const a = clamp(pan0, -1, 1);
    const b = clamp(pan1, -1, 1);
    panner.pan.setValueAtTime(a, t0);
    if (t1 > t0) {
      panner.pan.linearRampToValueAtTime(b, t1);
    }
  }

  function duckBed(depth, holdSec, releaseTau) {
    if (!bedDuckGain || !ctx || ctx.state === 'closed') return;
    const now = ctx.currentTime;
    try {
      bedDuckGain.gain.cancelScheduledValues(now);
      bedDuckGain.gain.setValueAtTime(bedDuckGain.gain.value, now);
      bedDuckGain.gain.linearRampToValueAtTime(clamp(depth, 0.2, 1), now + 0.025);
      bedDuckGain.gain.setTargetAtTime(1, now + holdSec, releaseTau || 0.18);
    } catch (_) {}
  }

  function cleanupVoiceNodes(voice) {
    try {
      voice.gain.disconnect();
    } catch (_) {}
    if (voice.panner) {
      try {
        voice.panner.disconnect();
      } catch (_) {}
    }
    for (const d of voice.disposables) {
      try {
        d.disconnect();
      } catch (_) {}
    }
    voice.nodes.length = 0;
    voice.disposables.length = 0;
    voice.tailNode = null;
  }

  function stopVoice(voice, immediate) {
    if (!voice || voice.stopped) return;
    voice.stopped = true;
    activeVoices.delete(voice);
    if (!ctx || ctx.state === 'closed') return;
    const now = ctx.currentTime;
    const cutAt = immediate ? now + 0.002 : now + 0.012;
    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(voice.gain.gain.value || 0, now);
      voice.gain.gain.linearRampToValueAtTime(0, cutAt);
    } catch (_) {}
    for (const node of voice.nodes) {
      try {
        node.stop(cutAt + 0.002);
      } catch (_) {}
    }
    setTimeout(() => cleanupVoiceNodes(voice), immediate ? 8 : 24);
  }

  function cut() {
    const list = Array.from(activeVoices);
    for (const v of list) {
      stopVoice(v, isMuted);
    }
    activeVoices.clear();
    if (!ctx || ctx.state === 'closed' || !mixBus) return;
    const now = ctx.currentTime;
    const end = isMuted ? now + 0.002 : now + 0.012;
    const oldNodes = [sfxBus, roomReturn].filter(Boolean);
    try {
      sfxBus = makeSfxBus(ctx);
    } catch (_) {}
    roomReturn = null;
    for (const node of oldNodes) {
      try {
        node.gain.cancelScheduledValues(now);
        node.gain.setValueAtTime(node.gain.value || 0, now);
        node.gain.linearRampToValueAtTime(0, end);
      } catch (_) {}
    }
    if (oldNodes.length) setTimeout(() => {
      for (const node of oldNodes) {
        try { node.disconnect(); } catch (_) {}
      }
    }, isMuted ? 8 : 24);
    if (bedDuckGain) {
      try {
        bedDuckGain.gain.cancelScheduledValues(now);
        bedDuckGain.gain.setValueAtTime(1, now);
      } catch (_) {}
    }
  }

  function stopAll() {
    cut();
    stopBed();
  }

  const MIX = [
    { cavern: 0.13, breath: 0.11, throat: 0.0, wind: 0.11, embers: 0.075, lava: 0.0, bpm: 0 },
    { cavern: 0.14, breath: 0.13, throat: 0.045, wind: 0.09, embers: 0.065, lava: 0.06, bpm: 54, hit: 0.11 },
    { cavern: 0.15, breath: 0.155, throat: 0.08, wind: 0.08, embers: 0.075, lava: 0.11, bpm: 66, hit: 0.135 },
    { cavern: 0.125, breath: 0.14, throat: 0.06, wind: 0.055, embers: 0.11, lava: 0.21, bpm: 40, hit: 0.15 }
  ];
  const REST_AFTER = 45000;

  function startBed() {
    if (bed || level < 0 || isMuted || !unlocked || !ctx || ctx.state === 'closed') return;
    if (globalThis.document && globalThis.document.hidden) return;
    const now = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, now);
    out.gain.linearRampToValueAtTime(1, now + 2.4);
    out.connect(bedDuckGain || mixBus);
    const nodes = [];
    const gains = {};
    const disposables = [out];

    const layer = (name, source, ...chain) => {
      const g = gains[name] = ctx.createGain();
      g.gain.setValueAtTime(MIX[level][name], now);
      const full = [source, ...chain, g, out];
      for (let i = 0; i < full.length - 1; i++) {
        const from = full[i];
        const to = full[i + 1];
        from.connect(to._in || to);
        if (i > 0 && to !== out) disposables.push(to);
      }
      disposables.push(g);
      source.start(now);
      nodes.push(source);
    };

    const hiss = (buffer, rate) => {
      const n = ctx.createBufferSource();
      n.buffer = buffer;
      n.loop = true;
      n.playbackRate.setValueAtTime(rate, now);
      return n;
    };

    const filter = (type, f, q) => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.setValueAtTime(f, now);
      b.Q.setValueAtTime(q, now);
      return b;
    };

    const drift = (param, rate, depth) => {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(rate, now);
      const amount = ctx.createGain();
      amount.gain.setValueAtTime(depth, now);
      lfo.connect(amount);
      amount.connect(param);
      lfo.start(now);
      nodes.push(lfo);
      disposables.push(amount);
    };

    const cavernFilter = filter('bandpass', 78, 1.9);
    const breathFilter = filter('bandpass', 210, 1.8);
    const breathPan = createPanner(-0.28);
    const throatFilter = filter('bandpass', 118, 2.7);
    const throatPan = createPanner(-0.22);
    const windFilter = filter('bandpass', 360, 1.4);
    const windPan = createPanner(0.24);
    const emberFilter = filter('bandpass', 2150, 0.85);
    const emberPan = createPanner(0.16);
    const lavaFilter = filter('lowpass', 130, 1.15);

    layer('cavern', hiss(brownBuf, 0.56), cavernFilter);
    layer('breath', hiss(breathBuf, 1.0), breathFilter, breathPan);
    layer('throat', hiss(breathBuf, 0.68), throatFilter, throatPan);
    layer('wind', hiss(pinkBuf, 0.78), windFilter, windPan);
    layer('embers', hiss(crackleBuf, 0.85), emberFilter, emberPan);
    layer('lava', hiss(brownBuf, 0.46), lavaFilter);

    drift(windFilter.frequency, 0.067, 155);
    drift(breathFilter.frequency, 0.112, 62);
    drift(gains.breath.gain, 0.155, 0.036);
    drift(lavaFilter.frequency, 0.29, 34);

    bed = {
      out,
      nodes,
      gains,
      disposables,
      beat: now + 1.2,
      drip: now + rand(4.5, 8.5),
      timer: setInterval(tendBed, 140),
      woke: performance.now()
    };
  }

  function bedPulse(t, f0, f1, peak, decay) {
    if (!bed || !ctx || ctx.state === 'closed') return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + decay * 0.65);
    const end = env(g.gain, t, 0.008, peak, decay, 0.0001);
    o.connect(g);
    g.connect(bed.out);
    o.start(t);
    o.stop(end);
    o.onended = () => {
      try { g.disconnect(); } catch (_) {}
    };
  }

  function bedDrip(t, f0, f1, peak, panVal) {
    if (!bed || !ctx || ctx.state === 'closed') return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const p = createPanner(panVal);
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + 0.026);
    const end = env(g.gain, t, 0.002, peak, 0.042, 0.0001);
    o.connect(g);
    g.connect(pannerIn(p));
    p.connect(bed.out);
    o.start(t);
    o.stop(end);
    o.onended = () => {
      try {
        g.disconnect();
        p.disconnect();
      } catch (_) {}
    };
  }

  function tendBed() {
    if (!bed) return;
    const now = ctx.currentTime;
    const mix = MIX[level];
    if (!live && performance.now() - bed.woke > REST_AFTER) {
      stopBed(3);
      return;
    }
    if (bed.beat < now) bed.beat = now + 0.05;
    if (live && mix.bpm && bed.beat < now + 0.3) {
      bedPulse(bed.beat, 76, 36, mix.hit, 0.28);
      bedPulse(bed.beat + 0.21, 66, 34, mix.hit * 0.55, 0.22);
      bed.beat += 120 / mix.bpm;
    }
    if (level < 3 && bed.drip < now) {
      const base = rand(460, 880);
      const panVal = rand(-0.55, 0.55);
      for (let i = 0; i < 3; i++) {
        bedDrip(now + 0.05 + i * 0.24, base * (1 - i * 0.05), base * (1.82 - i * 0.05), 0.015 / (1 + i * 1.4), panVal);
      }
      bed.drip = now + rand(6.5, 13.5);
    }
  }

  function stopBed(fade = 0.012) {
    if (!bed) return;
    const { out, nodes, disposables, timer } = bed;
    bed = null;
    clearInterval(timer);
    if (!ctx || ctx.state === 'closed') return;
    const now = ctx.currentTime;
    try {
      out.gain.cancelScheduledValues(now);
      out.gain.setValueAtTime(out.gain.value || 0, now);
      out.gain.linearRampToValueAtTime(0, now + fade);
      for (const node of nodes) node.stop(now + fade + 0.02);
    } catch (_) {}
    setTimeout(() => {
      for (const d of disposables) {
        try { d.disconnect(); } catch (_) {}
      }
    }, fade * 1000 + 60);
  }

  function scene(broken, playing) {
    level = clamp(Math.round(Number(broken) || 0), 0, 3);
    live = Boolean(playing);
    startBed();
    if (!bed) return;
    bed.woke = performance.now();
    for (const [name, g] of Object.entries(bed.gains)) {
      g.gain.setTargetAtTime(MIX[level][name], ctx.currentTime, 0.9);
    }
  }

  function toggle() {
    isMuted = !isMuted;
    writeMuted(isMuted);
    if (ctx && ctx.state !== 'closed' && masterGain) {
      try {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(isMuted ? 0 : MASTER_GAIN, now);
      } catch (_) {}
    }
    if (isMuted) stopAll();
    else startBed();
    return isMuted;
  }

  function createVoice(pan0 = 0) {
    if (!ctx || !sfxBus || ctx.state === 'closed') return null;
    if (activeVoices.size >= MAX_VOICES) {
      const oldest = activeVoices.values().next().value;
      if (oldest) stopVoice(oldest, true);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(1, ctx.currentTime);
    const panner = createPanner(pan0);
    g.connect(pannerIn(panner));
    panner.connect(sfxBus);
    const voice = {
      gain: g,
      panner,
      nodes: [],
      disposables: [],
      maxEnd: ctx.currentTime,
      tailNode: null,
      stopped: false
    };
    activeVoices.add(voice);
    return voice;
  }

  function sealVoice(voice) {
    if (!voice || !voice.tailNode) {
      activeVoices.delete(voice);
      if (voice) cleanupVoiceNodes(voice);
      return;
    }
    voice.tailNode.onended = () => {
      activeVoices.delete(voice);
      cleanupVoiceNodes(voice);
    };
  }

  function registerNode(voice, node, endTime) {
    voice.nodes.push(node);
    if (endTime >= voice.maxEnd) {
      voice.maxEnd = endTime;
      voice.tailNode = node;
    }
  }

  function env(param, t, attack, peak, decay, endVal) {
    const floor = 0.0001;
    const p = Math.max(floor, peak);
    const e = Math.max(floor, endVal || floor);
    const att = Math.max(0.002, attack);
    const dec = Math.max(0.008, decay);
    param.setValueAtTime(floor, t);
    param.linearRampToValueAtTime(p, t + att);
    param.exponentialRampToValueAtTime(e, t + att + dec);
    param.setValueAtTime(0, t + att + dec + 0.004);
    return t + att + dec + 0.008;
  }

  function addOsc(voice, dest, opts) {
    const t = opts.t;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type || 'sine';
    const f0 = jitter(opts.f0, opts.j || 0.012);
    osc.frequency.setValueAtTime(Math.max(20, f0), t);
    if (opts.f1) {
      const f1 = jitter(opts.f1, opts.j || 0.012);
      const dur = opts.sweepDur || opts.decay || 0.12;
      if (opts.expFreq === false) {
        osc.frequency.linearRampToValueAtTime(Math.max(20, f1), t + dur);
      } else {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      }
    }
    if (opts.detune) {
      osc.detune.setValueAtTime(opts.detune + rand(-4, 4), t);
    }
    const end = env(g.gain, t, opts.attack || 0.004, opts.peak || 0.15, opts.decay || 0.12, 0.0001);
    let head = osc;
    if (opts.filterFreq) {
      const flt = ctx.createBiquadFilter();
      flt.type = opts.filterType || 'lowpass';
      flt.frequency.setValueAtTime(clamp(opts.filterFreq, 40, 14000), t);
      if (opts.filterEnd) {
        flt.frequency.exponentialRampToValueAtTime(clamp(opts.filterEnd, 40, 14000), t + (opts.sweepDur || opts.decay || 0.2));
      }
      flt.Q.setValueAtTime(opts.q || 1.0, t);
      head.connect(flt);
      head = flt;
      voice.disposables.push(flt);
    }
    head.connect(g);
    let tail = g;
    if (opts.pan !== undefined) {
      const panner = createPanner(opts.pan);
      if (opts.panEnd !== undefined) {
        sweepPan(panner, opts.pan, opts.panEnd, t, t + (opts.panDur || opts.decay || 0.15));
      }
      tail.connect(pannerIn(panner));
      tail = panner;
      voice.disposables.push(panner);
    }
    tail.connect(dest);
    voice.disposables.push(g);
    osc.start(t);
    osc.stop(end);
    registerNode(voice, osc, end);
    return { osc, gain: g, end };
  }

  function addNoise(voice, dest, opts) {
    const buf = opts.buf || (opts.crackle ? crackleBuf : opts.brown ? brownBuf : opts.pink ? pinkBuf : whiteBuf);
    if (!buf) return null;
    const t = opts.t;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    if (opts.rate) {
      src.playbackRate.setValueAtTime(jitter(opts.rate, opts.j || 0.03), t);
    }
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    const fq0 = jitter(opts.fq0 || 1000, opts.j || 0.05);
    filter.frequency.setValueAtTime(clamp(fq0, 40, 14000), t);
    if (opts.fq1) {
      const sweep = opts.sweepDur || opts.decay || 0.15;
      filter.frequency.exponentialRampToValueAtTime(clamp(jitter(opts.fq1, opts.j || 0.05), 40, 14000), t + sweep);
      if (opts.fq2) {
        const t2 = Math.max(t + sweep + 0.01, t + (opts.decay || sweep * 2));
        filter.frequency.exponentialRampToValueAtTime(clamp(jitter(opts.fq2, opts.j || 0.05), 40, 14000), t2);
      }
    }
    filter.Q.setValueAtTime(opts.q || 1.2, t);
    const g = ctx.createGain();
    const end = env(g.gain, t, opts.attack || 0.004, opts.peak || 0.12, opts.decay || 0.1, 0.0001);
    src.connect(filter);
    filter.connect(g);
    let tail = g;
    if (opts.pan !== undefined) {
      const panner = createPanner(opts.pan);
      if (opts.panEnd !== undefined) {
        sweepPan(panner, opts.pan, opts.panEnd, t, t + (opts.panDur || opts.decay || 0.2));
      }
      g.connect(pannerIn(panner));
      tail = panner;
      voice.disposables.push(panner);
    }
    tail.connect(dest);
    voice.disposables.push(filter, g);
    const offset = Math.random() * Math.max(0.1, buf.duration - 0.15);
    src.start(t, offset);
    src.stop(end);
    registerNode(voice, src, end);
    return { src, filter, gain: g, end };
  }

  function addGrain(voice, dest, buf, opts) {
    if (!buf) return null;
    const t = opts.t;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(jitter(opts.rate || 1, opts.j || 0.03), t);
    const g = ctx.createGain();
    const dur = Math.min(buf.duration / Math.max(0.4, opts.rate || 1), (opts.attack || 0.002) + (opts.decay || buf.duration));
    const end = env(g.gain, t, opts.attack || 0.002, opts.peak || 0.18, Math.max(0.015, dur - (opts.attack || 0.002)), 0.0001);
    let head = src;
    if (opts.fq0) {
      const flt = ctx.createBiquadFilter();
      flt.type = opts.filterType || 'bandpass';
      flt.frequency.setValueAtTime(clamp(opts.fq0, 60, 12000), t);
      if (opts.fq1) {
        flt.frequency.exponentialRampToValueAtTime(clamp(opts.fq1, 60, 12000), t + Math.max(0.02, dur * 0.8));
      }
      flt.Q.setValueAtTime(opts.q || 1.2, t);
      head.connect(flt);
      head = flt;
      voice.disposables.push(flt);
    }
    head.connect(g);
    let tail = g;
    if (opts.pan !== undefined) {
      const panner = createPanner(opts.pan);
      if (opts.panEnd !== undefined) {
        sweepPan(panner, opts.pan, opts.panEnd, t, t + Math.max(0.02, opts.panDur || dur));
      }
      g.connect(pannerIn(panner));
      tail = panner;
      voice.disposables.push(panner);
    }
    tail.connect(dest);
    voice.disposables.push(g);
    src.start(t);
    src.stop(end);
    registerNode(voice, src, end);
    return { src, gain: g, end };
  }

  function addLfo(voice, param, rate, depth, t, end) {
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(rate, t);
    lfoGain.gain.setValueAtTime(depth, t);
    lfo.connect(lfoGain);
    lfoGain.connect(param);
    voice.disposables.push(lfoGain);
    lfo.start(t);
    lfo.stop(end);
    registerNode(voice, lfo, end);
  }

  function cueTap(v, t) {
    addGrain(v, v.gain, mechBuf, { t, rate: 1.08, peak: 0.14, decay: 0.042, fq0: 1550, filterType: 'lowpass', q: 0.8 });
    addOsc(v, v.gain, { t, type: 'sine', f0: 210, f1: 88, attack: 0.002, peak: 0.11, decay: 0.026 });
    addNoise(v, v.gain, { t, pink: true, filterType: 'bandpass', fq0: 1680, fq1: 920, q: 2.0, attack: 0.002, peak: 0.065, decay: 0.018 });
  }

  function cueLaunch(v, t) {
    sweepPan(v.panner, -0.58, 0.52, t, t + 0.24);
    addGrain(v, v.gain, mechBuf, { t, rate: 0.84, peak: 0.16, decay: 0.065 });
    addOsc(v, v.gain, { t, type: 'sine', f0: 132, f1: 52, attack: 0.003, peak: 0.16, decay: 0.075 });
    addNoise(v, v.gain, { t: t + 0.01, pink: true, filterType: 'bandpass', fq0: 310, fq1: 1120, q: 1.6, attack: 0.024, peak: 0.11, decay: 0.21, sweepDur: 0.17 });
    for (let i = 0; i < 4; i++) {
      addGrain(v, v.gain, mechBuf, { t: t + 0.028 + i * 0.032, rate: 0.96 + i * 0.12, peak: 0.065 - i * 0.01, decay: 0.024, fq0: 1900, filterType: 'lowpass', q: 0.7 });
    }
  }

  function cueStop(v, t, value) {
    const col = clamp(Math.floor(Number(value) || 0), 0, 4);
    const p = 0.84 + col * 0.095 + rand(-0.015, 0.015);
    const targetPan = clamp(-0.68 + col * 0.34 + rand(-0.03, 0.03), -0.85, 0.85);
    sweepPan(v.panner, targetPan - 0.08, targetPan, t, t + 0.042);
    addNoise(v, v.gain, { t, brown: true, filterType: 'lowpass', fq0: 440 * p, q: 1.0, attack: 0.002, peak: 0.16, decay: 0.078 });
    addOsc(v, v.gain, { t, type: 'sine', f0: 118 * p, f1: 44 * p, attack: 0.002, peak: 0.23, decay: 0.086 });
    addGrain(v, v.gain, mechBuf, { t, rate: p * 1.04, peak: 0.19, decay: 0.068, fq0: 2100 * p, filterType: 'lowpass', q: 0.9 });
    addNoise(v, v.gain, { t: t + 0.004, pink: true, filterType: 'bandpass', fq0: 1320 * p, fq1: 680 * p, q: 1.8, attack: 0.002, peak: 0.085, decay: 0.032 });
  }

  function cueStrike(v, t, value) {
    const tier = clamp(Math.round(Number(value) || 1), 1, 3);
    const hitT = t + 0.028;
    duckBed(0.42, 0.42 + tier * 0.1, 0.22);
    addNoise(v, v.gain, { t, pink: true, filterType: 'bandpass', fq0: 2700 - tier * 240, fq1: 880 - tier * 110, q: 2.1, attack: 0.003, peak: 0.15 + tier * 0.02, decay: 0.055 + tier * 0.01, pan: 0.52, panEnd: -0.44, panDur: 0.032 });
    addOsc(v, v.gain, { t: hitT, type: 'sine', f0: 164 - tier * 15, f1: 38 - tier * 3, attack: 0.002, peak: 0.25 + tier * 0.03, decay: 0.16 + tier * 0.06, pan: -0.42, panEnd: -0.05, panDur: 0.26 });
    addNoise(v, v.gain, { t: hitT, brown: true, filterType: 'lowpass', fq0: 620 - tier * 60, fq1: 180, q: 1.1, attack: 0.003, peak: 0.2 + tier * 0.03, decay: 0.18 + tier * 0.05, pan: -0.4 });
    addGrain(v, v.gain, crystalBuf, { t: hitT, rate: 1.12 - tier * 0.12, peak: 0.23 + tier * 0.03, decay: 0.24 + tier * 0.04, fq0: 2800 - tier * 220, filterType: 'lowpass', q: 0.8, pan: -0.42, panEnd: 0.1, panDur: 0.24 });
    addNoise(v, v.gain, { t: hitT + 0.012, crackle: true, filterType: 'bandpass', fq0: 1950 - tier * 180, fq1: 780, q: 1.1, attack: 0.006, peak: 0.15 + tier * 0.025, decay: 0.22 + tier * 0.09, pan: -0.35, panEnd: 0.28, panDur: 0.26 });
    const shards = tier * 2;
    for (let i = 0; i < shards; i++) {
      addGrain(v, v.gain, crystalBuf, { t: hitT + 0.045 + i * rand(0.035, 0.065), rate: rand(1.15, 1.75), peak: 0.075 + tier * 0.012, decay: 0.11, fq0: 3100, filterType: 'lowpass', q: 0.8, pan: rand(-0.55, 0.45) });
    }
    if (tier >= 2) {
      addNoise(v, v.gain, { t: hitT + 0.02, buf: breathBuf, filterType: 'bandpass', fq0: 240, fq1: 110, q: 1.5, attack: 0.02, peak: 0.14 + tier * 0.03, decay: 0.34 + tier * 0.08, pan: -0.32 });
    }
    if (tier === 3) {
      addOsc(v, v.gain, { t: hitT + 0.03, type: 'sawtooth', f0: 94, f1: 42, attack: 0.03, peak: 0.11, decay: 0.52, filterFreq: 340, filterEnd: 125, q: 1.6, pan: -0.32 });
      addOsc(v, v.gain, { t: hitT + 0.035, type: 'triangle', f0: 138, f1: 62, attack: 0.035, peak: 0.1, decay: 0.48, filterFreq: 420, filterEnd: 150, q: 1.3, pan: -0.28 });
    }
  }

  function cuePuff(v, t) {
    sweepPan(v.panner, -.48, -.27, t, t + .45);
    addNoise(v, v.gain, { t, buf: breathBuf, filterType: 'bandpass', fq0: 390, fq1: 160, q: 1.6, attack: .09, peak: .084, decay: .47 });
    addNoise(v, v.gain, { t: t + .08, crackle: true, filterType: 'lowpass', fq0: 2550, fq1: 870, q: .9, attack: .01, peak: .054, decay: .34 });
  }

  function cueFire(v, t, value) {
    const crowns = clamp(Math.floor(Number(value) || 0), 0, 12);
    const exhaleT = t + 0.045;
    duckBed(0.38, 0.65, 0.24);
    sweepPan(v.panner, -0.44, 0.36, t, exhaleT + 0.42);
    addNoise(v, v.gain, { t, buf: breathBuf, filterType: 'bandpass', fq0: 340, fq1: 780, q: 1.7, attack: 0.03, peak: 0.13, decay: 0.11, sweepDur: 0.09 });
    addOsc(v, v.gain, { t: exhaleT, type: 'sine', f0: 96, f1: 38, attack: 0.008, peak: 0.22, decay: 0.34 });
    addOsc(v, v.gain, { t: exhaleT + 0.01, type: 'sawtooth', f0: 84, f1: 41, attack: 0.025, peak: 0.12, decay: 0.44, filterFreq: 420, filterEnd: 165, q: 1.8 });
    addOsc(v, v.gain, { t: exhaleT + 0.015, type: 'triangle', f0: 126, f1: 60, detune: 12, attack: 0.03, peak: 0.1, decay: 0.42, filterFreq: 520, filterEnd: 190, q: 1.4 });
    const roarGrowl = addNoise(v, v.gain, { t: exhaleT + 0.012, buf: breathBuf, filterType: 'bandpass', fq0: 260, fq1: 150, q: 2.0, attack: 0.035, peak: 0.19, decay: 0.56 });
    if (roarGrowl) {
      addLfo(v, roarGrowl.filter.frequency, rand(15, 19), 52, exhaleT + 0.012, roarGrowl.end);
    }
    const jet1 = addNoise(v, v.gain, { t: exhaleT + 0.02, pink: true, filterType: 'bandpass', fq0: 380, fq1: 920, fq2: 310, q: 1.65, attack: 0.05, peak: 0.21, decay: 0.68, sweepDur: 0.24 });
    if (jet1) {
      addLfo(v, jet1.filter.frequency, rand(11, 14), 155, exhaleT + 0.02, jet1.end);
    }
    const jet2 = addNoise(v, v.gain, { t: exhaleT + 0.03, white: true, filterType: 'bandpass', fq0: 1120, fq1: 2100, fq2: 760, q: 2.1, attack: 0.06, peak: 0.13, decay: 0.64, sweepDur: 0.22 });
    if (jet2) {
      addLfo(v, jet2.filter.frequency, rand(7.5, 10.5), 260, exhaleT + 0.03, jet2.end);
    }
    addNoise(v, v.gain, { t: exhaleT + 0.025, brown: true, filterType: 'lowpass', fq0: 260, fq1: 115, q: 0.9, attack: 0.04, peak: 0.21, decay: 0.66 });
    addNoise(v, v.gain, { t: exhaleT + 0.04, crackle: true, filterType: 'bandpass', fq0: 2350, fq1: 1350, q: 0.9, attack: 0.03, peak: 0.16, decay: 0.64 });
    const flares = Math.min(4, crowns);
    for (let i = 0; i < flares; i++) {
      const ft = exhaleT + 0.22 + i * 0.07;
      addNoise(v, v.gain, { t: ft, pink: true, filterType: 'bandpass', fq0: 950 + i * 160, fq1: 540, q: 1.8, attack: 0.015, peak: 0.06, decay: 0.16 });
    }
  }

  function cueChest(v, t) {
    duckBed(0.58, 0.35, 0.16);
    addGrain(v, v.gain, mechBuf, { t, rate: 1.24, peak: 0.16, decay: 0.04, pan: -0.15 });
    const lidT = t + 0.075;
    addOsc(v, v.gain, { t: lidT, type: 'sine', f0: 108, f1: 44, attack: 0.004, peak: 0.22, decay: 0.14 });
    addNoise(v, v.gain, { t: lidT, brown: true, filterType: 'lowpass', fq0: 460, fq1: 190, q: 1.1, attack: 0.005, peak: 0.15, decay: 0.13 });
    for (let i = 0; i < 5; i++) {
      const ct = t + 0.14 + i * rand(0.026, 0.044);
      addGrain(v, v.gain, coinBuf, { t: ct, rate: rand(0.88, 1.22), peak: 0.11 - i * 0.01, decay: 0.14, pan: rand(-0.45, 0.45) });
    }
  }

  function cueIgnite(v, t) {
    duckBed(0.58, 0.35, 0.18);
    sweepPan(v.panner, -0.34, 0.36, t, t + 0.32);
    addGrain(v, v.gain, mechBuf, { t, rate: 1.48, peak: 0.14, decay: 0.032 });
    const whoosh = addNoise(v, v.gain, { t: t + 0.01, pink: true, filterType: 'bandpass', fq0: 380, fq1: 1480, fq2: 520, q: 1.5, attack: 0.02, peak: 0.19, decay: 0.36, sweepDur: 0.14 });
    if (whoosh) {
      addLfo(v, whoosh.filter.frequency, 11, 140, t + 0.02, whoosh.end);
    }
    addNoise(v, v.gain, { t: t + 0.025, crackle: true, filterType: 'bandpass', fq0: 2300, fq1: 1450, q: 1.0, attack: 0.02, peak: 0.15, decay: 0.44 });
    addNoise(v, v.gain, { t: t + 0.03, brown: true, filterType: 'lowpass', fq0: 360, fq1: 150, q: 0.9, attack: 0.025, peak: 0.13, decay: 0.4 });
  }

  function cueOrb(v, t) {
    duckBed(0.62, 0.36, 0.18);
    sweepPan(v.panner, -0.46, 0.46, t, t + 0.42);
    addGrain(v, v.gain, crystalBuf, { t, rate: 1.24, peak: 0.12, decay: 0.22, fq0: 2600, filterType: 'lowpass', q: 0.8 });
    addNoise(v, v.gain, { t: t + 0.015, pink: true, filterType: 'bandpass', fq0: 520, fq1: 860, q: 5.5, attack: 0.035, peak: 0.12, decay: 0.42, sweepDur: 0.34 });
    addNoise(v, v.gain, { t: t + 0.025, pink: true, filterType: 'bandpass', fq0: 1040, fq1: 680, q: 4.5, attack: 0.04, peak: 0.08, decay: 0.4, sweepDur: 0.32 });
    addOsc(v, v.gain, { t: t + 0.02, type: 'sine', f0: 165, f1: 132, attack: 0.035, peak: 0.11, decay: 0.38 });
  }

  function cueVault(v, t) {
    duckBed(0.36, 0.85, 0.26);
    addNoise(v, v.gain, { t, brown: true, filterType: 'lowpass', fq0: 160, fq1: 480, fq2: 95, q: 1.35, attack: 0.06, peak: 0.24, decay: 0.62, sweepDur: 0.16, pan: -0.78, panEnd: 0.72, panDur: 0.56 });
    addNoise(v, v.gain, { t: t + 0.02, pink: true, filterType: 'bandpass', fq0: 290, fq1: 860, fq2: 240, q: 1.55, attack: 0.07, peak: 0.19, decay: 0.54, sweepDur: 0.15, pan: -0.76, panEnd: 0.72, panDur: 0.54 });
    addOsc(v, v.gain, { t: t + 0.09, type: 'sine', f0: 74, f1: 30, attack: 0.015, peak: 0.26, decay: 0.36, pan: -0.35, panEnd: 0.25, panDur: 0.32 });

    const breachT = t + 0.24;
    addGrain(v, v.gain, mechBuf, { t: breachT, rate: 0.52, peak: 0.21, decay: 0.16, fq0: 950, filterType: 'lowpass', q: 0.9 });
    addOsc(v, v.gain, { t: breachT + 0.015, type: 'sine', f0: 66, f1: 34, attack: 0.012, peak: 0.28, decay: 0.68 });
    addOsc(v, v.gain, { t: breachT + 0.02, type: 'triangle', f0: 96, f1: 52, attack: 0.04, peak: 0.11, decay: 0.62, filterFreq: 210, filterEnd: 95, q: 1.2 });
    addNoise(v, v.gain, { t: breachT + 0.02, pink: true, filterType: 'bandpass', fq0: 210, fq1: 480, fq2: 145, q: 2.2, attack: 0.06, peak: 0.18, decay: 0.72, sweepDur: 0.32 });
    addNoise(v, v.gain, { t: breachT + 0.06, crackle: true, filterType: 'bandpass', fq0: 1750, fq1: 820, q: 1.1, attack: 0.03, peak: 0.12, decay: 0.68 });
  }

  function cueHoard(v, t, value) {
    const big = Number(value) >= 4000 ? 1.12 : 1;
    duckBed(0.46, 0.78, 0.22);
    addOsc(v, v.gain, { t: t + 0.24, type: 'sine', f0: 96, f1: 40, attack: 0.006, peak: 0.24 * big, decay: 0.18 });
    addNoise(v, v.gain, { t: t + 0.24, brown: true, filterType: 'lowpass', fq0: 290, q: 1.0, attack: 0.006, peak: 0.16, decay: 0.18 });
    addGrain(v, v.gain, mechBuf, { t: t + 0.42, rate: 1.15, peak: 0.17, decay: 0.05 });
    addNoise(v, v.gain, { t: t + 0.58, pink: true, filterType: 'bandpass', fq0: 250, fq1: 680, fq2: 290, q: 1.6, attack: 0.04, peak: 0.15 * big, decay: 0.36, sweepDur: 0.18 });
    addOsc(v, v.gain, { t: t + 0.58, type: 'sine', f0: 70, f1: 46, attack: 0.012, peak: 0.2 * big, decay: 0.34 });
    const count = Number(value) >= 4000 ? 9 : 7;
    for (let i = 0; i < count; i++) {
      const ct = t + 0.7 + i * rand(0.032, 0.048);
      addGrain(v, v.gain, coinBuf, { t: ct, rate: rand(0.84, 1.32), peak: (0.12 - i * 0.006) * big, decay: 0.15, pan: rand(-0.65, 0.65) });
    }
  }

  function cueGift(v, t, value) {
    const marks = Number(value) || 600;
    const boost = marks >= 12000 ? 1.15 : marks >= 1500 ? 1.06 : 1;
    duckBed(0.55, 0.45, 0.18);
    addOsc(v, v.gain, { t, type: 'sine', f0: 142, f1: 64, attack: 0.004, peak: 0.19 * boost, decay: 0.18 });
    addNoise(v, v.gain, { t, pink: true, filterType: 'bandpass', fq0: 1150, fq1: 580, q: 1.5, attack: 0.006, peak: 0.11, decay: 0.16 });
    const count = marks >= 1500 ? 6 : 4;
    for (let i = 0; i < count; i++) {
      const ct = t + 0.024 + i * rand(0.03, 0.045);
      addGrain(v, v.gain, coinBuf, { t: ct, rate: rand(0.9, 1.3), peak: 0.115 * boost, decay: 0.15, pan: rand(-0.55, 0.55) });
    }
  }

  function cueLine(v, t, value) {
    const sym = typeof value === 'string' ? value.trim().toUpperCase() : '';
    sweepPan(v.panner, -0.52, 0.52, t, t + 0.22);
    if (sym === 'S') {
      addGrain(v, v.gain, crystalBuf, { t, rate: 1.42, peak: 0.14, decay: 0.16, fq0: 2800, filterType: 'lowpass', q: 0.8 });
      addNoise(v, v.gain, { t, pink: true, filterType: 'bandpass', fq0: 2550, fq1: 1250, q: 3.0, attack: 0.002, peak: 0.11, decay: 0.09 });
    } else if (sym === 'C') {
      addOsc(v, v.gain, { t, type: 'sine', f0: 175, f1: 86, attack: 0.003, peak: 0.15, decay: 0.13 });
      addGrain(v, v.gain, coinBuf, { t, rate: 0.82, peak: 0.13, decay: 0.15 });
      addGrain(v, v.gain, coinBuf, { t: t + 0.045, rate: 1.06, peak: 0.11, decay: 0.14 });
    } else if (sym === 'E') {
      addGrain(v, v.gain, crystalBuf, { t, rate: 1.36, peak: 0.13, decay: 0.17, fq0: 3200, filterType: 'lowpass', q: 0.8 });
      addGrain(v, v.gain, crystalBuf, { t: t + 0.036, rate: 1.66, peak: 0.1, decay: 0.14, fq0: 3400, filterType: 'lowpass', q: 0.8 });
    } else if (sym === 'T') {
      addNoise(v, v.gain, { t, pink: true, filterType: 'bandpass', fq0: 520, fq1: 1180, q: 1.5, attack: 0.012, peak: 0.13, decay: 0.22 });
      addNoise(v, v.gain, { t: t + 0.015, crackle: true, filterType: 'bandpass', fq0: 2200, q: 1.0, attack: 0.01, peak: 0.11, decay: 0.24 });
    } else if (sym === 'K') {
      addGrain(v, v.gain, mechBuf, { t, rate: 1.18, peak: 0.14, decay: 0.05 });
      addGrain(v, v.gain, mechBuf, { t: t + 0.04, rate: 1.44, peak: 0.13, decay: 0.05 });
      addGrain(v, v.gain, coinBuf, { t: t + 0.048, rate: 0.94, peak: 0.08, decay: 0.12 });
    } else if (sym === 'O') {
      addGrain(v, v.gain, crystalBuf, { t, rate: 0.92, peak: 0.11, decay: 0.2 });
      addNoise(v, v.gain, { t: t + 0.01, pink: true, filterType: 'bandpass', fq0: 540, fq1: 820, q: 4.8, attack: 0.025, peak: 0.1, decay: 0.28 });
    } else {
      addGrain(v, v.gain, mechBuf, { t, rate: 1.05, peak: 0.13, decay: 0.06 });
      addGrain(v, v.gain, coinBuf, { t: t + 0.015, rate: 1.02, peak: 0.09, decay: 0.12 });
    }
  }

  function cueTick(v, t, value) {
    const progress = clamp(Number(value) || 0, 0, 1);
    const rate = 0.95 + progress * 0.52;
    addGrain(v, v.gain, mechBuf, { t, rate: rate * 1.15, peak: 0.085, decay: 0.024, fq0: 2400, filterType: 'lowpass', q: 0.8 });
    addGrain(v, v.gain, coinBuf, { t, rate, peak: 0.045, decay: 0.032, fq0: 2600, filterType: 'lowpass', q: 0.8 });
  }

  function cueFinish(v, t, value) {
    const tier = typeof value === 'string' ? value : '';
    const grand = tier === 'peak' || tier === 'dragon' || tier === 'mythic';
    const peakTier = tier === 'peak';
    duckBed(0.35, 0.85, 0.25);
    addOsc(v, v.gain, { t, type: 'sine', f0: grand ? 114 : 104, f1: 36, attack: 0.004, peak: grand ? 0.28 : 0.25, decay: grand ? 0.48 : 0.4 });
    addNoise(v, v.gain, { t, brown: true, filterType: 'lowpass', fq0: 360, fq1: 110, q: 1.0, attack: 0.004, peak: 0.22, decay: 0.34 });
    addGrain(v, v.gain, mechBuf, { t, rate: 0.55, peak: 0.18, decay: 0.14 });
    if (peakTier) {
      addOsc(v, v.gain, { t: t + 0.16, type: 'sine', f0: 98, f1: 32, attack: 0.004, peak: 0.26, decay: 0.52 });
      addNoise(v, v.gain, { t: t + 0.16, buf: breathBuf, filterType: 'bandpass', fq0: 280, fq1: 140, q: 1.6, attack: 0.04, peak: 0.18, decay: 0.64, pan: -0.35, panEnd: 0.2, panDur: 0.5 });
    } else if (grand) {
      addNoise(v, v.gain, { t: t + 0.05, buf: breathBuf, filterType: 'bandpass', fq0: 250, fq1: 130, q: 1.5, attack: 0.04, peak: 0.15, decay: 0.55, pan: -0.25 });
    }
    const coinCount = peakTier ? 12 : grand ? 9 : 6;
    for (let i = 0; i < coinCount; i++) {
      const ct = t + 0.07 + i * rand(0.036, 0.054);
      addGrain(v, v.gain, coinBuf, { t: ct, rate: rand(0.8, 1.34), peak: 0.11 - i * 0.004, decay: 0.16, pan: rand(-0.72, 0.72) });
    }
    addNoise(v, v.gain, { t: t + 0.04, crackle: true, filterType: 'bandpass', fq0: 2250, fq1: 1200, q: 1.0, attack: 0.03, peak: 0.11, decay: 0.68 });
  }

  function cueHold(v, t) {
    duckBed(0.45, 0.58, 0.22);
    sweepPan(v.panner, -0.45, 0.42, t, t + 0.48);
    addOsc(v, v.gain, { t, type: 'sine', f0: 94, f1: 35, attack: 0.004, peak: 0.25, decay: 0.3 });
    addNoise(v, v.gain, { t, brown: true, filterType: 'lowpass', fq0: 460, fq1: 145, q: 1.1, attack: 0.004, peak: 0.18, decay: 0.28 });
    addOsc(v, v.gain, { t: t + 0.035, type: 'sawtooth', f0: 76, f1: 44, attack: 0.03, peak: 0.1, decay: 0.44, filterFreq: 310, filterEnd: 125, q: 1.7 });
    const snarl = addNoise(v, v.gain, { t: t + 0.04, buf: breathBuf, filterType: 'bandpass', fq0: 250, fq1: 135, q: 1.8, attack: 0.03, peak: 0.16, decay: 0.46 });
    if (snarl) {
      addLfo(v, snarl.filter.frequency, 16, 65, t + 0.04, snarl.end);
    }
    addNoise(v, v.gain, { t: t + 0.02, pink: true, filterType: 'bandpass', fq0: 320, fq1: 920, fq2: 280, q: 1.5, attack: 0.04, peak: 0.13, decay: 0.4, sweepDur: 0.18 });
    addGrain(v, v.gain, mechBuf, { t: t + 0.21, rate: 0.92, peak: 0.14, decay: 0.05 });
  }

  function cueNeutral(v, t) {
    addNoise(v, v.gain, { t, brown: true, filterType: 'lowpass', fq0: 320, q: 0.9, attack: 0.004, peak: 0.08, decay: 0.065 });
    addOsc(v, v.gain, { t, type: 'sine', f0: 96, f1: 52, attack: 0.003, peak: 0.09, decay: 0.07 });
    addNoise(v, v.gain, { t: t + 0.008, pink: true, filterType: 'bandpass', fq0: 460, fq1: 240, q: 1.4, attack: 0.006, peak: 0.045, decay: 0.075 });
  }

  const cues = {
    tap: cueTap,
    launch: cueLaunch,
    stop: cueStop,
    strike: cueStrike,
    fire: cueFire,
    puff: cuePuff,
    chest: cueChest,
    ignite: cueIgnite,
    orb: cueOrb,
    vault: cueVault,
    hoard: cueHoard,
    gift: cueGift,
    line: cueLine,
    tick: cueTick,
    finish: cueFinish,
    hold: cueHold,
    neutral: cueNeutral
  };

  function play(name, value = 0) {
    if (isMuted || !unlocked || !ctx || ctx.state === 'closed') return;
    if (globalThis.document && globalThis.document.hidden) return;
    const fn = typeof name === 'string' ? cues[name] : null;
    if (!fn) return;
    if (name === 'tick') {
      const nowMs = performance.now();
      if (nowMs - lastTickAt < 55) return;
      lastTickAt = nowMs;
    }
    try {
      startRoom();
      const voice = createVoice();
      if (!voice) return;
      const t = ctx.currentTime + 0.003;
      fn(voice, t, value);
      sealVoice(voice);
    } catch (_) {}
  }

  if (globalThis.document && typeof globalThis.document.addEventListener === 'function') {
    globalThis.document.addEventListener('visibilitychange', () => {
      if (globalThis.document.hidden) stopAll();
      else startBed();
    });
  }
  if (typeof globalThis.addEventListener === 'function') {
    globalThis.addEventListener('pagehide', stopAll);
  }

  return {
    unlock,
    toggle,
    muted,
    play,
    scene,
    cut,
    stopAll,
    metrics: () => ({ voices: activeVoices.size, bed: bed ? bed.nodes.length : 0, level })
  };
})();