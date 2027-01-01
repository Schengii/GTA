import { beforeAll, describe, expect, it } from 'vitest';
import { StoryRunner, applies, cellPos, type Cmd, type GangMember, type Line, type StoryCtx } from '../gameplay/story';
import { carGap } from '../gameplay/storyActors';
import { VEHICLE_SPECS, type Vehicle } from '../vehicles/vehicle';
import { CHUNK_SIZE } from '../world/dims';
import { fluchtziel, startplatz, verfolger } from './auftrag';
import { BONN_KAPITEL, KAPITEL_MELDUNG } from './bonnKapitel';
import { buildTile, type BonnBuilt } from './build';
import { bonnHeight, bonnSurface, bonnTown, setBonnBase, setBonnGround } from './region';
import { strassenmeter } from './rennen';
import { solidPush } from './solids';
import { bonnDatei } from './testdaten';
import { BonnTown, bonnDrive, bonnSpawn, bonnSpot } from './town';

const kacheln = new Map<string, BonnBuilt>();
const kachel = (cx: number, cz: number) => { const k = `${cx}_${cz}`; let b = kacheln.get(k); if (!b) { b = buildTile(bonnDatei(k), cx, cz); setBonnGround(cx, cz, { h: b.h, raise: b.raise, cuts: b.cuts }); kacheln.set(k, b); } return b; };
const um = (x: number, z: number, r: number) => { const l = new Set<BonnBuilt>(); for (const i of [-r, r]) for (const j of [-r, r]) l.add(kachel(Math.floor((x + i) / CHUNK_SIZE), Math.floor((z + j) / CHUNK_SIZE))); return [...l]; };
/** Steht an dieser Stelle ein Haus, eine Mauer, ein Mast oder ein Baum? */
const belegt = (x: number, z: number, r: number) => um(x, z, r + 2).some((t) => !!solidPush(t.solids, x, z, r, bonnHeight(x, z)) || t.things.colliders.some((c) => c.r > 0 && Math.hypot(c.x - x, c.z - z) < c.r + r));
let town: BonnTown;
beforeAll(() => { setBonnBase(bonnDatei('basis')); town = new BonnTown(bonnDatei('karte')); Object.assign(bonnTown, { map: town, drive: bonnDrive, spawn: bonnSpawn, spot: bonnSpot }); return () => { Object.assign(bonnTown, { map: null, drive: null, spawn: null, spot: null }); }; });

