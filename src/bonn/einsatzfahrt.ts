/**
 * Einsatzfahrt in Bonn (nachgeladen mit dem Verkehr): Streife, Feuerwehr, Rettungs- und Abschleppwagen folgen derselben Fahrlinie wie der übrige
 * Verkehr, statt grobe Wegpunkte anzupeilen. Mit Blaulicht gelten Ampeln und Vorfahrt nicht; Zivilautos auf dem Weg fahren weiter oder setzen zurück.
 * Aufgerufen aus `driveRoute` (traffic/autodrive.ts) über `bonnTown.einsatz`.
 */
import type { ChunkManager } from '../world/chunkManager';
import { footprintFree } from '../traffic/autodrive';
import { STEP, type Dir, type Pt } from '../traffic/lanePath';
import { SHIFTS, shiftLimits } from '../traffic/obstacleAvoid';
import { PathDriver, drivers, level, type Limit } from '../traffic/pathDriver';
import { roadConditions, type Vehicle } from '../vehicles/vehicle';
import type { Lane } from './crossings';
import { Way, WayFlag } from './mapFormat';
import { bonnSurface, bonnTown, inBonn } from './region';
import { gassenMitte } from './stau';
import type { BonnDriver, BonnTraffic } from './traffic';
import { Route, type RoutePt, type TrafficNet } from './trafficNet';

/** Verzögerung (m/s²) der Einsatzwagen und Tempo aus `gap` m zum Stehen. */
const BREMSE = 5, aus = (gap: number, v1 = 0) => Math.sqrt(v1 * v1 + 2 * BREMSE * Math.max(0, gap));
/** Umkreis des Einsatzorts (m), Tempo dort (m/s); so lange (s) steht er dort hinter einem Hindernis, bis er als angekommen gilt. */
const ORT = 40, ORT_TEMPO = 9, ORT_WARTEN = 1;
/** Abstand (m), ab dem ein Ziel neu geplant wird; so weit neben der Linie gilt sie als verloren. */
const NEU = 25, VERLOREN = 14;
/** Aufschlag (s) für gesperrte Stücke und solche, die für Gegenverkehr zu eng sind. */
const GESPERRT = 60, ENG = 6;
/** Näher geht es nicht: So weit (m) vom Ziel darf er stehen bleiben, wenn die Straße dort endet (Verfolgung) oder Kollegen davor stehen; so lange (s) wartet er vorher. */
const WEIT = 170, REIHE = 85, REIHE_WARTEN = 2;
/** So viele Autos hintereinander machen einem Einsatzwagen gemeinsam Platz. */
const SCHLANGE = 6;
const SAMPLES = 64;

export type Einsatzfahrt = ReturnType<typeof einsatzfahrt>;

export class EinsatzFahrer extends PathDriver {
  readonly route: Route;
  private prev: RoutePt;
  private flow: Dir = { dx: 0, dz: 1 };
  /** Wegmeter der Wagenmitte und der Stelle neben dem Ziel; Abstand des Ziels von der Linie. */
  s = 0; ende = 0; quer = 0;
  private neu = true; private steht = 0; private klemmt = 0; private fest = 0;

