import * as THREE from 'three';
import { nightUniform, powerUniform } from '../render/daynight';
import { waterTime, wetUniform } from '../render/materials';
import type { LotSource } from './chunkManager';
import { FIXTURE_REACH, GLOW_CAP, LAMP_CAP as CAP, LAMP_Y, NEON_H, NEON_W, NEON_WORDS, NIGHT_REACH as REACH, SIGN_CAP, nightSpots } from './nightSpots';

/*
 * Nachtbeleuchtung an Häusern (nachgeladen): Wandleuchten, Leuchtreklamen und ihr Schein auf Wand und Boden. Drei InstancedMeshes
 * für die Umgebung der Kamera, neu belegt beim Wechsel des 16-m-Felds; der Schein kostet je Leuchte zwei Vierecke, keine Lichtquelle.
 */
const STEP = 16;
const TONES = [[1, 0.7, 0.4], [1, 0.9, 0.72], [0.72, 0.88, 1]] as const;
const HUES = [[1, 0.12, 0.2], [0.1, 0.75, 1], [1, 0.5, 0.08], [0.95, 0.2, 0.9], [0.25, 1, 0.45]] as const;

/** Schein: Einheitsviereck, Verlauf im Shader. `aMode.x`: 0 Boden, 1 Wand unter der Leuchte, 2 Wand um die Reklame; `aMode.y`: > 0 flackert. */
function glowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uNight: nightUniform, uPower: powerUniform, uWet: wetUniform, uTime: waterTime },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec2 aMode;
      uniform float uNight;
      varying vec2 vP;
      varying vec2 vMode;
      varying vec3 vCol;
      varying vec3 vW;
      void main() {
        vP = position.xy * 2.0; vMode = aMode; vCol = instanceColor;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = uNight < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * w; // tagsüber nichts zeichnen
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      uniform float uPower;
      uniform float uWet;
      uniform float uTime;
      varying vec2 vP;
      varying vec2 vMode;
      varying vec3 vCol;
      varying vec3 vW;
      void main() {
        float a;
        if (vMode.x < 0.5) { // Boden: trocken nur auf dem Gehweg, nass kräftiger und als Spiegelung bis auf die Fahrbahn
          vec2 q = mod(vW.xz, 62.0), e = min(q, 48.0 - q);
          a = exp(-dot(vP, vP) * 2.6) * (min(e.x, e.y) < 0.0 ? uWet * 0.8 : 1.0 + uWet * 0.9);
        } else if (vMode.x < 1.5) { // Wand: Kegel nach unten, oben am hellsten
          float y = 1.0 - (vP.y + 1.0) * 0.5, s = 0.16 + y * 0.75;
          a = exp(-vP.x * vP.x / (s * s)) * exp(-y * 2.6) * smoothstep(0.0, 0.05, y) * 1.3;
        } else a = exp(-dot(vP, vP) * 2.6);
        a *= (1.0 - smoothstep(0.82, 1.0, max(abs(vP.x), abs(vP.y)))) * (1.0 - smoothstep(90.0, 118.0, length(cameraPosition - vW)));
        if (vMode.y > 0.0) { float f = fract(sin(floor(uTime * 11.0) + vMode.y * 91.0) * 437.5); a *= sin(uTime * 0.7 + vMode.y * 40.0) > 0.35 ? step(0.45, f) : 1.0; }
        gl_FragColor = vec4(vCol * a * uNight * uPower, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Schrift der Reklamen: je Wort eine Spalte, Buchstaben untereinander, Röhrenrahmen außen. */
function signTexture() {
  const c = document.createElement('canvas'), w = 64, h = 256;
  c.width = w * NEON_WORDS.length; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, h);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 3;
  NEON_WORDS.forEach((word, i) => {
    g.strokeRect(i * w + 6, 6, w - 12, h - 12);
    const step = (h - 36) / word.length;
    g.font = `bold ${Math.min(46, step * 0.98)}px Arial, sans-serif`;
    [...word].forEach((ch, k) => g.fillText(ch, i * w + w / 2, 18 + step * (k + 0.54)));
  });
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

function signMaterial() {
  const mat = new THREE.MeshBasicMaterial({ map: signTexture() });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNight = nightUniform; s.uniforms.uPower = powerUniform;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWord;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv.x = (vMapUv.x + aWord) / ${NEON_WORDS.length.toFixed(1)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;\nuniform float uPower;')
      .replace('#include <map_fragment>', 'float tube = texture2D(map, vMapUv).r;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vec3(0.02, 0.022, 0.028), mix(vec3(0.35), mix(vColor.rgb, vec3(1.0), 0.25) * 1.9, uNight * uPower), tube) + vColor.rgb * 0.05 * uNight * uPower;');
  };
  mat.customProgramCacheKey = () => 'gta-neon';
  return mat;
}

/** Gehäuse: Wandarm mit Schirm; Einheit Meter, Wand bei z = 0, Licht zeigt nach +z und unten. */
function lampGeometry() {
  const parts = [new THREE.BoxGeometry(0.1, 0.16, 0.05).translate(0, 0, 0.025), new THREE.BoxGeometry(0.04, 0.04, 0.28).translate(0, 0.05, 0.18), new THREE.CylinderGeometry(0.06, 0.17, 0.12, 8, 1, true).translate(0, 0.02, 0.36)];
  const pos: number[] = [], nor: number[] = [];
  for (const g of parts) { const n = g.toNonIndexed(); pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array); n.dispose(); g.dispose(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

export class NightScene {
  readonly group = new THREE.Group();
  private glow: THREE.InstancedMesh; private modes: THREE.InstancedBufferAttribute;
  private lamps: THREE.InstancedMesh; private bulbs: THREE.InstancedMesh; private bulbMat = new THREE.MeshBasicMaterial();
  private signs: THREE.InstancedMesh; private words: THREE.InstancedBufferAttribute; private cases: THREE.InstancedMesh;
  private spots = new WeakMap<LotSource, ReturnType<typeof nightSpots>>();
  private at = '';

  constructor(scene: THREE.Scene) {
    const quad = () => new THREE.PlaneGeometry(1, 1), dark = new THREE.MeshLambertMaterial({ color: 0x2c3036, side: THREE.DoubleSide });
    const gq = quad(), sq = quad();
    gq.setAttribute('aMode', this.modes = new THREE.InstancedBufferAttribute(new Float32Array(GLOW_CAP * 2), 2));
    sq.setAttribute('aWord', this.words = new THREE.InstancedBufferAttribute(new Float32Array(SIGN_CAP * 2), 1));
    const add = (name: string, g: THREE.BufferGeometry, m: THREE.Material, cap: number, colored: boolean) => {
      const o = new THREE.InstancedMesh(g, m, cap); o.name = name; o.count = 0; o.frustumCulled = false; o.matrixAutoUpdate = false;
      if (colored) o.setColorAt(0, new THREE.Color(1, 1, 1));
      this.group.add(o); return o;
    };
    this.glow = add('nachtschein', gq, glowMaterial(), GLOW_CAP, true); this.glow.renderOrder = 1;
    this.lamps = add('wandleuchten', lampGeometry(), dark, CAP, false);
    this.bulbs = add('wandlampen', new THREE.BoxGeometry(0.16, 0.07, 0.16).translate(0, -0.03, 0.36), this.bulbMat, CAP, false);
    this.signs = add('leuchtreklame', sq, signMaterial(), SIGN_CAP * 2, true);
    this.cases = add('reklamekasten', new THREE.BoxGeometry(1, 1, 1), dark, SIGN_CAP, false);
    this.group.name = 'nightScene'; scene.add(this.group);
  }

  update(lots: ReadonlyMap<string, LotSource>, x: number, z: number) {
    const on = THREE.MathUtils.smoothstep(nightUniform.value * powerUniform.value, 0.2, 0.5);
    this.bulbMat.color.setRGB(0.5 + 1.4 * on, 0.5 + 0.95 * on, 0.48 + 0.4 * on);
    const key = `${Math.floor(x / STEP)},${Math.floor(z / STEP)},${[...lots.keys()].join(' ')}`;
    if (key === this.at) return;
    this.at = key;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    let ng = 0, nl = 0, ns = 0;
    const glow = (px: number, py: number, pz: number, rot: THREE.Quaternion, w: number, h: number, rgb: readonly number[], k: number, mode: number, flick: number) => {
      if (ng >= GLOW_CAP) return;
      this.glow.setMatrixAt(ng, m.compose(p.set(px, py, pz), rot, s.set(w, h, 1)));
      this.glow.setColorAt(ng, c.setRGB(rgb[0] * k, rgb[1] * k, rgb[2] * k)); this.modes.setXY(ng++, mode, flick);
    };
    for (const src of lots.values()) {
      if (src.wild) continue;
      let sp = this.spots.get(src);
      if (!sp) this.spots.set(src, sp = nightSpots(src.boxes));
      for (const l of sp.lamps) {
        const d = Math.hypot(l.x - x, l.z - z);
        if (d > REACH) continue;
        const a = Math.atan2(l.nx, l.nz), f = l.flicker ? 0.1 + ((l.x * 7.3 + l.z * 3.1) % 1 + 1) % 1 : 0;
        q.setFromAxisAngle(Y, a);
        glow(l.x + l.nx * 0.05, LAMP_Y - 1.85, l.z + l.nz * 0.05, q, 4.4, 4, TONES[l.tone], 0.5, 1, f);
        glow(l.x + l.nx * 1.8, 0.315, l.z + l.nz * 1.8, flat, 11, 11, TONES[l.tone], 0.36, 0, f);
        if (d < FIXTURE_REACH && nl < CAP) { m.compose(p.set(l.x, LAMP_Y, l.z), q, s.set(1, 1, 1)); this.lamps.setMatrixAt(nl, m); this.bulbs.setMatrixAt(nl, m); nl++; }
      }
      for (const n of sp.neons) {
        if (Math.hypot(n.x - x, n.z - z) > REACH || ns >= SIGN_CAP) continue;
        const a = Math.atan2(n.nx, n.nz), rgb = HUES[n.hue], off = 0.15 + NEON_W / 2;
        this.cases.setMatrixAt(ns, m.compose(p.set(n.x, n.y, n.z), q.setFromAxisAngle(Y, a), s.set(0.14, NEON_H + 0.06, NEON_W + 0.06)));
        for (const k of [0, 1]) { // beide Seiten der Tafel, quer zur Wand
          const t = k ? -1 : 1;
          this.signs.setMatrixAt(ns * 2 + k, m.compose(p.set(n.x + n.nz * 0.08 * t, n.y, n.z - n.nx * 0.08 * t), q.setFromAxisAngle(Y, a + t * Math.PI / 2), s.set(NEON_W, NEON_H, 1)));
          this.signs.setColorAt(ns * 2 + k, c.setRGB(rgb[0], rgb[1], rgb[2])); this.words.setX(ns * 2 + k, n.word);
        }
        ns++;
        glow(n.x - n.nx * (off - 0.05), n.y, n.z - n.nz * (off - 0.05), q.setFromAxisAngle(Y, a), 5, 7, rgb, 0.3, 2, 0);
        glow(n.x + n.nx * 0.6, 0.32, n.z + n.nz * 0.6, flat, 11, 11, rgb, 0.4, 0, 0);
      }
    }
    this.glow.count = ng; this.lamps.count = this.bulbs.count = nl; this.cases.count = ns; this.signs.count = ns * 2;
    for (const o of [this.glow, this.lamps, this.bulbs, this.signs, this.cases]) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; o.visible = o.count > 0; }
    this.modes.needsUpdate = this.words.needsUpdate = true;
  }
}
