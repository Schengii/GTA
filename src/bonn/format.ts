/**
 * Dateiformat der Bonner Kacheln (`public/bonn/<cx>_<cz>.bin`): geschrieben von `scripts/bonn/kacheln.mjs`, gelesen vom Hintergrund-
 * Programm (`bonn.worker.ts`). Eine Kachel ist so groß wie ein Chunk des Spiels. Lagen in Zentimetern ab der Nordwestecke, Höhen in
 * Zentimetern über y = 0; Folgen von Zahlen als Unterschied zum Vorgänger (packt sich mit gzip auf rund ein Drittel).
 * Ohne Abhängigkeiten, damit Node die Datei direkt einlesen kann.
 */
export const VERSION = 5;
/** Höhenpunkte je Seite einer Kachel: 64 Felder zu 3,875 m, dazu ringsum ein Punkt Rand (für nahtlose Normalen). */
export const HN = 67;

/** Bodenbeläge; die Nummern stehen in den Dateien. Fahrbahnen (`LOW`) liegen eine Bordsteinhöhe tiefer als alles andere. */
export const Ground = {
  rasen: 0, wiese: 1, garten: 2, wald: 3, acker: 4, beet: 5, kies: 6, erde: 7, sand: 8, asphalt: 9, gehasphalt: 10, platten: 11, pflaster: 12, kopfstein: 13,
  naturstein: 14, schotter: 15, spielfeld: 16, tartan: 17, asche: 18, grund: 19, beton: 20, gebuesch: 21, fahrpflaster: 22, parkplatz: 23, granit: 24, teichgrund: 25, wildpflaster: 26, steinwurf: 27,
  /** Fußgängerzonen (`scripts/bonn/belag.mjs`): Kleinpflaster in Reihen und in Segmentbögen, mit rötlichen Bogenreihen, roter Klinker, rote und dunkelgraue Betonplatten */ kleinpflaster: 28, bogen: 29, bogenrot: 30, klinker: 31, rotplatten: 32, grauplatten: 33, /** Rot eingefärbter Rad- oder Busstreifen (`radrot.mjs`) */ radrot: 34, /** Radweg aus rotem Betonpflaster neben der Fahrbahn */ radpflaster: 35,
  /** Zufahrten und Terrassen (`scripts/bonn/gaerten.mjs`): graues und rotbraunes Rechteckpflaster, große helle Platten */ hofgrau: 36, hofrot: 37, terrasse: 38, /** Gefliester Boden eines Freibeckens (`scripts/bonn/baeder.mjs`), sein Wasser steht in `water` */ becken: 39, /** Kunststoffbelag im Sportpark Nord (`scripts/bonn/stadion.mjs`) */ tartanblau: 43, tartangrau: 44, /** Efeu als Bodendecker neben den Stadtbahngleisen (`boden.mjs`) */ efeu: 45, // 40 bis 42 gehören Bordstein, Rinne und Untergrund (`buildGround.ts`)
} as const;
export type GroundKind = (typeof Ground)[keyof typeof Ground];
export const LOW: ReadonlySet<number> = new Set([Ground.asphalt, Ground.kopfstein, Ground.fahrpflaster, Ground.parkplatz, Ground.granit, Ground.radrot]);

/** Pflaster der Fußgängerzonen; dort steht in fast jedem Haus unten ein Laden. */
export const ZONE: ReadonlySet<number> = new Set([Ground.naturstein, Ground.kleinpflaster, Ground.bogen, Ground.bogenrot, Ground.klinker, Ground.rotplatten, Ground.grauplatten]);

/** Bauweise eines Hauses (bestimmt Fenster, Farben und Schmuck). */
export const Style = { schuppen: 0, gruenderzeit: 1, altbau: 2, nachkrieg: 3, modern: 4, buero: 5, halle: 6, kirche: 7, prunk: 8, glas: 9, einfamilien: 10, dach: 11, treibhaus: 12, fachwerk: 13 } as const;
/** Regelgeschoss und Achsmaß der Fenster je Bauweise (m); gleiche Zahlen im Shader (`materials.ts` baut sie ein) und in `scripts/bonn/haeuser.mjs`. */
export const STOREY = [2.6, 3.75, 3.3, 2.8, 3, 3.5, 6, 9, 4.6, 3.6, 2.75, 3, 3, 2.7] as const;
export const BAY = [2.6, 2.15, 2.3, 2.9, 3.3, 1.5, 5, 5.2, 3.1, 1.5, 3.1, 3, 1.5, 2.3] as const;
/** Fensteröffnung je Bauweise (m): Breite, Brüstung, Höhe. Shader (`materials.ts`) und Bauteile (`fassaden.ts`) rechnen damit. */
export const FENSTER = {
  w: [1, 1.06, 1, 1.42, 1.9, 1.3, 4.2, 1.5, 1.2, 1.4, 1.4, 1, 1, 0.86], sill: [1, 0.78, 0.86, 0.88, 0.32, 0.86, 2.9, 2.6, 0.72, 0.12, 0.9, 1, 1, 0.86], h: [1, 2.05, 1.52, 1.36, 2.15, 1.75, 1.4, 5.2, 2.5, 3.2, 1.32, 1, 1, 1.16],
} as const;
/** Art einer Fassade: fensterlose Brandwand, zur Straße, zum Hof; + 4: Innenwand einer offenen Stelle, endet an deren Decke. */
export const Side = { blind: 0, strasse: 1, hof: 2, innen: 4 } as const;

