/**
 * Bausteine, die erst gebraucht werden, wenn wirklich gespielt wird: Kampf, Aktionen zu Fuß, Mitfahrt, Kartenpunkte, Ladenmenüs, Statistik.
 * `main.ts` lädt sie gleich nach dem Start in einem Stück nach (`kit`), damit das Startmenü früher erscheint. Dort nur `import type`.
 */
export { createBulletHits } from './combat/bulletWiring';
export { createPlayerFire } from './combat/playerFire';
export { createFahrkarten } from './gameplay/fahrkartenWiring';
export { createFootActions } from './gameplay/footActions';
export { interiorStep } from './gameplay/interiorActions';
export { createParkour } from './gameplay/parkour';
export { createRiding } from './gameplay/ridingWiring';
export { buy } from './gameplay/shopBuy';
export { bigMapDots, minimapDots } from './ui/mapDots';
export { createShopCtx } from './ui/shopContext';
export { homeMenuHtml, shopMenuHtml } from './ui/shopMenu';
export { statRows } from './ui/statRows';
