import { DIFFICULTIES, type Difficulty } from '../gameplay/difficulty';
import { JAHRESZEITEN, SOMMER, type Jahreszeit } from '../world/jahreszeit';

/** Einstellungen aus dem Pausenmenü (Lautstärke, Schatten, Grafikstufe). Rein, speichert in einem eigenen Schlüssel. */
export interface Settings { /** Radiosprecher über die Sprachausgabe des Rechners (audio/stimme.ts) */ sprecher: boolean; /** Schwierigkeitsgrad (gameplay/difficulty.ts) */ difficulty: Difficulty; radio: number; sfx: number; /** Motor, Sirenen und Umgebung (Schüsse, Aufprall, Zughorn) einzeln, 0..1 */ motor: number; sirens: number; ambient: number; shadows: boolean; /** Grafikstufe: 0 niedrig, 1 mittel, 2 hoch */ quality: Quality; /** Mausempfindlichkeit (Faktor 0,25 bis 3) */ mouse: number; /** Maus hoch = Kamera hoch (umgekehrte Y-Achse) */ invertY: boolean; /** Zufällige Unfälle zwischen KI-Autos (gameplay/ambientCrash.ts) */ crashes: boolean; /** Zufällige Stromausfälle mit dunklen Ampeln (gameplay/blackout.ts) */ blackouts: boolean; /** Nachbearbeitung: Leuchten heller Lichter, Farbkorrektur, Vignette (render/post.ts) */ effects: boolean; /** Ego-Ansicht (Ich-Perspektive) statt Verfolgerkamera, auch mit Taste I */ ego: boolean; /** Jahreszeit (world/jahreszeit.ts) */ season: Jahreszeit; /** Hochwasser am Rhein (`bonn/hochwasser.ts`) */ flood: boolean; /** Fahrverhalten: 0 klassisch (griffig), 1 realistisch (Reifen, Untergrund, Überschlag; vehicles/realDrive.ts) */ handling: 0 | 1; /** Vibration des Controllers */ rumble: boolean; /** Funk der Einsatzkräfte in Bonn mithören */ funk: boolean }

export type Quality = 0 | 1 | 2;
export const QUALITY_NAMES = ['niedrig', 'mittel', 'hoch'] as const;
/** Was eine Grafikstufe einstellt: Obergrenze der Pixeldichte, Auflösungsfaktor (unter 1 wird hochskaliert), Schattenkarte und Sichtweite (Faktor auf Nebel, Kamera-Fernebene und Himmelskuppel; ferne Chunks fallen dadurch aus dem Sichttest). */
export interface QualityProfile { pixelRatioCap: number; renderScale: number; shadowMap: number; view: number; /** Bäume näher als diese Entfernung (m) mit voller Form, weiter weg Fernstufe */ treeReach: number }
export const QUALITY: Record<Quality, QualityProfile> = {
  0: { pixelRatioCap: 1, renderScale: 0.75, shadowMap: 1024, view: 0.7, treeReach: 30 },
  1: { pixelRatioCap: 1.25, renderScale: 1, shadowMap: 1536, view: 0.85, treeReach: 42 },
  2: { pixelRatioCap: 2, renderScale: 1, shadowMap: 2048, view: 1, treeReach: 55 },
};
/** Pixeldichte für den Renderer bei gegebener Gerätedichte. */
export const pixelRatioFor = (q: Quality, devicePixelRatio: number) => Math.min(devicePixelRatio, QUALITY[q].pixelRatioCap) * QUALITY[q].renderScale;

export const SETTINGS_KEY = 'gta-settings-v1';
export const DEFAULT_SETTINGS: Settings = { difficulty: 1, radio: 1, sfx: 1, motor: 1, sirens: 1, ambient: 1, shadows: true, quality: 2, mouse: 1, invertY: false, crashes: true, blackouts: true, effects: true, ego: false, season: SOMMER, flood: false, handling: 0, rumble: true, funk: true, sprecher: true };
export const MOUSE_STEP = 0.25;
const clampMouse = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(3, Math.max(0.25, Math.round(v * 4) / 4)) : d);
export const VOLUME_STEP = 0.1;

const clamp01 = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, Math.round(v * 10) / 10)) : d);

export function parseSettings(raw: string | null): Settings {
  try {
    const o = raw ? JSON.parse(raw) as Partial<Settings> : {};
    return { difficulty: o.difficulty === 0 || o.difficulty === 2 ? o.difficulty : 1, radio: clamp01(o.radio, DEFAULT_SETTINGS.radio), sfx: clamp01(o.sfx, DEFAULT_SETTINGS.sfx), motor: clamp01(o.motor, DEFAULT_SETTINGS.motor), sirens: clamp01(o.sirens, DEFAULT_SETTINGS.sirens), ambient: clamp01(o.ambient, DEFAULT_SETTINGS.ambient), shadows: typeof o.shadows === 'boolean' ? o.shadows : DEFAULT_SETTINGS.shadows, quality: o.quality === 0 || o.quality === 1 || o.quality === 2 ? o.quality : DEFAULT_SETTINGS.quality, mouse: clampMouse(o.mouse, DEFAULT_SETTINGS.mouse), invertY: o.invertY === true, crashes: o.crashes !== false, blackouts: o.blackouts !== false, effects: o.effects !== false, handling: o.handling === 1 ? 1 : 0, rumble: o.rumble !== false, funk: o.funk !== false, sprecher: o.sprecher !== false, ego: o.ego === true, flood: o.flood === true, season: o.season === 0 || o.season === 2 || o.season === 3 ? o.season : SOMMER };
  } catch { return { ...DEFAULT_SETTINGS }; }
}

