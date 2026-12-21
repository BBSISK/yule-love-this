/* Mobile-first fog-of-war 1:1 Battleships radar played back and forth on WhatsApp. */
(function () {
  const dataEl = document.getElementById('ylt-bs');
  if (!dataEl) return;
  let state = JSON.parse(dataEl.textContent);
  let targetIdx = null;
  let busy = false;
  const SIZE = 7;
  const FILES = 'ABCDEFG';
  const sqName = (i) => FILES[i % SIZE] + (((i / SIZE) | 0) + 1);

  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  function renderStatus() {
    const pill = $('#bs-status');
    pill.className = 'game-status';
    if (state.status === 'won_' + state.role) {
      pill.classList.add('is-win');
      pill.textContent = `🏆 Fleet destroyed! You won!`;
    } else if (state.status !== 'active') {
      pill.classList.add('is-wait');
      pill.textContent = `${state.oppName} sank your fleet`;
    } else if (state.isMyTurn) {
      pill.classList.add('is-turn');
      pill.textContent = `🟢 Your turn to fire · Shot #${state.moveCount + 1}`;
    } else {
      pill.classList.add('is-wait');
      pill.textContent = state.moveCount === 0
        ? `⏳ Waiting for ${state.oppName} to fire Shot #1`
        : `⏳ Waiting for ${state.oppName}'s salvo`;
    }
  }

  function renderSeries() {
    const box = $('#bs-series');
    box.textContent = '';
    const s = state.series || { a: 0, b: 0, draw: 0 };
    const myWins = state.role === 'a' ? s.a : s.b;
    const oppWins = state.role === 'a' ? s.b : s.a;
    const mk = (label, val, cls) => {
      const item = el('span', 'gs-item' + (cls ? ' ' + cls : ''));
      item.append(el('span', 'gs-name', label), el('b', 'gs-val', String(val)));
      return item;
    };
    box.append(mk(`${state.myName}`, myWins, 'is-me'));
    box.append(mk('Fleet', `${state.ownAfloat}/${state.fleetTotal}`, ''));
    box.append(mk(`${state.oppName}`, oppWins, ''));
  }

  function renderLast() {
    const box = $('#bs-last');
    const lm = state.lastMove;
    if (!lm) { box.hidden = true; return; }
    box.textContent = '';
    const who = lm.by === state.role ? 'You' : state.oppName;
    if (lm.result) {
      const badge = lm.result === 'sunk' ? `🚢 SUNK ${lm.ship} at ${lm.sq}!` : (lm.result === 'hit' ? `💥 HIT at ${lm.sq}!` : `🌊 Miss at ${lm.sq}`);
      box.append(el('span', 'gl-who', `${who}: ${badge}`), lm.note ? el('span', 'gl-note', ` “${lm.note}”`) : '');
      box.hidden = false;
    } else if (lm.note) {
      box.append(el('span', 'gl-who', `${who}: `), el('span', 'gl-note', `“${lm.note}”`));
      box.hidden = false;
    } else {
      box.hidden = true;
    }
  }

  function renderEnemy() {
    const grid = $('#bs-enemy');
    grid.textContent = '';
    const canFire = state.isMyTurn && state.status === 'active' && !busy;
    grid.classList.toggle('is-waiting', state.status === 'active' && !state.isMyTurn);
    const sunkList = (state.sunkEnemyNames || []).length ? ` · Sunk: ${state.sunkEnemyNames.join(', ')}` : '';
    $('#bs-enemy-count').textContent = `${state.enemyAfloat}/${state.fleetTotal} afloat${sunkList}`;

    const lastIdx = state.lastMove && state.lastMove.by === state.role ? state.lastMove.idx : -1;
    (state.enemyGrid || []).forEach((val, idx) => {
      const btn = el('button', 'bs-cell');
      btn.type = 'button';
      btn.setAttribute('aria-label', `${sqName(idx)}${val ? ' ' + val : ''}`);
      if (val === 'miss') { btn.classList.add('is-miss'); btn.textContent = '•'; btn.disabled = true; }
      else if (val === 'hit') { btn.classList.add('is-hit'); btn.textContent = '🔥'; btn.disabled = true; }
      else if (val === 'sunk') { btn.classList.add('is-sunk'); btn.textContent = '☠️'; btn.disabled = true; }
      else if (targetIdx === idx) { btn.classList.add('is-aim'); btn.textContent = '⊕'; }
      else if (!canFire) { btn.disabled = true; }

      if (idx === lastIdx) btn.classList.add('is-last');
      if (!val && canFire) {
        btn.addEventListener('click', () => {
          targetIdx = targetIdx === idx ? null : idx;
          renderEnemy();
          syncControls();
        });
      }
      grid.append(btn);
    });
  }

  function renderOwn() {
    const grid = $('#bs-own');
    grid.textContent = '';
    $('#bs-own-count').textContent = `${state.ownAfloat}/${state.fleetTotal} afloat`;
    (state.ownGrid || []).forEach((val) => {
      const cell = el('div', 'bs-cell');
      if (val === 'ship') cell.classList.add('is-ship');
      else if (val === 'miss') { cell.classList.add('is-miss'); cell.textContent = '•'; }
      else if (val === 'hit') { cell.classList.add('is-hit'); cell.textContent = '🔥'; }
      else if (val === 'sunk') { cell.classList.add('is-sunk'); cell.textContent = '☠️'; }
      grid.append(cell);
    });
  }

  function syncControls() {
    const ctrl = $('#bs-controls');
    const handoff = $('#bs-handoff');
    const finish = $('#bs-finish');
    const fireBtn = $('#bs-fire');
    const showPlay = state.isMyTurn && state.status === 'active';
    ctrl.hidden = !showPlay;
    if (showPlay) {
      fireBtn.disabled = targetIdx === null || busy;
      fireBtn.textContent = targetIdx === null ? 'Tap a radar square to aim' : `🚀 Lock in shot ${sqName(targetIdx)} (1/2)`;
    }

    if (state.shareText && state.oppUrl) {
      handoff.hidden = false;
      const t = $('#bs-handoff-title'), sub = $('#bs-handoff-sub');
      const res = state.lastMove && state.lastMove.result;
      if (state.status !== 'active') {
        t.textContent = state.status === 'won_' + state.role ? 'Victory! 🏆' : 'Good game!';
        sub.textContent = `Send the final result to ${state.oppName} on WhatsApp.`;
        $('#bs-wa').textContent = 'Send result on WhatsApp';
      } else {
        t.textContent = res === 'sunk' ? `SUNK ${state.lastMove.ship}! Now tell ${state.oppName}` : (res === 'hit' ? `Direct Hit! Now tell ${state.oppName}` : `Splash — now tell ${state.oppName}`);
        sub.textContent = `${state.oppName} hasn't been notified yet — tap below to send on WhatsApp.`;
        $('#bs-wa').textContent = 'Send shot on WhatsApp';
      }
      $('#bs-wa').href = 'https://wa.me/?text=' + encodeURIComponent(state.shareText);
      $('#bs-opp-link').value = state.oppUrl;
      if (window.YLT && YLT.gameHandoff) YLT.gameHandoff.apply(handoff, $('#bs-wa'), state);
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
    renderEnemy();
    renderOwn();
    syncControls();
    if (window.YLT && YLT.gameEnd) YLT.gameEnd.render($('#game-end-host'), state);
    if (window.YLT && YLT.gameActions) YLT.gameActions.renderRestart($('#game-actions-host'), state, (next) => { state = next; renderAll(); });
    if (window.YLT && YLT.gamePush) YLT.gamePush.render($('#game-push-host'), state);
    if (window.YLT && YLT.gameLive) YLT.gameLive.watch(document.querySelector('.game-top'), state, (next) => { state = next; renderAll(); });
  }

  $('#bs-fire').addEventListener('click', async () => {
    if (targetIdx === null || busy) return;
    busy = true; $('#bs-err').textContent = ''; syncControls();
    try {
      const res = await fetch(state.moveUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idx: targetIdx, note: ($('#bs-note').value || '').trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not fire.');
      state = body; targetIdx = null; $('#bs-note').value = '';
      renderAll();
    } catch (e) {
      $('#bs-err').textContent = e.message;
    } finally {
      busy = false; renderEnemy(); syncControls();
    }
  });

  $('#bs-copy').addEventListener('click', async () => {
    if (!state.oppUrl) return;
    try { await navigator.clipboard.writeText(state.oppUrl); } catch (e) { $('#bs-opp-link').select(); document.execCommand('copy'); }
    $('#bs-copy').textContent = 'Copied ✓';
    setTimeout(() => ($('#bs-copy').textContent = 'Copy'), 1500);
  });

  $('#bs-rematch').addEventListener('click', async () => {
    const btn = $('#bs-rematch'); btn.disabled = true; $('#bs-rematch-err').textContent = '';
    try {
      const res = await fetch(state.rematchUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not start a rematch.');
      location.href = body.myUrl;
    } catch (e) {
      $('#bs-rematch-err').textContent = e.message; btn.disabled = false;
    }
  });

  renderAll();
})();