  constructor(vehicle: Vehicle, readonly net: TrafficNet, lanes: readonly Lane[], from: number, readonly ziel: Pt, /** Räumt ein Zivilauto weg, das niemand sieht */ private weg?: (o: Vehicle) => boolean, /** Sitzt der Spieler darin? */ private besetzt?: (o: Vehicle) => boolean) {
    super(vehicle, SAMPLES); let i = 0;
    const R = this.route = new Route(net, lanes[0], from, vehicle.spec.length > 6, () => 0.99, () => lanes[++i] ?? -1); // linker Streifen: Rettungsgasse
    for (let s = -1; s < R.s && i < lanes.length + 1;) { s = R.s; R.extend(s + 400); }
    let best = Infinity; const S = R.legs[R.legs.length - 1].s0 - 12;
    for (let k = 1; k < R.pts.length; k++) {
      const a = R.pts[k - 1], b = R.pts[k]; if (b.s < S) continue; const l = b.s - a.s || 1e-6, t = Math.max(0, Math.min(1, ((ziel.x - a.x) * (b.x - a.x) + (ziel.z - a.z) * (b.z - a.z)) / (l * l)));
      const d = Math.hypot(a.x + (b.x - a.x) * t - ziel.x, a.z + (b.z - a.z) * t - ziel.z); if (d < best) { best = d; this.ende = a.s + l * t; }
    }
    this.quer = best; this.prev = R.pts.shift()!; this.advance();
  }
  get dir(): Dir { return this.flow; }
  /** Anfangsrichtung der Linie. */
  get start() { return Math.atan2(this.flow.dx, this.flow.dz); }
  /** Abstand des Wagens von der Linie (m). */
  get daneben() { const v = this.vehicle; return Math.abs((v.x - this.prev.x) * -this.flow.dz + (v.z - this.prev.z) * this.flow.dx); }

  private advance() {
    const v = this.vehicle, R = this.route;
    while (R.pts.length) {
      const t = R.pts[0], ux = t.x - this.prev.x, uz = t.z - this.prev.z, len = Math.hypot(ux, uz) || 1e-6, at = ((v.x - this.prev.x) * ux + (v.z - this.prev.z) * uz) / len;
      if (at < len || R.pts.length < 2) { this.s = this.prev.s + Math.max(0, at); this.flow = { dx: ux / len, dz: uz / len }; break; }
      this.prev = R.pts.shift()!;
    }
    R.trim(this.s);
  }

  /** An stehenden Wagen geht es vorbei, auch wenn sie nur warten; am Einsatzort reiht er sich hinter den anderen Einsatzwagen ein. */
  protected override passable(o: Vehicle): boolean { return this.langsamer(o) || o.speed < 0.8 && !(this.reihe && (o.anchored || o.careful) && Math.hypot(o.x - this.ziel.x, o.z - this.ziel.z) < ORT); }
  private reihe = false;
  /** Straßenrennen: Er überholt auch fahrende Autos. Der Wagen neben ihm und sein Wunschtempo ohne Vordermann. */
  private rennt = false; private ueber: Vehicle | null = null; private wunsch = 0;
  private langsamer(o: Vehicle) { return this.rennt && o.aiControlled && !o.careful && o.speed < this.wunsch - 3 && Math.cos(o.heading - this.vehicle.heading) > 0.8; }
  protected override avoid(...a: Parameters<PathDriver['avoid']>) {
    const o = this.ueber; if (o && this.around) { const l = o.spec.length / 2; this.around = { x: o.x + Math.sin(o.heading) * l, z: o.z + Math.cos(o.heading) * l }; } // die Stelle, hinter der er wieder einschert, fährt mit
    super.avoid(...a); this.ueber = this.around ? (this.blocker && this.blocker.speed >= 0.8 ? this.blocker : this.ueber) : null;
  }
  protected override passing(dt: number, fs: number, limit: Limit) { super.passing(dt, fs, this.ueber && !this.obst ? () => {} : limit); }
  protected override berth(o: Vehicle) { return o.aiControlled || o.wrecked || o.anchored ? 0.22 : 0.12; }

