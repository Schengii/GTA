/**
 * Bauteile der Bonner Ladenfronten (`laeden.bin` aus `scripts/blender/bonn_laeden.py`): Rahmen, Türen, Pfeiler, Schilder, Vordächer, Markisen, Ausleger und
 * was vor den Läden steht. Einteilung aus `laden.ts`, damit alles auf den Scheiben sitzt, die der Wand-Shader zeichnet. Reine Rechnung wie `fassaden.ts`.
 */
import { type Sammler, type Stelle, type Teil, type Umgebung, type Wand, raster, stuckfarbe, werk, zufall } from './fassaden';
import { type BonnTile, type Facade, Ground, type House, SHOPS, Side, Style, ZONE } from './format';
import { LADEN, type Laden, RAHMEN, eingangSeite, gestalt, kennfarbe, ladenzeile, scheiben } from './laden';

/** Nennmaße der Teile (m): Scheibe (Breite, Höhe), Pfeiler, Schildkasten, Tafel, Vordach und Markise. */
export const NENN_LADEN = { scheibe: [1.7, 2.6], pfeiler: [0.44, 2.75], schild: 6, tafel: 4.6, dach: 3 } as const;
/** So weit (m) vor der Ladentür steht man beim Eintreten. */
const TUER_VOR = 0.95;
type Art = (typeof SHOPS)[number];
/** Zeichen über der Straße je Ladenart; ohne Eintrag Leuchtkasten, runde Tafel oder Banner. */
const ZEICHEN: Partial<Record<Art, Teil>> = { baeckerei: 'Ausleger-Brezel', friseur: 'Ausleger-Schere', optiker: 'Ausleger-Brille', buch: 'Ausleger-Buch', cafe: 'Ausleger-Tasse', gaststaette: 'Ausleger-Krug', apotheke: 'Ausleger-Kreuz', juwelier: 'Ausleger-Uhr', blumen: 'Ausleger-Blume', fahrrad: 'Ausleger-Rad' };
/** Was vor dem Laden steht, der Reihe nach probiert: Teil, Wahrscheinlichkeit, halbe Breite und Tiefe (m). */
const DRAUSSEN: Partial<Record<Art, readonly (readonly [Teil, number, number, number])[]>> = {
  laden: [['Postkartenstaender', 0.4, 0.3, 0.7], ['Kundenstopper', 0.35, 0.35, 0.7]], baeckerei: [['Stehtisch-Imbiss', 0.5, 0.4, 0.8], ['Kundenstopper', 0.5, 0.35, 0.7]], kleidung: [['Kleiderstaender', 0.55, 0.7, 0.75], ['Kundenstopper', 0.2, 0.35, 0.7]],
  gaststaette: [['Strassencafe', 0.75, 0.95, 0.85], ['Buchskuebel', 0.5, 0.3, 0.6], ['Kundenstopper', 0.3, 0.35, 0.7]], cafe: [['Strassencafe', 0.9, 0.95, 0.85], ['Strassencafe', 0.6, 0.95, 0.85], ['Kundenstopper', 0.5, 0.35, 0.7]], imbiss: [['Stehtisch-Imbiss', 0.75, 0.4, 0.8], ['Stehtisch-Imbiss', 0.4, 0.4, 0.8]],
  friseur: [['Kundenstopper', 0.4, 0.35, 0.7]], kiosk: [['Pressestaender', 0.85, 0.6, 0.55], ['Kundenstopper', 0.4, 0.35, 0.7]], supermarkt: [['Obstauslage', 0.75, 0.9, 0.95], ['Obstauslage', 0.4, 0.9, 0.95]], buch: [['Buecherwagen', 0.8, 0.7, 0.8], ['Postkartenstaender', 0.4, 0.3, 0.7]],
  blumen: [['Blumentreppe', 0.95, 0.8, 0.95], ['Blumentreppe', 0.6, 0.8, 0.95]], schuhe: [['Kundenstopper', 0.3, 0.35, 0.7]], hotel: [['Buchskuebel', 0.9, 0.3, 0.6], ['Buchskuebel', 0.9, 0.3, 0.6]], technik: [['Kundenstopper', 0.3, 0.35, 0.7]], apotheke: [['Kundenstopper', 0.35, 0.35, 0.7]],
};
/** Beläge, auf denen etwas vor dem Laden stehen darf (keine Fahrbahn). */
const GEHWEG: ReadonlySet<number> = new Set([...ZONE, Ground.gehasphalt, Ground.platten, Ground.pflaster, Ground.beton, Ground.grund]);
const hex = (c: readonly number[], hell = 0) => c.reduce((a, v) => (a << 8) | Math.round(Math.min(1, v + hell) ** (1 / 2.2) * 255), 0) || 1;

