/**
 * Tunnelröhre der Stadtbahn: nur gebaut, solange der Spieler im Zug durch einen Tunnel fährt, und nur ein Stück um den Zug herum. Eigenes Licht in den
 * Vertexfarben (`MeshBasicMaterial`), denn Sonne und Himmel haben unter der Erde nichts verloren. An den Halten weitet sie sich zum Bahnsteig.
 */
import * as THREE from 'three';
import { type Kurs, type Zug, zugLaenge } from './bahnNetz';

const HINTEN = 130, VOR = 210, SCHRITT = 2, STEIG = 46;
type C3 = [number, number, number];
/** Kennfarben der Stationen (eigene Wahl, nach dem Namen verteilt). */
const FARBEN: C3[] = [[0.2, 0.42, 0.66], [0.75, 0.33, 0.16], [0.22, 0.52, 0.38], [0.72, 0.58, 0.2], [0.52, 0.24, 0.36], [0.3, 0.5, 0.6]];
const farbe = (n: string) => FARBEN[[...n].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7) % FARBEN.length];

export class BahnTunnel {
  private mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });
  private mesh: THREE.Mesh | null = null; private tafeln: THREE.Mesh[] = []; private kurs: Kurs | null = null; private at = -1e9;
  private schilder = new Map<string, THREE.MeshBasicMaterial>();
  constructor(private parent: THREE.Object3D) {}
  sample(): THREE.Object3D[] { return [new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(9, 3)).setAttribute('color', new THREE.Float32BufferAttribute(9, 3)), this.mat)]; }

  update(z: Zug | null) {
    if (!z) { if (this.mesh) this.weg(); return; }
    if (this.kurs === z.kurs && Math.abs(z.s - this.at) < 50) return; this.weg(); this.kurs = z.kurs; this.at = z.s;
    this.mesh = new THREE.Mesh(roehre(z.kurs, z.s - zugLaenge(z.kurs.bauart) - HINTEN, z.s + VOR), this.mat); this.mesh.frustumCulled = false; this.parent.add(this.mesh); this.schreibe(z.kurs, z.s);
  }
  private weg() { if (this.mesh) { this.parent.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; } for (const t of this.tafeln) { this.parent.remove(t); t.geometry.dispose(); } this.tafeln = []; this.kurs = null; }
  /** Stationsnamen an der Wand hinter dem Bahnsteig. */
  private schreibe(k: Kurs, s: number) {
    for (const h of k.halte) {
      if (!h.tief || Math.abs(h.s - s) > VOR + 40) continue; let m = this.schilder.get(h.name); if (!m) this.schilder.set(h.name, m = tafel(h.name));
      for (let d = -30; d <= 30; d += 12) { const p = k.punkt(h.s + d), q = k.punkt(h.s + d + 1), l = Math.hypot(q.x - p.x, q.z - p.z) || 1, lx = (q.z - p.z) / l, lz = -(q.x - p.x) / l, t = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.62), m), o = h.seite * 5.88; t.position.set(p.x + lx * o, p.y + 2.75, p.z + lz * o); t.rotation.y = Math.atan2(-lx * h.seite, -lz * h.seite); this.parent.add(t); this.tafeln.push(t); }
    }
  }
}

function tafel(name: string): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }); if (typeof document === 'undefined') return m;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 152; const g = c.getContext('2d')!; g.fillStyle = '#14365f'; g.fillRect(0, 0, 1024, 152); g.fillStyle = '#ffffff'; g.fillRect(0, 138, 1024, 6); g.font = '600 84px "Segoe UI", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 512, 72, 980);
  m.map = new THREE.CanvasTexture(c); m.map.colorSpace = THREE.SRGBColorSpace; m.map.anisotropy = 4; return m;
}

/** Querschnitt links (+1) und rechts (-1) vom Gleis: Breite, Höhe und Farbe der Wand von unten nach oben; `w` 0 = Strecke, 1 = Bahnsteig. */
function wand(w: number, f: C3): [number, number, C3][] {
  const grau: C3 = [0.36, 0.35, 0.33], dunkel: C3 = [0.2, 0.195, 0.185], hell: C3 = [0.78, 0.77, 0.73], kante: C3 = [0.92, 0.9, 0.84], mix = (a: C3, b: C3): C3 => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * w) as C3, b = (a: number, c: number) => a + (c - a) * w;
  return [[b(1.6, 1.52), -0.2, dunkel], [b(1.95, 1.55), b(-0.1, 0.8), mix(dunkel, grau)], [b(2.2, 1.55), b(0.5, 0.9), mix(grau, kante)], [b(2.2, 1.9), b(0.55, 0.9), mix(grau, kante)], [b(2.2, 2.0), b(0.6, 0.9), mix(grau, [0.5, 0.49, 0.47])], [b(2.2, 5.9), b(1.0, 0.9), mix(grau, [0.5, 0.49, 0.47])], [b(2.22, 5.92), b(1.6, 1.9), mix(grau, f)], [b(2.22, 5.92), b(2.4, 2.35), mix(grau, f)], [b(2.22, 5.92), b(2.6, 2.4), mix(grau, hell)], [b(2.22, 5.92), b(3.7, 3.9), mix(grau, hell)], [b(2.1, 5.6), b(4.9, 4.4), mix(dunkel, hell)], [b(1.5, 1.9), b(5.7, 4.7), mix(dunkel, [0.6, 0.6, 0.58])], [b(0, 1.5), b(6, 5.8), dunkel], [0, 6, dunkel]];
}

