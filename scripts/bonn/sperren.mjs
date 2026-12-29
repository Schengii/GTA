/**
 * Prüft im Spiel jede Fahrspur des Bonner Verkehrs auf Hindernisse (Hauswand, Mauer, Mast) und schreibt die Straßenstücke, auf denen etwas im Weg steht,
 * nach `gesperrt.json`; `karte.mjs` nimmt sie in die Karte auf, der Verkehr meidet sie dann. Braucht einen laufenden Dev-Server, rund 4 Minuten.
 *   node --no-warnings scripts/bonn/sperren.mjs [Port 5173] [x0,z0,x1,z1;…]
 * Danach die Karte neu schreiben: `kacheln.mjs <Datenordner> karte`. Mit Ausschnitt wird nur gemeldet; steht dahinter `schreiben`, ersetzt der Lauf die Sperren rings um den Ausschnitt.
 */
import fs from 'node:fs';
import { launchBrowser } from '../lib/browser.mjs';

/** Radius (m) des Prüfkreises, Tiefe (m), ab der ein Wagen hängen bliebe, Feldgröße und Zahl der Seiten, die gleichzeitig prüfen. */
const R = 0.98, TIEF = 0.25, FELD = 744, SEITEN = 4;
const [port = '5173', ausschnitt, schreiben] = process.argv.slice(2), RAND = 250, boxen = (ausschnitt ?? '-99999,-99999,99999,99999').split(';').map((q) => q.split(',').map(Number)), b = await launchBrowser({ gpu: true });
const seite = async () => {
  const p = await b.newPage({ viewport: { width: 320, height: 200 } }); p.on('pageerror', (e) => console.log('FEHLER', String(e).slice(0, 200))); await p.goto(`http://localhost:${port}/?seed=4&manual`); await p.waitForFunction(() => !!window.__game, null, { timeout: 90000 });
  await p.evaluate(async () => {
    const q = window.__game; q.ui.start(); await q.bonn.load(); for (let i = 0; i < 300 && !q.bonn.traffic; i++) await new Promise((r) => setTimeout(r, 100));
    const geladen = performance.getEntriesByType('resource').map((e) => e.name); // mit Zeitstempel des Servers, sonst entstünde nach einer Änderung eine zweite, leere Fassung des Moduls
    const [{ groundHeight }, T, { Crossings }, { HaltKind }, { BONN_BOX: B, bonnTown, bonnHeight, inBonn }] = await Promise.all(['/src/world/city.ts', '/src/bonn/trafficNet.ts', '/src/bonn/crossings.ts', '/src/bonn/mapFormat.ts', '/src/bonn/region.ts'].map((f) => import(geladen.find((u) => new URL(u).pathname === f) ?? f))), town = bonnTown.map;
    window.__pr = { groundHeight, bonnHeight, inBonn, T, net: new T.TrafficNet(town.drive, new Crossings(town.drive, town.data.halts.filter((h) => h.kind !== HaltKind.zu), B.x0, B.z0)) }; // Netz ohne die bisherigen Sperren
  });
  return p;
};
const seiten = await Promise.all(Array.from({ length: SEITEN }, seite));
/** Beim Schreiben ringsum ein Feld mehr prüfen: Ein Straßenstück zählt nur, wenn es ganz geprüft ist. */
const weit = schreiben ? boxen.map(([a, c, e, g]) => [a - FELD, c - FELD, e + FELD, g + FELD]) : boxen;
const felder = await seiten[0].evaluate(([boxen, F]) => { const { net } = window.__pr, s = new Set(); net.good.forEach((v, l) => { if (!v) return; const p = net.graph.edges[l >> 1].pts; for (let i = 0; i < p.length; i += 2) if (boxen.some((b) => p[i] > b[0] && p[i + 1] > b[1] && p[i] < b[2] && p[i + 1] < b[3])) s.add(`${Math.floor(p[i] / F)},${Math.floor(p[i + 1] / F)}`); }); return [...s]; }, [weit, FELD]);
const funde = []; let n = 0; const t0 = Date.now();
const offen = [...felder], versuch = new Map();
await Promise.all(seiten.map(async (p) => {
  while (offen.length) {
    const feld = offen.shift(), [a, c] = feld.split(',').map(Number); let uhr; const lauf = p.evaluate(async ([a, c, F, R]) => {
      const q = window.__game, { groundHeight: gh, bonnHeight: erde, inBonn, T, net } = window.__pr, g = net.graph, out = [], X = a * F + F / 2, Z = c * F + F / 2; await q.bonn.arrive(X, Z); q.tp(X, Z, 0); for (let k = 0; k < 12; k++) { q.step(0.05); await new Promise((r) => setTimeout(r, 25)); }
      net.good.forEach((v, l) => {
        if (!v) return; const e = g.edges[l >> 1], w = net.way(l), N = Math.max(1, Math.ceil(e.len / 1.5)), P = Array.from({ length: N }, (_, i) => net.at(l, Math.min(e.len, 0.7 + i * 1.5))); if (!P.some((u) => Math.floor(u.x / F) === a && Math.floor(u.z / F) === c)) return;
        // Höhe der Fahrbahn: Brücken oben, Tunnel unten, sonst vom freien Gelände aus fortgesetzt
        const lo = P.map((u) => gh(u.x, u.z, -50)), hi = P.map((u) => gh(u.x, u.z, Infinity)), Y = new Array(N);
        if (w.flags & 2) for (let i = 0; i < N; i++) Y[i] = hi[i];
        else if (w.flags & 4) { // zwei Röhren übereinander: die nehmen, die an die Stelle davor anschließt, sonst zählte immer der Boden der unteren
          const mitte = P.map((u, i) => gh(u.x, u.z, lo[i] + 5.5)), zwei = mitte.map((v, i) => v - lo[i] > 0.6 && hi[i] - v > 0.6), i0 = Math.max(0, zwei.indexOf(false)), wahl = (i, v) => (zwei[i] && Math.abs(mitte[i] - v) < Math.abs(lo[i] - v) ? mitte[i] : lo[i]); Y[i0] = lo[i0]; for (let i = i0 + 1; i < N; i++) Y[i] = wahl(i, Y[i - 1]); for (let i = i0 - 1; i >= 0; i--) Y[i] = wahl(i, Y[i + 1]); }
        else { const frei = lo.findIndex((v, i) => hi[i] - v < 0.5), i0 = Math.max(0, frei); Y[i0] = frei < 0 ? gh(P[0].x, P[0].z, erde(P[0].x, P[0].z) + 0.2) : lo[i0]; // ganz unter einer Brücke oder über einem Tunnel: Höhe des Geländes
          for (let i = i0 + 1; i < N; i++) Y[i] = gh(P[i].x, P[i].z, Y[i - 1]); for (let i = i0 - 1; i >= 0; i--) Y[i] = gh(P[i].x, P[i].z, Y[i + 1]); }
        T.laneOffsets(w, (l & 1) === 1).forEach((o, spur, alle) => P.forEach((u, i) => {
          if (Math.floor(u.x / F) !== a || Math.floor(u.z / F) !== c || !inBonn(u.x, u.z)) return; const x = u.x - u.tz * o, z = u.z + u.tx * o, y = Y[i], h = q.city.pushOutCircle(x, z, R, y); if (!h) return;
          let was = 'Wand', d0 = 1; for (const f of q.city.chunksNear(x, z, 4)) for (const k of f.colliders) { const d = Math.hypot(k.x - x, k.z - z) - k.r; if (d < d0 && (k.y ?? 0) + k.h > y && (k.y ?? 0) < y + 1.6) { d0 = d; was = k.pole?.kind ?? (k.br ? 'Möbel' : 'fest') + ` ${k.r.toFixed(2)}/${k.h.toFixed(1)}`; } }
          if (was === 'Wand' && !q.bonn.town.push(x, z, R, y)) return; // nur ein Zug oder die Schranke am Bahnübergang
          out.push({ x: +x.toFixed(1), z: +z.toFixed(1), tief: +Math.hypot(h.x, h.z).toFixed(2), was, name: w.name, cls: w.cls, flags: w.flags, w: w.w, l, spur, spuren: alle.length, m: net.at(l, e.len / 2) });
        }));
      });
      return out;
    }, [a, c, FELD, R]), r = await Promise.race([lauf.catch((e) => String(e)), new Promise((ok) => { uhr = setTimeout(() => ok('keine Antwort'), 90000); })]); clearTimeout(uhr);
    if (!Array.isArray(r)) { // Seite hängt: neue Seite, Feld höchstens dreimal versuchen
      const v = (versuch.get(feld) ?? 0) + 1; versuch.set(feld, v); console.log(`Feld ${feld}: ${r.slice(0, 120)} (Versuch ${v})`); if (v > 2) throw new Error(`Feld ${feld} lässt sich nicht prüfen`); offen.push(feld); void p.close().catch(() => {}); p = await seite(); continue;
    }
    funde.push(...r); n++; if (n % 40 === 0) console.log(`${n}/${felder.length} Felder, ${funde.length} Funde, ${Math.round((Date.now() - t0) / 1000)} s`);
  }
}));
await b.close();
const zu = new Map(), stellen = [], eng = new Map(); for (const f of funde) if (f.tief >= TIEF) { const e = eng.get(f.l) ?? { m: f.m, spuren: new Set(), n: f.spuren, tief: 0 }; e.spuren.add(f.spur); e.tief = Math.max(e.tief, f.tief); eng.set(f.l, e); }
for (const [l, e] of eng) if (e.spuren.size >= e.n) zu.set(l, e.m); // ist eine von mehreren Spuren frei, weicht der Verkehr aus
for (const f of funde) { const o = stellen.find((q) => q.was === f.was && Math.hypot(q.x - f.x, q.z - f.z) < 14); if (o) { o.n++; if (f.tief > o.tief) Object.assign(o, f); } else stellen.push({ ...f, n: 1 }); }
stellen.sort((p, q) => p.cls - q.cls || q.tief - p.tief); console.log(`${funde.length} Punkte an ${stellen.length} Stellen, ${zu.size} Stücke mit mehr als ${TIEF} m`);
for (const q of stellen.filter((q) => q.tief >= TIEF || q.cls < 5)) console.log(`${zu.has(q.l) ? 'ZU ' : ''}${q.x},${q.z} n${q.n} Klasse ${q.cls}${q.flags & 6 ? (q.flags & 2 ? ' Brücke' : ' Tunnel') : ''} ${q.w / 10} m Spur ${q.spur + 1}/${q.spuren} tief ${q.tief} ${q.was} ${q.name}`);
if (!ausschnitt || schreiben) {
  const datei = new URL('./gesperrt.json', import.meta.url), hier = ([x, z]) => boxen.some(([a, c, e, g]) => x > a - RAND && z > c - RAND && x < e + RAND && z < g + RAND), alt = ausschnitt ? JSON.parse(fs.readFileSync(datei, 'utf8')).filter((q) => !hier(q)) : [];
  const liste = [...alt, ...[...zu.values()].map((m) => [Math.round(m.x), Math.round(m.z), Math.round((Math.atan2(m.tx, m.tz) / (Math.PI * 2)) * 256) & 255]).filter((q) => !ausschnitt || hier(q))].sort((p, q) => p[0] - q[0] || p[1] - q[1]); fs.writeFileSync(datei, `[\n${liste.map((q) => JSON.stringify(q)).join(',\n')}\n]\n`); console.log('gesperrt.json geschrieben');
}
