import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import GUI from 'lil-gui';
import { meshToGeometry } from './core/manifold.js';
import { loadImageGray } from './core/imageMask.js';
import { addSteppers } from './ui/steppers.js';
import { addTooltips } from './ui/tooltips.js';
import { History } from './ui/history.js';
import { Toggles } from './ui/toggles.js';
import './ui/style.css';

// Each style has its own setup: 'light' cuts a given shade pressed against the wall,
// 'shadow' generates a ring whose base lies on the wall, the bulb standing in front of its rim.
const MODES = {
  light: { wallOnBack: true, wallDistance: 40, wallWidth: 700, offsetX: 0, offsetY: 0, solidBottom: 6, sample: '/dragon.png' },
  shadow: { wallOnBack: true, wallDistance: 60, wallWidth: 700, offsetX: 0, offsetY: 0, solidBottom: 0, sample: '/dragon-shadow.png' },
};

// Plain data only: it is sent to the geometry worker as is.
const params = {
  mode: 'light',
  ...MODES.light,
  bulbX: 0,
  bulbY: 0,
  bulbZ: 0,
  bulbLumens: 800,
  modelScale: 1,
  rotX: 0,
  rotY: 0,
  rotZ: 0,
  modelX: 0,
  modelY: 0,
  modelZ: 0,
  cavityRadius: 20,
  socketRadius: 15,
  socketDirection: 'wall',
  socketDepth: 35,
  bulbHolder: false,
  holderThickness: 2,
  holderStop: 17.5,
  wireHole: true,
  wireAngle: 0,
  wireDiameter: 8,
  wireEasyPlacement: true,
  coverClearance: 0.2,
  meshTolerance: 0.5,
  ringRadius: 60,
  ringThickness: 2,
  bulbHeight: 60,
  threshold: 0.5,
  invert: false,
};
delete params.sample;

// Settings survive page reloads (localStorage: like a cookie, but never sent to a server and not size limited).
const STORAGE_KEY = '3d-projection-light.params';
const DEFAULTS = structuredClone(params);
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
  for (const key of Object.keys(DEFAULTS)) if (key in saved) params[key] = saved[key];
} catch {
  localStorage.removeItem(STORAGE_KEY);
}

const actions = {
  loadImage: () => pickFile('image/*', loadFile),
  loadShade: () => pickFile('.stl', loadFile),
  useTestCube: () => sendModel('testCube'),
  exportStl,
  resetParams,
};

const statusEl = document.getElementById('status');
const maskEl = document.getElementById('mask');
const setStatus = (text) => (statusEl.textContent = text);

// --- Scene: the shade, the bulb (shadow-casting point light) and the wall as a live preview.
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
// Physical lighting: a fixed exposure maps REFERENCE_LUX on a white wall to light grey, so the brightness on screen
// only depends on the real illuminance (lumens, distance, angle), never on an automatic adjustment.
const REFERENCE_LUX = 500;
const ROOM_LUX = 50; // Dim room light, so the scene stays readable where the bulb does not reach.
const MM_PER_M = 1000; // Three.js physical lights expect meters; the scene is in mm.
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = Math.PI / REFERENCE_LUX;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x202020);
scene.add(new THREE.AmbientLight(0xffffff, ROOM_LUX / Math.PI));

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 1, 10000);
camera.position.set(250, 200, 850);
const controls = new OrbitControls(camera, renderer.domElement);

const bulb = new THREE.PointLight(0xfff2d0, 0, 0, 2); // Inverse-square falloff; intensity set from lumens each frame.
bulb.castShadow = true;
bulb.shadow.mapSize.set(2048, 2048);
bulb.shadow.camera.near = 0.5;
bulb.shadow.camera.far = 10000;
bulb.shadow.bias = -0.002;
bulb.add(new THREE.Mesh(new THREE.SphereGeometry(2), new THREE.MeshBasicMaterial({ color: 0xffff00, toneMapped: false })));
scene.add(bulb);

const wall = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0xeeeeee }));
wall.receiveShadow = true;
// 50 mm grid on the wall, to read sizes.
const grid = new THREE.GridHelper(4000, 80, 0x444444, 0x555555);
grid.rotation.x = Math.PI / 2;
grid.position.z = 0.5;
wall.add(grid);
scene.add(wall);

