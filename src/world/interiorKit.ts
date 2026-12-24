/** Bausteine der Innenräume: Quader, leuchtende und gläserne Quader, Flächen mit Canvas-Textur. */
import * as THREE from 'three';

export function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
  m.position.set(x, y, z);
  return m;
}

export function glowBox(w: number, h: number, d: number, color: number, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color }));
  m.position.set(x, y, z);
  return m;
}

export function glassBox(w: number, h: number, d: number, x: number, y: number, z: number, color = 0x9fd0e0, opacity = 0.32) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color, transparent: true, opacity, depthWrite: false }));
  m.position.set(x, y, z);
  return m;
}

/** Fläche mit Canvas-Textur (Karos, Tafeln, Poster). */
export function canvasPlane(w: number, h: number, pw: number, ph: number, draw: (g: CanvasRenderingContext2D) => void, x: number, y: number, z: number, opts: { rotY?: number; rotX?: number; repeat?: [number, number]; basic?: boolean } = {}) {
  const c = document.createElement('canvas');
  c.width = pw; c.height = ph;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(opts.repeat[0], opts.repeat[1]); }
  const mat = opts.basic ? new THREE.MeshBasicMaterial({ map: tex }) : new THREE.MeshLambertMaterial({ map: tex });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  if (opts.rotX) m.rotation.x = opts.rotX;
  if (opts.rotY) m.rotation.y = opts.rotY;
  return m;
}
