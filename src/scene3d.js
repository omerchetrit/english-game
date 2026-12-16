/* Spell City 3D world (three.js). Replaces the 2D canvas scene when WebGL is available; same G.scene* API.
   Build: npm run build  ->  js/scene3d.js */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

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

/* ---------- curved world: bends everything sideways with distance, so the road has real turns ---------- */
const uCurve = { value: 0 };
function bend(m) {
  if (!m || m.userData.bent) return m; m.userData.bent = true;
  m.onBeforeCompile = (sh) => { sh.uniforms.uCurve = uCurve; sh.vertexShader = 'uniform float uCurve;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n mvPosition.x += uCurve * mvPosition.z * mvPosition.z;\n gl_Position = projectionMatrix * mvPosition;'); };
  return m;
}
function bendAll(o) { o.traverse((c) => { if (c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach(bend); }); return o; }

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
  return bend(m);
}

const SHARED = {};
function shared() {
  if (SHARED.glass) return SHARED;
  SHARED.glass = new THREE.MeshPhysicalMaterial({ color: '#04060b', metalness: 0.9, roughness: 0.04, clearcoat: 1, envMapIntensity: 2 });
  SHARED.glassClear = new THREE.MeshPhysicalMaterial({ color: '#0a1016', metalness: 0.85, roughness: 0.03, transparent: true, opacity: 0.42, envMapIntensity: 2.4, depthWrite: false });
  SHARED.tire = new THREE.MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.9 });
  SHARED.rim = new THREE.MeshStandardMaterial({ color: '#cfd6e2', metalness: 1, roughness: 0.2, envMapIntensity: 1.6 });
  SHARED.black = new THREE.MeshStandardMaterial({ color: '#050507', roughness: 0.6 });
  SHARED.head = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4d0').multiplyScalar(2.5), toneMapped: false });
  SHARED.tail = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff0008').multiplyScalar(1.6), toneMapped: false });
  SHARED.jet = new THREE.MeshBasicMaterial({ color: new THREE.Color('#60e8ff').multiplyScalar(3), toneMapped: false });
  SHARED.glow = glowTex(); Object.keys(SHARED).forEach((k) => { if (SHARED[k].isMaterial) bend(SHARED[k]); });
  return SHARED;
}

