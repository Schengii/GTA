import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { KIND, Mesher } from '../render/mesher';
import { merge, vbox, vcyl, type Geo } from '../render/vcGeo';
import { TRAM_STOP_SPOTS } from './tramRoute';
import { SIDEWALK_H, type Collider } from './city';
import { stopName } from './names';
import { railMaterial } from './railScene';
import { formatClock } from '../render/daynight';

/**
 * Schönere Haltestellen (nachgeladen, nur Ausstattung, keine Spiellogik):
 * - Bushaltestellen (nahe dem Spieler): Fahrgastinformation mit Abfahrten, Fahrkartenautomat, Mülleimer, Fahrradbügel, Blindenleitstreifen
 * - Straßenbahnhalte: Wartehalle mit Glasrückwand, Leuchtvitrine, Netzplan, Bank, Haltestellenzeichen, Automat; die Tafel zeigt die wirklichen Ankünfte
 * Die Abfahrtszeiten der Busse sind ein Takt aus der Spielzeit (kein echter Fahrplan der Fahrzeuge).
 */
const BLUE = 0x1f5fbf, DARK = 0x23282e, TACTILE = 0xe6d27a;
const LINE_NAMES = ['Hauptbahnhof', 'Marktplatz', 'Westend', 'Ostbahnhof', 'Rathaus', 'Flughafen', 'Stadion', 'Hafen', 'Altstadt'];
const hash = (a: number, b: number) => { let h = (Math.imul(Math.floor(a) | 0, 374761393) ^ Math.imul(Math.floor(b) | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return (h ^ (h >>> 16)) >>> 0; };

const solidMat = () => new THREE.MeshLambertMaterial({ vertexColors: true });

/** Wartehäuschen-Zubehör in lokalen Koordinaten (x zur Straße hin positiv, z in Fahrtrichtung). */
type Spot = [x: number, z: number, r: number, h: number];
function stopFurniture(p: Geo[], sx: number, sz: number): Spot[] {
  // Mülleimer mit Deckel
  p.push(vcyl(0.22, 0.2, 0.85, sx, 0, sz - 2.6, 0x3d5a3a, 8), vcyl(0.24, 0.24, 0.08, sx, 0.85, sz - 2.6, DARK, 8));
  // Fahrkartenautomat mit Bildschirm und Münzfach
  p.push(vbox(0.55, 1.5, 0.42, sx + 0.1, 0.75, sz - 3.4, BLUE), vbox(0.03, 0.34, 0.3, sx + 0.38, 1.2, sz - 3.4, 0x0a1a2a), vbox(0.03, 0.12, 0.16, sx + 0.38, 0.8, sz - 3.4, 0xc8ccd2));
  // Fahrradbügel
  for (let k = 0; k < 3; k++) { const z = sz + 4.6 + k * 0.55; p.push(vcyl(0.025, 0.025, 0.8, sx, 0, z - 0.2, 0x8c9299, 5), vcyl(0.025, 0.025, 0.8, sx, 0, z + 0.2, 0x8c9299, 5), vbox(0.05, 0.05, 0.45, sx, 0.8, z, 0x8c9299)); }
  return [[sx, sz - 2.6, 0.25, 0.9], [sx + 0.1, sz - 3.4, 0.35, 1.5], [sx, sz + 5.15, 0.7, 0.8]];
}

interface Board { tex: THREE.CanvasTexture; ctx: CanvasRenderingContext2D; x: number; z: number; seed: number; last: string; title: string }

function newBoard(title: string, x: number, z: number, seed: number, group: THREE.Group, lx: number, ly: number, lz: number, boards: Board[]) {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 160;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  for (const f of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.69), mat); m.position.set(lx, ly, lz + f * 0.055); m.rotation.y = f > 0 ? 0 : Math.PI; group.add(m); }
  boards.push({ tex, ctx: canvas.getContext('2d')!, x, z, seed, last: '', title });
}

