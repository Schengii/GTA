import * as THREE from 'three';
import { ownGeometry } from '../render/autoDispose';

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const matCache = new Map<number, THREE.MeshLambertMaterial>();
const mat = (c: number) => {
  let m = matCache.get(c);
  if (!m) { m = new THREE.MeshLambertMaterial({ color: c }); matCache.set(c, m); }
  return m;
};

const farMat = new THREE.MeshLambertMaterial({ vertexColors: true });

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
  };
}

/**
 * Körperteil-Material mit prozeduralem Detail im Objektraum der Einheitsbox
 * (Gesicht und Haare, Schuhe, Hände): kein zusätzlicher Draw Call.
 * mode 0 = Kopf, 1 = Bein, 2 = Arm. c1 = Haar/Schuh/Haut, u = Frisur bzw. Länge (0..1 Hautanteil).
 */
const detailCache = new Map<string, THREE.MeshLambertMaterial>();
function detailMat(mode: 0 | 1 | 2, base: number, c1: number, u: number, c2 = 0): THREE.MeshLambertMaterial {
  const key = `${mode}|${base}|${c1}|${u}|${c2}`;
  let m = detailCache.get(key);
  if (m) return m;
  m = new THREE.MeshLambertMaterial({ color: base });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uC1 = { value: new THREE.Color(c1) };
    shader.uniforms.uC2 = { value: new THREE.Color(c2) };
    shader.uniforms.uU = { value: u };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vLP;
varying vec3 vLN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vLP = position;
vLN = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vLP;
varying vec3 vLN;
uniform vec3 uC1;
uniform vec3 uC2;
uniform float uU;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 p = vLP; vec3 n = vLN;
          ${mode === 0 ? HEAD_GLSL : mode === 1 ? LEG_GLSL : ARM_GLSL}
        }`);
  };
  m.customProgramCacheKey = () => `human-detail-${mode}`;
  detailCache.set(key, m);
  return m;
}

const HEAD_GLSL = /* glsl */ `
  // Haare: uU = 1 kurz, 2 lang, 3 Mütze (uU = 0 kahl)
  float front = step(0.5, n.z);
  bool hair = false;
  if (uU > 0.5) {
    float limit = uU > 1.5 && uU < 2.5 ? -0.5 : 0.1;
    if (n.y > 0.5) hair = true;
    else if (front > 0.5) hair = p.y > (uU > 2.5 ? 0.18 : 0.3);
    else hair = p.y > limit;
    if (uU > 1.5 && uU < 2.5 && n.y < 0.5 && abs(n.x) > 0.5) hair = p.y > -0.3 && p.z < 0.2;
  }
  if (hair) diffuseColor.rgb = uC1;
  else if (front > 0.5) {
    float ex = abs(abs(p.x) - 0.2);
    if (ex < 0.07 && abs(p.y - 0.08) < 0.07) diffuseColor.rgb = vec3(0.08, 0.07, 0.07);
    else if (ex < 0.09 && abs(p.y - 0.2) < 0.025) diffuseColor.rgb *= 0.45;
    else if (abs(p.x) < 0.12 && abs(p.y + 0.27) < 0.03) diffuseColor.rgb = diffuseColor.rgb * 0.55 + vec3(0.18, 0.02, 0.02);
    else if (abs(p.x) < 0.04 && p.y < 0.0 && p.y > -0.12) diffuseColor.rgb *= 0.82;
  }
  if (uU > 2.5 && front > 0.5 && p.y > 0.18 && p.y < 0.3) diffuseColor.rgb *= 0.8; // Schirm
`;
const LEG_GLSL = /* glsl */ `
  if (p.y < -0.34) diffuseColor.rgb = uC1;
  else if (p.y < uU - 0.5) diffuseColor.rgb = uC2;
`;
const ARM_GLSL = /* glsl */ `
  if (p.y < -0.38 || p.y < uU - 0.5) diffuseColor.rgb = uC1;
