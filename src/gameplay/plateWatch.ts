/**
 * Fahndung nach dem Wagen (rein): Wer eine Tat meldet, beschreibt auch den Wagen. Beamte, Kameras und das FBI kennen danach das Kennzeichen,
 * Passanten nur Modell und Farbe. Ein gesuchter Wagen fällt Streifen und Kameras später wieder auf, auch wenn die Sterne längst weg sind.
 * Ausweg: umlackieren (neues Kennzeichen) oder Wagen wechseln. Wer ungesehen umsteigt, wird bei laufender Fahndung schlechter erkannt (`Cover`).
 */
export type WatchSource = 'police' | 'camera' | 'witness' | 'fbi';
export interface WatchCar { readonly tag: number; readonly paint: number; readonly spec: { name: string; kind?: string; fixedColor?: boolean } }
interface Entry { tag: number; plate: boolean; name: string; paint: number; t: number }
/** 0 unbekannt, 1 beschrieben (Modell und Farbe), 2 Kennzeichen bekannt. */
export type WatchLevel = 0 | 1 | 2;

/** So lange (s Spielzeit) wird nach einem Kennzeichen bzw. nach einer Beschreibung gesucht. */
export const PLATE_TIME = 480, LOOK_TIME = 240;
/** So lange (s) muss ein Beamter bzw. eine Kamera hinsehen, bis der Wagen erkannt ist; danach klingt der Verdacht in `FORGET_TIME` ab. */
export const READ_PLATE = 2.5, READ_LOOK = 7, READ_CAMERA = 2, FORGET_TIME = 5;
/** So lange (s) am Stück im Blick, bis die Verfolger das Kennzeichen notiert haben. */
export const NOTE_TIME = 3;
/** Nach so vielen Sekunden außer Sicht zählt ein Wagenwechsel als unbemerkt; danach erkennt die Polizei nur noch aus diesem Anteil der Entfernung. */
export const SWITCH_UNSEEN = 2, COVER_SIGHT = 0.25;

const COLORS: [string, number, number, number][] = [
  ['schwarz', 28, 28, 30], ['weiß', 235, 235, 230], ['silber', 190, 194, 198], ['grau', 110, 118, 128], ['rot', 200, 45, 40], ['blau', 45, 100, 185], ['grün', 55, 140, 75],
  ['gelb', 228, 188, 45], ['orange', 225, 122, 45], ['lila', 125, 70, 170], ['braun', 115, 78, 48], ['türkis', 45, 165, 170], ['rosa', 230, 130, 175], ['beige', 205, 185, 150],
];
/** Name der Lackfarbe für Beschreibungen. */
export function colorName(hex: number): string {
  const r = hex >> 16 & 255, g = hex >> 8 & 255, b = hex & 255;
  let best = COLORS[0][0], bd = Infinity;
  for (const [n, x, y, z] of COLORS) { const d = (r - x) ** 2 + (g - y) ** 2 + (b - z) ** 2; if (d < bd) { bd = d; best = n; } }
  return best;
}
export const describeCar = (c: WatchCar) => `${c.spec.name} (${colorName(c.paint)})`;
/** Boote und Panzer haben kein Kennzeichen, nach dem jemand sucht. */
export const watchable = (c: WatchCar) => c.spec.kind !== 'boat' && c.spec.kind !== 'tank';

export class PlateWatch {
  private list: Entry[] = [];
  /** Verdacht 0..1, während ein Beamter oder eine Kamera den gesuchten Wagen ansieht. */
  risk = 0;

  get size() { return this.list.length; }

  level(c: WatchCar): WatchLevel {
    let l: WatchLevel = 0;
    for (const e of this.list) {
      if (e.plate && e.tag === c.tag) return 2;
      if (!e.plate && e.name === c.spec.name && e.paint === c.paint) l = 1;
    }
    return l;
  }

  /** Wagen zur Fahndung ausschreiben. Liefert die neue Stufe, wenn sie gestiegen ist, sonst 0. */
  note(c: WatchCar, by: WatchSource): WatchLevel {
    if (!watchable(c)) return 0;
    const plate = by !== 'witness', before = this.level(c);
    if (!plate && c.spec.fixedColor) return 0; // Taxis und Busse sehen alle gleich aus
    const same = this.list.find((e) => (plate ? e.plate && e.tag === c.tag : !e.plate && e.name === c.spec.name && e.paint === c.paint));
    if (same) same.t = plate ? PLATE_TIME : LOOK_TIME;
    else if (plate || before < 2) this.list.push({ tag: c.tag, plate, name: c.spec.name, paint: c.paint, t: plate ? PLATE_TIME : LOOK_TIME });
    const now = this.level(c);
    return now > before ? now : 0;
  }

