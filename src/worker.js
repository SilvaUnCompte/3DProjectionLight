// Runs the geometry off the main thread, so the page never freezes during a long cut.
import * as THREE from 'three';
import wasmUrl from 'manifold-3d/manifold.wasm?url';
import { initManifold, geometryToManifold } from './core/manifold.js';
import { wallCube } from './core/shapes.js';
import { buildLamp } from './core/lamp.js';

const ready = initManifold({ locateFile: () => wasmUrl });
let model;
let image;

/** `source`: STL vertex positions (non-indexed triangles), or 'testCube'. */
function setModel(source) {
  const geometry = new THREE.BufferGeometry();
  if (source !== 'testCube') geometry.setAttribute('position', new THREE.BufferAttribute(source, 3));
  const manifold = source === 'testCube' ? wallCube() : geometryToManifold(geometry);
  if (manifold.status() !== 'NoError') throw new Error(`Invalid STL (${manifold.status()}): the shade must be a closed, watertight mesh.`);
  model?.delete();
  model = manifold;
}

onmessage = async ({ data }) => {
  await ready;
  try {
    if (data.model) setModel(data.model);
    if (data.image) image = data.image;
    if (!data.params) return;
    if (!image || !model) return postMessage({ skipped: true });

    const start = performance.now();
    const { result, looseParts, wallDistance } = buildLamp(model, image, data.params);
    const { vertProperties, triVerts, numProp } = result.getMesh();
    result.delete();
    postMessage(
      { mesh: { vertProperties, triVerts, numProp }, looseParts, wallDistance, time: performance.now() - start },
      [vertProperties.buffer, triVerts.buffer],
    );
  } catch (error) {
    postMessage({ error: error.message ?? String(error) });
  }
};
