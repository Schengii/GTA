import * as THREE from 'three';
import { gearGeometry, gearMat } from '../traffic/gearModels';
import { groundHeight } from '../world/city';
import { bakeGeometry, coneGeometry, kitMaterial } from '../render/trafficKit';
import { buildLabelMeshes, type Label } from '../render/labels';

/** Ort und Richtung einer Straßensperre (siehe police.ts). */
export interface DecorSpot { /** Militärsperre: Sandsäcke statt rot-weißer Gitter */ military?: boolean; x: number; z: number; road: 'x' | 'z'; dx: number; dz: number; /** Seite (Querkoordinate), auf der die Sperre eine Lücke zum Durchfahren lässt */ gap?: 1 | -1; /** Nagelband 14 m vor der Sperre */ strip?: boolean }
export interface DecorBox { x: number; y: number; z: number; w: number; h: number; d: number; color: number; glow?: boolean; /** Zylinder mit Maßen w/h/d wie beim Quader; Leitkegel und Leitbake in festen Maßen (`render/trafficKit.ts`) */ shape?: 'cone' | 'cyl' | 'bake'; /** Drehung um die Hochachse (Bake, Modelle) */ ry?: number; /** Modell aus `gear.bin`, das den Kasten ersetzt (Ursprung unten in der Mitte); leer: entfällt neben den Modellen */ fine?: string }

const GREY = 0x8c9299, RUBBER = 0x1f2022, AMBER = 0xffa21f, RED_LAMP = 0xff3018;

/** Kasten in Straßenkoordinaten: along = in Fahrtrichtung, across = quer, len = Breite quer, thick = Tiefe längs. */
export type PutBox = (along: number, across: number, y: number, len: number, thick: number, h: number, color: number, glow?: boolean, shape?: DecorBox['shape'], fine?: string) => void;
/** Tafel in Straßenkoordinaten (Mitte auf Höhe y); `back` = dem Verkehr abgewandt. */
export type PutLabel = (along: number, across: number, y: number, w: number, h: number, style: Label['style'], text: string, back?: boolean) => void;

/** Leitkegel bzw. Leitbake mit Leuchte. */
export const putCone = (B: PutBox, along: number, across: number) => B(along, across, 0, 0.42, 0.42, 0.75, 0xffffff, false, 'cone');
export function putBake(B: PutBox, along: number, across: number, lamp = AMBER) { B(along, across, 0, 0.4, 0.72, 1.25, 0xffffff, false, 'bake'); B(along, across, 1.25, 0.15, 0.1, 0.17, lamp, true, 'cyl'); }

/** Absperrschranke (Mitte `across`, Breite `len`): zwei rot-weiße Tafeln auf Pfosten mit Fußplatten, oben rote Warnleuchten (Vollsperrung). */
export function putBarrier(B: PutBox, L: PutLabel, along: number, across: number, len: number) {
  for (const y of [0.45, 0.85]) {
    B(along, across, y, len, 0.04, 0.25, 0xb9bcbe);
    L(along - 0.024, across, y + 0.125, len, 0.25, 'barrier', ''); L(along + 0.024, across, y + 0.125, len, 0.25, 'barrier', '', true);
  }
  for (const s of [-1, 1]) {
    const a = across + s * (len / 2 - 0.2);
    B(along, a, 0, 0.06, 0.06, 1.14, GREY); B(along, a, 0, 0.3, 0.75, 0.1, RUBBER, false, undefined, 'Fussplatte');
    B(along, a, 1.14, 0.15, 0.12, 0.05, 0x24262a, false, undefined, 'Warnleuchte'); B(along, a, 1.19, 0.15, 0.1, 0.17, RED_LAMP, true, 'cyl');
  }
}

