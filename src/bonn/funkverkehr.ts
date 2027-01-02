/**
 * Hört den Diensten zu und lässt sie miteinander reden (`funk.ts`): Leitstelle, Streifen, Hubschrauber „Hummel“, SEK, GSG 9, Kripo, Rettungsdienst,
 * Feuerwehr, Abschleppdienst und Stadt. Jede Meldung gehört zu etwas, das im Spiel geschieht, und viele lösen den nächsten Schritt erst aus:
 * Wagen ohne Sicht fahren zum gemeldeten Ort, einer schneidet den Weg ab, Sanitäter rücken nach der Freigabe vor, der Abschleppwagen kommt auf
 * Bestellung der Polizei, danach die Bereitschaft der Stadt, und erst nach deren Meldung geht die Straße wieder auf. Was gesprochen wurde, füllt das
 * Lagebild (`lagebild.ts`) für Karten und Handy. Rufnamen der Wagen sind erfunden, „Hummel“ ist der echte Rufname der Polizeiflieger in NRW.
 */
import type { Human } from '../npc/human';
import type { PoliceManager } from '../npc/police';
import type { TaskCase } from '../npc/taskForce';
import type { DispatchService } from '../traffic/dispatch';
import type { MedicIncident } from '../traffic/medics';
import type { RepairCrew, RepairJob } from '../traffic/repairCrew';
import type { RescueService } from '../traffic/rescue';
import type { Vehicle } from '../vehicles/vehicle';
import { type Behoerden, sektor } from './behoerden';
import { Funk, gespraech, LEIT, richtung, type Kanal, type Spruch } from './funk';
import { FILTER, Funkanzeige } from './funkanzeige';
import { Funklage, klinikName } from './funklage';
import { STATUS, type Status, anfahrt, anfahrtszeit, kurzort, ortsangabe, wagenText, zahl } from './funksprache';
import { KLINIKEN, naechsterOrt } from './aufwachen';
import { type Einheit, Lagebild, STELLEN, type Stellenart } from './lagebild';
import { Way } from './mapFormat';
import type { Raeumdienst, RaeumAuftrag } from './raeumdienst';
import { bonnTown, inBonn } from './region';
import type { Stau } from './stau';

export interface FunkLage {
  police: PoliceManager; stars: number; x: number; z: number; driving: Vehicle | null; sichtbar: boolean;
  medics: readonly MedicIncident[]; rescue: RescueService['incidents']; fall: TaskCase | null;
  /** Notrufe des Spielers, Schäden für den Bautrupp, Bereitschaft der Stadt, Staus, laufende Verkehrskontrolle. */
  notrufe: DispatchService['calls']; bau: { readonly jobs: readonly RepairJob[]; readonly active: RepairCrew['active'] }; raeum: Raeumdienst | null; staus: readonly Stau[]; kontrolle: { k: { x: number; z: number; name: string }; aus: unknown } | null;
  /** Großschadenslage (Mitte), Regen 0..1, glatte Straßen, eigener Wagen des Spielers. */ gross: { x: number; z: number } | null; regen: number; glatt: boolean; eigen: boolean;
  /** Stimme des Rechners liest den Funk vor. */ vorlesen: boolean;
  /** Einstellung „Funk mithören“, Ton aus (Innenraum) und Ausgang für Geräusche. */ an: boolean; ton: { ctx: AudioContext; out: AudioNode } | null; ende: 'frei' | 'gefasst' | 'tot';
}
type Einsatz = RescueService['incidents'][number];
type Mehr = Partial<Spruch>;
/** Abstand (s) zwischen zwei Ortsmeldungen bei Sicht; so weit voraus (m) und so lange (s) schneidet ein Wagen den Weg ab, ab diesem Tempo (m/s). */
export const MELDE_ABSTAND = 8, ABFANG = { sekunden: 14, nah: 110, weit: 300, dauer: 16, tempo: 4 } as const;
/** Nummern der Streifen; 14 ist die Streife der Verkehrskontrolle (`main.ts`). */
const STREIFEN = Array.from({ length: 29 }, (_, i) => 11 + i).filter((n) => n % 10 && n !== 14);
/** Bezeichnung des bestellten Abschleppwagens. */
const HAKEN = { small: 'ein Kleinabschlepper', normal: 'ein Wagen mit Hubbrille', emergency: 'ein Wagen für Einsatzfahrzeuge', heavy: 'der große Plateauwagen' } as const;

export class FunkVerkehr {
  readonly funk = new Funk(); readonly bild = new Lagebild(); readonly anzeige = new Funkanzeige(); readonly mehr = new Funklage(this);
  private namen = new WeakMap<object, string>(); private zaehler: Record<string, number> = {};
  private stars = 0; private sicht = false; private meldeT = 0; private ohneT = 0; private abfangT = 0; private sucheT = 0; private cops = new Set<object>(); private sperren = new Set<object>(); private gefallen = new WeakSet<object>(); private heli = false;
  private stand = new WeakMap<object, string>(); private freigabe = new WeakSet<object>(); private letzte = { x: 0, z: 0 }; private zug = { x: 0, z: 0 }; private fall: TaskCase | null = null; private fallPhase = '';
  private jobs = new Map<object, 'neu' | 'laeuft'>(); private staus = new Map<object, string>(); private kontrolle: object | null = null; private readonly gesucht = {}; private standT = 0; private lage: FunkLage | null = null;

  constructor(readonly b: Behoerden, /** Welcher Abschleppwagen zum Wrack passt (`towKindFor`) */ private haken: (w: Vehicle) => keyof typeof HAKEN = () => 'normal') {
    b.zugriff.onBlend = (_x, _y, _z, d) => { this.anzeige.blenden(d < 4 ? 1.8 : d < 9 ? 1 : 0); this.anzeige.knall(d); };
  }

