import { describe, expect, it } from 'vitest';
import { CHASE_LOST, StoryRunner, TAIL_LOST, TAIL_NEAR, applies, cellPos, restartAt, type ActorState, type Chapter, type Choices, type Cmd, type Objective, type StoryCtx, type StoryOpts } from './story';
import { CHAPTERS, fbiChapters, sideChapters } from './chapters';
import { propertyPos } from './home';
import { PIER_LEN, PIER_X, PIER_Z } from '../world/terrain';

const SIDE = sideChapters({ doorOf: (id) => propertyPos(id).door, PIER_X, PIER_Z, PIER_LEN }), FBI = fbiChapters();
const base = (over: Partial<StoryCtx> = {}): StoryCtx => ({ px: 1e6, pz: 1e6, drivingTag: null, stars: 0, wrecked: () => false, tagPos: () => null, dialogueActive: false, ...over });
const actor = (over: Partial<ActorState> = {}): ActorState => ({ x: 0, z: 0, arrived: false, out: false, alive: 0, alert: 0, ...over });

/** Spielt `rounds` × alle Kapitel wie ein fehlerfreier Spieler durch; `answer` = Nummer der Antwort auf Entscheidungen. */
function play(r: StoryRunner, chapters: Chapter[], rounds: number, answer: number) {
  const pays: { id: string; amount: number }[] = [], seen = new Set<string>(), asked: string[] = [], open = new Set<string>(), said: string[] = [];
  let dialogue = 0, stars = 0, finished = 0;
  const target = chapters.length * rounds;
  for (let step = 0; step < 60000 && finished < target && r.phase !== 'done'; step++) {
    const ch = r.chapter!, cur = r.objective, before = r.progress;
    let px = 1e6, pz = 1e6;
    if (r.phase === 'offer') { const s = cellPos(ch.start); px = s.x; pz = s.z; } else if (r.mark) { px = r.mark.x; pz = r.mark.z; }
    if (cur?.type === 'tail') px += 40; // Abstand halten
    if (cur) seen.add(cur.type);
    if (cur?.type === 'escape') stars = step % 3 === 0 ? 0 : Math.max(stars, 1);
    else if (cur) stars = 0;
    const air = !!cur && (cur.type === 'fly' || cur.type === 'altitude' || (cur.type === 'goto' && !!cur.flying));
    const cmds = r.update(0.5, base({
      px, pz, stars, dialogueActive: dialogue > 0, drivingTag: cur && (cur.type === 'steal' || cur.type === 'deliver') ? cur.tag : null,
      wrecked: () => cur?.type === 'destroy', interiorKind: cur && (cur.type === 'enter' || cur.type === 'hold') ? cur.kind : null,
      flying: air, boating: cur?.type === 'goto' && !!cur.boat, altitude: cur?.type === 'altitude' ? cur.min + 1 : air ? 100 : 0,
      actor: (tag) => (open.has(tag) ? actor({ arrived: step % 5 === 0, out: cur?.type === 'chase' && step % 5 === 0 }) : null),
      shutter: () => cur?.type === 'photo',
    }));
    for (const c of cmds) {
      if (c.cmd === 'say') { dialogue = 2; said.push(...c.lines.map((l) => l.text)); }
      if (c.cmd === 'money') pays.push({ id: ch.id, amount: c.amount });
      if (c.cmd === 'spawn' || c.cmd === 'actor') open.add(c.tag);
      if (c.cmd === 'despawn' || c.cmd === 'release') open.delete(c.tag);
      if (c.cmd === 'choose') { asked.push(c.title); r.choose(answer % c.options.length); }
    }
    if (dialogue > 0) dialogue--;
    if (r.progress !== before) finished++;
  }
  return { pays, seen, asked, open, said, finished };
}
/** Was ein Kapitel höchstens zahlt: Belohnung, Bonus fürs Schleichen, Geld aus der Antwort. */
const payOf = (ch: Chapter, answer: number, mult = 1) => Math.round(ch.reward * mult) + ch.objectives.reduce((s, o) => s + (o.type === 'sneak' ? o.bonus ?? 0 : o.type === 'choice' ? o.options[answer % o.options.length].money ?? 0 : 0), 0);

