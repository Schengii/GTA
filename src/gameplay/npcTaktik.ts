/** Klettern und Deckung für Polizei und Gegner (nachgeladen mit `parkour.ts`, rein bis auf die Haltung der Figur). Haken: `npc/gelaende.ts`. */
import type { Gelaende, Kaempfer, Taktik } from '../npc/gelaende';
import { kletterlage, kletterweg, type Kletterweg, type Umwelt } from './klettern';

interface Stand extends Taktik {
  weg: Kletterweg | null; t: number; vy: number; pruef: number; gerade: boolean;
  ort: { x: number; z: number } | null; such: number; takt: number; auf: boolean; zeit: number; pause: number; hock: number;
}
/** So weit (m) sieht jemand eine Mauer voraus, über die er klettern will; Figuren klettern langsamer als der Spieler. */
export const MAUERSICHT = 22, LANGSAM = 1.35;
/** Entfernung eines Deckungsplatzes vom Spieler (m) und längste Zeit dort (s), danach rückt er vor. */
export const PLATZ_MIN = 5, PLATZ_MAX = 24, SITZT = 13;
const RINGE = [1.5, 3, 5, 7.5, 10];

/** `welt` ohne Fahrzeuge (Klettern: um Autos geht man herum), `mitWagen` mit ihnen (Deckung). */
export function createNpcTaktik(welt: Umwelt, mitWagen: Umwelt, rnd = Math.random): Gelaende {
  const belegt = new Map<Kaempfer, { x: number; z: number; t: number }>(); let uhr = 0; // Plätze verfallen, wenn sich ihr Inhaber nicht mehr meldet
  const von = (k: Kaempfer) => (k.taktik ??= { y: null, hockt: false, weg: null, t: 0, vy: 0, pruef: 0, gerade: false, ort: null, such: rnd() * 0.5, takt: 0, auf: false, zeit: 0, pause: 0, hock: 0 } as Stand) as Stand;
  const strahl = (u: Umwelt, x: number, y: number, z: number, dx: number, dz: number, max: number) => u.strahl({ ox: x, oy: y, oz: z, dx, dy: 0, dz }, max);
  /** Deckt ein niedriges Hindernis den Platz gegen den Spieler? */
  const deckt = (x: number, y: number, z: number, px: number, pz: number) => {
    const dx = px - x, dz = pz - z, d = Math.hypot(dx, dz); if (d < PLATZ_MIN || d > PLATZ_MAX) return false;
    return strahl(mitWagen, x, y + 0.7, z, dx / d, dz / d, 1.5) !== null && strahl(mitWagen, x, y + 1.55, z, dx / d, dz / d, 4) === null;
  };
  function suche(k: Kaempfer, y: number, px: number, pz: number) {
    const a0 = rnd() * 6.28;
    for (const r of RINGE) {
      let best: { x: number; z: number } | null = null, wert = Infinity;
      for (let i = 0; i < 9; i++) {
        const a = a0 + (i / 9) * Math.PI * 2, sx = k.x + Math.sin(a) * r, sz = k.z + Math.cos(a) * r, l = Math.hypot(px - sx, pz - sz); if (l < PLATZ_MIN) continue;
        const ux = (px - sx) / l, uz = (pz - sz) / l, t = strahl(mitWagen, sx, mitWagen.boden(sx, sz, y + 1) + 0.7, sz, ux, uz, Math.min(5, l)); if (t === null) continue; // dicht ans Hindernis heran, das zwischen ihm und dem Spieler liegt
        const x = sx + ux * (t - 0.6), z = sz + uz * (t - 0.6), d = Math.hypot(x - k.x, z - k.z); if (d >= wert || d > 12) continue;
        const b = mitWagen.boden(x, z, y + 1); if (Math.abs(b - y) > 1.2 || !deckt(x, b, z, px, pz) || mitWagen.fest(x, b + 0.9, z, 0.35)) continue;
        if ((d > 0.3 && strahl(mitWagen, k.x, y + 0.7, k.z, (x - k.x) / d, (z - k.z) / d, d) !== null) || [...belegt].some(([q, o]) => q !== k && uhr - o.t < 20 && Math.hypot(o.x - x, o.z - z) < 1.2)) continue;
        best = { x, z }; wert = d;
      }
      if (best) return best;
    }
    return null;
  }
  return {
    klettern(k, h, y, zx, zz, dt) {
      const s = von(k);
      if (s.weg) {
        const w = s.weg; s.t += dt / (w.dauer * LANGSAM);
        if (s.t < 1) { const q = kletterlage(w, s.t); k.x = q.x; k.z = q.z; s.y = q.y; h.handsUp(q.arme); h.crouch(q.hocke); }
        else { s.vy -= 25 * dt; s.y = (s.y ?? y) + s.vy * dt; k.x = w.nach[0]; k.z = w.nach[2]; h.handsUp(0); h.crouch(0.3); const b = welt.boden(k.x, k.z, s.y + 0.5); if (s.y <= b) { s.weg = null; s.y = null; s.vy = 0; s.pruef = 0; h.crouch(0); } }
        h.group.position.set(k.x, s.y ?? welt.boden(k.x, k.z, y), k.z); h.animate(0, dt); return 'klettert';
      }
      const dx = zx - k.x, dz = zz - k.z, d = Math.hypot(dx, dz); if (d < 1.5) { s.gerade = false; return null; }
      if ((s.pruef -= dt) <= 0) {
        s.pruef = 0.35 + rnd() * 0.25; s.gerade = false; const ux = dx / d, uz = dz / d, t = strahl(welt, k.x, y + 0.55, k.z, ux, uz, Math.min(d, MAUERSICHT));
        if (t !== null) {
          const nah = Math.max(0, t - 0.75), x = k.x + ux * nah, z = k.z + uz * nah, w = kletterweg(welt, x, welt.boden(x, z, y + 1), z, ux, uz);
          if (w && Math.hypot(zx - w.nach[0], zz - w.nach[2]) < d) { s.gerade = true; if (nah < 0.35) { const q = kletterweg(welt, k.x, y, k.z, ux, uz); if (q) { s.weg = q; s.t = 0; s.vy = 0; h.group.rotation.y = Math.atan2(ux, uz); return 'klettert'; } s.gerade = false; } else s.pruef = Math.min(s.pruef, nah / 6); }
        }
      }
      return s.gerade ? 'gerade' : null;
    },
    deckung(k, h, y, px, pz, dt, an) {
      const s = von(k), b = belegt.get(k); uhr += dt; if (b) b.t = uhr; s.pause = Math.max(0, s.pause - dt);
      if (!an || s.pause > 0) { s.ort = null; belegt.delete(k); }
      else if (!s.ort) { if ((s.such -= dt) <= 0) { s.such = 1.6 + rnd(); s.ort = suche(k, y, px, pz); s.zeit = 0; s.takt = 0.8 + rnd(); s.auf = false; if (s.ort) belegt.set(k, { ...s.ort, t: uhr }); } }
      else {
        s.zeit += dt; if ((s.such -= dt) <= 0) { s.such = 0.5; if (!deckt(s.ort.x, mitWagen.boden(s.ort.x, s.ort.z, y + 1), s.ort.z, px, pz)) { s.ort = null; s.such = 0.2; belegt.delete(k); } } // umgangen oder das Auto ist weg
        if (s.ort && s.zeit > SITZT) { s.ort = null; s.pause = 4 + rnd() * 3; belegt.delete(k); } // rückt vor
      }
      const da = !!s.ort && Math.hypot(s.ort.x - k.x, s.ort.z - k.z) < 0.35;
      if (da && (s.takt -= dt) <= 0) { s.auf = !s.auf; s.takt = s.auf ? 1.5 + rnd() * 0.6 : 1.2 + rnd() * 1.2; }
      const alt = s.hock; s.hock += ((da && !s.auf ? 1 : 0) - s.hock) * Math.min(1, dt * 9); if (s.hock < 0.02) s.hock = 0; if (alt > 0 || s.hock > 0) h.crouch(s.hock);
      s.hockt = s.hock > 0.6;
      return s.ort ? { x: s.ort.x, z: s.ort.z, da, auf: s.auf && s.hock < 0.3 } : null;
    },
  };
}
