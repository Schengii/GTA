/** Stockwerke des FBI-Hauptquartiers (nachgeladen mit `interior.ts`): Ermittlungsabteilung, Asservatenkammer und die Aufzugtür. */
import * as THREE from 'three';
import { CLERK_Z, ROOM } from './interiorLayout';
import { LIFT_Z } from '../gameplay/floors';
import { type Geo, merge, rod, vbox, vcyl } from '../render/vcGeo';

type Draw = (g: CanvasRenderingContext2D) => void;
/** Flächen mit Canvas-Textur und Leuchten aus `interior.ts` (hereingereicht, damit kein Importkreis entsteht). */
export interface RoomKit {
  plane(w: number, h: number, pw: number, ph: number, draw: Draw, x: number, y: number, z: number, opts?: { rotY?: number; rotX?: number; repeat?: [number, number]; basic?: boolean }): THREE.Mesh;
  glow(w: number, h: number, d: number, color: number, x: number, y: number, z: number): THREE.Mesh;
  mat: THREE.Material;
}
const { hx, hz, h: H } = ROOM;
const STEEL = 0x9aa2aa, DARK = 0x23272e;

/** Aufzug an der rechten Wand: Rahmen, zwei Türflügel, Rufknopf und Anzeige des Stockwerks. */
export function addLiftDoor(group: THREE.Group, label: string, kit: RoomKit) {
  const x = hx - 0.05, z = LIFT_Z, p: Geo[] = [
    vbox(0.12, 2.55, 0.16, x, 1.32, z - 0.88, 0x6b737b), vbox(0.12, 2.55, 0.16, x, 1.32, z + 0.88, 0x6b737b), vbox(0.12, 0.18, 1.92, x, 2.66, z, 0x6b737b),
    vbox(0.06, 2.42, 0.78, x, 1.31, z - 0.4, 0xb4bac0), vbox(0.06, 2.42, 0.78, x, 1.31, z + 0.4, 0xb4bac0), vbox(0.08, 2.42, 0.03, x - 0.01, 1.31, z, 0x3a3f45), // Türspalt
    vbox(0.05, 0.34, 0.16, x - 0.01, 1.3, z - 1.12, 0x3a3f45), vbox(0.5, 0.012, 1.5, x - 0.28, 0.118, z, 0x5a6068), // Tastenfeld, Schwelle
  ];
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) p.push(vbox(0.064, 2.3, 0.01, x, 1.31, z + s * (0.2 + k * 0.2), 0x9aa2aa)); // Bürststrich der Flügel
  group.add(new THREE.Mesh(merge(p), kit.mat), kit.glow(0.03, 0.06, 0.06, 0xffc24a, x - 0.05, 1.37, z - 1.12), kit.glow(0.03, 0.06, 0.06, 0x5a6068, x - 0.05, 1.23, z - 1.12));
  group.add(kit.plane(1.1, 0.24, 220, 48, (g) => {
    g.fillStyle = '#0c0f13'; g.fillRect(0, 0, 220, 48); g.fillStyle = '#ffb23a'; g.font = '700 30px sans-serif'; g.textAlign = 'center'; g.fillText(label.toUpperCase(), 110, 35, 206);
  }, x - 0.07, 2.94, z, { rotY: -Math.PI / 2, basic: true }));
}

