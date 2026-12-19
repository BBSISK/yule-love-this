/* Private 1-to-many Group Challenge leaderboard. CSP-safe (zero innerHTML). */
(function () {
  const dataEl = document.getElementById('ylt-grp');
  if (!dataEl) return;
  let state = JSON.parse(dataEl.textContent);

  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  function medal(rank) {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return String(rank);
  }

  function renderBoard() {
    const list = $('#grp-board');
    const empty = $('#grp-empty');
    const scores = state.scores || [];
    $('#grp-count').textContent = scores.length + ' player' + (scores.length === 1 ? '' : 's');
    list.textContent = '';
    if (!scores.length) {
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    scores.forEach((s) => {
      const li = el('li', 'grp-row' + (s.rank <= 3 ? ' is-top' + s.rank : ''));
      const left = el('div', 'grp-row-left');
      left.append(el('span', 'grp-rank', medal(s.rank)));
      const info = el('div', 'grp-row-info');
      info.append(el('strong', 'grp-row-name', s.name));
      if (s.note) info.append(el('span', 'grp-row-note', '“' + s.note + '”'));
      left.append(info);
      li.append(left, el('strong', 'grp-row-score', Number(s.score).toLocaleString()));
      list.append(li);
    });
  }

  function syncShare() {
    const scores = state.scores || [];
    let msg = state.shareText;
    if (scores.length) {
      const top = scores.slice(0, 3).map((s) => `${medal(s.rank)} ${s.name}: ${s.score}`).join('\n');
      msg = `${state.gameEmoji} ${state.title} — ${state.gameName} Leaderboard\n${top}\n\nPlay & add your score: ${state.url}`;
    }
    $('#grp-wa').href = 'https://wa.me/?text=' + encodeURIComponent(msg);
  }

  // Prefill player's own name from localStorage and any returned score from Craic the Map
  try {
    const savedName = localStorage.getItem('ylt_grp_name');
    if (savedName && !$('#grp-name').value) $('#grp-name').value = savedName;
  } catch (e) {}
  try {
    const sp = new URLSearchParams(location.search);
    const retScore = sp.get('ylt_score');
    if (retScore !== null && retScore !== '' && /^\d+$/.test(retScore) && !$('#grp-score').value) {
      $('#grp-score').value = retScore;
    }
  } catch (e) {}

  $('#grp-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = $('#grp-submit'), err = $('#grp-err'), ok = $('#grp-ok');
    err.textContent = '';
    ok.hidden = true;
    const name = ($('#grp-name').value || '').trim();
    const scoreRaw = $('#grp-score').value;
    const note = ($('#grp-note').value || '').trim();
    if (!name) { err.textContent = 'Enter your name.'; return; }
    btn.disabled = true;
    try {
      const res = await fetch(state.scoreUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, score: Number(scoreRaw), note }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not save your score.');
      state = body;
      try { localStorage.setItem('ylt_grp_name', name); } catch (e) {}
      $('#grp-note').value = '';
      renderBoard();
      syncShare();
      ok.textContent = 'Score saved to the leaderboard ✓';
      ok.hidden = false;
    } catch (e) {
      err.textContent = e.message;
    } finally {
      btn.disabled = false;
    }
  });

  $('#grp-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(state.url); } catch (e) { $('#grp-link').select(); document.execCommand('copy'); }
    $('#grp-copy').textContent = 'Copied ✓';
    setTimeout(() => ($('#grp-copy').textContent = 'Copy'), 1500);
  });

  if (document.body) document.body.classList.add('is-game-theme');
  renderBoard();
  syncShare();
})();
