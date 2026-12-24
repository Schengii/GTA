/**
 * Controller-Steuerung (rein, ohne DOM). Der Controller löst dieselben logischen Tasten aus wie die Tastatur, so bleiben Läden,
 * Handy, Dialoge und Menüs unverändert. Nur Laufen, Lenken, Gas und Kamera kommen zusätzlich stufenlos (`padAnalog`).
 * Belegung nach dem üblichen Standard-Layout (Xbox-Bezeichnungen).
 */
export type PadContext = 'menu' | 'map' | 'dialogue' | 'shop' | 'phone' | 'air' | 'car' | 'foot';
export interface PadSnapshot { axes: readonly number[]; buttons: readonly { pressed: boolean; value: number }[] }
/** Aktionen, die keine Taste sind: Menüfokus, Waffenwechsel, Auswahlzeiger in Läden und Handy. */
export type PadUi = 'prev' | 'next' | 'activate' | 'weaponPrev' | 'weaponNext' | 'cursor';

export const BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Ansicht', 'Menü', 'L3', 'R3', '↑', '↓', '←', '→'] as const;
export type Button = typeof BUTTONS[number];
type Map_ = Partial<Record<Button, string>>;

const LIST: Map_ = { A: '@choose', '↑': '@prev', '←': '@prev', '↓': '@next', '→': '@next' };
/** Taste je Knopf und Lage. Werte mit `@` sind Aktionen ohne Taste. */
export const PAD_MAP: Record<PadContext, Map_> = {
  foot: { A: 'ShiftLeft', B: 'KeyV', X: 'Space', Y: 'KeyF', LB: 'Tab', RB: 'KeyE', LT: 'KeyX', RT: 'KeyG', Ansicht: 'KeyM', Menü: 'Escape', L3: 'KeyC', R3: 'KeyB', '↑': 'KeyP', '↓': 'KeyK', '←': '@weaponPrev', '→': '@weaponNext' },
  car: { A: 'Space', B: 'KeyQ', X: 'KeyG', Y: 'KeyF', LB: 'KeyZ', RB: 'KeyC', LT: 'KeyS', RT: 'KeyW', Ansicht: 'KeyM', Menü: 'Escape', L3: 'KeyI', R3: 'KeyB', '↑': 'KeyP', '↓': 'KeyK', '←': 'KeyJ', '→': 'KeyE' },
  air: { A: 'Space', RT: 'Space', LT: 'ShiftLeft', B: 'KeyC', Y: 'KeyF', X: 'KeyG', RB: 'KeyB', LB: 'KeyE', Ansicht: 'KeyM', Menü: 'Escape' },
  dialogue: { A: 'Enter', X: 'Enter', Menü: 'Escape' },
  shop: { ...LIST, B: 'KeyE', Menü: 'KeyE' },
  phone: { ...LIST, B: 'Backspace', Y: 'KeyP', Menü: 'KeyP' },
  menu: { A: '@activate', B: 'Escape', Menü: 'Escape', '↑': '@prev', '←': '@prev', '↓': '@next', '→': '@next' },
  map: { B: 'Escape', Ansicht: 'KeyM', Menü: 'Escape' },
};

export const STICK_DEAD = 0.18, STICK_KEY = 0.45, TRIGGER_ON = 0.3;

/** Radiale Totzone, danach auf 0..1 gestreckt. */
export function stick(x: number, y: number): { x: number; y: number } {
  const m = Math.hypot(x, y);
  if (m <= STICK_DEAD) return { x: 0, y: 0 };
  const k = Math.min(1, (m - STICK_DEAD) / (1 - STICK_DEAD)) / m;
  return { x: x * k, y: y * k };
}

const value = (s: PadSnapshot, b: Button) => { const x = s.buttons[BUTTONS.indexOf(b)]; return !x ? 0 : Math.max(x.value, x.pressed ? 1 : 0); };
const isDown = (s: PadSnapshot, b: Button) => (b === 'LT' || b === 'RT' ? value(s, b) > TRIGGER_ON : !!s.buttons[BUTTONS.indexOf(b)]?.pressed);

/** Stufenlose Werte; nur zu Fuß, im Auto und in der Luft wirksam. `moveY` ist wie am Stick nach unten positiv. */
export function padAnalog(s: PadSnapshot | null, ctx: PadContext) {
  const zero = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, throttle: 0 };
  if (!s || (ctx !== 'foot' && ctx !== 'car' && ctx !== 'air')) return zero;
  const l = stick(s.axes[0] ?? 0, s.axes[1] ?? 0), r = stick(s.axes[2] ?? 0, s.axes[3] ?? 0);
  return {
    moveX: l.x, moveY: ctx === 'car' ? 0 : l.y, lookX: r.x, lookY: ctx === 'air' ? 0 : r.y, // in der Luft steuert der rechte Stick die Nase
    throttle: ctx === 'car' ? value(s, 'RT') - value(s, 'LT') : 0,
  };
}

