import { money } from '../ui/html';
/**
 * Tierfotos (rein, ohne DOM): Das Handy macht ein Foto in Blickrichtung der Kamera. Erfasst wird das nächste Tier im
 * Bildkegel und in Reichweite. Die erste Aufnahme einer Art zahlt eine Prämie und zählt im Album (Bitmaske im
 * Spielstand), weitere Aufnahmen eines anderen Tiers bringen etwas für den Verkauf an die Zeitung.
 */
export type PhotoKind = 'deer' | 'coyote' | 'gull';
export const PHOTO_KINDS: readonly PhotoKind[] = ['deer', 'coyote', 'gull'];
export const PHOTO_NAMES: Record<PhotoKind, string> = { deer: 'Reh', coyote: 'Kojote', gull: 'Möwe' };
/** Reichweite (m) und halber Öffnungswinkel des Bildkegels (rad). */
export const PHOTO_RANGE = 70, PHOTO_CONE = 0.3;
/** Prämie für die erste Aufnahme einer Art, Verkaufspreis jeder weiteren (anderes Tier als zuletzt). */
export const PHOTO_FIRST = 250, PHOTO_SALE = 30;
/** Pause zwischen zwei Fotos (s). */
export const PHOTO_COOLDOWN = 2;

export interface Subject { kind: string; x: number; y: number; z: number }
export interface View {
  x: number; y: number; z: number; /** Blickrichtung (normiert). */ dx: number; dy: number; dz: number;
  /** Abstand der Kamera hinter der Figur (m): kommt zur Reichweite hinzu, damit „70 m“ ab der Figur gilt. */ back?: number;
}

/** Nächstes fotografierbares Tier im Bildkegel, sonst null. */
export function pickSubject<S extends Subject>(view: View, list: readonly S[]): S | null {
  let best: S | null = null, bestD = Infinity;
  for (const s of list) {
    if (!(PHOTO_KINDS as readonly string[]).includes(s.kind)) continue;
    const ox = s.x - view.x, oy = s.y + 0.6 - view.y, oz = s.z - view.z, d = Math.hypot(ox, oy, oz);
    if (d > PHOTO_RANGE + (view.back ?? 0) || d < 0.5) continue;
    const cos = (ox * view.dx + oy * view.dy + oz * view.dz) / d;
    if (Math.acos(Math.min(1, cos)) > PHOTO_CONE) continue;
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

export const hasPhoto = (mask: number, k: PhotoKind) => (mask & (1 << PHOTO_KINDS.indexOf(k))) !== 0;
export const photoCount = (mask: number) => PHOTO_KINDS.filter((k) => hasPhoto(mask, k)).length;

export interface PhotoResult { text: string; pay: number; mask: number }

/** Album: merkt sich das zuletzt fotografierte Tier (kein Geld für Serienbilder) und die Sperrzeit. */
export class PhotoAlbum {
  private last: unknown = null;
  private cd = 0;

  update(dt: number) { this.cd = Math.max(0, this.cd - dt); }

  shoot<S extends Subject>(view: View, list: readonly S[], mask: number): PhotoResult {
    if (this.cd > 0) return { text: 'Die Kamera speichert noch …', pay: 0, mask };
    this.cd = PHOTO_COOLDOWN;
    const s = pickSubject(view, list);
    if (!s) return { text: 'Kein Tier im Bild. Tiere leben im Umland, ran auf 70 m.', pay: 0, mask };
    const kind = s.kind as PhotoKind, name = PHOTO_NAMES[kind];
    if (!hasPhoto(mask, kind)) {
      const m = mask | (1 << PHOTO_KINDS.indexOf(kind));
      this.last = s;
      return { text: `Neues Tierfoto: ${name}! +${money(PHOTO_FIRST)} (Album ${photoCount(m)}/${PHOTO_KINDS.length})`, pay: PHOTO_FIRST, mask: m };
    }
    if (this.last === s) return { text: `Noch ein Foto vom selben ${name}. Die Zeitung will ein anderes Tier.`, pay: 0, mask };
    this.last = s;
    return { text: `Foto: ${name}, an die Zeitung verkauft. +${money(PHOTO_SALE)}`, pay: PHOTO_SALE, mask };
  }
}
