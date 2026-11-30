import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

// PRIMAL RUSH — WebXR gorilla-locomotion prototype
// The avatar is visual only. Only the hands test world surfaces; the body and camera never collide.

const $ = (id) => document.getElementById(id);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bcce4);
scene.fog = new THREE.Fog(0x9bcce4, 38, 118);

const camera = new THREE.PerspectiveCamera(76, innerWidth / innerHeight, 0.05, 180);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.3));
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xdff4ff, 0x53613d, 1.9));
const sun = new THREE.DirectionalLight(0xfff0d7, 2.25);
sun.position.set(-18, 30, 15);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -55;
sun.shadow.camera.right = 55;
sun.shadow.camera.top = 55;
sun.shadow.camera.bottom = -55;
scene.add(sun);

const mat = (color, roughness = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const materials = {
  grass: mat(0x477b3d), grassLight: mat(0x6da64d), bark: mat(0x62452d), barkLight: mat(0x805536),
  leaf: mat(0x287a42), leaf2: mat(0x459b4e), leaf3: mat(0x79b84d), rock: mat(0x687b75),
  rockDark: mat(0x394b4b), gold: mat(0xffc928, 0.28, { emissive: 0x493000 }),
  pink: mat(0xff5b9b, 0.3, { emissive: 0x39091a }), cyan: mat(0x35d7ed, 0.25, { emissive: 0x063b49 }),
  fur: mat(0x303b43), muzzle: mat(0x829092), eye: mat(0xf4f4e8, 0.35), pupil: mat(0x101820, 0.25),
  orange: mat(0xff8a35, 0.35), violet: mat(0x9b75e8, 0.38)
};

const colliders = [];
const pickups = [];
const collectibles = [];
const clock = new THREE.Clock();
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const HAND_RADIUS = 0.16;
const STICK_DURATION = 0.20; // seconds of hand adhesion after contact
const GRAVITY = 6.4;          // softer than real-world gravity for easier climbing
const MAP_RADIUS = 43.5;

function addBox(x, y, z, sx, sy, sz, material, collide = true, castShadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  scene.add(mesh);
  if (collide) colliders.push({ type: 'box', box: new THREE.Box3().setFromObject(mesh) });
  return mesh;
}
function addSphere(x, y, z, radius, material, collide = true, detail = 1) {
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, detail), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  if (collide) colliders.push({ type: 'sphere', center: mesh.position.clone(), radius });
  return mesh;
}
function addCylinder(x, y, z, radiusTop, radiusBottom, height, material, collide = true, segments = 9) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  if (collide) colliders.push({ type: 'cylinder', x, z, yMin: y - height / 2, yMax: y + height / 2, radius: Math.max(radiusTop, radiusBottom) });
  return mesh;
}
function addTree(x, z, height = 5, crownSize = 1.65) {
  addCylinder(x, height / 2, z, 0.27, 0.43, height, materials.bark, true, 9);
  const crownColors = [materials.leaf, materials.leaf2, materials.leaf3];
  for (let n = 0; n < 3; n++) {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(crownSize * (1 - n * 0.09), 1), crownColors[n % 3]);
    crown.position.set(x + (Math.random() - 0.5) * 1.25, height * 0.73 + n * 0.43, z + (Math.random() - 0.5) * 1.2);
    crown.castShadow = false;
    crown.receiveShadow = false;
    scene.add(crown);
  }
  // Low branches create extra handholds.
  if (height > 5.5) {
    const branch = addCylinder(x + 0.9, height * 0.59, z, 0.11, 0.14, 1.9, materials.barkLight, false, 8);
    branch.rotation.z = Math.PI / 2.6;
    colliders.push({ type: 'box', box: new THREE.Box3().setFromObject(branch).expandByScalar(0.06) });
  }
}
function addRockCluster(x, z, scale = 1) {
  for (let i = 0; i < 4; i++) {
    const r = 0.55 + Math.random() * 0.6;
    const rock = addSphere(x + (Math.random() - 0.5) * scale * 2, 0.28 + r * 0.45, z + (Math.random() - 0.5) * scale * 2, r, materials.rock, true, 1);
    rock.scale.set(1.2, 0.8 + Math.random() * 0.5, 1.05);
  }
}

// Ground surface is a hand-grabbable plane; the player itself has no collision body.
const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), materials.grass);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.08;
ground.receiveShadow = true;
scene.add(ground);
colliders.push({ type: 'box', box: new THREE.Box3(new THREE.Vector3(-90, -0.14, -90), new THREE.Vector3(90, 0.02, 90)) });

