/** Baut aus einer Kacheldatei alles, was das Spiel braucht (läuft im Hintergrund, `bonn.worker.ts`). */
import { CHUNK_SIZE } from '../world/dims';
import type { ChunkData } from '../world/city';
import { type BonnTile, type Deck, LineKind, readTile } from './format';
import { Drops, RN, buildGround, heightField, split } from './buildGround';
import { type FarHouse, buildHouses } from './buildHouses';
import { clearCourts, clearThings, sightParts } from './landmarks';
import { durchgaenge, zaunkoerper } from './gartenbau';
import { buildLight } from './buildLight';
import { brueckenkoerper, buildParts } from './buildParts';
import { buildThings, groundAt } from './buildThings';
import { buildSolids, type SolidData } from './solids';
import type { Geo } from './mesh';
import type { Mal } from './mal';
import { type ParkTeil, parkTeile } from './park';
import type { FassadenDaten, Tuer } from './fassaden';
import { beeteFrei, freizeitBauen, freizeitLeute, orteAnwenden, type OrteKachel, zapfplaetze } from './freizeit';
import { type HausTeil, hausteile } from './hausteile';
import type { BonnCut, BonnWasser } from './region';
import { tunnelSolids } from './tunnel';
import { SCHACHTE_ALLE, imSchacht } from './ubahn';

export interface BonnBuilt {
  cx: number; cz: number; geos: { ground: Geo; marks: Geo; walls: Geo; roofs: Geo; parts: Geo }; /** Einfache Fassung der Wahrzeichen dieser Kachel */ far: FarHouse[]; light: Uint8Array; h: Float32Array; raise: Uint8Array;
  decks: Deck[]; cuts: BonnCut[]; solids: SolidData; things: ChunkData; male: Mal[]; /** Teiche und Freibecken: Wasserspiegel und Umriss (m ab der Kachelecke); der Rhein liegt auf Meereshöhe */ wasser: BonnWasser[]; fassaden: FassadenDaten; /** Türen der Läden */ tueren: Tuer[]; /** Kleinteile der Rheinaue (`park.ts`) */ park: ParkTeil[]; /** Bausteine an den Häusern von Friesdorf (`hausteile.ts`) */ haus: HausTeil[];
}
/** Mauern, Zäune, Geländer, Hecken und Bordsteine der Karte enden an den Treppenschächten der U-Bahn, sonst lägen sie quer über den Stufen. */
function schachtFrei(t: BonnTile, ox: number, oz: number) {
  const arten: ReadonlySet<number> = new Set([LineKind.mauer, LineKind.zaun, LineKind.hecke, LineKind.gelaender, LineKind.bord]); if (!SCHACHTE_ALLE.some((a) => a.o[0] > ox - 60 && a.o[0] < ox + CHUNK_SIZE + 60 && a.o[1] > oz - 60 && a.o[1] < oz + CHUNK_SIZE + 60)) return; // die meisten Kacheln haben keinen
  t.lines = t.lines.flatMap((l) => {
    if (!arten.has(l.kind)) return [l]; const p = split(l.pts, 40), drin = p.map((_, i) => i % 2 === 0 && imSchacht(ox + p[i] / 100, oz + p[i + 1] / 100, 0.1) >= 0); if (!drin.some(Boolean)) return [l];
    const out: (typeof l)[] = []; let teil: number[] = []; for (let i = 0; i <= p.length; i += 2) if (i < p.length && !drin[i]) teil.push(Math.round(p[i]), Math.round(p[i + 1])); else { if (teil.length > 4) out.push({ ...l, pts: teil }); teil = []; } return out;
  });
}
/** `orte`: Zusätze der Kachel aus `orte.bin` (`freizeit.ts`). */
export function buildTile(bytes: Uint8Array, cx: number, cz: number, orte?: OrteKachel): BonnBuilt {
  const t = readTile(bytes), ox = cx * CHUNK_SIZE, oz = cz * CHUNK_SIZE; if (orte) orteAnwenden(t, orte); clearThings(t, ox, oz); if (t.cuts.length) schachtFrei(t, ox, oz); let frei: ReturnType<typeof freizeitBauen> = { solids: [], decks: [] };
  const f = heightField(t), g = buildGround(t, f, new Drops(t), ox, oz), cuts = t.cuts.map((c) => ({ ring: c.ring.map((v) => v / 100), line: c.line.map((v) => v / 100), art: c.art, dach: c.dach / 100, halb: c.halb / 100 })), Y = groundAt(f.h, g.raise, cuts), hs = buildHouses(t, ox, oz, Y, orte && ((teile) => { frei = freizeitBauen(orte, teile, Y, ox, oz); })), sights = sightParts(ox, oz, CHUNK_SIZE); const male: Mal[] = []; durchgaenge(t, hs.garten.luecken); t.lines.push(...hs.garten.lines); t.things.push(...hs.garten.things); clearCourts(g.raise, RN, ox, oz); if (orte) beeteFrei(orte, g.raise, RN);
  const park = parkTeile(t, ox, oz, CHUNK_SIZE, Y), haus = hausteile(t, ox, oz, CHUNK_SIZE, Y), things = buildThings(t, f.h, g.raise, cuts, cx, cz, male); const leute = orte ? [...park.leute, ...freizeitLeute(orte, Y, ox, oz)] : park.leute; if (leute.length) things.people = leute; if (orte) things.pumps = zapfplaetze(orte, ox, oz);
  return { cx, cz, geos: { ground: g.ground, marks: g.marks, walls: hs.walls, roofs: hs.roofs, parts: buildParts(t, Y, hs.posts, ox, oz) }, far: hs.far, light: buildLight(t), h: f.h, raise: g.raise, decks: [...t.decks, ...sights.decks, ...frei.decks], cuts, solids: buildSolids(t, ox, oz, [...sights.solids, ...park.solids, ...haus.solids, ...frei.solids, ...(t.cuts.some((c) => c.art) ? tunnelSolids(t, Y) : []), ...zaunkoerper(t, Y), ...brueckenkoerper(t, Y)]), things, male, wasser: t.water.filter((w) => w.y !== -150).map((w) => ({ y: w.y / 100, rings: w.rings.map((r) => r.map((v) => v / 100)) })), fassaden: hs.fassaden, tueren: hs.tueren, park: park.teile, haus: haus.teile };
}
/** Speicherblöcke, die beim Versand ans Hauptprogramm übergehen statt kopiert zu werden. */
export function transfers(b: BonnBuilt): ArrayBuffer[] {
  const out = new Set<ArrayBuffer>(); for (const g of [...Object.values(b.geos), ...b.far.flatMap((q) => [q.walls, q.roofs])]) { out.add(g.index.buffer as ArrayBuffer); for (const a of Object.values(g.attrs)) out.add(a.array.buffer as ArrayBuffer); }
  for (const a of [b.light, b.h, b.raise, b.solids.ring, b.solids.at, b.solids.y, b.solids.cell, b.solids.list, b.solids.traufe!, b.fassaden.waende, b.fassaden.teile]) out.add(a.buffer as ArrayBuffer); return [...out];
}
