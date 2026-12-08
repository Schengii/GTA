/**
 * Seite „Spielstände“ (Laden, Hierhin speichern, Export, Import). Nachgeladen beim ersten Öffnen,
 * damit sie das Start-Bundle nicht belastet; `main.ts` liefert alles Weitere über `SlotsMenuEnv`.
 * Der Spielstand wird beim Modulstart von `main.ts` übernommen, ein Wechsel des Platzes lädt daher die Seite neu.
 */
import { activeSlot, loadSave, parseSave, setActiveSlot } from '../gameplay/save';
import { allSlots, copySlot, exportFileName, exportSlot, importSlot, slotLabel } from '../gameplay/saveSlots';
import type { Menus } from './menus';

export interface SlotsMenuEnv {
  menus: Menus;
  /** Spiel ist pausiert (sonst Startmenü). */
  paused(): boolean;
  saveGame(): void;
  resume(): void;
  beginPlay(): void;
  /** Neu laden ohne weiteres Sichern; `play`: danach direkt weiterspielen statt Startmenü. */
  reload(play: boolean): void;
}

export function createSlotsMenu(env: SlotsMenuEnv) {
  const { menus } = env;
  const store = () => localStorage;

  function show(msg = '') {
    const paused = env.paused(), cur = activeSlot();
    menus.showSlots(allSlots(store()).map((s) => ({ label: slotLabel(s), active: s.i === cur, empty: s.empty, broken: s.broken })), paused, msg,
      () => (paused ? menus.showPause() : menus.showStart(!!loadSave())));
  }
  /** Auf Platz `i` wechseln: aktuellen Stand sichern, dann neu laden und direkt weiterspielen. */
  function switchTo(i: number) {
    env.saveGame();
    setActiveSlot(i);
    env.reload(true);
  }
  function load(i: number) {
    const info = allSlots(store())[i];
    if (info.broken) { show(`Platz ${i + 1} ist beschädigt und lässt sich nicht laden.`); return; }
    if (i === activeSlot()) { if (env.paused()) env.resume(); else env.beginPlay(); return; }
    if (!env.paused()) { switchTo(i); return; }
    menus.confirmSlot(info.empty ? `Neues Spiel auf Platz ${i + 1}?` : `Platz ${i + 1} laden?`, `Dein aktueller Stand wird vorher auf Platz ${activeSlot() + 1} gesichert.`,
      info.empty ? 'Ja, neu beginnen' : 'Ja, laden', () => switchTo(i), () => show());
  }
  function saveTo(i: number) {
    const go = () => {
      env.saveGame();
      if (copySlot(store(), activeSlot(), i)) { setActiveSlot(i); show(`Gespeichert auf Platz ${i + 1}, du spielst jetzt dort weiter.`); }
      else show('Speichern fehlgeschlagen.');
    };
    if (allSlots(store())[i].empty) go();
    else menus.confirmSlot(`Platz ${i + 1} überschreiben?`, 'Der Spielstand auf diesem Platz geht verloren.', 'Ja, überschreiben', go, () => show());
  }
  function exportFile(i: number) {
    if (i === activeSlot()) env.saveGame();
    const text = exportSlot(store(), i);
    if (!text) { show(`Platz ${i + 1} ist leer.`); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = exportFileName(i, new Date());
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    show(`Exportiert: ${a.download}`);
  }
  function importFile(i: number) {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json,application/json';
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return;
      if (f.size > 2_000_000) { show('Die Datei ist zu groß für einen Spielstand.'); return; }
      void f.text().then((text) => {
        if (!parseSave(text)) { show('Die Datei ist kein gültiger Spielstand.'); return; }
        const go = () => {
          const r = importSlot(store(), i, text);
          if (!r.ok || i !== activeSlot()) { show(r.msg); return; }
          env.reload(env.paused()); // aktiver Platz: neu laden, sonst überschreibt das Autosave den Import
        };
        if (allSlots(store())[i].empty) go();
        else menus.confirmSlot(`Platz ${i + 1} überschreiben?`, `Der Spielstand auf diesem Platz wird durch „${f.name}“ ersetzt.`, 'Ja, importieren', go, () => show());
      }, () => show('Die Datei ließ sich nicht lesen.'));
    };
    input.click();
  }
  return { show, load, saveTo, exportFile, importFile };
}

export type SlotsMenu = ReturnType<typeof createSlotsMenu>;