/** Fläche eines Belags: Außenring und Löcher, je [x, z, x, z, …] in cm. */
export interface Area { kind: number; rings: number[][] }
/** Fassade: Fußpunkt (x, z) in cm, Richtung (dx, dz) als Einheitsvektor × 10000, sichtbare Flächen als [s, y, s, y, …] in cm (s entlang der Wand, y absolut). */
export interface Facade { x: number; z: number; dx: number; dz: number; side: number; polys: number[][]; /** Läden im Erdgeschoss: Mitte entlang der Wand (cm) und Art (`SHOPS`) */ shops: [number, number][] }
/** Dachfläche: Ring [x, y, z, …] in cm. */
export interface Roof { rings: number[][] }
export interface House {
  style: number; /** Farbe der Wände und des Dachs (0xRRGGBB, 0 = nach Bauweise wählen) */ color: number; roofColor: number;
  /** Boden und Traufe (cm), Geschosse, Zufallszahl 0–255 */ base: number; eave: number; levels: number; seed: number; /** Baujahr, bekannt oder nach dem Zensus geschätzt (0 = unbekannt) */ jahr: number;
  /** Straße und Hausnummer, Name (nur bekannte Bauten) */ adr: string; name: string;
  /** Grundrisse der Teile für Kollision: Oberkante (cm) und Ring [x, z, …]; `unten`: Unterkante, wenn das Haus darunter offen ist */ solids: { top: number; ring: number[]; unten?: number }[];
  facades: Facade[]; roofs: Roof[]; /** Offene Stellen unter dem Haus (Durchfahrt, Arkade, auskragendes Geschoss): Unterkante der Decke (cm), Ringe und Stützen [x, z, …] */ tore: Tor[]; gauben: Gaube[];
}
/** Dachgaube aus dem Oberflächenmodell: Fuß der Front auf dem Dach (cm), Blickrichtung (Zehntelgrad), Breite und Höhe (cm), Dachneigung (Hundertstel). */
export interface Gaube { x: number; y: number; z: number; w: number; b: number; h: number; tan: number }
export interface Tor { y: number; rings: number[][]; stuetzen: number[] }
/** Linienzug mit Art und bis zu drei Zahlen (Breite, Höhe … in cm). */
export interface Line { kind: number; a: number; b: number; pts: number[]; name?: string }
/** Einzelnes Ding: Art, Lage, Drehung (0–255 = volle Umdrehung), Zahl, Text. */
export interface Thing { kind: number; x: number; z: number; ry: number; n: number; text?: string }

