import * as THREE from 'three';
import { nightUniform } from './daynight';
import { cellOf, newPool, type CellPool } from './atlasCells';
import { retryLoad } from '../faultGuard';

/**
 * Beschriftungen und Schilder aus Textur-Atlanten: Straßenschilder, Hausnummern, Plakate (breit),
 * Verkehrszeichen und Absperrtafeln (quadratische Zellen, gezeichnet in `labelArt.ts` und `trafficSigns.ts`), Wegweiser und Geschäftsschilder.
 * Jede Zelle wird beim ersten Gebrauch gezeichnet; je Atlas und Leuchtart ein Draw-Call pro Chunk.
 */
export type ShopStyle = 'shopfood' | 'shopgun' | 'shopgarage' | 'shopdealer' | 'shopbarber';
/**
 * Text 'l', 'r', 's' = links, rechts, geradeaus bei `detour` (Umleitung), `turn` (vorgeschriebene Fahrtrichtung, auch kombiniert), `oneway` und `bake`;
 * `tafel`: Verkehrszeichen nach `src/bonn/zeichen.ts` („art:Aufschrift“), `zeiger`: roter Wegweiser für Fußgänger („l|r:Ziel:Entfernung“);
 * `guide`: Wegweiserzeile „Richtung:Ziel“; `motorway`: blaue Zeile der Schilderbrücke; `plate`: Zusatzzeichen mit freiem Text; `barrier`: Feld einer rot-weißen Schranke.
 */
export type LabelStyle = 'nostop' | 'noparking' | 'children' | 'street' | 'number' | 'poster' | 'speed' | 'work' | 'closed' | 'police' | 'warn' | 'andreas' | 'parking' | 'track' | 'ground' | 'detour' | 'accident' | 'yield' | 'priority' | 'roundabout' | 'crossing' | 'nocars' | 'turn' | 'keepright' | 'oneway' | 'dead' | 'zone' | 'living' | 'rightfirst' | 'narrow' | 'plate' | 'barrier' | 'bake' | 'guide' | 'motorway' | 'tafel' | 'zeiger' | 'weiser' | ShopStyle;
export interface Label { x: number; y: number; z: number; /** Blickrichtung der Vorderseite (Normale = sin, cos) */ ry: number; w: number; h: number; text: string; style: LabelStyle; /** Kennung des Schildermasts (`Collider.sign`): verschwindet, wenn er umgefahren wird */ sign?: number }

export type AtlasName = 'wide' | 'sq' | 'shop' | 'guide' | 'tafel' | 'weiser';
interface Atlas { cw: number; ch: number; cols: number; rows: number; /** Zeichenfläche eines Felds */ ctx: CanvasRenderingContext2D | null; tex: THREE.DataTexture | null; pool: CellPool }
const ATLAS: Record<AtlasName, Atlas> = {
  wide: { cw: 256, ch: 32, cols: 8, rows: 32, ctx: null, tex: null, pool: newPool(8 * 32) },
  sq: { cw: 256, ch: 256, cols: 8, rows: 8, ctx: null, tex: null, pool: newPool(8 * 8) },
  shop: { cw: 256, ch: 64, cols: 4, rows: 16, ctx: null, tex: null, pool: newPool(4 * 16) },
  guide: { cw: 512, ch: 80, cols: 2, rows: 24, ctx: null, tex: null, pool: newPool(2 * 24) },
  tafel: { cw: 192, ch: 192, cols: 8, rows: 12, ctx: null, tex: null, pool: newPool(8 * 12) }, // Verkehrszeichen und Haltestellen in Bonn, erst dort angelegt
  weiser: { cw: 384, ch: 256, cols: 5, rows: 8, ctx: null, tex: null, pool: newPool(5 * 8) }, // Vorwegweiser und Autobahntafeln
};

const atlasOf = (s: LabelStyle): AtlasName => (s === 'street' || s === 'number' || s === 'poster' ? 'wide' : s.startsWith('shop') ? 'shop' : s === 'guide' || s === 'motorway' || s === 'zeiger' ? 'guide' : s === 'tafel' || s === 'weiser' ? s : 'sq');
/** Schilder mit grauer Rückseite (einseitig bedruckt); die übrigen liest man von beiden Seiten. */
const ONE_SIDED = new Set<LabelStyle>(['nostop', 'noparking', 'children', 'speed', 'work', 'closed', 'police', 'warn', 'parking', 'detour', 'accident', 'yield', 'priority', 'roundabout', 'crossing', 'nocars', 'turn', 'keepright', 'oneway', 'dead', 'zone', 'living', 'rightfirst', 'narrow', 'plate', 'guide', 'motorway', 'tafel', 'zeiger', 'weiser']);
/** Leuchtet nachts (Plakate, Geschäftsschilder). */
const glows = (s: LabelStyle) => s === 'poster' || s === 'motorway' || s.startsWith('shop');

