/**
 * Hört den Diensten zu und lässt sie miteinander reden (`funk.ts`): Leitstelle, Streifen, Hubschrauber „Hummel“, SEK, GSG 9, Kripo, Rettungsdienst
 * und Feuerwehr. Über den Funk laufen auch Absprachen: Wagen ohne Sicht fahren zum zuletzt gemeldeten Ort, der Rettungsdienst rückt erst nach
 * der Freigabe der Polizei vor. Anzeige (abschaltbar), Rauschen und Quittungston ebenfalls hier. Rufnamen der Wagen sind erfunden,
 * „Hummel“ ist der echte Rufname der Polizeiflieger in NRW.
 */
import type { Human } from '../npc/human';
import type { PoliceManager } from '../npc/police';
import type { TaskCase } from '../npc/taskForce';
import type { MedicIncident } from '../traffic/medics';
import type { RescueService } from '../traffic/rescue';
import type { Vehicle } from '../vehicles/vehicle';
import type { Behoerden } from './behoerden';
import { Funk, KANAL, richtung, type Kanal, type Spruch } from './funk';
import { bonnTown, inBonn } from './region';

export interface FunkLage {
  police: PoliceManager; stars: number; x: number; z: number; driving: Vehicle | null; sichtbar: boolean;
  medics: readonly MedicIncident[]; rescue: RescueService['incidents']; fall: TaskCase | null;
  /** Einstellung „Funk mithören“, Ton aus (Innenraum) und Ausgang für Geräusche. */ an: boolean; ton: { ctx: AudioContext; out: AudioNode } | null; ende: 'frei' | 'gefasst' | 'tot';
}
/** Abstand (s) zwischen zwei Ortsmeldungen bei Sicht. */
export const MELDE_ABSTAND = 8;
const LEIT: Record<Kanal, string> = { polizei: 'Leitstelle', zugriff: 'Einsatzleitung', rettung: 'Leitstelle Rettung', feuerwehr: 'Florian Bonn', gemeinsam: 'Leitstelle' };

export class FunkVerkehr {
  readonly funk = new Funk();
  private namen = new WeakMap<object, string>(); private zaehler: Record<string, number> = {};
  private stars = 0; private sicht = false; private meldeT = 0; private ohneT = 0; private cops = new Set<object>(); private sperren = new Set<object>(); private gefallen = new WeakSet<object>(); private heli = false;
  private stand = new WeakMap<object, string>(); private freigabe = new WeakSet<object>(); private letzte = { x: 0, z: 0 }; private zug = { x: 0, z: 0 }; private fall: TaskCase | null = null; private fallPhase = '';
  private box: HTMLElement | null = null; private gezeigt: Spruch | null = null; private blende: HTMLElement | null = null; private blendT = 0; private ton: FunkLage['ton'] = null; private laut = false;

  constructor(private b: Behoerden) {
    b.zugriff.onBlend = (_x, _y, _z, d) => { this.blendT = Math.max(this.blendT, d < 4 ? 1.8 : d < 9 ? 1 : 0); this.knall(d); };
  }

  /** Fester Rufname je Wagen. */
  private name(v: object, art: string): string { let n = this.namen.get(v); if (!n) { const k = (this.zaehler[art] = (this.zaehler[art] ?? 0) % 9 + 1); this.namen.set(v, n = art === 'Hummel' ? `Hummel ${k}` : art === 'Streife' ? `Bonn ${10 + (k > 4 ? 10 : 0) + k}` : `${art} ${k}`); } return n; }
  private rufname(v: Vehicle) { return this.name(v, v.spec.kraft === 'gsg9' ? 'GSG 9 Boden' : v.spec.kraft === 'sek' ? 'SEK' : 'Streife'); }
  private ort(x: number, z: number) { const t = bonnTown.map; return t?.streetAt(x, z) || t?.quarterAt(x, z) || 'Stadtgebiet'; }
  private sag(kanal: Kanal, von: string, text: string, m: Partial<Spruch> = {}, wer?: Human) { this.funk.sende({ kanal, von, an: LEIT[kanal], text, ...m, beginn: (d) => { if (wer) this.b.zugriff.sprich(wer, d); this.rauschen(d); } }); }
  private leit(kanal: Kanal, an: string, text: string, m: Partial<Spruch> = {}) { this.sag(kanal, LEIT[kanal], text, { an, ...m }); }

  update(dt: number, l: FunkLage) {
    if (l.ton) this.ton = l.ton; this.laut = l.an;
    if (inBonn(l.x, l.z)) { this.fahndung(dt, l); this.kraefte(l); this.rettung(l); this.feuerwehr(l); this.kripo(l); } else if (this.stars) { this.stars = 0; this.sicht = false; this.funk.leeren(); this.b.funkOrt = null; }
    this.funk.update(dt); this.zeige(dt, l.an);
  }

