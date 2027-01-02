import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CREW, HEIST_COOLDOWN, HEIST_HEAT, HEIST_HIDEOUT, HEIST_TAG, SIEGE_SECONDS, SIEGE_SHARE, VAULT_SECONDS, createHeistDirector, crewCut, heistLoot, heistPayout, heistReady, makeHeistChapter, type CrewPick, type HeistEnv, type HeistOrte } from './bankHeist';
import { StoryRunner, cellOf, cellPos, type Chapter, type Cmd, type StoryCtx } from './story';
import { money } from '../ui/html';

const DEPS = { cellPos, cellOf, money, runner: (ch: Chapter) => new StoryRunner(0, [ch]) };

const PROS: CrewPick = { hacker: 0, driver: 0, gunman: 0 };
const ROOKIES: CrewPick = { hacker: 1, driver: 1, gunman: 1 };
const BANK = { x: 300, z: -150 };

describe('Beute und Crew', () => {
  it('Beute wächst je Runde, höchstens viermal', () => {
    expect(heistLoot(0)).toBe(40_000);
    expect(heistLoot(4)).toBe(64_000);
    expect(heistLoot(9)).toBe(64_000);
  });
  it('Profis kosten mehr Anteil als Anfänger', () => {
    expect(crewCut(PROS)).toBeCloseTo(0.42);
    expect(crewCut(ROOKIES)).toBeCloseTo(0.14);
    expect(heistPayout(0, PROS)).toBe(23_200);
    expect(heistPayout(0, ROOKIES)).toBe(34_400);
  });
  it('jede Rolle hat Profi und Anfänger', () => {
    for (const opts of Object.values(CREW)) expect(opts[0].cut).toBeGreaterThan(opts[1].cut);
  });
  it('erst nach der Story und nach der Abklingzeit', () => {
    expect(heistReady(false, { heists: 0, heistAt: 0, playSeconds: 99 })).toBe(false);
    expect(heistReady(true, { heists: 1, heistAt: 500, playSeconds: 499 })).toBe(false);
    expect(heistReady(true, { heists: 1, heistAt: 500, playSeconds: 500 })).toBe(true);
  });
});

describe('Kapitel', () => {
  it('Crew bestimmt Wagen, Tresorzeit, Fahndung und Lohn', () => {
    const pro = makeHeistChapter({ bank: BANK, pick: PROS, done: 0 }, DEPS);
    const rookie = makeHeistChapter({ bank: BANK, pick: ROOKIES, done: 2 }, DEPS);
    expect(pro.objectives.map((o) => o.type)).toEqual(['steal', 'deliver', 'enter', 'hold', 'deliver', 'escape']);
    const holdOf = (c: typeof pro) => c.objectives.find((o) => o.type === 'hold') as Extract<typeof pro.objectives[number], { type: 'hold' }>;
    expect(holdOf(pro).seconds).toBe(VAULT_SECONDS[0]);
    expect(holdOf(rookie).seconds).toBe(VAULT_SECONDS[1]);
    expect(holdOf(pro).heat).toBe(HEIST_HEAT[0]);
    expect(holdOf(rookie).heat).toBe(HEIST_HEAT[1]);
    expect((pro.objectives[0] as { spec: string }).spec).toBe('sport');
    expect((rookie.objectives[0] as { spec: string }).spec).toBe('sedan');
    expect(rookie.reward).toBe(heistPayout(2, ROOKIES));
  });
  it('Heat ergibt 4 bzw. 5 Sterne (Story-Faktor 3)', () => {
    expect(HEIST_HEAT[0] * 3).toBeGreaterThanOrEqual(25);
    expect(HEIST_HEAT[0] * 3).toBeLessThan(38);
    expect(HEIST_HEAT[1] * 3).toBeGreaterThanOrEqual(38);
  });
});

