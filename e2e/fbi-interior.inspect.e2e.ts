import { expect, test } from '@playwright/test';
import { BLOCK, CELL, FBI_BLOCK } from '../src/world/city';

test('FBI-Hauptquartier betreten und Lagebesprechung nutzen', async ({ page }) => {
  const cx = FBI_BLOCK.i * CELL + BLOCK / 2, cz = FBI_BLOCK.j * CELL + BLOCK / 2;
  await page.goto('/?seed=17&manual');
  await page.waitForFunction(() => !!(window as any).__game);
  const result = await page.evaluate(({ x, z }) => {
    const g = (window as any).__game;
    g.ui.start(); g.ui.setTestMode(false); g.setTime(0.5); g.step(0.05);
    g.tp(x, z);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', code: 'KeyE' }));
    for (let i = 0; i < 80; i++) g.step(0.05);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'e', code: 'KeyE' }));
    const before = g.shop.state();
    g.look(x - 9, -291, z + 4, x, -298, z - 1);
    return { before, room: g.info() };
  }, { x: cx, z: cz - 3.0 });
  expect(result.before.interior).toBe(true);
  await page.screenshot({ path: 'test-results/durchlauf/fbi-hq-innenraum.png' });
  const menu = await page.evaluate(({ x, z }) => {
    const g = (window as any).__game;
    g.player.position.set(x, -300, z - 1);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', code: 'KeyE' })); g.step(0.05);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'e', code: 'KeyE' }));
    return g.shop.state().menu;
  }, { x: cx, z: cz - 3.0 });
  expect(menu).toBe('fbi');
});