describe('Kapiteldaten', () => {
  const ALL = [...CHAPTERS, ...SIDE, ...FBI];
  it('jedes Kapitel hat Gespräch, Ziele, Belohnung und eine eigene Kennung', () => {
    for (const c of ALL) {
      expect(c.intro.length, c.id).toBeGreaterThan(0);
      expect(c.outro.length, c.id).toBeGreaterThan(0);
      expect(c.objectives.length, c.id).toBeGreaterThan(0);
      expect(c.reward, c.id).toBeGreaterThan(0);
    }
    expect(new Set(ALL.map((c) => c.id)).size).toBe(ALL.length);
  });
  it('die Hauptgeschichte hat 17 Kapitel, ENDE steht nur im letzten', () => {
    expect(CHAPTERS.length).toBe(17);
    expect(CHAPTERS[16].outro.some((l) => l.text.startsWith('ENDE'))).toBe(true);
    expect(CHAPTERS.slice(0, 16).every((c) => !c.outro.some((l) => l.text.startsWith('ENDE')))).toBe(true);
  });
  it('alle neuen Zielarten kommen in der Hauptgeschichte vor', () => {
    const types = new Set(CHAPTERS.flatMap((c) => c.objectives.map((o) => o.type)));
    for (const t of ['tail', 'photo', 'chase', 'choice', 'sneak', 'escort', 'fight'] as const) expect(types.has(t), t).toBe(true);
  });
  it('was gebraucht wird, entsteht vorher im selben Kapitel', () => {
    for (const c of ALL) {
      const made = new Set<string>();
      for (const o of c.objectives) {
        if (o.type === 'deliver') expect(made.has(o.tag), `${c.id}: ${o.tag}`).toBe(true);
        else if ('tag' in o) made.add(o.tag);
        if (o.type === 'photo') { if (o.group) made.add(o.group); if (o.of) expect(made.has(o.of), `${c.id}: ${o.of}`).toBe(true); }
      }
    }
  });
  it('Stränge teilen keine Tags (sie laufen im selben Spiel)', () => {
    const tags = (list: Chapter[]) => new Set(list.flatMap((c) => c.objectives.flatMap((o) => ('tag' in o ? [o.tag] : o.type === 'photo' && o.group ? [o.group] : []))));
    const a = tags(CHAPTERS), b = tags(SIDE), c = tags(FBI);
    expect([...a].filter((t) => b.has(t) || c.has(t))).toEqual([]);
    expect([...b].filter((t) => c.has(t))).toEqual([]);
    expect([...b].every((t) => t.startsWith('side-'))).toBe(true);
  });
  it('jede Bedingung nennt eine Entscheidung und eine Antwort, die es gibt', () => {
    const options = new Map(ALL.flatMap((c) => c.objectives.flatMap((o) => (o.type === 'choice' ? [[o.choice, new Set(o.options.map((x) => x.id))] as const] : []))));
    const whens = ALL.flatMap((c) => [...c.intro, ...c.outro, ...c.objectives.flatMap((o) => [o, ...(o.say ?? []), ...('gang' in o ? o.gang ?? [] : [])])].flatMap((x) => (x.when ? [x.when] : [])));
    expect(whens.length).toBeGreaterThan(5);
    for (const w of whens) {
      expect(options.has(w.choice), w.choice).toBe(true);
      for (const id of [w.is, w.not]) if (id !== undefined) expect(options.get(w.choice)!.has(id), `${w.choice}=${id}`).toBe(true);
    }
  });
});

