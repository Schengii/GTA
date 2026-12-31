/** Punkte für Minikarte und große Karte aus dem Spielzustand (rein bis auf die übergebenen Quellen; aus main.ts ausgelagert). */
import type { MapDot } from './minimap';
import { TRAM_COLOR } from './minimap';
import { FERRIS, LIGHTHOUSE, TV_TOWER } from '../world/landmarkSpots';
import { REST_PYLON, SITES } from '../world/sites';
import { HARBOR_CENTER } from '../world/harborSpot';
import { FUEL_SYMBOL, SIGHT_SYMBOL, SHOP_SYMBOLS, STATION_SYMBOLS, PARKHAUS_SYMBOL, SCRAP_SYMBOL, RAIL_SYMBOL, ATM_SYMBOL, STUNT_SYMBOL, JOB_SYMBOL } from './mapSymbols';
import type { ShopKind } from '../gameplay/shops';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import type { PoliceManager } from '../npc/police';
import { CHUNK_SIZE, SCRAP_LOTS, decksIn, lotCenter } from '../world/city';
import { RAIL_Z, TRACK_ZS, STATIONS, stationX } from '../world/rail';
import { TRAM_STOP_SPOTS } from '../world/tramRoute';
import { ramps } from '../world/ramps';
import { AIRPORT_DOOR } from '../world/airport';
import { FIELD_DOOR } from '../world/airfield';
import { BASE_CENTER } from '../world/military';
import { hasStunt } from '../gameplay/stunts';

export const BUS_COLOR = '#7fd0ff';
export const STATION_COLORS = { police: '#2a6bff', hospital: '#ff3b3b', prison: '#9aa0a6', school: '#f2c200', military: '#6b8e3a', airport: '#7fd0ff', fire: '#ff6a1a', ems: '#e8453c', fbi: '#f2c200' };
export const SHOP_COLORS: Record<ShopKind, string> = { hotel: '#b57edc', jewelry: '#e8c64a', house: '#d9b99a', office: '#6f8fb0', school: '#b5523a', kinder: '#f2c14e', church: '#c9c3d6', library: '#a07a52', cafe: '#c98a5a', gym: '#4aa0b8', kiosk: '#e07b1a', bank: '#2e9e5b', food: '#ff9d2e', gun: '#ff5a4a', garage: '#3fd0ff', dealer: '#ff6bd5', home: '#3ddc84', hospital: '#ff3b3b', market: '#3fa34d', police: '#2a6bff', prison: '#9aa0a6', military: '#6b8e3a', airport: '#7fd0ff', realtor: '#e8c64a', tower: '#7fd0ff', hangar: '#7fd0ff', barracks: '#6b8e3a', armory: '#6b8e3a', infirmary: '#6b8e3a', bounty: '#ffcf4a', fire: '#ff5a2a', rescue: '#e8453c', station: '#8a96a8', fbi: '#d4ad35', fbi2: '#d4ad35', fbi3: '#d4ad35' };

/** Parkhäuser um einen Punkt (Chunk-Daten). */
export function decksNear(px: number, pz: number, r: number) {
  const out: { cx: number; cz: number }[] = [];
  const kx0 = Math.floor((px - r) / CHUNK_SIZE), kx1 = Math.floor((px + r) / CHUNK_SIZE), kz0 = Math.floor((pz - r) / CHUNK_SIZE), kz1 = Math.floor((pz + r) / CHUNK_SIZE);
  for (let kx = kx0; kx <= kx1; kx++) for (let kz = kz0; kz <= kz1; kz++) for (const d of decksIn(kx, kz)) if (Math.hypot(d.cx - px, d.cz - pz) < r) out.push(d);
  return out;
}

/** Alles, woraus die Karten ihre Punkte nehmen. */
/** Kameras erscheinen auf der Minikarte bis zu dieser Entfernung (m). */
export const CAM_DOT_RANGE = 110;

