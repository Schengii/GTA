/**
 * Passanten in Bonn reden: beobachtet, was sie gerade tun (ausweichen, fliehen, anrufen, gaffen), und lässt den passenden eine Zeile sagen. Der Satz steht als Blase über dem Kopf;
 * läuft kein Radio, spricht ihn die Stimme des Rechners (nur lokale Stimmen, `audio/stimme.ts`), leiser mit Abstand. Sätze in `sprueche.ts`.
 */
import * as THREE from 'three';
import { Stimme, sprechzeit } from '../audio/stimme';
import type { Ped } from '../npc/pedestrians';
import { type Lage, type Umstand, spruch } from './sprueche';

export interface StimmenLage extends Umstand { peds: readonly Ped[]; px: number; py: number; pz: number; /** Freie Sicht zwischen zwei Punkten? Sonst nur die Stimme, keine Blase vor der Hauswand */ sicht?: (ax: number, az: number, bx: number, bz: number) => boolean; /** Spieler geht zu Fuß */ fuss: boolean; kamera: THREE.Camera; /** Radio oder Musik läuft */ radio: boolean; /** Lautstärke 0..1, 0 = nur Text */ laut: number }
/** So weit (m) hört man jemanden; laute Rufe weiter. */
const NAH = 13, RUF = 26, LAUT: ReadonlySet<Lage> = new Set(['knapp', 'panik', 'rempel', 'wut', 'haende']);
/** Wahrscheinlichkeit je Anlass und Vorrang (höher verdrängt). */
const ANLASS: Record<Lage, readonly [chance: number, rang: number]> = { knapp: [0.85, 3], rempel: [0.9, 3], haende: [1, 4], wut: [0.9, 3], ruft110: [1, 4], ruft112: [1, 3], panik: [0.4, 2], hilft: [0.9, 2], gafft: [0.5, 1], verletzt: [0.7, 2], telefon: [0.35, 0], gruss: [0.25, 0] };
interface Merk { panik: boolean; sprung: boolean; hilfe: string; haende: boolean; wut: boolean; liegt: boolean; nah: boolean }
interface Rede { p: Ped; text: string; lage: Lage; t: number; dauer: number; rang: number; wink: boolean; frei?: boolean }

/** Welche neue Lage ergibt sich für ihn? `m` = Zustand beim letzten Blick (wird fortgeschrieben). */
export function anlass(p: Ped, m: Merk, d: number, tempo: number | null): Lage | null {
  const n: Merk = { panik: p.panic > 0, sprung: !!p.dodge, hilfe: p.help?.mode ?? '', haende: p.freezeT !== undefined, wut: p.angry, liegt: !!p.injured, nah: d < (m.nah ? 3.4 : 2.3) }, alt = { ...m }; Object.assign(m, n);
  if (p.hp <= 0 || p.taken) return null; if (n.liegt) return alt.liegt ? null : 'verletzt'; if (p.state !== 'walk') return null;
  if (n.haende && !alt.haende) return 'haende'; if (n.wut && !alt.wut) return 'wut'; if (n.sprung && !alt.sprung) return 'knapp';
  if (n.hilfe !== alt.hilfe) { const l = ({ report: 'ruft110', spot: 'ruft110', call: 'ruft112', aid: 'hilft', gawk: 'gafft' } as Record<string, Lage>)[n.hilfe]; if (l) return l; }
  if (n.panik && !alt.panik) return 'panik';
  if (n.nah && !alt.nah && tempo !== null && !n.panik && !n.hilfe && !n.sprung) return tempo > 3.5 && d < 1.1 ? 'rempel' : p.walkPhone ? 'telefon' : tempo < 2.6 ? 'gruss' : null;
  return null;
}
export const merk = (): Merk => ({ panik: false, sprung: false, hilfe: '', haende: false, wut: false, liegt: false, nah: true });

