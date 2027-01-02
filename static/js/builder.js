/* The card builder: everything on one screen, with a live 3D preview that updates as you type. */
(function () {
  const data = JSON.parse(document.getElementById('ylt-data').textContent);
  const L = data.limits;
  const $ = (s) => document.querySelector(s);
  const ids = data.order;

  const defaultTpl = ids.includes('birthday') ? 'birthday' : ids[0];
  const state = {
    template: defaultTpl,
    headline: data.templates[defaultTpl].headline,
    to: '', from: data.defaultFrom || '', signoff: 'Cheers from',
    message: data.templates[defaultTpl].message,
    eventDate: '', eventTime: '', eventLocation: '',
    gameFirstMove: null, gameNote: '', gameQuickStart: false,
    emoji: [], photos: [], // photos: { tmp: blobURL, id: serverId|null, busy: bool }
  };
  const isInviteTpl = (id) => (data.inviteDesigns || []).includes(id);
  const isGameTpl = (id) => (data.gameDesigns || []).includes(id);
  const isGroupTpl = (id) => id === 'group-craic';
  const touched = { headline: false, message: false, emoji: false };
  let suggestIdx = -1;
  const catOf = (id) => (data.templateCategory && data.templateCategory[id]) || 'christmas';

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const status = (msg, isErr) => { const s = $('#status'); s.textContent = msg || ''; s.className = 'status' + (isErr ? ' error' : ''); };
  const mediaStatus = (msg, isErr) => {
    const s = $('#media-status');
    if (!s) { status(msg, isErr); return; }
    s.textContent = msg || '';
    s.className = 'status' + (isErr ? ' error' : '');
  };

  let lastSent = null; // { id, url, share_text }
  function reopenForEdit(opts) {
    if ($('#send-area').hidden) {
      $('#send-area').hidden = false;
      $('#sent-area').hidden = true;
      $('#create').disabled = false;
      $('#remind-box').hidden = !$('#opens-on').value;
      status('Repurposing your card — your previous link still works as sent.');
    }
    if (opts && opts.focusTo) {
      const toEl = $('#to');
      toEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toEl.focus();
      toEl.select();
    }
  }

  /* ---- live preview ---- */
  const cfg = () => ({
    template: state.template, headline: state.headline, to: state.to, from: state.from, signoff: state.signoff,
    message: state.message, emoji: state.emoji.slice(), photos: state.photos.map((p) => p.tmp),
    eventDate: state.eventDate, eventTime: state.eventTime, eventLocation: state.eventLocation,
  });
  const preview = YLT.renderCard($('#preview'), cfg(), { preview: true });
  let timer = 0;
  const refresh = () => { clearTimeout(timer); timer = setTimeout(() => preview.update(cfg()), 120); };
  $('#replay-preview').addEventListener('click', () => preview.replay());

  /* mobile preview collapse toggle so the form gets full height while typing */
  const previewWrap = $('#builder-preview'), builderEl = $('#builder'), toggleBtn = $('#toggle-preview');
  if (toggleBtn && previewWrap && builderEl) {
    toggleBtn.addEventListener('click', () => {
      const collapsed = previewWrap.classList.toggle('is-collapsed');
      builderEl.classList.toggle('preview-collapsed', collapsed);
      toggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      toggleBtn.textContent = collapsed ? '▾ Show preview' : '▴ Hide';
    });
  }

  /* full-size preview: the same card at full size, opening with the real animation */
  const overlay = $('#full'); let big = null;
  $('#full-preview').addEventListener('click', () => {
    overlay.hidden = false; document.body.style.overflow = 'hidden';
    big = YLT.renderCard($('#full-host'), cfg(), {});
    const curTpl = YLT.templates[state.template];
    if (!(curTpl && (curTpl.cracker || curTpl.frost || curTpl.candle || curTpl.sparkler || curTpl.youGotThis || curTpl.homeStretch || curTpl.thankYou || curTpl.newYear || curTpl.congratulations || curTpl.birthday || curTpl.goodLuck || curTpl.skyLantern || curTpl.turnThePage || curTpl.snowGlobe || curTpl.partyInvite))) {
      setTimeout(() => big && big.open(), 500);
    }
    $('#full-close').focus();
  });
  function closeFull() { overlay.hidden = true; document.body.style.overflow = ''; if (big) { big.destroy(); big = null; } }
  $('#full-close').addEventListener('click', closeFull);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !overlay.hidden) closeFull(); });

  /* ---- 1. category pills + design tiles ---- */
  const tiles = $('#tiles');
  const tileMap = new Map();
  const DEFAULT_EMOJI_BY_TPL = {
    birthday: ['🎂', '🎉', '✨'],
    anniversary: ['🥂', '❤️', '✨'],
    'good-luck': ['🍀', '✨', '🌟'],
    congratulations: ['🥂', '🎉', '✨'],
    'new-year': ['🥂', '🎉', '✨'],
    'sky-lantern': ['🏮', '✨', '🌟'],
    'turn-the-page': ['🎉', '✨', '🥂'],
    'party-invite': ['🥂', '🥳', '🎉'],
    'kids-birthday-invite': ['🎈', '🎂', '🥳'],
    'milestone-birthday-invite': ['🥂', '✨', '🎉'],
    'baby-shower-invite': ['🍼', '⭐', '💛'],
    'engagement-party-invite': ['💍', '🥂', '✨'],
    'christmas-drinks-invite': ['🍷', '🎄', '🕯️'],
    'bday-candles': ['🎂', '🕯️', '✨'],
    'bday-space': ['🚀', '⭐', '✨'],
    'bday-unicorn': ['🦄', '🌈', '✨'],
    'bday-dog': ['🐶', '🎂', '🎉'],
    'bday-dino': ['🦕', '🎉', '✨'],
    'bday-football': ['⚽', '🏆', '🎉'],
    'bday-fairy': ['🦋', '✨', '🌈'],
    'bday-fizz': ['🥂', '🍾', '✨'],
    'thank-you': ['💐', '✨', '❤️'],
  };
  const DEFAULT_EMOJI_BY_CAT = {
    birthdays: ['🎂', '🎈', '✨'],
    celebrations: ['🥂', '🎉', '✨'],
    'new-year': ['🥂', '🎆', '✨'],
    invitations: ['🥂', '🥳', '🎉'],
    games: ['🎉', '✨', '🏆'],
    everyday: ['✨', '🌟', '☀️'],
    christmas: ['❄️', '🎄', '⭐'],
  };
  const EMOJI_BY_CAT = {
    birthdays: ['🎂', '🎈', '🎉', '🥳', '✨', '🌟', '🎁', '🕯️', '🎊', '🧁', '🚀', '🦕', '⚽', '🦄', '🦋', '🌈', '🐶', '🐾', '👑', '❤️', '🥰', '😂', '👏', '🍾', '🥂', '🎶', '⭐'],
    'new-year': ['🥂', '🍾', '🎆', '🎇', '✨', '🎉', '🥳', '🪩', '💃', '🎶', '🗓️', '🌟', '⭐', '🏆', '👏', '❤️', '🥰', '😂', '☀️', '🏮', '🎈', '🎊'],
    celebrations: ['🥂', '🍾', '🎉', '🥳', '✨', '🌟', '⭐', '🏆', '👏', '💐', '❤️', '🥰', '😂', '🎈', '🎁', '🪩', '💃', '🎶', '☀️', '🍀'],
    invitations: ['💌', '🎉', '🥳', '🥂', '🍾', '🎈', '🎶', '💃', '🪩', '✨', '🌟', '🗓️', '🎂', '🎁', '❤️', '😂', '☀️', '👏', '💐', '🍀'],
    games: ['🏆', '🎉', '✨', '👏', '😂', '🔥', '⭐', '🌟'],
    everyday: ['❤️', '🥰', '😀', '😂', '✨', '🌟', '☀️', '💐', '🍀', '☘️', '👏', '🏆', '🎉', '🐶', '🐾', '🎶', '🤍', '💚', '🎈', '🌈'],
    christmas: ['🎄', '🎅', '🤶', '🦌', '⛄', '❄️', '⭐', '🌟', '🎁', '🔔', '🕯️', '🍪', '🥛', '🧦', '🍷', '🥂', '🍾', '🎶', '🧣', '🧤', '☃️', '🍫', '🍬', '🍭', '🌲', '🍊', '🥧', '🧝', '🛷', '❤️', '💚', '🤍', '🐧'],
  };
  let renderEmojiGrid = () => {};
  function defaultEmojiFor(id) {
    const pick = DEFAULT_EMOJI_BY_TPL[id] || DEFAULT_EMOJI_BY_CAT[catOf(id)] || DEFAULT_EMOJI_BY_CAT.christmas;
    return pick.filter((e) => data.emoji.includes(e));
  }

  let syncEmojiButtons = () => {};
  let renderHeadlineChips = () => {};
  let renderSignoffChips = () => {};

  function selectTemplate(id) {
    const prev = data.templates[state.template];
    const next = data.templates[id];
    const prevCat = catOf(state.template);
    const nextCat = catOf(id);
    if (!touched.headline || state.headline === prev.headline) { state.headline = next.headline; $('#headline').value = state.headline; touched.headline = false; }
    if (!touched.message || state.message === prev.message) { state.message = next.message; $('#message').value = state.message; touched.message = false; counter(); }
    state.template = id;
    const invBox = $('#invite-fields');
    if (invBox) invBox.hidden = !isInviteTpl(id);
    const annBox = $('#annual-remind-box');
    if (annBox) annBox.hidden = !(id === 'birthday' || id === 'anniversary');
    const gameBox = $('#game-fields');
    const gameOn = isGameTpl(id);
    const groupOn = isGroupTpl(id);
    const grpBox = $('#group-fields');
    if (grpBox) grpBox.hidden = !groupOn;
    const hideCardBits = gameOn || groupOn;
    const isChess = id === 'game-chess';
    const isC4 = id === 'game-connect4';
    const isDr = id === 'game-draughts';
    const isBs = id === 'game-battleship';
    const isHm = id === 'game-hangman';
    const isDt = id === 'game-dots';
    const isMap = id === 'game-map';
    if (gameBox) gameBox.hidden = !gameOn;
    const tttWrap = $('#ttt-mini'), tttLabel = tttWrap && tttWrap.previousElementSibling;
    if (tttWrap) tttWrap.hidden = isChess || isC4 || isDr || isBs || isHm || isDt || isMap;
    if (tttLabel) tttLabel.hidden = isChess || isC4 || isDr || isBs || isHm || isDt || isMap;
    const qsWrap = $('#quick-start-wrap'), qsHint = $('#quick-start-hint');
    if (qsWrap) qsWrap.hidden = !(isChess || isC4 || isDr || isDt);
    const hmWrap = $('#hm-custom-wrap');
    if (hmWrap) hmWrap.hidden = !isHm;
    const clkWrap = $('#chess-clock-wrap');
    if (clkWrap) clkWrap.hidden = !isChess;
    if (qsHint) qsHint.textContent = isChess
      ? 'Quick start opens at the classic Italian Game (1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5) — ready for castling and tactics.'
      : (isC4 ? 'Quick start drops 6 balanced discs (3 Yellow, 3 Red) in the center so the action starts right away.'
        : (isDr ? 'Quick start skips the first 2 moves per side so pieces meet in the middle right away.'
          : (isDt ? 'Quick start pre-draws 8 balanced corner lines so box captures start sooner.' : '')));
    const mediaSec = $('#step-media'), emojiSec = $('#step-emoji'), createBtn = $('#create');
    if (mediaSec) mediaSec.hidden = hideCardBits;
    if (emojiSec) emojiSec.hidden = hideCardBits;
    if (createBtn) createBtn.textContent = groupOn ? 'Create group challenge' : (isChess ? 'Start Chess' : (isC4 ? 'Start Connect Four' : (isDr ? 'Start Draughts' : (isBs ? 'Start Battleships' : (isHm ? 'Start Hangman' : (isDt ? 'Start Dots & Boxes' : (isMap ? 'Start Craic-the-Map' : (gameOn ? 'Start game & send invite' : 'Create my card'))))))));
    const msgField = $('#message') && $('#message').closest('.field');
    const soField = $('#signoff') && $('#signoff').closest('.field');
    const hlField = $('#headline') && $('#headline').closest('.field');
    const toField = $('#to') && $('#to').closest('.field');
    if (msgField) msgField.hidden = hideCardBits;
    if (soField) soField.hidden = hideCardBits;
    if (hlField) hlField.hidden = hideCardBits;
    if (toField) toField.hidden = groupOn;
    const toLabel = document.querySelector('label[for="to"]');
    if (toLabel) toLabel.textContent = gameOn ? 'Opponent name' : 'To (optional)';
    if (isInviteTpl(id) && state.signoff === 'With love from') {
      state.signoff = 'Hosted by';
      $('#signoff').value = state.signoff;
    } else if (gameOn && (state.signoff === 'With love from' || state.signoff === 'Hosted by')) {
      state.signoff = 'Challenge from';
      $('#signoff').value = state.signoff;
    } else if (!isInviteTpl(id) && !gameOn && (state.signoff === 'Hosted by' || state.signoff === 'Challenge from')) {
      state.signoff = 'With love from';
      $('#signoff').value = state.signoff;
    }
    if (prevCat !== nextCat) suggestIdx = -1;
    if (!touched.emoji) {
      state.emoji = defaultEmojiFor(id);
      syncEmojiButtons();
    }
    renderHeadlineChips();
    renderSignoffChips();
    reopenForEdit();
    refresh();
  }

  ids.forEach((id, i) => {
    const t = YLT.templates[id];
    const label = el('label', 'tile');
    const input = el('input'); input.type = 'radio'; input.name = 'template'; input.value = id; input.checked = i === 0;
    const face = el('span', 'tile-face', t.emoji);
    face.style.background = `linear-gradient(160deg, ${t.palette.page}, ${t.palette.wrap})`;
    label.append(input, face, el('span', 'tile-name', t.name));
    input.addEventListener('change', () => selectTemplate(id));
    tileMap.set(id, { label, input });
    tiles.append(label);
  });

  const catPills = $('#cat-pills');
  const categories = data.categories || [{ id: 'all', label: 'All' }];
  const bdaySubcats = data.birthdaySubcats || [];
  const bdaySubMap = data.templateBdaySubcat || {};
  const bdaySubOf = (id) => bdaySubMap[id] || 'general';
  let activeCat = categories.some((c) => c.id === 'birthdays') ? 'birthdays' : 'all';
  let activeBdaySub = 'all';

  let bdaySubRow = null;
  if (catPills && bdaySubcats.length) {
    bdaySubRow = el('div', 'cat-pills bday-sub-pills');
    bdaySubRow.id = 'bday-sub-pills';
    bdaySubRow.setAttribute('role', 'tablist');
    bdaySubRow.setAttribute('aria-label', 'Birthday category');
    bdaySubRow.hidden = activeCat !== 'birthdays';
    catPills.parentNode.insertBefore(bdaySubRow, catPills.nextSibling);
  }

  function applyCatFilter() {
    if (bdaySubRow) bdaySubRow.hidden = activeCat !== 'birthdays';
    let firstVisible = null;
    ids.forEach((id) => {
      let vis = activeCat === 'all' || catOf(id) === activeCat;
      if (vis && activeCat === 'birthdays' && activeBdaySub !== 'all') {
        vis = bdaySubOf(id) === activeBdaySub;
      }
      tileMap.get(id).label.hidden = !vis;
      if (vis && !firstVisible) firstVisible = id;
    });
    tiles.scrollLeft = 0;
    if (firstVisible && tileMap.get(state.template) && tileMap.get(state.template).label.hidden) {
      tileMap.get(firstVisible).input.checked = true;
      selectTemplate(firstVisible);
    }
  }

  if (bdaySubRow) {
    bdaySubcats.forEach((sc) => {
      const sb = el('button', 'cat-pill bday-sub-pill', sc.label);
      sb.type = 'button';
      sb.setAttribute('role', 'tab');
      sb.setAttribute('aria-selected', sc.id === activeBdaySub ? 'true' : 'false');
      sb.addEventListener('click', () => {
        activeBdaySub = sc.id;
        bdaySubRow.querySelectorAll('.bday-sub-pill').forEach((p, idx) => {
          p.setAttribute('aria-selected', bdaySubcats[idx].id === activeBdaySub ? 'true' : 'false');
        });
        applyCatFilter();
      });
      bdaySubRow.append(sb);
    });
  }

  if (activeCat !== 'all') {
    applyCatFilter();
    if (tileMap.has(defaultTpl)) tileMap.get(defaultTpl).input.checked = true;
  }
  if (catPills) {
    categories.forEach((c) => {
      const btn = el('button', 'cat-pill', c.label);
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', c.id === activeCat ? 'true' : 'false');
      btn.addEventListener('click', () => {
        activeCat = c.id;
        catPills.querySelectorAll('.cat-pill').forEach((p, idx) => {
          p.setAttribute('aria-selected', categories[idx].id === activeCat ? 'true' : 'false');
        });
        applyCatFilter();
      });
      catPills.append(btn);
    });
    const wantedCat = new URLSearchParams(location.search).get('cat');
    if (wantedCat) {
      const idx = categories.findIndex((c) => c.id === wantedCat);
      if (idx >= 0) {
        const targetBtn = catPills.querySelectorAll('.cat-pill')[idx];
        if (targetBtn) targetBtn.click();
      }
    }
  }

  /* ---- 2. words ---- */
  const chips = $('#headline-chips');
  const HEADLINES_BY_CAT = {
    birthdays: ['Happy Birthday!'],
    christmas: ['Merry Christmas!', 'Nollaig Shona Duit!', 'Happy Christmas!', 'Happy Holidays!', 'Ho Ho Hello!', "Season's Greetings!"],
    celebrations: ['Happy Birthday!', 'Congratulations!', 'Happy New Year!'],
    'new-year': ['Happy New Year!', 'Cheers to 2027!', 'Hello 2027!'],
    invitations: ["You're Invited!", 'Save the Date!', 'Party Time!'],
    games: ['Game On!'],
    everyday: ['Good Luck!', 'Thank You!', "You've Got This!", 'Great Job!'],
  };

  /* ---- Smart Birthday Age Picker (e.g. Happy 5th Birthday!) ---- */
  function ordinal(n) {
    const v = n % 100;
    if (v >= 11 && v <= 13) return n + 'th';
    const d = n % 10;
    if (d === 1) return n + 'st';
    if (d === 2) return n + 'nd';
    if (d === 3) return n + 'rd';
    return n + 'th';
  }
  const ageWrap = el('div', 'bday-age-wrap');
  ageWrap.id = 'bday-age-wrap';
  const ageLbl = el('span', 'bday-age-lbl', 'Add age (optional):');
  const ageInput = document.createElement('input');
  ageInput.type = 'number';
  ageInput.min = '1';
  ageInput.max = '120';
  ageInput.inputMode = 'numeric';
  ageInput.placeholder = 'e.g. 5';
  ageInput.className = 'bday-age-input';
  ageInput.setAttribute('aria-label', 'Birthday age');
  const ageChipsRow = el('div', 'bday-age-chips');
  const applyAge = (val) => {
    const n = parseInt(val, 10);
    if (!n || n < 1 || n > 120) return;
    const h = `Happy ${ordinal(n)} Birthday!`;
    state.headline = h;
    touched.headline = true;
    $('#headline').value = h;
    ageInput.value = String(n);
    ageChipsRow.querySelectorAll('.bday-age-chip').forEach((b) => {
      b.setAttribute('aria-pressed', parseInt(b.dataset.age, 10) === n ? 'true' : 'false');
    });
    reopenForEdit();
    refresh();
  };
  [1, 5, 10, 13, 16, 18, 21, 30, 40, 50, 60, 70, 80].forEach((n) => {
    const cb = el('button', 'chip bday-age-chip', ordinal(n));
    cb.type = 'button';
    cb.dataset.age = String(n);
    cb.setAttribute('aria-pressed', 'false');
    cb.addEventListener('click', () => applyAge(n));
    ageChipsRow.append(cb);
  });
  ageInput.addEventListener('input', () => {
    const n = parseInt(ageInput.value, 10);
    if (n >= 1 && n <= 120) applyAge(n);
  });
  ageWrap.append(ageLbl, ageInput, ageChipsRow);
  const hlInput = $('#headline');
  if (hlInput && hlInput.parentNode) {
    hlInput.parentNode.insertBefore(ageWrap, hlInput);
  }
  function syncAgeVisibility() {
    ageWrap.hidden = catOf(state.template) !== 'birthdays';
  }
  syncAgeVisibility();
  let showAllHeadlines = false;
  function syncChips() { chips.querySelectorAll('.chip').forEach((b) => { if (b.dataset.hl) b.setAttribute('aria-pressed', b.dataset.hl === state.headline ? 'true' : 'false'); }); }
  renderHeadlineChips = function () {
    if (typeof renderEmojiGrid === 'function') renderEmojiGrid();
    if (typeof syncAgeVisibility === 'function') syncAgeVisibility();
    chips.textContent = '';
    const cat = catOf(state.template);
    const base = showAllHeadlines ? data.headlines : (HEADLINES_BY_CAT[cat] || data.headlines).filter((h) => data.headlines.includes(h));
    const list = base.slice();
    if (!showAllHeadlines && data.headlines.includes(state.headline) && !list.includes(state.headline)) list.push(state.headline);
    list.forEach((h) => {
      const b = el('button', 'chip', h); b.type = 'button'; b.dataset.hl = h; b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => { state.headline = h; touched.headline = true; $('#headline').value = h; syncChips(); reopenForEdit(); refresh(); });
      chips.append(b);
    });
    if (!showAllHeadlines && list.length < data.headlines.length) {
      const more = el('button', 'chip', '+ All'); more.type = 'button';
      more.addEventListener('click', () => { showAllHeadlines = true; renderHeadlineChips(); });
      chips.append(more);
    }
    syncChips();
  };
  $('#headline').value = state.headline; $('#to').value = state.to; $('#from').value = state.from; $('#message').value = state.message;
  renderHeadlineChips();

  /* sign-off wording: quick picks plus a free text box; empty = just the name */
  const soChips = $('#signoff-chips');
  const SIGNOFFS_BY_CAT = {
    christmas: ['With love from', 'Best wishes from', 'Warmest wishes,', 'Love,', 'From', 'Merry Christmas from', 'Just my name'],
    celebrations: ['With love from', 'Best wishes from', 'Warmest wishes,', 'Cheers from', 'Love,', 'From', 'Just my name'],
    'new-year': ['Cheers from', 'With love from', 'Best wishes from', 'Warmest wishes,', 'Sláinte,', 'From', 'Just my name'],
    invitations: ['Hosted by', 'With love from', 'Cheers from', 'See you there,', 'From', 'Just my name'],
    games: ['From', 'Just my name'],
    everyday: ['With love from', 'Best wishes from', 'Warmest wishes,', 'Love,', 'From', 'Just my name'],
  };
  function syncSo() { soChips.querySelectorAll('.chip').forEach((b) => { const w = b.textContent === 'Just my name' ? '' : b.textContent; b.setAttribute('aria-pressed', w === state.signoff ? 'true' : 'false'); }); }
  renderSignoffChips = function () {
    soChips.textContent = '';
    const list = SIGNOFFS_BY_CAT[catOf(state.template)] || SIGNOFFS_BY_CAT.christmas;
    list.forEach((w) => {
      const b = el('button', 'chip', w); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => { state.signoff = w === 'Just my name' ? '' : w; $('#signoff').value = state.signoff; syncSo(); reopenForEdit(); refresh(); });
      soChips.append(b);
    });
    syncSo();
  };
  $('#signoff').value = state.signoff; renderSignoffChips();
  $('#signoff').addEventListener('input', (e) => { state.signoff = e.target.value; syncSo(); reopenForEdit(); refresh(); });

  const bind = (sel, key, onTouch) => $(sel).addEventListener('input', (e) => {
    if (e.target.setCustomValidity) e.target.setCustomValidity('');
    state[key] = e.target.value; if (onTouch) touched[key] = true; if (key === 'headline') syncChips(); if (key === 'message') counter(); reopenForEdit(); refresh();
  });
  bind('#headline', 'headline', true); bind('#to', 'to'); bind('#from', 'from'); bind('#message', 'message', true);
  const evDateEl = $('#event-date'), evTimeEl = $('#event-time'), evLocEl = $('#event-location');
  if (evDateEl) {
    const syncEvDate = () => { state.eventDate = evDateEl.value; reopenForEdit(); refresh(); };
    evDateEl.addEventListener('input', syncEvDate);
    evDateEl.addEventListener('change', syncEvDate);
  }
  if (evTimeEl) {
    const syncEvTime = () => { state.eventTime = evTimeEl.value; reopenForEdit(); refresh(); };
    evTimeEl.addEventListener('input', syncEvTime);
    evTimeEl.addEventListener('change', syncEvTime);
  }
  if (evLocEl) evLocEl.addEventListener('input', (e) => { state.eventLocation = e.target.value; reopenForEdit(); refresh(); });
  const tttMini = $('#ttt-mini'), gameNoteEl = $('#game-note');
  if (tttMini) {
    for (let i = 0; i < 9; i++) {
      const sq = el('button', 'ttt-mini-cell', '');
      sq.type = 'button';
      sq.setAttribute('aria-pressed', 'false');
      sq.setAttribute('aria-label', 'Starting square ' + (i + 1));
      sq.addEventListener('click', () => {
        state.gameFirstMove = state.gameFirstMove === i ? null : i;
        tttMini.querySelectorAll('.ttt-mini-cell').forEach((b, idx) => {
          const active = state.gameFirstMove === idx;
          b.textContent = active ? 'X' : '';
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        reopenForEdit();
      });
      tttMini.append(sq);
    }
  }
  if (gameNoteEl) gameNoteEl.addEventListener('input', (e) => { state.gameNote = e.target.value; reopenForEdit(); });
  document.querySelectorAll('.qs-btn').forEach((b) => {
    b.addEventListener('click', () => {
      state.gameQuickStart = b.dataset.qs === '1';
      document.querySelectorAll('.qs-btn').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      reopenForEdit();
    });
  });
  function counter() { $('#count').textContent = state.message.length; }
  counter();
  state.letter = '';
  $('#letter').addEventListener('input', (e) => { state.letter = e.target.value; $('#letter-count').textContent = state.letter.length; reopenForEdit(); });
  $('#suggest').addEventListener('click', () => {
    const pool = (data.suggestionsByCat && data.suggestionsByCat[catOf(state.template)]) || data.suggestions;
    suggestIdx = (suggestIdx + 1) % pool.length;
    state.message = pool[suggestIdx]; touched.message = true;
    $('#message').value = state.message; counter(); reopenForEdit(); refresh();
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
      reopenForEdit();
      const p = { tmp: URL.createObjectURL(f), id: null, busy: true, fromCardId: null };
      state.photos.push(p); renderPhotos(); refresh();
      mediaStatus('⏳ Uploading photo…');
      try {
        const fd = new FormData(); fd.append('file', f);
        const res = await fetch('/api/photos', { method: 'POST', body: fd, headers: { 'X-CSRFToken': YLT.csrf() }, credentials: 'same-origin' });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'That photo didn\'t upload. Please try another.');
        p.id = body.id; p.busy = false;
        mediaStatus('');
      } catch (err) {
        state.photos = state.photos.filter((x) => x !== p);
        mediaStatus(err.message, true);
      }
      renderPhotos(); refresh();
    }
  });
  async function removePhoto(p) {
    reopenForEdit();
    state.photos = state.photos.filter((x) => x !== p);
    renderPhotos(); refresh();
    if (p.id && !p.fromCardId) fetch('/api/photos/' + p.id, { method: 'DELETE', headers: { 'X-CSRFToken': YLT.csrf() }, credentials: 'same-origin' }).catch(() => {});
  }
  renderPhotos();

  /* ---- video or voice note (optional, tap-to-play for the recipient) ---- */
  const vFile = $('#video-file'), vAdd = $('#add-video'), vReady = $('#video-ready'), vPrev = $('#video-prev'), aPrev = $('#audio-prev');
  const actions = $('#media-actions'), recBox = $('#recorder'), recLive = $('#rec-live'), recMic = $('#rec-mic');
  const recTime = $('#rec-time'), recFill = $('#rec-fill'), recStart = $('#rec-start'), recStop = $('#rec-stop');
  state.video = null; // { id, busy, kind }
  const maxSec = (L.video && L.video.seconds) || 30, maxMb = (L.video && L.video.mb) || 25;
  const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  vAdd.addEventListener('click', () => vFile.click());

  function showReady(body) {
    reopenForEdit();
    state.video = { id: body.id, busy: false, kind: body.kind || 'video', fromCardId: null };
    const audio = state.video.kind === 'audio';
    vPrev.hidden = audio; aPrev.hidden = !audio;
    (audio ? aPrev : vPrev).src = audio ? body.url : body.url + '#t=0.1';  // #t shows a still frame as the poster
    vReady.hidden = false; actions.hidden = true; mediaStatus(''); status('');
  }
  async function uploadMedia(url, fd, busyText) {
    state.video = { id: null, busy: true };
    actions.hidden = true; mediaStatus(busyText);
    try {
      const res = await fetch(url, { method: 'POST', body: fd, headers: { 'X-CSRFToken': YLT.csrf() }, credentials: 'same-origin' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'That didn\'t upload. Please try again.');
      showReady(body);
    } catch (err) {
      state.video = null; actions.hidden = false; mediaStatus(err.message, true);
    }
  }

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
    if (f.size > maxMb * 1024 * 1024) { mediaStatus('That video is over ' + maxMb + ' MB. Please trim it or pick a shorter one.', true); return; }
    const len = await videoLength(f);
    if (len != null && len > maxSec + 0.5) { mediaStatus('Videos can be up to ' + maxSec + ' seconds, and that one is about ' + Math.round(len) + '. Trim it in your Photos app and try again.', true); return; }
    const fd = new FormData(); fd.append('file', f);
    uploadMedia('/api/videos', fd, '⏳ Uploading your video…');
  });

  /* live recording (MediaRecorder): the camera/mic are on only between Start and Stop */
  const canRecord = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  let rec = null; // { kind, stream, mr, chunks, t0, timer, cancelled }
  if (canRecord) { $('#rec-video').hidden = false; $('#rec-audio').hidden = false; }
  function pickMime(kind) {
    const list = kind === 'video'
      ? ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      : ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
    return list.find((m) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
  }
  function endStream() {
    if (!rec) return;
    clearInterval(rec.timer);
    rec.stream.getTracks().forEach((t) => t.stop());
    recLive.srcObject = null;
  }
  function closeRecorder() { endStream(); rec = null; recBox.hidden = true; actions.hidden = false; }
  async function openRecorder(kind) {
    mediaStatus('');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(kind === 'video'
        ? { video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true }
        : { audio: true });
    } catch (e) {
      mediaStatus(e && e.name === 'NotAllowedError'
        ? 'Camera or microphone access was blocked. Allow it in your browser settings, then try again.'
        : 'We couldn\'t find a camera or microphone on this device.', true);
      return;
    }
    rec = { kind, stream, mr: null, chunks: [], t0: 0, timer: null, cancelled: false };
    actions.hidden = true; recBox.hidden = false;
    recLive.hidden = kind !== 'video'; recMic.hidden = kind === 'video';
    if (kind === 'video') { recLive.srcObject = stream; recLive.play().catch(() => {}); }
    recStart.hidden = false; recStop.hidden = true; recFill.style.width = '0%';
    recTime.textContent = '0:00 / ' + clock(maxSec);
  }
  function startRecording() {
    if (!rec) return;
    const mime = pickMime(rec.kind);
    let mr;
    try {
      mr = new MediaRecorder(rec.stream, Object.assign(mime ? { mimeType: mime } : {}, rec.kind === 'video' ? { videoBitsPerSecond: 1500000, audioBitsPerSecond: 96000 } : { audioBitsPerSecond: 96000 }));
    } catch (e) { mediaStatus('This browser can\'t record here. Try uploading a video instead.', true); closeRecorder(); return; }
    rec.mr = mr; rec.chunks = [];
    mr.ondataavailable = (e) => { if (e.data && e.data.size) rec.chunks.push(e.data); };
    mr.onstop = () => {
      const r = rec; if (!r) return;
      const secs = (Date.now() - r.t0) / 1000;
      const blob = new Blob(r.chunks, { type: mr.mimeType || mime || (r.kind === 'video' ? 'video/webm' : 'audio/webm') });
      endStream(); rec = null; recBox.hidden = true;
      if (r.cancelled) { actions.hidden = false; return; }
      if (secs < 1 || !blob.size) { actions.hidden = false; mediaStatus('That was too short. Please try again.', true); return; }
      const fd = new FormData(); fd.append('file', blob, 'recording'); fd.append('kind', r.kind);
      uploadMedia('/api/recordings', fd, '⏳ Getting your ' + (r.kind === 'video' ? 'video' : 'voice note') + ' ready…');
    };
    rec.t0 = Date.now();
    mr.start(250);
    recStart.hidden = true; recStop.hidden = false;
    rec.timer = setInterval(() => {
      const s = (Date.now() - rec.t0) / 1000;
      recTime.textContent = clock(Math.min(s, maxSec)) + ' / ' + clock(maxSec);
      recFill.style.width = Math.min(100, (s / maxSec) * 100) + '%';
      if (s >= maxSec && mr.state === 'recording') mr.stop();
    }, 200);
  }
  $('#rec-video').addEventListener('click', () => openRecorder('video'));
  $('#rec-audio').addEventListener('click', () => openRecorder('audio'));
  recStart.addEventListener('click', startRecording);
  recStop.addEventListener('click', () => { if (rec && rec.mr && rec.mr.state === 'recording') rec.mr.stop(); });
  $('#rec-cancel').addEventListener('click', () => {
    if (rec && rec.mr && rec.mr.state === 'recording') { rec.cancelled = true; rec.mr.stop(); } else closeRecorder();
  });
  window.addEventListener('pagehide', () => { if (rec) endStream(); });

  $('#remove-video').addEventListener('click', () => {
    reopenForEdit();
    mediaStatus('');
    const v = state.video; state.video = null;
    vPrev.removeAttribute('src'); vPrev.load(); aPrev.removeAttribute('src'); aPrev.load();
    vReady.hidden = true; actions.hidden = false;
    if (v && v.id && !v.fromCardId) fetch('/api/videos/' + v.id, { method: 'DELETE', headers: { 'X-CSRFToken': YLT.csrf() }, credentials: 'same-origin' }).catch(() => {});
  });

  /* ---- 4. emoji (context-specific per category) ---- */
  const grid = $('#emoji-grid');
  syncEmojiButtons = function () {
    grid.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', state.emoji.includes(x.textContent) ? 'true' : 'false'));
  };
  renderEmojiGrid = function () {
    grid.textContent = '';
    const cat = catOf(state.template);
    const pool = (EMOJI_BY_CAT[cat] || data.emoji).filter((e) => data.emoji.includes(e));
    const list = pool.length ? pool : data.emoji;
    list.forEach((e) => {
      const b = el('button', null, e); b.type = 'button'; b.setAttribute('aria-pressed', state.emoji.includes(e) ? 'true' : 'false'); b.setAttribute('aria-label', 'Emoji ' + e);
      b.addEventListener('click', () => {
        const i = state.emoji.indexOf(e);
        if (i >= 0) state.emoji.splice(i, 1);
        else if (state.emoji.length < L.emoji) state.emoji.push(e);
        else { status('You can pick up to ' + L.emoji + ' emoji.', true); return; }
        touched.emoji = true;
        status('');
        syncEmojiButtons();
        reopenForEdit();
        refresh();
      });
      grid.append(b);
    });
  };
  renderEmojiGrid();
  state.emoji = defaultEmojiFor(state.template);
  syncEmojiButtons();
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
  const syncRemind = () => { remindBox.hidden = !opensOn.value; };
  opensOn.addEventListener('input', syncRemind);
  opensOn.addEventListener('change', syncRemind);
  /* ---- create + send ---- */
  async function cloneReusedMediaIfNeeded() {
    const byCard = new Map();
    state.photos.forEach((p) => {
      if (p.id && p.fromCardId) {
        if (!byCard.has(p.fromCardId)) byCard.set(p.fromCardId, { photos: [], video: null });
        byCard.get(p.fromCardId).photos.push(p);
      }
    });
    if (state.video && state.video.id && state.video.fromCardId) {
      const cid = state.video.fromCardId;
      if (!byCard.has(cid)) byCard.set(cid, { photos: [], video: null });
      byCard.get(cid).video = state.video;
    }
    for (const [cardId, group] of byCard.entries()) {
      const res = await fetch('/api/cards/' + cardId + '/clone-media', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': YLT.csrf() },
        body: JSON.stringify({
          photos: group.photos.map((p) => p.id),
          video: group.video ? group.video.id : null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not copy your photos/video for the next card. Please add them again.');
      const pMap = body.photos || {};
      group.photos.forEach((p) => {
        if (pMap[String(p.id)]) { p.id = pMap[String(p.id)]; p.fromCardId = null; }
      });
      if (group.video && body.video) {
        group.video.id = body.video;
        group.video.fromCardId = null;
      }
    }
  }

  function focusField(sel, msg) {
    const target = $(sel);
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.focus({ preventScroll: true });
    if (msg && target.setCustomValidity && target.reportValidity) {
      target.setCustomValidity(msg);
      setTimeout(() => target.reportValidity(), 220);
    }
  }

  const remNextYear = $('#remind-next-year'), occDateWrap = $('#occasion-date-wrap'), occDateInput = $('#occasion-date');
  if (remNextYear && occDateWrap) {
    remNextYear.addEventListener('change', () => {
      occDateWrap.hidden = !remNextYear.checked;
      if (remNextYear.checked && occDateInput && !occDateInput.value) {
        const d = new Date();
        occDateInput.value = d.toISOString().slice(0, 10);
      }
    });
  }
  $('#card-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isGroupTpl(state.template)) {
      if (!state.from.trim()) { const m = 'Add your name so the group knows who started it.'; status(m, true); focusField('#from', m); return; }
      const title = ($('#grp-title') && $('#grp-title').value.trim()) || '';
      if (!title) { const m = 'Give your group challenge a name (e.g. Sisk Family).'; status(m, true); focusField('#grp-title', m); return; }
      const btn = $('#create'); btn.disabled = true; status('Creating group challenge…');
      try {
        const res = await fetch('/api/group-challenges', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-CSRFToken': YLT.csrf() },
          body: JSON.stringify({
            game_slug: ($('#grp-game') && $('#grp-game').value) || 'craic',
            title,
            from: state.from.trim(),
            round_label: ($('#grp-round') && $('#grp-round').value.trim()) || null,
            note: ($('#grp-note') && $('#grp-note').value.trim()) || null,
            base_url: ($('#grp-base-url') && $('#grp-base-url').value.trim()) || null,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Could not create group challenge.');
        showSent(body);
        status('');
      } catch (err) {
        status(err.message, true);
      } finally {
        btn.disabled = false;
      }
      return;
    }
    if (isGameTpl(state.template)) {
      if (!state.from.trim()) { const m = 'Add your name so your opponent knows who challenged them.'; status(m, true); focusField('#from', m); return; }
      if (!state.to.trim()) { const m = "Add your opponent's name."; status(m, true); focusField('#to', m); return; }
      const btn = $('#create'); btn.disabled = true; status('Setting up the board…');
      try {
        const res = await fetch('/api/games', {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-CSRFToken': YLT.csrf() },
          body: JSON.stringify({
            game_type: state.template === 'game-chess' ? 'chess' : (state.template === 'game-connect4' ? 'connect4' : (state.template === 'game-draughts' ? 'draughts' : (state.template === 'game-battleship' ? 'battleship' : (state.template === 'game-hangman' ? 'hangman' : (state.template === 'game-dots' ? 'dots' : (state.template === 'game-map' ? 'map' : 'tictactoe')))))),
            from: state.from.trim(),
            to: state.to.trim(),
            first_move: state.template === 'game-tictactoe' ? state.gameFirstMove : null,
            quick_start: (state.template === 'game-chess' || state.template === 'game-connect4' || state.template === 'game-draughts' || state.template === 'game-dots') && state.gameQuickStart,
            secret_word: state.template === 'game-hangman' ? (($('#hm-word') && $('#hm-word').value.trim()) || null) : null,
            secret_hint: state.template === 'game-hangman' ? (($('#hm-hint') && $('#hm-hint').value.trim()) || null) : null,
            clock_minutes: state.template === 'game-chess' ? (parseInt(($('#chess-clock') && $('#chess-clock').value) || '0', 10) || 0) : 0,
            note: state.gameNote.trim() || null,
            notify_turn: $('#notify').checked,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Could not start the game. Please try again.');
        showSentGame(body);
      } catch (err) {
        status(err.message, true); btn.disabled = false;
      }
      return;
    }
    if (data.atCardLimit) { status('You have the maximum number of active cards. Delete one from My cards first.', true); return; }
    if (!state.from.trim()) { const m = 'Add your name so they know who it\'s from.'; status(m, true); focusField('#from', m); return; }
    if (!state.message.trim()) { const m = 'Write a little message first.'; status(m, true); focusField('#message', m); return; }
    if (state.video && state.video.busy) { status('Hang on, your recording is still getting ready…', true); return; }
    if (state.photos.some((p) => p.busy)) { status('Hang on, your photos are still uploading…', true); return; }
    const btn = $('#create'); btn.disabled = true; status('Wrapping it up…');
    try {
      await cloneReusedMediaIfNeeded();
      const res = await fetch('/api/cards', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': YLT.csrf() },
        body: JSON.stringify({ template: state.template, headline: state.headline, to: state.to, from: state.from, signoff: state.signoff, message: state.message, letter: state.letter.trim(), event_date: isInviteTpl(state.template) ? (state.eventDate || null) : null, event_time: isInviteTpl(state.template) ? (state.eventTime || null) : null, event_location: isInviteTpl(state.template) ? (state.eventLocation.trim() || null) : null, remind_next_year: (state.template === 'birthday' || state.template === 'anniversary') && !!($('#remind-next-year') && $('#remind-next-year').checked), occasion_date: ($('#occasion-date') && $('#occasion-date').value) || null, opens_on: opensOn.value || null, notify_open: $('#notify').checked, remind_sender: !!opensOn.value && $('#remind').checked, whatsapp: $('#wa-num').value.trim() || null, video: state.video && state.video.id ? state.video.id : null, emoji: state.emoji, photos: state.photos.map((p) => p.id) }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Something went wrong. Please try again.');
      showSent(body);
    } catch (err) {
      status(err.message, true); btn.disabled = false;
    }
  });

  if (navigator.share) {
    const ns = $('#native-share'); ns.hidden = false;
    ns.addEventListener('click', () => { if (lastSent) navigator.share({ text: lastSent.share_text }).catch(() => {}); });
  }
  $('#copy-btn').addEventListener('click', async () => {
    if (!lastSent) return;
    try { await navigator.clipboard.writeText(lastSent.url); } catch (e) { $('#share-link').select(); document.execCommand('copy'); }
    $('#copy-btn').textContent = 'Copied ✓'; setTimeout(() => ($('#copy-btn').textContent = 'Copy'), 1600);
  });
  $('#reuse-card').addEventListener('click', () => reopenForEdit({ focusTo: true }));

  function showSentGame(g) {
    lastSent = g;
    $('#create').disabled = false;
    status('');
    $('#send-area').hidden = true; $('#sent-area').hidden = false;
    const isChess = g.game_type === 'chess';
    const isC4 = g.game_type === 'connect4';
    const isDr = g.game_type === 'draughts';
    const isBs = g.game_type === 'battleship';
    const tg = $('#sent-try-games'); if (tg) tg.hidden = true;
    const h3 = $('#sent-area h3'); if (h3) h3.textContent = isChess ? 'Your Chess game is ready ♟️' : (isC4 ? 'Your Connect Four game is ready 🔴' : (isDr ? 'Your Draughts game is ready ⛃' : (isBs ? 'Your Battleships fleet is ready ⚓' : 'Your game is ready 🎮')));
    const sub = $('#sent-area p.muted'); if (sub) sub.textContent = (isChess || isC4 || isDr || isBs) ? 'Open your board to make Move #1 — you get the WhatsApp link right after.' : 'Send this link to your opponent on WhatsApp so they can make their move.';
    $('#wa-btn').href = 'https://wa.me/?text=' + encodeURIComponent(g.share_text);
    $('#share-link').value = g.url;
    const viewBtn = $('#view-btn');
    viewBtn.href = g.my_url;
    viewBtn.textContent = isChess ? 'Open my board (White · Move #1)' : (isC4 ? 'Open my board (Yellow · Move #1)' : (isDr ? 'Open my board (Gold · Move #1)' : (isBs ? 'Open radar & fire Shot #1' : 'Open my game board')));
    if (isChess || isC4 || isDr || isBs) {
      viewBtn.className = 'btn btn-lg btn-block';
      $('#wa-btn').hidden = true;
      const linkBox = $('#share-link').closest('.linkbox'); if (linkBox) linkBox.hidden = true;
    } else {
      viewBtn.className = 'btn btn-ghost';
      $('#wa-btn').hidden = false;
      $('#wa-btn').className = 'btn btn-wa btn-lg btn-block';
      const linkBox = $('#share-link').closest('.linkbox'); if (linkBox) linkBox.hidden = false;
    }
    $('#sent-area').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function showSent(c) {
    lastSent = c;
    state.photos.forEach((p) => { if (p.id) p.fromCardId = c.id; });
    if (state.video && state.video.id) state.video.fromCardId = c.id;
    $('#create').disabled = false;
    status('');
    $('#send-area').hidden = true; $('#sent-area').hidden = false;
    const tg = $('#sent-try-games'); if (tg) tg.hidden = false;
    const h3 = $('#sent-area h3'); if (h3) h3.textContent = 'Your card is ready 🎉';
    const sub = $('#sent-area p.muted'); if (sub) sub.textContent = "Send it on WhatsApp and it'll unwrap on their phone.";
    $('#wa-btn').hidden = false;
    $('#wa-btn').className = 'btn btn-wa btn-lg btn-block';
    $('#wa-btn').href = 'https://wa.me/?text=' + encodeURIComponent(c.share_text);
    let teaserBtn = $('#teaser-share-btn');
    let teaserStatus = $('#teaser-share-status');
    const canTeaser = !!(window.YLT && YLT.teaserShare && YLT.teaserShare.hasTeaser(state.template));
    if (canTeaser) {
      if (!teaserBtn) {
        teaserBtn = el('button', 'btn btn-block', '🎬 Send moving teaser + link');
        teaserBtn.type = 'button';
        teaserBtn.id = 'teaser-share-btn';
        teaserStatus = el('p', 'small muted');
        teaserStatus.id = 'teaser-share-status';
        teaserStatus.setAttribute('role', 'status');
        const waBtn = $('#wa-btn');
        waBtn.parentNode.insertBefore(teaserBtn, waBtn.nextSibling);
        waBtn.parentNode.insertBefore(teaserStatus, teaserBtn.nextSibling);
      }
      teaserBtn.hidden = false;
      teaserStatus.textContent = '';
      const teaserOpts = { to: state.to, from: state.from, title: state.headline };
      if (YLT.teaserShare.prefetch) YLT.teaserShare.prefetch(state.template, teaserOpts);
      teaserBtn.onclick = () => YLT.teaserShare.share(
        state.template,
        c.share_text,
        teaserStatus,
        teaserBtn,
        teaserOpts
      );
    } else if (teaserBtn) {
      teaserBtn.hidden = true;
      if (teaserStatus) teaserStatus.textContent = '';
    }
    const linkBox = $('#share-link').closest('.linkbox'); if (linkBox) linkBox.hidden = false;
    $('#share-link').value = c.url;
    const viewBtn = $('#view-btn');
    viewBtn.href = c.url;
    viewBtn.textContent = 'Preview as recipient';
    viewBtn.className = 'btn btn-ghost';
    $('#sent-area').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  $('#another').addEventListener('click', () => location.reload());
})();
