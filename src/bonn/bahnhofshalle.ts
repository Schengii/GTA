/**
 * Begehbare Empfangshalle im Bonner Hauptbahnhof (nachgeladen nach dem Münster): Vorhalle, Halle mit blauem Rundfenster, Durchgang mit Stufen zu Gleis 1. Grundriss in `hallenplan.ts`,
 * Bilder in `hallenbild.ts`, Aufbau und Türen über `innenbau.ts`. Die Tafel zeigt die nächsten Züge, die im Spiel wirklich fahren; Läden sind erfunden.
 */
import * as THREE from 'three';
import { createHuman, strollLook, type Human } from '../npc/human';
import type { BonnBahn } from './bahnen';
import { inHalle } from './bahnsteig';
import { BILD, Tafel, type Zeile, bodenbild, malen } from './hallenbild';
import { AUSGANG, AUSKUNFT, AUTOMATEN, BAENKE, BANK, BODEN, BOGEN, BREIT, DECKE, EINGANG, FAECHER, HINTEN, MITTE, SOCKEL, STEIG, STUFEN, VORHALLE, VORN, WAND, boden, decke, stoss, strahl } from './hallenplan';
import { Bau, type Ebene, Innenraum, KERZE, type Loch, type P3, type Raum, type UV, bilder, muster } from './innenbau';
import type { P2 } from './raumplan';
import type { Unten } from './region';
import { Netz } from './station';