// The parts use a matcap: a fixed studio look that ignores the scene lights, so the physical bulb only shows on the
// wall (no harsh self shadows on the model). They still cast the bulb's shadows on the wall.
const MATCAP = studioMatcap();
const shadeMesh = addPartMesh(0x8899aa);
const coverMesh = addPartMesh(0xffb347); // The sliding wire cover, shown in place.
const sizeBox = new THREE.Box3Helper(new THREE.Box3(), 0xffaa00);
scene.add(sizeBox);

function addPartMesh(color) {
  const material = new THREE.MeshMatcapMaterial({ color, matcap: MATCAP, side: THREE.DoubleSide, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.castShadow = true;
  scene.add(mesh);
  return mesh;
}

/** Grey sphere lit from the top left, drawn on a canvas: the material color tints it. */
function studioMatcap(size = 256) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size * 0.35, size * 0.3, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, '#ffffff');
  gradient.addColorStop(0.5, '#a0a0a0');
  gradient.addColorStop(1, '#303030');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
renderer.setAnimationLoop(() => {
  bulb.position.set(params.bulbX, params.bulbY, params.bulbZ);
  // Isotropic bulb: candela = lumens / 4π, scaled to mm distances.
  bulb.intensity = (params.bulbLumens / (4 * Math.PI)) * MM_PER_M ** 2;
  wall.position.set(params.bulbX, params.bulbY, params.bulbZ - params.wallDistance);
  controls.update();
  renderer.render(scene, camera);
});

// --- Geometry worker: one job at a time, the latest request wins.
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
let busy = false;
let queued = false;
let imageIsSample = true;
let hasResult = false;

function generate() {
  if (busy) {
    queued = true;
    return;
  }
  busy = true;
  setStatus('Generating…');
  saveParams();
  worker.postMessage({ params });
}

worker.onmessage = ({ data }) => {
  busy = false;
  if (queued) {
    queued = false;
    generate();
    return;
  }
  if (data.error) return setStatus(`Error: ${data.error}`);
  if (data.skipped) return setStatus('Load an image and a shade.');

  setPartGeometry(shadeMesh, data.mesh);
  setPartGeometry(coverMesh, data.coverMesh);
  sizeBox.box.setFromObject(shadeMesh).union(new THREE.Box3().setFromObject(coverMesh));
  hasResult = true;
  if (params.wallOnBack) {
    params.wallDistance = Math.round(data.wallDistance * 10) / 10;
    wallDistanceController.updateDisplay();
  }

  const size = sizeBox.box.getSize(new THREE.Vector3());
  dimsEl.innerHTML = `<strong>${size.x.toFixed(0)} × ${size.y.toFixed(0)} × ${size.z.toFixed(0)} mm</strong><br>width × height × depth`;
  const warning = data.looseParts > 0 ? ` Warning: ${data.looseParts} loose part(s) will fall out, add bridges to the image.` : '';
  setStatus(`Generated in ${(data.time / 1000).toFixed(1)} s (wall grid: 50 mm).${warning}`);
};

function saveParams() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(params));
}

function setPartGeometry(mesh, data) {
  mesh.geometry.dispose();
  mesh.geometry = data ? meshToGeometry(data) : new THREE.BufferGeometry();
}

function sendModel(source) {
  worker.postMessage({ model: source });
  generate();
}

function setMode(mode) {
  const { sample, ...defaults } = MODES[mode];
  Object.assign(params, defaults);
  refreshPanel();
  if (imageIsSample) setImage(sample, true);
  else generate();
}

function resetParams() {
  localStorage.removeItem(STORAGE_KEY);
  Object.assign(params, structuredClone(DEFAULTS));
  history.record();
  refreshPanel();
  if (imageIsSample) setImage(MODES[params.mode].sample, true);
  else generate();
}

function refreshPanel() {
  modelFolder.show(params.mode === 'light');
  cavityController.show(params.mode === 'light');
  wiringFolder.show(params.mode === 'light');
  ringFolder.show(params.mode === 'shadow');
  toggles.refresh();
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
}

async function setImage(url, isSample = false) {
  imageIsSample = isSample;
  const image = await loadImageGray(url);
  params.invert = image.lightBackground;
  history.record();
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
  maskEl.src = url;
  worker.postMessage({ image });
  generate();
}

