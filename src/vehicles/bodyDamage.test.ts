import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildShell, midShell, shellOf, splitPart, type Shell } from './bodyShell';
import { GLASS_SHOTS, dentDepth, limitOf, shows, strikeLoad } from './bodyDamage';
import { LooseParts, MAX_LOOSE, LOOSE_LIFE, flat, heightOf } from './looseParts';
import { FLAT_RUN, VEHICLE_SPECS, Vehicle, type VehicleSpec } from './vehicle';

type Inside = { shellMeshes: THREE.Mesh[]; wheels: { look: string; load: number }[]; spinners: THREE.Mesh[] };
const inside = (v: Vehicle) => v as unknown as Inside;
const sedan = () => { const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0); v.group.position.y = 0; return v; };
const count = (v: Vehicle) => inside(v).shellMeshes.filter((m) => m.visible).reduce((s, m) => s + Math.min(m.geometry.drawRange.count, m.geometry.attributes.position.count), 0);
const geos = (v: Vehicle) => inside(v).shellMeshes.map((m) => m.geometry);
const tri = (x: number) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([x, 0, 0, x + 1, 0, 0, x, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9).fill(1), 3)); return g; };

describe('Bauteile im Netz (bodyShell)', () => {
  it('ordnet Grundfassung, Feinheiten, Reste und Fernfassung und zeichnet nur, was zur Stufe gehört', () => {
    expect(splitPart('headL!')).toEqual({ part: 'headL', tag: '!' });
    const s = buildShell([{ g: tri(0), part: 'hood!' }, { g: tri(1), part: 'hood+' }, { g: tri(2) }, { g: tri(3), part: 'hood' }, { g: tri(4), part: 'hood~' }]);
    expect(s.ranges.map((r) => r.part + r.tag)).toEqual(['', 'hood', 'hood+', 'hood!', 'hood~']);
    expect(s.near.drawRange.count).toBe(9); // zwei Grundteile und die Feinheit
    expect(midShell(s, 0).attributes.position.count).toBe(6); expect(midShell(s, 0)).toBe(midShell(s, 0)); // einmal gebaut, dann geteilt
    expect(shellOf(midShell(s, 0))).toBe(s);
  });
  it('Reste erscheinen erst nach dem Verlust und nicht ohne das Teil, an dem sie hängen', () => {
    const r = (part: string, tag: '' | '!') => ({ part, tag, start: 0, count: 3 });
    expect(shows(r('mirrorL', '!'), new Set())).toBe(false);
    expect(shows(r('mirrorL', '!'), new Set(['mirrorL']))).toBe(true);
    expect(shows(r('mirrorL', '!'), new Set(['mirrorL', 'doorL']))).toBe(false); // Tür weg: Spiegelfuß auch
    expect(shows(r('winL', ''), new Set(['doorL']))).toBe(false);
  });
  it('jeder Pkw hat alle Bauteile, Nutzfahrzeuge Spiegel, Leuchten und Frontscheibe', () => {
    for (const s of Object.values(VEHICLE_SPECS) as VehicleSpec[]) {
      const v = new Vehicle(s, 0, 0, 0);
      if (!inside(v).shellMeshes.length || s.model || s.kind === 'boat' || s.kind === 'bike' || s.kind === 'tank') continue;
      for (const p of ['mirrorL', 'mirrorR', 'headL', 'headR', 'tailL', 'tailR', 'winF']) expect(v.body.has(p), `${s.name} ${p}`).toBe(true);
    }
    for (const p of ['bumperF', 'bumperR', 'hood', 'trunk', 'doorL', 'doorR', 'winB', 'winL', 'winR', 'winLB', 'winRB']) expect(sedan().body.has(p), p).toBe(true);
  });
});

