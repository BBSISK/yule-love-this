/* Yule Love This: interactive "Congratulations!" card (pop the champagne cork).
 *
 * A chilled emerald champagne bottle with gold foil stands ready to celebrate. Push or drag the cork upward
 * (or tap the button) — the natural cork stem eases out of the neck with rising tension creaks until it POPS
 * spinning off-screen, unleashing effervescent golden champagne mist and sparkle streams that burst and assemble
 * into the sender's headline over a luminous clinking crystal flutes toast. The message card fades in beneath
 * with custom sign-off support and optional tap-to-zoom Polaroids (0-3).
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

  /* ---- Web Audio: cork creaks, hollow POP + fizz, crystal clink, golden chimes ---- */
  const SFX = (function () {
    let ctx = null, fizzBuf = null;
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
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
    }
    function creak(u) { tone(340 + u * 260, 0, 0.045, 0.02, 'triangle'); }
    function corkPop() {
      const c = ensure(); if (!c) return;
      try {
        const t = c.currentTime;
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(150, t);
        o.frequency.exponentialRampToValueAtTime(520, t + 0.022);
        o.frequency.exponentialRampToValueAtTime(95, t + 0.11);
        g.gain.setValueAtTime(0.001, t);
        g.gain.exponentialRampToValueAtTime(0.28, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
        o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.15);

        if (!fizzBuf) {
          fizzBuf = c.createBuffer(1, Math.floor(c.sampleRate * 1.35), c.sampleRate);
          const d = fizzBuf.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 1.55);
        }
        const ns = c.createBufferSource(); ns.buffer = fizzBuf;
        const hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.setValueAtTime(3400, t); hp.Q.value = 0.7;
        const ng = c.createGain();
        ng.gain.setValueAtTime(0.001, t + 0.015);
        ng.gain.linearRampToValueAtTime(0.15, t + 0.06);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
        ns.connect(hp); hp.connect(ng); ng.connect(c.destination);
        ns.start(t + 0.015);

        tone(2240, 0.55, 0.65, 0.03, 'sine');
        tone(3360, 0.55, 0.45, 0.014, 'sine');
      } catch (e) { /* ignore */ }
    }
    function sparklePop(vol) { tone(1100 + Math.random() * 700, 0, 0.22, vol || 0.025, 'sine'); }
    function formed() {
      [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51].forEach((f, i) => tone(f, i * 0.095, 1.6, 0.032, 'sine'));
    }
    return { ensure, creak, corkPop, sparklePop, formed };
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

  // Warm gold, champagne, ivory and rose-gold glow sprites shared across all sparks
  const COLS = [[255, 218, 118], [255, 246, 210], [255, 196, 95], [255, 192, 206], [248, 224, 152]];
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
  const shared = {
    bottle: { img: null, ready: false },
    cork: { img: null, ready: false },
    toast: { img: null, ready: false },
  };
  function loadShared(key, meta, fb) {
    if (typeof Image === 'undefined') return;
    const im = new Image();
    im.onload = () => { shared[key].ready = true; };
    im.src = assetUrl(meta, fb);
    shared[key].img = im;
  }
  loadShared('bottle', 'ylt-cg-bottle', '/static/img/cg-bottle.jpg');
  loadShared('cork', 'ylt-cg-cork', '/static/img/cg-cork.png');
  loadShared('toast', 'ylt-cg-toast', '/static/img/cg-toast.jpg');

  // Calibrated pixel geometry for cg-bottle.jpg (864x1152) and cg-cork.png (180x210)
  const PH = { w: 864, h: 1152, mouthX: 431.5, mouthY: 392, corkX: 342, corkY: 288, corkW: 180, corkH: 210 };

  /* =========================================================================
   * CREATE AN INTERACTIVE "CONGRATULATIONS!" INSTANCE
   * ========================================================================= */
  function create(container, initialCfg, opts) {
    opts = Object.assign({ preview: false, reduce: false, onOpen: null }, opts || {});
    let cfg = Object.assign({ headline: 'Congratulations!', to: '', from: '', message: '', photos: [], emoji: [] }, initialCfg);

    container.textContent = '';
    const root = document.createElement('div');
    root.className = 'ylt-cg-root';
    const canvas = document.createElement('canvas');
    canvas.className = 'ylt-cg-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    root.append(canvas);
    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'ylt-cr-btn';
    openBtn.textContent = '🍾 Or tap to pop the cork';
    if (opts.preview) openBtn.hidden = true;
    root.append(openBtn);
    container.append(root);

    const ctx = canvas.getContext('2d');
    let W = 380, H = 448, DPR = 2, raf = 0, alive = true, pointerDown = false, lastX = 0, lastY = 0;
    let lastFrame = performance.now(), previewTimer = 0, openedNotified = false, lastCreakStep = -1;
    let photoImgs = [], st = null, targets = [], parts = [], bits = [], foam = [], streams = [];

    const rnd = (() => { let a = 135792468; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; })();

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

    const photosReady = () => shared.bottle.ready && shared.cork.ready && shared.toast.ready;
    function bottleGeom() {
      const s = W / 380;
      const k = Math.max(W / PH.w, H / PH.h);
      const x = (W - PH.w * k) / 2;
      const y = (H - PH.h * k) * 0.44;
      return {
        s, k, x, y,
        mouthX: x + PH.mouthX * k,
        mouthY: y + PH.mouthY * k,
        corkX: x + PH.corkX * k,
        corkY: y + PH.corkY * k,
        corkW: PH.corkW * k,
        corkH: PH.corkH * k,
      };
    }

    /* ---- headline -> target sparkle points (sampled from real text so any headline reads crisply) ---- */
    function buildTargets() {
      const s = W / 380;
      const text = (cfg.headline || 'Congratulations!').trim() || 'Congratulations!';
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

    const NS = 6;
    function makeStreams() {
      const xs = [0.22, 0.78, 0.50, 0.14, 0.86, 0.36];
      return xs.map((x, k) => ({
        k, ax: lerp(x, 0.5, 0.25) * W, ay: H * (0.14 + rnd() * 0.14),
        launchAt: 0, burstAt: 0, done: false,
      }));
    }

    function scheduleStreams(t0) {
      streams.forEach((r, i) => {
        r.launchAt = t0 + 180 + i * 280;
        r.burstAt = r.launchAt + 520;
        r.done = false;
      });
    }

    function rebuild(keepProgress) {
      targets = buildTargets();
      parts = targets.map((t, i) => ({
        i, t, rk: i % NS, ph: rnd() * TAU, f: 1.4 + rnd() * 2.1, r: 0.9 + rnd() * 0.85,
        c: rnd() < 0.78 ? (rnd() < 0.55 ? 0 : 1) : 2 + ((rnd() * 3) | 0),
        x: 0, y: 0, vx: 0, vy: 0, state: 'wait', until: 0,
      }));
      streams = makeStreams();
      if (keepProgress && st && st.popped) {
        if (st.formed) parts.forEach((p) => { p.x = p.t.x; p.y = p.t.y; p.state = 'set'; });
        else { parts.forEach((p) => { p.state = 'wait'; }); scheduleStreams(st.now); }
      }
    }

    function burstBits(x, y, n, speed, life) {
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, sp = speed * (0.3 + rnd() * 0.9);
        if (bits.length > 650) bits.shift();
        bits.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 18,
          life: life * (0.6 + rnd() * 0.6), max: life,
          c: (rnd() * COLS.length) | 0, r: 0.75 + rnd() * 0.85,
        });
      }
    }

    function resetState(finished) {
      clearTimeout(previewTimer);
      openedNotified = false; bits = []; foam = []; lastCreakStep = -1;
      st = {
        u: finished ? 1 : 0, target: finished ? 1 : 0, auto: false, autoSpeed: 0.6,
        popped: !!finished, poppedAt: 0, toastStart: finished ? -1e9 : 1e12,
        formed: !!finished, formedAt: 0, reveal: finished ? 1 : 0,
        flash: 0, shake: 0, shimmer: 0, nextAmbient: 0, interacted: !!finished, now: 0,
        corkFly: null,
        bubbles: Array.from({ length: 28 }, () => ({
          x: 0.18 + rnd() * 0.64, y: 0.45 + rnd() * 0.55,
          r: 1.0 + rnd() * 2.0, spd: 0.045 + rnd() * 0.06, ph: rnd() * TAU,
        })),
        ripples: [], zoomPhoto: -1, photoRects: [],
      };
      rebuild(false);
      if (finished) parts.forEach((p) => { p.x = p.t.x; p.y = p.t.y; p.state = 'set'; });
      openBtn.hidden = !!(opts.preview || finished);
    }

    function triggerPop(now, instant) {
      if (!st || st.popped) return;
      st.popped = true; st.u = 1; st.target = 1; st.poppedAt = now;
      st.toastStart = instant || opts.reduce ? -1e9 : now + 380;
      openBtn.hidden = true;
      if (instant || opts.reduce) {
        parts.forEach((p) => { p.x = p.t.x; p.y = p.t.y; p.state = 'set'; });
        st.formed = true; st.formedAt = now - 3000; st.reveal = 1;
      } else {
        st.flash = 0.85; st.shake = 1;
        const B = bottleGeom();
        st.corkFly = {
          x: B.corkX + B.corkW * 0.5,
          y: B.corkY + B.corkH * 0.5 - 64 * B.k,
          vx: 78 * B.s, vy: -760 * B.s, rot: 0.06, vrot: 6.2, alpha: 1,
        };
        for (let i = 0; i < 40; i++) {
          const spread = (rnd() - 0.5) * 0.75;
          const sp = (190 + rnd() * 310) * B.s;
          foam.push({
            x: B.mouthX + (rnd() - 0.5) * 14 * B.s,
            y: B.mouthY,
            vx: Math.sin(spread) * sp,
            vy: -Math.cos(spread) * sp,
            r: (3 + rnd() * 8.5) * B.s,
            life: 0.75 + rnd() * 0.6,
            max: 1.35,
            warm: rnd() < 0.55,
          });
        }
        burstBits(B.mouthX, B.mouthY - 8 * B.s, 44, 185 * B.s, 1.2);
        scheduleStreams(now);
        if (!opts.preview) {
          SFX.ensure(); SFX.corkPop();
          if (navigator.vibrate) try { navigator.vibrate([25, 30, 55]); } catch (e) { /* ignore */ }
        }
      }
      if (!openedNotified) { openedNotified = true; if (opts.onOpen) opts.onOpen(); }
    }

    function nudge(by) {
      if (!st || st.popped) return;
      st.interacted = true;
      st.target = clamp(st.target + by, 0, 1);
      if (opts.reduce) st.u = st.target;
    }
    function startAuto(speed) {
      if (opts.reduce) { triggerPop(st.now, true); return; }
      st.interacted = true; st.auto = true; st.target = 1; st.autoSpeed = speed || 0.6;
    }
    function schedulePreviewReveal(delay) {
      clearTimeout(previewTimer);
      if (opts.reduce) { triggerPop(st.now, true); return; }
      previewTimer = setTimeout(() => { if (alive && st && !st.popped) startAuto(0.65); }, delay == null ? 1100 : delay);
    }

    /* ----------------------------- physics / state ----------------------------- */
    function tick(now, dt) {
      st.now = now;
      const B = bottleGeom(), s = B.s;
      if (!st.popped && st.u < st.target) {
        const v = clamp((st.target - st.u) * 6.5, 0.025, st.auto ? st.autoSpeed : 1.25);
        st.u = Math.min(st.target, st.u + v * dt);
        if (opts.reduce) st.u = st.target;
      }
      if (!st.popped) {
        const step = Math.floor(st.u * 14);
        if (step !== lastCreakStep) { if (lastCreakStep >= 0 && !opts.preview) SFX.creak(st.u); lastCreakStep = step; }
        if (st.u >= 0.992 && st.target >= 1) triggerPop(now, false);
      }
      st.flash = Math.max(0, st.flash - dt * 1.9);
      st.shake = Math.max(0, st.shake - dt * 2.2);

      if (st.corkFly && st.corkFly.alpha > 0) {
        st.corkFly.vy += 420 * s * dt;
        st.corkFly.x += st.corkFly.vx * dt;
        st.corkFly.y += st.corkFly.vy * dt;
        st.corkFly.rot += st.corkFly.vrot * dt;
        if (st.corkFly.y < -B.corkH) st.corkFly.alpha = 0;
      }

      for (let i = foam.length - 1; i >= 0; i--) {
        const f = foam[i]; f.life -= dt;
        if (f.life <= 0) { foam.splice(i, 1); continue; }
        const drag = Math.exp(-2.1 * dt);
        f.vx *= drag; f.vy = f.vy * drag + 165 * s * dt;
        f.x += f.vx * dt; f.y += f.vy * dt; f.r += 10 * s * dt;
      }

      if (st.popped && !st.formed) {
        streams.forEach((r) => {
          if (r.done || now < r.burstAt) return;
          r.done = true;
          if (!opts.preview) SFX.sparklePop(0.03);
          parts.forEach((p) => {
            if (p.rk !== r.k || p.state !== 'wait') return;
            const a = rnd() * TAU, sp = (65 + rnd() * 115) * s;
            p.x = r.ax; p.y = r.ay; p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
            p.state = 'spark'; p.until = now + 540 + rnd() * 440;
          });
          burstBits(r.ax, r.ay, 22, 120 * s, 1.05);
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

      const lastBurst = streams.length ? streams[streams.length - 1].burstAt : 0;
      if (st.popped && !st.formed && ((allSet && now > lastBurst) || now > lastBurst + 3800)) {
        st.formed = true; st.formedAt = now; st.shimmer = 1; st.nextAmbient = now + 1100;
        parts.forEach((p) => { if (p.state !== 'set') { p.state = 'set'; p.x = p.t.x; p.y = p.t.y; } });
        if (!opts.preview) SFX.formed();
      }

      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]; b.life -= dt;
        if (b.life <= 0) { bits.splice(i, 1); continue; }
        const k = Math.exp(-1.8 * dt); b.vx *= k; b.vy = b.vy * k + 48 * s * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      }

      if (st.formed) {
        st.shimmer = Math.max(0, st.shimmer - dt * 0.55);
        if (st.reveal < 1) st.reveal = Math.min(1, st.reveal + dt * (opts.reduce ? 4 : 0.76) * (now - st.formedAt > 300 || opts.reduce ? 1 : 0));
        if (!opts.reduce && now >= st.nextAmbient) {
          st.nextAmbient = now + 1500 + rnd() * 1600;
          const left = rnd() < 0.5;
          const x = (left ? 0.06 + rnd() * 0.18 : 0.76 + rnd() * 0.18) * W;
          const y = H * (0.22 + rnd() * 0.30);
          burstBits(x, y, 16, 75 * s, 1.1);
        }
      }
    }

    /* ----------------------------- fallback code-drawn bottle if images still loading ----------------------------- */
    function drawFallbackBottle(g, B) {
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#060c18'); sky.addColorStop(1, '#101d34');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      const cx = W / 2, my = H * 0.36;
      g.fillStyle = '#0e331f';
      g.beginPath(); g.moveTo(cx - 24 * B.s, my); g.lineTo(cx + 24 * B.s, my);
      g.quadraticCurveTo(cx + 28 * B.s, my + 120 * B.s, cx + 82 * B.s, H);
      g.lineTo(cx - 82 * B.s, H); g.quadraticCurveTo(cx - 28 * B.s, my + 120 * B.s, cx - 24 * B.s, my);
      g.closePath(); g.fill();
      g.fillStyle = '#d4a640';
      g.fillRect(cx - 25 * B.s, my + 24 * B.s, 50 * B.s, 84 * B.s);
    }

    /* ----------------------------- drawing ----------------------------- */
    function draw(now, dt) {
      const g = ctx, B = bottleGeom(), s = B.s;
      const toName = (cfg.to || '').trim(), fromName = (cfg.from || '').trim(), message = (cfg.message || '').trim();
      g.save(); g.scale(DPR, DPR); g.clearRect(0, 0, W, H);

      const usePhotos = photosReady();
      const toastMix = !st.popped ? 0 : easeInOut((now - st.toastStart) / 1350);

      // 1. BEFORE SCENE: Real chilled emerald champagne bottle + live rising cork
      if (toastMix < 1) {
        g.save();
        g.globalAlpha = 1 - toastMix * toastMix;
        const shakeX = st.shake > 0 && !opts.reduce ? Math.sin(now * 0.065) * 3.5 * s * st.shake : 0;
        const tremble = (!st.popped && st.u > 0.62 && !opts.reduce) ? Math.sin(now * 0.085) * 1.4 * s * ((st.u - 0.62) / 0.38) : 0;
        g.translate(shakeX + tremble, 0);

        if (usePhotos) {
          g.drawImage(shared.bottle.img, B.x, B.y, PH.w * B.k, PH.h * B.k);
        } else {
          drawFallbackBottle(g, B);
        }

        if (!st.popped && st.u > 0.08) {
          g.save(); g.globalCompositeOperation = 'lighter';
          const gl = g.createRadialGradient(B.mouthX, B.mouthY, 6 * s, B.mouthX, B.mouthY, 130 * s);
          gl.addColorStop(0, `rgba(255, 218, 120, ${0.06 + 0.32 * st.u * st.u})`);
          gl.addColorStop(1, 'rgba(255, 218, 120, 0)');
          g.fillStyle = gl; g.fillRect(0, 0, W, H);
          g.restore();
        }

        if (usePhotos && !st.popped) {
          g.save();
          g.beginPath(); g.rect(0, 0, W, B.mouthY + 1); g.clip();
          const liftPx = st.u * 64 * B.k;
          const twist = opts.reduce ? 0 : Math.sin(st.u * 13) * 0.045 * st.u;
          const cx = B.corkX + B.corkW * 0.5;
          const cy = B.corkY + B.corkH * 0.5 - liftPx;
          g.translate(cx, cy); g.rotate(twist);
          g.drawImage(shared.cork.img, -B.corkW * 0.5, -B.corkH * 0.5, B.corkW, B.corkH);
          g.restore();
        }

        foam.forEach((f) => {
          const a = clamp(f.life / f.max, 0, 1);
          const gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
          gr.addColorStop(0, f.warm ? `rgba(255, 240, 195, ${0.72 * a})` : `rgba(255, 252, 244, ${0.65 * a})`);
          gr.addColorStop(1, 'rgba(255, 232, 165, 0)');
          g.fillStyle = gr;
          g.beginPath(); g.arc(f.x, f.y, f.r, 0, TAU); g.fill();
        });
        g.restore();
      }

      // 2. AFTER SCENE: Clinking crystal champagne flutes & golden bokeh (with gentle Ken Burns)
      if (toastMix > 0) {
        g.save();
        g.globalAlpha = toastMix;
        if (shared.toast.ready) {
          const kb = opts.reduce ? 1 : clamp((now - st.toastStart) / 9500, 0, 1);
          const im = shared.toast.img, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
          const k = Math.max(W / iw, H / ih) * (1 + 0.038 * kb);
          const dw = iw * k, dh = ih * k;
          g.drawImage(im, (W - dw) / 2, (H - dh) * 0.58, dw, dh);
        } else {
          const bg = g.createLinearGradient(0, 0, 0, H);
          bg.addColorStop(0, '#060c18'); bg.addColorStop(1, '#2a2218');
          g.fillStyle = bg; g.fillRect(0, 0, W, H);
        }
        const tg = g.createLinearGradient(0, 0, 0, H * 0.30);
        tg.addColorStop(0, 'rgba(5, 9, 18, 0.72)');
        tg.addColorStop(0.55, 'rgba(5, 9, 18, 0.28)');
        tg.addColorStop(1, 'rgba(5, 9, 18, 0)');
        g.fillStyle = tg; g.fillRect(0, 0, W, H * 0.30);
        g.restore();
      }

      // 3. Flying popped cork spinning out of frame
      if (st.corkFly && st.corkFly.alpha > 0 && shared.cork.ready) {
        g.save();
        g.translate(st.corkFly.x, st.corkFly.y); g.rotate(st.corkFly.rot);
        g.drawImage(shared.cork.img, -B.corkW * 0.5, -B.corkH * 0.5, B.corkW, B.corkH);
        g.restore();
      }

      // 4. Calm rising champagne effervescence bubbles
      if (!opts.reduce && toastMix > 0.25) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        st.bubbles.forEach((b) => {
          b.y -= b.spd * dt;
          if (b.y < 0.24) { b.y = 0.98; b.x = 0.16 + rnd() * 0.68; }
          const bx = (b.x + Math.sin(now * 0.0014 + b.ph) * 0.012) * W;
          const a = toastMix * 0.34 * Math.sin(((b.y - 0.24) / 0.74) * Math.PI);
          if (a <= 0.01) return;
          g.strokeStyle = `rgba(255, 236, 175, ${a})`; g.lineWidth = 1;
          g.beginPath(); g.arc(bx, b.y * H, b.r * s, 0, TAU); g.stroke();
        });
        g.restore();
      }

      // 5. Rising golden sparkle streams + particle-formed headline
      g.save();
      g.globalCompositeOperation = 'lighter';
      if (st.popped && !st.formed) {
        streams.forEach((r) => {
          if (r.done || now < r.launchAt) return;
          const k = easeOut((now - r.launchAt) / (r.burstAt - r.launchAt));
          const x = lerp(B.mouthX, r.ax, k), y = lerp(B.mouthY, r.ay, k);
          const k2 = Math.max(0, k - 0.11);
          g.strokeStyle = 'rgba(255, 232, 155, 0.78)'; g.lineWidth = 1.7 * s; g.lineCap = 'round';
          g.beginPath(); g.moveTo(lerp(B.mouthX, r.ax, k2), lerp(B.mouthY, r.ay, k2)); g.lineTo(x, y); g.stroke();
          g.globalAlpha = 1; g.drawImage(sprites[1], x - 6 * s, y - 6 * s, 12 * s, 12 * s);
        });
      }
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

      // 6. Message card & optional tap-to-zoom Polaroids (with YLT.signOff & YLT.fillSignOff!)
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
        const cg = g.createLinearGradient(0, -cardH / 2, 0, cardH / 2);
        cg.addColorStop(0, 'rgba(10, 14, 28, 0.78)');
        cg.addColorStop(1, 'rgba(8, 10, 22, 0.84)');
        g.fillStyle = cg; g.beginPath(); g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16 * s); g.fill();
        g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(244, 204, 104, 0.58)'; g.lineWidth = 1.4;
        g.beginPath(); g.roundRect(-cardW / 2 + 6 * s, -cardH / 2 + 6 * s, cardW - 12 * s, cardH - 12 * s, 11 * s); g.stroke();
        g.textAlign = 'center';
        let ty = -cardH / 2 + 30 * s;
        if (toName) { g.fillStyle = '#ffe9a8'; g.font = `italic 700 ${fsT}px ${DISPLAY_FONT}`; g.fillText('Dear ' + toName + ',', 0, ty); ty += fsT * 1.55; }
        g.fillStyle = '#f4f2ea'; g.font = `500 ${msgFs}px ${BODY_FONT}`;
        lines.forEach((l) => { g.fillText(l, 0, ty); ty += lineH; });
        if (fromName) {
          const frFs = Math.max(10, Math.round(13.8 * s)); g.fillStyle = '#ffd76b';
          const signTxt = (YLT.signOff ? YLT.signOff(cfg.signoff, fromName) : 'With love from ' + fromName) + ' 🥂';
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
              else { g.fillStyle = '#222b3e'; g.fillRect(-iw / 2, -bh / 2 + pd, iw, iw); }
              g.restore(); g.restore();
              st.photoRects.push({ x: sp.x - bw / 2, y: sp.y - bh / 2, w: bw, h: bh, idx: i });
            });
          }
        }
      }

      // 7. Prompt before the first touch
      if (!st.popped) {
        const a = clamp(1 - st.u / 0.14, 0, 1) * (st.interacted ? 0 : 1);
        if (a > 0.02) {
          const pulse = opts.reduce ? 1 : 0.80 + 0.20 * Math.sin(now * 0.0038);
          g.save(); g.textAlign = 'center'; g.shadowColor = 'rgba(2, 6, 16, 0.9)'; g.shadowBlur = 14;
          g.fillStyle = `rgba(255, 242, 202, ${0.96 * a})`;
          g.font = `italic 700 ${Math.max(15, Math.round(25 * s))}px ${DISPLAY_FONT}`;
          g.fillText(toName ? 'Time to celebrate, ' + toName + '!' : 'Time to celebrate!', W / 2, H * 0.13);
          g.fillStyle = `rgba(232, 238, 255, ${0.90 * pulse * a})`;
          g.font = `600 ${Math.max(10, Math.round(13.2 * s))}px ${BODY_FONT}`;
          g.fillText('Push the cork up to pop the bottle', W / 2, H * 0.18);

          if (!opts.reduce) {
            const cy0 = B.corkY - 10 * s;
            const lift = ((now * 0.0012) % 1) * 18 * s;
            const ca = Math.sin(((now * 0.0012) % 1) * Math.PI) * 0.78 * a;
            g.strokeStyle = `rgba(255, 224, 138, ${ca})`; g.lineWidth = 2.2; g.lineCap = 'round';
            g.beginPath();
            g.moveTo(B.mouthX - 11 * s, cy0 - lift + 6 * s);
            g.lineTo(B.mouthX, cy0 - lift);
            g.lineTo(B.mouthX + 11 * s, cy0 - lift + 6 * s);
            g.stroke();
          }
          g.restore();
        }
      }

      // 8. Tap ripples & celebratory flash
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
      if (st.flash > 0.01) { g.fillStyle = `rgba(255, 246, 214, ${0.70 * st.flash})`; g.fillRect(0, 0, W, H); }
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
    function onDown(e) {
      if (opts.preview) return;
      SFX.ensure();
      const { x, y } = localXY(e);
      pointerDown = true; lastX = x; lastY = y;
      if (st.popped) {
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
      nudge(0.08);
    }
    function onMove(e) {
      if (!pointerDown || st.popped || opts.preview) return;
      const { x, y } = localXY(e);
      const dy = lastY - y;
      const dist = Math.hypot(x - lastX, y - lastY);
      lastX = x; lastY = y;
      let by = dist / (H * 1.1);
      if (dy > 0) by += dy / (H * 0.24);
      if (by > 0) nudge(by);
    }
    const onUp = () => { pointerDown = false; };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    openBtn.addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); startAuto(0.62); });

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
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive && st && !st.popped) rebuild(false); });
    if (opts.preview) schedulePreviewReveal(1100);
    lastFrame = performance.now();
    raf = requestAnimationFrame(frame);

    return {
      open: (instant) => { if (instant) triggerPop(st.now, true); else startAuto(0.62); },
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

  YLT.congratulations = { create };
})();
