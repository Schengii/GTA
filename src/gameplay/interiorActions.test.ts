import { describe, expect, it } from 'vitest';
import { interiorStep, type InteriorView } from './interiorActions';
import { CLERK_Z, DOOR_Z, ROOM } from '../world/interiorLayout';
import { LIFT_Z } from './floors';

const idle = { active: false, phase: 'idle', progress: 0 };
const view = (o: Partial<InteriorView>): InteriorView => ({
  kind: 'kiosk', lz: CLERK_Z + 1, gunDown: false, policeAlarmed: false, emptyTill: false, holdup: idle, locked: false, pressedH: false, pressedE: false, ...o,
});

describe('Innenraum: Hinweis und Aktion', () => {
  it('am Tresen: E öffnet das Menü, nach einem Überfall weigert sich der Verkäufer (zu Hause nicht)', () => {
    expect(interiorStep(view({ pressedE: true })).action).toEqual({ type: 'menu' });
    expect(interiorStep(view({ pressedE: true, emptyTill: true })).action).toEqual({ type: 'refuse' });
    expect(interiorStep(view({ kind: 'home', pressedE: true, emptyTill: true })).action).toEqual({ type: 'menu' });
    expect(interiorStep(view({})).hint).not.toBe('');
  });

  it('Wohnhaus ohne Verkäufer: kein Menü am Tresen', () => {
    expect(interiorStep(view({ kind: 'house', pressedE: true })).action).toBeNull();
  });

  it('an der Tür: E geht hinaus, bei Bankalarm verriegelt', () => {
    expect(interiorStep(view({ lz: DOOR_Z, pressedE: true })).action).toEqual({ type: 'leave' });
    expect(interiorStep(view({ lz: DOOR_Z, pressedE: true, locked: true })).action).toEqual({ type: 'doorLocked' });
    expect(interiorStep(view({ lz: 0, pressedE: true })).action).toBeNull(); // mitten im Raum
  });

  it('Überfall: H mit gezogener Waffe am Tresen, nicht zu Hause, nicht im Krankenhaus, in der Bank schon', () => {
    expect(interiorStep(view({ gunDown: true, pressedH: true })).action).toEqual({ type: 'holdup', bank: false });
    expect(interiorStep(view({ kind: 'bank', gunDown: true, pressedH: true })).action).toEqual({ type: 'holdup', bank: true });
    expect(interiorStep(view({ kind: 'home', gunDown: true, pressedH: true })).action).toBeNull();
    expect(interiorStep(view({ kind: 'hospital', gunDown: true, pressedH: true })).action).toBeNull();
    expect(interiorStep(view({ gunDown: true, pressedH: true, emptyTill: true })).action).toBeNull();
    expect(interiorStep(view({ gunDown: true })).hint).toBe('H: Kasse ausrauben');
  });

  it('laufender Überfall zeigt den Fortschritt und sperrt das Menü', () => {
    const r = interiorStep(view({ holdup: { active: true, phase: 'loot', progress: 0.42 }, pressedE: true }));
    expect(r.action).toBeNull();
    expect(r.hint).toContain('42 %');
    expect(interiorStep(view({ holdup: { active: true, phase: 'threat', progress: 0 } })).hint).toContain('Hände hoch');
  });

  it('Aufzug im FBI: nur mit Dienstausweis, bietet die übrigen Stockwerke an', () => {
    const lift = { kind: 'fbi' as const, lx: ROOM.hx - 1, lz: LIFT_Z };
    expect(interiorStep(view(lift)).hint).toContain('Dienstausweis');
    expect(interiorStep(view({ ...lift, pressedE: true })).action).toEqual({ type: 'noPass' });
    const open = interiorStep(view({ ...lift, pass: true, pressedE: true }));
    expect(open.hint).toBe('E: Aufzug');
    expect(open.action).toMatchObject({ type: 'lift', floors: [{ kind: 'fbi2' }, { kind: 'fbi3' }] });
    expect(interiorStep(view({ ...lift, kind: 'kiosk', pass: true, pressedE: true })).action).toBeNull();
  });

  it('Tür der oberen Stockwerke führt ins Erdgeschoss, die unten hinaus', () => {
    expect(interiorStep(view({ kind: 'fbi2', lz: DOOR_Z, pressedE: true })).action).toEqual({ type: 'stairs', kind: 'fbi' });
    expect(interiorStep(view({ kind: 'fbi3', lz: DOOR_Z })).hint).toContain('Treppenhaus');
    expect(interiorStep(view({ kind: 'fbi', lz: DOOR_Z, pressedE: true })).action).toEqual({ type: 'leave' });
  });

  it('Waffe in der Wache löst einmal Alarm aus', () => {
    expect(interiorStep(view({ kind: 'police', gunDown: true })).action).toEqual({ type: 'policeAlarm' });
    expect(interiorStep(view({ kind: 'police', gunDown: true, policeAlarmed: true })).action).toBeNull();
  });
});
