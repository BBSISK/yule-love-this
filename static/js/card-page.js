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
