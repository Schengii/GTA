/**
 * Trefferkörper und Strahltests (rein, ohne Three.js).
 * Strahl: Ursprung (ox,oy,oz) und normierte Richtung (dx,dy,dz); Ergebnis ist der Abstand t entlang des Strahls oder null.
 */
export interface Ray { ox: number; oy: number; oz: number; dx: number; dy: number; dz: number }

/** Menschlicher Trefferkörper: aufrechter Zylinder, oberes Fünftel ist der Kopf. */
export const HUMAN = { radius: 0.34, height: 1.8, headY: 1.4 } as const;
export type Zone = 'head' | 'body';

/** Trefferzone für eine Höhe über den Füßen. */
export const humanZone = (yAboveFeet: number): Zone => (yAboveFeet >= HUMAN.headY ? 'head' : 'body');

/** Strahl gegen achsenparallelen Quader (Slab-Verfahren). */
export function rayAabb(r: Ray, minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number, maxT: number): number | null {
  let t0 = 0, t1 = maxT;
  const axes: [number, number, number, number][] = [
    [r.ox, r.dx, minX, maxX], [r.oy, r.dy, minY, maxY], [r.oz, r.dz, minZ, maxZ],
  ];
  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return null;
      continue;
    }
    let a = (lo - o) / d, b = (hi - o) / d;
    if (a > b) { const s = a; a = b; b = s; }
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  return t0;
}

/**
 * Strahl gegen einen gedrehten Quader (Fahrzeug): Mitte (cx,cz), Blickrichtung `heading` (Vorwärts = (sin, cos)),
 * halbe Breite hw (quer), halbe Länge hl (vorwärts), Höhenbereich y0..y1.
 */
export function rayObb(r: Ray, cx: number, cz: number, heading: number, hw: number, hl: number, y0: number, y1: number, maxT: number): number | null {
  const s = Math.sin(heading), c = Math.cos(heading);
  // Weltvektor (x,z) -> lokal: lx = x*c - z*s (quer), lz = x*s + z*c (vorwärts), wie in der Fahrzeugphysik
  const ox = r.ox - cx, oz = r.oz - cz;
  const local: Ray = {
    ox: ox * c - oz * s, oy: r.oy, oz: ox * s + oz * c,
    dx: r.dx * c - r.dz * s, dy: r.dy, dz: r.dx * s + r.dz * c,
  };
  return rayAabb(local, -hw, y0, -hl, hw, y1, hl, maxT);
}

/** Strahl gegen einen senkrechten Zylinder (Mensch, Mast, Baumstamm), inkl. Deckel. */
export function rayCylinder(r: Ray, cx: number, cz: number, rad: number, y0: number, y1: number, maxT: number): number | null {
  let best: number | null = null;
  const consider = (t: number) => { if (t >= 0 && t <= maxT && (best === null || t < best)) best = t; };
  const fx = r.ox - cx, fz = r.oz - cz;
  const a = r.dx * r.dx + r.dz * r.dz;
  const c = fx * fx + fz * fz - rad * rad;
  if (a > 1e-9) {
    const b = 2 * (fx * r.dx + fz * r.dz);
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      for (const t of [(-b - sq) / (2 * a), (-b + sq) / (2 * a)]) {
        const y = r.oy + r.dy * t;
        if (t >= 0 && y >= y0 && y <= y1) consider(t);
      }
    }
  }
  if (Math.abs(r.dy) > 1e-9) { // Deckel und Boden
    for (const plane of [y0, y1]) {
      const t = (plane - r.oy) / r.dy;
      const x = fx + r.dx * t, z = fz + r.dz * t;
      if (x * x + z * z <= rad * rad) consider(t);
    }
  }
  if (best === null && c <= 0 && r.oy >= y0 && r.oy <= y1) return 0; // Ursprung liegt im Körper
  return best;
}

/** Höhe des Trefferkörpers eines Fahrzeugs (Oberkante über dem Boden). */
export function vehicleTop(spec: { bodyH: number; cabinH: number; length?: number; kind?: string; style?: string }): number {
  if ((spec.style === 'garbage' || spec.style === 'fire') && (spec.length ?? 9) < 6.5) return spec.style === 'fire' ? 2.45 : 2.2; // Kommandowagen, Kehrmaschine
  if (spec.style === 'garbage') return 3.1; // Pressaufbau
  if (spec.style === 'fire') return 3.5; // Drehleiter
  if (spec.style === 'camper') return 0.35 + spec.bodyH + 1.75; // Wohnaufbau
  if (spec.kind === 'bike') return 1.95; // inkl. Fahrer
  if (spec.kind === 'bus') return 0.45 + spec.bodyH + 0.2;
  if (spec.style === 'truck') return 3.7; // Kofferaufbau
  return 0.35 + spec.bodyH + spec.cabinH + 0.1;
}

