/* Yule Love This: interactive "Thank You" card (fireflies in a jar).
 *
 * A glowing jar of fireflies sits on a stump in a dusky meadow. Drag the lid (or just tap) to lift it off: the
 * fireflies escape a few at a time, drift out across the night sky, then gather themselves into the words of the
 * headline, written in points of light. The message card fades in beneath, with optional tap-to-zoom polaroids.
 *
 * Everything is drawn in code on one canvas: no image files, no external requests, strict-CSP safe.
 * All user text is drawn with Canvas fillText (the headline is sampled from fillText, then flown to by fireflies).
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

  /* ---- Web Audio: a few soft bell notes, silent when the card's sound is muted ---- */
  const SFX = (function () {
    let ctx = null;
    const muted = () => !!(YLT.music && YLT.music.isMuted && YLT.music.isMuted());
    function ensure() {
      if (muted()) return null;
      try {
        if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC(); }
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
      } catch (e) { return null; }
    }
    function bell(freq, delay, dur, vol) {
      const c = ensure(); if (!c) return;
      const t = c.currentTime + delay;
      [[1, 1], [2.01, 0.28], [3.02, 0.08]].forEach(([m, a]) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.value = freq * m;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol * a, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
      });
    }
    const P = [659.25, 783.99, 987.77, 1174.66, 1318.51];
    return {
      ensure,
      nudge() { bell(P[(Math.random() * 3) | 0], 0, 0.5, 0.03); },
      release() { for (let i = 0; i < 6; i++) bell(P[(Math.random() * P.length) | 0], i * 0.16, 1.1, 0.035); },
      formed() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(f, i * 0.12, 1.6, 0.045)); },
      tap() { bell(P[(Math.random() * P.length) | 0], 0, 0.6, 0.035); },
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

  // one soft glow sprite, tinted yellow-green, shared by every firefly
  const glowSprite = (function () {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,215,1)'); gr.addColorStop(0.12, 'rgba(232,255,130,.9)');
    gr.addColorStop(0.4, 'rgba(160,235,70,.3)'); gr.addColorStop(1, 'rgba(110,200,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return c;
  })();

  /* =========================================================================
   * CREATE AN INTERACTIVE "THANK YOU" INSTANCE
   * ========================================================================= */
  function create(container, initialCfg, opts) {
    opts = Object.assign({ preview: false, reduce: false, onOpen: null }, opts || {});
    let cfg = Object.assign({ headline: 'Thank You!', to: '', from: '', message: '', photos: [], emoji: [] }, initialCfg);

    container.textContent = '';
    const root = document.createElement('div');
    root.className = 'ylt-ty-root';
    const canvas = document.createElement('canvas');
    canvas.className = 'ylt-ty-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    root.append(canvas);
    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'ylt-cr-btn';
    openBtn.textContent = '✨ Or tap to open the jar';
    if (opts.preview) openBtn.hidden = true;
    root.append(openBtn);
    container.append(root);

    const ctx = canvas.getContext('2d');
    let W = 380, H = 448, DPR = 2, raf = 0, alive = true, pointerDown = false, lastX = 0, lastY = 0, downOnJar = false;
    let lastFrame = performance.now(), previewTimer = 0, openedNotified = false;
    let photoImgs = [], st = null, targets = [], fireflies = [];

    // fixed scenery, seeded so frames are stable
    const rnd = (() => { let a = 987654321; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; })();
    const stars = Array.from({ length: 60 }, () => ({ x: rnd(), y: rnd() * 0.55, r: 0.5 + rnd() * 1.2, ph: rnd() * TAU }));
    const blades = Array.from({ length: 110 }, () => ({ x: rnd(), y: 0.885 + rnd() * 0.15, h: 0.05 + rnd() * 0.09, c: (rnd() * 3) | 0, ph: rnd() * TAU, lean: (rnd() - 0.5) * 0.04 }));
    const villageLights = Array.from({ length: 7 }, () => ({ x: 0.06 + rnd() * 0.3, y: 0.606 + rnd() * 0.022, ph: rnd() * TAU }));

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

    /* ---- geometry of the jar (all in canvas px) ---- */
    const jar = () => { const s = W / 380; return { s, cx: W * 0.5, base: H * 0.755, w: 88 * s, h: 112 * s, neckW: 56 * s, neckH: 14 * s }; };
    const jarPoint = (j, nx, ny) => ({ x: j.cx + nx * (j.w / 2 - 9 * j.s), y: j.base - 14 * j.s - (ny * 0.5 + 0.5) * (j.h - j.neckH - 46 * j.s) });

    /* ---- headline -> target points (sampled from real text so it always reads as the headline) ---- */
    function buildTargets() {
      const s = W / 380;
      const text = (cfg.headline || 'Thank You!').trim() || 'Thank You!';
      const off = document.createElement('canvas');
      off.width = Math.max(10, Math.round(W)); off.height = Math.max(10, Math.round(H * 0.22));
      const g = off.getContext('2d');
      let fs = Math.round(56 * s);
      let lines = [];
      for (; fs >= 20 * s; fs -= 2) {
        g.font = `italic 700 ${fs}px ${DISPLAY_FONT}`;
        lines = wrapLines(g, text, W * 0.86, 2);
        if (lines.every((l) => g.measureText(l).width <= W * 0.86) && lines.length * fs * 1.05 <= off.height * 0.96) break;
      }
      g.font = `italic 700 ${fs}px ${DISPLAY_FONT}`;
      g.textAlign = 'center'; g.fillStyle = '#fff';
      const lh = fs * 1.05, top = (off.height - lh * lines.length) / 2 + fs * 0.82;
      lines.forEach((l, i) => g.fillText(l, off.width / 2, top + i * lh));
      let data;
      try { data = g.getImageData(0, 0, off.width, off.height).data; } catch (e) { data = null; }
      const oy = H * 0.04;
      const pts = [];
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

    function makeFirefly(i, hasTarget, t) {
      const j = jar();
      return {
        i, t: hasTarget ? t : null, ph: rnd() * TAU, f: 1.4 + rnd() * 2.2, r: hasTarget ? 0.9 + rnd() * 0.9 : 1.6 + rnd() * 1.2,
        nx: rnd() * 2 - 1, ny: rnd() * 2 - 1, vx: (rnd() - 0.5) * 0.5, vy: (rnd() - 0.5) * 0.5,
        x: j.cx, y: j.base - 60 * j.s, vxp: 0, vyp: 0, th: rnd() * TAU, sp: (36 + rnd() * 34), state: 'jar',
        thr: 0.16 + 0.8 * rnd(), formDelay: rnd() * 1300, escapeAt: 0,
      };
    }

    function rebuild(keepProgress) {
      targets = buildTargets();
      const had = fireflies.length;
      fireflies = targets.map((t, i) => makeFirefly(i, true, t));
      for (let k = 0; k < 8; k++) { const m = makeFirefly(targets.length + k, false, null); m.state = 'fly'; m.x = rnd() * W; m.y = H * (0.3 + rnd() * 0.5); m.r = 1.4 + rnd() * 1.1; fireflies.push(m); }
      fireflies.forEach((f) => { if (f.state === 'jar') { const p = jarPoint(jar(), f.nx, f.ny); f.x = p.x; f.y = p.y; } });
      if (keepProgress && st && st.released) {
        fireflies.forEach((f) => { if (f.t && st.formed) { f.x = f.t.x; f.y = f.t.y; f.state = 'set'; } else if (f.state === 'jar') { f.state = 'fly'; f.x = rnd() * W; f.y = H * (0.15 + rnd() * 0.6); } });
      }
      return had;
    }

    function resetState(finished) {
      clearTimeout(previewTimer);
      openedNotified = false;
      st = { u: finished ? 1 : 0, target: finished ? 1 : 0, auto: false, released: !!finished, releasedAt: 0, formAt: 0, formed: !!finished, formedAt: 0, reveal: finished ? 1 : 0,
        wiggle: 0, interacted: !!finished, now: 0, zoomPhoto: -1, photoRects: [], ripples: [], jarFade: finished ? 1 : 0, shimmer: 0 };
      rebuild(false);
      if (finished) fireflies.forEach((f) => { if (f.t) { f.x = f.t.x; f.y = f.t.y; f.state = 'set'; } else { f.state = 'fly'; } });
      openBtn.hidden = !!(opts.preview || finished);
    }

    function release(now, instant) {
      if (st.released) return;
      st.released = true; st.u = 1; st.target = 1; st.releasedAt = now;
      openBtn.hidden = true;
      fireflies.forEach((f) => { if (f.state === 'jar') { f.escapeAt = now + rnd() * 1000; } });
      st.formAt = now + (opts.reduce || instant ? 0 : 3800);
      if (instant || opts.reduce) {
        fireflies.forEach((f) => { if (f.t) { f.x = f.t.x; f.y = f.t.y; f.state = 'set'; } else if (f.state === 'jar') { f.state = 'fly'; f.x = rnd() * W; f.y = H * 0.4; } });
        st.formed = true; st.formedAt = now - 3000; st.reveal = 1; st.jarFade = 1;
      }
      if (!opts.preview) { SFX.ensure(); if (!instant) SFX.release(); if (navigator.vibrate) try { navigator.vibrate([18, 30, 18]); } catch (e) { /* ignore */ } }
      if (!openedNotified) { openedNotified = true; if (opts.onOpen) opts.onOpen(); }
    }

    function nudge(by) {
      if (st.released) return;
      st.interacted = true; st.wiggle = 1;
      st.target = clamp(st.target + by, 0, 1);
      if (opts.reduce) st.u = st.target;
    }
    function startAuto(speed) {
      if (opts.reduce) { release(st.now, true); return; }
      st.interacted = true; st.auto = true; st.target = 1; st.autoSpeed = speed || 0.45;
    }
    function schedulePreviewReveal(delay) {
      clearTimeout(previewTimer);
      if (opts.reduce) { release(st.now, true); return; }
      previewTimer = setTimeout(() => { if (alive && st && !st.released) startAuto(0.6); }, delay == null ? 1100 : delay);
    }

    /* ----------------------------- physics / state ----------------------------- */
    function tick(now, dt) {
      st.now = now;
      const s = W / 380, j = jar();
      // lid progress follows the target
      if (!st.released && st.u < st.target) {
        const v = clamp((st.target - st.u) * 6, 0.02, st.auto ? st.autoSpeed : 1.1);
        st.u = Math.min(st.target, st.u + v * dt);
        if (opts.reduce) st.u = st.target;
      }
      st.wiggle = Math.max(0, st.wiggle - dt * 2.4);
      if (!st.released && st.u >= 0.985 && st.target >= 1) release(now, false);

      const neck = { x: j.cx, y: j.base - j.h - 16 * s };
      let allSet = true, anyTarget = false;
      fireflies.forEach((f) => {
        const blink = f.ph + now * 0.001 * f.f;
        if (f.state === 'jar') {
          if (st.released ? now >= f.escapeAt : st.u >= f.thr) { f.state = 'exit'; const p = jarPoint(j, f.nx, f.ny); f.x = p.x; f.y = p.y; f.vxp = 0; f.vyp = 0; return; }
          // drift about inside the glass
          f.nx += f.vx * dt * 0.5; f.ny += f.vy * dt * 0.5;
          if (f.nx > 1 || f.nx < -1) { f.vx = -f.vx; f.nx = clamp(f.nx, -1, 1); }
          if (f.ny > 1 || f.ny < -1) { f.vy = -f.vy; f.ny = clamp(f.ny, -1, 1); }
          f.vx += Math.sin(blink * 0.7) * dt * 0.3; f.vy += Math.cos(blink * 0.9) * dt * 0.3;
          f.vx = clamp(f.vx, -0.6, 0.6); f.vy = clamp(f.vy, -0.6, 0.6);
          const p = jarPoint(j, f.nx, f.ny); f.x = p.x; f.y = p.y;
          if (f.t) { allSet = false; anyTarget = true; }
          return;
        }
        if (f.state === 'exit') {
          const dx = neck.x - f.x, dy = neck.y - f.y, d = Math.hypot(dx, dy) || 1;
          f.x += (dx / d) * 120 * s * dt; f.y += (dy / d) * 120 * s * dt;
          if (d < 8 * s) { f.state = 'fly'; f.th = -Math.PI / 2 + (rnd() - 0.5) * 1.6; f.born = now; }
          if (f.t) { allSet = false; anyTarget = true; }
          return;
        }
        if (f.state === 'fly') {
          if (f.t && st.released && now >= st.formAt + f.formDelay) { f.state = 'form'; f.vxp = Math.cos(f.th) * f.sp * s; f.vyp = Math.sin(f.th) * f.sp * s; }
          else {
            if (!opts.reduce) {
              f.th += (Math.sin(blink * 0.8) * 1.5 + Math.cos(blink * 0.43) * 0.9) * dt;
              const up = f.born && now - f.born < 1400 ? 24 * s * (1 - (now - f.born) / 1400) : 0;
              f.x += Math.cos(f.th) * f.sp * s * dt; f.y += Math.sin(f.th) * f.sp * s * dt - up * dt;
              const m = 14 * s;
              if (f.x < m) f.th = lerp(f.th, 0, 0.06); if (f.x > W - m) f.th = lerp(f.th, Math.PI, 0.06);
              if (f.y < m) f.th = lerp(f.th, Math.PI / 2, 0.06); if (f.y > H * 0.82) f.th = lerp(f.th, -Math.PI / 2, 0.06);
            }
            if (f.t) { allSet = false; anyTarget = true; }
            return;
          }
        }
        if (f.state === 'form') {
          const dx = f.t.x - f.x, dy = f.t.y - f.y;
          f.vxp += dx * 22 * dt; f.vyp += dy * 22 * dt;
          const damp = Math.exp(-5.2 * dt); f.vxp *= damp; f.vyp *= damp;
          f.x += f.vxp * dt; f.y += f.vyp * dt;
          if (Math.hypot(dx, dy) < 0.9 * s && Math.hypot(f.vxp, f.vyp) < 10 * s) { f.state = 'set'; f.x = f.t.x; f.y = f.t.y; } else { allSet = false; }
          anyTarget = true;
          return;
        }
        if (f.state === 'set') anyTarget = true;
      });
      if (st.released && !st.formed && anyTarget && (allSet || now > st.formAt + 5200)) {
        st.formed = true; st.formedAt = now; st.shimmer = 1;
        fireflies.forEach((f) => { if (f.t && f.state !== 'set') { f.state = 'set'; f.x = f.t.x; f.y = f.t.y; } });
        if (!opts.preview) SFX.formed();
      }
      if (st.formed) {
        st.shimmer = Math.max(0, st.shimmer - dt * 0.6);
        if (st.reveal < 1) st.reveal = Math.min(1, st.reveal + dt * (opts.reduce ? 4 : 0.8) * (now - st.formedAt > 350 || opts.reduce ? 1 : 0));
        st.jarFade = Math.min(1, st.jarFade + dt * 1.1);
      }
    }

    /* ----------------------------- drawing ----------------------------- */
    function lidPose(j, u, wiggle, now) {
      const jx = j.cx, top = j.base - j.h - 2 * j.s;
      const A = { x: 0, y: 0, r: 0 }, B = { x: j.w * 0.18, y: -j.h * 0.42, r: -0.38 }, Cc = { x: j.w * 0.95, y: j.h - 10 * j.s, r: 0.14 };
      let p;
      if (u < 0.6) { const k = easeOut(u / 0.6); p = { x: lerp(A.x, B.x, k), y: lerp(A.y, B.y, k), r: lerp(A.r, B.r, k) }; }
      else { const k = easeInOut((u - 0.6) / 0.4); p = { x: lerp(B.x, Cc.x, k), y: lerp(B.y, Cc.y, k), r: lerp(B.r, Cc.r, k) }; }
      const wob = u < 0.05 ? Math.sin(now * 0.04) * 1.6 * wiggle * j.s : 0;
      return { x: jx + p.x + wob, y: top + p.y, r: p.r };
    }

    function drawJarBack(g, j, glowAmt, alpha) {
      g.save(); g.globalAlpha = alpha;
      // glow pooling inside and spilling onto the stump
      g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(j.cx, j.base - j.h * 0.45, 4, j.cx, j.base - j.h * 0.45, j.h * 1.05);
      gr.addColorStop(0, `rgba(190,255,90,${0.42 * glowAmt})`); gr.addColorStop(1, 'rgba(120,210,50,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(j.cx, j.base - j.h * 0.45, j.h * 1.05, 0, TAU); g.fill();
      g.restore();
    }
    function jarPath(g, j) {
      const x0 = j.cx, b = j.base, w2 = j.w / 2, n2 = j.neckW / 2, top = b - j.h, nk = top + j.neckH, sh = nk + 26 * j.s, r = 11 * j.s;
      g.beginPath();
      g.moveTo(x0 - n2, top); g.lineTo(x0 - n2, nk);
      g.bezierCurveTo(x0 - n2, nk + 14 * j.s, x0 - w2, sh - 14 * j.s, x0 - w2, sh);
      g.lineTo(x0 - w2, b - r); g.quadraticCurveTo(x0 - w2, b, x0 - w2 + r, b);
      g.lineTo(x0 + w2 - r, b); g.quadraticCurveTo(x0 + w2, b, x0 + w2, b - r);
      g.lineTo(x0 + w2, sh);
      g.bezierCurveTo(x0 + w2, sh - 14 * j.s, x0 + n2, nk + 14 * j.s, x0 + n2, nk);
      g.lineTo(x0 + n2, top); g.closePath();
    }
    function drawJarFront(g, j, alpha) {
      g.save(); g.globalAlpha = alpha;
      jarPath(g, j);
      const gl = g.createLinearGradient(j.cx - j.w / 2, 0, j.cx + j.w / 2, 0);
      gl.addColorStop(0, 'rgba(200,235,255,.22)'); gl.addColorStop(0.25, 'rgba(200,235,255,.05)'); gl.addColorStop(0.75, 'rgba(200,235,255,.04)'); gl.addColorStop(1, 'rgba(200,235,255,.2)');
      g.fillStyle = gl; g.fill();
      g.strokeStyle = 'rgba(215,240,255,.55)'; g.lineWidth = 1.4 * j.s; g.stroke();
      // highlights
      g.strokeStyle = 'rgba(255,255,255,.34)'; g.lineWidth = 3 * j.s; g.lineCap = 'round';
      g.beginPath(); g.moveTo(j.cx - j.w * 0.34, j.base - j.h * 0.68); g.lineTo(j.cx - j.w * 0.34, j.base - j.h * 0.22); g.stroke();
      g.lineWidth = 1.5 * j.s; g.beginPath(); g.moveTo(j.cx + j.w * 0.34, j.base - j.h * 0.55); g.lineTo(j.cx + j.w * 0.34, j.base - j.h * 0.4); g.stroke();
      // thread rings on the neck
      g.strokeStyle = 'rgba(215,240,255,.4)'; g.lineWidth = 1 * j.s;
      [0.28, 0.6].forEach((k) => { const y = j.base - j.h + j.neckH * k; g.beginPath(); g.moveTo(j.cx - j.neckW / 2, y); g.lineTo(j.cx + j.neckW / 2, y); g.stroke(); });
      g.restore();
    }
    function drawLid(g, j, pose, alpha) {
      g.save(); g.globalAlpha = alpha; g.translate(pose.x, pose.y); g.rotate(pose.r);
      const w = j.neckW + 12 * j.s, h = 14 * j.s;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, h + 1, w * 0.55, 3 * j.s, 0, 0, TAU); g.fill();
      const gr = g.createLinearGradient(-w / 2, 0, w / 2, 0);
      gr.addColorStop(0, '#8a6a2a'); gr.addColorStop(0.3, '#e0bd62'); gr.addColorStop(0.55, '#c9a24a'); gr.addColorStop(1, '#7a5a22');
      g.fillStyle = gr; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 3 * j.s); g.fill();
      g.strokeStyle = 'rgba(60,40,10,.5)'; g.lineWidth = 1; g.stroke();
      g.strokeStyle = 'rgba(255,240,180,.35)'; g.beginPath(); g.moveTo(-w / 2 + 3 * j.s, -h / 2 + 2.2 * j.s); g.lineTo(w / 2 - 3 * j.s, -h / 2 + 2.2 * j.s); g.stroke();
      g.strokeStyle = 'rgba(70,45,10,.35)';
      for (let i = -5; i <= 5; i++) { g.beginPath(); g.moveTo(i * w / 12, -h / 2 + 4 * j.s); g.lineTo(i * w / 12, h / 2 - 1.5 * j.s); g.stroke(); }
      g.restore();
    }
    function drawFirefly(g, x, y, r, bright, s, small) {
      const size = (small ? 4.8 + r * 3.6 : 8 + r * 7) * (small ? Math.max(s, 0.95) : s) * (0.6 + 0.6 * bright);
      g.globalAlpha = clamp(0.2 + 0.8 * bright, 0, 1);
      g.drawImage(glowSprite, x - size / 2, y - size / 2, size, size);
    }

    function draw(now, dt) {
      const g = ctx, s = W / 380, j = jar();
      const toName = (cfg.to || '').trim(), fromName = (cfg.from || '').trim();
      const message = (cfg.message || '').trim();
      g.save(); g.scale(DPR, DPR); g.clearRect(0, 0, W, H);

      // 1. dusk sky
      const sky = g.createLinearGradient(0, 0, 0, H * 0.66);
      sky.addColorStop(0, '#050a22'); sky.addColorStop(0.55, '#10285a'); sky.addColorStop(1, '#2f6b74');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      stars.forEach((q) => { g.fillStyle = `rgba(255,255,255,${0.35 + 0.4 * Math.sin(now * 0.0016 + q.ph)})`; g.beginPath(); g.arc(q.x * W, q.y * H, q.r * Math.max(0.8, s), 0, TAU); g.fill(); });
      // moon with halo
      const mx = W * 0.84, my = H * 0.1;
      g.save(); g.globalCompositeOperation = 'lighter';
      const mh = g.createRadialGradient(mx, my, 2, mx, my, 70 * s); mh.addColorStop(0, 'rgba(210,230,255,.45)'); mh.addColorStop(1, 'rgba(120,160,255,0)');
      g.fillStyle = mh; g.beginPath(); g.arc(mx, my, 70 * s, 0, TAU); g.fill(); g.restore();
      g.fillStyle = '#f3f6ff'; g.beginPath(); g.arc(mx, my, 13 * s, 0, TAU); g.fill();
      g.fillStyle = 'rgba(150,170,210,.35)'; g.beginPath(); g.arc(mx - 4 * s, my - 2 * s, 3 * s, 0, TAU); g.arc(mx + 4 * s, my + 4 * s, 2 * s, 0, TAU); g.fill();

      // 2. hills (far to near), with a few warm village lights
      g.fillStyle = '#12305a'; g.beginPath(); g.moveTo(0, H * 0.66);
      for (let x = 0; x < W + 8; x += 8) { const xx = Math.min(x, W); g.lineTo(xx, H * (0.6 + 0.02 * Math.sin(xx / W * 5 + 1) + 0.012 * Math.sin(xx / W * 13))); }
      g.lineTo(W, H * 0.7); g.lineTo(0, H * 0.7); g.closePath(); g.fill();
      villageLights.forEach((v) => { g.fillStyle = `rgba(255,205,120,${0.55 + 0.3 * Math.sin(now * 0.0012 + v.ph)})`; g.fillRect(v.x * W, v.y * H, 2 * s, 2 * s); });
      g.fillStyle = '#0b2447'; g.beginPath(); g.moveTo(0, H * 0.72);
      for (let x = 0; x < W + 8; x += 8) { const xx = Math.min(x, W); g.lineTo(xx, H * (0.655 + 0.025 * Math.sin(xx / W * 3.2 + 2.2) + 0.01 * Math.sin(xx / W * 11))); }
      g.lineTo(W, H * 0.8); g.lineTo(0, H * 0.8); g.closePath(); g.fill();
      // little tree silhouettes on the near hill
      g.fillStyle = '#081a38';
      [[0.08, 0.668, 1], [0.15, 0.676, 0.7], [0.9, 0.664, 1.1], [0.82, 0.672, 0.7], [0.96, 0.672, 0.8]].forEach(([x, y, k]) => { g.beginPath(); g.moveTo(x * W, y * H - 28 * s * k); g.lineTo(x * W - 9 * s * k, y * H); g.lineTo(x * W + 9 * s * k, y * H); g.closePath(); g.fill(); });
      // meadow
      const mg = g.createLinearGradient(0, H * 0.68, 0, H); mg.addColorStop(0, '#0f3a46'); mg.addColorStop(0.4, '#0a2a3a'); mg.addColorStop(1, '#051622');
      g.fillStyle = mg; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x < W + 8; x += 8) { const xx = Math.min(x, W); g.lineTo(xx, H * (0.7 + 0.008 * Math.sin(xx / W * 7 + 0.5))); }
      g.lineTo(W, H); g.closePath(); g.fill();

      // 3. stump + jar
      const stumpTop = j.base + 1 * s;
      g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(j.cx, stumpTop + 30 * s, j.w * 0.95, 8 * s, 0, 0, TAU); g.fill();
      const sg = g.createLinearGradient(j.cx - j.w * 0.8, 0, j.cx + j.w * 0.8, 0); sg.addColorStop(0, '#3a281a'); sg.addColorStop(0.35, '#6a4a2e'); sg.addColorStop(1, '#2e1f14');
      g.fillStyle = sg; g.beginPath(); g.moveTo(j.cx - j.w * 0.78, stumpTop); g.lineTo(j.cx - j.w * 0.84, stumpTop + 30 * s); g.quadraticCurveTo(j.cx, stumpTop + 38 * s, j.cx + j.w * 0.84, stumpTop + 30 * s); g.lineTo(j.cx + j.w * 0.78, stumpTop); g.closePath(); g.fill();
      g.fillStyle = '#8f6a44'; g.beginPath(); g.ellipse(j.cx, stumpTop, j.w * 0.78, 10 * s, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(70,45,25,.5)'; g.lineWidth = 1;
      [0.62, 0.4, 0.2].forEach((k) => { g.beginPath(); g.ellipse(j.cx, stumpTop, j.w * 0.78 * k, 10 * s * k, 0, 0, TAU); g.stroke(); });

      const jarAlpha = 1 - 0.78 * easeOut(st.jarFade);
      const inJar = fireflies.reduce((n, f) => n + (f.state === 'jar' ? 1 : 0), 0);
      const glowAmt = clamp(inJar / 40, 0, 1);
      drawJarBack(g, j, glowAmt, jarAlpha);
      // fireflies still inside the glass
      g.save(); g.globalCompositeOperation = 'lighter';
      fireflies.forEach((f) => { if (f.state !== 'jar') return; const b = Math.pow(Math.max(0, Math.sin(f.ph + now * 0.001 * f.f)), 2); g.save(); drawFirefly(g, f.x, f.y, f.r, 0.18 + 0.5 * b, s, true); g.restore(); });
      g.restore();
      drawJarFront(g, j, jarAlpha);
      const pose = lidPose(j, st.u, st.wiggle, now);
      drawLid(g, j, pose, 1 - 0.5 * easeOut(st.jarFade));

      // 4. foreground grass (sways a little)
      blades.forEach((b) => {
        const x = b.x * W, y = b.y * H, h = b.h * H, sway = (opts.reduce ? 0 : Math.sin(now * 0.0016 + b.ph + b.x * 6)) * 5 * s;
        g.strokeStyle = ['#06222a', '#0a3030', '#0f3d33'][b.c]; g.lineWidth = (1.6 + b.c * 0.5) * s; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + sway * 0.4 + b.lean * W, y - h * 0.55, x + sway + b.lean * W * 2, y - h); g.stroke();
      });

      // 5. escaped fireflies, drawn over everything
      g.save(); g.globalCompositeOperation = 'lighter';
      const glowBoost = 1 + 0.5 * st.shimmer;
      fireflies.forEach((f) => {
        if (f.state === 'jar') return;
        let b;
        if (f.state === 'set') b = 0.72 + 0.28 * Math.sin(f.ph + now * 0.0018 * f.f) + 0.25 * st.shimmer;
        else b = Math.pow(Math.max(0, Math.sin(f.ph + now * 0.001 * f.f * 1.6)), 2) * 0.85 + 0.15;
        g.save(); drawFirefly(g, f.x, f.y, f.r * (f.state === 'set' ? 1 : 1.15) * glowBoost, clamp(b, 0, 1.2), s, f.state === 'set'); g.restore();
      });
      g.restore();

      // 6. the message card (appears once the words are written)
      st.photoRects = [];
      if (st.formed && st.reveal > 0.01) {
        const ease = easeOut(clamp((st.reveal - 0.05) / 0.75, 0, 1));
        const hasPhotos = photoImgs.length > 0;
        const padX = Math.max(12, W * 0.06), cardW = W - padX * 2;
        const maxH = hasPhotos ? Math.min(H * 0.33, 152 * s) : Math.min(H * 0.4, 184 * s);
        const cardY = H * 0.27, innerW = cardW - 32 * s;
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
        const cg = g.createLinearGradient(0, -cardH / 2, 0, cardH / 2); cg.addColorStop(0, 'rgba(10,22,52,.9)'); cg.addColorStop(1, 'rgba(6,14,36,.92)');
        g.fillStyle = cg; g.beginPath(); g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16 * s); g.fill(); g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(205,255,120,.5)'; g.lineWidth = 1.4; g.beginPath(); g.roundRect(-cardW / 2 + 6 * s, -cardH / 2 + 6 * s, cardW - 12 * s, cardH - 12 * s, 11 * s); g.stroke();
        g.textAlign = 'center';
        let ty = -cardH / 2 + 30 * s;
        if (toName) { g.fillStyle = '#e8ffb0'; g.font = `italic 700 ${fsT}px ${DISPLAY_FONT}`; g.fillText('Dear ' + toName + ',', 0, ty); ty += fsT * 1.55; }
        g.fillStyle = '#e9f0ff'; g.font = `500 ${msgFs}px ${BODY_FONT}`;
        lines.forEach((l) => { g.fillText(l, 0, ty); ty += lineH; });
        if (fromName) {
          const frFs = Math.max(10, Math.round(13.8 * s)); g.fillStyle = '#d2ff7a'; g.font = `italic 700 ${frFs}px ${DISPLAY_FONT}`;
          YLT.fillSignOff(g, YLT.signOff(cfg.signoff, fromName) + ' ✨', 0, cardH / 2 - 14 * s, innerW, frFs, (px) => `italic 700 ${px}px ${DISPLAY_FONT}`);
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

      // 7. prompt before the first touch
      if (!st.released) {
        const a = clamp(1 - st.u / 0.12, 0, 1) * (st.interacted ? 0 : 1);
        if (a > 0.02) {
          const pulse = opts.reduce ? 1 : 0.8 + 0.2 * Math.sin(now * 0.0038);
          g.save(); g.textAlign = 'center'; g.shadowColor = 'rgba(0,6,24,.85)'; g.shadowBlur = 14;
          g.fillStyle = `rgba(240,255,215,${0.97 * a})`; g.font = `italic 700 ${Math.max(15, Math.round(25 * s))}px ${DISPLAY_FONT}`;
          g.fillText(toName ? 'A little light for ' + toName : 'A little light for you', W / 2, H * 0.2);
          g.fillStyle = `rgba(220,236,255,${0.92 * pulse * a})`; g.font = `600 ${Math.max(10, Math.round(13.2 * s))}px ${BODY_FONT}`;
          g.fillText('Drag the lid to let the fireflies out', W / 2, H * 0.255);
          g.restore();
        }
      }

      // 8. ripples on tap after the reveal
      if (st.ripples.length) {
        g.save(); g.globalCompositeOperation = 'lighter';
        st.ripples.forEach((rp) => { rp.r += 90 * dt * s; rp.a -= 0.85 * dt; if (rp.a <= 0) return; g.strokeStyle = `rgba(215,255,130,${rp.a})`; g.lineWidth = 2; g.beginPath(); g.arc(rp.x, rp.y, rp.r, 0, TAU); g.stroke(); });
        st.ripples = st.ripples.filter((rp) => rp.a > 0); g.restore();
      }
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
      if (st.released) {
        if (st.zoomPhoto >= 0) { st.zoomPhoto = -1; return; }
        const hit = st.photoRects.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
        if (hit) st.zoomPhoto = hit.idx;
        else {
          st.ripples.push({ x, y, r: 8, a: 0.8 }); SFX.tap();
          fireflies.forEach((f) => { if (!f.t && Math.hypot(f.x - x, f.y - y) < 90) { f.th = Math.atan2(f.y - y, f.x - x); } });
        }
        return;
      }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      nudge(0.1); SFX.nudge();
    }
    function onMove(e) {
      if (!pointerDown || st.released || opts.preview) return;
      const { x, y } = localXY(e);
      const d = Math.hypot(x - lastX, y - lastY);
      if (d > 0) nudge(d / (H * 0.3));
      lastX = x; lastY = y;
    }
    const onUp = () => { pointerDown = false; };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    openBtn.addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); startAuto(0.45); });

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
    // the display font may arrive after first paint: re-sample the headline once it has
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

  YLT.thankYou = { create };
})();
