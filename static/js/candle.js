/* Yule Love This: Interactive "Christmas Candle" (Touch the Match to Light the Candle) engine.
 *
 * Opens on a twilight unlit companion of the real crimson pillar candle, frosted spruce,
 * and holly berries photograph. Dragging the lit wooden match dynamically illuminates the
 * dark table in real time; touching the braided cotton wick blooms warm golden candlelight
 * seamlessly into the real lit photograph with soft celesta/harp harmonic swell, living
 * flame shimmer, translucent greeting card below the flame, and tap-to-zoom Polaroids (0-3).
 *
 * Zero external requests; strict-CSP safe; all user text drawn via Canvas fillText.
 */
(function () {
  const YLT = (window.YLT = window.YLT || {});

  /* ---- Web Audio: match strike -> soft wick fwoosh -> warm candlelit F-major-9 bloom ---- */
  const SFX = (function () {
    let ctx = null, reverb = null;
    let padGain = null, padOscs = [];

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
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
          }
          reverb = ctx.createConvolver();
          reverb.buffer = buf;
          const wet = ctx.createGain();
          wet.gain.value = 0.35;
          reverb.connect(wet);
          wet.connect(ctx.destination);
        }
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
      } catch (e) {
        return null;
      }
    }

    function playChime(freq, t, dur, vol) {
      const c = ensure();
      if (!c) return;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.connect(c.destination);
      if (reverb) g.connect(reverb);
      [[1, 1], [2, 0.24], [3, 0.06]].forEach(([m, a]) => {
        const o = c.createOscillator(), og = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(freq * m, t); og.gain.value = a;
        o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 0.05);
      });
    }

    function playMatchGrab() {
      const c = ensure();
      if (!c) return;
      const len = Math.floor(c.sampleRate * 0.15);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
      const src = c.createBufferSource(); src.buffer = buf;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 1.4;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.08, c.currentTime + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.15);
      src.connect(bp); bp.connect(g); g.connect(c.destination);
      src.start();
    }

    function playCandleIgnite() {
      const c = ensure();
      if (!c) return;
      const t = c.currentTime;
      const len = Math.floor(c.sampleRate * 0.42);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < len; i++) {
        b0 = 0.96 * b0 + (Math.random() * 2 - 1) * 0.14;
        d[i] = b0 * Math.pow(1 - i / len, 1.4);
      }
      const src = c.createBufferSource(); src.buffer = buf;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, t);
      lp.frequency.exponentialRampToValueAtTime(1400, t + 0.12);
      lp.frequency.exponentialRampToValueAtTime(320, t + 0.42);
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.26, t + 0.07);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      src.connect(lp); lp.connect(g); g.connect(c.destination);
      src.start();

      [174.61, 261.63, 329.63, 349.23, 440.0, 523.25, 659.25, 783.99].forEach((f, i) => {
        playChime(f, t + 0.12 + i * 0.115, 2.4, 0.07);
      });

      stopAll();
      padGain = c.createGain();
      padGain.gain.setValueAtTime(0.0001, t);
      padGain.gain.linearRampToValueAtTime(0.045, t + 1.0);
      padGain.gain.exponentialRampToValueAtTime(0.0001, t + 4.8);
      const plp = c.createBiquadFilter(); plp.type = 'lowpass'; plp.frequency.value = 780;
      padGain.connect(plp); plp.connect(c.destination);
      if (reverb) plp.connect(reverb);
      padOscs = [174.61, 220.0, 261.63, 329.63, 392.0].map((f) => {
        const o = c.createOscillator(), og = c.createGain();
        o.type = 'triangle'; o.frequency.value = f; og.gain.value = 0.14;
        o.connect(og); og.connect(padGain); o.start(t); o.stop(t + 5.0);
        return o;
      });
    }

    function playGentleFlicker() {
      const c = ensure();
      if (!c) return;
      const notes = [523.25, 659.25, 783.99, 880.0];
      playChime(notes[Math.floor(Math.random() * notes.length)], c.currentTime, 1.3, 0.042);
    }

    function stopAll() {
      padOscs.forEach((o) => { try { o.stop(); } catch (e) { /* ignore */ } });
      padOscs = [];
      if (padGain && ctx) { try { padGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); } catch (e) { /* ignore */ } }
      padGain = null;
    }

    if (YLT.music && typeof YLT.music.stop === 'function' && !YLT.music.__candleHooked) {
      const origStop = YLT.music.stop;
      YLT.music.stop = function () {
        stopAll();
        return origStop.apply(this, arguments);
      };
      YLT.music.__candleHooked = true;
    }

    return { ensure, playMatchGrab, playCandleIgnite, playGentleFlicker, stopAll };
  })();

  /* ---- Shared lit & unlit candle photographs ---- */
  function assetUrl(metaName, fallback) {
    const m = document.querySelector('meta[name="' + metaName + '"]');
    return (m && m.content) || fallback;
  }

  const sharedLitImg = new Image();
  let sharedLitReady = false;
  sharedLitImg.onload = () => { sharedLitReady = true; };
  sharedLitImg.src = assetUrl('ylt-candle-lit', '/static/img/candle-lit.jpg');

  const sharedUnlitImg = new Image();
  let sharedUnlitReady = false;
  sharedUnlitImg.onload = () => { sharedUnlitReady = true; };
  sharedUnlitImg.src = assetUrl('ylt-candle-unlit', '/static/img/candle-unlit.jpg');

  // Exact pixel-calibrated wick & cover geometry for 1024x700 candle photos
  const WICK_U = 676.5 / 1024;
  const WICK_V = 207 / 700;
  const COVER_BIAS_X = 0.60;
  const COVER_BIAS_Y = 0.50;

  const DISPLAY_FONT = '"YLT Display", Georgia, "Times New Roman", serif';
  const BODY_FONT = '"YLT Body", system-ui, -apple-system, sans-serif';

  function getCoverRect(iw, ih, w, h, biasX, biasY) {
    const s = Math.max(w / iw, h / ih);
    const dw = iw * s, dh = ih * s;
    return { dx: (w - dw) * (biasX == null ? 0.5 : biasX), dy: (h - dh) * (biasY == null ? 0.5 : biasY), dw, dh };
  }

  function drawCover(g, img, x, y, w, h, biasX, biasY) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const r = getCoverRect(iw, ih, w, h, biasX, biasY);
    g.drawImage(img, x + r.dx, y + r.dy, r.dw, r.dh);
  }

  function getWickPos(W, H) {
    const r = getCoverRect(1024, 700, W, H, COVER_BIAS_X, COVER_BIAS_Y);
    return { x: r.dx + WICK_U * r.dw, y: r.dy + WICK_V * r.dh };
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

  function drawFlame(g, x, y, scale, sway, now, alpha, reduce) {
    if (scale <= 0.01 || alpha <= 0.01) return;
    const f1 = reduce ? 0 : (Math.sin(now * 0.013) * 0.06 + Math.sin(now * 0.029) * 0.035);
    const h = 44 * scale * (1 + f1);
    const w = 14 * scale * (1 - f1 * 0.4);
    const tipX = sway * 11 * scale + (reduce ? 0 : Math.sin(now * 0.009) * 2.0 * scale);

    g.save();
    g.globalAlpha = alpha;
    g.translate(x, y);

    g.save();
    g.globalCompositeOperation = 'lighter';
    const halo = g.createRadialGradient(tipX * 0.3, -h * 0.42, 2, 0, -h * 0.35, h * 2.5);
    halo.addColorStop(0, 'rgba(255, 218, 128, 0.50)');
    halo.addColorStop(0.35, 'rgba(255, 148, 48, 0.22)');
    halo.addColorStop(1, 'rgba(255, 110, 20, 0)');
    g.fillStyle = halo;
    g.beginPath(); g.arc(0, -h * 0.35, h * 2.5, 0, Math.PI * 2); g.fill();
    g.restore();

    const outer = g.createLinearGradient(0, 0, tipX, -h);
    outer.addColorStop(0, 'rgba(70, 120, 255, 0.78)');
    outer.addColorStop(0.18, 'rgba(255, 148, 36, 0.94)');
    outer.addColorStop(0.62, 'rgba(255, 222, 108, 0.96)');
    outer.addColorStop(1, 'rgba(255, 250, 215, 0.90)');
    g.fillStyle = outer;
    g.beginPath();
    g.moveTo(0, 2);
    g.bezierCurveTo(-w, -h * 0.22, -w * 0.72, -h * 0.68, tipX, -h);
    g.bezierCurveTo(w * 0.72, -h * 0.68, w, -h * 0.22, 0, 2);
    g.closePath();
    g.fill();

    const inner = g.createLinearGradient(0, -2, tipX * 0.4, -h * 0.68);
    inner.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    inner.addColorStop(0.7, 'rgba(255, 248, 200, 0.88)');
    inner.addColorStop(1, 'rgba(255, 215, 110, 0)');
    g.fillStyle = inner;
    g.beginPath();
    g.moveTo(0, -1);
    g.bezierCurveTo(-w * 0.44, -h * 0.18, -w * 0.34, -h * 0.48, tipX * 0.45, -h * 0.68);
    g.bezierCurveTo(w * 0.34, -h * 0.48, w * 0.44, -h * 0.18, 0, -1);
    g.closePath();
    g.fill();
    g.restore();
  }

  function drawMatchstick(g, tipX, tipY, vx, alpha, now, s, reduce) {
    if (alpha <= 0.01) return;
    g.save();
    g.globalAlpha = alpha;
    g.translate(tipX, tipY);
    g.rotate(0.56 + Math.max(-0.22, Math.min(0.22, vx * 0.008)));

    const stickLen = 112 * s;
    const sh = 6.2 * s;
    const stickGr = g.createLinearGradient(0, -sh / 2, 0, sh / 2);
    stickGr.addColorStop(0, '#f0d4a4');
    stickGr.addColorStop(0.55, '#c69960');
    stickGr.addColorStop(1, '#7a5228');
    g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 10; g.shadowOffsetY = 4;
    g.fillStyle = stickGr;
    g.beginPath(); g.roundRect(-stickLen, -sh / 2, stickLen, sh, 2); g.fill();
    g.shadowColor = 'transparent';

    g.fillStyle = '#2a1d17';
    g.fillRect(-10 * s, -sh / 2, 10 * s, sh);

    const headGr = g.createRadialGradient(2 * s, -1.5 * s, 1, 1 * s, 0, 7.2 * s);
    headGr.addColorStop(0, '#ff8d52');
    headGr.addColorStop(0.45, '#9e231c');
    headGr.addColorStop(1, '#3b0b0c');
    g.fillStyle = headGr;
    g.beginPath(); g.ellipse(2 * s, 0, 7 * s, 5 * s, 0, 0, Math.PI * 2); g.fill();
    g.restore();

    const sway = Math.max(-1.4, Math.min(1.4, -vx * 0.045));
    drawFlame(g, tipX + 2 * s, tipY - 3 * s, 0.62 * s, sway, now, alpha, reduce);
  }

  /* =========================================================================
   * CREATE AN INTERACTIVE CHRISTMAS CANDLE INSTANCE
   * ========================================================================= */
  function create(container, initialCfg, opts) {
    opts = Object.assign({ preview: false, reduce: false, onOpen: null }, opts || {});
    let cfg = Object.assign({ headline: 'Merry Christmas!', to: '', from: '', message: '', photos: [], emoji: [] }, initialCfg);

    container.textContent = '';
    const root = document.createElement('div');
    root.className = 'ylt-cd-root';

    const canvas = document.createElement('canvas');
    canvas.className = 'ylt-cd-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    root.append(canvas);

    const lightBtn = document.createElement('button');
    lightBtn.type = 'button';
    lightBtn.className = 'ylt-cr-btn';
    lightBtn.textContent = '🕯️ Or tap to light the candle';
    if (opts.preview) lightBtn.hidden = true;
    root.append(lightBtn);

    container.append(root);

    const ctx = canvas.getContext('2d');
    const darkCanvas = document.createElement('canvas');
    const dctx = darkCanvas.getContext('2d');

    let W = 380, H = 448, DPR = 2;
    let raf = 0, alive = true, openedNotified = false, previewTimer = 0;
    let lastFrame = performance.now();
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

    function resetState(startOpen) {
      clearTimeout(previewTimer);
      openedNotified = false;
      st = {
        lit: !!startOpen,
        lightLevel: startOpen ? 1 : 0,
        flameBurst: startOpen ? 1 : 0,
        reveal: startOpen ? 1 : 0,
        matchX: W * 0.27,
        matchY: H * 0.72,
        matchVX: 0,
        matchAlpha: startOpen ? 0 : 1,
        dragging: false,
        autoGlide: false,
        autoStart: 0,
        autoFromX: 0,
        autoFromY: 0,
        flameSway: 0,
        smoke: [],
        motes: Array.from({ length: 18 }, () => ({
          x: Math.random(), y: Math.random(),
          r: 1.0 + Math.random() * 1.7,
          vy: -0.007 - Math.random() * 0.011,
          ph: Math.random() * 6.28,
        })),
        zoomPhoto: -1,
        photoRects: [],
      };
      lightBtn.hidden = !!(opts.preview || startOpen);
    }

    function startAutoGlide() {
      if (!st || st.lit || st.autoGlide) return;
      if (opts.reduce) { igniteCandle(true); return; }
      if (!opts.preview) {
        SFX.ensure();
        SFX.playMatchGrab();
      }
      st.autoGlide = true;
      st.autoStart = performance.now();
      st.autoFromX = st.matchX;
      st.autoFromY = st.matchY;
    }

    function schedulePreviewReveal(delayMs) {
      clearTimeout(previewTimer);
      if (opts.reduce) { igniteCandle(true); return; }
      previewTimer = setTimeout(() => {
        if (!alive || !st || st.lit) return;
        startAutoGlide();
      }, delayMs == null ? 1150 : delayMs);
    }

    function igniteCandle(instant) {
      if (!st || st.lit) return;
      st.lit = true;
      st.dragging = false;
      st.autoGlide = false;
      if (instant || opts.reduce) {
        st.lightLevel = 1;
        st.flameBurst = 1;
        st.reveal = 1;
        st.matchAlpha = 0;
      } else {
        for (let i = 0; i < 6; i++) {
          st.smoke.push({
            x: st.matchX + (Math.random() - 0.5) * 8,
            y: st.matchY - 8 - i * 4,
            vx: (Math.random() - 0.5) * 10,
            vy: -18 - Math.random() * 14,
            r: 4 + Math.random() * 5,
            alpha: 0.34,
          });
        }
      }
      if (!opts.preview) {
        if (!instant) SFX.playCandleIgnite();
        if (navigator.vibrate) try { navigator.vibrate(22); } catch (e) { /* ignore */ }
      }
      lightBtn.hidden = true;
      if (!openedNotified) {
        openedNotified = true;
        if (opts.onOpen) opts.onOpen();
      }
    }

    function checkIgnition() {
      if (!st || st.lit) return;
      const wick = getWickPos(W, H);
      const d = Math.hypot(st.matchX - wick.x, (st.matchY - 12 * (W / 380)) - wick.y);
      if (d < Math.max(28, W * 0.095)) igniteCandle(false);
    }

    function drawScene(now) {
      if (!alive) return;
      const dt = Math.min(0.05, Math.max(0.004, (now - lastFrame) / 1000));
      lastFrame = now;

      const s = W / 380;
      const wick = getWickPos(W, H);

      if (st.autoGlide && !st.lit) {
        const p = Math.min(1, (now - st.autoStart) / 1050);
        const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const nx = st.autoFromX + (wick.x - 4 * s - st.autoFromX) * ease;
        const ny = st.autoFromY + (wick.y + 4 * s - st.autoFromY) * ease - Math.sin(p * Math.PI) * 28 * s;
        st.matchVX = ((nx - st.matchX) / Math.max(0.008, dt)) * 0.08;
        st.matchX = nx; st.matchY = ny;
        if (p >= 1) igniteCandle(false);
      } else if (!st.dragging && !st.lit) {
        st.matchVX *= Math.pow(0.08, dt);
      }

      if (st.lit) {
        st.flameBurst = Math.min(1, st.flameBurst + dt * 1.35);
        st.lightLevel = Math.min(1, st.lightLevel + dt * 0.52);
        st.reveal = Math.min(1, st.reveal + dt * 0.45);
        st.matchAlpha = Math.max(0, st.matchAlpha - dt * 1.7);
        st.matchX -= 22 * dt * s;
        st.matchY += 14 * dt * s;
      }
      st.flameSway *= Math.pow(0.08, dt);

      const flicker = opts.reduce ? 0.96 : (0.93 + 0.07 * Math.sin(now * 0.0085) * Math.sin(now * 0.0175));
      const g = ctx;
      const toName = (cfg.to || '').trim();
      const fromName = (cfg.from || '').trim();
      const headline = (cfg.headline || 'Merry Christmas!').trim();
      const message = (cfg.message || '').trim();

      g.save();
      g.scale(DPR, DPR);
      g.clearRect(0, 0, W, H);

      // 1. Real unlit twilight candle photo -> seamless crossfade into real lit photo
      if (sharedUnlitReady) {
        drawCover(g, sharedUnlitImg, 0, 0, W, H, COVER_BIAS_X, COVER_BIAS_Y);
      } else {
        g.fillStyle = '#0c0d14'; g.fillRect(0, 0, W, H);
      }
      if (sharedLitReady && st.lightLevel > 0.005) {
        const litEase = 1 - Math.pow(1 - st.lightLevel, 2.2);
        g.save();
        g.globalAlpha = litEase;
        drawCover(g, sharedLitImg, 0, 0, W, H, COVER_BIAS_X, COVER_BIAS_Y);
        g.restore();
      }

      // 2. Dynamic twilight darkness veil with live moving matchlight lantern hole
      dctx.save();
      dctx.scale(DPR, DPR);
      dctx.globalCompositeOperation = 'source-over';
      dctx.clearRect(0, 0, W, H);

      const darkAlpha = Math.max(0, 0.72 * (1 - st.lightLevel));
      if (darkAlpha > 0.005) {
        dctx.fillStyle = `rgba(4, 7, 16, ${darkAlpha})`;
        dctx.fillRect(0, 0, W, H);

        dctx.globalCompositeOperation = 'destination-out';
        if (st.matchAlpha > 0.02) {
          const mr = W * 0.38 * flicker;
          const mg = dctx.createRadialGradient(st.matchX, st.matchY - 12 * s, 6 * s, st.matchX, st.matchY - 12 * s, mr);
          mg.addColorStop(0, `rgba(0,0,0,${0.96 * st.matchAlpha})`);
          mg.addColorStop(0.5, `rgba(0,0,0,${0.56 * st.matchAlpha})`);
          mg.addColorStop(1, 'rgba(0,0,0,0)');
          dctx.fillStyle = mg;
          dctx.beginPath(); dctx.arc(st.matchX, st.matchY - 12 * s, mr, 0, Math.PI * 2); dctx.fill();
        }
        if (st.lightLevel > 0.01) {
          const cr = (W * 0.25 + H * 1.15 * st.lightLevel) * flicker;
          const cg = dctx.createRadialGradient(wick.x, wick.y - 16 * s, 6 * s, wick.x, wick.y - 16 * s, cr);
          cg.addColorStop(0, 'rgba(0,0,0,1)');
          cg.addColorStop(0.65, 'rgba(0,0,0,0.88)');
          cg.addColorStop(1, 'rgba(0,0,0,0)');
          dctx.fillStyle = cg;
          dctx.beginPath(); dctx.arc(wick.x, wick.y - 16 * s, cr, 0, Math.PI * 2); dctx.fill();
        }
      }
      dctx.restore();
      g.drawImage(darkCanvas, 0, 0, W, H);

      // 3. Additive warm matchlight & candle glow wash
      g.save();
      g.globalCompositeOperation = 'screen';
      if (st.matchAlpha > 0.02) {
        const mGlow = g.createRadialGradient(st.matchX, st.matchY - 12 * s, 2, st.matchX, st.matchY - 12 * s, W * 0.30);
        mGlow.addColorStop(0, `rgba(255, 204, 108, ${0.30 * st.matchAlpha * flicker})`);
        mGlow.addColorStop(0.5, `rgba(255, 138, 42, ${0.11 * st.matchAlpha * flicker})`);
        mGlow.addColorStop(1, 'rgba(255, 100, 20, 0)');
        g.fillStyle = mGlow; g.beginPath(); g.arc(st.matchX, st.matchY - 12 * s, W * 0.30, 0, Math.PI * 2); g.fill();
      }
      if (st.lightLevel > 0.01) {
        const cGlow = g.createRadialGradient(wick.x, wick.y - 16 * s, 6 * s, wick.x, wick.y - 16 * s, H * 0.56);
        cGlow.addColorStop(0, `rgba(255, 226, 146, ${0.34 * st.lightLevel * flicker})`);
        cGlow.addColorStop(0.32, `rgba(255, 152, 54, ${0.14 * st.lightLevel * flicker})`);
        cGlow.addColorStop(1, 'rgba(255, 110, 25, 0)');
        g.fillStyle = cGlow; g.beginPath(); g.arc(wick.x, wick.y - 16 * s, H * 0.56, 0, Math.PI * 2); g.fill();
      }
      g.restore();

      // 4. Organic living flame shimmer blended right over the real candle flame
      if (st.flameBurst > 0.01) {
        const overlayAlpha = 0.85 * (1 - st.lightLevel * 0.58);
        drawFlame(g, wick.x, wick.y + 4 * s, 0.92 * st.flameBurst * s, st.flameSway, now, overlayAlpha, opts.reduce);
      }

      // 5. Calm slow golden warmth motes
      if (!opts.reduce && st.lightLevel > 0.25) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        st.motes.forEach((m) => {
          m.y += m.vy * dt;
          m.x += Math.sin(now * 0.0007 + m.ph) * 0.0035 * dt;
          if (m.y < -0.04) { m.y = 1.04; m.x = Math.random(); }
          const a = st.lightLevel * (0.14 + 0.16 * Math.sin(now * 0.002 + m.ph));
          const mr = m.r * 2.5 * s;
          const gr = g.createRadialGradient(m.x * W, m.y * H, 0, m.x * W, m.y * H, mr);
          gr.addColorStop(0, `rgba(255, 238, 175, ${a})`);
          gr.addColorStop(1, 'rgba(255, 185, 85, 0)');
          g.fillStyle = gr; g.beginPath(); g.arc(m.x * W, m.y * H, mr, 0, Math.PI * 2); g.fill();
        });
        g.restore();
      }

      // 6. Curling smoke wisps from the snuffed match
      st.smoke.forEach((sm) => {
        sm.x += sm.vx * dt + Math.sin(now * 0.004 + sm.r) * 6 * dt;
        sm.y += sm.vy * dt;
        sm.r += 7 * dt;
        sm.alpha -= 0.22 * dt;
        if (sm.alpha <= 0) return;
        g.fillStyle = `rgba(220, 224, 238, ${sm.alpha})`;
        g.beginPath(); g.arc(sm.x, sm.y, sm.r * s, 0, Math.PI * 2); g.fill();
      });
      st.smoke = st.smoke.filter((sm) => sm.alpha > 0);

      // 7. Greeting card & Polaroids in the lower half (keeps flame, candle top & frosted berries clear above!)
      if (st.reveal > 0.14) {
        const cardFade = Math.max(0, Math.min(1, (st.reveal - 0.18) / 0.56));
        const ease = 1 - Math.pow(1 - cardFade, 3);
        const hasPhotos = photoImgs.length > 0;
        const padX = Math.max(12, W * 0.055);
        const cardW = W - padX * 2;
        const cardH = hasPhotos ? Math.min(H * 0.365, 172 * s) : Math.min(H * 0.43, 204 * s);
        const cardY = hasPhotos ? H * 0.40 : H * 0.475;

        g.save();
        g.globalAlpha = ease;
        g.translate(W * 0.5, cardY + cardH / 2 + (1 - ease) * 14 * s);
        g.shadowColor = 'rgba(0, 0, 0, 0.52)'; g.shadowBlur = 24; g.shadowOffsetY = 9;
        g.fillStyle = 'rgba(20, 10, 8, 0.74)';
        g.beginPath(); g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 15 * s); g.fill();
        g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(255, 212, 128, 0.56)'; g.lineWidth = 1.4;
        g.beginPath(); g.roundRect(-cardW / 2 + 5 * s, -cardH / 2 + 5 * s, cardW - 10 * s, cardH - 10 * s, 11 * s); g.stroke();

        g.textAlign = 'center';
        const innerW = cardW - 30 * s;
        let ty = -cardH / 2 + 31 * s;

        const hlFs = Math.max(13, Math.round((message.length > 220 ? 19 : 24) * s));
        g.fillStyle = '#ffd97a';
        g.font = `italic 700 ${hlFs}px ${DISPLAY_FONT}`;
        wrapLines(g, headline, innerW, 2).forEach((l) => { g.fillText(l, 0, ty); ty += hlFs * 1.12; });

        g.fillStyle = 'rgba(255, 212, 128, 0.72)';
        g.fillRect(-28 * s, ty - hlFs * 0.54, 56 * s, 1.5);
        ty += 9 * s;

        if (toName) {
          const toFs = Math.max(9.5, Math.round(12.4 * s));
          g.fillStyle = '#fff5e4';
          g.font = `700 ${toFs}px ${BODY_FONT}`;
          g.fillText('Dear ' + toName + ',', 0, ty);
          ty += toFs * 1.38;
        }

        const msgFs = Math.max(8.8, Math.round((message.length > 260 ? 9.8 : message.length > 160 ? 11.0 : 12.2) * s));
        const lineH = msgFs * 1.34;
        const availH = (cardH / 2 - 24 * s) - ty;
        const maxL = Math.max(2, Math.floor(availH / lineH));
        g.fillStyle = 'rgba(255, 242, 224, 0.94)';
        g.font = `500 ${msgFs}px ${BODY_FONT}`;
        wrapLines(g, message, innerW, maxL).forEach((l) => { g.fillText(l, 0, ty); ty += lineH; });

        if (fromName) {
          const frFs = Math.max(10, Math.round(13.5 * s));
          g.fillStyle = '#ffbe68';
          g.font = `italic 700 ${frFs}px ${DISPLAY_FONT}`;
          YLT.fillSignOff(g, YLT.signOff(cfg.signoff, fromName) + ' 🕯️', 0, cardH / 2 - 12 * s, innerW, frFs, (px) => `italic 700 ${px}px ${DISPLAY_FONT}`);
        }
        g.restore();

        // Optional Polaroids over the snowflake-dusted oak planks
        st.photoRects = [];
        if (hasPhotos) {
          const pFade = Math.max(0, Math.min(1, (st.reveal - 0.42) / 0.52));
          const pEase = 1 - Math.pow(1 - pFade, 3);
          if (pEase > 0.01) {
            const n = photoImgs.length;
            const pyBot = H * 0.865;
            const bw = (n === 1 ? 88 : n === 2 ? 84 : 76) * s;
            const bh = bw * 1.15;
            const layouts = {
              1: [{ x: W * 0.50, y: pyBot, rot: -0.04 }],
              2: [{ x: W * 0.34, y: pyBot, rot: -0.06 }, { x: W * 0.66, y: pyBot + 2, rot: 0.05 }],
              3: [{ x: W * 0.23, y: pyBot + 3, rot: -0.08 }, { x: W * 0.50, y: pyBot - 3, rot: 0.01 }, { x: W * 0.77, y: pyBot + 3, rot: 0.08 }],
            }[n];

            const order = layouts.map((_, i) => i).sort((a, b) => (a === st.zoomPhoto ? 1 : b === st.zoomPhoto ? -1 : 0));
            order.forEach((i) => {
              const sp = layouts[i];
              const isZoom = st.zoomPhoto === i;
              const rec = photoImgs[i];
              g.save();
              g.globalAlpha = pEase;
              g.translate(isZoom ? W * 0.5 : sp.x, isZoom ? H * 0.5 : sp.y + (1 - pEase) * 14 * s);
              g.rotate(isZoom ? 0 : sp.rot);
              const sc = isZoom ? Math.min((W * 0.84) / bw, (H * 0.74) / bh) : 1;
              g.scale(sc, sc);
              g.shadowColor = 'rgba(0, 0, 0, 0.58)'; g.shadowBlur = isZoom ? 30 : 14; g.shadowOffsetY = 7;
              g.fillStyle = '#fff9ee';
              g.beginPath(); g.roundRect(-bw / 2, -bh / 2, bw, bh, 4); g.fill();
              g.shadowColor = 'transparent';
              const pd = bw * 0.075, iw = bw - pd * 2;
              g.save(); g.beginPath(); g.rect(-iw / 2, -bh / 2 + pd, iw, iw); g.clip();
              if (rec && rec.ready) drawCover(g, rec.img, -iw / 2, -bh / 2 + pd, iw, iw);
              else { g.fillStyle = '#2d1c18'; g.fillRect(-iw / 2, -bh / 2 + pd, iw, iw); }
              g.restore();
              g.restore();
              st.photoRects.push({ x: sp.x - bw / 2, y: sp.y - bh / 2, w: bw, h: bh, idx: i });
            });
          }
        }
      }

      // 8. Subtle glowing guide ring around the real unlit wick + prompt before lighting
      if (!st.lit) {
        const pulse = opts.reduce ? 1 : (0.72 + 0.28 * Math.sin(now * 0.004));
        g.save();
        g.strokeStyle = `rgba(255, 214, 128, ${0.48 * pulse})`;
        g.lineWidth = 1.6;
        g.setLineDash([4, 4]);
        g.beginPath(); g.arc(wick.x, wick.y, (15 + pulse * 4) * s, 0, Math.PI * 2); g.stroke();
        g.restore();

        if (!st.dragging && !st.autoGlide) {
          g.save();
          g.textAlign = 'center';
          g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 16;
          g.fillStyle = `rgba(255, 246, 224, ${0.95 * pulse})`;
          g.font = `italic 700 ${Math.max(15, Math.round(24 * s))}px ${DISPLAY_FONT}`;
          g.fillText((toName ? 'For ' + toName : 'For you') + ' 🕯️', W * 0.5, H * 0.165);
          g.fillStyle = `rgba(255, 226, 168, ${0.88 * pulse})`;
          g.font = `600 ${Math.max(10, Math.round(13 * s))}px ${BODY_FONT}`;
          g.fillText('Drag the lit match to the candle wick', W * 0.5, H * 0.215);

          g.strokeStyle = `rgba(255, 216, 138, ${0.38 * pulse})`;
          g.lineWidth = 1.6;
          g.setLineDash([5, 6]);
          g.beginPath();
          g.moveTo(st.matchX + 12 * s, st.matchY - 12 * s);
          g.quadraticCurveTo((st.matchX + wick.x) * 0.5 - 10 * s, (st.matchY + wick.y) * 0.5 - 30 * s, wick.x - 12 * s, wick.y + 6 * s);
          g.stroke();
          g.restore();
        }
      }

      // 9. Lit handheld wooden matchstick
      if (st.matchAlpha > 0.01) {
        const hoverY = (!st.dragging && !st.lit && !st.autoGlide && !opts.reduce) ? Math.sin(now * 0.0032) * 3.5 * s : 0;
        drawMatchstick(g, st.matchX, st.matchY + hoverY, st.matchVX, st.matchAlpha, now, s, opts.reduce);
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

      if (st.lit) {
        if (st.zoomPhoto >= 0) { st.zoomPhoto = -1; return; }
        const hit = st.photoRects.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
        if (hit) st.zoomPhoto = hit.idx;
        else {
          const wick = getWickPos(W, H);
          st.flameSway = (x < wick.x ? 1 : -1) * 1.1;
          SFX.playGentleFlicker();
        }
        return;
      }

      st.dragging = true;
      st.autoGlide = false;
      SFX.playMatchGrab();
      const lift = e.pointerType === 'touch' ? 28 : 0;
      st.matchX = x;
      st.matchY = Math.max(24, y - lift);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      checkIgnition();
    }

    function onMove(e) {
      if (!st || !st.dragging || st.lit) return;
      const { x, y } = localXY(e);
      const lift = e.pointerType === 'touch' ? 28 : 0;
      const ny = Math.max(24, y - lift);
      st.matchVX = (x - st.matchX) * 0.7;
      st.matchX = x;
      st.matchY = ny;
      checkIgnition();
    }

    function onUp() { if (st) st.dragging = false; }

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    lightBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      startAutoGlide();
    });

    function resize() {
      const r = root.getBoundingClientRect();
      W = Math.max(120, Math.round(r.width));
      H = Math.max(140, Math.round(r.height));
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      darkCanvas.width = Math.round(W * DPR);
      darkCanvas.height = Math.round(H * DPR);
      if (st && !st.lit && !st.dragging && !st.autoGlide) {
        st.matchX = W * 0.27;
        st.matchY = H * 0.72;
      }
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
      open: (instant) => (instant ? igniteCandle(true) : startAutoGlide()),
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

  YLT.candle = { create };
})();
