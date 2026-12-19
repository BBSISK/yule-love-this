/* Mobile-first interactive 1:1 Chess board played back and forth over WhatsApp links. */
(function () {
  const dataEl = document.getElementById('ylt-chess');
  if (!dataEl) return;
  let state = JSON.parse(dataEl.textContent);
  let pickedFrom = null;
  let pending = null; // { from, to, promo }
  let busy = false;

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
      pill.textContent = `🏆 Checkmate! You won in ${state.moveCount} moves!`;
    } else if (state.status === 'draw') {
      pill.classList.add('is-draw');
      pill.textContent = `🤝 Stalemate / Draw after ${state.moveCount} moves`;
    } else if (state.status !== 'active') {
      pill.classList.add('is-wait');
      pill.textContent = `Checkmate — ${state.oppName} won`;
    } else if (state.isMyTurn) {
      pill.classList.add('is-turn');
      pill.textContent = `${state.inCheck ? '⚠️ CHECK · ' : '🟢 '}Your turn (${state.myMark}) · #${state.moveCount + 1}`;
    } else {
      pill.classList.add('is-wait');
      pill.textContent = state.moveCount === 0
        ? `⏳ Waiting for ${state.oppName} (${state.oppMark}) to make Move #1`
        : `⏳ Waiting for ${state.oppName} (${state.oppMark})`;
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

      const canInteract = state.isMyTurn && state.status === 'active' && !busy;
      if (!canInteract) {
        cell.disabled = true;
      } else {
        cell.addEventListener('click', () => onSquareClick(idx));
      }
      boardEl.append(cell);
    }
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

    const showPlay = state.isMyTurn && state.status === 'active';
    ctrl.hidden = !showPlay;
    if (showPlay) {
      sendBtn.disabled = !pending || busy;
      undoBtn.hidden = !pending;
      promoBox.hidden = !(pending && pending.promo);
      sendBtn.textContent = pending
        ? `Send move: ${sqName(pending.from)} → ${sqName(pending.to)}${pending.promo ? '=' + pending.promo.toUpperCase() : ''}`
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
        t.textContent = state.moveCount === 0 ? 'Challenge ready!' : 'Move sent!';
        sub.textContent = `Tap below to send your move to ${state.oppName} on WhatsApp.`;
        $('#chess-wa').textContent = 'Send move on WhatsApp';
      }
      $('#chess-wa').href = 'https://wa.me/?text=' + encodeURIComponent(state.shareText);
      $('#chess-opp-link').value = state.oppUrl;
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
    renderLog();
    renderBoard();
    syncControls();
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
