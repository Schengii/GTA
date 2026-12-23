let s = 20261223;
const own = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;

/**
 * Führt `build` mit eigenem Zufallsstrom aus. Three.js würfelt für jedes Objekt eine UUID; zusätzliche Knochen oder
 * Geometrien verschöben sonst den Strom des Spiels und damit die Browsertests mit festem Seed.
 */
export function ownRandom<T>(build: () => T): T {
  const random = Math.random;
  Math.random = own;
  try { return build(); } finally { Math.random = random; }
}
