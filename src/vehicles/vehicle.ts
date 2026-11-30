import * as THREE from 'three';
import { CHUNK_SIZE, deckNear, groundHeight } from '../world/city';
import { isCityChunk } from '../world/terrain';
import type { ChunkManager } from '../world/chunkManager';

export interface VehicleSpec {
  name: string;
  maxSpeed: number; // m/s
  accel: number;
  brake: number;
  steerMax: number; // rad
  grip: number;
  length: number;
  width: number;
  color: number;
  bodyH: number;
  cabinLen: number;
  cabinH: number;
  cabinZ: number;
  glass: boolean;
  /** Sonderkarosserie: Motorrad mit Fahrer oder Linienbus. */
  kind?: 'bike' | 'bus';
  /** Dachschild (Taxi). */
  roofSign?: boolean;
  /** Faktor auf Aufprallschaden (Motorrad > 1, Bus < 1). */
  fragile?: number;
  /** Lackfarbe darf der Verkehr nicht zufällig überschreiben (Taxi, Bus). */
  fixedColor?: boolean;
  /** Zusatzausstattung der Karosserie: Pritsche, Müllaufbau, Blaulicht usw. */
  style?: 'pickup' | 'ambulance' | 'police' | 'garbage' | 'wagon';
}

export const VEHICLE_SPECS = {
  sedan: { name: 'Limousine', maxSpeed: 38, accel: 12, brake: 24, steerMax: 0.55, grip: 6, length: 4.4, width: 1.85, color: 0x2f6fb5, bodyH: 0.55, cabinLen: 0.5, cabinH: 0.5, cabinZ: -0.05, glass: true },
  sport: { name: 'Sportwagen', maxSpeed: 55, accel: 20, brake: 30, steerMax: 0.5, grip: 7.5, length: 4.2, width: 1.9, color: 0xc9302c, bodyH: 0.45, cabinLen: 0.38, cabinH: 0.4, cabinZ: -0.08, glass: true },
  van: { name: 'Lieferwagen', maxSpeed: 28, accel: 7, brake: 18, steerMax: 0.5, grip: 5, length: 5.2, width: 2.1, color: 0xe3d9b8, bodyH: 0.6, cabinLen: 0.72, cabinH: 1.0, cabinZ: -0.12, glass: false },
  taxi: { name: 'Taxi', maxSpeed: 40, accel: 13, brake: 24, steerMax: 0.55, grip: 6, length: 4.4, width: 1.85, color: 0xf2c200, bodyH: 0.55, cabinLen: 0.5, cabinH: 0.5, cabinZ: -0.05, glass: true, roofSign: true, fixedColor: true },
  hatch: { name: 'Kleinwagen', maxSpeed: 33, accel: 10, brake: 22, steerMax: 0.6, grip: 6, length: 3.6, width: 1.7, color: 0x3c8d4f, bodyH: 0.55, cabinLen: 0.62, cabinH: 0.52, cabinZ: -0.1, glass: true },
  wagon: { name: 'Kombi', maxSpeed: 36, accel: 11, brake: 23, steerMax: 0.55, grip: 6, length: 4.8, width: 1.85, color: 0x8a6a3c, bodyH: 0.55, cabinLen: 0.72, cabinH: 0.5, cabinZ: -0.12, glass: true, style: 'wagon' },
  suv: { name: 'Geländewagen', maxSpeed: 35, accel: 11, brake: 22, steerMax: 0.5, grip: 5.5, length: 4.6, width: 2.0, color: 0x39424a, bodyH: 0.75, cabinLen: 0.62, cabinH: 0.55, cabinZ: -0.12, glass: true, fragile: 0.85 },
  pickup: { name: 'Pickup', maxSpeed: 34, accel: 11, brake: 21, steerMax: 0.5, grip: 5.5, length: 5.2, width: 2.0, color: 0xb5651d, bodyH: 0.7, cabinLen: 0.34, cabinH: 0.5, cabinZ: 0.14, glass: true, style: 'pickup', fragile: 0.9 },
  ambulance: { name: 'Krankenwagen', maxSpeed: 36, accel: 11, brake: 22, steerMax: 0.5, grip: 5, length: 5.4, width: 2.1, color: 0xf2f2f2, bodyH: 0.7, cabinLen: 0.7, cabinH: 0.95, cabinZ: -0.1, glass: false, style: 'ambulance', fixedColor: true, fragile: 0.8 },
  garbage: { name: 'Müllwagen', maxSpeed: 22, accel: 5.5, brake: 17, steerMax: 0.45, grip: 4.8, length: 7.2, width: 2.4, color: 0x3c8d4f, bodyH: 1.3, cabinLen: 0.28, cabinH: 0.7, cabinZ: 0.36, glass: true, style: 'garbage', fixedColor: true, fragile: 0.6 },
  scooter: { name: 'Roller', maxSpeed: 27, accel: 12, brake: 18, steerMax: 0.75, grip: 8, length: 1.8, width: 0.7, color: 0xe58aa8, bodyH: 0.35, cabinLen: 0, cabinH: 0, cabinZ: 0, glass: false, kind: 'bike', fragile: 1.8 },
  bike: { name: 'Motorrad', maxSpeed: 50, accel: 24, brake: 26, steerMax: 0.7, grip: 9, length: 2.2, width: 0.8, color: 0x1f6fd0, bodyH: 0.4, cabinLen: 0, cabinH: 0, cabinZ: 0, glass: false, kind: 'bike', fragile: 1.7 },
  bus: { name: 'Linienbus', maxSpeed: 22, accel: 5, brake: 16, steerMax: 0.4, grip: 4.5, length: 10, width: 2.6, color: 0xc8312b, bodyH: 1.9, cabinLen: 0, cabinH: 0, cabinZ: 0, glass: false, kind: 'bus', fragile: 0.55, fixedColor: true },
} satisfies Record<string, VehicleSpec>;

