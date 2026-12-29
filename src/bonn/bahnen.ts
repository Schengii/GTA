/**
 * Bahnen in Bonn im Spiel (nachgeladen mit dem Verkehr): lässt den Fahrbetrieb (`bahnNetz.ts`) laufen, zeigt die Züge in der Nähe (`bahnModell.ts`), hält
 * vor Autos und Menschen im Gleis, schiebt beide aus den Wagen und lässt den Spieler ein- und aussteigen. Bahnen im Tunnel sind nur zu sehen, wenn man mitfährt
 * oder in einer U-Bahn-Station ist (`station.ts`); wo es keine begehbare gibt (Ramersdorf), steigt man am Zugang ein und aus.
 */
import type * as THREE from 'three';
import { type Tram, type TramCar, type TramSys, stosse } from '../trains/tram';
import type { Vehicle } from '../vehicles/vehicle';
import { groundHeight } from '../world/city';
import { ZugBild, bereite, setzeNacht } from './bahnModell';
import { grid, signalState } from '../traffic/signals';
import { type Ampellinie, ampelnAn, BahnBetrieb, type BahnDaten, Gleis, type Hindernis, type Kurs, type Zug, freieStrecke, stelle } from './bahnNetz';

import type { BonnPax, Halteplatz } from './bahnPax';
import { bonnTown } from './region';
import { Roehre } from './roehre';
import { EINSTIEGE } from './ubahn';
import type { Uebergaenge } from './uebergang';
import type { Stationen } from './station';

/** Bis zu diesem Abstand (m) sind Bahnen zu sehen, im Tunnel nur, wenn man mitfährt. */
const SICHT = 460, HYST = 60;
/** So lange (s) wartet eine Bahn vor einem fremden Wagen, dann schiebt sie ihn aus dem Gleis. */
const GEDULD = 20;
/** Umkreis (m) einer Haltestelle, eines U-Bahn-Zugangs und der Station darunter. */
const STEIG = 7, TREPPE = 11, STATION = 320;

/** Umgebung je Bild. `foot`: Spieler zu Fuß (sonst null), `mit`: Wagen, in dem er sitzt. */
export interface BahnUmfeld { vehicles: readonly Vehicle[]; peds: readonly { x: number; z: number }[]; foot: { x: number; y: number; z: number } | null; px: number; py: number; pz: number; cx: number; cz: number; night: number; mit: TramCar | null; /** Uhr der Ampeln (s) */ zeit?: number }
/** Eine sichtbare Bahn; `Tram` ist die Sicht des übrigen Spiels darauf. */
interface BonnTram extends Tram { bild: ZugBild | null; blockT: number }

