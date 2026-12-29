/**
 * Fahrgäste an den Bonner Haltestellen, über und unter der Erde (nachgeladen mit den Bahnen): Sie warten auf dem Bahnsteig, lassen erst aussteigen, gehen durch die
 * offenen Türen und kommen nach. Den Ablauf an der Tür macht `trains/paxFlow.ts`; hier steht, wo ein Bahnsteig ist, wer dort hält und wie viele warten.
 */
import * as THREE from 'three';
import { createHuman, strollLook, type Human } from '../npc/human';
import { PaxFlow } from '../trains/paxFlow';
import { groundHeight } from '../world/city';
import { type Kurs, type Zug, stelle } from './bahnNetz';
import { bonnBelag, bonnTown } from './region';
import type { Station } from './stationsplan';

export interface Halteplatz { kurs: Kurs; h: number; x: number; z: number; /** Fahrtrichtung */ dx: number; dz: number; tief: boolean }
/** Eine Bahnsteigkante mit allen Kursen, die dort halten. */
export interface Kante { x: number; z: number; dx: number; dz: number; rechts: boolean; tief: boolean; name: string; kurs: Kurs; s: number; halte: { kurs: Kurs; h: number }[]; /** Alle Bahnen enden hier: Niemand wartet */ ende: boolean }

/** Fasst Halte verschiedener Linien auf demselben Gleis zusammen. */
export function kanten(plaetze: readonly Halteplatz[]): Kante[] {
  const out: Kante[] = [], felder = new Map<string, Kante[]>();
  for (const p of plaetze) {
    const q = p.kurs.halte[p.h], cx = Math.round(p.x / 20), cz = Math.round(p.z / 20); let k: Kante | undefined;
    for (let i = -1; i <= 1 && !k; i++) for (let j = -1; j <= 1 && !k; j++) k = felder.get(`${cx + i}_${cz + j}`)?.find((o) => { const dx = p.x - o.x, dz = p.z - o.z; return o.tief === p.tief && o.rechts === q.rechts && o.dx * p.dx + o.dz * p.dz > 0.95 && Math.abs(dx * o.dz - dz * o.dx) < 1 && Math.abs(dx * o.dx + dz * o.dz) < 8; });
    if (!k) { k = { x: p.x, z: p.z, dx: p.dx, dz: p.dz, rechts: q.rechts, tief: p.tief, name: q.name, kurs: p.kurs, s: q.s, halte: [], ende: true }; out.push(k); const f = `${cx}_${cz}`, l = felder.get(f); if (l) l.push(k); else felder.set(f, [k]); }
    k.halte.push({ kurs: p.kurs, h: p.h }); if (p.h < p.kurs.halte.length - 1) k.ende = false;
  }
  return out;
}
/** Lage der Türen eines haltenden Zugs, bezogen auf die Mitte des Halts (m in Fahrtrichtung). */
export function tuerLage(z: Pick<Zug, 's' | 'kurs'>, halt: number): number[] { return z.kurs.bauart.wagen.flatMap((w) => w.tueren.map((d) => z.s - w.ab + d - halt)); }

/** Halte, an denen die Karte keinen Bahnsteig hat oder ihn auf der falschen Seite führt (`docs/VERBESSERUNGEN-BONN.md` Nr. 22): Dort wartet niemand im Schotter. */
const OHNE_STEIG = (k: Kante) => !k.tief && (k.name === 'Tannenbusch Süd' || (k.name === 'Tannenbusch Mitte' && k.rechts));

/** Umkreis (m), in dem jemand wartet, und der, ab dem alle verschwinden; so viele Bahnsteige und Leute höchstens. */
const NAH = 75, WEIT = 105, KANTEN = 3, LEUTE = 24;
interface Steig { k: Kante; flow: PaxFlow; plaetze: [number, number][]; soll: number; boden: number; wagen: readonly Wagenlage[]; zug: Zug | null; nach: number; sitzt: Human[] }
export interface PaxLage { zuege: readonly Zug[]; px: number; py: number; pz: number; night: number; /** Station, in der der Spieler ist oder durch die er fährt */ station: Station | null; /** Zeigt das Spiel gerade den Untergrund? */ unten: boolean; blockiert: (x: number, z: number, r: number, y: number) => boolean; /** Wagen des Zugs, wenn er gezeichnet wird */ bild: (z: Zug) => readonly Wagenlage[] | null }
interface Wagenlage { x: number; z: number; group: { position: { y: number } } }

