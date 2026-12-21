/* Visual 1:1 Connect Four played back and forth via WhatsApp links. */
(function () {
  const dataEl = document.getElementById('ylt-c4');
  if (!dataEl) return;
  let state = JSON.parse(dataEl.textContent);
  let selectedCol = null;
  let busy = false;
  const ROWS = 6, COLS = 7;

  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  function dropRow(board, col) {
    for (let r = ROWS - 1; r >= 0; r--) {
      if (!board[r * COLS + col]) return r;
    }
    return -1;
  }

  function renderStatus() {
    const pill = $('#c4-status');
    pill.className = 'game-status';
    if (state.status === 'won_' + state.role) {
      pill.classList.add('is-win');
      pill.textContent = `🎉 Four in a row! You won!`;
    } else if (state.status === 'draw') {
      pill.classList.add('is-draw');
      pill.textContent = `🤝 Board full — Draw!`;
    } else if (state.status !== 'active') {
      pill.classList.add('is-wait');
      pill.textContent = `${state.oppName} got 4 in a row`;
    } else if (state.isMyTurn) {
      pill.classList.add('is-turn');
      pill.textContent = `🟢 Your turn (${state.myMark}) · Move #${state.moveCount + 1}`;
    } else {
      pill.classList.add('is-wait');
      pill.textContent = state.moveCount === 0
        ? `⏳ Waiting for ${state.oppName} (${state.oppMark}) to make Move #1`
        : `⏳ Waiting for ${state.oppName} (${state.oppMark})`;
    }
  }

  function renderSeries() {
    const box = $('#c4-series');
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
    const box = $('#c4-last');
    const lm = state.lastMove;
    if (!lm) { box.hidden = true; return; }
    const who = lm.by === state.role ? 'You' : state.oppName;
    box.textContent = '';
    if (lm.note) {
      box.append(el('span', 'gl-who', `${who}: `), el('span', 'gl-note', `“${lm.note}”`));
      box.hidden = false;
    } else if (lm.col != null && lm.by !== state.role && state.status === 'active') {
      box.append(el('span', 'gl-who', `${state.oppName} dropped in column ${lm.col + 1}. Your turn!`));
      box.hidden = false;
    } else {
      box.hidden = true;
    }
  }

  function renderBoard() {
    const arrows = $('#c4-arrows');
    const boardEl = $('#c4-board');
    arrows.textContent = '';
    boardEl.textContent = '';

    const canPlay = state.isMyTurn && state.status === 'active' && !busy;
    const winSet = new Set(state.winLine || []);
    const lastIdx = state.lastMove && state.lastMove.idx != null ? state.lastMove.idx : -1;
    const previewIdx = (canPlay && selectedCol !== null) ? (dropRow(state.board, selectedCol) * COLS + selectedCol) : -1;

    boardEl.classList.toggle('is-waiting', state.status === 'active' && !state.isMyTurn);

    for (let c = 0; c < COLS; c++) {
      const a = el('span', 'c4-arrow' + (selectedCol === c ? ' is-sel' : ''), selectedCol === c ? '▼' : '');
      arrows.append(a);
    }

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const idx = r * COLS + c;
        const val = state.board[idx];
        const btn = el('button', 'c4-slot');
        btn.type = 'button';
        btn.setAttribute('aria-label', `Column ${c + 1}`);
        if (winSet.has(idx)) btn.classList.add('is-win');
        if (idx === lastIdx) btn.classList.add('is-last');

        const disc = el('span', 'c4-disc');
        if (val) {
          disc.classList.add(val === 'a' ? 'is-y' : 'is-r');
          if (idx === lastIdx) disc.classList.add('is-drop');
        } else if (idx === previewIdx) {
          disc.classList.add(state.role === 'a' ? 'is-y' : 'is-r', 'is-preview', 'is-drop');
        }
        btn.append(disc);

        if (!canPlay || dropRow(state.board, c) < 0) {
          btn.disabled = true;
        } else {
          btn.addEventListener('click', () => {
            selectedCol = selectedCol === c ? null : c;
            renderBoard();
            syncControls();
          });
        }
        boardEl.append(btn);
      }
    }
  }

  function syncControls() {
    const ctrl = $('#c4-controls');
    const handoff = $('#c4-handoff');
    const finish = $('#c4-finish');
    const sendBtn = $('#c4-send');
    const showPlay = state.isMyTurn && state.status === 'active';
    ctrl.hidden = !showPlay;
    if (showPlay) {
      sendBtn.disabled = selectedCol === null || busy;
      sendBtn.textContent = selectedCol === null ? 'Tap a column to drop a disc' : `Lock in ${state.myMark} col ${selectedCol + 1} (1/2)`;
    }

    if (state.shareText && state.oppUrl) {
      handoff.hidden = false;
      const t = $('#c4-handoff-title'), sub = $('#c4-handoff-sub');
      if (state.status !== 'active') {
        t.textContent = state.status === 'draw' ? 'Draw!' : (state.status === 'won_' + state.role ? 'Four in a row! 🎉' : 'Good game!');
        sub.textContent = `Send the final board to ${state.oppName} on WhatsApp.`;
        $('#c4-wa').textContent = 'Send result on WhatsApp';
      } else {
        t.textContent = `Move saved — now tell ${state.oppName}!`;
        sub.textContent = `${state.oppName} hasn't been notified yet — tap below to send on WhatsApp.`;
        $('#c4-wa').textContent = 'Send move on WhatsApp';
      }
      $('#c4-wa').href = 'https://wa.me/?text=' + encodeURIComponent(state.shareText);
      $('#c4-opp-link').value = state.oppUrl;
      if (window.YLT && YLT.gameHandoff) YLT.gameHandoff.apply(handoff, $('#c4-wa'), state);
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
    renderBoard();
    syncControls();
    if (window.YLT && YLT.gameEnd) YLT.gameEnd.render($('#game-end-host'), state);
    if (window.YLT && YLT.gameActions) YLT.gameActions.renderRestart($('#game-actions-host'), state, (next) => { state = next; renderAll(); });
    if (window.YLT && YLT.gamePush) YLT.gamePush.render($('#game-push-host'), state);
    if (window.YLT && YLT.gameLive) YLT.gameLive.watch(document.querySelector('.game-top'), state, (next) => { state = next; renderAll(); });
  }

  $('#c4-send').addEventListener('click', async () => {
    if (selectedCol === null || busy) return;
    busy = true; $('#c4-err').textContent = ''; syncControls();
    try {
      const res = await fetch(state.moveUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ col: selectedCol, note: ($('#c4-note').value || '').trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not drop disc.');
      state = body; selectedCol = null; $('#c4-note').value = '';
      renderAll();
    } catch (e) {
      $('#c4-err').textContent = e.message;
    } finally {
      busy = false; renderBoard(); syncControls();
    }
  });

  $('#c4-copy').addEventListener('click', async () => {
    if (!state.oppUrl) return;
    try { await navigator.clipboard.writeText(state.oppUrl); } catch (e) { $('#c4-opp-link').select(); document.execCommand('copy'); }
    $('#c4-copy').textContent = 'Copied ✓';
    setTimeout(() => ($('#c4-copy').textContent = 'Copy'), 1500);
  });

  $('#c4-rematch').addEventListener('click', async () => {
    const btn = $('#c4-rematch'); btn.disabled = true; $('#c4-rematch-err').textContent = '';
    try {
      const res = await fetch(state.rematchUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not start a rematch.');
      location.href = body.myUrl;
    } catch (e) {
      $('#c4-rematch-err').textContent = e.message; btn.disabled = false;
    }
  });

  renderAll();
})();
