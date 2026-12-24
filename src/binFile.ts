/**
 * Modelldateien (`*.bin`) holen. Der Produktions-Build legt sie mit gzip gepackt ab (Plugin `packedModels` in `vite.config.ts`,
 * rund 13 statt 34 MB), weil viele Server unbekannte Endungen roh ausliefern; der Entwicklungsserver liefert sie ungepackt.
 * Entschieden wird am Inhalt: gzip beginnt mit 1f 8b 08 und hat ohne Zeitstempel eine 0 in Byte 4, eine rohe Datei dort den Anfang ihres JSON-Kopfs.
 */
export const isPacked = (b: Uint8Array) => b.length > 10 && b[0] === 0x1f && b[1] === 0x8b && b[2] === 8 && b[4] === 0;

export async function unpackBin(buf: ArrayBuffer): Promise<ArrayBuffer> {
  if (!isPacked(new Uint8Array(buf, 0, Math.min(12, buf.byteLength)))) return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export async function fetchBin(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Modelldatei fehlt: ${url} (${res.status})`);
  return unpackBin(await res.arrayBuffer());
}

/**
 * Rohwerte umrechnen (`scale` teilt), mit `index` gleich je Eckpunkt aufgefaltet. Bewusst eine einfache Schleife: `Float32Array.from(feld, fn)`
 * geht im Browser über den Iterator und brauchte beim Start eine halbe Sekunde.
 */
export function scaled(src: ArrayLike<number>, scale: number, index?: ArrayLike<number>): Float32Array {
  const n = index ? index.length : src.length / 3, out = new Float32Array(n * 3);
  for (let k = 0, o = 0; k < n; k++) { const i = (index ? index[k] : k) * 3; out[o++] = src[i] / scale; out[o++] = src[i + 1] / scale; out[o++] = src[i + 2] / scale; }
  return out;
}
/** Wie `scaled`, aber die Bytes gehen durch eine Tabelle (Farben). */
export function looked(src: Uint8Array, table: ArrayLike<number>, index?: ArrayLike<number>): Float32Array {
  const n = index ? index.length : src.length / 3, out = new Float32Array(n * 3);
  for (let k = 0, o = 0; k < n; k++) { const i = (index ? index[k] : k) * 3; out[o++] = table[src[i]]; out[o++] = table[src[i + 1]]; out[o++] = table[src[i + 2]]; }
  return out;
}
/** `n` Punkte mit denselben Werten (Farbe, Kennung). */
export function repeated(n: number, v: readonly number[]): Float32Array {
  const out = new Float32Array(n * v.length);
  for (let i = 0, k = 0; i < n; i++) for (let j = 0; j < v.length; j++) out[k++] = v[j];
  return out;
}
