/** Grundausstattung der Szene: Lichter, Scheinwerfer mit Lichtkegel, ferner Boden und Wasserfläche (aus main.ts ausgelagert). */
import * as THREE from 'three';
import { makeWaterMaterial } from './materials';
import { SEA_LEVEL } from '../world/terrain';

/** Werte des Scheinwerferlichts. */
const LAMP = { color: 0xfff0d0, reach: 70, angle: 0.5, soft: 0.75, decay: 1.2 };

export function createSceneBasics(scene: THREE.Scene) {
  const hemi = new THREE.HemisphereLight(0xdcecff, 0x7d7a6c, 0.9);
  /**
   * Scheinwerfer des gefahrenen Autos: zwei Lichtquellen, je eine am linken und rechten Scheinwerfer. Beide bleiben immer in der Szene
   * (sonst dunkel), damit sich die Lichtanzahl der Shader nie ändert: Jedes Licht mehr oder weniger lässt Three.js alle beleuchteten
   * Shader neu übersetzen. Drinnen fährt niemand, dort sind sie deshalb die Raumlichter (`lightRoom`).
   */
  const headlights = [0, 1].map(() => { const l = new THREE.SpotLight(LAMP.color, 0, LAMP.reach, LAMP.angle, LAMP.soft, LAMP.decay); scene.add(l, l.target); return l; });
  /** Sichtbare Lichtkegel (additiv, an Rand und Ende weich ausgeblendet), nur nachts am gefahrenen Auto: ein Mesh mit zwei Exemplaren. */
  const beams = (() => {
    const len = 20, g = new THREE.CylinderGeometry(0.09, 2.7, len, 20, 6, true);
    g.translate(0, -len / 2, 0); g.rotateX(-Math.PI / 2); // Leuchte im Ursprung, Öffnung nach +z
    const mat = new THREE.ShaderMaterial({
      uniforms: { uGain: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        varying vec3 vN; varying vec3 vV; varying float vK;
        void main() {
          vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vN = normalMatrix * mat3(instanceMatrix) * normal; vV = -p.xyz; vK = position.z / 20.0;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */`
        uniform float uGain; varying vec3 vN; varying vec3 vV; varying float vK;
        void main() {
          float edge = abs(dot(normalize(vN), normalize(vV)));
          float a = uGain * edge * edge * pow(max(0.0, 1.0 - vK), 2.2);
          gl_FragColor = vec4(vec3(1.0, 0.92, 0.76) * a, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.InstancedMesh(g, mat, 2);
    m.count = 0; m.visible = false; m.frustumCulled = false;
    return m;
  })();
  scene.add(beams);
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
  const at = new THREE.Vector3(), to = new THREE.Vector3(), beamM = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), tilt = new THREE.Quaternion(), down = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.035);
  let indoors = false;
  /** Raumlichter: Ein Kegel mit dem Öffnungswinkel π leuchtet rundum, ist also ein Punktlicht. */
  function lightRoom(room: readonly THREE.PointLight[]) {
    indoors = true;
    headlights.forEach((light, i) => {
      const l = room[i];
      l.getWorldPosition(light.position); light.target.position.copy(light.position).setY(light.position.y - 1);
      light.color.copy(l.color); light.intensity = l.intensity; light.distance = l.distance; light.decay = l.decay;
      light.angle = Math.PI; light.penumbra = 0.01;
    });
  }
  /** Scheinwerfer und Lichtkegel nachts an die heilen Leuchten des gefahrenen Autos setzen (`car` null: aus), mit `room` als Raumlicht. */
  function aimHeadlight(car: { group: THREE.Object3D; headLamps(): { x: number; y: number; z: number }[] } | null, night: number, rain: number, room?: readonly THREE.PointLight[]) {
    if (room) { beams.visible = false; lightRoom(room); return; }
    if (indoors) { indoors = false; for (const l of headlights) { l.color.setHex(LAMP.color); l.distance = LAMP.reach; l.angle = LAMP.angle; l.penumbra = LAMP.soft; l.decay = LAMP.decay; } }
    const lamps = car && night > 0.15 ? car.headLamps() : [];
    beams.count = lamps.length; beams.visible = lamps.length > 0;
    headlights.forEach((light, i) => {
      const p = lamps[i];
      if (!car || !p) { light.intensity = 0; return; } // zerschlagene Scheinwerfer leuchten nicht mehr
      light.position.copy(at.set(p.x, p.y, p.z + 0.12).applyQuaternion(car.group.quaternion).add(car.group.position));
      light.target.position.copy(to.set(p.x * 1.9, p.y - 0.95, p.z + 22).applyQuaternion(car.group.quaternion).add(car.group.position)); // leicht nach außen: zwei Lichtfelder statt eines
      light.intensity = 70 * night * (p.x ? 1 : 1.3);
      beams.setMatrixAt(i, beamM.compose(at, tilt.copy(car.group.quaternion).multiply(down), one));
    });
    if (lamps.length) { beams.instanceMatrix.needsUpdate = true; (beams.material as THREE.ShaderMaterial).uniforms.uGain.value = 0.2 * night * (1 + rain); }
  }
  return { hemi, sun, ground, water, aimHeadlight };
}
