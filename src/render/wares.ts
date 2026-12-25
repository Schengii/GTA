import * as THREE from 'three';
import url from './wares.webp?url';

/** Bildatlas aus Blender: leere Textur (Deckkraft 0), bis das Bild da ist; geholt wird es beim ersten Aufruf. Auch für die Bonner Läden (`bonn/materials.ts`). */
export function bildAtlas(quelle: string): () => THREE.Texture {
  const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.flipY = false; // ImageBitmap: schon beim Einlesen gedreht
  let asked = false;
  return () => {
    if (!asked) {
      asked = true;
      void fetch(quelle).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
        .then((b) => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
        .then((img) => { t.image = img; t.needsUpdate = true; })
        .catch((e: unknown) => console.warn('Auslagen fehlen', e)); // ein Fehlschlag kostet nur die Auslagen
    }
    return t;
  };
}

/**
 * Auslagen und Rückwände der gewöhnlichen Läden, in Blender modelliert und gerendert (`scripts/blender/auslagen.py`):
 * vier Spalten wie `cat` im Fassaden-Shader, oben die Auslage hinter der Scheibe (durchsichtig, 2,4 m), unten die Rückwand (3,2 m).
 * Bis das Bild da ist, liest der Shader Deckkraft 0 und zeigt die Wandfarbe des Ladens.
 */
export const loadWares = bildAtlas(url);
