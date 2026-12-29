/**
 * Linienbusse in Bonn (nachgeladen): Wo nach Fahrplan (`busNetz.ts`) gerade ein Bus in der Nähe wäre, setzt `BonnBusse` einen echten ein. Er fährt den Weg seiner Linie über die
 * Streifen des Verkehrsnetzes, hält an seinen Haltestellen und zeigt Linie und Ziel. Fahrgäste und Mitfahrt laufen über die gemeinsamen Teile des Spiels.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DestSign, signPlane } from '../trains/destSign';
import { loadModels } from '../vehicles/carData';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import { type Limit, brakeTo } from '../traffic/pathDriver';
import { groundHeight } from '../world/city';
import type { ChunkManager } from '../world/chunkManager';
import type { Pt } from '../traffic/lanePath';
import { type BusHalt, type BusLinie, HALT, abfahrt, readBus, streifen, unterwegs } from './busNetz';
import busUrl from './stadtbus.bin?url';
import { type Angebot, angebote } from './linienfahrt';
import { BonnDriver, type BonnTraffic } from './traffic';

/** Zwölf Meter langer Niederflurbus (`scripts/blender/bonn_busse.py`). */
export const STADTBUS: VehicleSpec = { ...VEHICLE_SPECS.bus, name: 'Stadtbus', length: 12, width: 2.55, bodyH: 2.47, color: 0xd01c28, style: 'stadtbus' };
/** Achtzehn Meter lang sind Vorderwagen und Nachläufer zusammen; der Balg gehört noch zu den zwölf Metern des Vorderwagens. */
const gelenk = (name: string, color: number) => ({ vorn: { ...STADTBUS, name: `${name}-Gelenk`, color }, hinten: { ...STADTBUS, name: `${name}-Heck`, color, length: 6.8 } });
const STADT_GELENK = gelenk('Stadtbus', STADTBUS.color), REGIONAL: VehicleSpec = { ...STADTBUS, name: 'Regionalbus', color: 0xeef1f0 }, REGIONAL_GELENK = gelenk('Regionalbus', 0x2f8f8c);
/** Linien mit Gelenkbussen (Fotos vom September 2026); Linien ab 600 und die Nachtbusse fährt der Stadtverkehr, die übrigen der Regionalverkehr. */
const LANG = /^(601|602|604|610|611|800)$/;
export function wagenDer(linie: string): { vorn: VehicleSpec; hinten: VehicleSpec | null } { const stadt = /^(6\d\d|N\d+)$/.test(linie); return LANG.test(linie) ? (stadt ? STADT_GELENK : REGIONAL_GELENK) : { vorn: stadt ? STADTBUS : REGIONAL, hinten: null }; }
const tafeln: Record<string, THREE.BufferGeometry> = {};
/** Zielanzeigen: vorn über der Scheibe (folgt ihrer Wölbung), rechts über dem Fenster hinter der ersten Tür, hinten nur die Nummer. */
function anzeigen(teil: 'ganz' | 'vorn' | 'heck'): THREE.BufferGeometry {
  if (tafeln[teil]) return tafeln[teil]; const vorn = new THREE.PlaneGeometry(1.95, 0.34, 8, 1), p = vorn.getAttribute('position'), uv = vorn.getAttribute('uv');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x, y + 2.59, 5.812 - y * 0.11 - 0.07 * (x / 1.275) ** 2); uv.setY(i, uv.getY(i) * 0.5 + 0.5); } vorn.computeVertexNormals();
  const heck = signPlane(0, 2.1, teil === 'heck' ? -3.385 : -5.985, 0.44, 0.26, Math.PI, 0), u = heck.getAttribute('uv'); for (let i = 0; i < u.count; i++) u.setX(i, 0.01 + u.getX(i) * 0.2);
  return (tafeln[teil] = teil === 'heck' ? heck : mergeGeometries([vorn, signPlane(-1.252, 2.58, 3.4, 1.5, 0.24, -Math.PI / 2, 1), ...(teil === 'ganz' ? [heck] : [])])!);
}
/** So viele Linienbusse fahren höchstens gleichzeitig; Abstände (m) vom Spieler, in denen einer auftaucht. */
const HOECHSTENS = 5, AB = 55, BIS = 250;
/** Seitlicher Abstand (m), den der Bus an der Haltestelle nach rechts rückt. */
const RAN = 0.8;
/** Halt für die Fahrgäste und die Karte: Stelle des Busses, Fahrtrichtung, Abstand der Wartenden von der Wagenmitte. */
export interface HaltOrt { x: number; z: number; dx: number; dz: number; n: number; y: number; q: number; name: string }