export class BonnBahn implements TramSys {
  readonly betrieb: BahnBetrieb; readonly plaetze: Halteplatz[] = [];
  private roehre: Roehre; /** Fährt der Spieler gerade unter der Erde? */ unten = false; /** Ist der Spieler zu Fuß in einer U-Bahn-Station? */ imBahnhof = false; private fuss: number | null = null;
  private bilder: { tram: BonnTram; bild: ZugBild }[] = []; private takt = 0; private suche = 0;
  /** Fahrgäste an den Haltestellen (setzt `bahnStart.ts`). */ pax: BonnPax | null = null; blockiert: ((x: number, z: number, r: number, y: number) => boolean) | null = null;
  /** Klingel (Straßen- und Stadtbahn) oder Hupe, Türsignal. */
  onHorn: ((x: number, z: number, zug: boolean) => void) | null = null; onDoors: ((open: boolean, x: number, z: number) => void) | null = null;
  /** Schranken und Lichtzeichen (setzt `bahnStart.ts`). */ uebergaenge: Uebergaenge | null = null;
  /** Haltelinien der Ampeln (setzt `bahnStart.ts`) und je Kurs die, an denen er hält, gesucht mit seinem ersten sichtbaren Zug. */ linien: Iterable<Ampellinie> | null = null; private ampeln = new Map<Kurs, ReturnType<typeof ampelnAn>>();
  /** Meter bis zur nächsten roten Ampel; wer nicht mehr halten kann, fährt durch. */
  private rot(z: Zug, zeit: number): number {
    const k = z.kurs; if (k.bauart.zug || !this.linien || grid.out) return Infinity; let l = this.ampeln.get(k); if (!l) this.ampeln.set(k, (l = ampelnAn(k, this.linien)));
    for (const a of l) { const d = a.s - z.s; if (d > 0.3 && d < 90 && d > (z.v * z.v) / (2 * k.bauart.brems * 1.3) - 0.5 && signalState(zeit, a.axis) !== 'green') return Math.max(0, d - 0.5); } return Infinity;
  }
  constructor(private scene: THREE.Object3D, daten: BahnDaten, rnd: () => number = Math.random, readonly stationen: Stationen | null = null) {
    this.betrieb = new BahnBetrieb(daten, rnd); this.roehre = new Roehre(scene, stationen ?? undefined);
    for (const kurs of daten.kurse) kurs.halte.forEach((q, h) => { const p = stelle(kurs, q.s), a = stelle(kurs, q.s - 2), b = stelle(kurs, q.s + 2), l = Math.hypot(b.x - a.x, b.z - a.z) || 1; this.plaetze.push({ kurs, h, x: p.x, z: p.z, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l, tief: !!(kurs.art[p.i] & Gleis.tunnel) }); });
  }
  /** Sichtbare Bahnen, für Ton und Karte getrennt nach Eisenbahn und Bahn der Stadt. */
  sichtbar(zug: boolean): Tram[] { return this.bilder.filter((b) => b.bild.zug && b.bild.art.zug === zug).map((b) => b.tram); }
  get cars(): TramCar[] { return this.bilder.flatMap((b) => (b.bild.zug ? b.bild.cars.filter((c) => c.group.visible) : [])); }
  /** Alle Bahnen unterwegs, für die Karte. */
  *punkte(): Generator<{ x: number; z: number; color: string }> { for (const z of this.betrieb.zuege) if (this.betrieb.da(z)) { const p = this.mitte(z); if (p) yield { x: p.x, z: p.z, color: `#${z.kurs.farbe.toString(16).padStart(6, '0')}` }; } }
  private mitte(z: Zug) { const s = z.s - z.kurs.bauart.lang / 2; return s < 0 || s > z.kurs.lang ? null : stelle(z.kurs, s); }

  update(dt: number, u: BahnUmfeld) {
    const { betrieb } = this; setzeNacht(u.night); this.stationen?.update(u.px, u.py, u.pz, !!u.mit); this.imBahnhof = !u.mit && !!this.stationen?.in; this.fuss = u.foot?.y ?? null;
    if ((this.takt -= dt) <= 0) { this.takt = 0.1; this.schau(u, 0.1); }
    betrieb.step(dt, (x, z) => Math.hypot(x - u.px, z - u.pz) < 330, (z, was) => { const p = this.mitte(z); if (p && !(z.kurs.art[p.i] & Gleis.tunnel && !u.mit && !this.imBahnhof)) this.onDoors?.(was === 'auf', p.x, p.z); if (was === 'zu' && !z.kurs.bauart.zug && p && this.bilder.some((b) => b.bild.zug === z)) this.onHorn?.(p.x, p.z, false); });
    this.uebergaenge?.update(dt, u.px, u.pz);
    if ((this.suche -= dt) <= 0) { this.suche = 0.2; this.verteile(u); } else this.baue({ n: 1 });
    for (const { tram, bild } of this.bilder) { const z = bild.zug; if (!z) continue; if (!betrieb.da(z)) { bild.nimm(null); continue; } tram.s = z.s; tram.speed = z.v; tram.dwell = z.warte; tram.doors = z.tueren; tram.nextStop = z.halt; tram.hornCd = Math.max(0, tram.hornCd - dt); bild.stelle(dt, u.cx, u.cz, this.unten || this.imBahnhof || (!!u.mit && bild.cars.includes(u.mit))); }
    const mit = u.mit && this.bilder.find((b) => b.bild.cars.includes(u.mit!))?.bild; this.unten = this.roehre.update(mit?.zug?.kurs ?? null, mit?.zug ? mit.zug.s - mit.art.wagen[mit.cars.indexOf(u.mit!)].ab : 0, mit?.art.wagen[0].boden);
    const st = this.stationen; this.pax?.update(dt, { zuege: betrieb.zuege, px: u.px, py: u.py, pz: u.pz, night: u.night, unten: this.unten, station: (this.imBahnhof ? st?.in : this.unten ? st?.liste.find((q) => Math.hypot(q.o[0] - u.px, q.o[1] - u.pz) < 70) : null) ?? null, blockiert: this.blockiert ?? (() => false), bild: (z) => this.bilder.find((b) => b.bild.zug === z)?.bild.cars ?? null });
  }

