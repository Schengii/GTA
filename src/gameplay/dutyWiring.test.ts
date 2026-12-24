import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createDutyRunner, type DutyEnv } from './dutyWiring';
import { Vehicle, VEHICLE_SPECS } from '../vehicles/vehicle';
import { POLICE_SPEC } from '../npc/police';
import { TOW_SPEC } from '../traffic/rescue';
import { outfitTow } from '../traffic/towGear';
import { ChunkManager } from '../world/chunkManager';
import type { MapDot } from '../ui/minimap';

afterEach(() => vi.restoreAllMocks());

/** Ein Dienstwagen auf freiem Gelände, Stadt rund um den Ursprung; Zufall fest. */
function setup(specKey: keyof typeof VEHICLE_SPECS | 'police', over: Partial<Record<string, unknown>> = {}) {
  vi.spyOn(Math, 'random').mockReturnValue(0.37);
  const scene = new THREE.Scene();
  const car = new Vehicle(specKey === 'police' ? POLICE_SPEC : specKey === 'pickup' ? TOW_SPEC : VEHICLE_SPECS[specKey], 0, 0, 0);
  if (over.tech) outfitTow(car);
  scene.add(car.group);
  const log = { banner: [] as string[], pay: [] as number[], blocked: false, stars: 0 };
  const missionEl = { textContent: '' } as unknown as HTMLElement;
  const targets: MapDot[] = [];
  const city = new ChunkManager(scene);
  city.update(0, 0, 3);
  const env = {
    scene, vehicles: [car], city, marker: new THREE.Group(), mapTargets: targets, missionEl,
    driving: () => car, blocked: () => log.blocked, stars: () => log.stars,
    banner: (t: string) => log.banner.push(t), pay: (n: number) => log.pay.push(n),
    ...over,
  } as unknown as DutyEnv;
  const run = createDutyRunner(env);
  run.on = true;
  /** Setzt die Zeit in großen Schritten fort, bis `cond` gilt (höchstens `max` Schritte). */
  const until = (cond: () => boolean, dt = 0.5, max = 200) => { for (let i = 0; i < max && !cond(); i++) { targets.length = 0; run.update(dt, car.x, car.z); } return cond(); };
  const goTo = (t: { x: number; z: number }) => { car.x = t.x; car.z = t.z; car.vx = 0; car.vz = 0; };
  return { run, car, scene, log, missionEl, targets, env, until, goTo, city };
}
const said = (log: { banner: string[] }, re: RegExp) => log.banner.some((b) => re.test(b));

describe('Schicht beginnen und beenden', () => {
  it('ohne Dienstwagen passiert nichts', () => {
    const t = setup('sedan');
    for (let i = 0; i < 20; i++) t.run.update(0.5, 0, 0);
    expect(t.log.banner).toEqual([]);
    expect(t.run.duty.busy).toBe(false);
  });
  it('Dienst aus (on = false): kein Einsatz, auch im Dienstwagen', () => {
    const t = setup('ambulance');
    t.run.on = false;
    for (let i = 0; i < 20; i++) t.run.update(0.5, 0, 0);
    expect(t.run.duty.busy).toBe(false);
  });
  it('Story, Innenraum oder Auftrag sperren den Dienst (blocked)', () => {
    const t = setup('ambulance'); t.log.blocked = true;
    for (let i = 0; i < 20; i++) t.run.update(0.5, 0, 0);
    expect(t.run.duty.busy).toBe(false);
  });
  it('Streife ruht bei eigener Fahndung', () => {
    const t = setup('police'); t.log.stars = 2;
    for (let i = 0; i < 20; i++) t.run.update(0.5, 0, 0);
    expect(t.run.duty.busy).toBe(false);
  });
});

