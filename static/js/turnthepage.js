/* Yule Love This: interactive "Turn the Page" New Year card (Tear off Dec 31 -> Jan 1).
 *
 * A luxury studio letterpress desk calendar sits on DECEMBER 31 with a gently curling corner.
 * Grab and peel the corner up-left (or swipe / tap / press the button): real-time diagonal
 * page-curl physics peel back the cotton paper along the top brass perforation to peek at
 * a gleaming gold-foil JANUARY 1 beneath. Past halfway, a crisp paper-tear snaps cleanly along
 * the perforation, the old year flutters away, and a radiant golden New Year's dawn blooms into
 * confetti, golden sparkles spelling the headline, the message card, and optional Polaroids (0-3).
 *
 * Zero external requests; strict-CSP safe; all user text drawn via Canvas fillText.
 */
(function () {
  const YLT = (window.YLT = window.YLT || {});

  const DISPLAY_FONT = '"YLT Display", Georgia, "Times New Roman", serif';
  const BODY_FONT = '"YLT Body", system-ui, -apple-system, sans-serif';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeInOut = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

  /* Calibrated normalized sheet geometry in static/img/tp-dec31.jpg (864x1152) */
  const PH = { w: 864, h: 1152 };
  const SHEET = { l: 0.1100, r: 0.8889, perfY: 0.1858, b: 0.9062 };

  /* ---- Web Audio: soft paper rustle, crisp perforation tear, bright sunrise chime ---- */
  const SFX = (function () {
    let ctx = null, tearBuf = null;
    const muted = () => !!(YLT.music && YLT.music.isMuted && YLT.music.isMuted());
    function ensure() {
      if (muted()) return null;
      try {
        if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC(); }
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
      } catch (e) { return null; }
    }
    function tone(freq, delay, dur, vol, type) {
      const c = ensure(); if (!c) return;
      const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
    }
    function ensureTearBuf(c) {
      if (tearBuf) return tearBuf;
      tearBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.42), c.sampleRate);
      const d = tearBuf.getChannelData(0);
      // Perforation micro-snaps modulated onto white noise for realistic tearing paper
      let prev = 0;
      for (let i = 0; i < d.length; i++) {
        const p = i / d.length;
        const grain = (Math.random() * 2 - 1);
        const hp = grain - prev * 0.72; prev = grain;
        const perfPulse = 0.65 + 0.35 * Math.sin(i * 0.19);
        const env = Math.sin(Math.pow(p, 0.75) * Math.PI);
        d[i] = hp * perfPulse * env;
      }
      return tearBuf;
    }
    function paperRustle() {
      const c = ensure(); if (!c) return;
      try {
        const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = ensureTearBuf(c);
        f.type = 'bandpass'; f.frequency.value = 1600; f.Q.value = 0.9;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.055, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        s.connect(f); f.connect(g); g.connect(c.destination);
        s.start(t, 0.05, 0.14);
      } catch (e) { /* ignore */ }
    }
    function paperTear() {
      const c = ensure(); if (!c) return;
      try {
        const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = ensureTearBuf(c);
        f.type = 'bandpass';
        f.frequency.setValueAtTime(1400, t);
        f.frequency.exponentialRampToValueAtTime(3400, t + 0.34);
        f.Q.value = 0.7;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.28, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.39);
        s.connect(f); f.connect(g); g.connect(c.destination);
        s.start(t);
      } catch (e) { /* ignore */ }
    }
    function dawnChord() {
      // Bright optimistic F major 9 sunrise arpeggio
      [349.23, 440.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.09, 1.9, 0.032, 'sine'));
    }
    function sparklePop(vol) { tone(920 + Math.random() * 640, 0, 0.24, vol || 0.022, 'sine'); }
    function formed() {
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => tone(f, i * 0.1, 1.8, 0.030, 'sine'));
    }
    return { ensure, paperRustle, paperTear, dawnChord, sparklePop, formed };
  })();

  function wrapLines(g, text, maxW, maxLines) {
    const out = [];
    String(text || '').split('\n').forEach((para) => {
      if (!para.trim()) { out.push(''); return; }
      let line = '';
      para.split(/(\s+)/).forEach((tok) => {
        while (g.measureText(tok).width > maxW && tok.length > 1) {
          let k = tok.length - 1;
          while (k > 1 && g.measureText(tok.slice(0, k)).width > maxW) k--;
          if (line.trim()) { out.push(line.trimEnd()); line = ''; }
          out.push(tok.slice(0, k));
          tok = tok.slice(k);
        }
        const test = line + tok;
        if (g.measureText(test).width > maxW && line.trim()) { out.push(line.trimEnd()); line = tok.trimStart(); } else line = test;
      });
      out.push(line.trimEnd());
    });
    if (maxLines && out.length > maxLines) {
      const t = out.slice(0, maxLines);
      t[maxLines - 1] = t[maxLines - 1].replace(/\s*\S*$/, '…');
      return t;
    }
    return out;
  }

  function drawCover(g, img, x, y, w, h) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s;
    g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  /* Sutherland-Hodgman polygon half-plane clip: keeps points where sign * ((p - M) . N) >= 0 */
  function clipPolyHalfPlane(poly, mx, my, nx, ny, keepPositive) {
    if (!poly.length) return [];
    const out = [];
    const sgn = keepPositive ? 1 : -1;
    const side = (p) => sgn * ((p.x - mx) * nx + (p.y - my) * ny);
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const da = side(a), db = side(b);
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db);
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    return out;
  }

  function reflectPt(p, mx, my, nx, ny) {
    const d = (p.x - mx) * nx + (p.y - my) * ny;
    return { x: p.x - 2 * d * nx, y: p.y - 2 * d * ny };
  }

  function tracePoly(g, poly) {
    if (!poly.length) return;
    g.beginPath();
    g.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) g.lineTo(poly[i].x, poly[i].y);
    g.closePath();
  }

  /* Warm champagne-gold & dawn glow sprites */
  const COLS = [[255, 218, 118], [255, 248, 220], [255, 190, 96], [244, 212, 146], [255, 232, 168]];
  const sprites = COLS.map(([r, gg, b]) => {
    const c = document.createElement('canvas'); c.width = 48; c.height = 48;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.18, `rgba(${r},${gg},${b},.95)`);
    gr.addColorStop(0.54, `rgba(${r},${gg},${b},.28)`);
    gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
    return c;
  });

  function assetUrl(metaName, fallback) {
    try { const m = document.querySelector('meta[name="' + metaName + '"]'); return (m && m.content) || fallback; } catch (e) { return fallback; }
  }
  const shared = { cal: { img: null, ready: false }, dawn: { img: null, ready: false } };
  function loadShared(key, meta, fb) {
    if (shared[key].img) return;
    const im = new Image(); im.decoding = 'async';
    im.onload = () => { shared[key].ready = true; };
    im.onerror = () => { shared[key].ready = false; };
    im.src = assetUrl(meta, fb);
    shared[key].img = im;
  }

  function create(host, initCfg, initOpts) {
    loadShared('cal', 'ylt-tp-dec31', '/static/img/tp-dec31.jpg');
    loadShared('dawn', 'ylt-tp-dawn', '/static/img/tp-dawn.jpg');

    const cfg = Object.assign({ template: 'turn-the-page', headline: 'Happy New Year!', to: '', from: '', signoff: 'With love from', message: '', emoji: [], photos: [] }, initCfg || {});
    const opts = Object.assign({ preview: false, reduce: false, onOpen: null }, initOpts || {});

    const root = document.createElement('div');
    root.className = 'ylt-tp-root';
    const cv = document.createElement('canvas');
    cv.className = 'ylt-tp-canvas';
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', 'December 31 desk calendar page. Peel the corner or tap to tear off the old year and open the card.');
    root.append(cv);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ylt-cr-btn';
    btn.textContent = '🗓️ Tear off Dec 31';
    if (!opts.preview) root.append(btn);
    host.append(root);

    const ctx = cv.getContext('2d');
    let W = 400, H = 560, DPR = 1, raf = 0, alive = true, lastT = performance.now(), autoTimer = 0;

    function calGeom() {
      const k = Math.max(W / PH.w, H / PH.h);
      const dw = PH.w * k, dh = PH.h * k;
      const ox = (W - dw) / 2, oy = (H - dh) / 2;
      return {
        k, ox, oy, dw, dh, s: W / 400,
        sheet: {
          x0: ox + SHEET.l * dw,
          x1: ox + SHEET.r * dw,
          y0: oy + SHEET.perfY * dh,
          y1: oy + SHEET.b * dh,
        },
      };
    }

    function size() {
      const r = root.getBoundingClientRect();
      W = Math.max(180, r.width || 400);
      H = Math.max(240, r.height || 560);
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      if (st.torn) layoutHeadline();
    }

    const photoImgs = [];
    function loadPhotos(urls) {
      photoImgs.length = 0;
      (urls || []).slice(0, 3).forEach((u) => {
        const rec = { url: u, img: new Image(), ready: false };
        rec.img.onload = () => { rec.ready = true; };
        rec.img.src = u;
        photoImgs.push(rec);
      });
    }
    loadPhotos(cfg.photos);

    const parts = [];    // headline sparkle particles
    const confetti = []; // gold & cream confetti ribbons + paper fibers
    const bits = [];     // ambient sparkle bursts

    const st = {
      torn: false,
      tearing: false,
      tearStart: 0,
      dawnStart: 0,
      formed: false,
      shimmer: 0,
      reveal: 0,
      peel: 0.06,      // 0..1 corner peel amount
      peelTarget: 0.06,
      flyOff: 0,       // 0..1 sheet tumbling off after snapping free
      drag: false,
      dragId: null,
      dragX0: 0,
      dragY0: 0,
      lastRustle: 0,
      hintAlpha: 1,
      photoRects: [],
      zoomPhoto: -1,
      openedCb: false,
    };

    const rnd = (a, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
    const CONF_COLS = ['#ffd873', '#fff4cc', '#e5b24c', '#f5e6c8', '#ffc456', '#ffffff'];

    function spawnConfetti(x, y, count, speed, isFiber) {
      for (let i = 0; i < count; i++) {
        if (confetti.length > 180) break;
        const a = isFiber ? rnd(-Math.PI, 0) : rnd(TAU);
        const v = speed * (0.25 + Math.random() * 0.9);
        confetti.push({
          x, y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - (isFiber ? 18 : 40),
          w: isFiber ? rnd(3, 6) : rnd(5, 10),
          h: isFiber ? rnd(2, 4) : rnd(3, 5.5),
          rot: rnd(TAU),
          vr: rnd(-7, 7),
          flutPh: rnd(TAU),
          col: isFiber ? '#f4ead6' : CONF_COLS[(Math.random() * CONF_COLS.length) | 0],
          life: isFiber ? rnd(0.7, 1.4) : rnd(2.2, 4.4),
          max: isFiber ? 1.2 : 3.8,
        });
      }
    }

    function burstBits(x, y, count, speed, lifeScale) {
      for (let i = 0; i < count; i++) {
        if (bits.length > 220) break;
        const a = rnd(TAU), v = speed * (0.22 + Math.random() * 0.9);
        const life = rnd(0.55, 1.35) * (lifeScale || 1);
        bits.push({
          x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 18,
          r: rnd(0.8, 1.9), life, max: life,
          c: (Math.random() * sprites.length) | 0,
        });
      }
    }

    function sampleText(text, maxW, maxH) {
      const oc = document.createElement('canvas'); oc.width = 960; oc.height = 360;
      const og = oc.getContext('2d');
      let fs = 128, lines = [];
      for (; fs >= 38; fs -= 4) {
        og.font = `italic 700 ${fs}px ${DISPLAY_FONT}`;
        const raw = (text || 'Happy New Year!').trim() || 'Happy New Year!';
        const words = raw.split(/\s+/);
        lines = []; let cur = '';
        words.forEach((w) => {
          const t = cur ? cur + ' ' + w : w;
          if (og.measureText(t).width > 820 && cur) { lines.push(cur); cur = w; } else cur = t;
        });
        if (cur) lines.push(cur);
        if (lines.length <= 2 && lines.every((l) => og.measureText(l).width <= 840)) break;
      }
      const lh = fs * 1.18, totalH = lines.length * lh;
      og.clearRect(0, 0, oc.width, oc.height);
      og.fillStyle = '#fff'; og.textAlign = 'center'; og.textBaseline = 'middle';
      og.font = `italic 700 ${fs}px ${DISPLAY_FONT}`;
      lines.forEach((l, i) => og.fillText(l, oc.width / 2, oc.height / 2 - totalH / 2 + lh * (i + 0.5)));

      const d = og.getImageData(0, 0, oc.width, oc.height).data;
      let minX = oc.width, maxX = 0, minY = oc.height, maxY = 0;
      for (let y = 0; y < oc.height; y += 2) for (let x = 0; x < oc.width; x += 2) {
        if (d[(y * oc.width + x) * 4 + 3] > 110) {
          if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
      if (maxX <= minX) return [];
      const bw = maxX - minX, bh = maxY - minY;
      const sc = Math.min(maxW / bw, maxH / bh);
      const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
      const step = Math.max(4, Math.round(Math.sqrt((bw * bh) / 1500)));
      const pts = [];
      for (let y = minY; y <= maxY; y += step) for (let x = minX; x <= maxX; x += step) {
        if (d[(y * oc.width + x) * 4 + 3] > 125) {
          pts.push({ tx: (x - cx) * sc, ty: (y - cy) * sc });
        }
      }
      return pts;
    }

    function layoutHeadline() {
      const hasPhotos = photoImgs.length > 0;
      const topY = hasPhotos ? H * 0.165 : H * 0.155;
      const pts = sampleText(cfg.headline || 'Happy New Year!', W * 0.84, H * 0.165);
      if (parts.length && st.formed) {
        parts.length = 0;
        pts.forEach((pt) => {
          parts.push({
            x: W / 2 + pt.tx, y: topY + pt.ty, tx: W / 2 + pt.tx, ty: topY + pt.ty,
            sx: W / 2, sy: topY, t: 1, dur: 1, delay: 0, state: 'set',
            c: (Math.random() * sprites.length) | 0,
            r: rnd(0.85, 1.5), ph: rnd(TAU), f: rnd(1.5, 3.2),
          });
        });
      }
      return { pts, topY };
    }

    function triggerTear(silent, instant) {
      if (st.torn || st.tearing) return;
      st.tearing = true;
      st.torn = true;
      st.drag = false;
      st.tearStart = performance.now();
      st.dawnStart = st.tearStart + 520;
      btn.hidden = true;

      const cg = calGeom(), s = cg.s;
      if (!silent && !instant) {
        SFX.ensure();
        SFX.paperTear();
        setTimeout(() => SFX.dawnChord(), 380);
      }

      if (opts.reduce || instant) {
        st.peel = 1; st.flyOff = 1; st.dawnStart = performance.now() - 2000;
        st.formed = true; st.reveal = 1;
        layoutHeadline();
        if (!st.openedCb && opts.onOpen) { st.openedCb = true; opts.onOpen(); }
        return;
      }

      // Tiny cream paper fibers fluttering right along the top perforation tear line
      for (let i = 0; i < 8; i++) {
        const fx = lerp(cg.sheet.x0 + 10, cg.sheet.x1 - 10, i / 7);
        spawnConfetti(fx, cg.sheet.y0, 2, 55 * s, true);
      }

      // Golden dawn confetti burst as Jan 1 blooms
      setTimeout(() => {
        if (!alive || !st.torn) return;
        spawnConfetti(W * 0.5, H * 0.42, 48, 175 * s, false);
        burstBits(W * 0.5, H * 0.36, 36, 130 * s, 1.2);
      }, 420);

      const { pts, topY } = layoutHeadline();
      parts.length = 0;
      pts.forEach((pt, idx) => {
        const ox = W * (0.25 + 0.5 * ((idx * 19) % 31) / 31);
        const oy = H * (0.45 + 0.15 * ((idx * 7) % 11) / 11);
        parts.push({
          x: ox, y: oy, sx: ox, sy: oy,
          tx: W / 2 + pt.tx, ty: topY + pt.ty,
          t: 0, dur: rnd(0.95, 1.5),
          delay: 0.72 + rnd(0, 0.45),
          state: 'wait',
          c: (Math.random() * sprites.length) | 0,
          r: rnd(0.85, 1.5), ph: rnd(TAU), f: rnd(1.5, 3.2),
        });
      });

      setTimeout(() => {
        if (!alive || !st.torn) return;
        st.formed = true; st.shimmer = 1;
        if (!silent) SFX.formed();
        if (!st.openedCb && opts.onOpen) { st.openedCb = true; opts.onOpen(); }
      }, 2050);
    }

    function resetState(skipAuto) {
      clearTimeout(autoTimer);
      st.torn = false; st.tearing = false; st.formed = false;
      st.tearStart = 0; st.dawnStart = 0; st.shimmer = 0; st.reveal = 0;
      st.peel = 0.06; st.peelTarget = 0.06; st.flyOff = 0;
      st.drag = false; st.dragId = null; st.hintAlpha = 1;
      st.zoomPhoto = -1; st.photoRects = []; st.openedCb = false;
      parts.length = 0; confetti.length = 0; bits.length = 0;
      btn.hidden = false;
      if (opts.preview && !skipAuto) autoTimer = setTimeout(() => { if (alive && !st.torn) triggerTear(true, false); }, 1100);
    }

    /* ---- Pointer interaction: peel corner up-left or tap ---- */
    function ptFrom(e) {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    cv.addEventListener('pointerdown', (e) => {
      if (opts.preview) return;
      SFX.ensure();
      const p = ptFrom(e);
      if (st.torn) {
        if (st.formed && st.photoRects.length) {
          for (let i = st.photoRects.length - 1; i >= 0; i--) {
            const rc = st.photoRects[i];
            if (p.x >= rc.x && p.x <= rc.x + rc.w && p.y >= rc.y && p.y <= rc.y + rc.h) {
              st.zoomPhoto = st.zoomPhoto === rc.idx ? -1 : rc.idx;
              return;
            }
          }
          if (st.zoomPhoto !== -1) { st.zoomPhoto = -1; return; }
        }
        burstBits(p.x, p.y, 18, 95 * (W / 400), 1.0);
        spawnConfetti(p.x, p.y, 10, 110 * (W / 400), false);
        SFX.sparklePop(0.022);
        return;
      }
      st.drag = true; st.dragId = e.pointerId;
      st.dragX0 = p.x; st.dragY0 = p.y;
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    });

    cv.addEventListener('pointermove', (e) => {
      if (!st.drag || e.pointerId !== st.dragId || st.torn) return;
      const p = ptFrom(e);
      const cg = calGeom(), sh = cg.sheet;
      const sw = sh.x1 - sh.x0, shh = sh.y1 - sh.y0;
      // Measure diagonal drag up-left (works whether they grab the corner directly or swipe anywhere on the page)
      const dx = st.dragX0 - p.x;
      const dy = st.dragY0 - p.y;
      const diag = (dx * 0.72 + dy * 0.82) / (Math.hypot(sw, shh) * 0.72);
      st.peelTarget = clamp(0.07 + diag, 0.05, 0.95);

      const now = performance.now();
      if (st.peelTarget > 0.16 && now - st.lastRustle > 170) {
        st.lastRustle = now;
        SFX.paperRustle();
      }
      if (st.peelTarget >= 0.48) {
        st.drag = false;
        triggerTear(false);
      }
    });

    function endDrag(e) {
      if (!st.drag || (e && e.pointerId !== st.dragId)) return;
      const p = e ? ptFrom(e) : { x: st.dragX0, y: st.dragY0 };
      const dist = Math.hypot(p.x - st.dragX0, p.y - st.dragY0);
      st.drag = false; st.dragId = null;
      if (st.torn) return;
      if (st.peelTarget >= 0.30 || dist < 16) {
        triggerTear(false);
      } else {
        st.peelTarget = 0.06;
      }
    }
    cv.addEventListener('pointerup', endDrag);
    cv.addEventListener('pointercancel', () => { st.drag = false; st.dragId = null; st.peelTarget = 0.06; });
    btn.addEventListener('click', () => triggerTear(false));

    /* ---- Draw the gleaming JANUARY 1 page revealed under the peeling Dec 31 sheet ---- */
    function drawJan1Underneath(g, sh, s, now) {
      const cx = (sh.x0 + sh.x1) / 2, sw = sh.x1 - sh.x0, shh = sh.y1 - sh.y0;
      g.save();
      g.beginPath(); g.rect(sh.x0, sh.y0, sw, shh); g.clip();

      // Warm sunlit cream-gold stationery page with faint dawn glow rising from the bottom
      const pg = g.createLinearGradient(sh.x0, sh.y0, sh.x1, sh.y1);
      pg.addColorStop(0, '#fdf7e7');
      pg.addColorStop(0.55, '#f9ebcc');
      pg.addColorStop(1, '#f4d593');
      g.fillStyle = pg;
      g.fillRect(sh.x0, sh.y0, sw, shh);

      // Subtle sunbeam sheen sweeping diagonally across Jan 1
      const sweep = opts.reduce ? 0.5 : (0.5 + 0.5 * Math.sin(now * 0.0022));
      const sg = g.createLinearGradient(sh.x0, sh.y0 + shh * 0.2, sh.x1, sh.y1);
      sg.addColorStop(0, 'rgba(255, 255, 255, 0)');
      sg.addColorStop(clamp(0.35 + sweep * 0.25, 0.1, 0.85), 'rgba(255, 248, 224, 0.55)');
      sg.addColorStop(1, 'rgba(255, 210, 110, 0.25)');
      g.fillStyle = sg;
      g.fillRect(sh.x0, sh.y0, sw, shh);

      // Crisp gold-foil typography matching the exact proportions of Dec 31!
      const ruleW = sw * 0.68;
      g.strokeStyle = 'rgba(184, 134, 42, 0.72)';
      g.lineWidth = Math.max(1.2, 1.6 * s);
      g.beginPath();
      g.moveTo(cx - ruleW / 2, sh.y0 + shh * 0.205);
      g.lineTo(cx + ruleW / 2, sh.y0 + shh * 0.205);
      g.moveTo(cx - ruleW / 2, sh.y0 + shh * 0.79);
      g.lineTo(cx + ruleW / 2, sh.y0 + shh * 0.79);
      g.stroke();

      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#a86b18';
      g.font = `700 ${Math.round(sw * 0.072)}px ${DISPLAY_FONT}`;
      g.fillText('J A N U A R Y', cx, sh.y0 + shh * 0.13);

      // Gold-foil numeral "1"
      const numG = g.createLinearGradient(cx, sh.y0 + shh * 0.28, cx, sh.y0 + shh * 0.72);
      numG.addColorStop(0, '#c88c24');
      numG.addColorStop(0.45, '#e8b94d');
      numG.addColorStop(1, '#8c5712');
      g.fillStyle = numG;
      g.font = `700 ${Math.round(sw * 0.52)}px ${DISPLAY_FONT}`;
      g.fillText('1', cx, sh.y0 + shh * 0.51);

      g.fillStyle = 'rgba(148, 98, 24, 0.78)';
      g.font = `italic 600 ${Math.round(sw * 0.056)}px ${DISPLAY_FONT}`;
      g.fillText('A brand new chapter', cx, sh.y0 + shh * 0.855);

      g.restore();
    }

    /* ---- Draw the peeling DECEMBER 31 sheet with true diagonal page-curl reflection ---- */
    function drawPeelingSheet(g, cg, peelAmt, flyOff, now) {
      const sh = cg.sheet, sw = sh.x1 - sh.x0, shh = sh.y1 - sh.y0, s = cg.s;
      const sheetPoly = [
        { x: sh.x0, y: sh.y0 },
        { x: sh.x1, y: sh.y0 },
        { x: sh.x1, y: sh.y1 },
        { x: sh.x0, y: sh.y1 },
      ];

      // 1. Background desk + top brass bar (always anchored) + Jan 1 page revealed inside the sheet frame
      if (shared.cal.ready) {
        g.drawImage(shared.cal.img, cg.ox, cg.oy, cg.dw, cg.dh);
      } else {
        g.fillStyle = '#2d1c12'; g.fillRect(0, 0, W, H);
      }
      drawJan1Underneath(g, sh, s, now);

      // 2. If the sheet has snapped free and is fluttering away off top-left
      if (flyOff > 0.01) {
        if (flyOff >= 0.99) return;
        const fe = easeOut(flyOff);
        g.save();
        g.globalAlpha = clamp(1 - fe * 1.15, 0, 1);
        g.translate(sh.x0 + sw * 0.35 - fe * W * 0.78, sh.y0 + shh * 0.25 - fe * H * 0.55);
        g.rotate(-fe * 0.52);
        g.scale(1 - fe * 0.18, 1 - fe * 0.24);
        g.beginPath(); g.rect(-sw * 0.35, -shh * 0.25, sw, shh); g.clip();
        if (shared.cal.ready) {
          g.drawImage(shared.cal.img, cg.ox - (sh.x0 + sw * 0.35), cg.oy - (sh.y0 + shh * 0.25), cg.dw, cg.dh);
        }
        g.restore();
        return;
      }

      // 3. Compute diagonal peel tip P pulled up-left from bottom-right corner C = (x1, y1)
      const cx = sh.x1, cy = sh.y1;
      const pull = clamp(peelAmt, 0.015, 0.98);
      const px = cx - sw * (0.04 + pull * 1.12);
      const py = cy - shh * (0.035 + pull * 1.06);
      const dx = cx - px, dy = cy - py;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist, ny = dy / dist; // points from P toward C (peeled side > 0)
      const mx = (px + cx) / 2, my = (py + cy) / 2;

      const flatPoly = clipPolyHalfPlane(sheetPoly, mx, my, nx, ny, false);
      const peeledPoly = clipPolyHalfPlane(sheetPoly, mx, my, nx, ny, true);

      // 4. Flat remaining portion of DECEMBER 31 paper
      if (flatPoly.length >= 3) {
        g.save();
        tracePoly(g, flatPoly);
        g.clip();
        if (shared.cal.ready) {
          g.drawImage(shared.cal.img, cg.ox, cg.oy, cg.dw, cg.dh);
        } else {
          g.fillStyle = '#f3ece0'; g.fillRect(sh.x0, sh.y0, sw, shh);
        }
        g.restore();
      }

      // 5. Curled underside of the paper (reflected across crease line) + realistic cast shadow onto Jan 1
      if (peeledPoly.length >= 3) {
        const backPoly = peeledPoly.map((v) => reflectPt(v, mx, my, nx, ny));

        // Soft cast shadow on Jan 1 right beside the fold crease
        g.save();
        tracePoly(g, peeledPoly);
        g.clip();
        const shGrad = g.createLinearGradient(mx, my, mx + nx * (22 + pull * 42) * s, my + ny * (22 + pull * 42) * s);
        shGrad.addColorStop(0, 'rgba(34, 18, 6, 0.34)');
        shGrad.addColorStop(0.5, 'rgba(34, 18, 6, 0.12)');
        shGrad.addColorStop(1, 'rgba(34, 18, 6, 0)');
        g.fillStyle = shGrad;
        g.fillRect(sh.x0, sh.y0, sw, shh);
        g.restore();

        // Reflected cotton-paper back with curved cylindrical shading & warm specular highlight
        g.save();
        g.shadowColor = 'rgba(20, 10, 4, 0.38)';
        g.shadowBlur = (10 + pull * 16) * s;
        g.shadowOffsetX = -nx * 4 * s;
        g.shadowOffsetY = -ny * 6 * s;
        tracePoly(g, backPoly);
        const depth = Math.min(sw, shh) * (0.09 + pull * 0.24);
        const pg = g.createLinearGradient(mx, my, mx - nx * depth, my - ny * depth);
        pg.addColorStop(0, '#cfc2aa');
        pg.addColorStop(0.16, '#fbf7ee');
        pg.addColorStop(0.45, '#efe6d5');
        pg.addColorStop(1, '#dfd2bc');
        g.fillStyle = pg;
        g.fill();
        g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(130, 106, 76, 0.28)';
        g.lineWidth = 1;
        g.stroke();
        g.restore();
      }
    }

    /* ---- Update & draw loop ---- */
    function update(now, dt) {
      if (!st.torn) {
        const breathe = opts.reduce || st.drag ? 0 : (0.018 * Math.sin(now * 0.0028));
        st.peel = lerp(st.peel, st.peelTarget + breathe, 1 - Math.pow(0.001, dt));
      } else {
        st.hintAlpha = Math.max(0, st.hintAlpha - dt * 2.8);
        const elap = (now - st.tearStart) / 1000;
        if (!opts.reduce) {
          if (elap < 0.42) {
            st.peel = lerp(st.peel, 0.96, 1 - Math.pow(0.0002, dt));
          } else {
            st.flyOff = clamp((elap - 0.42) / 0.55, 0, 1);
          }
        }
        parts.forEach((p) => {
          if (p.state === 'wait') {
            p.delay -= dt;
            if (p.delay <= 0) p.state = 'fly';
          } else if (p.state === 'fly') {
            p.t = Math.min(1, p.t + dt / p.dur);
            const e = easeInOut(p.t);
            const arc = Math.sin(p.t * Math.PI) * 24 * (W / 400);
            p.x = lerp(p.sx, p.tx, e);
            p.y = lerp(p.sy, p.ty, e) - arc;
            if (p.t >= 1) { p.x = p.tx; p.y = p.ty; p.state = 'set'; }
          }
        });
        if (st.formed) {
          st.shimmer = Math.max(0, st.shimmer - dt * 0.9);
          st.reveal = Math.min(1, st.reveal + dt * 0.88);
          if (!opts.reduce && Math.random() < 0.045) {
            spawnConfetti(rnd(W * 0.08, W * 0.92), -10, 1, 28 * (W / 400), false);
          }
        }
      }

      // Confetti & paper fiber physics
      for (let i = confetti.length - 1; i >= 0; i--) {
        const cf = confetti[i];
        cf.life -= dt;
        if (cf.life <= 0 || cf.y > H + 30) { confetti.splice(i, 1); continue; }
        cf.vy += 125 * dt;
        cf.vx *= Math.pow(0.42, dt);
        cf.x += (cf.vx + Math.sin(now * 0.004 + cf.flutPh) * 26) * dt;
        cf.y += cf.vy * dt;
        cf.rot += cf.vr * dt;
      }

      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.life -= dt;
        if (b.life <= 0) { bits.splice(i, 1); continue; }
        b.vx *= Math.pow(0.32, dt);
        b.vy += 22 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
    }

    function draw(now) {
      const g = ctx, cg = calGeom(), s = cg.s;
      const toName = (cfg.to || '').trim(), fromName = (cfg.from || '').trim(), message = (cfg.message || '').trim();
      g.save(); g.scale(DPR, DPR); g.clearRect(0, 0, W, H);

      const dawnMix = !st.torn ? 0 : easeInOut((now - st.dawnStart) / 1150);

      // 1. BEFORE / PEELING SCENE: Studio Dec 31 calendar -> Jan 1 gold sheet underneath
      if (dawnMix < 1) {
        g.save();
        g.globalAlpha = 1 - dawnMix * dawnMix;
        drawPeelingSheet(g, cg, st.peel, st.flyOff, now);

        // Subtle warm corner prompt before tearing
        if (!st.torn && !opts.preview && st.hintAlpha > 0.02) {
          const pulse = opts.reduce ? 0.85 : (0.58 + 0.34 * Math.sin(now * 0.0038));
          g.save();
          g.globalAlpha = st.hintAlpha * pulse;
          g.textAlign = 'center';
          g.fillStyle = '#ffe9b8';
          g.font = `italic 600 ${Math.max(11, Math.round(13.5 * s))}px ${DISPLAY_FONT}`;
          g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowBlur = 10;
          g.fillText('Peel corner to tear off Dec 31', W / 2, H * 0.068);
          g.restore();
        }
        g.restore();
      }

      // 2. AFTER SCENE: Radiant Golden New Year's Dawn (gentle Ken Burns)
      if (dawnMix > 0) {
        g.save();
        g.globalAlpha = dawnMix;
        if (shared.dawn.ready) {
          const kb = opts.reduce ? 1 : clamp((now - st.dawnStart) / 11000, 0, 1);
          const im = shared.dawn.img, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
          const k = Math.max(W / iw, H / ih) * (1 + 0.045 * kb);
          const dw = iw * k, dh = ih * k;
          g.drawImage(im, (W - dw) / 2, (H - dh) * 0.52, dw, dh);
        } else {
          const bg = g.createLinearGradient(0, 0, 0, H);
          bg.addColorStop(0, '#0f0c1d'); bg.addColorStop(0.6, '#4c2f18'); bg.addColorStop(1, '#d89b44');
          g.fillStyle = bg; g.fillRect(0, 0, W, H);
        }
        // Subtle dark veil at very top so golden sparkle headline pops cleanly
        const tg = g.createLinearGradient(0, 0, 0, H * 0.28);
        tg.addColorStop(0, 'rgba(10, 8, 18, 0.55)');
        tg.addColorStop(1, 'rgba(10, 8, 18, 0)');
        g.fillStyle = tg; g.fillRect(0, 0, W, H * 0.28);
        g.restore();
      }

      // 3. Confetti ribbons & fluttering paper fibers
      confetti.forEach((cf) => {
        const a = clamp(cf.life / Math.min(0.8, cf.max), 0, 1);
        g.save();
        g.globalAlpha = a * 0.92;
        g.translate(cf.x, cf.y);
        g.rotate(cf.rot);
        const tilt = Math.cos(now * 0.008 + cf.flutPh);
        g.fillStyle = cf.col;
        g.fillRect(-cf.w / 2, (-cf.h * tilt) / 2, cf.w, Math.max(1.2, Math.abs(cf.h * tilt)));
        g.restore();
      });

      // 4. Golden sparkles & particle-formed headline
      g.save();
      g.globalCompositeOperation = 'lighter';
      bits.forEach((b) => {
        const a = clamp(b.life / b.max, 0, 1); g.globalAlpha = a;
        const z = (5 + b.r * 3.1) * s;
        g.drawImage(sprites[b.c], b.x - z / 2, b.y - z / 2, z, z);
      });
      const boost = 1 + 0.45 * st.shimmer;
      parts.forEach((p) => {
        if (p.state === 'wait') return;
        const bright = p.state === 'set'
          ? 0.80 + 0.20 * Math.sin(p.ph + now * 0.0018 * p.f) + 0.25 * st.shimmer
          : 0.72 + 0.28 * Math.sin(p.ph + now * 0.01);
        g.globalAlpha = clamp(bright, 0.25, 1);
        const z = (p.state === 'set' ? 4.8 + p.r * 3.5 : 7 + p.r * 4) * Math.max(s, 0.95) * boost;
        g.drawImage(sprites[p.c], p.x - z / 2, p.y - z / 2, z, z);
      });
      g.restore();

      // 5. Warm espresso-gold frosted message card & optional tap-to-zoom Polaroids (0-3)
      st.photoRects = [];
      if (st.formed && st.reveal > 0.01) {
        const ease = easeOut(clamp((st.reveal - 0.05) / 0.75, 0, 1));
        const hasPhotos = photoImgs.length > 0;
        const padX = Math.max(12, W * 0.06), cardW = W - padX * 2;
        const maxH = hasPhotos ? Math.min(H * 0.31, 152 * s) : Math.min(H * 0.38, 184 * s);
        const cardY = hasPhotos ? H * 0.33 : H * 0.30, innerW = cardW - 32 * s;
        const fsT = Math.max(11, Math.round(15 * s));
        const msgFs = Math.max(9, Math.round((message.length > 260 ? 10 : message.length > 160 ? 11.2 : 12.5) * s));
        const lineH = msgFs * 1.38;
        const topPad = 30 * s + (toName ? fsT * 1.55 : 0), botPad = (fromName ? 34 : 18) * s;
        g.font = `500 ${msgFs}px ${BODY_FONT}`;
        const maxL = Math.max(2, Math.floor((maxH - topPad - botPad) / lineH));
        const lines = wrapLines(g, message, innerW, maxL);
        const cardH = clamp(topPad + lines.length * lineH + botPad - 6 * s, 96 * s, maxH);

        g.save(); g.globalAlpha = ease; g.translate(W / 2, cardY + cardH / 2 + (1 - ease) * 14 * s);
        g.shadowColor = 'rgba(0,0,0,.52)'; g.shadowBlur = 24; g.shadowOffsetY = 8;
        const cgr = g.createLinearGradient(0, -cardH / 2, 0, cardH / 2);
        cgr.addColorStop(0, 'rgba(26, 16, 12, 0.80)');
        cgr.addColorStop(1, 'rgba(18, 11, 8, 0.86)');
        g.fillStyle = cgr; g.beginPath(); g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16 * s); g.fill();
        g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(255, 214, 122, 0.60)'; g.lineWidth = 1.4;
        g.beginPath(); g.roundRect(-cardW / 2 + 6 * s, -cardH / 2 + 6 * s, cardW - 12 * s, cardH - 12 * s, 11 * s); g.stroke();
        g.textAlign = 'center';
        let ty = -cardH / 2 + 30 * s;
        if (toName) { g.fillStyle = '#ffe9a8'; g.font = `italic 700 ${fsT}px ${DISPLAY_FONT}`; g.fillText('Dear ' + toName + ',', 0, ty); ty += fsT * 1.55; }
        g.fillStyle = '#fbf5ec'; g.font = `500 ${msgFs}px ${BODY_FONT}`;
        lines.forEach((l) => { g.fillText(l, 0, ty); ty += lineH; });
        if (fromName) {
          const frFs = Math.max(10, Math.round(13.8 * s)); g.fillStyle = '#ffd76b';
          const signTxt = (YLT.signOff ? YLT.signOff(cfg.signoff, fromName) : 'With love from ' + fromName) + ' ✨';
          if (YLT.fillSignOff) {
            YLT.fillSignOff(g, signTxt, 0, cardH / 2 - 14 * s, innerW, frFs, (px) => `italic 700 ${px}px ${DISPLAY_FONT}`);
          } else {
            g.font = `italic 700 ${frFs}px ${DISPLAY_FONT}`;
            g.fillText(signTxt, 0, cardH / 2 - 14 * s);
          }
        }
        g.restore();

        if (hasPhotos) {
          const pEase = easeOut((st.reveal - 0.3) / 0.6);
          if (pEase > 0.01) {
            const n = photoImgs.length, pyBot = H * 0.835, bw = (n === 1 ? 100 : n === 2 ? 92 : 80) * s;
            const lay = {
              1: [{ x: W * 0.5, y: pyBot, rot: -0.04 }],
              2: [{ x: W * 0.30, y: pyBot, rot: -0.06 }, { x: W * 0.70, y: pyBot + 2, rot: 0.05 }],
              3: [{ x: W * 0.20, y: pyBot + 4, rot: -0.08 }, { x: W * 0.50, y: pyBot - 4, rot: 0.01 }, { x: W * 0.80, y: pyBot + 4, rot: 0.08 }],
            }[n];
            lay.map((_, i) => i).sort((a, b) => (a === st.zoomPhoto ? 1 : b === st.zoomPhoto ? -1 : 0)).forEach((i) => {
              const sp = lay[i], zoom = st.zoomPhoto === i, rec = photoImgs[i];
              g.save(); g.globalAlpha = pEase;
              const pw = zoom ? Math.min(W * 0.74, 290 * s) : bw;
              const ph = pw * 1.14;
              const px = zoom ? W / 2 : sp.x, py = zoom ? H * 0.54 : sp.y + (1 - pEase) * 18 * s;
              if (zoom) {
                g.fillStyle = 'rgba(14, 8, 4, 0.74)'; g.fillRect(0, 0, W, H);
              }
              g.translate(px, py); g.rotate(zoom ? 0 : sp.rot);
              g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = zoom ? 28 : 14; g.shadowOffsetY = zoom ? 10 : 5;
              g.fillStyle = '#faf6ee'; g.beginPath(); g.roundRect(-pw / 2, -ph / 2, pw, ph, 5 * s); g.fill();
              g.shadowColor = 'transparent';
              const pad = pw * 0.06, iw = pw - pad * 2, ih = ph - pad * 3.1;
              g.save(); g.beginPath(); g.rect(-iw / 2, -ph / 2 + pad, iw, ih); g.clip();
              if (rec.ready) drawCover(g, rec.img, -iw / 2, -ph / 2 + pad, iw, ih);
              else { g.fillStyle = '#382416'; g.fillRect(-iw / 2, -ph / 2 + pad, iw, ih); }
              g.restore();
              g.restore();
              st.photoRects.push({ idx: i, x: px - pw / 2, y: py - ph / 2, w: pw, h: ph });
            });
          }
        }
      }

      g.restore();
    }

    function tick(now) {
      if (!alive) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
      lastT = now;
      update(now, dt);
      draw(now);
      raf = requestAnimationFrame(tick);
    }

    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : null;
    if (ro) ro.observe(root);
    size();
    resetState();
    raf = requestAnimationFrame(tick);

    return {
      open(instant) { triggerTear(!!instant, !!instant); },
      previewReveal(delay) {
        resetState(true);
        autoTimer = setTimeout(() => { if (alive && !st.torn) triggerTear(true, false); }, delay == null ? 950 : delay);
      },
      reset() { resetState(true); },
      update(nextCfg) {
        const prevH = cfg.headline;
        const prevP = JSON.stringify(cfg.photos || []);
        Object.assign(cfg, nextCfg || {});
        if (JSON.stringify(cfg.photos || []) !== prevP) loadPhotos(cfg.photos);
        if (st.torn && cfg.headline !== prevH) layoutHeadline();
      },
      dispose() {
        alive = false; clearTimeout(autoTimer); cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        host.textContent = '';
      },
    };
  }

  YLT.turnThePage = { create };
})();
