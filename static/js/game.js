/* Interactive 1:1 X's & O's game page played back and forth over WhatsApp links. */
(function () {
  const dataEl = document.getElementById('ylt-game');
  if (!dataEl) return;
  let state = JSON.parse(dataEl.textContent);
  let selected = null;
  let busy = false;

  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  function makeMarkSvg(mark) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('class', 'ttt-mark ' + (mark === 'X' ? 'ttt-x' : 'ttt-o'));
    svg.setAttribute('aria-hidden', 'true');
    if (mark === 'X') {
      [[22, 22, 78, 78], [78, 22, 22, 78]].forEach(([x1, y1, x2, y2], idx) => {
        const ln = document.createElementNS(ns, 'line');
        ln.setAttribute('x1', x1); ln.setAttribute('y1', y1);
        ln.setAttribute('x2', x2); ln.setAttribute('y2', y2);
        ln.style.animationDelay = idx === 1 ? '0.12s' : '0s';
        svg.append(ln);
      });
    } else {
      const c = document.createElementNS(ns, 'circle');
      c.setAttribute('cx', '50'); c.setAttribute('cy', '50'); c.setAttribute('r', '29');
      svg.append(c);
    }
    return svg;
  }

  function renderStatus() {
    const pill = $('#game-status');
    pill.className = 'game-status';
    if (state.status === 'won_' + state.role) {
      pill.classList.add('is-win');
      pill.textContent = `🎉 You won in ${state.moveCount} moves!`;
    } else if (state.status === 'draw') {
      pill.classList.add('is-draw');
      pill.textContent = `🤝 Draw after ${state.moveCount} moves!`;
    } else if (state.status !== 'active') {
      pill.classList.add('is-wait');
      pill.textContent = `${state.oppName} won in ${state.moveCount} moves`;
    } else if (state.isMyTurn) {
      pill.classList.add('is-turn');
      pill.textContent = `🟢 Your turn (${state.myMark}) · Move #${state.moveCount + 1}`;
    } else {
      pill.classList.add('is-wait');
      pill.textContent = `⏳ Waiting for ${state.oppName} (${state.oppMark})`;
    }
  }

  function renderSeries() {
    const box = $('#game-series');
    box.textContent = '';
    const s = state.series || { a: 0, b: 0, draw: 0, total: 1 };
    const myWins = state.role === 'a' ? s.a : s.b;
    const oppWins = state.role === 'a' ? s.b : s.a;
    const mk = (label, val, cls) => {
      const item = el('span', 'gs-item' + (cls ? ' ' + cls : ''));
      item.append(el('span', 'gs-name', label), el('b', 'gs-val', String(val)));
      return item;
    };
    box.append(mk(`${state.myName} (${state.myMark})`, myWins, 'is-me'));
    box.append(mk('Draws', s.draw, ''));
    box.append(mk(`${state.oppName} (${state.oppMark})`, oppWins, ''));
  }

  function renderLastMove() {
    const box = $('#game-last');
    const lm = state.lastMove;
    if (!lm) { box.hidden = true; return; }
    const who = lm.by === state.role ? 'You' : state.oppName;
    box.textContent = '';
    if (lm.note) {
      box.append(el('span', 'gl-who', `${who}: `), el('span', 'gl-note', `“${lm.note}”`));
      box.hidden = false;
    } else if (lm.idx != null && lm.by !== state.role && state.status === 'active') {
      box.append(el('span', 'gl-who', `${state.oppName} just played square ${lm.idx + 1}. Your turn!`));
      box.hidden = false;
    } else {
      box.hidden = true;
    }
  }

  function renderBoard() {
    const boardEl = $('#ttt-board');
    boardEl.textContent = '';
    const winSet = new Set(state.winLine || []);
    const lastIdx = state.lastMove && state.lastMove.idx != null ? state.lastMove.idx : -1;

    state.board.forEach((cell, i) => {
      const btn = el('button', 'ttt-cell');
      btn.type = 'button';
      btn.setAttribute('aria-label', `Square ${i + 1}${cell ? ', ' + (cell === 'a' ? 'X' : 'O') : ', empty'}`);
      if (winSet.has(i)) btn.classList.add('is-win');
      if (i === lastIdx) btn.classList.add('is-last');
      if (selected === i && !cell) {
        btn.classList.add('is-preview');
        btn.append(makeMarkSvg(state.myMark));
      } else if (cell) {
        btn.append(makeMarkSvg(cell === 'a' ? 'X' : 'O'));
        btn.disabled = true;
      } else if (!state.isMyTurn || state.status !== 'active' || busy) {
        btn.disabled = true;
      }
      if (!cell && state.isMyTurn && state.status === 'active') {
        btn.addEventListener('click', () => {
          if (busy) return;
          selected = selected === i ? null : i;
          renderBoard();
          syncControls();
        });
      }
      boardEl.append(btn);
    });
  }

  function syncControls() {
    const ctrl = $('#game-controls');
    const handoff = $('#game-handoff');
    const finish = $('#game-finish');
    const sendBtn = $('#send-move');

    const showPlay = state.isMyTurn && state.status === 'active';
    ctrl.hidden = !showPlay;
    if (showPlay) {
      sendBtn.disabled = selected === null || busy;
      sendBtn.textContent = selected === null ? 'Tap a square to play' : `Lock in ${state.myMark} on sq ${selected + 1} (1/2)`;
    }

    if (state.shareText && state.oppUrl) {
      handoff.hidden = false;
      const hTitle = $('#handoff-title'), hSub = $('#handoff-sub');
      if (state.status !== 'active') {
        hTitle.textContent = state.status === 'draw' ? "It's a draw!" : (state.status === 'won_' + state.role ? 'Victory! 🎉' : 'Good game!');
        hSub.textContent = `Send the final board to ${state.oppName} on WhatsApp.`;
        $('#game-wa').textContent = 'Send result on WhatsApp';
      } else {
        hTitle.textContent = `Move saved — now tell ${state.oppName}!`;
        hSub.textContent = `${state.oppName} hasn't been notified yet — tap below to send on WhatsApp.`;
      }
      $('#game-wa').href = 'https://wa.me/?text=' + encodeURIComponent(state.shareText);
      $('#opp-link').value = state.oppUrl;
      if (window.YLT && YLT.gameHandoff) YLT.gameHandoff.apply(handoff, $('#game-wa'), state);
    } else {
      handoff.hidden = true;
    }

    finish.hidden = state.status === 'active';
  }

  function renderAll() {
    if (document.body) document.body.classList.add('is-game-theme');
    renderStatus();
    renderSeries();
    renderLastMove();
    renderBoard();
    syncControls();
    if (window.YLT && YLT.gameEnd) YLT.gameEnd.render($('#game-end-host'), state);
    if (window.YLT && YLT.gameActions) YLT.gameActions.renderRestart($('#game-actions-host'), state, (next) => { state = next; renderAll(); });
    if (window.YLT && YLT.gamePush) YLT.gamePush.render($('#game-push-host'), state);
    if (window.YLT && YLT.gameLive) YLT.gameLive.watch(document.querySelector('.game-top'), state, (next) => { state = next; renderAll(); });
  }

  $('#send-move').addEventListener('click', async () => {
    if (selected === null || busy) return;
    busy = true;
    $('#game-err').textContent = '';
    syncControls();
    try {
      const res = await fetch(state.moveUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idx: selected, note: ($('#move-note').value || '').trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not send your move. Please try again.');
      state = body;
      selected = null;
      $('#move-note').value = '';
      renderAll();
      if ($('#game-handoff') && !$('#game-handoff').hidden) {
        $('#game-handoff').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    } catch (e) {
      $('#game-err').textContent = e.message;
    } finally {
      busy = false;
      renderBoard();
      syncControls();
    }
  });

  $('#copy-opp').addEventListener('click', async () => {
    if (!state.oppUrl) return;
    try { await navigator.clipboard.writeText(state.oppUrl); } catch (e) { $('#opp-link').select(); document.execCommand('copy'); }
    $('#copy-opp').textContent = 'Copied ✓';
    setTimeout(() => ($('#copy-opp').textContent = 'Copy'), 1500);
  });

  $('#rematch-btn').addEventListener('click', async () => {
    const btn = $('#rematch-btn');
    btn.disabled = true;
    $('#rematch-err').textContent = '';
    try {
      const res = await fetch(state.rematchUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not start a rematch.');
      location.href = body.myUrl;
    } catch (e) {
      $('#rematch-err').textContent = e.message;
      btn.disabled = false;
    }
  });

  renderAll();
})();
