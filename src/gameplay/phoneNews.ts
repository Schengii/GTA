import { JOB_CONTACTS, type Inbox, type PhoneCar, type WeatherState } from './phone';
import { money } from '../ui/html';

/** Was im Spiel passiert und eine Nachricht wert ist (rein, einmal je Sekunde abgefragt). */
export interface NewsSources {
  playSeconds: () => number;
  jobWait: (contact: string) => number;
  goals: () => { label: string; hint: string }[];
  achievements: () => { label: string; hint: string }[];
  cars: () => PhoneCar[];
  weather: () => WeatherState;
  /** Bisherige Einnahmen der Unternehmen. */
  earned: () => number;
}

/** Einnahmen der Unternehmen kommen höchstens so oft (s) als Kontoauszug. */
export const STATEMENT_GAP = 180;
const READY: Record<string, string> = { Tony: 'Bin wieder am Start. Hab noch was für dich.', Lena: 'Neue Lieferung wartet. Zeit?', Vince: 'Hab frische Ware. Melde dich, aber leise.' };

export function createNews(inbox: Inbox, src: NewsSources) {
  let t = 0, first = true, greeted = false; const waited = new Set<string>(); let done = new Set<string>(), won = new Set<string>(), wrecks = new Set<string>(), sky = '', earned = 0, since = 0, day = '';
  const badSky = (w: WeatherState) => (w.dust > 0.5 ? 'dust' : w.fog > 0.5 ? 'fog' : w.rain > 0.7 ? 'rain' : '');
  return {
    update(dt: number) {
      if ((t += dt) < 1) return;
      since += t; t = 0;
      const goals = src.goals(), isDone = goals.filter((g) => g.hint.startsWith('erledigt')).map((g) => g.label), key = goals.map((g) => g.label).join('|');
      const names = src.achievements().filter((a) => a.label.startsWith('✓')).map((a) => a.label.slice(2)), dead = src.cars().filter((c) => c.state === 'wrack').map((c) => c.name), now = badSky(src.weather());
      if (first) { // Stand beim Start: nichts davon ist neu
        first = false; done = new Set(isDone); won = new Set(names); wrecks = new Set(dead); sky = now; earned = src.earned(); day = key; since = 0;
        return;
      }
      if (!greeted && src.playSeconds() > 25) { greeted = true; if (src.playSeconds() < 600) inbox.add('Tony', 'Moin! Wenn du Geld brauchst, schreib mir. Ich hab immer was zu fahren.'); }
      for (const c of JOB_CONTACTS) { // hatte keine Zeit, jetzt wieder
        const w = src.jobWait(c.name);
        if (w > 0) waited.add(c.name); else if (waited.delete(c.name)) inbox.add(c.name, READY[c.name] ?? 'Hab wieder was für dich.');
      }
      if (key !== day) { day = key; done = new Set(isDone); inbox.add('Tagesziele', `Neuer Tag, neue Ziele: ${goals.map((g) => g.label).join(', ')}.`); }
      for (const g of isDone) if (!done.has(g)) { done.add(g); inbox.add('Tagesziele', `Geschafft: ${g}.`); }
      for (const n of names) if (!won.has(n)) { won.add(n); inbox.add('Erfolge', `Freigeschaltet: ${n}.`); }
      for (const n of dead) if (!wrecks.has(n)) inbox.add('Versicherung', `Dein ${n} ist ein Totalschaden. Ersatz gibt es im Autohaus.`);
      wrecks = new Set(dead);
      if (now !== sky) { sky = now; if (now) inbox.add('Wetterdienst', now === 'rain' ? src.weather().winter ? 'Warnung: starker Schneefall. Es ist glatt.' : 'Warnung: Starkregen. Der Bremsweg wird länger.' : now === 'fog' ? 'Warnung: dichter Nebel. Fahr langsam.' : 'Warnung: Sandsturm in der Wüste. Kaum Sicht.'); }
      const got = src.earned() - earned;
      if (got > 0 && since >= STATEMENT_GAP) { inbox.add('Bank', `Einnahmen deiner Unternehmen: +${money(got)}.`); earned += got; since = 0; } else if (got < 0) earned = src.earned(); // neuer Spielstand
    },
  };
}
