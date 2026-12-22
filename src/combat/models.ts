import * as THREE from 'three';
import type { WeaponId } from './weapons';
import type { ModId } from './mods';
import { extrudeZ, merge, paint, rod, vbox, vcyl, type Geo } from '../render/vcGeo';
import type { AimPose } from '../npc/human';

export type HeldId = WeaponId | 'bat';

/** Farben: Kunststoff, Stahl (dunkel, mittel, hell), Mündung, Holz, Oliv, Gummi, Messing, Glas. */
const C = {
  poly: 0x26292d, grip: 0x34353a, dark: 0x3a3f46, steel: 0x5b616a, light: 0x8a919b, muzzle: 0x0b0b0c,
  wood: 0x7b4a28, woodDark: 0x58331a, olive: 0x4b5838, oliveDark: 0x343e27, rubber: 0x151515, brass: 0xb08d3a, lens: 0x3f86c9, red: 0xc0392b, sand: 0x94835f, sandDark: 0x6d6046,
  bat: 0xc4955c, tape: 0x1a1a1a,
} as const;

/** Seitenprofil (Punkte [vorn, oben]) über die Breite w extrudiert, mittig zur Laufachse. */
function side(pts: readonly [number, number][], w: number, color: number): Geo {
  return extrudeZ(pts, -w / 2, w / 2, color).rotateY(-Math.PI / 2);
}
/** Zylinder entlang der Laufachse (z) von z0 nach z1, Radius hinten r0 und vorn r1. */
function tube(y: number, z0: number, z1: number, r0: number, r1: number, color: number, seg = 10): Geo {
  const g = new THREE.CylinderGeometry(r1, r0, z1 - z0, seg, 1);
  g.rotateX(Math.PI / 2); g.translate(0, y, (z0 + z1) / 2);
  return paint(g, color);
}
/** Abzugsbügel und Abzug, vorn bei z. */
function trigger(z: number, y = 0): Geo[] {
  const w = 0.005;
  return [
    rod(0, y - 0.006, z, 0, y - 0.03, z + 0.006, w, C.poly, 4),
    rod(0, y - 0.03, z + 0.006, 0, y - 0.03, z + 0.048, w, C.poly, 4),
    rod(0, y - 0.03, z + 0.048, 0, y - 0.004, z + 0.056, w, C.poly, 4),
    vbox(0.006, 0.018, 0.006, 0, y - 0.014, z + 0.024, C.muzzle),
  ];
}
/** Pistolengriff, schräg nach hinten unten, Oberkante bei y. */
function pistolGrip(z: number, y: number, len = 0.105, w = 0.032): Geo[] {
  return [
    side([[z - 0.04, y], [z + 0.008, y], [z - 0.012, y - len], [z - 0.058, y - len + 0.005]], w, C.poly),
    side([[z - 0.034, y - 0.014], [z - 0.002, y - 0.014], [z - 0.016, y - len + 0.012], [z - 0.05, y - len + 0.015]], w + 0.003, C.grip), // geriffelte Griffschalen
  ];
}

/**
 * Bauraum: x quer, y oben, z vorn (Mündung). `toHand` dreht in die Hand-Lage: Ursprung = Hand,
 * die lange Achse läuft entlang -y (beim Zielen nach vorn), +z zeigt nach oben.
 */
function toHand(parts: Geo[], forward = 0): Geo {
  const g = merge(parts);
  g.translate(0, 0, forward);
  g.rotateX(Math.PI / 2);
  return g;
}

