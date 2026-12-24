import { describe, expect, it } from 'vitest';
import { PlayerStats } from './health';
import { Wanted, starsForHeat } from './wanted';
import { copsForStars } from '../npc/police';

describe('Fahndung', () => {
  it('Sterne wachsen mit der Hitze', () => {
    expect(starsForHeat(0)).toBe(0);
    expect(starsForHeat(1)).toBe(0); // Kleinigkeiten bringen noch keinen Stern
    expect(starsForHeat(3)).toBe(1);
    expect(starsForHeat(15)).toBe(3);
    expect(starsForHeat(38)).toBe(5);
  });
  it('kühlt ohne Sichtkontakt ab, nicht mit', () => {
    const w = new Wanted();
    w.crime(5);
    w.update(30, true);
    expect(w.heat).toBe(5);
    w.update(30, false);
    expect(w.heat).toBeLessThan(5);
  });
  it('Polizeistärke ist begrenzt', () => {
    expect(copsForStars(0)).toBe(0);
    expect(copsForStars(2)).toBe(1);
    expect(copsForStars(5)).toBe(4);
  });
});

describe('Spielerzustand: Haltbarkeit', () => {
  it('nur ein Teil des Schadens kommt an, danach heilt der Spieler langsam', () => {
    const s = new PlayerStats();
    s.damage(100);
    expect(s.health).toBeCloseTo(200 - 100 * PlayerStats.DAMAGE_TAKEN);
    const low = s.health;
    s.update(PlayerStats.REGEN_DELAY - 0.5);
    expect(s.health).toBe(low); // noch keine Heilung
    s.update(1.5 + 5);
    expect(s.health).toBeGreaterThan(low + 15);
    s.damage(10);
    const h = s.health; s.update(3);
    expect(s.health).toBe(h); // Treffer unterbricht die Heilung
    s.update(500);
    expect(s.health).toBe(s.maxHealth);
  });
  it('tot bleibt tot (keine Heilung)', () => {
    const s = new PlayerStats();
    s.damage(10000);
    s.update(100);
    expect(s.dead).toBe(true);
  });
});

describe('Spielerzustand', () => {
  it('Schaden mit Abklingzeit, Tod, Strafe', () => {
    const s = new PlayerStats();
    expect(s.damage(30, 1)).toBe(true);
    expect(s.damage(30, 1)).toBe(false);
    s.update(1.1);
    s.damage(400);
    expect(s.dead).toBe(true);
    expect(s.penalty(0.1)).toBe(50);
    s.money = 500;
    expect(s.penalty(0.05, 300, 150)).toBe(17); // erste 150 $ geschützt
    s.money = 100;
    expect(s.penalty(0.5, 300, 150)).toBe(0);
    s.money = 10000;
    expect(s.penalty(0.2, 500)).toBe(500);
    expect(s.money).toBe(9500);
    s.respawn();
    expect(s.health).toBe(s.maxHealth);
    expect(s.maxHealth).toBe(200);
  });
  it('zählt eingenommenes Geld', () => {
    const s = new PlayerStats();
    s.earn(50); s.earn(25); s.penalty(0.5);
    expect(s.earned).toBe(75);
  });
});

import { atmosphereAt, formatClock, sunDirection } from '../render/daynight';
describe('Tag und Nacht', () => {
  it('Mittag hell, Mitternacht dunkel, Übergang stetig', () => {
    expect(atmosphereAt(0.5).night).toBe(0);
    expect(atmosphereAt(0).night).toBe(1);
    expect(atmosphereAt(0.5).sunIntensity).toBeGreaterThan(atmosphereAt(0.05).sunIntensity);
    expect(Math.abs(atmosphereAt(0.2499).sunIntensity - atmosphereAt(0.2501).sunIntensity)).toBeLessThan(0.01);
  });
  it('Uhrzeit und Sonnenrichtung', () => {
    expect(formatClock(0.5)).toBe('12:00');
    expect(sunDirection(0.5).y).toBeGreaterThan(0.9);
    expect(sunDirection(0).y).toBeGreaterThan(0);
  });
});

import { HEIST_CONTACT, MissionManager, generateMission, wildDropoff } from './missions';
import { intersectionCenter } from '../traffic/trafficAI';
import { SEA_LEVEL, isCityChunk, terrainHeight } from '../world/terrain';
import { CHUNK_SIZE } from '../world/dims';
describe('Missionen', () => {
  const seeded = () => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
  it('generierte Missionen sind gültig', () => {
    const r = seeded();
    for (let i = 0; i < 30; i++) {
      const m = generateMission(r, 55, 55);
      expect(m.steps.length).toBeGreaterThan(1);
      expect(m.timeLimit).toBeGreaterThan(20);
      expect(m.reward).toBeGreaterThan(100);
    }
  });
  it('Ablauf: starten, alle Schritte, Belohnung, neues Angebot', () => {
    const mm = new MissionManager(seeded());
    mm.offerNear(55, 55);
    expect(mm.update(0.1, mm.offer.x, mm.offer.z, false)).toBe('start');
    let ev = null;
    for (let i = 0; i < 10 && ev !== 'complete'; i++) {
      const s = mm.target!;
      ev = mm.update(0.1, s.x, s.z, true);
    }
    expect(ev).toBe('complete');
    expect(mm.def!.reward).toBeGreaterThan(0);
    let offered = null;
    for (let i = 0; i < 80 && offered !== 'offer'; i++) offered = mm.update(0.1, 0, 0, false);
    expect(offered).toBe('offer');
  });
  it('bietet nie einen Auftrag am Treffpunkt des Bankraubs an', () => {
    let n = 0;
    const mm = new MissionManager(() => { n = (n * 9301 + 49297) % 233280; return n / 233280; }), h = intersectionCenter(HEIST_CONTACT.ci, HEIST_CONTACT.cj);
    for (let i = 0; i < 2000; i++) { mm.offerNear(55, 55); expect(Math.hypot(mm.offer.x - h.x, mm.offer.z - h.z)).toBeGreaterThan(20); }
  });
  it('Zeitablauf scheitert, Fahrzeugpflicht wird beachtet', () => {
    const mm = new MissionManager(seeded());
    mm.offerNear(0, 0);
    mm.update(0.1, mm.offer.x, mm.offer.z, false);
    const limit = mm.def!.timeLimit;
    expect(mm.update(limit + 1, 1e6, 1e6, false)).toBe('fail');
    expect(mm.phase).toBe('offer');
  });
});

