/**
 * Alltag in Bonn nach Uhrzeit und Ort, reiner Plan ohne Szene (Aufbau in `alltag.ts`): Wochenmarkt vor dem Alten Rathaus, Biergärten, Hofgartenwiese, Schultore.
 * Lage und Zeiten: OpenStreetMap (`amenity=marketplace`, `amenity=biergarten`, `opening_hours`), Wochenmarkt dazu Stadt Bonn (April 2026) und Luftbild; siehe `docs/BONN-VORLAGEN.md`.
 * Die Zeiten gelten von Montag bis Freitag, Abweichungen am Wochenende stehen in `woche` (`world/wochentag.ts`). Vor Schulen und Kitas stehen nur Erwachsene (Eltern, Lehrkräfte).
 */
type P2 = readonly [number, number];
/** Ein aufgestelltes Modell. `von`/`bis`: Uhrzeit, zu der es aufgebaut und abgebaut wird (ohne = steht immer); `tisch`: Nummer der Tischgruppe, deren Gäste über leer oder gedeckt entscheiden; `gruppe`: steht nur, solange jemand aus dieser Gruppe da ist. */
export interface Ding { m: string; x: number; z: number; ry: number; farbe?: number; von?: number; bis?: number; tisch?: number; gruppe?: number; /** Dreht sich um eine Achse in Höhe `hoch` (Riesenrad); mit `r` hängt das Teil aufrecht am Rand, `w` = Winkel. */ dreht?: { hoch: number; r: number; w: number }; /** Hindernisse: Versatz x, z (im Modell), Halbmesser, Höhe */ hart: readonly (readonly [number, number, number, number])[] }
/** Ein Platz für einen Menschen. `u`: Er ist besetzt, wenn der Andrang größer ist. `weg`: Richtung, in die jemand den Platz verlässt. */
export interface Platz { x: number; z: number; ry: number; art: 'bank' | 'boden' | 'steht'; u: number; gruppe: number; weg: P2; /** Schlendert zwischen diesen Stellen (Ständen) umher; `mitte` ist die Gasse. */ runde?: readonly { x: number; z: number; ry: number }[]; mitte?: number }
export interface Stand { x: number; z: number; back: 1 | -1; /** Hütte auf dem Weihnachtsmarkt */ winter?: true; /** Verkaufswagen: Händler steht drinnen */ drin?: { ab: number; hoch: number }; von: number; bis: number }
export interface Ort { name: string; /** Je Wochentag (Montag zuerst) Stunden, um die früher Schluss ist, oder `null` = zu */ woche?: readonly (number | null)[]; x: number; z: number; /** Halbmesser (m) */ r: number; dinge: Ding[]; plaetze: Platz[]; staende: Stand[]; /** Glühbirnen an der Lichterkette (x, Höhe, z) */ birnen: [number, number, number][]; /** Lichtflecken am Boden (ohne: unter jeder vierten Birne) */ flecken?: [number, number][]; /** Birnen leuchten auch am Tag, solange geöffnet ist. */ immerhell?: true; /** Geöffnet von, bis (Stunden, über 24 = nach Mitternacht) */ von: number; bis: number; andrang(stunde: number, regen: number): number }
/** Prüft beim Aufbau, ob an einer Stelle Platz ist (Halbmesser r). */
export type Frei = (x: number, z: number, r: number) => boolean;

export const offen = (h: number, von: number, bis: number) => (h >= von && h < bis) || h + 24 < bis;
const h01 = (a: number, b: number, k = 0) => { const h = Math.sin(a * 12.9898 + b * 78.233 + k * 37.719) * 43758.5453; return h - Math.floor(h); };
/** Stützstellen [Stunde, Wert], dazwischen gerade. */
export function kurve(p: readonly P2[], h: number): number { if (h <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (h <= p[i][0]) { const [a, u] = p[i - 1], [b, v] = p[i]; return u + ((v - u) * (h - a)) / (b - a); } return p[p.length - 1][1]; }
export function drin(ring: readonly P2[], x: number, z: number): boolean { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, az] = ring[i], [bx, bz] = ring[j]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c; } return c; }
export function rand(ring: readonly P2[], x: number, z: number): number { let d = Infinity; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, az] = ring[j], [bx, bz] = ring[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; }

