import * as THREE from 'three';
import type { PlaneVariant } from './aircraft';
import { type Geo, merge, paint } from '../render/vcGeo';
import { carModel } from './carData';
import { farGeometry } from './farGeo';
import { ownRandom } from '../ownRandom';

/**
 * Flugzeuge und Hubschrauber aus Blender: zivile Maschinen in `scripts/blender/autos.py` (`Flug-…`), Kampfjet, bewaffneter
 * Turboprop, Kampfhubschrauber, Rotoren und Außenlasten in `scripts/blender/luftwaffe.py` (`Luft-…`).
 * Alles Vertexfarben, je Modell ein Mesh (plus drehende Teile). Nase nach +z, Ursprung am Boden, Maßstab über die Gruppe.
 * Die Geometrien sind je Farbe zwischengespeichert und geteilt: nie mit `ownGeometry` markieren.
 */
export const aircraftMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x444444 });

const DARK = 0x23262b, GLASS = 0x1c2a38;

export type { PlaneVariant };
export interface PlaneGeo { body: Geo; prop: Geo | null; propZ: number; propY: number }
const planeCache = new Map<string, PlaneGeo>();

/** Abdunkeln einer Lackfarbe (Faktor je Kanal). */
const shade = (c: number, f: number) => (Math.round(((c >> 16) & 255) * f) << 16) | (Math.round(((c >> 8) & 255) * f) << 8) | Math.round((c & 255) * f);

/** In Blender modellierte Maschine (`scripts/blender/autos.py`): Teile mit Vertexfarben zu Rumpf und Propeller zusammengesetzt. */
function blenderAircraft(name: string, colors: Record<string, number>) {
  const m = carModel(name)!, body: Geo[] = [], prop: Geo[] = [];
  for (const p of m.parts) {
    const mat = p.mat as string | number;
    (mat === 'prop' ? prop : body).push(paint(p.g.clone(), typeof mat === 'number' ? mat : colors[mat]));
  }
  return { body: merge(body), prop: prop.length ? merge(prop) : null, propY: m.plates[0].y, propZ: m.plates[0].z };
}

/** Lackfarben der Militärmaschinen: Flügel, Unterseite und Leitwerkskanten leiten sich vom Lack ab. */
const armyColors = (color: number) => ({ paint: color, wing: shade(color, 0.88), dark: shade(color, 0.5), under: shade(color, 0.74), belly: shade(color, 0.74), prop: DARK });

const partCache = new Map<string, Geo>();
/** Einzelteil mit festen Farben (Rotoren, Rakete, Aufhängung, Stummelflügel), einmal gebaut und geteilt. */
function part(name: string): Geo {
  let g = partCache.get(name);
  if (!g) partCache.set(name, g = blenderAircraft(name, armyColors(0x3f4a32)).body);
  return g;
}

/** Flugzeug (Maßstab 1: Rumpf 15 m): Kleinjet/Verkehrsflugzeug (`jet`) oder Propellermaschine nach `variant`. `military`: Kampfjet bzw. bewaffneter Turboprop. */
export function planeGeometry(color: number, jet: boolean, military = false, variant: PlaneVariant = 'high'): PlaneGeo {
  const key = `${color}|${jet}|${military}|${variant}`;
  let hit = planeCache.get(key);
  if (!hit) planeCache.set(key, hit = military ? blenderAircraft(jet ? 'Luft-jet' : 'Luft-prop', armyColors(color)) : blenderAircraft(`Flug-${jet ? 'jet' : variant}`, { paint: color, dark: GLASS, glass: GLASS, prop: DARK }));
  return hit;
}

export interface HeliGeo { body: Geo; rotor: Geo; tail: Geo; rotorY: number; tailPos: [number, number, number] }
const heliCache = new Map<string, HeliGeo>();

/** Hubschrauber: Rumpf in `color`, Zierstreifen in `accent`, Unterseite `belly`; `attack` = Kampfhubschrauber mit Stummelflügeln. */
export function heliGeometry(color: number, accent = 0xffffff, belly = 0xe8ecf2, attack = false): HeliGeo {
  const key = `${color}|${accent}|${belly}|${attack}`;
  const hit = heliCache.get(key);
  if (hit) return hit;
  const body = attack ? merge(['Luft-heli', 'Luft-stummel'].map((n) => blenderAircraft(n, armyColors(color)).body))
    : blenderAircraft('Flug-heli', { paint: color, accent, belly, dark: GLASS, glass: GLASS }).body;
  // Rotoren: Ursprung am Mast bzw. an der Nabe (Heckrotor dreht um x)
  const res: HeliGeo = { body, rotor: part('Luft-rotor'), tail: part('Luft-heckrotor'), rotorY: 3.05, tailPos: [0.18, 2.9, -7.25] };
  heliCache.set(key, res);
  return res;
}

/** Ab hier (m) zeichnet `THREE.LOD` den Rumpf grob (`farGeo.ts`): auf den Flugplätzen stehen viele Maschinen weit weg. */
const FAR = 80;
function hull(geo: Geo): THREE.LOD {
  const lod = new THREE.LOD();
  for (const [g, at] of [[geo, 0], [farGeometry(geo), FAR]] as const) { const m = new THREE.Mesh(g, aircraftMat); m.castShadow = true; lod.addLevel(m, at, 0.05); }
  return lod;
}

/** Flugzeug als Gruppe (Maßstab s); `userData.prop` ist der drehbare Propeller (falls vorhanden). */
export function planeModel(color: number, jet: boolean, s: number, military = false, variant: PlaneVariant = 'high'): THREE.Group {
  const geo = planeGeometry(color, jet, military, variant), g = new THREE.Group();
  g.add(ownRandom(() => hull(geo.body)));
  if (geo.prop) {
    const prop = new THREE.Mesh(geo.prop, aircraftMat);
    prop.position.set(0, geo.propY, geo.propZ);
    g.add(prop);
    g.userData.prop = prop;
  }
  g.scale.setScalar(s);
  return g;
}