// A clear starting clearing and a winding route through the map.
for (let i = 0; i < 82; i++) {
  const x = (Math.random() - 0.5) * 82;
  const z = (Math.random() - 0.5) * 82;
  const nearSpawn = Math.hypot(x, z - 5) < 9;
  const onMainTrail = Math.abs(x) < 4.2 && z < 7 && z > -37;
  if (!nearSpawn && !onMainTrail) addTree(x, z, 3.8 + Math.random() * 4.2, 1.35 + Math.random() * 0.5);
}
for (let i = 0; i < 14; i++) addRockCluster((Math.random() - 0.5) * 65, (Math.random() - 0.5) * 65, 1.35);

// Parkour ridge: stepped boulders, ledges and an overhead log.
addBox(-7, 0.9, -5, 4.6, 1.8, 4.1, materials.rock);
addBox(-9.1, 2.55, -7.3, 3.1, 1.5, 3.0, materials.rock);
addBox(-11.5, 4.0, -9.5, 3.2, 1.1, 3.2, materials.grassLight);
addBox(7.5, 1.15, -8.0, 4.2, 2.3, 4.0, materials.rock);
addBox(10.5, 3.15, -10.8, 3.1, 1.2, 3.1, materials.grassLight);
addBox(0, 4.25, -16.8, 8.5, 0.65, 4.5, materials.leaf2);
addCylinder(-3.7, 5.4, -19.2, 0.16, 0.2, 7.8, materials.barkLight, false, 8).rotation.z = Math.PI / 2;
addBox(-14, 2.0, 0, 3.3, 4.0, 3.3, materials.rock);
addBox(-14, 4.9, 0, 4.1, 1.0, 4.1, materials.leaf3);

// Cave tunnel with a glowing crystal chamber.
addBox(-4.7, 2.0, -27, 3.6, 4, 1.8, materials.rockDark);
addBox(4.7, 2.0, -27, 3.6, 4, 1.8, materials.rockDark);
addBox(-5.3, 2.0, -31.5, 2.0, 4.0, 9.5, materials.rockDark);
addBox(5.3, 2.0, -31.5, 2.0, 4.0, 9.5, materials.rockDark);
addBox(0, 4.05, -31.5, 9.0, 0.7, 9.5, materials.rockDark);
addBox(0, 0.0, -36.5, 9.0, 0.25, 4.0, materials.rockDark, true, false);
const caveLight = new THREE.PointLight(0x45dfff, 23, 18);
caveLight.position.set(0, 2.6, -34.5);
scene.add(caveLight);
for (let i = 0; i < 7; i++) {
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.35 + Math.random() * 0.35, 1.7 + Math.random(), 6), materials.cyan);
  spike.position.set(-3.2 + i * 1.05, 1.0 + Math.random() * 0.5, -37 + (Math.random() - 0.5) * 2);
  spike.castShadow = true;
  scene.add(spike);
}

// A little waterfall and pool landmark on the right side.
const water = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 7), new THREE.MeshStandardMaterial({ color: 0x40bfe4, transparent: true, opacity: 0.72, roughness: 0.18, metalness: 0.12, side: THREE.DoubleSide }));
water.position.set(15, 3.5, -20);
scene.add(water);
addBox(15, 0.1, -22.8, 8, 0.2, 7, mat(0x287d94, 0.24), false, false);

addBox(15, 3.7, -24.3, 5.8, 7.4, 0.45, materials.rock, true, false);

// A continuous mountain skyline forms the playable world's outer border.
// A circular hand collider and player clamp keep the player inside the map.
colliders.push({ type: 'cylinder', x: 0, z: 0, yMin: -1, yMax: 34, radius: MAP_RADIUS });
const snowMaterial = mat(0xd5e9e9, 0.95);
const mountainMaterials = [materials.rockDark, materials.rock, mat(0x53656a)];
for (let i = 0; i < 28; i++) {
  const angle = (i / 28) * Math.PI * 2;
  const radius = 52 + Math.sin(i * 2.17) * 2.0;
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  const height = 15 + (i % 5) * 2.3 + Math.sin(i * 1.31) * 2.0;
  const baseRadius = 8.5 + (i % 3) * 1.1;
  const mountain = new THREE.Mesh(
    new THREE.ConeGeometry(baseRadius, height, 7, 2),
    mountainMaterials[i % mountainMaterials.length]
  );
  mountain.position.set(x, height / 2 - 0.4, z);
  mountain.rotation.y = angle * 0.7;
  mountain.castShadow = true;
  mountain.receiveShadow = true;
  scene.add(mountain);
  // Snow caps on taller peaks give the boundary a readable mountain silhouette.
  if (height > 18) {
    const capHeight = height * 0.25;
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(baseRadius * 0.34, capHeight, 7),
      snowMaterial
    );
    cap.position.set(x, height - capHeight * 0.43, z);
    cap.rotation.y = mountain.rotation.y;
    cap.castShadow = true;
    scene.add(cap);
  }
  // Smaller shoulders fill gaps between the tall peaks.
  const shoulder = new THREE.Mesh(
    new THREE.ConeGeometry(baseRadius * 0.82, height * 0.67, 7),
    mountainMaterials[(i + 1) % mountainMaterials.length]
  );
  shoulder.position.set(x + Math.cos(angle + 0.32) * 6.2, height * 0.31, z + Math.sin(angle + 0.32) * 6.2);
  shoulder.rotation.y = angle;
  shoulder.castShadow = true;
  scene.add(shoulder);
}

