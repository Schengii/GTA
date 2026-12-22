import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PISTOL_POSE, createHuman, randomLook, strollLook, uniformTraits, type HumanOpts } from './human';
import { BODY, BONE } from './humanBody';
import { AIM_POSES, weaponMesh } from '../combat/models';

const meshes = (h: ReturnType<typeof createHuman>) => { const l: THREE.Mesh[] = []; h.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) l.push(o as THREE.Mesh); }); return l; };

describe('Figur: ein verformbares Mesh', () => {
  it('besteht nah und fern aus genau einem Mesh mit Skelett (ein Zeichenaufruf)', () => {
    const h = createHuman({ shirt: 0xff0000, pants: 0x0000ff, skin: 0xf0c8a0 });
    expect(meshes(h).filter((m) => m.visible).length).toBe(1);
    expect((meshes(h)[0] as THREE.SkinnedMesh).isSkinnedMesh).toBe(true);
    h.setFar(true);
    expect(meshes(h).filter((m) => m.visible).length).toBe(1);
  });
  it('Knie beugen sich beim Gehen, im Stand bleiben die Beine fast gestreckt', () => {
    const h = createHuman({ shirt: 1, pants: 2, skin: 3 });
    const inner = h.group.children[0];
    const legs = [inner.getObjectByName('legL')!, inner.getObjectByName('legR')!];
    let maxKnee = 0;
    for (let i = 0; i < 40; i++) { h.animate(1.5, 0.05); maxKnee = Math.max(maxKnee, legs[0].children.find((c) => c.type === 'Group')!.rotation.x); }
    expect(maxKnee).toBeGreaterThan(0.2);
    for (let i = 0; i < 12; i++) h.animate(0, 0.05); // kommt weich zum Stehen
    expect(legs[0].children.find((c) => c.type === 'Group')!.rotation.x).toBeLessThan(0.1);
  });
  it('Frisuren und Ärmel ändern die Geometrie, Gesicht liegt am Kopf', () => {
    const a = createHuman({ shirt: 1, pants: 2, skin: 3, hairStyle: 0 }), b = createHuman({ shirt: 1, pants: 2, skin: 3, hairStyle: 2 });
    const n = (h: ReturnType<typeof createHuman>) => meshes(h)[0].geometry.attributes.position.count;
    expect(n(b)).toBeGreaterThan(n(a));
    const head = meshes(a)[0].geometry.attributes.aHead;
    let k = 0; for (let i = 0; i < head.count; i++) if (head.getW(i) > 0.5) k++;
    expect(k).toBeGreaterThan(50);
  });
  it('zeichnet in der Ferne und im Schatten weniger als die Hälfte der Dreiecke', () => {
    for (const hairStyle of [0, 1, 2, 3] as const) {
      const h = createHuman({ shirt: 1, pants: 2, skin: 3, hairStyle }), m = meshes(h)[0], g = m.geometry, all = g.index!.count;
      const drawn = () => (Math.min(all, g.drawRange.start + g.drawRange.count) - g.drawRange.start) / 3;
      const n = drawn(), shadow = (hook: 'onBeforeShadow' | 'onAfterShadow') => (m[hook] as (...a: unknown[]) => void)(null, m, new THREE.PerspectiveCamera());
      h.setFar(true);
      expect(drawn()).toBeLessThan(n * 0.45);
      expect(drawn() + n).toBe(all / 3);
      h.setFar(false);
      expect(drawn()).toBe(n);
      shadow('onBeforeShadow');
      expect(drawn()).toBeLessThan(n * 0.45); // Schatten immer aus der groben Fassung
      shadow('onAfterShadow');
      expect(drawn()).toBe(n);
      expect(m.geometry).toBe(g);
    }
  });
  it('gehaltener Gegenstand bleibt in der Ferne sichtbar', () => {
    const h = createHuman({ shirt: 1, pants: 2, skin: 3 });
    const gun = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
    h.hold(gun); h.setFar(true);
    expect(gun.visible).toBe(true);
  });
});

