import * as THREE from 'three';

/**
 * Reifenspuren auf Straße, Rasen und Sand: ein Ringpuffer aus flachen Vierecken in einem Mesh (ein Zeichenaufruf). Ist er voll,
 * verschwinden die ältesten Stücke, die letzten davon verblassen, damit keine Spur hart abreißt.
 */
export const MARK_SEGMENTS = 900;
/** Länge eines Stücks (m) und Zahl der verblassenden Stücke am alten Ende. */
const STEP = 0.4, FADE = 48;

export interface WheelTrack { x: number; y: number; z: number; /** letzte linke und rechte Kante */ lx: number; lz: number; rx: number; rz: number }

export class SkidMarks {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(MARK_SEGMENTS * 12);
  private col = new Float32Array(MARK_SEGMENTS * 16);
  private strength = new Float32Array(MARK_SEGMENTS);
  private next = 0;
  /** Zahl der belegten Stücke (für Tests und zum Ausblenden). */
  count = 0;
  private tracks = new Map<number, WheelTrack>();
  private color = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry(), idx = new Uint16Array(MARK_SEGMENTS * 6), nor = new Float32Array(MARK_SEGMENTS * 12);
    for (let i = 0; i < MARK_SEGMENTS; i++) idx.set([0, 1, 2, 2, 1, 3].map((k) => i * 4 + k), i * 6);
    for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 1;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
  }

  private alpha(i: number, a: number) { for (let k = 0; k < 4; k++) this.col[i * 16 + k * 4 + 3] = a; }

  /**
   * Rad `id` steht bei (x, y, z) und rutscht mit Stärke `k` (0 = keine Spur). `hx, hz`: Fahrtrichtung, `w`: Reifenbreite, `color`: Farbe je Untergrund.
   */
  wheel(id: number, x: number, y: number, z: number, hx: number, hz: number, w: number, k: number, color: number) {
    const t = this.tracks.get(id);
    if (k <= 0.02) { if (t) this.tracks.delete(id); return; }
    const l = Math.hypot(hx, hz) || 1, nx = (hz / l) * w * 0.5, nz = (-hx / l) * w * 0.5;
    const edge = { x, y, z, lx: x + nx, lz: z + nz, rx: x - nx, rz: z - nz };
    if (!t || Math.hypot(x - t.x, z - t.z) > 4) { this.tracks.set(id, edge); return; } // neu angesetzt oder versetzt
    if (Math.hypot(x - t.x, z - t.z) < STEP) return;
    const i = this.next, p = i * 12, c = i * 16;
    this.next = (this.next + 1) % MARK_SEGMENTS;
    this.count = Math.min(MARK_SEGMENTS, this.count + 1);
    this.pos.set([t.lx, t.y, t.lz, t.rx, t.y, t.rz, edge.lx, y, edge.lz, edge.rx, y, edge.rz], p);
    this.color.setHex(color);
    for (let q = 0; q < 4; q++) this.col.set([this.color.r, this.color.g, this.color.b, 0], c + q * 4);
    this.strength[i] = Math.min(1, k);
    this.alpha(i, this.strength[i]);
    if (this.count === MARK_SEGMENTS) for (let q = 0; q < FADE; q++) { const o = (this.next + q) % MARK_SEGMENTS; this.alpha(o, this.strength[o] * (q / FADE)); }
    this.tracks.set(id, edge);
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
    this.mesh.visible = true;
  }
  /** Alle Räder heben ab (Flug, Ausstieg): die nächste Spur beginnt neu. */
  lift() { this.tracks.clear(); }
}
