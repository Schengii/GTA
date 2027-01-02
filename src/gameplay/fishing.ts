/**
 * Angeln (rein): Handy → Angeln am Wasser auswerfen, warten, bei „Biss!“ mit E einholen (kurzes Zeitfenster).
 * Acht Arten (je ein Bit in `ProgressData.fishMask`), seltene Arten zahlen mehr. Weggehen bricht ab.
 * Balance (2026-12-09): Erwartungswert rund 19 € je Fang, bei rund 10 s je Wurf etwa 6.800 € pro Stunde, etwa wie die Tagesziele.
 */
export interface FishKind { name: string; value: number; weight: number }
export const FISH: readonly FishKind[] = [
  { name: 'Sardine', value: 4, weight: 30 }, { name: 'Makrele', value: 7, weight: 24 }, { name: 'Dorade', value: 12, weight: 16 },
  { name: 'Wolfsbarsch', value: 20, weight: 11 }, { name: 'Thunfisch', value: 35, weight: 8 }, { name: 'Zackenbarsch', value: 55, weight: 5 },
  { name: 'Schwertfisch', value: 90, weight: 3.5 }, { name: 'Goldener Karpfen', value: 200, weight: 1.5 },
];
export const fishCount = (mask: number) => FISH.reduce((n, _f, i) => n + ((mask >> i) & 1), 0);

export const WAIT_MIN = 3, WAIT_MAX = 9, BITE_WINDOW = 1.2, WALK_AWAY = 4;
export type FishState = 'idle' | 'wait' | 'bite';
export interface FishResult { msg?: string; money?: number; mask?: number; /** Nummer der gefangenen Art */ fish?: number }

/** Wählt eine Art nach Gewicht; `r` in [0, 1). */
export function pickFish(r: number): number {
  const total = FISH.reduce((a, f) => a + f.weight, 0);
  let x = r * total;
  for (let i = 0; i < FISH.length; i++) { x -= FISH[i].weight; if (x < 0) return i; }
  return FISH.length - 1;
}

export function createFishing(rng: () => number = Math.random) {
  let state: FishState = 'idle', t = 0, ox = 0, oz = 0;
  const stop = () => { state = 'idle'; };
  return {
    get state() { return state; },
    /** Angel auswerfen (nur am Wasser): liefert die Meldung. */
    cast(x: number, z: number, nearWater: boolean): string {
      if (state !== 'idle') return 'Die Angel ist schon draußen.';
      if (!nearWater) return 'Hier ist kein Wasser in Reichweite.';
      state = 'wait'; t = WAIT_MIN + rng() * (WAIT_MAX - WAIT_MIN); ox = x; oz = z;
      return 'Angel ausgeworfen. Bei „Biss!“ E drücken.';
    },
    /** Zeile für die Hinweisanzeige, leer wenn nicht geangelt wird. */
    hint(): string { return state === 'wait' ? 'Angeln: warten …' : state === 'bite' ? 'BISS! E drücken!' : ''; },
    update(dt: number, reel: boolean, x: number, z: number, mask: number): FishResult {
      if (state === 'idle') return {};
      if (Math.hypot(x - ox, z - oz) > WALK_AWAY) { stop(); return { msg: 'Angeln abgebrochen.' }; }
      if (state === 'wait') {
        if (reel) { stop(); return { msg: 'Zu früh eingeholt, nichts gebissen.' }; }
        t -= dt;
        if (t <= 0) { state = 'bite'; t = BITE_WINDOW; }
        return {};
      }
      if (reel) {
        stop();
        const i = pickFish(rng()), f = FISH[i], isNew = !((mask >> i) & 1);
        return { msg: `${f.name} gefangen! +${f.value} €${isNew ? ' (neue Art)' : ''}`, money: f.value, mask: mask | (1 << i), fish: i };
      }
      t -= dt;
      if (t <= 0) { stop(); return { msg: 'Der Fisch ist entkommen.' }; }
      return {};
    },
    cancel: stop,
  };
}