  /** Fester Rufname je Wagen. */
  name(v: object, art: string): string { let n = this.namen.get(v); if (!n) { const k = (this.zaehler[art] = (this.zaehler[art] ?? 0) % (art === 'Streife' ? STREIFEN.length : art === 'Hummel' ? 9 : 20) + 1); this.namen.set(v, n = art === 'Streife' ? `Bonn ${STREIFEN[k - 1]}` : `${art} ${k}`); } return n; }
  private rufname(v: Vehicle) { return this.name(v, v.spec.kraft === 'gsg9' ? 'GSG 9 Boden' : v.spec.kraft === 'sek' ? 'SEK' : 'Streife'); }
  ort(x: number, z: number) { return ortsangabe(bonnTown.map, x, z); }
  kurz(x: number, z: number) { return kurzort(bonnTown.map, x, z); }
  spruch(kanal: Kanal, von: string, text: string, m: Mehr = {}, wer?: Human): Spruch { return { kanal, von, an: LEIT[kanal], text, ...m, beginn: (d) => { m.beginn?.(d); if (wer) this.b.zugriff.sprich(wer, d); if (this.anzeige.hoert({ kanal } as Spruch)) this.anzeige.sprich(this.funk.aktiv?.s ?? null, d); } }; }
  sag(kanal: Kanal, von: string, text: string, m: Mehr = {}, wer?: Human) { this.funk.sende(this.spruch(kanal, von, text, m, wer)); }
  leit(kanal: Kanal, an: string, text: string, m: Mehr = {}) { this.sag(kanal, LEIT[kanal], text, { an, ...m }); }
  rede(...l: Spruch[]) { this.funk.sende(gespraech(...l)); }
  /** Statuswechsel eines Einsatzes genau einmal melden. */
  private wechsel(k: object, stand: string): boolean { if (this.stand.get(k) === stand) return false; this.stand.set(k, stand); return true; }
  /** Trägt eine Stelle ins Lagebild ein, sobald davon die Rede ist. */
  stelle(k: object, art: Stellenart, x: number, z: number): Mehr { return { ort: { x, z }, beginn: () => this.bild.melde(k, art, x, z, this.kurz(x, z), this.funk.uhr) }; }

  update(dt: number, l: FunkLage) {
    this.lage = l; const a = this.anzeige; if (l.ton) a.ausgang = l.ton; a.laut = l.an; a.vorlesen = l.vorlesen; this.funk.redet ??= () => a.redet;
    if (inBonn(l.x, l.z)) { this.fahndung(dt, l); this.kraefte(l); this.rettung(l); this.wracks(l); this.notrufe(l); this.stadt(l); this.verkehr(l); this.kripo(l); this.mehr.update(dt, l); if ((this.standT -= dt) <= 0) { this.standT = 0.5; this.ordne(l); } }
    else if (this.stars || this.bild.stellen.size) { this.stars = 0; this.sicht = false; this.funk.leeren(); this.bild.leeren(); this.mehr.leeren(); this.b.funkOrt = this.b.abfang = null; }
    this.funk.update(dt); a.zeige(dt, this.funk.aktiv?.s ?? null, this.funk.verlauf, this.funk.uhr, l);
  }

