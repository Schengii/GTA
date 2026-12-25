/**
 * Bäume aus der Luft: Oberflächenmodell minus Gelände (je 1 m, Geobasis NRW) ergibt die Höhe über dem Boden. Kronen sind örtliche Gipfel
 * darin, die nicht auf einem Haus liegen. So stehen auch auf Privat- und Bundesgrund die Bäume, die es wirklich gibt; das Baumkataster
 * kennt nur städtische. Ergebnis: Lage und Höhe. Am Kataster geeicht: 81 % der bekannten Bäume
 * gefunden, Höhe im Mittel 1 m daneben. Laub- und Nadelbäume unterscheidet das Verfahren nicht (Befliegung im Winter).
 */
import fs from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import { toGame } from './geo.mjs';
import { dgmReader } from './quellen.mjs';
import { BIT } from './raster.mjs';

/** Höhe über dem Boden je Quadratmeter eines UTM-Kilometers, mit `M` Metern Rand. */
const M = 8, N = 1000 + 2 * M;
function hoehen(dom, dgm, e, n) {
  const h = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = e * 1000 + i - M, y = n * 1000 + j - M, d = dom.cell(x, y) - dgm.cell(x, y); h[j * N + i] = d > 0 && d < 60 ? d : 0; }
  return h;
}

/** Alle Kronen ab 2 m in den geladenen Kilometern: `[x, z, Höhe]` im Spielmaß, höchste zuerst (rund eine Minute, liegt danach in `kronen.v8`). */
export function kronen(dir, R) {
  const fertig = path.join(dir, 'kronen.v8'); if (fs.existsSync(fertig)) return v8.deserialize(fs.readFileSync(fertig));
  const dom = dgmReader(path.join(dir, 'dom')), dgm = dgmReader(path.join(dir, 'dgm')), out = [];
  if (!fs.existsSync(path.join(dir, 'dom'))) return out;
  for (const f of fs.readdirSync(path.join(dir, 'dom'))) {
    const [e, n] = f.slice(0, -4).split('_').map(Number), h = hoehen(dom, dgm, e, n), g = new Float32Array(N * N);
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; g[k] = (4 * h[k] + 2 * (h[k - 1] + h[k + 1] + h[k - N] + h[k + N]) + h[k - N - 1] + h[k - N + 1] + h[k + N - 1] + h[k + N + 1]) / 16; }
    for (let j = M; j < N - M; j++) for (let i = M; i < N - M; i++) {
      const k = j * N + i, v = g[k]; if (v < 2) continue; const r = Math.max(2, Math.min(5, 1.4 + v * 0.13)), q = Math.ceil(r); let top = true;
      for (let b = -q; b <= q && top; b++) for (let a = -q; a <= q; a++) if ((a || b) && a * a + b * b <= r * r) { const w = g[k + b * N + a]; if (w > v || (w === v && (b < 0 || (!b && a < 0)))) { top = false; break; } }
      if (!top) continue;
      let voll = 0, eben = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const w = h[k + b * N + a]; if (Math.abs(a) < 2 && Math.abs(b) < 2 && w > v * 0.5) voll++; if (a * a + b * b <= 9 && Math.abs(w - h[k]) < 0.22) eben++; }
      if (voll < 5 || eben > 11) continue; // Mast oder ebenes Dach
      const [x, z] = toGame(e * 1000 + i - M + 0.5, n * 1000 + j - M + 0.5); let haus = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (R.at(x + a * 1.2, z + b * 1.2) & BIT.haus) haus++;
      if (haus > 1 || R.at(x, z) & BIT.haus || (x > -9582 && x < -9494 && z > -365 && z < -318)) continue; // zuletzt der Alte Zoll: Dort fehlt die Bastion im Geländemodell
      out.push([x, z, Math.max(v, h[k])]);
    }
    dom.tiles.clear(); if (dgm.tiles.size > 6) dgm.tiles.clear();
  }
  out.sort((a, b) => b[2] - a[2]); fs.writeFileSync(fertig, v8.serialize(out)); return out;
}