function pistol(): Geo {
  const p: Geo[] = [
    vbox(0.03, 0.032, 0.19, 0, 0.026, 0.055, C.dark), // Schlitten
    vbox(0.02, 0.004, 0.17, 0, 0.044, 0.06, C.steel), // Schlittenkante oben
    vbox(0.007, 0.013, 0.036, 0.013, 0.033, 0.07, C.light), // Auswurffenster
    vbox(0.028, 0.02, 0.15, 0, 0, 0.045, C.poly), // Griffstück
    tube(0.026, 0.15, 0.153, 0.008, 0.008, C.muzzle, 8),
    vbox(0.004, 0.007, 0.007, 0, 0.045, 0.142, C.muzzle), // Korn
    vbox(0.02, 0.007, 0.007, 0, 0.045, -0.032, C.muzzle), // Kimme
    vbox(0.012, 0.012, 0.012, 0, 0.034, -0.046, C.dark), // Hahn
    vbox(0.031, 0.008, 0.045, 0, -0.112, -0.03, C.steel), // Magazinboden
    ...pistolGrip(0, 0),
    ...trigger(0.012),
  ];
  for (let k = 0; k < 4; k++) p.push(vbox(0.032, 0.024, 0.003, 0, 0.026, -0.034 + k * 0.008, C.muzzle)); // Griffrillen am Schlitten
  return toHand(p, 0.05);
}

function revolver(): Geo {
  const p: Geo[] = [
    tube(0.036, 0.055, 0.215, 0.0115, 0.0115, C.steel, 10), // Lauf
    tube(0.036, 0.215, 0.219, 0.0125, 0.0125, C.muzzle, 10),
    vbox(0.014, 0.01, 0.16, 0, 0.051, 0.135, C.steel), // Laufschiene
    vbox(0.017, 0.016, 0.15, 0, 0.019, 0.138, C.dark), // Ausstoßerstange unter dem Lauf
    tube(0.03, -0.004, 0.056, 0.022, 0.022, C.steel, 12), // Trommel
    vbox(0.046, 0.004, 0.05, 0, 0.03, 0.026, C.dark), // Trommelrillen (Andeutung)
    vbox(0.026, 0.054, 0.05, 0, 0.026, -0.024, C.dark), // Rahmen
    vbox(0.01, 0.022, 0.016, 0, 0.058, -0.05, C.dark, -0.4), // Hahn
    vbox(0.004, 0.011, 0.012, 0, 0.061, 0.206, C.muzzle), // Korn
    vbox(0.033, 0.07, 0.034, 0, -0.06, -0.04, C.wood, -0.25), // Griffschalen aus Holz
    ...pistolGrip(-0.03, 0, 0.1, 0.03),
    ...trigger(0.004),
  ];
  return toHand(p, 0.04);
}

function sniper(): Geo {
  // Lochschaft mit Daumenloch und Backe, langer Lauf, großes Zielfernrohr, eingeklapptes Zweibein
  const stock: [number, number][] = [[-0.06, 0.058], [-0.06, 0.0], [-0.1, -0.015], [-0.14, -0.06], [-0.37, -0.07], [-0.37, 0.07], [-0.24, 0.085], [-0.16, 0.06], [-0.1, 0.064]];
  const p: Geo[] = [
    vbox(0.042, 0.054, 0.26, 0, 0.03, 0.06, C.dark), // Verschluss
    vbox(0.05, 0.048, 0.36, 0, 0.026, 0.37, C.oliveDark), // Vorderschaft
    tube(0.032, 0.19, 0.93, 0.011, 0.0095, C.dark, 8), // Lauf
    tube(0.032, 0.93, 0.985, 0.016, 0.016, C.steel, 8), // Mündungsbremse
    vbox(0.034, 0.006, 0.008, 0, 0.032, 0.95, C.muzzle), vbox(0.034, 0.006, 0.008, 0, 0.032, 0.967, C.muzzle),
    // Zielfernrohr mit Montage
    vbox(0.014, 0.03, 0.016, 0, 0.07, 0.0, C.poly), vbox(0.014, 0.03, 0.016, 0, 0.07, 0.15, C.poly),
    tube(0.104, -0.04, 0.2, 0.019, 0.019, C.poly, 12),
    tube(0.104, 0.2, 0.27, 0.019, 0.028, C.poly, 12), // Objektiv
    tube(0.104, -0.1, -0.04, 0.025, 0.019, C.poly, 12), // Okular
    vbox(0.04, 0.04, 0.002, 0, 0.104, 0.271, C.lens),
    vcyl(0.008, 0.008, 0.02, 0, 0.13, 0.07, C.dark, 8), // Verstellturm
    rod(0.021, 0.044, -0.02, 0.058, 0.03, -0.04, 0.005, C.light, 6), // Kammerstängel
    vcyl(0.009, 0.009, 0.014, 0.058, 0.03, -0.04, C.light, 8),
    vbox(0.028, 0.06, 0.07, 0, -0.03, 0.09, C.dark), // Magazin
    side(stock, 0.042, C.olive),
    side([[-0.37, -0.07], [-0.37, 0.07], [-0.39, 0.07], [-0.39, -0.072]], 0.045, C.rubber), // Schaftkappe
    vbox(0.044, 0.014, 0.12, 0, 0.09, -0.22, C.oliveDark), // Backe
    rod(0.014, 0.0, 0.56, 0.014, -0.004, 0.8, 0.0045, C.poly, 6), // Zweibein eingeklappt
    rod(-0.014, 0.0, 0.56, -0.014, -0.004, 0.8, 0.0045, C.poly, 6),
    ...pistolGrip(0.0, 0.0, 0.1, 0.034),
    ...trigger(0.01, 0),
  ];
  return toHand(p, 0.02);
}

