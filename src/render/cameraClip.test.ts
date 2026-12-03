import { describe, expect, it } from 'vitest';
import { insideBox, pullCameraOut, type ClipBox, pullOutOfCrowns, crownOf } from './cameraClip';

// Wagen bei (0,0) mit Blick nach +z (heading 0): 2 m breit, 6 m lang, 2,5 m hoch
const van: ClipBox = { x: 0, z: 0, heading: 0, halfW: 1, halfL: 3, top: 2.5, y: 0 };

describe('Kamera und Fahrzeuge', () => {
  it('erkennt Punkte im Quader, auch bei gedrehtem Wagen', () => {
    expect(insideBox(van, 0, 1, 0)).toBe(true);
    expect(insideBox(van, 0, 1, 5)).toBe(false);
    expect(insideBox(van, 0, 4, 0)).toBe(false);   // über dem Dach
    const turned: ClipBox = { ...van, heading: Math.PI / 2 }; // jetzt längs der x-Achse
    expect(insideBox(turned, 2.5, 1, 0)).toBe(true);
    expect(insideBox(turned, 0, 1, 2.5)).toBe(false);
  });

  it('zieht die Kamera hinter dem Heck aus der Karosserie zur Figur hin', () => {
    // Figur am Heck (z = -4), Kamera 7 m dahinter aber mittendrin, weil die Verfolgerkamera schräg über dem Wagen liegt
    const target = { x: 0, y: 1.5, z: -4.5 }, cam = { x: 0, y: 1.8, z: -1.0 };
    expect(insideBox(van, cam.x, cam.y, cam.z)).toBe(true);
    const p = pullCameraOut(cam, target, [van]);
    expect(insideBox(van, p.x, p.y, p.z)).toBe(false);
    // liegt zwischen alter Kamera und Figur
    expect(p.z).toBeLessThan(cam.z);
    expect(p.z).toBeGreaterThanOrEqual(target.z);
  });

  it('lässt freie Kameras unverändert', () => {
    const cam = { x: 0, y: 3, z: -9 };
    expect(pullCameraOut(cam, { x: 0, y: 1.5, z: -4.5 }, [van])).toBe(cam);
  });

  it('bleibt, wo sie ist, wenn auch die Figur im Quader steht (z. B. im Auto)', () => {
    const cam = { x: 0, y: 1, z: 1 }, target = { x: 0, y: 1, z: 0 };
    expect(pullCameraOut(cam, target, [van])).toBe(cam);
  });

  it('ohne Fahrzeuge passiert nichts', () => {
    const cam = { x: 1, y: 1, z: 1 };
    expect(pullCameraOut(cam, { x: 0, y: 0, z: 0 }, [])).toBe(cam);
  });
});

describe('Kamera in Baumkronen (pullOutOfCrowns)', () => {
  const crown = crownOf(0, 0, 0, 1, 1); // Laubbaum am Ursprung
  it('rückt aus der Krone auf der Linie zur Figur vor die Krone', () => {
    const target = { x: 0, y: 1.5, z: 8 }, cam = { x: 0, y: 3.8, z: 0.5 };
    const q = pullOutOfCrowns(cam, target, [crown]);
    expect(Math.hypot(q.x - crown.x, q.y - crown.y, q.z - crown.z)).toBeGreaterThanOrEqual(crown.r + 0.29);
    expect(q.z).toBeGreaterThan(cam.z); // näher an der Figur
  });
  it('lässt die Kamera außerhalb und bei Figur unter der Krone in Ruhe', () => {
    const cam = { x: 0, y: 3, z: 10 };
    expect(pullOutOfCrowns(cam, { x: 0, y: 1.5, z: 16 }, [crown])).toBe(cam);
    const inCam = { x: 0.5, y: 3.8, z: 0 };
    expect(pullOutOfCrowns(inCam, { x: 0, y: 3.6, z: 0.4 }, [crown])).toBe(inCam);
  });
});