  private fahndung(dt: number, l: FunkLage) {
    const p = l.police, stars = l.stars, vorher = this.stars, was = l.driving ? l.driving.spec.name : 'Person zu Fuß', wo = this.ort(l.x, l.z); this.stars = stars;
    if (!stars) {
      if (vorher) { this.funk.leeren(); this.b.funkOrt = null; this.cops.clear(); this.heli = false; this.sicht = false;
        if (l.ende === 'gefasst') this.sag('polizei', 'Bonn 11', `Person festgenommen, ${wo}. Fahndung kann aufgehoben werden.`, { rang: 1 }); this.leit('polizei', 'alle Kräfte', l.ende === 'frei' ? 'Fahndung ergebnislos beendet. Alle Kräfte zurück in den Streifendienst.' : 'Einsatz beendet, alle Kräfte einrücken.', { rang: 1 }); }
      return;
    }
    if (!vorher) { this.b.funkOrt = { x: l.x, z: l.z }; this.letzte = { x: l.x, z: l.z }; this.leit('polizei', 'alle Wagen', `Fahndung nach ${was}, zuletzt ${wo}. Wer kann übernehmen?`, { rang: 1 }); }
    if (stars > vorher) {
      if (stars === 3) this.leit('polizei', 'alle Wagen', 'Täter gilt als gefährlich, Eigensicherung beachten. Ausfallstraßen sperren.', { rang: 1 });
      if (stars >= 4 && vorher < 4) { this.leit('zugriff', 'SEK', `Bewaffneter Täter, ${wo}. SEK übernimmt den Zugriff.`, { rang: 1 }); this.leit('polizei', 'alle Wagen', 'SEK ist unterwegs. Streifen halten Abstand und sperren den Bereich.', { rang: 1 }); }
      if (stars >= 5) this.leit('zugriff', 'GSG 9', `Lage eskaliert, ${wo}. Bundespolizei mit GSG 9 und Hubschrauber angefordert.`, { rang: 1 });
    }
    // neue Wagen und Sperren
    for (const c of p.cops) if (!this.cops.has(c)) { this.cops.add(c); const v = c.vehicle; this.sag(v.spec.kraft ? 'zugriff' : 'polizei', this.rufname(v), v.spec.kraft ? `Auf Anfahrt mit vier Kräften, aus Richtung ${this.ort(v.x, v.z)}.` : `Übernehmen, kommen über ${this.ort(v.x, v.z)}.`, { frist: 9 }); }
    for (const s of p.blocks) if (!this.sperren.has(s)) { this.sperren.add(s); this.sag('polizei', this.name(s.cars[0]?.vehicle ?? s, 'Streife'), `Sperre steht, ${this.ort(s.x, s.z)}. Nagelband liegt aus.`, { rang: 1 }, s.officers[0]?.human); }
    if (p.heli && !p.heli.leaving && !this.heli) { this.heli = true; this.sag('polizei', this.name(p.heli, 'Hummel'), 'In der Luft, im Anflug auf den Einsatzort.', { frist: 9 }); } else if (!p.heli) this.heli = false;
    for (const o of p.officers) if (o.state === 'down' && o.hp <= 0 && !this.gefallen.has(o)) { // Kollege am Boden: Notruf auf dem gemeinsamen Kanal
      this.gefallen.add(o); const zeuge = p.officers.find((q) => q.state === 'run' && !q.guard && Math.hypot(q.x - o.x, q.z - o.z) < 60);
      this.sag('gemeinsam', zeuge?.car ? this.rufname(zeuge.car) : 'Bonn 11', `Beamter verletzt, ${this.ort(o.x, o.z)}! Brauchen sofort einen Rettungswagen.`, { rang: 2, schluessel: 'verletzt' }, zeuge?.human);
    }
    // Ort des Flüchtigen
    const jetzt = l.sichtbar; this.meldeT -= dt; this.ohneT = jetzt ? 0 : this.ohneT + dt;
    if (l.driving && l.driving.speed > 2) this.zug = { x: l.driving.vx, z: l.driving.vz }; else if (Math.hypot(l.x - this.letzte.x, l.z - this.letzte.z) > 4) { this.meldeT = Math.min(this.meldeT, MELDE_ABSTAND); this.zug = { x: l.x - this.letzte.x, z: l.z - this.letzte.z }; }
    if (jetzt && (!this.sicht || this.meldeT <= 0)) {
      const wieder = !this.sicht, x = l.x, z = l.z, steht = l.driving ? l.driving.speed < 2 : Math.hypot(x - this.letzte.x, z - this.letzte.z) < 6, w = this.melder(l), kmh = l.driving ? Math.round(l.driving.speed * 0.36) * 10 : 0;
      this.sicht = true; this.meldeT = MELDE_ABSTAND * (steht ? 3 : 1); this.letzte = { x, z };
      const text = `${wieder && vorher ? 'Sichtkontakt! ' : ''}${was} ${steht ? 'steht' : l.driving ? 'fährt' : 'läuft'} ${steht ? `an der Stelle ${wo}` : `über ${wo}, Richtung ${richtung(this.zug.x, this.zug.z)}`}${kmh >= 80 ? `, etwa ${kmh}` : ''}.`;
      this.sag('polizei', w.name, text, { schluessel: 'ort', rang: wieder ? 1 : 0, frist: 7, los: () => { this.b.funkOrt = { x, z }; } }, w.h);
    }
    if (!jetzt && this.sicht && this.ohneT > 2.5) {
      this.sicht = false; const n = p.cops.length, sp = this.ort(p.lastSeen?.x ?? l.x, p.lastSeen?.z ?? l.z); this.b.funkOrt = p.lastSeen ? { ...p.lastSeen } : this.b.funkOrt;
      this.sag('polizei', this.melder(l).name, `Sichtkontakt verloren, zuletzt ${sp}.`, { rang: 1, schluessel: 'ort' }); if (n > 1) this.leit('polizei', 'alle Wagen', `Bereich um ${sp} absuchen, jeder Wagen einen Abschnitt.`, { rang: 1 });
    }
  }
  /** Wer den Flüchtigen sieht und meldet: der nächste Beamte oder Wagen, sonst der Hubschrauber. */
  private melder(l: FunkLage): { name: string; h?: Human } {
    const p = l.police, o = p.officers.filter((q) => q.state === 'run' && !q.guard && !q.soldier).map((q) => ({ q, d: Math.hypot(q.x - l.x, q.z - l.z) })).sort((a, b) => a.d - b.d)[0]; if (o && o.d < 40) return { name: o.q.car ? this.rufname(o.q.car) : o.q.kraft === 'gsg9' ? 'GSG 9 Luft' : this.name(o.q, 'Streife'), h: o.q.human };
    if (p.heliLit && p.heli) return { name: this.name(p.heli, 'Hummel') }; const c = p.cops.map((q) => ({ q, d: Math.hypot(q.vehicle.x - l.x, q.vehicle.z - l.z) })).sort((a, b) => a.d - b.d)[0]; return { name: c ? this.rufname(c.q.vehicle) : 'Leitstelle' };
  }

