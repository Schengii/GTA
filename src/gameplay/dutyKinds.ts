/**
 * Einsatzarten, Namen und Dienstwagen (klein, im Hauptbundle). Die Einsatzlogik (`duty.ts`, `dutyWiring.ts`)
 * wird nachgeladen; `main.ts` braucht vorher nur diese Werte für Hinweise und Banner.
 */
import type { Vehicle } from '../vehicles/vehicle';
import { VEHICLE_SPECS } from '../vehicles/vehicle';
import { POLICE_SPEC } from '../npc/police';

export type DutyKind = 'ambulance' | 'fire' | 'police' | 'tow' | 'garbage' | 'bus';
export const DUTY_XP = 30;
export const DUTY_NAMES: Record<DutyKind, string> = { ambulance: 'Rettungsdienst', fire: 'Feuerwehr', police: 'Streife', tow: 'Abschleppdienst', garbage: 'Müllabfuhr', bus: 'Buslinie' };
/** Dienstwagen nach Fahrzeugname. */
const DUTY_VEHICLE: Record<string, DutyKind> = { [VEHICLE_SPECS.ambulance.name]: 'ambulance', [VEHICLE_SPECS.bigAmbulance.name]: 'ambulance', [VEHICLE_SPECS.firetruck.name]: 'fire', [POLICE_SPEC.name]: 'police', Abschleppwagen: 'tow', [VEHICLE_SPECS.garbage.name]: 'garbage', [VEHICLE_SPECS.bus.name]: 'bus', Stadtbus: 'bus', 'Stadtbus-Gelenk': 'bus', Regionalbus: 'bus', 'Regionalbus-Gelenk': 'bus' }; // Abschleppwagen: Pickup und Großer Abschleppwagen (`traffic/rescue.ts`, `flatbedModel.ts`)
/** Einsatzart des Wagens oder undefined, wenn er kein Dienstwagen ist. */
export const dutyKindOf = (v: Vehicle): DutyKind | undefined => DUTY_VEHICLE[v.spec.name] ?? v.spec.dienst;
