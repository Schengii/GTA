/**
 * Befahrbare Parkhäuser und Tiefgaragen in Bonn (nachgeladen nach den Bahnen): baut die nächste Anlage aus ihrem Plan (`garagenplan.ts`), öffnet dort Wand und Gelände (`loch` in `materials.ts`),
 * hebt die Schranken und meldet die belegten Stellplätze. Für Boden, Wände und Kamera hängt sie sich vor die U-Bahn-Stationen (`bonnTown.unten`). Das Licht steckt wie dort in den Farben.
 */
import * as THREE from 'three';
import type { Ray } from '../combat/hitbox';
import type { ChunkData } from '../world/city';
import { type Anlage, BREIT, DECKE, type Kiste, type Plan, TIEF, TORHOEHE, bodenAn, ebene, eingang, lokal, plane, steigung, stossAn, strahlAn, welt } from './garagenplan';
import daten from './garagen.json';
import { loch } from './materials';
import type { Unten } from './region';
import { Netz } from './station';

type P3 = readonly [number, number, number];
/** Wände, Decke, Boden, Fahrgasse, Markierung, Leuchten; je Ebene eine eigene Kennfarbe an Stützen und Sockel. */
const WAND = 0xd9d6cd, BETON = 0xa8a59d, BODEN = 0x77767a, GASSE = 0x68686d, STRICH = 0xe9e7df, LICHT = 0xfff4dc, STAHL = 0x9da3a8, GELB = 0xe6b41e, DUNKEL = 0x1a1c1f, KENN = [0x2f6db0, 0x3b9150, 0xd98a21, 0xb23a30, 0x7a4f9e];
/** Aufbauen, abbauen (m bis zum Tor) und Sichtweite der Schranken. */
const BAU = 75, AB = 115, NAH = 160;
const korn = (() => { const n = 128, d = new Uint8Array(n * n * 4); let z = 11; for (let i = 0; i < n * n; i++) { z = (z * 1103515245 + 12345) & 0x7fffffff; const v = 212 + ((z >> 16) % 44); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.4, 0.4); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; })();
const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }), bodenMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, map: korn });
const zufall = (a: number, b: number) => { const h = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return h - Math.floor(h); };