import { Weather } from '../render/weather';
describe('Wetter', () => {
  it('Regen nähert sich dem Ziel und bleibt in 0..1', () => {
    const w = new Weather(() => 0.9);
    w.toggle();
    for (let i = 0; i < 100; i++) { w.update(1); expect(w.rain).toBeGreaterThanOrEqual(0); expect(w.rain).toBeLessThanOrEqual(1); }
    expect(w.rain).toBeGreaterThan(0.9);
    w.toggle();
    for (let i = 0; i < 100; i++) w.update(0.5);
    expect(w.rain).toBeLessThan(0.1);
  });
});

import { STATIONS, midiToFreq, stepAt } from '../audio/radio';
describe('Radio', () => {
  it('Frequenzen und Muster', () => {
    expect(midiToFreq(69)).toBeCloseTo(440);
    expect(midiToFreq(57)).toBeCloseTo(220);
  });
  it('jeder Sender liefert Töne in hörbarem Bereich und hat Rhythmus', () => {
    for (const st of STATIONS) {
      let notes = 0, kicks = 0;
      for (let n = 0; n < 32; n++) {
        const s = stepAt(st, n);
        for (const m of [s.bass, s.lead]) if (m !== null) { notes++; expect(midiToFreq(m)).toBeGreaterThan(30); expect(midiToFreq(m)).toBeLessThan(4000); }
        if (s.kick) kicks++;
      }
      expect(notes).toBeGreaterThan(10);
      expect(kicks).toBeGreaterThan(4);
      expect(stepAt(st, 16)).toEqual(stepAt(st, 0));
    }
  });
});

import { parseSave, serializeSave } from './save';
describe('Speichern', () => {
  const ok = { money: 1234, health: 80, timeOfDay: 0.3, missionsCompleted: 2, x: 55, z: -20, story: 2, armor: 30, rapid: true, side: 3, owned: ['taxi', 'sport'] };
  it('Rundreise erhält die Daten', () => {
    expect(parseSave(serializeSave(ok))).toEqual({ v: 1, ...ok, earned: 0, fleet: [] });
  });
  it('filtert besessene Fahrzeuge: unbekannte raus, höchstens sieben (Level-Obergrenze), fehlend = leer', () => {
    expect(parseSave(serializeSave({ ...ok, owned: ['bike', 'rakete', 'sport'] }))?.owned).toEqual(['bike', 'sport']);
    expect(parseSave(serializeSave({ ...ok, owned: Array(9).fill('taxi') }))?.owned).toHaveLength(7);
    expect(parseSave(serializeSave({ ...ok, owned: ['tank', 'jeep', 'apc'] }))?.owned).toEqual(['tank', 'jeep', 'apc']); // alles Käufliche bleibt erhalten
    const { owned: _o, ...old } = ok; void _o;
    expect(parseSave(JSON.stringify({ v: 1, ...old }))?.owned).toEqual([]);
  });
  it('verwirft ungültige Spielstände', () => {
    expect(parseSave(null)).toBeNull();
    expect(parseSave('kaputt')).toBeNull();
    expect(parseSave(serializeSave({ ...ok, money: -5 }))).toBeNull();
    expect(parseSave(serializeSave({ ...ok, health: 0 }))).toBeNull();
    expect(parseSave(serializeSave({ ...ok, x: NaN }))).toBeNull();
    expect(parseSave(JSON.stringify({ v: 2, ...ok }))).toBeNull();
    expect(parseSave(serializeSave({ ...ok, story: -1 }))).toBeNull();
    expect(parseSave(serializeSave({ ...ok, armor: 500 }))).toBeNull();
  });
  it('alte Spielstände ohne Story laden mit Kapitel 0', () => {
    const { story: _s, armor: _a, rapid: _r, side: _sd, ...old } = ok;
    const loaded = parseSave(JSON.stringify({ v: 1, ...old }));
    expect(loaded?.story).toBe(0);
    expect(loaded?.armor).toBe(0);
    expect(loaded?.rapid).toBe(false);
  });
});

import { engineFreq, heliGain, sirenGain } from '../audio/sfx';
describe('Sound-Hilfen', () => {
  it('Motorfrequenz steigt mit dem Tempo und bleibt begrenzt', () => {
    expect(engineFreq(0)).toBeLessThan(engineFreq(0.5));
    expect(engineFreq(5)).toBe(engineFreq(1));
    expect(engineFreq(-1)).toBe(engineFreq(0));
  });
  it('Sirene nur mit Fahndung und in Reichweite', () => {
    expect(sirenGain(10, 0)).toBe(0);
    expect(sirenGain(500, 3)).toBe(0);
    expect(sirenGain(10, 3)).toBeGreaterThan(sirenGain(100, 3));
    expect(sirenGain(Infinity, 3)).toBe(0);
  });
});

import { officersForStars } from '../npc/police';
describe('Polizisten zu Fuß', () => {
  it('ab 1 Stern, höchstens 3', () => {
    expect(officersForStars(0)).toBe(0);
    expect(officersForStars(1)).toBe(1);
    expect(officersForStars(2)).toBe(2);
    expect(officersForStars(3)).toBe(3);
    expect(officersForStars(5)).toBe(3);
  });
});

import { nearCars, pickHeading } from '../npc/police';
describe('Hindernisumgehung', () => {
  it('geradeaus, wenn frei', () => {
    expect(pickHeading(() => false, 0, 0, 1, 0)).toEqual({ angle: 1, side: 0 });
  });
  it('umgeht eine Wand vor dem Läufer und behält die Seite', () => {
    // Wand bei z > 2 (Ziel liegt in +z), Lücke bei x > 6
    const wall = (x: number, z: number) => z > 2 && x < 6;
    const r = pickHeading(wall, 0, 0, 0, 0);
    expect(r.angle).not.toBe(0);
    const r2 = pickHeading(wall, 0, 0, 0, r.side);
    expect(Math.sign(r2.angle)).toBe(Math.sign(r.angle));
  });
  it('weiter vorausschauende Prüfpunkte erkennen ein fernes Hindernis (Sperre)', () => {
    const wall = (x: number, z: number) => Math.abs(z - 20) < 2 && Math.abs(x) < 8; // Hindernis erst 20 m voraus
    expect(pickHeading(wall, 0, 0, 0, 0).angle).toBe(0); // kurze Prüfpunkte sehen es nicht
    const r = pickHeading(wall, 0, 0, 0, 0, [6, 12, 20]);
    expect(r.angle).not.toBe(0);
    expect(Math.abs(r.angle)).toBeLessThan(Math.PI / 2);
  });
  it('nearCars: Abstand zu Sperrwagen, der eigene Wagen zählt nicht', () => {
    const a = { x: 10, z: 0 }, b = { x: 0, z: 0 };
    expect(nearCars(9, 1, [a, b], 3.4)).toBe(true);
    expect(nearCars(30, 0, [a, b], 3.4)).toBe(false);
    expect(nearCars(10, 0.5, [a], 3.4, a)).toBe(false);
  });
});