describe('Rettungsdienst', () => {
  it('Verletzten abholen, ins Krankenhaus bringen, bezahlt werden, aufräumen', () => {
    const t = setup('ambulance');
    expect(t.until(() => t.run.duty.phase === 'goto')).toBe(true);
    expect(said(t.log, /VERLETZTE PERSON/)).toBe(true);
    const childrenAtOffer = t.scene.children.length;
    expect(childrenAtOffer).toBeGreaterThan(2); // Verletzter ist eingerichtet
    expect(t.run.duty.label).toBe('Verletzten abholen');
    t.goTo(t.run.duty.target);
    expect(t.until(() => t.run.duty.phase === 'work', 0.1)).toBe(true);
    expect(said(t.log, /STEHEN BLEIBEN|WIRD|ARRIV/i) || t.log.banner.length > 1).toBe(true);
    expect(t.until(() => t.run.duty.phase === 'deliver', 0.5)).toBe(true);
    expect(said(t.log, /KRANKENHAUS/)).toBe(true);
    expect(t.scene.children.length).toBeLessThan(childrenAtOffer); // Verletzter ist eingestiegen
    t.goTo(t.run.duty.target);
    expect(t.until(() => t.log.pay.length > 0, 0.5)).toBe(true);
    expect(t.log.pay[0]).toBeGreaterThan(0);
    expect(said(t.log, /ERLEDIGT · STUFE 1/)).toBe(true);
  });
  it('zu spät: Einsatz scheitert, Verletzter verschwindet, keine Bezahlung', () => {
    const t = setup('ambulance');
    t.until(() => t.run.duty.phase === 'goto');
    const n = t.scene.children.length;
    expect(t.until(() => t.run.duty.phase === 'wait', 10, 100)).toBe(true);
    expect(said(t.log, /GESCHEITERT: Zu spät/)).toBe(true);
    expect(t.log.pay).toEqual([]);
    expect(t.scene.children.length).toBeLessThan(n);
  });
  it('aussteigen bricht den Einsatz ab', () => {
    const t = setup('ambulance');
    t.until(() => t.run.duty.phase === 'goto');
    (t.env as unknown as { driving: () => null }).driving = () => null;
    t.run.update(0.1, 0, 0);
    expect(said(t.log, /ABGEBROCHEN/)).toBe(true);
    expect(t.run.duty.busy).toBe(false);
  });
  it('Anzeige: Name, Stufe, Entfernung und Restzeit; Kartenziel und Markierung', () => {
    const t = setup('ambulance');
    t.until(() => t.run.duty.phase === 'goto');
    t.run.update(0.1, 0, 0);
    expect(t.missionEl.textContent).toMatch(/^Rettungsdienst · Stufe 1: Verletzten abholen · \d+ m · \d+ s/);
    expect(t.targets.some((m) => m.label === 'Verletzten abholen')).toBe(true);
    expect(t.env.marker.visible).toBe(true);
  });
});

describe('Feuerwehr', () => {
  it('brennendes Wrack, Flammen werden beim Löschen kleiner, danach gehört es dem Einsatz nicht mehr', () => {
    const t = setup('firetruck');
    t.until(() => t.run.duty.phase === 'goto');
    const w = t.run.wreck()!;
    expect(w).toBeTruthy();
    expect(w.wrecked).toBe(true);
    expect(w.burn).toBe(900);
    expect(t.run.owns(w)).toBe(true);
    t.goTo(t.run.duty.target);
    t.until(() => t.run.duty.phase === 'work', 0.1);
    t.until(() => t.run.duty.progress > 0.5, 0.2);
    expect(w.burn).toBeLessThan(900);
    expect(w.burn).toBeLessThanOrEqual(5.5);
    t.until(() => t.log.pay.length > 0, 0.5);
    expect(w.burn).toBeLessThanOrEqual(6);
    expect(t.run.owns(w)).toBe(true); // als gelöscht gemerkt: der Rettungsdienst fasst es nicht an
    expect(t.log.pay.length).toBe(1);
  });
});

