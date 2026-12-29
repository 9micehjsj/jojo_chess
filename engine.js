/* Core Chess Engine + DIO, Star Platinum & King Crimson State */
window.ChessEngine = class ChessEngine {
  constructor() { this.reset(); }

  reset() {
    this.board = Array.from({ length: 8 }, () => Array(8).fill(null));
    const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
    for (let c = 0; c < 8; c++) {
      this.board[0][c] = { color: 'b', type: back[c] };
      this.board[1][c] = { color: 'b', type: 'P' };
      this.board[6][c] = { color: 'w', type: 'P' };
      this.board[7][c] = { color: 'w', type: back[c] };
    }
    this.turn = 'w';
    this.castling = { wK: true, wQ: true, bK: true, bQ: true };
    this.enPassant = null;
    this.captured = { w: [], b: [] };
    this.lastMove = null;
    this.history = [];
    this.snapshots = [];
    this.fullMove = 1;
    this.gameOver = null;
    this.glowKingSq = null;

    this.charges = {
      w: { ts: 1, kn: 2, rr: 1, sf: 2, inh: 1, ora: 2, epi: 2, te: 1, chop: 2 },
      b: { ts: 1, kn: 2, rr: 1, sf: 2, inh: 1, ora: 2, epi: 2, te: 1, chop: 2 }
    };

    this.timeStop = null;  // { owner:'w'|'b', left:3 }
    this.timeErase = null; // { owner:'w'|'b', left:2 }
    // Epitaph state machine:
    // phase 'armed': secretly waiting for opponent's move M_opp
    // phase 'counter': Diavolo sees M_opp ghost & makes 1 move FIRST -> then M_opp auto-fires -> then Diavolo moves again!
    this.epitaph = null;   // { owner:'w'|'b', phase:'armed'|'counter', savedMove:null }
    this.knives = [];      // { id, r, c, owner, frozen }
    this._kid = 1;
  }

  loadDemoFor(activeChar) {
    this.reset();
    this.board = Array.from({ length: 8 }, () => Array(8).fill(null));
    this.castling = { wK: false, wQ: false, bK: false, bQ: false };
    this.board[4][3] = { color: 'w', type: 'K' }; // d4
    this.board[3][3] = { color: 'b', type: 'R' }; // d5 (protected by Q c6)
    this.board[4][4] = { color: 'b', type: 'P' }; // e4
    this.board[5][2] = { color: 'b', type: 'N' }; // c3
    this.board[2][2] = { color: 'b', type: 'Q' }; // c6
    this.board[2][5] = { color: 'b', type: 'B' }; // f6
    this.board[6][5] = { color: 'b', type: 'P' }; // f2
    this.board[1][4] = { color: 'b', type: 'K' }; // e7
    this.board[1][3] = { color: 'b', type: 'P' }; // d7
    this.board[1][5] = { color: 'b', type: 'P' }; // f7
    this.board[7][0] = { color: 'w', type: 'R' };
    this.board[6][0] = { color: 'w', type: 'P' };
    if (activeChar === 'kc') {
      // Clear check for comfortable Epitaph/Time Erase test
      this.board[3][3] = null;
      this.board[3][4] = { color: 'b', type: 'R' };
    }
    this.turn = 'w';
  }

  clone() {
    return JSON.parse(JSON.stringify({
      board: this.board, turn: this.turn, castling: this.castling, enPassant: this.enPassant,
      captured: this.captured, lastMove: this.lastMove, history: this.history, fullMove: this.fullMove,
      gameOver: this.gameOver, glowKingSq: this.glowKingSq, charges: this.charges,
      timeStop: this.timeStop, timeErase: this.timeErase, epitaph: this.epitaph,
      knives: this.knives, _kid: this._kid
    }));
  }
  restore(s) { Object.assign(this, JSON.parse(JSON.stringify(s))); }
  inB(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }
  findKing(col, b = this.board) {
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++)
      if (b[r][c]?.color === col && b[r][c]?.type === 'K') return { r, c };
    return null;
  }
  isAtt(r, c, by, b = this.board) {
    const pd = by === 'w' ? 1 : -1;
    for (const dc of [-1, 1]) if (this.inB(r + pd, c + dc) && b[r + pd][c + dc]?.color === by && b[r + pd][c + dc]?.type === 'P') return true;
    for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) if (this.inB(r + dr, c + dc) && b[r + dr][c + dc]?.color === by && b[r + dr][c + dc]?.type === 'N') return true;
    for (const [dr, dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]) { let nr = r + dr, nc = c + dc; while (this.inB(nr, nc)) { const p = b[nr][nc]; if (p) { if (p.color === by && (p.type === 'B' || p.type === 'Q')) return true; break; } nr += dr; nc += dc; } }
    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) { let nr = r + dr, nc = c + dc; while (this.inB(nr, nc)) { const p = b[nr][nc]; if (p) { if (p.color === by && (p.type === 'R' || p.type === 'Q')) return true; break; } nr += dr; nc += dc; } }
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && this.inB(r + dr, c + dc) && b[r + dr][c + dc]?.color === by && b[r + dr][c + dc]?.type === 'K') return true;
    return false;
  }
  inCheck(col, b = this.board) { const k = this.findKing(col, b); return k ? this.isAtt(k.r, k.c, col === 'w' ? 'b' : 'w', b) : false; }

  pieceAttacks(pr, pc, tr, tc) {
    const p = this.board[pr][pc]; if (!p) return false;
    const dr = tr - pr, dc = tc - pc, ar = Math.abs(dr), ac = Math.abs(dc);
    if (p.type === 'P') return dr === (p.color === 'w' ? -1 : 1) && ac === 1;
    if (p.type === 'N') return (ar === 2 && ac === 1) || (ar === 1 && ac === 2);
    if (p.type === 'K') return ar <= 1 && ac <= 1 && (ar || ac);
    if ((p.type === 'B' || p.type === 'Q') && ar === ac && ar > 0) { const sr = Math.sign(dr), sc = Math.sign(dc); for (let i = 1; i < ar; i++) if (this.board[pr + sr * i][pc + sc * i]) return false; return true; }
    if ((p.type === 'R' || p.type === 'Q') && (ar === 0 || ac === 0) && (ar || ac)) { const sr = Math.sign(dr), sc = Math.sign(dc), st = Math.max(ar, ac); for (let i = 1; i < st; i++) if (this.board[pr + sr * i][pc + sc * i]) return false; return true; }
    return false;
  }

  getRangeTargets(col, minR, maxR, checkOnly = false) {
    const k = this.findKing(col); if (!k) return [];
    const opp = col === 'w' ? 'b' : 'w', chk = checkOnly && this.inCheck(col), out = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const p = this.board[r][c]; if (!p || p.color !== opp) continue;
      const d = Math.max(Math.abs(r - k.r), Math.abs(c - k.c));
      if (d < minR || d > maxR) continue;
      if (chk && !this.pieceAttacks(r, c, k.r, k.c)) continue;
      out.push({ r, c });
    }
    return out;
  }

  pseudo(r, c, b = this.board) {
    const p = b[r][c]; if (!p) return [];
    const opp = p.color === 'w' ? 'b' : 'w', o = [];
    if (p.type === 'P') {
      const d = p.color === 'w' ? -1 : 1, sr = p.color === 'w' ? 6 : 1, pr = p.color === 'w' ? 0 : 7;
      if (this.inB(r + d, c) && !b[r + d][c]) {
        if (r + d === pr) ['Q','R','B','N'].forEach(t => o.push({ from:[r,c], to:[r+d,c], promo:t }));
        else { o.push({ from:[r,c], to:[r+d,c] }); if (r === sr && !b[r + d*2][c]) o.push({ from:[r,c], to:[r+d*2,c], dbl:true }); }
      }
      for (const dc of [-1, 1]) {
        const nc = c + dc; if (!this.inB(r + d, nc)) continue;
        if (b[r + d][nc]?.color === opp) {
          if (r + d === pr) ['Q','R','B','N'].forEach(t => o.push({ from:[r,c], to:[r+d,nc], cap:true, promo:t }));
          else o.push({ from:[r,c], to:[r+d,nc], cap:true });
        } else if (this.enPassant?.r === r + d && this.enPassant?.c === nc) {
          o.push({ from:[r,c], to:[r+d,nc], cap:true, ep:true });
        }
      }
    } else if (p.type === 'N') {
      for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]])
        if (this.inB(r+dr, c+dc) && (!b[r+dr][c+dc] || b[r+dr][c+dc].color === opp))
          o.push({ from:[r,c], to:[r+dr,c+dc], cap:!!b[r+dr][c+dc] });
    } else if ('BRQ'.includes(p.type)) {
      const dirs = [];
      if ('BQ'.includes(p.type)) dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
      if ('RQ'.includes(p.type)) dirs.push([-1,0],[1,0],[0,-1],[0,1]);
      for (const [dr, dc] of dirs) {
        let nr = r + dr, nc = c + dc;
        while (this.inB(nr, nc)) {
          if (!b[nr][nc]) o.push({ from:[r,c], to:[nr,nc] });
          else { if (b[nr][nc].color === opp) o.push({ from:[r,c], to:[nr,nc], cap:true }); break; }
          nr += dr; nc += dc;
        }
      }
    } else if (p.type === 'K') {
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++)
        if ((dr || dc) && this.inB(r+dr, c+dc) && (!b[r+dr][c+dc] || b[r+dr][c+dc].color === opp))
          o.push({ from:[r,c], to:[r+dr,c+dc], cap:!!b[r+dr][c+dc] });
      const hr = p.color === 'w' ? 7 : 0;
      if (r === hr && c === 4 && !this.isAtt(hr, 4, opp, b)) {
        if ((p.color==='w'?this.castling.wK:this.castling.bK) && b[hr][7]?.type==='R' && !b[hr][5] && !b[hr][6] && !this.isAtt(hr,5,opp,b) && !this.isAtt(hr,6,opp,b))
          o.push({ from:[r,c], to:[hr,6], castle:'K' });
        if ((p.color==='w'?this.castling.wQ:this.castling.bQ) && b[hr][0]?.type==='R' && !b[hr][1] && !b[hr][2] && !b[hr][3] && !this.isAtt(hr,3,opp,b) && !this.isAtt(hr,2,opp,b))
          o.push({ from:[r,c], to:[hr,2], castle:'Q' });
      }
    }
    return o;
  }

  _app(b, m) {
    const p = b[m.from[0]][m.from[1]]; b[m.from[0]][m.from[1]] = null;
    if (m.ep) b[p.color === 'w' ? m.to[0] + 1 : m.to[0] - 1][m.to[1]] = null;
    if (m.castle === 'K') { b[m.to[0]][5] = b[m.to[0]][7]; b[m.to[0]][7] = null; }
    if (m.castle === 'Q') { b[m.to[0]][3] = b[m.to[0]][0]; b[m.to[0]][0] = null; }
    b[m.to[0]][m.to[1]] = m.promo ? { color: p.color, type: m.promo } : p;
  }

  legalFor(r, c) {
    const p = this.board[r][c]; if (!p || p.color !== this.turn || this.gameOver) return [];
    return this.pseudo(r, c).filter(m => {
      const b = this.board.map(rw => rw.map(x => x ? { ...x } : null));
      this._app(b, m);
      return !this.inCheck(p.color, b);
    });
  }

  allLegal(col = this.turn) {
    const s = this.turn; this.turn = col; const a = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++)
      if (this.board[r][c]?.color === col) a.push(...this.legalFor(r, c));
    this.turn = s; return a;
  }

  destroyPieceAt(r, c, killer, reason = 'Фигура уничтожена!') {
    const p = this.board[r][c]; if (!p) return null;
    this.board[r][c] = null;
    this.knives = this.knives.filter(k => !(k.r === r && k.c === c));
    this.captured[p.color === killer ? (killer === 'w' ? 'b' : 'w') : killer].push(p.type);
    if (r===7&&c===0) this.castling.wQ=false; if (r===7&&c===7) this.castling.wK=false;
    if (r===0&&c===0) this.castling.bQ=false; if (r===0&&c===7) this.castling.bK=false;
    if (p.type === 'K') this.gameOver = { winner: killer, reason, special: true };
    return p;
  }

  makeMove(m, forceFate = false) {
    this.snapshots.push(this.clone());
    this.glowKingSq = null;
    const p = this.board[m.from[0]][m.from[1]], opp = p.color === 'w' ? 'b' : 'w';
    const cap = m.ep ? this.board[p.color === 'w' ? m.to[0] + 1 : m.to[0] - 1][m.to[1]] : this.board[m.to[0]][m.to[1]];
    this.knives = this.knives.filter(k => !(k.r === m.to[0] && k.c === m.to[1]));
    if (p.type === 'K') { this.castling[p.color === 'w' ? 'wK' : 'bK'] = false; this.castling[p.color === 'w' ? 'wQ' : 'bQ'] = false; }
    const uR = (r, c) => { if (r===7&&c===0) this.castling.wQ=false; if (r===7&&c===7) this.castling.wK=false; if (r===0&&c===0) this.castling.bQ=false; if (r===0&&c===7) this.castling.bK=false; };
    uR(m.from[0], m.from[1]); uR(m.to[0], m.to[1]);

    this._app(this.board, m);
    if (cap) this.captured[p.color].push(cap.type);
    this.enPassant = m.dbl ? { r: (m.from[0] + m.to[0]) / 2, c: m.from[1] } : null;
    this.lastMove = { from: m.from, to: m.to };

    const knifeEvents = [], kept = [];
    for (const kn of this.knives) {
      if (!kn.frozen && kn.owner !== p.color) knifeEvents.push({ id: kn.id, r: kn.r, c: kn.c, owner: kn.owner, hit: !(m.from[0] === kn.r && m.from[1] === kn.c) });
      else kept.push(kn);
    }
    this.knives = kept;

    const inTS = !forceFate && this.timeStop && this.timeStop.owner === p.color;
    const inTE = !forceFate && this.timeErase && this.timeErase.owner === p.color;
    if (inTS) this.timeStop.left--;
    else if (inTE) this.timeErase.left--;
    else { if (this.turn === 'b') this.fullMove++; this.turn = opp; }

    const dst = window.ASSETS.FILES[m.to[1]] + (8 - m.to[0]);
    const san = m.castle==='K'?'O-O':m.castle==='Q'?'O-O-O':(p.type==='P'?(cap?window.ASSETS.FILES[m.from[1]]+'x':'')+dst+(m.promo?'='+m.promo:''):p.type+(cap?'x':'')+dst);
    this.history.push({ san: forceFate ? `⟐ ${san}` : san, sk: inTS || inTE || forceFate });

    return {
      cap: !!cap, capturedPiece: cap ? { ...cap } : null,
      movingType: p.type, movingColor: p.color,
      knifeEvents,
      endTS: inTS && this.timeStop.left <= 0,
      endTE: inTE && this.timeErase.left <= 0
    };
  }

  // Check if a saved Epitaph move is still legal/executable after Diavolo's counter-move
  canExecuteFateMove(m, moverColor) {
    if (!m) return false;
    const p = this.board[m.from[0]][m.from[1]];
    if (!p || p.color !== moverColor) return false;
    const saved = this.turn; this.turn = moverColor;
    const ok = this.pseudo(m.from[0], m.from[1]).some(x => x.to[0] === m.to[0] && x.to[1] === m.to[1]);
    this.turn = saved;
    return ok;
  }

  finalizeTurnCheck() {
    if (this.gameOver) return false;
    const chk = this.inCheck(this.turn), mv = this.allLegal(this.turn);
    if (!mv.length) this.gameOver = chk ? { winner: this.turn === 'w' ? 'b' : 'w', reason: 'Мат' } : { winner: null, reason: 'Пат (ничья)' };
    return chk;
  }

  matDiff() {
    let w = 0, b = 0;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const p = this.board[r][c]; if (!p) continue;
      if (p.color === 'w') w += window.ASSETS.VALS[p.type]; else b += window.ASSETS.VALS[p.type];
    }
    return w - b;
  }
  undo() { if (!this.snapshots.length) return false; this.restore(this.snapshots.pop()); return true; }
};