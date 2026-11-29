import { describe, expect, it } from 'vitest';
import { PlayerStats } from './health';
import { Wanted, starsForHeat } from './wanted';
import { copsForStars } from '../npc/police';

describe('Fahndung', () => {
  it('Sterne wachsen mit der Hitze', () => {
    expect(starsForHeat(0)).toBe(0);
    expect(starsForHeat(1)).toBe(1);
    expect(starsForHeat(5)).toBe(3);
    expect(starsForHeat(14)).toBe(5);
  });
  it('kühlt ohne Sichtkontakt ab, nicht mit', () => {
    const w = new Wanted();
    w.crime(5);
    w.update(30, true);
    expect(w.heat).toBe(5);
    w.update(30, false);
    expect(w.heat).toBeLessThan(5);
  });
  it('Polizeistärke ist begrenzt', () => {
    expect(copsForStars(0)).toBe(0);
    expect(copsForStars(5)).toBe(8);
  });
});

describe('Spielerzustand', () => {
  it('Schaden mit Abklingzeit, Tod, Strafe', () => {
    const s = new PlayerStats();
    expect(s.damage(30, 1)).toBe(true);
    expect(s.damage(30, 1)).toBe(false);
    s.update(1.1);
    s.damage(100);
    expect(s.dead).toBe(true);
    expect(s.penalty(0.1)).toBe(50);
    s.respawn();
    expect(s.health).toBe(100);
  });
});

import { atmosphereAt, formatClock, sunDirection } from '../render/daynight';
describe('Tag und Nacht', () => {
  it('Mittag hell, Mitternacht dunkel, Übergang stetig', () => {
    expect(atmosphereAt(0.5).night).toBe(0);
    expect(atmosphereAt(0).night).toBe(1);
    expect(atmosphereAt(0.5).sunIntensity).toBeGreaterThan(atmosphereAt(0.05).sunIntensity);
    expect(Math.abs(atmosphereAt(0.2499).sunIntensity - atmosphereAt(0.2501).sunIntensity)).toBeLessThan(0.01);
  });
  it('Uhrzeit und Sonnenrichtung', () => {
    expect(formatClock(0.5)).toBe('12:00');
    expect(sunDirection(0.5).y).toBeGreaterThan(0.9);
    expect(sunDirection(0).y).toBeGreaterThan(0);
  });
});

import { MissionManager, generateMission } from './missions';
describe('Missionen', () => {
  const seeded = () => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
  it('generierte Missionen sind gültig', () => {
    const r = seeded();
    for (let i = 0; i < 30; i++) {
      const m = generateMission(r, 55, 55);
      expect(m.steps.length).toBeGreaterThan(1);
      expect(m.timeLimit).toBeGreaterThan(20);
      expect(m.reward).toBeGreaterThan(100);
    }
  });
  it('Ablauf: starten, alle Schritte, Belohnung, neues Angebot', () => {
    const mm = new MissionManager(seeded());
    mm.offerNear(55, 55);
    expect(mm.update(0.1, mm.offer.x, mm.offer.z, false)).toBe('start');
    let ev = null;
    for (let i = 0; i < 10 && ev !== 'complete'; i++) {
      const s = mm.target!;
      ev = mm.update(0.1, s.x, s.z, true);
    }
    expect(ev).toBe('complete');
    expect(mm.def!.reward).toBeGreaterThan(0);
    let offered = null;
    for (let i = 0; i < 80 && offered !== 'offer'; i++) offered = mm.update(0.1, 0, 0, false);
    expect(offered).toBe('offer');
  });
  it('Zeitablauf scheitert, Fahrzeugpflicht wird beachtet', () => {
    const mm = new MissionManager(seeded());
    mm.offerNear(0, 0);
    mm.update(0.1, mm.offer.x, mm.offer.z, false);
    const limit = mm.def!.timeLimit;
    expect(mm.update(limit + 1, 1e6, 1e6, false)).toBe('fail');
    expect(mm.phase).toBe('offer');
  });
});

import { Weather } from '../render/weather';
describe('Wetter', () => {
  it('Regen nähert sich dem Ziel und bleibt in 0..1', () => {
    const w = new Weather(() => 0.9);
    w.toggle();
    for (let i = 0; i < 100; i++) { w.update(1); expect(w.rain).toBeGreaterThanOrEqual(0); expect(w.rain).toBeLessThanOrEqual(1); }
    expect(w.rain).toBeGreaterThan(0.9);
    w.toggle();
    for (let i = 0; i < 100; i++) w.update(0.5);
    expect(w.rain).toBeLessThan(0.1);
  });
});

