/**
 * Änderbare Tastenbelegung (rein, ohne DOM). Das Spiel arbeitet überall mit festen „logischen“ Tasten (`KeyP` = Handy usw.);
 * die Belegung übersetzt nur, welche echte Taste welche logische auslöst. So bleibt der Spielcode unverändert.
 * Änderbar sind die Buchstabentasten; Umschalt, Leertaste, Tab, Esc, Enter, Zahlen und F-Tasten bleiben fest.
 */

export const KEYMAP_KEY = 'gta-keys-v1';

/** Wie `qwertzLabel` in `keyHelp.ts` (dort nachgeladen, hier beim Start gebraucht); ein Test hält beide gleich. */
export const qwertzLabel = (code: string) => (code === 'KeyY' ? 'Z' : code === 'KeyZ' ? 'Y' : code.replace(/^Key/, ''));

export interface Rebindable { /** Logische Taste (Standardbelegung), z. B. `KeyP`. */ code: string; /** Wofür sie im Spiel steht. */ label: string }

/** Alle änderbaren Aktionen in der Reihenfolge des Menüs. */
export const REBINDABLE: readonly Rebindable[] = [
  { code: 'KeyW', label: 'Vorwärts / Gas' }, { code: 'KeyS', label: 'Rückwärts / Bremse' },
  { code: 'KeyA', label: 'Links' }, { code: 'KeyD', label: 'Rechts' },
  { code: 'KeyF', label: 'Ein- und aussteigen' }, { code: 'KeyE', label: 'Benutzen (Läden, Türen)' },
  { code: 'KeyG', label: 'Zielen und schießen' }, { code: 'KeyX', label: 'Nachladen' }, { code: 'KeyV', label: 'Nahkampf' },
  { code: 'KeyC', label: 'Ducken und Deckung (zu Fuß), rechts schießen (im Auto)' }, { code: 'KeyZ', label: 'Links schießen (im Auto)' },
  { code: 'KeyQ', label: 'Radio' }, { code: 'KeyJ', label: 'Taxi-Dienst' }, { code: 'KeyB', label: 'Bus mitfahren' },
  { code: 'KeyY', label: 'Zeitraffer im Bus' }, { code: 'KeyP', label: 'Handy' }, { code: 'KeyM', label: 'Karte' },
  { code: 'KeyN', label: 'Nachtsicht' }, { code: 'KeyU', label: 'Sprengladung legen' }, { code: 'KeyO', label: 'Sprengladungen zünden' }, { code: 'KeyL', label: 'Rauchgranate werfen' },
  { code: 'KeyK', label: 'Kanister und Pannenhilfe' }, { code: 'KeyI', label: 'Ego-Ansicht (Ich-Perspektive)' }, { code: 'KeyH', label: 'Hilfe' },
];

/** Logische Taste → echte Taste. Fehlt ein Eintrag, gilt die Standardtaste. */
export type KeyBindings = Record<string, string>;

const LOGICAL = new Set(REBINDABLE.map((r) => r.code));
const isLetterKey = (c: unknown): c is string => typeof c === 'string' && /^Key[A-Z]$/.test(c);

/** Beschriftungen der echten Tastatur (`navigator.keyboard.getLayoutMap()`), sofern der Browser sie liefert. */
let layoutLabels: ReadonlyMap<string, string> | null = null;
export function setKeyLayout(m: ReadonlyMap<string, string> | null) { layoutLabels = m; }

/** Anzeige einer physischen Taste („KeyP“ → „P“): Beschriftung der echten Tastatur, sonst deutsche Tastatur (Y und Z vertauscht). */
export const keyLabel = (code: string) => {
  const l = layoutLabels?.get(code);
  return l && /^[a-zäöüß]$/i.test(l) ? l.toUpperCase() : qwertzLabel(code);
};

/** Echte Taste, die für die logische gilt. */
export const physicalOf = (b: KeyBindings, logical: string) => b[logical] ?? logical;

/** Liest gespeicherte Belegung streng: unbekannte Aktionen, ungültige Tasten und Doppelbelegungen fallen weg. */
export function parseBindings(raw: string | null): KeyBindings {
  try {
    const o = raw ? JSON.parse(raw) as Record<string, unknown> : {};
    const out: KeyBindings = {};
    for (const r of REBINDABLE) {
      const p = o[r.code];
      if (isLetterKey(p) && p !== r.code) out[r.code] = p;
    }
    // Doppelbelegung (zwei Aktionen auf derselben echten Taste) kann nur durch Handarbeit entstehen: ganz verwerfen
    const used = new Set<string>();
    for (const r of REBINDABLE) { const p = physicalOf(out, r.code); if (used.has(p)) return {}; used.add(p); }
    return out;
  } catch { return {}; }
}

export type RebindResult = { ok: true; bindings: KeyBindings } | { ok: false; reason: string };

/** Belegt die Aktion `logical` mit der echten Taste `physical`. Eine Taste, die schon eine andere Aktion auslöst, wird abgelehnt. */
export function rebind(b: KeyBindings, logical: string, physical: string): RebindResult {
  if (!LOGICAL.has(logical)) return { ok: false, reason: 'Diese Aktion ist nicht änderbar.' };
  if (!isLetterKey(physical)) return { ok: false, reason: 'Nur Buchstabentasten sind möglich.' };
  const other = REBINDABLE.find((r) => r.code !== logical && physicalOf(b, r.code) === physical);
  if (other) return { ok: false, reason: `${keyLabel(physical)} ist schon belegt: ${other.label}.` };
  const next = { ...b };
  if (physical === logical) delete next[logical]; else next[logical] = physical;
  return { ok: true, bindings: next };
}

/** Echte Taste → logische Taste. Eine Standardtaste, die jetzt einer anderen Aktion gehört oder frei ist, löst nichts mehr aus (`null`). */
export function translate(b: KeyBindings, physical: string): string | null {
  for (const r of REBINDABLE) if (physicalOf(b, r.code) === physical) return r.code;
  return LOGICAL.has(physical) ? null : physical;
}

export const bindingRows = (b: KeyBindings) => REBINDABLE.map((r) => ({ code: r.code, label: r.label, key: keyLabel(physicalOf(b, r.code)), changed: r.code in b }));

/**
 * Hinweistexte im Spiel nennen Tasten in der Form „E: Läden“ (Buchstabe des Codes vor einem Doppelpunkt). Ersetzt solche Kürzel durch die
 * Beschriftung der aktuell belegten Taste (auch ohne eigene Belegung, wegen Y/Z auf QWERTZ); unbekannte oder nicht änderbare Buchstaben bleiben unverändert.
 */
export function localizeKeys(text: string, b: KeyBindings): string {
  return text.replace(/(^|[\s(·])([A-Z]):/g, (m, pre: string, letter: string) => {
    const code = `Key${letter}`;
    return LOGICAL.has(code) ? `${pre}${keyLabel(physicalOf(b, code))}:` : m;
  });
}
