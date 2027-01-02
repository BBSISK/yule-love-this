/* Yule Love This: bespoke interactive reveals for our invitation variants.
 *   - balloonPop:    Kids Birthday Invite (tap balloons to pop into rainbow confetti!)
 *   - curtainReveal: Milestone Birthday   (pull the gold cord to part velvet curtains!)
 *   - cloudPart:     Baby Shower          (tap the gold star to part fluffy clouds!)
 *   - ringBox:       Engagement Party     (open the velvet ring box for a diamond flash!)
 *
 * Self-hosted, strict-CSP safe (zero innerHTML, zero external dependencies).
 */
(function () {
  const YLT = (window.YLT = window.YLT || {});

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  }

  /* ---- Gentle Web Audio SFX (respects global mute toggle) ---- */
  const SFX = (function () {
    let ctx = null;
    const muted = () => !!(YLT.music && YLT.music.isMuted && YLT.music.isMuted());
    function ensure() {
      if (muted()) return null;
      try {
        if (!ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          ctx = new AC();
        }
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
      } catch (e) {
        return null;
      }
    }
    function tone(freq, delay, dur, vol, type) {
      const c = ensure();
      if (!c) return;
      const t = c.currentTime + (delay || 0);
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.04, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.4));
      o.connect(g);
      g.connect(c.destination);
      o.start(t);
      o.stop(t + (dur || 0.4) + 0.04);
    }
    function pop() {
      const c = ensure();
      if (!c) return;
      const t = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(220, t);
      o.frequency.exponentialRampToValueAtTime(680, t + 0.03);
      o.frequency.exponentialRampToValueAtTime(110, t + 0.09);
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.22, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      o.connect(g);
      g.connect(c.destination);
      o.start(t);
      o.stop(t + 0.13);
    }
    function chime(notes) {
      notes.forEach((f, i) => tone(f, i * 0.085, 1.35, 0.032, 'sine'));
    }
    return { pop, chime };
  })();

  /* ---- Shared lightweight confetti/stardust burst ---- */
  function burst(host, colors, count, originY) {
    const canvas = el('canvas', 'ir-burst');
    canvas.setAttribute('aria-hidden', 'true');
    host.append(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) { canvas.remove(); return; }
    const rect = host.getBoundingClientRect();
    const w = Math.max(280, rect.width || 360);
    const h = Math.max(240, rect.height || 340);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.scale(dpr, dpr);

    const parts = [];
    for (let i = 0; i < (count || 64); i++) {
      parts.push({
        x: w * 0.5 + (Math.random() - 0.5) * w * 0.35,
        y: h * (originY != null ? originY : 0.45),
        vx: (Math.random() - 0.5) * 9,
        vy: -4 - Math.random() * 7,
        sz: 4 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.25,
        c: colors[i % colors.length],
        round: i % 3 === 0,
      });
    }
    const start = performance.now();
    const dur = 1900;
    (function frame(now) {
      const dt = now - start;
      if (dt >= dur || !canvas.isConnected) { canvas.remove(); return; }
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = dt > 1200 ? Math.max(0, 1 - (dt - 1200) / 700) : 1;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.vy += 0.2;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.c;
        if (p.round) {
          ctx.beginPath();
          ctx.arc(0, 0, p.sz * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.sz * 0.5, -p.sz * 0.3, p.sz, p.sz * 0.6);
        }
        ctx.restore();
      }
      requestAnimationFrame(frame);
    })(start);
  }

  function create(host, cfg, opts) {
    const kind = (opts && opts.kind) || 'curtainReveal';
    const reduce = !!(opts && opts.reduce);
    const onOpen = (opts && opts.onOpen) || function () {};
    let opened = false;
    let disposed = false;

    host.textContent = '';
    const overlay = el('div', 'ir-overlay ir-' + kind);
    overlay.setAttribute('role', 'region');
    overlay.setAttribute('aria-label', 'Open invitation');
    const bgMap = {
      balloonPop: '/static/img/kids-birthday-bg.jpg',
      curtainReveal: '/static/img/milestone-birthday-bg.jpg',
      cloudPart: '/static/img/baby-shower-bg.jpg',
      ringBox: '/static/img/engagement-party-bg.jpg',
      hearthGlow: cfg && cfg.template === 'anniversary' ? '/static/img/anniversary-bg.jpg' : '/static/img/christmas-drinks-bg.jpg',
      guiltyPeek: '/static/img/sorry-bg.jpg',
      treeShake: '/static/img/cat-tree-xmas-bg.jpg',
      festiveGlint: '/static/img/reindeer-dog-xmas-bg.jpg',
      pawsReveal: '/static/img/our-pups-xmas-bg.jpg',
      champagneShake: '/static/img/nye-champagne-bg.jpg',
      stampReveal: '/static/img/nye-survival-bg.jpg',
      confettiDog: cfg && cfg.template === 'bday-dog' ? '/static/img/bday-dog-bg.jpg' : '/static/img/nye-dog-bg.jpg',
      bdayBlow: '/static/img/bday-candles-bg.jpg',
      bdayRocket: '/static/img/bday-space-bg.jpg',
      bdayUnicorn: '/static/img/bday-unicorn-bg.jpg',
      bdayDino: '/static/img/bday-dino-bg.jpg',
      bdayGoal: '/static/img/bday-football-bg.jpg',
      bdayFairy: '/static/img/bday-fairy-bg.jpg',
      bdayFizz: '/static/img/bday-fizz-bg.jpg',
      fortuneMist: '/static/img/nye-fortune-bg.jpg',
      midnightTick: '/static/img/nye-countdown-bg.jpg',
      discoLamp: '/static/img/nye-bed-by-10-bg.jpg',
    };
    if (bgMap[kind]) {
      overlay.style.backgroundImage = 'linear-gradient(rgba(10,10,18,.42), rgba(10,10,18,.52)), url("' + bgMap[kind] + '")';
      overlay.style.backgroundSize = 'cover';
      overlay.style.backgroundPosition = 'center';
    } else if (kind === 'champagneShake') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '🍾');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Shake or tap to pop the champagne');
      const cap = el('p', 'ir-prompt', 'Shake your phone to pop the cork!');
      const meter = el('div', 'ir-fizz-meter');
      meter.setAttribute('role', 'progressbar');
      meter.setAttribute('aria-valuemin', '0');
      meter.setAttribute('aria-valuemax', '100');
      meter.setAttribute('aria-valuenow', '0');
      const fill = el('div', 'ir-fizz-fill');
      meter.append(fill);
      const hint = el('p', 'ir-fizz-hint', 'Or tap the bottle 3 times ✨');
      const subBtn = el('button', 'btn ir-cta', 'Shake & Pop 🥂');
      subBtn.type = 'button';

      let fizz = 0;
      let lastShake = 0;
      let motionAttached = false;
      let motionRequested = false;

      const onMotion = (ev) => {
        if (opened || disposed) return;
        const a = ev.accelerationIncludingGravity || ev.acceleration;
        if (!a) return;
        const mag = Math.sqrt((a.x || 0) * (a.x || 0) + (a.y || 0) * (a.y || 0) + (a.z || 0) * (a.z || 0));
        const now = Date.now();
        // Gravity is ~9.8; strong shake pushes magnitude past ~17
        if (mag > 17 && now - lastShake > 240) {
          lastShake = now;
          addFizz(28);
        }
      };

      const detachMotion = () => {
        if (motionAttached) {
          window.removeEventListener('devicemotion', onMotion);
          motionAttached = false;
        }
      };

      const attachMotion = () => {
        if (motionAttached || !('DeviceMotionEvent' in window)) return;
        window.addEventListener('devicemotion', onMotion);
        motionAttached = true;
      };

      const popCork = () => {
        if (opened || disposed) return;
        detachMotion();
        fill.style.width = '100%';
        meter.setAttribute('aria-valuenow', '100');
        cap.textContent = 'POP! Cheers to 2027! 🥂';
        hint.textContent = '';
        if (!reduce) {
          const flash = el('div', 'ir-flash');
          flash.style.cssText = 'position:absolute;inset:0;background:radial-gradient(circle at 50% 60%, rgba(255,248,210,.95), rgba(255,216,107,.5) 45%, transparent 76%);pointer-events:none;z-index:8;';
          overlay.append(flash);
          try {
            flash.animate([{ opacity: 0 }, { opacity: 1, offset: 0.16 }, { opacity: 0 }], { duration: 720, easing: 'ease-out' });
          } catch (e) {}
          try {
            overlay.animate([
              { transform: 'translate3d(0,0,0)' },
              { transform: 'translate3d(0,-10px,0)' },
              { transform: 'translate3d(0,4px,0)' },
              { transform: 'translate3d(0,0,0)' }
            ], { duration: 360, easing: 'ease-out' });
          } catch (e) {}
          SFX.pop();
          setTimeout(() => SFX.pop(), 130);
          SFX.chime([523.25, 659.25, 783.99, 1046.5, 1318.5]);
          burst(overlay, ['#ffd86b', '#fff5cc', '#ffffff', '#f5b841'], 120, 0.48);
          setTimeout(() => burst(overlay, ['#ffd86b', '#ffffff', '#ffcf70'], 70, 0.34), 200);
        }
        finish(860);
      };

      const addFizz = (amt) => {
        if (opened || disposed) return;
        fizz = Math.min(100, fizz + amt);
        fill.style.width = fizz + '%';
        meter.setAttribute('aria-valuenow', String(Math.round(fizz)));
        if (navigator.vibrate) { try { navigator.vibrate(22); } catch (e) {} }
        if (!reduce) {
          try {
            btnIcon.animate([
              { transform: 'rotate(0deg) scale(1)' },
              { transform: 'rotate(-16deg) scale(1.12)' },
              { transform: 'rotate(16deg) scale(1.15)' },
              { transform: 'rotate(-8deg) scale(1.08)' },
              { transform: 'rotate(0deg) scale(1)' }
            ], { duration: 300, easing: 'ease-out' });
          } catch (e) {}
          burst(overlay, ['#fff5cc', '#ffd86b', '#ffffff'], 16, 0.16);
          SFX.chime([440 + fizz * 4]);
        }
        if (fizz >= 100) {
          popCork();
        } else if (fizz >= 65) {
          cap.textContent = 'Almost popping… keep going!';
          subBtn.textContent = 'POP IT! 🍾';
        } else {
          cap.textContent = 'Ooh, getting fizzy! Keep shaking!';
          subBtn.textContent = 'Shake again 🍾';
        }
      };

      const onUserTap = () => {
        if (opened || disposed) return;
        if (!motionRequested && typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
          motionRequested = true;
          DeviceMotionEvent.requestPermission()
            .then((res) => { if (res === 'granted') attachMotion(); })
            .catch(() => {});
        } else {
          attachMotion();
        }
        addFizz(34);
      };

      // Non-iOS browsers allow listening straight away without a prompt
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission !== 'function') {
        attachMotion();
      }

      btnIcon.addEventListener('click', onUserTap);
      subBtn.addEventListener('click', onUserTap);
      // Clean up motion listener when card finishes or gets disposed
      const origOnDone = onDone;
      onDone = function () {
        detachMotion();
        if (origOnDone) origOnDone();
      };
      center.append(btnIcon, cap, meter, hint, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'photoGlint') {
      overlay.style.backgroundImage = 'radial-gradient(circle at 50% 35%, rgba(92,58,148,.55), rgba(18,12,34,.96) 72%)';
    }

    function finish(delayMs) {
      if (opened || disposed) return;
      opened = true;
      overlay.classList.add('is-opening');
      const wait = reduce ? 120 : (delayMs || 900);
      setTimeout(() => {
        if (disposed) return;
        overlay.classList.add('is-done');
        onOpen();
        setTimeout(() => { if (!disposed) overlay.hidden = true; }, 450);
      }, wait);
    }

    if (kind === 'balloonPop') {
      const title = el('p', 'ir-prompt', '🎈 Pop a balloon to open!');
      const field = el('div', 'ir-balloons');
      const palette = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#ff8fab'];
      let popped = 0;
      const target = 3;

      const triggerAll = () => {
        if (!reduce) {
          SFX.pop();
          SFX.chime([523.25, 659.25, 783.99, 1046.5]);
          burst(overlay, palette, 85, 0.45);
        }
        field.querySelectorAll('.ir-balloon').forEach((b) => b.classList.add('is-popped'));
        finish(720);
      };

      palette.forEach((col, i) => {
        const btn = el('button', 'ir-balloon b' + i);
        btn.type = 'button';
        btn.style.setProperty('--bcol', col);
        btn.setAttribute('aria-label', 'Pop balloon');
        btn.addEventListener('click', () => {
          if (opened || btn.classList.contains('is-popped')) return;
          btn.classList.add('is-popped');
          popped++;
          if (!reduce) { SFX.pop(); burst(overlay, [col, '#fff6cc', '#ffd93d'], 24, 0.48); }
          if (popped >= target) triggerAll();
          else title.textContent = `🎈 Pop ${target - popped} more!`;
        });
        field.append(btn);
      });

      const skipBtn = el('button', 'btn ir-cta', 'Open invite 🎉');
      skipBtn.type = 'button';
      skipBtn.addEventListener('click', triggerAll);
      overlay.append(title, field, skipBtn);
    } else if (kind === 'curtainReveal') {
      const left = el('div', 'ir-curtain is-left');
      const right = el('div', 'ir-curtain is-right');
      const spotlight = el('div', 'ir-spotlight');
      const center = el('div', 'ir-center');
      const cord = el('button', 'ir-cord-btn', '✨ Pull to reveal');
      cord.type = 'button';
      cord.addEventListener('click', () => {
        if (opened) return;
        if (!reduce) {
          SFX.chime([392.0, 493.88, 587.33, 783.99, 987.77]);
          burst(overlay, ['#f0c869', '#ffe8a3', '#ffffff', '#c9963b'], 72, 0.42);
        }
        finish(950);
      });
      center.append(el('p', 'ir-kicker', 'YOU ARE INVITED'), cord);
      overlay.append(spotlight, left, right, center);
    } else if (kind === 'cloudPart') {
      const left = el('div', 'ir-cloud is-left');
      const right = el('div', 'ir-cloud is-right');
      const center = el('div', 'ir-center');
      const star = el('button', 'ir-star-btn', '⭐');
      star.type = 'button';
      star.setAttribute('aria-label', 'Tap the golden star to open');
      const cap = el('p', 'ir-prompt', 'Tap the golden star');
      const go = () => {
        if (opened) return;
        if (!reduce) {
          SFX.chime([523.25, 659.25, 783.99, 1046.5, 1318.5]);
          burst(overlay, ['#f9e29c', '#fff6d8', '#d9e4d7', '#ffffff'], 58, 0.48);
        }
        finish(950);
      };
      star.addEventListener('click', go);
      center.append(star, cap);
      overlay.append(left, right, center);
    } else if (kind === 'hearthGlow') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const flame = el('button', 'ir-flame-btn', '🕯️');
      flame.type = 'button';
      flame.setAttribute('aria-label', 'Light the candles to open');
      const cap = el('p', 'ir-prompt', 'Light the candles to open');
      flame.addEventListener('click', () => {
        if (opened) return;
        if (!reduce) {
          SFX.chime([392.0, 493.88, 659.25, 783.99, 987.77]);
          burst(overlay, ['#ffd86b', '#ffab4c', '#fff2c2', '#e86f38'], 68, 0.54);
        }
        finish(1050);
      });
      center.append(flame, cap);
      overlay.append(dim, center);
    } else if (kind === 'guiltyPeek') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const peek = el('button', 'ir-flame-btn', '🐾');
      peek.type = 'button';
      peek.setAttribute('aria-label', 'Tap to see who did it');
      const cap = el('p', 'ir-prompt', 'Uh oh… who did this?');
      const subBtn = el('button', 'btn ir-cta', 'Tap to see 👀');
      subBtn.type = 'button';
      const go = () => {
        if (opened) return;
        if (!reduce) {
          try {
            overlay.animate(
              [
                { transform: 'translate3d(0,0,0) rotate(0deg)' },
                { transform: 'translate3d(-10px,2px,0) rotate(-1.5deg)' },
                { transform: 'translate3d(10px,-3px,0) rotate(1.5deg)' },
                { transform: 'translate3d(-6px,1px,0) rotate(-0.8deg)' },
                { transform: 'translate3d(0,0,0) rotate(0deg)' },
              ],
              { duration: 420, easing: 'ease-out' }
            );
          } catch (e) {}
          SFX.pop();
          SFX.chime([329.63, 392.0, 523.25, 659.25]);
          burst(overlay, ['#fffdf7', '#f5e8cc', '#ffd86b', '#d9c5a0'], 96, 0.52);
        }
        finish(760);
      };
      peek.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(peek, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'treeShake') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '🎄');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Shake the tree');
      const cap = el('p', 'ir-prompt', 'Wait… who’s inside the tree?');
      const subBtn = el('button', 'btn ir-cta', 'Shake the tree 😼');
      subBtn.type = 'button';
      const go = () => {
        if (opened) return;
        if (!reduce) {
          try {
            overlay.animate(
              [
                { transform: 'translate3d(0,0,0) rotate(0deg)' },
                { transform: 'translate3d(-14px,0,0) rotate(-2.2deg)' },
                { transform: 'translate3d(14px,0,0) rotate(2.2deg)' },
                { transform: 'translate3d(-10px,0,0) rotate(-1.5deg)' },
                { transform: 'translate3d(8px,0,0) rotate(1deg)' },
                { transform: 'translate3d(0,0,0) rotate(0deg)' },
              ],
              { duration: 480, easing: 'ease-out' }
            );
          } catch (e) {}
          SFX.pop();
          SFX.chime([392.0, 523.25, 659.25, 783.99, 1046.5]);
          burst(overlay, ['#ff4d5a', '#ffd86b', '#42d48e', '#ffffff'], 110, 0.46);
          setTimeout(() => burst(overlay, ['#ffd86b', '#ff4d5a', '#ffffff'], 60, 0.30), 180);
        }
        finish(760);
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'champagneShake') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '🍾');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Shake or tap to pop the champagne');
      const cap = el('p', 'ir-prompt', 'Shake your phone to pop the cork!');
      const meter = el('div', 'ir-fizz-meter');
      meter.setAttribute('role', 'progressbar');
      meter.setAttribute('aria-valuemin', '0');
      meter.setAttribute('aria-valuemax', '100');
      meter.setAttribute('aria-valuenow', '0');
      const fill = el('div', 'ir-fizz-fill');
      meter.append(fill);
      const hint = el('p', 'ir-fizz-hint', 'Or tap the bottle 3 times ✨');
      const subBtn = el('button', 'btn ir-cta', 'Shake & Pop 🥂');
      subBtn.type = 'button';

      let fizz = 0;
      let lastShake = 0;
      let motionAttached = false;
      let motionRequested = false;

      const onMotion = (ev) => {
        if (opened || disposed) return;
        const a = ev.accelerationIncludingGravity || ev.acceleration;
        if (!a) return;
        const mag = Math.sqrt((a.x || 0) * (a.x || 0) + (a.y || 0) * (a.y || 0) + (a.z || 0) * (a.z || 0));
        const now = Date.now();
        // Gravity is ~9.8; strong shake pushes magnitude past ~17
        if (mag > 17 && now - lastShake > 240) {
          lastShake = now;
          addFizz(28);
        }
      };

      const detachMotion = () => {
        if (motionAttached) {
          window.removeEventListener('devicemotion', onMotion);
          motionAttached = false;
        }
      };

      const attachMotion = () => {
        if (motionAttached || !('DeviceMotionEvent' in window)) return;
        window.addEventListener('devicemotion', onMotion);
        motionAttached = true;
      };

      const popCork = () => {
        if (opened || disposed) return;
        detachMotion();
        fill.style.width = '100%';
        meter.setAttribute('aria-valuenow', '100');
        cap.textContent = 'POP! Cheers to 2027! 🥂';
        hint.textContent = '';
        if (!reduce) {
          const flash = el('div', 'ir-flash');
          flash.style.cssText = 'position:absolute;inset:0;background:radial-gradient(circle at 50% 60%, rgba(255,248,210,.95), rgba(255,216,107,.5) 45%, transparent 76%);pointer-events:none;z-index:8;';
          overlay.append(flash);
          try {
            flash.animate([{ opacity: 0 }, { opacity: 1, offset: 0.16 }, { opacity: 0 }], { duration: 720, easing: 'ease-out' });
          } catch (e) {}
          try {
            overlay.animate([
              { transform: 'translate3d(0,0,0)' },
              { transform: 'translate3d(0,-10px,0)' },
              { transform: 'translate3d(0,4px,0)' },
              { transform: 'translate3d(0,0,0)' }
            ], { duration: 360, easing: 'ease-out' });
          } catch (e) {}
          SFX.pop();
          setTimeout(() => SFX.pop(), 130);
          SFX.chime([523.25, 659.25, 783.99, 1046.5, 1318.5]);
          burst(overlay, ['#ffd86b', '#fff5cc', '#ffffff', '#f5b841'], 120, 0.48);
          setTimeout(() => burst(overlay, ['#ffd86b', '#ffffff', '#ffcf70'], 70, 0.34), 200);
        }
        finish(860);
      };

      const addFizz = (amt) => {
        if (opened || disposed) return;
        fizz = Math.min(100, fizz + amt);
        fill.style.width = fizz + '%';
        meter.setAttribute('aria-valuenow', String(Math.round(fizz)));
        if (navigator.vibrate) { try { navigator.vibrate(22); } catch (e) {} }
        if (!reduce) {
          try {
            btnIcon.animate([
              { transform: 'rotate(0deg) scale(1)' },
              { transform: 'rotate(-16deg) scale(1.12)' },
              { transform: 'rotate(16deg) scale(1.15)' },
              { transform: 'rotate(-8deg) scale(1.08)' },
              { transform: 'rotate(0deg) scale(1)' }
            ], { duration: 300, easing: 'ease-out' });
          } catch (e) {}
          burst(overlay, ['#fff5cc', '#ffd86b', '#ffffff'], 16, 0.16);
          SFX.chime([440 + fizz * 4]);
        }
        if (fizz >= 100) {
          popCork();
        } else if (fizz >= 65) {
          cap.textContent = 'Almost popping… keep going!';
          subBtn.textContent = 'POP IT! 🍾';
        } else {
          cap.textContent = 'Ooh, getting fizzy! Keep shaking!';
          subBtn.textContent = 'Shake again 🍾';
        }
      };

      const onUserTap = () => {
        if (opened || disposed) return;
        if (!motionRequested && typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
          motionRequested = true;
          DeviceMotionEvent.requestPermission()
            .then((res) => { if (res === 'granted') attachMotion(); })
            .catch(() => {});
        } else {
          attachMotion();
        }
        addFizz(34);
      };

      // Non-iOS browsers allow listening straight away without a prompt
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission !== 'function') {
        attachMotion();
      }

      btnIcon.addEventListener('click', onUserTap);
      subBtn.addEventListener('click', onUserTap);
      // Clean up motion listener on pop/finish (popCork calls detachMotion too)
      center.append(btnIcon, cap, meter, hint, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'champagneShake') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '🍾');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Shake or tap to pop the champagne');
      const cap = el('p', 'ir-prompt', 'Shake your phone to pop the cork!');
      const meter = el('div', 'ir-fizz-meter');
      meter.setAttribute('role', 'progressbar');
      meter.setAttribute('aria-valuemin', '0');
      meter.setAttribute('aria-valuemax', '100');
      meter.setAttribute('aria-valuenow', '0');
      const fill = el('div', 'ir-fizz-fill');
      meter.append(fill);
      const hint = el('p', 'ir-fizz-hint', 'Or tap the bottle 3 times ✨');
      const subBtn = el('button', 'btn ir-cta', 'Shake & Pop 🥂');
      subBtn.type = 'button';

      let fizz = 0;
      let lastShake = 0;
      let motionAttached = false;
      let motionRequested = false;

      const onMotion = (ev) => {
        if (opened || disposed) return;
        const a = ev.accelerationIncludingGravity || ev.acceleration;
        if (!a) return;
        const mag = Math.sqrt((a.x || 0) * (a.x || 0) + (a.y || 0) * (a.y || 0) + (a.z || 0) * (a.z || 0));
        const now = Date.now();
        // Gravity is ~9.8; strong shake pushes magnitude past ~17
        if (mag > 17 && now - lastShake > 240) {
          lastShake = now;
          addFizz(28);
        }
      };

      const detachMotion = () => {
        if (motionAttached) {
          window.removeEventListener('devicemotion', onMotion);
          motionAttached = false;
        }
      };

      const attachMotion = () => {
        if (motionAttached || !('DeviceMotionEvent' in window)) return;
        window.addEventListener('devicemotion', onMotion);
        motionAttached = true;
      };

      const popCork = () => {
        if (opened || disposed) return;
        detachMotion();
        fill.style.width = '100%';
        meter.setAttribute('aria-valuenow', '100');
        cap.textContent = 'POP! Cheers to 2027! 🥂';
        hint.textContent = '';
        if (!reduce) {
          const flash = el('div', 'ir-flash');
          flash.style.cssText = 'position:absolute;inset:0;background:radial-gradient(circle at 50% 60%, rgba(255,248,210,.95), rgba(255,216,107,.5) 45%, transparent 76%);pointer-events:none;z-index:8;';
          overlay.append(flash);
          try {
            flash.animate([{ opacity: 0 }, { opacity: 1, offset: 0.16 }, { opacity: 0 }], { duration: 720, easing: 'ease-out' });
          } catch (e) {}
          try {
            overlay.animate([
              { transform: 'translate3d(0,0,0)' },
              { transform: 'translate3d(0,-10px,0)' },
              { transform: 'translate3d(0,4px,0)' },
              { transform: 'translate3d(0,0,0)' }
            ], { duration: 360, easing: 'ease-out' });
          } catch (e) {}
          SFX.pop();
          setTimeout(() => SFX.pop(), 130);
          SFX.chime([523.25, 659.25, 783.99, 1046.5, 1318.5]);
          burst(overlay, ['#ffd86b', '#fff5cc', '#ffffff', '#f5b841'], 120, 0.48);
          setTimeout(() => burst(overlay, ['#ffd86b', '#ffffff', '#ffcf70'], 70, 0.34), 200);
        }
        finish(860);
      };

      const addFizz = (amt) => {
        if (opened || disposed) return;
        fizz = Math.min(100, fizz + amt);
        fill.style.width = fizz + '%';
        meter.setAttribute('aria-valuenow', String(Math.round(fizz)));
        if (navigator.vibrate) { try { navigator.vibrate(22); } catch (e) {} }
        if (!reduce) {
          try {
            btnIcon.animate([
              { transform: 'rotate(0deg) scale(1)' },
              { transform: 'rotate(-16deg) scale(1.12)' },
              { transform: 'rotate(16deg) scale(1.15)' },
              { transform: 'rotate(-8deg) scale(1.08)' },
              { transform: 'rotate(0deg) scale(1)' }
            ], { duration: 300, easing: 'ease-out' });
          } catch (e) {}
          burst(overlay, ['#fff5cc', '#ffd86b', '#ffffff'], 16, 0.16);
          SFX.chime([440 + fizz * 4]);
        }
        if (fizz >= 100) {
          popCork();
        } else if (fizz >= 65) {
          cap.textContent = 'Almost popping… keep going!';
          subBtn.textContent = 'POP IT! 🍾';
        } else {
          cap.textContent = 'Ooh, getting fizzy! Keep shaking!';
          subBtn.textContent = 'Shake again 🍾';
        }
      };

      const onUserTap = () => {
        if (opened || disposed) return;
        if (!motionRequested && typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
          motionRequested = true;
          DeviceMotionEvent.requestPermission()
            .then((res) => { if (res === 'granted') attachMotion(); })
            .catch(() => {});
        } else {
          attachMotion();
        }
        addFizz(34);
      };

      // Non-iOS browsers allow listening straight away without a prompt
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission !== 'function') {
        attachMotion();
      }

      btnIcon.addEventListener('click', onUserTap);
      subBtn.addEventListener('click', onUserTap);
      // Clean up motion listener when card finishes or gets disposed
      const origOnDone = onDone;
      onDone = function () {
        detachMotion();
        if (origOnDone) origOnDone();
      };
      center.append(btnIcon, cap, meter, hint, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'stampReveal') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '🪩');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Stamp your 2026 Survival Certificate');
      const cap = el('p', 'ir-prompt', 'Official 2026 Survival Certificate');
      const subBtn = el('button', 'btn ir-cta', 'Stamp: APPROVED ✓');
      subBtn.type = 'button';
      const go = () => {
        if (opened || disposed) return;
        const stamp = el('div', 'ir-stamp-badge', 'SURVIVED 2026 ✓');
        center.append(stamp);
        if (!reduce) {
          try {
            stamp.animate([
              { transform: 'scale(2.4) rotate(-18deg)', opacity: 0 },
              { transform: 'scale(0.95) rotate(-10deg)', opacity: 1, offset: 0.55 },
              { transform: 'scale(1) rotate(-10deg)', opacity: 1 }
            ], { duration: 420, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
          } catch (e) {}
          SFX.pop();
          SFX.chime([523.25, 659.25, 783.99, 1046.5]);
          burst(overlay, ['#ffd86b', '#fff5cc', '#ffffff', '#c0c8ff'], 110, 0.44);
        }
        finish(980);
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'confettiDog') {
      const isBday = cfg && cfg.template === 'bday-dog';
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', isBday ? '🐶' : '🐾');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', isBday ? 'Start the birthday party' : 'Toss confetti for 2027');
      const cap = el('p', 'ir-prompt', isBday ? 'Zero chores. Maximum cake.' : 'Zero resolutions. Maximum snacks.');
      const subBtn = el('button', 'btn ir-cta', isBday ? 'Start the paw-ty! 🎉' : 'Toss the confetti 🎉');
      subBtn.type = 'button';
      const go = () => {
        if (opened || disposed) return;
        if (!reduce) {
          SFX.pop();
          SFX.chime([440, 554.37, 659.25, 880]);
          burst(overlay, ['#ffd86b', '#ffffff', '#ff9ad5', '#7dffc3'], 100, 0.46);
        }
        finish(760);
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'bdayBlow') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '🎂');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Blow out the birthday candles');
      const cap = el('p', 'ir-prompt', 'Close your eyes & make a wish…');
      const subBtn = el('button', 'btn ir-cta', '🌬️ Blow out candles!');
      subBtn.type = 'button';
      const go = () => {
        if (opened || disposed) return;
        subBtn.disabled = true;
        btnIcon.textContent = '💨';
        cap.textContent = 'Wish sent! ✨';
        if (!reduce) {
          SFX.pop();
          SFX.chime([523.25, 659.25, 783.99, 1046.5]);
          burst(overlay, ['#ffffff', '#e8eef5', '#ffd86b', '#ffb86b'], 95, 0.48);
        }
        finish(850);
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'bdayRocket') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '🚀');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Launch the birthday rocket');
      const cap = el('p', 'ir-prompt', 'Mission ready for launch!');
      const subBtn = el('button', 'btn ir-cta', 'Launch! 3… 2… 1…');
      subBtn.type = 'button';
      let launching = false;
      const go = () => {
        if (opened || disposed || launching) return;
        launching = true;
        subBtn.disabled = true;
        if (reduce) { finish(150); return; }
        let n = 3;
        cap.textContent = 'T-minus ' + n + '…';
        const tick = () => {
          if (disposed) return;
          n -= 1;
          if (n > 0) {
            cap.textContent = 'T-minus ' + n + '…';
            btnIcon.animate([
              { transform: 'translateX(-4px)' },
              { transform: 'translateX(4px)' },
              { transform: 'translateX(0)' }
            ], { duration: 240 });
            setTimeout(tick, 380);
          } else {
            cap.textContent = 'BLAST OFF! 🔥';
            subBtn.textContent = 'Lift off!';
            btnIcon.animate([
              { transform: 'translateY(0) scale(1)' },
              { transform: 'translateY(-190px) scale(1.25)', opacity: 0.2 }
            ], { duration: 680, easing: 'cubic-bezier(.3,0,.7,1)', fill: 'forwards' });
            SFX.pop();
            SFX.chime([392, 523.25, 659.25, 783.99, 1046.5]);
            burst(overlay, ['#ffd86b', '#75e6ff', '#ff7b54', '#ffffff'], 110, 0.54);
            finish(760);
          }
        };
        setTimeout(tick, 380);
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'bdayUnicorn') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '🦄');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Wave the magic wand');
      const cap = el('p', 'ir-prompt', 'A little birthday magic awaits…');
      const subBtn = el('button', 'btn ir-cta', 'Wave the magic wand ✨');
      subBtn.type = 'button';
      const go = () => {
        if (opened || disposed) return;
        subBtn.disabled = true;
        cap.textContent = 'Make it sparkle! 🌈';
        if (!reduce) {
          SFX.chime([587.33, 739.99, 880, 1174.66]);
          burst(overlay, ['#ff9ad5', '#ffd86b', '#a6e3ff', '#c5a3ff', '#ffffff'], 120, 0.48);
        }
        finish(820);
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'bdayDino') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '🦕');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Hear the birthday roar');
      const cap = el('p', 'ir-prompt', 'Something big is stomping closer…');
      const subBtn = el('button', 'btn ir-cta', 'ROAR! 🦕🎉');
      subBtn.type = 'button';
      const go = () => {
        if (opened || disposed) return;
        subBtn.disabled = true;
        cap.textContent = 'ROOOOAAR! Happy Birthday!';
        if (!reduce) {
          btnIcon.animate([
            { transform: 'translate(0,0) rotate(0deg)' },
            { transform: 'translate(-8px,-6px) rotate(-10deg) scale(1.2)' },
            { transform: 'translate(8px,-2px) rotate(10deg) scale(1.15)' },
            { transform: 'translate(0,0) rotate(0deg) scale(1)' }
          ], { duration: 480 });
          SFX.pop();
          SFX.chime([261.63, 329.63, 392.0, 523.25]);
          burst(overlay, ['#8ef08a', '#ffd86b', '#ff7b54', '#ffffff'], 105, 0.50);
        }
        finish(780);
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'bdayGoal') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '⚽');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Kick the winning birthday goal');
      const cap = el('p', 'ir-prompt', '90th minute… step up!');
      const subBtn = el('button', 'btn ir-cta', 'Score the winner! ⚽');
      subBtn.type = 'button';
      const go = () => {
        if (opened || disposed) return;
        subBtn.disabled = true;
        cap.textContent = 'GOAL! What a strike! 🏆';
        if (!reduce) {
          btnIcon.animate([
            { transform: 'translateY(0) scale(1) rotate(0deg)' },
            { transform: 'translateY(-150px) scale(0.75) rotate(360deg)', opacity: 0.2 }
          ], { duration: 560, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards' });
          SFX.pop();
          SFX.chime([392.0, 493.88, 587.33, 783.99]);
          burst(overlay, ['#ffd86b', '#ffffff', '#75e6ff', '#8ef08a'], 115, 0.52);
        }
        finish(780);
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'bdayFairy') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '🦋');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Release the glowing butterflies');
      const cap = el('p', 'ir-prompt', 'A wish is glowing in the garden…');
      const subBtn = el('button', 'btn ir-cta', 'Release butterflies ✨');
      subBtn.type = 'button';
      const go = () => {
        if (opened || disposed) return;
        subBtn.disabled = true;
        cap.textContent = 'Happy Magical Birthday! 🦋';
        if (!reduce) {
          SFX.chime([587.33, 739.99, 880, 1174.66]);
          burst(overlay, ['#f5c7ff', '#ffd86b', '#a6e3ff', '#ff9ad5', '#ffffff'], 115, 0.48);
        }
        finish(820);
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'bdayFizz') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '🥂');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Pop the fizz and toast');
      const cap = el('p', 'ir-prompt', 'Raise a glass!');
      const subBtn = el('button', 'btn ir-cta', 'Pop & Toast! 🥂');
      subBtn.type = 'button';
      const go = () => {
        if (opened || disposed) return;
        subBtn.disabled = true;
        cap.textContent = 'Cheers! To the year ahead ✨';
        if (!reduce) {
          SFX.pop();
          SFX.chime([523.25, 659.25, 783.99, 1046.5]);
          burst(overlay, ['#ffd86b', '#fff5cc', '#ffffff', '#ffcb6b'], 110, 0.48);
        }
        finish(800);
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'fortuneMist') {
      const FORTUNES = [
        'More holidays, fewer Zoom calls ✈️',
        'Good craic & great weather ahead ☀️',
        'Surprise good news before spring ✨',
        'Extra tea, zero drama in 2027 ☕',
        'Big laughs with your favourite people 🥂',
        'A brilliant new adventure awaits 🌟',
      ];
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '🔮');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Reveal your 2027 fortune');
      const cap = el('p', 'ir-prompt', 'Your 2027 fortune awaits…');
      const subBtn = el('button', 'btn ir-cta', 'Clear the mist ✨');
      subBtn.type = 'button';
      const go = () => {
        if (opened || disposed) return;
        const pick = FORTUNES[Math.floor(Math.random() * FORTUNES.length)];
        cap.textContent = '✨ ' + pick;
        subBtn.hidden = true;
        if (!reduce) {
          const flash = el('div', 'ir-flash');
          flash.style.cssText = 'position:absolute;inset:0;background:radial-gradient(circle, rgba(255,236,170,.72), transparent 68%);pointer-events:none;z-index:8;';
          overlay.append(flash);
          try { flash.animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 900, easing: 'ease-out' }); } catch (e) {}
          SFX.chime([392, 493.88, 587.33, 783.99, 987.77]);
          burst(overlay, ['#ffd86b', '#fff5cc', '#c9a0ff'], 64, 0.32);
        }
        finish(1650);
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'midnightTick') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '⏳');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Start the midnight countdown');
      const cap = el('p', 'ir-prompt ir-cd-num', '23:59:57');
      const subBtn = el('button', 'btn ir-cta', 'Start countdown 🎆');
      subBtn.type = 'button';
      let counting = false;
      const go = () => {
        if (opened || disposed || counting) return;
        counting = true;
        subBtn.disabled = true;
        const steps = ['3', '2', '1', 'HAPPY 2027! 🎆'];
        let i = 0;
        const tick = () => {
          if (disposed || opened) return;
          cap.textContent = steps[i];
          if (!reduce) {
            try {
              cap.animate([{ transform: 'scale(1.5)', opacity: 0.6 }, { transform: 'scale(1)', opacity: 1 }], { duration: 360, easing: 'ease-out' });
            } catch (e) {}
          }
          if (i < 3) {
            if (!reduce) SFX.chime([523.25 + i * 80]);
            i++;
            setTimeout(tick, 680);
          } else {
            if (!reduce) {
              SFX.pop();
              setTimeout(() => SFX.pop(), 160);
              SFX.chime([523.25, 659.25, 783.99, 1046.5]);
              burst(overlay, ['#ffd86b', '#ff6b9d', '#7dffc3', '#ffffff'], 130, 0.5);
              setTimeout(() => burst(overlay, ['#ffd86b', '#ffffff', '#7cc0ff'], 80, 0.36), 220);
            }
            finish(950);
          }
        };
        tick();
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'goldScratch') {
      overlay.style.background = 'radial-gradient(circle at 50% 35%, #164538, #081813 85%)';
      const canvas = document.createElement('canvas');
      canvas.className = 'ir-scratch-canvas';
      canvas.setAttribute('aria-label', 'Scratch the gold foil to reveal your card');
      overlay.append(canvas);

      const hintBar = el('div', 'ir-scratch-bar');
      const hintTxt = el('span', 'ir-scratch-txt', '🪙 Rub the gold foil with your thumb!');
      const revealBtn = el('button', 'btn ir-scratch-btn', 'Reveal all ✨');
      revealBtn.type = 'button';
      hintBar.append(hintTxt, revealBtn);
      overlay.append(hintBar);

      let scratching = false;
      let done = false;
      let strokeCount = 0;

      function paintFoil() {
        const w = Math.max(260, overlay.clientWidth || 360);
        const h = Math.max(360, overlay.clientHeight || 480);
        canvas.width = w;
        canvas.height = h;
        const c = canvas.getContext('2d');
        const g = c.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#c89b2b');
        g.addColorStop(0.28, '#f8e08e');
        g.addColorStop(0.5, '#d4a635');
        g.addColorStop(0.76, '#ffea9f');
        g.addColorStop(1, '#a97b19');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        // Subtle metallic sparkle speckles
        for (let i = 0; i < 180; i++) {
          const sx = (i * 97) % w;
          const sy = (i * 173) % h;
          c.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(90,62,10,0.14)';
          c.fillRect(sx, sy, 2 + (i % 3), 2 + (i % 3));
        }
        // Embossed prompt right on the gold foil
        c.save();
        c.fillStyle = 'rgba(65, 42, 6, 0.85)';
        c.textAlign = 'center';
        c.font = '800 ' + Math.round(w * 0.068) + 'px system-ui, -apple-system, sans-serif';
        c.fillText('SCRATCH TO REVEAL', w / 2, h * 0.44);
        c.font = '900 ' + Math.round(w * 0.12) + 'px Georgia, serif';
        c.fillText('2027', w / 2, h * 0.54);
        c.font = '700 ' + Math.round(w * 0.042) + 'px system-ui, -apple-system, sans-serif';
        c.fillStyle = 'rgba(65, 42, 6, 0.65)';
        c.fillText('★  GOLDEN TICKET  ★', w / 2, h * 0.36);
        c.restore();
      }
      requestAnimationFrame(paintFoil);

      function revealAll() {
        if (done || opened || disposed) return;
        done = true;
        canvas.style.pointerEvents = 'none';
        try { canvas.style.touchAction = 'auto'; } catch (e) {}
        if (!reduce) {
          SFX.pop();
          SFX.chime([523.25, 659.25, 783.99, 1046.5]);
          burst(overlay, ['#ffd86b', '#fff5cc', '#ffffff', '#7dffc3'], 100, 0.44);
        }
        finish(620);
      }

      function scratchAt(ev) {
        if (done || opened || disposed) return;
        const rect = canvas.getBoundingClientRect();
        const x = (ev.clientX - rect.left) * (canvas.width / rect.width);
        const y = (ev.clientY - rect.top) * (canvas.height / rect.height);
        const c = canvas.getContext('2d');
        c.globalCompositeOperation = 'destination-out';
        c.beginPath();
        c.arc(x, y, Math.max(26, canvas.width * 0.09), 0, Math.PI * 2);
        c.fill();
        strokeCount++;
        if (strokeCount % 6 === 0 && !reduce) {
          SFX.chime([660 + (strokeCount % 4) * 55]);
        }
        if (strokeCount >= 18) {
          revealAll();
        }
      }

      canvas.addEventListener('pointerdown', (e) => { scratching = true; try { canvas.setPointerCapture(e.pointerId); } catch (err) {} scratchAt(e); });
      canvas.addEventListener('pointermove', (e) => { if (scratching) scratchAt(e); });
      canvas.addEventListener('pointerup', () => { scratching = false; });
      canvas.addEventListener('pointercancel', () => { scratching = false; });
      revealBtn.addEventListener('click', revealAll);
    } else if (kind === 'pressSpin') {
      overlay.style.background = 'radial-gradient(circle at 50% 40%, #3a322a, #171310 85%)';
      const center = el('div', 'ir-center');
      const paper = el('div', 'ir-press-paper');
      paper.textContent = 'THE 2027 TIMES';
      const cap = el('p', 'ir-prompt', 'Hot off the press!');
      const subBtn = el('button', 'btn ir-cta', 'Stop the presses 📰');
      subBtn.type = 'button';
      const go = () => {
        if (opened || disposed) return;
        if (!reduce) {
          try {
            paper.animate([
              { transform: 'scale(0.35) rotate(-540deg)', opacity: 0.4 },
              { transform: 'scale(1.18) rotate(8deg)', opacity: 1, offset: 0.72 },
              { transform: 'scale(1.0) rotate(0deg)', opacity: 1 }
            ], { duration: 760, easing: 'cubic-bezier(.2,.9,.2,1)', fill: 'forwards' });
          } catch (e) {}
          SFX.pop();
          SFX.chime([392, 523.25, 659.25, 783.99]);
          burst(overlay, ['#f4eee1', '#ffd86b', '#8c1d28'], 70, 0.36);
        }
        finish(880);
      };
      paper.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(paper, cap, subBtn);
      overlay.append(center);
    } else if (kind === 'discoLamp') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '🛋️');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Wake me at midnight');
      const cap = el('p', 'ir-prompt', 'Definitely staying up till midnight… probably.');
      const subBtn = el('button', 'btn ir-cta', 'Wake me at midnight 🪩');
      subBtn.type = 'button';
      const go = () => {
        if (opened || disposed) return;
        cap.textContent = 'Happy 2027 from the couch! ☕✨';
        if (!reduce) {
          SFX.chime([392, 523.25, 659.25, 783.99]);
          burst(overlay, ['#ffd86b', '#fff5cc', '#c0c8ff', '#ffcf99'], 85, 0.38);
        }
        finish(900);
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'photoGlint') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '📸');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Open your photo card');
      const cap = el('p', 'ir-prompt', 'A special photo card for you ✨');
      const subBtn = el('button', 'btn ir-cta', 'Open card ✨');
      subBtn.type = 'button';
      const go = () => {
        if (opened) return;
        if (!reduce) {
          const flash = el('div', 'ir-flash');
          flash.style.cssText = 'position:absolute;inset:0;background:radial-gradient(circle, rgba(255,248,210,.92), rgba(255,216,107,.4) 45%, transparent 75%);pointer-events:none;z-index:8;';
          overlay.append(flash);
          try {
            flash.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: 600, easing: 'ease-out' });
          } catch (e) {}
          SFX.chime([523.25, 659.25, 783.99, 1046.5]);
          burst(overlay, ['#ffd86b', '#ffffff', '#ff9ad5'], 70, 0.36);
        }
        finish(680);
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'festiveGlint') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '😎');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Turn up the festive');
      const cap = el('p', 'ir-prompt', 'Maximum festive energy loading…');
      const subBtn = el('button', 'btn ir-cta', 'Hit it ✨');
      subBtn.type = 'button';
      const go = () => {
        if (opened) return;
        if (!reduce) {
          const flash = el('div', 'ir-flash');
          flash.style.cssText = 'position:absolute;inset:0;background:radial-gradient(circle, rgba(255,248,210,.95), rgba(255,216,107,.45) 45%, transparent 75%);pointer-events:none;z-index:8;';
          overlay.append(flash);
          try {
            flash.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 460, easing: 'ease-out', fill: 'forwards' });
          } catch (e) { flash.remove(); }
          SFX.pop();
          SFX.chime([329.63, 440.0, 554.37, 659.25, 880.0]);
          burst(overlay, ['#ffd86b', '#ff6b6b', '#fff6cc', '#ffffff'], 105, 0.46);
        }
        finish(760);
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else if (kind === 'pawsReveal') {
      const dim = el('div', 'ir-hearth-dim');
      const center = el('div', 'ir-center');
      const btnIcon = el('button', 'ir-flame-btn', '🐾');
      btnIcon.type = 'button';
      btnIcon.setAttribute('aria-label', 'Open Christmas card');
      const cap = el('p', 'ir-prompt', 'Two very good dogs have a message…');
      const subBtn = el('button', 'btn ir-cta', 'Open with treats 🦴');
      subBtn.type = 'button';
      const go = () => {
        if (opened) return;
        if (!reduce) {
          SFX.pop();
          SFX.chime([392.0, 493.88, 587.33, 783.99, 987.77]);
          burst(overlay, ['#ffd86b', '#ff6b6b', '#fff6cc', '#42d48e'], 100, 0.48);
        }
        finish(760);
      };
      btnIcon.addEventListener('click', go);
      subBtn.addEventListener('click', go);
      center.append(btnIcon, cap, subBtn);
      overlay.append(dim, center);
    } else {
      /* ringBox: midnight velvet jewellery box with diamond flash */
      const flash = el('div', 'ir-diamond-flash');
      const stage = el('div', 'ir-ring-stage');
      const box = el('button', 'ir-ring-box');
      box.type = 'button';
      box.setAttribute('aria-label', 'Tap to open ring box');
      const lid = el('div', 'ir-box-lid');
      const base = el('div', 'ir-box-base');
      const ring = el('div', 'ir-ring-gem', '💍');
      const clasp = el('div', 'ir-box-clasp');
      base.append(ring, clasp);
      box.append(lid, base);
      const cap = el('p', 'ir-prompt', 'Tap to open ✨');
      box.addEventListener('click', () => {
        if (opened) return;
        if (!reduce) {
          SFX.chime([587.33, 739.99, 880.0, 1174.66, 1479.98]);
          burst(overlay, ['#fff8e0', '#f2cf7e', '#ffffff', '#ffd86b'], 65, 0.45);
        }
        finish(1050);
      });
      stage.append(box, cap);
      overlay.append(flash, stage);
    }

    host.append(overlay);

    return {
      open(instant) {
        if (instant) {
          opened = true;
          overlay.classList.add('is-opening', 'is-done');
          overlay.hidden = true;
          return;
        }
        finish(600);
      },
      dispose() {
        disposed = true;
        overlay.remove();
      },
    };
  }

  YLT.inviteReveals = { create };
})();
