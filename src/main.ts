import * as THREE from 'three';
import { ChunkManager } from './world/chunkManager';
import { BLOCK, ROAD, groundHeight } from './world/city';
import { Vehicle, VEHICLE_SPECS, collideVehicles } from './vehicles/vehicle';
import { createHuman } from './npc/human';
import { PedestrianManager } from './npc/pedestrians';
import { TrafficManager } from './traffic/trafficManager';
import { patchAsphaltMaterial } from './render/materials';
import { signalState } from './traffic/signals';
import { Clouds, HORIZON_COLOR, createSky } from './render/sky';

// Start mitten auf einer Kreuzung
const START_X = BLOCK + ROAD / 2;
const START_Z = BLOCK + ROAD / 2;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(HORIZON_COLOR);
scene.fog = new THREE.Fog(HORIZON_COLOR, 130, 340);

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 450);

const sky = createSky();
const clouds = new Clouds();
scene.add(sky, clouds.group);

scene.add(new THREE.HemisphereLight(0xdcecff, 0x5d5a50, 0.9));
const sun = new THREE.DirectionalLight(0xfff1dc, 1.6);
sun.position.set(40, 60, 20);
sun.castShadow = true;
sun.shadow.camera.left = sun.shadow.camera.bottom = -55;
sun.shadow.camera.right = sun.shadow.camera.top = 55;
sun.shadow.camera.far = 220;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

// Asphalt-Boden, folgt dem Spieler
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(1200, 1200),
  patchAsphaltMaterial(new THREE.MeshLambertMaterial({ color: 0x3a3d42 })),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Stadt (Chunk-Streaming)
const city = new ChunkManager(scene, 1);
city.update(START_X, START_Z, 9);

// Spielfigur (Low-Poly)
const playerHuman = createHuman({ shirt: 0xd9531e, pants: 0x223355, skin: 0xf0c8a0, scale: 1.1 });
const player = playerHuman.group;
player.position.set(START_X, 0, START_Z);
scene.add(player);

// Fahrzeuge: drei Parkplätze an der Straße vor dem Start
const vehicles: Vehicle[] = [
  new Vehicle(VEHICLE_SPECS.sport, START_X - 3.5, START_Z + 16, 0),
  new Vehicle(VEHICLE_SPECS.sedan, START_X + 3.5, START_Z + 30, Math.PI),
  new Vehicle(VEHICLE_SPECS.van, START_X - 3.5, START_Z + 44, 0),
];
for (const v of vehicles) scene.add(v.group);
let driving: Vehicle | null = null;

// Leben in der Stadt: KI-Verkehr und Fußgänger
const traffic = new TrafficManager(scene, vehicles, 14);
const pedestrians = new PedestrianManager(scene, 40);

// HUD
const speedEl = document.getElementById('speed')!;
const hintEl = document.getElementById('hint')!;

