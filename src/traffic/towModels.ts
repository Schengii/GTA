import { carModel, loadModels } from '../vehicles/carData';
import url from './tow.bin?url';

/** Abschlepptechnik und Abläufe aus Blender (`scripts/blender/abschleppen.py`), mit dem Wrack-Einsatz nachgeladen. */
let loading: Promise<void> | null = null;
export const loadTow = () => loading ??= loadModels(url).catch((e: unknown) => { loading = null; throw e; });
export const towReady = () => !!carModel('Abschlepp-Ablauf');

/** Ein in Blender mit Schlüsselbildern animierter Ablauf: je Spur Werte im festen Takt. */
export interface Clip { dur: number; loop: boolean; at(track: string, t: number): number; has(track: string): boolean }
const clips = new Map<string, Clip>();
export const towClip = (name: string): Clip => ablauf('Abschlepp-Ablauf', name);
/** Ablauf aus der Sammlung `datei` (ein Modell ohne Teile, das nur Abläufe trägt). */
export function ablauf(datei: string, name: string): Clip {
  const key = `${datei}|${name}`, hit = clips.get(key);
  if (hit) return hit;
  const m = carModel(datei)!, { dur, loop, tracks } = m.clips![name], fps = m.fps!;
  const clip: Clip = {
    dur, loop: !!loop, has: (k) => k in tracks,
    at(k, t) {
      const v = tracks[k], x = Math.max(0, (loop ? ((t % dur) + dur) % dur : Math.min(t, dur)) * fps), i = Math.min(v.length - 1, Math.floor(x)), j = Math.min(v.length - 1, i + 1);
      return v[i] + (v[j] - v[i]) * (x - i);
    },
  };
  clips.set(key, clip);
  return clip;
}
