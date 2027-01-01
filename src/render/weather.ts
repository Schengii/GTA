import * as THREE from 'three';

/**
 * Gewitter bei starkem Regen (über `STORM_RAIN`): in zufälligen Abständen ein Blitz aus zwei bis drei kurzen Zuckungen.
 * `flash` 0..1 hellt Himmel und Umgebungslicht auf; `thunder` meldet je Blitz einmal die Verzögerung des Donners (s).
 */
export const STORM_RAIN = 0.85;
export class Lightning {
  flash = 0;
  private wait = 12;
  private t = -1;
  private pulses: number[] = [];
  constructor(private rand: () => number = Math.random) {}
  /** Liefert die Donnerverzögerung in Sekunden, wenn gerade ein Blitz beginnt, sonst null. */
  update(dt: number, rain: number): number | null {
    let thunder: number | null = null;
    if (this.t >= 0) {
      this.t += dt;
      this.flash = 0;
      for (const p of this.pulses) { const d = this.t - p; if (d >= 0 && d < 0.12) this.flash = Math.max(this.flash, 1 - d / 0.12); }
      if (this.t > this.pulses[this.pulses.length - 1] + 0.12) { this.t = -1; this.flash = 0; }
    } else if (rain > STORM_RAIN) {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.wait = 8 + this.rand() * 22;
        const n = 2 + Math.floor(this.rand() * 2);
        this.pulses = Array.from({ length: n }, (_, i) => i * (0.09 + this.rand() * 0.12));
        this.t = 0;
        thunder = 0.6 + this.rand() * 3.5;
      }
    } else { this.flash = 0; this.wait = Math.max(this.wait, 6); }
    return thunder;
  }
}

/** Wetterzustand: Regenstärke gleitet sanft auf ein zufällig wechselndes Ziel zu. */
export class Weather {
  /** Aktuelle Regenstärke 0..1. */
  rain = 0;
  target = 0;
  /** Nebel und Sandsturm 0..1 (schließen Regen aus); der Sandsturm wirkt nur in der Wüste (`main.ts`). */
  fog = 0;
  dust = 0;
  fogTarget = 0;
  dustTarget = 0;
  /** Sekunden bis zur nächsten Wetterlage. */
  timer: number;

  constructor(private rand: () => number = Math.random, startClear = true) {
    this.timer = 60 + this.rand() * 90;
    if (!startClear) this.target = 1;
  }

  /** Erzwingt einen Wechsel (Taste R). */
  toggle() { this.target = this.target > 0.5 ? 0 : 1; this.fogTarget = this.dustTarget = 0; this.timer = 90 + this.rand() * 90; }

  /** Klarer Himmel (Spende in der Kirche). Liefert false, wenn es schon klar ist. */
  clear() {
    if (this.target + this.fogTarget + this.dustTarget === 0 && Math.max(this.rain, this.fog, this.dust) < 0.05) return false;
    this.target = this.fogTarget = this.dustTarget = 0;
    return true;
  }

  update(dt: number) {
    this.timer -= dt;
    if (this.timer <= 0) {
      // Meist klar, gelegentlich Nieselregen oder Schauer
      const r = this.rand();
      this.target = r < 0.6 ? 0 : r < 0.8 ? 0.45 : 1;
      this.fogTarget = r < 0.09 ? 1 : 0; // derselbe Wurf: von den trockenen Phasen sind einige neblig, einige stürmisch
      this.dustTarget = r >= 0.09 && r < 0.24 ? 1 : 0;
      this.timer = 60 + this.rand() * 120;
    }
    const k = Math.min(1, dt / 8);
    this.rain += (this.target - this.rain) * k;
    if (Math.abs(this.rain - this.target) < 0.002) this.rain = this.target;
    this.fog += (this.fogTarget - this.fog) * k; if (Math.abs(this.fog - this.fogTarget) < 0.002) this.fog = this.fogTarget;
    this.dust += (this.dustTarget - this.dust) * k; if (Math.abs(this.dust - this.dustTarget) < 0.002) this.dust = this.dustTarget;
  }
}