export interface MapSource {
  city: ChunkManager;
  police: PoliceManager;
  vehicles: Vehicle[];
  owned: { v: Vehicle }[];
  /** Eigene Flugzeuge und Boote. */
  fleet: { x: number; z: number }[];
  /** Straßenbahnwagen (nur der mittlere jeder Bahn wird gezeigt). */
  trams: { x: number; z: number; mid: boolean }[];
  /** Mitte des Zuges je Gleis */
  trainXs: number[];
  /** Mittelwagen der Ringbahnzüge mit Linienfarbe. */
  railCars?: readonly { x: number; z: number; color: string }[];
  stuntMask: number;
  driving: Vehicle | null;
  /** Auftrag läuft: Läden und Orte ausblenden. */
  onMission: boolean;
  wantedStars: number;
  /** Blinktakt (Polizei). */
  flash: boolean;
  /** Überwachungskameras um den Spieler (fehlt: keine). */
  cams?: readonly { x: number; z: number; off?: boolean }[];
}

/** Straßenbahn: Haltestellen und die Bahnen selbst. */
export function tramDots(src: Pick<MapSource, 'trams'>, px: number, pz: number, range: number): MapDot[] {
  const out: MapDot[] = [];
  for (const st of TRAM_STOP_SPOTS) if (Math.abs(st.x - px) < range && Math.abs(st.z - pz) < range) out.push({ x: st.x, z: st.z, color: TRAM_COLOR, r: 3, ring: '#ffffff', kind: 'tram' });
  for (const c of src.trams) if (c.mid && Math.abs(c.x - px) < range && Math.abs(c.z - pz) < range) out.push({ x: c.x, z: c.z, color: '#ffffff', r: 3.5, ring: TRAM_COLOR, kind: 'tram' });
  return out;
}

/** Ringbahnzüge: weißer Punkt mit Ring in der Linienfarbe. */
export function railCarDots(src: Pick<MapSource, 'railCars'>, px: number, pz: number, range: number): MapDot[] {
  return (src.railCars ?? []).filter((c) => Math.abs(c.x - px) < range && Math.abs(c.z - pz) < range).map((c) => ({ x: c.x, z: c.z, color: '#ffffff', r: 3.4, ring: c.color, kind: 'rail' }));
}

/** Punkte der runden Minikarte um (px, pz). */
export function minimapDots(src: MapSource, px: number, pz: number): MapDot[] {
  const { city, police, onMission, flash } = src;
  const dots: MapDot[] = onMission ? [] : city.shopsNear(px, pz, 200).filter((sh) => sh.kind !== 'fbi').map((sh) => ({ x: sh.x, z: sh.z, color: SHOP_COLORS[sh.kind], r: sh.kind === 'home' ? 7 : 4, icon: sh.kind === 'home' ? 'home' as const : undefined, glyph: SHOP_SYMBOLS[sh.kind]?.glyph }));
  if (!onMission) for (const l of SCRAP_LOTS) { const c = lotCenter(l); if (Math.hypot(c.x - px, c.z - pz) < 260) dots.push({ x: c.x, z: c.z, color: SCRAP_SYMBOL.color, glyph: SCRAP_SYMBOL.glyph }); }
  if (!onMission) for (const d of decksNear(px, pz, 220)) dots.push({ x: d.cx, z: d.cz, color: PARKHAUS_SYMBOL.color, glyph: PARKHAUS_SYMBOL.glyph });
  if (!onMission) for (const a of city.atmsNear(px, pz, 120)) dots.push({ x: a.x, z: a.z, color: ATM_SYMBOL.color, glyph: ATM_SYMBOL.glyph });
  if (!onMission) for (const r of ramps()) if (!hasStunt(src.stuntMask, r.id) && Math.hypot(r.x - px, r.z - pz) < 260) dots.push({ x: r.x, z: r.z, color: STUNT_SYMBOL.color, glyph: STUNT_SYMBOL.glyph }); // offene Stunt-Rampen
  for (const b of city.busStopsNear(px, pz, 200)) dots.push({ x: b.x, z: b.z, color: BUS_COLOR, r: 2.6 });
  for (const c of src.cams ?? []) if (Math.hypot(c.x - px, c.z - pz) < CAM_DOT_RANGE) dots.push(c.off ? { x: c.x, z: c.z, color: '#6b7078', r: 2.4, kind: 'camera' } : { x: c.x, z: c.z, color: '#2b2f36', r: 2.8, ring: '#ff5a50', kind: 'camera' });
  for (const d of tramDots(src, px, pz, 220)) dots.push(d);
  for (const d of railCarDots(src, px, pz, 220)) dots.push(d);
  for (const p of city.stationsNear(px, pz, 200)) dots.push({ x: p.x, z: p.z, color: STATION_COLORS[p.kind ?? 'police'], r: p.big ? 7 : 5, ring: '#ffffff', glyph: STATION_SYMBOLS[p.kind ?? 'police'].glyph });
  for (const s of STATIONS) dots.push({ x: stationX(s), z: RAIL_Z, color: RAIL_SYMBOL.color, r: 5, glyph: RAIL_SYMBOL.glyph });
  src.trainXs.forEach((x, n) => dots.push({ x, z: TRACK_ZS[n], color: '#ffffff', r: 3.2 }));
  for (const v of src.vehicles) {
    if (v === src.driving) continue;
    const cop = police.isCop(v);
    const mine = src.owned.some((o) => o.v === v);
    dots.push({ x: v.x, z: v.z, color: mine ? '#4cff8a' : cop ? (flash ? '#ff3030' : '#3a7bff') : '#c9c9c9', r: mine ? 4 : cop ? 5.2 : 2.4, ring: cop ? (src.wantedStars > 0 ? (flash ? '#ffffff' : '#ffd24a') : '#7fa8ff') : undefined });
  }
  for (const o of police.officers) if (o.state === 'run') dots.push({ x: o.x, z: o.z, color: flash ? '#ff3030' : '#3a7bff', r: 3.6, ring: '#ffffff' });
  for (const b of police.blocks) for (const c of b.cars) dots.push({ x: c.vehicle.x, z: c.vehicle.z, color: flash ? '#3a7bff' : '#ff3030', r: 4.4, ring: '#ffd24a' });
  if (police.heli) dots.push({ x: police.heli.x, z: police.heli.z, color: '#ffffff', r: 5.5, ring: flash ? '#ff3030' : '#3a7bff' });
  if (police.armyHeli) dots.push({ x: police.armyHeli.x, z: police.armyHeli.z, color: '#6b8e3a', r: 5.5, ring: '#ffffff' });
  return dots;
}

