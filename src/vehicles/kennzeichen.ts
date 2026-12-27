/** So viel liegt auf der Nummer (`Vehicle.tag`) eines in Bonn zugelassenen Wagens. */
export const BONN_TAG = 2 ** 30;

/** Acht Zeichen: Ortskürzel, Strich, Buchstaben, drei bis vier Ziffern (Behörden ohne Buchstaben). In Bonn BN, die Polizei dort mit dem Landeskürzel. */
export function plateText(tag: number, style?: string): string {
  const L = 'ABCDEFGHJKLMNPRSTUVWXYZ', n = L.length, d = String(100 + (tag * 7919) % 900), amt = style === 'police' || style === 'fire' || style === 'ambulance';
  if (tag >= BONN_TAG) return (style === 'police' ? `NRW5-${d}` : amt ? `BN-2${d}` : `BN-${L[tag % n]} ${d}`).padEnd(8);
  if (amt) return `S-${1 + tag % 9} ${d} `.slice(0, 8).padEnd(8);
  return `S-${L[tag % n]}${L[Math.floor(tag / n) % n]} ${d}`.slice(0, 8);
}
