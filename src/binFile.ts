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
