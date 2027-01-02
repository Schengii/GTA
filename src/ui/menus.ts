import { esc, money } from './html';
import { penaltyLoss } from '../gameplay/health';
/** Spielzustand, Menüs (Start, Pause, Tod) und die Einweisung beim ersten Start. */

export type GameState = 'menu' | 'playing' | 'paused' | 'dead' | 'map';
export type GameEvent = 'start' | 'pause' | 'resume' | 'die' | 'respawn' | 'menu' | 'map' | 'closeMap';

/** Reine Zustandsmaschine; ungültige Ereignisse lassen den Zustand unverändert. */
export function nextState(s: GameState, e: GameEvent): GameState {
  switch (e) {
    case 'start': return s === 'menu' ? 'playing' : s;
    case 'pause': return s === 'playing' ? 'paused' : s;
    case 'resume': return s === 'paused' || s === 'map' ? 'playing' : s;
    case 'die': return s === 'playing' ? 'dead' : s;
    case 'respawn': return s === 'dead' ? 'playing' : s;
    case 'menu': return s === 'paused' || s === 'dead' ? 'menu' : s;
    case 'map': return s === 'playing' || s === 'paused' ? 'map' : s;
    case 'closeMap': return s === 'map' ? 'playing' : s;
  }
}

/** Die Spielwelt läuft nur im Zustand "playing". */
export const isFrozen = (s: GameState) => s !== 'playing';

/** Verlust, der auf dem Todesbildschirm angezeigt wird (gleiche Rechnung wie PlayerStats.penalty). */
/** Vorschau des Geldverlusts im Tod- und Festnahme-Menü (gleiche Rechnung wie `PlayerStats.penalty`). */
export const penaltyPreview = (money: number, fraction: number, cap: number, keep = 0) => penaltyLoss(money, fraction, cap, keep);

export const TUTORIAL_KEY = 'gta-tutorial-v1';
export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void }

export function tutorialSeen(store: KV | null): boolean {
  try { return store?.getItem(TUTORIAL_KEY) === '1'; } catch { return false; }
}
export function markTutorialSeen(store: KV | null) {
  try { store?.setItem(TUTORIAL_KEY, '1'); } catch { /* Speicher gesperrt */ }
}

export interface TutorialPage { title: string; lines: string[] }

