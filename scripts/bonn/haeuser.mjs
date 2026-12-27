/** Häuser einer Kachel aus dem amtlichen LoD2-Modell: sichtbare Fassaden (Brandwände zwischen Nachbarn fallen weg), Dächer, Bauweise, Läden. */
import { SHOPS, STOREY, Side, Style } from '../../src/bonn/format.ts';
import * as F from './flaechen.mjs';
import { BIT } from './raster.mjs';
import { SIZE } from './boden.mjs';
import { AUFGESTAENDERT, SICHTBETON } from './korrektur.mjs';
import { gauben } from './gauben.mjs';
import { RANK, isPassage, isTunnel } from './strassen.mjs';

/** Wände eines Gebäudeteils: Ebene (Außennormale n, Abstand c) und Umriss in der Ebene als Clipper-Ring (s, y) in cm. */
export function walls(part) {
  if (part.w) return part.w;
  const out = [];
  for (const f of part.f) {
    if (f.t !== 'W') continue;
    const p = f.r[0], n = p.length / 3; let nx = 0, nz = 0, cx = 0, cz = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) { const ax = p[j * 3], ay = p[j * 3 + 1], az = p[j * 3 + 2], bx = p[i * 3], by = p[i * 3 + 1], bz = p[i * 3 + 2]; nx += (ay - by) * (az + bz); nz += (ax - bx) * (ay + by); cx += bx / n; cz += bz / n; }
    const l = Math.hypot(nx, nz); if (l < 0.02) continue; nx /= l; nz /= l;
    out.push({ nx, nz, c: cx * nx + cz * nz, p });
  }
  return (part.w = out);
}
/** Umriss einer Wand in den Achsen einer Ebene mit Richtung (dx, dz): s = Lage entlang der Wand. */
const profile = (p, dx, dz) => { const r = []; for (let i = 0; i < p.length; i += 3) r.push({ X: F.cm(p[i] * dx + p[i + 2] * dz), Y: F.cm(p[i + 1]) }); return r; };
const oriented = (r) => (F.area(r) < 0 ? r.slice().reverse() : r);

