import { CELL } from '../world/city';
import { ROAD_CENTER, intersectionCenter } from '../traffic/trafficAI';
import { money } from '../ui/html';
import type { VEHICLE_SPECS } from '../vehicles/vehicle';

/**
 * Missionsablauf (rein, nachgeladen über `quests.ts`): `StoryRunner` geht Kapitel aus reinen Daten durch, bekommt je Bild einen
 * `StoryCtx` und liefert Befehle (`Cmd`), die `storyExec.ts` ausführt. Fahrende Ziele, Wachen und Gegner („Darsteller“) führt
 * `storyActors.ts`; hier zählt nur ihr Zustand (`ActorState`).
 */

/** Gilt nur, wenn die Entscheidung `choice` so ausfiel (oder, mit `not`, nicht so). */
export interface When { choice: string; is?: string; not?: string }
export interface Line { who: string; text: string; when?: When }

export type CarKind = keyof typeof VEHICLE_SPECS;
type Cell = { ci: number; cj: number };
/** Kreuzung (Zelle) oder beliebiger Weltpunkt (für Orte außerhalb des Stadtrasters wie Flughafen und Basis). */
export type Pt = Cell | { x: number; z: number };

/** Wache oder Gegner: Platz, Rundgang (Punkte), Waffe; `boss` = Anführer mit Namen und eigener Lebensanzeige. */
export interface GangMember { x: number; z: number; walk?: { x: number; z: number }[]; /** Blickrichtung (rad) ohne Rundgang */ face?: number; weapon?: 'pistol' | 'smg' | 'shotgun' | 'rifle'; hp?: number; boss?: string; /** Verstärkung: kommt erst, wenn der Anführer bzw. die vorige Welle angeschlagen ist */ wave?: number; shirt?: number; when?: When }
/** `guard`: Wachen, bis sie den Spieler entdecken; `hostile`: greifen sofort an; `meeting`: unbewaffnete Gruppe (Fotoziel). */
export type GangMood = 'guard' | 'hostile' | 'meeting';

/** Abgestellter Wagen am Schauplatz (Deckung). */
export interface PropCar { spec: CarKind; x: number; z: number; /** Richtung (rad) */ h: number; color?: number }

/** Entscheidung: Antwort mit Folgen (`say` läuft danach als Gespräch; `bounty` = Kopfgeld auf den Spieler). */
export interface ChoiceOption { id: string; label: string; desc: string; money?: number; heat?: number; bounty?: number; say?: Line[]; /** Folge außerhalb der Story-Engine (Befehl `effekt`) */ effekt?: string }

/**
 * Zusätze je Ziel: Funkspruch und Gespräch beim Beginn; `nav` legt den Weg zum Zielort aufs Navi; `when` überspringt das Ziel, wenn
 * eine frühere Entscheidung anders ausfiel; `timeLimit` in Sekunden.
 */