const PUTZ = 0xf0ece2, GRANIT = 0x786a5f, GRANIT2 = 0x6a5d54, STAHL = 0xaab0b5, DUNKEL = 0x2b2d31, LEISTE = 0xd9d3c6, HOLZ = 0x9a6a42, DB = 0x1f3f7a, KOPF = 10.9;
const vorn = (z: number): Ebene => (u, y, d) => [u, y, z + d], hinten = (z: number): Ebene => (u, y, d) => [u, y, z - d], seite = (s: number, x = BREIT): Ebene => (u, y, d) => [s * (x + d), y, u];
interface Feld { u0: number; u1: number; y0: number; y1: number }
/** Wand mit rechteckigen Öffnungen, unten Granit, oben Putz. */
function wand(b: Bau, E: Ebene, u0: number, u1: number, y0: number, y1: number, l: readonly Feld[], tief = 0, sockel = SOCKEL, unten = GRANIT) {
  const cut = (v: number[], a: number, c: number) => [...new Set(v.filter((q) => q >= a - 1e-6 && q <= c + 1e-6))].sort((p, q) => p - q), us = cut([u0, u1, ...l.flatMap((o) => [o.u0, o.u1])], u0, u1), ys = cut([y0, y1, sockel, ...l.flatMap((o) => [o.y0, o.y1])], y0, y1);
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) { const u = (us[i] + us[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2; if (l.some((o) => u > o.u0 && u < o.u1 && y > o.y0 && y < o.y1)) continue; b.f(E(us[i], ys[j], 0), E(us[i + 1], ys[j], 0), E(us[i + 1], ys[j + 1], 0), E(us[i], ys[j + 1], 0), y < sockel ? unten : PUTZ); }
  if (tief) for (const o of l) { const ring: P2[] = [[o.u0, o.y0], [o.u0, o.y1], [o.u1, o.y1], [o.u1, o.y0]], f = o.y0 < sockel ? unten : PUTZ; for (let i = 0; i < 3; i++) b.f(E(...ring[i], 0), E(...ring[i + 1], 0), E(...ring[i + 1], tief), E(...ring[i], tief), f, 0.9); if (o.y0 > y0) b.f(E(o.u0, o.y0, 0), E(o.u1, o.y0, 0), E(o.u1, o.y0, tief), E(o.u0, o.y0, tief), LEISTE); }
}
/** Bild auf einer Wandebene, `d` vor (negativ) oder hinter ihr. `um`: gespiegelt, wenn die Ebene von rechts nach links läuft. */
const bild = (b: Bau, E: Ebene, o: Feld, d: number, uv: UV, um: boolean, l = 1.15, n = b.bild) => { const [a, c] = um ? [o.u1, o.u0] : [o.u0, o.u1]; b.tafel(E(a, o.y0, d), E(c, o.y0, d), E(c, o.y1, d), E(a, o.y1, d), uv, l, n); };
/** Hängendes oder angesetztes Schild, von beiden Seiten lesbar (Mitte, Breite, Höhe der Unterkante). */
function schild(b: Bau, x: number, z: number, y: number, br: number, text: keyof typeof BILD.schild, h = br / 15.9, oben = 0) {
  b.kiste(x - br / 2 - 0.03, x + br / 2 + 0.03, z - 0.05, z + 0.05, y - 0.03, y + h + 0.03, DB, 1.1); bild(b, vorn(z + 0.055), { u0: x - br / 2, u1: x + br / 2, y0: y, y1: y + h }, 0, BILD.schild[text], false, 1.35); bild(b, vorn(z - 0.055), { u0: x - br / 2, u1: x + br / 2, y0: y, y1: y + h }, 0, BILD.schild[text], true, 1.35); if (oben) for (const s of [-1, 1]) b.kiste(x + s * br * 0.4 - 0.015, x + s * br * 0.4 + 0.015, z - 0.015, z + 0.015, y + h, oben, STAHL);
}

export function baueHalle(): Bau {
  const b = new Bau(), beide = [-1, 1] as const, E = EINGANG, B0 = BODEN;
  const flach = (x0: number, x1: number, z0: number, z1: number, y: number, farbe = 0xffffff, l = 1.15) => b.f([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], farbe, l, b.boden);
  flach(-VORHALLE.x, VORHALLE.x, VORN, -0.2, B0 + 0.01); flach(-BREIT, BREIT, STUFEN.von, VORN, B0 + 0.01); flach(-BREIT, BREIT, HINTEN - 0.4, STUFEN.bis, STEIG + 0.01);
  for (let i = 0; i < STUFEN.n; i++) { const t = (STUFEN.von - STUFEN.bis) / STUFEN.n, h = (STEIG - B0) / STUFEN.n, z = STUFEN.von - i * t, y = B0 + (i + 1) * h; b.f([-BREIT, y - h, z], [BREIT, y - h, z], [BREIT, y, z], [-BREIT, y, z], 0x8d8178, 0.95); b.kiste(-BREIT, BREIT, z - 0.05, z + 0.005, y - 0.005, y + 0.012, 0xe8e4da); flach(-BREIT, BREIT, z - t, z, y); }

  // Schauwand: drei Eingänge, zwei Bogenfenster der Türme, darüber das Rundfenster
  const V = vorn(VORN), R = 3.95, Y = 7, tueren = E.x.map((x): Feld => ({ u0: x - E.b, u1: x + E.b, y0: B0, y1: 5.4 })); wand(b, V, -BREIT, BREIT, B0, 5.7, tueren, 0.24);
  const rund: Loch = { u: 0, b: 2 * R, y0: Y, y1: Y }; b.wand(V, -BREIT, BREIT, 5.7, DECKE, [rund], PUTZ, 1.05, PUTZ); b.bogenlinie(V, rund, 0.02, 0.26, LEISTE, -0.05); b.bogenlinie(V, rund, 0.26, 0.34, 0xb9ab95, -0.03); b.f(V(-R, Y, 0), V(R, Y, 0), V(R, Y, 1.05), V(-R, Y, 1.05), LEISTE);
  bild(b, V, { u0: -R - 0.02, u1: R + 0.02, y0: Y, y1: Y + R + 0.02 }, 1.04, BILD.fenster, false, 1.5, b.glas); b.kiste(-BREIT, BREIT, VORN - 0.14, VORN, 5.72, 5.95, LEISTE);
  for (const x of E.x) { // Eingang: Glas mit Rahmen, Schild über den Flügeln
    const glas = (u0: number, u1: number, y0: number, y1: number) => bild(b, V, { u0, u1, y0, y1 }, 0.17, BILD.scheibe, false, 1.35, b.glas); glas(x - E.b, x - E.auf, B0, E.h); glas(x + E.auf, x + E.b, B0, E.h); glas(x - E.b, x + E.b, 3.7, 5.4); for (const u of [-E.b, -E.auf, E.auf, E.b]) b.kiste(x + u - 0.05, x + u + 0.05, VORN + 0.08, VORN + 0.16, B0, 5.4, DUNKEL); b.kiste(x - E.b, x + E.b, VORN + 0.02, VORN + 0.18, E.h, 3.72, DUNKEL); b.kiste(x - E.b, x + E.b, VORN + 0.08, VORN + 0.16, 4.5, 4.58, DUNKEL); bild(b, vorn(VORN), { u0: x - 1.05, u1: x + 1.05, y0: 3.43, y1: 3.57 }, 0.01, BILD.schild['Ausgang Stadtmitte'], true, 1.3);
  }
  for (const s of beide) { const o: Loch = { u: s * 6.97, b: 1.5, y0: 1.98, y1: 4.35 }, f = { u0: o.u - 0.75, u1: o.u + 0.75, y0: 1.98, y1: 5.12 }; b.bogenlinie(V, { ...o, b: 1.42 }, 0, 0.16, LEISTE, -0.03); for (const e of beide) b.kiste(o.u + e * 0.79 - 0.08, o.u + e * 0.79 + 0.08, VORN - 0.03, VORN, 1.98, 4.35, LEISTE); b.kiste(f.u0 - 0.15, f.u1 + 0.15, VORN - 0.12, VORN, 1.85, 1.98, LEISTE);
    const N = 12, P = (k: number): P3 => { const v = -Math.cos((k / N) * Math.PI); return V(o.u + v * 0.71, 4.35 + 0.71 * Math.sqrt(1 - v * v), -0.012); }; bild(b, V, { ...f, u0: o.u - 0.71, u1: o.u + 0.71, y1: 4.35 }, -0.012, BILD.scheibe, false, 1.35, b.glas); const hell: UV = [BILD.scheibe[0], BILD.scheibe[3] - 0.06, BILD.scheibe[2], BILD.scheibe[3]]; for (let k = 0; k < N; k++) b.tafel(V(o.u, 4.35, -0.012), V(o.u, 4.35, -0.012), P(k + 1), P(k), hell, 1.35, b.glas); b.kiste(o.u - 0.03, o.u + 0.03, VORN - 0.05, VORN, 1.98, 5.06, DUNKEL); b.kiste(o.u - 0.71, o.u + 0.71, VORN - 0.05, VORN, 4.31, 4.39, DUNKEL); b.kiste(o.u - 0.71, o.u + 0.71, VORN - 0.05, VORN, 3.1, 3.15, DUNKEL); }

  // Seitenwände: links Reisezentrum, rechts Backstube und Buchhandlung
  const laeden = [[-1, [[-11.3, -4.7, BILD.reise, 'Reisezentrum']]], [1, [[-7.7, -4.7, BILD.laden, 'Backstube am Gleis'], [-11.6, -8.1, BILD.buch, 'Presse · Bücher · Reisebedarf']]]] as const;
  for (const [s, l] of laeden) {
    const S = seite(s), T = 0.85, felder = l.map(([u0, u1]): Feld => ({ u0, u1, y0: B0, y1: 3.75 })); wand(b, S, MITTE - 0.01, VORN, B0, KOPF, felder, T); b.f(S(MITTE, SOCKEL, -0.09), S(VORN, SOCKEL, -0.09), S(VORN, SOCKEL + 0.16, -0.09), S(MITTE, SOCKEL + 0.16, -0.09), LEISTE); b.f(S(MITTE, SOCKEL + 0.16, -0.09), S(VORN, SOCKEL + 0.16, -0.09), S(VORN, SOCKEL + 0.16, 0), S(MITTE, SOCKEL + 0.16, 0), LEISTE); b.f(S(MITTE, SOCKEL, -0.09), S(VORN, SOCKEL, -0.09), S(VORN, SOCKEL, 0), S(MITTE, SOCKEL, 0), LEISTE, 0.7);
    l.forEach(([, , uv, name], i) => { const o = felder[i]; bild(b, S, o, T - 0.02, uv, s < 0, 1.3); flach(s > 0 ? BREIT : -BREIT - T, s > 0 ? BREIT + T : -BREIT, o.u0, o.u1, B0 + 0.012, 0xffffff, 1.3); bild(b, S, { u0: o.u0 + 0.2, u1: Math.min(o.u1 - 0.2, o.u0 + 5), y0: 3.86, y1: 4.16 }, -0.02, BILD.schild[name], s < 0, 1.45);
      const m = Math.round((o.u1 - o.u0) / 1.15); for (let k = 0; k <= m; k++) { const u = o.u0 + ((o.u1 - o.u0) * k) / m; b.kiste(s > 0 ? BREIT : -BREIT - 0.06, s > 0 ? BREIT + 0.06 : -BREIT, u - 0.025, u + 0.025, B0, o.y1, STAHL, 0.95); } b.kiste(s > 0 ? BREIT : -BREIT - 0.06, s > 0 ? BREIT + 0.06 : -BREIT, o.u0, o.u1, 3.1, 3.16, STAHL, 0.95); b.kiste(s > 0 ? BREIT : -BREIT - 0.06, s > 0 ? BREIT + 0.06 : -BREIT, o.u0, o.u1, B0, B0 + 0.12, STAHL, 0.8); });
    for (const z of AUTOMATEN) { const y = B0 + 1.85; b.kiste(s > 0 ? BREIT - 0.55 : -BREIT, s > 0 ? BREIT : -BREIT + 0.55, z - 0.4, z + 0.4, B0, y, 0xb9bfc4); bild(b, S, { u0: z - 0.4, u1: z + 0.4, y0: B0 + 0.02, y1: y }, -0.56, BILD.automat, s < 0, 1.3); }
    for (const z of [-3.2, -7.9, -11.9]) { const x = s * (BREIT - 0.16); b.kiste(Math.min(x, s * BREIT), Math.max(x, s * BREIT), z - 0.34, z + 0.34, SOCKEL + 0.16, KOPF - 0.35, PUTZ, 1.03); b.kiste(Math.min(x - s * 0.06, s * BREIT), Math.max(x - s * 0.06, s * BREIT), z - 0.42, z + 0.42, KOPF - 0.35, KOPF, LEISTE); b.dreh(s * (BREIT - 0.3), z, [[0.05, 5.6], [0.19, 5.82], [0.19, 5.86]], STAHL, 8); b.dreh(s * (BREIT - 0.3), z, [[0, 5.85], [0.17, 5.85]], KERZE, 8, 1.6); } // Wandlampen, die nach oben leuchten
    for (const y0 of [6.7]) for (const z of [-5.55, -9.9]) { b.kiste(s > 0 ? BREIT - 0.04 : -BREIT, s > 0 ? BREIT : -BREIT + 0.04, z - 1.35, z + 1.35, y0, y0 + 3, LEISTE, 1.02); b.kiste(s > 0 ? BREIT - 0.05 : -BREIT, s > 0 ? BREIT : -BREIT + 0.05, z - 1.2, z + 1.2, y0 + 0.15, y0 + 2.85, PUTZ, 1.02); }
  }

  // Wand zum Durchgang mit der Anzeigetafel
  const M = hinten(MITTE), boegen = BOGEN.x.map((x): Feld => ({ u0: x - BOGEN.b, u1: x + BOGEN.b, y0: B0, y1: BOGEN.h })); wand(b, M, -BREIT, BREIT, B0, KOPF, boegen, WAND, BOGEN.h + 0.18); wand(b, hinten(MITTE - WAND), -BREIT, BREIT, B0, 5.35, boegen, 0, 9); b.kiste(-BREIT, BREIT, MITTE, MITTE + 0.1, BOGEN.h + 0.18, BOGEN.h + 0.34, LEISTE);
  b.kiste(-4.95, 4.95, MITTE, MITTE + 0.16, 5.5, 8.7, 0x15181c); bild(b, M, { u0: 5.15, u1: 7.95, y0: 5.75, y1: 5.93 }, -0.03, BILD.schild['Rauchen im ganzen Bahnhof verboten'], false, 1.3);
  schild(b, -4.9, MITTE - 0.25, 4.05, 3.2, 'Schließfächer', 0.3, BOGEN.h); schild(b, 0, MITTE - 0.25, 4.05, 3.2, '1', 0.3, BOGEN.h); schild(b, 4.9, MITTE - 0.25, 4.05, 3.2, '2 – 5', 0.3, BOGEN.h);
  for (const s of beide) { const x = s * 2.47; bild(b, M, { u0: x - 0.34, u1: x + 0.34, y0: 2.1, y1: 3.05 }, -0.03, s < 0 ? BILD.fahrplan : BILD.ankunft, false, 1.2); bild(b, M, { u0: s * 7.57 - 0.55, u1: s * 7.57 + 0.55, y0: 2.1, y1: 2.91 }, -0.03, BILD.stadtplan, false, 1.2); }

  // Decke: Kehle ringsum, Kassetten mit Lichtern
  const kehle = 1, n = 6, k = (i: number): P2 => { const a = (i / n) * (Math.PI / 2); return [kehle * (1 - Math.cos(a)), KOPF + kehle * Math.sin(a)]; }; for (let i = 0; i < n; i++) { const [d0, y0] = k(i), [d1, y1] = k(i + 1); for (const s of beide) b.f([s * (BREIT - d0), y0, MITTE + d0], [s * (BREIT - d0), y0, VORN], [s * (BREIT - d1), y1, VORN], [s * (BREIT - d1), y1, MITTE + d1], PUTZ); b.f([-BREIT + d0, y0, MITTE + d0], [BREIT - d0, y0, MITTE + d0], [BREIT - d1, y1, MITTE + d1], [-BREIT + d1, y1, MITTE + d1], PUTZ); }
  b.f([-BREIT, DECKE, MITTE], [BREIT, DECKE, MITTE], [BREIT, DECKE, VORN], [-BREIT, DECKE, VORN], PUTZ, 1.04); for (let i = 0; i <= 5; i++) { const x = -7.2 + i * 2.88; b.kiste(x - 0.16, x + 0.16, MITTE + 1, VORN, DECKE - 0.24, DECKE, PUTZ, 0.98); } for (let j = 0; j <= 3; j++) { const z = MITTE + 1.1 + j * 3.1; b.kiste(-7.2, 7.2, z - 0.16, z + 0.16, DECKE - 0.24, DECKE, PUTZ, 0.98); }
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) b.dreh(-5.76 + i * 2.88, MITTE + 2.65 + j * 3.1, [[0, DECKE - 0.03], [0.26, DECKE - 0.03], [0.33, DECKE - 0.08], [0.33, DECKE]], [KERZE, STAHL, STAHL], 10, 1.45);

  // Durchgang: niedrige Decke mit Lichtband, Schließfächer, Rückwand mit drei Türen zu Gleis 1
  const D = 5.35, H = hinten(HINTEN), aus = AUSGANG.x.map((x): Feld => ({ u0: x - AUSGANG.b, u1: x + AUSGANG.b, y0: STEIG, y1: AUSGANG.h })); b.f([-BREIT, D, HINTEN], [BREIT, D, HINTEN], [BREIT, D, MITTE - WAND], [-BREIT, D, MITTE - WAND], 0xd4d2cc, 1); for (const x of [-4.9, 0, 4.9]) b.kiste(x - 0.09, x + 0.09, HINTEN + 0.5, MITTE - WAND - 0.4, D - 0.05, D - 0.01, KERZE, 1.6);
  wand(b, H, -BREIT, BREIT, STEIG, D, aus, 0.3, 9, GRANIT2); for (const s of beide) wand(b, seite(s), HINTEN, MITTE - WAND, B0, D, [], 0, 9, GRANIT2);
  for (const x of AUSGANG.x) { schild(b, x, HINTEN + 0.12, AUSGANG.h + 0.1, 2.2, '1', 0.28); for (const e of beide) b.kiste(x + e * AUSGANG.b - 0.05, x + e * AUSGANG.b + 0.05, HINTEN - 0.2, HINTEN - 0.02, STEIG, AUSGANG.h, DUNKEL); }
  { const F = FAECHER, y = STEIG + 1.95; b.kiste(F.x0, BREIT, F.z0, F.z1, STEIG, y, STAHL, 0.95); bild(b, seite(1, F.x0), { u0: F.z0, u1: F.z1, y0: STEIG + 0.05, y1: y }, -0.012, BILD.faecher, false, 1.2); bild(b, seite(1, BREIT), { u0: F.z0, u1: F.z1, y0: y + 0.1, y1: y + 0.32 }, -0.012, BILD.schild['Schließfächer'], false, 1.3); bild(b, seite(-1), { u0: -17.9, u1: -16, y0: 2.75, y1: 4.15 }, -0.02, BILD.stadtplan, true, 1.2); }
  for (const s of beide) { const x = s * (BOGEN.b + 0.39), z0 = STUFEN.von + 0.1, z1 = STUFEN.bis - 0.1; for (const [z, y] of [[z0, B0], [(z0 + z1) / 2, (B0 + STEIG) / 2], [z1, STEIG]]) b.kiste(x - 0.025, x + 0.025, z - 0.025, z + 0.025, y, y + 0.95, STAHL); for (const h of [0.55, 0.95]) b.stein.stab([x, B0 + h, z0], [x, STEIG + h, z1], 0.03, STAHL); }

  // Auskunft: Theke mit Glasdach auf Stützen; Bänke, Abfall, Pflanzen
  { const A = AUSKUNFT, y = B0; b.kiste(A.x0, A.x1, A.z1 - 0.45, A.z1, y, y + 1.08, STAHL); for (let i = 0; i < 8; i++) b.kiste(A.x0 + 0.7, A.x1 - 0.06, A.z1, A.z1 + 0.015, y + 0.12 + i * 0.11, y + 0.17 + i * 0.11, 0x5e666d); b.kiste(A.x0 - 0.04, A.x1 + 0.04, A.z1 - 0.55, A.z1 + 0.06, y + 1.08, y + 1.13, 0x3a3f45); for (const x of [A.x0, A.x1 - 0.3]) b.kiste(x, x + 0.3, A.z0, A.z1 - 0.45, y, y + 1.08, STAHL, 0.92); b.kiste(A.x0 + 0.35, A.x1 - 0.35, A.z0, A.z0 + 0.12, y, y + 2.3, 0x8b9299); for (const x of [A.x0 + 0.05, A.x1 - 0.05]) for (const z of [A.z0 + 0.05, A.z1 - 0.1]) b.kiste(x - 0.03, x + 0.03, z - 0.03, z + 0.03, y + 1.08, y + 2.35, 0x6d757c); b.kiste(A.x0 - 0.1, A.x1 + 0.1, A.z0 - 0.1, A.z1 + 0.1, y + 2.35, y + 2.6, STAHL, 1.05); bild(b, vorn(A.z1 + 0.11), { u0: A.x0 + 0.1, u1: A.x1 - 0.1, y0: y + 2.4, y1: y + 2.55 }, 0, BILD.schild.Information, false, 1.4);
    for (let i = 0; i < 3; i++) { const x = A.x0 + 0.1 + i * 0.75; b.f([x, y + 2.75, A.z1 + 0.5], [x + 0.68, y + 2.75 + 0.1 * (2 - i), A.z1 + 0.5], [x + 0.68, y + 3.15, A.z0], [x, y + 3.15, A.z0], 0xb9cdd0, 1.05); } b.kiste(A.x1 - 0.95, A.x1 - 0.5, A.z1 - 0.35, A.z1 - 0.3, y + 1.13, y + 1.45, DUNKEL); for (let i = 0; i < 3; i++) b.kiste(A.x0 + 0.12 + i * 0.2, A.x0 + 0.28 + i * 0.2, A.z1 - 0.2, A.z1 - 0.08, y + 1.13, y + 1.36, [0xb8352f, 0xe8e6e0, 0x2f63a4][i]); }
  for (const [x, z] of BAENKE) { const y = B0; for (const s of beide) { b.kiste(x - BANK.x, x + BANK.x, Math.min(z + s * 0.08, z + s * 0.58), Math.max(z + s * 0.08, z + s * 0.58), y + 0.4, y + 0.46, HOLZ, 1.15); b.f([x - BANK.x, y + 0.46, z + s * 0.12], [x + BANK.x, y + 0.46, z + s * 0.12], [x + BANK.x, y + 0.86, z + s * 0.03], [x - BANK.x, y + 0.86, z + s * 0.03], HOLZ, 1.1); } for (const e of [-0.95, 0, 0.95]) { b.kiste(x + e - 0.03, x + e + 0.03, z - 0.5, z + 0.5, y + 0.34, y + 0.4, DUNKEL, 1.2); b.kiste(x + e - 0.03, x + e + 0.03, z - 0.05, z + 0.05, y, y + 0.84, DUNKEL, 1.2); b.kiste(x + e - 0.03, x + e + 0.03, z - 0.42, z + 0.42, y, y + 0.04, DUNKEL, 1.2); } }
  for (const s of beide) b.dreh(s * 1.85, -11.7, [[0.2, B0], [0.2, B0 + 0.86], [0.17, B0 + 0.92], [0.17, B0 + 0.9], [0, B0 + 0.88]], [STAHL, 0x4a5056, 0x4a5056, 0x17191b], 12);
  return b;
}