const NAMED = { white: 0xf0eee8, grey: 0x9a9a98, gray: 0x9a9a98, black: 0x2e2e30, red: 0xa0634d, brown: 0x6e4a33, yellow: 0xe6cf86, orange: 0xd08a4a, beige: 0xe0d2b4, blue: 0x7d98b8, green: 0x7f9a78, pink: 0xdcb2ac, silver: 0xb4b8bc, darkgrey: 0x55565a, darkgray: 0x55565a, lightgrey: 0xc6c6c2, lightgray: 0xc6c6c2, maroon: 0x7a4034, cream: 0xefe5c8, darkred: 0x864638, ivory: 0xefe9d6, terracotta: 0xb4603f, sandstone: 0xcdb98c, anthracite: 0x3a3c40 };
const color = (s) => { if (!s) return 0; const k = s.toLowerCase().trim(); if (/^#[0-9a-f]{6}$/.test(k)) return parseInt(k.slice(1), 16) || 1; if (/^#[0-9a-f]{3}$/.test(k)) return parseInt([...k.slice(1)].map((c) => c + c).join(''), 16) || 1; return NAMED[k.replace(/[\s_-]/g, '')] ?? 0; };

/** Kein Altbau: Flachdächer in der Mitte und das am 18. Oktober 1944 zerstörte Rheinviertel (dort nur einzelne alte Häuser), Mitte des Hauses in Spielmetern. */
const rebuilt = (h) => { const x = (h.x0 + h.x1) / 2, z = (h.z0 + h.z1) / 2, mitte = x > -10330 && x < -9350 && z > -1050 && z < -120; return mitte && (h.flat ? h.seed % 5 > 0 : x > -9960 && z < -300 ? h.seed % 4 > 0 : h.seed % 5 < 2); };
/** Baukörper des Katasters, die gar nicht als Haus erscheinen: die Bastion Alter Zoll (eigenes Modell), Freileitungsmasten (graue Klötze; richtige Masten fehlen noch) und nicht überdachte Stadien und Sportflächen, deren „Baukörper“ das ganze Spielfeld samt Laufbahn ist; dazu die Burg Drachenfels, deren „Baukörper“ die ganze Bergkuppe umfasst (Ruine und Bergstation stehen einzeln im Kataster). */
export const keinHaus = (teil) => /^(51009_1750|51002_125[01]|51006_(1442|9999))/.test(teil.fn) || teil.id === 'DENW46AL1000YHwx';
/** Türme, Silos, Schornsteine, Mauern, Tribünen: fensterlos, Farbe nach Baustoff. */
const BAUWERK = [[/^51002_1290/, 0x8a5a48], [/^51003/, 0xb9bcbc], [/^51001_1001/, 0xa9a294], [/^51007|^51009_17/, 0x8d8472], [/^510(01|02|06)|^51009_9999/, 0xb4b1a9]];
const OHNEGAUBEN = new Set([Style.dach, Style.schuppen, Style.kirche, Style.halle, Style.treibhaus]);
/** Bauweise eines Hauses aus Nutzung, Dachform, Höhe und dem Baujahr bekannter Nachbarn. */
export function styleOf(h, c) {
  const { fn, art, t, eave, foot } = h, fnr = +(fn.split('_')[1] ?? 0), high = eave;
  if (/1610|Überdachung/.test(fn + (art ?? '')) || t.building === 'roof' || t.building === 'carport') return Style.dach;
  if (fnr === 2740 || t.building === 'greenhouse') return Style.treibhaus;
  if (fnr === 3041 || fnr === 3043 || /church|chapel|cathedral/.test(t.building ?? '')) return Style.kirche;
  if (/garage|shed|hut|service/.test(t.building ?? '') || (foot < 45 && high < 4) || fnr === 2463 || fnr === 2723) return Style.schuppen;
  if (h.jahr?.[4]) return Style.fachwerk;
  // Baujahr: bekannt (Karte, Denkmalliste) oder nach dem Zensus geschätzt (`baujahre.mjs`); ohne beides entscheiden die Nachbarn
  const [y = 0, fest = 0] = h.jahr ?? [], old = y ? y < 1919 && (fest || high <= 23) : high <= 23 && !rebuilt(h) && c.alt(h);
  const office = [2010, 2020, 2030, 3010, 3012, 3014, 3015, 3016, 3023, 3024, 3021, 3022, 3051, 3060, 2000, 3020].includes(fnr) || /office|commercial|public|university|school|hospital/.test(t.building ?? '');
  if (/castle|palace/.test(t.historic ?? t.building ?? '') || (h.name && /Schloß|Schloss|Rathaus|Villa/.test(h.name))) return Style.prunk;
  if (high > 34) return Style.glas;
  if (/industrial|warehouse|hangar|manufacture/.test(t.building ?? '') || (foot > 900 && high < 11 && [2100, 2110, 2120, 2140, 2050, 2054, 2300, 1310, 2000].includes(fnr))) return Style.halle;
  if (fest && old && office) return high > 9 && foot > 350 ? Style.prunk : Style.gruenderzeit;
  if (office && !(old && high > 8 && (fest || h.pitched))) return Style.buero;
  if (old && high > 7.5) return fest ? (y >= 1858 || high > 12.5 ? Style.gruenderzeit : Style.altbau) : h.party > 0 && (high > 10 || (y && !h.flat)) ? Style.gruenderzeit : Style.altbau;
  if (y && (y < 1919 || (y < 1945 && (fest || high > 7.2)))) return Style.altbau;
  if (high < 7.2 && foot < 260 && h.pitched) return Style.einfamilien;
  if (y >= 1985 || (!y && h.flat && high > 7 && h.seed % 3 === 0)) return Style.modern;
  return high < 7.2 && h.pitched ? Style.einfamilien : Style.nachkrieg;
}

const SHOP_OF = (t) => {
  const s = t.shop, a = t.amenity, i = (n) => SHOPS.indexOf(n);
  if (a === 'restaurant' || a === 'pub' || a === 'bar' || a === 'biergarten') return i('gaststaette'); if (a === 'cafe' || a === 'ice_cream') return i('cafe'); if (a === 'fast_food') return i('imbiss');
  if (a === 'pharmacy') return i('apotheke'); if (a === 'bank') return i('bank'); if (t.tourism === 'hotel') return i('hotel');
  if (!s || s === 'vacant') return -1;
  return i({ bakery: 'baeckerei', pastry: 'baeckerei', clothes: 'kleidung', boutique: 'kleidung', fashion: 'kleidung', hairdresser: 'friseur', beauty: 'friseur', kiosk: 'kiosk', newsagent: 'kiosk', tobacco: 'kiosk', convenience: 'kiosk', supermarket: 'supermarkt', chemist: 'supermarkt', department_store: 'kleidung', optician: 'optiker', hearing_aids: 'optiker', jewelry: 'juwelier', watches: 'juwelier', books: 'buch', stationery: 'buch', florist: 'blumen', bicycle: 'fahrrad', shoes: 'schuhe', electronics: 'technik', mobile_phone: 'technik', computer: 'technik' }[s] ?? 'laden');
};

/** Rohdaten eines Hauses (alle Teile): Grundfläche, Höhen, Merkmale aus der Karte. */
export function houseInfo(parts, tags) {
  const base = Math.min(...parts.map((p) => p.y0)); let best = null, foot = 0;
  for (const p of parts) { foot += p.foot; if (!best || p.foot > best.foot) best = p; }
  return { parts, base, eave: best.traufe - base, foot, fn: best.fn ?? '', art: best.art, name: parts.find((p) => p.name)?.name ?? '', adr: parts.find((p) => p.adr)?.adr ?? '', t: tags ?? {}, flat: best.roof === 1000, pitched: best.roof >= 2100 && best.roof < 4000 };
}

/** Bauteile des Katasters, unter denen das Haus offen ist, mit der lichten Höhe (m), die sie mindestens brauchen. */
export const OFFEN = { 'Durchfahrt im Gebäude': 2.5, 'Durchfahrt an überbautem Verkehrsweg': 4.1, Arkade: 2.7, 'Auskragender Geschossteil': 2.3 };
const imRing = (r, x, z) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };
/**
 * Durchfahrten, die nur die Straßenkarte kennt (das Kataster führt längst nicht jede): ein Streifen in der Breite des Weges, wo ein Haus darüber steht
 * und noch nichts offen ist. Die Enden reichen bis vor die Hauswand (höchstens 2,5 m weiter als der Weg). Gleiche Form wie die offenen Bauteile des Katasters.
 */
export function durchfahrten(wege, c) {
  const haus = (x, z) => c.hausI.near(x, z, x, z).some((p) => p.umriss.some((r) => imRing(r, x, z))), out = [];
  for (const w of wege) {
    if (!isPassage(w.t) || isTunnel(w.t) || w.t.highway === 'corridor' || (w.t.highway === 'steps' && w.t.tunnel !== 'building_passage')) continue;
    const p = w.p.map((q) => [q[0], q[1]]), rang = RANK[w.t.highway] ?? 8, b = rang < 7 ? w.w + 0.6 : rang === 7 ? Math.min(3.6, Math.max(2.8, w.w)) : Math.min(3, Math.max(1.8, w.w ?? 2)); if (!p.some((q) => haus(q[0], q[1])) && !haus((p[0][0] + p.at(-1)[0]) / 2, (p[0][1] + p.at(-1)[1]) / 2)) continue;
    for (const [i, j] of [[0, 1], [p.length - 1, p.length - 2]]) { const dx = p[i][0] - p[j][0], dz = p[i][1] - p[j][1], L = Math.hypot(dx, dz) || 1; let s = 0.3; while (s < 2.5 && haus(p[i][0] + (dx / L) * s, p[i][1] + (dz / L) * s)) s += 0.2; if (s < 2.5) { p[i][0] += (dx / L) * (s + 0.2); p[i][1] += (dz / L) * (s + 0.2); } }
    const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]), x0 = Math.min(...xs) - 3, z0 = Math.min(...zs) - 3, x1 = Math.max(...xs) + 3, z1 = Math.max(...zs) + 3;
    const offen = c.offenI.near(x0, z0, x1, z1).flatMap((t) => F.evenOdd(t.p.flat().map((r) => F.path(r)))), a = F.minus(F.offset([F.path(p)], b / 2, 'miter', 'butt'), F.union(offen));
    for (const g of F.groups(a)) if (F.area(g[0]) > 1) out.push({ art: 'Durchfahrt im Gebäude', p: [g.map((r) => r.map((q) => [q.X / 100, q.Y / 100]))], x0, z0, x1, z1 });
  }
  return out;
}
const istDach = (p) => /1610|Überdachung/.test(p.fn + (p.art ?? ''));
/** Unterkanten der Geschossdecken über dem Fuß des Hauses (m), wie der Shader die Fensterreihen setzt (`materials.ts`): Eine Durchfahrt endet zwischen zwei Reihen. */
function decken(style, H, levels, laden) {
  const fh = STOREY[style]; let n = Math.max(1, levels || Math.round((H - 0.4) / fh)); if (H / n < fh * 0.72 || H / n > fh * 1.45) n = Math.max(1, Math.floor((H - 0.4) / fh + 0.5));
  const gh = Math.min(H - 0.2, laden ? Math.max(3.7, (H / n) * 1.12) : n < 2 ? H - 0.35 : (H / n) * 1.04 + 0.15), up = n > 1 ? (H - gh - 0.3) / (n - 1) : fh; return Array.from({ length: n }, (_, i) => gh + i * up);
}
/** Offene Stellen unter dem Haus: Grundriss (Clipper, cm ab der Kachelecke) und Unterkante der Decke (cm). */
function oeffnungen(h, c, ox, oz, levels) {
  const fuss = F.union(h.parts.flatMap((p) => p.umriss.map((r) => F.path(r, ox, oz)))), auf = AUFGESTAENDERT.find((q) => Math.hypot(q.um[0] - h.x, q.um[1] - h.z) < 3); if (auf) return [{ art: '', y: F.cm(auf.y), a: fuss }];
  const out = [], stock = decken(h.style, h.eave, levels, !!h.laeden?.length);
  for (const t of c.offenI.near(h.x0, h.z0, h.x1, h.z1)) {
    const a = F.cut(F.evenOdd(t.p.flat().map((r) => F.path(r, ox, oz))), fuss), gross = a.reduce((s, r) => s + F.area(r), 0); if (gross < 1 || !F.offset(a, -0.3).length) continue;
    // Decke unter dem niedrigsten Teil darüber, Boden aus dem Geländemodell
    let dach = Infinity; for (const p of h.parts) if (F.cut(p.umriss.map((r) => F.path(r, ox, oz)), a).reduce((s, r) => s + Math.abs(F.area(r)), 0) > gross * 0.2) dach = Math.min(dach, p.traufe);
    const boden = Math.max(...t.p.flat(2).map(([x, z]) => c.boden(x, z)).filter((v) => v === v), h.base - 1), strasse = c.strasseI.near(t.x0, t.z0, t.x1, t.z1).some((w) => RANK[w.t.highway] < 7 && F.cutLines([F.path(w.p, ox, oz)], a).length), will = Math.max(OFFEN[t.art], strasse ? 4.1 : 0), max = dach - 0.3;
    const y = Math.min(max, stock.map((v) => h.base + v + 0.08).find((v) => v > boden + will) ?? boden + will); if (y < boden + 2) continue; out.push({ art: t.art, y: F.cm(y), a });
  }
  return out;
}
/** Wände rund um eine offene Stelle, wo das Haus oder ein Nachbar weitergeht, und Stützen an den offenen Seiten einer Arkade. */
function innenwaende(o, h, c, ox, oz, bottom, facades) {
  const waende = [], stuetzen = [], haus = (x, z) => c.teilI.near(x, z, x, z).some((p) => !istDach(p) && p.umriss.some((r) => imRing(r, x, z))), frei = (x, z) => c.offenI.near(x, z, x, z).some((t) => t.p.some((q) => q.reduce((on, r) => on !== imRing(r, x, z), false)));
  for (const g of F.groups(o.a)) for (const r of g) for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length], L = Math.hypot(q.X - p.X, q.Y - p.Y) / 100; if (L < 0.06) continue; const dx = (q.X - p.X) / L / 100, dz = (q.Y - p.Y) / L / 100, n = Math.max(1, Math.round(L / 0.4)), at = (s, a) => [p.X / 100 + dx * s + dz * a, p.Y / 100 + dz * s - dx * a];
    const zu = o.art ? Array.from({ length: n }, (_, k) => { const [x, z] = at(((k + 0.5) * L) / n, 0.25); return haus(x + ox, z + oz) && !frei(x + ox, z + oz); }) : Array(n).fill(false);
    for (let k = 0; k < n; ) {
      let e = k; while (e < n && zu[e] === zu[k]) e++; const a = (k * L) / n, b = (e * L) / n, l = b - a;
      if (zu[k]) { // die Wand schaut in die offene Stelle; unter einer Arkade übernimmt sie Läden und Türen der Fassade davor
        const [x, z] = at(a, 0), f = /Arkade|Auskragend/.test(o.art) && l > 1.7 ? facades.filter((v) => v.q.nx * -dz + v.q.nz * dx > 0.9 && (v.side === Side.strasse || v.side === Side.hof)).sort((u, v) => Math.abs(u.q.c - (x + ox) * u.q.nx - (z + oz) * u.q.nz) - Math.abs(v.q.c - (x + ox) * v.q.nx - (z + oz) * v.q.nz))[0] : null, w = { x: F.cm(x), z: F.cm(z), dx: dx * 10000, dz: dz * 10000, side: (f?.side ?? 0) | Side.innen, polys: [[0, bottom, F.cm(l), bottom, F.cm(l), o.y, 0, o.y]], shops: [] };
        if (f?.shops && f.side === Side.strasse) f.shops = f.shops.filter(([s, kind]) => { const S = s / 100 + f.s0 / 100, u = (f.q.nx * f.q.c + f.dx * S - ox - x) * dx + (f.q.nz * f.q.c + f.dz * S - oz - z) * dz; if (u < 0 || u > l) return true; w.shops.push([F.cm(u), kind]); return false; });
        w.shops.sort((u, v) => u[0] - v[0]); waende.push(w);
      } else if (o.art === 'Arkade' && l > 4.5) { const m = Math.round(l / 4); for (let j = 0; j <= m; j++) { const [x, z] = at(Math.min(L - 0.35, Math.max(0.35, a + (l * j) / m)), -0.35); if (!stuetzen.some((v) => Math.hypot(v[0] - x, v[1] - z) < 1.2)) stuetzen.push([x, z]); } }
      k = e;
    }
  }
  return { waende, stuetzen };
}

