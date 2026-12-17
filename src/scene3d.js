/* Spell City 3D world (three.js). Replaces the 2D canvas scene when WebGL is available; same G.scene* API.
   Build: npm run build  ->  js/scene3d.js */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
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
// Three car bodies. Each: hero (player, detailed) + lod (traffic / rivals). Material names are mapped to game materials.
const MODEL_DEFS = {
  concept: { files: ['car', 'car-lod'], flip: true, wheels: /^Wheel(Front|Rear)[LR]$/, map: { paint: /^Paint 1/, p2: /^Paint 2/, glass: /^Glass$/, rim: /^Rim1$/, head: /^Headlight$/, tail: /^Brakelight$/ } },
  gt: { files: ['gt', 'gt-lod'], flip: false, crease: 0.75, wheels: /^wheel_(fl|fr|rl|rr)$/, map: { paint: /^Body_Color$/, p2: /^(Ferrari_Yellow|_0098_DodgerBlue)$/, glass: /^Glass_Gray$/, rim: /^metal_chrome$/, head: /^Projector_Glass$/, tail: /^Taillight_Glass$/ } },
  classic: { files: ['classic', 'classic'], flip: true, crease: 0.62, wheels: /^Wheel(FL|FR|RL|RR)$/, map: { paint: /^BodyPaint$/, p2: /^BodyPaint_Accent$/, glass: /^Glass$/, rim: /^Chrome$/, head: /^HeadLight$/, tail: /^BrakeLight/ } }
};
const MODELS = {}; // name -> { hero, lod }
// The shop's cars: a body + a trim (rims, second colour, ride height).
const TRIMS = {
  car_scooter: { model: 'concept', rim: '#c9d0da', p2: '#15161a', drop: 0 },
  car_coupe: { model: 'classic', rim: '#d8dde6', p2: '#101114', drop: 0 },
  car_hatch: { model: 'concept', rim: '#e8ebf0', p2: '#e9ecf2', drop: 0 },
  car_racer: { model: 'gt', rim: '#1c1d22', p2: '#0c0c0e', drop: 0 },
  car_muscle: { model: 'classic', rim: '#f4f6fa', p2: '#e9ecf2', drop: 0, chrome: true },
  car_hover: { model: 'concept', rim: '#22e5ff', p2: '#0e1a22', drop: 0, hover: true },
  car_comet: { model: 'gt', rim: '#ffc23a', p2: '#1a1204', drop: 0.01, chrome: true }
};
function prepModel(gltf, hero, def) {
  const root = gltf.scene, wrap = new THREE.Group(), inner = new THREE.Group();
  // bodies shipped without usable normals get smooth shading that keeps hard edges (crease angle)
  if (def.crease) root.traverse((o) => {
    if (!o.isMesh) return; const src = o.geometry, p = src.attributes.position, arr = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { arr[i * 3] = p.getX(i); arr[i * 3 + 1] = p.getY(i); arr[i * 3 + 2] = p.getZ(i); }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); if (src.index) g.setIndex(Array.from(src.index.array));
    g = mergeVertices(g, 2e-4); o.geometry = toCreasedNormals(g, def.crease);
  });
  inner.add(root); wrap.add(inner); inner.rotation.y = def.flip ? Math.PI : 0; wrap.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(wrap, true), c = box.getCenter(new THREE.Vector3()); // precise: rotated child nodes inflate the cheap box and would lift the car off the road
  inner.position.set(-c.x, -box.min.y, -c.z); wrap.updateMatrixWorld(true);
  const L = box.max.z - box.min.z; wrap.userData = { L, frontZ: -L / 2, model: true, wheels: [] };
  // wheel nodes pivot at their axle and (after the build step) are unrotated, so they roll about local X
  if (hero) root.traverse((o) => { if (def.wheels.test(o.name)) { o.quaternion.identity(); o.name = 'wheel'; } });
  wrap.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; const m = o.material; if (m.map) m.map.anisotropy = 4; if (!m.transparent) o.castShadow = true; } });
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
  // bodies load one after another (the first is the player's default car), calling done() after each
  const names = Object.keys(MODEL_DEFS); let k = 0;
  const next = () => {
    if (k >= names.length) return; const name = names[k++], def = MODEL_DEFS[name], m = {}; let n = 0;
    const fin = (e) => { if (e) console.warn('model load failed', name, e); if (++n === 2) { if (m.hero || m.lod) { MODELS[name] = { hero: m.hero || m.lod, lod: m.lod || m.hero }; done(name); } next(); } };
    loadGltfJson('models/' + def.files[0] + '.json', (g) => { try { m.hero = prepModel(g, true, def); } catch (e) { console.warn(e); } fin(); }, fin);
    if (def.files[1] === def.files[0]) loadGltfJson('models/' + def.files[0] + '.json', (g) => { try { m.lod = prepModel(g, false, def); } catch (e) { console.warn(e); } fin(); }, fin);
    else loadGltfJson('models/' + def.files[1] + '.json', (g) => { try { m.lod = prepModel(g, false, def); } catch (e) { console.warn(e); } fin(); }, fin);
  };
  next();
}
const matCache = {};
function trimMat(src, key, fn) { const k = src.uuid + key; if (!matCache[k]) { matCache[k] = src.clone(); fn(matCache[k]); bend(matCache[k]); } return matCache[k]; }
function buildCarModel(eq, lod) {
  const T = TRIMS[eq.car] || TRIMS.car_scooter, name = MODELS[eq.model || T.model] ? (eq.model || T.model) : 'concept', def = MODEL_DEFS[name], M = def.map;
  const tpl = lod ? MODELS[name].lod : MODELS[name].hero, g = tpl.clone(true), S = shared();
  g.userData = { L: tpl.userData.L, frontZ: tpl.userData.frontZ, model: true, wheels: [], hover: !!T.hover && !lod };
  const paint = paintMaterial(eq.paint);
  if (paint.userData.grad) { paint.vertexColors = false; paint.color.set('#ff4a5e'); paint.iridescence = 1; paint.iridescenceIOR = 1.9; }
  g.traverse((o) => {
    if (o.name === 'wheel') { g.userData.wheels.push(o); if (T.hover && !lod) o.visible = false; }
    if (!o.isMesh) return;
    const n = o.material.name || '';
    if (M.paint.test(n)) { if (o.material.normalMap && !paint.normalMap) { paint.normalMap = o.material.normalMap; paint.normalScale.copy(o.material.normalScale); } o.material = paint; }
    else if (M.p2.test(n)) o.material = trimMat(o.material, 'p2' + T.p2, (m) => { m.color.set(T.p2); m.iridescence = 0; m.map = null; m.metalness = 0.5; m.roughness = 0.35; });
    else if (M.glass.test(n)) o.material = lod || name !== 'concept' ? S.glass : S.glassClear;
    else if (M.rim.test(n)) o.material = trimMat(o.material, 'rim' + T.rim + (T.chrome ? 'c' : ''), (m) => { m.color.set(T.rim); m.metalness = 1; m.roughness = T.chrome ? 0.08 : 0.28; m.map = null; });
    else if (M.head.test(n)) o.material = trimMat(o.material, 'h', (m) => { m.emissive.set('#fff3d6'); m.emissiveIntensity = 5; });
    else if (M.tail.test(n)) o.material = trimMat(o.material, 'b', (m) => { m.color.set('#3a0508'); m.emissive.set('#ff0a14'); m.emissiveIntensity = 4; m.transparent = false; m.opacity = 1; });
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
  if (MODELS.concept || MODELS[eq.model]) { try { return buildCarModel(eq, lod); } catch (e) { console.warn('model car failed', e); } }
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

// One shadow-casting light follows the car. Shadows are on for quality levels 0-1 and switched off on slow devices.
function shadowLight(col, intensity) {
  const l = new THREE.DirectionalLight(col, intensity); l.castShadow = true; l.shadow.mapSize.set(2048, 2048);
  const c = l.shadow.camera; c.left = -46; c.right = 46; c.top = 46; c.bottom = -46; c.near = 1; c.far = 260; l.shadow.bias = -0.0004; l.shadow.normalBias = 0.05;
  return l;
}
function castAll(o, recv) { o.traverse((m) => { if (m.isMesh && !(m.material && (m.material.transparent || m.material.blending === THREE.AdditiveBlending))) { m.castShadow = true; if (recv) m.receiveShadow = true; } }); return o; }
const SUN = [];
// Real-world lighting: three small HDR photographs (Poly Haven, CC0) give the cars believable reflections and fill light.
const ENV = {}; // biome id -> { tex (equirect float texture), pm (prefiltered, main renderer) }
function loadEnv(id, file, done) {
  fetch('assets/' + file).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((j) => {
    const b = b64ToBytes(j.data), n = j.w * j.h, f = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const e = b[i * 4 + 3], k = e ? Math.pow(2, e - 136) : 0; f[i * 4] = Math.min(40, b[i * 4] * k); f[i * 4 + 1] = Math.min(40, b[i * 4 + 1] * k); f[i * 4 + 2] = Math.min(40, b[i * 4 + 2] * k); f[i * 4 + 3] = 1; }
    const tex = new THREE.DataTexture(f, j.w, j.h, THREE.RGBAFormat, THREE.FloatType); tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.LinearSRGBColorSpace; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.flipY = true; tex.needsUpdate = true;
    const pg = new THREE.PMREMGenerator(renderer); ENV[id] = { tex, pm: pg.fromEquirectangular(tex).texture }; pg.dispose(); done();
  }).catch((e) => console.warn('env load failed', id, e));
}
// Photographic assets (Poly Haven + ambientCG, CC0): real skies, lighting, asphalt, ground and building facades.
const AS = { man: null, sky: {}, tex: {}, fac: [], imp: {}, started: false };
const HOME_BIO = { city_downtown: 'city', city_harbor: 'harbor', city_desert: 'desert', city_sky: 'sky', city_aurora: 'forest' };
function loadAssets() {
  if (AS.started) return; AS.started = true;
  fetch('assets/manifest.json').then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((man) => {
    const TL = new THREE.TextureLoader(), fire = () => { try { applyAssets(); } catch (e) { console.warn(e); } };
    // phones get smaller copies of the photos so the graphics memory stays modest
    const shrink = (t, max) => { const im = t.image, lim = MOBILE ? max : max * 2; if (!im || im.width <= lim) return; const c = document.createElement('canvas'); c.width = lim; c.height = Math.round(im.height * lim / im.width); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true; };
    const tex = (file, srgb) => { const t = TL.load('assets/' + file, () => { shrink(t, 512); fire(); }); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
    Object.keys(man.sky).forEach((id, qi) => { const d = man.sky[id]; TL.load('assets/' + d.file, (t) => { shrink(t, 2048); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; AS.sky[id] = t; fire(); }); setTimeout(() => loadEnv(id, d.env, fire), id === (HOME_BIO[cityId] || 'city') ? 0 : 1200 + qi * 600); });
    Object.keys(man.tex).forEach((k) => { const d = man.tex[k]; AS.tex[k] = { d: tex(d.d, true), n: tex(d.n), arm: d.arm ? tex(d.arm) : null }; });
    AS.fac = man.fac.map((f) => ({ def: f, mat: new THREE.MeshStandardMaterial({ map: tex(f.d, true), normalMap: tex(f.n), emissiveMap: tex(f.e, true), emissive: '#ffffff', emissiveIntensity: f.emi * 0.16, roughness: 0.72, metalness: 0.12, side: THREE.DoubleSide }) }));
    // scanned trees drawn as two crossed cards (colour photo + cut-out mask), lit by the scene
    Object.keys(man.imp || {}).forEach((k) => { const d = man.imp[k], c = TL.load('assets/' + d.c, () => { shrink(c, 768); fire(); }), al = TL.load('assets/' + d.a, () => { shrink(al, 768); fire(); }); c.colorSpace = THREE.SRGBColorSpace; c.anisotropy = 4; const w = d.w / 2, h = d.h, P = [], U = [], N = [], I = [];
      [[1, 0, 0], [0, 1, 0.5]].forEach(([ax, az, u0]) => { const o = P.length / 3; P.push(-w * ax, 0, -w * az, w * ax, 0, w * az, w * ax, h, w * az, -w * ax, h, -w * az); U.push(u0, 0, u0 + 0.5, 0, u0 + 0.5, 1, u0, 1); for (let q = 0; q < 4; q++) N.push(0, 1, 0); I.push(o, o + 1, o + 2, o, o + 2, o + 3, o, o + 2, o + 1, o, o + 3, o + 2); });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
      AS.imp[k] = { geo: g, mat: new THREE.MeshStandardMaterial({ map: c, alphaMap: al, alphaTest: 0.42, roughness: 1, metalness: 0, envMapIntensity: 1.25 }) }; });
    AS.man = man; fire();
  }).catch((e) => console.warn('assets failed', e));
}
// Sky dome: a real photograph of the sky (upper part of a panorama), cross-faded between biomes; falls back to a gradient until it loads.
function skyMat() {
  const c = () => ({ value: new THREE.Color() });
  return new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { tA: { value: null }, tB: { value: null }, mixK: { value: 0 }, hasA: { value: 0 }, hasB: { value: 0 }, crop: { value: 0.625 }, gainA: { value: 1 }, gainB: { value: 1 }, cA: c(), cB: c(), cC: c(), cD: c(), cF: c() },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tA, tB; uniform float mixK, hasA, hasB, crop, gainA, gainB; uniform vec3 cA, cB, cC, cD, cF; varying vec3 vD;
      vec3 samp(sampler2D t, vec3 d, float v){ float u = atan(d.x, -d.z) / 6.2831853 + 0.5; return texture2D(t, vec2(u, 1.0 - min(v / crop, 1.0))).rgb; }
      void main(){ vec3 d = normalize(vD); float h = d.y, v = acos(clamp(h, -1.0, 1.0)) / 3.14159265;
        vec3 g = mix(mix(cD, cC, smoothstep(0.0, 0.1, h)), mix(cB, cA, smoothstep(0.3, 0.85, h)), smoothstep(0.06, 0.36, h));
        vec3 a = hasA > 0.5 ? samp(tA, d, v) * gainA : g, b = hasB > 0.5 ? samp(tB, d, v) * gainB : g, c = mix(a, b, mixK);
        c = mix(c, cF, smoothstep(0.455, 0.5, v) * 0.6); c = mix(c, cF, smoothstep(0.497, 0.52, v)); gl_FragColor = vec4(c, 1.0); }` });
}
const fogOf = (id, k, out) => out.set(AS.man.sky[id].fog).multiplyScalar(k);
function applyAssets() {
  if (!AS.man) return;
  // driving engine materials
  if (TR.mat && AS.tex.asphalt && !TR.mat.photo) {
    const M = TR.mat, A = AS.tex.asphalt, rp = (t, x, y) => { t.repeat.set(x, y); return t; }; M.photo = true;
    M.road.map = rp(A.d, 3, 4.8); M.road.normalMap = rp(A.n, 3, 4.8); M.road.roughnessMap = rp(A.arm, 3, 4.8); M.road.normalScale.set(1, 1); M.road.roughness = 1; M.road.color.set('#8a8a92');
    M.road.emissiveMap = M.lines; M.road.emissiveIntensity = 0.55; M.road.envMapIntensity = 0.8; M.road.needsUpdate = true;
    if (AS.tex.cont) { M.cont.map = rp(AS.tex.cont.d, 3, 1); M.cont.normalMap = rp(AS.tex.cont.n, 3, 1); M.cont.normalScale.set(1.6, 1.6); M.cont.roughness = 0.62; M.cont.needsUpdate = true; }
    [['pave', 4, '#6a6a72'], ['pave', 4, '#565e66'], ['sand', 44, '#c8b49a'], ['snow', 44, '#b8c4d0'], null].forEach((q, bi) => { if (!q || !M.ground[bi]) return; const g = M.ground[bi], t = AS.tex[q[0]], d = t.d.clone(), n = t.n.clone(); d.repeat.set(1 / q[1], 1 / q[1]); n.repeat.set(1 / q[1], 1 / q[1]); d.needsUpdate = n.needsUpdate = true; g.map = d; g.normalMap = n; g.color.set(q[2]); g.needsUpdate = true; });
  }
  // home / learning street: photo sky, matching fog and lighting map
  const hb = HOME_BIO[cityId] || 'city';
  if (world.sky && AS.sky[hb] && world.skyPhoto !== AS.sky[hb]) {
    world.skyPhoto = AS.sky[hb]; const m = skyMat(); m.uniforms.tA.value = AS.sky[hb]; m.uniforms.hasA.value = 1; m.uniforms.gainA.value = BIOMES.find((b) => b.id === hb).gain; fogOf(hb, BIOMES.find((b) => b.id === hb).fogK, m.uniforms.cF.value);
    world.sky.material.dispose(); world.sky.material = m; world.fogPhoto = m.uniforms.cF.value.clone(); world.stars && (world.stars.visible = false);
    if (!TR.on) { scene.fog.color.copy(world.fogPhoto); scene.background.copy(world.fogPhoto); }
  }
  if (ENV[hb] && world.envPhoto !== ENV[hb]) { world.envPhoto = ENV[hb]; buildEnv(); }
}
function buildEnv(rdr) {
  const pm = new THREE.PMREMGenerator(rdr || renderer), s = new THREE.Scene();
  const photo = !rdr && ENV[HOME_BIO[cityId] || 'city'];
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), photo ? new THREE.MeshBasicMaterial({ map: photo.tex, side: THREE.BackSide }) : new THREE.MeshBasicMaterial({ color: new THREE.Color(city.sky[1]).multiplyScalar(0.7), side: THREE.BackSide })));
  const strip = (col, x, y, z, w, h, d, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k) })); m.position.set(x, y, z); s.add(m); };
  const nk = photo ? 0.8 : 1.6; strip(city.neon[0], -14, 5, 0, 1, 3, 30, nk); strip(city.neon[1], 14, 5, 0, 1, 3, 30, nk);
  strip('#dfe6ff', 0, 18, 0, 14, 0.5, 14, 2.2); strip(city.lamp, 6, 12, 6, 3, 0.5, 3, 5); strip(city.lamp, 0, 14, -16, 3, 0.5, 3, 3); strip(city.lamp, 0, 14, 16, 3, 0.5, 3, 3);
  strip(city.sky[3], 0, 3, -40, 60, 4, 1, 0.9); strip(city.neon[2] || city.neon[0], 0, 6, 30, 10, 2, 1, 1.2);
  if (!photo) strip('#05050a', 0, -3, 0, 100, 1, 100, 1);
  const env = pm.fromScene(s, 0.03).texture; pm.dispose(); s.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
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
  world.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 })); grp.add(world.stars);
  const S = shared();
  if (city.moon) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: S.glow, color: new THREE.Color('#fff6e0').multiplyScalar(2.2), fog: false, toneMapped: false })); m.scale.set(60, 60, 1); m.position.set(90, 120, -330); grp.add(m); }
  if (city.sun) { const t = canvasTex(256, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#fff08a'); g.addColorStop(1, '#ff2e7e'); x.fillStyle = g; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill(); x.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 7; k++) x.fillRect(0, 140 + k * 17, 256, 3 + k * 1.6); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false, toneMapped: false, color: new THREE.Color('#ffffff').multiplyScalar(1.6) })); m.position.set(0, 34, -390); grp.add(m); }
  if (city.aurora) { world.aur = []; for (let k = 0; k < 4; k++) { const t = canvasTex(64, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, k % 2 ? 'rgba(180,107,255,.8)' : 'rgba(61,255,181,.9)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 256); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(420, 110, 24, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); m.position.set(-60 + k * 40, 110 + k * 14, -340 + k * 8); m.rotation.x = 0.25; grp.add(m); world.aur.push(m); } }
  // lights
  grp.add(new THREE.HemisphereLight(city.amb, '#05040a', 0.6));
  const moon = new THREE.DirectionalLight(city.sun ? '#ffb080' : '#9fb0ff', city.sun ? 2.2 : 1.6); moon.position.set(-30, 40, -40); grp.add(moon);
  const key = shadowLight('#ffe8d0', 1.5); key.position.set(26, 34, 30); key.shadow.camera.left = key.shadow.camera.bottom = -24; key.shadow.camera.right = key.shadow.camera.top = 24; key.shadow.camera.far = 120; key.castShadow = qLevel < 1; grp.add(key); grp.add(key.target); world.key = key;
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
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -PERIOD / 2 + 40); road.renderOrder = 1; road.receiveShadow = true; grp.add(road); world.road = road; world.swm = null; world.roadTex = roadTex; world.puddle = puddle;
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
  world.skyPhoto = null; world.envPhoto = world.envPhoto || null; applyAssets();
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

const TRAFFIC_COLORS = ['#e02030', '#f2c40f', '#1f6fe0', '#f4f6fa', '#18a058', '#ff6a1a', '#15161a', '#8e44d8', '#19c0d8', '#c0c6d0', '#e0408a', '#7a1f1f'];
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
  loadAssets();
  const bodies = ['gt', 'classic', 'concept', 'classic', 'gt', 'concept', 'gt'];
  loadModels(() => {
    carKey = '';
    traffic.forEach((c) => { const sh = c.g.children[c.g.children.length - 1]; actors.remove(c.g); actors.remove(c.mir); disposeCar(c.g); const g = buildCar({ car: c.kind, model: bodies[c.i % bodies.length], paint: TRAFFIC_COLORS[c.i % TRAFFIC_COLORS.length], glow: '' }, true), mir = new THREE.Group(); g.add(sh); actors.add(g); actors.add(mir); c.g = g; c.mir = mir; c.L = g.userData.L; });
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
  if (qLevel > 0) car.traverse((o) => { if (o.isMesh) o.castShadow = false; }); // phones: the detailed car keeps its soft contact shadow only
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
  if (world.key) world.key.castShadow = l < 1; if (l > 0 && car) car.traverse((o) => { if (o.isMesh) o.castShadow = false; }); SUN.forEach((x) => { x.castShadow = l < 2; x.shadow.mapSize.set(l === 0 ? 2048 : 1024, l === 0 ? 2048 : 1024); if (x.shadow.map) { x.shadow.map.dispose(); x.shadow.map = null; } });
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
  const nowMs = performance.now(); if (!drive.on && !TR.on && nowMs - lastDraw < 30) return; lastDraw = nowMs;
  const dt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime;
  // adaptive quality for slow phones
  // adaptive quality: step down whenever the average frame is slow (never back up, to avoid flicker)
  frames++; perfT += dt; perfN++;
  if (perfN >= 50) { const avg = perfT / perfN; perfT = perfN = 0; if (frames > 60 && avg > (drive.on || TR.on ? 0.024 : 0.04) && qLevel < 3) setQuality(qLevel + 1); }
  if (TR.on) { trFrame(dt, t); return; }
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
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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

/* ================= Track engine: real steering on a generated road (free drive + race) =================
   The road is generated ahead of the car as straights and arcs. The player steers the car's heading directly;
   walls on both sides stop it. Scenery is built per 80 m chunk and changes biome every few hundred metres. */
const DS = 2, CHN = 40, HALF = 7.5;
const BIOMES = [
  { id: 'city', pal: CITIES.city_downtown, ground: '#0a0a10', dens: 0.011, gain: 0.62, fogK: 0.36, nt: 0.85, envI: 0.5, sun: [-0.45, 1, 0.35, '#c0c4ff', 0.9], hemi: ['#7a7ab0', 0.4] },
  { id: 'harbor', pal: CITIES.city_harbor, ground: '#06141c', dens: 0.010, gain: 0.85, fogK: 0.42, nt: 0.7, sun: [0.5, 1, 0.3, '#a8e0ff', 1.05], hemi: ['#3a7a9a', 0.5] },
  { id: 'desert', pal: CITIES.city_desert, ground: '#6a4032', dens: 0.006, gain: 1.15, fogK: 0.95, nt: 0.12, sun: [-0.75, 0.42, -0.5, '#ffc890', 3.4], hemi: ['#b0a090', 0.9] },
  { id: 'forest', pal: CITIES.city_aurora, ground: '#16282c', dens: 0.010, gain: 1.0, fogK: 0.4, nt: 1, sun: [0.55, 0.9, -0.2, '#c8dcff', 1.2], hemi: ['#5a6a8a', 0.5] },
  { id: 'sky', pal: CITIES.city_sky, ground: null, dens: 0.005, gain: 0.82, fogK: 0.7, nt: 0.3, envI: 0.6, sun: [0.7, 0.5, -0.5, '#ffd8c8', 2.4], hemi: ['#a898c0', 0.6] }
];
const TR = { on: false, race: false, root: null, pts: [], chunks: new Map(), gen: null, lib: null, mat: null, cb: null, rivals: [], picks: [], time: 0, t0: 0, state: 'run', count: 0, lastN: 0, finish: 0, camH: 0, sky: null, saved: null, top: 26, grip: 22, done: 0,
  p: { x: 0, z: 0, h: 0, v: 0, steer: 0, steerS: 0, i: 0, d: 0, f: 0, boost: false, brake: false, nitro: 0, stopped: false, hitT: 0, stuck: 0, dist: 0 } };
const wrapA = (a) => { a = (a + Math.PI) % (Math.PI * 2); return (a < 0 ? a + Math.PI * 2 : a) - Math.PI; };

function trGenInit(seed, twisty) {
  TR.gen = { r: rng(seed), x: 0, z: 0, h: 0, k: 0, left: 70, pend: null, needStraight: false, bio: 0, bioLeft: twisty ? 200 : 260, twisty };
  TR.pts = [{ x: 0, z: 0, h: 0, k: 0, b: 0 }];
}
function trNextSeg(g) {
  const r = g.r;
  if (g.pend) { const s = g.pend; g.pend = null; return s; }
  if (g.needStraight) { g.needStraight = false; return { len: (g.twisty ? 12 : 26) + r() * (g.twisty ? 30 : 70), k: 0 }; }
  g.needStraight = true;
  const t = r(); let ang, R, sb = false;
  if (t < 0.36) { ang = Math.PI / 2; R = 21 + r() * 8; } else if (t < 0.6) { ang = (28 + r() * 40) * Math.PI / 180; R = 45 + r() * 50; } else if (t < 0.8) { ang = Math.PI / 4; R = 30 + r() * 14; sb = true; } else if (t < 0.9) { ang = Math.PI; R = 15 + r() * 5; } else return { len: 70 + r() * 90, k: 0 };
  let dir = r() < 0.5 ? -1 : 1, ok = false;
  for (let q = 0; q < 2 && !ok; q++) { const room = Math.PI / 2 - dir * g.h; if (room >= Math.min(ang, 0.4)) { ang = Math.min(ang, room); ok = true; } else dir = -dir; }
  if (!ok) return { len: 30, k: 0 };
  if (sb && Math.abs(g.h + dir * ang - dir * ang) <= Math.PI / 2) g.pend = { len: ang * R, k: -dir / R };
  return { len: ang * R, k: dir / R };
}
function trGen(upto) {
  const g = TR.gen, P = TR.pts;
  while (P.length <= upto) {
    if (g.left <= 0) { const s = trNextSeg(g); g.left = s.len; g.k = s.k; }
    g.h += g.k * DS; g.h = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, g.h)); g.x += Math.sin(g.h) * DS; g.z -= Math.cos(g.h) * DS; g.left -= DS;
    g.bioLeft -= DS; if (g.bioLeft <= 0) { g.bio = (g.bio + 1 + Math.floor(g.r() * (BIOMES.length - 1))) % BIOMES.length; g.bioLeft = (g.twisty ? 170 : 230) + g.r() * 160; }
    P.push({ x: g.x, z: g.z, h: g.h, k: g.k, b: g.bio });
  }
}

// Procedural asphalt micro-surface: aggregate grain, a few cracks and smoother (wetter) patches.
let ASPH = null;
function asphaltMaps() {
  if (ASPH) return ASPH;
  const N = 512, h = new Float32Array(N * N), q = rng(4242), rough = new Uint8ClampedArray(N * N * 4), nrm = new Uint8ClampedArray(N * N * 4);
  const lat = (n) => { const g = new Float32Array(n * n); for (let i = 0; i < n * n; i++) g[i] = q(); return (x, y) => { const fx = x * n, fy = y * n, x0 = Math.floor(fx) % n, y0 = Math.floor(fy) % n, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n, u = fx - Math.floor(fx), v = fy - Math.floor(fy), su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v); return (g[y0 * n + x0] * (1 - su) + g[y0 * n + x1] * su) * (1 - sv) + (g[y1 * n + x0] * (1 - su) + g[y1 * n + x1] * su) * sv; }; };
  const n1 = lat(6), n2 = lat(20), n3 = lat(96), n4 = lat(256);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, patch = n1(u, v) * 0.6 + n2(u, v) * 0.4; h[y * N + x] = n3(u, v) * 0.35 + n4(u, v) * 0.5 + patch * 0.3; const wet = Math.max(0, Math.min(1, (patch - 0.5) * 3)), r = 178 - wet * 70 + n4(u, v) * 22, i = (y * N + x) * 4; rough[i] = rough[i + 1] = rough[i + 2] = r; rough[i + 3] = 255; }
  for (let c = 0; c < 9; c++) { let x = q() * N, y = q() * N, a = q() * 6.28; for (let k = 0; k < 220; k++) { a += (q() - 0.5) * 0.7; x += Math.cos(a); y += Math.sin(a); const xi = ((x | 0) + N) % N, yi = ((y | 0) + N) % N; h[yi * N + xi] -= 1.6; h[yi * N + (xi + 1) % N] -= 0.8; } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x], l = Math.hypot(dx * 1.6, dy * 1.6, 1), i = (y * N + x) * 4; nrm[i] = (-dx * 1.6 / l * 0.5 + 0.5) * 255; nrm[i + 1] = (-dy * 1.6 / l * 0.5 + 0.5) * 255; nrm[i + 2] = (1 / l * 0.5 + 0.5) * 255; nrm[i + 3] = 255; }
  const mk = (data) => { const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 5); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; };
  return (ASPH = { normal: mk(nrm), rough: mk(rough) });
}
function trLib() {
  if (TR.lib) return;
  const ct = (t) => { const c = t.clone(); c.repeat.set(1, 1); c.offset.set(0, 0); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.needsUpdate = true; return c; };
  const M = TR.mat = {};
  const am = asphaltMaps();
  M.road = new THREE.MeshStandardMaterial({ map: ct(world.roadTex), emissive: '#ffffff', emissiveMap: ct(world.lineTex), emissiveIntensity: 0.45, roughness: 1, roughnessMap: am.rough, normalMap: am.normal, normalScale: new THREE.Vector2(0.45, 0.45), envMapIntensity: 0.55 });
  M.lines = canvasTex(256, 1024, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#e8dca0'; for (let y = 0; y < h; y += 256) { x.fillRect(w * 0.333 - 2, y, 4, 128); x.fillRect(w * 0.667 - 2, y, 4, 128); } x.fillStyle = '#c8c8d4'; x.fillRect(6, 0, 3, h); x.fillRect(w - 9, 0, 3, h); }, { repeat: true });
  M.roof = new THREE.MeshStandardMaterial({ color: '#16161c', roughness: 0.9 });
  M.prop = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, emissive: '#10141a', emissiveIntensity: 0.5 });
  M.wall = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: '#30303a', emissiveIntensity: 0.6, side: THREE.DoubleSide });
  M.ground = BIOMES.map((b) => b.ground ? new THREE.MeshStandardMaterial({ color: b.ground, roughness: 1 }) : null);
  M.chev = new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide, color: new THREE.Color('#ffffff').multiplyScalar(1.4), map: canvasTex(128, 64, (x) => { x.fillStyle = '#0a0808'; x.fillRect(0, 0, 128, 64); x.strokeStyle = '#ffd43d'; x.lineWidth = 12; x.lineCap = 'round'; x.lineJoin = 'round'; [30, 74].forEach((o) => { x.beginPath(); x.moveTo(o, 12); x.lineTo(o + 24, 32); x.lineTo(o, 52); x.stroke(); }); }) });
  M.bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(3), toneMapped: false });
  M.neon = new THREE.MeshBasicMaterial({ color: new THREE.Color('#22e5ff').multiplyScalar(2.4), toneMapped: false });
  M.cont = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.3 });
  M.cloud = new THREE.SpriteMaterial({ map: shared().glow, color: '#ffffff', opacity: 0.1, depthWrite: false });
  M.gem = new THREE.MeshBasicMaterial({ color: new THREE.Color('#40f0ff').multiplyScalar(2.2), toneMapped: false });
  M.nit = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe040').multiplyScalar(2.6), toneMapped: false });
  M.cheq = new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide, map: canvasTex(256, 32, (x) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#f4f4f4' : '#101014'; x.fillRect(i * 16, j * 16, 16, 16); } }) });
  M.post = new THREE.MeshStandardMaterial({ color: '#1a1a22', roughness: 0.5, metalness: 0.6 });
  const mg = (ps) => mergeGeometries(ps), L = TR.lib = {};
  const tree = (seed, leaves) => { const q = rng(seed), h = 2.4 + q() * 1.2, ps = [part(new THREE.CylinderGeometry(0.11, 0.22, h, 8), '#2a2018', 0, h / 2, 0, 0, 0, 0, 0.3)]; for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28 + q(), rad = k === 0 ? 0 : 0.7 + q() * 0.5; ps.push(part(blob(0.6 + q() * 0.5, seed * 31 + k, 0.85), leaves[k % leaves.length], Math.cos(a) * rad, h + 0.7 + (k === 0 ? 0.7 : q() * 0.9), Math.sin(a) * rad, 0, q() * 3, 0, 0.45)); } return mg(ps); };
  L.tree = [tree(11, ['#1f4a26', '#2c6030', '#173a1e']), tree(23, ['#2c6030', '#3a6a2a', '#1f4a26'])];
  L.pine = [0, 1].map((v) => { const ps = [part(new THREE.CylinderGeometry(0.12, 0.2, 1.6, 6), '#2a1c12', 0, 0.8, 0)]; for (let k = 0; k < 4; k++) ps.push(part(new THREE.ConeGeometry(1.7 - k * 0.36, 1.9, 9), k % 2 === v ? '#12382a' : '#184a34', 0, 2 + k * 1.15, 0, 0, k, 0, 0.5)); ps.push(part(new THREE.ConeGeometry(0.5, 0.7, 9), '#dfeff5', 0, 6.3, 0)); return mg(ps); });
  L.palm = (() => { const h = 6, ps = [part(new THREE.CylinderGeometry(0.1, 0.2, h, 8), '#4a3a26', 0, h / 2, 0, 0, 0, 0.05, 0.3)]; for (let k = 0; k < 9; k++) { const a = k * 0.7, g = new THREE.ConeGeometry(0.32, 3, 5); g.translate(0, 1.5, 0); ps.push(part(g, ['#3f5a22', '#55702a', '#2f4a1c'][k % 3], 0, h, 0, Math.cos(a) * 1.25, 0, Math.sin(a) * 1.25, 0.4)); } return mg(ps); })();
  L.cactus = mg([part(new THREE.CylinderGeometry(0.28, 0.32, 3, 9), '#2f5a34', 0, 1.5, 0, 0, 0, 0, 0.4), part(new THREE.SphereGeometry(0.28, 9, 6), '#2f5a34', 0, 3, 0), part(new THREE.CylinderGeometry(0.17, 0.17, 1, 8), '#2f5a34', -0.6, 1.6, 0, 0, 0, Math.PI / 2), part(new THREE.CylinderGeometry(0.17, 0.17, 1.1, 8), '#2f5a34', -1.05, 2.1, 0), part(new THREE.CylinderGeometry(0.15, 0.15, 0.8, 8), '#2f5a34', 0.5, 1.1, 0, 0, 0, Math.PI / 2), part(new THREE.CylinderGeometry(0.15, 0.15, 0.9, 8), '#2f5a34', 0.85, 1.5, 0)]);
  L.rock = mg([part(blob(1.2, 77, 0.6), '#5a5058', 0, 0.4, 0, 0, 0, 0, 0.5), part(blob(0.7, 78, 0.6), '#4a424a', 1, 0.25, 0.5, 0, 0, 0, 0.5)]);
  L.dune = part(blob(6, 91, 0.16), '#8a5a3a', 0, 0, 0, 0, 0, 0, 0.6);
  L.mound = part(blob(3, 95, 0.22), '#c8dde6', 0, 0, 0, 0, 0, 0, 0.5);
  L.lamp = mg([part(new THREE.BoxGeometry(0.16, 7, 0.16), '#1a1a22', 0, 3.5, 0), part(new THREE.BoxGeometry(2.2, 0.12, 0.12), '#1a1a22', -1.1, 6.95, 0)]);
  L.bulb = new THREE.BoxGeometry(1.2, 0.1, 0.36); L.bulb.translate(-1.7, 6.86, 0);
  L.crane = mg([part(new THREE.BoxGeometry(0.6, 22, 0.6), '#c87a1a', 0, 11, 0), part(new THREE.BoxGeometry(14, 0.6, 0.6), '#c87a1a', -5, 21.5, 0), part(new THREE.BoxGeometry(0.2, 9, 0.2), '#30303a', -10, 17, 0), part(new THREE.BoxGeometry(3, 1.2, 1.6), '#a01c1c', 0, 19, 0)]);
  L.pylon = mg([part(new THREE.BoxGeometry(0.7, 30, 0.7), '#3a3a52', 0, 9, 0, 0, 0, 0, 0.4), part(new THREE.BoxGeometry(1.4, 0.5, 1.4), '#2a2a3a', 0, 0.25, 0)]);
  L.strip = new THREE.BoxGeometry(0.12, 30, 0.12); L.strip.translate(0, 9, 0.42);
  L.cont = new THREE.BoxGeometry(6.06, 2.59, 2.44);
  L.gem = new THREE.OctahedronGeometry(0.5); L.nit = new THREE.TorusGeometry(0.6, 0.15, 8, 20);
  applyAssets();
  L.box = new THREE.BoxGeometry(1, 1, 1); L.poolG = new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2);
  M.pool = new THREE.MeshBasicMaterial({ map: shared().glow, color: new THREE.Color('#ffd9a0').multiplyScalar(0.42), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
}

function trClear(x, z, rad, a) { // true when (x,z) with radius rad does not touch any road near chunk a
  const P = TR.pts, need = (HALF + 1.2 + rad) ** 2;
  for (let j = Math.max(0, a - 80), e = Math.min(P.length - 1, a + CHN + 80); j <= e; j += 2) { const dx = P[j].x - x, dz = P[j].z - z; if (dx * dx + dz * dz < need) return false; }
  return true;
}
function trBuildChunk(k) {
  const a = k * CHN, P = TR.pts, L = TR.lib, M = TR.mat, g = new THREE.Group(), own = [], r = rng(1000 + k * 7919), picks = [];
  const mesh = (geo, mat, isOwn) => { const m = new THREE.Mesh(geo, mat); if (isOwn) own.push(geo); if (mat === M.prop || mat === M.post) m.castShadow = true; g.add(m); return m; };
  const lamps = [];
  // road + walls + ground ribbons
  const rp = [], ruv = [], ri = [], wp = [], wc = [], wi = [], gp = [], gi = [], guv = [];
  const red = new THREE.Color('#d02a2a'), wht = new THREE.Color('#e8e8f0'), gry = new THREE.Color('#3a3a46');
  for (let n = 0; n <= CHN; n++) {
    const s = P[a + n], rx = Math.cos(s.h), rz = Math.sin(s.h), v = (a + n) * DS / 24;
    rp.push(s.x - rx * HALF, 0, s.z - rz * HALF, s.x + rx * HALF, 0, s.z + rz * HALF); ruv.push(0, v, 1, v);
    gp.push(s.x - rx * 95, -0.04, s.z - rz * 95, s.x + rx * 95, -0.04, s.z + rz * 95); guv.push(-95, (a + n) * DS, 95, (a + n) * DS);
    const corner = Math.abs(s.k) > 0.012, col = corner ? ((a + n) % 2 ? red : wht) : gry;
    [-1, 1].forEach((sd) => { const wx = s.x + rx * sd * (HALF + 0.35), wz = s.z + rz * sd * (HALF + 0.35); wp.push(wx, 0, wz, wx, 0.85, wz); wc.push(col.r, col.g, col.b, col.r, col.g, col.b); });
    if (n < CHN) { const o = n * 2; ri.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); gi.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); const w = n * 4; wi.push(w, w + 1, w + 4, w + 4, w + 1, w + 5, w + 2, w + 6, w + 3, w + 3, w + 6, w + 7); }
  }
  const bg = (pos, idx, uv, colr) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (colr) b.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); b.setIndex(idx); b.computeVertexNormals(); return b; };
  mesh(bg(rp, ri, ruv), M.road, true).receiveShadow = true; const wl = mesh(bg(wp, wi, null, wc), M.wall, true); wl.castShadow = wl.receiveShadow = true;
  const bio = P[a + (CHN >> 1)].b, B = BIOMES[bio];
  if (M.ground[bio]) mesh(bg(gp, gi, guv), M.ground[bio], true).receiveShadow = true;
  const at = (i, side, dist) => { const s = P[i], rx = Math.cos(s.h), rz = Math.sin(s.h); return [s.x + rx * side * dist, s.z + rz * side * dist, s.h]; };
  const prop = (geo, i, side, dist, rad, sc = 1, mat = M.prop, yaw) => { const [x, z, h] = at(i, side, dist); if (!trClear(x, z, rad, a)) return null; const m = mesh(geo, mat); m.position.set(x, 0, z); m.rotation.y = yaw != null ? yaw : r() * 6.28; m.scale.setScalar(sc); return m; };
  // scanned trees (crossed photo cards), batched per species; falls back to the simple shapes until the photos arrive
  const cards = {}, card = (key, i, side, dist, rad, sc) => { if (!AS.imp[key]) return false; const [x, z] = at(i, side, dist); if (trClear(x, z, rad, a)) (cards[key] || (cards[key] = [])).push([x, z, r() * 6.28, sc]); return true; };
  // chevron boards on the outside of corners
  for (let n = 2; n < CHN; n += 4) { const s = P[a + n]; if (Math.abs(s.k) < 0.02) continue; const sd = -Math.sign(s.k), [x, z] = at(a + n, sd, HALF + 1.1), m = mesh(L.chevG || (L.chevG = new THREE.PlaneGeometry(2.4, 1.2)), M.chev); m.position.set(x, 1.6, z); m.rotation.y = -s.h; m.scale.x = s.k > 0 ? 1 : -1; }
  // word signs over the road (the week's words)
  if (k % 2 === 1 && bio !== 4) { const i = a + 20, s = P[i]; if (Math.abs(s.k) < 0.004) { const w = world.words[k % world.words.length], colr = B.pal.neon[k % B.pal.neon.length], tex = signTex(w, colr), sm = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.5), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, color: new THREE.Color('#ffffff').multiplyScalar(1.25) })); own.push(sm.geometry, tex, sm.material); sm.position.set(s.x, 8, s.z); sm.rotation.y = -s.h; g.add(sm); [-1, 1].forEach((sd) => { const [x, z] = at(i, sd, HALF + 0.6), lg = mesh(L.box, M.post); lg.scale.set(0.25, 9.4, 0.25); lg.position.set(x, 4.7, z); }); } }
  // biome scenery
  if (bio === 0) {
    if (AS.fac.length) {
      // buildings with photographed facades: walls are tiled in real metres so windows keep their true size
      const fb = AS.fac.map(() => ({ p: [], uv: [], i: [] })), rf = { p: [], i: [] };
      for (let n = 0; n < CHN; n += 6) [-1, 1].forEach((sd) => {
        const tall = r() < 0.3, cand = AS.fac.map((f, q) => q).filter((q) => AS.fac[q].def.tall === tall), fi = cand[Math.floor(r() * cand.length)], f = AS.fac[fi].def, cw = f.tile[0] / f.cols, fh = f.tile[1] / f.rows;
        const W = cw * Math.max(3, Math.round((12 + r() * 14) / cw)), D = cw * Math.max(3, Math.round((11 + r() * 8) / cw)), Hh = tall ? fh * Math.round(f.rows * (0.45 + r() * 0.8)) : fh * (3 + Math.floor(r() * 5));
        const [x, z, h] = at(a + n, sd, HALF + 5 + D / 2 + r() * 3); if (!trClear(x, z, Math.hypot(W, D) / 2, a)) return;
        const ax = Math.sin(h), az = -Math.cos(h), bx = Math.cos(h), bz = Math.sin(h), cs = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]].map((q) => [x + ax * q[0] + bx * q[1], z + az * q[0] + bz * q[1]]), B = fb[fi];
        for (let e = 0; e < 4; e++) { const p0 = cs[e], p1 = cs[(e + 1) % 4], len = e % 2 ? D : W, o = B.p.length / 3; B.p.push(p0[0], 0, p0[1], p1[0], 0, p1[1], p1[0], Hh, p1[1], p0[0], Hh, p0[1]); B.uv.push(0, 0, len / f.tile[0], 0, len / f.tile[0], Hh / f.tile[1], 0, Hh / f.tile[1]); B.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
        const o = rf.p.length / 3; cs.forEach((q) => rf.p.push(q[0], Hh, q[1])); rf.i.push(o, o + 2, o + 1, o, o + 3, o + 2);
      });
      fb.forEach((B, fi) => { if (!B.i.length) return; const m = mesh(bg(B.p, B.i, B.uv), AS.fac[fi].mat, true); m.castShadow = m.receiveShadow = true; });
      if (rf.i.length) mesh(bg(rf.p, rf.i), M.roof, true).castShadow = true;
    } else {
      const inst = world.bld.map(() => []);
      for (let n = 0; n < CHN; n += 7) [-1, 1].forEach((sd) => { const ci = r() < 0.5 ? 0 : r() < 0.6 ? 1 : 2, c = world.bld[ci].c, sx = 0.8 + r() * 0.5, sy = 0.7 + r() * 0.8, sz = 0.8 + r() * 0.5, dist = HALF + 4.5 + c.w * sx / 2 + r() * 3, [x, z, h] = at(a + n, sd, dist); if (trClear(x, z, c.w * Math.max(sx, sz) * 0.62, a)) inst[ci].push([x, z, h, sx, sy, sz]); });
      inst.forEach((arr, ci) => { if (!arr.length) return; const b = world.bld[ci], im = new THREE.InstancedMesh(b.mesh.geometry, b.mesh.material, arr.length); im.frustumCulled = false; im.castShadow = true; arr.forEach((q, n) => { tmpM.compose(tmpV.set(q[0], 0, q[1]), tmpQ2.setFromAxisAngle(UP, -q[2]), tmpS.set(q[3], q[4], q[5])); im.setMatrixAt(n, tmpM); im.setColorAt(n, new THREE.Color(B.pal.win[Math.floor(r() * B.pal.win.length)]).multiplyScalar(0.55 + r() * 0.4).lerp(new THREE.Color('#ffffff'), 0.45)); }); g.add(im); });
    }
    for (let n = 3; n < CHN; n += 12) { const sd = (n / 12 | 0) % 2 ? 1 : -1, s = P[a + n], [x, z] = at(a + n, sd, HALF + 1.2); [L.lamp, L.bulb].forEach((geo, q) => { const m = mesh(geo, q ? M.bulb : M.prop); m.position.set(x, 0, z); m.rotation.y = -s.h + (sd > 0 ? 0 : Math.PI); }); const [px, pz] = at(a + n, sd, HALF - 2.2), pool = mesh(L.poolG, M.pool); pool.position.set(px, 0.03, pz); pool.renderOrder = 2; lamps.push([px, pz]); }
    for (let n = 5; n < CHN; n += 9) card('jacaranda', a + n, n % 2 ? 1 : -1, HALF + 2.8, 0.6, 0.42 + r() * 0.12) || prop(L.tree[n % 2], a + n, n % 2 ? 1 : -1, HALF + 2.6, 0.6, 0.9 + r() * 0.3);
  } else if (bio === 1) {
    for (let n = 6; n < CHN; n += 14) card('island', a + n, n % 4 ? 1 : -1, HALF + 3, 0.7, 0.75 + r() * 0.3);
    const arr = [], cols = ['#b03a2e', '#1f618d', '#d68910', '#1e8449', '#7d3c98', '#839192', '#c0392b', '#117a65'];
    for (let n = 0; n < CHN; n += 4) [-1, 1].forEach((sd) => { const dist = HALF + 5 + r() * 16, [x, z, h] = at(a + n, sd, dist), turn = r() < 0.3 ? Math.PI / 2 : 0, lv = 1 + Math.floor(r() * 3); if (trClear(x, z, 3.4, a)) for (let q = 0; q < lv; q++) arr.push([x, 1.3 + q * 2.6, z, -h + turn, cols[Math.floor(r() * cols.length)]]); });
    if (arr.length) { const im = new THREE.InstancedMesh(L.cont, M.cont, arr.length); im.frustumCulled = false; im.castShadow = im.receiveShadow = true; arr.forEach((q, n) => { tmpM.compose(tmpV.set(q[0], q[1], q[2]), tmpQ2.setFromAxisAngle(UP, q[3]), tmpS.set(1, 1, 1)); im.setMatrixAt(n, tmpM); im.setColorAt(n, new THREE.Color(q[4]).multiplyScalar(M.cont.map ? 1.15 : 0.55)); }); g.add(im); }
    for (let n = 8; n < CHN; n += 18) { const sd = r() < 0.5 ? 1 : -1, s = P[a + n]; prop(L.crane, a + n, sd, HALF + 9 + r() * 8, 1.2, 1, M.prop, -s.h + (sd > 0 ? 0 : Math.PI)); }
    for (let n = 3; n < CHN; n += 12) { const sd = (n / 12 | 0) % 2 ? 1 : -1, s = P[a + n], [x, z] = at(a + n, sd, HALF + 1.2); [L.lamp, L.bulb].forEach((geo, q) => { const m = mesh(geo, q ? M.bulb : M.prop); m.position.set(x, 0, z); m.rotation.y = -s.h + (sd > 0 ? 0 : Math.PI); }); const [px, pz] = at(a + n, sd, HALF - 2.2), pool = mesh(L.poolG, M.pool); pool.position.set(px, 0.03, pz); pool.renderOrder = 2; lamps.push([px, pz]); }
  } else if (bio === 2) {
    for (let n = 0; n < CHN; n += 3) [-1, 1].forEach((sd) => { const t = r(), dist = HALF + 3 + r() * 40; if (t < 0.22) prop(L.cactus, a + n, sd, dist, 0.8, 0.7 + r() * 0.8); else if (t < 0.4) card(t < 0.31 ? 'quiver1' : 'quiver2', a + n, sd, dist, 0.8, 0.8 + r() * 0.6) || prop(L.cactus, a + n, sd, dist, 0.8, 0.7 + r() * 0.8); else if (t < 0.62) prop(L.rock, a + n, sd, dist, 1.3, 0.6 + r() * 1.2); else if (t < 0.8) prop(L.dune, a + n, sd, dist + 8, 5, 0.8 + r() * 1.1); else card(r() < 0.5 ? 'quiver2' : 'quiver1', a + n, sd, dist, 0.6, 1 + r() * 0.5) || prop(L.palm, a + n, sd, dist, 0.6, 0.8 + r() * 0.4); });
  } else if (bio === 3) {
    for (let n = 0; n < CHN; n += 2) [-1, 1].forEach((sd) => { const dist = HALF + 2.6 + r() * 38; if (r() < 0.8) card(['fir1', 'pine1', 'fir2', 'pine2'][Math.floor(r() * 4)], a + n, sd, dist, 1, 0.8 + r() * 0.8) || prop(L.pine[n % 4 ? 0 : 1], a + n, sd, dist, 1, 0.7 + r() * 0.9); else prop(L.mound, a + n, sd, dist + 3, 2.6, 0.6 + r()); });
  } else {
    for (let n = 0; n < CHN; n += 10) [-1, 1].forEach((sd) => { const s = P[a + n], [x, z] = at(a + n, sd, HALF + 1.1); [L.pylon, L.strip].forEach((geo, q) => { const m = mesh(geo, q ? M.neon : M.prop); m.position.set(x, -6, z); m.rotation.y = -s.h + (sd > 0 ? Math.PI / 2 : -Math.PI / 2); }); });
    for (let q = 0; q < 7; q++) { const [x, z] = at(a + Math.floor(r() * CHN), r() < 0.5 ? 1 : -1, 14 + r() * 80), sp2 = new THREE.Sprite(M.cloud); sp2.position.set(x, -10 + r() * 16, z); const sc = 40 + r() * 60; sp2.scale.set(sc, sc * 0.45, 1); g.add(sp2); }
  }
  Object.keys(cards).forEach((key) => { const arr = cards[key], T = AS.imp[key], im = new THREE.InstancedMesh(T.geo, T.mat, arr.length); im.frustumCulled = false; im.castShadow = true; arr.forEach((q, n) => { tmpM.compose(tmpV.set(q[0], -0.05, q[1]), tmpQ2.setFromAxisAngle(UP, q[2]), tmpS.set(q[3], q[3], q[3])); im.setMatrixAt(n, tmpM); }); g.add(im); });
  // pickups
  const pick = (type, i, d) => { const s = P[i], [x, z] = at(i, 1, d), m = mesh(type === 'gem' ? L.gem : L.nit, type === 'gem' ? M.gem : M.nit); m.position.set(x, 0.95, z); const pk = { i, d, type, m, got: false }; picks.push(pk); TR.picks.push(pk); };
  if (a > 30) { if (!TR.race) for (let n = 5; n < CHN; n += 9) pick('gem', a + n, [-5, 0, 5][Math.floor(r() * 3)] + (r() - 0.5)); if (k % (TR.race ? 3 : 4) === 2) pick('nit', a + 30, [-5, 0, 5][Math.floor(r() * 3)]); }
  // start / finish banners (race)
  if (TR.race) [10, TR.finish].forEach((fi) => { if (fi < a || fi >= a + CHN) return; const s = P[fi], bn = mesh(L.banG || (L.banG = new THREE.PlaneGeometry(HALF * 2 + 1.2, 1.6)), M.cheq); bn.position.set(s.x, 6.4, s.z); bn.rotation.y = -s.h; [-1, 1].forEach((sd) => { const [x, z] = at(fi, sd, HALF + 0.6), lg = mesh(L.box, M.post); lg.scale.set(0.3, 7.2, 0.3); lg.position.set(x, 3.6, z); }); const ln = mesh(L.lineG || (L.lineG = new THREE.PlaneGeometry(HALF * 2, 1.6).rotateX(-Math.PI / 2)), M.cheq); ln.position.set(s.x, 0.02, s.z); ln.rotation.y = -s.h; });
  TR.root.add(g); TR.chunks.set(k, { g, own, picks, lamps });
}
function trDropChunk(k) { const c = TR.chunks.get(k); if (!c) return; TR.root.remove(c.g); c.own.forEach((o) => o.dispose()); c.picks.forEach((pk) => { pk.got = true; }); TR.picks = TR.picks.filter((pk) => !pk.got); TR.chunks.delete(k); }
const UP = new THREE.Vector3(0, 1, 0), tmpQ2 = new THREE.Quaternion();

function trSample(f, off, out) { const P = TR.pts, i = Math.max(0, Math.min(P.length - 2, Math.floor(f))), u = f - i, A = P[i], B = P[i + 1], h = A.h + (B.h - A.h) * u; out.x = A.x + (B.x - A.x) * u + Math.cos(h) * off; out.z = A.z + (B.z - A.z) * u + Math.sin(h) * off; out.h = h; return out; }

function trStart(o, cb, opt) {
  opt = opt || {}; trLib(); if (TR.on) trStop();
  const P = TR.p; TR.race = !!opt.race; TR.cb = cb; TR.top = o.top; TR.grip = o.grip || 22; TR.time = 0; TR.done = 0; TR.picks = [];
  TR.saved = { fog: scene.fog, bg: scene.background };
  TR.root = new THREE.Group(); scene.add(TR.root); turnRoot.visible = false; uCurve.value = 0;
  TR.hemi = new THREE.HemisphereLight('#6a6ab0', '#08060e', 0.55); TR.root.add(TR.hemi);
  TR.sun = shadowLight('#aebcff', 1.5); TR.sun.castShadow = qLevel < 2; TR.sunDir = new THREE.Vector3(-0.45, 1, 0.35).normalize(); TR.root.add(TR.sun); TR.root.add(TR.sun.target); SUN.length = 0; SUN.push(TR.sun);
  TR.lampL = new THREE.PointLight('#ffd9a0', 0, 26, 1.6); TR.root.add(TR.lampL); TR.lamps = [];
  TR.sky = new THREE.Mesh(new THREE.SphereGeometry(650, 32, 20), skyMat()); TR.skyId = ''; TR.skyNext = ''; TR.skyK = 0;
  TR.sky.renderOrder = -10; TR.root.add(TR.sky);
  const sp2 = [], q = rng(5); for (let i = 0; i < 400; i++) { const a = q() * 6.28, e = 0.15 + q() * 1.3; sp2.push(Math.cos(a) * Math.cos(e) * 600, Math.sin(e) * 600, Math.sin(a) * Math.cos(e) * 600); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp2, 3)); TR.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7 })); TR.root.add(TR.stars);
  scene.fog = new THREE.FogExp2(BIOMES[0].pal.fog, BIOMES[0].dens); scene.background = new THREE.Color(BIOMES[0].pal.fog); TR.bio = -1;
  trGenInit(1 + Math.floor(Math.random() * 1e6), TR.race); TR.finish = TR.race ? Math.round((opt.length || 2000) / DS) : 1e9; trGen(260);
  const s0 = TR.pts[4]; Object.assign(P, { x: s0.x, z: s0.z, h: s0.h, v: 0, steer: 0, steerS: 0, i: 4, d: 0, f: 4, boost: false, brake: false, nitro: 0, stopped: false, hitT: 0, stuck: 0, dist: 0 }); TR.camH = P.h;
  // rivals (race) or slower traffic (free drive): different bodies and colours
  const lv = [0.93, 1, 1.06][opt.level == null ? 1 : opt.level]; // rival strength: normal / hard / champion
  const bodies = ['gt', 'classic', 'concept', 'gt', 'concept', 'classic', 'gt'], n = TR.race ? 5 : 6, cols = TRAFFIC_COLORS.slice().sort(() => Math.random() - 0.5);
  TR.rivals = [];
  for (let k = 0; k < n; k++) {
    const g = buildCar({ car: 'car_scooter', model: bodies[(k + (TR.race ? 0 : 2)) % bodies.length], paint: cols[k % cols.length], glow: '' }, true), under = new THREE.Group();
    const sd = new THREE.Mesh(new THREE.PlaneGeometry(3.2, g.userData.L * 1.25).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shared().glow, color: '#000000', transparent: true, opacity: 0.8, depthWrite: false })); sd.position.y = 0.02; sd.renderOrder = 3; under.add(sd);
    const tg = new THREE.Mesh(new THREE.PlaneGeometry(3, 3.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shared().glow, color: new THREE.Color('#ff1020').multiplyScalar(0.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); tg.position.set(0, 0.035, 3.4); tg.renderOrder = 4; under.add(tg); g.add(under); TR.root.add(g);
    // race rivals are fast and corner near the limit; the last two are quicker than the player's base car
    TR.rivals.push(TR.race ? { g, L: g.userData.L, f: 7.5 + k * 3.2, off: k % 2 ? 3.2 : -3.2, lane: k % 2 ? 3.2 : -3.2, v: 0, top: o.top * (0.98 + k * 0.03) * lv, grip: (o.grip || 22) * (0.9 + k * 0.03) * lv, acc: (9.5 + k * 0.6) * lv, boost: 1.18 + k * 0.04, done: 0, passed: false }
      : { g, L: g.userData.L, f: 45 + k * 34, off: [-5, 0, 5][k % 3], lane: [-5, 0, 5][k % 3], v: 12, top: 11 + Math.random() * 6, grip: 30, acc: 6, boost: 1, done: 0, passed: false });
  }
  TR.state = TR.race ? 'count' : 'run'; TR.count = 3.6; TR.lastN = 0; TR.t0 = 0; TR.on = true; frames = 0; perfT = perfN = 0;
}
function trStop() {
  if (!TR.on) return; TR.on = false; TR.cb = null;
  Array.from(TR.chunks.keys()).forEach(trDropChunk); scene.remove(TR.root); scene.environmentIntensity = 1; if (roadGlow) roadGlow.head.material.opacity = 0.4; TR.sky.geometry.dispose(); TR.sky.material.dispose(); if (world.fogPhoto) { TR.saved.fog.color.copy(world.fogPhoto); TR.saved.bg.copy(world.fogPhoto); } TR.stars.geometry.dispose(); TR.root = null; TR.rivals = []; TR.picks = [];
  scene.fog = TR.saved.fog; scene.background = TR.saved.bg; turnRoot.visible = true; carKey = '';
  [shadowMesh, glowMesh, roadGlow && roadGlow.tail, roadGlow && roadGlow.head].forEach((m) => { if (m) { m.rotation.y = 0; m.position.z = 0; } }); if (glowLight) glowLight.position.z = 0; if (car) car.visible = true;
  camera.rotation.set(0, 0, 0); shake = 0; fovKick = 0;
}

const trTmp = { x: 0, z: 0, h: 0 };
function trFrame(dt, t) {
  const P = TR.p, pts = TR.pts; ensureCar(); TR.time += dt;
  let go = true;
  if (TR.state === 'count') { TR.count -= dt; const n = Math.ceil(TR.count - 0.6); if (n !== TR.lastN) { TR.lastN = n; TR.cb && TR.cb('count', { n }); } if (TR.count <= 0.6) { TR.state = 'run'; TR.t0 = TR.time; } else go = false; }
  // ---- player: the keys steer the heading directly
  P.nitro = Math.max(0, P.nitro - dt); P.hitT = Math.max(0, P.hitT - dt);
  P.steerS += (P.steer - P.steerS) * Math.min(1, dt * 10);
  const fast = (P.boost || P.nitro > 0) && go && !P.stopped;
  const top = !go || P.stopped ? 0 : TR.top * (P.nitro > 0 ? 2.1 : P.boost ? 1.9 : P.brake ? 0.3 : 1);
  if (P.v < top) P.v = Math.min(top, P.v + (fast ? 28 : 10) * dt); else P.v = Math.max(top, P.v - (P.brake || P.stopped || !go ? 32 : 13) * dt);
  P.h += P.steerS * Math.min(2.0, TR.grip / Math.max(P.v, 7)) * Math.min(1, P.v / 3) * dt;
  const sx = Math.sin(P.h), cz = Math.cos(P.h); P.x += sx * P.v * dt; P.z -= cz * P.v * dt; P.dist += P.v * dt;
  trGen(Math.max(P.i, ...TR.rivals.map((r) => Math.ceil(r.f))) + 260);
  const d2 = (i) => (pts[i].x - P.x) ** 2 + (pts[i].z - P.z) ** 2;
  while (P.i + 1 < pts.length && d2(P.i + 1) < d2(P.i)) P.i++; while (P.i > 0 && d2(P.i - 1) < d2(P.i)) P.i--;
  const s = pts[P.i], rx = Math.cos(s.h), rz = Math.sin(s.h); P.d = (P.x - s.x) * rx + (P.z - s.z) * rz; P.f = P.i + ((P.x - s.x) * Math.sin(s.h) - (P.z - s.z) * Math.cos(s.h)) / DS;
  // walls: the car is pushed back in, scrubs speed and is turned along the wall
  const lim = HALF - 0.95, rel = wrapA(P.h - s.h);
  if (Math.abs(P.d) > lim) {
    const sd = Math.sign(P.d), over = Math.abs(P.d) - lim; P.x -= rx * sd * over; P.z -= rz * sd * over; P.d = sd * lim;
    const into = Math.sin(rel) * sd;
    if (into > 0) { const imp = into * P.v; P.v *= 1 - Math.min(0.55, imp * 0.03); P.h = s.h + rel * (1 - Math.min(1, dt * 9)); if (P.hitT <= 0 && imp > 6) { P.hitT = 0.9; shake = 15; TR.cb && TR.cb('crash'); } else if (P.hitT <= 0 && imp > 1.2) { P.hitT = 0.5; shake = 6; TR.cb && TR.cb('scrape'); } }
    P.v = Math.max(0, P.v - (6 + P.v * 0.7) * dt);
  }
  // facing the wrong way or stuck: put the car back on the centre line
  P.stuck = (Math.abs(rel) > 1.9 || (go && !P.stopped && P.v < 1.5 && Math.abs(P.d) >= lim - 0.01)) ? P.stuck + dt : 0;
  if (P.stuck > 1.4) { P.x = s.x; P.z = s.z; P.h = s.h; P.v = 6; P.stuck = 0; TR.camH = P.h; TR.cb && TR.cb('reset'); }
  // ---- chunks
  const k0 = Math.floor(Math.max(0, P.i - 30) / CHN), k1 = Math.floor((P.i + 170) / CHN);
  for (let k = k0; k <= k1; k++) if (!TR.chunks.has(k)) { trBuildChunk(k); break; } // at most one new chunk per frame
  TR.chunks.forEach((c, k) => { if (k < k0 - 1) trDropChunk(k); });
  // ---- rivals / traffic
  let place = 1;
  TR.rivals.forEach((r) => {
    if (go) {
      const i0 = Math.floor(r.f), n = Math.max(5, Math.min(46, Math.round(r.v * 1.25 / DS))); let km = 0, ks = 0;
      for (let j = 0; j <= n; j++) { const q = pts[Math.min(pts.length - 1, i0 + j)]; if (Math.abs(q.k) > km) { km = Math.abs(q.k); ks = Math.sign(q.k); } }
      let vt = km > 1e-4 ? Math.min(r.top, Math.sqrt(r.grip / km)) : r.top * r.boost;
      if (TR.race) { const gap = (r.f - P.f) * DS; if (gap > 90) vt *= 0.93; else if (gap < -110) vt *= 1.06; }
      r.v += Math.max(-26 * dt, Math.min(r.acc * dt, vt - r.v));
      let ot = TR.race && km > 0.004 ? ks * 4.3 : r.lane;
      const ahead = (P.f - r.f) * DS; if (ahead > -3 && ahead < 15 && Math.abs(P.d - r.off) < 2.5) ot = Math.max(-5.6, Math.min(5.6, P.d + (r.off >= P.d ? 2.9 : -2.9)));
      r.off += Math.max(-3.6 * dt, Math.min(3.6 * dt, ot - r.off)); r.f += r.v * dt / DS;
      if (TR.race && !r.done && r.f >= TR.finish) r.done = ++TR.done;
      if (!TR.race) { if (!r.passed && r.f < P.f - 1.5) { r.passed = true; TR.cb && TR.cb('pass'); } if (r.f < P.f - 30) { r.f = P.f + 90 + Math.random() * 110; r.lane = r.off = [-5, 0, 5][Math.floor(Math.random() * 3)]; r.top = 11 + Math.random() * 6; r.passed = false; } }
    }
    trSample(r.f, r.off, trTmp); r.g.position.set(trTmp.x, 0, trTmp.z); r.g.rotation.y = -trTmp.h; const gapM = (r.f - P.f) * DS; r.g.visible = gapM > -40 && gapM < 150;
    if (r.f > P.f) place++;
    // contact with the player: side by side = nudge, nose to tail = bump
    const dD = r.off - P.d;
    if (Math.abs(gapM) < (r.L + car.userData.L) / 2 * 0.9 && Math.abs(dD) < 1.95 && P.hitT <= 0) {
      if (Math.abs(dD) > 1.05) { const sd = dD > 0 ? -1 : 1; P.x += rx * sd * 0.35; P.z += rz * sd * 0.35; r.off -= sd * 0.4; P.v *= 0.95; P.hitT = 0.35; shake = 6; TR.cb && TR.cb('scrape'); }
      else if (gapM > 0) { P.v = Math.min(P.v, Math.max(0, r.v - 1.5)); r.v += 2.5; P.hitT = 0.6; shake = 12; TR.cb && TR.cb('crash'); }
      else r.v = Math.min(r.v, Math.max(0, P.v - 1));
    }
  });
  // ---- pickups
  TR.picks.forEach((pk) => { if (pk.got) return; pk.m.rotation.y = t * 2.6; if (Math.abs(pk.i - P.f) < 1.6 && Math.abs(pk.d - P.d) < 1.7) { pk.got = true; pk.m.visible = false; if (pk.type === 'nit') { P.nitro = 2.6; shake = 6; } TR.cb && TR.cb(pk.type === 'gem' ? 'gem' : 'nitro'); } });
  // ---- finish
  if (TR.race && TR.state === 'run' && P.f >= TR.finish) { TR.state = 'done'; P.stopped = true; TR.cb && TR.cb('finish', { place: TR.done + 1, total: TR.rivals.length + 1, time: TR.time - TR.t0 }); }
  // ---- car, shadow, lights
  const L = car.userData.L, hov = car.userData.hover, bob = hov ? 0.32 + Math.sin(t * 2.6) * 0.06 : 0, lean = Math.min(1, P.v / 22);
  car.visible = true; car.position.set(P.x, bob, P.z); car.rotation.set(0, -P.h - P.steerS * 0.11 * lean, P.steerS * 0.05 * lean);
  const wr = P.dist / 0.34 * (car.userData.model ? -1 : 1); car.userData.wheels.forEach((w) => { w.rotation.x = -wr; });
  car.children.forEach((o) => { if (o.geometry && o.geometry.type === 'ConeGeometry') { o.visible = fast; o.scale.set(1.2, 1.1 + Math.random() * 0.7, 1.2); } });
  [shadowMesh, glowMesh].forEach((m) => { m.position.x = P.x; m.position.z = P.z; m.rotation.y = -P.h; }); shadowMesh.material.opacity = hov ? 0.45 : 0.85; glowLight.position.set(P.x, 0.12, P.z);
  if (glowMesh.userData.c === 'rainbow') { glowMesh.material.color.setHSL((t * 0.25) % 1, 1, 0.55).multiplyScalar(0.8); glowLight.color.setHSL((t * 0.25) % 1, 1, 0.55); }
  roadGlow.tail.position.set(P.x - sx * (L / 2 + 1.2), 0.035, P.z + cz * (L / 2 + 1.2)); roadGlow.tail.rotation.y = -P.h; roadGlow.head.position.set(P.x + sx * (L / 2 + 6), 0.035, P.z - cz * (L / 2 + 6)); roadGlow.head.rotation.y = -P.h;
  headSpot.position.set(P.x + sx * L / 2, 0.75, P.z - cz * L / 2); headSpot.target.position.set(P.x + sx * 18, 0, P.z - cz * 18);
  // ---- chase camera: follows the heading with a little lag, pulls back and widens with speed
  shake *= Math.pow(0.02, dt); TR.camH += wrapA(P.h - TR.camH) * Math.min(1, dt * 4.5);
  fovKick += ((P.v > 28 ? Math.min(30, (P.v - 28) * 1.25) : 0) - fovKick) * Math.min(1, dt * 4);
  const portrait = W / H < 0.9, cd = (portrait ? 11 : 8.4) + fovKick * 0.06, ch = portrait ? 4.0 : 2.7;
  camera.position.set(P.x - Math.sin(TR.camH) * cd + (Math.random() - 0.5) * shake * 0.03, ch + (Math.random() - 0.5) * shake * 0.03, P.z + Math.cos(TR.camH) * cd);
  camera.lookAt(P.x + sx * 7, 1.0, P.z - cz * 7); camera.fov = (portrait ? 58 : 48) + fovKick; camera.clearViewOffset(); camera.updateProjectionMatrix();
  // ---- sky + fog drift towards the biome the car is in
  const B = BIOMES[s.b], U = TR.sky.material.uniforms, kk = TR.bio < 0 ? 1 : Math.min(1, dt * 0.9); TR.bio = s.b;
  ['cA', 'cB', 'cC', 'cD'].forEach((u, i) => U[u].value.lerp(tmpC.set(B.pal.sky[i]), kk));
  const photo = AS.man && AS.sky[B.id];
  if (photo) { // cross-fade the photographed sky when the biome changes
    if (!TR.skyId) { TR.skyId = B.id; U.tA.value = photo; U.hasA.value = 1; U.gainA.value = B.gain; }
    else if (TR.skyId !== B.id && TR.skyNext !== B.id) { TR.skyNext = B.id; U.tB.value = photo; U.hasB.value = 1; U.gainB.value = B.gain; TR.skyK = 0; }
    if (TR.skyNext) { TR.skyK = Math.min(1, TR.skyK + dt * 0.6); U.mixK.value = TR.skyK; if (TR.skyK >= 1) { U.tA.value = U.tB.value; U.gainA.value = U.gainB.value; U.mixK.value = 0; TR.skyId = TR.skyNext; TR.skyNext = ''; } }
    U.cF.value.lerp(fogOf(B.id, B.fogK, tmpC), kk);
  } else U.cF.value.lerp(tmpC.set(B.pal.fog), kk);
  scene.fog.color.copy(U.cF.value); scene.background.copy(U.cF.value); scene.fog.density += (B.dens - scene.fog.density) * kk;
  TR.sky.position.copy(camera.position); TR.stars.position.copy(camera.position); TR.stars.visible = !photo; TR.stars.material.opacity += ((s.b === 2 || s.b === 4 ? 0.15 : 0.7) - TR.stars.material.opacity) * kk;
  const envT = (ENV[B.id] && ENV[B.id].pm) || staticEnv; if (scene.environment !== envT) scene.environment = envT;
  // sun / moon: colour, strength and direction drift with the biome; the shadow box follows the car
  const sd3 = AS.man ? AS.man.sky[B.id].sun : B.sun; TR.sunDir.lerp(tmpV.set(sd3[0], sd3[1], sd3[2]).normalize(), kk).normalize(); TR.sun.color.lerp(tmpC.set(B.sun[3]), kk); TR.sun.intensity += (B.sun[4] - TR.sun.intensity) * kk;
  TR.sun.target.position.set(P.x + sx * 14, 0, P.z - cz * 14); TR.sun.position.copy(TR.sun.target.position).addScaledVector(TR.sunDir, 110);
  TR.hemi.color.lerp(tmpC.set(B.hemi[0]), kk); TR.hemi.intensity += (B.hemi[1] - TR.hemi.intensity) * kk;
  scene.environmentIntensity += ((B.envI || 1) - scene.environmentIntensity) * kk;
  if (roadGlow) roadGlow.head.material.opacity += (0.4 * B.nt - roadGlow.head.material.opacity) * kk; // headlight pool fades in daylight
  // the nearest street lamp really lights the car as it passes under it
  let ln = null, lb = 900; TR.chunks.forEach((c) => c.lamps.forEach((q) => { const dd = (q[0] - P.x) ** 2 + (q[1] - P.z) ** 2; if (dd < lb) { lb = dd; ln = q; } }));
  if (ln) { TR.lampL.position.set(ln[0], 6.4, ln[1]); TR.lampL.intensity += (70 - TR.lampL.intensity) * Math.min(1, dt * 6); } else TR.lampL.intensity *= Math.pow(0.01, dt);
  if (grainPass) grainPass.uniforms.t.value = t;
  if (TR.cb) TR.cb('tick', { dt, speed: P.v, dist: P.dist, nitro: P.nitro > 0, boost: fast, stopped: P.stopped && P.v < 0.5, place, total: TR.rivals.length + 1, left: Math.max(0, (TR.finish - P.f) * DS), counting: !go, racing: TR.race && TR.state === 'run' });
  composer.render();
}
const tmpC = new THREE.Color();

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
  G.sceneCruise = (v) => { if (TR.on) trStop(); if (drive.on) { drive.on = false; drive.cb = null; setDriveProps(false); resetJunction(); } mode = v <= 150 ? 'show' : 'chase'; target = mode === 'show' ? 15 : 24; };
  // free-drive mini game
  // driving game (free drive + race) runs on the track engine
  G.driveStart = (o, cb, opt) => trStart(o, cb, opt);
  G.driveSteer = (v) => { TR.p.steer = Math.max(-1, Math.min(1, v)); };
  G.driveBoost = (on) => { TR.p.boost = !!on; };
  G.driveBrake = (on) => { TR.p.brake = !!on; };
  G.driveEnd = () => { TR.p.stopped = true; };
  G.drawPreview = preview;
};
