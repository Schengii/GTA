import { describe, expect, it } from 'vitest';
import { driveHint, type DriveHintIn } from './driveHint';

const base: DriveHintIn = { exitPending: false, slow: true, sellPrice: null, taxiDuty: null, dutyOn: null, combo: null, tankCd: null };

describe('driveHint', () => {
  it('zeigt beim Stehen das Aussteigen, beim Fahren nichts', () => {
    expect(driveHint(base)).toBe('F: aussteigen');
    expect(driveHint({ ...base, slow: false })).toBe('');
  });
  it('bietet an der Werkstatt den Verkauf an', () => {
    expect(driveHint({ ...base, sellPrice: 1200 })).toBe('E: Auto verkaufen (+1.200 €) · F: aussteigen');
  });
  it('nennt Taxi- und Einsatzdienst', () => {
    expect(driveHint({ ...base, taxiDuty: false })).toBe('F: aussteigen · J: Taxi-Dienst starten');
    expect(driveHint({ ...base, taxiDuty: true })).toBe('F: aussteigen · J: Dienst beenden');
    expect(driveHint({ ...base, dutyOn: false })).toBe('F: aussteigen · J: Einsatzdienst starten');
  });
  it('zeigt die Kombo nur, wenn sonst nichts dasteht', () => {
    expect(driveHint({ ...base, slow: false, combo: 'Kombo x2' })).toBe('Kombo x2');
    expect(driveHint({ ...base, combo: 'Kombo x2' })).toBe('F: aussteigen');
  });
  it('hängt beim Panzer die Kanone an, außer beim Aussteigen', () => {
    expect(driveHint({ ...base, slow: false, tankCd: 0 })).toBe('G/Linksklick: Kanone · Maus: Turm');
    expect(driveHint({ ...base, tankCd: 1.25 })).toBe('F: aussteigen · Kanone lädt … 1.3 s');
    expect(driveHint({ ...base, exitPending: true, tankCd: 0 })).toBe('Bremst zum Aussteigen … (F: weiterfahren)');
  });
});
