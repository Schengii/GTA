/**
 * Geometrie des E-Werks (nachgeladen mit `powerWiring.ts`): feststehende Anlage und die Fensterflächen, die nachts leuchten.
 * Lage und Hindernisse kommen aus `world/powerPlant.ts`. In der Nähe ersetzen Modelle aus Blender (`scripts/blender/kraftwerk.py`) die Teile `far` und `simple`.
 */
import { rod, vbox, vcyl, type Geo } from '../render/vcGeo';
import {
  BOILER, CABINET, CHIMNEY, COAL, CONTROL, FENCE, GATE, GUARDHOUSE, HALL, PYLONS, STAFF_PARKING, TANKS, TOWERS, TRANSFORMERS, type Block,
} from '../world/powerPlant';
import { PLANT, plantY, terrainHeight } from '../world/terrain';
import { modelKit } from '../world/modelKit';

const CONCRETE = 0xb6b9bd, BRICK = 0x9a5a44, DARK = 0x3d4148, STEEL = 0x70767e, RED = 0xc0392b, WHITE = 0xe9ecef, COPPER = 0xb87333, YELLOW = 0xf2c230;
const ASPHALT = 0x45484d, COALBLACK = 0x17181a, PANEL = 0x7d8791, PIPE = 0x9aa3ab, ROOF = 0x2e3238, GREEN = 0x3f7d55;

/** Förderband von der Halde zum Kesselhaus: Anfang und Ende (Höhe über Werksgrund). */
export const BELT = { from: { x: COAL.x - 1, y: 1.2, z: COAL.z - 3 }, to: { x: BOILER.x + 1, y: 14, z: BOILER.z + BOILER.d / 2 } };
/** Flutlichtmasten. */
export const FLOODS = [[30, 100], [62, 100], [30, 62], [62, 62], [95, 100], [95, 5]].map(([x, z]) => ({ x: PLANT.x0 + x, z: PLANT.z0 + z }));
/** Stützen der Flutlichtköpfe. */
const FLOOD_H = 11;

/** Geländehöhe am Strommast: Masten stehen auf dem Gelände, nicht auf der Werkshöhe. */
const mastY = (p: { x: number; z: number }) => Math.max(0, terrainHeight(p.x, p.z));

/**
 * `ground`: Werksgrund, Masten und Leitungen, immer zu sehen; `far`: Umrisse der Bauwerke; `near`: Wege, Zaun und Leitungen in der Nähe;
 * `simple`: Kleinteiliges an den Bauwerken, das die feinen Modelle ersetzen.
 */