import { nearestNode, nodeCoord, stepToward } from '../npc/pedGraph';
describe('Gehweg-Routing', () => {
  it('nächster Knoten liegt in der Nähe des Punktes', () => {
    for (const [x, z] of [[55, 55], [-130, 400], [10, -300], [301.2, 77.7]]) {
      const [i, j] = nearestNode(x, z);
      expect(Math.abs(nodeCoord(i) - x)).toBeLessThan(31);
      expect(Math.abs(nodeCoord(j) - z)).toBeLessThan(31);
    }
  });
  it('Schritt für Schritt erreicht man jeden Zielknoten auf kürzestem Weg', () => {
    for (const [a, b, c, d] of [[0, 0, 9, -7], [-5, 12, 3, 3], [4, 4, 4, 4], [2, -3, -6, -3]]) {
      let i = a, j = b, steps = 0;
      while ((i !== c || j !== d) && steps < 100) { [i, j] = stepToward(i, j, c, d); steps++; }
      expect([i, j]).toEqual([c, d]);
      expect(steps).toBe(Math.abs(c - a) + Math.abs(d - b));
    }
  });
});

import { StoryRunner, cellPos, type Cmd, type StoryCtx } from './story';
import { CHAPTERS } from './chapters';
describe('Story', () => {
  const base = (over: Partial<StoryCtx> = {}): StoryCtx => ({
    px: 1e6, pz: 1e6, drivingTag: null, stars: 0, wrecked: () => false, tagPos: () => null, dialogueActive: false, ...over,
  });

  it('alle Kapitel haben Dialog, Ziele und Belohnung', () => {
    expect(CHAPTERS.length).toBeGreaterThanOrEqual(5);
    for (const c of CHAPTERS) {
      expect(c.intro.length).toBeGreaterThan(0);
      expect(c.outro.length).toBeGreaterThan(0);
      expect(c.objectives.length).toBeGreaterThan(0);
      expect(c.reward).toBeGreaterThan(0);
      // Steal/Destroy-Tags kommen vor jedem Deliver desselben Tags
      const seen = new Set<string>();
      for (const o of c.objectives) {
        if (o.type === 'steal' || o.type === 'destroy') seen.add(o.tag);
        if (o.type === 'deliver') expect(seen.has(o.tag)).toBe(true);
      }
    }
  });

  it('spielt die gesamte Geschichte durch und zahlt alle Belohnungen', () => {
    const r = new StoryRunner(0, CHAPTERS);
    let money = 0, spawned = new Map<string, { x: number; z: number }>(), stars = 0, wreck = new Set<string>();
    let dialogue = 0, driving: string | null = null, px = 1e6, pz = 1e6;
    const exec = (cmds: Cmd[]) => {
      for (const c of cmds) {
        if (c.cmd === 'say') dialogue = 2; // Dialog läuft zwei Aufrufe
        if (c.cmd === 'money') money += c.amount;
        if (c.cmd === 'spawn') spawned.set(c.tag, { x: c.x, z: c.z });
        if (c.cmd === 'heat') stars = 3;
        if (c.cmd === 'despawn' || c.cmd === 'release') spawned.delete(c.tag);
      }
    };
    for (let step = 0; step < 4000 && r.phase !== 'done'; step++) {
      const ch = r.chapter!;
      // Spieler-Verhalten: immer zum aktuellen Ziel
      const m = r.mark;
      if (r.phase === 'offer') { const s = cellPos(ch.start); px = s.x; pz = s.z; }
      else if (m) {
        px = m.x; pz = m.z;
        const o = ch.objectives.find(() => true);
        void o;
      }
      const cur = r.phase === 'play' ? ch.objectives[(r as unknown as { obj: number }).obj] : null;
      if (cur && (cur.type === 'steal' || cur.type === 'deliver')) driving = cur.tag; else if (cur && cur.type === 'destroy') { wreck.add(cur.tag); driving = null; } else driving = null;
      if (cur && cur.type === 'escape') stars = step % 3 === 0 ? 0 : stars; // nach einiger Zeit entkommen
      const air = !!cur && (cur.type === 'fly' || cur.type === 'altitude' || (cur.type === 'goto' && !!cur.flying));
      const ctx = base({ px, pz, drivingTag: driving, stars, wrecked: (t) => wreck.has(t) && cur?.type === 'destroy', tagPos: (t) => spawned.get(t) ?? null, dialogueActive: dialogue > 0, interiorKind: cur?.type === 'enter' ? cur.kind : null, flying: air, altitude: air ? 100 : 0 });
      exec(r.update(0.5, ctx));
      if (dialogue > 0) dialogue--;
    }
    expect(r.phase).toBe('done');
    expect(r.index).toBe(CHAPTERS.length);
    expect(money).toBe(CHAPTERS.reduce((s, c) => s + c.reward, 0));
    expect(spawned.size).toBe(0);
  });

  it('Fehlschlag: Fahrzeuge entfernt, Kapitel beginnt von vorn', () => {
    const r = new StoryRunner(1, CHAPTERS);
    const s = cellPos(r.chapter!.start);
    let cmds = r.update(0.1, base({ px: s.x, pz: s.z }));
    expect(cmds[0].cmd).toBe('say');
    r.update(0.1, base({ px: s.x, pz: s.z, dialogueActive: true }));
    r.update(0.1, base({ px: s.x, pz: s.z })); // Dialog zu Ende: Kapitel startet
    cmds = r.update(0.1, base({ px: s.x, pz: s.z }));
    expect(cmds.some((c) => c.cmd === 'spawn')).toBe(true);
    const f = r.fail();
    expect(f.some((c) => c.cmd === 'despawn')).toBe(true);
    expect(r.phase).toBe('offer');
    expect(r.index).toBe(1);
  });

  it('Zeitlimit lässt die Lieferung scheitern', () => {
    const r = new StoryRunner(1, CHAPTERS);
    const s = cellPos(r.chapter!.start);
    r.update(0.1, base({ px: s.x, pz: s.z }));
    r.update(0.1, base({ px: s.x, pz: s.z, dialogueActive: true }));
    r.update(0.1, base({ px: s.x, pz: s.z }));
    const car = cellPos({ ci: -2, cj: 1 });
    r.update(0.1, base({ px: car.x, pz: car.z, drivingTag: 'sport1' })); // gestohlen
    let failed = false;
    for (let i = 0; i < 400 && !failed; i++) failed = r.update(1, base({ drivingTag: 'sport1' })).some((c) => c.cmd === 'banner');
    expect(failed).toBe(true);
    expect(r.phase).toBe('offer');
  });

  it('gespeicherter Fortschritt wird übernommen', () => {
    expect(new StoryRunner(2, CHAPTERS).chapter!.id).toBe(CHAPTERS[2].id);
    expect(new StoryRunner(99, CHAPTERS).phase).toBe('done');
  });
});

