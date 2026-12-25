/**
 * Menschen am Strand (nachgeladen): In der Nähe stehen statt der Blockfiguren aus `beach.ts` und `wild.ts` Spielfiguren, die liegen,
 * schwimmen, Volleyball spielen, angeln oder am Kiosk verkaufen; in der Rheinaue sitzen sie auf Picknickdecken (`bonn/park.ts`). Eigener Zufallsstrom, damit `?seed`-Tests gleich bleiben.
 */
import * as THREE from 'three';
import { createHuman, type HairStyle, type Human } from '../npc/human';
import { ownRandom } from '../ownRandom';
import type { BeachPerson } from './city';

const SHORTS = [0x27374f, 0x2f6fb5, 0xa8322c, 0x3f7a4d, 0x222222, 0xe0893a, 0x5a4632];
const HAIR_M: HairStyle[] = [1, 8, 3, 9], HAIR_F: HairStyle[] = [2, 4, 5, 7];
const HAIRS = [0x1a1410, 0x3b2616, 0x6b4423, 0xb98a3e, 0x8a2c1a];
const hash01 = (x: number, z: number) => { const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return h - Math.floor(h); };
/** Ballwechsel: Flugzeit eines Passes (s), Scheitel über dem Netz. */
const PASS = 1.35, ARC = 2.6;

interface Live { p: BeachPerson; human: Human; phase: number; wave: number }
interface Match { players: Live[]; ball: THREE.Mesh; t: number; from: number; to: number }

export class BeachLife {
  private live = new Map<BeachPerson, Live>();
  private matches = new Map<string, Match>();
  private wait = 0;
  constructor(private scene: THREE.Scene) {}

  get count() { return this.live.size; }

  /** `reach`: so weit (m) blendet der `ChunkManager` die Blockfiguren aus. */
  update(dt: number, px: number, pz: number, reach: number, near: (x: number, z: number, r: number) => BeachPerson[]) {
    ownRandom(() => {
      if ((this.wait -= dt) <= 0) {
        this.wait = 0.3;
        const keep = new Set(near(px, pz, reach + 8));
        for (const l of [...this.live.values()]) if (!keep.has(l.p)) this.drop(l);
        // die nächste fehlende Figur; höchstens eine je Bild, damit das Bild nicht stockt
        let best: BeachPerson | null = null, bd = reach + 4;
        for (const p of keep) { const d = Math.hypot(p.x - px, p.z - pz); if (!this.live.has(p) && d < bd) { bd = d; best = p; } }
        if (best) { this.add(best); this.wait = 0; }
      }
      for (const l of this.live.values()) this.move(l, dt);
      for (const m of this.matches.values()) this.play(m, dt);
    });
  }

