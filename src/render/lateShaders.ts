/**
 * Shader, die beim Start noch niemand braucht (nachgeladen, `main.ts` übersetzt sie kurz nach dem ersten Bild im Hintergrund): Innenräume,
 * Leuchtspuren, gesprungene Scheiben, abgerissene Wagenteile, Lichtkegel. Ohne das stockt das erste Betreten eines Raums und die erste
 * Explosion. Three.js wählt das Programm nach den Eigenschaften des Materials, ein gleich eingestelltes Material genügt also.
 */
import * as THREE from 'three';
import { crackedGlassMat } from '../vehicles/vehicle';

/** Je ein kleines Dreieck mit jeder Materialart; wird nur übersetzt, nie gezeichnet. */
export function lateShaders(): THREE.Group {
  const map = new THREE.DataTexture(new Uint8Array(4), 1, 1), group = new THREE.Group();
  map.colorSpace = THREE.SRGBColorSpace;
  const geometry = (normal: boolean) => {
    const g = new THREE.BufferGeometry(), put = (n: string, size: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(new Array(3 * size).fill(0), size));
    put('position', 3); put('uv', 2); put('color', 3); if (normal) put('normal', 3);
    return g;
  };
  const lit = geometry(true), bare = geometry(false), add = (geo: THREE.BufferGeometry, ...mats: THREE.Material[]) => { for (const m of mats) group.add(new THREE.Mesh(geo, m)); };
  const { MeshLambertMaterial: Lambert, MeshPhongMaterial: Phong, MeshBasicMaterial: Basic } = THREE;
  // Innenräume: Tapete, blanker Boden, Decke mit Restlicht, Schilder, Bodenschatten, Glas; Ausblick und Lichtflecken ohne Normalen
  add(lit, new Lambert({ map, vertexColors: true }), new Phong({ map, vertexColors: true }), new Lambert({ map, emissiveMap: map, vertexColors: true }), new Lambert({ map }), new Lambert({ transparent: true }));
  for (const geo of [lit, bare]) add(geo, new Basic({ map }), new Basic({ map, transparent: true }));
  // Leuchtspur, abgerissene Teile, gesprungene Scheiben, Lichtkegel der Züge und Laternen
  add(lit, new Basic({ fog: false }), new Phong({ vertexColors: true, side: THREE.DoubleSide }), crackedGlassMat, new Basic({ vertexColors: true, transparent: true, side: THREE.DoubleSide, forceSinglePass: true }));
  add(bare, new Basic({ vertexColors: true, transparent: true, side: THREE.DoubleSide, forceSinglePass: true }), new Basic({ vertexColors: true, transparent: true }));
  group.add(new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, fog: false }))); // Blaulichtschein
  return group;
}