/** 3. Stock: Fallwand mit Fotos und Fäden, Lagekarte, Schreibtische, Besprechungstisch, Fensterfront über der Stadt. */
export function addOpsFloor(group: THREE.Group, kit: RoomKit) {
  const p: Geo[] = [];
  group.add(kit.plane(hx * 2 - 0.1, hz * 2 - 0.1, 128, 128, (g) => { // Teppichfliesen
    g.fillStyle = '#3f4c5e'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#465468'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
    g.strokeStyle = '#384354'; g.lineWidth = 1; for (let k = 4; k < 128; k += 8) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 128); g.stroke(); }
  }, 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [hx * 0.7, hz * 0.7] }));
  // Fallwand: Fotos, Notizen und rote Fäden
  group.add(kit.plane(5.4, 1.95, 540, 195, (g) => {
    g.fillStyle = '#a98a5e'; g.fillRect(0, 0, 540, 195); g.strokeStyle = '#5e452a'; g.lineWidth = 8; g.strokeRect(0, 0, 540, 195);
    const at: [number, number, string, string][] = [[270, 60, 'DANTE', '#e9e4d8'], [130, 50, 'RICO', '#2f6a3a'], [410, 56, 'SALKO', '#5a2d2d'], [70, 140, 'KURIER', '#6a6e74'], [200, 142, 'PIER ?', '#4a7a9a'], [345, 144, 'BRANDNER', '#3a3f52'], [474, 142, '???', '#222831']];
    g.strokeStyle = '#c4281c'; g.lineWidth = 2;
    for (const [a, b] of [[0, 1], [0, 2], [1, 3], [0, 4], [2, 5], [2, 6], [1, 4]]) { g.beginPath(); g.moveTo(at[a][0], at[a][1]); g.lineTo(at[b][0], at[b][1]); g.stroke(); }
    g.textAlign = 'center';
    for (const [x, y, name, c] of at) {
      g.fillStyle = '#f4f1e8'; g.fillRect(x - 27, y - 30, 54, 62); g.fillStyle = '#9fb0bc'; g.fillRect(x - 23, y - 26, 46, 40);
      g.fillStyle = '#c99a72'; g.beginPath(); g.arc(x, y - 10, 9, 0, 7); g.fill(); g.fillStyle = c; g.fillRect(x - 15, y, 30, 14);
      g.fillStyle = '#2a2c30'; g.font = '700 11px sans-serif'; g.fillText(name, x, y + 26, 50); g.fillStyle = '#c4281c'; g.beginPath(); g.arc(x, y - 30, 4, 0, 7); g.fill();
    }
    g.fillStyle = '#ffe98a'; g.fillRect(268, 112, 40, 34); g.fillStyle = '#3a3420'; g.font = '600 10px sans-serif'; g.fillText('Freitag?', 288, 132, 36);
  }, -4.95, 2.15, -hz + 0.09)); // über der Zierleiste
  // Lagekarte als Leuchtwand
  group.add(kit.plane(5.2, 1.95, 520, 195, (g) => {
    g.fillStyle = '#071522'; g.fillRect(0, 0, 520, 195); g.strokeStyle = '#17425e'; g.lineWidth = 3;
    for (let x = 22; x < 520; x += 42) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 195); g.stroke(); }
    for (let y = 18; y < 195; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(520, y); g.stroke(); }
    g.strokeStyle = '#2f8fc4'; g.lineWidth = 9; g.beginPath(); g.moveTo(392, 0); g.bezierCurveTo(380, 70, 410, 120, 396, 195); g.stroke(); // Fluss
    g.fillStyle = '#ffcf4a'; for (const [x, y] of [[106, 82], [232, 114], [316, 50]]) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
    g.strokeStyle = '#ff5a4a'; g.lineWidth = 3; for (const [x, y] of [[190, 146], [442, 82]]) { g.beginPath(); g.arc(x, y, 13, 0, 7); g.stroke(); }
    g.fillStyle = '#dff2ff'; g.font = '700 17px sans-serif'; g.fillText('EINSATZLAGE · LIVE', 14, 24);
  }, 4.95, 2.15, -hz + 0.09, { basic: true }));
  p.push(vbox(5.4, 2.1, 0.06, 4.95, 2.15, -hz + 0.04, DARK));
  // Pult der Einsatzleiterin
  p.push(vbox(4.4, 1.0, 0.8, 0, 0.55, CLERK_Z + 1.5, 0x4a5a6c), vbox(4.6, 0.07, 0.95, 0, 1.08, CLERK_Z + 1.5, 0xd9dde2));
  for (const x of [-1.3, 1.3]) { p.push(vbox(0.72, 0.44, 0.04, x, 1.46, CLERK_Z + 1.35, DARK, 0, 0.1), vbox(0.08, 0.2, 0.06, x, 1.2, CLERK_Z + 1.35, STEEL)); }
  // Schreibtische mit Bildschirm, Tastatur, Akten und Stuhl
  const desk = (x: number, z: number, face: 1 | -1, k: number) => { // face: Seite des Stuhls
    p.push(vbox(1.8, 0.06, 0.9, x, 0.78, z, 0xc9b48e), vbox(0.06, 0.74, 0.8, x - 0.84, 0.4, z, STEEL), vbox(0.06, 0.74, 0.8, x + 0.84, 0.4, z, STEEL), vbox(1.7, 0.4, 0.03, x, 0.55, z - face * 0.4, 0x5a6b7c));
    p.push(vbox(0.62, 0.38, 0.04, x, 1.14, z - face * 0.2, DARK), vbox(0.06, 0.16, 0.06, x, 0.88, z - face * 0.2, DARK), vbox(0.46, 0.02, 0.16, x, 0.82, z + face * 0.14, 0x3a3f45));
    p.push(vbox(0.3, 0.05 + 0.03 * (k % 3), 0.24, x - 0.6, 0.84, z, [0xe6c56a, 0xd98a5a, 0x8ab0c8][k % 3], 0.2), vcyl(0.04, 0.035, 0.1, x + 0.55, 0.81, z + face * 0.1, [0xf4f0e6, 0xc4281c, 0x2a6fd8][k % 3]));
    p.push(vbox(0.5, 0.08, 0.48, x, 0.46, z + face, 0x2a3440), vbox(0.5, 0.55, 0.07, x, 0.8, z + face * 1.24, 0x2a3440), vcyl(0.03, 0.03, 0.36, x, 0.12, z + face, STEEL), vbox(0.5, 0.05, 0.08, x, 0.13, z + face, DARK), vbox(0.08, 0.05, 0.5, x, 0.13, z + face, DARK));
    group.add(kit.glow(0.56, 0.32, 0.01, [0x3180a0, 0x2f9a6a, 0x4a6ac0][k % 3], x, 1.14, z - face * 0.2 + face * 0.026));
  };
  desk(-5.6, 0.95, -1, 0); desk(-5.6, 2.45, 1, 1); desk(-2.9, 2.45, 1, 2);
  // Besprechungstisch mit Stühlen, Karte und Kaffee
  p.push(vbox(3.3, 0.07, 1.1, 3.6, 0.78, 3.7, 0x6a4a30), vbox(0.12, 0.74, 0.7, 2.5, 0.4, 3.7, DARK), vbox(0.12, 0.74, 0.7, 4.7, 0.4, 3.7, DARK));
  for (const [x, s] of [[2.5, -1], [4.6, -1], [2.6, 1], [4.6, 1]] as const) p.push(vbox(0.46, 0.07, 0.46, x, 0.46, 3.7 + s * 1.05, 0x2f4a66), vbox(0.46, 0.5, 0.06, x, 0.78, 3.7 + s * 1.27, 0x2f4a66), vcyl(0.03, 0.03, 0.34, x, 0.12, 3.7 + s * 1.05, STEEL));
  for (const x of [2.7, 4.4]) p.push(vcyl(0.04, 0.035, 0.1, x, 0.815, 3.9, 0xf4f0e6));
  group.add(kit.plane(1.3, 0.8, 130, 80, (g) => { g.fillStyle = '#e6e0cc'; g.fillRect(0, 0, 130, 80); g.strokeStyle = '#8a8f78'; g.lineWidth = 2; for (let k = 10; k < 130; k += 18) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 80); g.stroke(); } for (let k = 10; k < 80; k += 18) { g.beginPath(); g.moveTo(0, k); g.lineTo(130, k); g.stroke(); } g.fillStyle = '#c4281c'; g.beginPath(); g.arc(74, 38, 6, 0, 7); g.fill(); }, 3.5, 0.82, 3.65, { rotX: -Math.PI / 2 }));
  // Fensterfront links: Blick aus dem 3. Stock
  group.add(kit.plane(7.2, 1.8, 720, 180, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 180); sky.addColorStop(0, '#6fa9dc'); sky.addColorStop(1, '#d6e8f4'); g.fillStyle = sky; g.fillRect(0, 0, 720, 180);
    for (let k = 0; k < 26; k++) { const w = 22 + (k * 37) % 30, h = 40 + (k * 53) % 92, x = (k * 71) % 710; g.fillStyle = ['#8d9aa8', '#7b8896', '#a3866f', '#6d7b8c'][k % 4]; g.fillRect(x, 180 - h, w, h); g.fillStyle = 'rgba(235,240,245,.45)'; for (let y = 186 - h; y < 176; y += 9) for (let q = x + 4; q < x + w - 4; q += 7) g.fillRect(q, y, 3, 4); }
  }, -hx + 0.06, 2.1, 1.2, { rotY: Math.PI / 2, basic: true }));
  for (let k = 0; k <= 4; k++) p.push(vbox(0.1, 1.9, 0.08, -hx + 0.09, 2.1, -2.4 + k * 1.8, 0xe6eaee));
  p.push(vbox(0.12, 0.08, 7.3, -hx + 0.1, 3.03, 1.2, 0xe6eaee), vbox(0.2, 0.08, 7.3, -hx + 0.12, 1.17, 1.2, 0xe6eaee));
  // Drucker links, Fahne neben der Fallwand
  p.push(vbox(0.6, 0.9, 0.9, -hx + 0.35, 0.56, -0.6, 0xd6dade), vbox(0.5, 0.1, 0.7, -hx + 0.35, 1.05, -0.6, DARK));
  p.push(vcyl(0.03, 0.03, 2.4, -1.75, 0.1, -hz + 0.4, 0xc9a227), vbox(0.5, 0.9, 0.05, -1.5, 1.95, -hz + 0.4, 0x24527a));
  p.push(vcyl(0.24, 0.2, 0.45, hx - 0.7, 0.1, -1.9, 0x3a3f45, 10), vbox(0.5, 0.8, 0.5, hx - 0.7, 0.95, -1.9, 0x2f7a3a, 0.5));
  group.add(new THREE.Mesh(merge(p), kit.mat));
  for (const [x, z] of [[-4.6, 1.5], [0, 1.5], [4.2, 3.2], [0, -2.6]] as const) group.add(kit.glow(1.7, 0.05, 0.5, 0xf4f8ff, x, H - 0.06, z));
}