describe('Schaden an der Karosserie (bodyDamage)', () => {
  it('Belastung und Beulen wachsen mit der Wucht; Parkrempler bleiben ohne Folgen', () => {
    expect(strikeLoad(3)).toBe(0);
    expect(dentDepth(strikeLoad(15))).toBeGreaterThan(dentDepth(strikeLoad(8)));
    expect(limitOf('headL')).toBeLessThan(limitOf('bumperF'));
    expect(limitOf('winLB')).toBe(limitOf('winR'));
    const v = sedan(), before = geos(v);
    v.hit = { x: 0, z: 1 }; v.strike(3);
    v.refreshBody();
    expect(geos(v)).toEqual(before); expect(v.lost).toHaveLength(0);
  });
  it('Frontaufprall: Leuchten und Stoßfänger gehen ab, das Blech gibt nach; andere Wagen desselben Modells bleiben heil', () => {
    const v = sedan(), other = sedan(), z0 = new THREE.Box3().setFromObject(inside(v).shellMeshes[0]).max.z;
    v.hit = { x: 0, z: 1, px: 0, pz: 2.3 }; v.strike(16);
    v.refreshBody();
    expect(v.lacks('headL') && v.lacks('headR') && v.lacks('bumperF')).toBe(true);
    expect(v.lacks('tailL') || v.lacks('trunk')).toBe(false);
    expect(v.lost.map((l) => l.part)).toContain('bumperF');
    const own = inside(v).shellMeshes[0];
    expect(own.userData.ownGeo).toBe(true);
    expect(new THREE.Box3().setFromBufferAttribute(own.geometry.attributes.position as THREE.BufferAttribute).max.z).toBeLessThan(z0 + 0.02);
    expect([...own.geometry.attributes.position.array as Float32Array].every(Number.isFinite) && [...own.geometry.attributes.normal.array as Float32Array].every(Number.isFinite)).toBe(true);
    expect(geos(other).every((g) => shellOf(g)?.near === g)).toBe(true);
    expect(other.damageLook).toBeNull();
  });
  it('an der Wand entlang bricht der Spiegel auf dieser Seite, nicht der andere', () => {
    const v = sedan(); v.vz = 15;
    v.hit = { x: 1, z: 0, px: 1, pz: 0.5 };
    for (let i = 0; i < 3; i++) v.strike(2);
    expect(v.lacks('mirrorL')).toBe(true); expect(v.lacks('mirrorR')).toBe(false);
  });
  it('Reparatur stellt die geteilten Netze und alle Teile wieder her', () => {
    const v = sedan(), before = geos(v), n = count(v);
    for (const p of ['hood', 'doorL', 'headR']) v.body.drop(p);
    v.refreshBody(); v.burst(0); v.loseWheel(1);
    expect(count(v)).not.toBe(n); expect(v.scarred).toBe(true);
    v.repair();
    expect(geos(v)).toEqual(before); expect(count(v)).toBe(n); expect(v.scarred).toBe(false);
    expect(inside(v).wheels.map((w) => w.look)).toEqual(['full', 'full', 'full', 'full']); expect(v.flat).toBe(0);
  });
  it('Fernfassung gibt eigene Netze frei, beim Zurückkommen ist der Schaden wieder da', () => {
    const v = sedan(); v.body.drop('hood'); v.refreshBody();
    const own = inside(v).shellMeshes.find((m) => m.userData.ownGeo)!.geometry, gone = vi.fn(); own.addEventListener('dispose', gone);
    v.setFar(true); expect(gone).toHaveBeenCalled(); expect(inside(v).shellMeshes.some((m) => m.userData.ownGeo)).toBe(false);
    v.setFar(false); expect(inside(v).shellMeshes.some((m) => m.userData.ownGeo)).toBe(true); expect(v.lacks('hood')).toBe(true);
  });
  it('Fahrertür: schwingt als echtes Teil auf; ist sie abgefallen, bleibt das Gelenk leer', () => {
    const v = sedan(), n = count(v), pivot = (v as unknown as { doorPivot: THREE.Group }).doorPivot;
    v.setDoor(1); expect(pivot.children.length).toBeGreaterThan(1); expect(count(v)).toBeLessThan(n);
    v.setDoor(0); expect(pivot.children).toHaveLength(0); expect(count(v)).toBe(n);
    v.body.drop('doorL'); v.refreshBody(); v.setDoor(1); expect(pivot.children).toHaveLength(0);
  });
});