export class BonnPax {
  readonly group = new THREE.Group(); private kanten: Kante[]; private da: Steig[] = []; private takt = 0;
  constructor(scene: THREE.Object3D, plaetze: readonly Halteplatz[], private rnd: () => number = Math.random) { this.group.name = 'Fahrgäste Bonn'; scene.add(this.group); this.kanten = kanten(plaetze).filter((k) => !OHNE_STEIG(k)); }
  /** Alle Fahrgäste, für Tests und Bilder. */
  get people() { return this.da.flatMap((s) => s.flow.people); }
  get steige(): readonly { k: Kante; flow: PaxFlow }[] { return this.da; }

  /** Punkt `a` m längs der Kante, `lat` m neben der Gleismitte zum Bahnsteig hin. */
  private ort(k: Kante, a: number, lat: number) {
    const s = Math.max(0.5, Math.min(k.kurs.lang - 0.5, k.s + a)), p = stelle(k.kurs, s), q = stelle(k.kurs, Math.max(0, s - 1)), r = stelle(k.kurs, Math.min(k.kurs.lang, s + 1)), l = Math.hypot(r.x - q.x, r.z - q.z) || 1, f = ((k.rechts ? 1 : -1) * lat) / l, u = k.s + a - s;
    const x = p.x - (r.z - q.z) * f + ((r.x - q.x) / l) * u, z = p.z + (r.x - q.x) * f + ((r.z - q.z) / l) * u; return { x, z, gleis: p.y };
  }
  private auf(k: Kante, a: number, lat: number, st: Station | null) { const o = this.ort(k, a, lat); return { x: o.x, z: o.z, y: k.tief && st ? st.steig : groundHeight(o.x, o.z, o.gleis + 1.6) }; }

  /** Steht zwischen Gleis und Wartestelle ein Zaun oder Geländer? */
  private zaun(k: Kante, a: number, lat: number, u: PaxLage) { for (let l = 1.75; l < lat; l += 0.2) { const o = this.auf(k, a, l, null); if (u.blockiert(o.x, o.z, 0.12, o.y)) return true; } return false; }
  /** Freie Wartestellen: auf dem Bahnsteig, nicht auf der Fahrbahn, nicht in Möbeln oder Wänden. */
  private stellen(k: Kante, st: Station | null, u: PaxLage): [number, number][] {
    const L = Math.min(20, k.kurs.bauart.lang / 2 - 1), alle: { a: number; lat: number; y: number }[] = [];
    for (let a = -L; a <= L; a += 1.5) for (const lat of [2.4, 3.1]) {
      const o = this.auf(k, a, lat, st), g = this.ort(k, a, lat).gleis; if (k.tief) { const b = bonnTown.unten?.boden(o.x, o.z, o.y + 0.3) ?? null; if (b === null || Math.abs(b - o.y) > 0.1 || bonnTown.unten!.stoss(o.x, o.z, 0.35, o.y)) continue; }
      else if (o.y < g - 0.3 || o.y > g + 1.3 || u.blockiert(o.x, o.z, 0.35, o.y) || (bonnBelag(o.x, o.z) === 0 && o.y < g + 0.12) || this.zaun(k, a, lat, u)) continue; // auf Schienenhöhe ohne Bordstein ist Fahrbahn
      alle.push({ a, lat, y: o.y });
    }
    if (alle.length < 3) return []; const h = alle.map((q) => q.y).sort((p, q) => p - q)[alle.length >> 1]; return alle.filter((q) => Math.abs(q.y - h) < 0.3).map((q): [number, number] => [q.a, q.lat]);
  }
  private oeffne(k: Kante, u: PaxLage): Steig {
    const st = k.tief ? u.station : null, s: Steig = { k, plaetze: this.stellen(k, st, u), soll: 0, boden: k.kurs.bauart.wagen[0].boden, wagen: [], zug: null, nach: 0, sitzt: [], flow: null! };
    s.flow = new PaxFlow(this.group, (a, lat) => this.auf(k, a, lat, st), (a) => this.wagenboden(s, a)); s.soll = k.ende ? 0 : Math.min(s.plaetze.length, Math.max(1, Math.round((2 + this.rnd() * 5) * (1 - 0.6 * u.night))));
    if (st && !k.ende) for (const b of st.baenke) { // jemand sitzt auf der Bank an dieser Kante
      if (s.sitzt.length > 1 || this.rnd() > 0.5) continue; const q = b.q + b.n * 0.42, x = st.o[0] + st.d[0] * b.s + st.r[0] * q, z = st.o[1] + st.d[1] * b.s + st.r[1] * q; if (Math.abs((x - k.x) * k.dz - (z - k.z) * k.dx) > 6.5 || ((z - k.z) * k.dx - (x - k.x) * k.dz > 0) !== k.rechts) continue;
      const m = createHuman({ ...strollLook(), bag: 0 }); m.group.position.set(x, st.steig, z); m.group.rotation.y = Math.atan2(st.r[0] * b.n, st.r[1] * b.n); m.sit(1); m.animate(0, 0.02); this.group.add(m.group); s.sitzt.push(m);
    }
    return s;
  }
  /** Boden des Wagens an der Stelle `a`: Am Bahnsteig steht er nicht immer genau auf Gleishöhe (`bahnModell.ts`), daher zählt der gezeichnete Wagen. */
  private wagenboden(s: Steig, a: number) { const o = this.ort(s.k, a, 0); let y = o.gleis, d = 20; for (const w of s.wagen) { const e = Math.hypot(w.x - o.x, w.z - o.z); if (e < d) { d = e; y = w.group.position.y; } } return y + s.boden; }
  private schliesse(s: Steig) { s.flow.clear(); for (const m of s.sitzt) this.group.remove(m.group); this.da.splice(this.da.indexOf(s), 1); }
  private gilt(k: Kante, u: PaxLage) { return k.tief ? u.station?.name === k.name : !u.unten && !u.station; }

