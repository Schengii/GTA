import type { PlayerStats } from './health';

export type ShopKind = 'food' | 'gun' | 'garage' | 'dealer';

/** Fahrzeuge im Autohaus, gleiche Reihenfolge wie die Artikel (Schlüssel in VEHICLE_SPECS). */
export const DEALER_STOCK = ['bike', 'taxi', 'sedan', 'sport'] as const;
export type DealerVehicle = typeof DEALER_STOCK[number];
/** Höchstzahl gleichzeitig besessener Fahrzeuge. */
export const MAX_OWNED = 5;

export interface ShopItem { label: string; price: number }
export interface ShopDef { name: string; clerk: string; items: ShopItem[] }

export const SHOPS: Record<ShopKind, ShopDef> = {
  food: {
    name: 'Burger-Bude', clerk: 'Verkäuferin',
    items: [{ label: 'Burger: +40 Gesundheit', price: 25 }, { label: 'Großes Menü: +100 Gesundheit', price: 60 }],
  },
  gun: {
    name: 'Waffen & Schutz', clerk: 'Händler',
    items: [{ label: 'Schutzweste: +50 Panzerung', price: 200 }, { label: 'Schnellfeuer-Umbau für die Pistole', price: 400 }],
  },
  garage: {
    name: 'Werkstatt', clerk: 'Mechaniker',
    items: [{ label: 'Reparatur deines letzten Wagens', price: 150 }, { label: 'Neulackierung deines letzten Wagens', price: 50 }],
  },
  dealer: {
    name: 'Autohaus', clerk: 'Verkäufer',
    items: [
      { label: 'Motorrad (schnell, wendig)', price: 1500 },
      { label: 'Taxi (Fahrgäste, Trinkgeld)', price: 2500 },
      { label: 'Limousine (robust)', price: 3000 },
      { label: 'Sportwagen (Höchsttempo)', price: 6500 },
    ],
  },
};

export interface ShopCtx {
  stats: PlayerStats;
  /** Repariert den zuletzt gefahrenen Wagen: 'ok', 'none' (kein Wagen), 'full' (unbeschädigt), 'wrecked'. */
  repair(): 'ok' | 'none' | 'full' | 'wrecked';
  recolor(): boolean;
  /** Liefert ein Fahrzeug vor die Ladentür; false, wenn kein Platz mehr ist. */
  deliver?(vehicle: DealerVehicle): boolean;
}

export interface BuyResult { ok: boolean; msg: string }

/** Kauft Artikel `index` im Laden `kind`. Prüft zuerst, ob der Kauf sinnvoll ist, erst dann wird gezahlt. */
export function buy(kind: ShopKind, index: number, ctx: ShopCtx): BuyResult {
  const item = SHOPS[kind].items[index];
  if (!item) return { ok: false, msg: 'Diesen Artikel gibt es nicht.' };
  const { stats } = ctx;
  if (stats.money < item.price) return { ok: false, msg: 'Nicht genug Geld.' };
  const pay = () => { stats.money -= item.price; };

  if (kind === 'dealer') {
    if (!ctx.deliver) return { ok: false, msg: 'Kein Lieferservice verfügbar.' };
    if (!ctx.deliver(DEALER_STOCK[index])) return { ok: false, msg: `Dein Parkplatz ist voll (höchstens ${MAX_OWNED} Fahrzeuge).` };
    pay();
    return { ok: true, msg: 'Verkauft! Der Wagen steht vor der Tür.' };
  }

  if (kind === 'food') {
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Du bist topfit, kein Hunger.' };
    pay();
    stats.heal(index === 0 ? 40 : 100);
    return { ok: true, msg: 'Lecker. Gesundheit aufgefüllt.' };
  }
  if (kind === 'gun') {
    if (index === 0) {
      if (stats.armor >= 100) return { ok: false, msg: 'Deine Weste ist noch intakt.' };
      pay();
      stats.addArmor(50);
      return { ok: true, msg: 'Weste angelegt.' };
    }
    if (stats.rapid) return { ok: false, msg: 'Die Pistole ist schon umgebaut.' };
    pay();
    stats.rapid = true;
    return { ok: true, msg: 'Pistole feuert jetzt schneller.' };
  }
  if (index === 0) {
    const r = ctx.repair();
    if (r === 'none') return { ok: false, msg: 'Du hast keinen Wagen hier.' };
    if (r === 'full') return { ok: false, msg: 'Dein Wagen ist unbeschädigt.' };
    if (r === 'wrecked') return { ok: false, msg: 'Totalschaden. Da hilft nur ein neuer Wagen.' };
    pay();
    return { ok: true, msg: 'Wagen repariert.' };
  }
  if (!ctx.recolor()) return { ok: false, msg: 'Du hast keinen Wagen hier.' };
  pay();
  return { ok: true, msg: 'Neue Farbe, neuer Look.' };
}
