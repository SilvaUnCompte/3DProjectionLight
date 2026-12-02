# 3D Projection Light

Cuts holes in a lampshade model so that a bulb placed inside projects a black and white image on a wall.

```bash
npm install
npm run dev   # web app with live shadow preview (drop an image or an STL on the page)
npm test      # geometry test (ray casts through the holed test cube)
```

## How it works

1. The image is traced into polygons (`d3-contour`, marching squares). White = light passes.
2. The polygons are scaled to their real size on the wall, then extruded into a frustum whose apex is the bulb (`manifold-3d`).
3. That frustum is subtracted from the shade. Each hole therefore follows the exact light rays.

## Conventions

- Units are millimeters.
- The wall is perpendicular to the Z axis, at `bulb.z - wallDistance` (behind the shade, on -Z).
- Typical use: the shade is pressed against the wall (open back face on the wall plane) and light leaves
  through slits in its sides, drawing the image around it on the wall. The image is centered on the bulb.
- `solid bottom` keeps the lowest millimeters of the shade uncut (stand / foot). Rays that would leave
  through the bottom face are blocked, so keep the image out of the wedge below the shade.
- The shade must be a closed, watertight STL around the bulb. It is centered on the origin on load (then scale,
  rotation, position); `Bulb position` moves the bulb inside it, so the holes follow the bulb. A solid model works: a bulb cavity, a socket hole and a wire hole are carved in it.
- Socket & wire (`src/core/wiring.js`, light style): the socket hole goes `socket depth` mm from the bulb, toward the
  wall or down. The wire hole leaves its bottom at 90°. `wire angle`: socket down, 0 = back (wall), 90 = right,
  ±180 = front, -90 = left; socket toward the wall, 0 = down, 90 = left, ±180 = up, -90 = right.
  `wire easy placement` cuts the material under the wire into a dovetail cover (`cover clearance`, 0.4 mm by default, all around) that slides out
  along the wire: lay the wire, slide the cover back. The export puts the cover 10 mm beside the lamp.
- `wall on shade back` puts the wall against the back (lowest Z) of the shade.
- Generation runs in a Web Worker (`src/worker.js`, `src/core/lamp.js`), so the page never freezes.
- Dark areas fully enclosed by light (e.g. an eye) become loose parts: the app warns about them. Connect every
  dark detail to the background with a thin dark line (a fold, a vein, a brow...).
- Style `light`: cuts the given shade (STL or test cube, rotatable and scalable) so the subject is drawn with light.
- Style `shadow`: no input model. A ring is generated with its base on the wall and the bulb standing in front of
  its rim. The rim all around is cut so its shadow draws the subject around the lamp; the rest of the wall is lit.
  The rim height is computed so the ring can shade the whole disc inscribed in the image (`public/dragon-shadow.png`).
- `public/dragon.png` is generated from a photo by `scripts/prepare_mask.py` (rotation, crease lines, auto bridges;
  `--shadow` for the shadow style).
- The bulb is treated as a point. A real bulb blurs edges in proportion to its size.
- Preview lighting is physical: `light (lm)` sets an isotropic bulb (candela = lm / 4π) with inverse-square falloff,
  in a 50 lux room. The exposure is fixed (500 lux on the white wall shows light grey), so brightness differences
  on screen follow real illuminance; absolute brightness still depends on the screen.