import { SHOPS, type ShopCtx } from './shops';
import { buy } from './shopBuy';
describe('Läden', () => {
  const ctx = (over: Partial<ShopCtx> = {}, stats = new PlayerStats()): ShopCtx => ({ stats, repair: () => 'ok', recolor: () => true, ...over });
  it('Rüstung fängt Schaden ab, danach geht er auf die Gesundheit', () => {
    const s = new PlayerStats();
    s.addArmor(50);
    s.damage(40);
    expect(s.armor).toBeCloseTo(22);
    expect(s.health).toBeCloseTo(200 - 12 * PlayerStats.DAMAGE_TAKEN);
    s.damage(1000);
    expect(s.armor).toBe(0);
    expect(s.dead).toBe(true);
  });
  it('Essen: nur mit Geld und nur wenn verletzt', () => {
    const s = new PlayerStats();
    expect(buy('food', 0, ctx({}, s)).ok).toBe(false); // topfit
    s.health = 30;
    const m = s.money;
    expect(buy('food', 0, ctx({}, s)).ok).toBe(true);
    expect(s.health).toBe(110);
    expect(s.money).toBe(m - SHOPS.food.items[0].price);
    s.health = 10; s.money = 5;
    expect(buy('food', 1, ctx({}, s)).ok).toBe(false);
    expect(s.money).toBe(5);
  });
  it('Café: Kaffee und Kuchen heilen, nur mit Geld und nur wenn verletzt', () => {
    const s = new PlayerStats();
    expect(buy('cafe', 0, ctx({}, s)).ok).toBe(false); // topfit
    s.health = 30;
    const m = s.money;
    expect(buy('cafe', 0, ctx({}, s)).ok).toBe(true);
    expect(s.health).toBe(70);
    expect(s.money).toBe(m - SHOPS.cafe.items[0].price);
    s.health = 10;
    expect(buy('cafe', 1, ctx({}, s)).ok).toBe(true);
    expect(s.health).toBe(100);
    s.health = 10; s.money = 1;
    expect(buy('cafe', 1, ctx({}, s)).ok).toBe(false); // zu wenig Geld
    expect(s.health).toBe(10);
  });
  it('Waffenladen: Weste und einmaliger Umbau', () => {
    const s = new PlayerStats(); s.money = 1000;
    expect(buy('gun', 0, ctx({}, s)).ok).toBe(true);
    expect(s.armor).toBe(50);
    expect(buy('gun', 1, ctx({}, s)).ok).toBe(true);
    expect(s.rapid).toBe(true);
    const m = s.money;
    expect(buy('gun', 1, ctx({}, s)).ok).toBe(false);
    expect(s.money).toBe(m);
  });
  it('Werkstatt: zahlt nur bei erfolgreicher Reparatur', () => {
    const s = new PlayerStats(); s.money = 1000;
    for (const r of ['none', 'full', 'wrecked'] as const) {
      expect(buy('garage', 0, ctx({ repair: () => r }, s)).ok).toBe(false);
      expect(s.money).toBe(1000);
    }
    expect(buy('garage', 0, ctx({}, s)).ok).toBe(true);
    expect(s.money).toBe(850);
    expect(buy('garage', 1, ctx({ recolor: () => false }, s)).ok).toBe(false);
    expect(buy('garage', 7, ctx({}, s)).ok).toBe(false);
  });
});

