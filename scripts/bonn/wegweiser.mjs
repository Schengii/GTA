/**
 * Wegweiser an ihren Standorten aus der Karte: in der Innenstadt rote Tafeln für Fußgänger zu den Sehenswürdigkeiten, sonst die weiß-roten Tafeln des
 * Radverkehrsnetzes NRW zu den Ortsteilen ringsum. Text je Mast: Art (`fuss`, `rad`), danach je Tafel Peilung (0–255, 0 = Süden), Ziel und Entfernung.
 */
const FUSS = [['Altes Rathaus', -9883, -377], ['Münster', -10110, -225], ['Beethoven-Haus', -9972, -562], ['Hauptbahnhof', -10200, -45], ['Universität', -9845, -215], ['Alter Zoll', -9508, -337], ['Bonn Information', -10215, -327], ['Oper', -9610, -600], ['Stadthaus', -10400, -570], ['Rheinufer', -9560, -640], ['Hofgarten', -9680, -80], ['Poppelsdorfer Schloss', -10670, 640], ['LandesMuseum', -10590, -60]];
export function wegweiser(D) {
  const orte = D.punkte.filter((p) => /^(suburb|village|town|quarter|neighbourhood)$/.test(p.t.place ?? '') && p.t.name).map((p) => [p.t.name, p.x, p.z, /suburb|town/.test(p.t.place) ? 1.35 : 1]), mitte = ['Bonn-Zentrum', -9950, -400, 3]; const out = [];
  for (const p of D.punkte) {
    if (p.t.tourism !== 'information' || p.t.information !== 'guidepost' || out.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 14)) continue; const city = p.x > -10500 && p.x < -9500 && p.z > -800 && p.z < 120, wald = /yes|only/.test(p.t.hiking ?? '') && p.t.bicycle !== 'yes'; if (wald && !city) continue;
    const peil = (x, z) => Math.round((Math.atan2(x - p.x, z - p.z) / (2 * Math.PI)) * 256) & 255, l = (city ? FUSS : [mitte, ...orte]).map(([n, x, z, g = 1]) => [n, peil(x, z), Math.hypot(x - p.x, z - p.z) * 1.22, g]).filter((q) => q[2] > (city ? 70 : 500) && q[2] < (city ? 1100 : 9000)).sort((a, b) => a[2] / a[3] - b[2] / b[3]);
    const wahl = []; for (const q of l) if (wahl.length < (city ? 4 : 3) && (city || !wahl.some((w) => Math.abs(((q[1] - w[1] + 384) % 256) - 128) < 26))) wahl.push(q); if (!wahl.length) continue; // Rad: verschiedene Richtungen
    out.push({ x: p.x, z: p.z, t: `${city ? 'fuss' : 'rad'}|${wahl.map(([n, a, d]) => `${a}:${n}:${city || d < 950 ? `${Math.max(50, Math.round(d / 50) * 50)} m` : (d / 1000).toFixed(1).replace('.', ',')}`).join('|')}` });
  }
  return out;
}
