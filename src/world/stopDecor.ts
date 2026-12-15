import * as THREE from 'three';
import { merge, vbox, vcyl, type Geo } from '../render/vcGeo';
import { RAIL_H, RAIL_Z, STATIONS, platformZ, stationX } from './rail';
import { TRAM_STOP_SPOTS } from './tramRoute';
import { SIDEWALK_H, type Collider } from './city';
import { formatClock } from '../render/daynight';

/**
 * Schönere Haltestellen und Bahnsteige (nachgeladen, nur Ausstattung, keine Spiellogik):
 * - Bahnsteige: Noppenstreifen an der Kante, Namensschilder an den Dachstützen, Mülleimer, Fahrkartenautomaten, Fahrradbügel, Bahnsteigenden mit Kette
 * - Bushaltestellen (nahe dem Spieler): Fahrgastinformation mit Abfahrten, Fahrkartenautomat, Mülleimer, Fahrradbügel, Blindenleitstreifen
 * - Straßenbahnhalte: Wartehalle mit Glas und Bank, Haltestellenschild, Anzeige, Automat
 * Die Abfahrtszeiten sind ein Takt aus der Spielzeit (kein echter Fahrplan der Fahrzeuge).
 */
const STEEL = 0x3a4048, BLUE = 0x1f5fbf, GLASS = 0xbfd6e4, DARK = 0x23282e, TACTILE = 0xe6d27a;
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

function draw(b: Board, time01: number, near: boolean) {
  const r = rows(b, time01, near), key = r.map((x) => x.line + x.dest + x.text).join('|') + formatClock(time01);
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

function nameTexture(name: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 64;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#1f3c78'; c.fillRect(0, 0, 256, 64); c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(4, 4, 248, 56);
  c.fillStyle = '#fff'; c.font = '700 30px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, 128, 34, 232);
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Bahnsteig-Ausstattung (einmal gebaut, Weltkoordinaten). Mittelpunkte der drei Bahnsteige je Bahnhof. */
function railPlatforms(group: THREE.Group, cols: Collider[]) {
  const p: Geo[] = [];
  const plats = [{ z: RAIL_Z - 4.0, a: RAIL_Z - 2.7, b: RAIL_Z - 5.3 }, { z: platformZ(0), a: RAIL_Z + 3.0, b: RAIL_Z + 6.0 }, { z: platformZ(2), a: platformZ(2) - 3.0, b: platformZ(2) + 3.0 }];
  const top = RAIL_H + 0.05;
  for (const st of STATIONS) {
    const sx = stationX(st);
    const tex = nameTexture(st.name);
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    plats.forEach((pl, pi) => {
      for (const e of [pl.a, pl.b]) p.push(vbox(44, 0.012, 0.4, sx, top + 0.006, e, TACTILE)); // Noppenstreifen innerhalb der gelben Linie
      for (const s of [-1, 1]) { // Bahnsteigenden: Pfosten und rot-weiße Kette
        const x = sx + s * 21.6, z0 = Math.min(pl.a, pl.b), z1 = Math.max(pl.a, pl.b);
        for (const z of [z0, z1]) p.push(vcyl(0.04, 0.04, 1.0, x, top, z, 0xc8281c, 5));
        p.push(vbox(0.04, 0.06, z1 - z0, x, top + 0.85, (z0 + z1) / 2, 0xe8e8e0));
      }
      for (const dx of [-16, 0, 16]) { // Namensschild an der Dachstütze, beidseitig, quer zum Gleis lesbar
        const x = sx + dx + 1.5;
        p.push(vcyl(0.03, 0.03, 0.8, x, top + 2.6, pl.z, STEEL, 5));
        for (const f of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.42), mat); m.position.set(x + f * 0.03, top + 2.9, pl.z); m.rotation.y = f * Math.PI / 2; group.add(m); }
      }
      for (const [dx, k] of [[-9, 0], [9, 1]] as const) { // Mülleimer und Fahrkartenautomat nebeneinander am Mittelstreifen der Bahnsteigfläche
        const z = pl.z + (pi === 0 ? 1.0 : -0.6) + (k ? 0.5 : 0);
        p.push(vcyl(0.22, 0.2, 0.85, sx + dx, top, z, 0x3d5a3a, 8), vcyl(0.24, 0.24, 0.08, sx + dx, top + 0.85, z, DARK, 8));
        const mx = sx + dx + (k ? 3.4 : -3.4);
        cols.push({ x: sx + dx, z, r: 0.25, h: 0.9, y: top }, { x: mx, z: pl.z, r: 0.35, h: 1.5, y: top });
        p.push(vbox(0.5, 1.5, 0.5, mx, top + 0.75, pl.z, BLUE), vbox(0.3, 0.3, 0.03, mx + 0.26, top + 1.2, pl.z, 0x0a1a2a));
      }
      if (pi !== 1) for (let k = 0; k < 3; k++) { // Fahrradbügel am Ende des Bahnsteigs
        const x = sx - 19 + k * 0.6, z = pl.z;
        p.push(vcyl(0.025, 0.025, 0.8, x, top, z - 0.3, 0x8c9299, 5), vcyl(0.025, 0.025, 0.8, x, top, z + 0.3, 0x8c9299, 5), vbox(0.05, 0.05, 0.65, x, top + 0.8, z, 0x8c9299));
      }
    });
  }
  group.add(new THREE.Mesh(merge(p), solidMat()));
}

