/**
 * U-Bahn von innen (nachgeladen mit den Bahnen): baut beim Mitfahren Röhre und Stationen um den Zug herum, damit das Fenster unter der Erde etwas zeigt.
 * Die Stücke entstehen aus dem Verlauf der Linie und verschwinden wieder; das Licht steckt in den Farben, damit keine Lampe dazukommt. Die Stationen sind
 * schlicht gehalten (helle Wände, blaues Namensband), sie bilden keine bestimmte Station nach.
 */
import * as THREE from 'three';
import { Gleis, type Kurs, stelle } from './bahnNetz';

/** Länge eines Stücks und der Schritte darin (m); so weit vor und hinter dem Fahrgast wird gebaut. */
const STUECK = 48, SCHRITT = 2, VOR = 200, HINTER = 120;
/** Halbe Länge eines Bahnsteigs, Abstand zum Gegengleis, Kante des Bahnsteigs von der Gleismitte, Lampenabstand in der Röhre (m). */
const STEIG = 52, GEGEN = 4.3, KANTE = 1.45, LAMPE = 14;
type Art = 0 | 1 | -1;
const wand = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });
const schilder = new Map<string, THREE.MeshBasicMaterial>();
/** Blaues Band mit dem Namen der Station. */
function schild(name: string): THREE.MeshBasicMaterial {
  let m = schilder.get(name); if (m) return m; m = new THREE.MeshBasicMaterial({ color: 0x1d4f9c, side: THREE.DoubleSide, fog: false }); schilder.set(name, m); if (typeof document === 'undefined') return m;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 48; const g = c.getContext('2d')!; g.fillStyle = '#1d4f9c'; g.fillRect(0, 0, 1024, 48); g.fillStyle = '#ffffff'; g.font = '600 32px "Segoe UI", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 512, 25, 980);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; m.map = t; m.color.set(0xffffff); return m;
}
/** Begehbare Stationen (`station.ts`): Dort steht keine schematische, und in der Halle keine Röhre. */
type Echt = Pick<import('./station').Stationen, 'hallen'>;
/** Bahnsteig an dieser Stelle: 1 rechts in Fahrtrichtung, -1 links, 0 Röhre. */
export function station(k: Kurs, s: number, echt?: Echt): { art: Art; name: string } { if (echt?.hallen(k).some(([a, b]) => s > a - STEIG && s < b + STEIG)) return { art: 0, name: '' }; for (const h of k.halte) if (Math.abs(h.s - s) < STEIG) return { art: h.rechts ? 1 : -1, name: h.name }; return { art: 0, name: '' }; }

