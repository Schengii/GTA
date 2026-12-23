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

/** Baumkrone als Kugel für die Kamera. */
export interface Crown { x: number; y: number; z: number; r: number }
/** Kugel um die Krone eines Baums mit Fußpunkt (x, y, z), Maßstab s; kind 1 = Laubbaum, 0 = Nadelbaum (Maße aus scripts/blender/baeume.py). */
export function crownOf(x: number, y: number, z: number, s: number, kind: 0 | 1): Crown {
  return kind === 1 ? { x, y: y + 3.75 * s, z, r: 1.9 * s } : { x, y: y + 3.4 * s, z, r: 1.55 * s };
}

/**
 * Kamera aus Baumkronen holen: Liegt die Kamera in einer Krone (Bild grün verdeckt), rückt sie auf der Linie zum Ziel bis vor
 * die Krone (Abstand `gap`). Liegt das Ziel selbst in der Krone (Figur unter einem tiefen Baum), bleibt die Kamera.
 */
export function pullOutOfCrowns(cam: { x: number; y: number; z: number }, target: { x: number; y: number; z: number }, crowns: readonly Crown[], gap = 0.3): { x: number; y: number; z: number } {
  let best = 1; // Anteil der Strecke Ziel → Kamera, der frei bleibt
  const dx = cam.x - target.x, dy = cam.y - target.y, dz = cam.z - target.z, len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return cam;
  for (const c of crowns) {
    const r = c.r + gap;
    if ((cam.x - c.x) ** 2 + (cam.y - c.y) ** 2 + (cam.z - c.z) ** 2 >= r * r) continue; // Kamera nicht in dieser Krone
    const ox = target.x - c.x, oy = target.y - c.y, oz = target.z - c.z;
    const cc = ox * ox + oy * oy + oz * oz - r * r;
    if (cc <= 0) continue; // Ziel in der Krone
    const b = (ox * dx + oy * dy + oz * dz) / len, disc = b * b - cc;
    if (disc < 0) continue;
    const t = (-b - Math.sqrt(disc)) / len; // Eintritt in die Kugel, als Anteil der Strecke
    if (t > 0 && t < best) best = t;
  }
  return best >= 1 ? cam : { x: target.x + dx * best, y: target.y + dy * best, z: target.z + dz * best };
}