describe('Durchläufe', () => {
  it.each([0, 1, 2])('die ganze Geschichte ist mit Antwort %i spielbar und zahlt alles aus', (answer) => {
    const choices: Choices = {}, r = new StoryRunner(0, CHAPTERS, { choices }), t = play(r, CHAPTERS, 1, answer);
    expect(r.phase).toBe('done');
    expect(r.index).toBe(CHAPTERS.length);
    expect(t.pays.reduce((s, p) => s + p.amount, 0)).toBe(CHAPTERS.reduce((s, c) => s + payOf(c, answer), 0));
    expect(t.open.size).toBe(0); // nichts bleibt stehen
    expect(t.asked.length).toBe(2);
    expect(Object.keys(choices).sort()).toEqual(['dante', 'rico']);
    expect(t.said.filter((x) => x.startsWith('ENDE')).length).toBe(1);
  });
  it('das Ende richtet sich nach der Entscheidung über Dante', () => {
    const ends = [0, 1, 2].map((a) => play(new StoryRunner(16, CHAPTERS, { choices: {} }), CHAPTERS, 1, a).said.join('|'));
    expect(new Set(ends).size).toBe(3);
  });
  it.each([['Nebenaufträge', SIDE], ['FBI-Aufträge', FBI]] as const)('%s laufen in Schleife, jede Runde zahlt 25 %% mehr', (_n, list) => {
    const r = new StoryRunner(0, [...list], { loop: true, choices: {} }), t = play(r, [...list], 2, 0);
    expect(t.finished).toBe(list.length * 2);
    expect(t.pays.reduce((s, p) => s + p.amount, 0)).toBe(list.reduce((s, c) => s + payOf(c, 0) + payOf(c, 0, 1.25), 0));
    expect(r.phase).not.toBe('done');
    expect(r.rounds).toBe(2);
    expect(t.open.size).toBe(0);
  });
  it('gespeicherter Fortschritt wird übernommen', () => {
    expect(new StoryRunner(2, CHAPTERS).chapter!.id).toBe(CHAPTERS[2].id);
    expect(new StoryRunner(99, CHAPTERS).phase).toBe('done');
    expect(new StoryRunner(SIDE.length + 2, SIDE, true).progress).toBe(SIDE.length + 2);
    expect(new StoryRunner(12, CHAPTERS).chapter!.id).toBe('schatten'); // wer früher fertig war, spielt hier weiter
  });
});

/** Ein Kapitel mit den Zielen `objectives`, Start bei (0, 0), schon im ersten Ziel. */
function begin(objectives: Objective[], opts: StoryOpts = {}) {
  const ch: Chapter = { id: 't', title: 'Test: x', start: { x: 0, z: 0 }, intro: [{ who: 'A', text: 'a' }], objectives, outro: [{ who: 'A', text: 'b' }], reward: 100 };
  const r = new StoryRunner(0, [ch], opts);
  const go = () => { r.update(0.1, base({ px: r.mark?.x ?? 0, pz: r.mark?.z ?? 0 })); if (r.phase === 'intro') r.update(0.1, base()); };
  go();
  return { r, go };
}
const texts = (cmds: Cmd[]) => cmds.flatMap((c) => (c.cmd === 'banner' ? [c.text] : []));

