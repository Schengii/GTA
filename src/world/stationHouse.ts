import { KIND, Mesher, type Kind } from '../render/mesher';
import { BLOCK, CELL } from './dims';
import { RAIL_H, RAIL_Z, STATIONS } from './rail';

/**
 * Empfangsgebäude der vier kleinen Bahnhöfe (nachgeladen mit `railScene.ts`): jedes sieht nach seinem Viertel aus. Hier entsteht
 * nur das Bild; Hindernisse, Namensschild und Tür setzt `carveRail` (`STATION_HOUSES` in `rail.ts`), beides teilt sich die Maße.
 * Örtliche Lage: x von der Blockmitte, z von der Gleisfront (0 = Wand mit der Tür, negativ nach Norden zur Straße), y ab Gehweg.
 */
type Face = 's' | 'n' | 'e' | 'w';
interface Body { x: number; z: number; w: number; d: number }
const CREAM = 0xeee3c8, BEAM = 0x4a3524, SAND = 0xb9a27e, WHITE = 0xf2eee4, SLATE = 0x4b525b, BRICK = 0x9a4b38, DARKBRICK = 0x7a3a2d, IRON = 0x3a4046, CONCRETE = 0xa8a69e, GLASS = 0x35505f, BROWN = 0x5a4032;

/** Bauhelfer in örtlichen Koordinaten. */
function tools(m: Mesher, ox: number, oz: number) {
  const oy = RAIL_H;
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, kind: Kind = 0, ry = 0) => { m.box(ox + x, oy + y, oz + z, w, h, d, color, kind, ry, y > 0.3); };
  type P = [number, number, number];
  const quad = (a: P, b: P, c: P, d: P, color: number, kind: Kind = 0, both = false) => { const t = (p: P): P => [ox + p[0], oy + p[1], oz + p[2]]; m.quad(t(a), t(b), t(c), t(d), color, kind, both); };
  /** Kasten auf einer Wand: `a` entlang der Wand (von außen gesehen nach rechts), Unterkante y, `t` dick, `out` Abstand der Rückseite. */
  const on = (b: Body, f: Face, a: number, y: number, w: number, h: number, t: number, color: number, kind: Kind = 0, out = 0) => {
    const o = out + t / 2, x = f === 's' ? b.x + a : f === 'n' ? b.x - a : f === 'e' ? b.x + b.w / 2 + o : b.x - b.w / 2 - o, z = f === 's' ? b.z + b.d / 2 + o : f === 'n' ? b.z - b.d / 2 - o : f === 'e' ? b.z - a : b.z + a;
    if (f === 's' || f === 'n') box(x, y, z, w, h, t, color, kind); else box(x, y, z, t, h, w, color, kind);
  };
  /** Schräger Balken flach auf der Süd-, Nord-, Ost- oder Westwand von (a0, y0) nach (a1, y1). */
  const strut = (b: Body, f: Face, a0: number, y0: number, a1: number, y1: number, w: number, color: number, out = 0.05) => {
    const l = Math.hypot(a1 - a0, y1 - y0), nx = (-(y1 - y0) / l) * w / 2, ny = ((a1 - a0) / l) * w / 2;
    const at = (a: number, y: number) => onWall(b, f, a, y, out);
    quad(at(a0 + nx, y0 + ny), at(a0 - nx, y0 - ny), at(a1 - nx, y1 - ny), at(a1 + nx, y1 + ny), color, 0, true);
  };
  const len = (b: Body, f: Face) => (f === 's' || f === 'n' ? b.w : b.d);
  /** Punkt auf einer Wand: `a` nach rechts, Höhe y, `out` davor. */
  const onWall = (b: Body, f: Face, a: number, y: number, out: number): P => (f === 's' ? [b.x + a, y, b.z + b.d / 2 + out] : f === 'n' ? [b.x - a, y, b.z - b.d / 2 - out] : f === 'e' ? [b.x + b.w / 2 + out, y, b.z - a] : [b.x - b.w / 2 - out, y, b.z + a]);
  /** Halbkreis über einem Fenster samt Laibung zur Wand. */
  const bow = (b: Body, f: Face, a: number, y: number, r: number, out: number, color: number, kind: Kind = 0) => {
    const p = (k: number, o = out) => onWall(b, f, a + Math.cos((k * Math.PI) / 8) * r, y + Math.sin((k * Math.PI) / 8) * r, o);
    for (let k = 0; k < 8; k += 2) quad(onWall(b, f, a, y, out), p(k), p(k + 1), p(k + 2), color, kind);
    for (let k = 0; k < 8; k++) quad(p(k, 0), p(k + 1, 0), p(k + 1), p(k), color);
  };
  /** Fenster mit Rahmen und Sprossen; `arch` setzt einen Rundbogen darüber. */
  const win = (b: Body, f: Face, a: number, y: number, w: number, h: number, frame: number, o: { arch?: boolean; bars?: number; cross?: boolean; sill?: number } = {}) => {
    const pane = y < 3 || Math.abs(Math.sin(a * 12.9 + b.x * 7.3 + y * 3.1 + f.charCodeAt(0)) * 43.7) % 1 < 0.5 ? KIND.window : KIND.darkWindow; // oben brennt nur in manchen Räumen Licht
    on(b, f, a, y - 0.09, w + 0.22, h + 0.18, 0.06, frame);
    on(b, f, a, y, w, h, 0.08, GLASS, pane);
    const bars = o.bars ?? 1;
    for (let k = 1; k <= bars; k++) on(b, f, a - w / 2 + (k * w) / (bars + 1), y, 0.06, h, 0.11, frame);
    if (o.cross !== false) on(b, f, a, y + h * 0.62, w, 0.06, 0.11, frame);
    if (o.sill !== undefined) on(b, f, a, y - 0.2, w + 0.4, 0.12, 0.2, o.sill);
    if (o.arch) { bow(b, f, a, y + h, w / 2 + 0.17, 0.06, frame); bow(b, f, a, y + h, w / 2, 0.08, GLASS, pane); on(b, f, a, y + h - 0.03, w, 0.06, 0.11, frame); }
  };
  /** Satteldach mit Unterseite und Giebeldreiecken: First entlang x oder z. */
  const gable = (b: Body, y: number, h: number, ridge: 'x' | 'z', roof: number, wall: number, wallKind: Kind = 0, over = 0.5, t = 0.22) => {
    const along = ridge === 'x' ? b.w / 2 : b.d / 2, half = ridge === 'x' ? b.d / 2 : b.w / 2, drop = (over * h) / half;
    const at = (a: number, s: number, yy: number): P => (ridge === 'x' ? [b.x + a, yy, b.z + s] : [b.x + s, yy, b.z - a]);
    for (const s of [-1, 1]) {
      const L = along + over, H2 = half + over;
      const e0 = at(-L, s * H2, y - drop), e1 = at(L, s * H2, y - drop), r1 = at(L, 0, y + h), r0 = at(-L, 0, y + h);
      const up = (p: P): P => [p[0], p[1] + t, p[2]];
      if (s > 0) { quad(up(e0), up(e1), up(r1), up(r0), roof); quad(e0, r0, r1, e1, roof); quad(e0, e1, up(e1), up(e0), WHITE); } else { quad(up(e1), up(e0), up(r0), up(r1), roof); quad(e1, r1, r0, e0, roof); quad(e1, e0, up(e0), up(e1), WHITE); }
      quad(e0, up(e0), up(r0), r0, WHITE, 0, true); quad(e1, r1, up(r1), up(e1), WHITE, 0, true); // Ortgang
      quad(at(s * along, -half, y), at(s * along, half, y), at(s * along, 0, y + h), at(s * along, 0, y + h), wall, wallKind, true);
    }
  };
  /** Runder Turm oder Kegel ohne Deckel. */
  const drum = (x: number, z: number, y0: number, y1: number, r0: number, r1: number, color: number, kind: Kind = 0, seg = 16) => {
    const p = (k: number, r: number, y: number): P => { const t = (k / seg) * Math.PI * 2; return [x + Math.sin(t) * r, y, z + Math.cos(t) * r]; };
    for (let k = 0; k < seg; k++) quad(p(k, r0, y0), p(k + 1, r0, y0), p(k + 1, r1, y1), p(k, r1, y1), color, kind);
  };
  const disc = (x: number, y: number, z: number, r: number, s: 1 | -1, color: number, kind: Kind = 0, seg = 18) => {
    const p = (k: number): P => { const t = (k / seg) * Math.PI * 2; return [x + Math.sin(t) * r * s, y + Math.cos(t) * r, z]; };
    for (let k = 0; k < seg; k += 2) quad([x, y, z], p(k + 2), p(k + 1), p(k), color, kind);
  };
  /** Uhr an einer Süd- (`s` = 1) oder Nordwand: weißes Blatt, Stundenstriche, Zeiger auf zehn nach zehn. */
  const clock = (x: number, y: number, z: number, r: number, s: 1 | -1, rim: number) => {
    disc(x, y, z, r, s, rim); disc(x, y, z + s * 0.03, r * 0.88, s, WHITE, KIND.glow);
    for (let k = 0; k < 12; k++) { const t = (k * Math.PI) / 6; box(x + Math.sin(t) * r * 0.74, y + Math.cos(t) * r * 0.74 - r * 0.05, z + s * 0.05, r * (k % 3 ? 0.05 : 0.1), r * 0.1, 0.02, 0x22262a); }
    const hand = (t: number, l: number, w: number) => { const dx = Math.sin(t) * s, dy = Math.cos(t), zz = z + s * 0.08, nx = dy * w, ny = -dx * w; const a: P = [x - nx, y - ny, zz], b: P = [x + nx, y + ny, zz], c: P = [x + nx + dx * l, y + ny + dy * l, zz], d: P = [x - nx + dx * l, y - ny + dy * l, zz]; quad(a, b, c, d, 0x22262a, 0, true); };
    hand(-Math.PI / 3 + 0.08, r * 0.5, r * 0.045); hand(Math.PI / 3, r * 0.72, r * 0.032);
  };
  return { box, quad, on, strut, win, gable, drum, disc, clock, len };
}
type Tools = ReturnType<typeof tools>;

