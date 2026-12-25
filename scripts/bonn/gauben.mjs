/**
 * Dachgauben: Das amtliche Gebäudemodell kennt nur glatte Dächer, das Oberflächenmodell (1 m, Laser) zeigt die Gauben als Buckel darüber.
 * Je Dachfläche wird die Höhe über der Ebene entlang der Traufe abgetastet; schmale Buckel mit ebenem Dach daneben sind Gauben.
 */
import { toUtm } from './geo.mjs';

const H0 = 47, STEP = 0.25;
const drin = (r, x, z) => { let on = false; for (let i = 0, j = r.length - 3; i < r.length; j = i, i += 3) if (r[i + 2] > z !== r[j + 2] > z && x < ((r[j] - r[i]) * (z - r[i + 2])) / (r[j + 2] - r[i + 2]) + r[i]) on = !on; return on; };

/** Bauteile eines Hauses → [{ x, y, z (Fuß der Front auf der Dachfläche, m), nx, nz, b, h (Breite und Höhe, m), tan (Dachneigung) }]. */
export function gauben(teile, dom) {
  const out = [];
  for (const p of teile) for (const f of p.f) {
    if (f.t !== 'R') continue; const r = f.r[0], n = r.length / 3; let nx = 0, ny = 0, nz = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) { const a = j * 3, b = i * 3; nx += (r[a + 1] - r[b + 1]) * (r[a + 2] + r[b + 2]); ny += (r[a + 2] - r[b + 2]) * (r[a] + r[b]); nz += (r[a] - r[b]) * (r[a + 1] + r[b + 1]); }
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } const q = Math.hypot(nx, nz), tan = q / ny; if (!(tan > 0.45 && tan < 4)) continue;
    const dx = nx / q, dz = nz / q, ux = dz, uz = -dx; let a1 = -1e9, a0 = 1e9; for (let i = 0; i < n; i++) { const a = r[i * 3] * dx + r[i * 3 + 2] * dz; a1 = Math.max(a1, a); a0 = Math.min(a0, a); }
    // Traufe: alle Punkte am unteren Rand
    let u0 = 1e9, u1 = -1e9; for (let i = 0; i < n; i++) if (r[i * 3] * dx + r[i * 3 + 2] * dz > a1 - 0.25) { const u = r[i * 3] * ux + r[i * 3 + 2] * uz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
    const L = u1 - u0, tief = a1 - a0; if (L < 2.6 || tief < 2.2 || tief * tan < 1.9) continue;
    const ebene = (x, z) => r[1] - (nx * (x - r[0]) + nz * (z - r[2])) / ny, N = Math.floor(L / STEP), T = Math.min(3.4, tief - 0.9), prof = new Float32Array(N + 1), vorn = new Float32Array(N + 1), Ts = Math.floor((T - 0.5) / STEP);
    const rest = (u, t) => { const x = ux * u + dx * (a1 - t), z = uz * u + dz * (a1 - t); if (!drin(r, x, z)) return NaN; const [e, m] = toUtm(x, z); return dom.at(e, m) - H0 - ebene(x, z); };
    for (let i = 0; i <= N; i++) { let best = -9; const v = []; for (let k = 0; k <= Ts; k++) { const w = rest(u0 + i * STEP, 0.5 + k * STEP); v.push(w); } for (let k = 1; k < v.length - 1; k++) { const m = (v[k - 1] + v[k] + v[k + 1]) / 3; if (m > best) best = m; } prof[i] = best > -9 ? best : NaN; const k = v.findIndex((w) => w > best * 0.6); vorn[i] = 0.5 + Math.max(0, k) * STEP; }
    const werte = [...prof].filter((v) => v === v).sort((a, b) => a - b); if (werte.length < 8) continue; const grund = Math.max(-0.3, Math.min(0.2, werte[Math.floor(werte.length * 0.2)])); // glattes Dach daneben
    const sicher = out.length, rand = [];
    for (let i = 2; i < N - 1; i++) {
      const v = prof[i] - grund; if (!(v > 0.36) || !(prof[i] >= prof[i - 1] && prof[i] > prof[i + 1])) continue; if (v > 3) continue; // Baum oder Nachbar
      let l = i, m = i; while (l > 0 && prof[l - 1] - grund > v * 0.5) l--; while (m < N && prof[m + 1] - grund > v * 0.5) m++; const amRand = l <= 1 || m >= N - 1; if (amRand && (i < 3 || i > N - 3)) continue; // läuft in die Brandwand
      let tl = 9, tr = 9; for (let k = l; k >= Math.max(0, l - 6); k--) tl = Math.min(tl, prof[k] - grund); for (let k = m; k <= Math.min(N, m + 6); k++) tr = Math.min(tr, prof[k] - grund); if (amRand ? Math.min(tl, tr) > v * 0.6 : Math.max(tl, tr) > v * 0.7) continue;
      const roh = (m - l) * STEP; if (roh < 0.9 || roh > 9) continue; const b = Math.max(1.15, roh - 0.35); if (b > 2.4 && v < 0.65) continue; /* breite flache Abweichung: Fehler im Gebäudemodell */ const u = u0 + ((l + m) / 2) * STEP, t = Math.max(0.25, Math.min(1.6, vorn[i] - 0.25)), x = ux * u + dx * (a1 - t), z = uz * u + dz * (a1 - t); if (!drin(r, x - dx * 0.8, z - dz * 0.8)) continue;
      (amRand ? rand : out).push({ x, y: ebene(x, z), z, nx: dx, nz: dz, b: Math.min(b, L - 0.4), h: Math.max(1.2, Math.min(2.2, v * 1.15 + 0.15)), rest: v, tan }); i = m;
    }
    if (out.length > sicher) for (const g of rand) if (g.b < 2.2 && out.slice(sicher).every((o) => Math.hypot(o.x - g.x, o.z - g.z) > (o.b + g.b) / 2 + 0.3) && out.slice(sicher).some((o) => Math.abs(o.rest - g.rest) < o.rest * 0.45)) out.push(g); // neben einer sicheren Gaube auch die am Rand
  }
  return out;
}
