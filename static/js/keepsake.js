/* Keepsake picture: draws the card's scene, words, photos and (if there is one) the letter onto a canvas,
 * entirely in the recipient's browser. Nothing is uploaded or stored. */
(function () {
  const YLT = (window.YLT = window.YLT || {});
  const W = 1080, M = 70, CW = W - 2 * M;
  const DISPLAY = '"YLT Display", Georgia, serif', BODY = '"YLT Body", system-ui, sans-serif';

  const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  const svgImg = (svg) => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    return loadImg(url).then((i) => { URL.revokeObjectURL(url); return i; });
  };
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function wrap(ctx, text, maxW) {
    const lines = [];
    String(text).split('\n').forEach((para) => {
      if (!para.trim()) { lines.push(''); return; }
      let line = '';
      para.split(/(\s+)/).forEach((tok) => {
        while (ctx.measureText(tok).width > maxW && tok.length > 1) { // a single huge "word": break it
          let k = tok.length - 1; while (k > 1 && ctx.measureText(tok.slice(0, k)).width > maxW) k--;
          if (line.trim()) { lines.push(line.trimEnd()); line = ''; }
          lines.push(tok.slice(0, k)); tok = tok.slice(k);
        }
        const t = line + tok;
        if (ctx.measureText(t).width > maxW && line.trim()) { lines.push(line.trimEnd()); line = tok.trimStart(); } else line = t;
      });
      lines.push(line.trimEnd());
    });
    return lines;
  }

  async function make(data, letter) {
    try { await Promise.all([document.fonts.load('italic 600 80px "YLT Display"'), document.fonts.load('500 40px "YLT Body"')]); } catch (e) { /* fall back to system fonts */ }
    const tpl = YLT.templates[data.template] || YLT.templates[YLT.templateIds[0]];
    const pal = tpl.palette;
    const bgMeta = document.querySelector('meta[name="ylt-cracker-bg"]');
    const frMeta = document.querySelector('meta[name="ylt-frost-room"]');
    const cdMeta = document.querySelector('meta[name="ylt-candle-lit"]');
    const spMeta = document.querySelector('meta[name="ylt-sparkler-sky"]');
    const ygtMeta = document.querySelector('meta[name="ylt-ygt-sky"]');
    const nyMeta = document.querySelector('meta[name="ylt-ny-fw"]');
    const cgMeta = document.querySelector('meta[name="ylt-cg-toast"]');
    const bdMeta = document.querySelector('meta[name="ylt-bd-party"]');
    const glMeta = document.querySelector('meta[name="ylt-gl-clover"]');
    const slMeta = document.querySelector('meta[name="ylt-sl-sky"]');
    const tpMeta = document.querySelector('meta[name="ylt-tp-dawn"]');
    const sgMeta = document.querySelector('meta[name="ylt-sg-world"]');
    const piMeta = document.querySelector('meta[name="ylt-pi-party"]');
    const wallPromise = tpl.cracker
      ? loadImg((bgMeta && bgMeta.content) || '/static/img/cracker-bg.jpg')
      : tpl.frost
        ? loadImg((frMeta && frMeta.content) || '/static/img/frost-room.jpg')
        : tpl.candle
          ? loadImg((cdMeta && cdMeta.content) || '/static/img/candle-lit.jpg')
          : tpl.sparkler
            ? loadImg((spMeta && spMeta.content) || '/static/img/sparkler-sky.jpg')
            : tpl.youGotThis
              ? loadImg((ygtMeta && ygtMeta.content) || '/static/img/you-got-this-sky.jpg')
              : tpl.newYear
                ? loadImg((nyMeta && nyMeta.content) || '/static/img/ny-fireworks.jpg')
                : tpl.congratulations
                  ? loadImg((cgMeta && cgMeta.content) || '/static/img/cg-toast.jpg')
                  : tpl.birthday
                    ? loadImg((bdMeta && bdMeta.content) || '/static/img/bd-party.jpg')
                    : tpl.goodLuck
                      ? loadImg((glMeta && glMeta.content) || '/static/img/gl-clover.jpg')
                      : tpl.skyLantern
                        ? loadImg((slMeta && slMeta.content) || '/static/img/sl-sky.jpg')
                        : tpl.turnThePage
                          ? loadImg((tpMeta && tpMeta.content) || '/static/img/tp-dawn.jpg')
                          : tpl.snowGlobe
                            ? loadImg((sgMeta && sgMeta.content) || '/static/img/sg-wonderland.jpg')
                            : tpl.partyInvite
                              ? loadImg((piMeta && piMeta.content) || '/static/img/pi-party.jpg')
                              : svgImg(tpl.wall());
    const [scene, ...photos] = await Promise.all([wallPromise, ...data.photos.slice(0, 3).map(loadImg)]);
    const pics = photos.filter(Boolean);

    function layout(ctx, draw) {
      let y = M;
      const H = (h) => { y += h; };
      // scene
      const sh = Math.round(CW * 560 / 920);
      if (draw) {
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
        rr(ctx, M, y, CW, sh, 28); ctx.fillStyle = pal.page; ctx.fill(); ctx.restore();
        ctx.save(); rr(ctx, M, y, CW, sh, 28); ctx.clip(); if (scene) ctx.drawImage(scene, M, y, CW, sh); ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 4; rr(ctx, M, y, CW, sh, 28); ctx.stroke();
      }
      H(sh + 70);
      // headline
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.font = `italic 600 92px ${DISPLAY}`;
      const hl = wrap(ctx, data.headline, CW);
      hl.forEach((l) => { H(96); if (draw) { ctx.fillStyle = pal.accent; ctx.fillText(l, W / 2, y); } });
      H(24);
      if (data.to) { ctx.font = `600 40px ${BODY}`; H(44); if (draw) { ctx.fillStyle = pal.ink; ctx.globalAlpha = .85; ctx.fillText('For ' + data.to, W / 2, y); ctx.globalAlpha = 1; } H(26); }
      // message
      ctx.font = `500 44px ${BODY}`;
      wrap(ctx, data.message, CW - 60).forEach((l) => { H(62); if (draw && l) { ctx.fillStyle = pal.ink; ctx.fillText(l, W / 2, y); } });
      H(22);
      // emoji
      if (data.emoji && data.emoji.length) { ctx.font = `56px ${BODY}`; H(64); if (draw) ctx.fillText(data.emoji.join('  '), W / 2, y); H(20); }
      // photos
      if (pics.length) {
        H(40);
        const gap = 28, n = pics.length, pw = Math.floor((CW - gap * (n - 1)) / n), ph = Math.round(pw * 1.2), pad = 14;
        pics.forEach((img, i) => {
          if (!draw) return;
          const x = M + i * (pw + gap);
          ctx.save(); ctx.translate(x + pw / 2, y + ph / 2 + 10); ctx.rotate(((i % 2 ? 1 : -1) * 1.6) * Math.PI / 180);
          ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
          ctx.fillStyle = '#fffdf7'; ctx.fillRect(-pw / 2, -ph / 2, pw, ph); ctx.shadowColor = 'transparent';
          const iw = pw - 2 * pad, ih = ph - 2 * pad - 34, s = Math.max(iw / img.width, ih / img.height);
          ctx.beginPath(); ctx.rect(-pw / 2 + pad, -ph / 2 + pad, iw, ih); ctx.clip();
          ctx.drawImage(img, -pw / 2 + pad + (iw - img.width * s) / 2, -ph / 2 + pad + (ih - img.height * s) / 2, img.width * s, img.height * s);
          ctx.restore();
        });
        H(ph + 50);
      }
      // letter
      if (letter && letter.text) {
        H(40);
        const lp = 56, lw = CW - 2 * lp;
        ctx.font = `34px Georgia, 'Times New Roman', serif`;
        const lines = wrap(ctx, letter.text, lw), lh = 52;
        const salute = letter.to ? 'Dear ' + letter.to + ',' : '';
        const bodyH = lines.length * lh + (salute ? 70 : 0) + 110;
        if (draw) {
          ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
          const g = ctx.createLinearGradient(0, y, 0, y + bodyH); g.addColorStop(0, '#fbf3df'); g.addColorStop(1, '#f4e7c8');
          rr(ctx, M, y, CW, bodyH, 12); ctx.fillStyle = g; ctx.fill(); ctx.restore();
        }
        let ly = y + 30; ctx.textAlign = 'left';
        if (salute) { ly += 52; if (draw) { ctx.font = `italic 600 42px ${DISPLAY}`; ctx.fillStyle = '#3b2a1a'; ctx.fillText(salute, M + lp, ly); } ly += 18; ctx.font = `34px Georgia, 'Times New Roman', serif`; }
        lines.forEach((l) => { ly += lh; if (draw && l) { ctx.fillStyle = '#3b2a1a'; ctx.fillText(l, M + lp, ly); } });
        ly += 62;
        if (draw) { ctx.textAlign = 'right'; ctx.font = `italic 600 40px ${DISPLAY}`; ctx.fillStyle = '#3b2a1a'; ctx.fillText(YLT.signOff(letter && letter.signoff !== undefined ? letter.signoff : data.signoff, data.from) + ' 🎄', W - M - lp, ly); }
        ctx.textAlign = 'center';
        y += bodyH; H(50);
      } else {
        H(30);
        ctx.font = `italic 600 46px ${DISPLAY}`; H(50);
        if (draw) { ctx.fillStyle = pal.accent; ctx.fillText(YLT.signOff(data.signoff, data.from), W / 2, y); }
        H(30);
      }
      ctx.font = `500 26px ${BODY}`; ctx.textAlign = 'center'; H(40);
      if (draw) { ctx.fillStyle = pal.ink; ctx.globalAlpha = .6; ctx.fillText('Made with Yule Love This', W / 2, y); ctx.globalAlpha = 1; }
      H(M - 10);
      return y;
    }

    const probe = document.createElement('canvas').getContext('2d');
    const height = Math.ceil(layout(probe, false));
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = height;
    const ctx = canvas.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, pal.page); bg.addColorStop(1, pal.page);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, height);
    const glow = ctx.createRadialGradient(W / 2, 300, 40, W / 2, 300, 900); glow.addColorStop(0, pal.glow); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, height);
    layout(ctx, true);
    return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not create the picture'))), 'image/png'));
  }
  YLT.keepsake = { make };
})();
