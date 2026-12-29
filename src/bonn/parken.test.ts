import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { HOECHSTENS, JE_STUNDE, TAGESSATZ, parkgebuehr, parseScheine } from '../gameplay/parkschein';
import type { OwnedVehicle } from '../gameplay/shops';
import { VEHICLE_SPECS, Vehicle } from '../vehicles/vehicle';
import daten from './garagen.json';
import { type Anlage, type Plan, ebene, plane, welt } from './garagenplan';
import { Parken, platzUnter } from './parken';

const plaene = (daten.hallen as Anlage[]).map(plane), halle = plaene.find((p) => p.n > 1)!, andere = plaene.find((p) => p !== halle)!;
function welt0() {
  const vehicles: Vehicle[] = [], owned: { key: OwnedVehicle; v: Vehicle }[] = [], zeilen: string[] = [], gesperrt: string[] = [], u = { da: halle as Plan | null, faehrt: null as Vehicle | null, t: 100, geld: 1000 };
  const p = new Parken({ scene: new Scene(), vehicles, owned, garagen: () => u, driving: () => u.faehrt, jetzt: () => u.t, geld: () => u.geld, zahle: (n) => { u.geld -= n; }, banner: (t) => zeilen.push(t), sperre: (id) => gesperrt.push(id) });
  const stelle = (v: Vehicle, q = halle.plaetze[3]) => { const [x, z] = welt(halle, q.u + 0.3, q.w + 0.2); v.x = x; v.z = z; v.group.position.y = ebene(halle, q.k); };
  return { p, u, vehicles, owned, zeilen, gesperrt, stelle };
}

describe('Bonn: Parkscheine', () => {
  it('rechnet je angefangene Stunde ab, mit Tagessatz und Obergrenze', () => {
    expect(parkgebuehr(0)).toBe(JE_STUNDE); expect(parkgebuehr(26)).toBe(2 * JE_STUNDE); expect(parkgebuehr(599)).toBe(TAGESSATZ); expect(parkgebuehr(610)).toBe(TAGESSATZ + JE_STUNDE); expect(parkgebuehr(1e6)).toBe(HOECHSTENS);
  });
  it('jeder Stellplatz wird unter einem Wagen in seiner Mitte erkannt, die Fahrgasse nicht', () => {
    for (const p of plaene) { for (const q of p.plaetze) { const [x, z] = welt(p, q.u, q.w); expect(platzUnter(p, x, z, ebene(p, q.k) + 0.1)).toMatchObject({ k: q.k, nr: q.nr }); } const [a, b, c, d] = p.gassen[0], [x, z] = welt(p, (a + c) / 2, (b + d) / 2); expect(platzUnter(p, x, z, ebene(p, 0))).toBeNull(); }
  });
  it('Wagen bleibt stehen, auch wenn die Halle zwischendurch abgebaut wird, und zahlt bei der Ausfahrt', () => {
    const { p, u, vehicles, owned, zeilen, gesperrt, stelle } = welt0(), v = new Vehicle({ ...VEHICLE_SPECS.sport, color: 0x123456 }, 0, 0, 0); vehicles.push(v); owned.push({ key: 'sport', v }); stelle(v); u.faehrt = v; p.update(); u.faehrt = null; p.update();
    expect(p.scheine).toHaveLength(1); expect(zeilen[0]).toContain('PARKSCHEIN'); expect(v.disposable).toBe(false); expect(gesperrt).toHaveLength(1); expect(p.haelt(v)).toBe(true);
    u.da = null; p.update(); expect(vehicles).toHaveLength(0); expect(owned).toHaveLength(0); expect(p.scheine).toHaveLength(1);
    u.da = halle; u.t = 160; p.update(); expect(vehicles).toHaveLength(1); const w = vehicles[0]; expect(w.paint).toBe(0x123456); expect(owned[0]).toMatchObject({ key: 'sport', v: w }); expect(Math.hypot(w.x - v.x, w.z - v.z)).toBeLessThan(1);
    w.group.position.y = ebene(halle, halle.plaetze[3].k); // Boden der Halle kennt nur das laufende Spiel
    u.faehrt = w; p.update(); expect(p.scheine).toHaveLength(1); expect(p.sichern()).toHaveLength(0); w.x += 300; p.update(); expect(p.scheine).toHaveLength(0); expect(u.geld).toBe(1000 - 3 * JE_STUNDE); expect(owned).toHaveLength(1);
  });
  it('ein Spielstand stellt den Wagen in der richtigen Halle wieder auf, Unsinn fällt weg', () => {
    const a = welt0(), v = new Vehicle(VEHICLE_SPECS.hatch, 0, 0, 0); a.vehicles.push(v); a.stelle(v); a.u.faehrt = v; a.p.update(); a.u.faehrt = null; a.p.update(); const roh = JSON.parse(JSON.stringify(a.p.sichern())), l = parseScheine([...roh, ...roh, { halle: 'x' }, null, { ...roh[0], nr: 1, wagen: 'constructor' }], 500); expect(l).toHaveLength(1);
    const b = welt0(); b.p.scheine = l; b.u.da = andere; b.p.update(); expect(b.vehicles).toHaveLength(0); b.u.da = halle; b.p.update(); expect(b.vehicles).toHaveLength(1); expect(b.vehicles[0].spec.name).toBe('Kleinwagen'); expect(b.owned).toHaveLength(0); b.vehicles[0].wrecked = true; b.p.update(); expect(b.p.scheine).toHaveLength(0);
  });
});