/** Ein Takt je Zeile: Linie, Ziel, Minuten bis zur Abfahrt (Spielzeit). */
function rows(b: Board, time01: number, near: boolean): { line: string; dest: string; text: string }[] {
  const min = time01 * 1440;
  return [0, 1, 2].map((k) => {
    const h = hash(b.seed, k + 7), period = 6 + (h % 7) * 2, phase = (h >>> 5) % period;
    const left = Math.ceil((phase - min % period + period) % period);
    return { line: String(2 + (h >>> 9) % 38), dest: LINE_NAMES[(h >>> 13) % LINE_NAMES.length], text: k === 0 && near ? 'Einfahrt' : left <= 0 ? 'Jetzt' : `${left} min` };
  });
}

/** Abfahrten der Straßenbahn aus der wirklichen Lage der Bahnen (Sekunden bis zur Ankunft). */
export function tramRows(sec: readonly number[]): { line: string; dest: string; text: string }[] {
  if (!sec.length) return [{ line: TRAM_LINE_NO, dest: 'Innenstadtring', text: '–' }];
  return sec.slice(0, 3).map((t) => ({ line: TRAM_LINE_NO, dest: 'Innenstadtring', text: t <= 0 ? 'Jetzt' : t < 20 ? 'Einfahrt' : `${Math.max(1, Math.round(t / 60))} min` }));
}

function draw(b: Board, time01: number, r: { line: string; dest: string; text: string }[]) {
  const key = r.map((x) => x.line + x.dest + x.text).join('|') + formatClock(time01);
  if (key === b.last) return;
  b.last = key;
  const c = b.ctx;
  c.fillStyle = '#0a1226'; c.fillRect(0, 0, 256, 160);
  c.fillStyle = '#1f3c78'; c.fillRect(0, 0, 256, 34);
  c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.textAlign = 'left'; c.font = '700 20px sans-serif'; c.fillText(b.title, 8, 18, 150);
  c.textAlign = 'right'; c.font = '700 22px monospace'; c.fillText(formatClock(time01), 248, 18);
  r.forEach((x, i) => {
    const y = 56 + i * 36;
    c.fillStyle = '#ffd24a'; c.fillRect(6, y - 12, 38, 26); c.fillStyle = '#10151f'; c.textAlign = 'center'; c.font = '800 20px sans-serif'; c.fillText(x.line, 25, y + 1);
    c.fillStyle = '#f2f4f8'; c.textAlign = 'left'; c.font = '600 18px sans-serif'; c.fillText(x.dest, 52, y + 1, 110);
    c.textAlign = 'right'; c.fillStyle = x.text === 'Einfahrt' || x.text === 'Jetzt' ? '#5be37c' : '#ffd24a'; c.font = '700 20px sans-serif'; c.fillText(x.text, 250, y + 1, 78);
  });
  b.tex.needsUpdate = true;
}

/** Gemeinsame Bildtafeln der Straßenbahnhalte (Haltestellenzeichen, Plakat, Netzplan) als eine Textur; Ausschnitte in `ART`. */
const ART = { sign: [0, 0, 128, 128], ad: [128, 0, 128, 192], map: [256, 0, 256, 192] } as const;
function artTexture(): THREE.Texture {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 192;
  const c = canvas.getContext('2d')!;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  // Haltestellenzeichen: gelbe Scheibe, grüner Ring, grünes H; darunter Linie 4
  c.fillStyle = '#2b2f34'; c.fillRect(0, 0, 128, 192);
  c.fillStyle = '#f6c915'; c.beginPath(); c.arc(64, 64, 60, 0, 7); c.fill();
  c.strokeStyle = '#0d7a3c'; c.lineWidth = 9; c.beginPath(); c.arc(64, 64, 50, 0, 7); c.stroke();
  c.fillStyle = '#0d7a3c'; c.font = '900 70px Arial, sans-serif'; c.fillText('H', 64, 68);
  // Plakat
  const g = c.createLinearGradient(0, 0, 0, 192); g.addColorStop(0, '#1d6fa5'); g.addColorStop(0.62, '#8fd0e8'); g.addColorStop(0.63, '#e8cf93'); g.addColorStop(1, '#d9b877');
  c.fillStyle = g; c.fillRect(128, 0, 128, 192);
  c.fillStyle = '#ffe27a'; c.beginPath(); c.arc(220, 40, 16, 0, 7); c.fill();
  c.fillStyle = '#c8281c'; c.beginPath(); c.moveTo(150, 140); c.lineTo(186, 92); c.lineTo(222, 140); c.fill(); c.fillStyle = '#f4f1e8'; c.fillRect(184, 92, 4, 70);
  c.fillStyle = '#ffffff'; c.font = '900 22px Arial, sans-serif'; c.fillText('AB ANS', 186, 22); c.fillText('MEER', 186, 176);
  // Netzplan: Ringlinie mit zwölf Halten
  c.fillStyle = '#f4f4f0'; c.fillRect(256, 0, 256, 192); c.fillStyle = '#c41e2c'; c.fillRect(256, 0, 256, 30);
  c.fillStyle = '#fff'; c.font = '700 17px Arial, sans-serif'; c.fillText('Linie 4  Innenstadtring', 384, 16);
  c.strokeStyle = '#c41e2c'; c.lineWidth = 7; c.strokeRect(300, 54, 168, 112);
  c.fillStyle = '#fff'; c.strokeStyle = '#222'; c.lineWidth = 2.5;
  for (const [x, y] of [[330, 54], [384, 54], [438, 54], [468, 80], [468, 110], [468, 140], [438, 166], [384, 166], [330, 166], [300, 140], [300, 110], [300, 80]]) { c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); c.stroke(); }
  c.fillStyle = '#9aa0a8'; for (let k = 0; k < 5; k++) c.fillRect(322, 78 + k * 15, 70 + (k * 37) % 50, 4);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