  // ------------------------------------------------------------ Fahndung
  private fahndung(dt: number, l: FunkLage) {
    const p = l.police, stars = l.stars, vorher = this.stars, was = l.driving ? wagenText(l.driving, l.driving.paint, false) : 'Person zu Fuß', kurzWas = l.driving ? l.driving.spec.name : 'Person zu Fuß', wo = this.ort(l.x, l.z); this.stars = stars;
    if (!stars) {
      if (vorher) { this.funk.leeren(['polizei', 'zugriff']); this.b.funkOrt = null; this.b.abfang = null; this.cops.clear(); this.heli = false; this.sicht = false; this.bild.stellen.delete(this.gesucht); const n = p.cops.length, schluss = l.ende === 'frei' ? 'Fahndung ergebnislos beendet. Alle Kräfte zurück in den Streifendienst.' : 'Einsatz beendet, alle Kräfte einrücken.';
        const ende = this.spruch('polizei', LEIT.polizei, schluss, { an: 'alle Kräfte', rang: 1 }), ja = n ? [this.spruch('polizei', this.rufname(p.cops[0].vehicle), 'Verstanden, rücken ein. Ende.')] : [];
        if (l.ende === 'gefasst') this.rede(this.spruch('polizei', this.melder(l).name, `Person festgenommen, ${wo}. Fahndung kann aufgehoben werden.`, { rang: 1 }), ende); else this.rede(ende, ...ja); }
      return;
    }
    if (!vorher) { this.b.funkOrt = { x: l.x, z: l.z }; this.letzte = { x: l.x, z: l.z }; this.leit('polizei', 'alle Wagen', `Fahndung nach ${was}. Zuletzt ${wo}. Wer kann übernehmen?`, { rang: 1, ...this.stelle(this.gesucht, 'gesucht', l.x, l.z) }); }
    if (stars > vorher) {
      if (stars === 3) this.leit('polizei', 'alle Wagen', 'Täter gilt als gefährlich, Eigensicherung beachten. Ausfallstraßen sperren.', { rang: 1 });
      if (stars >= 4 && vorher < 4) this.rede(this.spruch('zugriff', LEIT.zugriff, `Bewaffneter Täter, ${wo}. SEK übernimmt den Zugriff.`, { an: 'SEK', rang: 1 }), this.spruch('zugriff', 'SEK', 'Verstanden, übernehmen. Streifen bilden einen äußeren Ring, niemand geht vor.', { an: 'alle Wagen' }));
      if (stars >= 5) this.leit('zugriff', 'GSG 9', `Lage eskaliert, ${wo}. Bundespolizei mit GSG 9 und Hubschrauber angefordert.`, { rang: 1 });
    }
    // neue Wagen und Sperren
    for (const c of p.cops) if (!this.cops.has(c)) { this.cops.add(c); const v = c.vehicle, z = this.b.funkOrt ?? l, wie = anfahrt(v.x, v.z, z.x, z.z, this.kurz(v.x, v.z)); this.sag(v.spec.kraft ? 'zugriff' : 'polizei', this.rufname(v), v.spec.kraft ? `Vier Kräfte auf Anfahrt, ${wie}.` : `Übernehmen, ${wie}.`, { frist: 9 }); }
    for (const s of p.blocks) if (!this.sperren.has(s)) { this.sperren.add(s); this.sag('polizei', this.name(s.cars[0]?.vehicle ?? s, 'Streife'), `Sperre steht: ${this.ort(s.x, s.z)}, ${zahl(s.cars.length, 'Wagen quer', 'Wagen quer')}, Nagelband liegt aus.`, { rang: 1, ...this.stelle(s, 'sperre', s.x, s.z) }, s.officers[0]?.human); }
    if (p.heli && !p.heli.leaving && !this.heli) { this.heli = true; this.sag('polizei', this.name(p.heli, 'Hummel'), 'In der Luft, im Anflug. Übernehme gleich die Sicht von oben.', { frist: 9 }); } else if (!p.heli) this.heli = false;
    for (const o of p.officers) if (o.state === 'down' && o.hp <= 0 && !this.gefallen.has(o)) { // Kollege am Boden: Notruf auf dem gemeinsamen Kanal
      this.gefallen.add(o); const zeuge = p.officers.find((q) => q.state === 'run' && !q.guard && Math.hypot(q.x - o.x, q.z - o.z) < 60);
      this.sag('gemeinsam', zeuge?.car ? this.rufname(zeuge.car) : this.name(zeuge ?? o, 'Streife'), `Beamter verletzt, ${this.ort(o.x, o.z)}! Brauchen sofort einen Rettungswagen.`, { rang: 2, schluessel: 'verletzt', ...this.stelle(o, 'verletzt', o.x, o.z), antwort: this.spruch('gemeinsam', LEIT.gemeinsam, 'Verstanden, Rettungswagen ist alarmiert. Stelle sichern.', { an: 'alle Kräfte' }) }, zeuge?.human);
    }
    // Ort des Flüchtigen
    const jetzt = l.sichtbar; this.meldeT -= dt; this.abfangT -= dt; this.sucheT -= dt; this.ohneT = jetzt ? 0 : this.ohneT + dt;
    if (l.driving && l.driving.speed > 2) this.zug = { x: l.driving.vx, z: l.driving.vz }; else if (Math.hypot(l.x - this.letzte.x, l.z - this.letzte.z) > 4) { this.meldeT = Math.min(this.meldeT, MELDE_ABSTAND); this.zug = { x: l.x - this.letzte.x, z: l.z - this.letzte.z }; }
    if (jetzt && (!this.sicht || this.meldeT <= 0)) {
      const wieder = !this.sicht, x = l.x, z = l.z, steht = l.driving ? l.driving.speed < 2 : Math.hypot(x - this.letzte.x, z - this.letzte.z) < 6, w = this.melder(l), kmh = l.driving ? Math.round(l.driving.speed * 0.36) * 10 : 0;
      this.sicht = true; this.meldeT = MELDE_ABSTAND * (steht ? 3 : 1); this.letzte = { x, z }; const wen = wieder && l.driving ? wagenText(l.driving, l.driving.paint, w.nah) : kurzWas; // Das Kennzeichen liest nur, wer nah genug ist
      const text = `${wieder && vorher ? 'Sichtkontakt! ' : ''}${wen} ${steht ? 'steht' : l.driving ? 'fährt' : 'läuft'} ${steht ? `an der Stelle ${wo}` : `über ${wo}, Richtung ${richtung(this.zug.x, this.zug.z)}`}${kmh >= 80 ? `, etwa ${kmh} km/h` : ''}.`;
      this.sag('polizei', w.name, text, { schluessel: 'ort', rang: wieder ? 1 : 0, frist: 7, ...this.stelle(this.gesucht, 'gesucht', x, z), los: () => { this.b.funkOrt = { x, z }; } }, w.h);
      if (!steht && l.driving && l.driving.speed > ABFANG.tempo) this.schneideAb(l);
    }
    if (!jetzt && this.sicht && this.ohneT > 2.5) {
      this.sicht = false; const m = p.lastSeen ?? l, sp = this.ort(m.x, m.z), n = p.cops.length; this.b.funkOrt = p.lastSeen ? { ...p.lastSeen } : this.b.funkOrt; this.b.abfang = null; this.b.abgesucht.length = 0; const w = this.melder(l);
      const verloren = this.spruch('polizei', w.name, w.name === LEIT.polizei ? `Kein Wagen hat mehr Sicht, zuletzt ${sp}. Neue Kräfte sind unterwegs.` : `Sichtkontakt verloren, zuletzt ${sp}.`, { rang: 1, ...(w.name === LEIT.polizei ? { an: 'alle Wagen' } : {}), schluessel: 'ort', ...this.stelle(this.gesucht, 'gesucht', m.x, m.z) }, w.h); if (n < 2) { this.funk.sende(verloren); return; }
      const orte = p.cops.slice(0, 4).map((_, i) => { const q = sektor(i, n, m.x, m.z); return { name: this.kurz(q.x, q.z), nach: richtung(q.x - m.x, q.z - m.z) }; }), teile = orte.map((o, i) => `${this.rufname(p.cops[i].vehicle)} ${o.name}${orte.some((q, k) => k !== i && q.name === o.name) ? ` nach ${o.nach}` : ''}`); this.rede(verloren, this.spruch('polizei', LEIT.polizei, `Bereich absuchen: ${teile.join(', ')}.`, { an: 'alle Wagen' }), this.spruch('polizei', this.rufname(p.cops[1].vehicle), 'Verstanden, suchen ab.'));
    }
    for (const q of this.b.abgesucht.splice(0)) { const c = p.cops[q.nr]; if (!c || jetzt || this.sucheT > 0) continue; this.sucheT = 11; this.sag('polizei', this.rufname(c.vehicle), `${this.kurz(c.vehicle.x, c.vehicle.z)} abgesucht, nichts. Fahre weiter ${this.kurz(q.x, q.z)}.`, { frist: 6, ort: { x: c.vehicle.x, z: c.vehicle.z } }); }
  }
  /** Ein Wagen, der nicht vorn dranhängt, fährt auf einer Straße voraus dem Flüchtigen entgegen. */
  private schneideAb(l: FunkLage) {
    const t = bonnTown.map, v = l.driving!; if (!t || this.abfangT > 0 || l.police.cops.length < 2) return; const n = v.speed || 1, voraus = Math.min(ABFANG.weit, Math.max(ABFANG.nah, n * ABFANG.sekunden)), zx = l.x + (v.vx / n) * voraus, zz = l.z + (v.vz / n) * voraus, s = t.drive.snap(zx, zz, 70, (w) => w.cls >= Way.bundes && w.cls <= Way.wohn); if (!s) return;
    const c = l.police.cops.filter((q) => !q.vehicle.spec.kraft && !q.military && !q.vehicle.wrecked).map((q) => ({ v: q.vehicle, d: Math.hypot(q.vehicle.x - l.x, q.vehicle.z - l.z), k: Math.hypot(q.vehicle.x - s.x, q.vehicle.z - s.z) })).sort((a, b) => a.d - b.d).slice(1).sort((a, b) => a.k - b.k)[0]; if (!c || c.k > 320) return; this.abfangT = 20;
    const auftrag: Spruch = this.spruch('polizei', LEIT.polizei, `Weg abschneiden über ${this.ort(s.x, s.z)}. Die anderen bleiben dran.`, { an: this.rufname(c.v), ort: { x: s.x, z: s.z }, rang: 1, frist: 7, los: () => { if (auftrag.zeit !== undefined) this.b.abfang = { wagen: c.v, x: s.x, z: s.z, bis: this.b.uhr + ABFANG.dauer }; } }); // nicht durchgekommen: Es fährt auch niemand vor
    this.rede(auftrag, this.spruch('polizei', this.rufname(c.v), 'Verstanden, fahren vor.', { rang: 1 }));
  }
  /** Wer den Flüchtigen sieht und meldet: der nächste Beamte oder Wagen, sonst der Hubschrauber. */
  melder(l: FunkLage): { name: string; h?: Human; nah: boolean } {
    const p = l.police, o = p.officers.filter((q) => q.state === 'run' && !q.guard && !q.soldier).map((q) => ({ q, d: Math.hypot(q.x - l.x, q.z - l.z) })).sort((a, b) => a.d - b.d)[0]; if (o && o.d < 40) return { name: o.q.car ? this.rufname(o.q.car) : o.q.kraft === 'gsg9' ? 'GSG 9 Luft' : this.name(o.q, 'Streife'), h: o.q.human, nah: true };
    if (p.heliLit && p.heli) return { name: this.name(p.heli, 'Hummel'), nah: false }; const c = p.cops.map((q) => ({ q, d: Math.hypot(q.vehicle.x - l.x, q.vehicle.z - l.z) })).sort((a, b) => a.d - b.d)[0]; return { name: c ? this.rufname(c.q.vehicle) : 'Leitstelle', nah: !!c && c.d < 35 };
  }

