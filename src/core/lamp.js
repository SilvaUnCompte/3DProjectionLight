import { maskToPolygons } from './imageMask.js';
import { cutProjection } from './projector.js';
import { wallRing, placeModel, bulbCavity } from './shapes.js';
import { chain, subtractAndDelete } from './manifold.js';

/**
 * Builds the final lamp from the plain app parameters (see `params` in main.js).
 * @param model Manifold to cut in 'light' style (ignored in 'shadow' style).
 * @param image { gray, width, height }
 * @returns {{ result, looseParts: number, wallDistance: number }}
 */
export function buildLamp(model, image, p) {
  const bulb = [p.bulbX, p.bulbY, p.bulbZ];
  const shade = p.mode === 'shadow' ? ringShade(bulb, p) : modelShade(model, bulb, p);
  const wallDistance = p.wallOnBack ? bulb[2] - shade.boundingBox().min[2] : p.wallDistance;
  const polygons = maskToPolygons(image.gray, image.width, image.height, p);
  const { result, looseParts } = cutProjection(shade, polygons, { bulb, wallDistance, solidBottom: p.solidBottom });
  shade.delete();
  return { result, looseParts, wallDistance };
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
    (m) => m.translate([bulb[0], bulb[1], bulb[2] - p.bulbHeight]),
  ]);
}

function modelShade(model, bulb, p) {
  const steps = [];
  // Fewer triangles make the boolean cut much faster; the tolerance is in mm.
  if (p.meshTolerance > 0) steps.push((m) => m.simplify(p.meshTolerance));
  if (p.cavityRadius > 0) {
    steps.push((m) => {
      const axis = p.socketDirection === 'down' ? 1 : 2;
      const length = bulb[axis] - m.boundingBox().min[axis] + 1;
      const cavity = bulbCavity(bulb, { radius: p.cavityRadius, socketRadius: p.socketRadius, length, direction: p.socketDirection });
      return subtractAndDelete(m, cavity);
    });
  }
  const placed = placeModel(model, {
    scale: p.modelScale,
    rotation: [p.rotX, p.rotY, p.rotZ],
    position: [bulb[0] + p.modelX, bulb[1] + p.modelY, bulb[2] + p.modelZ],
  });
  return chain(placed, steps);
}