export class PassantenStimmen {
  private merk = new WeakMap<Ped, Merk>(); private rede: Rede | null = null; private takt = 0; private pause = 0; private ruhe = 0; private zuletzt: string[] = []; private blase: HTMLDivElement | null = null; private v = new THREE.Vector3(); private redet = false;
  private tempo = 0; private px = 0; private pz = 0;
  /** Gesagte Sätze (Tests). */ readonly protokoll: { lage: Lage; text: string }[] = [];
  constructor(private stimme = new Stimme(), private rnd: () => number = Math.random) {}
  get jetzt() { return this.rede; }
  update(dt: number, u: StimmenLage) {
    if (dt > 0) { const v = Math.hypot(u.px - this.px, u.pz - this.pz) / dt; this.tempo += ((v > 15 ? 0 : v) - this.tempo) * Math.min(1, dt * 8); this.px = u.px; this.pz = u.pz; }
    this.pause -= dt; this.ruhe -= dt; this.stimme.update(dt); const r = this.rede;
    if (r) { r.t += dt; if (r.wink && r.t > 1.3) { r.p.human.wave(false); r.wink = false; } if (r.t > r.dauer || !u.peds.includes(r.p) || (u.radio && this.redet)) this.aus(); }
    if ((this.takt -= dt) <= 0) { this.takt = 0.15; this.schau(u); const q = this.rede, o = q?.p.human.group.position; if (q && o) q.frei = !u.sicht || u.sicht(u.px, u.pz, o.x, o.z); } this.zeige(u);
  }
  private schau(u: StimmenLage) {
    let best: { p: Ped; l: Lage; d: number } | null = null;
    for (const p of u.peds) {
      const g = p.human.group.position, d = Math.hypot(g.x - u.px, g.z - u.pz, (g.y - u.py) * 2); if (d > RUF) continue; let m = this.merk.get(p); if (!m) { m = merk(); this.merk.set(p, m); }
      const l = anlass(p, m, d, u.fuss ? this.tempo : null); if (!l || (d > NAH && !LAUT.has(l)) || this.rnd() > ANLASS[l][0]) continue; if (!ANLASS[l][1] && this.ruhe > 0) continue;
      if (!best || ANLASS[l][1] > ANLASS[best.l][1] || (ANLASS[l][1] === ANLASS[best.l][1] && d < best.d)) best = { p, l, d };
    }
    if (!best) return; const rang = ANLASS[best.l][1]; if (this.rede ? rang <= this.rede.rang : this.pause > 0 && rang < 3) return; this.sage(best.p, best.l, best.d, u);
  }
  private sage(p: Ped, l: Lage, d: number, u: StimmenLage) {
    this.aus(); const text = spruch(l, !!p.alt, u, this.rnd, this.zuletzt), rang = ANLASS[l][1]; this.zuletzt.push(text); if (this.zuletzt.length > 8) this.zuletzt.shift(); this.protokoll.push({ lage: l, text }); if (this.protokoll.length > 40) this.protokoll.shift();
    const wink = (l === 'knapp' || l === 'rempel' || l === 'wut') && !p.walkPhone; if (wink) p.human.wave(true); this.rede = { p, text, lage: l, t: 0, dauer: Math.max(1.8, sprechzeit(text) + 0.7), rang, wink }; this.pause = 2.2; if (!rang) this.ruhe = 14;
    if (!u.radio && u.laut > 0) { this.redet = true; this.stimme.laut = u.laut * Math.max(0.15, 1 - d / RUF); this.stimme.sage(text, 0, () => { this.redet = false; }, { frau: !!p.frau, alt: !!p.alt }); }
  }
  private aus() { const r = this.rede; if (r?.wink) r.p.human.wave(false); this.rede = null; if (this.redet) { this.redet = false; this.stimme.stumm(); } }
  /** Alles still (Menü, Innenraum, außerhalb von Bonn). */
  still() { this.aus(); if (this.blase) this.blase.style.display = 'none'; }
  private zeige(u: StimmenLage) {
    if (typeof document === 'undefined') return; const r = this.rede; if (!r) { if (this.blase) this.blase.style.display = 'none'; return; }
    if (!this.blase) { const b = this.blase = document.createElement('div'); b.id = 'passant'; b.style.cssText = 'position:fixed;left:0;top:0;z-index:4;pointer-events:none;max-width:240px;padding:5px 10px;border-radius:12px;background:rgba(255,255,255,.92);color:#1b1f24;font:600 14px/1.25 sans-serif;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.35)'; document.body.append(b); }
    const g = r.p.human.group.position, v = this.v.set(g.x, g.y + (r.p.state === 'walk' ? 2.05 : 0.9), g.z).project(u.kamera), b = this.blase; if (b.textContent !== r.text) b.textContent = r.text; if (!r.frei || v.z > 1 || v.z < -1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) { b.style.display = 'none'; return; }
    b.style.display = ''; b.style.transform = `translate(${((v.x + 1) / 2) * innerWidth}px,${((1 - v.y) / 2) * innerHeight}px) translate(-50%,-100%)`;
  }
}