/** Accepts both images and STL shades, from the file pickers or drag and drop. */
async function loadFile(file) {
  if (file.name.toLowerCase().endsWith('.stl')) {
    // STL files are Z-up (slicers, Blender); the app is Y-up.
    const geometry = new STLLoader().parse(await file.arrayBuffer()).rotateX(-Math.PI / 2);
    sendModel(geometry.getAttribute('position').array);
  } else if (file.type.startsWith('image/')) await setImage(URL.createObjectURL(file));
  else setStatus(`Unsupported file: ${file.name}`);
}

const COVER_GAP = 10; // mm between the lamp and the wire cover on the print bed.

function exportStl() {
  if (!hasResult) return setStatus('Nothing generated yet.');
  // Back to Z-up for slicers. The shadow ring already has its base (wall side, -Z) down, so it is kept as is.
  const parts = [shadeMesh, coverMesh].map((m) => m.geometry.clone()).filter((g) => g.getAttribute('position'));
  parts.forEach((g) => (params.mode === 'light' ? g.rotateX(Math.PI / 2) : g).computeBoundingBox());
  const [lamp, cover] = parts;
  if (cover) {
    // Beside the lamp along +X, on the same bed level: the bounding boxes are apart, so the parts never overlap.
    const [l, c] = [lamp.boundingBox, cover.boundingBox];
    cover.translate(l.max.x + COVER_GAP - c.min.x, (l.min.y + l.max.y - c.min.y - c.max.y) / 2, l.min.z - c.min.z);
  }
  const printable = new THREE.Mesh(mergeGeometries(parts));
  printable.geometry.computeBoundingBox();
  printable.geometry.translate(0, 0, -printable.geometry.boundingBox.min.z); // Base on the bed (Z = 0).
  const stl = new STLExporter().parse(printable, { binary: true });
  parts.forEach((g) => g.dispose());
  printable.geometry.dispose();
  const link = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([stl], { type: 'model/stl' })),
    download: 'lampshade.stl',
  });
  link.click();
  URL.revokeObjectURL(link.href);
}

function pickFile(accept, onFile) {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept });
  input.onchange = () => input.files[0] && onFile(input.files[0]);
  input.click();
}

// --- UI
const gui = new GUI({ title: 'Projection light' });
const toggles = new Toggles();
gui.add(params, 'mode', Object.keys(MODES)).name('Style').onChange(setMode);
const imageFolder = gui.addFolder('Image');
imageFolder.add(actions, 'loadImage').name('Load image…');
imageFolder.add(params, 'threshold', 0, 1, 0.01).name('Threshold');
imageFolder.add(params, 'invert').name('Invert (black = light)');
imageFolder.add(params, 'wallWidth', 10, 3000, 1).name('Width on wall (mm)');
imageFolder.add(params, 'offsetX', -1000, 1000, 1).name('Offset X on wall (mm)');
imageFolder.add(params, 'offsetY', -1000, 1000, 1).name('Offset Y on wall (mm)');

const modelFolder = gui.addFolder('Shade to cut');
modelFolder.add(actions, 'loadShade').name('Load shade (STL)…');
modelFolder.add(actions, 'useTestCube').name('Use test cube');
modelFolder.add(params, 'modelScale', 0.1, 20, 0.01).name('Scale');
['X', 'Y', 'Z'].forEach((axis) => modelFolder.add(params, `rot${axis}`, -180, 180, 1).name(`Rotation ${axis} (°)`));
['X', 'Y', 'Z'].forEach((axis) => modelFolder.add(params, `model${axis}`, -300, 300, 1).name(`Position ${axis}`));
modelFolder.add(params, 'meshTolerance', 0, 2, 0.05).name('Mesh simplify (mm)');
modelFolder.add(params, 'solidBottom', 0, 50, 0.5).name('Solid bottom (mm)');

const bulbFolder = gui.addFolder('Bulb');
bulbFolder.add(params, 'bulbLumens', 10, 3000, 10).name('Light (lm)');
['X', 'Y', 'Z'].forEach((axis) => bulbFolder.add(params, `bulb${axis}`, -200, 200, 0.5).name(`Position ${axis} (mm)`));
const cavityController = bulbFolder.add(params, 'cavityRadius', 1, 100, 0.1).name('Cavity radius (mm)');

