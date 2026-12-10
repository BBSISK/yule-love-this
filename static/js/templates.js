/* Yule Love This: the artwork for each card design.
 * All art is inline SVG drawn in code, so there are no image files to load and nothing leaves our servers.
 * A design = a wall (the back page), standing cut-outs that pop up from the floor, and a colour palette.
 */
(function () {
  const YLT = (window.YLT = window.YLT || {});
  let n = 0;
  const uid = (p) => `${p}${++n}`;
  const svg = (vb, body, extra = '') =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" ${extra} aria-hidden="true" focusable="false">${body}</svg>`;

  const STARS = [[60,40,1.6],[140,90,1.2],[220,30,1.8],[330,70,1.2],[410,25,1.5],[500,95,1.1],[580,45,1.7],[660,20,1.2],
                 [720,80,1.4],[860,40,1.6],[890,120,1.1],[40,150,1.2],[300,140,1],[470,150,1.2],[610,130,1],[790,160,1.3],
                 [120,200,1],[250,210,1.2],[540,200,1],[700,190,1.2],[860,210,1]];
  const stars = (c = '#fff') => STARS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity=".85"/>`).join('');

  /* ---------- standing cut-outs (viewBox 0 0 100 140 unless noted) ---------- */
  const pineSnow = (cx, cy, w) => `<path d="M${cx - w} ${cy} q${w} -${w * 0.7} ${w * 2} 0 q-${w * 0.5} ${w * 0.45} -${w} ${w * 0.25} q-${w * 0.5} ${w * 0.2} -${w} -${w * 0.25}z" fill="#fff"/>`;

  const pine = (dark = '#17583b', light = '#2a8a58') => svg('0 0 100 150', `
    <rect x="43" y="122" width="14" height="26" rx="2" fill="#6b4226"/>
    <path d="M50 4 L80 52 H66 L92 90 H72 L100 132 H0 L28 90 H8 L34 52 H20 Z" fill="${dark}"/>
    <path d="M50 4 L80 52 H66 L92 90 H72 L100 132 H50 Z" fill="${light}" opacity=".55"/>
    ${pineSnow(50, 18, 9)}${pineSnow(50, 58, 14)}${pineSnow(50, 98, 18)}`);

  const tree = () => svg('0 0 100 150', `
    <rect x="43" y="124" width="14" height="24" rx="2" fill="#6b4226"/>
    <path d="M50 14 L78 54 H64 L90 92 H70 L98 130 H2 L30 92 H10 L36 54 H22 Z" fill="#1b6b43"/>
    <path d="M50 14 L78 54 H64 L90 92 H70 L98 130 H50 Z" fill="#2f9a62" opacity=".5"/>
    <path d="M14 80 Q50 98 86 80" stroke="#ffd34d" stroke-width="2.5" fill="none" stroke-dasharray="1 7" stroke-linecap="round"/>
    <path d="M22 52 Q50 68 78 52" stroke="#ffd34d" stroke-width="2.5" fill="none" stroke-dasharray="1 7" stroke-linecap="round"/>
    ${[[34,66,'#e63946'],[62,72,'#4cc9f0'],[48,52,'#ffd34d'],[24,104,'#4cc9f0'],[52,100,'#e63946'],[76,108,'#ffd34d'],[40,120,'#ffd34d'],[66,122,'#e63946'],[18,122,'#e63946']]
      .map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="4.6" fill="${c}"/><circle cx="${x - 1.4}" cy="${y - 1.6}" r="1.2" fill="#fff" opacity=".7"/>`).join('')}
    <polygon points="50,-2 54,9 66,9 56,16 60,28 50,20 40,28 44,16 34,9 46,9" fill="#ffd34d" stroke="#f0a500" stroke-width="1"/>`);

  const snowman = () => svg('0 -14 100 164', `
    <circle cx="50" cy="108" r="34" fill="#cfdcee"/><circle cx="46" cy="106" r="31" fill="#fff"/>
    <circle cx="50" cy="62" r="25" fill="#cfdcee"/><circle cx="47" cy="60" r="22.5" fill="#fff"/>
    <circle cx="50" cy="28" r="18" fill="#cfdcee"/><circle cx="48" cy="27" r="16.5" fill="#fff"/>
    <path d="M26 60 L2 44 M74 62 L98 46 M2 44 l-5 -6 M2 44 l-7 1 M98 46 l5 -6 M98 46 l7 2" stroke="#6b4226" stroke-width="3" stroke-linecap="round"/>
    <rect x="31" y="9" width="38" height="5" rx="2" fill="#1d1d1f"/><rect x="38" y="-10" width="24" height="21" rx="2" fill="#1d1d1f"/><rect x="38" y="3" width="24" height="5" fill="#d62839"/>
    <circle cx="43.5" cy="25" r="2.2" fill="#1d1d1f"/><circle cx="56.5" cy="25" r="2.2" fill="#1d1d1f"/>
    <polygon points="50,29 70,33 50,36" fill="#ff8c1a"/>
    ${[[39,36],[43,39],[50,40],[57,39],[61,36]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="#1d1d1f"/>`).join('')}
    <rect x="30" y="42" width="40" height="8" rx="4" fill="#d62839"/><rect x="58" y="46" width="10" height="22" rx="3" fill="#b81f2f"/>
    ${[56, 66, 98, 110].map((y) => `<circle cx="50" cy="${y}" r="2.6" fill="#1d1d1f"/>`).join('')}`);

  const gifts = () => svg('0 0 130 96', `
    <rect x="4" y="38" width="64" height="56" rx="3" fill="#c8232c"/><rect x="0" y="28" width="72" height="16" rx="3" fill="#a31b23"/>
    <rect x="31" y="28" width="10" height="66" fill="#f4d27a"/>
    <path d="M36 28 C20 6 6 20 36 28 C66 20 52 6 36 28Z" fill="#f4d27a"/><circle cx="36" cy="27" r="4.5" fill="#e0b64e"/>
    <rect x="72" y="56" width="52" height="38" rx="3" fill="#2a6fdb"/><rect x="68" y="48" width="60" height="13" rx="3" fill="#1f56ad"/>
    <rect x="94" y="48" width="8" height="46" fill="#fff"/>
    <path d="M98 48 C86 32 76 44 98 48 C120 44 110 32 98 48Z" fill="#fff"/><circle cx="98" cy="47" r="3.6" fill="#dfe6f2"/>
    <rect x="52" y="70" width="30" height="24" rx="2" fill="#1f9d63"/><rect x="49" y="64" width="36" height="9" rx="2" fill="#17794c"/>
    <rect x="62" y="64" width="6" height="30" fill="#ffd34d"/>`);

  const stocking = (body = '#c8232c', cuff = '#fff') => svg('0 0 70 120', `
    <path d="M12 10 H52 V70 Q52 84 40 90 L18 102 Q4 108 2 96 Q0 86 14 80 L14 78 Z" fill="${body}"/>
    <path d="M12 10 H52 V70 Q52 84 40 90 L30 95 Q38 80 34 60 Z" fill="#000" opacity=".12"/>
    <rect x="6" y="2" width="52" height="20" rx="8" fill="${cuff}"/>
    <path d="M28 2 V-6" stroke="#ffd34d" stroke-width="2"/><circle cx="14" cy="97" r="6" fill="#ffd34d" opacity=".9"/>`);

  const mantel = () => svg('0 -10 150 130', `
    <rect x="0" y="6" width="150" height="14" rx="4" fill="#7a4a2b"/><rect x="6" y="20" width="138" height="5" fill="#5c3720"/>
    <path d="M4 8 Q38 34 75 8 T146 8" stroke="#1f7a4a" stroke-width="7" fill="none" stroke-linecap="round"/>
    ${[[24,17,'#ffd34d'],[50,22,'#e63946'],[100,22,'#4cc9f0'],[126,17,'#ffd34d']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="3" fill="${c}"/>`).join('')}
    <g transform="translate(14 22) scale(.55)">${stocking('#c8232c').replace(/<\/?svg[^>]*>/g, '')}</g>
    <g transform="translate(57 22) scale(.55)">${stocking('#1f8a54').replace(/<\/?svg[^>]*>/g, '')}</g>
    <g transform="translate(100 22) scale(.55)">${stocking('#2a6fdb').replace(/<\/?svg[^>]*>/g, '')}</g>`);

  const candle = () => svg('0 0 60 140', `
    <ellipse cx="30" cy="22" rx="9" ry="14" fill="#ffd34d" opacity=".25"/>
    <path d="M30 4 C40 16 38 28 30 32 C22 28 20 16 30 4Z" fill="#ff9d1a"/><path d="M30 12 C35 19 34 26 30 28 C26 26 25 19 30 12Z" fill="#fff2a8"/>
    <rect x="19" y="34" width="22" height="86" rx="3" fill="#f6ecd6"/><rect x="19" y="34" width="9" height="86" rx="3" fill="#fff" opacity=".6"/>
    <path d="M19 38 q4 8 8 2 q4 10 8 2 q3 -4 6 0 v-4 h-22z" fill="#fff"/>
    <ellipse cx="30" cy="122" rx="26" ry="7" fill="#1f7a4a"/><circle cx="14" cy="120" r="3.2" fill="#d62839"/><circle cx="46" cy="120" r="3.2" fill="#d62839"/><circle cx="30" cy="123" r="3.2" fill="#d62839"/>`);

  const reindeer = () => svg('0 0 120 140', `
    <g fill="#6e4627"><rect x="28" y="100" width="7" height="36" rx="2"/><rect x="40" y="102" width="7" height="34" rx="2"/></g>
    <g fill="#8a5a36"><rect x="68" y="100" width="7" height="36" rx="2"/><rect x="80" y="102" width="7" height="34" rx="2"/></g>
    <circle cx="22" cy="78" r="6" fill="#fff"/>
    <ellipse cx="58" cy="88" rx="38" ry="22" fill="#8a5a36"/><ellipse cx="58" cy="100" rx="28" ry="8" fill="#a8734a" opacity=".6"/>
    <path d="M78 80 Q100 72 98 50 L84 46 Q82 68 64 76Z" fill="#8a5a36"/>
    <ellipse cx="94" cy="44" rx="15" ry="12" fill="#8a5a36" transform="rotate(-12 94 44)"/>
    <ellipse cx="106" cy="50" rx="9" ry="7" fill="#a8734a"/><circle cx="113" cy="50" r="4.6" fill="#e8283a"/><circle cx="112" cy="48.6" r="1.4" fill="#fff" opacity=".8"/>
    <circle cx="98" cy="40" r="2.2" fill="#1d1d1f"/><ellipse cx="85" cy="34" rx="4" ry="8" fill="#6e4627" transform="rotate(-30 85 34)"/>
    <g stroke="#e5c9a0" stroke-width="3.2" fill="none" stroke-linecap="round"><path d="M92 34 Q86 14 98 4"/><path d="M90 22 Q100 22 104 12"/><path d="M98 4 Q104 8 109 3"/><path d="M99 33 Q108 18 118 14"/><path d="M110 21 Q114 22 118 28"/></g>
    <path d="M80 64 Q70 72 62 70" stroke="#d62839" stroke-width="7" stroke-linecap="round" fill="none"/>`);

  const candyCane = () => svg('0 0 60 140', `
    <path d="M18 138 V40 Q18 12 40 12 Q58 12 58 34" stroke="#fff" stroke-width="15" fill="none" stroke-linecap="round"/>
    <path d="M18 138 V40 Q18 12 40 12 Q58 12 58 34" stroke="#d62839" stroke-width="15" fill="none" stroke-dasharray="9 11" stroke-linecap="butt"/>
    <path d="M18 138 V40 Q18 12 40 12 Q58 12 58 34" stroke="#fff" stroke-opacity=".35" stroke-width="3" fill="none" transform="translate(-3 -2)"/>`);

  const lollipop = (c1 = '#e84a8a', c2 = '#fff') => svg('0 0 80 140', `
    <rect x="37" y="60" width="6" height="78" rx="3" fill="#f1e4d0"/>
    <circle cx="40" cy="40" r="34" fill="${c1}"/>
    <path d="M40 40 m0 0 a4 4 0 1 1 6 0 a9 9 0 1 1 -14 0 a15 15 0 1 1 24 0 a21 21 0 1 1 -34 0 a27 27 0 1 1 44 0" stroke="${c2}" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M18 22 q6 -12 20 -14" stroke="#fff" stroke-width="3" stroke-opacity=".6" fill="none" stroke-linecap="round"/>`);

  const gingerHouse = () => svg('0 0 130 130', `
    <ellipse cx="65" cy="124" rx="60" ry="8" fill="#fff"/>
    <rect x="96" y="14" width="14" height="30" fill="#8a4d28"/><rect x="94" y="10" width="18" height="8" rx="2" fill="#fff"/>
    <rect x="20" y="58" width="90" height="64" fill="#c27c43"/><rect x="20" y="58" width="90" height="64" fill="#000" opacity=".06"/>
    <polygon points="8,62 65,14 122,62" fill="#8f4e26"/>
    <polyline points="8,62 65,14 122,62" stroke="#fff" stroke-width="6" fill="none" stroke-linejoin="round" stroke-dasharray="14 7" stroke-linecap="round"/>
    ${[[34,56,'#e63946'],[52,40,'#4cc9f0'],[76,36,'#ffd34d'],[96,52,'#7bd88f'],[66,50,'#e63946'],[44,52,'#ffd34d']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="4.6" fill="${c}"/>`).join('')}
    <path d="M52 122 V94 Q52 84 62 84 Q72 84 72 94 V122Z" fill="#6b3a1d"/><circle cx="68" cy="104" r="1.8" fill="#ffd34d"/>
    <g><rect x="28" y="74" width="18" height="18" rx="2" fill="#ffe9a8"/><path d="M37 74 V92 M28 83 H46" stroke="#fff" stroke-width="2.4"/></g>
    <g><rect x="84" y="74" width="18" height="18" rx="2" fill="#ffe9a8"/><path d="M93 74 V92 M84 83 H102" stroke="#fff" stroke-width="2.4"/></g>
    <path d="M20 60 q6 10 12 0 q6 10 12 0 q6 10 12 0 q6 10 12 0 q6 10 12 0 q6 10 12 0 q6 10 12 0 q6 10 6 4 v-4z" fill="#fff"/>`);

  /* ---------- walls (viewBox 920 x 560) ---------- */
  const WALL_OPEN = (inner, defs = '') =>
    svg('0 0 920 560', `<defs>${defs}</defs>${inner}`, 'preserveAspectRatio="xMidYMid slice"');

  const house = (x, y, w, h, body, door = '#7a3b1d') => `
    <g transform="translate(${x} ${y})">
      <rect x="0" y="${-h}" width="${w}" height="${h}" fill="${body}"/>
      <polygon points="-10,${-h} ${w / 2},${-h - w * 0.45} ${w + 10},${-h}" fill="#fff"/>
      <polygon points="-10,${-h} ${w / 2},${-h - w * 0.45} ${w + 10},${-h} ${w + 4},${-h + 6} ${w / 2},${-h - w * 0.45 + 8} ${-4},${-h + 6}" fill="#dfe8f6"/>
      <rect x="${w * 0.14}" y="${-h * 0.72}" width="${w * 0.24}" height="${h * 0.3}" fill="#ffd66b"/><rect x="${w * 0.14 - 4}" y="${-h * 0.72 - 4}" width="${w * 0.24 + 8}" height="${h * 0.3 + 8}" fill="#ffd66b" opacity=".25"/>
      <rect x="${w * 0.62}" y="${-h * 0.72}" width="${w * 0.24}" height="${h * 0.3}" fill="#ffd66b"/><rect x="${w * 0.62 - 4}" y="${-h * 0.72 - 4}" width="${w * 0.24 + 8}" height="${h * 0.3 + 8}" fill="#ffd66b" opacity=".25"/>
      <rect x="${w * 0.4}" y="${-h * 0.45}" width="${w * 0.2}" height="${h * 0.45}" rx="3" fill="${door}"/>
    </g>`;
  const silPine = (x, y, s, c = '#12304a') => `<polygon points="${x},${y - 70 * s} ${x + 24 * s},${y - 28 * s} ${x + 12 * s},${y - 28 * s} ${x + 30 * s},${y} ${x - 30 * s},${y} ${x - 12 * s},${y - 28 * s} ${x - 24 * s},${y - 28 * s}" fill="${c}"/>`;

  const wallVillage = () => {
    const g = uid('sky'), m = uid('moon');
    return WALL_OPEN(`
      <rect width="920" height="560" fill="url(#${g})"/>${stars()}
      <circle cx="780" cy="112" r="92" fill="url(#${m})"/><circle cx="780" cy="112" r="42" fill="#fff6d6"/>
      <circle cx="768" cy="102" r="7" fill="#eedfae" opacity=".7"/><circle cx="792" cy="124" r="5" fill="#eedfae" opacity=".7"/>
      <path d="M0 410 Q150 340 320 390 T640 370 T920 400 V560 H0Z" fill="#8c9fd6"/>
      <path d="M0 462 Q200 400 420 450 T920 440 V560 H0Z" fill="#d6e2f7"/>
      ${silPine(60, 470, 1.1)}${silPine(330, 462, 0.8)}${silPine(600, 458, 0.9)}${silPine(880, 462, 1.2)}
      ${house(110, 486, 120, 74, '#b4543a')}${house(400, 480, 100, 64, '#e0a24a')}${house(690, 486, 130, 80, '#5b8fb9')}
      <path d="M0 512 Q230 482 460 510 T920 500 V560 H0Z" fill="#fff"/>
      <path d="M0 540 Q300 520 600 540 T920 536 V560 H0Z" fill="#eef4fc"/>`,
      `<linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a1646"/><stop offset=".6" stop-color="#2a3d8f"/><stop offset="1" stop-color="#6b73c2"/></linearGradient>
       <radialGradient id="${m}"><stop offset="0" stop-color="#fff7d6" stop-opacity=".55"/><stop offset="1" stop-color="#fff7d6" stop-opacity="0"/></radialGradient>`);
  };

  const wallTree = () => {
    const stripes = Array.from({ length: 20 }, (_, i) => `<rect x="${i * 46 + 23}" y="0" width="23" height="560" fill="#fff" opacity=".045"/>`).join('');
    const colours = ['#ffd34d', '#ff5a5a', '#58c4ff', '#9dff7a'];
    let lights = '', k = 0;
    for (let s = 0; s < 4; s++) for (const t of [0.18, 0.5, 0.82]) {
      const x = s * 230 + 230 * t, y = 40 + 140 * t * (1 - t);
      const c = colours[k++ % 4];
      lights += `<circle cx="${x}" cy="${y + 12}" r="11" fill="${c}" opacity=".3"/><circle cx="${x}" cy="${y + 12}" r="5.5" fill="${c}"/>`;
    }
    const snow = Array.from({ length: 26 }, (_, i) => `<circle cx="${712 + ((i * 53) % 126)}" cy="${110 + ((i * 37) % 160)}" r="${1 + (i % 3) * 0.6}" fill="#fff" opacity=".85"/>`).join('');
    return WALL_OPEN(`
      <rect width="920" height="560" fill="#8e1f2f"/>${stripes}
      <rect y="396" width="920" height="164" fill="#5a1520"/><rect y="390" width="920" height="12" fill="#e8c88a"/>
      <rect x="690" y="84" width="170" height="214" rx="6" fill="#e8c88a"/><rect x="702" y="96" width="146" height="190" fill="#0d1b4f"/>
      <circle cx="800" cy="150" r="17" fill="#fff6d6"/>${snow}
      <path d="M775 96 V286 M702 190 H848" stroke="#e8c88a" stroke-width="8"/>
      <path d="M0 40 Q115 180 230 40 T460 40 T690 40 T920 40" stroke="#17653f" stroke-width="26" fill="none" stroke-linecap="round"/>
      <path d="M0 40 Q115 180 230 40 T460 40 T690 40 T920 40" stroke="#2f9a62" stroke-width="9" fill="none" stroke-dasharray="3 14" stroke-linecap="round"/>
      ${lights}`);
  };

  const wallFireside = () => {
    const f = uid('fire'), glow = uid('glow');
    let bricks = '';
    for (let r = 0; r < 14; r++) for (let c = -1; c < 11; c++) {
      const x = c * 92 + (r % 2 ? 46 : 0);
      bricks += `<rect x="${x}" y="${r * 40}" width="88" height="36" rx="2" fill="#fff" opacity="${0.025 + ((r * 7 + c * 3) % 5) * 0.012}"/>`;
    }
    return WALL_OPEN(`
      <rect width="920" height="560" fill="#3a2016"/>${bricks}
      <rect x="250" y="332" width="420" height="26" rx="4" fill="#7a4a2b"/>
      <rect x="282" y="358" width="356" height="202" fill="#2a1710"/>
      <path d="M322 560 V440 Q322 384 460 384 Q598 384 598 440 V560Z" fill="#100806"/>
      <path d="M392 560 Q372 500 410 470 Q408 500 430 490 Q420 440 456 410 Q462 450 486 460 Q480 430 510 424 Q526 470 546 500 Q566 530 540 560Z" fill="url(#${f})"/>
      <path d="M430 560 Q424 520 452 500 Q456 524 476 530 Q490 512 506 526 Q520 548 500 560Z" fill="#ffd34d" opacity=".9"/>
      <rect x="372" y="540" width="176" height="20" rx="10" fill="#4a2a17"/><rect x="392" y="526" width="150" height="18" rx="9" fill="#5a3320"/>
      <ellipse cx="460" cy="500" rx="360" ry="260" fill="url(#${glow})"/>
      <path d="M240 336 Q350 392 460 336 T680 336" stroke="#17653f" stroke-width="16" fill="none" stroke-linecap="round"/>
      ${[[300,360,'#ffd34d'],[380,372,'#ff5a5a'],[540,372,'#58c4ff'],[620,360,'#ffd34d']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="6" fill="${c}"/>`).join('')}`,
      `<linearGradient id="${f}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#e8281a"/><stop offset=".6" stop-color="#ff8a1a"/><stop offset="1" stop-color="#ffd34d"/></linearGradient>
       <radialGradient id="${glow}"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".55"/><stop offset="1" stop-color="#ff9a3c" stop-opacity="0"/></radialGradient>`);
  };

  const wallAurora = () => {
    const sky = uid('ns'), a1 = uid('a'), a2 = uid('a'), bl = uid('blur');
    return WALL_OPEN(`
      <rect width="920" height="560" fill="url(#${sky})"/>${stars()}
      <g filter="url(#${bl})">
        <path d="M-20 250 Q120 80 280 190 T560 120 T940 200 V90 Q760 -10 560 20 T240 60 T-20 120Z" fill="url(#${a1})"/>
        <path d="M-20 300 Q160 170 340 270 T660 200 T940 280 V210 Q780 120 600 170 T300 190 T-20 230Z" fill="url(#${a2})" opacity=".8"/>
      </g>
      <path d="M0 430 L120 330 L210 400 L330 290 L450 410 L560 340 L690 420 L800 320 L920 400 V560 H0Z" fill="#0a1a2f"/>
      <path d="M330 290 L300 322 L330 312 L350 330Z M800 320 L772 350 L800 342 L820 358Z M120 330 L96 354 L120 348 L136 360Z" fill="#cfe3f5" opacity=".9"/>
      <path d="M0 480 Q230 450 460 480 T920 470 V560 H0Z" fill="#cfe3f5"/><path d="M0 520 Q300 500 600 520 T920 516 V560 H0Z" fill="#eaf3fb"/>
      ${silPine(70, 500, 1.2, '#0a2a30')}${silPine(190, 506, 0.8, '#0a2a30')}${silPine(740, 500, 1, '#0a2a30')}${silPine(860, 506, 1.3, '#0a2a30')}`,
      `<linearGradient id="${sky}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#040a22"/><stop offset=".6" stop-color="#0a2a4a"/><stop offset="1" stop-color="#14586a"/></linearGradient>
       <linearGradient id="${a1}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3dffa0" stop-opacity=".0"/><stop offset=".5" stop-color="#3dffa0" stop-opacity=".85"/><stop offset="1" stop-color="#5ab8ff" stop-opacity=".1"/></linearGradient>
       <linearGradient id="${a2}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6ad5" stop-opacity="0"/><stop offset=".5" stop-color="#b96bff" stop-opacity=".7"/><stop offset="1" stop-color="#5ab8ff" stop-opacity="0"/></linearGradient>
       <filter id="${bl}"><feGaussianBlur stdDeviation="14"/></filter>`);
  };

  const wallGinger = () => {
    const dots = uid('dots'), stripe = uid('str');
    const flags = Array.from({ length: 9 }, (_, i) => {
      const x = 40 + i * 104, c = ['#e84a8a', '#4cc9f0', '#ffd34d', '#7bd88f'][i % 4];
      return `<polygon points="${x},${44 + 60 * Math.sin((i / 8) * Math.PI) * 0.0 + 14 * Math.sin((i / 8) * Math.PI)} ${x + 52},${44 + 14 * Math.sin(((i + 0.5) / 8) * Math.PI)} ${x + 26},${96 + 10 * Math.sin(((i + 0.25) / 8) * Math.PI)}" fill="${c}"/>`;
    }).join('');
    return WALL_OPEN(`
      <rect width="920" height="560" fill="#fde7ee"/><rect width="920" height="560" fill="url(#${dots})"/>
      <path d="M20 30 Q460 110 900 30" stroke="#8f4e26" stroke-width="3" fill="none"/>${flags}
      <rect y="470" width="920" height="90" fill="url(#${stripe})"/><rect y="462" width="920" height="12" fill="#fff"/>
      <g transform="translate(90 250) scale(1.2)">${lollipop('#e84a8a').replace(/<\/?svg[^>]*>/g, '')}</g>
      <g transform="translate(760 270) scale(1.1)">${lollipop('#4cc9f0').replace(/<\/?svg[^>]*>/g, '')}</g>`,
      `<pattern id="${dots}" width="46" height="46" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="5" fill="#f9c2d2"/><circle cx="35" cy="35" r="5" fill="#fff"/></pattern>
       <pattern id="${stripe}" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="20" height="40" fill="#fff"/><rect x="20" width="20" height="40" fill="#e84a8a"/></pattern>`);
  };

  /* ---------- the designs ---------- */
  YLT.templates = {
    'snowy-village': {
      name: 'Snowy Village', emoji: '🏘️',
      wall: wallVillage,
      palette: { ink: '#ffffff', panel: 'rgba(8,16,52,.58)', accent: '#ffd36b', floorA: '#cfdcf2', floorB: '#ffffff', wrap: '#b3202f', ribbon: '#f4d27a', page: '#0a1646' },
      props: { hero: { art: snowman, w: 22, h: 34 }, left: { art: () => pine(), w: 17, h: 26 }, right: { art: () => pine('#1b5e4a', '#2f9a7a'), w: 15, h: 23 }, front: [{ art: gifts, w: 18, h: 14, x: 90 }] },
    },
    'christmas-tree': {
      name: 'Tree & Presents', emoji: '🎄',
      wall: wallTree,
      palette: { ink: '#fff8ea', panel: 'rgba(60,8,18,.55)', accent: '#ffd34d', floorA: '#6e1a26', floorB: '#a62a3a', wrap: '#1b6b43', ribbon: '#ffd34d', page: '#8e1f2f' },
      props: { hero: { art: tree, w: 24, h: 36 }, left: { art: gifts, w: 20, h: 15 }, right: { art: candle, w: 9, h: 22 }, front: [{ art: gifts, w: 16, h: 12, x: 10 }] },
    },
    'fireside': {
      name: 'Cosy Fireside', emoji: '🔥',
      wall: wallFireside,
      palette: { ink: '#fff2dc', panel: 'rgba(26,10,4,.55)', accent: '#ffb54d', floorA: '#4a2a17', floorB: '#7a4a2b', wrap: '#2f5d3a', ribbon: '#f0c068', page: '#3a2016', planks: true },
      props: { hero: { art: mantel, w: 28, h: 25 }, left: { art: candle, w: 9, h: 23 }, right: { art: candle, w: 9, h: 20 }, front: [{ art: gifts, w: 17, h: 13, x: 88 }] },
    },
    'northern-lights': {
      name: 'Nollaig Aurora', emoji: '🌌',
      wall: wallAurora,
      palette: { ink: '#f4fffb', panel: 'rgba(3,12,34,.55)', accent: '#7dffc3', floorA: '#b9d3ea', floorB: '#f4faff', wrap: '#14586a', ribbon: '#7dffc3', page: '#040a22' },
      props: { hero: { art: reindeer, w: 28, h: 33 }, left: { art: () => pine('#0f4a45', '#1f8a78'), w: 16, h: 24 }, right: { art: () => pine('#0f4a45', '#1f8a78'), w: 18, h: 27 }, front: [{ art: stocking, w: 8, h: 14, x: 90 }] },
    },
    'gingerbread': {
      name: 'Candy Cottage', emoji: '🍬',
      wall: wallGinger,
      palette: { ink: '#5a2a1a', panel: 'rgba(255,255,255,.72)', accent: '#c2185b', floorA: '#fff3f7', floorB: '#ffffff', wrap: '#e84a8a', ribbon: '#ffffff', page: '#fde7ee' },
      props: { hero: { art: gingerHouse, w: 29, h: 29 }, left: { art: candyCane, w: 11, h: 28 }, right: { art: () => lollipop('#4cc9f0'), w: 13, h: 24 }, front: [{ art: () => lollipop('#ffd34d'), w: 9, h: 16, x: 90 }] },
    },
  };
  YLT.templateIds = Object.keys(YLT.templates);
})();