/** Gelenk (m hinter der Mitte des Vorderwagens), Lage von Gelenk und Achse im Nachläufer. */
const GELENK = -4.65, VORNE = 3.95, ACHSE = -0.15;
const balgMat = new THREE.MeshLambertMaterial({ color: 0x33363a });
/** Umriss des Faltenbalgs (x, y) und Zahl der Falten. */
const BALG: readonly [number, number][] = [[-1.13, 0.42], [-1.2, 0.6], [-1.2, 2.5], [-1.02, 2.74], [1.02, 2.74], [1.2, 2.5], [1.2, 0.6], [1.13, 0.42]], FALTEN = 26;
/** Nachläufer eines Gelenkbusses: Er steht als eigener Wagen in der Fahrzeugliste, hängt aber am Gelenk und folgt mit seiner Achse. */
export class Nachlaeufer {
  readonly wagen: Vehicle;
  private balg: THREE.Mesh;
  private knick = 9;
  private rel = new THREE.Matrix4();
  constructor(readonly zug: Vehicle, spec: VehicleSpec) {
    const s = Math.sin(zug.heading), c = Math.cos(zug.heading), d = GELENK - VORNE; this.wagen = new Vehicle(spec, zug.x + s * d, zug.z + c * d, zug.heading); this.wagen.group.position.y = zug.group.position.y; this.wagen.towedBy = zug; this.wagen.seat = null;
    const n = BALG.length, geo = new THREE.BufferGeometry(), idx: number[] = []; geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * (FALTEN + 1) * 6), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * (FALTEN + 1) * 6), 3));
    for (let k = 0; k < FALTEN; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n, o = n * (FALTEN + 1); idx.push(a, b, a + n, b, b + n, a + n, o + a, o + a + n, o + b, o + b, o + a + n, o + b + n); } geo.setIndex(idx); // außen und innen
    this.balg = new THREE.Mesh(geo, balgMat); this.balg.frustumCulled = false; zug.group.add(this.balg); this.folge(0);
  }
  /** Stelle des Gelenks. */
  folge(dt: number) {
    const v = this.zug, w = this.wagen; if (w.towedBy !== v) return; const hx = v.x + Math.sin(v.heading) * GELENK, hz = v.z + Math.cos(v.heading) * GELENK;
    const ax = w.x + Math.sin(w.heading) * ACHSE, az = w.z + Math.cos(w.heading) * ACHSE; let h = Math.atan2(hx - ax, hz - az), q = h - v.heading; q -= Math.round(q / (2 * Math.PI)) * 2 * Math.PI; h = v.heading + Math.max(-0.9, Math.min(0.9, q)); // weiter knickt das Gelenk nicht
    w.heading = h; w.x = hx - Math.sin(h) * VORNE; w.z = hz - Math.cos(h) * VORNE; w.vx = v.vx; w.vz = v.vz; const bx = w.x + Math.sin(h) * ACHSE, bz = w.z + Math.cos(h) * ACHSE;
    w.rollWheels((bx - ax) * Math.sin(h) + (bz - az) * Math.cos(h)); if (Math.abs(w.group.position.y - v.group.position.y) > 2.2) w.group.position.y = v.group.position.y; w.sync(dt); this.ziehharmonika(q);
  }
  private ziehharmonika(q: number) {
    const v = this.zug.group, w = this.wagen.group; v.updateMatrixWorld(); w.updateMatrixWorld(); const m = this.rel.copy(v.matrixWorld).invert().multiply(w.matrixWorld), neu = q + m.elements[13] * 2 + m.elements[9]; if (Math.abs(neu - this.knick) < 0.004) return; this.knick = neu;
    const p = this.balg.geometry.getAttribute('position') as THREE.BufferAttribute, n = BALG.length, o = n * (FALTEN + 1), e = VORNE - 0.52, u = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let k = 0; k <= FALTEN; k++) for (let i = 0; i < n; i++) {
      const t = k / FALTEN, f = k % 2 ? 0.93 : 1.0, x = BALG[i][0] * f, y = 1.58 + (BALG[i][1] - 1.58) * f, s = 0.32; // Bezierkurve mit geraden Enden: außen gestreckt, innen gestaucht
      a.set(x, y, -4.1); b.set(x, y, e).applyMatrix4(m); u.set(0, 0, 0).addScaledVector(a, (1 - t) ** 3); a.z -= s; u.addScaledVector(a, 3 * t * (1 - t) ** 2).addScaledVector(b, t ** 3); b.set(x, y, e + s).applyMatrix4(m); u.addScaledVector(b, 3 * t * t * (1 - t)); p.setXYZ(k * n + i, u.x, u.y, u.z); p.setXYZ(o + k * n + i, u.x, u.y, u.z);
    }
    p.needsUpdate = true; this.balg.geometry.computeVertexNormals();
  }
  ende() { this.balg.removeFromParent(); this.balg.geometry.dispose(); }
}

