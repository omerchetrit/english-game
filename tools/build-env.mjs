// Converts Poly Haven HDRIs (CC0) into small environment maps the game can load from its own files.
// Sources (kept out of git): tools/src/*.hdr, fetched from the three.js examples (textures/equirectangular).
// Output: models/env-<name>.json = { w, h, data: base64 RGBE }, downsampled to 512x256 (used for lighting/reflections only).
// Usage: node tools/build-env.mjs
import { readFileSync, writeFileSync } from 'node:fs';

function parseHDR(buf) {
  let p = 0, line = '';
  const readLine = () => { let s = ''; while (buf[p] !== 10) s += String.fromCharCode(buf[p++]); p++; return s; };
  do { line = readLine(); } while (line !== '' || p < 12);
  const dim = readLine().match(/-Y (\d+) \+X (\d+)/), h = +dim[1], w = +dim[2], out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    if (buf[p] === 2 && buf[p + 1] === 2 && ((buf[p + 2] << 8) | buf[p + 3]) === w) { // new-style RLE scanline
      p += 4;
      for (let c = 0; c < 4; c++) { let x = 0; while (x < w) { let n = buf[p++]; if (n > 128) { n -= 128; const v = buf[p++]; while (n--) out[(y * w + x++) * 4 + c] = v; } else while (n--) out[(y * w + x++) * 4 + c] = buf[p++]; } }
    } else { for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) out[(y * w + x) * 4 + c] = buf[p++]; }
  }
  return { w, h, rgbe: out };
}
const toFloat = ({ w, h, rgbe }) => { const f = new Float32Array(w * h * 3); for (let i = 0; i < w * h; i++) { const e = rgbe[i * 4 + 3], s = e ? Math.pow(2, e - 136) : 0; f[i * 3] = rgbe[i * 4] * s; f[i * 3 + 1] = rgbe[i * 4 + 1] * s; f[i * 3 + 2] = rgbe[i * 4 + 2] * s; } return f; };
function down(f, w, h, k) { // box filter by k
  const W = w / k, H = h / k, o = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += f[((y * k + j) * w + x * k + i) * 3 + c]; o[(y * W + x) * 3 + c] = s / (k * k); }
  return { f: o, w: W, h: H };
}
function toRGBE(f, n) { const o = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const r = f[i * 3], g = f[i * 3 + 1], b = f[i * 3 + 2], m = Math.max(r, g, b); if (m < 1e-32) continue; const e = Math.ceil(Math.log2(m) + 1e-9), s = Math.pow(2, 8 - e); o[i * 4] = Math.min(255, r * s); o[i * 4 + 1] = Math.min(255, g * s); o[i * 4 + 2] = Math.min(255, b * s); o[i * 4 + 3] = e + 128; } return o; }

for (const [name, file] of [['night', 'moonless_golf_1k'], ['sunset', 'venice_sunset_1k'], ['dawn', 'spruit_sunrise_1k']]) {
  const src = parseHDR(readFileSync(`tools/src/${file}.hdr`)), d = down(toFloat(src), src.w, src.h, 2);
  const json = { w: d.w, h: d.h, source: `${file}.hdr from Poly Haven (CC0)`, data: Buffer.from(toRGBE(d.f, d.w * d.h)).toString('base64') };
  writeFileSync(`models/env-${name}.json`, JSON.stringify(json));
  console.log(name, d.w + 'x' + d.h, Math.round(JSON.stringify(json).length / 1024) + ' KB');
}