function ensure(a: Atlas) {
  if (a.tex) return;
  const w = a.cw * a.cols, h = a.ch * a.rows, cell = document.createElement('canvas');
  cell.width = a.cw; cell.height = a.ch;
  a.ctx = cell.getContext('2d', { willReadFrequently: true })!;
  a.tex = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h);
  a.tex.colorSpace = THREE.SRGBColorSpace;
  a.tex.magFilter = THREE.LinearFilter; a.tex.minFilter = THREE.LinearMipmapLinearFilter; a.tex.generateMipmaps = true;
  a.tex.anisotropy = 4;
}
/** Zeichnet ein Feld und meldet nur dessen Zeilen an: Den ganzen Atlas (bis 16 MB) zu übertragen hielt das Bild beim Fahren je neuem Schild bis zu 100 ms an. */
function paintCell(a: Atlas, col: number, row: number, style: LabelStyle, text: string) {
  art!.paint(a.ctx!, atlasOf(style), style, text, 0, 0, a.cw, a.ch);
  const from = a.ctx!.getImageData(0, 0, a.cw, a.ch).data, to = a.tex!.image.data as Uint8Array, w = a.cw * a.cols, n = a.cw * 4;
  for (let j = 0; j < a.ch; j++) { // Bildzeilen liegen in der Textur von unten nach oben
    const at = ((a.rows * a.ch - 1 - row * a.ch - j) * w + col * a.cw) * 4;
    to.set(from.subarray(j * n, (j + 1) * n), at);
    a.tex!.addUpdateRange(at, n);
  }
  a.tex!.needsUpdate = true;
}

/** Zeichner der Schilder (`labelArt.ts`), nachgeladen: Felder, die vorher gebraucht werden, holt `late` nach. */
let art: typeof import('./labelArt') | null = null, artLoad: Promise<void> | null = null;
const late: (() => void)[] = [];
const loadArt = () => artLoad ??= retryLoad(() => import('./labelArt')).then((m) => { art = m; for (const f of late.splice(0)) f(); }).catch(() => { artLoad = null; });
/** Zelle für (Stil, Text) im Atlas; zeichnet sie beim ersten Zugriff. Gibt (u, v, du, dv) zurück. */
function cellFor(style: LabelStyle, text: string): [number, number, number, number] {
  const a = ATLAS[atlasOf(style)];
  ensure(a);
  const key = `${style}|${text}`;
  const { idx, fresh } = cellOf(a.pool, key);
  if (fresh) {
    const paint = () => paintCell(a, idx % a.cols, Math.floor(idx / a.cols), style, text);
    if (art) paint();
    else { late.push(() => { if (a.pool.owner[idx] === key) paint(); }); void loadArt(); }
  }
  return [(idx % a.cols) / a.cols, 1 - (Math.floor(idx / a.cols) + 1) / a.rows, 1 / a.cols, 1 / a.rows];
}