/** Fahrbahnzustand: grip 1 = trocken, kleiner = nass (Regen). Wird von main.ts gesetzt. */
export const roadConditions = { grip: 1 };

export interface DriveInput { throttle: number; steer: number; handbrake: boolean }

const WHEEL_R = 0.35;
const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
const wheelGeo = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.26, 12).rotateZ(Math.PI / 2);
const wheelMat = new THREE.MeshLambertMaterial({ color: 0x151515 });
const glassMat = new THREE.MeshLambertMaterial({ color: 0x1d2733 });
const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3c0 });
const tailMat = new THREE.MeshBasicMaterial({ color: 0xd01818 });
const trimMat = new THREE.MeshLambertMaterial({ color: 0x23262b });
const plateMat = new THREE.MeshLambertMaterial({ color: 0xf1f1ea });
const signMat = new THREE.MeshBasicMaterial({ color: 0xfff2a8 });
const hubMat =new THREE.MeshLambertMaterial({ color: 0xb9bec4 });
const hubGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.04, 10).rotateZ(Math.PI / 2);

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, shadow = true) {
  const m = new THREE.Mesh(bodyGeo, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  return m;
}

/** Schaden an der Karosserie aus Aufprallgeschwindigkeit (m/s); kleine Rempler sind harmlos. */
export function impactDamage(impact: number) {
  return impact <= 6 ? 0 : Math.min(45, (impact - 6) * 1.7);
}

export class Vehicle {
  hp = 100;
  /** Aktuelle Lackfarbe (pro Fahrzeug, die Spezifikation bleibt unverändert). */
  paint: number;
  wrecked = false;
  /** Sekunden, die ein Wrack noch brennt (Rauch). */
  burn = 0;
  private bodyMat: THREE.MeshLambertMaterial;
  /** Polizei-Lichtbalken: Materialien des roten und blauen Lichts (zum Blinken), sonst null. */
  beacon: { red: THREE.MeshBasicMaterial; blue: THREE.MeshBasicMaterial; x: number; y: number; z: number } | null = null;
  readonly group = new THREE.Group();
  x: number; z: number; heading: number;
  vx = 0; vz = 0;
  steer = 0;
  lastImpact = 0;
  /** Wird von der Verkehrs-KI gesteuert (nicht von main.ts bewegt). */
  aiControlled = false;
  /** Darf entfernt werden, wenn weit weg und ohne Fahrer. */
  disposable = false;
  private frontPivots: THREE.Group[] = [];
  private spinners: THREE.Mesh[] = [];
  /** Motorrad: Gruppe, die sich in Kurven in die Schräglage legt. */
  private lean: THREE.Group | null = null;

  constructor(readonly spec: VehicleSpec, x: number, z: number, heading: number) {
    this.x = x; this.z = z; this.heading = heading;
    this.paint = spec.color;
    const bodyMat = this.bodyMat = new THREE.MeshLambertMaterial({ color: spec.color });
    if (spec.kind === 'bike') this.buildBike(spec, bodyMat);
    else if (spec.kind === 'bus') this.buildBus(spec, bodyMat);
    else this.buildCar(spec, bodyMat);
    this.sync();
  }

  private addWheel(parent: THREE.Object3D, x: number, y: number, z: number, scale: number, steered: boolean, thin = 1) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.scale.set(thin, scale, scale);
    wheel.castShadow = true;
    pivot.add(wheel);
    if (thin === 1) {
      const hub = new THREE.Mesh(hubGeo, hubMat);
      hub.position.x = Math.sign(x) * 0.14;
      wheel.add(hub);
    }
    parent.add(pivot);
    this.spinners.push(wheel);
    if (steered) this.frontPivots.push(pivot);
  }

  private buildBike(spec: VehicleSpec, bodyMat: THREE.MeshLambertMaterial) {
    const lean = this.lean = new THREE.Group();
    this.group.add(lean);
    const L = spec.length;
    const skin = new THREE.MeshLambertMaterial({ color: 0xe0b48c });
    const jacket = new THREE.MeshLambertMaterial({ color: 0xc23b22 });
    const helmet = new THREE.MeshLambertMaterial({ color: 0xe8e8e8 });
    lean.add(box(0.22, 0.28, L * 0.55, trimMat, 0, 0.55, 0));
    lean.add(box(0.34, 0.26, 0.6, bodyMat, 0, 0.82, 0.25)); // Tank
    lean.add(box(0.3, 0.12, 0.7, trimMat, 0, 0.82, -0.4)); // Sitz
    lean.add(box(0.3, 0.1, 0.5, bodyMat, 0, 0.7, -0.95)); // Heck
    lean.add(box(0.1, 0.4, 0.1, trimMat, 0, 0.7, L * 0.38, false)); // Gabel (statisch, Rad lenkt)
    lean.add(box(0.7, 0.07, 0.07, trimMat, 0, 1.06, L * 0.3, false)); // Lenker
    lean.add(box(0.2, 0.16, 0.08, headMat, 0, 0.92, L * 0.47, false));
    lean.add(box(0.2, 0.1, 0.05, tailMat, 0, 0.82, -L * 0.5, false));
    // Fahrer
    lean.add(box(0.42, 0.62, 0.3, jacket, 0, 1.4, -0.35));
    lean.add(box(0.28, 0.28, 0.28, helmet, 0, 1.92, -0.28));
    lean.add(box(0.26, 0.1, 0.02, glassMat, 0, 1.94, -0.13, false));
    for (const sx of [-1, 1]) {
      lean.add(box(0.14, 0.5, 0.18, jacket, sx * 0.28, 1.3, -0.1)); // Arme
      lean.add(box(0.12, 0.12, 0.3, skin, sx * 0.3, 1.1, 0.0, false));
      lean.add(box(0.17, 0.6, 0.2, new THREE.MeshLambertMaterial({ color: 0x2b3a55 }), sx * 0.19, 0.85, -0.3)); // Beine
    }
    this.addWheel(lean, 0, WHEEL_R, L * 0.38, 1, true, 0.55);
    this.addWheel(lean, 0, WHEEL_R, -L * 0.38, 1, false, 0.7);
  }

  private buildBus(spec: VehicleSpec, bodyMat: THREE.MeshLambertMaterial) {
    const { length: L, width: W, bodyH: H } = spec;
    const y0 = 0.45;
    this.group.add(box(W, H, L, bodyMat, 0, y0 + H / 2, 0));
    this.group.add(box(W * 1.01, 0.75, L * 0.86, glassMat, 0, y0 + H * 0.62, -0.1)); // Fensterband
    this.group.add(box(W * 0.9, 0.85, 0.05, glassMat, 0, y0 + H * 0.6, L / 2 + 0.01, false)); // Frontscheibe
    // Fahrgäste hinter dem Fensterband: Kopf und Schultern als dunkle Silhouetten (zufällig besetzte Sitzplätze)
    const skin = [0xd9a47c, 0xb97a56, 0xf0c8a0, 0x8a5a3a];
    const cloth = [0x2d3a4a, 0x6a2f2f, 0x3d5a3a, 0x555555, 0xcfa32a];
    for (const sx of [-1, 1]) for (let z = -L * 0.38; z <= L * 0.36; z += 1.05) {
      if (Math.random() < 0.55) continue;
      const px = sx * (W / 2 + 0.02), by = y0 + H * 0.62 - 0.12;
      this.group.add(box(0.04, 0.34, 0.5, new THREE.MeshLambertMaterial({ color: cloth[Math.floor(Math.random() * cloth.length)] }), px, by, z, false));
      this.group.add(box(0.04, 0.26, 0.26, new THREE.MeshLambertMaterial({ color: skin[Math.floor(Math.random() * skin.length)] }), px, by + 0.3, z, false));
    }
    this.group.add(box(W * 1.02, 0.12, L * 1.0, trimMat, 0, y0 + 0.25, 0, false)); // Sockel
    this.group.add(box(W * 0.9, 0.12, L * 0.96, plateMat, 0, y0 + H + 0.06, 0, false)); // Dach
    this.group.add(box(1.4, 0.3, 0.06, new THREE.MeshBasicMaterial({ color: 0xffa02e }), 0, y0 + H - 0.2, L / 2 + 0.03, false)); // Zielanzeige
    for (const sx of [-1, 1]) {
      this.group.add(box(0.3, 0.2, 0.05, headMat, sx * W * 0.36, y0 + 0.5, L / 2, false));
      this.group.add(box(0.3, 0.2, 0.05, tailMat, sx * W * 0.36, y0 + 0.5, -L / 2, false));
      this.group.add(box(0.05, 1.3, 0.9, trimMat, sx * (W / 2 + 0.01), y0 + 0.75, L * 0.3, false)); // Tür
      this.group.add(box(0.12, 0.1, 0.25, trimMat, sx * (W / 2 + 0.1), y0 + H * 0.55, L / 2 - 0.4, false)); // Spiegel
    }
    this.group.add(box(W * 1.02, 0.18, 0.14, trimMat, 0, 0.55, L / 2 + 0.02, false));
    this.group.add(box(W * 1.02, 0.18, 0.14, trimMat, 0, 0.55, -L / 2 - 0.02, false));
    for (const sx of [-1, 1]) {
      this.addWheel(this.group, sx * (W / 2 - 0.1), 0.45, L * 0.34, 1.28, true);
      this.addWheel(this.group, sx * (W / 2 - 0.1), 0.45, -L * 0.3, 1.28, false);
      this.addWheel(this.group, sx * (W / 2 - 0.1), 0.45, -L * 0.4, 1.28, false);
    }
  }

  private buildCar(spec: VehicleSpec, bodyMat: THREE.MeshLambertMaterial) {
    const { length: L, width: W } = spec;
    const bodyY = 0.35 + spec.bodyH / 2;
    this.group.add(box(W, spec.bodyH, L, bodyMat, 0, bodyY, 0));
    const cabY = 0.35 + spec.bodyH + spec.cabinH / 2;
    const cabMat = spec.glass ? glassMat : bodyMat;
    this.group.add(box(W * 0.92, spec.cabinH, L * spec.cabinLen, cabMat, 0, cabY, L * spec.cabinZ));
    if (spec.glass) {
      this.group.add(box(W * 0.94, 0.06, L * spec.cabinLen * 0.92, bodyMat, 0, cabY + spec.cabinH / 2, L * spec.cabinZ));
    }
    for (const sx of [-1, 1]) {
      this.group.add(box(0.3, 0.14, 0.05, headMat, sx * W * 0.32, bodyY + 0.05, L / 2, false));
      this.group.add(box(0.3, 0.14, 0.05, tailMat, sx * W * 0.32, bodyY + 0.05, -L / 2, false));
      if (spec.glass) { // Außenspiegel an der Windschutzscheibe
        this.group.add(box(0.14, 0.1, 0.22, bodyMat, sx * (W / 2 + 0.1), cabY - spec.cabinH / 2 + 0.08, L * spec.cabinZ + (L * spec.cabinLen) / 2 - 0.1, false));
      }
    }
    // Stoßstangen, Kühlergrill, Kennzeichen
    this.group.add(box(W * 1.02, 0.16, 0.14, trimMat, 0, 0.5, L / 2 + 0.02, false));
    this.group.add(box(W * 1.02, 0.16, 0.14, trimMat, 0, 0.5, -L / 2 - 0.02, false));
    this.group.add(box(W * 0.45, 0.14, 0.05, trimMat, 0, bodyY + 0.08, L / 2 + 0.01, false));
    this.group.add(box(0.5, 0.12, 0.03, plateMat, 0, 0.5, L / 2 + 0.1, false));
    this.group.add(box(0.5, 0.12, 0.03, plateMat, 0, 0.5, -L / 2 - 0.1, false));
    if (spec.roofSign) { // Taxi: Dachschild und schwarzer Zierstreifen
      this.group.add(box(0.7, 0.16, 0.3, signMat, 0, cabY + spec.cabinH / 2 + 0.12, L * spec.cabinZ, false));
      this.group.add(box(W * 1.01, 0.07, L * 0.9, trimMat, 0, bodyY + 0.02, 0, false));
    }
    this.buildExtras(spec, bodyMat, bodyY, cabY);
    for (const sz of [1, -1]) {
      for (const sx of [-1, 1]) this.addWheel(this.group, sx * (W / 2 - 0.05), WHEEL_R, sz * L * 0.32, 1, sz === 1);
    }
  }

  /** Aufbauten je Stil (Pritsche, Müllaufbau, Blaulicht, Streifen). */
  private buildExtras(spec: VehicleSpec, bodyMat: THREE.MeshLambertMaterial, bodyY: number, cabY: number) {
    const { length: L, width: W, bodyH: H } = spec;
    const top = 0.35 + H;
    const lightMat = (c: number) => new THREE.MeshBasicMaterial({ color: c });
    const bar = (y: number, z: number) => {
      this.group.add(box(0.5, 0.12, 0.28, lightMat(0xe02020), -0.3, y, z, false));
      this.group.add(box(0.5, 0.12, 0.28, lightMat(0x2050ff), 0.3, y, z, false));
    };
    switch (spec.style) {
      case 'pickup': { // offene Ladefläche hinter der Kabine
        const bz = -L * 0.3, bl = L * 0.36;
        this.group.add(box(W * 0.96, 0.08, bl, trimMat, 0, top + 0.02, bz));
        this.group.add(box(0.08, 0.45, bl, bodyMat, -W / 2 + 0.06, top + 0.25, bz));
        this.group.add(box(0.08, 0.45, bl, bodyMat, W / 2 - 0.06, top + 0.25, bz));
        this.group.add(box(W * 0.96, 0.45, 0.08, bodyMat, 0, top + 0.25, bz - bl / 2 + 0.04));
        break;
      }
      case 'wagon': // Dachreling
        for (const sx of [-1, 1]) this.group.add(box(0.05, 0.06, L * 0.6, trimMat, sx * W * 0.4, cabY + spec.cabinH / 2 + 0.09, -L * 0.1, false));
        break;
      case 'ambulance': {
        bar(cabY + spec.cabinH / 2 + 0.1, L * 0.2);
        const red = lightMat(0xd01818);
        this.group.add(box(W * 1.01, 0.12, L * 0.8, red, 0, bodyY + 0.1, -0.1, false)); // Streifen
        this.group.add(box(0.05, 0.5, 0.14, red, W / 2 + 0.01, cabY + 0.1, -L * 0.18, false)); // Kreuz
        this.group.add(box(0.05, 0.14, 0.5, red, W / 2 + 0.01, cabY + 0.1, -L * 0.18, false));
        this.group.add(box(0.05, 0.5, 0.14, red, -W / 2 - 0.01, cabY + 0.1, -L * 0.18, false));
        this.group.add(box(0.05, 0.14, 0.5, red, -W / 2 - 0.01, cabY + 0.1, -L * 0.18, false));
        this.group.add(box(W * 0.9, 0.3, 0.05, glassMat, 0, cabY + 0.15, L * 0.3 + 0.03, false)); // Frontscheibe
        break;
      }
      case 'police': {
        const by = cabY + spec.cabinH / 2 + 0.12, bz = L * spec.cabinZ;
        const red = new THREE.MeshBasicMaterial({ color: 0x400000 }), blue = new THREE.MeshBasicMaterial({ color: 0x000a40 });
        this.group.add(box(0.7, 0.16, 0.32, red, -0.38, by, bz, false));
        this.group.add(box(0.7, 0.16, 0.32, blue, 0.38, by, bz, false));
        this.group.add(box(1.6, 0.06, 0.4, new THREE.MeshLambertMaterial({ color: 0x15171a }), 0, by - 0.1, bz, false));
        this.beacon = { red, blue, x: 0, y: by + 0.1, z: bz };
        const white = new THREE.MeshLambertMaterial({ color: 0xf0f0f0 });
        for (const sx of [-1, 1]) this.group.add(box(0.04, 0.2, L * 0.34, white, sx * (W / 2 + 0.01), bodyY + 0.02, -0.1, false)); // Türstreifen
        break;
      }
      case 'garbage': { // Pressaufbau hinter dem Führerhaus
        const bl = L * 0.64, bz = -L * 0.18;
        this.group.add(box(W * 0.98, 1.5, bl, bodyMat, 0, top + 0.75, bz));
        this.group.add(box(W * 1.0, 0.1, bl * 0.97, trimMat, 0, top + 1.52, bz, false));
        this.group.add(box(W * 0.8, 0.5, 0.2, trimMat, 0, top + 0.3, -L / 2 - 0.05, false));
        this.group.add(box(0.5, 0.12, 0.28, lightMat(0xffa02e), 0, cabY + spec.cabinH / 2 + 0.1, L * spec.cabinZ, false));
        break;
      }
    }
  }

  get forwardSpeed() { return this.vx * Math.sin(this.heading) + this.vz * Math.cos(this.heading); }
  get speed() { return Math.hypot(this.vx, this.vz); }

  /** Schaden anrichten; gibt true zurück, wenn das Fahrzeug dadurch zum Wrack wurde. */
  damage(amount: number): boolean {
    if (this.wrecked || amount <= 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp > 0) {
      // Karosserie dunkelt mit dem Schaden nach
      this.bodyMat.color.setHex(this.paint).multiplyScalar(0.45 + 0.55 * (this.hp / 100));
      return false;
    }
    this.wrecked = true;
    this.burn = 10;
    this.bodyMat.color.setHex(0x1a1a1a);
    return true;
  }

  /** Karosserie instand setzen (Werkstatt); Wracks sind nicht mehr zu retten. */
  repair(): boolean {
    if (this.wrecked) return false;
    this.hp = 100;
    this.bodyMat.color.setHex(this.paint);
    return true;
  }

  /** Neue Lackfarbe (Werkstatt). */
  recolor(color: number) {
    this.paint = color;
    this.bodyMat.color.setHex(color).multiplyScalar(0.45 + 0.55 * (this.hp / 100));
  }

  update(dt: number, input: DriveInput, world: ChunkManager | null) {
    if (this.wrecked) input = { throttle: 0, steer: 0, handbrake: true };
    const { spec } = this;
    const brakePower = spec.brake * (0.55 + 0.45 * roadConditions.grip);
    const sinH = Math.sin(this.heading), cosH = Math.cos(this.heading);
    let fs = this.vx * sinH + this.vz * cosH;
    let ls = this.vx * -cosH + this.vz * sinH;

    const t = input.throttle;
    if (t > 0) {
      if (fs < -0.5) fs += brakePower * dt;
      else fs += spec.accel * t * dt * (1 - Math.max(0, fs) / spec.maxSpeed);
    } else if (t < 0) {
      if (fs > 0.5) fs -= brakePower * dt;
      else fs += spec.accel * t * dt * (1 - Math.max(0, -fs) / (spec.maxSpeed * 0.35));
    } else {
      const drag = (1.5 + 0.02 * fs * fs) * dt;
      fs -= Math.sign(fs) * Math.min(Math.abs(fs), drag);
    }
    // Nasse Straße: weniger Seitenhalt (Rutschen) und längerer Bremsweg
    let grip = spec.grip * roadConditions.grip;
    if (input.handbrake) {
      fs -= Math.sign(fs) * Math.min(Math.abs(fs), brakePower * 0.5 * dt);
      grip *= 0.15;
    }
    ls *= Math.exp(-grip * dt);

    const target = input.steer;
    this.steer += (target - this.steer) * Math.min(1, dt * 8);
    const steerAngle = this.steer * spec.steerMax / (1 + Math.abs(fs) / 14);
    const wheelbase = spec.length * 0.6;
    this.heading += (fs * Math.tan(steerAngle) / wheelbase) * (input.handbrake ? 1.6 : 1) * dt;

    const s2 = Math.sin(this.heading), c2 = Math.cos(this.heading);
    this.vx = s2 * fs + -c2 * ls;
    this.vz = c2 * fs + s2 * ls;
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    this.lastImpact = 0;
    if (world) this.collideWorld(world);
    this.sync(dt);
  }

  private collideWorld(world: ChunkManager) {
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    const r = this.spec.width * 0.55;
    for (const off of [this.spec.length * 0.3, 0, -this.spec.length * 0.3]) {
      const push = world.pushOutCircle(this.x + s * off, this.z + c * off, r, this.group.position.y);
      if (!push) continue;
      this.x += push.x;
      this.z += push.z;
      const len = Math.hypot(push.x, push.z) || 1;
      const nx = push.x / len, nz = push.z / len;
      const vn = this.vx * nx + this.vz * nz;
      if (vn < 0) {
        this.vx -= 1.25 * vn * nx;
        this.vz -= 1.25 * vn * nz;
        this.vx *= 0.92; this.vz *= 0.92;
        this.lastImpact = Math.max(this.lastImpact, -vn);
      }
    }
  }

  /** Mesh an Zustand anpassen. */
  sync(dt = 0) {
    const k = dt ? Math.min(1, dt * 15) : 1;
    const cy = this.group.position.y;
    let gy = groundHeight(this.x, this.z, cy), pitch = 0, roll = 0;
    if (!isCityChunk(Math.floor(this.x / CHUNK_SIZE), Math.floor(this.z / CHUNK_SIZE)) || deckNear(this.x, this.z)) {
      // Gelände: Neigung aus den Höhen unter Front/Heck und beiden Seiten
      const s = Math.sin(this.heading), c = Math.cos(this.heading), L = this.spec.length / 2, Wd = this.spec.width / 2;
      const hf = groundHeight(this.x + s * L, this.z + c * L, cy), hb = groundHeight(this.x - s * L, this.z - c * L, cy);
      const hr = groundHeight(this.x + c * Wd, this.z - s * Wd, cy), hl = groundHeight(this.x - c * Wd, this.z + s * Wd, cy);
      gy = (hf + hb + hr + hl) / 4;
      pitch = -Math.atan2(hf - hb, this.spec.length);
      roll = Math.atan2(hr - hl, this.spec.width);
    }
    this.group.rotation.order = 'YXZ';
    this.group.position.set(this.x, THREE.MathUtils.lerp(this.group.position.y, gy, k), this.z);
    this.group.rotation.y = this.heading;
    this.group.rotation.x += (pitch - this.group.rotation.x) * k;
    this.group.rotation.z += (roll - this.group.rotation.z) * k;
    const steerVis = this.steer * this.spec.steerMax;
    for (const p of this.frontPivots) p.rotation.y = steerVis;
    if (this.lean) { // Schräglage in Kurven, nur bei Fahrt
      const target = -this.steer * Math.min(1, this.speed / 12) * 0.45;
      this.lean.rotation.z += (target - this.lean.rotation.z) * (dt ? Math.min(1, dt * 8) : 1);
    }
    const spin = (this.forwardSpeed * dt) / WHEEL_R;
    for (const w of this.spinners) w.rotation.x += spin;
  }
}