export const TUTORIAL_PAGES: TutorialPage[] = [
  { title: 'Willkommen in der Stadt', lines: [
    'Du bist Kai, neu in der Stadt. Verdiene Geld, erledige Aufträge und komm der Polizei nicht in die Quere.',
    'Lila Marker: Hauptgeschichte, türkise: Nebenaufträge, gelbe: Zufallsmissionen. Später meldet sich das FBI mit blauen Markern.',
    'Dein Spiel wird automatisch gespeichert.' ] },
  { title: 'Bewegen und Fahren', lines: [
    'WASD laufen, Shift rennen, Leertaste springen. Ein Klick ins Spiel fängt die Maus, dann dreht sie die Kamera (Esc gibt sie frei).',
    'F steigt in ein Auto in der Nähe ein oder wieder aus. Beim Fahren: W Gas, S Bremse und Rückwärts, A/D lenken, Leertaste Handbremse.',
    'Q schaltet im Auto das Radio um. Taxis bringen Fahrgäste zum Ziel und zahlen dafür.' ] },
  { title: 'Kämpfen', lines: [
    'Rechtsklick zielt (Fadenkreuz in der Mitte), Linksklick schießt; G halten macht beides. Tasten 1 bis 0 oder das Mausrad wechseln die Waffe, X lädt nach.',
    'V schlägt zu: Gerade, Gerade, Tritt. Mit dem Baseballschläger schlägt V härter.',
    'Ein Kopftreffer zählt dreifach. Passanten können zurückschlagen.' ] },
  { title: 'Geld, Läden, Polizei', lines: [
    'E betritt Läden: Burger heilen, Waffenladen verkauft Waffen, Munition und Westen, die Werkstatt repariert, das Autohaus verkauft Fahrzeuge, der Friseur ändert Frisur, Bart und Haarfarbe.',
    'Verbrechen geben Sterne. Ein Stern: Polizisten schlagen zu. Ab zwei Sternen schießen sie auch. Bleib in Bewegung oder versteck dich, um die Fahndung abzuschütteln.',
    'Wer stirbt oder festgenommen wird, verliert Geld (höchstens 500 €). Wer sich festnehmen lässt, kommt ins Gefängnis; mit F kann man dort ausbrechen.',
    'Hotels (H auf der Karte) lassen dich schlafen. Banken überfällt man am Schalter (G zielen, H), aber der Wachmann schießt, bis du ihn mit V niederschlägst.',
    'Tankstellen: E tankt, bezahlen im Kiosk. Ein Kanister (Kiosk) oder die Pannenhilfe helfen mit K, wenn der Tank leer ist.' ] },
  { title: 'Handy, Einsätze, Verstecke', lines: [
    'P öffnet das Handy: Notruf (Polizei, Rettungswagen, Feuerwehr), Taxi, Bank, Navi und Aufträge per SMS.',
    'Bei Fahndung zeigt ein roter Kreis auf der Minikarte, wo die Polizei dich zuletzt gesehen hat. Bleib außer Sicht, bis die Fahndung nachlässt.',
    'Verstecke: Tunnel, Parkhaus, Läden und Unterführungen. Polizisten zu Fuß lassen sich mit E fesseln und ausnehmen, wenn sie am Boden liegen.',
    'Straßenmöbel (Hydranten, Laternen, Ampeln, Zäune) gehen kaputt, wenn du sie hart rammst.' ] },
  { title: 'Karte und Tasten', lines: [
    'Die Minikarte unten links dreht sich mit der Kamera. M öffnet die große Karte, Esc das Pausenmenü.',
    'T spult die Zeit vor, R schaltet Regen, F3 zeigt die Leistung, F4 die Trefferkörper.',
    'Viel Spaß! Du kannst diese Einweisung jederzeit im Menü wieder aufrufen.' ] },
];

export interface MenuHandlers {
  onContinue(): void;
  onNewGame(): void;
  onTutorial(): void;
  onResume(): void;
  onMap(): void;
  onSave(): void;
  onMainMenu(): void;
  onRespawn(): void;
  /** Kaution nach einer Festnahme zahlen (statt ins Gefängnis). */
  onBail?(): void;
  onStats(): void;
  onTravel(): void;
  onTravelTo(i: number): void;
  onSettings(): void;
  onSetting(key: string, dir: number): void;
  /** Seite „Tastenbelegung“ (neu) aufbauen. */
  onKeys?(): void;
  /** Echte Taste für eine Aktion setzen; liefert die Meldung für die Seite (Erfolg oder Ablehnung). */
  onKeyBind?(logical: string, physical: string): string;
  onKeysReset?(): void;
  /** Seite „Spielstände“ (neu) aufbauen. */
  onSlots?(): void;
  onSlotLoad?(i: number): void;
  onSlotSave?(i: number): void;
  onSlotExport?(i: number): void;
  onSlotImport?(i: number): void;
}

/** Zeile der Spielstand-Seite. */
export interface SlotRow { label: string; active: boolean; empty: boolean; broken: boolean }


/** DOM-Overlays: ein einziges Element, dessen Inhalt je Menü ausgetauscht wird. */
export class Menus {
  readonly el = document.createElement('div');
  private tutorialPage = 0;
  private tutorialDone: (() => void) | null = null;
  private statsBack: (() => void) | null = null;
  private confirmBack: (() => void) | null = null;
  private keyHandler: ((e: KeyboardEvent) => void) | null = null;
  /** Aktion (logische Taste), die gerade auf eine neue Taste wartet. */
  private rebinding: string | null = null;
  private keysMsg = '';
  /** Bestätigte Aktion der Spielstand-Rückfrage. */
  private slotYes: (() => void) | null = null;
  /** Rückrufe der Auswahlseite (`showChoices`). */
  private choicePick: ((i: number) => void) | null = null;
  private choiceCancel: (() => void) | null = null;

