/**
 * Dienstwagen in Bonn (nachgeladen mit dem Verkehr): Taxis, Polizei, Rettungsdienst, Feuerwehr und Stadtreinigung aus Blender (`scripts/blender/bonn_einsatz.py`).
 * `wagenHier` ersetzt die Einsatzwagen des Spiels, sobald sie in Bonn losfahren; `dienstNah` stellt abgestellte Wagen an Wachen, Krankenhäuser und Taxistände.
 */
import { loadModels } from '../vehicles/carData';
import { orts } from '../vehicles/ortsSpec';
import { VEHICLE_SPECS, type VehicleSpec } from '../vehicles/vehicle';
import type { ChunkData } from '../world/city';
import { DIENST_ARTEN, DIENST_ORTE } from './dienstOrte';
import einsatzUrl from './einsatz.bin?url';
import { bonnNah } from './region';

const S = VEHICLE_SPECS, SILBER = 0xc3c7cb, ROT = 0xf2552c, ELFENBEIN = 0xe9dfc0, ORANGE = 0xf07a12;
/** Kastenwagen: Länge, Breite, Gürtellinie, Dachhöhe wie im Skript. */
const kasten = (name: string, length: number, width: number, t: number, dach: number, color: number, mehr: Partial<VehicleSpec>): VehicleSpec => ({ ...S.ambulance, style: undefined, engine: 'diesel', name, length, width, bodyH: t - 0.35, cabinH: dach - t, color, ...mehr });
/** Dienstkleidung nach Fotos bis 2026: Polizei NRW dunkelblau mit weißer Schirmmütze, Rettungsdienst ganz in Leuchtgelb, Feuerwehr schwarzblau mit gelben Streifen, Stadtreinigung ganz in Orange, Taxi ohne Uniform. */
const TRACHT = {
  police: { shirt: 0x1d2638, pants: 0x181f2e, accent: 0x9fb6d6, vest: 0x151a23, hair: 0xefede4, hairStyle: 3 },
  rettung: { shirt: 0xd6e81e, pants: 0xd6e81e, accent: 0xb9bfc2, legs: 3 },
  fire: { shirt: 0x1c2029, pants: 0x1c2029, accent: 0xd9e23a, legs: 3, hair: 0x2a1c12, hairStyle: 13 },
  stadt: { shirt: 0xff7112, pants: 0xff7112, accent: 0x9aa0a4, legs: 3, hair: 0x3a2a1c, hairStyle: 1 },
  taxi: { shirt: 0x3f5168, pants: 0x2a2f3a, hair: 0x2a1c12, hairStyle: 1 },
} satisfies Record<string, VehicleSpec['tracht']>;
const POLIZEI = { style: 'police', dienst: 'police', tracht: TRACHT.police, maxSpeed: 32, accel: 10 } as const, RETTUNG = { style: 'ambulance', dienst: 'ambulance', tracht: TRACHT.rettung } as const, LOESCH: Partial<VehicleSpec> = { width: 2.5, color: ROT, dienst: 'fire', tracht: TRACHT.fire };
type Art = (typeof DIENST_ARTEN)[number];
export const EINSATZ: Record<Art | 'Bereitschaftswagen' | 'Streufahrzeug', VehicleSpec> = {
  Funkstreifenwagen: kasten('Funkstreifenwagen', 5.05, 2, 1.06, 1.95, SILBER, POLIZEI),
  Streifenkombi: { ...S.wagon, name: 'Streifenkombi', color: SILBER, fixedColor: true, ...POLIZEI, maxSpeed: 38 },
  'Polizei-Gruppenwagen': kasten('Polizei-Gruppenwagen', 6, 2.04, 1.12, 2.4, SILBER, POLIZEI),
  Rettungswagen: kasten('Rettungswagen', 6.8, 2.24, 1.08, 2.9, ROT, { ...RETTUNG, maxSpeed: 33, accel: 9 }),
  Krankentransportwagen: kasten('Krankentransportwagen', 5.9, 2.04, 1.1, 2.32, ROT, RETTUNG),
  Notarztwagen: kasten('Notarztwagen', 5.14, 1.96, 1.05, 1.92, ROT, { ...RETTUNG, maxSpeed: 38, accel: 12 }),
  Hilfeleistungslöschfahrzeug: { ...S.firetruck, ...LOESCH, name: 'Hilfeleistungslöschfahrzeug', length: 8.4 },
  'Drehleiter-Bonn': { ...S.firetruck, ...LOESCH, name: 'Drehleiter-Bonn', length: 10.4, fireKind: 'ladder', maxSpeed: 26 },
  Kommandowagen: kasten('Kommandowagen', 5.9, 2.04, 1.1, 2.32, ROT, { style: 'fire', dienst: 'fire', tracht: TRACHT.fire }),
  Taxikombi: { ...S.taxi, name: 'Taxikombi', length: 4.9, width: 1.88, cabinLen: 0.72, cabinZ: -0.12, color: ELFENBEIN, style: 'wagon', engine: 'diesel', tracht: TRACHT.taxi },
  Großraumtaxi: kasten('Großraumtaxi', 5.2, 1.96, 1.05, 1.92, ELFENBEIN, { roofSign: true, maxSpeed: 36, tracht: TRACHT.taxi }),
  Müllsammelfahrzeug: { ...S.garbage, name: 'Müllsammelfahrzeug', length: 9.6, width: 2.5, color: ORANGE, dienst: 'garbage', tracht: TRACHT.stadt },
  Bereitschaftswagen: kasten('Bereitschaftswagen', 5.9, 2.04, 1.1, 2.32, ORANGE, { style: 'garbage', dienst: 'garbage', tracht: TRACHT.stadt }),
  Kehrmaschine: { ...S.garbage, name: 'Kehrmaschine', length: 4.4, width: 1.5, color: ORANGE, tracht: TRACHT.stadt, maxSpeed: 9, accel: 3, steerMax: 0.6 },
  /** Winterdienst (`winterdienst.ts`) */
  Streufahrzeug: { ...S.garbage, name: 'Streufahrzeug', length: 7.6, width: 2.5, color: ORANGE, tracht: TRACHT.stadt },
};
const E = EINSATZ;
/** Taxis und Stadtreinigung im Alltagsverkehr. */
export const ALLTAG: readonly VehicleSpec[] = [E.Taxikombi, E.Großraumtaxi, E.Müllsammelfahrzeug, E.Kehrmaschine, E.Krankentransportwagen];
/** Streife: meist der Van, manchmal der ältere Kombi, selten der Gruppenwagen. */
export function streife(r: number): VehicleSpec { return r < 0.65 ? E.Funkstreifenwagen : r < 0.9 ? E.Streifenkombi : E['Polizei-Gruppenwagen']; }

