/* Zero-GDPR 2027 Solo Resolutions Tracker. Strictly CSP-safe (no innerHTML). */
(function () {
  'use strict';

  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = String(txt);
    return n;
  }

  /* ---- Create page (/resolutions) ---- */
  var createForm = document.getElementById('res-create-form');
  if (createForm) {
    var inputsWrap = document.getElementById('res-inputs');
    var addBtn = document.getElementById('res-add-row');
    var nickEl = document.getElementById('res-nickname');
    var createBtn = document.getElementById('res-create-btn');
    var errEl = document.getElementById('res-err');
    var donePanel = document.getElementById('res-created-done');
    var goIcs = document.getElementById('res-go-ics');
    var goWa = document.getElementById('res-go-wa');
    var goOpen = document.getElementById('res-go-open');

    function addRow(val) {
      var rows = inputsWrap.querySelectorAll('.res-input-row');
      if (rows.length >= 5) return;
      var row = el('div', 'res-input-row');
      var inp = el('input', 'res-item-input');
      inp.type = 'text';
      inp.maxLength = 80;
      inp.placeholder = 'Resolution #' + (rows.length + 1);
      if (val) inp.value = val;
      var rm = el('button', 'remix-close', '✕');
      rm.type = 'button';
      rm.setAttribute('aria-label', 'Remove resolution');
      rm.addEventListener('click', function () {
        if (inputsWrap.querySelectorAll('.res-input-row').length > 1) {
          row.remove();
          syncAddBtn();
        } else {
          inp.value = '';
        }
      });
      row.append(inp, rm);
      inputsWrap.append(row);
      syncAddBtn();
      if (!val) inp.focus();
    }

    function syncAddBtn() {
      addBtn.hidden = inputsWrap.querySelectorAll('.res-input-row').length >= 5;
    }

    addBtn.addEventListener('click', function () { addRow(''); });

    document.querySelectorAll('.res-preset-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var txt = btn.dataset.preset || '';
        var inputs = Array.from(inputsWrap.querySelectorAll('.res-item-input'));
        var empty = inputs.find(function (i) { return !i.value.trim(); });
        if (empty) {
          empty.value = txt;
        } else if (inputs.length < 5) {
          addRow(txt);
        }
      });
    });

    createBtn.addEventListener('click', function () {
      errEl.textContent = '';
      var items = Array.from(inputsWrap.querySelectorAll('.res-item-input'))
        .map(function (i) { return i.value.trim(); })
        .filter(Boolean);
      if (!items.length) {
        errEl.textContent = 'Add at least one resolution first.';
        return;
      }
      var orig = createBtn.textContent;
      createBtn.disabled = true;
      createBtn.textContent = 'Creating tracker…';
      fetch('/api/resolutions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: nickEl.value.trim(), items: items })
      })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, body: b }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error((res.body && res.body.error) || 'Could not create tracker.');
          var b = res.body;
          goIcs.href = b.icsUrl;
          goWa.href = 'https://wa.me/?text=' + encodeURIComponent('My 2027 Resolutions Tracker (private link):\n' + b.url);
          goOpen.href = b.url;
          createForm.hidden = true;
          donePanel.hidden = false;
          donePanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        })
        .catch(function (e) { errEl.textContent = e.message; })
        .finally(function () { createBtn.disabled = false; createBtn.textContent = orig; });
    });
    return;
  }

  /* ---- Weekly check-in page (/r/<token>) ---- */
  var dataEl = document.getElementById('ylt-res');
  if (!dataEl) return;
  var state = JSON.parse(dataEl.textContent);
  var activeWeek = state.currentWeek || 1;
  var draftStatuses = [];

  var kpisEl = document.getElementById('res-kpis');
  var wkTitle = document.getElementById('res-wk-title');
  var wkSub = document.getElementById('res-wk-sub');
  var wkPrev = document.getElementById('res-wk-prev');
  var wkNext = document.getElementById('res-wk-next');
  var listEl = document.getElementById('res-items-list');
  var noteEl = document.getElementById('res-note');
  var saveBtn = document.getElementById('res-save-btn');
  var savedMsg = document.getElementById('res-saved-msg');
  var viewErr = document.getElementById('res-view-err');
  var gridEl = document.getElementById('res-grid');
  var waBtn = document.getElementById('res-wa-btn');
  var copyBtn = document.getElementById('res-copy-btn');
  var delBtn = document.getElementById('res-delete-btn');

  function loadDraft(wk) {
    var entry = (state.checkins && state.checkins[String(wk)]) || {};
    var st = entry.statuses || [];
    draftStatuses = state.items.map(function (_, i) { return st[i] || ''; });
    noteEl.value = entry.note || '';
    savedMsg.textContent = '';
    viewErr.textContent = '';
  }

  function renderKPIs() {
    kpisEl.textContent = '';
    var s = state.stats || { weeksLogged: 0, streak: 0, hitRate: 0 };
    [
      [s.streak + ' wk', 'Streak 🔥'],
      [s.hitRate + '%', 'Hit rate'],
      [s.weeksLogged + '/52', 'Logged']
    ].forEach(function (pair) {
      var box = el('div', 'res-kpi panel');
      box.append(el('div', 'res-kpi-val', pair[0]), el('div', 'small muted', pair[1]));
      kpisEl.append(box);
    });
  }

  function renderWeek() {
    wkTitle.textContent = 'Week ' + activeWeek + ' of 52';
    wkSub.textContent = activeWeek === state.currentWeek ? 'This week — tap your progress' : 'Past / upcoming week';
    wkPrev.disabled = activeWeek <= 1;
    wkNext.disabled = activeWeek >= 52;

    listEl.textContent = '';
    state.items.forEach(function (txt, idx) {
      var card = el('div', 'res-item-card');
      card.append(el('div', 'res-item-txt', txt));
      var pills = el('div', 'res-status-pills');
      [
        ['done', '✅ Nailed it'],
        ['part', '🟡 Partial'],
        ['miss', '❌ Missed']
      ].forEach(function (pair) {
        var b = el('button', 'chip res-st-btn', pair[1]);
        b.type = 'button';
        b.setAttribute('data-st', pair[0]);
        b.setAttribute('aria-pressed', draftStatuses[idx] === pair[0] ? 'true' : 'false');
        b.addEventListener('click', function () {
          draftStatuses[idx] = draftStatuses[idx] === pair[0] ? '' : pair[0];
          pills.querySelectorAll('.res-st-btn').forEach(function (x) {
            x.setAttribute('aria-pressed', x.getAttribute('data-st') === draftStatuses[idx] ? 'true' : 'false');
          });
        });
        pills.append(b);
      });
      card.append(pills);
      listEl.append(card);
    });
    waBtn.href = 'https://wa.me/?text=' + encodeURIComponent(state.shareText || state.url);
  }

  function renderGrid() {
    gridEl.textContent = '';
    var sum = (state.stats && state.stats.weekSummary) || {};
    for (var w = 1; w <= 52; w++) {
      (function (wk) {
        var cell = el('button', 'res-cell is-' + (sum[String(wk)] || 'empty'), String(wk));
        cell.type = 'button';
        cell.setAttribute('aria-label', 'Week ' + wk);
        if (wk === activeWeek) cell.classList.add('is-active');
        if (wk === state.currentWeek) cell.classList.add('is-today');
        cell.addEventListener('click', function () {
          activeWeek = wk;
          loadDraft(activeWeek);
          renderWeek();
          renderGrid();
        });
        gridEl.append(cell);
      })(w);
    }
  }

  wkPrev.addEventListener('click', function () {
    if (activeWeek > 1) { activeWeek--; loadDraft(activeWeek); renderWeek(); renderGrid(); }
  });
  wkNext.addEventListener('click', function () {
    if (activeWeek < 52) { activeWeek++; loadDraft(activeWeek); renderWeek(); renderGrid(); }
  });

  saveBtn.addEventListener('click', function () {
    var orig = saveBtn.textContent;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving…';
    savedMsg.textContent = '';
    viewErr.textContent = '';
    fetch(state.checkinUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ week: activeWeek, statuses: draftStatuses, note: noteEl.value.trim() })
    })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, body: b }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error((res.body && res.body.error) || 'Could not save check-in.');
        state = res.body;
        loadDraft(activeWeek);
        renderKPIs();
        renderWeek();
        renderGrid();
        savedMsg.textContent = '✓ Week ' + activeWeek + ' saved!';
      })
      .catch(function (e) { viewErr.textContent = e.message; })
      .finally(function () { saveBtn.disabled = false; saveBtn.textContent = orig; });
  });

  copyBtn.addEventListener('click', function () {
    try { navigator.clipboard.writeText(state.url); } catch (e) {
      var t = document.createElement('textarea'); t.value = state.url; document.body.append(t); t.select();
      try { document.execCommand('copy'); } catch (e2) {} t.remove();
    }
    copyBtn.textContent = '✓ Copied!';
    setTimeout(function () { copyBtn.textContent = '📋 Copy private link'; }, 1800);
  });

  delBtn.addEventListener('click', function () {
    if (!window.confirm('Delete this 2027 resolutions tracker permanently? This cannot be undone.')) return;
    fetch(state.deleteUrl, { method: 'POST' })
      .then(function (r) { return r.json(); })
      .then(function (b) { window.location.href = (b && b.redirect) || '/resolutions'; })
      .catch(function () { viewErr.textContent = 'Could not delete right now.'; });
  });

  loadDraft(activeWeek);
  renderKPIs();
  renderWeek();
  renderGrid();
})();
