/** Fahrkartenkontrolle im Spiel: Anzeige in Bus und Bahn, Kontrolleure, die Flüchtenden zu Fuß nachlaufen (nachgeladen mit `playKit.ts`). Regeln in `fahrkarte.ts`. */
import type * as THREE from 'three';
import { gelaende, type Taktik } from '../npc/gelaende';
import { type Human, createHuman } from '../npc/human';
import { ABO, ENTGELT, type Ereignis, Fahrkarten, parseFahrkarten } from './fahrkarte';

/** Laufen (m/s, der Spieler sprintet mit 9), Abstand, ab dem sie aufgeben, und längste Verfolgung (s). */
export const LAUF = 7, WEG = 38, GIBT_AUF = 35;
/** Weg durch den Gang (m) und Höhe des Fensterblicks über dem Wagenboden. */
const GANG = 4.5, AUGE = 1.42;
const TRACHT = [{ shirt: 0x2c3a4c, pants: 0x23262c, skin: 0xe8be96, hair: 0x3a2a1c }, { shirt: 0x5b6168, pants: 0x2a2f3a, skin: 0xb98a64, hair: 0x1c1612 }];

export interface FahrkartenEnv {
  scene: THREE.Object3D; player(): THREE.Object3D; jetzt(): number; geld(): number; zahle(n: number): void; banner(t: string): void; hinweis: { textContent: string | null }; pressed: Set<string>;
  /** Aus Wänden verdrängter Ort, null = frei */ raus(x: number, z: number, r: number, y: number): { x: number; z: number } | null; boden(x: number, z: number, y?: number): number;
  /** Wagen, in dem er mitfährt */ wagen(): THREE.Object3D | null;
  /** Spieler ist zu Fuß draußen erreichbar */ zuFuss(): boolean;
  /** Kontrolleur niedergeschlagen */ angriff(x: number, z: number): void; sage(text: string, frau: boolean): void; sichern(): void;
}
interface Mann { h: Human; x: number; z: number; y: number; hp: number; liegt: number; frau: boolean; taktik?: Taktik }