// Decorative signboards.
const sign = addBox(0, 1.65, 1.6, 3.0, 1.1, 0.18, materials.barkLight, false);
const signCanvas = document.createElement('canvas'); signCanvas.width = 512; signCanvas.height = 192;
const ctx = signCanvas.getContext('2d');
ctx.fillStyle = '#38291d'; ctx.fillRect(0, 0, 512, 192);
ctx.fillStyle = '#c9ff8a'; ctx.font = 'bold 42px Arial'; ctx.textAlign = 'center'; ctx.fillText('THE WILD IS YOURS', 256, 78);
ctx.fillStyle = '#ffffff'; ctx.font = '26px Arial'; ctx.fillText('PUSH  •  CLIMB  •  EXPLORE', 256, 135);
const signTexture = new THREE.CanvasTexture(signCanvas);
const signFace = new THREE.Mesh(new THREE.PlaneGeometry(2.75, 0.93), new THREE.MeshBasicMaterial({ map: signTexture }));
signFace.position.set(0, 1.65, 1.49); scene.add(signFace);

// Collectible crystals and throwable toys.
function makeCrystal(x, y, z, colorMaterial) {
  const group = new THREE.Group(); group.position.set(x, y, z); scene.add(group);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), colorMaterial);
  gem.rotation.z = 0.2; gem.castShadow = true; group.add(gem);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 6, 28), new THREE.MeshBasicMaterial({ color: colorMaterial.color, transparent: true, opacity: 0.7 }));
  halo.rotation.x = Math.PI / 2; group.add(halo);
  group.userData = { kind: 'crystal', baseY: y, phase: Math.random() * 6, collected: false };
  collectibles.push(group);
  return group;
}
const crystalColors = [materials.gold, materials.pink, materials.cyan];
[
  [-5, 2.0, -3], [5, 2.5, -5], [-10, 4.0, -9], [10.5, 4.1, -11],
  [0, 5.5, -17], [-2.5, 2.0, -34], [2.4, 2.4, -36], [14, 1.6, -20]
].forEach((p, i) => makeCrystal(p[0], p[1], p[2], crystalColors[i % 3]));

function makeToy(x, y, z, kind = 'orb') {
  let mesh;
  if (kind === 'pinecone') {
    mesh = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.48, 8), materials.orange);
    mesh.rotation.x = Math.PI;
  } else if (kind === 'cube') {
    mesh = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), materials.violet);
  } else {
    mesh = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), materials.cyan);
  }
  mesh.position.set(x, y, z); mesh.castShadow = true; scene.add(mesh);
  mesh.userData = { kind: 'toy', held: false, velocity: new THREE.Vector3(), home: mesh.position.clone() };
  pickups.push(mesh);
  return mesh;
}
makeToy(-1.3, 1.1, -2.0, 'orb');
makeToy(1.35, 1.1, -2.3, 'pinecone');
makeToy(3.0, 1.2, -6.0, 'cube');
makeToy(-8.5, 3.2, -7.0, 'orb');

// Player rig — camera and controllers move with the rig. The avatar has no collider.
const rig = new THREE.Group();
rig.position.set(0, 0, 5);
scene.add(rig);
rig.add(camera);
camera.position.set(0, 1.62, 0);

const avatar = new THREE.Group();
rig.add(avatar);
function makeBodySphere(parent, x, y, z, sx, sy, sz, material) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), material);
  mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);
  return mesh;
}
const torso = makeBodySphere(avatar, 0, 1.02, 0.02, 0.37, 0.43, 0.3, materials.fur);
const head = new THREE.Group(); avatar.add(head);
makeBodySphere(head, 0, 0, -0.015, 0.29, 0.3, 0.27, materials.fur);
makeBodySphere(head, 0, -0.13, -0.245, 0.19, 0.12, 0.08, materials.muzzle);
for (const side of [-1, 1]) {
  makeBodySphere(head, side * 0.115, 0.05, -0.238, 0.057, 0.065, 0.035, materials.eye);
  makeBodySphere(head, side * 0.115, 0.05, -0.272, 0.026, 0.04, 0.018, materials.pupil);
  makeBodySphere(avatar, side * 0.34, 1.08, 0.02, 0.14, 0.17, 0.15, materials.fur);
}
function limb(parent, radius = 0.11) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.82, radius, 1, 10), materials.fur);
  mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function setLimb(mesh, from, to) {
  const direction = tmpC.subVectors(to, from);
  const length = Math.max(0.05, direction.length());
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.scale.set(1, length, 1);
  mesh.quaternion.setFromUnitVectors(Y_AXIS, direction.normalize());
}
const armUpper = [limb(avatar, 0.135), limb(avatar, 0.135)];
const armLower = [limb(avatar, 0.105), limb(avatar, 0.105)];
// No legs: this is a hand-locomotion gorilla avatar, not a running biped.
const handVisuals = [];
for (let i = 0; i < 2; i++) {
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 10), materials.fur);
  hand.castShadow = true; avatar.add(hand); handVisuals.push(hand);
}

