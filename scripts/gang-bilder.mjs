// Gehzyklus der Spielerfigur als Seitenansicht fotografieren (eine Aufnahme je Phase).
// Aufruf: node scripts/gang-bilder.mjs <Ordner> [Port] [Tempo] [Aufnahmen]   (Dev-Server muss laufen)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] ?? 'test-results/gang', port = process.argv[3] ?? '5173', v = Number(process.argv[4] ?? 1.4), n = Number(process.argv[5] ?? 8);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 700, height: 700 } });
await page.goto(`http://localhost:${port}/?seed=1&manual`);
await page.waitForFunction(() => !!window.__game, null, { timeout: 60_000 });
await page.evaluate(() => { const q = window.__game; q.ui.start(); q.step(0.05); q.tp(31, 130); q.setTime(0.5); for (let i = 0; i < 6; i++) q.step(0.05); });
for (let i = 0; i < n; i++) {
  const shot = () => page.evaluate(([v, i]) => {
    const g = window.__game, P = window.__P ?? (window.__P = g.player.position.clone());
    g.look(P.x + 3.4, P.y + 0.95, P.z, P.x, P.y + 0.95, P.z); // look versetzt und versteckt die Figur: zurückholen
    g.player.position.copy(P); g.player.visible = true;
  }, [v, i]);
  await page.evaluate(([v, i]) => { const h = window.__game.playerHuman; for (let k = 0; k < (i === 0 ? 120 : 7); k++) h.animate(v, 0.02); }, [v, i]);
  await shot(); await page.waitForTimeout(500); await shot(); await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/gang-${String(i).padStart(2, '0')}.png`, clip: { x: 150, y: 150, width: 400, height: 450 } });
}
await browser.close();
