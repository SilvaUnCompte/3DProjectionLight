import { maskToPolygons } from './imageMask.js';
import { cutProjection } from './projector.js';
import { wallRing, placeModel } from './shapes.js';
import { wiringHoles, splitWireCover, bulbHolder } from './wiring.js';
import { chain, subtractAndDelete } from './manifold.js';

/**
 * Builds the final lamp from the plain app parameters (see `params` in main.js).
 * @param model Manifold to cut in 'light' style (ignored in 'shadow' style).
 * @param image { gray, width, height }
 * @returns {{ result, cover, looseParts: number, wallDistance: number }} `cover` is the sliding wire cover, or null.
 */
export function buildLamp(model, image, p) {
  const bulb = [p.bulbX, p.bulbY, p.bulbZ];
  const light = p.mode === 'light';
  const shade = light ? modelShade(model, bulb, p) : ringShade(bulb, p);
  const wallDistance = p.wallOnBack ? bulb[2] - shade.boundingBox().min[2] : p.wallDistance;
  const polygons = maskToPolygons(image.gray, image.width, image.height, p);
  const { result: cut, looseParts } = cutProjection(shade, polygons, { bulb, wallDistance, solidBottom: p.solidBottom });
  const reach = boundingDiagonal(shade);
  // Added after the projection cut, so the holder stays solid.
  const holder = light && p.bulbHolder ? bulbHolder(shade, bulb, p, reach) : null;
  shade.delete();
  const result = holder ? chain(cut, [(m) => m.add(holder)]) : cut;
  holder?.delete();
  if (!light || !p.wireHole || !p.wireEasyPlacement) return { result, cover: null, looseParts, wallDistance };
  const { shade: lamp, cover } = splitWireCover(result, bulb, p, reach);
  return { result: lamp, cover, looseParts, wallDistance };
}

function boundingDiagonal(manifold) {
  const { min, max } = manifold.boundingBox();
  return Math.hypot(...max.map((v, i) => v - min[i])) + 1;
}

/**
 * The ring's base is on the wall, `bulbHeight` behind the bulb. A ray reaching the wall at radius r crosses the ring
 * at height bulbHeight * (1 - radius / r), so a rim of height H shades the wall up to radius * bulbHeight / (bulbHeight - H).
 * The rim is made just tall enough to shade the whole disc inscribed in the image; the cut then carves the silhouette.
 */
function ringShade(bulb, p) {
  const discRadius = p.wallWidth / 2;
  const height = Math.max(5, p.bulbHeight * (1 - p.ringRadius / discRadius));
  return chain(wallRing({ radius: p.ringRadius, height, thickness: p.ringThickness }), [
    (m) => m.translate([0, 0, bulb[2] - p.bulbHeight]),
  ]);
}

/**
 * Simplifying moves vertices by up to `tolerance`, which warps a flat base so it no longer sits on the print bed.
 * The base is cut flat again just above the deepest the simplification could have raised it.
 */
function simplifyKeepingBase(manifold, tolerance, bottom) {
  return chain(manifold.simplify(tolerance), [(m) => m.trimByPlane([0, 1, 0], bottom + tolerance)]);
}

function modelShade(model, bulb, p) {
  const placed = placeModel(model, {
    scale: p.modelScale,
    rotation: [p.rotX, p.rotY, p.rotZ],
    position: [p.modelX, p.modelY, p.modelZ],
  });
  const bottom = placed.boundingBox().min[1];
  return chain(placed, [
    // Fewer triangles make the boolean cut much faster; the tolerance is in mm.
    (m) => (p.meshTolerance > 0 ? simplifyKeepingBase(m, p.meshTolerance, bottom) : m.translate([0, 0, 0])),
    (m) => subtractAndDelete(m, wiringHoles(bulb, p, boundingDiagonal(m))),
  ]);
}