function smg(): Geo {
  const p: Geo[] = [
    vbox(0.042, 0.054, 0.26, 0, 0.03, 0.05, C.dark), // Gehäuse
    vbox(0.02, 0.008, 0.21, 0, 0.061, 0.04, C.poly), // Schiene
    vbox(0.024, 0.018, 0.012, 0, 0.072, -0.06, C.poly), // Kimme
    vbox(0.006, 0.022, 0.006, 0, 0.068, 0.168, C.poly), // Korn
    tube(0.032, 0.18, 0.27, 0.018, 0.018, C.steel, 12), // Laufmantel
    tube(0.032, 0.27, 0.3, 0.008, 0.008, C.muzzle, 8),
    vbox(0.03, 0.028, 0.07, 0, 0.002, 0.145, C.poly), // Handschutz
    rod(0.021, 0.046, 0.12, 0.04, 0.046, 0.12, 0.005, C.light, 6), // Spannhebel
    vbox(0.026, 0.12, 0.034, 0, -0.058, 0.098, C.dark, 0, -0.12), // Magazin
    vbox(0.03, 0.01, 0.04, 0, -0.118, 0.106, C.poly),
    // Klappschaft aus Draht mit Schulterstütze
    rod(0.014, 0.05, -0.08, 0.014, 0.05, -0.27, 0.005, C.poly, 6),
    rod(-0.014, 0.05, -0.08, -0.014, 0.05, -0.27, 0.005, C.poly, 6),
    rod(0, 0.005, -0.08, 0, 0.02, -0.27, 0.005, C.poly, 6),
    vbox(0.04, 0.085, 0.012, 0, 0.03, -0.276, C.poly),
    ...pistolGrip(0, 0.004, 0.1, 0.034),
    ...trigger(0.012, 0.004),
  ];
  for (let k = 0; k < 3; k++) p.push(vbox(0.038, 0.007, 0.012, 0, 0.032, 0.2 + k * 0.024, C.muzzle)); // Kühlschlitze
  return toHand(p, 0.02);
}

function shotgun(): Geo {
  const stock: [number, number][] = [[-0.025, 0.058], [-0.025, 0], [-0.07, -0.035], [-0.13, -0.05], [-0.36, -0.075], [-0.36, 0.05], [-0.12, 0.05], [-0.06, 0.058]];
  const p: Geo[] = [
    vbox(0.044, 0.06, 0.17, 0, 0.03, 0.06, C.dark), // Verschluss
    vbox(0.046, 0.016, 0.07, 0, 0.032, 0.07, C.steel), // Auswurf
    tube(0.047, 0.145, 0.66, 0.011, 0.011, C.steel, 10), // Lauf
    tube(0.047, 0.66, 0.664, 0.0125, 0.0125, C.muzzle, 10),
    tube(0.018, 0.145, 0.6, 0.012, 0.012, C.dark, 10), // Röhrenmagazin
    tube(0.018, 0.6, 0.614, 0.014, 0.014, C.light, 10),
    vbox(0.05, 0.046, 0.17, 0, 0.022, 0.37, C.wood), // Pumpe
    vbox(0.006, 0.006, 0.006, 0, 0.061, 0.65, C.brass), // Perlkorn
    side(stock, 0.042, C.wood),
    side([[-0.36, -0.075], [-0.36, 0.05], [-0.382, 0.05], [-0.382, -0.078]], 0.045, C.rubber), // Schaftkappe
    ...trigger(0.004, 0),
  ];
  for (let k = 0; k < 5; k++) p.push(vbox(0.052, 0.048, 0.007, 0, 0.022, 0.3 + k * 0.034, C.woodDark)); // Rillen der Pumpe
  return toHand(p, 0.04);
}

