/**
 * Absprachen im Bonner Funk, die mehrere Dienste zugleich betreffen: Rettungshubschrauber samt gesichertem Landeplatz, Großschadenslage, ausgefallene und
 * feststeckende Einsatzwagen, Halterabfrage, Warnung vor einem Gefahrenbereich, Straßenwetter. Wie in `funkverkehr.ts` gehört jede Meldung zu etwas, das im
 * Spiel geschieht, und einige lösen den nächsten Schritt erst aus (Landung, Ersatzwagen von einer anderen Seite).
 */
import type { RescueService } from '../traffic/rescue';
import type { Responder } from '../traffic/responder';
import type { Vehicle } from '../vehicles/vehicle';
import { naechsterOrt, KLINIKEN } from './aufwachen';
import { type Kanal, LEIT } from './funk';
import { anfahrt, buchstabiert, kennzeichen, meter, zahl } from './funksprache';
import type { FunkLage, FunkVerkehr } from './funkverkehr';
import { inBonn } from './region';

type Einsatz = RescueService['incidents'][number];
const DIENST = [['fire', 'Florian Bonn', 'feuerwehr'], ['cop', 'Streife', 'polizei'], ['amb', 'Rettung Bonn', 'rettung'], ['tow', 'Abschlepper', 'abschlepp']] as const satisfies readonly (readonly [string, string, Kanal])[];
/** Rufname der Rettungshubschrauber für den Raum Bonn (Station Köln). */
export const HUBSCHRAUBER = 'Christoph 3';
/** So lange (s) und weiter als (m) vom Ziel muss ein Wagen stehen, bis er sich als festgefahren meldet; frühestens alle `RUHE` s eine solche Meldung. */
export const FEST = { sekunden: 7, weit: 75, ruhe: 15 } as const;
/** Einsatzstellen näher als so (m) am Gesuchten werden vor ihm gewarnt. */
export const WARN_R = 260;
/** Krankenhäuser in der Reihenfolge von `KLINIKEN`, benannt nach dem Ortsteil. */
const KLINIK = ['Klinik Südstadt', 'Klinik am Hofgarten', 'Klinik Beuel', 'Klinik Gronau', 'Klinik Poppelsdorf', 'Klinik Duisdorf', 'Uniklinik Venusberg'] as const;
export function klinikName(x: number, z: number): string { const o = naechsterOrt(KLINIKEN, x, z); return KLINIK[KLINIKEN.findIndex((k) => k[0] === o.x && k[1] === o.z)]; }

export class Funklage {
  private heli = new Map<object, { stand: string; x: number; z: number; cop: string }>(); private wagen = new Map<Einsatz, Partial<Record<(typeof DIENST)[number][0], Responder>>>();
  private steht = new WeakMap<Vehicle, number>(); private gemeldet = new WeakSet<Vehicle>(); private ruhe = 0; private gross: { x: number; z: number } | null = null; private abgefragt = new Set<number>(); private nahT = 0; private gewarnt = new WeakSet<object>(); private wetter = '';
  constructor(private f: FunkVerkehr) {}

  update(dt: number, l: FunkLage) { this.ruhe -= dt; for (const n of l.rescue) if (inBonn(n.wreck.x, n.wreck.z)) { this.hubschrauber(n); this.ausfall(n, dt, l); } this.aufraeumen(l); this.lage(l); this.halter(dt, l); this.gefahr(l); this.strasse(l); }
  leeren() { this.heli.clear(); this.wagen.clear(); this.abgefragt.clear(); this.gross = null; this.nahT = 0; }

