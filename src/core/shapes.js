import { getManifold, chain, subtractAndDelete } from './manifold.js';

/**
 * Hollow cube centered on the origin, open on its back (-Z) face so it can be pressed against the wall
 * around a wall-mounted bulb socket.
 */
export function wallCube({ size = 80, thickness = 2 } = {}) {
  const { Manifold } = getManifold();
  const inner = size - 2 * thickness;
  const depth = size - thickness + 1; // Goes 1 mm past the back face to open it.
  const hollow = chain(Manifold.cube([inner, inner, depth], true), [(m) => m.translate([0, 0, -(thickness + 1) / 2])]);
  return chain(Manifold.cube([size, size, size], true), [(m) => subtractAndDelete(m, hollow)]);
}

/**
 * Ring for the shadow style: its base lies on the wall (z = 0 plane of the ring, facing -Z) and it opens toward +Z.
 * The bulb stands in front of the rim, so the rim's height all around draws the shadow on the wall.
 * The base has a hole for the socket and wires.
 */
export function wallRing({ radius = 60, height = 50, thickness = 2, baseThickness = 3, socketDiameter = 12 } = {}) {
  const { Manifold } = getManifold();
  const segments = 256;
  const inner = chain(Manifold.cylinder(height, radius - thickness, radius - thickness, segments), [(m) => m.translate([0, 0, baseThickness])]);
  const socket = chain(Manifold.cylinder(height, socketDiameter / 2, socketDiameter / 2, 64), [(m) => m.translate([0, 0, -1])]);
  return chain(Manifold.cylinder(height, radius, radius, segments), [
    (m) => subtractAndDelete(m, inner),
    (m) => subtractAndDelete(m, socket),
  ]);
}

/**
 * Centers a solid on the origin, scales it, rotates it (degrees, XYZ order), then moves it to `position`.
 * The input is kept.
 */
export function placeModel(manifold, { scale = 1, rotation = [0, 0, 0], position = [0, 0, 0] }) {
  const { min, max } = manifold.boundingBox();
  const center = min.map((v, i) => (v + max[i]) / 2);
  return chain(manifold, [
    (m) => m.translate(center.map((v) => -v)),
    (m) => m.scale(scale),
    (m) => m.rotate(rotation),
    (m) => m.translate(position),
  ], { keepFirst: true });
}

// Rotation turning the cylinder axis (+Z) toward each socket direction.
const SOCKET_ROTATIONS = { wall: [180, 0, 0], down: [90, 0, 0] };

/** Room for the bulb: a sphere around it and a socket channel going toward the wall (-Z) or down (-Y). */
export function bulbCavity(bulb, { radius, socketRadius, length, direction = 'wall' }) {
  const { Manifold } = getManifold();
  const sphere = Manifold.sphere(radius, 64);
  const socket = chain(Manifold.cylinder(length, socketRadius, socketRadius, 64), [(m) => m.rotate(SOCKET_ROTATIONS[direction])]);
  const cavity = Manifold.union(sphere, socket);
  sphere.delete();
  socket.delete();
  return chain(cavity, [(m) => m.translate(bulb)]);
}
