/* Small site-wide helpers. No inline scripts anywhere, so the Content-Security-Policy can stay strict. */
(function () {
  const csrf = () => (document.querySelector('meta[name="csrf-token"]') || {}).content || '';
  window.YLT = window.YLT || {};
  window.YLT.csrf = csrf;

  // Home Screen app: keep the browser's install offer so the "Add to Home Screen" chip can show it when tapped.
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); window.YLT.installPrompt = e; });
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () { /* the site works without it */ }); });
  }

  document.addEventListener('submit', function (e) {
    const msg = e.target.getAttribute && e.target.getAttribute('data-confirm');
    if (msg && !window.confirm(msg)) e.preventDefault();
  });

  function fmtAgo(ts) {
    const mins = Math.floor((Date.now() - ts) / 60000);
    if (mins < 2) return 'just now';
    if (mins < 60) return mins + 'm ago';
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return hrs + 'h ago';
    return Math.floor(hrs / 24) + 'd ago';
  }

  document.querySelectorAll('[data-wa]').forEach(function (a) {
    a.href = 'https://wa.me/?text=' + encodeURIComponent(a.getAttribute('data-wa'));
    const nudgeKey = a.getAttribute('data-nudge-key');
    if (nudgeKey) {
      const opp = a.getAttribute('data-nudge-name') || 'them';
      const paintNudged = function (ts) {
        a.classList.remove('btn-wa');
        a.classList.add('btn-ghost');
        a.textContent = '✓ Nudged ' + opp + ' (' + fmtAgo(ts) + ')';
      };
      try {
        const prev = Number(localStorage.getItem(nudgeKey) || 0);
        if (prev > 0) paintNudged(prev);
      } catch (e) {}
      a.addEventListener('click', function (e) {
        let prev = 0;
        try { prev = Number(localStorage.getItem(nudgeKey) || 0); } catch (err) {}
        if (prev > 0) {
          if (!window.confirm('You already nudged ' + opp + ' (' + fmtAgo(prev) + ') for this move. Send another nudge on WhatsApp?')) {
            e.preventDefault();
            return;
          }
        } else if (a.getAttribute('data-nudge-early') === '1') {
          const left = a.getAttribute('data-nudge-left') || 'under 48h';
          if (!window.confirm(opp + ' still has ' + left + ' before a normal 48h nudge. Send a nudge early on WhatsApp anyway?')) {
            e.preventDefault();
            return;
          }
        }
        const now = Date.now();
        try { localStorage.setItem(nudgeKey, String(now)); } catch (err) {}
        paintNudged(now);
      });
    }
  });

  document.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', async function () {
      const text = b.getAttribute('data-copy');
      try { await navigator.clipboard.writeText(text); } catch (err) {
        const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select();
        try { document.execCommand('copy'); } catch (e2) {} t.remove();
      }
      const old = b.textContent; b.textContent = 'Copied ✓'; setTimeout(function () { b.textContent = old; }, 1600);
    });
  });
})();