  update(dt: number, u: PaxLage) {
    const weg = (k: Kante) => Math.hypot(k.x - u.px, k.z - u.pz);
    if ((this.takt -= dt) <= 0) {
      this.takt = 0.4; for (const s of [...this.da]) if (weg(s.k) > WEIT || !this.gilt(s.k, u)) this.schliesse(s);
      if (this.da.length < KANTEN) { const k = this.kanten.filter((q) => Math.abs(q.x - u.px) < NAH && Math.abs(q.z - u.pz) < NAH && weg(q) < NAH && this.gilt(q, u) && !this.da.some((s) => s.k === q)).sort((a, b) => weg(a) - weg(b))[0]; if (k) this.da.push(this.oeffne(k, u)); } // höchstens einer je Takt
    }
    let platz = LEUTE - this.people.length, neu = 1; // eine Figur je Bild, damit nichts ruckelt
    for (const s of this.da) {
      const { k, flow } = s; for (const m of s.sitzt) m.animate(0, dt); if (!s.plaetze.length) continue;
      const frei = () => { const l = s.plaetze.filter(([a, lat]) => !flow.people.some((p) => Math.abs((p.way.length ? p.way[p.way.length - 1][0] : p.a) - a) < 0.9 && Math.abs(p.lat - lat) < 0.6)); return l[Math.floor(this.rnd() * l.length)]; }, wartet = () => flow.people.filter((p) => p.state !== 'board' && !p.drop).length;
      if (s.zug && !(k.halte.some((q) => q.kurs === s.zug!.kurs && q.h === s.zug!.halt) && s.zug.warte > 0)) { s.zug = null; flow.depart(); s.nach = 6 + this.rnd() * 14; }
      if (!s.zug) {
        const z = u.zuege.find((q) => q.warte > 2.5 && q.v < 0.1 && !!u.bild(q) && k.halte.some((h) => h.kurs === q.kurs && h.h === q.halt)); 
        if (z) { const h = z.halt, L = Math.max(...s.plaetze.map(([a]) => Math.abs(a))); s.zug = z; s.boden = z.kurs.bauart.wagen[0].boden; s.wagen = u.bild(z)!; const fern = (u.px - k.x) * k.dx + (u.pz - k.z) * k.dz > 0 ? -1 : 1, t = tuerLage(z, z.kurs.halte[h].s).filter((a) => Math.abs(a) < L + 4), aus = h ? Math.min(platz, 1 + Math.floor(this.rnd() * 4)) : 0; platz -= aus; flow.arrive(t, aus, () => [fern * (L + 1), 2.4 + this.rnd() * 0.7], h < z.kurs.halte.length - 1); }
        else if (s.soll > 0 && neu > 0 && platz > 0) { const p = frei(); s.soll--; if (p) { flow.waiting(...p); neu--; platz--; } }
        else if (s.nach > 0 && (s.nach -= dt) <= 0 && !k.ende && platz > 0) { if (wartet() < 5 * (1 - 0.5 * u.night)) { const p = frei(); if (p) flow.comes((p[0] < 0 ? -1 : 1) * (Math.abs(p[0]) + 7), ...p); } s.nach = 5 + this.rnd() * 12; }
      }
      flow.step(dt, s.zug?.tueren ?? 0);
    }
  }
}
