/**
 * Verkehrsrecht in Bonn: rote Ampel unter den Augen einer Streife, Blechschaden mit Datenaustausch oder Unfallflucht, Ordnungsamt für falsch abgestellte eigene Wagen samt Verwahrplatz.
 * Sätze und Punkte in `gameplay/fahreignung.ts`; Geld, Fahndung und Meldungen kommen über `RechtEnv` aus `main.ts`. Feste Rotlichtblitzer gibt es nicht, weil für Bonn kein Standort belegt ist.
 */
import type * as THREE from 'three';
import { type Ahndung, PARKEN, type Parkverstoss, rotlicht } from '../gameplay/fahreignung';
import type { OwnedVehicle } from '../gameplay/shops';
import { decodeVehicle, encodeVehicle, isTuned } from '../gameplay/tuning';
import { signalState } from '../traffic/signals';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import { groundHeight } from '../world/city';
import type { Axis } from '../traffic/signals';
import type { Lane } from './crossings';
import { Beamter } from './beamter';
import { DIENST_ARTEN, DIENST_ORTE } from './dienstOrte';
import { bonnBelag } from './region';
import type { BonnDriver } from './traffic';
import type { TrafficNet } from './trafficNet';

type Linie = { x: number; z: number; dx: number; dz: number; axis: Axis };
/** Haltelinien mit Ampel, nach 40-m-Feldern sortiert. */
export class Haltelinien {
  private felder = new Map<number, Linie[]>();
  constructor(linien: Iterable<Linie>) { for (const l of linien) { const k = this.k(l.x, l.z), q = this.felder.get(k); if (q) q.push(l); else this.felder.set(k, [l]); } }
  private k(x: number, z: number, a = 0, b = 0) { return (Math.floor(x / 40) + a) * 100003 + Math.floor(z / 40) + b; }
  /** Haltelinie, die der Bug auf dem Weg von a nach b in Fahrtrichtung überquert. */
  ueberfahren(ax: number, az: number, bx: number, bz: number): Linie | null {
    const l = Math.hypot(bx - ax, bz - az); if (l < 0.02 || l > 8) return null;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of this.felder.get(this.k(bx, bz, i, j)) ?? []) {
      const vor = (ax - q.x) * q.dx + (az - q.z) * q.dz, nach = (bx - q.x) * q.dx + (bz - q.z) * q.dz, r = -(bx - q.x) * q.dz + (bz - q.z) * q.dx; if (vor < 0 && nach >= 0 && r > -4 && r < 7.5 && (nach - vor) / l > 0.7) return q;
    }
    return null;
  }
}

/** Das Ordnungsamt fährt Mo bis Fr 7 bis 1 Uhr, Sa und So 10 bis 1 Uhr (Zeiten der Leitstelle, bonn.de). */
export const imDienst = (stunde: number, tag: number) => stunde < 1 || stunde >= (tag >= 5 ? 10 : 7);
const FEUER = DIENST_ARTEN.flatMap((n, i) => (/lösch|Drehleiter/i.test(n) ? [i] : []));
/** Steht ein Wagen verbotswidrig? null = erlaubt (Stellplatz, Parkstreifen, Fahrbahnrand, Hof). */
export function parkverstoss(net: TrafficNet, v: { x: number; z: number; breite: number }, platz: boolean, belag: number): Parkverstoss | null {
  for (let i = 0; i < DIENST_ORTE.length; i += 4) if (FEUER.includes(DIENST_ORTE[i]) && Math.hypot(DIENST_ORTE[i + 1] - v.x, DIENST_ORTE[i + 2] - v.z) < 14) return 'feuerwehr';
  if (platz) return null; let best: { frei: number; d: number } | null = null;
  for (const e of net.graph.near(v.x, v.z, 14)) { const w = net.graph.ways[net.graph.edges[e].way], d = net.graph.project(e, v.x, v.z).d, halb = w.w / 20; if (d < halb + 3.5 && (!best || d - halb < best.frei)) best = { frei: d - halb, d }; }
  if (!best) return null; if (belag === 1 && best.frei > -0.2) return 'gehweg';
  return belag === 0 && best.frei < -(v.breite / 2 + 1.1) ? 'zweite' : null; // rechts vom Wagen bleibt mehr als ein Meter: Er steht mitten auf der Fahrbahn
}

