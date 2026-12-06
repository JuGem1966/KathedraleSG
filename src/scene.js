import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const MODEL_URL = './models/model.glb';
const viewer = document.getElementById('viewer');
const status = document.getElementById('status');
const poster = document.getElementById('poster');
const rotationButton = document.getElementById('rotation');
const viewButtons = [...document.querySelectorAll('[data-view]')];

window.__SCENE_READY__ = false;
window.__SCENE_ERROR__ = null;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, viewer.clientWidth / viewer.clientHeight, 0.0001, 20);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (error) {
  window.__SCENE_ERROR__ = String(error?.message || error);
  status.textContent = 'WebGL ist in diesem Browser nicht verfügbar. Das Vorschaubild bleibt sichtbar.';
  rotationButton.disabled = true;
  viewButtons.forEach((button) => { button.disabled = true; });
}

if (renderer) {
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(viewer.clientWidth, viewer.clientHeight);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.setAttribute('aria-label', 'Drehbares Kathedralenmodell. Die Kameraansichten sind auch über die Schaltflächen erreichbar.');
renderer.domElement.setAttribute('role', 'img');
viewer.prepend(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
controls.dampingFactor = 0.065;
controls.rotateSpeed = 0.65;
controls.zoomSpeed = 0.8;
controls.panSpeed = 0.55;
controls.minPolarAngle = 0.015;
controls.maxPolarAngle = Math.PI / 2 - 0.015;
controls.autoRotateSpeed = 0.75;
controls.listenToKeyEvents(window);

scene.add(new THREE.HemisphereLight(0xfff7e9, 0x344653, 2.1));
const key = new THREE.DirectionalLight(0xfff4df, 3.4);
key.position.set(0.16, 0.28, 0.20);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = -0.18;
key.shadow.camera.right = 0.18;
key.shadow.camera.top = 0.18;
key.shadow.camera.bottom = -0.18;
key.shadow.camera.near = 0.01;
key.shadow.camera.far = 0.8;
key.shadow.bias = -0.00008;
scene.add(key);

const rim = new THREE.DirectionalLight(0xb8d9e8, 1.7);
rim.position.set(-0.18, 0.14, -0.16);
scene.add(rim);

const ground = new THREE.Mesh(
  new THREE.CircleGeometry(0.23, 96),
  new THREE.MeshStandardMaterial({ color: 0x263640, roughness: 0.98, metalness: 0, transparent: true, opacity: 0.68 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.00015;
ground.receiveShadow = true;
scene.add(ground);

let model = null;
let modelCenter = new THREE.Vector3();
let modelRadius = 0.1;
let currentView = 'gesamt';
let mixer = null;
let needsRender = true;
const clock = new THREE.Clock();

const directions = {
  gesamt: new THREE.Vector3(1.05, 0.72, 1.22).normalize(),
  ost: new THREE.Vector3(0, 0.16, 1).normalize(),
  west: new THREE.Vector3(0, 0.16, -1).normalize(),
  seite: new THREE.Vector3(1, 0.20, 0).normalize(),
  oben: new THREE.Vector3(0.001, 1, 0.001).normalize(),
};

function fitCamera(view = currentView) {
  currentView = view;
  needsRender = true;
  const verticalHalfFov = THREE.MathUtils.degToRad(camera.fov / 2);
  const limitingHalfFov = Math.atan(Math.tan(verticalHalfFov) * Math.min(1, camera.aspect));
  const shortDesktop = viewer.clientHeight <= 800 && viewer.clientWidth > 700;
  const margin = view === 'gesamt' ? (shortDesktop ? 1.24 : 1.10) : 1.06;
  const distance = (modelRadius / Math.sin(limitingHalfFov)) * margin;
  camera.position.copy(modelCenter).add(directions[view].clone().multiplyScalar(distance));
  camera.near = Math.max(modelRadius / 1000, 0.00001);
  camera.far = distance + modelRadius * 30;
  camera.updateProjectionMatrix();
  controls.target.copy(modelCenter);
  controls.minDistance = modelRadius * 0.45;
  controls.maxDistance = modelRadius * 6;
  controls.update();
  viewButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
}

function setRotation(active) {
  controls.autoRotate = active;
  needsRender = true;
  rotationButton.setAttribute('aria-pressed', String(active));
  rotationButton.textContent = active ? 'Drehung stoppen' : 'Drehung starten';
}

viewButtons.forEach((button) => {
  button.addEventListener('click', () => {
    if (!model) return;
    setRotation(false);
    fitCamera(button.dataset.view);
  });
});

rotationButton.addEventListener('click', () => {
  if (!model) return;
  setRotation(!controls.autoRotate);
});

controls.addEventListener('start', () => setRotation(false));
controls.addEventListener('change', () => { needsRender = true; });

function resize() {
  const width = viewer.clientWidth;
  const height = viewer.clientHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  if (model) fitCamera(currentView);
}
window.addEventListener('resize', resize);

function fail(error) {
  window.__SCENE_READY__ = false;
  window.__SCENE_ERROR__ = String(error?.message || error);
  status.hidden = false;
  status.textContent = 'Die 3D-Datei konnte nicht geladen werden. Das Vorschaubild bleibt verfügbar.';
  rotationButton.disabled = true;
  viewButtons.forEach((button) => { button.disabled = true; });
  console.error(error);
}

function onModelLoad(gltf) {
  try {
    model = new THREE.Group();
    model.name = 'Kathedrale_St_Gallen';
    model.add(gltf.scene);

    const up = gltf.parser.json.asset.extras?.up_axis?.toLowerCase();
    if (up === 'z') model.rotation.x = -Math.PI / 2;
    else if (up === 'x') model.rotation.z = Math.PI / 2;

    let meshCount = 0;
    let triangleCount = 0;
    const materials = new Set();
    model.traverse((object) => {
      if (!object.isMesh) return;
      meshCount += 1;
      object.castShadow = true;
      object.receiveShadow = true;
      const geometry = object.geometry;
      triangleCount += geometry.index ? geometry.index.count / 3 : geometry.attributes.position.count / 3;
      const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
      objectMaterials.forEach((material) => materials.add(material.uuid));
    });

    scene.add(model);
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    if (bounds.isEmpty()) throw new Error('Die GLB-Datei enthält keine sichtbare Geometrie.');
    modelCenter = bounds.getCenter(new THREE.Vector3());
    modelRadius = bounds.getBoundingSphere(new THREE.Sphere()).radius;
    if (!(modelRadius > 0 && Number.isFinite(modelRadius))) throw new Error('Ungültige Modellabmessungen.');

    if (gltf.animations.length) {
      mixer = new THREE.AnimationMixer(gltf.scene);
      mixer.clipAction(gltf.animations[0]).play();
    }

    fitCamera('gesamt');
    renderer.render(scene, camera);
    renderer.shadowMap.autoUpdate = false;
    needsRender = false;
    poster.classList.add('is-hidden');
    window.setTimeout(() => { poster.hidden = true; }, 240);
    status.hidden = true;
    window.__MODEL_INFO__ = {
      meshCount,
      triangleCount,
      materialCount: materials.size,
      sizeMetres: bounds.getSize(new THREE.Vector3()).toArray(),
      view: currentView,
    };
    window.__SCENE_READY__ = true;
  } catch (error) {
    fail(error);
  }
}

const loader = new GLTFLoader();
if (window.__KATHEDRALE_GLB_BASE64__) {
  try {
    const binary = window.atob(window.__KATHEDRALE_GLB_BASE64__);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    loader.parse(bytes.buffer, '', onModelLoad, fail);
  } catch (error) {
    fail(error);
  }
} else {
  loader.load(MODEL_URL, onModelLoad, undefined, fail);
}

renderer.setAnimationLoop(() => {
  const delta = clock.getDelta();
  if (mixer) mixer.update(delta);
  controls.update(delta);
  if (needsRender || controls.autoRotate || mixer) {
    renderer.render(scene, camera);
    needsRender = false;
  }
  if (window.__MODEL_INFO__) window.__MODEL_INFO__.view = currentView;
});
}