/** Spielt das Kapitel auf der Story-Engine durch und sammelt die Befehle. */
function play(pick: CrewPick) {
  const ch = makeHeistChapter({ bank: BANK, pick, done: 0 }, DEPS);
  const r = new StoryRunner(0, [ch]);
  const cmds: Cmd[] = [];
  const ctx: StoryCtx = { px: 0, pz: 0, drivingTag: null, stars: 0, wrecked: () => false, tagPos: () => null, dialogueActive: false, interiorKind: null };
  const tick = (dt = 0.1, n = 1) => { for (let i = 0; i < n; i++) cmds.push(...r.update(dt, ctx)); };
  const at = (p: { x: number; z: number }) => { ctx.px = p.x; ctx.pz = p.z; };
  return { ch, r, cmds, ctx, tick, at };
}

describe('Durchlauf auf der Story-Engine', () => {
  it('vom Kontakt bis zur Auszahlung', () => {
    const g = play(PROS);
    g.at(cellPos(g.ch.start)); g.tick(); // Kontakt: Intro
    expect(g.r.phase).toBe('intro');
    g.tick(); // Dialog vorbei
    expect(g.r.phase).toBe('play');
    g.tick();
    expect(g.cmds.some((c) => c.cmd === 'spawn' && c.tag === HEIST_TAG && c.spec === 'sport')).toBe(true);
    g.ctx.drivingTag = HEIST_TAG; g.tick(); // eingestiegen
    g.at(cellPos(g.ch.objectives[1] as never)); g.tick(); // an der Bank abgestellt
    g.ctx.drivingTag = null; g.ctx.interiorKind = 'bank'; g.tick(); // Bank betreten
    expect(g.r.objectiveText).toContain('noch 25 s');
    g.tick(1, 20);
    g.ctx.interiorKind = null; g.tick(1, 30); // draußen ruht die Zeit
    expect(g.r.objectiveText).toContain('noch 5 s');
    expect(g.cmds.some((c) => c.cmd === 'heat')).toBe(false);
    g.ctx.interiorKind = 'bank'; g.tick(1, 5);
    expect(g.cmds.filter((c) => c.cmd === 'heat')).toEqual([{ cmd: 'heat', amount: HEIST_HEAT[0] }]);
    g.ctx.interiorKind = null; g.ctx.stars = 4; g.ctx.drivingTag = HEIST_TAG;
    g.at(cellPos(HEIST_HIDEOUT)); g.tick(); // im Versteck
    g.tick(0.5, 5);
    expect(g.r.phase).toBe('play'); // noch gesucht
    g.ctx.stars = 0; g.tick(0.5, 4); // abgehängt, Abschlussdialog, Auszahlung
    expect(g.cmds.some((c) => c.cmd === 'say' && c.lines[0].text.startsWith('Sauber'))).toBe(true);
    expect(g.r.phase).toBe('done');
    expect(g.cmds).toContainEqual({ cmd: 'money', amount: heistPayout(0, PROS) });
  });
  it('Bonn: Belagerung, Ausweg bestimmt Lohn und Rückweg', () => {
    const orte: HeistOrte = { contact: { x: 0, z: 0 }, hideout: { x: 900, z: 0 }, car: { x: 20, z: 0, h: 1 }, van: { x: 40, z: 0 }, drop: () => ({ x: 290, z: -140 }), belagerung: true };
    for (const [i, id] of ['durch', 'geiseln', 'keller'].entries()) {
      const r = new StoryRunner(0, [makeHeistChapter({ bank: BANK, pick: PROS, done: 0, orte }, DEPS)], { checkpoints: false }), cmds: Cmd[] = [], ctx: StoryCtx = { px: 0, pz: 0, drivingTag: null, stars: 0, wrecked: () => false, tagPos: () => null, dialogueActive: false, interiorKind: null };
      const tick = (dt = 0.1, n = 1) => { for (let k = 0; k < n; k++) for (const c of r.update(dt, ctx)) { cmds.push(c); if (c.cmd === 'choose') r.choose(i); } };
      tick(0.1, 3); ctx.drivingTag = HEIST_TAG; tick(0.1, 2); ctx.px = 290; ctx.pz = -140; tick(0.1, 2); ctx.drivingTag = null; ctx.interiorKind = 'bank'; tick(0.1, 2); tick(1, VAULT_SECONDS[0]); expect(r.objectiveText).toContain('umstellt');
      tick(1, SIEGE_SECONDS + 2); tick(0.1, 3); expect(cmds).toContainEqual({ cmd: 'effekt', id }); ctx.interiorKind = null; expect(r.objective?.type, id).toBe(id === 'keller' ? 'goto' : 'deliver');
      if (id !== 'keller') ctx.drivingTag = HEIST_TAG; ctx.px = 900; ctx.pz = 0; tick(0.5, 8); expect(r.phase, id).toBe('done');
      expect(cmds).toContainEqual({ cmd: 'money', amount: Math.round(heistPayout(0, PROS) * (id === 'durch' ? 1 : SIEGE_SHARE[id as 'keller'])) });
    }
  });
  it('zerstörter Fluchtwagen lässt den Raub scheitern', () => {
    const g = play(ROOKIES);
    g.at(cellPos(g.ch.start)); g.tick(0.1, 3);
    g.ctx.wrecked = (t) => t === HEIST_TAG; g.tick();
    expect(g.r.phase).toBe('offer');
    expect(g.cmds.some((c) => c.cmd === 'despawn' && c.tag === HEIST_TAG)).toBe(true);
  });
});

