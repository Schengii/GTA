import * as THREE from 'three';
import { ownGeometry } from '../render/autoDispose';
import { BODY, bodyMat, buildBodyGeometry, type BodyLook, type LegStyle, type TopStyle } from './humanBody';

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
  /** Auf beide Knie gehen (0..1): Oberschenkel senkrecht, Schienbeine nach hinten am Boden (Festnahme). */
  kneel(k: number): void;
  /** Beide Arme nach oben (Hände hoch): 0 = unten, 1 = ganz oben. Wirkt bei animate(). */
  handsUp(k: number): void;
  /** Nachladen: Fortschritt 0..1 (0 = aus). Waffe wird vor die Brust genommen, gekippt, Magazin gewechselt. Wirkt bei animate(). */
  reload(progress: number): void;
  /** Rechten Arm hochhalten und winken. Wirkt bei animate(). */
  wave(on: boolean): void;
  /** Rechte Hand ans Ohr (telefonieren). Wirkt bei animate(). */
  phone(on: boolean): void;
  /** Waffenarm waagerecht nach vorn halten (Zielen). */
  setAim(on: boolean): void;
  /** Gegenstand in die rechte Hand nehmen (lange Achse entlang -y, Spitze zeigt beim Zielen nach vorn); null = leer. */
  hold(obj: THREE.Object3D | null): void;
  /** Ferne Darstellung: ein verschmolzenes Mesh statt sechs Körperteile (ein Zeichenaufruf). Animation läuft unsichtbar weiter, gehaltene Gegenstände bleiben sichtbar. */
  setFar(far: boolean): void;
}

/** Frisur: 0 kahl, 1 kurz, 2 lang, 3 Mütze. */
export type HairStyle = 0 | 1 | 2 | 3;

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
}

const SHIRTS = [0xd9531e, 0x2f6fb5, 0x3c8d4f, 0xe2b93b, 0x8a4fb0, 0xcfcfcf, 0x222222, 0xc9302c, 0x1f9aa8, 0xe58aa8];
const PANTS = [0x223355, 0x333333, 0x5a4632, 0x4a5a6a, 0x7a7a6a, 0x2c3e2c];
const SKINS = [0xf0c8a0, 0xd9a577, 0xa8714a, 0x7a4e2f];
const HAIRS = [0x1a1410, 0x3b2616, 0x6b4423, 0xb98a3e, 0xc9c0b0, 0x8a2c1a, 0x222222];
const SHOES = [0x1a1a1a, 0x3a2a1a, 0xdddddd, 0x2a3a6a, 0xa02820];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export function randomLook(): HumanOpts {
  const hairStyle = pick<HairStyle>([0, 1, 1, 1, 2, 2, 3]);
  return {
    shirt: pick(SHIRTS), pants: pick(PANTS), skin: pick(SKINS), scale: 0.95 + Math.random() * 0.15,
    hair: hairStyle === 3 ? pick(SHIRTS) : pick(HAIRS), hairStyle, shoes: pick(SHOES),
    shortSleeves: Math.random() < 0.45, shorts: Math.random() < 0.15,
    ...randomClothes(),
  };
}

/** Zufälliges Oberteil mit passender Zweitfarbe und Hosenart für Passanten. */
export function randomClothes(): Pick<HumanOpts, 'top' | 'accent' | 'legs'> {
  const top = pick<TopStyle>([0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5]);
  const accent = top === 3 ? pick(SHIRTS) : top === 5 ? pick([0x1a1a1a, 0xf2f2f2, 0x7a1a1a, 0x1a2a5a]) : pick([0xf2f2f2, 0xe8e2d0, 0x1a1a1a]);
  return { top, accent, legs: Math.random() < 0.6 ? 0 : 1 };
}