export type Objective = ObjectiveKind & { radio?: string; say?: Line[]; nav?: boolean; when?: When; timeLimit?: number };
type ObjectiveKind =
  | ({ type: 'goto'; radius: number; text: string; /** nur gültig, wenn man gerade fliegt */ flying?: boolean; /** nur gültig, wenn man gerade ein Boot fährt */ boat?: boolean } & Pt)
  | ({ type: 'enter'; kind: string; text: string } & Pt)
  /** So lange im Innenraum `kind` bleiben (draußen ruht die Zeit); danach Fahndung `heat`, falls gesetzt. */
  | ({ type: 'hold'; kind: string; seconds: number; text: string; heat?: number } & Pt)
  | { type: 'fly'; text: string }
  | { type: 'altitude'; min: number; text: string }
  | ({ type: 'steal'; tag: string; spec: CarKind; text: string; heat?: number; /** Richtung des abgestellten Wagens (rad) */ h?: number } & Pt)
  | ({ type: 'deliver'; tag: string; radius: number; text: string } & Pt)
  | { type: 'escape'; text: string; heat: number }
  | ({ type: 'destroy'; tag: string; spec: CarKind; text: string } & Pt)
  /** Beschatten: dem Wagen folgen, bis er bei `to` hält. Näher als `near` weckt Verdacht, weiter als `far` verliert man ihn. */
  | ({ type: 'tail'; tag: string; spec: CarKind; to: Pt; near?: number; far?: number; text: string } & Pt)
  /** Geleitschutz: Der Wagen fährt nach `to` und wartet auf den Spieler; `raiders` Verfolger greifen ihn unterwegs an. */
  | ({ type: 'escort'; tag: string; spec: CarKind; to: Pt; raiders?: number; text: string } & Pt)
  /** Fliehenden Wagen stoppen (rammen oder schießen); weiter als `far` ist er entkommen. */
  | ({ type: 'chase'; tag: string; spec: CarKind; far?: number; text: string } & Pt)
  /** An Wachen vorbei zum Ort. Wer entdeckt wird, muss sich wehren; unentdeckt gibt es `bonus`. */
  | ({ type: 'sneak'; tag: string; gang: readonly GangMember[]; radius: number; bonus?: number; text: string } & Pt)
  /** Schusswechsel: alle Gegner ausschalten. Gab es die Gruppe schon (`sneak`), wird sie übernommen. */
  | ({ type: 'fight'; tag: string; gang: readonly GangMember[]; cars?: readonly PropCar[]; text: string } & Pt)
  /** Fotoauftrag: den Ort (oder den Darsteller `of`) höchstens `dist` m entfernt aufnehmen. */
  | ({ type: 'photo'; dist: number; of?: string; /** Gruppe, die dort steht (Darsteller `group`) */ gang?: readonly GangMember[]; group?: string; text: string } & Pt)
  | { type: 'choice'; choice: string; title: string; text: string; options: readonly ChoiceOption[] };

export interface Chapter {
  id: string;
  title: string;
  start: Pt;
  intro: Line[];
  objectives: Objective[];
  outro: Line[];
  reward: number;
  /** Anteil des Lohns je nach Entscheidung (der erste passende Eintrag). */
  anteil?: readonly { when: When; k: number }[];
  /** Beginnt nur ohne Fahndung (Aufträge des FBI). */
  clean?: boolean;
}

/** Darsteller für `storyActors.ts`. */
export type ActorDef =
  | { kind: 'car'; mode: 'tail' | 'escort' | 'flee'; spec: CarKind; x: number; z: number; to: { x: number; z: number } | null; raiders: number }
  | { kind: 'gang'; mood: GangMood; list: readonly GangMember[]; cars?: readonly PropCar[] };
/** Zustand eines Darstellers (Gruppe: Ort des nächsten Lebenden oder des Anführers). */
export interface ActorState {
  x: number; z: number;
  /** Fahrzeug ist am Zielort angekommen. */ arrived: boolean;
  /** Fahrzeug ist ein Wrack oder steht nach der Jagd. */ out: boolean;
  /** Lebende Mitglieder der Gruppe. */ alive: number;
  /** 0..1: wie sehr die Wachen den Spieler bemerkt haben bzw. der Fahrer angerempelt wurde; 1 = entdeckt. */ alert: number;
  boss?: { name: string; k: number };
  /** Fahrzeug steht noch und wartet auf den Spieler. */ waiting?: boolean;
}

/** Befehle der Story-Engine an das Spiel. */
export type Cmd =
  | { cmd: 'say'; lines: Line[] }
  | { cmd: 'spawn'; tag: string; spec: CarKind; x: number; z: number; h?: number }
  | { cmd: 'despawn'; tag: string }
  | { cmd: 'release'; tag: string }
  | { cmd: 'heat'; amount: number }
  | { cmd: 'money'; amount: number }
  | { cmd: 'bounty'; amount: number }
  | { cmd: 'effekt'; id: string }
  | { cmd: 'route'; x: number; z: number }
  | { cmd: 'banner'; text: string }
  | { cmd: 'actor'; tag: string; def: ActorDef }
  | { cmd: 'choose'; title: string; text: string; options: readonly ChoiceOption[] };

