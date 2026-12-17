// Prepares photographic assets (all CC0) for the game. Sources are kept out of git in tools/src/:
//   sky/<id>.jpg + <id>.hdr   Poly Haven HDRIs (tonemapped 8k JPG + 1k HDR)
//   tex/<id>_<map>.jpg         Poly Haven PBR textures, 1k
//   fac/<id>/*.jpg             ambientCG facade materials, 1K-JPG
// Output: assets/  (sky-*.jpg, env-*.json, *.jpg textures, manifest.json)
// Usage: node tools/build-assets.mjs
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';

mkdirSync('assets', { recursive: true });
const man = { sky: {}, tex: {}, fac: [] };

/* ---------- HDR helpers ---------- */
function parseHDR(buf) {
  let p = 0; const readLine = () => { let s = ''; while (buf[p] !== 10) s += String.fromCharCode(buf[p++]); p++; return s; };
  let line; do { line = readLine(); } while (line !== '' || p < 12);
  const dim = readLine().match(/-Y (\d+) \+X (\d+)/), h = +dim[1], w = +dim[2], out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    if (buf[p] === 2 && buf[p + 1] === 2 && ((buf[p + 2] << 8) | buf[p + 3]) === w) { p += 4; for (let c = 0; c < 4; c++) { let x = 0; while (x < w) { let n = buf[p++]; if (n > 128) { n -= 128; const v = buf[p++]; while (n--) out[(y * w + x++) * 4 + c] = v; } else while (n--) out[(y * w + x++) * 4 + c] = buf[p++]; } } }
    else for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) out[(y * w + x) * 4 + c] = buf[p++];
  }
  const f = new Float32Array(w * h * 3); for (let i = 0; i < w * h; i++) { const e = out[i * 4 + 3], s = e ? Math.pow(2, e - 136) : 0; f[i * 3] = out[i * 4] * s; f[i * 3 + 1] = out[i * 4 + 1] * s; f[i * 3 + 2] = out[i * 4 + 2] * s; }
  return { w, h, f };
}
function toRGBE(f, n) { const o = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const r = f[i * 3], g = f[i * 3 + 1], b = f[i * 3 + 2], m = Math.max(r, g, b); if (m < 1e-32) continue; const e = Math.ceil(Math.log2(m) + 1e-9), s = Math.pow(2, 8 - e); o[i * 4] = Math.min(255, r * s); o[i * 4 + 1] = Math.min(255, g * s); o[i * 4 + 2] = Math.min(255, b * s); o[i * 4 + 3] = e + 128; } return o; }

/* ---------- skies: rotate so the sun/moon sits ahead-left of the driver, crop to the upper part, measure the horizon colour ---------- */
const SKIES = { city: 'qwantani_dusk_2_puresky', harbor: 'golden_bay', desert: 'goegap_road', forest: 'rogland_clear_night', sky: 'belfast_sunset_puresky' };
const U_TARGET = 0.5 - 0.075, CROP = 0.625, SW = 4096, SH = 2048;
for (const [bio, id] of Object.entries(SKIES)) {
  const { w, h, f } = parseHDR(readFileSync(`tools/src/sky/${id}.hdr`));
  // brightest light above the horizon
  let best = 0, sx = 0, sy = 0, sw = 0; const lum = (i) => 0.2126 * f[i * 3] + 0.7152 * f[i * 3 + 1] + 0.0722 * f[i * 3 + 2];
  for (let y = 0; y < h * 0.46; y++) for (let x = 0; x < w; x++) best = Math.max(best, lum(y * w + x));
  for (let y = 0; y < h * 0.46; y++) for (let x = 0; x < w; x++) { const l = lum(y * w + x); if (l > best * 0.5) { const a = x / w * Math.PI * 2; sx += Math.cos(a) * l; sy += Math.sin(a) * l; sw += l; } }
  let vs = 0; { let wv = 0; for (let y = 0; y < h * 0.46; y++) for (let x = 0; x < w; x++) { const l = lum(y * w + x); if (l > best * 0.5) { vs += y / h * l; wv += l; } } vs /= wv; }
  const us = ((Math.atan2(sy, sx) / (Math.PI * 2)) + 1) % 1, shift = ((U_TARGET - us) % 1 + 1) % 1;
  // lighting map: shift columns, halve the size
  const W2 = w / 2, H2 = h / 2, d = new Float32Array(W2 * H2 * 3), sp = Math.round(shift * w);
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) s += f[((y * 2 + j) * w + ((x * 2 + i - sp) % w + w) % w) * 3 + c]; d[(y * W2 + x) * 3 + c] = s / 4; }
  writeFileSync(`assets/env-${bio}.json`, JSON.stringify({ w: W2, h: H2, data: Buffer.from(toRGBE(d, W2 * H2)).toString('base64') }));
  // visible sky
  const base = await sharp(`tools/src/sky/${id}.jpg`, { limitInputPixels: false }).resize(SW, SH).raw().toBuffer(), px = Math.round(shift * SW), rows = Math.round(SH * CROP), out = Buffer.alloc(SW * rows * 3);
  for (let y = 0; y < rows; y++) for (let x = 0; x < SW; x++) { const sxp = ((x - px) % SW + SW) % SW; out.set(base.subarray((y * SW + sxp) * 3, (y * SW + sxp) * 3 + 3), (y * SW + x) * 3); }
  await sharp(out, { raw: { width: SW, height: rows, channels: 3 } }).jpeg({ quality: 80, mozjpeg: true }).toFile(`assets/sky-${bio}.jpg`);
  // horizon colour (just above the horizon line) -> fog colour
  let r = 0, g = 0, b = 0, n = 0; for (let y = Math.round(SH * 0.36); y < Math.round(SH * 0.43); y++) for (let x = 0; x < SW; x += 4) { const i = (y * SW + x) * 3; r += base[i]; g += base[i + 1]; b += base[i + 2]; n++; }
  const hex = '#' + [r, g, b].map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('');
  const az = (U_TARGET - 0.5) * Math.PI * 2, el = Math.max(0.22, (0.5 - vs) * Math.PI);
  man.sky[bio] = { file: `sky-${bio}.jpg`, env: `env-${bio}.json`, crop: CROP, fog: hex, sun: [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)].map((v) => +v.toFixed(3)), source: id };
  console.log('sky', bio, id, 'sun u', us.toFixed(3), 'elev', (el * 57.3).toFixed(0) + 'deg', 'fog', hex);
}