/** Kachelhaus in Zentimetern ab der Kachelecke. */
export function house(h, c, cx, cz) {
  const ox = cx * SIZE, oz = cz * SIZE, gx = (x) => F.cm(x - ox), gz = (z) => F.cm(z - oz);
  const near = c.teilI.near(h.x0 - 0.6, h.z0 - 0.6, h.x1 + 0.6, h.z1 + 0.6), planes = [];
  for (const p of h.parts) for (const w of walls(p)) {
    let q = planes.find((o) => o.nx * w.nx + o.nz * w.nz > 0.9996 && Math.abs(o.c - w.c) < 0.06);
    if (!q) planes.push(q = { nx: w.nx, nz: w.nz, c: w.c, own: [] });
    q.own.push(w.p);
  }
  const facades = []; let party = 0;
  for (const q of planes) {
    const dx = q.nz, dz = -q.nx, own = F.union(q.own.map((p) => oriented(profile(p, dx, dz)))), block = []; let high = 0;
    if (!own.length) continue;
    const s0 = Math.min(...own.flat().map((p) => p.X)), s1 = Math.max(...own.flat().map((p) => p.X));
    for (const p of near) for (const w of walls(p)) {
      if (w.nx * q.nx + w.nz * q.nz > -0.998) continue; const gap = -w.c - q.c; if (gap < -0.12 || gap > 0.3) continue; // Gegenwand auf derselben Ebene
      const r = oriented(profile(w.p, dx, dz)), a = Math.min(...r.map((k) => k.X)), b = Math.max(...r.map((k) => k.X)); if (b < s0 + 5 || a > s1 - 5) continue;
      block.push(r); if (p.id !== h.parts[0].id) high = Math.max(high, Math.max(...r.map((k) => k.Y)) / 100 - h.base);
    }
    const open = block.length ? F.minus(own, F.union(F.offset(F.union(block), 0.04, 'miter'))) : own;
    const polys = F.groups(open).map((g) => g[0]).filter((r) => { const xs = r.map((p) => p.X), ys = r.map((p) => p.Y); return Math.abs(F.area(r)) > 0.15 && Math.max(...xs) - Math.min(...xs) > 12 && Math.max(...ys) - Math.min(...ys) > 12; });
    if (high > 5) party++;
    if (!polys.length) continue;
    const covered = block.length ? 1 - polys.reduce((s, r) => s + Math.abs(F.area(r)), 0) / own.reduce((s, r) => s + Math.abs(F.area(r)), 0) : 0;
    // Wohin zeigt die Wand? Drei Proben entlang der Wand
    let street = 0, wall = 0, n = 0; const L = (s1 - s0) / 100;
    for (const u of [0.2, 0.5, 0.8]) {
      const s = s0 / 100 + L * u, x = q.nx * q.c + dx * s, z = q.nz * q.c + dz * s; n++;
      const t = c.R.ray(x + q.nx * 0.9, z + q.nz * 0.9, q.nx, q.nz, 22, (b) => b & (BIT.haus | BIT.strasse)), b = c.R.at(x + q.nx * (0.9 + t), z + q.nz * (0.9 + t));
      if (b & BIT.haus) { if (t < 1) wall++; } else if (b & BIT.strasse) street++;
    }
    const side = (covered > 0.3 && high > 5) || wall === n ? Side.blind : street >= 2 ? Side.strasse : Side.hof;
    facades.push({ q, dx, dz, side, polys, s0, s1, L });
  }
  const bau = BAUWERK.find(([re]) => re.test(h.fn)); if (bau) for (const f of facades) f.side = Side.blind;
  h.party = party; h.style = h.fn === SICHTBETON ? Style.modern : bau ? Style.schuppen : styleOf(h, c); // fensterlos verputzt oder als Schuppen
  // Läden: Karte nennt die Lage, die Wand zur Straße bekommt das Schaufenster
  const shops = new Map();
  for (const p of h.laeden ?? []) {
    const kind = SHOP_OF(p.t); if (kind < 0) continue; let best = null, bd = 14;
    for (const f of facades) { if (f.side !== Side.strasse || f.L < 2.5) continue; const d = Math.abs(p.x * f.q.nx + p.z * f.q.nz - f.q.c), s = (p.x * f.dx + p.z * f.dz) * 100, o = Math.max(f.s0 - s, 0, s - f.s1) / 100; if (d + o * 2 < bd) { bd = d + o * 2; best = f; } }
    if (best) { const s = (p.x * best.dx + p.z * best.dz) * 100; if (!shops.has(best)) shops.set(best, []); shops.get(best).push([Math.round(Math.max(best.s0, Math.min(best.s1, s)) - best.s0), kind]); }
  }
  const lowGround = Math.min(...h.parts.flatMap((p) => p.umriss.flat()).map(([x, z]) => c.boden(x, z)).filter((v) => v === v), 1e4), low = Math.min(lowGround, h.base);
  // Der amtliche Fußpunkt liegt manchmal tief im Boden (Krypta, Tiefhof): Erdgeschoss dann ab dem Gelände
  const bottom = F.cm(Math.min(low - 0.4, h.base - 0.3)), foot = F.cm(h.base), base = F.cm(Math.min(h.base + Math.max(0, h.eave - 2.4), Math.max(h.base, lowGround - 0.15)));
  const levels = +(h.t['building:levels'] ?? 0) | 0, tore = h.style === Style.dach ? [] : oeffnungen(h, c, ox, oz, levels > 0 && levels < 60 ? levels : 0), innen = [];
  for (const f of facades) f.shops = (shops.get(f) ?? []).sort((a, b) => a[0] - b[0]).slice(0, 12);
  for (const o of tore) { // Fassade über der offenen Stelle enden lassen, innen Wände
    const w = innenwaende(o, h, c, ox, oz, bottom, facades); innen.push(...w.waende); o.stuetzen = w.stuetzen; const rand = F.offset(o.a, 0.12, 'miter');
    for (const f of facades) {
      const P = (s) => ({ X: F.cm(f.q.nx * f.q.c + f.dx * s - ox), Y: F.cm(f.q.nz * f.q.c + f.dz * s - oz) }), a = P(f.s0 / 100), b = P(f.s1 / 100), weg = F.cutLines([[a, b]], rand).map((l) => l.map((p) => (p.X - a.X) * f.dx + (p.Y - a.Y) * f.dz + f.s0)).map((s) => [Math.min(...s), Math.max(...s)]).filter(([u, v]) => v - u > 30);
      if (weg.length) f.polys = F.groups(F.minus(f.polys, F.union(weg.flatMap(([u, v]) => F.rect(Math.round(u < f.s0 + 2 ? u - 50 : u + 11), F.cm(h.base) - 3000, Math.round(v > f.s1 - 2 ? v + 50 : v - 11), o.y))))).map((g) => g[0]).filter((r) => Math.abs(F.area(r)) > 0.15);
    }
  }
  const alleTore = F.union(tore.flatMap((o) => o.a)), luecke = tore.length ? F.offset(alleTore, 0.04, 'miter') : [] /* knapp größer, sonst bliebe an der Hauskante eine hauchdünne Wand quer über der Durchfahrt */, koerper = (p, r) => { // Kollision: neben der offenen Stelle bis zum Boden, darüber erst ab der Decke
    const top = F.cm(p.y1), ring = r.flatMap(([x, z]) => [gx(x), gz(z)]), a = F.evenOdd([F.path(r, ox, oz)]); if (!tore.length || F.cut(a, alleTore).reduce((s, q) => s + F.area(q), 0) < 0.5) return [{ top, ring }]; const flach = (q) => q.flatMap((v) => [v.X, v.Y]);
    return [...F.groups(F.minus(a, luecke)).filter((g) => Math.abs(F.area(g[0])) > 0.05).map((g) => ({ top, ring: flach(g[0]) })), ...tore.flatMap((o) => F.groups(F.cut(a, o.a)).filter((g) => Math.abs(F.area(g[0])) > 0.05).map((g) => ({ top: Math.max(top, o.y + 30), unten: o.y, ring: flach(g[0]) })))];
  };
  return {
    style: h.style, jahr: bau ? 0 : (h.jahr?.[0] ?? 0), color: h.jahr?.[2] || color(h.t['building:colour']) || (bau?.[1] ?? 0), roofColor: color(h.t['roof:colour']), base, eave: F.cm(h.base + h.eave), levels: levels > 0 && levels < 60 ? levels : 0, seed: h.seed, adr: h.adr.split(';')[0].slice(0, 60), name: h.name.slice(0, 60),
    solids: [...h.parts.flatMap((p) => p.umriss.flatMap((r) => koerper(p, r))), ...tore.flatMap((o) => o.stuetzen.map(([x, z]) => ({ top: o.y, ring: [[-22, -22], [22, -22], [22, 22], [-22, 22]].flatMap(([a, b]) => [F.cm(x) + a, F.cm(z) + b]) })))],
    facades: [...facades.filter((f) => f.polys.length).map((f) => { // Ursprung am linken Ende der Wand
      const s = f.s0 / 100, x = f.q.nx * f.q.c + f.dx * s, z = f.q.nz * f.q.c + f.dz * s;
      return { x: gx(x), z: gz(z), dx: f.dx * 10000, dz: f.dz * 10000, side: f.side, polys: f.polys.map((r) => r.flatMap((p) => [p.X - f.s0, p.Y <= foot + 6 ? bottom : p.Y])), shops: f.shops };
    }), ...innen],
    gauben: OHNEGAUBEN.has(h.style) || !c.dom ? [] : gauben(h.parts, c.dom).map((g) => ({ x: gx(g.x), y: F.cm(g.y), z: gz(g.z), w: Math.round((Math.atan2(g.nx, g.nz) * 1800) / Math.PI + 3600) % 3600, b: F.cm(g.b), h: F.cm(g.h), tan: Math.round(g.tan * 100) })),
    tore: tore.map((o) => ({ y: o.y, rings: o.a.map((r) => r.flatMap((p) => [p.X, p.Y])), stuetzen: o.stuetzen.flatMap(([x, z]) => [F.cm(x), F.cm(z)]) })),
    roofs: h.parts.flatMap((p) => p.f.filter((f) => f.t === 'R').map((f) => ({ rings: f.r.map((r) => { const o = []; for (let i = 0; i < r.length; i += 3) o.push(gx(r[i]), F.cm(r[i + 1]), gz(r[i + 2])); return o; }) }))),
  };
}
