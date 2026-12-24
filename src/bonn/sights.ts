/** Bekannte Orte in Bonn: Namen auf der Karte und Ziele der Schnellreise. `heading` = Blickrichtung (0 = +z), nur bei Reisezielen. */
export interface Sight { name: string; x: number; z: number; /** Ziel der Schnellreise: Standort und Punkt, auf den man schaut */ go?: [x: number, z: number, tx: number, tz: number] }
/** Bonn als Gruppe der Schnellreise. */
export const bonnSpots = () => SIGHTS.flatMap((s) => (s.go ? [{ group: 'Hauptstadt Bonn', name: s.name, x: s.go[0], z: s.go[1], heading: Math.atan2(s.go[2] - s.go[0], s.go[3] - s.go[1]) }] : []));
export const SIGHTS: readonly Sight[] = [
  { name: 'Altes Rathaus', x: -9860, z: -375, go: [-9905, -404, -9860, -375] },
  { name: 'Bonner Münster', x: -10106, z: -212, go: [-10128, -286, -10100, -205] },
  { name: 'Beethoven-Haus', x: -9982, z: -586, go: [-9995, -571, -9982, -586] },
  { name: 'Bonn Hauptbahnhof', x: -10170, z: -20, go: [-10120, -72, -10170, -20] },
  { name: 'Universität', x: -9933, z: -212, go: [-9845, -120, -9925, -205] },
  { name: 'Hofgarten', x: -9780, z: -120 },
  { name: 'Koblenzer Tor', x: -9677, z: -319 },
  { name: 'Alter Zoll', x: -9480, z: -290, go: [-9470, -286, -9200, -700] },
  { name: 'Poppelsdorfer Schloss', x: -10658, z: 751, go: [-10560, 655, -10658, 751] },
  { name: 'Botanischer Garten', x: -10640, z: 850 },
  { name: 'Villa Hammerschmidt', x: -8881, z: 1018 },
  { name: 'Palais Schaumburg', x: -8884, z: 1297 },
  { name: 'Museum Koenig', x: -9187, z: 1090 },
  { name: 'Haus der Geschichte', x: -8803, z: 1590 },
  { name: 'Kunstmuseum', x: -8645, z: 1867 },
  { name: 'Bundeskunsthalle', x: -8577, z: 1977 },
  { name: 'Post Tower', x: -8011, z: 1844, go: [-7905, 1790, -8011, 1844] },
  { name: 'Langer Eugen', x: -8154, z: 1517 },
  { name: 'Freizeitpark Rheinaue', x: -7300, z: 2400, go: [-7560, 2230, -7300, 2400] },
  { name: 'Beethovenhalle', x: -9729, z: -1036 },
  { name: 'Oper', x: -9566, z: -560 },
  { name: 'Stadthaus', x: -10436, z: -622 },
  { name: 'Landesmuseum', x: -10606, z: -68 },
  { name: 'Kennedybrücke', x: -9200, z: -690 },
  { name: 'Beuel', x: -8800, z: -780, go: [-9128, -620, -9400, -500] },
];
