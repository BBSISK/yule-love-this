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
    if (state.endReason === 'resign') {
      reason = outcome === 'won' ? (state.oppName || 'Opponent') + ' resigned' : 'You resigned';
    } else if (state.endReason === 'timeout' || last.note === 'timeout' || /out of time/i.test(state.resultLabel || '')) {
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

  function checkIdentity(state) {
    if (!state || !state.seriesId || !state.role || state.status !== 'active') return;
    var top = document.querySelector('.game-top');
    if (!top) return;
    var key = 'ylt_role_' + state.seriesId;
    var saved = '';
    try { saved = localStorage.getItem(key) || ''; } catch (e) {}
    var warn = top.querySelector('.ylt-wrong-link');
    if (!saved) {
      // Remember the role the first time this device opens a game link (only on active play)
      try { localStorage.setItem(key, state.role); } catch (e) {}
      if (warn) warn.hidden = true;
      return;
    }
    if (saved !== state.role) {
      if (!warn) {
        warn = el('div', 'ylt-wrong-link');
        warn.style.cssText = 'margin:.5rem auto 0;max-width:440px;padding:.55rem .8rem;border-radius:12px;background:rgba(255,193,7,.16);border:1px solid rgba(255,193,7,.55);color:#ffe499;font-size:.86rem;font-weight:700;text-align:center;';
        top.appendChild(warn);
      }
      warn.textContent = '⚠️ Heads up — this is ' + (state.myName || 'your opponent') + '’s private link (you previously played as ' + (state.oppName || 'the other player') + ' on this device).';
      warn.hidden = false;
    } else if (warn) {
      warn.hidden = true;
    }
  }

  function render(host, state) {
    checkIdentity(state);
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

  function renderRestart(host, state, onUpdate) {
    if (!host || !state) return;
    clear(host);

    if (state.status !== 'active' || !state.restartRequestUrl) {
      host.hidden = true;
      return;
    }

    var myRole = state.role === 'a' ? 'a' : 'b';
    var reqBy = state.restartRequestedBy;
    var oppName = state.oppName || 'Opponent';

    if (reqBy && reqBy !== myRole) {
      var banner = el('div', 'panel game-restart-banner');
      banner.appendChild(el('strong', 'gr-title', '↺ ' + oppName + ' asked to restart this game'));
      banner.appendChild(el('p', 'small muted gr-sub', 'Accepting starts a fresh board with no win or loss recorded.'));
      var row = el('div', 'gr-btns');
      var acceptBtn = el('button', 'btn', 'Accept restart');
      acceptBtn.type = 'button';
      var declineBtn = el('button', 'btn btn-ghost', 'Keep playing');
      declineBtn.type = 'button';
      row.appendChild(acceptBtn);
      row.appendChild(declineBtn);
      banner.appendChild(row);
      var err = el('p', 'react-err');
      banner.appendChild(err);
      host.appendChild(banner);
      host.hidden = false;

      acceptBtn.addEventListener('click', function () {
        acceptBtn.disabled = true;
        declineBtn.disabled = true;
        err.textContent = '';
        fetch(state.restartRespondUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accept: true })
        }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }); })
          .then(function (res) {
            if (!res.ok) throw new Error(res.body.error || 'Could not restart.');
            location.href = res.body.myUrl;
          })
          .catch(function (e) {
            err.textContent = e.message;
            acceptBtn.disabled = false;
            declineBtn.disabled = false;
          });
      });

      declineBtn.addEventListener('click', function () {
        declineBtn.disabled = true;
        acceptBtn.disabled = true;
        fetch(state.restartRespondUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accept: false })
        }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }); })
          .then(function (res) {
            if (!res.ok) throw new Error(res.body.error || 'Could not respond.');
            if (onUpdate) onUpdate(res.body);
          })
          .catch(function (e) {
            err.textContent = e.message;
            declineBtn.disabled = false;
            acceptBtn.disabled = false;
          });
      });
      return;
    }

    if (reqBy === myRole) {
      var waitBox = el('div', 'game-restart-pending');
      waitBox.appendChild(el('span', 'small muted', '↺ Restart requested — waiting for ' + oppName + ' to accept.'));
      var cancelBtn = el('button', 'btn btn-ghost btn-sm', 'Cancel');
      cancelBtn.type = 'button';
      waitBox.appendChild(cancelBtn);
      host.appendChild(waitBox);
      host.hidden = false;

      cancelBtn.addEventListener('click', function () {
        cancelBtn.disabled = true;
        fetch(state.restartRespondUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accept: false })
        }).then(function (r) { return r.json(); })
          .then(function (b) { if (b && b.status && onUpdate) onUpdate(b); })
          .catch(function () { cancelBtn.disabled = false; });
      });
      return;
    }

    var menu = el('details', 'game-actions-menu');
    menu.appendChild(el('summary', 'game-actions-summary', '↺ Restart or resign'));
    var inner = el('div', 'game-actions-body');

    var reqBtn = el('button', 'btn btn-ghost', 'Request restart (no score)');
    reqBtn.type = 'button';
    var resignBtn = el('button', 'btn btn-ghost is-danger-ghost', 'Resign game');
    resignBtn.type = 'button';
    var confirmRow = el('div', 'gr-btns');
    confirmRow.hidden = true;
    var confirmYes = el('button', 'btn', 'Yes, resign');
    confirmYes.type = 'button';
    var confirmNo = el('button', 'btn btn-ghost', 'Cancel');
    confirmNo.type = 'button';
    confirmRow.appendChild(confirmYes);
    confirmRow.appendChild(confirmNo);

    var actErr = el('p', 'react-err');
    inner.appendChild(reqBtn);
    inner.appendChild(resignBtn);
    inner.appendChild(confirmRow);
    inner.appendChild(actErr);
    menu.appendChild(inner);
    host.appendChild(menu);
    host.hidden = false;

    reqBtn.addEventListener('click', function () {
      reqBtn.disabled = true;
      actErr.textContent = '';
      fetch(state.restartRequestUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' } })
        .then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error(res.body.error || 'Could not request restart.');
          if (onUpdate) onUpdate(res.body);
        })
        .catch(function (e) {
          actErr.textContent = e.message;
          reqBtn.disabled = false;
        });
    });

    resignBtn.addEventListener('click', function () {
      resignBtn.hidden = true;
      confirmRow.hidden = false;
    });

    confirmNo.addEventListener('click', function () {
      confirmRow.hidden = true;
      resignBtn.hidden = false;
    });

    confirmYes.addEventListener('click', function () {
      confirmYes.disabled = true;
      confirmNo.disabled = true;
      actErr.textContent = '';
      fetch(state.resignUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' } })
        .then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error(res.body.error || 'Could not resign.');
          if (onUpdate) onUpdate(res.body);
        })
        .catch(function (e) {
          actErr.textContent = e.message;
          confirmYes.disabled = false;
          confirmNo.disabled = false;
        });
    });
  }

  function urlBase64ToUint8Array(base64String) {
    var padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    var raw = window.atob(base64);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function isIOS() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent || '') && !window.MSStream;
  }

  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }

  function renderPush(host, state) {
    // Web Push opt-in intentionally hidden — all game comms stay inside WhatsApp.
    if (host) host.hidden = true;
    return;
    if (!host || !state) return;
    clear(host);

    if (state.status !== 'active' || !state.pushEnabled || !state.vapidPublicKey) {
      host.hidden = true;
      return;
    }

    var supported = ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window);
    var iosNeedsInstall = isIOS() && !isStandalone();

    var card = el('div', 'push-optin');
    if (state.myPushSubscribed) {
      card.classList.add('is-on');
      var onText = el('span', 'push-optin-label', '🔔 Turn alerts on — you’ll get buzzed when ' + (state.oppName || 'your opponent') + ' plays.');
      var muteBtn = el('button', 'btn btn-ghost btn-sm', 'Mute');
      muteBtn.type = 'button';
      card.appendChild(onText);
      card.appendChild(muteBtn);
      host.appendChild(card);
      host.hidden = false;

      muteBtn.addEventListener('click', function () {
        muteBtn.disabled = true;
        var doUnsub = function (endpoint) {
          fetch(state.pushUnsubscribeUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint: endpoint || '' }),
          }).then(function () {
            state.myPushSubscribed = false;
            renderPush(host, state);
          }).catch(function () { muteBtn.disabled = false; });
        };
        if (navigator.serviceWorker) {
          navigator.serviceWorker.getRegistration('/').then(function (reg) {
            return reg ? reg.pushManager.getSubscription() : null;
          }).then(function (sub) {
            if (sub) {
              var ep = sub.endpoint;
              sub.unsubscribe().catch(function () {}).finally(function () { doUnsub(ep); });
            } else {
              doUnsub('');
            }
          }).catch(function () { doUnsub(''); });
        } else {
          doUnsub('');
        }
      });
      return;
    }

    var head = el('div', 'push-optin-head');
    head.appendChild(el('strong', 'push-optin-title', '🔔 Instant turn alerts (optional & free)'));
    card.appendChild(head);

    if (iosNeedsInstall) {
      var steps = el('p', 'push-optin-sub', 'On iPhone/iPad: tap Share ↑ → Add to Home Screen once (covers all 7 games), then open the app and tap Notify me.');
      card.appendChild(steps);
      card.appendChild(el('p', 'push-optin-safe', 'No problem if you skip — WhatsApp notifications keep working just the same.'));
      host.appendChild(card);
      host.hidden = false;
      return;
    }

    if (!supported) {
      host.hidden = true;
      return;
    }

    var subLine = el('p', 'push-optin-sub', 'Get a free phone alert the moment ' + (state.oppName || 'your opponent') + ' moves.');
    var actions = el('div', 'push-optin-actions');
    var allowBtn = el('button', 'btn btn-sm', 'Turn on alerts');
    allowBtn.type = 'button';
    var errEl = el('span', 'push-optin-err');
    actions.appendChild(allowBtn);
    actions.appendChild(errEl);

    card.appendChild(subLine);
    card.appendChild(actions);
    card.appendChild(el('p', 'push-optin-safe', 'No problem if you skip — WhatsApp notifications keep working just the same.'));
    host.appendChild(card);
    host.hidden = false;

    allowBtn.addEventListener('click', function () {
      allowBtn.disabled = true;
      errEl.textContent = '';
      Notification.requestPermission().then(function (perm) {
        if (perm !== 'granted') {
          errEl.textContent = 'Blocked — WhatsApp links still work!';
          allowBtn.disabled = false;
          return;
        }
        return navigator.serviceWorker.register('/sw.js', { scope: '/' })
          .then(function () { return navigator.serviceWorker.ready; })
          .then(function (reg) {
            return reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlBase64ToUint8Array(state.vapidPublicKey),
            });
          })
          .then(function (sub) {
            return fetch(state.pushSubscribeUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ subscription: sub.toJSON() }),
            });
          })
          .then(function (r) {
            if (!r.ok) throw new Error('Could not save alert preference.');
            state.myPushSubscribed = true;
            renderPush(host, state);
          });
      }).catch(function () {
        errEl.textContent = 'Could not enable — WhatsApp still works.';
        allowBtn.disabled = false;
      });
    });
  }

  function sentKey(state) {
    if (!state || !state.oppUrl) return '';
    return 'ylt_wa_sent_' + state.oppUrl + '_' + (state.moveCount || 0) + '_' + (state.status || '');
  }

  function applyHandoff(box, waBtn, state) {
    if (!box || !waBtn || !state || !state.shareText) return;
    var badge = box.querySelector('.rsvp-check');
    var title = box.querySelector('.rsvp-confirm-title');
    var sub = box.querySelector('#ch-handoff-sub, #c4-handoff-sub, #dr-handoff-sub, #dt-handoff-sub, #bs-handoff-sub, #handoff-sub');
    var key = sentKey(state);
    var alreadyOpened = false;
    try { alreadyOpened = !!(key && localStorage.getItem(key) === '1'); } catch (e) {}
    var opp = state.oppName || 'your opponent';

    var paint = function (opened) {
      box.classList.toggle('is-pending', !opened);
      if (badge) badge.textContent = opened ? '✓' : '2';
      if (opened) {
        if (title) title.textContent = 'WhatsApp opened for ' + opp + '!';
        if (sub) sub.textContent = 'If you hit Send in WhatsApp, you’re all done. Tap below to resend anytime.';
      } else {
        if (title) {
          title.textContent = state.status !== 'active'
            ? 'Step 2 of 2 — Send final board to ' + opp
            : (state.moveCount === 0 ? 'Step 2 of 2 — Send challenge to ' + opp : 'Step 2 of 2 — Now tell ' + opp + '!');
        }
        if (sub) sub.textContent = opp + ' hasn’t been notified yet — tap below to send on WhatsApp.';
      }
    };

    paint(alreadyOpened);
    if (waBtn.dataset.yltBoundKey !== key) {
      waBtn.dataset.yltBoundKey = key;
      waBtn.addEventListener('click', function () {
        try { if (key) localStorage.setItem(key, '1'); } catch (e) {}
        paint(true);
      });
    }

    // Subtle 1-tap friendly nudge link after 48h idle
    var nudgeEl = box.querySelector('.ylt-nudge-link');
    var idle = state.idleHours || 0;
    var threshold = 48;
    if (state.status === 'active' && state.nudgeText && idle >= threshold) {
      var nKey = 'ylt_nudge_' + (state.id || '') + '_' + (state.moveCount || 0);
      var fmtNudgeAgo = function (ts) {
        var mins = Math.floor((Date.now() - ts) / 60000);
        if (mins < 2) return 'just now';
        if (mins < 60) return mins + 'm ago';
        var hrs = Math.floor(mins / 60);
        if (hrs < 24) return hrs + 'h ago';
        return Math.floor(hrs / 24) + 'd ago';
      };
      if (!nudgeEl) {
        nudgeEl = el('a', 'btn btn-ghost btn-sm ylt-nudge-link', '👋 Send a friendly nudge');
        nudgeEl.target = '_blank';
        nudgeEl.rel = 'noopener';
        box.appendChild(nudgeEl);
      }
      nudgeEl.href = 'https://wa.me/?text=' + encodeURIComponent(state.nudgeText);
      var prevNudge = 0;
      try { prevNudge = Number(localStorage.getItem(nKey) || 0); } catch (e) {}
      nudgeEl.textContent = prevNudge > 0
        ? '✓ Nudged ' + opp + ' (' + fmtNudgeAgo(prevNudge) + ')'
        : '👋 Nudge ' + opp + ' (' + (idle >= 24 ? Math.floor(idle / 24) + 'd' : Math.floor(idle) + 'h') + ' quiet)';
      if (nudgeEl.dataset.yltNudgeKey !== nKey) {
        nudgeEl.dataset.yltNudgeKey = nKey;
        nudgeEl.addEventListener('click', function (ev) {
          var prev = 0;
          try { prev = Number(localStorage.getItem(nKey) || 0); } catch (e) {}
          if (prev > 0 && !window.confirm('You already nudged ' + opp + ' (' + fmtNudgeAgo(prev) + ') for this move. Send another nudge on WhatsApp?')) {
            ev.preventDefault();
            return;
          }
          var now = Date.now();
          try { localStorage.setItem(nKey, String(now)); } catch (e) {}
          nudgeEl.textContent = '✓ Nudged ' + opp + ' (just now)';
        });
      }
      nudgeEl.hidden = false;
    } else if (nudgeEl) {
      nudgeEl.hidden = true;
    }
  }

  var liveTimer = 0;
  var liveKey = '';
  var liveStartedAt = 0;
  var liveVisBound = false;
  var liveActiveCtx = null;

  function stopLiveWatch() {
    if (liveTimer) {
      clearTimeout(liveTimer);
      liveTimer = 0;
    }
  }

  function renderLivePill(ctx, text, online, showRetry) {
    if (!ctx || !ctx.host) return;
    var pill = ctx.host.querySelector('.game-live-pill');
    if (!pill) {
      pill = el('div', 'game-live-pill');
      pill.appendChild(el('span', 'game-live-dot'));
      pill.appendChild(el('span', 'game-live-text'));
      ctx.host.appendChild(pill);
    }
    pill.classList.toggle('is-online', !!online);
    var txt = pill.querySelector('.game-live-text');
    if (txt) txt.textContent = text;
    var retry = pill.querySelector('.ylt-live-retry');
    if (showRetry) {
      if (!retry) {
        retry = el('button', 'btn btn-ghost btn-sm ylt-live-retry', 'Check now');
        retry.type = 'button';
        retry.style.padding = '.15rem .55rem';
        retry.style.fontSize = '.78rem';
        retry.addEventListener('click', function () {
          liveStartedAt = Date.now();
          scheduleLiveTick(50);
        });
        pill.appendChild(retry);
      }
      retry.hidden = false;
    } else if (retry) {
      retry.hidden = true;
    }
    pill.hidden = false;
  }

  function hideLivePill(host) {
    if (!host) return;
    var pill = host.querySelector('.game-live-pill');
    if (pill) pill.hidden = true;
  }

  function scheduleLiveTick(delayMs) {
    stopLiveWatch();
    liveTimer = setTimeout(runLivePoll, delayMs);
  }

  function runLivePoll() {
    var ctx = liveActiveCtx;
    if (!ctx || !ctx.state || ctx.state.status !== 'active' || ctx.state.isMyTurn || !ctx.state.pollUrl) {
      stopLiveWatch();
      return;
    }
    if (document.hidden) {
      return;
    }
    var elapsedSec = (Date.now() - liveStartedAt) / 1000;
    if (elapsedSec > 420) {
      stopLiveWatch();
      renderLivePill(ctx, 'Paused auto-check to save battery', false, true);
      return;
    }
    var s = ctx.state;
    var qs = '?mc=' + encodeURIComponent(String(s.moveCount || 0))
      + '&st=' + encodeURIComponent(String(s.status || ''))
      + '&tr=' + encodeURIComponent(String(s.turn || ''));
    fetch(s.pollUrl + qs, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (body) {
        if (!body || liveActiveCtx !== ctx) return;
        if (body.changed && body.state && typeof ctx.onUpdate === 'function') {
          stopLiveWatch();
          ctx.onUpdate(body.state);
          return;
        }
        var opp = s.oppName || 'Opponent';
        if (body.oppOnline) {
          renderLivePill(ctx, opp + ' is on the board — auto-updating live', true, false);
        } else {
          renderLivePill(ctx, 'Auto-checking for ' + opp + '’s move…', false, false);
        }
        var nextDelay = elapsedSec < 120 ? 4000 : 10000;
        scheduleLiveTick(nextDelay);
      })
      .catch(function () {
        if (liveActiveCtx === ctx) scheduleLiveTick(10000);
      });
  }

  function watchLive(host, state, onUpdate) {
    if (!host || !state || !state.pollUrl || state.status !== 'active' || state.isMyTurn) {
      if (liveActiveCtx && liveActiveCtx.host === host) {
        liveActiveCtx = null;
        liveKey = '';
      }
      stopLiveWatch();
      hideLivePill(host);
      return;
    }
    var nextKey = state.pollUrl + ':' + (state.moveCount || 0) + ':' + (state.turn || '') + ':' + (state.status || '');
    if (nextKey === liveKey && liveActiveCtx && liveActiveCtx.host === host) {
      return;
    }
    liveKey = nextKey;
    liveStartedAt = Date.now();
    liveActiveCtx = { host: host, state: state, onUpdate: onUpdate };
    renderLivePill(liveActiveCtx, 'Auto-checking for ' + (state.oppName || 'opponent') + '’s move…', false, false);

    if (!liveVisBound) {
      liveVisBound = true;
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden && liveActiveCtx) {
          scheduleLiveTick(400);
        } else {
          stopLiveWatch();
        }
      });
    }
    scheduleLiveTick(4000);
  }

  window.YLT = window.YLT || {};
  window.YLT.gameEnd = { render: render };
  window.YLT.gameActions = {
    renderRestart: renderRestart
  };
  window.YLT.gamePush = {
    render: renderPush
  };
  window.YLT.gameHandoff = {
    apply: applyHandoff
  };
  window.YLT.gameLive = {
    watch: watchLive
  };

  /* ---- Low-friction "Challenge someone else" (no login) ---- */
  function initSpawnWidget() {
    var m = (window.location.pathname || '').match(/^\/g\/([A-Za-z0-9_-]{16,32})/);
    if (!m || document.getElementById('spawn-cta')) return;
    var token = m[1];
    var spawnUrl = '/g/' + token + '/spawn';

    var scriptIds = [
      ['ylt-chess', 'chess'],
      ['ylt-c4', 'connect4'],
      ['ylt-bs', 'battleship'],
      ['ylt-dr', 'draughts'],
      ['ylt-dt', 'dots'],
      ['ylt-hm', 'hangman'],
      ['ylt-map', 'map'],
      ['ylt-game', 'tictactoe']
    ];
    var detectedType = 'chess';
    var detectedName = '';
    for (var i = 0; i < scriptIds.length; i++) {
      var node = document.getElementById(scriptIds[i][0]);
      if (node && node.textContent) {
        detectedType = scriptIds[i][1];
        try {
          var p = JSON.parse(node.textContent);
          detectedName = (p && (p.myName || (p.role === 'a' ? p.playerA : p.playerB))) || '';
        } catch (e) {}
        break;
      }
    }

    var host = document.querySelector('.recipient, .game-shell, .narrow, main') || document.body;
    var games = [
      ['map', '🗺️ Craic-the-Map'],
      ['chess', '♟️ Chess'],
      ['connect4', '🔴 Connect Four'],
      ['battleship', '⚓ Battleships'],
      ['draughts', '⛂ Draughts'],
      ['dots', '⬜ Dots & Boxes'],
      ['tictactoe', "❌ X's & O's"],
      ['hangman', '🔤 Hangman']
    ];

    var cta = el('div', 'spawn-cta');
    cta.id = 'spawn-cta';
    var toggle = el('button', 'btn btn-ghost spawn-pill', '⚔️ Challenge someone else (no login)');
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', 'spawn-box');
    cta.appendChild(toggle);

    var box = el('div', 'spawn-box panel');
    box.id = 'spawn-box';
    box.hidden = true;

    var formView = el('div', 'spawn-form-view');
    var head = el('div', 'remix-head');
    var title = el('h3', 'remix-title', 'Challenge a friend');
    var closeBtn = el('button', 'remix-close', '✕');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close');
    head.append(title, closeBtn);
    var sub = el('p', 'small muted remix-sub', 'Start a fresh 1:1 game right here — no account needed.');

    var gameLbl = el('span', 'remix-picker-label', 'Pick a game');
    var gameGrid = el('div', 'spawn-games');
    gameGrid.setAttribute('role', 'group');
    gameGrid.setAttribute('aria-label', 'Choose a game');
    var selectedType = detectedType;
    var gameBtns = [];

    var clockWrap = el('div', 'field');
    clockWrap.id = 'spawn-clock-wrap';
    var clockLbl = el('label', '', 'Turn clock (optional)');
    clockLbl.setAttribute('for', 'spawn-clock');
    var clockSel = el('select');
    clockSel.id = 'spawn-clock';
    var clockOpts = [
      ['0', 'No clock (relaxed)'],
      ['3', '3 min per player'],
      ['5', '5 min per player'],
      ['10', '10 min per player'],
      ['15', '15 min per player'],
      ['30', '30 min per player'],
      ['60', '60 min per player'],
      ['120', '2 hours per player']
    ];
    clockOpts.forEach(function (pair) {
      var o = el('option', '', pair[1]);
      o.value = pair[0];
      clockSel.appendChild(o);
    });
    clockWrap.append(clockLbl, clockSel);

    function syncClockVis() {
      clockWrap.hidden = selectedType !== 'chess';
    }
    syncClockVis();

    games.forEach(function (pair) {
      var b = el('button', 'chip spawn-chip', pair[1]);
      b.type = 'button';
      b.setAttribute('data-game', pair[0]);
      b.setAttribute('aria-pressed', pair[0] === selectedType ? 'true' : 'false');
      b.addEventListener('click', function () {
        selectedType = pair[0];
        gameBtns.forEach(function (x) {
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        syncClockVis();
      });
      gameBtns.push(b);
      gameGrid.appendChild(b);
    });

    var row = el('div', 'remix-row');
    var fMe = el('div', 'field');
    var lMe = el('label', '', 'Your name');
    lMe.setAttribute('for', 'spawn-from');
    var iMe = el('input');
    iMe.type = 'text';
    iMe.id = 'spawn-from';
    iMe.maxLength = 80;
    iMe.placeholder = 'e.g. Barry';
    iMe.value = detectedName;
    fMe.append(lMe, iMe);

    var fOpp = el('div', 'field');
    var lOpp = el('label', '', "Friend's name");
    lOpp.setAttribute('for', 'spawn-to');
    var iOpp = el('input');
    iOpp.type = 'text';
    iOpp.id = 'spawn-to';
    iOpp.maxLength = 80;
    iOpp.placeholder = 'e.g. Sarah';
    fOpp.append(lOpp, iOpp);
    row.append(fMe, fOpp);

    var sendBtn = el('button', 'btn btn-block', 'Create game & start →');
    sendBtn.type = 'button';
    var errEl = el('p', 'react-err');
    errEl.setAttribute('role', 'alert');
    var foot = el('p', 'small muted remix-footnote', 'Free · expires in 14 days · keep your WhatsApp chat for the link');

    formView.append(head, sub, gameLbl, gameGrid, clockWrap, row, sendBtn, errEl, foot);

    var doneView = el('div', 'rsvp-confirm');
    doneView.hidden = true;
    var chk = el('div', 'rsvp-check', '✓');
    chk.setAttribute('aria-hidden', 'true');
    var dTitle = el('h3', 'rsvp-confirm-title', 'Game ready! 🎮');
    var dSub = el('p', 'small muted', 'Open your board to play Move #1, or send the link straight away.');
    var dOpen = el('a', 'btn btn-block', 'Open my board →');
    var dWa = el('a', 'btn btn-wa btn-block', '💬 Send on WhatsApp');
    dWa.target = '_blank';
    dWa.rel = 'noopener';
    var dAgain = el('button', 'btn btn-ghost', 'Start another');
    dAgain.type = 'button';
    var dUpsell = el('p', 'small muted remix-upsell');
    dUpsell.appendChild(document.createTextNode('Want to track all your games? '));
    var dLink = el('a', '', 'Sign in');
    dLink.href = '/create';
    dUpsell.appendChild(dLink);
    dUpsell.appendChild(document.createTextNode('.'));
    doneView.append(chk, dTitle, dSub, dOpen, dWa, dAgain, dUpsell);

    box.append(formView, doneView);

    var banterEl = document.querySelector('#chess-note, #c4-note, #dr-note, #bs-note, #dt-note, #move-note');
    var controlsEl = banterEl && banterEl.closest('.game-controls');
    if (controlsEl && controlsEl.parentNode) {
      // Place Challenge button right after the main move controls (above the moved banter box)
      var afterControls = controlsEl.nextSibling;
      controlsEl.parentNode.insertBefore(cta, afterControls);
      controlsEl.parentNode.insertBefore(box, afterControls);
      // Move optional banter input cleanly to the bottom (keeps ID intact so all game JS reads it normally)
      var banterWrap = el('div', 'game-banter-bottom');
      banterWrap.appendChild(banterEl);
      host.appendChild(banterWrap);
    } else {
      host.append(cta, box);
    }

    function setOpen(open) {
      box.hidden = !open;
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    toggle.addEventListener('click', function () { setOpen(box.hidden); });
    closeBtn.addEventListener('click', function () { setOpen(false); });

    dAgain.addEventListener('click', function () {
      iOpp.value = '';
      errEl.textContent = '';
      doneView.hidden = true;
      formView.hidden = false;
      iOpp.focus();
    });

    sendBtn.addEventListener('click', function () {
      var fromVal = iMe.value.trim();
      var toVal = iOpp.value.trim();
      errEl.textContent = '';
      if (!fromVal) { errEl.textContent = 'Add your name first.'; iMe.focus(); return; }
      if (!toVal) { errEl.textContent = "Add your friend's name."; iOpp.focus(); return; }
      var payload = {
        game_type: selectedType,
        from: fromVal,
        to: toVal
      };
      if (selectedType === 'chess' && clockSel.value !== '0') {
        payload.clock_minutes = parseInt(clockSel.value, 10) || 0;
      }
      var origLabel = sendBtn.textContent;
      sendBtn.disabled = true;
      sendBtn.textContent = 'Creating game…';
      fetch(spawnUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, body: b }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error((res.body && res.body.error) || "Sorry, couldn't create the game.");
          var b = res.body;
          dOpen.href = b.my_url || '#';
          dOpen.textContent = b.turn === 'a' ? 'Open my board (Move #1) →' : 'Open board →';
          dWa.href = 'https://wa.me/?text=' + encodeURIComponent(b.share_text || b.opp_url || '');
          formView.hidden = true;
          doneView.hidden = false;
          doneView.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        })
        .catch(function (e) { errEl.textContent = e.message; })
        .finally(function () { sendBtn.disabled = false; sendBtn.textContent = origLabel; });
    });
  }

  /* ---- Optional max-1/day automated WhatsApp turn reminder ---- */
  function initWaReminderWidget() {
    var m = (window.location.pathname || '').match(/^\/g\/([A-Za-z0-9_-]{16,32})/);
    if (!m || document.getElementById('wa-rem-wrap')) return;
    var endpoint = '/g/' + m[1] + '/whatsapp-reminder';
    fetch(endpoint, { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (info) {
        if (!info || !info.enabled || !info.gameActive) return;
        var host = document.querySelector('.recipient, .game-shell, .narrow, main') || document.body;
        var wrap = el('div', 'panel wa-rem-wrap');
        wrap.id = 'wa-rem-wrap';

        var statusTxt = el('p', 'small muted wa-rem-status', '🔔 Forget it’s your turn? Get 1 WhatsApp nudge/day across all your games (reply STOP anytime).');
        var formRow = el('div', 'wa-rem-row');
        var phoneIn = document.createElement('input');
        phoneIn.type = 'tel';
        phoneIn.placeholder = 'e.g. 087 123 4567';
        phoneIn.className = 'wa-rem-input';
        phoneIn.setAttribute('aria-label', 'Mobile number for WhatsApp turn reminders');
        var saveBtn = el('button', 'btn btn-wa btn-sm', 'Remind me on WhatsApp');
        saveBtn.type = 'button';
        formRow.append(phoneIn, saveBtn);

        var errEl = el('p', 'react-err wa-rem-err');
        errEl.setAttribute('role', 'alert');

        // Discrete 1-line footer link shown ONLY once reminders are already ON
        var footerNote = document.createElement('span');
        footerNote.id = 'wa-rem-footer';
        footerNote.className = 'wa-rem-footer';
        footerNote.appendChild(document.createTextNode(' · Reminders on · '));
        var stopLink = document.createElement('button');
        stopLink.type = 'button';
        stopLink.className = 'wa-rem-stop-link';
        stopLink.textContent = 'Stop';
        footerNote.appendChild(stopLink);

        var tiny = document.querySelector('.tiny-brand');
        if (tiny) tiny.appendChild(footerNote);
        else host.appendChild(footerNote);

        function sync(active) {
          wrap.hidden = !!active;
          footerNote.hidden = !active;
        }
        sync(!!info.active);

        saveBtn.addEventListener('click', function () {
          errEl.textContent = '';
          var ph = phoneIn.value.trim();
          if (!ph) { errEl.textContent = 'Enter your mobile number first.'; phoneIn.focus(); return; }
          saveBtn.disabled = true;
          fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: ph })
          })
            .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, body: b }; }); })
            .then(function (res) {
              if (!res.ok) throw new Error((res.body && res.body.error) || 'Could not enable reminder.');
              phoneIn.value = '';
              sync(true);
            })
            .catch(function (e) { errEl.textContent = e.message; })
            .finally(function () { saveBtn.disabled = false; });
        });

        stopLink.addEventListener('click', function () {
          stopLink.disabled = true;
          fetch(endpoint, { method: 'DELETE' })
            .then(function () { sync(false); })
            .catch(function () {})
            .finally(function () { stopLink.disabled = false; });
        });

        wrap.append(statusTxt, formRow, errEl);
        var spawnCta = document.getElementById('spawn-cta');
        if (spawnCta && spawnCta.parentNode) spawnCta.parentNode.insertBefore(wrap, spawnCta.nextSibling);
        else host.appendChild(wrap);
      })
      .catch(function () {});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { initSpawnWidget(); initWaReminderWidget(); });
  } else {
    initSpawnWidget();
    initWaReminderWidget();
  }
})();