/* ---------- ground and road textures ---------- */
const jpg = (src, out, size, q) => sharp(src).resize(size, size).jpeg({ quality: q, mozjpeg: true }).toFile('assets/' + out);
for (const [key, id, size] of [['asphalt', 'asphalt_04', 1024], ['sand', 'aerial_sand', 1024], ['snow', 'snow_field_aerial', 1024], ['pave', 'concrete_pavement', 1024]]) {
  await jpg(`tools/src/tex/${id}_Diffuse.jpg`, `${key}_d.jpg`, size, 78); await jpg(`tools/src/tex/${id}_nor_gl.jpg`, `${key}_n.jpg`, key === 'asphalt' ? 1024 : 512, 80);
  if (key === 'asphalt') await jpg(`tools/src/tex/${id}_arm.jpg`, `${key}_arm.jpg`, 512, 80);
  man.tex[key] = { d: `${key}_d.jpg`, n: `${key}_n.jpg`, arm: key === 'asphalt' ? `${key}_arm.jpg` : null, source: id };
}

// shipping containers: neutral grey corrugated steel, tinted per container in the game
await sharp('tools/src/fac/CorrugatedSteel009/CorrugatedSteel009_1K-JPG_Color.jpg').resize(512, 512).greyscale().normalise().linear(0.55, 110).jpeg({ quality: 80, mozjpeg: true }).toFile('assets/cont_d.jpg');
await jpg('tools/src/fac/CorrugatedSteel009/CorrugatedSteel009_1K-JPG_NormalGL.jpg', 'cont_n.jpg', 512, 80);
man.tex.cont = { d: 'cont_d.jpg', n: 'cont_n.jpg', arm: null, source: 'CorrugatedSteel009' };

/* ---------- building facades (colour, lit windows, surface relief). tile = real size of one texture repeat in metres ---------- */
const FAC = [
  ['Facade018C', [19.5, 19.5], 6, 6, 1.0], ['Facade019C', [19.5, 19.5], 6, 6, 1.0], ['Facade020C', [19.5, 19.5], 6, 6, 1.0],
  ['Facade021C', [36, 66], 12, 22, 2.4], ['Facade023C', [30, 46], 10, 14, 1.8], ['Facade024C', [28, 52], 8, 16, 2.6], ['Facade017', [28, 30], 9, 9, 1.6]
];
for (const [id, tile, cols, rows, emi] of FAC) {
  const d = `tools/src/fac/${id}/${id}_1K-JPG_`, k = id.toLowerCase();
  await jpg(d + 'Color.jpg', `${k}_d.jpg`, 1024, 76); await jpg(d + 'Emission.jpg', `${k}_e.jpg`, 1024, 72); await jpg(d + 'NormalGL.jpg', `${k}_n.jpg`, 512, 78);
  man.fac.push({ id: k, d: `${k}_d.jpg`, e: `${k}_e.jpg`, n: `${k}_n.jpg`, tile, cols, rows, emi, tall: tile[1] > 40 });
}
if (existsSync('assets/manifest.json')) { const old = JSON.parse(readFileSync('assets/manifest.json', 'utf8')); if (old.imp) man.imp = old.imp; } // tree cards come from tools/build-impostors.mjs
writeFileSync('assets/manifest.json', JSON.stringify(man, null, 1));
console.log('done');
