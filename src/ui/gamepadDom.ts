/** Anbindung des Controllers an den Browser: abfragen, Tastenereignisse erzeugen, Menüfokus und eine kleine Anzeige. Logik in `gamepad.ts`. */
import { PAD_LEGEND, createPadDriver, padAnalog, padLocalize, type PadContext, type PadSnapshot, type PadUi } from './gamepad';

export interface PadDomEnv {
  context(): PadContext;
  /** Wurzel der Menüs (Start, Pause, Einstellungen): dort wandert der Fokus. */
  menuRoot(): HTMLElement;
  paused(): boolean;
  onConnect(): void;
}

export function createGamepad(env: PadDomEnv) {
  let active = false, ctx: PadContext = 'menu';
  let analog = padAnalog(null, ctx), buzz = 0, buzzEnd = 0;
  const badge = document.createElement('div');
  badge.id = 'padinfo';
  const BADGE = 'position:fixed;z-index:60;display:none;padding:6px 12px;border-radius:6px;background:rgba(10,14,20,.85);color:#fff;font:13px/1.5 sans-serif;pointer-events:none;white-space:pre-line;';
  /** Auswahlzeile unten mittig; die Belegung im Pausenmenü links neben den Knöpfen, damit sie keinen verdeckt. */
  const BOTTOM = 'left:50%;bottom:8px;transform:translateX(-50%);max-width:92vw;text-align:center;';
  const SIDE = 'left:12px;top:50%;transform:translateY(-50%);width:calc(50vw - 190px);max-width:320px;min-width:150px;text-align:left;';
  badge.style.cssText = BADGE + BOTTOM;
  document.body.appendChild(badge);
  const style = document.createElement('style');
  style.textContent = 'body.pad button:focus{outline:3px solid #ffd27a;outline-offset:2px}';
  document.head.appendChild(style);

  const setActive = (on: boolean) => { if (on === active) return; active = on; document.body.classList.toggle('pad', on); };
  const buttons = () => [...env.menuRoot().querySelectorAll('button')].filter((b) => b.offsetParent !== null);
  function ui(action: PadUi) {
    if (action === 'weaponPrev' || action === 'weaponNext') { dispatchEvent(new WheelEvent('wheel', { deltaY: action === 'weaponNext' ? 1 : -1 })); return; }
    if (action === 'cursor') return; // Anzeige folgt in `show`
    const list = buttons();
    if (!list.length) return;
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    if (action === 'activate') (list[i] ?? env.menuRoot().querySelector('button.primary') ?? list[0]).dispatchEvent(new MouseEvent('click', { bubbles: true }));
    else list[i < 0 ? 0 : (i + (action === 'next' ? 1 : list.length - 1)) % list.length].focus();
  }
  const driver = createPadDriver({
    key(type, code) {
      const e = new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true });
      Object.defineProperty(e, 'logical', { value: true }); // schon die logische Taste: nicht nach Tastenbelegung übersetzen
      dispatchEvent(e);
    },
    ui,
  });

  function show() {
    const legend = active && ctx === 'menu' && env.paused();
    const text = !active ? '' : ctx === 'shop' || ctx === 'phone' ? `Auswahl: ${driver.cursor} (↑/↓) · A bestätigen · B zurück` : legend ? PAD_LEGEND.join('\n\n') : '';
    if (badge.textContent !== text) { badge.textContent = text; badge.style.cssText = BADGE + (legend ? SIDE : BOTTOM); badge.style.display = text ? 'block' : 'none'; }
  }

  addEventListener('gamepadconnected', () => env.onConnect());
  addEventListener('gamepaddisconnected', () => { driver.reset(); setActive(false); analog = padAnalog(null, ctx); show(); });
  addEventListener('blur', () => driver.reset());
  // echte Tastatur oder Maus: Hinweise wieder für die Tastatur
  addEventListener('keydown', (e) => { if (!(e as KeyboardEvent & { logical?: boolean }).logical) { setActive(false); show(); } });
  addEventListener('mousedown', (e) => { if (e.isTrusted) { setActive(false); show(); } });

  return {
    /** Vibration erlaubt (Einstellungen). */
    vibrate: true,
    get active() { return active; },
    get context() { return ctx; },
    /** Tastennamen in Hinweisen durch Knöpfe ersetzen. */
    localize: (text: string) => padLocalize(text, ctx),
    /** Stufenlose Werte des letzten Abfragens. */
    get analog() { return analog; },
    /** Vibration: starker (tiefer) und schwacher (hoher) Motor 0..1 für `ms`; eine schwächere wartet, bis die laufende vorbei ist. */
    rumble(strong: number, weak: number, ms: number) {
      const now = performance.now(), power = Math.max(strong, weak);
      if (!active || !this.vibrate || power < 0.05 || (now < buzzEnd && power <= buzz)) return;
      const pad = [...(navigator.getGamepads?.() ?? [])].find((g): g is Gamepad => !!g && g.connected !== false);
      const act = pad?.vibrationActuator;
      if (!act?.playEffect) return;
      buzz = power; buzzEnd = now + ms;
      void act.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => {});
    },
    /** Einmal je Bild vor `update` aufrufen. */
    poll() {
      const pad = [...(navigator.getGamepads?.() ?? [])].find((g): g is Gamepad => !!g && g.connected !== false);
      if (!pad) { if (active) { driver.reset(); setActive(false); analog = padAnalog(null, ctx); show(); } return; }
      const snap: PadSnapshot = pad;
      if (snap.buttons.some((b) => b.pressed) || snap.axes.some((a) => Math.abs(a) > 0.35)) setActive(true);
      ctx = env.context();
      if (active) { driver.update(snap, ctx); analog = padAnalog(snap, env.context()); }
      show();
    },
  };
}
