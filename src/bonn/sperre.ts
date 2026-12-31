/** Straßensperre der Polizei in Bonn: quer auf der echten Straße, zwei Streifen versetzt, davor Leitkegel, Schranke und Nagelband. */
import type { SperrOrt, Sperre } from '../npc/ortsKraefte';
import { decorGroup, putBake, putBarrier, putCone, putSign, type DecorBox, type PutBox, type PutLabel } from '../npc/roadblockDecor';
import type { Label } from '../render/labels';
import { Way, WayFlag } from './mapFormat';
import { bonnHeight, bonnTown, inBonn } from './region';

/** Stelle `voraus` m vor dem Spieler auf der Straße, die er entlangfährt; null abseits der Straßen, auf Brücken und in Tunneln. */
export function sperrOrt(px: number, pz: number, vx: number, vz: number, voraus: number): SperrOrt | null {
  const g = bonnTown.map?.drive, v = Math.hypot(vx, vz); if (!g || v < 6 || !inBonn(px, pz)) return null;
  const ux = vx / v, uz = vz / v, ok = (w: { cls: number; flags: number }) => w.cls >= Way.bundes && w.cls <= Way.spiel && !(w.flags & (WayFlag.tunnel | WayFlag.bruecke));
  if (!g.snap(px, pz, 14)) return null; const s = g.snap(px + ux * voraus, pz + uz * voraus, 45, ok); if (!s) return null;
  const weg = g.route({ x: px, z: pz }, s, Math.atan2(ux, uz)); if (weg.length < 2) return null;
  let l = 0, i = weg.length - 1; for (let k = 1; k < weg.length; k++) l += Math.hypot(weg[k].x - weg[k - 1].x, weg[k].z - weg[k - 1].z);
  if (l > voraus * 1.5 || l < voraus * 0.6) return null; // er käme anders oder gar nicht dort vorbei
  while (i > 0 && Math.hypot(weg[i].x - s.x, weg[i].z - s.z) < 2) i--;
  const dx = s.x - weg[i].x, dz = s.z - weg[i].z, d = Math.hypot(dx, dz); if (d < 1) return null;
  return { x: s.x, z: s.z, dx: dx / d, dz: dz / d, breite: Math.max(5, Math.min(14, bonnTown.map!.data.ways[g.edges[s.edge].way].w / 10)) };
}

/** Teile in Straßenkoordinaten: x nach links quer zur Fahrt, z in Fahrtrichtung. Eine Spur bleibt als enge Durchfahrt frei. */
export function sperrTeile(breite: number, seite: 1 | -1, boden: (x: number, z: number) => number = () => 0): { boxes: DecorBox[]; labels: Label[] } {
  const boxes: DecorBox[] = [], labels: Label[] = [], h = breite / 2;
  const B: PutBox = (along, across, y, len, thick, hh, color, glow = false, shape, fine) => { boxes.push({ x: across, y: boden(across, along) + y, z: along, w: len, h: hh, d: thick, color, glow, shape, fine, ...((shape === 'bake' || fine) && { ry: 0 }) }); };
  const L: PutLabel = (along, across, y, w, hh, style, text, back) => { labels.push({ x: across, y: boden(across, along) + y, z: along, ry: Math.PI + (back ? Math.PI : 0), w, h: hh, text, style }); };
  putBarrier(B, L, -3.4, seite * h * 0.5, Math.min(3.2, h)); // Schranke vor der gesperrten Hälfte
  for (let k = 0; k < 6; k++) { const q = h - 0.35 - k * (h * 0.13); (k % 2 ? putCone : putBake)(B, -6 - k * 3.2, seite * q); } // Trichter führt in die freie Spur
  for (const a of [-3.4, 0.5, 4]) putCone(B, a, seite * 0.25);
  putSign(B, L, -4.4, seite * (h + 0.7), 2.2, 0.8, 'police', 'STOPP');
  for (const q of breite > 9 ? [-3.375, 3.375] : [0]) B(-12, q, 0, 6.75, 0.5, 0.07, 0x22252a, false, undefined, 'Nagelsperre');
  return { boxes, labels };
}
/** Fertige Sperre mit Wagen und Posten. */
export function sperre(s: SperrOrt): Sperre {
  const seite: 1 | -1 = Math.random() < 0.5 ? 1 : -1, kurs = Math.atan2(s.dx, s.dz), h = s.breite / 2, cos = Math.cos(kurs), sin = Math.sin(kurs);
  const welt = (x: number, z: number) => ({ x: s.x + x * cos + z * sin, z: s.z - x * sin + z * cos }), hoehe = (x: number, z: number) => { const p = welt(x, z); return bonnHeight(p.x, p.z); };
  const teile = sperrTeile(s.breite, seite, hoehe), decor = decorGroup(teile); decor.position.set(s.x, 0, s.z); decor.rotation.y = kurs;
  const wagen = [{ ...welt(seite * h * 0.55, 0), heading: kurs + seite * 1.15 }]; if (s.breite > 6) wagen.push({ ...welt(-seite * h * 0.45, 6.5), heading: kurs - seite * 1.15 }); // versetzt: durch die Lücke kommt man nur langsam
  return { decor, wagen, posten: [welt(seite * (h - 0.4), 4.5), welt(seite * 0.4, 5.2)], hindernisse: teile.boxes.filter((b) => b.h > 0.3 && b.y - hoehe(b.x, b.z) < 1.2).map((b) => ({ ...welt(b.x, b.z), r: Math.min(1, Math.max(b.w, b.d) / 2) })) };
}
