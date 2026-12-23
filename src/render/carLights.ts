/**
 * Licht der KI-Fahrzeuge bei Nacht: Lichtfleck der Scheinwerfer vor dem Wagen und roter Schein der Rückleuchten
 * dahinter, als flache additive Flächen auf der Fahrbahn. Alle Wagen teilen ein InstancedMesh (ein Zeichenaufruf,
 * zwei Dreiecke je Fleck); echte Lichtquellen gibt es nur am Wagen des Spielers (`sceneSetup.ts`, zwei Scheinwerfer), weil jede
 * weitere Lichtquelle alle Shader verteuert.
 *
 * Aufleuchtende Blinker bekommen dazu Tag und Nacht einen Lichthof (`haloMesh`) und nachts einen gelben Schein auf der Straße.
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
  /** Fehlt das Bauteil (kaputte Leuchte)? */
  lacks?(part: string): boolean;
  /** Heile Scheinwerfer im Wagen (nur für den Wagen des Spielers gebraucht). */
  headLamps?(): readonly { x: number; y: number; z: number }[];
  /** Gerade aufleuchtende Blinker im Wagen. */
  blinkLamps?(): readonly { x: number; y: number; z: number }[];
}

/** Leuchtende Lampen eines Paares (`head` oder `tail`): Helligkeit 0, 0,5 oder 1 und Versatz zur heilen Seite (-1, 0, 1). */
export function lampState(c: { lacks?(part: string): boolean }, pair: 'head' | 'tail') {
  const l = c.lacks?.(`${pair}L`) ? 0 : 1, r = c.lacks?.(`${pair}R`) ? 0 : 1;
  return { k: (l + r) / 2, side: l - r };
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
/** Lichthof der Blinker bis zu dieser Entfernung, höchstens so viele zugleich. */
export const HALO_REACH = 110, MAX_HALOS = 64;
const MAX_PATCHES = MAX_LIT * 2 + 48;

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
    const head = lampState(c, 'head'), rear = lampState(c, 'tail'), dh = head.side * c.spec.width * 0.3, dr = rear.side * c.spec.width * 0.3; // eine kaputte Leuchte: halbes Licht auf der anderen Seite
    if (head.k) out.push({ x: c.x + s * (half - 0.2) + co * dh, y, z: c.z + co * (half - 0.2) - s * dh, heading: c.heading, w: hw * (0.4 + 0.6 * head.k), l: HEAD_LEN, r: 0.55 * fade, g: 0.51 * fade, b: 0.39 * fade });
    const tail = (c.braking ? 0.55 : 0.28) * fade * rear.k;
    if (tail) out.push({ x: c.x - s * (half - 0.1) + co * dr, y, z: c.z - co * (half - 0.1) - s * dr, heading: c.heading + Math.PI, w: c.spec.width * 1.3, l: TAIL_LEN, r: tail, g: tail * 0.08, b: tail * 0.06 });
  }
  if (skip && !skip.wrecked && !skip.airborne && skip.spec.kind !== 'boat') { // Wagen des Spielers: je Scheinwerfer ein Streifen, zusätzlich zum echten Licht (das fällt sehr flach ein)
    const s = Math.sin(skip.heading), co = Math.cos(skip.heading), y = skip.group.position.y + 0.05, f = k * wet;
    for (const p of skip.headLamps?.() ?? []) {
      const x = p.x * 1.15, out1 = Math.sign(p.x) * 0.03; // leicht nach außen
      out.push({ x: skip.x + s * p.z + co * x, y, z: skip.z + co * p.z - s * x, heading: skip.heading + out1, w: p.x ? 2.1 : 3, l: 19, r: 0.5 * f, g: 0.46 * f, b: 0.355 * f });
    }
  }
  for (const c of cars) { // Blinker: Schein neben der Leuchte, auch am Wagen des Spielers
    const d = Math.hypot(c.x - cx, c.z - cz), lit = d < HALO_REACH ? c.blinkLamps?.() : undefined;
    if (!lit?.length || out.length >= MAX_PATCHES - 2) continue;
    const s = Math.sin(c.heading), co = Math.cos(c.heading), f = k * wet;
    for (const p of lit) {
      const side = Math.sign(p.x), x = p.x - side * 0.2;
      out.push({ x: c.x + s * p.z + co * x, y: c.group.position.y + 0.055, z: c.z + co * p.z - s * x, heading: c.heading + side * Math.PI / 2, w: 2.2, l: 2.2, r: 0.55 * f, g: 0.21 * f, b: 0.01 * f });
    }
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

/** Runder Lichthof mit hellem Kern; der Vertexshader stellt ihn immer frontal zur Kamera. */
function haloMesh() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: /* glsl */`
      varying vec2 vP;
      void main() {
        vP = position.xy * 2.0;
        vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        c.xy += position.xy * instanceMatrix[0][0];
        gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vP;
      void main() {
        float r = min(1.0, length(vP)), k = 1.0 - r;
        gl_FragColor = vec4(vec3(2.6, 0.8, 0.03) * (0.8 * k * k * k + 1.6 * max(0.0, 1.0 - r * 3.2)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, MAX_HALOS);
  mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 2;
  return mesh;
}

export function createCarLights(scene: THREE.Scene) {
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2); // flach, Länge entlang z
  geo.translate(0, 0, 0.5); // Ursprung an der Wagenkante, Fleck nach +z
  // Texturkoordinate v längs: Wagenkante v = 0
  const uv = geo.attributes.uv, pos = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setY(i, pos.getZ(i));
  const mat = new THREE.MeshBasicMaterial({ map: patchTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX_PATCHES);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PATCHES * 3), 3);
  mesh.count = 0;
  mesh.frustumCulled = false; // Flecken liegen nur im Umkreis der Kamera (LIGHT_REACH), Hülle wäre jedes Bild neu
  mesh.renderOrder = 1;
  scene.add(mesh);
  const halo = haloMesh();
  scene.add(halo);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  /** Lichthöfe setzen (zur Kamera dreht sie der Shader); mit der Entfernung etwas größer, damit man das Blinken auch von weitem sieht. */
  function halos(cars: readonly LitCar[], cx: number, cz: number) {
    let n = 0;
    for (const c of cars) {
      const d = Math.hypot(c.x - cx, c.z - cz), lit = d < HALO_REACH ? c.blinkLamps?.() : undefined;
      if (!lit) continue;
      const s = Math.sin(c.heading), co = Math.cos(c.heading);
      for (const l of lit) {
        if (n >= MAX_HALOS) break;
        const z = l.z + Math.sign(l.z) * 0.06, x = l.x + Math.sign(l.x) * 0.04;
        p.set(c.x + s * z + co * x, c.group.position.y + l.y, c.z + co * z - s * x);
        halo.setMatrixAt(n++, m.compose(p, q.identity(), sc.setScalar(0.75 + Math.min(1, d / 60) * 0.75)));
      }
    }
    halo.count = n; halo.visible = n > 0;
    if (n) halo.instanceMatrix.needsUpdate = true;
  }
  return {
    mesh, halo,
    update(cars: readonly LitCar[], skip: LitCar | null, night: number, rain: number, cx: number, cz: number) {
      halos(cars, cx, cz);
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