export interface StoryCtx {
  px: number; pz: number;
  drivingTag: string | null;
  stars: number;
  wrecked: (tag: string) => boolean;
  tagPos: (tag: string) => { x: number; z: number } | null;
  dialogueActive: boolean;
  /** Art des Ladens, in dem der Spieler gerade steht (null = draußen). */
  interiorKind?: string | null;
  /** Sitzt der Spieler gerade in einem Flugzeug oder Hubschrauber, und wie hoch über dem Boden. */
  flying?: boolean;
  /** Sitzt der Spieler gerade in einem Boot. */
  boating?: boolean;
  altitude?: number;
  /** Zustand eines Darstellers; null, solange er noch nicht da ist. */
  actor?: (tag: string) => ActorState | null;
  /** Hat der Spieler in diesem Bild ein Foto gemacht, auf dem (x, z) höchstens `dist` m entfernt zu sehen ist? */
  shutter?: (x: number, z: number, dist: number) => boolean;
}

export const cellPos = (c: Pt): { x: number; z: number } => ('x' in c ? { x: c.x, z: c.z } : intersectionCenter(c.ci, c.cj));
export const cellOf = (v: number) => Math.round((v - ROAD_CENTER) / CELL);
const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

/** Beschatten: Verdacht entsteht unter `TAIL_NEAR` m, verloren ist das Ziel nach `TAIL_LOST` s über `TAIL_FAR` m. */
export const TAIL_NEAR = 16, TAIL_FAR = 130, TAIL_LOST = 9;
/** Jagd: entkommen nach `CHASE_LOST` s über `CHASE_FAR` m. */
export const CHASE_FAR = 260, CHASE_LOST = 10;
/** Fahndung, mit der ein Ziel „Polizei abschütteln“ nach einem Zwischenstand neu beginnt, wenn sie ursprünglich vom vorigen Ziel kam. */
const RETRY_HEAT = 4;

/** Entscheidungen des Spielers (id der Entscheidung → id der Antwort), gemeinsam für alle Stränge, im Spielstand. */
export type Choices = Record<string, string>;
export const applies = (w: When | undefined, choices: Choices) => !w || ((w.is === undefined || choices[w.choice] === w.is) && (w.not === undefined || choices[w.choice] !== w.not));

/** Zwischenstand: Ziel, ab dem es weitergeht, und wo man es wieder aufnimmt. */
export interface Mid { o: number; x: number; z: number }

/** Diese Ziele bringen ihr Fahrzeug oder ihre Gruppe selbst mit. */
const CREATES = new Set(['steal', 'destroy', 'tail', 'escort', 'chase', 'sneak', 'fight']);
/**
 * Spätestes Ziel bis `obj`, ab dem ein Kapitel nach dem Scheitern weitergehen kann: Kein späteres Ziel darf etwas brauchen, das
 * vorher entstand (den gestohlenen Wagen zum Abliefern, das Flugzeug für die Höhe).
 */
export function restartAt(ch: Chapter, obj: number): number {
  for (let j = Math.min(obj, ch.objectives.length - 1); j > 0; j--) {
    const own = new Set<string>();
    let ok = true;
    for (let k = j; k < ch.objectives.length && ok; k++) {
      const o = ch.objectives[k];
      if (o.type === 'fly') own.add('#fly');
      if (o.type === 'photo' && o.group) own.add(o.group);
      if (CREATES.has(o.type)) { if ('tag' in o) own.add(o.tag); continue; }
      const needs = o.type === 'altitude' || (o.type === 'goto' && o.flying) ? '#fly' : o.type === 'deliver' ? o.tag : o.type === 'photo' ? o.of : undefined;
      if (needs && !own.has(needs)) ok = false;
    }
    if (ok) return j;
  }
  return 0;
}

/** Einstellungen eines Strangs (Hauptgeschichte, Nebenaufträge, FBI, Bankraub). */
export interface StoryOpts {
  /** Beginnt nach dem letzten Kapitel von vorn, dann mit mehr Belohnung. */
  loop?: boolean;
  /** Gemeinsame Entscheidungen aller Stränge. */
  choices?: Choices;
  /** Gespeicherter Zwischenstand. */
  mid?: Mid | null;
  /** Farbe des Markers im Hinweistext („lila“, „türkis“, „blau“). */
  marker?: string;
  /** Aus: Scheitern beginnt immer von vorn (Bankraub). */
  checkpoints?: boolean;
}