/** Schilder auf einem Blatt, eine Zeile je Schrift: weiß auf Grün (Ausfahrt), Blau (Ebene) oder Grau. */
class Tafeln {
  private zeilen: string[] = []; private g = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  zeile(t: string): readonly [number, number, number, number] { let n = this.zeilen.indexOf(t); if (n < 0) n = this.zeilen.push(t) - 1; return [0, 1 - (n + 1) / 16, 1, 1 - n / 16]; }
  bild(): THREE.Texture | null { const g = this.g; if (!g) return null; g.canvas.width = 512; g.canvas.height = 1024; this.zeilen.forEach((t, n) => { g.fillStyle = t.startsWith('Aus') ? '#1f7a3d' : t.startsWith('Ebene') ? '#1c4f9c' : '#33383c'; g.fillRect(0, n * 64, 512, 64); g.fillStyle = '#fff'; g.font = '600 42px "Segoe UI", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 256, n * 64 + 34, 490); }); const t = new THREE.CanvasTexture(g.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
}

/** Netze einer Anlage. */
export function baueGarage(p: Plan): THREE.Group {
  const o = [p.x, p.z] as const, wand = new Netz(o), boden = new Netz(o), bild = new Netz(o), tafeln = new Tafeln(), P = (u: number, w: number, y: number): P3 => { const [x, z] = welt(p, u, w); return [x, y, z]; };
  const flach = (n: Netz, u0: number, u1: number, w0: number, w1: number, y: (u: number, w: number) => number, farbe: number, l = 1) => n.viereck([P(u0, w0, y(u0, w0)), P(u1, w0, y(u1, w0)), P(u1, w1, y(u1, w1)), P(u0, w1, y(u0, w1))], farbe, l);
  const steil = (u0: number, w0: number, u1: number, w1: number, a: (u: number, w: number) => number, b: (u: number, w: number) => number, farbe: number, l0 = 0.8, l1 = 1) => wand.viereck([P(u0, w0, a(u0, w0)), P(u1, w1, a(u1, w1)), P(u1, w1, b(u1, w1)), P(u0, w0, b(u0, w0))], farbe, [l0, l0, l1, l1]);
  const kiste = (k: Kiste, farbe: number, l = 0.9) => { const y0 = () => k.y0, y1 = () => k.y1; steil(k.u0, k.w0, k.u1, k.w0, y0, y1, farbe, l * 0.85, l * 0.95); steil(k.u0, k.w1, k.u1, k.w1, y0, y1, farbe, l * 0.85, l * 0.95); steil(k.u0, k.w0, k.u0, k.w1, y0, y1, farbe, l * 0.75, l * 0.85); steil(k.u1, k.w0, k.u1, k.w1, y0, y1, farbe, l * 0.75, l * 0.85); flach(wand, k.u0, k.u1, k.w0, k.w1, y1, farbe, l); };
  const tafel = (u: number, w: number, y: number, h: number, du: number, dw: number, text: string) => { const b = h * 4, qu = dw, qw = -du; bild.viereck([P(u + (qu * b) / 2, w + (qw * b) / 2, y), P(u - (qu * b) / 2, w - (qw * b) / 2, y), P(u - (qu * b) / 2, w - (qw * b) / 2, y + h), P(u + (qu * b) / 2, w + (qw * b) / 2, y + h)], 0xffffff, 1, tafeln.zeile(text)); };
  const e0 = eingang(p), r = p.rampe, tief = p.art === 'tief';
  /** Rechteck ohne den Streifen der Rampe. */
  const ohneRampe = (f: (u0: number, u1: number, w0: number, w1: number) => void, loch: boolean) => { if (!r || !loch) { f(p.u0, p.u1, p.w0, p.w1); return; } if (r.u0 > p.u0) f(p.u0, r.u0, p.w0, p.w1); if (r.u1 < p.u1) f(r.u1, p.u1, p.w0, p.w1); f(r.u0, r.u1, p.w0, r.w0); f(r.u0, r.u1, r.w1, p.w1); };
  for (let k = 0; k < p.n; k++) {
    const y = ebene(p, k), yo = y + p.h - DECKE, kenn = KENN[(tief ? p.n - 1 - k : k) % KENN.length], name = `Ebene ${tief ? k - p.n : k}`;
    ohneRampe((a, b, c, d) => flach(boden, a, b, c, d, () => y, BODEN), !!r); // unter der untersten Rampe liegt kein sichtbarer Boden: dort steht die Rampe
    ohneRampe((a, b, c, d) => flach(boden, a, b, c, d, () => yo, BETON, 0.82), k < p.n - 1);
    if (k < p.n - 1 && r) for (const [a, b, c, d] of [[r.u0, r.w0, r.u1, r.w0], [r.u0, r.w1, r.u1, r.w1]]) steil(a, b, c, d, () => yo, () => y + p.h, BETON, 0.7, 0.7); // Stirn der Decke am Rampenloch
    // Außenwände: im Parkhaus Brüstung und Sturz mit freiem Blick, unter der Erde geschlossen
    const aussen = (u0: number, w0: number, u1: number, w1: number, offen: boolean) => { const f = (h: number) => () => y + h; steil(u0, w0, u1, w1, f(0), f(0.35), kenn, 0.75, 0.8); if (offen) { steil(u0, w0, u1, w1, f(0.35), f(1.05), WAND, 0.85, 0.95); steil(u0, w0, u1, w1, f(p.h - DECKE - 0.4), f(p.h), BETON, 0.8, 0.7); const l = Math.hypot(u1 - u0, w1 - w0), m = Math.max(1, Math.round(l / 5)); for (let i = 0; i <= m; i++) { const a = u0 + ((u1 - u0) * i) / m, b = w0 + ((w1 - w0) * i) / m; kiste({ u0: a - 0.15, u1: a + 0.15, w0: b - 0.15, w1: b + 0.15, y0: y, y1: yo }, BETON); } } else steil(u0, w0, u1, w1, f(0.35), f(p.h - DECKE), WAND, 0.85, 0.95); };
    const offen = !tief; aussen(p.u0, p.w0, p.u0, p.w1, offen); aussen(p.u1, p.w0, p.u1, p.w1, offen); aussen(p.u0, p.w1, p.u1, p.w1, offen);
    if (k === e0) { aussen(p.u0, p.w0, -p.tb, p.w0, false); aussen(p.tb, p.w0, p.u1, p.w0, false); steil(-p.tb, p.w0, p.tb, p.w0, () => y + TORHOEHE, () => yo, WAND); } else aussen(p.u0, p.w0, p.u1, p.w0, offen);
    // Fahrgassen: dunklerer Streifen, Pfeile, Leuchten darüber
    p.gassen.forEach(([a, b, c, d], i) => {
      const l = Math.hypot(c - a, d - b), tu = (c - a) / l, tw = (d - b) / l, q = i < 2 ? 2.7 : 2.4, R = (s0: number, s1: number, q0: number, q1: number, y: number, farbe: number, n: Netz, h = 1) => n.viereck([P(a + tu * s0 - tw * q0, b + tw * s0 + tu * q0, y), P(a + tu * s1 - tw * q0, b + tw * s1 + tu * q0, y), P(a + tu * s1 - tw * q1, b + tw * s1 + tu * q1, y), P(a + tu * s0 - tw * q1, b + tw * s0 + tu * q1, y)], farbe, h);
      if (i < 2) R(0, l, -q, q, y + 0.008, GASSE, boden); if (i > 1) return;
      for (let s = 3; s < l - 1; s += 5) { R(s - 0.75, s + 0.75, -0.09, 0.09, yo - 0.07, LICHT, wand, 1.4); R(s - 0.8, s + 0.8, -0.13, 0.13, yo - 0.05, STAHL, wand, 0.8); R(s - 1.8, s + 1.8, -1.6, 1.6, y + 0.012, 0x85858a, boden); }
      const vor = i ? -1 : 1; for (let s = 8; s < l - 6; s += 14) { R(s - 1, s + 0.4, -0.08, 0.08, y + 0.02, STRICH, wand); const m = s + (vor > 0 ? 0.4 : -1), z = m + vor * 1.1; wand.viereck([P(a + tu * m - tw * 0.38, b + tw * m + tu * 0.38, y + 0.02), P(a + tu * m + tw * 0.38, b + tw * m - tu * 0.38, y + 0.02), P(a + tu * z, b + tw * z, y + 0.02), P(a + tu * z, b + tw * z, y + 0.02)], STRICH); }
      for (const q of [-1.9, 1.9]) wand.stab(P(a - tw * q, b + tu * q, yo - 0.16), P(c - tw * q, d + tu * q, yo - 0.16), 0.045, i ? 0xb23a30 : STAHL); // Sprinkler- und Lüftungsrohr
      for (const e of [0.35, 0.7]) { const u = a + (c - a) * e, w = b + (d - b) * e; for (const s of [-1, 1]) tafel(u - tu * 0.03 * s, w - tw * 0.03 * s, yo - 0.42, 0.32, -tu * s, -tw * s, s === vor && !(e > 0.5) ? 'Ausfahrt' : name); }
    });
    for (const q of p.plaetze) if (q.k === k) { // Striche rechts und links, Radstopper hinten
      const qu = q.dw, qw = -q.du, H = TIEF / 2; for (const s of [-1, 1]) { const u = q.u + qu * s * (BREIT / 2), w = q.w + qw * s * (BREIT / 2); wand.viereck([P(u - q.du * H - qu * 0.05, w - q.dw * H - qw * 0.05, y + 0.014), P(u - q.du * H + qu * 0.05, w - q.dw * H + qw * 0.05, y + 0.014), P(u + q.du * H + qu * 0.05, w + q.dw * H + qw * 0.05, y + 0.014), P(u + q.du * H - qu * 0.05, w + q.dw * H - qw * 0.05, y + 0.014)], STRICH, 0.95); }
      const c = P(q.u - q.du * (H - 0.45), q.w - q.dw * (H - 0.45), y); const [t0, t1] = [P(0, 0, 0), P(qu, qw, 0)]; wand.kiste(c, [t1[0] - t0[0], t1[2] - t0[2]], 0.8, 0.07, 0.1, BETON);
    }
    for (const s of p.stuetzen) if (Math.abs(s.y0 - y) < 0.1) { kiste({ ...s, y0: y + 1.1 }, WAND); kiste({ ...s, u0: s.u0 - 0.01, u1: s.u1 + 0.01, w0: s.w0 - 0.01, w1: s.w1 + 0.01, y0: y, y1: y + 1.1 }, kenn); kiste({ ...s, u0: s.u0 - 0.02, u1: s.u1 + 0.02, w0: s.w0 - 0.02, w1: s.w1 + 0.02, y0: y + 0.3, y1: y + 0.5 }, GELB); }
  }
  if (r) { // Rampen mit Unterseite, Wände daneben
    const f = (k: number, d: number) => (u: number, w: number) => ebene(p, k) + (steigung(p, u, w) ?? 0) + d, quer = r.achse === 'u', enden = quer ? [[r.w0, p.w0], [r.w1, p.w1]] : [[r.u0, p.u0], [r.u1, p.u1]];
    for (let k = 0; k < p.n - 1; k++) {
      flach(boden, r.u0, r.u1, r.w0, r.w1, f(k, 0), BODEN, 0.95); if (k) flach(boden, r.u0, r.u1, r.w0, r.w1, f(k, -DECKE), BETON, 0.8);
      const mu = (r.u0 + r.u1) / 2, mw = (r.w0 + r.w1) / 2; for (let i = 0; i < 6; i++) { const a = r.von + ((r.bis - r.von) * (i + 0.2)) / 6, b = a + (r.bis - r.von) / 12, d = 0.05; if (quer) flach(wand, a, b, mw - d, mw + d, f(k, 0.015), STRICH); else flach(wand, mu - d, mu + d, a, b, f(k, 0.015), STRICH); }
      for (const [a, rand] of enden) for (const s of [-0.1, 0.1]) if (Math.abs(a - rand) > 0.2) { const g = [quer ? r.u0 : a + s, quer ? a + s : r.w0, quer ? r.u1 : a + s, quer ? a + s : r.w1] as const; steil(...g, f(k, -DECKE), f(k, 0.95), WAND); if (!quer || quer) steil(...g, f(k, 0.95), f(k, 1.02), GELB, 0.9, 0.9); }
    }
    const letzte = ebene(p, p.n - 1), z = quer ? [r.von, r.w0, r.von, r.w1] as const : [r.u0, r.von, r.u1, r.von] as const, z1 = quer ? [r.bis, r.w0, r.bis, r.w1] as const : [r.u0, r.bis, r.u1, r.bis] as const; steil(...z, () => letzte - DECKE, () => letzte + 1.05, WAND); steil(...z1, () => ebene(p, 0), () => ebene(p, 0) + p.h - DECKE, WAND); // Brüstung über dem Loch, Wand unter dem Ende
    for (const [a, rand] of enden) if (Math.abs(a - rand) > 0.2) { const g = [quer ? r.u0 : a, quer ? a : r.w0, quer ? r.u1 : a, quer ? a : r.w1] as const; steil(...g, () => ebene(p, 0), f(0, 0), WAND); steil(...g, () => letzte - DECKE, () => letzte + 1.05, WAND); }
  }
  // Zufahrt vom Tor in die Halle
  const f = (d: number) => (_: number, w: number) => p.y + ((ebene(p, e0) - p.y) * Math.max(0, w)) / (p.w0 || 1) + d, t = p.tb;
  flach(boden, -t, t, -0.05, p.w0, f(0.012), GASSE); if (tief) flach(boden, -t, t, 0.05, p.w0, f(TORHOEHE), BETON, 0.8); for (const s of [-t, t]) { steil(s, 0, s, p.w0, f(0), f(0.35), GELB, 0.8, 0.85); steil(s, 0, s, p.w0, f(0.35), f(TORHOEHE), WAND, 0.85, 0.95); }
  if (tief) { for (let w = 2; w < p.w0; w += 4) for (const u of t > 2 ? [-1.7, 1.7] : [0]) wand.viereck([P(u - 0.6, w, f(TORHOEHE - 0.03)(0, w)), P(u + 0.6, w, f(TORHOEHE - 0.03)(0, w)), P(u + 0.6, w + 0.16, f(TORHOEHE - 0.03)(0, w + 0.16)), P(u - 0.6, w + 0.16, f(TORHOEHE - 0.03)(0, w + 0.16))], LICHT, 1.4); if (t > 2) flach(wand, -0.06, 0.06, 0.3, p.w0, f(0.02), STRICH); }
  if (t > 2) kiste({ u0: -0.2, u1: 0.2, w0: -0.5, w1: 0.02, y0: p.y - 0.3, y1: p.y + TORHOEHE }, 0xb7b4ab);
  { // Kasse und Ausgang neben der Einfahrt
    const y = ebene(p, e0), s = p.u1 - t > 3 ? 1 : -1, u = s * (t + 1.3), w = p.w0; if (s > 0 ? u + 0.6 < p.u1 : u - 0.6 > p.u0) { kiste({ u0: u - 0.4, u1: u + 0.4, w0: w, w1: w + 0.55, y0: y, y1: y + 1.75 }, 0x2f6db0); kiste({ u0: u - 0.28, u1: u + 0.28, w0: w + 0.55, w1: w + 0.57, y0: y + 1.05, y1: y + 1.5 }, 0xbfe0ea, 1.1); tafel(u, w + 0.05, y + 1.95, 0.24, 0, 1, 'Kasse'); }
    tafel(0, p.w0 + 0.05, y + (tief ? TORHOEHE - 0.42 : TORHOEHE - 0.36), 0.32, 0, 1, 'Ausfahrt');
  }
  const g = new THREE.Group(); g.name = 'bonn-garage'; for (const [n, m] of [[wand, mat], [boden, bodenMat], [bild, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, map: tafeln.bild() })]] as const) { const q = new THREE.Mesh(n.geo(), m); q.position.set(p.x, 0, p.z); q.updateMatrix(); q.matrixAutoUpdate = false; g.add(q); }
  return g;
}

/** Rot-weißer Baum, Drehpunkt im Ursprung, Länge entlang +x. */
function baum(lang: number): THREE.BufferGeometry { const n = new Netz([0, 0]); for (let k = 0; k < 6; k++) n.kiste([0.12 + ((k + 0.5) / 6) * lang, -0.045, 0], [1, 0], lang / 12, 0.03, 0.09, k % 2 ? 0xb3261f : 0xeeede8, 1); return n.geo(); }

interface Tor { a: Pick<Anlage, 'x' | 'z' | 'y' | 'ry' | 'tor'>; p: Plan | null; gruppe: THREE.Group; platte: THREE.Mesh; baeume: { m: THREE.Mesh; um: number }[]; auf: number }

export class Garagen implements Unten {
  readonly liste: Plan[] = (daten.hallen as Anlage[]).map(plane);
  /** Aufgebaute Anlage; `in`: Der Spieler ist darin. */
  da: Plan | null = null; in = false; private netz: THREE.Group | null = null; private tore: Tor[] = [];
  constructor(private scene: THREE.Object3D, private sonst: Unten | null) {
    const lang = baum(2.4), weit = baum(3.2), schwarz = new THREE.MeshBasicMaterial({ color: DUNKEL }); for (const a of [...this.liste, ...(daten.zu as Tor['a'][])]) {
      const gruppe = new THREE.Group(), breit = a.tor === 'breit', b = breit ? 6.7 : 3.5, platte = new THREE.Mesh(new THREE.PlaneGeometry(b, TORHOEHE), schwarz); gruppe.position.set(a.x, a.y, a.z); gruppe.rotation.y = a.ry; platte.position.set(0, TORHOEHE / 2, breit ? 0.45 : a.tor === 'eng' ? 0.3 : 0.02); gruppe.add(platte);
      const baeume = (breit ? [[-0.42, 1.2, Math.PI], [0.42, 1.2, 0]] : a.tor === 'rampe' ? [[-1.95, 1.1, 0]] : []).map(([u, v, um]) => { const m = new THREE.Mesh(breit ? lang : weit, mat); m.position.set(u, 0.9, v); m.rotation.y = um; gruppe.add(m); return { m, um }; }); gruppe.visible = false; scene.add(gruppe); this.tore.push({ a, p: 'n' in a ? (a as Plan) : null, gruppe, platte, baeume, auf: 0 });
    }
  }
  private weg() { if (!this.netz) return; this.netz.removeFromParent(); this.netz.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshBasicMaterial; if (m !== mat && m !== bodenMat) { m.map?.dispose(); m.dispose(); } } }); this.netz = null; this.da = null; loch.hi.value[0].x = loch.lo.value[0].x - 1; }
  update(dt: number, x: number, y: number, z: number) {
    this.in = !!this.da && bodenAn(this.da, x, z, y) !== null; let nah: Plan | null = null, d0 = BAU; for (const t of this.tore) {
      const d = Math.hypot(t.a.x - x, t.a.z - z); t.gruppe.visible = d < NAH; if (t.p && d < d0) { d0 = d; nah = t.p; } if (d > NAH) continue; t.platte.visible = t.p !== this.da || !t.p;
      const ziel = t.p && d < 11 ? 1 : 0; if (t.auf === ziel && !dt) continue; t.auf += Math.max(-dt * 0.7, Math.min(dt * 1.1, ziel - t.auf)); for (const b of t.baeume) b.m.rotation.z = t.auf * 1.45;
    }
    if (this.da && !this.in && nah !== this.da && (nah || Math.hypot(this.da.x - x, this.da.z - z) > AB)) this.weg(); if (!this.da && nah) this.baue(nah);
  }
  private baue(p: Plan) {
    this.netz = baueGarage(p); this.scene.add(this.netz); this.da = p; const [tor, innen] = [0, 1], { lo, hi, a } = loch, haus = p.art === 'haus'; a.value.set(p.x, p.z, p.s, p.c);
    lo.value[tor].set(-p.tb, p.y - 0.06, -0.35); hi.value[tor].set(p.tb, p.y + TORHOEHE, haus ? p.w0 + 0.1 : 1.2);
    if (haus) { lo.value[innen].set(p.u0, p.y - 3, p.w0); hi.value[innen].set(p.u1, p.oben - 0.05, p.w1); }
    else { const fall = (p.y - ebene(p, eingang(p))) / p.w0; lo.value[innen].set(-p.tb, p.y - 4, -0.05); hi.value[innen].set(p.tb, p.y + TORHOEHE, Math.min(p.w0, TORHOEHE / fall)); } // bis die Decke der Zufahrt unter dem Gelände liegt
  }
  boden(x: number, z: number, y: number) { const p = this.bei(x, z); return (p && bodenAn(p, x, z, y)) ?? this.sonst?.boden(x, z, y) ?? null; }
  innen(x: number, y: number, z: number) { const p = this.bei(x, z); return (!!p && bodenAn(p, x, z, y) !== null) || !!this.sonst?.innen(x, y, z); }
  stoss(x: number, z: number, r: number, y: number) { const p = this.bei(x, z), s = p ? stossAn(p, x, z, r, y) : undefined; return s !== undefined ? s : this.sonst?.stoss(x, z, r, y); }
  strahl(r: Ray, maxT: number) { const p = this.bei(r.ox, r.oz); return (p && strahlAn(p, r, maxT)) ?? this.sonst?.strahl(r, maxT) ?? null; }
  /** Nur die aufgebaute Anlage zählt: Anderswo ist das Tor zu. */
  private bei(x: number, z: number): Plan | null { const p = this.da; return p && Math.abs(x - p.x) < p.kreis && Math.abs(z - p.z) < p.kreis ? p : null; }
  /** Belegte Stellplätze, solange der Spieler darin ist oder vor dem Tor steht. */
  plaetze(x: number, z: number, r: number): ChunkData['parking'] {
    const p = this.da; if (!p || (!this.in && Math.hypot(p.x - x, p.z - z) > 45)) return []; const out: ChunkData['parking'] = []; for (const q of p.plaetze) {
      const h = zufall(p.x + q.nr * 3.7, p.z + q.k * 11.3); if (h > 0.62) continue; const [a, b] = welt(p, q.u, q.w); if (Math.hypot(a - x, b - z) > r) continue; const um = h < 0.2 ? -1 : 1, du = q.du * um, dw = q.dw * um; // jeder dritte parkt rückwärts ein
      out.push({ id: `bonn:garage:${Math.round(p.x)}:${q.k}:${q.nr}`, x: a, z: b, y: ebene(p, q.k), heading: Math.atan2(du * p.c - dw * p.s, -du * p.s - dw * p.c), seed: Math.floor(h * 1e5), len: 4.9 });
    } return out;
  }
}
/** Zum Vorbereiten der Shader. */
export const garagenMuster = () => { const n = new Netz([0, 0]); n.viereck([[0, 0, 0], [0.01, 0, 0], [0.01, 0.01, 0], [0, 0.01, 0]], 0xffffff); const g = new THREE.Group(); for (const m of [mat, bodenMat]) g.add(new THREE.Mesh(n.geo(), m)); return g; };
export { lokal };