export function buildPlant(): { ground: Geo[]; far: Geo[]; near: Geo[]; simple: Geo[] } {
  const y = plantY(), ground: Geo[] = [], far: Geo[] = [], near: Geo[] = [], simple: Geo[] = [];
  let out = near;
  const block = (w: number, h: number, d: number, x: number, z: number, color: number, lift = 0) => out.push(vbox(w, h, d, x, y + lift + h / 2, z, color));
  const pipe = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, color = PIPE) => out.push(rod(ax, y + ay, az, bx, y + by, bz, r, color, 8));
  /** Haus mit Sockel, Dachkante und Aufbauten. */
  const house = (b: Block, color: number, roof = ROOF) => {
    block(b.w, b.h, b.d, b.x, b.z, color);
    block(b.w + 0.3, 0.8, b.d + 0.3, b.x, b.z, DARK);
    block(b.w + 0.8, 0.5, b.d + 0.8, b.x, b.z, roof, b.h);
  };

  out = ground;
  block(PLANT.x1 - PLANT.x0, 0.15, PLANT.z1 - PLANT.z0, (PLANT.x0 + PLANT.x1) / 2, (PLANT.z0 + PLANT.z1) / 2, 0x8d8f86, -0.1);
  out = near;
  // Fahrwege: vom Tor nach Norden, Querweg zu Halle und Leitstand, Parkplatz
  const gx = (GATE.x0 + GATE.x1) / 2;
  block(7, 0.08, 52, gx, PLANT.z1 - 26, ASPHALT, 0.02);
  block(58, 0.08, 6, gx - 25, PLANT.z0 + 57, ASPHALT, 0.03);
  block(23, 0.08, 9, PLANT.x0 + 14.5, PLANT.z1 - 14, ASPHALT, 0.04);
  for (let z = PLANT.z1 - 48; z < PLANT.z1 - 2; z += 4) block(0.15, 0.02, 2, gx, z, WHITE, 0.11);
  for (const p of STAFF_PARKING) for (const dx of [-2.25, 2.25]) block(0.12, 0.02, 4.6, p.x + dx, p.z, WHITE, 0.12);
  block(GATE.x1 - GATE.x0, 0.02, 0.4, gx, PLANT.z1 - 1.5, YELLOW, 0.12); // Haltelinie

  // Zaun mit Pfosten, Drähten und Stacheldrahtkrone
  for (const [x0, z0, x1, z1] of FENCE) {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 4);
    for (let i = 0; i <= n; i++) block(0.12, 2.4, 0.12, x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, DARK);
    for (const h of [0.3, 0.8, 1.3, 1.8, 2.1]) out.push(rod(x0, y + h, z0, x1, y + h, z1, 0.035, STEEL));
    out.push(rod(x0, y + 2.45, z0, x1, y + 2.45, z1, 0.06, DARK, 5));
    for (let i = 8; i < len; i += 22) block(0.9, 0.6, 0.06, x0 + ((x1 - x0) * i) / len, z0 + ((z1 - z0) * i) / len + (z0 === z1 ? 0.07 : 0), YELLOW, 1.2);
  }
  for (const x of [GATE.x0, GATE.x1]) block(0.6, 2.8, 0.6, x, PLANT.z1, CONCRETE);

  // Turbinenhalle mit Dachlüftern, Toren und Pilastern
  out = far;
  house(HALL, BRICK);
  house(BOILER, PANEL);
  out = simple;
  for (let k = -4; k <= 4; k++) block(0.6, HALL.h, 0.4, HALL.x + k * 4.6, HALL.z + HALL.d / 2 + 0.1, 0x7f4735);
  for (let k = -2; k <= 2; k++) { out.push(vcyl(1.1, 1.3, 1.4, HALL.x + k * 7, y + HALL.h + 0.5, HALL.z - 4, STEEL, 10), vcyl(1.5, 1.5, 0.25, HALL.x + k * 7, y + HALL.h + 1.9, HALL.z - 4, DARK, 10)); }
  for (const dx of [-12, 12]) { block(5.5, 5, 0.25, HALL.x + dx, HALL.z + HALL.d / 2 + 0.25, 0x56606a); for (let h = 0.5; h < 5; h += 0.5) block(5.5, 0.06, 0.3, HALL.x + dx, HALL.z + HALL.d / 2 + 0.26, DARK, h); }
  block(1.4, 2.4, 0.25, HALL.x, HALL.z + HALL.d / 2 + 0.25, GREEN); // Personaltür

  // Kesselhaus: Stahlfachwerk, Außentreppe, Rauchgasrohr zum Schornstein
  for (let h = 4; h < BOILER.h; h += 4.5) block(BOILER.w + 0.4, 0.2, BOILER.d + 0.4, BOILER.x, BOILER.z, DARK, h);
  for (let i = 0; i < 4; i++) {
    const a = i % 2 ? 1 : -1;
    out.push(rod(BOILER.x + BOILER.w / 2 + 0.6, y + i * 4.5, BOILER.z - a * 6, BOILER.x + BOILER.w / 2 + 0.6, y + (i + 1) * 4.5, BOILER.z + a * 6, 0.18, STEEL));
    block(1.2, 0.15, 2, BOILER.x + BOILER.w / 2 + 0.6, BOILER.z + a * 6, DARK, (i + 1) * 4.5);
  }
  pipe(BOILER.x, 14, BOILER.z - BOILER.d / 2, CHIMNEY.x, 14, CHIMNEY.z + CHIMNEY.r, 1.2, DARK);

  // Dampfleitungen Kessel → Halle und Kühlwasser Halle → Türme, auf Stützen, mit Flanschen
  out = near;
  for (const dz of [-3, 0]) {
    const x0 = BOILER.x + BOILER.w / 2, x1 = HALL.x - HALL.w / 2;
    pipe(x0, 9, BOILER.z + dz, x1, 9, BOILER.z + dz, 0.55);
    for (const f of [0.25, 0.75]) pipe(x0 + (x1 - x0) * f - 0.08, 9, BOILER.z + dz, x0 + (x1 - x0) * f + 0.08, 9, BOILER.z + dz, 0.72, STEEL);
  }
  TOWERS.forEach((t, i) => {
    const sx = HALL.x + HALL.w / 2, sz = HALL.z - 5 + i * 10;
    pipe(sx, 3.2, sz, t.x - t.r + 1, 3.2, sz, 0.8, 0x5f8f6a);
    pipe(t.x - t.r + 1, 3.2, sz, t.x - t.r + 1, 3.2, t.z, 0.8, 0x5f8f6a);
    for (const f of [0.2, 0.5, 0.8]) { const px = sx + (t.x - t.r - sx) * f; block(0.4, 2.6, 0.4, px, sz, DARK); pipe(px - 0.1, 3.2, sz, px + 0.1, 3.2, sz, 0.98, 0x4a7556); }
  });

  // Kühltürme: auf Stützen, in der Mitte eng, mit Wasserbecken
  for (const t of TOWERS) {
    const waist = y + t.h * 0.7;
    out = far;
    out.push(vcyl(t.r * 0.58, t.r * 0.97, t.h * 0.7 - 2, t.x, y + 2, t.z, CONCRETE, 18), vcyl(t.r * 0.68, t.r * 0.58, t.h * 0.3, t.x, waist, t.z, CONCRETE, 18));
    out = simple;
    out.push(vcyl(t.r * 0.71, t.r * 0.71, 0.6, t.x, y + t.h, t.z, 0x9a9da2, 24), vcyl(t.r * 0.6, t.r * 0.6, 0.2, t.x, y + t.h + 0.45, t.z, DARK, 24));
    for (let a = 0; a < 16; a++) {
      const w = (a / 16) * Math.PI * 2, w2 = w + 0.25;
      out.push(rod(t.x + Math.sin(w) * t.r, y, t.z + Math.cos(w) * t.r, t.x + Math.sin(w2) * t.r * 0.94, y + 2.1, t.z + Math.cos(w2) * t.r * 0.94, 0.22, CONCRETE));
    }
    out.push(vcyl(t.r + 0.5, t.r + 0.5, 0.5, t.x, y, t.z, 0x5d6b73, 24));
  }
  // Schornstein mit Ringbühnen und Steigleiter
  out = far;
  for (let k = 0; k < 6; k++) out.push(vcyl(CHIMNEY.r * (1 - (k + 1) * 0.05), CHIMNEY.r * (1 - k * 0.05), CHIMNEY.h / 6, CHIMNEY.x, y + (k * CHIMNEY.h) / 6, CHIMNEY.z, k % 2 ? WHITE : RED, 16));
  out = simple;
  for (const h of [0.5, 0.83, 1]) out.push(vcyl(CHIMNEY.r + 0.35, CHIMNEY.r + 0.35, 0.3, CHIMNEY.x, y + CHIMNEY.h * h - 0.3, CHIMNEY.z, DARK, 16));
  for (const dx of [-0.3, 0.3]) out.push(rod(CHIMNEY.x + dx, y, CHIMNEY.z + CHIMNEY.r + 0.05, CHIMNEY.x + dx, y + CHIMNEY.h, CHIMNEY.z + CHIMNEY.r * 0.72, 0.05, STEEL));

  // Kohlehalde und Förderbandgerüst
  out.push(vcyl(0.3, COAL.r, COAL.h, COAL.x, y, COAL.z, COALBLACK, 11), vcyl(0.2, COAL.r * 0.55, COAL.h * 0.7, COAL.x - 2.5, y, COAL.z + 2.5, COALBLACK, 8));
  const { from: a, to: b } = BELT;
  for (const dx of [-0.8, 0.8]) pipe(a.x + dx, a.y, a.z, b.x + dx, b.y, b.z, 0.14, STEEL);
  pipe(a.x, a.y - 0.15, a.z, b.x, b.y - 0.15, b.z, 0.55, 0x2b2d30);
  for (const k of [0.3, 0.65]) block(1.8, a.y + (b.y - a.y) * k - 0.4, 0.25, a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, DARK);
  block(2.6, 2.4, 2.6, a.x, a.z + 1.2, YELLOW); // Aufgabetrichter

  // Umspannwerk: Trafos mit Kühlrippen und Isolatoren, Sammelschienen auf Portalen
  for (const t of TRANSFORMERS) {
    block(t.w + 1, 0.3, t.d + 1, t.x, t.z, CONCRETE);
    block(t.w - 1.2, 2.6, t.d - 1, t.x, t.z, STEEL, 0.3);
    for (const side of [-1, 1]) for (let k = -2; k <= 2; k++) block(0.55, 2, 0.14, t.x + side * (t.w / 2 - 0.35), t.z + k * 0.8, PANEL, 0.6);
    out.push(vcyl(0.45, 0.45, t.w - 1.6, t.x, y + 2.9, t.z, STEEL, 10));
    for (const dz of [-1.8, 0, 1.8]) {
      for (let k = 0; k < 4; k++) out.push(vcyl(0.26, 0.26, 0.14, t.x, y + 2.9 + k * 0.25, t.z + dz, WHITE, 10));
      block(0.18, 1.2, 0.18, t.x, t.z + dz, COPPER, 2.9);
    }
  }
  out = near;
  const x0 = TRANSFORMERS[0].x - 4, x1 = TRANSFORMERS[2].x + 4, tz = TRANSFORMERS[0].z;
  for (const x of [x0, x1]) for (const dz of [-4, 4]) block(0.3, 7, 0.3, x, tz + dz, STEEL);
  for (const x of [x0, x1]) pipe(x, 7, tz - 4, x, 7, tz + 4, 0.16, STEEL);
  for (const dz of [-1.8, 0, 1.8]) {
    pipe(x0, 6.8, tz + dz, x1, 6.8, tz + dz, 0.06, COPPER);
    for (const t of TRANSFORMERS) pipe(t.x, 4.1, t.z + dz, t.x, 6.8, t.z + dz, 0.05, COPPER);
  }

  out = simple;
  // Öltanks mit Auffangwanne und Leiter
  for (const t of TANKS) {
    out.push(vcyl(t.r, t.r, t.h, t.x, y, t.z, WHITE, 18), vcyl(t.r * 0.2, t.r, 0.8, t.x, y + t.h, t.z, 0xcfd4d9, 18), vcyl(t.r + 0.03, t.r + 0.03, 0.4, t.x, y + t.h * 0.6, t.z, RED, 18));
    for (const dx of [-0.25, 0.25]) pipe(t.x + dx, 0, t.z + t.r + 0.1, t.x + dx, t.h + 0.6, t.z + t.r + 0.1, 0.05, DARK);
  }

  // Leitstand mit Antenne, Klimageräten und Vordach; Pförtnerhaus
  house(CONTROL, 0xd8d2c4);
  block(3, 0.15, 1.6, CONTROL.x + 3, CONTROL.z + CONTROL.d / 2 + 0.8, ROOF, 2.6);
  block(1.3, 2.3, 0.2, CONTROL.x + 3, CONTROL.z + CONTROL.d / 2 + 0.2, GREEN);
  for (const dx of [-5, -2]) block(1.8, 0.9, 1.4, CONTROL.x + dx, CONTROL.z, PANEL, CONTROL.h + 0.5);
  pipe(CONTROL.x + 6, CONTROL.h, CONTROL.z, CONTROL.x + 6, CONTROL.h + 5, CONTROL.z, 0.08, DARK);
  out.push(vcyl(0.8, 0.8, 0.1, CONTROL.x + 6, y + CONTROL.h + 3.5, CONTROL.z, WHITE, 12));
  house(GUARDHOUSE, WHITE, RED);

  // Flutlichtmasten
  for (const f of FLOODS) { out.push(vcyl(0.1, 0.18, FLOOD_H, f.x, y, f.z, STEEL, 8)); block(1.2, 0.35, 0.5, f.x, f.z, DARK, FLOOD_H); }
  // Schaltanlage mit gelbem Warnfeld, Gehäuse auf Sockel
  block(2.4, 0.2, 1.6, CABINET.x, CABINET.z, CONCRETE);
  block(1.6, 2.1, 0.8, CABINET.x, CABINET.z, 0x55606b);
  block(0.7, 0.6, 0.05, CABINET.x, CABINET.z + 0.42, YELLOW, 1.1);
  block(0.12, 0.3, 0.06, CABINET.x, CABINET.z + 0.45, DARK, 1.22);
  for (let k = -2; k <= 2; k++) block(0.12, 0.12, 0.06, CABINET.x + k * 0.22, CABINET.z + 0.43, k % 2 ? RED : GREEN, 1.85);
  // Strommasten mit Leitungen bis zum Stadtrand
  out = ground;
  const gy = mastY;
  for (const p of PYLONS) {
    const b = gy(p), top = b + 22;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) out.push(rod(p.x + sx * 1.6, b - 1, p.z + sz * 1.6, p.x + sx * 0.3, top, p.z + sz * 0.3, 0.14, STEEL));
    for (const h of [8, 15]) out.push(vbox(3.2 - h * 0.12, 0.15, 3.2 - h * 0.12, p.x, b + h, p.z, STEEL));
    out.push(vbox(0.3, 0.3, 9, p.x, top, p.z, STEEL));
  }
  const last = PYLONS[PYLONS.length - 1];
  const ends = [{ x: last.x - 40, z: last.z, y: gy(last) + 12 }, ...[...PYLONS].reverse().map((p) => ({ x: p.x, z: p.z, y: gy(p) + 22 })), { x: x0, z: tz, y: y + 7 }];
  for (let i = 0; i < ends.length - 1; i++) for (const dz of [-4, 0, 4]) {
    const p = ends[i], q = ends[i + 1], span = Math.hypot(q.x - p.x, q.z - p.z), mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2 - Math.max(1.2, span * span * 0.00026), mz = (p.z + q.z) / 2 + dz;
    out.push(rod(p.x, p.y, p.z + dz, mx, my, mz, 0.05, DARK, 4), rod(mx, my, mz, q.x, q.y, q.z + dz, 0.05, DARK, 4));
  }
  // Pfosten und Rahmen der Statustafel
  for (const dx of [-1.8, 1.8]) near.push(vbox(0.14, 3.3, 0.14, GATE.x1 + 3 + dx, y + 1.65, PLANT.z1 + 0.02, STEEL));
  near.push(vbox(4.16, 1.76, 0.1, GATE.x1 + 3, y + 2.4, PLANT.z1 + 0.08, DARK));
  return { ground, far, near, simple };
}

