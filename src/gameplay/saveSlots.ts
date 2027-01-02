/**
 * Speicherplätze: Übersicht, Kopieren, Export und Import (rein, Speicher über `SlotStore`).
 * Schlüssel und aktiver Platz liegen in `save.ts` (`slotKey`, `activeSlot`).
 */
import { SLOT_COUNT, parseSave, serializeSave, slotKey, type SaveData, type SlotStore } from './save';
import { formatDuration, parseProgress } from './progress';
import { levelOf } from './level';
import { money } from '../ui/html';

export interface SlotInfo {
  i: number;
  /** Kein Spielstand auf diesem Platz. */
  empty: boolean;
  /** Daten vorhanden, aber unlesbar. */
  broken: boolean;
  /** Bargeld plus Bank. */
  cash: number;
  story: number;
  level: number;
  playSeconds: number;
  savedAt: number | null;
}

export function slotInfo(store: Pick<SlotStore, 'getItem'>, i: number): SlotInfo {
  let raw: string | null = null;
  try { raw = store.getItem(slotKey(i)); } catch { /* gesperrt */ }
  const d = parseSave(raw);
  const base = { i, cash: 0, story: 0, level: 1, playSeconds: 0, savedAt: null };
  if (!raw) return { ...base, empty: true, broken: false };
  if (!d) return { ...base, empty: false, broken: true };
  const p = parseProgress(d.progress);
  return { i, empty: false, broken: false, cash: d.money + (d.bank ?? 0), story: d.story, level: levelOf(p.xp), playSeconds: p.playSeconds, savedAt: d.savedAt ?? null };
}

export function allSlots(store: Pick<SlotStore, 'getItem'>): SlotInfo[] {
  return Array.from({ length: SLOT_COUNT }, (_, i) => slotInfo(store, i));
}

const two = (n: number) => String(n).padStart(2, '0');

/** Kurzbeschreibung für das Menü, z. B. „Level 12 · 4 Kapitel geschafft · 87.000 € · 3 Std. 10 Min. · 08.12. 14:32“. */
export function slotLabel(s: SlotInfo): string {
  if (s.empty) return 'leer';
  if (s.broken) return 'beschädigt';
  const parts = [`Level ${s.level}`, `${s.story} Kapitel geschafft`, money(s.cash), formatDuration(s.playSeconds)];
  if (s.savedAt) { const d = new Date(s.savedAt); parts.push(`${two(d.getDate())}.${two(d.getMonth() + 1)}. ${two(d.getHours())}:${two(d.getMinutes())}`); }
  return parts.join(' · ');
}

/** Spielstand von Platz `from` nach `to` kopieren; liefert false, wenn `from` leer oder unlesbar ist. */
export function copySlot(store: SlotStore, from: number, to: number): boolean {
  if (from === to) return true;
  const raw = store.getItem(slotKey(from));
  if (!parseSave(raw)) return false;
  try { store.setItem(slotKey(to), raw!); return true; } catch { return false; }
}

/** Dateiname für den Export, z. B. `gta-spielstand-platz2-2026-12-08.json`. */
export function exportFileName(i: number, now: Date): string {
  return `gta-spielstand-platz${i + 1}-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`;
}

/** Inhalt der Exportdatei: der gespeicherte Stand, lesbar formatiert; null bei leerem oder unlesbarem Platz. */
export function exportSlot(store: Pick<SlotStore, 'getItem'>, i: number): string | null {
  const d = parseSave(store.getItem(slotKey(i)));
  return d ? JSON.stringify(d, null, 1) : null;
}

/** Datei prüfen und auf Platz `i` schreiben (dieselbe strenge Prüfung wie beim Laden). Liefert die Meldung. */
export function importSlot(store: SlotStore, i: number, text: string): { ok: boolean; msg: string } {
  let d: SaveData | null = null;
  if (text.length < 2_000_000) d = parseSave(text);
  if (!d) return { ok: false, msg: 'Die Datei ist kein gültiger Spielstand.' };
  const { v: _v, ...rest } = d;
  try { store.setItem(slotKey(i), serializeSave(rest)); } catch { return { ok: false, msg: 'Speicher voll oder gesperrt.' }; }
  return { ok: true, msg: `Spielstand auf Platz ${i + 1} übernommen.` };
}
