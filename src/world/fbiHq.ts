import type { ChunkData } from './city';
import { DOOR_GLASS, OFFICE_Y } from './dims';
import { special } from './specials';

/** Gehwegniveau (wie SIDEWALK_H in city.ts, hier dupliziert wegen Importzyklus). */
const SIDEWALK_H = 0.25;

/**
 * FBI-Hauptquartier: ein ganzer Block (48 m). Nach Süden (+z, zur Straße) liegt der eingezäunte Vorplatz mit offenem Tor in der Mitte, Pförtnerhaus
 * neben dem Tor und Stellplätzen für die schwarzen SUVs links und rechts; die Mittelachse vom Tor bis zum Eingang bleibt frei. Podium und Turm
 * stehen im Norden, der Eingang mit Vordach und Schild liegt in der Mitte der Südfront. Schilder lesen sich von der Straße aus
 * (Südfront `ry: 0`, Ost `π/2`, West `−π/2`, wie bei der Polizeiwache).
 */
export const FBI = { podiumW: 44, podiumD: 16, podiumH: 12, towerW: 28, towerD: 14, towerH: 54, fence: 22.5, gate: 6.4 } as const;

/**
 * Vorplatz für die Ausfahrt der Einsatzwagen (Mitte des Blocks `cx, cz`): die ersten Stellplätze links und rechts (Nase zum Gebäude), der Weg
 * über die freie Mittelachse zum Tor und die Fahrbahn südlich des Blocks (Mitte, 31 m südlich der Blockmitte).
 */
export function fbiForecourt(cx: number, cz: number) {
  const frontZ = cz - 12 + FBI.podiumD / 2, z0 = frontZ + 7, gz = cz + 24 - 1.4;
  const bays = [-1, 1].map((sx) => ({ x: cx + sx * 5.2, z: z0 + 3.3, heading: Math.PI, sx }));
  return { bays, aisleZ: z0 + 8.5, gate: { x: cx, z: gz + 1 }, roadZ: cz + 31 };
}

