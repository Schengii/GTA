import { overpassHeight } from '../world/overpass';
import { footbridgeHeight } from '../world/footbridge';
import { tunnelFloorAt } from '../world/terrain';
import { BONN_EAST, bonnCover } from '../bonn/region';

/** Radius (m) um die Kamera, in dem unter Brückendecks kein Regen fällt; im Tunnel gilt die ganze Regenbox. */
export const BRIDGE_COVER_R = 16, TUNNEL_COVER_R = 1000;
/** Mindestabstand zwischen Kamera und Deck, ab dem die Kamera als „darunter“ gilt (m). */
const UNDER = 0.5;

/** Überdachung an der Kamera: `r` = Radius der trockenen Fläche, 0 = freier Himmel. */
export function rainCover(x: number, y: number, z: number): number {
  if (tunnelFloorAt(x, z) !== null) return TUNNEL_COVER_R;
  if (x < BONN_EAST) { const c = bonnCover(x, y, z); if (c) return c === 2 ? TUNNEL_COVER_R : BRIDGE_COVER_R; }
  const deck = Math.max(overpassHeight(x, z), footbridgeHeight(x, z));
  return deck > 0 && y < deck - UNDER ? BRIDGE_COVER_R : 0;
}