/** Eine Einstellung ändern: dir = -1 / +1 (Lautstärke in 10-%-Schritten, Schatten schalten um, Grafikstufe eine Stufe auf oder ab). */
export function changeSetting(s: Settings, key: keyof Settings, dir: number): Settings {
  if (key === 'difficulty') return { ...s, difficulty: Math.min(2, Math.max(0, s.difficulty + Math.sign(dir))) as Difficulty };
  if (key === 'shadows') return { ...s, shadows: !s.shadows };
  if (key === 'invertY') return { ...s, invertY: !s.invertY };
  if (key === 'crashes') return { ...s, crashes: !s.crashes };
  if (key === 'blackouts') return { ...s, blackouts: !s.blackouts };
  if (key === 'effects') return { ...s, effects: !s.effects };
  if (key === 'ego') return { ...s, ego: !s.ego };
  if (key === 'flood') return { ...s, flood: !s.flood };
  if (key === 'season') return { ...s, season: ((s.season + Math.sign(dir) + 4) % 4) as Jahreszeit };
  if (key === 'handling') return { ...s, handling: s.handling ? 0 : 1 };
  if (key === 'rumble') return { ...s, rumble: !s.rumble };
  if (key === 'funk') return { ...s, funk: !s.funk };
  if (key === 'sprecher') return { ...s, sprecher: !s.sprecher };
  if (key === 'mouse') return { ...s, mouse: clampMouse(s.mouse + Math.sign(dir) * MOUSE_STEP, s.mouse) };
  if (key === 'quality') return { ...s, quality: Math.min(2, Math.max(0, s.quality + Math.sign(dir))) as Quality };
  const k = key as 'radio' | 'sfx' | 'motor' | 'sirens' | 'ambient';
  return { ...s, [k]: clamp01(s[k] + dir * VOLUME_STEP, s[k]) };
}

export const settingRows = (s: Settings): { key: keyof Settings; label: string; value: string }[] => [
  { key: 'difficulty', label: 'Schwierigkeit (Schaden, Fahndung, Geldverlust)', value: DIFFICULTIES[s.difficulty].name },
  { key: 'radio', label: 'Radio-Lautstärke', value: `${Math.round(s.radio * 100)} %` },
  { key: 'sprecher', label: 'Sprecher, Funk und Passanten (Stimme des Rechners)', value: s.sprecher ? 'an' : 'nur Text' },
  { key: 'sfx', label: 'Effekte-Lautstärke (gesamt)', value: `${Math.round(s.sfx * 100)} %` },
  { key: 'motor', label: 'Motor', value: `${Math.round(s.motor * 100)} %` },
  { key: 'sirens', label: 'Sirenen und Hubschrauber', value: `${Math.round(s.sirens * 100)} %` },
  { key: 'funk', label: 'Funk der Einsatzkräfte mithören (Bonn)', value: s.funk ? 'an' : 'aus' },
  { key: 'ambient', label: 'Umgebung (Schüsse, Aufprall, Zughorn)', value: `${Math.round(s.ambient * 100)} %` },
  { key: 'shadows', label: 'Schatten', value: s.shadows ? 'an' : 'aus' },
  { key: 'quality', label: 'Grafik (Auflösung, Sichtweite)', value: QUALITY_NAMES[s.quality] },
  { key: 'effects', label: 'Lichteffekte und Farbkorrektur', value: s.effects ? 'an' : 'aus' },
  { key: 'ego', label: 'Kamera (Taste I)', value: s.ego ? 'Ego-Ansicht' : 'Verfolger' },
  { key: 'handling', label: 'Fahrverhalten', value: s.handling ? 'realistisch' : 'klassisch' },
  { key: 'rumble', label: 'Controller-Vibration', value: s.rumble ? 'an' : 'aus' },
  { key: 'mouse', label: 'Mausempfindlichkeit', value: `${Math.round(s.mouse * 100)} %` },
  { key: 'invertY', label: 'Maus: Y-Achse umkehren', value: s.invertY ? 'an' : 'aus' },
  { key: 'season', label: 'Jahreszeit', value: JAHRESZEITEN[s.season] },
  { key: 'flood', label: 'Rhein in Bonn', value: s.flood ? 'Hochwasser' : 'normal' },
  { key: 'crashes', label: 'Zufällige Unfälle im Verkehr', value: s.crashes ? 'an' : 'aus' },
  { key: 'blackouts', label: 'Zufällige Stromausfälle', value: s.blackouts ? 'an' : 'aus' },
];