  /** Ein Schritt; liefert den Abstand zum Ziel, `stop` heißt angekommen (näher kommt er auf der Straße nicht heran). */
  fahre(dt: number, world: ChunkManager | null, alle: readonly Vehicle[], stop: number, jagd = false, rennt = false): number {
    this.rennt = rennt; this.zug = rennt ? 6.5 : 3; const v = this.vehicle, fs = v.forwardSpeed, front = v.spec.length / 2, p = this.path, z = this.ziel;
    if (v.ghostT > 0) v.ghostT -= dt; this.alter += dt;
    this.advance(); p.build(v.x, v.z, this.prev, this.route.pts, this.flow, Math.ceil((front + 9 + Math.max(0, fs) * 2.4 + (this.stuckCount > 1 ? 18 : 0)) / STEP) + 1); if (this.neu) { this.neu = false; this.shift = this.seite; }
    const d = Math.hypot(z.x - v.x, z.z - v.z), halt = this.ende - (this.quer < stop ? Math.sqrt(stop * stop - this.quer * this.quer) : 0), rest = halt - this.s;
    const others = alle.filter((o) => o !== v && o.towedBy !== v && v.towedBy !== o && !(Math.hypot(o.x - z.x, o.z - z.z) < 3 && o.speed < 0.5)); // das Ziel selbst (Wrack) ist kein Hindernis
    if (this.versuche > 1 && this.fremd) { const i = others.indexOf(this.fremd); if (i >= 0) others.splice(i, 1); } // zweimal vergeblich: am geparkten Auto entlangdrängen, die Kollision schiebt es weg
    if (this.kehre(dt, world, others, fs)) return d;
    if (rest < (Math.abs(fs) < 0.3 ? 1.5 : 0.6)) { v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world); this.why = ''; this.da = v.speed < 0.8; return v.speed < 0.8 ? Math.min(d, stop) : d; }
    if (this.backT > 0) { this.reverse(dt, world, others, [], fs); return d; }
    let desired = Infinity, hold = false; this.why = ''; this.reihe = d < ORT && stop > 8;
    const limit: Limit = (speed, why = '', halten = false) => { if (speed < desired) { desired = speed; if (why) this.why = why; } if (halten) hold = true; };
    const nass = 0.72 + 0.28 * roadConditions.grip, legs = this.route.legs, tempo = (k: number) => Math.min(jagd ? 32 : 22, legs[k].v * (jagd ? 1.9 : 1.35) + (jagd ? 3 : 1.5)) * nass;
    limit(tempo(0)); for (let i = 1; i < legs.length && legs[i].s0 < this.s + 120; i++) limit(aus(legs[i].s0 - this.s - front, tempo(i)));
    this.bogen(limit); limit(aus(rest)); if (!jagd) limit(aus(rest - ORT + stop, ORT_TEMPO));
    for (const g of this.route.gates) { const gap = g.stop - this.s - front; if (gap > 45) break; if (gap > -2 && g.rule > 1) limit(aus(gap, jagd ? 14 : 9)); } // vorsichtig in die Kreuzung
    this.gleise(fs, front, limit);

    // Ausweichen: ganze Fahrbahn, nach kurzem Warten auch der Rand des Gehwegs (feste Hindernisse prüft `avoid`)
    const { way, off, lane } = legs[0], half = way.w / 20, lim = shiftLimits(half, off, v.spec.width, false), rand = this.klemmt > 1.5 ? 1.4 : 0;
    lim.max = Math.max(0, lim.max - (lane & 1 ? way.pl : way.pr) / 10 + rand); lim.min = Math.min(0, lim.min + (lane & 1 ? way.pr : way.pl) / 10 - rand); if (way.flags & WayFlag.einbahn || this.klemmt > 1.5) lim.soft = -Infinity;
    // Rettungsgasse: Stockt es vor ihm auf mehreren Streifen, fährt er zwischen dem linken und dem nächsten hindurch
    if ((this.gasseT -= dt) <= 0) { this.gasseT = 0.4; const f = this.flow, m = legs[1] && legs[1].s0 - this.s < 14 ? gassenMitte(legs[1].way, (legs[1].lane & 1) === 1) : gassenMitte(way, (lane & 1) === 1); this.gasse = m && others.some((o) => { if (!o.aiControlled || o.careful || o.speed > 7) return false; const dx = o.x - v.x, dz = o.z - v.z, l = dx * f.dx + dz * f.dz; return l > -4 && l < 60 && Math.abs(dx * f.dz - dz * f.dx) < 5.5 && Math.sin(o.heading) * f.dx + Math.cos(o.heading) * f.dz > 0.7; }) ? m : 0; }
    this.wunsch = desired; this.avoid(dt, world, others, [], lim, this.gasse, off, half, fs); this.passing(dt, fs, limit); if (this.around) desired = Math.max(desired, Math.min(rest > 1 ? 4 : 1, aus(rest)));
    this.follow(dt, others, [], front, fs, limit);
    this.raeumen(dt, fs, others); this.schieben(dt, fs, world, others);

