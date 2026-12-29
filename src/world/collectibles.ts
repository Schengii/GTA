/**
 * Versteckte Päckchen (Sammelobjekte): 32 in der Stadt am Gehwegrand (dort immer erreichbar), 18 im Umland (Steg, Tunnel, Wüste, Hügel,
 * Strand). Gefundene stehen als Bitmaske in `ProgressData.pkgA` (0–24) und `pkgB` (25–49).
 */
export interface Collectible { id: number; x: number; z: number; y: number }

export const COLLECTIBLE_COUNT = 50;
/** Päckchen in Bonn (`bonn/pakete.ts`), eigene Zählung. */
export const BONN_COLLECTIBLES = 25;
/** Aufhebe-Abstand waagerecht und senkrecht (Meter). */
export const PICK_RADIUS = 2.2, PICK_HEIGHT = 2.5;

/**
 * Lage je Päckchen (x, z, Höhe): 32 in der Stadt, danach 18 im Umland. Fest eingetragen, nicht gewürfelt: Sonst wanderten sie mit jedem neuen
 * Straßenmöbel an andere Stellen, obwohl der Spielstand sie nach Nummer führt, und der Start erzeugte dafür ein Dutzend Stadtteile (0,6 s).
 * Der Test prüft, ob jede Stelle noch frei ist; liegt eine nach einem Umbau zu, hier etwas verschieben.
 */
const PLACES: readonly (readonly [number, number, number])[] = [
  [13.07, 311.4, 0.25], [311.4, 396.32, 0.25], [249.4, -212.42, 0.25], [249.4, -94.02, 0.25], [-397.7, 311.4, 0.25], [418.6, 151.94, 0.25],
  [187.4, -295.86, 0.25], [-232.28, 63.4, 0.25], [249.4, -414.4, 0.25], [129.78, -139.4, 0.25], [16.04, -370.6, 0.25], [373.4, -28.51, 0.25],
  [104.01, 46.6, 0.25], [480.6, 29.71, 0.25], [170.6, 408.6, 0.25], [63.4, 154.45, 0.25], [-263.4, -217.19, 0.25], [-109.01, -77.4, 0.25],
  [-148.4, 249.4, 0.25], [-173.98, 418.6, 0.25], [-263.4, -426.65, 0.25], [232.6, 150.02, 0.25], [63.4, -209.28, 0.25], [-335.21, 1.4, 0.25],
  [335.16, -263.4, 0.25], [259.97, 249.4, 0.25], [-60.6, -171.3, 0.25], [125.4, 272.34, 0.55], [-77.4, 391.15, 0.25], [-184.6, -295.64, 0.25],
  [471.29, -308.6, 0.25], [98.39, 480.6, 0.25], [980, 1151, 0.4], [58.5, -3851, 12.13], [1264.04, -604.27, 4.36], [1554.45, 24.71, 4.62],
  [-1527.77, 663.07, 26.54], [-879.45, 67.26, 4.51], [-1656.56, 1091.43, 11.65], [-2051.55, 24.34, 67.73], [-1691.81, -484.66, 14.81], [2053.79, -347.56, 5.52],
  [-1738.26, 172.41, 28.07], [312.13, -1981.02, 13.97], [1421.16, 327.86, 5.23], [1602.19, -1422.86, 11.86], [994.27, -507.67, 5.87], [283.34, -1386.78, 19.79],
  [39.11, -1290, 16.96], [1746.29, -601.68, 5.6],
];
const LIST: readonly Collectible[] = PLACES.map(([x, z, y], id) => ({ id, x, z, y }));
/** Alle Päckchen. */
export const collectibles = (): readonly Collectible[] => LIST;

/** Gefunden-Bits aus den zwei gespeicherten Zahlen (je 25 Bits, damit sie unter der Zahlengrenze des Spielstands bleiben). */
export const isFound = (a: number, b: number, id: number) => Math.floor((id < 25 ? a : b) / 2 ** (id % 25)) % 2 === 1;
/** Bit setzen; liefert die neuen Werte [a, b]. */
export function markFound(a: number, b: number, id: number): [number, number] {
  if (isFound(a, b, id)) return [a, b];
  return id < 25 ? [a + 2 ** id, b] : [a, b + 2 ** (id - 25)];
}
export function foundCount(a: number, b: number): number {
  let n = 0;
  for (let id = 0; id < COLLECTIBLE_COUNT; id++) if (isFound(a, b, id)) n++;
  return n;
}

/** Belohnung je Fund und Bonus je Zehnerstufe (10, 20, … 50 gefunden). */
export const PKG_REWARD = 100, PKG_STAGE_BONUS = 1000, PKG_XP = 15, PKG_STAGE_XP = 100;
export function pickupReward(countAfter: number): { money: number; xp: number; stage: boolean } {
  const stage = countAfter > 0 && countAfter % 10 === 0;
  return { money: PKG_REWARD + (stage ? PKG_STAGE_BONUS * (countAfter / 10) : 0), xp: PKG_XP + (stage ? PKG_STAGE_XP : 0), stage };
}

/** Päckchen in Reichweite von (x, y, z), das noch nicht gefunden ist, sonst null. */
export function collectibleAt(x: number, y: number, z: number, a: number, b: number): Collectible | null {
  for (const c of collectibles()) {
    if (Math.abs(c.x - x) > PICK_RADIUS || Math.abs(c.z - z) > PICK_RADIUS) continue;
    if (Math.hypot(c.x - x, c.z - z) <= PICK_RADIUS && Math.abs(c.y - y) <= PICK_HEIGHT && !isFound(a, b, c.id)) return c;
  }
  return null;
}