/** Feine Bauwerke, getrennt nach West- und Osthälfte des Geländes (Sichtprüfung); setzt geladene Modelle voraus. */
export function buildFine(): Geo[] {
  const y = plantY(), west = modelKit(), east = modelKit();
  const at = (kit: typeof west, name: string, b: { x: number; z: number }, s: number | [number, number, number] = 1, ry = 0) => kit.put(name, b.x, y, b.z, ry, 0xffffff, s);
  at(west, 'Turbinenhalle', HALL); at(west, 'Kesselhaus', BOILER); at(west, 'Werksschlot', CHIMNEY); at(west, 'Kohlehalde', COAL); at(west, 'Werksleitstand', CONTROL); at(west, 'Pforte', GUARDHOUSE);
  at(west, 'Schaltanlage', CABINET);
  for (const t of TOWERS) at(east, 'Kuehlturm', t, [t.r / 12, t.h / 32, t.r / 12]);
  for (const t of TRANSFORMERS) at(east, 'Umspanner', t);
  for (const t of TANKS) at(east, 'Oeltank', t, [t.r / 4, t.h / 7, t.r / 4]);
  for (const f of FLOODS) at(f.x < PLANT.x0 + 70 ? west : east, 'Werksflutlicht', f);
  return [west.solid() as Geo, east.solid() as Geo];
}
/** Zubehör eines Strommasts (Fachwerk, Isolatoren) und die Standorte dafür. */
export const pylonGeo = () => modelKit().put('Strommast', 0, 0, 0).solid() as Geo;
export const pylonSpots = () => PYLONS.map((p) => ({ x: p.x, y: mastY(p), z: p.z }));

