/** Rechnen mit Flächen (Clipper, ganze Zentimeter). Eine Fläche ist eine Liste von Ringen [{ X, Y }, …], Außenringe und Löcher gegenläufig. */
import C from 'clipper-lib';

export const cm = (v) => Math.round(v * 100);
/** Ring [[x, z], …] in Metern → Clipper-Ring relativ zum Ursprung (ox, oz). */
export const path = (r, ox = 0, oz = 0) => r.map(([x, z]) => ({ X: cm(x - ox), Y: cm(z - oz) }));
const run = (type, a, b, fa = C.PolyFillType.pftNonZero, fb = C.PolyFillType.pftNonZero) => {
  const c = new C.Clipper(); c.StrictlySimple = true; if (a.length) c.AddPaths(a, C.PolyType.ptSubject, true); if (b?.length) c.AddPaths(b, C.PolyType.ptClip, true);
  const o = new C.Paths(); c.Execute(type, o, fa, fb); return o;
};
export const union = (a, b = []) => run(C.ClipType.ctUnion, a, b);
/** Vieleck mit Löchern (Ringe in beliebiger Richtung) in Clipper-Richtung bringen. */
export const evenOdd = (rings) => run(C.ClipType.ctUnion, rings, [], C.PolyFillType.pftEvenOdd);
export const minus = (a, b) => (!a.length || !b.length ? a : run(C.ClipType.ctDifference, a, b));
export const cut = (a, b) => (!a.length || !b.length ? [] : run(C.ClipType.ctIntersection, a, b));
export function offset(a, d, join = 'round', end = 'poly') {
  if (!a.length) return [];
  const o = new C.ClipperOffset(2, 2.5), out = new C.Paths();
  o.AddPaths(a, { round: C.JoinType.jtRound, miter: C.JoinType.jtMiter, square: C.JoinType.jtSquare }[join], { poly: C.EndType.etClosedPolygon, round: C.EndType.etOpenRound, butt: C.EndType.etOpenButt }[end]);
  o.Execute(out, d * 100); return out;
}
/** Kleine Zacken und Splitter entfernen. */
export const clean = (a, d = 3) => C.Clipper.CleanPolygons(a, d).filter((r) => r.length > 2);
export const area = (r) => C.Clipper.Area(r) / 1e4;
/** Außenringe mit ihren Löchern gruppieren (für die Dreieckszerlegung). */
export function groups(a) {
  const t = new C.PolyTree(), c = new C.Clipper(); c.StrictlySimple = true; if (!a.length) return [];
  c.AddPaths(a, C.PolyType.ptSubject, true); c.Execute(C.ClipType.ctUnion, t, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  const out = [], walk = (n) => { for (const q of n.Childs()) { if (!q.IsHole()) out.push([q.Contour(), ...q.Childs().map((h) => h.Contour())]); walk(q); } };
  walk(t); return out;
}
/** Offene Linien auf ein Gebiet zuschneiden. */
export function cutLines(lines, clip) {
  const c = new C.Clipper(), t = new C.PolyTree(); if (!lines.length || !clip.length) return [];
  c.AddPaths(lines, C.PolyType.ptSubject, false); c.AddPaths(clip, C.PolyType.ptClip, true);
  c.Execute(C.ClipType.ctIntersection, t, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero); return C.Clipper.OpenPathsFromPolyTree(t);
}
/** Offene Linien außerhalb eines Gebiets. */
export function minusLines(lines, clip) {
  if (!lines.length || !clip.length) return lines; const c = new C.Clipper(), t = new C.PolyTree();
  c.AddPaths(lines, C.PolyType.ptSubject, false); c.AddPaths(clip, C.PolyType.ptClip, true);
  c.Execute(C.ClipType.ctDifference, t, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero); return C.Clipper.OpenPathsFromPolyTree(t);
}
export const rect = (x0, z0, x1, z1) => [[{ X: x0, Y: z0 }, { X: x1, Y: z0 }, { X: x1, Y: z1 }, { X: x0, Y: z1 }]];