  /** Unter der Erde: nur Röhre und Bahnen zeichnen; null, wenn die Stadt zu sehen ist. Der Rückgabewert stellt alles wieder her. */
  unterErde(szene: THREE.Object3D): (() => void) | null { return this.roehre.tief ? this.roehre.allein(szene, [...this.bilder.map((b) => b.bild.group), ...(this.stationen?.gruppen ?? []), ...(this.pax ? [this.pax.group] : [])]) : null; }

  /** Züge, die ein Bild brauchen, der nächste zuerst. */
  private bedarf: Zug[] = [];
  private verteile(u: BahnUmfeld) {
    const mit = u.mit && this.bilder.find((b) => b.bild.cars.includes(u.mit!))?.bild, l: { z: Zug; d: number }[] = [];
    for (const { bild } of this.bilder) { const z = bild.zug; if (z && bild !== mit && this.abstand(z, u) > SICHT + HYST) bild.nimm(null); }
    for (const z of this.betrieb.zuege) { if (!this.betrieb.da(z) || this.bilder.some((b) => b.bild.zug === z)) continue; const d = this.abstand(z, u); if (d < SICHT) l.push({ z, d }); }
    this.bedarf = l.sort((a, b) => a.d - b.d).map((q) => q.z); this.baue({ n: 1 });
  }
  /** Abstand zum nächsten Zugende außerhalb eines Tunnels, sonst unendlich. */
  private abstand(z: Zug, u: BahnUmfeld) { let d = Infinity; const { kurs: k } = z; for (const f of [0, 0.5, 1]) { const s = Math.max(0, Math.min(k.lang, z.s - k.bauart.lang * f)), p = stelle(k, s); if (this.unten || this.imBahnhof ? Math.abs(p.y - u.py) < 11 && Math.hypot(p.x - u.px, p.z - u.pz) < 170 : !(k.art[p.i] & Gleis.tunnel)) d = Math.min(d, Math.hypot(p.x - u.px, p.z - u.pz)); } return d; }
  private baue(budget: { n: number }) {
    for (const z of this.bedarf) {
      if (!this.betrieb.da(z) || this.bilder.some((b) => b.bild.zug === z)) continue; const art = z.kurs.bauart, seed = art.zug ? 0 : z.nr % 2; let b = this.bilder.find((q) => !q.bild.zug && q.bild.art === art && q.bild.seed === seed);
      if (!b) { if (!bereite(art, seed, budget)) return; const tram: BonnTram = { s: 0, speed: 0, dwell: 0, doors: 0, nextStop: 0, cars: [], hornCd: 0, blocked: false, sys: this, bild: null, blockT: 0 }; b = { tram, bild: new ZugBild(art, seed, tram) }; tram.cars = b.bild.cars; tram.bild = b.bild; this.scene.add(b.bild.group); this.bilder.push(b); }
      const k = z.kurs; b.tram.regio = art.zug; b.tram.label = `${art.zug ? '' : 'Linie '}${k.linie} nach ${k.nach}`; b.tram.blockT = 0; b.tram.blocked = false; b.bild.nimm(z);
    }
  }