import { sideChapters } from './chapters';
import { propertyPos } from './home';
import { PIER_LEN, PIER_X, PIER_Z } from '../world/terrain';
const SIDE_CHAPTERS = sideChapters({ doorOf: (id) => propertyPos(id).door, PIER_X, PIER_Z, PIER_LEN });
describe('Nebenmissionen und neue Kapitel', () => {
  it('Hauptgeschichte hat zwölf Kapitel und endet mit dem ENDE-Hinweis', () => {
    expect(CHAPTERS.length).toBe(12);
    expect(CHAPTERS[11].outro.some((l) => l.text.startsWith('ENDE'))).toBe(true);
    expect(CHAPTERS.slice(0, 11).every((c) => !c.outro.some((l) => l.text.startsWith('ENDE')))).toBe(true);
  });
  it('Nebenaufträge haben eigene Tags und gültige Ziele', () => {
    const mainTags = new Set(CHAPTERS.flatMap((c) => c.objectives.flatMap((o) => ('tag' in o ? [o.tag] : []))));
    expect(SIDE_CHAPTERS.length).toBeGreaterThanOrEqual(6);
    for (const c of SIDE_CHAPTERS) {
      const seen = new Set<string>();
      for (const o of c.objectives) {
        if ('tag' in o) { expect(mainTags.has(o.tag)).toBe(false); expect(o.tag.startsWith('side-')).toBe(true); }
        if (o.type === 'steal' || o.type === 'destroy') seen.add(o.tag);
        if (o.type === 'deliver') expect(seen.has(o.tag)).toBe(true);
      }
    }
  });
  it('Nebenaufträge laufen in Schleife, jede Runde zahlt 25 % mehr', () => {
    const r = new StoryRunner(0, SIDE_CHAPTERS, true);
    const pays: number[] = [];
    let dialogue = 0, drivingTag: string | null = null, stars = 0;
    const wreck = new Set<string>();
    for (let step = 0; step < 20000 && pays.length < SIDE_CHAPTERS.length * 2; step++) {
      const ch = r.chapter!;
      let px = 1e6, pz = 1e6;
      const cur = r.phase === 'play' ? ch.objectives[(r as unknown as { obj: number }).obj] : null;
      if (r.phase === 'offer') { const s = cellPos(ch.start); px = s.x; pz = s.z; } else if (r.mark) { px = r.mark.x; pz = r.mark.z; }
      drivingTag = cur && (cur.type === 'steal' || cur.type === 'deliver') ? cur.tag : null;
      if (cur && cur.type === 'destroy') wreck.add(cur.tag);
      if (cur && cur.type === 'escape') stars = step % 3 === 0 ? 0 : 2;
      const cmds = r.update(0.5, { px, pz, drivingTag, stars, interiorKind: cur && (cur.type === 'enter' || cur.type === 'hold') ? cur.kind : null, flying: cur?.type === 'fly' || cur?.type === 'altitude' || (cur?.type === 'goto' && !!cur.flying), boating: cur?.type === 'goto' && !!cur.boat, altitude: cur?.type === 'altitude' ? cur.min + 1 : 100, wrecked: (t) => wreck.has(t) && cur?.type === 'destroy', tagPos: () => null, dialogueActive: dialogue > 0 });
      for (const c of cmds) { if (c.cmd === 'say') dialogue = 2; if (c.cmd === 'money') pays.push(c.amount); }
      if (dialogue > 0) dialogue--;
    }
    const n = SIDE_CHAPTERS.length;
    expect(pays.length).toBe(n * 2);
    expect(pays[n]).toBe(Math.round(SIDE_CHAPTERS[0].reward * 1.25));
    expect(pays[n * 2 - 1]).toBe(Math.round(SIDE_CHAPTERS[n - 1].reward * 1.25));
    expect(r.phase).not.toBe('done');
    expect(new StoryRunner(n + 2, SIDE_CHAPTERS, true).progress).toBe(n + 2);
  });
});

import { DEALER_STOCK, MAX_OWNED } from './shops';
import { buy as buyItem } from './shopBuy';
describe('Autohaus', () => {
  const mk = (money: number, ok = true) => {
    const s = new PlayerStats(); s.money = money;
    const got: string[] = [];
    return { s, got, ctx: { stats: s, repair: () => 'none' as const, recolor: () => false, deliver: (k: string) => { if (!ok) return false; got.push(k); return true; } } };
  };
  it('verkauft in der Reihenfolge des Sortiments und zieht den Preis ab', () => {
    const { s, got, ctx } = mk(10000);
    expect(buyItem('dealer', 3, ctx).ok).toBe(true);
    expect(got).toEqual([DEALER_STOCK[3]]);
    expect(s.money).toBe(10000 - 6500);
  });
  it('zu wenig Geld: kein Fahrzeug, kein Abzug', () => {
    const { s, got, ctx } = mk(1000);
    expect(buyItem('dealer', 0, ctx).ok).toBe(false);
    expect(got).toEqual([]);
    expect(s.money).toBe(1000);
  });
  it('voller Parkplatz: es wird nicht bezahlt', () => {
    const { s, ctx } = mk(10000, false);
    const r = buyItem('dealer', 0, ctx);
    expect(r.ok).toBe(false);
    expect(r.msg).toContain(String(MAX_OWNED));
    expect(s.money).toBe(10000);
  });
});

import { Loadout, WEAPONS } from '../combat/weapons';
describe('Waffenladen: Waffen und Munition', () => {
  const mk = (money: number) => { const s = new PlayerStats(); s.money = money; const lo = new Loadout(); return { s, lo, ctx: { stats: s, repair: () => 'none' as const, recolor: () => false, loadout: lo } }; };
  it('neue Waffen kosten, kommen geladen und werden gleich gewählt; doppelt kaufen geht nicht', () => {
    const { s, lo, ctx } = mk(10000);
    expect(buyItem('gun', 2, ctx).ok).toBe(true);
    expect(lo.owned.has('smg')).toBe(true);
    expect(lo.current).toBe('smg');
    expect(lo.ammo.smg.mag).toBe(30);
    expect(s.money).toBe(9100);
    expect(buyItem('gun', 2, ctx).ok).toBe(false);
    expect(s.money).toBe(9100);
    expect(buyItem('gun', 3, ctx).ok && buyItem('gun', 4, ctx).ok).toBe(true);
    expect(s.money).toBe(9100 - 1200 - 2500);
  });
  it('Granaten in Fünferpacks bis zur Obergrenze, Munitionspaket nur wenn Platz ist', () => {
    const { s, lo, ctx } = mk(10000);
    for (let i = 0; i < 3; i++) expect(buyItem('gun', 5, ctx).ok).toBe(true);
    expect(lo.total('grenade')).toBe(15);
    expect(buyItem('gun', 5, ctx).ok).toBe(false);
    expect(s.money).toBe(10000 - 750);
    lo.ammo.pistol = { mag: 12, reserve: 108 }; // voll
    expect(buyItem('gun', 6, ctx).ok).toBe(false);
    lo.ammo.pistol.reserve = 10;
    expect(buyItem('gun', 6, ctx).ok).toBe(true);
    expect(lo.ammo.pistol.reserve).toBe(46);
  });
  it('Schläger einmalig, ohne Waffenlager keine Waffenkäufe, Weste und Schnellfeuer bleiben', () => {
    const { lo, ctx } = mk(5000);
    expect(buyItem('gun', 7, ctx).ok).toBe(true);
    expect(lo.bat).toBe(true);
    expect(buyItem('gun', 7, ctx).ok).toBe(false);
    expect(buyItem('gun', 2, { stats: ctx.stats, repair: ctx.repair, recolor: ctx.recolor }).ok).toBe(false);
    expect(buyItem('gun', 0, ctx).ok).toBe(true);
    expect(buyItem('gun', 1, ctx).ok).toBe(true);
  });
  it('Revolver und Scharfschützengewehr im Waffenladen, Scharfschützengewehr auch beim Kommando', () => {
    const { s, lo, ctx } = mk(20000);
    expect(buyItem('gun', 8, ctx).ok).toBe(true);
    expect(lo.current).toBe('revolver');
    expect(lo.ammo.revolver.mag).toBe(6);
    expect(buyItem('gun', 8, ctx).ok).toBe(false);
    expect(buyItem('gun', 9, ctx).ok).toBe(true);
    expect(lo.current).toBe('sniper');
    expect(s.money).toBe(20000 - 700 - 4000);
    const m = mk(20000);
    expect(buyItem('military', 5, m.ctx).ok).toBe(true);
    expect(m.lo.owned.has('sniper')).toBe(true);
    expect(buyItem('military', 5, m.ctx).ok).toBe(false);
  });
});

