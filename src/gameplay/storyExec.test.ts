import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { runStoryCommands, STORY_HEAT_FACTOR, type StoryExecEnv } from './storyExec';
import { VEHICLE_SPECS, type Vehicle } from '../vehicles/vehicle';

function setup(driving: () => Vehicle | null = () => null) {
  const log: string[] = [];
  const env: StoryExecEnv = {
    scene: new THREE.Scene(), vehicles: [], storyVehicles: new Map(),
    say: (l) => log.push('say:' + l.length), reward: (a) => log.push('reward:' + a), crime: (a) => log.push('crime:' + a), banner: (t) => log.push('banner:' + t),
    route: (x, z) => log.push(`route:${x},${z}`), bounty: (n) => log.push('bounty:' + n),
    actors: null, choose: (title, _text, options, onPick) => { log.push(`choose:${title}:${options.length}`); onPick(1); }, picked: (i) => log.push('picked:' + i),
    driving, dismount: (x, z) => log.push(`dismount:${Math.round(x)},${Math.round(z)}`),
  };
  return { env, log };
}

describe('Story-Befehle ausführen', () => {
  it('Dialog, Geld, Meldung und Hitze (alte Skala mal 3)', () => {
    const { env, log } = setup();
    runStoryCommands([{ cmd: 'say', lines: [{ who: 'A', text: 'Hi' } as never] }, { cmd: 'money', amount: 200 }, { cmd: 'banner', text: 'X' }, { cmd: 'heat', amount: 2 }], env);
    expect(log).toEqual(['say:1', 'reward:200', 'banner:X', 'crime:' + 2 * STORY_HEAT_FACTOR]);
  });
  it('spawn legt ein Fahrzeug mit Tag an, release macht es wegräumbar, despawn entfernt es', () => {
    const { env } = setup();
    runStoryCommands([{ cmd: 'spawn', tag: 'a', spec: 'sport', x: 5, z: 6 }], env);
    const v = env.storyVehicles.get('a')!;
    expect(env.vehicles).toContain(v);
    expect(env.scene.children).toContain(v.group);
    runStoryCommands([{ cmd: 'release', tag: 'a' }], env);
    expect(v.disposable).toBe(true);
    expect(env.vehicles).toContain(v); // bleibt in der Welt
    runStoryCommands([{ cmd: 'spawn', tag: 'b', spec: 'van', x: 0, z: 0 }, { cmd: 'despawn', tag: 'b' }], env);
    expect(env.storyVehicles.has('b')).toBe(false);
    expect(env.vehicles.length).toBe(1);
  });
  it('despawn eines Fahrzeugs, in dem der Spieler sitzt, setzt ihn daneben ab', () => {
    let cur: Vehicle | null = null;
    const { env, log } = setup(() => cur);
    runStoryCommands([{ cmd: 'spawn', tag: 'c', spec: 'sedan', x: 10, z: 20 }], env);
    cur = env.storyVehicles.get('c')!;
    runStoryCommands([{ cmd: 'despawn', tag: 'c' }], env);
    expect(log.some((l) => l.startsWith('dismount:'))).toBe(true);
    expect(env.vehicles.length).toBe(0);
  });
  it('Entscheidung öffnet die Auswahl und gibt die Antwort zurück, Kopfgeld wird ausgesetzt', () => {
    const { env, log } = setup();
    runStoryCommands([{ cmd: 'choose', title: 'Frage', text: 't', options: [{ id: 'a', label: 'A', desc: '' }, { id: 'b', label: 'B', desc: '' }] }, { cmd: 'bounty', amount: 10000 }], env);
    expect(log).toEqual(['choose:Frage:2', 'picked:1', 'bounty:10000']);
  });
  it('andere Fahrzeugarten behalten ihre Farbe, bekannte bekommen die Auftragsfarbe', () => {
    const { env } = setup();
    runStoryCommands([{ cmd: 'spawn', tag: 'm', spec: 'garbage', x: 0, z: 0 }, { cmd: 'spawn', tag: 's', spec: 'sport', x: 30, z: 0 }], env);
    expect(env.storyVehicles.get('m')!.spec.color).toBe(VEHICLE_SPECS.garbage.color);
    expect(env.storyVehicles.get('s')!.spec.color).toBe(0xe03a2a);
  });
  it('unbekannter Tag wird ignoriert', () => {
    const { env } = setup();
    expect(() => runStoryCommands([{ cmd: 'despawn', tag: 'nix' }, { cmd: 'release', tag: 'nix' }], env)).not.toThrow();
  });
});
