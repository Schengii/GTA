/**
 * Fahrrad mit Fahrer für Bonn (nachgeladen): Rahmen aus Rohren, drehende Räder und Kurbel, gelenkte Gabel. Der Fahrer ist die normale Figur, für acht
 * Kurbelstellungen und einmal stehend gebacken; beim Fahren wechselt nur das Netz. Beine und Arme rechnet `zweigelenk` aus, damit Füße auf den Pedalen
 * und Hände am Lenker liegen. Maße in Metern, vorn ist +z.
 */
import * as THREE from 'three';
import type { HumanOpts } from '../npc/human';
import { BODY, bodyMat } from '../npc/humanBody';
import { ownRandom } from '../ownRandom';
import { type Geo, merge, paint, rod, vbox } from '../render/vcGeo';
import { farGeometry } from '../vehicles/farGeo';
import { bakeHuman } from '../vehicles/riderModel';
import type { Zweirad } from '../vehicles/vehicle';
import { lackMat } from './bahnModell';

/** Radhalbmesser, Achsen, Tretlager, Kurbellänge, Hüfte des Fahrers und Griffe. */
export const RAD = { r: 0.34, hinten: -0.52, vorn: 0.54, lager: { y: 0.29, z: -0.04 }, kurbel: 0.17, huefte: { y: 0.965, z: -0.24 }, griff: { x: 0.25, y: 1.06, z: 0.24 } };
const STAND = { y: 0.8, z: 0.02 }, KNOECHEL = 0.085, NEIGUNG = 0.3, SCHWARZ = 0x16181b, CHROM = 0x9aa0a6, GUMMI = 0x1b1b1d, LEDER = 0x4a2f1f;

/** Winkel zweier Glieder `a` und `b`, deren Ende `vor` m vor und `tief` m unter dem Drehpunkt liegt; `beuge`: -1 Knie (zeigt nach vorn), 1 Ellbogen (nach hinten). Ergebnis um die Querachse, negativ = nach vorn. */
export function zweigelenk(a: number, b: number, vor: number, tief: number, beuge: 1 | -1): [oben: number, unten: number] {
  const d = Math.min(a + b - 1e-4, Math.max(Math.abs(a - b) + 1e-4, Math.hypot(vor, tief))), k = Math.acos(Math.max(-1, Math.min(1, (d * d - a * a - b * b) / (2 * a * b)))), ziel = Math.atan2(vor, tief), neben = Math.atan2(b * Math.sin(k), a + b * Math.cos(k));
  return beuge < 0 ? [-(ziel + neben), k] : [-(ziel - neben), -k];
}
export const PHASEN = 8;
/** Haltung bei Kurbelwinkel `w` (0 = rechtes Pedal oben) oder stehend: Gelenkwinkel und Lage der Hüfte. */
export function haltung(w: number | null): { pose: Record<string, number>; y: number; z: number } {
  const H = w === null ? STAND : RAD.huefte, L = RAD.lager, sig = w === null ? 0.12 : NEIGUNG, pose: Record<string, number> = { spine: sig, head: -sig * 0.8 };
  for (const [s, v] of [['R', 0], ['L', Math.PI]] as const) {
    const q = w === null ? 0.9 : w + v, boden = w === null && s === 'L', fy = boden ? KNOECHEL : L.y + Math.cos(q) * RAD.kurbel + KNOECHEL, fz = boden ? 0.04 : L.z + Math.sin(q) * RAD.kurbel - 0.05;
    const [o, k] = zweigelenk(BODY.thigh, BODY.shin - 0.06 + 0.02, fz - H.z, H.y - fy, -1); pose[`leg${s}`] = o; pose[`knee${s}`] = k; pose[`foot${s}`] = -(o + k) + (boden ? 0 : 0.12);
  }
  const auf = BODY.shoulderY - BODY.spineY, sy = H.y + BODY.spineY - BODY.hipY + auf * Math.cos(sig), sz = H.z + auf * Math.sin(sig), [o, e] = zweigelenk(BODY.upperArm, BODY.foreArm + 0.06, RAD.griff.z - sz, sy - RAD.griff.y, 1);
  for (const s of ['L', 'R']) { pose[`arm${s}`] = o - sig; pose[`elbow${s}`] = e; } return { pose, ...H };
}

