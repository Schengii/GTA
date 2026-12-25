/** Häuser einer Kachel aus dem amtlichen LoD2-Modell: sichtbare Fassaden (Brandwände zwischen Nachbarn fallen weg), Dächer, Bauweise, Läden. */
import { SHOPS, Side, Style } from '../../src/bonn/format.ts';
import * as F from './flaechen.mjs';
import { BIT } from './raster.mjs';
import { SIZE } from './boden.mjs';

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

const NAMED = { white: 0xf0eee8, grey: 0x9a9a98, gray: 0x9a9a98, black: 0x2e2e30, red: 0x9c3b2c, brown: 0x6e4a33, yellow: 0xe6cf86, orange: 0xd08a4a, beige: 0xe0d2b4, blue: 0x7d98b8, green: 0x7f9a78, pink: 0xdcb2ac, silver: 0xb4b8bc, darkgrey: 0x55565a, darkgray: 0x55565a, lightgrey: 0xc6c6c2, lightgray: 0xc6c6c2, maroon: 0x6c2f26, cream: 0xefe5c8, darkred: 0x7a2c22, ivory: 0xefe9d6, terracotta: 0xb4603f, sandstone: 0xcdb98c, anthracite: 0x3a3c40 };
const color = (s) => { if (!s) return 0; const k = s.toLowerCase().trim(); if (/^#[0-9a-f]{6}$/.test(k)) return parseInt(k.slice(1), 16) || 1; if (/^#[0-9a-f]{3}$/.test(k)) return parseInt([...k.slice(1)].map((c) => c + c).join(''), 16) || 1; return NAMED[k.replace(/[\s_-]/g, '')] ?? 0; };

/** Kein Altbau: Flachdächer in der Mitte und das am 18. Oktober 1944 zerstörte Rheinviertel (dort nur einzelne alte Häuser), Mitte des Hauses in Spielmetern. */
const rebuilt = (h) => { const x = (h.x0 + h.x1) / 2, z = (h.z0 + h.z1) / 2, mitte = x > -10330 && x < -9350 && z > -1050 && z < -120; return mitte && (h.flat ? h.seed % 5 > 0 : x > -9960 && z < -300 ? h.seed % 4 > 0 : h.seed % 5 < 2); };
/** Baukörper des Katasters, die gar nicht als Haus erscheinen: die Bastion Alter Zoll (eigenes Modell) und Freileitungsmasten (`denkmale.mjs`). */
export const keinHaus = (teil) => /^(51009_1750|51002_1251)/.test(teil.fn);
/** Türme, Silos, Schornsteine, Mauern, Tribünen: fensterlos, Farbe nach Baustoff. */
const BAUWERK = [[/^51002_1290/, 0x8a5a48], [/^51003/, 0xb9bcbc], [/^51001_1001/, 0xa9a294], [/^51007|^51009_17/, 0x8d8472], [/^510(01|02|06)|^51009_9999/, 0xb4b1a9]];
const RESI = /Wohn|Mischnutzung/, year = (s) => { const m = /(\d{4})/.exec(s ?? ''); return m ? +m[1] : 0; };
/** Bauweise eines Hauses aus Nutzung, Dachform, Höhe und dem Baujahr bekannter Nachbarn. */
export function styleOf(h, c) {
  const { fn, art, t, eave, foot } = h, fnr = +(fn.split('_')[1] ?? 0), high = eave;
  if (/1610|Überdachung/.test(fn + (art ?? '')) || t.building === 'roof' || t.building === 'carport') return Style.dach;
  if (fnr === 2740 || t.building === 'greenhouse') return Style.treibhaus;
  if (fnr === 3041 || fnr === 3043 || /church|chapel|cathedral/.test(t.building ?? '')) return Style.kirche;
  if (/garage|shed|hut|service/.test(t.building ?? '') || (foot < 45 && high < 4) || fnr === 2463 || fnr === 2723) return Style.schuppen;
  const y = year(t.start_date), old = y ? y < 1919 : high <= 23 && !rebuilt(h) && c.alt(h);
  const office = [2010, 2020, 2030, 3010, 3012, 3014, 3015, 3016, 3023, 3024, 3021, 3022, 3051, 3060, 2000, 3020].includes(fnr) || /office|commercial|public|university|school|hospital/.test(t.building ?? '');
  if (/castle|palace/.test(t.historic ?? t.building ?? '') || (h.name && /Schloß|Schloss|Rathaus|Villa/.test(h.name))) return Style.prunk;
  if (high > 34) return Style.glas;
  if (/industrial|warehouse|hangar|manufacture/.test(t.building ?? '') || (foot > 900 && high < 11 && [2100, 2110, 2120, 2140, 2050, 2054, 2300, 1310, 2000].includes(fnr))) return Style.halle;
  if (y && y < 1919 && office) return high > 9 && foot > 350 ? Style.prunk : Style.gruenderzeit;
  if (office && !(old && high > 8)) return Style.buero;
  if (old && high > 7.5) return high > 10 && h.party > 0 ? Style.gruenderzeit : Style.altbau;
  if (y && y < 1945) return Style.altbau;
  if (high < 7.2 && foot < 260 && h.pitched) return Style.einfamilien;
  if (y >= 1985 || (h.flat && high > 7 && h.seed % 3 === 0)) return Style.modern;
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
  h.party = party; h.style = bau ? Style.schuppen : styleOf(h, c);
  // Läden: Karte nennt die Lage, die Wand zur Straße bekommt das Schaufenster
  const shops = new Map();
  for (const p of h.laeden ?? []) {
    const kind = SHOP_OF(p.t); if (kind < 0) continue; let best = null, bd = 14;
    for (const f of facades) { if (f.side !== Side.strasse || f.L < 2.5) continue; const d = Math.abs(p.x * f.q.nx + p.z * f.q.nz - f.q.c), s = (p.x * f.dx + p.z * f.dz) * 100, o = Math.max(f.s0 - s, 0, s - f.s1) / 100; if (d + o * 2 < bd) { bd = d + o * 2; best = f; } }
    if (best) { const s = (p.x * best.dx + p.z * best.dz) * 100; if (!shops.has(best)) shops.set(best, []); shops.get(best).push([Math.round(Math.max(best.s0, Math.min(best.s1, s)) - best.s0), kind]); }
  }
  const lowGround = Math.min(...h.parts.flatMap((p) => p.umriss.flat()).map(([x, z]) => c.hoehe(x, z)).filter((v) => v === v), 1e4), low = Math.min(lowGround, h.base);
  // Der amtliche Fußpunkt liegt manchmal tief im Boden (Krypta, Tiefhof): Erdgeschoss dann ab dem Gelände
  const bottom = F.cm(Math.min(low - 0.4, h.base - 0.3)), foot = F.cm(h.base), base = F.cm(Math.min(h.base + Math.max(0, h.eave - 2.4), Math.max(h.base, lowGround - 0.15)));
  const levels = +(h.t['building:levels'] ?? 0) | 0;
  return {
    style: h.style, color: color(h.t['building:colour']) || (bau?.[1] ?? 0), roofColor: color(h.t['roof:colour']), base, eave: F.cm(h.base + h.eave), levels: levels > 0 && levels < 60 ? levels : 0, seed: h.seed, adr: h.adr.split(';')[0].slice(0, 60), name: h.name.slice(0, 60),
    solids: h.parts.flatMap((p) => p.umriss.map((r) => ({ top: F.cm(p.y1), ring: r.flatMap(([x, z]) => [gx(x), gz(z)]) }))),
    facades: facades.map((f) => { // Ursprung am linken Ende der Wand
      const s = f.s0 / 100, x = f.q.nx * f.q.c + f.dx * s, z = f.q.nz * f.q.c + f.dz * s;
      return { x: gx(x), z: gz(z), dx: f.dx * 10000, dz: f.dz * 10000, side: f.side, polys: f.polys.map((r) => r.flatMap((p) => [p.X - f.s0, p.Y <= foot + 6 ? bottom : p.Y])), shops: (shops.get(f) ?? []).sort((a, b) => a[0] - b[0]).slice(0, 12) };
    }),
    roofs: h.parts.flatMap((p) => p.f.filter((f) => f.t === 'R').map((f) => ({ rings: f.r.map((r) => { const o = []; for (let i = 0; i < r.length; i += 3) o.push(gx(r[i]), F.cm(r[i + 1]), gz(r[i + 2])); return o; }) }))),
  };
}