const controllers = [renderer.xr.getController(0), renderer.xr.getController(1)];
rig.add(controllers[0], controllers[1]);
const handStates = controllers.map(() => ({ previous: null, previousLocal: null, velocity: new THREE.Vector3(), touching: false, stickTimer: 0, held: null, squeeze: false }));
const playerVelocity = new THREE.Vector3();
const pushDelta = new THREE.Vector3();
const keyState = Object.create(null);
let started = false, paused = false, yaw = 0, pitch = 0;
let crystalsFound = 0;
let audioOn = true;
let audioContext = null;

function playTone(frequency = 540, duration = 0.09, type = 'sine', volume = 0.035) {
  if (!audioOn) return;
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
    gain.gain.setValueAtTime(volume, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
    oscillator.connect(gain); gain.connect(audioContext.destination);
    oscillator.start(); oscillator.stop(audioContext.currentTime + duration);
  } catch (error) { /* Audio is optional; gameplay still works. */ }
}

function worldPosition(object) {
  scene.updateMatrixWorld(true);
  return object.getWorldPosition(new THREE.Vector3());
}
function desktopHandWorld(index) {
  camera.updateMatrixWorld(true);
  const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
  const origin = camera.getWorldPosition(new THREE.Vector3());
  const side = index === 0 ? -1 : 1;
  return origin.addScaledVector(direction, 0.58).add(new THREE.Vector3(side * 0.23, -0.22, 0));
}

// Return the closest point/normal for a hand sphere against static world geometry.
function closestSurface(point) {
  let best = null;
  let bestAbs = Infinity;
  for (const collider of colliders) {
    let surfacePoint, normal, signedDistance;
    if (collider.type === 'box') {
      const box = collider.box;
      surfacePoint = box.clampPoint(point, new THREE.Vector3());
      const delta = point.clone().sub(surfacePoint);
      if (delta.lengthSq() > 1e-10) {
        signedDistance = delta.length();
        normal = delta.normalize();
      } else {
        // If the hand is inside a box, select its nearest face and push outward.
        const faces = [
          { d: point.x - box.min.x, n: new THREE.Vector3(-1, 0, 0), p: new THREE.Vector3(box.min.x, point.y, point.z) },
          { d: box.max.x - point.x, n: new THREE.Vector3(1, 0, 0), p: new THREE.Vector3(box.max.x, point.y, point.z) },
          { d: point.y - box.min.y, n: new THREE.Vector3(0, -1, 0), p: new THREE.Vector3(point.x, box.min.y, point.z) },
          { d: box.max.y - point.y, n: new THREE.Vector3(0, 1, 0), p: new THREE.Vector3(point.x, box.max.y, point.z) },
          { d: point.z - box.min.z, n: new THREE.Vector3(0, 0, -1), p: new THREE.Vector3(point.x, point.y, box.min.z) },
          { d: box.max.z - point.z, n: new THREE.Vector3(0, 0, 1), p: new THREE.Vector3(point.x, point.y, box.max.z) }
        ];
        faces.sort((a, b) => a.d - b.d);
        surfacePoint = faces[0].p; normal = faces[0].n; signedDistance = -faces[0].d;
      }
    } else if (collider.type === 'sphere') {
      const delta = point.clone().sub(collider.center);
      const length = Math.max(0.0001, delta.length());
      normal = delta.multiplyScalar(1 / length);
      surfacePoint = collider.center.clone().addScaledVector(normal, collider.radius);
      signedDistance = length - collider.radius;
    } else {
      const dx = point.x - collider.x, dz = point.z - collider.z;
      const radialLength = Math.max(0.0001, Math.hypot(dx, dz));
      const sideNormal = new THREE.Vector3(dx / radialLength, 0, dz / radialLength);
      const sidePoint = new THREE.Vector3(collider.x + sideNormal.x * collider.radius, THREE.MathUtils.clamp(point.y, collider.yMin, collider.yMax), collider.z + sideNormal.z * collider.radius);
      const sideDelta = point.clone().sub(sidePoint);
      const topPoint = new THREE.Vector3(point.x, collider.yMax, point.z);
      const bottomPoint = new THREE.Vector3(point.x, collider.yMin, point.z);
      const candidates = [
        { p: sidePoint, n: sideNormal, d: radialLength - collider.radius },
        { p: topPoint, n: new THREE.Vector3(0, 1, 0), d: point.y - collider.yMax },
        { p: bottomPoint, n: new THREE.Vector3(0, -1, 0), d: collider.yMin - point.y }
      ];
      candidates.sort((a, b) => Math.abs(a.d) - Math.abs(b.d));
      surfacePoint = candidates[0].p; normal = candidates[0].n; signedDistance = candidates[0].d;
      if (Math.abs(sideDelta.y) > 0.001 && radialLength > collider.radius) signedDistance = sideDelta.length();
    }
    const absDistance = Math.abs(signedDistance);
    if (absDistance < bestAbs) {
      bestAbs = absDistance;
      best = { point: surfacePoint, normal, distance: signedDistance };
    }
  }
  return best && bestAbs <= HAND_RADIUS + 0.07 ? best : null;
}

