/**
 * Maus (aus main.ts ausgelagert): Ein Klick ins Spiel fängt den Zeiger (Pointer Lock), danach dreht jede Bewegung die
 * Kamera; Linksklick schießt (wie G), Rechtsklick zielt. Ohne Sperre (abgelehnt oder Esc) dreht Ziehen die Kamera.
 * Ohne DOM testbar: Ereignisquelle und Zeigersperre kommen über `MouseEnv`.
 */
import { MOUSE_LOOK_HOLD } from '../render/cameraRig';

export interface MouseEnv {
  /** Quelle von mousedown/mouseup/mousemove/contextmenu/blur (im Spiel `window`). */
  target: EventTarget;
  /** Quelle von pointerlockchange (im Spiel `document`). */
  lockTarget: EventTarget;
  /** Zeiger gerade gefangen. */
  locked: () => boolean;
  /** Zeigersperre anfordern (darf scheitern). */
  requestLock: () => void;
  /** Spiel läuft (state === 'playing'). */
  playing: () => boolean;
  /** Mausbewegung in Bogenmaß: dx dreht um die Hochachse, dy neigt (Vorzeichen schon nach `invertY`). */
  look: (dx: number, dy: number) => void;
  /** Empfindlichkeit und Y-Umkehr aus den Einstellungen. */
  sensitivity: () => number;
  invertY: () => boolean;
  /** Zeiger wurde im Spiel freigegeben (Esc): Handy schließen oder pausieren; Rückgabe egal. */
  onLockLost: () => void;
  /** Klickziel gehört zur Oberfläche (Knopf, Handy): kein Schuss, kein Fangen. */
  isUi: (target: EventTarget | null) => boolean;
  now?: () => number;
}

export const MOUSE_SPEED = 0.005;

export function createMouse(env: MouseEnv) {
  const now = env.now ?? (() => performance.now());
  const m = {
    /** Linke Taste gehalten (Abzug). */
    fire: false,
    /** Rechte Taste gehalten (Zielen). */
    aim: false,
    /** Linksklick in diesem Bild (wird vom Spiel nach dem Schuss zurückgesetzt). */
    firePressed: false,
    /** Ziehen ohne Zeigersperre dreht die Kamera. */
    dragging: false,
    /** Sekunden, in denen die Kamera nach einer Mausbewegung nicht von selbst nachdreht (rückwärts gezählt). */
    lookT: 0,
    /** Zeitpunkt, an dem Esc den Zeiger freigab (dasselbe Esc soll die Pause nicht gleich wieder aufheben). */
    lockLostAt: -1e9,
    /** Alle Tasten los, Ziehen beendet. */
    release() { m.dragging = false; m.fire = false; m.aim = false; m.firePressed = false; },
    /** Bildschritt: Haltezeit der Mausbewegung herunterzählen. */
    tick(dt: number) { m.lookT = Math.max(0, m.lookT - dt); },
  };
  const t = env.target;
  t.addEventListener('mousedown', (ev) => {
    const e = ev as MouseEvent;
    if (!env.playing() || env.isUi(e.target)) return;
    if (!env.locked()) { m.dragging = true; if (e.button === 0) env.requestLock(); return; } // erster Klick fängt nur den Zeiger
    if (e.button === 0) { m.fire = true; m.firePressed = true; } else if (e.button === 2) m.aim = true;
  });
  t.addEventListener('mouseup', (ev) => {
    const e = ev as MouseEvent;
    m.dragging = false;
    if (e.button === 0) m.fire = false; else if (e.button === 2) m.aim = false;
  });
  t.addEventListener('contextmenu', (e) => { if (env.playing()) e.preventDefault(); });
  t.addEventListener('blur', () => m.release());
  env.lockTarget.addEventListener('pointerlockchange', () => {
    if (env.locked()) return;
    m.release();
    if (!env.playing()) return;
    m.lockLostAt = now();
    env.onLockLost();
  });
  t.addEventListener('mousemove', (ev) => {
    const e = ev as MouseEvent;
    if (!env.playing() || (!m.dragging && !env.locked())) return;
    const k = MOUSE_SPEED * env.sensitivity();
    env.look(-e.movementX * k, e.movementY * k * (env.invertY() ? -1 : 1));
    if (e.movementX || e.movementY) m.lookT = MOUSE_LOOK_HOLD;
  });
  return m;
}
export type Mouse = ReturnType<typeof createMouse>;
