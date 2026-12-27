import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { airLift, airView, createAtmosphere, farView, nahGrenze, type AtmosphereEnv } from './atmosphere';
import { Lightning, Weather } from './weather';
import { nightUniform } from './daynight';
import { roadConditions } from '../vehicles/vehicle';

function setup(over: Partial<AtmosphereEnv> & { time?: number } = {}) {
  const col = () => ({ value: new THREE.Color() });
  const skyUniforms: Record<string, THREE.IUniform> = {
    top: col(), mid: col(), horizon: col(), sunColor: col(), cloudLit: col(), cloudShade: col(),
    sunDir: { value: new THREE.Vector3() }, moonDir: { value: new THREE.Vector3() }, moon: { value: 0 }, cover: { value: 0 }, time: { value: 0 },
  };
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  const weather = new Weather();
  const env: AtmosphereEnv = {
    timeOfDay: () => over.time ?? 0.5, dust: () => 0, interior: () => false, indoorLight: () => 1, tunnelLight: () => 0, driving: () => null, viewScale: () => 1, look: () => ({ shirt: 1, skin: 2, hair: 3 }),
    carDetail: () => null, postFx: () => null, camera: new THREE.PerspectiveCamera(), player: new THREE.Object3D(), scene,
    fog: new THREE.Fog(0, 130, 340), sun: new THREE.DirectionalLight(), hemi: new THREE.HemisphereLight(), weather, lightning: new Lightning(), skyUniforms,
    stars: new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial()), vehicles: [], traffic: { night: -1 }, police: { night: -1 },
    carLights: { update: vi.fn() }, aimHeadlight: vi.fn(), place: vi.fn(), clock: vi.fn(), ...over,
  };
  return { env, weather, atm: createAtmosphere(env) };
}

describe('Atmosphäre', () => {
  it('Sicht wächst erst in der Höhe, bei Regen und Nebel gar nicht', () => {
    expect(airLift(20, 0)).toBe(0);
    expect(airLift(60, 0)).toBeGreaterThan(0);
    expect(airLift(150, 0)).toBe(1);
    expect(airLift(150, 1)).toBe(0);
    const ground = setup(), air = setup({ lift: () => 1 });
    ground.atm.apply(); air.atm.apply();
    expect(air.env.fog.far).toBeCloseTo(ground.env.fog.far * airView(1), 3);
    expect(air.env.fog.far).toBeLessThan(450 * airView(1)); // Nebel endet vor der Fernebene
  });
  it('in der Hauptstadt reicht die Sicht bis zu den Bergen, Nebel schließt sie wieder', () => {
    const klar = setup({ weit: () => 1 }), zu = setup({ weit: () => 0 }); klar.atm.apply(); zu.atm.apply(); expect(klar.env.fog.far).toBeGreaterThan(8000); expect(klar.env.fog.far).toBeLessThan(450 * farView(1)); expect(zu.env.fog.far).toBeLessThan(450);
    expect(THREE.ShaderChunk.fog_fragment).toContain('fogFar > 1300.0'); // der Baustein von Three.js heißt noch wie erwartet
    expect(THREE.ShaderChunk.fog_fragment).toContain('exp(-abs(vFogDepth)'); // negative Tiefe an Dreieckskanten: sonst unendlich hell
  });
  it('bei weiter Sicht zeichnet Three.js Fernes nur, wenn das Material dafür gemacht ist', () => {
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 14000); cam.updateMatrixWorld(); const f = new THREE.Frustum().setFromProjectionMatrix(cam.projectionMatrix), s = new THREE.Scene();
    const bei = (z: number, mat: THREE.Material) => { const m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat); m.position.z = z; s.add(m); m.updateMatrixWorld(); return m; }, weit = new THREE.MeshBasicMaterial(); weit.userData.weit = true;
    const nah = bei(-100, new THREE.MeshBasicMaterial()), fern = bei(-9000, new THREE.MeshBasicMaterial()), berg = bei(-9000, weit), frei = new THREE.Mesh(fern.geometry, fern.material); frei.position.z = -9000; frei.updateMatrixWorld();
    expect(f.intersectsObject(fern)).toBe(true); nahGrenze.dist = 1400; expect([nah, fern, berg, frei].map((m) => f.intersectsObject(m))).toEqual([true, false, true, true]); nahGrenze.dist = 0;
  });
  it('Mittag ist hell, Nacht dunkel, Verkehr und Polizei bekommen die Nacht', () => {
    const day = setup({ time: 0.5 });
    day.atm.apply();
    expect(day.env.traffic.night).toBeLessThan(0.1);
    expect(day.env.stars.visible).toBe(false);
    const night = setup({ time: 0 });
    night.atm.apply();
    expect(night.env.traffic.night).toBeGreaterThan(0.8);
    expect(night.env.police.night).toBe(night.env.traffic.night);
    expect(night.env.stars.visible).toBe(true);
    expect(night.env.sun.intensity).toBeLessThan(day.env.sun.intensity);
    expect(nightUniform.value).toBeGreaterThan(0.8);
    expect(day.env.clock).toHaveBeenCalledWith('12:00');
  });

  it('Regen verkürzt die Sicht und macht die Straße rutschig', () => {
    const dry = setup(); dry.atm.apply();
    const wet = setup(); wet.weather.rain = 1; wet.atm.apply();
    expect(wet.env.fog.far).toBeLessThan(dry.env.fog.far);
    expect(roadConditions.grip).toBeCloseTo(0.62, 2);
    dry.atm.apply();
    expect(roadConditions.grip).toBe(1);
  });

  it('Innenraum: Sonne aus, Raumlicht', () => {
    const t = setup({ interior: () => true });
    t.atm.apply();
    expect(t.env.sun.intensity).toBe(0);
    expect(t.env.hemi.intensity).toBe(1);
    expect(t.env.place).toHaveBeenCalledWith(0, 0, true);
  });

  it('Sandsturm zieht den Nebel eng', () => {
    const t = setup({ dust: () => 1 });
    t.atm.apply();
    expect(t.env.fog.far).toBeLessThan(90);
    expect(roadConditions.grip).toBeCloseTo(0.78, 2);
  });
});
