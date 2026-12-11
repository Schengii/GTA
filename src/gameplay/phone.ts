import type { DispatchKind } from '../traffic/dispatch';
import { money } from '../ui/html';

/** Handy: Seiten mit Einträgen; ein Eintrag öffnet eine Unterseite oder liefert eine Meldung. */
export interface PhoneItem { label: string; hint?: string; /** Überschrift, unter der der Eintrag steht */ group?: string; run: () => string | PhonePage | void }
export interface PhonePage { title: string; items: PhoneItem[]; /** Seite neu aufbauen (aktuelle Zahlen, Ziele), wenn sie wieder angezeigt wird */ rebuild?: () => PhonePage }

export interface NavTarget { label: string; x: number; z: number; dist: number }

/** Was das Handy vom Spiel braucht (main.ts reicht seinen Zustand durch). */
export interface PhoneEnv {
  money: () => number;
  bank: () => number;
  stars: () => number;
  /** Notruf absetzen; liefert die Meldung für den Spieler. */
  emergency: (kind: DispatchKind) => string;
  /** Schnellreise per Taxi zur Markierung. */
  taxiToWaypoint: () => string;
  /** Eigenen Wagen (zuletzt gefahren) an den Bordstein holen. */
  fetchCar: () => string;
  deposit: (amount: number | 'all') => string;
  withdraw: (amount: number | 'all') => string;
  /** Ziele für das Navi (Zuhause, Tankstelle, Krankenhaus, Wache nach Entfernung, danach Militärbasis und Flughafen). */
  navTargets: () => NavTarget[];
  setWaypoint: (x: number, z: number, label: string) => string;
  clearWaypoint: () => string;
  /** Kontakt um einen Auftrag bitten (Markierung wird gesetzt); liefert seine Antwort. */
  requestJob: (contact: string) => string;
  /** Tierfoto in Blickrichtung (gameplay/photo.ts); liefert die Meldung. */
  photo: () => string;
  /** Hinweis zur Kamera (Album-Stand). */
  photoHint: () => string;
  /** Angeln (gameplay/fishing.ts): Angel auswerfen, liefert die Meldung. */
  fish?: () => string;
  fishHint?: () => string;
  /** Tagesziele (gameplay/dailyGoals.ts): Zeilen mit Text und Stand. */
  goals?: () => { label: string; hint: string }[];
  /** Fotomodus (ui/photoFilter.ts): Bildschirmfoto mit dem gewählten Filter speichern bzw. Filter wechseln; liefern die Meldung. */
  shot?: () => string;
  cycleFilter?: () => string;
  filterName?: () => string;
  /** Erfolge (gameplay/achievements.ts): Zeilen mit Name und Stand. */
  achievements?: () => { label: string; hint: string }[];
}

/** Kontakte, die per SMS Aufträge schicken: Bonus auf die Belohnung, Wartezeit bis zum nächsten Auftrag (Spielsekunden), Fahndungshitze bei heißer Ware. */
export interface JobContact { name: string; role: string; bonus: number; cooldown: number; heat: number; text: string }
export const JOB_CONTACTS: JobContact[] = [
  { name: 'Tony', role: 'Taxi-Kumpel', bonus: 1.25, cooldown: 90, heat: 0, text: 'Hab was für dich, steht auf der Karte. Beeil dich.' },
  { name: 'Lena', role: 'Kurierin', bonus: 1.4, cooldown: 150, heat: 0, text: 'Eilige Lieferung. Wer schneller ist, kassiert mehr.' },
  { name: 'Vince', role: 'Hehler', bonus: 1.8, cooldown: 240, heat: 3, text: 'Heiße Ware. Zahlt gut, aber die Bullen wissen Bescheid.' },
];

