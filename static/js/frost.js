/* Yule Love This: Interactive "Frost on the Window" engine.
 *
 * Crisp 2D frost-fern windowpane that melts away under the recipient's fingertip,
 * sweeping a Web Audio low-pass filter from muffled winter cold (280 Hz) into warm
 * crackling fireplace ambience & celesta chords (9.5 kHz) as the photorealistic cabin
 * hearth, live flickering firelight, twinkling tree lights, greeting plaque, and
 * Polaroids (0-3, tap to zoom) come into focus.
 *
 * Zero external requests; strict-CSP safe; all user text drawn via Canvas fillText.
 */
(function () {
  const YLT = (window.YLT = window.YLT || {});

  /* ---- Web Audio: muffled outside -> warm hearth crackle + gentle celesta chords ---- */
  const SFX = (function () {
    let ctx = null, reverb = null;
    let ambientNodes = null, ambientFilter = null, ambientGain = null, ambientTimer = null;

    function muted() {
      return !!(YLT.music && YLT.music.isMuted());
    }

    function ensure() {
      if (muted()) return null;
      try {
        if (!ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          ctx = new AC();
          const len = Math.floor(ctx.sampleRate * 1.8);
          const buf = ctx.createBuffer(2, len, ctx.sampleRate);
          for (let ch = 0; ch < 2; ch++) {
            const d = buf.getChannelData(ch);
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
          }
          reverb = ctx.createConvolver();
          reverb.buffer = buf;
          const wet = ctx.createGain();
          wet.gain.value = 0.32;
          reverb.connect(wet);
          wet.connect(ctx.destination);
        }
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
      } catch (e) {
        return null;
      }
    }

    function noiseBuffer(dur) {
      const c = ensure();
      if (!c) return null;
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    }

    function playBell(freq, t, dur, vol, dest) {
      const c = ensure();
      if (!c) return;
      const out = dest || c.destination;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.connect(out);
      if (!dest && reverb) g.connect(reverb);
      [[1, 1], [2, 0.24], [3.01, 0.09]].forEach(([m, a]) => {
        const o = c.createOscillator(), og = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(freq * m, t); og.gain.value = a;
        o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 0.04);
      });
    }

    let lastWipe = 0;
    function playWipe(openness) {
      const c = ensure();
      if (!c) return;
      const now = performance.now();
      if (now - lastWipe < 75) return;
      lastWipe = now;
      const src = c.createBufferSource();
      src.buffer = noiseBuffer(0.08);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 2400 + openness * 1400; bp.Q.value = 2.0;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.032, c.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.075);
      src.connect(bp); bp.connect(g); g.connect(c.destination);
      src.start();
    }

    function startAmbience(initialOpenness) {
      const c = ensure();
      if (!c || ambientNodes) return;
      const open = Math.max(0, Math.min(1, initialOpenness || 0));

      ambientFilter = c.createBiquadFilter();
      ambientFilter.type = 'lowpass';
      ambientFilter.frequency.value = 280 * Math.pow(34, open);
      ambientFilter.Q.value = 0.8;

      ambientGain = c.createGain();
      ambientGain.gain.setValueAtTime(0.001, c.currentTime);
      ambientGain.gain.linearRampToValueAtTime(1, c.currentTime + 0.45);
      ambientFilter.connect(ambientGain);
      ambientGain.connect(c.destination);
      if (reverb) ambientGain.connect(reverb);

      const len = c.sampleRate * 3;
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const rumble = (Math.random() * 2 - 1) * 0.036;
        const pop = Math.random() < 0.0017 ? (Math.random() * 2 - 1) * 0.58 : 0;
        d[i] = rumble + pop;
      }
      const bed = c.createBufferSource();
      bed.buffer = buf; bed.loop = true;
      const bedLP = c.createBiquadFilter();
      bedLP.type = 'lowpass'; bedLP.frequency.value = 2200;
      const bedG = c.createGain();
      bedG.gain.value = 0.25;
      bed.connect(bedLP); bedLP.connect(bedG); bedG.connect(ambientFilter);
      bed.start();

      const chords = [
        [261.63, 329.63, 392.0, 523.25],
        [293.66, 349.23, 440.0, 587.33],
        [196.0, 293.66, 392.0, 493.88],
        [261.63, 329.63, 392.0, 659.25],
      ];
      let step = 0;
      const schedule = () => {
        if (!ambientFilter || muted()) return;
        chords[step % chords.length].forEach((f, idx) => {
          playBell(f, c.currentTime + idx * 0.22, 2.2, 0.06, ambientFilter);
        });
        step++;
      };
      schedule();
      ambientTimer = setInterval(schedule, 2600);
      ambientNodes = { bed };
    }

    function setOpenness(v) {
      if (!ambientFilter || !ctx) return;
      const cl = Math.max(0, Math.min(1, v));
      ambientFilter.frequency.setTargetAtTime(280 * Math.pow(34, cl), ctx.currentTime, 0.12);
    }

    function playWarmBloom() {
      const c = ensure();
      if (!c) return;
      const t = c.currentTime;
      [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playBell(f, t + i * 0.08, 2.0, 0.085));
    }

    function stopAll() {
      clearInterval(ambientTimer);
      ambientTimer = null;
      if (ambientNodes) {
        try { ambientNodes.bed.stop(); } catch (e) { /* ignore */ }
        ambientNodes = null;
      }
      if (ambientGain && ctx) {
        try {
          ambientGain.gain.cancelScheduledValues(ctx.currentTime);
          ambientGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
        } catch (e) { /* ignore */ }
      }
      ambientFilter = null;
      ambientGain = null;
    }

    // Hook into YLT.music.stop so opening a video/voice note or muting stops hearth audio cleanly
    if (YLT.music && typeof YLT.music.stop === 'function' && !YLT.music.__frostHooked) {
      const origStop = YLT.music.stop;
      YLT.music.stop = function () {
        stopAll();
        return origStop.apply(this, arguments);
      };
      YLT.music.__frostHooked = true;
    }

    return { ensure, playWipe, startAmbience, setOpenness, playWarmBloom, stopAll };
  })();

  /* ---- Shared cabin hearth photograph ---- */
  function assetUrl(metaName, fallback) {
    const m = document.querySelector('meta[name="' + metaName + '"]');
    return (m && m.content) || fallback;
  }

  const sharedRoomImg = new Image();
  let sharedRoomReady = false;
  sharedRoomImg.onload = () => { sharedRoomReady = true; };
  sharedRoomImg.src = assetUrl('ylt-frost-room', '/static/img/frost-room.jpg');

  const DISPLAY_FONT = '"YLT Display", Georgia, "Times New Roman", serif';
  const BODY_FONT = '"YLT Body", system-ui, -apple-system, sans-serif';

  // Pinpoint fairy-light positions matching the real Christmas tree in frost-room.jpg
  const TREE_LIGHTS = [
    [0.41, 0.14], [0.39, 0.22], [0.44, 0.25], [0.35, 0.31], [0.47, 0.33],
    [0.32, 0.40], [0.43, 0.41], [0.50, 0.43], [0.29, 0.49], [0.39, 0.50],
    [0.49, 0.52], [0.27, 0.58], [0.37, 0.59], [0.53, 0.59],
  ];

  function drawCover(g, img, x, y, w, h) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const s = Math.max(w / iw, h / ih);
    g.drawImage(img, x + (w - iw * s) / 2, y + (h - ih * s) / 2, iw * s, ih * s);
  }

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
        if (g.measureText(test).width > maxW && line.trim()) {
          out.push(line.trimEnd());
          line = tok.trimStart();
        } else {
          line = test;
        }
      });
      out.push(line.trimEnd());
    });
    if (maxLines && out.length > maxLines) {
      const trimmed = out.slice(0, maxLines);
      trimmed[maxLines - 1] = trimmed[maxLines - 1].replace(/\s*\S*$/, '…');
      return trimmed;
    }
    return out;
  }

  /* =========================================================================
   * CREATE AN INTERACTIVE FROST-ON-THE-WINDOW INSTANCE
   * ========================================================================= */
  function create(container, initialCfg, opts) {
    opts = Object.assign({ preview: false, reduce: false, onOpen: null }, opts || {});
    let cfg = Object.assign({ headline: 'Merry Christmas!', to: '', from: '', message: '', photos: [], emoji: [] }, initialCfg);

    container.textContent = '';
    const root = document.createElement('div');
    root.className = 'ylt-fr-root';

    const bgCanvas = document.createElement('canvas');
    bgCanvas.className = 'ylt-fr-canvas';
    bgCanvas.setAttribute('aria-hidden', 'true');
    const fgCanvas = document.createElement('canvas');
    fgCanvas.className = 'ylt-fr-canvas';
    fgCanvas.setAttribute('aria-hidden', 'true');
    root.append(bgCanvas, fgCanvas);

    // Accessible melt button at bottom while frosted
    const meltBtn = document.createElement('button');
    meltBtn.type = 'button';
    meltBtn.className = 'ylt-cr-btn';
    meltBtn.textContent = '🔥 Or tap to melt frost';
    if (opts.preview) meltBtn.hidden = true;
    root.append(meltBtn);

    container.append(root);

    const bgCtx = bgCanvas.getContext('2d');
    const fgCtx = fgCanvas.getContext('2d');
    const frostLayer = document.createElement('canvas');
    const fctx = frostLayer.getContext('2d');

    let W = 380, H = 448, DPR = 2;
    let raf = 0, alive = true, pointerDown = false, openedNotified = false, previewTimer = 0;
    let photoImgs = [];
    let st = null;

    function syncPhotos(urls) {
      const list = (urls || []).slice(0, 3);
      const prevMap = new Map(photoImgs.map((p) => [p.src, p]));
      photoImgs = list.map((src) => {
        if (prevMap.has(src)) return prevMap.get(src);
        const rec = { src, img: new Image(), ready: false };
        rec.img.onload = () => { rec.ready = true; };
        rec.img.src = src;
        return rec;
      });
    }

    function buildFrostLayer() {
      frostLayer.width = Math.round(W * DPR);
      frostLayer.height = Math.round(H * DPR);
      fctx.save();
      fctx.scale(DPR, DPR);
      fctx.globalCompositeOperation = 'source-over';

      const gr = fctx.createRadialGradient(W * 0.5, H * 0.48, 24, W * 0.5, H * 0.5, H * 0.72);
      gr.addColorStop(0, 'rgba(218, 236, 255, 0.94)');
      gr.addColorStop(0.65, 'rgba(186, 214, 245, 0.97)');
      gr.addColorStop(1, 'rgba(145, 184, 226, 0.99)');
      fctx.fillStyle = gr;
      fctx.fillRect(0, 0, W, H);

      for (let i = 0; i < 320; i++) {
        const x = Math.random() * W, y = Math.random() * H, rad = 8 + Math.random() * 32;
        const pg = fctx.createRadialGradient(x, y, 0, x, y, rad);
        pg.addColorStop(0, i % 2 ? 'rgba(255,255,255,0.22)' : 'rgba(170,205,240,0.18)');
        pg.addColorStop(1, 'rgba(255,255,255,0)');
        fctx.fillStyle = pg; fctx.beginPath(); fctx.arc(x, y, rad, 0, Math.PI * 2); fctx.fill();
      }

      const drawFern = (x, y, ang, len, depth) => {
        if (depth <= 0 || len < 4) return;
        const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
        fctx.strokeStyle = `rgba(255, 255, 255, ${0.24 + depth * 0.14})`;
        fctx.lineWidth = depth * 0.55;
        fctx.beginPath(); fctx.moveTo(x, y); fctx.lineTo(ex, ey); fctx.stroke();
        drawFern(ex, ey, ang + 0.42, len * 0.68, depth - 1);
        drawFern(ex, ey, ang - 0.42, len * 0.68, depth - 1);
      };
      const fl = Math.max(28, W * 0.115);
      [
        [0, 0, 0.75], [W, 0, Math.PI - 0.75], [0, H, -0.75], [W, H, -Math.PI + 0.75],
        [W * 0.5, 0, Math.PI * 0.5], [0, H * 0.45, 0.1], [W, H * 0.55, Math.PI - 0.1],
      ].forEach(([fx, fy, a]) => {
        drawFern(fx, fy, a, fl, 4);
        drawFern(fx, fy, a + 0.35, fl * 0.74, 3);
        drawFern(fx, fy, a - 0.35, fl * 0.74, 3);
      });

      // Subtle windowpane mullions behind the frost
      fctx.strokeStyle = 'rgba(95, 130, 175, 0.16)';
      fctx.lineWidth = Math.max(3, W * 0.015);
      fctx.beginPath();
      fctx.moveTo(W * 0.5, 0); fctx.lineTo(W * 0.5, H);
      fctx.moveTo(0, H * 0.48); fctx.lineTo(W, H * 0.48);
      fctx.stroke();
      fctx.restore();
    }

    function resetState(startOpen) {
      clearTimeout(previewTimer);
      openedNotified = false;
      st = {
        gridW: 20, gridH: 24,
        grid: new Uint8Array(20 * 24),
        clearedRatio: startOpen ? 1 : 0,
        melted: !!startOpen,
        meltAlpha: startOpen ? 0.12 : 1,
        autoWipeStart: 0,
        ambienceStarted: false,
        droplets: [],
        zoomPhoto: -1,
        photoRects: [],
        embers: Array.from({ length: 18 }, () => ({
          x: 0.78 + Math.random() * 0.2, y: 0.50 + Math.random() * 0.18,
          vy: 0.0005 + Math.random() * 0.001,
          vx: -0.0002 + (Math.random() - 0.5) * 0.0006,
          r: 1.2 + Math.random() * 1.8, ph: Math.random() * 6.28,
        })),
        snow: Array.from({ length: 34 }, () => ({
          x: Math.random(), y: Math.random(),
          r: 1.0 + Math.random() * 1.9, vy: 0.00055 + Math.random() * 0.0009, ph: Math.random() * 6.28,
        })),
      };
      buildFrostLayer();
      meltBtn.hidden = !!(opts.preview || startOpen);
    }

    function schedulePreviewReveal(delayMs) {
      clearTimeout(previewTimer);
      if (opts.reduce) { triggerFullMelt(true); return; }
      previewTimer = setTimeout(() => {
        if (!alive || !st || st.melted) return;
        st.autoWipeStart = performance.now();
      }, delayMs == null ? 1150 : delayMs);
    }

    function triggerFullMelt(instant) {
      if (!st || st.melted) return;
      st.melted = true;
      if (instant || opts.reduce) st.meltAlpha = 0.12;
      if (!opts.preview) {
        if (!st.ambienceStarted) { st.ambienceStarted = true; SFX.startAmbience(1); }
        SFX.setOpenness(1);
        if (!instant) SFX.playWarmBloom();
        if (navigator.vibrate) try { navigator.vibrate(25); } catch (e) {}
      }
      meltBtn.hidden = true;
      if (!openedNotified) {
        openedNotified = true;
        if (opts.onOpen) opts.onOpen();
      }
    }

    function wipe(x, y) {
      if (!opts.preview && !st.ambienceStarted) {
        st.ambienceStarted = true;
        SFX.startAmbience(0);
      }
      if (st.melted) return;

      const brush = Math.max(32, W * 0.12);
      fctx.save();
      fctx.scale(DPR, DPR);
      fctx.globalCompositeOperation = 'destination-out';
      const gr = fctx.createRadialGradient(x, y, brush * 0.2, x, y, brush);
      gr.addColorStop(0, 'rgba(0,0,0,0.92)');
      gr.addColorStop(0.55, 'rgba(0,0,0,0.55)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      fctx.fillStyle = gr;
      fctx.beginPath(); fctx.arc(x, y, brush, 0, Math.PI * 2); fctx.fill();
      fctx.restore();

      if (Math.random() < 0.22) {
        st.droplets.push({ x: x + (Math.random() - 0.5) * 26, y: y + 10, vy: 0.35 + Math.random() * 0.65, r: 1.6 + Math.random() * 2.0, alpha: 0.85 });
      }

      const gx0 = Math.max(0, Math.floor(((x - brush * 0.72) / W) * st.gridW));
      const gx1 = Math.min(st.gridW - 1, Math.floor(((x + brush * 0.72) / W) * st.gridW));
      const gy0 = Math.max(0, Math.floor(((y - brush * 0.72) / H) * st.gridH));
      const gy1 = Math.min(st.gridH - 1, Math.floor(((y + brush * 0.72) / H) * st.gridH));
      for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) st.grid[gy * st.gridW + gx] = 1;

      let count = 0;
      for (let i = 0; i < st.grid.length; i++) count += st.grid[i];
      st.clearedRatio = count / st.grid.length;

      const progress = Math.min(1, st.clearedRatio / 0.36);
      if (!opts.preview) {
        SFX.playWipe(progress);
        SFX.setOpenness(progress);
      }
      if (st.clearedRatio >= 0.36) triggerFullMelt(false);
    }

    function drawScene(now) {
      if (!alive) return;
      const g = bgCtx;
      const fg = fgCtx;
      const flicker = opts.reduce ? 0.94 : (0.88 + 0.12 * Math.sin(now * 0.0085) * Math.sin(now * 0.0155));

      const toName = (cfg.to || '').trim();
      const fromName = (cfg.from || '').trim();
      const headline = (cfg.headline || 'Merry Christmas!').trim();
      const message = (cfg.message || '').trim();

      /* --- 1. PHOTOREALISTIC CABIN HEARTH + LIVE LIGHTING --- */
      g.save();
      g.scale(DPR, DPR);
      g.clearRect(0, 0, W, H);

      if (sharedRoomReady) {
        drawCover(g, sharedRoomImg, 0, 0, W, H);
      } else {
        g.fillStyle = '#24110b'; g.fillRect(0, 0, W, H);
      }

      // Organic firelight flicker right over the real brick hearth
      g.save();
      g.globalCompositeOperation = 'screen';
      const fireX = W * 0.91, fireY = H * 0.59;
      const fGlow = g.createRadialGradient(fireX, fireY, 6, fireX, fireY, W * 0.44);
      fGlow.addColorStop(0, `rgba(255, 195, 90, ${0.34 * flicker})`);
      fGlow.addColorStop(0.4, `rgba(255, 125, 35, ${0.16 * flicker})`);
      fGlow.addColorStop(1, 'rgba(255, 90, 20, 0)');
      g.fillStyle = fGlow;
      g.beginPath(); g.arc(fireX, fireY, W * 0.44, 0, Math.PI * 2); g.fill();

      if (!opts.reduce) {
        TREE_LIGHTS.forEach(([tx, ty], i) => {
          const a = Math.max(0, Math.sin(now * 0.0024 + i * 2.1));
          if (a < 0.25) return;
          const r = Math.max(3, (4 + a * 6.5) * (W / 400));
          const lg = g.createRadialGradient(tx * W, ty * H, 0, tx * W, ty * H, r);
          lg.addColorStop(0, `rgba(255, 244, 195, ${0.7 * a})`);
          lg.addColorStop(0.5, `rgba(255, 205, 105, ${0.26 * a})`);
          lg.addColorStop(1, 'rgba(255, 180, 70, 0)');
          g.fillStyle = lg; g.beginPath(); g.arc(tx * W, ty * H, r, 0, Math.PI * 2); g.fill();
        });
      }
      g.restore();

      if (!opts.reduce) {
        st.embers.forEach((e) => {
          e.y -= e.vy;
          e.x += e.vx + Math.sin(now * 0.002 + e.ph) * 0.00035;
          if (e.y < 0.22 || e.x < 0.62) { e.y = 0.64; e.x = 0.80 + Math.random() * 0.18; }
          const life = Math.max(0, Math.min(1, (e.y - 0.22) * 3));
          const a = life * (0.45 + 0.35 * Math.sin(now * 0.006 + e.ph));
          g.fillStyle = `rgba(255, 205, 110, ${a})`;
          g.beginPath(); g.arc(e.x * W, e.y * H, e.r * (W / 400), 0, Math.PI * 2); g.fill();
        });
      }

      // Warm translucent greeting plaque over upper timber beams (leaves tree & roaring fire unobstructed!)
      const s = W / 380;
      const hasPhotos = photoImgs.length > 0;
      const padX = Math.max(12, W * 0.052);
      const pw = W - padX * 2;
      const ph = hasPhotos ? Math.min(H * 0.42, 195 * s) : Math.min(H * 0.48, 224 * s);
      const py = Math.max(14, H * 0.06);

      g.save();
      g.shadowColor = 'rgba(0, 0, 0, 0.44)'; g.shadowBlur = 20; g.shadowOffsetY = 8;
      g.fillStyle = 'rgba(22, 11, 8, 0.70)';
      g.beginPath(); g.roundRect(padX, py, pw, ph, 15 * s); g.fill();
      g.shadowColor = 'transparent';
      g.strokeStyle = 'rgba(255, 214, 128, 0.5)'; g.lineWidth = 1.4;
      g.beginPath(); g.roundRect(padX + 5 * s, py + 5 * s, pw - 10 * s, ph - 10 * s, 11 * s); g.stroke();

      g.textAlign = 'center';
      const innerW = pw - 32 * s;
      let ty = py + 32 * s;

      const hlFs = Math.max(13, Math.round((message.length > 220 ? 20 : 24) * s));
      g.fillStyle = '#ffd570';
      g.font = `italic 700 ${hlFs}px ${DISPLAY_FONT}`;
      wrapLines(g, headline, innerW, 2).forEach((l) => { g.fillText(l, W * 0.5, ty); ty += hlFs * 1.12; });

      g.fillStyle = 'rgba(255, 214, 128, 0.75)';
      g.fillRect(W * 0.5 - 28 * s, ty - hlFs * 0.52, 56 * s, 1.5);
      ty += 10 * s;

      if (toName) {
        const toFs = Math.max(9.5, Math.round(12.5 * s));
        g.fillStyle = '#fff5e4';
        g.font = `700 ${toFs}px ${BODY_FONT}`;
        g.fillText('Dear ' + toName + ',', W * 0.5, ty);
        ty += toFs * 1.4;
      }

      const msgFs = Math.max(9, Math.round((message.length > 260 ? 10 : message.length > 160 ? 11.2 : 12.4) * s));
      const lineH = msgFs * 1.36;
      const availH = (py + ph - 26 * s) - ty;
      const maxL = Math.max(2, Math.floor(availH / lineH));
      g.fillStyle = 'rgba(255, 244, 226, 0.94)';
      g.font = `500 ${msgFs}px ${BODY_FONT}`;
      wrapLines(g, message, innerW, maxL).forEach((l) => { g.fillText(l, W * 0.5, ty); ty += lineH; });

      if (fromName) {
        const frFs = Math.max(10, Math.round(13.8 * s));
        g.fillStyle = '#ffbe66';
        g.font = `italic 700 ${frFs}px ${DISPLAY_FONT}`;
        YLT.fillSignOff(g, YLT.signOff(cfg.signoff, fromName), W * 0.5, py + ph - 14 * s, innerW, frFs, (px) => `italic 700 ${px}px ${DISPLAY_FONT}`);
      }
      g.restore();

      // Optional Polaroids tucked cleanly in the lower third (tap any photo to zoom!)
      st.photoRects = [];
      if (hasPhotos) {
        const n = photoImgs.length;
        const pyBot = H * 0.835;
        const bw = (n === 1 ? 104 : n === 2 ? 96 : 84) * s;
        const bh = bw * 1.15;
        const layouts = {
          1: [{ x: W * 0.5, y: pyBot, rot: -0.04 }],
          2: [{ x: W * 0.34, y: pyBot, rot: -0.06 }, { x: W * 0.66, y: pyBot + 2, rot: 0.05 }],
          3: [{ x: W * 0.23, y: pyBot + 4, rot: -0.08 }, { x: W * 0.5, y: pyBot - 4, rot: 0.01 }, { x: W * 0.77, y: pyBot + 4, rot: 0.08 }],
        }[n];

        const order = layouts.map((_, i) => i).sort((a, b) => (a === st.zoomPhoto ? 1 : b === st.zoomPhoto ? -1 : 0));
        order.forEach((i) => {
          const sp = layouts[i];
          const isZoom = st.zoomPhoto === i;
          const rec = photoImgs[i];
          g.save();
          g.translate(isZoom ? W * 0.5 : sp.x, isZoom ? H * 0.5 : sp.y);
          g.rotate(isZoom ? 0 : sp.rot);
          const sc = isZoom ? Math.min((W * 0.84) / bw, (H * 0.74) / bh) : 1;
          g.scale(sc, sc);
          g.shadowColor = 'rgba(0, 0, 0, 0.56)'; g.shadowBlur = isZoom ? 30 : 14; g.shadowOffsetY = 7;
          g.fillStyle = '#fffaf0';
          g.beginPath(); g.roundRect(-bw / 2, -bh / 2, bw, bh, 4); g.fill();
          g.shadowColor = 'transparent';
          const pd = bw * 0.075, iw = bw - pd * 2;
          g.save(); g.beginPath(); g.rect(-iw / 2, -bh / 2 + pd, iw, iw); g.clip();
          if (rec && rec.ready) drawCover(g, rec.img, -iw / 2, -bh / 2 + pd, iw, iw);
          else { g.fillStyle = '#e2e6ee'; g.fillRect(-iw / 2, -bh / 2 + pd, iw, iw); }
          g.restore();
          g.restore();
          st.photoRects.push({ x: sp.x - bw / 2, y: sp.y - bh / 2, w: bw, h: bh, idx: i });
        });
      }
      g.restore();

      /* --- 2. ORIGINAL CRISP FROST LAYER + DROPLETS + OUTSIDE SNOW --- */
      if (st.autoWipeStart && !st.melted) {
        const aw = (now - st.autoWipeStart) / 1400;
        const wx = W * (0.5 + Math.sin(aw * Math.PI * 2.5) * 0.3);
        const wy = H * (0.28 + aw * 0.44);
        wipe(wx, wy);
        if (aw >= 1) { st.autoWipeStart = 0; triggerFullMelt(false); }
      }

      fg.clearRect(0, 0, fgCanvas.width, fgCanvas.height);
      fg.save();
      fg.scale(DPR, DPR);

      if (st.melted && st.meltAlpha > 0.12) {
        st.meltAlpha = Math.max(0.12, st.meltAlpha - 0.009);
      }

      if (st.meltAlpha > 0.01) {
        fg.save();
        fg.globalAlpha = st.meltAlpha;
        fg.drawImage(frostLayer, 0, 0, W, H);
        fg.restore();
      }

      if (st.melted) {
        const rim = fg.createRadialGradient(W * 0.5, H * 0.5, W * 0.4, W * 0.5, H * 0.5, H * 0.68);
        rim.addColorStop(0, 'rgba(210, 232, 255, 0)');
        rim.addColorStop(1, 'rgba(210, 232, 255, 0.24)');
        fg.fillStyle = rim; fg.fillRect(0, 0, W, H);
      }

      st.droplets.forEach((d) => {
        d.y += d.vy; d.alpha -= 0.005;
        if (d.alpha <= 0) return;
        fg.fillStyle = `rgba(255, 255, 255, ${d.alpha * 0.72})`;
        fg.beginPath(); fg.arc(d.x, d.y, d.r, 0, Math.PI * 2); fg.fill();
      });
      st.droplets = st.droplets.filter((d) => d.alpha > 0 && d.y < H);

      if (!st.melted) {
        if (!opts.reduce) {
          st.snow.forEach((sn) => {
            sn.y = (sn.y + sn.vy) % 1;
            const sx = (sn.x + Math.sin(now * 0.001 + sn.ph) * 0.014) * W;
            fg.fillStyle = 'rgba(255, 255, 255, 0.74)';
            fg.beginPath(); fg.arc(sx, sn.y * H, sn.r, 0, Math.PI * 2); fg.fill();
          });
        }

        if (st.clearedRatio < 0.04) {
          const pulse = opts.reduce ? 1 : (0.78 + 0.22 * Math.sin(now * 0.0042));
          fg.save();
          fg.textAlign = 'center';
          fg.fillStyle = `rgba(18, 42, 74, ${0.9 * pulse})`;
          fg.font = `italic 700 ${Math.max(15, Math.round(24 * s))}px ${DISPLAY_FONT}`;
          fg.fillText((toName ? 'For ' + toName : 'For you') + ' ❄️', W * 0.5, H * 0.43);
          fg.font = `700 ${Math.max(10, Math.round(13 * s))}px ${BODY_FONT}`;
          fg.fillStyle = `rgba(26, 58, 98, ${0.84 * pulse})`;
          fg.fillText('Rub the frosty glass to peek inside', W * 0.5, H * 0.495);

          if (!opts.reduce) {
            const arcT = (now * 0.0016) % 1;
            const gx = W * 0.5 + Math.cos(arcT * Math.PI * 2) * (46 * s);
            const gy = H * 0.58 + Math.sin(arcT * Math.PI * 2) * (13 * s);
            fg.fillStyle = 'rgba(255, 255, 255, 0.92)';
            fg.beginPath(); fg.arc(gx, gy, 7 * s, 0, Math.PI * 2); fg.fill();
            fg.strokeStyle = 'rgba(26, 58, 98, 0.35)'; fg.lineWidth = 2;
            fg.beginPath(); fg.arc(gx, gy, 13 * s, 0, Math.PI * 2); fg.stroke();
          }
          fg.restore();
        }
      }

      fg.restore();
      raf = requestAnimationFrame(drawScene);
    }

    /* ---- Pointer interaction ---- */
    function localXY(e) {
      const r = fgCanvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    function onDown(e) {
      if (opts.preview) return;
      SFX.ensure();
      const { x, y } = localXY(e);
      pointerDown = true;

      if (st.melted) {
        if (st.zoomPhoto >= 0) { st.zoomPhoto = -1; return; }
        const hit = st.photoRects.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
        if (hit) st.zoomPhoto = hit.idx;
        return;
      }
      try { fgCanvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      wipe(x, y);
    }

    function onMove(e) {
      if (!pointerDown || st.melted) return;
      const { x, y } = localXY(e);
      wipe(x, y);
    }

    function onUp() { pointerDown = false; }

    fgCanvas.addEventListener('pointerdown', onDown);
    fgCanvas.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    meltBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      SFX.ensure();
      triggerFullMelt(false);
    });

    function resize() {
      const r = root.getBoundingClientRect();
      W = Math.max(120, Math.round(r.width));
      H = Math.max(140, Math.round(r.height));
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      [bgCanvas, fgCanvas].forEach((c) => {
        c.width = Math.round(W * DPR);
        c.height = Math.round(H * DPR);
      });
      if (st && !st.melted) buildFrostLayer();
    }

    const ro = new ResizeObserver(resize);
    ro.observe(root);

    syncPhotos(cfg.photos);
    resetState(false);
    resize();
    if (opts.preview) schedulePreviewReveal(1150);
    raf = requestAnimationFrame(drawScene);

    return {
      open: (instant) => triggerFullMelt(!!instant),
      previewReveal: (delayMs) => { SFX.stopAll(); resetState(false); schedulePreviewReveal(delayMs); },
      reset: () => { SFX.stopAll(); resetState(false); },
      update: (next) => {
        cfg = Object.assign({}, cfg, next);
        syncPhotos(cfg.photos);
      },
      dispose: () => {
        alive = false;
        clearTimeout(previewTimer);
        cancelAnimationFrame(raf);
        SFX.stopAll();
        ro.disconnect();
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        container.textContent = '';
      },
    };
  }

  YLT.frost = { create };
})();
