import * as THREE from 'three';
import { groundHeight } from '../world/city';
import { buildLabelMeshes, type Label } from '../render/labels';

/** Ort und Richtung einer Straßensperre (siehe police.ts). */
export interface DecorSpot { /** Militärsperre: Sandsäcke statt rot-weißer Gitter */ military?: boolean; x: number; z: number; road: 'x' | 'z'; dx: number; dz: number; /** Seite (Querkoordinate), auf der die Sperre eine Lücke zum Durchfahren lässt */ gap?: 1 | -1; /** Nagelband 14 m vor der Sperre */ strip?: boolean }
export interface DecorBox { x: number; y: number; z: number; w: number; h: number; d: number; color: number; glow?: boolean; /** Rundformen: Kegel (unten breit) oder Zylinder; Maße w/h/d wie beim Quader (Durchmesser = w bzw. d) */ shape?: 'cone' | 'cyl' }

const RED = 0xc4281c, WHITE = 0xf4f0e4, ORANGE = 0xe5671c, GREY = 0x6a7077;

/**
 * Aufbau einer Straßensperre vor den Streifenwagen (aus Sicht des Spielers, der von -d heranfährt):
 * rot-weiße Absperrgitter, Leitkegel-Trichter, Signalfackeln, Stopp-Schilder an den Straßenrändern und
 * ein Warndreieck weiter vorn. Reine Daten, damit die Anordnung testbar bleibt; y = Höhe über dem Boden.
 */
export function roadblockDecorSpecs(s: DecorSpot, ground: (x: number, z: number) => number = () => 0): { boxes: DecorBox[]; labels: Label[] } {
  const boxes: DecorBox[] = [], labels: Label[] = [];
  const acrossX = s.road === 'z'; // Straße läuft in z, quer dazu = x
  const pos = (along: number, across: number) => ({ x: s.x + s.dx * along + (acrossX ? across : 0), z: s.z + s.dz * along + (acrossX ? 0 : across) });
  // Box mit Maßen in Straßenkoordinaten: len = quer zur Straße, thick = entlang der Straße
  const B = (along: number, across: number, y: number, len: number, thick: number, h: number, color: number, glow = false, shape?: DecorBox['shape']) => {
    const p = pos(along, across), gy = ground(p.x, p.z);
    boxes.push({ x: p.x, y: gy + y, z: p.z, w: acrossX ? len : thick, h, d: acrossX ? thick : len, color, glow, shape });
  };
  const right = acrossX ? -s.dz * 1 : s.dx * 1; // Vorzeichen der rechten Straßenseite (aus Fahrtrichtung) in Querkoordinaten
  const faceRy = Math.atan2(-s.dx, -s.dz); // Schilder schauen dem Spieler entgegen
  const sign = (along: number, across: number, style: Label['style'], text: string, size: number, poleH: number) => {
    const p = pos(along, across), gy = ground(p.x, p.z);
    B(along, across, 0, 0.1, 0.1, poleH, GREY, false, 'cyl');
    labels.push({ x: p.x, y: gy + poleH - size / 2 + 0.05, z: p.z, ry: faceRy, w: size, h: size, text, style });
  };

  // Absperrgitter (vier Stück) mit zwei Brettern und Standbeinen; Militär: zwei Lagen Sandsäcke
  for (const a of [-5.4, -1.8, 1.8, 5.4]) {
    if (s.gap && a * s.gap > 0 && Math.abs(a) > 1) continue; // Lücke bleibt frei
    if (s.military) {
      for (let k = 0; k < 6; k++) {
        const c = a - 1.4 + k * 0.56 + 0.28;
        B(-2.7, c, 0, 0.56, 0.55, 0.38, k % 2 ? 0x8a7a52 : 0x74704a);
        B(-2.7, c + 0.28, 0.38, 0.56, 0.55, 0.38, k % 2 ? 0x74704a : 0x8a7a52);
      }
      continue;
    }
    for (let k = 0; k < 6; k++) {
      const c = a - 1.4 + k * 0.56 + 0.28, alt = k % 2 === 0;
      B(-2.7, c, 0.78, 0.56, 0.07, 0.26, alt ? RED : WHITE);
      B(-2.7, c, 0.46, 0.56, 0.07, 0.26, alt ? WHITE : RED);
    }
    for (const l of [-1.4, 1.4]) { B(-2.7, a + l, 0, 0.08, 0.08, 1.04, GREY, false, 'cyl'); B(-2.7, a + l, 0, 0.1, 0.55, 0.05, GREY); }
  }
  // Leitkegel-Trichter: Kegel verengen die Straße vor der Sperre
  for (let k = 0; k < 7; k++) {
    const along = -6 - k * 4, spread = 6.6 - Math.min(k, 3) * 0.5;
    for (const sg of [-1, 1]) {
      B(along, sg * spread, 0, 0.4, 0.4, 0.7, ORANGE, false, 'cone');
      B(along, sg * spread, 0.34, 0.24, 0.24, 0.12, WHITE, false, 'cone');
      B(along, sg * spread, 0, 0.5, 0.5, 0.04, 0x2a2c30, false, 'cyl'); // Fußplatte
    }
  }
  if (s.strip) { // Nagelband quer über die Fahrbahn
    B(-14, 0, 0.0, 13.5, 0.5, 0.07, 0x22252a);
    for (let k = -6; k <= 6; k += 0.75) B(-14, k, 0.07, 0.07, 0.4, 0.1, 0xb9bec4);
    sign(-26, 7.4 * right, 'warn', 'Nägel', 0.95, 2.3);
  }
  // Signalfackeln (leuchten) auf der Fahrbahn
  for (let k = 0; k < 5; k++) for (const sg of [-1, 1]) B(-8 - k * 5, sg * (2 + k * 0.3), 0.02, 0.18, 0.18, 0.12, 0xff5a2a, true, 'cyl');
  // Warnleuchten auf den Gittern
  for (const a of [-5.4, 5.4]) if (!(s.gap && a * s.gap > 0)) { B(-2.7, a, s.military ? 0.8 : 1.05, 0.22, 0.22, 0.2, 0xffa21f, true, 'cyl'); if (!s.military) B(-2.7, a, 1.04, 0.26, 0.26, 0.03, 0x2a2c30, false, 'cyl'); }
  if (s.gap) for (const a of [2.0, 7.0]) { B(-2.7, s.gap * a, 0, 0.4, 0.4, 0.7, ORANGE, false, 'cone'); B(-2.7, s.gap * a, 0.34, 0.24, 0.24, 0.12, WHITE, false, 'cone'); } // Kegel markieren die Durchfahrt

  // Schilder: Stopp-Oktogon an beiden Straßenrändern, Warndreieck rechts weit vor der Sperre
  sign(-3.4, -7.6, 'police', 'STOPP', 0.95, 2.2);
  sign(-3.4, 7.6, 'police', 'STOPP', 0.95, 2.2);
  sign(-42, right * 7.8, 'warn', 'Achtung', 1.1, 2.4);
  return { boxes, labels };
}

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const shapeGeo = { cone: new THREE.CylinderGeometry(0.12, 0.5, 1, 10), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10) };
const matCache = new Map<string, THREE.Material>();
function material(glow: boolean) {
  const key = String(glow);
  let m = matCache.get(key);
  if (!m) { m = glow ? new THREE.MeshBasicMaterial({ color: 0xffffff }) : new THREE.MeshLambertMaterial({ color: 0xffffff }); matCache.set(key, m); }
  return m;
}