describe('Hubschrauber-Ton', () => {
  it('leise in der Ferne, lauter in der Nähe, ohne Hubschrauber stumm', () => {
    expect(heliGain(Infinity)).toBe(0);
    expect(heliGain(400)).toBe(0);
    expect(heliGain(20)).toBeGreaterThan(heliGain(150));
    expect(heliGain(150)).toBeGreaterThan(0);
  });
});

describe('Fahndung: Abhängen', () => {
  it('kühlt weit entfernt schneller ab als in Sichtweite ohne Sichtkontakt', () => {
    const a = new Wanted(), b = new Wanted();
    a.crime(5); b.crime(5);
    for (let i = 0; i < 100; i++) { a.update(0.1, false, true); b.update(0.1, false, false); }
    expect(a.heat).toBeLessThan(b.heat);
    a.crime(3); a.update(0.1, false, true); a.update(0.1, true);
    expect(a.unseen).toBe(0);
  });
});

import { ARMY_HELI_CD, ARMY_HELI_DAMAGE, TANK_CD } from '../npc/police';
import { HELI_DAMAGE } from '../npc/helicopter';
describe('Militär-Balance (5 Sterne)', () => {
  it('Armee-Hubschrauber feuert öfter und härter als der Polizeihubschrauber, bleibt aber unter dem doppelten Schaden', () => {
    expect(ARMY_HELI_DAMAGE).toBeGreaterThan(1);
    expect(ARMY_HELI_DAMAGE).toBeLessThanOrEqual(2);
    expect(ARMY_HELI_CD[0] + ARMY_HELI_CD[1] / 2).toBeLessThan(1.8 + 1.4 / 2); // kürzere Pause als die Polizei
    expect(HELI_DAMAGE * ARMY_HELI_DAMAGE).toBeLessThan(5);
  });
  it('Panzer: Feuerpause zwischen vier und siebeneinhalb Sekunden', () => {
    expect(TANK_CD[0]).toBeGreaterThanOrEqual(4);
    expect(TANK_CD[0] + TANK_CD[1]).toBeLessThanOrEqual(7.5);
  });
});

import { loadSave, clearSave, BACKUP_KEY, DELETED_KEY } from './save';
describe('Spielstand-Sicherung', () => {
  it('unlesbarer Stand wird nicht verworfen, sondern kopiert', () => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    store.set('gta-save-v1', '{"v":1,"money":-5}');
    expect(loadSave()).toBeNull();
    expect(store.get(BACKUP_KEY)).toBe('{"v":1,"money":-5}');
    delete (globalThis as any).localStorage;
  });
  it('Stand mit neuerer, unbekannter Version landet in der Sicherung', () => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    const future = JSON.stringify({ v: SAVE_VERSION + 1, money: 5, health: 100, timeOfDay: 0.5, missionsCompleted: 0, x: 0, z: 0 });
    store.set('gta-save-v1', future);
    expect(loadSave()).toBeNull();
    expect(store.get(BACKUP_KEY)).toBe(future);
    expect(store.has(PRE_MIGRATION_KEY)).toBe(false);
    delete (globalThis as any).localStorage;
  });
  it('Neues Spiel löscht den Stand, hebt aber eine Kopie auf', () => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    store.set('gta-save-v1', '{"v":1,"money":77}');
    clearSave();
    expect(store.has('gta-save-v1')).toBe(false);
    expect(store.get(DELETED_KEY)).toBe('{"v":1,"money":77}');
    clearSave(); // ohne Stand: die Kopie bleibt
    expect(store.get(DELETED_KEY)).toBe('{"v":1,"money":77}');
    delete (globalThis as any).localStorage;
  });
});

import { migrate, SAVE_VERSION, PRE_MIGRATION_KEY, type Migration } from './save';
describe('Spielstand-Migration', () => {
  const v1 = { money: 1234, health: 80, timeOfDay: 0.3, missionsCompleted: 2, x: 55, z: -20, story: 2, armor: 30, rapid: true, side: 3, owned: ['taxi', 'sport'] };
  it('v1-Stand lädt unter einer Version 2 mit gleichen Werten', () => {
    const raw = JSON.stringify({ v: 1, ...v1 });
    const same: Record<number, Migration> = { 1: (o) => o };
    const now = parseSave(raw)!, later = parseSave(raw, same, 2)!;
    expect(later.v).toBe(2);
    expect({ ...later, v: now.v }).toEqual(now);
  });
  it('führt die Schritte der Reihe nach aus', () => {
    const steps: Record<number, Migration> = { 1: (o) => ({ ...o, cash: o.money }), 2: ({ cash, ...o }) => ({ ...o, money: (cash as number) * 2 }) };
    expect(migrate({ v: 1, money: 5 }, steps, 3)).toEqual({ v: 3, money: 10 });
    expect(parseSave(JSON.stringify({ v: 1, ...v1 }), steps, 3)?.money).toBe(2468);
  });
  it('verwirft fehlende Schritte, ungültige und neuere Versionen', () => {
    expect(migrate({ v: 1 }, {}, 2)).toBeNull();
    expect(migrate({ v: 3 }, {}, 2)).toBeNull();
    expect(migrate({ v: 0 })).toBeNull();
    expect(migrate({ v: '1' })).toBeNull();
    expect(migrate({})).toBeNull();
    expect(parseSave('null')).toBeNull();
    expect(parseSave('5')).toBeNull();
  });
  it('heute gibt es nur Version 1, der Speicherschlüssel bleibt', () => {
    expect(SAVE_VERSION).toBe(1);
    expect(JSON.parse(serializeSave(v1)).v).toBe(SAVE_VERSION);
  });
  it('vor einer Migration bleibt der Rohstand erhalten', () => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    store.set('gta-save-v1', JSON.stringify({ v: SAVE_VERSION, ...v1 }));
    expect(loadSave()).not.toBeNull();
    expect(store.has(PRE_MIGRATION_KEY)).toBe(false); // aktuelle Version: nichts zu sichern
    delete (globalThis as any).localStorage;
  });
});

