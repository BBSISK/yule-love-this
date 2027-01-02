/* Reusable "Share moving teaser + link" helper using Web Share API (files + caption) for WhatsApp. */
(function () {
  'use strict';

  var SUPPORTED = [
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

  function share(tplKey, shareText, statusEl, btnEl, opts) {
    var item = TEASERS[tplKey];
    if (!item) return Promise.resolve(false);
    opts = opts || {};
    var qs = [];
    if (opts.to) qs.push('to=' + encodeURIComponent(String(opts.to).trim()));
    if (opts.from) qs.push('from=' + encodeURIComponent(String(opts.from).trim()));
    if (opts.title) qs.push('title=' + encodeURIComponent(String(opts.title).trim()));
    var url = item.endpoint + (qs.length ? '?' + qs.join('&') : '');
    var orig = btnEl ? btnEl.textContent : '';
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Creating personalised GIF…'; }
    if (statusEl) statusEl.textContent = '';

    return fetch(url)
      .then(function (r) {
        if (!r.ok) throw new Error('Could not load teaser GIF.');
        return r.blob();
      })
      .then(function (blob) {
        var fname = tplKey + '-teaser.' + item.ext;
        var file = new File([blob], fname, { type: item.mime });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          return navigator.share({ files: [file], text: shareText || '' })
            .then(function () { return true; })
            .catch(function (err) {
              if (err && err.name === 'AbortError') return false;
              throw err;
            });
        }
        // Desktop / unsupported browser fallback: download GIF + copy link caption
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = fname;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        if (shareText && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(shareText).catch(function () {});
        }
        if (statusEl) statusEl.textContent = 'GIF downloaded & message copied — drop it in WhatsApp!';
        return true;
      })
      .catch(function (e) {
        if (statusEl) statusEl.textContent = (e && e.message) || 'Could not share teaser.';
        return false;
      })
      .finally(function () {
        if (btnEl) { btnEl.disabled = false; btnEl.textContent = orig; }
      });
  }

  window.YLT = window.YLT || {};
  window.YLT.teaserShare = { hasTeaser: hasTeaser, share: share };
})();