const reifen = (z: number): Geo[] => { const g = [paint(new THREE.TorusGeometry(RAD.r - 0.017, 0.017, 5, 22).rotateY(Math.PI / 2), GUMMI), paint(new THREE.TorusGeometry(RAD.r - 0.045, 0.011, 4, 22).rotateY(Math.PI / 2), CHROM), rod(-0.035, 0, 0, 0.035, 0, 0, 0.022, CHROM, 6)]; for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; g.push(rod(i % 2 ? 0.02 : -0.02, 0, 0, 0, Math.sin(a) * (RAD.r - 0.05), Math.cos(a) * (RAD.r - 0.05), 0.0028, CHROM, 3)); } for (const q of g) q.translate(0, 0, z); return g; };
/** Schutzblech: Bogen um das Rad von `a` bis `b` (0 = vorn, π/2 = oben). */
const blech = (a: number, b: number, z: number) => paint(new THREE.TorusGeometry(RAD.r + 0.028, 0.022, 3, 10, b - a).rotateZ(a).rotateY(-Math.PI / 2).translate(0, RAD.r, z), SCHWARZ);

/** Bauarten: Stadtrad mit tiefem Durchstieg und Korb, Trekkingrad mit Gepäcktaschen. */
type Art = 'stadt' | 'trekking';
function rahmen(art: Art, f = 0xffffff): Geo[] {
  const { y, z } = RAD.lager, H = RAD.hinten, t = (ay: number, az: number, by: number, bz: number, r = 0.018, x = 0) => rod(x, ay, az, x, by, bz, r, f, 7), stadt = art === 'stadt';
  return [t(y, z, 0.84, -0.225), t(y, z, 0.7, 0.385, 0.021), stadt ? t(0.47, -0.105, 0.8, 0.355) : t(0.8, -0.21, 0.84, 0.335), t(0.68, 0.392, 0.9, 0.315, 0.023), ...[-0.055, 0.055].flatMap((x) => [t(y, z, RAD.r, H, 0.011, x), t(0.79, -0.21, RAD.r, H, 0.009, x)])];
}
function fest(art: Art): Geo[] {
  const H = RAD.hinten, out = [rod(0, 0.84, -0.225, 0, 0.92, -0.248, 0.014, CHROM, 6), vbox(0.15, 0.05, 0.16, 0, 0.935, -0.29, art === 'stadt' ? LEDER : SCHWARZ), vbox(0.06, 0.045, 0.14, 0, 0.935, -0.17, art === 'stadt' ? LEDER : SCHWARZ), blech(0.9, 3.5, H),
    vbox(0.13, 0.014, 0.36, 0, 0.74, H - 0.02, CHROM), ...[-0.07, 0.07].map((x) => rod(x, 0.73, H - 0.1, x, RAD.r, H, 0.006, CHROM, 4)), vbox(0.05, 0.04, 0.02, 0, 0.68, H - 0.21, 0xc01818), vbox(0.018, 0.1, 0.46, 0.05, 0.315, (H + RAD.lager.z) / 2, SCHWARZ)];
  if (art === 'trekking') for (const x of [-0.14, 0.14]) out.push(vbox(0.12, 0.29, 0.29, x, 0.55, H - 0.06, x < 0 ? 0x22252a : 0xb23020)); return out;
}
/** Gabel, Lenker, Licht und Korb, um die Lenkachse (x = 0, z = `vorn` - 0.14) gerechnet. */
const ACHSE = RAD.vorn - 0.14;
function lenkung(art: Art): Geo[] {
  const v = RAD.vorn - ACHSE, out: Geo[] = [rod(0, 0.7, -0.005, 0, 1.0, -0.1, 0.013, CHROM, 6), ...[-0.045, 0.045].map((x) => rod(x, 0.7, 0, x, RAD.r, v, 0.011, SCHWARZ, 5)), blech(0.3, 2.4, RAD.vorn - ACHSE), vbox(0.06, 0.06, 0.05, 0, 0.78, 0.06, 0xf4f0dc), rod(0, 1.0, -0.1, 0, 1.03, -0.08, 0.014, CHROM, 5)];
  for (const s of [-1, 1]) out.push(rod(0, 1.03, -0.08, s * 0.2, 1.06, -0.1, 0.011, CHROM, 5), rod(s * 0.2, 1.06, -0.1, s * 0.27, 1.045, RAD.griff.z - ACHSE - 0.05, 0.015, SCHWARZ, 6));
  if (art === 'stadt') { const w = 0xa37a4a; out.push(vbox(0.36, 0.02, 0.25, 0, 0.84, 0.13, w), ...[[0, 0.01, 0.36, 0.02], [0, 0.25, 0.36, 0.02]].map(([x, z, a, b]) => vbox(a, 0.2, b, x, 0.94, z, w)), ...[-0.18, 0.18].map((x) => vbox(0.02, 0.2, 0.25, x, 0.94, 0.13, w))); } return out;
}
const kurbelTeile = (): Geo[] => [rod(-0.07, 0, 0, 0.09, 0, 0, 0.02, CHROM, 6), paint(new THREE.CylinderGeometry(0.085, 0.085, 0.006, 14).rotateZ(Math.PI / 2).translate(0.05, 0, 0), CHROM), ...[1, -1].flatMap((s) => [rod(s * 0.08, 0, 0, s * 0.085, s * RAD.kurbel, 0, 0.012, CHROM, 5), vbox(0.09, 0.02, 0.07, s * 0.13, s * RAD.kurbel, 0, SCHWARZ)])];

