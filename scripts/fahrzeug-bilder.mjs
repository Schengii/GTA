// Straßenbahn, Ringbahn und Linienbus von der Seite fotografieren (sucht die Fahrzeuge selbst).
// Aufruf: node scripts/fahrzeug-bilder.mjs <Ordner> [Port]   (Dev-Server muss laufen)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? 'test-results/bahn', port = process.argv[3] ?? '5173';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
await page.goto(`http://localhost:${port}/?seed=1&manual`);
await page.waitForFunction(() => !!window.__game, null, { timeout: 60_000 });
await page.evaluate(() => { const q = window.__game; q.ui.start(); q.step(0.05); q.setTime(0.5); });
const shots = {
  tram: () => { const t = __game.trams?.cars[1]; return t && { x: t.x, z: t.z, h: t.heading, d: 9, y: 2.2 }; },
  ring: () => { const r = __game.ringTrain?.cars[1]; return r && { x: r.x, z: r.z, h: r.heading, d: 14, y: 4 }; },
  bus: () => { const v = __game.vehicles?.().find((v) => v.spec.kind === 'bus'); return v && { x: v.x, z: v.z, h: v.heading, d: 9, y: 2.2 }; },
};
for (const [name, find] of Object.entries(shots)) {
  const target = await page.evaluate(([name]) => {
    const q = window.__game;
    const f = { tram: () => q.trams?.cars[1], ring: () => q.ringTrain?.cars[1], bus: () => q.vehicles?.find?.((v) => v.spec.kind === 'bus') }[name];
    for (let i = 0; i < 3000; i++) { const c = f(); if (c) { q.tp(c.x, c.z); for (let k = 0; k < 6; k++) q.step(0.05); const d = f(); if (d) return { x: d.x, z: d.z, h: d.heading, y: d.group?.position.y ?? 0 }; } q.step(0.1); }
    return null;
  }, [name]);
  if (!target) { console.log(name, 'nicht gefunden'); continue; }
  const d = name === 'ring' ? 16 : 10, cam = [target.x + Math.cos(target.h) * d, target.y + 3, target.z - Math.sin(target.h) * d], at = [target.x, target.y + 1.5, target.z];
  for (let n = 0; n < 2; n++) { await page.evaluate(([c, a]) => window.__game.look(...c, ...a), [cam, at]); await page.waitForTimeout(900); }
  await page.screenshot({ path: `${out}/fz-${name}.png` });
  console.log(name, JSON.stringify(target));
}
await browser.close();
