/**
 * Unterführungen: Tröge, Portale und Decke aus dem Geländemodell (1 m). Das Höhenraster der Kacheln (3,9 m) kann senkrechte Wände nicht abbilden, deshalb
 * wird jeder Trog zu einem Einschnitt (`Cut`) mit gemessenem Umriss und jede Überdeckung zu einem zweiten Boden unter dem Gelände. Achse ist der Weg der
 * Karte samt seiner Fortsetzung an beiden Enden: s = Meter längs (0 am Anfang des Tunnels), v = Meter quer (rechts positiv).
 */
import { isPath, isRail, isRoad, isTunnel, roadWidth } from './strassen.mjs';

/**
 * Nummern der Wege in OpenStreetMap. `offen`: Das Geländemodell zeigt den Weg offen, weil die Brücke darüber herausgerechnet ist; die Überdeckung wird ergänzt.
 * `folge`: Die Achse folgt auch bei `offen` der Straße (gebogene Straßen), `kette`: weitere Wege, die denselben Tunnel fortsetzen, `mit`: Wege daneben im selben Trog.
 * `neben`: So viel Meter neben der Fahrbahn stehen die Wände unter der Decke (sonst so weit wie im Trog), `weit`: fester Abstand der Wände von der Achse [links, rechts],
 * `nachbar`: Wege der Röhre daneben (Wand auf halbem Weg; zwei Nummern in einer Klammer: Mitte zwischen zwei Gleisen), `tief`: Der Boden folgt dem Gelände mit genug Abstand für die Decke, `zu`: Lichtschlitz zwischen zwei Röhren
 * schließen, fester Boden liegt so weit [links, rechts] neben der Achse, `hoch`: So viel Meter über der Fahrbahn liegt das Gelände (bei `offen` die Überdeckung) darüber mindestens.
 * `gleis`: Bahntunnel mit Schotter statt Fahrbahn (`mit` und `paar`: zweites Gleis, die Achse liegt dazwischen), `blind`: Mündung am Anfang (0) oder Ende (1) des Wegs,
 * gebaut wird nur das erste Stück der Röhre (`STUMPF`), dahinter ist es schwarz; `halt`: Hier endet der offene Trog [x, z, y], weil ein Bahnsteig mit eigenen Mauern anschließt.
 * Verzweigungen unter der Erde: `innen` [Anfang, Ende]: Dort hat der Weg kein Portal, sondern mündet in die weiter oben genannten Tunnel `an` (Fahrbahn auf gleicher Höhe, keine
 * Wand dazwischen); `unter`: führt unter diesem Tunnel hindurch, `hoechstens`: höchste Lage der Fahrbahn an einzelnen Stellen [x, z, y], `steil`, `lichte`: eigene Werte statt
 * `STEIL` und `LICHTE`, `rampen`, `daneben`: Wege offener Rampen dicht daneben, deren Trog die Decke dieses Tunnels nicht drücken soll (`daneben`: nie darüber, bis 2,5 m näher).
 * `schub`: So viel Meter weiter außen als gemessen steht das Portal am [Anfang, Ende] (eine Straße führt dicht dahinter über den Tunnel).
 * `vorfeld`: Länge des Trogs vor den Portalen mindestens, `frei`: So weit [links, rechts] stehen seine Wände mindestens weg (die Straße ist neuer als das Geländemodell).
 */