  private haus: object | null = null;
  /** Umstelltes Haus (`raub.ts`): Absprache zwischen Einsatzleitung und SEK. */
  private belagerung(l: FunkLage) {
    const b = this.b.zugriff.belagert; if (b === this.haus) return; const vorher = this.haus; this.haus = b; if (!l.stars) return;
    if (b) this.rede(this.spruch('zugriff', LEIT.zugriff, `Überfall mit Geiseln, ${this.ort(b.x, b.z)}. Gebäude umstellen, kein Zugriff. Der Verhandler ruft drinnen an.`, { an: 'SEK', rang: 2, ort: { x: b.x, z: b.z } }), this.spruch('zugriff', 'SEK', 'Verstanden. Halbkreis vor dem Eingang, Abstand elf Meter, wir halten die Tür im Blick.'));
    else if (vorher) this.sag('zugriff', 'SEK', l.sichtbar ? 'Täter kommt heraus! Lage frei zum Zugriff!' : 'Drinnen ist niemand mehr, er muss durch den Keller sein! Umgebung absuchen!', { rang: 2 });
  }
  private kraefte(l: FunkLage) {
    this.belagerung(l);
    for (const m of this.b.zugriff.meldungen.splice(0)) { if (this.haus) continue; /* vor dem umstellten Haus steht niemand, den man anrufen könnte */ const n = m.wer.car ? this.rufname(m.wer.car) : 'GSG 9 Luft', o = m.wer.human, neu = { schluessel: `trupp ${n}`, frist: 5 }; // überholte Meldungen desselben Trupps fallen weg
      if (m.was === 'vor') this.sag('zugriff', n, `Trupp steht hinter dem Schild, rücken vor, ${this.kurz(l.x, l.z)}.`, { rang: 1, ...neu, antwort: this.spruch('polizei', LEIT.polizei, 'Zugriff läuft. Ring halten, Schusslinie freihalten.', { an: 'alle Wagen' }) }, o);
      else if (m.was === 'faechern') this.sag('zugriff', n, 'Polizei! Waffe weg, auf den Boden!', { rang: 1, an: 'Täter', ...neu }, o); else if (m.was === 'blend') this.sag('zugriff', n, 'Blendgranate!', { rang: 2, an: 'Trupp', ...neu }, o); else if (m.was === 'zugriff') this.sag('zugriff', n, 'Zugriff, Zugriff, Zugriff!', { rang: 2, an: 'Trupp', ...neu }, o); }
    for (const m of this.b.abseilen.meldungen.splice(0)) this.sag('zugriff', 'GSG 9 Luft', m === 'anflug' ? `Anflug auf ${this.ort(l.x, l.z)}, vier Kräfte zum Abseilen bereit.` : m === 'abseilen' ? 'Taue draußen, Abseilen beginnt.' : 'Alle vier am Boden. Hubschrauber dreht ab.', { rang: 1, frist: 6 });
  }