type Phase = 'offer' | 'intro' | 'play' | 'outro' | 'done';

export class StoryRunner {
  phase: Phase = 'offer';
  /** Anzahl abgeschlossener Kapitel. */
  index: number;
  private obj = 0;
  private waiting = false;
  private entered = false;
  private armed = 0;
  private timeLeft = 0;
  /** Bisher im Innenraum verbrachte Zeit (Ziel `hold`). */
  private held = 0;
  private tags = new Set<string>();
  /** Verdacht 0..1 beim Beschatten, Zeit außer Reichweite, schon einmal entdeckt (Schleichen). */
  private meter = 0; private lost = 0; private spotted = false;
  /** Gespräch zu Beginn eines Ziels läuft noch: Uhr und Wertung ruhen. */
  private talk = false;
  private picked: number | null = null;
  /** Am Startpunkt schon wegen der Fahndung abgewiesen (Meldung einmal je Besuch). */
  private refused = false;
  /** Zusatz zum Zieltext (Verdacht, übrige Gegner, Anführer). */
  private note = '';
  /** Zwischenstand, ab dem es nach dem Scheitern oder nach dem Laden weitergeht. */
  private resume: Mid | null = null;
  /** Aktuelles Ziel für Marker und HUD. */
  mark: { x: number; z: number; radius: number; text: string } | null = null;

  /** Anzahl vollständiger Durchläufe (nur bei loop = true). */
  rounds = 0;

  /** Gespeicherter Fortschritt, bis die Kapitel da sind (siehe `setChapters`). */
  private saved: number;

  private loop: boolean;
  private choices: Choices;

  /** `opts`: true = Endlosschleife (Nebenaufträge), sonst Einstellungen des Strangs. */
  constructor(index: number, private chapters: Chapter[] = [], private opts: boolean | StoryOpts = {}) {
    const op = typeof opts === 'boolean' ? { loop: opts } : opts, mid = op.mid;
    this.opts = op;
    this.loop = !!op.loop;
    this.choices = op.choices ?? {};
    this.saved = index;
    this.index = index;
    if (chapters.length) this.setChapters(chapters);
    const ch = this.chapter;
    if (ch && mid && mid.o > 0 && mid.o < ch.objectives.length) this.resume = { ...mid, o: restartAt(ch, mid.o) };
    if (!this.resume?.o) this.resume = null;
  }

  /** Kapitel setzen (nachgeladen); bis dahin bleibt der Fortschritt unverändert und `update` tut nichts. */
  setChapters(chapters: Chapter[]) {
    this.chapters = chapters;
    let index = this.saved;
    if (this.loop) { this.rounds = Math.floor(index / chapters.length); index = index % chapters.length; }
    this.index = Math.min(index, chapters.length);
    this.phase = this.index >= chapters.length ? 'done' : 'offer';
  }

  /** Anzahl der Kapitel (0, solange sie nicht geladen sind). */
  get total() { return this.chapters.length; }
  /** Kapitel geladen? */
  get ready() { return this.chapters.length > 0; }

  /** Fortschritt für den Spielstand (bei loop inkl. Durchläufe). */
  get progress() { return this.ready ? this.rounds * this.chapters.length + this.index : this.saved; }
  /** Zwischenstand für den Spielstand (nur mitten im Kapitel). */
  get mid(): Mid | null { return this.phase === 'play' || this.phase === 'offer' ? this.resume : null; }
  /** Wiederholte Durchläufe zahlen mehr, aber höchstens das Doppelte (sonst wächst das Geld ohne Grenze). */
  private get mult() { return 1 + 0.25 * Math.min(this.rounds, 4); }

  get chapter(): Chapter | null { return this.index < this.chapters.length ? this.chapters[this.index] : null; }
  /** Aktuelles Ziel (nur während des Spielens). */
  get objective(): Objective | null { return this.phase === 'play' ? this.chapter?.objectives[this.obj] ?? null : null; }
  get time() { return this.timeLeft; }
  get hasTimer() { return this.phase === 'play' && this.timeLeft > 0; }

