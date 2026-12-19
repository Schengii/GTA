// Straßenschilder und Absperrungen fotografieren: node scripts/schilder-bilder.mjs <Ordner> <Port> [Filter,Filter] (TEIL=0/3 … 2/3 für parallele Läufe)
// Sucht je Schildart das nächste Exemplar in der Stadt; Sperren (Vollsperrung, Polizei, Militär, Unfallort) werden eigens aufgebaut.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('@playwright/test');
const [dir = 'schilder', port = '5199', only = ''] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('FEHLER', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('KONSOLE', m.text().slice(0, 300)); });
await p.goto(`http://localhost:${port}/?seed=1&manual`);
await p.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
const spots = await p.evaluate(async () => {
  const g = window.__game; g.ui.start(); g.step(0.05);
  const { generateChunk } = await import('/src/world/city.ts');
  const out = {}, add = (n, o) => { const d = Math.hypot(o.x, o.z); if (!out[n] || d < out[n].d) out[n] = { ...o, d }; };
  for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) {
    const c = generateChunk(cx, cz); if (c.kind !== 'city') continue;
    for (const l of c.labels) if (!/^(poster|number|shop|ground|track)/.test(l.style)) add(`${l.style}${l.text ? '-' + l.text.replace(/[^\wäöüß]/gi, '').slice(0, 8) : ''}`.replace(/^street-.*/, 'street').replace(/^guide-.*/, 'guide'), { x: l.x, y: l.y, z: l.z, ry: l.ry });
    for (const o of c.colliders) if (o.soft === 'cone') add('strassenbaustelle', { x: o.x, y: 0.5, z: o.z, ry: 0.6, far: 9 });
  }
  return out;
});
const [part, parts] = (process.env.TEIL ?? '0/1').split('/').map(Number); let nr = 0;
const shot = async (name, o, t = 0.5, off = 0.5) => {
  if ((only && !only.split(',').some((f) => name.includes(f))) || nr++ % parts !== part) return;
  const dist = o.far ?? (o.y > 4 ? 13 : 4.2), a = o.ry + off;
  await p.evaluate(([o, a, dist, t]) => {
    const g = window.__game, x = o.x + Math.sin(a) * dist, z = o.z + Math.cos(a) * dist;
    g.tp(x + 60, z + 60); for (let i = 0; i < 3; i++) g.step(0.05);
    g.tp(x, z, 0); for (let i = 0; i < 12; i++) g.step(0.05);
    g.setTime(t); g.step(0.01); g.look(x, o.far ? 2.6 : 1.9, z, o.x, o.y, o.z);
  }, [o, a, dist, t]);
  await p.waitForTimeout(250); await p.screenshot({ path: `${dir}/${name}.png` });
};
for (const [n, o] of Object.entries(spots)) await shot(n, o);
for (const n of ['closed', 'closed-Gesperrt', 'nocars', 'guide']) if (spots[n]) { await shot(`${n}-nacht`, { ...spots[n], far: 9 }, 0.95); await shot(`${n}-weit`, { ...spots[n], far: 14 }); await shot(`${n}-hinten`, spots[n], 0.5, Math.PI - 0.5); }
// Aufgebaute Sperren
const built = await p.evaluate(async () => {
  const g = window.__game, c = await import('/src/traffic/closureDecor.ts'), r = await import('/src/npc/roadblockDecor.ts'), k = await import('/src/traffic/cordon.ts');
  const scene = g.player.parent; let n = {};
  const o = { x: 55, z: 55 };
  const s = c.closureSpots([{ kind: 'seg', i: 0, j: 0, ax: 'x' }])[0];
  if (s) { scene.add(c.buildClosure(s, 'r').group); n.vollsperrung = { x: s.x, y: 1, z: s.z, ry: Math.atan2(-s.dx, -s.dz), far: 9 };
    n.umleitung = { x: o.x - s.dx * 18 - s.dz * 7.6, y: 1.8, z: o.z - s.dz * 18 + s.dx * 7.6, ry: Math.atan2(-s.dx, -s.dz) }; n.unfallschild = { ...n.umleitung, x: o.x - s.dx * 42 - s.dz * 7.6, z: o.z - s.dz * 42 + s.dx * 7.6 }; }
  scene.add(r.buildRoadblockDecor({ x: 55, z: 150, road: 'z', dx: 0, dz: 1, gap: 1, strip: true })); n.polizeisperre = { x: 55, y: 0.8, z: 147, ry: Math.PI, far: 11 };
  scene.add(r.buildRoadblockDecor({ x: -7, z: 150, road: 'z', dx: 0, dz: 1, gap: 1, military: true })); n.militaersperre = { x: -7, y: 0.8, z: 147, ry: Math.PI, far: 10 };
  const q = new k.CordonBuild(24, -7, 0, 5, 4); q.placeAll(); for (let i = 0; i < 30; i++) q.update(0.05); scene.add(q.group); n.unfallort = { x: 20, y: 0.6, z: -4, ry: 0.4, far: 6 };
  return n;
});
for (const [n, o] of Object.entries(built)) { await shot(n, o, 0.5, 0.3); await shot(`${n}-nacht`, o, 0.95, 0.3); }
console.log(Object.keys(spots).join(' '));
await b.close();
