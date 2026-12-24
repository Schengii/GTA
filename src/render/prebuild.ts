/**
 * Vorbauen im Leerlauf (nachgeladen nach dem ersten Bild): Karosserien und Figuren entstehen je Bauart einmal und werden dann geteilt.
 * Beim ersten Auftauchen im Verkehr kostet das 5 bis 25 ms, also einen Ruckler; hier läuft es, während das Menü steht oder ein Bild früh fertig ist.
 */
import { createHuman, strollLook } from '../npc/human';
import { POLICE_SPEC } from '../npc/police';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from '../vehicles/vehicle';
import { ownRandom } from '../ownRandom';

/** So viele zufällige Passanten decken fast alle Frisuren, Kleider und Taschen ab. */
const LOOKS = 60;
/** Selten auf der Straße: zuletzt. */
const RARE = new Set(['tank', 'boat']);

/** Ein Schritt je Bauart und Fassung (nah, fern, mittel), dann je Passant einer. */
export function* prebuild(): Generator<void, void> {
  const all: VehicleSpec[] = [POLICE_SPEC, ...Object.values(VEHICLE_SPECS)], late = (s: VehicleSpec) => +(!!s.model || RARE.has(s.kind ?? ''));
  for (const spec of all.sort((a, b) => late(a) - late(b))) {
    const v = ownRandom(() => new Vehicle({ ...spec }, 0, 0, 0)); yield;
    ownRandom(() => v.setFar(true)); yield;
    ownRandom(() => { v.setFar(false); v.setFine(true); v.setFine(false); }); yield;
  }
  for (let k = 0; k < LOOKS; k++) { ownRandom(() => createHuman(strollLook())); yield; }
}

/** Leerlauf des Browsers; fehlt `requestIdleCallback` (Safari), entfällt das Vorbauen. */
type Later = (fn: (d: Pick<IdleDeadline, 'timeRemaining'>) => void) => void;
const later: Later | null = typeof requestIdleCallback === 'function' ? (fn) => { requestIdleCallback(fn); } : null;

/** Führt die Schritte aus, solange im laufenden Bild mehr als `need()` ms frei sind. */
export function inIdle(jobs: Iterator<unknown>, need: () => number, next = later) {
  const step = (d: Pick<IdleDeadline, 'timeRemaining'>) => {
    while (d.timeRemaining() > need()) if (jobs.next().done) return;
    next?.(step);
  };
  next?.(step);
}
