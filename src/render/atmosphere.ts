/** Himmel, Nebel, Licht und Wetterwirkung je Frame (aus `main.ts` ausgelagert). */
import * as THREE from 'three';
import { bonnFade } from '../bonn/region';
import { atmosphereAt, formatClock, hourUniform, bonnUniform, nightUniform, powerUniform } from './daynight';
import { sunSkyDir } from './sky';
import { overcast } from './weather';
import type { Lightning, Weather } from './weather';
import { skyLook, waterTime, wetUniform, windUniform } from './materials';
import { vehicleLightGlow, roadConditions } from '../vehicles/vehicle';
import type { Vehicle } from '../vehicles/vehicle';
import type { CarDetail } from '../vehicles/carDetail';
import type { PostFx } from './post';
import { WINTER, jahreszeit, schneedecke } from '../world/jahreszeit';
import { biomeSky, isCityChunk } from '../world/terrain';
import { CHUNK_SIZE } from '../world/city';
import { setLampNight } from '../world/chunkManager';

const SAND_SKY = new THREE.Color(0xc79a5e);
const WHITE = new THREE.Color(0xffffff);
const BLACK = new THREE.Color(0x000000);
const CITY_GLOW = new THREE.Color(0x443c44);
const FLASH_SKY = new THREE.Color(0xd8dcff);
/** Innenräume: feste Raumhelligkeit. */
const INDOOR_LIGHT = 1.0;
const inCityAt = (x: number, z: number) => isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE));

export interface AtmosphereEnv {
  timeOfDay(): number;
  /** Sandsturm 0..1 an der Kamera. */
  dust(): number;
  interior(): boolean;
  /** Helligkeit im Innenraum (1 = normal, bei einem nächtlichen Einbruch fast dunkel). */
  indoorLight(): number;
  tunnelLight(): number;
  driving(): Vehicle | null;
  viewScale(): number;
  /** Aussehen der Spielerfigur (Fahrer im eigenen Wagen). */
  look(): { shirt: number; skin: number; hair: number };
  carDetail(): CarDetail | null;
  postFx(): PostFx | null;
  camera: THREE.Camera;
  player: THREE.Object3D;
  scene: THREE.Scene;
  fog: THREE.Fog;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  weather: Weather;
  lightning: Lightning;
  skyUniforms: Record<string, THREE.IUniform>;
  stars: THREE.Points;
  vehicles: readonly Vehicle[];
  traffic: { night: number };
  police: { night: number };
  carLights: { update(vehicles: readonly Vehicle[], driving: Vehicle | null, night: number, rain: number, x: number, z: number): void };
  aimHeadlight(v: Vehicle | null, night: number, rain: number): void;
  place(x: number, z: number, interior: boolean): void;
  clock(text: string): void;
  /** Blick aus der Höhe 0..1: die Nebelgrenze rückt weit hinaus (`airLift`). */
  lift?(): number;
  /** Fernsicht der Hauptstadt 0..1 (`bonn/gate.ts`). */
  weit?(): number;
}

/** Nebelgrenze bei voller Fernsicht (m) und die Fernebene dazu als Vielfaches der gewöhnlichen. */
const WEIT_NEBEL = 9000, WEIT_SICHT = 31;
export const farView = (weit: number) => 1 + (WEIT_SICHT - 1) * weit;
// Bei weiter Sicht nimmt der Dunst stetig zu, statt an einer Grenze zuzumachen, und lässt ferne Berge als Umriss stehen.
// `abs`: An der Kante von Dreiecken, die bis hinter die Kamera reichen, kommt die Tiefe negativ an; exp() wurde dann unendlich und das Leuchten färbte das ganze Bild weiß.
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );', /* glsl */ `float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    if (fogFar > 1300.0) { float weit = smoothstep(1300.0, 5000.0, fogFar); fogFactor = mix(fogFactor, mix(1.0, 0.86, weit) * (1.0 - exp(-abs(vFogDepth) / (fogFar * 0.5))), weit); }`);