/** Linienarten: Bordstein, Markierungen (a = Breite, b = Strich in cm, 0 = durchgezogen), Zaun/Mauer/Hecke (a = Höhe; b beim Zaun: 0 unbekannt, 1 Stäbe, 2 Maschendraht, 3 Doppelstabmatte, 4 Sichtschutz aus Holz, 5 Jägerzaun, 6 Matte mit Sichtschutzstreifen, 7 Latten; bei der Mauer: 0 je nach Zufall, 1 Klinker, 2 Bruchstein, 3 glatter Sockel, 4 Lärmschutzwand; bei der Hecke die Breite), Gleise, Straßenachse (a = Breite, b = Klasse), Fahrdraht über einem Gleis und Fahrleitungsmast (Mast, Gleis) (a: 0 Straßen- und Stadtbahn, 1 Eisenbahn), Achse einer Fußgängerstraße (nur für die Richtung ihres Pflasters). */
export const LineKind = { bord: 0, weiss: 1, gelb: 2, zebra: 3, zaun: 4, mauer: 5, hecke: 6, gleis: 7, achse: 8, treppe: 9, gelaender: 10, draht: 11, fahrmast: 12, gasse: 13, /** Pfeiler einer Brücke (`scripts/bonn/bahnbruecken.mjs`): ein oder zwei Stützen [x, z, …], a = Unterkante des Decks (cm über y = −`PFEILER_NULL`) */ pfeiler: 14, /** Schutzplanke (`scripts/bonn/strassenbild.mjs`): a = Höhe (cm), b = Holm rechts der Linie (1), links (2) oder auf beiden Seiten (3) */ schutzplanke: 15 } as const;
/** Nullpunkt der Pfeilerhöhen unter y = 0 (m): Zahlen einer Linie sind nie negativ. */
export const PFEILER_NULL = 100;
/** Name der Linien, die `gaerten.mjs` an Grundstücksgrenzen setzt: Es sind viele, deshalb halten sie als Grundriss auf (`solids.ts`) und nicht als Reihe von Kreisen. */
export const GARTENLINIE = 'g';
/** Zusatz bei `Deck.kind` für begehbare Flächen an Bauten (Treppen, Podeste): Sie gelten genau in ihrem Umriss. In den Kacheldateien kommt er nicht vor. */
export const FLAECHE = 128;
/** Brückendeck: Achse [x, y, z, …] in cm, Breite in cm, Art (0 Straße, 1 Weg, 2 Bahn, 3 Weg aus Holz, 4 Weg mit rotem Geländer, 5 Straßenbahn in der Fahrbahn, 6 Streifen zwischen zwei Decks); + 16 oder 32: rechts oder links schließt ein anderes Deck an, dort steht kein Geländer; + 64: Tragwerk und Pfeiler stehen als Modell darunter (`bruecken.ts`). */
export interface Deck { kind: number; w: number; pts: number[] }
export const ThingKind = {
  laubbaum: 0, nadelbaum: 1, laterne: 2, bank: 3, papierkorb: 4, hydrant: 5, poller: 6, fahrradstaender: 7, haltestelle: 8, briefkasten: 9, ampel: 10, schild: 11,
  /** Verkehrszeichen: Vorderseite nach `ry`, Tafeln im Text (`zeichen.ts`) */ zeichen: 12, /** Aufgemaltes Zeichen in Fahrtrichtung `ry`, `n` = Stelle in `BODEN` (`bodenzeichen.ts`) */ bodenzeichen: 13,
  litfass: 14, telefon: 15, container: 16, schaltkasten: 17, busch: 18, /** Stellplatz am Straßenrand oder auf einem Parkplatz (Nase nach `ry`), `n`: 0 längs, 1 quer, 2 schräg */ stellplatz: 19, senke: 20, /** Denkmal, Wegekreuz, Plastik oder Brunnen, `n` = Stelle in `MALE` */ mal: 21, automat: 22, fahne: 23, /** Nur Licht: Laterne der Nachbarkachel, mit `n` (Höhe in dm) Leuchte einer Rheinbrücke */ lichtrand: 24, /** Wegweiser mit Tafeln nach `wegweiser.mjs` */ wegweiser: 25, stadtplan: 26, /** Gartenmöbel, Tore und Becken, `n` nach `gartendinge.ts` */ garten: 27,
} as const;

/** Geländeeinschnitt mit senkrechten Seiten: Umriss [x, z, …], Bodenprofil [x, y, z, …] (cm, darf über die Kachel hinausreichen) und die Beläge darin. */
export interface Cut {
  ring: number[]; line: number[]; areas: Area[]; /** 0 Terrasse oder Mulde, 1 Trog einer Unterführung mit Wänden, 2 überdeckt: eigener Boden unter dem Gelände */ art: number;
  /** Nur `art` 2, in cm: lichte Höhe, halbe Breite der Fahrbahn ab der Linie (daneben Gehweg) */ dach: number; halb: number; /** Offene Seiten des Umrisses als Strecken [x, z, x, z]: Portale; bei `art` 1 das Portal und das obere Ende */ tore: number[][]; /** Bordsteine, Markierungen und Gleise unter der Decke */ lines: Line[];
}
export interface BonnTile {
  /** `HN` × `HN` Höhen (cm), zeilenweise von Nordwest, erster Punkt ein Feld außerhalb */ heights: Int16Array;
  areas: Area[]; lines: Line[]; decks: Deck[]; houses: House[]; things: Thing[]; cuts: Cut[];
  /** Wasserflächen über Teichen: Höhe (cm) und Ringe */ water: { y: number; rings: number[][] }[];
}