export const TUNNEL = [
  { name: 'Poppelsdorfer Allee', weg: 4372666 }, { name: 'Marie-Kahle-Allee', weg: 4871030 }, { name: 'Bundeskanzlerplatz', weg: 4997206 }, { name: 'Martin-Luther-Allee', weg: 4997748, mit: [42865831] },
  { name: 'Endenicher Ei', weg: 23298452, mit: [23298454], paar: true }, { name: 'Herwarthstraße', weg: 23439935, mit: [169962329] },
  { name: 'Bröltalbahnweg West', weg: 19545354, offen: true },
  { name: 'Bröltalbahnweg Mitte', weg: 19545357, offen: true }, { name: 'Bröltalbahnweg Ost', weg: 19545359, offen: true }, { name: 'Belderberg', weg: 4887405, offen: true }, { name: 'Kaiserplatz', weg: 146372195, offen: true },
  { name: 'Königswinter Süd', weg: 37140704, tief: true, lichte: 2.3, hoechstens: [[-3517, 6242.3, 10.2], [-3522, 6243.8, 10.2], [-3527, 6245.4, 10.2], [-3533, 6247.2, 10.2], [-3539.9, 6249.3, 10.2]] },
  { name: 'Lengsdorf', weg: 23245791 }, { name: 'Weberstraße', weg: 23376807 },
  { name: 'Oberkassel West', weg: 4471055, kette: [4471053], nachbar: [135303197, 177272824], neben: 0.9, tief: true, zu: [18, 7] }, { name: 'Oberkassel Ost', weg: 177272824, kette: [135303197], nachbar: [4471055, 4471053], neben: 0.9, tief: true, zu: [18, 7] },
  { name: 'Oberkassel Kreisel', weg: 28194772, nachbar: [28194436], offen: true, folge: true }, { name: 'Oberkassel Süd', weg: 28194436, nachbar: [28194772, 28194490], neben: 0.9, tief: true }, { name: 'Oberkassel Auffahrt', weg: 28194490, nachbar: [28194436], neben: 0.9, tief: true },
  // Oberdollendorf: zwei Straßenröhren, dazwischen die Stadtbahn
  { name: 'Oberdollendorf Ost', weg: 135303195, nachbar: [[96190903, 4470121], [96190906, 4470123], [177339769, 55341630]], neben: 0.35, tief: true, zu: [25, 7], vorfeld: 108, frei: [4.4, 5.2], hoechstens: [[-3999, 4676, 6.6], [-3997, 4682, 6.7], [-3995, 4688, 6.8], [-3993, 4694, 6.9], [-3991, 4700, 7]] }, { name: 'Oberdollendorf West', weg: 135303196, nachbar: [[96190903, 4470121], [96190906, 4470123], [177339769, 55341630]], neben: 0.35, tief: true, zu: [25, 7], frei: [4.4, 4.6] },
  { name: 'Oberdollendorf Bahn', weg: 96190903, mit: [4470121], paar: true, gleis: true, nachbar: [135303195, 135303196, 4471052, 72874235, 96190901, 134243087], tief: true, zu: [16, 16] },
  { name: 'Godesberg Süd', weg: 27733359, kette: [567542401, 30753174, 179445887, 179445886, 43651417], nachbar: [178152050, 26819331, 4876878, 27733358, 235211285], rampen: [235211285], daneben: [26776090, 43651416, 43651428, 28359598], neben: 0.9, tief: true, hoechstens: [[-6725, 4691, 7.3]] },
  { name: 'Godesberg Nord', weg: 26819331, kette: [43651418, 179445891, 179445885, 178152050], nachbar: [27733359, 43651417, 27737006, 26686777, 235211285], rampen: [235211285], daneben: [26776090, 43651416, 43651428, 28359598], neben: 0.9, tief: true, hoechstens: [[-6690, 4722, 3.6]] },
  { name: 'Godesberg Mitte', weg: 235211285, nachbar: [27733359, 178152050], neben: 0.9, tief: true },
  { name: 'Friesdorf', weg: 27772786, neben: 0.9, tief: true, innen: [false, true], hoechstens: [[-6810, 4590, 4.8]] },
  { name: 'Friesdorf Einfahrt', weg: 26776374, neben: 0.9, tief: true, innen: [true, true], an: ['Friesdorf', 'Godesberg Süd'], hoechstens: [[-6776, 4626, 4.4]] },
  { name: 'Friesdorf Ausfahrt', weg: 26776358, neben: 0.9, tief: true, innen: [true, true], an: ['Friesdorf', 'Friesdorf Einfahrt', 'Godesberg Nord'], unter: 'Godesberg Süd', lichte: 4.2, steil: 0.08 },
  { name: 'Heiderhof Ausfahrt', weg: 26776090, nachbar: [43651428], rampen: [43651428, 28359598], neben: 0.9, tief: true, innen: [true, false], an: ['Godesberg Süd'] },
  { name: 'Heiderhof Einfahrt', weg: 43651428, nachbar: [26776090], rampen: [26776090, 43651416], neben: 0.9, tief: true, innen: [false, true], an: ['Godesberg Nord'] },
  { name: 'Burgstraße', weg: 91367135, mit: [30473615], weit: [18.3, 5], hoch: 5.3 },
  { name: 'Heinrich-Konen-Straße', weg: 26363973, offen: true, folge: true }, { name: 'Hagenstraße', weg: 27731370, offen: true, folge: true }, { name: 'Auf dem Kirchbüchel', weg: 22893027, offen: true, folge: true },
  { name: 'Am Propsthof', weg: 26728343, offen: true, folge: true }, { name: 'Georg-Elser-Weg', weg: 232751820, offen: true, folge: true }, { name: 'Schickgasse', weg: 9521607, mit: [1101924994], offen: true, folge: true },
  { name: 'Feldweg Siegaue', weg: 23458745, offen: true, folge: true }, { name: 'Feldweg Vilich', weg: 23006652, offen: true, folge: true },
  { name: 'Rüngsdorfer Straße', weg: 5063871, neben: 2.2 },
  { name: 'Radweg Duisdorf', weg: 1279050814, mit: [18772551], offen: true, folge: true }, { name: 'Endenich Nord', weg: 252862241, offen: true, folge: true }, { name: 'Röttgener Straße', weg: 172446300, offen: true, folge: true },
  { name: 'Vilich-Müldorf', weg: 176608450, offen: true, folge: true }, { name: 'Duisdorf Süd', weg: 31697606, offen: true, folge: true }, { name: 'Brüser Berg', weg: 4972385, kette: [779274976], offen: true, folge: true },
  { name: 'Hardt', weg: 23482955, weit: [2.4, 2.4] }, { name: 'Mehlem Bahn', weg: 28163286 }, { name: 'Mehlem Süd', weg: 36975577, schub: [0, 4.6] }, { name: 'Duisdorf Bahn', weg: 52419607 },
  // Stadtbahn, Straßenbahn und Eisenbahn
  { name: 'Bahn Stadthaus', weg: 170213966, mit: [170213965], paar: true, gleis: true, blind: 0 }, { name: 'Bahn Ollenhauerstraße', weg: 170213967, mit: [171056957], paar: true, gleis: true, blind: 0, halt: [-8264, 2294.8, 12.13] },
  { name: 'Bahn Robert-Schuman-Platz', weg: 171056976, mit: [171056944], paar: true, gleis: true, blind: 0 }, { name: 'Bahn Rheinaue', weg: 26728348, mit: [171056960], paar: true, gleis: true, blind: 0 },
  { name: 'Bahn Ramersdorf West', weg: 177220145, mit: [4470216], paar: true, gleis: true, blind: 0 }, { name: 'Bahn Ramersdorf Ost', weg: 27365824, mit: [177272835], paar: true, gleis: true, blind: 0 },
  { name: 'Bahn Hochkreuz', weg: 26685882, mit: [178152073], paar: true, gleis: true, blind: 0 }, { name: 'Bahn Bonn West', weg: 27365822, mit: [170213989], paar: true, gleis: true, blind: 0 },
  { name: 'Bahn Schießbergweg Süd', weg: 23374937, gleis: true, blind: 0 }, { name: 'Bahn Schießbergweg Nord', weg: 35390433, gleis: true, blind: 1 },
  { name: 'Landgrabenweg Einfahrt', weg: 45776099, blind: 0 }, { name: 'Landgrabenweg Ausfahrt', weg: 45776103, blind: 1 }, // Rampen der Tiefgarage zu beiden Seiten der Fahrbahn
  { name: 'Eisenbahn Ramersdorf', weg: 23384658, mit: [111586239], paar: true, gleis: true, offen: true, hoch: 6.4 },
];
/** Lichte Höhe unter der Decke und Dicke der Decke samt Boden darüber (m), steilste Rampe in den langen Tunneln. */
const LICHTE = 4.7, DECKE = 0.75, STEIL = 0.055;
/** Länge der gebauten Röhre hinter einer blinden Mündung und ihr Gefälle. */
const STUMPF = 64, GEFAELLE = 0.04;
/** So viel Platz (m) bleibt im offenen Trog zwischen Fahrbahnrand und Wand mindestens; laufen zwei Tröge zusammen, fällt die Wand dazwischen weg. */
const SAUM = 0.3;
const LANG = 170, VORFELD = 12, RAND = 1.6, HAUPT = 5.6;
const hyp = Math.hypot, mitte = (a) => a.slice().sort((p, q) => p - q)[a.length >> 1];
/** Gleitender Median, dann Mittel; Lücken (NaN) bleiben außen vor. */
function glatt(a, m, n) { const med = a.map((_, i) => { const q = a.slice(Math.max(0, i - m), i + m + 1).filter((v) => v === v); return q.length ? mitte(q) : NaN; }); return med.map((_, i) => { const q = med.slice(Math.max(0, i - n), i + n + 1).filter((v) => v === v); return q.reduce((s, v) => s + v, 0) / q.length; }); }
/** Lücken (NaN) mit dem nächsten bekannten Wert füllen. */
const fuellen = (a, sonst = 4) => a.map((v, i) => { if (v === v) return v; for (let d = 1; d < a.length; d++) { if (a[i - d] === a[i - d] && i >= d) return a[i - d]; if (a[i + d] === a[i + d] && i + d < a.length) return a[i + d]; } return sonst; });
/** Straße, Weg oder Gleis: Eine Achse setzt sich nur auf ihresgleichen fort. */
const gattung = (t) => (isRoad(t) ? 0 : isRail(t) ? 2 : 1);
/** Mittellinie zwischen zwei Wegen, die nebeneinander laufen. */
function zwischen(p, q) { return p.map(([x, z]) => { let d = Infinity, m = [x, z]; for (let i = 1; i < q.length; i++) { const [ax, az] = q[i - 1], ex = q[i][0] - ax, ez = q[i][1] - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), a = ax + ex * u, b = az + ez * u; if (hyp(a - x, b - z) < d) { d = hyp(a - x, b - z); m = [(x + a) / 2, (z + b) / 2]; } } return m; }); }
const lang = (p) => p.reduce((s, q, i) => s + (i ? hyp(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);

/** Fortsetzung eines Wegs hinter seinem Ende `p` (Richtung `dx, dz`), so gerade wie möglich. */
function weiter(wege, start, p, dx, dz) {
  const out = [p], da = new Set([start.id]); let l = 0;
  while (l < LANG) {
    let best = null; const [x, z] = out.at(-1);
    for (const w of wege) if (!da.has(w.id) && gattung(w.t) === gattung(start.t)) w.p.forEach((q, i) => { if (hyp(q[0] - x, q[1] - z) > 0.6) return; for (const r of [1, -1]) { const n = w.p[i + r]; if (!n) continue; const m = hyp(n[0] - x, n[1] - z) || 1, c = ((n[0] - x) * dx + (n[1] - z) * dz) / m; if (!best || c > best.c) best = { c, w, i, r }; } });
    if (!best || best.c < 0.3) { const r = LANG - l; out.push([x + dx * r, z + dz * r]); break; } da.add(best.w.id);
    for (let i = best.i + best.r; best.w.p[i] && l < LANG; i += best.r) { const q = best.w.p[i], a = out.at(-1), m = hyp(q[0] - a[0], q[1] - a[1]); if (m < 0.05) continue; dx = (q[0] - a[0]) / m; dz = (q[1] - a[1]) / m; l += m; out.push(q); }
  }
  return out;
}

/** Misst eine Unterführung aus. `H(x, z)` = Geländehöhe in Spielmetern, `HO` = dieselbe samt den Decken der schon gemessenen Unterführungen. */
export function messen(T, alleWege, H, kreuzend, HO = H, eben = H, fertig = []) {
  let W = alleWege.find((w) => w.id === T.weg); if (!W) throw new Error(`Tunnel ${T.name}: Weg ${T.weg} fehlt`);
  for (const id of T.kette ?? []) { // am nächstgelegenen Ende ansetzen
    const q = alleWege.find((w) => w.id === id).p, p = W.p, d = (a, b) => hyp(a[0] - b[0], a[1] - b[1]), r = q.slice().reverse(); W = { ...W, p: [[...p, ...q], [...p, ...r], [...q, ...p], [...r, ...p]][[d(p.at(-1), q[0]), d(p.at(-1), q.at(-1)), d(p[0], q.at(-1)), d(p[0], q[0])].reduce((b, v, i, a) => (v < a[b] ? i : b), 0)].filter((v, i, a) => !i || d(v, a[i - 1]) > 0.05) }; }
  if (T.blind !== undefined) { // von der Mündung aus nur das erste Stück
    const q = T.blind ? W.p.slice().reverse() : W.p, p = [q[0]]; let l = 0; for (let i = 1; i < q.length && l < STUMPF; i++) { const d = hyp(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]), k = Math.min(1, (STUMPF - l) / (d || 1)); p.push([q[i - 1][0] + (q[i][0] - q[i - 1][0]) * k, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * k]); l += d; } W = { ...W, p };
  }
  const enden = [W.p[0], W.p.at(-1)], wege = alleWege.filter((w) => w.p.some(([x, z]) => enden.some((e) => Math.abs(x - e[0]) < 700 && Math.abs(z - e[1]) < 700))); // Fortsetzung an beiden Enden suchen
  const mit = (T.mit ?? []).map((id) => wege.find((w) => w.id === id)).filter(Boolean), rtg = (a, b) => { const l = hyp(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const fort = (p, [dx, dz]) => (T.offen && !T.folge ? [p, [p[0] + dx * LANG, p[1] + dz * LANG]] : weiter(wege, W, p, dx, dz)), vor = fort(W.p[0], rtg(W.p[1], W.p[0])).slice(1).reverse(), nach = fort(W.p.at(-1), rtg(W.p.at(-2), W.p.at(-1))).slice(1), roh = [...vor, ...W.p, ...nach], anfang = lang([...vor, W.p[0]]), L = Math.round(lang(W.p));
  // Achse in Schritten von 1 m, Ecken gerundet
  const at = (s) => { for (let i = 1; i < roh.length; i++) { const l = hyp(roh[i][0] - roh[i - 1][0], roh[i][1] - roh[i - 1][1]); if (s <= l || i === roh.length - 1) { const k = Math.min(1, s / (l || 1)); return [roh[i - 1][0] + (roh[i][0] - roh[i - 1][0]) * k, roh[i - 1][1] + (roh[i][1] - roh[i - 1][1]) * k]; } s -= l; } };
  const n = LANG * 2 + L, A = Array.from({ length: n + 1 }, (_, i) => { let x = 0, z = 0; for (let k = -2; k <= 2; k++) { const q = at(Math.max(0, Math.min(anfang + L + LANG, anfang - LANG + i + k))); x += q[0] / 5; z += q[1] / 5; } return [x, z]; }), i0 = LANG, i1 = LANG + L;
  const N = A.map((_, i) => { const [dx, dz] = rtg(A[Math.max(0, i - 1)], A[Math.min(n, i + 1)]); return [-dz, dx]; }), P = (i, v) => [A[i][0] + N[i][0] * v, A[i][1] + N[i][1] * v], h = (i, v) => H(...P(i, v));
  if (T.paar) { const M = A[(i0 + i1) >> 1], k = N[(i0 + i1) >> 1], q = mit[0].p.reduce((b, p) => (hyp(p[0] - M[0], p[1] - M[1]) < hyp(b[0] - M[0], b[1] - M[1]) ? p : b)), j = mit[0].p.indexOf(q), e = mit[0].p[j + 1] ?? mit[0].p[j - 1], l = rtg(q, e), t = (M[0] - q[0]) * l[0] + (M[1] - q[1]) * l[1], v = ((q[0] + l[0] * t - M[0]) * k[0] + (q[1] + l[1] * t - M[1]) * k[1]) / 2; A.forEach((p, i) => { p[0] += N[i][0] * v; p[1] += N[i][1] * v; }); } // zwei Richtungsfahrbahnen: Achse in die Mitte
  const wegP = (id) => alleWege.find((w) => w.id === id).p, daneben = (T.nachbar ?? []).map((id) => (Array.isArray(id) ? zwischen(...id.map(wegP)) : wegP(id))), nb = [-1, 1].map((r) => A.map((a, i) => { // halber Abstand zur Röhre daneben, sonst Infinity
    let best = Infinity; for (const p of daneben) for (let j = 1; j < p.length; j++) { const [ax, az] = p[j - 1], ex = p[j][0] - ax, ez = p[j][1] - az, nx = N[i][0] * r, nz = N[i][1] * r, d = nx * ez - nz * ex; if (Math.abs(d) < 1e-6) continue; const v = ((ax - a[0]) * ez - (az - a[1]) * ex) / d, u = ((ax - a[0]) * nz - (az - a[1]) * nx) / d; if (u >= 0 && u <= 1 && v > 1 && v < 24) best = Math.min(best, v / 2); } return best; }));
  const boden = A.map((_, i) => Math.min(...[-1.5, -0.5, 0.5, 1.5].map((v) => h(i, v))));
  // Wände: erste Stelle quer zur Achse, an der das Gelände auf 1,5 m um mehr als 0,6 m steigt
  const wand = (i, r) => { let best = NaN, st = 0; for (let v = T.nachbar ? 0.75 : 1.25; v < 13; v += 0.25) { const d = h(i, r * (v + 0.75)) - h(i, r * (v - 0.75)); if (d > 0.6 && d > st) { st = d; best = v; } else if (st && d < st * 0.8) break; } return [best, st]; };
  const w = [-1, 1].map((r) => A.map((_, i) => ((i > i0 && i < i1) && !T.offen ? [NaN, 0] : wand(i, r))));
  let von, bis; const tor = [];
  if (T.offen) { // Weite am Fuß der Böschung, Portale neben den Verkehrswegen darüber
    von = i0; bis = i1; for (const r of [0, 1]) { const q = []; for (let i = i0; i <= i1; i++) { let v = 0.75; while (v < 12 && h(i, (r ? 1 : -1) * v) < boden[i] + 0.45) v += 0.25; q.push(v); } const m = Math.max(1.6, mitte(q)); w[r] = A.map((_, i) => [Math.min(m, nb[r][i]), 0]); }
    const quer = []; for (const k of kreuzend) if (![W.p[0], W.p.at(-1)].some((e) => [k.p[0], k.p.at(-1)].some((q) => hyp(q[0] - e[0], q[1] - e[1]) < 0.5))) for (let j = 1; j < k.p.length; j++) for (let i = i0; i < i1; i++) { const [ax, az] = A[i], [bx, bz] = A[i + 1], [cx, cz] = k.p[j - 1], [ex, ez] = k.p[j], d = (bx - ax) * (ez - cz) - (bz - az) * (ex - cx); if (Math.abs(d) < 1e-6) continue; const t = ((cx - ax) * (ez - cz) - (cz - az) * (ex - cx)) / d, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d; if (t < 0 || t > 1 || u < 0 || u > 1) continue; const f = rtg(k.p[j - 1], k.p[j]), sn = f[0] * N[i][0] + f[1] * N[i][1], la = f[0] * (bx - ax) + f[1] * (bz - az); quer.push({ i: i + t, schraeg: Math.abs(sn) > 0.35 ? la / sn : 0, halb: k.halb / Math.max(0.35, Math.abs(sn)) }); }
    quer.sort((a, b) => a.i - b.i); const e = quer[0], f = quer.at(-1); tor.push(e ? { a: e.i - e.halb - 1, b: e.schraeg } : { a: i0, b: 0 }, f ? { a: f.i + f.halb + 1, b: f.schraeg } : { a: i1, b: 0 });
    von = Math.round(tor[0].a) - VORFELD; bis = Math.round(tor[1].a) + VORFELD;
  } else { // Portal: Stelle, an der das Gelände längs der Achse springt, je Spur; Ausgleichsgerade s = a + b · v
    for (const [m, r] of [[i0, 1], [i1, -1]]) {
      if (T.innen?.[r > 0 ? 0 : 1]) { tor.push({ a: m - 2 * r, b: 0, n: 99, innen: true }); continue; }
      if (r < 0 && T.blind !== undefined) { tor.push({ a: i1, b: 0, n: 99 }); continue; }
      const q = []; for (let v = -9; v <= 9; v += 0.5) { let best = 0, s0 = 0; for (let s = m - 14; s <= m + 14; s += 0.5) { const f = (s) => { const i = Math.max(1, Math.min(n - 1, Math.round(s))), k = s - i; return H(A[i][0] + N[i][0] * v + (A[i + 1][0] - A[i][0]) * k, A[i][1] + N[i][1] * v + (A[i + 1][1] - A[i][1]) * k); }, d = (f(s + r * 0.75) - f(s - r * 0.75)); if (d > best) { best = d; s0 = s; } } if (best > 2) q.push([v, s0]); }
      let g = { a: m, b: 0 }, l = q; for (let k = 0; k < 4 && l.length > 3; k++) { const mv = l.reduce((s, p) => s + p[0], 0) / l.length, ms = l.reduce((s, p) => s + p[1], 0) / l.length, b = l.reduce((s, p) => s + (p[0] - mv) * (p[1] - ms), 0) / (l.reduce((s, p) => s + (p[0] - mv) ** 2, 0) || 1); g = { a: ms - b * mv, b, n: l.length }; const err = mitte(l.map((p) => Math.abs(p[1] - g.a - b * p[0]))); l = l.filter((p) => Math.abs(p[1] - g.a - b * p[0]) <= Math.max(0.6, err * 2)); } tor.push(g);
    }
    if (T.neben !== undefined) tor.forEach((g) => { g.b = 0; });
    tor.forEach((g, k) => { if (!(g.n > 7) || Math.abs(g.b) > 1.5) Object.assign(g, { a: k ? i1 : i0, b: Math.abs(tor[1 - k].b) < 1.5 ? tor[1 - k].b : 0, unklar: true }); }); // Portal im Gelände nicht zu erkennen: Ende laut Karte
    if (T.schub) { tor[0].a -= T.schub[0]; tor[1].a += T.schub[1]; }
    if (T.nachbar) for (const r of [0, 1]) w[r] = w[r].map(([v, st], i) => (nb[r][i] < 13 && (st < 0.8 || v > nb[r][i]) ? [nb[r][i] + 0.1, 0] : [v, st])); // knapp überlappend, damit zwischen den Fahrbahnen keine Fuge bleibt
    const ende = (i, d) => { let leer = 0; while (i > 1 && i < n - 1 && leer < 5) { i += d; leer = w[0][i][1] < 0.8 && w[1][i][1] < 0.8 ? leer + 1 : 0; } return i - d * leer; };
    von = Math.min(ende(Math.round(tor[0].a) - 1, -1), Math.round(tor[0].a) - (T.vorfeld ?? VORFELD)); bis = Math.max(ende(Math.round(tor[1].a) + 1, 1), Math.round(tor[1].a) + VORFELD);
    if (T.blind !== undefined) bis = i1; if (T.halt) von = Math.max(von, A.reduce((b, p, i) => (hyp(p[0] - T.halt[0], p[1] - T.halt[1]) < hyp(A[b][0] - T.halt[0], A[b][1] - T.halt[1]) ? i : b), 0)); if (tor[0].innen) von = tor[0].a; if (tor[1].innen) bis = tor[1].a;
  }
  const t0 = tor[0].a, t1 = tor[1].a, offen = (i) => i >= von && i <= bis && (i < t0 - 1.5 || i > t1 + 1.5);
  // Breite der Fahrbahn je Meter: Jeder Weg der Kette hat seine eigene, am Übergang läuft sie über 24 m zusammen
  const teile = [T.weg, ...(T.kette ?? [])].map((id) => alleWege.find((q) => q.id === id)).map((q) => ({ p: q.p, w: q.w ?? roadWidth(q.t, 0) })), ab = (p, x, z) => { let d = Infinity; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], ex = p[i][0] - ax, ez = p[i][1] - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, hyp(ax + ex * u - x, az + ez * u - z)); } return d; };
  const roh1 = A.map(([x, z]) => teile.reduce((b, q) => { const d = ab(q.p, x, z); return d < b.d - 0.01 ? { d, w: q.w } : b; }, { d: Infinity, w: teile[0].w }).w), bahn = teile.length < 2 ? roh1 : roh1.map((_, i) => { const q = roh1.slice(Math.max(0, i - 12), i + 13); return q.reduce((s, v) => s + v, 0) / q.length; });
  const halb0 = bahn[0] / 2 + (T.neben ?? 0), innen = (i) => i > t0 - 0.5 && i < t1 + 0.5;
  // Fahrbahnen, die mit im Trog liegen (`mit` samt ihrer Fortsetzung vor den Portalen): So weit muss die Wand mindestens stehen
  const kette = [T.weg, ...(T.kette ?? [])], dazu = T.mit?.length && !T.gleis ? [...mit, ...alleWege.filter((q) => isRoad(q.t) && !kette.includes(q.id) && !mit.includes(q) && mit.some((m) => [m.p[0], m.p.at(-1)].some((e) => [q.p[0], q.p.at(-1)].some((f) => hyp(e[0] - f[0], e[1] - f[1]) < 0.3))))] : [];
  const mitRand = (i, r) => { let s = 0; const n = N[i], a = A[i]; for (const q of dazu) for (let j = 1; j < q.p.length; j++) { const [bx, bz] = q.p[j - 1], ex = q.p[j][0] - bx, ez = q.p[j][1] - bz, d = n[0] * ez - n[1] * ex, l = hyp(ex, ez); if (Math.abs(d) < 0.8 * l) continue; const v = ((bx - a[0]) * ez - (bz - a[1]) * ex) / d, u = ((bx - a[0]) * n[1] - (bz - a[1]) * n[0]) / d; if (u >= 0 && u <= 1 && (r ? v > 1 : v < -1) && Math.abs(v) < 24) s = Math.max(s, Math.abs(v) + (q.w ?? roadWidth(q.t, 0)) / 2 + SAUM); } return s; };
  const breit = w.map((l, r) => { const roh2 = l.map((q, i) => (offen(i) ? (T.frei ? Math.min(Math.max(q[0] || 0, T.frei[r]), nb[r][i] + 0.1) : q[0]) : NaN)), m = (a, b) => fuellen(glatt(roh2.slice(a, b), 6, 3), T.neben === undefined ? 4 : halb0), k0 = Math.floor(t0), k1 = Math.ceil(t1), a = m(von, k0 - 1), b = m(k1 + 2, bis + 1), o = A.map(() => NaN); a.forEach((v, i) => (o[von + i] = v)); b.forEach((v, i) => (o[k1 + 2 + i] = v)); // zwischen den Portalen stetig von einer Weite zur anderen
    const v0 = a.at(-1) ?? b[0] ?? 4, v1 = b[0] ?? v0; for (let i = k0 - 1; i < k1 + 2; i++) o[i] = v0 + ((v1 - v0) * (i - k0 + 1)) / (k1 - k0 + 3);
    if (!T.gleis && isRoad(W.t)) { let mehr = 0; const soll = A.map((_, i) => Math.max(bahn[i] / 2 + SAUM, mitRand(i, r))); for (let i = von; i <= bis; i++) { let s = 0; for (let k = Math.max(von, i - 12); k <= Math.min(bis, i + 12); k++) if (!innen(k)) s = Math.max(s, soll[k] - Math.max(0, Math.abs(k - i) - 2) * 0.25); if (!innen(i) && o[i] < s) { mehr = Math.max(mehr, s - o[i]); o[i] = s; } } if (process.env.TROG && mehr) console.log(`Trog ${T.name} Seite ${r}: bis ${mehr.toFixed(2)} m breiter`); }
    if (T.neben !== undefined || T.weit) for (let i = von; i <= bis; i++) if (innen(i)) o[i] = T.weit ? T.weit[r] : Math.min(bahn[i] / 2 + (T.neben ?? 0), nb[r][i] - 0.12); return o; });
  // Oberkanten beidseits, 1,6 m hinter der Wand; bei `offen` auf der Schulter der Böschung
  const oben = [0, 1].map((r) => A.map((_, i) => { if (i < von || i > bis) return NaN; let v = breit[r][i] + RAND; const s = r ? 1 : -1; if (T.offen && i > t0 - 1 && i < t1 + 1) { while (v < 24 && (h(i, s * (v + 2)) - h(i, s * v) > 0.35 || h(i, s * v) < boden[i] + 2.4)) v += 0.5; } return h(i, s * v); }));
  const schulter = T.offen ? [0, 1].map((r) => A.map((_, i) => { if (i < von || i > bis) return 0; let v = breit[r][i] + RAND; const s = r ? 1 : -1; while (v < 24 && (h(i, s * (v + 2)) - h(i, s * v) > 0.35 || h(i, s * v) < boden[i] + 2.4)) v += 0.5; return v; })) : null;
  // Fahrbahnhöhe: im Trog gemessen, unter der Decke geradlinig von Portal zu Portal
  // Mündet er in einen anderen Tunnel, gilt dessen Höhe, solange sich beide überlappen
  const auf = (m, i) => { let d = Infinity, h = 0, b = 0; for (let k = m.von; k <= m.bis; k++) { const e = hyp(m.A[k][0] - A[i][0], m.A[k][1] - A[i][1]); if (e < d) { d = e; h = m.y[k]; b = m.bahn[k] / 2 + (m.neben ?? 0); } } return { d, h, b }; }, eigen = (i) => bahn[i] / 2 + (T.neben ?? 0);
  const fest = A.map(() => NaN); for (const m of (T.an ?? []).map((q) => fertig.find((f) => f.name === q)).reverse()) for (let i = von; i <= bis; i++) { const q = auf(m, i); if (q.d < q.b + eigen(i) && !offen(i) && (tor[0].innen || i > t0 + 10) && (tor[1].innen || i < t1 - 10)) fest[i] = q.h; }
  const am = (k) => { const l = []; for (let i = von; i <= bis; i++) if (fest[i] === fest[i]) l.push(fest[i]); return k ? l.at(-1) : l[0]; }, tor0 = () => mitte([2, 3, 4].map((k) => boden[Math.floor(t0) - k])), tor1 = () => mitte([2, 3, 4].map((k) => boden[Math.ceil(t1) + k]));
  const y = boden.map((v, i) => (offen(i) || T.offen ? v : NaN)), y0 = tor[0].innen ? fest[von] === fest[von] ? fest[von] : (am(0) ?? tor1()) : tor0(), y1 = tor[1].innen ? fest[bis] === fest[bis] ? fest[bis] : (am(1) ?? y0) : T.blind !== undefined ? y0 - GEFAELLE * (t1 - t0) : tor1();
  { let a = [t0, y0]; for (let i = Math.max(von, Math.ceil(t0)); i <= bis; i++) if (fest[i] === fest[i] || i >= t1) { const b = [Math.min(i, Math.max(t1, i)), fest[i] === fest[i] ? fest[i] : y1]; for (let k = von; k <= bis; k++) if (y[k] !== y[k] && k <= b[0]) y[k] = a[1] + ((b[1] - a[1]) * Math.max(0, Math.min(1, (k - a[0]) / (b[0] - a[0] || 1)))); a = b; if (i >= t1) break; } for (let i = von; i <= bis; i++) if (y[i] !== y[i]) y[i] = y1; }
  const rampen = [...(T.rampen ?? []).map((id) => [id, 0]), ...(T.daneben ?? []).map((id) => [id, 2.5])].map(([id, plus]) => ({ p: alleWege.find((w) => w.id === id).p, plus }));
  if (T.tief) { // so tief, dass die Decke überall unter dem Gelände bleibt, Rampen höchstens so steil wie STEIL
    const k0 = Math.ceil(t0), k1 = Math.floor(t1), zu = (i, v) => { const [l, r] = T.zu, a = HO(...P(i, -l)); return a + ((HO(...P(i, r)) - a) * (v + l)) / (l + r); }, steil = T.steil ?? STEIL, lichte = T.lichte ?? LICHTE;
    for (let i = k0 + (tor[0].innen ? 0 : 8); i <= k1 - (tor[1].innen ? 0 : 8); i++) if (fest[i] !== fest[i]) for (let v = -breit[0][i] - (nb[0][i] < 13 ? 0 : 1); v <= breit[1][i] + (nb[1][i] < 13 ? 0 : 1); v += 1) { if (gestoert(rampen, ...P(i, v), v)) continue; y[i] = Math.min(y[i], (T.zu ? zu(i, v) : HO(...P(i, v))) - lichte - DECKE); }
    const oben2 = T.unter && fertig.find((f) => f.name === T.unter); if (oben2) for (let i = von; i <= bis; i++) { const q = auf(oben2, i); if (q.d < q.b + eigen(i) + 0.4) y[i] = Math.min(y[i], q.h - lichte - 0.6); }
    for (const [x, z, h] of T.hoechstens ?? []) { let i = von; for (let k = von; k <= bis; k++) if (hyp(A[k][0] - x, A[k][1] - z) < hyp(A[i][0] - x, A[i][1] - z)) i = k; for (let k = i - 3; k <= i + 3; k++) if (k >= von && k <= bis) y[k] = Math.min(y[k], h); }
    for (let i = k0 + 1; i <= k1; i++) y[i] = Math.min(y[i], y[i - 1] + steil); for (let i = k1 - 1; i >= k0; i--) y[i] = Math.min(y[i], y[i + 1] + steil);
    const g = glatt(y.slice(k0, k1 + 1), 0, 12); g.forEach((v, i) => { const e = Math.min(1, i / 12, (g.length - 1 - i) / 12); y[k0 + i] = Math.min(y[k0 + i], v) * e + y[k0 + i] * (1 - e); });
  }
  const yy = glatt(y.slice(von, bis + 1), 2, 4); yy.forEach((v, i) => (y[von + i] = v));
  { const ab = A.map((_, i) => (fest[i] === fest[i] ? fest[i] - y[i] : NaN)); for (let i = von; i <= bis; i++) { let d = 0, k = 99; for (let j = Math.max(von, i - 14); j <= Math.min(bis, i + 14); j++) if (ab[j] === ab[j] && Math.abs(j - i) < k) { k = Math.abs(j - i); d = ab[j]; } if (k < 99) y[i] += d * (1 - k / 15); } }
  // Oberes Ende: auf die Höhe des Höhenrasters (3,875 m) auslaufen, sonst bleibt dort eine Stufe
  const R = 3.875, raster = ([x, z]) => { const i = Math.floor(x / R), j = Math.floor(z / R), u = x / R - i, v = z / R - j, q = (a, b) => eben((i + a) * R, (j + b) * R); return u + v <= 1 ? q(0, 0) + u * (q(1, 0) - q(0, 0)) + v * (q(0, 1) - q(0, 0)) : q(1, 1) + (1 - u) * (q(0, 1) - q(1, 1)) + (1 - v) * (q(1, 0) - q(1, 1)); };
  for (const [e, d] of [[von, 1], [bis, -1]].filter(([, r]) => (r > 0 ? !tor[0].innen : T.blind === undefined && !tor[1].innen))) { const f = (T.halt && d > 0 ? T.halt[2] : raster(A[e])) - y[e]; for (let k = 0; k < 6; k++) y[e + d * k] += f * (1 - k / 6); }
  return { name: T.name, rampen, neben: T.neben, innen: T.innen, art: isRoad(W.t) || T.gleis ? 1 : 2, wege: [W.id, ...mit.map((q) => q.id), ...(T.kette ?? [])], offen: !!T.offen, tief: !!T.tief, zu: T.zu ?? null, hoch: T.hoch ?? 0, nb: T.nachbar ? nb.map((l) => l.map((v) => v < 13)) : null, A, N, von, bis, tor, breit, oben, schulter, y, bahn };
}
/** Liegt die Stelle, `v` Meter neben der Achse, im Trog einer offenen Rampe daneben? */
function gestoert(rampen, x, z, v) { return rampen.some(({ p, plus }) => { let d = Infinity; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], ex = p[i][0] - ax, ez = p[i][1] - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, hyp(ax + ex * u - x, az + ez * u - z)); } return d < Math.max(1.5, Math.abs(v) + plus); }); }
/** Punkt der Achse bei `s` (auch zwischen den Schritten), `v` Meter daneben. */
export function punkt(m, s, v) { const i = Math.max(0, Math.min(m.A.length - 2, Math.floor(s))), k = s - i, a = m.A[i], b = m.A[i + 1], n = m.N[i], o = m.N[i + 1]; return [a[0] + (b[0] - a[0]) * k + (n[0] + (o[0] - n[0]) * k) * v, a[1] + (b[1] - a[1]) * k + (n[1] + (o[1] - n[1]) * k) * v]; }
/** Portal als Strecke [links, rechts] von Wand zu Wand. */
export const portal = (m, k) => { const g = m.tor[k], i = Math.round(g.a); return [-m.breit[0][i], m.breit[1][i]].map((v) => punkt(m, g.a + g.b * v, v)); };

