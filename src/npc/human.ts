import * as THREE from 'three';
import { WINTER, jahreszeit } from '../world/jahreszeit';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ownGeometry } from '../render/autoDispose';
import { repeated } from '../binFile';
import { ownRandom } from '../ownRandom';
import { figurePart } from './figureData';
import { BODY, bodyMat, bodyGeometryFor, type Extras, type BagStyle, type BodyLook, type HairStyle, type LegStyle, type TopStyle } from './humanBody';

export interface Human {
  /** Äußere Gruppe: Position und Blickrichtung (rotation.y). */
  group: THREE.Group;
  /** Gehzyklus; speed in m/s (0 = stehen). */
  animate(speed: number, dt: number): void;
  /** 0 = stehend, 1 = liegend. */
  fall(t: number): void;
  /** Schlag: t = 0..1 (0 und 1 = Ruhestellung, 0,5 = ausgestreckt); variant 0 rechte, 1 linke Gerade, 2 Tritt. */
  punch(t: number, variant?: 0 | 1 | 2): void;
  /** Hocke: 0 = aufrecht, 1 = tief geduckt (Hüfte runter, Beine angewinkelt, Arme vor dem Körper). */
  crouch(k: number): void;
  /** Kopf ausblenden (Ego-Ansicht: Körper, Arme und Waffe bleiben zu sehen). */
  headless(on: boolean): void;
  /** Auf beide Knie gehen (0..1): Oberschenkel senkrecht, Schienbeine nach hinten am Boden (Festnahme). */
  kneel(k: number): void;
  /** Sitzen auf einer Bank (0..1): Oberschenkel waagerecht, Schienbeine senkrecht, Hände im Schoß; Sitzfläche etwa 0,46 m über dem Standpunkt. */
  sit(k: number, boden?: boolean): void;
  /** Beide Arme nach oben (Hände hoch): 0 = unten, 1 = ganz oben. Wirkt bei animate(). */
  handsUp(k: number): void;
  /** Nachladen: Fortschritt 0..1 (0 = aus). Waffe wird vor die Brust genommen, gekippt, Magazin gewechselt. Wirkt bei animate(). */
  reload(progress: number): void;
  /** Rechten Arm hochhalten und winken. Wirkt bei animate(). */
  wave(on: boolean): void;
  /** Rechte Hand ans Ohr (telefonieren). Wirkt bei animate(). */
  phone(on: boolean, film?: boolean | 'read'): void;
  /** Schirm halten (0..1): rechte Hand vor der Schulter, Unterarm nach oben. Wirkt bei animate(). */
  umbrella(k: number): void;
  /** Gehtempo dieser Person gegenüber dem üblichen (Ältere gehen langsamer). */
  readonly pace: number;
  /**
   * Beide Hände an Griffen (0 = aus, 1 = fest im Griff). `mode` 0: vorn in Bauchhöhe (Rohr, Last); 1: vorn in Hüfthöhe, Körper leicht
   * vorgebeugt (Trage schieben); -1: Hände hinter dem Körper (Trage hinter sich herziehen); Zwischenwerte blenden über. Wirkt bei animate().
   */
  grip(k: number, mode?: number): void;
  /** Erste Hilfe (0..1): auf den Knien vorgebeugt, Hände auf dem Liegenden davor. `press` 0..1 drückt durch (Herzdruckmassage), ohne Angabe arbeiten die Hände. Wirkt bei animate(). */
  aid(k: number, press?: number): void;
  /** Liegende (nach `fall`): Arme an den Körper, Beine gerade, Kopf mittig (auf der Trage). Wirkt bei animate(). */
  rest(k: number): void;
  /** Waffenarm waagerecht nach vorn halten (Zielen); mit `pose` beidhändiger Anschlag einer Langwaffe (Schaft an der Schulter). */
  setAim(on: boolean, pose?: AimPose | null): void;
  /** Rückstoß eines Schusses (0..1): Arme und Oberkörper schlagen kurz hoch. */
  kick(k: number): void;
  /** Schwimmen: liegt beim Vorankommen waagerecht im Kraulzug, wassertretend im Stand aufrecht. Wird weich überblendet, wirkt bei animate(). */
  swim(on: boolean, instant?: boolean): void;
  /** Gegenstand in die rechte Hand nehmen (lange Achse entlang -y, Spitze zeigt beim Zielen nach vorn); null = leer. */
  hold(obj: THREE.Object3D | null): void;
  /** Ferne Darstellung: ein verschmolzenes Mesh statt sechs Körperteile (ein Zeichenaufruf). Animation läuft unsichtbar weiter, gehaltene Gegenstände bleiben sichtbar. */
  setFar(far: boolean): void;
}

/**
 * Beidhändiger Anschlag (Langwaffen): Oberarme [x, z, y] (Reihenfolge XZY), Ellbogen, Handgelenk [x, y, z] und Eindrehen des
 * Oberkörpers (linke Schulter vor). Werte aus einem Löser, siehe `AIM_POSES` in combat/models.ts.
 */
export interface AimPose { armR: readonly [number, number, number]; elbowR: number; wrist: readonly [number, number, number]; armL: readonly [number, number, number]; elbowL: number; spine: number }

/** Beidhändiger Pistolenanschlag: Ellbogen gebeugt, linke Hand stützt die rechte (Löser wie bei den Langwaffen). Gilt ohne eigene Pose. */
export const PISTOL_POSE: AimPose = { armR: [-1.132, -0.562, -0.211], elbowR: -0.755, wrist: [0.373, -0.031, 0.369], armL: [-0.89, 0.268, 0.148], elbowL: -1.173, spine: 0.217 };

export type { HairStyle };

/** Ab diesem Abstand (m) zeigen Figuren die grobe Fassung (`setFar`); nah hat eine rund 9000 Dreiecke. */
export const FIGURE_FAR = 18;

export interface HumanOpts {
  shirt: number; pants: number; skin: number; scale?: number;
  /** Haar-/Mützenfarbe (Standard dunkelbraun). */
  hair?: number;
  hairStyle?: HairStyle;
  /** Schuhfarbe (Standard dunkel). */
  shoes?: number;
  /** Kurze Ärmel (Unterarme zeigen Haut). */
  shortSleeves?: boolean;
  /** Kurze Hose (Unterschenkel zeigen Haut). */
  shorts?: boolean;
  /** Oberteil (Standard schlicht) und Zweitfarbe, Hose (Standard Stoffhose); siehe `TopStyle`, `LegStyle`. */
  top?: TopStyle;
  accent?: number;
  legs?: LegStyle;
  /** Körper und Gesicht, siehe `BodyLook` (Standard: schlanke Statur, mittleres Alter, ohne Bart, Brille und Tasche). */
  female?: boolean; girth?: number; old?: boolean; beard?: boolean; glasses?: boolean; seed?: number;
  bag?: BagStyle; bagColor?: number;
  /** Zubehör: Sonnenbrille, Kopfhörer, Schmuck, Krawatte, Ausweis, Uhr. */
  extras?: Extras;
  /** Schutzweste in dieser Farbe. */
  vest?: number;
}

