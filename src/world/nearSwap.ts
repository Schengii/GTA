import * as THREE from 'three';
import { modelKit, type ModelKit } from './modelKit';

/** Gruppe um (x, z) mit Radius r: Eckenbereich [from, to) der einfachen Teile, `near` stellt die Modelle auf. `y`: nur nah, wenn die Kamera höher ist (Dächer). */
export interface NearItem { x: number; z: number; r: number; from: number; to: number; near: (k: ModelKit) => void; y?: number; /** eigene Reichweite statt der gemeinsamen */ reach?: number; /** erst tauschen, wenn das Modell geladen ist */ ready?: () => boolean }
interface State extends NearItem { mesh: THREE.Mesh | null; on: boolean }
/** Zurück zur Fernfassung geht es so viele Meter später. */
const SLACK = 8;

/**
 * Ausstattung mit zwei Fassungen: Die einfachen Teile aller Gruppen liegen in einem Mesh (ein Zeichenaufruf), das feine Modell
 * einer Gruppe entsteht erst beim Näherkommen (je Aufruf höchstens eins). Solange es zu sehen ist, liegen ihre einfachen Teile
 * hinten im Index außerhalb des Zeichenbereichs; im Schattendurchgang zählen sie weiter mit, das feine Modell wirft dafür
 * keinen Schatten (halbe Dreieckszahl). Ohne nahe Gruppe bleibt die Geometrie unverändert.
 */
export class NearSwap {
  private items: State[];
  private full: ArrayLike<number> | null = null;
  private count = Infinity;

  /** `glowMat`: eigenes Mesh für Leuchtendes (nachts hell), sonst landet es im selben. */
  constructor(readonly far: THREE.Mesh, items: readonly NearItem[], private reach: number, private mat: THREE.Material, private glowMat?: THREE.Material) {
    this.items = items.map((it) => ({ ...it, mesh: null, on: false }));
    far.onBeforeShadow = () => far.geometry.setDrawRange(0, Infinity);
    far.onAfterShadow = () => far.geometry.setDrawRange(0, this.count);
  }

  update(px: number, pz: number, py = Infinity) {
    let changed = false, built = false;
    for (const it of this.items) {
      const more = it.on ? SLACK : 0, on = Math.hypot(px - it.x, pz - it.z) - it.r < (it.reach ?? this.reach) + more && (it.on || (it.ready?.() ?? true)) && py > (it.y ?? -Infinity) - more / 4;
      if (on === it.on || (on && !it.mesh && built)) continue;
      it.on = on; changed = true;
      if (on && !it.mesh) {
        const kit = modelKit();
        it.near(kit);
        const glow = this.glowMat && kit.glow();
        it.mesh = new THREE.Mesh((this.glowMat ? kit.solid() : kit.all())!, this.mat);
        if (glow) it.mesh.add(new THREE.Mesh(glow, this.glowMat));
        built = true;
        this.far.add(it.mesh);
      }
      if (it.mesh) it.mesh.visible = on;
    }
    if (changed) this.arrange();
  }

  /** Sichtbares nach vorn, Ersetztes nach hinten. */
  private arrange() {
    const geo = this.far.geometry;
    if (!this.full) {
      this.full = geo.index ? geo.index.array.slice() : Uint32Array.from({ length: geo.attributes.position.count }, (_, i) => i);
      geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(this.full), 1));
    }
    const full = this.full, arr = geo.index!.array as Uint32Array, hidden = this.items.filter((it) => it.on).sort((a, b) => a.from - b.from);
    let n = 0, at = 0;
    for (const it of [...hidden, { from: full.length, to: full.length }]) { while (at < it.from) arr[n++] = full[at++]; at = it.to; }
    this.count = n;
    for (const it of hidden) for (let i = it.from; i < it.to; i++) arr[n++] = full[i];
    geo.setDrawRange(0, this.count);
    geo.index!.needsUpdate = true;
  }

  /** Feine Meshes freigeben (das einfache Mesh gehört dem Aufrufer). */
  dispose() { for (const it of this.items) it.mesh?.traverse((o) => (o as THREE.Mesh).geometry.dispose()); }
}
