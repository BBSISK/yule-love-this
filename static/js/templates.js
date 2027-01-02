/* Yule Love This: the artwork for each card design.
 * All art is inline SVG drawn in code, so there are no image files to load and nothing leaves our servers.
 * Art direction: layered papercraft. Every scene is built from stacked paper layers that cast soft shadows on each other,
 * lit from above, with shaded volumes, glowing light sources and a fine paper grain over the top.
 * A design = a wall (the back page), standing cut-outs that pop up from the floor, and a colour palette.
 */
(function () {
  const YLT = (window.YLT = window.YLT || {});
  let n = 0;
  const uid = (p) => `${p}${++n}`;
  const svg = (vb, body, extra = '') =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" ${extra} aria-hidden="true" focusable="false">${body}</svg>`;
  const inner = (s) => s.replace(/<\/?svg[^>]*>/g, '');

  /* ---------- gradient helpers (objectBoundingBox units) ---------- */
  const stops = (list) => list.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('');
  const lg = (id, x1, y1, x2, y2, list) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(list)}</linearGradient>`;
  const rg = (id, cx, cy, r, list, fx, fy) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}"${fx != null ? ` fx="${fx}" fy="${fy}"` : ''}>${stops(list)}</radialGradient>`;
  const sphere = (id, base, light, dark) => rg(id, 0.36, 0.3, 0.78, [[0, light], [0.5, base], [1, dark]]);

  /* ---------- shared finishing for walls (viewBox 920 x 560) ---------- */
  const finish = (grainOpacity = 0.2, vignette = 0.42) => {
    const gr = uid('gr'), vg = uid('vg'), sw = uid('sw');
    return {
      defs: `<filter id="${gr}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="4" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .1  0 0 0 0 .08  0 0 0 0 .06  0 0 0 .9 -.28"/></filter>
        ${rg(vg, 0.5, 0.46, 0.75, [[0.55, '#000', 0], [1, '#000', vignette]])}
        ${lg(sw, 0, 0, 1, 1, [[0, '#fff', 0.14], [0.45, '#fff', 0], [1, '#000', 0.12]])}`,
      top: `<rect width="920" height="560" fill="url(#${sw})"/><rect width="920" height="560" fill="url(#${vg})"/><rect width="920" height="560" filter="url(#${gr})" opacity="${grainOpacity}"/>`,
    };
  };
  const layerShadow = (id) =>
    `<filter id="${id}" x="-5%" y="-30%" width="110%" height="160%"><feDropShadow dx="0" dy="-4" stdDeviation="5" flood-color="#050a28" flood-opacity=".42"/></filter>`;

  const STARS = [[60,40,1.6],[140,90,1.2],[220,30,1.8],[330,70,1.2],[410,25,1.5],[500,95,1.1],[580,45,1.7],[660,20,1.2],
                 [720,80,1.4],[860,40,1.6],[890,120,1.1],[40,150,1.2],[300,140,1],[470,150,1.2],[610,130,1],[790,160,1.3],
                 [120,200,1],[250,210,1.2],[540,200,1],[700,190,1.2],[860,210,1],[180,120,1.4],[380,110,1],[640,100,1.5],[820,90,1]];
  const stars = (c = '#fff') => STARS.map(([x, y, r], i) =>
    i % 6 === 0
      ? `<g opacity=".95"><circle cx="${x}" cy="${y}" r="${r * 1.7}" fill="${c}"/><path d="M${x - r * 5} ${y}H${x + r * 5}M${x} ${y - r * 5}V${y + r * 5}" stroke="${c}" stroke-width=".8" opacity=".7"/></g>`
      : `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${0.55 + (i % 4) * 0.12}"/>`).join('');

  /* =====================================================================
   * STANDING CUT-OUTS
   * ===================================================================== */

  /* a snow cap that sits on the top of a fir tier */
  const cap = (ax, ay, bw, h, fill) =>
    `<path d="M${ax} ${ay} L${ax + bw * 0.44} ${ay + h * 0.44} Q${ax + bw * 0.32} ${ay + h * 0.56} ${ax + bw * 0.21} ${ay + h * 0.44} Q${ax + bw * 0.1} ${ay + h * 0.6} ${ax} ${ay + h * 0.46} Q${ax - bw * 0.1} ${ay + h * 0.6} ${ax - bw * 0.21} ${ay + h * 0.44} Q${ax - bw * 0.32} ${ay + h * 0.56} ${ax - bw * 0.44} ${ay + h * 0.44} Z" fill="${fill}"/>`;

  const pine = (dark = '#124d33', light = '#2f9461') => {
    const g = uid('pg'), s = uid('ps'), t = uid('pt');
    return svg('0 0 100 150', `<defs>
        ${lg(g, 0, 0, 1, 0, [[0, light], [0.5, dark], [1, '#0a2f20']])}
        ${lg(s, 0, 0, 0, 1, [[0, '#ffffff'], [1, '#c9daf0']])}
        ${lg(t, 0, 0, 1, 0, [[0, '#8a5632'], [1, '#4d2c16']])}</defs>
      <rect x="42" y="124" width="16" height="24" rx="2" fill="url(#${t})"/>
      <g stroke-linejoin="round" stroke="#0a2f20" stroke-opacity=".25" stroke-width="1.5">
        <path d="M50 58 L97 132 H3 Z" fill="url(#${g})"/>
        <path d="M50 30 L89 98 H11 Z" fill="url(#${g})"/>
        <path d="M50 3 L79 62 H21 Z" fill="url(#${g})"/></g>
      <path d="M50 58 L97 132 H50 Z M50 30 L89 98 H50 Z M50 3 L79 62 H50 Z" fill="#000" opacity=".16"/>
      ${cap(50, 3, 29, 59, `url(#${s})`)}${cap(50, 30, 39, 68, `url(#${s})`)}${cap(50, 58, 47, 74, `url(#${s})`)}
      <path d="M8 130 q8 7 16 0 q8 7 16 0 q8 7 16 0 q8 7 16 0 q8 7 16 0 q5 3 9 0 L97 132 H3z" fill="url(#${s})" opacity=".95"/>`);
  };

  const orn = (x, y, r, c, light, dark) => {
    const id = uid('o');
    return `<defs>${rg(id, 0.34, 0.3, 0.8, [[0, light], [0.45, c], [1, dark]])}</defs>
      <rect x="${x - 1.2}" y="${y - r - 2.4}" width="2.4" height="2.6" fill="#d9b24a"/>
      <circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/><ellipse cx="${x - r * 0.35}" cy="${y - r * 0.42}" rx="${r * 0.28}" ry="${r * 0.18}" fill="#fff" opacity=".8" transform="rotate(-30 ${x - r * 0.35} ${y - r * 0.42})"/>`;
  };

  const tree = () => {
    const g = uid('tg'), t = uid('tt'), st = uid('ts'), sk = uid('sk');
    return svg('0 0 100 150', `<defs>
        ${lg(g, 0, 0, 1, 0, [[0, '#35a86c'], [0.45, '#1c7048'], [1, '#0d4228']])}
        ${lg(t, 0, 0, 1, 0, [[0, '#8a5632'], [1, '#4d2c16']])}
        ${rg(st, 0.5, 0.5, 0.6, [[0, '#fff3b0'], [0.5, '#ffd34d'], [1, '#e89a00']])}
        ${lg(sk, 0, 0, 0, 1, [[0, '#b8222e'], [1, '#7c1220']])}
        ${rg(uid('x'), 0.5, 0.5, 0.5, [[0, '#fff', 0], [1, '#fff', 0]])}</defs>
      <ellipse cx="50" cy="142" rx="30" ry="6" fill="url(#${sk})"/>
      <rect x="43" y="120" width="14" height="24" rx="2" fill="url(#${t})"/>
      <g stroke-linejoin="round" stroke="#0d4228" stroke-opacity=".3" stroke-width="1.5">
        <path d="M50 56 L97 128 H3 Z" fill="url(#${g})"/><path d="M50 30 L88 94 H12 Z" fill="url(#${g})"/><path d="M50 10 L77 60 H23 Z" fill="url(#${g})"/></g>
      <path d="M50 56 L97 128 H50 Z M50 30 L88 94 H50 Z M50 10 L77 60 H50 Z" fill="#000" opacity=".14"/>
      <path d="M12 74 Q50 96 88 74" stroke="#ffe9a0" stroke-width="2.4" fill="none" stroke-dasharray="1 6.5" stroke-linecap="round"/>
      <path d="M20 46 Q50 64 80 46" stroke="#ffe9a0" stroke-width="2.4" fill="none" stroke-dasharray="1 6.5" stroke-linecap="round"/>
      <path d="M8 108 Q50 132 92 108" stroke="#ffe9a0" stroke-width="2.4" fill="none" stroke-dasharray="1 6.5" stroke-linecap="round"/>
      ${[[34,62,4.6,'#d62839','#ff7a86','#7c0f1c'],[62,68,4.6,'#2d9cdb','#a8e0ff','#0d4f80'],[47,44,3.8,'#ffd34d','#fff3b0','#b88200'],
         [26,92,5,'#2d9cdb','#a8e0ff','#0d4f80'],[52,90,5,'#d62839','#ff7a86','#7c0f1c'],[76,98,5,'#ffd34d','#fff3b0','#b88200'],
         [38,114,5.4,'#ffd34d','#fff3b0','#b88200'],[66,116,5.4,'#d62839','#ff7a86','#7c0f1c'],[17,118,4.8,'#d62839','#ff7a86','#7c0f1c'],[84,120,4.6,'#2d9cdb','#a8e0ff','#0d4f80']]
        .map(([x, y, r, c, l, d]) => orn(x, y, r, c, l, d)).join('')}
      <g transform="translate(50 11)"><polygon points="0,-17 4.6,-5.5 17,-5 7,3 10.5,15 0,8 -10.5,15 -7,3 -17,-5 -4.6,-5.5" fill="url(#${st})" stroke="#c98200" stroke-width="1" stroke-linejoin="round"/>
        <polygon points="0,-17 4.6,-5.5 0,0 -4.6,-5.5" fill="#fff" opacity=".45"/></g>`);
  };

  const snowman = () => {
    const a = uid('sm'), nose = uid('sn'), hat = uid('sh'), sc = uid('sc');
    return svg('0 -14 100 164', `<defs>
        ${rg(a, 0.34, 0.28, 0.85, [[0, '#ffffff'], [0.5, '#eef4ff'], [1, '#a9bddf']])}
        ${lg(nose, 0, 0, 1, 0, [[0, '#ff9a2a'], [1, '#d4580a']])}
        ${lg(hat, 0, 0, 1, 0, [[0, '#3a3a40'], [0.5, '#1a1a1f'], [1, '#0a0a0d']])}
        ${lg(sc, 0, 0, 0, 1, [[0, '#e63a48'], [1, '#a81826']])}</defs>
      <circle cx="50" cy="108" r="34" fill="url(#${a})"/>
      <circle cx="50" cy="62" r="25" fill="url(#${a})"/>
      <circle cx="50" cy="29" r="18.5" fill="url(#${a})"/>
      <g stroke="#6b4226" stroke-width="3" stroke-linecap="round" fill="none">
        <path d="M27 60 L5 42 M12 48 l-6 -7 M12 48 l-8 1"/><path d="M73 60 L95 44 M88 49 l7 -7 M88 49 l8 2"/></g>
      <rect x="29" y="9" width="42" height="6" rx="3" fill="url(#${hat})"/>
      <rect x="37" y="-12" width="26" height="23" rx="2.5" fill="url(#${hat})"/>
      <rect x="37" y="2" width="26" height="6" fill="#c8232c"/><rect x="37" y="2" width="26" height="2" fill="#fff" opacity=".25"/>
      <path d="M31 -2 q-3 -4 -2 -8" stroke="none"/>
      <ellipse cx="43" cy="26" rx="2.6" ry="2.9" fill="#15151a"/><ellipse cx="57" cy="26" rx="2.6" ry="2.9" fill="#15151a"/>
      <circle cx="43.8" cy="25" r=".9" fill="#fff"/><circle cx="57.8" cy="25" r=".9" fill="#fff"/>
      <circle cx="37" cy="33" r="3.8" fill="#ff8a8a" opacity=".38"/><circle cx="63" cy="33" r="3.8" fill="#ff8a8a" opacity=".38"/>
      <path d="M50 29 Q64 31 72 36 Q60 37 50 35Z" fill="url(#${nose})"/>
      <g fill="#15151a">${[[38,38],[42,41],[47,42.5],[53,42.5],[58,41],[62,38]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.3"/>`).join('')}</g>
      <path d="M28 46 Q50 58 72 46 L71 55 Q50 66 29 55Z" fill="url(#${sc})"/>
      <path d="M31 48 Q50 59 69 48" stroke="#fff" stroke-opacity=".3" stroke-width="1" fill="none" stroke-dasharray="2 3"/>
      <path d="M58 54 l11 1 l1 24 l-10 1 z" fill="url(#${sc})"/><path d="M60 58 h8 M60 64 h8 M60 70 h8" stroke="#fff" stroke-opacity=".28" stroke-width="1"/>
      ${[[50,90],[50,102],[50,114]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#15151a"/><circle cx="${x - 1}" cy="${y - 1.2}" r=".9" fill="#fff" opacity=".7"/>`).join('')}`);
  };

  /* one wrapped present: pass [light, base, dark] colours for paper and ribbon */
  const present = (x, y, w, h, paper, rib, bow = true) => {
    const g = uid('pr'), r = uid('pb'), lh = h * 0.26, bw = w * 0.17;
    const cx = x + w / 2;
    return `<defs>${lg(g, 0, 0, 1, 0, [[0, paper[0]], [0.5, paper[1]], [1, paper[2]]])}${lg(r, 0, 0, 1, 0, [[0, rib[0]], [0.5, rib[1]], [1, rib[2]]])}</defs>
      <rect x="${x}" y="${y + lh - 1}" width="${w}" height="${h - lh + 1}" rx="2.5" fill="url(#${g})"/>
      <rect x="${cx - bw / 2}" y="${y + lh}" width="${bw}" height="${h - lh}" fill="url(#${r})"/>
      <rect x="${x - w * 0.04}" y="${y}" width="${w * 1.08}" height="${lh}" rx="3" fill="url(#${g})"/>
      <rect x="${x - w * 0.04}" y="${y + lh - 3}" width="${w * 1.08}" height="3" fill="#000" opacity=".18"/>
      <rect x="${cx - bw / 2}" y="${y}" width="${bw}" height="${lh}" fill="url(#${r})"/>
      <rect x="${x}" y="${y + lh}" width="${w}" height="2" fill="#fff" opacity=".18"/>
      ${bow ? `<path d="M${cx} ${y + 1} C${cx - w * 0.34} ${y - h * 0.32} ${cx - w * 0.36} ${y + h * 0.06} ${cx} ${y + 1}Z M${cx} ${y + 1} C${cx + w * 0.34} ${y - h * 0.32} ${cx + w * 0.36} ${y + h * 0.06} ${cx} ${y + 1}Z" fill="url(#${r})" stroke="#000" stroke-opacity=".16" stroke-width=".8"/>
      <circle cx="${cx}" cy="${y + 1}" r="${w * 0.055}" fill="${rib[1]}" stroke="#000" stroke-opacity=".2" stroke-width=".8"/>` : ''}`;
  };
  const RED = ['#e8434d', '#c4202c', '#8f1019'], BLU = ['#4b8df0', '#2a62c8', '#1a3f8a'], GRN = ['#3fbf80', '#1f8f5a', '#126238'];
  const GOLD = ['#fbe9a6', '#f0c556', '#b88a1e'], SILV = ['#ffffff', '#e4ebf5', '#aab8cf'];

  const gifts = () => svg('0 0 130 96', `
    ${present(4, 36, 62, 58, RED, GOLD)}
    ${present(72, 54, 52, 40, BLU, SILV)}
    ${present(48, 66, 30, 28, GRN, GOLD, false)}`);

  const stocking = (body = '#c8232c', cuff = '#fff') => {
    const g = uid('st'), c = uid('sc');
    return svg('0 0 70 120', `<defs>${lg(g, 0, 0, 1, 0, [[0, body], [1, '#000', 0.35]])}${lg(c, 0, 0, 0, 1, [[0, '#ffffff'], [1, '#d5deea']])}</defs>
      <path d="M12 12 H52 V70 Q52 84 40 90 L18 102 Q4 108 2 96 Q0 86 14 80 L14 78 Z" fill="${body}"/>
      <path d="M12 12 H52 V70 Q52 84 40 90 L18 102 Q4 108 2 96 Q0 86 14 80 L14 78 Z" fill="url(#${g})" opacity=".55"/>
      <path d="M13 32 H52 M13 40 H52" stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-dasharray="3 3"/>
      <path d="M2 96 Q0 86 14 80 L22 86 Q10 90 12 100 Q4 108 2 96Z" fill="#fff" opacity=".85"/>
      <path d="M44 80 Q56 70 52 70 L52 80Z" fill="#000" opacity=".12"/>
      <rect x="6" y="2" width="52" height="20" rx="8" fill="url(#${c})"/>
      <path d="M10 14 q4 4 8 0 q4 4 8 0 q4 4 8 0 q4 4 8 0 q4 4 8 0" stroke="#c4d0e0" stroke-width="1.2" fill="none"/>
      <path d="M12 2 q-4 -6 2 -9" stroke="#e0b64e" stroke-width="2" fill="none" stroke-linecap="round"/>`);
  };

  const mantel = () => {
    const w = uid('mw'), t = uid('mt');
    return svg('0 -10 150 130', `<defs>${lg(w, 0, 0, 0, 1, [[0, '#9a6238'], [0.5, '#7a4a2b'], [1, '#4f2f1a']])}${lg(t, 0, 0, 0, 1, [[0, '#5c3720'], [1, '#3a2010']])}</defs>
      <rect x="0" y="6" width="150" height="14" rx="4" fill="url(#${w})"/><rect x="0" y="6" width="150" height="3" rx="2" fill="#fff" opacity=".25"/>
      <rect x="6" y="20" width="138" height="6" fill="url(#${t})"/><rect x="10" y="26" width="130" height="3" fill="#2a160a" opacity=".5"/>
      <path d="M2 8 Q38 36 75 8 T148 8" stroke="#0f5a34" stroke-width="9" fill="none" stroke-linecap="round"/>
      <path d="M2 8 Q38 36 75 8 T148 8" stroke="#2f9a62" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-dasharray="4 5" opacity=".9"/>
      ${[[22,17],[52,24],[98,24],[128,17]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="3.2" fill="${['#e63946', '#ffd34d', '#ffd34d', '#e63946'][i]}"/><circle cx="${x - 1}" cy="${y - 1}" r="1" fill="#fff" opacity=".7"/>`).join('')}
      <g transform="translate(13 24) scale(.55)">${inner(stocking('#c8232c'))}</g>
      <g transform="translate(57 24) scale(.55)">${inner(stocking('#1f8a54'))}</g>
      <g transform="translate(101 24) scale(.55)">${inner(stocking('#2a6fdb'))}</g>`);
  };

  const candle = () => {
    const g = uid('cg'), f = uid('cf'), h = uid('ch');
    return svg('-10 -10 80 150', `<defs>${rg(g, 0.5, 0.5, 0.5, [[0, '#ffd88a', 0.7], [1, '#ffd88a', 0]])}
        ${lg(f, 0, 0, 0, 1, [[0, '#fff2a8'], [0.5, '#ffb52e'], [1, '#e8581a']])}
        ${lg(h, 0, 0, 1, 0, [[0, '#ffffff'], [1, '#e4d8bb']])}</defs>
      <circle cx="30" cy="20" r="34" fill="url(#${g})"/>
      <path d="M30 2 C42 16 40 28 30 33 C20 28 18 16 30 2Z" fill="url(#${f})"/><path d="M30 14 C35 20 34 26 30 29 C26 26 25 20 30 14Z" fill="#fffbe0"/>
      <path d="M30 31 V36" stroke="#2a1a10" stroke-width="1.6"/>
      <rect x="19" y="35" width="22" height="86" rx="3" fill="url(#${h})"/>
      <path d="M19 40 q4 9 8 2 q4 11 8 2 q3 -5 6 0 v-5 h-22z" fill="#fff"/>
      <ellipse cx="30" cy="122" rx="27" ry="7.5" fill="#14663c"/><ellipse cx="30" cy="120" rx="25" ry="6" fill="#1f8f58"/>
      <g>${[[14,120],[46,120],[30,124],[22,117],[39,117]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.1" fill="#d62839"/><circle cx="${x - 1}" cy="${y - 1}" r=".9" fill="#fff" opacity=".7"/>`).join('')}</g>`);
  };

  const reindeer = () => {
    const b = uid('rb'), hd = uid('rh'), nz = uid('rn'), gl = uid('rl');
    return svg('0 0 120 140', `<defs>
        ${rg(b, 0.4, 0.3, 0.9, [[0, '#b27a4c'], [0.6, '#8a5a36'], [1, '#5c3a20']])}
        ${rg(nz, 0.4, 0.35, 0.7, [[0, '#ff8a8a'], [0.5, '#f0283a'], [1, '#a0101e']])}
        ${rg(gl, 0.5, 0.5, 0.5, [[0, '#ff4a5a', 0.55], [1, '#ff4a5a', 0]])}</defs>
      <g fill="#5c3a20"><rect x="26" y="100" width="8" height="35" rx="3"/><rect x="39" y="102" width="8" height="33" rx="3"/></g>
      <g fill="#7a4d2c"><rect x="68" y="100" width="8" height="35" rx="3"/><rect x="81" y="102" width="8" height="33" rx="3"/></g>
      <g fill="#1d1208"><rect x="26" y="130" width="8" height="5" rx="2"/><rect x="39" y="130" width="8" height="5" rx="2"/><rect x="68" y="130" width="8" height="5" rx="2"/><rect x="81" y="130" width="8" height="5" rx="2"/></g>
      <path d="M22 80 Q14 78 15 70 Q22 70 24 78Z" fill="#fff"/><circle cx="19" cy="76" r="5.5" fill="#fff"/>
      <ellipse cx="58" cy="88" rx="39" ry="23" fill="url(#${b})"/>
      <ellipse cx="58" cy="102" rx="30" ry="8" fill="#d8b088" opacity=".55"/>
      <path d="M76 82 Q99 74 97 50 L83 46 Q82 68 62 78Z" fill="url(#${b})"/>
      <ellipse cx="93" cy="44" rx="15.5" ry="12.5" fill="url(#${b})" transform="rotate(-12 93 44)"/>
      <path d="M97 50 Q108 46 114 52 Q112 60 100 58Z" fill="#d8b088"/>
      <circle cx="114" cy="51" r="9" fill="url(#${gl})"/><circle cx="113" cy="51" r="5" fill="url(#${nz})"/><circle cx="111.6" cy="49.2" r="1.5" fill="#fff" opacity=".85"/>
      <circle cx="98" cy="40" r="2.6" fill="#1a1008"/><circle cx="98.8" cy="39" r=".9" fill="#fff"/>
      <ellipse cx="84" cy="33" rx="4.4" ry="9" fill="#5c3a20" transform="rotate(-30 84 33)"/><ellipse cx="84" cy="34" rx="2" ry="5.5" fill="#d8a080" transform="rotate(-30 84 34)"/>
      <g stroke="#ecd2a6" stroke-width="3.4" fill="none" stroke-linecap="round"><path d="M92 34 Q86 14 98 3"/><path d="M90 22 Q100 22 104 11"/><path d="M98 3 Q104 8 110 2"/><path d="M99 33 Q108 18 119 13"/><path d="M110 21 Q114 22 118 29"/></g>
      <g stroke="#b89868" stroke-width="1" fill="none" opacity=".7"><path d="M92 34 Q86 14 98 3"/><path d="M99 33 Q108 18 119 13"/></g>
      <path d="M77 64 Q66 74 58 72" stroke="#c8222c" stroke-width="7.5" stroke-linecap="round" fill="none"/>
      <path d="M76 68 q-4 12 -2 20" stroke="#8a1018" stroke-width="3" fill="none"/>
      <g fill="#f0c556" stroke="#b88a1e" stroke-width=".8"><circle cx="74" cy="90" r="4.2"/><circle cx="66" cy="76" r="3.4"/></g>
      <path d="M26 82 Q58 112 90 84" stroke="#c8222c" stroke-width="2" fill="none" stroke-opacity=".7"/>`);
  };

  const gloss = (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${stops([[0, '#fff', 0.7], [0.4, '#fff', 0], [1, '#000', 0.2]])}</linearGradient>`;

  const candyCane = () => {
    const g = uid('cn'), p = 'M18 138 V40 Q18 12 40 12 Q58 12 58 34';
    return svg('0 0 60 140', `<defs>${gloss(g)}</defs>
      <path d="${p}" stroke="#bfc8d8" stroke-width="17" fill="none" stroke-linecap="round"/>
      <path d="${p}" stroke="#fff" stroke-width="15" fill="none" stroke-linecap="round"/>
      <path d="${p}" stroke="#d62839" stroke-width="15" fill="none" stroke-dasharray="9 11" stroke-linecap="butt"/>
      <path d="${p}" stroke="url(#${g})" stroke-width="15" fill="none" stroke-linecap="round" opacity=".55"/>
      <path d="${p}" stroke="#fff" stroke-opacity=".65" stroke-width="2.4" fill="none" transform="translate(-3.4 -1)"/>
      <path d="M11 22 q-3 12 -3 24" stroke="#fff" stroke-width="0" fill="none"/>
      <g transform="translate(18 112)"><path d="M0 0 q-14 -8 -12 8 q4 -6 12 -8z M0 0 q14 -8 12 8 q-4 -6 -12 -8z" fill="#1f9d63"/><circle r="3.4" fill="#d62839"/></g>`);
  };

  const lollipop = (c1 = '#e84a8a', c2 = '#fff') => {
    const g = uid('lp'), s = uid('ls');
    return svg('0 0 80 140', `<defs>${gloss(g)}${lg(s, 0, 0, 1, 0, [[0, '#fff'], [1, '#e6d8c2']])}</defs>
      <rect x="37" y="60" width="6" height="78" rx="3" fill="url(#${s})"/>
      <circle cx="40" cy="40" r="35" fill="${c2}" opacity=".9"/>
      <circle cx="40" cy="40" r="33" fill="${c1}"/>
      <path d="M40 40 m0 0 a4 4 0 1 1 6 0 a9 9 0 1 1 -14 0 a15 15 0 1 1 24 0 a21 21 0 1 1 -34 0 a27 27 0 1 1 44 0" stroke="${c2}" stroke-width="5" fill="none" stroke-linecap="round"/>
      <circle cx="40" cy="40" r="33" fill="url(#${g})" opacity=".55"/>
      <path d="M17 24 q6 -13 20 -15" stroke="#fff" stroke-width="3.2" stroke-opacity=".8" fill="none" stroke-linecap="round"/>
      <path d="M33 62 q7 7 14 0 l3 8 q-10 5 -20 0z" fill="#e84a8a"/><path d="M34 62 q6 6 12 0" stroke="#fff" stroke-opacity=".5" fill="none"/>`);
  };

  const gingerHouse = () => {
    const w = uid('gw'), r = uid('gr'), win = uid('gm'), sn = uid('gs'), dr = uid('gd');
    const gum = (x, y, c, l) => `<ellipse cx="${x}" cy="${y}" rx="4.8" ry="4.2" fill="${c}"/><ellipse cx="${x - 1.4}" cy="${y - 1.4}" rx="1.6" ry="1.1" fill="${l}" opacity=".85"/>`;
    return svg('0 0 130 130', `<defs>
        ${lg(w, 0, 0, 1, 0, [[0, '#d99456'], [0.5, '#c27c43'], [1, '#93582a']])}
        ${lg(r, 0, 0, 0, 1, [[0, '#a8602f'], [1, '#7a4220']])}
        ${rg(win, 0.5, 0.5, 0.7, [[0, '#fff3b8'], [1, '#ffb838']])}
        ${lg(sn, 0, 0, 0, 1, [[0, '#fff'], [1, '#d9e4f4']])}
        ${lg(dr, 0, 0, 1, 0, [[0, '#7c4222'], [1, '#52280f']])}</defs>
      <ellipse cx="65" cy="124" rx="62" ry="8" fill="url(#${sn})"/>
      <rect x="96" y="12" width="15" height="34" fill="url(#${w})"/><rect x="93" y="8" width="21" height="9" rx="3" fill="url(#${sn})"/>
      <rect x="20" y="58" width="90" height="66" fill="url(#${w})"/>
      <path d="M20 118 H110 M20 94 H110" stroke="#fff" stroke-opacity=".0"/>
      <polygon points="6,63 65,12 124,63" fill="url(#${r})"/>
      <polygon points="65,12 124,63 65,63" fill="#000" opacity=".14"/>
      <polyline points="6,63 65,12 124,63" stroke="#fff" stroke-width="6.5" fill="none" stroke-linejoin="round" stroke-dasharray="14 7" stroke-linecap="round"/>
      <path d="M12 60 Q65 8 118 60" stroke="url(#${sn})" stroke-width="3" fill="none" opacity=".0"/>
      ${gum(34, 52, '#e63946', '#fff')}${gum(54, 36, '#2d9cdb', '#fff')}${gum(78, 34, '#ffd34d', '#fff')}${gum(97, 52, '#4cc77a', '#fff')}${gum(66, 50, '#e63946', '#fff')}${gum(44, 50, '#ffd34d', '#fff')}
      <path d="M52 124 V94 Q52 84 62 84 Q72 84 72 94 V124Z" fill="url(#${dr})"/><circle cx="68" cy="105" r="2" fill="#ffd34d"/><path d="M52 94 Q62 84 72 94" stroke="#fff" stroke-width="2.4" fill="none"/>
      <g><rect x="27" y="73" width="20" height="20" rx="2.5" fill="url(#${win})"/><path d="M37 73 V93 M27 83 H47" stroke="#fff" stroke-width="2.6"/><rect x="25" y="71" width="24" height="24" rx="3.5" fill="none" stroke="#fff" stroke-width="2.2"/></g>
      <g><rect x="83" y="73" width="20" height="20" rx="2.5" fill="url(#${win})"/><path d="M93 73 V93 M83 83 H103" stroke="#fff" stroke-width="2.6"/><rect x="81" y="71" width="24" height="24" rx="3.5" fill="none" stroke="#fff" stroke-width="2.2"/></g>
      <path d="M20 62 q6 11 12 0 q6 11 12 0 q6 11 12 0 q6 11 12 0 q6 11 12 0 q6 11 12 0 q6 11 12 0 q5 9 5 3 v-3z" fill="url(#${sn})"/>
      <g fill="#fff" opacity=".9"><circle cx="30" cy="110" r="2"/><circle cx="90" cy="112" r="2"/><circle cx="102" cy="104" r="1.6"/><circle cx="28" cy="100" r="1.6"/></g>`);
  };

  /* =====================================================================
   * WALLS (viewBox 920 x 560)
   * ===================================================================== */
  const WALL = (innerSvg, defs = '') =>
    svg('0 0 920 560', `<defs>${defs}</defs>${innerSvg}`, 'preserveAspectRatio="xMidYMid slice"');

  const house = (x, y, w, h, body, shade, glowId, door = '#6e3418') => `
    <g transform="translate(${x} ${y})">
      <rect x="0" y="${-h}" width="${w}" height="${h}" fill="${body}"/>
      <rect x="${w * 0.55}" y="${-h}" width="${w * 0.45}" height="${h}" fill="${shade}" opacity=".35"/>
      <rect x="${w * 0.72}" y="${-h - w * 0.5}" width="${w * 0.12}" height="${w * 0.3}" fill="${shade}"/><rect x="${w * 0.7}" y="${-h - w * 0.52}" width="${w * 0.16}" height="${w * 0.05}" fill="#fff"/>
      <polygon points="-12,${-h + 2} ${w / 2},${-h - w * 0.48} ${w + 12},${-h + 2}" fill="#e8f0fb"/>
      <polygon points="${w / 2},${-h - w * 0.48} ${w + 12},${-h + 2} ${w / 2},${-h + 2}" fill="#b9c8e2" opacity=".6"/>
      <path d="M-12 ${-h + 2} q8 10 16 0 q8 10 16 0 q8 10 16 0 q8 10 16 0 q8 10 16 0 q8 10 16 0 q8 10 16 0" fill="#fff" opacity=".95" transform="scale(${(w + 24) / 112} 1) translate(0 0)"/>
      <circle cx="${w * 0.27}" cy="${-h * 0.56}" r="${w * 0.34}" fill="url(#${glowId})"/><circle cx="${w * 0.75}" cy="${-h * 0.56}" r="${w * 0.34}" fill="url(#${glowId})"/>
      <rect x="${w * 0.15}" y="${-h * 0.72}" width="${w * 0.24}" height="${h * 0.3}" rx="1.5" fill="#ffe08a"/><path d="M${w * 0.27} ${-h * 0.72}V${-h * 0.42}M${w * 0.15} ${-h * 0.57}H${w * 0.39}" stroke="#7a4a1c" stroke-width="2"/>
      <rect x="${w * 0.63}" y="${-h * 0.72}" width="${w * 0.24}" height="${h * 0.3}" rx="1.5" fill="#ffe08a"/><path d="M${w * 0.75} ${-h * 0.72}V${-h * 0.42}M${w * 0.63} ${-h * 0.57}H${w * 0.87}" stroke="#7a4a1c" stroke-width="2"/>
      <rect x="${w * 0.4}" y="${-h * 0.45}" width="${w * 0.2}" height="${h * 0.45}" rx="3" fill="${door}"/>
    </g>`;
  const silPine = (x, y, s, c = '#12304a', snow = true) =>
    `<g><polygon points="${x},${y - 78 * s} ${x + 26 * s},${y - 32 * s} ${x + 13 * s},${y - 32 * s} ${x + 32 * s},${y - 4 * s} ${x - 32 * s},${y - 4 * s} ${x - 13 * s},${y - 32 * s} ${x - 26 * s},${y - 32 * s}" fill="${c}"/>
    ${snow ? `<polygon points="${x},${y - 78 * s} ${x + 9 * s},${y - 62 * s} ${x - 9 * s},${y - 62 * s}" fill="#dbe6f8" opacity=".8"/>` : ''}<rect x="${x - 3 * s}" y="${y - 6 * s}" width="${6 * s}" height="${8 * s}" fill="#0b1a2a"/></g>`;
  const sparkles = (pts, c = '#fff') => pts.map(([x, y, r]) => `<path d="M${x} ${y - r}L${x + r * 0.28} ${y - r * 0.28}L${x + r} ${y}L${x + r * 0.28} ${y + r * 0.28}L${x} ${y + r}L${x - r * 0.28} ${y + r * 0.28}L${x - r} ${y}L${x - r * 0.28} ${y - r * 0.28}Z" fill="${c}" opacity=".85"/>`).join('');

  const wallVillage = () => {
    const sky = uid('sky'), moon = uid('moon'), gw = uid('gw'), ls = uid('ls'), hz = uid('hz'), f = finish(0.2, 0.46);
    const smoke = (x, y) => `<path d="M${x} ${y} q-10 -16 4 -30 q12 -14 0 -30" stroke="#fff" stroke-opacity=".22" stroke-width="9" fill="none" stroke-linecap="round" filter="blur(3px)"/>`;
    return WALL(`
      <rect width="920" height="560" fill="url(#${sky})"/>
      <rect y="250" width="920" height="200" fill="url(#${hz})"/>
      ${stars('#fff')}
      <circle cx="780" cy="112" r="130" fill="url(#${moon})"/><circle cx="780" cy="112" r="46" fill="#fff8dc"/>
      <circle cx="766" cy="100" r="8" fill="#ecdfb0" opacity=".7"/><circle cx="794" cy="126" r="6" fill="#ecdfb0" opacity=".7"/><circle cx="790" cy="92" r="4" fill="#ecdfb0" opacity=".6"/>
      <g filter="url(#${ls})"><path d="M0 395 Q140 318 300 372 T620 350 T920 384 V560 H0Z" fill="#6f7fc4"/></g>
      <path d="M0 400 Q140 346 300 386 T620 372 T920 396 V420 H0Z" fill="#fff" opacity=".12"/>
      <g filter="url(#${ls})"><path d="M0 440 Q180 380 400 430 T920 420 V560 H0Z" fill="#a9bbe6"/></g>
      ${silPine(60, 470, 1.15)}${silPine(330, 466, 0.8)}${silPine(610, 462, 0.9)}${silPine(880, 466, 1.2)}${silPine(150, 476, 0.7, '#1a4466')}${silPine(760, 470, 0.72, '#1a4466')}
      ${smoke(193, 330)}${smoke(773, 330)}
      ${house(110, 492, 120, 76, '#b4543a', '#6e2a1a', gw)}${house(400, 486, 100, 66, '#e0a24a', '#8a5a14', gw)}${house(690, 492, 130, 82, '#5b8fb9', '#2a4a68', gw)}
      <g filter="url(#${ls})"><path d="M0 508 Q230 478 460 506 T920 496 V560 H0Z" fill="#f4f8ff"/></g>
      <path d="M0 538 Q300 516 600 538 T920 532 V560 H0Z" fill="#e1eaf8"/>
      ${sparkles([[210, 520, 5], [520, 530, 4], [760, 524, 6], [90, 536, 4], [630, 548, 3]], '#fff')}
      ${f.top}`,
      `${f.defs}${layerShadow(ls)}
       ${lg(sky, 0, 0, 0, 1, [[0, '#070f38'], [0.5, '#1f3182'], [1, '#6b73c2']])}
       ${lg(hz, 0, 0, 0, 1, [[0, '#ffb7a0', 0], [0.6, '#ffb7a0', 0.16], [1, '#ffb7a0', 0]])}
       ${rg(moon, 0.5, 0.5, 0.5, [[0, '#fff7d6', 0.55], [1, '#fff7d6', 0]])}
       ${rg(gw, 0.5, 0.5, 0.5, [[0, '#ffc659', 0.55], [1, '#ffc659', 0]])}`);
  };

  const wallTree = () => {
    const rail = uid('rl'), glow = uid('wg'), f = finish(0.22, 0.5), sh = uid('lsh'), sn = uid('sn');
    const dia = Array.from({ length: 11 }, (_, r) => Array.from({ length: 11 }, (_, c) => {
      const x = c * 92 + (r % 2 ? 46 : 0) + 23, y = r * 36 + 18;
      return `<path d="M${x} ${y - 8}l6 8l-6 8l-6 -8z" fill="#fff" opacity=".055"/>`;
    }).join('')).join('');
    const colours = ['#ffd34d', '#ff5a5a', '#58c4ff', '#9dff7a'];
    let lights = '', k = 0;
    for (let s = 0; s < 4; s++) for (const t of [0.15, 0.5, 0.85]) {
      const x = s * 230 + 230 * t, y = 40 + 140 * t * (1 - t) * 1.0;
      const c = colours[k++ % 4];
      lights += `<circle cx="${x}" cy="${y + 14}" r="20" fill="${c}" opacity=".18"/><circle cx="${x}" cy="${y + 14}" r="11" fill="${c}" opacity=".32"/><circle cx="${x}" cy="${y + 14}" r="5.5" fill="${c}"/><circle cx="${x - 1.5}" cy="${y + 12}" r="1.8" fill="#fff" opacity=".9"/>`;
    }
    const snow = Array.from({ length: 30 }, (_, i) => `<circle cx="${712 + ((i * 53) % 126)}" cy="${112 + ((i * 37) % 160)}" r="${0.9 + (i % 3) * 0.6}" fill="#fff" opacity=".85"/>`).join('');
    return WALL(`
      <rect width="920" height="560" fill="#8e1f2f"/>${dia}
      <rect width="920" height="560" fill="url(#${glow})"/>
      <g filter="url(#${sh})"><rect y="392" width="920" height="168" fill="#5e1724"/></g>
      <g stroke="#3d0d16" stroke-opacity=".6" stroke-width="3" fill="none"><rect x="40" y="430" width="200" height="110"/><rect x="260" y="430" width="200" height="110"/><rect x="480" y="430" width="200" height="110"/><rect x="700" y="430" width="180" height="110"/></g>
      <g stroke="#fff" stroke-opacity=".08" stroke-width="2" fill="none"><rect x="46" y="436" width="188" height="98"/><rect x="266" y="436" width="188" height="98"/><rect x="486" y="436" width="188" height="98"/><rect x="706" y="436" width="168" height="98"/></g>
      <rect y="384" width="920" height="12" fill="#e8c88a"/><rect y="384" width="920" height="3" fill="#fff" opacity=".35"/><rect y="396" width="920" height="6" fill="#000" opacity=".25"/>
      <rect x="684" y="78" width="182" height="228" rx="8" fill="#f1d9a2"/><rect x="684" y="78" width="182" height="228" rx="8" fill="#000" opacity=".18"/>
      <rect x="696" y="90" width="158" height="204" fill="url(#${sn})"/>
      <circle cx="808" cy="150" r="30" fill="#fff6d6" opacity=".14"/><circle cx="808" cy="150" r="17" fill="#fff6d6"/>${snow}
      <path d="M775 90 V294 M696 192 H854" stroke="#f1d9a2" stroke-width="9"/>
      <rect x="684" y="304" width="182" height="12" rx="3" fill="#f1d9a2"/><rect x="684" y="304" width="182" height="4" fill="#fff" opacity=".35"/>
      <path d="M0 40 Q115 180 230 40 T460 40 T690 40 T920 40" stroke="#0f4f30" stroke-width="30" fill="none" stroke-linecap="round"/>
      <path d="M0 40 Q115 180 230 40 T460 40 T690 40 T920 40" stroke="#2f9a62" stroke-width="12" fill="none" stroke-dasharray="3 12" stroke-linecap="round"/>
      <path d="M0 36 Q115 174 230 36 T460 36 T690 36 T920 36" stroke="#58c98a" stroke-opacity=".5" stroke-width="3" fill="none" stroke-dasharray="2 9" stroke-linecap="round"/>
      ${lights}
      ${[[40, 70], [270, 70], [500, 70], [730, 70]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#d62839"/><circle cx="${x + 9}" cy="${y + 3}" r="5" fill="#d62839"/><circle cx="${x - 1.4}" cy="${y - 1.4}" r="1.4" fill="#fff" opacity=".8"/>`).join('')}
      ${f.top}`,
      `${f.defs}${layerShadow(sh)}
       ${rg(glow, 0.5, 0.3, 0.8, [[0, '#ff6a6a', 0.22], [1, '#ff6a6a', 0]])}
       ${lg(sn, 0, 0, 0, 1, [[0, '#0a1440'], [1, '#2a3a8a']])}`);
  };

  const wallFireside = () => {
    const f1 = uid('fire'), f2 = uid('fire'), glow = uid('glow'), f = finish(0.24, 0.55), sh = uid('fsh'), mortar = uid('mt'), box = uid('bx'), fl = uid('fl');
    let bricks = '';
    for (let r = 0; r < 15; r++) for (let c = -1; c < 11; c++) {
      const x = c * 92 + (r % 2 ? 46 : 0), v = (r * 7 + c * 3) % 5;
      bricks += `<rect x="${x + 2}" y="${r * 40 + 2}" width="86" height="34" rx="3" fill="${['#8a4a36', '#7a3f2e', '#94523a', '#6e3626', '#84452f'][v]}"/><rect x="${x + 2}" y="${r * 40 + 2}" width="86" height="6" rx="3" fill="#fff" opacity=".07"/>`;
    }
    return WALL(`
      <rect width="920" height="560" fill="#3a1d14"/>${bricks}
      <rect width="920" height="560" fill="#000" opacity=".28"/>
      <rect width="920" height="560" fill="url(#${glow})"/>
      <g filter="url(#${sh})">
        <rect x="236" y="330" width="448" height="30" rx="5" fill="#7a4a2b"/><rect x="236" y="330" width="448" height="6" rx="3" fill="#fff" opacity=".22"/>
        <rect x="262" y="360" width="396" height="200" fill="#6e3d24"/>
        <rect x="262" y="360" width="396" height="200" fill="#000" opacity=".18"/></g>
      <path d="M312 560 V444 Q312 384 460 384 Q608 384 608 444 V560Z" fill="url(#${box})"/>
      <path d="M312 560 V444 Q312 384 460 384 Q608 384 608 444 V560Z" fill="none" stroke="#2a1208" stroke-width="10"/>
      <ellipse cx="460" cy="548" rx="132" ry="16" fill="#ffb54d" opacity=".5" filter="blur(6px)"/>
      <rect x="356" y="532" width="208" height="24" rx="12" fill="#3d2010"/><rect x="376" y="514" width="168" height="22" rx="11" fill="#5a3320"/><rect x="376" y="514" width="168" height="6" rx="3" fill="#ffb54d" opacity=".5"/>
      <path d="M382 540 Q356 480 404 450 Q404 486 428 478 Q414 424 458 392 Q466 438 494 446 Q490 416 520 408 Q538 456 552 490 Q576 520 542 540Z" fill="url(#${f1})"/>
      <path d="M418 540 Q410 496 446 470 Q452 500 474 504 Q490 484 510 500 Q530 522 506 540Z" fill="url(#${f2})"/>
      <path d="M440 540 Q438 514 458 500 Q466 520 478 522 Q490 520 484 540Z" fill="#fff3b0" opacity=".95"/>
      ${[[400, 430, 2], [520, 416, 2.4], [480, 380, 1.6], [430, 400, 1.6], [540, 440, 2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffd34d"/>`).join('')}
      <path d="M232 332 Q344 394 460 332 T688 332" stroke="#0f4f30" stroke-width="20" fill="none" stroke-linecap="round"/>
      <path d="M232 332 Q344 394 460 332 T688 332" stroke="#2f9a62" stroke-width="8" fill="none" stroke-linecap="round" stroke-dasharray="3 9"/>
      ${[[296, 360, '#ffd34d'], [376, 376, '#ff5a5a'], [544, 376, '#58c4ff'], [624, 360, '#ffd34d']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="13" fill="${c}" opacity=".25"/><circle cx="${x}" cy="${y}" r="6.5" fill="${c}"/><circle cx="${x - 2}" cy="${y - 2}" r="2" fill="#fff" opacity=".8"/>`).join('')}
      <g transform="translate(70 70)"><rect width="120" height="150" rx="4" fill="#5a3320"/><rect x="8" y="8" width="104" height="134" fill="#d9c7a4"/><rect x="8" y="8" width="104" height="134" fill="url(#${mortar})"/>
        <path d="M16 126 L44 84 L62 108 L78 80 L104 126Z" fill="#41618a"/><circle cx="86" cy="40" r="12" fill="#f3d57a"/><path d="M16 126 H104 V134 H16Z" fill="#6a8a5a"/></g>
      <g transform="translate(730 64)"><rect width="120" height="150" rx="4" fill="#5a3320"/><rect x="8" y="8" width="104" height="134" fill="#e8dcc0"/><rect x="8" y="8" width="104" height="134" fill="url(#${mortar})"/>
        <path d="M60 28 l9 26 h27 l-22 16 l8 26 l-22 -16 l-22 16 l8 -26 l-22 -16 h27z" fill="#b8222e"/></g>
      ${f.top}`,
      `${f.defs}${layerShadow(sh)}
       ${lg(f1, 0, 1, 0, 0, [[0, '#d8200f'], [0.55, '#ff7a1a'], [1, '#ffcf3d']])}
       ${lg(f2, 0, 1, 0, 0, [[0, '#ff8a1a'], [1, '#fff3b0']])}
       ${rg(glow, 0.5, 0.72, 0.62, [[0, '#ff9a3c', 0.6], [0.5, '#ff7a1a', 0.22], [1, '#ff7a1a', 0]])}
       ${lg(box, 0, 0, 0, 1, [[0, '#0a0402'], [1, '#2a0f06']])}
       ${lg(mortar, 0, 0, 0, 1, [[0, '#fff', 0.12], [1, '#000', 0.08]])}`);
  };

  const wallAurora = () => {
    const sky = uid('ns'), a1 = uid('a'), a2 = uid('a'), a3 = uid('a'), bl = uid('blur'), bl2 = uid('blur'), ls = uid('ls'), mt = uid('mt'), mt2 = uid('mt'), f = finish(0.18, 0.5);
    const rays = Array.from({ length: 34 }, (_, i) => {
      const x = 40 + i * 26 + ((i * 17) % 11), h = 120 + ((i * 53) % 150), o = 0.1 + ((i * 7) % 5) * 0.045;
      return `<rect x="${x}" y="${40 + Math.sin(i * 0.5) * 40}" width="${3 + (i % 3) * 2}" height="${h}" fill="url(#${a3})" opacity="${o}"/>`;
    }).join('');
    return WALL(`
      <rect width="920" height="560" fill="url(#${sky})"/>${stars()}
      <path d="M160 70 L230 98" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/><path d="M160 70 L120 56" stroke="#fff" stroke-width="1" opacity=".3"/>
      <g filter="url(#${bl})">
        <path d="M-20 250 Q120 70 290 190 T570 110 T940 200 V90 Q760 -20 560 20 T240 60 T-20 120Z" fill="url(#${a1})"/>
        <path d="M-20 310 Q160 170 340 270 T660 190 T940 280 V210 Q780 110 600 160 T300 190 T-20 230Z" fill="url(#${a2})" opacity=".85"/>
      </g>
      <g filter="url(#${bl2})">${rays}</g>
      <g filter="url(#${ls})"><path d="M0 436 L120 326 L210 400 L330 282 L450 410 L560 336 L690 420 L800 314 L920 400 V560 H0Z" fill="#0c2036"/></g>
      <path d="M330 282 L450 410 L400 400 L360 340Z M800 314 L920 400 L868 392 L836 350Z M120 326 L210 400 L168 394 L140 356Z M560 336 L690 420 L632 410 L596 372Z" fill="#2a4a6c"/>
      <path d="M330 282 L296 326 L330 312 L350 334 L366 316Z M800 314 L768 352 L800 342 L820 360 L836 346Z M120 326 L92 354 L120 346 L136 360Z M560 336 L534 368 L560 358 L578 372Z" fill="#dff0ff" opacity=".95"/>
      <g filter="url(#${ls})"><path d="M0 478 Q230 446 460 476 T920 466 V560 H0Z" fill="#d6e8f8"/></g>
      <path d="M0 500 Q230 474 460 500 T920 494" stroke="#fff" stroke-width="3" fill="none" opacity=".5"/>
      <path d="M0 524 Q300 504 600 524 T920 520 V560 H0Z" fill="#eef6fd"/>
      <ellipse cx="460" cy="500" rx="260" ry="14" fill="#7dffc3" opacity=".12"/>
      ${silPine(70, 506, 1.25, '#08262c')}${silPine(190, 512, 0.8, '#08262c')}${silPine(740, 506, 1, '#08262c')}${silPine(860, 512, 1.3, '#08262c')}
      ${sparkles([[300, 520, 5], [560, 530, 4], [800, 528, 6], [130, 540, 4]], '#fff')}
      ${f.top}`,
      `${f.defs}${layerShadow(ls)}
       ${lg(sky, 0, 0, 0, 1, [[0, '#030820'], [0.55, '#0a2a4a'], [1, '#17657a']])}
       ${lg(a1, 0, 0, 0, 1, [[0, '#3dffa0', 0], [0.5, '#3dffa0', 0.9], [1, '#5ab8ff', 0.1]])}
       ${lg(a2, 0, 0, 0, 1, [[0, '#ff6ad5', 0], [0.5, '#b96bff', 0.75], [1, '#5ab8ff', 0]])}
       ${lg(a3, 0, 0, 0, 1, [[0, '#8dffd0', 0], [0.5, '#8dffd0', 1], [1, '#8dffd0', 0]])}
       <filter id="${bl}"><feGaussianBlur stdDeviation="16"/></filter><filter id="${bl2}"><feGaussianBlur stdDeviation="2.4"/></filter>`);
  };

  const wallGinger = () => {
    const dots = uid('dots'), stripe = uid('str'), ls = uid('ls'), f = finish(0.14, 0.28), sky = uid('gsk'), sn = uid('gsn');
    const bunting = Array.from({ length: 10 }, (_, i) => {
      const x = 30 + i * 100, c = ['#e84a8a', '#4cc9f0', '#ffd34d', '#7bd88f', '#b78bff'][i % 5];
      const y = (t) => 52 + 46 * Math.sin(t * Math.PI);
      const x2 = x + 56;
      return `<polygon points="${x},${y(i / 9.6)} ${x2},${y((i + 0.6) / 9.6)} ${x + 28},${y((i + 0.3) / 9.6) + 58}" fill="${c}"/><polygon points="${x},${y(i / 9.6)} ${x + 28},${y((i + 0.3) / 9.6) + 58} ${x + 14},${y((i + 0.15) / 9.6) + 26}" fill="#000" opacity=".1"/>`;
    }).join('');
    const gumTree = (x, y, s, c, l) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-4" y="-30" width="8" height="34" fill="#a8602f"/><ellipse cx="0" cy="-58" rx="34" ry="42" fill="${c}"/><ellipse cx="-11" cy="-72" rx="10" ry="14" fill="${l}" opacity=".6"/>${[[-14, -50], [10, -64], [14, -42], [-4, -76], [-20, -68]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="3.4" fill="#fff" opacity=".85"/>`).join('')}</g>`;
    return WALL(`
      <rect width="920" height="560" fill="url(#${sky})"/><rect width="920" height="560" fill="url(#${dots})"/>
      <g filter="url(#${ls})"><path d="M0 360 Q200 300 420 350 T920 330 V560 H0Z" fill="#f7b6cf"/></g>
      ${gumTree(130, 392, 1.25, '#7bd88f', '#c8f5d2')}${gumTree(330, 380, 0.9, '#4cc9f0', '#bdeeff')}${gumTree(560, 384, 1.05, '#ffd34d', '#fff0a8')}${gumTree(790, 388, 1.3, '#b78bff', '#e1d0ff')}
      <g filter="url(#${ls})"><path d="M0 430 Q240 388 480 424 T920 414 V560 H0Z" fill="#fbd3e1"/></g>
      <path d="M20 40 Q460 120 900 40" stroke="#8f4e26" stroke-width="3" fill="none"/>${bunting}
      <path d="M0 0 H920 V34 q-20 30 -40 0 q-20 44 -42 0 q-18 24 -40 0 q-20 52 -44 0 q-22 30 -44 0 q-18 40 -42 0 q-22 26 -44 0 q-20 48 -44 0 q-22 32 -44 0 q-20 42 -42 0 q-22 24 -44 0 q-20 46 -44 0 q-20 28 -44 0 q-20 38 -44 0 q-20 28 -40 0Z" fill="url(#${sn})"/>
      <g filter="url(#${ls})"><rect y="468" width="920" height="92" fill="url(#${stripe})"/></g><rect y="458" width="920" height="14" fill="#fff"/><rect y="458" width="920" height="4" fill="#000" opacity=".06"/>
      <g transform="translate(70 238) scale(1.25)">${inner(lollipop('#e84a8a'))}</g>
      <g transform="translate(776 262) scale(1.1)">${inner(lollipop('#4cc9f0'))}</g>
      ${sparkles([[250, 250, 7], [640, 230, 6], [420, 290, 5], [860, 200, 6]], '#fff')}
      ${f.top}`,
      `${f.defs}${layerShadow(ls)}
       ${lg(sky, 0, 0, 0, 1, [[0, '#fff0f6'], [1, '#fcd5e4']])}
       ${lg(sn, 0, 0, 0, 1, [[0, '#ffffff'], [1, '#e8eefa']])}
       <pattern id="${dots}" width="46" height="46" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="4.5" fill="#f9c2d2" opacity=".6"/><circle cx="35" cy="35" r="4.5" fill="#fff" opacity=".8"/></pattern>
       <pattern id="${stripe}" width="44" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="22" height="44" fill="#fff"/><rect x="22" width="22" height="44" fill="#e84a8a"/></pattern>`);
  };

  /* a flat night-time cabin picture: the keepsake image, and the fallback when a device can't do WebGL */
  const wallCabin = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="cbsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#080c2a"/><stop offset=".6" stop-color="#1f2b6a"/><stop offset="1" stop-color="#5a4f99"/></linearGradient>
    <radialGradient id="cbglow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient></defs>
    <rect width="920" height="560" fill="url(#cbsky)"/>
    ${Array.from({ length: 46 }, (_, i) => `<circle cx="${(i * 197) % 920}" cy="${(i * 83) % 300}" r="${1 + (i % 3) * 0.6}" fill="#fff" opacity=".${5 + (i % 5)}"/>`).join('')}
    <circle cx="760" cy="110" r="34" fill="#fff6d8"/>
    <ellipse cx="460" cy="520" rx="520" ry="150" fill="#eef3ff"/>
    ${[[110, 400, 1.1], [220, 430, .8], [720, 410, 1], [830, 440, .85], [620, 440, .7], [320, 450, .6]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})"><rect x="-8" y="0" width="16" height="30" fill="#5b3a26"/><path d="M0 -150 L-55 -10 L55 -10Z" fill="#1c5a46"/><path d="M0 -150 L-30 -85 L30 -85Z" fill="#f6f9ff"/><path d="M0 -100 L-70 30 L70 30Z" fill="#256e52" opacity=".95"/><path d="M0 -100 L-36 -40 L36 -40Z" fill="#f6f9ff"/></g>`).join('')}
    <rect x="330" y="320" width="260" height="140" fill="#8a5535"/>
    <path d="M310 322 L460 235 L610 322Z" fill="#4a2c24"/><path d="M300 326 L460 232 L620 326 L600 326 L460 248 L320 326Z" fill="#f2f6ff"/>
    <rect x="530" y="250" width="34" height="60" fill="#767c8c"/>
    <rect x="365" y="360" width="58" height="48" rx="3" fill="#ffc15e"/><rect x="497" y="360" width="58" height="48" rx="3" fill="#ffc15e"/>
    <circle cx="394" cy="384" r="70" fill="url(#cbglow)" opacity=".5"/><circle cx="526" cy="384" r="70" fill="url(#cbglow)" opacity=".5"/>
    <rect x="440" y="380" width="42" height="80" rx="3" fill="#7a1f2b"/>
    <g transform="translate(250 440)"><rect x="-6" y="0" width="12" height="20" fill="#5b3a26"/><path d="M0 -110 L-50 5 L50 5Z" fill="#1f7a52"/><circle cx="-10" cy="-30" r="5" fill="#ff4d5a"/><circle cx="14" cy="-55" r="5" fill="#ffc94d"/><circle cx="-4" cy="-80" r="5" fill="#4dd7ff"/><path d="M0 -122 l5 10 h-10z" fill="#ffe27a"/></g>
    <g transform="translate(690 470)"><circle cy="-25" r="40" fill="#fff"/><circle cy="-80" r="29" fill="#fff"/><circle cy="-120" r="20" fill="#fff"/><rect x="-22" y="-150" width="44" height="22" fill="#16161c"/><rect x="-32" y="-130" width="64" height="6" fill="#16161c"/><path d="M0 -118 l26 4 l-26 4z" fill="#ff7a1a"/><rect x="-24" y="-102" width="48" height="9" fill="#d43a46"/></g>
  </svg>`;

  const wallBirthday = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="bdsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b081c"/><stop offset=".6" stop-color="#221436"/><stop offset="1" stop-color="#48291d"/></linearGradient>
    <radialGradient id="bdglow"><stop offset="0" stop-color="#ffd66e" stop-opacity=".6"/><stop offset="1" stop-color="#ffd66e" stop-opacity="0"/></radialGradient></defs>
    <rect width="920" height="560" fill="url(#bdsky)"/>
    <circle cx="460" cy="280" r="240" fill="url(#bdglow)"/>
    <g fill="#ffe29a" opacity=".8"><circle cx="160" cy="140" r="4"/><circle cx="740" cy="130" r="5"/><circle cx="290" cy="230" r="3"/><circle cx="640" cy="220" r="4"/></g>
  </svg>`;
  const wallGoodLuck = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="glsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#072416"/><stop offset=".6" stop-color="#12442a"/><stop offset="1" stop-color="#24643c"/></linearGradient>
    <radialGradient id="glglow"><stop offset="0" stop-color="#ffe47a" stop-opacity=".55"/><stop offset="1" stop-color="#ffe47a" stop-opacity="0"/></radialGradient></defs>
    <rect width="920" height="560" fill="url(#glsky)"/>
    <circle cx="460" cy="280" r="240" fill="url(#glglow)"/>
  </svg>`;
  const wallSkyLantern = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="slsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070d20"/><stop offset=".62" stop-color="#142246"/><stop offset="1" stop-color="#0a1226"/></linearGradient>
    <radialGradient id="slglow"><stop offset="0" stop-color="#ffc96e" stop-opacity=".68"/><stop offset="1" stop-color="#ffc96e" stop-opacity="0"/></radialGradient></defs>
    <rect width="920" height="560" fill="url(#slsky)"/>
    <circle cx="460" cy="280" r="220" fill="url(#slglow)"/>
  </svg>`;
  const wallBattleship = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="bsbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#071923"/><stop offset="1" stop-color="#0f2c3a"/></linearGradient></defs>
    <rect width="920" height="560" fill="url(#bsbg)"/>
    <g transform="translate(275 95)">
      ${Array.from({ length: 49 }, (_, i) => {
        const r = (i / 7) | 0, c = i % 7;
        const fill = (r === 2 && c === 3) || (r === 2 && c === 4) ? '#b82937' : (r === 4 && c === 1) ? '#204a5c' : '#0b2532';
        return `<rect x="${c * 52}" y="${r * 52}" width="48" height="48" rx="6" fill="${fill}" stroke="#3e8e9e" stroke-opacity=".45" stroke-width="2"/>`;
      }).join('')}
      <rect x="-6" y="-6" width="372" height="372" rx="12" fill="none" stroke="#7dffc3" stroke-opacity=".5" stroke-width="4"/>
    </g>
    <text x="460" y="295" text-anchor="middle" font-size="92" fill="#ffd76b" opacity=".9">⚓</text>
  </svg>`;
  const wallDraughts = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="drbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d1715"/><stop offset="1" stop-color="#1f1712"/></linearGradient></defs>
    <rect width="920" height="560" fill="url(#drbg)"/>
    <g transform="translate(270 90)">
      ${Array.from({ length: 64 }, (_, i) => {
        const r = (i / 8) | 0, c = i % 8;
        const dark = (r + c) % 2 === 1;
        const sq = `<rect x="${c * 47.5}" y="${r * 47.5}" width="47.5" height="47.5" fill="${dark ? '#2b3e35' : '#e8dcc4'}"/>`;
        if (!dark) return sq;
        if (r <= 1) return sq + `<circle cx="${c * 47.5 + 23.75}" cy="${r * 47.5 + 23.75}" r="16" fill="#d93845" stroke="#ff9ca4" stroke-width="2"/>`;
        if (r >= 6) return sq + `<circle cx="${c * 47.5 + 23.75}" cy="${r * 47.5 + 23.75}" r="16" fill="#f0c14b" stroke="#fff0b3" stroke-width="2"/>`;
        return sq;
      }).join('')}
      <rect width="380" height="380" rx="8" fill="none" stroke="#ffd76b" stroke-opacity=".62" stroke-width="5"/>
    </g>
  </svg>`;
  const wallHangman = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="hmbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#121024"/><stop offset="1" stop-color="#282346"/></linearGradient></defs>
    <rect width="920" height="560" fill="url(#hmbg)"/>
    <g stroke="#ffd76b" stroke-opacity=".75" stroke-width="7" stroke-linecap="round" fill="none">
      <line x1="250" y1="445" x2="430" y2="445"/>
      <line x1="305" y1="445" x2="305" y2="230"/>
      <line x1="305" y1="230" x2="410" y2="230"/>
      <line x1="410" y1="230" x2="410" y2="262"/>
    </g>
    <g stroke="#fff5dd" stroke-width="5" stroke-linecap="round" fill="none" opacity=".9">
      <circle cx="410" cy="285" r="22"/>
      <line x1="410" y1="307" x2="410" y2="372"/>
      <line x1="410" y1="325" x2="378" y2="356"/>
      <line x1="410" y1="325" x2="442" y2="356"/>
      <line x1="410" y1="372" x2="386" y2="416"/>
      <line x1="410" y1="372" x2="434" y2="416"/>
    </g>
    <g transform="translate(495 360)">
      ${['W', '_', 'R', 'D', '_'].map((ch, i) => `
        <rect x="${i * 48}" y="0" width="38" height="48" rx="6" fill="rgba(255,255,255,.06)" stroke="#ffd76b" stroke-opacity=".45" stroke-width="2"/>
        <text x="${i * 48 + 19}" y="33" text-anchor="middle" font-size="26" font-weight="800" fill="#ffd76b">${ch === '_' ? '' : ch}</text>
      `).join('')}
    </g>
  </svg>`;
  const wallDots = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="dtbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#09181c"/><stop offset="1" stop-color="#143238"/></linearGradient></defs>
    <rect width="920" height="560" fill="url(#dtbg)"/>
    <g transform="translate(300 220)">
      <rect x="8" y="8" width="64" height="64" rx="10" fill="rgba(255,216,107,.24)"/>
      <rect x="88" y="8" width="64" height="64" rx="10" fill="rgba(98,224,196,.22)"/>
      <rect x="168" y="88" width="64" height="64" rx="10" fill="rgba(255,216,107,.24)"/>
      <rect x="88" y="168" width="64" height="64" rx="10" fill="rgba(98,224,196,.22)"/>
      <g stroke-linecap="round" stroke-width="7">
        <line x1="0" y1="0" x2="80" y2="0" stroke="#ffd86b"/>
        <line x1="80" y1="0" x2="160" y2="0" stroke="#62e0c4"/>
        <line x1="160" y1="0" x2="240" y2="0" stroke="rgba(255,255,255,.16)" stroke-dasharray="5 9" stroke-width="4"/>
        <line x1="240" y1="0" x2="320" y2="0" stroke="#ffd86b"/>
        <line x1="0" y1="80" x2="80" y2="80" stroke="#ffd86b"/>
        <line x1="80" y1="80" x2="160" y2="80" stroke="#62e0c4"/>
        <line x1="160" y1="80" x2="240" y2="80" stroke="#ffd86b"/>
        <line x1="240" y1="80" x2="320" y2="80" stroke="rgba(255,255,255,.16)" stroke-dasharray="5 9" stroke-width="4"/>
        <line x1="80" y1="160" x2="160" y2="160" stroke="#62e0c4"/>
        <line x1="160" y1="160" x2="240" y2="160" stroke="#ffd86b"/>
        <line x1="80" y1="240" x2="160" y2="240" stroke="#62e0c4"/>
        <line x1="0" y1="0" x2="0" y2="80" stroke="#ffd86b"/>
        <line x1="80" y1="0" x2="80" y2="80" stroke="#62e0c4"/>
        <line x1="160" y1="0" x2="160" y2="80" stroke="#62e0c4"/>
        <line x1="160" y1="80" x2="160" y2="160" stroke="#ffd86b"/>
        <line x1="240" y1="80" x2="240" y2="160" stroke="#ffd86b"/>
        <line x1="80" y1="160" x2="80" y2="240" stroke="#62e0c4"/>
        <line x1="160" y1="160" x2="160" y2="240" stroke="#62e0c4"/>
        <line x1="320" y1="0" x2="320" y2="80" stroke="#ffd86b"/>
      </g>
      ${Array.from({ length: 20 }, (_, i) => {
        const r = (i / 5) | 0, c = i % 5;
        return `<circle cx="${c * 80}" cy="${r * 80}" r="7.5" fill="#fff6df"/>`;
      }).join('')}
    </g>
  </svg>`;
  const wallKidsInvite = () => `<img src="/static/img/kids-birthday-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center;display:block">`;
  const wallMilestoneInvite = () => `<img src="/static/img/milestone-birthday-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center;display:block">`;
  const wallBabyShowerInvite = () => `<img src="/static/img/baby-shower-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center;display:block">`;
  const wallEngagementInvite = () => `<img src="/static/img/engagement-party-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center;display:block">`;
  const wallChristmasDrinksInvite = () => `<img src="/static/img/christmas-drinks-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center;display:block">`;
  const wallCyclingInvite = () => `<img src="/static/img/cycling-invite-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center 60%;display:block">`;
  const wallAnniversary = () => `<img src="/static/img/anniversary-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallSorry = () => `<img src="/static/img/sorry-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallCatTreeXmas = () => `<img src="/static/img/cat-tree-xmas-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center 68%;display:block">`;
  const wallReindeerDogXmas = () => `<img src="/static/img/reindeer-dog-xmas-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center 58%;display:block">`;
  const wallOurPupsXmas = () => `<img src="/static/img/our-pups-xmas-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center 66%;display:block">`;
  const wallCustomPhoto = () => `<img src="/static/img/og-custom-photo.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallBdayCandles = () => `<img src="/static/img/bday-candles-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallBdaySpace = () => `<img src="/static/img/bday-space-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallBdayUnicorn = () => `<img src="/static/img/bday-unicorn-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallBdayDog = () => `<img src="/static/img/bday-dog-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center 60%;display:block">`;
  const wallBdayDino = () => `<img src="/static/img/bday-dino-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center 60%;display:block">`;
  const wallBdayFootball = () => `<img src="/static/img/bday-football-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallBdayFairy = () => `<img src="/static/img/bday-fairy-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallBdayFizz = () => `<img src="/static/img/bday-fizz-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallNyeChampagne = () => `<img src="/static/img/nye-champagne-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallNyeSurvival = () => `<img src="/static/img/nye-survival-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallNyeDog = () => `<img src="/static/img/nye-dog-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center 60%;display:block">`;
  const wallNyeFortune = () => `<img src="/static/img/nye-fortune-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallNyeCountdown = () => `<img src="/static/img/nye-countdown-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallNyeBedBy10 = () => `<img src="/static/img/nye-bed-by-10-bg.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallNyeScratch = () => `<img src="/static/img/og-nye-scratch.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallNyeTimes = () => `<img src="/static/img/og-nye-times.jpg" alt="" style="width:100%;height:100%;object-fit:cover;object-position:center center;display:block">`;
  const wallCraic = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="crbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#07262b"/><stop offset="1" stop-color="#0e4a52"/></linearGradient></defs>
    <rect width="920" height="560" fill="url(#crbg)"/>
    <g stroke="#7dffc3" stroke-opacity=".14" stroke-width="2" fill="none">
      ${[120, 200, 280, 360].map((r) => `<circle cx="460" cy="360" r="${r}"/>`).join('')}
      <line x1="0" y1="360" x2="920" y2="360"/>
      <line x1="460" y1="0" x2="460" y2="560"/>
    </g>
    <path d="M415 245 C445 232 495 236 518 265 C532 285 524 316 534 345 C544 378 525 420 502 452 C478 476 432 482 396 468 C374 456 364 432 372 406 C380 382 368 352 382 325 C394 300 392 260 415 245 Z" fill="#1b6b59" stroke="#ffd76b" stroke-opacity=".68" stroke-width="4"/>
    <g fill="#ffd76b">
      <circle cx="478" cy="336" r="10"/><circle cx="478" cy="336" r="18" fill="#ffd76b" opacity=".25"/>
      <circle cx="418" cy="396" r="8"/><circle cx="418" cy="396" r="15" fill="#ffd76b" opacity=".22"/>
      <circle cx="456" cy="282" r="8"/><circle cx="456" cy="282" r="15" fill="#ffd76b" opacity=".22"/>
    </g>
    <text x="460" y="518" text-anchor="middle" font-size="22" font-weight="700" fill="#ffd76b" opacity=".88" letter-spacing="4">CRAIC THE MAP</text>
  </svg>`;
  const wallConnect4 = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="c4bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d1715"/><stop offset="1" stop-color="#1f1712"/></linearGradient></defs>
    <rect width="920" height="560" fill="url(#c4bg)"/>
    <rect x="210" y="100" width="500" height="410" rx="22" fill="#17385e" stroke="#ffd76b" stroke-opacity=".62" stroke-width="5"/>
    ${Array.from({ length: 42 }, (_, i) => {
      const r = (i / 7) | 0, c = i % 7;
      const cx = 258 + c * 67, cy = 148 + r * 62;
      const fill = (r === 5 && c === 2) || (r === 4 && c === 3) || (r === 5 && c === 3) || (r === 3 && c === 4) ? '#ffd34d'
        : (r === 5 && c === 4) || (r === 4 && c === 4) || (r === 5 && c === 1) ? '#e84855' : '#0b1422';
      return `<circle cx="${cx}" cy="${cy}" r="23" fill="${fill}"/>`;
    }).join('')}
  </svg>`;
  const wallChess = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="chbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d1715"/><stop offset=".5" stop-color="#172420"/><stop offset="1" stop-color="#1f1712"/></linearGradient>
    <radialGradient id="chgl" cx="50%" cy="18%" r="65%"><stop offset="0" stop-color="#ffd76b" stop-opacity=".24"/><stop offset="1" stop-color="#ffd76b" stop-opacity="0"/></radialGradient></defs>
    <rect width="920" height="560" fill="url(#chbg)"/>
    <rect width="920" height="560" fill="url(#chgl)"/>
    <g transform="translate(270 110)">
      ${Array.from({ length: 64 }, (_, i) => {
        const r = (i / 8) | 0, c = i % 8;
        return `<rect x="${c * 47.5}" y="${r * 47.5}" width="47.5" height="47.5" fill="${(r + c) % 2 === 0 ? '#ead9bc' : '#6f4c34'}"/>`;
      }).join('')}
      <rect width="380" height="380" rx="8" fill="none" stroke="#ffd76b" stroke-opacity=".68" stroke-width="5"/>
    </g>
    <text x="460" y="340" text-anchor="middle" font-size="140" fill="#ffd76b" opacity=".92" font-family="Georgia, serif">♞</text>
  </svg>`;
  const wallTicTacToe = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="ttbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d1715"/><stop offset=".5" stop-color="#172420"/><stop offset="1" stop-color="#1f1712"/></linearGradient>
    <radialGradient id="ttgl" cx="50%" cy="22%" r="62%"><stop offset="0" stop-color="#ffd76b" stop-opacity=".22"/><stop offset="1" stop-color="#ffd76b" stop-opacity="0"/></radialGradient></defs>
    <rect width="920" height="560" fill="url(#ttbg)"/>
    <rect width="920" height="560" fill="url(#ttgl)"/>
    <g stroke="#ffd76b" stroke-opacity=".6" stroke-width="9" stroke-linecap="round">
      <line x1="395" y1="125" x2="395" y2="455"/><line x1="525" y1="125" x2="525" y2="455"/>
      <line x1="265" y1="235" x2="655" y2="235"/><line x1="265" y1="345" x2="655" y2="345"/>
    </g>
    <g stroke="#ffd76b" stroke-width="14" stroke-linecap="round" fill="none">
      <line x1="428" y1="260" x2="492" y2="320"/><line x1="492" y1="260" x2="428" y2="320"/>
    </g>
    <circle cx="330" cy="180" r="34" stroke="#7dffc3" stroke-width="14" fill="none"/>
  </svg>`;
  const wallTurnThePage = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="tpsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#120c18"/><stop offset=".55" stop-color="#4c2c16"/><stop offset="1" stop-color="#d89d48"/></linearGradient>
    <radialGradient id="tpglow"><stop offset="0" stop-color="#ffe6a2" stop-opacity=".65"/><stop offset="1" stop-color="#ffe6a2" stop-opacity="0"/></radialGradient></defs>
    <rect width="920" height="560" fill="url(#tpsky)"/>
    <circle cx="460" cy="340" r="240" fill="url(#tpglow)"/>
  </svg>`;
  const wallCongratulations = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="cgsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#060c18"/><stop offset=".6" stop-color="#111d36"/><stop offset="1" stop-color="#282018"/></linearGradient>
    <radialGradient id="cgglow"><stop offset="0" stop-color="#ffd86e" stop-opacity=".55"/><stop offset="1" stop-color="#ffd86e" stop-opacity="0"/></radialGradient></defs>
    <rect width="920" height="560" fill="url(#cgsky)"/>
    <circle cx="460" cy="290" r="240" fill="url(#cgglow)"/>
    <g fill="#ffe29a" opacity=".7"><circle cx="180" cy="140" r="4"/><circle cx="720" cy="120" r="5"/><circle cx="310" cy="220" r="3"/><circle cx="620" cy="240" r="4"/><circle cx="460" cy="120" r="6"/></g>
    <path d="M400 440 L435 280 L452 280 L422 440 Z M520 440 L485 280 L468 280 L498 440 Z" fill="#ffd97a" opacity=".75"/>
  </svg>`;
  const wallNewYear = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="nysky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04071a"/><stop offset=".6" stop-color="#0d1b46"/><stop offset="1" stop-color="#4a3478"/></linearGradient>
    <radialGradient id="nyglow"><stop offset="0" stop-color="#ffd66e" stop-opacity=".55"/><stop offset="1" stop-color="#ffd66e" stop-opacity="0"/></radialGradient>
    <linearGradient id="nyrim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b0"/><stop offset=".5" stop-color="#d9a93d"/><stop offset="1" stop-color="#8a6218"/></linearGradient></defs>
    <rect width="920" height="560" fill="url(#nysky)"/>
    <circle cx="460" cy="270" r="230" fill="url(#nyglow)"/>
    <g fill="#e8ffff" opacity=".8"><circle cx="120" cy="80" r="2"/><circle cx="300" cy="140" r="2"/><circle cx="700" cy="90" r="2"/><circle cx="820" cy="200" r="2"/><circle cx="560" cy="60" r="2"/></g>
    <g fill="#0a0e28"><rect x="40" y="400" width="70" height="160"/><rect x="130" y="360" width="90" height="200"/><rect x="250" y="420" width="60" height="140"/><rect x="620" y="380" width="80" height="180"/><rect x="720" y="340" width="100" height="220"/><rect x="840" y="410" width="80" height="150"/></g>
    <circle cx="460" cy="270" r="150" fill="url(#nyrim)"/><circle cx="460" cy="270" r="128" fill="#0d1838"/>
    <g stroke="#f3d98a" stroke-width="4"><path d="M460 160 V185 M460 355 V380 M350 270 H375 M545 270 H570"/></g>
    <path d="M460 270 V185" stroke="#f6dc8a" stroke-width="7" stroke-linecap="round"/><path d="M460 270 L460 215" stroke="#e6bd55" stroke-width="10" stroke-linecap="round"/><circle cx="460" cy="270" r="9" fill="#c89a30"/>
    <g fill="#ffd66e"><circle cx="250" cy="150" r="5"/><circle cx="215" cy="175" r="3"/><circle cx="280" cy="180" r="3"/><circle cx="680" cy="130" r="5"/><circle cx="715" cy="155" r="3"/><circle cx="650" cy="160" r="3"/></g>
  </svg>`;
  const wallThankYou = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="tysky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050a22"/><stop offset=".55" stop-color="#10285a"/><stop offset="1" stop-color="#2f6b74"/></linearGradient>
    <radialGradient id="tyglow"><stop offset="0" stop-color="#d8ff82" stop-opacity=".8"/><stop offset="1" stop-color="#78d230" stop-opacity="0"/></radialGradient></defs>
    <rect width="920" height="560" fill="url(#tysky)"/>
    <circle cx="790" cy="80" r="26" fill="#f3f6ff"/>
    <path d="M0 370 Q230 320 460 365 T920 350 V560 H0Z" fill="#0b2447"/>
    <path d="M0 420 Q230 390 460 415 T920 405 V560 H0Z" fill="#0a2a3a"/>
    <circle cx="460" cy="330" r="150" fill="url(#tyglow)"/>
    <path d="M410 250 H510 V268 Q540 292 540 330 V420 Q540 432 528 432 H392 Q380 432 380 420 V330 Q380 292 410 268Z" fill="#cfe8ff" fill-opacity=".22" stroke="#d7f0ff" stroke-opacity=".6" stroke-width="3"/>
    <rect x="404" y="236" width="112" height="16" rx="4" fill="#d0a84c"/>
    <ellipse cx="460" cy="440" rx="95" ry="16" fill="#8f6a44"/>
    <g fill="#e8ff9a"><circle cx="430" cy="350" r="4"/><circle cx="480" cy="320" r="4"/><circle cx="455" cy="385" r="4"/><circle cx="500" cy="365" r="3"/><circle cx="420" cy="310" r="3"/><circle cx="470" cy="290" r="3"/><circle cx="300" cy="200" r="3"/><circle cx="640" cy="240" r="3"/></g>
  </svg>`;
  const wallHomeStretch = () => `<svg viewBox="0 0 920 560" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="hssky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f68b4"/><stop offset=".55" stop-color="#f1a98e"/><stop offset="1" stop-color="#ffdca4"/></linearGradient>
    <radialGradient id="hsglow"><stop offset="0" stop-color="#fff0c0" stop-opacity=".95"/><stop offset="1" stop-color="#ffc888" stop-opacity="0"/></radialGradient></defs>
    <rect width="920" height="560" fill="url(#hssky)"/>
    <circle cx="560" cy="330" r="230" fill="url(#hsglow)"/><circle cx="560" cy="340" r="52" fill="#fff4d2"/>
    <path d="M0 360 L90 250 L170 330 L270 220 L370 330 L470 260 L560 340 L650 240 L760 330 L840 250 L920 330 V400 H0Z" fill="#8e92c6"/>
    <path d="M0 400 Q230 340 460 390 T920 380 V560 H0Z" fill="#fff5e8"/>
    <path d="M150 560 C330 500 700 520 660 468 C620 430 300 450 400 420 C470 400 520 410 560 414" fill="none" stroke="#fffdf6" stroke-width="34" stroke-linecap="round"/>
    <path d="M150 560 C330 500 700 520 660 468 C620 430 300 450 400 420 C470 400 520 410 560 414" fill="none" stroke="#d8b9a8" stroke-opacity=".35" stroke-width="42" stroke-linecap="round" transform="translate(0 2)" opacity=".0"/>
    <g transform="translate(560 414)"><rect x="-44" y="-96" width="14" height="96" fill="#fff"/><rect x="30" y="-96" width="14" height="96" fill="#fff"/>
    <path d="M-44 -20 L-30 -34 M-44 -50 L-30 -64 M30 -20 L44 -34 M30 -50 L44 -64" stroke="#d62839" stroke-width="7"/>
    <rect x="-56" y="-118" width="112" height="26" rx="5" fill="#1f6f4a" stroke="#ffd166" stroke-width="3"/><rect x="-56" y="-96" width="112" height="6" fill="#222436"/></g>
    <g transform="translate(790 392)"><rect x="-50" y="-58" width="100" height="58" fill="#7a4a2e"/><path d="M-58 -56 L0 -104 L58 -56Z" fill="#3a2430"/><path d="M-62 -54 L0 -108 L62 -54 L52 -54 L0 -96 L-52 -54Z" fill="#f5f8ff"/><rect x="-10" y="-38" width="20" height="38" fill="#7a1f2b"/><rect x="-38" y="-44" width="16" height="16" fill="#ffc15e"/><rect x="22" y="-44" width="16" height="16" fill="#ffc15e"/></g>
    ${[[110, 470, 1.2], [200, 500, 1], [860, 480, 1.1], [700, 510, 1], [60, 420, .7]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})"><rect x="-5" y="-4" width="10" height="16" fill="#4a3326"/><path d="M0 -70 L-30 -4 L30 -4Z" fill="#2f7a5a"/><path d="M0 -70 L-9 -48 Q0 -44 10 -48Z" fill="#fff"/></g>`).join('')}
  </svg>`;

  /* ---------- the designs ---------- */
  YLT.templates = {
    'candle': {
      name: 'Christmas Candle', emoji: '🕯️', candle: true,
      wall: wallFireside,
      palette: { ink: '#fff5e4', panel: 'rgba(20,10,8,.74)', accent: '#ffd97a', floorA: '#3d1c12', floorB: '#6a3320', wrap: '#9e1924', ribbon: '#ffd97a', page: '#1c0b0d', glow: 'rgba(255,186,88,.42)' },
      props: { hero: { art: candle, w: 12, h: 28 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine(), w: 15, h: 23 }, front: [], front2: [] },
    },
    'cracker': {
      name: 'Christmas Cracker', emoji: '🧨', cracker: true,
      wall: wallCabin,
      palette: { ink: '#f4f8ff', panel: 'rgba(12,26,56,.62)', accent: '#ffd36b', floorA: '#dce8f6', floorB: '#ffffff', wrap: '#9e1b26', ribbon: '#f4d27a', page: '#142a52', glow: 'rgba(255,220,140,.32)' },
      props: { hero: { art: gifts, w: 22, h: 18 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine('#1b5e4a', '#35a07e'), w: 15, h: 23 }, front: [], front2: [] },
    },
    'frost': {
      name: 'Frosty Window', emoji: '❄️', frost: true,
      wall: wallFireside,
      palette: { ink: '#fff4e4', panel: 'rgba(22,11,8,.7)', accent: '#ffd570', floorA: '#4a2a17', floorB: '#7a4a2b', wrap: '#4a7bb0', ribbon: '#e8f3ff', page: '#26140d', glow: 'rgba(255,175,85,.38)' },
      props: { hero: { art: mantel, w: 28, h: 25 }, left: { art: candle, w: 9, h: 23 }, right: { art: candle, w: 9, h: 20 }, front: [], front2: [] },
    },
    'snow-globe': {
      name: 'Snow Globe', emoji: '🔮', snowGlobe: true,
      wall: wallCabin,
      palette: { ink: '#f2f7ff', panel: 'rgba(9,18,36,.80)', accent: '#ffd76b', floorA: '#142648', floorB: '#070e22', wrap: '#1b365d', ribbon: '#e4eefc', page: '#091326', glow: 'rgba(204,232,255,.42)' },
      props: { hero: { art: snowman, w: 22, h: 34 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine(), w: 15, h: 23 }, front: [], front2: [] },
    },
    'sparkler': {
      name: 'Sparkler Sky', emoji: '✨', sparkler: true,
      wall: wallAurora,
      palette: { ink: '#f4f8ff', panel: 'rgba(6,12,30,.74)', accent: '#ffd56e', floorA: '#0d1a38', floorB: '#1c2f5c', wrap: '#0b183a', ribbon: '#ffd56e', page: '#050b1f', glow: 'rgba(255,213,110,.35)' },
      props: { hero: { art: tree, w: 24, h: 36 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine(), w: 15, h: 23 }, front: [], front2: [] },
    },
    'cabin-3d': {
      name: '3D Cabin', emoji: '🏔️', gl: true,
      wall: wallCabin,
      palette: { ink: '#f4f7ff', panel: 'rgba(6,10,40,.52)', accent: '#ffd36b', floorA: '#c9d8f2', floorB: '#ffffff', wrap: '#7a1f2b', ribbon: '#f4d27a', page: '#0a1040', glow: 'rgba(255,200,120,.3)' },
      props: { hero: { art: snowman, w: 22, h: 34 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine('#1b5e4a', '#35a07e'), w: 15, h: 23 }, front: [{ art: gifts, w: 18, h: 14, x: 90 }], front2: [{ art: () => pine(), w: 8, h: 12, x: 9 }] },
    },
    'snowy-village': {
      name: 'Snowy Village', emoji: '🏘️',
      wall: wallVillage,
      palette: { ink: '#ffffff', panel: 'rgba(8,16,52,.5)', accent: '#ffd36b', floorA: '#c9d8f2', floorB: '#ffffff', wrap: '#b3202f', ribbon: '#f4d27a', page: '#0a1646', glow: 'rgba(255,214,140,.35)' },
      props: { hero: { art: snowman, w: 22, h: 34 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine('#1b5e4a', '#35a07e'), w: 15, h: 23 }, front: [{ art: gifts, w: 18, h: 14, x: 90 }], front2: [{ art: () => pine(), w: 8, h: 12, x: 9 }] },
    },
    'christmas-tree': {
      name: 'Tree & Presents', emoji: '🎄',
      wall: wallTree,
      palette: { ink: '#fff8ea', panel: 'rgba(60,8,18,.5)', accent: '#ffd34d', floorA: '#6e1a26', floorB: '#a62a3a', wrap: '#1b6b43', ribbon: '#ffd34d', page: '#8e1f2f', glow: 'rgba(255,200,120,.3)' },
      props: { hero: { art: tree, w: 24, h: 36 }, left: { art: gifts, w: 20, h: 15 }, right: { art: candle, w: 9, h: 22 }, front: [{ art: gifts, w: 16, h: 12, x: 10 }], front2: [{ art: stocking, w: 7, h: 12, x: 90 }] },
    },
    'fireside': {
      name: 'Cosy Fireside', emoji: '🔥',
      wall: wallFireside,
      palette: { ink: '#fff2dc', panel: 'rgba(26,10,4,.55)', accent: '#ffb54d', floorA: '#4a2a17', floorB: '#7a4a2b', wrap: '#2f5d3a', ribbon: '#f0c068', page: '#3a2016', planks: true, glow: 'rgba(255,150,60,.45)' },
      props: { hero: { art: mantel, w: 28, h: 25 }, left: { art: candle, w: 9, h: 23 }, right: { art: candle, w: 9, h: 20 }, front: [{ art: gifts, w: 17, h: 13, x: 88 }], front2: [{ art: candle, w: 6, h: 13, x: 10 }] },
    },
    'northern-lights': {
      name: 'Nollaig Aurora', emoji: '🌌',
      wall: wallAurora,
      palette: { ink: '#f4fffb', panel: 'rgba(3,12,34,.4)', accent: '#7dffc3', floorA: '#b4cfe8', floorB: '#f4faff', wrap: '#14586a', ribbon: '#7dffc3', page: '#040a22', glow: 'rgba(125,255,195,.28)' },
      props: { hero: { art: reindeer, w: 28, h: 33 }, left: { art: () => pine('#0f4a45', '#2a9a86'), w: 16, h: 24 }, right: { art: () => pine('#0f4a45', '#2a9a86'), w: 18, h: 27 }, front: [{ art: stocking, w: 8, h: 14, x: 90 }], front2: [{ art: gifts, w: 15, h: 11, x: 11 }] },
    },
    'gingerbread': {
      name: 'Candy Cottage', emoji: '🍬',
      wall: wallGinger,
      palette: { ink: '#5a2a1a', panel: 'rgba(255,255,255,.78)', accent: '#c2185b', floorA: '#ffeef4', floorB: '#ffffff', wrap: '#e84a8a', ribbon: '#ffffff', page: '#fde7ee', glow: 'rgba(255,170,200,.35)' },
      props: { hero: { art: gingerHouse, w: 29, h: 29 }, left: { art: candyCane, w: 11, h: 28 }, right: { art: () => lollipop('#4cc9f0'), w: 13, h: 24 }, front: [{ art: () => lollipop('#ffd34d'), w: 9, h: 16, x: 90 }], front2: [{ art: candyCane, w: 6, h: 15, x: 9 }] },
    },
    'you-got-this': {
      name: 'You Got This', emoji: '☀️', youGotThis: true,
      wall: wallCabin,
      palette: { ink: '#f4f8ff', panel: 'rgba(14,34,62,.68)', accent: '#ffd36b', floorA: '#cfe4f8', floorB: '#ffffff', wrap: '#267ec4', ribbon: '#ffd36b', page: '#102c4d', glow: 'rgba(255,222,140,.35)' },
      props: { hero: { art: snowman, w: 22, h: 34 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine('#1b5e4a', '#35a07e'), w: 15, h: 23 }, front: [], front2: [] },
    },
    'home-stretch': {
      name: 'Home Stretch', emoji: '🏁', homeStretch: true,
      wall: wallHomeStretch,
      palette: { ink: '#fff6e8', panel: 'rgba(30,24,70,.66)', accent: '#ffd166', floorA: '#d6def2', floorB: '#ffffff', wrap: '#1f6f4a', ribbon: '#ffd166', page: '#1c2150', glow: 'rgba(255,214,140,.35)' },
      props: { hero: { art: snowman, w: 22, h: 34 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine('#1b5e4a', '#35a07e'), w: 15, h: 23 }, front: [], front2: [] },
    },
    'thank-you': {
      name: 'Thank You', emoji: '✨', thankYou: true,
      wall: wallThankYou,
      palette: { ink: '#f4f8ff', panel: 'rgba(10,22,52,.72)', accent: '#d2ff7a', floorA: '#16384a', floorB: '#0a2a3a', wrap: '#10285a', ribbon: '#d2ff7a', page: '#0a1634', glow: 'rgba(200,255,120,.35)' },
      props: { hero: { art: snowman, w: 22, h: 34 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine('#1b5e4a', '#35a07e'), w: 15, h: 23 }, front: [], front2: [] },
    },
    'new-year': {
      name: 'New Year', emoji: '🎆', newYear: true,
      wall: wallNewYear,
      palette: { ink: '#f4f8ff', panel: 'rgba(10,16,44,.72)', accent: '#ffd76b', floorA: '#1a1f4d', floorB: '#0a0e28', wrap: '#0d1b46', ribbon: '#ffd76b', page: '#080d28', glow: 'rgba(255,214,110,.35)' },
      props: { hero: { art: snowman, w: 22, h: 34 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine('#1b5e4a', '#35a07e'), w: 15, h: 23 }, front: [], front2: [] },
    },
    'congratulations': {
      name: 'Congratulations', emoji: '🍾', congratulations: true,
      wall: wallCongratulations,
      palette: { ink: '#f8f5ec', panel: 'rgba(10,14,28,.78)', accent: '#ffd86e', floorA: '#18243a', floorB: '#080d18', wrap: '#183d2b', ribbon: '#ffd86e', page: '#070c18', glow: 'rgba(255,216,110,.38)' },
      props: { hero: { art: snowman, w: 22, h: 34 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine('#1b5e4a', '#35a07e'), w: 15, h: 23 }, front: [], front2: [] },
    },
    'birthday': {
      name: 'Birthday', emoji: '🎂', birthday: true,
      wall: wallBirthday,
      palette: { ink: '#f8f2fa', panel: 'rgba(18,12,32,.78)', accent: '#ffd76b', floorA: '#301b3a', floorB: '#120a1e', wrap: '#5a2248', ribbon: '#ffd76b', page: '#100a1d', glow: 'rgba(255,214,118,.42)' },
      props: { hero: { art: snowman, w: 22, h: 34 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine('#1b5e4a', '#35a07e'), w: 15, h: 23 }, front: [], front2: [] },
    },
    'good-luck': {
      name: 'Good Luck', emoji: '🍀', goodLuck: true,
      wall: wallGoodLuck,
      palette: { ink: '#eefaf2', panel: 'rgba(8,30,18,.78)', accent: '#ffd76b', floorA: '#164d2e', floorB: '#082415', wrap: '#1f6e3f', ribbon: '#f4d26a', page: '#072214', glow: 'rgba(255,224,118,.38)' },
      props: { hero: { art: snowman, w: 22, h: 34 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine('#1b5e4a', '#35a07e'), w: 15, h: 23 }, front: [], front2: [] },
    },
    'sky-lantern': {
      name: 'Sky Lantern', emoji: '🏮', skyLantern: true,
      wall: wallSkyLantern,
      palette: { ink: '#f5f6fc', panel: 'rgba(10,15,34,.78)', accent: '#ffd670', floorA: '#142246', floorB: '#070d20', wrap: '#182b5c', ribbon: '#ffc96e', page: '#091024', glow: 'rgba(255,200,104,.42)' },
      props: { hero: { art: snowman, w: 22, h: 34 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine('#1b5e4a', '#35a07e'), w: 15, h: 23 }, front: [], front2: [] },
    },
    'turn-the-page': {
      name: 'Turn the Page', emoji: '🗓️', turnThePage: true,
      wall: wallTurnThePage,
      palette: { ink: '#fbf5ec', panel: 'rgba(26,16,12,.80)', accent: '#ffd76b', floorA: '#4c2c16', floorB: '#18100c', wrap: '#5a361f', ribbon: '#e8b94d', page: '#20130c', glow: 'rgba(255,214,122,.40)' },
      props: { hero: { art: snowman, w: 22, h: 34 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine('#1b5e4a', '#35a07e'), w: 15, h: 23 }, front: [], front2: [] },
    },
    'party-invite': {
      name: 'Party Invite', emoji: '🥂', partyInvite: true,
      wall: wallCongratulations,
      palette: { ink: '#f8f4ee', panel: 'rgba(18,13,24,.84)', accent: '#ffd76b', floorA: '#2a1d28', floorB: '#0c0912', wrap: '#2d1c36', ribbon: '#ffd76b', page: '#100b16', glow: 'rgba(255,214,118,.42)' },
      props: { hero: { art: snowman, w: 22, h: 34 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine('#1b5e4a', '#35a07e'), w: 15, h: 23 }, front: [], front2: [] },
    },
    'kids-birthday-invite': {
      name: 'Kids Birthday Invite', emoji: '🎈', inviteReveal: 'balloonPop',
      wall: wallKidsInvite,
      palette: { ink: '#fffaf2', panel: 'rgba(34,22,74,.84)', accent: '#ffd93d', floorA: '#352472', floorB: '#19143d', wrap: '#ff6b6b', ribbon: '#ffd93d', page: '#22184e', glow: 'rgba(255,217,61,.45)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'milestone-birthday-invite': {
      name: 'Milestone Birthday', emoji: '✨', inviteReveal: 'curtainReveal',
      wall: wallMilestoneInvite,
      palette: { ink: '#fbf4e4', panel: 'rgba(20,16,14,.86)', accent: '#f0c869', floorA: '#241c16', floorB: '#0f0c0a', wrap: '#3a2b18', ribbon: '#f0c869', page: '#14100d', glow: 'rgba(240,200,105,.38)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'baby-shower-invite': {
      name: 'Baby Shower', emoji: '🍼', inviteReveal: 'cloudPart',
      wall: wallBabyShowerInvite,
      palette: { ink: '#fbf8f1', panel: 'rgba(42,64,56,.82)', accent: '#f9e29c', floorA: '#4a6b5f', floorB: '#283e37', wrap: '#5a7e70', ribbon: '#f9e29c', page: '#304a42', glow: 'rgba(249,226,156,.38)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'engagement-party-invite': {
      name: 'Engagement Party', emoji: '💍', inviteReveal: 'ringBox',
      wall: wallEngagementInvite,
      palette: { ink: '#fbf6eb', panel: 'rgba(18,28,48,.84)', accent: '#f2cf7e', floorA: '#1c2d4d', floorB: '#0f182a', wrap: '#243a61', ribbon: '#f2cf7e', page: '#121d33', glow: 'rgba(242,207,126,.38)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'christmas-drinks-invite': {
      name: 'Christmas Drinks', emoji: '🍷', inviteReveal: 'hearthGlow',
      wall: wallChristmasDrinksInvite,
      palette: { ink: '#fdf6ea', panel: 'rgba(24,18,14,.84)', accent: '#ffd86b', floorA: '#2c1e16', floorB: '#120d0a', wrap: '#5a1e24', ribbon: '#ffd86b', page: '#1a120d', glow: 'rgba(255,216,107,.42)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'cycling-invite': {
      name: 'Cycling Group Ride', emoji: '🚴', noSnow: true, fullPhoto: true, noReveal: true,
      wall: wallCyclingInvite,
      palette: { ink: '#fdf8f0', panel: 'rgba(14,22,26,.80)', accent: '#ffd86b', floorA: '#16242a', floorB: '#0a1013', wrap: '#1b3538', ribbon: '#ffd86b', page: '#0d1619', glow: 'rgba(255,216,107,.35)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'anniversary': {
      name: 'Anniversary', emoji: '🥂', inviteReveal: 'hearthGlow', noSnow: true, fullPhoto: true,
      wall: wallAnniversary,
      palette: { ink: '#fdf6ea', panel: 'rgba(22,14,12,.78)', accent: '#ffd86b', floorA: '#241610', floorB: '#0f0906', wrap: '#4a1d24', ribbon: '#ffd86b', page: '#140c09', glow: 'rgba(255,216,107,.48)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'sorry': {
      name: 'Sorry! My bad...', emoji: '🐶', inviteReveal: 'guiltyPeek', noSnow: true, fullPhoto: true,
      wall: wallSorry,
      palette: { ink: '#fdf6ea', panel: 'rgba(24,18,15,.80)', accent: '#ffd86b', floorA: '#281d18', floorB: '#110c09', wrap: '#3d2c25', ribbon: '#ffd86b', page: '#16100d', glow: 'rgba(255,216,107,.40)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'cat-tree-xmas': {
      name: 'Cat vs. Tree', emoji: '😼', inviteReveal: 'treeShake', noSnow: false, fullPhoto: true,
      wall: wallCatTreeXmas,
      palette: { ink: '#fdf6ea', panel: 'rgba(14,22,18,.80)', accent: '#ffd86b', floorA: '#13241c', floorB: '#09110d', wrap: '#1b3b2c', ribbon: '#ffd86b', page: '#0d1712', glow: 'rgba(255,216,107,.44)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'reindeer-dog-xmas': {
      name: 'Festive Frenchie', emoji: '😎', inviteReveal: 'festiveGlint', noSnow: false, fullPhoto: true,
      wall: wallReindeerDogXmas,
      palette: { ink: '#fdf6ea', panel: 'rgba(24,12,16,.80)', accent: '#ffd86b', floorA: '#2e131b', floorB: '#13080b', wrap: '#4e1d2a', ribbon: '#ffd86b', page: '#160a0e', glow: 'rgba(255,216,107,.44)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'our-pups-xmas': {
      name: 'Two Good Dogs', emoji: '🐾', inviteReveal: 'pawsReveal', noSnow: false, fullPhoto: true,
      wall: wallOurPupsXmas,
      palette: { ink: '#fdf6ea', panel: 'rgba(14,22,18,.78)', accent: '#ffd86b', floorA: '#13241c', floorB: '#09110d', wrap: '#1b3b2c', ribbon: '#ffd86b', page: '#0d1712', glow: 'rgba(255,216,107,.46)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'custom-photo': {
      name: 'Your Own Photo', emoji: '📸', inviteReveal: 'photoGlint', noSnow: false, fullPhoto: true, customBg: true,
      wall: wallCustomPhoto,
      palette: { ink: '#fdf6ea', panel: 'rgba(18,12,30,.78)', accent: '#ffd86b', floorA: '#1b122b', floorB: '#0b0812', wrap: '#2d1e48', ribbon: '#ffd86b', page: '#120d1d', glow: 'rgba(255,216,107,.44)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'bday-candles': {
      name: 'Make a Wish', emoji: '🎂', inviteReveal: 'bdayBlow', noSnow: true, fullPhoto: true,
      wall: wallBdayCandles,
      palette: { ink: '#fdf6ea', panel: 'rgba(18,14,22,.82)', accent: '#ffd86b', floorA: '#1d171c', floorB: '#0c090b', wrap: '#33272f', ribbon: '#ffd86b', page: '#0f0c0e', glow: 'rgba(255,216,107,.50)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'bday-space': {
      name: 'Space Blast-Off', emoji: '🚀', inviteReveal: 'bdayRocket', noSnow: true, fullPhoto: true,
      wall: wallBdaySpace,
      palette: { ink: '#f2f9ff', panel: 'rgba(10,18,38,.82)', accent: '#75e6ff', floorA: '#102145', floorB: '#070e21', wrap: '#1b356b', ribbon: '#ffd86b', page: '#091229', glow: 'rgba(117,230,255,.48)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'bday-unicorn': {
      name: 'Magical Sparkle', emoji: '🦄', inviteReveal: 'bdayUnicorn', noSnow: true, fullPhoto: true,
      wall: wallBdayUnicorn,
      palette: { ink: '#fff6fc', panel: 'rgba(38,28,54,.82)', accent: '#ffd4ec', floorA: '#35274a', floorB: '#1b1329', wrap: '#543e75', ribbon: '#ffe3a3', page: '#1f162e', glow: 'rgba(255,212,236,.50)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'bday-dog': {
      name: 'Party Animal', emoji: '🐶', inviteReveal: 'confettiDog', noSnow: true, fullPhoto: true,
      wall: wallBdayDog,
      palette: { ink: '#fdf6ea', panel: 'rgba(18,28,34,.82)', accent: '#ffd86b', floorA: '#1a2a33', floorB: '#0d151a', wrap: '#2d4554', ribbon: '#ffd86b', page: '#10191f', glow: 'rgba(255,216,107,.48)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'bday-dino': {
      name: 'Dino Roar', emoji: '🦕', inviteReveal: 'bdayDino', noSnow: true, fullPhoto: true,
      wall: wallBdayDino,
      palette: { ink: '#f2fff4', panel: 'rgba(12,30,26,.82)', accent: '#8ef08a', floorA: '#13302b', floorB: '#081715', wrap: '#1f4f46', ribbon: '#ffd86b', page: '#0b1e1b', glow: 'rgba(142,240,138,.45)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'bday-football': {
      name: 'Match Day Legend', emoji: '⚽', inviteReveal: 'bdayGoal', noSnow: true, fullPhoto: true,
      wall: wallBdayFootball,
      palette: { ink: '#f5f9ff', panel: 'rgba(10,18,36,.82)', accent: '#ffd86b', floorA: '#102242', floorB: '#071021', wrap: '#1c386e', ribbon: '#ffd86b', page: '#091429', glow: 'rgba(255,216,107,.48)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'bday-fairy': {
      name: 'Fairy Garden', emoji: '🦋', inviteReveal: 'bdayFairy', noSnow: true, fullPhoto: true,
      wall: wallBdayFairy,
      palette: { ink: '#fff5ff', panel: 'rgba(28,20,48,.82)', accent: '#f5c7ff', floorA: '#2b1e4a', floorB: '#140d26', wrap: '#473178', ribbon: '#ffd86b', page: '#19112e', glow: 'rgba(245,199,255,.48)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'bday-fizz': {
      name: 'Cheers to You', emoji: '🥂', inviteReveal: 'bdayFizz', noSnow: true, fullPhoto: true,
      wall: wallBdayFizz,
      palette: { ink: '#fdf6ea', panel: 'rgba(16,13,12,.82)', accent: '#ffd86b', floorA: '#1c1715', floorB: '#0c0908', wrap: '#332924', ribbon: '#ffd86b', page: '#0f0c0a', glow: 'rgba(255,216,107,.50)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'nye-champagne': {
      name: 'Shake & Pop', emoji: '🍾', inviteReveal: 'champagneShake', noSnow: true, fullPhoto: true,
      wall: wallNyeChampagne,
      palette: { ink: '#fdf6ea', panel: 'rgba(16,12,24,.82)', accent: '#ffd86b', floorA: '#1b1428', floorB: '#0a0812', wrap: '#2d2240', ribbon: '#ffd86b', page: '#0d0a16', glow: 'rgba(255,216,107,.50)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'nye-survival': {
      name: '2026 Survival Certificate', emoji: '🪩', inviteReveal: 'stampReveal', noSnow: true, fullPhoto: true, certCard: true,
      wall: wallNyeSurvival,
      palette: { ink: '#fdf6ea', panel: 'rgba(14,16,32,.82)', accent: '#ffd86b', floorA: '#161b36', floorB: '#090b18', wrap: '#242b52', ribbon: '#ffd86b', page: '#0b0e1e', glow: 'rgba(255,216,107,.48)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'nye-dog': {
      name: 'New Year, Same Dog', emoji: '🐾', inviteReveal: 'confettiDog', noSnow: true, fullPhoto: true,
      wall: wallNyeDog,
      palette: { ink: '#fdf6ea', panel: 'rgba(20,16,24,.82)', accent: '#ffd86b', floorA: '#1e1926', floorB: '#0d0a12', wrap: '#33293f', ribbon: '#ffd86b', page: '#120e17', glow: 'rgba(255,216,107,.48)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'nye-fortune': {
      name: '2027 Fortune Ball', emoji: '🔮', inviteReveal: 'fortuneMist', noSnow: true, fullPhoto: true,
      wall: wallNyeFortune,
      palette: { ink: '#fdf6ea', panel: 'rgba(18,12,34,.82)', accent: '#ffd86b', floorA: '#1d1338', floorB: '#0a0717', wrap: '#312059', ribbon: '#ffd86b', page: '#0e0a1d', glow: 'rgba(255,216,107,.50)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'nye-countdown': {
      name: 'Midnight Countdown', emoji: '⏳', inviteReveal: 'midnightTick', noSnow: true, fullPhoto: true,
      wall: wallNyeCountdown,
      palette: { ink: '#fdf6ea', panel: 'rgba(12,15,28,.82)', accent: '#ffd86b', floorA: '#131930', floorB: '#070a15', wrap: '#1f284a', ribbon: '#ffd86b', page: '#0a0d1a', glow: 'rgba(255,216,107,.52)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'nye-bed-by-10': {
      name: 'In Bed by 10pm', emoji: '🛋️', inviteReveal: 'discoLamp', noSnow: true, fullPhoto: true,
      wall: wallNyeBedBy10,
      palette: { ink: '#fdf6ea', panel: 'rgba(22,16,20,.82)', accent: '#ffd86b', floorA: '#241a20', floorB: '#0e0a0d', wrap: '#3b2b34', ribbon: '#ffd86b', page: '#140f12', glow: 'rgba(255,216,107,.44)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'nye-scratch': {
      name: 'Gold Scratchcard', emoji: '🪙', inviteReveal: 'goldScratch', noSnow: true, fullPhoto: true, scratchCard: true,
      wall: wallNyeScratch,
      palette: { ink: '#fff4cf', panel: 'rgba(12,32,26,.88)', accent: '#ffd86b', floorA: '#0d2b22', floorB: '#061510', wrap: '#164538', ribbon: '#ffd86b', page: '#091f19', glow: 'rgba(255,216,107,.55)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'nye-times': {
      name: 'The 2027 Times', emoji: '📰', inviteReveal: 'pressSpin', noSnow: true, fullPhoto: true, timesCard: true,
      wall: wallNyeTimes,
      palette: { ink: '#1a1816', panel: 'rgba(244,238,225,.96)', accent: '#8c1d28', floorA: '#e8dfc9', floorB: '#c9bfa6', wrap: '#2c2620', ribbon: '#ffd86b', page: '#f4eee1', glow: 'rgba(140,29,40,.22)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'game-tictactoe': {
      name: "X's & O's", emoji: '🎮', isGame: true,
      wall: wallTicTacToe,
      palette: { ink: '#f4f8f6', panel: 'rgba(13,22,20,.88)', accent: '#ffd76b', floorA: '#121d1a', floorB: '#0c1311', wrap: '#162823', ribbon: '#ffd76b', page: '#0f1816', glow: 'rgba(255,215,107,.24)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'game-chess': {
      name: 'Chess', emoji: '♟️', isGame: true,
      wall: wallChess,
      palette: { ink: '#f7f2e8', panel: 'rgba(16,22,19,.88)', accent: '#ffd76b', floorA: '#1b1612', floorB: '#0f0c09', wrap: '#1d2b24', ribbon: '#ffd76b', page: '#101815', glow: 'rgba(255,215,107,.28)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'game-connect4': {
      name: 'Connect Four', emoji: '🔴', isGame: true,
      wall: wallConnect4,
      palette: { ink: '#f7f4ec', panel: 'rgba(12,24,38,.88)', accent: '#ffd34d', floorA: '#122238', floorB: '#09111c', wrap: '#17385e', ribbon: '#ffd34d', page: '#0c1826', glow: 'rgba(255,211,77,.28)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'game-draughts': {
      name: 'Draughts', emoji: '⛃', isGame: true,
      wall: wallDraughts,
      palette: { ink: '#f7f4ec', panel: 'rgba(14,24,20,.88)', accent: '#ffd76b', floorA: '#182b24', floorB: '#0b1411', wrap: '#203a30', ribbon: '#ffd76b', page: '#0d1714', glow: 'rgba(255,215,107,.28)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'game-battleship': {
      name: 'Battleships', emoji: '⚓', isGame: true,
      wall: wallBattleship,
      palette: { ink: '#e8faf7', panel: 'rgba(8,28,38,.88)', accent: '#7dffc3', floorA: '#0f2c3a', floorB: '#071923', wrap: '#123a4c', ribbon: '#7dffc3', page: '#091f2a', glow: 'rgba(125,255,195,.28)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'game-hangman': {
      name: 'Hangman', emoji: '🔤', isGame: true,
      wall: wallHangman,
      palette: { ink: '#fdf6e7', panel: 'rgba(22,20,34,.88)', accent: '#ffd76b', floorA: '#222138', floorB: '#121120', wrap: '#2d2a4a', ribbon: '#ffd76b', page: '#151326', glow: 'rgba(255,215,107,.28)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'game-dots': {
      name: 'Dots & Boxes', emoji: '◻️', isGame: true,
      wall: wallDots,
      palette: { ink: '#eefbf8', panel: 'rgba(12,26,30,.88)', accent: '#62e0c4', floorA: '#132f33', floorB: '#09181b', wrap: '#1a3f44', ribbon: '#62e0c4', page: '#0b1e21', glow: 'rgba(98,224,196,.28)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'game-map': {
      name: 'Craic-the-Map', emoji: '🗺️', isGame: true,
      wall: wallCraic,
      palette: { ink: '#f2fbf8', panel: 'rgba(10,36,42,.90)', accent: '#ffd76b', floorA: '#0e4a52', floorB: '#082c31', wrap: '#135a63', ribbon: '#ffd76b', page: '#0b383f', glow: 'rgba(255,215,107,.28)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
    'group-craic': {
      name: 'Craic the Map', emoji: '🗺️', isGame: true,
      wall: wallCraic,
      palette: { ink: '#f2fbf8', panel: 'rgba(10,36,42,.90)', accent: '#ffd76b', floorA: '#0e4a52', floorB: '#082c31', wrap: '#135a63', ribbon: '#ffd76b', page: '#0b383f', glow: 'rgba(255,215,107,.28)' },
      props: { hero: { art: () => '', w: 0, h: 0 }, left: { art: () => '', w: 0, h: 0 }, right: { art: () => '', w: 0, h: 0 }, front: [], front2: [] },
    },
  };
  YLT.templateIds = Object.keys(YLT.templates);
})();
