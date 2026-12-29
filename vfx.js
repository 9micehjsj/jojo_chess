/* Shared Dual-Canvas Cinematic VFX Engine */
window.VFXEngine = class VFXEngine {
  constructor(sfx) {
    this.sfx = sfx;
    this.sc = document.getElementById('fx-screen'); this.sCtx = this.sc.getContext('2d');
    this.bc = document.getElementById('fx-board');  this.bCtx = this.bc.getContext('2d');
    this.cc = document.getElementById('fx-cracks'); this.cCtx = this.cc.getContext('2d');
    this.vp = document.getElementById('cam-viewport'); this.rig = document.getElementById('cam-rig');
    this.zone = document.getElementById('zone-frame'); this.glow = document.getElementById('zone-glow');
    this.shadow = document.getElementById('roller-shadow');
    this.rActor = document.getElementById('roller-actor'); this.rWrap = document.getElementById('roller-media-wrap');
    this.kActor = document.getElementById('king-slam-actor'); this.kSvg = document.getElementById('king-slam-svg');
    this.tsActor = document.getElementById('ts-king-actor'); this.tsSvg = document.getElementById('ts-actor-svg');
    this.tsWings = document.getElementById('ts-actor-wings');
    this.kGhosts = document.getElementById('king-ghosts'); this.kLayer = document.getElementById('knives-layer');
    this.aLayer = document.getElementById('arms-layer');
    this.haloO = document.getElementById('halo-outer'); this.haloI = document.getElementById('halo-inner');
    this.wryy = document.getElementById('wryy-wrap'); this.zudoo = document.getElementById('zudoo-wrap');
    this.flash = document.getElementById('ts-flash'); this.dome = document.getElementById('ts-dome');
    this.callout = document.getElementById('fx-callout');
    this.acHour = document.getElementById('ac-hour'); this.acMin = document.getElementById('ac-min');
    this.acSec = document.getElementById('ac-sec'); this.acG1 = document.getElementById('ac-gear-1'); this.acG2 = document.getElementById('ac-gear-2');
    this.menaces = ['m-1', 'm-2'].map(id => document.getElementById(id));

    this.spArmHtml = window.ASSETS.SP_ARM_SVG;
    this.tsWings.innerHTML = window.ASSETS.ORANGE_WINGS_SVG;
    this.rWrap.innerHTML = window.ASSETS.USER_ROLLER_SVG;
    this.zudoo.innerHTML = window.ASSETS.ZUDOO_SVG;
    this.buildClockTicks();

    this.smoke = []; this.sparks = []; this.debris = []; this.frozenShards = [];
    this.rings = []; this.arcs = []; this.bolts = []; this.flames = [];
    this.feathers = []; this.slashes = []; this.cracks = []; this.motes = []; this.winds = [];
    this.speedLines = 0; this.speedColor = '#ffd43b'; this.shake = 0;
    this.clockSpin = false; this.clockAng = 0; this.clockSec = 0; this.tickTimer = null; this.tickHigh = true;
    this.motesOn = false;
    this.cam = { fx: 0.5, fy: 0.5, scale: 1, rotZ: 0, rotX: 0 };
    this.running = false; this.aborted = false; this.lastT = 0;

    this.resize();
    addEventListener('resize', () => this.resize());
  }

  buildClockTicks() {
    let h = '';
    for (let i = 0; i < 60; i++) {
      const r = (i / 60) * 360 * Math.PI / 180, mj = i % 5 === 0, r1 = mj ? 156 : 162, r2 = 170;
      h += `<line x1="${(200+Math.sin(r)*r1).toFixed(1)}" y1="${(204-Math.cos(r)*r1).toFixed(1)}" x2="${(200+Math.sin(r)*r2).toFixed(1)}" y2="${(204-Math.cos(r)*r2).toFixed(1)}" stroke="${mj?'#ffd43b':'#8ce8ff'}" stroke-width="${mj?3.2:1.4}" stroke-linecap="round"/>`;
    }
    document.getElementById('ac-ticks').innerHTML = h;
  }

  startClockTicking() {
    this.stopClockTicking();
    this.tickTimer = setInterval(() => {
      this.clockSec = (this.clockSec + 6) % 360;
      this.acSec.setAttribute('transform', `rotate(${this.clockSec} 200 204)`);
      this.acG1.setAttribute('transform', `rotate(${this.clockSec * 0.5})`);
      this.acG2.setAttribute('transform', `rotate(${-this.clockSec * 0.8})`);
      this.tickHigh = !this.tickHigh;
      this.sfx.clockTick(this.tickHigh);
    }, 900);
  }
  stopClockTicking() {
    if (this.tickTimer) { clearInterval(this.tickTimer); this.tickTimer = null; }
  }

  setRollerMarkup(h) { this.rWrap.innerHTML = h; }
  setArmMarkup(h) { this.spArmHtml = h; }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.sc.width = Math.floor(innerWidth * dpr); this.sc.height = Math.floor(innerHeight * dpr); this.sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bw = this.bc.offsetWidth, bh = this.bc.offsetHeight; if (bw > 0) { this.bc.width = Math.floor(bw * dpr); this.bc.height = Math.floor(bh * dpr); this.bCtx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    const cw = this.cc.offsetWidth, ch = this.cc.offsetHeight; if (cw > 0) { this.cc.width = Math.floor(cw * dpr); this.cc.height = Math.floor(ch * dpr); this.cCtx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  }

  toBC(fx, fy) {
    const w = this.bc.offsetWidth || 600, h = this.bc.offsetHeight || 600;
    return { x: ((fx + 0.42) / 1.84) * w, y: ((fy + 0.42) / 1.84) * h };
  }

  startLoop() {
    if (this.running) return;
    this.running = true; this.lastT = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min((now - this.lastT) / 1000, 0.05);
      this.lastT = now;
      this.update(dt); this.render();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  setAmbientTS(on) {
    this.motesOn = on;
    if (on && !this.motes.length) {
      for (let i = 0; i < 38; i++) this.motes.push({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, vx: (Math.random() - 0.5) * 14, vy: -(4 + Math.random() * 14), r: 1.4 + Math.random() * 2.8, ph: Math.random() * 6.28, col: i % 2 === 0 ? '#a7e8ff' : '#ffe07d' });
      this.startLoop();
    }
    if (!on) this.motes = [];
  }

  // SUSPENDED FROZEN SHARDS: Piece explodes in Time Stop & freezes in mid-air until time resumes!
  spawnFrozenShatter(fx, fy, color = 'b') {
    const p = this.toBC(fx, fy);
    const cols = color === 'w' ? ['#ffffff', '#e6e4d8', '#ffd43b', '#bfefff'] : ['#2d2934', '#4d4658', '#ffd43b', '#c09dff'];
    for (let i = 0; i < 48; i++) {
      const a = Math.random() * Math.PI * 2, spd = 120 + Math.random() * 240;
      this.frozenShards.push({
        x: p.x + (Math.random() - 0.5) * 18,
        y: p.y + (Math.random() - 0.5) * 18,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 35,
        outX: Math.cos(a) * (240 + Math.random() * 320),
        outY: Math.sin(a) * (240 + Math.random() * 320) - 140,
        rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 16,
        w: 4 + Math.random() * 10, h: 3 + Math.random() * 8,
        col: cols[i % cols.length],
        freezeTimer: 0.16 + Math.random() * 0.1,
        frozen: false,
        life: 99, maxLife: 1.35
      });
    }
    this.spawnRing(fx, fy, 115, '#9be8ff', 6, 0.34);
    this.spawnSparks(fx, fy, 18, 260, ['#fff', '#8ce8ff', '#ffd43b']);
    this.startLoop();
  }

  releaseFrozenShards() {
    if (!this.frozenShards.length) return;
    for (const s of this.frozenShards) {
      s.frozen = false;
      s.vx = s.outX;
      s.vy = s.outY;
      s.life = 1.0 + Math.random() * 0.45;
      s.maxLife = 1.45;
      s.vr = (Math.random() - 0.5) * 24;
    }
    this.sfx.shatterGlass();
    this.shake = Math.max(this.shake, 16);
    this.startLoop();
  }

  applyCam() {
    const W = this.rig.offsetWidth || 540, H = this.rig.offsetHeight || 540;
    const sx = (Math.random() - 0.5) * 2 * this.shake, sy = (Math.random() - 0.5) * 2 * this.shake;
    this.rig.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) rotateX(${this.cam.rotX.toFixed(2)}deg) rotateZ(${this.cam.rotZ.toFixed(2)}deg) scale(${this.cam.scale.toFixed(3)}) translate(${((0.5 - this.cam.fx) * W).toFixed(1)}px,${((0.5 - this.cam.fy) * H).toFixed(1)}px)`;
  }

  tweenCam(to, ms = 380) {
    return new Promise(res => {
      const st = { ...this.cam }, t0 = performance.now();
      const go = (now) => {
        if (this.aborted) { res(); return; }
        const t = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - t, 3);
        for (const k of ['fx', 'fy', 'scale', 'rotZ', 'rotX']) this.cam[k] = st[k] + (to[k] - st[k]) * e;
        if (t < 1) requestAnimationFrame(go); else res();
      };
      requestAnimationFrame(go);
    });
  }

  wait(ms) {
    return new Promise(res => {
      const t0 = performance.now();
      const c = () => { if (this.aborted || performance.now() - t0 >= ms) res(); else setTimeout(c, Math.min(24, ms - (performance.now() - t0))); };
      c();
    });
  }

  showCallout(text, fx, fy, col = '#ffd43b', ms = 720) {
    this.callout.textContent = text; this.callout.style.color = col;
    this.callout.style.left = `${fx * 100}%`; this.callout.style.top = `${fy * 100}%`;
    this.callout.style.transition = 'none'; this.callout.style.opacity = '0';
    this.callout.style.transform = 'translate(-50%,-50%) scale(0.45) rotate(-6deg)';
    void this.callout.offsetWidth;
    this.callout.style.transition = 'transform 0.16s cubic-bezier(0.18,0.92,0.28,1.25), opacity 0.14s';
    this.callout.style.opacity = '1'; this.callout.style.transform = 'translate(-50%,-62%) scale(1.06) rotate(-5deg)';
    setTimeout(() => {
      this.callout.style.transition = 'opacity 0.25s, transform 0.25s';
      this.callout.style.opacity = '0'; this.callout.style.transform = 'translate(-50%,-88%) scale(0.92) rotate(-5deg)';
    }, ms);
  }

  flashScreen(col = '#fff6d0', peak = 0.7, ms = 180) {
    this.flash.style.transition = 'none'; this.flash.style.background = col; this.flash.style.opacity = String(peak);
    void this.flash.offsetWidth;
    this.flash.style.transition = `opacity ${ms}ms ease-out`; this.flash.style.opacity = '0';
  }
  rgbSplit(ms = 110) { this.vp.classList.add('rgb-hit'); setTimeout(() => this.vp.classList.remove('rgb-hit'), ms); }
  fireDome(cx, cy, borderCol = 'rgba(185,232,255,0.96)') {
    const md = Math.max(innerWidth, innerHeight) * 2.4;
    this.dome.style.transition = 'none'; this.dome.style.borderColor = borderCol;
    this.dome.style.left = cx + 'px'; this.dome.style.top = cy + 'px';
    this.dome.style.width = md + 'px'; this.dome.style.height = md + 'px';
    this.dome.style.opacity = '1'; this.dome.style.transform = 'translate(-50%,-50%) scale(0)';
    void this.dome.offsetWidth;
    this.dome.style.transition = 'transform 0.72s cubic-bezier(0.12,0.88,0.22,1), opacity 0.36s ease 0.38s';
    this.dome.style.transform = 'translate(-50%,-50%) scale(1)'; this.dome.style.opacity = '0';
  }

  spawnFlames(fx, fy, n = 16, cs = ['#fff3a1', '#ffaa00', '#ff4d00']) { const p = this.toBC(fx, fy); for (let i = 0; i < n; i++) this.flames.push({ x: p.x + (Math.random() - 0.5) * 58, y: p.y + 18 + (Math.random() - 0.5) * 16, vx: (Math.random() - 0.5) * 40, vy: -(110 + Math.random() * 200), r: 10 + Math.random() * 18, col: cs[i % cs.length], life: 0.32 + Math.random() * 0.34, maxLife: 0.66 }); this.startLoop(); }
  spawnFeathers(fx, fy, n = 14) { const p = this.toBC(fx, fy); for (let i = 0; i < n; i++) { const sd = Math.random() < 0.5 ? -1 : 1; this.feathers.push({ x: p.x + sd * (12 + Math.random() * 58), y: p.y + (Math.random() - 0.5) * 36, vx: sd * (35 + Math.random() * 95), vy: 18 + Math.random() * 58, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 6, ph: Math.random() * 6.28, sz: 7 + Math.random() * 7, col: i % 3 === 0 ? '#ffe268' : (i % 2 === 0 ? '#ff8c1a' : '#ff4a00'), life: 0.9 + Math.random() * 0.8, maxLife: 1.7 }); } this.startLoop(); }
  spawnSlash(fx, fy, ang, col = '#ff3855', len = 115) { const p = this.toBC(fx, fy); this.slashes.push({ x: p.x, y: p.y, ang, len, col, life: 0.24, maxLife: 0.24 }); this.startLoop(); }
  spawnSmoke(fx, fy, n = 30, spread = 85, mul = 1) { const p = this.toBC(fx, fy); for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, d = Math.random() * spread, w = Math.random() < 0.44; this.smoke.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d * 0.52 - 10, vx: Math.cos(a) * (24 + Math.random() * 78), vy: -18 - Math.random() * 66, r: 20 + Math.random() * 36, grow: 22 + Math.random() * 30, life: (1 + Math.random() * 0.75) * mul, maxLife: 1.75 * mul, base: w ? '#694b3e' : '#4e3e3b', mid: w ? '#b88b6d' : '#8b7266', lit: w ? '#f7d39b' : '#d2baa8' }); } this.startLoop(); }
  spawnSparks(fx, fy, n = 20, spd = 340, cols = ['#fff9c4', '#ffd43b', '#ff8c1a', '#ffffff']) { const p = this.toBC(fx, fy); for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = spd * (0.3 + Math.random() * 0.95); this.sparks.push({ x: p.x + (Math.random() - 0.5) * 34, y: p.y + (Math.random() - 0.5) * 24, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, sz: 2.2 + Math.random() * 3.8, col: cols[i % cols.length], life: 0.22 + Math.random() * 0.4, maxLife: 0.62 }); } this.startLoop(); }
  spawnRing(fx, fy, maxR = 180, col = '#ffd43b', lw = 9, dur = 0.38) { const p = this.toBC(fx, fy); this.rings.push({ x: p.x, y: p.y, r: 12, maxR, col, lw, life: dur, maxLife: dur }); this.startLoop(); }
  spawnDebris(fx, fy, n = 22, cols = ['#f5be5b', '#edebd6', '#2d2732']) { const p = this.toBC(fx, fy); for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 150 + Math.random() * 340; this.debris.push({ x: p.x + (Math.random() - 0.5) * 36, y: p.y + (Math.random() - 0.5) * 24, vx: Math.cos(a) * v, vy: -Math.abs(Math.sin(a) * v) - 100 - Math.random() * 180, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 20, w: 5 + Math.random() * 9, h: 4 + Math.random() * 7, col: cols[i % cols.length], life: 0.85 + Math.random() * 0.6, maxLife: 1.45 }); } this.startLoop(); }
  spawnBolt(fx, fy, rad = 95, col = '#ffd43b') { const p = this.toBC(fx, fy), a1 = Math.random() * Math.PI * 2, a2 = a1 + 1.3 + Math.random() * 1.5, pts = []; for (let i = 0; i <= 5; i++) { const t = i / 5, a = a1 + (a2 - a1) * t, rr = rad * (0.72 + Math.random() * 0.5); pts.push({ x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr * 0.7 }); } this.bolts.push({ pts, col, life: 0.15, maxLife: 0.15 }); this.startLoop(); }
  spawnWindInward(fx, fy, n = 16) { const c = this.toBC(fx, fy); for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, r = 155 + Math.random() * 165; this.winds.push({ cx: c.x, cy: c.y, ang: a, r, vr: -(240 + Math.random() * 180), col: i % 2 === 0 ? '#a0f2ff' : '#cf98ff', lw: 2 + Math.random() * 2.5, life: 0.55 + Math.random() * 0.25, maxLife: 0.8 }); } this.startLoop(); }
  seedCracks(fx, fy, cnt = 12, maxL = 0.25, col = '#ffb31f') { this.cracks = []; for (let i = 0; i < cnt; i++) { let a = (i / cnt) * Math.PI * 2 + (Math.random() - 0.5) * 0.4, x = fx, y = fy; const pts = [{ x, y }], segs = 4 + Math.floor(Math.random() * 4); for (let s = 0; s < segs; s++) { const l = (maxL / segs) * (0.6 + Math.random() * 0.9); a += (Math.random() - 0.5) * 0.95; x += Math.cos(a) * l; y += Math.sin(a) * l; pts.push({ x, y }); } this.cracks.push({ pts, progress: 0, alpha: 1, col }); } this.startLoop(); }
  spawnGhost(fx, fy, svg, sx, sy, rot) { const el = document.createElement('div'); el.className = 'k-ghost'; const tr = `translate(-50%,-86%) scale(${sx.toFixed(2)},${sy.toFixed(2)}) rotate(${rot.toFixed(1)}deg)`; el.style.left = `${fx * 100}%`; el.style.top = `${fy * 100}%`; el.style.transform = tr; el.style.setProperty('--gt', tr); el.innerHTML = svg; this.kGhosts.appendChild(el); setTimeout(() => el.remove(), 250); }
  seismic(cR, cC, str = 1) { document.querySelectorAll('#pieces-layer .piece').forEach(el => { const r = +el.dataset.r, c = +el.dataset.c, d = Math.hypot(r - cR, c - cC); if (d < 0.85 || d > 4.2) return; const f = (1 - d / 4.4) * str; setTimeout(() => { el.style.transition = 'transform 0.1s ease-out'; el.style.transform = `translate(${((c - cC) / (d || 1) * 7 * f).toFixed(1)}px,${(-16 * f).toFixed(1)}px)`; setTimeout(() => { el.style.transform = ''; }, 125); }, d * 24); }); }

  update(dt) {
    this.shake = Math.max(0, this.shake - dt * 38);
    if (this.clockSpin) {
      this.clockAng -= dt * 900;
      this.acHour.setAttribute('transform', `rotate(${(300 + this.clockAng * 0.2) % 360} 200 204)`);
      this.acMin.setAttribute('transform', `rotate(${(60 + this.clockAng) % 360} 200 204)`);
      this.acSec.setAttribute('transform', `rotate(${(this.clockAng * 1.5) % 360} 200 204)`);
    }
    for (const m of this.motes) { m.ph += dt * 2; m.x += m.vx * dt + Math.sin(m.ph) * 6 * dt; m.y += m.vy * dt; if (m.y < -10) { m.y = innerHeight + 10; m.x = Math.random() * innerWidth; } }
    for (let i = this.frozenShards.length - 1; i >= 0; i--) {
      const f = this.frozenShards[i];
      if (f.frozen) { f.rot += dt * 0.08; continue; }
      if (f.freezeTimer > 0) {
        f.freezeTimer -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.82; f.vy *= 0.82; f.rot += f.vr * dt;
        if (f.freezeTimer <= 0) f.frozen = true;
      } else {
        f.life -= dt; if (f.life <= 0) { this.frozenShards.splice(i, 1); continue; }
        f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 860 * dt; f.rot += f.vr * dt;
      }
    }
    for (let i = this.flames.length - 1; i >= 0; i--) { const f = this.flames[i]; f.life -= dt; if (f.life <= 0) { this.flames.splice(i, 1); continue; } f.x += f.vx * dt; f.y += f.vy * dt; f.r *= 0.95; }
    for (let i = this.feathers.length - 1; i >= 0; i--) { const f = this.feathers[i]; f.life -= dt; if (f.life <= 0) { this.feathers.splice(i, 1); continue; } f.ph += dt * 4; f.x += f.vx * dt + Math.sin(f.ph) * 24 * dt; f.y += f.vy * dt; f.rot += f.vr * dt; f.vx *= 0.98; }
    for (let i = this.slashes.length - 1; i >= 0; i--) { if ((this.slashes[i].life -= dt) <= 0) this.slashes.splice(i, 1); }
    for (let i = this.winds.length - 1; i >= 0; i--) { const w = this.winds[i]; w.life -= dt; if (w.life <= 0 || w.r <= 12) { this.winds.splice(i, 1); continue; } w.r += w.vr * dt; w.ang += dt * 2.4; }
    for (let i = this.smoke.length - 1; i >= 0; i--) { const s = this.smoke[i]; s.life -= dt; if (s.life <= 0) { this.smoke.splice(i, 1); continue; } s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.94; s.vy *= 0.96; s.r += s.grow * dt; }
    for (let i = this.sparks.length - 1; i >= 0; i--) { const s = this.sparks[i]; s.life -= dt; if (s.life <= 0) { this.sparks.splice(i, 1); continue; } s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 360 * dt; }
    for (let i = this.debris.length - 1; i >= 0; i--) { const d = this.debris[i]; d.life -= dt; if (d.life <= 0) { this.debris.splice(i, 1); continue; } d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 860 * dt; d.rot += d.vr * dt; }
    for (let i = this.rings.length - 1; i >= 0; i--) { const r = this.rings[i]; r.life -= dt; if (r.life <= 0) { this.rings.splice(i, 1); continue; } r.r = 12 + (r.maxR - 12) * (1 - Math.pow(r.life / r.maxLife, 3)); }
    for (let i = this.arcs.length - 1; i >= 0; i--) { const a = this.arcs[i]; a.life -= dt; a.ang += a.spd * dt; if (a.life <= 0) this.arcs.splice(i, 1); }
    for (let i = this.bolts.length - 1; i >= 0; i--) { if ((this.bolts[i].life -= dt) <= 0) this.bolts.splice(i, 1); }
    if (this.shake > 0.1 || document.body.classList.contains('cine')) this.applyCam();
    if (!document.body.classList.contains('cine') && !this.motesOn && !this.clockSpin && !this.frozenShards.length && !this.flames.length && !this.feathers.length && !this.slashes.length && !this.winds.length && !this.smoke.length && !this.sparks.length && !this.debris.length && !this.rings.length && !this.arcs.length && !this.bolts.length && this.speedLines <= 0.01 && this.shake <= 0.1) {
      this.running = false; this.sCtx.clearRect(0, 0, innerWidth, innerHeight); this.bCtx.clearRect(0, 0, this.bc.offsetWidth, this.bc.offsetHeight); this.cCtx.clearRect(0, 0, this.cc.offsetWidth, this.cc.offsetHeight); this.rig.style.transform = '';
    }
  }

  render() {
    const cw = this.cc.offsetWidth || 600, ch = this.cc.offsetHeight || 600, cc = this.cCtx; cc.clearRect(0, 0, cw, ch);
    for (const cr of this.cracks) {
      if (cr.progress <= 0) continue; const m = Math.max(1, Math.floor(cr.pts.length * cr.progress));
      cc.save(); cc.globalAlpha = cr.alpha; cc.lineCap = 'round'; cc.lineJoin = 'round';
      cc.beginPath(); cr.pts.slice(0, m).forEach((pt, i) => i === 0 ? cc.moveTo(pt.x * cw, pt.y * ch) : cc.lineTo(pt.x * cw, pt.y * ch));
      cc.strokeStyle = '#180e0a'; cc.lineWidth = 6; cc.stroke(); cc.strokeStyle = cr.col || '#ffb31f'; cc.lineWidth = 2.4; cc.stroke(); cc.restore();
    }
    const bw = this.bc.offsetWidth || 600, bh = this.bc.offsetHeight || 600, bc = this.bCtx; bc.clearRect(0, 0, bw, bh);
    for (const f of this.flames) { bc.save(); bc.globalAlpha = Math.max(0, f.life / f.maxLife) * 0.9; bc.fillStyle = f.col; bc.shadowColor = f.col; bc.shadowBlur = 16; bc.beginPath(); bc.ellipse(f.x, f.y, f.r * 0.72, f.r * 1.65, 0, 0, Math.PI * 2); bc.fill(); bc.restore(); }
    for (const s of this.smoke) { const t = Math.max(0, s.life / s.maxLife); bc.save(); bc.globalAlpha = Math.min(0.94, t < 0.65 ? t / 0.65 : 1); bc.fillStyle = s.base; bc.beginPath(); bc.arc(s.x, s.y + s.r * 0.09, s.r, 0, Math.PI * 2); bc.fill(); bc.fillStyle = s.mid; bc.beginPath(); bc.arc(s.x - s.r * 0.05, s.y - s.r * 0.04, s.r * 0.88, 0, Math.PI * 2); bc.fill(); const g = bc.createRadialGradient(s.x - s.r * 0.28, s.y - s.r * 0.34, 2, s.x - s.r * 0.14, s.y - s.r * 0.2, s.r * 0.72); g.addColorStop(0, s.lit); g.addColorStop(0.55, 'rgba(225,185,145,0.28)'); g.addColorStop(1, 'rgba(225,185,145,0)'); bc.fillStyle = g; bc.beginPath(); bc.arc(s.x - s.r * 0.12, s.y - s.r * 0.16, s.r * 0.74, 0, Math.PI * 2); bc.fill(); bc.restore(); }
    for (const w of this.winds) { const x1 = w.cx + Math.cos(w.ang) * w.r, y1 = w.cy + Math.sin(w.ang) * w.r, x2 = w.cx + Math.cos(w.ang - 0.38) * (w.r + 38), y2 = w.cy + Math.sin(w.ang - 0.38) * (w.r + 38); bc.save(); bc.globalAlpha = Math.min(1, w.life / w.maxLife * 1.5); bc.strokeStyle = w.col; bc.lineWidth = w.lw; bc.lineCap = 'round'; bc.shadowColor = w.col; bc.shadowBlur = 10; bc.beginPath(); bc.moveTo(x2, y2); bc.lineTo(x1, y1); bc.stroke(); bc.restore(); }
    for (const r of this.rings) { const a = Math.max(0, r.life / r.maxLife); bc.save(); bc.globalAlpha = a; bc.strokeStyle = r.col; bc.lineWidth = r.lw * a; bc.shadowColor = r.col; bc.shadowBlur = 14; bc.beginPath(); bc.ellipse(r.x, r.y, r.r, r.r * 0.58, 0, 0, Math.PI * 2); bc.stroke(); bc.restore(); }
    for (const a of this.arcs) { bc.save(); bc.globalAlpha = Math.min(1, (a.life / a.maxLife) * 2.2); bc.strokeStyle = a.col; bc.lineWidth = a.lw; bc.lineCap = 'round'; bc.shadowColor = a.col; bc.shadowBlur = 18; bc.beginPath(); bc.arc(a.x, a.y, a.r, a.ang, a.ang + a.span); bc.stroke(); bc.restore(); }
    for (const b of this.bolts) { bc.save(); bc.globalAlpha = b.life / b.maxLife; bc.strokeStyle = b.col; bc.lineWidth = 3.2; bc.shadowColor = b.col; bc.shadowBlur = 14; bc.lineCap = 'round'; bc.beginPath(); b.pts.forEach((p, i) => i === 0 ? bc.moveTo(p.x, p.y) : bc.lineTo(p.x, p.y)); bc.stroke(); bc.restore(); }
    for (const sl of this.slashes) { const a = Math.max(0, sl.life / sl.maxLife); bc.save(); bc.globalAlpha = a; bc.translate(sl.x, sl.y); bc.rotate(sl.ang); bc.fillStyle = sl.col; bc.shadowColor = sl.col; bc.shadowBlur = 16; bc.beginPath(); bc.moveTo(-sl.len, 0); bc.lineTo(0, -8 * a); bc.lineTo(sl.len, 0); bc.lineTo(0, 8 * a); bc.closePath(); bc.fill(); bc.fillStyle = '#fff'; bc.beginPath(); bc.moveTo(-sl.len * 0.85, 0); bc.lineTo(0, -3.2 * a); bc.lineTo(sl.len * 0.85, 0); bc.lineTo(0, 3.2 * a); bc.closePath(); bc.fill(); bc.restore(); }
    for (const f of this.feathers) { bc.save(); bc.globalAlpha = Math.min(1, (f.life / f.maxLife) * 2); bc.translate(f.x, f.y); bc.rotate(f.rot); bc.fillStyle = f.col; bc.shadowColor = '#ff7a00'; bc.shadowBlur = 8; bc.beginPath(); bc.ellipse(0, 0, f.sz, f.sz * 0.32, 0, 0, Math.PI * 2); bc.fill(); bc.restore(); }
    for (const s of this.sparks) { bc.save(); bc.globalAlpha = Math.max(0, s.life / s.maxLife); bc.strokeStyle = s.col; bc.lineWidth = s.sz; bc.lineCap = 'round'; bc.beginPath(); bc.moveTo(s.x, s.y); bc.lineTo(s.x - s.vx * 0.038, s.y - s.vy * 0.038); bc.stroke(); bc.restore(); }
    for (const d of this.debris) { bc.save(); bc.globalAlpha = Math.min(1, d.life * 1.8); bc.translate(d.x, d.y); bc.rotate(d.rot); bc.fillStyle = d.col; bc.strokeStyle = '#160f0c'; bc.lineWidth = 1.5; bc.fillRect(-d.w / 2, -d.h / 2, d.w, d.h); bc.strokeRect(-d.w / 2, -d.h / 2, d.w, d.h); bc.restore(); }
    // Render Time-Stop Frozen Suspended Shards (glowing faintly until time resumes!)
    for (const fs of this.frozenShards) {
      bc.save(); bc.globalAlpha = fs.frozen ? 0.96 : Math.min(1, (fs.life / fs.maxLife) * 2);
      bc.translate(fs.x, fs.y); bc.rotate(fs.rot);
      if (fs.frozen) { bc.shadowColor = '#8ce8ff'; bc.shadowBlur = 9; }
      bc.fillStyle = fs.col; bc.strokeStyle = '#120d16'; bc.lineWidth = 1.3;
      bc.fillRect(-fs.w / 2, -fs.h / 2, fs.w, fs.h); bc.strokeRect(-fs.w / 2, -fs.h / 2, fs.w, fs.h);
      bc.restore();
    }
    const sw = innerWidth, sh = innerHeight, sc = this.sCtx; sc.clearRect(0, 0, sw, sh);
    for (const m of this.motes) { const a = 0.25 + 0.45 * Math.abs(Math.sin(m.ph)); sc.save(); sc.globalAlpha = a; sc.fillStyle = m.col; sc.shadowColor = m.col; sc.shadowBlur = 8; sc.beginPath(); sc.arc(m.x, m.y, m.r, 0, Math.PI * 2); sc.fill(); sc.restore(); }
    if (this.speedLines > 0.02) {
      sc.save(); const n = Math.floor(28 * this.speedLines);
      for (let i = 0; i < n; i++) { const x = Math.random() * sw, y = Math.random() * sh, len = 140 + Math.random() * 280, ang = Math.PI * 0.73 + (Math.random() - 0.5) * 0.08; sc.strokeStyle = i % 3 === 0 ? this.speedColor : 'rgba(255,255,255,0.68)'; sc.lineWidth = 1.5 + Math.random() * 3; sc.beginPath(); sc.moveTo(x, y); sc.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); sc.stroke(); }
      sc.restore();
    }
  }

  resetAll() {
    this.stopClockTicking();
    this.zone.style.opacity = '0'; this.glow.style.opacity = '0'; this.shadow.style.opacity = '0';
    this.rActor.style.opacity = '0'; this.kActor.style.opacity = '0'; this.tsActor.style.opacity = '0';
    this.haloO.style.opacity = '0'; this.haloI.style.opacity = '0';
    this.wryy.style.opacity = '0'; this.zudoo.style.opacity = '0'; this.speedLines = 0;
    this.kGhosts.innerHTML = ''; this.aLayer.innerHTML = ''; this.frozenShards = [];
    this.clockSpin = false; this.setAmbientTS(false);
    this.menaces.forEach(m => m.classList.remove('on')); this.vp.classList.remove('rgb-hit');
    document.body.classList.remove('time-stopped', 'roller-ts', 'cine', 'roller-active', 'sp-aura-bg', 'inhale-bg', 'kc-bg', 'kc-erased', 'kc-film');
    this.rig.style.transform = '';
  }
};