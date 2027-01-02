import type { DispatchKind } from '../traffic/dispatch';
import type { FunkHandy } from '../bonn/funkverkehr';
import { money } from '../ui/html';

/**
 * Handy: Seiten mit Einträgen; ein Eintrag öffnet eine Unterseite oder liefert eine Meldung. Was eine Seite außer Einträgen zeigt
 * (Kontokarte, Wetter, Sprechblasen, Sucher der Kamera), steht als Daten in `hero`; gezeichnet wird in `ui/phone.ts`.
 */
export type AppIcon = 'call' | 'taxi' | 'car' | 'bank' | 'sms' | 'nav' | 'cam' | 'goal' | 'more' | 'sun' | 'music' | 'fish' | 'stats' | 'gear' | 'home' | 'funk';
export interface PhoneItem {
  label: string; hint?: string; /** Überschrift, unter der der Eintrag steht */ group?: string; icon?: AppIcon;
  /** Zahl im roten Punkt (ungelesen) */ badge?: number;
  /** Balken 0..1 (Zustand eines Wagens, Stand eines Ziels) */ bar?: number;
  run: () => string | PhonePage | void;
}
export type PhoneHero =
  | { kind: 'home'; money: string; weather: string; temp: number; line: string }
  | { kind: 'bank'; bank: string; cash: string; log: BankEntry[] }
  | { kind: 'weather'; state: WeatherState; temp: number; next: string }
  | { kind: 'chat'; name: string; msgs: PhoneMessage[] }
  | { kind: 'route'; label: string; dist: string; time: string }
  | { kind: 'music'; name: string; on: boolean }
  | { kind: 'camera'; filter: string; shots: string[] }
  | { kind: 'text'; text: string };
export interface PhonePage { title: string; icon?: AppIcon; hero?: PhoneHero; items: PhoneItem[]; /** Seite neu aufbauen (aktuelle Zahlen, Ziele), wenn sie wieder angezeigt wird */ rebuild?: () => PhonePage }

export interface NavTarget { label: string; x: number; z: number; dist: number }
export interface TravelTarget extends NavTarget { group: string }
export interface PhoneCar { name: string; /** Zustand 0..1 */ hp: number; dist: number; state: 'da' | 'garage' | 'wrack' | 'besetzt'; /** Kennzeichen */ plate?: string; /** Polizei sucht den Wagen (`plateWatch.ts`) */ hot?: boolean }
export interface WeatherState { rain: number; fog: number; dust: number; /** Uhrzeit 0..1 */ day: number; /** Niederschlag fällt als Schnee */ winter?: boolean; /** Sekunden bis zum nächsten Wechsel */ next: number }
export interface PhoneMessage { from: string; text: string; at: string; /** vom Spieler geschrieben */ mine?: boolean }
export interface BankEntry { text: string; amount: number }