describe('Figur: Hände hoch und Winken', () => {
  const mk = () => createHuman({ shirt: 0xff0000, pants: 0x0000ff, skin: 0xf0c8a0 });
  const arms = (h: ReturnType<typeof createHuman>) => { const inner = h.group.children[0]; return [inner.getObjectByName('armL')!, inner.getObjectByName('armR')!]; };
  it('handsUp hebt beide Arme über den Kopf und setzt sie wieder ab', () => {
    const h = mk();
    h.handsUp(1); h.animate(0, 0.016);
    const [l, r] = arms(h);
    expect(l.rotation.x).toBeLessThan(-2.4); expect(r.rotation.x).toBeLessThan(-2.4);
    h.handsUp(0); h.animate(0, 0.016);
    expect(Math.abs(l.rotation.x)).toBeLessThan(0.01); expect(Math.abs(l.rotation.z)).toBeLessThan(0.15); // hängt locker, leicht vom Körper weg
  });
  it('wave hebt den rechten Arm und schwenkt ihn', () => {
    const h = mk();
    h.wave(true);
    const zs = new Set<number>();
    for (let i = 0; i < 20; i++) { h.animate(0, 0.05); zs.add(Math.round(arms(h)[1].rotation.z * 100)); }
    expect(arms(h)[1].rotation.x).toBeCloseTo(-2.5, 1);
    expect(zs.size).toBeGreaterThan(3); // schwenkt
    h.wave(false); h.animate(0, 0.05);
    expect(Math.abs(arms(h)[1].rotation.z)).toBeLessThan(0.15);
  });
});

