/** Einstellungen aus dem Pausenmenü (Lautstärke, Schatten). Rein, speichert in einem eigenen Schlüssel. */
export interface Settings { radio: number; sfx: number; /** Motor, Sirenen und Umgebung (Schüsse, Aufprall, Zughorn) einzeln, 0..1 */ motor: number; sirens: number; ambient: number; shadows: boolean }

export const SETTINGS_KEY = 'gta-settings-v1';
export const DEFAULT_SETTINGS: Settings = { radio: 1, sfx: 1, motor: 1, sirens: 1, ambient: 1, shadows: true };
export const VOLUME_STEP = 0.1;

const clamp01 = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, Math.round(v * 10) / 10)) : d);

export function parseSettings(raw: string | null): Settings {
  try {
    const o = raw ? JSON.parse(raw) as Partial<Settings> : {};
    return { radio: clamp01(o.radio, DEFAULT_SETTINGS.radio), sfx: clamp01(o.sfx, DEFAULT_SETTINGS.sfx), motor: clamp01(o.motor, DEFAULT_SETTINGS.motor), sirens: clamp01(o.sirens, DEFAULT_SETTINGS.sirens), ambient: clamp01(o.ambient, DEFAULT_SETTINGS.ambient), shadows: typeof o.shadows === 'boolean' ? o.shadows : DEFAULT_SETTINGS.shadows };
  } catch { return { ...DEFAULT_SETTINGS }; }
}

/** Eine Einstellung ändern: dir = -1 / +1 (Lautstärke in 10-%-Schritten, Schatten schalten um). */
export function changeSetting(s: Settings, key: keyof Settings, dir: number): Settings {
  if (key === 'shadows') return { ...s, shadows: !s.shadows };
  return { ...s, [key]: clamp01(s[key] + dir * VOLUME_STEP, s[key]) };
}

export const settingRows = (s: Settings): { key: keyof Settings; label: string; value: string }[] => [
  { key: 'radio', label: 'Radio-Lautstärke', value: `${Math.round(s.radio * 100)} %` },
  { key: 'sfx', label: 'Effekte-Lautstärke (gesamt)', value: `${Math.round(s.sfx * 100)} %` },
  { key: 'motor', label: 'Motor', value: `${Math.round(s.motor * 100)} %` },
  { key: 'sirens', label: 'Sirenen und Hubschrauber', value: `${Math.round(s.sirens * 100)} %` },
  { key: 'ambient', label: 'Umgebung (Schüsse, Aufprall, Zughorn)', value: `${Math.round(s.ambient * 100)} %` },
  { key: 'shadows', label: 'Schatten', value: s.shadows ? 'an' : 'aus' },
];
