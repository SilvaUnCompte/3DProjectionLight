import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initManifold, getManifold } from '../src/core/manifold.js';
import { buildLamp } from '../src/core/lamp.js';
import { wiringFrame } from '../src/core/wiring.js';
import { cross, cylinderAlong, wallCube } from '../src/core/shapes.js';

const SIZE = 10;
const darkImage = { gray: new Float32Array(SIZE * SIZE), width: SIZE, height: SIZE }; // No light cut: wiring only.
const params = {
  mode: 'light', wallOnBack: true, wallDistance: 40, wallWidth: 600, offsetX: 0, offsetY: 0, solidBottom: 0,
  bulbX: 0, bulbY: 0, bulbZ: 0, modelScale: 1, rotX: 0, rotY: 0, rotZ: 0, modelX: 0, modelY: 0, modelZ: 0,
  meshTolerance: 0, threshold: 0.5, invert: false, cavityRadius: 10, socketRadius: 8, socketDirection: 'down',
  socketDepth: 20, wireAngle: 0, wireHole: true, wireDiameter: 6, wireEasyPlacement: true, coverClearance: 0.4,
};
const EPSILON = 1e-3;

const overlap = (a, b, offset) => {
  const moved = b.translate(offset);
  const volume = a.intersect(moved).volume();
  moved.delete();
  return volume;
};
const along = (direction, distance) => direction.map((c) => c * distance);

for (const [socketDirection, wireAngle] of [['down', 0], ['down', 90], ['wall', 0], ['wall', 270]]) {
  test(`wire cover slides out along the wire and cannot drop (socket ${socketDirection}, wire ${wireAngle}°)`, async () => {
    await initManifold();
    const solid = getManifold().Manifold.cube([60, 60, 60], true);
    const p = { ...params, socketDirection, wireAngle };
    const { result, cover } = buildLamp(solid, darkImage, p);
    const { axis, wire } = wiringFrame(p);

    assert.ok(cover.volume() > 0, 'a cover is cut out');
    assert.equal(cover.decompose().length, 1, 'the cover is one piece');
    assert.equal(result.decompose().length, 1, 'the lamp is one piece');
    for (let t = 0; t <= 40; t += 2) assert.ok(overlap(result, cover, along(wire, t)) < EPSILON, `slides at ${t} mm`);
    for (const side of [1, -1]) {
      const shift = along(cross(axis, wire), side * (p.coverClearance - 0.1));
      assert.ok(overlap(result, cover, shift) < EPSILON, 'clearance on the sides');
    }
    assert.ok(overlap(result, cover, along(axis, 1)) > 0, 'the dovetail holds the cover');
    assert.ok(overlap(result, cover, along(wire, -1)) > 0, 'the cover stops at the socket');
  });
}

test('wire hole reaches the outside without easy placement', async () => {
  await initManifold();
  const { Manifold } = getManifold();
  const solid = Manifold.cube([60, 60, 60], true);
  const { result, cover } = buildLamp(solid, darkImage, { ...params, wireEasyPlacement: false });
  assert.equal(cover, null);
  // A thin rod along the wire, from the socket bottom to past the shade, hits nothing.
  const rod = Manifold.cylinder(50, 1, 1).rotate([0, 180, 0]).translate([0, -(params.socketDepth - params.wireDiameter / 2), 0]);
  assert.ok(result.intersect(rod).volume() < EPSILON, 'wire path is open');
  const socket = Manifold.cylinder(19, 1, 1).rotate([90, 0, 0]);
  assert.ok(result.intersect(socket).volume() < EPSILON, 'socket path is open');
  const belowSocket = Manifold.cube([1, 1, 1], true).translate([0, -(params.socketDepth + 1), -12]);
  assert.ok(result.intersect(belowSocket).volume() > 0, 'the wire hole does not go below the socket bottom');
});

test('no cover when the wire leaves the socket outside the shade', async () => {
  await initManifold();
  const solid = getManifold().Manifold.cube([60, 60, 60], true);
  const { result, cover } = buildLamp(solid, darkImage, { ...params, socketDepth: 60 });
  assert.equal(cover, null);
  assert.ok(result.volume() > 0, 'the shade is still there');
});

test('bulb position moves the bulb and its holes inside the shade, not the shade', async () => {
  await initManifold();
  const { Manifold } = getManifold();
  const solid = Manifold.cube([60, 60, 60], true);
  const lamp = (bulbX) => buildLamp(solid, darkImage, { ...params, bulbX, wireEasyPlacement: false }).result;
  const [centered, moved] = [lamp(0), lamp(8)];
  assert.deepEqual(moved.boundingBox(), centered.boundingBox(), 'the shade stays in place');
  const probe = (x) => Manifold.cube([1, 1, 1], true).translate([x, 0, 0]);
  assert.ok(centered.intersect(probe(-9)).volume() < EPSILON, 'cavity around the centered bulb');
  assert.ok(moved.intersect(probe(-9)).volume() > 0, 'cavity moved with the bulb');
  assert.ok(moved.intersect(probe(17)).volume() < EPSILON, 'cavity around the moved bulb');
});

test('socket holder keeps the socket size, stops at the holder stop and is attached to a hollow shade', async () => {
  await initManifold();
  const p = { ...params, cavityRadius: 5, wireEasyPlacement: false, bulbHolder: true, holderThickness: 2, holderStop: 12 };
  const { result } = buildLamp(wallCube(), darkImage, p);
  const { axis } = wiringFrame(p);
  const outer = p.socketRadius + p.holderThickness;
  const volumeIn = (from, length, radius) => {
    const probe = cylinderAlong(along(axis, from), axis, length, radius);
    const volume = result.intersect(probe).volume();
    probe.delete();
    return volume;
  };

  assert.equal(result.decompose().length, 1, 'the holder is attached to the shade');
  assert.ok(volumeIn(0, p.socketDepth, p.socketRadius - 0.1) < EPSILON, 'the socket hole keeps its size');
  assert.ok(volumeIn(0, p.holderStop - 0.1, outer + 1) < EPSILON, 'nothing between the bulb and the holder stop');
  assert.ok(volumeIn(p.holderStop + 0.1, 1, outer - 0.1) > 0, 'the holder starts at the holder stop');
  assert.ok(volumeIn(p.holderStop + 0.1, 1, outer + 0.1) - volumeIn(p.holderStop + 0.1, 1, outer - 0.1) > 0, 'it is thickened outward');
});

test('without the wire hole, no wire is carved and no cover is cut', async () => {
  await initManifold();
  const lamp = (wireHole) => buildLamp(getManifold().Manifold.cube([60, 60, 60], true), darkImage, { ...params, wireHole });
  const [withWire, withoutWire] = [lamp(true), lamp(false)];

  assert.equal(withoutWire.cover, null, 'no cover');
  assert.ok(withoutWire.result.volume() > withWire.result.volume() + withWire.cover.volume(), 'no wire hole');
});
