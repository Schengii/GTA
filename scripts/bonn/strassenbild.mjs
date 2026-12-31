/**
 * Straßenausstattung für `orte.mjs`: Schutzplanken und Leitpfosten, Schranken, Tore, Umlaufsperren und Sperrpfosten, Leitfelder für Blinde, Grünpfeile für den Radverkehr,
 * Richtungstafeln an Kreisverkehren und die Schilder der Autobahnausfahrten. Was OpenStreetMap als Punkt kennt, steht genau dort; Leitpfosten, Planken und Baken folgen den Regelabständen.
 * Auf Straßen stehen Schranken und Tore immer offen, und nichts davon steht auf einer Fahrbahn: Verkehr und Einsatzwagen müssen durchkommen.
 */
import { Ground as G, LOW, ThingKind as T, ZONE } from '../../src/bonn/format.ts';
import { bodenNummer } from '../../src/bonn/bodenzeichen.ts';
import { RANK, isBridge, isPath, isRoad, isTunnel, pathWidth } from './strassen.mjs';

const GRUEN = new Set([G.rasen, G.wiese, G.wald, G.beet, G.gebuesch, G.efeu, G.garten, G.acker]), GEHWEG = new Set([G.gehasphalt, G.platten, G.pflaster, G.beton, G.wildpflaster, ...ZONE]);
/**
 * Grünpfeile nur für den Radverkehr: von [Straße], nach rechts in [Straße], Himmelsrichtung des Arms, aus dem man kommt (soweit genannt).
 * Liste der Stadt: https://www.bonn.de/themen-entdecken/verkehr-mobilitaet/staerkung-radverkehr-gruenpfeile.php (abgerufen am 2026-12-31).
 */
export const GRUENPFEILE = [
  ['Reuterstraße', 'Bonner Talweg', 'W'], ['Bonner Talweg', 'Reuterstraße', 'N'], ['Reuterstraße', 'Argelanderstraße', 'O'], ['Argelanderstraße', 'Reuterstraße', 'N'], ['Argelanderstraße', 'Reuterstraße', 'S'], ['Schedestraße', 'Adenauerallee'], ['Kaiser-Friedrich-Straße', 'Adenauerallee'],
  ['Tempelstraße', 'Adenauerallee'], ['Adenauerallee', 'Weberstraße'], ['Am Hofgarten', 'Adenauerallee'], ['Bornheimer Straße', 'Am Alten Friedhof'], ['Welschnonnenstraße', 'Theaterstraße', 'S'], ['Welschnonnenstraße', 'Theaterstraße', 'N'], ['Theaterstraße', 'Welschnonnenstraße', 'O'],
  ['Wachsbleiche', 'Römerstraße'], ['Wachsbleiche', 'Welschnonnenstraße'], ['Römerstraße', 'Rosental', 'S'], ['Rosental', 'Römerstraße', 'O'], ['Rosental', 'Römerstraße', 'W'], ['Römerstraße', 'Badener Straße'], ['Römerstraße', 'Nordstraße'], ['Nordstraße', 'Römerstraße'], ['Badener Straße', 'Römerstraße'],
  ['Poppelsdorfer Allee', 'Bonner Talweg'], ['Baumschulallee', 'Meckenheimer Allee', 'O'], ['Meckenheimer Allee', 'Baumschulallee', 'N'], ['Meckenheimer Allee', 'Baumschulallee', 'S'], ['Wittelsbacherring', 'Beethovenplatz'], ['Bachstraße', 'Wittelsbacherring'], ['Kaiser-Karl-Ring', 'Dorotheenstraße'],
];

