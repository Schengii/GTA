/** Welcher Fahrerplatz zu welchem Fahrzeug gehört und wie er in dessen Kabine passt (rein; Modelle aus `scripts/blender/cockpits.py`, Aufbau in `cockpit.ts`). */

export const COCKPITS = ['kleinwagen', 'limousine', 'kombi', 'sport', 'muscle', 'cabrio', 'gelaendewagen', 'pickup', 'stretch', 'leichenwagen', 'taxi', 'streife', 'polizeibus', 'transporter', 'wohnmobil', 'rettung', 'lkw', 'feuerwehr', 'muell', 'militaer', 'bus'] as const;
export type CockpitTyp = (typeof COCKPITS)[number];

export interface CockpitSpec { name: string; kind?: string; style?: string; model?: string; roofSign?: boolean; width: number; length: number }
/** Kabine im Fahrzeugmaß: halbe Innenbreite, Unterkante der Scheiben, Fuß der Frontscheibe, Dachhimmel, Boden; Fahrersitz. */
export interface Kabine { hw: number; belt: number; zw: number; dach: number; boden: number; sitz: { x: number; y: number; z: number; s: number } }

const PKW: Record<string, CockpitTyp> = { Kleinwagen: 'kleinwagen', Sportwagen: 'sport', Geländewagen: 'gelaendewagen' };
const STIL: Record<string, CockpitTyp> = { wagon: 'kombi', muscle: 'muscle', cabrio: 'cabrio', pickup: 'pickup', limo: 'stretch', hearse: 'leichenwagen', camper: 'wohnmobil', truck: 'lkw', flatbed: 'lkw', garbage: 'muell' };

/** Fahrerplatz zu einem Fahrzeug; `null` für Zweirad, Boot, Panzer und die Kehrmaschine (Sitz in der Mitte). */
export function cockpitTyp(s: CockpitSpec, k: Pick<Kabine, 'belt' | 'hw' | 'sitz'>): CockpitTyp | null {
  if (s.kind === 'bus') return 'bus';
  if (s.kind || Math.abs(k.sitz.x) < 0.2) return null;
  if (s.model || s.name.startsWith('Militär') || s.name.startsWith('Konvoi')) return 'militaer';
  const hoch = k.belt > 1.5 || (s.style === 'garbage' && s.width > 2.3), van = !hoch && k.belt > 0.95 && k.hw > 0.85;
  if (s.style === 'police') return van ? 'polizeibus' : 'streife';
  if (s.style === 'ambulance') return 'rettung';
  if (s.style === 'fire') return hoch ? 'feuerwehr' : van ? 'rettung' : 'streife';
  if (s.roofSign || /taxi/i.test(s.name)) return 'taxi';
  if (s.style === 'garbage' && !hoch) return 'transporter';
  return STIL[s.style ?? ''] ?? PKW[s.name] ?? (hoch ? 'lkw' : van ? 'transporter' : 'limousine');
}

/** Lage aus dem Kopf der Modelldatei (`lage` in cockpits.py). */
export interface Lage {
  anzeige: { x: number; y: number; z: number; w: number; h: number; kipp: number };
  schirm: { x: number; y: number; z: number; w: number; h: number; kipp: number; dreh: number } | null;
  rad: { x: number; y: number; z: number; kipp: number; r: number };
  hw: number; belt: number; zw: number; dx: number; hip: number; boden: number;
}
export function leseLage(r: readonly (readonly [number, number, number])[]): Lage {
  const [a, am, s, sm, sd, rad, rm, b, f] = r;
  return {
    anzeige: { x: a[0], y: a[1], z: a[2], w: am[0], h: am[1], kipp: am[2] },
    schirm: sd[1] ? { x: s[0], y: s[1], z: s[2], w: sm[0], h: sm[1], kipp: sm[2], dreh: sd[0] } : null,
    rad: { x: rad[0], y: rad[1], z: rad[2], kipp: rm[0], r: rm[1] },
    hw: b[0], belt: b[1], zw: b[2], dx: f[0], hip: f[1], boden: f[2],
  };
}

const eng = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export interface Passung { /** Auge im Fahrzeug */ auge: { x: number; y: number; z: number }; /** Lage und Streckung des Modells */ y: number; z: number; sx: number; sy: number; sz: number }

/** Streckt den Fahrerplatz auf die Kabine: Türen an die Seitenwände, Brett an den Scheibenfuß, Brüstung an die Unterkante der Scheiben. Das Auge sitzt so hoch über der Brüstung wie im Entwurf, höchstens dicht unter dem Dach. */
export function passung(l: Lage, k: Kabine): Passung {
  const z = k.sitz.z - 0.16, sitzAuge = k.sitz.y + 0.7 * k.sitz.s;
  const y = Math.min(k.dach - 0.12, eng(k.belt - l.belt, sitzAuge - 0.06, sitzAuge + 0.16));
  const sx = eng(k.hw / l.hw, 0.75, 1.2), sz = eng((k.zw - z) / l.zw, 0.8, 1.35), sy = eng((k.belt - k.boden) / (l.belt - l.boden), 0.85, 1.12);
  return { auge: { x: l.dx * sx, y, z }, y: k.belt - l.belt * sy, z, sx, sy, sz };
}

/** Drehung des Lenkrads zum Einschlag der Räder (rad): genug, dass man sie sieht, aber die Hände müssen nicht umgreifen. */
export const radDrehung = (steer: number, lkw = false) => -eng(steer * (lkw ? 3.4 : 2.9), -1.75, 1.75);

/** Blick beim Fahren: so viel (rad) senkt sich der Blick, damit die Instrumente ins Bild kommen. */
export const blickNeigung = (typ: CockpitTyp) => (typ === 'bus' || typ === 'lkw' || typ === 'feuerwehr' || typ === 'muell' || typ === 'militaer' ? 0.26 : typ === 'transporter' || typ === 'wohnmobil' || typ === 'rettung' || typ === 'polizeibus' ? 0.13 : 0.08);