/** Teile des Sturmgewehrs (vor `toHand`), Grundlage auch für das Selbstladegewehr: `main` und `dark` färben Handschutz und Schaft. */
function rifleParts(main: number, dark: number): Geo[] {
  const stock: [number, number][] = [[-0.065, 0.058], [-0.065, 0], [-0.12, -0.02], [-0.32, -0.048], [-0.32, 0.062], [-0.2, 0.066], [-0.12, 0.07]];
  const p: Geo[] = [
    vbox(0.044, 0.058, 0.27, 0, 0.03, 0.07, C.dark), // Gehäuse
    vbox(0.05, 0.05, 0.28, 0, 0.032, 0.345, main), // Handschutz
    vbox(0.022, 0.008, 0.52, 0, 0.063, 0.2, C.poly), // Schiene
    tube(0.034, 0.485, 0.7, 0.009, 0.009, C.dark, 8), // Lauf
    tube(0.034, 0.7, 0.75, 0.015, 0.015, C.steel, 8), // Mündungsbremse
    vbox(0.032, 0.006, 0.006, 0, 0.034, 0.715, C.muzzle), vbox(0.032, 0.006, 0.006, 0, 0.034, 0.732, C.muzzle),
    vbox(0.008, 0.04, 0.01, 0, 0.083, 0.46, C.poly), // Klappkorn
    vbox(0.026, 0.03, 0.012, 0, 0.08, -0.03, C.poly), // Klappkimme
    vbox(0.022, 0.07, 0.024, 0, -0.025, 0.4, C.poly), // Vordergriff
    vbox(0.028, 0.115, 0.055, 0, -0.045, 0.125, C.dark, 0, -0.22), // gebogenes Magazin
    vbox(0.03, 0.06, 0.05, 0, -0.112, 0.152, C.dark, 0, -0.45),
    rod(0.023, 0.044, 0.15, 0.04, 0.044, 0.15, 0.005, C.light, 6), // Spannhebel
    side(stock, 0.04, main),
    vbox(0.042, 0.012, 0.11, 0, 0.074, -0.2, dark), // Wangenauflage
    side([[-0.32, -0.048], [-0.32, 0.062], [-0.34, 0.062], [-0.34, -0.05]], 0.043, C.rubber),
    ...pistolGrip(0.0, 0.0, 0.1, 0.034),
    ...trigger(0.01, 0),
  ];
  for (let k = 0; k < 4; k++) p.push(vbox(0.052, 0.012, 0.03, 0, 0.03, 0.245 + k * 0.06, dark)); // Lüftungsschlitze im Handschutz
  return p;
}
const rifle = (): Geo => toHand(rifleParts(C.grip, C.steel), 0.02); // schwarz mit Metallschlitzen

