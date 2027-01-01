/* Reusable "Share moving teaser + link" helper using Web Share API (files + caption) for WhatsApp. */
(function () {
  'use strict';

  var TEASERS = {
    'sky-lantern': '/static/media/teaser-sky-lantern.mp4'
  };

  function hasTeaser(tplKey) {
    return !!TEASERS[tplKey];
  }

  function share(tplKey, shareText, statusEl, btnEl) {
    var url = TEASERS[tplKey];
    if (!url) return Promise.resolve(false);
    var orig = btnEl ? btnEl.textContent : '';
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Preparing teaser…'; }
    if (statusEl) statusEl.textContent = '';

    return fetch(url)
      .then(function (r) {
        if (!r.ok) throw new Error('Could not load teaser video.');
        return r.blob();
      })
      .then(function (blob) {
        var file = new File([blob], tplKey + '-teaser.mp4', { type: 'video/mp4' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          return navigator.share({ files: [file], text: shareText || '' })
            .then(function () { return true; })
            .catch(function (err) {
              if (err && err.name === 'AbortError') return false;
              throw err;
            });
        }
        // Desktop / unsupported browser fallback: download clip + copy link caption
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = tplKey + '-teaser.mp4';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        if (shareText && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(shareText).catch(function () {});
        }
        if (statusEl) statusEl.textContent = 'Teaser downloaded & message copied — attach it in WhatsApp!';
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