/** Marktplatz: Fachwerk über Sandsteinsockel, Mittelgiebel mit Uhr, Dachreiter, zwei niedrige Flügel. */
function market(t: Tools) {
  const { box, on, win, gable, clock, drum } = t, FULL: Face[] = ['s', 'n', 'e', 'w'];
  const main: Body = { x: 0, z: -4.5, w: 22, d: 7.8 }, mid: Body = { x: 0, z: -4.5, w: 9, d: 9 };
  const RED = 0x8a4230;
  box(main.x, 0, main.z, main.w, 3.6, main.d, SAND, KIND.stone); box(mid.x, 0, mid.z, mid.w, 4.4, mid.d, SAND, KIND.stone);
  box(main.x, 3.6, main.z, main.w, 3.4, main.d, CREAM); box(mid.x, 4.4, mid.z, mid.w, 4, mid.d, CREAM);
  /** Fachwerk: Schwelle, Rähm, Riegel, Ständer und Streben in den Eckfeldern. */
  const timber = (b: Body, f: Face, y: number, h: number, n: number) => {
    const L = t.len(b, f), q = L / n;
    for (const yy of [y, y + h - 0.2]) on(b, f, 0, yy, L + 0.08, 0.22, 0.07, BEAM);
    on(b, f, 0, y + h * 0.36, L, 0.15, 0.05, BEAM);
    for (let k = 0; k <= n; k++) on(b, f, -L / 2 + k * q, y, 0.2, h, 0.07, BEAM);
    for (const [k, s] of [[0, 1], [n - 1, -1]] as const) { // Streben in den Eckfeldern
      const x0 = -L / 2 + k * q + 0.1, x1 = x0 + q - 0.2;
      t.strut(b, f, s > 0 ? x0 : x1, y + h - 0.15, s > 0 ? x1 : x0, y + 0.15, 0.2, BEAM);
    }
  };
  timber(main, 'n', 3.6, 3.4, 10); timber(main, 's', 3.6, 3.4, 10); for (const f of ['e', 'w'] as const) timber(main, f, 3.6, 3.4, 4);
  timber(mid, 's', 4.4, 4, 5); timber(mid, 'n', 4.4, 4, 5);
  gable(main, 7, 4.4, 'x', RED, CREAM); gable(mid, 8.4, 4.6, 'z', RED, CREAM);
  for (const f of ['s', 'n'] as const) {
    for (const s of [-1, 1]) for (const a of [6.05, 8.25]) { win(main, f, s * a, 4.95, 1.15, 1.35, WHITE, { sill: BEAM }); on(main, f, s * a, 4.72, 1.4, 0.2, 0.34, 0x6b4a30); on(main, f, s * a, 4.9, 1.3, 0.16, 0.28, s * a > 0 ? 0xc8453a : 0xd9a63a); } // Blumenkästen
    for (const s of [-1, 1]) for (const a of [6.05, 8.6]) win(main, f, s * a, 0.95, 1.35, 1.35, WHITE, { arch: true, sill: SAND });
    for (const a of [-1.8, 0, 1.8]) win(mid, f, a, 6.05, 1.1, 1.35, WHITE, { sill: BEAM });
    const z = f === 's' ? 0.06 : -9.06, s = f === 's' ? 1 : -1;
    for (const [a, h] of [[-2.7, 1.7], [2.7, 1.7], [0, 0]] as const) if (h) box(a, 8.5, z, 0.18, h, 0.1, BEAM); // Ständer im Giebel
    box(0, 8.4, z, 9.05, 0.24, 0.12, BEAM); box(0, 11.45, z, 2.9, 0.18, 0.1, BEAM);
    clock(0, 10.05, z + s * 0.1, 1.05, s, BEAM);
    if (f === 'n') { win(mid, f, -2.6, 0.95, 1.35, 1.5, WHITE, { arch: true, sill: SAND }); win(mid, f, 2.6, 0.95, 1.35, 1.5, WHITE, { arch: true, sill: SAND }); win(mid, f, 0, 0.95, 1.35, 1.5, WHITE, { arch: true, sill: SAND }); }
  }
  for (const f of ['e', 'w'] as const) win(main, f, 0, 4.95, 1.15, 1.35, WHITE, { sill: BEAM });
  // Dachreiter mit Kupferhaube
  box(0, 12.2, -4.5, 1.5, 2.6, 1.5, CREAM); for (const [x, z] of [[-0.72, -5.22], [0.72, -5.22], [-0.72, -3.78], [0.72, -3.78]]) box(x, 12.2, z, 0.16, 2.6, 0.16, BEAM);
  for (const f of FULL) win({ x: 0, z: -4.5, w: 1.5, d: 1.5 }, f, 0, 13.5, 0.6, 0.9, BEAM, { cross: false });
  drum(0, -4.5, 14.8, 15.5, 1.35, 0.75, 0x5f8f7c, 0, 8); drum(0, -4.5, 15.5, 18.2, 0.75, 0.04, 0x5f8f7c, 0, 8); drum(0, -4.5, 18.1, 18.9, 0.05, 0.05, 0xd8b04a, 0, 5);
  // niedrige Flügel: Warteraum und Güterschuppen
  for (const s of [-1, 1]) {
    const b: Body = { x: s * 14, z: -4.5, w: 6, d: 7 };
    box(b.x, 0, b.z, b.w, 3.4, b.d, SAND, KIND.stone); gable(b, 3.4, 2.1, 'x', RED, CREAM);
    for (const f of ['s', 'n'] as const) for (const a of [-1.5, 1.5]) win(b, f, a, 0.95, 1.2, 1.3, WHITE, { arch: true, sill: SAND });
    win(b, s > 0 ? 'e' : 'w', 0, 0.95, 1.6, 1.3, WHITE, { bars: 2, arch: true, sill: SAND });
  }
  for (const s of [-1, 1]) box(s * 7.2, 7.6, -6.4, 0.9, 4.2, 0.9, 0x8a5a48); // Schornsteine
}

