/**
 * Einzige Quelle für die Tastenliste. Daraus entstehen die Hilfe im Spiel (`#help` in index.html) und der Abschnitt „Steuerung“ in
 * README.md. Neu erzeugen: `npm run docs:keys`; `keyHelp.test.ts` schlägt fehl, wenn beides von der Tabelle abweicht.
 * Nur Typ-Annotationen, keine Klassen oder Enums: das Skript `scripts/sync-keys.mjs` lädt die Datei direkt mit Node.
 */
export type KeyGroup = 'Gehen' | 'Auto' | 'Bus' | 'Kampf' | 'Sonst' | 'Entwicklung';

/**
 * Beschriftung einer physischen Taste (`KeyboardEvent.code`) auf der deutschen Tastatur (QWERTZ): Y und Z sind gegenüber den Codes vertauscht.
 * Das Spiel liest physische Codes; ohne diese Umrechnung stünde in der Hilfe „Z“ für die Taste, auf der „Y“ steht.
 */
export const QWERTZ_LABELS: Readonly<Record<string, string>> = { KeyY: 'Z', KeyZ: 'Y' };
export const qwertzLabel = (code: string) => QWERTZ_LABELS[code] ?? code.replace(/^Key/, '');
/** Ersetzt Platzhalter wie `{KeyY}` durch die Beschriftung der Taste (Vorgabe: deutsche Tastatur). */
export const fillKeys = (text: string, label: (code: string) => string = qwertzLabel) => text.replace(/\{(Key[A-Z])\}/g, (_m, c: string) => label(c));

export interface KeyHelp {
  /** Anzeige, z. B. „WASD“ oder „Umschalt+N“; Tasten, deren Beschriftung von der Tastatur abhängt, als Platzhalter `{KeyY}`. */
  keys: string;
  /** Wirkung, so wie sie im README steht. */
  action: string;
  group: KeyGroup;
  /** In der Hilfe im Spiel aufgeführt. */
  inGameHelp: boolean;
  /** Text in der Hilfe im Spiel, wenn er von „Taste Wirkung“ abweicht. */
  text?: string;
}