const STATT: Record<string, VehicleSpec> = {
  Krankenwagen: E.Rettungswagen, 'Großraum-Rettungswagen': E.Rettungswagen, Feuerwehr: E.Hilfeleistungslöschfahrzeug, Drehleiter: E['Drehleiter-Bonn'],
  Tanklöschfahrzeug: E.Hilfeleistungslöschfahrzeug, Rüstwagen: E.Hilfeleistungslöschfahrzeug, Einsatzleitwagen: E.Kommandowagen, Taxi: E.Taxikombi, Müllwagen: E.Müllsammelfahrzeug,
};
/** Bonner Wagen für einen Einsatzwagen des Spiels; alles andere und jeder Ort außerhalb bleibt, wie er ist. */
export function wagenHier(s: VehicleSpec, x: number, z: number): VehicleSpec {
  return !bonnNah(x, z) ? s : s.name === 'Streifenwagen' ? streife(Math.abs(Math.sin(x * 12.9 + z * 78.2)) * 9 % 1) : STATT[s.name] ?? s;
}

type Platz = ChunkData['parking'][number];
const RASTER = 200, plaetze = new Map<string, Platz[]>();
for (let i = 0; i < DIENST_ORTE.length; i += 4) {
  const [art, x, z, heading] = DIENST_ORTE.slice(i, i + 4), k = `${Math.floor(x / RASTER)}_${Math.floor(z / RASTER)}`; if (!plaetze.has(k)) plaetze.set(k, []);
  plaetze.get(k)!.push({ x, z, heading, id: `bonn:dienst${i / 4}`, seed: i, spec: EINSATZ[DIENST_ARTEN[art]] });
}
/** Abgestellte Dienstwagen im Umkreis. */
export function dienstNah(x: number, z: number, r: number): Platz[] {
  const l: Platz[] = []; for (let i = Math.floor((x - r) / RASTER); i <= Math.floor((x + r) / RASTER); i++) for (let j = Math.floor((z - r) / RASTER); j <= Math.floor((z + r) / RASTER); j++) for (const p of plaetze.get(`${i}_${j}`) ?? []) if (Math.hypot(p.x - x, p.z - z) < r) l.push(p); return l;
}

/** Holt die Modelle; erst danach fahren die Wagen in Bonn. */
export async function ladeEinsatz() { await loadModels(einsatzUrl); orts.wagen = wagenHier; }