/** Was das Handy vom Spiel braucht (main.ts reicht seinen Zustand durch). */
export interface PhoneEnv {
  money: () => number;
  bank: () => number;
  stars: () => number;
  /** Notruf absetzen; liefert die Meldung für den Spieler. */
  emergency: (kind: DispatchKind) => string;
  /** Schnellreise per Taxi zur Markierung. */
  taxiToWaypoint: () => string;
  /** Taxi zu einem festen Ziel; Fahrpreis dorthin. */
  taxiTo?: (x: number, z: number) => string;
  taxiPrice?: (x: number, z: number) => number;
  /** Eigenen Wagen an den Bordstein holen (ohne Nummer: den zuletzt gefahrenen). */
  fetchCar: (i?: number) => string;
  cars?: () => PhoneCar[];
  /** Punkte in Flensburg, Fahrverbot, abgeschleppte Wagen (Bonn) */
  licence?: () => string | null;
  /** Wagen auf der Karte markieren. */
  locateCar?: (i: number) => string;
  deposit: (amount: number | 'all') => string;
  withdraw: (amount: number | 'all') => string;
  /** Ziele für das Navi (Zuhause, Tankstelle, Krankenhaus, Wache nach Entfernung, danach Militärbasis und Flughafen). */
  navTargets: () => NavTarget[];
  /** Alle Orte der Karte nach Gruppen. */
  places?: () => TravelTarget[];
  /** Gesetzte Markierung mit Entfernung. */
  waypoint?: () => NavTarget | null;
  setWaypoint: (x: number, z: number, label: string) => string;
  clearWaypoint: () => string;
  /** Kontakt um einen Auftrag bitten (Markierung wird gesetzt); liefert seine Antwort. */
  requestJob: (contact: string) => string;
  /** Wartezeit eines Kontakts in Sekunden (0 = bereit). */
  jobWait?: (contact: string) => number;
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
  /** Letzte Fotos dieser Sitzung (kleine Bilder als Data-URL). */
  shots?: () => string[];
  /** Erfolge (gameplay/achievements.ts): Zeilen mit Name und Stand. */
  achievements?: () => { label: string; hint: string }[];
  weather?: () => WeatherState;
  /** Musik auch zu Fuß (audio/radio.ts). */
  music?: { name: () => string; on: () => boolean; toggle: () => void; next: () => void };
  /** Funk der Bonner Einsatzkräfte (`bonn/funkverkehr.ts`); null außerhalb Bonns. */
  funk?: () => FunkHandy | null;
  /** Zeilen der Spielstatistik. */
  stats?: () => [string, string][];
  /** Einstellungen des Geräts. */
  prefs?: { muted: () => boolean; toggleMute: () => void; wallpaper: () => string; nextWallpaper: () => void };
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

/** Nachrichten dieser Sitzung, je Absender ein Verlauf; ungelesene zählen als roter Punkt. */
export class Inbox {
  private threads = new Map<string, { msgs: PhoneMessage[]; unread: number }>();
  /** Neue Nachricht (für die Einblendung). */
  onNew: ((m: PhoneMessage) => void) | null = null;
  constructor(private clock: () => string) {}
  private thread(name: string) { let t = this.threads.get(name); if (!t) this.threads.set(name, t = { msgs: [], unread: 0 }); return t; }
  /** `quiet`: Antwort im offenen Verlauf, zählt nicht als ungelesen und blendet nichts ein. */
  add(from: string, text: string, quiet = false) {
    const t = this.thread(from), m = { from, text, at: this.clock() };
    t.msgs.push(m); if (t.msgs.length > 30) t.msgs.shift();
    if (!quiet) { t.unread++; this.onNew?.(m); }
  }
  sent(to: string, text: string) { this.thread(to).msgs.push({ from: to, text, at: this.clock(), mine: true }); }
  read(name: string) { const t = this.threads.get(name); if (t) t.unread = 0; }
  unread(name?: string) { return name === undefined ? [...this.threads.values()].reduce((n, t) => n + t.unread, 0) : this.threads.get(name)?.unread ?? 0; }
  messages(name: string): PhoneMessage[] { return this.threads.get(name)?.msgs ?? []; }
  /** Absender außer den Auftragskontakten, neueste zuerst. */
  others() { const own = new Set(JOB_CONTACTS.map((c) => c.name)); return [...this.threads].filter(([n]) => !own.has(n)).reverse().map(([n]) => n); }
}

/** Taxipreis nach Luftlinie: 1 € je 12 m, mindestens 15 €. */
export function taxiFare(dist: number) { return Math.max(15, Math.round(dist / 12)); }
/** Preis fürs Holen des Wagens. */
export const FETCH_FEE = 50;

const fmt = (m: number) => m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
/** Lufttemperatur (°C) nach Uhrzeit und Wetter: kühlste Stunde 4 Uhr, wärmste 16 Uhr. */
export const temperature = (w: WeatherState) => Math.round((w.winter ? 0 : 17) - (w.winter ? 3 : 7) * Math.cos((w.day - 1 / 6) * Math.PI * 2) - w.rain * (w.winter ? 1 : 5) - w.fog * 3 + w.dust * 4);
export function weatherText(w: WeatherState): string {
  if (w.dust > 0.4) return 'Sandsturm in der Wüste';
  if (w.fog > 0.4) return 'Nebel';
  if (w.winter && w.rain > 0.15) return w.rain > 0.6 ? 'Starker Schneefall' : 'Leichter Schneefall';
  if (w.rain > 0.6) return 'Starker Regen';
  if (w.rain > 0.15) return 'Leichter Regen';
  return w.day > 0.27 && w.day < 0.78 ? 'Sonnig' : 'Klare Nacht';
}

/** Startseite: höchstens neun Apps, damit jede über eine Ziffer erreichbar ist. */
export function phoneHome(env: PhoneEnv, inbox: Inbox): PhonePage {
  const w = env.weather?.(), goal = env.goals?.().find((g) => !g.hint.startsWith('erledigt'));
  return {
    title: 'Handy',
    ...(w ? { hero: { kind: 'home' as const, money: money(env.money()), weather: weatherText(w), temp: temperature(w), line: goal ? `${goal.label} · ${goal.hint}` : 'Alle Tagesziele erledigt' } } : {}),
    items: [
      { icon: 'call', label: 'Notruf', run: () => emergencyPage(env) },
      { icon: 'taxi', label: 'Taxi', run: () => taxiPage(env) },
      { icon: 'car', label: 'Garage', run: () => carsPage(env) },
      { icon: 'bank', label: 'Bank', run: () => bankPage(env, inbox) },
      { icon: 'sms', label: 'Nachrichten', badge: inbox.unread(), run: () => inboxPage(env, inbox) },
      { icon: 'nav', label: 'Navi', run: () => navPage(env) },
      { icon: 'cam', label: 'Kamera', run: () => (env.shot ? cameraPage(env) : env.photo()) },
      { icon: 'goal', label: 'Ziele', run: () => aimsPage(env) },
      { icon: 'more', label: 'Mehr', run: () => morePage(env) },
    ],
  };
}

function cameraPage(env: PhoneEnv): PhonePage {
  return {
    rebuild: () => cameraPage(env),
    title: 'Kamera', icon: 'cam', hero: { kind: 'camera', filter: env.filterName?.() ?? 'Normal', shots: env.shots?.() ?? [] },
    items: [
      { label: 'Tierfoto', hint: env.photoHint(), run: () => env.photo() },
      { label: 'Foto speichern', hint: 'als Bild auf den Computer', run: () => env.shot!() },
      { label: 'Fotofilter wechseln', hint: env.filterName?.() ?? 'Normal', run: () => env.cycleFilter?.() ?? '' },
    ],
  };
}

/** „3 / 5 · 200 €“ → 0,6; „erledigt“ → 1. */
const share = (hint: string) => { const m = /(\d+)\s*\/\s*(\d+)/.exec(hint); return hint.startsWith('erledigt') ? 1 : m && +m[2] > 0 ? Math.min(1, +m[1] / +m[2]) : undefined; };

function aimsPage(env: PhoneEnv): PhonePage {
  return {
    rebuild: () => aimsPage(env),
    title: 'Ziele', icon: 'goal',
    items: [
      ...(env.goals?.() ?? []).map((g): PhoneItem => ({ group: 'Heute', label: g.label, hint: g.hint, bar: share(g.hint), run: () => g.hint })),
      ...(env.achievements ? [{ group: 'Insgesamt', label: 'Erfolge', hint: achievedHint(env), run: () => achievementsPage(env) }] : []),
      ...(env.stats ? [{ group: 'Insgesamt', label: 'Statistik', hint: 'dein Spiel in Zahlen', run: () => statsPage(env) }] : []),
    ],
  };
}
const achievedHint = (env: PhoneEnv) => { const a = env.achievements!(); return `${a.filter((x) => x.label.startsWith('✓')).length} von ${a.length} geschafft`; };

function emergencyPage(env: PhoneEnv): PhonePage {
  return {
    rebuild: () => emergencyPage(env),
    title: 'Notruf', icon: 'call',
    items: [
      { label: 'Polizei (110)', hint: env.stars() > 0 ? 'Achtung: du wirst gesucht!' : 'Streife kommt', run: () => env.emergency('police') },
      { label: 'Rettungswagen (112)', hint: '150 €, heilt dich', run: () => env.emergency('ambulance') },
      { label: 'Feuerwehr', hint: 'löscht Brände in der Nähe', run: () => env.emergency('fire') },
    ],
  };
}

function taxiPage(env: PhoneEnv): PhonePage {
  const w = env.waypoint?.() ?? null, price = (x: number, z: number) => { const p = env.taxiPrice?.(x, z); return p === undefined ? '' : p === 0 ? 'gratis' : money(p); };
  const to = env.taxiTo;
  return {
    rebuild: () => taxiPage(env),
    title: 'Taxi', icon: 'taxi',
    items: [
      { label: 'Zur Markierung', hint: w ? `${fmt(w.dist)} · ${price(w.x, w.z)}` : 'erst auf der Karte (M) oder im Navi setzen', run: () => env.taxiToWaypoint() },
      ...(to ? env.navTargets().filter((t) => t.dist > 80).slice(0, 6).map((t): PhoneItem => ({ label: t.label, hint: `${fmt(t.dist)} · ${price(t.x, t.z)}`, run: () => to(t.x, t.z) })) : []),
      ...(to && env.places ? [{ label: 'Weitere Ziele', hint: 'alle Orte der Karte', run: () => placesPage(env, 'Taxi', 'taxi', (t) => price(t.x, t.z), (t) => to(t.x, t.z)) }] : []),
    ],
  };
}

const CAR_STATE = { da: '', garage: 'in der Garage', wrack: 'Totalschaden', besetzt: 'du sitzt drin' } as const;
function carsPage(env: PhoneEnv): PhonePage {
  const cars = env.cars?.() ?? [], licence = env.licence?.();
  return {
    rebuild: () => carsPage(env),
    title: 'Garage', icon: 'car',
    hero: cars.length ? undefined : { kind: 'text', text: 'Du hast noch keinen eigenen Wagen. Kauf dir einen im Autohaus.' },
    items: [
      ...(cars.length ? [{ label: 'Letzten Wagen holen', hint: money(FETCH_FEE), run: () => env.fetchCar() }] : []),
      ...cars.map((c, i): PhoneItem => ({ group: 'Deine Fahrzeuge', label: c.name, hint: `${c.hot ? 'gesucht! ' : ''}${CAR_STATE[c.state] || `${fmt(c.dist)} entfernt`}`, bar: c.hp, run: () => carPage(env, i) })),
      ...(licence ? [{ group: 'Führerschein', label: 'Punkte und Verbote', hint: licence, run: () => licence }] : []),
    ],
  };
}
function carPage(env: PhoneEnv, i: number): PhonePage {
  const c = env.cars?.()[i];
  if (!c) return { title: 'Garage', icon: 'car', hero: { kind: 'text', text: 'Der Wagen ist nicht mehr da.' }, items: [] };
  return {
    rebuild: () => carPage(env, i),
    title: c.name, icon: 'car',
    items: [
      { label: 'Herbringen lassen', hint: money(FETCH_FEE), run: () => env.fetchCar(i) },
      { label: 'Auf der Karte zeigen', hint: CAR_STATE[c.state] || `${fmt(c.dist)} entfernt`, run: () => env.locateCar?.(i) ?? '' },
      ...(c.plate ? [{ label: 'Kennzeichen', hint: `${c.plate}${c.hot ? ' · gesucht' : ''}`, run: () => (c.hot ? 'Die Polizei sucht den Wagen. Eine Neulackierung in der Werkstatt hilft.' : 'Nach dem Wagen sucht niemand.') }] : []),
      { label: 'Zustand', hint: `${Math.round(c.hp * 100)} %`, bar: c.hp, run: () => (c.hp > 0.7 ? 'Alles in Ordnung.' : c.hp > 0 ? 'Die Werkstatt repariert ihn für 150 €.' : 'Da hilft nur ein neuer Wagen.') },
    ],
  };
}

function bankPage(env: PhoneEnv, inbox: Inbox): PhonePage {
  return {
    rebuild: () => bankPage(env, inbox),
    title: 'Bank', icon: 'bank', hero: { kind: 'bank', bank: money(env.bank()), cash: money(env.money()), log: bankLog },
    items: [
      { label: 'Einzahlen 100 €', run: () => booked(env, () => env.deposit(100)) },
      { label: 'Alles einzahlen', run: () => booked(env, () => env.deposit('all')) },
      { label: 'Abheben 100 €', run: () => booked(env, () => env.withdraw(100)) },
      { label: 'Alles abheben', run: () => booked(env, () => env.withdraw('all')) },
      { label: 'Einzahlen 1.000 €', run: () => booked(env, () => env.deposit(1000)) },
      { label: 'Abheben 1.000 €', run: () => booked(env, () => env.withdraw(1000)) },
    ],
  };
}
/** Letzte Buchungen dieser Sitzung, neueste zuerst. */
const bankLog: BankEntry[] = [];
function booked(env: PhoneEnv, run: () => string): string {
  const before = env.bank(), msg = run(), d = env.bank() - before;
  if (d) { bankLog.unshift({ text: d > 0 ? 'Einzahlung' : 'Auszahlung', amount: d }); if (bankLog.length > 4) bankLog.pop(); }
  return msg;
}

function inboxPage(env: PhoneEnv, inbox: Inbox): PhonePage {
  const last = (n: string, empty: string) => { const m = inbox.messages(n).at(-1); return m ? (m.mine ? `Du: ${m.text}` : m.text) : empty; };
  return {
    rebuild: () => inboxPage(env, inbox),
    title: 'Nachrichten', icon: 'sms',
    items: [
      ...JOB_CONTACTS.map((c): PhoneItem => ({ group: 'Kontakte', label: `${c.name} (${c.role})`, badge: inbox.unread(c.name), hint: last(c.name, `+${Math.round((c.bonus - 1) * 100)} % Belohnung${c.heat ? ' · heiß' : ''}`), run: () => contactPage(env, inbox, c) })),
      ...inbox.others().map((n): PhoneItem => ({ group: 'Dienste', label: n, badge: inbox.unread(n), hint: last(n, ''), run: () => threadPage(inbox, n) })),
    ],
  };
}
function contactPage(env: PhoneEnv, inbox: Inbox, c: JobContact): PhonePage {
  inbox.read(c.name);
  const wait = env.jobWait?.(c.name) ?? 0;
  return {
    rebuild: () => contactPage(env, inbox, c),
    title: c.name, icon: 'sms', hero: { kind: 'chat', name: c.name, msgs: inbox.messages(c.name).slice(-6) },
    items: [{
      label: 'Auftrag anfragen', hint: wait > 0 ? `wieder in ${wait} s` : `+${Math.round((c.bonus - 1) * 100)} % Belohnung${c.heat ? ' · heiße Ware, gibt Fahndung' : ''}`,
      run: () => { inbox.sent(c.name, 'Hast du was für mich?'); const r = env.requestJob(c.name); inbox.add(c.name, r.replace(`${c.name}: `, ''), true); return r; },
    }],
  };
}
function threadPage(inbox: Inbox, name: string): PhonePage {
  inbox.read(name);
  return { rebuild: () => threadPage(inbox, name), title: name, icon: 'sms', hero: { kind: 'chat', name, msgs: inbox.messages(name).slice(-8) }, items: [] };
}

function achievementsPage(env: PhoneEnv): PhonePage {
  const items: PhoneItem[] = (env.achievements?.() ?? []).map((a) => ({ label: a.label, hint: a.hint, bar: a.label.startsWith('✓') ? 1 : share(a.hint), run: () => a.hint }));
  return { title: 'Erfolge', icon: 'goal', items, rebuild: () => achievementsPage(env) };
}
function statsPage(env: PhoneEnv): PhonePage {
  return { title: 'Statistik', icon: 'stats', items: env.stats!().map(([label, hint]) => ({ label, hint, run: () => `${label}: ${hint}` })), rebuild: () => statsPage(env) };
}

/** Fahrzeit bei Stadttempo (12 m/s Luftlinie). */
const eta = (d: number) => (d < 60 ? 'gleich da' : `rund ${Math.max(1, Math.round(d / 12 / 60))} min`);
function navPage(env: PhoneEnv): PhonePage {
  const all = env.navTargets(), fixed = all.filter((t) => /Militärbasis|Flughafen/.test(t.label)), near = all.filter((t) => !fixed.includes(t)).slice(0, 7 - fixed.length);
  const items: PhoneItem[] = [...near, ...fixed].map((t) => ({ label: t.label, hint: fmt(t.dist), run: () => env.setWaypoint(t.x, t.z, t.label) }));
  items.push({ label: 'Markierung löschen', run: () => env.clearWaypoint() });
  if (env.places) items.push({ label: 'Alle Orte', hint: 'nach Gruppen', run: () => placesPage(env, 'Navi', 'nav', (t) => fmt(t.dist), (t) => env.setWaypoint(t.x, t.z, t.label)) });
  const w = env.waypoint?.();
  return { title: 'Navi', icon: 'nav', hero: w ? { kind: 'route', label: w.label, dist: fmt(w.dist), time: eta(w.dist) } : undefined, items, rebuild: () => navPage(env) };
}

/** Orte nach Gruppen, dann die Orte der Gruppe nach Entfernung. */
function placesPage(env: PhoneEnv, title: string, icon: AppIcon, hint: (t: TravelTarget) => string, pick: (t: TravelTarget) => string): PhonePage {
  const groups = [...new Set(env.places!().map((t) => t.group))];
  const list = (g: string): PhonePage => ({
    rebuild: () => list(g), title: g, icon,
    items: env.places!().filter((t) => t.group === g).sort((a, b) => a.dist - b.dist).map((t) => ({ label: t.label, hint: hint(t), run: () => pick(t) })),
  });
  return { title, icon, items: groups.map((g) => ({ label: g, hint: `${env.places!().filter((t) => t.group === g).length} Orte`, run: () => list(g) })) };
}

function morePage(env: PhoneEnv): PhonePage {
  const m = env.music, p = env.prefs;
  return {
    rebuild: () => morePage(env),
    title: 'Mehr', icon: 'more',
    items: [
      ...(env.funk?.() ? [{ icon: 'funk' as const, label: 'Einsatzfunk', hint: funkHinweis(env.funk()!), run: () => funkPage(env) }] : []),
      ...(env.weather ? [{ icon: 'sun' as const, label: 'Wetter', hint: `${temperature(env.weather())} °C · ${weatherText(env.weather())}`, run: () => weatherPage(env) }] : []),
      ...(m ? [{ icon: 'music' as const, label: 'Musik', hint: m.on() ? m.name() : 'aus', run: () => musicPage(env) }] : []),
      ...(env.fish ? [{ icon: 'fish' as const, label: 'Angeln', hint: env.fishHint?.() ?? 'am Wasser', run: () => env.fish!() }] : []),
      ...(p ? [
        { icon: 'gear' as const, label: 'Hinweise', hint: p.muted() ? 'stumm' : 'an', run: () => { p.toggleMute(); return p.muted() ? 'Neue Nachrichten kommen jetzt stumm an.' : 'Neue Nachrichten werden eingeblendet.'; } },
        { icon: 'gear' as const, label: 'Hintergrund', hint: p.wallpaper(), run: () => { p.nextWallpaper(); return `Hintergrund: ${p.wallpaper()}`; } },
      ] : []),
    ],
  };
}

const funkHinweis = (f: FunkHandy) => (!f.an ? 'ausgeschaltet' : f.stellen.length ? `${f.stellen.length} ${f.stellen.length === 1 ? 'Einsatzstelle' : 'Einsatzstellen'}` : 'ruhig');
/** Einsatzfunk in Bonn: Stellen (Auswahl setzt die Markierung), eingesetzte Wagen mit Status, die letzten Sprüche. */
function funkPage(env: PhoneEnv): PhonePage {
  const f = env.funk?.() ?? null; if (!f) return { title: 'Einsatzfunk', icon: 'funk', hero: { kind: 'text', text: 'Den Funk der Einsatzkräfte empfängst du nur in Bonn.' }, items: [] };
  if (!f.an) return { title: 'Einsatzfunk', icon: 'funk', hero: { kind: 'text', text: 'Der Funk ist aus. In den Einstellungen kannst du ihn einschalten.' }, items: [] };
  const vor = (s: number) => (s < 60 ? `vor ${Math.max(1, Math.round(s))} s` : `vor ${Math.round(s / 60)} min`);
  return {
    rebuild: () => funkPage(env), title: 'Einsatzfunk', icon: 'funk', ...(f.stellen.length || f.einheiten.length ? {} : { hero: { kind: 'text' as const, text: 'Zurzeit ist keine Einsatzstelle gemeldet.' } }),
    items: [
      { label: 'Mithören', hint: f.filter, run: () => { f.weiter(); return funkPage(env); } },
      ...f.stellen.map((s): PhoneItem => ({ group: 'Einsatzstellen', label: `${s.name}: ${s.ort}`, hint: fmt(s.dist), run: () => env.setWaypoint(s.x, s.z, `${s.name} ${s.ort}`) })),
      ...f.einheiten.slice(0, 10).map((e): PhoneItem => ({ group: 'Wagen im Einsatz', label: `${e.name} · Status ${e.status}`, hint: `${e.tut} · ${fmt(e.dist)}`, run: () => `${e.name}: ${e.tut}, ${e.ort}.` })),
      ...f.zuletzt.map((s): PhoneItem => ({ group: 'Zuletzt im Funk', label: `${s.von}: ${s.text}`, hint: vor(s.vor), run: () => (s.ort ? env.setWaypoint(s.ort.x, s.ort.z, s.von) : `${s.von} an ${s.an}: ${s.text}`) })),
    ],
  };
}

/** Ein Spieltag dauert 600 s, eine Spielstunde also 25 s. */
const hours = (s: number) => { const h = Math.max(1, Math.round(s / 25)); return h === 1 ? 'in rund einer Stunde' : `in rund ${h} Stunden`; };
function weatherPage(env: PhoneEnv): PhonePage {
  const w = env.weather!();
  return {
    rebuild: () => weatherPage(env), title: 'Wetter', icon: 'sun', hero: { kind: 'weather', state: w, temp: temperature(w), next: `Neue Wetterlage ${hours(w.next)}` },
    items: [{ label: 'Fahrtipp', hint: w.rain > 0.15 ? (w.winter ? 'glatte Straße' : 'nasse Straße') : w.fog > 0.4 ? 'schlechte Sicht' : 'freie Fahrt', run: () => (w.rain > 0.15 ? (w.winter ? 'Auf Schnee wird der Bremsweg viel länger.' : 'Auf nasser Fahrbahn wird der Bremsweg länger.') : w.fog > 0.4 ? 'Im Nebel sieht dich auch die Polizei schlechter.' : 'Trocken und gute Sicht.') }],
  };
}
function musicPage(env: PhoneEnv): PhonePage {
  const m = env.music!;
  return {
    rebuild: () => musicPage(env), title: 'Musik', icon: 'music', hero: { kind: 'music', name: m.name(), on: m.on() },
    items: [
      { label: m.on() ? 'Anhalten' : 'Abspielen', run: () => { m.toggle(); return m.on() ? `Läuft: ${m.name()}` : 'Musik aus.'; } },
      { label: 'Nächster Sender', run: () => { m.next(); return `Läuft: ${m.name()}`; } },
    ],
  };
}

/** Einträge je Bildschirm; bei längeren Listen blättert die 9 weiter. */
export const PER_SCREEN = 9;
/** Bedienlogik: Seitenstapel, Auswahl per Ziffer, Meldung. Die Anzeige (ui/phone.ts) zeichnet nur `view()`. */
export class PhoneMenu {
  private stack: { page: () => PhonePage; from: number }[] = [];
  private msg = '';
  open = false;