/* ---------- realistic car model (Khronos "Car Concept", CC-BY 4.0) ---------- */
const MODELS = { hero: null, lod: null };
// The shop's cars are trims of the same body: rims, second colour, ride height.
const TRIMS = {
  car_scooter: { rim: '#c9d0da', p2: '#15161a', drop: 0 },
  car_coupe: { rim: '#1c1d22', p2: '#101114', drop: 0.02 },
  car_hatch: { rim: '#e8ebf0', p2: '#e9ecf2', drop: 0 },
  car_racer: { rim: '#ff6a1a', p2: '#0c0c0e', drop: 0.04 },
  car_muscle: { rim: '#f4f6fa', p2: '#2a2c33', drop: 0.01, chrome: true },
  car_hover: { rim: '#22e5ff', p2: '#0e1a22', drop: 0, hover: true },
  car_comet: { rim: '#ffc23a', p2: '#1a1204', drop: 0.04, chrome: true }
};
function prepModel(gltf, hero) {
  const root = gltf.scene, wrap = new THREE.Group(), inner = new THREE.Group();
  inner.add(root); wrap.add(inner); inner.rotation.y = Math.PI; wrap.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(wrap, true), c = box.getCenter(new THREE.Vector3()); // precise: rotated child nodes inflate the cheap box and would lift the car off the road
  inner.position.set(-c.x, -box.min.y, -c.z); wrap.updateMatrixWorld(true);
  const L = box.max.z - box.min.z; wrap.userData = { L, frontZ: -L / 2, model: true, wheels: [] };
  // wheel nodes pivot at their axle and (after the build step) are unrotated, so they roll about local X
  if (hero) root.traverse((o) => { if (/^Wheel(Front|Rear)[LR]$/.test(o.name)) { o.quaternion.identity(); o.name = 'wheel'; } });
  wrap.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; const m = o.material; if (m.map) m.map.anisotropy = 4; } });
  return wrap;
}
// Load glTF-as-JSON from the page's own files, decode the embedded buffer ourselves and hand a GLB to the parser.
// (The host's content policy blocks fetch() of data: and blob: URLs, which the stock loader path relies on.)
function b64ToBytes(b64) { const bin = atob(b64), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
function loadGltfJson(url, onOk, onErr) {
  fetch(url).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((json) => {
    const uri = json.buffers[0].uri, bin = b64ToBytes(uri.slice(uri.indexOf(',') + 1)); delete json.buffers[0].uri;
    const enc = new TextEncoder().encode(JSON.stringify(json)), jl = Math.ceil(enc.length / 4) * 4, bl = Math.ceil(bin.length / 4) * 4;
    const glb = new Uint8Array(12 + 8 + jl + 8 + bl), dv = new DataView(glb.buffer);
    dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, glb.length, true);
    dv.setUint32(12, jl, true); dv.setUint32(16, 0x4e4f534a, true); glb.fill(0x20, 20, 20 + jl); glb.set(enc, 20);
    dv.setUint32(20 + jl, bl, true); dv.setUint32(24 + jl, 0x004e4942, true); glb.set(bin, 28 + jl);
    const ld = new GLTFLoader();
    ld.register((parser) => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'SC_img_textures' }; }); // <img> instead of fetch(blob:)
    ld.parse(glb.buffer, '', onOk, onErr);
  }).catch(onErr);
}
function loadModels(done) {
  let n = 0; const fin = (e) => { if (e) console.warn('model load failed', e); if (++n === 2) done(); };
  loadGltfJson('models/car.json', (g) => { try { MODELS.hero = prepModel(g, true); } catch (e) { console.warn(e); } fin(); }, fin);
  loadGltfJson('models/car-lod.json', (g) => { try { MODELS.lod = prepModel(g, false); } catch (e) { console.warn(e); } fin(); }, fin);
}
const matCache = {};
function trimMat(src, key, fn) { const k = src.uuid + key; if (!matCache[k]) { matCache[k] = src.clone(); fn(matCache[k]); bend(matCache[k]); } return matCache[k]; }
function buildCarModel(eq, lod) {
  const T = TRIMS[eq.car] || TRIMS.car_scooter, tpl = lod ? MODELS.lod : MODELS.hero, g = tpl.clone(true), S = shared();
  g.userData = { L: tpl.userData.L, frontZ: tpl.userData.frontZ, model: true, wheels: [], hover: !!T.hover && !lod };
  const paint = paintMaterial(eq.paint);
  if (paint.userData.grad) { paint.vertexColors = false; paint.color.set('#ff4a5e'); paint.iridescence = 1; paint.iridescenceIOR = 1.9; }
  g.traverse((o) => {
    if (o.name === 'wheel') { g.userData.wheels.push(o); if (T.hover && !lod) o.visible = false; }
    if (!o.isMesh) return;
    const n = o.material.name || '';
    if (n.startsWith('Paint 1')) { if (o.material.normalMap && !paint.normalMap) { paint.normalMap = o.material.normalMap; paint.normalScale.copy(o.material.normalScale); } o.material = paint; }
    else if (n.startsWith('Paint 2')) o.material = trimMat(o.material, 'p2' + T.p2, (m) => { m.color.set(T.p2); m.iridescence = 0; m.map = null; });
    else if (n === 'Glass') o.material = lod ? S.glass : S.glassClear;
    else if (n === 'Rim1') o.material = trimMat(o.material, 'rim' + T.rim + (T.chrome ? 'c' : ''), (m) => { m.color.set(T.rim); m.metalness = 1; m.roughness = T.chrome ? 0.08 : 0.28; m.map = null; });
    else if (n === 'Headlight') o.material = trimMat(o.material, 'h', (m) => { m.emissive.set('#fff3d6'); m.emissiveIntensity = 5; });
    else if (n === 'Brakelight') o.material = trimMat(o.material, 'b', (m) => { m.emissive.set('#ff0a14'); m.emissiveIntensity = 4; });
    else bend(o.material);
  });
  const body = g.children[0]; body.position.y -= T.drop || 0;
  const L = g.userData.L;
  if (g.userData.hover) [0.3, -0.3].forEach((k) => [-1, 1].forEach((sd) => { const j = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.08, 20), S.jet); j.position.set(sd * 0.78, 0.16, k * L); g.add(j); }));
  if (!lod) [-1, 1].forEach((sd) => { const f = new THREE.Mesh(new THREE.ConeGeometry(0.1, 1, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb040').multiplyScalar(4), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); f.rotation.x = Math.PI / 2; f.position.set(sd * 0.5, 0.36, L / 2 + 0.45); f.visible = false; g.add(f); });
  return g;
}
function disposeCar(c) { if (!c) return; c.traverse((o) => { if (o.geometry && !c.userData.model) o.geometry.dispose(); }); }

function buildCar(eq, lod) {
  if (lod ? MODELS.lod : MODELS.hero) { try { return buildCarModel(eq, lod); } catch (e) { console.warn('model car failed', e); } }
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
let roadGlow = null, qLevel = 0, perfT = 0, perfN = 0, lastDraw = 0;
const MOBILE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
let cubeRT = null, cubeCam = null, staticEnv = null, grainPass = null;
let car, carMirror, carKey = '', glowMesh, glowLight, headSpot, lampLight, shadowMesh;
let world = {}, scroll = [], PERIOD = 300, quality = 1.5, slow = 0, frames = 0;
const drive = { brake: false, vx: 0, boost: false, on: false, stopped: false, x: 0, steer: 0, steerS: 0, top: 28, handling: 7, nitro: 0, inv: 0, curveT: 3, curveTarget: 0, cb: null, dist: 0 };
let actors = null, traffic = [], works = [], gems = [], nitros = [];
const LANES = [-5, 0, 5];
// T-junctions: the street ends at a cross street and the player turns 90 degrees left or right (chosen by lane / steering).
let turnRoot = null;
const RC = 9, JS = 7.5 + RC; // curb radius of the rounded corners; the arc starts JS metres before the cross street's centre
const jn = { R: 12, phi: 0, corner: null, on: false, phase: '', z: 0, dir: 1, t: 0, next: 200, heading: 0, J: null, pre: null, post: null, cross: [] };
const wrapTo = (v, lo, hi) => { const n = hi - lo; return ((((v - lo) % n) + n) % n) + lo; };
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), camPos = new THREE.Vector3(3, 1.4, 5), camLook = new THREE.Vector3(0, 0.6, -1);

function windowTex(cols, rows, seed) {
  const r = rng(seed), C = 40;
  return canvasTex(cols * C, rows * C, (x, w, h) => {
    // wall: dark concrete with vertical grime and floor lines
    const wg = x.createLinearGradient(0, 0, 0, h); wg.addColorStop(0, '#0b0b12'); wg.addColorStop(1, '#14141c'); x.fillStyle = wg; x.fillRect(0, 0, w, h);
    for (let i = 0; i < cols * 6; i++) { x.fillStyle = `rgba(0,0,0,${0.08 + r() * 0.18})`; x.fillRect(r() * w, 0, 1 + r() * 3, h); }
    x.fillStyle = 'rgba(255,255,255,.035)'; for (let j = 0; j <= rows; j++) x.fillRect(0, j * C - 1, w, 2);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const X = i * C + 7, Y = j * C + 7, ww = C - 14, hh = C - 15, v = r();
      if (j === rows - 1) { // street level: shop fronts
        const lit = r() > 0.25, b = lit ? 170 + r() * 85 : 30; x.fillStyle = `rgb(${b},${b * (0.85 + r() * 0.15)},${b * (0.6 + r() * 0.4)})`; x.fillRect(i * C + 2, Y - 2, C - 4, C - 8);
        x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(i * C + 2, Y - 2, C - 4, 5); x.fillRect(i * C + C / 2 - 1, Y, 2, C - 10); continue;
      }
      x.fillStyle = '#05050a'; x.fillRect(X - 2, Y - 2, ww + 4, hh + 4); // frame
      if (v < 0.58) { const d = 14 + r() * 16; x.fillStyle = `rgb(${d},${d + 3},${d + 12})`; x.fillRect(X, Y, ww, hh); x.fillStyle = 'rgba(160,190,255,.06)'; x.fillRect(X, Y, ww, hh * 0.35); }
      else {
        const b = 110 + r() * 145, warm = r(); const g = x.createLinearGradient(0, Y, 0, Y + hh); g.addColorStop(0, `rgb(${b},${b * (0.86 + warm * 0.14)},${b * (0.55 + warm * 0.45)})`); g.addColorStop(1, `rgb(${b * 0.6},${b * 0.5},${b * 0.38})`);
        x.fillStyle = g; x.fillRect(X, Y, ww, hh);
        const k = r(); if (k > 0.55) { x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(X, Y, ww, hh * (0.25 + r() * 0.5)); } else if (k > 0.3) { x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(X + ww * (r() > 0.5 ? 0 : 0.55), Y, ww * 0.45, hh); }
        if (r() > 0.7) { x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(X + ww * 0.3 + r() * 6, Y + hh * 0.45, 5, hh * 0.55); }
      }
      x.fillStyle = '#05050a'; x.fillRect(X + ww / 2 - 1, Y, 2, hh); x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(X - 2, Y + hh + 2, ww + 4, 2);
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
  if (staticEnv) staticEnv.dispose();
  scene.environment = env; staticEnv = env; return env;
}

function buildWorld() {
  // dispose previous
  if (world.group) { turnRoot.remove(world.group); world.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.map && !m.map.userData.keep) m.map.dispose(); m.dispose(); }); } }); }
  const grp = new THREE.Group(); turnRoot.add(grp); world = { group: grp, sw: [] }; scroll = []; jn.on = false; turnRoot.rotation.y = 0; turnRoot.position.set(0, 0, 0);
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
    x.fillStyle = '#1b1b22'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = 22 + Math.floor(Math.random() * 30); x.fillStyle = `rgb(${v},${v},${v + 4})`; x.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
    x.fillStyle = '#d8c98a'; for (let y = 0; y < h; y += 256) { x.fillRect(w * 0.333 - 2, y, 4, 128); x.fillRect(w * 0.667 - 2, y, 4, 128); }
    x.fillStyle = '#b8b8c0'; x.fillRect(6, 0, 3, h); x.fillRect(w - 9, 0, 3, h);
  }, { repeat: true }); roadTex.repeat.set(1, PERIOD / 24);
  const lineTex = canvasTex(256, 1024, (x, w, h) => {
    x.fillStyle = '#24242e'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 7000; i++) { const v = 26 + Math.floor(Math.random() * 30); x.fillStyle = `rgb(${v},${v},${v + 6})`; x.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
    x.fillStyle = '#fff0a8'; for (let y = 0; y < h; y += 256) { x.fillRect(w * 0.333 - 2, y, 4, 128); x.fillRect(w * 0.667 - 2, y, 4, 128); }
    x.fillStyle = '#c8c8d4'; x.fillRect(6, 0, 3, h); x.fillRect(w - 9, 0, 3, h);
  }, { repeat: true }); lineTex.repeat.set(1, PERIOD / 24); world.lineTex = lineTex;
  const puddle = canvasTex(256, 1024, (x, w, h) => { x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, w, h); for (let i = 0; i < 46; i++) { const px = Math.random() * w, py = Math.random() * h, rr = 18 + Math.random() * 50, g = x.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, 'rgba(120,120,120,1)'); g.addColorStop(1, 'rgba(120,120,120,0)'); x.fillStyle = g; x.beginPath(); x.ellipse(px, py, rr, rr * 1.8, 0, 0, 7); x.fill(); } }, { repeat: true });
  puddle.colorSpace = THREE.NoColorSpace; puddle.repeat.set(1, PERIOD / 48);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(15, PERIOD, 1, 80), new THREE.MeshStandardMaterial({ map: roadTex, emissive: '#ffffff', emissiveMap: lineTex, emissiveIntensity: 0.6, alphaMap: puddle, roughnessMap: puddle, roughness: 0.75, metalness: 0, transparent: true, opacity: city.rain ? 0.9 : 0.97, envMapIntensity: 0.5, depthWrite: false }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -PERIOD / 2 + 40); road.renderOrder = 1; grp.add(road); world.road = road; world.swm = null; world.roadTex = roadTex; world.puddle = puddle;
  // sidewalks + far ground
  const swm = new THREE.MeshStandardMaterial({ color: '#15141c', roughness: 0.8 });
  [-1, 1].forEach((s) => { const sw = new THREE.Mesh(new THREE.BoxGeometry(4, 0.2, PERIOD, 1, 1, 80), swm); sw.position.set(s * 9.5, 0.1, -PERIOD / 2 + 40); grp.add(sw); world.sw.push(sw); const gd = new THREE.Mesh(new THREE.PlaneGeometry(400, PERIOD + 200, 1, 80), new THREE.MeshBasicMaterial({ color: '#05050a' })); gd.rotation.x = -Math.PI / 2; gd.position.set(s * 211.5, 0.05, -PERIOD / 2); grp.add(gd); });
  // buildings (3 size classes, instanced, + mirrored copies under the road)
  const classes = [{ w: 12, h: 14, cols: 9, rows: 8 }, { w: 13, h: 34, cols: 10, rows: 22 }, { w: 15, h: 64, cols: 12, rows: 44 }];
  const items = [];
  [-1, 1].forEach((s) => { for (let row = 0; row < 2; row++) { let zz = 40; while (zz > 40 - PERIOD) { const ci = row === 0 ? (r() < 0.55 ? 0 : 1) : (r() < 0.5 ? 1 : 2), c = classes[ci], sx = 0.8 + r() * 0.5, sy = (0.7 + r() * 0.7) * city.hs, sz = 0.8 + r() * 0.6; const depth = c.w * sz; zz -= depth / 2; items.push({ ci, x: s * (13.5 + c.w * sx / 2 + row * 17 + r() * 2), z: zz, sx, sy, sz, col: new THREE.Color(city.win[Math.floor(r() * city.win.length)]).multiplyScalar(0.55 + r() * 0.4).lerp(new THREE.Color('#ffffff'), 0.45) }); zz -= depth / 2 + 1 + r() * 5; } } });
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
  // sky things live in their own group so the sky keeps its heading through 90-degree turns
  const skyG = new THREE.Group(); world.skyG = skyG; skyG.rotation.y = jn.heading;
  grp.children.slice().forEach((c) => { if (c.isSprite || c.isDirectionalLight || (c.material && c.material.fog === false)) skyG.add(c); }); grp.add(skyG);
  buildJunction(grp);
  grp.traverse((c) => { if (c.material && c.material.fog !== false && !c.isSprite) bend(c.material); });
  buildProps(grp, r);
}

