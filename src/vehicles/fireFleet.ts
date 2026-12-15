import { VEHICLE_SPECS, type VehicleSpec } from './vehicle';

/**
 * Feuerwehr-Fuhrpark (wie in echt mehrere Fahrzeugtypen je Einsatz):
 * - Löschfahrzeug (`VEHICLE_SPECS.firetruck`): Standard bei Wrackbränden und kleinen Bränden
 * - Drehleiter: bei hohen Gebäuden (Leiter hebt sich beim Löschen)
 * - Tanklöschfahrzeug: bei Bus-, LKW- und Müllwagenbränden (viel Wasser)
 * - Rüstwagen: bei Großschadenslagen und schweren Wracks (Kran, Geräte)
 * - Einsatzleitwagen: bei Gebäudebränden und Großschadenslagen (Führung, roter SUV mit Blaulicht)
 */
export const FIRE_LADDER_SPEC: VehicleSpec = { ...VEHICLE_SPECS.firetruck, name: 'Drehleiter', length: 10.4, fireKind: 'ladder', maxSpeed: 26 };
export const FIRE_TANKER_SPEC: VehicleSpec = { ...VEHICLE_SPECS.firetruck, name: 'Tanklöschfahrzeug', length: 9.2, fireKind: 'tanker', maxSpeed: 26 };
export const FIRE_RESCUE_SPEC: VehicleSpec = { ...VEHICLE_SPECS.firetruck, name: 'Rüstwagen', length: 7.6, fireKind: 'rescue', color: 0xb5121a };
export const FIRE_COMMAND_SPEC: VehicleSpec = { ...VEHICLE_SPECS.suv, name: 'Einsatzleitwagen', style: 'police', color: 0xc8161d, fixedColor: true };

/** Wagen der Feuerwehr (starten an der Feuerwache). */
export const isFireFleet = (s: VehicleSpec) => s.style === 'fire' || s === FIRE_COMMAND_SPEC;
