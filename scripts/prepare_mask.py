"""Turns a photo of a subject on a white background into a lampshade projection mask.

White = light (or, with --shadow, the subject that casts the shadow). The mask is rotated so nothing falls below the shade (stand), its fine creases become
printable dark lines, and every dark island is bridged to the background so the shade has no loose parts.
Requires: pip install opencv-python-headless scikit-image
Usage: python scripts/prepare_mask.py photo.jpg public/dragon.png
       python scripts/prepare_mask.py photo.jpg public/dragon-shadow.png --shadow
"""
import argparse
import cv2
import numpy as np
from skimage.morphology import skeletonize, remove_small_objects, disk

SIZE, CENTER, SHADE = 1000, 500, 57  # output px, shade half-size in px (40 mm at 0.7 mm/px)
LINE_RADIUS, MIN_LIGHT_RADIUS, BRIDGE_WIDTH = 2, 2, 5
# Shadow style (ring lying on the wall, see MODES.shadow in src/main.js): the shadow is held by the ring's base,
# which hides a disc of RING_RADIUS px around the center. The ring shrinks the image, so parts and bridges are wider.
SHADOW_MIN_DARK_RADIUS, SHADOW_BRIDGE_WIDTH, RING_RADIUS = 3, 8, 86
EDGE_MARGIN = 14  # source px (3x upscaled photo)


def extract(path):
    img = cv2.imread(path)
    img = cv2.resize(img, None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC)
    sil = (255 - img.min(axis=2).astype(np.int16) > 40).astype(np.uint8)
    sil = cv2.morphologyEx(sil, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(sil)
    sil = (lab == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])).astype(np.uint8)
    sil = cv2.morphologyEx(sil, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    gray = cv2.GaussianBlur(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 1.5)
    local = cv2.GaussianBlur(gray, (0, 0), 10)
    # Only keep creases in broad areas (wings, chest): in thin parts they would shred the outline.
    inner = cv2.distanceTransform(sil, cv2.DIST_L2, 5) > EDGE_MARGIN
    detail = ((gray < local - 14) & inner).astype(np.uint8)
    return sil, remove_small_objects(detail.astype(bool), max_size=250).astype(np.uint8)


def place(img, angle, ax, ay, scale):
    t = np.radians(angle)
    r = np.array([[np.cos(t), np.sin(t)], [-np.sin(t), np.cos(t)]]) * scale
    m = np.hstack([r, (np.array([CENTER, CENTER]) - r @ [ax, ay])[:, None]])
    return cv2.warpAffine(img.astype(np.float32), m, (SIZE, SIZE), flags=cv2.INTER_LINEAR) > 0.5


def image_border():
    border = np.zeros((SIZE, SIZE), bool)
    border[[0, -1], :] = border[:, [0, -1]] = True
    return border


def background(dark, anchor):
    """Dark pixels connected to the `anchor` pixels (where the material is held)."""
    n, lab = cv2.connectedComponents(dark.astype(np.uint8))
    held = np.unique(lab[anchor & dark])
    return np.isin(lab, held[held > 0]) & dark, lab


def bridge_islands(light, width, anchor):
    while True:
        dark = ~light
        bg, lab = background(dark, anchor)
        islands = [l for l in np.unique(lab[dark & ~bg]) if l > 0]
        if not islands:
            return light
        # Distance to the background and, for every pixel, its nearest background pixel.
        dist, nearest = cv2.distanceTransformWithLabels((~bg).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        bg_coords = np.zeros((nearest.max() + 1, 2), int)
        ys, xs = np.nonzero(bg)
        bg_coords[nearest[ys, xs]] = np.stack([xs, ys], 1)
        canvas = light.astype(np.uint8)
        for l in islands:
            ys, xs = np.nonzero(lab == l)
            i = np.argmin(dist[ys, xs])
            cv2.line(canvas, (xs[i], ys[i]), tuple(int(v) for v in bg_coords[nearest[ys[i], xs[i]]]), 0, width)
        light = canvas.astype(bool)


def fit_around_center(sil):
    """Placement (angle, anchor x, anchor y, scale): subject centroid on the lamp, as big as the inscribed disc allows."""
    ys, xs = np.nonzero(sil)
    ax, ay = xs.mean(), ys.mean()
    reach = np.hypot(xs - ax, ys - ay).max()
    return 0, ax, ay, (SIZE / 2 - 15) / reach


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('photo')
    parser.add_argument('out')
    parser.add_argument('--shadow', action='store_true', help="mask for the app's 'shadow' style (open ring)")
    parser.add_argument('--place', nargs=4, type=float, metavar=('ANGLE', 'ANCHOR_X', 'ANCHOR_Y', 'SCALE'),
                        help='photo point put on the bulb (default: automatic)')
    args = parser.parse_args()

    sil, detail = extract(args.photo)
    y, x = np.mgrid[0:SIZE, 0:SIZE]

    if args.shadow:
        subject = place(sil, *(args.place or fit_around_center(sil)))
        subject = cv2.morphologyEx(subject.astype(np.uint8), cv2.MORPH_OPEN, disk(SHADOW_MIN_DARK_RADIUS)) > 0
        base = np.hypot(x + 0.5 - CENTER, y + 0.5 - CENTER) < RING_RADIUS
        light = remove_small_objects(~(subject | base), max_size=40)
        light = bridge_islands(light, SHADOW_BRIDGE_WIDTH, anchor=base)
        # The app's shadow style takes the subject (white) and turns it into the shadow.
        cv2.imwrite(args.out, (~light).astype(np.uint8) * 255)
        return

    placement = args.place or (0, 320, 730, 0.698)
    sil = place(sil, *placement)
    lines = cv2.dilate(skeletonize(place(detail, *placement)).astype(np.uint8), disk(LINE_RADIUS)) > 0
    below_shade = (y > CENTER + SHADE) & (np.abs(x - CENTER) < y - CENTER + 10)  # Covered by the stand.
    light = sil & ~lines & ~below_shade

    # Drop light slivers too thin to print, then tiny specks.
    light = cv2.morphologyEx(light.astype(np.uint8), cv2.MORPH_OPEN, disk(MIN_LIGHT_RADIUS)) > 0
    light = remove_small_objects(light, max_size=40)
    # Behind the shade is its open back: a dark area only touching it would still be a loose part.
    # Bridge as if it were light, then put the original pixels back (they are hidden by the shade anyway).
    footprint = np.s_[CENTER - SHADE:CENTER + SHADE + 1, CENTER - SHADE:CENTER + SHADE + 1]
    behind = light[footprint].copy()
    light[footprint] = True
    light = bridge_islands(light, BRIDGE_WIDTH, anchor=image_border())
    light[footprint] = behind
    cv2.imwrite(args.out, light.astype(np.uint8) * 255)


if __name__ == '__main__':
    main()
