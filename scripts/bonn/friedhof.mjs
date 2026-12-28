/**
 * Friedhöfe für `orte.mjs`: Grabreihen längs der Wege, Brunnen, Tore, Kreuze und Grabkapellen. Flächen, Wege, Tore, Wasserhähne, Ehrenmale und Mausoleen stammen aus OpenStreetMap;
 * die einzelnen Gräber kennt die Karte nicht. Sie stehen in Reihen gleichlaufend zum nächsten Weg, am Hang in Einzelreihen, mit Lücken, wie es die Luftbilder zeigen.
 */
import { GRANIT } from '../../src/bonn/friedhof.ts';
import { Ground as G, ThingKind } from '../../src/bonn/format.ts';

const GRUEN = new Set([G.rasen, G.wiese, G.wald, G.beet, G.gebuesch, G.efeu, G.garten, G.erde]);
/** Friedhöfe des 18. und 19. Jahrhunderts (alte Grabmale) und Anteil alter Reihen auf gemischten Friedhöfen, nach Kennung in OpenStreetMap. */
const ALT = { 143027776: 0.96, 32515202: 0.8, 91280909: 0.8, 50915750: 1, 127568064: 0.7, 46491623: 0.6, 98281315: 0.8, 112167288: 0.8, 43815479: 0.5, 25820303: 0.35, 26687208: 0.25, 39071328: 0.06 };
/** Ohne Gräber: Gedenkstätte, Mausoleum mit Park, Teilflächen eines schon enthaltenen Friedhofs. */
const OHNE = new Set([59511134, 307622230, 998230948, 998230949]);
const MAX_HANG = 0.45; // Höhenunterschied (m) längs einer Reihe von 5,6 m

