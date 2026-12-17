/* Yule Love This: interactive "New Year" card (the midnight clock).
 *
 * A gold clock stands at a few minutes to midnight over a snowy skyline. Turn the hands (drag round the clock,
 * tap, or press the button) and when they reach twelve the bell strikes, the clock flares, and rockets climb the
 * sky and burst: the sparks then fly together and write the headline in points of light. The message card
 * fades in beneath, with optional tap-to-zoom polaroids.
 *
 * Two real photographs carry the look (a floodlit Big Ben dial at night, and a harbour firework display): the dial is
 * a photo with animated hands drawn over it, and at midnight the fireworks photo fades up behind the sparks that
 * write the headline. If the photos have not loaded, the whole scene falls back to a code-drawn clock and skyline.
 * Photo credits: Ryan van Rij (clock), Andreas Rasmussen (fireworks), both on Unsplash.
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

  /* ---- Web Audio: ticks, a bell, soft pops; silent when the card's sound is muted ---- */
  const SFX = (function () {
    let ctx = null, noise = null;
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
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
    }
    function bell(freq, delay, dur, vol) { [[1, 1], [2.4, 0.4], [4.1, 0.16]].forEach(([m, a]) => tone(freq * m, delay, dur, vol * a)); }
    function pop(delay, vol) {
      const c = ensure(); if (!c) return;
      try {
        if (!noise) { noise = c.createBuffer(1, c.sampleRate * 0.25, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
        const t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = noise; f.type = 'lowpass'; f.frequency.value = 900 + Math.random() * 900; g.gain.value = vol;
        s.connect(f); f.connect(g); g.connect(c.destination); s.start(t);
      } catch (e) { /* ignore */ }
    }
    return {
      ensure,
      tick() { tone(1900, 0, 0.03, 0.018, 'square'); },
      midnight() { for (let i = 0; i < 3; i++) bell(196, i * 0.75, 2.2, 0.06); },
      pop(v) { pop(0, v || 0.05); },
      formed() { [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => tone(f, i * 0.1, 1.5, 0.03)); },
    };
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

  // soft glow sprites in a handful of firework colours, shared by every spark
  const COLS = [[255, 214, 110], [255, 244, 200], [255, 150, 190], [140, 210, 255], [190, 255, 150]];
  const sprites = COLS.map(([r, gg, b]) => {
    const c = document.createElement('canvas'); c.width = 48; c.height = 48;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.16, `rgba(${r},${gg},${b},.95)`);
    gr.addColorStop(0.5, `rgba(${r},${gg},${b},.28)`); gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
    return c;
  });
  function assetUrl(metaName, fallback) {
    try { const m = document.querySelector('meta[name="' + metaName + '"]'); return (m && m.content) || fallback; } catch (e) { return fallback; }
  }
  const shared = { clock: { img: null, ready: false }, fw: { img: null, ready: false } };
  function loadShared(key, meta, fb) {
    if (typeof Image === 'undefined') return;
    const im = new Image();
    im.onload = () => { shared[key].ready = true; };
    im.src = assetUrl(meta, fb);
    shared[key].img = im;
  }
  loadShared('clock', 'ylt-ny-clock', '/static/img/ny-clock-night.jpg');
  loadShared('fw', 'ylt-ny-fw', '/static/img/ny-fireworks.jpg');
  // geometry of the dial inside ny-clock-night.jpg (960x1132): hub pivot, the dial's unit-circle -> pixel matrix, and where XII sits
  const PH = { w: 960, h: 1132, px: 470, py: 505.4, A: [[-257.08, -324.87], [279.57, -298.74]], a12: 139.5 * Math.PI / 180 };
  const RAD = Math.PI / 180;
  const ROMAN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

  /* =========================================================================
   * CREATE AN INTERACTIVE "NEW YEAR" INSTANCE
   * ========================================================================= */
  function create(container, initialCfg, opts) {
    opts = Object.assign({ preview: false, reduce: false, onOpen: null }, opts || {});
    let cfg = Object.assign({ headline: 'Happy New Year!', to: '', from: '', message: '', photos: [], emoji: [] }, initialCfg);

    container.textContent = '';
    const root = document.createElement('div');
    root.className = 'ylt-ny-root';
    const canvas = document.createElement('canvas');
    canvas.className = 'ylt-ny-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    root.append(canvas);
    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'ylt-cr-btn';
    openBtn.textContent = '🕛 Or tap to strike midnight';
    if (opts.preview) openBtn.hidden = true;
    root.append(openBtn);
    container.append(root);

    const ctx = canvas.getContext('2d');
    let W = 380, H = 448, DPR = 2, raf = 0, alive = true, pointerDown = false, lastX = 0, lastY = 0, lastAng = 0;
    let lastFrame = performance.now(), previewTimer = 0, openedNotified = false;
    let photoImgs = [], st = null, targets = [], parts = [], bits = [], rockets = [], lastTickStep = -1;

    const rnd = (() => { let a = 246813579; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; })();
    const stars = Array.from({ length: 70 }, () => ({ x: rnd(), y: rnd() * 0.7, r: 0.5 + rnd() * 1.2, ph: rnd() * TAU }));
    const blds = Array.from({ length: 22 }, (_, i) => ({ x: i / 22 + (rnd() - 0.5) * 0.02, w: 0.05 + rnd() * 0.04, h: 0.07 + rnd() * 0.15, far: rnd() < 0.45, wins: Array.from({ length: 28 }, () => rnd()) }));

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

    const photosReady = () => shared.clock.ready && shared.fw.ready;
    const clock = () => {
      const s = W / 380;
      if (!photosReady()) return { s, cx: W / 2, cy: H * 0.52, r: W * 0.33, photo: false };
      const k = Math.max(W / PH.w, H / PH.h), x = (W - PH.w * k) / 2, y = (H - PH.h * k) / 2;
      return { s, k, x, y, cx: x + PH.px * k, cy: y + PH.py * k, r: 330 * k, photo: true };
    };

    /* ---- headline -> target points (sampled from real text so it always reads as the headline) ---- */
    function buildTargets() {
      const s = W / 380;
      const text = (cfg.headline || 'Happy New Year!').trim() || 'Happy New Year!';
      const off = document.createElement('canvas');
      off.width = Math.max(10, Math.round(W)); off.height = Math.max(10, Math.round(H * 0.22));
      const g = off.getContext('2d');
      off.height = Math.max(10, Math.round(H * 0.23));
      let fs = Math.round(54 * s), lines = [];
      for (; fs >= 20 * s; fs -= 2) {
        g.font = `italic 700 ${fs}px ${DISPLAY_FONT}`;
        lines = wrapLines(g, text, W * 0.86, 2);
        if (lines.every((l) => g.measureText(l).width <= W * 0.86) && lines.length * fs * 1.05 <= off.height * 0.96) break;
      }
      const words = text.split(/\s+/);
      if (lines.length === 1 && words.length > 1 && fs < 46 * s) {
        // a long one-liner would be tiny: try two balanced lines at a bigger size
        let best = null;
        for (let cut = 1; cut < words.length; cut++) {
          const l2 = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
          for (let f2 = Math.round(54 * s); f2 >= 20 * s; f2 -= 2) {
            g.font = `italic 700 ${f2}px ${DISPLAY_FONT}`;
            if (l2.every((l) => g.measureText(l).width <= W * 0.86) && 2 * f2 * 1.05 <= off.height * 0.96) { if (!best || f2 > best.f) best = { f: f2, l: l2 }; break; }
          }
        }
        if (best && best.f > fs * 1.12) { fs = best.f; lines = best.l; }
      }
      g.font = `italic 700 ${fs}px ${DISPLAY_FONT}`;
      g.textAlign = 'center'; g.fillStyle = '#fff';
      const lh = fs * 1.05, top = (off.height - lh * lines.length) / 2 + fs * 0.82;
      lines.forEach((l, i) => g.fillText(l, off.width / 2, top + i * lh));
      let data;
      try { data = g.getImageData(0, 0, off.width, off.height).data; } catch (e) { data = null; }
      const oy = H * 0.04, pts = [];
      if (data) {
        for (const step of [2, 2.3, 2.7, 3.2, 3.7, 4.3, 5, 5.8, 6.8]) {
          pts.length = 0;
          const st2 = Math.max(2, Math.round(step * s));
          for (let y = 0; y < off.height; y += st2) for (let x = 0; x < off.width; x += st2) {
            if (data[((y * off.width) + x) * 4 + 3] > 140) pts.push({ x: x + (rnd() - 0.5) * st2 * 0.5, y: oy + y + (rnd() - 0.5) * st2 * 0.5 });
          }
          if (pts.length <= 280) break;
        }
      }
      if (!pts.length) pts.push({ x: W / 2, y: H * 0.16 });
      return pts;
    }

    const NR = 6;
    function makeRockets() {
      const xs = [0.2, 0.8, 0.5, 0.1, 0.9, 0.36, 0.66].slice(0, NR);
      return xs.map((x, k) => ({ k, x0: x * W + (rnd() - 0.5) * 20, ax: lerp(x, 0.5, 0.35) * W, ay: H * (0.14 + rnd() * 0.16), launchAt: 0, burstAt: 0, done: false }));
    }

    function rebuild(keepProgress) {
      targets = buildTargets();
      parts = targets.map((t, i) => ({ i, t, rk: i % NR, ph: rnd() * TAU, f: 1.4 + rnd() * 2.2, r: 0.9 + rnd() * 0.8, c: rnd() < 0.72 ? (rnd() < 0.55 ? 0 : 1) : 2 + ((rnd() * 3) | 0), x: 0, y: 0, vx: 0, vy: 0, state: 'wait', until: 0 }));
      rockets = makeRockets();
      if (keepProgress && st && st.released) {
        if (st.formed) parts.forEach((p) => { p.x = p.t.x; p.y = p.t.y; p.state = 'set'; });
        else { parts.forEach((p) => { p.state = 'wait'; }); scheduleRockets(st.now); }
      }
    }

    function scheduleRockets(t0) { rockets.forEach((r, i) => { r.launchAt = t0 + 400 + i * 380; r.burstAt = r.launchAt + 650; r.done = false; }); }

    function resetState(finished) {
      clearTimeout(previewTimer);
      openedNotified = false; bits = []; lastTickStep = -1;
      st = { u: finished ? 1 : 0, target: finished ? 1 : 0, auto: false, autoSpeed: 0.4, released: !!finished, releasedAt: 0, formed: !!finished, formedAt: 0, formStart: 0, reveal: finished ? 1 : 0,
        flash: 0, fwStart: finished ? -1e9 : 1e12, interacted: !!finished, now: 0, zoomPhoto: -1, photoRects: [], ripples: [], shimmer: 0, nextAmbient: 0, shake: 0 };
      rebuild(false);
      if (finished) parts.forEach((p) => { p.x = p.t.x; p.y = p.t.y; p.state = 'set'; });
      openBtn.hidden = !!(opts.preview || finished);
    }

    function release(now, instant) {
      if (st.released) return;
      st.released = true; st.u = 1; st.target = 1; st.releasedAt = now; st.fwStart = instant || opts.reduce ? -1e9 : now + 250;
      openBtn.hidden = true;
      if (instant || opts.reduce) {
        parts.forEach((p) => { p.x = p.t.x; p.y = p.t.y; p.state = 'set'; });
        st.formed = true; st.formedAt = now - 3000; st.reveal = 1;
      } else {
        st.flash = 1; st.shake = 1; scheduleRockets(now);
        if (!opts.preview) { SFX.ensure(); SFX.midnight(); if (navigator.vibrate) try { navigator.vibrate([20, 40, 20, 40, 60]); } catch (e) { /* ignore */ } }
      }
      if (!openedNotified) { openedNotified = true; if (opts.onOpen) opts.onOpen(); }
    }

    function nudge(by) {
      if (st.released) return;
      st.interacted = true;
      st.target = clamp(st.target + by, 0, 1);
      if (opts.reduce) st.u = st.target;
    }
    function startAuto(speed) {
      if (opts.reduce) { release(st.now, true); return; }
      st.interacted = true; st.auto = true; st.target = 1; st.autoSpeed = speed || 0.4;
    }
    function schedulePreviewReveal(delay) {
      clearTimeout(previewTimer);
      if (opts.reduce) { release(st.now, true); return; }
      previewTimer = setTimeout(() => { if (alive && st && !st.released) startAuto(0.6); }, delay == null ? 1100 : delay);
    }

    function burstBits(x, y, n, speed, colList, life) {
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, sp = speed * (0.3 + rnd() * 0.9);
        if (bits.length > 700) bits.shift();
        bits.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: life * (0.6 + rnd() * 0.6), max: life, c: colList[(rnd() * colList.length) | 0], r: 0.8 + rnd() * 0.8 });
      }
    }

    /* ----------------------------- physics / state ----------------------------- */
    function tick(now, dt) {
      st.now = now;
      const s = W / 380;
      if (!st.released && st.u < st.target) {
        const v = clamp((st.target - st.u) * 6, 0.02, st.auto ? st.autoSpeed : 1.1);
        st.u = Math.min(st.target, st.u + v * dt);
        if (opts.reduce) st.u = st.target;
      }
      if (!st.released) {
        const step = Math.floor(st.u * 45);
        if (step !== lastTickStep) { if (lastTickStep >= 0 && !opts.preview) SFX.tick(); lastTickStep = step; }
        if (st.u >= 0.995 && st.target >= 1) release(now, false);
      }
      st.flash = Math.max(0, st.flash - dt * 1.6);
      st.shake = Math.max(0, st.shake - dt * 1.4);

      if (st.released && !st.formed) {
        rockets.forEach((r) => {
          if (r.done || now < r.burstAt) return;
          r.done = true;
          if (!opts.preview) SFX.pop(0.05);
          parts.forEach((p) => {
            if (p.rk !== r.k || p.state !== 'wait') return;
            const a = rnd() * TAU, sp = (70 + rnd() * 120) * s;
            p.x = r.ax; p.y = r.ay; p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.state = 'spark'; p.until = now + 650 + rnd() * 500;
          });
          burstBits(r.ax, r.ay, 26, 130 * s, [0, 1, 2, 3, 4], 1.1);
        });
      }
      let allSet = true;
      parts.forEach((p) => {
        if (p.state === 'wait') { allSet = false; return; }
        if (p.state === 'spark') {
          const k = Math.exp(-2.4 * dt);
          p.vx *= k; p.vy = p.vy * k + 30 * s * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          if (now >= p.until) p.state = 'form';
          allSet = false; return;
        }
        if (p.state === 'form') {
          const dx = p.t.x - p.x, dy = p.t.y - p.y;
          p.vx += dx * 22 * dt; p.vy += dy * 22 * dt;
          const damp = Math.exp(-5.2 * dt); p.vx *= damp; p.vy *= damp;
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (Math.hypot(dx, dy) < 0.9 * s && Math.hypot(p.vx, p.vy) < 10 * s) { p.state = 'set'; p.x = p.t.x; p.y = p.t.y; } else allSet = false;
        }
      });
      const lastBurst = rockets.length ? rockets[rockets.length - 1].burstAt : 0;
      if (st.released && !st.formed && ((allSet && now > lastBurst) || now > lastBurst + 4200)) {
        st.formed = true; st.formedAt = now; st.shimmer = 1; st.nextAmbient = now + 800;
        parts.forEach((p) => { if (p.state !== 'set') { p.state = 'set'; p.x = p.t.x; p.y = p.t.y; } });
        if (!opts.preview) SFX.formed();
      }
      // loose sparks
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]; b.life -= dt;
        if (b.life <= 0) { bits.splice(i, 1); continue; }
        const k = Math.exp(-1.8 * dt); b.vx *= k; b.vy = b.vy * k + 55 * s * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      }
      if (st.formed) {
        st.shimmer = Math.max(0, st.shimmer - dt * 0.6);
        if (st.reveal < 1) st.reveal = Math.min(1, st.reveal + dt * (opts.reduce ? 4 : 0.8) * (now - st.formedAt > 350 || opts.reduce ? 1 : 0));
        if (!opts.reduce && now >= st.nextAmbient) {
          st.nextAmbient = now + 1300 + rnd() * 1500;
          const left = rnd() < 0.5, x = (left ? 0.04 + rnd() * 0.2 : 0.76 + rnd() * 0.2) * W, y = H * (0.2 + rnd() * 0.35);
          burstBits(x, y, 22, 90 * s, [0, 1, 2, 3, 4], 1.2);
          if (!opts.preview && !pointerDown) SFX.pop(0.022);
        }
      }
    }

    /* ----------------------------- drawing ----------------------------- */
    function handPoly(g, len, tail, w, ang, fill) {
      g.save(); g.rotate(ang);
      g.beginPath(); g.moveTo(0, tail); g.lineTo(-w, 0); g.lineTo(-w * 0.35, -len * 0.9); g.lineTo(0, -len); g.lineTo(w * 0.35, -len * 0.9); g.lineTo(w, 0); g.closePath();
      g.fillStyle = fill; g.fill(); g.strokeStyle = 'rgba(60,40,5,.6)'; g.lineWidth = 0.8; g.stroke(); g.restore();
    }
    function drawClock(g, c, now) {
      const { r } = c, u = st.u;
      const rim = g.createLinearGradient(-r, -r, r, r); rim.addColorStop(0, '#fff1b0'); rim.addColorStop(0.35, '#d9a93d'); rim.addColorStop(0.7, '#8a6218'); rim.addColorStop(1, '#f2cf72');
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(0, r * 1.02, r * 0.9, r * 0.1, 0, 0, TAU); g.fill();
      // halo grows as midnight nears
      g.save(); g.globalCompositeOperation = 'lighter';
      const halo = g.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 1.6); halo.addColorStop(0, `rgba(255,214,110,${0.1 + 0.4 * u * u})`); halo.addColorStop(1, 'rgba(255,214,110,0)');
      g.fillStyle = halo; g.beginPath(); g.arc(0, 0, r * 1.6, 0, TAU); g.fill(); g.restore();
      g.fillStyle = rim; g.beginPath(); g.arc(0, 0, r * 1.06, 0, TAU); g.fill();
      g.fillStyle = '#5b410f'; g.beginPath(); g.arc(0, 0, r * 0.97, 0, TAU); g.fill();
      g.fillStyle = rim; g.beginPath(); g.arc(0, 0, r * 0.94, 0, TAU); g.fill();
      const face = g.createRadialGradient(0, -r * 0.2, r * 0.1, 0, 0, r * 0.9); face.addColorStop(0, '#1d2f66'); face.addColorStop(1, '#0a1230');
      g.fillStyle = face; g.beginPath(); g.arc(0, 0, r * 0.88, 0, TAU); g.fill();
      // ticks + numerals
      g.strokeStyle = '#e8c35f'; g.fillStyle = '#f3d98a'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `600 ${Math.max(8, r * 0.15)}px ${DISPLAY_FONT}`;
      for (let i = 0; i < 60; i++) {
        const a = i / 60 * TAU, major = i % 5 === 0;
        g.lineWidth = major ? 2 : 1; g.beginPath();
        g.moveTo(Math.sin(a) * r * (major ? 0.77 : 0.82), -Math.cos(a) * r * (major ? 0.77 : 0.82)); g.lineTo(Math.sin(a) * r * 0.86, -Math.cos(a) * r * 0.86); g.stroke();
      }
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.fillText(ROMAN[i], Math.sin(a) * r * 0.62, -Math.cos(a) * r * 0.62); }
      g.textBaseline = 'alphabetic';
      // hands: minute starts at 45 past, hour just before twelve
      const minA = (270 + 90 * u) * Math.PI / 180, hrA = (352.5 + 7.5 * u) * Math.PI / 180;
      g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 5; g.shadowOffsetY = 2;
      handPoly(g, r * 0.5, r * 0.1, r * 0.055, hrA, '#e6bd55');
      handPoly(g, r * 0.78, r * 0.14, r * 0.04, minA, '#f6dc8a');
      g.restore();
      g.fillStyle = '#c89a30'; g.beginPath(); g.arc(0, 0, r * 0.06, 0, TAU); g.fill();
      g.fillStyle = '#fff3c0'; g.beginPath(); g.arc(0, 0, r * 0.025, 0, TAU); g.fill();
    }

    function dialHand(g, len, tail, w, ang, kind) {
      g.save(); g.rotate(ang);
      g.beginPath();
      if (kind === 'min') {
        g.moveTo(-tail, -w * 0.9); g.lineTo(0, -w); g.lineTo(len * 0.62, -w * 0.5); g.lineTo(len * 0.7, -w * 1.9); g.lineTo(len * 0.8, -w * 0.5); g.lineTo(len, 0);
        g.lineTo(len * 0.8, w * 0.5); g.lineTo(len * 0.7, w * 1.9); g.lineTo(len * 0.62, w * 0.5); g.lineTo(0, w); g.lineTo(-tail, w * 0.9);
      } else {
        g.moveTo(-tail, -w * 0.7); g.lineTo(0, -w * 0.9); g.lineTo(len * 0.5, -w * 0.45); g.lineTo(len * 0.6, -w * 1.5); g.lineTo(len * 0.8, -w * 0.5); g.lineTo(len, 0);
        g.lineTo(len * 0.8, w * 0.5); g.lineTo(len * 0.6, w * 1.5); g.lineTo(len * 0.5, w * 0.45); g.lineTo(0, w * 0.9); g.lineTo(-tail, w * 0.7);
      }
      g.closePath(); g.fillStyle = '#0f1a38'; g.fill();
      g.lineWidth = 0.006; g.strokeStyle = 'rgba(226,182,70,.85)'; g.stroke();
      g.restore();
    }
    function drawDialPhoto(g, T, now, alpha) {
      const im = shared.clock.img;
      g.save(); g.globalAlpha = alpha;
      const shake = st.shake > 0 && !opts.reduce ? Math.sin(now * 0.06) * 3 * T.s * st.shake : 0;
      g.translate(shake, 0);
      g.drawImage(im, T.x, T.y, PH.w * T.k, PH.h * T.k);
      // hands live in the dial's own (tilted, elliptical) space so they sit on the face like the numerals do
      g.save();
      g.translate(T.x, T.y); g.scale(T.k, T.k);
      g.transform(PH.A[0][0], PH.A[1][0], PH.A[0][1], PH.A[1][1], PH.px, PH.py);
      g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 5 * DPR; g.shadowOffsetX = -1.5 * DPR; g.shadowOffsetY = 2.5 * DPR;
      const u = st.u;
      dialHand(g, 0.5, 0.08, 0.05, PH.a12 + (352.5 + 7.5 * u) * RAD, 'hr');
      dialHand(g, 0.8, 0.12, 0.024, PH.a12 + (270 + 90 * u) * RAD, 'min');
      g.restore();
      // the dial glows warmer and warmer as midnight nears
      g.save(); g.globalCompositeOperation = 'lighter';
      const gl = g.createRadialGradient(T.cx, T.cy, T.r * 0.2, T.cx, T.cy, T.r * 1.7);
      const ga = 0.03 + 0.34 * u * u * u;
      gl.addColorStop(0, `rgba(255,214,120,${ga})`); gl.addColorStop(1, 'rgba(255,214,120,0)');
      g.fillStyle = gl; g.fillRect(0, 0, W, H); g.restore();
      // shade the top so the prompt reads against the stonework
      const tg = g.createLinearGradient(0, 0, 0, H * 0.26); tg.addColorStop(0, 'rgba(2,3,12,.8)'); tg.addColorStop(1, 'rgba(2,3,12,0)');
      g.fillStyle = tg; g.fillRect(0, 0, W, H * 0.26);
      g.restore();
    }
    function drawFireworksPhoto(g, now, alpha) {
      const im = shared.fw.img, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
      if (!iw || !ih) return;
      const dy = H * 0.09, kb = opts.reduce ? 1 : clamp((now - st.fwStart) / 9000, 0, 1);
      const k = Math.max(W / iw, (H - dy) / ih) * (1 + 0.04 * kb), dw = iw * k, dh = ih * k, x = (W - dw) / 2, y = dy - dh * 0.0;
      g.save(); g.globalAlpha = alpha;
      g.fillStyle = '#0a0510'; g.fillRect(0, 0, W, H);
      g.drawImage(im, x, y, dw, dh);
      const tg = g.createLinearGradient(0, 0, 0, H * 0.3); tg.addColorStop(0, 'rgba(6,3,14,1)'); tg.addColorStop(0.35, 'rgba(6,3,14,.72)'); tg.addColorStop(1, 'rgba(6,3,14,0)');
      g.fillStyle = tg; g.fillRect(0, 0, W, H * 0.3);
      g.restore();
    }

    function draw(now, dt) {
      const g = ctx, s = W / 380, c = clock();
      const toName = (cfg.to || '').trim(), fromName = (cfg.from || '').trim(), message = (cfg.message || '').trim();
      g.save(); g.scale(DPR, DPR); g.clearRect(0, 0, W, H);

      const usePhotos = photosReady();
      const fw = !usePhotos || !st.released ? 0 : easeInOut((now - st.fwStart) / 1300);
      if (usePhotos) {
        if (fw < 1) drawDialPhoto(g, c, now, 1 - fw * fw);
        if (fw > 0) drawFireworksPhoto(g, now, fw);
      } else {
      // 1. midnight sky
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#04071a'); sky.addColorStop(0.55, '#0d1b46'); sky.addColorStop(0.85, '#2c2c6c'); sky.addColorStop(1, '#4a3478');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      stars.forEach((q) => { g.fillStyle = `rgba(255,255,255,${0.3 + 0.45 * Math.sin(now * 0.0016 + q.ph)})`; g.beginPath(); g.arc(q.x * W, q.y * H, q.r * Math.max(0.8, s), 0, TAU); g.fill(); });

      // 2. skyline (far, near) with warm windows, then snow
      const base = H * 0.93;
      [true, false].forEach((far) => {
        g.fillStyle = far ? '#1a1f4d' : '#0a0e28';
        blds.forEach((b) => {
          if (b.far !== far) return;
          const bx = b.x * W, bw = b.w * W, bh = b.h * H * (far ? 1.2 : 1), by = base - bh;
          g.fillRect(bx, by, bw, bh);
          for (let i = 0; i < b.wins.length; i++) {
            const col = i % 3, row = (i / 3) | 0, wx = bx + bw * (0.18 + col * 0.28), wy = by + 5 * s + row * 9 * s;
            if (wy > base - 4 * s || b.wins[i] > (far ? 0.28 : 0.45)) continue;
            g.fillStyle = far ? 'rgba(255,200,120,.45)' : `rgba(255,214,130,${0.7 + 0.2 * Math.sin(now * 0.001 + i + b.x * 9)})`;
            g.fillRect(wx, wy, 3 * s, 4 * s);
          }
          g.fillStyle = far ? '#1a1f4d' : '#0a0e28';
        });
      });
      const sn = g.createLinearGradient(0, base - 6 * s, 0, H); sn.addColorStop(0, '#8fa6d8'); sn.addColorStop(1, '#5e6ea6');
      g.fillStyle = sn; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x < W + 8; x += 8) { const xx = Math.min(x, W); g.lineTo(xx, base + 2 * s + Math.sin(xx / W * 6) * 3 * s); }
      g.lineTo(W, H); g.closePath(); g.fill();

      // 3. clock: full size until midnight, then it shrinks and dims to make room for the words
      const rel = st.released ? easeInOut((now - st.releasedAt - 500) / 1100) : 0;
      const fin = st.formed && st.reveal >= 1 && !st.releasedAt ? 1 : rel;
      const kScale = lerp(1, 0.5, st.releasedAt || st.formed ? (st.releasedAt ? rel : 1) : 0);
      const cy = lerp(c.cy, H * 0.84, st.releasedAt || st.formed ? (st.releasedAt ? rel : 1) : 0);
      const shake = st.shake > 0 && !opts.reduce ? Math.sin(now * 0.06) * 3 * s * st.shake : 0;
      g.save(); g.globalAlpha = lerp(1, 0.32, st.releasedAt || st.formed ? (st.releasedAt ? rel : 1) : 0);
      g.translate(c.cx + shake, cy); g.scale(kScale, kScale); drawClock(g, c, now); g.restore();
      void fin;
      }

      // 4. rockets + sparks (additive)
      g.save(); g.globalCompositeOperation = 'lighter';
      if (st.released && !st.formed) {
        rockets.forEach((r) => {
          if (r.done || now < r.launchAt) return;
          const k = easeOut((now - r.launchAt) / (r.burstAt - r.launchAt)), x = lerp(r.x0, r.ax, k), y = lerp(H * 0.84, r.ay, k), k2 = Math.max(0, k - 0.09);
          g.strokeStyle = 'rgba(255,230,160,.7)'; g.lineWidth = 1.6 * s; g.lineCap = 'round';
          g.beginPath(); g.moveTo(lerp(r.x0, r.ax, k2), lerp(H * 0.84, r.ay, k2)); g.lineTo(x, y); g.stroke();
          g.globalAlpha = 1; g.drawImage(sprites[1], x - 6 * s, y - 6 * s, 12 * s, 12 * s);
        });
      }
      bits.forEach((b) => { const a = clamp(b.life / b.max, 0, 1); g.globalAlpha = a; const z = (5 + b.r * 3) * s; g.drawImage(sprites[b.c], b.x - z / 2, b.y - z / 2, z, z); });
      const boost = 1 + 0.5 * st.shimmer;
      parts.forEach((p) => {
        if (p.state === 'wait') return;
        let bright;
        if (p.state === 'set') bright = 0.78 + 0.22 * Math.sin(p.ph + now * 0.0018 * p.f) + 0.25 * st.shimmer;
        else bright = 0.7 + 0.3 * Math.sin(p.ph + now * 0.01);
        g.globalAlpha = clamp(bright, 0.25, 1);
        const z = (p.state === 'set' ? 4.8 + p.r * 3.6 : 7 + p.r * 4) * Math.max(s, 0.95) * boost;
        g.drawImage(sprites[p.c], p.x - z / 2, p.y - z / 2, z, z);
      });
      g.restore();

      // 5. the message card
      st.photoRects = [];
      if (st.formed && st.reveal > 0.01) {
        const ease = easeOut(clamp((st.reveal - 0.05) / 0.75, 0, 1));
        const hasPhotos = photoImgs.length > 0;
        const padX = Math.max(12, W * 0.06), cardW = W - padX * 2;
        const maxH = hasPhotos ? Math.min(H * 0.31, 150 * s) : Math.min(H * 0.38, 184 * s);
        const cardY = photosReady() ? H * 0.46 : H * 0.27, innerW = cardW - 32 * s;
        const fsT = Math.max(11, Math.round(15 * s));
        const msgFs = Math.max(9, Math.round((message.length > 260 ? 10 : message.length > 160 ? 11.2 : 12.5) * s));
        const lineH = msgFs * 1.38;
        const topPad = 30 * s + (toName ? fsT * 1.55 : 0), botPad = (fromName ? 34 : 18) * s;
        g.font = `500 ${msgFs}px ${BODY_FONT}`;
        const maxL = Math.max(2, Math.floor((maxH - topPad - botPad) / lineH));
        const lines = wrapLines(g, message, innerW, maxL);
        const cardH = clamp(topPad + lines.length * lineH + botPad - 6 * s, 96 * s, maxH);
        g.save(); g.globalAlpha = ease; g.translate(W / 2, cardY + cardH / 2 + (1 - ease) * 14 * s);
        g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 22; g.shadowOffsetY = 8;
        const cg = g.createLinearGradient(0, -cardH / 2, 0, cardH / 2); cg.addColorStop(0, photosReady() ? 'rgba(10,12,34,.8)' : 'rgba(10,16,44,.9)'); cg.addColorStop(1, photosReady() ? 'rgba(6,8,26,.86)' : 'rgba(6,10,30,.93)');
        g.fillStyle = cg; g.beginPath(); g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16 * s); g.fill(); g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(240,200,100,.55)'; g.lineWidth = 1.4; g.beginPath(); g.roundRect(-cardW / 2 + 6 * s, -cardH / 2 + 6 * s, cardW - 12 * s, cardH - 12 * s, 11 * s); g.stroke();
        g.textAlign = 'center';
        let ty = -cardH / 2 + 30 * s;
        if (toName) { g.fillStyle = '#ffe9a8'; g.font = `italic 700 ${fsT}px ${DISPLAY_FONT}`; g.fillText('Dear ' + toName + ',', 0, ty); ty += fsT * 1.55; }
        g.fillStyle = '#eef1ff'; g.font = `500 ${msgFs}px ${BODY_FONT}`;
        lines.forEach((l) => { g.fillText(l, 0, ty); ty += lineH; });
        if (fromName) {
          const frFs = Math.max(10, Math.round(13.8 * s)); g.fillStyle = '#ffd76b'; g.font = `italic 700 ${frFs}px ${DISPLAY_FONT}`;
          YLT.fillSignOff(g, YLT.signOff(cfg.signoff, fromName) + ' 🥂', 0, cardH / 2 - 14 * s, innerW, frFs, (px) => `italic 700 ${px}px ${DISPLAY_FONT}`);
        }
        g.restore();

        if (hasPhotos) {
          const pEase = easeOut((st.reveal - 0.3) / 0.6);
          if (pEase > 0.01) {
            const n = photoImgs.length, pyBot = H * 0.835, bw = (n === 1 ? 100 : n === 2 ? 92 : 80) * s, bh = bw * 1.15;
            const lay = { 1: [{ x: W * 0.5, y: pyBot, rot: -0.04 }], 2: [{ x: W * 0.32, y: pyBot, rot: -0.06 }, { x: W * 0.68, y: pyBot + 2, rot: 0.05 }], 3: [{ x: W * 0.2, y: pyBot + 4, rot: -0.08 }, { x: W * 0.5, y: pyBot - 4, rot: 0.01 }, { x: W * 0.8, y: pyBot + 4, rot: 0.08 }] }[n];
            lay.map((_, i) => i).sort((a, b) => (a === st.zoomPhoto ? 1 : b === st.zoomPhoto ? -1 : 0)).forEach((i) => {
              const sp = lay[i], zoom = st.zoomPhoto === i, rec = photoImgs[i];
              g.save(); g.globalAlpha = pEase; g.translate(zoom ? W / 2 : sp.x, zoom ? H / 2 : sp.y + (1 - pEase) * 16 * s); g.rotate(zoom ? 0 : sp.rot);
              const k = zoom ? Math.min((W * 0.84) / bw, (H * 0.74) / bh) : 1; g.scale(k, k);
              g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = zoom ? 30 : 14; g.shadowOffsetY = 7;
              g.fillStyle = '#fffdf6'; g.beginPath(); g.roundRect(-bw / 2, -bh / 2, bw, bh, 4); g.fill(); g.shadowColor = 'transparent';
              const pd = bw * 0.075, iw = bw - pd * 2;
              g.save(); g.beginPath(); g.rect(-iw / 2, -bh / 2 + pd, iw, iw); g.clip();
              if (rec && rec.ready) drawCover(g, rec.img, -iw / 2, -bh / 2 + pd, iw, iw); else { g.fillStyle = '#26304a'; g.fillRect(-iw / 2, -bh / 2 + pd, iw, iw); }
              g.restore(); g.restore();
              st.photoRects.push({ x: sp.x - bw / 2, y: sp.y - bh / 2, w: bw, h: bh, idx: i });
            });
          }
        }
      }

      // 6. prompt before the first touch
      if (!st.released) {
        const a = clamp(1 - st.u / 0.12, 0, 1) * (st.interacted ? 0 : 1);
        if (a > 0.02) {
          const pulse = opts.reduce ? 1 : 0.8 + 0.2 * Math.sin(now * 0.0038);
          g.save(); g.textAlign = 'center'; g.shadowColor = 'rgba(0,4,20,.9)'; g.shadowBlur = 14;
          g.fillStyle = `rgba(255,240,200,${0.97 * a})`; g.font = `italic 700 ${Math.max(15, Math.round(25 * s))}px ${DISPLAY_FONT}`;
          g.fillText(toName ? 'Almost midnight, ' + toName : 'Almost midnight…', W / 2, H * 0.12);
          g.fillStyle = `rgba(220,230,255,${0.92 * pulse * a})`; g.font = `600 ${Math.max(10, Math.round(13.2 * s))}px ${BODY_FONT}`;
          g.fillText('Turn the hands round to twelve', W / 2, H * 0.17);
          g.restore();
        }
      }

      // 7. tap ripples and the midnight flash
      if (st.ripples.length) {
        g.save(); g.globalCompositeOperation = 'lighter';
        st.ripples.forEach((rp) => { rp.r += 90 * dt * s; rp.a -= 0.85 * dt; if (rp.a <= 0) return; g.strokeStyle = `rgba(255,220,130,${rp.a})`; g.lineWidth = 2; g.beginPath(); g.arc(rp.x, rp.y, rp.r, 0, TAU); g.stroke(); });
        st.ripples = st.ripples.filter((rp) => rp.a > 0); g.restore();
      }
      if (st.flash > 0.01) { g.fillStyle = `rgba(255,244,210,${0.75 * st.flash})`; g.fillRect(0, 0, W, H); }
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

    /* ---- pointer input ---- */
    const localXY = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const angAt = (x, y) => { const c = clock(); return Math.atan2(y - c.cy, x - c.cx); };
    function onDown(e) {
      if (opts.preview) return;
      SFX.ensure();
      const { x, y } = localXY(e);
      pointerDown = true; lastX = x; lastY = y; lastAng = angAt(x, y);
      if (st.released) {
        if (st.zoomPhoto >= 0) { st.zoomPhoto = -1; return; }
        const hit = st.photoRects.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
        if (hit) st.zoomPhoto = hit.idx;
        else { st.ripples.push({ x, y, r: 8, a: 0.8 }); burstBits(x, y, 20, 85 * (W / 380), [0, 1, 2, 3, 4], 1.1); SFX.pop(0.03); }
        return;
      }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      nudge(0.05);
    }
    function onMove(e) {
      if (!pointerDown || st.released || opts.preview) return;
      const { x, y } = localXY(e);
      const c = clock(), ang = angAt(x, y);
      let d = ang - lastAng; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
      lastAng = ang;
      const dist = Math.hypot(x - lastX, y - lastY);
      lastX = x; lastY = y;
      let by = dist / (H * 0.9);                       // any dragging helps a little
      if (Math.hypot(x - c.cx, y - c.cy) > c.r * 0.18) by += d / (Math.PI / 2);  // turning clockwise round the clock helps most
      if (by !== 0) nudge(by);
    }
    const onUp = () => { pointerDown = false; };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    openBtn.addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); startAuto(0.4); });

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
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive && st && !st.released) rebuild(false); });
    if (opts.preview) schedulePreviewReveal(1100);
    lastFrame = performance.now();
    raf = requestAnimationFrame(frame);

    const api = {
      open: (instant) => { if (instant) release(st.now, true); else startAuto(0.4); },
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
    return api;
  }

  YLT.newYear = { create };
})();
