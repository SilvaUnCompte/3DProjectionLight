import { contours } from 'd3-contour';

/**
 * Traces the light areas of a grayscale mask into polygons expressed in wall millimeters.
 * The image is centered on (offsetX, offsetY); +Y points up on the wall.
 *
 * @param {Float32Array} gray Luminance in [0, 1], row-major, `width * height` values.
 * @param {object} p
 * @param {number} p.wallWidth Width of the projected image on the wall (mm).
 * @param {number} [p.threshold=0.5] Luminance above which a pixel lets light through.
 * @param {boolean} [p.invert=false] Swap light and dark.
 * @param {'light'|'shadow'} [p.mode='light'] 'light': the subject is drawn with light.
 *   'shadow': the subject is a shadow, the rest of the image is lit.
 * @param {number} [p.offsetX=0]
 * @param {number} [p.offsetY=0]
 * @returns {number[][][]} Rings as arrays of [x, y]; use the EvenOdd fill rule.
 */
export function maskToPolygons(gray, width, height, { wallWidth, threshold = 0.5, invert = false, mode = 'light', offsetX = 0, offsetY = 0 }) {
  // Pad with a dark border so every contour is closed.
  const w = width + 2;
  const h = height + 2;
  const padded = new Float32Array(w * h);
  const shadow = mode === 'shadow';
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = invert ? 1 - gray[y * width + x] : gray[y * width + x];
      padded[(y + 1) * w + x + 1] = shadow ? 1 - v : v;
    }
  }

  const [multiPolygon] = contours().size([w, h]).thresholds([shadow ? 1 - threshold : threshold])(padded);
  const mmPerPixel = wallWidth / width;
  const toWall = ([px, py]) => [
    (px - 1 - width / 2) * mmPerPixel + offsetX,
    (height / 2 - (py - 1)) * mmPerPixel + offsetY,
  ];
  return multiPolygon.coordinates.flat().map((ring) => ring.map(toWall));
}

/**
 * Browser only: decodes an image URL (color or not) into a luminance mask, downscaled so its longest side is `maxSize`.
 * `lightBackground` tells whether the border is mostly light, i.e. the subject is dark and should be inverted.
 */
export async function loadImageGray(url, maxSize = 1024) {
  const img = new Image();
  img.src = url;
  await img.decode();

  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const width = Math.round(img.width * scale);
  const height = Math.round(img.height * scale);
  const ctx = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d');
  ctx.drawImage(img, 0, 0, width, height);

  const { data } = ctx.getImageData(0, 0, width, height);
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    const alpha = data[i * 4 + 3] / 255;
    // Composite over white, so a cut-out subject on a transparent background behaves like one on a white background.
    gray[i] = 1 - alpha + alpha * (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255;
  }
  return { gray, width, height, lightBackground: borderMean(gray, width, height) > 0.5 };
}

function borderMean(gray, width, height) {
  let sum = 0;
  for (let x = 0; x < width; x++) sum += gray[x] + gray[(height - 1) * width + x];
  for (let y = 0; y < height; y++) sum += gray[y * width] + gray[y * width + width - 1];
  return sum / (2 * (width + height));
}
