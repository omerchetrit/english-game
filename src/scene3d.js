/* Spell City 3D world (three.js). Replaces the 2D canvas scene when WebGL is available; same G.scene* API.
   Build: npm run build  ->  js/scene3d.js */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const G = window.G;
const fallback = { init: G.sceneInit, setCity: G.sceneSetCity, rebuild: G.sceneRebuild, focus: G.sceneFocus, boost: G.sceneBoost, bump: G.sceneBump, cruise: G.sceneCruise, preview: G.drawPreview };

const CITIES = {
  city_downtown: { sky: ['#03020c', '#150a35', '#4a1058', '#c23a6e'], fog: '#1a0b33', fogD: 0.011, win: ['#ffd9a0', '#9fe8ff', '#ff9be6', '#fff1d0'], neon: ['#ff3df0', '#22e5ff', '#ffe03d', '#7dff3a'], hs: 1, rain: true, moon: true, lamp: '#ffd9a0', amb: '#5a4a9a' },
  city_harbor: { sky: ['#01060f', '#052040', '#0b4763', '#2aa8b0'], fog: '#062236', fogD: 0.012, win: ['#ffe9b8', '#8ff7ff', '#d0f0ff'], neon: ['#22e5ff', '#ffb02e', '#ff3df0'], hs: 0.75, rain: false, moon: true, lamp: '#bfefff', amb: '#3a7a9a' },
  city_desert: { sky: ['#0d0424', '#4b0f5e', '#d1366a', '#ffa23f'], fog: '#5a1848', fogD: 0.008, win: ['#ffcf7b', '#ffb060'], neon: ['#ff7a2e', '#ff3df0', '#ffe03d'], hs: 0.4, rain: false, sun: true, lamp: '#ffb070', amb: '#b0507a' },
  city_sky: { sky: ['#0a1648', '#3b3f9e', '#c46cc9', '#ffd1e8'], fog: '#6a5aa8', fogD: 0.007, win: ['#fff3c4', '#c9f6ff', '#ffd0f0'], neon: ['#22e5ff', '#ff6ad5', '#ffffff'], hs: 1.5, rain: false, lamp: '#e8f4ff', amb: '#9a8ad8' },
  city_aurora: { sky: ['#01050c', '#031a30', '#0a3545', '#1a6a5c'], fog: '#04202c', fogD: 0.010, win: ['#bfffe9', '#ffe7a8'], neon: ['#3dffb5', '#b46bff', '#22e5ff'], hs: 0.55, rain: false, aurora: true, moon: true, lamp: '#bfffe9', amb: '#2a8a7a' }
};

/* ---------- small helpers ---------- */
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647, (seed - 1) / 2147483646); }
function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
const glowTex = () => canvasTex(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
function cr(pts, t, k) { // Catmull-Rom on component k; pts sorted by [0]
  let i = 0; while (i < pts.length - 2 && t > pts[i + 1][0]) i++;
  const p0 = pts[Math.max(0, i - 1)][k], p1 = pts[i][k], p2 = pts[i + 1][k], p3 = pts[Math.min(pts.length - 1, i + 2)][k];
  const u = Math.min(1, Math.max(0, (t - pts[i][0]) / (pts[i + 1][0] - pts[i][0]))), u2 = u * u, u3 = u2 * u;
  return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (3 * p1 - p0 - 3 * p2 + p3) * u3);
}
const sp = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);

/* ---------- cars ---------- */
// body stations: [t (0 rear .. 1 front), half width, bottom y, deck y]; cab: [t, roof y]
const CARS = {
  car_scooter: { L: 3.5, body: [[0, .45, .5, .7], [.04, .74, .34, .86], [.2, .8, .26, .9], [.6, .8, .26, .88], [.85, .78, .28, .78], [.97, .66, .34, .64], [1, .4, .44, .56]], cab: [[.06, .84], [.16, 1.42], [.55, 1.46], [.8, .82]], cw: .9, wh: [.2, .8], r: .3, show: '#46d4ff' },
  car_coupe: { L: 4.4, body: [[0, .5, .5, .68], [.03, .84, .34, .84], [.15, .93, .26, .88], [.5, .94, .24, .86], [.8, .92, .26, .74], [.96, .8, .3, .6], [1, .5, .42, .52]], cab: [[.14, .86], [.3, 1.26], [.48, 1.28], [.7, .8]], cw: .84, wh: [.17, .81], r: .34, show: '#ff3b4e' },
  car_hatch: { L: 4.1, body: [[0, .55, .5, .8], [.03, .86, .34, .98], [.15, .92, .26, .98], [.5, .93, .24, .92], [.78, .92, .26, .8], [.95, .82, .3, .64], [1, .5, .42, .54]], cab: [[.02, .96], [.1, 1.38], [.5, 1.4], [.72, .84]], cw: .88, wh: [.18, .8], r: .34, show: '#b6ff2e', spoiler: true },
  car_racer: { L: 4.6, body: [[0, .55, .44, .6], [.03, .92, .28, .78], [.15, 1.0, .2, .8], [.5, 1.0, .18, .74], [.8, .98, .2, .6], [.96, .86, .22, .46], [1, .55, .3, .38]], cab: [[.2, .78], [.36, 1.08], [.5, 1.1], [.72, .66]], cw: .72, wh: [.16, .82], r: .35, show: '#ff7a2e', wing: true },
  car_muscle: { L: 4.9, body: [[0, .6, .5, .78], [.03, .92, .34, .9], [.15, .98, .28, .92], [.5, .98, .26, .92], [.8, .97, .28, .9], [.97, .92, .32, .8], [1, .7, .42, .7]], cab: [[.14, .9], [.26, 1.32], [.46, 1.34], [.6, .92]], cw: .84, wh: [.17, .82], r: .37, show: '#9b5cff', scoop: true },
  car_hover: { L: 4.6, body: [[0, .5, .5, .66], [.04, .9, .4, .8], [.2, 1.02, .34, .86], [.5, 1.04, .32, .84], [.8, .96, .34, .72], [.96, .7, .4, .58], [1, .3, .46, .52]], cab: [[.2, .84], [.36, 1.2], [.55, 1.2], [.8, .7]], cw: .7, wh: null, r: 0, show: '#22e5ff', hover: true },
  car_comet: { L: 4.8, body: [[0, .5, .42, .58], [.03, .94, .26, .74], [.15, 1.03, .19, .78], [.5, 1.03, .17, .72], [.8, 1.0, .19, .56], [.96, .86, .2, .42], [1, .5, .28, .34]], cab: [[.22, .76], [.38, 1.04], [.5, 1.05], [.74, .6]], cw: .7, wh: [.16, .82], r: .35, show: 'gold', wing: true, fins: true }
};

