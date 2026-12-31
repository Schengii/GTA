/**
 * Hafen südlich der Stadt (rein, im Start-Bundle): Lage der Kais, Hafenbecken und Klappbrücke samt Boden, Wasser und Hindernissen.
 * Nordkai mit Hallen und Umschlagbahnhof, südlich davon das Becken und die Containerinsel; dazwischen trägt eine zweiflügelige
 * Klappbrücke die Hafenstraße. Sichtbares Bauwerk: `harborScene.ts` (nachgeladen), Türen, Schilder und Parkplätze: `harbor.ts`,
 * Betrieb (Schiffe, Brücke, Kräne): `harborLife.ts`. Importiert nichts, damit `terrain.ts` es nutzen kann.
 */
export interface Rect { x0: number; x1: number; z0: number; z1: number }

/** Oberkante der Kais (Meeresspiegel −1,5). */
export const QUAY_Y = 0.2;
export const NORTH_QUAY: Rect = { x0: 96, x1: 404, z0: 812, z1: 916 };
export const ISLAND: Rect = { x0: 130, x1: 396, z0: 976, z1: 1032 };
/** Gesamte Anlage mit Becken und Liegeplatz (für Räumen, Karte, Ortsnamen). */
export const HARBOR: Rect = { x0: 84, x1: 416, z0: 806, z1: 1060 };
export const HARBOR_CENTER = { x: 250, z: 924 };

/** Klappbrücke in Nord-Süd-Richtung: Straßenmitte, halbe Fahrbahnbreite, Deckhöhe, Rampen, Drehlager der beiden Klappen. */
export const BRIDGE = { x: 234.5, half: 5, deck: 1.6, r0: 896, h0: 932, h1: 960, r1: 996 } as const;
/** Länge einer Klappe und größter Öffnungswinkel (rad). */
export const LEAF = (BRIDGE.h1 - BRIDGE.h0) / 2, LEAF_MAX = 1.18;
/** Bis zu diesem Winkel kann man die Klappe noch hinauffahren (Sprung über den Spalt), darüber ist sie eine Wand. */
export const LEAF_WALL = 0.62;

/** Zustand der Brücke: Klappenwinkel (rad) und ob die Schranken für Fahrzeuge geschlossen sind. */
export const harborBridge = { angle: 0, shut: false };

/** Festgemachter Frachter am Südkai: Rumpfmitte, halbe Länge (x) und halbe Breite. */
export const FREIGHTER = { x: 262, z: 1044.5, hl: 59, hb: 9 } as const;

const inRect = (r: Rect, x: number, z: number, m = 0) => x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m;
export const rectDist = (r: Rect, x: number, z: number) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const harborDist = (x: number, z: number) => rectDist(HARBOR, x, z);

/** Treppen ins Wasser (Ausstieg für Schwimmer): Mitte, Breite entlang der Kante, Länge; `s` = Richtung zum Wasser in z. */
export const HARBOR_STEPS = [{ x: 330, z: 916, s: 1 }, { x: 150, z: 976, s: -1 }, { x: 372, z: 976, s: -1 }, { x: 386, z: 1032, s: 1 }] as const;
export const STEP_W = 3, STEP_L = 4.2;
const STEP_FALL = 2.4;

/** Höhe der Fahrbahn auf der festen Brücke und ihren Rampen (ohne Klappenstellung). */
export function bridgeProfile(z: number): number {
  const k = z < BRIDGE.h0 ? smooth(BRIDGE.r0, BRIDGE.h0 - 4, z) : z > BRIDGE.h1 ? 1 - smooth(BRIDGE.h1 + 4, BRIDGE.r1, z) : 1;
  return lerp(QUAY_Y, BRIDGE.deck, k);
}
/** Klappe an (x, z): Abstand `s` vom Drehlager, Höhe der Fahrbahn und Steigung bergauf in +z (Nordklappe) bzw. −z; null = daneben oder im Spalt. */
export function leafAt(x: number, z: number, angle = harborBridge.angle): { y: number; s: number; dir: 1 | -1 } | null {
  if (Math.abs(x - BRIDGE.x) > BRIDGE.half || z < BRIDGE.h0 || z > BRIDGE.h1) return null;
  const north = z < (BRIDGE.h0 + BRIDGE.h1) / 2, s = north ? z - BRIDGE.h0 : BRIDGE.h1 - z;
  return s <= LEAF * Math.cos(angle) + 1e-6 ? { y: BRIDGE.deck + s * Math.tan(angle), s, dir: north ? 1 : -1 } : null;
}
/** Tragende Fläche des Hafens (Kai, Rampe, Brücke, Klappe, Treppe) oder null. */
export function harborDeckAt(x: number, z: number): number | null {
  if (x < NORTH_QUAY.x0 || x > NORTH_QUAY.x1 || z < NORTH_QUAY.z0 || z > ISLAND.z1 + STEP_L) return null;
  if (Math.abs(x - BRIDGE.x) <= BRIDGE.half && z >= BRIDGE.r0 && z <= BRIDGE.r1) return z > BRIDGE.h0 && z < BRIDGE.h1 ? leafAt(x, z)?.y ?? null : bridgeProfile(z);
  for (const s of HARBOR_STEPS) {
    const d = (z - s.z) * s.s;
    if (Math.abs(x - s.x) <= STEP_W / 2 && d > 0 && d < STEP_L) return QUAY_Y - (d / STEP_L) * STEP_FALL;
  }
  return inRect(NORTH_QUAY, x, z) || inRect(ISLAND, x, z) ? QUAY_Y : null;
}

