/**
 * Bauteile an Bonner Wohnhäusern ab 1920 (`wohnhaus.bin` aus `scripts/blender/bonn_wohnhaus.py`): Rollladenfenster, Faschen, Klappläden, Haustüren,
 * Vordächer, Balkone, Treppenhausband, Terrassen, Garagentore. Was ein Haus bekommt, richtet sich nach Bauweise und Baujahr. Reine Rechnung wie `fassaden.ts`.
 */
import { type Sammler, type Stelle, type Teil, type Umgebung, type Wand, garagen, raster, werk, zufall } from './fassaden';
import { type House, Side, Style } from './format';

/** Nennmaße der Teile (m): Fenster der Nachkriegszeit, Altbaufenster am Klappladen, Türöffnung, bodentiefes Fenster, Treppenhausband, Garagentor. */
export const NENN_WOHN = { fenster: [1.42, 1.36], laden: [1, 1.52], tuer: [1.1, 2.25], tief: 1.9, treppe: [1.3, 2.8], tor: [2.5, 2.1] } as const;
const WEISS = 0xe9e7e0, BRUESTUNG = [WEISS, WEISS, 0x7f9cba, 0xc9b98a, 0x93a78d, 0xa8654a, 0xb9b5ab, 0x5f7488], STAEBE = [WEISS, 0x3a3e42, 0x3a3e42, 0x5c6a72, 0x7a3b30], BRETT = [0x7a4e2e, 0x5f3d26, WEISS, 0x8a5a36], FACHLADEN = [0x2f5a40, 0x2f5a40, 0x24483a, 0x3d6b4a, 0x7a2f28, 0x3f5470], TUCH = [0xc7803a, 0x3f6a4a, 0xb8443a, 0x3f5d86, 0xc9a23c];
const HOLZTUER = [0x5b3820, 0x6e4628, 0x43291a, WEISS, 0x2f4a3a, 0x7a2f28], ALTTUER = [0x8a5a30, 0x5b3820, 0x2f4a3a, 0x3f5470, 0x6d2c26], NEUTUER = [0x3a3e42, 0x3a3e42, 0x6b7074, WEISS, 0x5b3820], TOR = [WEISS, 0xd6d3c9, 0xb9bcb9, 0x6b4a30, 0x5f6b63, 0x3f444a];
const aus1 = <T>(l: readonly T[], w: number) => l[Math.min(l.length - 1, Math.floor(w * l.length))];

/** Bauzeit 0 bis 1948, 1 bis 1966, 2 bis 1983, 3 bis 2001, 4 danach. */
export const zeit = (h: House) => { const j = h.jahr || (h.style === Style.modern ? 1995 : h.style === Style.altbau || h.style === Style.fachwerk ? 1910 : 1962); return j < 1949 ? 0 : j < 1967 ? 1 : j < 1984 ? 2 : j < 2002 ? 3 : 4; };