  // ------------------------------------------------------------ Rettungshubschrauber
  private hubschrauber(n: Einsatz) {
    const op = n.heliOp, f = this.f; if (!op) return; const { x, z } = op.lz, wo = f.ort(x, z); let s = this.heli.get(op); const cop = op.cop ? f.name(op.cop.v, 'Streife') : s?.cop ?? 'Streife';
    if (!s) {
      this.heli.set(op, s = { stand: 'anflug', x, z, cop }); f.rede(f.spruch('gemeinsam', LEIT.gemeinsam, `Mehrere Verletzte, ${f.ort(n.wreck.x, n.wreck.z)}. Die Rettungswagen reichen nicht, wir brauchen dich in der Luft.`, { an: HUBSCHRAUBER, rang: 1, ...f.stelle(op, 'landeplatz', x, z) }),
        f.spruch('gemeinsam', HUBSCHRAUBER, 'Verstanden, sind in der Luft. Wer sichert uns den Landeplatz?'), f.spruch('gemeinsam', LEIT.gemeinsam, `${cop}, Landeplatz ${meter(Math.hypot(x - n.wreck.x, z - n.wreck.z))} neben der Unfallstelle sperren, ${wo}. Verkehr anhalten, Fußgänger weg.`, { an: cop }), ...(op.cop ? [f.spruch('gemeinsam', cop, `Übernehmen, ${anfahrt(op.cop.v.x, op.cop.v.z, x, z)}.`)] : [])); return;
    }
    s.cop = cop; const geht = (stand: string) => { if (s.stand === stand) return false; s.stand = stand; return true; }, p = op.heli.phase;
    if (s.stand === 'anflug' && op.copState === 'scene' && (op.cordon?.build.done ?? true)) { s.stand = 'frei'; f.rede(f.spruch('gemeinsam', cop, `Landeplatz ist gesperrt und frei, ${wo}. Ihr könnt landen.`, { an: HUBSCHRAUBER, rang: 1, ort: { x, z } }), f.spruch('gemeinsam', HUBSCHRAUBER, 'Platz in Sicht, gehen runter. Haltet lose Sachen fest.', { an: cop, los: () => f.b.erteile(n, 'landung') })); }
    else if (p === 'load' && geht('laden')) f.sag('gemeinsam', HUBSCHRAUBER, 'Gelandet. Notarzt geht zum Patienten, Rotor läuft weiter, bitte Abstand halten.', { an: cop });
    else if (p === 'lift' && geht('weg')) f.rede(f.spruch('rettung', HUBSCHRAUBER, 'Patient ist an Bord, heben ab. Zielklinik Venusberg, Schockraum bitte vorbereiten.', { an: 'Uniklinik Venusberg', rang: 1 }), f.spruch('rettung', 'Uniklinik Venusberg', 'Schockraum ist frei, das Team wartet am Landeplatz.', { an: HUBSCHRAUBER }), f.spruch('gemeinsam', cop, 'Hubschrauber ist weg, wir geben den Landeplatz wieder frei.'));
  }

  // ------------------------------------------------------------ Ausgefallene und feststeckende Wagen
  private ausfall(n: Einsatz, dt: number, l: FunkLage) {
    const f = this.f, w = n.wreck; let m = this.wagen.get(n); if (!m) this.wagen.set(n, m = {});
    for (const [k, art, kanal] of DIENST) {
      const r = n[k], alt = m[k]; if (alt && alt !== r && alt.v.wrecked) { const name = f.name(alt.v, art); f.rede(f.spruch('gemeinsam', LEIT.gemeinsam, `${name}, bitte melden! … ${name}, hört ihr uns?`, { an: name, rang: 2, ort: { x: alt.v.x, z: alt.v.z } }), f.spruch('gemeinsam', LEIT.gemeinsam, `Keine Antwort von ${name}. Ersatz rückt aus, alle anderen mit Vorsicht an die Stelle.`, { an: 'alle Kräfte', rang: 1 })); }
      m[k] = r ?? undefined; if (!r || r.leaving || r.v.anchored || r.v.wrecked) continue;
      const d = Math.hypot(r.v.x - w.x, r.v.z - w.z), t = r.v.speed < 0.6 && d > FEST.weit ? (this.steht.get(r.v) ?? 0) + dt : 0; this.steht.set(r.v, t); if (t < FEST.sekunden || this.ruhe > 0 || this.gemeldet.has(r.v)) continue;
      this.gemeldet.add(r.v); this.ruhe = FEST.ruhe; const name = f.name(r.v, art), stau = l.staus.find((s) => Math.hypot(s.x - r.v.x, s.z - r.v.z) < s.laenge + 60);
      f.rede(f.spruch(kanal, name, `${stau ? 'Stehen im Stau' : 'Kommen nicht weiter'}, ${f.ort(r.v.x, r.v.z)}, noch ${meter(d)} bis zur Einsatzstelle.`, { rang: 1, frist: 10, ort: { x: r.v.x, z: r.v.z } }), f.spruch(kanal, LEIT[kanal], 'Verstanden. Ein anderer Wagen steht günstiger und übernimmt, ihr löst euch.', { an: name, los: () => f.b.umleitung.add(r.v) }));
    }
  }
  private aufraeumen(l: FunkLage) { for (const n of this.wagen.keys()) if (!l.rescue.includes(n)) this.wagen.delete(n); for (const op of this.heli.keys()) if (!l.rescue.some((n) => n.heliOp === op)) this.heli.delete(op); }
  /** Laufende Landeplätze (Lagebild). */
  plaetze() { return this.heli.keys(); }