  constructor(private env: PhoneEnv, readonly inbox = new Inbox(() => '')) {}

  show() { this.open = true; this.msg = ''; this.stack = [{ page: () => phoneHome(this.env, this.inbox), from: 0 }]; }
  hide() { this.open = false; this.stack = []; }
  back() { if (this.stack.length > 1) { this.stack.pop(); this.msg = ''; } else this.hide(); }
  home() { if (this.open) { this.stack.length = 1; this.msg = ''; } }

  /** Sichtbarer Ausschnitt der obersten Seite, bei langen Listen mit „Weiter“ an neunter Stelle. */
  private screen() {
    const top = this.stack[this.stack.length - 1], page = top.page(), n = page.items.length;
    if (n <= PER_SCREEN) { top.from = 0; return { page, items: page.items }; }
    if (top.from >= n) top.from = 0;
    const step = PER_SCREEN - 1, items = page.items.slice(top.from, top.from + step), pages = Math.ceil(n / step), at = Math.floor(top.from / step) + 1;
    while (items.length < step) items.push({ label: '', run: () => {} }); // „Weiter“ bleibt immer die 9
    items.push({ label: at < pages ? 'Weiter' : 'Zum Anfang', hint: `Seite ${at} von ${pages}`, run: () => { top.from = at < pages ? top.from + step : 0; } });
    return { page, items };
  }

  view() {
    if (!this.open) return null;
    const { page, items } = this.screen();
    return {
      title: page.title, icon: page.icon, hero: page.hero, home: this.stack.length === 1,
      items: items.map((i) => ({ label: i.label, hint: i.hint ?? '', group: i.group, ...(i.icon && { icon: i.icon }), ...(i.badge && { badge: i.badge }), ...(i.bar !== undefined && { bar: i.bar }) })),
      msg: this.msg, canGoBack: this.stack.length > 1,
    };
  }

  /** Eintrag 1..9 wählen. Liefert die Meldung (oder '' bei Unterseite). */
  choose(n: number): string {
    if (!this.open) return '';
    const it = this.screen().items[n - 1];
    if (!it) return '';
    const r = it.run();
    if (!this.open) return typeof r === 'string' ? r : ''; // der Eintrag hat das Handy geschlossen (Taxi)
    if (r && typeof r === 'object') { const sub = r; this.stack.push({ page: () => (sub.rebuild ? sub.rebuild() : sub), from: 0 }); this.msg = ''; return ''; }
    this.msg = r ?? '';
    return this.msg;
  }
}
