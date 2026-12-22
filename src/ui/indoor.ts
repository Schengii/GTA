/** Alles, was es nur im Innenraum braucht (nachgeladen mit `world/interior.ts`, siehe `loadInterior` in main.ts): Menüs, Kaufkontext, Türhinweise. */
export { homeItems, HOME_TITLES } from './homeMenu';
export { homeMenuHtml, shopMenuHtml } from './shopMenu';
export { createShopCtx } from './shopContext';
export { interiorStep } from '../gameplay/interiorActions';