describe('Figur: Nachladen', () => {
  it('Arme gehen zur Brust und kippen die Waffe in der Mitte des Nachladens, danach zurück', () => {
    const h = createHuman({ shirt: 0xff0000, pants: 0x0000ff, skin: 0xf0c8a0 });
    const inner = h.group.children[0];
    const piv = [inner.getObjectByName('armL')!, inner.getObjectByName('armR')!];
    const armR = piv[1];
    h.setAim(true);
    h.animate(0, 0.016);
    expect(armR.rotation.x).toBeCloseTo(PISTOL_POSE.armR[0], 2); // zielt
    h.reload(0.5); h.animate(0, 0.016);
    expect(armR.rotation.x).toBeGreaterThan(-1.3); // Waffe unten vor der Brust, nicht mehr im Anschlag
    expect(piv[0].rotation.x).toBeLessThan(-1); // linke Hand greift zur Waffe
    h.reload(0); h.animate(0, 0.016);
    expect(armR.rotation.x).toBeCloseTo(PISTOL_POSE.armR[0], 2); // wieder angelegt
  });
  it('Zusammenbruch: nach fall(1) liegen alle Gelenke flach am Boden, kein Bein ragt hoch; fall(0) steht wieder', () => {
    const h = createHuman({ shirt: 0x2f6fb5, pants: 0x223355, skin: 0xf0c8a0 });
    const bones = () => { h.group.updateMatrixWorld(true); return (meshes(h)[0] as THREE.SkinnedMesh).skeleton.bones.map((b) => b.getWorldPosition(new THREE.Vector3())); };
    h.fall(1); h.animate(0, 0.016);
    for (const p of bones()) expect(p.y).toBeLessThan(0.45);
    h.fall(0.3); h.animate(0, 0.016);
    const mid = bones(); expect(mid[1].y).toBeLessThan(1.45); // Kopf sinkt schon, weil die Knie nachgeben
    h.fall(0); h.animate(0, 0.016);
    expect(bones()[1].y).toBeGreaterThan(1.4);
  });
  it('Sitzen: Hüfte auf Bankhöhe, Knie waagerecht vor der Hüfte, Füße am Boden, sit(0) steht wieder', () => {
    const h = createHuman({ shirt: 0x2f6fb5, pants: 0x223355, skin: 0xf0c8a0 });
    const mesh = meshes(h)[0] as THREE.SkinnedMesh;
    const bones = () => { h.group.updateMatrixWorld(true); return mesh.skeleton.bones.map((b) => b.getWorldPosition(new THREE.Vector3())); };
    h.animate(0, 0.016); const head0 = bones()[1].y;
    h.sit(1); h.animate(0, 0.016);
    const b = bones();
    expect(head0 - b[1].y).toBeGreaterThan(0.3); expect(head0 - b[1].y).toBeLessThan(0.5); // Kopf etwa einen Oberschenkel tiefer
    const box = new THREE.Box3().setFromObject(mesh, true);
    expect(box.min.y).toBeGreaterThan(-0.12); expect(box.min.y).toBeLessThan(0.12); // Füße am Boden
    h.sit(0); h.animate(0, 0.016);
    expect(Math.abs(bones()[1].y - head0)).toBeLessThan(0.05);
  });
  it('Knien: Knie am Boden, Kopf um etwa eine Schienbeinlänge tiefer, kneel(0) steht wieder', () => {
    const h = createHuman({ shirt: 0x2f6fb5, pants: 0x223355, skin: 0xf0c8a0 });
    const bones = () => { h.group.updateMatrixWorld(true); return (meshes(h)[0] as THREE.SkinnedMesh).skeleton.bones.map((b) => b.getWorldPosition(new THREE.Vector3())); };
    h.animate(0, 0.016); const head0 = bones()[1].y;
    h.kneel(1); h.handsUp(1); h.animate(0, 0.016);
    const b = bones();
    expect(b[3].y).toBeLessThan(0.12); expect(b[5].y).toBeLessThan(0.12); // Knie links/rechts
    expect(head0 - b[1].y).toBeGreaterThan(0.3);
    h.kneel(0); h.handsUp(0); h.animate(0, 0.016);
    expect(Math.abs(bones()[1].y - head0)).toBeLessThan(0.05);
  });
  it('Kleidungsmuster: Oberteil nur auf Rumpf und Ärmeln, Haut und Schuhe ohne Muster, das eingesteckte Hemd hat einen Kragen', () => {
    const plain = createHuman({ shirt: 0x2f6fb5, pants: 0x223355, skin: 0xf0c8a0, shortSleeves: true });
    const shirt = createHuman({ shirt: 0x2f6fb5, pants: 0x223355, skin: 0xf0c8a0, shortSleeves: true, top: 2, accent: 0xffffff, legs: 0 });
    const g = (h: ReturnType<typeof createHuman>) => meshes(h)[0].geometry;
    const top = (h: ReturnType<typeof createHuman>) => { const p = g(h).attributes.position, c = g(h).attributes.color; let y = 0; for (let i = 0; i < p.count; i++) if (c.getZ(i) > c.getX(i) * 1.5) y = Math.max(y, p.getY(i)); return y; };
    expect(top(plain)).toBeGreaterThan(1.41); expect(top(shirt)).toBeGreaterThan(top(plain) + 0.005); // Bündchen am Hals, darüber der Hemdkragen
    const cl = g(shirt).getAttribute('aCloth'), pos = g(shirt).attributes.position;
    const codes = new Set<number>();
    let headCode = -1;
    for (let i = 0; i < cl.count; i++) { codes.add(Math.round(cl.getX(i))); if (pos.getY(i) > 1.5) headCode = Math.max(headCode, Math.round(cl.getX(i))); }
    expect([...codes].sort((a, b) => a - b)).toEqual([0, 2, 12, 20, 30]); // Haut/Schuhe, Hemd, Ärmel, Jeansbeine, Jeansbecken
    expect(headCode).toBe(0);
    for (let k = 0; k < 20; k++) { const l = randomLook(); expect(l.top).toBeGreaterThanOrEqual(0); expect(l.top).toBeLessThanOrEqual(7); }
  });
});