// ---------------------------------------------------------------- Wochenmarkt
/** Stände je Reihe: z der Reihe am linken Ende, Seite des Händlers, x von … bis; die Reihen fallen mit der Nordkante des Platzes leicht ab. */
const REIHEN: readonly [z: number, back: 1 | -1, x0: number, x1: number][] = [[-445.6, -1, -9982, -9934], [-439.4, 1, -9982, -9934], [-434.4, -1, -9962, -9934], [-428.2, 1, -9962, -9934]];
const ABSTAND = 6.8, MARKT = { x: -9956, z: -437, von: 8, bis: 18 };
const WAGEN = ['AL-wagen-kaese', 'AL-wagen-fleisch', 'AL-wagen-fisch'], WAREN = ['Stand-Obst', 'Stand-Gemuese', 'Stand-Blumen', 'Stand-Brot', 'Stand-Gemuese', 'Stand-Obst'];
const PLANEN = [0x9c2a26, 0x2a6496, 0xc9a227, 0x35803f, 0xe4ddcb, 0x2d7537];
export function markt(frei: Frei): Ort {
  const dinge: Ding[] = [], staende: Stand[] = [], plaetze: Platz[] = []; let nr = 0;
  const gassen = [0, 1].map(() => [] as { x: number; z: number; ry: number }[]);
  REIHEN.forEach(([z0, back, x0, x1], reihe) => {
    for (let x = x0; x <= x1 + 0.1; x += ABSTAND) {
      const z = z0 + (x + 9982) * 0.035, k = nr++, wagen = (k * 5 + 2) % 7 === 0; if (!frei(x, z, 2.1) || !frei(x - 1.6, z, 1.3) || !frei(x + 1.6, z, 1.3)) continue;
      const u = h01(x, z), von = MARKT.von - 1 + u * 0.8, bis = MARKT.bis + 0.1 + h01(x, z, 1) * 0.8, ry = back < 0 ? 0 : Math.PI, zeit = { von, bis };
      if (wagen) dinge.push({ m: WAGEN[k % 3], x, z, ry, ...zeit, hart: [-2, -1, 0, 1, 2].map((q) => [q, 0, 1.05, 2.7] as const) });
      else {
        const m = WAREN[k % WAREN.length]; dinge.push({ m, x, z, ry, ...zeit, hart: [-1.2, 0, 1.2].map((q) => [q, 0, 0.9, 2.4] as const) });
        dinge.push({ m: k % 3 ? 'Stand-Dach-Pult' : 'Stand-Dach', x, z, ry, farbe: PLANEN[k % PLANEN.length], ...zeit, hart: [] });
        if (k % 2) { const sx = x + 1.5, sz = z + back * 2.4; if (frei(sx, sz, 0.5)) dinge.push({ m: k % 4 === 1 ? 'Steigen-1' : 'Steigen-2', x: sx, z: sz, ry: k, ...zeit, hart: [[0, 0, 0.45, 0.9]] }); }
      }
      staende.push({ x, z, back, ...zeit, ...(wagen ? { drin: { ab: -0.25, hoch: 0.59 } } : {}) });
      for (const dx of [-0.9, 0.2]) gassen[reihe >> 1].push({ x: x + dx, z: z - back * 1.75, ry: back < 0 ? Math.PI : 0 });
    }
  });
  gassen.forEach((g, i) => { if (g.length < 4) return; for (let k = 0; k < (i ? 4 : 7); k++) { const s = g[(k * 5 + 1) % g.length]; plaetze.push({ ...s, art: 'steht', u: 0.05 + (k * 0.9) / 8, gruppe: k, weg: [k % 2 ? 1 : -1, 0], runde: g, mitte: (REIHEN[i * 2][0] + REIHEN[i * 2 + 1][0]) / 2 }); } });
  const { von, bis } = MARKT; return { name: 'Wochenmarkt', woche: [0, 0, 0, 0, 0, 1, null], x: MARKT.x, z: MARKT.z, r: 34, dinge, staende, plaetze, birnen: [], von, bis, andrang: (h, regen) => (offen(h, von, bis) ? kurve([[8, 0.35], [10, 1], [13, 1], [15, 0.7], [18, 0.4]], h) * (1 - 0.5 * regen) : 0) };
}