/** Westend: Backstein der Gründerzeit mit Treppengiebeln und Wasserturm für die alten Dampfloks. */
function westend(t: Tools) {
  const { box, on, win, gable, clock, drum, quad } = t;
  const main: Body = { x: -3.5, z: -4.5, w: 27, d: 7.8 }, mid: Body = { x: 0, z: -4.5, w: 8, d: 9 };
  for (const b of [main, mid]) { const h = b === mid ? 9.2 : 7.4; box(b.x, 0, b.z, b.w, h, b.d, BRICK, KIND.brick); box(b.x, 0, b.z, b.w + 0.24, 0.8, b.d + (b === mid ? 0 : 0.24), 0x8f8a80, KIND.stone); }
  gable(main, 7.4, 3.6, 'x', SLATE, BRICK, KIND.brick, 0.15);
  gable(mid, 9.2, 4, 'z', SLATE, BRICK, KIND.brick, -0.1, 0.1);
  /** Treppengiebel mit weißen Abdeckplatten vor der Dachfläche. */
  const steps = (put: (a: number, y: number, w: number, h: number, c: number, k: Kind, x: number) => void, w: number, y: number, h: number) => { const n = 5; for (let k = 0; k < n; k++) { const ww = w * (1 - k / n), hh = h / n + 0.12; put(0, y + (k * h) / n, ww, hh, BRICK, KIND.brick, 0); for (const s of [-1, 1]) put(s * (ww / 2 - w / n / 4), y + (k * h) / n + hh, w / n / 2 + 0.14, 0.14, WHITE, 0, 0.06); } };
  for (const f of ['s', 'n'] as const) {
    const s = f === 's' ? 1 : -1, zf = f === 's' ? 0 : -9;
    steps((a, y, w, h, c, k, x) => box(a, y, zf - s * 0.2, w, h, 0.4 + x, c, k), 8.4, 9.2, 5);
    for (const y of [4.75, 8.8]) on(mid, f, 0, y, 8.05, 0.22, 0.08, WHITE);
    for (const y of [4.3, 7.05]) on(main, f, 0, y, main.w + 0.1, 0.2, 0.08, WHITE);
    for (const a of [-2.3, 0, 2.3]) win(mid, f, a, 6.35, 1.15, 1.3, WHITE, { arch: true, sill: WHITE });
    clock(0, 11.35, zf + s * 0.06, 0.95, s, DARKBRICK);
    // schlanke Rundbogenfenster, oben kleine gekuppelte Fenster
    for (const x of [-15.2, -12.9, -10.6, -8.3, -6, 6, 8.2]) { const a = f === 's' ? x + 3.5 : -(x + 3.5); win(main, f, a, 1.15, 1.2, 1.9, WHITE, { arch: true, sill: WHITE }); for (const q of [-0.36, 0.36]) win(main, f, a + q, 5.05, 0.5, 1.05, WHITE, { cross: false, bars: 0, arch: true }); }
    for (const x of [-16.6, -4.6, 4.6, 9.7]) on(main, f, f === 's' ? x + 3.5 : -(x + 3.5), 0, 0.5, 7.4, 0.12, DARKBRICK, KIND.brick); // Lisenen
    if (f === 'n') for (const a of [-2.3, 0, 2.3]) win(mid, f, a, 1.15, 1.3, 1.9, WHITE, { arch: true, sill: WHITE });
  }
  steps((a, y, w, h, c, k, x) => box(-17.05, y, -4.5 + a, 0.4 + x, h, w, c, k), 8.1, 7.4, 4.4); // Westgiebel
  for (const a of [-2.4, 0, 2.4]) win(main, 'w', a, 1.15, 1.2, 1.9, WHITE, { arch: true, sill: WHITE });
  win({ ...main, w: main.w + 0.35 }, 'w', 0, 6.4, 1.3, 1.5, WHITE, { arch: true, sill: WHITE });
  for (const x of [-11, 7]) { box(x, 8.4, -6.6, 1, 4.2, 1, DARKBRICK, KIND.brick); box(x, 12.6, -6.6, 1.2, 0.2, 1.2, WHITE); }
  // Wasserturm: Backsteinschaft, auskragender Behälter mit Eisenreifen, Kegeldach
  const wx = 14, wz = -4.5;
  drum(wx, wz, 0, 1, 3.05, 2.95, 0x8f8a80, KIND.stone); drum(wx, wz, 1, 12, 2.75, 2.45, BRICK, KIND.brick);
  drum(wx, wz, 3.9, 4.15, 2.78, 2.78, WHITE); drum(wx, wz, 11.2, 11.5, 2.6, 2.6, WHITE);
  drum(wx, wz, 12, 13.1, 2.45, 3.6, DARKBRICK, KIND.brick); drum(wx, wz, 13.1, 17.2, 3.6, 3.6, 0x6e7f86); // Behälter
  for (const y of [13.1, 14.4, 15.7, 16.95]) drum(wx, wz, y, y + 0.22, 3.67, 3.67, IRON);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; box(wx + Math.sin(a) * 3.62, 13.1, wz + Math.cos(a) * 3.62, 0.18, 4.1, 0.18, IRON, 0, a); }
  drum(wx, wz, 17.1, 17.2, 4, 4, IRON); drum(wx, wz, 17.1, 17.12, 3.6, 4, IRON); drum(wx, wz, 17.2, 20, 4, 0.5, SLATE); drum(wx, wz, 20, 20.9, 0.5, 0.45, WHITE, 0, 8); drum(wx, wz, 20.9, 22, 0.62, 0.03, SLATE, 0, 8);
  for (const [y, w] of [[5.4, 0.7], [8.6, 0.6]] as const) for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const r = 2.75 - (y - 1) * 0.027 + 0.02; box(wx + Math.sin(a) * r, y, wz + Math.cos(a) * r, w + 0.2, 1.7, 0.1, WHITE, 0, a); box(wx + Math.sin(a) * (r + 0.02), y + 0.1, wz + Math.cos(a) * (r + 0.02), w, 1.5, 0.12, GLASS, KIND.window, a); }
  box(wx, 0, wz + 2.8, 1.3, 2.4, 0.5, WHITE); box(wx, 0, wz + 2.85, 1.05, 2.25, 0.5, 0x4a3524); // Turmtür
  // Verbindungsmauer zum Turm mit Tor
  box(10.9, 0, -4.5, 1.8, 3, 0.5, BRICK, KIND.brick); box(10.9, 3, -4.5, 1.9, 0.18, 0.7, WHITE);
  quad([-17, 0.02, 0.6], [17, 0.02, 0.6], [17, 0.02, 0], [-17, 0.02, 0], 0x8f8a80, KIND.paving);
}

