import * as THREE from 'three';

/** Zeichnet Trefferkörper als Drahtgitter (Taste F4): Quader für Fahrzeuge, Zylinder für Figuren und Hindernisse. */
export class HitboxDebug {
  private geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private col: Float32Array;
  private n = 0;
  readonly lines: THREE.LineSegments;
  private tmp = new THREE.Color();

  constructor(scene: THREE.Scene, private maxSegments = 6000) {
    this.pos = new Float32Array(maxSegments * 6);
    this.col = new Float32Array(maxSegments * 6);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.9, fog: false }));
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 10;
    this.lines.visible = false;
    scene.add(this.lines);
  }

  get visible() { return this.lines.visible; }
  set visible(v: boolean) { this.lines.visible = v; }

  begin() { this.n = 0; }

  end() {
    this.geo.setDrawRange(0, this.n * 2);
    (this.geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
  }

  private seg(ax: number, ay: number, az: number, bx: number, by: number, bz: number, c: THREE.Color) {
    if (this.n >= this.maxSegments) return;
    const i = this.n++ * 6;
    this.pos[i] = ax; this.pos[i + 1] = ay; this.pos[i + 2] = az;
    this.pos[i + 3] = bx; this.pos[i + 4] = by; this.pos[i + 5] = bz;
    this.col[i] = c.r; this.col[i + 1] = c.g; this.col[i + 2] = c.b;
    this.col[i + 3] = c.r; this.col[i + 4] = c.g; this.col[i + 5] = c.b;
  }

  /** Gedrehter Quader: Mitte (cx,cz), heading wie bei Fahrzeugen, hw quer, hl vorwärts. */
  box(cx: number, cz: number, heading: number, hw: number, hl: number, y0: number, y1: number, color: number) {
    const c = this.tmp.setHex(color);
    const s = Math.sin(heading), co = Math.cos(heading);
    const corner = (lx: number, lz: number): [number, number] => [cx + lx * co + lz * s, cz - lx * s + lz * co];
    const pts = [corner(-hw, -hl), corner(hw, -hl), corner(hw, hl), corner(-hw, hl)];
    for (let i = 0; i < 4; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % 4];
      this.seg(ax, y0, az, bx, y0, bz, c);
      this.seg(ax, y1, az, bx, y1, bz, c);
      this.seg(ax, y0, az, ax, y1, az, c);
    }
  }

  /** Achsenparalleler Quader (Gebäude). */
  aabb(cx: number, cz: number, hw: number, hd: number, y0: number, y1: number, color: number) {
    this.box(cx, cz, 0, hw, hd, y0, y1, color);
  }

  /** Senkrechter Zylinder als 10-Eck. */
  cylinder(x: number, z: number, r: number, y0: number, y1: number, color: number, zoneY?: number) {
    const c = this.tmp.setHex(color);
    const N = 10;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
      const ax = x + Math.cos(a0) * r, az = z + Math.sin(a0) * r, bx = x + Math.cos(a1) * r, bz = z + Math.sin(a1) * r;
      this.seg(ax, y0, az, bx, y0, bz, c);
      this.seg(ax, y1, az, bx, y1, bz, c);
      if (i % 2 === 0) this.seg(ax, y0, az, ax, y1, az, c);
      if (zoneY !== undefined) this.seg(ax, zoneY, az, bx, zoneY, bz, c); // Trennlinie Kopf/Körper
    }
  }
}
