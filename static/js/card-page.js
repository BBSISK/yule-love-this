(function () {
  const data = JSON.parse(document.getElementById('ylt-data').textContent).card;
  const host = document.getElementById('card-host');
  const after = document.getElementById('after-open');
  let counted = false, hintArmed = false;
  const card = YLT.renderCard(host, data, {
    onOpen: function () {
      after.classList.add('show');
      if (remixCta) remixCta.hidden = false;
      if (react) react.hidden = false;
      if (rsvp) rsvp.hidden = false;
      armPhotoHint();
      if (!counted) {
        counted = true;
        try { navigator.sendBeacon(host.dataset.openedUrl); } catch (e) { /* the counter is a nicety */ }
      }
    },
  });
  const videoBtn = document.getElementById('watch-video');
  const videoData = document.getElementById('ylt-video');
  if (videoBtn && videoData) {
    const V = JSON.parse(videoData.textContent);
    let dlg = null;
    const closeV = () => { if (!dlg) return; const v = dlg.querySelector('video, audio'); try { v.pause(); } catch (e) {} dlg.remove(); dlg = null; document.removeEventListener('keydown', onKeyV); videoBtn.focus(); };
    const onKeyV = (e) => { if (e.key === 'Escape') closeV(); };
    videoBtn.addEventListener('click', function () {
      if (window.YLT && YLT.music) YLT.music.stop(); // hush the music box so it doesn't compete with the recording
      dlg = document.createElement('div'); dlg.className = 'letter-overlay video-overlay';
      dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); const isAudio = V.kind === 'audio'; dlg.setAttribute('aria-label', (isAudio ? 'Voice note from ' : 'Video from ') + V.from);
      const box = document.createElement('div'); box.className = 'video-frame';
      const x = document.createElement('button'); x.type = 'button'; x.className = 'letter-close video-close'; x.textContent = '✕'; x.setAttribute('aria-label', isAudio ? 'Close voice note' : 'Close video'); x.addEventListener('click', closeV);
      const v = document.createElement(isAudio ? 'audio' : 'video'); v.controls = true; v.autoplay = true; v.preload = 'auto'; v.src = V.src;
      if (!isAudio) v.playsInline = true;
      if (isAudio) { box.classList.add('audio-frame'); const mic = document.createElement('div'); mic.className = 'audio-mic'; mic.setAttribute('aria-hidden', 'true'); mic.textContent = '🎙️'; const cap = document.createElement('p'); cap.className = 'audio-cap'; cap.textContent = 'A voice note from ' + V.from; box.append(x, mic, cap, v); }
      else box.append(x, v);
      dlg.append(box);
      dlg.addEventListener('click', (e) => { if (e.target === dlg) closeV(); });
      document.body.append(dlg); document.addEventListener('keydown', onKeyV);
      const p = v.play(); if (p && p.catch) p.catch(function () { /* the controls are there if autoplay is blocked */ });
    });
  }
  const rsvp = document.getElementById('rsvp');
  if (rsvp && rsvp.dataset.rsvpUrl) {
    let rsvpStatus = null;
    const rForm = document.getElementById('rsvp-form-view');
    const rConfirm = document.getElementById('rsvp-confirm');
    const rConfirmTitle = document.getElementById('rsvp-confirm-title');
    const rConfirmSummary = document.getElementById('rsvp-confirm-summary');
    const rConfirmNote = document.getElementById('rsvp-confirm-note');
    const rConfirmCal = document.getElementById('rsvp-confirm-cal');
    const rPreviewBanner = document.getElementById('rsvp-preview-banner');
    const rEdit = document.getElementById('rsvp-edit');
    const rName = document.getElementById('rsvp-name');
    const rGuestsWrap = document.getElementById('rsvp-guests-wrap');
    const rGuests = document.getElementById('rsvp-guests');
    const rNote = document.getElementById('rsvp-note');
    const rSend = document.getElementById('rsvp-send');
    const rErr = document.getElementById('rsvp-err');
    const syncRsvpBtn = () => { rSend.disabled = !(rsvpStatus && rName.value.trim()); };
    rName.addEventListener('input', syncRsvpBtn);
    rsvp.querySelectorAll('.rsvp-status').forEach((b) => b.addEventListener('click', () => {
      rsvpStatus = b.dataset.status;
      rsvp.querySelectorAll('.rsvp-status').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      rGuestsWrap.hidden = rsvpStatus === 'declined';
      syncRsvpBtn();
    }));
    if (rEdit) {
      rEdit.addEventListener('click', () => {
        rConfirm.hidden = true;
        rForm.hidden = false;
        rSend.textContent = 'Update RSVP';
        syncRsvpBtn();
      });
    }
    rSend.addEventListener('click', async () => {
      if (!rsvpStatus || !rName.value.trim()) return;
      const guestName = rName.value.trim();
      const guestCount = rsvpStatus === 'declined' ? 0 : (parseInt(rGuests.value, 10) || 1);
      const guestNote = rNote.value.trim();
      rSend.disabled = true; rErr.textContent = '';
      try {
        const res = await fetch(rsvp.dataset.rsvpUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: guestName,
            status: rsvpStatus,
            guests: guestCount,
            note: guestNote,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "Sorry, that didn't save. Please try again.");
        const titleMap = {
          going: body.updated ? 'RSVP updated — see you there!' : "You're on the list! 🥂",
          maybe: body.updated ? 'RSVP updated — marked as Maybe' : 'RSVP sent — marked as Maybe!',
          declined: body.updated ? 'RSVP updated' : 'Thanks for letting us know!',
        };
        const statusLabel = {
          going: `Going · ${guestCount} ${guestCount === 1 ? 'guest' : 'guests'}`,
          maybe: `Maybe · ${guestCount} ${guestCount === 1 ? 'guest' : 'guests'}`,
          declined: "Can't make it",
        };
        rConfirmTitle.textContent = body.preview ? 'RSVP form works! (Host preview)' : (titleMap[rsvpStatus] || 'RSVP sent!');
        rConfirmSummary.textContent = `${guestName} · ${statusLabel[rsvpStatus]}`;
        if (guestNote) { rConfirmNote.textContent = `“${guestNote}”`; rConfirmNote.hidden = false; }
        else { rConfirmNote.hidden = true; }
        if (rConfirmCal) rConfirmCal.hidden = rsvpStatus === 'declined';
        rPreviewBanner.hidden = !body.preview;
        rForm.hidden = true;
        rConfirm.hidden = false;
        rConfirm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (e) {
        rErr.textContent = e.message;
        syncRsvpBtn();
      }
    });
  }
  const react = document.getElementById('react');
  if (react) {
    let chosen = null; const send = document.getElementById('react-send'), err = document.getElementById('react-err');
    react.querySelectorAll('.react-btn').forEach((b) => b.addEventListener('click', () => {
      chosen = b.dataset.emoji; send.disabled = false;
      react.querySelectorAll('.react-btn').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    }));
    send.addEventListener('click', async () => {
      if (!chosen) return;
      send.disabled = true; err.textContent = '';
      try {
        const res = await fetch(after.dataset.reactUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ emoji: chosen, note: document.getElementById('react-note').value }) });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Sorry, that didn\'t send. Please try again.');
        react.querySelectorAll('button, input').forEach((x) => { x.disabled = true; });
        document.getElementById('react-done').hidden = false;
      } catch (e) { err.textContent = e.message; send.disabled = false; }
    });
  }
  const picBtn = document.getElementById('save-pic');
  if (picBtn) {
    const letterJson = document.getElementById('ylt-letter');
    picBtn.addEventListener('click', async function () {
      const label = picBtn.textContent; picBtn.disabled = true; picBtn.textContent = '⏳ Making your picture…';
      let blob;
      try { blob = await YLT.keepsake.make(data, letterJson ? JSON.parse(letterJson.textContent) : null); }
      catch (e) { picBtn.textContent = label; picBtn.disabled = false; alert('Sorry, we couldn\'t make the picture on this device.'); return; }
      picBtn.textContent = label; picBtn.disabled = false;
      const url = URL.createObjectURL(blob);
      const file = new File([blob], 'christmas-card.png', { type: 'image/png' });
      const dlg = document.createElement('div'); dlg.className = 'letter-overlay';
      dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-label', 'Your card as a picture');
      const box = document.createElement('div'); box.className = 'pic-box';
      const img = document.createElement('img'); img.src = url; img.alt = 'Your Christmas card as a picture';
      const hint = document.createElement('p'); hint.className = 'pic-hint'; hint.textContent = 'Press and hold the picture to save it, or use the button.';
      const save = document.createElement('a'); save.className = 'btn'; save.textContent = '⬇️ Save picture'; save.href = url; save.download = 'christmas-card.png';
      save.addEventListener('click', function (e) {
        if (navigator.canShare && navigator.canShare({ files: [file] })) { e.preventDefault(); navigator.share({ files: [file] }).catch(function () {}); }
      });
      const close = document.createElement('button'); close.type = 'button'; close.className = 'btn btn-ghost'; close.textContent = 'Close';
      const done = () => { dlg.remove(); document.removeEventListener('keydown', onKey); URL.revokeObjectURL(url); picBtn.focus(); };
      const onKey = (e) => { if (e.key === 'Escape') done(); };
      close.addEventListener('click', done); dlg.addEventListener('click', (e) => { if (e.target === dlg) done(); });
      const row = document.createElement('div'); row.className = 'pic-actions'; row.append(save, close);
      box.append(img, hint, row); dlg.append(box); document.body.append(dlg); document.addEventListener('keydown', onKey); save.focus();
    });
  }
  const letterBtn = document.getElementById('read-letter');
  const letterData = document.getElementById('ylt-letter');
  if (letterBtn && letterData) {
    const L = JSON.parse(letterData.textContent);
    let dlg = null;
    const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
    const close = () => { if (!dlg) return; dlg.remove(); dlg = null; document.removeEventListener('keydown', onKey); letterBtn.focus(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    letterBtn.addEventListener('click', function () {
      dlg = mk('div', 'letter-overlay');
      dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-label', 'Letter from ' + L.from);
      const paper = mk('div', 'letter-paper');
      const x = mk('button', 'letter-close', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Close letter'); x.addEventListener('click', close);
      paper.append(x);
      if (L.to) paper.append(mk('p', 'letter-salute', 'Dear ' + L.to + ','));
      paper.append(mk('div', 'letter-text', L.text));
      paper.append(mk('p', 'letter-sign', YLT.signOff(L.signoff, L.from) + ' 🎄'));
      dlg.append(paper);
      dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
      document.body.append(dlg);
      document.addEventListener('keydown', onKey);
      x.focus();
    });
  }
  /* ---- "Tap a photo" hint ----
   * Photos can be tapped to zoom in most designs, but people rarely find that out. Give them about ten seconds after the
   * card opens to read the message, then fade in a small hint over the card. Any tap on the card (or the hint timing out)
   * hides it, and it shows at most once per visit. */
  function armPhotoHint() {
    const hint = document.getElementById('photo-hint');
    if (!hint || hintArmed) return;
    const tpl = (YLT.templates || {})[data.template] || {};
    const zooms = tpl.candle || tpl.cracker || tpl.frost || tpl.snowGlobe || tpl.sparkler || tpl.youGotThis || tpl.homeStretch || tpl.partyInvite || tpl.gl || tpl.inviteReveal || tpl.noReveal || tpl.fullPhoto;
    const embeddedCount = tpl.customBg ? Math.max(0, (data.photos || []).length - 1) : (data.photos || []).length;
    if (!zooms || !embeddedCount) return;
    hintArmed = true;
    let showT = 0, hideT = 0;
    const hide = () => {
      clearTimeout(showT); clearTimeout(hideT);
      hint.classList.remove('show');
      setTimeout(() => { hint.hidden = true; }, 500);
      host.removeEventListener('pointerdown', hide);
    };
    host.addEventListener('pointerdown', hide); // tapped something already? then they don't need telling
    showT = setTimeout(() => {
      hint.hidden = false;
      requestAnimationFrame(() => hint.classList.add('show'));
      hideT = setTimeout(hide, 8000);
    }, 3000);
  }

  /* ---- Make your own · Share ----
   * One button that opens a row of chips in place (no pop-up): the website, add it to the Home Screen, and share a link
   * to the site. It shares the site, never this card's private link. */
  const shareToggle = document.getElementById('share-toggle');
  const chips = document.getElementById('share-chips');
  if (shareToggle && chips) {
    const siteUrl = chips.dataset.siteUrl || (location.origin + '/');
    const shareText = 'Make a 3D pop-up Christmas card with your photos and send it on WhatsApp 🎄';
    const note = document.getElementById('share-note');
    const more = document.getElementById('share-more');
    const say = (t) => { note.textContent = t || ''; };
    shareToggle.addEventListener('click', function () {
      const open = chips.hidden;
      chips.hidden = !open;
      shareToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (!open) { more.hidden = true; say(''); }
    });

    const wa = document.getElementById('share-wa');
    wa.href = 'https://wa.me/?text=' + encodeURIComponent(shareText + '\n' + siteUrl);
    document.getElementById('share-site').addEventListener('click', async function () {
      say('');
      if (navigator.share) {
        try { await navigator.share({ title: 'Yule Love This', text: shareText, url: siteUrl }); return; }
        catch (e) { if (e && e.name === 'AbortError') return; /* otherwise fall through to the chips */ }
      }
      more.hidden = false;
    });
    document.getElementById('share-copy').addEventListener('click', async function () {
      try { await navigator.clipboard.writeText(siteUrl); }
      catch (err) {
        const t = document.createElement('textarea'); t.value = siteUrl; document.body.append(t); t.select();
        try { document.execCommand('copy'); } catch (e2) { /* nothing else to try */ } t.remove();
      }
      say('Link copied: ' + siteUrl);
    });

    const install = document.getElementById('install-app');
    const standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
    if (standalone) install.hidden = true;
    install.addEventListener('click', async function () {
      say('');
      const p = YLT.installPrompt;
      if (p) {
        YLT.installPrompt = null;
        try { p.prompt(); const r = await p.userChoice; if (r && r.outcome === 'accepted') { install.hidden = true; say('Added. Look for the gold star on your Home Screen ⭐'); } }
        catch (e) { /* the browser said no; leave the chip for another go */ }
        return;
      }
      const ua = navigator.userAgent || '';
      const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
      if (ios) say('In Safari, tap the Share button ⬆️ then "Add to Home Screen". (In WhatsApp, open this page in Safari first.)');
      else if (/Android/.test(ua)) say('Open your browser menu ⋮ and tap "Add to Home screen" or "Install app".');
      else say('Look for the install icon at the end of the address bar, or "Install" in your browser menu.');
    });
    window.addEventListener('appinstalled', function () { install.hidden = true; });
  }
  /* ---- Quick-Remix ("Recycle this card" without leaving WhatsApp) ---- */
  const remixCta = document.getElementById('remix-cta');
  const remixToggle = document.getElementById('remix-toggle');
  const remixBox = document.getElementById('remix-box');
  if (remixToggle && remixBox && remixBox.dataset.remixUrl) {
    const rmForm = document.getElementById('remix-form-view');
    const rmDone = document.getElementById('remix-done-view');
    const rmClose = document.getElementById('remix-close');
    const rmTo = document.getElementById('remix-to');
    const rmFrom = document.getElementById('remix-from');
    const rmSignoff = document.getElementById('remix-signoff');
    const rmMsg = document.getElementById('remix-msg');
    const rmPhoto = document.getElementById('remix-photo');
    const rmPhotoText = document.getElementById('remix-photo-text');
    const rmThumbs = document.getElementById('remix-thumbs');
    const rmBgField = document.getElementById('remix-custom-bg-field');
    const rmBgPhoto = document.getElementById('remix-bg-photo');
    const rmBgThumb = document.getElementById('remix-bg-thumb');
    const rmBgText = document.getElementById('remix-bg-text');
    const rmExtraLabel = document.getElementById('remix-extra-label');
    const rmSend = document.getElementById('remix-send');
    const rmErr = document.getElementById('remix-err');
    const rmWa = document.getElementById('remix-wa');
    const rmCopy = document.getElementById('remix-copy');
    const rmPreview = document.getElementById('remix-preview');
    const rmAgain = document.getElementById('remix-again');
    const rmCopyStatus = document.getElementById('remix-copy-status');
    remixBox.querySelectorAll('.remix-signoff-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (rmSignoff) rmSignoff.value = btn.dataset.signoff || '';
      });
    });

    const tplBtns = Array.from(remixBox.querySelectorAll('.remix-tpl-btn'));
    const activeBtn = tplBtns.find((b) => b.getAttribute('aria-pressed') === 'true') || tplBtns[0];
    let selectedTpl = activeBtn ? activeBtn.dataset.tpl : '';
    let lastDefaultMsg = (activeBtn && activeBtn.dataset.msg) || (remixBox.dataset.defaultMsg || '');
    let bgPhoto = null; // { file, url } used when selectedTpl === 'custom-photo'
    let selectedPhotos = []; // [{ file, url }]
    let lastUrl = '';

    const isCustomBg = () => selectedTpl === 'custom-photo';
    const maxExtra = () => (isCustomBg() ? 2 : 3);

    const renderBgThumb = () => {
      if (!rmBgThumb || !rmBgText) return;
      rmBgThumb.textContent = '';
      if (!bgPhoto) {
        rmBgThumb.hidden = true;
        rmBgText.textContent = 'Choose background picture';
        return;
      }
      rmBgThumb.hidden = false;
      const wrap = document.createElement('div');
      wrap.className = 'remix-thumb remix-thumb-bg';
      const img = document.createElement('img');
      img.src = bgPhoto.url;
      img.alt = 'Background picture';
      const badge = document.createElement('span');
      badge.className = 'remix-thumb-badge';
      badge.textContent = 'BG';
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'remix-thumb-rm';
      rm.setAttribute('aria-label', 'Remove background picture');
      rm.textContent = '✕';
      rm.addEventListener('click', () => {
        try { URL.revokeObjectURL(bgPhoto.url); } catch (e) {}
        bgPhoto = null;
        renderBgThumb();
      });
      wrap.append(img, badge, rm);
      rmBgThumb.append(wrap);
      rmBgText.textContent = 'Change background picture';
    };

    const syncPhotoMode = () => {
      const custom = isCustomBg();
      if (rmBgField) rmBgField.hidden = !custom;
      if (rmExtraLabel) rmExtraLabel.hidden = !custom;
      if (custom && selectedPhotos.length > 2) {
        while (selectedPhotos.length > 2) {
          const drop = selectedPhotos.pop();
          try { URL.revokeObjectURL(drop.url); } catch (e) {}
        }
      }
      renderBgThumb();
      renderThumbs();
    };

    tplBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTpl = btn.dataset.tpl || '';
        const nextDefault = btn.dataset.msg || '';
        tplBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
        // Auto-swap starter message only if the user hasn't customised it yet
        if (!rmMsg.value.trim() || rmMsg.value.trim() === lastDefaultMsg.trim()) {
          rmMsg.value = nextDefault;
        }
        selectedTpl = nextTpl;
        lastDefaultMsg = nextDefault;
        syncPhotoMode();
      });
    });

    const clearPhotos = () => {
      if (bgPhoto) { try { URL.revokeObjectURL(bgPhoto.url); } catch (e) {} bgPhoto = null; }
      if (rmBgPhoto) rmBgPhoto.value = '';
      selectedPhotos.forEach((p) => { try { URL.revokeObjectURL(p.url); } catch (e) {} });
      selectedPhotos = [];
      rmPhoto.value = '';
      renderBgThumb();
      renderThumbs();
    };

    const renderThumbs = () => {
      const cap = maxExtra();
      const extraLabel = isCustomBg() ? 'Polaroid' : 'picture';
      rmThumbs.textContent = '';
      if (!selectedPhotos.length) {
        rmThumbs.hidden = true;
        rmPhotoText.textContent = isCustomBg()
          ? 'Add up to 2 Polaroid pictures (optional)'
          : 'Add up to 3 pictures (optional)';
        return;
      }
      rmThumbs.hidden = false;
      selectedPhotos.forEach((item, idx) => {
        const wrap = document.createElement('div');
        wrap.className = 'remix-thumb';
        const img = document.createElement('img');
        img.src = item.url;
        img.alt = 'Selected ' + extraLabel + ' ' + (idx + 1);
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'remix-thumb-rm';
        rm.setAttribute('aria-label', 'Remove ' + extraLabel + ' ' + (idx + 1));
        rm.textContent = '✕';
        rm.addEventListener('click', () => {
          try { URL.revokeObjectURL(item.url); } catch (e) {}
          selectedPhotos.splice(idx, 1);
          renderThumbs();
        });
        wrap.append(img, rm);
        rmThumbs.append(wrap);
      });
      const left = cap - selectedPhotos.length;
      rmPhotoText.textContent = left > 0
        ? ('Add another ' + extraLabel + ' (' + selectedPhotos.length + '/' + cap + ')')
        : (cap + '/' + cap + ' ' + extraLabel + 's added');
    };

    const OK_PHOTO_TYPES = { 'image/jpeg': 1, 'image/png': 1, 'image/webp': 1, 'image/gif': 1 };
    const normalisePhoto = (file) => new Promise((resolve) => {
      if (!file) return resolve(null);
      const t = (file.type || '').toLowerCase();
      if (OK_PHOTO_TYPES[t]) return resolve(file);
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const maxEdge = 1600;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!w || !h) { URL.revokeObjectURL(url); return resolve(file); }
          if (Math.max(w, h) > maxEdge) {
            const scale = maxEdge / Math.max(w, h);
            w = Math.round(w * scale);
            h = Math.round(h * scale);
          }
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          c.toBlob((blob) => {
            URL.revokeObjectURL(url);
            if (!blob) return resolve(file);
            const name = (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg';
            resolve(new File([blob], name, { type: 'image/jpeg' }));
          }, 'image/jpeg', 0.88);
        } catch (e) {
          URL.revokeObjectURL(url);
          resolve(file);
        }
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    });

    if (rmBgPhoto) {
      rmBgPhoto.addEventListener('change', async () => {
        const raw = rmBgPhoto.files && rmBgPhoto.files[0];
        if (!raw) return;
        rmBgPhoto.value = '';
        const f = await normalisePhoto(raw);
        if (bgPhoto) { try { URL.revokeObjectURL(bgPhoto.url); } catch (e) {} }
        bgPhoto = { file: f, url: URL.createObjectURL(f) };
        renderBgThumb();
      });
    }

    syncPhotoMode();

    const setRemixOpen = (open) => {
      remixBox.hidden = !open;
      remixToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        if (window.YLT && YLT.music) YLT.music.stop(); // hush any ambient drone/music while remixing
        if (chips && !chips.hidden) {
          chips.hidden = true;
          if (shareToggle) shareToggle.setAttribute('aria-expanded', 'false');
        }
        remixBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    };
    remixToggle.addEventListener('click', () => setRemixOpen(remixBox.hidden));
    if (rmClose) rmClose.addEventListener('click', () => setRemixOpen(false));

    rmPhoto.addEventListener('change', async () => {
      const cap = maxExtra();
      const files = Array.from(rmPhoto.files || []);
      rmPhoto.value = '';
      for (const raw of files) {
        if (selectedPhotos.length >= cap) break;
        const f = await normalisePhoto(raw);
        selectedPhotos.push({ file: f, url: URL.createObjectURL(f) });
      }
      renderThumbs();
    });

    rmSend.addEventListener('click', async () => {
      const fromVal = rmFrom.value.trim();
      const msgVal = rmMsg.value.trim();
      rmErr.textContent = '';
      if (!fromVal) { rmErr.textContent = "Add your name so they know who it's from."; rmFrom.focus(); return; }
      if (!msgVal) { rmErr.textContent = 'Write a short message first.'; rmMsg.focus(); return; }
      if (isCustomBg() && !bgPhoto) {
        rmErr.textContent = 'Pick a background picture for your card first.';
        return;
      }
      const fd = new FormData();
      if (selectedTpl) fd.append('template', selectedTpl);
      fd.append('to', rmTo.value.trim());
      fd.append('from', fromVal);
      if (rmSignoff) fd.append('signoff', rmSignoff.value.trim());
      fd.append('message', msgVal);
      if (isCustomBg() && bgPhoto) fd.append('photo', bgPhoto.file);
      selectedPhotos.forEach((p) => fd.append('photo', p.file));

      const origLabel = rmSend.textContent;
      rmSend.disabled = true;
      rmSend.textContent = 'Creating your card…';
      try {
        const res = await fetch(remixBox.dataset.remixUrl, { method: 'POST', body: fd });
        if (res.status === 413) throw new Error('Those pictures are too large together. Try smaller photos or fewer than 3.');
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || "Sorry, couldn't create the card. Please try again.");
        lastUrl = body.url || '';
        const lastShare = body.share_text || lastUrl;
        rmWa.href = 'https://wa.me/?text=' + encodeURIComponent(lastShare);
        let rmTeaser = document.getElementById('remix-teaser-btn');
        const tplForTeaser = selectedTpl || '';
        if (window.YLT && YLT.teaserShare && YLT.teaserShare.hasTeaser(tplForTeaser)) {
          if (!rmTeaser) {
            rmTeaser = document.createElement('button');
            rmTeaser.type = 'button';
            rmTeaser.id = 'remix-teaser-btn';
            rmTeaser.className = 'btn btn-block';
            rmTeaser.textContent = '🎬 Send moving teaser + link';
            rmWa.parentNode.insertBefore(rmTeaser, rmWa.nextSibling);
          }
          rmTeaser.hidden = false;
          const rmTeaserOpts = { to: rmTo.value.trim(), from: fromVal };
          if (YLT.teaserShare.prefetch) YLT.teaserShare.prefetch(tplForTeaser, rmTeaserOpts);
          rmTeaser.onclick = () => YLT.teaserShare.share(
            tplForTeaser,
            lastShare,
            rmCopyStatus,
            rmTeaser,
            rmTeaserOpts
          );
        } else if (rmTeaser) {
          rmTeaser.hidden = true;
        }
        rmPreview.href = lastUrl;
        rmCopyStatus.textContent = '';
        rmForm.hidden = true;
        rmDone.hidden = false;
        rmDone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (e) {
        rmErr.textContent = e.message;
      } finally {
        rmSend.disabled = false;
        rmSend.textContent = origLabel;
      }
    });

    rmCopy.addEventListener('click', async () => {
      if (!lastUrl) return;
      try { await navigator.clipboard.writeText(lastUrl); }
      catch (err) {
        const t = document.createElement('textarea'); t.value = lastUrl; document.body.append(t); t.select();
        try { document.execCommand('copy'); } catch (e2) { /* ignore */ } t.remove();
      }
      rmCopyStatus.textContent = 'Link copied!';
    });

    rmAgain.addEventListener('click', () => {
      rmTo.value = '';
      clearPhotos();
      rmMsg.value = lastDefaultMsg || remixBox.dataset.defaultMsg || '';
      rmErr.textContent = '';
      rmDone.hidden = true;
      rmForm.hidden = false;
      rmTo.focus();
    });
  }

  document.getElementById('replay').addEventListener('click', function () {
    after.classList.remove('show');
    card.replay();
  });
})();