// Eingabe
const keys = new Set<string>();
const pressed = new Set<string>();
addEventListener('keydown', (e) => {
  if (!keys.has(e.code)) pressed.add(e.code);
  keys.add(e.code);
  if (e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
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
const up = new THREE.Vector3(0, 1, 0);
const clock = new THREE.Clock();
const ENTER_RANGE = 4;

function nearestVehicle(): Vehicle | null {
  let best: Vehicle | null = null;
  let bestD = ENTER_RANGE;
  for (const v of vehicles) {
    if (v.speed > 8) continue; // fahrende Autos lassen sich nicht entern
    const d = Math.hypot(v.x - player.position.x, v.z - player.position.z);
    if (d < bestD) { best = v; bestD = d; }
  }
  return best;
}

function angleDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function updateOnFoot(dt: number) {
  dir.set(0, 0, 0);
  if (keys.has('KeyW')) dir.z -= 1;
  if (keys.has('KeyS')) dir.z += 1;
  if (keys.has('KeyA')) dir.x -= 1;
  if (keys.has('KeyD')) dir.x += 1;
  if (dir.lengthSq() > 0) {
    dir.normalize().applyAxisAngle(up, yaw);
    const speed = keys.has('ShiftLeft') ? 9 : 4.5;
    player.position.addScaledVector(dir, speed * dt);
    const target = Math.atan2(dir.x, dir.z);
    player.rotation.y += angleDelta(player.rotation.y, target) * Math.min(1, dt * 12);
    playerHuman.animate(keys.has('ShiftLeft') ? 9 : 4.5, dt);
  } else {
    playerHuman.animate(0, dt);
  }
  vy -= 25 * dt;
  player.position.y += vy * dt;
  city.resolveCollisions(player.position, 0.45);
  for (const v of vehicles) { // Fahrzeuge sind solide
    const dx = player.position.x - v.x, dz = player.position.z - v.z;
    const s = Math.sin(v.heading), c = Math.cos(v.heading);
    const lx = dx * c - dz * s, lz = dx * s + dz * c; // lokal: x = rechts/links, z = vorwärts
    const hw = v.spec.width / 2 + 0.45, hl = v.spec.length / 2 + 0.45;
    if (player.position.y < 1.6 && Math.abs(lx) < hw && Math.abs(lz) < hl) {
      const ox = hw - Math.abs(lx), oz = hl - Math.abs(lz);
      let px = 0, pz = 0;
      if (ox < oz) px = Math.sign(lx || 1) * ox; else pz = Math.sign(lz || 1) * oz;
      player.position.x += px * c + pz * s;
      player.position.z += -px * s + pz * c;
    }
  }
  const floor = groundHeight(player.position.x, player.position.z);
  if (player.position.y <= floor) { player.position.y = floor; vy = 0; if (keys.has('Space')) vy = 8; }

  const near = nearestVehicle();
  hintEl.textContent = near ? `F: ${near.spec.name} einsteigen` : '';
  if (near && pressed.has('KeyF')) {
    driving = near;
    traffic.release(near); // übernommenes KI-Auto
    player.visible = false;
    dragging = false;
  }
}

function updateDriving(dt: number, v: Vehicle) {
  const throttle = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  const steer = (keys.has('KeyA') ? 1 : 0) - (keys.has('KeyD') ? 1 : 0);
  v.update(dt, { throttle, steer, handbrake: keys.has('Space') }, city);
  player.position.set(v.x, 0, v.z);

  hintEl.textContent = v.speed < 6 ? 'F: aussteigen' : '';
  if (pressed.has('KeyF') && v.speed < 6) {
    const s = Math.sin(v.heading), c = Math.cos(v.heading);
    player.position.set(v.x + c * (v.spec.width / 2 + 1), 0, v.z - s * (v.spec.width / 2 + 1));
    player.rotation.y = v.heading;
    player.visible = true;
    driving = null;
  }
}

function updateCamera(dt: number) {
  if (driving) {
    if (!dragging) {
      // Kamera schwenkt hinter das Fahrzeug
      yaw += angleDelta(yaw, driving.heading + Math.PI) * Math.min(1, dt * 3);
      pitch += (0.22 - pitch) * Math.min(1, dt * 3);
    }
    const dist = 9 + driving.speed * 0.08;
    const ty = 1.4;
    camera.position.set(
      driving.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      ty + Math.sin(pitch) * dist,
      driving.z + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    camera.lookAt(driving.x, ty, driving.z);
  } else {
    const dist = 7;
    camera.position.set(
      player.position.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      player.position.y + 1.5 + Math.sin(pitch) * dist,
      player.position.z + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    camera.lookAt(player.position.x, player.position.y + 1.5, player.position.z);
  }
}

function update(dt: number) {
  // Fahrzeuge ohne Fahrer rollen aus und kollidieren
  for (const v of vehicles) {
    if (v !== driving && !v.aiControlled && v.speed > 0.02) v.update(dt, { throttle: 0, steer: 0, handbrake: true }, city);
  }
  // KI-Autos bremsen für Fußgänger und für den Spieler zu Fuß
  const obstacles = pedestrians.positions();
  if (!driving) obstacles.push({ x: player.position.x, z: player.position.z });
  traffic.update(dt, player.position.x, player.position.z, city, obstacles);
  city.setSignalStates(signalState(traffic.time, 'x'), signalState(traffic.time, 'z'));
  pedestrians.update(dt, player.position.x, player.position.z, vehicles);
  // Verlassene, weit entfernte Fahrzeuge aufräumen
  for (let i = vehicles.length - 1; i >= 0; i--) {
    const v = vehicles[i];
    if (v.disposable && v !== driving && Math.hypot(v.x - player.position.x, v.z - player.position.z) > 350) {
      scene.remove(v.group);
      vehicles.splice(i, 1);
    }
  }
  if (driving) updateDriving(dt, driving); else updateOnFoot(dt);
  for (let i = 0; i < vehicles.length; i++) {
    for (let j = i + 1; j < vehicles.length; j++) collideVehicles(vehicles[i], vehicles[j]);
  }

  speedEl.textContent = driving ? `${Math.round(Math.abs(driving.forwardSpeed) * 3.6)} km/h` : '';
  city.update(player.position.x, player.position.z);
  ground.position.set(player.position.x, 0, player.position.z);
  sun.position.set(player.position.x + 40, 60, player.position.z + 20);
  sun.target.position.copy(player.position);
  sun.target.updateMatrixWorld();
  updateCamera(dt);
  sky.position.copy(camera.position);
  clouds.update(dt, camera.position.x, camera.position.z);
  pressed.clear();
}

if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__game = { player, vehicles, traffic, pedestrians, city, scene, renderer, step: update, getDriving: () => driving };
}

renderer.setAnimationLoop(() => {
  update(Math.min(clock.getDelta(), 0.05));
  renderer.render(scene, camera);
});
