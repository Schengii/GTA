import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createHuman, type Human } from '../npc/human';
import { clampToRoom, pushOutOfBoxes, roomOf } from '../world/interiorLayout';
import '../world/interiorPlan'; // trägt die Möbel ein
import { CELL_VIEW, MY_CELL, SAW_SPOT, WING_EDGE } from '../world/prisonLayout';
import { buildPrison } from '../world/prisonRoom';
import { createCustody, type CustodyEnv } from './custody';
import type { CineScene } from './cine';
import type { Vehicle } from '../vehicles/vehicle';

function fakeCanvas() {
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  return { width: 0, height: 0, getContext: () => ctx, style: {} };
}
const op = () => ({ style: { opacity: '0' } });

function setup(car: Vehicle | null = null) {
  const scene = new THREE.Group(), room = new THREE.Group(), rig = buildPrison(room), log: string[] = [];
  let human: Human = createHuman({ shirt: 1, pants: 2, skin: 3 });
  scene.add(human.group);
  const state = { gate: null as number | null, outfit: 'own', left: 0 };
  const env: CustodyEnv = {
    scene, human: () => human, ground: () => 0.25, clear: () => 1, officer: () => null, car: () => car, prison: () => ({ rig, group: room, cx: 100, cz: 50 }),
    dress: (w) => { if (w === state.outfit) return; state.outfit = w; const old = human; human = createHuman({ shirt: 1, pants: 2, skin: 3 }); human.group.position.copy(old.group.position); scene.remove(old.group); scene.add(human.group); },
    gate: (k) => { state.gate = k; }, gateAt: { x: 100, z: 66 }, leave: () => { state.left++; },
    fade: op(), blink: op(), flash: op(), sfx: { crash: () => {}, unlock: () => {}, door: () => {}, shutter: () => log.push('foto') }, sparks: () => {}, banner: () => {},
  };
  return { env, scene, rig, state, log, custody: createCustody(env), me: () => human.group.position };
}
/** Spielt eine Szene durch; liefert die Dauer und prüft in jedem Bild eine gültige Kamera. */
function play(s: CineScene, each?: () => void) {
  let t = 0;
  while (!s.update(0.05, false)) { t += 0.05; for (const v of Object.values(s.shot!)) expect(Number.isFinite(v)).toBe(true); each?.(); if (t > 40) throw new Error('Szene endet nicht'); }
  s.end();
  return t;
}

describe('Festnahme und Haft', () => {
  beforeAll(() => { vi.stubGlobal('document', { createElement: () => fakeCanvas() }); });
  afterAll(() => { vi.unstubAllGlobals(); });

  it('Festnahme zu Fuß: Beamter legt Handschellen an, danach ist die Szene leer', () => {
    const s = setup(), t = play(s.custody.arrest(0));
    expect(t).toBeGreaterThan(5); expect(t).toBeLessThan(12);
    expect(s.scene.children.length).toBe(1); // nur noch die Spielfigur
    expect(s.env.blink.style.opacity).toBe('0');
    expect(Number(s.env.fade.style.opacity)).toBeCloseTo(1); // bleibt schwarz für den Verhaftungsbildschirm
  });

  it('mit Streifenwagen in der Nähe: einsteigen, die Tür fällt zu, der Wagen bleibt stehen', () => {
    const door: number[] = [], car = { x: 6, z: 4, heading: 0.4, vx: 1, vz: 0, setDoor: (k: number) => door.push(k), doorPoint: () => ({ x: 4.6, z: 4 }) } as unknown as Vehicle;
    const s = setup(car);
    play(s.custody.arrest(0), () => { expect(car.x).toBe(6); });
    expect(Math.max(...door)).toBe(1);
    expect(door.at(-1)).toBe(0);
    expect(s.env.human().group.visible).toBe(true);
  });

  it('Einlieferung: zwei Fotos, Anstaltskleidung, endet in der eigenen Zelle; Überspringen führt an denselben Platz', () => {
    for (const skip of [false, true]) {
      const s = setup(), scene = s.custody.intake()!;
      if (skip) { scene.update(0.05, false); expect(scene.update(0.05, true)).toBe(true); scene.end(); } else { play(scene); expect(s.log).toEqual(['foto', 'foto']); }
      expect(s.state.outfit).toBe('inmate');
      const lx = s.me().x - 100, lz = s.me().z - 50;
      expect(Math.abs(lx - MY_CELL.x)).toBeLessThan(1.6);
      expect(lz).toBeGreaterThan(CELL_VIEW.z0); expect(lz).toBeLessThan(-2.6);
      expect(pushOutOfBoxes(s.me().x, s.me().z, 100, 50, 'prison')).toEqual({ x: s.me().x, z: s.me().z }); // steht frei
      expect(s.scene.children.length).toBe(1);
      expect(s.env.fade.style.opacity).toBe('0'); expect(s.env.flash.style.opacity).toBe('0');
    }
  });

  it('Entlassung: verlässt das Gebäude genau einmal, das Tor geht auf und regelt sich danach wieder selbst', () => {
    for (const skip of [false, true]) {
      const s = setup();
      s.custody.lockUp();
      const scene = s.custody.release()!, gates: number[] = [];
      if (skip) { scene.update(0.05, false); scene.update(0.05, true); scene.end(); } else play(scene, () => { if (s.state.gate !== null) gates.push(s.state.gate); });
      expect(s.state).toEqual({ gate: null, outfit: 'own', left: 1 });
      if (!skip) expect(Math.max(...gates)).toBe(1);
      expect(s.me().z).toBeCloseTo(67.9); // draußen vor dem Tor
      expect(s.scene.children.length).toBe(1);
    }
  });

  it('Sägen: Figur tritt ans Gitter und hält die Säge, beim Loslassen ist die Hand leer', () => {
    const s = setup();
    s.custody.lockUp();
    for (let k = 0; k < 40; k++) { s.env.human().animate(0, 0.05); s.custody.sawing(true, 0.05); }
    expect(s.me().x - 100).toBeCloseTo(SAW_SPOT.x, 1);
    const hand = s.env.human().group.getObjectByName('hand')!;
    expect(hand.children.length).toBe(1);
    s.custody.sawing(false, 0.05);
    expect(hand.children.length).toBe(0);
  });

  it('aus der Zelle kommt man nicht heraus, Besucher nicht in den Trakt', () => {
    const walk = (x: number, z: number, dx: number, dz: number) => { for (let k = 0; k < 200; k++) { const c = clampToRoom(x + dx * 0.1, z + dz * 0.1, 0, 0, 0.6, roomOf('prison')), p = pushOutOfBoxes(c.x, c.z, 0, 0, 'prison'); x = p.x; z = p.z; } return { x, z }; };
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0.7, 0.7], [-0.7, 0.7]]) { const p = walk(MY_CELL.x + 0.25, MY_CELL.z + 0.35, dx, dz); expect(Math.abs(p.x - MY_CELL.x)).toBeLessThan(1.8); expect(p.z).toBeLessThan(-2.5); }
    expect(walk(-5, 0.6, -1, 0).x).toBeGreaterThan(WING_EDGE);
  });
});
