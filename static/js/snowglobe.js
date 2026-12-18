/* Yule Love This: interactive "Snow Globe" Christmas card.
 *
 * A studio heirloom glass-and-brass snow globe holds a miniature snow-covered alpine cottage.
 * Swirl your finger across the glass (or shake your phone / tap the button): 260 glistening
 * snowflakes and golden stardust whip into a swirling vortex clipped precisely inside the glass
 * dome with celesta music-box chimes. At peak swirl, the camera zooms straight into the glass
 * globe and emerges inside the full-size midnight winter wonderland as golden-ice sparkles spell
 * the headline above the message card and optional tap-to-zoom Polaroids (0-3).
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

  /* Sub-pixel calibrated spherical glass dome inside static/img/sg-globe.jpg (864x1152) */
  const PH = { w: 864, h: 1152 };
  const DOME = { cx: 0.4994, cy: 0.4883, r: 0.258, baseY: 0.638 };

  /* ---- Web Audio: delicate celesta music-box notes, soft snow-swirl shimmer, wonderland chord ---- */
  const SFX = (function () {
    let ctx = null, windBuf = null;
    const muted = () => !!(YLT.music && YLT.music.isMuted && YLT.music.isMuted());
    // Festive music-box scale (G major / Lydian sparkle notes)
    const NOTES = [587.33, 659.25, 739.99, 783.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98, 1567.98];
    let noteIdx = 0;

    function ensure() {
      if (muted()) return null;
      try {
        if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC(); }
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
      } catch (e) { return null; }
    }
    function celesta(freq, delay, dur, vol) {
      const c = ensure(); if (!c) return;
      const t = c.currentTime + (delay || 0);
      // Fundamental + bright bell overtone (2.76x harmonic, quiet) for authentic music-box shimmer
      [[1, vol], [2.0, vol * 0.28], [3.0, vol * 0.1]].forEach(([mul, v]) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.value = freq * mul;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(v, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 1.1) / (mul > 1 ? 1.8 : 1));
        o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + (dur || 1.1) + 0.05);
      });
    }
    function swirlChime() {
      const f = NOTES[noteIdx % NOTES.length];
      noteIdx = (noteIdx + 1 + ((Math.random() * 2) | 0)) % NOTES.length;
      celesta(f, 0, 0.85, 0.024);
    }
    function snowWhoosh() {
      const c = ensure(); if (!c) return;
      try {
        if (!windBuf) {
          windBuf = c.createBuffer(1, Math.floor(c.sampleRate * 1.1), c.sampleRate);
          const d = windBuf.getChannelData(0);
          let b0 = 0;
          for (let i = 0; i < d.length; i++) {
            b0 = 0.90 * b0 + (Math.random() * 2 - 1) * 0.2;
            d[i] = b0 * Math.sin((i / d.length) * Math.PI);
          }
        }
        const t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = windBuf; f.type = 'bandpass';
        f.frequency.setValueAtTime(750, t);
        f.frequency.exponentialRampToValueAtTime(1900, t + 0.45);
        f.frequency.exponentialRampToValueAtTime(600, t + 1.05);
        f.Q.value = 0.9;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.18, t + 0.28);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
        s.connect(f); f.connect(g); g.connect(c.destination); s.start(t);
      } catch (e) { /* ignore */ }
    }
    function bloomChord() {
      [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51].forEach((f, i) => celesta(f, i * 0.085, 1.9, 0.028));
    }
    function formed() {
      [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, i) => celesta(f, i * 0.1, 1.8, 0.025));
    }
    return { ensure, swirlChime, snowWhoosh, bloomChord, formed };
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

  /* Ice-silver & warm Christmas gold glow sprites */
  const COLS = [[255, 224, 132], [255, 250, 232], [198, 232, 255], [255, 206, 108], [232, 244, 255]];
  const sprites = COLS.map(([r, gg, b]) => {
    const c = document.createElement('canvas'); c.width = 48; c.height = 48;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.20, `rgba(${r},${gg},${b},.95)`);
    gr.addColorStop(0.55, `rgba(${r},${gg},${b},.26)`);
    gr.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
    return c;
  });

  function assetUrl(metaName, fallback) {
    try { const m = document.querySelector('meta[name="' + metaName + '"]'); return (m && m.content) || fallback; } catch (e) { return fallback; }
  }
  const shared = { globe: { img: null, ready: false }, world: { img: null, ready: false } };
  function loadShared(key, meta, fb) {
    if (shared[key].img) return;
    const im = new Image(); im.decoding = 'async';
    im.onload = () => { shared[key].ready = true; };
    im.onerror = () => { shared[key].ready = false; };
    im.src = assetUrl(meta, fb);
    shared[key].img = im;
  }

  function create(host, initCfg, initOpts) {
    loadShared('globe', 'ylt-sg-globe', '/static/img/sg-globe.jpg');
    loadShared('world', 'ylt-sg-world', '/static/img/sg-wonderland.jpg');

    const cfg = Object.assign({ template: 'snow-globe', headline: 'Merry Christmas!', to: '', from: '', signoff: 'With love from', message: '', emoji: [], photos: [] }, initCfg || {});
    const opts = Object.assign({ preview: false, reduce: false, onOpen: null }, initOpts || {});

    const root = document.createElement('div');
    root.className = 'ylt-sg-root';
    const cv = document.createElement('canvas');
    cv.className = 'ylt-sg-canvas';
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', 'Christmas snow globe with a miniature winter cottage inside. Swirl across the glass or tap to shake the snow and open the card.');
    root.append(cv);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ylt-cr-btn';
    btn.textContent = '🔮 Swirl the snow globe';
    if (!opts.preview) root.append(btn);
    host.append(root);

    const ctx = cv.getContext('2d');
    let W = 400, H = 560, DPR = 1, raf = 0, alive = true, lastT = performance.now(), autoTimer = 0;

    function globeGeom() {
      const k = Math.max(W / PH.w, H / PH.h);
      const dw = PH.w * k, dh = PH.h * k;
      const ox = (W - dw) / 2, oy = (H - dh) / 2;
      return {
        k, ox, oy, dw, dh, s: W / 400,
        cx: ox + DOME.cx * dw,
        cy: oy + DOME.cy * dh,
        r: DOME.r * dw,
        baseY: oy + DOME.baseY * dh,
      };
    }

    function size() {
      const r = root.getBoundingClientRect();
      W = Math.max(180, r.width || 400);
      H = Math.max(240, r.height || 560);
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      if (st.opened) layoutHeadline();
    }

    const photoImgs = [];
    function loadPhotos(urls) {
      photoImgs.length = 0;
      (urls || []).slice(0, 3).forEach((u) => {
        const rec = { url: u, img: new Image(), ready: false };
        rec.img.onload = () => { rec.ready = true; };
        rec.img.src = u;
        photoImgs.push(rec);
      });
    }
    loadPhotos(cfg.photos);

    /* 260 snowflakes & gold stardust living in normalized dome space (-1..1 around dome center) */
    const domeFlakes = [];
    function seedDomeFlakes() {
      domeFlakes.length = 0;
      const count = opts.preview ? 150 : 260;
      for (let i = 0; i < count; i++) {
        // 80% resting near the snowy cottage floor, 20% gently floating
        const floating = i < count * 0.22;
        let nx, ny;
        if (floating) {
          const ang = Math.random() * TAU, rad = Math.sqrt(Math.random()) * 0.88;
          nx = Math.cos(ang) * rad;
          ny = clamp(Math.sin(ang) * rad, -0.9, 0.52);
        } else {
          nx = (Math.random() * 2 - 1) * 0.72;
          ny = 0.44 + Math.random() * 0.14;
        }
        domeFlakes.push({
          nx, ny,
          vx: (Math.random() - 0.5) * 0.05,
          vy: floating ? (0.04 + Math.random() * 0.08) : 0,
          r: 0.9 + Math.random() * 2.1,
          gold: Math.random() < 0.24,
          ph: Math.random() * TAU,
          depth: 0.5 + Math.random() * 0.7,
        });
      }
    }

    /* Ambient full-screen snowfall inside the revealed winter wonderland */
    const worldFlakes = Array.from({ length: 85 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.9 + Math.random() * 2.5,
      vy: 0.035 + Math.random() * 0.075,
      vx: (Math.random() - 0.5) * 0.018,
      ph: Math.random() * TAU,
      gold: Math.random() < 0.18,
    }));

    const parts = []; // headline sparkle particles
    const bits = [];  // tap sparkle bursts

    const st = {
      opened: false,
      autoSwirl: false,
      openStart: 0,
      worldStart: 0,
      formed: false,
      shimmer: 0,
      reveal: 0,
      energy: 0,       // 0..1 swirl energy accumulated
      spinVel: 0,      // current vortex angular speed
      shakeX: 0,
      shakeY: 0,
      drag: false,
      dragId: null,
      dragX0: 0,
      dragY0: 0,
      prevX: 0,
      prevY: 0,
      lastChime: 0,
      hintAlpha: 1,
      photoRects: [],
      zoomPhoto: -1,
      openedCb: false,
    };

    const rnd = (a, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
    function burstBits(x, y, count, speed, lifeScale) {
      for (let i = 0; i < count; i++) {
        if (bits.length > 220) break;
        const a = rnd(TAU), v = speed * (0.22 + Math.random() * 0.95);
        const life = rnd(0.55, 1.35) * (lifeScale || 1);
        bits.push({
          x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14,
          r: rnd(0.8, 1.9), life, max: life,
          c: (Math.random() * sprites.length) | 0,
        });
      }
    }

    function sampleText(text, maxW, maxH) {
      const oc = document.createElement('canvas'); oc.width = 960; oc.height = 360;
      const og = oc.getContext('2d');
      let fs = 128, lines = [];
      for (; fs >= 38; fs -= 4) {
        og.font = `italic 700 ${fs}px ${DISPLAY_FONT}`;
        const raw = (text || 'Merry Christmas!').trim() || 'Merry Christmas!';
        const words = raw.split(/\s+/);
        lines = []; let cur = '';
        words.forEach((w) => {
          const t = cur ? cur + ' ' + w : w;
          if (og.measureText(t).width > 820 && cur) { lines.push(cur); cur = w; } else cur = t;
        });
        if (cur) lines.push(cur);
        if (lines.length <= 2 && lines.every((l) => og.measureText(l).width <= 840)) break;
      }
      const lh = fs * 1.18, totalH = lines.length * lh;
      og.clearRect(0, 0, oc.width, oc.height);
      og.fillStyle = '#fff'; og.textAlign = 'center'; og.textBaseline = 'middle';
      og.font = `italic 700 ${fs}px ${DISPLAY_FONT}`;
      lines.forEach((l, i) => og.fillText(l, oc.width / 2, oc.height / 2 - totalH / 2 + lh * (i + 0.5)));

      const d = og.getImageData(0, 0, oc.width, oc.height).data;
      let minX = oc.width, maxX = 0, minY = oc.height, maxY = 0;
      for (let y = 0; y < oc.height; y += 2) for (let x = 0; x < oc.width; x += 2) {
        if (d[(y * oc.width + x) * 4 + 3] > 110) {
          if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
      if (maxX <= minX) return [];
      const bw = maxX - minX, bh = maxY - minY;
      const sc = Math.min(maxW / bw, maxH / bh);
      const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
      const step = Math.max(4, Math.round(Math.sqrt((bw * bh) / 1500)));
      const pts = [];
      for (let y = minY; y <= maxY; y += step) for (let x = minX; x <= maxX; x += step) {
        if (d[(y * oc.width + x) * 4 + 3] > 125) {
          pts.push({ tx: (x - cx) * sc, ty: (y - cy) * sc });
        }
      }
      return pts;
    }

    function layoutHeadline() {
      const hasPhotos = photoImgs.length > 0;
      const topY = hasPhotos ? H * 0.165 : H * 0.155;
      const pts = sampleText(cfg.headline || 'Merry Christmas!', W * 0.84, H * 0.165);
      if (parts.length && st.formed) {
        parts.length = 0;
        pts.forEach((pt) => {
          parts.push({
            x: W / 2 + pt.tx, y: topY + pt.ty, tx: W / 2 + pt.tx, ty: topY + pt.ty,
            sx: W / 2, sy: topY, t: 1, dur: 1, delay: 0, state: 'set',
            c: (Math.random() * sprites.length) | 0,
            r: rnd(0.85, 1.5), ph: rnd(TAU), f: rnd(1.5, 3.2),
          });
        });
      }
      return { pts, topY };
    }

    function kickVortex(strength, dir) {
      const sgn = dir || 1;
      st.spinVel = clamp(st.spinVel + sgn * strength * 4.5, -11, 11);
      domeFlakes.forEach((f) => {
        const dist = Math.hypot(f.nx, f.ny) || 0.05;
        const tx = -f.ny / dist, ty = f.nx / dist;
        const lift = f.ny > 0.3 ? (0.85 + Math.random() * 1.1) : (0.35 + Math.random() * 0.6);
        f.vx += (tx * sgn * 1.35 + (Math.random() - 0.5) * 0.9) * strength;
        f.vy += (ty * sgn * 1.15 - lift * 1.25) * strength;
      });
    }

    function triggerBloom(silent, instant) {
      if (st.opened) return;
      st.opened = true;
      st.autoSwirl = false;
      st.drag = false;
      st.energy = 1;
      st.openStart = performance.now();
      st.worldStart = st.openStart + 520;
      btn.hidden = true;

      if (!silent && !instant) {
        SFX.ensure();
        SFX.snowWhoosh();
        setTimeout(() => SFX.bloomChord(), 360);
      }

      if (opts.reduce || instant) {
        st.worldStart = performance.now() - 2500;
        st.formed = true; st.reveal = 1;
        layoutHeadline();
        if (!st.openedCb && opts.onOpen) { st.openedCb = true; opts.onOpen(); }
        return;
      }

      kickVortex(1.4, 1);
      const gg = globeGeom();
      setTimeout(() => {
        if (!alive || !st.opened) return;
        burstBits(W * 0.5, H * 0.36, 40, 145 * gg.s, 1.25);
      }, 480);

      const { pts, topY } = layoutHeadline();
      parts.length = 0;
      pts.forEach((pt, idx) => {
        const ox = lerp(gg.cx, W * (0.20 + 0.60 * ((idx * 17) % 29) / 29), 0.4);
        const oy = lerp(gg.cy, H * 0.36, (idx % 11) / 11);
        parts.push({
          x: ox, y: oy, sx: ox, sy: oy,
          tx: W / 2 + pt.tx, ty: topY + pt.ty,
          t: 0, dur: rnd(0.95, 1.55),
          delay: 0.80 + rnd(0, 0.45),
          state: 'wait',
          c: (Math.random() * sprites.length) | 0,
          r: rnd(0.85, 1.5), ph: rnd(TAU), f: rnd(1.5, 3.2),
        });
      });

      setTimeout(() => {
        if (!alive || !st.opened) return;
        st.formed = true; st.shimmer = 1;
        if (!silent) SFX.formed();
        if (!st.openedCb && opts.onOpen) { st.openedCb = true; opts.onOpen(); }
      }, 2150);
    }

    function startAutoSwirl(silent) {
      if (st.opened || st.autoSwirl) return;
      if (opts.reduce) { triggerBloom(silent, true); return; }
      st.autoSwirl = true;
      btn.hidden = true;
      if (!silent) SFX.ensure();
      kickVortex(1.1, 1);
      if (!silent) SFX.swirlChime();
    }

    function resetState(skipAuto) {
      clearTimeout(autoTimer);
      st.opened = false; st.autoSwirl = false; st.formed = false;
      st.openStart = 0; st.worldStart = 0; st.shimmer = 0; st.reveal = 0;
      st.energy = 0; st.spinVel = 0; st.shakeX = 0; st.shakeY = 0;
      st.drag = false; st.dragId = null; st.hintAlpha = 1;
      st.zoomPhoto = -1; st.photoRects = []; st.openedCb = false;
      parts.length = 0; bits.length = 0;
      seedDomeFlakes();
      btn.hidden = false;
      if (opts.preview && !skipAuto) autoTimer = setTimeout(() => { if (alive && !st.opened) startAutoSwirl(true); }, 1100);
    }

    /* ---- Pointer & optional phone-shake interaction ---- */
    function ptFrom(e) {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    function onDeviceMotion(e) {
      if (!alive || opts.preview || st.opened) return;
      const a = e.accelerationIncludingGravity || e.acceleration;
      if (!a) return;
      const mag = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
      if (mag > 19) {
        const power = clamp((mag - 16) / 18, 0.25, 1.0);
        st.energy = clamp(st.energy + power * 0.22, 0, 1);
        kickVortex(power * 0.9, (a.x || 1) >= 0 ? 1 : -1);
        const now = performance.now();
        if (now - st.lastChime > 180) { st.lastChime = now; SFX.swirlChime(); }
        if (st.energy >= 0.98) triggerBloom(false, false);
      }
    }
    if (!opts.preview && typeof window !== 'undefined' && 'DeviceMotionEvent' in window) {
      window.addEventListener('devicemotion', onDeviceMotion, { passive: true });
    }

    cv.addEventListener('pointerdown', (e) => {
      if (opts.preview) return;
      SFX.ensure();
      const p = ptFrom(e);
      if (st.opened) {
        if (st.formed && st.photoRects.length) {
          for (let i = st.photoRects.length - 1; i >= 0; i--) {
            const rc = st.photoRects[i];
            if (p.x >= rc.x && p.x <= rc.x + rc.w && p.y >= rc.y && p.y <= rc.y + rc.h) {
              st.zoomPhoto = st.zoomPhoto === rc.idx ? -1 : rc.idx;
              return;
            }
          }
          if (st.zoomPhoto !== -1) { st.zoomPhoto = -1; return; }
        }
        burstBits(p.x, p.y, 20, 95 * (W / 400), 1.05);
        SFX.swirlChime();
        return;
      }
      st.drag = true; st.dragId = e.pointerId;
      st.dragX0 = p.x; st.dragY0 = p.y; st.prevX = p.x; st.prevY = p.y;
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    });

    cv.addEventListener('pointermove', (e) => {
      if (!st.drag || e.pointerId !== st.dragId || st.opened) return;
      const p = ptFrom(e);
      const dx = p.x - st.prevX, dy = p.y - st.prevY;
      const step = Math.hypot(dx, dy);
      st.prevX = p.x; st.prevY = p.y;
      if (step < 1.5) return;

      const gg = globeGeom();
      // Tangential swirl direction around globe center
      const rx = p.x - gg.cx, ry = p.y - gg.cy;
      const cross = rx * dy - ry * dx;
      const dir = cross >= 0 ? 1 : -1;
      const gain = clamp(step / (W * 0.72), 0.01, 0.14);
      st.energy = clamp(st.energy + gain, 0, 1);
      st.shakeX = clamp(dx * 0.16, -6, 6);
      st.shakeY = clamp(dy * 0.12, -5, 5);
      kickVortex(clamp(step / 24, 0.15, 0.85), dir);

      const now = performance.now();
      if (now - st.lastChime > 155) {
        st.lastChime = now;
        SFX.swirlChime();
      }
      if (st.energy >= 0.98) {
        st.drag = false;
        triggerBloom(false, false);
      }
    });

    function endDrag(e) {
      if (!st.drag || (e && e.pointerId !== st.dragId)) return;
      const p = e ? ptFrom(e) : { x: st.dragX0, y: st.dragY0 };
      const dist = Math.hypot(p.x - st.dragX0, p.y - st.dragY0);
      st.drag = false; st.dragId = null;
      if (st.opened) return;
      if (dist < 16 || st.energy >= 0.72) {
        startAutoSwirl(false);
      }
    }
    cv.addEventListener('pointerup', endDrag);
    cv.addEventListener('pointercancel', () => { st.drag = false; st.dragId = null; });
    btn.addEventListener('click', () => startAutoSwirl(false));

    /* ---- Update & draw loop ---- */
    function update(now, dt) {
      st.shakeX *= Math.pow(0.01, dt);
      st.shakeY *= Math.pow(0.01, dt);

      if (st.autoSwirl && !st.opened) {
        st.energy = clamp(st.energy + dt * 1.15, 0, 1);
        kickVortex(dt * 4.2, 1);
        if (!opts.preview && now - st.lastChime > 165) {
          st.lastChime = now;
          SFX.swirlChime();
        }
        if (st.energy >= 0.99) triggerBloom(opts.preview, false);
      } else if (!st.drag && !st.opened && st.energy > 0) {
        st.energy = Math.max(0, st.energy - dt * 0.12);
      }

      // Physics for the 260 snow particles inside the spherical glass dome
      st.spinVel *= Math.pow(0.32, dt);
      const swirl = st.spinVel;
      domeFlakes.forEach((f) => {
        // Gentle swirling liquid drag + vortex torque
        const dist = Math.hypot(f.nx, f.ny) || 0.001;
        if (Math.abs(swirl) > 0.05) {
          const tx = -f.ny / dist, ty = f.nx / dist;
          f.vx += tx * swirl * 0.28 * dt;
          f.vy += ty * swirl * 0.24 * dt;
        }
        // Soft buoyant gravity inside snow-globe water
        f.vy += 0.24 * f.depth * dt;
        f.vx += Math.sin(now * 0.0018 + f.ph) * 0.06 * dt;
        f.vx *= Math.pow(0.24, dt);
        f.vy *= Math.pow(0.32, dt);

        f.nx += f.vx * dt;
        f.ny += f.vy * dt;

        // Keep strictly inside spherical glass wall
        const rNow = Math.hypot(f.nx, f.ny);
        if (rNow > 0.95) {
          const k = 0.95 / rNow;
          f.nx *= k; f.ny *= k;
          f.vx *= -0.35; f.vy *= -0.35;
        }
        // Snow floor boundary at bottom of globe
        if (f.ny > 0.56) {
          f.ny = 0.56;
          f.vy = 0;
          f.vx *= 0.6;
        }
      });

      if (st.opened) {
        st.hintAlpha = Math.max(0, st.hintAlpha - dt * 2.8);
        parts.forEach((p) => {
          if (p.state === 'wait') {
            p.delay -= dt;
            if (p.delay <= 0) p.state = 'fly';
          } else if (p.state === 'fly') {
            p.t = Math.min(1, p.t + dt / p.dur);
            const e = easeInOut(p.t);
            const arc = Math.sin(p.t * Math.PI) * 24 * (W / 400);
            p.x = lerp(p.sx, p.tx, e);
            p.y = lerp(p.sy, p.ty, e) - arc;
            if (p.t >= 1) { p.x = p.tx; p.y = p.ty; p.state = 'set'; }
          }
        });
        if (st.formed) {
          st.shimmer = Math.max(0, st.shimmer - dt * 0.9);
          st.reveal = Math.min(1, st.reveal + dt * 0.88);
        }
        if (!opts.reduce) {
          worldFlakes.forEach((wf) => {
            wf.y += wf.vy * dt;
            wf.x += (wf.vx + Math.sin(now * 0.0014 + wf.ph) * 0.012) * dt;
            if (wf.y > 1.03) { wf.y = -0.03; wf.x = Math.random(); }
            if (wf.x < -0.04) wf.x = 1.04;
            if (wf.x > 1.04) wf.x = -0.04;
          });
        }
      }

      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.life -= dt;
        if (b.life <= 0) { bits.splice(i, 1); continue; }
        b.vx *= Math.pow(0.32, dt);
        b.vy += 18 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
    }

    function draw(now) {
      const g = ctx, gg = globeGeom(), s = gg.s;
      const toName = (cfg.to || '').trim(), fromName = (cfg.from || '').trim(), message = (cfg.message || '').trim();
      g.save(); g.scale(DPR, DPR); g.clearRect(0, 0, W, H);

      const zoomProg = !st.opened ? 0 : easeInOut((now - st.openStart) / 1350);
      const worldMix = !st.opened ? 0 : easeInOut((now - st.worldStart) / 1150);

      // 1. BEFORE / ZOOMING SCENE: Heirloom snow globe + live interior swirling snow vortex
      if (worldMix < 1) {
        g.save();
        g.globalAlpha = 1 - worldMix * worldMix;
        const sc = 1 + zoomProg * 1.45;
        g.translate(gg.cx + st.shakeX, gg.cy + st.shakeY);
        g.scale(sc, sc);
        g.translate(-gg.cx, -gg.cy);

        if (shared.globe.ready) {
          g.drawImage(shared.globe.img, gg.ox, gg.oy, gg.dw, gg.dh);
        } else {
          g.fillStyle = '#070f1d'; g.fillRect(0, 0, W, H);
        }

        // Clipped spherical snow dome interior
        g.save();
        g.beginPath();
        g.arc(gg.cx, gg.cy, gg.r, 0, TAU);
        g.clip();
        g.beginPath();
        g.rect(gg.cx - gg.r, gg.cy - gg.r, gg.r * 2, (gg.baseY - (gg.cy - gg.r)) + 4 * s);
        g.clip();

        // Subtle icy-gold magic glow inside the dome as swirl energy builds
        if (st.energy > 0.02) {
          g.save();
          g.globalCompositeOperation = 'screen';
          const ig = g.createRadialGradient(gg.cx, gg.cy, gg.r * 0.1, gg.cx, gg.cy, gg.r);
          ig.addColorStop(0, `rgba(210, 236, 255, ${0.14 * st.energy})`);
          ig.addColorStop(0.7, `rgba(255, 224, 148, ${0.22 * st.energy})`);
          ig.addColorStop(1, 'rgba(255, 224, 148, 0)');
          g.fillStyle = ig;
          g.fillRect(gg.cx - gg.r, gg.cy - gg.r, gg.r * 2, gg.r * 2);
          g.restore();
        }

        // Render all 260 swirling snowflakes & gold glints inside the sphere
        domeFlakes.forEach((f) => {
          const fx = gg.cx + f.nx * gg.r;
          const fy = gg.cy + f.ny * gg.r;
          const glint = 0.65 + 0.35 * Math.sin(now * 0.009 + f.ph);
          const sz = f.r * s * (0.82 + 0.32 * f.depth);
          if (f.gold) {
            g.fillStyle = `rgba(255, 228, 140, ${0.85 * glint})`;
          } else {
            g.fillStyle = `rgba(242, 248, 255, ${0.90 * glint})`;
          }
          g.beginPath();
          g.arc(fx, fy, sz, 0, TAU);
          g.fill();
        });

        // Curved spherical glass reflection sheen over the snow so flakes feel truly INSIDE the glass
        const sheen = g.createRadialGradient(gg.cx - gg.r * 0.35, gg.cy - gg.r * 0.35, gg.r * 0.08, gg.cx, gg.cy, gg.r);
        sheen.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
        sheen.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
        sheen.addColorStop(0.90, 'rgba(180, 220, 255, 0.08)');
        sheen.addColorStop(1, 'rgba(255, 245, 220, 0.24)');
        g.fillStyle = sheen;
        g.beginPath(); g.arc(gg.cx, gg.cy, gg.r, 0, TAU); g.fill();
        g.restore();

        // Subtle glowing gold progress arc hugging the glass rim as user swirls
        if (!st.opened && st.energy > 0.03) {
          g.save();
          g.strokeStyle = `rgba(255, 222, 138, ${0.45 + 0.45 * st.energy})`;
          g.lineWidth = 2.6 * s;
          g.lineCap = 'round';
          g.shadowColor = 'rgba(255, 214, 118, 0.85)'; g.shadowBlur = 12;
          g.beginPath();
          g.arc(gg.cx, gg.cy, gg.r + 3 * s, -Math.PI / 2, -Math.PI / 2 + TAU * st.energy);
          g.stroke();
          g.restore();
        }
        g.restore();

        // Gentle snowlight flash at the exact moment of stepping inside the globe
        if (st.opened && zoomProg > 0.22 && worldMix < 0.85) {
          const flash = Math.sin(clamp((zoomProg - 0.22) / 0.72, 0, 1) * Math.PI);
          g.save();
          g.fillStyle = `rgba(235, 246, 255, ${flash * 0.58})`;
          g.fillRect(0, 0, W, H);
          g.restore();
        }

        // Subtle top prompt before swirling
        if (!st.opened && !opts.preview && st.hintAlpha > 0.02) {
          const pulse = opts.reduce ? 0.85 : (0.58 + 0.34 * Math.sin(now * 0.0038));
          g.save();
          g.globalAlpha = st.hintAlpha * pulse;
          g.textAlign = 'center';
          g.fillStyle = '#e8f3ff';
          g.font = `italic 600 ${Math.max(11, Math.round(14 * s))}px ${DISPLAY_FONT}`;
          g.shadowColor = 'rgba(0,0,0,0.85)'; g.shadowBlur = 10;
          g.fillText('Swirl the glass to shake the snow', W / 2, H * 0.13);
          g.restore();
        }
      }

      // 2. AFTER SCENE: Full-size midnight winter wonderland inside the globe
      if (worldMix > 0) {
        g.save();
        g.globalAlpha = worldMix;
        if (shared.world.ready) {
          const kb = opts.reduce ? 1 : clamp((now - st.worldStart) / 13000, 0, 1);
          const im = shared.world.img, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
          const k = Math.max(W / iw, H / ih) * (1 + 0.045 * kb);
          const dw = iw * k, dh = ih * k;
          g.drawImage(im, (W - dw) / 2, (H - dh) * (0.5 - 0.05 * kb), dw, dh);
        } else {
          const bg = g.createLinearGradient(0, 0, 0, H);
          bg.addColorStop(0, '#070e22'); bg.addColorStop(0.6, '#142648'); bg.addColorStop(1, '#283a58');
          g.fillStyle = bg; g.fillRect(0, 0, W, H);
        }

        // Ambient falling snow across the midnight wonderland
        worldFlakes.forEach((wf) => {
          const a = (0.35 + wf.r * 0.2) * worldMix;
          g.fillStyle = wf.gold ? `rgba(255, 228, 148, ${a})` : `rgba(242, 249, 255, ${a})`;
          g.beginPath();
          g.arc(wf.x * W, wf.y * H, wf.r * s, 0, TAU);
          g.fill();
        });
        g.restore();
      }

      // 3. Ice-gold sparkles & particle-formed headline
      g.save();
      g.globalCompositeOperation = 'lighter';
      bits.forEach((b) => {
        const a = clamp(b.life / b.max, 0, 1); g.globalAlpha = a;
        const z = (5 + b.r * 3.1) * s;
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

      // 4. Frosted winter-midnight message card & optional tap-to-zoom Polaroids (0-3)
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
        g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 24; g.shadowOffsetY = 8;
        const cgr = g.createLinearGradient(0, -cardH / 2, 0, cardH / 2);
        cgr.addColorStop(0, 'rgba(9, 18, 36, 0.80)');
        cgr.addColorStop(1, 'rgba(7, 13, 28, 0.87)');
        g.fillStyle = cgr; g.beginPath(); g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16 * s); g.fill();
        g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(204, 232, 255, 0.52)'; g.lineWidth = 1.4;
        g.beginPath(); g.roundRect(-cardW / 2 + 6 * s, -cardH / 2 + 6 * s, cardW - 12 * s, cardH - 12 * s, 11 * s); g.stroke();
        g.textAlign = 'center';
        let ty = -cardH / 2 + 30 * s;
        if (toName) { g.fillStyle = '#ffe9a8'; g.font = `italic 700 ${fsT}px ${DISPLAY_FONT}`; g.fillText('Dear ' + toName + ',', 0, ty); ty += fsT * 1.55; }
        g.fillStyle = '#f2f7ff'; g.font = `500 ${msgFs}px ${BODY_FONT}`;
        lines.forEach((l) => { g.fillText(l, 0, ty); ty += lineH; });
        if (fromName) {
          const frFs = Math.max(10, Math.round(13.8 * s)); g.fillStyle = '#ffd76b';
          const signTxt = (YLT.signOff ? YLT.signOff(cfg.signoff, fromName) : 'With love from ' + fromName) + ' ❄️';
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
            const n = photoImgs.length, pyBot = H * 0.835, bw = (n === 1 ? 100 : n === 2 ? 92 : 80) * s;
            const lay = {
              1: [{ x: W * 0.5, y: pyBot, rot: -0.04 }],
              2: [{ x: W * 0.30, y: pyBot, rot: -0.06 }, { x: W * 0.70, y: pyBot + 2, rot: 0.05 }],
              3: [{ x: W * 0.20, y: pyBot + 4, rot: -0.08 }, { x: W * 0.50, y: pyBot - 4, rot: 0.01 }, { x: W * 0.80, y: pyBot + 4, rot: 0.08 }],
            }[n];
            lay.map((_, i) => i).sort((a, b) => (a === st.zoomPhoto ? 1 : b === st.zoomPhoto ? -1 : 0)).forEach((i) => {
              const sp = lay[i], zoom = st.zoomPhoto === i, rec = photoImgs[i];
              g.save(); g.globalAlpha = pEase;
              const pw = zoom ? Math.min(W * 0.74, 290 * s) : bw;
              const ph = pw * 1.14;
              const px = zoom ? W / 2 : sp.x, py = zoom ? H * 0.54 : sp.y + (1 - pEase) * 18 * s;
              if (zoom) {
                g.fillStyle = 'rgba(4, 10, 22, 0.74)'; g.fillRect(0, 0, W, H);
              }
              g.translate(px, py); g.rotate(zoom ? 0 : sp.rot);
              g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = zoom ? 28 : 14; g.shadowOffsetY = zoom ? 10 : 5;
              g.fillStyle = '#faf8f4'; g.beginPath(); g.roundRect(-pw / 2, -ph / 2, pw, ph, 5 * s); g.fill();
              g.shadowColor = 'transparent';
              const pad = pw * 0.06, iw = pw - pad * 2, ih = ph - pad * 3.1;
              g.save(); g.beginPath(); g.rect(-iw / 2, -ph / 2 + pad, iw, ih); g.clip();
              if (rec.ready) drawCover(g, rec.img, -iw / 2, -ph / 2 + pad, iw, ih);
              else { g.fillStyle = '#142644'; g.fillRect(-iw / 2, -ph / 2 + pad, iw, ih); }
              g.restore();
              g.restore();
              st.photoRects.push({ idx: i, x: px - pw / 2, y: py - ph / 2, w: pw, h: ph });
            });
          }
        }
      }

      g.restore();
    }

    function tick(now) {
      if (!alive) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
      lastT = now;
      update(now, dt);
      draw(now);
      raf = requestAnimationFrame(tick);
    }

    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : null;
    if (ro) ro.observe(root);
    size();
    resetState(false);
    raf = requestAnimationFrame(tick);

    return {
      open(instant) {
        if (instant) triggerBloom(true, true);
        else startAutoSwirl(false);
      },
      previewReveal(delay) {
        resetState(true);
        autoTimer = setTimeout(() => { if (alive && !st.opened) startAutoSwirl(true); }, delay == null ? 950 : delay);
      },
      reset() { resetState(true); },
      update(nextCfg) {
        const prevH = cfg.headline;
        const prevP = JSON.stringify(cfg.photos || []);
        Object.assign(cfg, nextCfg || {});
        if (JSON.stringify(cfg.photos || []) !== prevP) loadPhotos(cfg.photos);
        if (st.opened && cfg.headline !== prevH) layoutHeadline();
      },
      dispose() {
        alive = false; clearTimeout(autoTimer); cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        if (typeof window !== 'undefined') window.removeEventListener('devicemotion', onDeviceMotion);
        host.textContent = '';
      },
    };
  }

  YLT.snowGlobe = { create };
})();