function loft(S, N, fn, colorFn) {
  const pos = [], idx = [], col = [];
  for (let i = 0; i < S; i++) for (let j = 0; j <= N; j++) {
    const p = fn(i / (S - 1), -Math.PI / 2 + (j / N) * Math.PI * 2); pos.push(p[0], p[1], p[2]);
    if (colorFn) { const c = colorFn(i / (S - 1)); col.push(c.r, c.g, c.b); }
  }
  for (let i = 0; i < S - 1; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + N + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (colorFn) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

function paintMaterial(paint) {
  const it = (paint && (paint[0] === '#' || paint === 'gold')) ? { color: paint } : (G.item(paint) || {});
  const c = it.color || '#e9eef7';
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.1 });
  if (c === 'sunset') { m.vertexColors = true; m.userData.grad = ['#ff2e7e', '#ff7a2e', '#ffe03d']; }
  else if (c === 'chrome') { m.color.set('#f2f6ff'); m.metalness = 1; m.roughness = 0.04; m.envMapIntensity = 2.2; }
  else if (c === 'gold') { m.color.set('#ffc040'); m.metalness = 1; m.roughness = 0.14; m.envMapIntensity = 2; }
  else m.color.set(c);
  return m;
}

const SHARED = {};
function shared() {
  if (SHARED.glass) return SHARED;
  SHARED.glass = new THREE.MeshPhysicalMaterial({ color: '#04060b', metalness: 0.9, roughness: 0.04, clearcoat: 1, envMapIntensity: 2 });
  SHARED.tire = new THREE.MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.9 });
  SHARED.rim = new THREE.MeshStandardMaterial({ color: '#cfd6e2', metalness: 1, roughness: 0.2, envMapIntensity: 1.6 });
  SHARED.black = new THREE.MeshStandardMaterial({ color: '#050507', roughness: 0.6 });
  SHARED.head = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4d0').multiplyScalar(2.5), toneMapped: false });
  SHARED.tail = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff0008').multiplyScalar(1.6), toneMapped: false });
  SHARED.jet = new THREE.MeshBasicMaterial({ color: new THREE.Color('#60e8ff').multiplyScalar(3), toneMapped: false });
  SHARED.glow = glowTex();
  return SHARED;
}

