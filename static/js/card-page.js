(function () {
  const data = JSON.parse(document.getElementById('ylt-data').textContent).card;
  const host = document.getElementById('card-host');
  const after = document.getElementById('after-open');
  let counted = false;
  const card = YLT.renderCard(host, data, {
    onOpen: function () {
      after.classList.add('show');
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
    const closeV = () => { if (!dlg) return; const v = dlg.querySelector('video'); try { v.pause(); } catch (e) {} dlg.remove(); dlg = null; document.removeEventListener('keydown', onKeyV); videoBtn.focus(); };
    const onKeyV = (e) => { if (e.key === 'Escape') closeV(); };
    videoBtn.addEventListener('click', function () {
      dlg = document.createElement('div'); dlg.className = 'letter-overlay video-overlay';
      dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-label', 'Video from ' + V.from);
      const box = document.createElement('div'); box.className = 'video-frame';
      const x = document.createElement('button'); x.type = 'button'; x.className = 'letter-close video-close'; x.textContent = '✕'; x.setAttribute('aria-label', 'Close video'); x.addEventListener('click', closeV);
      const v = document.createElement('video'); v.controls = true; v.playsInline = true; v.autoplay = true; v.preload = 'auto'; v.src = V.src;
      box.append(x, v); dlg.append(box);
      dlg.addEventListener('click', (e) => { if (e.target === dlg) closeV(); });
      document.body.append(dlg); document.addEventListener('keydown', onKeyV);
      const p = v.play(); if (p && p.catch) p.catch(function () { /* the controls are there if autoplay is blocked */ });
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
      paper.append(mk('p', 'letter-sign', 'With love, ' + L.from + ' 🎄'));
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
