/* The card builder: everything on one screen, with a live 3D preview that updates as you type. */
(function () {
  const data = JSON.parse(document.getElementById('ylt-data').textContent);
  const L = data.limits;
  const $ = (s) => document.querySelector(s);
  const ids = data.order;

  const state = {
    template: ids[0],
    headline: data.templates[ids[0]].headline,
    to: '', from: data.defaultFrom || '',
    message: data.templates[ids[0]].message,
    emoji: [], photos: [], // photos: { tmp: blobURL, id: serverId|null, busy: bool }
  };
  const touched = { headline: false, message: false };
  let suggestIdx = -1;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const status = (msg, isErr) => { const s = $('#status'); s.textContent = msg || ''; s.className = 'status' + (isErr ? ' error' : ''); };

  /* ---- live preview ---- */
  const cfg = () => ({
    template: state.template, headline: state.headline, to: state.to, from: state.from,
    message: state.message, emoji: state.emoji.slice(), photos: state.photos.map((p) => p.tmp),
  });
  const preview = YLT.renderCard($('#preview'), cfg(), { preview: true });
  let timer = 0;
  const refresh = () => { clearTimeout(timer); timer = setTimeout(() => preview.update(cfg()), 120); };
  $('#replay-preview').addEventListener('click', () => preview.replay());

  /* full-size preview: the same card at full size, opening with the real animation */
  const overlay = $('#full'); let big = null;
  $('#full-preview').addEventListener('click', () => {
    overlay.hidden = false; document.body.style.overflow = 'hidden';
    big = YLT.renderCard($('#full-host'), cfg(), {});
    setTimeout(() => big && big.open(), 500);
    $('#full-close').focus();
  });
  function closeFull() { overlay.hidden = true; document.body.style.overflow = ''; if (big) { big.destroy(); big = null; } }
  $('#full-close').addEventListener('click', closeFull);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !overlay.hidden) closeFull(); });

  /* ---- 1. design tiles ---- */
  const tiles = $('#tiles');
  ids.forEach((id, i) => {
    const t = YLT.templates[id];
    const label = el('label', 'tile');
    const input = el('input'); input.type = 'radio'; input.name = 'template'; input.value = id; input.checked = i === 0;
    const face = el('span', 'tile-face', t.emoji);
    face.style.background = `linear-gradient(160deg, ${t.palette.page}, ${t.palette.wrap})`;
    label.append(input, face, el('span', 'tile-name', t.name));
    input.addEventListener('change', () => {
      const prev = data.templates[state.template];
      const next = data.templates[id];
      if (!touched.headline || state.headline === prev.headline) { state.headline = next.headline; $('#headline').value = state.headline; touched.headline = false; syncChips(); }
      if (!touched.message || state.message === prev.message) { state.message = next.message; $('#message').value = state.message; touched.message = false; counter(); }
      state.template = id;
      refresh();
    });
    tiles.append(label);
  });

  /* ---- 2. words ---- */
  const chips = $('#headline-chips');
  data.headlines.forEach((h) => {
    const b = el('button', 'chip', h); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => { state.headline = h; touched.headline = true; $('#headline').value = h; syncChips(); refresh(); });
    chips.append(b);
  });
  function syncChips() { chips.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', b.textContent === state.headline ? 'true' : 'false')); }
  $('#headline').value = state.headline; $('#to').value = state.to; $('#from').value = state.from; $('#message').value = state.message;
  syncChips();

  const bind = (sel, key, onTouch) => $(sel).addEventListener('input', (e) => { state[key] = e.target.value; if (onTouch) touched[key] = true; if (key === 'headline') syncChips(); if (key === 'message') counter(); refresh(); });
  bind('#headline', 'headline', true); bind('#to', 'to'); bind('#from', 'from'); bind('#message', 'message', true);
  function counter() { $('#count').textContent = state.message.length; }
  counter();
  state.letter = '';
  $('#letter').addEventListener('input', (e) => { state.letter = e.target.value; $('#letter-count').textContent = state.letter.length; });
  $('#suggest').addEventListener('click', () => {
    suggestIdx = (suggestIdx + 1) % data.suggestions.length;
    state.message = data.suggestions[suggestIdx]; touched.message = true;
    $('#message').value = state.message; counter(); refresh();
  });

  /* ---- 3. photos ---- */
  const row = $('#photo-row'), fileInput = $('#file'), addBtn = $('#add-photo');
  function renderPhotos() {
    row.querySelectorAll('.photo-thumb').forEach((n) => n.remove());
    state.photos.forEach((p, i) => {
      const box = el('div', 'photo-thumb' + (p.busy ? ' busy' : ''));
      const img = new Image(); img.src = p.tmp; img.alt = 'Photo ' + (i + 1);
      const x = el('button', null, '×'); x.type = 'button'; x.setAttribute('aria-label', 'Remove photo ' + (i + 1));
      x.addEventListener('click', () => removePhoto(p));
      box.append(img, x);
      row.insertBefore(box, addBtn);
    });
    addBtn.hidden = state.photos.length >= L.photos;
  }
  addBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const files = Array.from(fileInput.files).slice(0, L.photos - state.photos.length);
    fileInput.value = '';
    for (const f of files) {
      const p = { tmp: URL.createObjectURL(f), id: null, busy: true };
      state.photos.push(p); renderPhotos(); refresh();
      try {
        const fd = new FormData(); fd.append('file', f);
        const res = await fetch('/api/photos', { method: 'POST', body: fd, headers: { 'X-CSRFToken': YLT.csrf() }, credentials: 'same-origin' });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'That photo didn\'t upload. Please try another.');
        p.id = body.id; p.busy = false;
        status('');
      } catch (err) {
        state.photos = state.photos.filter((x) => x !== p);
        status(err.message, true);
      }
      renderPhotos(); refresh();
    }
  });
  async function removePhoto(p) {
    state.photos = state.photos.filter((x) => x !== p);
    renderPhotos(); refresh();
    if (p.id) fetch('/api/photos/' + p.id, { method: 'DELETE', headers: { 'X-CSRFToken': YLT.csrf() }, credentials: 'same-origin' }).catch(() => {});
  }
  renderPhotos();

  /* ---- video (optional, tap-to-play for the recipient) ---- */
  const vFile = $('#video-file'), vAdd = $('#add-video'), vReady = $('#video-ready'), vPrev = $('#video-prev');
  state.video = null; // { id, busy }
  const maxSec = (L.video && L.video.seconds) || 30, maxMb = (L.video && L.video.mb) || 25;
  vAdd.addEventListener('click', () => vFile.click());
  function videoLength(file) {
    return new Promise((resolve) => {
      const v = document.createElement('video'); const u = URL.createObjectURL(file);
      v.preload = 'metadata';
      v.onloadedmetadata = () => { const d = v.duration; URL.revokeObjectURL(u); resolve(isFinite(d) ? d : null); };
      v.onerror = () => { URL.revokeObjectURL(u); resolve(null); };
      v.src = u;
    });
  }
  vFile.addEventListener('change', async () => {
    const f = vFile.files[0]; vFile.value = '';
    if (!f) return;
    if (f.size > maxMb * 1024 * 1024) { status('That video is over ' + maxMb + ' MB. Please trim it or pick a shorter one.', true); return; }
    const len = await videoLength(f);
    if (len != null && len > maxSec + 0.5) { status('Videos can be up to ' + maxSec + ' seconds, and that one is about ' + Math.round(len) + '. Trim it in your Photos app and try again.', true); return; }
    state.video = { id: null, busy: true };
    vAdd.disabled = true; vAdd.textContent = '⏳ Uploading your video…';
    try {
      const fd = new FormData(); fd.append('file', f);
      const res = await fetch('/api/videos', { method: 'POST', body: fd, headers: { 'X-CSRFToken': YLT.csrf() }, credentials: 'same-origin' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'That video didn\'t upload. Please try another.');
      state.video = { id: body.id, busy: false };
      vPrev.src = body.url; vReady.hidden = false; vAdd.hidden = true; status('');
    } catch (err) {
      state.video = null; status(err.message, true);
    }
    vAdd.disabled = false; vAdd.innerHTML = '🎥 Add a short video <span class="muted">(optional, up to ' + maxSec + ' seconds)</span>';
  });
  $('#remove-video').addEventListener('click', () => {
    const v = state.video; state.video = null;
    vPrev.removeAttribute('src'); vPrev.load(); vReady.hidden = true; vAdd.hidden = false;
    if (v && v.id) fetch('/api/videos/' + v.id, { method: 'DELETE', headers: { 'X-CSRFToken': YLT.csrf() }, credentials: 'same-origin' }).catch(() => {});
  });

  /* ---- 4. emoji ---- */
  const grid = $('#emoji-grid');
  data.emoji.forEach((e) => {
    const b = el('button', null, e); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', 'Emoji ' + e);
    b.addEventListener('click', () => {
      const i = state.emoji.indexOf(e);
      if (i >= 0) state.emoji.splice(i, 1);
      else if (state.emoji.length < L.emoji) state.emoji.push(e);
      else { status('You can pick up to ' + L.emoji + ' emoji.', true); return; }
      status('');
      grid.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', state.emoji.includes(x.textContent) ? 'true' : 'false'));
      refresh();
    });
    grid.append(b);
  });
  state.emoji = ['❄️', '🎄', '⭐'].filter((e) => data.emoji.includes(e));
  grid.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', state.emoji.includes(x.textContent) ? 'true' : 'false'));
  preview.update(cfg());

  /* ---- 5. options + create + send ---- */
  const opensOn = $('#opens-on');
  (function () {
    const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const t = new Date(), mx = new Date(); mx.setDate(mx.getDate() + (data.limits.maxHoldDays || 21));
    opensOn.min = iso(t); opensOn.max = iso(mx);
  })();
  const remindBox = $('#remind-box');
  if (data.limits.whatsapp) $('#wa-num-wrap').hidden = false;
  opensOn.addEventListener('input', () => { remindBox.hidden = !opensOn.value; });
  /* ---- create + send ---- */
  $('#card-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (data.atCardLimit) { status('You have the maximum number of active cards. Delete one from My cards first.', true); return; }
    if (!state.from.trim()) { status('Add your name so they know who it\'s from.', true); $('#from').focus(); return; }
    if (!state.message.trim()) { status('Write a little message first.', true); $('#message').focus(); return; }
    if (state.video && state.video.busy) { status('Hang on, your video is still uploading…', true); return; }
    if (state.photos.some((p) => p.busy)) { status('Hang on, your photos are still uploading…', true); return; }
    const btn = $('#create'); btn.disabled = true; status('Wrapping it up…');
    try {
      const res = await fetch('/api/cards', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': YLT.csrf() },
        body: JSON.stringify({ template: state.template, headline: state.headline, to: state.to, from: state.from, message: state.message, letter: state.letter.trim(), opens_on: opensOn.value || null, notify_open: $('#notify').checked, remind_sender: !!opensOn.value && $('#remind').checked, whatsapp: $('#wa-num').value.trim() || null, video: state.video && state.video.id ? state.video.id : null, emoji: state.emoji, photos: state.photos.map((p) => p.id) }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Something went wrong. Please try again.');
      showSent(body);
    } catch (err) {
      status(err.message, true); btn.disabled = false;
    }
  });

  function showSent(c) {
    $('#send-area').hidden = true; $('#sent-area').hidden = false;
    $('#wa-btn').href = 'https://wa.me/?text=' + encodeURIComponent(c.share_text);
    $('#share-link').value = c.url;
    $('#view-btn').href = c.url;
    if (navigator.share) {
      const ns = $('#native-share'); ns.hidden = false;
      ns.addEventListener('click', () => navigator.share({ text: c.share_text }).catch(() => {}));
    }
    $('#copy-btn').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(c.url); } catch (e) { $('#share-link').select(); document.execCommand('copy'); }
      $('#copy-btn').textContent = 'Copied ✓'; setTimeout(() => ($('#copy-btn').textContent = 'Copy'), 1600);
    });
    $('#sent-area').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  $('#another').addEventListener('click', () => location.reload());
})();
