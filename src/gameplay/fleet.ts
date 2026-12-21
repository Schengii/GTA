/**
 * Eigene Flugzeuge, Hubschrauber und Boote (Hangar-Service). Sie bleiben dort stehen, wo du sie abstellst, und werden mit dem Spielstand
 * gespeichert (Flugzeuge, die in der Luft sind, kehren zum Abstellplatz zurück).
 */
export type FleetKind = 'plane' | 'jet' | 'heli' | 'boat' | 'mheli' | 'mjet' | 'pboat';
/** Zivile Angebote im Hangar (Reihenfolge = Menüposten). */
export const FLEET_KINDS: readonly FleetKind[] = ['plane', 'jet', 'heli', 'boat'];
/** Militärmaschinen (Quartiermeister im Kommando, Menüposten der Reihe nach). */
export const MIL_FLEET: readonly FleetKind[] = ['mheli', 'mjet'];
const ALL_FLEET: readonly FleetKind[] = [...FLEET_KINDS, ...MIL_FLEET, 'pboat'];
/** Absolute Obergrenze (je nach Spieler-Level sind weniger erlaubt, siehe level.ts fleetCapFor). */
export const MAX_FLEET = 6;

export const FLEET: Record<FleetKind, { name: string; price: number; color: number }> = {
  plane: { name: 'Propellermaschine', price: 25000, color: 0xd9531e },
  jet: { name: 'Kleinjet', price: 70000, color: 0x1c2a44 },
  heli: { name: 'Hubschrauber', price: 55000, color: 0x2a6bff },
  boat: { name: 'Motorboot', price: 8000, color: 0xe8e8e8 },
  mheli: { name: 'Kampfhubschrauber', price: 140000, color: 0x3d4a2e },
  mjet: { name: 'Militärjet', price: 230000, color: 0x4a5260 },
  pboat: { name: 'Patrouillenboot', price: 42000, color: 0x56653d },
};

export interface FleetSave { kind: FleetKind; x: number; z: number; heading: number }

/** Abstellplätze für Flugzeuge (Rollfeld nördlich vom Vorfeld) und Liegeplätze für Boote (Offset zum Pier). */
export const FLEET_PADS = [{ x: 2000, z: -455 }, { x: 2060, z: -455 }, { x: 2120, z: -455 }, { x: 2180, z: -455 }] as const;
export const BOAT_SLOTS = [{ dx: -20, dz: 6 }, { dx: 20, dz: 18 }, { dx: -34, dz: 20 }, { dx: 34, dz: 8 }] as const;

/** Liest gespeicherte Flotte streng; Ungültiges fliegt raus. */
export function parseFleet(raw: unknown): FleetSave[] {
  if (!Array.isArray(raw)) return [];
  const out: FleetSave[] = [];
  for (const e of raw) {
    if (!e || typeof e !== 'object') continue;
    const o = e as Record<string, unknown>;
    const ok = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e6;
    if (typeof o.kind === 'string' && (ALL_FLEET as readonly string[]).includes(o.kind) && ok(o.x) && ok(o.z) && ok(o.heading)) {
      out.push({ kind: o.kind as FleetKind, x: o.x as number, z: o.z as number, heading: o.heading as number });
    }
    if (out.length >= MAX_FLEET) break;
  }
  return out;
}
