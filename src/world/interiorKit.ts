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
  draw(c.getContext('2d', { willReadFrequently: true })!); // wie in roomTextures.ts: Software malt hier ohne Stocken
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
/** Gewebter Teppich mit Bordüre, Medaillon und Fransen an den Enden (längs z); `plain`: Läufer mit Streifen am Rand. */
export function rug(w: number, d: number, x: number, z: number, color: number, trim: number, plain = false, ry = 0) {
  const css = (c: number, k: number) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString(), W = Math.min(512, Math.round(w * 110)), H = Math.min(1024, Math.round(d * 110));
  const m = canvasPlane(w, d, W, H, (g) => {
    const u = W / w / 100; // ein Zentimeter
    g.fillStyle = css(color, 1); g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 3) { g.fillStyle = y % 2 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.05)'; g.fillRect(0, y, W, 1); }
    const ring = (o: number, t: number, c: string) => { g.strokeStyle = c; g.lineWidth = t * u; g.strokeRect(o * u, o * u, W - 2 * o * u, H - 2 * o * u); };
    ring(plain ? 7 : 6, plain ? 3 : 5, css(trim, 1)); ring(plain ? 12 : 20, 1.5, css(trim, 0.8));
    if (!plain) {
      ring(13, 6, css(color, 0.6));
      g.fillStyle = css(trim, 0.95); // Rauten in der Bordüre
      for (let s = 13; s < w * 100 - 8; s += 11) for (const y of [13, d * 100 - 13]) { g.beginPath(); g.moveTo(s * u, (y - 3) * u); g.lineTo((s + 3) * u, y * u); g.lineTo(s * u, (y + 3) * u); g.lineTo((s - 3) * u, y * u); g.fill(); }
      for (let s = 13; s < d * 100 - 8; s += 11) for (const q of [13, w * 100 - 13]) { g.beginPath(); g.moveTo(q * u, (s - 3) * u); g.lineTo((q + 3) * u, s * u); g.lineTo(q * u, (s + 3) * u); g.lineTo((q - 3) * u, s * u); g.fill(); }
      const cx = W / 2, cy = H / 2, r = Math.min(W, H) * 0.3;
      for (const [q, c] of [[1, css(trim, 0.85)], [0.86, css(color, 0.65)], [0.6, css(trim, 1)], [0.5, css(color, 1.15)], [0.22, css(trim, 0.9)]] as const) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, f = r * q * (i % 2 ? 0.86 : 1); g.lineTo(cx + Math.cos(a) * f * 0.8, cy + Math.sin(a) * f * 1.15); } g.fill(); }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) { g.fillStyle = css(trim, 0.85); g.beginPath(); g.ellipse(cx + sx * (W / 2 - 34 * u), cy + sy * (H / 2 - 34 * u), 9 * u, 9 * u, 0, 0, 7); g.fill(); g.fillStyle = css(color, 0.65); g.beginPath(); g.ellipse(cx + sx * (W / 2 - 34 * u), cy + sy * (H / 2 - 34 * u), 5 * u, 5 * u, 0, 0, 7); g.fill(); }
      g.fillStyle = css(0xe8e0cc, 1); for (const y of [0, H - 3 * u]) g.fillRect(0, y, W, 3 * u); g.fillStyle = css(color, 0.45); for (let q = 0; q < W; q += 3 * u) for (const y of [0, H - 3 * u]) g.fillRect(q, y, u, 3 * u);
    }
  }, x, 0.128, z, { rotX: -Math.PI / 2 });
  m.rotation.set(-Math.PI / 2, 0, ry);
  return m;
}
