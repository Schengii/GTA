/**
 * Verkehrskontrollen in Bonn (nachgeladen): Eine Streife richtet auf der rechten Spur eine Haltebucht ein. Ein Posten misst mit dem Laser, einer winkt mit der Kelle Wagen heraus,
 * einer prüft am Fahrerfenster die Papiere. Der Verkehr macht mit (`BonnDriver.winkHalt`), und auch der Spieler wird herausgewunken: Wer hält, wird geprüft, wer durchfährt, wird gesucht.
 * Fällt ein Schuss, werden aus den Figuren echte Beamte der Polizei. Orte und Abläufe: `kontrollplan.ts`.
 */
import * as THREE from 'three';
import { type Verstoss, verstoss } from '../gameplay/bussgeld';
import { type Ahndung, OHNE_SCHEIN, tempoFolgen } from '../gameplay/fahreignung';
import { roadHazards } from '../traffic/obstacleAvoid';
import { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { type Collider, groundHeight } from '../world/city';
import { CHUNK_SIZE } from '../world/dims';
import { lackMat } from './bahnModell';
import { Beamter } from './beamter';
import { EINSATZ } from './einsatz';
import { type Befund, HALT, KEGEL_AB, type Kontrollstelle, POSTEN, SCHILD, STREIFE, type Schritt, befund, kegel, schritte, sucheKontrolle } from './kontrollplan';
import { bonnFlutAt } from './region';
import type { BonnDriver } from './traffic';
import type { TrafficNet } from './trafficNet';
import { punkt } from './werktagplan';
import { form, stueck } from './werkzeug';

/** Gewöhnlicher Pkw oder Lieferwagen ohne Dienst, der in die Haltebucht passt. */
export const istZivil = (v: Vehicle) => v.spec.length < 5.6 && !v.spec.dienst && !v.spec.kind && !['police', 'ambulance', 'fire', 'garbage', 'armored', 'stadtbus'].includes(v.spec.style ?? '') && !v.wrecked;
/** Lärm näher als das (m) an einem Beamten gilt ihm. */
const DICHT = 12;
/** Ab dieser Reichweite (m) ist ein Alarm ein Schuss, eine Explosion oder ein Überfall; ein Blechschaden (18 m) vertreibt keine Beamten. */
const GEWALT = 30;
/** So nah (m) greifen die Beamten der Kontrolle selbst ein, wenn nach dem Angehaltenen gefahndet wird. */
const GREIFT = 60;
const WEG = 330, VON = 150, BIS = 270, LEUTE_NAH = 170;
export interface KontrollLage { px: number; pz: number; stunde: number; nacht: number; fahrzeuge: Vehicle[]; eigener: Vehicle | null; fahrer: readonly BonnDriver[] }
export interface KontrollEnv {
  banner(t: string): void; stars(): number;
  /** Darf der Spieler gerade angehalten werden (kein Auftrag, kein Dienst mit Blaulicht)? */ erlaubt(v: Vehicle): boolean;
  /** Eigener Wagen oder Wagen eines Auftrags? */ eigener(v: Vehicle): boolean; /** Kennzeichen in der Fahndung? */ gesucht(v: Vehicle): boolean;
  /** Bußgeld, Punkte und Fahrverbot; `tempo` = Überschreitung in km/h. */ ahnde(was: string, f: Ahndung, tempo?: number): void; /** Darf der Spieler fahren (kein Fahrverbot, nicht entzogen)? */ schein(): boolean; /** Fahndung auslösen. */ flucht(x: number, z: number, grund: 'durchgefahren' | 'gestohlen' | 'gesucht'): void;
  /** Ein echter Beamter übernimmt hier. */ beamter(x: number, z: number): void; funk(text: string): void;
}
type Stadt = Pick<ChunkManager, 'has' | 'extraColliders' | 'pushOutCircle'>;
type Phase = 'frei' | 'winkt' | 'kommt' | 'prueft' | 'faehrt';
interface Kegel { x: number; z: number; y: number; k: number; dx: number; dz: number }

export class KontrollBild {
  readonly group = new THREE.Group(); phase: Phase = 'frei'; readonly streife: Vehicle; leute: { posten: Beamter; kelle: Beamter; prueft: Beamter } | null = null; ki: BonnDriver | null = null; /** Der Spieler ist gemeint. */ spieler: Vehicle | null = null;
  private kegel: Kegel[]; private mesh: THREE.InstancedMesh; private cols: Collider[] = []; private pause = 6; private t = 0; private uhr = 0; private liste: Schritt[] = []; private nr = -1; private schnell: Verstoss | null = null; private gefragt = new WeakSet<Vehicle>(); private sx: number; private sz: number; private haltX = 0; private haltZ = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(1, 1, 1); /** Aufgelöst, weil geschossen wurde. */ aus = false; /** Zahl der Kontrollen bisher (Tests). */ fertig = 0;
  constructor(private scene: THREE.Object3D, private city: Stadt, readonly k: Kontrollstelle, private env: KontrollEnv, private rnd: () => number, wagen: Vehicle[]) {
    this.group.name = `Kontrolle ${k.name}`; const w = punkt(k, k.haltR + 0.1, STREIFE), heading = k.heading; this.streife = new Vehicle(EINSATZ.Funkstreifenwagen, w.x, w.z, heading); this.sx = w.x; this.sz = w.z; scene.add(this.streife.group, this.group); wagen.push(this.streife);
    this.kegel = kegel(k).map((q) => { const p = punkt(k, q.r, q.v); return { x: p.x, z: p.z, y: groundHeight(p.x, p.z), k: 0, dx: 0, dz: 0 }; }); this.mesh = new THREE.InstancedMesh(form('VK-kegel'), lackMat, this.kegel.length); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.kegel.forEach((_, i) => this.setz(i)); this.group.add(this.mesh);
    const s = punkt(k, k.rand + 0.55, SCHILD), o = stueck('VK-schild'); o.position.set(s.x, groundHeight(s.x, s.z), s.z); o.rotation.y = heading + Math.PI; this.group.add(o); this.cols.push({ x: s.x, z: s.z, r: 0.35, h: 1, y: groundHeight(s.x, s.z) } as Collider); city.extraColliders.push(...this.cols); this.gefahren();
  }
  private setz(i: number) { const c = this.kegel[i]; this.q.setFromAxisAngle(this.p.set(c.dz, 0, -c.dx || (c.dz ? 0 : 1)).normalize(), c.k * 1.5); this.mesh.setMatrixAt(i, this.m.compose(this.p.set(c.x + c.dx * c.k * 1.6, c.y + c.k * 0.16, c.z + c.dz * c.k * 1.6), this.q, this.s)); this.mesh.instanceMatrix.needsUpdate = true; }
  private gefahren() { roadHazards.set(this, this.kegel.filter((c) => !c.k).map((c) => ({ x: c.x, z: c.z, r: 0.28 }))); }
  /** Lage eines Punkts im Raum der Kontrollstelle. */
  private lokal(x: number, z: number) { const dx = x - this.k.x, dz = z - this.k.z, { tx, tz } = this.k; return { v: dx * tx + dz * tz, r: -dx * tz + dz * tx }; }
  private auf(r: number, v: number) { return punkt(this.k, r, v); }

  update(dt: number, u: KontrollLage) {
    this.uhr += dt; const { k } = this, d = Math.hypot(k.x - u.px, k.z - u.pz), b = this.streife.beacon; if (b && !this.weggenommen()) { const an = Math.floor(this.uhr * 4) % 2; b.red.color.setHex(an ? 0xff3020 : 0x400000); b.blue.color.setHex(an ? 0x000a40 : 0x3a6bff); }
    this.umfahren(dt, u); if (this.aus) return; if (!this.leute && d < LEUTE_NAH) this.antreten(); else if (this.leute && d > LEUTE_NAH + 30 && this.phase === 'frei') { for (const l of Object.values(this.leute)) l.weg(); this.leute = null; }
    if (this.alarmT > 0) { this.alarmT -= dt; if (this.env.stars() > 0) this.aufloesen(); }
    if (!this.leute) return; const { kelle, prueft, posten } = this.leute; this.angefahren(u); if (this.aus) return;
    if (this.spieler && this.env.stars() > 0) { if (d < GREIFT) { this.aufloesen(); return; } this.frei(60); } // inzwischen wird er gesucht: keine Papiere mehr, sondern Festnahme
    if (this.env.stars() > 0 && this.phase === 'frei') { for (const l of [kelle, prueft, posten]) { l.mach(l === posten ? 'messen' : 'warten'); l.update(dt, d); } return; }
    this.t += dt; this.ablauf(dt, u); for (const l of [kelle, prueft, posten]) l.update(dt, Math.hypot(l.x - u.px, l.z - u.pz));
  }
  private antreten() {
    const { k } = this, h = k.heading + Math.PI, neu = (i: number, kelle: boolean, r: number, v: number, ry: number) => { const b = new Beamter(this.scene, Math.floor(this.rnd() * 900) + i, kelle), p = this.auf(r, v); b.stell(p.x, p.z, ry); return b; };
    this.leute = { posten: neu(1, false, k.rand + 0.75, POSTEN, h), kelle: neu(2, true, k.r0 + 0.75, 6.6, h), prueft: neu(3, false, k.haltR - 0.2, 8.6, h) }; this.leute.posten.mach('messen');
  }
  private weggenommen() { return this.streife.wrecked || Math.hypot(this.streife.x - this.sx, this.streife.z - this.sz) > 1.5; }

  private ablauf(dt: number, u: KontrollLage) {
    const { kelle, prueft } = this.leute!, { k } = this, ich = u.eigener;
    if (ich && this.phase === 'frei' && !this.gefragt.has(ich)) this.spielerNaht(ich);
    switch (this.phase) {
      case 'frei': {
        kelle.mach('warten'); if ((this.pause -= dt) > 0 || this.weggenommen()) break;
        const f = u.fahrer.find((q) => { const l = q.route.legs[0]; if (!l || l.lane !== k.lane || q.arbeit || q.winkHalt || !istZivil(q.vehicle) || q.vehicle.speed < 2) return false; const v = q.s - l.s0 - k.s; return v > -48 && v < -24; });
        if (f) { this.ki = f; f.winkHalt = { lane: k.lane, s: k.s + HALT, r: k.haltR }; this.wechsle('winkt'); } break;
      }
      case 'winkt': {
        kelle.mach('anhalten'); const v = this.spieler ?? this.ki?.vehicle; if (!v || v.wrecked) { this.frei(4); break; } const q = this.lokal(v.x, v.z);
        if (this.spieler) {
          if (q.v > -9 && q.v < 7 && q.r > k.r0 - 0.5 && q.r < k.rand + 1.6 && v.speed < 0.4) this.steht(v); else if (q.v > 15 || Math.abs(q.r) > 25 || (this.t > 45 && Math.hypot(q.v, q.r) > 30)) this.entzogen(v, 'durchgefahren');
          else if (u.eigener !== v && Math.hypot(u.px - k.x, u.pz - k.z) > 45) this.frei(10); break;
        }
        if (this.ki!.gehalten && Math.abs(q.r - k.haltR) < 0.9) this.steht(v); else if (!this.ki!.winkHalt || this.t > 16 || q.v > 5) { this.ki!.winkHalt = null; this.frei(4); } break;
      }
      case 'kommt': kelle.mach('warten'); if (this.weg(u)) break; if (!prueft.laeuft) { this.nr = -1; this.naechster(); this.phase = 'prueft'; } break;
      case 'prueft': if (this.weg(u)) break; if (this.t >= this.liste[this.nr].dauer) this.naechster(); break;
      case 'faehrt': if (this.t > 1.2) kelle.mach('weiter'); if (this.t > 2.2 && this.ki) { this.ki.winkHalt = null; } if (this.t > 5.5) this.frei(this.spieler ? 25 : 9 + this.rnd() * 14); break;
    }
  }
  private wechsle(p: Phase) { this.phase = p; this.t = 0; }
  private frei(pause: number) { if (this.ki) this.ki.winkHalt = null; this.ki = null; this.spieler = null; this.schnell = null; this.pause = pause; this.wechsle('frei'); if (this.leute) { this.leute.kelle.mach('warten'); this.zurueck(); } }
  private zurueck() { const l = this.leute!.prueft, p = this.auf(this.k.haltR - 0.2, 8.6); l.mach('warten'); l.geh(p.x, p.z, this.k.heading + Math.PI); }
  /** Der Wagen steht: Der Beamte geht ans Fahrerfenster (links). */
  private steht(v: Vehicle) {
    const h = v.heading, seite = v.spec.width / 2 + 0.42, x = v.x + Math.cos(h) * seite + Math.sin(h) * 0.25, z = v.z - Math.sin(h) * seite + Math.cos(h) * 0.25, { prueft } = this.leute!; this.haltX = v.x; this.haltZ = v.z;
    prueft.mach('warten'); prueft.geh(x, z, h - Math.PI / 2); this.liste = schritte(this.dunkel, this.rnd() < 0.35, this.schnell?.zuviel ?? null); this.wechsle('kommt'); if (this.spieler) this.env.banner('MOTOR AUS UND WARTEN');
  }
  private dunkel = false; nacht(n: number) { this.dunkel = n > 0.45; }
  private naechster() {
    this.t = 0; const l = this.leute!.prueft; if (++this.nr >= this.liste.length) { this.ergebnis(); return; } const s = this.liste[this.nr]; l.mach(s.tat); l.t = 0; if (this.spieler && s.sagt) this.env.banner(s.sagt);
  }
  private ergebnis() {
    const v = this.spieler; this.fertig++; if (v) {
      const e: Befund = befund({ gesucht: this.env.gesucht(v), eigener: this.env.eigener(v), schnell: !!this.schnell, schein: this.env.schein() });
      if (e === 'gesucht' || e === 'gestohlen') { this.entzogen(v, e); return; }
      if (e === 'ohneSchein') this.env.ahnde('FAHREN OHNE FAHRERLAUBNIS', OHNE_SCHEIN); else if (e === 'schnell') { const { zuviel, betrag } = this.schnell!; this.env.ahnde(`${zuviel} KM/H ZU SCHNELL`, { betrag, ...tempoFolgen(zuviel, true) }, zuviel); } else this.env.banner('ALLES IN ORDNUNG. GUTE FAHRT');
    }
    this.zurueck(); this.wechsle('faehrt');
  }
  /** Fährt der Angehaltene während der Kontrolle weg? */
  private weg(_u: KontrollLage): boolean {
    const v = this.spieler ?? this.ki?.vehicle; if (!v || v.wrecked) { this.frei(12); return true; } if (Math.hypot(v.x - this.haltX, v.z - this.haltZ) < 3.5) return false; if (this.spieler) this.entzogen(v, 'durchgefahren'); else this.frei(8); return true;
  }
  /** Der Spieler kommt auf die Kontrolle zu: messen und entscheiden, ob er herausgewunken wird. */
  private spielerNaht(v: Vehicle) {
    const { k } = this, q = this.lokal(v.x, v.z); if (q.v < -75 || q.v > -20 || q.r < Math.min(0, k.r0 - 4) || q.r > k.rand + 1 || Math.sin(v.heading) * k.tx + Math.cos(v.heading) * k.tz < 0.8 || v.speed < 3 || !this.env.erlaubt(v)) return;
    const w = verstoss(v.speed * 3.6, this.tempo, true); if (w && w.zuviel > 5) this.schnell = w; if (q.v < -52 && !this.schnell) return; this.gefragt.add(v); if (!this.schnell && !this.env.gesucht(v) && this.rnd() > 0.55) return;
    this.spieler = v; this.wechsle('winkt'); this.env.banner('POLIZEIKONTROLLE: RECHTS IN DIE BUCHT FAHREN UND ANHALTEN');
  }
  tempo = 50;
  private entzogen(v: Vehicle, grund: 'durchgefahren' | 'gestohlen' | 'gesucht') {
    this.env.funk(grund === 'durchgefahren' ? `Fahrzeug hat unsere Kontrolle ${this.k.name} durchfahren, Verfolgung.` : `Kontrolle ${this.k.name}: Der angehaltene Wagen steht in der Fahndung.`); this.env.flucht(v.x, v.z, grund); this.frei(60);
  }
  /** Lärm in der Nähe (Schuss, Überfall): Die Beamten greifen ein, wenn er ihnen gilt oder daraus eine Fahndung wird, sonst geht die Kontrolle weiter. */
  schreck(x: number, z: number, r: number) { if (this.aus || !this.leute || Math.hypot(this.k.x - x, this.k.z - z) > r) return; this.alarmT = 2.5; if (r >= GEWALT && Object.values(this.leute).some((l) => Math.hypot(l.x - x, l.z - z) < DICHT)) this.aufloesen(); }
  private alarmT = 0;
  /** Aus den Figuren werden echte Beamte, die Bucht löst sich auf. */
  aufloesen() { if (this.aus || !this.leute) return; if (this.ki) this.ki.winkHalt = null; this.ki = this.spieler = null; for (const l of Object.values(this.leute)) { this.env.beamter(l.x, l.z); l.weg(); } this.leute = null; this.aus = true; }
  private angefahren(u: KontrollLage) {
    const v = u.eigener; if (!v || v.speed < 2.5) return; const s = Math.sin(v.heading), c = Math.cos(v.heading);
    for (const l of Object.values(this.leute!)) { const dx = l.x - v.x, dz = l.z - v.z; if (Math.abs(dx * s + dz * c) < v.spec.length / 2 + 0.2 && Math.abs(dx * c - dz * s) < v.spec.width / 2 + 0.25) { this.env.flucht(v.x, v.z, 'durchgefahren'); this.aufloesen(); return; } }
  }
  private umfahren(dt: number, u: KontrollLage) {
    let neu = false; for (const [i, c] of this.kegel.entries()) {
      if (c.k) { if (c.k < 1) { c.k = Math.min(1, c.k + dt * 3); this.setz(i); } continue; }
      for (const v of u.fahrzeuge) { if (v.speed < 1 || Math.abs(v.x - c.x) > 6 || Math.abs(v.z - c.z) > 6) continue; const s = Math.sin(v.heading), q = Math.cos(v.heading), dx = c.x - v.x, dz = c.z - v.z; if (Math.abs(dx * s + dz * q) < v.spec.length / 2 + 0.1 && Math.abs(dx * q - dz * s) < v.spec.width / 2 + 0.05) { c.k = 0.01; c.dx = v.vx / v.speed; c.dz = v.vz / v.speed; neu = true; break; } }
    } if (neu) this.gefahren();
  }
  ende(wagen: Vehicle[]) {
    if (this.ki) this.ki.winkHalt = null; if (this.leute) for (const l of Object.values(this.leute)) l.weg(); this.leute = null; this.scene.remove(this.group); this.mesh.dispose(); roadHazards.delete(this); const weg = new Set(this.cols), l = this.city.extraColliders; let n = 0; for (const c of l) if (!weg.has(c)) l[n++] = c; l.length = n;
    const v = this.streife; if (this.weggenommen()) v.disposable = true; else { this.scene.remove(v.group); const i = wagen.indexOf(v); if (i >= 0) wagen.splice(i, 1); }
  }
}

export class Kontrollen {
  da: KontrollBild | null = null; private pause = 45; private alter = 0; private takt = 0;
  constructor(private scene: THREE.Object3D, private city: Stadt, private net: TrafficNet, private env: KontrollEnv, private rnd: () => number = Math.random) {}
  private geladen(k: Kontrollstelle) { return [-24, 0, 20].every((v) => { const p = punkt(k, k.rand, v); return this.city.has(`${Math.floor(p.x / CHUNK_SIZE)},${Math.floor(p.z / CHUNK_SIZE)}`); }); }
  private frei(k: Kontrollstelle, wagen: readonly Vehicle[]): boolean {
    if (!this.geladen(k)) return false; const g = groundHeight(k.x, k.z);
    for (let v = SCHILD; v < STREIFE + 3; v += 2) for (const r of [k.haltR, k.r0 + 0.5]) { const p = punkt(k, r, v); if (bonnFlutAt(p.x, p.z) !== null || this.city.pushOutCircle(p.x, p.z, 0.6) || Math.abs(groundHeight(p.x, p.z) - g) > 0.35 + Math.abs(v) * 0.06) return false; }
    for (const l of roadHazards.values()) for (const h of l) if (Math.hypot(h.x - k.x, h.z - k.z) < 60) return false;
    return !wagen.some((w) => { const dx = w.x - k.x, dz = w.z - k.z, v = dx * k.tx + dz * k.tz, r = -dx * k.tz + dz * k.tx; return v > KEGEL_AB - 14 && v < STREIFE + 5 && r > k.r0 - 1 && r < k.r1 + 0.5; });
  }
  /** Richtet hier eine Kontrolle ein (auch für Tests). */
  baue(k: Kontrollstelle, wagen: Vehicle[]) { this.da?.ende(wagen); this.da = new KontrollBild(this.scene, this.city, k, this.env, this.rnd, wagen); this.da.tempo = this.net.way(k.lane).speed; this.alter = 0; return this.da; }
  suche(u: KontrollLage, von = VON, bis = BIS) { return sucheKontrolle(this.net, u.px, u.pz, von, bis, this.rnd, (k) => this.frei(k, u.fahrzeuge)); }
  update(dt: number, u: KontrollLage) {
    const b = this.da;
    if (b) {
      this.alter += dt; b.nacht(u.nacht); b.update(dt, u); const d = Math.hypot(b.k.x - u.px, b.k.z - u.pz);
      if (d > WEG || !this.geladen(b.k) || ((this.alter > 300 || b.aus) && d > 190 && !b.spieler)) { b.ende(u.fahrzeuge); this.da = null; this.pause = 90 + this.rnd() * 120; } return;
    }
    if ((this.pause -= dt) > 0 || (this.takt -= dt) > 0) return; this.takt = 2; if (this.env.stars() > 0) return; const k = this.suche(u); if (k) this.baue(k, u.fahrzeuge);
  }
  schreck(x: number, z: number, r = 45) { this.da?.schreck(x, z, r); }
  neu(wagen: Vehicle[] = []) { this.da?.ende(wagen); this.da = null; this.pause = 60; }
}