function buildJunction(grp) {
  const J = new THREE.Group(), pre = new THREE.Group(), post = new THREE.Group(), corner = new THREE.Group(); J.visible = false; J.add(pre); J.add(post); J.add(corner); grp.add(J);
  Object.assign(jn, { J, pre, post, corner, cross: [] });
  const rm = world.road.material.clone(); rm.map = world.roadTex.clone(); rm.emissiveMap = world.lineTex.clone(); rm.alphaMap = null; rm.roughnessMap = null; rm.transparent = false; rm.opacity = 1; rm.depthWrite = true; rm.roughness = 0.6;
  [rm.map, rm.emissiveMap].forEach((t) => { t.offset.set(0, 0); t.needsUpdate = true; });
  const swm = world.sw[0].material;
  const cross = new THREE.Mesh(new THREE.PlaneGeometry(15, 300, 1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), rm); cross.position.y = 0.06; pre.add(cross);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(300, 0.24, 40), swm); wall.position.set(0, 0.12, -27.5); pre.add(wall);
  [-1, 1].forEach((sd) => { const sw = new THREE.Mesh(new THREE.BoxGeometry(150 - JS, 0.2, 4), swm); sw.position.set(sd * (JS + (150 - JS) / 2), 0.1, 9.5); pre.add(sw); });
  // rounded corners: a quarter-disc of pavement with radius RC, and asphalt filling the cut-off tip of the block
  const asph = new THREE.MeshStandardMaterial({ color: '#1b1b22', emissive: '#24242e', emissiveIntensity: 0.6, roughness: 0.7 });
  const curbM = new THREE.MeshStandardMaterial({ color: '#8f8f9c', emissive: '#50505c', emissiveIntensity: 0.5, roughness: 0.8 }), lineM = new THREE.MeshBasicMaterial({ color: '#c8c8d4' });
  [-1, 1].forEach((sd) => {
    const q = new THREE.Mesh(new THREE.CylinderGeometry(RC, RC, 0.2, 24, 1, false, sd > 0 ? Math.PI : Math.PI / 2, Math.PI / 2), swm); q.position.set(sd * JS, 0.1, JS); corner.add(q);
    const pw = RC + 0.7, pt = new THREE.Mesh(new THREE.PlaneGeometry(pw, pw).rotateX(-Math.PI / 2), asph); pt.position.set(sd * (JS - pw / 2), 0.064, JS - pw / 2); corner.add(pt); // also hides the straight edge lines
    const curb = new THREE.Mesh(new THREE.RingGeometry(RC - 0.02, RC + 0.3, 28, 1, sd > 0 ? Math.PI / 2 : 0, Math.PI / 2).rotateX(-Math.PI / 2), curbM); curb.position.set(sd * JS, 0.21, JS); corner.add(curb);
    const line = new THREE.Mesh(new THREE.RingGeometry(RC + 0.55, RC + 0.75, 28, 1, sd > 0 ? Math.PI / 2 : 0, Math.PI / 2).rotateX(-Math.PI / 2), lineM); line.position.set(sd * JS, 0.07, JS); corner.add(line);
  });
  const mouth = new THREE.Mesh(new THREE.PlaneGeometry(15.6, 1).rotateX(-Math.PI / 2), asph); mouth.position.set(0, 0.064, 7.3); corner.add(mouth);
  // big chevron board on the far wall + stop line
  const chev = canvasTex(1024, 192, (x) => { x.fillStyle = '#08070f'; x.fillRect(0, 0, 1024, 192); x.strokeStyle = '#ffd43d'; x.lineWidth = 8; x.strokeRect(6, 6, 1012, 180); x.lineWidth = 26; x.lineCap = 'round'; x.lineJoin = 'round'; x.shadowColor = '#ffd43d'; x.shadowBlur = 24;
    for (let k = 0; k < 3; k++) { x.globalAlpha = 1 - k * 0.25; x.beginPath(); x.moveTo(400 - k * 120, 46); x.lineTo(340 - k * 120, 96); x.lineTo(400 - k * 120, 146); x.stroke(); x.beginPath(); x.moveTo(624 + k * 120, 46); x.lineTo(684 + k * 120, 96); x.lineTo(624 + k * 120, 146); x.stroke(); } });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(17, 3.2), new THREE.MeshBasicMaterial({ map: chev, toneMapped: false, color: new THREE.Color('#ffffff').multiplyScalar(1.5) })); board.position.set(0, 3.4, -11.2); pre.add(board);
  [-1, 1].forEach((sd) => { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2, 0.2), swm); leg.position.set(sd * 7, 1, -11.3); pre.add(leg); });
  const stop = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 0.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#d8d8e0', transparent: true, opacity: 0.7, depthWrite: false })); stop.position.set(0, 0.07, JS + 1); stop.renderOrder = 2; pre.add(stop);
  const stem = new THREE.Mesh(new THREE.PlaneGeometry(15, 150, 1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), rm); stem.position.set(82.5, 0.06, 0); post.add(stem);
  world.bld.forEach((b) => { const m = new THREE.InstancedMesh(b.mesh.geometry, b.mesh.material, b.list.length * 2); m.frustumCulled = false; b.list.forEach((it, k) => { m.setColorAt(k * 2, it.col); m.setColorAt(k * 2 + 1, it.col.clone().multiplyScalar(0.5)); }); J.add(m); jn.cross.push(m); });
}
function fillCross(postMode) {
  world.bld.forEach((b, bi) => {
    const m = jn.cross[bi];
    b.list.forEach((it, k) => {
      const half = b.c.w * it.sz / 2; let lx, lz, hid;
      if (!postMode) { hid = it.px > 0 && Math.abs(it.pz) < 12 + half; lx = -it.pz; lz = it.px; }
      else { hid = it.ohid; lx = jn.dir > 0 ? it.oz : -it.oz; lz = jn.dir > 0 ? -it.ox : it.ox; }
      tmpV.set(lx, 0, lz); tmpS.set(hid ? 0 : it.sz, hid ? 0 : it.sy, hid ? 0 : it.sx); tmpM.compose(tmpV, tmpQ, tmpS); m.setMatrixAt(k * 2, tmpM); tmpS.y = -tmpS.y; tmpM.compose(tmpV, tmpQ, tmpS); m.setMatrixAt(k * 2 + 1, tmpM);
    });
    m.instanceMatrix.needsUpdate = true;
  });
}
function resetJunction() {
  jn.on = false; jn.phase = ''; if (jn.J) jn.J.visible = false;
  if (turnRoot) { turnRoot.rotation.y = 0; turnRoot.position.set(0, 0, 0); }
  if (world.bld) world.bld.forEach((b) => b.list.forEach((it) => { it.hid = false; }));
  if (world.sw) world.sw.forEach((sw) => { sw.scale.z = 1; sw.position.z = -PERIOD / 2 + 40; });
}
function spawnJunction() {
  const S = Math.random() * 300, m = Math.random() < 0.5 ? -1 : 1;
  world.bld.forEach((b) => b.list.forEach((it) => { it.px = it.x * m; it.pz = wrapTo(it.z + S, -150, 150); }));
  Object.assign(jn, { on: true, phase: 'approach', z: -215, t: 0 }); fillCross(false);
  jn.J.visible = true; jn.pre.visible = true; jn.post.visible = false; jn.corner.rotation.y = 0; jn.J.position.set(0, 0, jn.z);
  drive.cb && drive.cb('junction');
}
function finishTurn(px) {
  const dir = jn.dir, jz = jn.z;
  jn.heading += dir * Math.PI / 2; world.skyG.rotation.y = jn.heading; turnRoot.rotation.y = 0; turnRoot.position.set(0, 0, 0);
  const nJz = jn.R + dir * px; // the junction centre ends up this far behind the car
  world.bld.forEach((b) => b.list.forEach((it) => {
    const half = b.c.w * it.sz / 2; it.ox = it.x; it.oz = it.z - jz; it.ohid = it.z - half < jz + 12;
    const nx = dir > 0 ? it.px : -it.px, nz = dir > 0 ? it.pz : -it.pz;
    it.hid = nx * dir > 0 && Math.abs(nz) < 12 + half; it.x = nx; it.z = wrapTo(nz + nJz, -240, 60);
  }));
  fillCross(true); jn.pre.visible = false; jn.post.visible = true; jn.post.scale.x = dir; jn.corner.rotation.y = dir * Math.PI / 2; jn.J.position.set(0, 0, nJz);
  world.sw.forEach((sw) => { sw.scale.z = 1; sw.position.z = -PERIOD / 2 + 40; });
  traffic.forEach((c, i) => { c.z = -90 - i * 38; c.lane = i % 3; c.x = LANES[c.lane]; c.passed = false; });
  works.forEach((w, i) => placeWork(w, -170 - i * 110)); gems.forEach((g, i) => { g.z = -70 - i * 28; g.o.visible = true; }); nitros.forEach((n, i) => { n.z = -300 - i * 300; n.o.visible = true; });
  jn.phase = 'exit'; jn.next = drive.dist + 70 + Math.random() * 130; drive.curveT = 4; drive.inv = Math.max(drive.inv, 0.5);
}

