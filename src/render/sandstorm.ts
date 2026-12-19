/** Sandsturm (nachgeladen): treibende Körner und Schwaden in einem Quader um die Kamera; Bewegung ganz im Shader. */
import * as THREE from 'three';

const GRAINS = 1500, CLOUDS = 70;
export class Sandstorm {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor() {
    const n = GRAINS + CLOUDS, seed = new Float32Array(n * 4), h = (i: number, k: number) => Math.abs((Math.sin(i * 78.233 + k * 37.719) * 43758.5453) % 1);
    for (let i = 0; i < n; i++) seed.set([h(i, 1), h(i, 2), h(i, 3), i < GRAINS ? h(i, 4) : -1 - h(i, 4)], i * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uInt: { value: 0 }, uLight: { value: new THREE.Color() } }, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime, uInt;
        varying vec2 vP; varying float vA; varying float vCloud;
        float wrap(float s, float c, float r) { return c - r + mod(s * 2.0 * r - c + r, 2.0 * r); }
        void main() {
          vec4 s = aSeed; vP = position.xy; vCloud = step(s.w, -0.5);
          float k = abs(s.w) - vCloud, r = mix(26.0, 48.0, vCloud), speed = mix(17.0 + 12.0 * k, 9.0 + 4.0 * k, vCloud);
          if (fract(k * 7.31) > uInt) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec3 p = vec3(wrap(s.x + uTime * speed / (2.0 * r), cameraPosition.x, r), 0.0, wrap(s.y + uTime * speed * 0.35 / (2.0 * r), cameraPosition.z, r));
          p.y = cameraPosition.y - 3.0 + s.z * mix(9.0, 8.0, vCloud) + sin(uTime * 1.7 + k * 40.0) * 0.4;
          float dist = length(cameraPosition - p);
          vec4 v = viewMatrix * vec4(p, 1.0);
          if (vCloud > 0.5) v.xy += position.xy * vec2(11.0 + 5.0 * k, 4.5 + 2.0 * k);
          else { vec2 d = normalize((viewMatrix * vec4(1.0, 0.02, 0.35, 0.0)).xy + 1e-4); v.xy += d * position.x * (0.16 + 0.2 * k) + vec2(-d.y, d.x) * position.y * 0.02; }
          vA = vCloud > 0.5 ? 0.42 * smoothstep(5.0, 16.0, dist) * (1.0 - smoothstep(34.0, 48.0, dist)) : 0.55 * smoothstep(1.0, 3.0, dist) * (1.0 - smoothstep(16.0, 26.0, dist));
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight;
        varying vec2 vP; varying float vA; varying float vCloud;
        void main() {
          float d = vCloud > 0.5 ? max(0.0, 1.0 - dot(vP, vP)) : 1.0 - vP.x * vP.x;
          gl_FragColor = vec4(uLight, vA * d * d);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, m, n);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 2;
  }
  update(dt: number, k: number, color: THREE.Color) {
    this.mesh.visible = k > 0.03;
    if (!this.mesh.visible) return;
    const u = this.mesh.material.uniforms;
    u.uTime.value = (u.uTime.value + dt) % 900; u.uInt.value = k; u.uLight.value.copy(color).multiplyScalar(1.12);
  }
}