  private kraefte(l: FunkLage) {
    for (const m of this.b.zugriff.meldungen.splice(0)) { const n = m.wer.car ? this.rufname(m.wer.car) : 'GSG 9 Luft', o = m.wer.human;
      if (m.was === 'vor') { this.sag('zugriff', n, 'Trupp steht hinter dem Schild, rücken vor.', { rang: 1 }, o); this.leit('polizei', 'alle Wagen', 'Zugriff läuft. Ring halten, niemand geht vor.', { frist: 8, schluessel: 'ring' }); }
      else if (m.was === 'faechern') this.sag('zugriff', n, 'Polizei! Waffe weg, auf den Boden!', { rang: 1, an: 'Täter' }, o); else if (m.was === 'blend') this.sag('zugriff', n, 'Blendgranate!', { rang: 2, an: 'Trupp' }, o); else if (m.was === 'zugriff') this.sag('zugriff', n, 'Zugriff, Zugriff, Zugriff!', { rang: 2, an: 'Trupp' }, o); }
    for (const m of this.b.abseilen.meldungen.splice(0)) this.sag('zugriff', 'GSG 9 Luft', m === 'anflug' ? `Anflug auf ${this.ort(l.x, l.z)}, vier Kräfte zum Abseilen bereit.` : m === 'abseilen' ? 'Taue draußen, Abseilen beginnt.' : 'Alle vier am Boden. Hubschrauber dreht ab.', { rang: 1, frist: 6 });
  }

