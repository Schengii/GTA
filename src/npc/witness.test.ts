import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { seedRandom } from '../testUtil';
import { PoliceManager, type Officer } from './police';
import { CALL_TIME, CALLER_RANGE, PedestrianManager, ROB_FREEZE, type Ped } from './pedestrians';
import { investigationReady } from './investigationDesk';

await investigationReady; // Tatortarbeit und Sperren werden nachgeladen

const PX = 55, PZ = 55;
describe('Zeugen eines Überfalls', () => {
  let restore = () => {};
  beforeEach(() => { restore = seedRandom(1); });
  afterEach(() => restore());

  /** Manager mit zwei gezielt gesetzten Passanten: einer am Tatort, einer in Anrufweite; die übrigen weit weg. */
  function scene() {
    const peds = new PedestrianManager(new THREE.Scene(), 8);
    for (let t = 0; t < 4; t += 0.1) peds.update(0.1, PX, PZ, []);
    const [near, far, ...rest] = peds.peds;
    const put = (p: Ped, dx: number) => { p.x = PX + dx; p.z = PZ; p.bridge = undefined; };
    put(near, 3); put(far, CALLER_RANGE[0] + 4);
    for (const p of rest) put(p, 90);
    const reports: [number, number][] = [];
    peds.onReport.push((x, z) => reports.push([x, z]));
    return { peds, near, far, reports };
  }
  /** Nur die Anruf-Logik fortschreiben; Positionen der stehenden Figuren bleiben. */
  const run = (peds: PedestrianManager, secs: number) => { for (let t = 0; t < secs; t += 0.1) peds.update(0.1, PX, PZ, []); };

  it('nahe Passanten heben die Hände, ein entfernter ruft nach CALL_TIME die Polizei', () => {
    const { peds, near, far, reports } = scene();
    expect(peds.witnessHoldup(PX, PZ)).toBe(far);
    expect(near.freezeT).toBe(ROB_FREEZE);
    expect(near.panic).toBeGreaterThan(0);
    expect(far.help?.mode).toBe('report');
    run(peds, CALL_TIME - 1);
    expect(reports).toHaveLength(0);
    run(peds, 1.5);
    expect(reports).toEqual([[PX, PZ]]);
    expect(far.help?.mode).toBe('witness'); // bleibt als Zeuge am Ort und wartet auf die Polizei
    expect(peds.witnessesAt(PX, PZ)).toContain(far);
  });

  it('Alarm am Tatort stört den Anruf nicht, eine Gefahr beim Zeugen bricht ihn ab', () => {
    const { peds, far, reports } = scene();
    peds.witnessHoldup(PX, PZ);
    peds.alarm(PX, PZ, 35, 7);
    expect(far.help?.mode).toBe('report');
    peds.alarm(far.x + 5, far.z, 35, 7);
    expect(far.help).toBeUndefined();
    run(peds, CALL_TIME + 1);
    expect(reports).toHaveLength(0);
  });

  it('wer den Zeugen niederschlägt, verhindert den Anruf', () => {
    const { peds, far, reports } = scene();
    peds.witnessHoldup(PX, PZ);
    peds.damage(far, 12, 1, 0, { stun: 2, anger: 0 });
    run(peds, CALL_TIME + 4);
    expect(reports).toHaveLength(0);
  });

  it('ohne Passanten in Anrufweite ruft niemand', () => {
    const { peds, far } = scene();
    far.x = PX + 80;
    expect(peds.witnessHoldup(PX, PZ)).toBeNull();
  });
});

describe('Beamte sehen den Überfall', () => {
  it('ein Beamter in Sichtweite zählt, ohne freie Sicht oder zu weit weg nicht', () => {
    const police = new PoliceManager(new THREE.Scene(), []);
    expect(police.spots(0, 0)).toBe(false);
    police.officers.push({ x: 20, z: 0 } as Officer);
    expect(police.spots(0, 0)).toBe(true);
    expect(police.spots(-30, 0)).toBe(false);
    police.copLos = () => false;
    expect(police.spots(0, 0)).toBe(false);
  });
});

describe('Passanten im Umland', () => {
  it('entstehen nicht in der Wüste (auch nicht für ein Bild)', () => {
    const restore = seedRandom(3);
    const peds = new PedestrianManager(new THREE.Scene(), 8);
    let most = 0;
    for (let t = 0; t < 3; t += 0.05) { peds.update(0.05, 2845, 613, []); most = Math.max(most, peds.peds.length); }
    restore();
    expect(most).toBe(0);
  });
});
