/**
 * Welche Leuchte steht wo in Bonn? Nach den Angaben der Karte (Mastform, Zahl der Lampen, Seil), sonst nach Viertel und Straße, wie sie auf Fotos zu sehen sind:
 * Peitschenmasten an Hauptstraßen, kurze Ansatzleuchten in Wohnstraßen, grüne Laternen in der Südstadt, Kugelleuchten in der Innenstadt, Kandelaber am Markt,
 * dunkle Laternen in den Ortskernen, Pilzleuchten an Wegen, Gabelmasten mit gewölbtem Segel an der Friedrich-Ebert-Allee. Bauformen: `src/bonn/leuchten.ts`.
 */
import { leuchte } from '../../src/bonn/leuchten.ts';
import { BIT } from './raster.mjs';
import { RANK, isBridge, isTunnel } from './strassen.mjs';

const N = Object.fromEntries(['Ansatzleuchte', 'Bogenleuchte', 'Doppelleuchte', 'Suedstadtlaterne', 'Stadtlaterne', 'Marktkandelaber', 'Kugelkandelaber', 'Rheinleuchte', 'Seilleuchte', 'Pilzleuchte', 'Segelleuchte'].map((n) => [n, leuchte(n)]));
/** Viertel (Spielmeter): die Innenstadt im Cityring und die Südstadt beidseits der Bahn bis zur Reuterstraße. */
export const INNENSTADT = [[-10450, -150], [-10395, -620], [-10010, -680], [-9640, -720], [-9560, -250], [-9790, -60], [-10060, 20], [-10250, -80]];
const SUEDSTADT = [[-10060, 30], [-9790, -40], [-9560, 180], [-9010, 1290], [-9145, 1385], [-9500, 1370], [-10660, 915], [-10560, 560], [-10110, 60]];
/** Ortskerne mit dunklen Laternen: Duisdorf, Beuel, Bad Godesberg [x, z, Halbmesser]. */
const ORTSKERNE = [[-13880, 1810, 300], [-8640, -830, 330], [-6440, 5340, 330]];
const MARKT = [-9928, -402, 62];
/** Enge Straßen mit Leuchten am Seil zwischen den Häusern. */
const SEIL = /^(Heerstraße|Breite Straße|Hausdorffstraße|Maxstraße|Wolfstraße|Dorotheenstraße|Vorgebirgsstraße|Franzstraße)$/;
export const drin = (r, x, z) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };

/** Nächste Straße: Weg, Abstand vom Fahrbahnrand (m), Fußpunkt und Richtung. */
function strasse(c, x, z, max = 16) {
  let b = null; for (const w of c.strasseI.near(x - max, z - max, x + max, z + max)) {
    if (isTunnel(w.t) || isBridge(w.t) || RANK[w.t.highway] > 6) continue;
    for (let i = 1; i < w.p.length; i++) { const [ax, az] = w.p[i - 1], dx = w.p[i][0] - ax, dz = w.p[i][1] - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)), qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(x - qx, z - qz) - w.w / 2; if (d < (b?.d ?? max)) { const L = Math.sqrt(l); b = { w, d, x: qx, z: qz, dx: dx / L, dz: dz / L }; } }
  } return b;
}
/** Bauform für die Laterne an (x, z); `t` = Angaben der Karte. Liefert { n } oder für die Leuchte am Seil { n, x, z, dx, dz } mit der Lage über der Fahrbahn. */
export function leuchtenform(c, x, z, t = {}) {
  const s = strasse(c, x, z), k = s ? RANK[s.w.t.highway] : 9, zahl = parseInt(t['light:count'], 10) || 1, city = drin(INNENSTADT, x, z), kern = ORTSKERNE.some(([a, b, r]) => Math.hypot(a - x, b - z) < r);
  if (Math.hypot(MARKT[0] - x, MARKT[1] - z) < MARKT[2]) return { n: N.Marktkandelaber };
  if (s && s.d < 6 && (t.support === 'wire' || t.lamp_mount === 'wire' || (SEIL.test(s.w.t.name ?? '') && !t.lamp_mount && k >= 4))) { // Seil quer über die Straße: nur, wo beidseits Häuser stehen, an denen es hängt
    const w = [1, -1].map((v) => c.R.ray(s.x, s.z, -s.dz * v, s.dx * v, 12, (b) => b & BIT.haus)); if (w.every((d) => d > 3 && d < 8.8)) return { n: N.Seilleuchte, x: s.x, z: s.z, dx: s.dx, dz: s.dz };
  }
  if (zahl >= 3) return { n: N.Kugelkandelaber };
  const frei = !s || s.d > 5.5; // steht an einem Weg oder auf einem Platz
  if (frei) {
    if (city) return { n: N.Kugelkandelaber }; if (kern) return { n: N.Stadtlaterne };
    if (x < -9250 && x > -9640 && z > -1000 && z < 1300 && c.R.ray(x, z, 0.93, 0.36, 40, (b) => b & BIT.wasser) < 40) return { n: N.Rheinleuchte };
    return { n: N.Pilzleuchte };
  }
  if (k <= 4 && s.w.t.name === 'Friedrich-Ebert-Allee') return { n: N.Segelleuchte };
  if (zahl === 2) return { n: k <= 4 ? N.Doppelleuchte : N.Ansatzleuchte };
  if (t.lamp_mount === 'bent_mast') return { n: N.Bogenleuchte };
  if (kern && k >= 5) return { n: N.Stadtlaterne };
  if (k >= 5 && drin(SUEDSTADT, x, z)) return { n: N.Suedstadtlaterne };
  return { n: k <= 4 && !/^(straight|angled)_mast$/.test(t.lamp_mount ?? '') ? N.Bogenleuchte : N.Ansatzleuchte };
}