/** Normierte Richtung von a nach b mit Länge; null bei Nullabstand. */
export function aimAt(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  return len < 1e-6 ? null : { dx: dx / len, dy: dy / len, dz: dz / len, len };
}

/** Ziel für die Zielhilfe: Fußpunkt und ob es eine Bedrohung ist (Beamte bei Fahndung, Soldaten, Wachen). */
export interface AimCandidate { x: number; z: number; feetY: number; threat?: boolean }
/** Höchstabstand der Zielhilfe (m) und Bonus für Bedrohungen (Faktor auf den Kegel). */
export const AIM_RANGE = 40, AIM_THREAT_CONE = 1.5;

/**
 * Zielhilfe: wählt das Ziel mit dem kleinsten Winkel zur Blickrichtung (fx, fz) innerhalb des Kegels `cone` (Bogenmaß).
 * Bedrohungen erhalten einen weiteren Kegel und gehen bei gleichem Winkel vor; Ziele hinter Wänden (`blocked`) zählen nicht.
 */
export function pickAimTarget(cands: Iterable<AimCandidate>, fx: number, fz: number, ox: number, oy: number, oz: number, cone: number,
  blocked: (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number) => boolean) {
  let best: { dx: number; dy: number; dz: number } | null = null, bestScore = Infinity;
  const fl = Math.hypot(fx, fz) || 1;
  for (const c of cands) {
    const a = aimAt(ox, oy, oz, c.x, c.feetY + 1.2, c.z);
    if (!a || a.len > AIM_RANGE) continue;
    const ang = Math.acos(Math.max(-1, Math.min(1, (a.dx * fx + a.dz * fz) / (fl * (Math.hypot(a.dx, a.dz) || 1)))));
    const lim = c.threat ? cone * AIM_THREAT_CONE : cone;
    if (ang >= lim) continue;
    const score = ang / lim; // Bedrohung: gleicher Winkel zählt weniger
    if (score >= bestScore || blocked(ox, oy, oz, a.dx, a.dy, a.dz, a.len)) continue;
    bestScore = score; best = { dx: a.dx, dy: a.dy, dz: a.dz };
  }
  return best;
}

/** Kegel der Fadenkreuz-Zielhilfe (Bogenmaß): klein, damit das Ziel unter dem Fadenkreuz liegt, nicht irgendwo vor der Figur. */
export const CROSSHAIR_CONE = 0.075;
/** Reichweite der Fadenkreuz-Zielhilfe (m). */
export const CROSSHAIR_RANGE = 60;

/**
 * Zielhilfe am Fadenkreuz: Winkel wird vom Kamerastrahl (`cam` + `dir`, normiert) gemessen, nicht von der Blickrichtung der
 * Figur. Liefert den Zielpunkt (Oberkörper) und die Richtung von der Mündung dorthin, damit die Kugel trotz seitlich
 * versetzter Kamera genau dort ankommt, wo das Fadenkreuz liegt. Ziele hinter Wänden (von der Mündung aus) zählen nicht.
 */
export function pickCrosshairTarget(cands: Iterable<AimCandidate>, cam: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number },
  muzzle: { x: number; y: number; z: number }, cone: number,
  blocked: (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number) => boolean) {
  let best: { dx: number; dy: number; dz: number; x: number; y: number; z: number } | null = null, bestScore = Infinity;
  for (const c of cands) {
    const ty = c.feetY + 1.25;
    const v = aimAt(cam.x, cam.y, cam.z, c.x, ty, c.z);
    if (!v) continue;
    if ((v.dx * dir.x + v.dy * dir.y + v.dz * dir.z) <= 0) continue; // hinter der Kamera
    const m = aimAt(muzzle.x, muzzle.y, muzzle.z, c.x, ty, c.z);
    if (!m || m.len > CROSSHAIR_RANGE || m.len < 0.8) continue;
    const ang = Math.acos(Math.max(-1, Math.min(1, v.dx * dir.x + v.dy * dir.y + v.dz * dir.z)));
    // Nahe Ziele sind breiter: der Kegel wächst mit der Körperbreite im Bild (etwa 0,35 m Radius)
    const lim = (c.threat ? cone * AIM_THREAT_CONE : cone) + Math.atan(0.35 / Math.max(1, v.len));
    if (ang >= lim) continue;
    const score = ang / lim;
    if (score >= bestScore || blocked(muzzle.x, muzzle.y, muzzle.z, m.dx, m.dy, m.dz, m.len)) continue;
    bestScore = score; best = { dx: m.dx, dy: m.dy, dz: m.dz, x: c.x, y: ty, z: c.z };
  }
  return best;
}