function controllerWorld(controller) {
  scene.updateMatrixWorld(true);
  return controller.getWorldPosition(new THREE.Vector3());
}
function updateCounter() {
  $('counter').textContent = `CRYSTALS ${crystalsFound}/${collectibles.length}`;
}
function collectCrystal(crystal) {
  if (crystal.userData.collected) return;
  crystal.userData.collected = true;
  scene.remove(crystal);
  crystalsFound++;
  updateCounter();
  playTone(680 + crystalsFound * 65, 0.18, 'triangle', 0.055);
  $('toast').textContent = 'CRYSTAL FOUND!';
  $('toast').classList.add('show');
  window.setTimeout(() => $('toast').classList.remove('show'), 950);
}
function findNearestPickup(position, maxDistance = 0.72) {
  let result = null, best = maxDistance;
  for (const object of pickups) {
    if (object.userData.held) continue;
    const distance = object.position.distanceTo(position);
    if (distance < best) { best = distance; result = object; }
  }
  return result;
}
function grab(index) {
  if (!renderer.xr.isPresenting) {
    const position = desktopHandWorld(index);
    const crystal = collectibles.find(item => !item.userData.collected && item.position.distanceTo(position) < 0.75);
    if (crystal) { collectCrystal(crystal); return; }
    const object = findNearestPickup(position, 1.0);
    if (object) {
      if (handStates[index].held) release(index);
      object.userData.held = true; handStates[index].held = object;
    }
    return;
  }
  const position = controllerWorld(controllers[index]);
  const crystal = collectibles.find(item => !item.userData.collected && item.position.distanceTo(position) < 0.72);
  if (crystal) { collectCrystal(crystal); return; }
  const object = findNearestPickup(position);
  if (object) { object.userData.held = true; handStates[index].held = object; playTone(330, 0.07, 'square', 0.025); }
}
function release(index) {
  const state = handStates[index];
  if (!state.held) return;
  const object = state.held;
  object.userData.held = false;
  object.userData.velocity.copy(state.velocity).multiplyScalar(0.85);
  if (object.userData.velocity.length() > 10) object.userData.velocity.setLength(10);
  state.held = null;
  playTone(250, 0.06, 'triangle', 0.025);
}

controllers.forEach((controller, index) => {
  controller.addEventListener('connected', event => { controller.userData.input = event.data; });
  controller.addEventListener('disconnected', () => { handStates[index].touching = false; handStates[index].previous = null; });
  controller.addEventListener('selectstart', () => {
    if (handStates[index].held) release(index);
    else grab(index);
  });
  controller.addEventListener('squeezestart', () => { handStates[index].squeeze = true; });
  controller.addEventListener('squeezeend', () => { handStates[index].squeeze = false; release(index); });
});

