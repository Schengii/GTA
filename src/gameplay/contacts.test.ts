import { describe, expect, it } from 'vitest';
import { contactSpots } from './contacts';
import type { Chapter } from './story';

const chapter = (id: string, who: string, x = 0, z = 0): Chapter => ({
  id, title: id, start: { x, z }, reward: 0, outro: [],
  intro: [{ who: 'Erzähler', text: '…' }, { who: 'Kai', text: 'Hallo' }, { who, text: 'Komm her' }],
  objectives: [{ type: 'goto', radius: 5, text: 'Bar', x: x + 100, z }],
});

describe('contactSpots', () => {
  it('stellt den ersten Sprecher außer Kai und Erzähler neben den Startpunkt', () => {
    expect(contactSpots([{ chapter: chapter('job', 'Mila'), phase: 'offer' }], 0, 0)).toEqual([{ who: 'Mila', x: 3.6, z: 3.4 }]);
  });
  it('zeigt Auftraggeber nur bis 160 m und nicht nach der Einleitung', () => {
    expect(contactSpots([{ chapter: chapter('job', 'Mila'), phase: 'intro' }], 300, 0)).toEqual([]);
    expect(contactSpots([{ chapter: chapter('job', 'Mila'), phase: 'play' }], 0, 0)).toEqual([]);
    expect(contactSpots([{ chapter: null, phase: 'offer' }], 0, 0)).toEqual([]);
  });
  it('Voss wartet im Kapitel ankunft auch später, dann am ersten Ziel', () => {
    expect(contactSpots([{ chapter: chapter('ankunft', 'Voss'), phase: 'play' }], 100, 0)).toEqual([{ who: 'Voss', x: 103.6, z: 3.4 }]);
  });
  it('dieselbe Person erscheint nur einmal', () => {
    const r = contactSpots([{ chapter: chapter('a', 'Mila'), phase: 'offer' }, { chapter: chapter('b', 'Mila', 20), phase: 'offer' }], 0, 0);
    expect(r.map((s) => s.who)).toEqual(['Mila']);
  });
});
