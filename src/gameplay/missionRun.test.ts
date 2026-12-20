import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createMissionRun, type MissionRunEnv } from './missionRun';
import { MissionManager } from './missions';
import { TaxiJob } from './taxi';
import type { JobContact } from './phone';

function setup(over: Partial<MissionRunEnv> = {}) {
  const missions = new MissionManager(() => 0.5);
  const banners: string[] = [];
  const earned: number[] = [];
  const state = { sms: null as JobContact | null, duty: true, xp: 0 };
  const marker = new THREE.Mesh(new THREE.CircleGeometry(1), new THREE.MeshBasicMaterial());
  const env: MissionRunEnv = {
    missions,
    race: { active: false, countdown: 0, rivals: [], start: vi.fn(), update: () => [], finish: () => 0, end: vi.fn(), place: () => 1, reward: (r) => r },
    city: {}, taxiJob: new TaxiJob(),
    taxiPassenger: { startExit: vi.fn(), startBoard: vi.fn(), update: vi.fn() },
    passenger: { group: new THREE.Group(), animate: vi.fn() },
    marker, taxiMarker: new THREE.Group(), mapTargets: [], wanted: { atLeast: vi.fn() }, police: { report: vi.fn() },
    stats: { money: 100, earn: (n: number) => { earned.push(n); } },
    progress: { racesWon: 0 }, missionEl: { textContent: '' }, storyEl: { textContent: '' }, groundHeight: () => 0,
    driving: () => null, interior: () => false, questBusy: () => false, smsJob: () => state.sms, setSmsJob: (j) => { state.sms = j; },
    taxiDuty: () => state.duty, setTaxiDuty: (on) => { state.duty = on; }, ownsOffice: () => false,
    gainXp: (n) => { state.xp += n; }, banner: (t) => banners.push(t), ...over,
  };
  const run = createMissionRun(env);
  const begin = (reward: number, timeLimit = 100) => {
    missions.phase = 'active';
    missions.def = { title: 'Test', steps: [{ x: 10, z: 0, radius: 4, needVehicle: false, label: 'Ziel' }], timeLimit, reward };
    missions.step = 0; missions.timeLeft = timeLimit;
  };
  return { env, run, missions, banners, earned, state, begin };
}

describe('Aufträge', () => {
  it('Abschluss zahlt Prämie mit SMS-Bonus und gibt Erfahrung', () => {
    const t = setup();
    t.begin(1000);
    t.state.sms = { bonus: 1.5 } as JobContact;
    t.run.updateMissions(0.1, 10, 0);
    expect(t.earned).toEqual([1500]);
    expect(t.state.xp).toBeGreaterThan(0);
    expect(t.state.sms).toBeNull();
    expect(t.banners[0]).toMatch(/MISSION ERFOLGREICH/);
  });

  it('Zeit abgelaufen: Vertragsstrafe 5 %, höchstens das Geld', () => {
    const t = setup();
    t.begin(1000, 1);
    t.run.updateMissions(2, 100, 100);
    expect(t.earned).toEqual([-50]);
    expect(t.banners[0]).toMatch(/ZEIT ABGELAUFEN/);
    const poor = setup({ stats: { money: 20, earn: () => {} } });
    poor.begin(1000, 1);
    poor.run.updateMissions(2, 100, 100);
    expect(poor.banners[0]).toMatch(/ZEIT ABGELAUFEN/);
  });

  it('Angebotsmarker folgt dem Ziel, bei Story-Auftrag ausgeblendet', () => {
    const t = setup();
    t.missions.offer = { x: 30, z: 40 };
    t.run.updateMissions(0.1, 0, 0);
    expect(t.env.marker.visible).toBe(true);
    expect(t.env.marker.position.x).toBe(30);
    expect(t.env.mapTargets.length).toBe(1);
    const busy = setup({ questBusy: () => true });
    busy.missions.offer = { x: 30, z: 40 };
    busy.run.updateMissions(0.1, 0, 0);
    expect(busy.env.marker.visible).toBe(false);
  });
});

describe('Taxi', () => {
  it('ohne Taxi wird der Dienst beendet', () => {
    const t = setup();
    t.run.updateTaxi(0.1, 0, 0);
    expect(t.state.duty).toBe(false);
    expect(t.env.taxiMarker.visible).toBe(false);
  });
});
