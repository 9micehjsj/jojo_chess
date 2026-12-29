/* Reliable Web Audio SFX Engine (No TTS / No random sound dropouts) */
window.SFXEngine = class SFXEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bus = null;
    this.reverb = null;
    this.on = true;
    this.vol = 0.9;
    this.customRR = null;
    this.bufPink = null;
    this.bufWhite = null;
    this.activeVoices = 0;
    this.maxVoices = 24;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();

    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 16;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.005;
    comp.release.value = 0.14;

    this.master = this.ctx.createGain();
    this.master.gain.value = this.vol * 0.85;
    comp.connect(this.master).connect(this.ctx.destination);
    this.bus = comp;

    // Short dark room impulse response (0.55s)
    const rLen = Math.floor(this.ctx.sampleRate * 0.55);
    const ir = this.ctx.createBuffer(2, rLen, this.ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < rLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rLen, 2.8) * 0.45;
    }
    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = ir;
    const rLp = this.ctx.createBiquadFilter();
    rLp.type = 'lowpass';
    rLp.frequency.value = 2400;
    const rWet = this.ctx.createGain();
    rWet.gain.value = 0.28;
    this.reverb.connect(rLp).connect(rWet).connect(this.bus);

    // Pre-allocate noise buffers ONCE so rapid bursts never drop audio / stall GC!
    const nLen = this.ctx.sampleRate * 2;
    this.bufWhite = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
    const wd = this.bufWhite.getChannelData(0);
    for (let i = 0; i < nLen; i++) wd[i] = Math.random() * 2 - 1;

    this.bufPink = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
    const pd = this.bufPink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < nLen; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      pd[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }
  }

  unlock() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      return this.ctx.resume().catch(() => {});
    }
    return Promise.resolve();
  }

  _ready(cb) {
    if (!this.on) return;
    this.init();
    if (!this.ctx) return;
    const fire = () => {
      if (!this.on || this.activeVoices >= this.maxVoices) return;
      cb(this.ctx.currentTime + 0.008); // 8ms lookahead guarantees zero clipped frame-0 attacks
    };
    if (this.ctx.state === 'running') fire();
    else this.ctx.resume().then(fire).catch(() => {});
  }

  _track(node, stopTime) {
    this.activeVoices++;
    node.onended = () => { this.activeVoices = Math.max(0, this.activeVoices - 1); };
    node.stop(stopTime);
  }

  _out(node, wet = 0.18, pan = 0) {
    let dest = node;
    if (pan !== 0 && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(p);
      dest = p;
    }
    dest.connect(this.bus);
    if (wet > 0 && this.reverb) {
      const s = this.ctx.createGain();
      s.gain.value = wet;
      dest.connect(s).connect(this.reverb);
    }
  }

  _noiseSrc(pink = true, offset = 0) {
    const s = this.ctx.createBufferSource();
    s.buffer = pink ? this.bufPink : this.bufWhite;
    s.loop = true;
    return { s, offset: Math.random() * 1.2 + offset };
  }

  setVol(v) {
    this.vol = v;
    if (this.master) this.master.gain.value = v * 0.85;
  }

  setCustomRR(blob, name) {
    this.clearCustomRR();
    const url = URL.createObjectURL(blob);
    const el = new Audio(url);
    el.preload = 'auto';
    this.customRR = { url, name, el };
  }
  clearCustomRR() {
    if (this.customRR) { this.customRR.el.pause(); URL.revokeObjectURL(this.customRR.url); }
    this.customRR = null;
  }
  playCustomRR() {
    if (!this.on || !this.customRR) return false;
    try { this.customRR.el.volume = this.vol; this.customRR.el.currentTime = 0; this.customRR.el.play().catch(() => {}); return true; }
    catch { return false; }
  }
  stopCustomRR() {
    if (this.customRR) { this.customRR.el.pause(); this.customRR.el.currentTime = 0; }
  }

  // --- CHESS FOLEY ---
  move(cap = false) {
    this._ready(t => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(cap ? 190 : 148, t);
      o.frequency.exponentialRampToValueAtTime(60, t + 0.075);
      g.gain.setValueAtTime(cap ? 0.5 : 0.34, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
      o.connect(g); this._out(g, 0.08); o.start(t); this._track(o, t + 0.09);

      const { s, offset } = this._noiseSrc(true);
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = cap ? 1300 : 850; bp.Q.value = 1.6;
      const ng = this.ctx.createGain(); ng.gain.setValueAtTime(cap ? 0.45 : 0.28, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      s.connect(bp).connect(ng); this._out(ng, 0.06); s.start(t, offset); this._track(s, t + 0.055);
    });
  }

  check() {
    this._ready(t => {
      [523.25, 659.25].forEach((f, i) => {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.14, t + i * 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        o.connect(g); this._out(g, 0.32); o.start(t + i * 0.03); this._track(o, t + 0.35);
      });
    });
  }

  clockTick(high = true) {
    this._ready(t => {
      const { s, offset } = this._noiseSrc(true);
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = high ? 3500 : 2650; bp.Q.value = 4.2;
      const ng = this.ctx.createGain(); ng.gain.setValueAtTime(0.42, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
      s.connect(bp).connect(ng); this._out(ng, 0.22); s.start(t, offset); this._track(s, t + 0.03);

      const p = this.ctx.createOscillator(), pg = this.ctx.createGain();
      p.type = 'sine'; p.frequency.setValueAtTime(high ? 1220 : 920, t); p.frequency.exponentialRampToValueAtTime(210, t + 0.024);
      pg.gain.setValueAtTime(0.12, t); pg.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
      p.connect(pg); this._out(pg, 0.14); p.start(t); this._track(p, t + 0.035);
    });
  }

  // --- DIO SFX ---
  zaWarudoLong() {
    this._ready(t => {
      const { s, offset } = this._noiseSrc(true);
      const wf = this.ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.Q.value = 1.1;
      wf.frequency.setValueAtTime(200, t); wf.frequency.exponentialRampToValueAtTime(1750, t + 0.78);
      const wg = this.ctx.createGain(); wg.gain.setValueAtTime(0.02, t); wg.gain.linearRampToValueAtTime(0.5, t + 0.68); wg.gain.exponentialRampToValueAtTime(0.001, t + 0.92);
      s.connect(wf).connect(wg); this._out(wg, 0.35); s.start(t, offset); this._track(s, t + 0.94);

      const r0 = t + 0.76;
      const sub = this.ctx.createOscillator(), sg = this.ctx.createGain();
      sub.type = 'sine'; sub.frequency.setValueAtTime(145, r0); sub.frequency.exponentialRampToValueAtTime(25, r0 + 2.05);
      sg.gain.setValueAtTime(0.001, r0); sg.gain.linearRampToValueAtTime(0.88, r0 + 0.05); sg.gain.exponentialRampToValueAtTime(0.001, r0 + 2.2);
      sub.connect(sg); this._out(sg, 0.2); sub.start(r0); this._track(sub, r0 + 2.25);

      [110, 165, 220].forEach((f, i) => {
        const o = this.ctx.createOscillator(), lp = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f, r0); o.frequency.exponentialRampToValueAtTime(f * 0.3, r0 + 1.9);
        lp.type = 'lowpass'; lp.Q.value = 1.6; lp.frequency.setValueAtTime(980, r0); lp.frequency.exponentialRampToValueAtTime(105, r0 + 1.9);
        g.gain.setValueAtTime(0.001, r0); g.gain.linearRampToValueAtTime(0.18 / (i + 1), r0 + 0.12); g.gain.exponentialRampToValueAtTime(0.001, r0 + 2.0);
        o.connect(lp).connect(g); this._out(g, 0.52); o.start(r0); this._track(o, r0 + 2.05);
      });
    });
  }

  rocketTrail() {
    this._ready(t => {
      const { s, offset } = this._noiseSrc(true);
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(420, t); lp.frequency.exponentialRampToValueAtTime(1900, t + 0.55);
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.04, t); g.gain.linearRampToValueAtTime(0.58, t + 0.25); g.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
      s.connect(lp).connect(g); this._out(g, 0.35); s.start(t, offset); this._track(s, t + 0.7);
    });
  }

  timeResume() {
    this._ready(t => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(85, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.35);
      g.gain.setValueAtTime(0.38, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
      o.connect(g); this._out(g, 0.42); o.start(t); this._track(o, t + 0.48);
    });
    setTimeout(() => this.clockTick(true), 60);
  }

  knifeThrow(p = 1, pan = 0) {
    this._ready(t => {
      const { s, offset } = this._noiseSrc(false);
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3000 * p, t); bp.frequency.exponentialRampToValueAtTime(1000 * p, t + 0.13); bp.Q.value = 1.9;
      const ng = this.ctx.createGain(); ng.gain.setValueAtTime(0.36, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      s.connect(bp).connect(ng); this._out(ng, 0.2, pan); s.start(t, offset); this._track(s, t + 0.15);

      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(2400 * p, t); o.frequency.exponentialRampToValueAtTime(1750 * p, t + 0.11);
      g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.connect(g); this._out(g, 0.25, pan); o.start(t); this._track(o, t + 0.13);
    });
  }

  knifeFreeze() {
    this._ready(t => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(1975, t);
      g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      o.connect(g); this._out(g, 0.35); o.start(t); this._track(o, t + 0.22);
    });
  }

  knifeStab() {
    this._ready(t => {
      const sub = this.ctx.createOscillator(), sg = this.ctx.createGain();
      sub.type = 'sine'; sub.frequency.setValueAtTime(185, t); sub.frequency.exponentialRampToValueAtTime(30, t + 0.36);
      sg.gain.setValueAtTime(0.76, t); sg.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      sub.connect(sg); this._out(sg, 0.22); sub.start(t); this._track(sub, t + 0.42);

      const { s, offset } = this._noiseSrc(true);
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      const ng = this.ctx.createGain(); ng.gain.setValueAtTime(0.55, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      s.connect(lp).connect(ng); this._out(ng, 0.3); s.start(t, offset); this._track(s, t + 0.26);
    });
  }

  knifeMiss() {
    this._ready(t => {
      [1320, 1760].forEach((f, i) => {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(f, t + i * 0.03); o.frequency.exponentialRampToValueAtTime(f * 0.78, t + 0.22);
        g.gain.setValueAtTime(0.11, t + i * 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        o.connect(g); this._out(g, 0.32); o.start(t + i * 0.03); this._track(o, t + 0.26);
      });
    });
  }

  whistleDrop() {
    this._ready(t => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(680, t); o.frequency.exponentialRampToValueAtTime(82, t + 0.55);
      g.gain.setValueAtTime(0.28, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
      o.connect(g); this._out(g, 0.3); o.start(t); this._track(o, t + 0.6);
    });
  }

  slam(mega = false) {
    this._ready(t => {
      const d = mega ? 1.5 : 0.9;
      const sub = this.ctx.createOscillator(), sg = this.ctx.createGain();
      sub.type = 'sine'; sub.frequency.setValueAtTime(mega ? 136 : 120, t); sub.frequency.exponentialRampToValueAtTime(24, t + d * 0.78);
      sg.gain.setValueAtTime(mega ? 0.95 : 0.74, t); sg.gain.exponentialRampToValueAtTime(0.001, t + d);
      sub.connect(sg); this._out(sg, 0.26); sub.start(t); this._track(sub, t + d + 0.04);

      const { s, offset } = this._noiseSrc(true);
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(mega ? 2800 : 1750, t); lp.frequency.exponentialRampToValueAtTime(90, t + d);
      const ng = this.ctx.createGain(); ng.gain.setValueAtTime(mega ? 0.78 : 0.56, t); ng.gain.exponentialRampToValueAtTime(0.001, t + d);
      s.connect(lp).connect(ng); this._out(ng, 0.44); s.start(t, offset); this._track(s, t + d + 0.02);
    });
  }

  charge() {
    this._ready(t => {
      const o = this.ctx.createOscillator(), lp = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(440, t + 1.45);
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(320, t); lp.frequency.exponentialRampToValueAtTime(1450, t + 1.4);
      g.gain.setValueAtTime(0.02, t); g.gain.linearRampToValueAtTime(0.24, t + 1.3); g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
      o.connect(lp).connect(g); this._out(g, 0.42); o.start(t); this._track(o, t + 1.54);
    });
  }

  // --- STAR PLATINUM SFX (Tight snappy boxing impact + deep whip crack!) ---
  oraPunch(i = 0, pan = 0) {
    this._ready(t => {
      const p = 0.94 + (i % 5) * 0.04;
      const sub = this.ctx.createOscillator(), sg = this.ctx.createGain();
      sub.type = 'sine'; sub.frequency.setValueAtTime(195 * p, t); sub.frequency.exponentialRampToValueAtTime(48, t + 0.088);
      sg.gain.setValueAtTime(0.62, t); sg.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
      sub.connect(sg); this._out(sg, 0.14, pan); sub.start(t); this._track(sub, t + 0.1);

      // Crisp leather snap transient
      const { s, offset } = this._noiseSrc(false);
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1150 * p; bp.Q.value = 1.1;
      const ng = this.ctx.createGain(); ng.gain.setValueAtTime(0.46, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      s.connect(bp).connect(ng); this._out(ng, 0.12, pan); s.start(t, offset); this._track(s, t + 0.065);
    });
  }

  starFingerLaunch() {
    this._ready(t => {
      const o = this.ctx.createOscillator(), lp = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(1180, t + 0.34);
      lp.type = 'lowpass'; lp.frequency.value = 2200;
      g.gain.setValueAtTime(0.04, t); g.gain.linearRampToValueAtTime(0.3, t + 0.3); g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      o.connect(lp).connect(g); this._out(g, 0.4); o.start(t); this._track(o, t + 0.45);
    });
  }

  inhaleVortex() {
    this._ready(t => {
      const dur = 3.8;
      const { s, offset } = this._noiseSrc(true);
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
      bp.frequency.setValueAtTime(140, t); bp.frequency.exponentialRampToValueAtTime(1150, t + 2.9); bp.frequency.exponentialRampToValueAtTime(180, t + dur);
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.04, t); g.gain.linearRampToValueAtTime(0.7, t + 2.6); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      s.connect(bp).connect(g); this._out(g, 0.5); s.start(t, offset); this._track(s, t + dur + 0.04);

      const o = this.ctx.createOscillator(), og = this.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(230, t + 3.0); o.frequency.exponentialRampToValueAtTime(60, t + dur);
      og.gain.setValueAtTime(0.02, t); og.gain.linearRampToValueAtTime(0.24, t + 2.6); og.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(og); this._out(og, 0.48); o.start(t); this._track(o, t + dur + 0.04);
    });
  }

  soulGulp() {
    this._ready(t => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(340, t); o.frequency.exponentialRampToValueAtTime(65, t + 0.28);
      g.gain.setValueAtTime(0.45, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      o.connect(g); this._out(g, 0.38); o.start(t); this._track(o, t + 0.34);
    });
  }

  landingThump() {
    this._ready(t => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(125, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.28);
      g.gain.setValueAtTime(0.46, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      o.connect(g); this._out(g, 0.26); o.start(t); this._track(o, t + 0.34);
    });
  }

  shatterGlass() {
    this._ready(t => {
      const { s, offset } = this._noiseSrc(false);
      const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0.42, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      s.connect(hp).connect(g); this._out(g, 0.4); s.start(t, offset); this._track(s, t + 0.38);
      [1480, 2217, 2960, 3520].forEach((f, i) => {
        const o = this.ctx.createOscillator(), og = this.ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(f, t + i * 0.015); o.frequency.exponentialRampToValueAtTime(f * 0.65, t + 0.26);
        og.gain.setValueAtTime(0.09, t + i * 0.015); og.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        o.connect(og); this._out(og, 0.35); o.start(t + i * 0.015); this._track(o, t + 0.3);
      });
    });
  }

  // --- KING CRIMSON SFX (Reality-tearing bass rip, Epitaph chime, lethal chop!) ---
  kcTimeErase() {
    this._ready(t => {
      const sub = this.ctx.createOscillator(), sg = this.ctx.createGain();
      sub.type = 'sawtooth'; sub.frequency.setValueAtTime(88, t); sub.frequency.exponentialRampToValueAtTime(22, t + 1.15);
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 5; lp.frequency.setValueAtTime(620, t); lp.frequency.exponentialRampToValueAtTime(65, t + 1.15);
      sg.gain.setValueAtTime(0.65, t); sg.gain.exponentialRampToValueAtTime(0.001, t + 1.25);
      sub.connect(lp).connect(sg); this._out(sg, 0.55); sub.start(t); this._track(sub, t + 1.3);

      const { s, offset } = this._noiseSrc(false);
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(2600, t); bp.frequency.exponentialRampToValueAtTime(320, t + 0.55);
      const ng = this.ctx.createGain(); ng.gain.setValueAtTime(0.45, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
      s.connect(bp).connect(ng); this._out(ng, 0.48); s.start(t, offset); this._track(s, t + 0.62);
    });
  }

  kcEpitaph() {
    this._ready(t => {
      [293.66, 440, 554.37, 880].forEach((f, i) => {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(f, t + i * 0.045); o.frequency.exponentialRampToValueAtTime(f * 0.92, t + 0.68);
        g.gain.setValueAtTime(0.14, t + i * 0.045); g.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
        o.connect(g); this._out(g, 0.55); o.start(t + i * 0.045); this._track(o, t + 0.75);
      });
    });
  }

  kcChop() {
    this.slam(false);
    this.knifeStab();
  }

  gameOver() {
    this._ready(t => {
      [392, 493.88, 587.33, 783.99].forEach((f, i) => {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.14, t + i * 0.07); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.65);
        o.connect(g); this._out(g, 0.45); o.start(t + i * 0.07); this._track(o, t + i * 0.07 + 0.7);
      });
    });
  }
};