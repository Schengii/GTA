import * as THREE from 'three';

/**
 * Ladennamen der gewöhnlichen Häuser: je vier Namen für die vier Auslagen im Fassaden-Shader
 * (0 Lebensmittel, 1 Mode, 2 Bücher und Technik, 3 Dienstleistung). Die Reihenfolge gehört zum Shader in `materials.ts`.
 */
export const SHOP_NAMES = [
  'BÄCKEREI LENZ', 'OBST & GEMÜSE', 'CAFÉ MOKKA', 'FEINKOST ROTH',
  'Modehaus Lind', 'Schuh-Eck', 'Boutique Nora', 'Second Hand',
  'BUCHHANDLUNG', 'HANDY-KLINIK', 'ELEKTRO WOLF', 'SPIELWAREN',
  'FRISEUR SALON', 'REISEBÜRO', 'BLUMEN IRIS', 'REINIGUNG',
] as const;

const W = 512, H = 64;
let tex: THREE.CanvasTexture | null = null;
/** Schriftbild, ein Name je Zeile, weiß auf schwarz (erst beim Übersetzen des Shaders gezeichnet, braucht ein DOM). */
export function shopNameTexture(): THREE.Texture {
  if (tex) return tex;
  const c = document.createElement('canvas');
  c.width = W; c.height = H * SHOP_NAMES.length;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  SHOP_NAMES.forEach((n, i) => {
    const cat = i >> 2;
    g.font = cat === 1 ? 'italic 700 50px Georgia, serif' : cat === 3 ? '600 44px Verdana, sans-serif' : '800 48px Arial, sans-serif';
    g.fillText(n, W / 2, i * H + H / 2 + 2, W - 24);
  });
  tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}
