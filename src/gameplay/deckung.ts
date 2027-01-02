/** Deckung an Wänden, Mauern und Autos (rein, ohne DOM): andocken, an der Wand entlanggehen, zum Zielen herauslehnen. */
import type { Umwelt } from './klettern';

/** Suchweite (m), Abstand zur Wand, Tempo an der Wand, Schritt zur Seite beim Zielen um die Ecke. */
export const SUCHE = 1.7, ABSTAND = 0.5, TEMPO = 2.3, LEHNE = 0.8;
export interface Wand { /** Abstand */ t: number; /** von der Wand zur Figur */ nx: number; nz: number; /** niedrig: nur in der Hocke gedeckt */ tief: boolean }

/** Wand in Richtung (dx, dz), mit Ausrichtung aus zwei Nachbarstrahlen. */
export function wandBei(u: Umwelt, x: number, y: number, z: number, dx: number, dz: number, max = SUCHE): Wand | null {
  const s = (h: number, q: number, m: number) => u.strahl({ ox: x - dz * q, oy: y + h, oz: z + dx * q, dx, dy: 0, dz }, m);
  const t = s(0.7, 0, max); if (t === null) return null;
  const a = s(0.7, -0.2, max + 0.5), b = s(0.7, 0.2, max + 0.5); let nx = -dx, nz = -dz;
  if (a !== null && b !== null && Math.abs(a - b) < 0.6) { // Tangente von a nach b, Senkrechte zur Figur hin
    const tx = -dz * 0.4 + dx * (b - a), tz = dx * 0.4 + dz * (b - a), l = Math.hypot(tx, tz); nx = -tz / l; nz = tx / l;
    if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
  }
  return { t, nx, nz, tief: s(1.55, 0, t + 0.5) === null };
}

/** Nächste Wand rundum, Blickrichtung zuerst (`yaw` wie `rotation.y`). */
export function sucheWand(u: Umwelt, x: number, y: number, z: number, yaw: number): Wand | null {
  let best: Wand | null = null, wert = Infinity;
  for (const w of [0, 0.6, -0.6, 1.2, -1.2, 2.1, -2.1, Math.PI]) {
    const q = wandBei(u, x, y, z, Math.sin(yaw + w), Math.cos(yaw + w)); if (q && q.t + Math.abs(w) * 0.25 < wert) { wert = q.t + Math.abs(w) * 0.25; best = q; }
  }
  return best;
}

export class Deckung {
  an = false; nx = 0; nz = 1; tief = false;
  /** Freie Kante: -1 links, 1 rechts (entlang der Tangente), 0 keine */
  kante: -1 | 0 | 1 = 0;
  /** 0 hinter der Wand, 1 herausgelehnt */
  raus = 0;
  private x = 0; private z = 0; private weg = 0; private lose = 0; private seite: -1 | 1 = 1;

  rein(u: Umwelt, x: number, y: number, z: number, yaw: number): boolean {
    const w = sucheWand(u, x, y, z, yaw); if (!w) return false;
    Object.assign(this, { an: true, nx: w.nx, nz: w.nz, tief: w.tief, kante: 0, raus: 0, weg: 0, lose: 0, x: x + w.nx * (ABSTAND - w.t), z: z + w.nz * (ABSTAND - w.t) }); return true;
  }
  /** Steht die Figur noch hier? Nach einem Ortswechsel (Aufwachen, Taxi) gilt die alte Deckung nicht mehr. */
  bei(x: number, z: number) { return Math.hypot(x - this.x, z - this.z) < 2.5; }
  raushier() { this.an = false; this.raus = 0; }
  /** Hinter der Wand, von dort trifft nichts. */
  get versteckt() { return this.an && this.raus < 0.35; }
  /** Kommt ein Geschoss oder Blick in Richtung (dx, dz) von der anderen Seite der Wand? */
  schuetzt(dx: number, dz: number) { return this.versteckt && dx * this.nx + dz * this.nz > 0.35 * (Math.hypot(dx, dz) || 1); }

  /** Ein Schritt; (ix, iz) = gewünschte Laufrichtung in der Welt (Länge 0..1). Liefert Ort und Haltung oder null, wenn die Deckung endet. */
  update(dt: number, u: Umwelt, y: number, ix: number, iz: number, zielen: boolean): { x: number; z: number; yaw: number; hocke: number; tempo: number } | null {
    if (!this.an) return null;
    const probe = (x: number, z: number) => wandBei(u, x, y, z, -this.nx, -this.nz, 1.2), hier = probe(this.x, this.z);
    this.lose = hier ? 0 : this.lose + dt; if (this.lose > 0.3) { this.raushier(); return null; } // das Auto ist weggefahren
    const tx = -this.nz, tz = this.nx, laengs = ix * tx + iz * tz; let tempo = 0;
    if (hier) this.tief = hier.tief;
    this.weg = !zielen && ix * this.nx + iz * this.nz > 0.75 ? this.weg + dt : 0; if (this.weg > 0.18) { this.raushier(); return null; }
    if (!zielen && this.raus < 0.1 && Math.abs(laengs) > 0.3) {
      this.seite = laengs > 0 ? 1 : -1; const nx = this.x + tx * laengs * TEMPO * dt, nz = this.z + tz * laengs * TEMPO * dt, w = probe(nx + tx * this.seite * 0.15, nz + tz * this.seite * 0.15);
      if (w && !u.fest(nx, y + 1, nz, 0.3)) {
        tempo = Math.abs(laengs) * TEMPO; this.x = nx; this.z = nz;
        if (w.nx * this.nx + w.nz * this.nz > 0.5) { const k = Math.min(1, dt * 8), a = this.nx + (w.nx - this.nx) * k, b = this.nz + (w.nz - this.nz) * k, l = Math.hypot(a, b); this.nx = a / l; this.nz = b / l; }
        const d = probe(this.x, this.z); if (d) { this.x += this.nx * (ABSTAND - d.t); this.z += this.nz * (ABSTAND - d.t); }
      }
    }
    const frei = (s: number) => !probe(this.x + tx * s * 0.55, this.z + tz * s * 0.55) && !u.fest(this.x + tx * s * LEHNE, y + 1, this.z + tz * s * LEHNE, 0.3);
    if (this.raus < 0.1) this.kante = frei(this.seite) ? this.seite : frei(-this.seite) ? (-this.seite as -1 | 1) : 0;
    const ziel = zielen && (this.tief || this.kante !== 0) ? 1 : 0; this.raus += (ziel - this.raus) * Math.min(1, dt * 11); if (Math.abs(ziel - this.raus) < 0.02) this.raus = ziel;
    const s = this.tief ? 0 : this.kante * LEHNE * this.raus;
    return { x: this.x + tx * s, z: this.z + tz * s, yaw: Math.atan2(this.nx, this.nz), hocke: this.tief ? 1 - this.raus : 0, tempo };
  }
}
