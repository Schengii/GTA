/** Denkmäler, Wegekreuze, Kunst und Brunnen der Karte → Form aus `src/bonn/mal.ts`. Moderne Kunst bekommt eine allgemeine Form nach Werkstoff, kein Abbild. */
import { MALE, malZahl } from '../../src/bonn/mal.ts';

const NR = Object.fromEntries(MALE.map((m, i) => [m[0], i]));
const FROMM = /\bHl\b|Clio|Heilig|St\. |Sankt|Maria|Nepomuk|Antonius|Josef|Christus|Mutter ?gottes|Madonna/i, MENSCH = /Familie|Mann|Frau|Kind|Mutter|Paar|Mädchen|Junge|Figur|Tänzer|Lesende|Macke|Beethoven|Beuys|Wächter|Maternitas|Grazien/i;

/** Name der Form zu den Merkmalen eines Punkts, null = nichts aufstellen (Tafeln an Wänden, Gräber, Bilder, Kunst in Gebäuden). `r`: Halbmesser einer Fläche (m), `w`: Zufall. */
const num = (s) => { const v = parseFloat(String(s ?? '')); return v === v ? v : 0; };
export function malForm(t, r = 0, w = 0) {
  const art = t.artwork_type ?? '', m = t.memorial ?? '', stoff = t.material ?? '', h = t.historic ?? '', text = `${t.name ?? ''} ${t.description ?? ''} ${t.inscription ?? ''}`, denkmal = h === 'memorial' || h === 'monument', kunst = t.tourism === 'artwork';
  if (t.indoor === 'yes' || t.cemetery || /grave|plaque|outline|guenter/.test(m) || /mural|graffiti|painting|altar|relief|mosaic|pavement/.test(art) || num(t.level) > 0) return null;
  if (/stolperstein/.test(m)) return 'Stolperstein';
  if (m === 'ghost_bike') return 'Geisterrad';
  if (t.amenity === 'fountain') return /Christus|Martin|Grazien|Student|Markt/.test(text) || (r > 1.9 && r < 3.2) ? 'Brunnen-Figur' : r > 1.9 || /Kaiserbrunnen/.test(text) ? 'Brunnen-Gross' : w < 0.3 ? 'Brunnen-Quelle' : 'Brunnen-Schale';
  if (h === 'wayside_cross' || m === 'cross') return 'Wegekreuz';
  if (h === 'wayside_shrine') return 'Bildstock';
  if (/Jupiters/.test(text)) return 'Jupitersaeule';
  if ((denkmal || kunst) && /Kopie eines|Romanius|Paterno|Paternus|Clodius|PINTAIUS|Flußgott|tragische Maske|Matronis/i.test(text)) return 'Roemischer-Grabstein';
  if (m === 'war_memorial' || (denkmal && /gefallen|Krieger|Ehrenmal/i.test(text))) return 'Ehrenmal';
  if (m === 'bust' || (denkmal && /Kopf|Büste/.test(text))) return 'Bueste';
  if (m === 'statue' || art === 'statue') return FROMM.test(text) ? 'Standbild-Stein' : m === 'statue' ? (/stone|marble|sand/.test(stoff) ? 'Standbild-Marmor' : 'Standbild-Bronze') : /stone|marble/.test(stoff) ? 'Standbild-Marmor' : 'Plastik-Figur';
  if (m === 'stele' || art === 'stele') return 'Stele';
  if (kunst || m === 'sculpture') {
    if (art && !/sculpture|statue|installation|land_art/.test(art) || !art && !m && !stoff) return null;
    if (/weathering/.test(stoff)) return 'Plastik-Rost'; if (/steel|metal|alumin|iron/.test(stoff)) return 'Plastik-Stahl'; if (MENSCH.test(text)) return 'Plastik-Figur'; if (/bronze|brass/.test(stoff)) return 'Plastik-Bronze'; if (/stone|granite|marble|dolomite|concrete|basalt/.test(stoff)) return 'Plastik-Stein';
    return art === 'installation' ? 'Installation' : ['Plastik-Stahl', 'Plastik-Stein', 'Plastik-Bronze'][Math.floor(w * 3) % 3];
  }
  return denkmal ? 'Gedenkstein' : null;
}
/** Zahl fürs Kachelformat; Brunnen, deren Umriss die Karte kennt (Halbmesser `r`), in echter Größe. */
export const malNummer = (name, r = 0) => malZahl(NR[name], /^Brunnen/.test(name) && r ? Math.max(0.5, Math.min(2.2, r / { 'Brunnen-Gross': 4, 'Brunnen-Figur': 2.5 }[name] || 1)) : 1);
export const malRadius = (name) => MALE[NR[name]][1];
const HIMMEL = { N: 0, NE: 45, NO: 45, E: 90, O: 90, SE: 135, SO: 135, S: 180, SW: 225, W: 270, NW: 315 };
/** Blickrichtung aus der Karte in Grad (0 = Norden), NaN wenn keine da ist. */
export const blick = (t) => { const d = t.direction; if (!d) return NaN; const v = parseFloat(d); return v === v ? v : HIMMEL[d] ?? NaN; };