/** Abgeschleppter eigener Wagen auf dem Verwahrplatz. */
export interface Verwahrt { wagen: string; farbe: number; hp: number; seit: number }
/** Verwahrplatz an der Maarstraße in Beuel (Straße laut bonn.de, genaue Stelle angenommen). */
export const HOF = { x: -7340, z: -558 } as const;
/** Spielwerte: Die Stadt nennt für Abschleppen und Standgeld keine Beträge, für die Verwaltungsgebühr nur „bis zu 180 Euro“. */
export const verwahrkosten = (s: number) => 190 + 90 + Math.min(200, Math.floor(Math.max(0, s) / 600) * 15);
const SPECS = VEHICLE_SPECS as Record<string, VehicleSpec>, HOF_MAX = 5;
export function parseVerwahrt(raw: unknown, jetzt: number): Verwahrt[] {
  const out: Verwahrt[] = []; if (Array.isArray(raw)) for (const q of raw.slice(0, HOF_MAX) as Partial<Verwahrt>[]) {
    if (!q || typeof q.wagen !== 'string' || !/^[a-zA-Z]+(:\d){0,3}$/.test(q.wagen) || !Object.hasOwn(SPECS, decodeVehicle(q.wagen).key) || !Number.isInteger(q.farbe) || q.farbe! < 0 || q.farbe! > 0xffffff) continue;
    const n = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d); out.push({ wagen: q.wagen, farbe: q.farbe!, hp: n(q.hp, 1, 1000, 100), seit: n(q.seit, 0, jetzt, jetzt) });
  }
  return out;
}

export interface RechtLage { px: number; pz: number; stunde: number; tag: number; /** Ampeluhr */ ampel: number; /** Ampeln ohne Strom */ dunkel: boolean; /** Spielsekunden */ jetzt: number; eigener: Vehicle | null; /** zuletzt gefahren */ letzter: Vehicle | null; gesucht: boolean }
export interface RechtEnv {
  scene: THREE.Object3D; vehicles: Vehicle[]; owned: { key: OwnedVehicle; v: Vehicle }[]; drivers: () => readonly BonnDriver[];
  banner(t: string): void; /** Ahndet den Spieler: Bußgeld, Punkte, Fahrverbot */ ahnde(was: string, f: Ahndung): void; /** zahlt höchstens, was da ist */ zahle(n: number): number; geld(): number;
  /** Sieht eine Streife die Stelle? */ gesehen(x: number, z: number): boolean; /** Gilt das Verkehrsrecht gerade für diesen Wagen? */ erlaubt(v: Vehicle): boolean; eigener(v: Vehicle): boolean; /** Kennzeichen eines fremden Wagens notiert */ notiert(x: number, z: number, v: Vehicle): void;
  unfallflucht(x: number, z: number, v: Vehicle): void; /** Parkschein im Parkhaus */ parkt(v: Vehicle): boolean; stellplatz(x: number, z: number): boolean; frei(x: number, z: number, r: number): boolean;
}
/** Ab diesem Stoß (m/s) zählt ein Blechschaden; so lange (s) dauert der Datenaustausch, so weit (m) darf man sich entfernen. */
const STOSS = 3.5, TAUSCH = 6, WEG = 65;
/** Nach so vielen Sekunden kommt das Ordnungsamt, so viel später der Abschleppwagen. */
const ZETTEL = 50, HAKEN = 60;

