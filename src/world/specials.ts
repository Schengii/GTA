import type { ChunkData } from './city';
import { filterProps } from './propFilter';

/**
 * Sondergebäude (Kirche, Schule, Bank, Wachen, Wohnhäuser …): im Nahbereich steht statt der einfachen Quader ein Modell aus Blender
 * (`scripts/blender/sonderbau.py`, gezeichnet in `world/specialScene.ts`). Ursprung in der Mitte des Hauptbaus auf dem Gehweg,
 * Vorderseite bei `ry` = 0 nach +z; `mirror` spiegelt links und rechts (Läden mit `side`, deren Tür nicht in der Mitte liegt).
 */
export interface Special { /** Lage ändert sich laufend (Schiffe): je Bild neu setzen */ frei?: true; /** Reicht über mehrere Chunks (`sharedSpecial`) */ many?: boolean; model: string; x: number; y: number; z: number; ry: number; mirror?: boolean; sx?: number; sy?: number; sz?: number; /** Neigung um die eigene x-Achse (Hang, Gefälle) */ tilt?: number; /** Seitenneigung um die eigene z-Achse */ roll?: number; /** Drehung um die eigene z-Achse in rad/s (Windrad) */ spin?: number; /** Zieht Kreise um seinen Standort (Wasservögel): Halbmesser in m, Tempo in m/s, Startwinkel */ drift?: { r: number; v: number; a: number }; /** Wandfarbe */ color: number }
/** Teile mit Verweis auf ihr Sondergebäude verschwinden, solange dessen Modell steht. */
export interface Owned { sp?: Special }
/** Anteil der Sichtweite: Kleinbauten kürzer, weithin sichtbare Flughafengebäude viel weiter. */
export const specialShare = (model: string) => (/^(Zapfsaeule|Luftstation|Juwelierware)/.test(model) ? 0.3 : model.startsWith('Laden') || model === 'Tankstuetze' || model === 'Schuppen' ? 0.45 : model.startsWith('Garten') || /^(Weidezaun|Traktor|Stroh|Schotterplatz|Wandertisch|Schutzhuette|Abfallkorb|Grillstelle|Wandertafel|Baumstamm|Dorfbrunnen|Ruine)/.test(model) ? 0.65 : /^(Terminal|Stadtterminal|Kontrollturm|Hangar|Flug[hp]|Windrad)/.test(model) ? 4 : model === 'Bogenbruecke' ? 2.4 : /^(Holzmast|Strom|Tunnel|Silo)/.test(model) ? 1.3 : model === 'Ueberfuehrung' ? 1.2 : model === 'Flussbruecke' ? 0.55 : 1);

const LISTS = ['buildings', 'trims', 'props', 'gables', 'roofs', 'glows', 'shops', 'antennas'] as const;
/** Stellt das Modell auf; alles, was `build` in die Listen legt, ist seine einfache Fassung für die Ferne. */
export function special(data: ChunkData, s: Special, build: () => void): Special {
  const at = LISTS.map((k) => data[k].length);
  data.specials.push(s);
  build();
  LISTS.forEach((k, i) => { for (const o of (data[k] as Owned[]).slice(at[i])) o.sp ??= s; });
  return s;
}

const shared = new Map<string, Special>();
/** Wie `special` für Bauten, die über mehrere Chunks reichen: Alle Chunks verweisen auf dasselbe Haus, einer ohne Teile davon lässt es weg. */
export function sharedSpecial(data: ChunkData, s: Special, build: () => void) {
  const id = `${s.model}|${s.x}|${s.z}`, one = shared.get(id) ?? { ...s, many: true }, size = () => LISTS.reduce((n, k) => n + data[k].length, 0), n = size();
  shared.set(id, one);
  special(data, one, build);
  if (size() === n) data.specials.pop();
}

/** Chunk aus dem Hintergrund (`chunkFeed.ts`): Beim Übertragen entstehen Kopien, Bauten über mehrere Chunks zeigen danach wieder auf dasselbe Haus. */
export function adoptSpecials(data: ChunkData) {
  const swap = new Map<Special, Special>();
  for (const s of data.specials) if (s.many) { const id = `${s.model}|${s.x}|${s.z}`, one = shared.get(id) ?? s; shared.set(id, one); if (one !== s) swap.set(s, one); }
  if (!swap.size) return;
  data.specials = data.specials.map((s) => swap.get(s) ?? s);
  for (const k of LISTS) for (const o of data[k] as Owned[]) if (o.sp) o.sp = swap.get(o.sp) ?? o.sp;
}

/** Drehung und Spiegelung für Häuser, deren Straßenseite in x liegt (`side` +1 Osten, -1 Westen). */
export const facing = (side: number) => ({ ry: side * Math.PI / 2, mirror: side < 0 });

/** Räumen Bahn, Fluss oder Rampen ein Haus, verschwindet sein Modell; Dachaufbauten und Beete gehen mit. Nach allen Räumschritten aufrufen. */
export function dropClearedSpecials(data: ChunkData) {
  const kept = new Set<Special | undefined>([...data.buildings, ...data.shops, ...data.props].map((b) => (b as Owned).sp));
  data.specials = data.specials.filter((s) => kept.has(s) || data.specials.some((o) => o !== s && kept.has(o) && o.x === s.x && o.z === s.z));
  const stays = (o: Owned) => !o.sp || data.specials.includes(o.sp);
  if (data.props.some((p) => !stays(p))) filterProps(data, stays);
  data.trims = data.trims.filter(stays); data.glows = data.glows.filter(stays); data.roofs = data.roofs.filter(stays); data.antennas = data.antennas.filter(stays);
}