describe('Missionsvielfalt', () => {
  it('erzeugt alle sechs Arten, jede gültig', () => {
    let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const titles = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const m = generateMission(r, 55, 55);
      titles.add(m.title);
      expect(m.steps.length).toBeGreaterThan(1);
      expect(m.reward).toBeGreaterThan(100);
      expect(m.timeLimit).toBeGreaterThan(20);
    }
    expect([...titles].sort()).toEqual(['Botengang zu Fuß', 'Eilfahrt', 'Kurierfahrt', 'Landlieferung', 'Mehrfachlieferung', 'Straßenrennen']);
  });
  it('Landlieferung endet draußen im Umland auf festem Boden', () => {
    let s = 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 20; i++) {
      const p = wildDropoff(r, 55, 55)!;
      expect(p).not.toBeNull();
      expect(isCityChunk(Math.floor(p.x / CHUNK_SIZE), Math.floor(p.z / CHUNK_SIZE))).toBe(false);
      expect(terrainHeight(p.x, p.z)).toBeGreaterThan(SEA_LEVEL);
    }
  });
});

import { TANK_PRICE } from './shops';
import { Gear, MAX_CHARGES, MAX_SMOKES } from './gear';
describe('Kampfpanzer kaufen', () => {
  const ctx = (over: Partial<ShopCtx> = {}, stats = new PlayerStats()): ShopCtx => ({ stats, repair: () => 'ok', recolor: () => true, ...over });
  const idx = SHOPS.military.items.findIndex((i) => i.price === TANK_PRICE);
  it('steht im Kommando der Basis und kostet nur bei erfolgreicher Lieferung', () => {
    expect(idx).toBe(4);
    const s = new PlayerStats(); s.money = TANK_PRICE + 10;
    expect(buy('military', idx, ctx({ deliverTank: () => false }, s)).ok).toBe(false);
    expect(s.money).toBe(TANK_PRICE + 10);
    expect(buy('military', idx, ctx({ deliverTank: () => true }, s)).ok).toBe(true);
    expect(s.money).toBe(10);
  });
  it('ohne genug Geld gibt es keinen Panzer', () => {
    let called = false;
    expect(buy('military', idx, ctx({ deliverTank: () => (called = true) })).ok).toBe(false);
    expect(called).toBe(false);
  });
});

describe('Militärausrüstung kaufen', () => {
  const ctx = (over: Partial<ShopCtx> = {}, stats = new PlayerStats()): ShopCtx => ({ stats, repair: () => 'ok', recolor: () => true, ...over });
  const rich = () => { const s = new PlayerStats(); s.money = 1e6; return s; };
  it('Leichtes MG im Kommando: einmal, mit Magazin und Vorrat', () => {
    const s = rich(), lo = new Loadout();
    expect(buy('military', 6, ctx({ loadout: lo }, s)).ok).toBe(true);
    expect(lo.owned.has('lmg')).toBe(true);
    expect(lo.current).toBe('lmg');
    expect(lo.ammo.lmg.mag).toBe(75);
    const m = s.money;
    expect(buy('military', 6, ctx({ loadout: lo }, s)).ok).toBe(false);
    expect(s.money).toBe(m);
  });
  it('Jeep und Radpanzer: der Typ geht an die Lieferung, gezahlt wird nur bei Erfolg', () => {
    const got: string[] = [];
    const s = rich();
    expect(buy('military', 7, ctx({ deliverTank: (k) => { got.push(k ?? ''); return false; } }, s)).ok).toBe(false);
    expect(s.money).toBe(1e6);
    expect(buy('military', 7, ctx({ deliverTank: (k) => { got.push(k ?? ''); return true; } }, s)).ok).toBe(true);
    expect(buy('military', 8, ctx({ deliverTank: (k) => { got.push(k ?? ''); return true; } }, s)).ok).toBe(true);
    expect(got).toEqual(['jeep', 'jeep', 'apc']);
    expect(s.money).toBe(1e6 - SHOPS.military.items[7].price - SHOPS.military.items[8].price);
  });
  it('Raketenwerfer (Ziffer 12) geht ans Waffenlager, nicht an die Flotte', () => {
    const lo = new Loadout(), s = rich();
    expect(SHOPS.military.items[11].label).toMatch(/^Raketenwerfer/);
    expect(buy('military', 11, ctx({ loadout: lo, buyFleet: () => { throw new Error('Flotte'); } }, s)).ok).toBe(true);
    expect(lo.owned.has('rpg')).toBe(true);
  });
  it('Truppentransporter: Typ armytruck an die Lieferung, Patrouillenboot über die Flotte', () => {
    const got: string[] = [], asked: string[] = [];
    const s = rich();
    expect(SHOPS.military.items[12].label).toMatch(/^Truppentransporter/);
    expect(SHOPS.military.items[13].label).toMatch(/^Patrouillenboot/);
    expect(buy('military', 12, ctx({ deliverTank: (k) => { got.push(k ?? ''); return true; } }, s)).ok).toBe(true);
    expect(got).toEqual(['armytruck']);
    expect(buy('military', 13, ctx({ buyFleet: (k) => { asked.push(k); return { ok: true, msg: 'ok' }; } }, s)).ok).toBe(true);
    expect(asked).toEqual(['pboat']);
  });
  it('Nachtsicht, Sprengladungen und Rauchgranaten: Vorrat, Obergrenze, nur einmal ein Gerät', () => {
    const gear = new Gear(), s = rich();
    expect(buy('military', 14, ctx({ gear }, s)).ok).toBe(true);
    expect(gear.nvg).toBe(true);
    expect(buy('military', 14, ctx({ gear }, s)).ok).toBe(false);
    const m = s.money;
    while (buy('military', 15, ctx({ gear }, s)).ok);
    expect(gear.charges).toBe(MAX_CHARGES);
    while (buy('military', 16, ctx({ gear }, s)).ok);
    expect(gear.smokes).toBe(MAX_SMOKES);
    expect(s.money).toBeLessThan(m);
    expect(buy('military', 15, ctx({}, s)).ok).toBe(false); // ohne Lager
  });
  it('Kampfhubschrauber und Militärjet laufen über die Flotte', () => {
    const asked: string[] = [];
    const r = (i: number) => buy('military', i, ctx({ buyFleet: (k) => { asked.push(k); return { ok: true, msg: 'ok' }; } }, rich()));
    expect(r(9).ok).toBe(true); expect(r(10).ok).toBe(true);
    expect(asked).toEqual(['mheli', 'mjet']);
    expect(buy('military', 9, ctx({}, rich())).ok).toBe(false); // ohne Flugdienst
  });
  it('Waffenladen: Kampfschrotflinte und Selbstladegewehr, jede nur einmal', () => {
    const s = rich(), lo = new Loadout();
    expect(SHOPS.gun.items).toHaveLength(12);
    expect(buy('gun', 10, ctx({ loadout: lo }, s)).ok).toBe(true);
    expect(buy('gun', 11, ctx({ loadout: lo }, s)).ok).toBe(true);
    expect(lo.owned.has('autoshot') && lo.owned.has('dmr')).toBe(true);
    expect(buy('gun', 10, ctx({ loadout: lo }, s)).ok).toBe(false);
    expect(buy('gun', 11, ctx({ loadout: lo }, s)).ok).toBe(false);
  });
  it('neue Waffen überstehen Speichern und Laden, Schrot trifft mit vielen Kugeln', () => {
    const lo = new Loadout();
    for (const id of ['autoshot', 'dmr', 'lmg'] as const) lo.give(id);
    const back = Loadout.fromJSON(JSON.parse(JSON.stringify(lo.toJSON())));
    expect([...back.owned].sort()).toEqual([...lo.owned].sort());
    expect(back.ammo.lmg).toEqual(lo.ammo.lmg);
    expect(WEAPONS.autoshot.pellets).toBeGreaterThan(1);
    expect(WEAPONS.dmr.scope).toBeGreaterThan(0);
    expect(WEAPONS.lmg.cooldown).toBeLessThan(WEAPONS.rifle.cooldown);
  });
});