import { STATIONS, midiToFreq, stepAt } from '../audio/radio';
describe('Radio', () => {
  it('Frequenzen und Muster', () => {
    expect(midiToFreq(69)).toBeCloseTo(440);
    expect(midiToFreq(57)).toBeCloseTo(220);
  });
  it('jeder Sender liefert Töne in hörbarem Bereich und hat Rhythmus', () => {
    for (const st of STATIONS) {
      let notes = 0, kicks = 0;
      for (let n = 0; n < 32; n++) {
        const s = stepAt(st, n);
        for (const m of [s.bass, s.lead]) if (m !== null) { notes++; expect(midiToFreq(m)).toBeGreaterThan(30); expect(midiToFreq(m)).toBeLessThan(4000); }
        if (s.kick) kicks++;
      }
      expect(notes).toBeGreaterThan(10);
      expect(kicks).toBeGreaterThan(4);
      expect(stepAt(st, 16)).toEqual(stepAt(st, 0));
    }
  });
});

import { parseSave, serializeSave } from './save';
describe('Speichern', () => {
  const ok = { money: 1234, health: 80, timeOfDay: 0.3, missionsCompleted: 2, x: 55, z: -20 };
  it('Rundreise erhält die Daten', () => {
    expect(parseSave(serializeSave(ok))).toEqual({ v: 1, ...ok });
  });
  it('verwirft ungültige Spielstände', () => {
    expect(parseSave(null)).toBeNull();
    expect(parseSave('kaputt')).toBeNull();
    expect(parseSave(serializeSave({ ...ok, money: -5 }))).toBeNull();
    expect(parseSave(serializeSave({ ...ok, health: 0 }))).toBeNull();
    expect(parseSave(serializeSave({ ...ok, x: NaN }))).toBeNull();
    expect(parseSave(JSON.stringify({ v: 2, ...ok }))).toBeNull();
  });
});

import { engineFreq, sirenGain } from '../audio/sfx';
describe('Sound-Hilfen', () => {
  it('Motorfrequenz steigt mit dem Tempo und bleibt begrenzt', () => {
    expect(engineFreq(0)).toBeLessThan(engineFreq(0.5));
    expect(engineFreq(5)).toBe(engineFreq(1));
    expect(engineFreq(-1)).toBe(engineFreq(0));
  });
  it('Sirene nur mit Fahndung und in Reichweite', () => {
    expect(sirenGain(10, 0)).toBe(0);
    expect(sirenGain(500, 3)).toBe(0);
    expect(sirenGain(10, 3)).toBeGreaterThan(sirenGain(100, 3));
    expect(sirenGain(Infinity, 3)).toBe(0);
  });
});

import { officersForStars } from '../npc/police';
describe('Polizisten zu Fuß', () => {
  it('erst ab 2 Sternen, höchstens 4', () => {
    expect(officersForStars(0)).toBe(0);
    expect(officersForStars(1)).toBe(0);
    expect(officersForStars(2)).toBe(1);
    expect(officersForStars(5)).toBe(4);
  });
});

import { pickHeading } from '../npc/police';
describe('Hindernisumgehung', () => {
  it('geradeaus, wenn frei', () => {
    expect(pickHeading(() => false, 0, 0, 1, 0)).toEqual({ angle: 1, side: 0 });
  });
  it('umgeht eine Wand vor dem Läufer und behält die Seite', () => {
    // Wand bei z > 2 (Ziel liegt in +z), Lücke bei x > 6
    const wall = (x: number, z: number) => z > 2 && x < 6;
    const r = pickHeading(wall, 0, 0, 0, 0);
    expect(r.angle).not.toBe(0);
    const r2 = pickHeading(wall, 0, 0, 0, r.side);
    expect(Math.sign(r2.angle)).toBe(Math.sign(r.angle));
  });
});

import { nearestNode, nodeCoord, stepToward } from '../npc/pedGraph';
describe('Gehweg-Routing', () => {
  it('nächster Knoten liegt in der Nähe des Punktes', () => {
    for (const [x, z] of [[55, 55], [-130, 400], [10, -300], [301.2, 77.7]]) {
      const [i, j] = nearestNode(x, z);
      expect(Math.abs(nodeCoord(i) - x)).toBeLessThan(31);
      expect(Math.abs(nodeCoord(j) - z)).toBeLessThan(31);
    }
  });
  it('Schritt für Schritt erreicht man jeden Zielknoten auf kürzestem Weg', () => {
    for (const [a, b, c, d] of [[0, 0, 9, -7], [-5, 12, 3, 3], [4, 4, 4, 4], [2, -3, -6, -3]]) {
      let i = a, j = b, steps = 0;
      while ((i !== c || j !== d) && steps < 100) { [i, j] = stepToward(i, j, c, d); steps++; }
      expect([i, j]).toEqual([c, d]);
      expect(steps).toBe(Math.abs(c - a) + Math.abs(d - b));
    }
  });
});
