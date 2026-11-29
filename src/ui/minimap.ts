import { CELL, ROAD } from '../world/city';
import { ROAD_CENTER } from '../traffic/trafficAI';

export interface MapDot { x: number; z: number; color: string; r?: number }
export interface MapFrame {
  px: number; pz: number;
  /** Kamera-Gierwinkel (Karte dreht sich so, dass "oben" die Blickrichtung ist). */
  yaw: number;
  dots: MapDot[];
  /** Ziele (Story, Mission), am Rand angeklemmt, wenn außerhalb der Reichweite. */
  targets: MapDot[];
}

/** Mittellinien der Straßen (Weltkoordinaten) im Intervall [from, to]. */
export function roadLines(from: number, to: number): number[] {
  const out: number[] = [];
  const first = Math.ceil((from - ROAD_CENTER) / CELL);
  for (let i = first; ROAD_CENTER + i * CELL <= to; i++) out.push(ROAD_CENTER + i * CELL);
  return out;
}

/** Runde Minikarte unten links; zeichnet Straßenraster, Läden, Fahrzeuge, Ziele. */
export class Minimap {
  readonly canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;

  /** `range`: sichtbare Weltmeter vom Zentrum bis zum Rand. */
  constructor(private size = 170, private range = 150) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.canvas.height = Math.round(size * dpr);
    Object.assign(this.canvas.style, {
      position: 'fixed', left: '16px', bottom: '52px', width: `${size}px`, height: `${size}px`,
      borderRadius: '50%', border: '3px solid #ffffffcc', boxShadow: '0 2px 10px #000a',
      pointerEvents: 'none', background: '#1d261d',
    });
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.scale(dpr, dpr);
    document.body.appendChild(this.canvas);
  }

  set visible(v: boolean) { this.canvas.style.display = v ? 'block' : 'none'; }

  draw(f: MapFrame) {
    const { ctx, size, range } = this;
    const c = size / 2, k = c / range;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath(); ctx.arc(c, c, c, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#26352a'; ctx.fillRect(0, 0, size, size);

    // Welt-Transform: Spieler im Zentrum, Blickrichtung nach oben
    ctx.translate(c, c); ctx.rotate(f.yaw); ctx.scale(k, k); ctx.translate(-f.px, -f.pz);
    const ext = range * 1.5;
    ctx.fillStyle = '#4a4f55';
    for (const x of roadLines(f.px - ext, f.px + ext)) ctx.fillRect(x - ROAD / 2, f.pz - ext, ROAD, ext * 2);
    for (const z of roadLines(f.pz - ext, f.pz + ext)) ctx.fillRect(f.px - ext, z - ROAD / 2, ext * 2, ROAD);
    ctx.fillStyle = '#e9d27a';
    for (const x of roadLines(f.px - ext, f.px + ext)) ctx.fillRect(x - 0.4, f.pz - ext, 0.8, ext * 2);
    for (const z of roadLines(f.pz - ext, f.pz + ext)) ctx.fillRect(f.px - ext, z - 0.4, ext * 2, 0.8);

    const dot = (d: MapDot, rr: number) => { ctx.fillStyle = d.color; ctx.beginPath(); ctx.arc(d.x, d.z, (d.r ?? rr) / k, 0, Math.PI * 2); ctx.fill(); };
    for (const d of f.dots) if (Math.hypot(d.x - f.px, d.z - f.pz) < range * 1.05) dot(d, 2.6);
    ctx.restore();

    // Ziele: bei Überschreitung der Reichweite am Rand anklemmen (im Bildschirmraum)
    ctx.save();
    const cos = Math.cos(f.yaw), sin = Math.sin(f.yaw);
    for (const t of f.targets) {
      const dx = (t.x - f.px) * k, dz = (t.z - f.pz) * k;
      let sx = dx * cos - dz * sin, sy = dx * sin + dz * cos;
      const len = Math.hypot(sx, sy), lim = c - 9;
      const edge = len > lim;
      if (edge) { sx *= lim / len; sy *= lim / len; }
      ctx.fillStyle = t.color; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(c + sx, c + sy, edge ? 5 : 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // Spielerpfeil (zeigt immer nach oben)
    ctx.translate(c, c);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
    // Norden-Markierung
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#fff'; ctx.font = '700 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // Norden (Weltrichtung -z) durch dieselbe Rotation in den Bildschirmraum
    const nxs = c + sin * (c - 8), nys = c - cos * (c - 8);
    ctx.fillText('N', nxs, nys);
    ctx.restore();
  }
}
