import { describe, expect, it } from 'vitest';
import { parseSave, serializeSave } from './save';
import { saveToState, settlePendingDeath, snapshotToSave, type GameSnapshot, type PendingDeath } from './saveState';
import { emptyHome } from './home';
import { emptyProgress } from './progress';

const base = (): GameSnapshot => ({
  money: 1234, bank: 500, health: 150, earned: 9000, armor: 40, rapid: true, timeOfDay: 0.42, tag: 3, missionsCompleted: 7,
  x: -120.5, z: 88.25, story: 3, side: 12, owned: ['sedan', 'bike'], weapons: { owned: ['pistol'], ammo: { pistol: [12, 60] } },
  progress: { ...emptyProgress(), kills: 5, xp: 400 }, home: emptyHome(), fleet: [{ kind: 'boat', x: 10, z: 20, heading: 1.5 }], canisters: 2,
  heat: 0, lethal: false, jail: 0,
  business: { owned: [{ kind: 'food', x: 10.5, z: -3, till: 250, staff: 1, security: 0, ads: 0 }], earned: 900, defended: 1 },
  bounty: { target: 'x', reward: 500 }, air: { best: { a: 12 } }, fahrkarten: { abo: 900, einzel: 0, faelle: 1, offen: 20 }, recht: { akte: { punkte: [{ n: 2, bis: 900 }], verbot: 700, entzug: 0, raser: 3 }, hof: [{ wagen: 'sedan', farbe: 255, hp: 80, seit: 5 }] }, gear: { nvg: true, charges: 2 }, loot: { goods: { worth: 740, x: 12, z: -81 }, empty: [['12,-81', 300]] }, // Kopfgeld, Flugrekorde, Ausrüstung und Einbruchsbeute müssen den Rundlauf überstehen
  quest: { fbi: 2, mids: { story: { o: 1, x: 5, z: 6 } }, choices: { rico: 'fbi' } }, // Zwischenstände und Entscheidungen der Geschichte
});

describe('Spielstand-Zustand', () => {
  it('Rundlauf: Zustand → JSON → Zustand bleibt gleich', () => {
    const s = base();
    const parsed = parseSave(serializeSave(snapshotToSave(s)));
    expect(parsed).not.toBeNull();
    const { maxHealth, ...back } = saveToState(parsed!);
    expect(back).toEqual(s);
    expect(maxHealth).toBeGreaterThanOrEqual(200);
  });

  it('Gesundheit wird beim Speichern auf mindestens 1 gesetzt', () => {
    expect(snapshotToSave({ ...base(), health: 0 }).health).toBe(1);
    // NaN im Geld darf den Stand nicht unlesbar machen
    expect(parseSave(serializeSave(snapshotToSave({ ...base(), money: NaN, bank: NaN })))).not.toBeNull();
  });

  it('alte Stände ohne Zusatzfelder bekommen Vorgaben', () => {
    const old = parseSave(JSON.stringify({ v: 1, money: 10, health: 100, timeOfDay: 0.5, missionsCompleted: 0, x: 0, z: 0, story: 0, armor: 0, rapid: false, side: 0, owned: [] }));
    const r = saveToState(old!);
    expect(r.bank).toBe(0);
    expect(r.canisters).toBe(0);
    expect(r.fleet).toEqual([]);
    expect(r.progress).toEqual(emptyProgress());
    expect(r.home.properties).toContain('home');
  });

  it('Level bestimmt die maximale Gesundheit', () => {
    const low = saveToState(parseSave(serializeSave(snapshotToSave({ ...base(), progress: { ...emptyProgress(), xp: 0 } })))!);
    const high = saveToState(parseSave(serializeSave(snapshotToSave({ ...base(), progress: { ...emptyProgress(), xp: 100000 } })))!);
    expect(high.maxHealth).toBeGreaterThan(low.maxHealth);
  });

  it('Fahndung und Haft überstehen den Rundlauf', () => {
    const s = { ...base(), heat: 27.5, lethal: true, jail: 41 };
    const { maxHealth: _m, ...back } = saveToState(parseSave(serializeSave(snapshotToSave(s)))!);
    expect(back).toEqual(s);
  });

  it('ohne Fahndung wird lethal nicht gespeichert, unsinnige Werte werden verworfen', () => {
    const d = snapshotToSave({ ...base(), heat: 0, lethal: true });
    expect('heat' in d || 'lethal' in d || 'jail' in d).toBe(false);
    const raw = JSON.parse(serializeSave(snapshotToSave(base())));
    const r = saveToState(parseSave(JSON.stringify({ ...raw, heat: -5, lethal: true, jail: 'x' }))!);
    expect([r.heat, r.lethal, r.jail]).toEqual([0, false, 0]);
  });

  describe('offener Tod beim Speichern', () => {
    const pending = (busted: boolean): PendingDeath => ({ busted, penalty: busted ? 0.1 : 0.05, cap: 300, keep: 150, spot: { x: 5, z: -7 }, maxHealth: 220, jail: 61 });
    const dying = (): GameSnapshot => ({ ...base(), money: 2150, health: 0, armor: 30, heat: 40, lethal: true });

    it('Tod: Geldverlust, volle Gesundheit am Aufwachpunkt, keine Fahndung', () => {
      const r = settlePendingDeath(dying(), pending(false));
      expect(r.money).toBe(2150 - 100); // 5 % von 2000
      expect([r.health, r.armor, r.x, r.z, r.heat, r.lethal, r.jail]).toEqual([220, 0, 5, -7, 0, false, 0]);
    });

    it('Festnahme: Verlust mit Obergrenze und Haftzeit', () => {
      const r = settlePendingDeath(dying(), pending(true));
      expect(r.money).toBe(2150 - 200); // 10 % von 2000
      expect(r.jail).toBe(61);
      expect(settlePendingDeath({ ...dying(), money: 90000 }, pending(true)).money).toBe(90000 - 300);
    });

    it('Festnahme zieht die Waffen ein (Pistole mit einem Magazin bleibt), Tod nicht', () => {
      const armed = { ...dying(), weapons: { owned: ['pistol', 'smg', 'grenade'], ammo: { pistol: [5, 60], smg: [30, 90], grenade: [0, 4] }, bat: true } };
      expect(settlePendingDeath(armed, pending(true)).weapons).toEqual({ owned: ['pistol'], ammo: { pistol: [12, 0] }, bat: true });
      expect(settlePendingDeath(armed, pending(false)).weapons).toEqual(armed.weapons);
    });

    it('unbezahlte Beute ist nach Tod oder Festnahme weg, ausgeräumte Häuser bleiben leer, Flugrekorde bleiben', () => {
      for (const busted of [true, false]) {
        const d = snapshotToSave(settlePendingDeath(dying(), pending(busted)));
        expect(JSON.parse(JSON.stringify(d.loot))).toEqual({ empty: [['12,-81', 300]] });
        expect(d.air).toEqual({ best: { a: 12 } });
      }
    });

    it('Neuladen nach dem Abrechnen ergibt denselben Stand', () => {
      const r = settlePendingDeath(dying(), pending(true));
      const { maxHealth: _m, ...back } = saveToState(parseSave(serializeSave(snapshotToSave(r)))!);
      expect(back).toEqual(r);
    });
  });
});
