import { afterEach, describe, expect, it } from 'vitest';
import { CRANE_CYCLE, Drawbridge, FORK_LOOPS, LEAF_SPEED, TUG_HOLD, TUG_LEN, TUG_LOOP, Tug, WARN_TIME, craneCycle, loopAt, loopLength, type Loop } from './harborOps';
import { BRIDGE, LEAF, LEAF_MAX, LEAF_WALL, QUAY_Y, bridgeProfile, harborBridge, harborDeckAt, harborPush, harborSolid, leafAt, leafPush } from './harborSpot';

const DT = 0.05;
afterEach(() => { harborBridge.angle = 0; harborBridge.shut = false; });

describe('Klappbrücke', () => {
  it('warnt erst, öffnet, bleibt für das Schiff offen und schließt danach ganz', () => {
    const b = new Drawbridge(); let t = 0, seen: string[] = [];
    const run = (s: number, want: boolean, busy = false) => { for (let k = 0; k < s / DT; k++) { b.update(DT, want, busy); t += DT; if (seen[seen.length - 1] !== b.phase) seen.push(b.phase); } };
    run(1, false); expect(b.shut).toBe(false);
    run(WARN_TIME - 1, true); expect(b.phase).toBe('warnen'); expect(b.angle).toBe(0); expect(harborBridge.shut).toBe(true);
    run(LEAF_MAX / LEAF_SPEED + 3, true); expect(b.phase).toBe('offen'); expect(harborBridge.angle).toBeCloseTo(LEAF_MAX);
    run(30, true); expect(b.phase).toBe('offen');
    run(LEAF_MAX / LEAF_SPEED + 8, false); expect(b.phase).toBe('zu'); expect(b.angle).toBe(0); expect(harborBridge.shut).toBe(false);
    expect(seen).toEqual(['zu', 'warnen', 'auf', 'offen', 'schliessen', 'zu']);
  });
  it('hebt die Klappen nicht, solange jemand darauf steht, und geht wieder auf, wenn beim Schließen ein Schiff kommt', () => {
    const b = new Drawbridge();
    for (let k = 0; k < 600; k++) b.update(DT, true, true);
    expect(b.phase).toBe('warnen'); expect(b.angle).toBe(0);
    for (let k = 0; k < 60; k++) b.update(DT, true, false);
    const a = b.angle; expect(a).toBeGreaterThan(0.1);
    for (let k = 0; k < 40; k++) b.update(DT, true, true);
    expect(b.angle).toBe(a); // wartet mitten in der Bewegung
    for (let k = 0; k < 400; k++) b.update(DT, true, false);
    for (let k = 0; k < 160; k++) b.update(DT, false, false);
    expect(b.phase).toBe('schliessen');
    b.update(DT, true, false); expect(b.phase).toBe('auf');
  });
  it('Fahrbahn ohne Stufe vom Kai über die geschlossene Brücke zur Insel, in der Durchfahrt darunter ist Platz', () => {
    let last = bridgeProfile(BRIDGE.r0);
    expect(last).toBeCloseTo(QUAY_Y);
    for (let z = BRIDGE.r0; z <= BRIDGE.r1; z += 0.25) { const h = harborDeckAt(BRIDGE.x, z)!; expect(h, `${z}`).not.toBeNull(); expect(Math.abs(h - last), `${z}`).toBeLessThan(0.08); last = h; }
    expect(last).toBeCloseTo(QUAY_Y, 1);
  });
  it('offene Klappe: steigt vom Drehlager an, in der Mitte klafft ein Spalt, davor steht eine Wand', () => {
    harborBridge.angle = 0.3;
    expect(leafAt(BRIDGE.x, BRIDGE.h0 + 5)!.y).toBeCloseTo(BRIDGE.deck + 5 * Math.tan(0.3));
    expect(leafAt(BRIDGE.x, BRIDGE.h1 - 5)!.dir).toBe(-1);
    expect(harborDeckAt(BRIDGE.x, BRIDGE.h0 + LEAF)).toBeNull();
    expect(leafPush(BRIDGE.x, BRIDGE.h0 + 0.2, BRIDGE.deck, 0.4)).toBeNull(); // flach: noch befahrbar
    harborBridge.angle = LEAF_WALL + 0.1;
    expect(leafPush(BRIDGE.x, BRIDGE.h0 + 0.2, BRIDGE.deck, 0.4)!.z).toBeCloseTo(-0.6);
    expect(leafPush(BRIDGE.x, BRIDGE.h1 - 0.2, BRIDGE.deck, 0.4)!.z).toBeCloseTo(0.6);
    expect(leafPush(BRIDGE.x + 20, BRIDGE.h0, BRIDGE.deck, 0.4)).toBeNull();
  });
});

