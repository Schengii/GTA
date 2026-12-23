/** Grundausstattung der Szene: Lichter, Scheinwerfer mit Lichtkegel, ferner Boden und Wasserfläche (aus main.ts ausgelagert). */
import * as THREE from 'three';
import { makeWaterMaterial } from './materials';
import { SEA_LEVEL } from '../world/terrain';

export function createSceneBasics(scene: THREE.Scene) {
  const hemi = new THREE.HemisphereLight(0xdcecff, 0x7d7a6c, 0.9);
  /**
   * Scheinwerfer des gefahrenen Autos: zwei Lichtquellen, je eine am linken und rechten Scheinwerfer. Beide bleiben immer in der Szene
   * (sonst dunkel), damit sich die Lichtanzahl der Shader nie ändert.
   */
  const headlights = [0, 1].map(() => { const l = new THREE.SpotLight(0xfff0d0, 0, 70, 0.5, 0.75, 1.2); scene.add(l, l.target); return l; });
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
  /** Scheinwerfer und Lichtkegel nachts an die heilen Leuchten des gefahrenen Autos setzen (`car` null: aus). */
  function aimHeadlight(car: { group: THREE.Object3D; headLamps(): { x: number; y: number; z: number }[] } | null, night: number, rain: number) {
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