const matCache = new Map<string, THREE.MeshLambertMaterial>();
function materialFor(an: AtlasName, glow: boolean) {
  const key = `${an}${glow ? '-glow' : ''}`;
  let m = matCache.get(key);
  if (m) return m;
  const a = ATLAS[an];
  ensure(a);
  m = new THREE.MeshLambertMaterial({ map: a.tex, side: THREE.DoubleSide, alphaTest: 0.4 });
  if (glow) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = a.tex; }
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aRect;\nvarying vec4 vRect;\nvarying vec2 vSign;')
      // Leuchtbild mit denselben Atlas-Koordinaten, sonst leuchtet nachts der ganze Atlas gestaucht auf dem Schild
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvRect = vec4(aRect.xyz, abs(aRect.w));\nvMapUv = uv * vRect.zw + vRect.xy;\nvSign = vec2(step(aRect.w, 0.0), 1.0 - abs(normalize(instanceMatrix[2].xyz).y));\n#ifdef USE_EMISSIVEMAP\nvEmissiveMapUv = vMapUv;\n#endif');
    // Rückseite: Schrift innerhalb des Atlasfelds zurückspiegeln, sonst liest man sie von hinten spiegelverkehrt
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vRect;\nvarying vec2 vSign;\nvec2 labelUv(vec2 u) { return gl_FrontFacing || vSign.x > 0.5 ? u : vec2(2.0 * vRect.x + vRect.z - u.x, u.y); }')
      .replace('#include <map_fragment>', '#ifdef USE_MAP\nvec4 signTex = texture2D(map, labelUv(vMapUv));\nif (vSign.x > 0.5 && !gl_FrontFacing) {\nvec2 sq = (vMapUv - vRect.xy) / vRect.zw;\nfloat rail = max(1.0 - smoothstep(0.022, 0.03, abs(sq.y - 0.3)), 1.0 - smoothstep(0.022, 0.03, abs(sq.y - 0.7)));\nsignTex.rgb = mix(vec3(0.3, 0.32, 0.34), vec3(0.42, 0.44, 0.46), rail) * (1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.02, abs(abs(sq.y - 0.5) - 0.236)))) * (0.92 + 0.1 * sq.y);\n}\ndiffuseColor *= signTex;\n#endif')
      .replace('#include <emissivemap_fragment>', '#ifdef USE_EMISSIVEMAP\ntotalEmissiveRadiance *= texture2D(emissiveMap, labelUv(vEmissiveMapUv)).rgb;\n#endif');
    if (!glow) { // Reflexfolie: Schilder bleiben nachts lesbar (Bodenschrift und Rückseiten nicht), auf Abstand schwächer
      shader.uniforms.uNight = nightUniform;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;')
        .replace('#ifdef USE_EMISSIVEMAP', `if (gl_FrontFacing || vSign.x < 0.5) totalEmissiveRadiance += diffuseColor.rgb * uNight * vSign.y * mix(0.34, 0.12, smoothstep(15.0, 90.0, length(vViewPosition)));\n#ifdef USE_EMISSIVEMAP`);
    } else {
      shader.uniforms.uNight = nightUniform;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uNight;')
        .replace('labelUv(vEmissiveMapUv)).rgb;\n#endif', 'labelUv(vEmissiveMapUv)).rgb;\n#endif\ntotalEmissiveRadiance *= (0.12 + uNight * 0.5);');
    }
  };
  m.customProgramCacheKey = () => `gta-label${glow ? '-glow' : ''}`; // ein Programm für alle Atlanten: Nur die Textur unterscheidet sie
  matCache.set(key, m);
  return m;
}

const plane = new THREE.PlaneGeometry(1, 1);
const UP = new THREE.Vector3(0, 1, 0), FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

/** Schilder stehen; Bodenschrift (`ground`) liegt flach mit der Oberkante in Blickrichtung `ry + π`. */
export function labelRotation(l: Pick<Label, 'ry' | 'style'>, q = new THREE.Quaternion()) {
  q.setFromAxisAngle(UP, l.ry);
  return l.style === 'ground' ? q.multiply(FLAT) : q;
}

/** Baut die Schild-Meshes (gruppiert nach Atlas und Leuchtart). Ohne DOM (Tests) leer. */
export function buildLabelMeshes(labels: Label[]): THREE.InstancedMesh[] {
  const out: THREE.InstancedMesh[] = [];
  if (typeof document === 'undefined') return out;
  for (const an of Object.keys(ATLAS) as AtlasName[]) {
    for (const glow of [false, true]) {
      const list = labels.filter((l) => atlasOf(l.style) === an && glows(l.style) === glow);
      if (!list.length) continue;
      const geo = plane.clone();
      const rect = new Float32Array(list.length * 4);
      const mesh = new THREE.InstancedMesh(geo, materialFor(an, glow), list.length);
      const mtx = new THREE.Matrix4(), q = new THREE.Quaternion();
      list.forEach((l, i) => {
        labelRotation(l, q);
        mtx.compose(new THREE.Vector3(l.x, l.y, l.z), q, new THREE.Vector3(l.w, l.h, 1));
        mesh.setMatrixAt(i, mtx);
        const cell = cellFor(l.style, l.text);
        if (ONE_SIDED.has(l.style)) cell[3] = -cell[3]; // Vorzeichen der Höhe = graue Rückseite (Shader)
        rect.set(cell, i * 4);
      });
      geo.setAttribute('aRect', new THREE.InstancedBufferAttribute(rect, 4));
      if (list.some((l) => l.sign !== undefined)) mesh.userData.signs = list.map((l) => l.sign ?? -1); // je Instanz: Schildermast (ChunkManager.smashProps)
      out.push(mesh);
    }
  }
  return out;
}
