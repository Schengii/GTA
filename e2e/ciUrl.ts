const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;

/** Adresse für Szenarien, die Spiellogik prüfen und nebenbei Bilder ablegen: Die CI zeichnet ohne Grafikkarte rund zehnmal langsamer und lässt die Bilder weg (`?norender`), lokal wird gezeichnet. */
export const logicUrl = (url: string) => (env?.CI ? url + '&norender' : url);
/** In der CI kleines Bild: Zeichenaufrufe und Dreiecke hängen nicht von der Auflösung ab, die Zeit je Bild schon. */
export const perfViewport = env?.CI ? { width: 320, height: 180 } : { width: 800, height: 450 };
