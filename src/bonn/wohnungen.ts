/** Kaufbare Wohnungen in Bonn (`PROPERTIES` mit `bonn`): Eingang für die Kachel und ein grünes Schild über der Haustür, damit man sie findet. Das Haus selbst steht schon auf der Karte. */
import * as THREE from 'three';
import { PROPERTIES } from '../gameplay/home';
import type { ChunkData } from '../world/city';
import { CHUNK_SIZE } from '../world/dims';

const hier = (cx: number, cz: number) => Object.entries(PROPERTIES).filter(([, p]) => p.bonn && Math.floor(p.bonn.x / CHUNK_SIZE) === cx && Math.floor(p.bonn.z / CHUNK_SIZE) === cz);
export const wohnungstueren = (cx: number, cz: number): ChunkData['shops'] => hier(cx, cz).map(([prop, { bonn: b }]) => ({ x: b!.x, z: b!.z, nx: b!.nx, nz: b!.nz, y: b!.y, kind: 'home', prop }));

/** Höhe der Tafel über dem Boden (m). Neben der Tür ist kein Platz: dort sitzen Fallrohre, Lampen und die Schaufenster der Nachbarn. In Beuel hat die Tür ein Vordach. */
const UEBER_TUER = 2.72, UEBER_DACH: Record<string, number> = { bonnBeuel: 3.2 };
/** Tafel mit dem Namen der Wohnung, flach an der Hauswand über der Tür. */
export function schilder(cx: number, cz: number): THREE.Mesh[] {
  return hier(cx, cz).map(([id, p]) => {
    const b = p.bonn!, c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d')!; g.fillStyle = '#2f9e62'; g.fillRect(0, 0, 256, 96); g.strokeStyle = '#eafff2'; g.lineWidth = 5; g.strokeRect(6, 6, 244, 84);
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; const [a, z] = p.name.split(/ (?=in )/); g.font = 'bold 27px sans-serif'; g.fillText(a, 128, z ? 34 : 48, 228); if (z) { g.font = '23px sans-serif'; g.fillText(z, 128, 66, 228); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const m = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.36, 0.05), new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.18 }));
    m.position.set(b.x - b.nx * (VOR - 0.05), b.y + (UEBER_DACH[id] ?? UEBER_TUER), b.z - b.nz * (VOR - 0.05)); m.rotation.y = Math.atan2(b.nx, b.nz); m.name = 'wohnungsschild'; return m;
  });
}
/** Abstand des Eingangs von der Hauswand (m), wie in `home.ts` eingetragen. */
export const VOR = 0.95;
