/**
 * Gefängnis von innen (gehört zum nachgeladenen Innenraum-Modul): Aufnahme mit Schalter, Erkennungsdienst und Besucherbereich, dahinter
 * der zweigeschossige Zellentrakt. Feste Teile sind zwei Meshes; beweglich sind Schleuse, Zellentür, Wärter und Insassen.
 */
import * as THREE from 'three';
import { createHuman, type Human, type HumanOpts } from '../npc/human';
import { ownRandom } from '../ownRandom';
import { furnish, single } from './furnishing';
import { CLERK_Z, ROOM } from './interiorLayout';
import { box, canvasPlane, glassBox, glowBox } from './interiorKit';
import { BARS_Z, CELL_DOOR, CELL_X, MY_CELL, WING_EDGE, WING_X } from './prisonLayout';

/** Boden der Innenräume. */
export const PRISON_FLOOR = 0.1;
/** Anstaltskleidung und Dienstkleidung. */
export const INMATE: Pick<HumanOpts, 'shirt' | 'pants' | 'shoes' | 'top' | 'accent' | 'legs' | 'shortSleeves'> = { shirt: 0xe0691a, pants: 0xd9611a, shoes: 0xe8e4d8, top: 0, accent: 0xf2f2f2, legs: 0, shortSleeves: true };
export const WARDEN: HumanOpts = { shirt: 0x3d4a5c, pants: 0x20262f, skin: 0xe0b48c, scale: 1.12, hair: 0x20262f, hairStyle: 3, top: 2, accent: 0xe0a21f, vest: 0x23272d };

/** Rundgang des Wärters im Gang: wartet an der Schleuse, tritt ans Gitter des Spielers. */
export type Patrol = 'away' | 'coming' | 'watch';
export interface PrisonRig {
  /** Zellentür des Spielers und Schleusentor: 0 zu, 1 offen. */
  cellDoor(k: number): void;
  sluice(k: number): void;
  /** Wärter im Gang; `patrol` steuert ihn in der Haft, Szenen stellen ihn selbst. */
  warden: Human;
  patrol(phase: Patrol, dt: number): void;
  /** Übernimmt die beiden Raumlichter: Sie folgen dem Spieler in den Trakt. */
  light(a: THREE.PointLight, b: THREE.PointLight): void;
  /** Je Bild mit der Lage des Spielers (lokal): Licht und Insassen. */
  update(dt: number, px: number): void;
}

const R = Math.PI / 2;
/** Geschosshöhe der Galerie. */
const GALLERY = 3.2;