/** Feste Körper im Wasser: Kais, Widerlager der Brücke, Rumpf des Frachters. */
const SOLID: readonly Rect[] = [
  NORTH_QUAY, ISLAND,
  { x0: BRIDGE.x - 6, x1: BRIDGE.x + 6, z0: NORTH_QUAY.z1, z1: BRIDGE.h0 }, { x0: BRIDGE.x - 6, x1: BRIDGE.x + 6, z0: BRIDGE.h1, z1: ISLAND.z0 },
  { x0: 240.6, x1: 246.6, z0: 922, z1: 929.4 }, // Pfeiler des Wärterhauses
  { x0: 260, x1: 320, z0: 916, z1: 922 }, // festgemachte Kutter
  { x0: FREIGHTER.x - FREIGHTER.hl, x1: FREIGHTER.x + FREIGHTER.hl, z0: FREIGHTER.z - FREIGHTER.hb, z1: FREIGHTER.z + FREIGHTER.hb },
];
/** Versperrt hier ein Kai, Widerlager oder Schiffsrumpf einem Boot den Weg? */
export const harborSolid = (x: number, z: number) => x > NORTH_QUAY.x0 - 1 && x < NORTH_QUAY.x1 + 1 && z > NORTH_QUAY.z0 && z < 1054 && SOLID.some((r) => inRect(r, x, z));

/** Steil stehende Klappe als Wand vor dem Drehlager (für Fahrzeuge und Fußgänger auf der Brücke), sonst null. */
export function leafPush(x: number, z: number, y: number, r: number): { x: number; z: number } | null {
  if (harborBridge.angle < LEAF_WALL || Math.abs(x - BRIDGE.x) > BRIDGE.half + r || y < 0.4 || y > BRIDGE.deck + 1.4) return null;
  if (z > BRIDGE.h0 - r && z < BRIDGE.h0 + 2.5) return { x: 0, z: BRIDGE.h0 - r - z };
  if (z < BRIDGE.h1 + r && z > BRIDGE.h1 - 2.5) return { x: 0, z: BRIDGE.h1 + r - z };
  return null;
}
/** Schwimmer und Versunkenes aus den Kaimauern schieben (nur unterhalb der Kaikante; Treppen bleiben frei). */
export function harborPush(x: number, z: number, y: number, r: number): { x: number; z: number } | null {
  if (y > -0.7 || x < NORTH_QUAY.x0 - r || x > NORTH_QUAY.x1 + r || z < 880 || z > 1054 + r) return null;
  if (HARBOR_STEPS.some((s) => Math.abs(x - s.x) < STEP_W / 2 && (z - s.z) * s.s > -0.6 && (z - s.z) * s.s < STEP_L + r)) return null;
  for (const b of SOLID) {
    if (!inRect(b, x, z, r)) continue;
    const out = [x - (b.x0 - r), b.x1 + r - x, z - (b.z0 - r), b.z1 + r - z]; // Eindringtiefe je Seite: West, Ost, Nord, Süd
    if (b === NORTH_QUAY) out[2] = Infinity; // nach Norden liegt Land
    const k = out.indexOf(Math.min(...out));
    return { x: k === 0 ? -out[0] : k === 1 ? out[1] : 0, z: k === 2 ? -out[2] : k === 3 ? out[3] : 0 };
  }
  return null;
}

/** Ausgebaggertes Gebiet und Tiefe. */
const DREDGE: Rect = { x0: 66, x1: 434, z0: 922, z1: 1070 };
const DEPTH = -7.2;
/** Gelände im Hafen: Land bis knapp unter die Kaikante angehoben, Becken und Liegeplatz ausgebaggert. */
export function harborGround(x: number, z: number, h: number): number {
  if (x < 30 || x > 470 || z < 790 || z > 1110) return h;
  const land = 1 - smooth(884, 906, z);
  if (land > 0) {
    const d = rectDist(NORTH_QUAY, x, z);
    h = lerp(h, d === 0 ? QUAY_Y - 0.3 : QUAY_Y - 0.1, land * (1 - smooth(1, 13, d)));
  }
  const k = 1 - smooth(0, 26, rectDist(DREDGE, x, z));
  return k > 0 ? Math.min(h, lerp(h, DEPTH, k)) : h;
}
