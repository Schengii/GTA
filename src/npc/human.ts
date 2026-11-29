import * as THREE from 'three';

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const matCache = new Map<number, THREE.MeshLambertMaterial>();
const mat = (c: number) => {
  let m = matCache.get(c);
  if (!m) { m = new THREE.MeshLambertMaterial({ color: c }); matCache.set(c, m); }
  return m;
};

export interface Human {
  /** Äußere Gruppe: Position und Blickrichtung (rotation.y). */
  group: THREE.Group;
  /** Gehzyklus; speed in m/s (0 = stehen). */
  animate(speed: number, dt: number): void;
  /** 0 = stehend, 1 = liegend. */
  fall(t: number): void;
  /** Schlag: t = 0..1 (0 und 1 = Ruhestellung, 0,5 = ausgestreckt); variant 0 rechte, 1 linke Gerade, 2 Tritt. */
  punch(t: number, variant?: 0 | 1 | 2): void;
  /** Waffenarm waagerecht nach vorn halten (Zielen). */
  setAim(on: boolean): void;
  /** Gegenstand in die rechte Hand nehmen (lange Achse entlang -y, Spitze zeigt beim Zielen nach vorn); null = leer. */
  hold(obj: THREE.Object3D | null): void;
}

export interface HumanOpts { shirt: number; pants: number; skin: number; scale?: number }

const SHIRTS = [0xd9531e, 0x2f6fb5, 0x3c8d4f, 0xe2b93b, 0x8a4fb0, 0xcfcfcf, 0x222222, 0xc9302c];
const PANTS = [0x223355, 0x333333, 0x5a4632, 0x4a5a6a];
const SKINS = [0xf0c8a0, 0xd9a577, 0xa8714a, 0x7a4e2f];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export function randomLook(): HumanOpts {
  return { shirt: pick(SHIRTS), pants: pick(PANTS), skin: pick(SKINS), scale: 0.95 + Math.random() * 0.15 };
}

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
  part(0.32, 0.32, 0.32, opts.skin, 0, 1.43, 0, inner);

  const mkLimb = (x: number, y: number, w: number, h: number, d: number, color: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    part(w, h, d, color, 0, -h / 2, 0, pivot);
    inner.add(pivot);
    return pivot;
  };
  const legL = mkLimb(-0.14, 0.62, 0.22, 0.62, 0.25, opts.pants);
  const legR = mkLimb(0.14, 0.62, 0.22, 0.62, 0.25, opts.pants);
  const armL = mkLimb(-0.38, 1.25, 0.14, 0.58, 0.16, opts.shirt);
  const armR = mkLimb(0.38, 1.25, 0.14, 0.58, 0.16, opts.shirt);

  const hand = new THREE.Group();
  hand.position.set(0, -0.58, 0.02);
  armR.add(hand);
  let aim = false;
  let phase = Math.random() * Math.PI * 2;
  return {
    group,
    animate(speed: number, dt: number) {
      const amp = Math.min(1, speed / 3);
      phase += speed * dt * 2.4;
      const sw = Math.sin(phase) * 0.8 * amp;
      legL.rotation.x = sw; legR.rotation.x = -sw;
      armL.rotation.x = -sw * 0.8; armR.rotation.x = sw * 0.8;
      if (aim) armR.rotation.x = -1.45;
    },
    setAim(on: boolean) { aim = on; },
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
