/* Yule Love This: interactive "Birthday" card (blow out the candles).
 *
 * A studio chocolate birthday cake stands in a dark room with 5 live flickering flames perched on
 * its gold-striped candles. Swipe across the flames (or tap them / press the button) to blow each
 * candle out with a soft breath whoosh and curling smoke wisp. Once all 5 are out, warm golden
 * party bokeh and confetti fade up while golden sparkles fly together to spell the sender's headline
 * above the message card and optional tap-to-zoom Polaroids (0-3).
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

  /* ---- Web Audio: soft breath puff, joyful birthday chime fanfare, sparkle pops ---- */
  const SFX = (function () {
    let ctx = null, puffBuf = null;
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
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
    }
    function puff() {
      const c = ensure(); if (!c) return;
      try {
        if (!puffBuf) {
          puffBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.28), c.sampleRate);
          const d = puffBuf.getChannelData(0);
          let b0 = 0;
          for (let i = 0; i < d.length; i++) {
            b0 = 0.92 * b0 + (Math.random() * 2 - 1) * 0.22;
            d[i] = b0 * Math.sin((i / d.length) * Math.PI);
          }
        }
        const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = puffBuf; f.type = 'bandpass'; f.frequency.value = 680 + Math.random() * 260; f.Q.value = 0.8;
        g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.24, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
        s.connect(f); f.connect(g); g.connect(c.destination); s.start(t);
      } catch (e) { /* ignore */ }
    }
    function wishGranted() {
      // Warm joyful celebratory fanfare arpeggio (C major 9)
      [392.0, 523.25, 659.25, 783.99, 987.77, 1046.5].forEach((f, i) => tone(f, i * 0.085, 1.5, 0.036, 'sine'));
    }
    function sparklePop(vol) { tone(980 + Math.random() * 680, 0, 0.24, vol || 0.025, 'sine'); }
    function formed() {
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => tone(f, i * 0.1, 1.7, 0.032, 'sine'));
    }
    return { ensure, puff, wishGranted, sparklePop, formed };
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

  const COLS = [[255, 214, 110], [255, 246, 212], [255, 162, 198], [255, 196, 98], [164, 218, 255]];
  const sprites = COLS.map(([r, gg, b]) => {
    const c = document.createElement('canvas'); c.width = 48; c.height = 48;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.18, `rgba(${r},${gg},${b},.95)`);
    gr.addColorStop(0.52, `rgba(${r},${gg},${b},.28)`);
    gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
    return c;
  });

  function assetUrl(metaName, fallback) {
    try { const m = document.querySelector('meta[name="' + metaName + '"]'); return (m && m.content) || fallback; } catch (e) { return fallback; }
  }
  const shared = { cake: { img: null, ready: false }, party: { img: null, ready: false } };
  function loadShared(key, meta, fb) {
    if (typeof Image === 'undefined') return;
    const im = new Image();
    im.onload = () => { shared[key].ready = true; };
    im.src = assetUrl(meta, fb);
    shared[key].img = im;
  }
  loadShared('cake', 'ylt-bd-cake', '/static/img/bd-cake.jpg');
  loadShared('party', 'ylt-bd-party', '/static/img/bd-party.jpg');

  // Calibrated 5 candle wick coordinates inside bd-cake.jpg (864x1152)
  const PH = { w: 864, h: 1152, wicks: [[298, 401], [363, 399], [432, 397], [501, 398], [565, 398]] };

  function drawFlame(g, x, y, scale, sway, now, reduce) {
    if (scale <= 0.01) return;
    const f1 = reduce ? 0 : (Math.sin(now * 0.014 + x) * 0.07 + Math.sin(now * 0.031 + y) * 0.04);
    const h = 34 * scale * (1 + f1);
    const w = 10.5 * scale * (1 - f1 * 0.35);
    const tipX = sway * 11 * scale + (reduce ? 0 : Math.sin(now * 0.01 + x) * 1.8 * scale);

    g.save();
    g.translate(x, y);
    g.save();
    g.globalCompositeOperation = 'lighter';
    const halo = g.createRadialGradient(tipX * 0.3, -h * 0.42, 2, 0, -h * 0.35, h * 2.6);
    halo.addColorStop(0, 'rgba(255, 218, 128, 0.56)');
    halo.addColorStop(0.38, 'rgba(255, 148, 48, 0.24)');
    halo.addColorStop(1, 'rgba(255, 110, 20, 0)');
    g.fillStyle = halo;
    g.beginPath(); g.arc(0, -h * 0.35, h * 2.6, 0, TAU); g.fill();
    g.restore();

    const outer = g.createLinearGradient(0, 0, tipX, -h);
    outer.addColorStop(0, 'rgba(72, 122, 255, 0.78)');
    outer.addColorStop(0.2, 'rgba(255, 145, 36, 0.96)');
    outer.addColorStop(0.62, 'rgba(255, 222, 108, 0.98)');
    outer.addColorStop(1, 'rgba(255, 250, 218, 0.92)');
    g.fillStyle = outer;
    g.beginPath();
    g.moveTo(0, 2);
    g.bezierCurveTo(-w, -h * 0.22, -w * 0.72, -h * 0.68, tipX, -h);
    g.bezierCurveTo(w * 0.72, -h * 0.68, w, -h * 0.22, 0, 2);
    g.closePath(); g.fill();

    const inner = g.createLinearGradient(0, -2, tipX * 0.4, -h * 0.68);
    inner.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    inner.addColorStop(0.7, 'rgba(255, 248, 200, 0.9)');
    inner.addColorStop(1, 'rgba(255, 215, 110, 0)');
    g.fillStyle = inner;
    g.beginPath();
    g.moveTo(0, -1);
    g.bezierCurveTo(-w * 0.44, -h * 0.18, -w * 0.34, -h * 0.48, tipX * 0.45, -h * 0.68);
    g.bezierCurveTo(w * 0.34, -h * 0.48, w * 0.44, -h * 0.18, 0, -1);
    g.closePath(); g.fill();
    g.restore();
  }

  /* =========================================================================
   * CREATE AN INTERACTIVE "BIRTHDAY" INSTANCE
   * ========================================================================= */
  function create(container, initialCfg, opts) {
    opts = Object.assign({ preview: false, reduce: false, onOpen: null }, opts || {});
    let cfg = Object.assign({ headline: 'Happy Birthday!', to: '', from: '', message: '', photos: [], emoji: [] }, initialCfg);

    container.textContent = '';
    const root = document.createElement('div');
    root.className = 'ylt-bd-root';
    const canvas = document.createElement('canvas');
    canvas.className = 'ylt-bd-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    root.append(canvas);
    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'ylt-cr-btn';
    openBtn.textContent = '🎂 Or tap to blow out the candles';
    if (opts.preview) openBtn.hidden = true;
    root.append(openBtn);
    container.append(root);

    const ctx = canvas.getContext('2d');
    let W = 380, H = 448, DPR = 2, raf = 0, alive = true, pointerDown = false, lastX = 0, lastY = 0;
    let lastFrame = performance.now(), previewTimer = 0, openedNotified = false;
    let photoImgs = [], st = null, targets = [], parts = [], bits = [], smoke = [], bursts = [];

    const rnd = (() => { let a = 987654321; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; })();

    function syncPhotos(urls) {
      const list = (urls || []).slice(0, 3);
      const prev = new Map(photoImgs.map((p) => [p.src, p]));
      photoImgs = list.map((src) => {
        if (prev.has(src)) return prev.get(src);
        const rec = { src, img: new Image(), ready: false };
        rec.img.onload = () => { rec.ready = true; };
        rec.img.src = src;
        return rec;
      });
    }

    function cakeGeom() {
      const s = W / 380;
      const k = Math.max(W / PH.w, H / PH.h);
      const x = (W - PH.w * k) / 2;
      const y = (H - PH.h * k) * 0.52;
      const wicks = PH.wicks.map(([wx, wy]) => ({ x: x + wx * k, y: y + wy * k }));
      return { s, k, x, y, wicks };
    }

    function buildTargets() {
      const s = W / 380;
      const text = (cfg.headline || 'Happy Birthday!').trim() || 'Happy Birthday!';
      const off = document.createElement('canvas');
      off.width = Math.max(10, Math.round(W));
      off.height = Math.max(10, Math.round(H * 0.22));
      const g = off.getContext('2d');
      let fs = Math.round(52 * s), lines = [];
      for (; fs >= 19 * s; fs -= 2) {
        g.font = `italic 700 ${fs}px ${DISPLAY_FONT}`;
        lines = wrapLines(g, text, W * 0.88, 2);
        if (lines.every((l) => g.measureText(l).width <= W * 0.88) && lines.length * fs * 1.06 <= off.height * 0.94) break;
      }
      const words = text.split(/\s+/);
      if (lines.length === 1 && words.length > 1 && fs < 44 * s) {
        let best = null;
        for (let cut = 1; cut < words.length; cut++) {
          const l2 = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
          for (let f2 = Math.round(52 * s); f2 >= 19 * s; f2 -= 2) {
            g.font = `italic 700 ${f2}px ${DISPLAY_FONT}`;
            if (l2.every((l) => g.measureText(l).width <= W * 0.88) && 2 * f2 * 1.06 <= off.height * 0.94) {
              if (!best || f2 > best.f) best = { f: f2, l: l2 };
              break;
            }
          }
        }
        if (best && best.f > fs * 1.12) { fs = best.f; lines = best.l; }
      }
      g.font = `italic 700 ${fs}px ${DISPLAY_FONT}`;
      g.textAlign = 'center'; g.fillStyle = '#fff';
      const lh = fs * 1.06, top = (off.height - lh * lines.length) / 2 + fs * 0.82;
      lines.forEach((l, i) => g.fillText(l, off.width / 2, top + i * lh));

      let data;
      try { data = g.getImageData(0, 0, off.width, off.height).data; } catch (e) { data = null; }
      const oy = H * 0.045, pts = [];
      if (data) {
        for (const step of [2, 2.3, 2.7, 3.2, 3.7, 4.3, 5, 5.8, 6.8]) {
          pts.length = 0;
          const st2 = Math.max(2, Math.round(step * s));
          for (let y = 0; y < off.height; y += st2) for (let x = 0; x < off.width; x += st2) {
            if (data[((y * off.width) + x) * 4 + 3] > 140) {
              pts.push({ x: x + (rnd() - 0.5) * st2 * 0.45, y: oy + y + (rnd() - 0.5) * st2 * 0.45 });
            }
          }
          if (pts.length <= 290) break;
        }
      }
      if (!pts.length) pts.push({ x: W / 2, y: H * 0.15 });
      return pts;
    }

    const NB = 5;
    function makeBursts() {
      const xs = [0.22, 0.78, 0.50, 0.16, 0.84];
      return xs.map((x, k) => ({ k, ax: lerp(x, 0.5, 0.2) * W, ay: H * (0.14 + rnd() * 0.14), at: 0, done: false }));
    }
    function scheduleBursts(t0) {
      bursts.forEach((b, i) => { b.at = t0 + 360 + i * 240; b.done = false; });
    }

    function rebuild(keepProgress) {
      targets = buildTargets();
      parts = targets.map((t, i) => ({
        i, t, rk: i % NB, ph: rnd() * TAU, f: 1.4 + rnd() * 2.1, r: 0.9 + rnd() * 0.85,
        c: rnd() < 0.72 ? (rnd() < 0.55 ? 0 : 1) : 2 + ((rnd() * 3) | 0),
        x: 0, y: 0, vx: 0, vy: 0, state: 'wait', until: 0,
      }));
      bursts = makeBursts();
      if (keepProgress && st && st.allOut) {
        if (st.formed) parts.forEach((p) => { p.x = p.t.x; p.y = p.t.y; p.state = 'set'; });
        else { parts.forEach((p) => { p.state = 'wait'; }); scheduleBursts(st.now); }
      }
    }

    function burstBits(x, y, n, speed, life) {
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, sp = speed * (0.3 + rnd() * 0.9);
        if (bits.length > 650) bits.shift();
        bits.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 16,
          life: life * (0.6 + rnd() * 0.6), max: life,
          c: (rnd() * COLS.length) | 0, r: 0.8 + rnd() * 0.85,
        });
      }
    }

    function resetState(finished) {
      clearTimeout(previewTimer);
      openedNotified = false; bits = []; smoke = [];
      st = {
        candles: PH.wicks.map(() => ({ lit: !finished, scale: finished ? 0 : 1, sway: 0 })),
        autoBlow: false, autoNextAt: 0,
        allOut: !!finished, outAt: 0, partyStart: finished ? -1e9 : 1e12,
        formed: !!finished, formedAt: 0, reveal: finished ? 1 : 0,
        flash: 0, shimmer: 0, nextAmbient: 0, interacted: !!finished, now: 0,
        ripples: [], zoomPhoto: -1, photoRects: [],
      };
      rebuild(false);
      if (finished) parts.forEach((p) => { p.x = p.t.x; p.y = p.t.y; p.state = 'set'; });
      openBtn.hidden = !!(opts.preview || finished);
    }

    function snuffCandle(idx, dir) {
      const c = st.candles[idx];
      if (!c || !c.lit) return false;
      c.lit = false; c.sway = dir || 1;
      st.interacted = true;
      const cg = cakeGeom(), wk = cg.wicks[idx];
      for (let i = 0; i < 7; i++) {
        smoke.push({
          x: wk.x + (rnd() - 0.5) * 6 * cg.s,
          y: wk.y - 6 * cg.s - i * 3 * cg.s,
          vx: (dir || 0.3) * (10 + rnd() * 14) * cg.s,
          vy: (-22 - rnd() * 16) * cg.s,
          r: (3.5 + rnd() * 4.5) * cg.s,
          alpha: 0.44,
        });
      }
      if (!opts.preview) {
        SFX.ensure(); SFX.puff();
        if (navigator.vibrate) try { navigator.vibrate(14); } catch (e) { /* ignore */ }
      }
      if (st.candles.every((x) => !x.lit)) triggerCelebrate(st.now, false);
      return true;
    }

    function triggerCelebrate(now, instant) {
      if (!st || st.allOut) return;
      st.allOut = true; st.outAt = now;
      st.candles.forEach((c) => { c.lit = false; if (instant) c.scale = 0; });
      st.partyStart = instant || opts.reduce ? -1e9 : now + 450;
      openBtn.hidden = true;
      if (instant || opts.reduce) {
        parts.forEach((p) => { p.x = p.t.x; p.y = p.t.y; p.state = 'set'; });
        st.formed = true; st.formedAt = now - 3000; st.reveal = 1;
      } else {
        st.flash = 0.72;
        scheduleBursts(now);
        if (!opts.preview) {
          SFX.ensure(); SFX.wishGranted();
          if (navigator.vibrate) try { navigator.vibrate([20, 30, 50]); } catch (e) { /* ignore */ }
        }
      }
      if (!openedNotified) { openedNotified = true; if (opts.onOpen) opts.onOpen(); }
    }

    function startAutoBlow() {
      if (!st || st.allOut) return;
      if (opts.reduce) { triggerCelebrate(st.now, true); return; }
      st.interacted = true; st.autoBlow = true; st.autoNextAt = st.now;
    }

    function schedulePreviewReveal(delay) {
      clearTimeout(previewTimer);
      if (opts.reduce) { triggerCelebrate(st.now, true); return; }
      previewTimer = setTimeout(() => { if (alive && st && !st.allOut) startAutoBlow(); }, delay == null ? 1100 : delay);
    }

    /* ----------------------------- physics / state ----------------------------- */
    function tick(now, dt) {
      st.now = now;
      const s = W / 380;

      if (st.autoBlow && !st.allOut && now >= st.autoNextAt) {
        const nextIdx = st.candles.findIndex((c) => c.lit);
        if (nextIdx >= 0) {
          snuffCandle(nextIdx, 0.8);
          st.autoNextAt = now + 210;
        }
      }

      st.candles.forEach((c) => {
        if (!c.lit && c.scale > 0) c.scale = Math.max(0, c.scale - dt * 7.5);
        c.sway *= Math.pow(0.06, dt);
      });

      for (let i = smoke.length - 1; i >= 0; i--) {
        const sm = smoke[i];
        sm.x += sm.vx * dt + Math.sin(now * 0.005 + sm.r) * 7 * s * dt;
        sm.y += sm.vy * dt;
        sm.vx *= Math.pow(0.25, dt);
        sm.r += 7 * s * dt;
        sm.alpha -= 0.24 * dt;
        if (sm.alpha <= 0) smoke.splice(i, 1);
      }

      st.flash = Math.max(0, st.flash - dt * 1.6);

      if (st.allOut && !st.formed) {
        bursts.forEach((b) => {
          if (b.done || now < b.at) return;
          b.done = true;
          if (!opts.preview) SFX.sparklePop(0.03);
          parts.forEach((p) => {
            if (p.rk !== b.k || p.state !== 'wait') return;
            const a = rnd() * TAU, sp = (65 + rnd() * 115) * s;
            p.x = b.ax; p.y = b.ay; p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
            p.state = 'spark'; p.until = now + 520 + rnd() * 440;
          });
          burstBits(b.ax, b.ay, 24, 125 * s, 1.1);
        });
      }

      let allSet = true;
      parts.forEach((p) => {
        if (p.state === 'wait') { allSet = false; return; }
        if (p.state === 'spark') {
          const k = Math.exp(-2.4 * dt);
          p.vx *= k; p.vy = p.vy * k + 24 * s * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          if (now >= p.until) p.state = 'form';
          allSet = false; return;
        }
        if (p.state === 'form') {
          const dx = p.t.x - p.x, dy = p.t.y - p.y;
          p.vx += dx * 22 * dt; p.vy += dy * 22 * dt;
          const damp = Math.exp(-5.2 * dt); p.vx *= damp; p.vy *= damp;
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (Math.hypot(dx, dy) < 0.9 * s && Math.hypot(p.vx, p.vy) < 10 * s) { p.state = 'set'; p.x = p.t.x; p.y = p.t.y; }
          else allSet = false;
        }
      });

      const lastB = bursts.length ? bursts[bursts.length - 1].at : 0;
      if (st.allOut && !st.formed && ((allSet && now > lastB) || now > lastB + 3600)) {
        st.formed = true; st.formedAt = now; st.shimmer = 1; st.nextAmbient = now + 1100;
        parts.forEach((p) => { if (p.state !== 'set') { p.state = 'set'; p.x = p.t.x; p.y = p.t.y; } });
        if (!opts.preview) SFX.formed();
      }

      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]; b.life -= dt;
        if (b.life <= 0) { bits.splice(i, 1); continue; }
        const k = Math.exp(-1.8 * dt); b.vx *= k; b.vy = b.vy * k + 46 * s * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      }

      if (st.formed) {
        st.shimmer = Math.max(0, st.shimmer - dt * 0.55);
        if (st.reveal < 1) st.reveal = Math.min(1, st.reveal + dt * (opts.reduce ? 4 : 0.78) * (now - st.formedAt > 280 || opts.reduce ? 1 : 0));
        if (!opts.reduce && now >= st.nextAmbient) {
          st.nextAmbient = now + 1400 + rnd() * 1500;
          const left = rnd() < 0.5;
          const x = (left ? 0.06 + rnd() * 0.18 : 0.76 + rnd() * 0.18) * W;
          const y = H * (0.20 + rnd() * 0.30);
          burstBits(x, y, 16, 78 * s, 1.1);
        }
      }
    }

    /* ----------------------------- drawing ----------------------------- */
    function draw(now, dt) {
      const g = ctx, cg = cakeGeom(), s = cg.s;
      const toName = (cfg.to || '').trim(), fromName = (cfg.from || '').trim(), message = (cfg.message || '').trim();
      g.save(); g.scale(DPR, DPR); g.clearRect(0, 0, W, H);

      const partyMix = !st.allOut ? 0 : easeInOut((now - st.partyStart) / 1300);
      const litCount = st.candles.filter((c) => c.lit).length;

      // 1. BEFORE SCENE: Studio chocolate birthday cake + 5 live flickering flames!
      if (partyMix < 1) {
        g.save();
        g.globalAlpha = 1 - partyMix * partyMix;
        if (shared.cake.ready) {
          g.drawImage(shared.cake.img, cg.x, cg.y, PH.w * cg.k, PH.h * cg.k);
        } else {
          g.fillStyle = '#090c14'; g.fillRect(0, 0, W, H);
        }

        // Warm ambient candlelight wash across the cake that softens as each candle goes out
        if (litCount > 0) {
          const warm = (litCount / 5) * (opts.reduce ? 0.96 : 0.92 + 0.08 * Math.sin(now * 0.01));
          g.save(); g.globalCompositeOperation = 'screen';
          const mid = cg.wicks[2];
          const gl = g.createRadialGradient(mid.x, mid.y - 12 * s, 10 * s, mid.x, mid.y + 40 * s, W * 0.62);
          gl.addColorStop(0, `rgba(255, 212, 120, ${0.32 * warm})`);
          gl.addColorStop(0.5, `rgba(255, 145, 48, ${0.12 * warm})`);
          gl.addColorStop(1, 'rgba(255, 110, 20, 0)');
          g.fillStyle = gl; g.fillRect(0, 0, W, H);
          g.restore();
        }

        // Draw each live flickering flame right on its calibrated candle wick
        st.candles.forEach((c, idx) => {
          if (c.scale <= 0.01) return;
          const wk = cg.wicks[idx];
          drawFlame(g, wk.x, wk.y + 2 * s, c.scale * s * 0.92, c.sway, now, opts.reduce);
        });

        // Curling silver smoke wisps rising from blown-out candles
        smoke.forEach((sm) => {
          g.fillStyle = `rgba(220, 226, 240, ${sm.alpha})`;
          g.beginPath(); g.arc(sm.x, sm.y, sm.r, 0, TAU); g.fill();
        });
        g.restore();
      }

      // 2. AFTER SCENE: Warm golden birthday celebration bokeh & confetti (gentle Ken Burns)
      if (partyMix > 0) {
        g.save();
        g.globalAlpha = partyMix;
        if (shared.party.ready) {
          const kb = opts.reduce ? 1 : clamp((now - st.partyStart) / 9500, 0, 1);
          const im = shared.party.img, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
          const k = Math.max(W / iw, H / ih) * (1 + 0.04 * kb);
          const dw = iw * k, dh = ih * k;
          g.drawImage(im, (W - dw) / 2, (H - dh) * 0.56, dw, dh);
        } else {
          const bg = g.createLinearGradient(0, 0, 0, H);
          bg.addColorStop(0, '#0a0a1e'); bg.addColorStop(1, '#3b2416');
          g.fillStyle = bg; g.fillRect(0, 0, W, H);
        }
        const tg = g.createLinearGradient(0, 0, 0, H * 0.30);
        tg.addColorStop(0, 'rgba(8, 6, 18, 0.72)');
        tg.addColorStop(0.55, 'rgba(8, 6, 18, 0.25)');
        tg.addColorStop(1, 'rgba(8, 6, 18, 0)');
        g.fillStyle = tg; g.fillRect(0, 0, W, H * 0.30);
        g.restore();
      }

      // 3. Golden sparkles & particle-formed headline
      g.save();
      g.globalCompositeOperation = 'lighter';
      bits.forEach((b) => {
        const a = clamp(b.life / b.max, 0, 1); g.globalAlpha = a;
        const z = (5 + b.r * 3.2) * s;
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

      // 4. Message card & optional tap-to-zoom Polaroids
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
        cgr.addColorStop(0, 'rgba(18, 12, 32, 0.80)');
        cgr.addColorStop(1, 'rgba(12, 8, 24, 0.86)');
        g.fillStyle = cgr; g.beginPath(); g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16 * s); g.fill();
        g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(255, 212, 118, 0.58)'; g.lineWidth = 1.4;
        g.beginPath(); g.roundRect(-cardW / 2 + 6 * s, -cardH / 2 + 6 * s, cardW - 12 * s, cardH - 12 * s, 11 * s); g.stroke();
        g.textAlign = 'center';
        let ty = -cardH / 2 + 30 * s;
        if (toName) { g.fillStyle = '#ffe9a8'; g.font = `italic 700 ${fsT}px ${DISPLAY_FONT}`; g.fillText('Dear ' + toName + ',', 0, ty); ty += fsT * 1.55; }
        g.fillStyle = '#f8f2fa'; g.font = `500 ${msgFs}px ${BODY_FONT}`;
        lines.forEach((l) => { g.fillText(l, 0, ty); ty += lineH; });
        if (fromName) {
          const frFs = Math.max(10, Math.round(13.8 * s)); g.fillStyle = '#ffd76b';
          const signTxt = (YLT.signOff ? YLT.signOff(cfg.signoff, fromName) : 'With love from ' + fromName) + ' 🎂';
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
              g.translate(zoom ? W / 2 : sp.x, zoom ? H / 2 : sp.y + (1 - pEase) * 16 * s);
              g.rotate(zoom ? 0 : sp.rot);
              const k = zoom ? Math.min((W * 0.84) / bw, (H * 0.74) / bh) : 1; g.scale(k, k);
              g.shadowColor = 'rgba(0,0,0,.52)'; g.shadowBlur = zoom ? 30 : 14; g.shadowOffsetY = 7;
              g.fillStyle = '#fffdf6'; g.beginPath(); g.roundRect(-bw / 2, -bh / 2, bw, bh, 4); g.fill(); g.shadowColor = 'transparent';
              const pd = bw * 0.075, iw = bw - pd * 2;
              g.save(); g.beginPath(); g.rect(-iw / 2, -bh / 2 + pd, iw, iw); g.clip();
              if (rec && rec.ready) drawCover(g, rec.img, -iw / 2, -bh / 2 + pd, iw, iw);
              else { g.fillStyle = '#241c34'; g.fillRect(-iw / 2, -bh / 2 + pd, iw, iw); }
              g.restore(); g.restore();
              st.photoRects.push({ x: sp.x - bw / 2, y: sp.y - bh / 2, w: bw, h: bh, idx: i });
            });
          }
        }
      }

      // 5. Prompt before blowing out the candles
      if (!st.allOut) {
        const pulse = opts.reduce ? 1 : 0.82 + 0.18 * Math.sin(now * 0.0038);
        g.save(); g.textAlign = 'center'; g.shadowColor = 'rgba(2, 4, 12, 0.92)'; g.shadowBlur = 14;
        g.fillStyle = 'rgba(255, 242, 202, 0.96)';
        g.font = `italic 700 ${Math.max(15, Math.round(25 * s))}px ${DISPLAY_FONT}`;
        g.fillText(toName ? 'Make a wish, ' + toName + '!' : 'Make a wish!', W / 2, H * 0.13);
        g.fillStyle = `rgba(235, 238, 255, ${0.90 * pulse})`;
        g.font = `600 ${Math.max(10, Math.round(13.2 * s))}px ${BODY_FONT}`;
        g.fillText(litCount === 5 ? 'Swipe across the candles to blow them out' : `${litCount} candle${litCount === 1 ? '' : 's'} left…`, W / 2, H * 0.18);
        g.restore();
      }

      // 6. Tap ripples & wish flash
      if (st.ripples.length) {
        g.save(); g.globalCompositeOperation = 'lighter';
        st.ripples.forEach((rp) => {
          rp.r += 90 * dt * s; rp.a -= 0.85 * dt;
          if (rp.a <= 0) return;
          g.strokeStyle = `rgba(255, 226, 138, ${rp.a})`; g.lineWidth = 2;
          g.beginPath(); g.arc(rp.x, rp.y, rp.r, 0, TAU); g.stroke();
        });
        st.ripples = st.ripples.filter((rp) => rp.a > 0);
        g.restore();
      }
      if (st.flash > 0.01) { g.fillStyle = `rgba(255, 246, 214, ${0.68 * st.flash})`; g.fillRect(0, 0, W, H); }
      g.restore();
    }

    function frame(now) {
      if (!alive) return;
      const dt = Math.min(0.05, Math.max(0.004, (now - lastFrame) / 1000));
      lastFrame = now;
      tick(now, dt);
      draw(now, dt);
      raf = requestAnimationFrame(frame);
    }

    /* ---- pointer input: swipe across flames OR tap any candle ---- */
    const localXY = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    function hitFlames(x, y, dx) {
      const cg = cakeGeom(), hitR = Math.max(30, 34 * cg.s);
      let hitAny = false;
      cg.wicks.forEach((wk, idx) => {
        if (!st.candles[idx].lit) return;
        const d = Math.hypot(x - wk.x, y - (wk.y - 12 * cg.s));
        if (d <= hitR) {
          snuffCandle(idx, dx >= 0 ? 1 : -1);
          hitAny = true;
        } else if (d <= hitR * 2.1) {
          st.candles[idx].sway = clamp((dx || 10) * 0.08, -1.2, 1.2);
        }
      });
      return hitAny;
    }

    function onDown(e) {
      if (opts.preview) return;
      SFX.ensure();
      const { x, y } = localXY(e);
      pointerDown = true; lastX = x; lastY = y;
      if (st.allOut) {
        if (st.zoomPhoto >= 0) { st.zoomPhoto = -1; return; }
        const hit = st.photoRects.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
        if (hit) st.zoomPhoto = hit.idx;
        else {
          st.ripples.push({ x, y, r: 8, a: 0.85 });
          burstBits(x, y, 22, 95 * (W / 380), 1.15);
          SFX.sparklePop(0.032);
        }
        return;
      }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (!hitFlames(x, y, 1)) {
        // Gentle tap assist: if user taps near the cake without hitting a specific flame, blow out nearest lit candle
        const cg = cakeGeom();
        let best = -1, bestD = Infinity;
        cg.wicks.forEach((wk, i) => { if (st.candles[i].lit) { const d = Math.hypot(x - wk.x, y - wk.y); if (d < bestD) { bestD = d; best = i; } } });
        if (best >= 0 && bestD < W * 0.42) snuffCandle(best, 0.8);
      }
    }
    function onMove(e) {
      if (!pointerDown || st.allOut || opts.preview) return;
      const { x, y } = localXY(e);
      const dx = x - lastX;
      lastX = x; lastY = y;
      hitFlames(x, y, dx);
    }
    const onUp = () => { pointerDown = false; };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    openBtn.addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); startAutoBlow(); });

    function resize() {
      const r = root.getBoundingClientRect();
      const nw = Math.max(120, Math.round(r.width)), nh = Math.max(140, Math.round(r.height));
      const changed = nw !== W || nh !== H;
      W = nw; H = nh; DPR = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
      if (changed && st) rebuild(true);
    }
    const ro = new ResizeObserver(resize);
    ro.observe(root);

    syncPhotos(cfg.photos);
    resize();
    resetState(false);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive && st && !st.allOut) rebuild(false); });
    if (opts.preview) schedulePreviewReveal(1100);
    lastFrame = performance.now();
    raf = requestAnimationFrame(frame);

    return {
      open: (instant) => { if (instant) triggerCelebrate(st.now, true); else startAutoBlow(); },
      previewReveal: (delay) => { resetState(false); schedulePreviewReveal(delay); },
      reset: () => resetState(false),
      update: (next) => {
        const headChanged = next.headline !== undefined && next.headline !== cfg.headline;
        cfg = Object.assign({}, cfg, next); syncPhotos(cfg.photos);
        if (headChanged) rebuild(true);
      },
      dispose: () => {
        alive = false; clearTimeout(previewTimer); cancelAnimationFrame(raf); ro.disconnect();
        window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
        container.textContent = '';
      },
    };
  }

  YLT.birthday = { create };
})();