describe('Abschleppdienst und Müllabfuhr', () => {
  it('Abschleppwagen: Wrack am Straßenrand, nach dem Aufladen weg und Fahrt zum Schrottplatz', () => {
    const t = setup('flatbed');
    t.until(() => t.run.duty.phase === 'goto');
    const w = t.run.wreck()!;
    expect(w.wrecked).toBe(true);
    t.goTo(t.run.duty.target);
    t.until(() => t.run.duty.phase === 'work', 0.1);
    expect(t.until(() => t.run.duty.phase === 'deliver', 0.5)).toBe(true);
    expect(said(t.log, /SCHROTTPLATZ/)).toBe(true);
    expect(t.env.vehicles.includes(w)).toBe(false); // aus der Fahrzeugliste genommen
    expect(t.run.wreck()).toBeNull();
  });
  describe.each(['flatbed', 'tow'] as const)('mit Abschlepptechnik (%s)', (which) => {
    const offered = () => setup(which === 'tow' ? 'pickup' : 'flatbed', { tech: true });
    /** Wagen so hinstellen, dass das Wrack `d` m hinter (positiv) oder vor ihm liegt. */
    const place = (t: ReturnType<typeof setup>, w: Vehicle, d: number) => { t.car.heading = w.heading; t.goTo({ x: w.x + Math.sin(w.heading) * d, z: w.z + Math.cos(w.heading) * d }); t.car.sync(); };
    const step = (t: ReturnType<typeof setup>, n: number, cond: () => boolean = () => false) => { for (let i = 0; i < n && !cond(); i++) { t.targets.length = 0; t.car.sync(); t.run.update(0.05, t.car.x, t.car.z); } return cond(); };
    const far = which === 'tow' ? 6 : 8.8;

    it('lädt erst, wenn das Heck zum Wrack zeigt; danach fährt das Wrack mit und steht am Ende wieder für sich', () => {
      const t = offered();
      t.until(() => t.run.duty.phase === 'goto');
      const w = t.run.wreck()!;
      place(t, w, -far);
      step(t, 40);
      expect(t.run.duty.phase).toBe('goto');
      expect(t.missionEl.textContent).toMatch(/mit dem Heck zum Wrack/);
      place(t, w, far);
      expect(step(t, 5, () => t.run.duty.phase === 'work')).toBe(true);
      const left = t.run.duty.timeLeft;
      expect(step(t, 700, () => t.run.duty.phase === 'deliver')).toBe(true);
      expect(left).toBeGreaterThan(20);
      expect(w.group.parent === t.scene).toBe(which === 'tow');
      expect(t.env.vehicles.includes(w)).toBe(which === 'tow');
      expect(t.run.owns(w) || !t.env.vehicles.includes(w)).toBe(true);
      t.car.x += 6; step(t, 3);
      expect(Math.hypot((which === 'tow' ? w.x : t.car.x) - t.car.x, 0)).toBeLessThan(8); // rollt hinterher
      t.goTo(t.run.duty.target); t.car.sync();
      expect(step(t, 10, () => t.log.pay.length > 0)).toBe(true);
      step(t, 400);
      expect(w.towedBy).toBeNull();
      expect(w.group.parent === null || t.run.owns(w)).toBe(true);
    });
    it('Losfahren beim Aufladen: Wrack bleibt stehen, neu ansetzen', () => {
      const t = offered();
      t.until(() => t.run.duty.phase === 'goto');
      const w = t.run.wreck()!;
      place(t, w, far);
      step(t, 200);
      expect(t.run.duty.phase).toBe('work');
      expect(w.towedBy).toBe(t.car);
      t.car.vz = 9; step(t, 1);
      expect(said(t.log, /NEU ANSETZEN/)).toBe(true);
      expect(t.run.duty.phase).toBe('goto');
      expect(w.towedBy).toBeNull();
      expect(t.env.vehicles.includes(w)).toBe(true);
      expect(w.group.rotation.x).toBe(0);
    });
  });
  it('Müllwagen: Tonnen an der Haltestelle, nächste Haltestelle nach dem Leeren, am Ende Deponie', () => {
    const t = setup('garbage');
    t.until(() => t.run.duty.phase === 'goto');
    const first = t.run.duty.target;
    t.goTo(first);
    t.until(() => t.run.duty.phase === 'work', 0.1);
    t.until(() => said(t.log, /NÄCHSTE HALTESTELLE \(2\/3\)/), 0.5);
    expect(said(t.log, /NÄCHSTE HALTESTELLE \(2\/3\)/)).toBe(true);
    expect(t.run.duty.target).not.toEqual(first);
    for (let stop = 2; stop <= 3; stop++) {
      t.goTo(t.run.duty.target);
      t.until(() => t.run.duty.phase === 'work', 0.1);
      t.until(() => t.run.duty.phase === 'goto' || t.run.duty.phase === 'deliver', 0.5);
    }
    expect(said(t.log, /DEPONIE/)).toBe(true);
  });
});

describe('Streife', () => {
  it('Fluchtwagen steht bereit, gehört dem Einsatz und flieht vor dem Spieler', () => {
    const t = setup('police');
    expect(t.run.suspect()).toBeNull();
    t.until(() => t.run.duty.phase === 'goto' || t.run.duty.phase === 'work');
    const s = t.run.suspect()!;
    expect(s).toBeTruthy();
    expect(s.aiControlled).toBe(true);
    expect(t.run.owns(s)).toBe(true);
    expect(t.run.owns(t.car)).toBe(false);
    expect(said(t.log, /EINSATZ/)).toBe(true);
    const x0 = s.x, z0 = s.z;
    for (let i = 0; i < 60; i++) { t.run.update(0.1, s.x, s.z - 30); s.update(0.1, { throttle: 0, steer: 0, handbrake: false }, t.city); }
    expect(Math.hypot(s.x - x0, s.z - z0)).toBeGreaterThan(0.5);
  });
  it('Fluchtwagen kaputtgefahren: Einsatz geschafft, Wagen wird wieder normaler Verkehr', () => {
    const t = setup('police');
    t.until(() => !!t.run.suspect());
    const s = t.run.suspect()!;
    s.hp = 10;
    t.until(() => t.log.pay.length > 0, 0.5);
    expect(t.log.pay.length).toBe(1);
    expect(t.run.suspect()).toBeNull();
    expect(s.aiControlled).toBe(false);
    expect(s.disposable).toBe(true);
  });
});