  /** Freie Strecke vor jeder sichtbaren Bahn; außer Sicht und im Tunnel ist das Gleis frei. */
  private schau(u: BahnUmfeld, dt: number) {
    let l: Hindernis[] | null = null; for (const z of this.betrieb.zuege) z.frei = Infinity;
    for (const { tram, bild } of this.bilder) {
      const z = bild.zug; if (!z) continue; tram.blocked = false; const k = z.kurs, p = stelle(k, z.s); if (k.art[p.i] & Gleis.tunnel) { const st = this.imBahnhof && u.foot ? this.stationen!.in! : null; if (!st || u.foot!.y > st.steig - 0.3 || Math.abs(p.y - u.foot!.y) > 3) continue; const f = freieStrecke(k, z.s, 18 + (z.v * z.v) / (2 * k.bauart.brems), k.bauart.wagen[0].breit / 2, [{ x: u.foot!.x, z: u.foot!.z, y: u.foot!.y, heading: 0, l: 0.35, b: 0.35, v: 0, wer: null }]); z.frei = Math.max(0, f.d - 2.2); tram.blocked = z.frei < 14; if (tram.blocked && z.warte <= 0 && tram.hornCd <= 0) { tram.hornCd = 5; this.onHorn?.(p.x, p.z, false); } continue; }
      z.frei = u.zeit === undefined ? Infinity : this.rot(z, u.zeit);
      l ??= [...u.vehicles.filter((v) => !v.downed).map((v): Hindernis => ({ x: v.x, z: v.z, y: v.group.position.y, heading: v.heading, l: v.spec.length / 2, b: v.spec.width / 2, v: v.speed, wer: v })), ...u.peds.map((q): Hindernis => ({ x: q.x, z: q.z, y: null, heading: 0, l: 0.3, b: 0.3, v: 0, wer: null })), ...(u.foot ? [{ x: u.foot.x, z: u.foot.z, y: u.foot.y, heading: 0, l: 0.35, b: 0.35, v: 0, wer: null }] : [])];
      const f = freieStrecke(k, z.s, 18 + (z.v * z.v) / (2 * k.bauart.brems), k.bauart.wagen[0].breit / 2, l), fremd = f.wer && (f.wer as Vehicle).aiControlled;
      tram.blockT = z.v < 0.5 && f.d < 12 && z.warte <= 0 ? tram.blockT + dt : z.v > 3 ? 0 : tram.blockT; if (fremd && tram.blockT > GEDULD) continue;
      const frei = Math.max(0, f.d - (k.bauart.zug ? 5 : 2.2)); z.frei = Math.min(z.frei, frei); tram.blocked = frei < 14; if (tram.blocked && z.warte <= 0 && tram.hornCd <= 0) { tram.hornCd = 5; this.onHorn?.(p.x, p.z, k.bauart.zug); }
    }
  }

  /** Autos und den Spieler zu Fuß aus den Wagenkästen schieben. */
  collide(vehicles: readonly Vehicle[], foot: { x: number; y?: number; z: number } | null, onPlayer: (hit: boolean) => void) { const c = this.cars; if (c.length) stosse(c, vehicles, foot, onPlayer); }
  /** Punkte entlang der Wagen auf der Straße: Davor bremsen die Autos. */
  obstaclePoints(): { x: number; z: number }[] {
    const out: { x: number; z: number }[] = []; for (const { bild } of this.bilder) { const z = bild.zug; if (!z || z.kurs.bauart.zug || !(z.kurs.art[stelle(z.kurs, Math.max(0, z.s - 8)).i] & Gleis.eben)) continue; for (const c of bild.cars) if (c.group.visible) for (const f of [-0.4, 0, 0.4]) out.push({ x: c.x + Math.sin(c.heading) * c.spec.length * f, z: c.z + Math.cos(c.heading) * c.spec.length * f }); } return out;
  }

