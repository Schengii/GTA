import type { WeaponId } from '../combat/weapons';

/** Umrisse der Waffen von der Seite (Mündung rechts), Ansichtsfeld 64 × 24, gefüllt mit `currentColor`. */
const PATHS: Record<WeaponId, string> = {
  pistol: 'M14 5H50V11H14ZM16 11H40V13H16ZM16 13H23L20 22H13ZM23 13H29Q29 17 25 17H23Z',
  smg: 'M10 7H46V13H10ZM46 8.5H56V11.5H46ZM33 13H38L37 22H32ZM18 13H24L21 21H15ZM2 7H10V9H5V14H2Z',
  shotgun: 'M2 12L14 9H20V13L6 17H2ZM20 8H30V13H20ZM30 7.5H62V10H30ZM30 10.5H56V12.5H30ZM38 10H48V14.5H38ZM22 13H27L25 16Z',
  rifle: 'M2 9L16 8V14L4 15H2ZM16 7H34V13H16ZM34 7.5H48V12.5H34ZM48 9H58V11H48ZM57 8H62V12H57ZM27 13H32L35 21H30ZM19 13H24L22 20H17ZM21 4H28V7H21Z',
  grenade: 'M25 14.5A7 8 0 1 0 39 14.5A7 8 0 1 0 25 14.5ZM29.5 3.5H34.5V7.5H29.5ZM34.5 4.5L41 8L40 13L35.5 8Z',
};

/** Kleines Waffensymbol als SVG (für Waffenmenü und Anzeige). */
export function weaponIcon(id: WeaponId): string {
  return `<svg class="wicon" viewBox="0 0 64 24" aria-hidden="true"><path fill="currentColor" d="${PATHS[id]}"/></svg>`;
}
