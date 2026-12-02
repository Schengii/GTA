/**
 * Kamera aus Fahrzeugen herausziehen: Steht die Spielfigur direkt hinter einem Wagen (z. B. am Heck eines Transporters), läge die
 * Verfolgerkamera sonst in der Karosserie. Rein, ohne Three.js: Fahrzeuge sind gedrehte Quader.
 */
export interface ClipBox { x: number; z: number; heading: number; halfW: number; halfL: number; top: number; y: number }

/** Liegt der Punkt (x, y, z) im Quader (mit Abstand `pad`)? */
export function insideBox(b: ClipBox, x: number, y: number, z: number, pad = 0.25): boolean {
  if (y < b.y - pad || y > b.y + b.top + pad) return false;
  const dx = x - b.x, dz = z - b.z, s = Math.sin(b.heading), c = Math.cos(b.heading);
  const lx = dx * c - dz * s, lz = dx * s + dz * c; // in Fahrzeugkoordinaten (z = Längsachse)
  return Math.abs(lx) < b.halfW + pad && Math.abs(lz) < b.halfL + pad;
}

/**
 * Verschiebt die Kamera entlang der Linie zum Ziel (der Figur), bis sie in keinem Quader mehr liegt. Gibt die neue Position zurück
 * (unverändert, wenn sie schon frei war). Liegt auch das Ziel im Quader, bleibt die Kamera, wo sie ist.
 */
export function pullCameraOut(cam: { x: number; y: number; z: number }, target: { x: number; y: number; z: number }, boxes: readonly ClipBox[]): { x: number; y: number; z: number } {
  const hit = (p: { x: number; y: number; z: number }) => boxes.some((b) => insideBox(b, p.x, p.y, p.z));
  if (!hit(cam) || hit(target)) return cam;
  const STEPS = 40;
  for (let i = 1; i <= STEPS; i++) {
    const k = i / STEPS;
    const p = { x: cam.x + (target.x - cam.x) * k, y: cam.y + (target.y - cam.y) * k, z: cam.z + (target.z - cam.z) * k };
    if (!hit(p)) return p;
  }
  return cam;
}