// Street furniture that scrolls with the world. Each prop is ONE merged, vertex-coloured mesh (cheap to draw).
function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shade = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv'); if (!g.attributes.normal) g.computeVertexNormals();
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
  const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3), pos = g.attributes.position; g.computeBoundingBox(); const y0 = g.boundingBox.min.y, yh = Math.max(0.001, g.boundingBox.max.y - y0);
  const tone = geo.userData && geo.userData.tone;
  for (let i = 0; i < n; i++) { const k = (1 - shade + shade * 1.6 * ((pos.getY(i) - y0) / yh)) * (tone ? tone[i] : 1); col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
function blob(r, seed, sy = 1) { // lumpy foliage cluster
  const g = new THREE.IcosahedronGeometry(r, 3), p = g.attributes.position, rr = rng(seed), v = new THREE.Vector3(), mem = {};
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const key = v.x.toFixed(2) + v.y.toFixed(2) + v.z.toFixed(2); const d = mem[key] || (mem[key] = 0.8 + rr() * 0.42); v.multiplyScalar(d); p.setXYZ(i, v.x, v.y * sy, v.z); }
  // smooth, sphere-like normals + per-vertex tone variation so the crown reads as foliage, not facets
  const nrm = new Float32Array(p.count * 3), tone = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const key = 't' + v.x.toFixed(2) + v.y.toFixed(2) + v.z.toFixed(2); tone[i] = mem[key] || (mem[key] = 0.72 + rr() * 0.5); v.normalize(); nrm[i * 3] = v.x; nrm[i * 3 + 1] = v.y; nrm[i * 3 + 2] = v.z; }
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.userData.tone = tone; return g;
}
function buildProps(grp, r) {
  world.props = [];
  const mat = bend(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05, emissive: '#101418', emissiveIntensity: 0.5 }));
  const add = (parts, x, z, ry = 0) => { const m = new THREE.Mesh(mergeGeometries(parts), mat); m.rotation.y = ry; grp.add(m); world.props.push({ o: m, x, z }); return m; };
  const bark = city.sun ? '#4a3a26' : '#2a2018', leaves = city.sun ? ['#3f5a22', '#55702a', '#2f4a1c'] : city.aurora ? ['#16382c', '#1d4a36', '#0f2a22'] : ['#1f4a26', '#2c6030', '#173a1e', '#3a6a2a'];
  const tree = (seed) => {
    const q = rng(seed), h = 2.4 + q() * 1.2, ps = [part(new THREE.CylinderGeometry(0.11, 0.22, h, 8), bark, 0, h / 2, 0, 0, 0, (q() - 0.5) * 0.08, 0.3)];
    if (city.sun) { // palm
      const hh = h + 3; ps[0] = part(new THREE.CylinderGeometry(0.1, 0.2, hh, 8), bark, 0, hh / 2, 0, 0, 0, 0.05, 0.3);
      for (let k = 0; k < 9; k++) { const a = k * 0.7 + q(), g = new THREE.ConeGeometry(0.32, 3, 5); g.translate(0, 1.5, 0); ps.push(part(g, leaves[k % 3], 0, hh, 0, Math.cos(a) * 1.25, 0, Math.sin(a) * 1.25, 0.4)); }
      ps.push(part(new THREE.SphereGeometry(0.28, 8, 6), '#3a2a18', 0, hh, 0)); return ps;
    }
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + q(), g = new THREE.CylinderGeometry(0.04, 0.08, 1.3, 5); g.translate(0, 0.65, 0); ps.push(part(g, bark, 0, h * 0.82, 0, Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8, 0.2)); }
    const n = 9 + Math.floor(q() * 4);
    for (let k = 0; k < n; k++) { const a = k / n * 6.28 + q(), rad = k === 0 ? 0 : 0.7 + q() * 0.5; ps.push(part(blob(0.6 + q() * 0.5, seed * 31 + k, 0.85), leaves[Math.floor(q() * leaves.length)], Math.cos(a) * rad, h + 0.7 + (k === 0 ? 0.7 : q() * 0.9), Math.sin(a) * rad, 0, q() * 3, 0, 0.45)); }
    // tree grate
    ps.push(part(new THREE.BoxGeometry(1.3, 0.04, 1.3), '#2a2a32', 0, 0.21, 0)); return ps;
  };
  for (let i = 0; i < 18; i++) add(tree(100 + i * 7 + cityId.length), (i % 2 ? 1 : -1) * 10.2, 32 - i * (PERIOD / 18) - r() * 5, r() * 6);
  const bench = () => { const ps = []; for (let k = 0; k < 4; k++) ps.push(part(new THREE.BoxGeometry(1.7, 0.05, 0.11), '#6a4a2a', 0, 0.62, -0.2 + k * 0.14)); for (let k = 0; k < 3; k++) ps.push(part(new THREE.BoxGeometry(1.7, 0.1, 0.04), '#6a4a2a', 0, 0.82 + k * 0.15, 0.28, -0.15)); [-0.75, 0.75].forEach((x) => { ps.push(part(new THREE.BoxGeometry(0.06, 0.6, 0.5), '#1c1c22', x, 0.5, 0)); ps.push(part(new THREE.BoxGeometry(0.06, 0.6, 0.06), '#1c1c22', x, 0.95, 0.3, -0.15)); }); return ps; };
  const bin = () => [part(new THREE.CylinderGeometry(0.26, 0.22, 0.8, 12), '#22382c', 0, 0.6, 0, 0, 0, 0, 0.3), part(new THREE.CylinderGeometry(0.29, 0.29, 0.07, 12), '#16161a', 0, 1.02, 0), part(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 6), '#16161a', 0, 0.3, 0)];
  const hydrant = () => [part(new THREE.CylinderGeometry(0.13, 0.16, 0.6, 10), '#b02020', 0, 0.5, 0, 0, 0, 0, 0.3), part(new THREE.SphereGeometry(0.14, 10, 8), '#b02020', 0, 0.82, 0), part(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 8), '#c8c8d0', 0, 0.6, 0, 0, 0, Math.PI / 2), part(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 10), '#8a1818', 0, 0.23, 0)];
  const planter = (seed) => { const q = rng(seed), ps = [part(new THREE.BoxGeometry(2.2, 0.55, 0.8), '#3a3a44', 0, 0.48, 0, 0, 0, 0, 0.2)]; for (let k = 0; k < 5; k++) ps.push(part(blob(0.32 + q() * 0.16, seed + k, 0.8), leaves[k % leaves.length], -0.85 + k * 0.42, 0.92 + q() * 0.1, (q() - 0.5) * 0.2, 0, 0, 0, 0.5)); for (let k = 0; k < 4; k++) ps.push(part(new THREE.SphereGeometry(0.07, 6, 5), ['#ff5a8a', '#ffd43d', '#ffffff', '#ff8a3a'][k], -0.7 + k * 0.45 + q() * 0.1, 1.2 + q() * 0.08, 0.12)); return ps; };
  const bollards = () => { const ps = []; for (let k = 0; k < 4; k++) { ps.push(part(new THREE.CylinderGeometry(0.07, 0.08, 0.8, 8), '#2a2a32', 0, 0.6, k * 1.4)); ps.push(part(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 8), '#f2c020', 0, 0.92, k * 1.4)); } return ps; };
  const shelter = () => { const ps = [part(new THREE.BoxGeometry(0.1, 2.4, 3.6), '#1a2630', 0.7, 1.4, 0), part(new THREE.BoxGeometry(1.7, 0.08, 3.9), '#22222a', 0, 2.62, 0)]; [-1.75, 1.75].forEach((z) => ps.push(part(new THREE.BoxGeometry(0.08, 2.4, 0.08), '#30303a', -0.7, 1.4, z))); ps.push(part(new THREE.BoxGeometry(0.4, 0.06, 2.6), '#5a4026', 0.35, 0.65, 0)); return ps; };
  for (let i = 0; i < 6; i++) { const sd = i % 2 ? 1 : -1; add(bench(), sd * 10.9, 14 - i * 50 - r() * 8, sd > 0 ? -Math.PI / 2 : Math.PI / 2); add(bin(), sd * 8.3, 9 - i * 50 - r() * 8); }
  for (let i = 0; i < 4; i++) add(hydrant(), (i % 2 ? -1 : 1) * 8.1, -20 - i * 72 - r() * 10);
  for (let i = 0; i < 8; i++) add(planter(300 + i * 13), (i % 2 ? 1 : -1) * 11, 22 - i * 37 - r() * 6, Math.PI / 2);
  for (let i = 0; i < 4; i++) add(bollards(), (i % 2 ? 1 : -1) * 7.9, -8 - i * 74);
  const adT = canvasTex(128, 256, (x) => { const g = x.createLinearGradient(0, 0, 128, 256); g.addColorStop(0, city.neon[0]); g.addColorStop(1, city.neon[1]); x.fillStyle = g; x.fillRect(0, 0, 128, 256); x.fillStyle = 'rgba(255,255,255,.92)'; x.font = '700 44px Bungee, Arial'; x.textAlign = 'center'; x.fillText('SPELL', 64, 110); x.fillText('CITY', 64, 160); });
  for (let i = 0; i < 2; i++) { const sd = i ? 1 : -1, m = add(shelter(), sd * 9.6, -40 - i * 150, sd > 0 ? 0 : Math.PI); const ad = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2), bend(new THREE.MeshBasicMaterial({ map: adT, toneMapped: false, side: THREE.DoubleSide }))); ad.position.set(0, 1.4, 1.84); ad.rotation.y = Math.PI / 2; m.add(ad); }
  const poleM = bend(new THREE.MeshStandardMaterial({ color: '#15151c', roughness: 0.5, metalness: 0.6 }));
  const cwT = canvasTex(256, 64, (x) => { x.clearRect(0, 0, 256, 64); x.fillStyle = 'rgba(225,225,235,.9)'; for (let k = 0; k < 11; k++) x.fillRect(6 + k * 23, 4, 13, 56); });
  for (let i = 0; i < 2; i++) {
    const g = new THREE.Group();
    const cw = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 3.4).rotateX(-Math.PI / 2), bend(new THREE.MeshBasicMaterial({ map: cwT, transparent: true, opacity: 0.55, depthWrite: false }))); cw.position.y = 0.012; cw.renderOrder = 2; g.add(cw);
    [-1, 1].forEach((sd) => {
      const pl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 5.2, 0.16), poleM); pl.position.set(sd * 7.9, 2.6, -2.2); g.add(pl);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.12), poleM); arm.position.set(sd * 6.3, 5.1, -2.2); g.add(arm);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.0, 0.3), poleM); box.position.set(sd * 4.9, 4.7, -2.2); g.add(box);
      const lit = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), bend(new THREE.MeshBasicMaterial({ color: new THREE.Color('#30ff70').multiplyScalar(3), toneMapped: false }))); lit.position.set(sd * 4.9, 4.4, -2.04); g.add(lit);
      [0.32, 0].forEach((dy, k) => { const off = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), bend(new THREE.MeshBasicMaterial({ color: k ? '#3a3000' : '#3a0508' }))); off.position.set(sd * 4.9, 4.72 + dy, -2.04); g.add(off); });
    });
    grp.add(g); world.props.push({ o: g, x: 0, z: -60 - i * (PERIOD / 2) });
  }
}