import { desertCheckpoints, inDesert } from './missions';
describe('Wüstenrennen', () => {
  const r = () => { let s = 3; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
  // Wüste liegt im Osten: Punkt weit draußen suchen
  const start = (() => { for (let x = 900; x < 4000; x += 50) if (inDesert(x, 100)) return { x, z: 100 }; return null; })()!;
  it('gibt es nur in der Wüste, mit fünf Checkpoints auf festem Boden außerhalb der Stadt', () => {
    expect(start).not.toBeNull();
    expect(inDesert(55, 55)).toBe(false);
    const rand = r();
    let found = 0;
    for (let i = 0; i < 40 && found < 3; i++) {
      const m = generateMission(rand, start.x, start.z);
      if (m.title !== 'Wüstenrennen') continue;
      found++;
      expect(m.race && m.offroad).toBe(true);
      expect(m.steps).toHaveLength(5);
      for (const s of m.steps) {
        expect(terrainHeight(s.x, s.z)).toBeGreaterThan(SEA_LEVEL + 1);
        expect(isCityChunk(Math.floor(s.x / CHUNK_SIZE), Math.floor(s.z / CHUNK_SIZE))).toBe(false);
      }
    }
    expect(found).toBeGreaterThan(0);
  });
  it('im Umland nur Wüstenrennen oder Stadtlieferung, nie Stadtmissionen mit Rasterkreuzungen im Gelände', () => {
    const rand = r();
    const titles = new Set<string>();
    for (const [x, z] of [[start.x, start.z], [start.x + 400, start.z - 300], [0, -1600], [-1500, 0]]) {
      const mm = new MissionManager(rand);
      for (let i = 0; i < 25; i++) {
        mm.offerNear(x, z);
        expect(isCityChunk(Math.floor(mm.offer.x / CHUNK_SIZE), Math.floor(mm.offer.z / CHUNK_SIZE))).toBe(false);
        expect(terrainHeight(mm.offer.x, mm.offer.z)).toBeGreaterThan(SEA_LEVEL);
        const m = generateMission(rand, mm.offer.x, mm.offer.z);
        titles.add(m.title);
        if (m.title !== 'Stadtlieferung') continue;
        const [a, b] = m.steps;
        expect(isCityChunk(Math.floor(a.x / CHUNK_SIZE), Math.floor(a.z / CHUNK_SIZE))).toBe(false);
        expect(terrainHeight(a.x, a.z)).toBeGreaterThan(SEA_LEVEL);
        expect(isCityChunk(Math.floor(b.x / CHUNK_SIZE), Math.floor(b.z / CHUNK_SIZE))).toBe(true);
      }
    }
    expect([...titles].sort()).toEqual(['Stadtlieferung', 'Wüstenrennen']);
  });
  it('auf dem Meer (Boot) liegt der Startmarker am nächsten Land', () => {
    const mm = new MissionManager(r());
    for (let i = 0; i < 10; i++) { mm.offerNear(0, 1600); expect(terrainHeight(mm.offer.x, mm.offer.z)).toBeGreaterThan(SEA_LEVEL); }
  });
  it('Checkpoints liegen 220 bis 380 m auseinander', () => {
    const cps = desertCheckpoints(r(), start.x, start.z);
    expect(cps).toHaveLength(5);
    let p = start;
    for (const c of cps) { const d = Math.hypot(c.x - p.x, c.z - p.z); expect(d).toBeGreaterThan(219); expect(d).toBeLessThan(381); p = c; }
  });
});

describe('Geld bleibt gültig', () => {
  it('ignoriert NaN und Unendlich bei earn (sonst wäre der Spielstand unlesbar)', () => {
    const s = new PlayerStats(); const m = s.money, e = s.earned;
    s.earn(NaN); s.earn(-NaN); s.earn(Infinity); s.earn(-Infinity);
    expect(s.money).toBe(m); expect(s.earned).toBe(e);
    s.earn(25); expect(s.money).toBe(m + 25);
  });
});