/** Selbstladegewehr: sandfarbenes Gewehr mit langem Lauf und Zielfernrohr. */
function dmr(): Geo {
  return toHand([
    ...rifleParts(C.sand, C.sandDark),
    tube(0.034, 0.75, 0.92, 0.011, 0.011, C.dark, 8), // verlängerter Lauf
    vbox(0.022, 0.03, 0.02, 0, 0.098, 0.0, C.poly), vbox(0.022, 0.03, 0.02, 0, 0.098, 0.2, C.poly), // Montage
    tube(0.128, -0.04, 0.3, 0.021, 0.021, C.poly, 10), // Zielfernrohr
    tube(0.128, 0.3, 0.36, 0.027, 0.027, C.poly, 10), tube(0.128, -0.075, -0.04, 0.026, 0.026, C.poly, 10),
    vbox(0.03, 0.03, 0.002, 0, 0.128, 0.362, C.lens), vbox(0.03, 0.03, 0.002, 0, 0.128, -0.0755, C.lens),
  ], 0.02);
}

/** Leichtes MG: hoher Kasten, dicker Lauf mit Kühlrippen, große Gurttrommel mit Messinggurt, ausgeklapptes Zweibein, Tragegriff. */
function lmg(): Geo {
  const stock: [number, number][] = [[-0.065, 0.058], [-0.065, 0], [-0.14, -0.02], [-0.34, -0.05], [-0.34, 0.06], [-0.14, 0.07]];
  return toHand([
    vbox(0.056, 0.085, 0.34, 0, 0.03, 0.05, C.dark), // Gehäuse
    vbox(0.052, 0.022, 0.28, 0, 0.084, 0.04, C.steel), // Gurtdeckel
    ...[0, 1, 2, 3, 4].map((k) => vbox(0.05, 0.012, 0.011, 0.0, 0.052 - k * 0.017, 0.15 + k * 0.002, C.brass)), // Messinggurt aus der Trommel
    ...[0, 1, 2, 3, 4, 5].map((k) => tube(0.035, 0.58 + k * 0.04, 0.595 + k * 0.04, 0.021, 0.021, C.steel, 8)), // Kühlrippen
    tube(0.035, 0.22, 0.85, 0.012, 0.012, C.dark, 8), // Lauf
    tube(0.035, 0.2, 0.55, 0.026, 0.026, C.olive, 8), // Laufmantel
    tube(0.035, 0.85, 0.92, 0.016, 0.016, C.steel, 8), // Mündungsfeuerdämpfer
    vbox(0.014, 0.04, 0.014, 0, 0.115, 0.1, C.light), vbox(0.014, 0.04, 0.014, 0, 0.115, 0.3, C.light), vbox(0.012, 0.012, 0.22, 0, 0.138, 0.2, C.light), // Tragegriff
    vbox(0.084, 0.12, 0.13, 0, -0.085, 0.1, C.olive), vbox(0.086, 0.014, 0.134, 0, -0.15, 0.1, C.steel), vbox(0.086, 0.012, 0.134, 0, -0.06, 0.1, C.oliveDark), // Gurtkasten
    rod(0.018, 0.015, 0.68, 0.043, -0.17, 0.74, 0.006, C.light, 4), rod(-0.018, 0.015, 0.68, -0.043, -0.17, 0.74, 0.006, C.light, 4), // Zweibein
    side(stock, 0.045, C.olive),
    side([[-0.34, -0.05], [-0.34, 0.06], [-0.36, 0.06], [-0.36, -0.052]], 0.048, C.rubber),
    ...pistolGrip(0.0, 0.0, 0.1, 0.034),
    ...trigger(0.01, 0),
  ], 0.02);
}

/** Kampfschrotflinte: Halbautomat mit Rohrmagazin unter dem Lauf und Schiene. */
function autoshot(): Geo {
  const stock: [number, number][] = [[-0.025, 0.058], [-0.025, 0], [-0.07, -0.035], [-0.13, -0.05], [-0.36, -0.075], [-0.36, 0.05], [-0.12, 0.05], [-0.06, 0.058]];
  return toHand([
    vbox(0.046, 0.07, 0.2, 0, 0.03, 0.06, C.dark), // Gehäuse
    vbox(0.02, 0.01, 0.3, 0, 0.07, 0.1, C.poly), // Schiene
    tube(0.05, 0.16, 0.72, 0.012, 0.012, C.steel, 10), // Lauf
    tube(0.05, 0.72, 0.74, 0.0135, 0.0135, C.muzzle, 10),
    tube(0.015, 0.2, 0.62, 0.013, 0.013, C.dark, 10), // Rohrmagazin
    tube(0.015, 0.62, 0.64, 0.014, 0.014, C.light, 8),
    vbox(0.042, 0.05, 0.2, 0, 0.0, 0.42, C.oliveDark), // Vorderschaft
    side(stock, 0.04, C.poly),
    ...pistolGrip(0.0, 0.0, 0.1, 0.034),
    ...trigger(0.02, 0),
  ], 0.02);
}

