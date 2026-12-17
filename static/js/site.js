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

  document.querySelectorAll('[data-wa]').forEach(function (a) {
    a.href = 'https://wa.me/?text=' + encodeURIComponent(a.getAttribute('data-wa'));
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