describe('Schüsse auf Fahrzeuge', () => {
  it('Loch im Türblech an der getroffenen Stelle, Leuchte zerspringt, Scheibe erst nach mehreren Treffern', () => {
    const v = sedan();
    expect(v.shot(4, 0.72, 0, -1, 0, 0)).toBe('metal');
    const h = v.damageLook!.holes[0];
    expect(h.part).toBe('doorL'); expect(h.x).toBeGreaterThan(0.8); expect(h.nx).toBeGreaterThan(0.7); expect(h.y).toBeCloseTo(0.72, 1);
    const c = v.body.parts.get('headR')!;
    expect(v.shot(c.x, c.y, 6, 0, 0, -1)).toBe('lamp'); expect(v.lacks('headR')).toBe(true); expect(v.lacks('headL')).toBe(false);
    for (let i = 1; i <= GLASS_SHOTS.winF; i++) { expect(v.lacks('winF')).toBe(false); expect(v.shot(-0.4 + i * 0.1, 1.2, 6, 0, 0, -1)).toBe('glass'); }
    expect(v.lacks('winF')).toBe(true);
    expect(v.body.visibleHoles().some((o) => o.part === 'winF')).toBe(false); // Löcher fallen mit der Scheibe
  });
  it('dreht sich der Wagen, stimmt die Stelle weiter', () => {
    const v = new Vehicle(VEHICLE_SPECS.sedan, 50, -20, Math.PI / 2); // links (+x im Wagen) zeigt nach -z
    v.group.position.set(50, 0, -20); v.group.rotation.y = Math.PI / 2;
    v.shot(50, 0.72, -26, 0, 0, 1);
    expect(v.damageLook!.holes[0].x).toBeGreaterThan(0.8);
  });
  it('Reifen: platt nach einem eigenen Treffer, beim Beschuss auf den Spieler erst nach drei, beim Auftragswagen nie', () => {
    const at = (v: Vehicle, i: number, how?: 'weak' | 'safe') => { const p = v.wheelWorld(i), s = Math.sign(p.x); return v.shot(s * 5, 0.09, p.z, -s, 0, 0, how); };
    const a = sedan(), b = sedan(), c = sedan();
    expect(at(a, 0)).toBe('tire'); expect(a.wheelLook(0)).toBe('flat'); expect(a.flatCount).toBe(1);
    expect([1, 2, 3].map(() => at(b, 0, 'weak'))).toEqual(['metal', 'metal', 'tire']);
    for (let i = 0; i < 6; i++) at(c, 0, 'safe');
    expect(c.wheelLook(0)).toBe('full');
  });
});

describe('Räder', () => {
  const drive = (v: Vehicle, s: number) => { let top = 0; for (let i = 0; i < s * 20; i++) { v.update(0.05, { throttle: 1, steer: 0, handbrake: false }, null); top = Math.max(top, v.speed); } return top; };
  it('platter Reifen fliegt nach einer Weile von der Felge und bleibt weg', () => {
    const v = sedan(); v.burst(2);
    drive(v, 10); expect(v.wheelLook(2)).toBe('flat');
    for (let i = 0; i < 60 && v.wheelLook(2) === 'flat'; i++) drive(v, 2);
    expect(v.wheelLook(2)).toBe('rim'); expect(v.lost.some((l) => l.part === 'tire' && l.wheel === 2)).toBe(true);
    expect(FLAT_RUN).toBeGreaterThan(100); expect(v.grinding).not.toBeNull();
  });
  it('abgerissenes Rad: Wagen kriecht nur noch, sackt ab und behält mindestens zwei Räder', () => {
    const ok = drive(sedan(), 8), v = sedan();
    expect(v.loseWheel(0)).toBe(true); expect(drive(v, 8)).toBeLessThan(ok * 0.5);
    expect(v.loseWheel(1)).toBe(true); expect(v.loseWheel(2)).toBe(false);
    expect(v.wheelLook(0)).toBe('hub');
  });
  it('Zweiräder, Panzer und Boote verlieren keine Räder', () => {
    for (const s of Object.values(VEHICLE_SPECS) as VehicleSpec[]) if (s.kind === 'bike' || s.kind === 'tank' || s.kind === 'boat') { const v = new Vehicle(s, 0, 0, 0); v.hit = { x: 0, z: 1 }; v.strike(30); expect(v.lost).toHaveLength(0); expect(v.loseWheel(0)).toBe(false); }
  });
  it('Explosion reißt Haube, Scheiben und eine Tür ab', () => {
    const v = sedan(); v.damage(1000); v.blow();
    const parts = v.lost.map((l) => l.part);
    expect(parts).toContain('hood'); expect(parts).toContain('winF'); expect(parts.some((p) => p.startsWith('door'))).toBe(true);
  });
});

