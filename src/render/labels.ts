import * as THREE from 'three';
import { nightUniform } from './daynight';

/**
 * Beschriftungen und Schilder aus Textur-Atlanten: Straßenschilder, Hausnummern, Plakate (breit),
 * Verkehrszeichen (quadratisch: Tempo, Baustelle, Verbot, Stopp, Warnung) und Geschäftsschilder.
 * Jede Zelle wird beim ersten Gebrauch gezeichnet; je Atlas und Leuchtart ein Draw-Call pro Chunk.
 */
export type ShopStyle = 'shopfood' | 'shopgun' | 'shopgarage' | 'shopdealer';
/** `detour`: gelbes Umleitungsschild, Text 'l', 'r' oder 's' = Pfeil links, rechts, geradeaus; `accident`: Warndreieck mit Zusatz „Unfall“. */
export type LabelStyle = 'street' | 'number' | 'poster' | 'speed' | 'work' | 'closed' | 'police' | 'warn' | 'andreas' | 'parking' | 'track' | 'ground' | 'detour' | 'accident' | 'yield' | 'priority' | 'roundabout' | 'crossing' | ShopStyle;
export interface Label { x: number; y: number; z: number; /** Blickrichtung der Vorderseite (Normale = sin, cos) */ ry: number; w: number; h: number; text: string; style: LabelStyle; /** Kennung des Schildermasts (`Collider.sign`): verschwindet, wenn er umgefahren wird */ sign?: number }

type AtlasName = 'wide' | 'sq' | 'shop';
interface Atlas { cw: number; ch: number; cols: number; rows: number; canvas: HTMLCanvasElement | null; ctx: CanvasRenderingContext2D | null; tex: THREE.CanvasTexture | null; cells: Map<string, number> }
const ATLAS: Record<AtlasName, Atlas> = {
  wide: { cw: 256, ch: 32, cols: 8, rows: 32, canvas: null, ctx: null, tex: null, cells: new Map() },
  sq: { cw: 128, ch: 128, cols: 8, rows: 8, canvas: null, ctx: null, tex: null, cells: new Map() },
  shop: { cw: 256, ch: 64, cols: 4, rows: 16, canvas: null, ctx: null, tex: null, cells: new Map() },
};
const POSTER_BG = ['#c0392b', '#2471a3', '#1e8449', '#b9770e', '#7d3c98', '#17202a', '#d35400'];

const atlasOf = (s: LabelStyle): AtlasName => (s === 'street' || s === 'number' || s === 'poster' ? 'wide' : s.startsWith('shop') ? 'shop' : 'sq');
/** Leuchtet nachts (Plakate, Geschäftsschilder). */
const glows = (s: LabelStyle) => s === 'poster' || s.startsWith('shop');

function ensure(a: Atlas) {
  if (a.canvas) return;
  a.canvas = document.createElement('canvas');
  a.canvas.width = a.cw * a.cols; a.canvas.height = a.ch * a.rows;
  a.ctx = a.canvas.getContext('2d')!;
  a.tex = new THREE.CanvasTexture(a.canvas);
  a.tex.colorSpace = THREE.SRGBColorSpace;
  a.tex.anisotropy = 4;
}

const hashStr = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };

type Ctx = CanvasRenderingContext2D;
const poly = (c: Ctx, pts: [number, number][]) => { c.beginPath(); pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath(); };

/** Dreiecksschild (Spitze oben): weiß mit rotem Rand; Inhalt zeichnet `inner` (Koordinaten 0..128). */
function triangleSign(c: Ctx, x: number, y: number, inner: (c: Ctx) => void) {
  c.save(); c.translate(x, y);
  poly(c, [[64, 6], [124, 114], [4, 114]]); c.fillStyle = '#c4281c'; c.fill();
  poly(c, [[64, 26], [106, 104], [22, 104]]); c.fillStyle = '#fbfbf4'; c.fill();
  c.lineJoin = 'round';
  inner(c);
  c.restore();
}

