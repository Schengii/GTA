/** Hülle um das nachgeladene Unternehmen: leer, bis `attach` es einsetzt; ein früh geladener Spielstand wartet (aus `main.ts` ausgelagert). */
import type { BusinessRun, Foe } from './businessWiring';
import type { Business, BusinessSave } from './business';

export function createBusinessShell() {
  let impl: BusinessRun | null = null, saved: unknown, parse: ((x: unknown) => Business) | null = null;
  const none = { owned: [], earned: 0, defended: 0 } as unknown as Business;
  const run = {
    get biz(): Business { return impl?.biz ?? none; },
    owns: (k: Parameters<BusinessRun['owns']>[0]) => impl?.owns(k) ?? false,
    update: (dt: number) => impl?.update(dt),
    foes: (): Foe[] => impl?.foes() ?? [],
    selfDefense: (x: number, z: number) => impl?.selfDefense(x, z) ?? false,
    mapDots: (flash: boolean): ReturnType<BusinessRun['mapDots']> => impl?.mapDots(flash) ?? [],
    overviewItems: (...a: Parameters<BusinessRun['overviewItems']>): ReturnType<BusinessRun['overviewItems']> => impl?.overviewItems(...a) ?? [],
    shopItems: (...a: Parameters<BusinessRun['shopItems']>): ReturnType<BusinessRun['shopItems']> => impl?.shopItems(...a) ?? [],
    get robbers() { return impl?.robbers ?? []; },
    /** Spielstand des Unternehmens (bis zum Nachladen der unveränderte geladene Stand). */
    save: (): BusinessSave => (impl ? impl.biz.toJSON() : (saved as BusinessSave | undefined) ?? { owned: [], earned: 0, defended: 0 }),
    load: (x: unknown) => { saved = x; if (impl && parse) Object.assign(impl.biz, parse(x)); },
  };
  /** Das nachgeladene Unternehmen einsetzen und einen wartenden Spielstand einspielen. */
  function attach(real: BusinessRun, parser: (x: unknown) => Business) {
    parse = parser; impl = real;
    Object.assign(real.biz, parser(saved));
  }
  return { run, attach };
}
