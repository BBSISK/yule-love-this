/* Mobile-first interactive 1:1 Chess board played back and forth over WhatsApp links. */
(function () {
  const dataEl = document.getElementById('ylt-chess');
  if (!dataEl) return;
  let state = JSON.parse(dataEl.textContent);
  let pickedFrom = null;
  let pending = null; // { from, to, promo }
  let busy = false;
  let clockTimer = 0;
  let clockBaseAt = performance.now();
  let clockBaseMy = 0;
  let clockBaseOpp = 0;
  let clockBaseAllow = 0;
  let timeoutFired = false;

  const fmtClock = (secs) => {
    const s = Math.max(0, Math.floor(secs || 0));
    if (s >= 3600) {
      return Math.floor(s / 3600) + ':' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    }
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  };
  const clockLocked = () => !!(state.clock && state.status === 'active' && !state.clock.running);

  function syncClockLoop() {
    clearInterval(clockTimer);
    clockTimer = 0;
    const strip = $('#chess-clocks');
    const ready = $('#chess-ready');
    const clk = state.clock;
    if (!clk) {
      if (strip) strip.hidden = true;
      if (ready) ready.hidden = true;
      return;
    }
    clockBaseAt = performance.now();
    clockBaseMy = state.role === 'a' ? clk.remA : clk.remB;
    clockBaseOpp = state.role === 'a' ? clk.remB : clk.remA;
    clockBaseAllow = Math.max(0, clk.allowanceRem != null ? clk.allowanceRem : (clk.allowanceSecs || 0));

    if (strip) strip.hidden = false;
    $('#clock-me-label').textContent = `${state.myName} (You)`;
    $('#clock-opp-label').textContent = state.oppName;

    const paint = () => {
      const elapsed = clk.running && state.status === 'active' ? (performance.now() - clockBaseAt) / 1000 : 0;
      const allowRem = state.isMyTurn ? Math.max(0, clockBaseAllow - elapsed) : 0;
      const charged = state.isMyTurn ? Math.max(0, elapsed - clockBaseAllow) : 0;
      const myRem = Math.max(0, clockBaseMy - charged);
      const oppRem = Math.max(0, clockBaseOpp - (!state.isMyTurn ? elapsed : 0));
      const meEl = $('#clock-me'), oppEl = $('#clock-opp');
      if (meEl) meEl.textContent = fmtClock(myRem);
      if (oppEl) oppEl.textContent = fmtClock(oppRem);
      const meLbl = $('#clock-me-label');
      if (meLbl) {
        meLbl.textContent = (clk.running && state.isMyTurn && allowRem > 0.2)
          ? `${state.myName} · 🎁 Free ${fmtClock(allowRem)}`
          : `${state.myName} (You)`;
      }
      const meBox = $('#clock-me-box'), oppBox = $('#clock-opp-box');
      if (meBox) {
        meBox.classList.toggle('is-running', clk.running && state.isMyTurn && state.status === 'active' && allowRem <= 0.2);
        meBox.classList.toggle('is-low', myRem <= 30 && state.status === 'active' && allowRem <= 0.2);
      }
      if (oppBox) {
        oppBox.classList.toggle('is-running', clk.running && !state.isMyTurn && state.status === 'active');
        oppBox.classList.toggle('is-low', oppRem <= 30 && state.status === 'active');
      }
      // Side sticky countdown panel (beside board on desktop, compact sticky strip on phone)
      const side = $('#chess-side-clock');
      if (side) {
        const showSide = clk.running && state.status === 'active' && !clockLocked();
        side.hidden = !showSide;
        if (strip) strip.hidden = showSide;
        if (showSide) {
          const allowBox = $('#csc-allow-box');
          const allowTime = $('#csc-allow-time');
          const allowLbl = $('#csc-allow-lbl');
          const allowBar = $('#csc-allow-bar');
          const allowTotal = Math.max(0, clk.allowanceSecs || clockBaseAllow || 0);
          if (allowBox) {
            allowBox.hidden = !(state.isMyTurn && allowTotal > 0);
            if (!allowBox.hidden) {
              const inAllow = allowRem > 0.05;
              allowBox.classList.toggle('is-active', inAllow);
              allowBox.classList.toggle('is-spent', !inAllow);
              if (allowLbl) allowLbl.textContent = inAllow ? '🎁 Spillover time' : 'Spillover used';
              if (allowTime) allowTime.textContent = fmtClock(allowRem);
              if (allowBar) allowBar.style.width = `${Math.max(0, Math.min(100, (allowRem / allowTotal) * 100))}%`;
            }
          }
          const sMeBox = $('#csc-me-box');
          const sMeLbl = $('#csc-me-lbl');
          const sMeTime = $('#csc-me-time');
          const sMeBar = $('#csc-me-bar');
          const myTicking = state.isMyTurn && allowRem <= 0.05;
          const myLow = myTicking && myRem <= 30;
          if (sMeBox) {
            sMeBox.classList.toggle('is-active', myTicking && !myLow);
            sMeBox.classList.toggle('is-low', myLow);
            sMeBox.classList.toggle('is-paused', state.isMyTurn && !myTicking);
          }
          if (sMeLbl) sMeLbl.textContent = myTicking ? `${state.myName} · Live` : (state.isMyTurn ? `${state.myName} · Held` : `${state.myName} (You)`);
          if (sMeTime) sMeTime.textContent = fmtClock(myRem);
          if (sMeBar) {
            const base = Math.max(1, clockBaseMy || 1);
            sMeBar.style.width = `${Math.max(0, Math.min(100, (myRem / base) * 100))}%`;
          }
          const sOppLbl = $('#csc-opp-lbl');
          const sOppTime = $('#csc-opp-time');
          if (sOppLbl) sOppLbl.textContent = state.oppName;
          if (sOppTime) sOppTime.textContent = fmtClock(oppRem);
        }
      }
      if (ready) {
        const rTitle = $('#ready-title');
        if (rTitle) rTitle.textContent = `⏱️ ${state.myName}'s turn (${state.myMark} · Move #${state.moveCount + 1})`;
        const sBtn = $('#chess-start-clock');
        if (sBtn) sBtn.textContent = `▶️ Yes, I'm ${state.myName} — Start my clock`;
        $('#ready-my-time').textContent = fmtClock(myRem);
        $('#ready-opp-name').textContent = state.oppName;
        $('#ready-opp-time').textContent = fmtClock(oppRem);
        const allowNote = $('#ready-allowance');
        if (allowNote) {
          const secs = Math.round(clk.allowanceSecs || 0);
          if (secs > 0) {
            allowNote.textContent = `🎁 Free thinking allowance: ${fmtClock(secs)} (your opponent's last charged time). Play inside it and 0:00 is deducted!`;
            allowNote.hidden = false;
          } else {
            allowNote.hidden = true;
          }
        }
        ready.hidden = !(clockLocked() && state.isMyTurn);
      }
      if (clk.running && state.status === 'active' && state.isMyTurn && myRem <= 0 && !timeoutFired && state.timeoutUrl) {
        timeoutFired = true;
        clearInterval(clockTimer);
        fetch(state.timeoutUrl, { method: 'POST' })
          .then((r) => r.json())
          .then((body) => { if (body && body.status) { state = body; renderAll(); } })
          .catch(() => {});
      }
    };
    paint();
    if (clk.running && state.status === 'active') {
      clockTimer = setInterval(paint, 250);
    }
  }

  const GLYPHS = {
    K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
    k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟',
  };
  const FILES = 'abcdefgh';
  const RANKS = '87654321';
  const sqName = (i) => FILES[i % 8] + RANKS[(i / 8) | 0];
  const isMyPiece = (p) => !!p && (state.role === 'a' ? p === p.toUpperCase() : p === p.toLowerCase());

  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  function needsPromo(frm, to) {
    const p = state.board[frm];
    if (!p || p.toLowerCase() !== 'p') return false;
    const r = (to / 8) | 0;
    return (state.role === 'a' && r === 0) || (state.role === 'b' && r === 7);
  }

  function displayBoard() {
    const b = state.board.slice();
    if (pending) {
      const p = b[pending.from];
      const promoPiece = pending.promo ? (state.role === 'a' ? pending.promo.toUpperCase() : pending.promo.toLowerCase()) : p;
      b[pending.from] = '';
      b[pending.to] = promoPiece;
    }
    return b;
  }

  function renderStatus() {
    const pill = $('#chess-status');
    pill.className = 'game-status';
    if (state.status === 'won_' + state.role) {
      pill.classList.add('is-win');
      pill.textContent = (state.clock && state.clock.timeout)
        ? `🏆 Time's up! You won on the clock!`
        : `🏆 Checkmate! You won in ${state.moveCount} moves!`;
    } else if (state.status === 'draw') {
      pill.classList.add('is-draw');
      pill.textContent = `🤝 Stalemate / Draw after ${state.moveCount} moves`;
    } else if (state.status !== 'active') {
      pill.classList.add('is-wait');
      pill.textContent = (state.clock && state.clock.timeout)
        ? `⏱️ Out of time — ${state.oppName} won`
        : `Checkmate — ${state.oppName} won`;
    } else if (state.isMyTurn) {
      pill.classList.add('is-turn');
      pill.textContent = `${state.inCheck ? '⚠️ CHECK · ' : '🟢 '}Your turn (${state.myMark}) · #${state.moveCount + 1}`;
    } else {
      pill.classList.add('is-wait');
      const lm = state.lastMove || {};
      const lastTxt = (lm.by === state.role && lm.san) ? ` · You played ${lm.san} (#${state.moveCount})` : '';
      pill.textContent = state.moveCount === 0
        ? `⏳ Waiting for ${state.oppName} (${state.oppMark}) to make Move #1`
        : `⏳ Waiting for ${state.oppName} (${state.oppMark})${lastTxt}`;
    }
  }

  function renderSeries() {
    const box = $('#chess-series');
    box.textContent = '';
    const s = state.series || { a: 0, b: 0, draw: 0 };
    const myWins = state.role === 'a' ? s.a : s.b;
    const oppWins = state.role === 'a' ? s.b : s.a;
    const mk = (label, val, cls) => {
      const item = el('span', 'gs-item' + (cls ? ' ' + cls : ''));
      item.append(el('span', 'gs-name', label), el('b', 'gs-val', String(val)));
      return item;
    };
    box.append(mk(`${state.myName} (${state.role === 'a' ? '♔' : '♚'})`, myWins, 'is-me'));
    box.append(mk('Draws', s.draw, ''));
    box.append(mk(`${state.oppName} (${state.role === 'a' ? '♚' : '♔'})`, oppWins, ''));
  }

  function renderLast() {
    const box = $('#chess-last');
    const lm = state.lastMove;
    if (!lm) { box.hidden = true; return; }
    const who = lm.by === state.role ? 'You' : state.oppName;
    box.textContent = '';
    if (lm.note) {
      box.append(el('span', 'gl-who', `${who}${lm.san ? ' (' + lm.san + ')' : ''}: `), el('span', 'gl-note', `“${lm.note}”`));
      box.hidden = false;
    } else if (lm.san && lm.by !== state.role) {
      box.append(el('span', 'gl-who', `${state.oppName} played ${lm.san}`));
      box.hidden = false;
    } else {
      box.hidden = true;
    }
  }

  function renderCaptured() {
    const cap = state.captured || { a: [], b: [] };
    const myList = cap[state.role] || [];
    const oppRole = state.role === 'a' ? 'b' : 'a';
    const oppList = cap[oppRole] || [];
    $('#chess-cap-me').textContent = myList.map((p) => GLYPHS[p] || '').join(' ');
    $('#chess-cap-opp').textContent = oppList.map((p) => GLYPHS[p] || '').join(' ');
  }

  function renderLog() {
    const hist = state.history || [];
    const box = $('#chess-log-box');
    if (!hist.length) { box.hidden = true; return; }
    const pairs = [];
    for (let i = 0; i < hist.length; i += 2) {
      pairs.push(`${(i / 2) + 1}. ${hist[i]}${hist[i + 1] ? ' ' + hist[i + 1] : ''}`);
    }
    $('#chess-log').textContent = pairs.join('   ');
    box.hidden = false;
  }

  function renderBoard() {
    const boardEl = $('#chess-board');
    boardEl.textContent = '';
    const board = displayBoard();
    const legalMap = state.legalMoves || {};
    const targets = new Set(pickedFrom !== null ? (legalMap[String(pickedFrom)] || []) : []);
    const lm = state.lastMove || {};
    const myKing = state.role === 'a' ? 'K' : 'k';
    const flipped = state.role === 'b';
    const boardPanel = document.querySelector('.chess-board-panel');
    const capOpp = $('#chess-cap-opp');
    const capMe = $('#chess-cap-me');
    const logBox = $('#chess-log-box');
    const lastBox = $('#chess-last');
    const locked = clockLocked();
    if (boardPanel) boardPanel.hidden = locked;
    if (capOpp) capOpp.hidden = locked;
    if (capMe) capMe.hidden = locked;
    if (logBox && locked) logBox.hidden = true;
    if (lastBox && locked) lastBox.hidden = true;
    if (locked) {
      boardEl.textContent = '';
      const stEl = $('#chess-status');
      if (!state.isMyTurn && stEl) {
        stEl.textContent = `🔒 Board hidden until ${state.oppName} starts their clock (prevents peeking).`;
      }
      return;
    }

    boardEl.classList.toggle('is-waiting', state.status === 'active' && !state.isMyTurn);

    for (let vi = 0; vi < 64; vi++) {
      const idx = flipped ? (63 - vi) : vi;
      const r = (idx / 8) | 0, c = idx % 8;
      const piece = board[idx];
      const cell = el('button', 'chess-sq ' + ((r + c) % 2 === 0 ? 'is-light' : 'is-dark'));
      cell.type = 'button';
      cell.setAttribute('aria-label', `${sqName(idx)}${piece ? ' ' + piece : ''}`);

      if (idx === lm.from || idx === lm.to) cell.classList.add('is-last');
      if (pending && (idx === pending.from || idx === pending.to)) cell.classList.add('is-pending');
      if (pickedFrom === idx) cell.classList.add('is-selected');
      if (targets.has(idx)) cell.classList.add(piece ? 'is-capture' : 'is-target');
      if (state.inCheck && state.isMyTurn && piece === myKing) cell.classList.add('is-check');

      if (piece) {
        const span = el('span', 'chess-pc ' + (piece === piece.toUpperCase() ? 'pc-w' : 'pc-b'), GLYPHS[piece] || '');
        cell.append(span);
      }

      if (vi % 8 === 0) cell.append(el('span', 'sq-rank', RANKS[r]));
      if (vi >= 56) cell.append(el('span', 'sq-file', FILES[c]));

      const canInteract = state.isMyTurn && state.status === 'active' && !busy && !clockLocked();
      if (!canInteract) {
        cell.disabled = true;
      } else {
        cell.addEventListener('click', () => onSquareClick(idx));
      }
      boardEl.append(cell);
    }
    boardEl.classList.toggle('is-waiting', (state.status === 'active' && !state.isMyTurn) || clockLocked());
  }

  function onSquareClick(idx) {
    const errEl = $('#chess-err');
    if (errEl) errEl.textContent = '';
    if (pending) {
      pending = null;
      pickedFrom = null;
      if (isMyPiece(state.board[idx]) && (state.legalMoves[String(idx)] || []).length) {
        pickedFrom = idx;
      }
      renderBoard();
      syncControls();
      return;
    }
    if (pickedFrom !== null) {
      const legal = state.legalMoves[String(pickedFrom)] || [];
      if (legal.includes(idx)) {
        pending = { from: pickedFrom, to: idx, promo: needsPromo(pickedFrom, idx) ? 'q' : null };
        pickedFrom = null;
        renderBoard();
        syncControls();
        return;
      }
    }
    if (pickedFrom === idx) {
      pickedFrom = null;
    } else if (isMyPiece(state.board[idx])) {
      if ((state.legalMoves[String(idx)] || []).length) {
        pickedFrom = idx;
      } else {
        pickedFrom = null;
        if (errEl) errEl.textContent = 'No legal moves for that piece right now.';
      }
    } else {
      pickedFrom = null;
    }
    renderBoard();
    syncControls();
  }

  function syncControls() {
    const ctrl = $('#chess-controls');
    const handoff = $('#chess-handoff');
    const finish = $('#chess-finish');
    const sendBtn = $('#chess-send');
    const undoBtn = $('#chess-undo');
    const promoBox = $('#chess-promo');

    const showPlay = state.isMyTurn && state.status === 'active' && !clockLocked();
    ctrl.hidden = !showPlay;
    if (showPlay) {
      sendBtn.disabled = !pending || busy;
      undoBtn.hidden = !pending;
      promoBox.hidden = !(pending && pending.promo);
      sendBtn.textContent = pending
        ? `Lock in move (1/2): ${sqName(pending.from)} → ${sqName(pending.to)}${pending.promo ? '=' + pending.promo.toUpperCase() : ''}`
        : (pickedFrom !== null ? `Pick destination for ${sqName(pickedFrom)}` : 'Tap a piece to move');
    }

    if (state.shareText && state.oppUrl) {
      handoff.hidden = false;
      const t = $('#ch-handoff-title'), sub = $('#ch-handoff-sub');
      if (state.status !== 'active') {
        t.textContent = state.status === 'draw' ? 'Draw!' : (state.status === 'won_' + state.role ? 'Checkmate! 🏆' : 'Good game!');
        sub.textContent = `Send the final board to ${state.oppName} on WhatsApp.`;
        $('#chess-wa').textContent = 'Send result on WhatsApp';
      } else {
        t.textContent = state.moveCount === 0 ? `Challenge ready for ${state.oppName}!` : `Move saved — now tell ${state.oppName}!`;
        sub.textContent = `${state.oppName} hasn't been notified yet — tap below to send on WhatsApp.`;
        $('#chess-wa').textContent = 'Send move on WhatsApp';
      }
      $('#chess-wa').href = 'https://wa.me/?text=' + encodeURIComponent(state.shareText);
      $('#chess-opp-link').value = state.oppUrl;
      if (window.YLT && YLT.gameHandoff) YLT.gameHandoff.apply(handoff, $('#chess-wa'), state);
    } else {
      handoff.hidden = true;
    }

    finish.hidden = state.status === 'active';
  }

  function renderAll() {
    if (document.body) document.body.classList.add('is-game-theme');
    renderStatus();
    renderSeries();
    syncClockLoop();
    renderLast();
    renderCaptured();
    renderLog();
    renderBoard();
    syncControls();
    if (window.YLT && YLT.gameEnd) YLT.gameEnd.render($('#game-end-host'), state);
    if (window.YLT && YLT.gameActions) YLT.gameActions.renderRestart($('#game-actions-host'), state, (next) => { state = next; renderAll(); });
    if (window.YLT && YLT.gamePush) YLT.gamePush.render($('#game-push-host'), state);
    if (window.YLT && YLT.gameLive) YLT.gameLive.watch(document.querySelector('.game-top'), state, (next) => { state = next; renderAll(); });
  }

  document.querySelectorAll('#chess-promo .chip').forEach((b) => {
    b.addEventListener('click', () => {
      if (!pending || !pending.promo) return;
      pending.promo = b.dataset.promo;
      document.querySelectorAll('#chess-promo .chip').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      renderBoard();
      syncControls();
    });
  });

  $('#chess-undo').addEventListener('click', () => {
    pending = null; pickedFrom = null;
    renderBoard(); syncControls();
  });

  $('#chess-send').addEventListener('click', async () => {
    if (!pending || busy) return;
    busy = true;
    $('#chess-err').textContent = '';
    syncControls();
    try {
      const res = await fetch(state.moveUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: pending.from,
          to: pending.to,
          promotion: pending.promo,
          note: ($('#chess-note').value || '').trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not send move.');
      state = body;
      pending = null; pickedFrom = null;
      $('#chess-note').value = '';
      renderAll();
    } catch (e) {
      $('#chess-err').textContent = e.message;
    } finally {
      busy = false;
      renderBoard();
      syncControls();
    }
  });

  $('#chess-copy').addEventListener('click', async () => {
    if (!state.oppUrl) return;
    try { await navigator.clipboard.writeText(state.oppUrl); } catch (e) { $('#chess-opp-link').select(); document.execCommand('copy'); }
    $('#chess-copy').textContent = 'Copied ✓';
    setTimeout(() => ($('#chess-copy').textContent = 'Copy'), 1500);
  });

  const startClkBtn = $('#chess-start-clock');
  if (startClkBtn) {
    startClkBtn.addEventListener('click', async () => {
      if (!state.startClockUrl) return;
      startClkBtn.disabled = true;
      try {
        const res = await fetch(state.startClockUrl, { method: 'POST' });
        const body = await res.json().catch(() => ({}));
        if (res.ok && body.id) { state = body; renderAll(); }
      } finally {
        startClkBtn.disabled = false;
      }
    });
  }

  $('#chess-rematch').addEventListener('click', async () => {
    const btn = $('#chess-rematch');
    btn.disabled = true;
    $('#chess-rematch-err').textContent = '';
    try {
      const res = await fetch(state.rematchUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not start a rematch.');
      location.href = body.myUrl;
    } catch (e) {
      $('#chess-rematch-err').textContent = e.message;
      btn.disabled = false;
    }
  });

  renderAll();
})();