describe('Beschatten', () => {
  const o: Objective = { type: 'tail', tag: 'k', spec: 'wagon', x: 0, z: 0, to: { x: 500, z: 0 }, text: 'Folgen' };
  const run = (r: StoryRunner, d: number, seconds: number, a: Partial<ActorState> = {}) => { const out: Cmd[] = []; for (let t = 0; t < seconds && r.phase === 'play'; t += 0.1) out.push(...r.update(0.1, base({ px: 0, pz: 0, actor: () => actor({ x: d, ...a }) }))); return out; };
  it('mit Abstand bis zum Ziel: geschafft', () => {
    const { r } = begin([o]);
    expect(r.update(0.1, base()).find((c) => c.cmd === 'actor')).toMatchObject({ tag: 'k', def: { kind: 'car', mode: 'tail', to: { x: 500, z: 0 } } });
    run(r, 45, 30);
    expect(r.phase).toBe('play');
    run(r, 45, 0.1, { arrived: true });
    expect(r.phase).toBe('outro');
  });
  it('dicht dran weckt Verdacht (nicht, solange er noch wartet), Abstand baut ihn ab', () => {
    const { r } = begin([o]);
    run(r, 5, 10, { waiting: true });
    expect(r.phase).toBe('play');
    run(r, TAIL_NEAR - 2, 2);
    expect(r.objectiveText).toContain('Verdacht');
    run(r, 45, 8);
    expect(r.objectiveText).not.toContain('Verdacht');
    expect(texts(run(r, 4, 10))[0]).toContain('AUFGEFLOGEN');
    expect(r.phase).toBe('offer');
  });
  it('zu weit weg: nach einer Weile verloren, kurz abreißen ist erlaubt', () => {
    const { r } = begin([o]);
    run(r, 200, TAIL_LOST - 2);
    expect(r.objectiveText).toContain('verlierst');
    run(r, 60, 1);
    run(r, 200, TAIL_LOST - 2);
    expect(r.phase).toBe('play');
    expect(texts(run(r, 200, 4))[0]).toContain('ZIEL VERLOREN');
  });
  it('ein weit entferntes Ziel wartet: hinfahren kostet nichts', () => {
    const { r } = begin([o]);
    run(r, 400, 60, { waiting: true });
    expect(r.phase).toBe('play');
    const c = begin([{ type: 'chase', tag: 'k', spec: 'muscle', x: 0, z: 0, text: '' }]).r;
    run(c, 900, 60, { waiting: true });
    expect(c.phase).toBe('play');
  });
  it('rammen oder zerstören lässt den Auftrag platzen', () => {
    const a = begin([o]).r; expect(texts(run(a, 40, 1, { alert: 1 }))[0]).toContain('AUFGEFLOGEN');
    const b = begin([o]).r; expect(texts(run(b, 40, 1, { out: true }))[0]).toContain('AUSGEFALLEN');
  });
});

describe('Geleitschutz und Jagd', () => {
  const esc: Objective = { type: 'escort', tag: 'g', spec: 'limo', x: 0, z: 0, to: { x: 500, z: 0 }, raiders: 3, text: 'Schützen' };
  const chase: Objective = { type: 'chase', tag: 'r', spec: 'muscle', x: 0, z: 0, text: 'Stoppen' };
  const at = (r: StoryRunner, a: Partial<ActorState>, d = 20) => r.update(0.5, base({ px: 0, pz: 0, actor: () => actor({ x: d, ...a }) }));
  it('der Wagen kommt an oder geht verloren', () => {
    const { r } = begin([esc]);
    expect(r.update(0.1, base()).find((c) => c.cmd === 'actor')).toMatchObject({ def: { mode: 'escort', raiders: 3 } });
    at(r, { waiting: true }); expect(r.objectiveText).toContain('wartet');
    at(r, { alive: 2 }); expect(r.objectiveText).toContain('2 Verfolger');
    at(r, { arrived: true }); expect(r.phase).toBe('outro');
    const b = begin([esc]).r;
    expect(texts(at(b, { out: true }))[0]).toContain('ZERSTÖRT');
    expect(b.phase).toBe('offer');
  });
  it('gestellt ist geschafft, zu lange außer Reichweite ist entkommen', () => {
    const { r } = begin([chase]);
    expect(r.update(0.1, base()).find((c) => c.cmd === 'actor')).toMatchObject({ def: { mode: 'flee', to: null } });
    at(r, { out: true }); expect(r.phase).toBe('outro');
    const b = begin([chase]).r;
    let out: Cmd[] = [];
    for (let t = 0; t < CHASE_LOST + 2 && b.phase === 'play'; t += 0.5) out = at(b, {}, 400);
    expect(texts(out)[0]).toContain('ENTKOMMEN');
  });
  it('solange die Darsteller noch laden, passiert nichts', () => {
    const { r } = begin([chase]);
    for (let i = 0; i < 100; i++) r.update(0.5, base({ actor: () => null }));
    expect(r.phase).toBe('play');
  });
});