/** Schiebeflügel: außen dunkles Glas, innen hell, Rahmen ringsum. Ursprung unten in der Mitte. */
function fluegel(b: number, h: number, hell: boolean): THREE.BufferGeometry {
  const n = new Netz([0, 0]), r = 0.045; for (const s of [-1, 1]) n.kiste([s * (b - r), 0, 0], [1, 0], r, 0.03, h, DUNKEL, 1); for (const y of [0, h * 0.42, h - 0.09]) n.kiste([0, y, 0], [1, 0], b, 0.03, 0.09, DUNKEL, 1); n.viereck([[-b, 0, 0.008], [b, 0, 0.008], [b, h, 0.008], [-b, h, 0.008]], hell ? 0x8fa3ad : 0x31404a); n.viereck([[b, 0, -0.008], [-b, 0, -0.008], [-b, h, -0.008], [b, h, -0.008]], hell ? 0x31404a : 0x8fa3ad); const g = n.geo(); g.computeVertexNormals(); return g;
}
const schiebe = (xm: number, z: number, y: number, weg: number, geo: THREE.BufferGeometry, b: number) => ({ x: xm, z, fluegel: [-1, 1].map((s) => ({ geo, x: xm + s * b, y, z })), bewege: (m: THREE.Object3D, i: number, auf: number) => { m.position.x = xm + (i ? 1 : -1) * (b + auf * weg); } });
const einGeo = fluegel(EINGANG.auf / 2, EINGANG.h - BODEN + 0.05, false), ausGeo = fluegel(AUSGANG.b / 2, AUSGANG.h - STEIG + 0.05, true);
const raum: Raum = { model: 'Bonn-Hauptbahnhof', name: 'bonn-bahnhofshalle', boden, stoss, strahl, decke, baue: baueHalle, bilder: () => bilder(malen(), bodenbild()), tueren: [...EINGANG.x.map((x) => schiebe(x, EINGANG.z, BODEN, EINGANG.auf, einGeo, EINGANG.auf / 2)), ...AUSGANG.x.map((x) => schiebe(x, AUSGANG.z, STEIG, AUSGANG.b * 0.96, ausGeo, AUSGANG.b / 2))] };

