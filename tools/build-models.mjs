// Builds web-sized car models. Sources (kept out of git, see README credits):
//   tools/CarConcept.src.glb  Khronos "Car Concept"  CC-BY 4.0  (Eric Chadwick / Darmstadt Graphics Group)
//   tools/src/ferrari.glb     "Ferrari 458 Italia"   CC-BY      (vicent091036, via the three.js examples)
//   tools/src/chassis-draco.glb + wheel-draco.glb    CC0        (pmndrs/racing-game)
// Usage: node tools/build-models.mjs
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, flatten, join, textureCompress, quantize, mergeDocuments } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });
await MeshoptSimplifier.ready;

async function finish(doc, name, { ratio, error, tex = 512, joinAll, credit }) {
  for (const e of doc.getRoot().listExtensionsUsed()) if (['KHR_materials_variants', 'KHR_draco_mesh_compression'].includes(e.extensionName)) e.dispose();
  const steps = [dedup(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error })];
  if (joinAll) steps.push(flatten());
  steps.push(join({ keepNamed: false }), prune());
  if (doc.getRoot().listTextures().length) steps.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 82 }));
  steps.push(quantize());
  await doc.transform(...steps);
  const glb = `models/${name}.glb`; await io.write(glb, doc);
  let tris = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;
  // The artifact host does not serve .glb, so ship glTF JSON with its buffer embedded (base64).
  const b = readFileSync(glb), jl = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
  const bin = b.subarray(20 + jl + 8, 20 + jl + 8 + b.readUInt32LE(20 + jl));
  json.buffers = [{ byteLength: bin.length, uri: 'data:application/octet-stream;base64,' + bin.toString('base64') }];
  json.asset.copyright = credit + ' - simplified for web';
  writeFileSync(`models/${name}.json`, JSON.stringify(json)); unlinkSync(glb);
  console.log(name, 'meshes', doc.getRoot().listMeshes().length, 'tris', Math.round(tris), 'KB', Math.round(JSON.stringify(json).length / 1024));
}

// --- concept car ---
const C = 'Car Concept (c) 2024 Darmstadt Graphics Group GmbH, by Eric Chadwick, CC-BY 4.0';
const junk = ['License Plate', 'InteriorSteeringEmblem', 'Engine', 'Axles', 'InteriorPedal', 'BodyHoodInterior', 'BodyHoodUnder'];
async function concept(name, drop, o) {
  const doc = await io.read('tools/CarConcept.src.glb');
  for (const n of doc.getRoot().listNodes()) { const nm = n.getName() || ''; if (drop.some((d) => nm.startsWith(d))) n.dispose(); }
  // the source poses the wheels (front wheels steered, each wheel spun differently): straighten them so they can roll
  for (const n of doc.getRoot().listNodes()) if (/^Wheel(Front|Rear)[LR]$/.test(n.getName() || '')) n.setRotation([0, 0, 0, 1]);
  await finish(doc, name, { ...o, credit: C });
}
await concept('car', junk, { ratio: 0.38, error: 0.0006, tex: 1024 });
await concept('car-lod', junk.concat(['Interior', 'BodyWindshieldWipers', 'BodyDoorRHandle', 'BodyDoorLHandle']), { ratio: 0.1, error: 0.004, tex: 256, joinAll: true });

// --- GT (Ferrari 458 replica) ---
const F = 'Ferrari 458 Italia model by vicent091036, CC-BY';
async function gt(name, o, drop = []) {
  const doc = await io.read('tools/src/ferrari.glb');
  for (const n of doc.getRoot().listNodes()) { const nm = n.getName() || ''; if (drop.includes(nm)) n.dispose(); }
  // the source stores per-face normals, which keeps the simplifier from merging anything: drop them (the game recomputes smooth normals)
  for (const m of doc.getRoot().listMeshes()) for (const pr of m.listPrimitives()) for (const sem of pr.listSemantics()) if (sem !== 'POSITION') pr.setAttribute(sem, null);
  await finish(doc, name, { ...o, credit: F });
}
await gt('gt', { ratio: 0.2, error: 0.004 }, ['nuts', 'carpet']);
await gt('gt-lod', { ratio: 0.05, error: 0.02, joinAll: true }, ['leather', 'carpet', 'interior_light', 'interior_dark', 'wipers', 'nuts', 'carbon_fibre_trim']);

// --- classic sports coupe: chassis + four wheels (CC0) ---
{
  const doc = await io.read('tools/src/chassis-draco.glb'), wdoc = await io.read('tools/src/wheel-draco.glb');
  for (const n of doc.getRoot().listNodes()) if (['Wheel', 'meter', 'pointer-left', 'pointer-right', 'License'].includes(n.getName())) n.dispose();
  mergeDocuments(doc, wdoc);
  const root = doc.getRoot(), scene = root.listScenes()[0], wheelMesh = root.listMeshes().find((m) => m.listParents().some((p) => p.propertyType === 'Node' && p.getName() === 'wheel'));
  for (const s of root.listScenes().slice(1)) s.dispose();
  for (const n of root.listNodes()) if (n.getName() === 'wheel') n.dispose();
  [['WheelFL', -0.85, 1.35, 0], ['WheelFR', 0.85, 1.35, 1], ['WheelRL', -0.85, -1.3, 0], ['WheelRR', 0.85, -1.3, 1]].forEach(([nm, x, z, flip]) => {
    const pivot = doc.createNode(nm).setTranslation([x, -0.02, z]), w = doc.createNode(nm + 'Mesh').setMesh(wheelMesh);
    if (flip) w.setRotation([0, 1, 0, 0]); pivot.addChild(w); scene.addChild(pivot);
  });
  root.setDefaultScene(scene);
  const buf = root.listBuffers()[0]; root.listAccessors().forEach((x) => x.setBuffer(buf)); root.listBuffers().slice(1).forEach((x) => x.dispose());
  await finish(doc, 'classic', { ratio: 1, error: 0.0001, credit: 'Sports car and wheel from pmndrs/racing-game, CC0' });
}
