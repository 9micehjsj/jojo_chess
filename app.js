/* Main Application Controller — Modular Registry for DIO, Star Platinum & King Crimson */
(() => {
  'use strict';

  const { PIECE_SVGS, USER_ROLLER_SVG, SP_ARM_SVG, KNIFE_SVG, VALS, ORD, FILES, KNIFE_R_PCT } = window.ASSETS;

  class DB {
    static open() {
      return new Promise((res, rej) => {
        const r = indexedDB.open('bizarre_modular_v7', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
      });
    }
    static async put(k, v) { const db = await this.open(); return new Promise(res => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(); }); }
    static async get(k) { try { const db = await this.open(); return await new Promise(res => { const q = db.transaction('kv', 'readonly').objectStore('kv').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch { return null; } }
    static async del(k) { const db = await this.open(); return new Promise(res => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(k); tx.oncomplete = () => res(); }); }
  }

  class App {
    constructor() {
      this.engine = new window.ChessEngine();
      this.sfx = new window.SFXEngine();
      this.fx = new window.VFXEngine(this.sfx);

      this.flipped = false; this.mode = 'pvp'; this.inf = true; this.botSk = true;
      this.chars = { w: 'dio', b: 'kc' };
      this.selected = null; this.legals = []; this.marks = new Set();
      this.targetMode = null; this.hoverV = null; this.drag = null; this.anim = false; this.botTimer = null;
      this.clocks = { w: 600, b: 600 }; this.clockOn = false;
      this.rrImgUrl = null; this.spImgUrl = null;

      this.$board = document.getElementById('board');
      this.$pieces = document.getElementById('pieces-layer');
      this.$knives = document.getElementById('knives-layer');
      this.$epiArrow = document.getElementById('epitaph-arrow');
      this.$epiGhost = document.getElementById('epitaph-ghost-layer');
      this.$tOv = document.getElementById('target-overlay');
      this.$tBox = document.getElementById('target-box');
      this.$promo = document.getElementById('promo');
      this.$skillsBox = document.getElementById('skills-box');
      this.$moves = document.getElementById('moves-list');
      this.$empty = document.getElementById('empty-moves');
      this.$scroll = document.getElementById('moves-scroll');
      this.$modal = document.getElementById('modal');
      this.$toast = document.getElementById('toast');

      this.buildSquares();
      this.bindEvents();
      this.restoreAssets();
      this.render();
      setInterval(() => this.tickClock(), 100);
      setInterval(() => this.idleKingEmbers(), 360);
    }

    idleKingEmbers() {
      if (this.anim || this.engine.gameOver) return;
      ['w', 'b'].forEach(col => {
        const kp = this.engine.findKing(col); if (!kp) return;
        const st = window.STANDS[this.chars[col]];
        const v = this.toV(kp.r, kp.c);
        if (Math.random() < 0.65) this.fx.spawnSparks((v.vc + 0.5) / 8, (v.vr + 0.5) / 8 + 0.02, 1, 55, st.ambientColors);
      });
    }

    toast(m) {
      this.$toast.textContent = m; this.$toast.classList.add('show');
      clearTimeout(this._tt); this._tt = setTimeout(() => this.$toast.classList.remove('show'), 2900);
    }

    buildSquares() {
      this.$board.innerHTML = ''; this.sqEls = [];
      for (let i = 0; i < 64; i++) { const d = document.createElement('div'); d.className = 'sq'; this.$board.appendChild(d); this.sqEls.push(d); }
    }

    async restoreAssets() {
      document.getElementById('rr-prev').innerHTML = USER_ROLLER_SVG;
      document.getElementById('sp-prev').innerHTML = SP_ARM_SVG;
      const si = await DB.get('rr_img'); if (si?.blob) this.applyImg('rr', si.blob, si.name, false);
      else { const i = new Image(); i.onload = () => { this.fx.setRollerMarkup(`<img src="./road_roller.png"/>`); document.getElementById('rr-prev').innerHTML = `<img src="./road_roller.png"/>`; document.getElementById('rr-img-status').textContent = 'road_roller.png'; document.getElementById('roller-card').classList.add('loaded'); }; i.src = './road_roller.png'; }
      const sp = await DB.get('sp_img'); if (sp?.blob) this.applyImg('sp', sp.blob, sp.name, false);
      else { const i = new Image(); i.onload = () => { this.fx.setArmMarkup(`<img src="./sp_arm.png"/>`); document.getElementById('sp-prev').innerHTML = `<img src="./sp_arm.png"/>`; document.getElementById('sp-img-status').textContent = 'sp_arm.png'; document.getElementById('arm-card').classList.add('loaded'); }; i.src = './sp_arm.png'; }
      const sa = await DB.get('rr_aud'); if (sa?.blob) { this.sfx.setCustomRR(sa.blob, sa.name); this.updateAudUI(); }
    }

    async applyImg(kind, blob, name, save = true) {
      if (kind === 'rr') {
        if (this.rrImgUrl) URL.revokeObjectURL(this.rrImgUrl);
        this.rrImgUrl = URL.createObjectURL(blob);
        const h = `<img src="${this.rrImgUrl}"/>`;
        this.fx.setRollerMarkup(h); document.getElementById('rr-prev').innerHTML = h;
        document.getElementById('rr-img-status').textContent = name.slice(0, 16);
        document.getElementById('roller-card').classList.add('loaded');
        document.getElementById('btn-rr-img-reset').disabled = false;
        if (save) { await DB.put('rr_img', { blob, name }); this.toast('✅ Каток PNG установлен!'); }
      } else {
        if (this.spImgUrl) URL.revokeObjectURL(this.spImgUrl);
        this.spImgUrl = URL.createObjectURL(blob);
        const h = `<img src="${this.spImgUrl}"/>`;
        this.fx.setArmMarkup(h); document.getElementById('sp-prev').innerHTML = h;
        document.getElementById('sp-img-status').textContent = name.slice(0, 16);
        document.getElementById('arm-card').classList.add('loaded');
        document.getElementById('btn-sp-img-reset').disabled = false;
        if (save) { await DB.put('sp_img', { blob, name }); this.toast('✅ Рука SP PNG установлена!'); }
      }
    }

    updateAudUI() {
      const c = !!this.sfx.customRR;
      document.getElementById('full-card').classList.toggle('loaded', c);
      document.getElementById('full-name').textContent = c ? this.sfx.customRR.name : 'встроенные SFX';
      document.getElementById('btn-full-del').disabled = !c;
    }

    bindEvents() {
      addEventListener('pointerdown', () => this.sfx.unlock(), { once: true });
      addEventListener('keydown', () => this.sfx.unlock(), { once: true });

      document.querySelectorAll('.tab-btn').forEach(b => {
        b.onclick = () => {
          document.querySelectorAll('.tab-btn').forEach(x => x.classList.toggle('active', x === b));
          document.getElementById('pane-game').classList.toggle('active', b.dataset.tab === 'game');
          document.getElementById('pane-studio').classList.toggle('active', b.dataset.tab === 'studio');
        };
      });

      let dc = 0;
      addEventListener('dragenter', e => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); dc++; document.body.classList.add('file-drag'); } });
      addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
      addEventListener('dragleave', () => { dc = Math.max(0, dc - 1); if (!dc) document.body.classList.remove('file-drag'); });
      addEventListener('drop', async e => {
        e.preventDefault(); dc = 0; document.body.classList.remove('file-drag');
        const f = e.dataTransfer?.files?.[0]; if (!f) return;
        if (f.type.startsWith('image/')) (/sp|arm|ora|star/i.test(f.name) ? this.applyImg('sp', f, f.name) : this.applyImg('rr', f, f.name));
        else if (f.type.startsWith('audio/') || f.type.startsWith('video/')) { this.sfx.setCustomRR(f, f.name); await DB.put('rr_aud', { blob: f, name: f.name }); this.updateAudUI(); this.toast('🎵 Трек подключён!'); }
      });

      const rri = document.getElementById('rr-img-input'); document.getElementById('btn-rr-img').onclick = () => rri.click(); rri.onchange = e => { if (e.target.files?.[0]) this.applyImg('rr', e.target.files[0], e.target.files[0].name); };
      document.getElementById('btn-rr-img-reset').onclick = async () => { await DB.del('rr_img'); this.fx.setRollerMarkup(USER_ROLLER_SVG); document.getElementById('rr-prev').innerHTML = USER_ROLLER_SVG; document.getElementById('rr-img-status').textContent = 'Копия твоего'; document.getElementById('roller-card').classList.remove('loaded'); document.getElementById('btn-rr-img-reset').disabled = true; };
      const spi = document.getElementById('sp-img-input'); document.getElementById('btn-sp-img').onclick = () => spi.click(); spi.onchange = e => { if (e.target.files?.[0]) this.applyImg('sp', e.target.files[0], e.target.files[0].name); };
      document.getElementById('btn-sp-img-reset').onclick = async () => { await DB.del('sp_img'); this.fx.setArmMarkup(SP_ARM_SVG); document.getElementById('sp-prev').innerHTML = SP_ARM_SVG; document.getElementById('sp-img-status').textContent = 'Копия твоей'; document.getElementById('arm-card').classList.remove('loaded'); document.getElementById('btn-sp-img-reset').disabled = true; };
      const fi = document.getElementById('full-input'); document.getElementById('btn-full-pick').onclick = () => fi.click(); fi.onchange = async e => { const f = e.target.files?.[0]; if (!f) return; this.sfx.setCustomRR(f, f.name); await DB.put('rr_aud', { blob: f, name: f.name }); this.updateAudUI(); this.toast('🎵 Трек сохранён!'); };
      document.getElementById('btn-full-del').onclick = async () => { this.sfx.clearCustomRR(); await DB.del('rr_aud'); this.updateAudUI(); };
      document.getElementById('vol-slider').oninput = e => { this.sfx.setVol(+e.target.value); document.getElementById('vol-val').textContent = Math.round(this.sfx.vol * 100) + '%'; };
      document.getElementById('btn-skip').onclick = () => { this.fx.aborted = true; this.sfx.stopCustomRR(); };

      document.getElementById('mode-pvp').onclick = () => this.setMode('pvp');
      document.getElementById('mode-bot').onclick = () => this.setMode('bot');
      document.getElementById('sel-char-w').onchange = e => { this.chars.w = e.target.value; this.setTarget(null); this.render(); };
      document.getElementById('sel-char-b').onchange = e => { this.chars.b = e.target.value; this.setTarget(null); this.render(); };
      document.getElementById('chk-inf').onchange = e => { this.inf = e.target.checked; this.renderSkills(); };
      document.getElementById('chk-bot-sk').onchange = e => { this.botSk = e.target.checked; };

      document.getElementById('btn-demo').onclick = () => {
        if (this.anim) return;
        this.sfx.stopCustomRR(); this.fx.resetAll();
        this.engine.loadDemoFor(this.chars.w);
        this.selected = null; this.legals = []; this.setTarget(null); this.$modal.classList.remove('open');
        this.render();
        this.toast('🎬 Тест-сцена готова! Жми [1]/[2]/[3] для скиллов!');
      };
      document.getElementById('btn-flip').onclick = () => { this.flipped = !this.flipped; this.render(); };
      document.getElementById('btn-undo').onclick = () => this.undo();
      document.getElementById('btn-new').onclick = () => this.newGame();
      document.getElementById('btn-rematch').onclick = () => this.newGame();
      document.getElementById('btn-view').onclick = () => this.$modal.classList.remove('open');
      const bs = document.getElementById('btn-sound');
      bs.onclick = () => { this.sfx.on = !this.sfx.on; if (!this.sfx.on) this.sfx.stopCustomRR(); bs.classList.toggle('off', !this.sfx.on); bs.textContent = this.sfx.on ? '🔊' : '🔇'; };

      addEventListener('keydown', e => {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
        if (e.key === 'Escape' && this.targetMode) { this.setTarget(null); return; }
        if (this.anim || this.engine.gameOver) return;
        if (e.key === '1' || e.key === '2' || e.key === '3') {
          const skills = window.STANDS[this.chars[this.engine.turn]].getSkills(this.engine, this.engine.turn, this.inf, this.targetMode);
          const sk = skills[Number(e.key) - 1];
          if (sk && !sk.disabled) this.triggerSkill(sk.action);
        } else if (/[fFаА]/.test(e.key)) { this.flipped = !this.flipped; this.render(); }
        else if (/[zZяЯ]/.test(e.key)) this.undo();
      });

      this.$board.oncontextmenu = e => { e.preventDefault(); if (this.anim || this.targetMode) return; const sq = this.c2b(e.clientX, e.clientY); if (!sq) return; const k = `${sq.r},${sq.c}`; if (this.marks.has(k)) this.marks.delete(k); else this.marks.add(k); this.renderSquares(); };
      this.$board.onpointerdown = e => this.onDown(e);
      addEventListener('pointermove', e => this.onMove(e));
      addEventListener('pointerup', e => this.onUp(e));
      this.$tOv.onpointermove = e => this.onTMove(e);
      this.$tOv.onpointerleave = () => { this.$tBox.style.display = 'none'; };
      this.$tOv.onpointerdown = e => this.onTClick(e);
    }

    toV(r, c) { return { vr: this.flipped ? 7 - r : r, vc: this.flipped ? 7 - c : c }; }
    toB(vr, vc) { return { r: this.flipped ? 7 - vr : vr, c: this.flipped ? 7 - vc : vc }; }
    c2b(cx, cy) { const r = this.$board.getBoundingClientRect(), fx = (cx - r.left) / r.width, fy = (cy - r.top) / r.height; return (fx < 0 || fx >= 1 || fy < 0 || fy >= 1) ? null : this.toB(Math.floor(fy * 8), Math.floor(fx * 8)); }
    setMode(m) { this.mode = m; document.getElementById('mode-pvp').classList.toggle('active', m === 'pvp'); document.getElementById('mode-bot').classList.toggle('active', m === 'bot'); this.newGame(); }

    newGame() {
      if (this.botTimer) clearTimeout(this.botTimer);
      if (this.anim) return;
      this.sfx.stopCustomRR(); this.engine.reset(); this.fx.resetAll();
      this.selected = null; this.legals = []; this.marks.clear(); this.setTarget(null);
      this.$promo.classList.remove('open'); this.$modal.classList.remove('open');
      this.clocks = { w: 600, b: 600 }; this.clockOn = false; this.render();
    }

    undo() {
      if (this.anim) return; if (this.botTimer) clearTimeout(this.botTimer);
      this.setTarget(null); this.$modal.classList.remove('open');
      const n = this.mode === 'bot' && this.engine.turn === 'w' && this.engine.snapshots.length >= 2 ? 2 : 1;
      for (let i = 0; i < n; i++) this.engine.undo();
      const inTS = !!this.engine.timeStop, inTE = !!this.engine.timeErase;
      document.body.classList.toggle('time-stopped', inTS);
      document.body.classList.toggle('kc-erased', inTE);
      this.fx.menaces.forEach(m => m.classList.toggle('on', inTS || inTE));
      this.fx.setAmbientTS(inTS);
      if (inTS) this.fx.startClockTicking(); else this.fx.stopClockTicking();
      this.selected = null; this.legals = []; this.render();
    }

    triggerSkill(action) {
      if (this.anim || this.engine.gameOver) return;
      if (this.mode === 'bot' && this.engine.turn === 'b') return;
      if (action.startsWith('target:')) {
        const mode = action.slice(7);
        this.setTarget(this.targetMode === mode ? null : mode);
      } else if (action === 'ts') this.onTimeStop();
      else if (action === 'inhale') this.onInhale();
      else if (action === 'epitaph') this.onEpitaph();
      else if (action === 'te') this.onTimeErase();
    }

    setTarget(mode) {
      this.targetMode = mode;
      this.$tOv.classList.toggle('active', !!mode);
      this.$tOv.classList.toggle('cross', mode && mode !== 'roller');
      this.$tBox.style.display = 'none';
      if (mode) { this.selected = null; this.legals = []; }
      this.renderSquares(); this.renderSkills();
    }

    /* === DIO ACTIONS === */
    async onTimeStop() {
      this.setTarget(null);
      if (this.engine.timeStop) { await this.resumeTimeStop(); return; }
      const kp = this.engine.findKing(this.engine.turn); if (!kp) return;
      const kEl = this.$pieces.querySelector(`.piece[data-r="${kp.r}"][data-c="${kp.c}"]`);
      this.anim = true; this.clockOn = false;
      const att = this.engine.turn;
      this.engine.snapshots.push(this.engine.clone());
      if (!this.inf) this.engine.charges[att].ts = Math.max(0, this.engine.charges[att].ts - 1);
      this.engine.timeStop = { owner: att, left: 3 };
      this.engine.history.push({ san: '⏱ ZA WARUDO', sk: true });
      this.renderSkills();
      await window.STANDS.dio.playZaWarudo(this.fx, this.sfx, att, this.toV(kp.r, kp.c), kEl);
      this.anim = false; this.render();
    }

    async resumeTimeStop() {
      if (!this.engine.timeStop) return;
      this.anim = true; this.fx.stopClockTicking();
      const owner = this.engine.timeStop.owner, opp = owner === 'w' ? 'b' : 'w';
      this.sfx.timeResume(); this.fx.setAmbientTS(false);
      // RELEASE ALL SUSPENDED SHARDS FROM TIME STOP CAPTURES!
      this.fx.releaseFrozenShards();

      const frozen = this.engine.knives.filter(k => k.frozen);
      const events = frozen.map(k => ({ id: k.id, r: k.r, c: k.c, owner: k.owner, hit: !!this.engine.board[k.r][k.c], ...this.toV(k.r, k.c) }));
      this.engine.timeStop = null;
      document.body.classList.remove('time-stopped');
      this.fx.menaces.forEach(m => m.classList.remove('on'));
      this.fx.showCallout('ВРЕМЯ ПОШЛО', 0.5, 0.16, '#9cecff', 750);

      if (events.length) {
        await window.STANDS.dio.playKnifeTrigger(this.fx, this.sfx, events, ev => {
          this.engine.destroyPieceAt(ev.r, ev.c, ev.owner, 'Ножи Дио!');
          this.renderPieces();
        });
      }
      this.engine.knives = this.engine.knives.filter(k => !k.frozen);
      if (this.engine.turn === 'b') this.engine.fullMove++;
      this.engine.turn = opp;
      this.engine.finalizeTurnCheck();
      this.anim = false; this.render();
      if (this.engine.gameOver) { this.sfx.gameOver(); this.showModal(); } else { this.clockOn = true; this.maybeBot(); }
    }

    async executeKnives(tr, tc) {
      const att = this.engine.turn, kp = this.engine.findKing(att); if (!kp) return;
      this.anim = true; this.clockOn = false;
      const isF = !!(this.engine.timeStop && this.engine.timeStop.owner === att);
      let endTS = false;
      await window.STANDS.dio.playKnifeThrow(this.fx, this.sfx, this.toV(kp.r, kp.c), this.toV(tr, tc), isF, () => {
        this.engine.snapshots.push(this.engine.clone());
        if (!this.inf) this.engine.charges[att].kn = Math.max(0, this.engine.charges[att].kn - 1);
        this.engine.knives.push({ id: this.engine._kid++, r: tr, c: tc, owner: att, frozen: isF });
        this.engine.history.push({ san: `🗡 ${FILES[tc]}${8 - tr}${isF ? ' (TS)' : '!'}`, sk: true });
        if (isF) { this.engine.timeStop.left--; endTS = this.engine.timeStop.left <= 0; }
        else { if (this.engine.turn === 'b') this.engine.fullMove++; this.engine.turn = att === 'w' ? 'b' : 'w'; }
        this.renderKnives();
      });
      this.anim = false; this.render();
      if (endTS) { await this.wait(280); await this.resumeTimeStop(); }
      else if (!isF) { this.toast('⚠️ Соперник должен сходить этой фигурой!'); this.clockOn = true; this.maybeBot(); }
    }

    async runRR(rTL, cTL) {
      this.anim = true; this.clockOn = false; this.renderSkills();
      const att = this.engine.turn, kp = this.engine.findKing(att);
      const kEl = kp ? this.$pieces.querySelector(`.piece[data-r="${kp.r}"][data-c="${kp.c}"]`) : null;
      const victims = [];
      for (let dr = 0; dr < 2; dr++) for (let dc = 0; dc < 2; dc++) {
        const p = this.engine.board[rTL + dr][cTL + dc];
        if (!p || (p.type === 'K' && p.color === att)) continue;
        const el = this.$pieces.querySelector(`.piece[data-r="${rTL + dr}"][data-c="${cTL + dc}"]`);
        if (el) victims.push(el);
      }
      const p1 = this.toV(rTL, cTL), p2 = this.toV(rTL + 1, cTL + 1);
      await window.STANDS.dio.playRoadRoller(this.fx, this.sfx, {
        attacker: att, kingEl: kEl, targetV: { vrMin: Math.min(p1.vr, p2.vr), vcMin: Math.min(p1.vc, p2.vc) },
        targetC: { r: rTL + 0.5, c: cTL + 0.5 }, victimEls: victims,
        onDestroy: () => {
          this.engine.snapshots.push(this.engine.clone());
          const opp = att === 'w' ? 'b' : 'w', ok = this.engine.findKing(att); if (ok) this.engine.board[ok.r][ok.c] = null;
          let killed = 0, deadK = false;
          for (let dr = 0; dr < 2; dr++) for (let dc = 0; dc < 2; dc++) {
            const tr = rTL + dr, tc = cTL + dc, p = this.engine.board[tr][tc];
            this.engine.knives = this.engine.knives.filter(k => !(k.r === tr && k.c === tc));
            if (!p) continue;
            if (p.type === 'K' && p.color === opp) deadK = true;
            this.engine.captured[p.color === opp ? att : opp].push(p.type);
            this.engine.board[tr][tc] = null; killed++;
          }
          this.engine.castling[att === 'w' ? 'wK' : 'bK'] = false; this.engine.castling[att === 'w' ? 'wQ' : 'bQ'] = false;
          this.engine.board[att === 'w' ? rTL + 1 : rTL][cTL] = { color: att, type: 'K' };
          this.engine.glowKingSq = { r: att === 'w' ? rTL + 1 : rTL, c: cTL };
          if (!this.inf) this.engine.charges[att].rr = Math.max(0, this.engine.charges[att].rr - 1);
          this.engine.lastMove = { roller: [rTL, cTL] }; this.engine.enPassant = null;
          this.engine.history.push({ san: `🚜 ${FILES[cTL]}${8 - rTL}-${FILES[cTL + 1]}${8 - (rTL + 1)} ×${killed}${deadK ? '#' : ''}`, sk: true });
          if (deadK) this.engine.gameOver = { winner: att, reason: 'ROAD ROLLER! Король раздавлен!', special: true };
          else { if (this.engine.turn === 'b') this.engine.fullMove++; this.engine.turn = opp; this.engine.timeStop = null; }
          this.renderPieces(); this.renderKnives();
        }
      });
      const rem = this.engine.knives.filter(k => k.frozen);
      if (rem.length && !this.engine.gameOver) {
        this.engine.knives = this.engine.knives.filter(k => !k.frozen);
        await window.STANDS.dio.playKnifeTrigger(this.fx, this.sfx, rem.map(k => ({ id: k.id, r: k.r, c: k.c, owner: k.owner, hit: !!this.engine.board[k.r][k.c], ...this.toV(k.r, k.c) })), ev => {
          this.engine.destroyPieceAt(ev.r, ev.c, ev.owner, 'Ножи Дио!'); this.renderPieces();
        });
      }
      this.engine.finalizeTurnCheck(); this.anim = false; this.render();
      if (this.engine.gameOver) { this.sfx.gameOver(); this.showModal(); } else { this.clockOn = true; this.maybeBot(); }
    }

    /* === STAR PLATINUM ACTIONS === */
    async executeStarFinger(tr, tc) {
      const kp = this.engine.findKing(this.engine.turn); if (!kp) return;
      this.anim = true; this.clockOn = false;
      const att = this.engine.turn;
      await window.STANDS.sp.playStarFinger(this.fx, this.sfx, this.toV(kp.r, kp.c), this.toV(tr, tc), () => {
        this.engine.snapshots.push(this.engine.clone());
        if (!this.inf) this.engine.charges[att].sf = Math.max(0, this.engine.charges[att].sf - 1);
        this.engine.destroyPieceAt(tr, tc, att, 'STAR FINGER! Король пронзён!');
        this.engine.history.push({ san: `✌️ SF ${FILES[tc]}${8 - tr}`, sk: true });
        this.renderPieces(); this.renderKnives();
      });
      await this.finishSpecialAction(att);
    }

    async onInhale() {
      this.setTarget(null);
      const att = this.engine.turn, k = this.engine.findKing(att); if (!k) return;
      const opp = att === 'w' ? 'b' : 'w', kill = [], pull = [];
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const p = this.engine.board[r][c]; if (!p || p.color !== opp) continue;
        const d = Math.max(Math.abs(r - k.r), Math.abs(c - k.c));
        if (d === 1) kill.push({ r, c, piece: { ...p } });
        else if (d === 2) pull.push({ r, c, toR: r + Math.sign(k.r - r), toC: c + Math.sign(k.c - c), piece: { ...p } });
      }
      const occupied = new Set();
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (this.engine.board[r][c]) occupied.add(`${r},${c}`);
      kill.forEach(x => occupied.delete(`${x.r},${x.c}`));
      const accepted = [];
      for (const m of pull) {
        const dst = `${m.toR},${m.toC}`;
        if (!occupied.has(dst)) { occupied.delete(`${m.r},${m.c}`); occupied.add(dst); accepted.push(m); }
      }
      const kEl = this.$pieces.querySelector(`.piece[data-r="${k.r}"][data-c="${k.c}"]`);
      this.anim = true; this.clockOn = false;
      await window.STANDS.sp.playInhale(this.fx, this.sfx, kEl, this.toV(k.r, k.c),
        kill.map(x => ({ ...x, ...this.toV(x.r, x.c) })),
        accepted.map(m => { const fr = this.toV(m.r, m.c), to = this.toV(m.toR, m.toC); return { ...m, vr: fr.vr, vc: fr.vc, toVR: to.vr, toVC: to.vc }; }),
        it => { const el = this.$pieces.querySelector(`.piece[data-r="${it.r}"][data-c="${it.c}"]`); if (el) el.classList.add('drained'); },
        () => {
          this.engine.snapshots.push(this.engine.clone());
          if (!this.inf) this.engine.charges[att].inh = Math.max(0, this.engine.charges[att].inh - 1);
          kill.forEach(x => this.engine.destroyPieceAt(x.r, x.c, att, 'Душа вытянута Star Platinum!'));
          if (!this.engine.gameOver) {
            const mv = accepted.map(m => ({ m, p: this.engine.board[m.r][m.c] }));
            mv.forEach(({ m }) => { this.engine.board[m.r][m.c] = null; this.engine.knives = this.engine.knives.filter(kn => !(kn.r === m.r && kn.c === m.c)); });
            mv.forEach(({ m, p }) => { if (p) this.engine.board[m.toR][m.toC] = p; });
          }
          this.engine.history.push({ san: `💨 ВДОХ ×${kill.length}`, sk: true });
          this.renderPieces(); this.renderKnives();
        }
      );
      await this.finishSpecialAction(att);
    }

    async executeOraOra(tr, tc) {
      const kp = this.engine.findKing(this.engine.turn); if (!kp) return;
      this.anim = true; this.clockOn = false;
      const att = this.engine.turn;
      await window.STANDS.sp.playOraOra(this.fx, this.sfx, this.toV(kp.r, kp.c), { ...this.toV(tr, tc), r: tr, c: tc }, () => {
        this.engine.snapshots.push(this.engine.clone());
        if (!this.inf) this.engine.charges[att].ora = Math.max(0, this.engine.charges[att].ora - 1);
        this.engine.destroyPieceAt(tr, tc, att, 'ORA ORA! Король повержен!');
        this.engine.history.push({ san: `✊ ORA ${FILES[tc]}${8 - tr}`, sk: true });
        this.renderPieces(); this.renderKnives();
      });
      await this.finishSpecialAction(att);
    }

    /* === KING CRIMSON ACTIONS === */
    async onEpitaph() {
      this.setTarget(null);
      const att = this.engine.turn, kp = this.engine.findKing(att); if (!kp) return;
      if (!this.inf) this.engine.charges[att].epi = Math.max(0, this.engine.charges[att].epi - 1);
      this.engine.snapshots.push(this.engine.clone());

      // vs Bot: IMMEDIATELY predict Bot's next deterministic move (100% accurate!) and enter Counter phase!
      if (this.mode === 'bot') {
        const opp = att === 'w' ? 'b' : 'w';
        const pred = this.computeBotMove(opp);
        if (!pred) { this.toast('У соперника нет ходов!'); return; }
        this.engine.epitaph = { owner: att, phase: 'counter', savedMove: pred };
        this.engine.history.push({ san: '👁 EPITAPH', sk: true });
        this.anim = true; this.clockOn = false;
        this.renderEpitaphGhost();
        await window.STANDS.kc.playEpitaphVision(this.fx, this.sfx, this.toV(kp.r, kp.c));
        this.anim = false; this.render();
        this.toast('👁 Эпитафия видит ход соперника! Сделай свой контр-ход первым!');
        return;
      }

      // vs Player (2 игрока): STEALTH ARMED — completely hidden from opponent!
      this.engine.epitaph = { owner: att, phase: 'armed', savedMove: null };
      this.renderSkills();
      this.toast('👁 Эпитафия скрыта! Сделай свой обычный ход — после хода врага будущее откроется!');
    }

    async onTimeErase() {
      this.setTarget(null);
      if (this.engine.timeErase) { await this.endTimeErase(); return; }
      const kp = this.engine.findKing(this.engine.turn); if (!kp) return;
      this.anim = true; this.clockOn = false;
      const att = this.engine.turn;
      this.engine.snapshots.push(this.engine.clone());
      if (!this.inf) this.engine.charges[att].te = Math.max(0, this.engine.charges[att].te - 1);
      this.engine.timeErase = { owner: att, left: 2 };
      this.engine.history.push({ san: '🩸 TIME ERASE', sk: true });
      this.renderSkills();
      await window.STANDS.kc.playTimeEraseStart(this.fx, this.sfx, this.toV(kp.r, kp.c));
      this.anim = false; this.render();
    }

    async endTimeErase() {
      if (!this.engine.timeErase) return;
      this.anim = true;
      const opp = this.engine.timeErase.owner === 'w' ? 'b' : 'w';
      this.engine.timeErase = null;
      await window.STANDS.kc.playTimeEraseEnd(this.fx, this.sfx);
      this.engine.turn = opp;
      this.engine.finalizeTurnCheck();
      this.anim = false; this.render();
      if (this.engine.gameOver) { this.sfx.gameOver(); this.showModal(); } else { this.clockOn = true; this.maybeBot(); }
    }

    async executeChop(tr, tc) {
      const kp = this.engine.findKing(this.engine.turn); if (!kp) return;
      this.anim = true; this.clockOn = false;
      const att = this.engine.turn;
      await window.STANDS.kc.playCrimsonChop(this.fx, this.sfx, this.toV(kp.r, kp.c), this.toV(tr, tc), () => {
        this.engine.snapshots.push(this.engine.clone());
        if (!this.inf) this.engine.charges[att].chop = Math.max(0, this.engine.charges[att].chop - 1);
        this.engine.destroyPieceAt(tr, tc, att, 'KING CRIMSON! Король рассечён!');
        this.engine.history.push({ san: `⚔️ CHOP ${FILES[tc]}${8 - tr}`, sk: true });
        this.renderPieces(); this.renderKnives();
      });
      await this.finishSpecialAction(att);
    }

    async resolveEpitaphFate(att) {
      const epi = this.engine.epitaph;
      if (!epi || epi.phase !== 'counter') return;
      const saved = epi.savedMove, opp = att === 'w' ? 'b' : 'w';
      this.engine.epitaph = null;
      this.renderEpitaphGhost();

      // Play crimson time-skip snap & execute the opponent's foretold move!
      this.anim = true;
      this.sfx.kcTimeErase();
      this.fx.flashScreen('#ff2a4d', 0.42, 220);
      this.fx.rgbSplit(140); this.fx.shake = 16;

      if (this.engine.canExecuteFateMove(saved, opp)) {
        this.engine.makeMove(saved, true);
        this.sfx.move(!!saved.cap);
        this.fx.showCallout('СУДЬБА ИСПОЛНЕНА', 0.5, 0.16, '#ff4767', 850);
      } else {
        this.sfx.shatterGlass();
        this.fx.spawnDebris(0.5, 0.5, 24, ['#ff1f4b', '#fff', '#22060c']);
        this.fx.showCallout('СУДЬБА СЛОМЛЕНА!', 0.5, 0.16, '#ffd43b', 950);
      }

      // After opponent's foretold move executes => turn goes BACK TO DIAVOLO!
      this.engine.turn = att;
      this.engine.finalizeTurnCheck();
      await this.wait(420);
      this.anim = false; this.render();
      if (this.engine.gameOver) { this.sfx.gameOver(); this.showModal(); } else this.clockOn = true;
    }

    async finishSpecialAction(att) {
      // Handle Time Erase decrement, Epitaph counter-move resolution, or normal turn pass
      if (this.engine.gameOver) {
        this.engine.timeErase = null; this.engine.epitaph = null;
        document.body.classList.remove('kc-erased');
        this.anim = false; this.render(); this.sfx.gameOver(); this.showModal(); return;
      }
      if (this.engine.epitaph?.owner === att && this.engine.epitaph.phase === 'counter') {
        await this.resolveEpitaphFate(att);
        return;
      }
      if (this.engine.timeErase?.owner === att) {
        this.engine.timeErase.left--;
        if (this.engine.timeErase.left <= 0) { await this.endTimeErase(); return; }
        this.anim = false; this.render(); return;
      }
      if (this.engine.turn === 'b') this.engine.fullMove++;
      this.engine.turn = att === 'w' ? 'b' : 'w';
      this.engine.finalizeTurnCheck();
      this.anim = false; this.render();
      if (this.engine.gameOver) { this.sfx.gameOver(); this.showModal(); } else { this.clockOn = true; this.maybeBot(); }
    }

    /* === TARGETING === */
    onTMove(e) {
      if (this.targetMode !== 'roller') return;
      const r = this.$tOv.getBoundingClientRect(), fx = Math.max(0, Math.min(0.999, (e.clientX - r.left) / r.width)), fy = Math.max(0, Math.min(0.999, (e.clientY - r.top) / r.height));
      const vcMin = Math.max(0, Math.min(6, Math.floor(fx * 8 - 0.5))), vrMin = Math.max(0, Math.min(6, Math.floor(fy * 8 - 0.5)));
      this.hoverV = { vrMin, vcMin }; this.$tBox.style.display = 'block'; this.$tBox.style.left = `${vcMin * 12.5}%`; this.$tBox.style.top = `${vrMin * 12.5}%`;
    }
    async onTClick(e) {
      if (e.button !== 0 || this.anim || !this.targetMode) return;
      e.preventDefault(); e.stopPropagation();
      const sq = this.c2b(e.clientX, e.clientY);
      if (this.targetMode === 'roller') { this.onTMove(e); if (!this.hoverV) return; const { vrMin, vcMin } = this.hoverV, a = this.toB(vrMin, vcMin), b = this.toB(vrMin + 1, vcMin + 1); this.setTarget(null); await this.runRR(Math.min(a.r, b.r), Math.min(a.c, b.c)); return; }
      if (!sq) return;
      if (this.targetMode === 'knife') {
        const p = this.engine.board[sq.r][sq.c], opp = this.engine.turn === 'w' ? 'b' : 'w';
        if (!p || p.color !== opp) { this.toast('Выберите вражескую фигуру!'); return; }
        if (this.engine.knives.some(k => k.r === sq.r && k.c === sq.c)) { this.toast('Эта фигура уже окружена ножами!'); return; }
        this.setTarget(null); await this.executeKnives(sq.r, sq.c);
      } else if (this.targetMode === 'sf') {
        if (!this.engine.getRangeTargets(this.engine.turn, 1, 3).some(t => t.r === sq.r && t.c === sq.c)) { this.toast('Цель должна быть в 1–3 клетках!'); return; }
        this.setTarget(null); await this.executeStarFinger(sq.r, sq.c);
      } else if (this.targetMode === 'ora') {
        const chk = this.engine.inCheck(this.engine.turn);
        if (!this.engine.getRangeTargets(this.engine.turn, 1, 1, chk).some(t => t.r === sq.r && t.c === sq.c)) { this.toast('Под шахом ORA бьёт только смежного атакующего!'); return; }
        this.setTarget(null); await this.executeOraOra(sq.r, sq.c);
      } else if (this.targetMode === 'chop') {
        if (!this.engine.getRangeTargets(this.engine.turn, 1, 2).some(t => t.r === sq.r && t.c === sq.c)) { this.toast('Цель должна быть в радиусе 1–2 клеток!'); return; }
        this.setTarget(null); await this.executeChop(sq.r, sq.c);
      }
    }

    wait(ms) { return new Promise(r => setTimeout(r, ms)); }

    /* === CHESS DRAG / CLICK === */
    onDown(e) {
      if (e.button !== 0 || this.anim || this.targetMode || this.engine.gameOver || (this.mode === 'bot' && this.engine.turn === 'b')) return;
      this.marks.clear(); const sq = this.c2b(e.clientX, e.clientY); if (!sq) return;
      if (this.selected) { const cs = this.legals.filter(m => m.to[0] === sq.r && m.to[1] === sq.c); if (cs.length) { this.chooseMove(cs); return; } }
      const p = this.engine.board[sq.r][sq.c];
      if (p?.color === this.engine.turn) {
        this.selected = sq; this.legals = this.engine.legalFor(sq.r, sq.c); this.renderSquares();
        const el = this.$pieces.querySelector(`.piece[data-r="${sq.r}"][data-c="${sq.c}"]`);
        if (el) { this.drag = { r: sq.r, c: sq.c, el, sx: e.clientX, sy: e.clientY, moved: false }; el.classList.add('dragging'); }
      } else { this.selected = null; this.legals = []; this.renderSquares(); }
    }
    onMove(e) { if (!this.drag) return; if (Math.hypot(e.clientX - this.drag.sx, e.clientY - this.drag.sy) > 4) this.drag.moved = true; if (this.drag.moved) { const rc = this.$pieces.getBoundingClientRect(); this.drag.el.style.left = `${((e.clientX - rc.left) / rc.width - 0.0625) * 100}%`; this.drag.el.style.top = `${((e.clientY - rc.top) / rc.height - 0.0625) * 100}%`; } }
    onUp(e) { if (!this.drag) return; const d = this.drag; d.el.classList.remove('dragging'); this.drag = null; if (d.moved) { const sq = this.c2b(e.clientX, e.clientY); if (sq && (sq.r !== d.r || sq.c !== d.c)) { const cs = this.legals.filter(m => m.to[0] === sq.r && m.to[1] === sq.c); if (cs.length) { this.chooseMove(cs); return; } } const { vr, vc } = this.toV(d.r, d.c); d.el.style.left = `${vc * 12.5}%`; d.el.style.top = `${vr * 12.5}%`; } }
    chooseMove(cs) {
      if (cs.some(m => m.promo)) {
        const dst = cs[0].to, col = this.engine.turn, { vr, vc } = this.toV(dst[0], dst[1]); this.$promo.innerHTML = '';
        ['Q', 'R', 'B', 'N'].forEach(t => { const b = document.createElement('button'); b.className = 'promo-btn'; b.innerHTML = PIECE_SVGS[col + t]; b.onclick = () => { this.$promo.classList.remove('open'); this.commit(cs.find(m => m.promo === t)); }; this.$promo.appendChild(b); });
        this.$promo.style.left = `${vc * 12.5}%`; this.$promo.style.top = vr <= 3 ? `${vr * 12.5}%` : 'auto'; this.$promo.style.bottom = vr > 3 ? `${(7 - vr) * 12.5}%` : 'auto';
        this.$promo.classList.add('open'); return;
      }
      this.commit(cs[0]);
    }

    async commit(m) {
      const mover = this.engine.turn;
      const epi = this.engine.epitaph;

      // STEALTH EPITAPH INTERCEPTION (2 игрока): Opponent tries to move -> Diavolo sees future BEFORE it happens!
      if (epi && epi.phase === 'armed' && epi.owner !== mover) {
        this.selected = null; this.legals = [];
        epi.phase = 'counter';
        epi.savedMove = m;
        this.engine.turn = epi.owner; // Hand turn RIGHT BACK to Diavolo to act first!
        this.engine.history.push({ san: '👁 EPITAPH!', sk: true });
        this.anim = true; this.render();
        const kp = this.engine.findKing(epi.owner);
        if (kp) await window.STANDS.kc.playEpitaphVision(this.fx, this.sfx, this.toV(kp.r, kp.c));
        this.anim = false; this.render();
        this.toast('👁 Эпитафия раскрыта! Дьяволо ходит ПЕРВЫМ, затем сбудется ход врага!');
        return;
      }

      const wasCounter = epi && epi.phase === 'counter' && epi.owner === mover;
      const res = this.engine.makeMove(m);
      this.selected = null; this.legals = [];
      if (!this.clockOn && !this.engine.gameOver && !this.engine.timeStop && !this.engine.timeErase) this.clockOn = true;
      this.sfx.move(res.cap);

      // ★ FROZEN SHATTER IN TIME STOP: Capturing an enemy blasts it into shards SUSPENDED in mid-air until TS ends!
      if (this.engine.timeStop && res.cap && res.capturedPiece) {
        const tv = this.toV(m.to[0], m.to[1]);
        this.fx.spawnFrozenShatter((tv.vc + 0.5) / 8, (tv.vr + 0.5) / 8, res.capturedPiece.color);
      }

      if (res.knifeEvents.length) {
        this.renderSquares(); this.renderPieces(); this.renderMoves(); this.renderBars();
        this.anim = true;
        await window.STANDS.dio.playKnifeTrigger(this.fx, this.sfx, res.knifeEvents.map(ev => ({ ...ev, ...this.toV(ev.r, ev.c) })), ev => {
          this.engine.destroyPieceAt(ev.r, ev.c, ev.owner, 'Ножи Дио!'); this.renderPieces();
        });
        this.anim = false;
      }

      if (wasCounter && !this.engine.gameOver) {
        this.render();
        await this.resolveEpitaphFate(mover);
        return;
      }
      if (res.endTS) { this.render(); await this.wait(240); await this.resumeTimeStop(); return; }
      if (res.endTE) { this.render(); await this.wait(240); await this.endTimeErase(); return; }

      if (!this.engine.timeStop && !this.engine.timeErase) {
        const chk = this.engine.finalizeTurnCheck();
        if (chk && !this.engine.gameOver) this.sfx.check();
      }
      this.render();
      if (this.engine.gameOver) { this.clockOn = false; this.sfx.gameOver(); this.showModal(); } else this.maybeBot();
    }

    computeBotMove(col = 'b') {
      const mvs = this.engine.allLegal(col); if (!mvs.length) return null;
      let best = -1e9, pick = mvs[0];
      for (const m of mvs) {
        const cap = this.engine.board[m.to[0]][m.to[1]];
        // Deterministic evaluation so Epitaph predicts the EXACT move 100%!
        const sc = (cap ? VALS[cap.type] * 100 : 0) + (m.promo ? 800 : 0) + (3.5 - Math.abs(3.5 - m.to[1])) * 4 + (col === 'b' ? m.to[0] * 3 : (7 - m.to[0]) * 3);
        if (sc > best) { best = sc; pick = m; }
      }
      return pick;
    }

    maybeBot() {
      if (this.mode !== 'bot' || this.engine.turn !== 'b' || this.engine.gameOver || this.engine.timeStop || this.engine.timeErase) return;
      this.botTimer = setTimeout(async () => {
        if (this.anim || this.engine.gameOver || this.engine.turn !== 'b') return;
        const thr = this.engine.knives.find(k => !k.frozen && k.owner === 'w');
        if (thr && Math.random() < 0.78) { const esc = this.engine.legalFor(thr.r, thr.c); if (esc.length) { this.commit(esc[Math.floor(Math.random() * esc.length)]); return; } }
        const ch = this.chars.b;
        if (this.botSk && this.engine.fullMove >= 2 && Math.random() < 0.2) {
          if (ch === 'sp') {
            const oT = this.engine.getRangeTargets('b', 1, 1, this.engine.inCheck('b')).filter(t => this.engine.board[t.r][t.c].type !== 'K');
            if (oT.length && (this.inf || this.engine.charges.b.ora > 0)) { await this.executeOraOra(oT[0].r, oT[0].c); return; }
          } else if (ch === 'kc') {
            const cT = this.engine.getRangeTargets('b', 1, 2).filter(t => this.engine.board[t.r][t.c].type !== 'K');
            if (cT.length && (this.inf || this.engine.charges.b.chop > 0)) { await this.executeChop(cT[0].r, cT[0].c); return; }
          } else if (this.inf || this.engine.charges.b.kn > 0) {
            const ts = []; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const p = this.engine.board[r][c]; if (p && p.color === 'w' && p.type !== 'K' && !this.engine.knives.some(k => k.r === r && k.c === c)) ts.push({ r, c }); }
            if (ts.length) { const t = ts[Math.floor(Math.random() * ts.length)]; await this.executeKnives(t.r, t.c); return; }
          }
        }
        const m = this.computeBotMove('b'); if (m) this.commit(m);
      }, 420);
    }

    /* === RENDERING === */
    render() { this.renderSquares(); this.renderPieces(); this.renderKnives(); this.renderEpitaphGhost(); this.renderMoves(); this.renderBars(); this.updateStatus(); this.renderSkills(); this.renderClocks(); }

    renderEpitaphGhost() {
      const epi = this.engine.epitaph;
      if (!epi || epi.phase !== 'counter' || !epi.savedMove) {
        this.$epiArrow.innerHTML = ''; this.$epiGhost.innerHTML = '';
        document.body.classList.remove('kc-counter-phase'); return;
      }
      document.body.classList.add('kc-counter-phase');
      const m = epi.savedMove, fr = this.toV(m.from[0], m.from[1]), to = this.toV(m.to[0], m.to[1]);
      const p = this.engine.board[m.from[0]][m.from[1]];
      const x1 = (fr.vc + 0.5) * 12.5, y1 = (fr.vr + 0.5) * 12.5;
      const x2 = (to.vc + 0.5) * 12.5, y2 = (to.vr + 0.5) * 12.5;
      this.$epiArrow.innerHTML = `
        <defs><marker id="epiHead" markerWidth="6" markerHeight="6" refX="4.5" refY="3" orient="auto"><polygon points="0,0 6,3 0,6" fill="#ff264a"/></marker></defs>
        <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ff264a" stroke-width="2.2" stroke-dasharray="3 2" marker-end="url(#epiHead)" opacity="0.92"/>`;
      this.$epiGhost.innerHTML = p ? `<div class="epi-ghost" style="left:${to.vc * 12.5}%;top:${to.vr * 12.5}%;">${PIECE_SVGS[p.color + p.type]}</div>` : '';
    }

    renderSquares() {
      const last = this.engine.lastMove, ck = this.engine.inCheck(this.engine.turn) ? this.engine.findKing(this.engine.turn) : null, opp = this.engine.turn === 'w' ? 'b' : 'w';
      const sfSet = this.targetMode === 'sf' ? new Set(this.engine.getRangeTargets(this.engine.turn, 1, 3).map(x => `${x.r},${x.c}`)) : null;
      const oraSet = this.targetMode === 'ora' ? new Set(this.engine.getRangeTargets(this.engine.turn, 1, 1, this.engine.inCheck(this.engine.turn)).map(x => `${x.r},${x.c}`)) : null;
      const chSet = this.targetMode === 'chop' ? new Set(this.engine.getRangeTargets(this.engine.turn, 1, 2).map(x => `${x.r},${x.c}`)) : null;

      for (let vr = 0; vr < 8; vr++) for (let vc = 0; vc < 8; vc++) {
        const el = this.sqEls[vr * 8 + vc], { r, c } = this.toB(vr, vc), k = `${r},${c}`;
        let cls = 'sq ' + ((vr + vc) % 2 === 0 ? 'light' : 'dark');
        if (last?.from && ((last.from[0] === r && last.from[1] === c) || (last.to[0] === r && last.to[1] === c))) cls += ' last';
        if (this.selected?.r === r && this.selected?.c === c) cls += ' sel';
        if (ck?.r === r && ck?.c === c) cls += ' chk';
        if (this.marks.has(k)) cls += ' mk';
        el.className = cls; let h = '';
        if (vc === 0) h += `<span class="cr">${8 - r}</span>`;
        if (vr === 7) h += `<span class="cf">${FILES[c]}</span>`;
        const leg = this.legals.find(m => m.to[0] === r && m.to[1] === c); if (leg) h += `<div class="dot ${leg.cap ? 'c' : 'q'}"></div>`;
        if (this.targetMode === 'knife' && this.engine.board[r][c]?.color === opp && !this.engine.knives.some(x => x.r === r && x.c === c)) h += `<div class="t-ring knife"></div>`;
        if (sfSet?.has(k)) h += `<div class="t-ring sp"></div>`;
        if (oraSet?.has(k)) h += `<div class="t-ring ora"></div>`;
        if (chSet?.has(k)) h += `<div class="t-ring kc"></div>`;
        el.innerHTML = h;
      }
    }

    renderPieces() {
      this.$pieces.innerHTML = ''; const g = this.engine.glowKingSq, tsO = this.engine.timeStop?.owner;
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const p = this.engine.board[r][c]; if (!p) continue;
        const { vr, vc } = this.toV(r, c), el = document.createElement('div');
        let cls = 'piece', ring = '';
        if (p.type === 'K') {
          const st = window.STANDS[this.chars[p.color]];
          const inTS = tsO === p.color;
          cls += ' ' + st.auraClass(inTS);
          ring = `<div class="king-ring ${st.id}${inTS ? '-ts' : ''}">${st.ringSvg()}</div>`;
          if (g && g.r === r && g.c === c) cls += ' king-glow';
        }
        el.className = cls; el.dataset.r = r; el.dataset.c = c;
        el.style.left = `${vc * 12.5}%`; el.style.top = `${vr * 12.5}%`;
        el.innerHTML = `${ring}<div class="p-svg">${PIECE_SVGS[p.color + p.type]}</div>`;
        this.$pieces.appendChild(el);
      }
    }

    renderKnives() {
      this.$knives.innerHTML = '';
      for (const kn of this.engine.knives) {
        if (!this.engine.board[kn.r][kn.c]) continue;
        const { vr, vc } = this.toV(kn.r, kn.c), w = document.createElement('div');
        w.className = 'knife-halo ' + (kn.frozen ? 'frozen' : 'warn'); w.dataset.kid = String(kn.id);
        w.style.left = `${vc * 12.5}%`; w.style.top = `${vr * 12.5}%`;
        w.innerHTML = `<div class="kh-ring"></div><div class="kh-badge">УЙДИ!</div>`;
        const cnt = kn.frozen ? 8 : 6;
        for (let i = 0; i < cnt; i++) {
          const a = (i / cnt) * Math.PI * 2, lx = 50 + Math.cos(a) * KNIFE_R_PCT, ly = 50 + Math.sin(a) * KNIFE_R_PCT, deg = (a * 180 / Math.PI) + 180;
          const b = document.createElement('div'); b.className = 'blade-item'; b.dataset.ang = String(a);
          b.style.left = `${lx}%`; b.style.top = `${ly}%`; b.style.transform = `translate(-50%,-50%) rotate(${deg}deg)`;
          b.innerHTML = KNIFE_SVG; w.appendChild(b);
        }
        this.$knives.appendChild(w);
      }
    }

    renderSkills() {
      const col = this.engine.turn, st = window.STANDS[this.chars[col]];
      const ts = this.engine.timeStop, te = this.engine.timeErase;
      document.getElementById('ts-pips').innerHTML = ts ? [0, 1, 2].map(i => `<span class="ts-pip${i >= ts.left ? ' used' : ''}"></span>`).join('') : '';
      document.getElementById('kc-pill-text').textContent = this.engine.epitaph?.phase === 'counter' ? 'ЭПИТАФИЯ!' : 'ВЫРЕЗ ВРЕМЕНИ';
      document.getElementById('kc-pips').innerHTML = te ? [0, 1].map(i => `<span class="ts-pip${i >= te.left ? ' used' : ''}"></span>`).join('') : '';

      const skills = st.getSkills(this.engine, col, this.inf, this.targetMode);
      const botLocked = (this.mode === 'bot' && col === 'b') || this.engine.gameOver || this.anim;
      this.$skillsBox.innerHTML = skills.map(s => `
        <button class="skill-btn ${s.cls}" data-action="${s.action}" ${(s.disabled || botLocked) ? 'disabled' : ''}>
          <div class="sk-left"><span class="sk-ico">${s.icon}</span><div><div class="sk-title">${s.title}</div><div class="sk-sub">${s.sub}</div></div></div>
          <span class="sk-key">${s.key}</span>
        </button>`).join('');
      this.$skillsBox.querySelectorAll('button').forEach(btn => {
        btn.onclick = () => this.triggerSkill(btn.dataset.action);
      });
    }

    renderMoves() {
      const h = this.engine.history; this.$empty.style.display = h.length ? 'none' : 'block'; let o = '';
      for (let i = 0; i < h.length; i += 2) { const w = h[i], b = h[i + 1]; o += `<div class="move-row"><div class="move-num">${i / 2 + 1}.</div><div class="move-cell${i === h.length - 1 ? ' latest' : ''}${w?.sk ? ' sk' : ''}">${w?.san || ''}</div><div class="move-cell${i + 1 === h.length - 1 ? ' latest' : ''}${b?.sk ? ' sk' : ''}">${b?.san || ''}</div></div>`; }
      this.$moves.innerHTML = o; this.$scroll.scrollTop = this.$scroll.scrollHeight;
    }

    renderBars() {
      const diff = this.engine.matDiff();
      const fill = (pre, col) => {
        const opp = col === 'w' ? 'b' : 'w', st = window.STANDS[this.chars[col]];
        const av = document.getElementById(`${pre}-av`); av.className = 'avatar ' + st.id; av.textContent = st.icon;
        document.getElementById(`${pre}-name`).textContent = col === 'w' ? 'Белые' : (this.mode === 'bot' ? 'Бот' : 'Чёрные');
        const tag = document.getElementById(`${pre}-tag`); tag.className = 'char-tag ' + st.id; tag.textContent = st.id.toUpperCase();
        const list = [...this.engine.captured[col]].sort((a, b) => ORD[b] - ORD[a]), adv = col === 'w' ? diff : -diff;
        document.getElementById(`${pre}-cap`).innerHTML = list.map(t => `<div class="cap-mini">${PIECE_SVGS[opp + t]}</div>`).join('') + (adv > 0 ? `<span class="mat-adv">+${adv}</span>` : '');
      };
      fill('top', this.flipped ? 'w' : 'b'); fill('bot', this.flipped ? 'b' : 'w');
      document.getElementById('match-header').textContent = `${window.STANDS[this.chars.w].name} vs ${window.STANDS[this.chars.b].name}`;
    }

    updateStatus() {
      const go = this.engine.gameOver, dot = document.getElementById('status-dot'), txt = document.getElementById('status-text');
      document.getElementById('move-num-label').textContent = `Ход ${this.engine.fullMove}`;
      if (go) { dot.className = go.winner === 'b' ? 'b' : ''; txt.textContent = go.winner ? `${go.winner === 'w' ? 'Белые' : 'Чёрные'} победили!` : `Ничья — ${go.reason}`; }
      else if (this.engine.timeStop) { dot.className = 'ts'; txt.textContent = `ВРЕМЯ ОСТАНОВЛЕНО • ${this.engine.timeStop.left}/3`; }
      else if (this.engine.timeErase) { dot.className = 'kc'; txt.textContent = `ВЫРЕЗ ВРЕМЕНИ • ${this.engine.timeErase.left}/2`; }
      else if (this.engine.epitaph?.phase === 'counter') { dot.className = 'kc'; txt.textContent = `ЭПИТАФИЯ! Контр-ход Дьяволо`; }
      else if (this.engine.inCheck(this.engine.turn)) { dot.className = 'chk'; txt.textContent = `${this.engine.turn === 'w' ? 'Белые' : 'Чёрные'} • ШАХ!`; }
      else { dot.className = this.engine.turn === 'b' ? 'b' : ''; txt.textContent = this.engine.turn === 'w' ? 'Ход белых' : (this.mode === 'bot' ? 'Бот думает...' : 'Ход чёрных'); }
    }

    tickClock() {
      if (!this.clockOn || this.anim || this.engine.gameOver || this.engine.timeStop || this.engine.timeErase) return;
      const t = this.engine.turn; this.clocks[t] = Math.max(0, this.clocks[t] - 0.1); this.renderClocks();
      if (this.clocks[t] <= 0) { this.clockOn = false; this.engine.gameOver = { winner: t === 'w' ? 'b' : 'w', reason: 'Время вышло' }; this.render(); this.showModal(); }
    }
    renderClocks() {
      const fmt = s => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;
      const set = (id, c) => { const el = document.getElementById(id); el.textContent = fmt(this.clocks[c]); el.className = 'clock'; if (!this.engine.gameOver && this.engine.turn === c) el.classList.add(c === 'w' ? 'aw' : 'ab'); if (this.clocks[c] <= 30 && this.clocks[c] > 0) el.classList.add('low'); };
      set('top-clock', this.flipped ? 'w' : 'b'); set('bot-clock', this.flipped ? 'b' : 'w');
    }
    showModal() {
      const go = this.engine.gameOver; if (!go) return;
      document.getElementById('mcard').classList.toggle('sp', !!go.special);
      document.getElementById('mtitle').textContent = !go.winner ? 'Ничья!' : `${go.winner === 'w' ? 'Белые' : 'Чёрные'} победили!`;
      document.getElementById('mreason').textContent = go.reason;
      this.$modal.classList.add('open');
    }
  }

  new App();
})();