  // ------------------------------------------------------------ Rettungsdienst
  private rettung(l: FunkLage) {
    for (const m of l.medics) {
      if (!m.amb) continue; const n = this.name(m.amb.v, 'Rettung Bonn'), { x, z } = m.ped, wo = this.ort(x, z), w = this.b.wartend.get(m), nah = !w || Math.hypot(m.amb.v.x - x, m.amb.v.z - z) < 75, viele = 1 + m.queue.length;
      if (m.phase === 'drive' && this.stand.get(m) === undefined) { this.stand.set(m, 'fahrt'); const wer = m.dead && m.officer ? 'Beamter, nicht ansprechbar' : m.dead ? zahl(viele, 'leblose Person', 'leblose Personen') : m.officer ? zahl(viele, 'verletzter Beamter', 'verletzte Beamte').replace('eine ', 'ein ') : zahl(viele, 'verletzte Person', 'verletzte Personen');
        this.rede(this.spruch('rettung', LEIT.rettung, `Einsatz: ${wo}, ${wer}.`, { an: n, ...this.stelle(m, 'verletzt', x, z) }), this.spruch('rettung', n, `Übernommen, ${anfahrt(m.amb.v.x, m.amb.v.z, x, z)}.`)); }
      else if (m.phase === 'drive' && w && !w.frei && nah) {
        if (this.wechsel(m, 'bereit')) this.sag('gemeinsam', n, `Stehen in Bereitstellung, ${this.ort(m.amb.v.x, m.amb.v.z)}. Ist die Stelle sicher? Kommen.`, { rang: 1, an: 'Polizei' });
        if (w.sicher && w.t > 4 && !this.freigabe.has(m)) { this.freigabe.add(m); this.rede(this.spruch('gemeinsam', this.melder(l).name, 'Stelle ist gesichert, Rettungsdienst kann vorrücken.', { rang: 1, an: n, los: () => { w.frei = true; } }), this.spruch('gemeinsam', n, 'Verstanden, rücken vor.', { an: 'Polizei' })); }
      } else if (m.phase === 'drive' && w?.frei && !this.freigabe.has(m)) { this.freigabe.add(m); this.sag('gemeinsam', n, 'Rücken unter Polizeischutz vor.', { an: 'Polizei' }); }
      else if (m.phase === 'crew') { if (this.wechsel(m, 'da')) this.sag('rettung', n, m.dead ? 'Am Einsatzort. Keine Lebenszeichen, übergeben an die Polizei.' : `Am Einsatzort, versorgen ${zahl(viele, 'Person', 'Personen')}.`, { ort: { x, z } }); }
      else if (m.phase === 'transport') { if (this.wechsel(m, 'klinik')) this.voranmeldung(n, Math.max(1, m.rescued ?? 1), m.amb.v); }
    }
  }
  /** Erst fragt der Rettungswagen die Leitstelle nach einem freien Bett, dann meldet er sich in der Klinik an. */
  private voranmeldung(n: string, k: number, o: { x: number; z: number }) { const klinik = klinikName(o.x, o.z); this.rede(this.spruch('rettung', n, `Haben ${zahl(k, 'verletzte Person', 'verletzte Personen')} an Bord, transportfähig. Wer hat Platz?`, { frist: 30 }), this.spruch('rettung', LEIT.rettung, `${klinik} ist die nächste mit freiem Bett.`, { an: n }), this.spruch('rettung', n, `Voranmeldung: ${zahl(k, 'verletzte Person', 'verletzte Personen')}, ${anfahrtZeit(o)}.`, { an: klinik }), this.spruch('rettung', klinik, 'Verstanden, Team steht an der Rampe.', { an: n })); }

