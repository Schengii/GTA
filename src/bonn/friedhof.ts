/**
 * Gräber und Ausstattung der Bonner Friedhöfe (Modelle `scripts/blender/bonn_friedhof.py` → `friedhof.bin`). Die Einträge gehören zur Liste `FREIZEIT`; wo sie stehen,
 * legt `scripts/bonn/friedhof.mjs` fest. Eine Grabreihe in `orte.bin` ist nur ihr Rückgrat (Hecke oder Streifen): Steine und Beete davor und dahinter wählt `dazu` nach dem Ort
 * aus, jede Reihe auf ihrer eigenen Bodenhöhe. So bleibt die Datei klein, und Reihen am Hang stehen nicht in der Luft. Node liest diese Datei direkt.
 */
import type { Freizeitding } from './freizeit.ts';

/** Teile, die nur über `dazu` aufgestellt werden, mit ihrer Sichtweite: Steine von weitem, Beete erst nahe. */
export const GRABTEILE = { 'Grabsteine-1': 'mid', 'Grabsteine-2': 'mid', 'Grabsteine-3': 'mid', 'Grabsteine-4': 'mid', 'Grabbeete-1': 'fine', 'Grabbeete-2': 'fine', 'Grabbeete-3': 'fine', 'Altbeete-1': 'fine', 'Altbeete-2': 'fine' } as const;
export type Grabteil = keyof typeof GRABTEILE;
/** Farben der Steine mit dem Stoff `stoff`: Granit in Grau, Dunkelgrau, Rot und Grün, heller Sandstein. */
export const GRANIT = [0x7f8386, 0x4a4e52, 0x6e443c, 0x5a625a, 0x97907f, 0x33363a];
/** Zusatz zu einem Modell: eines aus `aus`, um `z` nach vorn versetzt, `um`: nach hinten gedreht. */
export interface Zusatz { aus: readonly Grabteil[]; z: number; um?: true }
const STEINE = ['Grabsteine-1', 'Grabsteine-2', 'Grabsteine-3', 'Grabsteine-4'] as const, BEETE = ['Grabbeete-1', 'Grabbeete-2', 'Grabbeete-3'] as const, ALT = ['Altbeete-1', 'Altbeete-2'] as const;
const vorn = (z: number): Zusatz[] => [{ aus: STEINE, z }, { aus: BEETE, z }], beide: Zusatz[] = [...vorn(0.42), { aus: STEINE, z: -0.42, um: true }, { aus: BEETE, z: -0.42, um: true }];

export const FRIEDHOF = [
  { name: 'Grabhecke', r: 0, ring: 'mid', hart: [[-2.6, 2.6, -0.56, 0.56, 0.9]], dazu: beide },
  { name: 'Grabstreifen', r: 0, ring: 'mid', hart: [[-2.6, 2.6, -0.56, 0.56, 0.9]], dazu: beide },
  { name: 'Grabkante', r: 0, ring: 'mid', hart: [[-2.6, 2.6, 0.2, 0.56, 0.9]], dazu: vorn(0.38) },
  { name: 'Altgraeber-1', r: 0, ring: 'mid', hart: [[-2.3, 2.3, -0.3, 0.3, 1.8]], dazu: [{ aus: ALT, z: 0 }], wirft: true },
  { name: 'Altgraeber-2', r: 0, ring: 'mid', hart: [[-2.3, 2.3, -0.3, 0.3, 1.8]], dazu: [{ aus: ALT, z: 0 }], wirft: true },
  { name: 'Altgraeber-3', r: 0, ring: 'mid', hart: [[-2.3, 2.3, -0.3, 0.3, 1.8]], dazu: [{ aus: ALT, z: 0 }], wirft: true },
  { name: 'Steinreihe-1', r: 0, ring: 'mid', hart: [[-2.4, 2.4, -0.08, 0.08, 1.1]], wirft: true },
  { name: 'Steinreihe-2', r: 0, ring: 'mid', hart: [[-2.4, 2.4, -0.08, 0.08, 1.1]], wirft: true },
  { name: 'Kriegsgraeber', r: 0, ring: 'fine' },
  { name: 'Urnenreihe', r: 0, ring: 'fine', hart: [[-2.6, 2.6, 0, 0.1, 0.5]] },
  { name: 'Kriegskreuze', r: 1.2, ring: 'mid', hart: [[-1, 1, -0.1, 0.1, 1]], wirft: true },
  { name: 'Friedhofskreuz', r: 2.4, ring: 'wide', hart: [[-1.6, 1.6, -1.6, 1.6, 0.18], [-0.9, 0.9, -0.9, 0.9, 0.54], [-0.3, 0.3, -0.2, 0.2, 5.4]], wirft: true },
  { name: 'Engelgrabmal', r: 1, ring: 'mid', hart: [[-0.6, 0.6, -0.5, 0.5, 2.9]], wirft: true },
  { name: 'Gruftkapelle', r: 3, ring: 'wide', hart: [[-1.7, 1.7, -2, 1.9, 4]], wirft: true },
  { name: 'Urnenwand', r: 3, ring: 'mid', hart: [[-2.7, 2.7, -0.35, 0.3, 2.1]], wirft: true },
  { name: 'Friedhofsbrunnen', r: 1.3, ring: 'mid', hart: [[-0.75, 0.25, -0.5, 0.35, 0.8], [0.5, 1.5, -0.25, -0.05, 1.3]], wirft: true },
  { name: 'Friedhofstor', r: 0, ring: 'wide', hart: [[-2.3, -1.6, -0.35, 0.35, 2.6], [1.6, 2.3, -0.35, 0.35, 2.6]], wirft: true },
  { name: 'Friedhofsschild', r: 0.7, ring: 'fine', hart: [[-0.6, 0.6, -0.04, 0.06, 1.85]] },
] as const satisfies readonly Freizeitding[];
