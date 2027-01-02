// Bilder der Fahrkartenkontrolle in Bonn (im Bus, Flucht): node scripts/fahrkarten-bilder.mjs <Ordner> <Port>
import { mkdirSync } from 'node:fs';
import { launchBrowser } from './lib/browser.mjs';
const [dir = 'test-results/fahrkarten', port = '5173'] = process.argv.slice(2); mkdirSync(dir, { recursive: true });
const b = await launchBrowser({ gpu: true }), p = await b.newPage({ viewport: { width: 960, height: 540 } }), errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`http://localhost:${port}/?seed=6&manual`); await p.waitForFunction(() => !!window.__game?.fahrkarten, null, { timeout: 90000 });
const bild = async (n) => { await p.waitForTimeout(350); await p.screenshot({ path: `${dir}/${n}.png` }); console.log(n); };
await p.evaluate(async () => {
  const g = window.__game, F = g.fahrkarten, x0 = -9888, z0 = -338; g.ui.start(); g.ui.setTestMode(true); g.step(0.05); g.setTime(0.5); await g.bonn.arrive(x0, z0); g.tp(x0, z0); for (let i = 0; i < 600 && !g.bonn.traffic?.busse; i++) { g.step(0.05); await new Promise((ok) => setTimeout(ok, 25)); }
  const B = g.bonn.traffic.busse, l = B.linien.find((q) => q.linie === '604' && q.halte.some((h, k) => k > 0 && k < q.halte.length - 2 && h.name === 'Markt')), h = l.halte.findIndex((q) => q.name === 'Markt'), a = B.halteNah(l.halte[h].x, l.halte[h].z, 30)[0], x = a.x - a.dz * a.q, z = a.z + a.dx * a.q, bus = () => B.fahrer.find((f) => f.linie === l);
  window.T = (code) => { for (const t of ['keydown', 'keyup']) { window.dispatchEvent(new KeyboardEvent(t, { code, bubbles: true })); g.step(0.05); } };
  B.vorbei.clear(); B.uhr = 3000 + l.versatz + l.halte[h].ab - 32; g.tp(x, z); for (let i = 0; i < 2400 && !(bus()?.dwell > 1 && bus().h === h); i++) { g.step(0.05); g.player.position.x = x; g.player.position.z = z; g.police.clear(); if (i % 40 === 0) await new Promise((ok) => setTimeout(ok, 1)); }
  T('KeyB'); F.karten.zusteigen(); F.karten.mit = false; for (let i = 0; i < 400 && F.karten.phase !== 'da'; i++) g.step(0.05); for (let i = 0; i < 40; i++) g.step(0.05); g.setTime(0.5); g.step(0.05);
  const v = bus().vehicle, c = g.camera, s = Math.sin(v.heading), k = Math.cos(v.heading), y = v.group.position.y; c.position.set(v.x - s * 1.3 - k * 0.1, y + 1.95, v.z - k * 1.3 + s * 0.1); c.lookAt(v.x + s * 3, y + 1.55, v.z + k * 3); c.updateMatrixWorld(); window.V = v;
}); await bild('1 Kontrolle im Bus');
await p.evaluate(() => { const g = window.__game, F = g.fahrkarten, q = g.player.position; V.speed = 0; T('KeyB'); if (!F.leute.length) throw Error('keine Flucht'); g.setTime(0.5);
  const a = V.heading; for (let i = 0; i < 14; i++) { q.x += Math.sin(a) * 0.4; q.z += Math.cos(a) * 0.4; g.playerHuman.animate(9, 0.05); g.step(0.05); } g.setTime(0.5); const m = F.leute[0], c = g.camera; c.position.set(q.x + Math.sin(a) * 3.5 - Math.cos(a) * 2, q.y + 1.9, q.z + Math.cos(a) * 3.5 + Math.sin(a) * 2); c.lookAt((q.x + m.x) / 2, q.y + 1, (q.z + m.z) / 2); c.updateMatrixWorld(); }); await bild('2 Flucht vor den Kontrolleuren');
console.log('Fehler', errs.slice(0, 3)); await b.close();
