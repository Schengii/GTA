import url from './rescueheli.bin?url';
import { loadModels } from './carData';

/** Die Flugzeug- und Hubschraubermodelle werden nachgeladen (sie gehören nicht ins Startbundle). */
type Models = typeof import('./aircraftModels');
let models: Models | null = null, loading: Promise<void> | null = null;

export function loadAircraftModels(): Promise<void> {
  loading ??= Promise.all([import('./aircraftModels'), loadModels(url)]).then(([m]) => { models = m; }, () => { loading = null; });
  return loading;
}

/** Ruft `fn` mit den Modellen auf: sofort, wenn sie da sind, sonst nach dem Laden. */
export function withAircraftModels(fn: (m: Models) => void) {
  if (models) fn(models);
  else void loadAircraftModels().then(() => { if (models) fn(models); });
}
