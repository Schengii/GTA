import * as THREE from 'three';

/**
 * Zielanzeigen eines Zuges (LED, bernsteinfarben auf Schwarz): eine Textur mit zwei Feldern, oben die Front (Linie + Ziel),
 * unten die Wagenseite (Linie, Ziel, Zusatz). In Node (Tests) ohne Zeichenfläche bleibt die Anzeige dunkel.
 */
const W = 512, H = 128;
export class DestSign {
  readonly material = new THREE.MeshBasicMaterial({ color: 0x101010 });
  private ctx: CanvasRenderingContext2D | null = null;
  private tex: THREE.CanvasTexture | null = null;
  /** Zuletzt gezeigter Text. */
  text = '';

  constructor(private readonly color = '#ffb52e') {
    if (typeof document === 'undefined') return;
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    this.ctx = canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.material.map = this.tex; this.material.color.setScalar(1.25);
  }

  set(code: string, dest: string, info = '') {
    const text = `${code}|${dest}|${info}`;
    if (text === this.text) return;
    this.text = text;
    const c = this.ctx;
    if (!c) return;
    c.fillStyle = '#0a0b0c'; c.fillRect(0, 0, W, H);
    c.fillStyle = this.color; c.textBaseline = 'middle';
    for (const [y, line] of [[33, dest], [97, info ? `${dest} · ${info}` : dest]] as const) {
      c.font = '700 46px "Segoe UI", Arial, sans-serif'; c.textAlign = 'left'; c.fillText(code, 16, y, 90);
      c.font = '600 42px "Segoe UI", Arial, sans-serif'; c.textAlign = 'center'; c.fillText(line, 304, y, 384);
    }
    // LED-Raster
    c.fillStyle = 'rgba(8,9,10,0.55)';
    for (let x = 0; x < W; x += 4) c.fillRect(x, 0, 1, H);
    for (let y = 0; y < H; y += 4) c.fillRect(0, y, W, 1);
    this.tex!.needsUpdate = true;
  }
  dispose() { this.tex?.dispose(); this.material.dispose(); }
}

/** Anzeigefläche mit Textur-Ausschnitt: `half` 0 = Frontfeld, 1 = Seitenfeld; `ry` = Blickrichtung wie bei einer Ebene nach +z. */
export function signPlane(x: number, y: number, z: number, w: number, h: number, ry: number, half: 0 | 1): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h), uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 0.5 + (half ? 0 : 0.5));
  return g.rotateY(ry).translate(x, y, z);
}