/** Fläche mit Ausschnitt aus `artTexture`, Vorderseite in Richtung ry. */
function artPlane(part: keyof typeof ART, x: number, y: number, z: number, w: number, h: number, ry: number): THREE.BufferGeometry {
  const [u, v, pw, ph] = ART[part], g = part === 'sign' ? new THREE.CircleGeometry(w / 2, 20) : new THREE.PlaneGeometry(w, h), uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (u + uv.getX(i) * pw) / 512, 1 - (v + (1 - uv.getY(i)) * ph) / 192);
  return g.toNonIndexed().rotateY(ry).translate(x, y, z);
}
function nameTexture(name: string): THREE.Texture {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 48;
  const c = canvas.getContext('2d')!; c.fillStyle = '#1b1f24'; c.fillRect(0, 0, 512, 48); c.fillStyle = '#c41e2c'; c.fillRect(0, 0, 60, 48);
  c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = '700 34px Arial, sans-serif'; c.fillText(TRAM_LINE_NO, 30, 26); c.textAlign = 'left'; c.font = '600 30px Arial, sans-serif'; c.fillText(name, 76, 26, 420);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
const TRAM_LINE_NO = '4';
const paneMat = new THREE.MeshPhongMaterial({ color: 0xa9c4cf, transparent: true, opacity: 0.24, depthWrite: false, specular: 0x9ab0c0, shininess: 90, side: THREE.DoubleSide });

/** Bau der Wartehalle in lokalen Koordinaten (x zum Gleis hin, Bordstein bei x = 0,6; z in Fahrtrichtung). Rein, für Tests. */
export function tramShelter(): Mesher {
  const m = new Mesher(), BACK = -1.38, L = 2.75, FRAME = 0x2b3036, C = KIND.concrete, P = KIND.paving;
  m.box(0.46, 0.002, 0, 0.26, 0.05, 27, 0xcfcbc1, C); // heller Formstein an der Kante
  for (let z = -13; z < 13; z += 1) m.box(0.16, 0.004, z + 0.5, 0.3, 0.016, 0.96, TACTILE, P);
  m.box(-0.6, 0.004, 0, 1.2, 0.014, 0.5, TACTILE, P); // Auffindestreifen zur Tür
  // Dach: flacher Bogen, nach hinten geneigt, Unterseite hell, Lichtband
  const arc = Array.from({ length: 7 }, (_, k) => { const t = k / 6; return { s: BACK - 0.14 + t * 1.86, u: 2.46 + 0.3 * t + 0.1 * Math.sin(t * Math.PI) }; });
  const F = [{ x: 0, y: 0, z: -L - 0.15, h: 0 }, { x: 0, y: 0, z: L + 0.15, h: 0 }];
  m.sweep(F, arc.map((p) => ({ ...p, u: p.u + 0.07 })), 0x3a4149); m.sweep(F, arc.map((p) => p).reverse(), 0xd8dade, KIND.ceiling);
  for (const e of [-1, 1]) for (let k = 0; k < 6; k++) { const a = arc[k], b = arc[k + 1], z = e * (L + 0.15); m.quad([a.s, a.u, z], [b.s, b.u, z], [b.s, b.u + 0.07, z], [a.s, a.u + 0.07, z], FRAME, 0, true); }
  m.box(arc[6].s + 0.02, arc[6].u - 0.09, 0, 0.05, 0.19, 2 * L + 0.3, 0xc41e2c, 0, 0, true); m.box(arc[0].s, arc[0].u - 0.02, 0, 0.1, 0.1, 2 * L + 0.3, FRAME, 0, 0, true); // rote Blende vorn, Rinne hinten
  m.box(-0.45, 2.66, 0, 0.12, 0.03, 2 * L - 0.8, 0xfff3d6, KIND.glow, 0, true);
  // Tragwerk: drei Stützen hinten mit Kragarmen, Scheibenrahmen
  for (const z of [-L, 0, L]) { m.box(BACK, 0, z, 0.1, 2.5, 0.1, FRAME); m.rod([BACK, 2.1, z], [-0.35, 2.66, z], 0.035, FRAME, 4); m.box(BACK, 0, z, 0.24, 0.03, 0.24, 0x7d838a); }
  for (const y of [0.22, 2.24]) m.box(BACK, y, 0, 0.05, 0.05, 2 * L, FRAME);
  m.box(BACK + 0.5, 0.22, L, 1, 0.05, 0.05, FRAME); m.box(BACK + 0.5, 2.24, L, 1, 0.05, 0.05, FRAME); m.box(BACK + 1, 0, L, 0.06, 2.6, 0.06, FRAME);
  for (const z of [-2.05, -0.7, 0.7, 2.05]) m.box(BACK + 0.02, 1.32, z, 0.012, 0.06, 1.15, 0xe8eaec); // Sichtstreifen auf dem Glas
  // Leuchtvitrine als Seitenwand, Fahrplan an der Rückwand
  m.box(BACK + 0.62, 0.12, -L, 1.24, 2.1, 0.16, FRAME); m.box(BACK + 0.62, 0, -L, 1.0, 0.14, 0.12, 0x191c20);
  m.box(BACK + 0.05, 0.92, 1.35, 0.05, 1.0, 1.28, FRAME);
  // Bank mit Holzleisten, Armlehnen, Anlehnbügel
  for (let k = 0; k < 4; k++) m.box(BACK + 0.26 + k * 0.1, 0.46, -0.9, 0.075, 0.035, 2.3, 0x9a6b3f);
  for (let k = 0; k < 2; k++) m.box(BACK + 0.17, 0.62 + k * 0.13, -0.9, 0.035, 0.09, 2.3, 0x9a6b3f);
  for (const z of [-1.95, -0.9, 0.15]) { m.box(BACK + 0.4, 0, z, 0.06, 0.46, 0.06, FRAME); m.box(BACK + 0.36, 0.42, z, 0.46, 0.04, 0.05, FRAME); m.box(BACK + 0.4, 0.68, z, 0.36, 0.03, 0.05, FRAME); m.box(BACK + 0.56, 0.48, z, 0.04, 0.2, 0.05, FRAME); }
  m.rod([BACK + 0.22, 0.85, 0.75], [BACK + 0.22, 0.85, 1.95], 0.035, 0x9aa0a6, 6);
  // Abfallbehälter, Fahrkartenautomat, Haltestellenmast, Anzeigemast
  m.box(-0.95, 0.12, 3.35, 0.4, 0.78, 0.4, 0x39424a); m.box(-0.95, 0.9, 3.35, 0.44, 0.05, 0.44, FRAME); m.box(-0.95, 0.74, 3.35, 0.42, 0.1, 0.24, 0x0f1113); m.box(-0.95, 0, 3.35, 0.16, 0.12, 0.16, FRAME);
  m.box(-0.75, 0, 4.4, 0.5, 1.66, 0.62, 0x31383f); m.box(-0.75, 1.66, 4.4, 0.54, 0.06, 0.66, 0xc41e2c); m.box(-0.49, 1.08, 4.4, 0.03, 0.36, 0.44, 0x7fb6e8, KIND.glow); m.box(-0.49, 0.72, 4.4, 0.04, 0.24, 0.44, 0xc9ced3); m.box(-0.48, 0.36, 4.4, 0.04, 0.16, 0.3, 0x0f1113);
  m.rod([0.05, 0, 5.1], [0.05, 3.2, 5.1], 0.045, 0x9aa0a6, 8); m.box(0.05, 2.14, 5.1, 0.05, 0.22, 0.62, 0xc41e2c); m.box(0.08, 1.1, 5.1, 0.05, 0.7, 0.46, 0xe9ebee);
  m.rod([-0.2, 0, -3.5], [-0.2, 2.75, -3.5], 0.05, FRAME, 8); m.box(-0.2, 1.9, -3.5, 1.2, 0.8, 0.1, 0x15181c, 0, 0, true);
  return m;
}

/** Wartehalle der Straßenbahn: Bau, Glas, Plakat und Netzplan, Name und Abfahrtstafel. */
function tramStop(group: THREE.Group, boards: Board[], i: number, spot: { x: number; z: number; heading: number }, shared: { geo: THREE.BufferGeometry; glass: THREE.BufferGeometry; art: THREE.BufferGeometry; artMat: THREE.Material }, cols: Collider[]) {
  const g = new THREE.Group(); g.position.set(spot.x, SIDEWALK_H, spot.z); g.rotation.y = spot.heading;
  const body = new THREE.Mesh(shared.geo, railMaterial()); body.castShadow = body.receiveShadow = true;
  const name = stopName(spot.x + Math.cos(spot.heading) * 7.6, spot.z - Math.sin(spot.heading) * 7.6).split(' / ').pop()!;
  const faces = mergeGeometries([new THREE.PlaneGeometry(3, 0.17).rotateY(Math.PI / 2).translate(0.395, 2.76, 0), new THREE.PlaneGeometry(2.2, 0.2).rotateY(Math.PI / 2).translate(-1.3, 2.32, 0)])!;
  g.add(body, new THREE.Mesh(shared.glass, paneMat), new THREE.Mesh(shared.art, shared.artMat), new THREE.Mesh(faces, new THREE.MeshBasicMaterial({ map: nameTexture(name) })));
  newBoard(name, spot.x, spot.z, i, g, -0.2, 2.3, -3.5, boards);
  const sa = Math.sin(spot.heading), ca = Math.cos(spot.heading);
  for (const [lx, lz, r, h] of [[-0.95, 3.35, 0.25, 0.95], [-0.75, 4.4, 0.36, 1.7], [-0.2, -3.5, 0.08, 2.7], [0.05, 5.1, 0.08, 3.2], ...[-2.75, -2.05, -1.35, -0.65, 0.05, 0.75, 1.45, 2.15, 2.75].map((z) => [-1.38, z, 0.12, 2.5]), [-1.0, -2.75, 0.15, 2.2], [-0.6, -2.75, 0.15, 2.2], [-0.95, 2.75, 0.1, 2.4], [-1.05, -1.6, 0.3, 0.5], [-1.05, -0.9, 0.3, 0.5], [-1.05, -0.2, 0.3, 0.5]] as Spot[]) cols.push({ x: spot.x + lx * ca + lz * sa, z: spot.z - lx * sa + lz * ca, r, h });
  group.add(g);
  return g;
}

/** Bushaltestelle: Zubehör im lokalen Rahmen (z in Fahrtrichtung, x = -Richtung zum Gehweg), Anzeige und Leitstreifen. */
function busStop(boards: Board[], s: { x: number; z: number; dx: number; dz: number }): { g: THREE.Group; cols: Collider[] } {
  const g = new THREE.Group(); g.position.set(s.x, SIDEWALK_H, s.z); g.rotation.y = Math.atan2(s.dx, s.dz);
  const p: Geo[] = [];
  const spots = [...stopFurniture(p, -4.3, 3), [-3.9, 0.8, 0.08, 2.6] as Spot];
  const a = Math.atan2(s.dx, s.dz), sa = Math.sin(a), ca = Math.cos(a);
  const fell = () => { g.visible = false; for (const c of cols) c.r = -1e3; return () => {}; }; // Ausstattung zerfällt als Ganzes
  const cols: Collider[] = spots.map(([lx, lz, r, h]) => ({ x: s.x + lx * ca + lz * sa, z: s.z - lx * sa + lz * ca, r, h }));
  cols.forEach((c) => { c.fell = fell; });
  p.push(vbox(0.5, 0.012, 9, -3.75, 0.006, 4, TACTILE));
  p.push(vcyl(0.05, 0.05, 2.6, -3.9, 0, 0.8, 0x8c9299, 6), vbox(1.2, 0.8, 0.1, -3.9, 2.3, 0.8, 0x15181c));
  g.add(new THREE.Mesh(merge(p), solidMat()));
  newBoard('Bus', s.x, s.z, hash(s.x, s.z), g, -3.9, 2.3, 0.8, boards);
  return { g, cols };
}

export class StopDecor {
  readonly group = new THREE.Group();
  private stops = new Map<string, { g: THREE.Group; boards: Board[]; cols: Collider[] }>();
  private fixed: Board[] = [];
  private tramStops: THREE.Group[] = [];
  private tick = 0;

  constructor(scene: THREE.Scene, private extra: Collider[] = []) {
    this.group.name = 'stopDecor';
    // Rückwand in zwei Feldern, Seitenscheibe vorn
    const pane = (w: number, h: number, ry: number, x: number, y: number, z: number) => new THREE.PlaneGeometry(w, h).rotateY(ry).translate(x, y, z);
    const shared = {
      geo: tramShelter().build(),
      glass: mergeGeometries([pane(2.65, 1.97, Math.PI / 2, -1.38, 1.25, -1.375), pane(2.65, 1.97, Math.PI / 2, -1.38, 1.25, 1.375), pane(0.95, 1.97, 0, -0.88, 1.25, 2.75)])!,
      art: mergeGeometries([
        artPlane('ad', -0.76, 1.2, -2.665, 1.1, 1.85, 0), artPlane('ad', -0.76, 1.2, -2.835, 1.1, 1.85, Math.PI), artPlane('map', -1.3, 1.42, 1.35, 1.2, 0.9, Math.PI / 2),
        artPlane('sign', 0.05, 2.75, 5.16, 0.66, 0.66, 0), artPlane('sign', 0.05, 2.75, 5.04, 0.66, 0.66, Math.PI), artPlane('map', 0.112, 1.45, 5.1, 0.42, 0.62, Math.PI / 2),
      ])!,
      artMat: new THREE.MeshBasicMaterial({ map: artTexture() }),
    };
    TRAM_STOP_SPOTS.forEach((s, i) => this.tramStops.push(tramStop(this.group, this.fixed, i, s, shared, extra)));
    scene.add(this.group);
  }

  /** Haltestellen im Umkreis aufbauen und fern abbauen; Tafeln etwa einmal je Sekunde neu zeichnen. */
  update(dt: number, px: number, pz: number, stops: readonly { x: number; z: number; dx: number; dz: number }[], buses: readonly { x: number; z: number }[], time01: number, trams: { arrivals(i: number): number[] } | null = null) {
    this.tick -= dt;
    if (this.tick > 0) return;
    this.tick = 1;
    const seen = new Set<string>();
    for (const s of stops) {
      const k = `${Math.round(s.x)},${Math.round(s.z)}`;
      seen.add(k);
      if (!this.stops.has(k)) { const boards: Board[] = []; const { g, cols } = busStop(boards, s); this.group.add(g); this.extra.push(...cols); this.stops.set(k, { g, boards, cols }); }
    }
    for (const [k, v] of this.stops) if (!seen.has(k)) {
      this.group.remove(v.g);
      for (const c of v.cols) { const i = this.extra.indexOf(c); if (i >= 0) this.extra.splice(i, 1); }
      v.g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); const mat = m.material as THREE.MeshBasicMaterial; mat.map?.dispose(); mat.dispose(); } });
      this.stops.delete(k);
    }
    const near = (b: Board) => buses.some((v) => Math.hypot(v.x - b.x, v.z - b.z) < 22);
    for (const v of this.stops.values()) for (const b of v.boards) draw(b, time01, rows(b, time01, near(b)));
    for (const [i, b] of this.fixed.entries()) {
      const d = Math.hypot(b.x - px, b.z - pz);
      this.tramStops[i].visible = d < 240;
      if (d < 90) draw(b, time01, tramRows(trams?.arrivals(i) ?? []));
    }
  }
}