/** Ladeunabhängige Orte fürs Umland: ein Symbol je Ort, auch wenn seine Chunks nicht geladen sind. */
export const LANDMARK_MERGE = 400;
export function landmarkDots(): MapDot[] {
  return [
    { x: AIRPORT_DOOR.x, z: AIRPORT_DOOR.z, color: STATION_SYMBOLS.airport.color, r: 8, ring: '#ffffff', kind: 'civic', glyph: STATION_SYMBOLS.airport.glyph },
    { x: FIELD_DOOR.x, z: FIELD_DOOR.z, color: STATION_SYMBOLS.airport.color, r: 8, ring: '#ffffff', kind: 'civic', glyph: STATION_SYMBOLS.airport.glyph },
    { x: BASE_CENTER.x, z: BASE_CENTER.z, color: STATION_SYMBOLS.military.color, r: 8, ring: '#ffffff', kind: 'civic', glyph: STATION_SYMBOLS.military.glyph },
  ];
}

/** Punkte der großen Karte (M) im Umkreis `range` (mit Filterart `kind`). */
export function bigMapDots(src: MapSource, px: number, pz: number, range: number): MapDot[] {
  const { city, police, onMission, flash } = src, R = range * 1.3;
  const dots: MapDot[] = (onMission ? [] : city.shopsNear(px, pz, R).filter((sh) => sh.kind !== 'fbi')).map((sh) => ({ x: sh.x, z: sh.z, color: SHOP_COLORS[sh.kind], r: 4, kind: sh.kind, icon: sh.kind === 'home' ? 'home' as const : undefined, glyph: SHOP_SYMBOLS[sh.kind]?.glyph }));
  if (!onMission) for (const a of city.atmsNear(px, pz, R)) dots.push({ x: a.x, z: a.z, color: ATM_SYMBOL.color, r: 4, kind: 'bank', glyph: ATM_SYMBOL.glyph });
  if (!onMission) for (const l of SCRAP_LOTS) { const c = lotCenter(l); dots.push({ x: c.x, z: c.z, color: SCRAP_SYMBOL.color, r: 5, kind: 'scrap', glyph: SCRAP_SYMBOL.glyph }); }
  if (!onMission) for (const d of decksNear(px, pz, R)) dots.push({ x: d.cx, z: d.cz, color: PARKHAUS_SYMBOL.color, r: 5, kind: 'parking', glyph: PARKHAUS_SYMBOL.glyph });
  for (const b of city.busStopsNear(px, pz, R)) dots.push({ x: b.x, z: b.z, color: BUS_COLOR, r: 2.6, kind: 'bus' });
  for (const d of tramDots(src, px, pz, R)) dots.push(d);
  for (const d of railCarDots(src, px, pz, R)) dots.push(d);
  for (const p of city.stationsNear(px, pz, R)) dots.push({ x: p.x, z: p.z, color: STATION_COLORS[p.kind ?? 'police'], r: p.big ? 8 : 5, ring: '#ffffff', kind: p.kind === 'police' || !p.kind ? 'police' : 'civic', glyph: STATION_SYMBOLS[p.kind ?? 'police'].glyph });
  for (const s of STATIONS) dots.push({ x: stationX(s), z: RAIL_Z, color: RAIL_SYMBOL.color, r: 5, kind: 'rail', glyph: RAIL_SYMBOL.glyph });
  src.trainXs.forEach((x, n) => dots.push({ x, z: TRACK_ZS[n], color: '#ffffff', r: 3.5, kind: 'rail' }));
  if (!onMission) for (const r of ramps()) dots.push({ x: r.x, z: r.z, color: hasStunt(src.stuntMask, r.id) ? '#8a8f96' : STUNT_SYMBOL.color, r: 5, kind: 'stunt', glyph: STUNT_SYMBOL.glyph });
  dots.push({ x: REST_PYLON.x, z: REST_PYLON.z, color: FUEL_SYMBOL.color, r: 6, ring: '#ffffff', kind: 'kiosk', glyph: FUEL_SYMBOL.glyph }); // Raststätte
  for (const s of [...SITES.filter((q) => q.id !== 'rast').map((q) => ({ x: (q.x0 + q.x1) / 2, z: (q.z0 + q.z1) / 2 })), HARBOR_CENTER]) dots.push({ ...s, color: JOB_SYMBOL.color, r: 6, ring: '#ffffff', kind: 'civic', glyph: JOB_SYMBOL.glyph }); // Orte mit Aufträgen
  for (const s of [TV_TOWER, FERRIS, LIGHTHOUSE]) dots.push({ x: s.x, z: s.z, color: SIGHT_SYMBOL.color, r: 6, ring: '#ffffff', kind: 'civic', glyph: SIGHT_SYMBOL.glyph });
  for (const l of landmarkDots()) if (!dots.some((d) => d.glyph === l.glyph && Math.hypot(d.x - l.x, d.z - l.z) < LANDMARK_MERGE)) dots.push(l);
  if (!onMission) {
    for (const d of dots) { const sh = city.shopsNear(d.x, d.z, 1).find((q) => q.buys); if (sh) d.ring = '#ffffff'; } // Werkstatt mit Autoankauf
    const lots = new Set<string>();
    for (const k of city.parkingNear(px, pz, R)) { const lot = k.id.split(',').slice(0, 4).join(','); if (lots.has(lot)) continue; lots.add(lot); dots.push({ x: k.x, z: k.z, color: '#6fa8ff', r: 3, kind: 'parking' }); }
  }
  for (const o of src.owned) if (!o.v.wrecked) dots.push({ x: o.v.x, z: o.v.z, color: '#4cff8a', r: 4, kind: 'owned' });
  for (const p of src.fleet) dots.push({ x: p.x, z: p.z, color: '#4cff8a', r: 4, kind: 'owned' });
  for (const c of police.cops) dots.push({ x: c.vehicle.x, z: c.vehicle.z, color: flash ? '#ff3030' : '#3a7bff', r: 6, ring: '#ffffff' });
  for (const b of police.blocks) for (const c of b.cars) dots.push({ x: c.vehicle.x, z: c.vehicle.z, color: flash ? '#3a7bff' : '#ff3030', r: 5, ring: '#ffd24a' });
  if (police.heli) dots.push({ x: police.heli.x, z: police.heli.z, color: '#ffffff', r: 7, ring: flash ? '#ff3030' : '#3a7bff' });
  if (police.armyHeli) dots.push({ x: police.armyHeli.x, z: police.armyHeli.z, color: '#6b8e3a', r: 7, ring: '#ffffff' });
  for (const o of police.officers) if (o.state === 'run') dots.push({ x: o.x, z: o.z, color: '#3a7bff', r: 4, ring: '#ffffff' });
  return dots;
}