/** Zu welchem Fahrer ein Linienbus gehört (hat), auch nachdem ihn der Spieler übernommen hat. */
const vonLinie = new WeakMap<Vehicle, BusFahrer>();

export class BusFahrer extends BonnDriver {
  /** Nachläufer, falls es ein Gelenkbus ist. */
  hinten: Nachlaeufer | null = null;
  /** Nächster Halt der Linie. */
  h: number;
  /** Rest der Haltezeit (s). */
  dwell = 0;
  /** Am letzten Halt sind alle ausgestiegen: fährt leer weiter und verschwindet, sobald niemand hinsieht. */
  fertig = false;
  readonly schild = new DestSign();

  constructor(v: Vehicle, traffic: BonnTraffic, readonly linie: BusLinie, readonly fahrt: string, i: number, s: number) {
    let k = i; super(v, traffic.roads, linie.lanes[i], s, Math.random, () => linie.lanes[++k]); // hinter der Endstation sucht er sich den Weg selbst
    const at = linie.m[i] + s; this.h = linie.halte.findIndex((h) => h.at > at + 6); if (this.h < 0) this.h = linie.halte.length - 1;
    vonLinie.set(v, this); v.group.add(new THREE.Mesh(anzeigen(v.spec.name.endsWith('Gelenk') ? 'vorn' : 'ganz'), this.schild.material)); this.schild.set(linie.linie, linie.nach);
  }
  /** Hängt den Nachläufer an. */
  kupple(spec: VehicleSpec) { this.hinten = new Nachlaeufer(this.vehicle, spec); this.hinten.wagen.group.add(new THREE.Mesh(anzeigen('heck'), this.schild.material)); return this.hinten; }
  override step(dt: number, world: ChunkManager | null, others: Vehicle[], peds: Pt[], time?: number) { const w = this.hinten?.wagen; super.step(dt, world, w ? others.filter((o) => o !== w) : others, peds, time); }
  ende() { this.schild.dispose(); }
  get halt(): BusHalt { return this.linie.halte[this.h]; }
  get letzter() { return this.h >= this.linie.halte.length - 1; }
  /** Meter bis zum nächsten Halt; unendlich, solange er weit voraus liegt. */
  get bis(): number { const h = this.halt, l = this.linie.lanes[h.i], leg = this.route.legs.find((q) => q.lane === l && q.s0 < Infinity && q.s0 + q.len > this.s - 4); return leg ? leg.s0 + h.s - this.s : Infinity; }

  private weiter() { if (!this.letzter) { this.h++; return; } this.fertig = true; this.schild.set('', 'Betriebsfahrt'); }
  protected halte(dt: number, fs: number, limit: Limit) {
    const v = this.vehicle; for (const w of this.hinten ? [v, this.hinten.wagen] : [v]) w.setBusDoors(this.dwell > 0 && Math.abs(fs) < 0.4, dt); if (this.fertig) { this.stuck = true; this.ran = 0; return; } const d = this.bis; this.ran = this.dwell > 0 || d < 26 ? RAN : 0;
    if (this.dwell > 0) { limit(0, 'dwell', true); if (Math.abs(fs) < 0.4 && (this.dwell -= dt) <= 0) this.weiter(); return; }
    if (d < -5) { this.weiter(); return; } // vorbeigeschoben worden
    if (d < 70) { limit(brakeTo(d + 0.2, 0), 'dwell'); if (d < 1.4 && Math.abs(fs) < 0.6) this.dwell = HALT * (this.letzter ? 2 : 0.8 + Math.random() * 0.5); }
  }
}

