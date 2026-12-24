import { esc } from './html';
import { airportDist, baseDist, biomeAt, fieldDist, highwayDist, plantDist, roadDistance } from '../world/terrain';
import { CITY_NAME, districtAt, streetAt } from '../world/names';
import { bonnTown, inBonn } from '../bonn/region';

const WILD_NAME: Record<string, string> = { desert: 'Wüste', hills: 'Hügelland', beach: 'Strand', sea: 'Meer' };

/** Ortsanzeige (Straße und Bezirk): erscheint beim Wechsel 4 s lang, im Innenraum ausgeblendet. */
export function createPlaceLabel(el: HTMLElement) {
  let key = '', hideAt = 0, bx = Infinity, bz = 0, bs = '', bd = '';
  /** Straße und Ortsteil in Bonn; alle 3 m neu gesucht. */
  const bonnAt = (x: number, z: number) => { if (Math.hypot(x - bx, z - bz) > 3 && bonnTown.map) { bx = x; bz = z; bd = bonnTown.map.quarterAt(x, z); bs = bonnTown.map.streetAt(x, z) || bs || bd; } };
  return function update(x: number, z: number, inInterior: boolean) {
    const bonn = inBonn(x, z); if (bonn) bonnAt(x, z); else bx = Infinity;
    const biome = biomeAt(x, z), wild = biome !== 'city';
    const onRoad = biome !== 'sea'; // im Meer gibt es keine Straße
    // auf den Anlagen im Umland ihr Name statt der Landschaft
    const area = !wild ? '' : airportDist(x, z) === 0 ? 'Flughafen' : fieldDist(x, z) === 0 ? 'Flugplatz' : baseDist(x, z) === 0 ? 'Militärbasis' : plantDist(x, z) === 0 ? 'E-Werk' : WILD_NAME[biome];
    const street = bonn ? bs || 'Bonn' : wild ? (onRoad && highwayDist(x, z) < 12 ? 'Autobahn A1' : onRoad && roadDistance(x, z) < 8 ? 'Landstraße' : area) : streetAt(x, z);
    const district = bonn ? (bd ? `${bd} · Bonn` : 'Nordrhein-Westfalen') : wild ? (street === area ? 'Umland' : area) : districtAt(x, z), k = `${street}|${district}`;
    if (inInterior) { if (key) { el.style.transition = 'none'; el.style.opacity = '0'; } key = ''; hideAt = 0; } // sofort weg, nicht langsam ausblenden
    else if (k !== key) {
      key = k;
      el.innerHTML = wild ? `${esc(street)}<small>${esc(district)}</small>` : `${esc(street)}<small>${esc(district + ' · ' + CITY_NAME)}</small>`;
      el.style.transition = ''; el.style.opacity = '1';
      hideAt = performance.now() + 4000;
    } else if (hideAt > 0 && performance.now() > hideAt) { hideAt = 0; el.style.opacity = '0'; }
  };
}