function grenade(): Geo {
  const body = new THREE.SphereGeometry(0.034, 12, 9);
  body.scale(1, 1.18, 1);
  const pin = new THREE.TorusGeometry(0.011, 0.0025, 4, 12);
  pin.rotateY(Math.PI / 2); pin.translate(-0.026, 0.046, 0);
  const p: Geo[] = [paint(body, C.olive)];
  for (const y of [-0.022, -0.007, 0.008, 0.023]) p.push(vcyl(0.035 * Math.sqrt(1 - (y / 0.04) ** 2) + 0.0012, 0.035 * Math.sqrt(1 - (y / 0.04) ** 2) + 0.0012, 0.003, 0, y, 0, C.oliveDark, 12)); // Rillen
  p.push(
    vcyl(0.012, 0.014, 0.02, 0, 0.036, 0, C.steel, 8), // Zünder
    vcyl(0.008, 0.009, 0.008, 0, 0.056, 0, C.dark, 8),
    rod(0.012, 0.054, 0, 0.032, 0.035, 0, 0.004, C.light, 4), // Bügel
    rod(0.032, 0.035, 0, 0.037, -0.02, 0, 0.004, C.light, 4),
    paint(pin, C.brass), // Sicherungsring
  );
  return toHand(p, 0.05);
}

function bat(): Geo {
  // Drehkörper entlang -y (Hand-Lage direkt): Knauf am Griff, nach vorn dicker
  const prof = (pts: [number, number][], color: number) => paint(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 12), color);
  const g = merge([
    prof([[0, -0.865], [0.028, -0.862], [0.033, -0.84], [0.032, -0.72], [0.026, -0.55], [0.016, -0.35], [0.013, -0.2], [0.013, 0.05], [0.024, 0.06], [0.022, 0.072], [0, 0.075]], C.bat),
    prof([[0.0145, -0.13], [0.0145, 0.048]], C.tape), // Griffband
  ]);
  return g;
}

/** Raketenwerfer: langes Rohr mit Trichter, Rakete in der Mündung, Visier, Griff. */
function rpg(): Geo {
  return toHand([
    tube(0.04, -0.3, 0.7, 0.036, 0.036, C.olive, 10), // Rohr
    tube(0.04, -0.42, -0.3, 0.045, 0.036, C.oliveDark, 10), // Abgastrichter
    tube(0.04, 0.7, 0.86, 0.03, 0.03, C.steel, 10), // Raketenkopf
    tube(0.04, 0.86, 0.95, 0.03, 0.006, C.red, 8),
    vbox(0.012, 0.05, 0.012, 0, 0.1, 0.25, C.light), vbox(0.012, 0.04, 0.012, 0, 0.09, 0.62, C.light), // Visier
    ...pistolGrip(0.15, 0.0, 0.1, 0.034), ...trigger(0.16, 0),
    vbox(0.03, 0.09, 0.03, 0, -0.03, 0.4, C.poly), // Vordergriff
  ], 0.02);
}

const BUILD: Record<HeldId, () => Geo> = { pistol, revolver, smg, shotgun, rifle, sniper, grenade, bat, autoshot, dmr, lmg, rpg };

