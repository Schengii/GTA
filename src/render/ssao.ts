import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * Erster Durchgang der Nachbearbeitung: zeichnet die Szene (mit Kantenglättung) in ein eigenes Ziel samt Tiefenpuffer
 * und dunkelt Ecken und Kontaktzonen ab (Umgebungsverdeckung aus der Tiefe allein: Normale aus den Nachbarpixeln,
 * kein zweiter Szenendurchgang, daher keine zusätzlichen Draw-Calls). Verdeckung in halber Auflösung, danach
 * tiefenbewusst weichgezeichnet und mit dem Bild verrechnet. `ao = false`: nur Szene zeichnen.
 */
export class SceneAOPass extends Pass {
  readonly sceneRT: THREE.WebGLRenderTarget;
  private aoRT: THREE.WebGLRenderTarget;
  readonly aoQuad: FullScreenQuad;
  private mixQuad: FullScreenQuad;
  readonly aoMat: THREE.ShaderMaterial;
  readonly mixMat: THREE.ShaderMaterial;
  /** Stärke 0..1 (nachts weniger, dort fehlt das Umgebungslicht ohnehin). */
  intensity = 1;
  /** Sonnenstrahlen: Lage der Sonne im Bild (0..1) und Farbe mal Stärke (schwarz = aus). Nur mit o (Stufe hoch). */
  readonly sunUv = new THREE.Vector2(0.5, 0.5);
  readonly shaftColor = new THREE.Color(0, 0, 0);

  constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, public ao: boolean) {
    super();
    this.needsSwap = true;
    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.sceneRT.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.aoRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, format: THREE.RGFormat }); // r: Verdeckung, g: Sonnenstrahlen
    this.aoMat = new THREE.ShaderMaterial({
      uniforms: {
        tDepth: { value: this.sceneRT.depthTexture },
        uInvProj: { value: new THREE.Matrix4() },
        uProj: { value: new THREE.Matrix4() },
        uTexel: { value: new THREE.Vector2() },
        uRadius: { value: 1.1 },
        uSunUv: { value: new THREE.Vector2(0.5, 0.5) },
        uShaftOn: { value: 0 },
        uUseAO: { value: 1 },
        uAspect: { value: 1 },
      },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDepth; uniform mat4 uInvProj; uniform mat4 uProj; uniform vec2 uTexel; uniform float uRadius;
        uniform vec2 uSunUv; uniform float uShaftOn; uniform float uUseAO; uniform float uAspect;
        varying vec2 vUv;
        vec3 viewPos(vec2 uv) {
          float d = texture2D(tDepth, uv).x;
          vec4 p = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
          return p.xyz / p.w;
        }
        float occlusion() {
          // Mitte des vollen Pixels: vUv liegt in halber Auflösung genau auf der Grenze zweier Tiefenpixel, dort rundet jeder
          // Grafikchip anders (Mitte und Nachbar trafen zeilenweise denselben Pixel: dunkle Linien quer über den Boden)
          vec2 c0 = (floor(vUv / uTexel - 0.25) + 0.5) * uTexel;
          vec3 p = viewPos(c0);
          // Normale aus den Nachbarn, je Achse die kleinere Differenz (sonst Ränder an Kanten)
          vec3 l = p - viewPos(c0 - vec2(uTexel.x, 0.0)), r = viewPos(c0 + vec2(uTexel.x, 0.0)) - p;
          vec3 b = p - viewPos(c0 - vec2(0.0, uTexel.y)), t = viewPos(c0 + vec2(0.0, uTexel.y)) - p;
          vec3 dx = abs(l.z) < abs(r.z) ? l : r, dy = abs(b.z) < abs(t.z) ? b : t;
          vec3 n = normalize(cross(dx, dy));
          float dist = -p.z;
          float rad = uRadius * (1.0 + dist * 0.012); // fern etwas größer, sonst verschwindet sie
          // Halbkugel-Stichproben auf einer Spirale, je Texel gedreht: 4x4-Bayer-Muster, weil der Weichzeichner im Mischdurchgang
          // genau 4x4 Texel zusammenfasst und so alle 16 Drehungen mittelt (unregelmäßiges Rauschen blieb als Punktraster stehen)
          vec2 bq = mod(floor(gl_FragCoord.xy), 4.0);
          float b2 = mod(bq.x, 2.0) * 2.0 + mod(bq.y, 2.0), b4 = floor(bq.x / 2.0) * 2.0 + floor(bq.y / 2.0);
          float ign = (mod(b2 * 3.0, 4.0) * 4.0 + mod(b4 * 3.0, 4.0) + 0.5) / 16.0;
          vec3 tg = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
          vec3 bt = cross(n, tg);
          float occ = 0.0;
          float bias = 0.04 + dist * 0.003; // flache Aufkleber (Markierungen) werfen sonst Säume
          const int N = 8;
          for (int i = 0; i < N; i++) {
            float fi = float(i) + ign;
            float a = fi * 2.39996, s = (fi + 0.5) / float(N);
            float rr = sqrt(s);
            vec3 h = vec3(cos(a) * rr, sin(a) * rr, sqrt(max(0.0, 1.0 - s)));
            vec3 q = p + (tg * h.x + bt * h.y + n * h.z) * rad * mix(0.4, 1.0, s * s);
            vec4 c = uProj * vec4(q, 1.0);
            vec2 uv = c.xy / c.w * 0.5 + 0.5;
            if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
            float sz = viewPos(uv).z;
            float over = sz - q.z; // so weit liegt die sichtbare Fläche vor der Stichprobe
            occ += step(bias, over) * (1.0 - smoothstep(0.35, 0.8, over / rad)); // was frei davor hängt (Lampe vor der Decke), verdeckt nichts
          }
          float ao = 1.0 - occ / float(N);
          return mix(ao, 1.0, smoothstep(90.0, 160.0, dist));
        }
        void main() {
          float d0 = texture2D(tDepth, vUv).x;
          float ao = uUseAO > 0.5 && d0 < 0.99999 ? occlusion() : 1.0;
          // Sonnenstrahlen: Anteil freien Himmels auf dem Weg zur Sonne (Gebäude schneiden dunkle Bahnen heraus)
          float shaft = 0.0;
          if (uShaftOn > 0.0) {
            vec2 dl = uSunUv - vUv;
            float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
            for (int i = 0; i < 16; i++) {
              vec2 uv = vUv + dl * ((float(i) + jit) / 16.0);
              if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
              shaft += step(0.99999, texture2D(tDepth, uv).x);
            }
            shaft = shaft / 16.0 * (1.0 - smoothstep(0.0, 0.75, length(dl * vec2(uAspect, 1.0))));
          }
          gl_FragColor = vec4(ao, shaft, 0.0, 1.0);
        }`,
    });
    this.mixMat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.sceneRT.texture },
        tAO: { value: this.aoRT.texture },
        tDepth: { value: this.sceneRT.depthTexture },
        uAoTexel: { value: new THREE.Vector2() },
        uNear: { value: 0.1 }, uFar: { value: 450 },
        uStrength: { value: 1 },
        uUseAO: { value: 1 },
        uShaftColor: { value: new THREE.Color(0, 0, 0) },
      },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tColor; uniform sampler2D tAO; uniform sampler2D tDepth;
        uniform vec2 uAoTexel; uniform float uNear; uniform float uFar; uniform float uStrength; uniform float uUseAO; uniform vec3 uShaftColor;
        varying vec2 vUv;
        float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
        void main() {
          vec4 col = texture2D(tColor, vUv);
          if (!(dot(abs(col.rgb), vec3(1.0)) < 6e4)) col.rgb = vec3(1.0); // ungültiger Bildpunkt: Das Leuchten verteilte ihn über das ganze Bild
          col.rgb += uShaftColor * texture2D(tAO, vUv).g; // Sonnenstrahlen (weich durch bilineare halbe Auflösung)
          if (uUseAO < 0.5) { gl_FragColor = col; return; }
          float z0 = lin(texture2D(tDepth, vUv).x);
          // tiefenbewusster Weichzeichner: vier bilineare Abfragen der halben Auflösung decken je 2x2 Texel ab (zusammen 4x4),
          // Nachbarn mit anderer Tiefe zählen kaum
          // Abfragen auf Texel-Ecken: jede mittelt 2x2 Texel gleich gewichtet, zusammen genau ein 4x4-Block (eine Periode des Bayer-Musters)
          vec2 tc = floor(vUv / uAoTexel + 0.5) * uAoTexel;
          float sum = 0.0, wsum = 0.0;
          for (int i = 0; i < 4; i++) {
            vec2 o = tc + vec2(i == 0 || i == 2 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0) * uAoTexel;
            float zs = lin(texture2D(tDepth, o + 0.25 * uAoTexel).x); // Pixelmitte statt Pixelgrenze
            float w = 1.0 / (0.02 + abs(zs - z0) / max(z0, 0.1) * 40.0);
            sum += texture2D(tAO, o).r * w; wsum += w;
          }
          float ao = sum / wsum;
          ao = pow(ao, 2.2);
          gl_FragColor = vec4(col.rgb * mix(1.0, ao, uStrength), col.a);
        }`,
    });
    this.aoQuad = new FullScreenQuad(this.aoMat);
    this.mixQuad = new FullScreenQuad(this.mixMat);
  }

  setSize(w: number, h: number) {
    this.sceneRT.setSize(w, h);
    const aw = Math.max(1, Math.floor(w / 2)), ah = Math.max(1, Math.floor(h / 2));
    this.aoRT.setSize(aw, ah);
    this.aoMat.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.mixMat.uniforms.uAoTexel.value.set(1 / aw, 1 / ah);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget) {
    renderer.setRenderTarget(this.sceneRT);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    const useAO = this.ao && this.intensity > 0.01;
    const shafts = this.ao && this.shaftColor.r + this.shaftColor.g + this.shaftColor.b > 0.01;
    const am = this.aoMat.uniforms;
    am.uUseAO.value = useAO ? 1 : 0; am.uShaftOn.value = shafts ? 1 : 0; am.uSunUv.value.copy(this.sunUv);
    am.uAspect.value = this.camera.aspect;
    this.mixMat.uniforms.uShaftColor.value.copy(this.shaftColor).multiplyScalar(shafts ? 1 : 0);
    if (useAO || shafts) {
      this.aoMat.uniforms.uProj.value.copy(this.camera.projectionMatrix);
      this.aoMat.uniforms.uInvProj.value.copy(this.camera.projectionMatrixInverse);
      renderer.setRenderTarget(this.aoRT);
      this.aoQuad.render(renderer);
    }
    const u = this.mixMat.uniforms;
    u.uNear.value = this.camera.near; u.uFar.value = this.camera.far;
    u.uStrength.value = this.intensity; u.uUseAO.value = useAO ? 1 : 0;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.mixQuad.render(renderer);
  }

  dispose() {
    this.sceneRT.depthTexture?.dispose();
    this.sceneRT.dispose(); this.aoRT.dispose();
    this.aoMat.dispose(); this.mixMat.dispose();
    this.aoQuad.dispose(); this.mixQuad.dispose();
  }
}

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
