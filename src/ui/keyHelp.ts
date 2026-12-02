/**
 * Einzige Quelle für die Tastenliste. Daraus entstehen die Hilfe im Spiel (`#help` in index.html) und der Abschnitt „Steuerung“ in
 * README.md. Neu erzeugen: `npm run docs:keys`; `keyHelp.test.ts` schlägt fehl, wenn beides von der Tabelle abweicht.
 * Nur Typ-Annotationen, keine Klassen oder Enums: das Skript `scripts/sync-keys.mjs` lädt die Datei direkt mit Node.
 */
export type KeyGroup = 'Gehen' | 'Auto' | 'Bus' | 'Kampf' | 'Sonst' | 'Entwicklung';

export interface KeyHelp {
  /** Anzeige, z. B. „WASD“ oder „Umschalt+N“. */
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
  { keys: 'Leertaste', action: 'springen', group: 'Gehen', inGameHelp: true },
  { keys: 'C', action: 'ducken', group: 'Gehen', inGameHelp: true },
  { keys: 'Maus ziehen', action: 'Kamera drehen', group: 'Gehen', inGameHelp: false },
  { keys: 'F', action: 'ein/aus', group: 'Auto', inGameHelp: true },
  { keys: 'W/S', action: 'Gas/Bremse', group: 'Auto', inGameHelp: true },
  { keys: 'A/D', action: 'lenken', group: 'Auto', inGameHelp: true },
  { keys: 'Leertaste', action: 'Handbremse', group: 'Auto', inGameHelp: true },
  { keys: 'Q', action: 'Radio', group: 'Auto', inGameHelp: true },
  { keys: 'J', action: 'Taxi- oder Einsatzdienst', group: 'Auto', inGameHelp: true },
  { keys: 'B', action: 'mitfahren/aussteigen', group: 'Bus', inGameHelp: true },
  { keys: 'Y', action: 'gedrückt: Zeitraffer', group: 'Bus', inGameHelp: true },
  { keys: 'G', action: 'zielen/schießen (im Auto: G vorn, Z links, C rechts)', group: 'Kampf', inGameHelp: true },
  { keys: '1-5', action: 'Waffe', group: 'Kampf', inGameHelp: true },
  { keys: 'Mausrad', action: 'Waffe wählen', group: 'Kampf', inGameHelp: false },
  { keys: 'X', action: 'laden', group: 'Kampf', inGameHelp: true },
  { keys: 'V', action: 'Nahkampf (Fäuste: Gerade, Gerade, Tritt)', group: 'Kampf', inGameHelp: true, text: 'V Nahkampf' },
  { keys: 'P', action: 'Handy (Notruf, Taxi, Wagen holen, Bank, Navi)', group: 'Sonst', inGameHelp: true },
  { keys: 'Tab', action: 'Waffenmenü', group: 'Sonst', inGameHelp: true },
  { keys: 'E', action: 'Läden betreten, Dialog', group: 'Sonst', inGameHelp: true, text: 'E Läden' },
  { keys: 'Enter', action: 'Dialog weiter', group: 'Sonst', inGameHelp: false },
  { keys: 'K', action: 'Kanister/Pannenhilfe', group: 'Sonst', inGameHelp: true },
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
export function helpHtml(table: readonly KeyHelp[] = KEY_HELP): string {
  return GROUPS.map((g) => ({ g, items: table.filter((k) => k.group === g && k.inGameHelp) }))
    .filter((x) => x.items.length > 0)
    .map((x) => `<b>${x.g}:</b> ${x.items.map((k) => k.text ?? `${k.keys} ${k.action}`).join(', ')}`)
    .join('<br>') + '<br><i>Standardtasten; Buchstaben änderbar unter Pause › Einstellungen › Tastenbelegung</i>';
}

/** Abschnitt „Steuerung“ im README: eine Tabelle je Tastenliste, einschließlich der Entwicklungstasten. */
export function keysMarkdown(table: readonly KeyHelp[] = KEY_HELP): string {
  const rows = table.map((k) => `| ${k.keys} | ${k.action} | ${k.group} |`);
  return ['| Taste | Wirkung | Bereich |', '| --- | --- | --- |', ...rows].join('\n');
}

export const README_KEYS_START = '<!-- KEYS:START (erzeugt aus src/ui/keyHelp.ts, npm run docs:keys) -->';
export const README_KEYS_END = '<!-- KEYS:END -->';