const TRAFFIC_COLORS = ['#d8dde6', '#20242c', '#b02a30', '#2a55b8', '#e0b020', '#3a8a5a', '#8a8f98', '#ff7a2e'];
function initActors() {
  actors = new THREE.Group(); turnRoot.add(actors);
  const kinds = ['car_coupe', 'car_hatch', 'car_muscle', 'car_scooter', 'car_coupe', 'car_hatch', 'car_muscle'];
  kinds.forEach((k, i) => {
    const g = buildCar({ car: k, paint: TRAFFIC_COLORS[i % TRAFFIC_COLORS.length], glow: '' }, true), mir = new THREE.Group();
    const sh = new THREE.Group(), sd = new THREE.Mesh(new THREE.PlaneGeometry(3.2, g.userData.L * 1.25).rotateX(-Math.PI / 2), bend(new THREE.MeshBasicMaterial({ map: shared().glow, color: '#000000', transparent: true, opacity: 0.8, depthWrite: false }))); sd.position.y = 0.02; sd.renderOrder = 3; sh.add(sd);
    const tg = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 5).rotateX(-Math.PI / 2), bend(new THREE.MeshBasicMaterial({ map: shared().glow, color: new THREE.Color('#ff1020').multiplyScalar(0.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))); tg.position.set(0, 0.035, 3.8); tg.renderOrder = 4; sh.add(tg); g.add(sh);
    actors.add(g); actors.add(mir);
    traffic.push({ g, mir, kind: k, i, x: LANES[i % 3], lane: i % 3, z: -40 - i * 36, v: 10 + Math.random() * 7, L: g.userData.L, passed: false });
  });
  // swap in the realistic models when they finish loading
  loadModels(() => {
    carKey = '';
    if (MODELS.lod) traffic.forEach((c) => { const sh = c.g.children[c.g.children.length - 1]; actors.remove(c.g); actors.remove(c.mir); disposeCar(c.g); const g = buildCar({ car: c.kind, paint: TRAFFIC_COLORS[c.i % TRAFFIC_COLORS.length], glow: '' }, true), mir = new THREE.Group(); g.add(sh); actors.add(g); actors.add(mir); c.g = g; c.mir = mir; c.L = g.userData.L; });
  });
  // roadworks: a barrier with a blinking lamp and a diagonal row of cones, closing one lane
  const stripe = canvasTex(128, 32, (x) => { x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, 128, 32); x.fillStyle = '#e02a1a'; for (let k = -1; k < 6; k++) { x.beginPath(); x.moveTo(k * 28, 32); x.lineTo(k * 28 + 14, 32); x.lineTo(k * 28 + 30, 0); x.lineTo(k * 28 + 16, 0); x.fill(); } });
  const barM = bend(new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.5, emissive: '#ffffff', emissiveMap: stripe, emissiveIntensity: 0.35 })), legM = bend(new THREE.MeshStandardMaterial({ color: '#30303a', roughness: 0.6 }));
  const coneM = bend(new THREE.MeshStandardMaterial({ color: '#ff6a10', roughness: 0.5, emissive: '#ff4a00', emissiveIntensity: 0.5 })), bandM = bend(new THREE.MeshBasicMaterial({ color: '#f4f4f4' }));
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.5, 0.12), barM); bar.position.y = 0.95; g.add(bar);
    [-1.5, 1.5].forEach((lx) => { const lg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 0.5), legM); lg.position.set(lx, 0.6, 0); g.add(lg); });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb020').multiplyScalar(4), toneMapped: false })); bend(lamp.material); lamp.position.set(0, 1.4, 0); g.add(lamp);
    const cones = [];
    for (let k = 0; k < 3; k++) { const c = new THREE.Group(); const b = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.75, 14), coneM); b.position.y = 0.38; c.add(b); const bd = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.12, 14), bandM); bd.position.y = 0.42; c.add(bd); const bs = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.6), coneM); bs.position.y = 0.03; c.add(bs); actors.add(c); cones.push({ o: c, hit: 0, dx: 0, dz: 0 }); }
    actors.add(g); works.push({ g, lamp, cones, lane: 0, x: 0, z: -9999, hit: false });
  }
  const gemM = bend(new THREE.MeshBasicMaterial({ color: new THREE.Color('#40f0ff').multiplyScalar(2.2), toneMapped: false })), nitM = bend(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe040').multiplyScalar(2.6), toneMapped: false }));
  for (let i = 0; i < 9; i++) { const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), gemM); actors.add(o); gems.push({ o, x: 0, z: -9999 }); }
  for (let i = 0; i < 2; i++) { const o = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.14, 8, 20), nitM); actors.add(o); nitros.push({ o, x: 0, z: -9999 }); }
  setDriveProps(false);
}
function setDriveProps(on) {
  works.forEach((w, i) => { w.g.visible = on; w.cones.forEach((c) => { c.o.visible = on; }); if (on) placeWork(w, -150 - i * 110); });
  gems.forEach((g, i) => { g.o.visible = on; if (on) { g.x = LANES[(i * 7) % 3] + (Math.random() - 0.5) * 2; g.z = -60 - i * 30; } });
  nitros.forEach((n, i) => { n.o.visible = on; if (on) { n.x = LANES[i % 3]; n.z = -260 - i * 330; } });
}
function placeWork(w, z) { w.z = z; w.lane = Math.floor(Math.random() * 3); w.x = LANES[w.lane]; w.hit = false; w.cones.forEach((c) => { c.hit = 0; c.dx = c.dz = 0; }); }