export class BonnBusse {
  /** Nachläufer aller Gelenkbusse, auch solcher, die der Spieler übernommen hat. */
  private hinten: Nachlaeufer[] = [];
  private folgen(dt: number) {
    const { vehicles, scene } = this.traffic; for (const n of [...this.hinten]) { if (vehicles.includes(n.zug) && vehicles.includes(n.wagen)) { n.folge(dt); continue; } n.ende(); if (vehicles.includes(n.wagen) && !n.wagen.wrecked) { vehicles.splice(vehicles.indexOf(n.wagen), 1); scene.remove(n.wagen.group); } this.hinten.splice(this.hinten.indexOf(n), 1); }
  }
  private uhr = Math.random() * 3000;
  private nacht = 0;
  private timer = 0;
  /** Fahrten, deren Bus schon wieder weg ist, solange der Fahrplan sie noch hier führt. */
  private vorbei = new Set<string>();
  private orte: { l: BusLinie; h: number; o: HaltOrt | null; x: number; z: number }[] = [];
  private felder = new Map<string, typeof this.orte>();
  constructor(readonly linien: BusLinie[], private traffic: BonnTraffic) {
    for (const l of linien) l.halte.forEach((h, k) => { const q = traffic.roads.at(l.lanes[h.i], h.s), e = { l, h: k, o: null, x: q.x, z: q.z }, f = `${Math.floor(q.x / 120)},${Math.floor(q.z / 120)}`; this.orte.push(e); (this.felder.get(f) ?? this.felder.set(f, []).get(f)!).push(e); });
  }
  /** Fahrer der Busse, die gerade unterwegs sind. */
  get fahrer(): BusFahrer[] { return this.traffic.drivers.filter((d): d is BusFahrer => d instanceof BusFahrer); }

  update(dt: number, px: number, pz: number, nacht: number, seen: (x: number, z: number, far: number) => boolean) {
    this.folgen(dt); this.uhr += dt; this.nacht = nacht; if ((this.timer -= dt) > 0) return; this.timer = 0.5;
    const da = this.fahrer, aktiv = new Set(da.map((d) => d.fahrt)), hier = new Set<string>(); for (const d of da) this.vorbei.add(d.fahrt); let frei = HOECHSTENS - da.length;
    const zu = this.traffic.roads.graph.zu; for (const l of this.linien) if (!zu || !l.lanes.some((q) => zu[q >> 1])) for (const f of unterwegs(l, this.uhr, nacht)) {
      const { i, s } = streifen(l, f.at), p = this.traffic.roads.at(l.lanes[i], s), d = Math.hypot(p.x - px, p.z - pz); if (d > BIS + 60) continue; const id = `${l.nr}/${f.fahrt}`; hier.add(id);
      if (frei <= 0 || aktiv.has(id) || this.vorbei.has(id) || d < AB || d > BIS || f.at > l.halte[l.halte.length - 1].at - 40 || seen(p.x, p.z, 230)) continue;
      const w = wagenDer(l.linie), b = this.traffic.einsetzen(w.vorn, l.lanes[i], s, (v) => new BusFahrer(v, this.traffic, l, id, i, s)); if (!b) continue; frei--;
      if (w.hinten) { const n = b.kupple(w.hinten); this.hinten.push(n); this.traffic.scene.add(n.wagen.group); this.traffic.vehicles.push(n.wagen); }
    }
    for (const id of this.vorbei) if (!hier.has(id) && !aktiv.has(id)) this.vorbei.delete(id);
  }