/** Stickrichtungen, die in dieser Lage wie Tasten wirken. */
function stickKeys(s: PadSnapshot, ctx: PadContext): [string, string][] {
  const [lx = 0, ly = 0, , ry = 0] = s.axes, out: [string, string][] = [];
  const add = (on: boolean, id: string, target: string) => { if (on) out.push([id, target]); };
  if (ctx === 'foot' || ctx === 'air' || ctx === 'car') {
    add(lx < -STICK_KEY, 'ls←', 'KeyA'); add(lx > STICK_KEY, 'ls→', 'KeyD');
    if (ctx !== 'car') { add(ly < -STICK_KEY, 'ls↑', 'KeyW'); add(ly > STICK_KEY, 'ls↓', 'KeyS'); }
    if (ctx === 'air') { add(ry < -STICK_KEY, 'rs↑', 'ArrowUp'); add(ry > STICK_KEY, 'rs↓', 'ArrowDown'); }
  } else if (ctx === 'menu' || ctx === 'shop' || ctx === 'phone') {
    add(ly < -0.6, 'ls↑', '@prev'); add(ly > 0.6, 'ls↓', '@next');
  }
  return out;
}

export interface PadOut { key(type: 'keydown' | 'keyup', code: string): void; ui(action: PadUi, cursor: number): void }

/** Macht aus Momentaufnahmen Tastenereignisse. Wechselt die Lage, zählen noch gehaltene Knöpfe erst nach dem Loslassen wieder. */
export function createPadDriver(out: PadOut) {
  const held = new Map<string, string>(); // Quelle (Knopf oder Stickrichtung) → ausgelöstes Ziel ('' = ohne Wirkung)
  let context: PadContext | null = null, cursor = 1;
  const isKey = (t: string) => t !== '' && !t.startsWith('@');
  const used = (code: string) => [...held.values()].includes(code);
  function drop(id: string) {
    const t = held.get(id)!;
    held.delete(id);
    if (isKey(t) && !used(t)) out.key('keyup', t);
  }
  function press(id: string, t: string) {
    if (isKey(t) && !used(t)) out.key('keydown', t);
    held.set(id, t);
    if (t === '@choose') { out.key('keydown', `Digit${cursor}`); out.key('keyup', `Digit${cursor}`); }
    else if ((t === '@prev' || t === '@next') && (context === 'shop' || context === 'phone')) { cursor = (cursor - 1 + (t === '@next' ? 1 : 8)) % 9 + 1; out.ui('cursor', cursor); }
    else if (t.startsWith('@')) out.ui(t.slice(1) as PadUi, cursor);
  }
  return {
    get cursor() { return cursor; },
    update(s: PadSnapshot | null, ctx: PadContext) {
      if (ctx !== context) {
        for (const id of [...held.keys()]) { drop(id); if (BUTTONS.includes(id as Button)) held.set(id, ''); }
        context = ctx; cursor = 1;
      }
      const active = new Map<string, string>();
      if (s) {
        for (const b of BUTTONS) if (isDown(s, b)) active.set(b, PAD_MAP[ctx][b] ?? '');
        for (const [id, t] of stickKeys(s, ctx)) active.set(id, t);
      }
      for (const id of [...held.keys()]) if (!active.has(id)) drop(id);
      for (const [id, t] of active) if (!held.has(id)) press(id, t);
    },
    /** Alles loslassen (Fenster verliert den Fokus, Controller getrennt). */
    reset() { for (const id of [...held.keys()]) drop(id); context = null; },
  };
}

/** Hinweistexte („E: Läden“) nennen den Knopf, der in dieser Lage die Taste auslöst; ohne Knopf bleibt der Buchstabe. */
export function padLocalize(text: string, ctx: PadContext): string {
  return text.replace(/(^|[\s(·])([A-Z]):/g, (m, pre: string, letter: string) => {
    const b = BUTTONS.find((x) => PAD_MAP[ctx][x] === `Key${letter}`);
    return b ? `${pre}${b}:` : m;
  });
}

/** Kurzbelegung für die Anzeige im Pausenmenü. */
export const PAD_LEGEND: readonly string[] = [
  'Zu Fuß: Sticks laufen/Kamera · A rennen · X springen · Y Auto · B Nahkampf · RB benutzen · RT zielen/schießen · LT nachladen',
  'LB Waffenmenü · ←/→ Waffe · ↑ Handy · ↓ Kanister · L3 ducken · R3 Bus · Ansicht Karte',
  'Auto: RT Gas · LT Bremse · A Handbremse · X/LB/RB schießen · B Radio · ← Taxi/Einsatz · → benutzen · im Militärflugzeug LB Einsätze',
  'Läden und Handy: ↑/↓ Nummer wählen · A bestätigen · B zurück',
];