/** Wartehalle der Straßenbahn: Dach, Glas, Bank, Schild, Anzeige, Automat; lokal x zur Schiene hin. */
function tramStop(group: THREE.Group, boards: Board[], i: number, spot: { x: number; z: number; heading: number }, tex: THREE.Texture, cols: Collider[]) {
  const g = new THREE.Group(); g.position.set(spot.x, SIDEWALK_H, spot.z); g.rotation.y = spot.heading;
  const p: Geo[] = [];
  for (const z of [-2.4, 2.4]) for (const x of [-1.2, 0.5]) p.push(vcyl(0.05, 0.05, 2.5, x, 0, z, STEEL, 6));
  p.push(vbox(2.2, 0.1, 5.4, -0.35, 2.55, 0, 0x2a2e33), vbox(0.06, 0.2, 5.4, 0.74, 2.43, 0, 0xc8281c)); // Dach mit roter Blende
  p.push(vbox(0.04, 2.2, 4.8, -1.2, 1.2, 0, GLASS), vbox(1.7, 2.2, 0.04, -0.35, 1.2, -2.4, GLASS)); // Rückwand und Seitenscheibe
  p.push(vbox(0.5, 0.07, 2.0, -0.95, 0.5, 0.2, 0x7a5a3a), vbox(0.05, 0.5, 1.9, -1.15, 0.28, 0.2, STEEL)); // Bank
  p.push(vcyl(0.22, 0.2, 0.85, -0.9, 0, -2.0, 0x3d5a3a, 8));
  p.push(vbox(0.5, 1.5, 0.5, -0.6, 0.75, 3.4, BLUE), vbox(0.03, 0.3, 0.3, -0.34, 1.2, 3.4, 0x0a1a2a));
  p.push(vbox(0.5, 0.012, 9, 1.3, 0.006, 0, TACTILE)); // Leitstreifen an der Kante
  p.push(vcyl(0.04, 0.04, 2.9, 0.9, 0, 4.4, 0x8c9299, 6), vbox(0.05, 0.9, 0.9, 0.9, 2.45, 4.4, 0xf2f4f8), vbox(0.06, 0.32, 0.5, 0.92, 2.45, 4.4, 0xc8281c)); // Haltestellenschild
  p.push(vcyl(0.04, 0.04, 2.6, -0.2, 0, -3.3, 0x8c9299, 6), vbox(1.2, 0.8, 0.1, -0.2, 2.3, -3.3, 0x15181c));
  g.add(new THREE.Mesh(merge(p), solidMat()));
  const sm = new THREE.MeshBasicMaterial({ map: tex });
  for (const f of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2), sm); m.position.set(0.9 + f * 0.032, 2.45, 4.4); m.rotation.y = f * Math.PI / 2; g.add(m); }
  newBoard('Straßenbahn', spot.x, spot.z, 9000 + i, g, -0.2, 2.3, -3.3, boards);
  const sa = Math.sin(spot.heading), ca = Math.cos(spot.heading);
  for (const [lx, lz, r, h] of [[-0.9, -2.0, 0.25, 0.9], [-0.6, 3.4, 0.35, 1.5], [-0.2, -3.3, 0.08, 2.6], [0.9, 4.4, 0.08, 2.9], [-1.2, -2.4, 0.07, 2.5], [-1.2, 2.4, 0.07, 2.5]] as Spot[]) cols.push({ x: spot.x + lx * ca + lz * sa, z: spot.z - lx * sa + lz * ca, r, h });
  group.add(g);
}

/** Bushaltestelle: Zubehör im lokalen Rahmen (z in Fahrtrichtung, x = -Richtung zum Gehweg), Anzeige und Leitstreifen. */
function busStop(boards: Board[], s: { x: number; z: number; dx: number; dz: number }): { g: THREE.Group; cols: Collider[] } {
  const g = new THREE.Group(); g.position.set(s.x, SIDEWALK_H, s.z); g.rotation.y = Math.atan2(s.dx, s.dz);
  const p: Geo[] = [];
  const spots = [...stopFurniture(p, -4.3, 3), [-3.9, 0.8, 0.08, 2.6] as Spot];
  const a = Math.atan2(s.dx, s.dz), sa = Math.sin(a), ca = Math.cos(a);
  const cols: Collider[] = spots.map(([lx, lz, r, h]) => ({ x: s.x + lx * ca + lz * sa, z: s.z - lx * sa + lz * ca, r, h }));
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
  private tick = 0;

  constructor(scene: THREE.Scene, private extra: Collider[] = []) {
    this.group.name = 'stopDecor';
    railPlatforms(this.group, extra);
    const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 32;
    const c = canvas.getContext('2d')!; c.fillStyle = '#f2f4f8'; c.fillRect(0, 0, 128, 32); c.fillStyle = '#c8281c'; c.font = '700 20px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('STRASSENBAHN', 64, 17, 120);
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
    TRAM_STOP_SPOTS.forEach((s, i) => tramStop(this.group, this.fixed, i, s, tex, extra));
    scene.add(this.group);
  }

  /** Haltestellen im Umkreis aufbauen und fern abbauen; Tafeln etwa einmal je Sekunde neu zeichnen. */
  update(dt: number, px: number, pz: number, stops: readonly { x: number; z: number; dx: number; dz: number }[], buses: readonly { x: number; z: number }[], time01: number) {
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
    for (const v of this.stops.values()) for (const b of v.boards) draw(b, time01, near(b));
    for (const b of this.fixed) if (Math.hypot(b.x - px, b.z - pz) < 90) draw(b, time01, false);
  }
}
