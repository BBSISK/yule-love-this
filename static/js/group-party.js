/* Shared CSP-safe JS for Group-Signed Cards and Party Disposable Camera. */
(function () {
  'use strict';

  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = String(txt);
    return n;
  }

  function openLightbox(src) {
    try { window.scrollTo(0, window.scrollY); } catch (e) {}
    var ov = el('div', 'letter-overlay ylt-wp-zoom');
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    var box = el('div', 'ylt-wp-zoom-box');
    var img = new Image();
    img.src = src;
    img.alt = 'Photo preview';
    var x = el('button', 'letter-close', '✕');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close photo');
    function close() { ov.remove(); document.removeEventListener('keydown', onK); }
    function onK(ev) { if (ev.key === 'Escape') close(); }
    x.addEventListener('click', close);
    ov.addEventListener('click', function (ev) { if (ev.target === ov) close(); });
    box.append(x, img);
    ov.append(box);
    document.body.append(ov);
    document.addEventListener('keydown', onK);
    x.focus();
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-zoom]');
    if (btn) openLightbox(btn.getAttribute('data-zoom'));
  });

  var OK_PHOTO_TYPES = { 'image/jpeg': 1, 'image/png': 1, 'image/webp': 1, 'image/gif': 1 };
  function normalisePhoto(file) {
    return new Promise(function (resolve) {
      if (!file) return resolve(null);
      var t = (file.type || '').toLowerCase();
      if (OK_PHOTO_TYPES[t]) return resolve(file);
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var maxEdge = 1600;
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          if (!w || !h) { URL.revokeObjectURL(url); return resolve(file); }
          if (Math.max(w, h) > maxEdge) {
            var s = maxEdge / Math.max(w, h);
            w = Math.round(w * s);
            h = Math.round(h * s);
          }
          var c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          c.toBlob(function (blob) {
            URL.revokeObjectURL(url);
            if (!blob) return resolve(file);
            var name = (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg';
            resolve(new File([blob], name, { type: 'image/jpeg' }));
          }, 'image/jpeg', 0.88);
        } catch (e) {
          URL.revokeObjectURL(url);
          resolve(file);
        }
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    });
  }

  /* ---- 1) Create Group Card (/group-card) ---- */
  var gcCreateForm = document.getElementById('gc-create-form');
  if (gcCreateForm) {
    var btn = document.getElementById('gc-create-btn');
    var err = document.getElementById('gc-err');
    var occSel = document.getElementById('gc-occasion');
    var tplGrid = document.getElementById('gc-tpl-grid');
    var tplBtns = tplGrid ? Array.prototype.slice.call(tplGrid.querySelectorAll('.gc-tpl-btn')) : [];
    var defaults = {};
    try { defaults = JSON.parse((tplGrid && tplGrid.getAttribute('data-defaults')) || '{}'); } catch (e) {}
    var activeTpl = tplBtns.find(function (b) { return b.getAttribute('aria-pressed') === 'true'; }) || tplBtns[0];
    var selectedTpl = activeTpl ? activeTpl.getAttribute('data-tpl') : 'birthday';
    var tplManual = false;
    function setTpl(key) {
      selectedTpl = key;
      tplBtns.forEach(function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-tpl') === key ? 'true' : 'false');
      });
    }
    tplBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        tplManual = true;
        setTpl(b.getAttribute('data-tpl'));
      });
    });
    if (occSel) {
      occSel.addEventListener('change', function () {
        if (!tplManual && defaults[occSel.value]) setTpl(defaults[occSel.value]);
      });
      if (defaults[occSel.value]) setTpl(defaults[occSel.value]);
    }
    btn.addEventListener('click', function () {
      err.textContent = '';
      var occ = occSel.value;
      var toVal = document.getElementById('gc-to').value.trim();
      var fromVal = document.getElementById('gc-from').value.trim();
      var titleVal = document.getElementById('gc-title').value.trim();
      if (!toVal) { err.textContent = 'Add who the card is for.'; return; }
      if (!fromVal) { err.textContent = 'Add your name.'; return; }
      btn.disabled = true;
      btn.textContent = 'Creating…';
      fetch('/api/group-cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ occasion: occ, template: selectedTpl, to: toVal, from: fromVal, title: titleVal })
      })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, body: b }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error((res.body && res.body.error) || 'Could not create group card.');
          var b = res.body;
          document.getElementById('gc-wa-sign').href = 'https://wa.me/?text=' + encodeURIComponent(b.waSignText);
          document.getElementById('gc-sign-open').href = b.signUrl;
          document.getElementById('gc-wa-view').href = 'https://wa.me/?text=' + encodeURIComponent(b.waViewText);
          document.getElementById('gc-view-open').href = b.viewUrl;
          gcCreateForm.hidden = true;
          document.getElementById('gc-created-done').hidden = false;
        })
        .catch(function (e) { err.textContent = e.message; })
        .finally(function () { btn.disabled = false; btn.textContent = 'Create Group Card →'; });
    });
  }

  /* ---- 2) Sign Group Card (/s/<sign_token>/sign) ---- */
  var gcSignForm = document.getElementById('gc-sign-form');
  if (gcSignForm) {
    var sigFile = null;
    var sigThumb = document.getElementById('gc-sig-thumb');
    var sigPhoto = document.getElementById('gc-sig-photo');
    var sigPhotoTxt = document.getElementById('gc-sig-photo-text');
    var sigBtn = document.getElementById('gc-sign-btn');
    var sigErr = document.getElementById('gc-sign-err');
    var sigDone = document.getElementById('gc-sign-done');
    var sigBadge = document.getElementById('gc-sig-badge');

    sigPhoto.addEventListener('change', function () {
      var raw = sigPhoto.files && sigPhoto.files[0];
      if (!raw) return;
      normalisePhoto(raw).then(function (f) {
        sigFile = f;
        sigThumb.textContent = '';
        var img = new Image();
        img.src = URL.createObjectURL(f);
        img.alt = 'Selected photo';
        var wrap = el('div', 'remix-thumb');
        wrap.append(img);
        sigThumb.append(wrap);
        sigThumb.hidden = false;
        sigPhotoTxt.textContent = 'Change photo';
      });
    });

    sigBtn.addEventListener('click', function () {
      sigErr.textContent = '';
      var nameVal = document.getElementById('gc-signer-name').value.trim();
      var msgVal = document.getElementById('gc-signer-msg').value.trim();
      if (!nameVal) { sigErr.textContent = 'Add your name first.'; return; }
      if (!msgVal) { sigErr.textContent = 'Write a short message first.'; return; }
      var fd = new FormData();
      fd.append('name', nameVal);
      fd.append('message', msgVal);
      if (sigFile) fd.append('photo', sigFile);
      sigBtn.disabled = true;
      sigBtn.textContent = 'Saving signature…';
      fetch(gcSignForm.dataset.signUrl, { method: 'POST', body: fd })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, body: b }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error((res.body && res.body.error) || 'Could not save signature.');
          if (sigBadge && res.body.count != null) sigBadge.textContent = res.body.count + ' signed so far';
          gcSignForm.hidden = true;
          sigDone.hidden = false;
        })
        .catch(function (e) { sigErr.textContent = e.message; })
        .finally(function () { sigBtn.disabled = false; sigBtn.textContent = 'Add my signature ✍️'; });
    });

    var again = document.getElementById('gc-sign-another');
    if (again) {
      again.addEventListener('click', function () {
        document.getElementById('gc-signer-name').value = '';
        document.getElementById('gc-signer-msg').value = '';
        sigFile = null;
        sigPhoto.value = '';
        sigThumb.textContent = '';
        sigThumb.hidden = true;
        sigPhotoTxt.textContent = 'Add a photo or selfie (optional)';
        sigDone.hidden = true;
        gcSignForm.hidden = false;
      });
    }
  }

  /* ---- 2b) View Group Card cover (/s/<token>) ---- */
  var gcStage = document.getElementById('gc-cover-stage');
  var gcDataEl = document.getElementById('gc-cover-data');
  if (gcStage && gcDataEl && window.YLT && typeof window.YLT.renderCard === 'function') {
    try {
      var gcCfg = JSON.parse(gcDataEl.textContent || '{}');
      var gcCard = window.YLT.renderCard(gcStage, gcCfg, { preview: true });
      var gcReplay = document.getElementById('gc-cover-replay');
      if (gcReplay && gcCard && typeof gcCard.replay === 'function') {
        gcReplay.addEventListener('click', function () { gcCard.replay(); });
      }
    } catch (e) {}
  }

  /* ---- 3) Party Disposable Camera (/c/<token>/camera) ---- */
  var pcForm = document.getElementById('pc-form');
  if (pcForm) {
    var pcFile = null;
    var pcWrap = document.getElementById('pc-preview-wrap');
    var pcUploadBtn = document.getElementById('pc-upload-btn');
    var pcErr = document.getElementById('pc-err');
    var pcWall = document.getElementById('pc-wall');
    var pcCount = document.getElementById('pc-count');

    function handlePick(input) {
      var raw = input.files && input.files[0];
      if (!raw) return;
      input.value = '';
      normalisePhoto(raw).then(function (f) {
        pcFile = f;
        pcWrap.textContent = '';
        var img = new Image();
        img.src = URL.createObjectURL(f);
        img.alt = 'Preview snap';
        var t = el('div', 'remix-thumb remix-thumb-bg');
        t.append(img);
        pcWrap.append(t);
        pcWrap.hidden = false;
        pcUploadBtn.hidden = false;
      });
    }
    document.getElementById('pc-cam-input').addEventListener('change', function () { handlePick(this); });
    document.getElementById('pc-lib-input').addEventListener('change', function () { handlePick(this); });

    pcUploadBtn.addEventListener('click', function () {
      if (!pcFile) return;
      pcErr.textContent = '';
      var fd = new FormData();
      fd.append('photo', pcFile);
      fd.append('name', document.getElementById('pc-name').value.trim());
      fd.append('caption', document.getElementById('pc-caption').value.trim());
      pcUploadBtn.disabled = true;
      pcUploadBtn.textContent = 'Uploading snap…';
      fetch(pcForm.dataset.uploadUrl, { method: 'POST', body: fd })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok, body: b }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error((res.body && res.body.error) || 'Could not upload photo.');
          var p = res.body;
          if (pcCount && p.count != null) pcCount.textContent = String(p.count);
          var fig = el('figure', 'pc-pol');
          var zb = el('button', 'gc-note-photo-btn');
          zb.type = 'button';
          zb.setAttribute('data-zoom', p.url);
          var im = new Image();
          im.src = p.url;
          im.alt = p.caption || 'Party photo';
          zb.append(im);
          fig.append(zb);
          if (p.caption || p.guestName) {
            var cap = el('figcaption', 'pc-cap');
            if (p.caption) cap.append(el('span', '', p.caption));
            if (p.guestName) cap.append(el('span', 'muted', ' — ' + p.guestName));
            fig.append(cap);
          }
          pcWall.prepend(fig);
          pcFile = null;
          pcWrap.textContent = '';
          pcWrap.hidden = true;
          pcUploadBtn.hidden = true;
          document.getElementById('pc-caption').value = '';
        })
        .catch(function (e) { pcErr.textContent = e.message; })
        .finally(function () { pcUploadBtn.disabled = false; pcUploadBtn.textContent = 'Upload to Party Album →'; });
    });
  }
})();
