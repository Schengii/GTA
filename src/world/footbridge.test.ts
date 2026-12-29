import { Box3, type BufferAttribute } from 'three';
import { Mesher } from '../render/mesher';
import { buildSite } from './siteDetail';
import { describe, expect, it } from 'vitest';
import { FB, FB_DECK, FB_REACH, SPECIAL_BLOCKS, fbProfile, footbridgeAt, footbridgeHeight, gapZ, stegX } from './footbridge';
import { CELL, CHUNK_CELLS, groundHeight, generateChunk, HOSPITAL_BLOCK, PRISON_BLOCK, MAIN_STATION, REALTOR_LOT } from './city';
import { CITY_PROPERTIES, PROPERTIES } from '../gameplay/home';

function all() {
  const out: { i: number; j: number }[] = [];
  for (let i = -25; i <= 25; i++) for (let j = -25; j <= 25; j++) if (footbridgeAt(i, j)) out.push({ i, j });
  return out;
}

describe('Fußgängerbrücken', () => {
  it('es gibt welche, aber nicht überall', () => {
    const n = all().length;
    expect(n).toBeGreaterThan(8);
    expect(n).toBeLessThan(150);
  });
  it('Profil: Steg flach, zehn Stufen je 0,52 m, außerhalb -1', () => {
    expect(fbProfile(0)).toBeCloseTo(FB_DECK);
    expect(fbProfile(FB.flat)).toBeCloseTo(FB_DECK);
    expect(fbProfile(FB_REACH)).toBe(-1);
    const hs = new Set<number>();
    for (let a = FB.flat + 0.05; a < FB_REACH; a += 0.1) hs.add(Math.round(fbProfile(a) * 100));
    expect(hs.size).toBe(FB.steps);
    expect(fbProfile(FB_REACH - 0.5)).toBeCloseTo(0.25 + FB.rise);
    expect(fbProfile(-(FB_REACH - 0.5))).toBeCloseTo(0.25 + FB.rise); // symmetrisch
    for (let a = 0; a < FB_REACH - 0.2; a += 0.2) expect(fbProfile(a + 0.2) <= fbProfile(a) + 1e-9).toBe(true);
  });
  it('Spieler läuft die Treppe hinauf: jede Stufe höchstens 1,5 m über der vorigen, oben der Steg', () => {
    const { i, j } = all()[0];
    let y = 0.25, maxJump = 0;
    for (let s = -(FB_REACH - 0.1); s <= 0; s += 0.1) {
      const h = groundHeight(stegX(i), gapZ(j) + s, y);
      maxJump = Math.max(maxJump, h - y);
      y = h;
    }
    expect(maxJump).toBeLessThanOrEqual(FB.rise + 1e-6);
    expect(y).toBeCloseTo(FB_DECK);
    // unter dem Steg bleibt die Straße befahrbar: ein Fahrzeug auf Straßenhöhe wird nicht angehoben
    expect(groundHeight(stegX(i), gapZ(j), 0)).toBe(0);
    // neben der Treppe ist normaler Gehweg
    expect(groundHeight(stegX(i) + 4, gapZ(j) + 12, 0.25)).toBeCloseTo(0.25);
  });
  it('Chunk enthält Stufen, Steg, Pfeiler und Hindernisse; Geländer-Hindernisse tragen die Stegbahn-Höhe', () => {
    const { i, j } = all()[0];
    const d = generateChunk(Math.floor(i / CHUNK_CELLS), Math.floor(j / CHUNK_CELLS));
    const near = (o: { x: number; z: number }) => Math.abs(o.x - stegX(i)) < 3 && Math.abs(o.z - gapZ(j)) < FB_REACH + 1;
    // Der Steg selbst kann im Nachbarchunk liegen, wenn die Straße an der Chunkgrenze liegt; dann prüfen wir beide
    const chunks = [-1, 0, 1].map((k) => generateChunk(Math.floor(i / CHUNK_CELLS), Math.floor(j / CHUNK_CELLS) + k));
    const steg = chunks.flatMap((c) => c.sites).filter((o) => o.kind === 'steg' && near(o));
    expect(steg.length).toBe(1); // genau ein Bauwerk, auch an der Chunkgrenze
    const m = new Mesher(); buildSite(m, steg[0]);
    expect(m.tris).toBeGreaterThan(500); expect(m.tris).toBeLessThan(3000);
    const box = new Box3().setFromBufferAttribute(m.build().getAttribute('position') as BufferAttribute);
    expect(box.max.y).toBeGreaterThan(FB_DECK + 2.7); expect(box.max.z - box.min.z).toBeLessThan(2 * FB_REACH + 2);
    expect(chunks.flatMap((c) => c.colliders.filter((o) => near(o) && o.y !== undefined && o.y > 4)).length).toBeGreaterThan(5);
    expect(d.buildings.filter((b) => Math.abs(b.x - stegX(i)) < b.w / 2 + 1 && Math.abs(b.z - gapZ(j)) < b.d / 2 + FB_REACH - 8 && Math.abs(b.z - gapZ(j)) > 7).length).toBe(0);
  });
  it('keine Brücke an Sonderblöcken, Bahn, Fluss und neben Überführungen; Liste stimmt mit city.ts überein', () => {
    const sp = new Set(SPECIAL_BLOCKS.map(([a, b]) => `${a},${b}`));
    for (const b of [[HOSPITAL_BLOCK.i, HOSPITAL_BLOCK.j], [PRISON_BLOCK.i, PRISON_BLOCK.j], [MAIN_STATION.i, MAIN_STATION.j], [REALTOR_LOT.i, REALTOR_LOT.j], ...CITY_PROPERTIES.map((id) => [PROPERTIES[id].i, PROPERTIES[id].j])]) expect(sp.has(b.join(',')), b.join(',')).toBe(true);
    for (const { i, j } of all()) { expect(Math.abs(j - 4)).toBeGreaterThan(1); expect(sp.has(`${i},${j}`) || sp.has(`${i},${j + 1}`)).toBe(false); }
    expect(footbridgeHeight(0, 0)).toBe(-1);
  });
  it('ein Streifen in x neben dem Steg gehört nicht dazu', () => {
    const { i, j } = all()[0];
    expect(footbridgeHeight(stegX(i) + FB.width, gapZ(j))).toBe(-1);
    expect(footbridgeHeight(stegX(i), gapZ(j) + FB_REACH + 0.1)).toBe(-1);
    expect(CELL).toBe(62);
  });
});