    // hinter Kollegen, die schon am Ort stehen: angekommen, sonst wartete er auf eine Lücke, die es nicht gibt
    this.reiheT = Math.abs(fs) < 0.4 && d < (jagd ? WEIT : REIHE) && (this.versuche > 1 || this.kollege(this.blocker) || this.kollege(this.leader)) ? this.reiheT + dt : Math.max(0, this.reiheT - dt); this.da = this.reiheT > REIHE_WARTEN;
    if (this.da) { v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world); return Math.min(d, stop); }
    const wartet = desired < 0.8, o = this.blocker ?? this.leader; if (wartet && o && (o.wrecked || o.anchored || o.careful || this.klemmt > (o.aiControlled ? 14 : 8)) && Math.abs(fs) < 0.4 && d >= ORT) this.zu += dt; else if (fs > 2) { this.zu = 0; if (this.alter > 6) this.versuche = 0; }
    if (Math.abs(fs) < 0.4) { this.klemmt += dt; if (!hold) this.stuckT += dt; } else { if (fs > 2) { this.klemmt = 0; this.fest = Math.max(0, this.fest - dt * 0.2); } this.stuckT = 0; }
    if (!jagd && d < ORT && Math.abs(fs) < 0.5 && (wartet || this.stuckT > 1)) { if ((this.steht += dt) > ORT_WARTEN) { this.da = true; v.update(dt, { throttle: 0, steer: 0, handbrake: true }, world); return Math.min(d, stop); } } else this.steht = 0; // am Ort hinter anderen: angekommen
    if (this.stuckT > (desired > 1 ? 0.9 : 3) && !hold) this.loesen(world, others, desired > 1);
    this.drive(dt, world, fs, desired, hold); return d;
  }

  /** Näher kommt er auf der Straße nicht heran: Er steht am Ende seines Wegs oder in der Reihe hinter Kollegen, die dort stehen. */
  da = false;
  /** So oft hat er an dieser Stelle schon neu geplant. */
  versuche = 0;
  private reiheT = 0;
  /** Steht vor mir ein Kollege, der am selben Einsatzort schon hält? */
  private kollege(o: Vehicle | null): boolean { const f = o && o.speed < 0.5 ? drivers.get(o) : undefined; if (!(f instanceof EinsatzFahrer) || Math.hypot(f.ziel.x - this.ziel.x, f.ziel.z - this.ziel.z) > 45) return false; const steht = f.alter === this.stand.get(f); this.stand.set(f, f.alter); return f.da || steht; }
  /** Uhr der Vordermänner beim letzten Blick: Läuft sie nicht weiter, ist die Besatzung ausgestiegen. */
  private stand = new WeakMap<EinsatzFahrer, number>();

  /** So lange (s) steht er vor einer versperrten Straße (Wrack, abgesperrter Unfallort). */
  zu = 0;
  /** Sekunden seit der Planung. */
  alter = 0;
  private kehreT = 0; private kehrDir: 1 | -1 = 1; private kehrS = 0;
  /** Steht er quer oder verkehrt herum zur Fahrlinie, wendet er in Zügen vor und zurück. */
  private kehre(dt: number, world: ChunkManager | null, others: readonly Vehicle[], fs: number): boolean {
    const v = this.vehicle, d = Math.atan2(Math.sin(this.start - v.heading), Math.cos(this.start - v.heading)); if (Math.abs(d) < (this.kehreT ? 0.7 : 1.75)) { this.kehreT = 0; return false; }
    if (!this.kehreT) { this.kehrDir = 1; this.kehrS = Math.sign(d) || 1; } this.kehreT += dt; this.stuckT = 0;
    const L = v.spec.length / 2, frei = this.roomAt(this.kehrDir * (L + 0.3), world, others, []), rollt = Math.abs(fs); if (!frei && rollt < 1.2) this.kehrDir = -this.kehrDir as 1 | -1;
    v.update(dt, frei ? { throttle: rollt > 3 ? 0 : this.kehrDir * 0.6, steer: this.kehrS * this.kehrDir * (v.spec.length > 6 ? 2.2 : 1.4), handbrake: false } : { throttle: 0, steer: 0, handbrake: true }, world);
    v.heading += this.kehrS * dt * (rollt > 0.4 ? 0.55 : 0.3); if (this.kehreT > 7) v.ghostT = 1; this.shift = this.seite; this.goal = 0; return true; // enger als der echte Wendekreis: In schmalen Straßen käme ein langer Wagen sonst nie herum
  }
  /** Seitlicher Abstand von der Linie (rechts positiv), höchstens so weit, wie er sich in einem Stück zurückholen lässt. */
  private get seite() { return Math.max(-5, Math.min(5, this.path.lateral)); }

  /** Bögen: schneller als der übrige Verkehr. */
  private bogen(limit: Limit) {
    const p = this.path, a = (this.vehicle.spec.length > 6 ? 2.6 : this.rennt ? 5.6 : 4.2) * roadConditions.grip;
    for (const [span, min] of [[4, 0.12], [12, 0.05]]) for (let k = 0; k + span < p.n; k++) { const b = Math.abs(p.tx[k] * p.tz[k + span] - p.tz[k] * p.tx[k + span]); if (b > min) limit(aus(k * STEP, Math.sqrt((a * STEP * span) / b))); }
  }
  /** Geschlossene Schranke: auch mit Blaulicht warten. */
  private gleise(fs: number, front: number, limit: Limit) {
    for (const l of this.route.legs) { if (l.s0 > this.s + 60) return; for (const q of this.net.rules.bahn(l.lane)) { const gap = l.s0 + q.s - this.s - front; if (q.zu && gap > -1.2 && gap < 50 && !(fs > 1.5 && gap < (fs * fs) / 16 - 0.5)) { limit(aus(gap), 'rail', true); return; } } }
  }

  /** Zivilauto im Weg: Wer in dieselbe Richtung steht, fährt weiter, wer entgegenkommt, setzt zurück. */
  private raeumen(dt: number, fs: number, others: readonly Vehicle[]) {
    if (Math.abs(fs) > 2) { this.fest = 0; return; } const o = this.blocker ?? this.leader, ai = o && !o.wrecked && !o.anchored ? (drivers.get(o) as BonnDriver | undefined) : undefined; if (!o || !ai || !('platz' in ai)) return;
    if ((this.fest += dt) > 2.5 && this.weg?.(o)) { this.fest = 0; this.blocker = this.leader = this.obst = null; this.scanT = 0; return; }
    if (this.fest <= 0.7) return; const wohin = Math.cos(o.heading - this.vehicle.heading) > -0.2 ? 'vor' : 'zurueck'; ai.platz(wohin);
    // Steht hinter (oder vor) ihm schon der Nächste, muss die ganze Schlange mit, sonst kommt keiner vom Fleck
    const r = wohin === 'vor' ? 1 : -1; let letzter = o;
    for (let n = 0; n < SCHLANGE; n++) {
      const sn = Math.sin(letzter.heading) * r, cs = Math.cos(letzter.heading) * r, q = others.find((w) => { if (w === letzter || w.anchored || w.wrecked || w.speed > 2) return false; const dx = w.x - letzter.x, dz = w.z - letzter.z, l = dx * sn + dz * cs - (w.spec.length + letzter.spec.length) / 2; return l > -1 && l < 7 && Math.abs(dx * cs - dz * sn) < 2.2 && Math.cos(w.heading - letzter.heading) > 0.7; });
      const a = q && (drivers.get(q) as BonnDriver | undefined); if (!q || !a || !('platz' in a)) return; a.platz(wohin); letzter = q;
    }
  }

  private gasse = 0; private gasseT = 0;
  private schiebT = 0; private geschoben: Vehicle | null = null;
  /** Geparktes Auto, das beim letzten Versuch im Weg stand. */
  fremd: Vehicle | null = null;
  /** Ein geparktes Auto ragt in die enge Straße: Er drückt es langsam beiseite, soweit dort Platz ist. Das Auto des Spielers bleibt stehen. */
  private schieben(dt: number, fs: number, world: ChunkManager | null, others: readonly Vehicle[]) {
    const v = this.vehicle, o = this.blocker ?? this.leader; if (!o || o.aiControlled || o.anchored || o.careful || o.wrecked || o.speed > 0.3 || Math.abs(fs) > 0.6 || this.besetzt?.(o)) return;
    if (o !== this.geschoben) { this.geschoben = this.fremd = o; this.schiebT = 0; }
    if ((this.schiebT += dt) < 3) return; const p = this.path; let k = 0, best = Infinity; for (let i = 0; i < p.n; i++) { const d = Math.hypot(o.x - p.x[i], o.z - p.z[i]); if (d < best) { best = d; k = i; } }
    const nx = -p.tz[k], nz = p.tx[k], q = (o.x - p.x[k]) * nx + (o.z - p.z[k]) * nz, m = (Math.sign(q) || 1) * 0.5 * dt, x = o.x + nx * m, z = o.z + nz * m;
    if (Math.abs(q) > (v.spec.width + o.spec.width) / 2 + 0.35 || [-0.35, 0, 0.35].some((f) => world?.pushOutCircle(x + Math.sin(o.heading) * f * o.spec.length, z + Math.cos(o.heading) * f * o.spec.length, o.spec.width / 2, level(o))) || !footprintFree(o, o.heading, others.filter((w) => w !== o), x, z)) return;
    o.x = x; o.z = z; o.sync(); this.scanT = Math.min(this.scanT, 0.1);
  }

  /** Festgefahren: zurücksetzen, dann kurz durch Kleinteile, zuletzt ein paar Meter auf der Fahrlinie weiter. */
  private loesen(world: ChunkManager | null, others: readonly Vehicle[], wand: boolean) {
    const v = this.vehicle; this.stuckT = 0; this.stuckCount++; this.scanT = 0; this.around = null; this.obst = null;
    v.ghostT = 3; const egal = this.stuckCount > 5;
    if (this.stuckCount >= 3) for (let m = 2.5; m < 30; m += 1.2) {
      const k = Math.round(m / STEP); if (k >= this.path.n || this.s + m > this.ende) break; const p = this.path, h = Math.atan2(p.tx[k], p.tz[k]);
      for (const q of [0, ...SHIFTS.slice(0, 8)]) { const x = p.x[k] - p.tz[k] * q, z = p.z[k] + p.tx[k] * q; if ((!egal && [-0.35, 0, 0.35].some((f) => world?.pushOutCircle(x + p.tx[k] * f * v.spec.length, z + p.tz[k] * f * v.spec.length, v.spec.width / 2, level(v)))) || !footprintFree(v, h, others, x, z)) continue; v.x = x; v.z = z; v.heading = h; v.sync(); this.stuckCount = 0; this.shift = this.goal = q; return; }
    }
    if (wand || this.obst) this.backT = 1.1;
  }
}