export function createHuman(opts: HumanOpts): Human {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);
  const s = opts.scale ?? 1;
  inner.scale.setScalar(s);
  const B = BODY;

  // Gerüst: Gelenkgruppen (von animate gedreht), je mit einem Knochen für die Hautverformung
  const bones: THREE.Bone[] = [];
  const bone = (parent: THREE.Object3D) => { const b = new THREE.Bone(); parent.add(b); bones.push(b); return b; };
  const joint = (parent: THREE.Object3D, x: number, y: number) => { const g = new THREE.Group(); g.position.set(x, y, 0); parent.add(g); return g; };
  bone(inner); // Rumpf
  const legL = joint(inner, -B.hipX, B.hipY), legR = joint(inner, B.hipX, B.hipY);
  const armL = joint(inner, -B.shoulderX, B.shoulderY), armR = joint(inner, B.shoulderX, B.shoulderY);
  const headJ = joint(inner, 0, B.neckY);
  const kneeL = joint(legL, 0, -B.thigh), kneeR = joint(legR, 0, -B.thigh);
  const elbowL = joint(armL, 0, -B.upperArm), elbowR = joint(armR, 0, -B.upperArm);
  // Reihenfolge wie BONE: root, head, legL, kneeL, legR, kneeR, armL, elbowL, armR, elbowR
  bone(headJ); bone(legL); bone(kneeL); bone(legR); bone(kneeR); bone(armL); bone(elbowL); bone(armR); bone(elbowR);

  const look: BodyLook = {
    shirt: opts.shirt, pants: opts.pants, skin: opts.skin, hair: opts.hair ?? 0x2a1c12, hairStyle: opts.hairStyle ?? 1,
    shoes: opts.shoes ?? 0x1a1a1a, shortSleeves: !!opts.shortSleeves, shorts: !!opts.shorts,
    top: opts.shortSleeves && opts.top === 3 ? 0 : opts.top ?? 0, accent: opts.accent ?? 0xf2f2f2, legs: opts.legs ?? 1,
  };
  const body = ownGeometry(new THREE.SkinnedMesh(buildBodyGeometry(look), bodyMat));
  body.castShadow = true;
  inner.add(body);
  group.updateMatrixWorld(true);
  body.bind(new THREE.Skeleton(bones));

  const hand = new THREE.Group();
  hand.position.set(0, -B.foreArm - 0.04, 0.02);
  elbowR.add(hand);
  let fallK = 0, kneelK = 0;
  const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
  /** Zusammenbruch: erst knicken die Knie ein (buckle), dann kippt der Körper nach hinten (tip) und liegt flach. */
  const fallPhases = () => ({ buckle: smooth(fallK / 0.35) * (1 - smooth((fallK - 0.3) / 0.6)), tip: smooth((fallK - 0.25) / 0.75) });
  const applyFallBody = () => {
    const { buckle, tip } = fallPhases();
    inner.rotation.x = -tip * (Math.PI / 2);
    inner.position.y = (-0.28 * buckle + 0.13 * tip) * s; // Hüfte sinkt, liegend Rücken auf dem Boden
  };
  let aim = false, crouchK = 0, wasCrouched = false, handsK = 0, waving = false, wavePhase = 0, reloadK = 0, calling = false;
  let phase = Math.random() * Math.PI * 2, idle = Math.random() * 10;
  const legLen = B.thigh + B.shin;
  return {
    group,
    animate(speed: number, dt: number) {
      const amp = Math.min(1, speed / 3), run = THREE.MathUtils.clamp((speed - 3) / 3, 0, 1);
      phase += speed * dt * 2.4;
      idle += dt;
      const sw = Math.sin(phase) * (0.65 + 0.2 * run) * amp;
      legL.rotation.x = sw; legR.rotation.x = -sw;
      // Knie beugen sich, wenn das Bein nach hinten schwingt und beim Vorziehen; Laufen stärker
      const kb = (0.35 + 0.7 * run) * amp;
      kneeL.rotation.x = kb * Math.max(0, Math.sin(phase + 1.2)) + 0.05;
      kneeR.rotation.x = kb * Math.max(0, Math.sin(phase + 1.2 + Math.PI)) + 0.05;
      // Arme schwingen gegengleich, Ellbogen leicht angewinkelt (beim Laufen stärker), im Stand leichtes Atmen
      const breath = Math.sin(idle * 1.7) * 0.03 * (1 - amp);
      armL.rotation.x = -sw * 0.75; armR.rotation.x = sw * 0.75;
      elbowL.rotation.x = -0.18 + breath - 0.9 * run * amp - Math.max(0, -sw) * 0.3;
      elbowR.rotation.x = -0.18 + breath - 0.9 * run * amp - Math.max(0, sw) * 0.3;
      headJ.rotation.x = 0.04 * amp; headJ.rotation.y = Math.sin(idle * 0.4) * 0.12 * (1 - amp);
      if (crouchK <= 0 && inner.rotation.x === 0) inner.position.y = Math.abs(Math.cos(phase)) * 0.025 * amp * s; // Auf und Ab beim Gehen (nicht beim Fallen)
      if (crouchK > 0) { // Hocke: Oberschenkel nach vorn, Knie doppelt zurück (Schienbein senkrecht), Hüfte sinkt
        const th = 1.05 * crouchK;
        legL.rotation.x = legL.rotation.x * (1 - crouchK) - th; legR.rotation.x = legR.rotation.x * (1 - crouchK) - th * 0.92;
        kneeL.rotation.x = kneeL.rotation.x * (1 - crouchK) + 2 * th; kneeR.rotation.x = kneeR.rotation.x * (1 - crouchK) + 2 * th * 0.92;
        armL.rotation.x = armL.rotation.x * (1 - crouchK) - 0.5 * crouchK; elbowL.rotation.x -= 0.6 * crouchK;
        if (!aim) { armR.rotation.x = armR.rotation.x * (1 - crouchK) - 0.5 * crouchK; elbowR.rotation.x -= 0.6 * crouchK; }
        inner.position.y = -legLen * s * (1 - Math.cos(th));
        wasCrouched = true;
      } else if (wasCrouched) { inner.position.y = 0; wasCrouched = false; }
      if (kneelK > 0) { // Knien: Schienbein klappt nach hinten, Hüfte sinkt um die Höhe, die der Fuß sonst gewinnt
        const a = 1.62 * kneelK;
        legL.rotation.x = legL.rotation.x * (1 - kneelK) + 0.08 * kneelK; legR.rotation.x = legR.rotation.x * (1 - kneelK) + 0.08 * kneelK;
        kneeL.rotation.x = kneeL.rotation.x * (1 - kneelK) + a; kneeR.rotation.x = kneeR.rotation.x * (1 - kneelK) + a;
        inner.position.y = -B.shin * s * (1 - Math.cos(Math.min(a, Math.PI / 2)));
        wasCrouched = true;
      }
      armL.rotation.z = 0; armR.rotation.z = 0;
      if (handsK > 0) { // Hände hoch: Arme über den Kopf, leicht nach außen, Ellbogen etwas gebeugt
        armL.rotation.x = armL.rotation.x * (1 - handsK) - 2.7 * handsK; armL.rotation.z = 0.28 * handsK;
        armR.rotation.x = armR.rotation.x * (1 - handsK) - 2.7 * handsK; armR.rotation.z = -0.28 * handsK;
        elbowL.rotation.x = -0.35 * handsK; elbowR.rotation.x = -0.35 * handsK;
      }
      if (waving) { wavePhase += dt * 9; armR.rotation.x = -2.5; armR.rotation.z = -0.3 + Math.sin(wavePhase) * 0.4; elbowR.rotation.x = -0.4; }
      if (calling && handsK <= 0) { armR.rotation.x = -0.55; armR.rotation.z = -0.35; elbowR.rotation.x = -2.35; } // Hand ans Ohr
      hand.rotation.x = 0;
      if (reloadK > 0) { // Waffe zur Brust, kippen, mit der linken Hand das Magazin wechseln, wieder anlegen
        const e = Math.sin(Math.min(1, reloadK) * Math.PI);
        armR.rotation.x = -0.75 - 0.35 * e; armL.rotation.x = -0.35 - 1.0 * e; armL.rotation.z = -0.25 * e;
        elbowR.rotation.x = -0.5 * e; elbowL.rotation.x = -0.9 * e;
        hand.rotation.x = -0.9 * e;
      }
      if (aim && handsK < 0.5 && !waving && reloadK <= 0) { armR.rotation.x = -1.45; elbowR.rotation.x = 0; }
      if (fallK > 0) { // Zusammenbruch: Knie geben nach, dann flach liegen mit ausgestreckten Armen und leicht gespreizten Beinen
        const { buckle, tip } = fallPhases();
        legL.rotation.x = -0.6 * buckle + 0.06 * tip; legR.rotation.x = -0.5 * buckle + 0.02 * tip;
        kneeL.rotation.x = 1.2 * buckle + 0.08 * tip; kneeR.rotation.x = 1.0 * buckle + 0.12 * tip;
        legL.rotation.z = -0.14 * tip; legR.rotation.z = 0.1 * tip;
        armL.rotation.x = -0.4 * buckle - 0.35 * tip; armR.rotation.x = -0.4 * buckle - 0.15 * tip;
        armL.rotation.z = 0.25 * buckle + 0.95 * tip; armR.rotation.z = -0.25 * buckle - 0.75 * tip;
        elbowL.rotation.x = -0.5 * buckle - 0.25 * tip; elbowR.rotation.x = -0.4 * buckle - 0.45 * tip;
        headJ.rotation.x = 0.2 * buckle - 0.15 * tip; headJ.rotation.y = 0.45 * tip;
        applyFallBody();
      } else { legL.rotation.z = 0; legR.rotation.z = 0; }
    },
    handsUp(k: number) { handsK = Math.max(0, Math.min(1, k)); },
    wave(on: boolean) { waving = on; },
    phone(on: boolean) { calling = on; },
    reload(progress: number) { reloadK = Math.max(0, Math.min(1, progress)); },
    crouch(k: number) { crouchK = Math.max(0, Math.min(1, k)); },
    kneel(k: number) { kneelK = Math.max(0, Math.min(1, k)); },
    setAim(on: boolean) { aim = on; },
    setFar() { return; }, // ein einziges verformbares Mesh: auch in der Nähe nur ein Zeichenaufruf
    hold(obj: THREE.Object3D | null) {
      hand.clear();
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