/** Fensterbänder und Lampenköpfe: ein Mesh, das nachts mit Strom leuchtet. */
export function buildLights(): Geo[] {
  const y = plantY(), out: Geo[] = [];
  const pane = (w: number, h: number, d: number, x: number, lift: number, z: number) => out.push(vbox(w, h, d, x, y + lift, z, 0xffffff));
  for (let k = -3; k <= 3; k++) if (Math.abs(k) !== 2) pane(2.4, 4.5, 0.1, HALL.x + k * 5.4 + 0.2, 8, HALL.z + HALL.d / 2 + 0.33);
  for (let h = 6; h < BOILER.h - 2; h += 4.5) for (const dz of [-5, 0, 5]) pane(0.1, 1.4, 2.4, BOILER.x + BOILER.w / 2 + 0.05, h, BOILER.z + dz);
  for (const dx of [-5.5, -3, -0.5, 6]) pane(1.7, 1.4, 0.1, CONTROL.x + dx, 3.2, CONTROL.z + CONTROL.d / 2 + 0.06);
  pane(2.2, 1.1, 0.1, GUARDHOUSE.x, 1.7, GUARDHOUSE.z + GUARDHOUSE.d / 2 + 0.06);
  pane(0.1, 1.1, 2.2, GUARDHOUSE.x + GUARDHOUSE.w / 2 + 0.06, 1.7, GUARDHOUSE.z);
  for (const f of FLOODS) pane(1, 0.12, 0.4, f.x, FLOOD_H - 0.06, f.z);
  return out;
}
