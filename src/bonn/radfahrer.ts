/**
 * Radfahrer in Bonn (nachgeladen nach dem Verkehr): Sie gehören zum Verkehr und stehen in der gemeinsamen Fahrzeugliste, fahren aber langsam am rechten Rand,
 * meiden große Straßen und werden überholt. Wer einen anhält, kann aufsteigen; ein Stoß wirft Rad und Fahrer um. Wie viele unterwegs sind, hängt an
 * Uhrzeit, Wochentag, Wetter und Jahreszeit.
 */
import { VEHICLE_SPECS, type Vehicle, type VehicleSpec, roadConditions } from '../vehicles/vehicle';
import { WINTER, jahreszeit } from '../world/jahreszeit';
import { berufsverkehr } from '../world/wochentag';
import type { Lane } from './crossings';
import { Way, WayFlag } from './mapFormat';
import { type Radler, baueRad } from './radModell';
import { BonnDriver, type BonnTraffic } from './traffic';
import type { TrafficNet } from './trafficNet';

const LEUTE: Radler[] = [
  { art: 'stadt', farbe: 0x2f6f8f, helm: 0, look: { shirt: 0xd9b44a, pants: 0x2b3a55, skin: 0xe0b48c, hair: 0x6b4423, hairStyle: 2, top: 0 } },
  { art: 'trekking', farbe: 0x22262b, helm: 0xd8dde0, look: { shirt: 0x2f8f5b, pants: 0x1e2126, skin: 0xe8be96, hair: 0x2a1c12, hairStyle: 1, top: 4 } },
  { art: 'stadt', farbe: 0x8f2f34, helm: 0xa83246, look: { shirt: 0x6b7f99, pants: 0x3a3f4a, skin: 0xc98f63, hair: 0x17110d, hairStyle: 1, top: 3, accent: 0xe8e4da } },
  { art: 'trekking', farbe: 0xc9c4b8, helm: 0x1f2328, look: { shirt: 0xe0701c, pants: 0x222833, skin: 0xe0b48c, hair: 0x8a8a86, hairStyle: 1, top: 6, accent: 0xd8e2e2 } },
  { art: 'stadt', farbe: 0x35503f, helm: 0, look: { shirt: 0xb9c6cf, pants: 0x4a3b2c, skin: 0x8d5a3a, hair: 0x120d0a, hairStyle: 1, top: 2 } },
];
/** Ein Spec je Person: gleiche Fahrwerte, andere Kleidung und Farbe. */
export const RAEDER: VehicleSpec[] = LEUTE.map((r, nr) => ({ ...VEHICLE_SPECS.scooter, name: 'Fahrrad', maxSpeed: 9.5, accel: 3.2, brake: 9, steerMax: 0.7, grip: 8, length: 1.75, width: 0.62, color: r.farbe, bodyH: 0.35, fixedColor: true, muskel: true, tracht: r.look, zweirad: (lean, lack) => baueRad(r, nr, lean, lack) }));

/** Hier fährt man Rad: Hauptstraße bis Spielstraße, nicht im Tunnel und nicht auf Rampen. */
export const radStrasse = (net: TrafficNet, l: Lane) => { const w = net.way(l); return w.cls >= Way.haupt && w.cls <= Way.spiel && !(w.flags & (WayFlag.tunnel | WayFlag.rampe)); };
/** Weiter in ruhige Straßen; `undefined`, wenn nur große übrig bleiben (dann wählt das Netz). */
export function radWahl(net: TrafficNet, l: Lane, rnd: () => number): Lane | undefined {
  const all = net.next(l).filter((m) => radStrasse(net, m)), k = all.map((m) => { const c = net.way(m).cls; return (c === Way.haupt ? 0.8 : c === Way.sammel ? 2 : 1.3) * (net.next(m).length ? 1 : 0.01); }); let r = rnd() * k.reduce((a, b) => a + b, 0);
  for (let i = 0; i < all.length; i++) if ((r -= k[i]) <= 0) return all[i]; return all[all.length - 1];
}
/** Radfahrer in der Umgebung: tagsüber einige, im Berufsverkehr mehr, bei Nässe, im Winter und nachts wenige. */
export function radZahl(stunde: number, griff: number, winter: boolean, tag?: number): number { const wach = Math.min(1, Math.max(0, (stunde - 5.5) / 2)) * Math.min(1, Math.max(0, (23 - stunde) / 3)); return Math.round((0.8 + 5.2 * wach + 2 * berufsverkehr(stunde, tag)) * (griff < 0.9 ? 0.4 : 1) * (winter ? 0.5 : 1)); }

export class RadFahrer extends BonnDriver {
  constructor(v: Vehicle, net: TrafficNet, lane: Lane, from: number, rnd: () => number = Math.random) { super(v, net, lane, from, rnd, (l) => radWahl(net, l, rnd)); this.arbeit = { tempo: 4.4 + rnd() * 2, rechts: 9, bis: 7.5 }; }
}

export class Raeder {
  private takt = 0;
  constructor(private traffic: BonnTraffic) {}
  get liste() { return this.traffic.drivers.filter((d): d is RadFahrer => d instanceof RadFahrer); }
  /** Setzt außer Sicht Radfahrer ein; weg fahren sie wie alle anderen Wagen. */
  update(dt: number, px: number, pz: number, seen: (x: number, z: number, far: number) => boolean) {
    if ((this.takt -= dt) > 0) return; this.takt = 0.7; const { traffic } = this, net = traffic.roads, soll = radZahl(traffic.stunde, roadConditions.grip, jahreszeit() === WINTER) * (traffic.voll > 1.5 ? 1 : 0.5); if (this.liste.length >= soll) return;
    const g = net.graph, nah = g.near(px, pz, 190); for (let k = 0; k < 10 && nah.length; k++) {
      const e = nah[Math.floor(Math.random() * nah.length)], lane = e * 2 + (Math.random() < 0.5 ? 1 : 0), len = g.edges[e].len; if (!net.good[lane] || len < 14 || !radStrasse(net, lane)) continue; const s = 2 + Math.random() * (len - 8), p = net.at(lane, s), d = Math.hypot(p.x - px, p.z - pz); if (d < 55 || d > 200 || seen(p.x, p.z, 170)) continue;
      const f = traffic.einsetzen(RAEDER[Math.floor(Math.random() * RAEDER.length)], lane, s, (v) => new RadFahrer(v, net, lane, s)); if (f) { f.vehicle.vx *= 0.4; f.vehicle.vz *= 0.4; return; }
    }
  }
}
