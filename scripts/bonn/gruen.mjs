/**
 * Liest aus dem amtlichen Infrarot-Luftbild (Geobasis NRW, dl-de/zero-2-0), was in Höfen und Gärten grün und was befestigt ist: Pflanzen werfen nahes Infrarot
 * zurück, Pflaster, Dächer und Autos nicht, auch im Schatten. Ergebnis je Block von 2 × 2 Kacheln eine Datei `gruen/<bx>_<bz>.gz` mit einem Byte je 0,5 m:
 * 1–250 = Pflanzenindex (NDVI; 125 = 0, 250 = 1), 255 = Wasserbecken, 0 = keine Daten. `gaerten.mjs` macht daraus Einfahrten, Terrassen, Hecken und Becken.
 * Aufruf (nach `sammeln.mjs`): node scripts/bonn/gruen.mjs <Datenordner>. Bilder landen in <Datenordner>/cir/ und nie im Projekt; ein zweiter Lauf lädt nur, was fehlt.
 */
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { E0, N0 } from './geo.mjs';
import { istKachel } from '../../src/bonn/gebiet.ts';

export const BLOCK = 496, FEIN = 0.5; const N = BLOCK / FEIN, W = N * 2;
/** Nachschlagen über alle Blöcke: Pflanzenindex an (x, z), 0 = keine Daten. Hält die zuletzt gebrauchten Blöcke. */
export function gruenLeser(dir, hoechstens = 40) {
  const da = new Map(); let lk = '', lb = null;
  const block = (bx, bz) => { const k = `${bx}_${bz}`; if (k === lk) return lb; let b = da.get(k); if (b === undefined) { const f = path.join(dir, 'gruen', `${k}.gz`); b = fs.existsSync(f) ? zlib.gunzipSync(fs.readFileSync(f)) : null; if (da.size >= hoechstens) da.delete(da.keys().next().value); da.set(k, b); } lk = k; lb = b; return b; };
  return (x, z) => { const bx = Math.floor(x / BLOCK), bz = Math.floor(z / BLOCK), b = block(bx, bz); return b ? b[Math.floor((z - bz * BLOCK) / FEIN) * N + Math.floor((x - bx * BLOCK) / FEIN)] : 0; };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { launchBrowser } = await import('../lib/browser.mjs'), dir = process.argv[2]; if (!dir) { console.log('Datenordner fehlt'); process.exit(1); }
  const ort = path.join(dir, 'cir'), ziel = path.join(dir, 'gruen'); fs.mkdirSync(ort, { recursive: true }); fs.mkdirSync(ziel, { recursive: true });
  // Blöcke mit Häusern
  const bloecke = new Set(); for (const f of fs.readdirSync(dir).filter((q) => /^bau_.*\.v8$/.test(q))) for (const h of v8.deserialize(fs.readFileSync(path.join(dir, f)))) if (istKachel(Math.floor(h.x / 248), Math.floor(h.z / 248))) for (const [a, b] of [[-30, -30], [30, -30], [-30, 30], [30, 30]]) bloecke.add(`${Math.floor((h.x + a) / BLOCK)}_${Math.floor((h.z + b) / BLOCK)}`);
  /** Bild vollständig auf der Platte? Ein abgebrochener Lauf hinterlässt halbe Dateien ohne Endmarke (FF D9). */
  const ganz = (k) => { const f = path.join(ort, `${k}.jpg`); if (!fs.existsSync(f)) return false; const b = fs.readFileSync(f); return b.length > 1000 && b.lastIndexOf(Buffer.from([0xff, 0xd9])) > b.length - 64; };
  /** Ergebnis vollständig? Nach einem Absturz des Rechners stehen in frisch geschriebenen Dateien nur Nullen: Kennung vorn und Länge hinten prüfen. */
  const fertig = (k) => { const f = path.join(ziel, `${k}.gz`); if (!fs.existsSync(f)) return false; const b = fs.readFileSync(f); return b.length > 1000 && b[0] === 0x1f && b[1] === 0x8b && b.readUInt32LE(b.length - 4) === N * N; };
  const liste = [...bloecke], fehlt = liste.filter((k) => !ganz(k)); console.log(`${liste.length} Blöcke, ${fehlt.length} Bilder fehlen`); let geladen = 0, schlecht = 0;
  await Promise.all([0, 1, 2, 3].map(async (teil) => {
    for (let i = teil; i < fehlt.length; i += 4) {
      const [a, b] = fehlt[i].split('_').map((v) => v * BLOCK), u = `https://www.wms.nrw.de/geobasis/wms_nw_dop?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=nw_dop_cir&STYLES=&CRS=EPSG:25832&BBOX=${a + E0},${N0 - b - BLOCK},${a + BLOCK + E0},${N0 - b}&WIDTH=${W}&HEIGHT=${W}&FORMAT=image/jpeg`; let gut = false;
      for (let n = 0; n < 3 && !gut; n++) { const r = await fetch(u).catch(() => null); const b = r?.ok && /jpeg/.test(r.headers.get('content-type')) ? await r.arrayBuffer().catch(() => null) : null; if (b) { fs.writeFileSync(path.join(ort, `${fehlt[i]}.jpg`), Buffer.from(b)); gut = ganz(fehlt[i]); if (!gut) await new Promise((f) => setTimeout(f, 1000)); } else await new Promise((f) => setTimeout(f, 3000 * (n + 1))); }
      if (gut) geladen++; else schlecht++; if ((geladen + schlecht) % 100 === 0) console.log(`${geladen} geladen, ${schlecht} fehlgeschlagen`);
    }
  }));
  const offen = liste.filter((k) => ganz(k) && (process.argv[3] === 'neu' || !fertig(k))), br = await launchBrowser();
  await Promise.all([0, 1, 2, 3, 4, 5].map(async (teil) => {
    const p = await br.newPage(); await p.setContent('<body></body>');
    for (let i = teil; i < offen.length; i += 6) {
      const t = await p.evaluate(async ([url, W, N]) => {
        const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = W; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, W, W).data, o = new Uint8Array(N * N);
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let nir = 0, r = 0, gr = 0; for (const q of [0, 1, W, W + 1]) { const k = ((j * 2) * W + i * 2 + q) * 4; nir += d[k]; r += d[k + 1]; gr += d[k + 2]; } o[j * N + i] = gr - r > 72 && gr > 1.4 * nir && gr > 380 ? 255 : Math.max(1, Math.min(250, Math.round(125 + (125 * (nir - r)) / (nir + r + 24)))); }
        let s = ''; for (let i = 0; i < o.length; i += 30000) s += String.fromCharCode(...o.subarray(i, i + 30000)); return btoa(s);
      }, [`data:image/jpeg;base64,${fs.readFileSync(path.join(ort, `${offen[i]}.jpg`)).toString('base64')}`, W, N]);
      fs.writeFileSync(path.join(ziel, `${offen[i]}.gz`), zlib.gzipSync(Buffer.from(t, 'base64'), { level: 6 }));
    }
  })); await br.close(); const leer = liste.filter((k) => !fertig(k)); console.log(`${geladen} geladen, ${schlecht} fehlgeschlagen, ${offen.length} ausgewertet, ${leer.length} Blöcke ohne Ergebnis${leer.length ? `: ${leer.join(' ')}` : ''}`); if (leer.length) process.exitCode = 1;
}
