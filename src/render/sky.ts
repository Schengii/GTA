import * as THREE from 'three';

export const HORIZON_COLOR = 0xcfe3ee;

/**
 * Himmelskuppel, folgt der Kamera: Farbverlauf, Sonnenscheibe mit Streulicht (am Horizont warm), Mond,
 * dazu eine Wolkendecke aus Rauschen (eine Ebene in der Höhe, zum Horizont hin flach und dunstig), die mit dem Wind zieht.
 * Uniforms setzt main.ts je Bild (`applyAtmosphere`); `cover` 0.35 heiter … 1 bedeckt.
 */
export function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x3f82cc) },
      mid: { value: new THREE.Color(0x8fc0e6) },
      horizon: { value: new THREE.Color(HORIZON_COLOR) },
      sunDir: { value: new THREE.Vector3(0.3, 0.8, 0.35).normalize() },
      sunColor: { value: new THREE.Color(1, 0.95, 0.85) },
      moonDir: { value: new THREE.Vector3(-0.3, -0.8, -0.35).normalize() },
      moon: { value: 0 },
      cloudLit: { value: new THREE.Color(1, 1, 1) },
      cloudShade: { value: new THREE.Color(0.62, 0.68, 0.76) },
      cover: { value: 0.4 },
      time: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon;
      uniform vec3 sunDir; uniform vec3 sunColor; uniform vec3 moonDir; uniform float moon;
      uniform vec3 cloudLit; uniform vec3 cloudShade; uniform float cover; uniform float time;
      varying vec3 vDir;
      // Hash ohne sichtbare Gittermuster auch bei großen Koordinaten (Wolken am Horizont)
      float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        mat2 r = mat2(1.6, 1.2, -1.2, 1.6);
        for (int i = 0; i < 5; i++) { v += a * noise(p); p = r * p; a *= 0.5; }
        return v;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 c = mix(horizon, mid, smoothstep(0.0, 0.18, h));
        c = mix(c, top, smoothstep(0.15, 0.75, h));
        // Streulicht um die Sonne; tief stehende Sonne färbt den Horizont auf ihrer Seite
        float mu = max(dot(d, sunDir), 0.0);
        float sunUp = smoothstep(-0.08, 0.05, sunDir.y);
        float low = 1.0 - smoothstep(0.0, 0.35, sunDir.y);
        c += sunColor * (pow(mu, 6.0) * (0.12 + 0.35 * low) * (1.0 - h * 0.6) + pow(mu, 80.0) * 0.35) * sunUp * (1.0 - cover * 0.6);
        // Wolkendecke: Blickstrahl trifft eine Ebene, Koordinaten werden zum Horizont gedehnt
        float cl = 0.0, shade = 0.0;
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.12) * 1.6 + vec2(time * 0.012, time * 0.004);
          float n = fbm(uv);
          float th = mix(0.62, 0.3, cover);
          cl = smoothstep(th, th + 0.22, n) * smoothstep(0.0, 0.14, d.y);
          // Dichte in Richtung Sonne: der sonnenzugewandte Rand wird hell, die Mitte dunkler
          float n2 = fbm(uv + sunDir.xz * 0.08);
          shade = clamp((n2 - n) * 6.0 + 0.5, 0.0, 1.0);
        }
        vec3 cc = mix(cloudShade, cloudLit, shade * (1.0 - cover * 0.7));
        cc += sunColor * pow(mu, 12.0) * 0.6 * sunUp * (1.0 - cl * 0.5); // Silberrand nahe der Sonne
        // Sonnenscheibe (von Wolken verdeckt), Mond nachts
        float disc = smoothstep(0.99985, 0.99993, dot(d, sunDir)) * sunUp;
        c += sunColor * disc * 6.0 * (1.0 - cl);
        float md = dot(d, moonDir);
        c += vec3(0.85, 0.9, 1.0) * (smoothstep(0.99975, 0.99985, md) * 1.4 + pow(max(md, 0.0), 200.0) * 0.08) * moon * (1.0 - cl);
        c = mix(c, cc, cl * 0.95);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), mat);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

/** Richtung der Sonne am Himmel (geht anders als das Schattenlicht `sunDirection` wirklich unter). */
export function sunSkyDir(t: number, out = new THREE.Vector3()) {
  const a = (t - 0.25) * Math.PI * 2;
  return out.set(Math.cos(a) * 0.8, Math.sin(a), 0.35).normalize();
}

/** Sterne: Punkte auf der Himmelskuppel, nachts sichtbar. */
export function createStars() {
  const n = 500, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random(), v = 0.05 + Math.random() * 0.95;
    const th = u * Math.PI * 2, r = Math.sqrt(1 - v * v);
    pos.set([Math.cos(th) * r * 400, v * 400, Math.sin(th) * r * 400], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0, depthWrite: false });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = -1;
  return pts;
}
