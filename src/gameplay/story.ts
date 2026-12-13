import { CELL } from '../world/city';
import { ROAD_CENTER, intersectionCenter } from '../traffic/trafficAI';
import { money } from '../ui/html';

export interface Line { who: string; text: string }

type Cell = { ci: number; cj: number };
/** Kreuzung (Zelle) oder beliebiger Weltpunkt (für Orte außerhalb des Stadtrasters wie Flughafen und Basis). */
export type Pt = Cell | { x: number; z: number };
/** Zusätze je Ziel: Funkspruch beim Beginn; `nav` legt den Weg zum Zielort aufs Navi. */
export type Objective = ObjectiveKind & { radio?: string; nav?: boolean };
type ObjectiveKind =
  | ({ type: 'goto'; radius: number; text: string; /** nur gültig, wenn man gerade fliegt */ flying?: boolean; /** nur gültig, wenn man gerade ein Boot fährt */ boat?: boolean } & Pt)
  | ({ type: 'enter'; kind: string; text: string } & Pt)
  /** So lange im Innenraum `kind` bleiben (draußen ruht die Zeit); danach Fahndung `heat`, falls gesetzt. */
  | ({ type: 'hold'; kind: string; seconds: number; text: string; heat?: number } & Pt)
  | { type: 'fly'; text: string }
  | { type: 'altitude'; min: number; text: string }
  | ({ type: 'steal'; tag: string; spec: 'sport' | 'sedan' | 'van'; text: string; heat?: number } & Cell)
  | ({ type: 'deliver'; tag: string; radius: number; text: string; timeLimit?: number } & Pt)
  | { type: 'escape'; text: string; heat: number }
  | ({ type: 'destroy'; tag: string; spec: 'sport' | 'sedan' | 'van'; text: string } & Cell);

export interface Chapter {
  id: string;
  title: string;
  start: Pt;
  intro: Line[];
  objectives: Objective[];
  outro: Line[];
  reward: number;
}

/** Befehle der Story-Engine an das Spiel. */
export type Cmd =
  | { cmd: 'say'; lines: Line[] }
  | { cmd: 'spawn'; tag: string; spec: 'sport' | 'sedan' | 'van'; x: number; z: number }
  | { cmd: 'despawn'; tag: string }
  | { cmd: 'release'; tag: string }
  | { cmd: 'heat'; amount: number }
  | { cmd: 'money'; amount: number }
  | { cmd: 'route'; x: number; z: number }
  | { cmd: 'banner'; text: string };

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
}

