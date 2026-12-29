/** Leute in begehbaren Bauten (Empfangshalle, Museum): Sie stehen, sitzen und lesen an festen Plätzen, andere gehen auf Wegen hin und her. Maß des Modells; da, solange der Spieler nah ist. */
import * as THREE from 'three';
import { createHuman, strollLook, type Human } from '../npc/human';
import type { P2 } from './raumplan';

/** x, z, Blick, Haltung und auf Bauten mit mehreren Ebenen die Höhe; `dienst`: immer besetzt. */
export type Platz = readonly [number, number, number, 'steht' | 'sitzt' | 'liest' | 'dienst', number?];
/** Eckpunkte ab der Tür. */
type Weg = readonly P2[];
interface Laeufer { h: Human; weg: Weg; i: number; warte: number; /** Auf dem Rückweg zur Tür */ heim: boolean }
const NAH = 38, WEIT = 55, GEHT = 1.3;

export class Raumleute {
  private da: Human[] = []; private laeufer: Laeufer[] = []; private g = new THREE.Group();
  constructor(eltern: THREE.Object3D, private plaetze: readonly Platz[], private wege: readonly Weg[], private boden: (x: number, z: number, y?: number) => number | null, private rnd: () => number = Math.random, private anzahl = 5, /** Wer ankommt, bleibt sichtbar stehen (Museum), sonst geht er hinaus (Bahnsteig) */ private bleibt = false) { eltern.add(this.g); }
  get zahl() { return this.da.length + this.laeufer.length; }
  leere() { this.g.clear(); this.da.length = this.laeufer.length = 0; }
  /** `d`: Abstand zur Tür, `drin`: Der Spieler ist im Bau. */
  update(dt: number, d: number, drin: boolean, sichtbar: boolean, nacht: boolean) {
    if (d > WEIT && !drin) { if (this.zahl) this.leere(); return; } if (!this.zahl) { if (drin || d < NAH) this.fuelle(nacht); return; }
    this.g.visible = sichtbar; if (!sichtbar) return; for (const h of this.da) h.animate(0, dt);
    for (const l of this.laeufer) { const p = l.h.group.position; l.h.group.visible = (l.warte -= dt) <= 0 || (this.bleibt && l.heim); if (l.warte > 0) { if (l.h.group.visible) l.h.animate(0, dt); continue; } const [x, z] = l.weg[l.i], dx = x - p.x, dz = z - p.z, r = Math.hypot(dx, dz), s = Math.min(r, GEHT * dt); if (r > 1e-3) { p.x += (dx / r) * s; p.z += (dz / r) * s; const w = Math.atan2(dx, dz), q = l.h.group.rotation; q.y += Math.atan2(Math.sin(w - q.y), Math.cos(w - q.y)) * (1 - Math.exp(-dt * 7)); }
      p.y = this.boden(p.x, p.z, p.y) ?? p.y; l.h.animate(GEHT, dt); if (r - s > 0.05) continue; if (++l.i >= l.weg.length) { if (l.heim) this.neu(l); else { l.weg = [...l.weg].reverse(); l.i = 1; l.heim = true; l.warte = 2 + this.rnd() * 9; } } }
  }
  /** Beginnt einen neuen Weg an der Tür. */
  private neu(l: Laeufer) { const w = this.wege[Math.floor(this.rnd() * this.wege.length)]; l.weg = w; l.i = 1; l.heim = false; l.warte = 1 + this.rnd() * 9; const [x, z] = w[0], [a, b] = w[1]; l.h.group.position.set(x, this.boden(x, z, 0) ?? 0, z); l.h.group.rotation.y = Math.atan2(a - x, b - z); }
  private fuelle(nacht: boolean) {
    for (const [x, z, ry, art, y] of this.plaetze) { if (art !== 'dienst' && this.rnd() > (nacht ? 0.25 : 0.85)) continue; const h = createHuman({ ...strollLook(), ...(art === 'sitzt' || art === 'dienst' ? { bag: 0 } : {}) }); h.group.position.set(x, this.boden(x, z, y ?? 0) ?? 0, z); h.group.rotation.y = ry; if (art === 'sitzt') h.sit(1); if (art === 'liest') h.phone(true, 'read'); h.animate(0, 0.05); this.g.add(h.group); this.da.push(h); }
    for (let i = 0; i < (nacht ? 1 : this.anzahl); i++) { const l: Laeufer = { h: createHuman(strollLook()), weg: this.wege[0], i: 1, warte: 0, heim: false }; this.neu(l); l.warte = i * 2.5; l.h.group.visible = false; this.g.add(l.h.group); this.laeufer.push(l); }
  }
}