const HAUS: ReadonlySet<number> = new Set([Style.gruenderzeit, Style.altbau, Style.nachkrieg, Style.modern, Style.buero, Style.prunk, Style.fachwerk]);
/** Läden, wo die Karte keinen kennt: Waren einer Einkaufsstraße, häufige zuerst. */
const WAREN: readonly Art[] = ['kleidung', 'laden', 'schuhe', 'kleidung', 'cafe', 'laden', 'gaststaette', 'technik', 'optiker', 'kleidung', 'baeckerei', 'buch', 'laden', 'juwelier', 'friseur', 'imbiss'];
/**
 * In der Fußgängerzone hat fast jedes Haus unten einen Laden, OpenStreetMap kennt aber nicht alle. Häuser ohne Namen und ohne Laden bekommen einen an ihrer
 * längsten Wand vor dem Pflaster der Zone, wenn es in der Nähe schon zwei Läden gibt.
 */
export function zonenLaeden(t: BonnTile, um: Umgebung): Map<Facade, [number, number][]> {
  const neu = new Map<Facade, [number, number][]>(), da: [number, number][] = []; for (const h of t.houses) for (const f of h.facades) for (const [s] of f.shops) da.push([f.x + (f.dx * s) / 10000, f.z + (f.dz * s) / 10000]); if (da.length < 2) return neu;
  const nah = (x: number, z: number) => da.filter(([a, b]) => Math.hypot(a - x, b - z) < 4500).length >= 2, art = (h: House, k: number) => SHOPS.indexOf(WAREN[(h.seed * 5 + (h.seed >> 3) + k) % WAREN.length]);
  for (const h of t.houses) {
    if (!HAUS.has(h.style) || h.name || h.eave - h.base < 550) continue; let k = 0;
    for (const f of h.facades) { // Rückwände der Arkaden
      if (f.side !== (Side.strasse | Side.innen) || f.shops.length) continue; const p = f.polys[0], a = Math.min(...p.filter((_, i) => !(i % 2))), b = Math.max(...p.filter((_, i) => !(i % 2))), hoch = Math.max(...p.filter((_, i) => i % 2)) - h.base; if (b - a < 300 || hoch < 330 || hoch > 900) continue;
      const s = (a + b) / 2, x = f.x + (f.dx * s) / 10000, z = f.z + (f.dz * s) / 10000; if (!GEHWEG.has(um.boden(x - f.dz / 100, z + f.dx / 100)) || !nah(x, z)) continue; k += 7; neu.set(f, [[Math.round(s - a), art(h, k)]]);
    }
    if (h.facades.some((f) => f.shops.length)) continue; let best: Facade | null = null, lang = 360, von = 0;
    for (const f of h.facades) for (const p of f.polys) {
      if ((f.side & 3) !== Side.strasse || f.side & Side.innen) continue; let a = Infinity, b = -Infinity, y = Infinity; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); y = Math.min(y, p[i + 1]); } if (b - a <= lang || y > h.base + 120) continue;
      const vor = (k: number, o: number) => { const s = a + (b - a) * k; return ZONE.has(um.boden(f.x + (f.dx * s - f.dz * o) / 10000, f.z + (f.dz * s + f.dx * o) / 10000)); }; if ([0.2, 0.5, 0.8].some((k) => !vor(k, 120) || !vor(k, 280))) continue; best = f; lang = b - a; von = a;
    }
    if (!best) continue; const mx = best.x + (best.dx * (von + lang / 2)) / 10000, mz = best.z + (best.dz * (von + lang / 2)) / 10000; if (!nah(mx, mz)) continue;
    const n = lang > 1500 ? 2 : 1; neu.set(best, Array.from({ length: n }, (_, i): [number, number] => [Math.round((lang * (i + 0.5)) / n), art(h, i * 7 + Math.round(lang / 40))]));
  }
  return neu;
}

