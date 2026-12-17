import * as THREE from 'three';
import { type Geo, extrudeZ, merge, rod, vbox, vcyl } from '../render/vcGeo';

/**
 * Hüllen der Flughafengebäude (Teil von `siteDecor.ts`, nachgeladen): Terminal mit Glasfassade und geschwungenem Dach, Hallen aus
 * Trapezblech mit Schiebetoren, Tower mit Glaskanzel. Sie liegen wenige Zentimeter vor den Häusern aus `airport.ts`, die
 * Kollision und Fernansicht liefern; deren Wohnhausfenster sind damit verdeckt.
 */
const WHITE = 0xd9dcde, FRAME = 0xe4e7e9, STEEL = 0x8d949b, DARK = 0x2a2f35, PANEL = 0xb4babf;
/** Terminal: Mitte, halbe Länge, Vorder- und Rückwand. */
const TX = 2130, HALF = 37, FRONT = -575, BACK = -595;

/** Dachlinie über der Tiefe: hinten flach, vorn hochgezogen und weit auskragend. */
const roofY = (z: number) => { const t = (z + 598) / 28.5; return 10.35 + 1.1 * Math.sin(t * Math.PI * 0.55) + 2.1 * t * t * t; };

/** Undurchsichtige Teile aller Gebäude. */
export function terminalGeometry(y: number, hangars: readonly number[], tower: { x: number; z: number }): Geo {
  const p: Geo[] = [];
  // Terminal: Sockel, Pfosten und Riegel der Glasfassade, Stirnwände aus hellen Paneelen
  for (const [z, s] of [[FRONT, 1], [BACK, -1]] as const) {
    p.push(vbox(HALF * 2 + 0.5, 0.55, 0.34, TX, y + 0.275, z + s * 0.17, 0x55595e));
    for (let k = 0; k <= 20; k++) p.push(vbox(k % 5 ? 0.12 : 0.34, 9.4, k % 5 ? 0.16 : 0.3, TX - HALF + k * 3.7, y + 5.2, z + s * 0.24, FRAME));
    for (const yy of [3.35, 5.95, 8.35]) p.push(vbox(HALF * 2, 0.12, 0.14, TX, y + yy, z + s * 0.23, FRAME));
    p.push(vbox(HALF * 2 + 0.4, 0.9, 0.3, TX, y + 9.75, z + s * 0.15, WHITE));
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 8; k++) p.push(vbox(0.12, 9.9, 2.46, TX + s * (HALF + 0.27), y + 5.0, BACK + 1.25 + k * 2.5, k % 2 ? WHITE : PANEL));
    p.push(vbox(0.06, 1.9, 12, TX + s * (HALF + 0.36), y + 6.4, -585, 0x2f6fb5), vbox(0.07, 0.35, 12, TX + s * (HALF + 0.37), y + 5.1, -585, 0xe0b400)); // Farbbänder
  }
  // Geschwungenes Dach: Querschnitt über die Tiefe, entlang x gezogen
  const n = 14, up: [number, number][] = [], low: [number, number][] = [];
  for (let k = 0; k <= n; k++) { const z = -598 + (28.5 * k) / n, t = k / n; up.push([z, roofY(z)]); low.unshift([z, roofY(z) - 0.22 - 0.75 * Math.sin(Math.min(1, t * 1.15) * Math.PI) - 0.1]); }
  const roof = extrudeZ([...up, ...low], -HALF - 2.4, HALF + 2.4, 0xc3c8cc);
  roof.rotateY(-Math.PI / 2); roof.translate(TX, y, 0); // (z, y) des Querschnitts wird zu Welt-z, die Länge zu x
  p.push(roof);
  for (let k = 0; k <= 10; k++) { // Streben unter der Auskragung, Rippen auf dem Dach
    const x = TX - HALF + k * 7.4;
    p.push(rod(x, y + 7.6, FRONT + 0.3, x, y + roofY(-571.2) - 0.45, -571.2, 0.09, FRAME, 6));
    for (let i = 0; i < 7; i++) { const a = -597.6 + i * 4, b = a + 4; p.push(rod(x, y + roofY(a) + 0.02, a, x, y + roofY(b) + 0.02, b, 0.07, 0x9ea5ab, 4)); }
  }
  for (const k of [-1, 0, 1]) for (let i = 0; i < 4; i++) { const z = -594.5 + i * 4.2; p.push(vbox(9, 0.3, 1.8, TX + k * 22, y + roofY(z) + 0.1, z, 0x587a90)); } // Oberlichter
  // Lüftungsgeräte und Antennen am hinteren Dachrand
  for (const x of [2102, 2119, 2141, 2158]) p.push(vbox(3, 1.1, 1.6, x, y + roofY(-596.6) + 0.55, -596.6, 0x9aa0a6), vcyl(0.55, 0.55, 0.1, x - 0.7, y + roofY(-596.6) + 1.1, -596.6, DARK, 10), vcyl(0.55, 0.55, 0.1, x + 0.7, y + roofY(-596.6) + 1.1, -596.6, DARK, 10));
  // Windfang am Haupteingang, Abfahrtstafeln am Vordach
  for (const x of [2105, 2130]) { p.push(vbox(4.6, 3.1, 1.2, x, y + 1.55, FRONT + 0.65, 0x3a4148), vbox(5, 0.25, 1.6, x, y + 3.2, FRONT + 0.8, FRAME)); for (const s of [-1, 1]) p.push(vbox(0.1, 2.6, 0.05, x + s * 0.05, y + 1.35, FRONT + 1.28, FRAME)); }

  // Hallen: Trapezblech, Sockel, Schiebetore mit Fensterband, Laufschiene, Fallrohre
  for (const hx of hangars) {
    for (const s of [-1, 1]) {
      p.push(vbox(36.2, 11, 0.06, hx, y + 6.5, -600 + s * 13.04, 0xa9b0b5), vbox(0.06, 11, 26.2, hx + s * 18.04, y + 6.5, -600, 0xa9b0b5));
      for (let k = 0; k <= 36; k += 2) if (s < 0 || Math.abs(k - 18) > 11) p.push(vbox(0.3, 11, 0.05, hx - 18 + k, y + 6.5, -600 + s * 13.1, 0x949ba1));
      for (let k = 0; k <= 26; k += 2) p.push(vbox(0.05, 11, 0.3, hx + s * 18.1, y + 6.5, -613 + k, 0x949ba1));
      for (let k = 0; k < 4; k++) p.push(vbox(0.07, 1.2, 3.4, hx + s * 18.14, y + 8.8, -609.6 + k * 6.4, 0x3d5566)); // Lichtband
      p.push(rod(hx + s * 17.7, y, -586.8, hx + s * 17.7, y + 12, -586.8, 0.09, STEEL, 6));
    }
    const door = -586.46; // Tor: vier Flügel
    for (let k = 0; k < 4; k++) {
      const x = hx - 8.25 + k * 5.5;
      p.push(vbox(5.3, 8.8, 0.1, x, y + 4.5, door, k % 2 ? 0x66717a : 0x5d6871), vbox(4.7, 0.9, 0.06, x, y + 6.6, door + 0.06, 0x9db7c4));
      for (let i = 0; i < 3; i++) p.push(vbox(5.3, 0.1, 0.06, x, y + 1.6 + i * 1.6, door + 0.06, 0x4b555d));
      for (const o of [-2.6, 2.6]) p.push(vbox(0.12, 8.8, 0.08, x + o, y + 4.5, door + 0.06, 0x4b555d));
    }
    p.push(vbox(34, 0.3, 0.3, hx, y + 9.15, door, 0x4b555d));
    for (let k = 0; k < 22; k++) p.push(vbox(1, 0.5, 0.05, hx - 10.5 + k, y + 0.35, door + 0.1, k % 2 ? 0xe0b400 : DARK)); // Warnstreifen
  }

  // Tower: Betonschaft mit Schattenfugen und Treppenhausfenstern, Umgang mit Geländer, Kanzeldach mit Antennen
  const { x: tx, z: tz } = tower;
  for (const s of [-1, 1]) {
    p.push(vbox(6.1, 26, 0.05, tx, y + 13, tz + s * 3.03, 0xbcbcb6), vbox(0.05, 26, 6.1, tx + s * 3.03, y + 13, tz, 0xb2b2ac));
    for (let k = 1; k < 8; k++) p.push(vbox(6.14, 0.07, 0.02, tx, y + k * 3.2, tz + s * 3.07, 0x8a8a84), vbox(0.02, 0.07, 6.14, tx + s * 3.07, y + k * 3.2, tz, 0x8a8a84));
    for (let k = 1; k < 8; k++) p.push(vbox(0.04, 1.7, 0.6, tx + s * 3.08, y + k * 3.2 - 1.4, tz, 0x2f4454));
  }
  p.push(vcyl(6.6, 4.4, 1.2, tx, y + 24.7, tz, 0xa8a8a2, 12), vcyl(6.7, 6.7, 0.2, tx, y + 25.9, tz, 0x7a7e84, 12));
  for (let k = 0; k < 12; k++) {
    const at = (i: number, r: number, h: number) => { const a = ((i + 0.5) / 12) * Math.PI * 2; return [tx + Math.sin(a) * r, y + h, tz + Math.cos(a) * r] as const; };
    const a = at(k, 6.5, 26.1), b = at(k, 6.5, 27.1), c = at(k + 1, 6.5, 27.1), d = at(k + 1, 6.5, 26.6), e = at(k, 6.5, 26.6);
    p.push(rod(...a, ...b, 0.04, FRAME, 4), rod(...b, ...c, 0.04, FRAME, 4), rod(...e, ...d, 0.025, FRAME, 3));
  }
  for (const s of [-1, 1]) for (let k = -2; k <= 2; k++) p.push(rod(tx + k * 2.4, y + 26, tz + s * 4.82, tx + k * 2.5, y + 29, tz + s * 5.02, 0.07, FRAME, 4), rod(tx + s * 4.82, y + 26, tz + k * 2.4, tx + s * 5.02, y + 29, tz + k * 2.5, 0.07, FRAME, 4));
  for (const [dx, dz, h] of [[-3, -3, 3.4], [3, -3, 2.6], [3, 3, 3]]) p.push(rod(tx + dx, y + 29.5, tz + dz, tx + dx, y + 29.5 + h, tz + dz, 0.04, STEEL, 4));
  p.push(vcyl(0.9, 0.5, 0.7, tx - 2, y + 29.5, tz + 2, WHITE, 10));
  return merge(p);
}

