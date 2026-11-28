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
- The shade must be a closed, watertight STL around the bulb. It is centered on the bulb on load (then scale,
  rotation, offset). A solid model works: a bulb cavity and a socket channel toward the wall are carved in it.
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
