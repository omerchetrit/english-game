// Turns scanned trees (Poly Haven, CC0) into light "impostor" cards for the game:
// each tree is photographed from two sides in headless Chromium and saved as a colour JPG + an alpha PNG.
// Sources (git-ignored): tools/src/mdl/<id>/<id>.gltf (+ .bin and textures), 1k glTF from polyhaven.com
// Output: assets/imp-<key>_c.jpg, assets/imp-<key>_a.png and the "imp" section of assets/manifest.json
// Usage: node tools/build-impostors.mjs
import sharp from 'sharp';
import { build } from 'esbuild';
import http from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, existsSync, createReadStream } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
// key, Poly Haven id, height in the game (metres)
const TREES = [['jacaranda', 'jacaranda_tree', 12], ['island', 'island_tree_02', 7.5], ['fir1', 'fir_sapling', 8, 'fir_sapling_a'], ['fir2', 'fir_sapling', 6.5, 'fir_sapling_b'], ['pine1', 'pine_sapling_small', 7.5, 'pine_sapling_small_a'], ['pine2', 'pine_sapling_small', 6, 'pine_sapling_small_c'],
  ['quiver1', 'quiver_tree_01', 4.8], ['quiver2', 'quiver_tree_02', 4]];
const only = process.argv.slice(2), H = 768, ROOT = process.cwd();

await build({ entryPoints: ['tools/impostor-page.js'], bundle: true, format: 'iife', outfile: 'tools/src/_impostor.js', logLevel: 'error' });
const TYPES = { '.js': 'text/javascript', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.html': 'text/html' };
const srv = http.createServer((q, s) => {
  if (q.url === '/') { s.writeHead(200, { 'content-type': 'text/html' }); return s.end('<!doctype html><script src="/tools/src/_impostor.js"></script>'); }
  const f = normalize(join(ROOT, decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(ROOT) || !existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); createReadStream(f).pipe(s);
});
await new Promise((r) => srv.listen(8791, r));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const man = JSON.parse(readFileSync('assets/manifest.json', 'utf8')); man.imp = only.length ? man.imp || {} : {};
for (const [key, id, height, node] of TREES) {
  if (only.length && !only.includes(key)) continue;
  const page = await browser.newPage(); page.on('pageerror', (e) => console.log('  page error', e.message));
  await page.goto('http://localhost:8791/'); await page.waitForFunction('window.__ready');
  const res = await page.evaluate(([u, h, nd]) => window.renderImpostor(u, h, nd), [`/tools/src/mdl/${id}/${id}.gltf`, H, node || null]); await page.close();
  const { W } = res, rgb = Buffer.alloc(W * 2 * H * 3), al = Buffer.alloc(W * 2 * H);
  res.views.forEach((b64, vi) => { const px = Buffer.from(b64, 'base64'); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = (y * W + x) * 4, d = y * W * 2 + vi * W + x; rgb[d * 3] = px[s]; rgb[d * 3 + 1] = px[s + 1]; rgb[d * 3 + 2] = px[s + 2]; al[d] = px[s + 3]; } });
  await sharp(rgb, { raw: { width: W * 2, height: H, channels: 3 } }).jpeg({ quality: 84, mozjpeg: true }).toFile(`assets/imp-${key}_c.jpg`);
  await sharp(al, { raw: { width: W * 2, height: H, channels: 1 } }).toColourspace('b-w').png({ compressionLevel: 9 }).toFile(`assets/imp-${key}_a.png`);
  man.imp[key] = { c: `imp-${key}_c.jpg`, a: `imp-${key}_a.png`, h: height, w: +(height * res.ratio).toFixed(2), source: id };
  console.log('tree', key, id, `${W * 2}x${H}`, 'width', man.imp[key].w + ' m');
}
writeFileSync('assets/manifest.json', JSON.stringify(man, null, 1));
await browser.close(); srv.close(); console.log('done');