export const cellPos = (c: Pt): { x: number; z: number } => ('x' in c ? { x: c.x, z: c.z } : intersectionCenter(c.ci, c.cj));
export const cellOf = (v: number) => Math.round((v - ROAD_CENTER) / CELL);
const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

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
  /** Aktuelles Ziel für Marker und HUD. */
  mark: { x: number; z: number; radius: number; text: string } | null = null;

  /** Anzahl vollständiger Durchläufe (nur bei loop = true). */
  rounds = 0;

  /** Gespeicherter Fortschritt, bis die Kapitel da sind (sie werden nachgeladen, siehe `setChapters`). */
  private saved: number;

  constructor(index: number, private chapters: Chapter[] = [], private loop = false) {
    this.saved = index;
    this.index = index;
    if (chapters.length) this.setChapters(chapters);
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
  /** Wiederholte Durchläufe zahlen mehr, aber höchstens das Doppelte (sonst wächst das Geld ohne Grenze). */
  private get mult() { return 1 + 0.25 * Math.min(this.rounds, 4); }

  get chapter(): Chapter | null { return this.index < this.chapters.length ? this.chapters[this.index] : null; }
  get time() { return this.timeLeft; }
  get hasTimer() { return this.phase === 'play' && this.timeLeft > 0; }

  /** Bei Misserfolg Fahrzeuge entfernen, bei Erfolg nur freigeben (der Spieler sitzt evtl. noch drin). */
  private cleanup(keep = false): Cmd[] {
    const out: Cmd[] = [...this.tags].map((tag) => ({ cmd: keep ? 'release' as const : 'despawn' as const, tag }));
    this.tags.clear();
    return out;
  }

  /** Mission abbrechen: Fahrzeuge entfernen, Kapitel von vorn anbieten. */
  fail(): Cmd[] {
    if (this.phase !== 'play' && this.phase !== 'intro') return [];
    this.phase = 'offer';
    this.obj = 0; this.entered = false; this.waiting = false; this.timeLeft = 0; this.held = 0;
    return [...this.cleanup(), { cmd: 'banner', text: 'KAPITEL GESCHEITERT' }];
  }

  update(dt: number, c: StoryCtx): Cmd[] {
    const ch = this.chapter;
    this.mark = null;
    if (!ch) return [];
    const out: Cmd[] = [];

    if (this.phase === 'offer') {
      const s = cellPos(ch.start);
      this.mark = { x: s.x, z: s.z, radius: 4, text: ch.title };
      if (dist(c.px, c.pz, s.x, s.z) < 4 && !c.dialogueActive) {
        this.phase = 'intro';
        this.waiting = true;
        out.push({ cmd: 'say', lines: ch.intro });
      }
      return out;
    }

    if (this.phase === 'intro' || this.phase === 'outro') {
      if (this.waiting && !c.dialogueActive) {
        this.waiting = false;
        if (this.phase === 'intro') { this.phase = 'play'; this.obj = 0; this.entered = false; }
        else {
          const pay = Math.round(ch.reward * this.mult);
          out.push({ cmd: 'money', amount: pay }, { cmd: 'banner', text: `${ch.title.split(':')[0].toUpperCase()} ABGESCHLOSSEN  +${money(pay)}` });
          out.push(...this.cleanup(true));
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
    const next = () => { this.obj++; this.entered = false; this.timeLeft = 0; this.held = 0; };

    if (!this.entered) {
      this.entered = true;
      this.armed = 0;
      if (o.radio) out.push({ cmd: 'banner', text: o.radio });
      if (o.nav && ('x' in o || 'ci' in o)) out.push({ cmd: 'route', ...cellPos(o as Pt) });
      if (o.type === 'steal' || o.type === 'destroy') {
        const p = cellPos(o);
        this.tags.add(o.tag);
        out.push({ cmd: 'spawn', tag: o.tag, spec: o.spec, x: p.x, z: p.z });
      } else if (o.type === 'escape') { if (o.heat > 0) out.push({ cmd: 'heat', amount: o.heat }); }
      else if (o.type === 'deliver' && o.timeLimit) this.timeLeft = o.timeLimit;
    }

    if ((o.type === 'steal' || o.type === 'deliver') && c.wrecked(o.tag)) {
      return [...out, ...this.fail()];
    }
    if (this.timeLeft > 0) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) return [...out, ...this.fail()];
    }

    if (o.type === 'goto') {
      const p = cellPos(o);
      this.mark = { x: p.x, z: p.z, radius: o.radius, text: o.text };
      if (dist(c.px, c.pz, p.x, p.z) < o.radius && (!o.flying || c.flying) && (!o.boat || c.boating)) next();
    } else if (o.type === 'enter') {
      const p = cellPos(o);
      this.mark = { x: p.x, z: p.z, radius: 3, text: o.text };
      if (c.interiorKind === o.kind) next();
    } else if (o.type === 'hold') {
      const p = cellPos(o);
      this.mark = c.interiorKind === o.kind ? null : { x: p.x, z: p.z, radius: 3, text: o.text };
      if (c.interiorKind === o.kind) this.held += dt;
      if (this.held >= o.seconds) { if (o.heat) out.push({ cmd: 'heat', amount: o.heat }); next(); }
    } else if (o.type === 'fly') {
      if (c.flying) next();
    } else if (o.type === 'altitude') {
      if (c.flying && (c.altitude ?? 0) >= o.min) next();
    } else if (o.type === 'steal') {
      const pos = c.tagPos(o.tag) ?? cellPos(o);
      this.mark = { x: pos.x, z: pos.z, radius: 4, text: o.text };
      if (c.drivingTag === o.tag) { if (o.heat) out.push({ cmd: 'heat', amount: o.heat }); next(); }
    } else if (o.type === 'deliver') {
      const p = cellPos(o);
      this.mark = { x: p.x, z: p.z, radius: o.radius, text: o.text };
      if (c.drivingTag === o.tag && dist(c.px, c.pz, p.x, p.z) < o.radius) next();
    } else if (o.type === 'escape') {
      this.armed += dt;
      this.mark = null;
      if (c.stars === 0 && this.armed > 1.5) next();
    } else if (o.type === 'destroy') {
      const pos = c.tagPos(o.tag) ?? cellPos(o);
      this.mark = { x: pos.x, z: pos.z, radius: 4, text: o.text };
      if (c.wrecked(o.tag)) next();
    }

    if (this.obj >= ch.objectives.length && this.phase === 'play') {
      this.phase = 'outro';
      this.waiting = true;
      out.push({ cmd: 'say', lines: ch.outro });
    }
    return out;
  }

  /** Text des aktuellen Ziels für das HUD. */
  get objectiveText(): string {
    const ch = this.chapter;
    if (!ch) return '';
    if (this.phase === 'offer') return `${ch.title}: zum lila Marker gehen`;
    if (this.phase === 'play') {
      const o = ch.objectives[this.obj];
      if (o?.type === 'hold') return `${o.text} · noch ${Math.max(0, Math.ceil(o.seconds - this.held))} s`;
      return o?.text ?? '';
    }
    return '';
  }
}
