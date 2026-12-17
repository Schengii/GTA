import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ChunkManager } from './chunkManager';
import { deckRampPush, decksIn, generateChunk, groundHeight } from './city';
import { OP, overpassAxis, overpassCenter, overpassHeight } from './overpass';
import { FB, footbridgeAt, gapZ, stegX } from './footbridge';
import { BRIDGE_DECK, ROAD_OFFSET, bridgeDeckAt } from './terrain';
import { buriedInRamp, rampPush } from './rampSolid';

/** Läuft (oder hüpft) wie die Spielfigur vom Boden aus geradeaus; liefert den höchsten Sprung nach oben in einem Schritt. */
function rise(city: ChunkManager, x: number, z: number, ang: number, jump: boolean, wild = false) {
  const p = new THREE.Vector3(x, groundHeight(x, z, wild ? -8 : 0), z);
  let vy = 0, floor = p.y, most = 0;
  for (let t = 0; t < 250; t++) {
    const was = p.y;
    p.x += Math.sin(ang) * 0.2; p.z += Math.cos(ang) * 0.2; vy -= 25 / 45; p.y += vy / 45;
    city.resolveCollisions(p, 0.45);
    const g = groundHeight(p.x, p.z, p.y - (wild && p.y > floor + 0.3 ? 0.9 : 0));
    if (p.y <= g) { p.y = floor = g; vy = jump ? 8 : 0; }
    most = Math.max(most, p.y - was);
  }
  return most;
}
const city = new ChunkManager(new THREE.Scene());
const first = <T,>(f: (i: number, j: number) => T | null): T => { for (let i = -9; i < 9; i++) for (let j = -9; j < 9; j++) { const v = f(i, j); if (v) return v; } throw new Error('nichts gefunden'); };
const DIRS = Array.from({ length: 16 }, (_, k) => (k / 16) * Math.PI * 2);

describe('Rampen sind massiv', { timeout: 30_000 }, () => {
  it('unter einer Überführung kommt man weder gehend noch springend nach oben', () => {
    const c = first((i, j) => (overpassAxis(i, j) === 'z' ? overpassCenter(i, j) : null));
    city.update(c.x, c.z, 200);
    for (const a of DIRS) for (const jump of [false, true]) for (const dx of [-5, 0, 5]) expect(rise(city, c.x + dx, c.z, a, jump), `${a} ${jump}`).toBeLessThan(0.75);
    expect(rampPush(c.x, c.z + OP.flat + 3, 0, 0.5)).not.toBeNull();
    expect(rampPush(c.x, c.z + OP.flat + 3, OP.h - 0.3, 0.5)).toBeNull(); // oben fährt man frei
    expect(rampPush(c.x, c.z, 0, 0.5)).toBeNull(); // unter der Platte ist Platz
    expect(buriedInRamp(c.x, c.z + OP.flat + 8, 0)).toBe(true);
    expect(buriedInRamp(c.x, c.z, 0)).toBe(false);
  });
  it('auf der Fahrbahn der Überführungen steht nichts Unsichtbares im Weg', () => {
    const bad: string[] = [];
    for (let a = -4; a < 4; a++) for (let b = -4; b < 4; b++) for (const o of generateChunk(a, b).colliders) {
      const h = overpassHeight(o.x, o.z), y = o.y ?? 0.25;
      if (h > 0.3 && Math.abs(y - h) > 0.01 && h >= y - 2.5 && h <= y + o.h + 1) bad.push(`${o.x.toFixed(1)},${o.z.toFixed(1)} h=${h.toFixed(1)} y=${y}+${o.h}`);
    }
    expect(bad).toEqual([]);
  });
  it('die Treppe einer Fußgängerbrücke ist von unten zu, von vorn begehbar', () => {
    const c = first((i, j) => (footbridgeAt(i, j) ? { x: stegX(i), z: gapZ(j) } : null));
    city.update(c.x, c.z, 200);
    for (const a of DIRS) for (const jump of [false, true]) expect(rise(city, c.x, c.z, a, jump)).toBeLessThan(0.75);
    expect(rampPush(c.x, c.z + FB.flat + 2, 0.25, 0.4)).not.toBeNull();
    let y = 0.25; // Aufstieg
    for (let z = c.z + FB.flat + FB.steps + 1; z > c.z; z -= 0.2) { expect(rampPush(c.x, z, y, 0.4)).toBeNull(); y = groundHeight(c.x, z, y); }
    expect(y).toBeGreaterThan(5);
  });
  it('Parkhausrampe: unter dem hohen Ende ist sie massiv, hinauf kommt man weiter', () => {
    const d = first((i, j) => { city.update(i * 124 + 60, j * 124 + 60, 50); return decksIn(i, j)[0] ?? null; });
    expect(deckRampPush(d.cx - d.half + 6, d.cz, 0.25, 0.4)).not.toBeNull();
    let y = 0.25;
    for (let x = d.cx + d.half + 1; x > d.cx - d.half + 1; x -= 0.2) { expect(deckRampPush(x, d.cz, y, 0.4)).toBeNull(); y = groundHeight(x, d.cz, y); }
    expect(y).toBeCloseTo(d.top, 3);
  }, 90_000); // erzeugt viele Chunks; unter Coverage weit über 30 s
  it('unter einer Umlandbrücke endet die Böschung vor dem Deck', () => {
    let b: ReturnType<typeof bridgeDeckAt> = null;
    for (let m = -40; m < 40 && !b; m++) for (let x = -2500; x < 2500 && !b; x += 30) b = bridgeDeckAt(x, ROAD_OFFSET + m * 372);
    city.update(b!.xc, b!.zr, 200);
    for (const a of [Math.PI / 2, -Math.PI / 2, 1.3, -1.3]) for (const jump of [false, true]) {
      const p = rise(city, b!.xc, b!.zr, a, jump, true);
      expect(p, `${a} ${jump}`).toBeLessThan(0.75);
    }
    expect(groundHeight(b!.xc, b!.zr, BRIDGE_DECK)).toBeCloseTo(BRIDGE_DECK, 3);
  });
});