function updateActors(dt, t, dz, px) {
  const D = drive.on && !drive.stopped;
  // traffic: same direction, slower; changes lane around roadworks; never two side by side (so one lane is always free)
  traffic.forEach((c) => {
    c.z += dz - c.v * dt;
    if (c.z > 45 || c.z < -330) { c.z = c.z > 45 ? -200 - Math.random() * 110 : 40; c.lane = drive.on ? Math.floor(Math.random() * 3) : mode === 'show' ? 0 : (Math.random() < 0.5 ? 0 : 2); c.x = LANES[c.lane]; c.v = 9 + Math.random() * 8; c.passed = false; }
    if (!drive.on && c.lane === 1 && c.z > -60 && c.z < 30) c.lane = c.x < 0 ? 0 : 2; // keep the learning lane clear
    if (!drive.on && mode === 'show' && c.lane !== 0) { if (c.z > -45) { c.z = -140 - Math.random() * 60; c.x = LANES[0]; } c.lane = 0; } // the showcase camera sits over the right lanes
    if (drive.on) works.forEach((w) => { if (w.lane === c.lane && c.z - w.z > 0 && c.z - w.z < 40) c.lane = c.lane === 1 ? (Math.random() < 0.5 ? 0 : 2) : 1; });
    traffic.forEach((o) => { if (o !== c && c.z > o.z && c.z - o.z < 20 && (o.lane !== c.lane || c.z - o.z < 9)) c.z += Math.min(6, c.v) * dt; });
    if (drive.on && jn.on && jn.phase === 'approach' && jn.z > -90 && c.z < 2) c.v = Math.max(c.v, speed + 7); // traffic ahead clears the junction instead of blocking the corner
    c.x += (LANES[c.lane] - c.x) * Math.min(1, dt * 1.5);
    const cv = c.z > -135 && !(jn.on && jn.phase !== 'exit' && c.z < jn.z + 16); // beyond ~135 m the road is lost in fog, so a visible car would seem to float c.g.visible = cv; c.mir.visible = cv && !world.lowQ; if (!cv && c.z > jn.z - 40) c.z = -400;
    c.g.position.set(c.x, 0, c.z); c.mir.position.set(c.x, 0, c.z); c.g.rotation.y = c.mir.rotation.y = (LANES[c.lane] - c.x) * -0.03;
    if (D && cv) {
      if (!c.passed && c.z > 4) { c.passed = true; drive.cb && drive.cb('pass'); }
      if (drive.inv <= 0 && Math.abs(c.x - px) < 1.85 && Math.abs(c.z) < (c.L + car.userData.L) / 2 * 0.86) {
        if (Math.abs(c.x - px) > 1.15 || c.z > -1) { const sd = px > c.x ? 1 : -1; drive.vx = sd * 5; drive.x += sd * 0.25; c.lane = Math.max(0, Math.min(2, c.lane - sd)); speed *= 0.88; shake = 6; drive.inv = 0.5; drive.cb && drive.cb('scrape'); }
        else { crash(); c.z -= 12; c.v = Math.max(c.v, speed + 8); }
      }
    }
  });
  if (!drive.on) return;
  const jHide = jn.on && jn.phase !== 'exit';
  works.forEach((w) => {
    if (jHide && w.z < jn.z + 40 && w.z > -9000) w.z = -9000;
    if (w.z <= -9000) { w.g.position.z = -9000; w.cones.forEach((c) => { c.o.position.z = -9000; }); if (!jHide) placeWork(w, -200 - Math.random() * 80); return; }
    w.z += dz; if (w.z > 30) placeWork(w, Math.min(-170, ...works.map((o) => o.z)) - 90 - Math.random() * 70);
    w.g.position.set(w.x, 0, w.z); w.lamp.visible = Math.sin(t * 9) > 0;
    w.cones.forEach((c, k) => { const side = w.lane === 0 ? 1 : w.lane === 2 ? -1 : (k % 2 ? 1 : -1); const cx = w.x + side * (0.6 + k * 0.6) * (w.lane === 1 ? 2.4 / (k + 1) : 1), cz = w.z + 7 + k * 6; if (c.hit) { c.hit += dt; c.dx += (cx - px > 0 ? 9 : -9) * dt; c.dz -= 14 * dt; } c.o.position.set(cx + c.dx, c.hit ? Math.max(0, Math.sin(c.hit * 5) * 1.2) : 0, cz + c.dz); c.o.rotation.z = c.hit * 6; if (D && !c.hit && Math.abs(cx - px) < 1.1 && Math.abs(cz) < 2.2) { c.hit = 0.001; drive.cb && drive.cb('cone'); speed *= 0.9; shake = 4; } });
    if (D && !w.hit && drive.inv <= 0 && Math.abs(w.x - px) < 2.6 && Math.abs(w.z) < 2.3) { w.hit = true; crash(); }
  });
  gems.forEach((g) => { g.z += dz; if (jHide && g.z < jn.z + 12) g.o.visible = false; if (g.z > 12) { g.z = -190 - Math.random() * 90; g.x = LANES[Math.floor(Math.random() * 3)] + (Math.random() - 0.5) * 2; g.o.visible = true; } g.o.position.set(g.x, g.z > -135 ? 0.9 + Math.sin(t * 3 + g.x) * 0.12 : -50, g.z); g.o.rotation.y = t * 2.5; if (D && g.o.visible && Math.abs(g.x - px) < 1.5 && Math.abs(g.z) < 2.4) { g.o.visible = false; drive.cb && drive.cb('gem'); } });
  nitros.forEach((n) => { n.z += dz; if (jHide && n.z < jn.z + 12) n.o.visible = false; if (n.z > 12) { n.z = -420 - Math.random() * 320; n.x = LANES[Math.floor(Math.random() * 3)]; n.o.visible = true; } n.o.position.set(n.x, n.z > -135 ? 1.0 : -50, n.z); n.o.rotation.y = t * 3; if (D && n.o.visible && Math.abs(n.x - px) < 1.6 && Math.abs(n.z) < 2.4) { n.o.visible = false; drive.nitro = 2.8; shake = 5; drive.cb && drive.cb('nitro'); } });
}
function crash() { speed *= 0.5; shake = 16; drive.inv = 1.3; drive.nitro = 0; drive.cb && drive.cb('crash'); }

function assignWord(sg) {
  const w = world.words[world.wordI % world.words.length], col = city.neon[world.wordI % city.neon.length]; world.wordI++;
  const key = w + col; let t = world.texCache[key]; if (!t) t = world.texCache[key] = signTex(w, col);
  if (sg.m.material.map !== t) { sg.m.material.map = t; sg.m.material.needsUpdate = true; }
}

function ensureCar() {
  const eq = (G.st && G.st.equip) || {}, key = [eq.car, eq.paint, eq.glow].join('|');
  if (key === carKey && car) return;
  carKey = key;
  [car, carMirror].forEach((c) => { if (c) { scene.remove(c); disposeCar(c); } });
  car = buildCar(eq); scene.add(car);
  carMirror = new THREE.Group(); carMirror.userData.wheels = []; scene.add(carMirror);
  if (!roadGlow) {
    const mk = (col, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shared().glow, color: new THREE.Color(col).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.renderOrder = 4; scene.add(m); return m; };
    roadGlow = { tail: mk('#ff1020', 0.28), head: mk('#fff0c8', 0.4) };
  }
  roadGlow.tail.scale.set(3, 1, 3.6); roadGlow.tail.position.set(0, 0.035, car.userData.L / 2 + 1.2);
  roadGlow.head.scale.set(6, 1, 12); roadGlow.head.position.set(0, 0.035, -car.userData.L / 2 - 6);
  const S = shared(), gl = (G.item(eq.glow) || {}).color;
  if (!shadowMesh) { shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: S.glow, color: '#000000', transparent: true, opacity: 0.85, depthWrite: false })); shadowMesh.renderOrder = 3; scene.add(shadowMesh); }
  shadowMesh.scale.set(3.2, 1, car.userData.L * 1.25); shadowMesh.position.y = 0.02;
  if (!glowMesh) { glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: S.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); glowMesh.renderOrder = 4; scene.add(glowMesh); glowLight = new THREE.PointLight('#ffffff', 0, 7, 1.5); glowLight.position.set(0, 0.12, 0); scene.add(glowLight); }
  glowMesh.visible = !!gl; glowMesh.scale.set(5.2, 1, car.userData.L * 1.7); glowMesh.position.y = 0.03; glowMesh.userData.c = gl;
  if (gl && gl !== 'rainbow') { glowMesh.material.color.set(gl).multiplyScalar(0.8); glowLight.color.set(gl); }
  glowLight.intensity = gl ? 5 : 0;
  if (!headSpot) { headSpot = new THREE.SpotLight('#fff1cc', 320, 60, 0.55, 0.7, 1.3); scene.add(headSpot); scene.add(headSpot.target); }
  headSpot.position.set(0, 0.75, car.userData.frontZ); headSpot.target.position.set(0, 0, car.userData.frontZ - 16);
}