// ---------------------------------------------------------------- Biergärten
/** Umrisse aus OpenStreetMap; `zeit` nach `opening_hours` (Mo–Fr), ohne Angabe dort 12–22 Uhr. */
export const GAERTEN: readonly { name: string; zeit: P2; creme?: true; ring: readonly P2[] }[] = [
  { name: 'Alter Zoll', zeit: [11, 23], ring: [[-9504.9, -303.4], [-9495.6, -305], [-9490.4, -305.8], [-9475.9, -255], [-9480.6, -253.7], [-9491.8, -261.6], [-9500.9, -291.6]] },
  { name: 'Bastei', zeit: [12, 22], ring: [[-5154.3, 4730.5], [-5158.7, 4715.4], [-5151.6, 4713.4], [-5147.2, 4728.5]] },
  { name: 'Bahnhof Kottenforst', zeit: [11, 18], ring: [[-15772.9, 7542.4], [-15778.1, 7526.3], [-15764.1, 7523], [-15758.6, 7521.7], [-15755.3, 7538], [-15754.9, 7541.6], [-15759.8, 7542.4], [-15760.4, 7539.8]] },
  { name: 'Beuel Süd', zeit: [12, 22], creme: true, ring: [[-5918.5, 1964.6], [-5908, 1957.6], [-5899.4, 1969.5], [-5910.4, 1976.8]] },
  { name: 'Rheinstrand', zeit: [17, 24], creme: true, ring: [[-6156.4, 1842.7], [-6152.9, 1844.5], [-6128.4, 1850.4], [-6124.7, 1848.2], [-6127, 1843], [-6123.2, 1840.5], [-6100.5, 1869.8], [-6126.2, 1895.8], [-6168.6, 1861.3]] },
  { name: 'Villip', zeit: [12, 22], ring: [[-11486.7, 9492.1], [-11492, 9499], [-11477.6, 9511.2], [-11488.2, 9522.3], [-11510.3, 9506.6], [-11494, 9486.5]] },
  { name: 'Rosental', zeit: [12, 22], ring: [[-9727.9, -1254.4], [-9729.8, -1230.2], [-9705.2, -1228], [-9699.4, -1229.8], [-9697.4, -1235.3], [-9702.3, -1261.2], [-9721.9, -1259.8], [-9721.9, -1254.8]] },
  { name: 'Drachenfels', zeit: [12, 22], ring: [[-2480.9, 7618], [-2491.3, 7615.6], [-2490, 7627.5], [-2489.6, 7633.1], [-2492.6, 7645.9], [-2495.3, 7652.2], [-2482.4, 7651.9], [-2481.5, 7626.9], [-2478.9, 7621]] },
  { name: 'Rüngsdorf', zeit: [15, 22], creme: true, ring: [[-4820.6, 5556.8], [-4843.7, 5537.6], [-4838.9, 5534.1], [-4842.4, 5530.2], [-4820.6, 5514], [-4800.2, 5542.2]] },
  { name: 'Niederdollendorf', zeit: [17, 22], ring: [[-4596.3, 4422], [-4580.1, 4414.6], [-4578.1, 4418.9], [-4575, 4417.9], [-4573.7, 4422.6], [-4578.8, 4424.6], [-4576.4, 4431.5], [-4593.1, 4437.5], [-4597.2, 4427.3]] },
  { name: 'Beueler Ufer', zeit: [12, 22], ring: [[-8394.5, 632.6], [-8402.3, 643.8], [-8405.6, 651.9], [-8406.1, 658.5], [-8404.9, 664.9], [-8402.4, 671.1], [-8398.5, 676.1], [-8390.8, 681.5], [-8371.8, 645.4]] },
  { name: 'Mehlem', zeit: [11, 22], ring: [[-3137.7, 8773.4], [-3132.4, 8771.1], [-3135.8, 8763.4], [-3127, 8759.6], [-3114.6, 8787.9], [-3128.7, 8794]] },
  { name: 'Endenich', zeit: [17.5, 23], ring: [[-11919.4, 496], [-11932.2, 487.4], [-11924.7, 476.4], [-11917.6, 471.9], [-11912.5, 472.4], [-11901.8, 479.8], [-11891.8, 486.6], [-11887.3, 489.9], [-11889.7, 494.2], [-11909.2, 481]] },
];
/** Besuch im Biergarten: nachmittags ruhig, abends voll; bei Regen gehen fast alle. */
const besuch = (von: number, bis: number) => (h: number, regen: number) => (offen(h, von, bis) ? kurve([[von, 0.15], [von + 1, 0.4], [Math.max(von + 1.1, 17), 0.55], [Math.max(von + 1.5, 19), 0.95], [bis - 1.5, 0.9], [bis, 0.2]], h < von ? h + 24 : h) * (regen > 0.3 ? 0.06 : 1) : 0);
/** Außengastronomie am Theaterplatz in Bad Godesberg: Flächen aus dem Lageplan der Stadt (Mai 2024). Die Öffnungszeiten stehen dort nicht, 10 bis 22 Uhr ist angenommen. */
export const THEATERPLATZ = { x: -6397.8, z: 5415.9, zeit: [10, 22] as P2, flaechen: [
  [[-6402.1, 5395.6], [-6395.3, 5389.1], [-6392.4, 5392.3], [-6399.2, 5398.8]],
  [[-6374.7, 5399.6], [-6365.6, 5409.9], [-6371.1, 5413.5], [-6379.4, 5404.5]],
  [[-6380.6, 5422.2], [-6377.6, 5425.2], [-6380.5, 5427.7], [-6383.3, 5425]],
  [[-6420.7, 5441.7], [-6416.2, 5438.3], [-6410.7, 5438], [-6409.8, 5441.2], [-6412.4, 5441.9], [-6417.3, 5446]],
  [[-6406.8, 5436.5], [-6402.1, 5436.1], [-6399.8, 5439.3], [-6399.9, 5443.9], [-6401.7, 5444.7], [-6404.3, 5442], [-6407.4, 5440.2]],
  [[-6368.2, 5367.8], [-6366.4, 5370.3], [-6372.5, 5375.4], [-6374.5, 5373.2]],
] as readonly (readonly P2[])[] };
const TISCHE = 22, LAENGS = 3.3, QUER = 2.75;
/** Sechs Plätze an einer Garnitur (Bänke bei z = ±0,62, Blick zum Tisch). */
function sitze(x: number, z: number, w: number, tisch: number): Platz[] {
  const c = Math.cos(w), s = Math.sin(w), out: Platz[] = [], voll = h01(x, z, 5);
  for (const e of [-1, 1]) for (const q of [-0.68, 0, 0.68]) { const lx = q, lz = e * 0.66; out.push({ x: x + lx * c + lz * s, z: z - lx * s + lz * c, ry: w + (e > 0 ? Math.PI : 0), art: 'bank', gruppe: tisch, u: 0.12 + 0.7 * voll + 0.3 * h01(x + q * 9, z + e * 7), weg: [q < 0 ? -c : c, q < 0 ? s : -s] }); }
  return out;
}
type Garten = (typeof GAERTEN)[number] & { bedient?: true };
const tischzahl = (o: Ort) => o.dinge.filter((d) => d.m === 'AL-garnitur').length;
/** Auf schmalen Terrassen (Bastei) passt das Raster aus der Mitte kaum: Dann zählt die Verschiebung mit den meisten Tischen. */
export function biergarten(g: Garten, frei: Frei): Ort {
  let best = gartenRaster(g, frei, 0, 0); if (g.bedient || tischzahl(best) > 3) return best;
  for (const a of [0, 0.25, 0.5, 0.75]) for (const b of [0, 0.25, 0.5, 0.75]) { const o = gartenRaster(g, frei, a * LAENGS, b * QUER); if (o.dinge.some((d) => d.m === 'AL-ausschank') && tischzahl(o) > tischzahl(best)) best = o; } return best;
}
function gartenRaster({ name, zeit: [von, bis], ring, creme, bedient }: Garten, frei: Frei, va: number, vb: number): Ort {
  let lang = 0, w = 0, mx = 0, mz = 0; ring.forEach(([x, z], i) => { const [bx, bz] = ring[(i + 1) % ring.length], l = Math.hypot(bx - x, bz - z); mx += x / ring.length; mz += z / ring.length; if (l > lang) { lang = l; w = -Math.atan2(bz - z, bx - x); } });
  const c = Math.cos(w), s = Math.sin(w), an = (a: number, b: number): P2 => [mx + (a + va) * c + (b + vb) * s, mz - (a + va) * s + (b + vb) * c], r = Math.max(...ring.map(([x, z]) => Math.hypot(x - mx, z - mz))), geht = (x: number, z: number, luft: number) => drin(ring, x, z) && rand(ring, x, z) > luft && frei(x, z, luft);
  const dinge: Ding[] = [], plaetze: Platz[] = [], birnen: Ort['birnen'] = []; let tische = 0, schank = bedient ?? false; const na = Math.ceil(r / LAENGS), nb = Math.ceil(r / QUER), reihen = new Map<number, number[]>();
  const zellen: [number, number][] = []; for (let j = -nb; j <= nb; j++) for (let i = -na; i <= na; i++) zellen.push([i, j]); zellen.sort((p, q) => Math.hypot(p[0] * LAENGS, p[1] * QUER) - Math.hypot(q[0] * LAENGS, q[1] * QUER));
  for (let k = zellen.length - 1; k >= 0 && !schank; k--) { // Ausschank am Rand, Theke zur Mitte
    const [x, z] = an(zellen[k][0] * LAENGS, zellen[k][1] * QUER); if (!geht(x, z, 1.9)) continue; const ry = Math.round((Math.atan2(mx - x, mz - z) - w) / (Math.PI / 2)) * (Math.PI / 2) + w; schank = true; zellen.splice(k, 1);
    dinge.push({ m: 'AL-ausschank', x, z, ry, hart: [-1.1, 0, 1.1].map((q) => [q, 0, 1.15, 3] as const) }); const v: P2 = [Math.sin(ry), Math.cos(ry)];
    plaetze.push({ x: x - v[0] * 0.1, z: z - v[1] * 0.1, ry, art: 'steht', u: 0, gruppe: -1, weg: v }); // Wirt
    for (const q of [-0.5, 0.5]) plaetze.push({ x: x + v[0] * 1.9 + v[1] * q, z: z + v[1] * 1.9 - v[0] * q, ry: ry + Math.PI, art: 'steht', u: q < 0 ? 0.35 : 0.7, gruppe: -1, weg: v });
    for (let i = zellen.length - 1; i >= 0; i--) { const [a, b] = an(zellen[i][0] * LAENGS, zellen[i][1] * QUER); if (Math.hypot(a - x - v[0] * 1.4, b - z - v[1] * 1.4) < 3.4) zellen.splice(i, 1); }
  }
  for (const [i, j] of zellen) {
    if (tische >= TISCHE) break; const [x, z] = an(i * LAENGS, j * QUER); if (!geht(x, z, 1.25)) continue; const t = tische++;
    const hart = [-0.75, 0, 0.75].map((q) => [q, 0, 0.72, 0.78] as const); for (const m of ['AL-garnitur', 'AL-gedeckt']) dinge.push({ m, x, z, ry: w, tisch: t, hart: m === 'AL-garnitur' ? hart : [] }); plaetze.push(...sitze(x, z, w, t));
    if (((i % 2) + 2) % 2 === ((j % 2) + 2) % 2) { const [sx, sz] = an(i * LAENGS + LAENGS / 2, j * QUER); if (geht(sx, sz, 0.35)) dinge.push({ m: (creme ? j : j + 1) % 2 ? 'AL-schirm-gruen' : 'AL-schirm-creme', x: sx, z: sz, ry: w, hart: [[0, 0, 0.12, 2.3]] }); }
    const l = reihen.get(j); if (l) l.push(i); else reihen.set(j, [i]);
  }
  for (const [j, l] of reihen) if (j % 2 === 0 && l.length > 1) { const a = (Math.min(...l) - 0.5) * LAENGS, b = (Math.max(...l) + 0.5) * LAENGS, n = Math.round((b - a) / 0.8); for (let k = 0; k <= n; k++) { const [x, z] = an(a + ((b - a) * k) / n, j * QUER + QUER / 2), f = ((k / 6) % 1) * 2 - 1; birnen.push([x, 2.75 + 0.28 * f * f, z]); } }
  return { name, x: mx, z: mz, r, dinge, plaetze, staende: [], birnen, von, bis, andrang: besuch(von, bis) };
}

