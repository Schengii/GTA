import { describe, expect, it } from 'vitest';
import { createFootActions, BUS_FARE, type FootActionsEnv } from './footActions';

/** Minimale Umgebung: Spieler an (0,0), Bus in Reichweite, B gedrückt. */
function makeEnv(money: number) {
  const log: string[] = [];
  const hint = { textContent: '' as string | null };
  const bus = { spec: { name: 'Bus' }, x: 0, z: 0 };
  const stats = { money, earn: (n: number) => { stats.money += n; } };
  const env = {
    city: { shopNear: () => null, atmNear: () => null, stallNear: () => null },
    player: () => ({ position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 }, visible: true }),
    vehicles: [], stats, wanted: {}, police: { cuffable: () => null }, pedestrians: { peds: [] }, loadout: { current: 'pistol' },
    progress: { muggings: 0, playSeconds: 0 }, keys: new Set<string>(), pressed: new Set<string>(['KeyB']), hintEl: hint, mouse: { dragging: true },
    sfx: { unlock() {} }, banner: (t: string) => log.push(t), gainXp() {}, aiming: () => false, gunDown: () => false, driving: () => null, interior: () => null,
    home: () => ({ properties: [] }), trainList: [], findTrainCar: () => null, trams: () => null, ringPrompt: () => null,
    nearestVehicle: () => null, nearestAircraft: () => null, nearestBus: () => bus, boardTargets: () => ({ closeD: 0 }),
    farHint: () => ({ text: '', t: 0 }), setFarHint() {}, setRiding: (r: unknown) => log.push(r === bus ? 'riding' : '?'), setFlying() {}, boardVehicle() {},
    startCine() {}, enterShop() {}, doorFor: () => 'open', burglary: () => null, shopMenu: () => null, openMenu() {}, resetMenu() {}, saveGame() {},
    vans: () => null, stalls: () => null, bountyRun: () => null, streetRun: () => null, robbedShops: () => new Map(),
  } as unknown as FootActionsEnv;
  return { env, log, hint, stats };
}

describe('footActions', () => {
  it('Bus: Hinweis mit Fahrpreis, B kauft den Fahrschein und steigt ein', () => {
    const { env, log, hint, stats } = makeEnv(10);
    createFootActions(env).update();
    expect(hint.textContent).toContain('im Bus mitfahren');
    expect(stats.money).toBe(10 - BUS_FARE);
    expect(log).toEqual([`FAHRSCHEIN -${BUS_FARE} €`, 'riding']);
  });
  it('Bus: zu wenig Geld, keine Fahrt', () => {
    const { env, log, stats } = makeEnv(1);
    createFootActions(env).update();
    expect(stats.money).toBe(1);
    expect(log).toEqual([`FAHRSCHEIN ${BUS_FARE} € – ZU WENIG GELD`]);
  });
});
