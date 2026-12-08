import { describe, expect, it } from 'vitest';
import { MOUSE_SPEED, createMouse, type MouseEnv } from './mouse';
import { MOUSE_LOOK_HOLD } from '../render/cameraRig';

/** Mausereignis ohne DOM: Node kennt Event, aber kein MouseEvent. */
function ev(type: string, props: Record<string, unknown> = {}) {
  const e = new Event(type, { cancelable: true });
  return Object.assign(e, props);
}

function setup(over: Partial<MouseEnv> = {}) {
  const target = new EventTarget(), lockTarget = new EventTarget();
  const st = { locked: false, playing: true, lockRequests: 0, lost: 0, look: [0, 0] };
  const m = createMouse({
    target, lockTarget,
    locked: () => st.locked, requestLock: () => { st.lockRequests++; }, playing: () => st.playing,
    look: (dx, dy) => { st.look[0] += dx; st.look[1] += dy; }, sensitivity: () => 1, invertY: () => false,
    onLockLost: () => { st.lost++; }, isUi: () => false, now: () => 1234, ...over,
  });
  return { m, st, target, lockTarget };
}

describe('Maus', () => {
  it('erster Klick ohne Sperre fängt nur den Zeiger und schießt nicht', () => {
    const { m, st, target } = setup();
    target.dispatchEvent(ev('mousedown', { button: 0 }));
    expect(st.lockRequests).toBe(1);
    expect(m.fire).toBe(false);
    expect(m.dragging).toBe(true);
  });
  it('mit Sperre: links schießt (einmal gedrückt), rechts zielt, Loslassen beendet', () => {
    const { m, st, target } = setup();
    st.locked = true;
    target.dispatchEvent(ev('mousedown', { button: 0 }));
    target.dispatchEvent(ev('mousedown', { button: 2 }));
    expect([m.fire, m.firePressed, m.aim]).toEqual([true, true, true]);
    target.dispatchEvent(ev('mouseup', { button: 0 }));
    target.dispatchEvent(ev('mouseup', { button: 2 }));
    expect([m.fire, m.aim]).toEqual([false, false]);
  });
  it('Klicks auf die Oberfläche und außerhalb des Spiels zählen nicht', () => {
    const ui = setup({ isUi: () => true });
    ui.st.locked = true;
    ui.target.dispatchEvent(ev('mousedown', { button: 0 }));
    expect(ui.m.fire).toBe(false);
    const menu = setup();
    menu.st.playing = false; menu.st.locked = true;
    menu.target.dispatchEvent(ev('mousedown', { button: 0 }));
    expect(menu.m.fire).toBe(false);
  });
  it('Bewegung dreht die Kamera nur mit Sperre oder beim Ziehen, mit Y-Umkehr', () => {
    const { m, st, target } = setup();
    target.dispatchEvent(ev('mousemove', { movementX: 10, movementY: 4 }));
    expect(st.look).toEqual([0, 0]);
    st.locked = true;
    target.dispatchEvent(ev('mousemove', { movementX: 10, movementY: 4 }));
    expect(st.look[0]).toBeCloseTo(-10 * MOUSE_SPEED);
    expect(st.look[1]).toBeCloseTo(4 * MOUSE_SPEED);
    expect(m.lookT).toBe(MOUSE_LOOK_HOLD);
    m.tick(MOUSE_LOOK_HOLD + 1);
    expect(m.lookT).toBe(0);
    const inv = setup({ invertY: () => true });
    inv.st.locked = true;
    inv.target.dispatchEvent(ev('mousemove', { movementX: 0, movementY: 4 }));
    expect(inv.st.look[1]).toBeCloseTo(-4 * MOUSE_SPEED);
  });
  it('Freigabe der Sperre im Spiel löst alles und meldet sich mit Zeitstempel', () => {
    const { m, st, target, lockTarget } = setup();
    st.locked = true;
    target.dispatchEvent(ev('mousedown', { button: 0 }));
    st.locked = false;
    lockTarget.dispatchEvent(ev('pointerlockchange'));
    expect([m.fire, m.firePressed, st.lost, m.lockLostAt]).toEqual([false, false, 1, 1234]);
  });
  it('Fokusverlust lässt alle Tasten los; Kontextmenü wird im Spiel unterdrückt', () => {
    const { m, st, target } = setup();
    st.locked = true;
    target.dispatchEvent(ev('mousedown', { button: 2 }));
    target.dispatchEvent(ev('blur'));
    expect(m.aim).toBe(false);
    const c = ev('contextmenu');
    target.dispatchEvent(c);
    expect(c.defaultPrevented).toBe(true);
  });
});
