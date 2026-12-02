/**
 * Zentrale Tastatureingabe: ein einziger `keydown`-Listener für das Spiel. Zustand (`keys` gehalten, `pressed` seit diesem Bild gedrückt)
 * und alle Tasten-Handler laufen hier in der Reihenfolge, in der sie angemeldet wurden. Rein und ohne DOM testbar (das Ziel wird übergeben).
 */
export interface KeyEventLike { code: string; repeat?: boolean; shiftKey?: boolean; /** Schon eine logische Taste (Controller): nicht übersetzen. */ logical?: boolean; preventDefault(): void }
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
      const code = raw.logical ? raw.code : this.translate(raw.code);
      if (code === null) return;
      const e: KeyEventLike = code === raw.code ? raw : { code, repeat: raw.repeat, shiftKey: raw.shiftKey, preventDefault: () => raw.preventDefault() };
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      for (const h of this.handlers) h(e);
    });
    target.addEventListener('keyup', (e) => { const code = e.logical ? e.code : this.translate(e.code); if (code !== null) this.keys.delete(code); });
    target.addEventListener('blur', () => { this.keys.clear(); });
  }

  /** Setzt die Tastenbelegung; alle Handler und `keys`/`pressed` sehen nur logische Tasten. */
  setTranslator(fn: (code: string) => string | null) { this.translate = fn; this.keys.clear(); }

  /** Meldet einen Handler an; er läuft nach dem Zustand und nach allen früher angemeldeten Handlern. */
  onKeyDown(h: KeyHandler) { this.handlers.push(h); }

  /** Taste „verbrauchen“: sie zählt weder als gehalten noch als neu gedrückt (z. B. wenn ein Menü sie schon benutzt hat). */
  consume(code: string) { this.keys.delete(code); this.pressed.delete(code); }
}
