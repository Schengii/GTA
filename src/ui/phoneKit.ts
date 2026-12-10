/** Alles fürs Handy in einem nachgeladenen Teil: Menü, Verdrahtung und Anzeige. `main.ts` importiert nur Typen. */
import { PhoneMenu, createJobBoard } from '../gameplay/phone';
import { createPhoneEnv, type PhoneDeps } from '../gameplay/phoneWiring';
import { createPhoneView } from './phone';

export function createPhoneKit(deps: Omit<PhoneDeps, 'jobBoard'>, clock: () => string) {
  const env = createPhoneEnv({ ...deps, jobBoard: createJobBoard() });
  const menu = new PhoneMenu(env);
  const view = createPhoneView(menu, clock, () => {});
  return { env, menu, view };
}
export type PhoneKit = ReturnType<typeof createPhoneKit>;