/** Kante des Trogs auf einer Seite (0 links, 1 rechts) von Meter `a` bis `b`, alle 2 m ein Punkt, gerade Stücke zusammengefasst. */
function kante(m, r, a, b) {
  const p = []; for (let s = a; ; s = Math.min(b, s + 2)) { const i = Math.max(m.von, Math.min(m.bis, Math.round(s))); p.push(punkt(m, s, (r ? 1 : -1) * m.breit[r][i])); if (s >= b) break; }
  const out = [p[0]]; for (let i = 1, v = 0; i < p.length - 1; i++) { const q = p[v], e = p[i + 1], l = hyp(e[0] - q[0], e[1] - q[1]) || 1; for (let k = v + 1; k <= i; k++) if (Math.abs((p[k][0] - q[0]) * (e[1] - q[1]) - (p[k][1] - q[1]) * (e[0] - q[0])) / l > 0.04 || l > 26) { out.push(p[i]); v = i; break; } }
  if (p.length > 1) out.push(p.at(-1)); return out;
}
/** Stücke eines Tunnelwegs vor und hinter den Portalen: Die Karte zählt oft mehr Straße zum Tunnel, als überdeckt ist. */
function davor(m, p) {
  const f = [p[0]]; for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], n = Math.max(1, Math.round(hyp(b[0] - a[0], b[1] - a[1]))); for (let k = 1; k <= n; k++) f.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
  const s = f.map(([x, z]) => { let i = 0, d = Infinity; m.A.forEach((q, k) => { const e = (q[0] - x) ** 2 + (q[1] - z) ** 2; if (e < d) { d = e; i = k; } }); return d < 400 ? i : NaN; });
  return [0, 1].flatMap((k) => { const g = m.tor[k], r = Math.abs(g.b) * 3, l = f.filter((_, i) => (k ? s[i] > g.a + r : s[i] < g.a - r)); return l.length > 2 ? [l.filter((_, i) => i % 3 === 0 || i === l.length - 1)] : []; });
}
/**
 * Einschnitte (`art` 1: offener Trog, 2: überdeckt) und Angaben für das Höhenraster, reine Daten für die Rechenprozesse.
 * `eben`: Höhe mit geebneten Straßen, dort laufen die Tröge oben aus.
 * `strassen`: Fahrbahnen mit Breite `w`, `alle`: alle Straßen, Wege und Gleise der Karte.
 */
