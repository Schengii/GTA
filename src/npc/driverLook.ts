import { randomLook, type HumanOpts } from './human';

/** Was `driverLookFor` vom Fahrzeug wissen muss (passt auf `VehicleSpec`). */
export interface DriverSpec { name: string; style?: string; kind?: string; roofSign?: boolean; tracht?: Partial<HumanOpts> }

const SKIN = 0xe0b48c;
/** Berufskleidung in denselben Farben wie die Besatzung, wenn sie ausgestiegen ist (`dispatch.ts`, `stretcher.ts`, `repairCrew.ts`, `police.ts`) und die Silhouette hinter der Scheibe (`vehicles/carDetail.ts`). */
export const LOOKS = {
  police: { shirt: 0x2a3f6a, pants: 0x222833, skin: SKIN, scale: 1.1, hair: 0x1b2a4a, hairStyle: 3, top: 2, accent: 0xc8ccd4, vest: 0x181c22 },
  ambulance: { shirt: 0xe0401c, pants: 0x222833, skin: SKIN, scale: 1.08, top: 6, accent: 0xd8e2e2 },
  fire: { shirt: 0xe0b400, pants: 0x222833, skin: SKIN, scale: 1.1, top: 6, accent: 0xd8e2e2 },
  /** Bautrupp und Müllabfuhr: orange Warnkleidung. */
  works: { shirt: 0xff7a00, pants: 0x2a3a55, skin: SKIN, scale: 1.05, top: 6, accent: 0xd8e2e2, legs: 1, shortSleeves: false },
  tow: { shirt: 0xe0b400, pants: 0x2a3140, skin: SKIN, scale: 1.1, top: 6, accent: 0xd8e2e2 },
  army: { shirt: 0x4a5a3a, pants: 0x3a4630, skin: 0xe8be96, scale: 1.1, hair: 0x2a2218, hairStyle: 3, top: 2, accent: 0x3a4630, vest: 0x333d28 },
  guard: { shirt: 0x1b2a44, pants: 0x1b2a44, skin: SKIN, scale: 1.12, top: 3, accent: 0xf2f2f2, extras: { neck: 1, color: 0x14181f } },
  /** Taxifahrer: weißes Hemd, dunkle Schirmmütze. */
  taxi: { shirt: 0xf2f2f2, pants: 0x222833, skin: SKIN, scale: 1.05, hair: 0x1a1a1a, hairStyle: 3 },
  rider: { shirt: 0xc23b22, pants: 0x2b3a55, skin: SKIN, scale: 1.0 },
} satisfies Record<string, HumanOpts>;

/** Wer sitzt wirklich am Steuer? Einsatz- und Arbeitsfahrzeuge haben ihre Berufsfigur, alle anderen einen zufälligen Zivilisten. */
export function driverLookFor(spec: DriverSpec): HumanOpts { return { ...berufLook(spec), ...spec.tracht }; }
function berufLook(spec: DriverSpec): HumanOpts {
  const n = spec.name;
  if (spec.style === 'police') return { ...LOOKS.police };
  if (spec.style === 'ambulance') return { ...LOOKS.ambulance };
  if (spec.style === 'fire') return { ...LOOKS.fire };
  if (spec.style === 'garbage' || n === 'Baustellenwagen') return { ...LOOKS.works };
  if (n === 'Abschleppwagen') return { ...LOOKS.tow };
  if (n === 'Geldtransporter' || n === 'Schmucktransporter') return { ...LOOKS.guard };
  if (spec.style === 'armored' || spec.kind === 'tank' || n === 'Militärjeep' || n === 'Militär-LKW') return { ...LOOKS.army };
  if (spec.roofSign) return { ...LOOKS.taxi };
  if (spec.kind === 'bike') return { ...LOOKS.rider };
  return randomLook();
}