  // ------------------------------------------------------------ Wracks: Feuerwehr, Polizei, Rettungsdienst, Abschleppdienst, Stadt
  private wracks(l: FunkLage) { for (const n of l.rescue) if (inBonn(n.wreck.x, n.wreck.z)) this.wrack(n, l); }
  private wrack(n: Einsatz, l: FunkLage) {
    const w = n.wreck, wo = this.ort(w.x, w.z), kurz = this.kurz(w.x, w.z), was = w.spec.name, S = this.stand.get(n) ?? '';
    if (n.lead) { this.b.erteile(n, 'rettung'); this.b.erteile(n, 'abschleppen'); this.b.erteile(n, 'abbau'); if (n.phase === 'burn' && this.wechsel(n, 'brand')) this.sag('gemeinsam', LEIT.gemeinsam, `Ein weiteres Fahrzeug betroffen: ${was}, ${kurz}.`, { an: 'alle Dienste', schluessel: 'weiteres' }); return; } // gemeinsamer Unfallort: der erste Einsatz spricht für alle
    const f = n.fire ? this.name(n.fire.v, 'Florian Bonn') : LEIT.feuerwehr, cop = n.cop ? this.name(n.cop.v, 'Streife') : this.streife.get(n) ?? 'Streife', amb = n.amb ? this.name(n.amb.v, 'Rettung Bonn') : 'Rettungsdienst', tow = n.tow ? this.name(n.tow.v, 'Abschlepper') : LEIT.abschlepp;
    if (n.cop) this.streife.set(n, cop);
    if (n.phase === 'burn' && !S) { this.stand.set(n, 'brand'); this.leit('gemeinsam', 'alle Dienste', `${w.site ? 'Gebäudebrand' : `Fahrzeugbrand, ${was}`}, ${wo}. Feuerwehr, Rettungsdienst und Polizei bitte anfahren.`, { rang: 1, ...this.stelle(n, 'brand', w.x, w.z) }); }
    if (n.phase === 'fireArrive' && n.fire && S === 'brand') { this.stand.set(n, 'fahrt'); this.sag('feuerwehr', f, `Einsatz übernommen, ${anfahrt(n.fire.v.x, n.fire.v.z, w.x, w.z)}.`, { frist: 8 }); }
    // Die Streife sperrt ab und gibt die Stelle für den Rettungsdienst frei; hilft ein Beamter schon dem Verletzten, sind die Sanitäter oft früher dran
    if (n.cordon && n.cop && this.wechsel(n.cop, 'da')) this.sag('polizei', cop, `Sind vor Ort, sperren ${kurz} ab.${n.injured && !n.dead ? ' Einer von uns kümmert sich um den Verletzten.' : ''}`, { ort: { x: w.x, z: w.z }, frist: 8 }, n.cordon.officers[0]?.human);
    if (n.cordon?.build.done && !this.freigabe.has(n)) {
      this.freigabe.add(n); const kommt = n.amb && (n.ambState === 'drive' || n.ambState === 'wait'), frei = this.spruch('gemeinsam', cop, `Absperrung steht, ${kurz} ist dicht.${kommt ? ' Rettungsdienst kann direkt an die Einsatzstelle.' : ''}`, { rang: kommt ? 1 : 0, an: kommt ? amb : 'alle Dienste', los: () => this.b.erteile(n, 'rettung') });
      if (kommt) this.rede(frei, this.spruch('gemeinsam', amb, n.ambState === 'wait' ? 'Verstanden, gehen ran.' : `Verstanden, ${anfahrt(n.amb!.v.x, n.amb!.v.z, w.x, w.z)}.`, { an: cop })); else this.funk.sende(frei);
    }
    if (n.copState === 'scene' && !n.cordon && !n.cop) this.b.erteile(n, 'rettung');
    if (n.phase === 'spray' && (S === 'brand' || S === 'fahrt')) { this.stand.set(n, 'loescht'); this.sag('feuerwehr', f, `Lage: ${w.site ? 'Gebäude brennt' : `${was} in Vollbrand`}${n.injured && !n.dead ? ', eine Person verletzt' : ''}. Ein Trupp unter Atemschutz löscht.`, { ort: { x: w.x, z: w.z } }); }
    if (n.ambState === 'treat' && n.amb && this.wechsel(n.amb, 'da')) this.sag('rettung', amb, n.dead ? 'Fahrer ist verstorben. Übergeben an die Polizei.' : 'Sind am Patienten. Straße bitte noch dichthalten.', { an: cop, ort: { x: w.x, z: w.z } });
    const rtw = this.behandelt.get(n); if (n.amb && n.ambState === 'treat' && !n.dead) this.behandelt.set(n, amb); else if (rtw && n.ambState === 'done') { this.behandelt.delete(n); this.voranmeldung(rtw, 1, w); }
    if (n.phase === 'towWait' && S !== 'aus') {
      this.stand.set(n, 'aus'); const aus = this.spruch('gemeinsam', f, w.site ? 'Feuer aus, keine Glutnester. Einsatzstelle geht an die Polizei.' : 'Feuer aus, Betriebsstoffe laufen aus. Stelle geht an die Polizei.', { an: cop, rang: 1 }); if (w.site) { this.b.erteile(n, 'abbau'); this.funk.sende(aus); return; }
      const mehr = l.rescue.filter((q) => q !== n && q.lead === n).length; this.rede(aus, this.spruch('abschlepp', cop, `Bitte abholen: ${was}, ausgebrannt, ${wo}${mehr ? `, dazu ${zahl(mehr, 'weiteres Wrack', 'weitere Wracks').replace('eine ', 'ein ')}` : ''}.`, { ...this.stelle(n, 'unfall', w.x, w.z) }), this.spruch('abschlepp', LEIT.abschlepp, `Verstanden, ${HAKEN[this.haken(w)]} fährt los, sobald ihr die Stelle freigebt.`, { an: cop, los: () => this.b.erteile(n, 'abschleppen') }));
    }
    if (n.phase === 'towArrive' && n.tow && S === 'aus') { this.stand.set(n, 'haken'); this.sag('abschlepp', tow, `Auftrag ${kurz} übernommen, ${anfahrt(n.tow.v.x, n.tow.v.z, w.x, w.z)}. Zufahrt bitte freihalten.`, { an: cop }); }
    if (n.phase === 'hook' && S === 'haken') { // Beim Aufladen bestellt die Streife schon die Stadt, damit die Straße nicht länger als nötig zu ist
      this.stand.set(n, 'laedt'); const da = this.spruch('abschlepp', tow, n.heavy ? 'Sind da. Wrack kommt mit der Winde auf die Ladefläche.' : 'Sind da. Wrack kommt an die Hubbrille.', { an: cop, ort: { x: w.x, z: w.z } });
      if (l.raeum) this.rede(da, this.spruch('stadt', cop, `Brauchen die Bereitschaft: Ölspur und Splitter, ${wo}. Wir halten die Sperrung.`, { ort: { x: w.x, z: w.z } }), this.spruch('stadt', LEIT.stadt, 'Verstanden, ein Wagen mit Bindemittel kommt, sobald das Wrack weg ist.', { an: cop, los: () => { this.bestellt.add(n); l.raeum!.bestelle(n); } })); else this.funk.sende(da);
    }
    if (n.phase === 'haul' && S !== 'weg') {
      this.stand.set(n, 'weg'); const von = n.tow?.from ?? { x: w.x, z: w.z }; this.sag('abschlepp', tow, 'Wrack ist fest, fahren zum Schrottplatz. Die Stelle ist frei für die Stadt.', { an: cop, ...(l.raeum ? this.stelle(n, 'reinigung', von.x, von.z) : {}) });
      if (!l.raeum) { this.b.erteile(n, 'abbau'); return; } l.raeum.verschmutzt(n, von.x, von.z); if (this.bestellt.has(n)) l.raeum.bestelle(n);
    }
  }
  private bestellt = new WeakSet<object>();
  /** Rettungswagen, der dort gerade versorgt; Streife, die dort absperrt. */
  private behandelt = new WeakMap<object, string>(); private streife = new WeakMap<object, string>();

  // ------------------------------------------------------------ Notruf des Spielers
  private notrufe(l: FunkLage) {
    for (const c of l.notrufe) { const v = c.r.v, pol = c.kind === 'police', k: Kanal = pol ? 'polizei' : c.kind === 'fire' ? 'feuerwehr' : 'rettung', n = pol ? this.rufname(v) : this.name(v, c.kind === 'fire' ? 'Florian Bonn' : 'Rettung Bonn');
      if (c.phase === 'drive' && this.wechsel(c, 'fahrt')) this.rede(this.spruch(k, LEIT[k], `Notruf über ${pol ? '110' : '112'}: ${this.ort(l.x, l.z)}, ${pol ? 'Person braucht Hilfe' : c.kind === 'fire' ? 'Fahrzeug brennt' : 'verletzte Person'}. Anrufer wartet auf der Straße.`, { an: n, rang: 1, ...this.stelle(c, 'notruf', l.x, l.z) }), this.spruch(k, n, `Übernommen, ${anfahrt(v.x, v.z, l.x, l.z)}.`));
      else if (c.phase === 'serve' && this.wechsel(c, 'da')) this.sag(k, n, 'Am Einsatzort, haben Kontakt zum Anrufer.'); else if (c.phase === 'leave' && this.wechsel(c, 'weg')) this.sag(k, n, 'Einsatz beendet, wieder frei über Funk.'); }
  }