const wiringFolder = gui.addFolder('Socket & wire (mm)');
wiringFolder.add(params, 'socketDirection', ['wall', 'down']).name('Socket toward');
wiringFolder.add(params, 'socketRadius', 0, 50, 0.1).name('Socket radius');
wiringFolder.add(params, 'socketDepth', 0, 300, 0.1).name('Socket depth from bulb');
toggles.link(wiringFolder.add(params, 'bulbHolder').name('Socket holder'), [
  wiringFolder.add(params, 'holderThickness', 0.4, 10, 0.1).name('Holder thickness'),
  wiringFolder.add(params, 'holderStop', 0, 300, 0.1).name('Holder stop from bulb'),
]);
const wireHoleCheckbox = wiringFolder.add(params, 'wireHole').name('Wire hole');
const wireAngleController = wiringFolder.add(params, 'wireAngle', -180, 180, 1).name('Wire angle (°)');
const wireDiameterController = wiringFolder.add(params, 'wireDiameter', 1, 40, 0.1).name('Wire diameter');
const easyPlacementCheckbox = wiringFolder.add(params, 'wireEasyPlacement').name('Wire easy placement');
toggles.link(wireHoleCheckbox, [wireAngleController, wireDiameterController, easyPlacementCheckbox]);
toggles.link(easyPlacementCheckbox, [wiringFolder.add(params, 'coverClearance', 0, 1, 0.05).name('Cover clearance')]);

const ringFolder = gui.addFolder('Ring (mm)').hide();
ringFolder.add(params, 'ringRadius', 20, 200, 1).name('Radius');
ringFolder.add(params, 'ringThickness', 0.8, 5, 0.1).name('Thickness');
ringFolder.add(params, 'bulbHeight', 10, 200, 1).name('Bulb in front of wall');

const wallFolder = gui.addFolder('Wall (mm)');
const wallOnBackCheckbox = wallFolder.add(params, 'wallOnBack').name('Wall on shade back');
const wallDistanceController = wallFolder.add(params, 'wallDistance', 5, 2000, 1).name('Bulb → wall distance');
toggles.link(wallOnBackCheckbox, [wallDistanceController], { whenChecked: false });
// Render-only settings need no new geometry.
const RENDER_ONLY = new Set(['bulbLumens']);
gui.onFinishChange(({ property }) => {
  history.record();
  if (RENDER_ONLY.has(property)) saveParams();
  else generate();
});

// Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z) on the settings. Text fields keep their own undo.
const history = new History(params, () => {
  refreshPanel();
  generate();
});
addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.target.closest?.('input, textarea')) return;
  const key = e.key.toLowerCase();
  if (key === 'z' && !e.shiftKey) history.undo();
  else if (key === 'y' || (key === 'z' && e.shiftKey)) history.redo();
  else return;
  e.preventDefault();
});
gui.add(actions, 'resetParams').name('Reset settings');
gui.add(actions, 'exportStl').name('Export STL').domElement.classList.add('primary');
const dimsEl = Object.assign(document.createElement('div'), { className: 'dims', textContent: 'No model yet' });
gui.$children.appendChild(dimsEl);

addTooltips(gui);

// Arrow steps: bigger than the slider precision where fine steps would be tedious.
addSteppers(gui, {
  modelScale: 0.1,
  rotX: 15,
  rotY: 15,
  rotZ: 15,
  modelX: 5,
  modelY: 5,
  modelZ: 5,
  cavityRadius: 0.1,
  socketRadius: 0.1,
  socketDepth: 0.1,
  holderThickness: 0.1,
  holderStop: 0.1,
  wireAngle: 90,
  wireDiameter: 0.1,
  coverClearance: 0.05,
  meshTolerance: 0.1,
  ringRadius: 5,
  ringThickness: 0.2,
  bulbHeight: 5,
  wallDistance: 5,
  wallWidth: 50,
  offsetX: 10,
  offsetY: 10,
  bulbLumens: 50,
  bulbX: 1,
  bulbY: 1,
  bulbZ: 1,
  solidBottom: 1,
  threshold: 0.05,
});

addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault();
  [...e.dataTransfer.files].forEach(loadFile);
});

sendModel('testCube');
refreshPanel();
await setImage(MODES[params.mode].sample, true);
