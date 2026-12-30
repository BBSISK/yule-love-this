/* Yule Love This: the 3D pop-up card engine.
 *
 * One engine renders the card for the builder's live preview AND for the person who receives it.
 * The 3D is plain CSS (perspective + preserve-3d): a wall that stands up, a floor that folds out toward you,
 * and cut-outs that rise from the floor on hinges. No libraries, no external requests.
 *
 *   const card = YLT.renderCard(hostElement, config, { preview: false, onOpen: fn });
 *   card.open();  card.replay();  card.update(newConfig);  card.destroy();
 *
 * config = { template, headline, to, from, message, emoji: [], photos: [urls] }
 * User text is only ever inserted with textContent (never innerHTML).
 */
(function () {
  const YLT = (window.YLT = window.YLT || {});
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;


  /* ---------- a little music-box tune, made in the browser (no audio files, nothing downloaded) ----------
   * "Jingle Bells" (James Lord Pierpont, 1857) for Christmas cards and "Auld Lang Syne" (traditional) for New Year's cards.
   * Both are in the public domain. Notes are scheduled on the Web Audio clock inside the tap gesture phones require. */
  const NYE_TPLS = new Set([
    'nye-champagne', 'nye-survival', 'nye-dog', 'nye-fortune', 'nye-countdown', 'nye-bed-by-10',
    'nye-scratch', 'nye-times', 'new-year', 'sky-lantern', 'turn-the-page',
  ]);
  const XMAS_TPLS = new Set([
    'candle', 'cracker', 'frost', 'snow-globe', 'sparkler', 'cabin-3d',
    'snowy-village', 'christmas-tree', 'fireside', 'northern-lights',
    'gingerbread', 'cat-tree-xmas', 'reindeer-dog-xmas', 'our-pups-xmas',
  ]);
  function tuneFor(tplId) {
    if (NYE_TPLS.has(tplId)) return 'auld';
    if (XMAS_TPLS.has(tplId)) return 'jingle';
    return null;
  }

  const music = (YLT.music = (function () {
    const F = {
      G3: 196.0, A3: 220.0, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0,
      C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.0,
      C: 261.63, D: 293.66, E: 329.63, F: 349.23, G: 392.0, c: 130.81, f: 174.61, g: 196.0,
    };
    const M_JINGLE = [ // [note, beats]
      ['E',1],['E',1],['E',2], ['E',1],['E',1],['E',2], ['E',1],['G',1],['C',1.5],['D',.5], ['E',4],
      ['F',1],['F',1],['F',1.5],['F',.5], ['F',1],['E',1],['E',1],['E',.5],['E',.5], ['E',1],['D',1],['D',1],['E',1], ['D',2],['G',2],
      ['E',1],['E',1],['E',2], ['E',1],['E',1],['E',2], ['E',1],['G',1],['C',1.5],['D',.5], ['E',4],
      ['F',1],['F',1],['F',1.5],['F',.5], ['F',1],['E',1],['E',1],['E',.5],['E',.5], ['G',1],['G',1],['F',1],['D',1], ['C',4],
    ];
    const BASS_JINGLE = ['c','c','c','c','f','c','c','g','c','c','c','c','f','c','g','c'];
    const M_AULD = [ // Auld Lang Syne in C major
      ['G4',1], ['C5',1.5],['C5',.5],['C5',1],['E5',1], ['D5',1.5],['C5',.5],['D5',1],['E5',1], ['C5',1.5],['C5',.5],['E5',1],['G5',1], ['A5',3],
      ['A5',1], ['G5',1.5],['E5',.5],['E5',1],['C5',1], ['D5',1.5],['C5',.5],['D5',1],['E5',1], ['C5',1.5],['A4',.5],['A4',1],['G4',1], ['C5',3],
      ['A5',1], ['G5',1.5],['E5',.5],['E5',1],['C5',1], ['D5',1.5],['C5',.5],['D5',1],['A5',1], ['G5',1.5],['E5',.5],['E5',1],['G5',1], ['A5',3],
      ['A5',1], ['G5',1.5],['E5',.5],['E5',1],['C5',1], ['D5',1.5],['C5',.5],['D5',1],['E5',1], ['C5',1.5],['A4',.5],['A4',1],['G4',1], ['C5',4],
    ];
    const BASS_AULD = ['C','C','G','C','F','C','G','F','C','F','C','G','C','F','C','G','C'];
    const BEAT = 0.42; // seconds
    let ctx = null, master = null, muted = false, playing = false, endTimer = 0;
    try { muted = localStorage.getItem('ylt-muted') === '1'; } catch (e) { /* storage can be blocked: fine */ }

    function unlock() {
      try {
        if (!ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return false;
          ctx = new AC();
        }
        if (ctx.state === 'suspended') ctx.resume();
        return true;
      } catch (e) { return false; }
    }
    function bell(freq, t, dur, vol, out) {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.5, dur * 1.9));
      g.connect(out);
      [[1, 1], [4, 0.22], [2.76, 0.1]].forEach(([mult, amp]) => {
        const o = ctx.createOscillator(), og = ctx.createGain();
        o.type = 'sine'; o.frequency.value = freq * mult; og.gain.value = amp;
        o.connect(og); og.connect(g);
        o.start(t); o.stop(t + Math.max(0.55, dur * 1.9) + 0.05);
      });
    }
    function play(delay, tune) {
      if (tune === null) return;
      const isAuld = tune === 'auld';
      const M = isAuld ? M_AULD : M_JINGLE;
      const BASS = isAuld ? BASS_AULD : BASS_JINGLE;
      const beat = isAuld ? 0.48 : 0.4;
      if (muted || !unlock()) return;
      stop();
      playing = true;
      master = ctx.createGain();
      master.gain.value = isAuld ? 0.18 : 0.2;
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp); comp.connect(ctx.destination);
      let t = ctx.currentTime + (delay || 0), beats = 0;
      M.forEach(([n, b]) => {
        bell(F[n], t, b * beat, 0.9, master);
        if (Math.abs(beats % 4) < 0.001 || Math.abs(beats % 4 - 2) < 0.001) {
          const bk = BASS[Math.floor(beats / 4)] || (isAuld ? 'C' : 'c');
          bell(F[bk] * (isAuld ? 0.5 : 1), t, 1.6 * beat, 0.48, master);
        }
        t += b * beat; beats += b;
      });
      clearTimeout(endTimer);
      endTimer = setTimeout(() => { playing = false; }, ((delay || 0) + beats * beat + 2) * 1000);
    }
    function stop() {
      clearTimeout(endTimer); playing = false;
      if (master && ctx) {
        const m = master; master = null;
        try { m.gain.cancelScheduledValues(ctx.currentTime); m.gain.setTargetAtTime(0, ctx.currentTime, 0.04); } catch (e) { /* ignore */ }
        setTimeout(() => { try { m.disconnect(); } catch (e) { /* ignore */ } }, 400);
      }
    }
    function setMuted(v) {
      muted = !!v;
      try { localStorage.setItem('ylt-muted', muted ? '1' : '0'); } catch (e) { /* ignore */ }
      if (muted) stop();
    }
    return { unlock, play, stop, setMuted, isMuted: () => muted, isPlaying: () => playing, supported: () => !!(window.AudioContext || window.webkitAudioContext) };
  })());

  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };

  const BOW = `<svg viewBox="0 0 140 104" aria-hidden="true"><defs>
      <linearGradient id="ylt-bw-l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></linearGradient></defs>
    <g class="ylt-bow-art">
    <path d="M70 56 L36 100 L56 93 L65 103 L74 66Z" class="ylt-bow-tail"/><path d="M70 56 L104 100 L84 93 L75 103 L66 66Z" class="ylt-bow-tail"/>
    <path d="M70 56 L36 100 L56 93 L65 103 L74 66Z M70 56 L104 100 L84 93 L75 103 L66 66Z" fill="url(#ylt-bw-l)"/>
    <path d="M70 56 C22 -16 -8 26 22 47 C38 58 58 60 70 56Z" class="ylt-bow-loop"/><path d="M70 56 C118 -16 148 26 118 47 C102 58 82 60 70 56Z" class="ylt-bow-loop"/>
    <path d="M70 54 C40 12 22 30 30 44 C42 54 58 57 70 54Z M70 54 C100 12 118 30 110 44 C98 54 82 57 70 54Z" fill="#000" opacity=".16"/>
    <path d="M70 56 C22 -16 -8 26 22 47 C38 58 58 60 70 56Z M70 56 C118 -16 148 26 118 47 C102 58 82 60 70 56Z" fill="url(#ylt-bw-l)"/>
    <ellipse cx="70" cy="54" rx="12" ry="11" class="ylt-bow-knot"/><ellipse cx="70" cy="54" rx="12" ry="11" fill="url(#ylt-bw-l)"/></g></svg>`;

  function layoutProps(cfg, t) {
    if (t.isGame) return [];
    const photos = cfg.photos || [];
    const out = [];
    const P = t.props;
    // cut-outs that belong to the design
    out.push({ ...P.left, x: 13, y: 50, key: 'left' });
    out.push({ ...P.right, x: 87, y: 54, key: 'right' });
    const heroScale = photos.length ? 1.12 : 1.2;
    out.push({ ...P.hero, w: P.hero.w * heroScale, h: P.hero.h * heroScale, x: 50, y: photos.length ? 31 : 62, key: 'hero' });
    if (photos.length < 3) (P.front || []).concat(photos.length < 2 ? (P.front2 || []) : []).forEach((f) => out.push({ ...f, y: 97, key: 'front' }));
    // the sender's photos: standing polaroids at the front
    const spots = {
      1: [{ x: 50, y: 92, w: 31, h: 35, tilt: -2 }],
      2: [{ x: 28, y: 92, w: 27, h: 31, tilt: -4 }, { x: 72, y: 90, w: 27, h: 31, tilt: 3 }],
      3: [{ x: 18, y: 93, w: 24, h: 28, tilt: -5 }, { x: 50, y: 88, w: 26, h: 30, tilt: 1 }, { x: 82, y: 93, w: 24, h: 28, tilt: 5 }],
    }[Math.min(photos.length, 3)] || [];
    photos.slice(0, 3).forEach((src, i) => out.push({ ...spots[i], src, key: 'photo' + i }));
    return out;
  }

  function renderCard(host, initialCfg, opts) {
    opts = Object.assign({ preview: false, onOpen: null }, opts || {});
    let cfg = Object.assign({ template: 'snowy-village', headline: '', to: '', from: '', message: '', emoji: [], photos: [] }, initialCfg);
    let state = 'closed'; // closed -> opening -> open
    let timers = [];
    let snow = null;
    const later = (fn, ms) => { const id = setTimeout(fn, ms); timers.push(id); return id; };

    host.textContent = '';
    const stage = el('div', 'ylt-stage');
    const persp = el('div', 'ylt-persp');
    const sway = el('div', 'ylt-sway');
    const idle = el('div', 'ylt-idle');
    const book = el('div', 'ylt-book');
    const wall = el('div', 'ylt-wall');
    const wallArt = el('div', 'ylt-wall-art');
    const note = el('div', 'ylt-note');
    const hEl = el('h2', 'ylt-headline');
    const toEl = el('p', 'ylt-to');
    const msgEl = el('p', 'ylt-message');
    const fromEl = el('p', 'ylt-from');
    note.append(hEl, toEl, msgEl, fromEl);
    wall.append(wallArt, note);
    const floor = el('div', 'ylt-floor');
    const floorSurface = el('div', 'ylt-floor-surface');
    floor.append(floorSurface);
    book.append(wall, floor);
    idle.append(book);
    sway.append(idle);
    persp.append(sway);

    const fx = el('div', 'ylt-fx');
    const canvas = el('canvas', 'ylt-snow');
    const floaters = el('div', 'ylt-floaters');
    fx.append(canvas, floaters);

    const cover = el('button', 'ylt-cover');
    cover.type = 'button';
    cover.setAttribute('aria-label', 'Open your Christmas card');
    const coverRibbonV = el('span', 'ylt-ribbon-v');
    const coverRibbonH = el('span', 'ylt-ribbon-h');
    const coverBow = el('span', 'ylt-bow', BOW);
    const tag = el('span', 'ylt-tag');
    const tagTo = el('span', 'ylt-tag-to');
    const tagFrom = el('span', 'ylt-tag-from');
    tag.append(tagTo, tagFrom);
    const hint = el('span', 'ylt-hint', 'Tap to open');
    cover.append(coverRibbonV, coverRibbonH, coverBow, tag, hint);
    persp.append(cover);

    const sound = el('button', 'ylt-sound');
    sound.type = 'button';
    const paintSound = () => {
      const m = music.isMuted();
      sound.textContent = m ? '🔇' : '🔊';
      sound.setAttribute('aria-label', m ? 'Turn the music on' : 'Turn the music off');
      sound.setAttribute('aria-pressed', m ? 'true' : 'false');
    };
    paintSound();
    sound.addEventListener('click', (e) => {
      e.stopPropagation();
      music.setMuted(!music.isMuted());
      paintSound();
      if (!music.isMuted() && state === 'open' && !tpl().cracker && !tpl().frost && !tpl().candle && !tpl().sparkler && !tpl().youGotThis && !tpl().homeStretch && !tpl().thankYou && !tpl().congratulations && !tpl().birthday && !tpl().goodLuck && !tpl().snowGlobe && !tpl().partyInvite) {
        const tn = tuneFor(cfg.template);
        if (tn) music.play(0.1, tn);
      }
    });
    const crackerHost = el('div', 'ylt-cracker-host');
    stage.append(persp, crackerHost, fx);
    if (!opts.preview && music.supported()) stage.append(sound);
    host.append(stage);

    /* ----- content ----- */
    function tpl() { return YLT.templates[cfg.template] || YLT.templates['snowy-village']; }

    function patchText() {
      hEl.textContent = cfg.headline || 'Merry Christmas!';
      toEl.textContent = cfg.to ? `Dear ${cfg.to},` : '';
      toEl.hidden = !cfg.to;
      msgEl.textContent = cfg.message || '';
      fromEl.textContent = cfg.from ? YLT.signOff(cfg.signoff, cfg.from) : '';
      const len = (cfg.message || '').length;
      note.dataset.size = len > 280 ? 'xl' : len > 190 ? 'l' : len > 110 ? 'm' : 's';
      tagTo.textContent = cfg.to ? `For ${cfg.to}` : 'For you';
      tagFrom.textContent = cfg.from ? `from ${cfg.from}` : '';
    }

    function applyPalette() {
      const p = tpl().palette;
      const s = stage.style;
      s.setProperty('--ink', p.ink); s.setProperty('--panel', p.panel); s.setProperty('--accent', p.accent);
      s.setProperty('--floor-a', p.floorA); s.setProperty('--floor-b', p.floorB);
      s.setProperty('--glow', p.glow || 'rgba(255,255,255,.3)'); s.setProperty('--wrap', p.wrap); s.setProperty('--ribbon', p.ribbon); s.setProperty('--page', p.page);
      stage.classList.toggle('ylt-planks', !!p.planks);
    }

    /* ----- optional real-3D scene (WebGL), used by designs flagged gl:true ----- */
    let gl = null, glToken = 0;
    function disposeGL() { glToken++; if (gl) { gl.dispose(); gl = null; } }
    let glLoader = window.__yltGL;
    function loadGL() {
      if (window.YLT3D) return Promise.resolve();
      if (!glLoader) {
        glLoader = window.__yltGL = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-gl-src"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || YLT.glSrc || '/static/js/diorama.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return glLoader;
    }

    /* ----- interactive pull-apart Christmas Cracker (designs flagged cracker:true) ----- */
    let cr = null, crToken = 0;
    function disposeCracker() { crToken++; if (cr) { cr.dispose(); cr = null; } crackerHost.textContent = ''; }
    let crLoader = window.__yltCracker;
    function loadCracker() {
      if (YLT.cracker) return Promise.resolve();
      if (!crLoader) {
        crLoader = window.__yltCracker = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-cracker-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/cracker.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return crLoader;
    }
    function mountCracker() {
      const token = ++crToken;
      loadCracker().then(() => {
        if (token !== crToken || !stage.isConnected || !YLT.cracker) return;
        cr = YLT.cracker.create(crackerHost, cfg, {
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled');
            startSnow();
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) cr.open(true);
      }).catch(() => { /* fallback: keep standard scene if script failed */ stage.classList.remove('ylt-cracker'); });
    }

    /* ----- interactive Frosty Window (designs flagged frost:true) ----- */
    let fr = null, frToken = 0;
    function disposeFrost() { frToken++; if (fr) { fr.dispose(); fr = null; } crackerHost.textContent = ''; }
    let frLoader = window.__yltFrost;
    function loadFrost() {
      if (YLT.frost) return Promise.resolve();
      if (!frLoader) {
        frLoader = window.__yltFrost = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-frost-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/frost.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return frLoader;
    }
    function mountFrost() {
      const token = ++frToken;
      loadFrost().then(() => {
        if (token !== frToken || !stage.isConnected || !YLT.frost) return;
        fr = YLT.frost.create(crackerHost, cfg, {
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) fr.open(true);
      }).catch(() => { stage.classList.remove('ylt-frost'); });
    }

    /* ----- interactive Christmas Candle (designs flagged candle:true) ----- */
    let cd = null, cdToken = 0;
    function disposeCandle() { cdToken++; if (cd) { cd.dispose(); cd = null; } crackerHost.textContent = ''; }
    let cdLoader = window.__yltCandle;
    function loadCandle() {
      if (YLT.candle) return Promise.resolve();
      if (!cdLoader) {
        cdLoader = window.__yltCandle = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-candle-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/candle.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return cdLoader;
    }
    function mountCandle() {
      const token = ++cdToken;
      loadCandle().then(() => {
        if (token !== cdToken || !stage.isConnected || !YLT.candle) return;
        cd = YLT.candle.create(crackerHost, cfg, {
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) cd.open(true);
      }).catch(() => { stage.classList.remove('ylt-candle'); });
    }

    /* ----- interactive Sparkler Sky (designs flagged sparkler:true) ----- */
    let sp = null, spToken = 0;
    function disposeSparkler() { spToken++; if (sp) { sp.dispose(); sp = null; } crackerHost.textContent = ''; }
    let spLoader = window.__yltSparkler;
    function loadSparkler() {
      if (YLT.sparkler) return Promise.resolve();
      if (!spLoader) {
        spLoader = window.__yltSparkler = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-sparkler-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/sparkler.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return spLoader;
    }
    function mountSparkler() {
      const token = ++spToken;
      loadSparkler().then(() => {
        if (token !== spToken || !stage.isConnected || !YLT.sparkler) return;
        sp = YLT.sparkler.create(crackerHost, cfg, {
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) sp.open(true);
      }).catch(() => { stage.classList.remove('ylt-sparkler'); });
    }

    /* ----- interactive You Got This (designs flagged youGotThis:true) ----- */
    let ygt = null, ygtToken = 0;
    function disposeYouGotThis() { ygtToken++; if (ygt) { ygt.dispose(); ygt = null; } crackerHost.textContent = ''; }
    let ygtLoader = window.__yltYouGotThis;
    function loadYouGotThis() {
      if (YLT.youGotThis) return Promise.resolve();
      if (!ygtLoader) {
        ygtLoader = window.__yltYouGotThis = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-ygt-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/yougotthis.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return ygtLoader;
    }
    function mountYouGotThis() {
      const token = ++ygtToken;
      loadYouGotThis().then(() => {
        if (token !== ygtToken || !stage.isConnected || !YLT.youGotThis) return;
        ygt = YLT.youGotThis.create(crackerHost, cfg, {
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) ygt.open(true);
      }).catch(() => { stage.classList.remove('ylt-ygt'); });
    }
    /* ----- interactive Home Stretch (designs flagged homeStretch:true) ----- */
    let hs = null, hsToken = 0;
    function disposeHomeStretch() { hsToken++; if (hs) { hs.dispose(); hs = null; } crackerHost.textContent = ''; }
    let hsLoader = window.__yltHomeStretch;
    function loadHomeStretch() {
      if (YLT.homeStretch) return Promise.resolve();
      if (!hsLoader) {
        hsLoader = window.__yltHomeStretch = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-hs-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/homestretch.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return hsLoader;
    }
    function mountHomeStretch() {
      const token = ++hsToken;
      loadHomeStretch().then(() => {
        if (token !== hsToken || !stage.isConnected || !YLT.homeStretch) return;
        hs = YLT.homeStretch.create(crackerHost, cfg, {
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) hs.open(true);
      }).catch(() => { stage.classList.remove('ylt-hs'); });
    }
    /* ----- interactive Thank You (designs flagged thankYou:true) ----- */
    let ty = null, tyToken = 0;
    function disposeThankYou() { tyToken++; if (ty) { ty.dispose(); ty = null; } crackerHost.textContent = ''; }
    let tyLoader = window.__yltThankYou;
    function loadThankYou() {
      if (YLT.thankYou) return Promise.resolve();
      if (!tyLoader) {
        tyLoader = window.__yltThankYou = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-ty-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/thankyou.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return tyLoader;
    }
    function mountThankYou() {
      const token = ++tyToken;
      loadThankYou().then(() => {
        if (token !== tyToken || !stage.isConnected || !YLT.thankYou) return;
        ty = YLT.thankYou.create(crackerHost, cfg, {
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) ty.open(true);
      }).catch(() => { stage.classList.remove('ylt-ty'); });
    }
    /* ----- interactive New Year (designs flagged newYear:true) ----- */
    let ny = null, nyToken = 0;
    function disposeNewYear() { nyToken++; if (ny) { ny.dispose(); ny = null; } crackerHost.textContent = ''; }
    let nyLoader = window.__yltNewYear;
    function loadNewYear() {
      if (YLT.newYear) return Promise.resolve();
      if (!nyLoader) {
        nyLoader = window.__yltNewYear = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-ny-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/newyear.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return nyLoader;
    }
    function mountNewYear() {
      const token = ++nyToken;
      loadNewYear().then(() => {
        if (token !== nyToken || !stage.isConnected || !YLT.newYear) return;
        ny = YLT.newYear.create(crackerHost, cfg, {
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) ny.open(true);
      }).catch(() => { stage.classList.remove('ylt-ny'); });
    }
    /* ----- interactive Congratulations (designs flagged congratulations:true) ----- */
    let cg = null, cgToken = 0;
    function disposeCongratulations() { cgToken++; if (cg) { cg.dispose(); cg = null; } crackerHost.textContent = ''; }
    let cgLoader = window.__yltCongratulations;
    function loadCongratulations() {
      if (YLT.congratulations) return Promise.resolve();
      if (!cgLoader) {
        cgLoader = window.__yltCongratulations = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-cg-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/congratulations.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return cgLoader;
    }
    function mountCongratulations() {
      const token = ++cgToken;
      loadCongratulations().then(() => {
        if (token !== cgToken || !stage.isConnected || !YLT.congratulations) return;
        cg = YLT.congratulations.create(crackerHost, cfg, {
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) cg.open(true);
      }).catch(() => { stage.classList.remove('ylt-cg'); });
    }
    /* ----- interactive Birthday (designs flagged birthday:true) ----- */
    let bd = null, bdToken = 0;
    function disposeBirthday() { bdToken++; if (bd) { bd.dispose(); bd = null; } crackerHost.textContent = ''; }
    let bdLoader = window.__yltBirthday;
    function loadBirthday() {
      if (YLT.birthday) return Promise.resolve();
      if (!bdLoader) {
        bdLoader = window.__yltBirthday = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-bd-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/birthday.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return bdLoader;
    }
    function mountBirthday() {
      const token = ++bdToken;
      loadBirthday().then(() => {
        if (token !== bdToken || !stage.isConnected || !YLT.birthday) return;
        bd = YLT.birthday.create(crackerHost, cfg, {
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) bd.open(true);
      }).catch(() => { stage.classList.remove('ylt-bd'); });
    }
    /* ----- interactive Good Luck (designs flagged goodLuck:true) ----- */
    let glk = null, glkToken = 0;
    function disposeGoodLuck() { glkToken++; if (glk) { glk.dispose(); glk = null; } crackerHost.textContent = ''; }
    let glkLoader = window.__yltGoodLuck;
    function loadGoodLuck() {
      if (YLT.goodLuck) return Promise.resolve();
      if (!glkLoader) {
        glkLoader = window.__yltGoodLuck = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-gl-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/goodluck.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return glkLoader;
    }
    function mountGoodLuck() {
      const token = ++glkToken;
      loadGoodLuck().then(() => {
        if (token !== glkToken || !stage.isConnected || !YLT.goodLuck) return;
        glk = YLT.goodLuck.create(crackerHost, cfg, {
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) glk.open(true);
      }).catch(() => { stage.classList.remove('ylt-glk'); });
    }
    /* ----- interactive Sky Lantern (designs flagged skyLantern:true) ----- */
    let sl = null, slToken = 0;
    function disposeSkyLantern() { slToken++; if (sl) { sl.dispose(); sl = null; } crackerHost.textContent = ''; }
    let slLoader = window.__yltSkyLantern;
    function loadSkyLantern() {
      if (YLT.skyLantern) return Promise.resolve();
      if (!slLoader) {
        slLoader = window.__yltSkyLantern = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-sl-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/skylantern.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return slLoader;
    }
    function mountSkyLantern() {
      const token = ++slToken;
      loadSkyLantern().then(() => {
        if (token !== slToken || !stage.isConnected || !YLT.skyLantern) return;
        sl = YLT.skyLantern.create(crackerHost, cfg, {
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) sl.open(true);
      }).catch(() => { stage.classList.remove('ylt-sl'); });
    }
    /* ----- interactive Turn the Page (designs flagged turnThePage:true) ----- */
    let tp = null, tpToken = 0;
    function disposeTurnThePage() { tpToken++; if (tp) { tp.dispose(); tp = null; } crackerHost.textContent = ''; }
    let tpLoader = window.__yltTurnThePage;
    function loadTurnThePage() {
      if (YLT.turnThePage) return Promise.resolve();
      if (!tpLoader) {
        tpLoader = window.__yltTurnThePage = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-tp-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/turnthepage.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return tpLoader;
    }
    function mountTurnThePage() {
      const token = ++tpToken;
      loadTurnThePage().then(() => {
        if (token !== tpToken || !stage.isConnected || !YLT.turnThePage) return;
        tp = YLT.turnThePage.create(crackerHost, cfg, {
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) tp.open(true);
      }).catch(() => { stage.classList.remove('ylt-tp'); });
    }
    /* ----- interactive Snow Globe (designs flagged snowGlobe:true) ----- */
    let sg = null, sgToken = 0;
    function disposeSnowGlobe() { sgToken++; if (sg) { sg.dispose(); sg = null; } crackerHost.textContent = ''; }
    let sgLoader = window.__yltSnowGlobe;
    function loadSnowGlobe() {
      if (YLT.snowGlobe) return Promise.resolve();
      if (!sgLoader) {
        sgLoader = window.__yltSnowGlobe = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-sg-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/snowglobe.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return sgLoader;
    }
    function mountSnowGlobe() {
      const token = ++sgToken;
      loadSnowGlobe().then(() => {
        if (token !== sgToken || !stage.isConnected || !YLT.snowGlobe) return;
        sg = YLT.snowGlobe.create(crackerHost, cfg, {
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) sg.open(true);
      }).catch(() => { stage.classList.remove('ylt-sg'); });
    }
    /* ----- interactive Party Invite (designs flagged partyInvite:true) ----- */
    let pi = null, piToken = 0;
    function disposePartyInvite() { piToken++; if (pi) { pi.dispose(); pi = null; } crackerHost.textContent = ''; }
    let piLoader = window.__yltPartyInvite;
    function loadPartyInvite() {
      if (YLT.partyInvite) return Promise.resolve();
      if (!piLoader) {
        piLoader = window.__yltPartyInvite = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-pi-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/partyinvite.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return piLoader;
    }
    function mountPartyInvite() {
      const token = ++piToken;
      loadPartyInvite().then(() => {
        if (token !== piToken || !stage.isConnected || !YLT.partyInvite) return;
        pi = YLT.partyInvite.create(crackerHost, cfg, {
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) pi.open(true);
      }).catch(() => { stage.classList.remove('ylt-pi'); });
    }
    let ir = null, irToken = 0;
    function disposeInviteReveal() { irToken++; if (ir) { ir.dispose(); ir = null; } }
    let irLoader = window.__yltInviteReveals;
    function loadInviteReveals() {
      if (YLT.inviteReveals) return Promise.resolve();
      if (!irLoader) {
        irLoader = window.__yltInviteReveals = new Promise((ok, no) => {
          const m = document.querySelector('meta[name="ylt-ir-js"]');
          const s = document.createElement('script');
          s.src = (m && m.content) || '/static/js/invite-reveals.js'; s.onload = ok; s.onerror = no; document.head.append(s);
        });
      }
      return irLoader;
    }
    function mountInviteReveal(kind) {
      const token = ++irToken;
      loadInviteReveals().then(() => {
        if (token !== irToken || !stage.isConnected || !YLT.inviteReveals) return;
        ir = YLT.inviteReveals.create(crackerHost, cfg, {
          kind,
          preview: opts.preview,
          reduce: reduceMotion(),
          onOpen: () => {
            state = 'open';
            stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
            const tn = tuneFor(cfg.template);
            if (!opts.preview && tn === 'auld') { music.unlock(); music.play(0.3, tn); }
            if (opts.onOpen) opts.onOpen();
          },
        });
        if (state === 'open' && !opts.preview) ir.open(true);
      }).catch(() => {
        // Fallback so a slow/failed reveal script never strands iOS users on a blank dark card.
        if (token !== irToken || !stage.isConnected) return;
        state = 'open';
        stage.classList.add('is-lifting', 'is-open', 'is-settled', 'is-ir-done');
        if (opts.onOpen) opts.onOpen();
      });
    }
    function glStart(instant) {
      if (!gl) return;
      if (instant) gl.start(reduceMotion() ? 0 : -6000); else gl.start(0);
    }
    function mountGL() {
      const token = ++glToken;
      loadGL().then(() => {
        if (token !== glToken || !stage.isConnected || !window.YLT3D || !YLT3D.supported()) throw 0;
        wallArt.innerHTML = '';
        gl = YLT3D.create(wallArt, { reduce: reduceMotion(), photos: (cfg.photos || []).slice(0, 3), name: cfg.to, onFocus: (f) => stage.classList.toggle('ylt-photo-focus', !!f) });
        if (state === 'open') glStart(true);
        else if (state === 'opening') glStart(false);
      }).catch(() => { /* no WebGL or script blocked: the flat picture already in place stays */ });
    }

    function buildScene() {
      applyPalette();
      disposeGL();
      disposeCracker();
      disposeFrost();
      disposeCandle();
      disposeSparkler();
      disposeYouGotThis();
      disposeHomeStretch();
      disposeThankYou();
      disposeNewYear();
      disposeCongratulations();
      disposeBirthday();
      disposeGoodLuck();
      disposeSkyLantern();
      disposeTurnThePage();
      disposeSnowGlobe();
      disposePartyInvite();
      disposeInviteReveal();
      const oldWP = wall.querySelector('.ylt-wall-photos');
      if (oldWP) oldWP.remove();
      const oldHP = host.querySelector('.ylt-below-photos');
      if (oldHP) oldHP.remove();
      const isGL = !!tpl().gl;
      const isCracker = !!tpl().cracker;
      const isFrost = !!tpl().frost;
      const isCandle = !!tpl().candle;
      const isSparkler = !!tpl().sparkler;
      const isYgt = !!tpl().youGotThis;
      const isHs = !!tpl().homeStretch;
      const isTy = !!tpl().thankYou;
      const isNy = !!tpl().newYear;
      const isCg = !!tpl().congratulations;
      const isBd = !!tpl().birthday;
      const isGlk = !!tpl().goodLuck;
      const isSl = !!tpl().skyLantern;
      const isTp = !!tpl().turnThePage;
      const isSg = !!tpl().snowGlobe;
      const isPi = !!tpl().partyInvite;
      const irKind = tpl().inviteReveal || '';
      const isGame = !!tpl().isGame;
      stage.classList.toggle('ylt-gl', isGL);
      stage.classList.toggle('ylt-cracker', isCracker);
      stage.classList.toggle('ylt-frost', isFrost);
      stage.classList.toggle('ylt-candle', isCandle);
      stage.classList.toggle('ylt-sparkler', isSparkler);
      stage.classList.toggle('ylt-ygt', isYgt);
      stage.classList.toggle('ylt-hs', isHs);
      stage.classList.toggle('ylt-ty', isTy);
      stage.classList.toggle('ylt-ny', isNy);
      stage.classList.toggle('ylt-cg', isCg);
      stage.classList.toggle('ylt-bd', isBd);
      stage.classList.toggle('ylt-glk', isGlk);
      stage.classList.toggle('ylt-sl', isSl);
      stage.classList.toggle('ylt-tp', isTp);
      stage.classList.toggle('ylt-sg', isSg);
      stage.classList.toggle('ylt-pi', isPi);
      stage.classList.toggle('ylt-ir', !!irKind && !opts.preview);
      stage.classList.toggle('ylt-is-game', isGame);
      stage.classList.toggle('ylt-full-photo', !!tpl().fullPhoto);
      stage.classList.toggle('ylt-is-cert', !!tpl().certCard || !!tpl().scratchCard || !!tpl().timesCard);
      if (isGame) { stopSnow(); floaters.textContent = ''; }
      else if (tpl().noSnow) { stopSnow(); canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height); }
      stage.style.touchAction = isGL ? 'pan-y' : '';
      if (isCracker) {
        patchText();
        mountCracker();
        return;
      }
      if (isFrost) {
        patchText();
        mountFrost();
        return;
      }
      if (isCandle) {
        patchText();
        mountCandle();
        return;
      }
      if (isSparkler) {
        patchText();
        mountSparkler();
        return;
      }
      if (isYgt) {
        patchText();
        mountYouGotThis();
        return;
      }
      if (isHs) {
        patchText();
        mountHomeStretch();
        return;
      }
      if (isTy) {
        patchText();
        mountThankYou();
        return;
      }
      if (isNy) {
        patchText();
        mountNewYear();
        return;
      }
      if (isCg) {
        patchText();
        mountCongratulations();
        return;
      }
      if (isBd) {
        patchText();
        mountBirthday();
        return;
      }
      if (isGlk) {
        patchText();
        mountGoodLuck();
        return;
      }
      if (isSl) {
        patchText();
        mountSkyLantern();
        return;
      }
      if (isTp) {
        patchText();
        mountTurnThePage();
        return;
      }
      if (isSg) {
        patchText();
        mountSnowGlobe();
        return;
      }
      if (isPi) {
        patchText();
        mountPartyInvite();
        return;
      }
      if (tpl().noReveal && !opts.preview) {
        patchText();
        paintWallArt();
        renderWallPolaroids();
        stage.classList.add('is-lifting', 'is-open', 'is-settled', 'ylt-no-reveal');
        state = 'open';
        if (opts.onOpen) later(() => opts.onOpen(), 60);
        return;
      }
      if (irKind && !opts.preview) {
        patchText();
        paintWallArt();
        renderWallPolaroids();
        stage.classList.remove('is-ir-done');
        mountInviteReveal(irKind);
        return;
      }
      paintWallArt();
      if (tpl().fullPhoto || tpl().inviteReveal || tpl().noReveal) renderWallPolaroids();
      if (isGL) mountGL();
      patchText();
      floor.textContent = '';
      floor.append(floorSurface);
      const props = layoutProps(cfg, tpl());
      // far to near, so they rise back-to-front
      props.sort((a, b) => a.y - b.y).forEach((p, i) => {
        const vars = `--x:${p.x};--y:${p.y};--w:${p.w.toFixed(2)};--h:${p.h.toFixed(2)};--d:${1250 + i * 150}ms;--tilt:${p.tilt || 0}deg`;
        const shadow = el('div', 'ylt-shadow'); shadow.style.cssText = vars;
        const prop = el('div', 'ylt-prop' + (p.src ? ' ylt-prop-photo' : '')); prop.style.cssText = vars;
        const face = el('div', 'ylt-prop-face');
        if (p.src) {
          const pol = el('div', 'ylt-polaroid');
          const img = new Image();
          img.alt = 'A photo from the sender';
          img.decoding = 'async';
          img.src = p.src;
          pol.append(img, el('span', 'ylt-tape'));
          face.append(pol);
        } else {
          face.innerHTML = p.art();
        }
        prop.append(face);
        floor.append(shadow, prop);
      });
    }

    function paintWallArt() {
      const photos = cfg.photos || [];
      if (tpl().scratchCard) {
        wallArt.textContent = '';
        const t = el('div', 'ylt-scratch');
        const inner = el('div', 'ylt-scratch-inner');
        const kick = el('div', 'ylt-scratch-kicker');
        kick.textContent = '★  GOLDEN TICKET · 2027  ★';
        const reels = el('div', 'ylt-scratch-reels');
        ['🥂', '🥂', '🥂'].forEach((em) => {
          const box = el('span', 'ylt-scratch-reel');
          box.textContent = em;
          reels.append(box);
        });
        const winLbl = el('div', 'ylt-scratch-win');
        winLbl.textContent = 'THREE OF A KIND — WINNER!';
        const hl = el('div', 'ylt-scratch-hl');
        hl.textContent = cfg.headline || "You're a Winner!";
        const to = el('div', 'ylt-scratch-to');
        to.textContent = cfg.to ? 'Prize for ' + cfg.to : 'Prize for You';
        const rule = el('div', 'ylt-scratch-rule');
        const msg = el('p', 'ylt-scratch-msg');
        msg.textContent = cfg.message || '';
        const from = el('div', 'ylt-scratch-from');
        from.textContent = cfg.from ? YLT.signOff(cfg.signoff, cfg.from) : 'Good for 2027';
        const foot = el('div', 'ylt-scratch-serial');
        foot.textContent = 'TICKET NO. 2027-' + String(Math.abs((cfg.to || cfg.from || 'GOLD').split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 11)) % 9000 + 1000) + '  ·  NON-EXPIRING CRAIC';
        inner.append(kick, reels, winLbl, hl, to, rule, msg, from, foot);
        t.append(inner);
        wallArt.append(t);
      } else if (tpl().timesCard) {
        wallArt.textContent = '';
        const p = el('div', 'ylt-times');
        const mast = el('div', 'ylt-times-mast');
        mast.textContent = 'THE 2027 TIMES';
        const datebar = el('div', 'ylt-times-datebar');
        datebar.textContent = 'SPECIAL EDITION  ·  1 JANUARY 2027  ·  PRICELESS';
        const hl = el('div', 'ylt-times-hl');
        hl.textContent = cfg.to
          ? ('BREAKING: ' + cfg.to.toUpperCase() + ' SURVIVES 2026!')
          : (cfg.headline || 'BREAKING: MADE IT TO 2027!');
        const deck = el('div', 'ylt-times-deck');
        deck.textContent = 'Friends confirm: “Still somehow standing — celebrations underway.”';
        const photoBox = el('div', 'ylt-times-photo');
        if (photos.length > 0) {
          const im = new Image();
          im.src = photos[0];
          im.alt = 'Front page photo';
          im.decoding = 'async';
          photoBox.append(im);
        } else {
          const art = el('div', 'ylt-times-no-photo');
          art.textContent = '🥂  🎆  2027';
          photoBox.append(art);
        }
        const cap = el('div', 'ylt-times-cap');
        cap.textContent = photos.length > 0
          ? 'EXCLUSIVE PHOTO · Captured moments before midnight.'
          : 'ARCHIVE SNAP · Official Midnight Desk.';
        const body = el('p', 'ylt-times-body');
        body.textContent = cfg.message || '';
        const byline = el('div', 'ylt-times-byline');
        byline.textContent = cfg.from ? ('Reported by ' + YLT.signOff(cfg.signoff, cfg.from)) : 'Special Correspondent';
        p.append(mast, datebar, hl, deck, photoBox, cap, body, byline);
        wallArt.append(p);
      } else if (tpl().certCard) {
        wallArt.textContent = '';
        const cert = el('div', 'ylt-cert');
        const inner = el('div', 'ylt-cert-inner');
        const kicker = el('div', 'ylt-cert-kicker');
        kicker.textContent = '★  OFFICIAL CERTIFICATE  ★';
        const title = el('div', 'ylt-cert-title');
        title.textContent = cfg.headline || 'SURVIVED 2026';
        const sub = el('div', 'ylt-cert-sub');
        sub.textContent = 'This proudly certifies that';
        const who = el('div', 'ylt-cert-name');
        who.textContent = cfg.to ? cfg.to : 'This Absolute Legend';
        const rule = el('div', 'ylt-cert-rule');
        const msg = el('p', 'ylt-cert-msg');
        msg.textContent = cfg.message || '';
        const list = el('ul', 'ylt-cert-list');
        [
          'Survived 365 days & multiple WhatsApp group chats',
          'Nodded politely during “quick” calls',
          'Reached 2027 with sense of humour mostly intact',
        ].forEach((txt) => {
          const li = el('li', 'ylt-cert-li');
          const chk = el('span', 'ylt-cert-chk');
          chk.textContent = '✓';
          const sp = el('span', '', txt);
          sp.textContent = txt;
          li.append(chk, sp);
          list.append(li);
        });
        const foot = el('div', 'ylt-cert-foot');
        const sig = el('div', 'ylt-cert-sig');
        const sigLine = el('div', 'ylt-cert-sigline');
        sigLine.textContent = cfg.from ? YLT.signOff(cfg.signoff, cfg.from) : 'Signed & Witnessed';
        const sigLbl = el('div', 'ylt-cert-siglbl');
        sigLbl.textContent = 'CERT #2026-' + String(Math.abs((cfg.to || cfg.from || 'NYE').split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 9000 + 1000);
        sig.append(sigLine, sigLbl);
        const seal = el('div', 'ylt-cert-seal');
        const sealTop = el('span', 'ylt-cert-seal-top');
        sealTop.textContent = 'APPROVED';
        const sealYr = el('span', 'ylt-cert-seal-yr');
        sealYr.textContent = '2026';
        seal.append(sealTop, sealYr);
        foot.append(sig, seal);
        inner.append(kicker, title, sub, who, rule, msg, list, foot);
        cert.append(inner);
        wallArt.append(cert);
      } else if (tpl().customBg && photos.length > 0) {
        wallArt.textContent = '';
        const bg = new Image();
        bg.src = photos[0];
        bg.alt = '';
        bg.className = 'ylt-custom-bg';
        bg.decoding = 'async';
        wallArt.append(bg);
      } else {
        wallArt.innerHTML = tpl().wall();
      }
    }

    function renderWallPolaroids() {
      const all = cfg.photos || [];
      const photos = (tpl().customBg || tpl().timesCard) ? all.slice(1, 3) : all.slice(0, 3);
      if (!photos.length) return;
      const strip = el('div', 'ylt-wall-photos');
      strip.setAttribute('data-count', String(photos.length));
      const tilts = photos.length === 1 ? [-2] : photos.length === 2 ? [-5, 4] : [-6, 1.5, 6];
      photos.forEach((src, i) => {
        const btn = el('button', 'ylt-wall-pol');
        btn.type = 'button';
        btn.style.setProperty('--ptilt', tilts[i] + 'deg');
        btn.style.setProperty('--pd', (180 + i * 110) + 'ms');
        btn.setAttribute('aria-label', 'View photo ' + (i + 1) + ' full size');
        const img = new Image();
        img.src = src;
        img.alt = 'Photo ' + (i + 1) + ' from the sender';
        img.decoding = 'async';
        btn.append(img);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          try { window.scrollTo(0, window.scrollY); } catch (err) {}
          const ov = el('div', 'letter-overlay ylt-wp-zoom');
          ov.setAttribute('role', 'dialog');
          ov.setAttribute('aria-modal', 'true');
          ov.setAttribute('aria-label', 'Photo preview');
          const box = el('div', 'ylt-wp-zoom-box');
          const big = new Image();
          big.src = src;
          big.alt = 'Photo ' + (i + 1) + ' from the sender';
          const x = el('button', 'letter-close', '✕');
          x.type = 'button';
          x.setAttribute('aria-label', 'Close photo');
          const close = () => {
            ov.remove();
            document.removeEventListener('keydown', onK);
            try { window.scrollTo(0, window.scrollY); } catch (err) {}
            try { btn.focus({ preventScroll: true }); } catch (err) {}
          };
          const onK = (ev) => { if (ev.key === 'Escape') close(); };
          x.addEventListener('click', close);
          ov.addEventListener('click', (ev) => { if (ev.target === ov) close(); });
          box.append(x, big);
          ov.append(box);
          document.body.append(ov);
          document.addEventListener('keydown', onK);
          x.focus();
        });
        strip.append(btn);
      });
      if (tpl().certCard || tpl().scratchCard || tpl().timesCard) {
        strip.classList.add('ylt-below-photos');
        // Keep in sync with card open state so photos appear neatly below once revealed
        host.append(strip);
      } else {
        wall.append(strip);
      }
    }

    function buildFloaters() {
      floaters.textContent = '';
      if (tpl().isGame) return;
      (cfg.emoji || []).forEach((e, i) => {
        for (let k = 0; k < 3; k++) {
          const s = el('span', 'ylt-floater');
          s.textContent = e;
          const seed = (i * 37 + k * 61 + 13) % 100;
          s.style.cssText = `--fx:${6 + ((seed * 7 + k * 29) % 84)}%;--fd:${(((i * 3 + k * 5) % 9) * 1.1).toFixed(1)}s;--fs:${(7 + ((seed + k * 3) % 5)).toFixed(0)}s;--fz:${(4.2 + (seed % 4) * 0.9).toFixed(1)}`;
          floaters.append(s);
        }
      });
    }

    /* ----- snow ----- */
    function startSnow() {
      if (snow || reduceMotion() || tpl().isGame) return;
      const ctx = canvas.getContext('2d');
      let w = 0, h = 0, raf = 0, last = 0;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const flakes = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 0.8 + Math.random() * 2.4, s: 0.03 + Math.random() * 0.07, p: Math.random() * 6.28 }));
      function size() {
        const r = stage.getBoundingClientRect();
        w = r.width; h = r.height;
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      function frame(t) {
        if (!stage.isConnected) return;
        const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        for (const f of flakes) {
          f.y += f.s * dt; f.p += dt;
          if (f.y > 1.03) { f.y = -0.03; f.x = Math.random(); }
          ctx.globalAlpha = 0.35 + f.r / 4;
          ctx.beginPath();
          ctx.arc((f.x + Math.sin(f.p) * 0.012) * w, f.y * h, f.r, 0, 6.283);
          ctx.fill();
        }
        raf = requestAnimationFrame(frame);
      }
      size();
      const ro = new ResizeObserver(size); ro.observe(stage);
      raf = requestAnimationFrame(frame);
      snow = { stop() { cancelAnimationFrame(raf); ro.disconnect(); ctx.clearRect(0, 0, w, h); } };
    }
    function stopSnow() { if (snow) { snow.stop(); snow = null; } }

    /* ----- sparkle burst when the card opens ----- */
    function burst() {
      if (reduceMotion()) return;
      for (let i = 0; i < 16; i++) {
        const s = el('span', 'ylt-spark', i % 3 === 0 ? '✨' : i % 3 === 1 ? '⭐' : '❄️');
        const a = (i / 16) * 6.283 + Math.random() * 0.4, d = 30 + Math.random() * 34;
        s.style.cssText = `--dx:${(Math.cos(a) * d).toFixed(1)}cqw;--dy:${(Math.sin(a) * d * 0.8).toFixed(1)}cqw;--sd:${(Math.random() * 120) | 0}ms`;
        fx.append(s);
        later(() => s.remove(), 1700);
      }
    }

    /* ----- state ----- */
    function settleOpen(instant) {
      if (instant) {
        stage.classList.add('no-anim');
        stage.classList.add('is-lifting', 'is-open', 'is-settled');
        glStart(true);
        void stage.offsetWidth; // flush so the end state applies with no transition
        stage.classList.remove('no-anim');
      }
      state = 'open';
      startSnow();
    }

    function open() {
      if (tpl().cracker) {
        if (cr) cr.open(false);
        return;
      }
      if (tpl().frost) {
        if (fr) fr.open(false);
        return;
      }
      if (tpl().candle) {
        if (cd) cd.open(false);
        return;
      }
      if (tpl().sparkler) {
        if (sp) sp.open(false);
        return;
      }
      if (tpl().youGotThis) {
        if (ygt) ygt.open(false);
        return;
      }
      if (tpl().homeStretch) {
        if (hs) hs.open(false);
        return;
      }
      if (tpl().thankYou) {
        if (ty) ty.open(false);
        return;
      }
      if (tpl().newYear) {
        if (ny) ny.open(false);
        return;
      }
      if (tpl().congratulations) {
        if (cg) cg.open(false);
        return;
      }
      if (tpl().birthday) {
        if (bd) bd.open(false);
        return;
      }
      if (tpl().goodLuck) {
        if (glk) glk.open(false);
        return;
      }
      if (tpl().skyLantern) {
        if (sl) sl.open(false);
        return;
      }
      if (tpl().turnThePage) {
        if (tp) tp.open(false);
        return;
      }
      if (tpl().snowGlobe) {
        if (sg) sg.open(false);
        return;
      }
      if (tpl().partyInvite) {
        if (pi) pi.open(false);
        return;
      }
      if (tpl().inviteReveal && !opts.preview) {
        if (ir) ir.open(false);
        return;
      }
      if (state !== 'closed') return;
      state = 'opening';
      if (!opts.preview) {
        const tn = tuneFor(cfg.template);
        if (tn) { music.unlock(); music.play(1.2, tn); }
      }
      if (reduceMotion()) {
        stage.classList.add('is-lifting', 'is-open', 'is-settled');
        settleOpen(true); glStart(true);
        if (opts.onOpen) opts.onOpen();
        return;
      }
      stage.classList.add('is-anticipation');
      later(() => {
        stage.classList.add('is-lifting');
        burst();
      }, 600);
      later(() => { stage.classList.add('is-open'); glStart(false); }, 820);
      later(() => { stage.classList.add('is-settled'); settleOpen(false); if (opts.onOpen) opts.onOpen(); }, 2200);
    }

    function reset() {
      timers.forEach(clearTimeout); timers = [];
      music.stop();
      stopSnow();
      if (gl) gl.reset();
      if (cr) cr.reset();
      if (fr) fr.reset();
      if (cd) cd.reset();
      if (sp) sp.reset();
      if (ygt) ygt.reset();
      if (hs) hs.reset();
      if (ty) ty.reset();
      if (ny) ny.reset();
      if (cg) cg.reset();
      if (bd) bd.reset();
      if (glk) glk.reset();
      if (sl) sl.reset();
      if (tp) tp.reset();
      if (sg) sg.reset();
      if (pi) pi.reset();
      stage.classList.remove('is-anticipation', 'is-lifting', 'is-open', 'is-settled');
      state = 'closed';
    }

    function replay() {
      if (tpl().cracker) {
        reset();
        if (opts.preview && cr) cr.previewReveal(950);
        return;
      }
      if (tpl().frost) {
        reset();
        if (opts.preview && fr) fr.previewReveal(950);
        return;
      }
      if (tpl().candle) {
        reset();
        if (opts.preview && cd) cd.previewReveal(950);
        return;
      }
      if (tpl().sparkler) {
        reset();
        if (opts.preview && sp) sp.previewReveal(950);
        return;
      }
      if (tpl().youGotThis) {
        reset();
        if (opts.preview && ygt) ygt.previewReveal(950);
        return;
      }
      if (tpl().homeStretch) {
        reset();
        if (opts.preview && hs) hs.previewReveal(950);
        return;
      }
      if (tpl().thankYou) {
        reset();
        if (opts.preview && ty) ty.previewReveal(950);
        return;
      }
      if (tpl().newYear) {
        reset();
        if (opts.preview && ny) ny.previewReveal(950);
        return;
      }
      if (tpl().congratulations) {
        reset();
        if (opts.preview && cg) cg.previewReveal(950);
        return;
      }
      if (tpl().birthday) {
        reset();
        if (opts.preview && bd) bd.previewReveal(950);
        return;
      }
      if (tpl().goodLuck) {
        reset();
        if (opts.preview && glk) glk.previewReveal(950);
        return;
      }
      if (tpl().skyLantern) {
        reset();
        if (opts.preview && sl) sl.previewReveal(950);
        return;
      }
      if (tpl().turnThePage) {
        reset();
        if (opts.preview && tp) tp.previewReveal(950);
        return;
      }
      if (tpl().snowGlobe) {
        reset();
        if (opts.preview && sg) sg.previewReveal(950);
        return;
      }
      if (tpl().partyInvite) {
        reset();
        if (opts.preview && pi) pi.previewReveal(950);
        return;
      }
      reset();
      stage.classList.add('is-replaying');
      void stage.offsetWidth;
      later(() => { stage.classList.remove('is-replaying'); open(); }, 900);
    }

    function update(next) {
      const tplChanged = next.template !== cfg.template;
      const photosChanged = JSON.stringify(next.photos || []) !== JSON.stringify(cfg.photos || []);
      const emojiChanged = JSON.stringify(next.emoji || []) !== JSON.stringify(cfg.emoji || []);
      cfg = Object.assign({}, cfg, next);
      if (tpl().cracker && !tplChanged) {
        patchText();
        if (cr) cr.update(cfg);
      } else if (tpl().frost && !tplChanged) {
        patchText();
        if (fr) fr.update(cfg);
      } else if (tpl().candle && !tplChanged) {
        patchText();
        if (cd) cd.update(cfg);
      } else if (tpl().sparkler && !tplChanged) {
        patchText();
        if (sp) sp.update(cfg);
      } else if (tpl().youGotThis && !tplChanged) {
        patchText();
        if (ygt) ygt.update(cfg);
      } else if (tpl().homeStretch && !tplChanged) {
        patchText();
        if (hs) hs.update(cfg);
      } else if (tpl().thankYou && !tplChanged) {
        patchText();
        if (ty) ty.update(cfg);
      } else if (tpl().newYear && !tplChanged) {
        patchText();
        if (ny) ny.update(cfg);
      } else if (tpl().congratulations && !tplChanged) {
        patchText();
        if (cg) cg.update(cfg);
      } else if (tpl().birthday && !tplChanged) {
        patchText();
        if (bd) bd.update(cfg);
      } else if (tpl().goodLuck && !tplChanged) {
        patchText();
        if (glk) glk.update(cfg);
      } else if (tpl().skyLantern && !tplChanged) {
        patchText();
        if (sl) sl.update(cfg);
      } else if (tpl().turnThePage && !tplChanged) {
        patchText();
        if (tp) tp.update(cfg);
      } else if (tpl().snowGlobe && !tplChanged) {
        patchText();
        if (sg) sg.update(cfg);
      } else if (tpl().partyInvite && !tplChanged) {
        patchText();
        if (pi) pi.update(cfg);
      } else if (tplChanged) {
        timers.forEach(clearTimeout); timers = [];
        buildScene();
        if (opts.preview && !tpl().cracker && !tpl().frost && !tpl().candle && !tpl().sparkler && !tpl().youGotThis && !tpl().homeStretch && !tpl().thankYou && !tpl().newYear && !tpl().congratulations && !tpl().birthday && !tpl().goodLuck && !tpl().skyLantern && !tpl().turnThePage && !tpl().snowGlobe && !tpl().partyInvite) {
          stage.classList.remove('is-anticipation', 'is-lifting', 'is-open', 'is-settled');
          state = 'closed';
          later(() => { if (stage.isConnected) open(); }, 950);
        } else if (state === 'open') {
          stage.classList.add('no-anim'); void stage.offsetWidth; void floor.offsetWidth; stage.classList.remove('no-anim');
        }
      } else if (photosChanged) {
        buildScene();
        if (state === 'open') { stage.classList.add('no-anim'); void stage.offsetWidth; void floor.offsetWidth; stage.classList.remove('no-anim'); }
      } else {
        patchText();
        if (gl) gl.setName(cfg.to);
      }
      if (emojiChanged) buildFloaters();
    }

    function destroy() { reset(); disposeGL(); disposeCracker(); disposeFrost(); disposeCandle(); disposeSparkler(); disposeYouGotThis(); disposeHomeStretch(); disposeThankYou(); disposeNewYear(); disposeCongratulations(); disposeBirthday(); disposeGoodLuck(); disposeSkyLantern(); disposeTurnThePage(); disposeSnowGlobe(); disposePartyInvite(); disposeInviteReveal(); host.textContent = ''; }

    /* ----- pointer tilt: move your mouse or finger and the whole card leans with you ----- */
    stage.addEventListener('pointermove', (e) => {
      if (state !== 'open' || reduceMotion()) return;
      const r = stage.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      sway.style.setProperty('--ry', (px * 14).toFixed(2) + 'deg');
      sway.style.setProperty('--rx', (-py * 6).toFixed(2) + 'deg');
    });
    stage.addEventListener('pointerleave', () => {
      sway.style.setProperty('--ry', '0deg'); sway.style.setProperty('--rx', '0deg');
    });
    /* the 3D diorama lives inside CSS-3D layers, so the browser reports those layers (not its canvas) as the target: route the pointer from the stage */
    stage.addEventListener('pointerdown', (e) => { if (gl && state === 'open') gl.pointer('down', e); });
    stage.addEventListener('pointermove', (e) => { if (gl && state === 'open') gl.pointer('move', e); });
    stage.addEventListener('pointerup', (e) => { if (gl && state === 'open') gl.pointer('up', e); });
    stage.addEventListener('pointercancel', (e) => { if (gl) gl.pointer('cancel', e); });
    cover.addEventListener('click', open);

    buildScene();
    buildFloaters();
    if (opts.preview && !tpl().cracker && !tpl().frost && !tpl().candle && !tpl().sparkler && !tpl().youGotThis && !tpl().homeStretch && !tpl().thankYou && !tpl().newYear && !tpl().congratulations && !tpl().birthday && !tpl().goodLuck && !tpl().skyLantern && !tpl().turnThePage && !tpl().snowGlobe && !tpl().partyInvite) { settleOpen(true); }

    return { open, replay, update, destroy, get state() { return state; }, el: stage };
  }

  /* "With love from Barry" / "Best wishes from Barry" / just "Barry": the sender chooses the wording; null means the default */
YLT.signOff = (signoff, from) => { const s = signoff == null ? 'With love from' : String(signoff).trim(); return s ? `${s} ${from}` : from; };

// Draw the sign-off so it never spills outside its plaque: shrink to fit (down to ~70%), then wrap onto two lines.
// Text is drawn with the caller's current textAlign; the LAST line sits on baseline y, an earlier line above it.
YLT.fillSignOff = (g, text, x, y, maxW, fs, fontFor) => {
  let size = fs;
  g.font = fontFor(size);
  while (g.measureText(text).width > maxW && size > fs * 0.7) { size -= 0.5; g.font = fontFor(size); }
  if (g.measureText(text).width <= maxW) { g.fillText(text, x, y); return; }
  const words = text.split(' '); let best = null;
  for (let k = 1; k < words.length; k++) {
    const a = words.slice(0, k).join(' '), b = words.slice(k).join(' ');
    const w = Math.max(g.measureText(a).width, g.measureText(b).width);
    if (!best || w < best.w) best = { a, b, w };
  }
  if (!best) { g.fillText(text, x, y, maxW); return; }
  g.fillText(best.a, x, y - size * 1.15, maxW); g.fillText(best.b, x, y, maxW);
};
YLT.renderCard = renderCard;
})();
