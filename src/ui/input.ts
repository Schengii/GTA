/**
 * Zentrale Tastatureingabe: ein einziger `keydown`-Listener für das Spiel. Zustand (`keys` gehalten, `pressed` seit diesem Bild gedrückt)
 * und alle Tasten-Handler laufen hier in der Reihenfolge, in der sie angemeldet wurden. Rein und ohne DOM testbar (das Ziel wird übergeben).
 */
export interface KeyEventLike { code: string; repeat?: boolean; shiftKey?: boolean; preventDefault(): void }
export interface InputTarget { addEventListener(type: 'keydown' | 'keyup' | 'blur', fn: (e: KeyEventLike) => void): void }
export type KeyHandler = (e: KeyEventLike) => void;

export class Input {
  /** Gerade gehaltene Tasten (`KeyboardEvent.code`). */
  readonly keys = new Set<string>();
  /** Tasten, die seit dem letzten Löschen neu gedrückt wurden (`main.ts` leert sie je Bild). */
  readonly pressed = new Set<string>();
  private handlers: KeyHandler[] = [];
  /** Echte Taste → logische Taste (siehe keymap.ts); `null` = Taste löst nichts aus. */
  private translate: (code: string) => string | null = (c) => c;

  constructor(target: InputTarget) {
    target.addEventListener('keydown', (raw) => {
      const code = this.translate(raw.code);
      if (code === null) return;
      const e: KeyEventLike = code === raw.code ? raw : { code, repeat: raw.repeat, shiftKey: raw.shiftKey, preventDefault: () => raw.preventDefault() };
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      for (const h of this.handlers) h(e);
    });
    target.addEventListener('keyup', (e) => { const code = this.translate(e.code); if (code !== null) this.keys.delete(code); });
    target.addEventListener('blur', () => { this.keys.clear(); });
  }

  /** Setzt die Tastenbelegung; alle Handler und `keys`/`pressed` sehen nur logische Tasten. */
  setTranslator(fn: (code: string) => string | null) { this.translate = fn; this.keys.clear(); }

  /** Meldet einen Handler an; er läuft nach dem Zustand und nach allen früher angemeldeten Handlern. */
  onKeyDown(h: KeyHandler) { this.handlers.push(h); }

  /** Taste „verbrauchen“: sie zählt weder als gehalten noch als neu gedrückt (z. B. wenn ein Menü sie schon benutzt hat). */
  consume(code: string) { this.keys.delete(code); this.pressed.delete(code); }
}

export type KeyGroup = 'Gehen' | 'Auto' | 'Bus' | 'Kampf' | 'Sonst' | 'Entwicklung';
export interface KeyHelp { /** Anzeige, z. B. „WASD“ oder „Umschalt+N“. */ keys: string; /** Kurze Wirkung, so wie sie in README und Hilfe steht. */ action: string; group: KeyGroup; /** In der Hilfe im Spiel (`#help` in index.html) aufgeführt. */ inGameHelp: boolean }

/** Einzige Quelle für die Tastenliste. `index.html` (#help) und `README.md` werden dagegen geprüft (`input.test.ts`). */
export const KEY_HELP: readonly KeyHelp[] = [
  { keys: 'WASD', action: 'laufen', group: 'Gehen', inGameHelp: true },
  { keys: 'Shift', action: 'rennen', group: 'Gehen', inGameHelp: true },
  { keys: 'Leertaste', action: 'springen', group: 'Gehen', inGameHelp: true },
  { keys: 'C', action: 'ducken', group: 'Gehen', inGameHelp: true },
  { keys: 'F', action: 'ein/aus', group: 'Auto', inGameHelp: true },
  { keys: 'W/S', action: 'Gas/Bremse', group: 'Auto', inGameHelp: true },
  { keys: 'A/D', action: 'lenken', group: 'Auto', inGameHelp: true },
  { keys: 'Leertaste', action: 'Handbremse', group: 'Auto', inGameHelp: true },
  { keys: 'Q', action: 'Radio', group: 'Auto', inGameHelp: true },
  { keys: 'J', action: 'Taxi-Dienst', group: 'Auto', inGameHelp: true },
  { keys: 'B', action: 'mitfahren/aussteigen', group: 'Bus', inGameHelp: true },
  { keys: 'Y', action: 'gedrückt: Zeitraffer', group: 'Bus', inGameHelp: true },
  { keys: 'G', action: 'zielen/schießen', group: 'Kampf', inGameHelp: true },
  { keys: '1-5', action: 'Waffe', group: 'Kampf', inGameHelp: true },
  { keys: 'X', action: 'laden', group: 'Kampf', inGameHelp: true },
  { keys: 'V', action: 'Nahkampf', group: 'Kampf', inGameHelp: true },
  { keys: 'P', action: 'Handy', group: 'Sonst', inGameHelp: true },
  { keys: 'Tab', action: 'Waffenmenü', group: 'Sonst', inGameHelp: true },
  { keys: 'E', action: 'Läden', group: 'Sonst', inGameHelp: true },
  { keys: 'K', action: 'Kanister/Pannenhilfe', group: 'Sonst', inGameHelp: true },
  { keys: 'M', action: 'Karte', group: 'Sonst', inGameHelp: true },
  { keys: 'Esc', action: 'Pause', group: 'Sonst', inGameHelp: true },
  { keys: 'H', action: 'Hilfe', group: 'Sonst', inGameHelp: true },
  { keys: 'T', action: 'Zeit vorspulen', group: 'Entwicklung', inGameHelp: false },
  { keys: 'R', action: 'Regen', group: 'Entwicklung', inGameHelp: false },
  { keys: 'F3', action: 'Leistung', group: 'Entwicklung', inGameHelp: false },
  { keys: 'F4', action: 'Trefferkörper anzeigen', group: 'Entwicklung', inGameHelp: false },
  { keys: 'Umschalt+N', action: 'neues Spiel', group: 'Entwicklung', inGameHelp: false },
];
