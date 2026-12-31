/* Shared CSP-safe Game Playback Slider for Chess, Draughts, Connect 4, and Tic-Tac-Toe. */
(function () {
  'use strict';

  var m = window.location.pathname.match(/^\/g\/([A-Za-z0-9_-]{16,32})/);
  if (!m) return;
  var TOKEN = m[1];

  var dataIds = ['ylt-chess', 'ylt-dr', 'ylt-c4', 'ylt-game'];
  var stateEl = null;
  for (var i = 0; i < dataIds.length; i++) {
    var cand = document.getElementById(dataIds[i]);
    if (cand) { stateEl = cand; break; }
  }
  if (!stateEl) return;

  var CHESS_GLYPHS = {
    K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
    k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟'
  };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  }

  function injectButton() {
    if (document.getElementById('ylt-replay-open')) return;
    var anchor =
      document.getElementById('ch-board') ||
      document.getElementById('dr-board') ||
      document.getElementById('c4-board') ||
      document.getElementById('ttt-board') ||
      document.getElementById('game-board');
    if (!anchor || !anchor.parentNode) return;

    var wrap = el('div', 'ylt-replay-launch');
    var btn = el('button', 'btn btn-ghost btn-sm ylt-replay-btn', '⏪ Replay moves');
    btn.type = 'button';
    btn.id = 'ylt-replay-open';
    var err = el('span', 'ylt-replay-err');
    err.id = 'ylt-replay-launch-err';
    wrap.append(btn, err);

    // Put just after the board (or its wrapper if connect4 has arrows)
    var boardWrap = anchor.closest('.c4-wrap, .ch-wrap, .dr-wrap') || anchor;
    boardWrap.parentNode.insertBefore(wrap, boardWrap.nextSibling);

    btn.addEventListener('click', function () {
      err.textContent = '';
      btn.disabled = true;
      btn.textContent = 'Loading replay…';
      fetch('/g/' + encodeURIComponent(TOKEN) + '/replay', { credentials: 'same-origin' })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, body: b }; });
        })
        .then(function (res) {
          if (!res.ok) throw new Error((res.body && res.body.error) || 'Could not load replay.');
          if (!res.body.frames || res.body.frames.length < 2) {
            err.textContent = 'No moves to replay yet.';
            return;
          }
          openModal(res.body);
        })
        .catch(function (e) { err.textContent = e.message; })
        .finally(function () {
          btn.disabled = false;
          btn.textContent = '⏪ Replay moves';
        });
    });
  }

  function renderChessBoard(container, frame, flipped) {
    container.className = 'ylt-rp-board is-grid8';
    container.textContent = '';
    var b = frame.board || [];
    for (var vi = 0; vi < 64; vi++) {
      var idx = flipped ? (63 - vi) : vi;
      var r = (idx / 8) | 0, c = idx % 8;
      var dark = (r + c) % 2 === 1;
      var sq = el('div', 'ylt-rp-sq ' + (dark ? 'is-ch-dark' : 'is-ch-light'));
      if (idx === frame.from || idx === frame.to) sq.classList.add('is-hi');
      var p = b[idx];
      if (p && CHESS_GLYPHS[p]) {
        var sp = el('span', 'ylt-rp-piece ' + (p === p.toUpperCase() ? 'is-w' : 'is-b'), CHESS_GLYPHS[p]);
        sq.append(sp);
      }
      container.append(sq);
    }
  }

  function renderDraughtsBoard(container, frame, flipped) {
    container.className = 'ylt-rp-board is-grid8';
    container.textContent = '';
    var b = frame.board || [];
    for (var vi = 0; vi < 64; vi++) {
      var idx = flipped ? (63 - vi) : vi;
      var r = (idx / 8) | 0, c = idx % 8;
      var dark = (r + c) % 2 === 1;
      var sq = el('div', 'ylt-rp-sq ' + (dark ? 'is-dr-dark' : 'is-dr-light'));
      if (idx === frame.from || idx === frame.to) sq.classList.add('is-hi');
      var p = b[idx];
      if (p) {
        var isWhite = (p === 'w' || p === 'W');
        var isKing = (p === 'W' || p === 'R');
        var disc = el('span', 'ylt-rp-disc ' + (isWhite ? 'is-y' : 'is-r'), isKing ? '👑' : '');
        sq.append(disc);
      }
      container.append(sq);
    }
  }

  function renderConnect4Board(container, frame) {
    container.className = 'ylt-rp-board is-c4';
    container.textContent = '';
    var b = frame.board || [];
    for (var idx = 0; idx < 42; idx++) {
      var cell = el('div', 'ylt-rp-c4cell');
      if (idx === frame.idx) cell.classList.add('is-hi');
      var disc = el('span', 'ylt-rp-c4disc');
      if (b[idx] === 'a') disc.classList.add('is-y');
      else if (b[idx] === 'b') disc.classList.add('is-r');
      cell.append(disc);
      container.append(cell);
    }
  }

  function renderTTTBoard(container, frame) {
    container.className = 'ylt-rp-board is-ttt';
    container.textContent = '';
    var b = frame.board || [];
    for (var idx = 0; idx < 9; idx++) {
      var cell = el('div', 'ylt-rp-tttcell');
      if (idx === frame.idx) cell.classList.add('is-hi');
      if (b[idx] === 'a') { cell.textContent = '✕'; cell.classList.add('is-x'); }
      else if (b[idx] === 'b') { cell.textContent = '○'; cell.classList.add('is-o'); }
      container.append(cell);
    }
  }

  function openModal(data) {
    var frames = data.frames;
    var total = frames.length - 1;
    var pos = total;
    var timer = null;
    var flipped = data.role === 'b';

    var ov = el('div', 'letter-overlay ylt-rp-overlay');
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', 'Game move replay');

    var card = el('div', 'panel ylt-rp-modal');
    var top = el('div', 'ylt-rp-top');
    top.append(el('h2', 'ylt-rp-title', '⏪ Game Replay'));
    var xBtn = el('button', 'letter-close', '✕');
    xBtn.type = 'button';
    xBtn.setAttribute('aria-label', 'Close replay');
    top.append(xBtn);

    var board = el('div', 'ylt-rp-board');
    var meta = el('div', 'ylt-rp-meta');
    var slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = String(total);
    slider.value = String(pos);
    slider.className = 'ylt-rp-slider';
    slider.setAttribute('aria-label', 'Move number');

    var ctrls = el('div', 'ylt-rp-ctrls');
    var bStart = el('button', 'btn btn-ghost btn-sm', '⏮');
    var bPrev = el('button', 'btn btn-ghost btn-sm', '◀');
    var bPlay = el('button', 'btn btn-sm', '▶ Play');
    var bNext = el('button', 'btn btn-ghost btn-sm', '▶');
    var bEnd = el('button', 'btn btn-ghost btn-sm', '⏭');
    [bStart, bPrev, bPlay, bNext, bEnd].forEach(function (b) { b.type = 'button'; });
    ctrls.append(bStart, bPrev, bPlay, bNext, bEnd);

    var backBtn = el('button', 'btn btn-ghost btn-block', 'Back to live game');
    backBtn.type = 'button';

    card.append(top, board, meta, slider, ctrls, backBtn);
    ov.append(card);
    document.body.append(ov);

    function stopAuto() {
      if (timer) { clearInterval(timer); timer = null; }
      bPlay.textContent = '▶ Play';
    }

    function draw() {
      var f = frames[pos];
      if (data.gameType === 'chess') renderChessBoard(board, f, flipped);
      else if (data.gameType === 'draughts') renderDraughtsBoard(board, f, flipped);
      else if (data.gameType === 'connect4') renderConnect4Board(board, f);
      else if (data.gameType === 'tictactoe') renderTTTBoard(board, f);

      var who = f.by === 'a' ? data.playerA : (f.by === 'b' ? data.playerB : '');
      if (pos === 0) meta.textContent = 'Start position (0 / ' + total + ')';
      else meta.textContent = 'Move ' + pos + ' / ' + total + ' · ' + f.label + (who ? ' (' + who + ')' : '');
      slider.value = String(pos);
      bStart.disabled = pos === 0;
      bPrev.disabled = pos === 0;
      bNext.disabled = pos === total;
      bEnd.disabled = pos === total;
    }

    function close() {
      stopAuto();
      ov.remove();
      document.removeEventListener('keydown', onKey);
    }
    function onKey(ev) {
      if (ev.key === 'Escape') close();
      else if (ev.key === 'ArrowLeft') { stopAuto(); if (pos > 0) { pos--; draw(); } }
      else if (ev.key === 'ArrowRight') { stopAuto(); if (pos < total) { pos++; draw(); } }
    }

    xBtn.addEventListener('click', close);
    backBtn.addEventListener('click', close);
    ov.addEventListener('click', function (ev) { if (ev.target === ov) close(); });
    document.addEventListener('keydown', onKey);

    slider.addEventListener('input', function () {
      stopAuto();
      pos = parseInt(slider.value, 10) || 0;
      draw();
    });
    bStart.addEventListener('click', function () { stopAuto(); pos = 0; draw(); });
    bPrev.addEventListener('click', function () { stopAuto(); if (pos > 0) { pos--; draw(); } });
    bNext.addEventListener('click', function () { stopAuto(); if (pos < total) { pos++; draw(); } });
    bEnd.addEventListener('click', function () { stopAuto(); pos = total; draw(); });
    bPlay.addEventListener('click', function () {
      if (timer) { stopAuto(); return; }
      if (pos >= total) pos = 0;
      draw();
      bPlay.textContent = '⏸ Pause';
      timer = setInterval(function () {
        if (pos >= total) { stopAuto(); return; }
        pos++;
        draw();
      }, 850);
    });

    draw();
    xBtn.focus();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', injectButton);
  else injectButton();
})();
