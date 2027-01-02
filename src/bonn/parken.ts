/**
 * Parken in den Bonner Parkhäusern: Wer auf einem Stellplatz aussteigt, zieht einen Parkschein (`gameplay/parkschein.ts`); der Wagen bleibt stehen und kommt nach dem Neuladen wieder.
 * Bezahlt wird beim Hinausfahren. Boden und Wände gibt es nur in der gerade aufgebauten Halle, deshalb steht der Wagen auch nur dort als Fahrzeug und ist sonst allein der Schein.
 */
import type * as THREE from 'three';
import { type Parkschein, SCHEINE_MAX, parkgebuehr } from '../gameplay/parkschein';
import { decodeVehicle, encodeVehicle, isTuned } from '../gameplay/tuning';
import type { OwnedVehicle } from '../gameplay/shops';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import type { Garagen } from './garage';
import { type Plan, type Platz, bodenAn, ebene, lokal, welt } from './garagenplan';

export interface ParkEnv {
  scene: THREE.Object3D; vehicles: Vehicle[]; owned: { key: OwnedVehicle; v: Vehicle }[];
  garagen: () => Pick<Garagen, 'da'> | null; driving: () => Vehicle | null; /** Spielsekunden */ jetzt: () => number; geld: () => number; zahle: (n: number) => void; banner: (t: string) => void;
  /** Auf diesem Stellplatz erscheint kein abgestelltes Auto mehr. */ sperre: (id: string) => void;
}
export const hallenName = (p: Plan) => `${Math.round(p.x)},${Math.round(p.z)}`;
/** Stellplatz unter dem Wagen: Mitte höchstens `QUER` m seitlich und `LAENGS` m davor oder dahinter. */
const QUER = 1.25, LAENGS = 1.7;
export function platzUnter(p: Plan, x: number, z: number, y: number): Platz | null {
  const [u, w] = lokal(p, x, z);
  return p.plaetze.find((q) => { const a = u - q.u, b = w - q.w; return Math.abs(ebene(p, q.k) - y) < 1.2 && Math.abs(a * q.dw - b * q.du) < QUER && Math.abs(a * q.du + b * q.dw) < LAENGS; }) ?? null;
}
const SPECS = VEHICLE_SPECS as Record<string, VehicleSpec>;
const artVon = (v: Vehicle) => Object.keys(SPECS).find((k) => SPECS[k].name === v.spec.name) ?? null;
/** Richtung eines Stellplatzes in der Welt. */
const richtung = (p: Plan, q: Platz): [number, number] => [q.du * p.c - q.dw * p.s, -q.du * p.s - q.dw * p.c];

export class Parken {
  scheine: Parkschein[] = [];
  private wagen = new Map<Parkschein, Vehicle>();
  private vorher: Vehicle | null = null;
  private halle: Plan | null = null;
  constructor(private env: ParkEnv) {}

  private scheinVon(v: Vehicle | null): Parkschein | null { for (const [s, w] of this.wagen) if (w === v) return s; return null; }
  private streiche(s: Parkschein) { this.wagen.delete(s); this.scheine = this.scheine.filter((o) => o !== s); }

  update() {
    const { env } = this, G = env.garagen(); if (!G) return;
    const v = env.driving(), p = G.da;
    if (p !== this.halle) {
      this.halle = p; const hier = p && hallenName(p);
      for (const [s, w] of [...this.wagen]) if (w !== v && s.halle !== hier) this.einlagern(s, w);
      if (p) for (const s of this.scheine) if (s.halle === hier && !this.wagen.has(s)) this.aufstellen(p, s);
    }
    if (p && this.vorher && !v) this.abgestellt(p, this.vorher);
    this.vorher = v;
    for (const [s, w] of [...this.wagen]) {
      if (w.wrecked || !env.vehicles.includes(w)) { this.streiche(s); if (!s.eigen) w.disposable = true; continue; } // Totalschaden oder abgeschleppt: Der Schein verfällt
      if (w !== v || (p && bodenAn(p, w.x, w.z, w.group.position.y) !== null)) continue;
      const n = Math.min(parkgebuehr(env.jetzt() - s.seit), Math.max(0, env.geld()));
      this.streiche(s); if (!s.eigen) w.disposable = true;
      if (n > 0) env.zahle(n); env.banner(`PARKGEBÜHR BEZAHLT  -${n} €`);
    }
  }

