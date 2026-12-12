/* Yule Love This: the 3D cabin diorama.
 * Procedural low-poly scene (no external models) rendered with three.js; pops up out of the card.
 * Built to window.YLT3D by esbuild (see assets-src/diorama/README.md). */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const back = (x, s = 1.9) => { x = clamp(x); return 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2); };
const outCubic = (x) => 1 - Math.pow(1 - clamp(x), 3);
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function supported() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}

/* ---------- small texture helpers ---------- */
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const radial = (stops) => canvasTex(128, 128, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
function glowSprite(map, color, scale, opacity = 1) {
  const m = new THREE.SpriteMaterial({ map, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const s = new THREE.Sprite(m); s.scale.set(scale, scale, 1); return s;
}

/* ---------- geometry baking: many coloured parts become one mesh (1 draw call) ---------- */
function bake(parts, mat) {
  const geos = parts.map(([geo, color, pos, rot, scl]) => {
    let g = geo.clone();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...(pos || [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))),
      new THREE.Vector3(...(scl || [1, 1, 1])));
    g.applyMatrix4(m);
    const c = new THREE.Color(color);
    const n = g.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    if (g.index) g.toNonIndexed && (g = g.toNonIndexed());
    g.deleteAttribute('uv');
    return g;
  });
  const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

function create(container, opts) {
  opts = Object.assign({ reduce: false, photos: [] }, opts || {});
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'default' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.className = 'ylt-3d';
  canvas.setAttribute('aria-hidden', 'true');
  container.append(canvas);

  const scene = new THREE.Scene();
  scene.background = canvasTex(4, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#080c2a'); gr.addColorStop(.45, '#17235a'); gr.addColorStop(.78, '#3a3f86'); gr.addColorStop(1, '#6a5aa0');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const camera = new THREE.PerspectiveCamera(36, 1.28, 0.1, 200);

  /* ----- lights ----- */
  scene.add(new THREE.HemisphereLight(0x9db4ff, 0x2a2040, 0.85));
  const moon = new THREE.DirectionalLight(0xb7c8ff, 1.5);
  moon.position.set(-7, 13, 9); moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  Object.assign(moon.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
  moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.03;
  scene.add(moon);

  /* ----- materials ----- */
  const bakedMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, roughness: 0.96, metalness: 0 });
  const soft = (c, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0, flatShading: true });
  const glowTex = radial([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.5)'], [1, 'rgba(255,255,255,0)']]);
  const puffTex = radial([[0, 'rgba(255,255,255,.9)'], [0.5, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]);

  /* ----- sky: stars + moon ----- */
  {
    const r = rng(7), n = 160, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, e = 0.15 + r() * 0.75;
      pos[i * 3] = Math.cos(a) * 70 * Math.cos(e) * 0.9; pos[i * 3 + 1] = 12 + Math.sin(e) * 40; pos[i * 3 + 2] = -45 - r() * 20;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, sizeAttenuation: true, map: glowTex, transparent: true, depthWrite: false, opacity: 0.9, blending: THREE.AdditiveBlending }));
    scene.add(stars);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.1, 48), new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false }));
    disc.position.set(-20, 12, -50); scene.add(disc);
    const halo = glowSprite(glowTex, 0xaec0ff, 22, 0.55); halo.position.copy(disc.position); halo.position.z += 0.1; scene.add(halo);
  }

  /* ----- the diorama root: everything that "pops up" hangs off here ----- */
  const root = new THREE.Group(); scene.add(root);
  const pops = []; // { o, t0, d, s }
  const focus = { g: null, v: 0, target: 0, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: 1 };
  function popIn(o, t0, d = 0.7, s = 1.9) { o.scale.setScalar(0.0001); pops.push({ o, t0, d, s }); return o; }

  /* plinth + snow slab */
  const base = new THREE.Group(); root.add(base);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 6.25, 0.5, 64), soft(0x2c1e16, 0.8)); plinth.position.y = -1.05; plinth.receiveShadow = true;
  const earth = new THREE.Mesh(new THREE.CylinderGeometry(6.05, 5.7, 1.0, 64), soft(0x4b3426, 1));
  earth.position.y = -0.55; earth.receiveShadow = true;
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(6.22, 6.12, 0.34, 64), snowMat); lip.position.y = -0.02; lip.receiveShadow = true; lip.castShadow = true;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 6.0, 0.3, 64), snowMat); top.position.y = 0.05; top.receiveShadow = true;
  base.add(plinth, earth, lip, top);
  // snow drifts
  {
    const r = rng(3);
    [[-3.6, -2.6, 1.6, .45], [3.6, -2.4, 1.9, .5], [0.2, -4.2, 2.2, .45], [-4.4, 1.4, 1.2, .32], [4.4, 2.0, 1.3, .34], [1.6, 3.9, 1.1, .26], [-1.8, 4.1, 1.0, .24]].forEach(([x, z, rad, h]) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 20, 12), snowMat);
      m.scale.set(1, h / rad, 1); m.position.set(x, 0.14, z); m.receiveShadow = true; m.castShadow = true; base.add(m);
    });
  }

  /* pines */
  const treeLayout = [];
  {
    const r = rng(11);
    for (let i = 0; i < 17; i++) {
      const a = lerp(Math.PI * 1.02, Math.PI * 1.98, i / 16) + (r() - .5) * .12;   // back arc
      const rad = 4.1 + r() * 1.1;
      treeLayout.push({ x: Math.cos(a) * rad * 1.05, z: Math.sin(a) * rad * .9 - .3, s: 0.8 + r() * 0.75, seed: i });
    }
    [[-5.0, 0.6, 0.9], [5.1, -0.2, 1.0], [-4.7, 2.6, 0.62], [4.9, 2.5, 0.6]].forEach(([x, z, s], i) => treeLayout.push({ x, z, s, seed: 40 + i }));
  }
  function pine(s, seed, tiers = 4, c1 = '#1c5a46', c2 = '#2d8660', snowCol = '#f6f9ff') {
    const r = rng(seed * 97 + 5), parts = [];
    const h = 2.7 * s, R = 1.0 * s;
    parts.push([new THREE.CylinderGeometry(0.13 * s, 0.19 * s, 0.7 * s, 6), '#5b3a26', [0, 0.35 * s, 0]]);
    for (let i = 0; i < tiers; i++) {
      const f = i / tiers, rad = R * (1 - f * 0.66), ht = h / tiers * 1.55, y = 0.55 * s + i * (h / tiers) * 0.72 + ht / 2;
      const col = new THREE.Color(c1).lerp(new THREE.Color(c2), 0.25 + r() * 0.5);
      parts.push([new THREE.ConeGeometry(rad, ht, 7), col, [0, y, 0], [0, r() * TAU, 0]]);
      parts.push([new THREE.ConeGeometry(rad * 0.8, ht * 0.62, 7), snowCol, [0, y + ht * 0.2, 0], [0, r() * TAU, 0]]);
    }
    const m = bake(parts, bakedMat); m.rotation.y = r() * TAU;
    return m;
  }
  const pineGroup = new THREE.Group(); base.add(pineGroup);
  treeLayout.forEach((t, i) => {
    const m = pine(t.s, t.seed, t.s > 1.1 ? 5 : 4);
    m.position.set(t.x, 0.15, t.z);
    pineGroup.add(m);
    popIn(m, 0.55 + (i % 9) * 0.06 + Math.floor(i / 9) * 0.05, 0.75, 2.1);
  });

  /* the cabin */
  const cabin = new THREE.Group(); cabin.position.set(-0.9, 0.2, -1.3); cabin.rotation.y = 0.26; base.add(cabin);
  const plank = canvasTex(256, 128, (g, w, h) => {
    const tones = ['#8d5b3a', '#7e4f31', '#94623f', '#865535'];
    for (let y = 0; y < 8; y++) { g.fillStyle = tones[y % 4]; g.fillRect(0, y * 16, w, 16); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, y * 16 + 14, w, 2); g.fillStyle = 'rgba(255,220,170,.10)'; g.fillRect(0, y * 16, w, 2);
      for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(((y * 53 + k * 71) % 250), y * 16 + 5, 22, 2); } }
  });
  plank.wrapS = plank.wrapT = THREE.RepeatWrapping; plank.repeat.set(2, 1);
  const wallMat = new THREE.MeshStandardMaterial({ map: plank, roughness: 0.95 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.7, 2.5), wallMat); body.position.y = 0.85; body.castShadow = body.receiveShadow = true; cabin.add(body);
  // gable ends
  {
    const sh = new THREE.Shape(); sh.moveTo(-1.7, 0); sh.lineTo(1.7, 0); sh.lineTo(0, 1.0); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 2.5, bevelEnabled: false }); g.translate(0, 0, -1.25);
    const gable = new THREE.Mesh(g, wallMat); gable.position.y = 1.7; gable.castShadow = true; cabin.add(gable);
  }
  // roof
  const roofMat = soft(0x4a2c24, 0.9);
  const ang = Math.atan2(1.0, 1.7), slope = Math.hypot(1.7, 1.0) + 0.45;
  for (const sgn of [-1, 1]) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(slope, 0.16, 2.95), roofMat);
    roof.position.set(sgn * 0.88, 2.22, 0); roof.rotation.z = -sgn * ang; roof.castShadow = roof.receiveShadow = true; cabin.add(roof);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(slope * 0.98, 0.26, 3.0), snowMat);
    cap.position.set(sgn * 0.88 - sgn * 0.02, 2.36, 0); cap.rotation.z = -sgn * ang; cap.castShadow = cap.receiveShadow = true; cabin.add(cap);
  }
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 3.0), snowMat); ridge.position.y = 2.7; cabin.add(ridge);
  // chimney
  const chim = new THREE.Group(); chim.position.set(0.95, 2.2, -0.4);
  const stone = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.3, 0.62), soft(0x767c8c)); stone.position.y = 0.45; stone.castShadow = true;
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.2, 0.78), snowMat); chimCap.position.y = 1.15; chimCap.castShadow = true;
  chim.add(stone, chimCap); cabin.add(chim);
  // windows + door (front is +z)
  const winMat = new THREE.MeshStandardMaterial({ color: 0x3a2a10, emissive: 0xffb445, emissiveIntensity: 0, roughness: 0.6 });
  const frameMat = soft(0x3b2416, 0.8);
  const windows = [];
  let leftWin = null, leftPane = null, leftGlow = null; const leftBars = [];
  [-1.05, 1.05].forEach((x) => {
    const w = new THREE.Group(); w.position.set(x, 1.0, 1.26);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.62, 0.05), winMat); w.add(pane);
    if (x < 0) { leftWin = w; leftPane = pane; }
    [[0.82, 0.07, 0, 0.35], [0.82, 0.07, 0, -0.35], [0.07, 0.7, 0.4, 0], [0.07, 0.7, -0.4, 0], [0.04, 0.62, 0, 0], [0.72, 0.04, 0, 0]].forEach(([a, b, px, py]) => {
      const f = new THREE.Mesh(new THREE.BoxGeometry(a, b, 0.08), frameMat); f.position.set(px, py, 0.02); w.add(f);
      if (x < 0 && a === 0.04 || x < 0 && b === 0.04) leftBars.push(f);
    });
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.16), snowMat); sill.position.set(0, -0.37, 0.08); w.add(sill);
    const gl = glowSprite(glowTex, 0xffb445, 1.9, 0); gl.position.set(0, 0, 0.12); w.add(gl); windows.push(gl); if (x < 0) leftGlow = gl;
    cabin.add(w);
  });
  const doorPivot = new THREE.Group(); doorPivot.position.set(-0.31, 0.55, 1.27); cabin.add(doorPivot);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.1, 0.07), soft(0x7a1f2b, 0.7)); door.position.set(0.31, 0, 0); door.castShadow = true; doorPivot.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffd36b, emissive: 0xffb445, emissiveIntensity: .7 })); knob.position.set(0.51, 0, 0.06); doorPivot.add(knob);
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.1), new THREE.MeshBasicMaterial({ color: 0xffb445 })); inside.position.set(0, 0.55, 1.262); inside.visible = false; cabin.add(inside);
  const spill = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 3.4), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffb445, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  spill.rotation.x = -Math.PI / 2; spill.position.set(0, 0.03, 2.9); cabin.add(spill);
  const porchLamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffe2a0 })); porchLamp.position.set(0.55, 1.35, 1.34); cabin.add(porchLamp);
  const pl = glowSprite(glowTex, 0xffc766, 1.1, 0); pl.position.copy(porchLamp.position); cabin.add(pl);
  // roof-edge fairy lights
  const bulbCols = [0xff4d5a, 0xffc94d, 0x4dd7ff, 0x6dff8e];
  const bulbs = [];
  for (let i = 0; i < 12; i++) {
    const bx = lerp(-1.7, 1.7, i / 11), by = 1.72 - Math.abs(bx) * 0; // along the eave
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: bulbCols[i % 4], transparent: true }));
    b.position.set(bx, 1.66, 1.3); cabin.add(b); bulbs.push(b);
  }
  const warm = new THREE.PointLight(0xffa94d, 0, 11, 1.6); warm.position.set(0, 1.0, 3.0); cabin.add(warm);
  popIn(cabin, 1.15, 0.9, 1.6);
  // smoke
  const puffs = [];
  for (let i = 0; i < 9; i++) {
    const p = glowSprite(puffTex, 0xcfd6ee, 0.6, 0); p.material.blending = THREE.NormalBlending;
    chim.add(p); puffs.push({ p, ph: i / 9 });
  }

  /* stepping stones from the door to the front */
  {
    const stoneMat = soft(0xb9c2d8, 1);
    for (let i = 0; i < 6; i++) {
      const t = i / 5, x = -0.9 + 0.2 + Math.sin(t * 2.4) * 1.0 * (0.4 + t), z = -0.1 + t * 4.4;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.3 - t * .03, 0.32 - t * .03, 0.09, 9), stoneMat);
      st.position.set(x, 0.24, z); st.rotation.y = i; st.receiveShadow = true; st.castShadow = true; base.add(st);
    }
  }

  /* the lit tree (front left) */
  const xtree = new THREE.Group(); xtree.position.set(-3.5, 0.2, 1.9); base.add(xtree);
  {
    const parts = [[new THREE.CylinderGeometry(0.14, 0.2, 0.5, 6), '#5b3a26', [0, 0.25, 0]]];
    const r = rng(5);
    for (let i = 0; i < 5; i++) {
      const rad = 1.15 - i * 0.2, ht = 1.0, y = 0.5 + i * 0.6 + ht / 2;
      parts.push([new THREE.ConeGeometry(rad, ht, 9), new THREE.Color('#1f7a52').lerp(new THREE.Color('#33a36b'), r()), [0, y, 0], [0, r(), 0]]);
    }
    xtree.add(bake(parts, bakedMat));
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshBasicMaterial({ color: 0xffe27a })); star.position.y = 3.65; xtree.add(star);
    const sg = glowSprite(glowTex, 0xffd36b, 1.6, 0.9); sg.position.y = 3.65; xtree.add(sg);
    xtree.userData.star = star; xtree.userData.sg = sg;
    xtree.userData.lights = [];
    for (let i = 0; i < 22; i++) {
      const f = i / 22, y = 0.8 + f * 2.5, rad = (1.1 - f * 0.95) + 0.03, a = f * 18 + 0.5;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshBasicMaterial({ color: bulbCols[i % 4] }));
      b.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad); xtree.add(b); xtree.userData.lights.push(b);
      if (i % 3 === 0) { const gg = glowSprite(glowTex, bulbCols[i % 4], 0.5, 0.55); gg.position.copy(b.position); xtree.add(gg); }
    }
    const tl = new THREE.PointLight(0xffd9a0, 0, 7, 1.7); tl.position.set(0, 2.2, 1.0); xtree.add(tl); xtree.userData.light = tl;
    // presents
    [[0.9, 0.55, 0.45, '#c8323f', 0.4], [1.5, 0.15, 0.36, '#2f9a7a', -0.3], [0.5, 0.95, 0.3, '#e0a82e', 0.8]].forEach(([x, z, s, col, ry]) => {
      const g = new THREE.Group(); g.position.set(-0.2 + x * 0.9, 0.0, z + 0.9); g.rotation.y = ry;
      const bx = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.9, s), soft(col, .7)); bx.position.y = s * 0.45; bx.castShadow = true;
      const rb1 = new THREE.Mesh(new THREE.BoxGeometry(s * 1.04, s * 0.92, s * 0.16), soft(0xfff2c9, .6)); rb1.position.y = s * 0.45;
      const rb2 = new THREE.Mesh(new THREE.BoxGeometry(s * 0.16, s * 0.92, s * 1.04), soft(0xfff2c9, .6)); rb2.position.y = s * 0.45;
      g.add(bx, rb1, rb2); xtree.add(g);
    });
  }
  popIn(xtree, 1.7, 0.8, 1.9);

  /* snowman (front right) */
  const snowman = new THREE.Group(); snowman.position.set(3.1, 0.2, 2.1); snowman.rotation.y = -0.5; base.add(snowman);
  {
    const sm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    [[0, 0.62, 0.66], [0, 1.52, 0.48], [0, 2.14, 0.34]].forEach(([x, y, r]) => { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), sm); s.position.set(x, y, 0); s.castShadow = s.receiveShadow = true; snowman.add(s); });
    const eyeM = new THREE.MeshStandardMaterial({ color: 0x15151b, roughness: .5 });
    [-0.12, 0.12].forEach((x) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), eyeM); e.position.set(x, 2.22, 0.31); snowman.add(e); });
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 8), soft(0xff7a1a, .6)); nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.14, 0.47); snowman.add(nose);
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeM); b.position.set(0, 1.62 - i * 0.2, 0.46 - i * 0.02); snowman.add(b); }
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.075, 8, 20), soft(0xd43a46, .8)); scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.86; snowman.add(scarf);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.05), soft(0xd43a46, .8)); tail.position.set(0.18, 1.66, 0.28); tail.rotation.z = 0.15; snowman.add(tail);
    const hat = new THREE.Group(); hat.position.y = 2.43;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 16), soft(0x16161c, .5)); const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.34, 16), soft(0x16161c, .5)); crown.position.y = 0.2;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.07, 16), soft(0xc8323f, .6)); band.position.y = 0.09; hat.add(brim, crown, band); hat.rotation.z = 0.08; snowman.add(hat);
    [-1, 1].forEach((sg) => { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.9, 5), soft(0x5b3a26)); a.position.set(sg * 0.62, 1.62, 0); a.rotation.z = sg * -1.05; a.userData.base = a.rotation.z; a.userData.y = a.position.y; (snowman.userData.arms = snowman.userData.arms || []).push([sg, a]); snowman.add(a); });
  }
  popIn(snowman, 2.0, 0.8, 2.2);
  cabin.userData.tap = 'door'; xtree.userData.tap = 'tree'; snowman.userData.tap = 'snowman';
  const hot = {};
  [['door', cabin, [0.45, 0.62, 1.5]], ['snowman', snowman, [0.1, 1.55, 0.7]], ['tree', xtree, [0.55, 1.7, 0.95]]].forEach(([k, parent, pos]) => {
    const sp = glowSprite(glowTex, 0xfff0c0, 0.7, 0); sp.position.set(...pos); parent.add(sp); hot[k] = { sp, fade: 1 };
  });

  /* sign in the snow: the recipient's name in fairy lights */
  const sign = new THREE.Group(); sign.position.set(1.7, 0.2, 4.25); sign.rotation.y = -0.1; base.add(sign);
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x3a2518, roughness: 0.85 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.9, 0.1), boardMat); board.position.y = 0.78; board.castShadow = true; sign.add(board);
  [-1.2, 1.2].forEach((x) => { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.8, 6), soft(0x5b3a26)); post.position.set(x, 0.4, -0.02); post.castShadow = true; sign.add(post); });
  const bulbMats = [0, 1].map(() => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  const bulbPlanes = bulbMats.map((m) => { const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.86, 0.78), m); pl.position.set(0, 0.78, 0.07); sign.add(pl); return pl; });
  let signName = null;
  function setName(raw) {
    const name = String(raw || '').trim().toUpperCase().slice(0, 16);
    if (name === signName) return; signName = name;
    sign.visible = !!name; if (!name) return;
    const W = 1024, H = 280, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); let fs = 260;
    const fam = '"YLT Display", Georgia, serif';
    g.font = `800 ${fs}px ${fam}`; while (g.measureText(name).width > W - 70 && fs > 50) { fs -= 6; g.font = `800 ${fs}px ${fam}`; }
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, W / 2, H / 2 + fs * 0.04);
    const img = g.getImageData(0, 0, W, H).data, step = 10, cols = ['#ffd36b', '#ff6b78', '#7fe0ff', '#9dff9a'];
    const layers = [0, 1].map(() => { const lc = document.createElement('canvas'); lc.width = W; lc.height = H; return lc.getContext('2d'); });
    let n = 0;
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) {
      if (img[((y | 0) * W + (x | 0)) * 4 + 3] > 128) {
        const L = layers[n++ % 2], col = cols[(n >> 1) % 4];
        const gr = L.createRadialGradient(x, y, 0, x, y, 10); gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
        L.fillStyle = gr; L.beginPath(); L.arc(x, y, 10, 0, 6.3); L.fill();
      }
    }
    layers.forEach((L, i) => { if (bulbMats[i].map) bulbMats[i].map.dispose(); const t = new THREE.CanvasTexture(L.canvas); t.colorSpace = THREE.SRGBColorSpace; bulbMats[i].map = t; bulbMats[i].needsUpdate = true; });
  }
  popIn(sign, 2.3, 0.7, 2);
  setName(opts.name);

  /* the first photo glows in the cabin window */
  const photoMat = new THREE.MeshBasicMaterial({ color: 0xffe2b8 });
  let windowPhoto = false;
  function setWindowPhoto(url) {
    windowPhoto = !!url; leftBars.forEach((b) => { b.visible = !url; });
    if (!url) { leftPane.material = winMat; leftWin.scale.setScalar(1); return; }
    leftWin.scale.set(1.45, 1.45, 1); leftWin.position.y = 1.08;
    new THREE.TextureLoader().load(url, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      const ia = t.image.width / t.image.height, pa = 0.72 / 0.62;
      if (ia > pa) { t.repeat.x = pa / ia; t.offset.x = (1 - t.repeat.x) / 2; } else { t.repeat.y = ia / pa; t.offset.y = (1 - t.repeat.y) / 2; }
      if (photoMat.map) photoMat.map.dispose(); photoMat.map = t; photoMat.needsUpdate = true; leftPane.material = photoMat;
    });
  }

  /* sender photos: standing polaroids */
  const photoGroup = new THREE.Group(); base.add(photoGroup);
  const loader = new THREE.TextureLoader();
  const photoSpots = { 1: [[-2.5, 3.6, 0.14]], 2: [[-2.7, 3.6, 0.14], [-0.2, 3.9, -0.03]], 3: [[-2.9, 3.5, 0.16], [-1.0, 3.9, 0.04], [0.9, 3.9, -0.06]] };
  let photoUrls = [];
  function setPhotos(urls, animate) {
    const same = JSON.stringify(urls) === JSON.stringify(photoUrls);
    if (same) return; photoUrls = urls.slice(0, 3);
    const stand = photoUrls;
    if (focus.g) { focus.g = null; focus.target = 0; focus.v = 0; if (opts.onFocus) opts.onFocus(false); }
    for (let i = photoGroup.children.length - 1; i >= 0; i--) { const c = photoGroup.children[i]; photoGroup.remove(c); c.traverse((o) => { if (o.material && o.material.map) o.material.map.dispose(); }); }
    for (let i = pops.length - 1; i >= 0; i--) if (pops[i].photo) pops.splice(i, 1);
    const spots = photoSpots[stand.length] || [];
    stand.forEach((u, i) => {
      const [x, z, ry] = spots[i];
      const g = new THREE.Group(); g.position.set(x, 0.2, z); g.rotation.y = ry;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.6, 0.05), soft(0xfffaf0, .7)); frame.position.y = 0.95; frame.rotation.x = -0.14; frame.castShadow = true;
      const pm = new THREE.MeshBasicMaterial({ color: 0x888888 });
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), pm); pic.position.set(0, 0.18, 0.03); frame.add(pic);
      loader.load(u, (t) => { t.colorSpace = THREE.SRGBColorSpace; const ia = t.image.width / t.image.height; pic.scale.set(ia >= 1 ? 1 : ia, ia >= 1 ? 1 / ia : 1, 1); g.userData.pw = 1.15 * (ia >= 1 ? 1 : ia); g.userData.ph = 1.15 * (ia >= 1 ? 1 / ia : 1); pm.map = t; pm.color.set(0xffffff); pm.needsUpdate = true; });
      const tape = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.02), new THREE.MeshBasicMaterial({ color: 0xf1e3a8, transparent: true, opacity: .75 })); tape.position.set(0, 0.76, 0.04); tape.rotation.z = 0.06; frame.add(tape);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.4), soft(0xe9e1cf)); foot.position.set(0, 0.14, -0.12); g.add(foot);
      g.userData.tap = 'photo'; g.add(frame); photoGroup.add(g);
      const rec = { o: g, t0: animate ? 2.5 + i * 0.18 : 0, d: animate ? 0.7 : 0.001, s: 2, photo: true };
      g.scale.setScalar(animate ? 0.0001 : 1); pops.push(rec);
    });
  }

  /* falling snow */
  const FLAKES = 420;
  const snowPos = new Float32Array(FLAKES * 3), snowSeed = new Float32Array(FLAKES * 2);
  { const r = rng(21); for (let i = 0; i < FLAKES; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 9; snowPos[i * 3] = Math.cos(a) * d; snowPos[i * 3 + 1] = r() * 11; snowPos[i * 3 + 2] = Math.sin(a) * d * 0.9; snowSeed[i * 2] = 0.5 + r() * 0.9; snowSeed[i * 2 + 1] = r() * TAU; } }
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const flakeMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, map: glowTex, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true });
  const flakes = new THREE.Points(snowGeo, flakeMat); flakes.frustumCulled = false; root.add(flakes);

  /* ----- camera, sizing, interaction ----- */
  let drag = 0, dragVel = 0, dragging = false, lastX = 0;
  let downX = 0, downY = 0, downT = 0, moved = 0;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let doorV = 0, doorTarget = 0, doorCloseAt = 0, waveEnd = -9, boost = 0, lastTime = 0, tapped = false;
  function tapAt(ox, oy) {
    if (focus.g && focus.target === 1) { focus.target = 0; if (opts.onFocus) opts.onFocus(false); pulse(1800); return true; }
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    ndc.set((ox / w) * 2 - 1, -(oy / h) * 2 + 1); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(root.children, true).find((i) => i.object.visible !== false && i.object.type !== 'Points');
    if (!hit) return false;
    let o = hit.object, kind = null, holder = null; while (o && !kind) { kind = o.userData && o.userData.tap; if (kind) holder = o; o = o.parent; }
    if (!kind) return false;
    const now = performance.now() / 1000; tapped = true;
    if (kind === 'door') { doorTarget = doorTarget ? 0 : 1; doorCloseAt = now + 4.5; }
    else if (kind === 'snowman') waveEnd = now + 2.4;
    else if (kind === 'tree') boost = 1;
    else if (kind === 'photo' && holder) {
      focus.g = holder; focus.target = 1; focus.v = 0; focus.pos.copy(holder.position); focus.quat.copy(holder.quaternion); focus.scale = holder.scale.x || 1;
      if (opts.onFocus) opts.onFocus(true);
    }
    if (hot[kind]) hot[kind].fade = 0;
    pulse(5200); return true;
  }
  function pulse(ms) {
    if (running) return;
    running = true; t0 = performance.now() - 99000; cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    setTimeout(() => { if (still) { running = false; cancelAnimationFrame(raf); draw(99); } }, ms);
  }
  function toLocal(cx, cy) { const r = canvas.getBoundingClientRect(); return [(cx - r.left) / (r.width || 1) * canvas.clientWidth, (cy - r.top) / (r.height || 1) * canvas.clientHeight]; }
  function pointer(type, e) {
    if (type === 'down') { dragging = true; lastX = downX = e.clientX; downY = e.clientY; downT = performance.now(); moved = 0; }
    else if (type === 'move') { if (!dragging) return; moved = Math.max(moved, Math.hypot(e.clientX - downX, e.clientY - downY)); drag = clamp(drag + (e.clientX - lastX) * 0.006, -0.7, 0.7); lastX = e.clientX; }
    else { if (dragging && type === 'up' && moved < 10 && performance.now() - downT < 700) { const [ox, oy] = toLocal(e.clientX, e.clientY); [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12]].some(([dx, dy]) => tapAt(ox + dx, oy + dy)); } dragging = false; }
  }
  function onDown(e) { dragging = true; lastX = e.clientX; downX = e.clientX; downY = e.clientY; downT = performance.now(); moved = 0; canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); }
  function onMove(e) { if (!dragging) return; moved = Math.max(moved, Math.hypot(e.clientX - downX, e.clientY - downY)); drag = clamp(drag + (e.clientX - lastX) * 0.006, -0.7, 0.7); lastX = e.clientX; }
  function onUp(e) { if (dragging && e && e.type === 'pointerup' && moved < 8 && performance.now() - downT < 600) tapAt(e.offsetX, e.offsetY); dragging = false; }
  canvas.style.touchAction = 'pan-y';

  function resize() {
    const w = Math.max(2, container.clientWidth), h = Math.max(2, container.clientHeight);
    renderer.setSize(w, h, false); canvas.style.width = '100%'; canvas.style.height = '100%';
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(() => { resize(); if (!running) draw(lastT); }); ro.observe(container);

  /* ----- the clock ----- */
  let running = false, raf = 0, t0 = 0, lastT = 99, started = false, delay = 0;
  const still = opts.reduce;
  function frameAt(t, time) {
    // pop-up entrance
    const baseT = clamp(t / 1.1);
    base.position.y = lerp(-2.4, 0, back(baseT, 1.4)); base.rotation.x = lerp(-0.9, 0, back(baseT, 1.2)); base.scale.setScalar(lerp(0.82, 1, outCubic(baseT)));
    pops.forEach((p) => { if (p.o === focus.g) return; const k = p.d <= 0.002 ? 1 : (t - p.t0) / p.d; p.o.scale.setScalar(k <= 0 ? 0.0001 : Math.max(0.0001, back(k, p.s))); });
    const lit = clamp((t - 1.7) / 0.9), lit2 = clamp((t - 2.2) / 0.9);
    winMat.emissiveIntensity = 1.9 * lit; windows.forEach((g) => { g.material.opacity = 0.75 * lit * (0.92 + 0.08 * Math.sin(time * 5.3)); });
    pl.material.opacity = 0.8 * lit; warm.intensity = 14 * lit * (0.94 + 0.06 * Math.sin(time * 7.1) * Math.sin(time * 3.3));
    xtree.userData.light.intensity = 9 * lit2; xtree.userData.star.rotation.y = time * 0.9; xtree.userData.sg.material.opacity = 0.9 * lit2 * (0.85 + 0.15 * Math.sin(time * 3));
    bulbs.forEach((b, i) => { b.material.opacity = lit2 * (0.55 + 0.45 * Math.sin(time * 3.1 + i * 1.7)); });
    xtree.userData.lights.forEach((b, i) => { b.scale.setScalar(0.8 + 0.35 * (0.5 + 0.5 * Math.sin(time * 3.4 + i * 2.1)) * lit2); });
    snowman.rotation.z = Math.sin(time * 1.1) * 0.015;
    const dt = Math.min(0.05, Math.max(0, time - (lastTime || time))); lastTime = time;
    if (doorTarget && time > doorCloseAt && doorCloseAt) doorTarget = 0;
    doorV += (doorTarget - doorV) * Math.min(1, dt * 5.5);
    doorPivot.rotation.y = -1.9 * doorV; inside.visible = doorV > 0.03; spill.material.opacity = 0.7 * doorV; warm.intensity += 12 * doorV;
    const wv = clamp((waveEnd - time) / 2.4);
    snowman.position.y = 0.2 + Math.abs(Math.sin(time * 9)) * 0.16 * wv;
    (snowman.userData.arms || []).forEach(([sg, a]) => { a.rotation.z = a.userData.base + (sg > 0 ? Math.sin(time * 13) * 0.38 * wv - 0.5 * wv : Math.sin(time * 11) * 0.12 * wv); });
    boost = Math.max(0, boost - dt / 2.2);
    xtree.userData.light.intensity += 26 * boost; xtree.userData.sg.scale.setScalar(1.6 + 2.4 * boost); xtree.userData.star.scale.setScalar(1 + 0.9 * boost);
    xtree.userData.lights.forEach((b, i) => { b.scale.multiplyScalar(1 + 0.8 * boost * (0.5 + 0.5 * Math.sin(time * 18 + i))); });
    bulbMats[0].opacity = 0.95 * clamp((t - 2.6) / 0.6) * (0.55 + 0.45 * Math.sin(time * 2.6));
    bulbMats[1].opacity = 0.95 * clamp((t - 2.6) / 0.6) * (0.55 + 0.45 * Math.sin(time * 2.6 + Math.PI));
    if (windowPhoto) leftGlow.material.opacity *= 0.28;
    Object.values(hot).forEach((h) => { h.fade += ((tapped ? 0 : 1) * (t > 3.2 && t < 40 ? 1 : 0) - h.fade) * Math.min(1, dt * 2); h.sp.material.opacity = 0.85 * h.fade * (0.5 + 0.5 * Math.sin(time * 3.2)); h.sp.scale.setScalar(0.5 + 0.25 * Math.sin(time * 3.2)); });
    // chimney smoke
    puffs.forEach(({ p, ph }) => {
      const k = ((time * 0.16 + ph) % 1) * clamp((t - 1.5) / 0.8);
      p.position.set(Math.sin(k * 5 + ph * 9) * 0.1 + k * 0.7, 0.75 + k * 2.6, 0);
      const s = 0.35 + k * 1.2; p.scale.set(s, s, 1);
      p.material.opacity = Math.sin(k * Math.PI) * 0.42 * clamp((t - 1.5) / 0.8);
    });
    // snow
    flakeMat.opacity = 0.9 * clamp((t - 0.9) / 0.8);
    const arr = snowGeo.attributes.position.array;
    for (let i = 0; i < FLAKES; i++) {
      const sp = snowSeed[i * 2], ph = snowSeed[i * 2 + 1];
      let y = arr[i * 3 + 1] - sp * 0.012 * (still ? 0 : 1); if (y < 0.1) y += 11; arr[i * 3 + 1] = y;
      arr[i * 3] += Math.sin(time * 0.6 + ph) * 0.0018 * (still ? 0 : 1);
    }
    snowGeo.attributes.position.needsUpdate = true;
    // camera orbit
    const ang = Math.sin(time * 0.22) * 0.16 + drag;
    const R = Math.max(17.2, 7.6 / (0.325 * camera.aspect));
    camera.position.set(Math.sin(ang) * R, 7.0, Math.cos(ang) * R);
    camera.lookAt(0, opts.lookY == null ? (camera.aspect < 1.2 ? 5.6 : 3.9) : opts.lookY, 0);
    if (focus.g) {
      focus.v += (focus.target - focus.v) * Math.min(1, dt * 6.5);
      const g = focus.g, par = g.parent;
      if (focus.target === 0 && focus.v < 0.004) { g.position.copy(focus.pos); g.quaternion.copy(focus.quat); g.scale.setScalar(focus.scale); focus.g = null; focus.v = 0; }
      else {
        const e = focus.v * focus.v * (3 - 2 * focus.v);
        camera.updateMatrixWorld(); par.updateWorldMatrix(true, false);
        const D = 9, visH = 2 * D * Math.tan(camera.fov * Math.PI / 360), visW = visH * camera.aspect;
        const S = Math.min(0.94 * visW / (g.userData.pw || 1.15), 0.9 * visH / (g.userData.ph || 1.15));
        const wp = new THREE.Vector3(); camera.getWorldDirection(wp); wp.multiplyScalar(D).add(camera.position);
        const lp = par.worldToLocal(wp);
        const pq = new THREE.Quaternion(); par.getWorldQuaternion(pq);
        const lq = pq.invert().multiply(camera.quaternion);
        lp.sub(new THREE.Vector3(0, 1.12 * S, 0).applyQuaternion(lq));   // the frame's middle (not its foot) lands on screen centre
        g.position.lerpVectors(focus.pos, lp, e); g.quaternion.slerpQuaternions(focus.quat, lq, e); g.scale.setScalar(lerp(focus.scale, S, e));
      }
    }
  }
  function draw(t) { frameAt(t, performance.now() / 1000); renderer.render(scene, camera); }
  function loop(now) {
    if (!running) return;
    if (!dragging) drag *= 0.94;                       // ease back to centre after a drag
    lastT = (now - t0) / 1000;
    draw(Math.max(0, lastT));
    raf = requestAnimationFrame(loop);
  }

  resize();
  setPhotos(opts.photos, true);
  draw(0);                                              // first frame: the base only, off-screen below
  function start(delayMs) {
    if (started) return; started = true;
    if (still) { lastT = 99; if (photoUrls.length) setPhotos(photoUrls.slice(), false); draw(99); return; }
    running = true; t0 = performance.now() + (delayMs || 0); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }
  return {
    start, resize, setName, pointer, setPhotos: (u) => setPhotos(u, started && !still),
    reset() { running = false; started = false; cancelAnimationFrame(raf); drag = 0; lastT = 0; draw(0); },
    pause() { running = false; cancelAnimationFrame(raf); },
    resume() { if (started && !still && !running) { running = true; t0 = performance.now() - Math.max(0, lastT) * 1000; raf = requestAnimationFrame(loop); } },
    renderStill(t) { started = true; running = false; cancelAnimationFrame(raf); lastT = t == null ? 99 : t; draw(lastT); return canvas; },
    dispose() { running = false; cancelAnimationFrame(raf); ro.disconnect(); scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); } }); renderer.dispose(); renderer.forceContextLoss && renderer.forceContextLoss(); canvas.remove(); },
    canvas,
  };
}

window.YLT3D = { supported, create };
