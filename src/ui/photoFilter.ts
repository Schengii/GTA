/**
 * Fotomodus (rein): Bildfilter für Bildschirmfotos aus dem Handy (Kamera > Foto speichern). Die Filter sind CSS-Filterketten,
 * die beim Kopieren des Spielbilds in eine 2D-Zeichenfläche (`ctx.filter`) angewandt werden; Dateiname aus Zeitstempel und Filter.
 */
export interface PhotoFilter { id: string; name: string; /** Wert für `CanvasRenderingContext2D.filter` */ css: string; /** Farbe, die weich über das Bild gelegt wird (`soft-light`); CSS-Filter allein können nicht einfärben. */ tint?: string }
export const PHOTO_FILTERS: readonly PhotoFilter[] = [
  { id: 'normal', name: 'Normal', css: 'none' },
  { id: 'sepia', name: 'Sepia', css: 'sepia(0.85) contrast(1.05)' },
  { id: 'mono', name: 'Schwarzweiß', css: 'grayscale(1) contrast(1.15)' },
  { id: 'retro', name: 'Retro', css: 'saturate(1.5) contrast(1.1) hue-rotate(-12deg) brightness(1.05)' },
  { id: 'kalt', name: 'Kühl', css: 'saturate(0.8) brightness(1.02)', tint: 'rgba(30, 110, 255, 0.3)' },
];

/** Nächster Filter im Kreis; ungültige Indizes fangen bei 0 an. */
export const nextFilter = (i: number) => (Number.isInteger(i) && i >= 0 ? (i + 1) % PHOTO_FILTERS.length : 0);

const p2 = (n: number) => String(n).padStart(2, '0');
/** „foto-2026-12-09-14-05-33-sepia.png“ */
export function photoFileName(d: Date, filterIndex: number): string {
  const f = PHOTO_FILTERS[Math.min(PHOTO_FILTERS.length - 1, Math.max(0, filterIndex))] ?? PHOTO_FILTERS[0];
  return `foto-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${p2(d.getHours())}-${p2(d.getMinutes())}-${p2(d.getSeconds())}-${f.id}.png`;
}