/** Baut die Sperren-Dekoration als Gruppe: je Form (Quader, Kegel, Zylinder) und Leuchtart ein InstancedMesh mit Instanzfarben, dazu die Schilder. */
export function buildRoadblockDecor(s: DecorSpot): THREE.Group {
  return decorGroup(roadblockDecorSpecs(s, (x, z) => groundHeight(x, z)));
}

/** Kästen und Schilder als Gruppe (je Form und Leuchtart ein InstancedMesh, Farbe je Instanz); auch für die Vollsperrung (`traffic/closureDecor.ts`). */
export function decorGroup({ boxes, labels }: { boxes: DecorBox[]; labels: Label[] }): THREE.Group {
  const g = new THREE.Group();
  const byKind = new Map<string, DecorBox[]>();
  for (const b of boxes) { const k = `${!!b.glow}|${b.shape ?? ''}`; (byKind.get(k) ?? byKind.set(k, []).get(k)!).push(b); }
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  for (const [key, list] of byKind) {
    const [glow, shape] = key.split('|');
    const mesh = new THREE.InstancedMesh(shape ? shapeGeo[shape as 'cone' | 'cyl'] : boxGeo, material(glow === 'true'), list.length);
    list.forEach((b, i) => { mtx.compose(new THREE.Vector3(b.x, b.y + b.h / 2, b.z), q, new THREE.Vector3(b.w, b.h, b.d)); mesh.setMatrixAt(i, mtx); mesh.setColorAt(i, col.setHex(b.color)); });
    mesh.frustumCulled = false;
    g.add(mesh);
  }
  for (const m of buildLabelMeshes(labels)) { m.frustumCulled = false; g.add(m); }
  return g;
}