export class Verkehrsrecht {
  hof: Verwahrt[] = [];
  private linien: Haltelinien; private bug: { v: Vehicle; x: number; z: number } | null = null; private rotPause = 0;
  private offen: { fahrer: BonnDriver; o: Vehicle; v: Vehicle; x: number; z: number; stoss: number; /** Der Spieler ist aufgefahren */ schuld: boolean; t: number; steht: number; lane: Lane; s: number; r: number } | null = null; private unfallPause = 0; /** Geschwindigkeit des Spielers vor dem Stoß */ private vor = { x: 0, z: 0 };
  private halt: { v: Vehicle; x: number; z: number; t: number; art: Parkverstoss | null; zettel: boolean } | null = null; private amt: { b: Beamter; x: number; z: number; t: number; fertig: boolean } | null = null; private arm = false;
  constructor(private net: TrafficNet, private env: RechtEnv) { this.linien = new Haltelinien(net.rules.linien()); }
  get unfall() { return this.offen?.o ?? null; }
  get parkt() { return this.halt; }
  readonly ort = HOF;
  get beamte() { return this.amt?.b ?? null; }

  /** Je Bild vor dem Schadenssystem, solange `lastImpact` noch gilt: Hat der Spieler ein fahrendes Auto angefahren? */
  stoss(v: Vehicle | null) {
    if (!v || v.lastImpact < STOSS || this.offen || this.unfallPause > 0 || !this.env.erlaubt(v)) return;
    for (const f of this.env.drivers()) {
      const o = f.vehicle; if (o === v || o.lastImpact < STOSS || o.wrecked || o.spec.dienst || Math.hypot(o.x - v.x, o.z - v.z) > (o.spec.length + v.spec.length) / 2 + 1.2) continue;
      const l = f.route.legs[0], w = this.net.way(l.lane), d = Math.hypot(o.x - v.x, o.z - v.z) || 1, schuld = (this.vor.x * (o.x - v.x) + this.vor.z * (o.z - v.z)) / d > 1.5; this.offen = { fahrer: f, o, v, x: o.x, z: o.z, stoss: Math.max(v.lastImpact, o.lastImpact), schuld, t: 0, steht: 0, lane: l.lane, s: f.s - l.s0 + 1, r: Math.max(0.5, w.w / 20 - 1.1) };
      this.env.banner('UNFALL: ANHALTEN UND DATEN AUSTAUSCHEN'); return;
    }
  }
  private stepUnfall(dt: number, u: RechtLage) {
    this.unfallPause -= dt; const q = this.offen; if (!q) return; q.t += dt; const ende = () => { q.fahrer.winkHalt = null; this.offen = null; this.unfallPause = 4; };
    if (q.o.wrecked || u.gesucht || !this.env.drivers().includes(q.fahrer)) { ende(); return; } // Totalschaden, Verfolgung oder Wagen übernommen: Das regeln andere
    if (!q.fahrer.gehalten) { const l = q.fahrer.route.legs[0]; q.lane = l.lane; q.s = q.fahrer.s - l.s0 + 0.4; } // der Haltepunkt wandert mit, bis er steht
    q.fahrer.winkHalt = { lane: q.lane, s: q.s, r: q.r }; const d = Math.hypot(u.px - q.o.x, u.pz - q.o.z);
    if (d < 20 && (!u.eigener || u.eigener.speed < 0.6)) {
      if ((q.steht += dt) >= TAUSCH) { const n = q.schuld ? this.env.zahle(Math.round(Math.min(400, 40 + q.stoss * 22) / 10) * 10) : 0; this.env.banner(q.schuld ? `DATEN AUSGETAUSCHT · SELBSTBETEILIGUNG -${n} €` : 'DATEN AUSGETAUSCHT · DIE ANDERE VERSICHERUNG ZAHLT'); ende(); }
    } else if (d > WEG || q.t > 40) { ende(); if (!q.schuld) return; if (this.env.eigener(q.v)) this.env.ahnde('UNFALLFLUCHT', { betrag: 0, punkte: 2, monate: 0 }); else this.env.banner('UNFALLFLUCHT'); this.env.unfallflucht(q.x, q.z, q.v); }
  }