/** Ein Stück Röhre von `s0` bis `s1`. `boden`: Höhe des Wagenbodens über der Schiene. */
function stueck(k: Kurs, s0: number, s1: number, boden: number, echt?: Echt): THREE.Group {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], band: number[] = [], uv: number[] = [], bidx: number[] = []; let name = ''; const f = new THREE.Color();
  const an = (s: number) => { const p = stelle(k, s), a = stelle(k, s - 0.6), b = stelle(k, s + 0.6), l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: p.x, y: p.y, z: p.z, rx: -(b.z - a.z) / l, rz: (b.x - a.x) / l, s }; };
  const licht = (s: number, art: Art) => { if (art) return 0.92; const d = ((s % LAMPE) + LAMPE) % LAMPE, q = Math.min(d, LAMPE - d); return 0.13 + 0.5 * Math.exp(-(q * q) / 9); };
  const hallen = echt?.hallen(k) ?? [];
  for (let s = s0, e = s0; s < s1 - 0.01; s = e) {
    e = Math.min(s1, s + SCHRITT); const halle = hallen.find(([a, b]) => s >= a - 0.01 && s < b - 0.01); if (halle) { e = Math.max(s + 0.01, halle[1]); continue; } for (const [a] of hallen) if (a > s && a < e) e = a;
    const A = an(s), B = an(e), st = station(k, (s + e) / 2, echt), art = st.art, la = licht(s, art), lb = licht(e, art), H = boden - 0.05;
    /** Fläche längs des Gleises zwischen (q0, y0) und (q1, y1); `fest`: leuchtet selbst. */
    const flaeche = (q0: number, y0: number, q1: number, y1: number, farbe: number, fest = 0) => { const i = pos.length / 3; f.setHex(farbe); for (const [P, l] of [[A, la], [B, lb]] as const) for (const [q, y] of [[q0, y0], [q1, y1]] as const) { pos.push(P.x + P.rx * q, P.y + y, P.z + P.rz * q); const v = fest || l; col.push(f.r * v, f.g * v, f.b * v); } idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); };
    /** Querwand am Beginn oder Ende einer Station. */
    const quer = (P: typeof A, q0: number, q1: number, h: number) => { const i = pos.length / 3; f.setHex(0x8d8a82); for (const [q, y] of [[q0, -0.15], [q1, -0.15], [q0, h], [q1, h]] as const) { pos.push(P.x + P.rx * q, P.y + y, P.z + P.rz * q); col.push(f.r * 0.6, f.g * 0.6, f.b * 0.6); } idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); };
    const insel = art < 0, links = art === 0 ? -GEGEN - 2.3 : art > 0 ? -GEGEN - 6.2 : -8.4, rechts = art > 0 ? 6.2 : 2.3, hoch = art ? 4.3 : 4.2;
    flaeche(links, -0.15, rechts, -0.15, art ? 0x4a4845 : 0x55524e); flaeche(links, hoch, rechts, hoch, art ? 0xb9b7b0 : 0x6d6b67); for (const g of insel ? [0] : [0, -GEGEN]) for (const q of [-0.72, 0.72]) flaeche(g + q - 0.035, 0.0, g + q + 0.035, 0.0, 0xb7bcc0);
    if (!art) { for (const q of [links, rechts]) { flaeche(q, -0.15, q, hoch, 0x7a7872); const o = q - Math.sign(q) * 0.05; for (const y of [0.9, 1.15, 1.4]) flaeche(o, y, o, y + 0.09, 0x2c2d2e); } if (Math.abs(((s + 1) % LAMPE) - 1) < 1.01) for (const q of [links + 0.08, rechts - 0.08]) flaeche(q, 2.9, q, 3.08, 0xfff4da, 1.5); continue; }
    /** Bahnsteig von der Kante zur Wand mit weißem Rand, Leitstreifen, Fliesen, Namensband und Leuchten. */
    const steig = (kante: number, w: number) => {
      const r = Math.sign(w - kante), o = w - r * 0.03; flaeche(kante, -0.15, kante, H, 0x77746d); flaeche(kante, H, w, H, 0xa39e94); flaeche(kante, H + 0.01, kante + r * 0.18, H + 0.01, 0xf2f0ea); flaeche(kante + r * 0.75, H + 0.01, kante + r * 1.05, H + 0.01, 0xdedbd2); flaeche(w, H, w, hoch, Math.floor(s / 6) % 2 ? 0xd9d5ca : 0xd2cdc1); flaeche(o, H, o, H + 0.16, 0x4b4a47);
      flaeche(kante + r * 0.9, hoch - 0.04, kante + r * 1.15, hoch - 0.04, 0xfffbf0, 1.6); if (Math.abs(((s - s0) % 12) - 4) < 0.5) for (const [y0, q0, q1] of [[0.45, 0.35, 0.8], [0.8, 0.33, 0.37]] as const) flaeche(w - r * q0, H + y0, w - r * q1, H + (q1 - q0 > 0.1 ? y0 : y0 - 0.35), 0x3b5f8a);
      const i = band.length / 3; for (const P of [A, B]) for (const y of [H + 1.85, H + 2.3]) { band.push(P.x + P.rx * (o - r * 0.02), P.y + y, P.z + P.rz * (o - r * 0.02)); uv.push(((P.s - k.halte[0].s) / 9.6) * -r, y > H + 2 ? 1 : 0); } bidx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    };
    name = st.name; if (insel) { steig(-KANTE, links); flaeche(rechts, -0.15, rechts, hoch, 0xb9b4a8); } else { steig(KANTE, rechts); steig(-GEGEN - KANTE, links); }
    if (!station(k, s - 1, echt).art) { quer(A, 2.3, 6.2, hoch); quer(A, -GEGEN - 2.3, links, hoch); } if (!station(k, e + 1, echt).art) { quer(B, 2.3, 6.2, hoch); quer(B, -GEGEN - 2.3, links, hoch); }
  }
  const g = new THREE.Group(), netz = (p: number[], i: number[], m: THREE.Material, a: [string, number[], number][]) => { const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); for (const [n, w, c] of a) o.setAttribute(n, new THREE.Float32BufferAttribute(w, c)); o.setIndex(i); g.add(new THREE.Mesh(o, m)); };
  netz(pos, idx, wand, [['color', col, 3]]); if (band.length) netz(band, bidx, schild(name), [['uv', uv, 2]]); return g;
}

