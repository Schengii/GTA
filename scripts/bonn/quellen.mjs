/**
 * Leser für die amtlichen Daten (Geobasis NRW, dl-de/zero-2-0): Geländemodell DGM1 (GeoTIFF, LZW, Fließkomma), Gebäudemodell
 * LoD2 (CityGML) und Kataster ALKIS vereinfacht (GeoPackage). Alle Koordinaten in UTM 32N, Höhen in Metern über dem Meer.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** LZW, wie TIFF es packt (höchstwertiges Bit zuerst, Codebreite wechselt einen Code früher). */
function unlzw(src, size) {
  const out = new Uint8Array(size), pre = new Uint16Array(4096), len = new Uint16Array(4096), last = new Uint8Array(4096), first = new Uint8Array(4096);
  for (let i = 0; i < 256; i++) { len[i] = 1; last[i] = first[i] = i; }
  let bits = 0, nb = 0, p = 0, o = 0, w = 9, next = 258, prev = -1;
  const put = (c) => { let q = o + len[c], k = c; o = q; while (q > o - len[c]) { out[--q] = last[k]; k = pre[k]; } };
  for (;;) {
    while (nb < w) { if (p >= src.length) return out; bits = ((bits << 8) | src[p++]) >>> 0; nb += 8; }
    const c = (bits >>> (nb - w)) & ((1 << w) - 1); nb -= w; bits &= (1 << nb) - 1;
    if (c === 257) return out;
    if (c === 256) { w = 9; next = 258; prev = -1; continue; }
    if (prev >= 0) {
      pre[next] = prev; len[next] = len[prev] + 1; first[next] = first[prev]; last[next] = c < next ? first[c] : first[prev]; next++;
      if (next >= (1 << w) - 1 && w < 12) w++;
    }
    put(c); prev = c;
  }
}

/** Eine Kachel DGM1: 1000 × 1000 Höhen, Zeile 0 im Norden, Wert i gilt für die Mitte des Meters. */
export function readDgm(file) {
  const b = fs.readFileSync(file), u32 = (o) => b.readUInt32LE(o), u16 = (o) => b.readUInt16LE(o), tag = {};
  const ifd = u32(4), n = u16(ifd);
  for (let i = 0; i < n; i++) { const e = ifd + 2 + i * 12; tag[u16(e)] = { type: u16(e + 2), count: u32(e + 4), at: e + 8 }; }
  const list = (t) => { const g = tag[t], s = g.type === 3 ? 2 : 4, p = g.count * s <= 4 ? g.at : u32(g.at); return Array.from({ length: g.count }, (_, i) => (s === 2 ? u16(p + i * 2) : u32(p + i * 4))); };
  const [w] = list(256), [h] = list(257), [rows] = list(278), off = list(273), size = list(279), out = new Float32Array(w * h);
  if (list(259)[0] !== 5) throw new Error('DGM: nur LZW');
  off.forEach((o, s) => {
    const r = Math.min(rows, h - s * rows), raw = unlzw(b.subarray(o, o + size[s]), w * r * 4);
    out.set(new Float32Array(raw.buffer, 0, w * r), s * rows * w);
  });
  return { w, h, data: out };
}

/** Höhenabfrage über alle geladenen Kacheln (Dateien `<E>_<N>.tif`, E/N in km), bilinear. */
export function dgmReader(dir, hoechstens = 24) {
  const tiles = new Map(); let le = -1, ln = -1, lt = null; // zuletzt gefragte Kachel
  const tile = (e, n) => {
    if (e === le && n === ln && lt) return lt; const k = `${e}_${n}`; let t = tiles.get(k);
    if (t === undefined) { const f = path.join(dir, `${k}.tif`); t = fs.existsSync(f) ? readDgm(f) : null; if (tiles.size >= hoechstens) for (const [q] of tiles) { tiles.delete(q); if (tiles.size < hoechstens) break; } } else tiles.delete(k);
    tiles.set(k, t); le = e; ln = n; lt = t; return t; // zuletzt benutzte ans Ende
  };
  const cell = (ix, iy) => { const e = Math.floor(ix / 1000), n = Math.floor(iy / 1000), t = tile(e, n); if (!t) return NaN; const v = t.data[(999 - (iy - n * 1000)) * 1000 + (ix - e * 1000)]; return v < -100 ? NaN : v; };
  return { at: bilinear(cell), cell, tiles };
}