/** Teile einer Ladenzeile; `boden` = Geländehöhe (m) in Kachelmetern. Beginnt eine eigene Wand. */
export function ladenfront(aus: Sammler, um: Umgebung, h: House, s: Stelle, v: Wand, list: readonly Laden[], wand: readonly number[], boden: (x: number, z: number) => number) {
  if (!list.length || v.side !== Side.strasse || v.H < 3.2) return;
  const { L, H, st } = v, r = raster(v), gh = r.gh, { px, pz, put, da, frei, luft } = werk(aus, um, h, s), farbe = stuckfarbe(st, wand), base = h.base / 100, alt = st === Style.gruenderzeit || st === Style.prunk || st === Style.altbau || st === Style.fachwerk, nachkrieg = st === Style.nachkrieg || st === Style.buero, side = eingangSeite(L, v.door, v.seed, list.length), [la, lb] = ladenzeile(L, side);
  aus.wand(px(L / 2), base + gh / 2, pz(L / 2), Math.hypot(L, gh) / 2 + 1.6, s.nx, s.nz, farbe);
  const farbig = (c: number, f: () => void) => { aus.farbe = c; f(); aus.farbe = 0; }, grund = (u: number, o: number) => boden(px(u, o) - s.ox, pz(u, o) - s.oz) - base;
  const geh = (u: number, o: number) => GEHWEG.has(um.boden((px(u, o) - s.ox) * 100, (pz(u, o) - s.oz) * 100));
  const band = gh - LADEN.band, hoch = Math.min(band - 0.12, LADEN.hoch), sy = hoch / NENN_LADEN.scheibe[1], w = (k: number) => zufall(h, k);
  // Pfeiler an den Grenzen der Läden und am Rand
  const pf: Teil = nachkrieg ? 'Frontpfeiler-Platten' : 'Frontpfeiler', pfosten = (a: number, b: number) => { const u = (a + b) / 2; if (b - a > 0.12 && frei(u, 0.2, band, (b - a) / 2 - 0.02)) put(pf, u, 0, (b - a) / NENN_LADEN.pfeiler[0], (band - 0.01) / NENN_LADEN.pfeiler[1]); };
  const P = LADEN.pfeiler; pfosten(side < 0 ? la - 0.02 : 0.02, la + P); pfosten(lb - P, side > 0 ? lb + 0.02 : L - 0.02); for (let i = 1; i < list.length; i++) pfosten(list[i].a - P, list[i].a + P);
  // Eingang zu den Wohnungen
  if (side) { const u = side < 0 ? LADEN.rand + LADEN.eingang / 2 : L - LADEN.rand - LADEN.eingang / 2, ho = Math.min(2.3, gh - 0.5); if (frei(u, 0.1, ho, 0.5)) farbig([0x5b3820, 0x3a3e42, 0xe9e7e0, 0x2f4a3a][v.seed / 255 < 0.3 ? 0 : v.seed / 255 < 0.55 ? 1 : v.seed / 255 < 0.8 ? 2 : 3], () => put(alt ? 'Haustuer-Kassette' : 'Haustuer-Holz', u, 0, 0.94, ho / 2.25, 0.4)); }
  // Gesims über dem Laden, wo kein Stuckgurt sitzt
  if (H > gh + 1 && st !== Style.gruenderzeit && st !== Style.prunk && w(100) < (alt ? 0.8 : 0.45) && frei(L / 2, gh - 0.25, gh, L / 2 - 0.15)) put('Frontgesims', L / 2, gh, L - 0.04);
  const dachweit = nachkrieg && w(101) < 0.42 && !(v.low > 0.1), marke = w(102); // Kragdach läuft über alle Läden des Hauses
  for (const q of list) {
    const m = scheiben(q, gh), g = gestalt(q.art, q.va), art = SHOPS[q.art - 1], uw = q.b - q.a, mitte = (q.a + q.b) / 2, z = (k: number) => zufall(h, 110 + q.i * 17 + k), kf = kennfarbe(q.art, q.va), rahmen = hex(RAHMEN[g.rahmen]), sx = m.w / NENN_LADEN.scheibe[0], uPane = (c: number) => q.a + P + (c + 0.5) * m.w, ganz = frei(mitte, 0.3, band, uw / 2 - 0.3);
    if (!frei(mitte, 0.5, band, 0.4)) continue;
    farbig(rahmen, () => {
      for (let c = 0; c < m.n; c++) { const u = uPane(c); if (!frei(u, 0.3, hoch, m.w / 2 - 0.06)) continue; put(c === m.tuer ? (g.nische ? 'Ladennische' : g.rahmen === 2 ? 'Ladentuer-Holz' : 'Ladentuer-Metall') : g.rahmen === 2 ? 'Ladenfenster-Holz' : g.rahmen === 3 ? 'Ladenfenster-Stein' : 'Ladenfenster-Metall', u, 0, sx, sy); }
    });
    // Begehbar, wo man eben vom Gehweg hineinkommt
    { const u = uPane(m.tuer), y = grund(u, TUER_VOR); if (frei(u, 0.3, hoch, m.w / 2 - 0.06) && geh(u, TUER_VOR) && Math.abs(y) < 0.6 && luft(u, TUER_VOR, 0.6 + Math.max(0, y), 0.35)) aus.tueren.push({ x: px(u, TUER_VOR), z: pz(u, TUER_VOR), nx: s.nx, nz: s.nz, y: base + y, art: q.art, va: q.va }); }
    // Schild und seine Beleuchtung
    if (ganz) {
      if (g.schild === 0 || g.schild === 3) put('Schildkasten', mitte, band, (uw - 0.04) / NENN_LADEN.schild); else if (g.schild === 2) farbig(hex(kf, 0.05), () => put('Schildtafel', mitte, band, (Math.min(uw - 0.7, LADEN.schrift) + 0.4) / NENN_LADEN.tafel));
      if (g.schild > 0 && g.schild < 3 && alt && z(1) < 0.6) for (const k of uw > 5 ? [-0.3, 0, 0.3] : [-0.22, 0.22]) put('Schwanenhals', mitte + k * Math.min(uw, 5), gh - LADEN.bandOben + 0.06);
    }
    const vorn = [0.2, 0.5, 0.8].every((k) => geh(q.a + uw * k, 0.9)), hoehe = (o: number) => Math.max(grund(mitte - uw * 0.3, o), grund(mitte + uw * 0.3, o)), stoff = hex(kf[0] + kf[1] + kf[2] > 1.2 || kf[0] + kf[1] + kf[2] < 0.13 ? [[0.42, 0.03, 0.035], [0.02, 0.12, 0.07], [0.02, 0.07, 0.17], [0.5, 0.2, 0.03]][q.va % 4] : kf, 0.03);
    // Kragdach, sonst Markise (offen oder eingefahren)
    const breit = uw - 0.1; let weit = false;
    if (dachweit) { if (ganz && luft(mitte, 1.2, hoch, uw / 2 - 0.2)) { put('Ladenvordach', mitte, hoch - 0.01, uw / NENN_LADEN.dach, 0.8, vorn ? 1 : 0.6); weit = true; } }
    else if (ganz && art !== 'bank' && art !== 'arzt' && marke < 0.62) { const auf = vorn && z(2) < (art === 'cafe' || art === 'gaststaette' || art === 'blumen' || art === 'juwelier' || art === 'optiker' ? 0.75 : 0.42) && band - 0.72 - hoehe(1.2) > 2.02 && luft(mitte, 1.5, 2.2, uw / 2 - 0.2); farbig(stoff, () => put(auf ? 'Ladenmarkise-Weit' : 'Markisenkasten', mitte, hoch, breit / NENN_LADEN.dach)); weit = auf; }
    // Ausleger neben dem Schild, das Banner am ersten Stock
    const zeichen = ZEICHEN[art], ua = q.i % 2 ? q.a + 0.3 : q.b - 0.3, ya = gh + 0.05 + (weit ? 0.12 : 0), platz = H - ya > 0.75 && luft(ua, 1, ya - 0.3, 0.2) && da(ua, ya - 0.3) && da(ua, ya + 0.45) && ya - 0.35 - hoehe(0.6) > 2.5, voll = [0.1, 0.3].some((d) => r.fenster.some((f) => f.row && Math.abs(f.u - ua) < f.w / 2 + d && f.y < ya + 0.5 && f.y + f.h > ya - 0.3));
    if (platz && !voll && z(3) < 0.72) farbig(hex(zeichen === 'Ausleger-Blume' ? [0.6, 0.06, 0.1] : kf, 0.02), () => { if (zeichen && z(4) < 0.85) put(zeichen, ua, ya + 0.05); else if (!zeichen && r.cnt > 2 && r.up > 2.6 && z(4) < 0.22 && da(ua, ya + 3.4)) put('Ausleger-Fahne', ua, gh + 1.9); else put(alt && z(5) < 0.6 ? 'Ausleger-Rund' : 'Ausleger-Kasten', ua, ya + 0.05); });
    // Aushang und Geldautomat
    const seite = uPane(m.tuer) - m.w / 2; if ((art === 'gaststaette' || art === 'hotel') && q.a + P < seite - 0.6 && z(6) < 0.7) put('Speisekarte', q.i ? q.a : q.a + 0.1, 0, 0.9, 1, 1, 0.1);
    if (art === 'bank' && m.n > 1 && geh(uPane(m.n - 1), 0.8)) farbig(hex(kf), () => put('Geldautomat-Wand', uPane(m.tuer ? 0 : m.n - 1), 0, 1, 1, 1, 0.08));
    // Vor dem Laden: nur auf dem Gehweg, nie vor der Tür
    const plaetze = [...Array(m.n).keys()].filter((c) => c !== m.tuer).map(uPane); let nr = 0;
    for (const [teil, wk, halb, tief] of DRAUSSEN[art] ?? []) {
      if (z(10 + nr++) > wk || !plaetze.length) continue; const u = plaetze.splice(Math.floor(z(20 + nr) * plaetze.length), 1)[0]; if (u - halb < q.a - 0.1 || u + halb > q.b + 0.1) continue;
      if (![-halb, 0, halb].every((d) => geh(u + d, tief) && geh(u + d, 0.35)) || !geh(u, tief + 0.9) || !luft(u, tief * 0.6, 0.6, halb)) continue; const gs = [grund(u - halb, 0.5), grund(u + halb, 0.5), grund(u, tief)], y = Math.min(...gs); if (Math.max(...gs) - y > 0.12 || Math.abs(y) > 0.9) continue;
      farbig(teil === 'Strassencafe' ? hex([0.45, 0.05, 0.05]) : stoff, () => put(teil, u, y, 1, 1, 1, 0.12));
      // Schirm über den Tischen, wo keine Markise hängt und die Gasse breit genug ist
      if (teil === 'Strassencafe' && !weit && z(40) < 0.6 && u - 1.4 > q.a - 0.3 && u + 1.4 < q.b + 0.3 && geh(u, 3.4) && geh(u, 4.6) && luft(u, 3, 2.5, 1.4)) farbig(stoff, () => put('Cafeschirm', u, Math.min(y, grund(u, 1.65)), 1, 1, 1, 1.6));
    }
  }
}