export function addFbiHq(data: ChunkData, cx: number, cz: number) {
  const H = SIDEWALK_H, G = 0x1d2128, GLASS = 0x2c3947;
  const pz = cz - 12; // Mitte des Podiums
  const P = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => data.props.push({ x, y, z, w, h, d, color });
  const TR = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => data.trims.push({ x, z, w, d, y, h, color });
  const C = (x: number, z: number, r: number, h: number) => data.colliders.push({ x, z, r, h });

  data.stations = data.stations ?? [];
  data.stations.push({ x: cx, z: cz + 20, big: true, kind: 'fbi' }); // Karte und Navi: Punkt vor dem Tor
  data.shops.push({ x: cx, z: cz - 3.0, nx: 0, nz: 1, kind: 'fbi' }); // begehbarer Haupteingang

  // Baukörper: Podium und Turm
  special(data, { model: 'FBI-Podium', x: cx, y: H, z: pz, ry: 0, color: 0x4b5560 }, () => {
  data.buildings.push({ x: cx, z: pz, w: FBI.podiumW, d: FBI.podiumD, h: FBI.podiumH, y: OFFICE_Y, color: 0x4b5560 });
  });
  special(data, { model: 'FBI-Turm', x: cx, y: H, z: pz + 0.5, ry: 0, color: GLASS }, () => {
  data.buildings.push({ x: cx, z: pz + 0.5, w: FBI.towerW, d: FBI.towerD, h: FBI.towerH + FBI.podiumH, y: OFFICE_Y, color: GLASS }); // ohne `row`: sonst stellt `furnishYards` Feuertreppe und Paletten an die Front; Mitte so gewählt, dass der Fassadenshader Glas statt Klinker wählt (houseSeed)
  TR(cx, H, pz, FBI.podiumW + 0.3, 0.8, FBI.podiumD + 0.3, G);
  TR(cx, H + FBI.podiumH - 0.5, pz, FBI.podiumW + 0.5, 0.5, FBI.podiumD + 0.5, G);
  TR(cx, H + FBI.podiumH + FBI.towerH - 0.5, pz + 0.5, FBI.towerW + 0.5, 0.5, FBI.towerD + 0.5, G);
  });
  const top = H + FBI.podiumH + FBI.towerH;
  TR(cx + 6, top, pz + 0.5, 0.7, 22, 0.7, 0x3a414b); // Funkmast
  data.glows.push({ x: cx + 6, y: top + 22.2, z: pz + 0.5, w: 0.5, h: 0.5, d: 0.5, color: 0xff3020 });
  for (const sx of [-1, 1]) TR(cx + sx * 8, top, pz + 0.5, 3, 2, 3, 0x3a414b); // Lüfterkästen

  // Schilder: von der Straße aus lesbar (Süd), und an den Seitenflächen (Ost/West)
  const frontZ = pz + FBI.podiumD / 2, towerFrontZ = pz + 0.5 + FBI.towerD / 2;
  data.labels.push({ x: cx, y: H + FBI.podiumH + 14, z: towerFrontZ + 0.06, ry: 0, w: 12, h: 3.2, text: 'FBI', style: 'poster' });
  data.labels.push({ x: cx, y: H + FBI.podiumH - 1.8, z: frontZ + 0.06, ry: 0, w: 16, h: 1.2, text: 'FBI HAUPTQUARTIER', style: 'poster' });
  data.labels.push({ x: cx + FBI.towerW / 2 + 0.06, y: H + FBI.podiumH + 16, z: pz + 0.5, ry: Math.PI / 2, w: 8, h: 2.4, text: 'FBI', style: 'poster' });
  data.labels.push({ x: cx - FBI.towerW / 2 - 0.06, y: H + FBI.podiumH + 16, z: pz + 0.5, ry: -Math.PI / 2, w: 8, h: 2.4, text: 'FBI', style: 'poster' });

  // Eingang in der Mitte der Südfront: Tür, Rahmen, Vordach, Stufe, Leuchten
  TR(cx, H, frontZ + 0.08, 3.0, 3.1, 0.14, 0xdfe6ee);
  for (const sx of [-1, 1]) P(cx + sx * 0.6, H + 0.12, frontZ + 0.2, 1.1, 2.5, 0.05, DOOR_GLASS);
  P(cx, H + 0.12, frontZ + 0.21, 0.07, 2.5, 0.06, 0xdfe6ee);
  TR(cx, H + 3.2, frontZ + 1.3, 5.2, 0.3, 2.6, G); // Vordach
  for (const sx of [-1, 1]) { TR(cx + sx * 2.4, H, frontZ + 2.2, 0.3, 3.2, 0.3, G); C(cx + sx * 2.4, frontZ + 2.2, 0.3, 3.2); }
  TR(cx, H, frontZ + 1.3, 3.6, 0.15, 2.0, 0xb9bec4); // Stufe
  data.glows.push({ x: cx, y: H + 3.12, z: frontZ + 1.3, w: 3.6, h: 0.08, d: 0.3, color: 0xfff0d0 });
  for (const sx of [-1, 1]) data.glows.push({ x: cx + sx * 3.2, y: H + 2.4, z: frontZ + 0.17, w: 0.2, h: 0.5, d: 0.1, color: 0xfff0d0 });

  // Zaun um den Vorplatz: Nord an der Podiumfront, offen in der Mitte der Südseite (Tor)
  const f = FBI.fence, gz = cz + 24 - 1.4, gap = FBI.gate;
  const post = (x: number, z: number) => { P(x, H, z, 0.14, 1.8, 0.14, 0x24282e); C(x, z, 0.28, 1.8); };
  const run = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2.4));
    P((x0 + x1) / 2, H + 1.0, (z0 + z1) / 2, Math.abs(x1 - x0) || 0.06, 0.08, Math.abs(z1 - z0) || 0.06, 0x24282e);
    P((x0 + x1) / 2, H + 0.3, (z0 + z1) / 2, Math.abs(x1 - x0) || 0.05, 0.06, Math.abs(z1 - z0) || 0.05, 0x24282e);
    for (let k = 0; k <= n; k++) post(x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n);
  };
  run(cx - f, frontZ + 0.6, cx - f, gz); run(cx + f, frontZ + 0.6, cx + f, gz); // Seiten
  run(cx - f, gz, cx - gap / 2, gz); run(cx + gap / 2, gz, cx + f, gz); // Südzaun mit Tor
  for (const sx of [-1, 1]) { P(cx + sx * (gap / 2 + 0.2), H, gz, 0.5, 2.6, 0.5, 0x3a414b); C(cx + sx * (gap / 2 + 0.2), gz, 0.4, 2.6); } // Torpfeiler
  data.labels.push({ x: cx - gap / 2 - 0.2, y: H + 2.2, z: gz + 0.3, ry: 0, w: 1.0, h: 0.5, text: 'FBI', style: 'poster' });
  data.labels.push({ x: cx + gap / 2 + 0.2, y: H + 2.2, z: gz + 0.3, ry: 0, w: 1.0, h: 0.5, text: 'FBI', style: 'poster' });

  // Pförtnerhaus rechts vom Tor (innen), Blick auf die Einfahrt
  const bx = cx + gap / 2 + 3.2, bz = gz - 2.4;
  P(bx, H, bz, 3.2, 2.8, 2.6, 0x59636f); C(bx - 0.8, bz, 1.0, 2.8); C(bx + 0.8, bz, 1.0, 2.8);
  TR(bx, H + 2.8, bz, 3.8, 0.2, 3.2, G);
  P(bx - 1.62, H + 1.0, bz, 0.05, 1.3, 1.8, 0x3d5b78); // Fenster zur Einfahrt (Westseite)

  // Stellplätze links und rechts der freien Mittelachse (Nase zum Gebäude), Asphalt und weiße Linien
  const bayLen = 5.6, bayW = 2.9, z0 = frontZ + 7;
  P(cx, H, (frontZ + 0.8 + gz - 0.6) / 2, 2 * f - 1, 0.04, gz - frontZ - 1.4, 0x34373c);
  for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) {
    const x = cx + sx * (5.2 + k * bayW);
    if (Math.abs(x - cx) > f - 1.5) continue;
    P(x - sx * bayW / 2, H + 0.04, z0 + bayLen / 2, 0.1, 0.01, bayLen, 0xe8e8e0);
    P(x, H + 0.04, z0 + bayLen, bayW, 0.01, 0.1, 0xe8e8e0);
    P(x, H + 0.04, z0 + 0.8, 1.2, 0.01, 0.14, 0xf2c200); // gelbe Markierung vorn
  }
  // Fahnenmasten außen neben den Stellplätzen: näher an der Mitte verdecken die Flaggen das Schild (16 m breit)
  const mast = 15;
  for (const sx of [-1, 1]) { P(cx + sx * mast, H, frontZ + 5.5, 0.12, 8, 0.12, 0xc8ccd0); P(cx + sx * mast + sx * 0.7, H + 7.1, frontZ + 5.5, 1.3, 0.8, 0.04, sx > 0 ? 0x1b3d7a : 0xb22234); C(cx + sx * mast, frontZ + 5.5, 0.25, 8); }
  // Gehweg vom Tor zum Eingang
  P(cx, H + 0.03, (frontZ + 1 + gz) / 2, 3.6, 0.02, gz - frontZ - 1, 0x9ca0a5);
}
