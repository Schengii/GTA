import * as THREE from 'three';

export const HORIZON_COLOR = 0xcfe3ee;

/** Himmelskuppel mit Farbverlauf, folgt der Kamera. */
export function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x3f82cc) },
      mid: { value: new THREE.Color(0x8fc0e6) },
      horizon: { value: new THREE.Color(HORIZON_COLOR) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 c = mix(horizon, mid, smoothstep(0.0, 0.18, h));
        c = mix(c, top, smoothstep(0.15, 0.75, h));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), mat);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

/** Flache Low-Poly-Wolken, die langsam ziehen und um den Spieler herum wiederholt werden. */
export class Clouds {
  readonly group = new THREE.Group();
  private items: { m: THREE.Group; bx: number; bz: number }[] = [];
  private t = 0;
  private static SPAN = 1000;

  constructor(count = 16) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: 0.92 });
    const geo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < count; i++) {
      const c = new THREE.Group();
      const parts = 3 + Math.floor(Math.random() * 3);
      for (let p = 0; p < parts; p++) {
        const b = new THREE.Mesh(geo, mat);
        b.scale.set(30 + Math.random() * 40, 7 + Math.random() * 6, 20 + Math.random() * 25);
        b.position.set((p - parts / 2) * 28 + Math.random() * 10, Math.random() * 5, (Math.random() - 0.5) * 18);
        c.add(b);
      }
      c.position.y = 150 + Math.random() * 40;
      this.group.add(c);
      this.items.push({ m: c, bx: Math.random() * Clouds.SPAN, bz: Math.random() * Clouds.SPAN });
    }
  }

  update(dt: number, px: number, pz: number) {
    this.t += dt;
    const S = Clouds.SPAN;
    for (const it of this.items) {
      const x = it.bx + this.t * 2.5;
      it.m.position.x = px + ((((x - px) % S) + S) % S) - S / 2;
      it.m.position.z = pz + ((((it.bz - pz) % S) + S) % S) - S / 2;
    }
  }
}