const SHIRTS = [0xb5532e, 0x2f6fb5, 0x3f7a4d, 0xc2a45c, 0x6a5a78, 0xcfcfcf, 0x222222, 0xa8322c, 0x2a8290, 0xd08ca0, 0x27374f, 0x6e7466, 0xe6dfce, 0x7a8da3, 0x5b3a33, 0x4a4f57];
const PANTS = [0x223355, 0x333333, 0x5a4632, 0x4a5a6a, 0x7a7a6a, 0x2c3e2c, 0x1b1e26, 0x3d5478, 0xa89a7c];
const SKINS = [0xf0c8a0, 0xd9a577, 0xa8714a, 0x7a4e2f, 0xe6b48e, 0xc08a5c, 0x5c3a25];
const HAIRS = [0x1a1410, 0x3b2616, 0x6b4423, 0xb98a3e, 0x8f7a5a, 0x8a2c1a, 0x222222, 0x4a2f1c];
const GREYS = [0xc9c0b0, 0xa8a49c, 0xe0ddd6, 0x7d7a75];
const SHOES = [0x1a1a1a, 0x3a2a1a, 0xdddddd, 0x3b4a5e, 0x7a3b33, 0x6b6f75, 0xc9b28a, 0xe8e4d8, 0x4b5a4a];
const BAGS = [0x2f343c, 0x5a3b24, 0x8a2f2a, 0x2d4a66, 0x6b6a45, 0xb08a55, 0x1b1b1e];
const HAIR_F: HairStyle[] = [2, 2, 12, 12, 4, 4, 5, 7, 7, 1, 6, 14, 9, 11], HAIR_M: HairStyle[] = [1, 1, 1, 8, 8, 8, 13, 13, 0, 3, 9, 6, 14, 10, 4];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
/** Weitere Merkmale aus einer schon gezogenen Zahl: kein zusätzlicher Wurf, damit der Zufallsstrom der `?seed`-Tests gleich bleibt. */
const derive = (seed: number) => (k: number) => { const v = Math.sin(seed * 9176.3 + k * 12.9898) * 43758.5453; return v - Math.floor(v); };
const choose = <T,>(a: T[], u: number) => a[Math.min(a.length - 1, Math.floor(u * a.length))];

export function randomLook(): HumanOpts {
  const first = pick<HairStyle>([0, 1, 1, 1, 2, 2, 3]);
  const base = {
    shirt: pick(SHIRTS), pants: pick(PANTS), skin: pick(SKINS), scale: 0.95 + Math.random() * 0.15,
    hair: pick(HAIRS), shoes: pick(SHOES), shortSleeves: Math.random() < 0.45, shorts: Math.random() < 0.15,
    ...randomClothes(),
  };
  const h = derive(base.scale), female = first === 2 ? h(1) < 0.94 : h(1) < 0.34, old = h(2) < 0.2;
  const hairStyle = old && !female && h(4) < 0.45 ? 10 : choose(female ? HAIR_F : HAIR_M, h(3));
  const hat = hairStyle === 3 || hairStyle === 9 || hairStyle === 11;
  const look: HumanOpts = {
    ...base, hairStyle, female, old, seed: h(5), hair: hat ? choose(SHIRTS, h(6)) : old ? choose(GREYS, h(6)) : base.hair,
    scale: base.scale * (female ? 0.95 : 1), girth: (h(7) * 2 - 1) * 0.75 + (old ? 0.25 : 0), beard: !female && h(8) < 0.38, glasses: h(9) < (old ? 0.5 : 0.16),
  };
  const kalt = jahreszeit() === WINTER; if (kalt) look.shortSleeves = look.shorts = false;
  if (h(10) < (kalt ? 0.62 : old ? 0.3 : 0.12)) { look.top = 7; look.shortSleeves = look.shorts = false; } // Mantel
  else if (female && h(11) < 0.28) { look.legs = 2; look.shorts = true; } // Rock
  look.extras = randomExtras(look, h);
  return look;
}

const TIES = [0x7a1f24, 0x1f3358, 0x2f4a38, 0x4a2f4a, 0x22252b, 0x8a6a2c], PHONES = [0x15171b, 0xd9d9d6, 0x8f2a2a, 0x2f5a78];
/** Zubehör eines Passanten: passend zu Kleidung und Frisur, ohne zusätzlichen Zufallswurf. */
function randomExtras(l: HumanOpts, h: (k: number) => number): Extras {
  const hat = l.hairStyle === 3 || l.hairStyle === 9 || l.hairStyle === 11, x: Extras = { watch: h(33) < 0.4 };
  if (!l.old && !l.glasses && h(30) < 0.12) x.shades = true;
  if (!l.old && !hat && l.hairStyle !== 6 && l.hairStyle !== 5 && h(31) < 0.1) { x.ears = 1; x.color = choose(PHONES, h(35)); }
  else if (l.female && l.hairStyle !== 11 && h(31) < 0.55) x.ears = 2;
  if (x.ears !== 1 && (l.top === 2 || l.top === 3) && !l.shortSleeves && h(32) < (l.female ? 0.25 : 0.45)) { x.neck = l.female || h(34) < 0.35 ? 3 : 1; x.color = choose(TIES, h(35)); }
  else if (l.female && h(32) < 0.4) x.neck = 2;
  return x;
}

/** Gesicht und Statur für Leute in Uniform, fest aus einem Wert (z. B. dem Einsatzort), damit nicht alle gleich aussehen. */
export function uniformTraits(at: number): Pick<HumanOpts, 'female' | 'seed' | 'beard' | 'girth' | 'skin'> {
  const h = derive(at), female = h(1) < 0.35;
  return { female, seed: h(2), beard: !female && h(3) < 0.3, girth: h(4) * 0.8 - 0.3, skin: choose(SKINS, h(5)) };
}

/** Wie `randomLook`, teils mit Rucksack, Umhänge- oder Tragetasche (Leute unterwegs). */
export function strollLook(): HumanOpts {
  const look = randomLook(), h = derive(look.seed ?? 0), u = h(21);
  return { ...look, bag: u < 0.14 ? 1 : u < 0.28 ? 2 : u < 0.4 ? 3 : 0, bagColor: choose(BAGS, h(22)) };
}

/** Zufälliges Oberteil mit passender Zweitfarbe und Hosenart für Passanten. */
export function randomClothes(): Pick<HumanOpts, 'top' | 'accent' | 'legs'> {
  const top = pick<TopStyle>([0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5]);
  const accent = top === 3 ? pick(SHIRTS) : top === 5 ? pick([0x1a1a1a, 0xf2f2f2, 0x7a1a1a, 0x1a2a5a]) : pick([0xf2f2f2, 0xe8e2d0, 0x1a1a1a]);
  return { top, accent, legs: Math.random() < 0.6 ? 0 : 1 };
}