/** Ansatzpunkte der Aufsätze im Bauraum: Verschiebung wie in `toHand`, Mündung und Visier als [y, z], dazu die Teile des großen Magazins. */
const MOUNT: Partial<Record<HeldId, { fwd: number; muzzle?: [number, number]; sight?: [number, number]; mag?: () => Geo[] }>> = {
  pistol: { fwd: 0.05, muzzle: [0.026, 0.15], mag: () => [vbox(0.028, 0.045, 0.042, 0, -0.135, -0.036, C.dark, 0, 0.12), vbox(0.032, 0.008, 0.046, 0, -0.16, -0.04, C.steel, 0, 0.12)] },
  revolver: { fwd: 0.04, sight: [0.062, 0.0] },
  smg: { fwd: 0.02, muzzle: [0.032, 0.295], sight: [0.066, 0.05], mag: () => [vbox(0.026, 0.07, 0.034, 0, -0.152, 0.111, C.dark, 0, -0.12), vbox(0.03, 0.01, 0.04, 0, -0.19, 0.116, C.steel, 0, -0.12)] },
  shotgun: { fwd: 0.04, mag: () => [tube(0.018, 0.61, 0.65, 0.013, 0.013, C.light, 10), vbox(0.03, 0.03, 0.12, 0.028, 0.03, 0.06, C.poly)] }, // längeres Rohr und Patronenhalter
  rifle: { fwd: 0.02, muzzle: [0.034, 0.745], sight: [0.068, 0.06], mag: () => [vbox(0.03, 0.07, 0.05, 0, -0.165, 0.183, C.dark, 0, -0.62), vbox(0.032, 0.012, 0.054, 0, -0.195, 0.204, C.steel, 0, -0.62)] },
  sniper: { fwd: 0.02, muzzle: [0.032, 0.98], mag: () => [vbox(0.03, 0.05, 0.074, 0, -0.08, 0.09, C.steel)] },
  autoshot: { fwd: 0.02, sight: [0.076, 0.08], mag: () => [tube(0.015, 0.63, 0.7, 0.0135, 0.0135, C.light, 8), vbox(0.032, 0.03, 0.13, 0.028, 0.03, 0.06, C.poly)] },
  dmr: { fwd: 0.02, muzzle: [0.034, 0.915], mag: () => [vbox(0.03, 0.07, 0.05, 0, -0.165, 0.183, C.dark, 0, -0.62), vbox(0.032, 0.012, 0.054, 0, -0.195, 0.204, C.steel, 0, -0.62)] },
  lmg: { fwd: 0.02, sight: [0.095, -0.04], mag: () => [vbox(0.092, 0.06, 0.15, 0, -0.185, 0.1, C.oliveDark), vbox(0.094, 0.012, 0.154, 0, -0.218, 0.1, C.steel)] },
};
function attachments(id: HeldId, mods: readonly ModId[]): Geo[] {
  const m = MOUNT[id], out: Geo[] = [];
  if (!m) return out;
  if (mods.includes('silencer') && m.muzzle) {
    const [y, z] = m.muzzle, l = id === 'pistol' || id === 'smg' ? 0.15 : 0.2;
    out.push(tube(y, z, z + l, 0.018, 0.018, C.poly, 10), tube(y, z + l, z + l + 0.004, 0.01, 0.01, C.muzzle, 8), tube(y, z, z + 0.014, 0.0195, 0.0195, C.steel, 10));
  }
  if (mods.includes('scope') && m.sight) { // Rotpunktvisier mit Glas
    const [y, z] = m.sight;
    out.push(vbox(0.028, 0.014, 0.06, 0, y + 0.004, z, C.poly), tube(y + 0.03, z - 0.035, z + 0.035, 0.021, 0.021, C.poly, 12), tube(y + 0.03, z + 0.035, z + 0.038, 0.017, 0.017, C.lens, 10), tube(y + 0.03, z - 0.038, z - 0.035, 0.017, 0.017, C.lens, 10),
      vbox(0.005, 0.005, 0.002, 0, y + 0.03, z - 0.0395, C.red));
  }
  if (mods.includes('mag')) out.push(...(m.mag?.() ?? []));
  return out;
}

const geos = new Map<string, Geo>();
const material = new THREE.MeshLambertMaterial({ vertexColors: true });
const keyOf = (id: HeldId, mods?: readonly ModId[]) => (mods?.length ? `${id}+${[...mods].sort().join('+')}` : id);