export function unterfuehrungen(strassen, alle, H, eben = H) {
  const wege = alle.filter((w) => isRoad(w.t) || isPath(w.t) || isRail(w.t)), kreuzend = alle.filter((w) => !isTunnel(w.t) && !(w.t.bridge && w.t.bridge !== 'no') && (isRoad(w.t) || isPath(w.t) || /^(rail|light_rail|tram)$/.test(w.t.railway ?? ''))).map((w) => ({ p: w.p, halb: w.t.railway ? 2.2 : isRoad(w.t) ? (w.w ?? 6) / 2 + 1 : 1.2 }));
  const cuts = [], hoehen = [], reste = [], ids = new Set(), HO = (x, z) => deckel(hoehen, H, x, z) ?? H(x, z);
  for (const T of TUNNEL) {
    const W = wege.find((w) => w.id === T.weg), m = messen(T, wege, H, kreuzend.filter((k) => k.p.some(([x, z]) => hyp(x - W.p[0][0], z - W.p[0][1]) < 400)), HO, eben, hoehen), xs = m.A.slice(m.von, m.bis + 1).map((q) => q[0]), zs = m.A.slice(m.von, m.bis + 1).map((q) => q[1]); hoehen.push({ ...m, box: [Math.min(...xs) - 30, Math.min(...zs) - 30, Math.max(...xs) + 30, Math.max(...zs) + 30] });
    const P = [portal(m, 0), portal(m, 1)], tore = P.map(([a, b]) => [...a, ...b]), seite = (k, r) => m.tor[k].a + m.tor[k].b * (r ? 1 : -1) * m.breit[r][Math.round(m.tor[k].a)];
    const linie = (a, b) => { const o = []; for (let s = a; ; s = Math.min(b, s + 4)) { const [x, z] = punkt(m, s, 0), i = Math.floor(s), k = s - i; o.push([x, k > 0 ? m.y[i] + ((m.y[i + 1] ?? m.y[i]) - m.y[i]) * k : m.y[i], z]); if (s >= b) return o; } };
    const t0 = Math.floor(m.tor[0].a), t1 = Math.ceil(m.tor[1].a), quer = 9;
    // Decke: lichte Höhe, so viel das Gelände darüber hergibt
    let frei = 9; for (let i = t0 + Math.ceil(saum(m, 0)) + 2; i <= t1 - Math.ceil(saum(m, 1)) - 2; i++) frei = Math.min(frei, (T.offen ? Math.max(Math.min(m.oben[0][i], m.oben[1][i]), T.hoch ? m.y[i] + T.hoch : -Infinity) : Math.min(...[-3, 0, 3].filter((v) => !gestoert(m.rampen, ...punkt(m, i, v), v)).map((v) => HO(...punkt(m, i, v))))) - m.y[i]);
    const dach = Math.min(m.art === 1 ? (T.lichte ?? LICHTE) : 2.8, frei - 0.55), bahn = m.art === 1 && !T.gleis ? [{ v: 0, w: W.w }] : [], blind = T.blind !== undefined, box = hoehen.at(-1).box, gleis = T.gleis ? wege.filter((q) => isRail(q.t) && (q.id === T.weg || T.mit?.includes(q.id) || (!isTunnel(q.t) && q.p.some(([x, z]) => x > box[0] && z > box[1] && x < box[2] && z < box[3])))).map((q) => q.p) : null; // samt den Gleisen im Trog
    for (const id of T.gleis ? [] : T.mit ?? []) { const q = strassen.find((s) => s.id === id); if (!q) continue; const M = punkt(m, (m.tor[0].a + m.tor[1].a) / 2, 0), i = Math.round((m.tor[0].a + m.tor[1].a) / 2), v = Math.min(...q.p.map((p) => Math.abs((p[0] - M[0]) * m.N[i][0] + (p[1] - M[1]) * m.N[i][1]))); bahn[0].v = -v; bahn.push({ v, w: q.w }); }
    const halb = Math.max(0, ...bahn.map((b) => Math.abs(b.v) + b.w / 2)), streifen = (a, b) => bahn.map((q) => { const p = []; for (let s = a; s <= b; s += 2) p.push(punkt(m, s, q.v)); return { p, w: q.w }; }).flatMap((q) => { // je Breite ein Stück
      if (T.mit?.length || !T.kette) return [q]; const l = []; for (let i = 0; i < q.p.length; i++) { const w = Math.round((m.bahn[Math.min(m.bahn.length - 1, a + i * 2)] ?? q.w) * 5) / 5; if (!l.length || l.at(-1).w !== w) { if (l.length) l.at(-1).p.push(q.p[i]); l.push({ p: [q.p[i]], w }); } else l.at(-1).p.push(q.p[i]); } return l.filter((v) => v.p.length > 1); });
    const ende = (s) => [0, 1].flatMap((r) => punkt(m, s, (r ? 1 : -1) * m.breit[r][s])), offen = (a, b, k) => ({ art: 1, dach: 0, halb: gleis ? 99 : 0, tore: [tore[k], ende(k ? m.bis : m.von)], ring: [...(k ? [P[1][0]] : []), ...kante(m, 0, a[0], b[0]), ...(k ? [] : [P[0][0], P[0][1]]), ...kante(m, 1, a[1], b[1]).reverse(), ...(k ? [P[1][1]] : [])], line: linie(k ? Math.max(m.von, t1 - quer) : m.von, k ? m.bis : Math.min(m.bis, t0 + quer)), belag: [], gleis });
    if (!T.innen?.[0]) cuts.push(offen([m.von, m.von], [0, 1].map((r) => seite(0, r) - 0.4), 0)); if (!blind && !T.innen?.[1]) cuts.push(offen([0, 1].map((r) => seite(1, r) + 0.4), [m.bis, m.bis], 1));
    cuts.push({ art: 2, dach, halb: bahn.length ? halb : 99, halbe: T.kette && !T.mit?.length ? m.A.slice(t0, t1 + 1).map((q, i) => [...q, m.bahn[t0 + i] / 2]) : null, tore: blind ? [tore[0]] : tore.filter((_, k) => !T.innen?.[k]), gleis, ring: [P[0][0], ...kante(m, 0, seite(0, 0) + 0.4, seite(1, 0) - 0.4), P[1][0], P[1][1], ...kante(m, 1, seite(0, 1) + 0.4, seite(1, 1) - 0.4).reverse(), P[0][1]], line: linie(T.innen?.[0] ? m.von : t0 - quer, blind || T.innen?.[1] ? m.bis : t1 + quer), streifen: streifen(T.innen?.[0] ? m.von : t0 - 4, T.innen?.[1] ? m.bis : t1 + 4), wege: m.wege, weg: W.t, name: T.name, tief: m.tief });
    if (T.an) { // Verzweigung: Den Boden dort hat schon der andere Tunnel, die Fahrbahnen gehen ineinander über
      const c = cuts.at(-1), an = T.an.map((n) => cuts.find((q) => q.art === 2 && q.name === n)); c.ohne = an.map((q) => q.ring); for (const q of an) { const eigen = c.eigen ?? c.streifen; q.eigen ??= q.streifen; q.streifen = [...q.streifen, ...eigen]; c.eigen = eigen; c.streifen = [...c.streifen, ...q.eigen]; } }
    m.wege.forEach((id) => { ids.add(id); const w = wege.find((q) => q.id === id); if (w) for (const p of davor(m, w.p)) reste.push({ id, p }); });
  }
  hoehen.sort((a, b) => b.offen - a.offen); return { cuts, hoehen, ids, reste }; // ergänzte Überdeckungen zuerst
}
/** So weit (m) hinter dem Portal stimmt die Höhe des Geländemodells wieder; wo es das Portal nicht scharf zeigt, erst nach 16 m. */
const saum = (m, k) => (m.tor[k].unklar ? 16 : 2.5);
/** Höhe des Geländes an und über einer Unterführung (Punkte im Trog bekommen die Höhe der Oberkante daneben), sonst null. */
export function deckel(hoehen, H, x, z) {
  for (const m of hoehen) {
    if (x < m.box[0] || z < m.box[1] || x > m.box[2] || z > m.box[3]) continue; let i = m.von, d = Infinity; const such = (a, b, f) => { for (let k = a; k <= b; k += f) { const q = (m.A[k][0] - x) ** 2 + (m.A[k][1] - z) ** 2; if (q < d) { d = q; i = k; } } };
    if (m.bis - m.von > 400) { such(m.von, m.bis, 10); if (d > 2500) continue; such(Math.max(m.von, i - 10), Math.min(m.bis, i + 10), 1); } else such(m.von, m.bis, 1);
    const e = [x - m.A[i][0], z - m.A[i][1]], v = e[0] * m.N[i][0] + e[1] * m.N[i][1], s = i + e[0] * m.N[i][1] - e[1] * m.N[i][0], wl = m.breit[0][i], wr = m.breit[1][i], p0 = m.tor[0].innen ? -1e4 : m.tor[0].a + m.tor[0].b * v, p1 = m.tor[1].innen ? 1e4 : m.tor[1].a + m.tor[1].b * v; if (s < m.von - 0.5 || s > m.bis + 0.5) continue;
    const ueber = s > p0 - HAUPT && s < p1 + HAUPT, s0 = saum(m, 0), s1 = saum(m, 1), innen = (q) => Math.max(p0 + s0, Math.min(p1 - s1, q));
    if (m.zu && ueber && v > -m.zu[0] && v < m.zu[1] && ((s >= p0 && s <= p1) || (v >= -wl - RAND && v <= wr + RAND))) { const [a, b] = m.zu, q = innen(s), h = H(...punkt(m, q, -a)); return h + ((H(...punkt(m, q, b)) - h) * (v + a)) / (a + b); }
    if (m.schulter && ueber) { // Überdeckung ergänzen: von Schulter zu Schulter, schräg wie der Verkehrsweg darüber
      const j = Math.round(innen(s)), sl = m.schulter[0][j], sr = m.schulter[1][j]; if (v < -sl - 1 || v > sr + 1) continue; if ((s < p0 || s > p1) && (v < -wl - RAND || v > wr + RAND)) continue;
      const b = m.tor[0].b + (m.tor[1].b - m.tor[0].b) * Math.max(0, Math.min(1, (s - p0) / (p1 - p0))), f = (r, u) => { const k = Math.max(Math.ceil(m.tor[0].a), Math.min(Math.floor(m.tor[1].a), Math.round(innen(s) + b * u))); return m.oben[r][k]; }; return Math.max(m.hoch ? m.y[Math.round(innen(s))] + m.hoch : -Infinity, f(0, -v - sl) + (f(1, sr - v) - f(0, -v - sl)) * Math.max(0, Math.min(1, (v + sl) / (sl + sr))));
    }
    if (v < -wl - RAND || v > wr + RAND || m.schulter) continue; if (!ueber && ((m.nb?.[0][i] && v < -wl) || (m.nb?.[1][i] && v > wr))) continue; // jenseits der Mitte gilt der Trog der Nachbarröhre
    if (ueber) { if (m.hoch) { const q = innen(s); return Math.max(H(...punkt(m, q, v)), m.y[Math.round(q)] + m.hoch); } if (s > p0 + s0 && s < p1 - s1) continue; return H(...punkt(m, innen(s), v)); }
    const l = H(...punkt(m, s, -wl - RAND)), r = H(...punkt(m, s, wr + RAND)); const eng = wl + wr < 6.5; if (m.nb?.[0][i]) return eng || wr - v < 4.2 ? r : l; if (m.nb?.[1][i]) return eng || v + wl < 4.2 ? l : r; // Trog der Nachbarröhre: nur an der Außenwand hoch (das Raster ist 3,9 m weit)
    return l + (r - l) * Math.max(0, Math.min(1, (v + wl + RAND) / (wl + wr + 2 * RAND)));
  }
  return null;
}
