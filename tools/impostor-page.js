// Runs inside headless Chromium (bundled by tools/build-impostors.mjs).
// Loads a scanned 3D tree and photographs it from two sides, so the game can draw it as two crossed cards.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

window.renderImpostor = async (url, H, only) => {
  const gltf = await new GLTFLoader().loadAsync(url), root = gltf.scene, scene = new THREE.Scene(); scene.add(root);
  if (only) { const drop = []; root.traverse((o) => { if (o.parent && o.parent.type !== 'Mesh' && o.name && o.name !== only && /_[a-c]$/.test(o.name)) drop.push(o); }); drop.forEach((o) => o.removeFromParent()); }
  root.updateMatrixWorld(true);
  root.traverse((m) => { if (!m.isMesh) return; (Array.isArray(m.material) ? m.material : [m.material]).forEach((mt) => { if (mt.transparent || mt.alphaTest > 0) { mt.transparent = false; mt.alphaTest = 0.4; mt.depthWrite = true; } mt.side = THREE.DoubleSide; mt.metalness = 0; }); });
  // bounds, and the trunk position (average of the lowest vertices) so the cards cross on the trunk
  const box = new THREE.Box3().setFromObject(root, true), hgt = box.max.y - box.min.y, v = new THREE.Vector3(); let cx = 0, cz = 0, n = 0;
  root.traverse((m) => { if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (v.y < box.min.y + hgt * 0.04) { cx += v.x; cz += v.z; n++; } } });
  cx /= n; cz /= n;
  const half = Math.max(box.max.x - cx, cx - box.min.x, box.max.z - cz, cz - box.min.z) * 1.02, W = Math.min(H, Math.ceil(H * 2 * half / hgt / 4) * 4);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W * 2, H * 2); renderer.toneMapping = THREE.NoToneMapping;
  scene.add(new THREE.HemisphereLight('#ffffff', '#8a7a66', 2.4)); const sun = new THREE.DirectionalLight('#fff4e0', 1.5); scene.add(sun); scene.add(sun.target);
  const cam = new THREE.OrthographicCamera(-half, half, hgt * 1.01, 0, 0.1, half * 6 + 50), gl = renderer.getContext();
  const shot = (ang, clear) => {
    const dx = Math.sin(ang), dz = Math.cos(ang); cam.position.set(cx + dx * (half * 3 + 10), box.min.y, cz + dz * (half * 3 + 10)); cam.lookAt(cx, box.min.y, cz); cam.updateProjectionMatrix();
    sun.position.set(cx + dx * 8 + dz * 6, box.min.y + hgt + 10, cz + dz * 8 - dx * 6); sun.target.position.set(cx, box.min.y + hgt / 2, cz); sun.target.updateMatrixWorld();
    renderer.setClearColor(clear, 0); renderer.render(scene, cam);
    const w2 = W * 2, h2 = H * 2, px = new Uint8Array(w2 * h2 * 4); gl.readPixels(0, 0, w2, h2, gl.RGBA, gl.UNSIGNED_BYTE, px); return px;
  };
  // mean foliage colour: used under the transparent pixels so card edges never show a dark fringe
  const probe = shot(0, 0x000000); let r = 0, g = 0, b = 0, c = 0; for (let i = 0; i < probe.length; i += 16) if (probe[i + 3] > 200) { r += probe[i]; g += probe[i + 1]; b += probe[i + 2]; c++; }
  const mean = [r / c, g / c, b / c].map(Math.round), clear = (mean[0] << 16) | (mean[1] << 8) | mean[2], views = [];
  for (const ang of [0, Math.PI / 2]) {
    const px = shot(ang, clear), out = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let R = 0, G = 0, B = 0, A = 0; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const q = (((H * 2 - 1) - (y * 2 + j)) * W * 2 + x * 2 + i) * 4, a = px[q + 3]; R += px[q] * a; G += px[q + 1] * a; B += px[q + 2] * a; A += a; }
      const o = (y * W + x) * 4; if (A > 0) { out[o] = R / A; out[o + 1] = G / A; out[o + 2] = B / A; } else { out[o] = mean[0]; out[o + 1] = mean[1]; out[o + 2] = mean[2]; } out[o + 3] = A / 4; }
    let s = ''; for (let i = 0; i < out.length; i += 32768) s += String.fromCharCode.apply(null, out.subarray(i, i + 32768)); views.push(btoa(s));
  }
  renderer.dispose(); renderer.forceContextLoss(); return { W, H, ratio: 2 * half / hgt, views };
};
window.__ready = true;
