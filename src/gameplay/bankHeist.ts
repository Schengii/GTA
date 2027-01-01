/**
 * Bankraub mit Crew (Endspiel nach der Hauptstory), nachgeladen.
 * Ablauf: Kontakt (E: planen) → Crew wählen (Hacker, Fahrer, Schütze; Anteil an der Beute) → erzeugtes Kapitel
 * auf der Story-Engine: Fluchtwagen holen und bei der Bank abstellen, Bank betreten, Tresor knacken (`hold`),
 * mit dem Fluchtwagen zum Versteck, Polizei abschütteln. Danach Abklingzeit, jede Runde bringt mehr Beute.
 * Rein bis auf den Marker (Three.js); `main.ts` liefert alles Weitere über `HeistEnv`.
 */
import * as THREE from 'three';
import { HEIST_CONTACT } from './missions';
import type { Chapter, ChoiceOption, Objective, Pt, StoryRunner } from './story';

/**
 * Funktionen aus dem Hauptbundle, hereingereicht statt importiert: Ein statischer Import von `story.ts` oder `ui/html.ts`
 * ließ Rolldown gemeinsame Module (Stadt, HTML-Hilfen) in eigene Start-Chunks abspalten, das kostete rund 5 kB beim Start.
 */
export interface HeistDeps {
  cellPos(c: Pt): { x: number; z: number };
  cellOf(v: number): number;
  money(n: number): string;
  runner(ch: Chapter): StoryRunner;
  /** Zielmarker (render/markerBeam.ts); ohne: leere Gruppe (Tests). */
  marker?(color: number): THREE.Object3D;
  /** Name des Profi-Fahrers (ohne: Rico). */
  proDriver?(): string;
}

export type CrewRole = 'hacker' | 'driver' | 'gunman';
export interface CrewOption { name: string; cut: number; desc: string }
export const CREW_ROLES: readonly CrewRole[] = ['hacker', 'driver', 'gunman'];
export const CREW_TITLES: Record<CrewRole, string> = { hacker: 'Hacker', driver: 'Fahrer', gunman: 'Schütze' };
/** Je Rolle Profi (teuer, besser) und Anfänger (billig, schwächer); `cut` ist der Anteil an der Beute. */
export const CREW: Record<CrewRole, readonly [CrewOption, CrewOption]> = {
  hacker: [{ name: 'Mira (Profi)', cut: 0.15, desc: 'knackt den Tresor in 25 s' }, { name: 'Jonas (Anfänger)', cut: 0.05, desc: 'braucht 60 s für den Tresor' }],
  driver: [{ name: 'Rico (Profi)', cut: 0.12, desc: 'besorgt einen Sportwagen, legt dir den Weg aufs Navi' }, { name: 'Lena (Anfängerin)', cut: 0.04, desc: 'besorgt eine Limousine' }],
  gunman: [{ name: 'Brandt (Profi)', cut: 0.15, desc: 'hält die Polizei klein: 4 Sterne' }, { name: 'Tom (Anfänger)', cut: 0.05, desc: 'die Polizei kommt mit 5 Sternen' }],
};
export type CrewPick = Record<CrewRole, 0 | 1>;