describe('Planung', () => {
  function setup(storyDone = true) {
    const prog = { heists: 0, heistAt: 0, playSeconds: 10 };
    const asked: string[] = [];
    let picks: number[] = [];
    let cancel = false;
    const env: HeistEnv = {
      ...DEPS, scene: new THREE.Scene(), progress: () => prog, storyDone: () => storyDone, busy: () => false,
      findBank: () => BANK,
      choose: (title, _s, _o, onPick, onCancel) => { asked.push(title); if (cancel) onCancel(); else onPick(picks.shift() ?? 0); },
      closeChoice: () => {}, hint: () => {}, banner: () => {},
    };
    const d = createHeistDirector(env);
    return { d, prog, asked, setPicks: (p: number[]) => { picks = p; }, setCancel: (c: boolean) => { cancel = c; } };
  }
  const contact = cellPos({ ci: 1, cj: -2 });

  it('kein Angebot vor dem Ende der Story', () => {
    const s = setup(false);
    s.d.update(0.1, contact.x, contact.z, true, true);
    expect(s.d.offer).toBeNull();
    expect(s.asked).toEqual([]);
  });
  it('E am Kontakt fragt Ziel und drei Rollen ab und startet den Raub', () => {
    const s = setup();
    s.d.update(0.1, contact.x + 50, contact.z, true, true); // zu weit weg
    expect(s.d.offer).not.toBeNull();
    expect(s.asked).toEqual([]);
    s.setPicks([0, 0, 1, 1]);
    s.d.update(0.1, contact.x, contact.z, true, true);
    expect(s.asked).toEqual(['Raub planen: Ziel', 'Raub planen: Hacker', 'Raub planen: Fahrer', 'Raub planen: Schütze']);
    const ch = s.d.runner!.chapter!;
    expect(ch.reward).toBe(heistPayout(0, { hacker: 0, driver: 1, gunman: 1 }));
    s.d.update(0.1, contact.x, contact.z, false, true);
    expect(s.d.offer).toBeNull(); // läuft
  });
  it('Abbrechen startet nichts', () => {
    const s = setup();
    s.setCancel(true);
    s.d.update(0.1, contact.x, contact.z, true, true);
    expect(s.d.runner).toBeNull();
    expect(s.d.offer).not.toBeNull();
  });
  it('nach dem Raub: Zähler und Abklingzeit', () => {
    const s = setup();
    s.d.update(0.1, contact.x, contact.z, true, true);
    (s.d.runner as { phase: string }).phase = 'done';
    s.prog.playSeconds = 100;
    s.d.update(0.1, contact.x, contact.z, false, true);
    expect(s.d.runner).toBeNull();
    expect(s.prog).toMatchObject({ heists: 1, heistAt: 100 + HEIST_COOLDOWN });
    expect(s.d.offer).toBeNull();
  });
});

