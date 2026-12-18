/* Yule Love This: interactive "Sky Lantern" New Year card.
 *
 * A warm glowing silk paper sky lantern hovers gently above a midnight alpine lake. Push or flick
 * the lantern upward (or tap it / press the button) to release it into the starry sky: the flame
 * flares, the lantern drifts upward with glowing embers, dozens of distant lanterns rise from the
 * mountain valley with shimmering water reflections, and golden embers fly together to spell the
 * sender's headline above the message card and optional tap-to-zoom Polaroids (0-3).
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

  /* ---- Web Audio: warm lantern flame whoosh, peaceful pentatonic chimes, soft ember crackles ---- */
  const SFX = (function () {
    let ctx = null, whooshBuf = null;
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
      g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.06);
    }
    function liftWhoosh() {
      const c = ensure(); if (!c) return;
      try {
        if (!whooshBuf) {
          whooshBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.85), c.sampleRate);
          const d = whooshBuf.getChannelData(0);
          let b0 = 0;
          for (let i = 0; i < d.length; i++) {
            b0 = 0.96 * b0 + (Math.random() * 2 - 1) * 0.14;
            d[i] = b0 * Math.sin((i / d.length) * Math.PI);
          }
        }
        const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = whooshBuf; f.type = 'lowpass';
        f.frequency.setValueAtTime(240, t);
        f.frequency.exponentialRampToValueAtTime(620, t + 0.35);
        f.frequency.exponentialRampToValueAtTime(180, t + 0.82);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.24, t + 0.18);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.82);
        s.connect(f); f.connect(g); g.connect(c.destination); s.start(t);
      } catch (e) { /* ignore */ }
    }
    function releaseChord() {
      // Warm luminous major pentatonic arpeggio (D major pentatonic)
      [293.66, 369.99, 440.0, 587.33, 739.99, 880.0].forEach((f, i) => tone(f, i * 0.11, 2.2, 0.030, 'sine'));
    }
    function emberSpark(vol) { tone(840 + Math.random() * 580, 0, 0.28, vol || 0.020, 'sine'); }
    function formed() {
      [440.0, 587.33, 739.99, 880.0, 1174.66].forEach((f, i) => tone(f, i * 0.12, 2.1, 0.028, 'sine'));
    }
    return { ensure, liftWhoosh, releaseChord, emberSpark, formed };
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

  /* Warm lantern-amber & starlight glow sprites */
  const COLS = [[255, 206, 102], [255, 240, 198], [255, 166, 74], [255, 224, 146], [255, 186, 92]];
  const sprites = COLS.map(([r, gg, b]) => {
    const c = document.createElement('canvas'); c.width = 48; c.height = 48;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.20, `rgba(${r},${gg},${b},.95)`);
    gr.addColorStop(0.55, `rgba(${r},${gg},${b},.28)`);
    gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
    return c;
  });

  function assetUrl(metaName, fallback) {
    try { const m = document.querySelector('meta[name="' + metaName + '"]'); return (m && m.content) || fallback; } catch (e) { return fallback; }
  }
  const shared = { sky: { img: null, ready: false }, lantern: { img: null, ready: false } };
  function loadShared(key, meta, fb) {
    if (shared[key].img) return;
    const im = new Image(); im.decoding = 'async';
    im.onload = () => { shared[key].ready = true; };
    im.onerror = () => { shared[key].ready = false; };
    im.src = assetUrl(meta, fb);
    shared[key].img = im;
  }

  function create(host, initCfg, initOpts) {
    loadShared('sky', 'ylt-sl-sky', '/static/img/sl-sky.jpg');
    loadShared('lantern', 'ylt-sl-lantern', '/static/img/sl-lantern.png');

    const cfg = Object.assign({ template: 'sky-lantern', headline: 'Happy New Year!', to: '', from: '', signoff: 'With love from', message: '', emoji: [], photos: [] }, initCfg || {});
    const opts = Object.assign({ preview: false, reduce: false, onOpen: null }, initOpts || {});

    const root = document.createElement('div');
    root.className = 'ylt-sl-root';
    const cv = document.createElement('canvas');
    cv.className = 'ylt-sl-canvas';
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', 'Sky lantern over a midnight mountain lake. Push upward or tap to release the lantern and open the card.');
    root.append(cv);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ylt-cr-btn';
    btn.textContent = '🏮 Release lantern';
    if (!opts.preview) root.append(btn);
    host.append(root);

    const ctx = cv.getContext('2d');
    let W = 400, H = 560, DPR = 1, raf = 0, alive = true, lastT = performance.now(), autoTimer = 0;

    function size() {
      const r = root.getBoundingClientRect();
      W = Math.max(180, r.width || 400);
      H = Math.max(240, r.height || 560);
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      if (st.released) layoutHeadline();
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

    /* Distant floating lanterns rising from the alpine valley */
    const flock = [];
    function seedFlock(initialSpread) {
      flock.length = 0;
      const count = opts.preview ? 18 : 28;
      for (let i = 0; i < count; i++) {
        const depth = Math.random(); // 0 = far tiny, 1 = midground
        const y0 = initialSpread
          ? lerp(H * 0.08, H * 0.68, Math.random())
          : lerp(H * 0.62, H * 0.78, Math.random()) + i * (H * 0.014);
        flock.push({
          x: W * (0.08 + Math.random() * 0.84),
          y: y0,
          vx: (Math.random() - 0.5) * (6 + depth * 10),
          vy: -(12 + depth * 22 + Math.random() * 10),
          scale: lerp(0.032, 0.115, depth * depth),
          swayPh: Math.random() * TAU,
          swaySpd: 0.7 + Math.random() * 1.1,
          glowPh: Math.random() * TAU,
          alpha: 0,
          maxAlpha: lerp(0.55, 0.94, depth),
          delay: initialSpread ? 0 : Math.random() * 2.2,
        });
      }
    }

    const stars = Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random() * 0.54,
      r: 0.6 + Math.random() * 1.2,
      ph: Math.random() * TAU,
      spd: 0.001 + Math.random() * 0.0022,
    }));

    const parts = []; // headline sparkle particles
    const embers = []; // warm drifting embers
    const st = {
      released: false,
      releaseStart: 0,
      formed: false,
      formedAt: 0,
      shimmer: 0,
      reveal: 0,
      drag: false,
      dragId: null,
      dragY0: 0,
      dragX0: 0,
      dragPrevY: 0,
      dragPrevT: 0,
      dragVy: 0,
      pullY: 0,      // negative = pushed upward
      pullX: 0,
      heroX: 0,
      heroY: 0,
      heroScale: 1,
      heroRot: 0,
      heroAlpha: 1,
      flare: 0,
      hintAlpha: 1,
      photoRects: [],
      zoomPhoto: -1,
      openedCb: false,
    };

    const rnd = (a, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
    const spawnEmber = (x, y, vx, vy, r, life) => {
      if (embers.length > 260) return;
      embers.push({
        x, y, vx, vy,
        r: r || rnd(0.8, 2.1),
        life: life || rnd(0.7, 1.8),
        max: life || 1.4,
        c: (Math.random() * sprites.length) | 0,
      });
    };

    function burstEmbers(x, y, count, speed, lifeScale) {
      for (let i = 0; i < count; i++) {
        const a = rnd(TAU), v = speed * (0.25 + Math.random() * 0.95);
        spawnEmber(x, y, Math.cos(a) * v, Math.sin(a) * v - speed * 0.18, rnd(0.9, 2.2), rnd(0.65, 1.6) * (lifeScale || 1));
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

    function triggerRelease(silent, instant) {
      if (st.released) return;
      st.released = true;
      st.releaseStart = performance.now();
      st.drag = false;
      st.flare = 1;
      btn.hidden = true;

      const s = W / 400;
      const startX = W * 0.5 + st.pullX;
      const startY = H * 0.58 + st.pullY;
      st.heroX = startX;
      st.heroY = startY;
      st.heroScale = 1;
      st.heroAlpha = 1;

      if (!silent && !instant) {
        SFX.ensure();
        SFX.liftWhoosh();
        setTimeout(() => SFX.releaseChord(), 180);
      }

      if (opts.reduce || instant) {
        st.formed = true; st.formedAt = performance.now(); st.reveal = 1; st.heroAlpha = 0;
        seedFlock(true);
        layoutHeadline();
        if (!st.openedCb && opts.onOpen) { st.openedCb = true; opts.onOpen(); }
        return;
      }

      seedFlock(false);
      burstEmbers(startX, startY + H * 0.10, 36, 115 * s, 1.25);

      const { pts, topY } = layoutHeadline();
      parts.length = 0;
      pts.forEach((pt, idx) => {
        const originX = lerp(startX, W * (0.20 + 0.60 * ((idx * 17) % 29) / 29), 0.35);
        const originY = lerp(startY - H * 0.08, H * 0.42, (idx % 13) / 13);
        parts.push({
          x: originX, y: originY, sx: originX, sy: originY,
          tx: W / 2 + pt.tx, ty: topY + pt.ty,
          t: 0, dur: rnd(1.05, 1.65),
          delay: 0.72 + rnd(0, 0.52),
          state: 'wait',
          c: (Math.random() * sprites.length) | 0,
          r: rnd(0.85, 1.5), ph: rnd(TAU), f: rnd(1.5, 3.2),
        });
      });

      setTimeout(() => { if (alive && st.released && !silent) SFX.emberSpark(0.025); }, 820);
      setTimeout(() => {
        if (!alive || !st.released) return;
        st.formed = true; st.formedAt = performance.now(); st.shimmer = 1;
        if (!silent) SFX.formed();
        if (!st.openedCb && opts.onOpen) { st.openedCb = true; opts.onOpen(); }
      }, 2150);
    }

    function resetState(skipAuto) {
      clearTimeout(autoTimer);
      st.released = false; st.formed = false; st.formedAt = 0; st.shimmer = 0; st.reveal = 0;
      st.drag = false; st.dragId = null; st.pullY = 0; st.pullX = 0; st.dragVy = 0;
      st.heroX = W * 0.5; st.heroY = H * 0.58; st.heroScale = 1; st.heroRot = 0; st.heroAlpha = 1;
      st.flare = 0; st.hintAlpha = 1; st.zoomPhoto = -1; st.photoRects = []; st.openedCb = false;
      parts.length = 0; embers.length = 0; flock.length = 0;
      btn.hidden = false;
      if (opts.preview && !skipAuto) autoTimer = setTimeout(() => { if (alive && !st.released) triggerRelease(true, false); }, 1100);
    }

    /* ---- Pointer & button interaction: drag/flick upward or tap ---- */
    function ptFrom(e) {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    cv.addEventListener('pointerdown', (e) => {
      if (opts.preview) return;
      SFX.ensure();
      const p = ptFrom(e);
      if (st.released) {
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
        burstEmbers(p.x, p.y, 18, 95 * (W / 400), 1.0);
        SFX.emberSpark(0.022);
        return;
      }
      st.drag = true; st.dragId = e.pointerId;
      st.dragX0 = p.x; st.dragY0 = p.y;
      st.dragPrevY = p.y; st.dragPrevT = performance.now(); st.dragVy = 0;
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    });

    cv.addEventListener('pointermove', (e) => {
      if (!st.drag || e.pointerId !== st.dragId || st.released) return;
      const p = ptFrom(e);
      const now = performance.now();
      const dt = Math.max(8, now - st.dragPrevT);
      st.dragVy = (p.y - st.dragPrevY) / (dt / 1000);
      st.dragPrevY = p.y; st.dragPrevT = now;

      const dy = p.y - st.dragY0;
      const dx = p.x - st.dragX0;
      st.pullY = clamp(dy, -H * 0.24, H * 0.05);
      st.pullX = clamp(dx * 0.45, -W * 0.14, W * 0.14);
      st.flare = clamp(-st.pullY / (H * 0.14), 0, 1);

      if (st.pullY < -H * 0.04 && Math.random() < 0.42) {
        spawnEmber(
          W * 0.5 + st.pullX + rnd(-16, 16),
          H * 0.58 + st.pullY + H * 0.11,
          rnd(-18, 18), rnd(12, 42), rnd(0.8, 1.7), rnd(0.6, 1.2)
        );
      }
      if (st.pullY <= -H * 0.13) {
        st.drag = false;
        triggerRelease(false);
      }
    });

    function endDrag(e) {
      if (!st.drag || (e && e.pointerId !== st.dragId)) return;
      const p = e ? ptFrom(e) : { x: st.dragX0, y: st.dragY0 };
      const dist = Math.hypot(p.x - st.dragX0, p.y - st.dragY0);
      const fastUp = st.dragVy < -240 && st.pullY < -14;
      st.drag = false; st.dragId = null;
      if (st.released) return;
      if (fastUp || st.pullY <= -H * 0.09 || dist < 16) {
        triggerRelease(false);
      }
    }
    cv.addEventListener('pointerup', endDrag);
    cv.addEventListener('pointercancel', () => { st.drag = false; st.dragId = null; });
    btn.addEventListener('click', () => triggerRelease(false));

    /* ---- Drawing helpers ---- */
    function drawLanternSprite(g, cx, cy, lw, alpha, rot, glowBoost, now) {
      const im = shared.lantern.img;
      const aspect = (shared.lantern.ready && im.naturalWidth) ? (im.naturalHeight / im.naturalWidth) : 1.24;
      const lh = lw * aspect;
      const flicker = opts.reduce ? 1 : (0.93 + 0.07 * Math.sin(now * 0.014 + cx * 0.03) + 0.04 * Math.sin(now * 0.031));

      g.save();
      g.translate(cx, cy);
      if (rot) g.rotate(rot);

      // Soft warm atmospheric halo behind lantern
      g.save();
      g.globalCompositeOperation = 'screen';
      const hr = lw * (1.25 + glowBoost * 0.35);
      const hg = g.createRadialGradient(0, lh * 0.14, lw * 0.08, 0, lh * 0.08, hr);
      hg.addColorStop(0, `rgba(255, 198, 102, ${alpha * (0.42 + glowBoost * 0.25) * flicker})`);
      hg.addColorStop(0.45, `rgba(255, 146, 48, ${alpha * (0.16 + glowBoost * 0.12) * flicker})`);
      hg.addColorStop(1, 'rgba(255, 110, 20, 0)');
      g.fillStyle = hg;
      g.beginPath(); g.arc(0, lh * 0.08, hr, 0, TAU); g.fill();
      g.restore();

      // Photorealistic silk lantern cutout
      g.globalAlpha = alpha;
      if (shared.lantern.ready) {
        g.drawImage(im, -lw / 2, -lh / 2, lw, lh);
      } else {
        const lg = g.createRadialGradient(0, lh * 0.22, lw * 0.06, 0, 0, lh * 0.65);
        lg.addColorStop(0, '#fff7d0'); lg.addColorStop(0.38, '#ffb64d'); lg.addColorStop(1, '#c86a28');
        g.fillStyle = lg;
        g.beginPath(); g.ellipse(0, 0, lw * 0.45, lh * 0.48, 0, 0, TAU); g.fill();
      }

      // Live warm inner-flame flare pulse near the bottom opening
      if (glowBoost > 0.02 || !opts.reduce) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        const fr = lw * (0.34 + glowBoost * 0.18);
        const fg = g.createRadialGradient(0, lh * 0.28, 0, 0, lh * 0.28, fr);
        fg.addColorStop(0, `rgba(255, 245, 200, ${alpha * (0.28 + glowBoost * 0.35) * flicker})`);
        fg.addColorStop(0.55, `rgba(255, 170, 56, ${alpha * (0.12 + glowBoost * 0.18) * flicker})`);
        fg.addColorStop(1, 'rgba(255, 120, 20, 0)');
        g.fillStyle = fg;
        g.beginPath(); g.arc(0, lh * 0.28, fr, 0, TAU); g.fill();
        g.restore();
      }
      g.restore();
    }

    function drawWaterReflection(g, x, strength, width, now) {
      const waterTop = H * 0.715;
      const waterH = H - waterTop;
      g.save();
      g.globalCompositeOperation = 'screen';
      const rows = 9;
      for (let i = 0; i < rows; i++) {
        const f = i / rows;
        const ry = waterTop + f * waterH * 0.92;
        const wave = Math.sin(now * 0.0024 + i * 1.4 + x * 0.02) * (3 + f * 6);
        const rw = width * (0.45 + f * 0.95);
        const a = strength * (1 - f * 0.78) * 0.22;
        if (a <= 0.005) continue;
        g.fillStyle = `rgba(255, 188, 92, ${a})`;
        g.beginPath();
        g.ellipse(x + wave, ry, rw, 1.8 + f * 2.2, 0, 0, TAU);
        g.fill();
      }
      g.restore();
    }

    /* ---- Update & draw loop ---- */
    function update(now, dt) {
      const s = W / 400;
      if (!st.released) {
        if (!st.drag) {
          st.pullY *= Math.pow(0.08, dt);
          st.pullX *= Math.pow(0.08, dt);
          st.flare *= Math.pow(0.15, dt);
        }
        const bobY = opts.reduce ? 0 : Math.sin(now * 0.0021) * 5.5 * s;
        const bobX = opts.reduce ? 0 : Math.sin(now * 0.0013) * 3.5 * s;
        st.heroX = W * 0.5 + st.pullX + bobX;
        st.heroY = H * 0.58 + st.pullY + bobY;
        st.heroRot = clamp(st.pullX / (W * 0.55), -0.14, 0.14) + (opts.reduce ? 0 : Math.sin(now * 0.0017) * 0.025);
        st.heroScale = 1;
        st.heroAlpha = 1;
        if (!opts.reduce && Math.random() < 0.07) {
          spawnEmber(st.heroX + rnd(-10, 10) * s, st.heroY + H * 0.10, rnd(-6, 6), rnd(-14, 18), rnd(0.7, 1.3), rnd(0.8, 1.4));
        }
      } else {
        st.hintAlpha = Math.max(0, st.hintAlpha - dt * 2.5);
        const elap = (now - st.releaseStart) / 1000;
        if (!opts.reduce && st.heroAlpha > 0.01) {
          const prog = clamp(elap / 4.2, 0, 1);
          const climb = easeOut(prog);
          st.heroY -= (95 + prog * 45) * dt * (H / 560);
          st.heroX += Math.sin(elap * 1.9) * 18 * dt * s;
          st.heroScale = lerp(1, 0.22, climb);
          st.heroRot = Math.sin(elap * 2.1) * 0.07;
          st.flare = clamp(1 - elap * 0.5, 0.15, 1);
          st.heroAlpha = prog < 0.68 ? 1 : clamp(1 - (prog - 0.68) / 0.32, 0, 1);
          if (elap < 2.2 && Math.random() < 0.45) {
            spawnEmber(
              st.heroX + rnd(-12, 12) * st.heroScale * s,
              st.heroY + 34 * st.heroScale * s,
              rnd(-16, 16), rnd(10, 42), rnd(0.7, 1.6), rnd(0.7, 1.3)
            );
          }
        }

        // Update drifting distant flock of lanterns
        flock.forEach((fl) => {
          if (fl.delay > 0) { fl.delay -= dt; return; }
          fl.alpha = Math.min(fl.maxAlpha, fl.alpha + dt * 0.55);
          if (!opts.reduce) {
            fl.y += fl.vy * dt * (H / 560);
            fl.x += (fl.vx + Math.sin(now * 0.001 * fl.swaySpd + fl.swayPh) * 7) * dt;
            if (fl.y < -H * 0.08) {
              fl.y = H * 0.72 + rnd(0, 36);
              fl.x = W * rnd(0.08, 0.92);
              fl.alpha = 0;
            }
          }
        });

        // Update headline sparkle particles
        parts.forEach((p) => {
          if (p.state === 'wait') {
            p.delay -= dt;
            if (p.delay <= 0) p.state = 'fly';
          } else if (p.state === 'fly') {
            p.t = Math.min(1, p.t + dt / p.dur);
            const e = easeInOut(p.t);
            const arc = Math.sin(p.t * Math.PI) * 24 * s;
            p.x = lerp(p.sx, p.tx, e);
            p.y = lerp(p.sy, p.ty, e) - arc;
            if (p.t >= 1) { p.x = p.tx; p.y = p.ty; p.state = 'set'; }
          }
        });

        if (st.formed) {
          st.shimmer = Math.max(0, st.shimmer - dt * 0.9);
          st.reveal = Math.min(1, st.reveal + dt * 0.85);
        }
      }

      // Embers physics
      for (let i = embers.length - 1; i >= 0; i--) {
        const b = embers[i];
        b.life -= dt;
        if (b.life <= 0) { embers.splice(i, 1); continue; }
        b.vx *= Math.pow(0.42, dt);
        b.vy -= 14 * dt; // warm buoyant drift
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
    }

    function draw(now) {
      const g = ctx, s = W / 400;
      const toName = (cfg.to || '').trim(), fromName = (cfg.from || '').trim(), message = (cfg.message || '').trim();
      g.save(); g.scale(DPR, DPR); g.clearRect(0, 0, W, H);

      // 1. Midnight alpine lake backdrop (gentle Ken Burns once released)
      if (shared.sky.ready) {
        const kb = (!st.released || opts.reduce) ? 0 : clamp((now - st.releaseStart) / 14000, 0, 1);
        const im = shared.sky.img, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
        const k = Math.max(W / iw, H / ih) * (1 + 0.045 * kb);
        const dw = iw * k, dh = ih * k;
        g.drawImage(im, (W - dw) / 2, (H - dh) * (0.5 - 0.06 * kb), dw, dh);
      } else {
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#070c1f'); bg.addColorStop(0.65, '#121d3b'); bg.addColorStop(1, '#080e1d');
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
      }

      // Delicate live twinkling stars in upper sky
      g.save();
      stars.forEach((stItem) => {
        const tw = opts.reduce ? 0.55 : (0.25 + 0.65 * (0.5 + 0.5 * Math.sin(stItem.ph + now * stItem.spd)));
        g.fillStyle = `rgba(255, 245, 224, ${tw * 0.65})`;
        g.beginPath(); g.arc(stItem.x * W, stItem.y * H, stItem.r * s, 0, TAU); g.fill();
      });
      g.restore();

      // 2. Distant rising lanterns + shimmering reflections on the lake
      if (st.released) {
        flock.forEach((fl) => {
          if (fl.alpha <= 0.01) return;
          const lw = W * fl.scale;
          drawLanternSprite(g, fl.x, fl.y, lw, fl.alpha, Math.sin(now * 0.0012 + fl.swayPh) * 0.05, 0.25, now);
          if (fl.y > H * 0.28 && fl.y < H * 0.72) {
            drawWaterReflection(g, fl.x, fl.alpha * 0.55, lw * 0.65, now);
          }
        });
      }

      // 3. Hero foreground lantern + warm reflection on lake
      if (st.heroAlpha > 0.01) {
        const lw = W * 0.41 * st.heroScale;
        drawWaterReflection(g, st.heroX, st.heroAlpha * (0.85 + st.flare * 0.35), lw * 0.45, now);
        drawLanternSprite(g, st.heroX, st.heroY, lw, st.heroAlpha, st.heroRot, st.flare, now);
      }

      // Subtle interactive upward-swipe prompt before release
      if (!st.released && !opts.preview && st.hintAlpha > 0.02) {
        const pulse = opts.reduce ? 0.85 : (0.58 + 0.34 * Math.sin(now * 0.0038));
        const arrowLift = opts.reduce ? 0 : Math.sin(now * 0.004) * 5 * s;
        g.save();
        g.globalAlpha = st.hintAlpha * pulse;
        g.textAlign = 'center';
        // Soft rising chevron above lantern
        const ay = st.heroY - H * 0.23 - arrowLift;
        g.strokeStyle = 'rgba(255, 226, 152, 0.9)';
        g.lineWidth = 2.2 * s; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(st.heroX - 10 * s, ay + 6 * s);
        g.lineTo(st.heroX, ay - 3 * s);
        g.lineTo(st.heroX + 10 * s, ay + 6 * s);
        g.stroke();

        g.fillStyle = '#ffe9b8';
        g.font = `italic 600 ${Math.max(11, Math.round(14 * s))}px ${DISPLAY_FONT}`;
        g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = 10;
        g.fillText('Push lantern up to release', W / 2, H * 0.14);
        g.restore();
      }

      // 4. Warm golden embers & headline formed in glowing sparks
      g.save();
      g.globalCompositeOperation = 'lighter';
      embers.forEach((b) => {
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

      // 5. Frosted midnight message card & optional Polaroids (0-3)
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
        g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 24; g.shadowOffsetY = 8;
        const cgr = g.createLinearGradient(0, -cardH / 2, 0, cardH / 2);
        cgr.addColorStop(0, 'rgba(10, 15, 34, 0.78)');
        cgr.addColorStop(1, 'rgba(8, 12, 26, 0.86)');
        g.fillStyle = cgr; g.beginPath(); g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16 * s); g.fill();
        g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(255, 210, 118, 0.56)'; g.lineWidth = 1.4;
        g.beginPath(); g.roundRect(-cardW / 2 + 6 * s, -cardH / 2 + 6 * s, cardW - 12 * s, cardH - 12 * s, 11 * s); g.stroke();
        g.textAlign = 'center';
        let ty = -cardH / 2 + 30 * s;
        if (toName) { g.fillStyle = '#ffe9a8'; g.font = `italic 700 ${fsT}px ${DISPLAY_FONT}`; g.fillText('Dear ' + toName + ',', 0, ty); ty += fsT * 1.55; }
        g.fillStyle = '#f5f6fc'; g.font = `500 ${msgFs}px ${BODY_FONT}`;
        lines.forEach((l) => { g.fillText(l, 0, ty); ty += lineH; });
        if (fromName) {
          const frFs = Math.max(10, Math.round(13.8 * s)); g.fillStyle = '#ffd670';
          const signTxt = (YLT.signOff ? YLT.signOff(cfg.signoff, fromName) : 'With love from ' + fromName) + ' 🏮';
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
            const n = photoImgs.length, pyBot = H * 0.835, bw = (n === 1 ? 100 : n === 2 ? 92 : 80) * s, bh = bw * 1.15;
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
                g.fillStyle = 'rgba(4, 8, 22, 0.72)'; g.fillRect(0, 0, W, H);
              }
              g.translate(px, py); g.rotate(zoom ? 0 : sp.rot);
              g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = zoom ? 28 : 14; g.shadowOffsetY = zoom ? 10 : 5;
              g.fillStyle = '#faf6ee'; g.beginPath(); g.roundRect(-pw / 2, -ph / 2, pw, ph, 5 * s); g.fill();
              g.shadowColor = 'transparent';
              const pad = pw * 0.06, iw = pw - pad * 2, ih = ph - pad * 3.1;
              g.save(); g.beginPath(); g.rect(-iw / 2, -ph / 2 + pad, iw, ih); g.clip();
              if (rec.ready) drawCover(g, rec.img, -iw / 2, -ph / 2 + pad, iw, ih);
              else { g.fillStyle = '#1b2644'; g.fillRect(-iw / 2, -ph / 2 + pad, iw, ih); }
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
      open(instant) { triggerRelease(!!instant, !!instant); },
      previewReveal(delay) {
        resetState(true);
        autoTimer = setTimeout(() => { if (alive && !st.released) triggerRelease(true, false); }, delay == null ? 950 : delay);
      },
      reset() { resetState(true); },
      update(nextCfg) {
        const prevH = cfg.headline;
        const prevP = JSON.stringify(cfg.photos || []);
        Object.assign(cfg, nextCfg || {});
        if (JSON.stringify(cfg.photos || []) !== prevP) loadPhotos(cfg.photos);
        if (st.released && cfg.headline !== prevH) layoutHeadline();
      },
      dispose() {
        alive = false; clearTimeout(autoTimer); cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        host.textContent = '';
      },
    };
  }

  YLT.skyLantern = { create };
})();