/** Hält die Röhre um den mitfahrenden Spieler bereit. */
export class Roehre {
  private da = new Map<string, THREE.Group>(); /** Kein Portal in Sichtweite: Von oben ist nichts zu sehen. */ tief = false;
  constructor(private scene: THREE.Object3D, private echt?: Echt) {}
  /** `k` null: Der Spieler fährt nicht mit. `s`: Wegmeter seines Wagens. Liefert, ob er unter der Erde ist. */
  update(k: Kurs | null, s = 0, boden = 1): boolean {
    const braucht = new Map<string, number>(); if (k) for (let i = Math.max(0, Math.floor((s - HINTER) / STUECK)); i * STUECK < Math.min(k.lang, s + VOR); i++) braucht.set(`${k.nr}:${i}`, i); for (const [n, g] of this.da) if (!braucht.has(n)) { g.removeFromParent(); g.traverse((o) => { if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose(); }); this.da.delete(n); }
    this.tief = false; if (!k) return false; let neu = 0; const tief = (m: number) => m >= 0 && m <= k.lang && !!(k.art[stelle(k, m).i] & Gleis.tunnel);
    for (const [n, i] of [...braucht].sort((a, b) => Math.abs((a[1] + 0.5) * STUECK - s) - Math.abs((b[1] + 0.5) * STUECK - s))) {
      if (this.da.has(n)) continue; if (neu >= (this.da.size < 3 ? 3 : 1)) break; let a = Math.max(0, i * STUECK), b = Math.min(k.lang, (i + 1) * STUECK); while (a < b && !tief(a + 0.5)) a += SCHRITT; while (b > a && !tief(b - 0.5)) b -= SCHRITT; const g = b - a > 1 ? stueck(k, a, b, boden, this.echt) : new THREE.Group(); this.scene.add(g); this.da.set(n, g); neu++;
    }
    this.tief = tief(s); for (let m = -60; m <= 75 && this.tief; m += 15) if (!tief(s + m)) this.tief = false; return tief(s);
  }
  private licht = new WeakMap<THREE.Object3D, boolean>();
  /** Blendet für ein Bild alles außer Röhre, Bahnen und Lichtern aus (die Zahl der Lichter muss gleich bleiben); liefert den Rückweg. */
  allein(szene: THREE.Object3D, bahnen: readonly THREE.Object3D[]): () => void {
    const bleibt = new Set<THREE.Object3D>([...this.da.values(), ...bahnen]), aus: THREE.Object3D[] = []; for (const o of szene.children) { if (!o.visible || bleibt.has(o)) continue; let l = this.licht.get(o); if (l === undefined) { l = false; o.traverse((q) => { if ((q as THREE.Light).isLight) l = true; }); this.licht.set(o, l); } if (!l) { o.visible = false; aus.push(o); } }
    return () => { for (const o of aus) o.visible = true; };
  }
  get anzahl() { return [...this.da.values()].filter((g) => g.children.length).length; }
}