/** Einschnitt eines Freibeckens, in dem dieses Wasser steht, sonst null (Teich): Beide haben denselben Umriss. */
export const beckenZu = (cuts: readonly Cut[], w: { rings: number[][] }): Cut | null => cuts.find((c) => c.areas.some((a) => a.kind === Ground.becken) && c.ring.some((_, i) => i % 2 === 0 && c.ring[i] === w.rings[0][0] && c.ring[i + 1] === w.rings[0][1])) ?? null;

/** Schreibt Bytes, Zahlen mit variabler Länge und kurze Texte. */
export class Writer {
  private b = new Uint8Array(1 << 16); private n = 0;
  private room(k: number) { if (this.n + k > this.b.length) { const c = new Uint8Array(this.b.length * 2 + k); c.set(this.b); this.b = c; } }
  u8(v: number) { this.room(1); this.b[this.n++] = v; }
  /** Ganze Zahl ≥ 0. */
  u(v: number) { this.room(6); v = Math.round(v); while (v > 127) { this.b[this.n++] = (v % 128) | 128; v = Math.floor(v / 128); } this.b[this.n++] = v; }
  /** Ganze Zahl mit Vorzeichen. */
  i(v: number) { v = Math.round(v); this.u(v < 0 ? -v * 2 - 1 : v * 2); }
  text(s: string) { const t = new TextEncoder().encode(s); this.u(t.length); this.room(t.length); this.b.set(t, this.n); this.n += t.length; }
  /** Liste von Tupeln der Länge `d` als Unterschiede. */
  ring(p: readonly number[], d = 2) { this.u(p.length / d); for (let i = 0; i < p.length; i++) this.i(Math.round(p[i]) - (i >= d ? Math.round(p[i - d]) : 0)); }
  done() { return this.b.slice(0, this.n); }
}
export class Reader {
  private p = 0; private b: Uint8Array;
  constructor(b: Uint8Array) { this.b = b; }
  u8() { return this.b[this.p++]; }
  u() { let v = 0, m = 1, c; do { c = this.b[this.p++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; }
  i() { const v = this.u(); return v % 2 ? -(v + 1) / 2 : v / 2; }
  text() { const n = this.u(), s = new TextDecoder().decode(this.b.subarray(this.p, this.p + n)); this.p += n; return s; }
  ring(d = 2) { const n = this.u() * d, o = new Array<number>(n); for (let i = 0; i < n; i++) o[i] = this.i() + (i >= d ? o[i - d] : 0); return o; }
  list<T>(f: () => T): T[] { const n = this.u(), o: T[] = []; for (let i = 0; i < n; i++) o.push(f()); return o; }
}

export function writeTile(t: BonnTile): Uint8Array {
  const w = new Writer(), list = <T>(l: readonly T[], f: (v: T) => void) => { w.u(l.length); l.forEach(f); };
  w.u8(VERSION);
  for (let i = 0; i < HN * HN; i++) w.i(t.heights[i] - (i % HN ? t.heights[i - 1] : i ? t.heights[i - HN] : 0));
  list(t.areas, (a) => { w.u8(a.kind); list(a.rings, (r) => w.ring(r)); });
  list(t.water, (a) => { w.i(a.y); list(a.rings, (r) => w.ring(r)); });
  list(t.lines, (l) => { w.u8(l.kind); w.u(l.a); w.u(l.b); w.ring(l.pts); w.text(l.name ?? ''); });
  list(t.decks, (d) => { w.u8(d.kind); w.u(d.w); w.ring(d.pts, 3); });
  list(t.cuts, (c) => { w.ring(c.ring); w.ring(c.line, 3); list(c.areas, (a) => { w.u8(a.kind); list(a.rings, (r) => w.ring(r)); }); w.u8(c.art); if (!c.art) return; w.u(c.dach); w.u(c.halb); list(c.tore, (r) => w.ring(r)); list(c.lines, (l) => { w.u8(l.kind); w.u(l.a); w.u(l.b); w.ring(l.pts); w.text(l.name ?? ''); }); });
  list(t.things, (h) => { w.u8(h.kind); w.i(h.x); w.i(h.z); w.u8(h.ry & 255); w.u(h.n); w.text(h.text ?? ''); });
  list(t.houses, (h) => {
    w.u8(h.style); w.u(h.color); w.u(h.roofColor); w.i(h.base); w.i(h.eave - h.base); w.u(h.levels); w.u8(h.seed); w.u8(h.jahr ? Math.max(1, Math.min(255, h.jahr - 1780)) : 0); w.text(h.adr); w.text(h.name);
    list(h.solids, (s) => { w.i(s.top - h.base); w.u(s.unten === undefined ? 0 : Math.max(0, s.unten - h.base) + 1); w.ring(s.ring); });
    list(h.facades, (f) => { w.i(f.x); w.i(f.z); w.i(f.dx); w.i(f.dz); w.u8(f.side); list(f.polys, (p) => w.ring(p.map((v, i) => (i % 2 ? v - h.base : v)))); list(f.shops, (s) => { w.i(s[0]); w.u8(s[1]); }); });
    list(h.roofs, (r) => list(r.rings, (p) => w.ring(p.map((v, i) => (i % 3 === 1 ? v - h.base : v)), 3)));
    list(h.tore, (q) => { w.i(q.y - h.base); list(q.rings, (p) => w.ring(p)); w.ring(q.stuetzen); });
    list(h.gauben, (g) => { w.i(g.x); w.i(g.y - h.base); w.i(g.z); w.u(g.w); w.u(g.b); w.u(g.h); w.u(g.tan); });
  });
  return w.done();
}

export function readTile(bytes: Uint8Array): BonnTile {
  const r = new Reader(bytes), v = r.u8();
  if (v !== VERSION) throw new Error(`Bonn-Kachel: Fassung ${v}, erwartet ${VERSION}`);
  const heights = new Int16Array(HN * HN);
  for (let i = 0; i < heights.length; i++) heights[i] = r.i() + (i % HN ? heights[i - 1] : i ? heights[i - HN] : 0);
  const areas = r.list(() => ({ kind: r.u8(), rings: r.list(() => r.ring()) }));
  const water = r.list(() => ({ y: r.i(), rings: r.list(() => r.ring()) }));
  const linien = () => r.list(() => ({ kind: r.u8(), a: r.u(), b: r.u(), pts: r.ring(), name: r.text() })), lines = linien();
  const decks = r.list(() => ({ kind: r.u8(), w: r.u(), pts: r.ring(3) }));
  const cuts = r.list((): Cut => {
    const c = { ring: r.ring(), line: r.ring(3), areas: r.list(() => ({ kind: r.u8(), rings: r.list(() => r.ring()) })), art: r.u8(), dach: 0, halb: 0, tore: [] as number[][], lines: [] as Line[] };
    if (c.art) { c.dach = r.u(); c.halb = r.u(); c.tore = r.list(() => r.ring()); c.lines = linien(); } return c;
  });
  const things = r.list(() => ({ kind: r.u8(), x: r.i(), z: r.i(), ry: r.u8(), n: r.u(), text: r.text() }));
  const houses = r.list((): House => {
    const style = r.u8(), color = r.u(), roofColor = r.u(), base = r.i(), eave = base + r.i(), levels = r.u(), seed = r.u8(), jahr = r.u8(), adr = r.text(), name = r.text();
    const solids = r.list(() => { const top = base + r.i(), u = r.u(), ring = r.ring(); return u ? { top, ring, unten: base + u - 1 } : { top, ring }; });
    const facades = r.list((): Facade => ({ x: r.i(), z: r.i(), dx: r.i(), dz: r.i(), side: r.u8(), polys: r.list(() => r.ring().map((q, i) => (i % 2 ? q + base : q))), shops: r.list((): [number, number] => [r.i(), r.u8()]) }));
    const roofs = r.list(() => ({ rings: r.list(() => r.ring(3).map((q, i) => (i % 3 === 1 ? q + base : q))) }));
    const tore = r.list(() => ({ y: base + r.i(), rings: r.list(() => r.ring()), stuetzen: r.ring() })), gauben = r.list((): Gaube => ({ x: r.i(), y: base + r.i(), z: r.i(), w: r.u(), b: r.u(), h: r.u(), tan: r.u() }));
    return { style, color, roofColor, base, eave, levels, seed, jahr: jahr && jahr + 1780, adr, name, solids, facades, roofs, tore, gauben };
  });
  return { heights, areas, water, lines, decks, cuts, things, houses };
}

/** Läden nach Art; die Nummern stehen in den Dateien, die Namen erfindet das Spiel (`names.ts`). */
export const SHOPS = ['laden', 'baeckerei', 'kleidung', 'gaststaette', 'cafe', 'imbiss', 'apotheke', 'friseur', 'kiosk', 'supermarkt', 'optiker', 'juwelier', 'buch', 'bank', 'blumen', 'fahrrad', 'schuhe', 'technik', 'arzt', 'hotel'] as const;
