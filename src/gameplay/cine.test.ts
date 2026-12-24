import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createCine } from './cine';
import type { Vehicle } from '../vehicles/vehicle';

function setup(health = 100) {
  const player = new THREE.Object3D();
  const log: string[] = [];
  const human = { animate: vi.fn(), crouch: vi.fn(), handsUp: vi.fn(), kneel: vi.fn(), fall: vi.fn() };
  const fade = { style: { opacity: '0' } }, blink = { style: { opacity: '0' } }, hint = { textContent: 'x' as string | null };
  const keys = new Set(['KeyW']);
  const state = { health, drag: true }, skip = { on: false };
  const cine = createCine({
    scene: new THREE.Group(), shopAt: () => undefined, groundHeight: () => 0, player, human: () => human, health: () => state.health,
    interior: () => false, fade, blink, hint, keys, stopDrag: () => { state.drag = false; }, door: (o) => log.push(o ? 'auf' : 'zu'), skip: () => skip.on,
  });
  return { cine, player, human, fade, blink, hint, keys, state, log, skip };
}
const car = () => ({ setDoor: vi.fn() }) as unknown as Vehicle & { setDoor: ReturnType<typeof vi.fn> };

describe('Zwischenanimationen', () => {
  it('Start sperrt zweiten Start, leert Tasten und Hinweis, Ende ruft done', () => {
    const s = setup();
    const done = vi.fn();
    s.cine.start({ kind: 'fade', done });
    s.cine.start({ kind: 'fade', done: vi.fn() });
    expect(s.cine.current?.kind).toBe('fade');
    expect(s.keys.size).toBe(0);
    expect(s.state.drag).toBe(false);
    expect(s.log).toEqual(['zu']);
    s.cine.update(0.2);
    expect(s.hint.textContent).toBe('');
    s.cine.update(0.1); // über 35 % der Dauer: schwarz
    expect(s.fade.style.opacity).toBe('1');
    s.cine.update(0.5);
    expect(done).toHaveBeenCalledOnce();
    expect(s.cine.current).toBeNull();
    expect(s.fade.style.opacity).toBe('0');
  });

  it('Einsteigen: Tür geht auf, nach dem Ende fällt sie zu', () => {
    const s = setup();
    const v = car();
    s.cine.start({ kind: 'car', veh: v, tx: 2, tz: 0, done: () => {} });
    s.cine.update(0.3);
    expect(v.setDoor).toHaveBeenCalled();
    s.cine.update(1);
    expect(s.cine.current).toBeNull();
    v.setDoor.mockClear();
    s.cine.updateDoors(0.1);
    expect(v.setDoor).toHaveBeenCalledWith(expect.closeTo(0.6, 5));
    s.cine.updateDoors(1);
    expect(v.setDoor).toHaveBeenLastCalledWith(0);
  });

  it('Festnahme: Hände hoch, Blinken, am Ende zurückgesetzt', () => {
    const s = setup();
    s.cine.start({ kind: 'bust', done: () => {} });
    s.cine.update(0.9);
    expect(s.human.kneel).toHaveBeenCalled();
    expect(Number(s.blink.style.opacity)).toBeGreaterThan(0);
    s.cine.update(1.9);
    expect(Number(s.fade.style.opacity)).toBeGreaterThan(0); // Handschellen, dann Abblenden zur Zelle
    s.cine.update(1.5);
    expect(s.blink.style.opacity).toBe('0');
    expect(s.human.handsUp).toHaveBeenLastCalledWith(0);
    expect(s.fade.style.opacity).toBe('1'); // bleibt schwarz, bis die Zelle aufblendet
  });

  it('Szene mit eigener Kamera: läuft bis zum Ende, lässt sich überspringen, räumt auch beim Abbruch auf', () => {
    const s = setup();
    const make = () => ({ shot: null, update: vi.fn((_dt: number, skip: boolean) => skip), end: vi.fn() });
    const done = vi.fn(), a = make(), b = make();
    s.cine.start({ kind: 'jailIn', scene: a, done });
    s.cine.update(0.1); // Überspringen gilt erst nach einem Moment, damit ein gehaltener Tastendruck nicht durchrutscht
    expect(a.update).toHaveBeenLastCalledWith(0.1, false);
    s.skip.on = true;
    s.cine.update(0.1);
    expect(s.cine.current).not.toBeNull();
    s.cine.update(0.4);
    expect(a.end).toHaveBeenCalledOnce();
    expect(done).toHaveBeenCalledOnce();
    expect(s.cine.current).toBeNull();
    s.cine.start({ kind: 'release', scene: b, done });
    s.cine.cancel();
    expect(b.end).toHaveBeenCalledOnce();
    expect(done).toHaveBeenCalledOnce();
  });

  it('Tod bricht alles außer dem Sturz ab, Abbruch setzt zurück', () => {
    const s = setup(0);
    const done = vi.fn();
    s.cine.start({ kind: 'door', done });
    s.cine.update(0.1);
    expect(s.cine.current).toBeNull();
    expect(done).not.toHaveBeenCalled();
    s.cine.start({ kind: 'wake', done });
    s.state.health = 100;
    s.cine.cancel();
    expect(s.cine.current).toBeNull();
    expect(s.human.fall).toHaveBeenLastCalledWith(0);
    expect(s.fade.style.opacity).toBe('0');
  });
});