/** Verglasung (glänzendes Material): Fassadenfelder des Terminals und Kanzel des Towers. */
export function terminalGlass(y: number, tower: { x: number; z: number }): Geo {
  const p: Geo[] = [];
  for (const [z, s] of [[FRONT, 1], [BACK, -1]] as const) for (let k = 0; k < 20; k++) {
    const x = TX - HALF + 1.85 + k * 3.7;
    for (const [y0, h, c] of [[0.55, 2.8, 0x3b5566], [3.35, 2.6, 0x4a6b80], [5.95, 2.4, 0x557a91], [8.35, 1.0, 0x5d859c]] as const) {
      const t = 1 + (((k * 7 + Math.round(y0 * 3)) % 5) - 2) * 0.05; // leicht unterschiedliche Scheiben
      const col = new THREE.Color(c).multiplyScalar(t).getHex();
      p.push(vbox(3.7, h, 0.05, x, y + y0 + h / 2, z + s * 0.17, col));
    }
  }
  const { x: tx, z: tz } = tower;
  for (const s of [-1, 1]) {
    const a = vbox(9.7, 3, 0.05, 0, 0, 0, 0x36505f); a.rotateX(s * 0.066); a.translate(tx, y + 27.5, tz + s * 4.88); p.push(a);
    const b = vbox(0.05, 3, 9.7, 0, 0, 0, 0x36505f); b.rotateZ(-s * 0.066); b.translate(tx + s * 4.88, y + 27.5, tz); p.push(b);
  }
  return merge(p);
}
