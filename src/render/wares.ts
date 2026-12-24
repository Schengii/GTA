import * as THREE from 'three';
import url from './wares.webp?url';

/**
 * Auslagen und Rückwände der gewöhnlichen Läden, in Blender modelliert und gerendert (`scripts/blender/auslagen.py`):
 * vier Spalten wie `cat` im Fassaden-Shader, oben die Auslage hinter der Scheibe (durchsichtig, 2,4 m), unten die Rückwand (3,2 m).
 * Bis das Bild da ist, liest der Shader Deckkraft 0 und zeigt die Wandfarbe des Ladens.
 */
export const waresTexture = new THREE.Texture();
waresTexture.colorSpace = THREE.SRGBColorSpace;
waresTexture.generateMipmaps = true;
waresTexture.minFilter = THREE.LinearMipmapLinearFilter;
waresTexture.anisotropy = 4;
waresTexture.flipY = false; // ImageBitmap: schon beim Einlesen gedreht

let asked = false;
/** Holt das Bild einmal, sobald der erste Fassaden-Shader übersetzt wird; ein Fehlschlag kostet nur die Auslagen. */
export function loadWares(): THREE.Texture {
  if (!asked) {
    asked = true;
    void fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
      .then((img) => { waresTexture.image = img; waresTexture.needsUpdate = true; })
      .catch((e: unknown) => console.warn('Auslagen fehlen', e));
  }
  return waresTexture;
}