/** Teile einer Wandfläche; `boden` = Geländehöhe (m) in Kachelmetern. Gehört zur Wand, die `schmuecken` begonnen hat (Garagen beginnen ihre eigene). */
export function wohnhaus(aus: Sammler, um: Umgebung, h: House, s: Stelle, v: Wand, boden: (x: number, z: number) => number) {
  const { st, L, H } = v, strasse = v.side === Side.strasse; if (H < 2.2) return;
  const { px, pz, put, frei, luft, garten } = werk(aus, um, h, s), w = (k: number) => zufall(h, k), farbig = (c: number, f: () => void) => { aus.farbe = c; f(); aus.farbe = 0; };
  if (st === Style.schuppen) { if (v.door) aus.wand(px(L / 2), h.base / 100 + 1.2, pz(L / 2), L / 2 + 1.2, s.nx, s.nz, [0.75, 0.74, 0.7]); if (v.door) farbig(aus1(TOR, w(60)), () => { const g = garagen(L), hoch = Math.min(2.25, H - 0.2); for (let k = 0; k < g.n; k++) { const u = g.a + (k + 0.5) * g.b; if (frei(u, 0.1, hoch, g.b * 0.4)) put(w(61) < 0.62 ? 'Garagentor-Schwing' : 'Garagentor-Sektional', u, 0, (g.b * 0.86) / NENN_WOHN.tor[0], hoch / NENN_WOHN.tor[1]); } }); return; }
  const fach = st === Style.fachwerk; if (!(fach || st === Style.altbau || st === Style.nachkrieg || st === Style.modern || st === Style.einfamilien) || L < 2.4 || H < 2.6) return;
  const r = raster(v), z = zeit(h), miet = r.cnt >= 3 || (r.cnt === 2 && L > 12 && st !== Style.einfamilien), grund = (u: number, o: number) => boden(px(u, o) - s.ox, pz(u, o) - s.oz) - h.base / 100, tuer = r.fenster.find((q) => q.tuer), belegt = new Set<string>(), nah = (q: { row: number; col: number }) => belegt.has(`${q.row},${q.col}`);

  // Balkone: am Mietshaus übereinander, zum Garten öfter als zur Straße; am Einfamilienhaus höchstens einer
  if (st !== Style.altbau && !fach && z > 0 && r.cnt > 1 && r.bw > 2.55 && r.up > 2.45 && w(strasse ? 62 : 63) < (strasse ? (miet ? 0.42 : 0.12) : miet ? 0.85 : 0.45) && !v.shop) {
    const jede = miet && r.nb > 4 ? 3 : r.nb > 2 && miet ? 2 : 99, los = Math.floor(w(64) * Math.min(jede, r.nb)), art = z === 4 ? 0.95 : w(65) + (z === 3 ? 0.15 : 0), teil: Teil = art < 0.42 ? 'Betonbalkon' : art < 0.7 ? 'Stabbalkon' : art < 0.9 ? 'Brettbalkon' : 'Glasbalkon', breit = teil === 'Betonbalkon' ? 2.75 : teil === 'Stabbalkon' ? 2.5 : teil === 'Brettbalkon' ? 2.9 : 3, farbe = teil === 'Stabbalkon' ? aus1(STAEBE, w(66)) : teil === 'Brettbalkon' ? aus1(BRETT, w(66)) : aus1(BRUESTUNG, w(66));
    for (let c = 0; c < r.nb; c++) {
      if (jede === 99 ? c !== los : c % jede !== los) continue; if (tuer && tuer.col === c) continue; const u = r.mg + (c + 0.5) * r.bw, sx = Math.min(1.1, (r.bw - 0.12) / breit, (2 * Math.min(u, L - u) - 0.1) / breit); if (sx < 0.72) continue;
      for (let k = 1; k < r.cnt; k++) {
        const y = r.gh + (k - 1) * r.up; if (y < 2.35 || !frei(u, y - 0.1, y + 2.35, 1.12) || !luft(u, 1.6, y - 0.4, 1.35) || grund(u, 1) > y - 2.1 || (v.low > 0.1 && y < v.low - 0.4)) continue;
        const q = r.fenster.find((f) => f.row === k && f.col === c); put('Balkontuer', u, y + 0.02, 1, Math.max(Math.min(1, (r.up - 0.3) / 2.25), q ? (q.y + q.h - y) / 2.25 : 0)); // deckt das gemalte Fenster ganz ab
         farbig(farbe, () => put(teil, u, y, sx)); belegt.add(`${k},${c}`);
      }
    }
  }
  // Terrasse am Garten, manchmal mit Markise
  if (!strasse && !v.shop && r.nb > 0 && r.bw > 2.5 && r.gh > 2.5 && z > 0 && v.low < 0.1 && w(67) < (st === Style.einfamilien ? 0.7 : miet ? 0.2 : 0.55)) {
    const c = Math.floor(w(68) * r.nb), u = r.mg + (c + 0.5) * r.bw, g = [grund(u - 1.3, 1.2), grund(u + 1.3, 1.2), grund(u, 2.4)];
    if (u > 1.5 && L - u > 1.5 && frei(u, 0.05, 2.3, 1.12) && garten(u, 1.2) && garten(u - 1.4, 2.4) && garten(u + 1.4, 2.4) && luft(u, 2.5, 0.5, 1.6) && Math.max(...g) < 0.04 && Math.min(...g) > -0.3) {
      put('Balkontuer', u, 0.03); farbig(aus1(TUCH, w(69)), () => { put('Terrasse', u, 0); if (w(70) < 0.45 && !belegt.has(`1,${c}`) && H > 3 && frei(u, 2.5, 2.8, 1.4)) put('Wohnmarkise', u, Math.min(2.85, H - 0.1)); }); belegt.add(`0,${c}`);
    }
  }
  const laeden = st === Style.altbau || fach ? v.seed / 255 > (fach ? 0.35 : 0.55) && strasse : z < 3 && w(71) < 0.14, faschen = !laeden && !fach && (z === 0 || st === Style.altbau) && w(72) < 0.75, rollo = !laeden && !faschen && !fach && st !== Style.modern && st !== Style.altbau && w(73) < 0.9, ladenfarbe = fach ? aus1(FACHLADEN, w(57)) : v.seed / 255 > 0.8 ? 0x3c5a46 : 0x6b4428, blumen = w(74) < (fach ? 0.5 : 0.3);
  for (const q of r.fenster) {
    if (nah(q) || !frei(q.u, q.y, q.y + q.h, q.w / 2)) continue; const wq = zufall(h, 80 + q.row * 13 + q.col);
    if (q.tuer) {
      if (q.w < 0.95 || q.h < 1.9) continue; const frisch = garten(q.u, 1.1) || luft(q.u, 1.2, 0.4, 0.9), sz = garten(q.u, 1) ? 1 : 0.4, teil: Teil = z === 0 || st === Style.altbau ? 'Haustuer-Kassette' : z === 4 || (z === 3 && w(75) < 0.4) ? 'Haustuer-Modern' : miet ? 'Haustuer-Alu' : 'Haustuer-Holz';
      farbig(aus1(teil === 'Haustuer-Kassette' ? ALTTUER : teil === 'Haustuer-Modern' ? NEUTUER : HOLZTUER, w(76)), () => put(teil, q.u, 0, q.w / NENN_WOHN.tuer[0], q.h / NENN_WOHN.tuer[1], sz)); const oben = q.h + 0.17, platz = r.gh - oben + (r.cnt > 1 ? 0.7 : 0), kopf = H - oben;
      if (frisch && z !== 0 && w(77) < 0.72 && kopf > 0.75) { const vor: Teil = z >= 3 || w(78) < 0.25 ? 'Vordach-Glas' : miet || w(78) < 0.6 ? 'Vordach-Beton' : 'Vordach-Ziegel'; if (platz > (vor === 'Vordach-Beton' ? 0.15 : 0.7)) put(vor, q.u, oben, 1, 1, sz < 1 ? 0.8 : 1); } else if (frisch && z === 0 && w(77) < 0.35 && platz > 0.75 && kopf > 0.75) put('Vordach-Ziegel', q.u, oben, 0.95, 1, 0.8);
      const seite = r.bw - q.w / 2 - 0.75; if (teil === 'Haustuer-Kassette' && seite > 1.35 && w(79) < 0.5 && frei(q.u + 1.32, 1.2, 2.1, 0.35)) put('Gitterfenster', q.u + 1.32, 1.22); else if (teil === 'Haustuer-Holz' && seite > 1.45 && w(79) < 0.35 && frei(q.u - 1.38, 0.3, 2, 0.38)) put('Glasbausteinfeld', q.u - 1.38, 0.35);
      continue;
    }
    if (q.treppe) { farbig(WEISS, () => put(z < 3 && w(59) < 0.55 ? 'Treppenhaus-Glas' : 'Treppenhaus-Stahl', q.u, q.y, q.w / NENN_WOHN.treppe[0], q.h / NENN_WOHN.treppe[1])); continue; }
    if (q.h < 0.8) continue; const sx = q.w / NENN_WOHN.fenster[0], sy = q.h / NENN_WOHN.fenster[1], rand = r.bw - q.w;
    if (st === Style.modern && q.h > 1.9) { if (q.row && z > 2 && rand > 0.3 && w(58) < 0.85) farbig(aus1(STAEBE, w(66)), () => put('Franzbalkon', q.u, q.y - 0.02, q.w / NENN_WOHN.tief)); continue; }
    if (laeden) { if (!q.klein && rand > q.w * (fach ? 0.9 : 1) + 0.1) farbig(ladenfarbe, () => put('Klappladen', q.u, q.y, q.w / NENN_WOHN.laden[0], q.h / NENN_WOHN.laden[1])); }
    else if (faschen) { if (rand > 0.35) put('Faschenfenster', q.u, q.y, sx, sy); }
    else if (rollo || st === Style.modern) put(!q.klein && wq < 0.24 && st !== Style.modern ? 'Rollladenfenster-Halb' : 'Rollladenfenster', q.u, q.y, sx, sy);
    if (blumen && !q.klein && wq > 0.45 && wq < 0.75 && q.row) put('Geranienkasten', q.u, q.y, Math.min(1.1, q.w / 1.25));
    else if (miet && z > 0 && z < 4 && rand > 0.95 && wq > 0.93 && q.row && frei(q.u + q.w / 2 + 0.45, q.y + 0.4, q.y + 1.4, 0.35)) put('Satellitenschuessel', q.u + q.w / 2 + 0.47, q.y + 0.9);
  }
}