export function buildPrison(group: THREE.Group): PrisonRig {
  const { hx, hz, h } = ROOM, f = furnish(), steel = 0x2a2c30, band = 0x3f4a47, yel = 0xe0a21f, wall = 0x8c9096;
  // ---- Aufnahme: Boden, Wände mit Sockelanstrich, Decke
  group.add(canvasPlane(hx * 2 - 0.1, hz * 2 - 0.1, 256, 256, (g) => {
    g.fillStyle = '#5b5e63'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#4a4d52'; g.lineWidth = 3; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64, 256); g.moveTo(0, k * 64); g.lineTo(256, k * 64); g.stroke(); }
    for (let k = 0; k < 90; k++) { g.fillStyle = k % 2 ? '#64676c' : '#505358'; g.fillRect((k * 53) % 250, (k * 91) % 250, 3, 2); }
  }, 0, 0.115, 0, { rotX: -R, repeat: [5, 3.5] }));
  group.add(box(hx * 2 - 0.4, 0.012, 0.14, yel, 0, 0.125, 0.95)); // Besucherlinie
  for (const s of [-1, 1]) {
    group.add(box(0.14, 0.012, 3.6, yel, s * 0.6, 0.125, 3.4)); // Laufweg zum Schalter
    group.add(box(6.6, 0.012, 0.1, 0xd8dadb, -4.6, 0.124, s * 1.1 - 0.35)); // Weg der Eingelieferten zur Schleuse
    group.add(box(hx - 1.2, 1.3, 0.06, band, s * (hx / 2 + 0.6), 0.75, hz - 0.05)); // Frontwand mit Lücke für die Tür
    // Westwand beiderseits der Schleuse
    group.add(box(0.12, h, hz - 1.26, wall, WING_EDGE + 0.06, h / 2, s * (hz + 1.26) / 2), box(0.06, 1.3, hz - 1.3, band, WING_EDGE + 0.15, 0.75, s * (hz + 1.3) / 2), box(0.08, 0.05, hz - 1.3, yel, WING_EDGE + 0.15, 1.42, s * (hz + 1.3) / 2));
    group.add(box(0.2, 2.7, 0.16, 0x3a4a6a, WING_EDGE + 0.1, 1.35, s * 1.28));
  }
  group.add(box(0.12, h - 2.7, 2.6, wall, WING_EDGE + 0.06, (h + 2.7) / 2, 0), box(0.2, 0.16, 2.7, 0x3a4a6a, WING_EDGE + 0.1, 2.76, 0));
  group.add(canvasPlane(2.3, 0.42, 256, 48, (g) => { g.fillStyle = '#e0a21f'; g.fillRect(0, 0, 256, 48); g.fillStyle = '#1c1e21'; g.font = '800 30px sans-serif'; g.textAlign = 'center'; g.fillText('SCHLEUSE · BLOCK A/B', 128, 35, 240); }, WING_EDGE + 0.14, 3.1, 0, { rotY: R }));
  group.add(glowBox(0.1, 0.1, 0.1, 0xff3a2a, WING_EDGE + 0.2, 2.76, 1.05)); // Warnleuchte über dem Tor
  group.add(box(hx * 2 - 0.04, 1.3, 0.06, band, 0, 0.75, -hz + 0.05), box(0.06, 1.3, hz * 2 - 0.04, band, hx - 0.05, 0.75, 0));
  group.add(box(hx * 2 - 0.04, 0.05, 0.08, yel, 0, 1.42, -hz + 0.06), box(0.08, 0.05, hz * 2 - 0.04, yel, hx - 0.06, 1.42, 0)); // Zierlinie
  for (const z of [-3.4, 0, 3.4]) group.add(box(hx * 2 - 0.1, 0.22, 0.3, 0x6d7177, 0, h - 0.12, z)); // Betonbalken
  for (const [x, z] of [[-5.4, -1.6], [4.6, -1.6], [-5.0, 1.9], [4.6, 2.2], [0, 1.9]] as const) {
    group.add(glowBox(1.0, 0.06, 0.34, 0xfff6e0, x, h - 0.26, z));
    group.add(box(1.1, 0.04, 0.04, steel, x, h - 0.3, z - 0.18), box(1.1, 0.04, 0.04, steel, x, h - 0.3, z + 0.18)); // Schutzgitter
  }
  for (const [x, z] of [[-hx + 0.45, -hz + 0.35], [hx - 0.35, -hz + 0.35], [hx - 0.35, hz - 0.35], [-hx + 0.45, hz - 0.35]] as const) {
    group.add(box(0.28, 0.16, 0.28, steel, x, h - 0.3, z), glowBox(0.06, 0.06, 0.06, 0xff2a1a, x, h - 0.36, z)); // Kuppelkameras
  }
  // ---- Schalter hinter Panzerglas
  f.put('Tresen', 0, CLERK_Z + 1.5, 0, yel);
  group.add(glassBox(5.4, 0.95, 0.05, 0, 1.62, CLERK_Z + 1.9, 0x9fc0cc, 0.28));
  for (const x of [-2.7, 0, 2.7]) group.add(box(0.08, 1.0, 0.08, steel, x, 1.62, CLERK_Z + 1.9));
  group.add(box(5.5, 0.06, 0.1, steel, 0, 2.12, CLERK_Z + 1.9), box(5.5, 0.06, 0.1, steel, 0, 1.12, CLERK_Z + 1.9));
  for (let k = 0; k < 6; k++) group.add(box(0.03, 0.18, 0.02, steel, -0.15 + k * 0.06, 1.55, CLERK_Z + 1.93)); // Sprechgitter
  group.add(box(0.5, 0.05, 0.3, 0x9aa0a6, 1.4, 1.18, CLERK_Z + 1.72)); // Durchreiche
  f.put('Schluesselschrank', 4.2, -hz + 0.04, 0, undefined, 1, 1.9).put('Wandloescher', 7.3, -hz + 0.05, 0, undefined, 1, 0.8);
  group.add(box(0.28, 0.34, 0.1, 0xd0202a, 6.6, 1.6, -hz + 0.12), glowBox(0.12, 0.12, 0.04, 0xff4a3a, 6.6, 1.6, -hz + 0.19)); // Notruftaster
  // ---- Erkennungsdienst im Westen: Fotowand, Fingerabdruck, Kleiderkammer
  f.put('Fotowand', -hx + 0.14, 3.5, R).put('Fotostativ', -4.7, 3.5, -R).put('Erfassungstisch', -5.4, -3.0, 0).put('Kleiderkammer', -5.4, -hz + 0.08);
  group.add(canvasPlane(1.5, 1.05, 256, 180, (g) => {
    g.fillStyle = '#f2ecd8'; g.fillRect(0, 0, 256, 180); g.fillStyle = '#7a1f1a'; g.fillRect(0, 0, 256, 34);
    g.fillStyle = '#fff'; g.font = '700 24px sans-serif'; g.textAlign = 'center'; g.fillText('HAUSORDNUNG', 128, 25);
    g.fillStyle = '#2a2c30'; g.textAlign = 'left'; g.font = '600 16px sans-serif';
    ['1. Besuchszeit nur mit Anmeldung', '2. Keine Gegenstände übergeben', '3. Anweisungen der Wärter folgen', '4. Fluchtversuch: Strafverlängerung'].forEach((t, i) => g.fillText(t, 10, 62 + i * 30, 236));
  }, hx - 0.08, 2.3, 1.7, { rotY: -R }));
  // ---- Besucherbereich im Osten
  f.put('Metalldetektor', 0, 2.7).put('Besuchertelefon', 4.9, hz - 0.03, Math.PI);
  f.put('Holzbank', 7.5, 3.5, -R, 0x6a5a48, [0.77, 1, 1]).put('Aktenschrank', 7.6, -0.15, -R, 0x4a5258).put('Aktenschrank', 7.6, 0.5, -R, 0x4a5258);
  f.put('Schreibtisch', 4.6, 0.4, 0, 0xc9302c).put('Buerostuhl', 4.6, -0.5, 0, 0x2a3440);
  for (let k = 0; k < 3; k++) f.put('Spind', hx - 0.3, -3.9 + k * 0.87, -R, 0x4a5a6a);
  group.add(box(0.3, 0.5, 0.3, 0x3a3e44, 5.9, 0.35, 0.6), box(0.28, 0.04, 0.28, 0x1f2226, 5.9, 0.62, 0.6)); // Mülleimer

  // ---- Zellentrakt
  f.put('Zellentrakt', WING_X, 0);
  for (const s of [-1, 1]) CELL_X.forEach((x, k) => {
    for (const up of [0, 1]) {
      const y = up * GALLERY, turn = s < 0 ? 0 : Math.PI;
      if (up || s > 0 || k !== MY_CELL.k) f.put('Zellentuer', x + CELL_DOOR, s * (BARS_Z - 0.1), turn, undefined, 1, y);
      // Bett an der Westwand, Becken mit Toilette an der Ostwand, Wandtisch hinten
      if (up) f.put('Zellenpritsche', x - 1.3, s * 4.5, s * R, 0x5a6a8a, 1, y); else f.put('Stockbett', x - 1.24, s * 4.52, s * R, [0x5a6a8a, 0x6a5a4a, 0x4a6a5a][(k + (s > 0 ? 1 : 0)) % 3], [0.98, 1, 0.9]);
      f.put('Zellensanitaer', x + 1.69, s * 3.9, -R, undefined, 1, y);
      if (!up) f.put('Zellenpult', x + 0.35, s * (hz - 0.03), turn);
    }
  });
  const TABLES = [-16.9, -20.9] as const;
  for (const x of TABLES) f.put('Hafttisch', x, 0.35);
  f.into(group);

  // ---- Bewegliches
  const door = single('Zellentuer'), gate = single('Schleusentor');
  door.position.set(MY_CELL.doorX, PRISON_FLOOR, -BARS_Z + 0.1);
  gate.position.set(WING_EDGE + 0.22, PRISON_FLOOR, 0); gate.rotation.y = R;
  group.add(door, gate);
  const person = (o: HumanOpts, x: number, z: number, ry: number, y = PRISON_FLOOR) => { const p = ownRandom(() => createHuman(o)); p.group.position.set(x, y, z); p.group.rotation.y = ry; group.add(p.group); return p; };
  const inmate = (skin: number, hair: number, hairStyle: HumanOpts['hairStyle'], x: number, z: number, ry: number, y?: number, more?: Partial<HumanOpts>) => person({ ...INMATE, skin, hair, hairStyle, scale: 1.08, ...more }, x, z, ry, y);
  const SEAT = PRISON_FLOOR - 0.025; // Hockerhöhe 0,475 m, die Sitzpose senkt die Hüfte auf 0,5 m
  const seated = [
    inmate(0xd9a577, 0x1a1410, 1, TABLES[0] - 0.86, 0.35, R, SEAT, { beard: true }),
    inmate(0x7a4e2f, 0x1a1410, 0, TABLES[0] + 0.86, 0.35, -R, SEAT, { girth: 0.5 }),
    inmate(0xf0c8a0, 0x8f7a5a, 10, TABLES[1] + 0.86, 0.35, -R, SEAT, { old: true }),
  ];
  for (const p of seated) { p.sit(1); p.animate(0, 0); }
  const atBars = inmate(0xe6b48e, 0x6b4423, 4, CELL_X[3] - 0.5, BARS_Z + 0.42, Math.PI); // gegenüber: Hände am Gitter
  atBars.grip(1, 0);
  const warden = person(WARDEN, WING_EDGE - 1.1, 1.8, -R);
  const above = person({ ...WARDEN, skin: 0xc08a5c, seed: 0.4 }, WING_X, 1.9, R, PRISON_FLOOR + GALLERY); // zweiter Wärter auf der südlichen Galerie
  let t = 0, dir = 1, a: THREE.PointLight | null = null, b: THREE.PointLight | null = null;
  const homeA = new THREE.Vector3(), homeB = new THREE.Vector3(), want = new THREE.Vector3();
  const arms = seated.map((p) => ({ arm: p.group.getObjectByName('armR')!, elbow: p.group.getObjectByName('elbowR')! }));

  return {
    warden,
    cellDoor(k) { door.position.x = MY_CELL.doorX - 1.02 * k; },
    sluice(k) { gate.position.z = -2.36 * k; },
    patrol(phase, dt) {
      const p = warden.group.position, goal = phase === 'away' ? { x: WING_EDGE - 1.1, z: 1.8 } : { x: MY_CELL.doorX - 0.55, z: -1.55 };
      const dx = goal.x - p.x, dz = goal.z - p.z, d = Math.hypot(dx, dz), v = phase === 'away' ? 1.5 : 3.2, step = Math.min(d, v * dt);
      if (d > 0.05) { p.x += (dx / d) * step; p.z += (dz / d) * step; warden.group.rotation.y = Math.atan2(dx, dz); }
      else warden.group.rotation.y = phase === 'away' ? -R : Math.PI; // am Gitter: blickt in die Zelle
      warden.animate(d > 0.05 ? v : 0, dt);
    },
    light(la, lb) { a = la; b = lb; homeA.copy(la.position); homeB.copy(lb.position); },
    update(dt, px) {
      t += dt;
      if (a && b) { // nur zwei Lichter: sie wandern mit dem Spieler durch die Schleuse
        const wing = THREE.MathUtils.clamp((WING_EDGE + 1.5 - px) / 3, 0, 1);
        a.position.lerpVectors(homeA, want.set(Math.max(-26, px - 0.3), 2.55, 0.5), wing); b.position.lerpVectors(homeB, want.set(Math.max(-24, px - 6), 4.9, 0.4), wing);
      }
      seated.forEach((p, i) => { // Schach: abwechselnd greift einer zum Brett
        p.animate(0, dt);
        const u = (t + i * 4.5) % 9, k = Math.max(0, Math.min(1, u / 0.8, (3 - u) / 0.8)), q = k * k * (3 - 2 * k);
        arms[i].arm.rotation.x += (-1.05 - arms[i].arm.rotation.x) * q; arms[i].elbow.rotation.x += (-0.35 - arms[i].elbow.rotation.x) * q;
      });
      atBars.animate(0, dt);
      const g = above.group; // Streife auf der Galerie
      g.position.x += dir * 1.1 * dt;
      if (g.position.x > WING_EDGE - 1.2) dir = -1; else if (g.position.x < WING_X - 6) dir = 1;
      g.rotation.y = dir * R;
      above.animate(1.1, dt);
    },
  };
}
