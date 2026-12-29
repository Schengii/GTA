/** Parkscheine der Bonner Parkhäuser (rein, testbar): Wagen auf einem Stellplatz bleiben stehen, auch über den Spielstand hinweg. Verdrahtet in `bonn/parken.ts`. */
import { VEHICLE_SPECS } from '../vehicles/vehicle';

/** `halle`: Lage der Einfahrt (ganze Meter), damit ein neuer Bau der Garagen den Schein nicht auf eine andere Halle umlenkt; `wagen`: Modell samt Tuning wie im Spielstand (`encodeVehicle`). */
export interface Parkschein { halle: string; k: number; nr: number; wagen: string; farbe: number; hp: number; /** gekauftes Fahrzeug */ eigen: boolean; /** Steht rückwärts in der Lücke */ um: boolean; /** Spielsekunden beim Abstellen */ seit: number }
/** Ein Spieltag dauert 600 s, eine Stunde 25 s. */
const STUNDE = 25, TAG = 600;
export const JE_STUNDE = 3, TAGESSATZ = 24, HOECHSTENS = 240, SCHEINE_MAX = 6;
/** Gebühr nach `s` Sekunden: je angefangene Stunde, höchstens der Tagessatz, nach zehn Tagen nichts mehr dazu. */
export function parkgebuehr(s: number): number { const t = Math.max(1, s); return Math.min(HOECHSTENS, Math.floor(t / TAG) * TAGESSATZ + Math.min(TAGESSATZ, Math.ceil((t % TAG) / STUNDE) * JE_STUNDE)); }

const ganz = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
/** Liest gespeicherte Scheine streng; Unbekanntes fällt weg. */
export function parseScheine(raw: unknown, jetzt: number): Parkschein[] {
  if (!Array.isArray(raw)) return []; const out: Parkschein[] = [];
  for (const q of raw as Partial<Parkschein>[]) {
    if (!q || typeof q !== 'object' || typeof q.halle !== 'string' || !/^-?\d+,-?\d+$/.test(q.halle) || !ganz(q.k, 0, 20) || !ganz(q.nr, 0, 2000) || typeof q.wagen !== 'string' || !/^[a-zA-Z]+(:\d){0,3}$/.test(q.wagen) || !Object.hasOwn(VEHICLE_SPECS, q.wagen.split(':')[0]) || !ganz(q.farbe, 0, 0xffffff)) continue;
    if (out.length >= SCHEINE_MAX || out.some((o) => o.halle === q.halle && o.k === q.k && o.nr === q.nr)) continue;
    out.push({ halle: q.halle, k: q.k, nr: q.nr, wagen: q.wagen, farbe: q.farbe, hp: ganz(q.hp, 1, 1000) ? q.hp : 100, eigen: q.eigen === true, um: q.um === true, seit: typeof q.seit === 'number' && Number.isFinite(q.seit) ? Math.min(jetzt, Math.max(0, q.seit)) : jetzt });
  }
  return out;
}