  private stepRotlicht(dt: number, u: RechtLage) {
    this.rotPause -= dt; const v = u.eigener; if (!v) { this.bug = null; return; } const l = v.spec.length / 2, x = v.x + Math.sin(v.heading) * l, z = v.z + Math.cos(v.heading) * l, a = this.bug; this.bug = { v, x, z };
    if (!a || a.v !== v || u.dunkel || v.forwardSpeed < 1 || !this.env.erlaubt(v)) return; const q = this.linien.ueberfahren(a.x, a.z, x, z); if (!q || signalState(u.ampel, q.axis) !== 'red' || Math.abs(groundHeight(q.x, q.z) - v.group.position.y) > 3) return;
    if (this.rotPause > 0 || !this.env.gesehen(x, z)) return; this.rotPause = 6; if (!this.env.eigener(v)) { this.env.notiert(x, z, v); this.env.banner('ROTE AMPEL IM GESTOHLENEN WAGEN: KENNZEICHEN NOTIERT'); return; } const lange = signalState(u.ampel - 1, q.axis) === 'red'; this.env.ahnde(lange ? 'ROTE AMPEL ÜBERFAHREN' : 'BEI ROT GEFAHREN', rotlicht(lange));
  }

  private stepParken(dt: number, u: RechtLage) {
    const { env } = this, v = u.letzter && u.letzter !== u.eigener && env.owned.some((o) => o.v === u.letzter) && !u.letzter.wrecked && !u.letzter.spec.kind && !env.parkt(u.letzter) && env.vehicles.includes(u.letzter) ? u.letzter : null;
    if (this.halt && (v !== this.halt.v || Math.hypot(v.x - this.halt.x, v.z - this.halt.z) > 2.5)) { this.halt = null; this.amtWeg(); }
    if (v && !this.halt && v.speed < 0.3) { const b = bonnBelag(v.x, v.z); if (b < 0) return; this.halt = { v, x: v.x, z: v.z, t: 0, zettel: false, art: parkverstoss(this.net, { x: v.x, z: v.z, breite: v.spec.width }, env.stellplatz(v.x, v.z), b) }; if (this.halt.art) env.banner(`${PARKEN[this.halt.art].text}: HIER IST KEIN PARKPLATZ`); }
    const h = this.halt; this.stepAmt(dt, u); if (!h?.art || !imDienst(u.stunde, u.tag)) return; h.t += dt; const d = Math.hypot(u.px - h.x, u.pz - h.z);
    if (!h.zettel) { if (h.t < ZETTEL) return; if (d > 90) this.zettel(h); else if (!this.amt) this.amtKommt(h.v); return; }
    if (PARKEN[h.art].haken && h.t > ZETTEL + HAKEN && d > 90 && this.hof.length < HOF_MAX) this.abschleppen(h.v, u.jetzt);
  }
  private zettel(h: NonNullable<Verkehrsrecht['halt']>) { h.zettel = true; h.t = ZETTEL; this.env.ahnde(`KNÖLLCHEN: ${PARKEN[h.art!].text}`, PARKEN[h.art!]); }
  private amtKommt(v: Vehicle) {
    const w = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i * Math.PI) / 4).find((a) => [6, 12, 18].every((r) => this.env.frei(v.x + Math.sin(a) * r, v.z + Math.cos(a) * r, 0.5))); if (w === undefined) { this.zettel(this.halt!); return; }
    const x = v.x + Math.sin(w) * 20, z = v.z + Math.cos(w) * 20, b = new Beamter(this.env.scene, 41, false, true), r = v.spec.length / 2 + 0.6, s = Math.cos(w - v.heading) < 0 ? -1 : 1; b.stell(x, z, w + Math.PI); b.geh(v.x + Math.sin(v.heading) * r * s, v.z + Math.cos(v.heading) * r * s, v.heading + (s > 0 ? Math.PI : 0)); this.amt = { b, x, z, t: 0, fertig: false };
  }
  private stepAmt(dt: number, u: RechtLage) {
    const a = this.amt; if (!a) return; a.b.update(dt, Math.hypot(u.px - a.b.x, u.pz - a.b.z)); if (a.b.laeuft) return;
    if (a.fertig) { this.amtFort(); return; } a.b.mach('pruefen'); if ((a.t += dt) > 5) { if (this.halt && !this.halt.zettel) this.zettel(this.halt); this.amtWeg(); }
  }
  /** Geht dorthin zurück, woher sie kam, und verschwindet dort. */
  private amtWeg() { const a = this.amt; if (!a || a.fertig) return; a.fertig = true; a.b.mach('warten'); a.b.geh(a.x, a.z, Math.atan2(a.x - a.b.x, a.z - a.b.z)); }
  private amtFort() { this.amt?.b.weg(); this.amt = null; }

  private abschleppen(v: Vehicle, jetzt: number) {
    const { env } = this, i = env.owned.findIndex((o) => o.v === v); if (i < 0) return; this.hof.push({ wagen: encodeVehicle(env.owned[i].key, v.tune), farbe: v.paint, hp: Math.max(1, Math.round(v.hp)), seit: jetzt });
    env.owned.splice(i, 1); env.scene.remove(v.group); const k = env.vehicles.indexOf(v); if (k >= 0) env.vehicles.splice(k, 1); this.halt = null; env.banner(`ABGESCHLEPPT: ${v.spec.name.toUpperCase()} STEHT IN DER MAARSTRASSE IN BEUEL`);
  }
  /** Zu Fuß am Verwahrplatz: gegen Geld kommt der älteste Wagen heraus. */
  private stepHof(u: RechtLage) {
    const d = Math.hypot(u.px - HOF.x, u.pz - HOF.z); if (d > 30) this.arm = true; const q = this.hof[0]; if (!q || u.eigener || d > 9 || !this.arm) return; const { env } = this, n = verwahrkosten(u.jetzt - q.seit);
    if (env.geld() < n) { this.arm = false; env.banner(`VERWAHRPLATZ: DIE HERAUSGABE KOSTET ${n} €`); return; } const ort = this.ausfahrt(); if (!ort) return; env.zahle(n); this.hof.shift();
    const { key, tune } = decodeVehicle(q.wagen), v = new Vehicle({ ...SPECS[key], color: q.farbe }, ort.x, ort.z, ort.h); if (isTuned(tune)) v.setTune(tune); v.hp = q.hp; v.group.position.y = groundHeight(ort.x, ort.z); v.sync(); v.disposable = false; env.scene.add(v.group); env.vehicles.push(v); env.owned.push({ key: key as OwnedVehicle, v }); env.banner(`WAGEN ABGEHOLT · ABSCHLEPPEN UND GEBÜHREN -${n} €`);
  }
  /** Freier Platz am Fahrbahnrand vor dem Verwahrplatz. */
  private ausfahrt(): { x: number; z: number; h: number } | null {
    const g = this.net.graph; for (const e of g.near(HOF.x, HOF.z, 30)) { const q = g.edges[e], w = g.ways[q.way]; if (w.name !== 'Maarstraße') continue; for (let s = 4; s < q.len - 4; s += 3) { const p = this.net.at(e * 2, s), r = w.w / 20 - 1.1, x = p.x - p.tz * r, z = p.z + p.tx * r; if (Math.hypot(x - HOF.x, z - HOF.z) < 26 && this.env.frei(x, z, 1) && !this.env.vehicles.some((o) => Math.hypot(o.x - x, o.z - z) < 5.5)) return { x, z, h: Math.atan2(p.tx, p.tz) }; } }
    return null;
  }

  update(dt: number, u: RechtLage) { this.vor = { x: u.eigener?.vx ?? 0, z: u.eigener?.vz ?? 0 }; this.stepRotlicht(dt, u); this.stepUnfall(dt, u); this.stepParken(dt, u); this.stepHof(u); }
}
