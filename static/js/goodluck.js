/* Yule Love This: interactive "Good Luck" card (scratch off the metallic gold foil).
 *
 * Opens as a shimmering brushed-gold lucky scratch-off ticket. Rub or scratch across the gold foil
 * (or tap the button) — metallic gold flakes shed away with crisp coin-scratch foley to reveal a
 * dew-kissed emerald four-leaf clover bathed in golden morning sunbeams, while emerald-and-gold
 * sparkles assemble into the sender's headline above the message card and optional Polaroids (0-3).
 *
 * Zero external requests; strict-CSP safe; all user text drawn via Canvas fillText.
 */
(function () {
  const YLT = (window.YLT = window.YLT || {});

  const DISPLAY_FONT = '"YLT Display", Georgia, "Times New Roman", serif';
  const BODY_FONT = '"YLT Body", system-ui, -apple-system, sans-serif';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

  /* ---- Web Audio: subtle coin-on-foil scratch -> lucky golden harp bloom ---- */
  const SFX = (function () {
    let ctx = null, scratchBuf = null, lastScratch = 0;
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
    function scratch(progress) {
      const c = ensure(); if (!c) return;
      const now = performance.now(); if (now - lastScratch < 70) return; lastScratch = now;
      try {
        if (!scratchBuf) {
          scratchBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.075), c.sampleRate);
          const d = scratchBuf.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / d.length) * Math.PI);
        }
        const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = scratchBuf; f.type = 'bandpass'; f.frequency.value = 2800 + progress * 1600; f.Q.value = 2.6;
        g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.036, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
        s.connect(f); f.connect(g); g.connect(c.destination); s.start(t);
      } catch (e) { /* ignore */ }
    }
    function luckyBloom() {
      // Bright uplifting G-major-9 harp glissando
      [392.0, 493.88, 587.33, 659.25, 783.99, 987.77, 1174.66].forEach((f, i) => tone(f, i * 0.085, 1.8, 0.036, 'sine'));
    }
    function shimmerNote() {
      const notes = [587.33, 659.25, 783.99, 987.77, 1174.66];
      tone(notes[(Math.random() * notes.length) | 0], 0, 1.1, 0.03, 'sine');
    }
    return { ensure, scratch, luckyBloom, shimmerNote };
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

  function drawCover(g, img, x, y, w, h, biasY) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s;
    g.drawImage(img, x + (w - dw) / 2, y + (h - dh) * (biasY == null ? 0.5 : biasY), dw, dh);
  }

  const COLS = [[255, 224, 118], [255, 248, 212], [134, 242, 165], [244, 198, 78], [202, 255, 194]];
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
  const sharedClover = { img: null, ready: false };
  if (typeof Image !== 'undefined') {
    const im = new Image();
    im.onload = () => { sharedClover.ready = true; };
    im.src = assetUrl('ylt-gl-clover', '/static/img/gl-clover.jpg');
    sharedClover.img = im;
  }

  const GRID_COLS = 22, GRID_ROWS = 26, CLEAR_THRESHOLD = 0.34;

  /* =========================================================================
   * CREATE AN INTERACTIVE "GOOD LUCK" INSTANCE
   * ========================================================================= */
  function create(container, initialCfg, opts) {
    opts = Object.assign({ preview: false, reduce: false, onOpen: null }, opts || {});
    let cfg = Object.assign({ headline: 'Good Luck!', to: '', from: '', message: '', photos: [], emoji: [] }, initialCfg);

    container.textContent = '';
    const root = document.createElement('div');
    root.className = 'ylt-gl-root';
    const canvas = document.createElement('canvas');
    canvas.className = 'ylt-gl-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    root.append(canvas);
    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'ylt-cr-btn';
    openBtn.textContent = '🍀 Or tap to scratch open';
    if (opts.preview) openBtn.hidden = true;
    root.append(openBtn);
    container.append(root);

    const ctx = canvas.getContext('2d');
    const foilCanvas = document.createElement('canvas');
    const fctx = foilCanvas.getContext('2d');

    let W = 380, H = 448, DPR = 2, raf = 0, alive = true, pointerDown = false, lastX = 0, lastY = 0;
    let lastFrame = performance.now(), previewTimer = 0, openedNotified = false;
    let photoImgs = [], st = null, targets = [], parts = [], bits = [], flakes = [];

    const rnd = (() => { let a = 543219876; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; })();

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

    function paintGoldFoil() {
      foilCanvas.width = Math.max(1, Math.round(W * DPR));
      foilCanvas.height = Math.max(1, Math.round(H * DPR));
      fctx.save();
      fctx.scale(DPR, DPR);
      fctx.globalCompositeOperation = 'source-over';

      // Rich brushed metallic gold gradient with diagonal specular highlights
      const gr = fctx.createLinearGradient(0, 0, W, H);
      gr.addColorStop(0, '#c69324');
      gr.addColorStop(0.22, '#f4d26a');
      gr.addColorStop(0.42, '#d19b28');
      gr.addColorStop(0.64, '#fbe28c');
      gr.addColorStop(0.84, '#b88218');
      gr.addColorStop(1, '#e8be4e');
      fctx.fillStyle = gr;
      fctx.fillRect(0, 0, W, H);

      // Fine horizontal brushed-metal micro-grain
      for (let y = 0; y < H; y += 2) {
        fctx.fillStyle = y % 4 === 0 ? 'rgba(255,250,220,0.065)' : 'rgba(95,62,8,0.055)';
        fctx.fillRect(0, y, W, 1);
      }

      // Subtle debossed double-border frame
      const s = W / 380;
      fctx.strokeStyle = 'rgba(110, 72, 10, 0.35)';
      fctx.lineWidth = 2 * s;
      fctx.beginPath(); fctx.roundRect(14 * s, 14 * s, W - 28 * s, H - 28 * s, 14 * s); fctx.stroke();
      fctx.strokeStyle = 'rgba(255, 248, 210, 0.45)';
      fctx.lineWidth = 1.2 * s;
      fctx.beginPath(); fctx.roundRect(20 * s, 20 * s, W - 40 * s, H - 40 * s, 10 * s); fctx.stroke();

      // Delicate embossed four-leaf clover motif in center of the foil
      fctx.save();
      fctx.translate(W * 0.5, H * 0.55);
      fctx.fillStyle = 'rgba(130, 86, 14, 0.14)';
      fctx.strokeStyle = 'rgba(255, 246, 204, 0.35)';
      fctx.lineWidth = 1.5 * s;
      for (let i = 0; i < 4; i++) {
        fctx.save();
        fctx.rotate((i * Math.PI) / 2 + Math.PI / 4);
        fctx.beginPath();
        fctx.moveTo(0, 0);
        fctx.bezierCurveTo(-22 * s, -16 * s, -22 * s, -48 * s, 0, -44 * s);
        fctx.bezierCurveTo(22 * s, -48 * s, 22 * s, -16 * s, 0, 0);
        fctx.fill(); fctx.stroke();
        fctx.restore();
      }
      fctx.restore();
      fctx.restore();
    }

    function buildTargets() {
      const s = W / 380;
      const text = (cfg.headline || 'Good Luck!').trim() || 'Good Luck!';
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
          if (pts.length <= 280) break;
        }
      }
      if (!pts.length) pts.push({ x: W / 2, y: H * 0.15 });
      return pts;
    }

    function rebuild(keepProgress) {
      targets = buildTargets();
      parts = targets.map((t, i) => ({
        i, t, ph: rnd() * TAU, f: 1.4 + rnd() * 2.1, r: 0.9 + rnd() * 0.8,
        c: rnd() < 0.72 ? (rnd() < 0.55 ? 0 : 1) : 2 + ((rnd() * 3) | 0),
        x: t.x, y: t.y, vx: 0, vy: 0, state: keepProgress && st && st.cleared ? 'set' : 'wait',
      }));
    }

    function burstBits(x, y, n, speed, life) {
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, sp = speed * (0.3 + rnd() * 0.9);
        if (bits.length > 550) bits.shift();
        bits.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 14,
          life: life * (0.6 + rnd() * 0.6), max: life,
          c: (rnd() * COLS.length) | 0, r: 0.8 + rnd() * 0.85,
        });
      }
    }

    function resetState(finished) {
      clearTimeout(previewTimer);
      openedNotified = false; bits = []; flakes = [];
      st = {
        grid: new Uint8Array(GRID_COLS * GRID_ROWS),
        clearedCells: finished ? GRID_COLS * GRID_ROWS : 0,
        clearedRatio: finished ? 1 : 0,
        cleared: !!finished,
        scratched: !!finished,
        foilAlpha: finished ? 0 : 1,
        reveal: finished ? 1 : 0,
        shimmer: 0,
        autoStart: 0, autoPrevX: 0, autoPrevY: 0,
        now: 0,
        motes: Array.from({ length: 22 }, () => ({
          x: rnd(), y: rnd(), r: 1.0 + rnd() * 1.9,
          vy: -0.008 - rnd() * 0.012, ph: rnd() * TAU,
        })),
        ripples: [], zoomPhoto: -1, photoRects: [],
      };
      paintGoldFoil();
      rebuild(!!finished);
      openBtn.hidden = !!(opts.preview || finished);
    }

    function triggerClear(instant) {
      if (!st || st.cleared) return;
      st.cleared = true; st.scratched = true; st.shimmer = 1;
      if (instant || opts.reduce) {
        st.foilAlpha = 0; st.reveal = 1;
        parts.forEach((p) => { p.x = p.t.x; p.y = p.t.y; p.state = 'set'; });
      } else {
        const s = W / 380;
        parts.forEach((p) => {
          const a = rnd() * TAU, sp = (40 + rnd() * 90) * s;
          p.x = W * 0.5 + (rnd() - 0.5) * W * 0.5;
          p.y = H * 0.35 + (rnd() - 0.5) * H * 0.25;
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
          p.state = 'form';
        });
        burstBits(W * 0.5, H * 0.42, 42, 145 * s, 1.25);
        if (!opts.preview) {
          SFX.ensure(); SFX.luckyBloom();
          if (navigator.vibrate) try { navigator.vibrate(24); } catch (e) { /* ignore */ }
        }
      }
      openBtn.hidden = true;
      if (!openedNotified) { openedNotified = true; if (opts.onOpen) opts.onOpen(); }
    }

    function schedulePreviewReveal(delay) {
      clearTimeout(previewTimer);
      if (opts.reduce) { triggerClear(true); return; }
      previewTimer = setTimeout(() => {
        if (!alive || !st || st.cleared) return;
        st.autoStart = performance.now();
        st.autoPrevX = W * 0.35;
        st.autoPrevY = H * 0.28;
      }, delay == null ? 1100 : delay);
    }

    function stampScratch(x, y, radius) {
      fctx.save();
      fctx.scale(DPR, DPR);
      fctx.globalCompositeOperation = 'destination-out';
      const lobes = [
        [0, 0, radius],
        [-radius * 0.35, -radius * 0.14, radius * 0.72],
        [radius * 0.38, radius * 0.12, radius * 0.70],
      ];
      for (let i = 0; i < lobes.length; i++) {
        const [ox, oy, r] = lobes[i];
        const gr = fctx.createRadialGradient(x + ox, y + oy, r * 0.35, x + ox, y + oy, r);
        gr.addColorStop(0, 'rgba(0,0,0,1)');
        gr.addColorStop(0.75, 'rgba(0,0,0,0.88)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        fctx.fillStyle = gr;
        fctx.beginPath(); fctx.arc(x + ox, y + oy, r, 0, TAU); fctx.fill();
      }
      fctx.restore();

      const cMin = Math.max(0, Math.floor(((x - radius * 0.82) / W) * GRID_COLS));
      const cMax = Math.min(GRID_COLS - 1, Math.floor(((x + radius * 0.82) / W) * GRID_COLS));
      const rMin = Math.max(0, Math.floor(((y - radius * 0.82) / H) * GRID_ROWS));
      const rMax = Math.min(GRID_ROWS - 1, Math.floor(((y + radius * 0.82) / H) * GRID_ROWS));
      for (let rr = rMin; rr <= rMax; rr++) {
        const cy = ((rr + 0.5) / GRID_ROWS) * H;
        for (let cc = cMin; cc <= cMax; cc++) {
          const idx = rr * GRID_COLS + cc;
          if (st.grid[idx]) continue;
          const cx = ((cc + 0.5) / GRID_COLS) * W;
          if (Math.hypot(cx - x, cy - y) <= radius * 0.85) { st.grid[idx] = 1; st.clearedCells++; }
        }
      }
      st.clearedRatio = st.clearedCells / (GRID_COLS * GRID_ROWS);
    }

    function scratchLine(x0, y0, x1, y1) {
      if (!st || st.cleared) return;
      st.scratched = true;
      const dx = x1 - x0, dy = y1 - y0, dist = Math.hypot(dx, dy);
      const radius = Math.max(32, Math.min(54, W * 0.115));
      const steps = Math.max(1, Math.ceil(dist / 12));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        stampScratch(x0 + dx * t, y0 + dy * t, radius);
      }
      // Shed shimmering metallic gold foil flakes downward
      if (!opts.reduce && flakes.length < 70) {
        const s = W / 380;
        for (let k = 0; k < 2; k++) {
          flakes.push({
            x: x1 + (rnd() - 0.5) * 26 * s, y: y1 + (rnd() - 0.5) * 20 * s,
            vx: dx * 0.5 + (rnd() - 0.5) * 45 * s, vy: (-15 + rnd() * 35) * s,
            w: (3 + rnd() * 4.5) * s, h: (2 + rnd() * 3) * s,
            rot: rnd() * TAU, vrot: (rnd() - 0.5) * 9, alpha: 0.95,
          });
        }
      }
      if (!opts.preview) SFX.scratch(clamp(st.clearedRatio / CLEAR_THRESHOLD, 0, 1));
      if (st.clearedRatio >= CLEAR_THRESHOLD) triggerClear(false);
    }

    function tick(now, dt) {
      st.now = now;
      const s = W / 380;

      if (st.autoStart && !st.cleared) {
        const aw = (now - st.autoStart) / 1350;
        const wx = W * (0.5 + Math.sin(aw * Math.PI * 2.6) * 0.3);
        const wy = H * (0.28 + aw * 0.44);
        scratchLine(st.autoPrevX, st.autoPrevY, wx, wy);
        st.autoPrevX = wx; st.autoPrevY = wy;
        if (aw >= 1) { st.autoStart = 0; triggerClear(false); }
      }

      if (st.cleared) {
        st.foilAlpha = Math.max(0, st.foilAlpha - dt * 0.72);
        st.reveal = Math.min(1, st.reveal + dt * 0.65);
        st.shimmer = Math.max(0, st.shimmer - dt * 0.55);
      }

      parts.forEach((p) => {
        if (p.state !== 'form') return;
        const dx = p.t.x - p.x, dy = p.t.y - p.y;
        p.vx += dx * 20 * dt; p.vy += dy * 20 * dt;
        const damp = Math.exp(-5.0 * dt); p.vx *= damp; p.vy *= damp;
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (Math.hypot(dx, dy) < 0.9 * s && Math.hypot(p.vx, p.vy) < 10 * s) { p.state = 'set'; p.x = p.t.x; p.y = p.t.y; }
      });

      for (let i = flakes.length - 1; i >= 0; i--) {
        const fl = flakes[i];
        fl.vy += 220 * s * dt; fl.x += fl.vx * dt; fl.y += fl.vy * dt; fl.rot += fl.vrot * dt; fl.alpha -= 1.05 * dt;
        if (fl.alpha <= 0 || fl.y > H + 20) flakes.splice(i, 1);
      }
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]; b.life -= dt;
        if (b.life <= 0) { bits.splice(i, 1); continue; }
        const k = Math.exp(-1.8 * dt); b.vx *= k; b.vy = b.vy * k + 40 * s * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      }
    }

    function draw(now, dt) {
      const g = ctx, s = W / 380;
      const toName = (cfg.to || '').trim(), fromName = (cfg.from || '').trim(), message = (cfg.message || '').trim();
      g.save(); g.scale(DPR, DPR); g.clearRect(0, 0, W, H);

      // 1. REAL DEW-KISSED EMERALD FOUR-LEAF CLOVER PHOTOGRAPH
      if (sharedClover.ready) {
        drawCover(g, sharedClover.img, 0, 0, W, H, 0.56);
      } else {
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#072416'); bg.addColorStop(1, '#1a5a34');
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
      }

      // Subtle golden sunbeam shafts slanting from upper-right
      if (!opts.reduce) {
        g.save(); g.globalCompositeOperation = 'lighter';
        const ox = W * 0.92, oy = -H * 0.05;
        for (let i = 0; i < 4; i++) {
          const ang = Math.PI * 0.64 + i * 0.14 + Math.sin(now * 0.0004 + i) * 0.02;
          const len = H * 1.1;
          const gr = g.createLinearGradient(ox, oy, ox + Math.cos(ang) * len, oy + Math.sin(ang) * len);
          gr.addColorStop(0, 'rgba(255, 240, 178, 0.10)');
          gr.addColorStop(0.55, 'rgba(255, 224, 130, 0.03)');
          gr.addColorStop(1, 'rgba(255, 210, 100, 0)');
          g.fillStyle = gr;
          g.beginPath(); g.moveTo(ox, oy);
          g.lineTo(ox + Math.cos(ang - 0.05) * len, oy + Math.sin(ang - 0.05) * len);
          g.lineTo(ox + Math.cos(ang + 0.05) * len, oy + Math.sin(ang + 0.05) * len);
          g.closePath(); g.fill();
        }
        st.motes.forEach((m) => {
          m.y += m.vy * dt;
          m.x += Math.sin(now * 0.0006 + m.ph) * 0.003 * dt;
          if (m.y < -0.04) { m.y = 1.04; m.x = rnd(); }
          const a = 0.18 + 0.20 * Math.sin(now * 0.002 + m.ph);
          const mr = m.r * 2.4 * s;
          const gr = g.createRadialGradient(m.x * W, m.y * H, 0, m.x * W, m.y * H, mr);
          gr.addColorStop(0, `rgba(255, 246, 195, ${a})`);
          gr.addColorStop(1, 'rgba(210, 255, 165, 0)');
          g.fillStyle = gr; g.beginPath(); g.arc(m.x * W, m.y * H, mr, 0, TAU); g.fill();
        });
        g.restore();
      }

      // 2. Emerald-gold sparkle headline (forms right over the deep shaded upper forest!)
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
        const z = (p.state === 'set' ? 4.8 + p.r * 3.4 : 7 + p.r * 4) * Math.max(s, 0.95) * boost;
        g.drawImage(sprites[p.c], p.x - z / 2, p.y - z / 2, z, z);
      });
      g.restore();

      // 3. Message card & optional tap-to-zoom Polaroids
      st.photoRects = [];
      if (st.reveal > 0.05) {
        const ease = easeOut(clamp((st.reveal - 0.08) / 0.72, 0, 1));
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
        g.shadowColor = 'rgba(0, 14, 8, 0.54)'; g.shadowBlur = 24; g.shadowOffsetY = 8;
        const cg = g.createLinearGradient(0, -cardH / 2, 0, cardH / 2);
        cg.addColorStop(0, 'rgba(8, 30, 18, 0.80)');
        cg.addColorStop(1, 'rgba(5, 20, 12, 0.86)');
        g.fillStyle = cg; g.beginPath(); g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16 * s); g.fill();
        g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(244, 206, 98, 0.62)'; g.lineWidth = 1.4;
        g.beginPath(); g.roundRect(-cardW / 2 + 6 * s, -cardH / 2 + 6 * s, cardW - 12 * s, cardH - 12 * s, 11 * s); g.stroke();
        g.textAlign = 'center';
        let ty = -cardH / 2 + 30 * s;
        if (toName) { g.fillStyle = '#ffe9a8'; g.font = `italic 700 ${fsT}px ${DISPLAY_FONT}`; g.fillText('Dear ' + toName + ',', 0, ty); ty += fsT * 1.55; }
        g.fillStyle = '#eefaf2'; g.font = `500 ${msgFs}px ${BODY_FONT}`;
        lines.forEach((l) => { g.fillText(l, 0, ty); ty += lineH; });
        if (fromName) {
          const frFs = Math.max(10, Math.round(13.8 * s)); g.fillStyle = '#ffd76b';
          const signTxt = (YLT.signOff ? YLT.signOff(cfg.signoff, fromName) : 'With love from ' + fromName) + ' 🍀';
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
              g.shadowColor = 'rgba(0, 14, 8, 0.52)'; g.shadowBlur = zoom ? 30 : 14; g.shadowOffsetY = 7;
              g.fillStyle = '#fffdf6'; g.beginPath(); g.roundRect(-bw / 2, -bh / 2, bw, bh, 4); g.fill(); g.shadowColor = 'transparent';
              const pd = bw * 0.075, iw = bw - pd * 2;
              g.save(); g.beginPath(); g.rect(-iw / 2, -bh / 2 + pd, iw, iw); g.clip();
              if (rec && rec.ready) drawCover(g, rec.img, -iw / 2, -bh / 2 + pd, iw, iw);
              else { g.fillStyle = '#123622'; g.fillRect(-iw / 2, -bh / 2 + pd, iw, iw); }
              g.restore(); g.restore();
              st.photoRects.push({ x: sp.x - bw / 2, y: sp.y - bh / 2, w: bw, h: bh, idx: i });
            });
          }
        }
      }

      // 4. Shimmering Brushed Metallic Gold Scratch-Off Foil Foreground
      if (st.foilAlpha > 0.005) {
        g.save();
        g.globalAlpha = st.foilAlpha;
        g.drawImage(foilCanvas, 0, 0, W, H);
        g.restore();
      }

      // 5. Shedding metallic gold foil flakes
      flakes.forEach((fl) => {
        g.save(); g.globalAlpha = Math.max(0, fl.alpha);
        g.translate(fl.x, fl.y); g.rotate(fl.rot);
        g.fillStyle = '#f6d56e';
        g.fillRect(-fl.w / 2, -fl.h / 2, fl.w, fl.h);
        g.restore();
      });

      // 6. Crisp dark-bronze scratch prompt before first rub
      if (!st.cleared && !st.scratched) {
        const pulse = opts.reduce ? 1 : 0.82 + 0.18 * Math.sin(now * 0.0038);
        g.save(); g.textAlign = 'center';
        g.fillStyle = `rgba(62, 36, 4, ${0.92 * pulse})`;
        g.font = `italic 700 ${Math.max(15, Math.round(25 * s))}px ${DISPLAY_FONT}`;
        g.fillText((toName ? 'For ' + toName : 'Good Luck!') + ' 🍀', W / 2, H * 0.34);
        g.fillStyle = `rgba(74, 44, 6, ${0.86 * pulse})`;
        g.font = `700 ${Math.max(10, Math.round(13.2 * s))}px ${BODY_FONT}`;
        g.fillText('Scratch the gold foil to reveal', W / 2, H * 0.40);

        if (!opts.reduce) {
          const arcT = (now * 0.0015) % 1;
          const gx = W * 0.5 + Math.cos(arcT * TAU) * (44 * s);
          const gy = H * 0.48 + Math.sin(arcT * TAU) * (12 * s);
          g.fillStyle = 'rgba(255, 250, 224, 0.9)';
          g.beginPath(); g.arc(gx, gy, 7 * s, 0, TAU); g.fill();
          g.strokeStyle = 'rgba(74, 44, 6, 0.4)'; g.lineWidth = 2;
          g.beginPath(); g.arc(gx, gy, 13 * s, 0, TAU); g.stroke();
        }
        g.restore();
      }

      // 7. Interactive tap ripples
      if (st.ripples.length) {
        g.save(); g.globalCompositeOperation = 'lighter';
        st.ripples.forEach((rp) => {
          rp.r += 88 * dt * s; rp.a -= 0.8 * dt;
          if (rp.a <= 0) return;
          g.strokeStyle = `rgba(255, 232, 140, ${rp.a})`; g.lineWidth = 2;
          g.beginPath(); g.arc(rp.x, rp.y, rp.r, 0, TAU); g.stroke();
        });
        st.ripples = st.ripples.filter((rp) => rp.a > 0);
        g.restore();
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

    const localXY = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    function onDown(e) {
      if (opts.preview) return;
      SFX.ensure();
      const { x, y } = localXY(e);
      pointerDown = true; lastX = x; lastY = y;
      if (st.cleared) {
        if (st.zoomPhoto >= 0) { st.zoomPhoto = -1; return; }
        const hit = st.photoRects.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
        if (hit) st.zoomPhoto = hit.idx;
        else {
          st.ripples.push({ x, y, r: 8, a: 0.85 });
          burstBits(x, y, 20, 92 * (W / 380), 1.15);
          SFX.shimmerNote();
        }
        return;
      }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      scratchLine(x, y, x + 0.1, y + 0.1);
    }
    function onMove(e) {
      if (!pointerDown || st.cleared || opts.preview) return;
      const { x, y } = localXY(e);
      scratchLine(lastX, lastY, x, y);
      lastX = x; lastY = y;
    }
    const onUp = () => { pointerDown = false; };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    openBtn.addEventListener('click', (e) => { e.stopPropagation(); SFX.ensure(); triggerClear(false); });

    function resize() {
      const r = root.getBoundingClientRect();
      const nw = Math.max(120, Math.round(r.width)), nh = Math.max(140, Math.round(r.height));
      const changed = nw !== W || nh !== H;
      W = nw; H = nh; DPR = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
      if (changed && st) {
        if (!st.cleared && !st.scratched) paintGoldFoil();
        rebuild(true);
      }
    }
    const ro = new ResizeObserver(resize);
    ro.observe(root);

    syncPhotos(cfg.photos);
    resize();
    resetState(false);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (alive && st && !st.cleared) rebuild(false); });
    if (opts.preview) schedulePreviewReveal(1100);
    lastFrame = performance.now();
    raf = requestAnimationFrame(frame);

    return {
      open: (instant) => triggerClear(!!instant),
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

  YLT.goodLuck = { create };
})();
