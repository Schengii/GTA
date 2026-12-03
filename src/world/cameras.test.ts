import { describe, expect, it } from 'vitest';
import { BROKEN_TILT, CAM_CHANCE, camHead, camPivot, camSees, camsNear, cameraSeeing, shopCam, streetCam } from './cameras';
import { CELL } from './dims';
import { RAIL_J } from './rail';

const open = () => true;

describe('Überwachungskameras', () => {
  it('deterministisch und nur an einem Teil der Kreuzungen', () => {
    let n = 0, total = 0;
    for (let i = -12; i < 12; i++) for (let j = -12; j < 12; j++) {
      if (j === RAIL_J || j === RAIL_J - 1) continue;
      total++;
      const a = streetCam(i, j), b = streetCam(i, j);
      expect(a).toEqual(b);
      if (a) n++;
    }
    expect(n / total).toBeGreaterThan(CAM_CHANCE - 0.1);
    expect(n / total).toBeLessThan(CAM_CHANCE + 0.1);
  });
  it('Mast steht nahe einer Blockecke am Bordstein und blickt auf die Kreuzung', () => {
    let c = null;
    for (let i = 0; !c && i < 30; i++) c = streetCam(i, 0);
    expect(c).not.toBeNull();
    const cx = Math.round((c!.x - 55) / CELL) * CELL + 55, cz = Math.round((c!.z - 55) / CELL) * CELL + 55;
    expect(Math.hypot(c!.x - cx, c!.z - cz)).toBeLessThan(17);
    expect(camSees(c!, cx, cz, open)).toBe(true); // Kreuzungsmitte im Bild
    expect(camSees(c!, c!.x - (cx - c!.x), c!.z - (cz - c!.z), open)).toBe(false); // hinter der Kamera
  });
  it('Reichweite und Sichtlinie begrenzen das Bild', () => {
    const c = { id: 't', x: 0, y: 5, z: 0, yaw: 0, range: 30, fov: 2, pole: true };
    expect(camSees(c, 0, 20, open)).toBe(true);
    expect(camSees(c, 0, 40, open)).toBe(false);
    expect(camSees(c, 0, 20, () => false)).toBe(false);
    expect(cameraSeeing([c], 0, 20, open, new Set(['t']))).toBeNull(); // ausgeschaltet
  });
  it('Läden: Bank immer, andere zur Hälfte; Kamera blickt aus der Tür', () => {
    const bank = shopCam({ x: 10, z: 20, nx: 0, nz: 1, kind: 'bank' })!;
    expect(bank).not.toBeNull();
    expect(camSees(bank, 10, 30, open)).toBe(true);
    expect(camSees(bank, 10, 10, open)).toBe(false);
    let n = 0;
    for (let k = 0; k < 200; k++) if (shopCam({ x: k * 7, z: k * 3, nx: 1, nz: 0, kind: 'food' })) n++;
    expect(n).toBeGreaterThan(60);
    expect(n).toBeLessThan(140);
  });
  it('camsNear findet nur Kameras im Umkreis', () => {
    const list = camsNear(300, 300, 150);
    expect(list.length).toBeGreaterThan(0);
    for (const c of list) expect(Math.hypot(c.x - 300, c.z - 300)).toBeLessThan(150);
  });
  it('Gehäuse: oben am Ausleger, zerschossen nach unten geklappt', () => {
    const c = { id: 't', x: 0, y: 5, z: 0, yaw: 0, range: 30, fov: 2, pole: true };
    const p = camPivot(c, 1), h = camHead(c, 1), b = camHead(c, 1, true);
    expect(p.y).toBeCloseTo(5.9);
    expect(h.z).toBeGreaterThan(p.z);
    expect(h.y).toBeCloseTo(p.y);
    expect(b.y).toBeLessThan(h.y - 0.15);
    expect(BROKEN_TILT).toBeGreaterThan(0.5);
    const w = { ...c, pole: false, y: 2.7 };
    expect(camHead(w, 0).y).toBeCloseTo(2.7);
  });
});