/** Wege der Reisenden zwischen Eingang und Bahnsteig (Maß des Modells), an Bänken und Auskunft vorbei. */
const WEGE: readonly (readonly P2[])[] = [[[0, -0.4], [0.3, -4], [0.5, -9.5], [0, -13], [0, -18.9]], [[-3.19, -0.6], [-3.2, -3.6], [-5.9, -5.5], [-5.4, -10], [-5.1, -13], [-5.11, -18.9]], [[3.19, -0.6], [3.2, -3.8], [1.2, -6.6], [3.4, -9.8], [3.9, -13], [5.11, -18.9]]];
/** Wer in der Halle steht oder sitzt: x, z, Blick, Haltung. */
const PLAETZE: readonly (readonly [number, number, number, 'steht' | 'sitzt' | 'liest'])[] = [[-3.9, -5.99, 0, 'sitzt'], [-2.9, -6.81, Math.PI, 'sitzt'], [4.1, -5.99, 0, 'sitzt'], [5.9, -10.4, 0, 'steht'], [5.5, -8.6, Math.PI, 'steht'], [-1.3, -8.4, Math.PI, 'steht'], [1.9, -8.9, Math.PI, 'liest'], [7.1, -6, Math.PI / 2, 'steht'], [-7, -2.75, -Math.PI / 2, 'steht'], [-7.2, -8.4, -Math.PI / 2, 'liest']];
const NAH = 38, WEIT = 55, GEHT = 1.3;