function buildCar(eq) {
  const P = CARS[eq.car] || CARS.car_scooter, S = shared(), g = new THREE.Group(), L = P.L;
  const paint = paintMaterial(eq.paint);
  const z = (t) => (0.5 - t) * L;
  const grad = paint.userData.grad && paint.userData.grad.map((c) => new THREE.Color(c));
  const body = new THREE.Mesh(loft(44, 28, (t, a) => {
    const f = Math.sqrt(Math.min(1, Math.min(t, 1 - t) / 0.02));
    const w = cr(P.body, t, 1) * (0.55 + 0.45 * f) * (f === 0 ? 0 : 1), yb = cr(P.body, t, 2), yd = Math.max(yb + 0.04, cr(P.body, t, 3));
    return [w * sp(Math.cos(a), 0.45), (yb + yd) / 2 + (yd - yb) / 2 * (f === 0 ? 0 : 0.6 + 0.4 * f) * sp(Math.sin(a), 0.55), z(t)];
  }, grad ? (t) => (t < 0.5 ? grad[0].clone().lerp(grad[1], t * 2) : grad[1].clone().lerp(grad[2], (t - 0.5) * 2)) : null), paint);
  g.add(body);
  // cabin (glass canopy)
  const c0 = P.cab[0][0], c1 = P.cab[P.cab.length - 1][0];
  g.add(new THREE.Mesh(loft(26, 20, (u, a) => {
    const t = c0 + (c1 - c0) * u, base = cr(P.body, t, 3) - 0.07, top = Math.max(base + 0.01, cr(P.cab, t, 1)), wc = cr(P.body, t, 1) * P.cw;
    const sy = sp(Math.sin(a), 0.6), k = (sy + 1) / 2;
    return [wc * (1 - 0.3 * k) * sp(Math.cos(a), 0.6), base + (top - base) * k, z(t)];
  }), S.glass));
  // roof panel in body color
  const tm = (P.cab[1][0] + P.cab[2][0]) / 2, roofW = cr(P.body, tm, 1) * P.cw * 0.62, roofY = (P.cab[1][1] + P.cab[2][1]) / 2;
  const roof = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), paint); roof.scale.set(roofW, 0.045, (P.cab[2][0] - P.cab[1][0]) * L * 0.62 + 0.15); roof.position.set(0, roofY - 0.012, z(tm)); g.add(roof);
  // wheels
  g.userData.wheels = [];
  if (P.wh) P.wh.forEach((t) => [-1, 1].forEach((s) => {
    const w = cr(P.body, t, 1), r = P.r;
    const wheel = new THREE.Group(); wheel.position.set(s * (w - 0.08), r, z(t)); wheel.name = 'wheel';
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.26, 32), S.tire); tire.rotation.z = Math.PI / 2; wheel.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.68, r * 0.68, 0.27, 24), S.black); rim.rotation.z = Math.PI / 2; wheel.add(rim);
    for (let k = 0; k < 5; k++) { const spk = new THREE.Mesh(new THREE.BoxGeometry(0.285, r * 1.25, 0.06), S.rim); spk.rotation.x = k * Math.PI / 5; wheel.add(spk); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.2, 0.3, 12), S.rim); hub.rotation.z = Math.PI / 2; wheel.add(hub);
    g.add(wheel); g.userData.wheels.push(wheel);
  }));
  // lights
  const fw = cr(P.body, 0.985, 1), fy = (cr(P.body, 0.97, 2) + cr(P.body, 0.97, 3)) / 2 + 0.06;
  [-1, 1].forEach((s) => { const h = new THREE.Mesh(new THREE.BoxGeometry(fw * 0.4, 0.06, 0.1), S.head); h.position.set(s * fw * 0.5, fy, z(0.983)); g.add(h); });
  const rw = cr(P.body, 0.03, 1), ry = (cr(P.body, 0.03, 2) + cr(P.body, 0.03, 3)) / 2 + 0.1;
  const tw = cr(P.body, 0.012, 1); const tail = new THREE.Mesh(new THREE.BoxGeometry(tw * 1.5, 0.05, 0.1), S.tail); tail.position.set(0, ry, z(0.014)); g.add(tail);
  // extras
  if (P.wing) { const wg = new THREE.Mesh(new THREE.BoxGeometry(rw * 2.1, 0.04, 0.34), S.black); wg.position.set(0, cr(P.body, 0.06, 3) + 0.3, z(0.05)); g.add(wg); [-1, 1].forEach((s) => { const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.2), S.black); st.position.set(s * rw * 0.6, cr(P.body, 0.06, 3) + 0.15, z(0.06)); g.add(st); }); }
  if (P.spoiler) { const s2 = new THREE.Mesh(new THREE.BoxGeometry(rw * 1.6, 0.04, 0.3), S.black); s2.position.set(0, P.cab[1][1] + 0.0, z(0.04)); g.add(s2); }
  if (P.scoop) { const sc = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.8), S.black); sc.position.set(0, cr(P.body, 0.78, 3) + 0.03, z(0.78)); g.add(sc); }
  if (P.fins) [-1, 1].forEach((s) => { const f = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.9), paint); f.position.set(s * rw * 0.85, cr(P.body, 0.1, 3) + 0.16, z(0.09)); f.rotation.x = 0.35; g.add(f); });
  if (P.hover) { [0.22, 0.78].forEach((t) => [-1, 1].forEach((s) => { const j = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.08, 20), S.jet); j.position.set(s * cr(P.body, t, 1) * 0.6, cr(P.body, t, 2) - 0.02, z(t)); g.add(j); })); }
  // boost flames
  g.userData.flames = [-1, 1].map((s) => { const f = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb040').multiplyScalar(4), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); f.rotation.x = Math.PI / 2; f.position.set(s * rw * 0.45, cr(P.body, 0.02, 2) + 0.12, z(0) + 0.5); f.visible = false; g.add(f); return f; });
  g.userData.hover = !!P.hover; g.userData.L = L; g.userData.frontZ = z(1); g.userData.paint = paint;
  return g;
}

/* ---------- world ---------- */
let renderer, composer, bloom, scene, camera, canvas, W = 0, H = 0, clock;
let city = CITIES.city_downtown, cityId = 'city_downtown';
let speed = 15, target = 15, boostT = 0, shake = 0, dist = 0, fovKick = 0, panelTop = 0, viewOff = 0, mode = 'show';
let car, carMirror, carKey = '', glowMesh, glowLight, headSpot, lampLight, shadowMesh;
let world = {}, scroll = [], PERIOD = 300, quality = 1.5, slow = 0, frames = 0;
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), camPos = new THREE.Vector3(3, 1.4, 5), camLook = new THREE.Vector3(0, 0.6, -1);

function windowTex(cols, rows, seed) {
  const r = rng(seed);
  return canvasTex(cols * 24, rows * 24, (x, w, h) => {
    x.fillStyle = '#07060e'; x.fillRect(0, 0, w, h);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const v = r(); if (v < 0.62) { x.fillStyle = 'rgba(22,24,40,1)'; }
      else { const b = 120 + Math.floor(r() * 135); x.fillStyle = `rgb(${b},${b},${b})`; }
      x.fillRect(i * 24 + 6, j * 24 + 5, 12, 15);
      if (v >= 0.62 && r() > 0.6) { x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(i * 24 + 5, j * 24 + 5 + r() * 8, 14, 6); }
    }
  });
}