export type HeistTarget = 'bank' | 'jewelry' | 'convoy';
/** Ziele: Bank (große Beute, langer Tresor) oder Juwelier (kleiner, schneller). */
export const TARGETS: Record<HeistTarget, { name: string; desc: string; loot: number; vault: number; noun: string }> = {
  bank: { name: 'Bank', desc: 'große Beute, Tresor braucht Zeit', loot: 1, vault: 1, noun: 'Bank' },
  jewelry: { name: 'Juwelier', desc: 'kleinere Beute, Tresor in kurzer Zeit offen', loot: 0.45, vault: 0.6, noun: 'Juwelier' },
  convoy: { name: 'Geldtransporter-Konvoi', desc: 'kein Gebäude: Transporter abfangen und ins Versteck fahren, hohe Hitze', loot: 0.7, vault: 0, noun: 'Konvoi' },
};
export const HEIST_BASE = 40_000;
/** Jede abgeschlossene Runde erhöht die Beute, höchstens viermal. */
export const HEIST_STEP = 0.15;
/** Abklingzeit in Spielsekunden (zwei Spieltage zu 600 s). */
export const HEIST_COOLDOWN = 1200;
export { HEIST_CONTACT };
export const HEIST_HIDEOUT = { ci: -3, cj: 3 } as const;
/** Orte des Raubs; `h` = Richtung der abgestellten Wagen. */
export interface HeistOrte {
  contact: Pt; hideout: Pt; car: Pt & { h?: number }; van: Pt & { h?: number };
  /** Platz für den Fluchtwagen nahe am Ziel. */ drop(bank: { x: number; z: number }): Pt;
  /** Festes Ziel je Runde statt der Suche in der Umgebung. */ ziel?(t: HeistTarget, runde: number): { x: number; z: number } | null;
  /** Die Polizei umstellt das Haus, danach fällt eine Entscheidung (Bonn). */ belagerung?: boolean;
}
export const altstadt = (cellOf: (v: number) => number): HeistOrte => ({
  contact: HEIST_CONTACT, hideout: HEIST_HIDEOUT, car: { ci: HEIST_CONTACT.ci + 1, cj: HEIST_CONTACT.cj + 1 }, van: { ci: HEIST_CONTACT.ci + 3, cj: HEIST_CONTACT.cj },
  drop: (b) => ({ ci: cellOf(b.x), cj: cellOf(b.z) }), // Kreuzung bei der Bank
});
/** Belagerung: Dauer bis zur Entscheidung (s) und Anteil am Lohn je Ausweg. */
export const SIEGE_SECONDS = 32, SIEGE_SHARE = { geiseln: 0.75, keller: 0.6 } as const;
const AUSWEGE = (gunman: string, hacker: string): readonly ChoiceOption[] => [
  { id: 'durch', label: `Ausbruch: ${gunman} wirft Rauch`, desc: 'volle Beute, aber das SEK steht vor der Tür', effekt: 'durch', say: [{ who: gunman, text: 'Rauch ist draußen. Lauf, solange sie nichts sehen!' }] },
  { id: 'geiseln', label: 'Geiseln freilassen', desc: 'weniger Fahndung, kurze Waffenruhe, ein Viertel der Beute bleibt hier', effekt: 'geiseln', say: [{ who: 'Verhandler', text: 'Sie kommen raus. Alle Kräfte: nicht schießen, ich wiederhole, nicht schießen!' }] },
  { id: 'keller', label: `Keller: ${hacker} kennt einen Durchgang`, desc: 'du kommst hinter dem Block heraus, aber nur mit 60 Prozent der Beute und ohne den Fluchtwagen', effekt: 'keller', say: [{ who: hacker, text: 'Zwei Türen, ein Lüftungsschacht, fertig. Die Hälfte der Taschen passt nicht durch.' }] },
];
export const HEIST_TAG = 'heist-car';
/** Story-Hitze (wird in storyExec mit 3 multipliziert): 9 → 4 Sterne, 13 → 5 Sterne. */
export const HEIST_HEAT: readonly [number, number] = [9, 13];
/** Konvoi: Profi-Hacker stört den Peilsender (weniger Hitze), Anfänger-Fahrer kennt die Route schlecht (Zeitlimit). */
export const CONVOY_HACK_HEAT_CUT = 3;
export const CONVOY_ROUTE_LIMIT = 150;
export const VAULT_SECONDS: readonly [number, number] = [25, 60];

export const heistLoot = (done: number, t: HeistTarget = 'bank') => Math.round(HEIST_BASE * TARGETS[t].loot * (1 + HEIST_STEP * Math.min(done, 4)));
export const crewCut = (p: CrewPick) => CREW_ROLES.reduce((a, r) => a + CREW[r][p[r]].cut, 0);
export const heistPayout = (done: number, p: CrewPick, t: HeistTarget = 'bank') => Math.round(heistLoot(done, t) * (1 - crewCut(p)));

/** Fortschrittswerte, die der Raub liest und schreibt (Teil von ProgressData). */
export interface HeistProgress { heists: number; heistAt: number; playSeconds: number }
export const heistReady = (storyDone: boolean, p: HeistProgress) => storyDone && p.playSeconds >= p.heistAt;

/** Crewmitglied; sitzt Rico nach der Geschichte in Haft, fährt `proDriver` an seiner Stelle. */
const crewOption = (role: CrewRole, i: 0 | 1, proDriver?: () => string): CrewOption => (role === 'driver' && i === 0 && proDriver ? { ...CREW.driver[0], name: `${proDriver()} (Profi)` } : CREW[role][i]);