  private nah(x: number, z: number, r: number) { const out: typeof this.orte = []; for (let a = Math.floor((x - r) / 120); a <= Math.floor((x + r) / 120); a++) for (let b = Math.floor((z - r) / 120); b <= Math.floor((z + r) / 120); b++) for (const e of this.felder.get(`${a},${b}`) ?? []) if (Math.hypot(e.x - x, e.z - z) < r) out.push(e); return out; }
  private ort(e: (typeof this.orte)[0]): HaltOrt {
    if (e.o) return e.o; const net = this.traffic.roads, h = e.l.halte[e.h], lane = e.l.lanes[h.i], p = net.at(lane, h.s), w = net.way(lane), off = this.traffic.mitte(lane) + RAN, x = p.x - p.tz * off, z = p.z + p.tx * off, q = Math.max(2.4, Math.min(6, Math.max(w.w / 20 - off + 1.1, (h.x - x) * -p.tz + (h.z - z) * p.tx)));
    return (e.o = { x, z, dx: p.tx, dz: p.tz, q, n: Math.abs(Math.round(h.x * 7 + h.z * 13)) % 4, y: 0, name: h.name });
  }
  /** Für den Spieler am Steuer (`linienfahrt.ts`): Linien, die hier halten; Linie und nächster Halt eines übernommenen Linienbusses; Stelle des Busses am Halt. */
  linienNah(x: number, z: number, r: number): Angebot[] { return angebote(this.nah(x, z, r).map((e) => { const o = this.ort(e); return { l: e.l, h: e.h, d: Math.hypot(o.x - x, o.z - z) }; }), this.nacht > 0.6); }
  uebernommen(v: Vehicle): { l: BusLinie; h: number } | null { const f = vonLinie.get(v); return f && !f.fertig ? { l: f.linie, h: f.h } : null; }
  /** Zielanzeige eines Linienbusses, den der Spieler fährt. */
  zeige(v: Vehicle, l: BusLinie) { vonLinie.get(v)?.schild.set(l.linie, l.nach); }
  haltOrt(l: BusLinie, h: number): HaltOrt { return this.ort(this.orte.find((e) => e.l === l && e.h === h)!); }
  /** Haltestellen im Umkreis, je Steig eine. */
  halteNah(x: number, z: number, r: number): HaltOrt[] { const out: HaltOrt[] = []; for (const e of this.nah(x, z, r)) { const o = this.ort(e); if (!out.some((q) => Math.hypot(q.x - o.x, q.z - o.z) < 14 && q.dx * o.dx + q.dz * o.dz > 0)) { if (r < 120) o.y = groundHeight(o.x - o.dz * o.q, o.z + o.dx * o.q); out.push(o); } } return out; }

  /** Tafel an der Haltestelle: Name und die nächsten Abfahrten. */
  prompt(x: number, z: number): { hint: string; car: null } | null {
    let nah: (typeof this.orte)[0] | null = null, d0 = 7; for (const e of this.nah(x, z, 14)) { const o = this.ort(e), d = Math.hypot(o.x - o.dz * o.q - x, o.z + o.dx * o.q - z); if (d < d0) { d0 = d; nah = e; } } if (!nah) return null; const o = this.ort(nah), an = new Map<string, number>();
    for (const e of this.nah(o.x, o.z, 14)) { const q = this.ort(e); if (q.dx * o.dx + q.dz * o.dz < 0) continue; let t = abfahrt(e.l, e.h, this.uhr, this.nacht); for (const f of this.fahrer) if (f.linie === e.l && f.h <= e.h && !f.fertig) { const w = f.h === e.h && f.dwell > 0 ? 0 : Math.max(1, e.l.halte[e.h].ab - e.l.halte[f.h].ab + (f.bis < Infinity ? f.bis / 7 : 15)); t = Math.min(t, w); } if (t < Infinity) { const k = `${e.l.linie} nach ${e.l.nach}`; an.set(k, Math.min(an.get(k) ?? Infinity, t)); } }
    const text = [...an].sort((a, b) => a[1] - b[1]).slice(0, 3).map(([k, t]) => `${k} ${t < 8 ? 'fährt ein' : `in etwa ${t < 90 ? `${Math.max(10, Math.round(t / 10) * 10)} s` : `${Math.round(t / 60)} min`}`}`); return { hint: `${o.name}${text.length ? ` · ${text.join(' · ')}` : ' · zurzeit kein Bus'}`, car: null };
  }
  /** Für die Mitfahrt: Linie, nächster Halt und Entfernung dorthin. */
  info(v: Vehicle): { label: string; name: string; d: number; steht: boolean; letzter: boolean; ende: boolean } | null { const f = this.fahrer.find((q) => q.vehicle === v); if (!f) return null; const d = f.bis; return { label: `Bus ${f.linie.linie} nach ${f.linie.nach}`, name: f.halt.name, d: d < Infinity ? Math.max(0, d) : Math.max(0, f.halt.at - f.linie.m[Math.max(0, f.linie.lanes.indexOf(f.route.legs[0].lane))]), steht: f.dwell > 0, letzter: f.letzter, ende: f.fertig || (f.letzter && f.dwell > 0 && f.dwell < 3) }; }
}
export const ladeBusse = (b: Uint8Array, traffic: BonnTraffic) => loadModels(busUrl).then(() => new BonnBusse(readBus(b, traffic.roads), traffic));
