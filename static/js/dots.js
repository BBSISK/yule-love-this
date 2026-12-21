/* Interactive 1:1 Dots & Boxes (4x4 boxes, 5x5 dots). CSP-safe SVG, zero innerHTML. */
(function () {
  const dataEl = document.getElementById('ylt-dt');
  if (!dataEl) return;
  let state = JSON.parse(dataEl.textContent);
  let selectedEdge = null;
  let busy = false;
  const NS = 'http://www.w3.org/2000/svg';

  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const svgEl = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach((k) => n.setAttribute(k, String(attrs[k])));
    return n;
  };

  function renderStatus() {
    const pill = $('#dt-status');
    pill.className = 'game-status';
    if (state.status === 'won_' + state.role) {
      pill.classList.add('is-win');
      pill.textContent = `🏆 You won ${state.role === 'a' ? state.scoreA : state.scoreB}–${state.role === 'a' ? state.scoreB : state.scoreA}!`;
    } else if (state.status === 'draw') {
      pill.classList.add('is-draw');
      pill.textContent = `🤝 Tied ${state.scoreA}–${state.scoreB}!`;
    } else if (state.status !== 'active') {
      pill.classList.add('is-wait');
      pill.textContent = `${state.oppName} won ${state.role === 'a' ? state.scoreB : state.scoreA}–${state.role === 'a' ? state.scoreA : state.scoreB}`;
    } else if (state.isMyTurn) {
      const lm = state.lastMove || {};
      const bonus = lm.by === state.role && (lm.claimed || []).length > 0;
      pill.classList.add('is-turn');
      pill.textContent = bonus ? `🔥 Box claimed! Go again (${state.myMark})` : `🟢 Your turn (${state.myMark}) · Move #${state.moveCount + 1}`;
    } else {
      pill.classList.add('is-wait');
      pill.textContent = `⏳ Waiting for ${state.oppName} (${state.oppMark})`;
    }
  }

  function renderSeries() {
    const box = $('#dt-series');
    box.textContent = '';
    const s = state.series || { a: 0, b: 0, draw: 0 };
    const myWins = state.role === 'a' ? s.a : s.b;
    const oppWins = state.role === 'a' ? s.b : s.a;
    const mk = (label, val, cls) => {
      const item = el('span', 'gs-item' + (cls ? ' ' + cls : ''));
      item.append(el('span', 'gs-name', label), el('b', 'gs-val', String(val)));
      return item;
    };
    box.append(mk(state.myName, myWins, 'is-me'));
    box.append(mk('Draws', s.draw, ''));
    box.append(mk(state.oppName, oppWins, ''));
  }

  function renderLast() {
    const box = $('#dt-last');
    const lm = state.lastMove;
    if (!lm) { box.hidden = true; return; }
    box.textContent = '';
    const who = lm.by === state.role ? 'You' : state.oppName;
    if (lm.note) {
      box.append(el('span', 'gl-who', `${who}: `), el('span', 'gl-note', `“${lm.note}”`));
      box.hidden = false;
    } else if ((lm.claimed || []).length > 0 && state.status === 'active') {
      box.append(el('span', 'gl-who', `${who} claimed ${lm.claimed.length} box${lm.claimed.length === 1 ? '' : 'es'}!`));
      box.hidden = false;
    } else {
      box.hidden = true;
    }
  }

  function renderBoard() {
    const N = state.gridSize || 4;
    const H_COUNT = (N + 1) * N;
    const step = 64, pad = 28;
    const size = pad * 2 + N * step;
    const edges = state.edges || [];
    const boxes = state.boxes || [];
    const lm = state.lastMove || {};
    const canPlay = state.isMyTurn && state.status === 'active' && !busy;

    const myName = state.role === 'a' ? state.myName : state.oppName;
    const oppName = state.role === 'a' ? state.oppName : state.myName;
    $('#dt-score-a').textContent = `● ${myName}: ${state.scoreA || 0}`;
    $('#dt-score-b').textContent = `● ${oppName}: ${state.scoreB || 0}`;

    const wrap = $('#dt-board');
    wrap.textContent = '';
    const svg = svgEl('svg', { viewBox: `0 0 ${size} ${size}`, class: 'dt-svg' + (!canPlay && state.status === 'active' ? ' is-waiting' : '') });

    // Boxes
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const owner = boxes[r * N + c];
        if (!owner) continue;
        const x = pad + c * step, y = pad + r * step;
        svg.append(svgEl('rect', {
          x: x + 4, y: y + 4, width: step - 8, height: step - 8, rx: 8,
          class: 'dt-box is-' + owner,
        }));
        const label = svgEl('text', {
          x: x + step / 2, y: y + step / 2 + 6, 'text-anchor': 'middle', class: 'dt-box-lbl',
        });
        label.textContent = owner === 'a' ? myName.slice(0, 1).toUpperCase() : oppName.slice(0, 1).toUpperCase();
        svg.append(label);
      }
    }

    const addEdge = (idx, x1, y1, x2, y2) => {
      const owner = edges[idx];
      const cls = owner
        ? ('dt-edge is-' + owner + (idx === lm.edge ? ' is-last' : ''))
        : (selectedEdge === idx ? 'dt-edge is-preview is-' + state.role : 'dt-edge is-empty');
      svg.append(svgEl('line', { x1, y1, x2, y2, class: cls }));
      if (!owner && canPlay) {
        const hit = svgEl('line', { x1, y1, x2, y2, class: 'dt-hit' });
        hit.addEventListener('click', () => {
          selectedEdge = selectedEdge === idx ? null : idx;
          renderBoard();
          syncControls();
        });
        svg.append(hit);
      }
    };

    for (let r = 0; r <= N; r++) {
      for (let c = 0; c < N; c++) {
        addEdge(r * N + c, pad + c * step, pad + r * step, pad + (c + 1) * step, pad + r * step);
      }
    }
    for (let r = 0; r < N; r++) {
      for (let c = 0; c <= N; c++) {
        addEdge(H_COUNT + r * (N + 1) + c, pad + c * step, pad + r * step, pad + c * step, pad + (r + 1) * step);
      }
    }

    for (let r = 0; r <= N; r++) {
      for (let c = 0; c <= N; c++) {
        svg.append(svgEl('circle', { cx: pad + c * step, cy: pad + r * step, r: 5.5, class: 'dt-dot' }));
      }
    }
    wrap.append(svg);
  }

  function syncControls() {
    const ctrl = $('#dt-controls');
    const handoff = $('#dt-handoff');
    const finish = $('#dt-finish');
    const sendBtn = $('#dt-send');
    const showPlay = state.isMyTurn && state.status === 'active';
    ctrl.hidden = !showPlay;
    if (showPlay) {
      sendBtn.disabled = selectedEdge === null || busy;
      sendBtn.textContent = selectedEdge === null ? 'Tap a line between two dots' : 'Lock in line (1/2)';
    }

    if (state.shareText && state.oppUrl) {
      handoff.hidden = false;
      const t = $('#dt-handoff-title'), sub = $('#dt-handoff-sub');
      if (state.status !== 'active') {
        t.textContent = state.status === 'draw' ? 'Draw!' : (state.status === 'won_' + state.role ? 'Victory! 🏆' : 'Good game!');
        sub.textContent = `Send the final grid to ${state.oppName} on WhatsApp.`;
        $('#dt-wa').textContent = 'Send result on WhatsApp';
      } else {
        t.textContent = `Line saved — now tell ${state.oppName}!`;
        sub.textContent = `${state.oppName} hasn't been notified yet — tap below to send on WhatsApp.`;
        $('#dt-wa').textContent = 'Send move on WhatsApp';
      }
      $('#dt-wa').href = 'https://wa.me/?text=' + encodeURIComponent(state.shareText);
      $('#dt-opp-link').value = state.oppUrl;
      if (window.YLT && YLT.gameHandoff) YLT.gameHandoff.apply(handoff, $('#dt-wa'), state);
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

  $('#dt-send').addEventListener('click', async () => {
    if (selectedEdge === null || busy) return;
    busy = true; $('#dt-err').textContent = ''; syncControls();
    try {
      const res = await fetch(state.moveUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ edge: selectedEdge, note: ($('#dt-note').value || '').trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not draw line.');
      state = body; selectedEdge = null; $('#dt-note').value = '';
      renderAll();
    } catch (e) {
      $('#dt-err').textContent = e.message;
    } finally {
      busy = false; renderBoard(); syncControls();
    }
  });

  $('#dt-copy').addEventListener('click', async () => {
    if (!state.oppUrl) return;
    try { await navigator.clipboard.writeText(state.oppUrl); } catch (e) { $('#dt-opp-link').select(); document.execCommand('copy'); }
    $('#dt-copy').textContent = 'Copied ✓';
    setTimeout(() => ($('#dt-copy').textContent = 'Copy'), 1500);
  });

  $('#dt-rematch').addEventListener('click', async () => {
    const btn = $('#dt-rematch'); btn.disabled = true; $('#dt-rematch-err').textContent = '';
    try {
      const res = await fetch(state.rematchUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not start a rematch.');
      location.href = body.myUrl;
    } catch (e) {
      $('#dt-rematch-err').textContent = e.message; btn.disabled = false;
    }
  });

  renderAll();
})();
