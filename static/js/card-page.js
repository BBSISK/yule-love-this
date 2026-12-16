(function () {
  const data = JSON.parse(document.getElementById('ylt-data').textContent).card;
  const host = document.getElementById('card-host');
  const after = document.getElementById('after-open');
  let counted = false;
  const card = YLT.renderCard(host, data, {
    onOpen: function () {
      after.classList.add('show'); if (react) react.hidden = false;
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
  document.getElementById('replay').addEventListener('click', function () {
    after.classList.remove('show');
    card.replay();
  });
})();