/** Bilineare Abfrage über `cell(ix, iy)` (Meterzellen, NaN = keine Daten). */
const bilinear = (cell) => (e, n) => {
  const x = e - 0.5, y = n - 0.5, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = cell(i, j), b = cell(i + 1, j), c = cell(i, j + 1), d = cell(i + 1, j + 1);
  if (a === a && b === b && c === c && d === d) return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  let s = 0, w = 0; for (const [h, g] of [[a, (1 - u) * (1 - v)], [b, u * (1 - v)], [c, (1 - u) * v], [d, u * v]]) if (h === h) { s += h * g; w += g; } return w > 0 ? s / w : NaN;
};
/**
 * Geländemodell des ganzen Gebiets `box` [e0, n0, e1, n1] (km) als ein Feld in geteiltem Speicher (cm, 16 Bit), damit nicht jeder Rechenprozess Kacheln
 * auspackt; beim ersten Mal entsteht `dgm.i16`. Außerhalb davon springt der langsame Leser ein.
 */
export function dgmFeld(dir, box, shared) {
  const [e0, n0, e1, n1] = box, w = (e1 - e0) * 1000, h = (n1 - n0) * 1000, file = path.join(dir, 'dgm.i16'), weit = dgmReader(path.join(dir, 'dgm')), LEER = -32768;
  if (!shared) {
    shared = new SharedArrayBuffer(w * h * 2); const d = new Int16Array(shared);
    if (fs.existsSync(file) && fs.statSync(file).size === w * h * 2) { const f = fs.openSync(file, 'r'), b = new Uint8Array(shared); for (let p = 0; p < b.length; ) p += fs.readSync(f, b, p, Math.min(1 << 28, b.length - p)); fs.closeSync(f); }
    else {
      d.fill(LEER);
      for (let e = e0; e < e1; e++) for (let n = n0; n < n1; n++) { const t = path.join(dir, 'dgm', `${e}_${n}.tif`); if (!fs.existsSync(t)) continue; const q = readDgm(t).data; for (let r = 0; r < 1000; r++) { const at = ((n - n0) * 1000 + 999 - r) * w + (e - e0) * 1000; for (let i = 0; i < 1000; i++) { const v = q[r * 1000 + i]; if (v > -100) d[at + i] = Math.round((v - 100) * 100); } } }
      const f = fs.openSync(file, 'w'), b = new Uint8Array(shared); for (let p = 0; p < b.length; ) p += fs.writeSync(f, b, p, Math.min(1 << 28, b.length - p)); fs.closeSync(f);
    }
  }
  const d = new Int16Array(shared), x0 = e0 * 1000, y0 = n0 * 1000, cell = (ix, iy) => { const i = ix - x0, j = iy - y0; if (i < 0 || j < 0 || i >= w || j >= h) return weit.cell(ix, iy); const v = d[j * w + i]; return v === LEER ? NaN : v / 100 + 100; };
  return { cell, at: bilinear(cell), shared };
}

const nums = (s) => { const o = []; for (const t of s.trim().split(/\s+/)) o.push(+t); return o; };
/**
 * Gebäude einer CityGML-Datei: `{ id, fn, roof, h, name, faces: [{ t: 'W'|'R'|'G', rings: [[x, y, z, …], …] }] }`. Gebäudeteile
 * (`BuildingPart`) kommen einzeln heraus und nennen in `of` ihr Gebäude.
 */