/** Auftragsvergabe per SMS: je Kontakt eine Wartezeit; nie zwei Aufträge gleichzeitig. */
export function createJobBoard() {
  const readyAt = new Map<string, number>();
  return {
    /** now = Spielzeit in Sekunden, busy = es läuft schon ein Auftrag. */
    request(name: string, now: number, busy: boolean): { ok: boolean; msg: string; contact?: JobContact } {
      const c = JOB_CONTACTS.find((q) => q.name === name);
      if (!c) return { ok: false, msg: 'Kontakt unbekannt.' };
      if (busy) return { ok: false, msg: `${c.name}: Du hast doch schon einen Auftrag.` };
      const t = readyAt.get(name) ?? 0;
      if (now < t) return { ok: false, msg: `${c.name}: Ruf in ${Math.ceil(t - now)} s noch mal an, gerade nichts frei.` };
      readyAt.set(name, now + c.cooldown);
      return { ok: true, msg: `${c.name}: ${c.text}`, contact: c };
    },
    /** Wartezeit in Sekunden (0 = bereit). */
    wait(name: string, now: number) { return Math.max(0, Math.ceil((readyAt.get(name) ?? 0) - now)); },
  };
}

/** Taxipreis nach Luftlinie: 1 $ je 12 m, mindestens 15 $. */
export function taxiFare(dist: number) { return Math.max(15, Math.round(dist / 12)); }
/** Preis fürs Holen des Wagens. */
export const FETCH_FEE = 50;

const fmt = (m: number) => m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;

/** Startseite: höchstens neun Einträge, damit jeder über eine Ziffer erreichbar ist. */
export function phoneHome(env: PhoneEnv): PhonePage {
  const service = 'Unterwegs', money_ = 'Geld & Jobs', fun = 'Freizeit';
  return {
    title: 'Handy',
    items: [
      { group: service, label: 'Notruf', hint: '110 · 112 · Feuerwehr', run: () => emergencyPage(env) },
      { group: service, label: 'Taxi', hint: 'zur Markierung auf der Karte', run: () => env.taxiToWaypoint() },
      { group: service, label: 'Wagen holen', hint: `${money(FETCH_FEE)}`, run: () => env.fetchCar() },
      { group: money_, label: 'Bank', hint: `Konto ${money(env.bank())}`, run: () => bankPage(env) },
      { group: money_, label: 'Aufträge', hint: 'Tony · Lena · Vince per SMS', run: () => jobsPage(env) },
      { group: money_, label: 'Navi', hint: 'Zuhause, Tankstelle, Wache, Basis, Flughafen', run: () => navPage(env) },
      { group: fun, label: 'Kamera', hint: env.photoHint(), run: () => (env.shot ? cameraPage(env) : env.photo()) },
      ...(env.achievements || env.goals ? [{ group: fun, label: 'Ziele', hint: 'Tagesziele · Erfolge', run: () => aimsPage(env) }] : []),
      ...(env.fish ? [{ group: fun, label: 'Angeln', hint: env.fishHint?.() ?? 'am Wasser', run: () => env.fish!() }] : []),
    ],
  };
}

function cameraPage(env: PhoneEnv): PhonePage {
  return {
    rebuild: () => cameraPage(env),
    title: 'Kamera',
    items: [
      { label: 'Tierfoto', hint: env.photoHint(), run: () => env.photo() },
      { label: 'Foto speichern', hint: `Filter: ${env.filterName?.() ?? 'Normal'}`, run: () => env.shot!() },
      { label: 'Fotofilter wechseln', hint: env.filterName?.() ?? 'Normal', run: () => env.cycleFilter?.() ?? '' },
    ],
  };
}

function aimsPage(env: PhoneEnv): PhonePage {
  return {
    title: 'Ziele',
    items: [
      ...(env.goals ? [{ label: 'Tagesziele', hint: 'drei Ziele pro Spieltag', run: () => goalsPage(env) }] : []),
      ...(env.achievements ? [{ label: 'Erfolge', hint: 'Ziele und Prämien', run: () => achievementsPage(env) }] : []),
    ],
  };
}