  /** Bei Misserfolg Fahrzeuge entfernen, bei Erfolg nur freigeben (der Spieler sitzt evtl. noch drin). */
  private cleanup(keep = false): Cmd[] {
    const out: Cmd[] = [...this.tags].map((tag) => ({ cmd: keep ? 'release' as const : 'despawn' as const, tag }));
    this.tags.clear();
    return out;
  }

  private begin(obj: number) {
    this.obj = obj;
    this.entered = false; this.waiting = false; this.talk = false; this.spotted = false;
    this.timeLeft = 0; this.held = 0; this.meter = 0; this.lost = 0; this.note = ''; this.picked = null;
  }

  /** Mission abbrechen: Fahrzeuge und Figuren entfernen; weiter ab dem letzten Zwischenstand, sonst Kapitel von vorn. */
  fail(reason?: string): Cmd[] {
    if (this.phase !== 'play' && this.phase !== 'intro') return [];
    const ch = this.chapter!, o = this.phase === 'play' && (this.opts as StoryOpts).checkpoints !== false ? restartAt(ch, this.obj) : 0;
    if (o === 0) this.resume = null;
    else if (this.resume?.o !== o) { const at = this.markOf(ch, o); this.resume = { o, ...at }; }
    this.phase = 'offer';
    this.begin(0);
    const what = this.loop ? 'AUFTRAG' : 'KAPITEL';
    return [...this.cleanup(), { cmd: 'banner', text: `${reason ?? `${what} GESCHEITERT`}${this.resume ? ' · WEITER AB ZWISCHENSTAND' : ''}` }];
  }

  /** Wo man Ziel `o` wieder aufnimmt: am Ort des vorigen Ziels, sonst am Ort selbst, sonst am Start. */
  private markOf(ch: Chapter, o: number): { x: number; z: number } {
    for (let k = o - 1; k >= 0; k--) {
      const p = ch.objectives[k];
      if (p.type === 'tail' || p.type === 'escort') return cellPos(p.to);
      if ('x' in p || 'ci' in p) { if (p.type !== 'goto' || !(p.flying || p.boat)) return cellPos(p as Pt); }
    }
    return cellPos(ch.start);
  }

  /** Antwort auf eine Entscheidung (Auswahlmenü). */
  choose(i: number) { this.picked = i; }