/** Zwei Fahrzeuge gegeneinander (je zwei Kreise) auseinanderschieben und Impuls austauschen. */
export function collideVehicles(a: Vehicle, b: Vehicle) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > (a.spec.length + b.spec.length) / 2 + 1) return;
  if (Math.abs(a.group.position.y - b.group.position.y) > 2.5) return; // andere Ebene (Parkdeck)
  const pts = (v: Vehicle) => {
    const s = Math.sin(v.heading), c = Math.cos(v.heading), o = v.spec.length * 0.25;
    const p = [[v.x + s * o, v.z + c * o], [v.x - s * o, v.z - c * o]];
    if (v.spec.length > 6) p.push([v.x, v.z], [v.x + s * o * 1.8, v.z + c * o * 1.8], [v.x - s * o * 1.8, v.z - c * o * 1.8]); // Bus: Mitte und Enden
    return p;
  };
  const ra = a.spec.width * 0.55, rb = b.spec.width * 0.55;
  for (const [ax, az] of pts(a)) {
    for (const [bx, bz] of pts(b)) {
      const dx = bx - ax, dz = bz - az;
      const dist = Math.hypot(dx, dz);
      const min = ra + rb;
      if (dist >= min || dist === 0) continue;
      const nx = dx / dist, nz = dz / dist;
      const push = (min - dist) / 2;
      a.x -= nx * push; a.z -= nz * push;
      b.x += nx * push; b.z += nz * push;
      const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (rel < 0) {
        const j = -rel * 0.9;
        a.vx -= j * nx; a.vz -= j * nz;
        b.vx += j * nx; b.vz += j * nz;
        a.lastImpact = Math.max(a.lastImpact, -rel);
        b.lastImpact = Math.max(b.lastImpact, -rel);
      }
    }
  }
}