describe('Ziel Juwelier', () => {
  const deps = { cellOf: (v: number) => Math.round(v / 100), money: (n: number) => `${n} €` };
  const pick = { hacker: 0, driver: 0, gunman: 0 } as const;
  it('bringt weniger Beute, einen kürzeren Tresor und betritt den Juwelier', () => {
    const ch = makeHeistChapter({ bank: { x: 10, z: 20 }, pick: { ...pick }, done: 0, target: 'jewelry' }, deps);
    expect(ch.reward).toBe(heistPayout(0, { ...pick }, 'jewelry'));
    expect(ch.reward).toBeLessThan(heistPayout(0, { ...pick }));
    const hold = ch.objectives.find((o) => o.type === 'hold');
    expect(hold).toMatchObject({ kind: 'jewelry', seconds: 15 });
    expect(ch.objectives.find((o) => o.type === 'enter')).toMatchObject({ kind: 'jewelry' });
  });
  it('Bank bleibt Standard', () => {
    const ch = makeHeistChapter({ bank: { x: 0, z: 0 }, pick: { ...pick }, done: 0 }, deps);
    expect(ch.objectives.find((o) => o.type === 'hold')).toMatchObject({ kind: 'bank', seconds: 25 });
  });
});

describe('Ziel Geldtransporter-Konvoi', () => {
  const deps = { cellOf: (v: number) => Math.round(v / 100), money: (n: number) => `${n} €` };
  const pick = { hacker: 0, driver: 0, gunman: 0 } as const;
  it('hat kein Gebäudeziel: Transporter nehmen, ins Versteck, abschütteln', () => {
    const ch = makeHeistChapter({ bank: { x: 0, z: 0 }, pick: { ...pick }, done: 0, target: 'convoy' }, deps);
    expect(ch.objectives.map((o) => o.type)).toEqual(['steal', 'deliver', 'escape']);
    expect(ch.objectives[0]).toMatchObject({ spec: 'van', heat: HEIST_HEAT[0] - 3 });
    expect(ch.reward).toBe(heistPayout(0, { ...pick }, 'convoy'));
    expect(ch.reward).toBeGreaterThan(heistPayout(0, { ...pick }, 'jewelry'));
  });
  it('Crew wirkt: Anfänger-Hacker mehr Hitze, Anfänger-Fahrer Zeitlimit', () => {
    const mk = (hacker: 0 | 1, driver: 0 | 1) => makeHeistChapter({ bank: { x: 0, z: 0 }, pick: { hacker, driver, gunman: 0 }, done: 0, target: 'convoy' }, deps).objectives;
    expect(mk(1, 0)[0]).toMatchObject({ heat: HEIST_HEAT[0] });
    expect(mk(0, 0)[1]).not.toHaveProperty('timeLimit');
    expect(mk(0, 1)[1]).toMatchObject({ timeLimit: 150 });
  });
});

describe('Funksprüche der Crew', () => {
  const deps = { cellOf: (v: number) => Math.round(v / 62), money: (n: number) => `${n} €` };
  const mk = (i: 0 | 1, target: 'bank' | 'convoy') => makeHeistChapter({ bank: { x: 0, z: 0 }, pick: { hacker: i, driver: i, gunman: i }, done: 0, target }, deps).objectives;
  it('jede Rolle meldet sich, Profi und Anfänger verschieden', () => {
    for (const target of ['bank', 'convoy'] as const) {
      const pro = mk(0, target).flatMap((o) => o.radio ?? []), rookie = mk(1, target).flatMap((o) => o.radio ?? []);
      expect(pro.map((t) => t.split(':')[0])).toEqual(['Mira', 'Rico', 'Brandt']);
      expect(rookie.map((t) => t.split(':')[0])).toEqual(['Jonas', 'Lena', 'Tom']);
    }
  });
  it('sitzt Rico in Haft, fährt ein anderer Profi (auch im Gespräch und in den Zielen)', () => {
    const pick = { hacker: 0, driver: 0, gunman: 0 } as const, ch = makeHeistChapter({ bank: { x: 0, z: 0 }, pick, done: 0, target: 'bank' }, { ...deps, proDriver: () => 'Nando' }), all = JSON.stringify(ch);
    expect(all).toContain('Nando');
    expect(all).not.toContain('Rico');
  });
  it('nur der Profi-Fahrer legt den Weg zum Versteck aufs Navi', () => {
    for (const target of ['bank', 'convoy'] as const) {
      expect(mk(0, target).filter((o) => o.nav)).toHaveLength(1);
      expect(mk(1, target).filter((o) => o.nav)).toHaveLength(0);
    }
  });
});
