/**
 * Bäume aus der Luft: Oberflächenmodell minus Gelände (je 1 m, Geobasis NRW) ergibt die Höhe über dem Boden. Kronen sind örtliche Gipfel
 * darin, die nicht auf einem Haus liegen. So stehen auch auf Privat- und Bundesgrund die Bäume, die es wirklich gibt; das Baumkataster
 * kennt nur städtische. Ergebnis: Lage und Höhe. Am Kataster geeicht: 81 % der bekannten Bäume
 * gefunden, Höhe im Mittel 1 m daneben. Laub- und Nadelbäume unterscheidet das Verfahren nicht (Befliegung im Winter).
 */
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { istKachel } from '../../src/bonn/gebiet.ts';
import { toGame } from './geo.mjs';
import { dgmReader } from './quellen.mjs';
import { BIT, Raster } from './raster.mjs';

/** Höhe über dem Boden je Quadratmeter eines UTM-Kilometers, mit `M` Metern Rand. */
const M = 8, N = 1000 + 2 * M;
function hoehen(dom, dgm, e, n) {
  const h = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = e * 1000 + i - M, y = n * 1000 + j - M, d = dom.cell(x, y) - dgm.cell(x, y); h[j * N + i] = d > 0 && d < 60 ? d : 0; }
  return h;
}

/** Alle Kronen ab 2 m im Stadtgebiet: `[x, z, Höhe]` im Spielmaß, höchste zuerst (rund eine Minute mit sechs Prozessen, liegt danach in `kronen.v8`). */
export const kronen = (dir) => { const f = path.join(dir, 'kronen.v8'); return fs.existsSync(f) ? v8.deserialize(fs.readFileSync(f)) : []; };
export async function kronenSuchen(dir, R, n = 6) {
  if (fs.existsSync(path.join(dir, 'kronen.v8')) || !fs.existsSync(path.join(dir, 'dom'))) return kronen(dir);
  const files = fs.readdirSync(path.join(dir, 'dom')).filter((f) => f.endsWith('.tif')), out = [];
  await Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, bad) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { kronen: true, dir, files: files.filter((_, k) => k % n === i), box: [R.x0, R.z0, R.x1, R.z1], shared: R.shared } }); w.on('message', (l) => { for (const k of l) out.push(k); }); w.on('error', bad); w.on('exit', ok); })));
  out.sort((a, b) => b[2] - a[2] || a[0] - b[0] || a[1] - b[1]); fs.writeFileSync(path.join(dir, 'kronen.v8'), v8.serialize(out)); return out;
}
function suchen(dir, R, files) {
  const dom = dgmReader(path.join(dir, 'dom')), dgm = dgmReader(path.join(dir, 'dgm')), out = [];
  for (const f of files) {
    const [e, n] = f.slice(0, -4).split('_').map(Number), h = hoehen(dom, dgm, e, n), g = new Float32Array(N * N);
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; g[k] = (4 * h[k] + 2 * (h[k - 1] + h[k + 1] + h[k - N] + h[k + N]) + h[k - N - 1] + h[k - N + 1] + h[k + N - 1] + h[k + N + 1]) / 16; }
    for (let j = M; j < N - M; j++) for (let i = M; i < N - M; i++) {
      const k = j * N + i, v = g[k]; if (v < 2) continue; const r = Math.max(2, Math.min(5, 1.4 + v * 0.13)), q = Math.ceil(r); let top = true;
      for (let b = -q; b <= q && top; b++) for (let a = -q; a <= q; a++) if ((a || b) && a * a + b * b <= r * r) { const w = g[k + b * N + a]; if (w > v || (w === v && (b < 0 || (!b && a < 0)))) { top = false; break; } }
      if (!top) continue;
      let voll = 0, eben = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const w = h[k + b * N + a]; if (Math.abs(a) < 2 && Math.abs(b) < 2 && w > v * 0.5) voll++; if (a * a + b * b <= 9 && Math.abs(w - h[k]) < 0.22) eben++; }
      if (voll < 5 || eben > 11) continue; // Mast oder ebenes Dach
      const [x, z] = toGame(e * 1000 + i - M + 0.5, n * 1000 + j - M + 0.5); if (!istKachel(Math.floor(x / 248), Math.floor(z / 248))) continue; let haus = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (R.at(x + a * 1.2, z + b * 1.2) & BIT.haus) haus++;
      if (haus > 1 || R.at(x, z) & BIT.haus || (x > -9582 && x < -9494 && z > -365 && z < -318)) continue; // zuletzt der Alte Zoll: Dort fehlt die Bastion im Geländemodell
      out.push([x, z, Math.max(v, h[k])]);
    }
  }
  return out;
}
if (!isMainThread && workerData?.kronen) { const { dir, files, box, shared } = workerData; parentPort.postMessage(suchen(dir, new Raster(box, shared), files)); }