/** Linienzug ohne Zwischenpunkte, die weniger als `d` abweichen. */
const glatt = (p, d = 1.2) => { if (p.length < 3) return p; const [a, b] = [p[0], p[p.length - 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let w = 0, m = d; for (let i = 1; i < p.length - 1; i++) { const q = l < 0.1 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs((p[i][0] - a[0]) * (b[1] - a[1]) - (p[i][1] - a[1]) * (b[0] - a[0])) / l; if (q > m) { m = q; w = i; } } return w ? [...glatt(p.slice(0, w + 1), d).slice(0, -1), ...glatt(p.slice(w), d)] : [a, b]; };

export function friedhoefe({ zaeune, D, ringe, belag, hoehe, frei, strasse, setze, ding, keinBaum, drin, amRand, rechteck, hash, zahl }) {
  const voll = new Set(), zelle = (x, z) => `${Math.floor(x * 2)}_${Math.floor(z * 2)}`;
  /** Rasterpunkte (0,4 m) eines Rechtecks: Mitte, Längsrichtung, halbe Länge, Tiefe von v0 bis v1. */
  const raster = (x, z, dx, dz, a, v0, v1) => { const l = []; for (let u = -a; u <= a + 0.01; u += 0.4) for (let v = v0; v <= v1 + 0.01; v += 0.4) l.push([x + dx * u - dz * v, z + dz * u + dx * v]); return l; };
  const wege = D.wege.filter((w) => /footway|path|service|track|pedestrian|steps|cycleway|living_street/.test(w.t.highway ?? '') && !w.t.tunnel), punkt = (f) => D.punkte.filter((p) => f(p.t));
  const hahn = punkt((t) => t.man_made === 'water_tap' || t.amenity === 'drinking_water' || t.amenity === 'water_point' || t.man_made === 'water_well'), tore = punkt((t) => t.barrier === 'gate'), kreuze = punkt((t) => t.man_made === 'cross' || t.historic === 'wayside_cross' || (t.historic === 'memorial' && /war_memorial|statue|stele/.test(t.memorial ?? '')) || /^Ehrenmal/.test(t.name ?? '')), gruefte = [...punkt((t) => /^Mausoleum/.test(t.name ?? '') || t.historic === 'tomb'), ...D.wege.filter((w) => w.zu && (/^Mausoleum/.test(w.t.name ?? '') || w.t.historic === 'tomb')).map((w) => ({ x: w.p[0][0], z: w.p[0][1], t: w.t }))], einzeln = punkt((t) => t.cemetery === 'grave');
  const liste = ringe.filter((f) => (f.t.landuse === 'cemetery' || f.t.amenity === 'grave_yard') && !OHNE.has(f.id)); let reihen = 0; const bericht = [];
  for (const f of liste) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of f.r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const im = (x, z) => x > x0 && x < x1 && z > z0 && z < z1 && drin(f.r, x, z), nah = (p) => p.x > x0 - 3 && p.x < x1 + 3 && p.z > z0 - 3 && p.z < z1 + 3, juedisch = f.t.religion === 'jewish' || /Jüdisch/.test(f.t.name ?? ''), alt = juedisch ? 0 : ALT[f.id] ?? 0.04, gruen = (x, z) => GRUEN.has(belag(x, z)), vor = reihen, h = (x, z, k) => hash(x, z, k);
    const strecken = []; for (const w of wege) { if (!w.p.some(([x, z]) => im(x, z))) continue; const p = glatt(w.p); for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 5 && (im(...a) || im(...b) || im((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))) strecken.push({ x: a[0], z: a[1], l, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }); } }
    { const q = rechteck(f.r); if (q && strecken.length < 3) strecken.push({ x: q.x - (q.c * q.a) / 2, z: q.z - (q.s * q.a) / 2, l: q.a, dx: q.c, dz: q.s, mitte: true }); }
    const abstand = (s, x, z) => { const u = Math.max(0, Math.min(s.l, (x - s.x) * s.dx + (z - s.z) * s.dz)); return Math.hypot(s.x + s.dx * u - x, s.z + s.dz * u - z); };
    // ---- Einzelstücke zuerst, die Reihen lassen ihnen Platz
    const sperre = (x, z, r) => { for (let a = -r; a <= r; a += 0.4) for (let b = -r; b <= r; b += 0.4) if (a * a + b * b <= r * r) voll.add(zelle(x + a, z + b)); };
    const zumWeg = (x, z) => { let s = null, d = 1e9; for (const q of strecken) { const e = abstand(q, x, z); if (e < d) { d = e; s = q; } } if (!s) return 0; const u = Math.max(0, Math.min(s.l, (x - s.x) * s.dx + (z - s.z) * s.dz)), a = s.x + s.dx * u - x, b = s.z + s.dz * u - z; return Math.hypot(a, b) < 0.3 ? Math.atan2(-s.dz, s.dx) : Math.atan2(a, b); };
    /** Freie grüne Stelle um einen Punkt der Karte (die Punkte liegen oft auf dem Weg). */
    const stelle = (x, z, r, weit = 7) => { for (let d = 0; d <= weit; d += 0.7) for (let k = 0; k < (d ? 12 : 1); k++) { const a = x + d * Math.cos(k * 0.5236), b = z + d * Math.sin(k * 0.5236); if (im(a, b) && gruen(a, b) && gruen(a + r * 0.8, b) && gruen(a - r * 0.8, b) && gruen(a, b + r * 0.8) && gruen(a, b - r * 0.8) && !voll.has(zelle(a, b)) && frei(a, b, r)) return [a, b]; } return null; };
    const einzel = (name, x, z, r, weit) => { const o = stelle(x, z, r, weit); if (!o) return false; const ry = zumWeg(...o); setze(name, ...o, ry); sperre(...o, r + 0.8); if (r > 1.5) keinBaum(...o, r); return true; };
    for (const p of gruefte) if (nah(p) && im(p.x, p.z)) einzel(/^Mausoleum/.test(p.t.name ?? '') ? 'Gruftkapelle' : 'Engelgrabmal', p.x, p.z, /^Mausoleum/.test(p.t.name ?? '') ? 2.8 : 1);
    const krieger = []; for (const p of kreuze) if (nah(p) && im(p.x, p.z)) { if (!juedisch) einzel('Friedhofskreuz', p.x, p.z, 2.1); if (/war_memorial/.test(p.t.memorial ?? '')) krieger.push([p.x, p.z]); }
    for (const p of einzeln) if (nah(p) && im(p.x, p.z) && h(p.x, p.z, 1) < 0.45) einzel('Engelgrabmal', p.x, p.z, 1, 4);
    let brunnen = 0; for (const p of hahn) if (nah(p) && im(p.x, p.z) && einzel('Friedhofsbrunnen', p.x, p.z, 1.3)) brunnen++;
    const gross = (x1 - x0) * (z1 - z0) * 0.6; if (!brunnen && !juedisch) for (const s of strecken) { if (brunnen > gross / 14000) break; if (h(s.x, s.z, 2) < 0.5 && einzel('Friedhofsbrunnen', s.x + s.dx * 3, s.z + s.dz * 3, 1.3)) brunnen++; }
    if (!juedisch && gross > 12000) { let n = 0; for (const s of [...strecken].sort((a, b) => h(a.x, a.z, 3) - h(b.x, b.z, 3))) { if (n > gross / 60000) break; if (s.l > 15 && einzel('Urnenwand', s.x + s.dx * s.l * 0.5, s.z + s.dz * s.l * 0.5, 2.9, 6)) n++; } }
    const kreuz = zaeune.kreuzungen(f.r).filter(([x, z], i, l) => !l.slice(0, i).some((q) => Math.hypot(q[0] - x, q[1] - z) < 4)), offen = [];
    for (const p of [...tore, ...kreuz.filter(([x, z]) => !tore.some((t) => Math.hypot(t.x - x, t.z - z) < 9)).map(([x, z]) => ({ x, z }))]) { // Tore stehen in der Einfriedung, die Flügel nach innen
      if (!nah(p) || amRand(f.r, p.x, p.z) > 4) continue; let e = null, d = 1e9; f.r.forEach(([ax, az], i) => { const [bx, bz] = f.r[(i + 1) % f.r.length], l = Math.hypot(bx - ax, bz - az); if (l < 0.5) return; const u = Math.max(0, Math.min(l, ((p.x - ax) * (bx - ax) + (p.z - az) * (bz - az)) / l)), q = Math.hypot(ax + ((bx - ax) * u) / l - p.x, az + ((bz - az) * u) / l - p.z); if (q < d) { d = q; e = [(bx - ax) / l, (bz - az) / l]; } });
      let n = [-e[1], e[0]]; if (!im(p.x + n[0] * 4, p.z + n[1] * 4)) n = [-n[0], -n[1]]; // Richtung nach innen
      if (strasse(p.x, p.z, 0.5) || voll.has(zelle(p.x, p.z)) || !frei(p.x + e[0] * 1.95, p.z + e[1] * 1.95, 0.4, { zaun: false }) || !frei(p.x - e[0] * 1.95, p.z - e[1] * 1.95, 0.4, { zaun: false }) || !frei(p.x, p.z, 1, { zaun: false, baum: false })) continue;
      offen.push([p.x, p.z, 2.15]); setze('Friedhofstor', p.x, p.z, Math.atan2(-n[0], -n[1])); sperre(p.x, p.z, 3); for (const s of [3.4, -3.4]) { const a = p.x + e[0] * s - n[0] * 0.6, b = p.z + e[1] * s - n[1] * 0.6; if (frei(a, b, 0.6, { zaun: false }) && !strasse(a, b, 0.6)) { setze('Friedhofsschild', a, b, Math.atan2(-n[0], -n[1])); break; } }
    }
    let rand = 0; { const k = h(x0, z0, 9), A = zaeune.art; rand = zaeune.ziehe(f.r, juedisch || (ALT[f.id] ?? 0) >= 0.5 ? A.mauer(1.7, 2) : k < 0.42 ? A.hecke(1.5) : k < 0.8 ? A.matte(1.4) : A.stab(1.4), [...offen, ...kreuz.map(([x, z, b]) => [x, z, b + 0.4])]); }
    // ---- Reihen
    /** Platz für eine Reihe: Mitte des Rückgrats, Längsrichtung, Tiefe nach vorn und hinten. */
    const passt = (s, x, z, dx, dz, a, v0, v1, weg) => {
      if (!im(x, z) || strecken.some((q) => q !== s && !q.mitte && abstand(q, x, z) < Math.max(abstand(s, x, z) - 0.5, 0))) return false;
      if (Math.abs(hoehe(x + dx * a, z + dz * a) - hoehe(x - dx * a, z - dz * a)) > MAX_HANG || (v0 < -1 && Math.abs(hoehe(x - dz * v1, z + dx * v1) - hoehe(x - dz * v0, z + dx * v0)) > 1.2)) return false;
      const l = raster(x, z, dx, dz, a, v0, v1); if (l.some(([p, q]) => voll.has(zelle(p, q)))) return false; for (const u of [-a, 0, a]) for (const v of [v0 - weg, 0, v1 + weg]) { const p = x + dx * u - dz * v, q = z + dz * u + dx * v; if (!im(p, q) || !gruen(p, q)) return false; }
      for (const u of [-1.9, 0, 1.9]) for (const v of v0 < -1 ? [-1.3, 1.3] : [(v0 + v1) / 2]) if (!frei(x + dx * u - dz * v, z + dz * u + dx * v, 1.15)) return false; return l;
    };
    const stell = (l, name, x, z, ry) => { setze(name, x, z, ry, name === 'Urnenreihe' ? { farbe: GRANIT[Math.floor(hash(x, z, 4) * GRANIT.length)] } : {}); for (const [p, q] of l) voll.add(zelle(p, q)); reihen++; };
    /** Bei Drehung `ry` zeigt die Vorderseite nach (sin, cos); in `passt` liegt sie bei positivem v, also (−dz, dx). */
    const dreh = (dx, dz) => Math.atan2(-dz, dx);
    const durchgang = (doppelt) => {
      const tief = juedisch ? 1 : 2.6, takt = juedisch ? 2.2 : doppelt ? 6.3 : 3.6;
      for (const s of strecken) for (const seite of [1, -1]) for (let k = 0; k < 40; k++) {
        const o = (s.mitte ? 0.5 : 1.7) + (doppelt ? tief : 0.5) + k * takt; let traf = false;
        for (let u = 0; u <= s.l; u += 5.75) {
          const x = s.x + s.dx * u - s.dz * seite * o, z = s.z + s.dz * u + s.dx * seite * o; if (!im(x, z)) continue; traf = true; const gebiet = h(Math.floor(x / 34), Math.floor(z / 34), 7), art = h(Math.floor(x / 21), Math.floor(z / 21), 8), los = h(x, z, 9);
          if (gebiet < 0.1 || los < 0.07) continue; const krieg = krieger.some(([a, b]) => Math.hypot(a - x, b - z) < 42), [dx, dz] = seite > 0 ? [s.dx, s.dz] : [-s.dx, -s.dz]; // Vorderseite weg vom Weg, die Rückseite zum Weg
          if (juedisch) { const l = passt(s, x, z, dx, dz, 2.6, -0.4, 1.2, 0.2); if (l) stell(l, los < 0.55 ? 'Steinreihe-1' : 'Steinreihe-2', x, z, dreh(dx, dz)); continue; }
          if (doppelt && !krieg && art > alt) { const l = passt(s, x, z, dx, dz, 2.7, -2.5, 2.5, 0.35); if (l) stell(l, gebiet < 0.6 ? 'Grabhecke' : 'Grabstreifen', x, z, dreh(dx, dz)); continue; }
          if (doppelt) continue; const l = passt(s, x, z, dx, dz, 2.7, -0.4, 2.4, 0.2); if (!l) continue; const n = Math.floor(los * 97) % 3;
          if (krieg) stell(l, 'Kriegsgraeber', x, z, dreh(dx, dz)), los > 0.88 && setze('Kriegskreuze', x - dz * 1.4, z + dx * 1.4, dreh(dx, dz)); else stell(l, art <= alt ? `Altgraeber-${n + 1}` : art > 0.93 ? 'Urnenreihe' : 'Grabkante', x, z, dreh(dx, dz));
        }
        if (!traf && k > 3) break;
      }
    };
    if (!juedisch) durchgang(true); durchgang(false);
    // Bänke an den Wegen, wo noch Platz ist
    for (const s of strecken) if (!s.mitte && !juedisch && s.l > 14 && h(s.x, s.z, 12) < 0.3) for (const o of [1.9, -1.9]) { const u = s.l * 0.4, x = s.x + s.dx * u - s.dz * o, z = s.z + s.dz * u + s.dx * o; if (im(x, z) && gruen(x, z) && !voll.has(zelle(x, z)) && frei(x, z, 1)) { ding(ThingKind.bank, x, z, Math.atan2(s.dz * Math.sign(o), -s.dx * Math.sign(o))); break; } }
    bericht.push([f.t.name ?? f.id, reihen - vor, strecken.length, `${Math.round(rand * 100)}%`]);
  }
  zahl.Grabreihen = reihen; console.log('Friedhöfe:', bericht.map((b) => b.join(' ')).join(' | '));
}