function updateHandLocomotion(dt) {
  pushDelta.set(0, 0, 0);
  let touching = false;
  let supported = false;
  const isVR = renderer.xr.isPresenting;
  if (!isVR) rig.rotation.y = yaw;

  for (let i = 0; i < controllers.length; i++) {
    const state = handStates[i];
    const controller = controllers[i];
    const position = isVR ? controllerWorld(controller) : desktopHandWorld(i);

    if (!isVR) {
      if (state.previous) state.velocity.copy(position).sub(state.previous).multiplyScalar(1 / Math.max(dt, 0.001));
      else state.velocity.set(0, 0, 0);
      state.previous = position.clone();
      if (state.held) {
        state.held.position.copy(position).add(new THREE.Vector3(0, -0.035, 0));
        state.held.userData.velocity.set(0, 0, 0);
      }
      handVisuals[i].position.copy(rig.worldToLocal(position.clone())).applyAxisAngle(Y_AXIS, -avatar.rotation.y);
      continue;
    }

    const localPose = controller.position.clone();
    if (state.previous) {
      const handDelta = position.clone().sub(state.previous);
      state.velocity.copy(handDelta).multiplyScalar(1 / Math.max(dt, 0.001));
      const surface = closestSurface(position);
      const localDelta = state.previousLocal ? localPose.clone().sub(state.previousLocal) : new THREE.Vector3();
      const worldTrackedDelta = localDelta.applyQuaternion(rig.getWorldQuaternion(new THREE.Quaternion()));
      const movingAwayFromSurface = Boolean(surface && worldTrackedDelta.dot(surface.normal) > 0.035);

      // Contact refreshes a 0.20 second adhesion window. If the hand slips off,
      // the window briefly keeps the palm planted so wall climbs don't instantly fail.
      if (surface && !movingAwayFromSurface) state.stickTimer = STICK_DURATION;
      else state.stickTimer = Math.max(0, state.stickTimer - dt);

      if (state.stickTimer > 0 && (surface || state.touching)) {
        touching = true;
        if (surface && surface.normal.y > 0.45) supported = true;
        pushDelta.sub(handDelta);
        state.touching = true;
      } else {
        state.touching = false;
      }
    } else {
      state.velocity.set(0, 0, 0);
      const surface = closestSurface(position);
      state.touching = Boolean(surface);
      if (surface) state.stickTimer = STICK_DURATION;
    }

    state.previousLocal = localPose;
    if (state.held) {
      state.held.position.copy(position).add(new THREE.Vector3(0, -0.035, 0));
      state.held.userData.velocity.set(0, 0, 0);
    }
    handVisuals[i].position.copy(rig.worldToLocal(position.clone())).applyAxisAngle(Y_AXIS, -avatar.rotation.y);

    // Touching a collectible with a VR palm collects it without needing a button.
    const touchedCrystal = collectibles.find(item => !item.userData.collected && item.position.distanceTo(position) < 0.28);
    if (touchedCrystal) collectCrystal(touchedCrystal);
  }

  // Desktop testing fallback. VR locomotion itself is entirely hand-driven.
  if (!isVR) {
    rig.rotation.y = yaw;
    camera.position.set(0, 1.62, 0);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(pitch, 0, 0);
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    if (keyState.KeyW || keyState.ArrowUp) playerVelocity.addScaledVector(forward, 14 * dt);
    if (keyState.KeyS || keyState.ArrowDown) playerVelocity.addScaledVector(forward, -14 * dt);
    if (keyState.KeyA || keyState.ArrowLeft) playerVelocity.addScaledVector(right, -14 * dt);
    if (keyState.KeyD || keyState.ArrowRight) playerVelocity.addScaledVector(right, 14 * dt);
    if (keyState.Space && rig.position.y <= 0.001) playerVelocity.y = 4.8;
    if (keyState.KeyE && !keyState._eLatch) {
      if (handStates[1].held) release(1); else grab(1);
      keyState._eLatch = true;
    }
    if (!keyState.KeyE) keyState._eLatch = false;
    if (keyState.KeyQ && !keyState._qLatch) { release(1); keyState._qLatch = true; }
    if (!keyState.KeyQ) keyState._qLatch = false;
    touching = false;
  }

  if (isVR) {
    if (pushDelta.length() > 0.32) pushDelta.setLength(0.32);
    if (touching) {
      rig.position.add(pushDelta);
      playerVelocity.copy(pushDelta).multiplyScalar(1 / Math.max(dt, 0.001));
      if (supported && playerVelocity.y < 0) playerVelocity.y = 0;
    } else {
      playerVelocity.y -= GRAVITY * dt;
      rig.position.addScaledVector(playerVelocity, dt);
      playerVelocity.multiplyScalar(Math.pow(0.992, dt * 60));
    }
  } else {
    playerVelocity.y -= GRAVITY * dt;
    rig.position.addScaledVector(playerVelocity, dt);
    playerVelocity.x *= Math.pow(0.90, dt * 60);
    playerVelocity.z *= Math.pow(0.90, dt * 60);
  }

  // Ground friction kills the unwanted ice-like drift while preserving short hand-run bursts.
  if (rig.position.y <= 0.002) {
    rig.position.y = 0;
    if (playerVelocity.y < 0) playerVelocity.y = 0;
    const groundDrag = Math.exp(-15.5 * dt);
    playerVelocity.x *= groundDrag;
    playerVelocity.z *= groundDrag;
    if (Math.abs(playerVelocity.x) < 0.045) playerVelocity.x = 0;
    if (Math.abs(playerVelocity.z) < 0.045) playerVelocity.z = 0;
  }

  // Circular map boundary: the player cannot pass through the mountain ring.
  const radialDistance = Math.hypot(rig.position.x, rig.position.z);
  if (radialDistance > MAP_RADIUS) {
    const nx = rig.position.x / radialDistance;
    const nz = rig.position.z / radialDistance;
    rig.position.x = nx * MAP_RADIUS;
    rig.position.z = nz * MAP_RADIUS;
    const outwardSpeed = playerVelocity.x * nx + playerVelocity.z * nz;
    if (outwardSpeed > 0) {
      playerVelocity.x -= nx * outwardSpeed;
      playerVelocity.z -= nz * outwardSpeed;
    }
  }

  if (rig.position.y < 0) { rig.position.y = 0; if (playerVelocity.y < 0) playerVelocity.y = 0; }
  if (isVR) {
    rig.updateMatrixWorld(true);
    controllers.forEach((controller, i) => { handStates[i].previous = controllerWorld(controller); });
  }
  const horizontalSpeed = Math.hypot(playerVelocity.x, playerVelocity.z);
  $('speed').textContent = `${horizontalSpeed.toFixed(1)} m/s`;
  return horizontalSpeed;
}

