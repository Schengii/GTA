import type { VehicleSpec } from './vehicle';

/** Einsatzwagen der Stadt, in der sie losfahren: In Bonn liefert `bonn/einsatz.ts` die dortigen Wagen, sobald sie geladen sind. */
export const orts: { wagen: ((s: VehicleSpec, x: number, z: number) => VehicleSpec) | null } = { wagen: null };
/** Wagen `s`, wie er an dieser Stelle aussieht. */
export const hier = (s: VehicleSpec, x: number, z: number) => orts.wagen?.(s, x, z) ?? s;
/** Streifenwagen, gleich welcher Stadt. */
export const istStreife = (s: { dienst?: string }) => s.dienst === 'police';