/** Gemeinsame Geometrie je Waffe und Aufsätzen (ein Zeichenaufruf, Vertexfarben); nie freigeben, sie wird geteilt. */
export function weaponGeometry(id: HeldId, mods?: readonly ModId[]): Geo {
  const key = keyOf(id, mods);
  let g = geos.get(key);
  if (!g) {
    const extra = mods?.length ? attachments(id, mods) : [];
    g = extra.length ? merge([BUILD[id](), toHand(extra, MOUNT[id]!.fwd)]) : mods?.length ? weaponGeometry(id) : BUILD[id]();
    geos.set(key, g);
  }
  return g;
}

/** Neues Mesh mit geteilter Geometrie, z. B. für Polizisten oder den Arm aus dem Autofenster. */
export function weaponMesh(id: HeldId, mods?: readonly ModId[]): THREE.Mesh {
  const m = new THREE.Mesh(weaponGeometry(id, mods), material);
  m.castShadow = true;
  return m;
}

const cache = new Map<string, THREE.Group>();
/** Waffe für die rechte Hand der Spielfigur (je Waffe und Aufsätzen ein gecachtes Objekt). */
export function heldModel(id: HeldId, mods?: readonly ModId[]): THREE.Group {
  const key = keyOf(id, mods);
  let m = cache.get(key);
  if (!m) { m = new THREE.Group(); m.add(weaponMesh(id, mods)); cache.set(key, m); }
  return m;
}

/**
 * Beidhändiger Anschlag je Langwaffe (Schaft in der rechten Schultertasche, Lauf waagerecht nach vorn, linke Hand am
 * Vorderschaft). Berechnet mit einem Löser auf den Maßen aus `humanBody.ts` (Oberkörper 0,55 eingedreht); Pistole und
 * Granate bleiben einhändig.
 */
export const AIM_POSES: Partial<Record<HeldId, AimPose>> = {
  smg: { armR: [-0.865, 0.248, -1.219], elbowR: -1.868, wrist: [0.475, 0.878, 0.47], armL: [-0.492, 0.4, 0.182], elbowL: -1.318, spine: 0.55 },
  shotgun: { armR: [-0.871, -0.028, -0.978], elbowR: -1.511, wrist: [0.542, 0.674, 0.224], armL: [-1.443, 0.369, -1.569], elbowL: -0.495, spine: 0.55 },
  rifle: { armR: [-0.745, -0.052, -0.892], elbowR: -1.615, wrist: [0.599, 0.528, 0.208], armL: [-1.024, 0.4, -0.435], elbowL: -0.762, spine: 0.55 },
  // gleicher Griff wie das Sturmgewehr (Pistolengriff an gleicher Stelle, Vorderschaft ähnlich weit vorn)
  sniper: { armR: [-0.745, -0.052, -0.892], elbowR: -1.615, wrist: [0.599, 0.528, 0.208], armL: [-1.024, 0.4, -0.435], elbowL: -0.762, spine: 0.55 },
  // Neuere Langwaffen: gleiche Anschläge wie ihre Verwandten (Gewehr bzw. Schrotflinte)
  dmr: { armR: [-0.745, -0.052, -0.892], elbowR: -1.615, wrist: [0.599, 0.528, 0.208], armL: [-1.024, 0.4, -0.435], elbowL: -0.762, spine: 0.55 },
  lmg: { armR: [-0.745, -0.052, -0.892], elbowR: -1.615, wrist: [0.599, 0.528, 0.208], armL: [-1.024, 0.4, -0.435], elbowL: -0.762, spine: 0.55 },
  autoshot: { armR: [-0.871, -0.028, -0.978], elbowR: -1.511, wrist: [0.542, 0.674, 0.224], armL: [-1.443, 0.369, -1.569], elbowL: -0.495, spine: 0.55 },
  rpg: { armR: [-0.745, -0.052, -0.892], elbowR: -1.615, wrist: [0.599, 0.528, 0.208], armL: [-1.024, 0.4, -0.435], elbowL: -0.762, spine: 0.55 },
};
