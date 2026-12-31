import { money } from '../ui/html';
/**
 * Folgen eines Laden-Überfalls draußen (rein, ohne DOM): Beim Verlassen des Ladens fliehen Passanten vor der Tür und ein
 * Zeuge ruft die Polizei, ein Farbbeutel in der Beute kann platzen (rote Wolke, Beute teils unbrauchbar, Rauchspur und
 * Fahndung bleibt eine Weile), die Streife sperrt den Tatort ab, und kurz danach meldet das Radio den Überfall.
 * Verdrahtung in `main.ts` über `AftermathEnv`.
 */

/** So lange nach der Auszahlung gilt das Verlassen des Ladens noch als Flucht vom Tatort (s). */
export const AFTERMATH_WINDOW = 90;
/** Wahrscheinlichkeit für einen Farbbeutel in der Beute. */
export const DYE_CHANCE = { bank: 0.5, shop: 0.2 } as const;
/** Anteil der Beute, den der Farbbeutel unbrauchbar macht. */
export const DYE_LOSS = 0.4;
/** Dauer der Markierung durch den Farbbeutel (s): rote Rauchspur, Fahndung fällt nicht unter 1 Stern. */
export const DYE_MARK_TIME = 60;
/** Abstand der Rauchwolken der Spur (s). */
export const DYE_TRAIL_STEP = 0.25;
/** Radiomeldung so viele Sekunden nach dem Verlassen. */
export const NEWS_DELAY = 6;
/** Fahndungshitze, unter die die Markierung nicht fallen lässt (8 = 1 Stern). */
export const DYE_HEAT_FLOOR = 8;

export interface AftermathEnv {
  rnd: () => number;
  banner: (text: string) => void;
  /** Passanten im Umkreis fliehen (x, z, Radius, Sekunden). */
  alarm: (x: number, z: number, r: number, secs: number) => void;
  /** Ein Zeuge in der Nähe ruft die Polizei (Passanten-Telefonat), ggf. sieht ein Beamter zu. */
  witness: (x: number, z: number) => void;
  /** Streife zum Tatort, der mit Leitkegeln abgesperrt wird. */
  cordon: (x: number, z: number) => void;
  /** Geld abziehen (Farbbeutel). */
  spend: (amount: number) => void;
  /** Fahndung mindestens auf diese Hitze halten. */
  holdHeat: (heat: number) => void;
  /** Rauchwolke (Farbbeutel-Explosion und Spur). */
  smoke: (x: number, z: number, y: number, color: number) => void;
  /** Dieselbe Meldung im laufenden Radioprogramm. */ radio?: (text: string) => void;
  /** Ortsname für die Radiomeldung (z. B. Straßenname). */
  placeName: (x: number, z: number) => string;
}

export interface RobberyInfo {
  /** Ladentür (Tatort draußen). */
  x: number; z: number;
  /** Anzeigename der Ladenart (z. B. „Kiosk"). */
  label: string;
  loot: number;
  bank: boolean;
  /** Hat der Verkäufer Alarm ausgelöst (Polizei ist schon unterwegs)? */
  alarmed: boolean;
}

export const DYE_COLOR = 0xd0202a;

export function createRobberyAftermath(env: AftermathEnv) {
  let pending: (RobberyInfo & { age: number; dye: boolean }) | null = null;
  let mark = 0, trailT = 0, news: { t: number; text: string } | null = null;
  const api = {
    /** Restzeit der Farbmarkierung (s), 0 = keine. */
    get marked() { return mark; },
    /** Wartet ein Tatort auf das Verlassen des Ladens? */
    get pending() { return !!pending; },
    /** Auszahlung im Laden: Tatort merken, Farbbeutel auswürfeln. */
    robbed(info: RobberyInfo) {
      pending = { ...info, age: 0, dye: env.rnd() < (info.bank ? DYE_CHANCE.bank : DYE_CHANCE.shop) };
    },
    /** Spieler tritt aus einem Laden bei (x, z). Gehört die Tür zum Tatort, beginnen die Folgen draußen. */
    exited(x: number, z: number) {
      const p = pending;
      if (!p || Math.hypot(x - p.x, z - p.z) > 6) return;
      pending = null;
      env.alarm(p.x, p.z, 30, 8);
      env.witness(p.x, p.z);
      env.cordon(p.x, p.z);
      if (p.dye) {
        const lost = Math.round(p.loot * DYE_LOSS);
        env.spend(lost);
        for (let k = 0; k < 6; k++) env.smoke(x + (env.rnd() - 0.5) * 1.6, z + (env.rnd() - 0.5) * 1.6, 0.6 + env.rnd() * 1.2, DYE_COLOR);
        env.banner(`FARBBEUTEL GEPLATZT!  −${money(lost)}`);
        mark = DYE_MARK_TIME; trailT = 0;
        env.holdHeat(DYE_HEAT_FLOOR);
      }
      news = { t: NEWS_DELAY, text: `RADIO: ÜBERFALL – ${p.label}, ${env.placeName(p.x, p.z)}. Täter flüchtig${p.dye ? ', mit Farbe markiert' : ''}.` };
    },
    /** `outside`: Spieler ist nicht in einem Innenraum (nur dann zieht die Rauchspur). */
    update(dt: number, px: number, pz: number, outside = true) {
      if (pending) { pending.age += dt; if (pending.age > AFTERMATH_WINDOW) pending = null; }
      if (mark > 0) {
        mark = Math.max(0, mark - dt);
        env.holdHeat(DYE_HEAT_FLOOR);
        trailT -= dt;
        if (trailT <= 0 && outside) { trailT = DYE_TRAIL_STEP; env.smoke(px, pz, 1.0, DYE_COLOR); }
        if (mark === 0) env.banner('DIE FARBE IST AB');
      }
      if (news) { news.t -= dt; if (news.t <= 0) { env.banner(news.text); env.radio?.(news.text.replace(/^RADIO: ÜBERFALL – /, 'Überfall: ')); news = null; } }
    },
    /** Neustart, Tod, Festnahme: alles verwerfen. */
    reset() { pending = null; mark = 0; news = null; },
  };
  return api;
}