  private zugVon(t: Tram): Zug { return (t as BonnTram).bild!.zug!; }
  atStop(c: TramCar) { const z = this.zugVon(c.tram); return !!z && z.warte > 0.5; }
  /** Hält er gerade zum letzten Mal? Dann müssen alle aussteigen. */
  letzter(c: TramCar) { const z = this.zugVon(c.tram); return !z || z.halt >= z.kurs.halte.length - 1; }
  nextStop(c: TramCar) { const z = this.zugVon(c.tram), k = z.kurs, h = Math.min(z.halt, k.halte.length - 1), p = stelle(k, k.halte[h].s); return { x: p.x, z: p.z, dist: Math.max(0, this.betrieb.ziel(z, h) - z.s), name: k.halte[h].name }; }
  /** Wohin der Fahrgast aussteigt: auf den Bahnsteig, aus der U-Bahn an den nächsten Zugang. */
  stopSpot(t: Tram, c: TramCar = t.cars[0]) {
    const z = this.zugVon(t), k = z.kurs, h = Math.min(z.halt, k.halte.length - 1), q = stelle(k, k.halte[h].s);
    if (k.art[q.i] & Gleis.tunnel && !this.stationen?.zu(k.halte[h].name)) { const a = this.zugang(q.x, q.z); if (a) return { x: a.o[0] - a.u[0] * 2.2, z: a.o[1] - a.u[1] * 2.2, heading: Math.atan2(-a.u[0], -a.u[1]) }; const w = bonnTown.walk?.point(q.x, q.z) ?? q; return { x: w.x, z: w.z, heading: c.heading }; }
    const s = k.halte[h].rechts ? 1 : -1, r = c.spec.width / 2 + 1.1, x = c.x - Math.cos(c.heading) * s * r, w = c.z + Math.sin(c.heading) * s * r; return { x, z: w, heading: Math.atan2(-Math.cos(c.heading) * s, Math.sin(c.heading) * s), y: groundHeight(x, w, c.group.position.y + (k.art[q.i] & Gleis.tunnel ? 0.8 : 1.6)) };
  }
  /** Nächster Zugang einer Station unter (x, z). */
  private zugang(x: number, z: number) { let best: (typeof EINSTIEGE)[number] | null = null, d0 = STATION; for (const a of EINSTIEGE) { const d = Math.hypot(a.o[0] - x, a.o[1] - z); if (d < d0) { d0 = d; best = a; } } return best; }
  /** Haltestellen, an denen jemand bei (x, z) steht: am Bahnsteig oder am Zugang einer U-Bahn-Station. */
  private hier(x: number, z: number): Halteplatz[] {
    const st = this.imBahnhof ? this.stationen!.in! : null, amGleis = !!st && this.fuss !== null && Math.abs(this.fuss - st.steig) < 0.5;
    const l = this.plaetze.filter((p) => { if (p.tief !== !!st || (st && (!amGleis || p.kurs.halte[p.h].name !== st.name))) return false; const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) > 70 || Math.abs(dz) > 70) return false; return Math.abs(dx * p.dx + dz * p.dz) < p.kurs.bauart.lang / 2 + 4 && Math.abs(dx * p.dz - dz * p.dx) < STEIG && (dz * p.dx - dx * p.dz > 0) === p.kurs.halte[p.h].rechts; }); if (l.length) return l;
    if (st) return l; const a = EINSTIEGE.find((q) => { const dx = x - q.o[0], dz = z - q.o[1], s = dx * q.u[0] + dz * q.u[1], w = dz * q.u[0] - dx * q.u[1]; return s > -6 && s < TREPPE + 2 && w > q.innen[0] - 2 && w < q.innen[1] + 2; }); if (!a) return l;
    let d0 = STATION, name = ''; for (const p of this.plaetze) if (p.tief) { const d = Math.hypot(p.x - a.o[0], p.z - a.o[1]); if (d < d0) { d0 = d; name = p.kurs.halte[p.h].name; } } return this.plaetze.filter((p) => p.tief && p.kurs.halte[p.h].name === name && Math.hypot(p.x - a.o[0], p.z - a.o[1]) < STATION + 60);
  }
  /** Einsteigen: haltende Bahn an der Haltestelle, an der man steht. */
  boardable(x: number, z: number): TramCar | null {
    for (const p of this.hier(x, z)) { if (p.h >= p.kurs.halte.length - 1 || (p.tief && !this.imBahnhof && this.stationen?.zu(p.kurs.halte[p.h].name))) continue; for (const b of this.betrieb.zuege) if (b.kurs === p.kurs && b.halt === p.h && b.warte > 1.8 && this.betrieb.da(b)) { const t = this.bildFuer(b); if (!t) continue; let best = t.cars[0]; for (const c of t.cars) if (Math.hypot(c.x - x, c.z - z) < Math.hypot(best.x - x, best.z - z)) best = c; return best; } }
    return null;
  }
  /** Bild einer Bahn, auch im Tunnel (dann erst beim Einsteigen gebraucht). */
  private bildFuer(z: Zug): Tram | null { let b = this.bilder.find((q) => q.bild.zug === z); if (!b) { this.bedarf = [z, ...this.bedarf.filter((q) => q !== z)]; this.baue({ n: 3 }); b = this.bilder.find((q) => q.bild.zug === z); b?.bild.stelle(0, 0, 0, true); } return b?.tram ?? null; }
  /** Hinweis an der Haltestelle: die nächsten Bahnen mit Ziel und Wartezeit. */
  prompt(x: number, z: number): { hint: string; car: null } | null {
    const l = this.hier(x, z); if (!l.length) return null; const an: { text: string; t: number }[] = [];
    for (const p of l) { if (p.h >= p.kurs.halte.length - 1) continue; let t0 = Infinity; for (const b of this.betrieb.zuege) if (b.kurs === p.kurs) t0 = Math.min(t0, this.wartezeit(b, p.h)); if (t0 < Infinity) an.push({ text: `${p.kurs.linie} nach ${p.kurs.nach} ${t0 < 8 ? 'fährt ein' : `in etwa ${t0 < 90 ? `${Math.max(10, Math.round(t0 / 10) * 10)} s` : `${Math.round(t0 / 60)} min`}`}`, t: t0 }); }
    an.sort((a, b) => a.t - b.t); return { hint: `${l[0].kurs.halte[l[0].h].name}${an.length ? ` · ${an.slice(0, 2).map((q) => q.text).join(' · ')}` : ' · zurzeit keine Bahn'}${l[0].tief && !this.imBahnhof && this.stationen?.zu(l[0].kurs.halte[l[0].h].name) ? ' · Einstieg unten am Bahnsteig' : ''}`, car: null };
  }
  /** Nächste Züge ab einem oberirdischen Bahnhof, die früheste Abfahrt zuerst (Tafel in `bahnhofshalle.ts`); wer dort endet, fehlt. */
  abfahrten(name: string): { linie: string; nach: string; ueber: string; x: number; z: number; t: number }[] {
    const out: { linie: string; nach: string; ueber: string; x: number; z: number; t: number }[] = []; for (const p of this.plaetze) { const k = p.kurs; if (p.tief || !k.bauart.zug || k.halte[p.h].name !== name || /^(Bonn|Hbf|Bonn Hbf)$/.test(k.nach)) continue; for (const b of this.betrieb.zuege) { if (b.kurs !== k) continue; const t = this.wartezeit(b, p.h); if (t < Infinity) out.push({ linie: k.linie, nach: k.nach, ueber: k.halte.slice(p.h + 1, p.h + 4).map((h) => h.name).join(' – '), x: p.x, z: p.z, t }); } }
    return out.sort((a, b) => a.t - b.t);
  }
  /** Geschätzte Sekunden bis zum Halt `h`; ist der Zug schon vorbei, zählt seine nächste Runde. */
  private wartezeit(z: Zug, h: number): number {
    const k = z.kurs, da = this.betrieb.da(z), auf = k.bauart.halt + 9;
    /** Fahrzeit zwischen zwei Stellen samt der Halte dazwischen. */
    const fahrt = (von: number, bis: number, halte: number) => { let m = 0, n = 0; for (let s = von; s < bis; s += 40) { m += 1 / k.v[stelle(k, Math.max(0, Math.min(k.lang, s))).i]; n++; } return (n ? ((bis - von) * m) / n : 0) + halte * auf + 4; };
    if (da && z.halt === h && z.warte > 0) return z.warte > 1.8 ? 0 : Infinity; if (da && z.halt <= h) return z.warte + fahrt(z.s, this.betrieb.ziel(z, h), h - z.halt);
    return (da ? fahrt(z.s, k.lang, k.halte.length - Math.min(z.halt, k.halte.length)) + (k.bauart.zug ? 145 : 32) : z.pause) + fahrt(0, this.betrieb.ziel(z, h), h);
  }
}