/** Untergeschoss: Ausgabe hinter Gittern mit Buch, Regalreihen voller Kartons, Geldpalette, Kisten und Waffenständer. */
export function addEvidenceRoom(group: THREE.Group, kit: RoomKit) {
  const p: Geo[] = [], CARD = [0xb08a58, 0xa07c4c, 0xbd9866, 0x94744a];
  group.add(kit.plane(hx * 2 - 0.1, hz * 2 - 0.1, 256, 192, (g) => {
    g.fillStyle = '#6a6e72'; g.fillRect(0, 0, 256, 192);
    for (let k = 0; k < 160; k++) { g.fillStyle = k % 2 ? '#73777b' : '#616569'; g.fillRect((k * 61) % 254, (k * 97) % 190, 4, 2); }
    g.strokeStyle = '#575b5f'; g.lineWidth = 2; g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 192); g.moveTo(0, 96); g.lineTo(256, 96); g.stroke();
  }, 0, 0.115, 0, { rotX: -Math.PI / 2, repeat: [2, 2] }));
  for (let k = 0; k < 24; k++) p.push(vbox(0.3, 0.012, 0.12, -2.4 + k * 0.42, 0.125, -0.6, k % 2 ? 0x1a1a1a : 0xe6b21a)); // Haltelinie vor der Ausgabe
  // Ausgabe: Theke, Gitter mit Durchreiche, aufgeschlagenes Buch
  const cz = CLERK_Z + 1.5;
  p.push(vbox(5.2, 1.0, 0.8, 0, 0.55, cz, 0x5a6048), vbox(5.4, 0.08, 0.95, 0, 1.08, cz, 0x3a3f33));
  for (let k = 0; k <= 54; k++) { const x = -8 + k * (16 / 54), gap = Math.abs(x) < 1.0; if (Math.abs(x) <= 2.6) p.push(rod(x, gap ? 2.0 : 1.12, cz, x, 3.2, cz, 0.016, 0x4a5058, 4)); else p.push(rod(x, 0.1, cz, x, 3.2, cz, 0.016, 0x4a5058, 4)); }
  for (const y of [2.0, 3.2]) p.push(vbox(16, 0.06, 0.06, 0, y, cz, 0x3a4048));
  for (const x of [-2.7, -1.02, 1.02, 2.7]) p.push(vbox(0.08, 3.1, 0.08, x, 1.65, cz, 0x3a4048));
  p.push(vbox(0.34, 0.03, 0.42, -0.36, 1.14, cz + 0.12, 0xf0ead8, 0.04), vbox(0.34, 0.03, 0.42, 0, 1.14, cz + 0.12, 0xf0ead8, -0.04), vbox(0.74, 0.02, 0.46, -0.18, 1.125, cz + 0.12, 0x5a2a1e)); // Ausgabebuch
  for (let k = 0; k < 6; k++) p.push(vbox(0.24, 0.004, 0.012, -0.36 + (k % 2) * 0.36, 1.158, cz + 0.0 + Math.floor(k / 2) * 0.09, 0x3a4a6a));
  // Regalreihen links: Pfosten, Böden, Kartons mit weißem Etikett
  const shelf = (x: number, z: number, w: number, seed: number) => {
    for (const dx of [-w / 2, 0, w / 2]) for (const dz of [-0.32, 0.32]) p.push(vbox(0.05, 2.3, 0.05, x + dx, 1.25, z + dz, 0x6b737b));
    for (const y of [0.3, 1.0, 1.7]) p.push(vbox(w, 0.05, 0.7, x, y, z, 0x7d858c));
    for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) {
      const s = (seed * 7 + r * 5 + k * 3) % 11, bx = x - w / 2 + 0.38 + k * ((w - 0.76) / 4), by = 0.325 + r * 0.7, bh = 0.3 + (s % 4) * 0.05;
      if (s === 7) { p.push(vbox(0.4, 0.18, 0.4, bx, by + 0.09, z, 0x2a6a9a)); continue; } // Beutel statt Karton
      p.push(vbox(0.5, bh, 0.54, bx, by + bh / 2, z, CARD[s % 4], (s % 3 - 1) * 0.05), vbox(0.2, 0.1, 0.56, bx, by + bh * 0.55, z, 0xf2eee0, (s % 3 - 1) * 0.05));
    }
  };
  shelf(-5.2, 0.2, 3.3, 1); shelf(-5.2, 2.2, 3.3, 2); shelf(-5.2, 4.2, 3.3, 3);
  shelf(-5.0, -hz + 0.5, 4.6, 4); shelf(5.0, -hz + 0.5, 4.6, 5); // hinter dem Gitter
  // Geldpalette unter Folie, Kisten, Fass
  p.push(vbox(1.8, 0.12, 1.1, 2.7, 0.18, 3.2, 0x9a7a4a));
  for (let y = 0; y < 3; y++) for (let k = 0; k < 4; k++) for (let j = 0; j < 2; j++) if (y < 2 || k !== 3) p.push(vbox(0.4, 0.2, 0.5, 2.03 + k * 0.45, 0.35 + y * 0.21, 2.94 + j * 0.53, (k + j + y) % 3 ? 0x6f9a68 : 0x84ad7a), vbox(0.41, 0.205, 0.08, 2.03 + k * 0.45, 0.35 + y * 0.21, 2.94 + j * 0.53, 0xf2eee0));
  p.push(vbox(0.9, 0.7, 0.8, 4.6, 0.46, 4.6, 0x7a5c36), vbox(0.94, 0.06, 0.84, 4.6, 0.84, 4.6, 0x5f4728), vbox(0.8, 0.5, 0.7, 5.6, 0.36, 4.65, 0x8a6a40), vbox(0.7, 0.4, 0.6, 4.65, 1.07, 4.6, 0x4a5a3a, 0.2));
  // Waffenständer an der rechten Wand, jede mit Anhänger
  p.push(vbox(0.12, 1.5, 1.5, hx - 0.12, 1.2, 3.0, 0x4a4238), vbox(0.3, 0.08, 1.5, hx - 0.25, 0.5, 3.0, 0x4a4238));
  for (let k = 0; k < 5; k++) { const z = 2.4 + k * 0.3; p.push(vbox(0.05, 0.95, 0.07, hx - 0.26, 1.1, z, 0x1c1f24, 0, 0.06), vbox(0.06, 0.34, 0.11, hx - 0.26, 0.74, z, k % 2 ? 0x6a4526 : 0x24272c), vbox(0.02, 0.1, 0.07, hx - 0.31, 1.3, z, 0xf2d24a)); }
  // Rohre und Kabelkanal unter der Decke
  for (const z of [-2.8, 3.9]) p.push(rod(-hx, H - 0.35, z, hx, H - 0.35, z, 0.09, 0x7a8288, 8));
  p.push(vbox(16, 0.08, 0.3, 0, H - 0.12, 0.9, 0x8d949a));
  group.add(new THREE.Mesh(merge(p), kit.mat));
  group.add(kit.plane(3.0, 0.7, 300, 70, (g) => { g.fillStyle = '#e6b21a'; g.fillRect(0, 0, 300, 70); g.strokeStyle = '#1a1a1a'; g.lineWidth = 5; g.strokeRect(5, 5, 290, 60); g.fillStyle = '#1a1a1a'; g.textAlign = 'center'; g.font = '700 22px sans-serif'; g.fillText('AUSGABE NUR', 150, 31); g.fillText('GEGEN UNTERSCHRIFT', 150, 55); }, -4.6, 2.6, cz + 0.05));
  for (const [x, z] of [[-5.2, 1.2], [0, 1.4], [3.8, 3.0], [0, -3.2]] as const) group.add(kit.glow(1.5, 0.06, 0.16, 0xeaf4ff, x, H - 0.5, z));
}