export function makeHeistChapter(o: { bank: { x: number; z: number }; pick: CrewPick; done: number; target?: HeistTarget; orte?: HeistOrte }, d: Pick<HeistDeps, 'cellOf' | 'money' | 'proDriver'>): Chapter {
  const { pick, done } = o, { money } = d, orte = o.orte ?? altstadt(d.cellOf), HIDEOUT = orte.hideout, target = o.target ?? 'bank', T = TARGETS[target];
  const hacker = CREW.hacker[pick.hacker], driver = crewOption('driver', pick.driver, d.proDriver), gunman = CREW.gunman[pick.gunman];
  const first = (n: string) => n.split(' ')[0];
  const drop = orte.drop(o.bank), carCell = orte.car;
  const pay = heistPayout(done, pick, target);
  // Funksprüche der Crew unterwegs; der Profi-Fahrer legt den Weg zum Versteck aufs Navi
  const say = (c: CrewOption, pro: boolean, a: string, b: string) => `${first(c.name)}: ${pro ? a : b}`;
  const home = { nav: pick.driver === 0, radio: say(driver, pick.driver === 0, 'Weg zum Versteck liegt auf deinem Navi.', 'Äh … irgendwo Richtung Versteck!') };
  const flee = { radio: say(gunman, pick.gunman === 0, 'Ich halte sie auf Abstand. Häng sie ab!', 'Das sind viel zu viele!') };
  if (target === 'convoy') {
    const van = orte.van;
    return {
      id: 'bankraub', title: `Großauftrag: Konvoi-Überfall ${done + 1}`, start: orte.contact, reward: pay,
      intro: [
        { who: 'Vera', text: `${first(hacker.name)} stört den Peilsender, ${first(driver.name)} kennt die Route, ${first(gunman.name)} hält den Begleitschutz auf Abstand.` },
        { who: 'Vera', text: `Der Transporter trägt etwa ${money(heistLoot(done, target))}. Nach dem Anteil der Crew bleiben dir ${money(pay)}.` },
        { who: 'Vera', text: 'Schnapp dir den Transporter, bring ihn ins Versteck und schüttle die Polizei ab. Sie sind sofort hinter dir her.' },
      ],
      objectives: [
        { type: 'steal', tag: HEIST_TAG, spec: 'van', ...van, heat: Math.max(1, HEIST_HEAT[pick.gunman] - (pick.hacker === 0 ? CONVOY_HACK_HEAT_CUT : 0)), radio: say(hacker, pick.hacker === 0, 'Peilsender ist tot, die kommen langsamer.', 'Den Peilsender kriege ich nicht aus!'), text: 'Den Geldtransporter des Konvois nehmen' },
        { type: 'deliver', tag: HEIST_TAG, radius: 12, ...HIDEOUT, ...(pick.driver === 1 ? { timeLimit: CONVOY_ROUTE_LIMIT } : {}), ...home, text: `Den Transporter ins Versteck fahren${pick.driver === 1 ? ` (${CONVOY_ROUTE_LIMIT} s)` : ''}` },
        { type: 'escape', heat: 0, ...flee, text: 'Die Polizei abschütteln' },
      ],
      outro: [{ who: 'Vera', text: `Sauber gelaufen. Die Crew ist bezahlt, ${money(pay)} gehören dir.` }],
    };
  }
  const keller = { choice: 'ausweg', is: 'keller' }, vorn = { choice: 'ausweg', not: 'keller' }, haus = target === 'bank' ? 'die Bank' : 'den Laden';
  const umstellt: Objective[] = orte.belagerung ? [
    { type: 'hold', kind: target, x: o.bank.x, z: o.bank.z, seconds: SIEGE_SECONDS, say: [{ who: 'Verhandler', text: 'Hier spricht die Polizei. Das Gebäude ist umstellt. Gehen Sie ans Telefon, dann reden wir.' }, { who: first(gunman.name), text: 'SEK, direkt vor der Tür. Noch stürmen sie nicht, hier sind Geiseln drin.' }], text: `Das SEK umstellt ${haus} – drinnen bleiben` },
    { type: 'choice', choice: 'ausweg', title: 'Das Haus ist umstellt', text: 'Der Tresor ist leer, die Taschen sind voll. Wie kommst du hier heraus?', options: AUSWEGE(first(gunman.name), first(hacker.name)) },
    { type: 'goto', ...HIDEOUT, radius: 12, ...home, when: keller, text: 'Unauffällig zum Versteck, mit irgendeinem Wagen' },
  ] : [];
  return {
    id: 'bankraub', title: `Großauftrag: ${target === 'bank' ? 'Bankraub' : 'Juwelenraub'} ${done + 1}`, start: orte.contact, reward: pay,
    ...(orte.belagerung ? { anteil: [{ when: keller, k: SIEGE_SHARE.keller }, { when: { choice: 'ausweg', is: 'geiseln' }, k: SIEGE_SHARE.geiseln }] } : {}),
    intro: [
      { who: 'Vera', text: `${first(hacker.name)} macht den Tresor, ${first(driver.name)} besorgt den Wagen, ${first(gunman.name)} sichert ab.` },
      { who: 'Vera', text: `Im Ziel (${T.noun}) liegen etwa ${money(heistLoot(done, target))}. Nach dem Anteil der Crew bleiben dir ${money(pay)}.` },
      { who: 'Vera', text: 'Hol den Fluchtwagen, stell ihn am Ziel ab, und dann rein. Bleib drin, bis der Tresor offen ist.' },
    ],
    objectives: [
      { type: 'steal', tag: HEIST_TAG, spec: pick.driver === 0 ? 'sport' : 'sedan', ...carCell, text: `${first(driver.name)}s Fluchtwagen holen` },
      { type: 'deliver', tag: HEIST_TAG, radius: 10, ...drop, text: `Den Fluchtwagen am Ziel (${T.noun}) abstellen` },
      { type: 'enter', kind: target as 'bank' | 'jewelry', x: o.bank.x, z: o.bank.z, text: `${T.noun === 'Bank' ? 'Die Bank' : 'Den Juwelier'} betreten` },
      { type: 'hold', kind: target, x: o.bank.x, z: o.bank.z, seconds: Math.round(VAULT_SECONDS[pick.hacker] * T.vault), heat: HEIST_HEAT[pick.gunman], radio: say(hacker, pick.hacker === 0, 'Bin dran, gleich offen.', 'Moment … das dauert.'), text: `${first(hacker.name)} knackt den Tresor – in der Bank bleiben` },
      ...umstellt,
      { type: 'deliver', tag: HEIST_TAG, radius: 12, ...HIDEOUT, ...home, ...(umstellt.length ? { when: vorn } : {}), text: 'Zurück zum Fluchtwagen und ab zum Versteck' },
      { type: 'escape', heat: 0, ...flee, text: 'Die Polizei abschütteln' },
    ],
    outro: [{ who: 'Vera', text: `Sauber. Die Crew ist bezahlt, ${umstellt.length ? 'der Rest gehört' : `${money(pay)} gehören`} dir. Ich melde mich, wenn die Lage ruhig ist.` }],
  };
}

