import { esc } from './html';
import { biomeAt, highwayDist, roadDistance } from '../world/terrain';
import { CITY_NAME, districtAt, streetAt } from '../world/names';

const WILD_NAME: Record<string, string> = { desert: 'Wüste', hills: 'Hügelland', beach: 'Strand', sea: 'Meer' };

/** Ortsanzeige (Straße und Bezirk): erscheint beim Wechsel 4 s lang, im Innenraum ausgeblendet. */
export function createPlaceLabel(el: HTMLElement) {
  let key = '', hideAt = 0;
  return function update(x: number, z: number, inInterior: boolean) {
    const biome = biomeAt(x, z), wild = biome !== 'city';
    const onRoad = biome !== 'sea'; // im Meer gibt es keine Straße
    const street = wild ? (onRoad && highwayDist(x, z) < 12 ? 'Autobahn A1' : onRoad && roadDistance(x, z) < 8 ? 'Landstraße' : WILD_NAME[biome]) : streetAt(x, z);
    const district = wild ? (street === WILD_NAME[biome] ? 'Umland' : WILD_NAME[biome]) : districtAt(x, z), k = `${street}|${district}`;
    if (inInterior) { if (key) { el.style.transition = 'none'; el.style.opacity = '0'; } key = ''; hideAt = 0; } // sofort weg, nicht langsam ausblenden
    else if (k !== key) {
      key = k;
      el.innerHTML = wild ? `${esc(street)}<small>${esc(district)}</small>` : `${esc(street)}<small>${esc(district + ' · ' + CITY_NAME)}</small>`;
      el.style.transition = ''; el.style.opacity = '1';
      hideAt = performance.now() + 4000;
    } else if (hideAt > 0 && performance.now() > hideAt) { hideAt = 0; el.style.opacity = '0'; }
  };
}