describe('Schleichen und Schusswechsel', () => {
  const gang = [{ x: 5, z: 5 }, { x: 8, z: 5, when: { choice: 'c', is: 'ja' } }];
  const sneak: Objective = { type: 'sneak', tag: 'n', gang, x: 10, z: 0, radius: 2, bonus: 500, text: 'Hinein' };
  const fight: Objective = { type: 'fight', tag: 'n', gang, x: 10, z: 0, text: 'Kämpfen' };
  it('unentdeckt gibt es den Bonus, entdeckt nicht (Meldung nur einmal)', () => {
    const { r } = begin([sneak]);
    r.update(0.1, base({ actor: () => actor({ alive: 1 }) }));
    expect(r.objectiveText).toContain('unbemerkt');
    const done = r.update(0.1, base({ px: 10, pz: 0, actor: () => actor({ alive: 1, alert: 0.4 }) }));
    expect(done).toContainEqual({ cmd: 'money', amount: 500 });
    const b = begin([sneak]).r;
    expect(texts(b.update(0.1, base({ actor: () => actor({ alive: 1, alert: 1 }) })))).toEqual(['ENTDECKT!']);
    expect(texts(b.update(0.1, base({ actor: () => actor({ alive: 1, alert: 1 }) })))).toEqual([]);
    const late = b.update(0.1, base({ px: 10, pz: 0, actor: () => actor({ alive: 1, alert: 1 }) }));
    expect(late.some((c) => c.cmd === 'money')).toBe(false);
    expect(b.phase).toBe('outro');
  });
  it('nach einer Entdeckung im ersten Ziel zählt das nächste Schleichen wieder neu', () => {
    const { r } = begin([sneak, { ...sneak, tag: 'm', x: 30 }]);
    r.update(0.1, base({ px: 10, pz: 0, actor: () => actor({ alive: 1, alert: 1 }) }));
    r.update(0.1, base({ actor: () => actor({ alive: 1 }) }));
    expect(r.update(0.1, base({ px: 30, pz: 0, actor: () => actor({ alive: 1 }) }))).toContainEqual({ cmd: 'money', amount: 500 });
  });
  it('Figuren mit Bedingung fehlen, wenn die Entscheidung anders ausfiel', () => {
    const list = (choices: Choices) => { const { r } = begin([sneak], { choices }), c = r.update(0.1, base()).find((x) => x.cmd === 'actor'); return c?.cmd === 'actor' && c.def.kind === 'gang' ? c.def.list.length : -1; };
    expect(list({})).toBe(1);
    expect(list({ c: 'ja' })).toBe(2);
    expect(applies({ choice: 'c', not: 'ja' }, { c: 'ja' })).toBe(false);
    expect(applies({ choice: 'c', not: 'ja' }, {})).toBe(true);
  });
  it('Schusswechsel: übrige Gegner und Anführer im Zieltext, Ende bei null', () => {
    const { r } = begin([fight]);
    r.update(0.1, base({ actor: () => actor({ x: 3, alive: 4 }) }));
    expect(r.objectiveText).toContain('noch 4');
    expect(r.mark).toMatchObject({ x: 3 });
    r.update(0.1, base({ actor: () => actor({ alive: 2, boss: { name: 'Dante', k: 0.5 } }) }));
    expect(r.objectiveText).toContain('Dante: 50 %');
    r.update(0.1, base({ actor: () => actor({ alive: 0 }) }));
    expect(r.phase).toBe('outro');
  });
});

