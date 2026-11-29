import * as THREE from 'three';
import { nightUniform } from './daynight';

/**
 * Beschriftungen (Straßenschilder, Hausnummern, Plakate) aus einem gemeinsamen Textur-Atlas.
 * Jede Zeile ist ein Text in einem Stil; die Zellen werden bei Bedarf gezeichnet.
 * Eine Instanz-Plane je Schild, ein einziger Draw-Call je Stil-Gruppe.
 */
export type LabelStyle = 'street' | 'number' | 'poster';
export interface Label { x: number; y: number; z: number; /** Blickrichtung der Vorderseite (Normale = sin, cos) */ ry: number; w: number; h: number; text: string; style: LabelStyle }

const CW = 256, CH = 32, COLS = 8, ROWS = 32;
const POSTER_BG = ['#c0392b', '#2471a3', '#1e8449', '#b9770e', '#7d3c98', '#17202a', '#d35400'];

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let texture: THREE.CanvasTexture | null = null;
const cells = new Map<string, number>();

function ensure() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.width = CW * COLS; canvas.height = CH * ROWS;
  ctx = canvas.getContext('2d')!;
  texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
}

const hashStr = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };

/** Zelle für (Stil, Text) im Atlas; zeichnet sie beim ersten Zugriff. Gibt (u, v, du, dv) zurück. */
function cellFor(style: LabelStyle, text: string): [number, number, number, number] {
  ensure();
  const key = `${style}|${text}`;
  let idx = cells.get(key);
  if (idx === undefined) {
    idx = cells.size % (COLS * ROWS);
    cells.set(key, idx);
    const c = ctx!, x = (idx % COLS) * CW, y = Math.floor(idx / COLS) * CH;
    c.save();
    c.beginPath(); c.rect(x, y, CW, CH); c.clip();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (style === 'street') {
      c.fillStyle = '#1f6b3a'; c.fillRect(x, y, CW, CH);
      c.strokeStyle = '#f2f2ec'; c.lineWidth = 3; c.strokeRect(x + 2, y + 2, CW - 4, CH - 4);
      c.fillStyle = '#f2f2ec'; c.font = '700 20px sans-serif';
    } else if (style === 'number') {
      c.fillStyle = '#f2f1ea'; c.fillRect(x, y, CW, CH);
      c.strokeStyle = '#b3261e'; c.lineWidth = 3; c.strokeRect(x + 2, y + 2, CW - 4, CH - 4);
      c.fillStyle = '#16181a'; c.font = '800 24px sans-serif';
    } else {
      c.fillStyle = POSTER_BG[hashStr(text) % POSTER_BG.length]; c.fillRect(x, y, CW, CH);
      c.fillStyle = 'rgba(255,255,255,.18)';
      for (let k = 0; k < CW; k += 24) c.fillRect(x + k, y, 10, CH);
      c.fillStyle = '#ffe66d'; c.font = '800 21px sans-serif';
    }
    c.fillText(text, x + CW / 2, y + CH / 2 + 1, CW - 12);
    c.restore();
    texture!.needsUpdate = true;
  }
  return [(idx % COLS) / COLS, 1 - (Math.floor(idx / COLS) + 1) / ROWS, 1 / COLS, 1 / ROWS];
}

let mats: Record<'plain' | 'glow', THREE.MeshLambertMaterial> | null = null;
function materials() {
  ensure();
  if (mats) return mats;
  const make = (glow: boolean) => {
    const m = new THREE.MeshLambertMaterial({ map: texture, side: THREE.DoubleSide });
    if (glow) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = texture; }
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aRect;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv * aRect.zw + aRect.xy;');
      if (glow) {
        shader.uniforms.uNight = nightUniform;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uNight;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= uNight * 0.9;');
      }
    };
    m.customProgramCacheKey = () => (glow ? 'gta-label-glow' : 'gta-label');
    return m;
  };
  mats = { plain: make(false), glow: make(true) };
  return mats;
}

const plane = new THREE.PlaneGeometry(1, 1);

/** Baut die Schild-Meshes eines Chunks (Schilder/Hausnummern: unbeleuchtet nachts, Plakate leuchten nachts). */
export function buildLabelMeshes(labels: Label[]): THREE.InstancedMesh[] {
  const out: THREE.InstancedMesh[] = [];
  if (typeof document === 'undefined') return out; // Tests ohne DOM
  const m = materials();
  for (const glow of [false, true]) {
    const list = labels.filter((l) => (l.style === 'poster') === glow);
    if (!list.length) continue;
    const geo = plane.clone();
    const rect = new Float32Array(list.length * 4);
    const mesh = new THREE.InstancedMesh(geo, glow ? m.glow : m.plain, list.length);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    list.forEach((l, i) => {
      q.setFromAxisAngle(up, l.ry);
      mtx.compose(new THREE.Vector3(l.x, l.y, l.z), q, new THREE.Vector3(l.w, l.h, 1));
      mesh.setMatrixAt(i, mtx);
      rect.set(cellFor(l.style, l.text), i * 4);
    });
    geo.setAttribute('aRect', new THREE.InstancedBufferAttribute(rect, 4));
    out.push(mesh);
  }
  return out;
}