function setQuality(l) {
  qLevel = l; quality = [1.5, 1.15, 1, 0.8][l]; world.lowQ = l >= 1;
  if (bloom) bloom.enabled = l < 2; if (grainPass) grainPass.enabled = l < 2;
  if (l >= 1 && scene && staticEnv) scene.environment = staticEnv;
  if (renderer) resize();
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
  // outside the driving game the scene is a backdrop: draw it at ~30 fps so typing stays instant
  const nowMs = performance.now(); if (!drive.on && nowMs - lastDraw < 30) return; lastDraw = nowMs;
  const dt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime;
  // adaptive quality for slow phones
  // adaptive quality: step down whenever the average frame is slow (never back up, to avoid flicker)
  frames++; perfT += dt; perfN++;
  if (perfN >= 50) { const avg = perfT / perfN; perfT = perfN = 0; if (frames > 60 && avg > (drive.on ? 0.024 : 0.04) && qLevel < 3) setQuality(qLevel + 1); }
  if (drive.on) {
    drive.nitro = Math.max(0, drive.nitro - dt); drive.inv = Math.max(0, drive.inv - dt);
    const fast = drive.nitro > 0 || drive.boost;
    const tg = drive.stopped ? 0 : drive.top * (drive.nitro > 0 ? 1.6 : drive.boost ? 1.45 : drive.brake ? 0.35 : 1);
    const jAp = jn.on && jn.phase !== 'exit', cap = jAp ? (jn.phase === 'turn' ? 16 : 13.5 + Math.max(0, -jn.z - JS) * 0.3) : 1e9;
    speed += Math.max(-(drive.stopped ? 9 : 22) * dt, Math.min((fast ? 24 : 7) * dt, Math.min(tg, cap) - speed));
    if (jAp) { drive.curveTarget = 0; drive.curveT = 2; if (jn.z > -170) uCurve.value *= Math.pow(0.05, dt); }
    // turns: straight / bend / sharp bend, alternating direction often (S-curves)
    drive.curveT -= dt; if (drive.curveT <= 0 && !drive.stopped) {
      const k = Math.random(), prev = drive.curveTarget, dir = prev !== 0 ? (Math.random() < 0.7 ? -Math.sign(prev) : Math.sign(prev)) : (Math.random() < 0.5 ? -1 : 1);
      drive.curveTarget = (prev !== 0 && k < 0.22) ? 0 : dir * (k < 0.6 ? 0.0024 : 0.0046);
      drive.curveT = drive.curveTarget === 0 ? 2 + Math.random() * 2 : 3.5 + Math.random() * 3.5;
      if (drive.curveTarget !== 0 && drive.cb) drive.cb('turn', { dir: Math.sign(drive.curveTarget), sharp: Math.abs(drive.curveTarget) > 0.003 });
    }
    uCurve.value += (drive.curveTarget - uCurve.value) * Math.min(1, dt * 0.9);
    // analog steering with a little weight: input -> smoothed wheel -> lateral velocity
    drive.steerS += (drive.steer - drive.steerS) * Math.min(1, dt * 12);
    const want = drive.steerS * drive.handling * Math.min(1, speed / 8) * (1 + Math.min(0.5, speed / 80));
    drive.vx += (want - drive.vx) * Math.min(1, dt * 8);
    if (jn.on && jn.phase === 'turn') drive.vx *= Math.pow(0.02, dt); else
    drive.x += (drive.vx - (uCurve.value / 0.0046) * 3.7 * Math.min(1.5, speed / 26)) * dt;
    if (Math.abs(drive.x) > 6.2) { drive.vx *= 0.3; if (speed > 12) speed -= 10 * dt; }
    drive.x = Math.max(-6.2, Math.min(6.2, drive.x)); drive.dist += speed * dt;
  } else {
    if (boostT > 0) { boostT -= dt; if (boostT <= 0) target = mode === 'show' ? 15 : 24; }
    speed += (target - speed) * Math.min(1, dt * 2.4);
    uCurve.value += ((mode === 'chase' ? Math.sin(t * 0.2) * 0.0018 : 0) - uCurve.value) * Math.min(1, dt * 0.6);
  }
  speed +=  0; dist += speed * dt; shake *= Math.pow(0.02, dt); fovKick += ((speed > 40 ? Math.min(14, (speed - 40) / 5) : 0) - fovKick) * Math.min(1, dt * 5);
  let dz = speed * dt;
  ensureCar();
  // junction life-cycle
  if (drive.on && jn.J) {
    const px = drive.x, raw = dz;
    if (!jn.on) { if (drive.dist > jn.next && !drive.stopped) spawnJunction(); }
    else if (jn.phase === 'approach') { if (jn.z + dz >= -JS) { dz = Math.max(0, -JS - jn.z); jn.dir = Math.abs(drive.steerS) > 0.3 ? Math.sign(drive.steerS) : (px < 0 ? -1 : 1); jn.R = RC + 7.5 - jn.dir * px; jn.phi = 0; jn.t = 0; jn.phase = 'turn'; drive.cb && drive.cb('turning', { dir: jn.dir }); } }
    else if (jn.phase === 'turn') {
      // drive a real arc: the world turns about the centre of the corner circle, at the car's own speed
      dz = 0; jn.phi = Math.min(Math.PI / 2, jn.phi + Math.max(speed, 9) * dt / jn.R); jn.t = jn.phi / (Math.PI / 2);
      const th = jn.dir * jn.phi, cxp = px + jn.dir * jn.R;
      turnRoot.rotation.y = th; turnRoot.position.set(cxp - cxp * Math.cos(th), 0, cxp * Math.sin(th));
      if (jn.phi >= Math.PI / 2) finishTurn(px);
    } else if (jn.J.position.z > 240) { jn.on = false; jn.J.visible = false; world.bld.forEach((b) => b.list.forEach((it) => { if (it.z > 0) it.hid = false; })); }
    if (jn.on && jn.phase !== 'turn') { jn.J.position.z += dz; if (jn.phase === 'approach') jn.z = jn.J.position.z; }
    dist -= raw - dz; drive.dist -= raw - dz;
    if (jn.on && jn.phase !== 'exit') world.sw.forEach((sw) => { const len = Math.max(0.01, 40 - (jn.z + JS)); sw.scale.z = len / PERIOD; sw.position.z = 40 - len / 2; });
    else if (jn.on) { const sw = world.sw[jn.dir > 0 ? 1 : 0], len = Math.max(0.01, Math.min(PERIOD, jn.J.position.z - JS + 260)); sw.scale.z = len / PERIOD; sw.position.z = -260 + len / 2; } // leave the mouth of the street we came from open
  }
  const jh = jn.on && jn.phase !== 'exit', jcut = jn.z, jx = jn.on && jn.phase === 'exit', jxz = jn.J ? jn.J.position.z : 0; // jx: keep the rounded corners of the street we left clear
  // road scroll
  world.roadTex.offset.y = world.lineTex.offset.y = (dist / 24) % 1; world.puddle.offset.y = (dist / 48) % 1;
  // buildings
  world.bld.forEach((b) => { b.list.forEach((it, i) => { it.z += dz; if (it.z > 60) { it.z -= PERIOD; it.hid = false; } tmpV.set(it.x, 0, it.z); if (it.hid || (jh && it.z - b.c.w * it.sz / 2 < jcut + 12)) tmpS.set(0, 0, 0); else tmpS.set(it.sx, it.sy, it.sz); tmpM.compose(tmpV, tmpQ, tmpS); b.mesh.setMatrixAt(i * 2, tmpM); tmpS.y = -it.sy; tmpM.compose(tmpV, tmpQ, tmpS); b.mesh.setMatrixAt(i * 2 + 1, tmpM); }); b.mesh.instanceMatrix.needsUpdate = true; });
  // lamps
  let near = null; tmpS.set(1, 1, 1);
  world.lamps.forEach((l, i) => { l.z += dz; if (l.z > 60) l.z -= PERIOD; const lh = (jh && l.z < jcut + JS + 3) || (jx && Math.abs(l.z - jxz) < JS + 2) ? 0 : 1; tmpS.set(lh, lh, lh); tmpV.set(l.s * 8.2, 0, l.z); tmpM.compose(tmpV, tmpQ, tmpS); world.poles.setMatrixAt(i, tmpM); tmpV.set(l.s * 7.4, 7, l.z); tmpM.compose(tmpV, tmpQ, tmpS); world.bulbs.setMatrixAt(i * 2, tmpM); tmpV.y = -7; tmpM.compose(tmpV, tmpQ, tmpS); world.bulbs.setMatrixAt(i * 2 + 1, tmpM); tmpV.set(l.s * 5.5, 0.025, l.z); tmpM.compose(tmpV, tmpQ, tmpS); world.pools.setMatrixAt(i, tmpM); if (!near || Math.abs(l.z + 1) < Math.abs(near.z + 1)) near = l; });
  world.poles.instanceMatrix.needsUpdate = world.bulbs.instanceMatrix.needsUpdate = world.pools.instanceMatrix.needsUpdate = true;
  if (near) lampLight.position.set(near.s * 6.5, 6.6, near.z);
  // signs
  world.signs.forEach((s) => { s.z += dz; if (s.z > 30) { s.z -= PERIOD; assignWord(s); } const sv = !(jh && s.z < jcut + JS + 3); s.m.visible = s.mir.visible = sv; if (s.posts) { s.posts.visible = sv; s.legs.forEach((l) => { l.visible = sv; }); } s.m.position.set(s.x, s.y, s.z); s.mir.position.set(s.x, -s.y, s.z); if (s.posts) { s.posts.position.set(0, s.y + 1.4, s.z - 0.1); s.legs.forEach((l) => l.position.set(l.userData.s * 7.6, 4.7, s.z - 0.1)); } });
  // rain
  if (world.rain) { const p = world.rain.geometry.attributes.position.array, sl = 0.06 + speed * 0.012; world.rainP.forEach((d, i) => { d[1] -= 26 * dt; d[2] += dz * 0.6; if (d[1] < 0 || d[2] > 14) { d[1] = 18 + Math.random() * 4; d[2] = 12 - Math.random() * 60; d[0] = (Math.random() - 0.5) * 44; } p[i * 6] = d[0]; p[i * 6 + 1] = d[1]; p[i * 6 + 2] = d[2]; p[i * 6 + 3] = d[0]; p[i * 6 + 4] = d[1] + 0.7; p[i * 6 + 5] = d[2] - sl * 6; }); world.rain.geometry.attributes.position.needsUpdate = true; }
  if (world.aur) world.aur.forEach((m, k) => { m.material.opacity = 0.5 + 0.35 * Math.sin(t * 0.5 + k * 1.7); m.position.x += Math.sin(t * 0.2 + k) * 0.03; });
  // car
  const hov = car.userData.hover, bob = hov ? 0.32 + Math.sin(t * 2.6) * 0.06 : Math.sin(t * 9) * 0.004 * Math.min(1, speed / 20);
  const sway = drive.on ? drive.x : Math.sin(t * 0.5) * 0.35;
  const tkRoll = drive.on && jn.on && jn.phase === 'turn' ? -jn.dir * Math.sin(jn.t * Math.PI) * 0.045 : 0; // body leans out of the corner
  car.position.set(sway, bob, 0); car.rotation.set(-Math.min(0.03, fovKick * 0.003), drive.on ? -drive.vx * 0.028 - uCurve.value * 55 - (jn.on && jn.phase === 'turn' ? jn.dir * Math.sin(jn.t * Math.PI) * 0.14 : 0) : -Math.cos(t * 0.5) * 0.02, (hov ? Math.sin(t * 1.3) * 0.03 : 0) + (drive.on ? drive.vx * 0.008 + tkRoll : 0));
  car.visible = !(drive.on && drive.inv > 0.5 && Math.sin(t * 40) > 0.3);
  updateActors(dt, t, dz, sway);
  world.props.forEach((p) => { p.z += dz; if (p.z > 45) p.z -= PERIOD; p.o.visible = !(jh && p.z < jcut + JS + 3) && !(jx && Math.abs(p.z - jxz) < JS + 2); p.o.position.set(p.x, 0, p.z); });
  if (drive.on && drive.cb) drive.cb('tick', { dt, speed, dist: drive.dist, nitro: drive.nitro > 0, boost: drive.boost && !drive.stopped, stopped: drive.stopped && speed < 0.5 });
  carMirror.position.set(sway, -bob, 0); carMirror.rotation.set(-car.rotation.x, car.rotation.y, -car.rotation.z);
  const wr = dist / 0.34 * (car.userData.model ? -1 : 1); car.userData.wheels.forEach((w) => { w.rotation.x = -wr; }); carMirror.userData.wheels.forEach((w) => { w.rotation.x = -wr; });
  const fl = drive.on ? ((drive.boost || drive.nitro > 0) && !drive.stopped ? 1 : 0) : Math.max(0, Math.min(1, (speed - 34) / 30)); [car, carMirror].forEach((c) => c.children.forEach((o) => { if (o.geometry && o.geometry.type === 'ConeGeometry') { o.visible = fl > 0.02; o.scale.set(1, fl * (1.6 + Math.random() * 0.8), 1); } }));
  shadowMesh.position.x = glowMesh.position.x = glowLight.position.x = roadGlow.tail.position.x = roadGlow.head.position.x = sway; shadowMesh.material.opacity = hov ? 0.45 : 0.85;
  if (glowMesh.userData.c === 'rainbow') { glowMesh.material.color.setHSL((t * 0.25) % 1, 1, 0.55).multiplyScalar(0.8); glowLight.color.setHSL((t * 0.25) % 1, 1, 0.55); }
  headSpot.position.x = sway; headSpot.target.position.x = sway;
  // camera: showcase (menus) vs chase (playing)
  const portrait = W / H < 0.9, o = t * 0.12;
  const tk = drive.on && jn.on && jn.phase === 'turn' ? jn.dir * Math.sin(jn.t * Math.PI) : 0; // camera swings wide and looks into the corner
  const tp = drive.on ? (portrait ? tmpV.set(sway * 0.75 - tk * 3.4, 3.9, 11) : tmpV.set(sway * 0.75 - tk * 3.4, 2.5, 8.2)) : mode === 'show' ? tmpV.set(5.6 + Math.sin(o) * 1.2, 1.35 + Math.sin(o * 0.7) * 0.2, 6.2 + Math.cos(o) * 0.8) : portrait ? tmpV.set(1.3 + Math.sin(o) * 0.4, 2.7, 10) : tmpV.set(2.4 + Math.sin(o) * 0.5, 1.9, 7.2);
  if (portrait && mode === 'show') tp.multiplyScalar(1.05);
  camPos.lerp(tp, Math.min(1, dt * 1.8));
  camLook.lerp(drive.on ? tmpS.set(sway * 0.85 + uCurve.value * 900 + drive.vx * 0.12 + tk * 4.5, 0.9, -9) : tmpS.set(sway * 0.6, 0.65, mode === 'show' ? -0.6 : -5), Math.min(1, dt * (drive.on ? 5 : 2)));
  if (drive.on) camPos.lerp(tp, Math.min(1, dt * 3));
  camera.position.copy(camPos); camera.position.x += (Math.random() - 0.5) * shake * 0.02; camera.position.y += (Math.random() - 0.5) * shake * 0.02;
  camera.lookAt(camLook); if (drive.on) camera.rotateZ(-uCurve.value * 22); camera.fov = (portrait ? 58 : 46) + fovKick;
  // keep the car in the part of the screen the UI leaves free
  camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  tmpS.set(sway, 0.55, 0).project(camera); const cy = (1 - tmpS.y) / 2 * H, want = panelTop > 0 ? Math.min(cy, Math.max(70, panelTop - 78)) : cy;
  viewOff += ((cy - want) - viewOff) * Math.min(1, dt * 5);
  if (Math.abs(viewOff) > 0.5) camera.setViewOffset(W, H, 0, viewOff, W, H);
  world.sky.position.copy(camera.position);
  // live reflections: the real street (signs, lamps, buildings) rendered into a cube map around the car
  if (cubeCam && qLevel === 0 && frames % (drive.on ? 8 : 12) === 0) {
    const hide = [car, carMirror, shadowMesh, glowMesh, world.rain].filter(Boolean), vis = hide.map((o) => o.visible);
    hide.forEach((o) => { o.visible = false; });
    scene.environment = staticEnv; cubeCam.position.set(sway, 1.1, 0); cubeCam.update(renderer, scene);
    hide.forEach((o, i) => { o.visible = vis[i]; }); scene.environment = cubeRT.texture;
  } else if (cubeCam && qLevel > 0 && scene.environment !== staticEnv) scene.environment = staticEnv;
  if (grainPass) grainPass.uniforms.t.value = t;
  composer.render();
}

