import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import GUI from 'lil-gui';
import { meshToGeometry } from './core/manifold.js';
import { loadImageGray } from './core/imageMask.js';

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
  meshTolerance: 0.5,
  ringRadius: 60,
  ringThickness: 2,
  bulbHeight: 60,
  threshold: 0.5,
  invert: false,
};
delete params.sample;

const actions = {
  loadImage: () => pickFile('image/*', loadFile),
  loadShade: () => pickFile('.stl', loadFile),
  useTestCube: () => sendModel('testCube'),
  exportStl,
};

const statusEl = document.getElementById('status');
const maskEl = document.getElementById('mask');
const setStatus = (text) => (statusEl.textContent = text);

// --- Scene: the shade, the bulb (shadow-casting point light) and the wall as a live preview.
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x202020);
scene.add(new THREE.AmbientLight(0xffffff, 0.15));

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 1, 10000);
camera.position.set(250, 200, 850);
const controls = new OrbitControls(camera, renderer.domElement);

const bulb = new THREE.PointLight(0xfff2d0, 3, 0, 0);
bulb.castShadow = true;
bulb.shadow.mapSize.set(2048, 2048);
bulb.shadow.camera.near = 0.5;
bulb.shadow.camera.far = 10000;
bulb.shadow.bias = -0.002;
bulb.add(new THREE.Mesh(new THREE.SphereGeometry(2), new THREE.MeshBasicMaterial({ color: 0xffff00 })));
scene.add(bulb);

const wall = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: 0xeeeeee }));
wall.receiveShadow = true;
// 50 mm grid on the wall, to read sizes.
const grid = new THREE.GridHelper(4000, 80, 0x888888, 0xbbbbbb);
grid.rotation.x = Math.PI / 2;
grid.position.z = 0.5;
wall.add(grid);
scene.add(wall);

const shadeMesh = new THREE.Mesh(
  new THREE.BufferGeometry(),
  new THREE.MeshStandardMaterial({ color: 0x8899aa, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
);
shadeMesh.castShadow = true;
scene.add(shadeMesh);
const sizeBox = new THREE.Box3Helper(new THREE.Box3(), 0xffaa00);
scene.add(sizeBox);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
renderer.setAnimationLoop(() => {
  bulb.position.set(params.bulbX, params.bulbY, params.bulbZ);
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

  shadeMesh.geometry.dispose();
  shadeMesh.geometry = meshToGeometry(data.mesh);
  shadeMesh.geometry.computeBoundingBox();
  sizeBox.box.copy(shadeMesh.geometry.boundingBox);
  hasResult = true;
  if (params.wallOnBack) {
    params.wallDistance = Math.round(data.wallDistance * 10) / 10;
    wallDistanceController.updateDisplay();
  }

  const size = sizeBox.box.getSize(new THREE.Vector3());
  const dims = `Lamp ${size.x.toFixed(0)} × ${size.y.toFixed(0)} × ${size.z.toFixed(0)} mm (wall grid: 50 mm)`;
  const warning = data.looseParts > 0 ? ` Warning: ${data.looseParts} loose part(s) will fall out, add bridges to the image.` : '';
  setStatus(`${dims}. Generated in ${(data.time / 1000).toFixed(1)} s.${warning}`);
};

function sendModel(source) {
  worker.postMessage({ model: source });
  generate();
}

function setMode(mode) {
  const { sample, ...defaults } = MODES[mode];
  Object.assign(params, defaults);
  modelFolder.show(mode === 'light');
  ringFolder.show(mode === 'shadow');
  gui.controllersRecursive().forEach((c) => c.updateDisplay());
  if (imageIsSample) setImage(sample, true);
  else generate();
}

async function setImage(url, isSample = false) {
  imageIsSample = isSample;
  const image = await loadImageGray(url);
  params.invert = image.lightBackground;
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

function exportStl() {
  if (!hasResult) return setStatus('Nothing generated yet.');
  // Back to Z-up for slicers. The shadow ring already has its base (wall side, -Z) down, so it is kept as is.
  const printable = new THREE.Mesh(shadeMesh.geometry.clone());
  if (params.mode === 'light') printable.geometry.rotateX(Math.PI / 2);
  const stl = new STLExporter().parse(printable, { binary: true });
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
gui.add(params, 'mode', Object.keys(MODES)).name('style').onChange(setMode);
gui.add(actions, 'loadImage').name('Load image…');

const modelFolder = gui.addFolder('Shade to cut');
modelFolder.add(actions, 'loadShade').name('Load shade (STL)…');
modelFolder.add(actions, 'useTestCube').name('Use test cube');
modelFolder.add(params, 'modelScale', 0.1, 20, 0.01).name('scale');
['X', 'Y', 'Z'].forEach((axis) => modelFolder.add(params, `rot${axis}`, -180, 180, 1).name(`rotation ${axis} (°)`));
['X', 'Y', 'Z'].forEach((axis) => modelFolder.add(params, `model${axis}`, -300, 300, 1).name(`offset ${axis} from bulb`));
modelFolder.add(params, 'cavityRadius', 0, 100, 1).name('bulb cavity radius');
modelFolder.add(params, 'socketRadius', 0, 50, 1).name('socket radius');
modelFolder.add(params, 'socketDirection', ['wall', 'down']).name('socket toward');
modelFolder.add(params, 'meshTolerance', 0, 2, 0.05).name('mesh simplify (mm)');

const ringFolder = gui.addFolder('Ring (mm)').hide();
ringFolder.add(params, 'ringRadius', 20, 200, 1).name('radius');
ringFolder.add(params, 'ringThickness', 0.8, 5, 0.1).name('thickness');
ringFolder.add(params, 'bulbHeight', 10, 200, 1).name('bulb in front of wall');

const wallFolder = gui.addFolder('Wall (mm)');
wallFolder.add(params, 'wallOnBack').name('wall on shade back');
const wallDistanceController = wallFolder.add(params, 'wallDistance', 5, 2000, 1).name('bulb → wall distance');
wallFolder.add(params, 'wallWidth', 10, 3000, 1).name('image width');
wallFolder.add(params, 'offsetX', -1000, 1000, 1).name('image offset X');
wallFolder.add(params, 'offsetY', -1000, 1000, 1).name('image offset Y');
const bulbFolder = gui.addFolder('Bulb position (mm)').close();
['X', 'Y', 'Z'].forEach((axis) => bulbFolder.add(params, `bulb${axis}`, -200, 200, 0.5).name(axis));
gui.add(params, 'solidBottom', 0, 50, 0.5).name('solid bottom (mm)');
const imageFolder = gui.addFolder('Image');
imageFolder.add(params, 'threshold', 0, 1, 0.01);
imageFolder.add(params, 'invert').name('invert (black = light)');
gui.onFinishChange(generate);
gui.add(actions, 'exportStl').name('Export STL');

addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault();
  [...e.dataTransfer.files].forEach(loadFile);
});

sendModel('testCube');
await setImage(MODES.light.sample, true);