/** Mischt Himmelsfarbe Richtung Grau, je nach Regenstärke und Tageshelligkeit. */
export function overcast(c: THREE.Color, rain: number, brightness: number) {
  const grey = new THREE.Color(0x6a737c).multiplyScalar(brightness);
  return c.lerp(grey, rain * 0.75);
}

/**
 * Regen: schräge, weiche Striche (je Tropfen ein Streifen, zum Betrachter gedreht) in einem Quader um die Kamera und
 * Spritzer am Boden. Bewegung, Wind und Helligkeit rechnet der Shader; die CPU setzt nur Zeit und Kamera.
 */
export class Rain {
  readonly mesh: THREE.InstancedMesh;
  private static N = 4500;
  private static SPLASH = 700;
  private uniforms = { uTime: { value: 0 }, uInt: { value: 0 }, uGround: { value: 0 }, uLight: { value: new THREE.Color() }, uWind: { value: new THREE.Vector2(1.6, 0.7) }, uSchnee: { value: 0 }, uCover: { value: 0 }, uCoverR: { value: 16 } };
  /** Geglättete Überdachung 0..1 (unter Brücken und im Tunnel fällt kein Regen). */
  private cover = 0;

  constructor() {
    // Lage je Tropfen: weiter drei Würfe wie früher (der Zufallsstrom der `?seed`-Tests bleibt gleich), der vierte Wert per Hash
    const n = Rain.N, seed = new Float32Array((n + Rain.SPLASH) * 4);
    for (let i = 0; i < n; i++) { seed.set([Math.random(), Math.random(), Math.random(), (Math.sin(i * 12.9898) * 43758.5453) % 1], i * 4); seed[i * 4 + 3] = Math.abs(seed[i * 4 + 3]); }
    for (let i = 0; i < Rain.SPLASH; i++) { const h = (k: number) => Math.abs((Math.sin(i * 78.233 + k * 37.719) * 43758.5453) % 1); seed.set([h(1), h(2), h(3), -1 - h(4)], (n + i) * 4); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    const m = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime, uSchnee, uInt, uGround, uCover, uCoverR; uniform vec2 uWind;
        #define uCam cameraPosition
        varying float vA; varying float vSide; varying float vHoch;
        vec3 wrap(vec2 s, float r) { return vec3(uCam.x - r + mod(s.x * 2.0 * r - uCam.x + r, 2.0 * r), 0.0, uCam.z - r + mod(s.y * 2.0 * r - uCam.z + r, 2.0 * r)); }
        void main() {
          vSide = position.x; vA = 0.0; vHoch = 0.0;
          vec4 s = aSeed;
          if (uSchnee > 0.5) { // Flocken: weich, langsam, pendeln im Wind; keine Spritzer
            if (s.w < 0.0 || fract(s.w * 7.31) > uInt) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            float t = uTime * (0.7 + 0.6 * s.w) + s.x * 40.0; vec3 q = wrap(fract(s.xz + uTime * uWind / 28.0 * 0.6), 14.0);
            q.y = uCam.y - 5.0 + mod(s.y * 12.0 - uTime * (1.3 + 0.9 * s.w), 12.0); q.xz += 0.35 * vec2(sin(t), cos(t * 0.83));
            float weit = length(uCam - q); vec4 c = projectionMatrix * viewMatrix * vec4(q, 1.0); if (c.w < 0.3) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            float r = max((0.014 + 0.018 * fract(s.w * 3.7)) * projectionMatrix[1][1], 0.0022 * c.w); vHoch = position.y * 2.0 - 1.0;
            c.xy += vec2(position.x * projectionMatrix[0][0] / projectionMatrix[1][1], vHoch) * r;
            vA = 0.95 * smoothstep(0.6, 1.8, weit) * (1.0 - smoothstep(10.0, 14.0, weit)) * (1.0 - uCover * (1.0 - smoothstep(uCoverR * 0.7, uCoverR, length(q.xz - uCam.xz))));
            gl_Position = c; return;
          }
          vec3 p, d; float len, w, a;
          if (s.w >= 0.0) { // fallender Tropfen
            if (fract(s.w * 7.31) > uInt) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            float speed = 24.0 + 10.0 * s.w;
            p = wrap(s.xz, 40.0);
            p.y = uCam.y - 8.0 + mod(s.y * 30.0 - uTime * speed, 30.0);
            d = normalize(vec3(uWind.x, -speed, uWind.y));
            len = 0.7 + 0.9 * s.w; w = 0.011;
            a = (0.45 + 0.4 * fract(s.w * 3.7)) * (0.55 + 0.45 * uInt);
          } else { // Spritzer: kurz aufspringende Krone am Boden, jedes Mal an einer anderen Stelle
            float t = uTime * 1.7 + s.x * 9.0, k = floor(t), ph = fract(t);
            if (uInt < 0.3 || fract(-s.w * 5.3) > (uInt - 0.3) * 1.4) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            p = wrap(fract(s.yz + k * vec2(0.6180339, 0.4142135)), 16.0);
            p.y = uGround + 0.01;
            d = vec3(0.0, -1.0, 0.0); len = 0.03 + 0.07 * ph; w = 0.015 + 0.06 * ph;
            a = 0.32 * (1.0 - ph) * (1.0 - ph);
          }
          a *= 1.0 - uCover * (1.0 - smoothstep(uCoverR * 0.7, uCoverR, length(p.xz - uCam.xz))); // unter Dächern trocken
          float dist = length(uCam - p);
          // Streifen im Bildraum: Enden projizieren, quer dazu um Weltbreite (mindestens gut ein Pixel) versetzen
          mat4 pv = projectionMatrix * viewMatrix;
          vec4 c0 = pv * vec4(p, 1.0), c1 = pv * vec4(p - d * len, 1.0);
          if (c0.w < 0.3 || c1.w < 0.3) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float asp = projectionMatrix[1][1] / projectionMatrix[0][0];
          vec2 sd = (c1.xy / c1.w - c0.xy / c0.w) * vec2(asp, 1.0);
          sd = length(sd) > 1e-6 ? normalize(sd) : vec2(0.0, 1.0);
          vec2 nrm = vec2(-sd.y / asp, sd.x);
          vec4 c = mix(c0, c1, position.y);
          c.xy += nrm * position.x * max(w * projectionMatrix[1][1], 0.0016 * c.w);
          vA = a * (s.w >= 0.0 ? 1.0 - position.y * 0.85 : 1.0 - position.y) * smoothstep(1.4, 4.0, dist) * (1.0 - smoothstep(26.0, 40.0, dist));
          gl_Position = c;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight;
        varying float vA; varying float vSide; varying float vHoch;
        void main() { gl_FragColor = vec4(uLight, vA * max(0.0, 1.0 - vSide * vSide - vHoch * vHoch)); }`,
    });
    this.mesh = new THREE.InstancedMesh(g, m, n + Rain.SPLASH); // Matrizen bleiben Einheit, die Lage kommt aus aSeed
    this.mesh.frustumCulled = false; // Quader um die Kamera
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
  }

  /** `cy`/`ground`: Kamerahöhe und Boden darunter (für die Spritzer), `bright` 0..1 Tageslicht. Der Quader folgt im Shader der Kamera. */
  update(dt: number, intensity: number, cy: number, ground = cy - 2, bright = 1, coverR = 0, schnee = false) {
    this.mesh.visible = intensity > 0.03;
    if (!this.mesh.visible) return;
    const u = this.uniforms;
    u.uTime.value = (u.uTime.value + dt) % 900; // begrenzt, sonst ruckeln die Tropfen nach Stunden (Float-Genauigkeit)
    u.uSchnee.value = schnee ? 1 : 0; u.uInt.value = intensity; u.uGround.value = ground;
    if (coverR > 0) u.uCoverR.value = coverR;
    this.cover += ((coverR > 0 ? 1 : 0) - this.cover) * Math.min(1, dt * 4);
    u.uCover.value = this.cover;
    u.uLight.value.setRGB(0.32 + 0.5 * bright, 0.36 + 0.5 * bright, 0.42 + 0.52 * bright); if (schnee) u.uLight.value.multiplyScalar(1.05);
  }
}