describe('Fliegende Teile (looseParts)', () => {
  const scene = () => new THREE.Scene(), env = { ground: () => 0, push: () => null };
  it('legen sich flach auf den Boden', () => {
    const half = new THREE.Vector3(0.7, 0.02, 0.5), o = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.9, 0.3, 0.6));
    expect(heightOf(o, half)).toBeGreaterThan(0.3); flat(o, half, 1); expect(heightOf(o, half)).toBeCloseTo(0.02, 3);
  });
  it('Haube fliegt, bleibt liegen und verschwindet; ihr Netz wird frei', () => {
    const s = scene(), l = new LooseParts(s, env), v = sedan(); v.vz = 10;
    const lost = v.body.drop('hood')!; l.launch(v, lost, 3);
    const p = l.list[0]; expect(p.mesh.userData.ownGeo).toBe(true);
    let top = 0; for (let i = 0; i < 200; i++) { l.update(0.05); top = Math.max(top, p.mesh.position.y); }
    expect(top).toBeGreaterThan(1.2); expect(p.resting).toBe(true); expect(p.mesh.position.y).toBeLessThan(0.25); expect(p.mesh.position.z).toBeGreaterThan(1);
    for (let i = 0; i < (LOOSE_LIFE + 2) * 20; i++) l.update(0.05);
    expect(l.list).toHaveLength(0); expect(s.children).toHaveLength(0);
  });
  it('Rad rollt weiter als eine Stoßstange rutscht und kippt am Ende um', () => {
    const l = new LooseParts(scene(), env), v = sedan(); v.vz = 14;
    v.loseWheel(0, 0, 1); l.launch(v, v.lost[0]);
    const p = l.list[0], at = (n: number) => { for (let i = 0; i < n; i++) l.update(0.05); return Math.hypot(p.mesh.position.x, p.mesh.position.z); };
    expect(at(40)).toBeGreaterThan(8); at(500);
    expect(p.resting).toBe(true); expect(p.roll!.lean).toBeCloseTo(Math.PI / 2, 2); expect(p.mesh.userData.ownGeo).toBeUndefined(); // geteiltes Radnetz
  });
  it('prallt von Wänden ab und hält die Höchstzahl ein', () => {
    const l = new LooseParts(scene(), { ground: () => 0, push: (_x, z) => (z > 4 ? { x: 0, z: 4 - z } : null) }), v = sedan(); v.vz = 14;
    l.launch(v, v.body.drop('bumperF')!); for (let i = 0; i < 60; i++) l.update(0.05);
    expect(l.list[0].mesh.position.z).toBeLessThanOrEqual(4.01);
    for (let i = 0; i < MAX_LOOSE + 5; i++) { const o = sedan(); l.launch(o, o.body.drop('mirrorL')!); }
    expect(l.list).toHaveLength(MAX_LOOSE);
  });
});

/** Alle Wagen eines Modells teilen sich ein Netz. */
it('heile Wagen teilen sich ihre Netze', () => {
  const s: (Shell | undefined)[] = geos(sedan()).map(shellOf), t = geos(sedan()).map(shellOf);
  s.forEach((x, i) => expect(x).toBe(t[i]));
});