function drawSquare(c: Ctx, style: LabelStyle, text: string, x: number, y: number) {
  const cx = x + 64, cy = y + 64;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (style === 'speed') { // Tempolimit: weiße Scheibe, roter Ring
    c.beginPath(); c.arc(cx, cy, 60, 0, Math.PI * 2); c.fillStyle = '#c4281c'; c.fill();
    c.beginPath(); c.arc(cx, cy, 44, 0, Math.PI * 2); c.fillStyle = '#fbfbf4'; c.fill();
    c.fillStyle = '#15171a'; c.font = `800 ${text.length > 2 ? 40 : 54}px sans-serif`; c.fillText(text, cx, cy + 3, 76);
  } else if (style === 'ground' && text.startsWith('arrow:')) { // Richtungspfeil auf der Fahrspur (l/s/r, world/roadMarks.ts); Zelle wird auf 1,5 × 5 m gestreckt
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
  } else if (style === 'yield') { // Vorfahrt achten: Dreieck mit der Spitze unten, roter Rand
    poly(c, [[x + 3, y + 16], [x + 125, y + 16], [cx, y + 124]]); c.fillStyle = '#c4281c'; c.fill();
    poly(c, [[x + 28, y + 33], [x + 100, y + 33], [cx, y + 98]]); c.fillStyle = '#fbfbf4'; c.fill();
  } else if (style === 'priority') { // Vorfahrtstraße: gelbe Raute mit weißem und schwarzem Rand
    const dia = (r: number, col: string) => { poly(c, [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]]); c.fillStyle = col; c.fill(); };
    c.lineJoin = 'round'; dia(62, '#15171a'); dia(58, '#fbfbf4'); dia(46, '#15171a'); dia(43, '#f2c200');
  } else if (style === 'roundabout') { // Kreisverkehr: blaue Scheibe, drei weiße Pfeile im Kreis
    c.beginPath(); c.arc(cx, cy, 61, 0, Math.PI * 2); c.fillStyle = '#fbfbf4'; c.fill();
    c.beginPath(); c.arc(cx, cy, 56, 0, Math.PI * 2); c.fillStyle = '#1f5fbf'; c.fill();
    c.strokeStyle = '#fbfbf4'; c.fillStyle = '#fbfbf4'; c.lineWidth = 9; c.lineCap = 'butt';
    for (let k = 0; k < 3; k++) {
      const a0 = -Math.PI / 2 + k * (Math.PI * 2 / 3), a1 = a0 + 1.55; // Uhrzeigersinn
      c.beginPath(); c.arc(cx, cy, 30, a0, a1); c.stroke();
      const hx = cx + Math.cos(a1) * 30, hz = cy + Math.sin(a1) * 30, tx = -Math.sin(a1), tz = Math.cos(a1), nx = Math.cos(a1), nz = Math.sin(a1);
      poly(c, [[hx + tx * 17, hz + tz * 17], [hx + nx * 15, hz + nz * 15], [hx - nx * 15, hz - nz * 15]]); c.fill();
    }
  } else if (style === 'crossing') { // Fußgängerüberweg: blaues Quadrat, weißes Dreieck, Fußgänger
    c.fillStyle = '#fbfbf4'; c.fillRect(x + 3, y + 3, 122, 122); c.fillStyle = '#1f5fbf'; c.fillRect(x + 8, y + 8, 112, 112);
    poly(c, [[cx, y + 22], [x + 108, y + 100], [x + 20, y + 100]]); c.fillStyle = '#fbfbf4'; c.fill();
    c.fillStyle = '#15171a'; c.strokeStyle = '#15171a'; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.arc(cx - 2, y + 54, 6, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(cx - 2, y + 62); c.lineTo(cx - 6, y + 80); c.lineTo(cx - 14, y + 94); c.moveTo(cx - 6, y + 80); c.lineTo(cx + 3, y + 94); c.moveTo(cx - 2, y + 66); c.lineTo(cx + 12, y + 76); c.stroke();
    c.fillStyle = '#15171a'; c.fillRect(x + 30, y + 108, 68, 5);
  } else if (style === 'parking') { // blaues Parkplatzschild mit weißem P
    c.fillStyle = '#fbfbf4'; c.fillRect(x + 4, y + 4, 120, 120);
    c.fillStyle = '#1f5fbf'; c.fillRect(x + 10, y + 10, 108, 108);
    c.fillStyle = '#fbfbf4'; c.font = '800 88px sans-serif'; c.fillText('P', cx, cy + 5);
  } else if (style === 'andreas') { // Andreaskreuz: zwei gekreuzte weiße Balken mit rotem Rand (Bahnübergang)
    c.save(); c.translate(cx, cy);
    for (const ang of [Math.PI / 4, -Math.PI / 4]) {
      c.rotate(ang); c.fillStyle = '#c4281c'; c.fillRect(-62, -15, 124, 30); c.fillStyle = '#fbfbf4'; c.fillRect(-58, -11, 116, 22); c.rotate(-ang);
    }
    c.fillStyle = '#fbfbf4'; c.fillRect(-9, -9, 18, 18); // Mitte ohne Rahmenlinien
    c.restore();
  } else if (style === 'closed') { // Einfahrt verboten: roter Kreis mit weißem Balken
    c.beginPath(); c.arc(cx, cy, 60, 0, Math.PI * 2); c.fillStyle = '#c4281c'; c.fill();
    c.fillStyle = '#fbfbf4'; c.fillRect(cx - 40, cy - 9, 80, 18);
  } else if (style === 'police') { // Achteck: STOPP / POLIZEI
    const pts: [number, number][] = []; for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + (k * Math.PI) / 4; pts.push([cx + Math.cos(a) * 62, cy + Math.sin(a) * 62]); }
    poly(c, pts); c.fillStyle = '#fbfbf4'; c.fill();
    const pts2 = pts.map(([px, py]) => [cx + (px - cx) * 0.9, cy + (py - cy) * 0.9] as [number, number]);
    poly(c, pts2); c.fillStyle = '#b3261e'; c.fill();
    c.fillStyle = '#fbfbf4'; c.font = '800 36px sans-serif'; c.fillText('STOPP', cx, cy - 8, 92);
    c.fillStyle = '#9fc4ff'; c.font = '700 17px sans-serif'; c.fillText('POLIZEI', cx, cy + 24, 86);
  } else if (style === 'detour') { // Umleitung: gelbe Tafel, schwarzer Rand, Schrift und Pfeil
    c.fillStyle = '#15171a'; c.fillRect(x + 4, y + 14, 120, 100);
    c.fillStyle = '#f2c200'; c.fillRect(x + 9, y + 19, 110, 90);
    c.fillStyle = '#15171a'; c.font = '800 21px sans-serif'; c.fillText('UMLEITUNG', cx, y + 38, 104);
    c.save(); c.translate(cx, y + 76); c.rotate(text === 'l' ? Math.PI : text === 's' ? -Math.PI / 2 : 0);
    c.fillRect(-30, -7, 38, 14); poly(c, [[6, -19], [32, 0], [6, 19]]); c.fill(); // Pfeil nach rechts, gedreht
    c.restore();
  } else if (style === 'accident') { // Gefahrstelle mit Zusatzschild „Unfall“
    c.save(); c.translate(x + 18, y); c.scale(0.72, 0.72); triangleSign(c, 0, 0, (k) => { k.fillStyle = '#15171a'; k.fillRect(60, 46, 9, 34); k.beginPath(); k.arc(64.5, 92, 5.5, 0, Math.PI * 2); k.fill(); }); c.restore();
    c.fillStyle = '#15171a'; c.fillRect(x + 14, y + 88, 100, 36);
    c.fillStyle = '#fbfbf4'; c.fillRect(x + 17, y + 91, 94, 30);
    c.fillStyle = '#15171a'; c.font = '800 21px sans-serif'; c.fillText('UNFALL', cx, y + 107, 88);
  } else if (style === 'warn') { // Gefahrstelle: Dreieck mit Ausrufezeichen
    triangleSign(c, x, y, (k) => { k.fillStyle = '#15171a'; k.fillRect(60, 46, 9, 34); k.beginPath(); k.arc(64.5, 92, 5.5, 0, Math.PI * 2); k.fill(); });
  } else { // work: Baustelle, Arbeiter mit Schaufel
    triangleSign(c, x, y, (k) => {
      k.fillStyle = '#15171a'; k.strokeStyle = '#15171a'; k.lineWidth = 4.5;
      k.beginPath(); k.arc(58, 52, 6, 0, Math.PI * 2); k.fill(); // Kopf
      k.beginPath(); k.moveTo(58, 59); k.lineTo(54, 80); k.lineTo(44, 98); k.moveTo(54, 80); k.lineTo(63, 98); k.stroke(); // Körper und Beine
      k.beginPath(); k.moveTo(58, 62); k.lineTo(74, 74); k.stroke(); // Arm
      k.lineWidth = 3.5; k.beginPath(); k.moveTo(70, 70); k.lineTo(84, 96); k.stroke(); // Stiel
      poly(k, [[78, 96], [92, 96], [88, 104], [74, 104]]); k.fill(); // Schaufel
      poly(k, [[86, 96], [112, 96], [100, 84]]); k.fill(); // Erdhaufen
    });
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
  let idx = a.cells.get(key);
  if (idx === undefined) {
    idx = a.cells.size % (a.cols * a.rows);
    a.cells.set(key, idx);
    const c = a.ctx!, x = (idx % a.cols) * a.cw, y = Math.floor(idx / a.cols) * a.ch;
    c.save();
    c.beginPath(); c.rect(x, y, a.cw, a.ch); c.clip();
    c.clearRect(x, y, a.cw, a.ch);
    const an = atlasOf(style);
    if (an === 'sq') drawSquare(c, style, text, x, y);
    else if (an === 'shop') drawShop(c, style, text, x, y);
    else {
      const CW = a.cw, CH = a.ch;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      if (style === 'street') {
        c.fillStyle = '#143f78'; c.fillRect(x, y, CW, CH);
        c.strokeStyle = '#f2f2ec'; c.lineWidth = 3; c.strokeRect(x + 3, y + 3, CW - 6, CH - 6);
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
    }
    c.restore();
    a.tex!.needsUpdate = true;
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
      .replace('#include <common>', '#include <common>\nattribute vec4 aRect;\nvarying vec4 vRect;')
      // Leuchtbild mit denselben Atlas-Koordinaten, sonst leuchtet nachts der ganze Atlas gestaucht auf dem Schild
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvRect = aRect;\nvMapUv = uv * aRect.zw + aRect.xy;\n#ifdef USE_EMISSIVEMAP\nvEmissiveMapUv = vMapUv;\n#endif');
    // Rückseite: Schrift innerhalb des Atlasfelds zurückspiegeln, sonst liest man sie von hinten spiegelverkehrt
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vRect;\nvec2 labelUv(vec2 u) { return gl_FrontFacing ? u : vec2(2.0 * vRect.x + vRect.z - u.x, u.y); }')
      .replace('#include <map_fragment>', '#ifdef USE_MAP\ndiffuseColor *= texture2D(map, labelUv(vMapUv));\n#endif')
      .replace('#include <emissivemap_fragment>', '#ifdef USE_EMISSIVEMAP\ntotalEmissiveRadiance *= texture2D(emissiveMap, labelUv(vEmissiveMapUv)).rgb;\n#endif');
    if (glow) {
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
  for (const an of ['wide', 'sq', 'shop'] as AtlasName[]) {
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
        rect.set(cellFor(l.style, l.text), i * 4);
      });
      geo.setAttribute('aRect', new THREE.InstancedBufferAttribute(rect, 4));
      if (list.some((l) => l.sign !== undefined)) mesh.userData.signs = list.map((l) => l.sign ?? -1); // je Instanz: Schildermast (ChunkManager.smashProps)
      out.push(mesh);
    }
  }
  return out;
}
