// Gemeinsamer Browserstart der Bild- und Messskripte (ein Ort für Kanal und Grafikeinstellungen).
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('@playwright/test');

/**
 * Startet Chrome ohne Fenster.
 * - `gpu: false` (Standard): Software-Darstellung (SwiftShader), läuft überall und liefert gleiche Bilder.
 * - `gpu: true`: Grafikchip über D3D11 (Windows), für Bildraten- und Leistungsmessungen.
 * - `vsync: false` (nur mit `gpu`): ohne Bildratenbegrenzung messen.
 */
export function launchBrowser({ gpu = false, vsync = true } = {}) {
  const args = gpu
    ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', ...(vsync ? [] : ['--disable-gpu-vsync', '--disable-frame-rate-limit'])]
    : ['--use-gl=angle', '--enable-unsafe-swiftshader'];
  return chromium.launch({ channel: 'chrome', headless: true, args });
}
