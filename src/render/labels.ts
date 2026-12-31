import * as THREE from 'three';
import { nightUniform } from './daynight';
import { SIGNS, SIGN_FONT, drawGuide, plate } from './trafficSigns';
import { posterLook } from './posterLook';
import { cellOf, newPool, type CellPool } from './atlasCells';

/**
 * Beschriftungen und Schilder aus Textur-Atlanten: Straßenschilder, Hausnummern, Plakate (breit),
 * Verkehrszeichen und Absperrtafeln (quadratische Zellen, gezeichnet in `trafficSigns.ts`), Wegweiser und Geschäftsschilder.
 * Jede Zelle wird beim ersten Gebrauch gezeichnet; je Atlas und Leuchtart ein Draw-Call pro Chunk.
 */
export type ShopStyle = 'shopfood' | 'shopgun' | 'shopgarage' | 'shopdealer' | 'shoprail';
/**
 * Text 'l', 'r', 's' = links, rechts, geradeaus bei `detour` (Umleitung), `turn` (vorgeschriebene Fahrtrichtung, auch kombiniert), `oneway` und `bake`;
 * `guide`: Wegweiserzeile „Richtung:Ziel“; `plate`: Zusatzzeichen mit freiem Text; `barrier`: Feld einer rot-weißen Schranke.
 */
export type LabelStyle = 'street' | 'number' | 'poster' | 'speed' | 'work' | 'closed' | 'police' | 'warn' | 'andreas' | 'parking' | 'track' | 'ground' | 'detour' | 'accident' | 'yield' | 'priority' | 'roundabout' | 'crossing' | 'nocars' | 'turn' | 'keepright' | 'oneway' | 'dead' | 'zone' | 'living' | 'rightfirst' | 'narrow' | 'plate' | 'barrier' | 'bake' | 'guide' | ShopStyle;
export interface Label { x: number; y: number; z: number; /** Blickrichtung der Vorderseite (Normale = sin, cos) */ ry: number; w: number; h: number; text: string; style: LabelStyle; /** Kennung des Schildermasts (`Collider.sign`): verschwindet, wenn er umgefahren wird */ sign?: number }

type AtlasName = 'wide' | 'sq' | 'shop' | 'guide';
interface Atlas { cw: number; ch: number; cols: number; rows: number; canvas: HTMLCanvasElement | null; ctx: CanvasRenderingContext2D | null; tex: THREE.CanvasTexture | null; pool: CellPool; /** Neu gezeichnete, noch nicht hochgeladene Zellen. */ dirty: Set<number>; live: boolean }
const ATLAS: Record<AtlasName, Atlas> = {
  wide: { cw: 256, ch: 32, cols: 8, rows: 32, canvas: null, ctx: null, tex: null, pool: newPool(8 * 32), dirty: new Set(), live: false },
  sq: { cw: 256, ch: 256, cols: 8, rows: 8, canvas: null, ctx: null, tex: null, pool: newPool(8 * 8), dirty: new Set(), live: false },
  shop: { cw: 256, ch: 64, cols: 4, rows: 16, canvas: null, ctx: null, tex: null, pool: newPool(4 * 16), dirty: new Set(), live: false },
  guide: { cw: 512, ch: 80, cols: 2, rows: 24, canvas: null, ctx: null, tex: null, pool: newPool(2 * 24), dirty: new Set(), live: false },
};

const atlasOf = (s: LabelStyle): AtlasName => (s === 'street' || s === 'number' || s === 'poster' ? 'wide' : s.startsWith('shop') ? 'shop' : s === 'guide' ? 'guide' : 'sq');
/** Schilder mit grauer Rückseite (einseitig bedruckt); die übrigen liest man von beiden Seiten. */
const ONE_SIDED = new Set<LabelStyle>(['speed', 'work', 'closed', 'police', 'warn', 'parking', 'detour', 'accident', 'yield', 'priority', 'roundabout', 'crossing', 'nocars', 'turn', 'keepright', 'oneway', 'dead', 'zone', 'living', 'rightfirst', 'narrow', 'plate', 'guide']);
/** Leuchtet nachts (Plakate, Geschäftsschilder). */
const glows = (s: LabelStyle) => s === 'poster' || s.startsWith('shop');

