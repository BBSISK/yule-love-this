/* Yule Love This: Interactive "Sparkler in the Night Sky" engine.
 *
 * Lights a realistic textured metal sparkler over a starry night-sky photograph,
 * smoothly revealing incandescent flowing calligraphy strictly behind the blazing wand
 * tip (framerate-independent timing), followed by celebratory fireworks, a midnight-and-gold
 * greeting card, fanned Polaroids (0-3, tap to zoom), and tap-anywhere interactive fireworks.
 *
 * Zero external requests; strict-CSP safe; all user text drawn via Canvas fillText.
 */
(function () {
  const YLT = (window.YLT = window.YLT || {});

  /* ---- Procedural sparkler sizzle + firework launch/burst + celesta audio ---- */
  const SFX = (function () {
    let ctx = null, reverb = null;
    let sizzleSrc = null, sizzleGain = null, activeGains = [];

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

    function noiseBuffer(dur) {
      const c = ensure();
      if (!c) return null;
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    }

    function track(g) {
      activeGains.push(g);
      if (activeGains.length > 40) activeGains.shift();
    }

    function stopSizzle() {
      if (!sizzleSrc || !ctx) return;
      const s = sizzleSrc, g = sizzleGain;
      sizzleSrc = null; sizzleGain = null;
      try {
        g.gain.cancelScheduledValues(ctx.currentTime);
        g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
        setTimeout(() => { try { s.stop(); } catch (e) { /* ignore */ } }, 260);
      } catch (e) { /* ignore */ }
    }

    function stopAll() {
      stopSizzle();
      if (!ctx) return;
      const now = ctx.currentTime;
      activeGains.forEach((g) => {
        try {
          g.gain.cancelScheduledValues(now);
          g.gain.setTargetAtTime(0.0001, now, 0.03);
        } catch (e) { /* ignore */ }
      });
      activeGains = [];
    }

    function playBell(freq, t, dur, vol) {
      const c = ensure();
      if (!c) return;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.connect(c.destination);
      if (reverb) g.connect(reverb);
      track(g);
      [[1, 1], [2, 0.2], [3, 0.07]].forEach(([m, a]) => {
        const o = c.createOscillator(), og = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(freq * m, t); og.gain.value = a;
        o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 0.05);
      });
    }

    function playStrike() {
      const c = ensure();
      if (!c) return;
      const t = c.currentTime;
      const src = c.createBufferSource(); src.buffer = noiseBuffer(0.32);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1800, t); bp.frequency.exponentialRampToValueAtTime(4800, t + 0.12); bp.Q.value = 1.4;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.36, t + 0.04); g.gain.exponentialRampToValueAtTime(0.001, t + 0.30);
      src.connect(bp); bp.connect(g); g.connect(c.destination); src.start(t); track(g);
    }

    function startSizzle() {
      const c = ensure();
      if (!c || sizzleSrc) return;
      const len = c.sampleRate * 2;
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const hiss = (Math.random() * 2 - 1) * 0.13;
        const crack = Math.random() < 0.017 ? (Math.random() * 2 - 1) * 0.92 : 0;
        d[i] = hiss + crack;
      }
      sizzleSrc = c.createBufferSource(); sizzleSrc.buffer = buf; sizzleSrc.loop = true;
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2800;
      sizzleGain = c.createGain();
      sizzleGain.gain.setValueAtTime(0.001, c.currentTime);
      sizzleGain.gain.linearRampToValueAtTime(0.21, c.currentTime + 0.18);
      sizzleSrc.connect(hp); hp.connect(sizzleGain); sizzleGain.connect(c.destination);
      sizzleSrc.start();
    }

    function playWhoosh() {
      const c = ensure();
      if (!c) return;
      const t = c.currentTime;
      const src = c.createBufferSource(); src.buffer = noiseBuffer(0.42);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 4.5;
      bp.frequency.setValueAtTime(750, t); bp.frequency.exponentialRampToValueAtTime(2400, t + 0.38);
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.10, t + 0.15); g.gain.exponentialRampToValueAtTime(0.001, t + 0.40);
      src.connect(bp); bp.connect(g); g.connect(c.destination); src.start(t); track(g);
    }

    function playFireworkBurst(withChime) {
      const c = ensure();
      if (!c) return;
      const t = c.currentTime;
      const sub = c.createOscillator(), sg = c.createGain();
      sub.type = 'sine'; sub.frequency.setValueAtTime(118, t); sub.frequency.exponentialRampToValueAtTime(36, t + 0.24);
      sg.gain.setValueAtTime(0.40, t); sg.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      sub.connect(sg); sg.connect(c.destination); sg.connect(reverb); sub.start(t); sub.stop(t + 0.3); track(sg);

      const cr = c.createBufferSource(); cr.buffer = noiseBuffer(0.55);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.9;
      const cg = c.createGain();
      cg.gain.setValueAtTime(0.28, t); cg.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
      cr.connect(bp); bp.connect(cg); cg.connect(c.destination); cg.connect(reverb); cr.start(t); track(cg);

      if (withChime) {
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => playBell(f, t + 0.14 + i * 0.085, 1.9, 0.082));
      }
    }

    if (YLT.music && typeof YLT.music.stop === 'function' && !YLT.music.__sparklerHooked) {
      const origStop = YLT.music.stop;
      YLT.music.stop = function () {
        stopAll();
        return origStop.apply(this, arguments);
      };
      YLT.music.__sparklerHooked = true;
    }

    return { ensure, playStrike, startSizzle, stopSizzle, playWhoosh, playFireworkBurst, stopAll };
  })();

  /* ---- Shared starry night-sky photograph ---- */
  function assetUrl(metaName, fallback) {
    const m = document.querySelector('meta[name="' + metaName + '"]');
    return (m && m.content) || fallback;
  }

  const sharedSkyImg = new Image();
  let sharedSkyReady = false;
  sharedSkyImg.onload = () => { sharedSkyReady = true; };
  sharedSkyImg.src = assetUrl('ylt-sparkler-sky', '/static/img/sparkler-sky.jpg');

  const SCRIPT_FONT = '"Snell Roundhand", "Apple Chancery", "Brush Script MT", "Segoe Script", "YLT Display", Georgia, serif';
  const DISPLAY_FONT = '"YLT Display", Georgia, "Times New Roman", serif';
  const BODY_FONT = '"YLT Body", system-ui, -apple-system, sans-serif';

  const WAND_FLECKS = Array.from({ length: 40 }, (_, i) => ({
    t: i / 40,
    off: (Math.sin(i * 19.3) * 0.5) * 3.0,
    r: 0.65 + (i % 3) * 0.42,
    bright: i % 4 === 0,
  }));

  const FW_PALETTES = [
    ['#fff7d6', '#ffd36b', '#ff9b3d'],
    ['#ffe0e6', '#ff5c77', '#ffd36b'],
    ['#e0fff4', '#5effb8', '#ffd36b'],
    ['#e8f3ff', '#8ad0ff', '#ffffff'],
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
   * CREATE AN INTERACTIVE SPARKLER-SKY INSTANCE
   * ========================================================================= */
  function create(container, initialCfg, opts) {
    opts = Object.assign({ preview: false, reduce: false, onOpen: null }, opts || {});
    let cfg = Object.assign({ headline: 'Merry Christmas!', to: '', from: '', message: '', photos: [], emoji: [] }, initialCfg);

    container.textContent = '';
    const root = document.createElement('div');
    root.className = 'ylt-sp-root';

    const canvas = document.createElement('canvas');
    canvas.className = 'ylt-sp-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    root.append(canvas);

    const igniteBtn = document.createElement('button');
    igniteBtn.type = 'button';
    igniteBtn.className = 'ylt-cr-btn ylt-sp-btn';
    igniteBtn.textContent = '✨ Light the sparkler';
    if (opts.preview) igniteBtn.hidden = true;
    root.append(igniteBtn);

    container.append(root);

    const ctx = canvas.getContext('2d');
    const glowCanvas = document.createElement('canvas');
    const glowCtx = glowCanvas.getContext('2d');
    const maskCanvas = document.createElement('canvas');
    const maskCtx = maskCanvas.getContext('2d');
    const compCanvas = document.createElement('canvas');
    const compCtx = compCanvas.getContext('2d');

    let W = 380, H = 448, DPR = 2;
    let raf = 0, alive = true, openedNotified = false;
    let lastFrame = performance.now();
    let previewTimer = 0, fwTimers = [];
    let photoImgs = [];
    let st = null;

    function skyText() {
      const to = (cfg.to || '').trim();
      if (to) return 'Dear ' + to;
      return (cfg.headline || 'Merry Christmas!').trim().slice(0, 22);
    }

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

    function buildCalligraphyLayer(label) {
      const bw = Math.max(2, Math.round(W * DPR)), bh = Math.max(2, Math.round(H * DPR));
      [glowCanvas, maskCanvas, compCanvas].forEach((c) => { c.width = bw; c.height = bh; });

      const maxW = W * 0.84;
      let fs = Math.max(18, Math.round(W * 0.165));
      glowCtx.save();
      glowCtx.scale(DPR, DPR);
      glowCtx.font = `italic 700 ${fs}px ${SCRIPT_FONT}`;
      while (glowCtx.measureText(label).width > maxW && fs > 16) {
        fs -= 2;
        glowCtx.font = `italic 700 ${fs}px ${SCRIPT_FONT}`;
      }

      const cx = W * 0.5;
      const cy = Math.max(36, H * 0.17);
      const textW = glowCtx.measureText(label).width;

      glowCtx.clearRect(0, 0, W, H);
      glowCtx.textAlign = 'center';
      glowCtx.textBaseline = 'middle';

      // Pass 1: Wide molten amber bloom
      glowCtx.save();
      glowCtx.shadowColor = 'rgba(255, 140, 24, 0.95)';
      glowCtx.shadowBlur = Math.max(12, W * 0.058);
      glowCtx.fillStyle = 'rgba(255, 180, 66, 0.85)';
      glowCtx.fillText(label, cx, cy);
      glowCtx.restore();

      // Pass 2: Rich golden halo
      glowCtx.save();
      glowCtx.shadowColor = 'rgba(255, 214, 102, 0.98)';
      glowCtx.shadowBlur = Math.max(6, W * 0.025);
      glowCtx.fillStyle = '#ffe394';
      glowCtx.fillText(label, cx, cy);
      glowCtx.restore();

      // Pass 3: Incandescent white-hot core
      glowCtx.fillStyle = '#fffef6';
      glowCtx.fillText(label, cx, cy);

      // Sweeping golden flourish swoosh underneath
      const flY = cy + fs * 0.56;
      const flHalf = Math.min(W * 0.36, textW * 0.44);
      const drawSwoosh = (col, lw, blur) => {
        glowCtx.save();
        if (blur) { glowCtx.shadowColor = col; glowCtx.shadowBlur = blur; }
        glowCtx.strokeStyle = col; glowCtx.lineWidth = lw; glowCtx.lineCap = 'round';
        glowCtx.beginPath();
        glowCtx.moveTo(cx - flHalf, flY + 3);
        glowCtx.bezierCurveTo(cx - flHalf * 0.35, flY - 6, cx + flHalf * 0.35, flY + 8, cx + flHalf, flY - 2);
        glowCtx.stroke();
        glowCtx.restore();
      };
      drawSwoosh('rgba(255, 160, 42, 0.85)', Math.max(3, W * 0.013), 12);
      drawSwoosh('#ffe28a', Math.max(1.6, W * 0.006), 4);
      drawSwoosh('#fffef5', Math.max(0.9, W * 0.0028), 0);
      glowCtx.restore();

      // Sample ink pixels to trace the real calligraphic curves
      const probe = document.createElement('canvas');
      probe.width = Math.max(2, W); probe.height = Math.max(2, H);
      const pg = probe.getContext('2d');
      pg.font = `italic 700 ${fs}px ${SCRIPT_FONT}`;
      pg.textAlign = 'center'; pg.textBaseline = 'middle';
      pg.fillStyle = '#ffffff';
      pg.fillText(label, cx, cy);
      const data = pg.getImageData(0, 0, probe.width, probe.height).data;

      const rawPts = [];
      const xStart = Math.max(4, Math.floor(cx - textW / 2) - 4);
      const xEnd = Math.min(probe.width - 4, Math.ceil(cx + textW / 2) + 4);
      const yTop = Math.max(0, Math.floor(cy - fs * 0.85));
      const yBot = Math.min(probe.height - 1, Math.ceil(cy + fs * 0.85));

      let toggle = 0;
      const step = Math.max(2, Math.round(W / 140));
      for (let x = xStart; x <= xEnd; x += step) {
        let minY = probe.height, maxY = 0, sumY = 0, cnt = 0;
        for (let y = yTop; y <= yBot; y++) {
          if (data[(y * probe.width + x) * 4 + 3] > 80) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            sumY += y; cnt++;
          }
        }
        if (cnt > 0) {
          const avgY = sumY / cnt;
          const wave = Math.sin(toggle * 0.42);
          const yPick = wave > 0 ? avgY + (maxY - avgY) * 0.55 * wave : avgY + (minY - avgY) * 0.55 * (-wave);
          rawPts.push({ x, y: yPick, kind: 'letter' });
          toggle++;
        }
      }

      const path = rawPts.map((pt, i) => {
        const prev = rawPts[Math.max(0, i - 1)];
        const next = rawPts[Math.min(rawPts.length - 1, i + 1)];
        return { x: pt.x, y: prev.y * 0.25 + pt.y * 0.5 + next.y * 0.25, kind: 'letter' };
      });

      for (let s = 0; s <= 24; s++) {
        const t = s / 24, u = 1 - t;
        const x = u*u*u*(cx - flHalf) + 3*u*u*t*(cx - flHalf*0.35) + 3*u*t*t*(cx + flHalf*0.35) + t*t*t*(cx + flHalf);
        const y = u*u*u*(flY + 3) + 3*u*u*t*(flY - 6) + 3*u*t*t*(flY + 8) + t*t*t*(flY - 2);
        path.push({ x, y, kind: 'flourish' });
      }

      maskCtx.clearRect(0, 0, bw, bh);
      return { path, fs, cy, flY, label };
    }

    // Strict trailing reveal mask: zero pixels ever appear ahead of the burning sparkler tip!
    function updateTrailingMask(tipX, kind, flY) {
      const bw = maskCanvas.width, bh = maskCanvas.height;
      const splitY = flY - 9;
      maskCtx.save();
      maskCtx.setTransform(1, 0, 0, 1, 0, 0);
      maskCtx.clearRect(0, 0, bw, bh);
      maskCtx.scale(DPR, DPR);

      const drawWipe = (top, height, edgeX) => {
        if (edgeX <= 0) return;
        const feather = 10;
        const solidEnd = Math.max(0, edgeX - feather);
        if (solidEnd > 0) {
          maskCtx.fillStyle = '#ffffff';
          maskCtx.fillRect(0, top, solidEnd, height);
        }
        const gr = maskCtx.createLinearGradient(solidEnd, 0, edgeX, 0);
        gr.addColorStop(0, 'rgba(255, 255, 255, 1)');
        gr.addColorStop(1, 'rgba(255, 255, 255, 0)');
        maskCtx.fillStyle = gr;
        maskCtx.fillRect(solidEnd, top, edgeX - solidEnd, height);
      };

      if (kind === 'letter') {
        drawWipe(0, splitY, tipX - 2);
      } else {
        maskCtx.fillStyle = '#ffffff';
        maskCtx.fillRect(0, 0, W, splitY);
        drawWipe(splitY, H - splitY, tipX - 2);
      }
      maskCtx.restore();
    }

    function drawMaskedCalligraphy(g, now) {
      if (!st.cal) return;
      const bw = compCanvas.width, bh = compCanvas.height;
      compCtx.clearRect(0, 0, bw, bh);
      compCtx.globalCompositeOperation = 'source-over';
      compCtx.drawImage(glowCanvas, 0, 0);
      compCtx.globalCompositeOperation = 'destination-in';
      compCtx.drawImage(maskCanvas, 0, 0);
      compCtx.globalCompositeOperation = 'source-over';

      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = opts.reduce ? 0.96 : (0.93 + 0.07 * Math.sin(now * 0.004));
      g.drawImage(compCanvas, 0, 0, W, H);
      g.restore();
    }

    function drawRealisticSparkler(g, tipX, tipY, lit, burnProgress, now) {
      const s = W / 400;
      const ang = 0.96;
      const totalLen = 190 * s;
      const coatLen = 94 * s;
      const burnedLen = lit ? Math.min(coatLen * 0.72, burnProgress * coatLen * 0.65) : 0;

      g.save();
      g.translate(tipX, tipY);
      g.rotate(ang);

      const wireGrad = g.createLinearGradient(0, -1.6 * s, 0, 1.6 * s);
      wireGrad.addColorStop(0, '#464d5c');
      wireGrad.addColorStop(0.35, '#cfd8e8');
      wireGrad.addColorStop(0.7, '#707888');
      wireGrad.addColorStop(1, '#262b36');
      g.strokeStyle = wireGrad;
      g.lineWidth = Math.max(1.5, 2.5 * s);
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(totalLen, 0); g.stroke();

      const remainStart = 4 * s;
      const remainEnd = Math.max(remainStart + 12 * s, coatLen - burnedLen);
      const coatGrad = g.createLinearGradient(0, -3.4 * s, 0, 3.4 * s);
      coatGrad.addColorStop(0, '#2a2d34');
      coatGrad.addColorStop(0.32, '#8b909a');
      coatGrad.addColorStop(0.68, '#52565f');
      coatGrad.addColorStop(1, '#1c1e24');
      g.strokeStyle = coatGrad;
      g.lineWidth = Math.max(3, 5.4 * s);
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(remainStart, 0); g.lineTo(remainEnd, 0); g.stroke();

      WAND_FLECKS.forEach((f) => {
        const fx = remainStart + f.t * (remainEnd - remainStart);
        g.fillStyle = f.bright ? 'rgba(215, 222, 236, 0.55)' : 'rgba(22, 24, 30, 0.5)';
        g.beginPath(); g.arc(fx, f.off * s, Math.max(0.5, f.r * s), 0, Math.PI * 2); g.fill();
      });

      if (lit) {
        const slagG = g.createLinearGradient(0, 0, 15 * s, 0);
        slagG.addColorStop(0, '#ffffff');
        slagG.addColorStop(0.28, '#ffae33');
        slagG.addColorStop(0.65, '#c9320a');
        slagG.addColorStop(1, 'rgba(90, 20, 5, 0)');
        g.strokeStyle = slagG;
        g.lineWidth = Math.max(3.5, 6 * s);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(14 * s, 0); g.stroke();
      }
      g.restore();

      g.save();
      g.globalCompositeOperation = 'lighter';
      if (lit) {
        const flicker = 0.88 + 0.12 * Math.sin(now * 0.045) * Math.cos(now * 0.029);
        const corR = 44 * s * flicker;
        const cor = g.createRadialGradient(tipX, tipY, 0, tipX, tipY, corR);
        cor.addColorStop(0, 'rgba(255, 255, 255, 1)');
        cor.addColorStop(0.18, 'rgba(255, 244, 195, 0.95)');
        cor.addColorStop(0.45, 'rgba(255, 170, 55, 0.42)');
        cor.addColorStop(1, 'rgba(255, 105, 15, 0)');
        g.fillStyle = cor; g.beginPath(); g.arc(tipX, tipY, corR, 0, Math.PI * 2); g.fill();

        const streakW = 50 * s * flicker;
        const strG = g.createLinearGradient(tipX - streakW, tipY, tipX + streakW, tipY);
        strG.addColorStop(0, 'rgba(255, 220, 130, 0)');
        strG.addColorStop(0.5, 'rgba(255, 248, 220, 0.72)');
        strG.addColorStop(1, 'rgba(255, 220, 130, 0)');
        g.fillStyle = strG;
        g.fillRect(tipX - streakW, tipY - 1.4, streakW * 2, 2.8);

        g.strokeStyle = 'rgba(255, 252, 232, 0.88)';
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI + Math.sin(now * 0.008) * 0.08;
          const len = (k % 2 === 0 ? 20 : 11) * s * flicker;
          g.lineWidth = k % 2 === 0 ? 1.4 : 0.85;
          g.beginPath();
          g.moveTo(tipX - Math.cos(a) * len, tipY - Math.sin(a) * len);
          g.lineTo(tipX + Math.cos(a) * len, tipY + Math.sin(a) * len);
          g.stroke();
        }
      } else {
        const p = 0.55 + 0.45 * Math.sin(now * 0.004);
        const gr = g.createRadialGradient(tipX, tipY, 0, tipX, tipY, 22 * s);
        gr.addColorStop(0, `rgba(255, 234, 165, ${0.65 * p})`);
        gr.addColorStop(1, 'rgba(255, 195, 80, 0)');
        g.fillStyle = gr; g.beginPath(); g.arc(tipX, tipY, 22 * s, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }

    function clearTimers() {
      clearTimeout(previewTimer);
      fwTimers.forEach(clearTimeout);
      fwTimers = [];
    }

    function resetState(startOpen) {
      clearTimers();
      openedNotified = false;
      st = {
        phase: startOpen ? 'open' : 'idle',
        phaseStart: 0,
        cal: null,
        tip: { x: W * 0.44, y: H * 0.48 },
        burnProgress: 0,
        openAt: startOpen ? performance.now() - 8000 : 0,
        sparkAcc: 0,
        sparks: [],
        rockets: [],
        zoomPhoto: -1,
        photoRects: [],
      };
      if (startOpen) {
        st.cal = buildCalligraphyLayer(skyText());
        maskCtx.save(); maskCtx.fillStyle = '#ffffff'; maskCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height); maskCtx.restore();
      } else {
        maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
      }
      igniteBtn.hidden = !!(opts.preview || startOpen);
    }

    function spawnSparks(x, y, count, spread) {
      const s = W / 400;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = (42 + Math.random() * 185) * spread * s;
        st.sparks.push({
          x, y, px: x, py: y,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 26 * s,
          life: 0.34 + Math.random() * 0.38, maxLife: 0.72,
          col: Math.random() < 0.4 ? '#ffffff' : Math.random() < 0.8 ? '#ffe28a' : '#ff9c38',
          size: Math.max(0.8, (0.9 + Math.random() * 1.3) * s),
          fork: Math.random() < 0.2,
        });
      }
    }

    function launchFirework(targetX, targetY, withChime) {
      const pal = FW_PALETTES[Math.floor(Math.random() * FW_PALETTES.length)];
      if (!opts.preview) SFX.playWhoosh();
      const sx = targetX + (Math.random() - 0.5) * 32;
      st.rockets.push({
        x: sx, y: H * 0.94, sx, sy: H * 0.94,
        tx: targetX, ty: targetY, t: 0, dur: 0.55 + Math.random() * 0.14,
        pal, withChime: !!withChime,
      });
    }

    function explodeFirework(x, y, pal, withChime) {
      if (!opts.preview) SFX.playFireworkBurst(withChime);
      const s = W / 400;
      for (let i = 0; i < 62; i++) {
        const a = (i / 62) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
        const spd = (70 + Math.random() * 195) * s;
        st.sparks.push({
          x, y, px: x, py: y,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 22 * s,
          life: 0.85 + Math.random() * 0.5, maxLife: 1.35,
          col: pal[i % pal.length],
          size: Math.max(1, (1.25 + Math.random() * 1.5) * s),
          fork: false,
        });
      }
    }

    function ignite(instant) {
      if (!st || st.phase !== 'idle') return;
      if (instant || opts.reduce) {
        st.cal = buildCalligraphyLayer(skyText());
        maskCtx.save(); maskCtx.fillStyle = '#ffffff'; maskCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height); maskCtx.restore();
        st.phase = 'open';
        st.openAt = performance.now() - 8000;
        igniteBtn.hidden = true;
        if (!openedNotified) {
          openedNotified = true;
          if (opts.onOpen) opts.onOpen();
        }
        return;
      }

      if (!opts.preview) {
        SFX.ensure();
        SFX.playStrike();
        SFX.startSizzle();
        if (navigator.vibrate) try { navigator.vibrate([20, 30, 35]); } catch (e) {}
      }

      st.cal = buildCalligraphyLayer(skyText());
      const first = st.cal.path[0] || { x: W * 0.25, y: H * 0.17 };
      st.tip = { x: first.x, y: first.y };
      st.burnProgress = 0;
      st.phase = 'igniting';
      st.phaseStart = performance.now();
      igniteBtn.hidden = true;
    }

    function schedulePreviewReveal(delayMs) {
      clearTimeout(previewTimer);
      if (opts.reduce) { ignite(true); return; }
      previewTimer = setTimeout(() => {
        if (!alive || !st || st.phase !== 'idle') return;
        ignite(false);
      }, delayMs == null ? 1100 : delayMs);
    }

    function drawScene(now) {
      if (!alive) return;
      const dt = Math.min(0.05, Math.max(0.004, (now - lastFrame) / 1000));
      lastFrame = now;

      const g = ctx;
      g.save();
      g.scale(DPR, DPR);
      g.clearRect(0, 0, W, H);

      if (sharedSkyReady) {
        drawCover(g, sharedSkyImg, 0, 0, W, H);
        const vig = g.createLinearGradient(0, 0, 0, H);
        vig.addColorStop(0, 'rgba(2, 6, 18, 0.34)');
        vig.addColorStop(0.35, 'rgba(2, 6, 18, 0.08)');
        vig.addColorStop(1, 'rgba(2, 6, 18, 0.28)');
        g.fillStyle = vig; g.fillRect(0, 0, W, H);
      } else {
        g.fillStyle = '#040918'; g.fillRect(0, 0, W, H);
      }

      const s = W / 380;
      const toName = (cfg.to || '').trim();
      const fromName = (cfg.from || '').trim();
      const headline = (cfg.headline || 'Merry Christmas!').trim();
      const message = (cfg.message || '').trim();
      const writeDur = opts.preview ? 4.0 : 5.0;

      if (st.phase === 'idle') {
        const tx = W * 0.44, ty = H * 0.48 + (opts.reduce ? 0 : Math.sin(now * 0.002) * 2.5);
        drawRealisticSparkler(g, tx, ty, false, 0, now);
        g.save();
        g.textAlign = 'center';
        g.shadowColor = 'rgba(0, 0, 0, 0.85)'; g.shadowBlur = 12;
        g.fillStyle = 'rgba(255, 245, 215, 0.96)';
        g.font = `italic 700 ${Math.max(13, Math.round(22 * s))}px ${DISPLAY_FONT}`;
        g.fillText(toName ? 'A starry wish for ' + toName : 'A starry Christmas wish', W * 0.5, H * 0.25);
        g.fillStyle = 'rgba(210, 224, 248, 0.86)';
        g.font = `500 ${Math.max(10, Math.round(12.5 * s))}px ${BODY_FONT}`;
        g.fillText(opts.preview ? 'Lighting the sparkler…' : 'Tap to light the sparkler', W * 0.5, H * 0.315);
        g.restore();

      } else if (st.phase === 'igniting') {
        st.sparkAcc += dt * 105;
        while (st.sparkAcc >= 1) { spawnSparks(st.tip.x, st.tip.y, 1, 0.9); st.sparkAcc -= 1; }
        drawRealisticSparkler(g, st.tip.x, st.tip.y, true, 0, now);

        if (now - st.phaseStart >= (opts.preview ? 700 : 850)) {
          st.phase = 'writing';
          st.phaseStart = now;
        }

      } else if (st.phase === 'writing') {
        const elapsedSec = (now - st.phaseStart) / 1000;
        const p = Math.min(1, elapsedSec / writeDur);
        st.burnProgress = p;

        const path = st.cal.path;
        const floatIdx = p * (path.length - 1);
        const targetIdx = Math.floor(floatIdx);
        const frac = floatIdx - targetIdx;
        const p0 = path[targetIdx];
        const p1 = path[Math.min(path.length - 1, targetIdx + 1)];
        st.tip.x = p0.x + (p1.x - p0.x) * frac;
        st.tip.y = p0.y + (p1.y - p0.y) * frac;

        updateTrailingMask(st.tip.x, p0.kind, st.cal.flY);

        st.sparkAcc += dt * 130;
        while (st.sparkAcc >= 1) { spawnSparks(st.tip.x, st.tip.y, 1, 1.0); st.sparkAcc -= 1; }

        drawMaskedCalligraphy(g, now);
        drawRealisticSparkler(g, st.tip.x, st.tip.y, true, p, now);

        if (p >= 1) {
          maskCtx.save(); maskCtx.fillStyle = '#ffffff'; maskCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height); maskCtx.restore();
          SFX.stopSizzle();
          st.phase = 'open';
          st.openAt = now;
          fwTimers.push(setTimeout(() => { if (alive && st && st.phase === 'open') launchFirework(W * 0.24, H * 0.27, true); }, 550));
          fwTimers.push(setTimeout(() => { if (alive && st && st.phase === 'open') launchFirework(W * 0.72, H * 0.23, false); }, 1050));
          fwTimers.push(setTimeout(() => {
            if (!alive || openedNotified) return;
            openedNotified = true;
            if (opts.onOpen) opts.onOpen();
          }, 1500));
        }

      } else if (st.phase === 'open') {
        drawMaskedCalligraphy(g, now);

        const elapsed = (now - st.openAt) / 1000;
        const fade = Math.max(0, Math.min(1, (elapsed - 1.15) / 1.05));
        const ease = 1 - Math.pow(1 - fade, 3);

        if (ease > 0.01) {
          const hasPhotos = photoImgs.length > 0;
          const padX = Math.max(12, W * 0.055);
          const cardW = W - padX * 2;
          const cardH = hasPhotos ? Math.min(H * 0.37, 178 * s) : Math.min(H * 0.45, 215 * s);
          const cardY = hasPhotos ? H * 0.315 : H * 0.355;

          g.save();
          g.globalAlpha = ease;
          g.translate(W * 0.5, cardY + cardH / 2 + (1 - ease) * 16);
          g.shadowColor = 'rgba(0, 0, 0, 0.55)'; g.shadowBlur = 22; g.shadowOffsetY = 9;
          g.fillStyle = 'rgba(6, 12, 30, 0.74)';
          g.beginPath(); g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 15 * s); g.fill();
          g.shadowColor = 'transparent';
          g.strokeStyle = 'rgba(255, 214, 118, 0.52)'; g.lineWidth = 1.4;
          g.beginPath(); g.roundRect(-cardW / 2 + 5 * s, -cardH / 2 + 5 * s, cardW - 10 * s, cardH - 10 * s, 11 * s); g.stroke();

          g.textAlign = 'center';
          const innerW = cardW - 32 * s;
          let ty = -cardH / 2 + 30 * s;

          const hlFs = Math.max(12.5, Math.round((message.length > 220 ? 19 : 23) * s));
          g.fillStyle = '#ffd56e';
          g.font = `italic 700 ${hlFs}px ${DISPLAY_FONT}`;
          wrapLines(g, headline, innerW, 2).forEach((l) => { g.fillText(l, 0, ty); ty += hlFs * 1.12; });

          g.fillStyle = 'rgba(255, 214, 118, 0.65)';
          g.fillRect(-26 * s, ty - hlFs * 0.5, 52 * s, 1.4);
          ty += 10 * s;

          const msgFs = Math.max(9, Math.round((message.length > 260 ? 9.8 : message.length > 160 ? 11 : 12.2) * s));
          const lineH = msgFs * 1.36;
          const availH = (cardH / 2 - 26 * s) - ty;
          const maxL = Math.max(2, Math.floor(availH / lineH));
          g.fillStyle = 'rgba(244, 248, 255, 0.94)';
          g.font = `500 ${msgFs}px ${BODY_FONT}`;
          wrapLines(g, message, innerW, maxL).forEach((l) => { g.fillText(l, 0, ty); ty += lineH; });

          if (fromName) {
            const frFs = Math.max(10, Math.round(13.8 * s));
            g.fillStyle = '#ffd56e';
            g.font = `italic 700 ${frFs}px ${DISPLAY_FONT}`;
            YLT.fillSignOff(g, YLT.signOff(cfg.signoff, fromName), 0, cardH / 2 - 14 * s, innerW, frFs, (px) => `italic 700 ${px}px ${DISPLAY_FONT}`);
          }
          g.restore();

          // Fanned Polaroids (0-3) below the card
          st.photoRects = [];
          if (hasPhotos) {
            const pEase = 1 - Math.pow(1 - Math.max(0, Math.min(1, (elapsed - 1.55) / 0.9)), 3);
            if (pEase > 0.01) {
              const n = photoImgs.length;
              const pyBot = H * 0.83;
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
                g.translate(isZoom ? W * 0.5 : sp.x, isZoom ? H * 0.5 : sp.y + (1 - pEase) * 16);
                g.rotate(isZoom ? 0 : sp.rot);
                const sc = isZoom ? Math.min((W * 0.84) / bw, (H * 0.74) / bh) : 1;
                g.scale(sc, sc);
                g.shadowColor = 'rgba(0, 0, 0, 0.58)'; g.shadowBlur = isZoom ? 30 : 14; g.shadowOffsetY = 8;
                g.fillStyle = '#fffdf7';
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
          }
        }
      }

      // Rockets & branching sparks (strictly dt-based!)
      g.save();
      g.globalCompositeOperation = 'lighter';
      st.rockets.forEach((rk) => {
        rk.t += dt;
        const p = Math.min(1, rk.t / rk.dur);
        const ease = 1 - Math.pow(1 - p, 2);
        const nx = rk.sx + (rk.tx - rk.sx) * ease;
        const ny = rk.sy + (rk.ty - rk.sy) * ease;
        g.strokeStyle = 'rgba(255, 224, 140, 0.85)'; g.lineWidth = 2.0;
        g.beginPath(); g.moveTo(rk.x, rk.y); g.lineTo(nx, ny); g.stroke();
        rk.x = nx; rk.y = ny;
        if (Math.random() < 0.45) spawnSparks(nx, ny, 1, 0.28);
        if (p >= 1) { rk.done = true; explodeFirework(rk.tx, rk.ty, rk.pal, rk.withChime); }
      });
      st.rockets = st.rockets.filter((rk) => !rk.done);

      const drag = Math.pow(0.14, dt);
      st.sparks.forEach((sp) => {
        sp.px = sp.x; sp.py = sp.y;
        sp.x += sp.vx * dt; sp.y += sp.vy * dt;
        sp.vx *= drag; sp.vy = sp.vy * drag + 160 * dt;
        sp.life -= dt;
        if (sp.life <= 0) return;

        if (sp.fork && sp.life < 0.16) {
          sp.fork = false;
          const baseA = Math.atan2(sp.vy, sp.vx);
          [-0.7, 0, 0.7].forEach((da) => {
            const a = baseA + da;
            st.sparks.push({ x: sp.x, y: sp.y, px: sp.x, py: sp.y, vx: Math.cos(a) * 72 * s, vy: Math.sin(a) * 72 * s, life: 0.12, maxLife: 0.12, col: '#fff7d6', size: 0.85, fork: false });
          });
        }

        g.globalAlpha = Math.max(0, Math.min(1, (sp.life / sp.maxLife) * 1.5));
        g.strokeStyle = sp.col; g.lineWidth = sp.size; g.lineCap = 'round';
        g.beginPath(); g.moveTo(sp.px, sp.py); g.lineTo(sp.x, sp.y); g.stroke();
      });
      st.sparks = st.sparks.filter((sp) => sp.life > 0);
      g.restore();

      g.restore();
      raf = requestAnimationFrame(drawScene);
    }

    /* ---- Pointer interaction ---- */
    canvas.addEventListener('pointerdown', (e) => {
      if (opts.preview) return;
      SFX.ensure();
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;

      if (st.phase === 'idle') {
        ignite(false);
      } else if (st.phase === 'open') {
        if (st.zoomPhoto >= 0) { st.zoomPhoto = -1; return; }
        const hit = st.photoRects.find((rect) => x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h);
        if (hit) st.zoomPhoto = hit.idx;
        else if (!opts.reduce) launchFirework(x, Math.min(y, H * 0.65), false);
      }
    });

    igniteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      ignite(false);
    });

    function resize() {
      const r = root.getBoundingClientRect();
      W = Math.max(120, Math.round(r.width));
      H = Math.max(140, Math.round(r.height));
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      if (st && st.phase === 'open' && st.cal) {
        st.cal = buildCalligraphyLayer(skyText());
        maskCtx.save(); maskCtx.fillStyle = '#ffffff'; maskCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height); maskCtx.restore();
      }
    }

    const ro = new ResizeObserver(resize);
    ro.observe(root);

    syncPhotos(cfg.photos);
    resetState(false);
    resize();
    if (opts.preview) schedulePreviewReveal(1100);
    raf = requestAnimationFrame(drawScene);

    return {
      open: (instant) => ignite(!!instant),
      previewReveal: (delayMs) => { SFX.stopAll(); resetState(false); schedulePreviewReveal(delayMs); },
      reset: () => { SFX.stopAll(); resetState(false); },
      update: (next) => {
        const prevLabel = skyText();
        cfg = Object.assign({}, cfg, next);
        syncPhotos(cfg.photos);
        const nextLabel = skyText();
        if (st && st.phase === 'open' && nextLabel !== prevLabel) {
          st.cal = buildCalligraphyLayer(nextLabel);
          maskCtx.save(); maskCtx.fillStyle = '#ffffff'; maskCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height); maskCtx.restore();
        }
      },
      dispose: () => {
        alive = false;
        clearTimers();
        cancelAnimationFrame(raf);
        SFX.stopAll();
        ro.disconnect();
        container.textContent = '';
      },
    };
  }

  YLT.sparkler = { create };
})();
