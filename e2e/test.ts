import { test as base, type BrowserContext } from '@playwright/test';

export { expect, type Page } from '@playwright/test';

/**
 * Echten Controller ausblenden: Chrome reicht einen am Rechner angeschlossenen Controller auch an den Testbrowser weiter, seine
 * Sticks schieben dann die Spielfigur weg. Wer einen Controller braucht, setzt `getGamepads` selbst (`gamepad.e2e.ts`); eine
 * solche eigene Fassung bleibt stehen, gleich welches Skript zuerst läuft.
 */
export const hideGamepads = (context: BrowserContext) => context.addInitScript(() => {
  if (/\[native code\]/.test(Function.prototype.toString.call(navigator.getGamepads))) navigator.getGamepads = () => [];
});

/** Wie `test` von Playwright, aber ohne echten Controller. Selbst angelegte Kontexte (`browser.newContext`) brauchen `hideGamepads`. */
export const test = base.extend({
  context: async ({ context }, use) => { await hideGamepads(context); await use(context); },
});
