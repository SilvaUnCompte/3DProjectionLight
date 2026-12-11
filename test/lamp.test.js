import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initManifold, getManifold } from '../src/core/manifold.js';
import { buildLamp } from '../src/core/lamp.js';

const SIZE = 10;
const darkImage = { gray: new Float32Array(SIZE * SIZE), width: SIZE, height: SIZE };
const params = {
  mode: 'light', wallOnBack: true, wallDistance: 40, wallWidth: 600, offsetX: 0, offsetY: 0, solidBottom: 0,
  bulbX: 0, bulbY: 0, bulbZ: 0, modelScale: 1, rotX: 0, rotY: 0, rotZ: 0, modelX: 0, modelY: 0, modelZ: 0,
  meshTolerance: 0.5, threshold: 0.5, invert: false, cavityRadius: 10, socketRadius: 8, socketDirection: 'wall',
  socketDepth: 20, wireAngle: 0, wireHole: true, wireDiameter: 6, wireEasyPlacement: false, coverClearance: 0.4,
};

/** Heights (relative to the lowest point) of the vertices of the faces looking straight down. */
function bottomHeights(manifold) {
  const { vertProperties: v, triVerts: t, numProp } = manifold.getMesh();
  const minY = manifold.boundingBox().min[1];
  const heights = [];
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((axis) => v[t[i + k] * numProp + axis]));
    const [e1, e2] = [b, c].map((p) => p.map((x, axis) => x - a[axis]));
    const ny = e1[2] * e2[0] - e1[0] * e2[2];
    const length = Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], ny, e1[0] * e2[1] - e1[1] * e2[0]);
    if (ny / length < -0.999) heights.push(...[a, b, c].map((p) => p[1] - minY));
  }
  return heights;
}

test('mesh simplification keeps a flat base flat', async () => {
  await initManifold();
  const { Manifold } = getManifold();
  // A dome on a base with shallow 0.1 mm grooves, like a scanned or sculpted base: simplification merges them and
  // leaves sloped faces under the model.
  const grooves = Manifold.union(
    [-20, -10, 0, 10, 20].map((x) => Manifold.cube([2, 0.2, 80], true).rotate([0, x * 2, 0]).translate([x, -25, 0])),
  );
  const dome = Manifold.sphere(40, 128).trimByPlane([0, 1, 0], -25).subtract(grooves);
  const { result } = buildLamp(dome, darkImage, params);
  const heights = bottomHeights(result);
  assert.ok(heights.length > 0, 'the base is still there');
  assert.ok(heights.every((h) => h < 1e-3), `every base vertex on the bed (max ${Math.max(...heights)})`);
});