  update(dt: number, c: StoryCtx): Cmd[] {
    const ch = this.chapter;
    this.mark = null;
    if (!ch) return [];
    const out: Cmd[] = [];

    if (this.phase === 'offer') {
      const s = this.resume ?? cellPos(ch.start);
      this.mark = { x: s.x, z: s.z, radius: 4, text: ch.title };
      const here = dist(c.px, c.pz, s.x, s.z) < 4;
      if (!here) this.refused = false;
      else if (ch.clean && c.stars > 0 && !this.refused) { this.refused = true; out.push({ cmd: 'banner', text: 'ERST DIE POLIZEI ABSCHÜTTELN' }); }
      if (here && !c.dialogueActive && !c.interiorKind && !(ch.clean && c.stars > 0)) {
        if (this.resume) { this.phase = 'play'; this.begin(this.resume.o); this.skip(ch); this.retry = true; out.push({ cmd: 'banner', text: 'ZWISCHENSTAND' }); return out; }
        this.phase = 'intro';
        this.waiting = true;
        out.push({ cmd: 'say', lines: this.spoken(ch.intro) });
      }
      return out;
    }

    if (this.phase === 'intro' || this.phase === 'outro') {
      if (this.waiting && !c.dialogueActive) {
        this.waiting = false;
        if (this.phase === 'intro') { this.phase = 'play'; this.begin(0); this.skip(ch); }
        else {
          const pay = Math.round(ch.reward * this.mult * (ch.anteil?.find((a) => applies(a.when, this.choices))?.k ?? 1));
          out.push({ cmd: 'money', amount: pay }, { cmd: 'banner', text: `${ch.title.split(':')[0].toUpperCase()} ABGESCHLOSSEN  +${money(pay)}` });
          out.push(...this.cleanup(true));
          this.resume = null;
          this.index++;
          if (this.loop && this.index >= this.chapters.length) { this.index = 0; this.rounds++; }
          this.phase = this.index >= this.chapters.length ? 'done' : 'offer';
          this.timeLeft = 0;
        }
      }
      return out;
    }

    if (this.phase !== 'play') return out;
    const o = ch.objectives[this.obj];
    const next = () => {
      const from = 'x' in o || 'ci' in o ? cellPos(('to' in o ? o.to : o) as Pt) : null;
      this.begin(this.obj + 1);
      this.skip(ch);
      // Zwischenstand merken: am Ort des erledigten Ziels, sonst da, wo der Spieler gerade steht
      if ((this.opts as StoryOpts).checkpoints !== false && this.obj < ch.objectives.length && restartAt(ch, this.obj) === this.obj) {
        const p = from && (o.type === 'goto' || o.type === 'enter' || o.type === 'hold' || dist(from.x, from.z, c.px, c.pz) < 40) ? from : { x: c.px, z: c.pz };
        this.resume = { o: this.obj, x: p.x, z: p.z };
      }
    };

    if (!this.entered && c.dialogueActive) return out; // die Antwort auf eine Entscheidung läuft noch
    if (!this.entered) {
      this.entered = true;
      this.armed = 0;
      if (o.radio) out.push({ cmd: 'banner', text: o.radio });
      if (o.nav && ('x' in o || 'ci' in o)) out.push({ cmd: 'route', ...cellPos(o as Pt) });
      if (o.type !== 'choice' || !o.say?.length) out.push(...this.stage(o)); // eine Frage kommt erst nach dem Gespräch dazu
      this.retry = false;
      if (o.timeLimit) this.timeLeft = o.timeLimit;
      if (o.say?.length) { out.push({ cmd: 'say', lines: this.spoken(o.say) }); this.talk = true; return out; }
    }
    if (this.talk) {
      if (c.dialogueActive) return out;
      this.talk = false;
      if (o.type === 'choice') return [...out, ...this.stage(o)];
    }

    if ((o.type === 'steal' || o.type === 'deliver') && c.wrecked(o.tag)) {
      return [...out, ...this.fail()];
    }
    if (this.timeLeft > 0) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) return [...out, ...this.fail(this.loop ? undefined : 'ZEIT ABGELAUFEN')];
    }
    this.step(dt, o, c, out, next);

    if (this.obj >= ch.objectives.length && this.phase === 'play') {
      this.phase = 'outro';
      this.waiting = true;
      this.resume = null;
      const say = out.find((x) => x.cmd === 'say'), lines = this.spoken(ch.outro);
      if (say) say.lines = [...say.lines, ...lines]; else out.push({ cmd: 'say', lines }); // Antwort auf die letzte Entscheidung zuerst
    }
    return out;
  }

  /** Ziel wurde nach einem Zwischenstand neu begonnen. */
  private retry = false;
  private spoken(lines: readonly Line[]) { return lines.filter((l) => applies(l.when, this.choices)); }
  /** Ziele überspringen, die nach früheren Entscheidungen nicht gelten. */
  private skip(ch: Chapter) { while (this.obj < ch.objectives.length && !applies(ch.objectives[this.obj].when, this.choices)) this.obj++; }

  /** Was zu Beginn eines Ziels entsteht: Fahrzeuge, Wachen, Gegner, Fahndung, Auswahl. */
  private stage(o: Objective): Cmd[] {
    const gang = (list: readonly GangMember[]) => list.filter((m) => applies(m.when, this.choices));
    switch (o.type) {
      case 'steal': case 'destroy': this.tags.add(o.tag); return [{ cmd: 'spawn', tag: o.tag, spec: o.spec, ...cellPos(o), ...(o.type === 'steal' && o.h !== undefined ? { h: o.h } : {}) }];
      case 'escape': {
        const heat = o.heat || (this.retry ? RETRY_HEAT : 0);
        return heat > 0 ? [{ cmd: 'heat', amount: heat }] : [];
      }
      case 'tail': case 'escort': case 'chase':
        this.tags.add(o.tag);
        return [{ cmd: 'actor', tag: o.tag, def: { kind: 'car', mode: o.type === 'chase' ? 'flee' : o.type, spec: o.spec, ...cellPos(o), to: o.type === 'chase' ? null : cellPos(o.to), raiders: o.type === 'escort' ? o.raiders ?? 0 : 0 } }];
      case 'sneak': case 'fight':
        this.tags.add(o.tag);
        return [{ cmd: 'actor', tag: o.tag, def: { kind: 'gang', mood: o.type === 'sneak' ? 'guard' : 'hostile', list: gang(o.gang), ...(o.type === 'fight' && o.cars ? { cars: o.cars } : {}) } }];
      case 'photo':
        if (!o.gang || !o.group) return [];
        this.tags.add(o.group);
        return [{ cmd: 'actor', tag: o.group, def: { kind: 'gang', mood: 'meeting', list: gang(o.gang) } }];
      case 'choice': return [{ cmd: 'choose', title: o.title, text: o.text, options: o.options }];
      default: return [];
    }
  }

  /** Ein Bild des laufenden Ziels. */
  private step(dt: number, o: Objective, c: StoryCtx, out: Cmd[], next: () => void) {
    const at = (p: { x: number; z: number }, radius: number) => { this.mark = { x: p.x, z: p.z, radius, text: o.text }; };
    switch (o.type) {
      case 'goto': {
        const p = cellPos(o);
        at(p, o.radius);
        if (dist(c.px, c.pz, p.x, p.z) < o.radius && (!o.flying || c.flying) && (!o.boat || c.boating)) next();
        break;
      }
      case 'enter':
        at(cellPos(o), 3);
        if (c.interiorKind === o.kind) next();
        break;
      case 'hold':
        if (c.interiorKind === o.kind) this.held += dt; else at(cellPos(o), 3);
        if (this.held >= o.seconds) { if (o.heat) out.push({ cmd: 'heat', amount: o.heat }); next(); }
        break;
      case 'fly': if (c.flying) next(); break;
      case 'altitude': if (c.flying && (c.altitude ?? 0) >= o.min) next(); break;
      case 'steal':
        at(c.tagPos(o.tag) ?? cellPos(o), 4);
        if (c.drivingTag === o.tag) { if (o.heat) out.push({ cmd: 'heat', amount: o.heat }); next(); }
        break;
      case 'deliver': {
        const p = cellPos(o);
        at(p, o.radius);
        if (c.drivingTag === o.tag && dist(c.px, c.pz, p.x, p.z) < o.radius) next();
        break;
      }
      case 'escape':
        this.armed += dt;
        if (c.stars === 0 && this.armed > 1.5) next();
        break;
      case 'destroy':
        at(c.tagPos(o.tag) ?? cellPos(o), 4);
        if (c.wrecked(o.tag)) next();
        break;
      case 'tail': case 'escort': case 'chase': this.stepCar(dt, o, c, out, next); break;
      case 'sneak': case 'fight': {
        const a = c.actor?.(o.tag);
        if (!a) break; // Darsteller werden noch geladen
        if (o.type === 'fight') {
          at(a.alive ? a : cellPos(o), 3);
          this.note = a.boss ? `${a.boss.name}: ${Math.max(1, Math.round(a.boss.k * 100))} %` : `noch ${a.alive}`;
          if (a.alive === 0) next();
          break;
        }
        const p = cellPos(o);
        at(p, o.radius);
        if (a.alert >= 1 && !this.spotted) { this.spotted = true; out.push({ cmd: 'banner', text: 'ENTDECKT!' }); }
        this.note = this.spotted ? (a.alive ? 'entdeckt: wehr dich oder renn durch' : '') : a.alert > 0.02 ? `Entdeckung ${Math.round(a.alert * 100)} %` : 'unbemerkt (C: ducken)';
        if (dist(c.px, c.pz, p.x, p.z) < o.radius) {
          if (!this.spotted && o.bonus) out.push({ cmd: 'money', amount: o.bonus }, { cmd: 'banner', text: `UNENTDECKT  +${money(o.bonus)}` });
          next();
        }
        break;
      }
      case 'photo': {
        const p = (o.of ? c.actor?.(o.of) : null) ?? cellPos(o), d = dist(c.px, c.pz, p.x, p.z);
        at(p, 3);
        this.note = d > o.dist ? 'näher heran' : 'E: Foto';
        if (c.shutter?.(p.x, p.z, o.dist)) next();
        break;
      }
      case 'choice': {
        const opt = this.picked === null ? undefined : o.options[this.picked];
        if (!opt) { // Menü ohne Antwort geschlossen (Esc): gleich noch einmal fragen
          this.armed += dt;
          if (this.armed > 0.8) { this.armed = 0; out.push(...this.stage(o)); }
          break;
        }
        this.choices[o.choice] = opt.id;
        if (opt.money) out.push({ cmd: 'money', amount: opt.money });
        if (opt.heat) out.push({ cmd: 'heat', amount: opt.heat });
        if (opt.bounty) out.push({ cmd: 'bounty', amount: opt.bounty });
        if (opt.effekt) out.push({ cmd: 'effekt', id: opt.effekt });
        next();
        if (opt.say?.length) out.push({ cmd: 'say', lines: this.spoken(opt.say) });
        break;
      }
    }
  }

  /** Fahrende Ziele: Beschatten, Geleitschutz, Jagd. */
  private stepCar(dt: number, o: Extract<Objective, { type: 'tail' | 'escort' | 'chase' }>, c: StoryCtx, out: Cmd[], next: () => void) {
    const a = c.actor?.(o.tag);
    if (!a) return;
    const d = dist(c.px, c.pz, a.x, a.z), lose = (reason: string) => { out.push(...this.fail(reason)); };
    this.mark = { x: a.x, z: a.z, radius: 3, text: o.text };
    if (o.type === 'escort') {
      if (a.out) return lose('DER WAGEN IST ZERSTÖRT');
      if (a.waiting) this.note = 'er wartet auf dich';
      else this.note = a.alive ? `${a.alive} Verfolger` : '';
      if (a.arrived) next();
      return;
    }
    const far = o.far ?? (o.type === 'tail' ? TAIL_FAR : CHASE_FAR);
    this.lost = d > far && !a.waiting ? this.lost + dt : 0; // solange er wartet, darf man erst hinfahren
    if (this.lost > (o.type === 'tail' ? TAIL_LOST : CHASE_LOST)) return lose(o.type === 'tail' ? 'ZIEL VERLOREN' : 'ENTKOMMEN');
    if (o.type === 'chase') {
      this.note = d > far && !a.waiting ? 'er entkommt!' : '';
      if (a.out) next();
      return;
    }
    if (a.out) return lose('DAS ZIEL IST AUSGEFALLEN');
    const near = o.near ?? TAIL_NEAR;
    this.meter = Math.max(0, Math.min(1, this.meter + (d < near && !a.arrived && !a.waiting ? dt * (0.2 + 0.5 * (1 - d / near)) : -dt * 0.12)));
    if (this.meter >= 1 || a.alert >= 1) return lose('AUFGEFLOGEN');
    this.note = d > far && !a.waiting ? 'du verlierst ihn!' : this.meter > 0.02 ? `Verdacht ${Math.round(this.meter * 100)} %` : '';
    if (a.arrived) next();
  }

  /** Text des aktuellen Ziels für das HUD. */
  get objectiveText(): string {
    const ch = this.chapter;
    if (!ch) return '';
    if (this.phase === 'offer') { const m = (this.opts as StoryOpts).marker ?? 'lila'; return `${ch.title}: ${this.resume ? 'weiter ab Zwischenstand am' : 'zum'} ${m} Marker${this.resume ? '' : ' gehen'}`; }
    if (this.phase === 'play') {
      const o = ch.objectives[this.obj];
      if (o?.type === 'hold') return `${o.text} · noch ${Math.max(0, Math.ceil(o.seconds - this.held))} s`;
      if (o?.type === 'choice') return o.title;
      return o ? o.text + (this.note ? ` · ${this.note}` : '') : '';
    }
    return '';
  }
}
