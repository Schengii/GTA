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
  private timer: number;

  constructor(private rand: () => number = Math.random, startClear = true) {
    this.timer = 60 + this.rand() * 90;
    if (!startClear) this.target = 1;
  }

  /** Erzwingt einen Wechsel (Taste R). */
  toggle() { this.target = this.target > 0.5 ? 0 : 1; this.timer = 90 + this.rand() * 90; }

  update(dt: number) {
    this.timer -= dt;
    if (this.timer <= 0) {
      // Meist klar, gelegentlich Nieselregen oder Schauer
      const r = this.rand();
      this.target = r < 0.6 ? 0 : r < 0.8 ? 0.45 : 1;
      this.timer = 60 + this.rand() * 120;
    }
    const k = Math.min(1, dt / 8);
    this.rain += (this.target - this.rain) * k;
    if (Math.abs(this.rain - this.target) < 0.002) this.rain = this.target;
  }
}

/** Mischt Himmelsfarbe Richtung Grau, je nach Regenstärke und Tageshelligkeit. */
export function overcast(c: THREE.Color, rain: number, brightness: number) {
  const grey = new THREE.Color(0x6a737c).multiplyScalar(brightness);
  return c.lerp(grey, rain * 0.75);
}

/** Regen als Linienstücke in einem Quader um die Kamera. */
export class Rain {
  readonly lines: THREE.LineSegments;
  private pos: Float32Array;
  private static N = 4500;
  private static BOX = 40;
  private static H = 30;

  constructor() {
    this.pos = new Float32Array(Rain.N * 6);
    for (let i = 0; i < Rain.N; i++) {
      const x = (Math.random() - 0.5) * Rain.BOX * 2, y = Math.random() * Rain.H, z = (Math.random() - 0.5) * Rain.BOX * 2;
      this.pos.set([x, y, z, x, y - 1.5, z], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const m = new THREE.LineBasicMaterial({ color: 0xb9c6d6, transparent: true, opacity: 0.5, fog: false, depthWrite: false });
    this.lines = new THREE.LineSegments(g, m);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
  }

  update(dt: number, intensity: number, cx: number, cy: number, cz: number) {
    this.lines.visible = intensity > 0.03;
    if (!this.lines.visible) return;
    this.lines.position.set(cx, Math.max(0, cy - 4), cz);
    (this.lines.material as THREE.LineBasicMaterial).opacity = 0.22 + 0.4 * intensity;
    this.lines.geometry.setDrawRange(0, Math.floor(Rain.N * intensity) * 2);
    const fall = 28 * dt;
    for (let i = 0; i < Rain.N; i++) {
      const o = i * 6;
      this.pos[o + 1] -= fall; this.pos[o + 4] -= fall;
      if (this.pos[o + 4] < 0) { this.pos[o + 1] += Rain.H; this.pos[o + 4] += Rain.H; }
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}