/** Messe: gläserne Halle mit geschwungenem Dach auf weißen Baumstützen. */
function fair(t: Tools) {
  const { box, on, quad } = t, b: Body = { x: 0, z: -4.5, w: 34, d: 9 }, TEAL = 0x1d8f96;
  const roofY = (x: number) => 8.6 + 1.5 * Math.sin((x + 17) / 34 * Math.PI * 1.55 - 0.35);
  box(0, 0, -4.5, 34, 0.5, 9, 0x8d9296, KIND.concrete);
  const N = 17, q = 34 / N;
  for (let k = 0; k < N; k++) {
    const x0 = -17 + k * q, x1 = x0 + q, y0 = roofY(x0), y1 = roofY(x1);
    for (const z of [0, -9]) {
      const s = z === 0;
      const a: [number, number, number] = [x0, 0.5, z], c: [number, number, number] = [x1, 0.5, z];
      if (s) quad(a, c, [x1, y1, z], [x0, y0, z], GLASS, KIND.window); else quad(c, a, [x0, y0, z], [x1, y1, z], GLASS, KIND.window);
    }
  }
  for (const f of ['s', 'n'] as const) {
    for (let k = 0; k <= N; k++) { const x = -17 + k * q; on(b, f, f === 's' ? x : -x, 0.4, 0.1, roofY(x) - 0.4, 0.14, WHITE); }
    for (const y of [2.4, 4.3, 6.2]) on(b, f, 0, y, 34, y === 4.3 ? 0.5 : 0.09, y === 4.3 ? 0.18 : 0.1, y === 4.3 ? TEAL : WHITE);
  }
  // Stirnwände: weiße Paneele mit türkisem Feld
  for (const s of [-1, 1]) {
    const x = s * 16.98, y = roofY(s * 17);
    box(x, 0, -4.5, 0.4, y, 9.05, 0xe8ebec, KIND.concrete); box(x + s * 0.1, 0.5, -4.5, 0.3, y - 0.9, 2.6, TEAL);
    for (const z of [-1.6, -7.4]) box(x + s * 0.14, 0.5, z, 0.16, y - 0.9, 0.08, 0xaeb6ba);
  }
  // Dach: dünne Welle mit weißer Unterseite, vorn und hinten auskragend
  const M = 34, X0 = -18.4, w = 36.8 / M, zf = 1.7, zb = -10.4, T = 0.34;
  for (let k = 0; k < M; k++) {
    const x0 = X0 + k * w, x1 = x0 + w, y0 = roofY(x0), y1 = roofY(x1);
    quad([x0, y0 + T, zf], [x1, y1 + T, zf], [x1, y1 + T, zb], [x0, y0 + T, zb], 0xb9c4c8);
    quad([x0, y0, zb], [x1, y1, zb], [x1, y1, zf], [x0, y0, zf], WHITE, KIND.ceiling);
    quad([x0, y0, zf], [x1, y1, zf], [x1, y1 + T, zf], [x0, y0 + T, zf], WHITE); quad([x1, y1, zb], [x0, y0, zb], [x0, y0 + T, zb], [x1, y1 + T, zb], WHITE);
  }
  for (const s of [-1, 1]) { const x = s * 18.4, y = roofY(x), p: [number, number, number][] = [[x, y, zf], [x, y, zb], [x, y + T, zb], [x, y + T, zf]]; quad(p[0], p[1], p[2], p[3], WHITE, 0, true); }
  // Baumstützen vor der Gleisfront: Stamm mit vier Ästen (Kollision: `STATION_HOUSES.posts`)
  for (const x of [-14, -7.5, 7.5, 14]) for (const z of [1.1]) {
    const top = roofY(x);
    box(x, 0, z, 0.36, top - 2.4, 0.36, WHITE);
    for (const [dx, dz] of [[-1.7, 0.3], [1.7, 0.3], [-0.8, -0.8], [0.8, -0.8]] as const) { const y1 = roofY(x + dx) + 0.05, a = [x, top - 2.5, z], c = [x + dx, y1, z + dz], n = 0.09; quad([a[0] - n, a[1], a[2]], [a[0] + n, a[1], a[2]], [c[0] + n, c[1], c[2]], [c[0] - n, c[1], c[2]], WHITE, 0, true); quad([a[0], a[1], a[2] - n], [a[0], a[1], a[2] + n], [c[0], c[1], c[2] + n], [c[0], c[1], c[2] - n], WHITE, 0, true); }
  }
  // Fahnen auf der Straßenseite
  for (const [k, c] of [[-13, 0xd0453a], [-10, 0xe8b53a], [10, 0x2f7fc4], [13, 0x3f9a5a]] as const) { box(k, 0, -10.4, 0.1, 9.4, 0.1, 0xc8ced2); box(k + 0.62, 6.2, -10.4, 1.1, 3, 0.04, c); box(k + 0.62, 8.3, -10.4, 1.1, 0.35, 0.06, WHITE); }
}

