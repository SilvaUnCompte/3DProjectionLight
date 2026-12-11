import { getManifold, chain, subtractAndDelete } from './manifold.js';
import { cylinderAlong, frameMatrix, cross, normalize } from './shapes.js';

// Socket axis (from the bulb, away from it) and the wire direction at angle 0 (perpendicular to the axis).
const AXES = {
  down: { axis: [0, -1, 0], zero: [0, 0, -1] }, // Angle 0: toward the wall (back), 90: right, 180: front.
  wall: { axis: [0, 0, -1], zero: [0, -1, 0] }, // Angle 0: down, 90: left, 180: up.
};
const DOVETAIL = 2; // Extra half width (mm) at the top of the slot, which keeps the cover from falling out.
const DOVETAIL_HEIGHT = 4; // Height (mm) of the slot's tapered top: steep enough to hold, gentle enough to print.
const wireRadius = (p) => p.wireDiameter / 2;

/** Unit vectors of the socket axis and of the wire, from the plain parameters. */
export function wiringFrame(p) {
  const { axis, zero } = AXES[p.socketDirection];
  const side = cross(axis, zero);
  const angle = (p.wireAngle * Math.PI) / 180;
  const wire = normalize(zero.map((c, i) => c * Math.cos(angle) + side[i] * Math.sin(angle)));
  return { axis, wire };
}

/** Center of the wire hole: its side is flush with the socket hole bottom, so the whole wire hole faces the socket. */
function wireCenter(bulb, axis, p) {
  const distance = Math.max(0, p.socketDepth - wireRadius(p));
  return bulb.map((c, i) => c + axis[i] * distance);
}

/**
 * Holes for the wiring: the bulb cavity, the socket hole going `socketDepth` mm from the bulb along the socket axis,
 * and (with `wireHole`) the wire hole leaving the socket hole bottom sideways, out of the shade.
 */
export function wiringHoles(bulb, p, reach) {
  const { Manifold } = getManifold();
  const { axis, wire } = wiringFrame(p);
  const parts = [chain(Manifold.sphere(p.cavityRadius, 64), [(m) => m.translate(bulb)])];
  if (p.wireHole) parts.push(cylinderAlong(wireCenter(bulb, axis, p), wire, reach, wireRadius(p)));
  if (p.socketDepth > 0) parts.push(cylinderAlong(bulb, axis, p.socketDepth, p.socketRadius));
  const holes = Manifold.union(parts);
  parts.forEach((m) => m.delete());
  return holes;
}

/**
 * Tube the bulb socket rests in: same inside as the socket hole, `holderThickness` thick outward. It starts
 * `holderStop` mm from the bulb and goes on along the socket axis to the shade's outside, so it is always attached
 * (solid past the socket bottom). Returns null when there is no socket or no room.
 */
export function bulbHolder(shade, bulb, p, reach) {
  const { axis } = wiringFrame(p);
  const start = p.holderStop;
  const end = extentAlong(shade, bulb, axis);
  if (p.socketDepth <= 0 || end <= start) return null;
  const origin = bulb.map((c, i) => c + axis[i] * start);
  const tube = cylinderAlong(origin, axis, end - start, p.socketRadius + p.holderThickness);
  return subtractAndDelete(tube, wiringHoles(bulb, p, reach));
}

/**
 * Splits the part of the shade under the wire hole into a cover that slides along the wire, so the wire can be laid
 * in from below. The slot is a dovetail (wider at the wire) so the cover cannot drop out.
 * @returns {{ shade, cover }} The input shade is deleted, unless there is no material under the wire (cover is null).
 */
export function splitWireCover(shade, bulb, p, reach) {
  const { axis, wire } = wiringFrame(p);
  const bottom = wireCenter(bulb, axis, p);
  const depth = extentAlong(shade, bottom, axis) + 1;
  if (depth <= wireRadius(p) + 1) return { shade, cover: null };
  const slot = dovetail(axis, wire, bottom, wireRadius(p), depth, reach, 0);
  const coverTool = dovetail(axis, wire, bottom, wireRadius(p), depth, reach, p.coverClearance);
  const cover = shade.intersect(coverTool);
  coverTool.delete();
  return { shade: subtractAndDelete(shade, slot), cover };
}

// Local frame: X across the wire, Y along the socket axis (away from the bulb), Z along the wire.
// The slot is wider at the wire (Y = 0), narrows over DOVETAIL_HEIGHT, then goes straight to the shade's outside (Y = depth).
// The cover is the slot shrunk by `clearance` all around (sloped sides included), and starts `clearance` along the wire.
function dovetail(axis, wire, origin, radius, depth, length, clearance) {
  const { CrossSection } = getManifold();
  const [top, base] = [radius + DOVETAIL, radius];
  const neck = Math.min(DOVETAIL_HEIGHT, depth / 2);
  const profile = [[-top, 0], [top, 0], [base, neck], [base, depth], [-base, depth], [-base, neck]];
  return chain(new CrossSection([profile]), [
    (c) => (clearance > 0 ? c.offset(-clearance, 'Miter') : c.translate([0, 0])),
    (c) => c.extrude(length),
    (m) => m.translate([0, 0, clearance]),
    (m) => m.transform(frameMatrix([cross(axis, wire), axis, wire], origin)),
  ]);
}

/** How far the manifold's bounding box goes from `origin` along the unit vector `direction`. */
function extentAlong(manifold, origin, direction) {
  const { min, max } = manifold.boundingBox();
  // The farthest corner picks, on each axis, the bound on the side the direction points to.
  return direction.reduce((sum, d, i) => sum + d * ((d > 0 ? max[i] : min[i]) - origin[i]), 0);
}