describe('Bonner Missionsreihe', () => {
  it('Auftraggeber, Ziele, Wachen und Wagen stehen auf freiem Boden', () => {
    const schlecht: string[] = [], frei = (was: string, x: number, z: number, r: number) => { if (belegt(x, z, r)) schlecht.push(`${was} (${x.toFixed(1)}, ${z.toFixed(1)})`); };
    for (const c of BONN_KAPITEL) {
      const s = cellPos(c.start); frei(`${c.id} Start`, s.x, s.z, 0.5); frei(`${c.id} Auftraggeber`, s.x + 3.6, s.z + 3.4, 0.4);
      for (const o of c.objectives) {
        const gang: readonly GangMember[] = 'gang' in o && o.gang ? o.gang : []; if (o.type === 'goto' || o.type === 'sneak') { const p = cellPos(o); frei(`${c.id} Ziel`, p.x, p.z, 0.5); }
        for (const m of gang) {
          frei(`${c.id} Figur`, m.x, m.z, 0.45); if (gang.some((q) => q !== m && Math.hypot(q.x - m.x, q.z - m.z) < 0.9)) schlecht.push(`${c.id}: zwei Figuren auf ${m.x}, ${m.z}`);
          (m.walk ?? []).forEach((w, i) => { const a = i ? m.walk![i - 1] : m, n = Math.ceil(Math.hypot(w.x - a.x, w.z - a.z) / 0.5); for (let k = 0; k <= n; k++) frei(`${c.id} Rundgang`, a.x + ((w.x - a.x) * k) / Math.max(1, n), a.z + ((w.z - a.z) * k) / Math.max(1, n), 0.4); });
        }
        const wagen = o.type === 'steal' ? [{ spec: o.spec, ...cellPos(o), h: o.h ?? 0 }] : o.type === 'fight' ? o.cars ?? [] : [];
        for (const v of wagen) {
          const len = VEHICLE_SPECS[v.spec].length / 2 - 1; for (const l of [-len, 0, len]) frei(`${c.id} Wagen`, v.x + Math.sin(v.h) * l, v.z + Math.cos(v.h) * l, 1);
          for (const m of gang) if (carGap({ x: v.x, z: v.z, heading: v.h, spec: VEHICLE_SPECS[v.spec] } as Vehicle, m.x, m.z) < 0.4) schlecht.push(`${c.id}: Figur im Wagen ${m.x}, ${m.z}`);
          for (const t of um(v.x, v.z, 8)) for (const p of t.things.parking) if (Math.hypot(p.x - v.x, p.z - v.z) < 4.5) schlecht.push(`${c.id}: Stellplatz unter dem Wagen ${v.x}, ${v.z}`);
        }
      }
    }
    expect(schlecht).toEqual([]);
  }, 60_000);

  it('alle Wege sind ohne große Umwege fahrbar, die Zeit beim Liefern reicht', () => {
    for (const c of BONN_KAPITEL) {
      let hier = cellPos(c.start);
      for (const o of c.objectives) {
        if (!('x' in o)) continue; const ab = { x: o.x, z: o.z }, l = Math.hypot(ab.x - hier.x, ab.z - hier.z), m = l < 200 ? l /* zu Fuß */ : strassenmeter(town, hier, ab); expect(m, `${c.id}: Weg zu „${o.text}“`).toBeLessThan(l * 2.4 + 400);
        if (o.timeLimit) expect(m / o.timeLimit, `${c.id}: nötiges Tempo (m/s)`).toBeLessThan(14); hier = ab;
        if (o.type === 'tail' || o.type === 'escort') { const z = cellPos(o.to), f = strassenmeter(town, ab, z); expect(f, c.id).toBeGreaterThan(1000); expect(f, c.id).toBeLessThan(3200); hier = z; }
      }
    }
  });

  it('fahrende Ziele starten auf der Spur in Fahrtrichtung, Verfolger und Fluchtziele liegen auf Straßen', () => {
    let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (const c of BONN_KAPITEL) for (const o of c.objectives) if (o.type === 'tail' || o.type === 'escort' || o.type === 'chase') {
      const a = cellPos(o), to = o.type === 'chase' ? fluchtziel(a.x, a.z, a, rnd) : cellPos(o.to), p = startplatz(a.x, a.z, to, () => true), q = town.drive.snap(p.x, p.z, 20)!;
      expect(Math.hypot(p.x - a.x, p.z - a.z), c.id).toBeLessThan(40); expect(q.d, c.id).toBeLessThan(6); expect(Math.hypot(to.x - a.x, to.z - a.z), c.id).toBeGreaterThan(150);
      if (o.type === 'escort') for (let i = 0; i < 5; i++) { const v = verfolger(p, p, () => true, rnd)!; expect(v, c.id).not.toBeNull(); const d = Math.hypot(v.x - p.x, v.z - p.z); expect(d).toBeGreaterThan(50); expect(d).toBeLessThan(500); }
    }
  });

  it('die Reihe ist mit jeder Entscheidung bis zum Ende spielbar', () => {
    for (const [wahl, id] of ['presse', 'bka', 'falk'].entries()) {
      const r = new StoryRunner(0, [...BONN_KAPITEL], { marker: 'grünen' }), zeilen: Line[] = [], ziele: string[] = []; let geld = 0;
      const c: StoryCtx = { px: 0, pz: 0, drivingTag: null, stars: 0, wrecked: () => false, tagPos: () => null, dialogueActive: false, interiorKind: null, actor: () => ({ x: c.px, z: c.pz, arrived: true, out: r.objective?.type === 'chase', alive: 0, alert: 0 }), shutter: () => true };
      const nimm = (l: Cmd[]) => { for (const q of l) if (q.cmd === 'say') zeilen.push(...q.lines); else if (q.cmd === 'money') geld += q.amount; else if (q.cmd === 'choose') r.choose(wahl); };
      for (let i = 0; i < 4000 && r.phase !== 'done'; i++) { const o = r.objective; if (r.mark) { c.px = r.mark.x; c.pz = r.mark.z; } c.drivingTag = o && (o.type === 'steal' || o.type === 'deliver') ? o.tag : null; if (o && ziele.at(-1) !== o.text && 'text' in o) ziele.push(o.text); nimm(r.update(0.1, c)); }
      expect(r.phase, id).toBe('done'); expect(geld, id).toBe(BONN_KAPITEL.reduce((a, k) => a + k.reward, 0) + 800 + (id === 'falk' ? 15000 : 0));
      expect(ziele.filter((t) => t.includes('Polizei')).length, id).toBe(id === 'bka' ? 2 : 3); expect(zeilen.some((l) => l.text.includes('Drei Rücktritte')), id).toBe(id === 'presse'); expect(zeilen.some((l) => l.text.includes('sein Geld ist bei mir')), id).toBe(id === 'falk');
    }
  });

  it('jede Zeile passt zu einer Entscheidung, Meldungen gehören zu Kapiteln', () => {
    const ids = new Set(BONN_KAPITEL.map((c) => c.id)); expect(ids.size).toBe(BONN_KAPITEL.length); for (const k of Object.keys(KAPITEL_MELDUNG)) expect(ids.has(k), k).toBe(true);
    for (const c of BONN_KAPITEL) for (const wahl of ['presse', 'bka', 'falk']) { expect(c.intro.some((l) => applies(l.when, { akten: wahl })), c.id).toBe(true); expect(c.outro.some((l) => applies(l.when, { akten: wahl })), c.id).toBe(true); }
    for (const c of BONN_KAPITEL) { const p = cellPos(c.start); kachel(Math.floor(p.x / CHUNK_SIZE), Math.floor(p.z / CHUNK_SIZE)); expect(Math.abs(bonnSurface(p.x, p.z, 1e6) - bonnHeight(p.x, p.z)), `${c.id}: unter einer Brücke`).toBeLessThan(0.5); }
  });
});
