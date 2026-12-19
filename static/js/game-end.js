/* Unified End-of-Game Celebration / Outcome Screen & Rivalry Breakdown
 * Self-hosted, CSP-safe (no innerHTML, no external dependencies).
 */
(function () {
  'use strict';

  var celebratedKeys = {};

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function formatRecord(rec, role, myName, oppName) {
    var mine = role === 'a' ? rec.a : rec.b;
    var theirs = role === 'a' ? rec.b : rec.a;
    var d = rec.draw || 0;
    var line = myName + ' ' + mine + '–' + theirs + ' ' + oppName;
    if (d > 0) line += ' (' + d + ' draw' + (d === 1 ? '' : 's') + ')';
    return line;
  }

  function winReasonText(state, outcome) {
    var last = state.lastMove || {};
    var reason = '';
    if (state.endReason === 'timeout' || last.note === 'timeout' || /out of time/i.test(state.resultLabel || '')) {
      reason = outcome === 'won' ? 'Victory on time' : 'Ran out of time';
    } else if (state.endReason === 'checkmate' || /checkmate/i.test(state.resultLabel || '')) {
      reason = 'Checkmate';
    } else if (state.gameType === 'connect4' && outcome !== 'draw') {
      reason = 'Four in a row';
    } else if (state.gameType === 'battleship' && outcome !== 'draw') {
      reason = 'Entire fleet sunk';
    } else if (state.gameType === 'draughts' && outcome !== 'draw') {
      reason = 'Board cleared';
    } else if (state.resultLabel) {
      reason = state.resultLabel;
    }
    var moves = state.moveCount || 0;
    if (moves > 0) {
      var m = moves + ' move' + (moves === 1 ? '' : 's');
      return reason ? reason + ' · ' + m : 'Finished in ' + m;
    }
    return reason;
  }

  function fireConfetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    var canvas = document.createElement('canvas');
    canvas.className = 'game-confetti-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);

    var ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.remove();
      return;
    }

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = window.innerWidth;
    var h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.scale(dpr, dpr);

    var colors = ['#f7d774', '#ffd86b', '#f2b84b', '#fff1b8', '#ffffff', '#e0a938'];
    var pieces = [];
    var count = 90;
    for (var i = 0; i < count; i++) {
      pieces.push({
        x: w * 0.5 + (Math.random() - 0.5) * w * 0.45,
        y: h * 0.22 + (Math.random() - 0.5) * 40,
        vx: (Math.random() - 0.5) * 9,
        vy: -5 - Math.random() * 7,
        size: 5 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
        color: colors[i % colors.length],
        shape: i % 3 === 0 ? 'circle' : 'rect'
      });
    }

    var start = performance.now();
    var duration = 2600;

    function tick(now) {
      var elapsed = now - start;
      if (elapsed >= duration) {
        canvas.remove();
        return;
      }
      ctx.clearRect(0, 0, w, h);
      var fade = elapsed > 1800 ? Math.max(0, 1 - (elapsed - 1800) / 800) : 1;
      ctx.globalAlpha = fade;

      for (var i = 0; i < pieces.length; i++) {
        var p = pieces[i];
        p.vy += 0.22;
        p.vx *= 0.992;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
        }
        ctx.restore();
      }
      requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);
  }

  function render(host, state) {
    if (!host || !state) return;
    clear(host);

    if (state.status === 'active') {
      host.hidden = true;
      return;
    }

    var myRole = state.role === 'a' ? 'a' : 'b';
    var winRole = state.status === 'won_a' ? 'a' : state.status === 'won_b' ? 'b' : null;
    var outcome = winRole === null ? 'draw' : winRole === myRole ? 'won' : 'lost';

    var myName = state.myName || 'You';
    var oppName = state.oppName || 'Opponent';

    var card = el('section', 'panel game-end-card is-' + outcome);
    card.setAttribute('aria-live', 'polite');

    var iconTxt = outcome === 'won' ? '🏆' : outcome === 'lost' ? '🤝' : '⚖️';
    var titleTxt =
      outcome === 'won'
        ? 'You Won! 🏆'
        : outcome === 'lost'
        ? 'Hard luck — good game!'
        : "It's a Draw! 🤝";
    var subTxt =
      outcome === 'won'
        ? 'Well played, ' + myName + '! Bragging rights are yours.'
        : outcome === 'lost'
        ? oppName + ' took this one — want a shot at revenge?'
        : 'All square between ' + myName + ' and ' + oppName + '.';

    var hero = el('div', 'game-end-hero');
    hero.appendChild(el('div', 'game-end-icon', iconTxt));
    hero.appendChild(el('h2', 'game-end-title', titleTxt));
    hero.appendChild(el('p', 'game-end-sub', subTxt));

    var reason = winReasonText(state, outcome);
    if (reason) {
      hero.appendChild(el('span', 'game-end-reason', reason));
    }
    card.appendChild(hero);

    var rivalry = state.rivalry;
    if (rivalry && rivalry.thisGame && rivalry.overall) {
      var rivBox = el('div', 'game-end-rivalry');

      var thisRow = el('div', 'rivalry-row');
      thisRow.appendChild(el('span', 'rivalry-label', rivalry.thisGame.label || 'This game'));
      thisRow.appendChild(el('strong', 'rivalry-score', formatRecord(rivalry.thisGame, myRole, myName, oppName)));
      rivBox.appendChild(thisRow);

      var allRow = el('div', 'rivalry-row is-overall');
      allRow.appendChild(el('span', 'rivalry-label', 'All games'));
      allRow.appendChild(el('strong', 'rivalry-score', formatRecord(rivalry.overall, myRole, myName, oppName)));
      rivBox.appendChild(allRow);

      if (Array.isArray(rivalry.byGame) && rivalry.byGame.length > 1) {
        var details = el('details', 'rivalry-breakdown');
        details.appendChild(el('summary', 'rivalry-summary', 'By game (' + rivalry.byGame.length + ')'));
        var list = el('ul', 'rivalry-list');
        rivalry.byGame.forEach(function (g) {
          var li = el('li');
          li.appendChild(el('span', 'rivalry-label', g.label));
          li.appendChild(el('span', 'rivalry-mini-score', formatRecord(g, myRole, myName, oppName)));
          list.appendChild(li);
        });
        details.appendChild(list);
        rivBox.appendChild(details);
      }

      card.appendChild(rivBox);
    }

    var ctaWrap = el('div', 'game-end-ctas');
    var pickGame = el('a', 'btn btn-ghost game-end-cta', '🎮 Pick another game');
    pickGame.href = '/create?cat=games';
    var makeCard = el('a', 'btn btn-ghost game-end-cta', '✨ Make a greeting card');
    makeCard.href = '/create';
    ctaWrap.appendChild(pickGame);
    ctaWrap.appendChild(makeCard);
    card.appendChild(ctaWrap);

    host.appendChild(card);
    host.hidden = false;

    if (outcome === 'won') {
      var key = (state.token || state.id || state.gameType || 'g') + ':' + (state.moveCount || 0) + ':' + state.status;
      if (!celebratedKeys[key]) {
        celebratedKeys[key] = true;
        fireConfetti();
      }
    }
  }

  window.YLT = window.YLT || {};
  window.YLT.gameEnd = { render: render };
})();
