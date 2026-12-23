import type { Page } from '@playwright/test';

/** Kennzahlen des KI-Verkehrs über mehrere Stadtpunkte (Anteile in Prozent der Stichproben in Fahrt). */
export interface TrafficStats {
  samples: number; meanSpeed: number;
  /** Ecke des Wagens jenseits der Bordsteinkante (Block) bzw. auf dem grauen Randstreifen schmaler Straßen */
  kerb: number; strip: number;
  /** Mittlere Abweichung von der Mitte der eigenen Fahrbahnhälfte auf gerader Strecke (m), Anteil über 1 m */
  off: number; offBig: number;
  /** Anstöße (Aufprall über 1,5 m/s) je Wagen und Stunde, Festfahr-Ereignisse je Wagen und Stunde, aufgegebene Wagen */
  hits: number; jams: number; gaveUp: number;
  /** Wagen, die ohne Haltegrund 30 s standen */
  bad: string[]; spots: string[];
}

/** Lässt den Verkehr an drei (oder den angegebenen) Stadtpunkten je `seconds` Spielzeit laufen und misst ihn. */
export async function measureTraffic(page: Page, seed: number, points: [number, number][] = [[0, 0], [-250, 200], [200, -250], [-420, -300]], seconds = 90): Promise<TrafficStats> {
  await page.goto(`/?seed=${seed}&manual&norender`);
  await page.waitForFunction(() => !!(window as any).__game);
  return page.evaluate(async ({ points, seconds }) => {
    const g = (window as any).__game;
    const net = await import('/src/world/network.ts' as string), { ZOB_CENTER } = await import('/src/world/busStation.ts' as string);
    g.ui.start(); g.step(0.05);
    const CELL = 62, RC = 55, DT = 0.05;
    const still = new Map<any, number>(), jam = new Map<any, number>(), cool = new Map<any, number>();
    const bad: string[] = [], spots: string[] = [];
    let n = 0, speed = 0, kerb = 0, strip = 0, off = 0, offBig = 0, offN = 0, hits = 0, jams = 0, gaveUp = 0, carSec = 0;
    /** Überstand (m) über den Bordstein und über die Fahrbahnkante schmaler Straßen */
    const over = (x: number, z: number) => {
      const i = Math.round((x - RC) / CELL), j = Math.round((z - RC) / CELL), ox = x - RC - i * CELL, oz = z - RC - j * CELL;
      if (Math.abs(ox) <= 7 && Math.abs(oz) <= 7) return { k: 0, s: 0 };
      const half = (ax: number, az: number) => { const s = net.segmentFrom(i, j, ax, az); return s.type === 'main' ? 7 : 4.5; };
      const k = Math.min(Math.abs(ox), Math.abs(oz)) - 7;
      if (Math.abs(ox) <= 7) return { k, s: Math.abs(ox) - half(0, Math.sign(oz)) };
      if (Math.abs(oz) <= 7) return { k, s: Math.abs(oz) - half(Math.sign(ox), 0) };
      return { k, s: k };
    };
    // `lastImpact` verbraucht das Spiel im selben Bild: den Höchstwert über einen Setter mitschreiben
    const watch = (v: any) => { if (v.__peak !== undefined) return; let cur = v.lastImpact; v.__peak = 0; Object.defineProperty(v, 'lastImpact', { get: () => cur, set: (n: number) => { cur = n; if (n > v.__peak) v.__peak = n; } }); };
    const partner = (v: any) => { const o = g.vehicles.filter((q: any) => q !== v).map((q: any) => ({ q, d: Math.hypot(q.x - v.x, q.z - v.z) })).sort((m: any, n: any) => m.d - n.d)[0]; return o && o.d < 12 ? `mit ${o.q.spec.name} ${o.d.toFixed(1)} m ${o.q.aiControlled ? g.traffic.ais.find((b: any) => b.vehicle === o.q)?.why ?? 'ki' : 'leer'}` : ''; };
    for (const [px, pz] of points) {
      g.tp(px, pz, 0);
      for (let i = 0; i < seconds / DT; i++) {
        const before = new Set<any>(g.traffic.ais);
        for (const a of before) { watch(a.vehicle); a.vehicle.__peak = 0; }
        g.step(DT);
        for (const a of before) {
          const v = a.vehicle;
          carSec += DT;
          const c = (cool.get(v) ?? 0) - DT; cool.set(v, c);
          if (v.__peak > 1.5 && c <= 0) { hits++; cool.set(v, 1); if (spots.length < 40) spots.push(`hit ${v.spec.name}@${Math.round(v.x)},${Math.round(v.z)} ${v.__peak.toFixed(1)} ${a.why} ${partner(v)}`); }
          const s = a.stuckCount ?? 0; if (s > (jam.get(a) ?? 0)) { jams++; if (spots.length < 40) spots.push(`jam ${v.spec.name}@${Math.round(v.x)},${Math.round(v.z)} ${a.why}`); } jam.set(a, s);
          if (a.stuck) gaveUp++;
        }
        if (i % 5) continue;
        for (const a of g.traffic.ais) {
          const v = a.vehicle;
          if (i % 20 === 0) { still.set(v, Math.abs(v.speed) < 0.3 && !a.holdNow ? (still.get(v) ?? 0) + 1 : 0); if (still.get(v) === 30) bad.push(`${v.spec.name}@${Math.round(v.x)},${Math.round(v.z)} ${a.why}`); }
          if (v.speed < 1) continue;
          n++; speed += v.speed;
          const s = Math.sin(v.heading), c = Math.cos(v.heading), L = v.spec.length / 2, W = v.spec.width / 2;
          let k = 0, r = 0;
          for (const e of [-1, 1]) for (const f of [-1, 1]) { const o = over(v.x + s * L * e + c * W * f, v.z + c * L * e - s * W * f); k = Math.max(k, o.k); r = Math.max(r, o.s); }
          if (Math.abs(v.x - ZOB_CENTER.x) < 26 && Math.abs(v.z - ZOB_CENTER.z) < 26) continue; // Busbahnhof: Busse fahren dort zu Recht abseits der Straße
          if (k > 0.1) kerb++;
          if (r > 0.1) strip++;
          const d = a.dir, ci = Math.round((v.x - RC) / CELL), cj = Math.round((v.z - RC) / CELL), ox = v.x - RC - ci * CELL, oz = v.z - RC - cj * CELL;
          const along = d.dx ? ox : oz, lat = d.dx ? oz * d.dx : -ox * d.dz;
          if (Math.abs(along) > 16 && Math.abs(lat) < 7 && s * d.dx + c * d.dz > 0.9) {
            const t = net.segmentFrom(ci, cj, d.dx ? Math.sign(ox) : 0, d.dz ? Math.sign(oz) : 0).type, e = Math.abs(lat - (t === 'main' ? 3.5 : 2.25));
            offN++; off += e; if (e > 1) offBig++;
          }
        }
      }
    }
    const pc = (v: number, of: number) => Math.round((v / Math.max(1, of)) * 1000) / 10, h = carSec / 3600, r2 = (v: number) => Math.round(v * 100) / 100;
    return { samples: n, meanSpeed: r2(speed / n), kerb: pc(kerb, n), strip: pc(strip, n), off: r2(off / offN), offBig: pc(offBig, offN), hits: r2(hits / h), jams: r2(jams / h), gaveUp, bad, spots };
  }, { points, seconds });
}
