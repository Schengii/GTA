import { beforeAll, describe, expect, it } from 'vitest';
import { nachAbzug, verstoss } from '../gameplay/bussgeld';
import { ANHAENGER, FEST, MOBIL, type Messstelle, WAGEN, festeStellen, mobilePlaetze, mobileStellen, steht, ueberLinie } from './blitzerplan';
import { setBonnBase } from './region';
import { bonnDatei } from './testdaten';
import { BonnTown } from './town';
import { TrafficNet } from './trafficNet';

let net: TrafficNet, fest: Messstelle[];
beforeAll(() => { setBonnBase(bonnDatei('basis')); const town = new BonnTown(bonnDatei('karte')); net = new TrafficNet(town.drive, town.crossings); fest = festeStellen(net); });

describe('Bußgeld', () => {
  it('zieht die Toleranz ab und nimmt den Satz aus der Tabelle', () => {
    expect(nachAbzug(53)).toBe(50); expect(verstoss(53, 50, true)).toBeNull(); expect(verstoss(54, 50, true)).toEqual({ kmh: 51, zuviel: 1, betrag: 30 }); expect(verstoss(74, 50, true)).toMatchObject({ zuviel: 21, betrag: 115 }); expect(verstoss(74, 50, false)).toMatchObject({ betrag: 100 }); expect(verstoss(200, 50, true)).toMatchObject({ zuviel: 144, betrag: 800 });
  });
});
describe('Bonner Messstellen', () => {
  it('jede feste Anlage der Stadt findet ihre Straße und Richtung', () => {
    expect(fest.length).toBe(FEST.length); for (const [i, m] of fest.entries()) { expect(m.name).toBe(FEST[i][0]); expect(m.tx * FEST[i][4] + m.tz * FEST[i][5], m.name).toBeGreaterThan(0.7); expect(m.erlaubt).toBeGreaterThanOrEqual(50); expect(m.innerorts).toBe(true); }
  });
  it('drei Messwagen und fünf Anhänger, jeden Tag woanders und weit auseinander', () => {
    const p = mobilePlaetze(net), da = new Set(p.map((q) => q.name)); expect(MOBIL.filter((n) => !da.has(n)), 'Straßen ohne Platz').toEqual([]);
    const a = mobileStellen(net, p, 1), b = mobileStellen(net, p, 2); expect(a.filter((q) => q.art === 'wagen').length).toBe(WAGEN); expect(a.filter((q) => q.art === 'anhaenger').length).toBe(ANHAENGER); expect(mobileStellen(net, p, 1)).toEqual(a); expect(a.map((q) => q.lane)).not.toEqual(b.map((q) => q.lane));
    expect(steht('wagen', 22)).toBe(false); expect(steht('wagen', 12)).toBe(true); expect(steht('anhaenger', 22)).toBe(true);
  });
  it('gemessen wird genau einmal und nur in Fahrtrichtung', () => {
    const m = fest[4], zaehl = (f: number) => { let n = 0; for (let k = -40; k < 40; k++) { const s = (k + 0.5) * 0.7 * f; if (ueberLinie(m, m.x + m.tx * s, m.z + m.tz * s, m.tx * 14 * f, m.tz * 14 * f, 0.05)) n++; } return n; }; expect(zaehl(1)).toBe(1); expect(zaehl(-1)).toBe(0);
  });
});