function skyTex() {
  return canvasTex(8, 512, (x) => { const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, city.sky[0]); g.addColorStop(0.3, city.sky[1]); g.addColorStop(0.44, city.sky[2]); g.addColorStop(0.5, city.sky[3]); g.addColorStop(0.51, city.fog); g.addColorStop(1, city.fog); x.fillStyle = g; x.fillRect(0, 0, 8, 512); });
}

function signTex(word, color) {
  return canvasTex(512, 128, (x) => {
    x.fillStyle = 'rgba(4,3,12,.86)'; x.fillRect(0, 0, 512, 128); x.strokeStyle = color; x.lineWidth = 5; x.strokeRect(5, 5, 502, 118);
    let fs = 78; x.font = `${fs}px Bungee, "Arial Black", sans-serif`; const m = x.measureText(word).width; if (m > 460) fs *= 460 / m;
    x.font = `${fs}px Bungee, "Arial Black", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = color; x.shadowBlur = 22; x.fillStyle = color; x.fillText(word, 256, 68); x.fillText(word, 256, 68);
    x.shadowBlur = 0; x.fillStyle = 'rgba(255,255,255,.85)'; x.fillText(word, 256, 68);
  });
}

function buildEnv(rdr) {
  const pm = new THREE.PMREMGenerator(rdr || renderer), s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(city.sky[1]).multiplyScalar(0.7), side: THREE.BackSide })));
  const strip = (col, x, y, z, w, h, d, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k) })); m.position.set(x, y, z); s.add(m); };
  strip(city.neon[0], -14, 5, 0, 1, 3, 30, 1.6); strip(city.neon[1], 14, 5, 0, 1, 3, 30, 1.6);
  strip('#dfe6ff', 0, 18, 0, 14, 0.5, 14, 2.2); strip(city.lamp, 6, 12, 6, 3, 0.5, 3, 5); strip(city.lamp, 0, 14, -16, 3, 0.5, 3, 3); strip(city.lamp, 0, 14, 16, 3, 0.5, 3, 3);
  strip(city.sky[3], 0, 3, -40, 60, 4, 1, 0.9); strip(city.neon[2] || city.neon[0], 0, 6, 30, 10, 2, 1, 1.2);
  strip('#05050a', 0, -3, 0, 100, 1, 100, 1);
  const env = pm.fromScene(s, 0.03).texture; pm.dispose();
  if (rdr) return env;
  if (scene.environment) scene.environment.dispose();
  scene.environment = env; return env;
}

function buildWorld() {
  // dispose previous
  if (world.group) { scene.remove(world.group); world.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.map && !m.map.userData.keep) m.map.dispose(); m.dispose(); }); } }); }
  const grp = new THREE.Group(); scene.add(grp); world = { group: grp }; scroll = [];
  const r = rng(1234 + cityId.length * 77);
  scene.fog = new THREE.FogExp2(city.fog, city.fogD); scene.background = new THREE.Color(city.fog);
  buildEnv();
  // sky dome
  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex(), side: THREE.BackSide, fog: false, depthWrite: false })); sky.renderOrder = -10; grp.add(sky); world.sky = sky;
  // stars
  const sp2 = []; for (let i = 0; i < 500; i++) { const a = r() * Math.PI * 2, e = 0.12 + r() * 1.3; sp2.push(Math.cos(a) * Math.cos(e) * 400, Math.sin(e) * 400, Math.sin(a) * Math.cos(e) * 400); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp2, 3));
  grp.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 })));
  const S = shared();
  if (city.moon) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: S.glow, color: new THREE.Color('#fff6e0').multiplyScalar(2.2), fog: false, toneMapped: false })); m.scale.set(60, 60, 1); m.position.set(90, 120, -330); grp.add(m); }
  if (city.sun) { const t = canvasTex(256, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#fff08a'); g.addColorStop(1, '#ff2e7e'); x.fillStyle = g; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill(); x.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 7; k++) x.fillRect(0, 140 + k * 17, 256, 3 + k * 1.6); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false, toneMapped: false, color: new THREE.Color('#ffffff').multiplyScalar(1.6) })); m.position.set(0, 34, -390); grp.add(m); }
  if (city.aurora) { world.aur = []; for (let k = 0; k < 4; k++) { const t = canvasTex(64, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, k % 2 ? 'rgba(180,107,255,.8)' : 'rgba(61,255,181,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 256); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(420, 110, 24, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); m.position.set(-60 + k * 40, 110 + k * 14, -340 + k * 8); m.rotation.x = 0.25; grp.add(m); world.aur.push(m); } }
  // lights
  grp.add(new THREE.HemisphereLight(city.amb, '#05040a', 0.6));
  const moon = new THREE.DirectionalLight(city.sun ? '#ffb080' : '#9fb0ff', city.sun ? 2.2 : 1.6); moon.position.set(-30, 40, -40); grp.add(moon);
  const key = new THREE.DirectionalLight('#ffe8d0', 1.3); key.position.set(20, 18, 30); grp.add(key);
  // road (wet: semi-transparent over mirrored world)
  const roadTex = canvasTex(256, 1024, (x, w, h) => {
    x.fillStyle = '#0b0b10'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = 10 + Math.floor(Math.random() * 26); x.fillStyle = `rgb(${v},${v},${v + 4})`; x.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
    x.fillStyle = '#d8c98a'; for (let y = 0; y < h; y += 256) { x.fillRect(w * 0.333 - 2, y, 4, 128); x.fillRect(w * 0.667 - 2, y, 4, 128); }
    x.fillStyle = '#b8b8c0'; x.fillRect(6, 0, 3, h); x.fillRect(w - 9, 0, 3, h);
  }, { repeat: true }); roadTex.repeat.set(1, PERIOD / 24);
  const puddle = canvasTex(256, 1024, (x, w, h) => { x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, w, h); for (let i = 0; i < 46; i++) { const px = Math.random() * w, py = Math.random() * h, rr = 18 + Math.random() * 50, g = x.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, 'rgba(120,120,120,1)'); g.addColorStop(1, 'rgba(120,120,120,0)'); x.fillStyle = g; x.beginPath(); x.ellipse(px, py, rr, rr * 1.8, 0, 0, 7); x.fill(); } }, { repeat: true });
  puddle.colorSpace = THREE.NoColorSpace; puddle.repeat.set(1, PERIOD / 48);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(15, PERIOD), new THREE.MeshStandardMaterial({ map: roadTex, alphaMap: puddle, roughnessMap: puddle, roughness: 0.75, metalness: 0, transparent: true, opacity: city.rain ? 0.9 : 0.97, envMapIntensity: 0.5, depthWrite: false }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -PERIOD / 2 + 40); road.renderOrder = 1; grp.add(road); world.roadTex = roadTex; world.puddle = puddle;
  // sidewalks + far ground
  const swm = new THREE.MeshStandardMaterial({ color: '#15141c', roughness: 0.8 });
  [-1, 1].forEach((s) => { const sw = new THREE.Mesh(new THREE.BoxGeometry(4, 0.2, PERIOD), swm); sw.position.set(s * 9.5, 0.1, -PERIOD / 2 + 40); grp.add(sw); const gd = new THREE.Mesh(new THREE.PlaneGeometry(400, PERIOD + 200), new THREE.MeshBasicMaterial({ color: '#05050a' })); gd.rotation.x = -Math.PI / 2; gd.position.set(s * 211.5, 0.05, -PERIOD / 2); grp.add(gd); });
  // buildings (3 size classes, instanced, + mirrored copies under the road)
  const classes = [{ w: 12, h: 14, cols: 9, rows: 8 }, { w: 13, h: 34, cols: 10, rows: 22 }, { w: 15, h: 64, cols: 12, rows: 44 }];
  const items = [];
  [-1, 1].forEach((s) => { for (let row = 0; row < 2; row++) { let zz = 40; while (zz > 40 - PERIOD) { const ci = row === 0 ? (r() < 0.55 ? 0 : 1) : (r() < 0.5 ? 1 : 2), c = classes[ci], sx = 0.8 + r() * 0.5, sy = (0.7 + r() * 0.7) * city.hs, sz = 0.8 + r() * 0.6; const depth = c.w * sz; zz -= depth / 2; items.push({ ci, x: s * (13.5 + c.w * sx / 2 + row * 17 + r() * 2), z: zz, sx, sy, sz, col: new THREE.Color(city.win[Math.floor(r() * city.win.length)]).multiplyScalar(0.4 + r() * 0.45) }); zz -= depth / 2 + 1 + r() * 5; } } });
  world.bld = classes.map((c, ci) => {
    const list = items.filter((i) => i.ci === ci), geo = new THREE.BoxGeometry(c.w, c.h, c.w); geo.translate(0, c.h / 2, 0);
    const mat = new THREE.MeshBasicMaterial({ map: windowTex(c.cols, c.rows, 50 + ci), side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(geo, mat, list.length * 2); mesh.frustumCulled = false;
    list.forEach((it, i) => { mesh.setColorAt(i * 2, it.col); mesh.setColorAt(i * 2 + 1, it.col.clone().multiplyScalar(0.5)); });
    grp.add(mesh); return { mesh, list, c };
  });
  // lamps
  const lampN = 10, poleG = new THREE.BoxGeometry(0.16, 7, 0.16); poleG.translate(0, 3.5, 0);
  world.poles = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ color: '#1a1a22', roughness: 0.5, metalness: 0.6 }), lampN * 2);
  world.bulbs = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.12, 0.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(city.lamp).multiplyScalar(2.5), toneMapped: false }), lampN * 4);
  const poolG = new THREE.PlaneGeometry(13, 13); poolG.rotateX(-Math.PI / 2);
  world.pools = new THREE.InstancedMesh(poolG, new THREE.MeshBasicMaterial({ map: S.glow, color: new THREE.Color(city.lamp).multiplyScalar(0.22), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), lampN * 2);
  world.pools.renderOrder = 2; [world.poles, world.bulbs, world.pools].forEach((m) => { m.frustumCulled = false; grp.add(m); });
  world.lamps = []; for (let i = 0; i < lampN * 2; i++) world.lamps.push({ s: i % 2 ? 1 : -1, z: 40 - Math.floor(i / 2) * (PERIOD / lampN) - (i % 2 ? PERIOD / lampN / 2 : 0) });
  // neon signs showing the week's words: gantries over the road + blade signs
  const words = (G.st && G.st.list.length ? G.st.list : ['spell', 'city']).map((w) => w.toUpperCase());
  world.signs = []; world.words = words; world.wordI = 0; world.texCache = {};
  const mkSign = (w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, color: new THREE.Color('#ffffff').multiplyScalar(1.25) })); const mir = new THREE.Mesh(m.geometry, m.material); mir.scale.y = -1; grp.add(m); grp.add(mir); return { m, mir }; };
  for (let i = 0; i < 4; i++) { const sgn = mkSign(10, 2.5); const posts = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.25, 0.25), new THREE.MeshStandardMaterial({ color: '#1a1a22', metalness: 0.6, roughness: 0.5 })); grp.add(posts); const legs = [-1, 1].map((s) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.25, 9.4, 0.25), posts.material); grp.add(l); l.userData.s = s; return l; }); world.signs.push(Object.assign(sgn, { x: 0, y: 8, z: -20 - i * (PERIOD / 4), posts, legs })); }
  for (let i = 0; i < 10; i++) { const sgn = mkSign(5.2, 1.3), s = i % 2 ? 1 : -1; world.signs.push(Object.assign(sgn, { x: s * (9.2 + r() * 1.2), y: 4.5 + r() * 5 * Math.max(0.5, city.hs), z: 25 - i * (PERIOD / 10) - r() * 10 })); }
  world.signs.forEach(assignWord);
  // rain
  if (city.rain) { const n = 1400, p = new Float32Array(n * 6); world.rainP = []; for (let i = 0; i < n; i++) world.rainP.push([(Math.random() - 0.5) * 44, Math.random() * 20, 12 - Math.random() * 60]); const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(p, 3)); world.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#a8baff', transparent: true, opacity: 0.32, depthWrite: false })); world.rain.frustumCulled = false; grp.add(world.rain); }
  // lamp light sweeping over the car
  lampLight = new THREE.PointLight(city.lamp, 55, 24, 1.6); grp.add(lampLight);
}

function assignWord(sg) {
  const w = world.words[world.wordI % world.words.length], col = city.neon[world.wordI % city.neon.length]; world.wordI++;
  const key = w + col; let t = world.texCache[key]; if (!t) t = world.texCache[key] = signTex(w, col);
  if (sg.m.material.map !== t) { sg.m.material.map = t; sg.m.material.needsUpdate = true; }
}

function ensureCar() {
  const eq = (G.st && G.st.equip) || {}, key = [eq.car, eq.paint, eq.glow].join('|');
  if (key === carKey && car) return;
  carKey = key;
  [car, carMirror].forEach((c) => { if (c) { scene.remove(c); c.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); } });
  car = buildCar(eq); scene.add(car);
  carMirror = car.clone(true); carMirror.scale.y = -1; scene.add(carMirror);
  carMirror.userData.wheels = []; carMirror.traverse((o) => { if (o.name === 'wheel') carMirror.userData.wheels.push(o); });
  const S = shared(), gl = (G.item(eq.glow) || {}).color;
  if (!shadowMesh) { shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: S.glow, color: '#000000', transparent: true, opacity: 0.85, depthWrite: false })); shadowMesh.renderOrder = 3; scene.add(shadowMesh); }
  shadowMesh.scale.set(3.2, 1, car.userData.L * 1.25); shadowMesh.position.y = 0.02;
  if (!glowMesh) { glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: S.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); glowMesh.renderOrder = 4; scene.add(glowMesh); glowLight = new THREE.PointLight('#ffffff', 0, 7, 1.5); glowLight.position.set(0, 0.12, 0); scene.add(glowLight); }
  glowMesh.visible = !!gl; glowMesh.scale.set(5.2, 1, car.userData.L * 1.7); glowMesh.position.y = 0.03; glowMesh.userData.c = gl;
  if (gl && gl !== 'rainbow') { glowMesh.material.color.set(gl).multiplyScalar(0.8); glowLight.color.set(gl); }
  glowLight.intensity = gl ? 5 : 0;
  if (!headSpot) { headSpot = new THREE.SpotLight('#fff1cc', 140, 46, 0.5, 0.7, 1.4); scene.add(headSpot); scene.add(headSpot.target); }
  headSpot.position.set(0, 0.75, car.userData.frontZ); headSpot.target.position.set(0, 0, car.userData.frontZ - 16);
}

function resize() {
  const r = canvas.getBoundingClientRect(); if (!r.width) return;
  W = r.width; H = r.height;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality)); renderer.setSize(W, H, false);
  composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality)); composer.setSize(W, H);
  camera.aspect = W / H; camera.updateProjectionMatrix();
}

function frame() {
  requestAnimationFrame(frame);
  if (!W || document.hidden) return;
  const dt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime;
  // adaptive quality for slow phones
  frames++; if (frames > 60 && frames < 400) { if (dt > 0.03) slow++; if (frames === 399 && slow > 150 && quality > 1) { quality = 1; bloom.strength = 0.6; resize(); } }
  if (boostT > 0) { boostT -= dt; if (boostT <= 0) target = mode === 'show' ? 15 : 24; }
  speed += (target - speed) * Math.min(1, dt * 2.4); dist += speed * dt; shake *= Math.pow(0.02, dt); fovKick += ((speed > 40 ? Math.min(14, (speed - 40) / 5) : 0) - fovKick) * Math.min(1, dt * 5);
  const dz = speed * dt;
  ensureCar();
  // road scroll
  world.roadTex.offset.y = (dist / 24) % 1; world.puddle.offset.y = (dist / 48) % 1;
  // buildings
  world.bld.forEach((b) => { b.list.forEach((it, i) => { it.z += dz; if (it.z > 60) it.z -= PERIOD; tmpV.set(it.x, 0, it.z); tmpS.set(it.sx, it.sy, it.sz); tmpM.compose(tmpV, tmpQ, tmpS); b.mesh.setMatrixAt(i * 2, tmpM); tmpS.y = -it.sy; tmpM.compose(tmpV, tmpQ, tmpS); b.mesh.setMatrixAt(i * 2 + 1, tmpM); }); b.mesh.instanceMatrix.needsUpdate = true; });
  // lamps
  let near = null; tmpS.set(1, 1, 1);
  world.lamps.forEach((l, i) => { l.z += dz; if (l.z > 60) l.z -= PERIOD; tmpV.set(l.s * 8.2, 0, l.z); tmpM.compose(tmpV, tmpQ, tmpS); world.poles.setMatrixAt(i, tmpM); tmpV.set(l.s * 7.4, 7, l.z); tmpM.compose(tmpV, tmpQ, tmpS); world.bulbs.setMatrixAt(i * 2, tmpM); tmpV.y = -7; tmpM.compose(tmpV, tmpQ, tmpS); world.bulbs.setMatrixAt(i * 2 + 1, tmpM); tmpV.set(l.s * 5.5, 0.025, l.z); tmpM.compose(tmpV, tmpQ, tmpS); world.pools.setMatrixAt(i, tmpM); if (!near || Math.abs(l.z + 1) < Math.abs(near.z + 1)) near = l; });
  world.poles.instanceMatrix.needsUpdate = world.bulbs.instanceMatrix.needsUpdate = world.pools.instanceMatrix.needsUpdate = true;
  if (near) lampLight.position.set(near.s * 6.5, 6.6, near.z);
  // signs
  world.signs.forEach((s) => { s.z += dz; if (s.z > 30) { s.z -= PERIOD; assignWord(s); } s.m.position.set(s.x, s.y, s.z); s.mir.position.set(s.x, -s.y, s.z); if (s.posts) { s.posts.position.set(0, s.y + 1.4, s.z - 0.1); s.legs.forEach((l) => l.position.set(l.userData.s * 7.6, 4.7, s.z - 0.1)); } });
  // rain
  if (world.rain) { const p = world.rain.geometry.attributes.position.array, sl = 0.06 + speed * 0.012; world.rainP.forEach((d, i) => { d[1] -= 26 * dt; d[2] += dz * 0.6; if (d[1] < 0 || d[2] > 14) { d[1] = 18 + Math.random() * 4; d[2] = 12 - Math.random() * 60; d[0] = (Math.random() - 0.5) * 44; } p[i * 6] = d[0]; p[i * 6 + 1] = d[1]; p[i * 6 + 2] = d[2]; p[i * 6 + 3] = d[0]; p[i * 6 + 4] = d[1] + 0.7; p[i * 6 + 5] = d[2] - sl * 6; }); world.rain.geometry.attributes.position.needsUpdate = true; }
  if (world.aur) world.aur.forEach((m, k) => { m.material.opacity = 0.5 + 0.35 * Math.sin(t * 0.5 + k * 1.7); m.position.x += Math.sin(t * 0.2 + k) * 0.03; });
  // car
  const hov = car.userData.hover, bob = hov ? 0.32 + Math.sin(t * 2.6) * 0.06 : Math.sin(t * 9) * 0.004 * Math.min(1, speed / 20);
  const sway = Math.sin(t * 0.5) * 0.35;
  car.position.set(sway, bob, 0); car.rotation.set(-Math.min(0.03, fovKick * 0.003), -Math.cos(t * 0.5) * 0.02, hov ? Math.sin(t * 1.3) * 0.03 : 0);
  carMirror.position.set(sway, -bob, 0); carMirror.rotation.set(-car.rotation.x, car.rotation.y, -car.rotation.z);
  const wr = dist / 0.34; car.userData.wheels.forEach((w) => { w.rotation.x = -wr; }); carMirror.userData.wheels.forEach((w) => { w.rotation.x = -wr; });
  const fl = Math.max(0, Math.min(1, (speed - 34) / 30)); [car, carMirror].forEach((c) => c.children.forEach((o) => { if (o.geometry && o.geometry.type === 'ConeGeometry') { o.visible = fl > 0.02; o.scale.set(1, fl * (1.6 + Math.random() * 0.8), 1); } }));
  shadowMesh.position.x = glowMesh.position.x = glowLight.position.x = sway; shadowMesh.material.opacity = hov ? 0.45 : 0.85;
  if (glowMesh.userData.c === 'rainbow') { glowMesh.material.color.setHSL((t * 0.25) % 1, 1, 0.55).multiplyScalar(0.8); glowLight.color.setHSL((t * 0.25) % 1, 1, 0.55); }
  headSpot.position.x = sway; headSpot.target.position.x = sway;
  // camera: showcase (menus) vs chase (playing)
  const portrait = W / H < 0.9, o = t * 0.12;
  const tp = mode === 'show' ? tmpV.set(5.6 + Math.sin(o) * 1.2, 1.35 + Math.sin(o * 0.7) * 0.2, 6.2 + Math.cos(o) * 0.8) : portrait ? tmpV.set(1.3 + Math.sin(o) * 0.4, 2.7, 10) : tmpV.set(2.4 + Math.sin(o) * 0.5, 1.9, 7.2);
  if (portrait && mode === 'show') tp.multiplyScalar(1.05);
  camPos.lerp(tp, Math.min(1, dt * 1.8));
  camLook.lerp(tmpS.set(sway * 0.6, 0.65, mode === 'show' ? -0.6 : -5), Math.min(1, dt * 2));
  camera.position.copy(camPos); camera.position.x += (Math.random() - 0.5) * shake * 0.02; camera.position.y += (Math.random() - 0.5) * shake * 0.02;
  camera.lookAt(camLook); camera.fov = (portrait ? 58 : 46) + fovKick;
  // keep the car in the part of the screen the UI leaves free
  camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  tmpS.set(sway, 0.55, 0).project(camera); const cy = (1 - tmpS.y) / 2 * H, want = panelTop > 0 ? Math.min(cy, Math.max(70, panelTop - 78)) : cy;
  viewOff += ((cy - want) - viewOff) * Math.min(1, dt * 5);
  if (Math.abs(viewOff) > 0.5) camera.setViewOffset(W, H, 0, viewOff, W, H);
  world.sky.position.copy(camera.position);
  composer.render();
}

function init3D(cv) {
  canvas = cv;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NoToneMapping; clock = new THREE.Clock();
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(48, 1, 0.1, 900);
  composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.6, 0.9); composer.addPass(bloom);
  const out = new OutputPass(); composer.addPass(out); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  if (G.st && G.st.equip && CITIES[G.st.equip.city]) { cityId = G.st.equip.city; city = CITIES[cityId]; }
  buildWorld(); resize();
  new ResizeObserver(resize).observe(canvas);
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  requestAnimationFrame(frame);
}

/* ---------- shop previews: one small offscreen renderer, copied into 2D canvases ---------- */
let pv = null;
function preview(cv, eq) {
  try {
    if (!pv) {
      const c = document.createElement('canvas'); c.width = 400; c.height = 224;
      const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.3; r.outputColorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Scene(); s.background = new THREE.Color('#150c36'); s.environment = buildEnv(r);
      const cam = new THREE.PerspectiveCamera(30, 400 / 224, 0.1, 100); cam.position.set(4.3, 1.5, 5.0); cam.lookAt(0, 0.42, 0);
      const fl = new THREE.Mesh(new THREE.CircleGeometry(9, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#141026', roughness: 0.3, metalness: 0.5 })); s.add(fl);
      s.add(new THREE.HemisphereLight('#8a7ad8', '#05040a', 1.2)); const d = new THREE.DirectionalLight('#ffffff', 2.2); d.position.set(4, 8, 6); s.add(d);
      const gm = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shared().glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); gm.position.y = 0.02; s.add(gm);
      pv = { c, r, s, cam, gm, car: null };
    }
    if (pv.car) { pv.s.remove(pv.car); pv.car.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    pv.car = buildCar(eq); pv.s.add(pv.car);
    const gl = (G.item(eq.glow) || {}).color; pv.gm.visible = !!gl; if (gl) { pv.gm.material.color.set(gl === 'rainbow' ? '#ff3df0' : gl).multiplyScalar(1.5); pv.gm.scale.set(5.4, 1, pv.car.userData.L * 1.7); }
    pv.r.render(pv.s, pv.cam);
    const b = cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(b.width * d); cv.height = Math.round(b.height * d);
    const x = cv.getContext('2d'), sa = 400 / 224, da = cv.width / cv.height; let sw = 400, sh = 224; if (da > sa) sh = 400 / da; else sw = 224 * da;
    x.drawImage(pv.c, (400 - sw) / 2, (224 - sh) / 2, sw, sh, 0, 0, cv.width, cv.height);
  } catch (e) { fallback.preview(cv, eq); }
}

/* ---------- public API (same as the 2D scene) ---------- */
function webglOK() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2')); } catch (e) { return false; } }

G.sceneInit = function (cv) {
  if (!webglOK()) return fallback.init(cv);
  try { init3D(cv); } catch (e) {
    console.warn('3D scene failed, using 2D', e);
    const n = cv.cloneNode(false); cv.parentNode.replaceChild(n, cv); // a canvas that tried WebGL cannot switch to 2D
    Object.assign(G, { sceneSetCity: fallback.setCity, sceneRebuild: fallback.rebuild, sceneFocus: fallback.focus, sceneBoost: fallback.boost, sceneBump: fallback.bump, sceneCruise: fallback.cruise, drawPreview: fallback.preview });
    return fallback.init(n);
  }
  G.scene3D = true;
  G.sceneSetCity = (id) => { if (id !== cityId && CITIES[id]) { cityId = id; city = CITIES[id]; buildWorld(); } };
  G.sceneRebuild = () => { if (!world.signs) return; world.words = (G.st.list.length ? G.st.list : ['spell']).map((w) => w.toUpperCase()); Object.values(world.texCache).forEach((t) => t.dispose()); world.texCache = {}; world.signs.forEach(assignWord); };
  G.sceneFocus = (top) => { panelTop = top; };
  G.sceneBoost = (p) => { target = 55 + 45 * (p || 1); boostT = 1.2; shake = 5; };
  G.sceneBump = () => { target = 5; boostT = 0.6; shake = 14; };
  G.sceneCruise = (v) => { mode = v <= 150 ? 'show' : 'chase'; target = mode === 'show' ? 15 : 24; };
  G.drawPreview = preview;
};
