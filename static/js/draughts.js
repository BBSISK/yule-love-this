/* Mobile-first interactive 1:1 English Draughts / Checkers played back and forth on WhatsApp. */
(function () {
  const dataEl = document.getElementById('ylt-dr');
  if (!dataEl) return;
  let state = JSON.parse(dataEl.textContent);
  let pickedFrom = state.chainFrom != null ? state.chainFrom : null;
  let pending = null; // { from, to }
  let busy = false;

  const isMyPiece = (p) => !!p && (state.role === 'a' ? (p === 'w' || p === 'W') : (p === 'r' || p === 'R'));
  const isKing = (p) => p === 'W' || p === 'R';
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  function displayBoard() {
    const b = state.board.slice();
    if (pending) {
      const p = b[pending.from];
      const r0 = (pending.from / 8) | 0, c0 = pending.from % 8;
      const r1 = (pending.to / 8) | 0, c1 = pending.to % 8;
      b[pending.from] = '';
      if (Math.abs(r1 - r0) === 2 && Math.abs(c1 - c0) === 2) {
        const mr = (r0 + r1) >> 1, mc = (c0 + c1) >> 1;
        b[mr * 8 + mc] = '';
      }
      b[pending.to] = p;
    }
    return b;
  }

  function renderStatus() {
    const pill = $('#dr-status');
    pill.className = 'game-status';
    if (state.status === 'won_' + state.role) {
      pill.classList.add('is-win');
      pill.textContent = `🏆 You won Draughts in ${state.moveCount} moves!`;
    } else if (state.status !== 'active') {
      pill.classList.add('is-wait');
      pill.textContent = `${state.oppName} won in ${state.moveCount} moves`;
    } else if (state.isMyTurn) {
      pill.classList.add('is-turn');
      if (state.chainFrom != null) pill.textContent = `🔥 Multi-jump! Keep jumping with that piece`;
      else if (state.mustJump) pill.textContent = `⚡ Capture available! (${state.myMark})`;
      else pill.textContent = `🟢 Your turn (${state.myMark}) · #${state.moveCount + 1}`;
    } else {
      pill.classList.add('is-wait');
      pill.textContent = state.moveCount === 0
        ? `⏳ Waiting for ${state.oppName} (${state.oppMark}) to make Move #1`
        : `⏳ Waiting for ${state.oppName} (${state.oppMark})`;
    }
  }

  function renderSeries() {
    const box = $('#dr-series');
    box.textContent = '';
    const s = state.series || { a: 0, b: 0, draw: 0 };
    const myWins = state.role === 'a' ? s.a : s.b;
    const oppWins = state.role === 'a' ? s.b : s.a;
    const mk = (label, val, cls) => {
      const item = el('span', 'gs-item' + (cls ? ' ' + cls : ''));
      item.append(el('span', 'gs-name', label), el('b', 'gs-val', String(val)));
      return item;
    };
    box.append(mk(`${state.myName} (${state.role === 'a' ? '🟡' : '🔴'})`, myWins, 'is-me'));
    box.append(mk('Draws', s.draw, ''));
    box.append(mk(`${state.oppName} (${state.role === 'a' ? '🔴' : '🟡'})`, oppWins, ''));
  }

  function renderLast() {
    const box = $('#dr-last');
    const lm = state.lastMove;
    if (!lm) { box.hidden = true; return; }
    const who = lm.by === state.role ? 'You' : state.oppName;
    box.textContent = '';
    if (lm.note) {
      box.append(el('span', 'gl-who', `${who}: `), el('span', 'gl-note', `“${lm.note}”`));
      box.hidden = false;
    } else if (lm.cap && lm.by !== state.role && state.status === 'active') {
      box.append(el('span', 'gl-who', `${state.oppName} captured a piece! Your turn.`));
      box.hidden = false;
    } else if (lm.crowned && lm.by !== state.role && state.status === 'active') {
      box.append(el('span', 'gl-who', `${state.oppName} got crowned! Your turn.`));
      box.hidden = false;
    } else if (state.status === 'active') {
      box.append(el('span', 'gl-who', lm.by === state.role ? `You played Move #${state.moveCount} · Waiting for ${state.oppName}.` : `${state.oppName} played Move #${state.moveCount} · Your turn.`));
      box.hidden = false;
    } else {
      box.hidden = true;
    }
  }

  function renderCaptured() {
    const cap = state.captured || { a: 0, b: 0 };
    const mine = cap[state.role] || 0;
    const oppRole = state.role === 'a' ? 'b' : 'a';
    const theirs = cap[oppRole] || 0;
    $('#dr-cap-row').textContent = `Captured — You: ${mine} · ${state.oppName}: ${theirs}`;
  }

  function renderBoard() {
    const boardEl = $('#dr-board');
    boardEl.textContent = '';
    const board = displayBoard();
    const legalMap = state.legalMoves || {};
    const targets = new Set(pickedFrom !== null ? (legalMap[String(pickedFrom)] || []) : []);
    const lm = state.lastMove || {};
    const flipped = state.role === 'b';
    const canInteract = state.isMyTurn && state.status === 'active' && !busy;
    boardEl.classList.toggle('is-waiting', state.status === 'active' && !state.isMyTurn);

    for (let vi = 0; vi < 64; vi++) {
      const idx = flipped ? (63 - vi) : vi;
      const r = (idx / 8) | 0, c = idx % 8;
      const dark = (r + c) % 2 === 1;
      const piece = board[idx];
      const cell = el('button', 'chess-sq ' + (dark ? 'dr-dark' : 'dr-light'));
      cell.type = 'button';
      cell.setAttribute('aria-label', `Row ${r + 1}, Col ${c + 1}`);

      if (idx === lm.from || idx === lm.to) cell.classList.add('is-last');
      if (pending && (idx === pending.from || idx === pending.to)) cell.classList.add('is-pending');
      if (pickedFrom === idx) cell.classList.add('is-selected');
      if (targets.has(idx)) cell.classList.add('is-target');

      if (piece) {
        const disc = el('span', 'dr-piece ' + ((piece === 'w' || piece === 'W') ? 'dr-gold' : 'dr-red'));
        if (isKing(piece)) disc.textContent = '♛';
        cell.append(disc);
      }

      if (!canInteract || !dark) cell.disabled = true;
      else cell.addEventListener('click', () => onSquareClick(idx));
      boardEl.append(cell);
    }
  }

  function onSquareClick(idx) {
    const errEl = $('#dr-err');
    if (errEl) errEl.textContent = '';
    const legalMap = state.legalMoves || {};
    if (pending) {
      pending = null;
      pickedFrom = state.chainFrom != null ? state.chainFrom : null;
      if (state.chainFrom == null && isMyPiece(state.board[idx]) && (legalMap[String(idx)] || []).length) {
        pickedFrom = idx;
      }
      renderBoard(); syncControls();
      return;
    }
    if (pickedFrom !== null) {
      const legal = legalMap[String(pickedFrom)] || [];
      if (legal.includes(idx)) {
        pending = { from: pickedFrom, to: idx };
        pickedFrom = null;
        renderBoard(); syncControls();
        return;
      }
    }
    if (state.chainFrom != null) {
      pickedFrom = state.chainFrom;
      if (errEl) errEl.textContent = 'Continue jumping with the highlighted piece.';
    } else if (pickedFrom === idx) {
      pickedFrom = null;
    } else if (isMyPiece(state.board[idx])) {
      if ((legalMap[String(idx)] || []).length) pickedFrom = idx;
      else {
        pickedFrom = null;
        if (errEl) errEl.textContent = state.mustJump ? 'You have a capture jump — pick a piece that can jump!' : 'No legal moves for that piece right now.';
      }
    } else {
      pickedFrom = null;
    }
    renderBoard(); syncControls();
  }

  function syncControls() {
    const ctrl = $('#dr-controls');
    const handoff = $('#dr-handoff');
    const finish = $('#dr-finish');
    const sendBtn = $('#dr-send');
    const undoBtn = $('#dr-undo');

    const showPlay = state.isMyTurn && state.status === 'active';
    ctrl.hidden = !showPlay;
    if (showPlay) {
      sendBtn.disabled = !pending || busy;
      undoBtn.hidden = !pending;
      sendBtn.textContent = pending ? 'Lock in move (1/2)' : (pickedFrom !== null ? 'Pick destination square' : (state.mustJump ? 'Tap the jumping piece' : 'Tap a piece to move'));
    }

    if (state.shareText && state.oppUrl) {
      handoff.hidden = false;
      const t = $('#dr-handoff-title'), sub = $('#dr-handoff-sub');
      if (state.status !== 'active') {
        t.textContent = state.status === 'won_' + state.role ? 'Victory! 🏆' : 'Good game!';
        sub.textContent = `Send the final board to ${state.oppName} on WhatsApp.`;
        $('#dr-wa').textContent = 'Send result on WhatsApp';
      } else {
        t.textContent = `Move saved — now tell ${state.oppName}!`;
        sub.textContent = `${state.oppName} hasn't been notified yet — tap below to send on WhatsApp.`;
        $('#dr-wa').textContent = 'Send move on WhatsApp';
      }
      $('#dr-wa').href = 'https://wa.me/?text=' + encodeURIComponent(state.shareText);
      $('#dr-opp-link').value = state.oppUrl;
      if (window.YLT && YLT.gameHandoff) YLT.gameHandoff.apply(handoff, $('#dr-wa'), state);
    } else {
      handoff.hidden = true;
    }

    finish.hidden = state.status === 'active';
  }

  function renderAll() {
    if (document.body) document.body.classList.add('is-game-theme');
    renderStatus();
    renderSeries();
    renderLast();
    renderCaptured();
    renderBoard();
    syncControls();
    if (window.YLT && YLT.gameEnd) YLT.gameEnd.render($('#game-end-host'), state);
    if (window.YLT && YLT.gameActions) YLT.gameActions.renderRestart($('#game-actions-host'), state, (next) => { state = next; renderAll(); });
    if (window.YLT && YLT.gamePush) YLT.gamePush.render($('#game-push-host'), state);
    if (window.YLT && YLT.gameLive) YLT.gameLive.watch(document.querySelector('.game-top'), state, (next) => { state = next; renderAll(); });
  }

  $('#dr-undo').addEventListener('click', () => {
    pending = null;
    pickedFrom = state.chainFrom != null ? state.chainFrom : null;
    renderBoard(); syncControls();
  });

  $('#dr-send').addEventListener('click', async () => {
    if (!pending || busy) return;
    busy = true; $('#dr-err').textContent = ''; syncControls();
    try {
      const res = await fetch(state.moveUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: pending.from, to: pending.to, note: ($('#dr-note').value || '').trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not send move.');
      state = body; pending = null;
      pickedFrom = state.chainFrom != null ? state.chainFrom : null;
      $('#dr-note').value = '';
      renderAll();
    } catch (e) {
      $('#dr-err').textContent = e.message;
    } finally {
      busy = false; renderBoard(); syncControls();
    }
  });

  $('#dr-copy').addEventListener('click', async () => {
    if (!state.oppUrl) return;
    try { await navigator.clipboard.writeText(state.oppUrl); } catch (e) { $('#dr-opp-link').select(); document.execCommand('copy'); }
    $('#dr-copy').textContent = 'Copied ✓';
    setTimeout(() => ($('#dr-copy').textContent = 'Copy'), 1500);
  });

  $('#dr-rematch').addEventListener('click', async () => {
    const btn = $('#dr-rematch'); btn.disabled = true; $('#dr-rematch-err').textContent = '';
    try {
      const res = await fetch(state.rematchUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not start a rematch.');
      location.href = body.myUrl;
    } catch (e) {
      $('#dr-rematch-err').textContent = e.message; btn.disabled = false;
    }
  });

  renderAll();
})();