function updateAvatar(time, speed) {
  const isVR = renderer.xr.isPresenting;
  const activeCamera = isVR ? renderer.xr.getCamera(camera) : camera;
  rig.updateMatrixWorld(true);
  activeCamera.updateMatrixWorld(true);

  // Turn the full body with the headset, then let the head follow pitch and roll.
  const cameraWorldQuaternion = activeCamera.getWorldQuaternion(new THREE.Quaternion());
  const rigWorldQuaternion = rig.getWorldQuaternion(new THREE.Quaternion());
  const cameraLocalQuaternion = rigWorldQuaternion.invert().multiply(cameraWorldQuaternion);
  const cameraEuler = new THREE.Euler().setFromQuaternion(cameraLocalQuaternion, 'YXZ');
  avatar.rotation.y = cameraEuler.y;
  head.rotation.set(cameraEuler.x, 0, cameraEuler.z, 'YXZ');

  // Move the visual head with the real headset pose instead of leaving it fixed on the torso.
  const cameraWorldPosition = activeCamera.getWorldPosition(new THREE.Vector3());
  const cameraRigLocal = rig.worldToLocal(cameraWorldPosition.clone());
  // Let the torso follow a little of the player's real head lean/crouch.
  avatar.position.set(cameraRigLocal.x * 0.55, (cameraRigLocal.y - 1.62) * 0.45, cameraRigLocal.z * 0.55);
  const headLocal = cameraRigLocal.clone().sub(avatar.position);
  headLocal.add(new THREE.Vector3(0, -0.18, -0.015));
  headLocal.applyAxisAngle(Y_AXIS, -avatar.rotation.y);
  head.position.copy(headLocal);

  const shoulderL = new THREE.Vector3(-0.25, 1.17, 0.015);
  const shoulderR = new THREE.Vector3(0.25, 1.17, 0.015);
  for (let i = 0; i < 2; i++) {
    const worldHand = isVR ? controllerWorld(controllers[i]) : desktopHandWorld(i);
    const hand = rig.worldToLocal(worldHand.clone()).sub(avatar.position).applyAxisAngle(Y_AXIS, -avatar.rotation.y);
    handVisuals[i].position.copy(hand);
    const shoulder = i === 0 ? shoulderL : shoulderR;
    const elbow = shoulder.clone().lerp(hand, 0.53);
    elbow.x += i === 0 ? -0.10 : 0.10;
    elbow.z += 0.05;
    setLimb(armUpper[i], shoulder, elbow);
    setLimb(armLower[i], elbow, hand);
  }

  // Slight body lean follows momentum; there are deliberately no legs/feet to animate.
  torso.rotation.x = THREE.MathUtils.clamp(cameraEuler.x * 0.16 - playerVelocity.y * 0.025, -0.28, 0.28);
  torso.rotation.z = THREE.MathUtils.clamp(-cameraEuler.z * 0.18 - playerVelocity.x * 0.018, -0.20, 0.20);
}

