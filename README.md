# 3D Projection Light

Give it a black and white picture, and it gives you back a lamp to 3D print. Put a bulb inside, hang it on the wall,
and the picture shows up all around it: drawn with light escaping through holes cut in a shade you choose, or
drawn by the shadow of a ring's rim.

<p>
  <a href="docs/images/light-style.jpg"><img src="docs/images/light-style.jpg" width="200" alt="Light style: a dragon head shade projects a dragon in light"></a>
  <a href="docs/images/socket-and-wire.jpg"><img src="docs/images/socket-and-wire.jpg" width="200" alt="Bulb cavity, socket hole and wire slot inside the shade"></a>
  <a href="docs/images/shadow-style.jpg"><img src="docs/images/shadow-style.jpg" width="200" alt="Shadow style: a ring on the wall casts a dragon shadow"></a>
</p>

## Getting started

```bash
npm install
npm run dev   # then open http://localhost:5173
npm test      # geometry tests
```

There is no "generate" button: change anything and the lamp is rebuilt in the background, usually in a few seconds.
Not sure what a setting does? Hover it, every option has a short explanation with its unit. Your settings are still
there after a reload, **Ctrl+Z** / **Ctrl+Y** undo and redo your changes, and **Reset settings** brings everything
back to the defaults.

## How to use it

### Choose a style

**Light** cuts holes in a shade you bring (or the test cube), so your subject appears in light on the wall.
**Shadow** builds a ring that sits flat against the wall with the bulb in front of it; the rim is shaped so its
shadow draws your subject, while the rest of the wall stays lit.

### Load your picture

Hit **Load image…** or just drop the file on the page. Color pictures are turned grey for you. **Threshold** decides
where light ends and dark begins, and **Invert** swaps the two (it's set automatically from the picture's background).
**Width on wall** and **Offset X/Y on wall** set how big the drawing is and where it lands (the grid squares are 50 mm).

<p>
  <img src="public/dragon.png" width="200" alt="Light style mask: white is light">
  <img src="public/dragon-shadow.png" width="200" alt="Shadow style mask: white is the subject">
</p>

In light style, white is what lights up the wall. In shadow style, white is the subject's shadow.

A few things make a big difference:

- Any dark patch completely surrounded by light (an eye, the gap between two wings) would simply fall out of the
  print. The status bar tells you when that happens. Connect each one to the rest with a thin dark line, like a fold
  or a brow.
- If the lamp stands on something, its bottom can't have holes, so keep the picture away from the area just below it.
- `scripts/prepare_mask.py` does most of this for you from a photo on a white background: it cuts out the
  silhouette, turns creases into dark lines and bridges the loose islands.

  ```bash
  pip install opencv-python-headless scikit-image
  python scripts/prepare_mask.py photo.jpg public/dragon.png
  python scripts/prepare_mask.py photo.jpg public/dragon-shadow.png --shadow
  ```

### Place the shade (light style)

Load your model with **Load shade (STL)…** or drop it on the page. It has to be a closed, watertight mesh, Z up,
in millimeters. No model yet? **Use test cube** gives you an 80 mm hollow cube to play with.

Then size and turn it with **Scale**, **Rotation** and **Position** until it sits nicely around the bulb (the yellow
dot). The orange box and the numbers under **Export STL** show the real size of what you'll print. If a big model
feels slow, raise **Mesh simplify** a little (the base is cut flat again afterwards, so it loses that much height). **Solid bottom** leaves the base untouched so it can rest on a stand.

### Make room for the bulb and its wire (light style)

A solid model needs space inside, so the app carves a **bulb cavity**, a **socket** hole going toward the wall or
down (as deep as **Socket depth**, measured from the bulb), and a **wire** hole branching off at its bottom. The
cavity size is in **Bulb**, the socket and wire ones in **Socket & wire**.

In a hollow shade the socket has nothing to rest in: tick **Socket holder** to add a tube around it. It rises from the
shade's outside, so it is always attached, and stops **Holder stop from bulb** short of the bulb. **Holder thickness**
thickens it outward, the socket hole keeps its size, and the image cut leaves it whole.

Untick **Wire hole** if the wire leaves another way (no wire hole, no cover). **Wire angle** picks where the cable
comes out. With the socket going down: 0 is the back, 90 the right, 180 the front, -90 the left. With the socket going
toward the wall: 0 is down, 90 left, 180 up, -90 right.

Threading a cable through a closed hole is no fun, which is what **Wire easy placement** is for. The part under the
wire becomes a separate dovetail piece (orange in the preview): pull it out, lay the cable in its groove, slide the
piece back in. If it's too tight once printed, give it a bit more **Cover clearance**.

### Shape the ring (shadow style)

Set its **Radius**, **Thickness** and how far the bulb sits in front of the wall. The rim height is worked out for
you so its shadow covers the whole picture.

### Wall and bulb

Most of the time the lamp is pressed against the wall, which is what **Wall on shade back** does. Untick it if you
want to set the **Bulb → wall distance** yourself.

**Light (lm)** only affects the preview, but it behaves like a real bulb: light fades with distance and the exposure
never adjusts itself, so what looks brighter on screen really is brighter. For reference, 800 lm is roughly an old
60 W bulb. The bulb **Position** lets you move it inside the shade, and all the cuts follow.

### Print it

**Export STL** downloads `lampshade.stl`, Z up and in millimeters, ready for your slicer. If you use wire easy
placement, the little cover piece is laid 10 mm next to the lamp so they print side by side without touching.

## Under the hood

The picture is traced into outlines (`d3-contour`), scaled to its real size on the wall, then stretched into a cone
whose tip is the bulb. Subtracting that cone from the shade (`manifold-3d`) means every hole follows the light rays
exactly.

A few notes if you want to dig into the code:

- Everything is in millimeters. The app works Y up and converts STL files from and to Z up. The wall faces +Z, at
  `bulb.z - wallDistance`.
- The heavy lifting runs in a Web Worker (`src/worker.js` → `src/core/lamp.js`), so the page never freezes.
  `src/core/wiring.js` handles the socket, the wire and the cover; `src/ui/` holds the panel's arrows, tooltips and
  styling.
- The bulb is treated as a single point. A real one softens the edges a little, more so the bigger it is.
