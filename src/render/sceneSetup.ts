/** Grundausstattung der Szene: Lichter, Scheinwerfer mit Lichtkegel, ferner Boden und Wasserfläche (aus main.ts ausgelagert). */
import * as THREE from 'three';
import { makeWaterMaterial } from './materials';
import { SEA_LEVEL } from '../world/terrain';

export function createSceneBasics(scene: THREE.Scene) {
  const hemi = new THREE.HemisphereLight(0xdcecff, 0x7d7a6c, 0.9);
  /** Scheinwerfer des gefahrenen Autos (immer in der Szene, nachts hell, damit sich die Lichtanzahl der Shader nie ändert). */
  const headlight = new THREE.SpotLight(0xfff0d0, 0, 70, 0.55, 0.65, 1.2);
  scene.add(headlight, headlight.target);
  /** Sichtbarer Lichtkegel (additiv, zum Ende hin ausgeblendet), nur nachts am gefahrenen Auto. */
  const beamCone = (() => {
    const len = 26, g = new THREE.ConeGeometry(5.5, len, 18, 1, true);
    g.translate(0, -len / 2, 0); g.rotateX(-Math.PI / 2); // Spitze im Ursprung, Öffnung nach +z
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const k = 0.55 * (1 - pos.getZ(i) / len); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xfff0d0, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.visible = false; m.frustumCulled = false;
    return m;
  })();
  scene.add(beamCone);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.6);
  sun.position.set(40, 60, 20);
  sun.castShadow = true;
  sun.shadow.camera.left = sun.shadow.camera.bottom = -55;
  sun.shadow.camera.right = sun.shadow.camera.top = 55;
  sun.shadow.camera.far = 220;
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  // Ferner Boden unter allem (nur in nicht geladenen Bereichen sichtbar), folgt dem Spieler. Stadt: Asphalt je Chunk, Wildnis: Geländenetze.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ color: 0x3a3d42 }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // Meer und Flüsse: eine Wasserfläche auf Meereshöhe, folgt dem Spieler
  const water = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), makeWaterMaterial());
  water.rotation.x = -Math.PI / 2;
  water.position.y = SEA_LEVEL;
  water.renderOrder = 2;
  scene.add(water);
  /** Scheinwerfer und Lichtkegel nachts an das gefahrene Auto setzen (`car` null: aus). */
  function aimHeadlight(car: { x: number; z: number; heading: number; group: { position: { y: number } } } | null, night: number, rain: number) {
    if (!car || night <= 0.15) { headlight.intensity = 0; beamCone.visible = false; return; }
    const hs = Math.sin(car.heading), hc = Math.cos(car.heading), hy = car.group.position.y;
    headlight.position.set(car.x + hs * 1.8, hy + 0.9, car.z + hc * 1.8);
    headlight.target.position.set(car.x + hs * 24, hy - 0.2, car.z + hc * 24);
    headlight.intensity = 90 * night;
    beamCone.visible = true;
    beamCone.position.set(car.x + hs * 2.2, hy + 0.75, car.z + hc * 2.2);
    beamCone.rotation.set(0.04, car.heading, 0, 'YXZ');
    (beamCone.material as THREE.MeshBasicMaterial).opacity = 0.22 * night * (1 + rain);
  }
  return { hemi, headlight, beamCone, sun, ground, water, aimHeadlight };
}