/** Theaterplatz: Tische der Gaststätten ringsum; bedient wird aus dem Haus, daher kein Ausschank. */
export function theaterplatz(frei: Frei): Ort {
  const { x, z, zeit, flaechen } = THEATERPLATZ, [von, bis] = zeit, aus: Ort = { name: 'Theaterplatz', x, z, r: 48, dinge: [], plaetze: [], staende: [], birnen: [], von, bis, andrang: (h, regen) => (offen(h, von, bis) ? kurve([[10, 0.25], [13, 0.75], [15, 0.6], [19, 0.95], [21, 0.8], [22, 0.3]], h) * (regen > 0.3 ? 0.06 : 1) : 0) };
  flaechen.forEach((ring, i) => { const o = biergarten({ name: '', zeit, ring, bedient: true, ...(i % 2 && { creme: true }) }, frei), ab = i * TISCHE; aus.dinge.push(...o.dinge.map((d) => (d.tisch === undefined ? d : { ...d, tisch: d.tisch + ab }))); aus.plaetze.push(...o.plaetze.map((p) => ({ ...p, gruppe: p.gruppe + ab }))); aus.birnen.push(...o.birnen); }); return aus;
}

/** Garnituren im Biergarten der Rheinaue: Das Modell steht schon (`aue.ts`, Maß des Restaurants), hier kommen die Gäste dazu. */
export function aueGarten(tische: readonly (readonly [x: number, z: number, w: number])[]): Ort {
  const von = 16, bis = 22, plaetze = tische.flatMap(([x, z, w], i) => sitze(x, z, w, i)); return { name: 'Rheinaue', x: -7254, z: 2432, r: 20, dinge: [], plaetze, staende: [], birnen: [], von, bis, andrang: besuch(von, bis) };
}