  /** Statuswechsel eines Einsatzes genau einmal melden. */
  private wechsel(k: object, stand: string): boolean { if (this.stand.get(k) === stand) return false; this.stand.set(k, stand); return true; }
  private rettung(l: FunkLage) {
    for (const m of l.medics) {
      if (!m.amb) continue; const n = this.name(m.amb.v, 'Rettung Bonn'), wo = this.ort(m.ped.x, m.ped.z), w = this.b.wartend.get(m), nah = !w || Math.hypot(m.amb.v.x - m.ped.x, m.amb.v.z - m.ped.z) < 75;
      if (m.phase === 'drive' && this.stand.get(m) === undefined) { this.stand.set(m, 'fahrt'); this.sag('rettung', n, `Auf Anfahrt, ${wo}, ${m.dead ? 'leblose Person' : m.officer ? 'verletzter Beamter' : 'verletzte Person'}.`); }
      else if (m.phase === 'drive' && w && !w.frei && nah) {
        if (this.wechsel(m, 'bereit')) this.sag('gemeinsam', n, `Stehen in Bereitstellung nahe ${wo}. Ist die Stelle sicher?`, { rang: 1, an: 'Polizei' });
        if (w.sicher && w.t > 4 && !this.freigabe.has(m)) { this.freigabe.add(m); this.sag('gemeinsam', this.melder(l).name, 'Stelle ist gesichert, Rettungsdienst kann vorrücken.', { rang: 1, an: n, los: () => { w.frei = true; } }); }
      } else if (m.phase === 'drive' && w?.frei && !this.freigabe.has(m)) { this.freigabe.add(m); this.sag('gemeinsam', n, 'Rücken unter Polizeischutz vor.', { an: 'Polizei' }); }
      else if (m.phase === 'crew') { if (this.wechsel(m, 'da')) this.sag('rettung', n, 'Am Einsatzort, versorgen den Patienten.'); }
      else if (m.phase === 'transport') { if (this.wechsel(m, 'klinik')) this.sag('rettung', n, 'Patient aufgenommen, fahren ins Krankenhaus.'); }
    }
  }
  private feuerwehr(l: FunkLage) {
    for (const n of l.rescue) { const x = n.wreck.x, z = n.wreck.z; if (!inBonn(x, z)) continue; const wo = this.ort(x, z), f = n.fire ? this.name(n.fire.v, 'Florian Bonn') : LEIT.feuerwehr;
      if (n.phase === 'burn') { if (this.wechsel(n, 'brand')) this.leit('gemeinsam', 'alle Dienste', `Fahrzeugbrand, ${wo}. Feuerwehr, Rettungsdienst und Polizei bitte anfahren.`, { rang: 1 }); }
      else if (n.phase === 'spray') { if (this.wechsel(n, 'loescht')) { this.sag('feuerwehr', f, `Am Einsatzort ${wo}, ein Trupp löscht unter Atemschutz.`); if (n.cop) this.sag('gemeinsam', this.name(n.cop.v, 'Streife'), 'Straße ist gesperrt, Zufahrt für die Feuerwehr bleibt frei.', { an: f }); } }
      else if (n.phase === 'towWait') { if (this.wechsel(n, 'aus')) this.sag('gemeinsam', f, 'Feuer aus. Abschleppwagen kann kommen, Übergabe an die Polizei.', { an: 'Polizei' }); }
      else if (n.phase === 'haul') { if (this.wechsel(n, 'weg')) this.sag('polizei', n.cop ? this.name(n.cop.v, 'Streife') : 'Bonn 12', `Wrack ist weg, ${wo} wieder frei.`); } }
  }
  private kripo(l: FunkLage) {
    const f = l.fall; if (f !== this.fall) { this.fall = f; this.fallPhase = ''; } if (!f?.kripo || f.phase === this.fallPhase) return; this.fallPhase = f.phase; const n = f.bounty ? 'BKA' : 'LKA', wo = this.ort(f.x, f.z);
    if (f.phase === 'drive') this.sag('polizei', n, `Ermittler und Spurensicherung auf Anfahrt, ${wo}. Tatort nicht betreten.`); else if (f.phase === 'work') this.sag('polizei', n, 'Übernehmen den Tatort, sperren ab und sichern Spuren.', {}, f.crew.find((m) => m.role === 'chief')?.h); else if (f.phase === 'return') this.sag('polizei', n, 'Spurensicherung fertig, Tatort ist freigegeben.');
  }