  private abgestellt(p: Plan, v: Vehicle) {
    const { env } = this, da = this.scheinVon(v), q = v.wrecked || v.speed > 2 ? null : platzUnter(p, v.x, v.z, v.group.position.y), art = artVon(v);
    if (!q || !art || v.spec.length > 5.6) return;
    const [rx, rz] = richtung(p, q), um = rx * Math.sin(v.heading) + rz * Math.cos(v.heading) < 0, name = hallenName(p);
    if (da?.halle === name) { v.disposable = false; Object.assign(da, { k: q.k, nr: q.nr, um }); env.sperre(this.kennung(p, q)); return; } // nur umgeparkt
    if (this.scheine.length >= SCHEINE_MAX) { env.banner(`KEIN PARKSCHEIN: SCHON ${SCHEINE_MAX} WAGEN ABGESTELLT`); return; }
    const o = env.owned.find((e) => e.v === v);
    const s: Parkschein = { halle: name, k: q.k, nr: q.nr, wagen: encodeVehicle(o?.key ?? art, v.tune), farbe: v.paint, hp: Math.max(1, Math.round(v.hp)), eigen: !!o, um, seit: env.jetzt() };
    v.disposable = false; this.scheine.push(s); this.wagen.set(s, v); env.sperre(this.kennung(p, q));
    env.banner(`PARKSCHEIN GEZOGEN · ${p.n > 1 ? `EBENE ${p.art === 'tief' ? q.k - p.n : q.k} · ` : ''}STELLPLATZ ${q.nr + 1}`);
  }
  /** Wie `Garagen.plaetze` seine Stellplätze nennt. */
  private kennung(p: Plan, q: Pick<Platz, 'k' | 'nr'>) { return `bonn:garage:${Math.round(p.x)}:${q.k}:${q.nr}`; }

  /** Halle wird abgebaut: Wagen aus der Welt nehmen, der Schein bleibt. */
  private einlagern(s: Parkschein, w: Vehicle) {
    const { env } = this; s.hp = Math.max(1, Math.round(w.hp)); this.wagen.delete(s); env.scene.remove(w.group);
    const k = env.vehicles.indexOf(w); if (k >= 0) env.vehicles.splice(k, 1);
    const o = env.owned.findIndex((e) => e.v === w); if (o >= 0) env.owned.splice(o, 1);
  }
  private aufstellen(p: Plan, s: Parkschein) {
    const { env } = this, q = p.plaetze.find((e) => e.k === s.k && e.nr === s.nr) ?? p.plaetze[0], [x, z] = welt(p, q.u, q.w), [rx, rz] = richtung(p, q), r = s.um ? -1 : 1, { key, tune } = decodeVehicle(s.wagen);
    env.sperre(this.kennung(p, q)); const v = new Vehicle({ ...SPECS[key], color: s.farbe }, x, z, Math.atan2(r * rx, r * rz));
    if (isTuned(tune)) v.setTune(tune);
    v.hp = s.hp; v.group.position.y = ebene(p, q.k); v.sync(); v.disposable = false; env.scene.add(v.group); env.vehicles.push(v);
    if (s.eigen) env.owned.push({ key: key as OwnedVehicle, v }); this.wagen.set(s, v);
  }

  /** Steht dieser Wagen auf einen Schein? Im Spielstand führt ihn dann der Schein, nicht die Liste der eigenen Fahrzeuge. */
  haelt(v: Vehicle) { return v !== this.env.driving() && this.scheinVon(v) !== null; }
  /** Für den Spielstand; ein Wagen, mit dem der Spieler gerade fährt, steht nicht mehr da. */
  sichern(): Parkschein[] { const f = this.scheinVon(this.env.driving()); return this.scheine.filter((s) => s !== f).map((s) => ({ ...s, hp: Math.max(1, Math.round(this.wagen.get(s)?.hp ?? s.hp)) })); }
  /** Einfahrten mit abgestellten Wagen, für die Karte. */
  orte(): { x: number; z: number; name: string }[] {
    const f = this.scheinVon(this.env.driving());
    return this.scheine.filter((s) => s !== f).map((s) => { const [x, z] = s.halle.split(',').map(Number); return { x, z, name: SPECS[decodeVehicle(s.wagen).key].name }; });
  }
}
