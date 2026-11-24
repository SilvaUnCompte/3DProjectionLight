import Module from 'manifold-3d/manifold.js';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

let wasm;

/** Loads the manifold WASM module once. `options` is forwarded to the Emscripten loader (e.g. locateFile). */
export async function initManifold(options) {
  if (!wasm) {
    wasm = await Module(options);
    wasm.setup();
  }
  return wasm;
}

export function getManifold() {
  if (!wasm) throw new Error('initManifold() must be awaited first');
  return wasm;
}

/** Converts a (possibly non-indexed, e.g. STL) BufferGeometry into a Manifold solid. */
export function geometryToManifold(geometry) {
  const { Manifold, Mesh } = getManifold();
  const positionOnly = new THREE.BufferGeometry();
  positionOnly.setAttribute('position', geometry.getAttribute('position'));
  const indexed = mergeVertices(positionOnly, 1e-4);

  const mesh = new Mesh({
    numProp: 3,
    vertProperties: Float32Array.from(indexed.getAttribute('position').array),
    triVerts: Uint32Array.from(indexed.getIndex().array),
  });
  mesh.merge();
  return new Manifold(mesh);
}

/** Converts a mesh ({ vertProperties, triVerts, numProp }, e.g. Manifold.getMesh()) into a flat-shaded BufferGeometry. */
export function meshToGeometry({ vertProperties, triVerts, numProp }) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(vertProperties, numProp));
  geometry.setIndex(new THREE.BufferAttribute(triVerts, 1));
  const flat = geometry.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

/**
 * Applies `steps` one after the other, deleting every intermediate WASM object (they are not garbage collected).
 * The first object is deleted too, unless `keepFirst` is set.
 */
export function chain(first, steps, { keepFirst = false } = {}) {
  return steps.reduce((current, step) => {
    const next = step(current);
    if (current !== first || !keepFirst) current.delete();
    return next;
  }, first);
}

/** `manifold - tool`, deleting the tool. */
export function subtractAndDelete(manifold, tool) {
  const result = manifold.subtract(tool);
  tool.delete();
  return result;
}