// ---------------------------------------------------------------- Hofgarten
/** Wiese vor dem Schloss (Luftbild), ohne die Alleen am Rand. */
export const WIESE: readonly P2[] = [[-9811, -222], [-9842, -182], [-9878, -146], [-9801, -80], [-9730, -21], [-9674, -73], [-9669, -90], [-9704, -130]];
export function hofgarten(frei: Frei): Ort {
  const dinge: Ding[] = [], plaetze: Platz[] = [], mitten: P2[] = [];
  for (let k = 0; k < 260 && mitten.length < 17; k++) {
    const x = -9880 + 212 * h01(k, 3), z = -224 + 206 * h01(k, 8); if (!drin(WIESE, x, z) || rand(WIESE, x, z) < 6 || mitten.some(([a, b]) => Math.hypot(a - x, b - z) < 13) || !frei(x, z, 1.8)) continue;
    const g = mitten.length, ry = h01(k, 1) * 6.28, n = 2 + Math.floor(h01(k, 2) * 2.6), c = Math.cos(ry), s = Math.sin(ry); mitten.push([x, z]);
    dinge.push({ m: `AL-decke-${1 + (g % 3)}`, x, z, ry, gruppe: g, hart: [] });
    const wann = 0.06 + 0.9 * ((g * 0.618) % 1); [[-0.55, -0.45, 0.6], [0.35, 0.5, 3.5], [-0.75, 0.6, 2.2], [0.25, -0.6, 5.9]].slice(0, n).forEach(([a, b, w], i) => plaetze.push({ x: x + a * c + b * s, z: z - a * s + b * c, ry: ry + w, art: i === 3 ? 'steht' : 'boden', u: wann + i * 0.03, gruppe: g, weg: [Math.sin(ry + i), Math.cos(ry + i)] }));
  }
  return { name: 'Hofgarten', x: -9775, z: -120, r: 105, dinge, plaetze, staende: [], birnen: [], von: 10, bis: 22, andrang: (h, regen) => (regen > 0.2 ? 0 : kurve([[9.5, 0], [11, 0.35], [13, 0.75], [15, 0.6], [18, 1], [20.5, 0.8], [22.5, 0]], h)) };
}

