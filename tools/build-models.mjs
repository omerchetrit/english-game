// Builds web-sized car models from the Khronos "Car Concept" sample asset (CC-BY 4.0, Eric Chadwick / Darmstadt Graphics Group).
// Usage: node tools/build-models.mjs   (source: tools/CarConcept.src.glb)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, flatten, join, textureCompress, quantize } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
async function build(out, { drop, ratio, error, tex, joinAll }) {
  const doc = await io.read('tools/CarConcept.src.glb');
  for (const n of doc.getRoot().listNodes()) { const name = n.getName() || ''; if (drop.some((d) => name.startsWith(d))) n.dispose(); }
  // the source poses the wheels (front wheels steered, each wheel spun differently): straighten them so they can roll
  for (const n of doc.getRoot().listNodes()) if (/^Wheel(Front|Rear)[LR]$/.test(n.getName() || '')) n.setRotation([0, 0, 0, 1]);
  // variants are not used at runtime (the game sets paint itself)
  for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === 'KHR_materials_variants') e.dispose();
  await MeshoptSimplifier.ready;
  const steps = [dedup(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error })];
  if (joinAll) steps.push(flatten());
  steps.push(join({ keepNamed: false }), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 82 }), quantize());
  await doc.transform(...steps);
  await io.write(out, doc);
  let tris = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;
  console.log(out, 'meshes', doc.getRoot().listMeshes().length, 'tris', Math.round(tris));
}
const junk = ['License Plate', 'InteriorSteeringEmblem', 'Engine', 'Axles', 'InteriorPedal', 'BodyHoodInterior', 'BodyHoodUnder'];
await build('models/car.glb', { drop: junk, ratio: 0.38, error: 0.0006, tex: 1024, joinAll: false });
await build('models/car-lod.glb', { drop: junk.concat(['Interior', 'BodyWindshieldWipers', 'BodyDoorRHandle', 'BodyDoorLHandle']), ratio: 0.1, error: 0.004, tex: 256, joinAll: true });

// The artifact host does not serve .glb, so ship each model as glTF JSON with its buffer embedded (base64).
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
for (const name of ['car', 'car-lod']) {
  const b = readFileSync(`models/${name}.glb`), jl = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  const bin = b.subarray(20 + jl + 8, 20 + jl + 8 + b.readUInt32LE(20 + jl));
  json.buffers = [{ byteLength: bin.length, uri: 'data:application/octet-stream;base64,' + bin.toString('base64') }];
  json.asset.copyright = 'Car Concept (c) 2024 Darmstadt Graphics Group GmbH, by Eric Chadwick, CC-BY 4.0 - simplified for web';
  writeFileSync(`models/${name}.json`, JSON.stringify(json)); unlinkSync(`models/${name}.glb`);
}