describe('Schiffe, Stapler und Kräne', () => {
  it('Rundkurse sind geschlossen und ohne Sprung, der Kurs passt zur Bewegung', () => {
    const loops: Loop[] = [TUG_LOOP, ...FORK_LOOPS];
    for (const l of loops) {
      const len = loopLength(l), a = loopAt(l, 0), e = loopAt(l, len);
      expect(Math.hypot(a.x - e.x, a.z - e.z)).toBeLessThan(1e-6);
      for (let s = 0; s < len; s += 0.5) {
        const p = loopAt(l, s), q = loopAt(l, s + 0.1), d = Math.hypot(q.x - p.x, q.z - p.z);
        expect(d, `${s}`).toBeGreaterThan(0.09); expect(d, `${s}`).toBeLessThan(0.11);
        expect((q.x - p.x) / d * Math.sin(p.heading) + (q.z - p.z) / d * Math.cos(p.heading), `${s}`).toBeGreaterThan(0.99);
      }
    }
  });
  it('der Schlepper berührt weder Kai noch Insel noch Frachter', () => {
    const len = loopLength(TUG_LOOP);
    for (let s = 0; s < len; s += 1) { const p = loopAt(TUG_LOOP, s); for (const a of [-TUG_LEN / 2, 0, TUG_LEN / 2]) for (const b of [-2.4, 2.4]) { const x = p.x + Math.sin(p.heading) * a + Math.cos(p.heading) * b, z = p.z + Math.cos(p.heading) * a - Math.sin(p.heading) * b; expect(harborSolid(x, z), `${s}`).toBe(false); expect(harborPush(x, z, -1.4, 0.1), `${s}`).toBeNull(); } }
  });
  it('der Schlepper wartet vor der geschlossenen Brücke und fährt bei Freigabe durch', () => {
    const t = new Tug(); t.s = TUG_HOLD - 60;
    expect(t.wants).toBe(true);
    for (let k = 0; k < 120 / DT; k++) t.update(DT, false, false);
    expect(t.s).toBeLessThanOrEqual(TUG_HOLD + 0.1); expect(t.s).toBeGreaterThan(TUG_HOLD - 6); expect(t.speed).toBeLessThan(0.1);
    for (let k = 0; k < 40 / DT; k++) t.update(DT, true, false);
    expect(t.wants).toBe(false); expect(t.speed).toBeGreaterThan(3);
    for (let k = 0; k < 20 / DT; k++) t.update(DT, true, true); // Boot im Weg
    expect(t.speed).toBe(0);
  });
  it('Krantakt: Katze und Haken bewegen sich stetig, abgesenkt wird nur an den Enden', () => {
    let p = craneCycle(0);
    for (let t = 0; t <= CRANE_CYCLE * 2; t += 0.1) {
      const c = craneCycle(t);
      expect(c.along).toBeGreaterThanOrEqual(0); expect(c.along).toBeLessThanOrEqual(1);
      expect(Math.abs(c.along - p.along), `${t}`).toBeLessThan(0.03); expect(Math.abs(c.drop - p.drop), `${t}`).toBeLessThan(0.05);
      if (c.drop > 0.3) expect(Math.min(c.along, 1 - c.along), `${t}`).toBeLessThan(0.02);
      p = c;
    }
  });
});