// ---------------------------------------------------------------- Schulen
/** Wer sein Kind bringt oder abholt, wartet am Schild: morgens, mittags und am Nachmittag. Kinder zeigt das Spiel nicht. */
export function schultor(x: number, z: number, ry: number, kita: boolean, frei: Frei): Ort {
  const plaetze: Platz[] = [], paare = kita ? 2 : 3; let g = 0;
  for (let k = 0; k < 90 && g < paare; k++) {
    const w = ry + (h01(x, z, k) - 0.5) * (k < 30 ? 3.6 : 6.28), d = 1.6 + h01(z, x, k) * (k < 30 ? 4.4 : 11), // vor dem Schild, sonst ringsum am Gehweg
      a = x + Math.sin(w) * d, b = z + Math.cos(w) * d; if (!frei(a, b, 0.75) || plaetze.some((p) => Math.hypot(p.x - a, p.z - b) < 1.9)) continue;
    const t = h01(a, b) * 6.28, c = 0.42 * Math.sin(t), s = 0.42 * Math.cos(t); for (const e of [1, -1]) plaetze.push({ x: a + c * e, z: b + s * e, ry: t + (e > 0 ? Math.PI : 0), art: 'steht', u: 0.1 + g * 0.28, gruppe: g, weg: [c * e * 2.3, s * e * 2.3] }); g++;
  }
  return { name: kita ? 'Kita' : 'Schule', woche: [0, 0, 0, 0, 0, null, null], x, z, r: 7, dinge: [], plaetze, staende: [], birnen: [], von: 7, bis: 17, andrang: (h) => kurve([[6.9, 0], [7.4, 1], [8.2, 1], [8.8, 0], [11.9, 0], [12.4, 0.9], [13.6, 0.9], [14.2, 0], [15.3, 0], [15.8, 1], [16.6, 1], [17.2, 0]], h) };
}
