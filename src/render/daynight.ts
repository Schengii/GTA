import * as THREE from 'three';

/** Tageszeit t in [0,1): 0 = Mitternacht, 0.5 = Mittag. */
export interface Atmosphere {
  top: THREE.Color; mid: THREE.Color; horizon: THREE.Color;
  sun: THREE.Color; sunIntensity: number; hemiIntensity: number;
  /** Umgebungslicht von oben und Rückstrahlung vom Boden. */
  ambient: THREE.Color; bounce: THREE.Color;
  /** 0 = Tag, 1 = tiefe Nacht (steuert Fensterlicht, Sterne). */
  night: number;
}

/** amb: Farbe des Umgebungslichts von oben (Schatten: tagsüber leicht kühl, abends blauviolett gegen die goldene Sonne), bounce: Rückstrahlung vom Boden. */
interface Key { t: number; top: number; mid: number; hor: number; sun: number; si: number; hi: number; night: number; amb: number; bounce: number }
const NIGHT = { sun: 0x8fa4dc, si: 0.4, hi: 0.78, night: 1, amb: 0x8d9cc8, bounce: 0x8a6f58 };
const DAY = { top: 0x3f82cc, mid: 0x8fc0e6, hor: 0xcfe3ee, sun: 0xffe9c8, si: 2.0, hi: 1.35, night: 0, amb: 0xe6eeff, bounce: 0xa39680 };
const KEYS: Key[] = [
  { t: 0.00, top: 0x050914, mid: 0x0c1428, hor: 0x16223e, ...NIGHT },
  { t: 0.20, top: 0x0b1226, mid: 0x1c2a4a, hor: 0x2a3556, ...NIGHT },
  { t: 0.25, top: 0x2b3f70, mid: 0xa0708a, hor: 0xf0a070, sun: 0xffa868, si: 1.15, hi: 0.85, night: 0.5, amb: 0xb4b8e0, bounce: 0xa08070 },
  { t: 0.285, top: 0x3a68ac, mid: 0x9fb0d0, hor: 0xf4cfa4, sun: 0xffc98c, si: 1.9, hi: 1.05, night: 0.08, amb: 0xc8d4f4, bounce: 0xa89078 },
  { t: 0.33, ...DAY },
  { t: 0.66, ...DAY },
  { t: 0.715, top: 0x3a62a4, mid: 0xa8a8c4, hor: 0xf8c48c, sun: 0xffbe78, si: 2.0, hi: 1.05, night: 0.08, amb: 0xc2cef2, bounce: 0xae9274 },
  { t: 0.75, top: 0x35457a, mid: 0xb4748c, hor: 0xff9a64, sun: 0xff9c5c, si: 1.15, hi: 0.85, night: 0.5, amb: 0xaab0e0, bounce: 0xa07c6c },
  { t: 0.81, top: 0x0b1226, mid: 0x1c2a4a, hor: 0x2a3556, ...NIGHT },
  { t: 1.00, top: 0x050914, mid: 0x0c1428, hor: 0x16223e, ...NIGHT },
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
    ambient: c(a.amb, b.amb), bounce: c(a.bounce, b.bounce),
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
/** 1 in Bonn und seinem Umland, 0 in der alten Spielwelt: Nur dort gelten hellere Schatten und durchscheinendes Laub. */
export const bonnUniform = { value: 0 };
/** Uhrzeit in Stunden 0..24: Öffnungszeiten der Ladenzeilen, Schlafenszeit hinter den Fenstern. */
export const hourUniform = { value: 12 };
/** Stromversorgung 0..1 (1 = Strom da): dimmt nachts die Fensterlichter der Fassaden bei einem Stromausfall (gameplay/blackout.ts). */
export const powerUniform = { value: 1 };

export function formatClock(t: number) {
  const m = Math.floor((((t % 1) + 1) % 1) * 1440);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
