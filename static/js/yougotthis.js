/* Yule Love This: Interactive "You Got This" (Storm Clouds to Alpine Blue Sky) engine.
 *
 * Opens on a real brooding storm-cloud photograph with gentle slanted rain and soft
 * rainfall audio. Swiping parts the storm photo with multi-lobed billowy cloud-edged
 * strokes and drifting vapor wisps, crossfading rainfall into an uplifting D-major-9
 * sunrise swell as the sunlit snowy Alpine peaks, upper-sky sunbeams, greeting card,
 * and optional Polaroids (0-3, tap to zoom) break through.
 *
 * Zero external requests; strict-CSP safe; all user text drawn via Canvas fillText.
 */
(function () {
  const YLT = (window.YLT = window.YLT || {});

  /* ---- Web Audio: soft rainfall -> uplifting D-major-9 clear-sky swell & harp ---- */
  const SFX = (function () {
    let ctx = null, reverb = null;
    let rainSrc = null, rainGain = null, padGain = null, padOscs = [];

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
          const len = Math.floor(ctx.sampleRate * 2.0);
          const buf = ctx.createBuffer(2, len, ctx.sampleRate);
          for (let ch = 0; ch < 2; ch++) {
            const d = buf.getChannelData(ch);
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.3);
          }
          reverb = ctx.createConvolver();
          reverb.buffer = buf;
          const wet = ctx.createGain();
          wet.gain.value = 0.34;
          reverb.connect(wet);
          wet.connect(ctx.destination);
        }
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
      } catch (e) {
        return null;
      }
    }

    function playHarp(freq, t, dur, vol) {
      const c = ensure();
      if (!c) return;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.connect(c.destination);
      if (reverb) g.connect(reverb);
      [[1, 1], [2, 0.22], [3, 0.05]].forEach(([m, a]) => {
        const o = c.createOscillator(), og = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(freq * m, t); og.gain.value = a;
        o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 0.05);
      });
    }

    function startStormAudio(initialClear) {
      const c = ensure();
      if (!c || rainSrc) return;
      const cl = Math.max(0, Math.min(1, initialClear || 0));

      const len = c.sampleRate * 3;
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        d[i] = (b0 + b1 + b2 + white * 0.06) * 0.65;
      }
      rainSrc = c.createBufferSource();
      rainSrc.buffer = buf;
      rainSrc.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1080; bp.Q.value = 0.65;
      rainGain = c.createGain();
      rainGain.gain.setValueAtTime(0.001, c.currentTime);
      rainGain.gain.linearRampToValueAtTime(Math.max(0.0001, 0.22 * (1 - cl)), c.currentTime + 0.45);
      rainSrc.connect(bp); bp.connect(rainGain); rainGain.connect(c.destination);
      rainSrc.start();

      padGain = c.createGain();
      padGain.gain.setValueAtTime(0.001, c.currentTime);
      padGain.gain.linearRampToValueAtTime(0.002 + cl * 0.068, c.currentTime + 0.5);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 1150;
      padGain.connect(lp); lp.connect(c.destination);
      if (reverb) lp.connect(reverb);

      padOscs = [146.83, 220.0, 293.66, 369.99, 440.0, 659.25].map((f) => {
        const o = c.createOscillator(), og = c.createGain();
        o.type = 'triangle'; o.frequency.value = f; og.gain.value = 0.14;
        o.connect(og); og.connect(padGain); o.start();
        return o;
      });
    }

    function setClearLevel(v) {
      if (!ctx) return;
      const s = Math.max(0, Math.min(1, v));
      if (rainGain) rainGain.gain.setTargetAtTime(Math.max(0.0001, 0.22 * (1 - s * 0.97)), ctx.currentTime, 0.2);
      if (padGain) padGain.gain.setTargetAtTime(0.004 + s * 0.066, ctx.currentTime, 0.24);
    }

    let lastChime = 0;
    function playCloudPart(progress) {
      const c = ensure();
      if (!c) return;
      const now = performance.now();
      if (now - lastChime < 160) return;
      lastChime = now;
      const notes = [293.66, 369.99, 440.0, 587.33, 659.25, 739.99, 880.0];
      const idx = Math.min(notes.length - 1, Math.floor(progress * notes.length));
      playHarp(notes[idx], c.currentTime, 1.1, 0.04);
    }

    function playClearSkyBloom() {
      const c = ensure();
      if (!c) return;
      const t = c.currentTime;
      [293.66, 369.99, 440.0, 554.37, 587.33, 659.25, 739.99, 880.0, 1174.66].forEach((f, i) => {
        playHarp(f, t + i * 0.105, 2.3, 0.075);
      });
    }

    function playSunRipple() {
      const c = ensure();
      if (!c) return;
      const notes = [587.33, 659.25, 739.99, 880.0, 1174.66];
      playHarp(notes[Math.floor(Math.random() * notes.length)], c.currentTime, 1.4, 0.052);
    }

    function stopAll() {
      if (rainSrc) { try { rainSrc.stop(); } catch (e) { /* ignore */ } rainSrc = null; }
      padOscs.forEach((o) => { try { o.stop(); } catch (e) { /* ignore */ } });
      padOscs = [];
      if (rainGain && ctx) { try { rainGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04); } catch (e) { /* ignore */ } }
      if (padGain && ctx) { try { padGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04); } catch (e) { /* ignore */ } }
      rainGain = null;
      padGain = null;
    }

    if (YLT.music && typeof YLT.music.stop === 'function' && !YLT.music.__ygtHooked) {
      const origStop = YLT.music.stop;
      YLT.music.stop = function () {
        stopAll();
        return origStop.apply(this, arguments);
      };
      YLT.music.__ygtHooked = true;
    }

    return { ensure, startStormAudio, setClearLevel, playCloudPart, playClearSkyBloom, playSunRipple, stopAll };
  })();

  /* ---- Shared real photographs (sunlit Alpine peaks + brooding storm clouds) ---- */
  function assetUrl(metaName, fallback) {
    const m = document.querySelector('meta[name="' + metaName + '"]');
    return (m && m.content) || fallback;
  }

  const sharedSkyImg = new Image();
  let sharedSkyReady = false;
  sharedSkyImg.onload = () => { sharedSkyReady = true; };
  sharedSkyImg.src = assetUrl('ylt-ygt-sky', '/static/img/you-got-this-sky.jpg');

  const sharedStormImg = new Image();
  let sharedStormReady = false;
  const stormReadyCallbacks = [];
  sharedStormImg.onload = () => {
    sharedStormReady = true;
    stormReadyCallbacks.forEach((fn) => fn());
    stormReadyCallbacks.length = 0;
  };
  sharedStormImg.src = assetUrl('ylt-ygt-storm', '/static/img/you-got-this-storm.jpg');

  // Shared soft cotton-cloud wisp sprite for parting vapor puffs
  const wispSprite = (function () {
    const c = document.createElement('canvas');
    c.width = 160; c.height = 120;
    const g = c.getContext('2d');
    [[80, 62, 42], [48, 66, 30], [112, 66, 32], [68, 46, 28], [98, 48, 26]].forEach(([bx, by, br]) => {
      const gr = g.createRadialGradient(bx, by - br * 0.2, br * 0.1, bx, by, br);
      gr.addColorStop(0, 'rgba(186, 202, 222, 0.55)');
      gr.addColorStop(0.55, 'rgba(92, 112, 138, 0.30)');
      gr.addColorStop(1, 'rgba(40, 56, 78, 0)');
      g.fillStyle = gr;
      g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill();
    });
    return c;
  })();

  const DISPLAY_FONT = '"YLT Display", Georgia, "Times New Roman", serif';
  const BODY_FONT = '"YLT Body", system-ui, -apple-system, sans-serif';
  const GRID_COLS = 22, GRID_ROWS = 26;
  const CLEAR_THRESHOLD = 0.36;

  function drawCover(g, img, x, y, w, h, biasX, biasY) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const s = Math.max(w / iw, h / ih);
    const dw = iw * s, dh = ih * s;
    g.drawImage(img, x + (w - dw) * (biasX == null ? 0.5 : biasX), y + (h - dh) * (biasY == null ? 0.5 : biasY), dw, dh);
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
   * CREATE AN INTERACTIVE "YOU GOT THIS" INSTANCE
   * ========================================================================= */
  function create(container, initialCfg, opts) {
    opts = Object.assign({ preview: false, reduce: false, onOpen: null }, opts || {});
    let cfg = Object.assign({ headline: "You've Got This!", to: '', from: '', message: '', photos: [], emoji: [] }, initialCfg);

    container.textContent = '';
    const root = document.createElement('div');
    root.className = 'ylt-ygt-root';

    const canvas = document.createElement('canvas');
    canvas.className = 'ylt-ygt-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    root.append(canvas);

    // Accessible tap-to-clear button at bottom while storm clouds cover the sky
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'ylt-cr-btn';
    clearBtn.textContent = '☀️ Or tap to clear the sky';
    if (opts.preview) clearBtn.hidden = true;
    root.append(clearBtn);

    container.append(root);

    const ctx = canvas.getContext('2d');
    const stormLayer = document.createElement('canvas');
    const sctx = stormLayer.getContext('2d');

    let W = 380, H = 448, DPR = 2;
    let raf = 0, alive = true, pointerDown = false, lastX = 0, lastY = 0;
    let openedNotified = false, previewTimer = 0, lastFrame = performance.now();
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

    function paintStormLayer() {
      stormLayer.width = Math.max(1, Math.round(W * DPR));
      stormLayer.height = Math.max(1, Math.round(H * DPR));
      sctx.save();
      sctx.scale(DPR, DPR);
      sctx.globalCompositeOperation = 'source-over';
      sctx.clearRect(0, 0, W, H);

      if (sharedStormReady) {
        drawCover(sctx, sharedStormImg, 0, 0, W, H, 0.48, 0.42);
        const vig = sctx.createLinearGradient(0, 0, 0, H);
        vig.addColorStop(0, 'rgba(8, 15, 26, 0.28)');
        vig.addColorStop(0.5, 'rgba(10, 18, 30, 0.10)');
        vig.addColorStop(1, 'rgba(8, 16, 28, 0.38)');
        sctx.fillStyle = vig;
        sctx.fillRect(0, 0, W, H);
      } else {
        const bg = sctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#131f2e'); bg.addColorStop(0.6, '#28394c'); bg.addColorStop(1, '#182433');
        sctx.fillStyle = bg; sctx.fillRect(0, 0, W, H);
      }
      sctx.restore();
    }

    if (!sharedStormReady) {
      stormReadyCallbacks.push(() => {
        if (alive && st && !st.swiped && !st.parted) paintStormLayer();
      });
    }

    function resetState(startOpen) {
      clearTimeout(previewTimer);
      openedNotified = false;
      st = {
        grid: new Uint8Array(GRID_COLS * GRID_ROWS),
        clearedCells: startOpen ? GRID_COLS * GRID_ROWS : 0,
        clearedRatio: startOpen ? 1 : 0,
        parted: !!startOpen,
        swiped: !!startOpen,
        stormAlpha: startOpen ? 0 : 1,
        stormSpread: startOpen ? 1 : 0,
        reveal: startOpen ? 1 : 0,
        autoWipeStart: 0,
        autoPrevX: 0,
        autoPrevY: 0,
        audioOn: false,
        wisps: [],
        rain: Array.from({ length: 58 }, () => ({
          x: Math.random(), y: Math.random(),
          len: 11 + Math.random() * 14,
          spd: 0.6 + Math.random() * 0.42,
        })),
        motes: Array.from({ length: 22 }, () => ({
          x: Math.random(), y: Math.random(),
          r: 1.0 + Math.random() * 1.8,
          vy: -0.006 - Math.random() * 0.011,
          ph: Math.random() * 6.28,
        })),
        ripples: [],
        zoomPhoto: -1,
        photoRects: [],
      };
      paintStormLayer();
      clearBtn.hidden = !!(opts.preview || startOpen);
    }

    function schedulePreviewReveal(delayMs) {
      clearTimeout(previewTimer);
      if (opts.reduce) { triggerFullClear(true); return; }
      previewTimer = setTimeout(() => {
        if (!alive || !st || st.parted) return;
        st.autoWipeStart = performance.now();
        st.autoPrevX = W * 0.5;
        st.autoPrevY = H * 0.26;
      }, delayMs == null ? 1150 : delayMs);
    }

    function triggerFullClear(instant) {
      if (!st || st.parted) return;
      st.parted = true;
      st.swiped = true;
      if (instant || opts.reduce) {
        st.stormAlpha = 0;
        st.stormSpread = 1;
        st.reveal = 1;
      }
      if (!opts.preview) {
        if (!st.audioOn) { st.audioOn = true; SFX.startStormAudio(st.clearedRatio); }
        SFX.setClearLevel(1);
        if (!instant) SFX.playClearSkyBloom();
        if (navigator.vibrate) try { navigator.vibrate(22); } catch (e) { /* ignore */ }
      }
      clearBtn.hidden = true;
      if (!openedNotified) {
        openedNotified = true;
        if (opts.onOpen) opts.onOpen();
      }
    }

    function stampCloudHole(x, y, radius) {
      sctx.save();
      sctx.scale(DPR, DPR);
      sctx.globalCompositeOperation = 'destination-out';
      const lobes = [
        [0, 0, radius],
        [-radius * 0.42, -radius * 0.12, radius * 0.72],
        [radius * 0.44, radius * 0.1, radius * 0.70],
        [-radius * 0.14, radius * 0.36, radius * 0.64],
        [radius * 0.18, -radius * 0.34, radius * 0.62],
      ];
      for (let i = 0; i < lobes.length; i++) {
        const [ox, oy, r] = lobes[i];
        const gx = x + ox + (Math.random() - 0.5) * 6;
        const gy = y + oy + (Math.random() - 0.5) * 6;
        const gr = sctx.createRadialGradient(gx, gy, r * 0.15, gx, gy, r);
        gr.addColorStop(0, 'rgba(0,0,0,0.92)');
        gr.addColorStop(0.55, 'rgba(0,0,0,0.52)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        sctx.fillStyle = gr;
        sctx.beginPath();
        sctx.arc(gx, gy, r, 0, Math.PI * 2);
        sctx.fill();
      }
      sctx.restore();

      const cMin = Math.max(0, Math.floor(((x - radius * 0.85) / W) * GRID_COLS));
      const cMax = Math.min(GRID_COLS - 1, Math.floor(((x + radius * 0.85) / W) * GRID_COLS));
      const rMin = Math.max(0, Math.floor(((y - radius * 0.85) / H) * GRID_ROWS));
      const rMax = Math.min(GRID_ROWS - 1, Math.floor(((y + radius * 0.85) / H) * GRID_ROWS));
      for (let rr = rMin; rr <= rMax; rr++) {
        const cy = ((rr + 0.5) / GRID_ROWS) * H;
        for (let cc = cMin; cc <= cMax; cc++) {
          const idx = rr * GRID_COLS + cc;
          if (st.grid[idx]) continue;
          const cx = ((cc + 0.5) / GRID_COLS) * W;
          if (Math.hypot(cx - x, cy - y) <= radius * 0.88) {
            st.grid[idx] = 1;
            st.clearedCells++;
          }
        }
      }
      st.clearedRatio = st.clearedCells / (GRID_COLS * GRID_ROWS);
    }

    function swipeStorm(x0, y0, x1, y1) {
      if (!st || st.parted) return;
      if (!opts.preview && !st.audioOn) {
        st.audioOn = true;
        SFX.startStormAudio(0);
      }
      st.swiped = true;

      const dx = x1 - x0, dy = y1 - y0;
      const dist = Math.hypot(dx, dy);
      const radius = Math.max(36, Math.min(60, W * 0.135));
      const steps = Math.max(1, Math.ceil(dist / 14));

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        stampCloudHole(x0 + dx * t, y0 + dy * t, radius);
      }

      if (!opts.reduce && dist > 4 && st.wisps.length < 24) {
        const side = dx >= 0 ? 1 : -1;
        st.wisps.push({
          x: x1 + (Math.random() - 0.5) * 24,
          y: y1 + (Math.random() - 0.5) * 18,
          vx: dx * 1.1 + side * (20 + Math.random() * 22),
          vy: dy * 0.6 - (8 + Math.random() * 12),
          size: (66 + Math.random() * 48) * (W / 380),
          alpha: 0.42,
        });
      }

      const progress = Math.min(1, st.clearedRatio / CLEAR_THRESHOLD);
      if (!opts.preview) {
        SFX.setClearLevel(progress * 0.85);
        SFX.playCloudPart(progress);
      }
      if (st.clearedRatio >= CLEAR_THRESHOLD) {
        triggerFullClear(false);
      }
    }

    function drawSunbeams(g, now, intensity) {
      if (intensity < 0.02 || opts.reduce) return;
      g.save();
      g.globalCompositeOperation = 'lighter';
      const ox = W * 0.82, oy = -H * 0.06;
      for (let i = 0; i < 6; i++) {
        const baseAng = Math.PI * 0.58 + (i / 5) * Math.PI * 0.34;
        const sway = Math.sin(now * 0.00035 + i * 1.4) * 0.022;
        const ang = baseAng + sway;
        const len = H * 1.15;
        const spread = 0.045 + (i % 2) * 0.022;
        const alpha = intensity * (0.065 + 0.025 * Math.sin(now * 0.0009 + i * 1.9));

        const gr = g.createLinearGradient(ox, oy, ox + Math.cos(ang) * len, oy + Math.sin(ang) * len);
        gr.addColorStop(0, `rgba(255, 248, 220, ${alpha * 1.35})`);
        gr.addColorStop(0.5, `rgba(255, 232, 175, ${alpha * 0.45})`);
        gr.addColorStop(1, 'rgba(255, 225, 155, 0)');
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(ox, oy);
        g.lineTo(ox + Math.cos(ang - spread) * len, oy + Math.sin(ang - spread) * len);
        g.lineTo(ox + Math.cos(ang + spread) * len, oy + Math.sin(ang + spread) * len);
        g.closePath();
        g.fill();
      }
      g.restore();
    }

    function drawScene(now) {
      if (!alive) return;
      const dt = Math.min(0.05, Math.max(0.004, (now - lastFrame) / 1000));
      lastFrame = now;

      if (st.autoWipeStart && !st.parted) {
        const aw = (now - st.autoWipeStart) / 1400;
        const wx = W * (0.5 + Math.sin(aw * Math.PI * 2.4) * 0.31);
        const wy = H * (0.26 + aw * 0.46);
        swipeStorm(st.autoPrevX, st.autoPrevY, wx, wy);
        st.autoPrevX = wx;
        st.autoPrevY = wy;
        if (aw >= 1) { st.autoWipeStart = 0; triggerFullClear(false); }
      }

      if (st.parted) {
        st.stormAlpha = Math.max(0, st.stormAlpha - dt * 0.48);
        st.stormSpread = Math.min(1, st.stormSpread + dt * 0.45);
        st.reveal = Math.min(1, st.reveal + dt * 0.52);
      }

      const skyOpen = st.parted
        ? Math.min(1, 0.38 + (1 - st.stormAlpha) * 0.62)
        : Math.min(0.85, (st.clearedRatio / CLEAR_THRESHOLD) * 0.75);

      const g = ctx;
      const s = W / 380;
      const toName = (cfg.to || '').trim();
      const fromName = (cfg.from || '').trim();
      const headline = (cfg.headline || "You've Got This!").trim();
      const message = (cfg.message || '').trim();

      g.save();
      g.scale(DPR, DPR);
      g.clearRect(0, 0, W, H);

      // 1. Real sunlit snowy Alpine mountain vista
      if (sharedSkyReady) {
        drawCover(g, sharedSkyImg, 0, 0, W, H, 0.52, 0.44);
      } else {
        const sky = g.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#0a6ec2'); sky.addColorStop(0.5, '#7cc0ee'); sky.addColorStop(1, '#eef6ff');
        g.fillStyle = sky; g.fillRect(0, 0, W, H);
      }

      // 2. Subtle warm sunlight shafts from upper-right sky
      drawSunbeams(g, now, skyOpen);

      // 3. Calm, slow alpine sunlit sparkle motes
      if (!opts.reduce && skyOpen > 0.25) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        st.motes.forEach((m) => {
          m.y += m.vy * dt;
          m.x += Math.sin(now * 0.00055 + m.ph) * 0.003 * dt;
          if (m.y < -0.04) { m.y = 1.04; m.x = Math.random(); }
          const a = skyOpen * (0.16 + 0.18 * Math.sin(now * 0.0018 + m.ph));
          const mr = m.r * 2.4 * s;
          const gr = g.createRadialGradient(m.x * W, m.y * H, 0, m.x * W, m.y * H, mr);
          gr.addColorStop(0, `rgba(255, 252, 232, ${a})`);
          gr.addColorStop(1, 'rgba(255, 235, 175, 0)');
          g.fillStyle = gr;
          g.beginPath(); g.arc(m.x * W, m.y * H, mr, 0, Math.PI * 2); g.fill();
        });
        g.restore();
      }

      // 4. Greeting card & Polaroids glide in once sky opens
      if (st.reveal > 0.08) {
        const cardFade = Math.max(0, Math.min(1, (st.reveal - 0.12) / 0.58));
        const ease = 1 - Math.pow(1 - cardFade, 3);
        const hasPhotos = photoImgs.length > 0;
        const padX = Math.max(12, W * 0.055);
        const cardW = W - padX * 2;
        const cardH = hasPhotos ? Math.min(H * 0.42, 194 * s) : Math.min(H * 0.49, 224 * s);
        const cardY = hasPhotos ? Math.max(18, H * 0.115) : (H - cardH) * 0.46;

        g.save();
        g.globalAlpha = ease;
        g.translate(W * 0.5, cardY + cardH / 2 + (1 - ease) * 16 * s);
        g.shadowColor = 'rgba(12, 32, 58, 0.30)'; g.shadowBlur = 24; g.shadowOffsetY = 9;
        const cg = g.createLinearGradient(-cardW / 2, -cardH / 2, cardW / 2, cardH / 2);
        cg.addColorStop(0, 'rgba(255, 253, 249, 0.93)');
        cg.addColorStop(1, 'rgba(246, 249, 255, 0.91)');
        g.fillStyle = cg;
        g.beginPath(); g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16 * s); g.fill();
        g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(218, 152, 48, 0.65)'; g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(-cardW / 2 + 6 * s, -cardH / 2 + 6 * s, cardW - 12 * s, cardH - 12 * s, 11 * s); g.stroke();

        g.textAlign = 'center';
        const innerW = cardW - 32 * s;
        let ty = -cardH / 2 + 34 * s;

        const hlFs = Math.max(13, Math.round((message.length > 220 ? 20 : 25) * s));
        g.fillStyle = '#0f4c81';
        g.font = `italic 700 ${hlFs}px ${DISPLAY_FONT}`;
        wrapLines(g, headline, innerW, 2).forEach((l) => { g.fillText(l, 0, ty); ty += hlFs * 1.12; });

        g.fillStyle = 'rgba(218, 152, 48, 0.78)';
        g.fillRect(-30 * s, ty - hlFs * 0.52, 60 * s, 1.6);
        ty += 11 * s;

        if (toName) {
          const toFs = Math.max(9.5, Math.round(12.8 * s));
          g.fillStyle = '#1b314a';
          g.font = `700 ${toFs}px ${BODY_FONT}`;
          g.fillText('Dear ' + toName + ',', 0, ty);
          ty += toFs * 1.42;
        }

        const msgFs = Math.max(9, Math.round((message.length > 260 ? 10 : message.length > 160 ? 11.2 : 12.5) * s));
        const lineH = msgFs * 1.38;
        const availH = (cardH / 2 - 28 * s) - ty;
        const maxL = Math.max(2, Math.floor(availH / lineH));
        g.fillStyle = '#334a62';
        g.font = `500 ${msgFs}px ${BODY_FONT}`;
        wrapLines(g, message, innerW, maxL).forEach((l) => { g.fillText(l, 0, ty); ty += lineH; });

        if (fromName) {
          const frFs = Math.max(10, Math.round(13.8 * s));
          g.fillStyle = '#c46c18';
          g.font = `italic 700 ${frFs}px ${DISPLAY_FONT}`;
          YLT.fillSignOff(g, YLT.signOff(cfg.signoff, fromName) + ' ☀️', 0, cardH / 2 - 14 * s, innerW, frFs, (px) => `italic 700 ${px}px ${DISPLAY_FONT}`);
        }
        g.restore();

        // Optional Polaroids tucked cleanly over the sunlit foreground snow
        st.photoRects = [];
        if (hasPhotos) {
          const pFade = Math.max(0, Math.min(1, (st.reveal - 0.36) / 0.56));
          const pEase = 1 - Math.pow(1 - pFade, 3);
          if (pEase > 0.01) {
            const n = photoImgs.length;
            const pyBot = H * 0.805;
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
              g.globalAlpha = pEase;
              g.translate(isZoom ? W * 0.5 : sp.x, isZoom ? H * 0.5 : sp.y + (1 - pEase) * 16 * s);
              g.rotate(isZoom ? 0 : sp.rot);
              const sc = isZoom ? Math.min((W * 0.84) / bw, (H * 0.74) / bh) : 1;
              g.scale(sc, sc);
              g.shadowColor = 'rgba(14, 34, 62, 0.38)'; g.shadowBlur = isZoom ? 30 : 14; g.shadowOffsetY = 7;
              g.fillStyle = '#fffdf8';
              g.beginPath(); g.roundRect(-bw / 2, -bh / 2, bw, bh, 4); g.fill();
              g.shadowColor = 'transparent';
              const pd = bw * 0.075, iw = bw - pd * 2;
              g.save(); g.beginPath(); g.rect(-iw / 2, -bh / 2 + pd, iw, iw); g.clip();
              if (rec && rec.ready) drawCover(g, rec.img, -iw / 2, -bh / 2 + pd, iw, iw);
              else { g.fillStyle = '#dce6f2'; g.fillRect(-iw / 2, -bh / 2 + pd, iw, iw); }
              g.restore();
              g.restore();
              st.photoRects.push({ x: sp.x - bw / 2, y: sp.y - bh / 2, w: bw, h: bh, idx: i });
            });
          }
        }
      }

      // 5. Real brooding storm-cloud photo layer (wiped/parted directly by user's swipe!)
      if (st.stormAlpha > 0.005) {
        g.save();
        g.globalAlpha = st.stormAlpha;
        const sc = 1 + st.stormSpread * 0.08;
        g.translate(W * 0.5, H * 0.5);
        g.scale(sc, sc);
        g.drawImage(stormLayer, -W * 0.5, -H * 0.5, W, H);
        g.restore();
      }

      // 6. Soft drifting cloud-edge vapor wisps pushed outward as you swipe
      st.wisps.forEach((w) => {
        w.x += w.vx * dt;
        w.y += w.vy * dt;
        w.vx *= Math.pow(0.28, dt);
        w.vy *= Math.pow(0.28, dt);
        w.size += 24 * dt * s;
        w.alpha -= 0.42 * dt;
        if (w.alpha <= 0) return;
        g.save();
        g.globalAlpha = Math.max(0, w.alpha);
        g.drawImage(wispSprite, w.x - w.size * 0.5, w.y - w.size * 0.375, w.size, w.size * 0.75);
        g.restore();
      });
      st.wisps = st.wisps.filter((w) => w.alpha > 0);

      // 7. Gentle storm rain streaks (fade smoothly away as sunlight breaks through)
      const rainAlpha = Math.max(0, st.stormAlpha * (1 - skyOpen * 0.85));
      if (!opts.reduce && rainAlpha > 0.015) {
        g.save();
        g.strokeStyle = `rgba(215, 232, 250, ${0.34 * rainAlpha})`;
        g.lineWidth = 1.05;
        g.lineCap = 'round';
        st.rain.forEach((rn) => {
          rn.y += rn.spd * dt;
          rn.x -= rn.spd * 0.16 * dt;
          if (rn.y > 1.05) { rn.y = -0.05; rn.x = Math.random() * 1.15; }
          const rx = rn.x * W, ry = rn.y * H;
          g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx - rn.len * 0.16, ry + rn.len); g.stroke();
        });
        g.restore();
      }

      // 8. Gentle Storm Prompt before first swipe
      if (!st.parted && !st.swiped) {
        const pulse = opts.reduce ? 1 : (0.8 + 0.2 * Math.sin(now * 0.0038));
        g.save();
        g.textAlign = 'center';
        g.shadowColor = 'rgba(6, 12, 22, 0.85)'; g.shadowBlur = 16;
        g.fillStyle = `rgba(255, 250, 238, ${0.96 * pulse})`;
        g.font = `italic 700 ${Math.max(15, Math.round(25 * s))}px ${DISPLAY_FONT}`;
        g.fillText((toName ? 'For ' + toName : 'For you') + ' ☀️', W * 0.5, H * 0.42);
        g.fillStyle = `rgba(226, 238, 252, ${0.9 * pulse})`;
        g.font = `600 ${Math.max(10, Math.round(13.2 * s))}px ${BODY_FONT}`;
        g.fillText('Swipe to push the storm clouds away', W * 0.5, H * 0.485);

        if (!opts.reduce) {
          const t = (now * 0.0008) % 1;
          const spread = (16 + t * 50) * s;
          const a = Math.sin(t * Math.PI);
          g.strokeStyle = `rgba(255, 232, 165, ${0.78 * a})`; g.lineWidth = 2;
          g.beginPath(); g.arc(W * 0.5 - spread, H * 0.56, 6.5 * s, 0, Math.PI * 2); g.stroke();
          g.beginPath(); g.arc(W * 0.5 + spread, H * 0.56, 6.5 * s, 0, Math.PI * 2); g.stroke();
        }
        g.restore();
      }

      // 9. Interactive sunlit ripples when tapping the open sky
      if (st.ripples.length) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        st.ripples.forEach((rp) => {
          rp.r += 88 * dt * s;
          rp.alpha -= 0.72 * dt;
          if (rp.alpha <= 0) return;
          g.strokeStyle = `rgba(255, 242, 185, ${rp.alpha})`;
          g.lineWidth = 2;
          g.beginPath(); g.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2); g.stroke();
        });
        st.ripples = st.ripples.filter((rp) => rp.alpha > 0);
        g.restore();
      }

      g.restore();
      raf = requestAnimationFrame(drawScene);
    }

    /* ---- Pointer interaction ---- */
    function localXY(e) {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    function onDown(e) {
      if (opts.preview) return;
      SFX.ensure();
      const { x, y } = localXY(e);
      pointerDown = true;
      lastX = x; lastY = y;

      if (st.parted) {
        if (st.zoomPhoto >= 0) { st.zoomPhoto = -1; return; }
        const hit = st.photoRects.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
        if (hit) st.zoomPhoto = hit.idx;
        else {
          st.ripples.push({ x, y, r: 8, alpha: 0.85 });
          SFX.playSunRipple();
        }
        return;
      }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      swipeStorm(x, y, x + 0.1, y + 0.1);
    }

    function onMove(e) {
      if (!pointerDown || st.parted) return;
      const { x, y } = localXY(e);
      swipeStorm(lastX, lastY, x, y);
      lastX = x; lastY = y;
    }

    function onUp() { pointerDown = false; }

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    clearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      SFX.ensure();
      triggerFullClear(false);
    });

    function resize() {
      const r = root.getBoundingClientRect();
      W = Math.max(120, Math.round(r.width));
      H = Math.max(140, Math.round(r.height));
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      if (st && !st.parted && !st.swiped) paintStormLayer();
    }

    const ro = new ResizeObserver(resize);
    ro.observe(root);

    syncPhotos(cfg.photos);
    resetState(false);
    resize();
    if (opts.preview) schedulePreviewReveal(1150);
    lastFrame = performance.now();
    raf = requestAnimationFrame(drawScene);

    return {
      open: (instant) => triggerFullClear(!!instant),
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

  YLT.youGotThis = { create };
})();
