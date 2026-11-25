import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initManifold } from '../src/core/manifold.js';
import { maskToPolygons } from '../src/core/imageMask.js';
import { cutProjection } from '../src/core/projector.js';
import { wallCube, wallRing } from '../src/core/shapes.js';

const SIZE = 100;
const WALL_WIDTH = 600; // 6 mm per pixel
const WALL_DISTANCE = 40; // The 80 mm cube is pressed against the wall, bulb in its center.
const bulb = [0, 0, 0];

/** Light ring between 15 and 30 px (90 to 180 mm on the wall) around the shade. */
function ringMask() {
  const gray = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const r = Math.hypot(x + 0.5 - SIZE / 2, y + 0.5 - SIZE / 2);
      gray[y * SIZE + x] = r > 15 && r < 30 ? 1 : 0;
    }
  }
  return gray;
}

const rayToWall = (shade, x, y) => shade.rayCast(bulb, [x, y, -WALL_DISTANCE]).length;

test('light leaves through the sides of a wall-mounted shade along the projected rays', async () => {
  await initManifold();
  const polygons = maskToPolygons(ringMask(), SIZE, SIZE, { wallWidth: WALL_WIDTH });
  const shade = wallCube();
  const { result, looseParts } = cutProjection(shade, polygons, { bulb, wallDistance: WALL_DISTANCE });

  assert.ok(result.volume() < shade.volume());
  assert.equal(rayToWall(result, 120, 0), 0, 'light ring reaches the wall');
  assert.equal(rayToWall(result, -85, 85), 0, 'light ring reaches the wall (diagonal)');
  assert.ok(rayToWall(result, 240, 0) > 0, 'dark area outside the ring stays blocked');
  assert.ok(rayToWall(result, 0, 60) > 0, 'dark area inside the ring stays blocked');
  assert.equal(looseParts, 1, 'a closed ring cuts the shade rim off');
});

test('solidBottom keeps the bottom face uncut (shade on a stand)', async () => {
  await initManifold();
  const polygons = maskToPolygons(ringMask(), SIZE, SIZE, { wallWidth: WALL_WIDTH });
  const { result } = cutProjection(wallCube(), polygons, { bulb, wallDistance: WALL_DISTANCE, solidBottom: 6 });

  assert.ok(rayToWall(result, 0, -120) > 0, 'ray through the bottom face is blocked');
  assert.equal(rayToWall(result, 120, 0), 0, 'side holes are still cut');
});

test('shadow mode keeps the subject as a shadow inside a lit disc', async () => {
  await initManifold();
  const polygons = maskToPolygons(ringMask(), SIZE, SIZE, { wallWidth: WALL_WIDTH, mode: 'shadow' });
  const { result } = cutProjection(wallCube(), polygons, { bulb, wallDistance: WALL_DISTANCE });

  assert.ok(rayToWall(result, 120, 0) > 0, 'the subject (ring) casts a shadow');
  assert.equal(rayToWall(result, 240, 0), 0, 'the disc around it is lit');
  assert.ok(rayToWall(result, 400, 0) > 0, 'outside the disc stays dark');
});

test('shadow style: the rim of a ring lying on the wall draws the silhouette around the lamp', async () => {
  await initManifold();
  // Dark subject around the center: a disc (20 px = 120 mm) with an arm to the right (up to 40 px = 240 mm).
  const gray = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = x + 0.5 - SIZE / 2;
      const dy = y + 0.5 - SIZE / 2;
      gray[y * SIZE + x] = Math.hypot(dx, dy) < 20 || (dx > 0 && dx < 40 && Math.abs(dy) < 5) ? 1 : 0;
    }
  }
  const bulbHeight = 60;
  // Rim height that shades the whole inscribed disc (300 mm): 60 * (1 - 60 / 300).
  const ring = wallRing({ radius: 60, height: 48 }).translate([0, 0, -bulbHeight]);
  const polygons = maskToPolygons(gray, SIZE, SIZE, { wallWidth: WALL_WIDTH, mode: 'shadow' });
  const { result, looseParts } = cutProjection(ring, polygons, { bulb, wallDistance: bulbHeight });
  const ray = (x, y) => result.rayCast(bulb, [x, y, -bulbHeight]).length;

  assert.ok(ray(0, 100) > 0, 'the subject disc is a shadow');
  assert.ok(ray(200, 0) > 0, 'the arm is a shadow');
  assert.equal(ray(0, 200), 0, 'around the subject is lit');
  assert.equal(ray(-200, -100), 0, 'around the subject is lit (other side)');
  assert.equal(looseParts, 0);
});
