import { getManifold, chain, subtractAndDelete } from './manifold.js';

/**
 * Cuts the holes that let a point light project `polygons` onto the wall.
 *
 * Frame: the wall is the plane z = bulb.z - wallDistance, facing +Z.
 * Every light polygon on the wall is extruded into a frustum whose apex is the bulb,
 * so each hole follows the exact light rays (tapered walls, no "tunnel" shadowing).
 *
 * @param {import('manifold-3d').Manifold} shade Closed shade solid (around the bulb).
 * @param {number[][][]} polygons Wall polygons (mm), relative to the bulb's foot on the wall.
 * @param {object} p
 * @param {number[]} p.bulb Bulb position [x, y, z].
 * @param {number} p.wallDistance Distance from the bulb to the wall (mm).
 * @param {number} [p.nearDistance=1] Where the frustum stops before the bulb (mm), must be inside the cavity.
 * @param {number} [p.simplify=0.3] Polygon simplification tolerance on the wall (mm).
 * @param {number} [p.solidBottom=0] Height (mm) above the shade's lowest point where nothing is cut, e.g. for a stand.
 * @returns {{ result: import('manifold-3d').Manifold, looseParts: number }}
 */
export function cutProjection(shade, polygons, { bulb, wallDistance, nearDistance = 1, simplify = 0.3, solidBottom = 0 }) {
  const { CrossSection, Manifold } = getManifold();
  if (!polygons.length) return { result: shade.translate([0, 0, 0]), looseParts: 0 }; // Copy: nothing to cut.
  const steps = [
    (c) => c.simplify(simplify),
    (c) => c.extrude(wallDistance - nearDistance, 0, 0, [nearDistance / wallDistance, nearDistance / wallDistance]),
    (m) => m.translate([bulb[0], bulb[1], bulb[2] - wallDistance]),
  ];
  if (solidBottom > 0) steps.push((m) => subtractAndDelete(m, bottomKeepOut(Manifold, shade, solidBottom)));
  const frustum = chain(new CrossSection(polygons, 'EvenOdd'), steps);

  const result = subtractAndDelete(shade, frustum);
  const looseParts = countParts(result) - countParts(shade);
  return { result, looseParts };
}

/** Box covering the lowest `height` mm of the shade, where nothing must be cut. */
function bottomKeepOut(Manifold, shade, height) {
  const { min, max } = shade.boundingBox();
  return chain(Manifold.cube([max[0] - min[0] + 2, height + 1, max[2] - min[2] + 2]), [
    (m) => m.translate([min[0] - 1, min[1] - 1, min[2] - 1]),
  ]);
}

function countParts(manifold) {
  const parts = manifold.decompose();
  parts.forEach((part) => part.delete());
  return parts.length;
}
