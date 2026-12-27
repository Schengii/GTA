/**
 * Fußgängerunterführungen: macht aus `src/bonn/unterwege.ts` überdeckte Einschnitte für den Kachelbau (`gaenge`).
 * `node scripts/bonn/unterwege.mjs` schreibt die berechneten Treppen nach `scripts/blender/bonn/unterwege.json` für `scripts/blender/bonn_unterwege.py`.
 */
import fs from 'node:fs';
import { GANGFARBEN, TREPPEN, WEGE } from '../../src/bonn/unterwege.ts';
import * as F from './flaechen.mjs';

/** Streifen je Gang (Achsen und Stummel zu den Treppen) zu einem Umriss vereinigen; an jeder Treppe bleibt die Seite offen. */
export const gaenge = WEGE.flatMap((w, i) => {
  const [ox, oz] = w.achsen[0].p[0], pfad = (p) => F.path(p, ox, oz), treppen = TREPPEN.filter((t) => t.weg === i), quer = (t, s, v) => [t.o[0] + t.u[0] * s - t.u[1] * v, t.o[1] + t.u[1] * s + t.u[0] * v];
  const achsen = w.achsen.flatMap((a) => { const b = a.w ?? w.w; return F.offset([pfad(a.p.map(([x, z]) => [x, z]))], b / 2, 'miter', 'butt'); });
  const stummel = treppen.map((t) => { const l = Math.hypot(t.zu[0] - t.o[0], t.zu[1] - t.o[1]) + Math.min(1, w.w / 3), [a, b] = t.innen; return pfad([quer(t, t.ende, a), quer(t, l, a), quer(t, l, b), quer(t, t.ende, b)]); });
  const ecken = w.achsen.flatMap((a) => a.p.filter(([x, z], i) => (i && i < a.p.length - 1) || w.achsen.some((b) => b !== a && b.p.some((q) => q[0] === x && q[1] === z))).map(([x, z]) => pfad(Array.from({ length: 12 }, (_, k) => [x + Math.cos(k * Math.PI / 6) * (a.w ?? w.w) / 2, z + Math.sin(k * Math.PI / 6) * (a.w ?? w.w) / 2]))));
  const alle = F.union([...achsen.map((r) => [r]), ...stummel.map((r) => [r]), ...ecken.map((r) => [r])].flatMap((r) => F.evenOdd(r)));
  const line = []; for (const a of w.achsen) { if (line.length) line.push([0, -999, 0]); line.push(...a.p.map(([x, z, y]) => [x, y, z])); }
  for (const t of treppen) line.push([0, -999, 0], ...[t.ende, Math.hypot(t.zu[0] - t.o[0], t.zu[1] - t.o[1])].map((s) => { const [x, z] = quer(t, s, 0); return [x, t.y - t.t, z]; }));
  const tore = treppen.map((t) => [...quer(t, t.ende, t.innen[0]), ...quer(t, t.ende, t.innen[1])]); if (w.tor) { const { p: [x, z], u, w: b } = w.tor; tore.push([x + u[1] * b / 2, z - u[0] * b / 2, x - u[1] * b / 2, z + u[0] * b / 2]); }
  return F.groups(alle).map((g) => { if (g.length > 1 && g.slice(1).some((r) => Math.abs(F.area(r)) > 0.5)) throw new Error(`${w.name}: Der Gang umschließt eine Fläche`); return { art: 2, name: w.name, dach: w.h, halb: 97 + Math.min(w.farbe, GANGFARBEN.length - 1) / 100, tief: true, streifen: [], tore, ring: g[0].map((q) => [q.X / 100 + ox, q.Y / 100 + oz]), line, weg: { highway: 'footway', surface: 'paving_stones' } }; });
});
if (process.argv[1]?.endsWith('unterwege.mjs')) {
  const aus = new URL('../blender/bonn/unterwege.json', import.meta.url); fs.writeFileSync(aus, JSON.stringify(TREPPEN.map(({ model, name, art, o, u, y, t, l, ende, innen, laufe, podest, zeichen, weg }) => ({ model, name, art, o, u, y, t, l, ende, innen, laufe, podest, zeichen, h: WEGE[weg].h, farbe: WEGE[weg].farbe })), null, 0).replace(/},{/g, '},\n{') + '\n'); console.log(`${TREPPEN.length} Treppen, ${gaenge.length} Gänge: ${gaenge.map((g) => `${g.name} ${Math.abs(F.area(g.ring.map(([x, z]) => ({ X: x * 100, Y: z * 100 })))).toFixed(0)} m²`).join(', ')}`);
}