/** Mast im Schilderfuß mit quadratischer Tafel (Kante `size`) an der Oberkante, dem Verkehr zugewandt. */
export function putSign(B: PutBox, L: PutLabel, along: number, across: number, poleH: number, size: number, style: Label['style'], text: string) {
  B(along, across, 0, 0.08, 0.08, poleH, GREY, false, 'cyl'); B(along, across, 0, 0.45, 0.8, 0.12, RUBBER, false, undefined, 'Fussplatte');
  L(along - 0.07, across, poleH - size / 2 - 0.02, size, size, style, text);
}

/**
 * Aufbau einer Straßensperre vor den Streifenwagen (aus Sicht des Spielers, der von -d heranfährt):
 * rot-weiße Absperrschranken, Trichter aus Leitkegeln und Leitbaken, Signalfackeln, Stopp-Schilder an den Straßenrändern und
 * ein Warndreieck weiter vorn. Reine Daten, damit die Anordnung testbar bleibt; y = Höhe über dem Boden.
 */
export function roadblockDecorSpecs(s: DecorSpot, ground: (x: number, z: number) => number = () => 0): { boxes: DecorBox[]; labels: Label[] } {
  const boxes: DecorBox[] = [], labels: Label[] = [];
  const acrossX = s.road === 'z'; // Straße läuft in z, quer dazu = x
  const pos = (along: number, across: number) => ({ x: s.x + s.dx * along + (acrossX ? across : 0), z: s.z + s.dz * along + (acrossX ? 0 : across) });
  // Box mit Maßen in Straßenkoordinaten: len = quer zur Straße, thick = entlang der Straße
  const B = (along: number, across: number, y: number, len: number, thick: number, h: number, color: number, glow = false, shape?: DecorBox['shape'], fine?: string) => {
    const p = pos(along, across), gy = ground(p.x, p.z);
    boxes.push({ x: p.x, y: gy + y, z: p.z, w: acrossX ? len : thick, h, d: acrossX ? thick : len, color, glow, shape, fine, ...((shape === 'bake' || fine) && { ry: acrossX ? 0 : Math.PI / 2 }) });
  };
  const right = acrossX ? -s.dz * 1 : s.dx * 1; // Vorzeichen der rechten Straßenseite (aus Fahrtrichtung) in Querkoordinaten
  const faceRy = Math.atan2(-s.dx, -s.dz); // Schilder schauen dem Spieler entgegen
  const L: PutLabel = (along, across, y, w, h, style, text, back) => { const p = pos(along, across); labels.push({ x: p.x, y: ground(p.x, p.z) + y, z: p.z, ry: faceRy + (back ? Math.PI : 0), w, h, text, style }); };
  const sign = (along: number, across: number, style: Label['style'], text: string, size: number, poleH: number) => putSign(B, L, along, across, poleH, size, style, text);

  // Absperrschranken (vier Stück); Militär: zwei Lagen Sandsäcke
  for (const a of [-5.4, -1.8, 1.8, 5.4]) {
    if (s.gap && a * s.gap > 0 && Math.abs(a) > 1) continue; // Lücke bleibt frei
    if (s.military) {
      for (let k = 0; k < 6; k++) {
        const c = a - 1.4 + k * 0.56 + 0.28;
        B(-2.7, c, 0, 0.56, 0.55, 0.38, k % 2 ? 0x8a7a52 : 0x74704a, false, undefined, 'Sandsackpaar');
        B(-2.7, c + 0.28, 0.38, 0.56, 0.55, 0.38, k % 2 ? 0x74704a : 0x8a7a52, false, undefined, '');
      }
      continue;
    }
    putBarrier(B, L, -2.7, a, 3.2);
  }
  // Leitkegel-Trichter: Kegel verengen die Straße vor der Sperre
  for (let k = 0; k < 7; k++) {
    const along = -6 - k * 4, spread = 6.6 - Math.min(k, 3) * 0.5;
    for (const sg of [-1, 1]) {
      if (k % 2) putBake(B, along, sg * spread); else putCone(B, along, sg * spread);
    }
  }
  if (s.strip) { // Nagelband quer über die Fahrbahn
    for (const sg of [-1, 1]) B(-14 + sg * 0.1, sg * 3.375, 0, 6.75, 0.5, 0.07, 0x22252a, false, undefined, 'Nagelsperre');
    for (let k = -6; k <= 6; k += 0.75) B(-14, k, 0.07, 0.07, 0.4, 0.1, 0xb9bec4, false, undefined, '');
    sign(-26, 7.4 * right, 'warn', 'Nägel', 0.95, 2.3);
  }
  // Signalfackeln (leuchten) auf der Fahrbahn
  for (let k = 0; k < 5; k++) for (const sg of [-1, 1]) {
    const a = sg * (2 + k * 0.3);
    B(-8 - k * 5, a, 0.03, 0.075, 0.075, 0.06, 0xff6a30, true, 'cyl'); B(-8 - k * 5, a, 0, 0.3, 0.04, 0.05, 0xc4281c, false, undefined, 'Fackel');
  }
  if (s.military) for (const a of [-5.4, 5.4]) if (!(s.gap && a * s.gap > 0)) B(-2.7, a, 0.8, 0.2, 0.2, 0.18, AMBER, true, 'cyl'); // Warnleuchten auf den Sandsäcken
  if (s.gap) for (const a of [2.0, 7.0]) putBake(B, -2.7, s.gap * a); // Baken markieren die Durchfahrt

  // Schilder: Stopp-Oktogon an beiden Straßenrändern, Warndreieck rechts weit vor der Sperre
  sign(-3.4, -7.6, 'police', 'STOPP', 0.95, 2.2);
  sign(-3.4, 7.6, 'police', 'STOPP', 0.95, 2.2);
  sign(-42, right * 7.8, 'warn', 'Achtung', 1.1, 2.4);
  return { boxes, labels };
}

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
let kitMat: THREE.Material | null = null;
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
  const models = new Map<string, DecorBox[]>(), loaded = !!gearGeometry('Fussplatte');
  for (const b of boxes) {
    if (loaded && b.fine !== undefined) { if (b.fine) (models.get(b.fine) ?? models.set(b.fine, []).get(b.fine)!).push(b); continue; }
    const k = `${!!b.glow}|${b.shape ?? ''}`; (byKind.get(k) ?? byKind.set(k, []).get(k)!).push(b);
  }
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  for (const [key, list] of byKind) {
    const [glow, shape] = key.split('|'), kit = shape === 'cone' || shape === 'bake'; // Leitkegel und Bake: Geometrie in echten Maßen, eigene Farben
    const mesh = new THREE.InstancedMesh(kit ? (shape === 'cone' ? coneGeometry() : bakeGeometry()) : shape ? cylGeo : boxGeo, kit ? (kitMat ??= kitMaterial()) : material(glow === 'true'), list.length);
    list.forEach((b, i) => { if (kit) mtx.makeRotationY(b.ry ?? 0).setPosition(b.x, b.y, b.z); else mtx.compose(new THREE.Vector3(b.x, b.y + b.h / 2, b.z), q, new THREE.Vector3(b.w, b.h, b.d)); mesh.setMatrixAt(i, mtx); mesh.setColorAt(i, col.setHex(b.color)); });
    mesh.frustumCulled = false;
    g.add(mesh);
  }
  for (const [name, list] of models) {
    const mesh = new THREE.InstancedMesh(gearGeometry(name, name === 'Sandsackpaar' ? 0x8f8258 : undefined)!, gearMat, list.length);
    list.forEach((b, i) => mesh.setMatrixAt(i, mtx.makeRotationY(b.ry ?? 0).setPosition(b.x, b.y, b.z)));
    mesh.frustumCulled = false;
    g.add(mesh);
  }
  for (const m of buildLabelMeshes(labels)) { m.frustumCulled = false; g.add(m); }
  return g;
}