/** Hubschrauber als Gruppe mit drehbarem Haupt- und Heckrotor. */
export function heliModel(color: number, accent?: number, belly?: number, attack = false): { group: THREE.Group; rotor: THREE.Mesh; tail: THREE.Mesh } {
  const geo = heliGeometry(color, accent, belly, attack), g = new THREE.Group();
  const rotor = new THREE.Mesh(geo.rotor, aircraftMat);
  rotor.position.y = geo.rotorY;
  const tail = new THREE.Mesh(geo.tail, aircraftMat);
  tail.position.set(...geo.tailPos);
  g.add(ownRandom(() => hull(geo.body)), rotor, tail);
  return { group: g, rotor, tail };
}

/** Weitester Winkel der Türschalen am Heck des Rettungshubschraubers (rad). */
const SHELL_SWING = 2.1;
interface RescueGeo { body: Geo; glass: Geo; lamp: Geo; gates: [Geo, Geo]; far: Geo; rotor: Geo; tail: Geo }
let rescueGeo: RescueGeo | null = null;
const cockpitGlass = new THREE.MeshPhongMaterial({ color: 0x1b2c38, specular: 0xaabccc, shininess: 120, transparent: true, opacity: 0.42, depthWrite: false });
const cabinLamp = new THREE.MeshBasicMaterial({ color: 0xf4f1e4 });

/** Netze des Rettungshubschraubers (`scripts/blender/rettungsheli.py`), einmal gebaut und geteilt. */
function rescueGeometry(): RescueGeo {
  if (rescueGeo) return rescueGeo;
  const m = carModel('Rettungshubschrauber')!, [hx, hz] = m.hinge!, group = new Map<string, Geo[]>();
  for (const p of m.parts) {
    const mat = p.mat as string | number, key = p.part ?? (mat === 'glass' || mat === 'lamp' ? mat : 'body');
    group.set(key, [...group.get(key) ?? [], paint(p.g.clone(), typeof mat === 'number' ? mat : mat === 'glass' || mat === 'dark' ? GLASS : 0xeceff1)]);
  }
  const of = (k: string) => merge(group.get(k)!), shut = [of('gateL'), of('gateR')], body = of('body'), glass = of('glass');
  const far = farGeometry(merge([body, glass, ...shut].map((g) => g.clone())));
  const single = (n: string) => merge(carModel(n)!.parts.map((p) => paint(p.g.clone(), p.mat as unknown as number)));
  rescueGeo = { body, glass, lamp: of('lamp'), far, gates: [shut[0].translate(-hx, 0, -hz), shut[1].translate(hx, 0, -hz)], rotor: single('Rettungshubschrauber-Rotor'), tail: single('Rettungshubschrauber-Heckrotor') };
  return rescueGeo;
}

/** Rettungshubschrauber: durchsichtige Kanzel mit Pilot, Patientenkabine; `setGate` (0..1) schwenkt die Türschalen am Heck nach außen. */
export function rescueHeliModel(): { group: THREE.Group; rotor: THREE.Mesh; tail: THREE.Mesh; setGate(k: number): void } {
  const geo = rescueGeometry(), m = carModel('Rettungshubschrauber')!, [hx, hz] = m.hinge!, g = new THREE.Group();
  const near = new THREE.Group(), solid = (q: Geo) => { const mesh = new THREE.Mesh(q, aircraftMat); mesh.castShadow = true; return mesh; };
  const gates = geo.gates.map((q, i) => { const door = solid(q); door.position.set(i ? -hx : hx, 0, hz); return door; });
  near.add(solid(geo.body), new THREE.Mesh(geo.lamp, cabinLamp), new THREE.Mesh(geo.glass, cockpitGlass), ...gates);
  const lod = ownRandom(() => new THREE.LOD());
  lod.addLevel(near, 0, 0.05); lod.addLevel(solid(geo.far), FAR, 0.05);
  const rotor = solid(geo.rotor), tail = new THREE.Mesh(geo.tail, aircraftMat);
  rotor.position.y = 3.34;
  tail.position.set(0, m.plates[0].y, m.plates[0].z);
  g.add(lod, rotor, tail);
  return { group: g, rotor, tail, setGate(k) { gates.forEach((d, i) => { d.rotation.y = (i ? 1 : -1) * k * SHELL_SWING; }); } };
}

/** Bewaffnung einer Militärmaschine: Raketen unter den Flügeln (je ein Teil namens `store`, verschwindet beim Abschuss) bzw. Stummelflügel mit Werferbehältern. */
export function militaryStores(kind: 'jet' | 'prop' | 'heli'): THREE.Object3D {
  if (kind === 'heli') return new THREE.Mesh(part('Luft-stummel'), aircraftMat);
  const y = kind === 'jet' ? 0.74 : 2.2, g = new THREE.Group();
  const spots = (kind === 'jet' ? [2.3, 3.7] : [4.6, 6.2]).flatMap((x) => [-1, 1].map((sx) => ({ x: sx * x, z: kind === 'jet' ? -1.7 - (x - 2.3) * 0.9 : 0.4 })));
  let pylons = partCache.get(kind);
  if (!pylons) partCache.set(kind, pylons = merge(spots.map((p) => part('Luft-pylon').clone().translate(p.x, y, p.z))));
  g.add(new THREE.Mesh(pylons, aircraftMat));
  for (const p of spots) { const m = new THREE.Mesh(part('Luft-rakete'), aircraftMat); m.name = 'store'; m.position.set(p.x, y, p.z); g.add(m); }
  return g;
}
