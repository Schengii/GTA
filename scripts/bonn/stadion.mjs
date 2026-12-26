/** Sportpark Nord nach der Sanierung: Laufbahn und Anlagen aus blauem Kunststoff, die Halbmonde hinter den Toren hellgrau (die Karte kennt nur „tartan“). Liefert Berichtigungen wie `korrektur.mjs`. */
const MITTE = [-11130, -1868], WEIT = 118, TOR = [-1922.4, -1815.8]; // Spielfeld in z
/** Teil eines Umrisses mit z auf der Seite `s` von `grenze`. */
function halb(r, grenze, s) { const o = []; r.forEach(([x, z], i) => { const [a, b] = r[(i + 1) % r.length], p = (z - grenze) * s, q = (b - grenze) * s; if (p >= 0) o.push([x, z]); if (p > 0 !== q > 0 && p !== q) { const t = p / (p - q); o.push([x + (a - x) * t, z + (b - z) * t]); } }); return o; }
export function stadionBoden(D) {
  const nah = (r) => r.every(([x, z]) => Math.hypot(x - MITTE[0], z - MITTE[1]) < WEIT), bahn = [...D.flaechen.filter((f) => f.t.leisure === 'track').map((f) => ({ id: f.id, aussen: f.aussen, innen: f.innen })), ...D.wege.filter((w) => w.zu && w.t.leisure === 'track').map((w) => ({ id: w.id, aussen: [w.p], innen: [] }))].filter((f) => f.aussen.every(nah)), rund = bahn.find((f) => f.innen.length);
  return [...bahn.map((f) => ({ id: f.id, t: { belag: 'tartanblau' }, r: [...f.aussen, ...f.innen] })), ...(rund ? [halb(rund.innen[0], TOR[0], -1), halb(rund.innen[0], TOR[1], 1)].map((r, i) => ({ id: -4900 - i, t: { belag: 'tartangrau' }, r: [r] })) : [])];
}