  /** Ein Bild weiter: `c` = Wagen des Spielers, `eyes` = wer ihn gerade sieht. Liefert true, sobald er erkannt ist. */
  update(dt: number, c: WatchCar | null, eyes: { police: boolean; camera: boolean }): boolean {
    for (let i = this.list.length - 1; i >= 0; i--) if ((this.list[i].t -= dt) <= 0) this.list.splice(i, 1);
    const l = c ? this.level(c) : 0;
    const rate = l === 2 ? Math.max(eyes.police ? 1 / READ_PLATE : 0, eyes.camera ? 1 / READ_CAMERA : 0) : l === 1 && eyes.police ? 1 / READ_LOOK : 0;
    this.risk = rate > 0 ? this.risk + rate * dt : Math.max(0, this.risk - dt / FORGET_TIME);
    if (this.risk < 1) return false;
    this.risk = 0;
    return true;
  }

  /** Alles erledigt (Festnahme, Tod, neues Spiel). */
  clear() { this.list.length = 0; this.risk = 0; }
}

export type CoverEvent = 'hidden' | 'blown' | 'noted' | null;
/** Tarnung bei laufender Fahndung: Welchen Wagen verbindet die Polizei mit dem Spieler? */
export class Cover {
  /** Der Spieler sitzt in einem Wagen, von dem die Polizei nichts weiß. */
  on = false;
  private known: number | 'foot' | null = null;
  private inView = 0; private unseen = 0;

  /** `car`: Wagen des Spielers (null: zu Fuß), `clean`: nicht ausgeschrieben, `seen`: die Polizei sieht ihn gerade (bei Tarnung nur noch aus der Nähe). */
  update(dt: number, stars: number, car: WatchCar | null, clean: boolean, seen: boolean): CoverEvent {
    if (stars <= 0) { this.reset(); return null; }
    const me = car ? car.tag : 'foot';
    if (this.known === null) this.known = me;
    if (seen) {
      const blown = this.on, before = this.inView;
      if (this.known !== me) this.inView = 0;
      this.known = me; this.unseen = 0; this.on = false; this.inView += dt;
      return blown ? 'blown' : car && before < NOTE_TIME && this.inView >= NOTE_TIME ? 'noted' : null;
    }
    this.unseen += dt; this.inView = 0;
    if (this.on) { if (!car || this.known === me || !clean) this.on = false; return null; }
    if (car && clean && this.known !== me && this.unseen > SWITCH_UNSEEN) { this.on = true; return 'hidden'; }
    return null;
  }
  /** Neue Tat gemeldet: Der jetzige Wagen ist verbrannt. */
  burn(car: WatchCar | null) { this.known = car ? car.tag : 'foot'; this.on = false; }
  reset() { this.on = false; this.known = null; this.inView = 0; this.unseen = 0; }
}

/** Spur des Spielerwagens der letzten Minuten: Reifenspuren, die das FBI am Tatort findet. */
export const TRACK_TIME = 260, TRACK_NEAR = 28;
export class TireTracks {
  private pts: { car: WatchCar; tag: number; x: number; z: number; t: number }[] = [];
  private t = 0;
  drive(dt: number, car: WatchCar | null, x: number, z: number) {
    this.t += dt;
    while (this.pts.length && this.t - this.pts[0].t > TRACK_TIME) this.pts.shift();
    if (!car || !watchable(car)) return;
    const l = this.pts[this.pts.length - 1];
    if (l && l.tag === car.tag && Math.hypot(l.x - x, l.z - z) < 8) { l.t = this.t; return; }
    this.pts.push({ car, tag: car.tag, x, z, t: this.t });
  }
  /** Letzter Wagen, der am Ort war und seitdem kein neues Kennzeichen bekommen hat. */
  at(x: number, z: number): WatchCar | null {
    for (let i = this.pts.length - 1; i >= 0; i--) { const p = this.pts[i]; if (p.car.tag === p.tag && Math.hypot(p.x - x, p.z - z) < TRACK_NEAR) return p.car; }
    return null;
  }
  clear() { this.pts.length = 0; }
}
