import type { ShopKind } from '../gameplay/shops';

/** Kartensymbol: Buchstabe(n) im farbigen Kreis. */
export interface Sym { glyph: string; color: string }

/** Läden mit eigenem Symbol (andere bleiben Punkte). */
export const SHOP_SYMBOLS: Partial<Record<ShopKind, Sym>> = {
  food: { glyph: 'E', color: '#ff9d2e' },
  gun: { glyph: 'W', color: '#ff5a4a' },
  garage: { glyph: 'K', color: '#3fd0ff' },
  dealer: { glyph: 'A', color: '#ff6bd5' },
  realtor: { glyph: 'I', color: '#e8c64a' },
  bank: { glyph: '$', color: '#2e9e5b' },
  kiosk: { glyph: 'T', color: '#e07b1a' },
  hotel: { glyph: 'H', color: '#b57edc' },
  jewelry: { glyph: 'J', color: '#e8c64a' },
  barber: { glyph: '✂', color: '#a8324a' },
};

/** Öffentliche Einrichtungen (Wachen, Krankenhaus usw.). */
export const STATION_SYMBOLS: Record<'police' | 'hospital' | 'prison' | 'school' | 'military' | 'airport' | 'fire' | 'ems' | 'fbi', Sym> = {
  police: { glyph: 'P', color: '#2a6bff' },
  hospital: { glyph: '✚', color: '#e03030' },
  prison: { glyph: 'G', color: '#7d848a' },
  school: { glyph: 'S', color: '#d9ad00' },
  military: { glyph: 'M', color: '#6b8e3a' },
  airport: { glyph: '✈', color: '#3a9fd8' },
  fire: { glyph: 'F', color: '#ff6a1a' },
  ems: { glyph: 'R', color: '#e8453c' },
  fbi: { glyph: 'FBI', color: '#f2c200' },
};

/** Wahrzeichen (Fernsehturm, Riesenrad, Leuchtturm). */
export const SIGHT_SYMBOL: Sym = { glyph: '★', color: '#c9772b' };
export const PARKHAUS_SYMBOL: Sym = { glyph: 'PH', color: '#3a7bd5' };
/** Schrottplatz: hierher bringt der Abschleppdienst Wracks. */
export const SCRAP_SYMBOL: Sym = { glyph: 'X', color: '#b0763a' };
/** Stunt-Rampe (geschafft: grau). */
export const STUNT_SYMBOL: Sym = { glyph: '↗', color: '#ffb21f' };
export const RAIL_SYMBOL: Sym = { glyph: 'B', color: '#5a63c8' };
export const FUEL_SYMBOL: Sym = { glyph: 'T', color: '#e07b1a' };
export const ATM_SYMBOL: Sym = { glyph: '€', color: '#2e9e5b' };

/** Zeichnet ein Symbol-Abzeichen (Bildschirmraum) mit Mittelpunkt (x, y) und Radius R. */
export function drawGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, glyph: string, color: string, ring?: string) {
  ctx.save();
  ctx.fillStyle = color; ctx.strokeStyle = ring ?? '#ffffff'; ctx.lineWidth = Math.max(1.2, R * 0.16);
  ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(R * (glyph.length > 1 ? 1.0 : 1.3))}px sans-serif`;
  ctx.fillText(glyph, x, y + R * 0.06);
  ctx.restore();
}

/** Farben der Kartenpunkte (Karten und Legende). */
export const BUS_COLOR = '#7fd0ff';
export const SHOP_COLORS: Record<ShopKind, string> = { bakery: '#d9a35a', clothes: '#c46a86', shoes: '#a8683c', optician: '#5a9ab0', pharmacy: '#e04a4a', newsstand: '#e0b030', grocery: '#4fa860', books: '#a07a52', flowers: '#7fb86a', bikes: '#4a86c0', tech: '#6f8fd0', doctor: '#58b0b4', gifts: '#b57a9a', tavern: '#b8743a', barber: '#a8324a', hotel: '#b57edc', jewelry: '#e8c64a', house: '#d9b99a', office: '#6f8fb0', school: '#b5523a', kinder: '#f2c14e', church: '#c9c3d6', library: '#a07a52', cafe: '#c98a5a', gym: '#4aa0b8', kiosk: '#e07b1a', bank: '#2e9e5b', food: '#ff9d2e', gun: '#ff5a4a', garage: '#3fd0ff', dealer: '#ff6bd5', home: '#3ddc84', hospital: '#ff3b3b', market: '#3fa34d', police: '#2a6bff', prison: '#9aa0a6', military: '#6b8e3a', airport: '#7fd0ff', realtor: '#e8c64a', tower: '#7fd0ff', hangar: '#7fd0ff', barracks: '#6b8e3a', armory: '#6b8e3a', infirmary: '#6b8e3a', bounty: '#ffcf4a', fire: '#ff5a2a', rescue: '#e8453c', station: '#8a96a8', fbi: '#d4ad35', fbi2: '#d4ad35', fbi3: '#d4ad35' };