  // ------------------------------------------------------------ Stadt: Bereitschaft und Bautrupp
  private raeumt = new Set<RaeumAuftrag>();
  private stadt(l: FunkLage) {
    for (const a of this.raeumt) if (!l.raeum?.auftraege.includes(a)) { // abgebrochen (Wagen kaputt, vom Spieler übernommen, kein Durchkommen): Die Streife hält die Straße nicht länger zu
      this.raeumt.delete(a); if (this.stand.get(a) !== 'fertig') this.rede(this.spruch('stadt', LEIT.stadt, `Unser Wagen fällt aus, Reinigung ${this.kurz(a.x, a.z)} entfällt.`, { an: 'Polizei', rang: 1 }), this.spruch('polizei', this.streife.get(a.einsatz) ?? 'Streife', 'Verstanden, wir bauen die Absperrung ab.', { an: LEIT.stadt, los: () => { this.b.erteile(a.einsatz, 'abbau'); this.bild.stellen.delete(a.einsatz); } })); }
    for (const a of l.raeum?.auftraege ?? []) this.raeumt.add(a);
    for (const a of l.raeum?.auftraege ?? []) { const v = a.r?.v, n = v ? this.name(v, 'Bereitschaft') : LEIT.stadt;
      if (a.phase === 'fahrt' && v && this.wechsel(a, 'fahrt')) this.sag('stadt', n, `Auf Anfahrt, ${anfahrt(v.x, v.z, a.x, a.z)}.`, { an: 'Polizei', frist: 8 }); else if (a.phase === 'arbeit' && this.wechsel(a, 'da')) this.sag('stadt', n, 'Sind vor Ort, streuen ab und fegen. Dauert keine halbe Minute.', { an: 'Polizei', ort: { x: a.x, z: a.z } });
      else if (a.sauber && a.phase === 'zurueck' && this.wechsel(a, 'fertig')) this.rede(this.spruch('stadt', n, 'Fahrbahn ist sauber und griffig, von uns aus könnt ihr aufmachen.', { an: 'Polizei', rang: 1 }), this.spruch('polizei', this.streife.get(a.einsatz) ?? 'Streife', `Absperrung wird abgebaut, ${this.kurz(a.x, a.z)} ist gleich wieder frei.`, { an: 'alle Wagen', los: () => { this.b.erteile(a.einsatz, 'abbau'); this.bild.stellen.delete(a.einsatz); } })); }
    const { jobs, active } = l.bau; for (const j of jobs) if (!this.jobs.has(j) && inBonn(j.x, j.z)) { this.jobs.set(j, 'neu'); this.rede(this.spruch('stadt', LEIT.polizei, `${j.mast ? 'Mast umgefahren' : 'Straßenschaden'}, ${this.ort(j.x, j.z)}. Bitte absichern und richten.`, { an: LEIT.stadt, schluessel: 'schaden', ort: { x: j.x, z: j.z } }), this.spruch('stadt', LEIT.stadt, 'Aufgenommen, der Bautrupp ist eingeteilt.', { an: LEIT.polizei })); }
    if (active && this.jobs.get(active.job) === 'neu') { this.jobs.set(active.job, 'laeuft'); const v = active.truck.v, j = active.job; this.sag('stadt', this.name(v, 'Bautrupp'), `Unterwegs, ${anfahrt(v.x, v.z, j.x, j.z)}.`, { ...this.stelle(j, 'reinigung', j.x, j.z) }); }
    for (const [j, s] of this.jobs) if (s === 'laeuft' ? active?.job !== j : !jobs.includes(j as RepairJob) && active?.job !== j) { this.jobs.delete(j); this.bild.stellen.delete(j); if (s === 'laeuft') this.sag('stadt', 'Bautrupp', 'Mast steht wieder, Schranken sind weg. Ende.'); }
  }

  // ------------------------------------------------------------ Verkehrslage
  private verkehr(l: FunkLage) {
    for (const s of l.staus) if (!this.staus.has(s)) { this.staus.set(s, s.name); this.leit('gemeinsam', 'alle Dienste', `Stau: ${s.name || this.kurz(s.x, s.z)}, ${Math.round(s.laenge / 50) * 50} Meter, Spitze ${this.ort(s.x, s.z)}. Einsatzwagen: Rettungsgasse nutzen oder umfahren.`, { frist: 20, ...this.stelle(s, 'stau', s.x, s.z) }); }
    for (const [s, name] of this.staus) if (!l.staus.includes(s as Stau)) { this.staus.delete(s); if (this.bild.stellen.delete(s)) this.leit('gemeinsam', 'alle Dienste', `Stau ${name} hat sich aufgelöst.`, { frist: 10 }); }
    const k = l.kontrolle && !l.kontrolle.aus ? l.kontrolle : null; if (k !== this.kontrolle) { if (this.kontrolle) this.bild.stellen.delete(this.kontrolle); this.kontrolle = k; if (k) this.sag('polizei', 'Bonn 14', `Kontrollstelle eingerichtet: ${this.ort(k.k.x, k.k.z)}.`, { frist: 20, ...this.stelle(k, 'kontrolle', k.k.x, k.k.z) }); }
  }
  private kripo(l: FunkLage) {
    const f = l.fall; if (f !== this.fall) { if (this.fall) this.bild.stellen.delete(this.fall); this.fall = f; this.fallPhase = ''; } if (!f?.kripo || f.phase === this.fallPhase) return; this.fallPhase = f.phase; const n = f.bounty ? 'BKA' : 'LKA', wo = this.ort(f.x, f.z), ja = (t: string) => this.spruch('polizei', 'Bonn 11', t, { an: n });
    if (f.phase === 'drive') this.rede(this.spruch('polizei', n, `Ermittler und Spurensicherung auf Anfahrt, ${wo}. Tatort nicht betreten.`, this.stelle(f, 'tatort', f.x, f.z)), ja('Verstanden, halten den Tatort frei.')); else if (f.phase === 'work') this.sag('polizei', n, 'Übernehmen den Tatort, sperren ab und sichern Spuren.', {}, f.crew.find((m) => m.role === 'chief')?.h); else if (f.phase === 'return') { this.sag('polizei', n, 'Spurensicherung fertig, Tatort ist freigegeben.'); this.bild.stellen.delete(f); }
  }

