import { afterEach, describe, expect, it } from 'vitest';
import { ACTIVE_SLOT_KEY, BACKUP_KEY, SAVE_VERSION, activeSlot, clearSave, loadSave, setActiveSlot, slotKey, writeSave, type SaveData } from './save';
import { allSlots, copySlot, exportFileName, exportSlot, importSlot, slotLabel } from './saveSlots';

const mkStore = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const base: Omit<SaveData, 'v'> = { money: 1500, bank: 2000, health: 100, timeOfDay: 0.5, missionsCompleted: 3, x: 1, z: 2, story: 4, armor: 0, rapid: false, side: 0, owned: [], progress: { xp: 0, playSeconds: 3900 } };
const raw = (d: Omit<SaveData, 'v'> = base) => JSON.stringify({ v: SAVE_VERSION, ...d });

afterEach(() => { delete (globalThis as any).localStorage; });

describe('Speicherplätze', () => {
  it('Platz 1 behält den alten Schlüssel', () => {
    expect(slotKey(0)).toBe('gta-save-v1');
    expect(slotKey(2)).toBe('gta-save-v1-platz3');
  });
  it('aktiver Platz: ungültige Werte fallen auf Platz 1 zurück', () => {
    const s = mkStore();
    expect(activeSlot(s)).toBe(0);
    setActiveSlot(2, s); expect(activeSlot(s)).toBe(2);
    s.m.set(ACTIVE_SLOT_KEY, '7'); expect(activeSlot(s)).toBe(0);
    s.m.set(ACTIVE_SLOT_KEY, 'x'); expect(activeSlot(s)).toBe(0);
  });
  it('Laden, Schreiben und Löschen wirken auf den aktiven Platz', () => {
    const s = mkStore(); (globalThis as any).localStorage = s;
    s.m.set(slotKey(0), raw({ ...base, money: 11 }));
    setActiveSlot(1, s);
    expect(loadSave()).toBeNull();
    writeSave({ ...base, money: 22 });
    expect(JSON.parse(s.m.get(slotKey(1))!).money).toBe(22);
    expect(JSON.parse(s.m.get(slotKey(1))!).savedAt).toBeGreaterThan(0);
    expect(loadSave()?.money).toBe(22);
    clearSave();
    expect(s.m.has(slotKey(1))).toBe(false);
    expect(s.m.has(slotKey(1) + '-geloescht')).toBe(true);
    expect(JSON.parse(s.m.get(slotKey(0))!).money).toBe(11); // Platz 1 unberührt
  });
  it('writeSave meldet einen Speicherfehler statt ihn zu verschlucken', () => {
    const s = mkStore(); (globalThis as any).localStorage = s;
    expect(writeSave(base)).toBe(true);
    s.setItem = () => { throw new Error('QuotaExceededError'); };
    expect(writeSave(base)).toBe(false);
  });
  it('unlesbarer Stand auf Platz 2 wird mit eigenem Zusatz gesichert', () => {
    const s = mkStore(); (globalThis as any).localStorage = s;
    setActiveSlot(1, s); s.m.set(slotKey(1), '{"v":1,"money":-5}');
    expect(loadSave()).toBeNull();
    expect(s.m.get(slotKey(1) + '-defekt')).toBe('{"v":1,"money":-5}');
    expect(s.m.has(BACKUP_KEY)).toBe(false);
  });
});

describe('Übersicht', () => {
  it('zeigt leer, beschädigt und Kennzahlen', () => {
    const s = mkStore();
    s.m.set(slotKey(0), raw({ ...base, savedAt: new Date(2026, 11, 8, 14, 32).getTime() }));
    s.m.set(slotKey(1), 'kaputt');
    const [a, b, c] = allSlots(s);
    expect(a).toMatchObject({ empty: false, broken: false, cash: 3500, story: 4, level: 1 });
    expect(slotLabel(a)).toBe('Level 1 · 4 Kapitel geschafft · 3.500 € · 1 Std. 05 Min. · 08.12. 14:32');
    expect(slotLabel(b)).toBe('beschädigt');
    expect(slotLabel(c)).toBe('leer');
  });
});

describe('Kopieren, Export und Import', () => {
  it('kopiert nur lesbare Stände', () => {
    const s = mkStore();
    s.m.set(slotKey(0), raw());
    expect(copySlot(s, 0, 2)).toBe(true);
    expect(s.m.get(slotKey(2))).toBe(s.m.get(slotKey(0)));
    expect(copySlot(s, 1, 0)).toBe(false);
  });
  it('Export und Import ergeben denselben Stand', () => {
    const s = mkStore();
    s.m.set(slotKey(0), raw());
    const text = exportSlot(s, 0)!;
    expect(exportSlot(s, 1)).toBeNull();
    expect(importSlot(s, 2, text)).toEqual({ ok: true, msg: 'Spielstand auf Platz 3 übernommen.' });
    expect(allSlots(s)[2]).toMatchObject({ cash: 3500, story: 4 });
  });
  it('Import lehnt fremde oder manipulierte Dateien ab und lässt den Platz unberührt', () => {
    const s = mkStore();
    s.m.set(slotKey(1), raw());
    for (const t of ['', 'hallo', '{"v":1,"money":-1}', JSON.stringify({ ...JSON.parse(raw()), money: 1e12 })]) {
      expect(importSlot(s, 1, t).ok).toBe(false);
    }
    expect(s.m.get(slotKey(1))).toBe(raw());
  });
  it('Dateiname mit Platz und Datum', () => {
    expect(exportFileName(1, new Date(2026, 11, 8))).toBe('gta-spielstand-platz2-2026-12-08.json');
  });
});