export function roehre(k: Kurs, von: number, bis: number): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], a0 = Math.max(0, von), b0 = Math.min(k.laenge, bis), n = Math.ceil((b0 - a0) / SCHRITT);
  type Schnitt = { p: { x: number; y: number; z: number }; lx: number; lz: number; seiten: [number, number, C3][][]; hell: number }; const schnitte: (Schnitt | null)[] = [];
  for (let i = 0; i <= n; i++) {
    const s = a0 + (i / n) * (b0 - a0); if (k.tief[k.index(s)] < 18) { schnitte.push(null); continue; } const p = k.punkt(s), q = k.punkt(s + 1), l = Math.hypot(q.x - p.x, q.z - p.z) || 1, h = k.halte.find((o) => o.tief && Math.abs(o.s - s) < STEIG), w = h ? Math.min(1, (STEIG - Math.abs(h.s - s)) / 2) : 0, lampe = Math.abs((s % 14) - 7) / 7;
    schnitte.push({ p, lx: (q.z - p.z) / l, lz: -(q.x - p.x) / l, seiten: [1, -1].map((o) => wand(h?.seite === o ? w : 0, h ? farbe(h.name) : [0.4, 0.4, 0.4])), hell: Math.max(w * 0.95, 0.3 + 0.7 * lampe ** 2.2) });
  }
  const quad = (a: number[][], c: C3[], h: number[]) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...a[i]); col.push(c[i][0] * h[i], c[i][1] * h[i], c[i][2] * h[i]); } }, at = (s: Schnitt, q: number, y: number) => [s.p.x + s.lx * q, s.p.y + y, s.p.z + s.lz * q];
  const box = (s: Schnitt, t: Schnitt, q0: number, q1: number, y0: number, y1: number, c: C3) => { const e = [1, 1, 1, 1]; quad([at(s, q0, y0), at(s, q1, y0), at(t, q1, y0), at(t, q0, y0)], [c, c, c, c], e); quad([at(s, q0, y0), at(t, q0, y0), at(t, q0, y1), at(s, q0, y1)], [c, c, c, c], e); quad([at(s, q1, y0), at(t, q1, y0), at(t, q1, y1), at(s, q1, y1)], [c, c, c, c], e); };
  for (let i = 0; i < n; i++) {
    const s = schnitte[i], t = schnitte[i + 1]; if (!s || !t) continue; const dk: C3 = [0.17, 0.165, 0.155], stahl: C3 = [0.55, 0.55, 0.56];
    [1, -1].forEach((o, j) => { const u = s.seiten[j], v = t.seiten[j]; for (let m = 1; m < u.length; m++) quad([at(s, o * u[m - 1][0], u[m - 1][1]), at(t, o * v[m - 1][0], v[m - 1][1]), at(t, o * v[m][0], v[m][1]), at(s, o * u[m][0], u[m][1])], [u[m - 1][2], v[m - 1][2], v[m][2], u[m][2]], [s.hell, t.hell, t.hell, s.hell]); });
    quad([at(s, -1.6, -0.2), at(s, 1.6, -0.2), at(t, 1.6, -0.2), at(t, -1.6, -0.2)], [dk, dk, dk, dk], [s.hell, s.hell, t.hell, t.hell]);
    for (const g of [-0.7175, 0.7175]) quad([at(s, g - 0.036, 0), at(s, g + 0.036, 0), at(t, g + 0.036, 0), at(t, g - 0.036, 0)], [stahl, stahl, stahl, stahl], [s.hell, s.hell, t.hell, t.hell]);
    s.seiten.forEach((u, j) => { const o = j ? -1 : 1, steig = u[5][0] > 5; if (steig && i % 3 !== 2) box(s, t, o * 3.0, o * 3.35, 4.42, 4.5, [1.25, 1.22, 1.12]); else if (!steig && i % 7 === 0) box(s, t, o * 2.2, o * 2.12, 3.1, 3.22, [1.3, 1.24, 1.05]); if (!steig) for (const y of [1.3, 1.5, 1.75]) box(s, t, o * 2.21, o * 2.14, y, y + 0.05, [0.12, 0.12, 0.13]); if (steig && i % 5 === 0) box(s, t, o * 4.1, o * 4.5, 0.9, 1.32, [0.42, 0.3, 0.2]); });
  }
  for (const [i, s] of schnitte.entries()) if (s && (i === 0 || i === n)) { const c: C3 = [0.02, 0.02, 0.02]; quad([at(s, -6, -1), at(s, 6, -1), at(s, 6, 7), at(s, -6, 7)], [c, c, c, c], [1, 1, 1, 1]); } // Röhre verliert sich im Dunkeln
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}

/** Blaue Säule mit weißem U am Eingang einer Tunnelhaltestelle, nachts beleuchtet. */
export function uSaeule(n: number): THREE.InstancedMesh {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.25 }), g = new THREE.BoxGeometry(0.72, 0.72, 0.16).translate(0, 2.75, 0), mast = new THREE.BoxGeometry(0.1, 2.4, 0.1).translate(0, 1.2, 0), pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (const [b, um] of [[g, true], [mast, false]] as const) { const q = b.toNonIndexed(), a = q.attributes; for (let i = 0; i < a.position.count; i++) { pos.push(a.position.getX(i), a.position.getY(i), a.position.getZ(i)); nor.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i)); const f = um && Math.abs(a.normal.getZ(i)) > 0.5; uv.push(f ? a.uv.getX(i) : 0.03, f ? a.uv.getY(i) : um ? 0.03 : 0.97); } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; x.fillStyle = '#0b4ea2'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#6f767c'; x.fillRect(0, 0, 10, 10); x.fillStyle = '#ffffff'; x.font = '800 104px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('U', 64, 70); mat.map = mat.emissiveMap = new THREE.CanvasTexture(c); mat.map.colorSpace = THREE.SRGBColorSpace; }
  const m = new THREE.InstancedMesh(o, mat, n); m.castShadow = true; return m;
}
