/* Yule Love This: interactive "Party Invite" card (pop the champagne cork).
 *
 * A chilled emerald champagne bottle with gold foil stands ready for the party. Push or drag the cork
 * upward (or tap / press the button) — the cork eases out with rising creaks until it POPS spinning
 * off-screen, bursting into warm golden party lights, Edison string bokeh, floating confetti, and
 * sparkles spelling the host's headline above the invitation card (with event date, time, venue,
 * message, and optional tap-to-zoom Polaroids).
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

  /* ---- Web Audio: cork creaks, hollow POP + fizz, party chimes ---- */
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
      } catch (e) { /* ignore */ }
    }
    function sparklePop(vol) { tone(1080 + Math.random() * 680, 0, 0.22, vol || 0.024, 'sine'); }
    function formed() {
      [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51].forEach((f, i) => tone(f, i * 0.09, 1.6, 0.030, 'sine'));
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

  function formatEventDate(iso, time) {
    const parts = [];
    if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      const [y, m, d] = iso.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      if (!isNaN(dt.getTime())) {
        const wk = dt.toLocaleDateString('en-IE', { weekday: 'short' });
        const mo = dt.toLocaleDateString('en-IE', { month: 'short' });
        parts.push(`${wk} ${d} ${mo} ${y}`);
      }
    }
    if (time) parts.push(time);
    return parts.join(' · ');
  }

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
  const shared = { bottle: { img: null, ready: false }, cork: { img: null, ready: false }, party: { img: null, ready: false } };
  function loadShared(key, meta, fb) {
    if (shared[key].img) return;
    const im = new Image(); im.decoding = 'async';
    im.onload = () => { shared[key].ready = true; };
    im.onerror = () => { shared[key].ready = false; };
    im.src = assetUrl(meta, fb);
    shared[key].img = im;
  }

  /* Calibrated pixel geometry for cg-bottle.jpg (864x1152) and cg-cork.png (180x210) */
  const PH = { w: 864, h: 1152, mouthX: 431.5, mouthY: 392, corkX: 342, corkY: 288, corkW: 180, corkH: 210 };

  function create(host, initialCfg, opts) {
    loadShared('bottle', 'ylt-cg-bottle', '/static/img/cg-bottle.jpg');
    loadShared('cork', 'ylt-cg-cork', '/static/img/cg-cork.png');
    loadShared('party', 'ylt-pi-party', '/static/img/pi-party.jpg');

    opts = Object.assign({ preview: false, reduce: false, onOpen: null }, opts || {});
    let cfg = Object.assign({ headline: "You're Invited!", to: '', from: '', signoff: 'Hosted by', message: '', photos: [], emoji: [], eventDate: '', eventTime: '', eventLocation: '', eventLabel: '' }, initialCfg || {});

    host.textContent = '';
    const root = document.createElement('div');
    root.className = 'ylt-pi-root';
    const cv = document.createElement('canvas');
    cv.className = 'ylt-pi-canvas';
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', 'Party invitation champagne bottle. Push the cork up or tap to pop it open and view the invite details.');
    root.append(cv);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ylt-cr-btn';
    btn.textContent = '🍾 Pop to open invite';
    if (!opts.preview) root.append(btn);
    host.append(root);

    const ctx = cv.getContext('2d');
    let W = 400, H = 560, DPR = 1, raf = 0, alive = true, lastT = performance.now(), autoTimer = 0;

    function bottleGeom() {
      const k = Math.max(W / PH.w, H / PH.h);
      const dw = PH.w * k, dh = PH.h * k;
      const x = (W - dw) / 2, y = (H - dh) * 0.56;
      return {
        k, x, y, s: W / 400,
        mouthX: x + PH.mouthX * k,
        mouthY: y + PH.mouthY * k,
        corkX: x + PH.corkX * k,
        corkY: y + PH.corkY * k,
        corkW: PH.corkW * k,
        corkH: PH.corkH * k,
      };
    }

    function size() {
      const r = root.getBoundingClientRect();
      W = Math.max(180, r.width || 400);
      H = Math.max(240, r.height || 560);
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      if (st.popped) layoutHeadline();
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

    const foam = [], confetti = [], parts = [], bits = [];
    const CONF_COLS = ['#ffd873', '#fff4cc', '#f5c25b', '#ffffff', '#e8a87c'];
    const rnd = (a, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

    const st = {
      popped: false,
      autoPop: false,
      popStart: 0,
      partyStart: 0,
      formed: false,
      shimmer: 0,
      reveal: 0,
      u: 0,
      shake: 0,
      corkFly: null,
      drag: false,
      dragId: null,
      dragY0: 0,
      lastCreak: 0,
      hintAlpha: 1,
      photoRects: [],
      zoomPhoto: -1,
      openedCb: false,
    };

    function spawnFoam(x, y, count, speed) {
      for (let i = 0; i < count; i++) {
        if (foam.length > 90) break;
        const a = -Math.PI / 2 + rnd(-0.65, 0.65);
        const v = speed * (0.3 + Math.random() * 0.9);
        const life = rnd(0.45, 1.15);
        foam.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rnd(6, 16) * (W / 400), life, max: life, warm: Math.random() < 0.45 });
      }
    }
    function spawnConfetti(x, y, count, speed) {
      for (let i = 0; i < count; i++) {
        if (confetti.length > 160) break;
        const a = -Math.PI / 2 + rnd(-1.1, 1.1);
        const v = speed * (0.28 + Math.random() * 0.9);
        confetti.push({
          x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 35,
          w: rnd(5, 10), h: rnd(3, 5.5), rot: rnd(TAU), vr: rnd(-7, 7),
          flutPh: rnd(TAU), col: CONF_COLS[(Math.random() * CONF_COLS.length) | 0],
          life: rnd(2.4, 4.4), max: 4.0,
        });
      }
    }
    function burstBits(x, y, count, speed) {
      for (let i = 0; i < count; i++) {
        if (bits.length > 220) break;
        const a = rnd(TAU), v = speed * (0.25 + Math.random() * 0.9);
        const life = rnd(0.6, 1.4);
        bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14, r: rnd(0.8, 1.9), life, max: life, c: (Math.random() * sprites.length) | 0 });
      }
    }

    function sampleText(text, maxW, maxH) {
      const oc = document.createElement('canvas'); oc.width = 960; oc.height = 360;
      const og = oc.getContext('2d');
      let fs = 128, lines = [];
      for (; fs >= 38; fs -= 4) {
        og.font = `italic 700 ${fs}px ${DISPLAY_FONT}`;
        const raw = (text || "You're Invited!").trim() || "You're Invited!";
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
        if (d[(y * oc.width + x) * 4 + 3] > 125) pts.push({ tx: (x - cx) * sc, ty: (y - cy) * sc });
      }
      return pts;
    }

    function layoutHeadline() {
      const hasPhotos = photoImgs.length > 0;
      const topY = hasPhotos ? H * 0.145 : H * 0.15;
      const pts = sampleText(cfg.headline || "You're Invited!", W * 0.84, H * 0.15);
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

    function triggerPop(silent, instant) {
      if (st.popped) return;
      st.popped = true; st.autoPop = false; st.drag = false; st.u = 1; st.shake = 1;
      st.popStart = performance.now();
      st.partyStart = st.popStart + 220;
      btn.hidden = true;

      const B = bottleGeom(), s = B.s;
      if (!silent && !instant) { SFX.ensure(); SFX.corkPop(); }

      if (opts.reduce || instant) {
        st.partyStart = performance.now() - 2500;
        st.formed = true; st.reveal = 1; st.corkFly = null;
        layoutHeadline();
        if (!st.openedCb && opts.onOpen) { st.openedCb = true; opts.onOpen(); }
        return;
      }

      st.corkFly = {
        x: B.corkX + B.corkW * 0.5,
        y: B.corkY + B.corkH * 0.5 - 64 * B.k,
        vx: rnd(-65, 65) * s, vy: -520 * s, rot: 0, vr: rnd(9, 14) * (Math.random() < 0.5 ? 1 : -1), alpha: 1,
      };
      spawnFoam(B.mouthX, B.mouthY, 44, 240 * s);
      spawnConfetti(B.mouthX, B.mouthY, 56, 220 * s);
      burstBits(B.mouthX, B.mouthY - 24 * s, 32, 160 * s);

      const { pts, topY } = layoutHeadline();
      parts.length = 0;
      pts.forEach((pt, idx) => {
        const ox = lerp(B.mouthX, W * (0.22 + 0.56 * ((idx * 17) % 29) / 29), 0.35);
        const oy = lerp(B.mouthY, H * 0.28, (idx % 9) / 9);
        parts.push({
          x: ox, y: oy, sx: ox, sy: oy, tx: W / 2 + pt.tx, ty: topY + pt.ty,
          t: 0, dur: rnd(0.95, 1.5), delay: 0.48 + rnd(0, 0.42), state: 'wait',
          c: (Math.random() * sprites.length) | 0,
          r: rnd(0.85, 1.5), ph: rnd(TAU), f: rnd(1.5, 3.2),
        });
      });

      setTimeout(() => {
        if (!alive || !st.popped) return;
        st.formed = true; st.shimmer = 1;
        if (!silent) SFX.formed();
        if (!st.openedCb && opts.onOpen) { st.openedCb = true; opts.onOpen(); }
      }, 1780);
    }

    function startAutoPop(silent) {
      if (st.popped || st.autoPop) return;
      if (opts.reduce) { triggerPop(silent, true); return; }
      st.autoPop = true; btn.hidden = true;
      if (!silent) SFX.ensure();
    }

    function resetState(skipAuto) {
      clearTimeout(autoTimer);
      st.popped = false; st.autoPop = false; st.formed = false;
      st.popStart = 0; st.partyStart = 0; st.shimmer = 0; st.reveal = 0;
      st.u = 0; st.shake = 0; st.corkFly = null;
      st.drag = false; st.dragId = null; st.hintAlpha = 1;
      st.zoomPhoto = -1; st.photoRects = []; st.openedCb = false;
      foam.length = 0; confetti.length = 0; parts.length = 0; bits.length = 0;
      btn.hidden = false;
      if (opts.preview && !skipAuto) autoTimer = setTimeout(() => { if (alive && !st.popped) startAutoPop(true); }, 1100);
    }

    /* ---- Pointer interaction: push cork up or tap ---- */
    function ptFrom(e) {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    cv.addEventListener('pointerdown', (e) => {
      if (opts.preview) return;
      SFX.ensure();
      const p = ptFrom(e);
      if (st.popped) {
        if (st.formed && st.photoRects.length) {
          for (let i = st.photoRects.length - 1; i >= 0; i--) {
            const rc = st.photoRects[i];
            if (p.x >= rc.x && p.x <= rc.x + rc.w && p.y >= rc.y && p.y <= rc.y + rc.h) {
              st.zoomPhoto = st.zoomPhoto === rc.idx ? -1 : rc.idx; return;
            }
          }
          if (st.zoomPhoto !== -1) { st.zoomPhoto = -1; return; }
        }
        burstBits(p.x, p.y, 18, 95 * (W / 400));
        spawnConfetti(p.x, p.y, 10, 120 * (W / 400));
        SFX.sparklePop(0.025);
        return;
      }
      st.drag = true; st.dragId = e.pointerId; st.dragY0 = p.y;
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    });
    cv.addEventListener('pointermove', (e) => {
      if (!st.drag || e.pointerId !== st.dragId || st.popped) return;
      const p = ptFrom(e);
      const lift = clamp((st.dragY0 - p.y) / (H * 0.22), 0, 1);
      st.u = Math.max(st.u, lift);
      const now = performance.now();
      if (st.u > 0.2 && now - st.lastCreak > 160) { st.lastCreak = now; SFX.creak(st.u); }
      if (st.u >= 0.92) { st.drag = false; triggerPop(false, false); }
    });
    function endDrag(e) {
      if (!st.drag || (e && e.pointerId !== st.dragId)) return;
      const p = e ? ptFrom(e) : { y: st.dragY0 };
      const dist = Math.abs(st.dragY0 - p.y);
      st.drag = false; st.dragId = null;
      if (st.popped) return;
      if (dist < 16 || st.u >= 0.45) startAutoPop(false);
    }
    cv.addEventListener('pointerup', endDrag);
    cv.addEventListener('pointercancel', () => { st.drag = false; st.dragId = null; });
    btn.addEventListener('click', () => startAutoPop(false));

    function update(now, dt) {
      if (!st.popped) {
        if (st.autoPop) {
          st.u = clamp(st.u + dt * 1.45, 0, 1);
          if (!opts.preview && now - st.lastCreak > 150) { st.lastCreak = now; SFX.creak(st.u); }
          if (st.u >= 0.98) triggerPop(opts.preview, false);
        } else if (!st.drag && st.u > 0) {
          st.u = Math.max(0, st.u - dt * 0.8);
        }
      } else {
        st.shake *= Math.pow(0.01, dt);
        st.hintAlpha = Math.max(0, st.hintAlpha - dt * 2.8);
        if (st.corkFly) {
          st.corkFly.x += st.corkFly.vx * dt;
          st.corkFly.y += st.corkFly.vy * dt;
          st.corkFly.vy += 680 * dt;
          st.corkFly.rot += st.corkFly.vr * dt;
          if (st.corkFly.y < -180 || st.corkFly.y > H + 180) st.corkFly.alpha = 0;
        }
        parts.forEach((p) => {
          if (p.state === 'wait') { p.delay -= dt; if (p.delay <= 0) p.state = 'fly'; }
          else if (p.state === 'fly') {
            p.t = Math.min(1, p.t + dt / p.dur);
            const e = easeInOut(p.t);
            p.x = lerp(p.sx, p.tx, e);
            p.y = lerp(p.sy, p.ty, e) - Math.sin(p.t * Math.PI) * 22 * (W / 400);
            if (p.t >= 1) { p.x = p.tx; p.y = p.ty; p.state = 'set'; }
          }
        });
        if (st.formed) {
          st.shimmer = Math.max(0, st.shimmer - dt * 0.9);
          st.reveal = Math.min(1, st.reveal + dt * 0.88);
          if (!opts.reduce && Math.random() < 0.04) spawnConfetti(rnd(W * 0.08, W * 0.92), -10, 1, 24 * (W / 400));
        }
      }

      for (let i = foam.length - 1; i >= 0; i--) {
        const f = foam[i]; f.life -= dt; if (f.life <= 0) { foam.splice(i, 1); continue; }
        f.vx *= Math.pow(0.28, dt); f.vy += 120 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.r += 16 * dt;
      }
      for (let i = confetti.length - 1; i >= 0; i--) {
        const cf = confetti[i]; cf.life -= dt; if (cf.life <= 0 || cf.y > H + 30) { confetti.splice(i, 1); continue; }
        cf.vy += 130 * dt; cf.vx *= Math.pow(0.45, dt);
        cf.x += (cf.vx + Math.sin(now * 0.004 + cf.flutPh) * 26) * dt;
        cf.y += cf.vy * dt; cf.rot += cf.vr * dt;
      }
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]; b.life -= dt; if (b.life <= 0) { bits.splice(i, 1); continue; }
        b.vx *= Math.pow(0.32, dt); b.vy += 18 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      }
    }

    function draw(now) {
      const g = ctx, B = bottleGeom(), s = B.s;
      const toName = (cfg.to || '').trim(), fromName = (cfg.from || '').trim(), message = (cfg.message || '').trim();
      const evWhen = cfg.eventLabel || formatEventDate(cfg.eventDate, cfg.eventTime);
      const evWhere = (cfg.eventLocation || '').trim();
      g.save(); g.scale(DPR, DPR); g.clearRect(0, 0, W, H);

      const partyMix = !st.popped ? 0 : easeInOut((now - st.partyStart) / 1150);

      // 1. BEFORE SCENE: Chilled champagne bottle + rising cork
      if (partyMix < 1) {
        g.save();
        g.globalAlpha = 1 - partyMix * partyMix;
        const shakeX = st.shake > 0 && !opts.reduce ? Math.sin(now * 0.065) * 3.5 * s * st.shake : 0;
        const tremble = (!st.popped && st.u > 0.58 && !opts.reduce) ? Math.sin(now * 0.085) * 1.4 * s * ((st.u - 0.58) / 0.42) : 0;
        g.translate(shakeX + tremble, 0);
        if (shared.bottle.ready) g.drawImage(shared.bottle.img, B.x, B.y, PH.w * B.k, PH.h * B.k);
        else { g.fillStyle = '#070b14'; g.fillRect(0, 0, W, H); }

        if (!st.popped && shared.cork.ready) {
          g.save();
          g.beginPath(); g.rect(0, 0, W, B.mouthY + 1); g.clip();
          const liftPx = st.u * 64 * B.k;
          const twist = opts.reduce ? 0 : Math.sin(st.u * 13) * 0.045 * st.u;
          g.translate(B.corkX + B.corkW * 0.5, B.corkY + B.corkH * 0.5 - liftPx); g.rotate(twist);
          g.drawImage(shared.cork.img, -B.corkW * 0.5, -B.corkH * 0.5, B.corkW, B.corkH);
          g.restore();
        }
        foam.forEach((f) => {
          const a = clamp(f.life / f.max, 0, 1);
          const gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
          gr.addColorStop(0, f.warm ? `rgba(255,240,195,${0.72 * a})` : `rgba(255,252,244,${0.65 * a})`);
          gr.addColorStop(1, 'rgba(255,232,165,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(f.x, f.y, f.r, 0, TAU); g.fill();
        });
        if (!st.popped && !opts.preview && st.hintAlpha > 0.02) {
          const pulse = opts.reduce ? 0.85 : (0.58 + 0.34 * Math.sin(now * 0.0038));
          g.save(); g.globalAlpha = st.hintAlpha * pulse; g.textAlign = 'center';
          g.fillStyle = '#ffe9b8'; g.font = `italic 600 ${Math.max(11, Math.round(14 * s))}px ${DISPLAY_FONT}`;
          g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 10;
          g.fillText('Push cork up to open invite', W / 2, H * 0.12);
          g.restore();
        }
        g.restore();
      }

      // 2. AFTER SCENE: Golden Edison-light cocktail party backdrop
      if (partyMix > 0) {
        g.save(); g.globalAlpha = partyMix;
        if (shared.party.ready) {
          const kb = opts.reduce ? 1 : clamp((now - st.partyStart) / 11000, 0, 1);
          const im = shared.party.img, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
          const k = Math.max(W / iw, H / ih) * (1 + 0.04 * kb);
          const dw = iw * k, dh = ih * k;
          g.drawImage(im, (W - dw) / 2, (H - dh) * 0.56, dw, dh);
        } else {
          const bg = g.createLinearGradient(0, 0, 0, H);
          bg.addColorStop(0, '#090914'); bg.addColorStop(1, '#322014');
          g.fillStyle = bg; g.fillRect(0, 0, W, H);
        }
        g.restore();
      }

      if (st.corkFly && st.corkFly.alpha > 0 && shared.cork.ready) {
        g.save(); g.translate(st.corkFly.x, st.corkFly.y); g.rotate(st.corkFly.rot);
        g.drawImage(shared.cork.img, -B.corkW * 0.5, -B.corkH * 0.5, B.corkW, B.corkH);
        g.restore();
      }

      confetti.forEach((cf) => {
        const a = clamp(cf.life / Math.min(0.8, cf.max), 0, 1);
        g.save(); g.globalAlpha = a * 0.92; g.translate(cf.x, cf.y); g.rotate(cf.rot);
        const tilt = Math.cos(now * 0.008 + cf.flutPh);
        g.fillStyle = cf.col;
        g.fillRect(-cf.w / 2, (-cf.h * tilt) / 2, cf.w, Math.max(1.2, Math.abs(cf.h * tilt)));
        g.restore();
      });

      g.save(); g.globalCompositeOperation = 'lighter';
      bits.forEach((b) => {
        const a = clamp(b.life / b.max, 0, 1); g.globalAlpha = a;
        const z = (5 + b.r * 3.1) * s; g.drawImage(sprites[b.c], b.x - z / 2, b.y - z / 2, z, z);
      });
      const boost = 1 + 0.45 * st.shimmer;
      parts.forEach((p) => {
        if (p.state === 'wait') return;
        const bright = p.state === 'set' ? 0.80 + 0.20 * Math.sin(p.ph + now * 0.0018 * p.f) + 0.25 * st.shimmer : 0.72 + 0.28 * Math.sin(p.ph + now * 0.01);
        g.globalAlpha = clamp(bright, 0.25, 1);
        const z = (p.state === 'set' ? 4.8 + p.r * 3.5 : 7 + p.r * 4) * Math.max(s, 0.95) * boost;
        g.drawImage(sprites[p.c], p.x - z / 2, p.y - z / 2, z, z);
      });
      g.restore();

      // 3. Invitation card with event date, time, venue, message & optional Polaroids
      st.photoRects = [];
      if (st.formed && st.reveal > 0.01) {
        const ease = easeOut(clamp((st.reveal - 0.05) / 0.75, 0, 1));
        const hasPhotos = photoImgs.length > 0;
        const padX = Math.max(12, W * 0.055), cardW = W - padX * 2;
        const innerW = cardW - 30 * s;
        const evLines = (evWhen ? 1 : 0) + (evWhere ? 1 : 0);
        const maxH = hasPhotos ? Math.min(H * 0.39, 198 * s) : Math.min(H * 0.48, 240 * s);
        const cardY = hasPhotos ? H * 0.275 : H * 0.28;
        const fsT = Math.max(11, Math.round(14.5 * s));
        const evFs = Math.max(9.5, Math.round(11.6 * s));
        const msgFs = Math.max(9, Math.round((message.length > 260 ? 9.8 : message.length > 160 ? 11 : 12.2) * s));
        const lineH = msgFs * 1.36;
        const evBlockH = evLines ? (evLines * (evFs * 1.55) + 16 * s) : 0;
        const topPad = 24 * s + (toName ? fsT * 1.45 : 0) + evBlockH;
        const botPad = (fromName ? 32 : 16) * s;
        g.font = `500 ${msgFs}px ${BODY_FONT}`;
        const maxL = Math.max(2, Math.floor((maxH - topPad - botPad) / lineH));
        const lines = wrapLines(g, message, innerW, maxL);
        const cardH = clamp(topPad + lines.length * lineH + botPad - 4 * s, 104 * s, maxH);

        g.save(); g.globalAlpha = ease; g.translate(W / 2, cardY + cardH / 2 + (1 - ease) * 14 * s);
        g.shadowColor = 'rgba(0,0,0,.58)'; g.shadowBlur = 24; g.shadowOffsetY = 8;
        const cgr = g.createLinearGradient(0, -cardH / 2, 0, cardH / 2);
        cgr.addColorStop(0, 'rgba(18, 13, 24, 0.84)');
        cgr.addColorStop(1, 'rgba(12, 9, 18, 0.90)');
        g.fillStyle = cgr; g.beginPath(); g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 16 * s); g.fill();
        g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(255, 214, 118, 0.65)'; g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(-cardW / 2 + 6 * s, -cardH / 2 + 6 * s, cardW - 12 * s, cardH - 12 * s, 11 * s); g.stroke();
        g.textAlign = 'center';
        let ty = -cardH / 2 + 26 * s;

        if (toName) {
          g.fillStyle = '#ffe9a8'; g.font = `italic 700 ${fsT}px ${DISPLAY_FONT}`;
          g.fillText('Dear ' + toName + ',', 0, ty); ty += fsT * 1.45;
        }
        if (evLines) {
          const pillW = innerW - 4 * s, pillH = evLines * (evFs * 1.52) + 10 * s;
          const pillTop = ty - evFs * 0.95;
          g.fillStyle = 'rgba(255, 214, 118, 0.12)';
          g.strokeStyle = 'rgba(255, 214, 118, 0.42)'; g.lineWidth = 1;
          g.beginPath(); g.roundRect(-pillW / 2, pillTop, pillW, pillH, 9 * s); g.fill(); g.stroke();
          let ey = pillTop + evFs * 1.25;
          g.font = `700 ${evFs}px ${BODY_FONT}`;
          if (evWhen) { g.fillStyle = '#ffe59c'; g.fillText('📅 ' + evWhen, 0, ey, pillW - 14 * s); ey += evFs * 1.52; }
          if (evWhere) { g.fillStyle = '#f8f2fa'; g.fillText('📍 ' + evWhere, 0, ey, pillW - 14 * s); }
          ty = pillTop + pillH + 16 * s;
        }
        g.fillStyle = '#f8f4ee'; g.font = `500 ${msgFs}px ${BODY_FONT}`;
        lines.forEach((l) => { g.fillText(l, 0, ty); ty += lineH; });
        if (fromName) {
          const frFs = Math.max(10, Math.round(13.2 * s)); g.fillStyle = '#ffd76b';
          const signTxt = (YLT.signOff ? YLT.signOff(cfg.signoff, fromName) : 'Hosted by ' + fromName) + ' 🥂';
          if (YLT.fillSignOff) YLT.fillSignOff(g, signTxt, 0, cardH / 2 - 13 * s, innerW, frFs, (px) => `italic 700 ${px}px ${DISPLAY_FONT}`);
          else { g.font = `italic 700 ${frFs}px ${DISPLAY_FONT}`; g.fillText(signTxt, 0, cardH / 2 - 13 * s); }
        }
        g.restore();

        if (hasPhotos) {
          const pEase = easeOut((st.reveal - 0.3) / 0.6);
          if (pEase > 0.01) {
            const n = photoImgs.length, pyBot = H * 0.84, bw = (n === 1 ? 94 : n === 2 ? 86 : 76) * s;
            const lay = {
              1: [{ x: W * 0.5, y: pyBot, rot: -0.04 }],
              2: [{ x: W * 0.30, y: pyBot, rot: -0.06 }, { x: W * 0.70, y: pyBot + 2, rot: 0.05 }],
              3: [{ x: W * 0.20, y: pyBot + 4, rot: -0.08 }, { x: W * 0.50, y: pyBot - 4, rot: 0.01 }, { x: W * 0.80, y: pyBot + 4, rot: 0.08 }],
            }[n];
            lay.map((_, i) => i).sort((a, b) => (a === st.zoomPhoto ? 1 : b === st.zoomPhoto ? -1 : 0)).forEach((i) => {
              const sp = lay[i], zoom = st.zoomPhoto === i, rec = photoImgs[i];
              g.save(); g.globalAlpha = pEase;
              const pw = zoom ? Math.min(W * 0.74, 290 * s) : bw, ph = pw * 1.14;
              const px = zoom ? W / 2 : sp.x, py = zoom ? H * 0.54 : sp.y + (1 - pEase) * 18 * s;
              if (zoom) { g.fillStyle = 'rgba(10, 6, 16, 0.74)'; g.fillRect(0, 0, W, H); }
              g.translate(px, py); g.rotate(zoom ? 0 : sp.rot);
              g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = zoom ? 28 : 14; g.shadowOffsetY = zoom ? 10 : 5;
              g.fillStyle = '#faf6ee'; g.beginPath(); g.roundRect(-pw / 2, -ph / 2, pw, ph, 5 * s); g.fill();
              g.shadowColor = 'transparent';
              const pad = pw * 0.06, iw = pw - pad * 2, ih = ph - pad * 3.1;
              g.save(); g.beginPath(); g.rect(-iw / 2, -ph / 2 + pad, iw, ih); g.clip();
              if (rec.ready) drawCover(g, rec.img, -iw / 2, -ph / 2 + pad, iw, ih);
              else { g.fillStyle = '#24182e'; g.fillRect(-iw / 2, -ph / 2 + pad, iw, ih); }
              g.restore(); g.restore();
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
      lastT = now; update(now, dt); draw(now);
      raf = requestAnimationFrame(tick);
    }

    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(size) : null;
    if (ro) ro.observe(root);
    size(); resetState(false);
    raf = requestAnimationFrame(tick);

    return {
      open(instant) { if (instant) triggerPop(true, true); else startAutoPop(false); },
      previewReveal(delay) { resetState(true); autoTimer = setTimeout(() => { if (alive && !st.popped) startAutoPop(true); }, delay == null ? 950 : delay); },
      reset() { resetState(true); },
      update(nextCfg) {
        const prevH = cfg.headline, prevP = JSON.stringify(cfg.photos || []);
        cfg = Object.assign({}, cfg, nextCfg || {});
        if (JSON.stringify(cfg.photos || []) !== prevP) loadPhotos(cfg.photos);
        if (st.popped && cfg.headline !== prevH) layoutHeadline();
      },
      dispose() { alive = false; clearTimeout(autoTimer); cancelAnimationFrame(raf); if (ro) ro.disconnect(); host.textContent = ''; },
    };
  }

  YLT.partyInvite = { create };
})();
