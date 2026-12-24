/** Alles fürs Handy in einem nachgeladenen Teil: Menü, Verdrahtung, Nachrichten, Kamera und Anzeige. `main.ts` importiert nur Typen. */
import { Inbox, PhoneMenu, createJobBoard } from '../gameplay/phone';
import { createNews } from '../gameplay/phoneNews';
import { createPhoneEnv, type PhoneDeps } from '../gameplay/phoneWiring';
import type { Human } from '../npc/human';
import { createPhoneCamera } from './phoneCamera';
import { WALLPAPERS, createPhoneView } from './phone';

export interface KitDeps extends Omit<PhoneDeps, 'jobBoard' | 'prefs' | 'camera'> {
  clock: () => string;
  banner: (t: string) => void;
  /** Blitz über dem Bild und Verschlussgeräusch. */
  flash: () => void;
  ding: () => void;
  /** Spielerfigur, wenn sie das Handy in die Hand nehmen kann (zu Fuß). */
  figure: () => Human | null;
  /** Einnahmen der Unternehmen. */
  earned: () => number;
}
const STORE = 'gta-phone', CALL_TIME = 5;

export function createPhoneKit(deps: KitDeps) {
  let muted = false, wall = 0, callT = 0, drawT = 0, held: Human | null = null;
  try { const p = JSON.parse(localStorage.getItem(STORE) ?? '{}'); muted = p.muted === true; wall = Number.isInteger(p.wall) ? ((p.wall % WALLPAPERS.length) + WALLPAPERS.length) % WALLPAPERS.length : 0; } catch { /* Standard */ }
  const keep = () => { try { localStorage.setItem(STORE, JSON.stringify({ muted, wall })); } catch { /* nur für diese Sitzung */ } };
  const board = createJobBoard(), camera = createPhoneCamera(deps.banner), inbox = new Inbox(deps.clock);
  const env = createPhoneEnv({
    ...deps, jobBoard: board, camera: { shoot: () => { camera.shoot(); deps.flash(); }, cycle: () => camera.cycle(), name: () => camera.filterName, shots: camera.shots },
    prefs: { muted: () => muted, toggleMute: () => { muted = !muted; keep(); }, wallpaper: () => WALLPAPERS[wall][0], nextWallpaper: () => { wall = (wall + 1) % WALLPAPERS.length; keep(); } },
  });
  const call = env.emergency;
  const menu = new PhoneMenu({ ...env, emergency: (k) => { callT = CALL_TIME; return call(k); } }, inbox);
  const view = createPhoneView(menu, {
    clock: deps.clock, wallpaper: () => WALLPAPERS[wall][1],
    battery: () => 1 - ((deps.progress.playSeconds % 3600) / 3600) * 0.85, // lädt nach einer Stunde Spielzeit auf
    call: () => (callT > 0 ? `Leitstelle · 0:0${Math.min(9, Math.floor(CALL_TIME - callT))}` : ''),
  });
  const news = createNews(inbox, { playSeconds: () => deps.progress.playSeconds, jobWait: env.jobWait!, goals: env.goals!, achievements: env.achievements!, cars: env.cars!, weather: env.weather!, earned: deps.earned });
  let live = false, warmed = false;
  inbox.onNew = (m) => { if (!live || muted || menu.open) return; view.notify(m, !!deps.driving()); deps.ding(); };

  return {
    env, menu, view, inbox, news,
    close() { menu.hide(); view.render(); },
    /** Je Bild; `ok`: Spiel läuft und das Handy ist erlaubt. */
    tick(dt: number, ok: boolean) {
      if (ok && !warmed) { warmed = true; view.warm(); }
      live = ok;
      if (menu.open && (!ok || deps.indoors())) this.close();
      if (ok) news.update(dt);
      view.tick(dt);
      callT = menu.open ? Math.max(0, callT - dt) : 0;
      if (menu.open && (drawT -= dt) <= 0) { drawT = 0.25; view.render(); }
      // Figur: liest, telefoniert oder hält die Kamera hoch
      const h = menu.open ? deps.figure() : null;
      if (held && held !== h) held.phone(false);
      held = h;
      h?.phone(true, callT > 0 ? false : view.finder ? true : 'read');
    },
    afterRender(src: HTMLCanvasElement) { camera.afterRender(src, view.finder); },
  };
}
export type PhoneKit = ReturnType<typeof createPhoneKit>;
