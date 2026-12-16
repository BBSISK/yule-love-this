/* Yule Love This: Interactive "Pull the Christmas Cracker" engine.
 *
 * Uses the real isolated Christmas cracker photograph over a frosted snowy backdrop,
 * tactile drag-to-pull tension with paper-creak foley, a slowed-down jagged tear split,
 * gunpowder smoke wisp, metallic confetti, fluttering gold paper crown, embossed
 * gold-foil greeting card, fanned Polaroids (0-3, tap to zoom), and a folded paper joke slip.
 *
 * Zero external requests; strict-CSP safe; all user text drawn via Canvas fillText / textContent.
 */
(function () {
  const YLT = (window.YLT = window.YLT || {});

  const JOKES = [
    ['What do snowmen eat for breakfast?', 'Frosted Flakes! ❄️'],
    ['Why did Santa go to music school?', 'To improve his wrapping! 🎁'],
    ['What do you call an elf who sings?', 'A wrapper! 🎶'],
    ['Why are Christmas trees so bad at knitting?', 'They keep dropping their needles! 🎄'],
    ['What does Santa suffer from if he gets stuck in a chimney?', 'Claustrophobia! 🎅'],
    ['Who delivers presents to cats?', 'Santa Paws! 🐾'],
    ['What do you get if you cross a bell with a skunk?', 'Jingle Smells! 🔔'],
  ];

  /* ---- Procedural 3-layer foley + warm celesta flourish (respects YLT.music mute) ---- */
  const SFX = (function () {
    let ctx = null, reverb = null, activeGains = [];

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
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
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

    function stopAll() {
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
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.connect(c.destination);
      if (reverb) g.connect(reverb);
      track(g);
      [[1, 1], [2, 0.22], [3.01, 0.08]].forEach(([m, a]) => {
        const o = c.createOscillator(), og = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(freq * m, t); og.gain.value = a;
        o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 0.05);
      });
    }

    let lastCreak = 0;
    function playCreak(tension) {
      const c = ensure();
      if (!c) return;
      const now = performance.now();
      if (now - lastCreak < 90) return;
      lastCreak = now;
      const src = c.createBufferSource();
      src.buffer = noiseBuffer(0.055);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1700 + tension * 2400; bp.Q.value = 4;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.06 + tension * 0.085, c.currentTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.05);
      src.connect(bp); bp.connect(g); g.connect(c.destination);
      src.start();
    }

    function playRustle() {
      const c = ensure();
      if (!c) return;
      const src = c.createBufferSource();
      src.buffer = noiseBuffer(0.14);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 1.6;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, c.currentTime);
      g.gain.linearRampToValueAtTime(0.11, c.currentTime + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.13);
      src.connect(bp); bp.connect(g); g.connect(c.destination);
      src.start();
    }

    function playBang() {
      const c = ensure();
      if (!c) return;
      const t = c.currentTime;
      // 1. Sharp gunpowder snap
      const snap = c.createBufferSource(); snap.buffer = noiseBuffer(0.28);
      const hp = c.createBiquadFilter(); hp.type = 'highpass';
      hp.frequency.setValueAtTime(1100, t); hp.frequency.exponentialRampToValueAtTime(240, t + 0.15);
      const sg = c.createGain(); sg.gain.setValueAtTime(0.95, t); sg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      snap.connect(hp); hp.connect(sg); sg.connect(c.destination); sg.connect(reverb); snap.start(t); track(sg);

      // 2. Cardboard pop thump
      const sub = c.createOscillator(), subG = c.createGain();
      sub.type = 'triangle'; sub.frequency.setValueAtTime(190, t); sub.frequency.exponentialRampToValueAtTime(46, t + 0.13);
      subG.gain.setValueAtTime(0.5, t); subG.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      sub.connect(subG); subG.connect(c.destination); sub.start(t); sub.stop(t + 0.16); track(subG);

      // 3. Paper rip tail
      const rip = c.createBufferSource(); rip.buffer = noiseBuffer(0.24);
      const rbp = c.createBiquadFilter(); rbp.type = 'bandpass'; rbp.frequency.value = 2600;
      const rg = c.createGain();
      rg.gain.setValueAtTime(0.001, t + 0.02); rg.gain.linearRampToValueAtTime(0.24, t + 0.07); rg.gain.exponentialRampToValueAtTime(0.001, t + 0.23);
      rip.connect(rbp); rbp.connect(rg); rg.connect(c.destination); rip.start(t + 0.02); track(rg);

      // 4. Warm celesta chord flourish (timed to swell as the card emerges)
      [523.25, 659.25, 783.99, 987.77, 1174.66, 1318.51, 1567.98].forEach((f, i) => {
        playBell(f, t + 0.28 + i * 0.085, 1.55, 0.1);
      });
    }

    function playSparkle() {
      const c = ensure();
      if (!c) return;
      const fs = [1046.5, 1318.5, 1567.98, 2093];
      playBell(fs[Math.floor(Math.random() * fs.length)], c.currentTime, 0.6, 0.065);
    }

    // Hook into YLT.music.stop so opening a video or voice note hushes cracker chimes too
    if (YLT.music && typeof YLT.music.stop === 'function' && !YLT.music.__crackerHooked) {
      const origStop = YLT.music.stop;
      YLT.music.stop = function () {
        stopAll();
        return origStop.apply(this, arguments);
      };
      YLT.music.__crackerHooked = true;
    }

    return { ensure, playCreak, playRustle, playBang, playSparkle, stopAll };
  })();

  /* ---- Shared static image loaders ---- */
  function assetUrl(metaName, fallback) {
    const m = document.querySelector('meta[name="' + metaName + '"]');
    return (m && m.content) || fallback;
  }

  const sharedCrackerImg = new Image();
  let sharedCrackerReady = false;
  sharedCrackerImg.onload = () => { sharedCrackerReady = true; };
  sharedCrackerImg.src = assetUrl('ylt-cracker-img', '/static/img/cracker.png');

  const sharedBgImg = new Image();
  let sharedBgReady = false;
  sharedBgImg.onload = () => { sharedBgReady = true; };
  sharedBgImg.src = assetUrl('ylt-cracker-bg', '/static/img/cracker-bg.jpg');

  const DISPLAY_FONT = '"YLT Display", Georgia, "Times New Roman", serif';
  const BODY_FONT = '"YLT Body", system-ui, -apple-system, sans-serif';
  const SLANT = -24 * Math.PI / 180;
  const SPLIT_FRAC = 0.695; // authentic tear at the right pinch
  const JAG = [0, 7, -5, 9, -6, 6, -8, 5, -4, 8, -3, 0];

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
   * CREATE AN INTERACTIVE CRACKER CARD INSTANCE
   * ========================================================================= */
  function create(container, initialCfg, opts) {
    opts = Object.assign({ preview: false, reduce: false, onOpen: null }, opts || {});
    let cfg = Object.assign({ headline: 'Merry Christmas!', to: '', from: '', message: '', photos: [], emoji: [] }, initialCfg);

    container.textContent = '';
    const root = document.createElement('div');
    root.className = 'ylt-cr-root';

    const canvas = document.createElement('canvas');
    canvas.className = 'ylt-cr-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    root.append(canvas);

    // Accessible bottom pill button inside the card (Tap to snap -> Unfold cracker joke)
    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'ylt-cr-btn';
    actionBtn.textContent = '🧨 Tap to snap';
    if (opts.preview) actionBtn.hidden = true;
    root.append(actionBtn);

    // Authentic creased paper cracker joke overlay
    const jokeDlg = document.createElement('div');
    jokeDlg.className = 'ylt-cr-joke-overlay';
    jokeDlg.hidden = true;
    jokeDlg.setAttribute('role', 'dialog');
    jokeDlg.setAttribute('aria-modal', 'true');
    jokeDlg.setAttribute('aria-label', 'Christmas cracker joke');
    const jokeSlip = document.createElement('div');
    jokeSlip.className = 'ylt-cr-joke-slip';
    const jokeTitle = document.createElement('div');
    jokeTitle.className = 'ylt-cr-joke-head';
    jokeTitle.textContent = '✦ Christmas Cracker Motto ✦';
    const jokeQ = document.createElement('p');
    jokeQ.className = 'ylt-cr-joke-q';
    const jokeA = document.createElement('p');
    jokeA.className = 'ylt-cr-joke-a';
    const jokeClose = document.createElement('button');
    jokeClose.type = 'button';
    jokeClose.className = 'ylt-cr-joke-close';
    jokeClose.textContent = 'Groan & fold away';
    jokeSlip.append(jokeTitle, jokeQ, jokeA, jokeClose);
    jokeDlg.append(jokeSlip);
    root.append(jokeDlg);

    container.append(root);

    const ctx = canvas.getContext('2d');
    let W = 380, H = 450, DPR = 2;
    let raf = 0, alive = true, openedNotified = false, openTimer = 0, previewTimer = 0;
    let jokeIdx = Math.floor(Math.random() * JOKES.length);
    let photoImgs = []; // { src, img, ready }
    let pointer = { down: false, x: 0, y: 0, startX: 0, startY: 0, normX: 0.5 };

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
      clearTimeout(openTimer);
      clearTimeout(previewTimer);
      openedNotified = false;
      jokeDlg.hidden = true;
      st = {
        phase: startOpen ? 'popped' : 'idle',
        pull: 0, pullVel: 0,
        autoPullStart: 0,
        popTime: startOpen ? performance.now() - 8000 : 0,
        flash: 0, shake: 0,
        halves: null,
        confetti: [],
        smoke: [],
        sparkles: [],
        bokeh: Array.from({ length: 12 }, (_, i) => ({
          x: Math.random(), y: Math.random(),
          r: 14 + Math.random() * 28,
          vx: (Math.random() - 0.5) * 0.00035,
          vy: -0.00018 - Math.random() * 0.00035,
          ph: Math.random() * 6.28,
          col: i % 2 === 0 ? '255, 245, 220' : '255, 224, 150',
        })),
        zoomPhoto: -1,
        photoRects: [],
      };
      if (!opts.preview) {
        actionBtn.hidden = false;
        actionBtn.textContent = startOpen ? '🎭 Unfold cracker joke' : '🧨 Tap to snap';
      }
    }

    function schedulePreviewReveal(delayMs) {
      clearTimeout(previewTimer);
      if (opts.reduce) { snap(true); return; }
      previewTimer = setTimeout(() => {
        if (!alive || !st || st.phase === 'popped') return;
        st.phase = 'autopull';
        st.autoPullStart = performance.now();
      }, delayMs == null ? 1100 : delayMs);
    }

    function snap(instant) {
      if (!st || st.phase === 'popped') return;
      st.phase = 'popped';
      if (instant || opts.reduce) {
        st.popTime = performance.now() - 8000;
        if (!opts.preview) {
          actionBtn.hidden = false;
          actionBtn.textContent = '🎭 Unfold cracker joke';
        }
        if (!openedNotified) {
          openedNotified = true;
          if (opts.onOpen) opts.onOpen();
        }
        return;
      }

      st.popTime = performance.now();
      st.flash = 0.92;
      st.shake = 10;
      if (!opts.preview) SFX.playBang();
      if (navigator.vibrate) try { navigator.vibrate([30, 18, 55]); } catch (e) {}

      const drawW = W * 0.94;
      const drawH = sharedCrackerReady ? drawW * (sharedCrackerImg.naturalHeight / sharedCrackerImg.naturalWidth) : drawW * 0.27;
      const seamOff = drawW * (SPLIT_FRAC - 0.5);
      const cosA = Math.cos(SLANT), sinA = Math.sin(SLANT);
      const cx0 = W * 0.5, cy0 = H * 0.44;
      const seamX = cx0 + cosA * seamOff;
      const seamY = cy0 + sinA * seamOff;

      // Slow, dramatic cinematic split so you savour the torn real halves separating!
      st.halves = [
        { side: -1, x: seamX - cosA * 6, y: seamY - sinA * 6, vx: -cosA * 1.9, vy: -sinA * 1.9 - 1.05, rot: SLANT - 0.04, vrot: -0.02, alpha: 1, drawW, drawH },
        { side: 1, x: seamX + cosA * 6, y: seamY + sinA * 6, vx: cosA * 2.6, vy: sinA * 2.6 - 1.25, rot: SLANT + 0.05, vrot: 0.032, alpha: 1, drawW, drawH },
      ];

      // Gentle puff of gunpowder smoke drifting slowly upward from the torn pinch
      for (let i = 0; i < 16; i++) {
        st.smoke.push({
          x: seamX + (Math.random() - 0.5) * 20,
          y: seamY + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 0.55,
          vy: -0.35 - Math.random() * 0.65,
          r: 10 + Math.random() * 16,
          grow: 0.25 + Math.random() * 0.32,
          alpha: 0.4 + Math.random() * 0.22,
        });
      }

      // 165 floaty metallic gold/crimson/holly confetti particles
      const cols = ['#ffd36b', '#fff3c4', '#c81d2c', '#1c7c4a', '#ffffff', '#e6b136', '#ff8fa3'];
      for (let i = 0; i < 165; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.4 + Math.random() * 6.8;
        st.confetti.push({
          x: seamX + (Math.random() - 0.5) * 18,
          y: seamY + (Math.random() - 0.5) * 12,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 3.0,
          w: 4.5 + Math.random() * 7.5,
          h: 3.5 + Math.random() * 5.5,
          col: cols[i % cols.length],
          rot: Math.random() * 6.28,
          vrot: (Math.random() - 0.5) * 0.16,
          tilt: Math.random() * 6.28,
          vtilt: 0.08 + Math.random() * 0.12,
          shape: i % 6 === 0 ? 'star' : i % 9 === 0 ? 'ribbon' : 'foil',
          life: 1,
        });
      }

      actionBtn.hidden = true;
      openTimer = setTimeout(() => {
        if (!alive) return;
        if (!opts.preview) {
          actionBtn.textContent = '🎭 Unfold cracker joke';
          actionBtn.hidden = false;
        }
        if (!openedNotified) {
          openedNotified = true;
          if (opts.onOpen) opts.onOpen();
        }
      }, 1900);
    }

    function drawRealHalf(g, side, x, y, drawW, drawH, rot, torn) {
      if (!sharedCrackerReady) return;
      const seamX = drawW * SPLIT_FRAC;
      g.save();
      g.translate(x, y);
      g.rotate(rot);

      g.shadowColor = 'rgba(10, 22, 42, 0.52)';
      g.shadowBlur = 22;
      g.shadowOffsetY = 12;

      g.beginPath();
      if (side < 0) {
        g.moveTo(-seamX - 4, -drawH / 2 - 4);
        g.lineTo(0, -drawH / 2 - 4);
        if (torn) {
          for (let i = 0; i < JAG.length; i++) g.lineTo(JAG[i], -drawH / 2 + (i / (JAG.length - 1)) * drawH);
        } else {
          g.lineTo(0, drawH / 2 + 4);
        }
        g.lineTo(-seamX - 4, drawH / 2 + 4);
      } else {
        if (torn) {
          g.moveTo(JAG[0], -drawH / 2 - 4);
          for (let i = 0; i < JAG.length; i++) g.lineTo(JAG[i], -drawH / 2 + (i / (JAG.length - 1)) * drawH);
        } else {
          g.moveTo(0, -drawH / 2 - 4);
          g.lineTo(0, drawH / 2 + 4);
        }
        g.lineTo(drawW - seamX + 4, drawH / 2 + 4);
        g.lineTo(drawW - seamX + 4, -drawH / 2 - 4);
      }
      g.closePath();

      g.save();
      g.clip();
      g.drawImage(sharedCrackerImg, -seamX, -drawH / 2, drawW, drawH);
      g.shadowColor = 'transparent';
      g.restore();

      if (torn) {
        g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(246, 234, 210, 0.9)';
        g.lineWidth = 2;
        g.beginPath();
        for (let i = 0; i < JAG.length; i++) {
          const ty = -drawH * 0.36 + (i / (JAG.length - 1)) * (drawH * 0.72);
          if (i === 0) g.moveTo(JAG[i], ty); else g.lineTo(JAG[i], ty);
        }
        g.stroke();
      }
      g.restore();
    }

    function drawCrown(g, cx, cy, rot, scale) {
      g.save();
      g.translate(cx, cy);
      g.rotate(rot);
      g.scale(scale, scale);
      g.shadowColor = 'rgba(0, 0, 0, 0.36)';
      g.shadowBlur = 10;
      g.shadowOffsetY = 4;
      const cg = g.createLinearGradient(-34, -22, 34, 14);
      cg.addColorStop(0, '#c78c18');
      cg.addColorStop(0.32, '#fff0a8');
      cg.addColorStop(0.62, '#d99a1e');
      cg.addColorStop(1, '#9c680c');
      g.fillStyle = cg;
      g.beginPath();
      g.moveTo(-36, 12); g.lineTo(-32, -16); g.lineTo(-16, -2);
      g.lineTo(0, -24); g.lineTo(16, -2); g.lineTo(32, -16); g.lineTo(36, 12);
      g.closePath();
      g.fill();
      g.shadowColor = 'transparent';
      g.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(-16, -2); g.lineTo(-16, 12);
      g.moveTo(0, -24); g.lineTo(0, 12);
      g.moveTo(16, -2); g.lineTo(16, 12);
      g.stroke();
      g.restore();
    }

    function drawScene(now) {
      if (!alive) return;
      const g = ctx;
      g.save();
      g.scale(DPR, DPR);
      g.clearRect(0, 0, W, H);

      if (st.shake > 0.2) {
        g.translate((Math.random() - 0.5) * st.shake, (Math.random() - 0.5) * st.shake);
        st.shake *= 0.86;
      }

      // 1. Frosted winter trees backdrop photograph
      if (sharedBgReady) {
        drawCover(g, sharedBgImg, 0, 0, W, H);
        // Gentle winter vignette for crisp readability of text & bright cracker contrast
        const vig = g.createRadialGradient(W * 0.5, H * 0.45, W * 0.16, W * 0.5, H * 0.5, H * 0.72);
        vig.addColorStop(0, 'rgba(10, 24, 52, 0.08)');
        vig.addColorStop(1, 'rgba(8, 20, 44, 0.46)');
        g.fillStyle = vig;
        g.fillRect(0, 0, W, H);
      } else {
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#5a8cd4'); bg.addColorStop(1, '#dce8f8');
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
      }

      // Very slow, soft snow-sparkle bokeh
      if (!opts.reduce) {
        st.bokeh.forEach((b) => {
          b.x = (b.x + b.vx + 1) % 1;
          b.y = (b.y + b.vy + 1) % 1;
          const a = 0.06 + 0.05 * Math.sin(now * 0.0007 + b.ph);
          const gr = g.createRadialGradient(b.x * W, b.y * H, 0, b.x * W, b.y * H, b.r);
          gr.addColorStop(0, `rgba(${b.col}, ${a})`);
          gr.addColorStop(1, `rgba(${b.col}, 0)`);
          g.fillStyle = gr;
          g.beginPath(); g.arc(b.x * W, b.y * H, b.r, 0, Math.PI * 2); g.fill();
        });
      }

      const toName = (cfg.to || '').trim();
      const fromName = (cfg.from || '').trim();
      const headline = (cfg.headline || 'Merry Christmas!').trim();
      const message = (cfg.message || '').trim();

      if (st.phase !== 'popped') {
        /* ---- INTACT SLANTED CRACKER + ELASTIC PULL ---- */
        if (st.phase === 'autopull') {
          const ap = Math.min(1, (now - st.autoPullStart) / 850);
          st.pull = ap * ap * 0.74;
          if (ap >= 1) { snap(false); }
        } else if (!pointer.down && st.pull > 0) {
          st.pullVel += -st.pull * 0.22;
          st.pullVel *= 0.76;
          st.pull = Math.max(0, st.pull + st.pullVel);
        }

        const p = st.pull;
        const jitter = p > 0.4 ? (p - 0.4) * 6.5 : 0;
        const jx = (Math.random() - 0.5) * jitter;
        const jy = (Math.random() - 0.5) * jitter;

        const drawW = W * 0.94;
        const drawH = sharedCrackerReady ? drawW * (sharedCrackerImg.naturalHeight / sharedCrackerImg.naturalWidth) : drawW * 0.27;
        const seamOff = drawW * (SPLIT_FRAC - 0.5);
        const cosA = Math.cos(SLANT), sinA = Math.sin(SLANT);
        const cx0 = W * 0.5 + jx;
        const cy0 = H * 0.44 + (opts.reduce ? 0 : Math.sin(now * 0.0018) * 2.5) + jy;
        const seamX = cx0 + cosA * seamOff;
        const seamY = cy0 + sinA * seamOff;
        const gap = p * 30;

        // Exposed brown/red paper snap-strip inside the slanted pinch
        if (gap > 1.5) {
          g.save();
          g.translate(seamX, seamY);
          g.rotate(SLANT);
          g.fillStyle = '#d9c59a';
          g.fillRect(-gap - 10, -4.5, (gap + 10) * 2, 9);
          g.fillStyle = '#8b2b2b';
          g.fillRect(-10, -3.5, 20, 7);
          if (p > 0.5) {
            const spR = 10 + (p - 0.5) * 44;
            const sg = g.createRadialGradient(0, 0, 1, 0, 0, spR);
            sg.addColorStop(0, '#ffffff');
            sg.addColorStop(0.38, 'rgba(255, 210, 80, 0.95)');
            sg.addColorStop(1, 'rgba(255, 110, 20, 0)');
            g.fillStyle = sg; g.beginPath(); g.arc(0, 0, spR, 0, Math.PI * 2); g.fill();
          }
          g.restore();
        }

        drawRealHalf(g, -1, seamX - cosA * gap * 0.45, seamY - sinA * gap * 0.45, drawW, drawH, SLANT - p * 0.04, false);
        drawRealHalf(g, 1, seamX + cosA * gap * 0.75, seamY + sinA * gap * 0.75, drawW, drawH, SLANT + p * 0.06, false);

        // Cream gift tag hanging straight down vertically from the slanted left pinch
        const pinchOff = drawW * (0.31 - 0.5) - gap * 0.4;
        const tagX = cx0 + cosA * pinchOff;
        const tagY = cy0 + sinA * pinchOff + drawH * 0.22;
        const tagW = Math.min(148, W * 0.4);
        const tagH = Math.round(tagW * 0.48);
        g.save();
        g.translate(tagX, tagY);
        g.rotate((opts.reduce ? 0 : Math.sin(now * 0.0022) * 0.03) + p * 0.14);
        g.strokeStyle = '#d9ac46'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(0, -12); g.lineTo(0, 16); g.stroke();
        g.shadowColor = 'rgba(10, 20, 40, 0.38)'; g.shadowBlur = 14; g.shadowOffsetY = 6;
        g.fillStyle = '#fffaf0';
        g.beginPath(); g.roundRect(-tagW / 2, 14, tagW, tagH, 9); g.fill();
        g.shadowColor = 'transparent';
        g.strokeStyle = '#d4a442'; g.lineWidth = 1.4;
        g.strokeRect(-tagW / 2 + 5, 19, tagW - 10, tagH - 10);
        g.fillStyle = '#381e12'; g.textAlign = 'center';
        const tagFs = Math.max(13, Math.round(W * 0.05));
        g.font = `italic 700 ${tagFs}px ${DISPLAY_FONT}`;
        g.fillText(toName ? 'For ' + toName : 'For you', 0, 14 + tagH * 0.5);
        if (fromName) {
          g.fillStyle = '#78553d';
          g.font = `600 ${Math.max(10, Math.round(W * 0.03))}px ${BODY_FONT}`;
          g.fillText('from ' + fromName, 0, 14 + tagH * 0.8);
        }
        g.restore();

        // Frosted pull prompt pill above the slanted cracker
        const promptY = Math.max(40, cy0 - drawH * 1.18);
        const label = p > 0.08 ? (p > 0.55 ? 'ALMOST THERE… PULL!' : 'KEEP PULLING…') : '↙  PULL APART TO CRACK  ↗';
        g.save();
        g.font = `700 ${Math.max(11, Math.round(W * 0.033))}px ${BODY_FONT}`;
        const tw = g.measureText(label).width + 26;
        g.fillStyle = 'rgba(12, 24, 48, 0.55)';
        g.beginPath(); g.roundRect(W * 0.5 - tw / 2, promptY - 15, tw, 28, 14); g.fill();
        g.fillStyle = '#fff7e6';
        g.textAlign = 'center';
        g.fillText(label, W * 0.5, promptY + 4);

        if (p > 0.03) {
          const bw = Math.min(160, W * 0.44), bh = 6;
          g.fillStyle = 'rgba(12, 24, 48, 0.4)';
          g.beginPath(); g.roundRect(W * 0.5 - bw / 2, promptY + 20, bw, bh, 3); g.fill();
          const barG = g.createLinearGradient(W * 0.5 - bw / 2, 0, W * 0.5 + bw / 2, 0);
          barG.addColorStop(0, '#ffd36b'); barG.addColorStop(1, '#d62839');
          g.fillStyle = barG;
          g.beginPath(); g.roundRect(W * 0.5 - bw / 2, promptY + 20, bw * Math.min(1, p / 0.72), bh, 3); g.fill();
        }
        g.restore();

      } else {
        /* ---- POPPED REVEAL (SLOWED SPLIT -> CARD -> POLAROIDS -> CROWN) ---- */
        const elapsed = (now - st.popTime) / 1000;
        const easeOutBack = (t) => {
          t = Math.max(0, Math.min(1, t));
          return 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
        };

        const loadedPhotos = photoImgs.filter((p) => p.ready);
        const hasPhotos = photoImgs.length > 0;
        const padX = Math.max(14, W * 0.055);
        const cardW = W - padX * 2;
        const cardH = hasPhotos ? Math.min(H * 0.47, 250) : Math.min(H * 0.62, 310);
        const cardY = hasPhotos ? Math.max(22, H * 0.065) : (H - cardH) * 0.46;

        // 1. Luxury embossed cream-and-gold card (begins emerging at 0.85s so you enjoy the slow split!)
        const cardT = easeOutBack((elapsed - 0.85) / 0.95);
        if (cardT > 0.01) {
          g.save();
          g.translate(W * 0.5, cardY + cardH / 2);
          g.scale(cardT, cardT);
          g.shadowColor = 'rgba(10, 22, 42, 0.44)'; g.shadowBlur = 26; g.shadowOffsetY = 12;
          const cg = g.createLinearGradient(-cardW / 2, -cardH / 2, cardW / 2, cardH / 2);
          cg.addColorStop(0, 'rgba(255, 251, 242, 0.96)');
          cg.addColorStop(1, 'rgba(246, 232, 206, 0.96)');
          g.fillStyle = cg;
          g.beginPath(); g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16); g.fill();
          g.shadowColor = 'transparent';

          // Subtle gold inner border
          const sh = g.createLinearGradient(-cardW / 2 + pointer.normX * 140, -cardH / 2, cardW / 2 + pointer.normX * 140, cardH / 2);
          sh.addColorStop(0, '#b3811e'); sh.addColorStop(0.48, '#fff0b3'); sh.addColorStop(0.56, '#d49e2a'); sh.addColorStop(1, '#855b0d');
          g.strokeStyle = sh; g.lineWidth = 2;
          g.beginPath(); g.roundRect(-cardW / 2 + 8, -cardH / 2 + 8, cardW - 16, cardH - 16, 11); g.stroke();

          // Dynamic typography that scales cleanly from builder thumbnail to full phone screen
          const s = W / 380;
          const innerW = cardW - 36 * s;
          let ty = -cardH / 2 + 34 * s;
          g.textAlign = 'center';

          const hlFs = Math.max(14, Math.round((message.length > 220 ? 22 : 26) * s));
          g.fillStyle = '#9e1b26';
          g.font = `italic 700 ${hlFs}px ${DISPLAY_FONT}`;
          const hlLines = wrapLines(g, headline, innerW, 2);
          hlLines.forEach((l) => { g.fillText(l, 0, ty); ty += hlFs * 1.12; });

          g.fillStyle = '#d4a442';
          g.fillRect(-30 * s, ty - hlFs * 0.55, 60 * s, 1.8);
          ty += 12 * s;

          if (toName) {
            const toFs = Math.max(10, Math.round(13 * s));
            g.fillStyle = '#4a2e1b';
            g.font = `700 ${toFs}px ${BODY_FONT}`;
            g.fillText('Dear ' + toName + ',', 0, ty);
            ty += toFs * 1.45;
          }

          const msgFs = Math.max(9.5, Math.round((message.length > 260 ? 10.5 : message.length > 160 ? 11.8 : 13) * s));
          const availH = (cardH / 2 - 30 * s) - ty;
          const lineH = msgFs * 1.38;
          const maxL = Math.max(2, Math.floor(availH / lineH));
          g.fillStyle = '#4f3525';
          g.font = `500 ${msgFs}px ${BODY_FONT}`;
          const mLines = wrapLines(g, message, innerW, maxL);
          mLines.forEach((l) => { g.fillText(l, 0, ty); ty += lineH; });

          if (fromName) {
            const frFs = Math.max(10.5, Math.round(14.5 * s));
            g.fillStyle = '#9e1b26';
            g.font = `italic 700 ${frFs}px ${DISPLAY_FONT}`;
            YLT.fillSignOff(g, YLT.signOff(cfg.signoff, fromName), 0, cardH / 2 - 17 * s, innerW, frFs, (px) => `italic 700 ${px}px ${DISPLAY_FONT}`);
          }
          g.restore();
        }

        // 2. Fanned Polaroids (1, 2, or 3 real uploaded photos — tap any to zoom!)
        st.photoRects = [];
        let crownTarget = { x: W * 0.5 - cardW * 0.42, y: cardY + 2, rot: -0.26, scale: Math.min(1, W / 380) * 0.95 };
        if (hasPhotos) {
          const photoT = easeOutBack((elapsed - 1.25) / 0.95);
          if (photoT > 0.01) {
            const n = photoImgs.length;
            const py = cardY + cardH + Math.max(66, (H - (cardY + cardH)) * 0.43);
            const pw = n === 1 ? Math.min(156, W * 0.42) : n === 2 ? Math.min(134, W * 0.35) : Math.min(108, W * 0.285);
            const ph = pw * 1.15;
            const layouts = {
              1: [{ x: W * 0.5, y: py, rot: -0.04 }],
              2: [{ x: W * 0.31, y: py, rot: -0.08 }, { x: W * 0.69, y: py + 4, rot: 0.07 }],
              3: [{ x: W * 0.21, y: py + 6, rot: -0.1 }, { x: W * 0.5, y: py - 4, rot: 0.02 }, { x: W * 0.79, y: py + 6, rot: 0.09 }],
            }[n];

            crownTarget = {
              x: layouts[0].x - pw * 0.14,
              y: layouts[0].y - ph * 0.52,
              rot: layouts[0].rot - 0.18,
              scale: Math.min(1, pw / 132),
            };

            // Draw unzoomed photos first, then zoomed photo on top
            const order = layouts.map((_, i) => i).sort((a, b) => (a === st.zoomPhoto ? 1 : b === st.zoomPhoto ? -1 : 0));
            order.forEach((i) => {
              const sp = layouts[i];
              const isZoom = st.zoomPhoto === i;
              const rec = photoImgs[i];
              g.save();
              const tx = isZoom ? W * 0.5 : sp.x;
              const ty = isZoom ? H * 0.48 : sp.y;
              const sc = isZoom ? Math.min((W * 0.84) / pw, (H * 0.76) / ph) : photoT;
              g.translate(tx, ty);
              g.rotate(isZoom ? 0 : sp.rot);
              g.scale(sc, sc);
              g.shadowColor = 'rgba(10, 22, 42, 0.48)'; g.shadowBlur = isZoom ? 32 : 16; g.shadowOffsetY = 8;
              g.fillStyle = '#fffdf7';
              g.beginPath(); g.roundRect(-pw / 2, -ph / 2, pw, ph, 5); g.fill();
              g.shadowColor = 'transparent';
              const pad = pw * 0.07;
              const iw = pw - pad * 2;
              g.save();
              g.beginPath(); g.rect(-iw / 2, -ph / 2 + pad, iw, iw); g.clip();
              if (rec && rec.ready) {
                drawCover(g, rec.img, -iw / 2, -ph / 2 + pad, iw, iw);
              } else {
                g.fillStyle = '#e2e6ee'; g.fillRect(-iw / 2, -ph / 2 + pad, iw, iw);
              }
              g.restore();
              g.restore();
              st.photoRects.push({ x: sp.x - pw / 2, y: sp.y - ph / 2, w: pw, h: ph, idx: i });
            });
          }
        }

        // 3. Crinkled metallic gold paper crown fluttering gracefully down!
        if (st.zoomPhoto < 0) {
          const cp = Math.max(0, Math.min(1, (elapsed - 1.45) / 1.65));
          if (cp > 0) {
            const ease = 1 - Math.pow(1 - cp, 3);
            const cx = crownTarget.x + Math.sin(cp * Math.PI * 3) * (1 - ease) * 38;
            const cy = -36 + (crownTarget.y + 36) * ease;
            const rot = crownTarget.rot + Math.sin(cp * Math.PI * 3) * (1 - ease) * 0.34;
            drawCrown(g, cx, cy, rot, crownTarget.scale);
          }
        }

        // 4. Slowed-down flying torn cracker halves (linger smoothly for ~2.5s so you savour the split!)
        if (st.halves) {
          st.halves.forEach((h) => {
            if (h.alpha <= 0.01) return;
            h.x += h.vx;
            h.y += h.vy;
            h.vx *= 0.99;
            h.vy += 0.065;
            h.rot += h.vrot;
            if (elapsed > 1.25) h.alpha = Math.max(0, h.alpha - 0.011);
            g.save();
            g.globalAlpha = h.alpha;
            drawRealHalf(g, h.side, h.x, h.y, h.drawW, h.drawH, h.rot, true);
            g.restore();
          });
        }
      }

      // 5. Gunpowder smoke wisp, confetti, tap sparkles & flash
      st.smoke.forEach((sm) => {
        sm.x += sm.vx + Math.sin(now * 0.0028 + sm.r) * 0.22;
        sm.y += sm.vy;
        sm.r += sm.grow;
        sm.alpha *= 0.982;
        if (sm.alpha < 0.01) return;
        const sg = g.createRadialGradient(sm.x, sm.y, 1, sm.x, sm.y, sm.r);
        sg.addColorStop(0, `rgba(242, 240, 236, ${sm.alpha})`);
        sg.addColorStop(0.55, `rgba(210, 214, 220, ${sm.alpha * 0.45})`);
        sg.addColorStop(1, 'rgba(210, 214, 220, 0)');
        g.fillStyle = sg; g.beginPath(); g.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2); g.fill();
      });
      st.smoke = st.smoke.filter((sm) => sm.alpha >= 0.01);

      st.confetti.forEach((c) => {
        c.x += c.vx; c.y += c.vy;
        c.vx *= 0.978; c.vy = c.vy * 0.978 + 0.075;
        c.rot += c.vrot; c.tilt += c.vtilt;
        c.life = c.y > H + 20 ? 0 : Math.max(0, c.life - 0.0024);
        if (c.life <= 0) return;
        g.save(); g.globalAlpha = Math.min(1, c.life * 2);
        g.translate(c.x, c.y); g.rotate(c.rot); g.scale(1, Math.cos(c.tilt));
        g.fillStyle = c.col;
        if (c.shape === 'star') { g.font = '13px serif'; g.textAlign = 'center'; g.fillText('✦', 0, 4); }
        else if (c.shape === 'ribbon') g.fillRect(-c.w * 0.9, -2, c.w * 1.8, 4);
        else g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        g.restore();
      });
      st.confetti = st.confetti.filter((c) => c.life > 0);

      st.sparkles.forEach((s) => {
        s.x += s.vx; s.y += s.vy; s.vy += 0.08; s.life -= 0.024;
        if (s.life > 0) {
          g.fillStyle = `rgba(255, 226, 135, ${s.life})`;
          g.beginPath(); g.arc(s.x, s.y, s.r * s.life, 0, Math.PI * 2); g.fill();
        }
      });
      st.sparkles = st.sparkles.filter((s) => s.life > 0);

      if (st.flash > 0.01) {
        g.fillStyle = `rgba(255, 246, 220, ${st.flash * 0.82})`;
        g.fillRect(0, 0, W, H);
        st.flash *= 0.85;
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
      if (opts.preview || !jokeDlg.hidden) return;
      SFX.ensure();
      const { x, y } = localXY(e);
      pointer.down = true;
      pointer.startX = pointer.x = x;
      pointer.startY = pointer.y = y;
      pointer.normX = Math.max(0, Math.min(1, x / (W || 1)));

      if (st.phase === 'popped') {
        if (st.zoomPhoto >= 0) { st.zoomPhoto = -1; return; }
        const hit = st.photoRects.find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
        if (hit) {
          st.zoomPhoto = hit.idx;
          SFX.playSparkle();
        } else {
          for (let i = 0; i < 16; i++) {
            const a = Math.random() * 6.28, spd = 1.4 + Math.random() * 4.2;
            st.sparkles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 1.4, r: 2 + Math.random() * 3, life: 1 });
          }
          SFX.playSparkle();
        }
      } else {
        st.phase = 'pulling';
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }
    }

    function onMove(e) {
      const { x, y } = localXY(e);
      pointer.x = x; pointer.y = y;
      pointer.normX = Math.max(0, Math.min(1, x / (W || 1)));
      if (!pointer.down || st.phase === 'popped') return;

      const dist = Math.hypot(x - pointer.startX, y - pointer.startY);
      const nextPull = Math.min(1, dist / (W * 0.34));
      if (nextPull > st.pull + 0.04) SFX.playCreak(nextPull);
      st.pull = nextPull;
      if (st.pull >= 0.72) snap(false);
    }

    function onUp() { pointer.down = false; }

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    function closeJoke() {
      if (jokeDlg.hidden) return;
      jokeDlg.hidden = true;
      SFX.playRustle();
      actionBtn.focus();
    }

    function onKey(e) { if (e.key === 'Escape' && !jokeDlg.hidden) closeJoke(); }
    document.addEventListener('keydown', onKey);
    jokeClose.addEventListener('click', closeJoke);
    jokeDlg.addEventListener('click', (e) => { if (e.target === jokeDlg) closeJoke(); });

    actionBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      SFX.ensure();
      if (st.phase !== 'popped') {
        snap(false);
      } else {
        const pair = JOKES[jokeIdx++ % JOKES.length];
        jokeQ.textContent = pair[0];
        jokeA.textContent = pair[1];
        jokeDlg.hidden = false;
        SFX.playRustle();
        jokeClose.focus();
      }
    });

    function resize() {
      const r = root.getBoundingClientRect();
      W = Math.max(120, Math.round(r.width));
      H = Math.max(140, Math.round(r.height));
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
    }

    const ro = new ResizeObserver(resize);
    ro.observe(root);

    syncPhotos(cfg.photos);
    resetState(false);
    resize();
    if (opts.preview) schedulePreviewReveal(1100);
    raf = requestAnimationFrame(drawScene);

    return {
      open: (instant) => snap(!!instant),
      previewReveal: (delayMs) => { SFX.stopAll(); resetState(false); schedulePreviewReveal(delayMs); },
      reset: () => { SFX.stopAll(); resetState(false); },
      update: (next) => {
        cfg = Object.assign({}, cfg, next);
        syncPhotos(cfg.photos);
      },
      dispose: () => {
        alive = false;
        clearTimeout(openTimer);
        clearTimeout(previewTimer);
        cancelAnimationFrame(raf);
        SFX.stopAll();
        ro.disconnect();
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        document.removeEventListener('keydown', onKey);
        container.textContent = '';
      },
    };
  }

  YLT.cracker = { create };
})();
