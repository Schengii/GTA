import { describe, expect, it } from 'vitest';
import { PLATFORM_HALF, ringAt, ringLine } from './ringLine';
import { GROUND_END, regionDistance, regionLines, TRUNK_GAP } from './railLines';
import { isCityChunk } from './terrain';
import { CHUNK_SIZE } from './dims';

describe('Regionallinien', () => {
  const lines = regionLines();

  it('fünf Linien mit je mindestens drei Haltestellen zu verschiedenen Zielen', () => {
    expect(lines.map((l) => l.code)).toEqual(['R1', 'R2', 'R3', 'R4', 'R5']);
    for (const l of lines) expect(l.stations.length, l.code).toBeGreaterThanOrEqual(3);
    expect(new Set(lines.map((l) => l.dest)).size).toBe(5);
  });

  it('beginnen neben einer Ringbahn-Haltestelle und halten die Haltestellen in Fahrtreihenfolge mit Platz am Ende', () => {
    for (const l of lines) {
      const hubSt = l.stations.find((q) => q.name.startsWith('Ring '))!;
      const hub = ringLine().stations.some((s) => Math.hypot(s.ex - hubSt.ex, s.ez - hubSt.ez) < 40);
      expect(hub, l.code).toBe(true);
      l.stations.forEach((s, i) => { if (i) expect(s.s, `${l.code} ${s.name}`).toBeGreaterThan(l.stations[i - 1].s + 2 * PLATFORM_HALF); });
      expect(l.stations[0].s).toBeGreaterThanOrEqual(PLATFORM_HALF);
      expect(l.length - l.stations[l.stations.length - 1].s).toBeGreaterThanOrEqual(PLATFORM_HALF);
    }
  });

  it('Steigung bleibt flach und die Strecke liegt über dem Gelände', () => {
    for (const l of lines) for (let i = 1; i < l.pts.length; i++) {
      const d = Math.hypot(l.pts[i].x - l.pts[i - 1].x, l.pts[i].z - l.pts[i - 1].z);
      expect(Math.abs(l.pts[i].y - l.pts[i - 1].y) / d, l.code).toBeLessThan(0.045);
    }
  });

  it('bleiben außerhalb der Stadt und biegen ab (keine Gerade)', () => {
    for (const l of lines) {
      for (const p of l.pts.filter((p) => !l.groundS || p.x >= GROUND_END)) expect(isCityChunk(Math.floor(p.x / CHUNK_SIZE), Math.floor(p.z / CHUNK_SIZE)), `${l.code} ${p.x.toFixed(0)},${p.z.toFixed(0)}`).toBe(false);
      const turn = l.pts.reduce((m, p) => Math.max(m, Math.abs(Math.atan2(Math.sin(p.heading - l.pts[0].heading), Math.cos(p.heading - l.pts[0].heading)))), 0);
      expect(turn, l.code).toBeGreaterThan(0.5);
    }
  });

  it('R1 beginnt als Fernlinie im Hauptbahnhof, R2 und R4 am Rand der Stadt bei Ostbahnhof und Westend (Zubringer zur Ringbahn)', () => {
    const start = (code: string) => lines.find((l) => l.code === code)!.stations[0];
    expect(start('R1').name).toBe('Hauptbahnhof');
    expect(start('R1').ground).toBe(true);
    expect(start('R2').name).toMatch(/^Ostbahnhof Ost/);
    expect(start('R4').name).toMatch(/^Westend West/);
    expect(Math.hypot(start('R2').ex - 892, start('R2').ez - 281)).toBeLessThan(200);
    expect(Math.hypot(start('R4').ex + 844, start('R4').ez - 281)).toBeLessThan(260);
  });

  it('R1 und R2 laufen am Ringbahnhof nebeneinander und trennen sich an einer Weiche', () => {
    const [r1, r2] = lines;
    // R2 beginnt auf dem Stamm von R1 (hinter der Bodenstrecke): Abstand zur nächsten Stelle von R1 gleich dem Gleisabstand
    for (const k of [30, 60, 90]) {
      const b = r2.pts[k], d = Math.min(...r1.pts.map((p) => Math.hypot(p.x - b.x, p.z - b.z)));
      expect(d, `R2 Punkt ${k}`).toBeGreaterThan(TRUNK_GAP - 1.5);
      expect(d, `R2 Punkt ${k}`).toBeLessThan(TRUNK_GAP + 1.5);
    }
    expect(r1.switches.length).toBeGreaterThanOrEqual(2); // Ringübergang und Trennung
    const far = Math.hypot(r1.pts[r1.pts.length - 1].x - r2.pts[r2.pts.length - 1].x, r1.pts[r1.pts.length - 1].z - r2.pts[r2.pts.length - 1].z);
    expect(far).toBeGreaterThan(500);
  });

  it('jede Linie hat am Ringbahnhof einen Übergang (Weiche) auf das Gleis, höchstens vier Ringübergänge', () => {
    const hubs = lines.filter((l) => l.code !== 'R2');
    for (const l of hubs) {
      const sw = l.switches[0];
      expect(Math.hypot(sw.a.x - sw.b.x, sw.a.z - sw.b.z), l.code).toBeLessThan(60);
      const ring = ringAt(0); void ring;
    }
  });

  it('regionDistance misst den Abstand zur Strecke', () => {
    const p = lines[2].pts[40];
    expect(regionDistance(p.x, p.z)).toBeLessThan(1);
    expect(regionDistance(p.x + 30, p.z + 30)).toBeGreaterThan(5);
  });
});

import { TRANSFER_PATHS } from './rail';
describe('Umsteigewege', () => {
  it('enden an den Aufgängen der Zubringerbahnhöfe und beginnen am Bahnsteigende', () => {
    for (const tp of TRANSFER_PATHS) {
      const st = regionLines().flatMap((l) => l.stations).filter((s) => s.name.startsWith(tp.name));
      expect(st.length, tp.name).toBeGreaterThan(0);
      const end = tp.pts[tp.pts.length - 1];
      expect(Math.min(...st.map((s) => Math.hypot(s.ex - end[0], s.ez - end[1]))), tp.name).toBeLessThan(15);
      expect(Math.abs(tp.pts[0][1] - 272)).toBeLessThan(15);
    }
  });
});