function ensure(a: Atlas) {
  if (a.canvas) return;
  a.canvas = document.createElement('canvas');
  a.canvas.width = a.cw * a.cols; a.canvas.height = a.ch * a.rows;
  a.ctx = a.canvas.getContext('2d', { willReadFrequently: true })!; // im Hauptspeicher: Hochladen ohne Umweg über die Grafikkarte
  a.tex = new THREE.CanvasTexture(a.canvas);
  a.tex.colorSpace = THREE.SRGBColorSpace;
  a.tex.anisotropy = 4;
}

const hashStr = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };

type Ctx = CanvasRenderingContext2D;
const poly = (c: Ctx, pts: [number, number][]) => { c.beginPath(); pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath(); };

function drawSquare(c: Ctx, style: LabelStyle, text: string, x: number, y: number) {
  const cx = x + 64, cy = y + 64;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (SIGNS[style]) SIGNS[style](c, text);
  else if (style === 'ground' && text.startsWith('arrow:')) { // Richtungspfeil auf der Fahrspur (l/s/r, world/roadMarks.ts); Zelle wird auf 1,5 × 5 m gestreckt
    const t = text.slice(6);
    c.fillStyle = c.strokeStyle = '#e6e4dc'; c.lineWidth = 20;
    c.beginPath(); c.moveTo(cx, y + 128); c.lineTo(cx, y + (t.includes('s') ? 46 : 70)); c.stroke();
    if (t.includes('s')) { poly(c, [[cx - 30, y + 50], [cx, y + 4], [cx + 30, y + 50]]); c.fill(); }
    for (const [ch, k] of [['l', -1], ['r', 1]] as const) if (t.includes(ch)) {
      c.beginPath(); c.moveTo(cx, y + 78); c.lineTo(cx + k * 34, y + 40); c.stroke();
      poly(c, [[cx + k * 18, y + 25], [cx + k * 56, y + 16], [cx + k * 50, y + 55]]); c.fill();
    }
  } else if (style === 'ground') { // flach auf den Boden gemalte Schrift (Landeplatz-H, reservierte Stellfläche)
    const big = text.length === 1;
    c.fillStyle = big ? '#2b3a4a' : '#e8c64a'; c.font = `800 ${big ? 112 : 34}px sans-serif`; c.fillText(text, cx, cy + (big ? 7 : 2), 122);
  } else if (style === 'track') { // Gleisschild: dunkelblaue Tafel, „Gleis“ klein, Nummer groß
    c.fillStyle = '#fbfbf4'; c.fillRect(x + 4, y + 4, 120, 120);
    c.fillStyle = '#14305c'; c.fillRect(x + 9, y + 9, 110, 110);
    c.fillStyle = '#fbfbf4'; c.font = '700 22px sans-serif'; c.fillText('GLEIS', cx, y + 32, 96);
    c.font = '800 76px sans-serif'; c.fillText(text, cx, cy + 14, 90);
  } else if (style === 'andreas') { // Andreaskreuz: zwei gekreuzte weiße Balken mit rotem Rand (Bahnübergang)
    c.save(); c.translate(cx, cy);
    for (const ang of [Math.PI / 4, -Math.PI / 4]) {
      c.rotate(ang); c.fillStyle = '#c4281c'; c.fillRect(-62, -15, 124, 30); c.fillStyle = '#fbfbf4'; c.fillRect(-58, -11, 116, 22); c.rotate(-ang);
    }
    c.fillStyle = '#fbfbf4'; c.fillRect(-9, -9, 18, 18); // Mitte ohne Rahmenlinien
    c.restore();
  }
}

