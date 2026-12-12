/**
 * Licht der KI-Fahrzeuge bei Nacht: Lichtfleck der Scheinwerfer vor dem Wagen und roter Schein der Rückleuchten
 * dahinter, als flache additive Flächen auf der Fahrbahn. Alle Wagen teilen ein InstancedMesh (ein Zeichenaufruf,
 * zwei Dreiecke je Fleck); echte Lichtquellen gibt es nur am Wagen des Spielers (`sceneSetup.ts`), weil jede
 * weitere Lichtquelle alle Shader verteuert.
 *
 * `placeCarLights` ist rein (ohne DOM testbar), `createCarLights` hängt das Mesh in die Szene.
 */
import * as THREE from 'three';

/** Was die Lichtlogik von einem Fahrzeug braucht (Ausschnitt von `Vehicle`). */
export interface LitCar {
  x: number; z: number; heading: number;
  aiControlled: boolean; wrecked: boolean; airborne: boolean;
  braking: boolean;
  spec: { length: number; width: number; kind?: string };
  group: { position: { y: number } };
}

export interface LightPatch {
  x: number; y: number; z: number; heading: number;
  /** Breite (quer) und Länge (in Fahrtrichtung des Flecks). */
  w: number; l: number;
  /** Farbe als Faktor (additiv: 0 = unsichtbar). */
  r: number; g: number; b: number;
}

/** Ab dieser Nachtstärke (0 Tag … 1 Nacht) sind die Lichter an, wie beim Scheinwerfer des Spielers. */
export const LIGHTS_ON = 0.15;
/** Nur Wagen in dieser Entfernung zur Kamera bekommen Lichtflecken. */
export const LIGHT_REACH = 170;
/** Höchstzahl der Wagen mit Licht (je Wagen zwei Flecken). */
export const MAX_LIT = 48;
const HEAD_LEN = 12, TAIL_LEN = 2.6;

/**
 * Lichtflecken für die Wagen in Reichweite, nächste zuerst. Nur KI-gesteuerte Wagen (geparkte und leere Autos
 * bleiben dunkel), keine Wracks, keine Boote und Panzer; `skip` ist der Wagen des Spielers (hat ein echtes Licht).
 */
export function placeCarLights(cars: readonly LitCar[], skip: LitCar | null, night: number, rain: number, cx: number, cz: number): LightPatch[] {
  if (night <= LIGHTS_ON) return [];
  const k = Math.min(1, (night - LIGHTS_ON) / 0.25); // Dämmerung: langsam einblenden
  const wet = 1 + 0.6 * rain; // nasse Fahrbahn spiegelt mehr
  const near: { c: LitCar; d: number }[] = [];
  for (const c of cars) {
    if (c === skip || !c.aiControlled || c.wrecked || c.airborne || c.spec.kind === 'boat' || c.spec.kind === 'tank') continue;
    const d = Math.hypot(c.x - cx, c.z - cz);
    if (d < LIGHT_REACH) near.push({ c, d });
  }
  near.sort((a, b) => a.d - b.d);
  const out: LightPatch[] = [];
  for (const { c, d } of near.slice(0, MAX_LIT)) {
    const s = Math.sin(c.heading), co = Math.cos(c.heading), half = c.spec.length / 2, y = c.group.position.y + 0.05;
    const fade = k * wet * Math.min(1, (LIGHT_REACH - d) / 30); // am Rand der Reichweite ausblenden statt springen
    const bike = c.spec.kind === 'bike', hw = bike ? 2.2 : Math.max(3.4, c.spec.width * 1.9);
    out.push({ x: c.x + s * (half - 0.2), y, z: c.z + co * (half - 0.2), heading: c.heading, w: hw, l: HEAD_LEN, r: 0.55 * fade, g: 0.51 * fade, b: 0.39 * fade });
    const tail = (c.braking ? 0.55 : 0.28) * fade;
    out.push({ x: c.x - s * (half - 0.1), y, z: c.z - co * (half - 0.1), heading: c.heading + Math.PI, w: c.spec.width * 1.3, l: TAIL_LEN, r: tail, g: tail * 0.08, b: tail * 0.06 });
  }
  return out;
}

/** Verlauf des Flecks: quer weich (Glocke), längs hell am Wagen und zum Ende hin aus. */
function patchTexture() {
  const W = 32, H = 64, data = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = (i + 0.5) / W * 2 - 1, v = (j + 0.5) / H; // v 0 = am Wagen
    const across = Math.max(0, 1 - u * u) ** 1.5 * (0.55 + 0.45 * v); // vorne breiter
    const along = Math.min(1, v * 8) * (1 - v) ** 1.6; // kurzer Anstieg am Wagen, dann auslaufen
    const a = Math.round(255 * Math.min(1, across * along * 1.6)), o = (j * W + i) * 4;
    data[o] = data[o + 1] = data[o + 2] = a; data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function createCarLights(scene: THREE.Scene) {
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2); // flach, Länge entlang z
  geo.translate(0, 0, 0.5); // Ursprung an der Wagenkante, Fleck nach +z
  // Texturkoordinate v längs: Wagenkante v = 0
  const uv = geo.attributes.uv, pos = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setY(i, pos.getZ(i));
  const mat = new THREE.MeshBasicMaterial({ map: patchTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX_LIT * 2);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_LIT * 2 * 3), 3);
  mesh.count = 0;
  mesh.frustumCulled = false; // Flecken liegen nur im Umkreis der Kamera (LIGHT_REACH), Hülle wäre jedes Bild neu
  mesh.renderOrder = 1;
  scene.add(mesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  return {
    mesh,
    update(cars: readonly LitCar[], skip: LitCar | null, night: number, rain: number, cx: number, cz: number) {
      const list = placeCarLights(cars, skip, night, rain, cx, cz);
      list.forEach((l, i) => {
        q.setFromAxisAngle(up, l.heading);
        m.compose(p.set(l.x, l.y, l.z), q, sc.set(l.w, 1, l.l));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, col.setRGB(l.r, l.g, l.b));
      });
      mesh.count = list.length;
      mesh.visible = list.length > 0;
      if (list.length) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; }
    },
  };
}