  // ------------------------------------------------------------ Großschadenslage
  private lage(l: FunkLage) {
    const g = l.gross && inBonn(l.gross.x, l.gross.z) ? l.gross : null, f = this.f; if (!!g === !!this.gross) return;
    if (g) { this.gross = { x: g.x, z: g.z }; const k = l.rescue.length; f.rede(f.spruch('gemeinsam', LEIT.gemeinsam, `Großschadenslage, ${f.ort(g.x, g.z)}${k > 1 ? `, ${zahl(k, 'Fahrzeug', 'Fahrzeuge')} betroffen` : ''}. Polizei sperrt die Straßen ringsum, Feuerwehr und Rettungsdienst schicken Verstärkung.`, { an: 'alle Dienste', rang: 2, ...f.stelle(this.gross, 'gross', g.x, g.z) }), f.spruch('feuerwehr', LEIT.feuerwehr, 'Verstanden, zweiter Zug rückt aus.', { an: LEIT.gemeinsam }), f.spruch('rettung', LEIT.rettung, 'Alle freien Rettungswagen anfahren. Kliniken sind vorgewarnt.', { an: 'alle Rettungswagen' })); }
    else { f.leit('gemeinsam', 'alle Dienste', 'Großschadenslage ist beendet. Danke an alle, normaler Betrieb.', { rang: 1 }); this.gross = null; }
  }
  get grossStelle(): object | null { return this.gross; }

  // ------------------------------------------------------------ Halterabfrage
  /** Liest eine Streife während der Fahndung das Kennzeichen, fragt sie einmal je Wagen den Halter ab. */
  private halter(dt: number, l: FunkLage) {
    const v = l.driving, f = this.f; if (!l.stars) { this.abgefragt.clear(); this.nahT = 0; return; } if (!v || !l.sichtbar || v.spec.kind === 'boat' || v.spec.kind === 'tank' || v.spec.muskel || this.abgefragt.has(v.tag)) { this.nahT = 0; return; }
    const w = f.melder(l); this.nahT = w.nah ? this.nahT + dt : 0; if (this.nahT < 2.5) return; this.abgefragt.add(v.tag); const k = kennzeichen(v), dienst = !!v.spec.dienst;
    f.rede(f.spruch('polizei', w.name, `Halterabfrage für ${k}. Ich buchstabiere: ${buchstabiert(k)}.`, { rang: 1, frist: 20 }, w.h), f.spruch('polizei', LEIT.polizei, dienst ? `${k} ist ein Dienstwagen und dort als entwendet gemeldet.` : l.eigen ? `${k} ist in Bonn zugelassen und nicht als gestohlen gemeldet. Am Steuer sitzt vermutlich der Halter.` : `${k} ist als gestohlen gemeldet. Anhalten und Fahrer überprüfen.`, { an: w.name }));
  }

  // ------------------------------------------------------------ Gefahrenbereich: andere Dienste warnen
  private gefahr(l: FunkLage) {
    if (l.stars < 3) return; const f = this.f;
    for (const n of l.rescue) { const w = n.wreck; if (this.gewarnt.has(n) || n.lead || n.phase === 'haul' || n.phase === 'drop' || !inBonn(w.x, w.z) || Math.hypot(w.x - l.x, w.z - l.z) > WARN_R) continue; this.gewarnt.add(n); const r = n.fire ?? n.amb, name = r ? f.name(r.v, n.fire ? 'Florian Bonn' : 'Rettung Bonn') : null;
      f.rede(f.spruch('gemeinsam', LEIT.gemeinsam, `Achtung, bewaffneter Täter in der Nähe der Einsatzstelle ${f.kurz(w.x, w.z)}. Nur mit Polizeischutz aussteigen.`, { an: 'alle Dienste', rang: 1, frist: 30, ort: { x: w.x, z: w.z } }), ...(name ? [f.spruch('gemeinsam', name, 'Verstanden, bleiben am Fahrzeug, bis ihr uns freigebt.')] : [])); }
  }

  // ------------------------------------------------------------ Straßenwetter
  private strasse(l: FunkLage) {
    const w = l.glatt ? 'glatt' : l.regen > 0.35 ? 'nass' : l.regen < 0.1 ? '' : this.wetter; if (w === this.wetter) return; const vorher = this.wetter; this.wetter = w; const f = this.f;
    if (w === 'glatt') f.leit('gemeinsam', 'alle Dienste', 'Straßen sind glatt. Auf Anfahrten Tempo raus und mehr Abstand.', { frist: 25 }); else if (w === 'nass') f.leit('gemeinsam', 'alle Dienste', 'Regen über Bonn, Fahrbahnen sind nass. Auf Anfahrten mit längeren Bremswegen rechnen.', { frist: 25 }); else if (vorher === 'nass') f.leit('gemeinsam', 'alle Dienste', 'Regen lässt nach, Fahrbahnen trocknen ab.', { frist: 15 });
  }
}
