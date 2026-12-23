import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Vehicle, VehicleSpec } from '../vehicles/vehicle';
import { VEHICLE_SPECS } from '../vehicles/vehicle';
import { carModel } from '../vehicles/carData';
import { BED_PIVOT, CONTROL_Z, FLAT_WIDTH } from './flatbedDims';

/** Großer Abschleppwagen: Frontlenker-Fahrgestell mit Kippladefläche (Aufbau siehe `attachFlatbed`). */
export const FLATBED_SPEC: VehicleSpec = VEHICLE_SPECS.flatbed;

const deckMat = new THREE.MeshLambertMaterial({ vertexColors: true }), lampMat = new THREE.MeshBasicMaterial({ color: 0xb01010 });
const levers = [0xd02020, 0x20a040, 0xe0b400];
let deck: { solid: THREE.BufferGeometry; lamps: THREE.BufferGeometry[]; desk: THREE.BufferGeometry } | null = null;

/** Einfarbige Teile mit Vertexfarben, damit die ganze Fläche ein Zeichenaufruf bleibt. */
function tinted(g: THREE.BufferGeometry, color: number) {
  const c = new THREE.Color(color), n = g.index ? g.toNonIndexed() : g.clone(), col = new Float32Array(n.attributes.position.count * 3);
  for (let i = 0; i < col.length; i += 3) col.set([c.r, c.g, c.b], i);
  n.deleteAttribute('uv');
  return n.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
/** Ladefläche aus Blender (`bed` in `scripts/blender/lastwagen.py`) und das Bedienpult mit Hebeln; einmal gebaut, von allen Wagen geteilt. */
function deckParts() {
  if (deck) return deck;
  const parts = carModel('Abschlepp-Fläche')!.parts, cube = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) => tinted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
  const x = FLAT_WIDTH / 2 + 0.05;
  return deck = {
    solid: mergeGeometries(parts.filter((p) => p.mat !== 'tail').map((p) => tinted(p.g, p.mat === 'amber' ? 0xe08a1e : p.mat as number)))!,
    lamps: parts.filter((p) => p.mat === 'tail').map((p) => p.g),
    desk: mergeGeometries([cube(0.3, 0.55, 0.2, x, 1.2, CONTROL_Z, 0x16181b), ...levers.map((c, i) => cube(0.06, 0.06, 0.06, x + 0.07, 1.34, CONTROL_Z - 0.06 + i * 0.06, c)), cube(FLAT_WIDTH * 0.8, 0.12, 0.6, 0, 1.0, BED_PIVOT.z - 0.1, 0x16181b)])!,
  };
}

/** Beweglicher Teil der Ladefläche eines Bergungsfahrzeugs. */
export interface Bed { pivot: THREE.Group; slide: THREE.Group }
const beds = new WeakMap<Vehicle, Bed>();
export const bedOf = (v: Vehicle) => beds.get(v) ?? null;

/** Kippwinkel (rad) und Schiebeweg (m, nach hinten) der Ladefläche setzen. */
export function setBed(v: Vehicle, tilt: number, slide: number) {
  const b = beds.get(v);
  if (!b) return;
  b.pivot.rotation.x = -tilt;
  b.slide.position.z = -slide;
}

/** Hängt Ladefläche (beweglich) und Bedienpult an ein Fahrgestell (Spec `FLATBED_SPEC`); Werkzeugkästen und Rahmen gehören zur Karosserie. */
export function attachFlatbed(v: Vehicle) {
  if (beds.has(v)) return;
  const pivot = new THREE.Group(), slide = new THREE.Group(), d = deckParts(); // Drehpunkt am Rahmen, darauf die Schiebegruppe mit der Fläche
  pivot.position.set(0, BED_PIVOT.y, BED_PIVOT.z);
  pivot.add(slide);
  const top = new THREE.Mesh(d.solid, deckMat), desk = new THREE.Mesh(d.desk, deckMat);
  top.castShadow = desk.castShadow = true;
  slide.add(top, ...d.lamps.map((g) => new THREE.Mesh(g, lampMat)));
  v.group.add(pivot, desk);
  beds.set(v, { pivot, slide });
}