describe('Foto und Entscheidung', () => {
  it('Foto nur im Abstand und im Bild', () => {
    const { r } = begin([{ type: 'photo', x: 100, z: 0, dist: 30, text: 'Foto' }]);
    r.update(0.1, base({ px: 0, pz: 0, shutter: () => false }));
    expect(r.objectiveText).toContain('näher heran');
    r.update(0.1, base({ px: 80, pz: 0, shutter: () => false }));
    expect(r.objectiveText).toContain('E: Foto');
    let asked: number[] = [];
    r.update(0.1, base({ px: 80, pz: 0, shutter: (x, z, d) => { asked = [x, z, d]; return true; } }));
    expect(asked).toEqual([100, 0, 30]);
    expect(r.phase).toBe('outro');
  });
  const choice: Objective = { type: 'choice', choice: 'c', title: 'T', text: 't', options: [{ id: 'a', label: 'A', desc: '', money: 50, say: [{ who: 'B', text: 'danke' }] }, { id: 'b', label: 'B', desc: '', heat: 2, bounty: 900 }] };
  it('fragt nach, bis geantwortet ist, und merkt sich die Antwort mit ihren Folgen', () => {
    const choices: Choices = {}, { r } = begin([choice, { type: 'goto', x: 50, z: 0, radius: 3, text: 'los', when: { choice: 'c', is: 'b' } }, { type: 'goto', x: 90, z: 0, radius: 3, text: 'weiter' }], { choices });
    expect(r.update(0.1, base()).filter((c) => c.cmd === 'choose').length).toBe(1);
    let again = 0;
    for (let i = 0; i < 10; i++) again += r.update(0.1, base()).filter((c) => c.cmd === 'choose').length;
    expect(again).toBe(1);
    r.choose(0);
    const out = r.update(0.1, base());
    expect(out).toContainEqual({ cmd: 'money', amount: 50 });
    expect(out.find((c) => c.cmd === 'say')).toMatchObject({ lines: [{ text: 'danke' }] });
    expect(choices.c).toBe('a');
    expect(r.objective).toMatchObject({ text: 'weiter' }); // das Ziel für Antwort b entfällt
  });
  it('erst das Gespräch, dann die Frage', () => {
    const { r } = begin([{ ...choice, say: [{ who: 'B', text: 'Bitte!' }] } as Objective]);
    expect(r.update(0.1, base()).map((c) => c.cmd)).toEqual(['say']);
    expect(r.update(0.1, base({ dialogueActive: true }))).toEqual([]);
    expect(r.update(0.1, base()).map((c) => c.cmd)).toEqual(['choose']);
    r.choose(0);
    expect(r.update(0.1, base())).toContainEqual({ cmd: 'money', amount: 50 });
  });
  it('Fahndung und Kopfgeld aus der Antwort', () => {
    const { r } = begin([choice]);
    r.update(0.1, base()); r.choose(1);
    const out = r.update(0.1, base());
    expect(out).toContainEqual({ cmd: 'heat', amount: 2 });
    expect(out).toContainEqual({ cmd: 'bounty', amount: 900 });
  });
  it('als letztes Ziel: die Antwort kommt vor dem Schlussgespräch, beides in einem', () => {
    const { r } = begin([choice]);
    r.update(0.1, base()); r.choose(0);
    const say = r.update(0.1, base()).filter((c) => c.cmd === 'say');
    expect(say).toEqual([{ cmd: 'say', lines: [{ who: 'B', text: 'danke' }, { who: 'A', text: 'b' }] }]);
  });
});