/** Weg der Einsatzwagen: gesperrte Stücke meiden, für Gegenverkehr zu enge möglichst auch. */
export function einsatzWeg(net: TrafficNet, von: Pt, nach: Pt & { y?: number }, heading: number | null, sperre = -1) {
  const g = net.graph, weg = g.spur(von, nach, heading, (l) => (net.rules.shut.has(l) || l === sperre ? GESPERRT : 0) + (g.ways[g.edges[l >> 1].way].cls > Way.sammel && !(g.ways[g.edges[l >> 1].way].flags & WayFlag.einbahn) && net.way(l).w - net.way(l).pl - net.way(l).pr < 42 ? ENG : 0)); if (!weg) return null;
  const l = weg.lanes[0]; return { lanes: weg.lanes, from: l & 1 ? g.edges[l >> 1].len - weg.from : weg.from };
}

/** Der Fahrdienst: ein Fahrer je Einsatzwagen, neu geplant, sobald sich das Ziel verschiebt. */
export function einsatzfahrt(verkehr: BonnTraffic) {
  const fahrer = new WeakMap<Vehicle, EinsatzFahrer>();
  /** Einsatzorte unter Brücken [x, z, Höhe], zuletzt gebraucht (s). */
  const unten: { x: number; z: number; y: number; t: number }[] = [];
  const ziel = bonnTown.ziel = (x: number, z: number) => {
    const o = verkehr.vehicles.find((v) => v.wrecked && Math.hypot(v.x - x, v.z - z) < 3), p = o ? null : verkehr.leute?.find((q) => q.state === 'down' && Math.hypot(q.x - x, q.z - z) < 3), s = verkehr.spieler, y = o ? o.group.position.y : p ? p.human.group.position.y : s && Math.hypot(s.x - x, s.z - z) < 12 ? s.y : undefined;
    if (y !== undefined && y < bonnSurface(x, z, 1e6) - 2.5) { const u = unten.find((q) => Math.hypot(q.x - x, q.z - z) < 20); if (u) u.t = performance.now(); else unten.push({ x, z, y, t: performance.now() }); } return y;
  };
  bonnTown.ebene = (x, z) => { for (let i = unten.length - 1; i >= 0; i--) { const u = unten[i]; if (performance.now() - u.t > 90_000) unten.splice(i, 1); else if (Math.abs(u.x - x) < 45 && Math.abs(u.z - z) < 45) return u.y + 1.5; } return Infinity; };
  return (v: Vehicle, st: { aligned?: boolean }, tx: number, tz: number, stop: number, dt: number, world: ChunkManager | null, jagd = false, rennt = false): number | null => {
    if (!inBonn(tx, tz)) return null; let f = fahrer.get(v);
    const alt = f, zu = !!f && f.zu > 2.5, sperre = zu ? f!.route.legs[0].lane : -1;
    if (!f || zu || (Math.hypot(f.ziel.x - tx, f.ziel.z - tz) > NEU && (!jagd || f.alter > 1.2)) || (f.daneben > VERLOREN && v.speed > 0.5 && f.alter > 3)) {
      const frei = !st.aligned && v.speed < 2, weg = einsatzWeg(verkehr.roads, v, { x: tx, z: tz, y: ziel(tx, tz) }, frei ? null : zu ? v.heading + Math.PI : v.heading, sperre); if (!weg) return null;
      f = new EinsatzFahrer(v, verkehr.roads, weg.lanes, weg.from, { x: tx, z: tz }, (o) => verkehr.raeume(o), (o) => !!verkehr.spieler && Math.hypot(o.x - verkehr.spieler.x, o.z - verkehr.spieler.z) < 2.5); if (alt && zu) { f.versuche = alt.versuche + 1; f.fremd = alt.fremd; } fahrer.set(v, f);
      if (frei && Math.abs(Math.sin((f.start - v.heading) / 2)) > 0.5 && footprintFree(v, f.start, verkehr.vehicles)) { v.heading = f.start; v.sync(); } st.aligned = true;
    }
    return f.fahre(dt, world, verkehr.vehicles, stop, jagd, rennt);
  };
}
