import * as THREE from 'three';
import { ChunkManager } from './world/chunkManager';
import { BLOCK, ROAD, groundHeight } from './world/city';

// Start mitten auf einer Kreuzung
const START_X = BLOCK + ROAD / 2;
const START_Z = BLOCK + ROAD / 2;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 120, 330);

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 450);

scene.add(new THREE.HemisphereLight(0xffffff, 0x556655, 0.8));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(40, 60, 20);
sun.castShadow = true;
sun.shadow.camera.left = sun.shadow.camera.bottom = -50;
sun.shadow.camera.right = sun.shadow.camera.top = 50;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun, sun.target);

// Asphalt-Boden, folgt dem Spieler
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(1200, 1200),
  new THREE.MeshLambertMaterial({ color: 0x3a3d42 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Stadt (Chunk-Streaming)
const city = new ChunkManager(scene, 1);
city.update(START_X, START_Z, 9);

// Spielfigur (Low-Poly)
const player = new THREE.Group();
const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.0, 0.4), new THREE.MeshLambertMaterial({ color: 0xd9531e }));
body.position.y = 1.1;
const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshLambertMaterial({ color: 0xf0c8a0 }));
head.position.y = 1.8;
const legs = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.35), new THREE.MeshLambertMaterial({ color: 0x223355 }));
legs.position.y = 0.3;
for (const m of [body, head, legs]) { m.castShadow = true; player.add(m); }
player.position.set(START_X, 0, START_Z);
scene.add(player);

// Eingabe
const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
let yaw = 0, pitch = 0.35, dragging = false;
addEventListener('mousedown', () => (dragging = true));
addEventListener('mouseup', () => (dragging = false));
addEventListener('mousemove', (e) => {
  if (!dragging) return;
  yaw -= e.movementX * 0.005;
  pitch = THREE.MathUtils.clamp(pitch + e.movementY * 0.005, -0.2, 1.3);
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

let vy = 0;
const dir = new THREE.Vector3();
const clock = new THREE.Clock();

function update(dt: number) {
  dir.set(0, 0, 0);
  if (keys.has('KeyW')) dir.z -= 1;
  if (keys.has('KeyS')) dir.z += 1;
  if (keys.has('KeyA')) dir.x -= 1;
  if (keys.has('KeyD')) dir.x += 1;
  if (dir.lengthSq() > 0) {
    dir.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const speed = keys.has('ShiftLeft') ? 9 : 4.5;
    player.position.addScaledVector(dir, speed * dt);
    const target = Math.atan2(dir.x, dir.z);
    let d = target - player.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    player.rotation.y += d * Math.min(1, dt * 12);
  }
  vy -= 25 * dt;
  player.position.y += vy * dt;
  city.resolveCollisions(player.position, 0.45);
  const floor = groundHeight(player.position.x, player.position.z);
  if (player.position.y <= floor) { player.position.y = floor; vy = 0; if (keys.has('Space')) vy = 8; }

  city.update(player.position.x, player.position.z);
  ground.position.set(player.position.x, 0, player.position.z);
  sun.position.set(player.position.x + 40, 60, player.position.z + 20);
  sun.target.position.copy(player.position);
  sun.target.updateMatrixWorld();

  const dist = 7;
  camera.position.set(
    player.position.x + Math.sin(yaw) * Math.cos(pitch) * dist,
    player.position.y + 1.5 + Math.sin(pitch) * dist,
    player.position.z + Math.cos(yaw) * Math.cos(pitch) * dist,
  );
  camera.lookAt(player.position.x, player.position.y + 1.5, player.position.z);
}

renderer.setAnimationLoop(() => {
  update(Math.min(clock.getDelta(), 0.05));
  renderer.render(scene, camera);
});
