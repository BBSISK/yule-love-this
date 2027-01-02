/* Reusable "Share moving teaser + link" helper using Web Share API (files + caption) for WhatsApp. */
(function () {
  'use strict';

  var SUPPORTED = [
    'bday-dino', 'bday-football', 'bday-fairy', 'bday-fizz',
    'bday-candles', 'bday-space', 'bday-unicorn', 'bday-dog',
    'sky-lantern', 'nye-champagne', 'nye-countdown', 'nye-dog',
    'nye-bed-by-10', 'nye-survival', 'nye-fortune', 'new-year',
    'birthday', 'congratulations', 'anniversary', 'thank-you', 'candle'
  ];
  var TEASERS = {};
  SUPPORTED.forEach(function (k) {
    TEASERS[k] = { endpoint: '/api/teaser/' + k, mime: 'image/gif', ext: 'gif' };
  });

  function hasTeaser(tplKey) {
    return !!TEASERS[tplKey];
  }

  var CACHE = {};

  function buildUrl(tplKey, opts) {
    var item = TEASERS[tplKey];
    if (!item) return null;
    opts = opts || {};
    var qs = [];
    if (opts.to) qs.push('to=' + encodeURIComponent(String(opts.to).trim()));
    if (opts.from) qs.push('from=' + encodeURIComponent(String(opts.from).trim()));
    if (opts.title) qs.push('title=' + encodeURIComponent(String(opts.title).trim()));
    return item.endpoint + (qs.length ? '?' + qs.join('&') : '');
  }

  function prefetch(tplKey, opts) {
    var item = TEASERS[tplKey];
    var url = buildUrl(tplKey, opts);
    if (!item || !url || CACHE[url]) return Promise.resolve(CACHE[url] || null);
    return fetch(url)
      .then(function (r) { return r.ok ? r.blob() : null; })
      .then(function (blob) {
        if (!blob) return null;
        var fname = tplKey + '-teaser.' + item.ext;
        CACHE[url] = { blob: blob, file: new File([blob], fname, { type: item.mime }), fname: fname };
        return CACHE[url];
      })
      .catch(function () { return null; });
  }

  function fallbackDownload(entry, shareText, statusEl) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(entry.blob);
    a.download = entry.fname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    if (shareText && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareText).catch(function () {});
    }
    if (statusEl) statusEl.textContent = 'GIF downloaded & message copied — drop it in WhatsApp!';
  }

  function share(tplKey, shareText, statusEl, btnEl, opts) {
    var item = TEASERS[tplKey];
    var url = buildUrl(tplKey, opts);
    if (!item || !url) return Promise.resolve(false);
    var readyLabel = '🎬 Send moving teaser + link';
    if (statusEl) statusEl.textContent = '';

    // 1) Fast synchronous path: already prefetched -> fresh user gesture for navigator.share!
    var cached = CACHE[url];
    if (cached) {
      if (navigator.canShare && navigator.canShare({ files: [cached.file] })) {
        return navigator.share({ files: [cached.file], text: shareText || '' })
          .then(function () { return true; })
          .catch(function (err) {
            if (err && err.name === 'AbortError') return false;
            fallbackDownload(cached, shareText, statusEl);
            return false;
          });
      }
      fallbackDownload(cached, shareText, statusEl);
      return Promise.resolve(true);
    }

    // 2) Not cached yet: fetch now, then ask for 1 quick tap so navigator.share runs inside a fresh gesture.
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Creating personalised GIF…'; }
    return fetch(url)
      .then(function (r) {
        if (!r.ok) throw new Error('Could not load teaser GIF.');
        return r.blob();
      })
      .then(function (blob) {
        var fname = tplKey + '-teaser.' + item.ext;
        CACHE[url] = { blob: blob, file: new File([blob], fname, { type: item.mime }), fname: fname };
        if (navigator.canShare && navigator.canShare({ files: [CACHE[url].file] })) {
          if (btnEl) btnEl.textContent = '✅ GIF ready — tap to send!';
          if (statusEl) statusEl.textContent = 'Tap the button once more to open your Share Sheet.';
          return false;
        }
        fallbackDownload(CACHE[url], shareText, statusEl);
        if (btnEl) btnEl.textContent = readyLabel;
        return true;
      })
      .catch(function (e) {
        if (statusEl) statusEl.textContent = (e && e.message) || 'Could not share teaser.';
        if (btnEl) btnEl.textContent = readyLabel;
        return false;
      })
      .finally(function () {
        if (btnEl) btnEl.disabled = false;
      });
  }

  window.YLT = window.YLT || {};
  window.YLT.teaserShare = { hasTeaser: hasTeaser, prefetch: prefetch, share: share };
})();
