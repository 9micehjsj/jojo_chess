/* Stand Module: STAR PLATINUM (Dual-Finger Star Finger, Ghostly Inhale, Multi-Arm ORA ORA) */
window.STANDS = window.STANDS || {};

window.STANDS.sp = {
  id: 'sp',
  name: 'Star Platinum',
  icon: '⭐',
  ringSvg: () => window.ASSETS.SP_RING_SVG,
  auraClass: () => 'aura-sp',
  ambientColors: ['#d29cff', '#9b4aff'],

  getSkills(engine, color, inf, targetMode) {
    const ch = engine.charges[color], chk = engine.inCheck(color);
    const cnt = k => inf ? '∞' : `×${ch[k]}`;
    const hasSF = engine.getRangeTargets(color, 1, 3, false).length > 0;
    const hasOra = engine.getRangeTargets(color, 1, 1, chk).length > 0;
    return [
      {
        key: targetMode === 'sf' ? 'ESC' : '1', id: 'sf', cls: `sk-sf${targetMode === 'sf' ? ' targeting' : ''}`, icon: '✌️',
        title: targetMode === 'sf' ? 'ОТМЕНА' : 'STAR FINGER!',
        sub: `2 пальца 1–3 кл. (${cnt('sf')})`,
        disabled: targetMode !== 'sf' && (!hasSF || (!inf && ch.sf <= 0)),
        action: 'target:sf'
      },
      {
        key: '2', id: 'inh', cls: 'sk-in', icon: '💨',
        title: 'ВДЫХАНИЕ ДУШ',
        sub: `Призраки 1 кл. • тянет 2 кл. (${cnt('inh')})`,
        disabled: !inf && ch.inh <= 0,
        action: 'inhale'
      },
      {
        key: targetMode === 'ora' ? 'ESC' : '3', id: 'ora', cls: `sk-ora${targetMode === 'ora' ? ' targeting' : ''}`, icon: '✊',
        title: targetMode === 'ora' ? 'ОТМЕНА ORA' : (chk ? 'ORA COUNTER!' : 'ORA ORA!'),
        sub: `${chk ? 'Бьёт атакующего в упор' : 'Шторм рук (1 кл.)'} (${cnt('ora')})`,
        disabled: targetMode !== 'ora' && (!hasOra || (!inf && ch.ora <= 0)),
        action: 'target:ora'
      }
    ];
  },

  /* 1. STAR FINGER — Compact uncropped hand + TWO DISTINCT GLOWING FINGERS (Index & Middle!) */
  async playStarFinger(fx, sfx, kingV, targetV, onHit) {
    document.body.classList.add('cine', 'sp-aura-bg');
    fx.resize(); fx.startLoop();
    const sFx = (kingV.vc + 0.5) / 8, sFy = (kingV.vr + 0.5) / 8;
    const tFx = (targetV.vc + 0.5) / 8, tFy = (targetV.vr + 0.5) / 8;
    const dx = tFx - sFx, dy = tFy - sFy, dist = Math.hypot(dx, dy);
    const ux = dx / (dist || 1), uy = dy / (dist || 1);
    const deg = (Math.atan2(dy, dx) * 180 / Math.PI) - 90;

    // Hand sits compactly right beside King; knuckles launch two crisp parallel fingers!
    const handOff = 0.038, knucOff = handOff + 0.036;
    const handFx = sFx + ux * handOff, handFy = sFy + uy * handOff;
    const knucFx = sFx + ux * knucOff, knucFy = sFy + uy * knucOff;
    const beamLenPct = Math.max(4, (dist - knucOff) * 100);

    sfx.starFingerLaunch();
    fx.tweenCam({ fx: (sFx + tFx) / 2, fy: (sFy + tFy) / 2, scale: 1.42, rotZ: -1.4, rotX: 4.5 }, 440);
    fx.spawnRing(sFx, sFy, 95, '#c27aff', 7, 0.42);
    fx.spawnSparks(sFx, sFy, 18, 220, ['#e5b8ff', '#fff', '#8b2eff']);

    const hand = document.createElement('div');
    hand.className = 'sf-hand';
    hand.innerHTML = window.ASSETS.SP_HAND_SVG;
    hand.style.left = `${handFx * 100}%`; hand.style.top = `${handFy * 100}%`;
    hand.style.opacity = '0'; hand.style.transform = `translate(-50%,-45%) rotate(${deg}deg) scale(0.75)`;
    fx.aLayer.appendChild(hand);
    void hand.offsetWidth;
    hand.style.transition = 'opacity 0.22s, transform 0.24s cubic-bezier(0.2,0.9,0.3,1)';
    hand.style.opacity = '1'; hand.style.transform = `translate(-50%,-45%) rotate(${deg}deg) scale(1)`;
    await fx.wait(360);
    fx.spawnBolt(knucFx, knucFy, 46, '#e0aaff');
    await fx.wait(180);

    // TWO separate parallel glowing finger shafts!
    const fingers = document.createElement('div');
    fingers.className = 'sf-fingers';
    fingers.innerHTML = `<div class="sf-finger-bar"></div><div class="sf-finger-bar mid"></div>`;
    fingers.style.left = `${knucFx * 100}%`; fingers.style.top = `${knucFy * 100}%`;
    fingers.style.transform = `translate(-50%,0%) rotate(${deg}deg)`;
    fingers.style.height = '0%';
    fx.aLayer.appendChild(fingers);
    void fingers.offsetWidth;

    fx.speedLines = 0.72; fx.speedColor = '#c780ff';
    fingers.style.transition = 'height 0.34s cubic-bezier(0.15, 0.9, 0.22, 1)';
    fingers.style.height = `${beamLenPct}%`;
    await fx.wait(350);

    // Impale hold — crackling sparks pour straight through victim!
    sfx.knifeStab();
    fx.spawnSlash(tFx, tFy, (deg + 90) * Math.PI / 180, '#c87dff', 135);
    fx.spawnRing(tFx, tFy, 165, '#c27aff', 11, 0.44);
    fx.showCallout('STAR FINGER!', (sFx + tFx) / 2, Math.max(0.12, (sFy + tFy) / 2 - 0.14), '#e2bfff', 1050);
    fx.flashScreen('#f2dcff', 0.62, 190); fx.rgbSplit(120); fx.shake = 20;

    for (let i = 0; i < 8; i++) {
      fx.spawnSparks(tFx + ux * 0.035, tFy + uy * 0.035, 9, 360, ['#fff', '#d89eff', '#9b42ff', '#ffd43b']);
      fx.spawnFlames(knucFx + ux * dist * 0.5, knucFy + uy * dist * 0.5, 2, ['#e5c2ff', '#9b42ff']);
      if (i % 2 === 0) fx.spawnBolt(tFx, tFy, 62, '#e2b8ff');
      fx.shake = Math.max(fx.shake, 7);
      await fx.wait(88);
    }

    sfx.slam(false);
    fx.spawnSlash(tFx, tFy, (deg + 90) * Math.PI / 180 + Math.PI / 2, '#fff', 120);
    fx.spawnDebris(tFx, tFy, 26, ['#e5c2ff', '#fff', '#241d2e']);
    fx.spawnRing(tFx, tFy, 195, '#ffd43b', 9, 0.36);
    fx.shake = 24;
    onHit();

    fx.speedLines = 0;
    await fx.wait(240);
    fingers.style.transition = 'height 0.28s ease-in, opacity 0.2s ease 0.15s';
    fingers.style.height = '0%'; fingers.style.opacity = '0';
    await fx.wait(240);
    hand.style.transition = 'opacity 0.24s, transform 0.24s';
    hand.style.opacity = '0'; hand.style.transform = `translate(-50%,-45%) rotate(${deg}deg) scale(0.75)`;
    await fx.wait(260);
    fingers.remove(); hand.remove();

    document.body.classList.remove('sp-aura-bg');
    await fx.tweenCam({ fx: 0.5, fy: 0.5, scale: 1, rotZ: 0, rotX: 0 }, 380);
    document.body.classList.remove('cine'); fx.rig.style.transform = '';
  },

  /* 2. INHALE — True Spectral Distorted Piece Souls + King Growth + Slow Crawling Pull! */
  async playInhale(fx, sfx, kingEl, kingV, killList, pullList, onKillVisual, onFinish) {
    document.body.classList.add('cine', 'inhale-bg');
    fx.resize(); fx.startLoop();
    const kFx = (kingV.vc + 0.5) / 8, kFy = (kingV.vr + 0.5) / 8;

    sfx.inhaleVortex();
    fx.tweenCam({ fx: kFx, fy: kFy, scale: 1.34, rotZ: -1.2, rotX: 4 }, 640);
    fx.showCallout('ВДЫХАНИЕ...', kFx, Math.max(0.11, kFy - 0.17), '#8ff2ff', 1700);

    let kScale = 1.0;
    if (kingEl) { kingEl.style.transition = 'transform 0.6s ease-out'; kingEl.style.transform = 'scale(1.06)'; }
    for (let i = 0; i < 16; i++) {
      fx.spawnWindInward(kFx, kFy, 16);
      if (i % 3 === 0) fx.spawnRing(kFx, kFy, 235 - i * 10, '#7cf3ff', 5, 0.44);
      fx.shake = 3 + i * 0.48;
      await fx.wait(110);
    }

    const drainJobs = killList.map((item, idx) => (async () => {
      await fx.wait(idx * 260);
      const sx = (item.vc + 0.5) / 8, sy = (item.vr + 0.5) / 8;
      const dx = kFx - sx, dy = kFy - sy, pullDeg = Math.atan2(dy, dx) * 180 / Math.PI;
      onKillVisual(item);

      const ghost = document.createElement('div');
      ghost.className = 'ghost-soul';
      ghost.innerHTML = window.ASSETS.PIECE_SVGS[item.piece.color + item.piece.type];
      ghost.style.left = `${sx * 100}%`; ghost.style.top = `${sy * 100}%`;
      ghost.style.transform = 'translate(-50%,-50%) scale(1)'; ghost.style.opacity = '0.9';
      fx.aLayer.appendChild(ghost);
      fx.spawnRing(sx, sy, 85, '#c7eaff', 5, 0.42);
      fx.spawnSparks(sx, sy, 10, 140, ['#e8f4ff', '#c8a2ff', '#fff']);

      const t0 = performance.now(), dur = 1480;
      await new Promise(res => {
        const step = (now) => {
          const t = Math.min(1, (now - t0) / dur), e = Math.pow(t, 2.2);
          const wob = Math.sin(t * 22) * (1 - t) * 0.017;
          const cx = sx + dx * e - Math.sin(pullDeg * Math.PI / 180) * wob;
          const cy = sy + dy * e + Math.cos(pullDeg * Math.PI / 180) * wob - Math.sin(t * Math.PI) * 0.032;
          const stX = 1 + Math.sin(t * Math.PI) * 0.68, sqY = 1 - t * 0.58, sk = Math.sin(t * 16) * 20;
          ghost.style.left = `${cx * 100}%`; ghost.style.top = `${cy * 100}%`;
          ghost.style.opacity = String(0.92 * (1 - Math.pow(t, 3)));
          ghost.style.transform = `translate(-50%,-50%) rotate(${pullDeg * t * 0.25}deg) scale(${stX.toFixed(2)},${sqY.toFixed(2)}) skewX(${sk.toFixed(1)}deg)`;
          if (Math.random() < 0.35) fx.spawnSparks(cx, cy, 1, 75, ['#e2f6ff', '#c59bff']);
          if (t < 1) requestAnimationFrame(step); else res();
        };
        requestAnimationFrame(step);
      });
      ghost.remove();

      kScale = Math.min(1.42, kScale + 0.12);
      sfx.soulGulp();
      if (kingEl) { kingEl.style.transition = 'transform 0.2s cubic-bezier(0.2,1.5,0.4,1)'; kingEl.style.transform = `scale(${kScale.toFixed(2)})`; }
      fx.spawnSparks(kFx, kFy, 16, 220, ['#b6f7ff', '#d59dff', '#fff']);
      fx.spawnRing(kFx, kFy, 108 + kScale * 25, '#a8efff', 7, 0.34);
      fx.showCallout(`+${idx + 1} ДУША`, kFx, Math.max(0.08, kFy - 0.16), '#b8f7ff', 480);
      fx.shake = 10;
    })());

    if (killList.length) await Promise.all(drainJobs);
    else await fx.wait(450);

    killList.forEach(it => {
      const el = document.querySelector(`#pieces-layer .piece[data-r="${it.r}"][data-c="${it.c}"]`);
      if (el) { el.style.transition = 'opacity 0.35s ease'; el.style.opacity = '0'; }
    });
    await fx.wait(280);

    if (pullList.length) {
      fx.showCallout('ПРИТЯЖЕНИЕ!', kFx, Math.max(0.11, kFy - 0.18), '#c79dff', 980);
      fx.tweenCam({ fx: kFx, fy: kFy, scale: 1.18, rotZ: 0, rotX: 2 }, 480);
      const crawlEls = [];
      for (const m of pullList) {
        const el = document.querySelector(`#pieces-layer .piece[data-r="${m.r}"][data-c="${m.c}"]`);
        if (!el) continue;
        el.classList.add('crawling'); void el.offsetWidth;
        el.style.left = `${m.toVC * 12.5}%`; el.style.top = `${m.toVR * 12.5}%`;
        crawlEls.push(m);
      }
      for (let i = 0; i < 10; i++) {
        fx.spawnWindInward(kFx, kFy, 12);
        crawlEls.forEach(m => fx.spawnSparks((m.vc + 0.5) / 8, (m.vr + 0.5) / 8, 2, 95, ['#b8f0ff', '#c79dff']));
        fx.shake = 3.5; await fx.wait(122);
      }
      await fx.wait(160);
    }

    sfx.landingThump();
    fx.spawnRing(kFx, kFy, 185, '#8ff2ff', 9, 0.42);
    fx.flashScreen('#e2f8ff', 0.4, 200);
    onFinish();
    await fx.wait(300);
    if (kingEl) { kingEl.style.transition = 'transform 0.6s ease-out'; kingEl.style.transform = 'scale(1)'; }
    document.body.classList.remove('inhale-bg');
    await fx.tweenCam({ fx: 0.5, fy: 0.5, scale: 1, rotZ: 0, rotX: 0 }, 480);
    document.body.classList.remove('cine'); fx.rig.style.transform = '';
  },

  /* 3. ORA ORA — FIXED PIVOT (50% 94% at knuckles!) so EVERY arm slams DEAD-CENTER onto target! */
  async playOraOra(fx, sfx, kingV, targetV, onKill) {
    document.body.classList.add('cine', 'sp-aura-bg');
    fx.resize(); fx.startLoop();
    const sFx = (kingV.vc + 0.5) / 8, sFy = (kingV.vr + 0.5) / 8;
    const tFx = (targetV.vc + 0.5) / 8, tFy = (targetV.vr + 0.5) / 8;
    const dx = tFx - sFx, dy = tFy - sFy, baseAng = Math.atan2(dy, dx);
    const deg = (baseAng * 180 / Math.PI) - 90;
    const px = -Math.sin(baseAng), py = Math.cos(baseAng);
    const victimEl = document.querySelector(`#pieces-layer .piece[data-r="${targetV.r}"][data-c="${targetV.c}"]`);

    await fx.tweenCam({ fx: (sFx + tFx) / 2, fy: (sFy + tFy) / 2, scale: 1.62, rotZ: -2.0, rotX: 6 }, 240);
    fx.showCallout('ORA ORA ORA!', (sFx + tFx) / 2, Math.max(0.11, (sFy + tFy) / 2 - 0.18), '#e0b0ff', 2200);
    fx.speedLines = 0.95; fx.speedColor = '#bd75ff';

    // Compact, sleek muscular purple arms (6–8 visible overlapping simultaneously!)
    const punches = 40;
    for (let i = 0; i < punches; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const spread = side * (0.012 + Math.random() * 0.036);
      const jit = (Math.random() - 0.5) * 20;
      const hitX = tFx + px * spread;
      const hitY = tFy + py * spread;

      const arm = document.createElement('div');
      arm.className = 'ora-arm';
      arm.innerHTML = fx.spArmHtml;
      arm.style.width = `${6.4 + Math.random() * 1.6}%`;
      arm.style.height = `${11.2 + Math.random() * 2.4}%`;
      // Anchor DIRECTLY at target hit point; rotate around knuckle tip (50% 94%); pull back locally along -Y!
      arm.style.left = `${hitX * 100}%`; arm.style.top = `${hitY * 100}%`;
      arm.style.opacity = '0.96';
      arm.style.transform = `translate(-50%,-94%) rotate(${deg + jit}deg) translateY(-95%) scale(0.92)`;
      fx.aLayer.appendChild(arm);
      void arm.offsetWidth;

      arm.style.transition = 'transform 0.075s cubic-bezier(0.2,0.9,0.2,1), opacity 0.14s ease 0.16s';
      arm.style.transform = `translate(-50%,-94%) rotate(${deg + jit}deg) translateY(0%) scale(1.04)`;
      arm.style.opacity = '0';
      setTimeout(() => arm.remove(), 330);

      if (victimEl) {
        const kb = 4 + Math.random() * 5;
        victimEl.style.transition = 'transform 0.045s, filter 0.045s';
        victimEl.style.transform = `translate(${(Math.cos(baseAng) * kb + px * side * 3).toFixed(1)}px,${(Math.sin(baseAng) * kb + py * side * 3).toFixed(1)}px) scale(1.12,0.9)`;
        victimEl.style.filter = i % 2 === 0 ? 'brightness(2.2) contrast(1.4)' : 'brightness(1.25)';
      }

      sfx.oraPunch(i, side * 0.55);
      fx.spawnSparks(hitX, hitY, 9, 320, ['#fff', '#dfabff', '#ffd43b', '#9b42ff']);
      if (i % 3 === 0) fx.spawnRing(tFx, tFy, 88 + (i % 3) * 22, i % 6 === 0 ? '#ffd43b' : '#c57dff', 5.5, 0.22);
      if (i % 5 === 0) fx.spawnBolt(tFx, tFy, 64, '#d99eff');
      fx.shake = 10 + (i / punches) * 8;
      await fx.wait(56);
    }

    // Dual-Arm Finisher!
    fx.speedLines = 0.35;
    if (victimEl) { victimEl.style.transform = ''; victimEl.style.filter = ''; }
    await fx.wait(160);

    for (const sd of [-1, 1]) {
      const fin = document.createElement('div');
      fin.className = 'ora-arm'; fin.innerHTML = fx.spArmHtml;
      fin.style.width = '10.5%'; fin.style.height = '18%';
      fin.style.left = `${(tFx + px * sd * 0.018) * 100}%`; fin.style.top = `${(tFy + py * sd * 0.018) * 100}%`;
      fin.style.opacity = '1';
      fin.style.transform = `translate(-50%,-94%) rotate(${deg + sd * 14}deg) translateY(-105%) scale(1)`;
      fx.aLayer.appendChild(fin);
      void fin.offsetWidth;
      fin.style.transition = 'transform 0.09s ease-in, opacity 0.24s ease 0.22s';
      fin.style.transform = `translate(-50%,-94%) rotate(${deg + sd * 5}deg) translateY(0%) scale(1.16)`;
      fin.style.opacity = '0';
      setTimeout(() => fin.remove(), 480);
    }
    await fx.wait(90);

    sfx.slam(false);
    fx.spawnSlash(tFx, tFy, baseAng + 0.55, '#d58cff', 140);
    fx.spawnSlash(tFx, tFy, baseAng - 0.55, '#ffd43b', 130);
    fx.spawnRing(tFx, tFy, 210, '#ffd43b', 14, 0.44);
    fx.spawnRing(tFx, tFy, 155, '#c478ff', 10, 0.35);
    fx.spawnSparks(tFx, tFy, 52, 480, ['#fff', '#ffd43b', '#c478ff', '#9b42ff']);
    fx.spawnDebris(tFx, tFy, 30, ['#b970ff', '#fff', '#2a2034']);
    fx.showCallout('ORA!!', tFx, Math.max(0.1, tFy - 0.14), '#ffd43b', 720);
    fx.flashScreen('#f2dcff', 0.78, 240); fx.rgbSplit(160); fx.shake = 28;
    fx.speedLines = 0;
    onKill();

    await fx.wait(420);
    document.body.classList.remove('sp-aura-bg');
    await fx.tweenCam({ fx: 0.5, fy: 0.5, scale: 1, rotZ: 0, rotX: 0 }, 360);
    document.body.classList.remove('cine'); fx.rig.style.transform = '';
  }
};