/**
 * Bei weiter Sicht reicht die Fernebene über alles hinweg, was sie sonst abschneidet (Züge, geparkte Wagen und Schiffe der alten
 * Stadt, 10 km entfernt). Dann zeichnet Three.js nur bis `dist` Meter um `cam`, außer das Material ist mit `userData.weit` für
 * die Ferne gemacht. 0 = keine Grenze.
 */
export const nahGrenze = { cam: new THREE.Vector3(), dist: 0 };
{
  const imBild = THREE.Frustum.prototype.intersectsObject, ball = new THREE.Sphere();
  THREE.Frustum.prototype.intersectsObject = function (o) {
    if (!imBild.call(this, o)) return false;
    if (!nahGrenze.dist || !o.parent) return true; // ohne Szene: das Vollbildrechteck der Nachbearbeitung
    const m = o as THREE.InstancedMesh, s = m.boundingSphere ?? m.geometry?.boundingSphere; if (!s || (m.material as THREE.Material | undefined)?.userData?.weit) return true;
    ball.copy(s).applyMatrix4(o.matrixWorld); return ball.center.distanceTo(nahGrenze.cam) - ball.radius < nahGrenze.dist;
  };
}

/** Höhe über Grund, ab der die Sicht wächst, und ab der sie voll ist (m). */
const LIFT_LOW = 25, LIFT_HIGH = 110;
/** Sichtweite in voller Höhe als Vielfaches der Sichtweite am Boden (Fernebene, Himmel, Nebelgrenze). */
const AIR_VIEW = 3.2;
/** Blick aus der Höhe 0..1; schlechte Sicht (`murk`) hebt ihn auf. */
export const airLift = (above: number, murk: number) => THREE.MathUtils.smoothstep(above, LIFT_LOW, LIFT_HIGH) * (1 - THREE.MathUtils.clamp(murk * 1.5, 0, 1));
export const airView = (lift: number) => 1 + (AIR_VIEW - 1) * lift;