describe('Scheitern und Zwischenstände', () => {
  const go = (x: number): Objective => ({ type: 'goto', x, z: 0, radius: 3, text: `g${x}` });
  it('weiter ab dem letzten erledigten Ziel, an dessen Ort', () => {
    const { r, go: enter } = begin([go(50), go(90)]);
    r.update(0.1, base({ px: 50, pz: 0 }));
    expect(r.mid).toEqual({ o: 1, x: 50, z: 0 });
    expect(texts(r.fail())[0]).toContain('ZWISCHENSTAND');
    r.update(0.1, base());
    expect(r.mark).toMatchObject({ x: 50, z: 0 });
    expect(r.objectiveText).toContain('Zwischenstand');
    enter();
    expect(r.objective).toMatchObject({ text: 'g90' }); // ohne das Anfangsgespräch
    r.update(0.1, base({ px: 90, pz: 0 }));
    expect(r.mid).toBeNull();
  });
  it('gestohlenes Fahrzeug: zurück zum Diebstahl, nicht zur Lieferung', () => {
    const steal: Objective = { type: 'steal', tag: 's', spec: 'van', x: 50, z: 0, text: 'klauen' }, deliver: Objective = { type: 'deliver', tag: 's', radius: 4, x: 90, z: 0, text: 'bringen' };
    const ch = { objectives: [go(20), steal, deliver, go(5)] } as Chapter;
    expect([0, 1, 2, 3].map((o) => restartAt(ch, o))).toEqual([0, 1, 1, 3]);
    const { r } = begin([go(20), steal, deliver]);
    r.update(0.1, base({ px: 20, pz: 0 })); // Ziel 1
    expect(r.update(0.1, base()).some((c) => c.cmd === 'spawn')).toBe(true);
    r.update(0.1, base({ drivingTag: 's' }));
    const f = r.update(0.1, base({ drivingTag: 's', wrecked: () => true }));
    expect(f.some((c) => c.cmd === 'despawn')).toBe(true);
    expect(r.mid).toMatchObject({ o: 1 });
  });
  it('Flüge und Fotos von Darstellern brauchen ihren Anfang', () => {
    const ch = { objectives: [go(1), { type: 'fly', text: 'f' }, { type: 'altitude', min: 50, text: 'h' }, { type: 'goto', x: 9, z: 9, radius: 9, flying: true, text: 'z' }, go(3)] } as Chapter;
    expect([1, 2, 3, 4].map((o) => restartAt(ch, o))).toEqual([1, 1, 1, 4]);
    const ph = { objectives: [go(1), { type: 'tail', tag: 'k', spec: 'van', x: 0, z: 0, to: { x: 9, z: 9 }, text: '' }, { type: 'photo', of: 'k', x: 0, z: 0, dist: 9, text: '' }] } as Chapter;
    expect(restartAt(ph, 2)).toBe(1);
  });
  it('Flucht vor der Polizei beginnt nach dem Zwischenstand mit eigener Fahndung', () => {
    const { r, go: enter } = begin([go(50), { type: 'escape', text: 'weg', heat: 0 }]);
    r.update(0.1, base({ px: 50, pz: 0 }));
    expect(r.update(0.1, base({ stars: 2 })).some((c) => c.cmd === 'heat')).toBe(false); // beim ersten Mal kommt sie vom Ziel davor
    r.fail(); r.update(0.1, base()); enter();
    expect(r.update(0.1, base()).some((c) => c.cmd === 'heat')).toBe(true);
  });
  it('aus dem Spielstand: gleiche Stelle; kaputte Angaben beginnen das Kapitel von vorn', () => {
    const ch = CHAPTERS[14], r = new StoryRunner(14, CHAPTERS, { mid: { o: 1, x: -119, z: 339 } });
    expect(ch.objectives.length).toBeGreaterThan(1);
    r.update(0.1, base());
    expect(r.mark).toMatchObject({ x: -119, z: 339 });
    expect(new StoryRunner(14, CHAPTERS, { mid: { o: 40, x: 0, z: 0 } }).mid).toBeNull();
    expect(new StoryRunner(99, CHAPTERS, { mid: { o: 1, x: 0, z: 0 } }).mid).toBeNull();
  });
  it('ohne Zwischenstände (Bankraub) immer von vorn', () => {
    const { r } = begin([go(50), go(90)], { checkpoints: false });
    r.update(0.1, base({ px: 50, pz: 0 }));
    expect(r.mid).toBeNull();
    r.fail(); r.update(0.1, base());
    expect(r.mark).toMatchObject({ x: 0, z: 0 });
  });
  it('das Zeitlimit lässt eine Lieferung scheitern', () => {
    const r = new StoryRunner(1, CHAPTERS), s = cellPos(r.chapter!.start);
    r.update(0.1, base({ px: s.x, pz: s.z })); r.update(0.1, base({ dialogueActive: true })); r.update(0.1, base());
    r.update(0.1, base({ drivingTag: 'sport1' }));
    let failed: string[] = [];
    for (let i = 0; i < 400 && !failed.length; i++) failed = texts(r.update(1, base({ drivingTag: 'sport1' })));
    expect(failed.length).toBe(1);
    expect(r.phase).toBe('offer');
    expect(r.index).toBe(1);
  });
  it('Aufträge des FBI beginnen nur ohne Fahndung; die Meldung kommt einmal je Besuch', () => {
    const r = new StoryRunner(0, FBI, { loop: true }), s = cellPos(FBI[0].start), here = (stars: number) => r.update(0.1, base({ px: s.x, pz: s.z, stars }));
    expect(texts(here(2))).toEqual(['ERST DIE POLIZEI ABSCHÜTTELN']);
    expect(here(2)).toEqual([]);
    r.update(0.1, base());
    expect(texts(here(1)).length).toBe(1);
    expect(here(0)[0].cmd).toBe('say');
  });
});