  // ------------------------------------------------------------ Anzeige und Ton
  private zeige(dt: number, an: boolean) {
    if (typeof document === 'undefined') return; const s = an ? this.funk.aktiv?.s ?? null : null;
    if (!this.box) { if (!s && !this.blendT) return; const b = this.box = document.createElement('div'); b.id = 'funk'; b.setAttribute('role', 'log'); b.style.cssText = 'position:fixed;left:16px;top:86px;width:min(320px,40vw);padding:7px 11px 8px;border-left:4px solid;border-radius:4px;background:rgba(12,15,19,.8);color:#eef1f4;font:500 14px/1.35 system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .18s;z-index:4'; document.body.append(b);
      const w = this.blende = document.createElement('div'); w.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:3'; document.body.append(w); }
    if (s !== this.gezeigt) { this.gezeigt = s; if (s) { const k = KANAL[s.kanal], z = (t: string, css: string) => { const e = document.createElement('div'); e.textContent = t; e.style.cssText = css; return e; }; this.box.style.borderColor = k.farbe; this.box.replaceChildren(z(`FUNK ${k.name}`, `color:${k.farbe};font-weight:700;font-size:11px;letter-spacing:.06em`), z(`${s.von} an ${s.an}`, 'font-weight:700;margin:1px 0'), z(s.text, '')); } this.box.style.opacity = s ? '1' : '0'; }
    if (this.blendT > 0) { this.blendT = Math.max(0, this.blendT - dt); this.blende!.style.opacity = String(Math.min(0.92, this.blendT * 0.9)); }
  }
  private rausch: AudioBuffer | null = null;
  private noise(ctx: AudioContext) { if (!this.rausch || this.rausch.sampleRate !== ctx.sampleRate) { const b = this.rausch = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return this.rausch; }
  /** Sprechtaste, Rauschen mit unverständlicher Stimme durch einen schmalen Lautsprecher, zum Schluss der Quittungston. */
  private rauschen(dauer: number) {
    if (!this.ton || !this.laut || this.ton.ctx.state !== 'running') return; const { ctx, out } = this.ton, t = ctx.currentTime, g = ctx.createGain(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 420; lp.type = 'lowpass'; lp.frequency.value = 2700; g.gain.value = 0.1; hp.connect(lp).connect(g).connect(out);
    const n = ctx.createBufferSource(), ng = ctx.createGain(); n.buffer = this.noise(ctx); n.loop = true; ng.gain.setValueAtTime(0.5, t); ng.gain.exponentialRampToValueAtTime(0.09, t + 0.09); ng.gain.setValueAtTime(0.09, t + dauer - 0.12); ng.gain.linearRampToValueAtTime(0.45, t + dauer - 0.05); ng.gain.linearRampToValueAtTime(0, t + dauer); n.connect(ng).connect(hp); n.start(t); n.stop(t + dauer);
    const o = ctx.createOscillator(), f1 = ctx.createBiquadFilter(), sg = ctx.createGain(), ton = 95 + Math.random() * 60; o.type = 'sawtooth'; f1.type = 'bandpass'; f1.Q.value = 3; sg.gain.value = 0; o.connect(f1).connect(sg).connect(hp);
    for (let s = t + 0.16; s < t + dauer - 0.3;) { const l = 0.08 + Math.random() * 0.13; o.frequency.setValueAtTime(ton * (0.88 + Math.random() * 0.28), s); f1.frequency.setValueAtTime(500 + Math.random() * 1500, s); f1.frequency.linearRampToValueAtTime(500 + Math.random() * 1300, s + l); sg.gain.setTargetAtTime(1.5, s, 0.012); sg.gain.setTargetAtTime(0, s + l * 0.75, 0.018); s += l + (Math.random() < 0.16 ? 0.2 : 0.03); }
    o.start(t); o.stop(t + dauer); const q = ctx.createOscillator(), qg = ctx.createGain(); q.frequency.value = 1180; qg.gain.setValueAtTime(0, t); qg.gain.setValueAtTime(0.35, t + dauer - 0.02); qg.gain.linearRampToValueAtTime(0, t + dauer + 0.1); q.connect(qg).connect(hp); q.start(t); q.stop(t + dauer + 0.12); q.onended = () => { hp.disconnect(); lp.disconnect(); g.disconnect(); };
  }
  /** Blendgranate: harter Knall, danach Pfeifen im Ohr, wenn sie nah war. */
  private knall(d: number) {
    if (!this.ton || this.ton.ctx.state !== 'running') return; const { ctx, out } = this.ton, t = ctx.currentTime, n = ctx.createBufferSource(), g = ctx.createGain(); n.buffer = this.noise(ctx); g.gain.setValueAtTime(Math.min(1.2, 6 / (d + 4)), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5); n.connect(g).connect(out); n.start(t); n.stop(t + 0.5);
    if (d < 9) { const o = ctx.createOscillator(), h = ctx.createGain(); o.frequency.value = 3400; h.gain.setValueAtTime(0.05, t); h.gain.linearRampToValueAtTime(0, t + 2.6); o.connect(h).connect(out); o.start(t); o.stop(t + 2.6); }
  }
}