/** Ostbahnhof: Betonbau der siebziger Jahre mit Bandfenstern, Uhrenturm, Faltdach und buntem Fliesenbild. */
function east(t: Tools) {
  const { box, on, win, clock, quad } = t, ORANGE = 0xd9772b;
  const base: Body = { x: 0, z: -4.75, w: 34, d: 8.5 }, up: Body = { x: -5, z: -4.6, w: 21, d: 8.6 }, tower: Body = { x: 13.4, z: -4.6, w: 4.6, d: 4.6 };
  box(0, 0, base.z, base.w, 4.6, base.d, CONCRETE, KIND.concrete); box(0, 0, -4.5, 6.2, 4.6, 9, CONCRETE, KIND.concrete); box(up.x, 5, up.z, up.w, 4.4, up.d, 0xb4b1a8, KIND.concrete);
  box(up.x, 4.6, up.z, up.w - 1.6, 0.4, up.d - 1.6, 0x4a4844); // Schattenfuge unter dem Aufbau
  box(0, 4.45, -4.6, 34.5, 0.35, 9.1, 0x8a877f, KIND.concrete);
  for (const f of ['s', 'n'] as const) {
    on(up, f, 0, 6, up.w - 1, 2, 0.05, BROWN); on(up, f, 0, 6.15, up.w - 1.3, 1.7, 0.08, GLASS, KIND.window); // Bandfenster
    for (let k = 1; k < 13; k++) on(up, f, -(up.w - 1.3) / 2 + (k * (up.w - 1.3)) / 13, 6.1, 0.12, 1.8, 0.13, BROWN);
    for (let k = 0; k < 15; k++) on(up, f, -up.w / 2 + 0.75 + (k * (up.w - 1.5)) / 14, 8.1, 0.24, 1.3, 0.14, 0x9d9a91, KIND.concrete); // Betonrippen
    on(up, f, 0, 5.05, up.w, 0.75, 0.1, 0x9d9a91, KIND.concrete);
    for (const x of [-14.6, -11.3, 5.6, 8.9]) win(base, f, f === 's' ? x : -x, 1.3, 2.9, 2, BROWN, { bars: 2, cross: false, sill: 0x8a877f });
    if (f === 'n') { win(base, f, 0, 1.3, 2.9, 2, BROWN, { bars: 2, cross: false }); win(base, f, 7.4, 1.3, 2.9, 2, BROWN, { bars: 2, cross: false }); win(base, f, 3.7, 1.3, 2.9, 2, BROWN, { bars: 2, cross: false }); }
  }
  for (const f of ['w', 'e'] as const) { on(up, f, 0, 6.15, 5.4, 1.7, 0.08, GLASS, KIND.window); for (let k = 0; k <= 4; k++) on(up, f, -2.7 + k * 1.35, 6.1, 0.12, 1.8, 0.13, BROWN); }
  // Fliesenbild neben dem Eingang: Zug aus farbigen Kacheln
  const art = ['..........', '..bbbbbbb.', '.bbwwbwwbb', '.bbwwbwwbb', 'oooooooooo', '.bbbbbbbbb', '..kk...kk.'], pal: Record<string, number> = { '.': 0xe6d9b4, b: 0x2f6f9c, w: 0xf4f1e4, o: 0xd9772b, k: 0x2b2f33 };
  on(base, 's', -6.6, 0.62, 5.3, 3.72, 0.05, 0x6f6c65);
  art.forEach((row, r) => { for (let c = 0; c < row.length; c++) on(base, 's', -6.6 - 2.5 + (c + 0.5) * 0.5, 0.7 + (art.length - 1 - r) * 0.51, 0.46, 0.47, 0.09, pal[row[c]]); });
  // Uhrenturm mit orangem Streifen
  box(tower.x, 0, tower.z, tower.w, 15, tower.d, 0xb4b1a8, KIND.concrete); box(tower.x, 15, tower.z, tower.w + 0.5, 0.5, tower.d + 0.5, 0x8a877f, KIND.concrete);
  for (const f of ['s', 'n'] as const) { on(tower, f, -1.5, 0, 0.7, 15, 0.06, ORANGE); for (let k = 0; k < 4; k++) on(tower, f, 0.7, 2.2 + k * 2.5, 1.4, 0.9, 0.08, GLASS, KIND.window); }
  for (const f of ['e', 'w'] as const) on(tower, f, 0, 5.4, 0.8, 8.8, 0.08, GLASS, KIND.window);
  clock(tower.x + 0.45, 13.2, tower.z + tower.d / 2 + 0.05, 1.25, 1, BROWN); clock(tower.x + 0.45, 13.2, tower.z - tower.d / 2 - 0.05, 1.25, -1, BROWN);
  // Faltdach über der Gleisfront, rechts und links der Tür
  const fold = (x0: number, n: number, z0: number, z1: number) => { const w = 1.45; for (let k = 0; k < n; k++) { const a = x0 + k * w, m = a + w / 2, c = a + w, lo = 3.95, hi = 4.45; quad([a, lo, z1], [m, hi, z1], [m, hi, z0], [a, lo, z0], 0xc9c5ba, KIND.concrete, true); quad([m, hi, z1], [c, lo, z1], [c, lo, z0], [m, hi, z0], 0xb4b1a8, KIND.concrete, true); } };
  fold(-17, 9, -0.55, 1.5); fold(3.95, 9, -0.55, 1.5);
  box(up.x + 4, 9.4, -5.2, 3.4, 1.3, 2.6, 0x8a877f, KIND.concrete); box(up.x - 5, 9.4, -5.6, 1.6, 0.8, 1.6, 0x9aa0a2); box(up.x - 2, 9.4, -4, 1.2, 0.7, 1.2, 0x9aa0a2); // Dachaufbauten
  box(tower.x, 15.5, tower.z, 0.12, 3.6, 0.12, IRON); box(tower.x, 18, tower.z, 1.3, 0.07, 0.07, IRON);
}

const BUILD: Record<string, (t: Tools) => void> = { Marktplatz: market, Westend: westend, Messe: fair, Ostbahnhof: east };
/** Netz des Empfangsgebäudes im Block `i`, null für den Hauptbahnhof und alle anderen Blöcke. */
export function stationHouse(i: number): Mesher | null {
  const st = STATIONS.find((s) => s.i === i), build = st && BUILD[st.name];
  if (!build) return null;
  const m = new Mesher();
  const t = tools(m, i * CELL + BLOCK / 2, RAIL_Z - 13);
  build(t);
  t.box(-3.15, 2.86, 0.05, 0.12, 0.12, 0.24, IRON); t.clock(-3.15, 2.9, 0.18, 0.46, 1, 0x14305c); // Uhr neben der Tür
  return m;
}
