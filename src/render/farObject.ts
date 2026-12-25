/**
 * Bauwerke, Felsen und Schiffe, die weit über die Nebelgrenze hinaus zu sehen sind: Ab `reach` werden sie näher an die Kamera
 * geholt und im selben Verhältnis verkleinert (gleiches Bild, aber innerhalb der Fernebene); den Dunst rechnet das eigene
 * Material nach dem wahren Abstand.
 */
import * as THREE from 'three';

export interface FarPart { root: THREE.Group; x: number; y: number; z: number; haze: { value: number }; /** Abstand, ab dem der Dunst voll wirkt, und seine größte Stärke bei klarem Wetter */ far: number; cap: number; /** wahrer Abstand zur Kamera */ dist: number }
export interface FarSky { fog: THREE.Color; /** 0..1: Regen, Nebel oder Sandsturm verdecken die Ferne */ rain: number; /** Faktor der Fernebene je Grafikstufe */ view: number }

/** Dunst nach wahrem Abstand; bei schlechter Sicht verschwindet das Bauwerk früh. */
export const hazeAt = (dist: number, rain: number, far = 1100, cap = 0.6) => THREE.MathUtils.lerp(cap * THREE.MathUtils.smoothstep(dist, 80, far), THREE.MathUtils.smoothstep(dist, 40, 420 - 280 * Math.max(0, rain - 0.7) / 0.3), rain);
/** Verkleinerung, damit das Bauwerk innerhalb von `reach` liegt. */
export const pullIn = (dist: number, reach: number) => (dist > reach ? reach / dist : 1);

/** Weiter weg sieht man auch bei klarster Sicht nichts mehr davon (in der Hauptstadt reicht der Blick 14 km). */
const GONE = 7000;

export class FarObjects {
  readonly parts: FarPart[] = [];
  private fogColor = { value: new THREE.Color() };
  constructor(private scene: THREE.Scene) {}

  add(x: number, y: number, z: number, far = 1100, cap = 0.6): FarPart {
    const p: FarPart = { root: new THREE.Group(), x, y, z, haze: { value: 0 }, far, cap, dist: 0 };
    this.scene.add(p.root); this.parts.push(p);
    return p;
  }

  hazy<M extends THREE.Material>(mat: M, p: FarPart): M {
    mat.onBeforeCompile = (s) => {
      s.uniforms.uHaze = p.haze; s.uniforms.uHazeColor = this.fogColor;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHaze;\nuniform vec3 uHazeColor;')
        .replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uHazeColor, uHaze);');
    };
    mat.customProgramCacheKey = () => 'gta-landmark'; mat.userData.weit = true;
    return mat;
  }

  /** Je Bild unmittelbar vor dem Zeichnen, mit der endgültigen Kameralage. */
  update(cam: THREE.Vector3, sky: FarSky, visible: boolean) {
    const reach = 330 * sky.view;
    this.fogColor.value.copy(sky.fog);
    for (const p of this.parts) {
      const dx = p.x - cam.x, dy = p.y - cam.y, dz = p.z - cam.z;
      p.dist = Math.hypot(dx, dz);
      p.haze.value = hazeAt(p.dist, sky.rain, p.far, p.cap);
      p.root.visible = visible && p.haze.value < 0.985 && p.dist < GONE;
      const k = pullIn(p.dist, reach);
      p.root.position.set(cam.x + dx * k, cam.y + dy * k, cam.z + dz * k);
      p.root.scale.setScalar(k);
    }
  }
}
