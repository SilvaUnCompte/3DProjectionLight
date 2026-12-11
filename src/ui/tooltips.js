// Help shown when hovering an option: what it does and its unit. Keys are the controllers' property names.
const perAxis = (prefix, text) => Object.fromEntries(['X', 'Y', 'Z'].map((axis) => [`${prefix}${axis}`, text(axis)]));

export const TOOLTIPS = {
  mode: 'Light: the given shade is cut so light draws the image on the wall. Shadow: a ring on the wall whose rim shadow draws the image.',
  loadImage: 'Black and white image to project (PNG, JPG…). Colors are converted to grey. You can also drop a file on the page.',
  threshold: 'Grey level (0 to 1) separating light from dark in the image.',
  invert: 'On: black areas of the image become light. Set automatically from the image background.',
  loadShade: 'Closed, watertight STL model to cut (Z up, mm). You can also drop it on the page.',
  useTestCube: 'Use an 80 mm hollow test cube, open on its back, instead of a model.',
  modelScale: 'Size factor applied to the model (no unit, 1 = STL size in mm).',
  ...perAxis('rot', (axis) => `Rotation of the model around the ${axis} axis (degrees).`),
  ...perAxis('model', (axis) => `Position of the model center along ${axis} (mm). The bulb stays where it is.`),
  meshTolerance: 'Model simplification before cutting (mm). Higher is faster but less detailed; 0 keeps the mesh as is. The base is then cut flat again, lowering the model by this much.',
  solidBottom: 'Height kept uncut at the bottom of the shade, e.g. for a stand (mm).',
  cavityRadius: 'Radius of the spherical room carved around the bulb (mm).',
  socketRadius: 'Radius of the hole for the bulb socket (mm).',
  bulbHolder: 'Adds a tube the socket rests in, from the shade outside up to the holder stop, so it is always attached. Not cut by the image.',
  holderStop: 'Distance from the bulb to the top of the socket holder, along the socket (mm).',
  holderThickness: 'Wall thickness of the socket holder (mm). It grows outward: the inside stays the socket radius.',
  socketDirection: 'Direction the socket hole goes from the bulb: toward the wall or down.',
  socketDepth: 'How deep the socket hole goes, measured from the bulb (mm). The wire hole starts at its bottom.',
  wireAngle: 'Direction of the wire hole, perpendicular to the socket (degrees). Socket down: 0 back, 90 right, ±180 front, -90 left. Socket toward the wall: 0 down, 90 left, ±180 up, -90 right.',
  wireHole: 'Carves a hole for the wire, leaving the socket hole bottom sideways. Off: no wire hole and no wire cover.',
  wireDiameter: 'Diameter of the wire hole (mm).',
  wireEasyPlacement: 'Cuts the material under the wire into a dovetail cover that slides out, to lay the wire in. Exported beside the lamp.',
  coverClearance: 'Gap between the wire cover and its slot, all around (mm). Raise it if the cover is too tight to slide.',
  ringRadius: 'Outer radius of the ring (mm).',
  ringThickness: 'Wall thickness of the ring (mm).',
  bulbHeight: 'Distance from the wall to the bulb, in front of the ring (mm).',
  wallOnBack: 'On: the wall touches the back of the shade, the bulb → wall distance is computed.',
  wallDistance: 'Distance from the bulb to the wall (mm).',
  wallWidth: 'Width of the projected image on the wall (mm).',
  offsetX: 'Horizontal shift of the image on the wall (mm).',
  offsetY: 'Vertical shift of the image on the wall (mm).',
  bulbLumens: 'Bulb luminous flux for the preview (lumens). 800 lm is about a 60 W incandescent bulb. Does not change the model.',
  ...perAxis('bulb', (axis) => `Position of the bulb along ${axis} (mm). The holes and the projection follow it.`),
  resetParams: 'Restore every setting to its default value.',
  exportStl: 'Download the lamp as STL (Z up, mm), with the wire cover beside it.',
};

/** Shows each controller's help as a native tooltip. */
export function addTooltips(gui, tooltips = TOOLTIPS) {
  for (const controller of gui.controllersRecursive()) {
    const text = tooltips[controller.property];
    if (text) controller.domElement.title = text;
  }
}