/** Lage der Gleise 1 bis 5 quer zur Bahnsteighalle (`inHalle`). */
const GLEISE = [0, -4.5, -14.9, -24.3, -29];
/** Quelle der Abfahrten: die Züge des Spiels ab Hauptbahnhof (`bahnen.ts`). */
export type Abfahrten = () => Zeile[];
export const zeilen = (b: Pick<BonnBahn, 'abfahrten'> | null): Zeile[] => (b?.abfahrten('Hauptbahnhof') ?? []).slice(0, 18).map((q) => { const v = inHalle(q.x, q.z)[1]; let g = 0; GLEISE.forEach((w, i) => { if (Math.abs(w - v) < Math.abs(GLEISE[g] - v)) g = i; }); return { linie: q.linie.replace(/^([A-Z]+)(\d)/, '$1 $2'), nach: q.nach, ueber: q.ueber, gleis: g + 1, t: q.t }; });
export class Bahnhofshalle extends Innenraum {
  /** Uhrzeit (0 bis 24) für die Tafel. */ stunde = 12; readonly tafel = new Tafel(); private takt = 0; private leute: Human[] = []; private laeufer: { h: Human; weg: readonly P2[]; i: number; warte: number }[] = []; private menschen = new THREE.Group(); private tafelMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, map: this.tafel.textur });
  constructor(scene: THREE.Object3D, sonst: Unten | null, private abfahrten: Abfahrten = () => [], private rnd: () => number = Math.random) { super(scene, raum, sonst); this.gruppe.add(this.menschen); }
  get besucher() { return this.leute.length + this.laeufer.length; }
  protected override baue() { super.baue(); const n = new Netz([0, 0]), z = MITTE + 0.17; n.viereck([[-4.85, 5.58, z], [4.85, 5.58, z], [4.85, 8.61, z], [-4.85, 8.61, z]], 0xffffff, 1.25, [0, 0, 1, 1]); this.netz!.add(new THREE.Mesh(n.geo(), this.tafelMat)); this.takt = 0; }
  protected override weg() { super.weg(); this.leere(); }
  private leere() { this.menschen.clear(); this.leute.length = this.laeufer.length = 0; }
  protected override lebe(dt: number, d: number) {
    if ((this.takt -= dt) <= 0 && this.netz!.visible) { this.takt = 2; this.tafel.zeige(this.abfahrten(), this.stunde); }
    if (d > WEIT && !this.in) { if (this.besucher) this.leere(); return; } const da = this.in || d < NAH; if (!this.besucher) { if (da) this.fuelle(); return; }
    this.menschen.visible = this.netz!.visible; if (!this.menschen.visible) return; for (const h of this.leute) h.animate(0, dt);
    for (const l of this.laeufer) { const p = l.h.group.position; if ((l.warte -= dt) > 0) { l.h.group.visible = false; continue; } l.h.group.visible = true; const [x, z] = l.weg[l.i], dx = x - p.x, dz = z - p.z, r = Math.hypot(dx, dz), s = Math.min(r, GEHT * dt); if (r > 1e-3) { p.x += (dx / r) * s; p.z += (dz / r) * s; const w = Math.atan2(dx, dz), q = l.h.group.rotation; q.y += Math.atan2(Math.sin(w - q.y), Math.cos(w - q.y)) * (1 - Math.exp(-dt * 7)); }
      p.y = boden(p.x, p.z) ?? p.y; l.h.animate(GEHT, dt); if (r - s > 0.05) continue; if (++l.i >= l.weg.length) this.neu(l); }
  }
  /** Läuft als Nächstes einen anderen Weg, von der Stadt zum Zug oder zurück. */
  private neu(l: { h: Human; weg: readonly P2[]; i: number; warte: number }) { const w = WEGE[Math.floor(this.rnd() * WEGE.length)]; l.weg = this.rnd() < 0.5 ? w : [...w].reverse(); l.i = 1; l.warte = 1 + this.rnd() * 9; const [x, z] = l.weg[0], [a, b] = l.weg[1]; l.h.group.position.set(x, boden(x, z) ?? BODEN, z); l.h.group.rotation.y = Math.atan2(a - x, b - z); }
  private fuelle() {
    const nacht = this.stunde < 5 || this.stunde > 23, anteil = nacht ? 0.25 : 0.85; for (const [x, z, ry, art] of PLAETZE) { const dienst = z === -10.4; if (!dienst && this.rnd() > anteil) continue; const h = createHuman({ ...strollLook(), ...(art === 'sitzt' || dienst ? { bag: 0 } : {}) }); h.group.position.set(x, BODEN, z); h.group.rotation.y = ry; if (art === 'sitzt') h.sit(1); if (art === 'liest') h.phone(true, 'read'); h.animate(0, 0.05); this.menschen.add(h.group); this.leute.push(h); }
    for (let i = 0; i < (nacht ? 1 : 5); i++) { const l = { h: createHuman(strollLook()), weg: WEGE[0], i: 1, warte: 0 }; this.neu(l); l.warte = i * 2.5; l.h.group.visible = false; this.menschen.add(l.h.group); this.laeufer.push(l); }
  }
}
/** Zum Vorbereiten der Shader. */
export const hallenMuster = () => muster(raum);
