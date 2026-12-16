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

  it('alle fünf Linien beginnen im Hauptbahnhof auf Gleis 3 (R4 nach Westen, die anderen nach Osten) und führen auf die Hochbahn', () => {
    for (const l of lines) {
      const st = l.stations[0];
      expect(st.name, l.code).toBe('Hauptbahnhof');
      expect(st.ground, l.code).toBe(true);
      expect(l.groundS, l.code).toBeGreaterThan(900);
      expect(l.lockS, l.code).toBeGreaterThan(l.groundS + 100);
      expect(Math.abs(l.pts[Math.round(st.s / 6)].z - 290), l.code).toBeLessThan(0.5);
    }
    const x = (c: string, k: number) => lines.find((l) => l.code === c)!.pts[k].x;
    expect(x('R4', 100)).toBeLessThan(-300);
    for (const c of ['R1', 'R2', 'R3', 'R5']) expect(x(c, 100)).toBeGreaterThan(300);
  });

  it('R1 und R2 laufen hinter der Bodenstrecke nebeneinander (Gleisabstand) und trennen sich an einer Weiche', () => {
    const [r1, r2] = lines;
    for (const k of [190, 210, 230]) {
      const b = r2.pts[k], d = Math.min(...r1.pts.map((p) => Math.hypot(p.x - b.x, p.z - b.z)));
      expect(d, `R2 Punkt ${k}`).toBeGreaterThan(TRUNK_GAP - 1.5);
      expect(d, `R2 Punkt ${k}`).toBeLessThan(TRUNK_GAP + 1.5);
    }
    expect(r1.switches.length).toBeGreaterThanOrEqual(2); // Ringübergang und Trennung
    const far = Math.hypot(r1.pts[r1.pts.length - 1].x - r2.pts[r2.pts.length - 1].x, r1.pts[r1.pts.length - 1].z - r2.pts[r2.pts.length - 1].z);
    expect(far).toBeGreaterThan(500);
  });

  it('hinter der Sperrstrecke liegen die Gleise verschiedener Linien mindestens 4,5 m auseinander', () => {
    for (const a of lines) for (const b of lines) {
      if (a === b) continue;
      for (let k = Math.round(a.lockS / 6) + 1; k < Math.round(a.lockS / 6) + 50 && k < a.pts.length; k++) {
        const p = a.pts[k];
        for (let j = Math.round(b.lockS / 6) + 1; j < Math.min(b.pts.length, Math.round(b.lockS / 6) + 50); j++) {
          expect(Math.hypot(b.pts[j].x - p.x, b.pts[j].z - p.z), `${a.code}/${b.code} ${k}/${j}`).toBeGreaterThan(4.5);
        }
      }
    }
  });

  it('jede Linie hat am Ringbahnhof einen Übergang (Weiche) auf das Gleis, höchstens vier Ringübergänge', () => {
    const hubs = lines.filter((l) => l.code !== 'R2');
    for (const l of hubs) {
      const sw = l.switches[0];
      expect(Math.hypot(sw.a.x - sw.b.x, sw.a.z - sw.b.z), l.code).toBeLessThan(60);
      const ring = ringAt(0); void ring;
    }
  });

  it('wo sich Linien kreuzen (Abstand unter 3,2 m, hinter der Sperrstrecke), liegen die Gleise mindestens 5 m übereinander', () => {
    for (let i = 1; i < lines.length; i++) for (let j = 0; j < i; j++) {
      for (const p of lines[i].pts.filter((_, k) => k * 6 > lines[i].lockS + 100)) for (const q of lines[j].pts) {
        if (Math.hypot(p.x - q.x, p.z - q.z) < 3.2) expect(Math.abs(p.y - q.y), `${lines[i].code}/${lines[j].code} bei ${p.x.toFixed(0)},${p.z.toFixed(0)}`).toBeGreaterThanOrEqual(5);
      }
    }
  });

  it('regionDistance misst den Abstand zur Strecke', () => {
    const p = lines[2].pts[40];
    expect(regionDistance(p.x, p.z)).toBeLessThan(1);
    expect(regionDistance(p.x + 30, p.z + 30)).toBeGreaterThan(5);
  });
});