interface Teile { rahmen: Geo; fest: Geo; lenkung: Geo; rad: Geo; kurbel: Geo }
const teile = new Map<Art, Teile>(), fernCache = new Map<string, Geo>();
const teileVon = (a: Art): Teile => { let t = teile.get(a); if (!t) teile.set(a, t = { rahmen: merge(rahmen(a)), fest: merge(fest(a)), lenkung: merge(lenkung(a)), rad: merge(reifen(0)), kurbel: merge(kurbelTeile()) }); return t; };
/** Alles in einem Netz für die Ferne. */
function fern(a: Art, farbe: number): Geo { const k = `${a}${farbe}`; let g = fernCache.get(k); if (!g) fernCache.set(k, g = merge([...rahmen(a, farbe), ...fest(a), ...lenkung(a).map((q) => q.translate(0, 0, ACHSE)), ...[RAD.vorn, RAD.hinten].flatMap((z) => [paint(new THREE.TorusGeometry(RAD.r - 0.02, 0.02, 3, 12).rotateY(Math.PI / 2).translate(0, RAD.r, z), GUMMI)])])); return g; }

/** Backt die Haltungen einer Person, erst wenn sie gebraucht werden; Netze werden geteilt. */
const gebacken = new Map<string, Geo>();
function figur(nr: number, look: HumanOpts, helm: number, phase: number): Geo {
  const k = `${nr}|${phase}`; let g = gebacken.get(k); if (g) return g; const h = haltung(phase < PHASEN ? (phase / PHASEN) * Math.PI * 2 : null), b = ownRandom(() => bakeHuman(look, h.pose, h.y, h.z)); g = b.body;
  if (helm) helme.set(k, merge([paint(new THREE.SphereGeometry(BODY.headR * 1.22, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.46).scale(0.92, 1, 1.15), helm)]).translate(b.head.x, b.head.y + 0.02, b.head.z)); gebacken.set(k, g); return g;
}
const helme = new Map<string, Geo>();

export interface Radler { art: Art; farbe: number; look: HumanOpts; /** Helmfarbe, 0 = ohne */ helm: number }
/** Baut Rad und Fahrer in die Neigegruppe des Fahrzeugs; `tritt` läuft je Bild. */
export function baueRad(r: Radler, nr: number, lean: THREE.Group, lack: THREE.Material): Zweirad {
  const t = teileVon(r.art), nah = new THREE.Group(), lenker = new THREE.Group(), netz = (g: Geo, m: THREE.Material, p: THREE.Object3D = nah) => { const o = new THREE.Mesh(g, m); o.userData.ownGeo = true; p.add(o); return o; };
  netz(t.rahmen, lack).castShadow = true; netz(t.fest, lackMat); lenker.position.z = ACHSE; nah.add(lenker); netz(t.lenkung, lackMat, lenker); const vorn = netz(t.rad, lackMat, lenker), hinten = netz(t.rad, lackMat), kurbel = netz(t.kurbel, lackMat); vorn.position.set(0, RAD.r, RAD.vorn - ACHSE); hinten.position.set(0, RAD.r, RAD.hinten); kurbel.position.set(0, RAD.lager.y, RAD.lager.z); vorn.castShadow = hinten.castShadow = true;
  const weit = netz(fern(r.art, r.farbe), lackMat, lean); weit.visible = false; lean.add(nah); const leib = netz(figur(nr, r.look, r.helm, 0), bodyMat, lean), helm = r.helm ? netz(helme.get(`${nr}|0`)!, lackMat, lean) : null; leib.castShadow = true; let w = 0, stand = 0;
  return { rider: helm ? [leib, helm] : [leib], tritt(dt, tempo, lenk, far) {
    nah.visible = !far; weit.visible = far; lenker.rotation.y = lenk; const d = (tempo * dt) / RAD.r; vorn.rotation.x += d; hinten.rotation.x += d; if (tempo > 0.4) w = (w + d * 0.42) % (Math.PI * 2); kurbel.rotation.x = w; stand = Math.abs(tempo) < 0.35 ? stand + dt : 0;
    if (!leib.visible) return; const phase = stand > 0.25 ? PHASEN : Math.round((w / (Math.PI * 2)) * PHASEN) % PHASEN, g = figur(nr, r.look, r.helm, phase); leib.geometry = far ? farGeometry(g, 0, 0.05) : g; if (helm) { helm.geometry = helme.get(`${nr}|${phase}`)!; }
    if (stand > 0.25) kurbel.rotation.x = w = 0.9; } };
}