/** Haltung beim Telefonieren und beim Filmen (Arm x/y/z, Ellbogen, Finger) und Lage des Telefons im Raum der Hand: am Ohr bzw. hochkant vor dem Gesicht. */
const PHONE_POSE = {
  call: { arm: [-1.439, -0.426, -0.095, -2.472], fingers: -0.55, at: [-0.031, -0.058, -0.035], rot: [-2.771, 0.415, -0.093] },
  film: { arm: [-1.07, -0.425, 0, -1.59], fingers: -0.75, at: [-0.018, -0.072, 0.019], rot: [1.591, -1.146, -1.069] },
  read: { arm: [-0.45, -0.477, -0.146, -1.584], fingers: -0.75, at: [0.016, -0.038, 0.046], rot: [1.962, -0.803, -1.009] },
} as const;
/** Mobiltelefon in der rechten Hand; Geometrie und Material teilen sich alle. */
let handsetGeo: THREE.BufferGeometry | null = null, handsetMat: THREE.MeshLambertMaterial | null = null;
function handset(): THREE.Mesh {
  return ownRandom(() => {
    if (!handsetGeo) {
      const parts = ([['handset', 0x15171b], ['screen', 0x86b4d8]] as const).map(([name, hex]) => {
        const g = figurePart(name), c = new THREE.Color(hex), n = g.getAttribute('position').count;
        g.setAttribute('color', new THREE.BufferAttribute(repeated(n, [c.r, c.g, c.b]), 3));
        return g;
      });
      handsetGeo = mergeGeometries(parts)!;
      handsetMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    }
    return new THREE.Mesh(handsetGeo, handsetMat!);
  });
}

/** Radius der festen Hüllkugel um (0, 0,9, 0): deckt Liegen (Kopf 1,8 m vom Fußpunkt) und erhobene Arme. */
const BODY_REACH = 2.1;

/** Linke Hand unter dem Vorderschaft (Raum der Figur): Handteller nach oben, Finger schräg nach rechts über den Schaft, Daumen vorn. */
const FOREND_GRIP = (() => { const f = 0.7; return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Math.cos(f), 0, -Math.sin(f)), new THREE.Vector3(-Math.sin(f), 0, Math.cos(f)))); })();
const gq = new THREE.Quaternion();