  // ------------------------------------------------------------ Lagebild
  /** Wagen mit Status; erledigte Stellen fallen weg. */
  private ordne(l: FunkLage) {
    const E: Einheit[] = [], da = new Set<object>(), rein = (v: Vehicle, name: string, kanal: Kanal, status: Status, tut = STATUS[status]) => { E.push({ name, status, kanal, x: v.x, z: v.z, tut }); };
    if (this.stars) { da.add(this.gesucht); const ab = this.b.abfang; for (const c of l.police.cops) { const v = c.vehicle, d = Math.hypot(v.x - l.x, v.z - l.z); rein(v, this.rufname(v), v.spec.kraft ? 'zugriff' : 'polizei', d < 35 ? 4 : 3, ab?.wagen === v && this.b.uhr < ab.bis ? 'schneidet den Weg ab' : d < 35 ? 'am Ort' : this.sicht ? 'fährt zur Meldung' : 'sucht ab'); } for (const s of l.police.blocks) da.add(s); for (const o of l.police.officers) if (o.state === 'down') da.add(o); }
    for (const m of l.medics) { if (m.phase !== 'transport' && m.phase !== 'leave') da.add(m); if (m.amb && m.phase !== 'wait') rein(m.amb.v, this.name(m.amb.v, 'Rettung Bonn'), 'rettung', m.phase === 'drive' ? 3 : m.phase === 'crew' ? 4 : m.phase === 'transport' ? 7 : 1); }
    for (const n of l.rescue) { const w = n.wreck; if (!inBonn(w.x, w.z)) continue; if (n.phase !== 'drop' && (n.phase !== 'haul' || l.raeum?.auftrag(n))) da.add(n); if (n.fire && !n.fire.leaving) rein(n.fire.v, this.name(n.fire.v, 'Florian Bonn'), 'feuerwehr', n.phase === 'fireArrive' ? 3 : 4); if (n.cop) rein(n.cop.v, this.name(n.cop.v, 'Streife'), 'polizei', n.copState === 'drive' ? 3 : 4, n.copState === 'drive' ? undefined : 'sichert ab');
      if (n.amb) rein(n.amb.v, this.name(n.amb.v, 'Rettung Bonn'), 'rettung', n.ambState === 'drive' ? 3 : 4, n.ambState === 'wait' ? 'wartet auf Freigabe' : undefined); if (n.tow) rein(n.tow.v, this.name(n.tow.v, 'Abschlepper'), 'abschlepp', n.phase === 'towArrive' ? 3 : n.phase === 'haul' ? 7 : 4, n.phase === 'haul' ? 'fährt zum Schrottplatz' : n.phase === 'towArrive' ? undefined : 'lädt das Wrack'); }
    for (const a of l.raeum?.auftraege ?? []) { da.add(a.einsatz); if (a.r) rein(a.r.v, this.name(a.r.v, 'Bereitschaft'), 'stadt', a.phase === 'fahrt' ? 3 : 4, a.phase === 'fahrt' ? undefined : 'reinigt die Fahrbahn'); }
    if (l.bau.active) { da.add(l.bau.active.job); const v = l.bau.active.truck.v; if (inBonn(v.x, v.z)) rein(v, this.name(v, 'Bautrupp'), 'stadt', l.bau.active.phase === 'drive' ? 3 : 4); }
    for (const c of l.notrufe) { const pol = c.kind === 'police'; if (c.phase !== 'leave') da.add(c); rein(c.r.v, pol ? this.rufname(c.r.v) : this.name(c.r.v, c.kind === 'fire' ? 'Florian Bonn' : 'Rettung Bonn'), pol ? 'polizei' : c.kind === 'fire' ? 'feuerwehr' : 'rettung', c.phase === 'drive' ? 3 : c.phase === 'serve' ? 4 : 1); }
    for (const p of this.mehr.plaetze()) da.add(p); if (this.mehr.grossStelle) da.add(this.mehr.grossStelle); for (const s of l.staus) da.add(s); if (this.kontrolle) da.add(this.kontrolle); if (this.fall) da.add(this.fall);
    this.bild.einheiten = E; this.bild.raeume((k) => da.has(k));
  }
  /** Punkte für die Karten: nur, wer mithört, weiß davon. */
  punkte() { return this.lage?.an ? this.bild.punkte() : []; }
  /** Daten für die Funkseite im Handy; `null` außerhalb Bonns. */
  handy() {
    const l = this.lage; if (!l || !inBonn(l.x, l.z)) return null; const d = (q: { x: number; z: number }) => Math.hypot(q.x - l.x, q.z - l.z), hoert = this.funk.verlauf.filter((s) => this.anzeige.hoert(s));
    return {
      filter: FILTER[this.anzeige.filter].name, an: l.an, weiter: () => { this.anzeige.filter = (this.anzeige.filter + 1) % FILTER.length; return `Du hörst jetzt: ${FILTER[this.anzeige.filter].name}.`; },
      stellen: [...this.bild.stellen.values()].map((s) => ({ name: STELLEN[s.art].name, ort: s.ort, x: s.x, z: s.z, dist: d(s) })).sort((a, b) => a.dist - b.dist),
      einheiten: this.bild.einheiten.map((e) => ({ name: e.name, status: e.status, tut: e.tut, ort: this.kurz(e.x, e.z), x: e.x, z: e.z, dist: d(e) })).sort((a, b) => a.dist - b.dist),
      zuletzt: hoert.slice(-12).reverse().map((s) => ({ von: s.von, an: s.an, text: s.text, vor: this.funk.uhr - (s.zeit ?? 0), ort: s.ort ?? null })),
    };
  }
}
/** „sind in etwa drei Minuten da“ nach der Entfernung zur Klinik. */
function anfahrtZeit(o: { x: number; z: number }) { const q = naechsterOrt(KLINIKEN, o.x, o.z), m = Math.max(1, Math.round(anfahrtszeit(Math.hypot(q.x - o.x, q.z - o.z)) / 60)); return `sind in etwa ${m === 1 ? 'einer Minute' : `${m} Minuten`} da`; }
export type FunkHandy = NonNullable<ReturnType<FunkVerkehr['handy']>>;
