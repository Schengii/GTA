import { beforeAll, describe, expect, it } from 'vitest';
import { tafeln } from './zeichen';
import { kenntTafel } from '../render/tafelArt';
import { BODEN } from './bodenzeichen';
import { buildTile } from './build';
import { FREIZEIT, leer, ort, orteAnwenden, type OrteKachel, readOrte } from './freizeit';
import { type BonnTile, LineKind, LOW, readTile, ThingKind } from './format';
import { setBonnBase } from './region';
import { STRASSENBILD } from './strassenbild';
import { bonnDatei } from './testdaten';

let orte: Map<string, OrteKachel>; beforeAll(() => { setBonnBase(bonnDatei('basis')); orte = readOrte(bonnDatei('orte')); });
const drin = (r: readonly number[], x: number, z: number) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on; };
const belag = (t: BonnTile, x: number, z: number) => t.areas.find((a) => a.rings.reduce((on, r) => on !== drin(r, x, z), false))?.kind ?? -1;
const NAMEN = new Set<string>(STRASSENBILD.map((s) => s.name)), name = (o: { n: number }) => FREIZEIT[o.n].name as string;
/** Autobahnkacheln und Stadtkacheln quer durch Bonn, jede zwölfte mit Straßenausstattung. */
const probe = () => [...orte].filter(([, k]) => k.lines.some((l) => l.kind === LineKind.schutzplanke) || k.orte.some((o) => NAMEN.has(name(o)))).filter((_, i) => i % 12 === 0);

describe('Bonn: Straßenausstattung', () => {
  it('Planken, Leitpfosten und Schilder stehen neben der Fahrbahn, nie darauf', () => {
    let planken = 0, rest = 0; const falsch: string[] = [];
    for (const [key, k] of probe()) {
      const t = readTile(bonnDatei(key));
      for (const l of k.lines) if (l.kind === LineKind.schutzplanke) for (let i = 2; i + 3 < l.pts.length; i += 2) { planken++; if (LOW.has(belag(t, l.pts[i], l.pts[i + 1]))) falsch.push(`${key} Planke ${l.pts[i]} ${l.pts[i + 1]}`); }
      for (const o of k.orte) if (name(o) === 'Leitpfosten-Bonn' || name(o) === 'Kreiselbeet') { rest++; if (LOW.has(belag(t, o.x, o.z))) falsch.push(`${key} ${name(o)}`); }
      for (const o of k.things) if (o.kind === ThingKind.zeichen && o.n !== 1) { rest++; if (LOW.has(belag(t, o.x, o.z))) falsch.push(`${key} ${o.text}`); }
    }
    expect(planken).toBeGreaterThan(300); expect(rest).toBeGreaterThan(40); expect(falsch.length / planken, falsch.slice(0, 5).join('; ')).toBeLessThan(0.01);
  });
  it('Tore und Schranken lassen auf Straßen eine Fahrspur frei; geschlossen ist nur der Schlagbaum abseits der Straßen', () => {
    let n = 0; for (const [key, k] of orte) for (const o of k.orte) {
      const f = name(o); if (f === 'Schranke-offen') { n++; expect(o.l, key).toBeGreaterThanOrEqual(20); }
      if (f === 'Schlagbaum') { const t = readTile(bonnDatei(key)); for (const l of t.lines) if (l.kind === LineKind.achse && l.b < 7) for (let i = 0; i < l.pts.length; i += 2) expect(Math.hypot(l.pts[i] - o.x, l.pts[i + 1] - o.z), key).toBeGreaterThan(100); }
    } expect(n).toBeGreaterThan(200);
  });
  it('Grünpfeile hängen an einer Ampel, jede Tafel hat Bild und Maß, jedes Leitfeld eine Form', () => {
    let gruen = 0; for (const [key, k] of orte) { let t: BonnTile | null = null; for (const o of k.things) {
      if (o.kind === ThingKind.bodenzeichen) expect(BODEN[o.n], String(o.n)).toBeDefined(); if (o.kind !== ThingKind.zeichen) continue; const art = o.text!.split(':')[0]; expect(kenntTafel(art), art).toBe(true);
      if (art === 'gruenpfeil') { gruen++; t ??= readTile(bonnDatei(key)); expect(t.things.some((a) => a.kind === ThingKind.ampel && Math.hypot(a.x - o.x, a.z - o.z) < 3 && a.ry === o.ry), key).toBe(true); }
    } } expect(gruen).toBeGreaterThanOrEqual(25);
  });
  it('ein herausnehmbarer Pfosten ersetzt den gewöhnlichen, die Planke ihren Zaun aus der Karte', () => {
    const k = leer(), t = { lines: [{ kind: LineKind.zaun, a: 100, b: 0, name: '', pts: [0, 0, 900, 0] }, { kind: LineKind.zaun, a: 100, b: 0, name: '', pts: [0, 500, 900, 500] }], houses: [], things: [{ kind: ThingKind.poller, x: 500, z: 500, ry: 0, n: 0 }, { kind: ThingKind.poller, x: 700, z: 500, ry: 0, n: 0 }] } as unknown as BonnTile; k.orte.push(ort('Sperrpfosten', 5, 5, 0)); k.lines.push({ kind: LineKind.schutzplanke, a: 75, b: 1, name: '', pts: [0, 2, 900, 1] }); orteAnwenden(t, k); expect(t.lines.map((l) => l.kind)).toEqual([LineKind.zaun, LineKind.schutzplanke]); expect(t.things.map((o) => o.x)).toEqual([700]);
  });
  it('dieselbe Tafel hängt nie zweimal am Mast', () => { expect(tafeln('roundabout|yield|yield').tafeln.map((t) => t.art)).toEqual(['roundabout', 'yield']); });
  it('eine Planke hält auf und wird gezeichnet', () => {
    const [key, k] = [...orte].find(([, q]) => q.lines.some((l) => l.kind === LineKind.schutzplanke))!, [cx, cz] = key.split('_').map(Number), mit = buildTile(bonnDatei(key), cx, cz, k), ohne = buildTile(bonnDatei(key), cx, cz, { ...k, lines: k.lines.filter((l) => l.kind !== LineKind.schutzplanke) });
    expect(mit.solids.at.length).toBeGreaterThan(ohne.solids.at.length); expect(mit.geos.parts.index.length).toBeGreaterThan(ohne.geos.parts.index.length);
  });
});