export function createAtmosphere(env: AtmosphereEnv) {
  const { camera, scene, fog, sun, hemi, weather, lightning, skyUniforms, stars, vehicles, traffic, police, carLights, aimHeadlight } = env;
  // Gebiets-Himmel: weich zur Zielstimmung blenden (Tönung, Nebelweite)
  const biomeNow = { r: 1, g: 1, b: 1, amount: 0, near: 0, far: 0 };
  const tintTmp = new THREE.Color();
  const sandTmp = new THREE.Color();
  let cityGlow = 1; // Stadtschein 0..1, weich beim Verlassen der Stadt
  function apply() {
      const timeOfDay = env.timeOfDay(), dustNow = env.dust(), interior = env.interior(), tunnelLight = env.tunnelLight(), driving = env.driving(), viewScale = env.viewScale();
    const a = atmosphereAt(timeOfDay);
    const r = weather.rain, f = weather.fog, d = dustNow, o = Math.max(r, f * 0.85, d * 0.6), bright = Math.max(0.12, 1 - a.night * 0.88);
    const bs = biomeSky(camera.position.x, camera.position.z), k = 0.04;
    biomeNow.r += (bs.color[0] - biomeNow.r) * k; biomeNow.g += (bs.color[1] - biomeNow.g) * k; biomeNow.b += (bs.color[2] - biomeNow.b) * k;
    biomeNow.amount += (bs.amount - biomeNow.amount) * k; biomeNow.near += (bs.fogNear - biomeNow.near) * k; biomeNow.far += (bs.fogFar - biomeNow.far) * k;
    tintTmp.setRGB(biomeNow.r * bright, biomeNow.g * bright, biomeNow.b * bright);
    skyUniforms.top.value.copy(overcast(a.top, o, bright * 0.8)).lerp(tintTmp, biomeNow.amount * 0.5);
    skyUniforms.mid.value.copy(overcast(a.mid, o, bright)).lerp(tintTmp, biomeNow.amount * 0.8);
    skyUniforms.horizon.value.copy(overcast(a.horizon, o, bright)).lerp(tintTmp, biomeNow.amount);
    if (f > 0) { skyUniforms.mid.value.lerp(skyUniforms.horizon.value, 0.8 * f); skyUniforms.top.value.lerp(skyUniforms.horizon.value, 0.65 * f); }
    if (d > 0) { sandTmp.copy(SAND_SKY).multiplyScalar(bright * 0.85); for (const u of [skyUniforms.top, skyUniforms.mid, skyUniforms.horizon]) u.value.lerp(sandTmp, 0.88 * d); }
    // Stadtschein: nachts hellt das Licht der Stadt den Dunst am Horizont warm auf (im Umland bleibt es dunkel)
    cityGlow += ((inCityAt(camera.position.x, camera.position.z) ? 1 : 0) - cityGlow) * k;
    const glow = cityGlow * a.night * powerUniform.value;
    skyUniforms.horizon.value.lerp(CITY_GLOW, 0.6 * glow); skyUniforms.mid.value.lerp(CITY_GLOW, 0.22 * glow);
    if (lightning.flash > 0) for (const u of [skyUniforms.top, skyUniforms.mid, skyUniforms.horizon]) u.value.lerp(FLASH_SKY, lightning.flash * 0.75);
    (scene.background as THREE.Color).copy(skyUniforms.horizon.value);
    fog.color.copy(skyUniforms.horizon.value);
    roadConditions.grip = 1 - (jahreszeit() === WINTER ? 0.46 * r + 0.08 * schneedecke() : 0.38 * r) - 0.22 * d; // Regen, Schnee und Flugsand: rutschige Straße
    fog.near = (130 - 90 * r + biomeNow.near * (1 - r)) * viewScale;
    fog.far = (340 - 170 * r + biomeNow.far * (1 - r)) * viewScale;
    const lift = env.lift?.() ?? 0;
    if (lift > 0) { fog.near *= 1 + 0.9 * lift; fog.far *= airView(lift); }
    const weit = env.weit?.() ?? 0; if (weit > 0) fog.far += (WEIT_NEBEL * viewScale - fog.far) * weit;
    const mist = Math.max(0, 1 - Math.abs(timeOfDay - 0.28) / 0.06) * (1 - r); // Morgendunst kurz nach Sonnenaufgang
    fog.near *= 1 - 0.65 * mist; fog.far *= 1 - 0.45 * mist;
    if (f > 0) { fog.near = THREE.MathUtils.lerp(fog.near, 5, f); fog.far = THREE.MathUtils.lerp(fog.far, 105, Math.sqrt(f)); }
    if (d > 0) { fog.near = THREE.MathUtils.lerp(fog.near, 3, d); fog.far = THREE.MathUtils.lerp(fog.far, 80, Math.sqrt(d)); }
    sun.color.copy(a.sun);
    sun.intensity = interior ? 0 : a.sunIntensity * (1 - 0.65 * Math.max(r, f, d)); // Innenräume haben keine Decke als Schattenwerfer: Sonne aus
    const bonn = bonnUniform.value = 1 - bonnFade(camera.position.x, camera.position.z); // Bonn: Schatten tags heller, in der Dämmerung versinken Wiesen und Parks nicht im Schwarz
    hemi.intensity = interior ? INDOOR_LIGHT * env.indoorLight() : a.hemiIntensity * (1 - 0.2 * r) * (1 + bonn * (0.3 * (1 - a.night) + 1.6 * a.night * (1 - a.night) + 0.15 * a.night)) + tunnelLight + lightning.flash * 2.2;
    // Umgebungslicht je Tageszeit (`daynight.ts`): kühle Schatten gegen warme Sonne, bei Regen grauer; Rückstrahlung vom Boden
    hemi.color.copy(a.ambient).lerp(WHITE, 0.5 * r * (1 - a.night));
    hemi.groundColor.copy(a.bounce);
    if (interior) { hemi.color.setHex(0xfff4e4); hemi.groundColor.setHex(0x6a625a); } // Raumlicht, unabhängig von Tageszeit und Wetter
    nightUniform.value = a.night; hourUniform.value = timeOfDay * 24;
    vehicleLightGlow(interior ? 0 : Math.max(a.night, 0.7 * f, 0.7 * d)); // bei Nebel und Sandsturm mit Licht
    setLampNight(a.night);
    traffic.night = a.night;
    police.night = a.night;
    aimHeadlight(driving && !driving.wrecked && !interior ? driving : null, a.night, r);
    env.carDetail()?.update(vehicles, driving, camera.position, env.look());
    carLights.update(vehicles, driving, interior ? 0 : a.night, r, camera.position.x, camera.position.z);
    wetUniform.value += (r * (jahreszeit() === WINTER ? 0.4 : 1) - wetUniform.value) * 0.004; // Nässe folgt dem Regen langsam (Boden trocknet später)
    (stars.material as THREE.PointsMaterial).opacity = Math.max(0, a.night * 1.2 - 0.2) * Math.max(0, 1 - Math.max(r, f, d) * 2.5); // bei Regen, Nebel, Sandsturm bedeckt
    stars.visible = (stars.material as THREE.PointsMaterial).opacity > 0.01; // spart den Zeichenaufruf tagsüber und bei Regen
    // Sonne, Mond und Wolken im Himmel; dieselben Werte speisen die Spiegelungen der Glasfassaden
    const sd = sunSkyDir(timeOfDay, skyUniforms.sunDir.value), sunUp = THREE.MathUtils.smoothstep(sd.y, -0.08, 0.06);
    skyUniforms.moonDir.value.copy(sd).negate();
    skyUniforms.moon.value = THREE.MathUtils.smoothstep(-sd.y, 0.0, 0.15) * (1 - o);
    skyUniforms.sunColor.value.copy(a.sun).multiplyScalar(sunUp * (1 - 0.8 * Math.max(r, f, d)));
    skyUniforms.cover.value = 0.4 + 0.6 * r - 0.4 * Math.max(f, d) * (1 - r); // in Nebel und Sand sieht man keine Wolken
    skyUniforms.time.value = waterTime.value;
    skyUniforms.cloudLit.value.copy(a.horizon).lerp(WHITE, 1 - a.night * 0.85).lerp(a.sun, 0.25 * (1 - a.night));
    overcast(skyUniforms.cloudLit.value, o, bright * 0.9);
    skyUniforms.cloudShade.value.copy(skyUniforms.cloudLit.value).multiplyScalar(0.62).lerp(skyUniforms.mid.value, 0.25);
    if (Math.max(f, d) > 0) for (const u of [skyUniforms.cloudLit, skyUniforms.cloudShade]) u.value.lerp(skyUniforms.horizon.value, 0.95 * Math.max(f, d)); // Wolken gehen in Nebel und Sand unter
    skyLook.top.value.copy(skyUniforms.top.value);
    skyLook.horizon.value.copy(skyUniforms.horizon.value);
    if (sd.y > -0.02) skyLook.sunDir.value.copy(sd); else skyLook.sunDir.value.copy(skyUniforms.moonDir.value);
    skyLook.sunGlint.value.copy(a.sun).multiplyScalar(sd.y > -0.02 ? sunUp * (1 - r) : 0.08 * skyUniforms.moon.value);
    windUniform.value = 0.3 - 0.2 * f + 0.6 * d + 0.55 * r + 0.25 * Math.max(0, r - 0.85) / 0.15; // Bäume wiegen sich, im Gewitter am stärksten
    env.postFx()?.mood(interior ? 0.3 : a.night, r);
    env.postFx()?.sun(sd, interior ? BLACK : skyUniforms.sunColor.value);
    stars.position.copy(camera.position);
    env.clock(formatClock(timeOfDay));
    env.place(driving ? driving.x : env.player.position.x, driving ? driving.z : env.player.position.z, interior);
  }

  return { apply };
}