export function createHuman(opts: HumanOpts): Human {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);
  const s = opts.scale ?? 1;
  inner.scale.set(-s, s, s); // gespiegelt: die „R“-Gelenke liegen damit auf der rechten Seite der Figur (Blick nach +z, rechts = -x)
  const B = BODY;

  // Gerüst: Gelenkgruppen (von animate gedreht), je mit einem Knochen für die Hautverformung
  const bones: THREE.Bone[] = [];
  const bone = (parent: THREE.Object3D) => { const b = new THREE.Bone(); parent.add(b); bones.push(b); return b; };
  const joint = (parent: THREE.Object3D, x: number, y: number) => {
    const g = new THREE.Group(); g.position.set(x, y, 0); parent.add(g);
    // Three.js rechnet bei jeder gesetzten Achse sofort die Quaternion um; hier genügt einmal, wenn die Matrix entsteht
    g.rotation._onChange(() => {});
    g.updateMatrix = () => { g.quaternion.setFromEuler(g.rotation, false); THREE.Object3D.prototype.updateMatrix.call(g); };
    return g;
  };
  bone(inner); // Rumpf
  const legL = joint(inner, -B.hipX, B.hipY), legR = joint(inner, B.hipX, B.hipY);
  // Wirbelsäule: Oberkörper dreht und neigt sich gegen das Becken (Arme und Kopf hängen daran)
  const spine = joint(inner, 0, B.spineY);
  const armL = joint(spine, -B.shoulderX, B.shoulderY - B.spineY), armR = joint(spine, B.shoulderX, B.shoulderY - B.spineY);
  const headJ = joint(spine, 0, B.neckY - B.spineY);
  const kneeL = joint(legL, 0, -B.thigh), kneeR = joint(legR, 0, -B.thigh);
  const footL = joint(kneeL, 0, -(B.shin - 0.06)), footR = joint(kneeR, 0, -(B.shin - 0.06)); // Knöchel
  const elbowL = joint(armL, 0, -B.upperArm), elbowR = joint(armR, 0, -B.upperArm);
  armL.rotation.order = 'XZY'; armR.rotation.order = 'XZY'; // Drehung um die eigene Oberarmachse zuletzt (ohne y wie XYZ)
  // Handgelenke und Fingerknöchel
  const [handL, handR, fingersL, fingersR] = ownRandom(() => { const l = joint(elbowL, 0, -B.foreArm), r = joint(elbowR, 0, -B.foreArm); return [l, r, joint(l, 0, -0.052), joint(r, 0, -0.052)]; });
  for (const [g, n] of [[legL, 'legL'], [legR, 'legR'], [kneeL, 'kneeL'], [kneeR, 'kneeR'], [armL, 'armL'], [armR, 'armR'], [elbowL, 'elbowL'], [elbowR, 'elbowR'], [headJ, 'head'], [spine, 'spine'], [footL, 'footL'], [footR, 'footR'], [handL, 'handL'], [handR, 'handR'], [fingersL, 'fingersL'], [fingersR, 'fingersR']] as const) g.name = n;
  // Reihenfolge wie BONE: root, head, legL, kneeL, legR, kneeR, armL, elbowL, armR, elbowR, spine, footL, footR, handL, fingersL, handR, fingersR
  bone(headJ); bone(legL); bone(kneeL); bone(legR); bone(kneeR); bone(armL); bone(elbowL); bone(armR); bone(elbowR); bone(spine); bone(footL); bone(footR); ownRandom(() => { bone(handL); bone(fingersL); bone(handR); bone(fingersR); });

  const look: BodyLook = {
    shirt: opts.shirt, pants: opts.pants, skin: opts.skin, hair: opts.hair ?? 0x2a1c12, hairStyle: opts.hairStyle ?? 1,
    shoes: opts.shoes ?? 0x1a1a1a, shortSleeves: !!opts.shortSleeves, shorts: !!opts.shorts,
    top: opts.shortSleeves && (opts.top === 3 || opts.top === 7) ? 0 : opts.top ?? 0, accent: opts.accent ?? 0xf2f2f2, legs: opts.legs ?? 1,
    female: opts.female, girth: opts.girth, old: opts.old, beard: opts.beard, glasses: opts.glasses, seed: opts.seed, bag: opts.bag, bagColor: opts.bagColor, vest: opts.vest, extras: opts.extras,
  };
  const near = bodyGeometryFor(look), coarse = bodyGeometryFor(look, true), fine = near.index!.count;
  const body = ownGeometry(new THREE.SkinnedMesh(mergeGeometries([near, coarse])!, bodyMat));
  body.geometry.setDrawRange(0, fine);
  // Feste Hüllkugel für alle Posen (auch liegend, Arme hoch): spart die Punkt-für-Punkt-Rechnung beim ersten Zeichnen
  // (~1,3 ms je Figur) und verhindert, dass eine später gestürzte Figur am Bildrand verschwindet
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), BODY_REACH);
  body.castShadow = true;
  let isFar = false;
  inner.add(body);
  group.updateMatrixWorld(true);
  body.bind(new THREE.Skeleton(bones));

  // Beide Fassungen liegen in einem Puffer, der Zeichenbereich wählt aus: Schatten wirft immer die grobe (halbiert die Last naher Figuren)
  const show = (far: boolean) => { if (far) body.geometry.setDrawRange(fine, Infinity); else body.geometry.setDrawRange(0, fine); };
  const setFar = (far: boolean) => { if (far !== isFar) { isFar = far; show(far); } };
  // Jede Figur wählt ihre Fassung selbst nach dem Abstand zur Kamera (gilt ab dem nächsten Bild); 2 m Spielraum gegen Flackern
  const detail = (camera: THREE.Camera) => {
    const e = body.matrixWorld.elements, c = camera.matrixWorld.elements;
    setFar(Math.hypot(e[12] - c[12], e[13] - c[13], e[14] - c[14]) > (isFar ? FIGURE_FAR - 2 : FIGURE_FAR));
  };
  body.onBeforeRender = (_r, _s, camera) => detail(camera);
  body.onBeforeShadow = (_r, _o, camera) => { detail(camera); show(true); };
  body.onAfterShadow = () => show(isFar);

  const hand = new THREE.Group();
  hand.position.set(0, -B.foreArm - 0.04, 0.02);
  hand.name = 'hand';
  elbowR.add(hand);
  let fallK = 0, kneelSet = 0, kneelK = 0, sitK = 0, amBoden = false;
  let swimOn = false, swimK = 0, swimLay = 0, swimPh = 0, wasSwim = false;
  const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  /** Zusammenbruch: erst knicken die Knie ein (buckle), dann kippt der Körper nach hinten (tip) und liegt flach. */
  const fallPhases = () => ({ buckle: smooth(fallK / 0.35) * (1 - smooth((fallK - 0.3) / 0.6)), tip: smooth((fallK - 0.25) / 0.75) });
  const applyFallBody = () => {
    const { buckle, tip } = fallPhases();
    inner.rotation.x = -tip * (Math.PI / 2);
    inner.position.y = (-0.28 * buckle + 0.13 * tip) * s; // Hüfte sinkt, liegend Rücken auf dem Boden
  };
  let gripK = 0, gripMode = 0, aidK = 0, aidPress = -1, restK = 0, brollyK = 0;
  let aimPose: AimPose = PISTOL_POSE, kickK = 0;
  let aim = false, crouchK = 0, wasCrouched = false, handsK = 0, waving = false, wavePhase = 0, reloadK = 0, calling: keyof typeof PHONE_POSE | null = null, mobile: THREE.Mesh | null = null;
  let phase = Math.random() * Math.PI * 2, idle = Math.random() * 10;
  const legLen = B.thigh + B.shin;
  // Eigenart je Figur: Haltung, Armschwung, Federung, Schrittweite, Abstand der Arme; so gehen nicht alle im Gleichschritt
  const r = () => Math.random();
  const gait = { posture: (r() - 0.4) * 0.09, arm: 0.75 + r() * 0.5, bounce: 0.7 + r() * 0.6, stride: 0.9 + r() * 0.2, armOut: 0.06 + r() * 0.05, sway: 0.6 + r() * 0.8 };
  if (opts.old) { gait.posture += 0.15; gait.stride *= 0.8; gait.arm *= 0.65; gait.bounce *= 0.6; }
  if (opts.female) { gait.sway *= 1.5; gait.armOut -= 0.015; }
  if ((opts.girth ?? 0) > 0.3) { gait.sway *= 1.3; gait.armOut += 0.05; }
  const pace = opts.old ? 0.7 : (opts.girth ?? 0) > 0.5 ? 0.9 : 1;
  /** Geglättetes Tempo: Beine laufen weich an und kommen weich zum Stehen. */
  let cur = 0;
  // Ruhehaltung im Stand: wechselt alle paar Sekunden (Gewicht verlagern, Arme verschränken, Uhr, Hände hinterm Rücken, Hände an der Hüfte)
  type Pose = [number, number, number, number, number, number, number, number, number, number, number];
  // armLx, armLz, elbowL, armRx, armRz, elbowR, Neigung (Gewicht), KnieL, KnieR, Kopf nicken
  const POSES: Pose[] = [
    [0, 0, -0.2, 0, 0, -0.2, 0, 0.04, 0.04, 0, 0],
    [0, 0, -0.18, 0, 0, -0.22, 0.045, 0.02, 0.24, 0, 0], // Gewicht links, rechtes Knie locker
    [0, 0, -0.22, 0, 0, -0.18, -0.045, 0.24, 0.02, 0, 0],
    [-0.4, -0.28, -2.05, -0.4, 0.28, -2.05, 0, 0.05, 0.05, 0.05, 1.0], // Arme verschränkt (Oberarm gedreht, Unterarme quer vor der Brust)
    [0.32, 0.2, -0.75, 0.32, -0.2, -0.75, 0.02, 0.05, 0.12, 0, 0], // Hände hinterm Rücken
    [0.2, -0.6, -1.6, 0.2, 0.6, -1.6, -0.03, 0.12, 0.03, 0, 1.4], // Hände an der Hüfte (Oberarm gedreht, damit der Unterarm nach innen knickt)
    [-0.35, 0.36, -1.25, 0, 0, -0.25, 0, 0.05, 0.05, 0.38, 0.5], // Blick auf die Uhr (Hand vor der Brust)
  ];
  const pose: Pose = [...POSES[0]];
  let poseIdx = 0, poseT = 2 + r() * 6, lookT = 1 + r() * 3, lookYaw = 0, lookCur = 0;
  return {
    group, pace,
    animate(speed: number, dt: number) {
      kneelK = Math.max(kneelSet, aidK);
      const k = 1 - Math.exp(-dt * 7);
      cur += (speed - cur) * k;
      if (Math.abs(cur - speed) < 0.02) cur = speed;
      const v = cur, amp = Math.min(1, v / 1.4), run = THREE.MathUtils.clamp((v - 2.2) / 2, 0, 1), sprint = THREE.MathUtils.clamp((v - 5.5) / 3.5, 0, 1);
      // Schrittlänge wächst mit dem Tempo; die Schrittfrequenz folgt daraus, damit die Füße nicht über den Boden rutschen
      const legAmp = (0.62 * (1 - Math.exp(-v / 1.6)) + 0.2 * sprint) * gait.stride; // sättigt: Gehen ~40°, Joggen ~65°, Sprint ~95° Spreizung
      const stepLen = 2 * legLen * s * Math.sin(legAmp) * (1 + 0.65 * run);
      phase += v > 0.01 ? (Math.PI * v / Math.max(0.25, stepLen)) * dt : 0;
      idle += dt;
      const sn = Math.sin(phase), cs = Math.cos(phase);
      const sw = sn * legAmp * amp;
      legL.rotation.x = sw; legR.rotation.x = -sw;
      // Knie: stark gebeugt in der Schwungphase (Bein zieht nach vorn), kurz nachgebend beim Aufsetzen, sonst fast gestreckt
      const swingK = (0.72 + 0.65 * run + 0.35 * sprint) * amp, load = 0.13 * amp * (1 - run);
      const knee = (ph: number) => 0.05 + swingK * Math.pow(Math.max(0, -Math.cos(ph - 0.3)), 1.3) + load * Math.pow(Math.max(0, -Math.sin(ph - 0.5)), 2);
      kneeL.rotation.x = knee(phase); kneeR.rotation.x = knee(phase + Math.PI);
      // Becken dreht mit dem vorderen Bein, Schultern dagegen; Seitneigung über dem Standbein; leichte Vorlage, beim Laufen mehr
      const twist = sn * amp;
      inner.rotation.y = -0.09 * twist;
      inner.rotation.z = 0.03 * gait.sway * cs * amp;
      const breath = Math.sin(idle * 1.6) * 0.012 * (1 - amp);
      spine.rotation.y = 0.2 * twist;
      spine.rotation.z = -0.045 * gait.sway * cs * amp;
      spine.rotation.x = gait.posture + 0.04 * amp + 0.14 * run + 0.12 * sprint + breath;
      // Arme schwingen gegengleich zum Bein, nach vorn weiter als nach hinten, leicht vom Körper weg; Ellbogen beugen sich beim Vorschwingen
      const armSw = -sn * (0.42 + 0.35 * run + 0.2 * sprint) * gait.arm * amp;
      const fwd = (a: number) => (a < 0 ? a * 1.2 : a * 0.75);
      armL.rotation.x = fwd(armSw); armR.rotation.x = fwd(-armSw);
      armL.rotation.z = -gait.armOut - 0.06 * run; armR.rotation.z = gait.armOut + 0.06 * run;
      armL.rotation.y = 0; armR.rotation.y = 0;
      elbowL.rotation.x = -0.2 - 0.45 * Math.max(0, -armL.rotation.x) - 1.15 * run * amp;
      elbowR.rotation.x = -0.2 - 0.45 * Math.max(0, -armR.rotation.x) - 1.15 * run * amp;
      // Kopf hält den Blick ruhig: gleicht Drehung und Vorlage des Oberkörpers aus, schaut sich im Stand um
      if ((lookT -= dt) <= 0) { lookT = 1.5 + r() * 4; lookYaw = r() < 0.45 ? 0 : (r() - 0.5) * 1.3; }
      lookCur += (lookYaw * (1 - amp) - lookCur) * (1 - Math.exp(-dt * 3));
      headJ.rotation.y = -0.11 * twist + lookCur;
      headJ.rotation.x = -(spine.rotation.x - gait.posture) * 0.6 + 0.03 * amp + gait.posture * 0.3;
      headJ.rotation.z = 0;
      // Auf und Ab: am höchsten über dem Standbein (zweimal je Doppelschritt), beim Laufen mit Flugphase stärker
      if (crouchK <= 0 && sitK <= 0 && inner.rotation.x === 0) inner.position.y = Math.abs(cs) * (0.028 + 0.04 * run) * gait.bounce * amp * s;
      // Ruhehaltung: nur im Stand und ohne andere Haltung; Wechsel weich überblendet
      armL.rotation.y = 0; armR.rotation.y = 0; // Drehung um die Oberarmachse nur aus Ruhehaltung oder Anschlag
      const free = !aim && gripK <= 0 && handsK <= 0 && !waving && !calling && reloadK <= 0 && crouchK <= 0 && kneelK <= 0 && sitK <= 0 && fallK <= 0;
      if (free && v < 0.05) {
        if ((poseT -= dt) <= 0) { poseT = 4 + r() * 8; poseIdx = r() < 0.4 ? 0 : 1 + Math.floor(r() * (look.bag === 3 ? 2 : POSES.length - 1)); } // mit Tragetasche nur das Gewicht verlagern
      } else { poseIdx = 0; }
      const pk = 1 - Math.exp(-dt * 3.5), tgt = POSES[poseIdx];
      for (let i = 0; i < pose.length; i++) pose[i] += (tgt[i] - pose[i]) * pk;
      const still = free ? (1 - amp) : 0;
      if (still > 0) {
        const mix = (a: number, b: number) => a * (1 - still) + b * still;
        armL.rotation.x = mix(armL.rotation.x, pose[0]); armL.rotation.z = mix(armL.rotation.z, pose[1] - gait.armOut); elbowL.rotation.x = mix(elbowL.rotation.x, pose[2]);
        armR.rotation.x = mix(armR.rotation.x, pose[3]); armR.rotation.z = mix(armR.rotation.z, pose[4] + gait.armOut); elbowR.rotation.x = mix(elbowR.rotation.x, pose[5]);
        inner.rotation.z = mix(inner.rotation.z, pose[6]); spine.rotation.z = mix(spine.rotation.z, -pose[6] * 1.4);
        kneeL.rotation.x = mix(kneeL.rotation.x, pose[7]); kneeR.rotation.x = mix(kneeR.rotation.x, pose[8]);
        legL.rotation.x = mix(legL.rotation.x, -pose[7] * 0.45); legR.rotation.x = mix(legR.rotation.x, -pose[8] * 0.45);
        armL.rotation.y = pose[10] * still; armR.rotation.y = -pose[10] * still; // Drehung um die Oberarmachse (Reihenfolge XZY)
        headJ.rotation.x += pose[9] * still; headJ.rotation.y += (pose[9] > 0 ? 0.3 * pose[9] : 0) * still;
      }
      if (crouchK > 0) { // Hocke: Oberschenkel nach vorn, Knie doppelt zurück (Schienbein senkrecht), Hüfte sinkt
        const th = 1.05 * crouchK;
        legL.rotation.x = legL.rotation.x * (1 - crouchK) - th; legR.rotation.x = legR.rotation.x * (1 - crouchK) - th * 0.92;
        kneeL.rotation.x = kneeL.rotation.x * (1 - crouchK) + 2 * th; kneeR.rotation.x = kneeR.rotation.x * (1 - crouchK) + 2 * th * 0.92;
        armL.rotation.x = armL.rotation.x * (1 - crouchK) - 0.5 * crouchK; elbowL.rotation.x -= 0.6 * crouchK;
        if (!aim) { armR.rotation.x = armR.rotation.x * (1 - crouchK) - 0.5 * crouchK; elbowR.rotation.x -= 0.6 * crouchK; }
        spine.rotation.x += 0.25 * crouchK; // Oberkörper beugt sich mit vor
        inner.rotation.y *= 1 - crouchK; inner.rotation.z *= 1 - crouchK;
        inner.position.y = -legLen * s * (1 - Math.cos(th));
        wasCrouched = true;
      } else if (wasCrouched) { inner.position.y = 0; wasCrouched = false; }
      if (kneelK > 0) { // Knien: Schienbein klappt nach hinten, Hüfte sinkt um die Höhe, die der Fuß sonst gewinnt
        const a = 1.62 * kneelK;
        legL.rotation.x = legL.rotation.x * (1 - kneelK) + 0.08 * kneelK; legR.rotation.x = legR.rotation.x * (1 - kneelK) + 0.08 * kneelK;
        kneeL.rotation.x = kneeL.rotation.x * (1 - kneelK) + a; kneeR.rotation.x = kneeR.rotation.x * (1 - kneelK) + a;
        inner.rotation.y *= 1 - kneelK; inner.rotation.z *= 1 - kneelK;
        inner.position.y = -B.shin * s * (1 - Math.cos(Math.min(a, Math.PI / 2)));
        wasCrouched = true;
      }
      if (sitK > 0 && amBoden) { // Auf dem Boden: ein Bein gestreckt, eins angestellt, hinten auf eine Hand gestützt
        legL.rotation.x = -1.5; kneeL.rotation.x = 0.1; legR.rotation.x = -2.3; kneeR.rotation.x = 1.62;
        armL.rotation.x = 0.62; elbowL.rotation.x = -0.12; armR.rotation.x = -1.05; elbowR.rotation.x = -0.45; spine.rotation.x -= 0.16;
        inner.rotation.y = inner.rotation.z = 0; inner.position.y = (-B.thigh - B.shin + 0.02) * s; wasCrouched = true;
      } else if (sitK > 0) { // Sitzen: Beine im rechten Winkel, Hüfte sinkt auf Bankhöhe, Hände ruhen auf den Oberschenkeln
        const th = (Math.PI / 2) * sitK;
        legL.rotation.x = legL.rotation.x * (1 - sitK) - th; legR.rotation.x = legR.rotation.x * (1 - sitK) - th;
        kneeL.rotation.x = kneeL.rotation.x * (1 - sitK) + th; kneeR.rotation.x = kneeR.rotation.x * (1 - sitK) + th;
        if (!aim) {
          armL.rotation.x = armL.rotation.x * (1 - sitK) - 0.6 * sitK; armR.rotation.x = armR.rotation.x * (1 - sitK) - 0.6 * sitK;
          elbowL.rotation.x = elbowL.rotation.x * (1 - sitK) - 0.9 * sitK; elbowR.rotation.x = elbowR.rotation.x * (1 - sitK) - 0.9 * sitK;
        }
        inner.rotation.y *= 1 - sitK; inner.rotation.z *= 1 - sitK;
        inner.position.y = (-B.thigh * (1 - Math.cos(th)) + 0.08 * sitK) * s;
        wasCrouched = true;
      }
      if (handsK > 0) { // Hände hoch: Arme über den Kopf, leicht nach außen, Ellbogen etwas gebeugt
        armL.rotation.x = armL.rotation.x * (1 - handsK) - 2.7 * handsK; armL.rotation.z = armL.rotation.z * (1 - handsK) + 0.28 * handsK;
        armR.rotation.x = armR.rotation.x * (1 - handsK) - 2.7 * handsK; armR.rotation.z = armR.rotation.z * (1 - handsK) - 0.28 * handsK;
        elbowL.rotation.x = elbowL.rotation.x * (1 - handsK) - 0.35 * handsK; elbowR.rotation.x = elbowR.rotation.x * (1 - handsK) - 0.35 * handsK;
      }
      if (gripK > 0) { // Hände an den Griffen: Oberarme leicht vor, Unterarme fast waagerecht nach vorn
        const g = gripK, mix = (a: number, b: number) => a * (1 - g) + b * g;
        const lo = Math.max(0, gripMode), re = Math.max(0, -gripMode), hi = 1 - lo - re; // Griffhöhe: Bauch, Hüfte, hinter dem Körper
        const ax = -0.42 * hi - 0.62 * lo + 0.52 * re, az = 0.1 * hi + 0.02 * lo - 0.06 * re, el = -0.95 * hi - 0.22 * lo - 0.1 * re;
        armL.rotation.x = mix(armL.rotation.x, ax); armR.rotation.x = mix(armR.rotation.x, ax);
        armL.rotation.z = mix(armL.rotation.z, az); armR.rotation.z = mix(armR.rotation.z, -az);
        elbowL.rotation.x = mix(elbowL.rotation.x, el); elbowR.rotation.x = mix(elbowR.rotation.x, el);
        spine.rotation.y *= 1 - g; spine.rotation.x += (0.08 * hi + 0.2 * lo + 0.1 * re) * g;
      }
      if (aidK > 0) { // Erste Hilfe: Oberkörper über den Liegenden, gestreckte Arme senkrecht nach unten, Blick auf die Hände
        const g = aidK, mix = (a: number, b: number) => a * (1 - g) + b * g, cpr = aidPress >= 0, p = cpr ? aidPress : 0;
        const lean = 0.82 + 0.13 * p, busy = cpr ? 0 : 1, wa = Math.sin(idle * 2.3) * 0.12 * busy, wb = Math.sin(idle * 3.1 + 1) * 0.12 * busy;
        spine.rotation.set(mix(spine.rotation.x, lean), mix(spine.rotation.y, wa * 0.3), 0);
        armL.rotation.set(mix(armL.rotation.x, -lean - 0.16 + wa), 0, mix(armL.rotation.z, 0.42 - 0.22 * busy)); armR.rotation.set(mix(armR.rotation.x, -lean - 0.16 + wb), 0, mix(armR.rotation.z, -0.42 + 0.22 * busy));
        elbowL.rotation.x = mix(elbowL.rotation.x, -0.04 - busy * (0.3 + wa)); elbowR.rotation.x = mix(elbowR.rotation.x, -0.04 - busy * (0.3 + wb));
        headJ.rotation.set(mix(headJ.rotation.x, 0.1), mix(headJ.rotation.y, 0), 0);
      }
      if (brollyK > 0) { // Schirm: Oberarm am Körper, Unterarm nach oben
        const mix = (a: number, b: number) => a * (1 - brollyK) + b * brollyK;
        armR.rotation.set(mix(armR.rotation.x, -0.3), mix(armR.rotation.y, 0), mix(armR.rotation.z, 0.02)); elbowR.rotation.x = mix(elbowR.rotation.x, -2.1);
      }
      if (waving) { wavePhase += dt * 9; armR.rotation.x = -2.5; armR.rotation.z = -0.3 + Math.sin(wavePhase) * 0.4; elbowR.rotation.x = -0.4; }
      if (calling && handsK <= 0) { const a = PHONE_POSE[calling].arm; armR.rotation.set(a[0], a[1], a[2]); elbowR.rotation.x = a[3]; if (calling === 'call') headJ.rotation.z = 0.12; else if (calling === 'read') headJ.rotation.x += 0.36; } // Hand ans Ohr, Kopf leicht geneigt
      hand.rotation.set(0, 0, 0);
      if (reloadK > 0) { // Waffe zur Brust, kippen, mit der linken Hand das Magazin wechseln, wieder anlegen
        const e = Math.sin(Math.min(1, reloadK) * Math.PI);
        armR.rotation.x = -0.75 - 0.35 * e; armL.rotation.x = -0.35 - 1.0 * e; armL.rotation.z = -0.25 * e;
        elbowR.rotation.x = -0.5 * e; elbowL.rotation.x = -0.9 * e;
        hand.rotation.x = -0.9 * e;
      }
      if (aim && handsK < 0.5 && !waving && reloadK <= 0) {
        { // Langwaffe: Schaft an der rechten Schulter, linke Hand am Vorderschaft; Pistole beidhändig; Kopf bleibt nach vorn gerichtet
          const a = aimPose;
          armR.rotation.set(a.armR[0], a.armR[2], a.armR[1]); elbowR.rotation.x = a.elbowR; hand.rotation.set(a.wrist[0], a.wrist[1], a.wrist[2]);
          armL.rotation.set(a.armL[0], a.armL[2], a.armL[1]); elbowL.rotation.x = a.elbowL;
          spine.rotation.y = a.spine; headJ.rotation.y = -a.spine;
        }
        if (kickK > 0) { // Rückstoß: beide Arme hoch, Oberkörper nach hinten
          armR.rotation.x -= 0.2 * kickK; armL.rotation.x -= 0.2 * kickK; spine.rotation.x -= 0.07 * kickK; headJ.rotation.x += 0.05 * kickK;
        }
      }
      kickK = kickK > 0.02 ? kickK * Math.exp(-dt * 13) : 0;
      swimK += ((swimOn ? 1 : 0) - swimK) * (1 - Math.exp(-dt * 4));
      if (swimK < 0.01 && !swimOn) swimK = 0;
      if (swimK > 0 && fallK <= 0) {
        // Schwimmen: in Fahrt Kraulen (Körper waagerecht, Arme kreisen gegengleich, Beine schlagen), im Stand Wassertreten
        const moving = THREE.MathUtils.clamp(v / 1.2, 0, 1);
        swimLay += (moving - swimLay) * (1 - Math.exp(-dt * 3));
        swimPh += dt * (2.0 + 1.6 * moving);
        const lay = swimLay * swimK, up = swimK * (1 - swimLay), sk = swimK;
        const mix = (a: number, b: number, t: number) => a * (1 - t) + b * t;
        const TAU = Math.PI * 2;
        // Kraularm im Körperrahmen: Zug unter dem Körper von über dem Kopf (-π) zur Hüfte (0), Rückholung über den Rücken (0..π)
        const crawl = (ph: number) => (((ph % TAU) + TAU) % TAU) - Math.PI;
        const aL = crawl(swimPh), aR = crawl(swimPh + Math.PI);
        const tread = Math.sin(swimPh * 1.3);
        armL.rotation.x = mix(mix(armL.rotation.x, -0.55, sk), aL, swimLay);
        armR.rotation.x = mix(mix(armR.rotation.x, -0.55, sk), aR, swimLay);
        armL.rotation.z = mix(mix(armL.rotation.z, -0.75 - 0.3 * tread, sk), -0.12, swimLay);
        armR.rotation.z = mix(mix(armR.rotation.z, 0.75 + 0.3 * tread, sk), 0.12, swimLay);
        armL.rotation.y = 0; armR.rotation.y = 0;
        elbowL.rotation.x = mix(mix(elbowL.rotation.x, -0.9, sk), -0.15 - 1.1 * Math.max(0, Math.sin(aL)), swimLay);
        elbowR.rotation.x = mix(mix(elbowR.rotation.x, -0.9, sk), -0.15 - 1.1 * Math.max(0, Math.sin(aR)), swimLay);
        // Beine: im Stand langsames Treten, beim Kraulen schneller Wechselschlag mit fast gestreckten Knien
        const kick = Math.sin(swimPh * 3);
        legL.rotation.x = mix(mix(legL.rotation.x, -0.35 * Math.max(0, tread), sk), 0.22 * kick, swimLay);
        legR.rotation.x = mix(mix(legR.rotation.x, -0.35 * Math.max(0, -tread), sk), -0.22 * kick, swimLay);
        kneeL.rotation.x = mix(mix(kneeL.rotation.x, 0.25 + 0.5 * Math.max(0, tread), sk), 0.12 + 0.1 * Math.max(0, kick), swimLay);
        kneeR.rotation.x = mix(mix(kneeR.rotation.x, 0.25 + 0.5 * Math.max(0, -tread), sk), 0.12 + 0.1 * Math.max(0, -kick), swimLay);
        // Rumpf: rollt beim Kraulen um die Längsachse mit, Kopf nach vorn gehoben, Atemzug zur Seite
        spine.rotation.set(mix(spine.rotation.x, 0, sk), 0.28 * Math.sin(swimPh) * lay, 0);
        headJ.rotation.x = mix(headJ.rotation.x, -0.95, lay);
        headJ.rotation.y = mix(headJ.rotation.y, 0.55 * Math.max(0, Math.sin(swimPh)), lay);
        inner.rotation.set(1.42 * lay, 0, 0);
        // Höhe: Wasser steht 0,7 m über den Füßen; stehend bis zur Brust einsinken, liegend Rücken an der Oberfläche
        inner.position.y = (-0.5 * up + 0.66 * lay) * s;
        inner.position.z = -0.8 * lay * s; // liegender Körper mittig über dem Standpunkt
        wasSwim = true;
      } else if (wasSwim) { inner.rotation.x = 0; inner.position.y = 0; inner.position.z = 0; swimLay = 0; wasSwim = false; }
      if (fallK > 0) { // Zusammenbruch: Knie geben nach, dann flach liegen mit ausgestreckten Armen und leicht gespreizten Beinen
        const { buckle, tip } = fallPhases();
        legL.rotation.x = -0.6 * buckle + 0.06 * tip; legR.rotation.x = -0.5 * buckle + 0.02 * tip;
        kneeL.rotation.x = 1.2 * buckle + 0.08 * tip; kneeR.rotation.x = 1.0 * buckle + 0.12 * tip;
        legL.rotation.z = -0.14 * tip; legR.rotation.z = 0.1 * tip;
        armL.rotation.x = -0.4 * buckle - 0.35 * tip; armR.rotation.x = -0.4 * buckle - 0.15 * tip;
        armL.rotation.z = 0.25 * buckle + 0.95 * tip; armR.rotation.z = -0.25 * buckle - 0.75 * tip;
        elbowL.rotation.x = -0.5 * buckle - 0.25 * tip; elbowR.rotation.x = -0.4 * buckle - 0.45 * tip;
        headJ.rotation.x = 0.2 * buckle - 0.15 * tip; headJ.rotation.y = 0.45 * tip;
        spine.rotation.set(0.15 * buckle, 0, 0); inner.rotation.y = 0; inner.rotation.z = 0;
        if (restK > 0) {
          const a = 1 - restK;
          armL.rotation.x *= a; armR.rotation.x *= a; elbowL.rotation.x = elbowL.rotation.x * a - 0.12 * restK; elbowR.rotation.x = elbowR.rotation.x * a - 0.12 * restK;
          armL.rotation.z = armL.rotation.z * a - 0.03 * restK; armR.rotation.z = armR.rotation.z * a + 0.03 * restK;
          legL.rotation.z = legL.rotation.z * a - 0.03 * restK; legR.rotation.z = legR.rotation.z * a + 0.03 * restK;
          headJ.rotation.x = headJ.rotation.x * a + 0.12 * restK; headJ.rotation.y *= a;
        }
        applyFallBody();
      } else { legL.rotation.z = 0; legR.rotation.z = 0; }
      // Hände: rechts folgt die Hand dem gehaltenen Gegenstand und schließt die Finger darum, links greift sie den Vorderschaft
      const holding = hand.children.length > 0 && !mobile, twoHand = aim && !!aimPose && handsK < 0.5 && !waving && reloadK <= 0 && fallK <= 0;
      handR.quaternion.copy(hand.quaternion);
      handR.position.set(holding ? 0.018 : 0, holding ? 0.018 : 0.04, -0.02).applyQuaternion(hand.quaternion).add(hand.position);
      fingersR.rotation.z = calling && handsK <= 0 ? PHONE_POSE[calling].fingers : holding || brollyK > 0 ? -1.25 : -0.9 * gripK;
      if (twoHand) {
        for (const j of [spine, armL, elbowL]) j.quaternion.setFromEuler(j.rotation, false); // die Gelenke rechnen sonst erst mit der Matrix um (`joint`)
        gq.copy(spine.quaternion).multiply(armL.quaternion).multiply(elbowL.quaternion).invert();
        handL.quaternion.copy(gq.multiply(FOREND_GRIP)); fingersL.rotation.z = 1.35;
      } else { handL.quaternion.identity(); fingersL.rotation.z = look.bag === 3 ? 1.3 : 0.9 * gripK; }
      // Füße: flach auf dem Boden (gegen Bein und Knie), beim Abdruck hebt die Ferse, beim Knien liegt der Spann am Boden
      for (const [leg, knee, ft] of [[legL, kneeL, footL], [legR, kneeR, footR]] as const) {
        const sum = leg.rotation.x + knee.rotation.x;
        const lift = THREE.MathUtils.smoothstep(leg.rotation.x, 0.12, 0.55) * (1 - kneelK);
        let f = THREE.MathUtils.clamp(-sum + 0.55 * lift, -1.1, 1.3);
        f = f * (1 - fallK) + 0.55 * fallK; // liegend: Füße entspannt gestreckt
        ft.rotation.x = f + 2.85 * kneelK;
      }
    },
    handsUp(k: number) { handsK = Math.max(0, Math.min(1, k)); },
    wave(on: boolean) { waving = on; },
    swim(on: boolean, instant = false) {
      swimOn = on;
      if (instant && !on && wasSwim) { swimK = 0; swimLay = 0; wasSwim = false; inner.rotation.x = 0; inner.position.set(0, 0, 0); }
    },
    phone(on: boolean, film: boolean | 'read' = false) {
      calling = !on ? null : film === 'read' ? film : film ? 'film' : 'call';
      if (calling && !mobile && !hand.children.length) hand.add(mobile = handset());
      if (!calling && mobile) { hand.remove(mobile); mobile = null; }
      if (calling && mobile) { const p = PHONE_POSE[calling]; mobile.position.set(p.at[0], p.at[1], p.at[2]); mobile.rotation.set(p.rot[0], p.rot[1], p.rot[2]); }
    },
    umbrella(k: number) { brollyK = Math.max(0, Math.min(1, k)); },
    grip(k: number, mode = 0) { gripK = Math.max(0, Math.min(1, k)); gripMode = Math.max(-1, Math.min(1, mode)); },
    aid(k: number, press = -1) { aidK = Math.max(0, Math.min(1, k)); aidPress = Math.min(1, press); },
    rest(k: number) { restK = Math.max(0, Math.min(1, k)); },
    reload(progress: number) { reloadK = Math.max(0, Math.min(1, progress)); },
    headless(on: boolean) { headJ.scale.setScalar(on ? 0.001 : 1); },
    crouch(k: number) { crouchK = Math.max(0, Math.min(1, k)); },
    sit(k: number, boden = false) { sitK = Math.max(0, Math.min(1, k)); amBoden = boden; },
    kneel(k: number) { kneelSet = Math.max(0, Math.min(1, k)); },
    setAim(on: boolean, pose?: AimPose | null) { aim = on; aimPose = pose ?? PISTOL_POSE; },
    kick(k: number) { kickK = Math.min(1, Math.max(kickK, k)); },
    setFar,
    hold(obj: THREE.Object3D | null) {
      hand.clear(); mobile = null;
      if (obj) hand.add(obj);
    },
    punch(t: number, variant: 0 | 1 | 2 = 0) {
      if (t <= 0 || t >= 1) return;
      const k = Math.sin(t * Math.PI); // Schlag nach vorn; animate() setzt die Glieder im nächsten Bild zurück
      if (variant === 0) { armR.rotation.x = -k * 1.5; elbowR.rotation.x = -(1 - k) * 1.2; }
      else if (variant === 1) { armL.rotation.x = -k * 1.5; elbowL.rotation.x = -(1 - k) * 1.2; }
      else { legR.rotation.x = -k * 1.35; kneeR.rotation.x = (1 - k) * 1.2; }
    },
    fall(t: number) {
      fallK = Math.max(0, Math.min(1, t));
      applyFallBody(); // Körper sofort; die Gliederhaltung setzt animate()
      if (fallK === 0) { inner.rotation.x = 0; inner.position.y = 0; }
    },
  };
}
