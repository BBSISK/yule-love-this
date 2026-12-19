/* Interactive 1:1 Hangman played over WhatsApp links. CSP-safe (no innerHTML). */
(function () {
  const dataEl = document.getElementById('ylt-hm');
  if (!dataEl) return;
  let state = JSON.parse(dataEl.textContent);
  let busy = false;
  const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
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

  function renderFigure() {
    const box = $('#hm-figure');
    box.textContent = '';
    const wrong = state.wrong || 0;
    const svg = svgEl('svg', { viewBox: '0 0 180 150', class: 'hm-svg' });
    // Minimal gold gallows frame
    svg.append(
      svgEl('line', { x1: 28, y1: 136, x2: 112, y2: 136, class: 'hm-frame' }),
      svgEl('line', { x1: 52, y1: 136, x2: 52, y2: 20, class: 'hm-frame' }),
      svgEl('line', { x1: 52, y1: 20, x2: 118, y2: 20, class: 'hm-frame' }),
      svgEl('line', { x1: 118, y1: 20, x2: 118, y2: 36, class: 'hm-frame' })
    );
    if (wrong >= 1) svg.append(svgEl('circle', { cx: 118, cy: 49, r: 13, class: 'hm-body' }));
    if (wrong >= 2) svg.append(svgEl('line', { x1: 118, y1: 62, x2: 118, y2: 98, class: 'hm-body' }));
    if (wrong >= 3) svg.append(svgEl('line', { x1: 118, y1: 72, x2: 98, y2: 88, class: 'hm-body' }));
    if (wrong >= 4) svg.append(svgEl('line', { x1: 118, y1: 72, x2: 138, y2: 88, class: 'hm-body' }));
    if (wrong >= 5) svg.append(svgEl('line', { x1: 118, y1: 98, x2: 101, y2: 122, class: 'hm-body' }));
    if (wrong >= 6) svg.append(svgEl('line', { x1: 118, y1: 98, x2: 135, y2: 122, class: 'hm-body' }));
    box.append(svg);
  }

  function renderStatus() {
    const pill = $('#hm-status');
    pill.className = 'game-status';
    if (state.status === 'won_' + state.role) {
      pill.classList.add('is-win');
      pill.textContent = state.role === 'b' ? '🎉 Solved it!' : '🏆 Stumped them!';
    } else if (state.status !== 'active') {
      pill.classList.add('is-wait');
      pill.textContent = state.role === 'b' ? 'Out of guesses!' : `${state.oppName} solved it!`;
    } else if (state.isMyTurn) {
      pill.classList.add('is-turn');
      pill.textContent = `🟢 Tap a letter to guess (${state.lettersLeft} left)`;
    } else {
      pill.classList.add('is-wait');
      pill.textContent = `⏳ Waiting for ${state.oppName} to guess`;
    }
  }

  function renderSeries() {
    const box = $('#hm-series');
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
    box.append(mk('Clue', state.hint || 'Puzzle', ''));
    box.append(mk(state.oppName, oppWins, ''));
  }

  function renderWord() {
    $('#hm-hint').textContent = 'Clue: ' + (state.hint || 'Secret word');
    const left = Math.max(0, (state.maxWrong || 6) - (state.wrong || 0));
    $('#hm-lives').textContent = `${left} guess${left === 1 ? '' : 'es'} left`;

    const wordEl = $('#hm-word');
    wordEl.textContent = '';
    const masked = state.masked || '';
    masked.split(' ').forEach((chunk) => {
      const grp = el('span', 'hm-chunk');
      for (let i = 0; i < chunk.length; i++) {
        const ch = chunk[i];
        const cls = ch === '_' ? 'hm-slot is-blank' : (/[A-Z]/.test(ch) ? 'hm-slot is-letter' : 'hm-slot is-punct');
        grp.append(el('span', cls, ch === '_' ? '' : ch));
      }
      wordEl.append(grp);
    });

    const note = $('#hm-secret-note');
    if (state.status !== 'active' && state.secret) {
      note.textContent = `Answer: ${state.secret}`;
      note.hidden = false;
    } else if (state.status === 'active' && state.secret && state.role === 'a') {
      note.textContent = `Your secret word: ${state.secret}`;
      note.hidden = false;
    } else {
      note.hidden = true;
    }
  }

  function renderLast() {
    const box = $('#hm-last');
    const lm = state.lastMove;
    if (!lm) { box.hidden = true; return; }
    box.textContent = '';
    if (lm.letter) {
      const badge = lm.hit ? `✅ '${lm.letter}' is in the word!` : `❌ No '${lm.letter}'`;
      box.append(el('span', 'gl-who', badge));
      box.hidden = false;
    } else if (lm.note) {
      const who = lm.by === state.role ? 'You' : state.oppName;
      box.append(el('span', 'gl-who', `${who}: `), el('span', 'gl-note', `“${lm.note}”`));
      box.hidden = false;
    } else {
      box.hidden = true;
    }
  }

  function renderKeyboard() {
    const panel = $('#hm-kb-panel');
    const kb = $('#hm-kb');
    const canGuess = state.isMyTurn && state.status === 'active';
    panel.hidden = !canGuess;
    if (!canGuess) return;

    kb.textContent = '';
    const guessed = new Set(state.guessed || []);
    const masked = state.masked || '';
    ROWS.forEach((rowStr) => {
      const r = el('div', 'hm-kb-row');
      for (let i = 0; i < rowStr.length; i++) {
        const ch = rowStr[i];
        const btn = el('button', 'hm-key', ch);
        btn.type = 'button';
        if (guessed.has(ch)) {
          btn.disabled = true;
          btn.classList.add(masked.includes(ch) ? 'is-hit' : 'is-miss');
        } else if (busy) {
          btn.disabled = true;
        } else {
          btn.addEventListener('click', () => guessLetter(ch));
        }
        r.append(btn);
      }
      kb.append(r);
    });
  }

  async function guessLetter(letter) {
    if (busy || !state.isMyTurn || state.status !== 'active') return;
    busy = true;
    $('#hm-err').textContent = '';
    renderKeyboard();
    try {
      const res = await fetch(state.moveUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ letter }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not submit guess.');
      state = body;
      renderAll();
    } catch (e) {
      $('#hm-err').textContent = e.message;
    } finally {
      busy = false;
      renderKeyboard();
    }
  }

  function syncControls() {
    const handoff = $('#hm-handoff');
    const finish = $('#hm-finish');
    if (state.shareText && state.oppUrl) {
      handoff.hidden = false;
      const t = $('#hm-handoff-title'), sub = $('#hm-handoff-sub');
      if (state.status !== 'active') {
        t.textContent = state.status === 'won_' + state.role ? 'Victory! 🏆' : 'Good game!';
        sub.textContent = `Send the result to ${state.oppName} on WhatsApp.`;
        $('#hm-wa').textContent = 'Send result on WhatsApp';
      } else {
        t.textContent = 'Challenge ready!';
        sub.textContent = `Send this link to ${state.oppName} on WhatsApp so they can guess.`;
        $('#hm-wa').textContent = 'Send on WhatsApp';
      }
      $('#hm-wa').href = 'https://wa.me/?text=' + encodeURIComponent(state.shareText);
      $('#hm-opp-link').value = state.oppUrl;
    } else {
      handoff.hidden = true;
    }
    finish.hidden = state.status === 'active';
  }

  function renderAll() {
    if (document.body) document.body.classList.add('is-game-theme');
    renderStatus();
    renderSeries();
    renderFigure();
    renderWord();
    renderLast();
    renderKeyboard();
    syncControls();
    if (window.YLT && YLT.gameEnd) YLT.gameEnd.render($('#game-end-host'), state);
    if (window.YLT && YLT.gameActions) YLT.gameActions.renderRestart($('#game-actions-host'), state, (next) => { state = next; renderAll(); });
    if (window.YLT && YLT.gamePush) YLT.gamePush.render($('#game-push-host'), state);
  }

  $('#hm-copy').addEventListener('click', async () => {
    if (!state.oppUrl) return;
    try { await navigator.clipboard.writeText(state.oppUrl); } catch (e) { $('#hm-opp-link').select(); document.execCommand('copy'); }
    $('#hm-copy').textContent = 'Copied ✓';
    setTimeout(() => ($('#hm-copy').textContent = 'Copy'), 1500);
  });

  $('#hm-rematch').addEventListener('click', async () => {
    const btn = $('#hm-rematch'); btn.disabled = true; $('#hm-rematch-err').textContent = '';
    try {
      const res = await fetch(state.rematchUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not start a rematch.');
      location.href = body.myUrl;
    } catch (e) {
      $('#hm-rematch-err').textContent = e.message; btn.disabled = false;
    }
  });

  renderAll();
})();