export interface HeistEnv extends HeistDeps {
  scene: THREE.Scene;
  progress(): HeistProgress;
  storyDone(): boolean;
  /** Läuft gerade etwas anderes (Story, Nebenauftrag, Mission)? Dann wird nicht geplant. */
  busy(): boolean;
  /** Nächstes Ziel (Bank oder Juwelier) zum Punkt (Eingang), null wenn keine geladen ist. */
  findBank(x: number, z: number, kind?: HeistTarget): { x: number; z: number } | null;
  /** Auswahl anzeigen; `onPick(i)` oder `onCancel()`. */
  choose(title: string, sub: string, options: { label: string; desc: string }[], onPick: (i: number) => void, onCancel: () => void): void;
  /** Auswahl schließen und weiterspielen. */
  closeChoice(): void;
  hint(text: string): void;
  banner(text: string): void;
  boden?(x: number, z: number): number;
  /** Orte nahe (x, z); ohne: alte Stadt. `offen`: schon frei. */
  orteBei?(x: number, z: number): { orte: HeistOrte; offen: boolean } | null;
  /** Je Bild das laufende Ziel des Raubs (null = keins) und das überfallene Haus. */
  lage?(dt: number, ziel: Objective | null, bank: { x: number; z: number } | null): void;
}

export const CONTACT_R = 4;