describe('Figur: natürlicher Gang', () => {
  const mk = () => createHuman({ shirt: 1, pants: 2, skin: 3 });
  it('Schrittlänge passt zum Tempo: die Füße rutschen nicht (Weg je Doppelschritt ≈ zwei Schrittlängen)', () => {
    for (const v of [1.4, 4.5]) {
      const h = mk(), legL = h.group.getObjectByName('legL')!;
      for (let i = 0; i < 60; i++) h.animate(v, 0.02); // Tempo einschwingen
      // Zeit für einen vollen Beinzyklus messen: zwei Nulldurchgänge von vorn nach hinten
      let t = 0, last = legL.rotation.x, crossings = 0, t0 = 0;
      while (crossings < 3 && t < 5) { h.animate(v, 0.002); t += 0.002; const x = legL.rotation.x; if (last < 0 && x >= 0) { crossings++; if (crossings === 1) t0 = t; } last = x; }
      const cycle = t - t0, steps = 2 / (cycle / 2) / 2; // Schritte je Sekunde
      expect(steps * 2).toBeGreaterThan(v < 2 ? 1.5 : 2.4); // Gangvariation je Figur: gemessen 2,26 bis 2,74 (langsam) und 2,86 bis 3,41 (schnell)
      expect(steps * 2).toBeLessThan(v < 2 ? 2.9 : 3.6);
    }
  });
  it('Oberkörper dreht gegen das Becken und bleibt im Stand nicht starr', () => {
    const h = mk(), spine = h.group.getObjectByName('spine')!, inner = h.group.children[0];
    let maxTwist = 0;
    for (let i = 0; i < 80; i++) { h.animate(1.5, 0.03); maxTwist = Math.max(maxTwist, Math.abs(spine.rotation.y)); if (spine.rotation.y !== 0) expect(Math.sign(inner.rotation.y)).toBe(-Math.sign(spine.rotation.y)); }
    expect(maxTwist).toBeGreaterThan(0.1);
    const seen = new Set<number>();
    for (let i = 0; i < 4000; i++) { h.animate(0, 0.05); // 200 s: Ruhehaltung ist zufällig, bei 60 s fehlte sie in rund 3 % der Läufe
      seen.add(Math.round(h.group.getObjectByName('elbowL')!.rotation.x * 10)); }
    expect(seen.size).toBeGreaterThan(3); // Ruhehaltung wechselt (Arme verschränkt, Uhr, Hüfte …)
  });
  it('keine Ruhehaltung hebt die Hände über die Brust (sähe aus wie „Hände hoch“)', () => {
    const real = Math.random;
    try {
      // Zufall fest: r ≥ 0,4 wählt Haltung 1 + floor(r · 6), also 3 verschränkt, 4 Rücken, 5 Hüfte, 6 Uhr
      for (const r of [0.45, 0.55, 0.75, 0.9]) {
        Math.random = () => r;
        const h = createHuman({ shirt: 0x2f6fb5, pants: 0x223355, skin: 0xf0c8a0 });
        for (let i = 0; i < 400; i++) h.animate(0, 0.05);
        h.group.updateMatrixWorld(true);
        const bones = (meshes(h)[0] as THREE.SkinnedMesh).skeleton.bones;
        for (const [arm, elbow] of [[BONE.armL, BONE.elbowL], [BONE.armR, BONE.elbowR]]) {
          const shoulder = bones[arm].getWorldPosition(new THREE.Vector3()).y;
          const hand = new THREE.Vector3(0, -BODY.foreArm, 0).applyMatrix4(bones[elbow].matrixWorld).y;
          expect(hand, `Haltung bei r=${r}`).toBeLessThan(shoulder - 0.15);
        }
      }
    } finally { Math.random = real; }
  });
  it('Anschlag: Pistole einhändig, Langwaffen beidhändig, der Lauf zeigt jeweils waagerecht nach vorn', () => {
    for (const id of ['pistol', 'smg', 'shotgun', 'rifle'] as const) {
      const h = createHuman({ shirt: 0x2f6fb5, pants: 0x223355, skin: 0xf0c8a0 }), gun = weaponMesh(id);
      h.hold(gun); h.setAim(true, AIM_POSES[id]); h.animate(0, 0.016);
      h.group.updateMatrixWorld(true);
      const dir = new THREE.Vector3(0, -1, 0).transformDirection(gun.matrixWorld);
      expect(dir.z, id).toBeGreaterThan(id === 'pistol' ? 0.98 : 0.995);
      const spine = h.group.getObjectByName('spine')!;
      expect(Math.abs(spine.rotation.y) > 0.3, `${id}: Oberkörper eingedreht`).toBe(id !== 'pistol');
    }
  });
  it('linke Hand greift bei jeder Langwaffe unter den Vorderschaft, die Finger schließen sich', () => {
    for (const [id, pose] of Object.entries(AIM_POSES)) {
      const h = createHuman({ shirt: 0x2f6fb5, pants: 0x223355, skin: 0xf0c8a0 }), gun = weaponMesh(id as Parameters<typeof weaponMesh>[0]);
      h.hold(gun); h.setAim(true, pose); h.animate(0, 0.016); h.group.updateMatrixWorld(true);
      const p = gun.worldToLocal(h.group.getObjectByName('fingersL')!.getWorldPosition(new THREE.Vector3())); // Mündung -y, oben +z
      expect(p.y, id).toBeLessThan(-0.2); expect(Math.abs(p.z + 0.01), id).toBeLessThan(0.03); expect(Math.abs(p.x), id).toBeLessThan(0.06);
      expect(h.group.getObjectByName('fingersL')!.rotation.z, id).toBeGreaterThan(1);
      h.hold(null); h.setAim(false); h.animate(0, 0.016);
      expect(h.group.getObjectByName('fingersL')!.rotation.z + h.group.getObjectByName('fingersR')!.rotation.z, id).toBeCloseTo(0);
    }
  });
  it('lange Hosen reichen bis auf den Schuh, die Weste liegt über dem Hemd', () => {
    const at = (o: Partial<HumanOpts>, f: (p: THREE.BufferAttribute, i: number) => number) => { const p = (meshes(createHuman({ shirt: 1, pants: 2, skin: 3, ...o }))[0] as THREE.SkinnedMesh).geometry.getAttribute('position') as THREE.BufferAttribute; let m = 0; for (let i = 0; i < p.count; i++) m = Math.max(m, f(p, i)); return m; };
    const shin = (p: THREE.BufferAttribute, i: number) => (Math.abs(p.getY(i) - 0.2) < 0.03 ? -p.getZ(i) : 0), chest = (p: THREE.BufferAttribute, i: number) => (Math.abs(p.getY(i) - 1.15) < 0.03 && Math.abs(p.getX(i)) < 0.05 ? p.getZ(i) : 0);
    expect(at({}, shin)).toBeGreaterThan(at({ shorts: true }, shin) + 0.005);
    expect(at({ top: 2, vest: 0x181c22 }, chest)).toBeGreaterThan(at({ top: 2 }, chest) + 0.01);
  });
  it('zwei Figuren gehen nicht im Gleichschritt', () => {
    // mehrere Figuren: zwei zufällige Phasen können auch einmal zusammenfallen
    const all = Array.from({ length: 6 }, () => mk());
    for (let i = 0; i < 50; i++) for (const h of all) h.animate(1.5, 0.03);
    const legs = all.map((h) => h.group.getObjectByName('legL')!.rotation.x);
    expect(Math.max(...legs) - Math.min(...legs)).toBeGreaterThan(0.001);
  });
});