  private add(p: BeachPerson) {
    const u = (k: number) => hash01(p.x * 1.7 + k * 31.7, p.z * 2.3 - k * 17.1), of = <T>(a: readonly T[], v: number) => a[Math.min(a.length - 1, Math.floor(v * a.length))];
    const female = u(1) < 0.5;
    const human = createHuman({
      shirt: p.cloth, pants: p.pose === 'sell' ? 0x2a3040 : of(SHORTS, u(2)), skin: p.skin, hair: of(HAIRS, u(3)), hairStyle: of(female ? HAIR_F : HAIR_M, u(4)),
      shoes: p.pose === 'sell' || p.pose === 'fish' || p.pose === 'sit' ? 0xdddddd : p.skin, shortSleeves: true, shorts: p.pose !== 'sell' && (p.pose !== 'sit' || u(12) < 0.6), female, seed: u(5), girth: u(6) * 0.8 - 0.3,
      glasses: p.pose !== 'swim' && u(7) < 0.35, beard: !female && u(8) < 0.3, scale: 0.95 + u(9) * 0.08,
    });
    const feet = p.pose === 'lie' ? 0.85 : 0; // Ursprung der Figur sind die Füße, liegend soll die Mitte auf dem Handtuch sein
    human.group.position.set(p.x + Math.sin(p.ry) * feet, p.y, p.z + Math.cos(p.ry) * feet);
    human.group.rotation.y = p.ry;
    if (p.pose === 'lie') { human.fall(1); human.rest(1); }
    if (p.pose === 'swim') human.swim(true);
    if (p.pose === 'sit') human.sit(1, true);
    if (p.pose === 'fish') human.grip(1);
    if (p.pose === 'sell') human.grip(0.6);
    for (let k = 0; k < 20; k++) human.animate(p.pose === 'swim' ? 0.9 : 0, 0.1); // gleich in der Haltung
    const l: Live = { p, human, phase: u(10) * 6.28, wave: 4 + u(11) * 20 };
    this.scene.add(human.group);
    this.live.set(p, l);
    if (p.team) {
      let m = this.matches.get(p.team);
      if (!m) {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshLambertMaterial({ color: 0xf6f0dc }));
        ball.castShadow = true;
        this.scene.add(ball);
        this.matches.set(p.team, m = { players: [], ball, t: 0, from: 0, to: 1 });
      }
      m.players.push(l);
    }
  }

  private drop(l: Live) {
    this.scene.remove(l.human.group);
    this.live.delete(l.p);
    const m = l.p.team ? this.matches.get(l.p.team) : undefined;
    if (!m) return;
    m.players = m.players.filter((q) => q !== l);
    m.from = 0; m.to = 1; m.t = 0;
    if (m.players.length) return;
    this.scene.remove(m.ball);
    m.ball.geometry.dispose(); (m.ball.material as THREE.Material).dispose();
    this.matches.delete(l.p.team!);
  }

  private move(l: Live, dt: number) {
    const { p, human } = l;
    if (p.pose === 'lie') return; // liegt still
    if (p.pose === 'swim') { // kleine Runden
      l.phase += dt * 0.35;
      human.group.position.set(p.x + Math.sin(l.phase) * 2, p.y, p.z + Math.cos(l.phase) * 2);
      human.group.rotation.y = l.phase + Math.PI / 2;
      human.animate(0.9, dt);
      return;
    }
    if (p.pose === 'stand') { // winkt ab und zu
      l.wave -= dt;
      human.wave(l.wave < 0);
      if (l.wave < -2.5) l.wave = 8 + Math.random() * 25;
    }
    if (p.pose !== 'play') human.animate(0, dt);
  }

  /** Der Ball fliegt in hohem Bogen von Spieler zu Spieler; wer dran ist, reißt die Arme hoch und springt. */
  private play(m: Match, dt: number) {
    const n = m.players.length;
    m.ball.visible = n > 1;
    if (n > 1 && (m.t += dt / PASS) >= 1) {
      m.t = Math.min(m.t - 1, 0.5); m.from = m.to;
      m.to = (m.from + 1 + Math.floor(Math.random() * (n - 1))) % n;
    }
    m.players.forEach((l, i) => {
      const k = n < 2 ? 0 : i === m.to ? Math.max(0, (m.t - 0.55) / 0.45) : i === m.from ? Math.max(0, 1 - m.t / 0.3) : 0;
      l.human.handsUp(k);
      l.human.animate(0, dt);
      l.human.group.position.y = l.p.y + 0.22 * Math.sin(Math.min(1, k) * Math.PI / 2) ** 2;
      const o = m.players[i === m.to ? m.from : m.to]?.p; // Blick zum Ball
      if (o && o !== l.p) {
        const want = Math.atan2(o.x - l.p.x, o.z - l.p.z), g = l.human.group.rotation;
        g.y += Math.atan2(Math.sin(want - g.y), Math.cos(want - g.y)) * (1 - Math.exp(-dt * 5));
      }
    });
    if (n < 2) return;
    const a = m.players[m.from].p, b = m.players[m.to].p, t = m.t, hand = 2.35;
    m.ball.position.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + hand + ARC * 4 * t * (1 - t) * 0.6, a.z + (b.z - a.z) * t);
    m.ball.rotation.x += dt * 6;
  }
}
