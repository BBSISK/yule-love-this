/* Yule Love This: interactive "Home Stretch" card ("Great job, keep going, the end is in sight").
 *
 * A little walker in a red coat and bobble hat sets off along a winding snowy path at dusk. Each tap (or drag)
 * takes them further. Lanterns light up as they pass, signposts cheer them on ("Great job!", "Keep going!",
 * "Nearly there!") and the whole sky warms towards sunrise. At the finish arch, confetti bursts and the greeting
 * card (plus optional tap-to-zoom polaroids) arrives.
 *
 * Everything is drawn in code on one canvas: no image files, no external requests, strict-CSP safe.
 * All user text is drawn with Canvas fillText.
 */
(function () {
  const YLT = (window.YLT = window.YLT || {});

  const DISPLAY_FONT = '"YLT Display", Georgia, "Times New Roman", serif';
  const BODY_FONT = '"YLT Body", system-ui, -apple-system, sans-serif';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  /* ---- colour helpers: every world colour is a pair [night, dawn] mixed by how far along the walk is ---- */
  const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mixc = (pair, t, a) => {
    const A = rgb(pair[0]), B = rgb(pair[1]);
    const r = Math.round(lerp(A[0], B[0], t)), g = Math.round(lerp(A[1], B[1], t)), b = Math.round(lerp(A[2], B[2], t));
    return a == null ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
  };
  const C = {
    skyTop: ['#0f1a45', '#3f68b4'], skyMid: ['#2a2f6c', '#f1a98e'], skyLow: ['#6d4d8c', '#ffdca4'],
    mtnFar: ['#394585', '#8e92c6'], mtnNear: ['#4b5a98', '#a9a8d3'],
    hill: ['#6f82b4', '#ffe9d2'], ground: ['#9fb0d4', '#fff5e8'], groundLow: ['#c7d3ec', '#ffffff'],
    path: ['#d6def2', '#fffdf6'], pathEdge: ['#6a78a6', '#d8b9a8'],
    pine: ['#1d3f58', '#2f7a5a'], pineSnow: ['#9db0d3', '#ffffff'],
  };

  /* ---- Web Audio: tiny, optional, and silent when the card's sound is muted ---- */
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
    function tone(freq, delay, dur, vol, type) {
      const c = ensure(); if (!c) return;
      const t = c.currentTime + delay;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
    }
    return {
      ensure,
      step() { tone(180 + Math.random() * 40, 0, 0.07, 0.025, 'triangle'); },
      chime(i) { const n = [523.25, 659.25, 783.99, 1046.5][i % 4]; tone(n, 0, 0.7, 0.06); tone(n * 2, 0.02, 0.5, 0.02); },
      fanfare() { [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => { tone(f, i * 0.11, 0.9, 0.06); tone(f / 2, i * 0.11, 0.9, 0.025, 'triangle'); }); },
      pop() { tone(880 + Math.random() * 400, 0, 0.16, 0.04, 'triangle'); },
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

  /* ---- the route (normalised x, y of the canvas); Catmull-Rom smoothed into a polyline ---- */
  const WAYPOINTS = [[0.12, 1.03], [0.32, 0.975], [0.66, 0.93], [0.70, 0.855], [0.40, 0.80], [0.28, 0.752], [0.42, 0.712], [0.60, 0.688]];
  const SIGNS = [{ t: 0.1, text: 'Great job!', side: -1, fixed: [0.2, 0.925] }, { t: 0.45, text: 'Keep going!', side: 1 }, { t: 0.8, text: 'Nearly there!', side: -1 }];
  const LANTERNS = [0.07, 0.27, 0.4, 0.62, 0.72, 0.88, 0.96];
  const CONFETTI = ['#e63946', '#ffd166', '#2a9d8f', '#ffffff', '#4cc9f0', '#f78fb3', '#8ac926'];

  function buildPath(W, H) {
    const pts = [];
    const n = WAYPOINTS.length;
    for (let i = 0; i < n - 1; i++) {
      const p0 = WAYPOINTS[Math.max(i - 1, 0)], p1 = WAYPOINTS[i], p2 = WAYPOINTS[i + 1], p3 = WAYPOINTS[Math.min(i + 2, n - 1)];
      for (let k = 0; k < 24; k++) {
        const t = k / 24, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        pts.push({ x: f(p0[0], p1[0], p2[0], p3[0]) * W, y: f(p0[1], p1[1], p2[1], p3[1]) * H });
      }
    }
    const last = WAYPOINTS[n - 1];
    pts.push({ x: last[0] * W, y: last[1] * H });
    const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const total = len[len.length - 1];
    let start = 0;
    for (let i = 0; i < pts.length; i++) { if (pts[i].y <= H * 0.965) { start = len[i] / total; break; } }
    return { pts, len, total, start };
  }
  function pathAt(path, t) {
    const target = clamp(t, 0, 1) * path.total;
    let i = 1;
    while (i < path.len.length - 1 && path.len[i] < target) i++;
    const a = path.pts[i - 1], b = path.pts[i];
    const seg = Math.max(0.0001, path.len[i] - path.len[i - 1]);
    const u = clamp((target - path.len[i - 1]) / seg, 0, 1);
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), dx: dx / d, dy: dy / d };
  }

  /* =========================================================================
   * CREATE AN INTERACTIVE "HOME STRETCH" INSTANCE
   * ========================================================================= */
  function create(container, initialCfg, opts) {
    opts = Object.assign({ preview: false, reduce: false, onOpen: null }, opts || {});
    let cfg = Object.assign({ headline: 'Great Job!', to: '', from: '', message: '', photos: [], emoji: [] }, initialCfg);

    container.textContent = '';
    const root = document.createElement('div');
    root.className = 'ylt-hs-root';
    const canvas = document.createElement('canvas');
    canvas.className = 'ylt-hs-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    root.append(canvas);

    const walkBtn = document.createElement('button');
    walkBtn.type = 'button';
    walkBtn.className = 'ylt-cr-btn';
    walkBtn.textContent = '🏁 Or tap to walk all the way';
    if (opts.preview) walkBtn.hidden = true;
    root.append(walkBtn);
    container.append(root);

    const ctx = canvas.getContext('2d');
    let W = 380, H = 448, DPR = 2, raf = 0, alive = true, pointerDown = false, lastX = 0;
    let lastFrame = performance.now(), previewTimer = 0, openedNotified = false;
    let path = buildPath(W, H);
    let photoImgs = [];
    let st = null;

    // fixed random scenery, made once so frames are stable
    const rnd = (() => { let a = 1234567; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; })();
    const stars = Array.from({ length: 46 }, () => ({ x: rnd(), y: rnd() * 0.5, r: 0.6 + rnd() * 1.3, ph: rnd() * TAU }));
    const ridge = Array.from({ length: 14 }, (_, i) => ({ x: i / 13, h: 0.04 + rnd() * 0.075 }));
    const TREES = [[0.05, 0.9, 1], [0.1, 0.8, 0.9], [0.93, 0.82, 1], [0.87, 0.73, 0.8], [0.96, 0.95, 1.1], [0.2, 0.69, 0.55], [0.31, 0.675, 0.5], [0.73, 0.668, 0.52], [0.03, 0.72, 0.75], [0.46, 0.67, 0.42]];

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

    function resetState(finished) {
      clearTimeout(previewTimer);
      openedNotified = false;
      st = {
        pos: finished ? 1 : 0, target: finished ? 1 : 0, speed: 0.3, auto: false,
        done: !!finished, reveal: finished ? 1 : 0, doneAt: 0,
        phase: 0, moving: false, interacted: !!finished, lastMove: 0,
        signPop: SIGNS.map(() => 0), signHit: SIGNS.map(() => !!finished), lampHit: LANTERNS.map(() => finished ? 1 : 0),
        confetti: [], flakes: Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 0.8 + Math.random() * 1.8, v: 0.02 + Math.random() * 0.045, ph: Math.random() * TAU })),
        ripples: [], zoomPhoto: -1, photoRects: [], tapGlow: 0,
      };
      walkBtn.hidden = !!(opts.preview || finished);
    }

    function burst(x, y, n, power) {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.5, v = (0.45 + Math.random() * 0.75) * power;
        st.confetti.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 9, c: CONFETTI[(Math.random() * CONFETTI.length) | 0], w: 4 + Math.random() * 5, h: 2.5 + Math.random() * 3, life: 1 });
      }
    }

    function arrive(instant) {
      if (st.done) return;
      st.done = true; st.pos = 1; st.target = 1; st.doneAt = performance.now();
      walkBtn.hidden = true;
      if (instant || opts.reduce) st.reveal = 1;
      else {
        const a = P(1);
        const s = W / 380;
        burst(a.x, a.y - 34 * s, 70, 330 * s); burst(a.x - 30 * s, a.y - 20 * s, 30, 260 * s); burst(a.x + 30 * s, a.y - 20 * s, 30, 260 * s);
      }
      if (!opts.preview) {
        SFX.ensure(); if (!instant) SFX.fanfare();
        if (navigator.vibrate) try { navigator.vibrate([25, 40, 25]); } catch (e) { /* ignore */ }
      }
      if (!openedNotified) { openedNotified = true; if (opts.onOpen) opts.onOpen(); }
    }

    function nudge(by) {
      if (st.done) return;
      st.interacted = true;
      st.target = clamp(st.target + by, 0, 1);
      st.tapGlow = 1;
      if (opts.reduce) st.pos = st.target;
    }

    function startAuto(speed) {
      if (opts.reduce) { arrive(true); return; }
      st.interacted = true; st.auto = true; st.target = 1; st.speed = speed || 0.2;
    }

    function schedulePreviewReveal(delay) {
      clearTimeout(previewTimer);
      if (opts.reduce) { arrive(true); return; }
      previewTimer = setTimeout(() => { if (alive && st && !st.done) startAuto(0.3); }, delay == null ? 1100 : delay);
    }

    /* ----------------------------- drawing helpers ----------------------------- */
    const P = (q) => pathAt(path, path.start + (1 - path.start) * clamp(q, 0, 1));
    function persp(y) { return lerp(0.62, 1.25, clamp((y / H - 0.69) / 0.38, 0, 1)); }

    function drawPine(g, x, y, k, t, lit) {
      g.save(); g.translate(x, y); g.scale(k, k);
      g.fillStyle = '#4a3326'; g.fillRect(-2.5, -6, 5, 7);
      const col = mixc(C.pine, t), sn = mixc(C.pineSnow, t);
      [[0, 38, 17], [-4, 28, 14], [-8, 18, 11]].forEach(([dy, w, h], i) => {
        const yy = -6 - i * 14;
        g.fillStyle = col; g.beginPath(); g.moveTo(0, yy - 22); g.lineTo(-w / 2, yy); g.lineTo(w / 2, yy); g.closePath(); g.fill();
        g.fillStyle = sn; g.beginPath(); g.moveTo(0, yy - 22); g.lineTo(-w * 0.2, yy - 12); g.quadraticCurveTo(0, yy - 9, w * 0.22, yy - 12); g.closePath(); g.fill();
      });
      if (lit > 0.02) {
        const cols = ['#ffd166', '#ff6b6b', '#7bdff2'];
        for (let i = 0; i < 6; i++) { g.fillStyle = cols[i % 3]; g.globalAlpha = lit * (0.55 + 0.45 * Math.sin(performance.now() * 0.004 + i * 1.7)); g.beginPath(); g.arc(-10 + (i * 7) % 20, -10 - ((i * 11) % 38), 1.6, 0, TAU); g.fill(); }
        g.globalAlpha = 1;
      }
      g.restore();
    }

    function drawCabin(g, x, y, k, t, now) {
      g.save(); g.translate(x, y); g.scale(k, k);
      const glow = 0.4 + 0.6 * smooth(t * 1.2);
      g.fillStyle = 'rgba(20,12,16,.25)'; g.beginPath(); g.ellipse(0, 1, 38, 6, 0, 0, TAU); g.fill();
      g.fillStyle = '#7a4a2e'; g.fillRect(-28, -34, 56, 34);
      g.fillStyle = '#5d3822'; for (let i = 1; i < 5; i++) g.fillRect(-28, -34 + i * 7, 56, 1.2);
      // chimney + smoke
      g.fillStyle = '#6a6f80'; g.fillRect(12, -58, 9, 18);
      for (let i = 0; i < 4; i++) {
        const u = ((now * 0.0004) + i * 0.25) % 1;
        g.fillStyle = `rgba(235,238,248,${0.5 * (1 - u)})`; g.beginPath(); g.arc(16 + Math.sin(u * 6 + i) * 4 + u * 10, -62 - u * 30, 3 + u * 6, 0, TAU); g.fill();
      }
      // roof with snow
      g.fillStyle = '#3a2430'; g.beginPath(); g.moveTo(-34, -33); g.lineTo(0, -60); g.lineTo(34, -33); g.closePath(); g.fill();
      g.fillStyle = '#f5f8ff'; g.beginPath(); g.moveTo(-36, -32); g.lineTo(0, -62); g.lineTo(36, -32); g.lineTo(31, -32); g.lineTo(0, -55); g.lineTo(-31, -32); g.closePath(); g.fill();
      // door + windows
      g.fillStyle = '#7a1f2b'; g.fillRect(-6, -22, 12, 22);
      [[-22, -26], [11, -26]].forEach(([wx, wy]) => {
        const gr = g.createRadialGradient(wx + 5, wy + 5, 1, wx + 5, wy + 5, 24);
        g.save(); g.globalCompositeOperation = 'lighter'; gr.addColorStop(0, `rgba(255,190,90,${0.55 * glow})`); gr.addColorStop(1, 'rgba(255,190,90,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(wx + 5, wy + 5, 24, 0, TAU); g.fill(); g.restore();
        g.fillStyle = `rgb(255,${Math.round(180 + 30 * glow)},${Math.round(90 + 20 * glow)})`; g.fillRect(wx, wy, 10, 10);
        g.fillStyle = 'rgba(80,40,20,.7)'; g.fillRect(wx + 4.4, wy, 1.2, 10); g.fillRect(wx, wy + 4.4, 10, 1.2);
      });
      g.restore();
    }

    function drawWalker(g, x, y, sc, face, now) {
      g.save(); g.translate(x, y); g.scale(sc * face, sc);
      const moving = st.moving;
      const ph = st.phase;
      const bob = moving ? Math.abs(Math.sin(ph)) * 2.4 : Math.sin(now * 0.003) * 0.5;
      const sw = moving ? Math.sin(ph) * 5.5 : 0;
      g.fillStyle = 'rgba(25,30,70,.28)'; g.beginPath(); g.ellipse(0, 0.5, 10, 3.2, 0, 0, TAU); g.fill();
      // legs + boots
      g.lineCap = 'round'; g.strokeStyle = '#2c3556'; g.lineWidth = 3.6;
      g.beginPath(); g.moveTo(-2.6, -11); g.lineTo(-2.6 + sw, -1.5); g.moveTo(2.6, -11); g.lineTo(2.6 - sw, -1.5); g.stroke();
      g.fillStyle = '#4a2b22'; g.beginPath(); g.ellipse(-2.6 + sw + 1, -0.8, 3.4, 1.9, 0, 0, TAU); g.ellipse(2.6 - sw + 1, -0.8, 3.4, 1.9, 0, 0, TAU); g.fill();
      // back arm
      g.strokeStyle = '#a82a33'; g.lineWidth = 3.2; g.beginPath(); g.moveTo(-4, -25 - bob); g.lineTo(-6.5 - sw * 0.5, -16 - bob); g.stroke();
      // coat
      g.fillStyle = '#d23a42'; g.beginPath(); g.roundRect(-7.4, -29 - bob, 14.8, 20, 5); g.fill();
      g.fillStyle = '#f4d27a'; g.fillRect(-7.4, -16 - bob, 14.8, 2);
      // front arm
      g.strokeStyle = '#d23a42'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(4, -25 - bob); g.lineTo(6.5 + sw * 0.5, -16 - bob); g.stroke();
      g.fillStyle = '#f6c9a2'; g.beginPath(); g.arc(6.5 + sw * 0.5, -15 - bob, 1.9, 0, TAU); g.fill();
      // scarf + tail
      g.fillStyle = '#f7f3e6'; g.beginPath(); g.roundRect(-6.2, -31 - bob, 12.4, 4.4, 2); g.fill();
      const fl = moving ? Math.sin(now * 0.012) * 2 : Math.sin(now * 0.004);
      g.beginPath(); g.moveTo(-5, -29 - bob); g.quadraticCurveTo(-11, -27 - bob + fl, -13, -21 - bob + fl); g.lineTo(-9.5, -22 - bob + fl); g.quadraticCurveTo(-8, -26 - bob, -3, -27 - bob); g.closePath(); g.fill();
      // head + hat
      g.fillStyle = '#f6c9a2'; g.beginPath(); g.arc(0, -36.5 - bob, 6.2, 0, TAU); g.fill();
      g.fillStyle = '#2f7d56'; g.beginPath(); g.arc(0, -38.5 - bob, 6.6, Math.PI, TAU); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(-6.9, -39 - bob, 13.8, 3.4, 1.6); g.fill();
      g.beginPath(); g.arc(0, -46 - bob, 2.8, 0, TAU); g.fill();
      g.fillStyle = '#3a2a2a'; g.beginPath(); g.arc(2.6, -36 - bob, 0.9, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,120,120,.55)'; g.beginPath(); g.arc(3.2, -33.8 - bob, 1.3, 0, TAU); g.fill();
      g.restore();
    }

    function drawLantern(g, x, y, k, lit, now, dim) {
      g.save(); g.translate(x, y); g.scale(k, k);
      g.strokeStyle = '#2a2433'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -30); g.stroke();
      g.fillStyle = '#2a2433'; g.beginPath(); g.roundRect(-4.5, -39, 9, 3, 1); g.fill();
      g.fillStyle = lit > 0.05 ? `rgb(255,${Math.round(200 + 30 * lit)},${Math.round(110 + 40 * lit)})` : '#6b7090';
      g.beginPath(); g.roundRect(-3.6, -36, 7.2, 9, 2); g.fill();
      if (lit > 0.02) {
        const fl = 0.9 + 0.1 * Math.sin(now * 0.01 + x);
        g.save(); g.globalCompositeOperation = 'lighter';
        const gr = g.createRadialGradient(0, -32, 1, 0, -32, 26);
        gr.addColorStop(0, `rgba(255,205,120,${0.7 * lit * fl * (1 - 0.7 * dim)})`); gr.addColorStop(1, 'rgba(255,190,100,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(0, -32, 26, 0, TAU); g.fill();
        const pool = g.createRadialGradient(0, 2, 1, 0, 2, 30);
        pool.addColorStop(0, `rgba(255,205,130,${0.26 * lit * (1 - 0.8 * dim)})`); pool.addColorStop(1, 'rgba(255,205,130,0)');
        g.save(); g.scale(1, 0.32); g.fillStyle = pool; g.beginPath(); g.arc(0, 6, 30, 0, TAU); g.fill(); g.restore();
        g.restore();
      }
      g.restore();
    }

    function drawSign(g, x, y, k, text, pop, passed) {
      g.save(); g.translate(x, y); g.scale(k * (1 + 0.18 * pop), k * (1 + 0.18 * pop));
      g.fillStyle = '#5a3a24'; g.fillRect(-1.6, -28, 3.2, 28);
      const fs = 10.5; g.font = `700 ${fs}px ${DISPLAY_FONT}`;
      const w = g.measureText(text).width + 14;
      g.fillStyle = 'rgba(25,20,30,.25)'; g.beginPath(); g.roundRect(-w / 2 + 1.5, -42 + 2, w, 17, 3); g.fill();
      g.fillStyle = passed ? '#c98a4b' : '#a06a3c'; g.beginPath(); g.roundRect(-w / 2, -42, w, 17, 3); g.fill();
      g.strokeStyle = 'rgba(70,40,20,.55)'; g.lineWidth = 1; g.stroke();
      g.fillStyle = '#fff6df'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, 0, -33.5);
      g.textBaseline = 'alphabetic';
      g.restore();
    }

    function drawArch(g, x, y, s, t, now, glow) {
      const aw = 62 * s, ah = 60 * s, pw = 7 * s;
      g.save(); g.translate(x, y);
      if (glow > 0.01) {
        g.save(); g.globalCompositeOperation = 'lighter';
        const gr = g.createRadialGradient(0, -ah * 0.55, 4, 0, -ah * 0.55, aw * 1.6);
        gr.addColorStop(0, `rgba(255,222,140,${0.6 * glow})`); gr.addColorStop(1, 'rgba(255,200,120,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(0, -ah * 0.55, aw * 1.6, 0, TAU); g.fill(); g.restore();
      }
      g.fillStyle = 'rgba(25,20,50,.25)'; g.beginPath(); g.ellipse(0, 1, aw * 0.65, 4 * s, 0, 0, TAU); g.fill();
      // candy-stripe posts
      [-aw / 2, aw / 2 - pw].forEach((px) => {
        g.save(); g.beginPath(); g.rect(px, -ah, pw, ah); g.clip();
        g.fillStyle = '#ffffff'; g.fillRect(px, -ah, pw, ah);
        g.fillStyle = '#d62839';
        for (let i = -2; i < 12; i++) { g.beginPath(); g.moveTo(px, -ah + i * 9 * s); g.lineTo(px + pw, -ah + i * 9 * s - 6 * s); g.lineTo(px + pw, -ah + i * 9 * s - 1 * s); g.lineTo(px, -ah + i * 9 * s + 5 * s); g.closePath(); g.fill(); }
        g.restore();
      });
      // banner
      const bh = 15 * s, bw = aw + 14 * s;
      g.fillStyle = '#1f6f4a'; g.beginPath(); g.roundRect(-bw / 2, -ah - 2 * s, bw, bh, 3 * s); g.fill();
      g.strokeStyle = '#ffd166'; g.lineWidth = 1.4; g.stroke();
      g.fillStyle = '#fff4cf'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `800 ${Math.max(8, Math.round(9.5 * s))}px ${BODY_FONT}`;
      g.fillText('FINISH', 0, -ah - 2 * s + bh / 2 + 0.5);
      g.textBaseline = 'alphabetic';
      // chequered strip
      const cw = 5 * s;
      for (let i = 0; i < Math.floor(bw / cw); i++) { g.fillStyle = i % 2 ? '#ffffff' : '#222436'; g.fillRect(-bw / 2 + i * cw, -ah + bh - 2 * s, cw, 4 * s); }
      // bunting
      [-1, 1].forEach((side) => {
        const x0 = side * bw * 0.5, x1 = side * (bw * 0.5 + 40 * s), y0 = -ah + 2 * s, y1 = -ah + 22 * s;
        g.strokeStyle = 'rgba(40,30,40,.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, y0 + 16 * s, x1, y1); g.stroke();
        g.strokeStyle = '#4a3326'; g.lineWidth = 2; g.beginPath(); g.moveTo(x1, y1 + 14 * s); g.lineTo(x1, y1 - 2 * s); g.stroke();
        for (let i = 1; i <= 4; i++) {
          const u = i / 5, px = lerp(x0, x1, u), py = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * (y0 + 16 * s) + u * u * y1;
          const fl = opts.reduce ? 0 : Math.sin(now * 0.006 + i * 1.3 + side) * 1.2 * s;
          g.fillStyle = ['#d62839', '#ffd166', '#2a9d8f', '#ffffff'][i % 4];
          g.beginPath(); g.moveTo(px - 3.4 * s, py); g.lineTo(px + 3.4 * s, py); g.lineTo(px + fl, py + 8 * s); g.closePath(); g.fill();
        }
      });
      g.restore();
    }

    function drawTrail(g, upTo) {
      const step = 0.017;
      for (let t = 0.02, i = 0; t < upTo - 0.012; t += step, i++) {
        const a = P(t);
        const nx = -a.dy, ny = a.dx, side = i % 2 ? 1 : -1, k = persp(a.y);
        g.fillStyle = mixc(C.pathEdge, st ? smooth(st.pos) : 0, 0.28);
        g.beginPath(); g.ellipse(a.x + nx * side * 3.2 * k * (W / 380), a.y + ny * side * 3.2 * k * (W / 380), 2.1 * k * (W / 380), 1.3 * k * (W / 380), Math.atan2(a.dy, a.dx), 0, TAU); g.fill();
      }
    }

    /* ----------------------------- the whole frame ----------------------------- */
    function drawFrame(now, dt) {
      const g = ctx;
      const s = W / 380;
      const t = smooth(st.pos);                      // how far along the dawn we are
      const toName = (cfg.to || '').trim(), fromName = (cfg.from || '').trim();
      const headline = (cfg.headline || 'Great Job!').trim(), message = (cfg.message || '').trim();

      g.save();
      g.scale(DPR, DPR);
      g.clearRect(0, 0, W, H);

      // 1. sky: night to sunrise
      const sky = g.createLinearGradient(0, 0, 0, H * 0.66);
      sky.addColorStop(0, mixc(C.skyTop, t)); sky.addColorStop(0.62, mixc(C.skyMid, t)); sky.addColorStop(1, mixc(C.skyLow, t));
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      // stars fade out
      const starA = clamp(1 - t * 1.5, 0, 1);
      if (starA > 0.02) stars.forEach((q) => { g.fillStyle = `rgba(255,255,255,${starA * (0.45 + 0.4 * Math.sin(now * 0.002 + q.ph))})`; g.beginPath(); g.arc(q.x * W, q.y * H, q.r * Math.max(0.8, s), 0, TAU); g.fill(); });
      // sun rising behind the far hills
      const sunX = W * 0.6, sunY = H * (0.67 - 0.2 * t), sunR = 25 * s;
      g.save(); g.globalCompositeOperation = 'lighter';
      const halo = g.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, W * 0.62);
      halo.addColorStop(0, `rgba(255,214,140,${0.16 + 0.72 * t})`); halo.addColorStop(1, 'rgba(255,170,120,0)');
      g.fillStyle = halo; g.fillRect(0, 0, W, H); g.restore();
      g.fillStyle = `rgba(255,240,200,${0.15 + 0.85 * t})`; g.beginPath(); g.arc(sunX, sunY, sunR, 0, TAU); g.fill();

      // 2. far mountains
      g.fillStyle = mixc(C.mtnFar, t);
      g.beginPath(); g.moveTo(0, H * 0.7);
      ridge.forEach((r, i) => { const x = r.x * W; g.lineTo(x, H * (0.6 - r.h)); g.lineTo(x + W * 0.035, H * (0.6 - r.h * 0.55)); });
      g.lineTo(W, H * 0.7); g.closePath(); g.fill();
      g.fillStyle = mixc(C.mtnNear, t);
      g.beginPath(); g.moveTo(0, H * 0.7); g.lineTo(0, H * 0.63);
      for (let i = 0; i <= 12; i++) { const x = (i / 12) * W; g.lineTo(x, H * (0.625 - 0.022 * Math.sin(i * 1.9 + 0.6) - 0.015 * Math.sin(i * 0.7))); }
      g.lineTo(W, H * 0.7); g.closePath(); g.fill();

      // 3. snowy ground with a bump for the cabin hill
      const gy = (x) => H * (0.668 - 0.03 * Math.exp(-Math.pow((x / W - 0.83) / 0.17, 2)) + 0.006 * Math.sin((x / W) * 9));
      const gg = g.createLinearGradient(0, H * 0.62, 0, H);
      gg.addColorStop(0, mixc(C.hill, t)); gg.addColorStop(0.18, mixc(C.ground, t)); gg.addColorStop(1, mixc(C.groundLow, t));
      g.fillStyle = gg; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 6) g.lineTo(x, gy(x));
      g.lineTo(W, gy(W)); g.lineTo(W, H); g.closePath(); g.fill();
      // soft sunrise tint on the snow
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,190,120,${0.1 * t})`; g.fillRect(0, H * 0.62, W, H * 0.4); g.restore();

      // 4. cabin + decorated tree on the hill
      const cabX = W * 0.83;
      drawCabin(g, cabX, gy(cabX) + 3 * s, 0.62 * s, t, now);
      drawPine(g, W * 0.935, gy(W * 0.935) + 4 * s, 0.62 * s, t, 0.25 + 0.75 * t);

      // 5. trees + path + footprints (painter's order)
      const sc = (y) => persp(y) * s;
      TREES.filter((q) => q[1] < 0.8).sort((a, b) => a[1] - b[1]).forEach(([x, y, k]) => drawPine(g, x * W, y * H, k * 0.82 * sc(y * H), t, 0));
      // path polygon
      const hw = (y) => 21 * persp(y) * s * 0.62;
      const L = [], R = [];
      path.pts.forEach((p, i) => {
        const a = path.pts[Math.max(i - 1, 0)], b = path.pts[Math.min(i + 1, path.pts.length - 1)];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, w = hw(p.y);
        L.push([p.x + nx * w, p.y + ny * w]); R.push([p.x - nx * w, p.y - ny * w]);
      });
      const poly = (grow) => { g.beginPath(); L.forEach((q, i) => { const c = path.pts[i]; const x = c.x + (q[0] - c.x) * grow, y = c.y + (q[1] - c.y) * grow; i ? g.lineTo(x, y) : g.moveTo(x, y); }); for (let i = R.length - 1; i >= 0; i--) { const c = path.pts[i]; g.lineTo(c.x + (R[i][0] - c.x) * grow, c.y + (R[i][1] - c.y) * grow); } g.closePath(); };
      poly(1.2); g.fillStyle = mixc(C.pathEdge, t, 0.5); g.fill();
      poly(1); g.fillStyle = mixc(C.path, t); g.fill();
      drawTrail(g, st.pos);

      // 6. near trees (in front of the path)
      TREES.filter((q) => q[1] >= 0.8).sort((a, b) => a[1] - b[1]).forEach(([x, y, k]) => drawPine(g, x * W, y * H, k * 0.82 * sc(y * H), t, 0));

      // 7. lanterns light as the walker passes; signposts cheer them on
      const things = [];
      LANTERNS.forEach((lt, i) => {
        const p = P(lt), w = hw(p.y);
        st.lampHit[i] = Math.min(1, st.lampHit[i] + (st.pos >= lt - 0.015 ? dt * 2.2 : 0));
        things.push({ y: p.y, draw: () => drawLantern(g, p.x - p.dy * w * 1.7, p.y + p.dx * w * 1.7, sc(p.y), st.lampHit[i], now, t) });
      });
      SIGNS.forEach((sg, i) => {
        const p = P(sg.t), w = hw(p.y), fx = sg.fixed ? { x: sg.fixed[0] * W, y: sg.fixed[1] * H } : null;
        if (!st.signHit[i] && st.pos >= sg.t) { st.signHit[i] = true; st.signPop[i] = 1; if (!opts.preview) SFX.chime(i); }
        st.signPop[i] = Math.max(0, st.signPop[i] - dt * 1.4);
        things.push({ y: fx ? fx.y : p.y, draw: () => drawSign(g, fx ? fx.x : p.x - sg.side * p.dy * w * 1.9, fx ? fx.y : p.y + sg.side * p.dx * w * 1.9, Math.max(0.78, persp(fx ? fx.y : p.y)) * s * 0.85, sg.text, easeOut(st.signPop[i]), st.signHit[i]) });
      });
      // walker + arch join the depth-sorted list
      const wp = P(st.pos);
      const ar = P(1);
      things.push({ y: ar.y, draw: () => drawArch(g, ar.x, ar.y, s, t, now, st.done ? 1 : smooth((st.pos - 0.82) / 0.18) * 0.6) });
      things.push({ y: wp.y + 0.5, draw: () => drawWalker(g, wp.x, wp.y, persp(wp.y) * s * 0.72, wp.dx < -0.12 ? -1 : 1, now) });
      things.sort((a, b) => a.y - b.y).forEach((o) => o.draw());

      // 8. confetti
      if (st.confetti.length) {
        st.confetti.forEach((c) => {
          c.vy += 520 * s * dt; c.vx *= Math.pow(0.55, dt); c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt; c.life -= dt * 0.32;
          if (c.life <= 0) return;
          g.save(); g.globalAlpha = Math.min(1, c.life * 2); g.translate(c.x, c.y); g.rotate(c.rot); g.scale(1, Math.abs(Math.cos(c.rot * 1.7)) * 0.9 + 0.15);
          g.fillStyle = c.c; g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h); g.restore();
        });
        st.confetti = st.confetti.filter((c) => c.life > 0 && c.y < H + 20);
      }

      // 9. falling snow
      if (!opts.reduce) {
        g.fillStyle = 'rgba(255,255,255,.8)';
        st.flakes.forEach((f) => {
          f.y += f.v * dt; f.x += Math.sin(now * 0.0006 + f.ph) * 0.004 * dt * 60 * 0.02;
          if (f.y > 1.03) { f.y = -0.03; f.x = Math.random(); }
          g.globalAlpha = 0.35 + 0.5 * (f.r / 2.6); g.beginPath(); g.arc(f.x * W, f.y * H, f.r * Math.max(0.8, s), 0, TAU); g.fill();
        });
        g.globalAlpha = 1;
      }

      // 10. the greeting card, once they've made it
      st.photoRects = [];
      if (st.done) {
        if (!st.reveal || st.reveal < 1) st.reveal = Math.min(1, st.reveal + dt * (opts.reduce ? 4 : 0.75) * (now - st.doneAt > 650 || opts.reduce ? 1 : 0));
        const cardFade = clamp((st.reveal - 0.05) / 0.7, 0, 1), ease = easeOut(cardFade);
        const hasPhotos = photoImgs.length > 0;
        const padX = Math.max(12, W * 0.055), cardW = W - padX * 2;
        const cardH = hasPhotos ? Math.min(H * 0.4, 190 * s) : Math.min(H * 0.46, 216 * s);
        const cardY = H * 0.07;
        g.save(); g.globalAlpha = ease;
        g.translate(W * 0.5, cardY + cardH / 2 - (1 - ease) * 22 * s);
        g.shadowColor = 'rgba(14,20,50,.35)'; g.shadowBlur = 22; g.shadowOffsetY = 8;
        const cg = g.createLinearGradient(-cardW / 2, -cardH / 2, cardW / 2, cardH / 2);
        cg.addColorStop(0, 'rgba(255,252,244,.95)'); cg.addColorStop(1, 'rgba(255,244,230,.93)');
        g.fillStyle = cg; g.beginPath(); g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16 * s); g.fill();
        g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(200,60,60,.6)'; g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(-cardW / 2 + 6 * s, -cardH / 2 + 6 * s, cardW - 12 * s, cardH - 12 * s, 11 * s); g.stroke();
        g.textAlign = 'center';
        const innerW = cardW - 32 * s;
        let ty = -cardH / 2 + 34 * s;
        const hlFs = Math.max(13, Math.round((message.length > 220 ? 20 : 26) * s));
        g.fillStyle = '#a3222c'; g.font = `italic 700 ${hlFs}px ${DISPLAY_FONT}`;
        wrapLines(g, headline, innerW, 2).forEach((l) => { g.fillText(l, 0, ty); ty += hlFs * 1.12; });
        g.fillStyle = 'rgba(31,111,74,.8)'; g.fillRect(-30 * s, ty - hlFs * 0.52, 60 * s, 1.6);
        ty += 11 * s;
        if (toName) {
          const toFs = Math.max(9.5, Math.round(12.8 * s));
          g.fillStyle = '#2a2230'; g.font = `700 ${toFs}px ${BODY_FONT}`; g.fillText('Dear ' + toName + ',', 0, ty); ty += toFs * 1.42;
        }
        const msgFs = Math.max(9, Math.round((message.length > 260 ? 10 : message.length > 160 ? 11.2 : 12.5) * s));
        const lineH = msgFs * 1.38, availH = (cardH / 2 - 28 * s) - ty, maxL = Math.max(2, Math.floor(availH / lineH));
        g.fillStyle = '#41363c'; g.font = `500 ${msgFs}px ${BODY_FONT}`;
        wrapLines(g, message, innerW, maxL).forEach((l) => { g.fillText(l, 0, ty); ty += lineH; });
        if (fromName) {
          const frFs = Math.max(10, Math.round(13.8 * s));
          g.fillStyle = '#1f6f4a'; g.font = `italic 700 ${frFs}px ${DISPLAY_FONT}`;
          YLT.fillSignOff(g, YLT.signOff(cfg.signoff, fromName) + ' ⭐', 0, cardH / 2 - 14 * s, innerW, frFs, (px) => `italic 700 ${px}px ${DISPLAY_FONT}`);
        }
        g.restore();

        if (hasPhotos) {
          const pEase = easeOut((st.reveal - 0.3) / 0.6);
          if (pEase > 0.01) {
            const n = photoImgs.length, pyBot = H * 0.8;
            const bw = (n === 1 ? 104 : n === 2 ? 96 : 84) * s, bh = bw * 1.15;
            const lay = {
              1: [{ x: W * 0.5, y: pyBot, rot: -0.04 }],
              2: [{ x: W * 0.34, y: pyBot, rot: -0.06 }, { x: W * 0.66, y: pyBot + 2, rot: 0.05 }],
              3: [{ x: W * 0.23, y: pyBot + 4, rot: -0.08 }, { x: W * 0.5, y: pyBot - 4, rot: 0.01 }, { x: W * 0.77, y: pyBot + 4, rot: 0.08 }],
            }[n];
            lay.map((_, i) => i).sort((a, b) => (a === st.zoomPhoto ? 1 : b === st.zoomPhoto ? -1 : 0)).forEach((i) => {
              const sp = lay[i], zoom = st.zoomPhoto === i, rec = photoImgs[i];
              g.save(); g.globalAlpha = pEase;
              g.translate(zoom ? W * 0.5 : sp.x, zoom ? H * 0.5 : sp.y + (1 - pEase) * 16 * s);
              g.rotate(zoom ? 0 : sp.rot);
              const k = zoom ? Math.min((W * 0.84) / bw, (H * 0.74) / bh) : 1; g.scale(k, k);
              g.shadowColor = 'rgba(14,20,50,.4)'; g.shadowBlur = zoom ? 30 : 14; g.shadowOffsetY = 7;
              g.fillStyle = '#fffdf8'; g.beginPath(); g.roundRect(-bw / 2, -bh / 2, bw, bh, 4); g.fill(); g.shadowColor = 'transparent';
              const pd = bw * 0.075, iw = bw - pd * 2;
              g.save(); g.beginPath(); g.rect(-iw / 2, -bh / 2 + pd, iw, iw); g.clip();
              if (rec && rec.ready) drawCover(g, rec.img, -iw / 2, -bh / 2 + pd, iw, iw); else { g.fillStyle = '#e4e8f2'; g.fillRect(-iw / 2, -bh / 2 + pd, iw, iw); }
              g.restore(); g.restore();
              st.photoRects.push({ x: sp.x - bw / 2, y: sp.y - bh / 2, w: bw, h: bh, idx: i });
            });
          }
        }
      }

      // 11. prompts and progress (only while still walking)
      if (!st.done) {
        const a = clamp(1 - st.pos / 0.1, 0, 1) * (st.interacted ? 0.0 : 1);
        if (a > 0.02) {
          const pulse = opts.reduce ? 1 : 0.8 + 0.2 * Math.sin(now * 0.0038);
          g.save(); g.textAlign = 'center'; g.shadowColor = 'rgba(6,10,30,.75)'; g.shadowBlur = 14;
          g.fillStyle = `rgba(255,248,232,${0.97 * a})`; g.font = `italic 700 ${Math.max(15, Math.round(25 * s))}px ${DISPLAY_FONT}`;
          g.fillText((toName ? 'For ' + toName : 'For you') + ' 🏁', W * 0.5, H * 0.2);
          g.fillStyle = `rgba(226,236,255,${0.92 * pulse * a})`; g.font = `600 ${Math.max(10, Math.round(13.2 * s))}px ${BODY_FONT}`;
          g.fillText('Tap to keep walking. The end is in sight!', W * 0.5, H * 0.255);
          g.restore();
        }
        if (st.pos > 0.01) {
          const bw = W * 0.5, bx = (W - bw) / 2, by = 12 * s, bhh = 5 * s;
          g.fillStyle = 'rgba(10,14,40,.35)'; g.beginPath(); g.roundRect(bx, by, bw, bhh, bhh / 2); g.fill();
          g.save(); g.beginPath(); g.roundRect(bx, by, bw, bhh, bhh / 2); g.clip();
          g.fillStyle = '#ffd166'; g.fillRect(bx, by, bw * st.pos, bhh); g.restore();
          g.font = `${Math.max(10, Math.round(11 * s))}px ${BODY_FONT}`; g.textAlign = 'left'; g.fillText('🏁', bx + bw + 6 * s, by + bhh + 1);
        }
      }

      // 12. little ripples when tapping after arrival
      if (st.ripples.length) {
        g.save(); g.globalCompositeOperation = 'lighter';
        st.ripples.forEach((rp) => { rp.r += 90 * dt * s; rp.a -= 0.8 * dt; if (rp.a <= 0) return; g.strokeStyle = `rgba(255,236,170,${rp.a})`; g.lineWidth = 2; g.beginPath(); g.arc(rp.x, rp.y, rp.r, 0, TAU); g.stroke(); });
        st.ripples = st.ripples.filter((rp) => rp.a > 0); g.restore();
      }
      g.restore();
    }

    function frame(now) {
      if (!alive) return;
      const dt = Math.min(0.05, Math.max(0.004, (now - lastFrame) / 1000));
      lastFrame = now;
      // walker advances towards the target
      const was = st.pos;
      if (!st.done && st.pos < st.target) {
        const v = clamp((st.target - st.pos) * 3.4, 0.02, st.auto ? st.speed : 0.3);
        st.pos = Math.min(st.target, st.pos + v * dt);
        if (opts.reduce) st.pos = st.target;
      }
      st.moving = st.pos - was > 0.0001;
      if (st.moving) {
        const before = Math.floor(st.phase / Math.PI);
        st.phase += dt * 11;
        if (!opts.preview && Math.floor(st.phase / Math.PI) !== before) SFX.step();
      }
      st.tapGlow = Math.max(0, st.tapGlow - dt * 3);
      if (!st.done && st.pos >= 0.997 && st.target >= 1) arrive(false);
      drawFrame(now, dt);
      raf = requestAnimationFrame(frame);
    }

    /* ---- pointer input ---- */
    const localXY = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    function onDown(e) {
      if (opts.preview) return;
      SFX.ensure();
      const { x, y } = localXY(e);
      pointerDown = true; lastX = x;
      if (st.done) {
        if (st.zoomPhoto >= 0) { st.zoomPhoto = -1; return; }
        const hit = st.photoRects.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
        if (hit) st.zoomPhoto = hit.idx;
        else { burst(x, y, 22, 210 * (W / 380)); st.ripples.push({ x, y, r: 8, a: 0.8 }); SFX.pop(); }
        return;
      }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      nudge(0.07);
    }
    function onMove(e) {
      if (!pointerDown || st.done || opts.preview) return;
      const { x } = localXY(e);
      const dx = Math.abs(x - lastX);
      if (dx > 0) nudge(dx / (W * 3.2));
      lastX = x;
    }
    const onUp = () => { pointerDown = false; };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    walkBtn.addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); startAuto(0.2); });

    function resize() {
      const r = root.getBoundingClientRect();
      W = Math.max(120, Math.round(r.width)); H = Math.max(140, Math.round(r.height));
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
      path = buildPath(W, H);
    }
    const ro = new ResizeObserver(resize);
    ro.observe(root);

    syncPhotos(cfg.photos);
    resetState(false);
    resize();
    if (opts.preview) schedulePreviewReveal(1100);
    lastFrame = performance.now();
    raf = requestAnimationFrame(frame);

    return {
      open: (instant) => { if (instant) arrive(true); else startAuto(0.22); },
      previewReveal: (delay) => { resetState(false); schedulePreviewReveal(delay); },
      reset: () => resetState(false),
      update: (next) => { cfg = Object.assign({}, cfg, next); syncPhotos(cfg.photos); },
      dispose: () => {
        alive = false; clearTimeout(previewTimer); cancelAnimationFrame(raf); ro.disconnect();
        window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
        container.textContent = '';
      },
    };
  }

  YLT.homeStretch = { create };
})();