  constructor(private h: MenuHandlers) {
    this.el.id = 'menus';
    this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-modal', 'true'); this.el.setAttribute('aria-label', 'Menü');
    this.el.style.display = 'none';
    document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button[data-act]') as HTMLElement | null;
      if (b && b.dataset.act === 'travelto') { this.h.onTravelTo(Number(b.dataset.i)); return; }
      if (b && b.dataset.act === 'set') { this.h.onSetting(b.dataset.key!, Number(b.dataset.dir)); return; }
      if (b && b.dataset.act === 'rebind') { this.rebinding = b.dataset.code!; this.keysMsg = ''; this.h.onKeys?.(); return; }
      if (b && b.dataset.i !== undefined && b.dataset.act?.startsWith('slot')) { this.slotAct(b.dataset.act, Number(b.dataset.i)); return; }
      if (b && b.dataset.act === 'choice') { const f = this.choicePick; this.choicePick = this.choiceCancel = null; f?.(Number(b.dataset.i)); return; }
      if (b && b.dataset.act === 'choicecancel') { const f = this.choiceCancel; this.choicePick = this.choiceCancel = null; f?.(); return; }
      if (b && b.dataset.act === 'newask') { this.confirmNewGame(b.dataset.from === 'pause' ? () => this.showPause() : () => this.showStart(true)); return; }
      if (b) this.act(b.dataset.act!);
    });
  }

  get visible() { return this.el.style.display !== 'none'; }

  private act(a: string) {
    switch (a) {
      case 'continue': this.h.onContinue(); break;
      case 'new': this.h.onNewGame(); break;
      case 'tutorial': this.h.onTutorial(); break;
      case 'resume': this.h.onResume(); break;
      case 'map': this.h.onMap(); break;
      case 'save': this.h.onSave(); break;
      case 'main': this.h.onMainMenu(); break;
      case 'respawn': this.h.onRespawn(); break;
      case 'bail': this.h.onBail?.(); break;
      case 'stats': this.h.onStats(); break;
      case 'travel': this.h.onTravel(); break;
      case 'settings': this.h.onSettings(); break;
      case 'keys': this.rebinding = null; this.keysMsg = ''; this.h.onKeys?.(); break;
      case 'keysreset': this.rebinding = null; this.keysMsg = 'Standardbelegung wiederhergestellt'; this.h.onKeysReset?.(); break;
      case 'statsback': { const b = this.statsBack; this.statsBack = null; b?.(); break; }
      case 'slots': this.h.onSlots?.(); break;
      case 'slotyes': { const y = this.slotYes; this.slotYes = null; y?.(); break; }
      case 'newcancel': { const b = this.confirmBack; this.confirmBack = null; b?.(); break; }
      case 'tnext': this.nextTutorialPage(); break;
      case 'tskip': this.finishTutorial(); break;
    }
  }

  /** `keepFocus`: der Knopf, der gerade den Fokus hat (gleiche Aktion, Taste und Richtung), behält ihn nach dem Neuzeichnen. */
  private render(cls: string, html: string, keepFocus = false) {
    const a = document.activeElement as HTMLElement | null;
    const same = keepFocus && a && this.el.contains(a) && a.dataset.act ? { act: a.dataset.act, key: a.dataset.key, dir: a.dataset.dir, code: a.dataset.code } : null;
    this.el.className = cls;
    this.el.innerHTML = `<div class="m-box">${html}</div>`;
    this.el.style.display = 'flex';
    const primary = this.el.querySelector('button.primary') as HTMLButtonElement | null;
    const prev = same && [...this.el.querySelectorAll<HTMLElement>('button[data-act]')].find((b) => b.dataset.act === same.act && b.dataset.key === same.key && b.dataset.dir === same.dir && b.dataset.code === same.code);
    (prev ?? primary)?.focus();
  }

  hide() { this.el.style.display = 'none'; this.el.innerHTML = ''; this.setKeys(null); }

  /** Enter/Leertaste löst die Hauptaktion aus (Fokus liegt ohnehin auf dem Hauptknopf). */
  private setKeys(fn: ((e: KeyboardEvent) => void) | null) {
    if (this.keyHandler) removeEventListener('keydown', this.keyHandler, true);
    this.keyHandler = fn;
    if (fn) addEventListener('keydown', fn, true);
  }

  showStart(hasSave: boolean) {
    this.render('m-start', `
      <div class="m-title">MEIN GTA</div>
      <div class="m-sub">Eine Stadt, ein Neuanfang</div>
      ${hasSave ? '<button class="primary" data-act="continue">Weiter</button>' : ''}
      ${hasSave ? '<button data-act="newask" data-from="start">Neues Spiel</button>' : '<button class="primary" data-act="new">Spiel starten</button>'}
      <button data-act="slots">Spielstände</button>
      <button data-act="stats">Statistik</button>
      <button data-act="tutorial">Anleitung</button>
      <div class="m-hint">WASD laufen · F Auto · B Bus · G zielen · V Nahkampf · M Karte · Esc Pause</div>`);
    this.setKeys(null);
  }

  showPause() {
    this.render('m-pause', `
      <div class="m-title small">Pause</div>
      <button class="primary" data-act="resume">Weiter</button>
      <button data-act="map">Karte</button>
      <button data-act="travel">Schnellreise</button>
      <button data-act="stats">Statistik</button>
      <button data-act="tutorial">Anleitung</button>
      <button data-act="settings">Einstellungen</button>
      <button data-act="save">Speichern</button>
      <button data-act="slots">Spielstände</button>
      <button data-act="main">Hauptmenü</button>
      <button data-act="newask" data-from="pause">Neues Spiel</button>
      <div class="m-hint">Esc: weiter</div>`);
  }

  /** Rückfrage vor dem Löschen des Spielstands; Abbrechen (vorausgewählt) führt mit `back` zurück. */
  confirmNewGame(back: () => void) {
    this.confirmBack = back;
    this.render('m-pause m-confirm', `
      <div class="m-title small">Neues Spiel?</div>
      <div class="m-sub">Der bisherige Spielstand wird gelöscht.</div>
      <button class="primary" data-act="newcancel">Abbrechen</button>
      <button data-act="new">Ja, neu beginnen</button>`);
  }

  private slotAct(act: string, i: number) {
    if (act === 'slotload') this.h.onSlotLoad?.(i);
    else if (act === 'slotsave') this.h.onSlotSave?.(i);
    else if (act === 'slotexport') this.h.onSlotExport?.(i);
    else if (act === 'slotimport') this.h.onSlotImport?.(i);
  }

  /**
   * Spielstände: je Platz Kurzbeschreibung und Knöpfe. `canSave` (Pause) bietet „Hierhin speichern“;
   * Laden eines leeren Platzes beginnt dort ein neues Spiel. `back` führt zurück.
   */
  showSlots(rows: SlotRow[], canSave: boolean, msg: string, back: () => void) {
    this.statsBack = back;
    this.slotYes = null;
    this.render('m-pause m-slots', `
      <div class="m-title small">Spielstände</div>
      ${rows.map((r, i) => this.slotHtml(r, i, canSave)).join('')}
      <button class="primary" data-act="statsback">Zurück</button>
      <div class="m-hint" role="status">${esc(msg || 'Exportierte Dateien sichern den Spielstand außerhalb des Browsers.')}</div>`);
  }

  private slotHtml(r: SlotRow, i: number, canSave: boolean): string {
    const verb = r.empty ? 'Neu beginnen' : r.active ? 'Weiter' : 'Laden';
    const btn = (act: string, text: string) => `<button data-act="${esc(act)}" data-i="${i}">${esc(text)}</button>`;
    const btns = [
      (r.active && canSave) || r.broken ? '' : btn('slotload', verb),
      canSave && !r.active ? btn('slotsave', 'Hierhin speichern') : '',
      r.empty || r.broken ? '' : btn('slotexport', 'Exportieren'),
      btn('slotimport', 'Importieren'),
    ].join('');
    return `<div class="${esc(r.active ? 'm-slot active' : 'm-slot')}"><div class="m-slot-head"><b>Platz ${i + 1}</b>${r.active ? ' <span class="m-slot-tag">aktiv</span>' : ''}<span class="m-slot-info">${esc(r.label)}</span></div><div class="m-slot-btns">` + btns + '</div></div>'; // btns: nur Knöpfe aus btn() (escapt)
  }

  /** Allgemeine Auswahl (z. B. Crew beim Bankraub): ein Knopf je Option, darunter Abbrechen. */
  showChoices(title: string, sub: string, options: { label: string; desc: string }[], onPick: (i: number) => void, onCancel?: () => void) {
    this.choicePick = onPick; this.choiceCancel = onCancel ?? null; // ohne `onCancel` muss man sich entscheiden (Geschichte)
    this.render('m-pause m-choice', `
      <div class="m-title small">${esc(title)}</div>
      <div class="m-sub">${esc(sub)}</div>
      ${options.map((o, i) => `<button ${i === 0 ? 'class="primary"' : ''} data-act="choice" data-i="${i}">${esc(o.label)}<br><small>${esc(o.desc)}</small></button>`).join('')}
      ${onCancel ? '<button class="ghost" data-act="choicecancel">Abbrechen</button>' : ''}`);
  }

  /** Rückfrage vor Überschreiben oder Wechsel; Abbrechen (vorausgewählt) führt mit `back` zurück. */
  confirmSlot(title: string, text: string, yes: string, onYes: () => void, back: () => void) {
    this.confirmBack = back;
    this.slotYes = onYes;
    this.render('m-pause m-confirm', `
      <div class="m-title small">${esc(title)}</div>
      <div class="m-sub">${esc(text)}</div>
      <button class="primary" data-act="newcancel">Abbrechen</button>
      <button data-act="slotyes">${esc(yes)}</button>`);
  }

  /** Einstellungen (Lautstärke, Schatten); `back` führt ins Pausenmenü zurück. */
  showSettings(rows: { key: string; label: string; value: string }[], back: () => void) {
    this.statsBack = back;
    this.render('m-pause', `
      <div class="m-title small">Einstellungen</div>
      <div class="m-list">${rows.map((r) => `<div class="m-row"><span>${esc(r.label)}</span><button data-act="set" data-key="${r.key}" data-dir="-1" aria-label="${esc(r.label)} verringern">−</button><b>${esc(r.value)}</b><button data-act="set" data-key="${r.key}" data-dir="1" aria-label="${esc(r.label)} erhöhen">+</button></div>`).join('')}</div>
      <button data-act="keys">Tastenbelegung</button>
      <button class="primary" data-act="statsback">Zurück</button>
      <div class="m-hint">Wird automatisch gespeichert</div>`, true);
  }

  /** Tastenbelegung: Knopf je Aktion; Klick, dann die neue Taste drücken (Esc bricht ab). `back` führt zu den Einstellungen. */
  showKeys(rows: { code: string; label: string; key: string; changed: boolean }[], back: () => void) {
    this.statsBack = back;
    const waiting = this.rebinding;
    const msg = waiting ? `Neue Taste für „${esc(rows.find((r) => r.code === waiting)?.label ?? '')}“ drücken (Esc: abbrechen)` : esc(this.keysMsg);
    this.render('m-pause', `
      <div class="m-title small">Tastenbelegung</div>
      <div class="m-msg" role="status" aria-live="polite" style="min-height:22px;color:#ffd27a">${msg}</div>
      <div style="max-height:52vh;overflow:auto">${rows.map((r) => `<div class="m-row"><span>${esc(r.label)}</span><button data-act="rebind" data-code="${r.code}" aria-label="${esc(r.label)}: Taste ${esc(r.key)}" style="width:64px">${esc(r.key)}${r.changed ? ' *' : ''}</button></div>`).join('')}</div>
      <button data-act="keysreset">Standard wiederherstellen</button>
      <button class="primary" data-act="statsback">Zurück</button>
      <div class="m-hint">Nur Buchstabentasten · * = geändert · Hinweise im Spiel zeigen die belegten Tasten, die Hilfe (H) die Standardtasten</div>`, true);
    if (waiting) {
      this.setKeys((e) => {
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        this.rebinding = null;
        this.keysMsg = e.code === 'Escape' ? '' : this.h.onKeyBind?.(waiting, e.code) ?? '';
        this.h.onKeys?.();
      });
    } else this.setKeys(null);
  }

  /** Statistik-Übersicht; `back` führt ins vorherige Menü zurück. */
  showStats(rows: [string, string][], back: () => void) {
    this.statsBack = back;
    this.render('m-stats', `
      <div class="m-title small">Statistik</div>
      <table class="m-table">${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
      <button class="primary" data-act="statsback">Zurück</button>
      <div class="m-hint">Enter oder Esc: zurück</div>`);
    this.setKeys((e) => { if (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); this.act('statsback'); } });
  }

  /** Schnellreise-Auswahl; `back` führt ins Pausenmenü zurück. */
  showTravel(spots: { name: string; group: string }[], back: () => void) {
    this.statsBack = back;
    this.render('m-pause m-travel', `
      <div class="m-title small">Schnellreise</div>
      ${spots.map((s, i) => `${s.group === spots[i - 1]?.group ? '' : `${i ? '</div>' : ''}<div class="m-group">${esc(s.group)}</div><div class="m-grid">`}<button ${i === 0 ? 'class="primary"' : ''} data-act="travelto" data-i="${i}">${esc(s.name)}</button>`).join('')}</div>
      <button data-act="statsback">Zurück</button>
      <div class="m-hint">Esc: zurück</div>`);
    this.setKeys((e) => { if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); this.act('statsback'); } });
  }

  showDeath(title: string, loss: number) {
    this.render('m-dead', `
      <div class="m-title dead">${esc(title)}</div>
      <div class="m-sub">Verlust: ${money(loss)}</div>
      <button class="primary" data-act="respawn">Weiter</button>
      <div class="m-hint">Enter oder Klick</div>`);
    this.setKeys((e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); e.stopPropagation(); this.h.onRespawn(); } });
  }

  /** Festnahme: Kaution zahlen und frei sein oder ins Gefängnis (bail = null: keine Kaution möglich, z. B. bei Mord). */
  showBusted(bail: number | null, canPay: boolean, loss: number, weapons = false) {
    this.render('m-dead', `
      <div class="m-title dead">FESTGENOMMEN</div>
      <div class="m-sub">${bail === null ? 'Wegen einer schweren Tat gibt es keine Kaution.' : `Kaution: ${money(bail)}${canPay ? '' : ' – du hast nicht genug Geld'}`}</div>
      ${bail !== null && canPay ? `<button class="primary" data-act="bail">Kaution zahlen (${money(bail)})</button>` : ''}
      <button ${bail !== null && canPay ? '' : 'class="primary" '}data-act="respawn">Gefängnis (Verlust: ${money(loss)}${weapons ? ', Waffen eingezogen' : ''})</button>`);
    this.setKeys((e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); e.stopPropagation(); if (bail !== null && canPay) this.h.onBail?.(); else this.h.onRespawn(); } });
  }

  /** Mehrseitige Einweisung; `done` wird nach der letzten Seite oder beim Überspringen aufgerufen. */
  showTutorial(done: () => void) {
    this.tutorialPage = 0;
    this.tutorialDone = done;
    this.renderTutorial();
    this.setKeys((e) => {
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); this.nextTutorialPage(); }
      else if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); this.finishTutorial(); }
    });
  }

  private renderTutorial() {
    const p = TUTORIAL_PAGES[this.tutorialPage], last = this.tutorialPage === TUTORIAL_PAGES.length - 1;
    this.render('m-tutorial', `
      <div class="m-page">${this.tutorialPage + 1} / ${TUTORIAL_PAGES.length}</div>
      <div class="m-title small">${esc(p.title)}</div>
      ${p.lines.map((l) => `<p>${esc(l)}</p>`).join('')}
      <button class="primary" data-act="tnext">${last ? 'Los geht’s' : 'Weiter'}</button>
      <button class="ghost" data-act="tskip">Überspringen</button>
      <div class="m-hint">Enter: weiter · Esc: überspringen</div>`);
  }

  private nextTutorialPage() {
    if (this.tutorialPage >= TUTORIAL_PAGES.length - 1) { this.finishTutorial(); return; }
    this.tutorialPage++;
    this.renderTutorial();
  }

  private finishTutorial() {
    const d = this.tutorialDone;
    this.tutorialDone = null;
    this.hide();
    d?.();
  }
}
