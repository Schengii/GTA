// Eigene Datei, damit `police.ts` und `traffic/autodrive.ts` sich nicht gegenseitig einbinden (sonst hängt es von der Ladereihenfolge ab, ob `planRoute` schon bereitsteht).
const AVOID_OFFSETS = [0, 0.5, 1.0, 1.6, 2.2];

/**
 * Hindernisumgehung ohne Karte: Richtung zum Ziel, bei Blockade seitlich ausweichen.
 * `side` (±1) merkt sich die Ausweichseite, damit der Läufer nicht hin und her springt.
 */
export function pickHeading(blocked: (x: number, z: number) => boolean, x: number, z: number, desired: number, side: number, probes: readonly number[] = [1.5, 3.5]) {
  const free = (a: number) => probes.every((d) => !blocked(x + Math.sin(a) * d, z + Math.cos(a) * d));
  if (free(desired)) return { angle: desired, side }; // Seite merken, falls gleich wieder eine Wand kommt
  const s = side || 1;
  for (const k of AVOID_OFFSETS.slice(1)) {
    if (free(desired + s * k)) return { angle: desired + s * k, side: s };
    if (free(desired - s * k)) return { angle: desired - s * k, side: -s };
  }
  return { angle: desired + s * Math.PI, side: s }; // Sackgasse: zurück
}