function drawShop(c: Ctx, style: LabelStyle, text: string, x: number, y: number) {
  const W = 256, H = 64;
  c.textAlign = 'left'; c.textBaseline = 'middle';
  const label = (col: string, size = 30, tx = 84) => { c.fillStyle = col; c.font = `800 ${size}px sans-serif`; c.fillText(text.toUpperCase(), x + tx, y + H / 2 + 2, W - tx - 8); };
  if (style === 'shopfood') { // rot-gelb, Burger
    c.fillStyle = '#c8321f'; c.fillRect(x, y, W, H);
    c.fillStyle = '#f2c200'; c.fillRect(x, y, W, 6); c.fillRect(x, y + H - 6, W, 6);
    c.fillStyle = '#e0a458'; c.beginPath(); c.ellipse(x + 40, y + 22, 24, 13, 0, Math.PI, 0); c.fill(); // Brötchen oben
    c.fillStyle = '#4fa03a'; c.fillRect(x + 14, y + 24, 52, 5);
    c.fillStyle = '#5a2e1a'; c.fillRect(x + 16, y + 29, 48, 8);
    c.fillStyle = '#f2c200'; poly(c, [[x + 14, y + 37], [x + 66, y + 37], [x + 58, y + 43], [x + 22, y + 43]]); c.fill();
    c.fillStyle = '#e0a458'; c.beginPath(); c.ellipse(x + 40, y + 47, 24, 7, 0, 0, Math.PI); c.fill(); // Brötchen unten
    label('#fff7d6', 27);
  } else if (style === 'shopgun') { // anthrazit, rotes Fadenkreuz
    c.fillStyle = '#23262b'; c.fillRect(x, y, W, H);
    c.strokeStyle = '#d03a2a'; c.lineWidth = 4; c.strokeRect(x + 3, y + 3, W - 6, H - 6);
    c.strokeStyle = '#d03a2a'; c.lineWidth = 4; c.beginPath(); c.arc(x + 40, y + 32, 19, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(x + 40, y + 6); c.lineTo(x + 40, y + 58); c.moveTo(x + 14, y + 32); c.lineTo(x + 66, y + 32); c.stroke();
    c.fillStyle = '#d03a2a'; c.beginPath(); c.arc(x + 40, y + 32, 4, 0, Math.PI * 2); c.fill();
    label('#f0e6d8', 25);
  } else if (style === 'shopgarage') { // blau mit Warnstreifen, Schraubenschlüssel
    c.fillStyle = '#1f5fbf'; c.fillRect(x, y, W, H);
    for (let k = -H; k < W; k += 22) { c.fillStyle = '#f2c200'; poly(c, [[x + k, y + H], [x + k + 11, y + H], [x + k + 23, y + H - 8], [x + k + 12, y + H - 8]]); c.fill(); poly(c, [[x + k, y], [x + k + 11, y], [x + k + 23, y + 8], [x + k + 12, y + 8]]); c.fill(); }
    c.save(); c.translate(x + 40, y + 32); c.rotate(-0.7);
    c.fillStyle = '#e8e8e4'; c.fillRect(-5, -22, 10, 44); c.beginPath(); c.arc(0, -24, 10, 0, Math.PI * 2); c.fill(); c.fillStyle = '#1f5fbf'; c.fillRect(-4, -36, 8, 12);
    c.beginPath(); c.arc(0, 24, 9, 0, Math.PI * 2); c.fillStyle = '#e8e8e4'; c.fill(); c.restore();
    label('#ffffff', 28);
  } else if (style === 'shoprail') { // Bahnhof: dunkelblau, Zug von vorn
    c.fillStyle = '#14305c'; c.fillRect(x, y, W, H);
    c.strokeStyle = '#f4f6fa'; c.lineWidth = 3; c.strokeRect(x + 3, y + 3, W - 6, H - 6);
    c.fillStyle = '#f4f6fa'; c.beginPath(); c.roundRect(x + 14, y + 10, 34, 38, 9); c.fill();
    c.fillStyle = '#14305c'; c.fillRect(x + 19, y + 17, 24, 12);
    for (const k of [22, 40]) { c.beginPath(); c.arc(x + k, y + 38, 3.4, 0, Math.PI * 2); c.fill(); }
    c.strokeStyle = '#f4f6fa'; c.lineWidth = 4; c.beginPath(); c.moveTo(x + 20, y + 48); c.lineTo(x + 14, y + 57); c.moveTo(x + 42, y + 48); c.lineTo(x + 48, y + 57); c.stroke();
    label('#ffffff', 27, 60);
  } else { // shopdealer: türkis, Auto
    const g = c.createLinearGradient(x, y, x, y + H); g.addColorStop(0, '#22c2b5'); g.addColorStop(1, '#127c78');
    c.fillStyle = g; c.fillRect(x, y, W, H);
    c.strokeStyle = '#f4fffe'; c.lineWidth = 3; c.strokeRect(x + 3, y + 3, W - 6, H - 6);
    c.fillStyle = '#f4fffe'; poly(c, [[x + 10, y + 40], [x + 16, y + 28], [x + 34, y + 24], [x + 50, y + 24], [x + 62, y + 32], [x + 72, y + 34], [x + 74, y + 42]]); c.fill();
    c.fillStyle = '#127c78'; c.beginPath(); c.arc(x + 28, y + 44, 8, 0, Math.PI * 2); c.arc(x + 58, y + 44, 8, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#f4fffe'; c.beginPath(); c.arc(x + 28, y + 44, 4, 0, Math.PI * 2); c.arc(x + 58, y + 44, 4, 0, Math.PI * 2); c.fill();
    label('#ffffff', 30);
  }
}

/** Zelle für (Stil, Text) im Atlas; zeichnet sie beim ersten Zugriff. Gibt (u, v, du, dv) zurück. */
function cellFor(style: LabelStyle, text: string): [number, number, number, number] {
  const a = ATLAS[atlasOf(style)];
  ensure(a);
  const key = `${style}|${text}`;
  const { idx, fresh } = cellOf(a.pool, key);
  if (fresh) {
    const c = a.ctx!, x = (idx % a.cols) * a.cw, y = Math.floor(idx / a.cols) * a.ch;
    c.save();
    c.beginPath(); c.rect(x, y, a.cw, a.ch); c.clip();
    c.clearRect(x, y, a.cw, a.ch);
    const an = atlasOf(style);
    if (an === 'sq') { c.translate(x, y); c.scale(a.cw / 128, a.ch / 128); drawSquare(c, style, text, 0, 0); }
    else if (an === 'guide') { c.translate(x, y); drawGuide(c, text, a.cw, a.ch); }
    else if (an === 'shop') drawShop(c, style, text, x, y);
    else {
      const CW = a.cw, CH = a.ch;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      if (style === 'street') {
        plate(c, x, y, CW, CH, 5, '#f4f4ee'); plate(c, x + 2, y + 2, CW - 4, CH - 4, 4, '#123c7c');
        c.fillStyle = '#f4f4ee'; c.font = `600 23px ${SIGN_FONT}`;
      } else if (style === 'number') {
        c.fillStyle = '#f2f1ea'; c.fillRect(x, y, CW, CH);
        c.strokeStyle = '#b3261e'; c.lineWidth = 3; c.strokeRect(x + 2, y + 2, CW - 4, CH - 4);
        c.fillStyle = '#16181a'; c.font = '800 24px sans-serif';
      } else {
        const look = posterLook(text, hashStr(text));
        c.fillStyle = look.bg; c.fillRect(x, y, CW, CH);
        c.fillStyle = 'rgba(255,255,255,.18)';
        if (look.stripes) for (let k = 0; k < CW; k += 24) c.fillRect(x + k, y, 10, CH);
        c.fillStyle = look.fg; c.font = '800 21px sans-serif';
      }
      c.fillText(text, x + CW / 2, y + CH / 2 + 1, CW - 12);
    }
    c.restore();
    a.dirty.add(idx);
  }
  return [(idx % a.cols) / a.cols, 1 - (Math.floor(idx / a.cols) + 1) / a.rows, 1 / a.cols, 1 / a.rows];
}

/** Je Bild vor dem Zeichnen: nur die neuen Zellen hochladen. Der ganze Atlas (bis 2048 × 2048) hielt das Bild sonst bei jedem neuen Schild rund 100 ms an. */
export function flushLabels(renderer: Pick<THREE.WebGLRenderer, 'initTexture' | 'copyTextureToTexture'>) {
  for (const a of Object.values(ATLAS)) {
    if (!a.dirty.size) continue;
    const tex = a.tex!, last = [...a.dirty].at(-1);
    if (!a.live || a.dirty.size > 40) { tex.needsUpdate = true; renderer.initTexture(tex); a.live = true; a.dirty.clear(); continue; }
    for (const idx of a.dirty) {
      const x = (idx % a.cols) * a.cw, y = Math.floor(idx / a.cols) * a.ch;
      const cell = { image: a.ctx!.getImageData(x, y, a.cw, a.ch) } as unknown as THREE.Texture;
      tex.generateMipmaps = idx === last; // Verkleinerungen erst nach der letzten Zelle
      renderer.copyTextureToTexture(cell, tex, null, new THREE.Vector2(x, a.canvas!.height - y - a.ch));
    }
    tex.generateMipmaps = true;
    a.dirty.clear();
  }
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
      .replace('#include <map_fragment>', '#ifdef USE_MAP\nvec4 signTex = texture2D(map, labelUv(vMapUv));\nif (vSign.x > 0.5 && !gl_FrontFacing) signTex.rgb = vec3(0.3, 0.32, 0.34);\ndiffuseColor *= signTex;\n#endif')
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
  m.customProgramCacheKey = () => `gta-label-${key}`;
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
  for (const an of ['wide', 'sq', 'shop', 'guide'] as AtlasName[]) {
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