function updateObjects(dt, time) {
  for (const crystal of collectibles) {
    if (crystal.userData.collected) continue;
    crystal.rotation.y += dt * 0.9;
    crystal.position.y = crystal.userData.baseY + Math.sin(time * 2 + crystal.userData.phase) * 0.12;
  }
  for (const object of pickups) {
    if (object.userData.held) continue;
    object.userData.velocity.y -= 7.5 * dt;
    object.position.addScaledVector(object.userData.velocity, dt);
    if (object.position.y < object.userData.home.y) {
      object.position.y = object.userData.home.y;
      if (object.userData.velocity.y < -1.0) playTone(120, 0.035, 'sine', 0.008);
      object.userData.velocity.y *= -0.22;
      object.userData.velocity.x *= 0.86;
      object.userData.velocity.z *= 0.86;
      if (Math.abs(object.userData.velocity.y) < 0.35) object.userData.velocity.y = 0;
    }
    object.rotation.x += object.userData.velocity.z * dt;
    object.rotation.z -= object.userData.velocity.x * dt;
    object.userData.velocity.multiplyScalar(Math.pow(0.985, dt * 60));
  }
  water.material.opacity = 0.66 + Math.sin(time * 2.2) * 0.06;
}


function setRunning(value) {
  started = value; paused = false;
  document.body.classList.toggle('in-game', value);
  $('menu').classList.toggle('visible', !value);
  $('pause').textContent = 'PAUSE';
}
function pauseGame() {
  if (!started) return;
  paused = !paused;
  $('menu').classList.toggle('visible', paused);
  $('menuTitle').textContent = paused ? 'PAUSED' : 'PRIMAL RUSH';
  $('menuText').textContent = paused ? 'Take a breather. The forest will be here.' : 'Move with your hands. Climb anything you can reach. Explore the forest.';
  $('play').textContent = paused ? 'RESUME' : 'ENTER FOREST';
  $('pause').textContent = paused ? 'RESUME' : 'PAUSE';
}

addEventListener('keydown', event => {
  keyState[event.code] = true;
  if (event.code === 'Escape' && started) pauseGame();
});
addEventListener('keyup', event => { keyState[event.code] = false; });
let mouseLocked = false;
renderer.domElement.addEventListener('click', () => {
  if (started && !renderer.xr.isPresenting && document.pointerLockElement !== renderer.domElement) renderer.domElement.requestPointerLock?.();
});
addEventListener('pointerlockchange', () => { mouseLocked = document.pointerLockElement === renderer.domElement; });
addEventListener('mousemove', event => {
  if (!mouseLocked || renderer.xr.isPresenting) return;
  yaw -= event.movementX * 0.0022;
  pitch -= event.movementY * 0.0018;
  pitch = THREE.MathUtils.clamp(pitch, -1.25, 1.25);
});

$('play').addEventListener('click', () => {
  if (paused) { paused = false; $('menu').classList.remove('visible'); $('pause').textContent = 'PAUSE'; return; }
  setRunning(true);
  $('status').textContent = 'Desktop · WASD move · mouse look · Space jump · E grab · Q release';
  playTone(500, 0.12, 'triangle');
});
$('vr').addEventListener('click', async () => {
  try {
    if (!navigator.xr) throw new Error('WebXR is unavailable in this browser.');
    const supported = await navigator.xr.isSessionSupported('immersive-vr');
    if (!supported) throw new Error('VR is not supported here. Open this HTTPS page in your Quest browser.');
    camera.position.set(0, 0, 0);
    camera.rotation.set(0, 0, 0);
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
    await renderer.xr.setSession(session);
    setRunning(true);
    $('status').textContent = 'VR connected · touch surfaces to push · trigger to grab · squeeze to release';
    session.addEventListener('end', () => {
      camera.position.set(0, 1.62, 0);
      setRunning(false);
      $('status').textContent = 'Desktop mode · WASD move · mouse look';
    });
  } catch (error) {
    if (!renderer.xr.isPresenting) camera.position.set(0, 1.62, 0);
    $('status').textContent = error.message;
    $('menuText').textContent = error.message;
  }
});
$('pause').addEventListener('click', pauseGame);
$('sound').addEventListener('click', () => {
  audioOn = !audioOn;
  $('sound').textContent = audioOn ? 'SOUND ON' : 'SOUND OFF';
  if (audioOn) playTone(520, 0.08);
});
$('reset').addEventListener('click', () => {
  rig.position.set(0, 0, 5); playerVelocity.set(0, 0, 0); yaw = 0; pitch = 0;
  handStates.forEach(state => { state.previous = null; state.previousLocal = null; state.touching = false; state.stickTimer = 0; state.velocity.set(0, 0, 0); });
  $('toast').textContent = 'BACK AT THE FOREST ENTRANCE'; $('toast').classList.add('show');
  window.setTimeout(() => $('toast').classList.remove('show'), 1100);
});

let previousTime = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - previousTime) / 1000, 0.035);
  previousTime = now;
  const time = now / 1000;
  if (started && !paused) {
    const speed = updateHandLocomotion(dt);
    updateAvatar(time, speed);
    updateObjects(dt, time);
  }
  renderer.render(scene, camera);
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
updateCounter();
$('status').textContent = 'Desktop · WASD move · click to look · Space jump · E grab / Q release';