function emergencyPage(env: PhoneEnv): PhonePage {
  return {
    rebuild: () => emergencyPage(env),
    title: 'Notruf',
    items: [
      { label: 'Polizei (110)', hint: env.stars() > 0 ? 'Achtung: du wirst gesucht!' : 'Streife kommt', run: () => env.emergency('police') },
      { label: 'Rettungswagen (112)', hint: '$150, heilt dich', run: () => env.emergency('ambulance') },
      { label: 'Feuerwehr', hint: 'löscht Brände in der Nähe', run: () => env.emergency('fire') },
    ],
  };
}

function bankPage(env: PhoneEnv): PhonePage {
  return {
    rebuild: () => bankPage(env),
    title: `Bank · Konto ${money(env.bank())} · Bar ${money(env.money())}`,
    items: [
      { label: 'Einzahlen $100', run: () => env.deposit(100) },
      { label: 'Alles einzahlen', run: () => env.deposit('all') },
      { label: 'Abheben $100', run: () => env.withdraw(100) },
      { label: 'Alles abheben', run: () => env.withdraw('all') },
    ],
  };
}

function jobsPage(env: PhoneEnv): PhonePage {
  return {
    rebuild: () => jobsPage(env),
    title: 'Aufträge · Kontakte',
    items: JOB_CONTACTS.map((c) => ({ label: `${c.name} (${c.role})`, hint: `+${Math.round((c.bonus - 1) * 100)} % Belohnung${c.heat ? ' · heiß' : ''}`, run: () => env.requestJob(c.name) })),
  };
}

function achievementsPage(env: PhoneEnv): PhonePage {
  const items: PhoneItem[] = (env.achievements?.() ?? []).map((a) => ({ label: a.label, hint: a.hint, run: () => a.hint }));
  return { title: 'Erfolge', items, rebuild: () => achievementsPage(env) };
}

function goalsPage(env: PhoneEnv): PhonePage {
  const items: PhoneItem[] = (env.goals?.() ?? []).map((g) => ({ label: g.label, hint: g.hint, run: () => g.hint }));
  return { title: 'Tagesziele', items, rebuild: () => goalsPage(env) };
}

function navPage(env: PhoneEnv): PhonePage {
  const all = env.navTargets(), fixed = all.filter((t) => /Militärbasis|Flughafen/.test(t.label)), near = all.filter((t) => !fixed.includes(t)).slice(0, 7 - fixed.length);
  const items: PhoneItem[] = [...near, ...fixed].map((t) => ({ label: t.label, hint: fmt(t.dist), run: () => env.setWaypoint(t.x, t.z, t.label) }));
  items.push({ label: 'Markierung löschen', run: () => env.clearWaypoint() });
  return { title: 'Navi', items, rebuild: () => navPage(env) };
}

/** Bedienlogik: Seitenstapel, Auswahl per Ziffer, Meldung. Die Anzeige (ui/phone.ts) zeichnet nur `view()`. */
export class PhoneMenu {
  private stack: (() => PhonePage)[] = [];
  private msg = '';
  open = false;

  constructor(private env: PhoneEnv) {}

  show() { this.open = true; this.msg = ''; this.stack = [() => phoneHome(this.env)]; }
  hide() { this.open = false; this.stack = []; }
  back() { if (this.stack.length > 1) { this.stack.pop(); this.msg = ''; } else this.hide(); }

  view() {
    if (!this.open) return null;
    const page = this.stack[this.stack.length - 1]();
    return { title: page.title, items: page.items.map((i) => ({ label: i.label, hint: i.hint ?? '', group: i.group })), msg: this.msg, canGoBack: this.stack.length > 1 };
  }

  /** Eintrag 1..9 wählen. Liefert die Meldung (oder '' bei Unterseite). */
  choose(n: number): string {
    if (!this.open) return '';
    const page = this.stack[this.stack.length - 1]();
    const it = page.items[n - 1];
    if (!it) return '';
    const r = it.run();
    if (r && typeof r === 'object') { const sub = r; this.stack.push(() => (sub.rebuild ? sub.rebuild() : sub)); this.msg = ''; return ''; }
    this.msg = r ?? '';
    return this.msg;
  }
}