`;

export function createHuman(opts: HumanOpts): Human {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);
  const s = opts.scale ?? 1;
  inner.scale.setScalar(s);

  const part = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, parent: THREE.Object3D) => {
    const m = new THREE.Mesh(boxGeo, mat(color));
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  part(0.55, 0.65, 0.3, opts.shirt, 0, 0.95, 0, inner);
  const head = part(0.32, 0.32, 0.32, opts.skin, 0, 1.43, 0, inner);
  head.material = detailMat(0, opts.skin, opts.hair ?? 0x2a1c12, opts.hairStyle ?? 1);
  head.castShadow = false;

  const mkLimb = (x: number, y: number, w: number, h: number, d: number, color: number, mat?: THREE.MeshLambertMaterial) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const mesh = part(w, h, d, color, 0, -h / 2, 0, pivot);
    if (mat) { mesh.material = mat; mesh.castShadow = false; }
    inner.add(pivot);
    return pivot;
  };
  const legMat = detailMat(1, opts.pants, opts.shoes ?? 0x1a1a1a, opts.shorts ? 0.5 : 0, opts.skin);
  const armMat = detailMat(2, opts.shirt, opts.skin, opts.shortSleeves ? 0.5 : 0);
  // Geometrie in Einheitsbox: Hautanteil (u) liegt unten, y von -0.5 bis -0.5+u
  const legL = mkLimb(-0.14, 0.62, 0.22, 0.62, 0.25, opts.pants, legMat);
  const legR = mkLimb(0.14, 0.62, 0.22, 0.62, 0.25, opts.pants, legMat);
  const armL = mkLimb(-0.38, 1.25, 0.14, 0.58, 0.16, opts.shirt, armMat);
  const armR = mkLimb(0.38, 1.25, 0.14, 0.58, 0.16, opts.shirt, armMat);

  const bodyParts: THREE.Mesh[] = [];
  inner.traverse((o) => { if ((o as THREE.Mesh).isMesh) bodyParts.push(o as THREE.Mesh); });
  let farMesh: THREE.Mesh | null = null;
  let isFar = false;
  /** Ruhepose aller Körperteile in eine Geometrie mit Vertexfarben backen (Kopf: Haut, oben Haarfarbe). */
  const buildFar = () => {
    const colors = [opts.shirt, opts.skin, opts.pants, opts.pants, opts.shirt, opts.shirt];
    const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
    const c = new THREE.Color();
    inner.updateMatrixWorld(true);
    const invInner = inner.matrixWorld.clone().invert();
    const nm = new THREE.Matrix3();
    bodyParts.forEach((m, k) => {
      const mat4 = invInner.clone().multiply(m.matrixWorld);
      nm.getNormalMatrix(mat4);
      const g = boxGeo, p = g.getAttribute('position'), n = g.getAttribute('normal'), base = pos.length / 3;
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(mat4); pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
        const hairTop = k === 1 && (opts.hairStyle ?? 1) > 0 && p.getY(i) > 0.1;
        c.set(hairTop ? (opts.hair ?? 0x2a1c12) : colors[k] ?? opts.shirt);
        col.push(c.r, c.g, c.b);
      }
      for (let i = 0; i < g.index!.count; i++) idx.push(base + g.index!.getX(i));
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    const mesh = ownGeometry(new THREE.Mesh(geo, farMat));
    mesh.castShadow = true;
    inner.add(mesh);
    return mesh;
  };

  const hand = new THREE.Group();
  hand.position.set(0, -0.58, 0.02);
  armR.add(hand);
  let aim = false, crouchK = 0, wasCrouched = false, handsK = 0, waving = false, wavePhase = 0, reloadK = 0, calling = false;
  let phase = Math.random() * Math.PI * 2;
  return {
    group,
    animate(speed: number, dt: number) {
      const amp = Math.min(1, speed / 3);
      phase += speed * dt * 2.4;
      const sw = Math.sin(phase) * 0.8 * amp;
      legL.rotation.x = sw; legR.rotation.x = -sw;
      armL.rotation.x = -sw * 0.8; armR.rotation.x = sw * 0.8;
      if (crouchK > 0) { // Hocke: Oberschenkel nach vorn, Hüfte sinkt um die Beinverkürzung
        const th = 1.05 * crouchK;
        legL.rotation.x = legL.rotation.x * (1 - crouchK) - th; legR.rotation.x = legR.rotation.x * (1 - crouchK) - th * 0.92;
        armL.rotation.x = armL.rotation.x * (1 - crouchK) - 0.5 * crouchK;
        if (!aim) armR.rotation.x = armR.rotation.x * (1 - crouchK) - 0.5 * crouchK;
        inner.position.y = -0.62 * s * (1 - Math.cos(th));
        wasCrouched = true;
      } else if (wasCrouched) { inner.position.y = 0; wasCrouched = false; }
      armL.rotation.z = 0; armR.rotation.z = 0;
      if (handsK > 0) { // Hände hoch: Arme über den Kopf, leicht nach außen
        armL.rotation.x = armL.rotation.x * (1 - handsK) - 2.7 * handsK; armL.rotation.z = 0.28 * handsK;
        armR.rotation.x = armR.rotation.x * (1 - handsK) - 2.7 * handsK; armR.rotation.z = -0.28 * handsK;
      }
      if (waving) { wavePhase += dt * 9; armR.rotation.x = -2.5; armR.rotation.z = -0.3 + Math.sin(wavePhase) * 0.4; }
      if (calling && handsK <= 0) { armR.rotation.x = -2.5; armR.rotation.z = -0.5; } // Hand ans Ohr (rechter Arm liegt bei +x: negatives z führt zum Kopf)
      hand.rotation.x = 0;
      if (reloadK > 0) { // Waffe zur Brust, kippen, mit der linken Hand das Magazin wechseln, wieder anlegen
        const e = Math.sin(Math.min(1, reloadK) * Math.PI);
        armR.rotation.x = -0.75 - 0.35 * e; armL.rotation.x = -0.35 - 1.0 * e; armL.rotation.z = -0.25 * e;
        hand.rotation.x = -0.9 * e;
      }
      if (aim && handsK < 0.5 && !waving && reloadK <= 0) armR.rotation.x = -1.45;
    },
    handsUp(k: number) { handsK = Math.max(0, Math.min(1, k)); },
    wave(on: boolean) { waving = on; },
    phone(on: boolean) { calling = on; },
    reload(progress: number) { reloadK = Math.max(0, Math.min(1, progress)); },
    crouch(k: number) { crouchK = Math.max(0, Math.min(1, k)); },
    setAim(on: boolean) { aim = on; },
    setFar(far: boolean) {
      if (far === isFar) return;
      isFar = far;
      if (far && !farMesh) farMesh = buildFar();
      for (const m of bodyParts) m.visible = !far;
      if (farMesh) farMesh.visible = far;
    },
    hold(obj: THREE.Object3D | null) {
      hand.clear();
      if (obj) hand.add(obj);
    },
    punch(t: number, variant: 0 | 1 | 2 = 0) {
      if (t <= 0 || t >= 1) return;
      const k = Math.sin(t * Math.PI); // Schlag nach vorn; animate() setzt die Glieder im nächsten Bild zurück
      if (variant === 0) armR.rotation.x = -k * 1.5;
      else if (variant === 1) armL.rotation.x = -k * 1.5;
      else legR.rotation.x = -k * 1.35;
    },
    fall(t: number) {
      inner.rotation.x = -t * (Math.PI / 2);
      inner.position.y = t * 0.2;
    },
  };
}
