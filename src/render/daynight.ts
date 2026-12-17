import * as THREE from 'three';

/** Tageszeit t in [0,1): 0 = Mitternacht, 0.5 = Mittag. */
export interface Atmosphere {
  top: THREE.Color; mid: THREE.Color; horizon: THREE.Color;
  sun: THREE.Color; sunIntensity: number; hemiIntensity: number;
  /** 0 = Tag, 1 = tiefe Nacht (steuert Fensterlicht, Sterne). */
  night: number;
}

interface Key { t: number; top: number; mid: number; hor: number; sun: number; si: number; hi: number; night: number }
const KEYS: Key[] = [
  { t: 0.00, top: 0x050914, mid: 0x0c1428, hor: 0x16223e, sun: 0x7f98d8, si: 0.35, hi: 0.46, night: 1 },
  { t: 0.20, top: 0x0b1226, mid: 0x1c2a4a, hor: 0x2a3556, sun: 0x7f98d8, si: 0.35, hi: 0.46, night: 1 },
  { t: 0.25, top: 0x2b3f70, mid: 0xa0708a, hor: 0xf0a070, sun: 0xffa060, si: 0.9, hi: 0.65, night: 0.5 },
  { t: 0.32, top: 0x3f82cc, mid: 0x8fc0e6, hor: 0xcfe3ee, sun: 0xfff1dc, si: 1.6, hi: 1.4, night: 0 },
  { t: 0.68, top: 0x3f82cc, mid: 0x8fc0e6, hor: 0xcfe3ee, sun: 0xfff1dc, si: 1.6, hi: 1.4, night: 0 },
  { t: 0.75, top: 0x35457a, mid: 0xc0708a, hor: 0xff9060, sun: 0xff8a50, si: 0.9, hi: 0.65, night: 0.5 },
  { t: 0.81, top: 0x0b1226, mid: 0x1c2a4a, hor: 0x2a3556, sun: 0x7f98d8, si: 0.35, hi: 0.46, night: 1 },
  { t: 1.00, top: 0x050914, mid: 0x0c1428, hor: 0x16223e, sun: 0x7f98d8, si: 0.35, hi: 0.46, night: 1 },
];

export function atmosphereAt(t: number): Atmosphere {
  t = ((t % 1) + 1) % 1;
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const k = THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1);
  const c = (x: number, y: number) => new THREE.Color(x).lerp(new THREE.Color(y), k);
  const n = (x: number, y: number) => x + (y - x) * k;
  return {
    top: c(a.top, b.top), mid: c(a.mid, b.mid), horizon: c(a.hor, b.hor), sun: c(a.sun, b.sun),
    sunIntensity: n(a.si, b.si), hemiIntensity: n(a.hi, b.hi), night: n(a.night, b.night),
  };
}

/** Richtung zum Licht: tagsüber die Sonne, nachts der Mond auf der Gegenseite. */
export function sunDirection(t: number) {
  const a = (t - 0.25) * Math.PI * 2;
  const elev = Math.sin(a);
  const d = new THREE.Vector3(Math.cos(a) * 0.8, Math.max(0.25, Math.abs(elev)), 0.35).normalize();
  if (elev < 0) d.x *= -1;
  return d;
}

/** Gemeinsamer Uniform für Fensterlicht (0 Tag, 1 Nacht). */
export const nightUniform = { value: 0 };
/** Stromversorgung 0..1 (1 = Strom da): dimmt nachts die Fensterlichter der Fassaden bei einem Stromausfall (gameplay/blackout.ts). */
export const powerUniform = { value: 1 };

export function formatClock(t: number) {
  const m = Math.floor((((t % 1) + 1) % 1) * 1440);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