export function createFahrkarten(env: FahrkartenEnv, roh: unknown) {
  let karten = new Fahrkarten(parseFahrkarten(roh, env.jetzt())), leute: Mann[] = [], jagd = 0, fuhr = false, abbuchen = 0;
  const weg = () => { for (const m of leute) env.scene.remove(m.h.group); leute = []; jagd = 0; };
  /** Die beiden im Wagen (Fensterblick): kommen durch den Mittelgang und bleiben beim Spieler stehen. */
  let drin: Human[] = [], gang = 0;
  const ausWagen = () => { for (const h of drin) h.group.removeFromParent(); drin = []; };
  function imWagen(dt: number) {
    const g = env.wagen(), phase = karten.phase; if (!g || phase === 'keine' || (phase === 'fertig' && gang > GANG + 1)) { ausWagen(); return; }
    if (!drin.length) { drin = TRACHT.map((t) => createHuman(t)); gang = GANG; for (const h of drin) g.add(h.group); }
    const v = (g.userData.view ?? { y: 1.95, z: -0.4 }) as { y: number; z: number }, hin = phase === 'da' ? 0 : phase === 'kommen' ? 1.2 : GANG + 2, weit = hin - gang, s = Math.sign(weit) * Math.min(Math.abs(weit), 1.1 * dt); gang += s;
    drin.forEach((h, i) => { h.group.position.set(0, v.y - AUGE, v.z + 0.75 + i * 0.85 + gang); h.group.rotation.y = phase === 'fertig' ? 0 : Math.PI; h.animate(s ? 1.1 : 0, dt); });
  }
  const sprich = (t: string, frau = false) => { env.banner(`KONTROLLE: „${t}“`); env.sage(t, frau); };
  function melde(e: Ereignis | null) {
    if (!e) return;
    if (e.art === 'zugestiegen') env.banner('ZWEI LEUTE STEIGEN ZU UND SEHEN SICH UM');
    else if (e.art === 'da') sprich('Guten Tag, die Fahrkarten, bitte!');
    else if (e.art === 'gezeigt') sprich('Danke, gute Fahrt!', true);
    else if (e.art === 'abo') { env.zahle(ABO); env.banner(`DEUTSCHLANDTICKET -${ABO} € · GILT 30 TAGE`); env.sichern(); }
    else if (e.art === 'flucht') verfolge();
    else { if (e.gezahlt) env.zahle(e.gezahlt); env.banner(`OHNE FAHRSCHEIN  -${e.gezahlt} €${e.anzeige ? ' · STRAFANZEIGE MIT GELDSTRAFE' : ''}${e.gezahlt < e.betrag ? ` · RECHNUNG ÜBER ${e.betrag - e.gezahlt} €` : ''}`); env.sichern(); }
  }
  /** Aus der Wand geschoben; wer weiter als 1,5 m geschoben würde, bleibt bei `sonst`. */
  const frei = (x: number, z: number, y: number, sonst: { x: number; z: number }) => { const q = env.raus(x, z, 0.45, y); return !q ? { x, z } : Math.hypot(q.x - x, q.z - z) > 1.5 ? { x: sonst.x, z: sonst.z } : q; };
  function verfolge() {
    weg(); const p = env.player(), a = p.rotation.y; sprich('Halt, stehen bleiben!'); jagd = GIBT_AUF;
    leute = TRACHT.map((t, i) => { // steigen hinter ihm aus
      const s = i ? 0.9 : -0.9, x0 = p.position.x - Math.sin(a) * 3.2 + Math.cos(a) * s, z0 = p.position.z - Math.cos(a) * 3.2 - Math.sin(a) * s, q = frei(x0, z0, p.position.y, p.position), h = createHuman(t), y = env.boden(q.x, q.z, p.position.y + 1);
      h.group.position.set(q.x, y, q.z); env.scene.add(h.group); return { h, x: q.x, z: q.z, y, hp: 60, liegt: 0, frau: i > 0 };
    });
  }
  function lauf(dt: number) {
    const p = env.player().position; jagd -= dt; let nah = Infinity;
    for (const m of leute) {
      const g = m.h.group;
      if (m.hp <= 0) { m.liegt += dt; if (m.taktik) { m.taktik = undefined; m.h.handsUp(0); m.h.crouch(0); m.y = env.boden(m.x, m.z, m.y + 0.5); g.position.y = m.y; } m.h.fall(Math.min(1, m.liegt / 0.35)); continue; }
      const dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz); nah = Math.min(nah, d);
      if (jagd <= 0) { m.h.animate(0, dt); continue; }
      if (gelaende.an?.klettern(m, m.h, m.y, p.x, p.z, dt) === 'klettert') { m.y = m.taktik?.y ?? env.boden(m.x, m.z, m.y + 0.5); continue; }
      if (d < 1.3 && Math.abs(p.y - m.y) < 1.5 && env.zuFuss()) { const e = karten.entgelt(env.geld()); sprich('So, jetzt aber. Ihren Ausweis, bitte.', m.frau); melde(e); jagd = 0; continue; }
      const s = Math.min(d, LAUF * dt), x = m.x + (dx / (d || 1)) * s, z = m.z + (dz / (d || 1)) * s, q = frei(x, z, m.y, m);
      m.x = q.x; m.z = q.z; m.y = env.boden(m.x, m.z, m.y + 0.6); g.position.set(m.x, m.y, m.z); g.rotation.y = Math.atan2(dx, dz); m.h.animate(LAUF, dt);
    }
    if (jagd > 0 && (nah > WEG || !leute.some((m) => m.hp > 0))) { jagd = 0; env.banner('DIE KONTROLLEURE HAST DU ABGEHÄNGT'); }
    else if (jagd <= 0 && jagd + dt > 0 && nah > 1.3) env.banner('DIE KONTROLLEURE GEBEN AUF');
    if (jagd < -12 || (jagd <= 0 && nah > 60)) weg(); // bleiben noch kurz stehen
  }
  return {
    get karten() { return karten; }, get leute() { return leute; },
    /** Preis beim Einsteigen (0 mit gültiger Karte). */
    preis: (n: number) => (karten.gilt(env.jetzt()) ? 0 : n),
    gilt: () => karten.gilt(env.jetzt()),
    einsteigen(gekauft: boolean) { weg(); karten.einsteigen(gekauft, env.jetzt()); },
    /** Einmal je Bild nach der Mitfahrt; `steht` = hält, null = fährt nicht mit; `frei` = E ist nicht anders belegt. */
    update(dt: number, steht: boolean | null, frei = true) {
      if (steht === null) { ausWagen(); if (fuhr) melde(karten.aussteigen(env.pressed.has('KeyB'), env.geld())); fuhr = false; }
      else {
        fuhr = true; melde(karten.step(dt, { steht, taste: frei && env.pressed.has('KeyE'), geld: env.geld(), jetzt: env.jetzt() }));
        const h = env.hinweis, v = karten.phase === 'da' ? (karten.mit ? 'E: Fahrkarte zeigen' : `E: ${ENTGELT} € zahlen · B: am Halt weglaufen`) : karten.phase === 'kommen' ? (karten.mit ? 'Kontrolleure im Wagen' : 'Kontrolleure im Wagen – beim nächsten Halt aussteigen') : '';
        if (v) h.textContent = karten.phase === 'da' ? v : `${v} · ${h.textContent ?? ''}`; else if (frei && karten.aboMoeglich(env.jetzt())) h.textContent += ` · E: Deutschlandticket (${ABO} €)`;
      }
      imWagen(dt); if (leute.length) lauf(dt);
      if ((abbuchen -= dt) <= 0) { abbuchen = 5; const n = karten.rechnung(env.geld()); if (n) { env.zahle(n); env.banner(`RECHNUNG DER VERKEHRSBETRIEBE  -${n} €`); } }
    },
    foes: () => leute.filter((m) => m.hp > 0).map((m) => ({ x: m.x, z: m.z, feetY: m.y, threat: jagd > 0, hit(n: number): 'hit' | 'killed' { m.hp -= n; env.angriff(m.x, m.z); return m.hp > 0 ? 'hit' : 'killed'; } })),
    sichern: () => { const s = karten.stand; return s.abo || s.einzel || s.faelle || s.offen ? { ...s } : undefined; },
    lade(r: unknown) { weg(); ausWagen(); fuhr = false; karten = new Fahrkarten(parseFahrkarten(r, env.jetzt())); },
  };
}
export type FahrkartenSpiel = ReturnType<typeof createFahrkarten>;
