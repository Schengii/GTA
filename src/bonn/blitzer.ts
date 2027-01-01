/**
 * Blitzer in Bonn (nachgeladen): stellt die Messstellen aus `blitzerplan.ts` in der Nähe des Spielers auf (Säule, Tunnelgerät, Messwagen mit Stativ, Anhänger),
 * misst jeden Wagen, der über die Linie fährt, und löst aus, wenn er nach Abzug der Toleranz zu schnell war. Der Blitz ist eine Leuchtfläche ohne eigenes Licht.
 */
import * as THREE from 'three';
import { type Verstoss, verstoss } from '../gameplay/bussgeld';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { type Collider, groundHeight } from '../world/city';
import { CHUNK_SIZE } from '../world/dims';
import { type Messstelle, festeStellen, mobilePlaetze, mobileStellen, steht, ueberLinie } from './blitzerplan';
import type { TrafficNet } from './trafficNet';
import { stueck } from './werkzeug';

const NAH = 260, WEG = 320;
const MESSWAGEN: VehicleSpec = { ...VEHICLE_SPECS.van, name: 'Messwagen', color: 0x7d8790, fixedColor: true };
/** Leuchtfläche: Mitte hell, zum Rand schwarz (addiert sich auf). */
export const blitzLicht = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
function schein(): THREE.BufferGeometry { const g = new THREE.CircleGeometry(1, 20), n = g.getAttribute('position').count, c = new Float32Array(n * 3); c.set([1, 0.72, 0.62], 0); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
export const blitzerMuster = () => new THREE.Mesh(schein(), blitzLicht);
/** Dauer eines Blitzes (s): zwei kurze Stöße. */
const DAUER = 0.26, stoss = (t: number) => (t < 0.07 || (t > 0.13 && t < 0.2) ? 1 : 0);
/** Höhe und seitliche Lage des Blitzfelds je Bauart. */
const FELD = { saeule: [0, 2.2, -0.35], tunnel: [0.42, 3.5, -0.2], wagen: [-0.75, 1.2, -0.05], anhaenger: [-0.2, 1.12, -1.6] } as const;

export interface BlitzerLage { px: number; pz: number; stunde: number; fahrzeuge: Vehicle[]; eigener: Vehicle | null }
export interface BlitzerEnv {
  /** Der Spieler wurde geblitzt. */ geblitzt(v: Verstoss, m: Messstelle, wagen: Vehicle): void;
  /** Auslösegeräusch bei (x, z). */ klick(x: number, z: number): void;
  /** Dieser Stellplatz bleibt frei. */ sperre(id: string): void;
}
type Stadt = Pick<ChunkManager, 'has' | 'extraColliders' | 'pushOutCircle' | 'parkingNear'>;
interface Stand { m: Messstelle; geraet: THREE.Group; cols: Collider[]; wagen: Vehicle | null; wx: number; wz: number; y: number; licht: THREE.Mesh; t: number }

export class Blitzer {
  private fest: Messstelle[]; private plaetze: ReturnType<typeof mobilePlaetze>; private mobil: Messstelle[] = []; private da: Stand[] = []; private zu = new Set<string>(); private takt = 0; private uhr = -1; private zeit = 0; private zuletzt = new WeakMap<Vehicle, { m: Messstelle; bis: number }>();
  /** Bisher ausgelöst (Tests). */ fotos = 0;
  constructor(private scene: THREE.Object3D, private city: Stadt, private net: TrafficNet, private env: BlitzerEnv, public tag = Math.floor(Date.now() / 864e5) % 9973) { this.fest = festeStellen(net); this.plaetze = mobilePlaetze(net); this.neuerTag(); }
  get stellen(): readonly Messstelle[] { return [...this.fest, ...this.mobil]; }
  get stehend(): readonly Stand[] { return this.da; }
  private neuerTag() { this.mobil = mobileStellen(this.net, this.plaetze, this.tag); this.zu.clear(); }
  /** Baut alles neu auf (Wasserstand geändert). */
  neu(fahrzeuge: Vehicle[] = []) { for (const s of [...this.da]) this.ab(s, fahrzeuge); this.zu.clear(); }

  private stelle(m: Messstelle, r: number, v: number) { return { x: m.x + m.tx * v - m.tz * r, z: m.z + m.tz * v + m.tx * r }; }
  private geladen(m: Messstelle) { return this.city.has(`${Math.floor(m.x / CHUNK_SIZE)},${Math.floor(m.z / CHUNK_SIZE)}`); }
  /** Platz am rechten Rand: zuerst eine Parklücke, sonst der Gehweg; `null` = nirgends frei. */
  private platz(m: Messstelle, wagen: readonly Vehicle[]): { r: number; v: number; id?: string } | null {
    for (const q of this.city.parkingNear(m.x, m.z, 34)) {
      const dx = q.x - m.x, dz = q.z - m.z, v = dx * m.tx + dz * m.tz, r = -dx * m.tz + dz * m.tx; if (q.spec || q.model || v < 4 || v > 32 || r < m.rand - 0.6 || r > m.rand + 2.6 || Math.abs(Math.sin(q.heading - m.heading)) > 0.12) continue; return { r, v, id: q.id };
    }
    for (const v of [9, 15, 21, 27, 4]) for (const r of [m.rand + 1.35, m.rand + 2.2, m.rand + 3.2]) { if ([-2.2, 0, 2.2, -5].every((d) => { const w = this.stelle(m, r, v + d); return !this.city.pushOutCircle(w.x, w.z, 0.95) && !wagen.some((o) => Math.hypot(o.x - w.x, o.z - w.z) < 3); })) return { r, v }; }
    return null;
  }
  private auf(m: Messstelle, wagen: Vehicle[]): Stand | null {
    const mobil = m.art === 'wagen' || m.art === 'anhaenger', ort = mobil ? this.platz(m, wagen) : { r: m.rand + (m.art === 'tunnel' ? 0.75 : 0.9), v: 7 }; if (!ort) return null; if ('id' in ort && ort.id) this.env.sperre(ort.id as string);
    const p = this.stelle(m, ort.r, ort.v), y = groundHeight(p.x, p.z, m.art === 'tunnel' ? -100 : Infinity), geraet = new THREE.Group(), cols: Collider[] = []; geraet.name = `Blitzer ${m.name}`; geraet.position.set(p.x, y, p.z); geraet.rotation.y = m.heading;
    const hart = (v: number, r: number, h: number, dr = 0) => { const w = this.stelle(m, ort.r + dr, ort.v + v); cols.push({ x: w.x, z: w.z, r, h, y } as Collider); }; let auto: Vehicle | null = null;
    if (m.art === 'saeule') { geraet.add(stueck('VK-saeule')); hart(0, 0.4, 2.6); } else if (m.art === 'tunnel') { const g = stueck('VK-tunnel'); g.position.y = 3.6; geraet.add(g); }
    else if (m.art === 'anhaenger') { geraet.add(stueck('VK-anhaenger')); hart(-0.9, 0.8, 1.6); hart(0.9, 0.8, 1.6); }
    else { // Messwagen: ein echtes Fahrzeug, davor Sensor und Blitz auf Stativen
      auto = new Vehicle(MESSWAGEN, p.x, p.z, m.heading); this.scene.add(auto.group); wagen.push(auto); const s = stueck('VK-stativ'); s.position.set(0.35, 0, -4); geraet.add(s); hart(-4, 0.3, 1.1, -0.35); hart(-3.9, 0.3, 1.2, 0.4);
    }
    const [lx, ly, lz] = FELD[m.art], licht = new THREE.Mesh(blitzGeo, blitzLicht); licht.position.set(lx + (m.art === 'wagen' ? 0.35 : 0), ly, lz - 0.15 - (m.art === 'wagen' ? 4 : 0)); licht.visible = false; geraet.add(licht);
    this.scene.add(geraet); this.city.extraColliders.push(...cols); const st: Stand = { m, geraet, cols, wagen: auto, wx: p.x, wz: p.z, y, licht, t: 9 }; this.da.push(st); return st;
  }
  private ab(s: Stand, wagen: Vehicle[]) {
    this.scene.remove(s.geraet); const l = this.city.extraColliders, weg = new Set(s.cols); let n = 0; for (const c of l) if (!weg.has(c)) l[n++] = c; l.length = n; this.da.splice(this.da.indexOf(s), 1);
    const v = s.wagen; if (v && !v.wrecked && Math.hypot(v.x - s.wx, v.z - s.wz) < 1.2) { this.scene.remove(v.group); const i = wagen.indexOf(v); if (i >= 0) wagen.splice(i, 1); } else if (v) v.disposable = true;
  }
  update(dt: number, u: BlitzerLage) {
    this.zeit += dt;
    if (this.uhr >= 0 && u.stunde < this.uhr - 12) { this.tag++; for (const s of this.da.filter((q) => q.m.key.startsWith('mobil'))) if (Math.hypot(s.m.x - u.px, s.m.z - u.pz) > 120) this.ab(s, u.fahrzeuge); this.neuerTag(); } this.uhr = u.stunde;
    if ((this.takt -= dt) <= 0) {
      this.takt = 0.5; for (const s of [...this.da]) { const d = Math.hypot(s.m.x - u.px, s.m.z - u.pz); if (d > WEG || !this.geladen(s.m) || (!steht(s.m.art, u.stunde) && d > 90)) this.ab(s, u.fahrzeuge); }
      for (const m of [...this.fest, ...this.mobil]) { if (this.zu.has(m.key) || !steht(m.art, u.stunde) || Math.hypot(m.x - u.px, m.z - u.pz) > NAH || this.da.some((q) => q.m.key === m.key) || !this.geladen(m)) continue; if (!this.auf(m, u.fahrzeuge)) this.zu.add(m.key); break; }
    }
    for (const s of this.da) {
      s.t += dt; s.licht.visible = s.t < DAUER && stoss(s.t) > 0; if (s.licht.visible) s.licht.scale.setScalar(s.t < 0.1 ? 2.6 : 3.4);
      if (s.wagen && (s.wagen.wrecked || Math.hypot(s.wagen.x - s.wx, s.wagen.z - s.wz) > 1.2)) continue;
      for (const v of u.fahrzeuge) if (v.speed > 6 && Math.abs(v.x - s.m.x) < 12 && Math.abs(v.z - s.m.z) < 12 && (s.m.art !== 'tunnel' || Math.abs(v.group.position.y - s.y) < 3) && ueberLinie(s.m, v.x, v.z, v.vx, v.vz, dt)) this.miss(s, v, v === u.eigener);
    }
  }
  private miss(s: Stand, v: Vehicle, eigener: boolean) {
    const z = this.zuletzt.get(v); if (z?.m === s.m && this.zeit < z.bis) return; const q = verstoss(v.speed * 3.6, s.m.erlaubt, s.m.innerorts); if (!q || (!eigener && q.zuviel < 6)) return; this.zuletzt.set(v, { m: s.m, bis: this.zeit + 8 });
    this.fotos++; s.t = 0; this.env.klick(s.m.x, s.m.z); if (eigener) this.env.geblitzt(q, s.m, v);
  }
}
const blitzGeo = schein();
