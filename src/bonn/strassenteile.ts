/** Leuchten, Haltestellen und Wegweiser für Bonner Straßen (`strasse.bin`, gebaut von `scripts/blender/bonn_strasse.py`). Nachgeladen mit `bonnScene.ts`. */
import { loadModels } from '../vehicles/carData';
import { LAMP_KITS, streetGeometry, type StreetModel } from '../world/propShapes';
import { LEUCHTEN } from './leuchten';
import url from './strasse.bin?url';

/** Bauformen der Leuchten beim `ChunkManager` anmelden (die Modelle müssen geladen sein). */
export function leuchtenEintragen() {
  const g = (name: string) => streetGeometry(name as StreetModel);
  for (const l of LEUCHTEN) LAMP_KITS.set(l.name, { near: g(l.name), far: g(`${l.name}-fern`), glow: g(`${l.name}-licht`), cones: l.kegel ? l.licht : [] });
}
/** Lädt die Modelle; Kacheln stehen erst danach auf. Nach einem Netzfehler neuer Versuch, die Kacheln selbst kämen dann auch nicht an. */
export async function loadStrasse(pause = 2000) {
  for (;;) try { await loadModels(url); leuchtenEintragen(); return; } catch (e) { if (import.meta.env.DEV) console.warn('Bonner Straßenteile:', e); await new Promise((r) => setTimeout(r, pause)); }
}