describe('Vielfalt der Passanten', () => {
  it('mischt Frisuren, Alter, Statur, Kleidung und Taschen; Widersprüche kommen nicht vor', () => {
    const ls = Array.from({ length: 600 }, () => strollLook());
    const share = (f: (l: (typeof ls)[0]) => boolean) => ls.filter(f).length / ls.length;
    expect(new Set(ls.map((l) => l.hairStyle)).size).toBe(15);
    expect(share((l) => !!l.female)).toBeGreaterThan(0.35); expect(share((l) => !!l.female)).toBeLessThan(0.65);
    for (const f of [(l: (typeof ls)[0]) => !!l.old, (l: (typeof ls)[0]) => l.bag === 1, (l: (typeof ls)[0]) => l.bag === 3, (l: (typeof ls)[0]) => l.top === 7, (l: (typeof ls)[0]) => l.legs === 2, (l: (typeof ls)[0]) => !!l.beard]) expect(share(f)).toBeGreaterThan(0.02);
    expect(ls.some((l) => l.female && l.beard)).toBe(false);
    expect(ls.some((l) => l.top === 7 && l.shortSleeves)).toBe(false);
    expect(uniformTraits(3.7)).toEqual(uniformTraits(3.7));
  });

  it('Ältere gehen langsamer, der Schirm hebt die rechte Hand vor die Schulter', () => {
    expect(createHuman({ shirt: 1, pants: 2, skin: 3, old: true }).pace).toBeLessThan(0.8);
    const h = createHuman({ shirt: 1, pants: 2, skin: 3 }), y = () => { h.group.updateMatrixWorld(true); return h.group.getObjectByName('hand')!.getWorldPosition(new THREE.Vector3()).y; };
    h.umbrella(1); h.animate(0, 0.016); expect(y()).toBeGreaterThan(1.15);
    h.umbrella(0); h.animate(0, 0.016); expect(y()).toBeLessThan(1.0);
  });
});
