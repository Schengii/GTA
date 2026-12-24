import * as THREE from 'three';
import { VEHICLE_SPECS, type Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import type { HumanOpts } from './human';

/**
 * Der Geheimdienst (FBI): Hauptquartier `world/fbiHq.ts`. Schwarze, große, gepanzerte SUVs (Zivilwagen: keine Lichtbalken, nur Blitzer hinter den
 * Scheiben, gelbe Schrift) und Agenten im dunklen Anzug mit Sonnenbrille. Die Streifenwagen der Polizei sind dagegen blau-weiß mit Lichtbalken.
 */
export const FBI_SPEC: VehicleSpec = { ...VEHICLE_SPECS.suv, name: 'FBI-SUV', style: 'armored', color: 0x0c0d10, fixedColor: true, hiddenBeacon: true, maxSpeed: 27, accel: 8, length: 5.3, width: 2.15, bodyH: 0.88, tough: 0.3, fragile: 0.4 };

/** Agent: schwarzer Anzug, weißes Hemd, kurzes dunkles Haar, Sonnenbrille. `seed` gibt jedem ein eigenes Gesicht. */
export const agentLook = (seed = 0.3): HumanOpts => ({ shirt: 0x111318, pants: 0x111318, skin: [0xf0c8a0, 0xd9a577, 0xa8714a, 0x7a4e2f][Math.floor(seed * 7) % 4], hair: 0x15100c, hairStyle: 1, shoes: 0x0a0a0a, top: 3, accent: 0xf2f2ee, legs: 1, seed, scale: 1.04, extras: { shades: true, neck: 1, color: 0x0b0c10 } });
/** Spurensicherung des FBI: dunkelblaue Windjacke mit gelben Streifen. */
export const forensicLook = (seed = 0.6): HumanOpts => ({ shirt: 0x14213f, pants: 0x1a1f2a, skin: [0xf0c8a0, 0xe6b48e, 0xc08a5c][Math.floor(seed * 5) % 3], hair: 0x3b2616, hairStyle: 1, shoes: 0x14161a, top: 6, accent: 0xe8c800, seed });

const decal = (text: string, w: number, h: number): THREE.Texture | null => {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 256; c.height = Math.round(256 * h / w);
  const x = c.getContext('2d');
  if (!x) return null;
  x.fillStyle = '#0c0d10'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#f2c200'; x.font = `800 ${Math.round(c.height * 0.78)}px Arial Black, Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** Gelbe „FBI“-Schrift auf beiden Türen und der Heckklappe (lesbar von außen). Ohne DOM (Tests) passiert nichts. */
export function addFbiMarkings(v: Vehicle) {
  const map = decal('FBI', 1.0, 0.34);
  if (!map) return;
  const L = v.spec.length, W = v.spec.width, y = v.spec.bodyH * 0.8 + 0.3;
  const mat = new THREE.MeshBasicMaterial({ map });
  const geo = new THREE.PlaneGeometry(1.0, 0.34);
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(geo, mat); m.position.set(sx * (W / 2 + 0.07), y, L * 0.02); m.rotation.y = sx * Math.PI / 2; v.group.add(m);
  }
  const back = new THREE.Mesh(geo, mat); back.position.set(0, y + 0.1, -L / 2 - 0.05); back.rotation.y = Math.PI; v.group.add(back);
}