export const KEY_HELP: readonly KeyHelp[] = [
  { keys: 'WASD', action: 'laufen und fahren', group: 'Gehen', inGameHelp: true, text: 'WASD' },
  { keys: 'Shift', action: 'rennen', group: 'Gehen', inGameHelp: true },
  { keys: 'Leertaste', action: 'springen, vor Mauern, Zäunen und Autos klettern', group: 'Gehen', inGameHelp: true, text: 'Leertaste springen/klettern' },
  { keys: 'C', action: 'halten: ducken, antippen: an Wand oder Auto in Deckung', group: 'Gehen', inGameHelp: true, text: 'C ducken (antippen: Deckung)' },
  { keys: 'Maus', action: 'Kamera drehen (Klick ins Spiel fängt den Zeiger, Esc gibt ihn frei; sonst ziehen)', group: 'Gehen', inGameHelp: true, text: 'Maus Kamera' },
  { keys: 'F', action: 'ein/aus', group: 'Auto', inGameHelp: true },
  { keys: 'W/S', action: 'Gas/Bremse', group: 'Auto', inGameHelp: true },
  { keys: 'A/D', action: 'lenken', group: 'Auto', inGameHelp: true },
  { keys: 'Leertaste', action: 'Handbremse', group: 'Auto', inGameHelp: true },
  { keys: 'Q', action: 'Radio', group: 'Auto', inGameHelp: true },
  { keys: 'J', action: 'Taxi- oder Einsatzdienst', group: 'Auto', inGameHelp: true },
  { keys: 'V', action: 'Ego-Ansicht am Steuer ein/aus', group: 'Auto', inGameHelp: true, text: 'V Ego-Ansicht' },
  { keys: 'B', action: 'mitfahren/aussteigen', group: 'Bus', inGameHelp: true },
  { keys: 'Umschalt+B', action: 'ohne Fahrschein einsteigen', group: 'Bus', inGameHelp: true },
  { keys: '{KeyY}', action: 'gedrückt: Zeitraffer', group: 'Bus', inGameHelp: true },
  { keys: 'V', action: 'beim Mitfahren: Fensterblick ein/aus', group: 'Bus', inGameHelp: true },
  { keys: 'G', action: 'zielen/schießen (im Auto: G vorn, {KeyZ} links, C rechts)', group: 'Kampf', inGameHelp: true },
  { keys: 'Linksklick', action: 'schießen', group: 'Kampf', inGameHelp: true },
  { keys: 'Rechtsklick', action: 'zielen (im Auto: frei aus dem Fenster in Blickrichtung)', group: 'Kampf', inGameHelp: true },
  { keys: 'G / B', action: 'Militärflugzeug: Bordkanone / Rakete (auch Links-/Rechtsklick)', group: 'Kampf', inGameHelp: true },
  { keys: 'E', action: 'Militärflugzeug auf der Basis abgestellt: Einsätze wählen', group: 'Kampf', inGameHelp: false },
  { keys: '1-0', action: 'Waffe', group: 'Kampf', inGameHelp: true },
  { keys: 'Mausrad', action: 'Waffe wählen', group: 'Kampf', inGameHelp: false },
  { keys: 'X', action: 'laden', group: 'Kampf', inGameHelp: true },
  { keys: 'V', action: 'Nahkampf (Fäuste: Gerade, Gerade, Tritt)', group: 'Kampf', inGameHelp: true, text: 'V Nahkampf' },
  { keys: 'P', action: 'Handy (Notruf, Taxi, Garage, Bank, Nachrichten, Navi)', group: 'Sonst', inGameHelp: true },
  { keys: 'Tab', action: 'Waffenmenü', group: 'Sonst', inGameHelp: true },
  { keys: 'E', action: 'Läden betreten, Dialog', group: 'Sonst', inGameHelp: true, text: 'E Läden' },
  { keys: 'Enter', action: 'Dialog weiter', group: 'Sonst', inGameHelp: false },
  { keys: 'K', action: 'Kanister/Pannenhilfe', group: 'Sonst', inGameHelp: true },
  { keys: 'N', action: 'Nachtsicht ein/aus (Gerät aus dem Kommando)', group: 'Sonst', inGameHelp: true },
  { keys: 'U / O', action: 'Sprengladung legen / alle zünden (bis 120 m)', group: 'Sonst', inGameHelp: true },
  { keys: 'L', action: 'Rauchgranate werfen (verdeckt vor der Polizei)', group: 'Sonst', inGameHelp: true },
  { keys: 'I', action: 'Ego-Ansicht ein/aus (zu Fuß, in Räumen, im Fahrzeug, im Flugzeug; auch in den Einstellungen)', group: 'Sonst', inGameHelp: true, text: 'I Ego-Ansicht' },
  { keys: 'M', action: 'Karte', group: 'Sonst', inGameHelp: true },
  { keys: 'Esc', action: 'Pause', group: 'Sonst', inGameHelp: true },
  { keys: 'H', action: 'Hilfe schließen', group: 'Sonst', inGameHelp: true },
  { keys: 'T', action: 'Zeit vorspulen (nur Dev-Modus)', group: 'Entwicklung', inGameHelp: false },
  { keys: 'R', action: 'Regen (nur Dev-Modus)', group: 'Entwicklung', inGameHelp: false },
  { keys: 'F3', action: 'Leistung anzeigen', group: 'Entwicklung', inGameHelp: false },
  { keys: 'F4', action: 'Trefferkörper anzeigen (nur Dev-Modus)', group: 'Entwicklung', inGameHelp: false },
  { keys: 'Umschalt+N', action: 'Spielstand sofort löschen (nur Dev-Modus)', group: 'Entwicklung', inGameHelp: false },
];

const GROUPS: readonly KeyGroup[] = ['Gehen', 'Auto', 'Bus', 'Kampf', 'Sonst', 'Entwicklung'];

/** Inhalt von `#help`: eine Zeile je Gruppe („Gruppe: Taste Wirkung, …“), ohne Entwicklungstasten. */
export function helpHtml(table: readonly KeyHelp[] = KEY_HELP, label: (code: string) => string = qwertzLabel): string {
  return GROUPS.map((g) => ({ g, items: table.filter((k) => k.group === g && k.inGameHelp) }))
    .filter((x) => x.items.length > 0)
    .map((x) => `<b>${x.g}:</b> ${x.items.map((k) => fillKeys(k.text ?? `${k.keys} ${k.action}`, label)).join(', ')}`)
    .join('<br>') + '<br><i>Standardtasten; Buchstaben änderbar unter Pause › Einstellungen › Tastenbelegung</i>';
}

/** Abschnitt „Steuerung“ im README: eine Tabelle je Tastenliste, einschließlich der Entwicklungstasten. */
export function keysMarkdown(table: readonly KeyHelp[] = KEY_HELP): string {
  const rows = table.map((k) => fillKeys(`| ${k.keys} | ${k.action} | ${k.group} |`));
  return ['| Taste | Wirkung | Bereich |', '| --- | --- | --- |', ...rows].join('\n');
}

export const README_KEYS_START = '<!-- KEYS:START (erzeugt aus src/ui/keyHelp.ts, npm run docs:keys) -->';
export const README_KEYS_END = '<!-- KEYS:END -->';