export function strassenbild({ D, LineKind, belag, hoehe, frei, strasse, setze, ding, linie, um, drinFlach, strecke, hash, zahl }) {
  const mehr = (k, n = 1) => { zahl[k] = Math.round((zahl[k] ?? 0) + n); }, drinnen = (x, z) => x > D.box[0] + 5 && x < D.box[2] - 5 && z > D.box[1] + 5 && z < D.box[3] - 5, asphalt = (x, z) => LOW.has(belag(x, z));
  /** Wege je Knoten: [Weg, Stelle]. */
  const knoten = new Map(), stelle = new Map(); for (const w of D.wege) if (w.t.highway) w.kn.forEach((k, i) => { if (!w.p[i]) return; if (!knoten.has(k)) knoten.set(k, []); knoten.get(k).push([w, i]); const s = `${w.p[i][0].toFixed(1)}_${w.p[i][1].toFixed(1)}`; if (!stelle.has(s)) stelle.set(s, []); stelle.get(s).push([w, i]); });
  const anPunkt = (p) => stelle.get(`${p.x.toFixed(1)}_${p.z.toFixed(1)}`) ?? [];
  const richtung = (w, i) => { const a = w.p[Math.max(0, i - 1)], b = w.p[Math.min(w.p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  /** Punkte alle `ab` Meter auf einem Weg: x, z, Richtung, Strecke. */
  const schritte = (p, ab) => { const o = []; let rest = ab / 2, s = 0; for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1], l = Math.hypot(dx, dz); if (l < 0.01) continue; while (rest <= l) { o.push({ x: p[i - 1][0] + (dx / l) * rest, z: p[i - 1][1] + (dz / l) * rest, dx: dx / l, dz: dz / l, s: s + rest }); rest += ab; } rest -= l; s += l; } return o; };
  /** Abstand von der Achse zum Fahrbahnrand auf der rechten (`s` = 1) oder linken Seite, null ohne Rand in Reichweite. */
  const rand = (q, s, weit = 16) => { if (!asphalt(q.x, q.z)) return null; for (let r = 1; r < weit; r += 0.25) if (!asphalt(q.x - q.dz * s * r, q.z + q.dx * s * r)) return r; return null; };
  const neben = (q, s, r) => [q.x - q.dz * s * r, q.z + q.dx * s * r];
  /** Steht hier nichts Festes im Weg? Bäume und Masten stören eine Planke nicht. */
  const offen = (x, z, r = 0.3) => { const b = belag(x, z); if (b < 0 || LOW.has(b)) return false; for (const t of um(x, z, r + 1)) { if (t.kanten.some((k) => k[5] !== 'deck' && strecke(k[0], k[1], k[2], k[3], x, z) < r + k[4]) || t.haus.some((h) => drinFlach([h.ring], x, z)) || [...t.wasser, ...t.schnitt].some((w) => drinFlach(w, x, z)) || t.beule.some(([a, c, q]) => Math.hypot(a - x, c - z) < q)) return false; } return true; };
  const hausNah = (x, z, r) => um(x, z, r).some((t) => t.haus.some((h) => { for (let i = 0; i < h.ring.length; i += 2) if (Math.hypot(h.ring[i] - x, h.ring[i + 1] - z) < r) return true; return false; }));
  const erd = (w) => isRoad(w.t) && !isBridge(w.t) && !isTunnel(w.t) && drinnen(...w.p[w.p.length >> 1]);

  // ---------------------------------------------------------------- Schutzplanken
  const planken = new Map(), zelle = (x, z) => `${Math.floor(x / 6)}_${Math.floor(z / 6)}`, merke = (x, z) => { const k = zelle(x, z); if (!planken.has(k)) planken.set(k, []); planken.get(k).push([x, z]); };
  const daPlanke = (x, z, r) => { const i = Math.floor(x / 6), j = Math.floor(z / 6); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [p, q] of planken.get(`${i + a}_${j + b}`) ?? []) if (Math.hypot(p - x, q - z) < r) return true; return false; };
  const planke = (p, b) => { let m = 0; for (let i = 1; i < p.length; i++) m += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (m < 14) return; linie(p, 0.75, LineKind.schutzplanke, b); p.forEach(([x, z]) => merke(x, z)); mehr('Schutzplanke m', m); };
  for (const w of D.wege) if (w.t.barrier === 'guard_rail' && drinnen(...w.p[0])) { const [dx, dz] = richtung(w, w.p.length >> 1), [x, z] = w.p[w.p.length >> 1], re = [2, 3, 4, 5].some((r) => asphalt(x - dz * r, z + dx * r)), li = [2, 3, 4, 5].some((r) => asphalt(x + dz * r, z - dx * r)); planke(w.p, (re ? 1 : 0) | (li ? 2 : 0) || 3); }
  const AB = 4; for (const w of D.wege) {
    if (!(RANK[w.t.highway] <= 1) || !erd(w)) continue; const l = schritte(w.p, AB);
    for (const s of [1, -1]) {
      const q = l.map((o) => { // Lage der Planke neben jedem Schritt und ob sie dort hingehört
        const r = rand(o, s); if (r === null) return null; let g = 0; while (g < 9 && !asphalt(...neben(o, s, r + g))) g += 0.25; const mitte = s < 0 && g > 0.9 && g < 9 && w.t.oneway === 'yes'; // Mittelstreifen: gegenüber beginnt die andere Fahrbahn
        const p = neben(o, s, r + (mitte && g < 3.2 ? g / 2 : 0.6)); if (!offen(...p)) return null; const [ax, az] = neben(o, s, r + 6.5), tief = hoehe(...p) - hoehe(ax, az);
        return { p, b: mitte && g < 3.2 ? 3 : s > 0 ? 2 : 1, noetig: mitte || tief > 0.9 || um(...p, 5).some((t) => t.dinge.some(([a, c, , k]) => k !== T.busch && Math.hypot(a - p[0], c - p[1]) < 4.5)) || um(...p, 9).some((t) => t.haus.some((h) => Math.hypot(h.ring[0] - p[0], h.ring[1] - p[1]) < 9)) };
      });
      const an = q.map((o, i) => !!o && q.slice(Math.max(0, i - 5), i + 6).some((v) => v?.noetig)); let zug = [], b = 0; const ende = () => { if (zug.length > 3) planke(zug, b); zug = []; };
      q.forEach((o, i) => { if (!an[i] || daPlanke(...o.p, o.b === 3 ? 3 : 1.6)) { ende(); return; } if (zug.length && (o.b !== b || Math.hypot(o.p[0] - zug.at(-1)[0], o.p[1] - zug.at(-1)[1]) > AB * 1.7)) ende(); b = o.b; zug.push(o.p); }); ende();
    }
  }

  // ---------------------------------------------------------------- Leitpfosten
  const pfosten = new Set(); for (const w of D.wege) {
    if (!(RANK[w.t.highway] <= 4) || !erd(w)) continue; for (const o of schritte(w.p, 50)) for (const s of [1, -1]) {
      const r = rand(o, s, 12); if (r === null) continue; const [x, z] = neben(o, s, r + 0.5), [a, c] = neben(o, s, r + 2.4); if (!GRUEN.has(belag(x, z)) || !GRUEN.has(belag(a, c)) || daPlanke(x, z, 5) || !frei(x, z, 0.12) || hausNah(x, z, 28)) continue;
      const k = `${Math.round(x / 14)}_${Math.round(z / 14)}`; if (pfosten.has(k)) continue; pfosten.add(k); setze('Leitpfosten-Bonn', x, z, Math.atan2(-o.dx * s, -o.dz * s));
    }
  }

  // ---------------------------------------------------------------- Schranken, Tore, Pfosten
  /** Lichte Breite quer zum Weg bis zu Zaun, Mauer, Hecke oder Haus: [links, rechts], je höchstens `m`. */
  const luecke = (x, z, dx, dz, m) => [1, -1].map((s) => { for (let r = 0; r < m; r += 0.1) { const a = x + dz * s * r, c = z - dx * s * r; if (um(a, c, 1).some((t) => t.kanten.some((k) => (k[5] === 'zaun' || k[5] === 'haus') && strecke(k[0], k[1], k[2], k[3], a, c) < 0.12 + k[4]))) return r; } return m; });
  /** Breite der befestigten Fläche unter dem Weg: [links, rechts]. */
  const breite = (x, z, dx, dz, m) => { const b0 = belag(x, z), ok = asphalt(x, z) ? (b) => LOW.has(b) : (b) => b === b0; return [1, -1].map((s) => { let r = 0; while (r < m && ok(belag(x + dz * s * (r + 0.1), z - dx * s * (r + 0.1)))) r += 0.1; return r; }); };
  for (const p of D.punkte) {
    const art = p.t.barrier; if (!art || !drinnen(p.x, p.z)) continue; const an = anPunkt(p).filter(([w]) => isRoad(w.t) || isPath(w.t)); if (!an.length) continue; const [w, i] = an.find(([q]) => isRoad(q.t)) ?? an[0]; if (isTunnel(w.t) || isBridge(w.t) || belag(p.x, p.z) < 0) continue;
    const [dx, dz] = richtung(w, i), fahr = isRoad(w.t), ry = Math.atan2(dx, dz), versetzt = (l, r) => [p.x + (dz * (l - r)) / 2, p.z - (dx * (l - r)) / 2]; // Mitte zwischen linkem und rechtem Rand
    if (art === 'bollard') { // herausnehmbare Pfosten außerhalb der Fußgängerzone rot-weiß
      if (!/removable|foldable/.test(p.t.bollard ?? '') || ZONE.has(belag(p.x, p.z))) continue; const l = um(p.x, p.z, 2).flatMap((t) => t.dinge.filter((o) => o[3] === T.poller)).filter(([a, c]) => Math.hypot(a - p.x, c - p.z) < 1.2); for (const [a, c] of l) setze('Sperrpfosten', a, c, ry); continue;
    }
    if (art === 'gate' || art === 'swing_gate' && !fahr) {
      const [l, r] = luecke(p.x, p.z, dx, dz, 5); if (l >= 5 && r >= 5) continue; const [bl, br] = breite(p.x, p.z, dx, dz, 5), L = l < 5 ? l : Math.min(5, bl + 0.2), R = r < 5 ? r : Math.min(5, br + 0.2), W = L + R; if (W < 0.8 || W > 7.5) continue;
      const [x, z] = versetzt(L, R), tor = W > 2.3; // Flügel nach der Seite öffnen, auf der Platz ist und keine Straße liegt
      const seite = [ry, ry + Math.PI].find((a) => [-1, 1].every((s) => [0.6, tor ? 1.9 : 1].every((t) => { const u = x + Math.cos(a) * s * (W / 2 - 0.05) - Math.sin(a) * t, v = z - Math.sin(a) * s * (W / 2 - 0.05) - Math.cos(a) * t; return !um(u, v, 1).some((k) => k.haus.some((h) => drinFlach([h.ring], u, v))) && (fahr || !asphalt(u, v)); })));
      if (seite === undefined) continue; setze(tor ? 'Tor-offen' : 'Pforte-offen', x, z, seite, { l: W }); continue;
    }
    const [bl, br] = breite(p.x, p.z, dx, dz, 6), W = Math.min(fahr ? 9 : 5, Math.max(fahr ? 3 : pathWidth(w.t), bl + br));
    if (art === 'lift_gate' || art === 'swing_gate') { // am Bahnübergang steht die Schranke der Bahn; der Kasten darf nicht in einem Mast stehen
      if (um(p.x, p.z, 16).some((t) => t.kanten.some((k) => k[5] === 'gleis' && strecke(k[0], k[1], k[2], k[3], p.x, p.z) < 14))) continue;
      const zu = !fahr && w.t.highway === 'track', [x, z] = versetzt(bl, br), l = Math.max(2.4, W + (zu ? 0 : 0.8)), a = [ry, ry + Math.PI].find((q) => frei(x - Math.cos(q) * l * 0.51, z + Math.sin(q) * l * 0.51, 0.25, { zaun: false })); if (a !== undefined) setze(zu ? 'Schlagbaum' : 'Schranke-offen', x, z, a, { l });
    }
    else if (art === 'cycle_barrier' && !fahr) { const [x, z] = versetzt(bl, br); setze('Umlaufsperre', x, z, ry, { l: Math.max(1.8, Math.min(3.4, bl + br + 0.3)) }); }
    else if (art === 'height_restrictor') { const [x, z] = versetzt(bl, br); setze('Hoehenbegrenzer', x, z, ry, { l: Math.min(9, W + 0.5) }); }
    else if (!fahr && (art === 'block' || art === 'jersey_barrier')) setze('Betonblock', p.x, p.z, ry);
    else if (!fahr && (art === 'stone' || art === 'log')) setze('Findling', p.x, p.z, hash(p.x, p.z) * 6.28);
  }

  // ---------------------------------------------------------------- Leitfelder für Blinde
  /** Legt ein Feld an die Bordkante: Weg von (x, z) in Richtung (dx, dz) auf die Fahrbahn zu oder von ihr weg. */
  const bordkante = (x, z, dx, dz, m) => { const start = asphalt(x, z); for (let r = 0.1; r < m; r += 0.1) if (asphalt(x + dx * r, z + dz * r) !== start) return r; return null; };
  const gehweg = (x, z, dx, dz, l, b) => { for (let t = 0.3; t <= l; t += 0.3) for (const s of [-b, 0, b]) if (!GEHWEG.has(belag(x + dx * t - dz * s, z + dz * t + dx * s))) return false; return true; };
  const feld = (name, x, z, dx, dz) => { ding(T.bodenzeichen, x, z, Math.atan2(-dx, -dz), bodenNummer(name)); mehr('Leitfelder'); };
  for (const p of D.punkte) {
    if (p.t.highway !== 'crossing' || !/^(yes|contrasted)$/.test(p.t.tactile_paving ?? '') || !drinnen(p.x, p.z)) continue; const an = anPunkt(p).find(([w]) => isRoad(w.t) && w.t.highway !== 'service'); if (!an || !asphalt(p.x, p.z)) continue; const quer = anPunkt(p).find(([w]) => isPath(w.t)), [tx, tz] = richtung(...an); let [dx, dz] = [-tz, tx];
    if (quer) { const [a, c] = richtung(...quer); if (Math.abs(a * dx + c * dz) > 0.75) [dx, dz] = [a, c]; }
    for (const s of [1, -1]) { const r = bordkante(p.x, p.z, dx * s, dz * s, 12); if (r === null) continue; const x = p.x + dx * s * r, z = p.z + dz * s * r, n = [24, 16, 8].find((v) => gehweg(x, z, dx * s, dz * s, 0.9 + v / 10, 0.3)); if (n && gehweg(x, z, dx * s, dz * s, 0.9, 0.9)) feld(`taktil-${n}`, x, z, dx * s, dz * s); else if (gehweg(x, z, dx * s, dz * s, 0.9, 0.9)) feld('richtungsfeld', x, z, dx * s, dz * s); }
  }
  for (const p of D.punkte) {
    if (p.t.highway !== 'bus_stop' || p.t.tactile_paving !== 'yes' || !drinnen(p.x, p.z)) continue; let best = null; for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.2832, dx = Math.sin(a), dz = Math.cos(a); if (asphalt(p.x, p.z)) break; const r = bordkante(p.x, p.z, dx, dz, 5); if (r !== null && (!best || r < best.r)) best = { r, dx, dz }; } if (!best) continue;
    const { r, dx, dz } = best, x = p.x + dx * r, z = p.z + dz * r; if (!gehweg(x, z, -dx, -dz, 1.4, 0.6)) continue; const n = [16, 8].find((v) => gehweg(x, z, -dx, -dz, 1.4 + v / 10, 0.45)); if (n) feld(`einstieg-${n}`, x, z, -dx, -dz);
  }

  // ---------------------------------------------------------------- Grünpfeile für den Radverkehr
  const HIMMEL = { N: [0, -1], S: [0, 1], O: [1, 0], W: [-1, 0] }, ampeln = []; const fehlt = [];
  for (const [von, nach, arm] of GRUENPFEILE) {
    const A = D.wege.filter((w) => w.t.name === von && isRoad(w.t)), B = D.wege.filter((w) => w.t.name === nach && isRoad(w.t)); let paar = []; for (const a of A) for (const p of a.p) for (const b of B) for (const q of b.p) { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < 24) paar.push([p[0], p[1], d]); }
    const nah = Math.min(...paar.map((p) => p[2])); paar = paar.filter((p) => p[2] < nah + 0.5); if (!paar.length) { fehlt.push(`${von}/${nach}: keine Kreuzung`); continue; }
    let best = null; for (const [cx, cz] of paar) for (const t of um(cx, cz, 45)) for (const o of t.t.things) {
      if (o.kind !== T.ampel) continue; const x = t.ox + o.x / 100, z = t.oz + o.z / 100, d = Math.hypot(x - cx, z - cz); if (d > 45) continue; const ry = (o.ry / 128) * Math.PI, fx = -Math.sin(ry), fz = -Math.cos(ry); if (d > 9 && ((cx - x) * fx + (cz - z) * fz) / d < 0.2) continue; // fährt auf die Kreuzung zu
      if (arm && -fx * HIMMEL[arm][0] - fz * HIMMEL[arm][1] < 0.35) continue; const an = (ws, a, c, m) => { let e = 1e9; for (const w of ws) for (let i = 1; i < w.p.length; i++) { const l = Math.hypot(w.p[i][0] - w.p[i - 1][0], w.p[i][1] - w.p[i - 1][1]) || 1, u = Math.abs(((w.p[i][0] - w.p[i - 1][0]) * fx + (w.p[i][1] - w.p[i - 1][1]) * fz) / l); if (m ? u > 0.75 : true) e = Math.min(e, strecke(...w.p[i - 1], ...w.p[i], a, c)); } return e; };
      const eA = an(A, x, z, true); if (eA > 13) continue; const eB = Math.min(...[14, 24, 34].map((r) => an(B, cx - fz * r, cz + fx * r, false))); if (eB > 13) continue; const note = d + eA * 1.5 + eB; if (!best || note < best.note) best = { note, x, z, ry };
    }
    if (!best) { fehlt.push(`${von}/${nach}${arm ? ` (${arm})` : ''}: keine Ampel`); continue; } if (ampeln.some((a) => Math.hypot(a.x - best.x, a.z - best.z) < 0.5)) continue; ampeln.push(best); ding(T.zeichen, best.x, best.z, best.ry, 1, 'gruenpfeil:Rad'); mehr('Grünpfeile');
  }
  if (fehlt.length) console.log(`Grünpfeile ohne Platz: ${fehlt.join('; ')}`);

  // ---------------------------------------------------------------- Kreisverkehre
  const ringe = []; { const offenW = new Set(D.wege.filter((w) => w.t.junction === 'roundabout' && erd(w))); while (offenW.size) { const [a] = offenW, g = [a]; offenW.delete(a); for (let i = 0; i < g.length; i++) for (const b of [...offenW]) if (b.kn.some((k) => g[i].kn.includes(k))) { g.push(b); offenW.delete(b); } ringe.push(g); } }
  for (const g of ringe) {
    const p = g.flatMap((w) => w.p), x0 = Math.min(...p.map((q) => q[0])), x1 = Math.max(...p.map((q) => q[0])), z0 = Math.min(...p.map((q) => q[1])), z1 = Math.max(...p.map((q) => q[1])), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, R = (x1 - x0 + z1 - z0) / 4; if (R < 6 || R > 45 || Math.abs(x1 - x0 - z1 + z0) > R || asphalt(cx, cz)) continue; mehr('Kreisverkehre');
    const ids = new Set(g.flatMap((w) => w.kn)), rang = Math.min(...g.map((w) => RANK[w.t.highway]));
    const arme = []; for (const k of ids) for (const [w, i] of knoten.get(k) ?? []) { if (g.includes(w) || !isRoad(w.t) || w.t.highway === 'service' || (w.t.oneway === 'yes' && i === 0)) continue; const [x, z] = w.p[i], q = w.p[i ? Math.max(0, i - 1) : 1], l = Math.hypot(q[0] - x, q[1] - z) || 1, a = Math.atan2(x - cx + ((q[0] - x) / l) * 5, z - cz + ((q[1] - z) / l) * 5); if (!arme.some((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.45)) arme.push(a); }
    if (rang <= 4) for (const a of arme) { let r = R; while (r > 1.5 && asphalt(cx + Math.sin(a) * r, cz + Math.cos(a) * r)) r -= 0.25; r -= 1.1; if (r < 1.4) continue; const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; if (asphalt(x, z) || !frei(x, z, 0.5)) continue; ding(T.zeichen, x, z, a, 0, 'pfeiltafel'); mehr('Richtungstafeln'); }
    if (GRUEN.has(belag(cx, cz)) && R > 9) { const n = R > 16 ? 7 : R > 12 ? 4 : 1; for (let k = 0; k < n; k++) { const a = (k / Math.max(1, n - 1)) * 6.2832 + hash(cx, cz), r = k === n - 1 ? 0 : 2.9, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; if (GRUEN.has(belag(x, z)) && frei(x, z, 1.25)) setze('Kreiselbeet', x, z, hash(x, z) * 6.28); } }
  }

  // ---------------------------------------------------------------- Autobahn: Ausfahrten, Anfang und Ende
  /** Schild rechts neben der Fahrbahn, quer zur Fahrt; hinter einer Planke. */
  const schild = (q, text, breit = 0.9) => { const r = rand(q, 1, 22); if (r === null) return false; for (let m = 0.9 + breit / 2; m < 4.5; m += 0.4) { const [x, z] = neben(q, 1, r + m); if (offen(x, z, 0.35) && frei(x, z, 0.3)) { ding(T.zeichen, x, z, Math.atan2(-q.dx, -q.dz), 0, text); mehr(`Schild ${text.split(':')[0]}`); return true; } } return false; };
  const bahn = (w) => /^(motorway|trunk)$/.test(w.t.highway);
  for (const p of D.punkte) {
    if (p.t.highway !== 'motorway_junction' || !drinnen(p.x, p.z)) continue; const an = anPunkt(p), ab = an.find(([w, i]) => /_link$/.test(w.t.highway) && i === 0), haupt = an.find(([w, i]) => bahn(w) && i === w.p.length - 1) ?? an.find(([w, i]) => bahn(w) && i > 0); if (!ab || !haupt) continue;
    // Pfeilschild auf der Spitze zwischen den Fahrbahnen: dort, wo zuerst Grün zwischen beiden liegt
    const weiter = an.find(([w, i]) => bahn(w) && i < w.p.length - 1); if (weiter && !isBridge(ab[0].t)) { const punkte = schritte(ab[0].p, 2); for (const q of punkte) { let r = null; for (let k = 1; k < 9; k += 0.25) if (!asphalt(...neben(q, -1, k))) { r = k; break; } if (r === null) continue; let g = 0; while (g < 12 && !asphalt(...neben(q, -1, r + g))) g += 0.25; if (g < 2.6) continue; const [x, z] = neben(q, -1, r + g / 2); if (offen(x, z, 0.4) && frei(x, z, 0.6)) { ding(T.zeichen, x, z, Math.atan2(-q.dx, -q.dz), 0, 'ausfahrt'); mehr('Schild ausfahrt'); break; } if (q.s > 160) break; } }
    // Baken 100, 200 und 300 m vor dem Beginn des Verzögerungsstreifens
    const kette = []; let [w, i] = haupt; const spuren = +w.t.lanes || 2; for (let n = 0; n < 14; n++) { kette.push([w, i]); const k = w.kn[0], vor = (knoten.get(k) ?? []).find(([v, j]) => bahn(v) && v !== w && j === v.p.length - 1); if (!vor) break; [w, i] = vor; }
    let s = 0, streifen = null; const marken = []; for (const [v, j] of kette) { if (streifen === null && (+v.t.lanes || 2) < spuren) streifen = s; const l = schritte(v.p.slice(0, j + 1), 2), L = l.length ? l.at(-1).s + 1 : 0; for (const q of l.reverse()) marken.push({ q, d: s + L - q.s, w: v }); s += L; if (s > 900) break; }
    const beginn = streifen === null || streifen > 450 ? 220 : streifen; for (const n of [1, 2, 3]) { const m = marken.filter((o) => !isBridge(o.w.t) && !isTunnel(o.w.t) && Math.abs(o.d - beginn - n * 100) < 16).sort((a, b) => Math.abs(a.d - beginn - n * 100) - Math.abs(b.d - beginn - n * 100)); m.some((o) => schild(o.q, `entfernung:${n}`, 0.6)); }
  }
  for (const w of D.wege) {
    if (w.t.highway !== 'motorway_link' || !drinnen(...w.p[0]) || w.t.oneway !== 'yes') continue; const stadt = (k) => (knoten.get(k) ?? []).some(([v]) => isRoad(v.t) && !/^(motorway|trunk|motorway_link|trunk_link|service)$/.test(v.t.highway)); if (isBridge(w.t) || isTunnel(w.t)) continue; const l = schritte(w.p, 2); if (!l.length) continue; const L = l.at(-1).s;
    if (stadt(w.kn[0])) l.filter((q) => q.s > 12 && q.s < 45).some((q) => schild(q, 'autobahn')); if (stadt(w.kn.at(-1))) l.filter((q) => L - q.s > 12 && L - q.s < 60).reverse().some((q) => schild(q, 'autobahnende'));
  }
}
