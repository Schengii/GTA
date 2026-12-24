/** Liest einen OpenStreetMap-Auszug (`*.osm.pbf`) ohne Fremdpaket: Protobuf-Blöcke, je Block mit zlib gepackt. */
import fs from 'node:fs';
import zlib from 'node:zlib';

/** Felder einer Protobuf-Nachricht: `f(Nummer, Wert)`; Wert = Zahl (Varint) oder Teilfeld (Bytes). */
function fields(b, f) {
  let p = 0;
  const varint = () => { let v = 0, m = 1, c; do { c = b[p++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; };
  while (p < b.length) {
    const k = varint(), t = k & 7, n = Math.floor(k / 8);
    if (t === 0) f(n, varint());
    else if (t === 2) { const l = varint(); f(n, b.subarray(p, p + l)); p += l; }
    else if (t === 5) { f(n, b.subarray(p, p + 4)); p += 4; }
    else if (t === 1) { f(n, b.subarray(p, p + 8)); p += 8; }
    else throw new Error(`Protobuf-Typ ${t}`);
  }
}
const varints = (b) => { const out = []; let p = 0; while (p < b.length) { let v = 0, m = 1, c; do { c = b[p++]; v += (c & 127) * m; m *= 128; } while (c & 128); out.push(v); } return out; };
/** Zickzack-Kodierung zurück (Zahlen über 32 Bit, deshalb ohne Bitbefehle). */
const zz = (v) => (v % 2 ? -(v + 1) / 2 : v / 2);

/** Rückrufe: `node(id, lat, lon, tags|null)`, `way(id, refs, tags)`, `relation(id, [{type, ref, role}], tags)`. */
export function readPbf(file, { node, way, relation }) {
  const buf = fs.readFileSync(file);
  let p = 0;
  while (p < buf.length) {
    const hl = buf.readUInt32BE(p); p += 4;
    let type = '', size = 0;
    fields(buf.subarray(p, p + hl), (n, v) => { if (n === 1) type = Buffer.from(v).toString(); else if (n === 3) size = v; }); p += hl;
    const blob = buf.subarray(p, p + size); p += size;
    if (type !== 'OSMData') continue;
    let raw = null;
    fields(blob, (n, v) => { if (n === 1) raw = v; else if (n === 3) raw = zlib.inflateSync(v); });
    const str = [], groups = [];
    let gran = 100, latO = 0, lonO = 0;
    fields(raw, (n, v) => {
      if (n === 1) fields(v, (m, s) => { if (m === 1) str.push(Buffer.from(s).toString('utf8')); });
      else if (n === 2) groups.push(v); else if (n === 17) gran = v; else if (n === 19) latO = v; else if (n === 20) lonO = v;
    });
    const deg = (v, o) => (o + gran * v) * 1e-9;
    const tagsOf = (k, v) => { const t = {}; for (let i = 0; i < k.length; i++) t[str[k[i]]] = str[v[i]]; return t; };
    for (const g of groups) fields(g, (n, v) => {
      if (n === 2) { // dichte Knoten
        let ids, lat, lon, kv = [];
        fields(v, (m, d) => { if (m === 1) ids = varints(d); else if (m === 8) lat = varints(d); else if (m === 9) lon = varints(d); else if (m === 10) kv = varints(d); });
        let id = 0, la = 0, lo = 0, q = 0;
        for (let i = 0; i < ids.length; i++) {
          id += zz(ids[i]); la += zz(lat[i]); lo += zz(lon[i]);
          let t = null;
          if (kv.length) { while (kv[q] !== 0 && q < kv.length) { (t ??= {})[str[kv[q]]] = str[kv[q + 1]]; q += 2; } q++; }
          node?.(id, deg(la, latO), deg(lo, lonO), t);
        }
      } else if (n === 1) {
        let id = 0, k = [], w = [], la = 0, lo = 0;
        fields(v, (m, d) => { if (m === 1) id = zz(d); else if (m === 2) k = varints(d); else if (m === 3) w = varints(d); else if (m === 8) la = zz(d); else if (m === 9) lo = zz(d); });
        node?.(id, deg(la, latO), deg(lo, lonO), k.length ? tagsOf(k, w) : null);
      } else if (n === 3) {
        let id = 0, k = [], w = [], refs = [];
        fields(v, (m, d) => { if (m === 1) id = d; else if (m === 2) k = varints(d); else if (m === 3) w = varints(d); else if (m === 8) refs = varints(d); });
        let r = 0;
        way?.(id, refs.map((x) => (r += zz(x))), tagsOf(k, w));
      } else if (n === 4 && relation) {
        let id = 0, k = [], w = [], roles = [], mem = [], types = [];
        fields(v, (m, d) => { if (m === 1) id = d; else if (m === 2) k = varints(d); else if (m === 3) w = varints(d); else if (m === 8) roles = varints(d); else if (m === 9) mem = varints(d); else if (m === 10) types = varints(d); });
        let r = 0;
        relation(id, mem.map((x, i) => ({ ref: (r += zz(x)), type: ['node', 'way', 'relation'][types[i]], role: str[roles[i]] })), tagsOf(k, w));
      }
    });
  }
}
