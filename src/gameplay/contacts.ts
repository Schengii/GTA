import { cellPos, type Chapter, type Pt } from './story';

/** Wie weit ein wartender Auftraggeber sichtbar ist (m). */
export const CONTACT_REACH = 160;
/** Versatz des Auftraggebers vom Startpunkt des Kapitels (neben der Kreuzung auf dem Gehweg). */
const OFFSET_X = 3.6, OFFSET_Z = 3.4;

/** Was `contactSpots` von einem Story-Ablauf braucht (Hauptstory oder Nebenauftrag). */
export interface ContactRunner { readonly chapter: Chapter | null; readonly phase: string }
export interface ContactSpot { who: string; x: number; z: number }

/**
 * Auftraggeber, die gerade am Startpunkt ihres Kapitels warten (rein, ohne Szene): der erste Sprecher der Einleitung,
 * der weder Kai noch der Erzähler ist. Er steht beim Angebot und während der Einleitung da, Voss (Kapitel `ankunft`)
 * wartet auch danach an der Bar. Jede Person höchstens einmal, nur im Umkreis `CONTACT_REACH` um (px, pz).
 */
export function contactSpots(runners: readonly ContactRunner[], px: number, pz: number): ContactSpot[] {
  const out: ContactSpot[] = [];
  for (const runner of runners) {
    const ch = runner.chapter;
    if (!ch) continue;
    const who = ch.intro.find((l) => l.who !== 'Kai' && l.who !== 'Erzähler')?.who;
    if (!who || out.some((s) => s.who === who)) continue;
    const atStart = runner.phase === 'offer' || runner.phase === 'intro';
    if (!atStart && ch.id !== 'ankunft') continue;
    const goal = cellPos(atStart ? ch.start : ch.objectives[0] as Pt);
    const { x, z } = (atStart && ch.contact) || { x: goal.x + OFFSET_X, z: goal.z + OFFSET_Z };
    if (Math.hypot(px - x, pz - z) > CONTACT_REACH) continue;
    out.push({ who, x, z });
  }
  return out;
}