export function createHeistDirector(env: HeistEnv) {
  let runner: StoryRunner | null = null;
  let planning = false, orte = altstadt(env.cellOf), bank: { x: number; z: number } | null = null;
  const marker = env.marker?.(0xffb020) ?? new THREE.Group();
  marker.visible = false;
  env.scene.add(marker);
  let contact = env.cellPos(orte.contact);
  /** Vorschau für `contactSpots`: Vera wartet am Planungsmarker. */
  const vorschau = () => ({ phase: 'offer', chapter: makeHeistChapter({ bank: contact, pick: { hacker: 0, driver: 0, gunman: 0 }, done: 0, orte }, env) });
  let preview = vorschau();

  function plan(px: number, pz: number) {
    planning = true;
    const targets = Object.keys(TARGETS) as HeistTarget[];
    env.choose('Raub planen: Ziel', `Beute je nach Ziel, ${env.money(heistLoot(env.progress().heists))} bei der Bank.`,
      targets.map((t) => ({ label: TARGETS[t].name, desc: TARGETS[t].desc })),
      (i) => {
        const target = targets[i], bank = target === 'convoy' ? { x: px, z: pz } : orte.ziel ? orte.ziel(target, env.progress().heists) : env.findBank(px, pz, target);
        if (!bank) { planning = false; env.closeChoice(); env.banner(`KEIN ${TARGETS[target].noun.toUpperCase()} IN DER NÄHE GEFUNDEN`); return; }
        crew(bank, target);
      },
      () => { planning = false; env.closeChoice(); });
  }

  function crew(ziel: { x: number; z: number }, target: HeistTarget) {
    const pick: Partial<CrewPick> = {};
    const ask = (k: number) => {
      if (k >= CREW_ROLES.length) {
        planning = false;
        env.closeChoice();
        runner = env.runner(makeHeistChapter({ bank: bank = ziel, pick: pick as CrewPick, done: env.progress().heists, target, orte }, env));
        return;
      }
      const role = CREW_ROLES[k];
      env.choose(`Raub planen: ${CREW_TITLES[role]}`, `Beute etwa ${env.money(heistLoot(env.progress().heists, target))}, die Crew bekommt ihren Anteil.`,
        ([0, 1] as const).map((i) => crewOption(role, i, env.proDriver)).map((c) => ({ label: `${c.name} · ${Math.round(c.cut * 100)} %`, desc: c.desc })),
        (i) => { pick[role] = i === 0 ? 0 : 1; ask(k + 1); },
        () => { planning = false; env.closeChoice(); });
    };
    ask(0);
  }

  return {
    get runner() { return runner; },
    get planning() { return planning; },
    /** Marker ist sichtbar (für Minikarte/Karte). */
    get offer(): { x: number; z: number } | null { return marker.visible ? contact : null; },
    /** Für `contactSpots`: der laufende Bankraub oder, solange er angeboten wird, die Vorschau. */
    get contact() { return runner ?? (marker.visible ? preview : null); },
    /** `pressedE`: Taste E in diesem Bild; `canAct`: zu Fuß, draußen, kein Menü. */
    update(dt: number, px: number, pz: number, pressedE: boolean, canAct: boolean) {
      planning = false; // die Auswahl läuft im Pausezustand; läuft das Spiel wieder, ist sie zu (gewählt oder Esc)
      if (runner?.phase === 'done') {
        const p = env.progress();
        p.heists++;
        p.heistAt = p.playSeconds + HEIST_COOLDOWN;
        runner = null;
      }
      env.lage?.(dt, runner?.phase === 'play' ? runner.objective : null, runner ? bank : null);
      const hier = runner ? null : env.orteBei?.(px, pz) ?? null, neu = runner ? orte : hier?.orte ?? (orte.belagerung ? altstadt(env.cellOf) : orte);
      if (neu !== orte) { orte = neu; contact = env.cellPos(orte.contact); preview = vorschau(); }
      const ready = !runner && heistReady(hier ? hier.offen : env.storyDone(), env.progress()) && !env.busy();
      marker.visible = ready;
      if (!ready) return;
      marker.position.set(contact.x, (env.boden?.(contact.x, contact.z) ?? 0) + 0.2, contact.z);
      if (Math.hypot(px - contact.x, pz - contact.z) > CONTACT_R || planning) return;
      env.hint('E: Bankraub planen');
      if (pressedE && canAct) plan(px, pz);
    },
    /** Tod oder Festnahme: Lauf zurück an den Anfang (Crew bleibt), Fahrzeuge räumt die Story-Engine. */
    fail() { return runner ? runner.fail() : []; },
    /** Bankraub abbrechen (z. B. Spielstand-Wechsel); Abklingzeit startet nicht. */
    reset() { runner = null; planning = false; },
  };
}

export type HeistDirector = ReturnType<typeof createHeistDirector>;