function init3D(cv) {
  canvas = cv;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NoToneMapping; clock = new THREE.Clock();
  scene = new THREE.Scene(); turnRoot = new THREE.Group(); scene.add(turnRoot); camera = new THREE.PerspectiveCamera(48, 1, 0.1, 900);
  composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.6, 0.9); composer.addPass(bloom);
  grainPass = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; uniform float t; varying vec2 vUv; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + t * 7.0) * 43758.5453); } void main(){ vec2 d = vUv - 0.5; float r2 = dot(d, d); vec3 c = vec3(texture2D(tDiffuse, vUv + d * r2 * 0.012).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d * r2 * 0.012).b); c *= 1.0 - r2 * 0.9; c += (h(vUv * 900.0) - 0.5) * 0.035 * (0.4 + c); gl_FragColor = vec4(c, 1.0); }' });
  composer.addPass(grainPass);
  cubeRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }); cubeCam = new THREE.CubeCamera(0.3, 400, cubeRT);
  const out = new OutputPass(); composer.addPass(out); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
  if (G.st && G.st.equip && CITIES[G.st.equip.city]) { cityId = G.st.equip.city; city = CITIES[cityId]; }
  buildWorld(); initActors(); setQuality(MOBILE ? 1 : 0);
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
    if (pv.car) { pv.s.remove(pv.car); disposeCar(pv.car); }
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
  G.sceneCruise = (v) => { if (drive.on) { drive.on = false; drive.cb = null; setDriveProps(false); resetJunction(); } mode = v <= 150 ? 'show' : 'chase'; target = mode === 'show' ? 15 : 24; };
  // free-drive mini game
  G.driveStart = (o, cb) => { resetJunction(); jn.next = 40; Object.assign(drive, { on: true, boost: false, brake: false, vx: 0, stopped: false, x: 0, steer: 0, steerS: 0, nitro: 0, inv: 1.5, dist: 0, curveT: 2, curveTarget: 0, top: o.top, handling: o.handling, cb }); mode = 'chase'; setDriveProps(true); traffic.forEach((c, i) => { c.z = -70 - i * 40; c.lane = i % 3; c.x = LANES[c.lane]; c.passed = false; }); };
  G.driveSteer = (v) => { drive.steer = v; };
  G.driveBoost = (on) => { drive.boost = !!on; };
  G.driveBrake = (on) => { drive.brake = !!on; };
  G.driveEnd = () => { drive.stopped = true; };
  G.drawPreview = preview;
};
