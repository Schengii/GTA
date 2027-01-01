import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { VEHICLE_SPECS, Vehicle } from './vehicle';
import { carModel } from './carData';
import { ARTEN, baue, messeKabine, ohneFenster, sortiere } from './cockpit';
import { COCKPITS, cockpitTyp, leseLage, passung, radDrehung } from './cockpitPlan';
import { tachoStufen } from './cockpitAnzeige';

const wagen = (k: keyof typeof VEHICLE_SPECS) => new Vehicle(VEHICLE_SPECS[k], 0, 0, 0);
const FARBEN = { paint: 0xff0000, bezug: 0x222222, haut: 0xe0b090, hemd: 0x224466, hose: 0x222233 };

describe('Fahrerplätze', () => {
  it('jeder Typ hat Fahrerplatz und Lenkrad, jede Oberfläche ist dem Shader bekannt', () => {
    for (const t of COCKPITS) for (const n of [`Cockpit-${t}`, `Lenkrad-${t}`]) {
      const m = carModel(n)!;
      expect(m, n).toBeTruthy();
      for (const p of m.parts) if (!(String(p.mat) in FARBEN)) expect(ARTEN).toContain(String(p.mat).split('/')[1]);
    }
    for (const n of ['Fahrer-Hand-links', 'Fahrer-Hand-rechts', 'Fahrer-Arm', 'Fahrer-Beine']) expect(baue(n, FARBEN).attributes.position.count).toBeGreaterThan(100);
  });
  it('kaufbare Fahrzeuge bekommen den passenden Platz, Zweirad und Boot keinen', () => {
    const soll = { sedan: 'limousine', hatch: 'kleinwagen', wagon: 'kombi', sport: 'sport', muscle: 'muscle', cabrio: 'cabrio', suv: 'gelaendewagen', pickup: 'pickup', limo: 'stretch', hearse: 'leichenwagen', taxi: 'taxi', van: 'transporter', camper: 'wohnmobil', ambulance: 'rettung', truck: 'lkw', flatbed: 'lkw', firetruck: 'feuerwehr', garbage: 'muell', armytruck: 'militaer', jeep: 'militaer', bus: 'bus', coach: 'bus' } as const;
    for (const [k, t] of Object.entries(soll)) { const v = wagen(k as keyof typeof VEHICLE_SPECS), m = messeKabine(v); expect(m, k).toBeTruthy(); expect(cockpitTyp(v.spec, m!), k).toBe(t); }
    expect(messeKabine(wagen('bike'))).toBeNull();
    expect(messeKabine(wagen('boat'))).toBeNull();
  });
  it('sitzt überall in der Kabine: Auge unter dem Dach und über der Brüstung, Lenkrad vor dem Fahrer und hinter der Scheibe', () => {
    for (const k of Object.keys(VEHICLE_SPECS) as (keyof typeof VEHICLE_SPECS)[]) {
      const v = wagen(k), m = messeKabine(v), t = m && cockpitTyp(v.spec, m);
      if (!m || !t) continue;
      const l = leseLage(carModel(`Cockpit-${t}`)!.racks!), p = passung(l, m), rad = p.z + l.rad.z * p.sz;
      expect(p.auge.y, k).toBeLessThan(m.dach - 0.1);
      expect(p.auge.y, k).toBeGreaterThan(m.belt + 0.15);
      expect(Math.abs(p.auge.x - m.sitz.x), k).toBeLessThan(0.12);
      expect(rad, k).toBeGreaterThan(p.auge.z + 0.35);
      expect(rad, k).toBeLessThan(m.zw - 0.2);
      expect(p.y + l.belt * p.sy, k).toBeCloseTo(m.belt, 5);
    }
  });
});

describe('altes Innenleben', () => {
  const k = { hw: 0.75, belt: 0.9, zw: 1.2, dach: 1.36, boden: 0.4, sitz: { x: 0.4, y: 0.54, z: 0.1, s: 0.9 } }, auge = { x: 0.4, y: 1.18, z: -0.06 };
  const dreieck = (x: number, y: number, z: number, d = 0.05) => [x, y, z, x + d, y, z, x, y + d, z];
  it('Brett und Vordersitz fallen weg, Rückbank und Außenteile bleiben', () => {
    const pos = [...dreieck(0, 0.7, 0.9), ...dreieck(-0.4, 0.8, -0.2), ...dreieck(0, 0.7, -1.2), ...dreieck(0.95, 0.7, 0.5)];
    expect(sortiere(pos, null, false, k, auge).bleibt).toEqual([6, 7, 8, 9, 10, 11]);
  });
  it('Lackflächen über der Brüstung, die zum Auge zeigen, werden Verkleidung', () => {
    const innen = [0.7, 1, 0.5, 0.7, 1.1, 0.5, 0.7, 1, 0.6], aussen = [0.7, 1, 0.5, 0.7, 1, 0.6, 0.7, 1.1, 0.5];
    const zeigt = (t: number[]) => sortiere(t, null, true, k, auge).himmel.length;
    expect([zeigt(innen), zeigt(aussen)].sort()).toEqual([0, 3]);
  });
  it('Innenschale hat Löcher, wo Scheiben sind', () => {
    const wand = [1, 0, 0, 1, 2, 0, 1, 0, 2, 1, 2, 2, 1, 0, 2, 1, 2, 0], scheibe = [[0.5, 0.5, 1.5, 0.5, 0.5, 1.5, 1], [1.5, 1.5, 0.5, 1.5, 1.5, 0.5, 1]];
    const flaeche = (l: number[][]) => l.reduce((s, t) => s + new THREE.Vector3(t[3] - t[0], t[4] - t[1], t[5] - t[2]).cross(new THREE.Vector3(t[6] - t[0], t[7] - t[1], t[8] - t[2])).length() / 2, 0);
    expect(flaeche(ohneFenster(wand, []))).toBeCloseTo(4, 5);
    expect(flaeche(ohneFenster(wand, scheibe))).toBeCloseTo(3, 1);
    expect(flaeche(ohneFenster(wand, scheibe.map((f) => [...f.slice(0, 6), -1])))).toBeCloseTo(4, 5); // Scheibe der anderen Seite
  });
  it('Lenkrad dreht gegen den Einschlag begrenzt, Tacho reicht bis zur Höchstmarke', () => {
    expect(radDrehung(0.5)).toBeLessThan(-1.2); expect(radDrehung(-2)).toBe(1.75);
    expect(tachoStufen(140).at(-1)).toBe('140'); expect(Number(tachoStufen(220).at(-1))).toBeGreaterThanOrEqual(220);
  });
});