export function readLod2(file) {
  const s = fs.readFileSync(file, 'utf8'), out = [];
  for (const block of s.split('<core:cityObjectMember>').slice(1)) {
    const root = /<bldg:Building gml:id="([^"]+)"/.exec(block)?.[1]; if (!root) continue;
    const parts = block.split('<bldg:BuildingPart ');
    parts.forEach((p, k) => {
      const one = (re) => re.exec(p)?.[1], faces = [];
      const re = /<bldg:(Wall|Roof|Ground|Closure|OuterCeiling|OuterFloor)Surface\b[^>]*>([\s\S]*?)<\/bldg:\1Surface>/g; let m;
      while ((m = re.exec(p))) for (const poly of m[2].split('<gml:Polygon ').slice(1)) {
        const rings = [...poly.matchAll(/<gml:posList[^>]*>([^<]+)</g)].map((r) => nums(r[1]));
        if (rings.length) faces.push({ t: m[1][0], rings });
      }
      if (!faces.length) return;
      out.push({ id: k ? `${root}#${k}` : root, of: root, fn: one(/<bldg:function>([^<]+)/) ?? /<bldg:function>([^<]+)/.exec(parts[0])?.[1] ?? '', roof: +(one(/<bldg:roofType>(\d+)/) ?? 0), h: +(one(/<bldg:measuredHeight[^>]*>([\d.]+)/) ?? 0), name: /<gml:name>([^<]+)/.exec(parts[0])?.[1] ?? '', faces });
    });
  }
  return out;
}

/** Well-Known-Binary eines GeoPackage-Felds → Liste von Polygonen (je Liste von Ringen [[x, y], …]) bzw. Linien. */
function wkb(b) {
  const env = [0, 32, 48, 48, 64][(b[3] >> 1) & 7], v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 8 + env; const polys = [];
  const geom = () => {
    const le = b[p] === 1; p++; const raw = v.getUint32(p, le); p += 4; const t = raw % 1000, dim = 2 + (raw >= 1000 ? 1 : 0) + (raw >= 3000 ? 1 : 0);
    const ring = () => { const n = v.getUint32(p, le); p += 4; const r = []; for (let i = 0; i < n; i++) { r.push([v.getFloat64(p, le), v.getFloat64(p + 8, le)]); p += dim * 8; } return r; };
    if (t === 3) { const n = v.getUint32(p, le); p += 4; const rs = []; for (let i = 0; i < n; i++) rs.push(ring()); polys.push(rs); }
    else if (t === 2) polys.push([ring()]);
    else if (t === 1) { polys.push([[[v.getFloat64(p, le), v.getFloat64(p + 8, le)]]]); p += dim * 8; }
    else if (t >= 4 && t <= 7) { const n = v.getUint32(p, le); p += 4; for (let i = 0; i < n; i++) geom(); }
    else throw new Error(`WKB ${raw}`);
  };
  geom(); return polys;
}
/** Alle Zeilen einer Tabelle mit `polys`, deren Hülle das Rechteck [e0, n0, e1, n1] berührt und für die `soll({ hull })` gilt. */
export function readAlkis(file, table, [e0, n0, e1, n1], soll = () => true) {
  const db = new DatabaseSync(file, { readOnly: true }), out = [];
  const geo = db.prepare('select column_name c from gpkg_geometry_columns where table_name = ?').get(table).c;
  for (const r of db.prepare(`select * from "${table}"`).iterate()) {
    const g = r[geo]; if (!g) continue;
    if ((g[3] >> 1) & 7) { const v = new DataView(g.buffer, g.byteOffset, 40), x0 = v.getFloat64(8, true), x1 = v.getFloat64(16, true), y0 = v.getFloat64(24, true), y1 = v.getFloat64(32, true); if (x1 < e0 || x0 > e1 || y1 < n0 || y0 > n1 || !soll({ hull: [x0, y0, x1, y1] })) continue; }
    delete r[geo]; r.polys = wkb(g); out.push(r);
  }
  db.close(); return out;
}
