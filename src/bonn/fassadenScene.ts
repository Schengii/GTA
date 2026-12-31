/** Stellt die Bauteile an Bonner Fassaden auf (`fassaden.ts` rechnet sie im Hintergrund aus, Modelle in `fassaden.bin`). Nachgeladen mit `bonnScene.ts`. */
import type * as THREE from 'three';
import { loadModels } from '../vehicles/carData';
import { facadeGeometry, facadeMaterial } from '../world/facadeScene';
import { PartField, partMatrix, type Batch, type Panel } from '../world/partField';
import { NAMEN, TEIL, TEILE, WAND, type FassadenDaten, type Teil } from './fassaden';
import url from './fassaden.bin?url';
import ladenUrl from './laeden.bin?url';
import wohnUrl from './wohnhaus.bin?url';
import gartenUrl from './garten.bin?url';
import freizeitUrl from './freizeit.bin?url';
import friedhofUrl from './friedhof.bin?url';
import parkenUrl from './parken.bin?url';
import strassenbildUrl from './strassenbild.bin?url';
import { FREIZEIT } from './freizeit';

/** Sichtweiten (m): Fenster und Kleinteile, Gliederung und Balkone, Erker und Gauben. */
export const REACH = { fine: 55, mid: 105, wide: 190 } as const;
const CASTS: ReadonlySet<Teil> = new Set<Teil>(['Steinbalkon', 'Eisenbalkon', 'Stuckerker', 'Stuckerker-Fuss', 'Stuckerker-Haube', 'Ziergiebel', 'Mansardgaube', 'Giebelgaube', 'Stichgaube', 'Schleppgaube', 'Stuckportal-Treppe', 'Stuckportal-Rundtreppe', 'Betonbalkon', 'Brettbalkon', 'Stabbalkon', 'Glasbalkon', 'Vordach-Beton', 'Vordach-Ziegel', 'Wohnmarkise', 'Terrasse', 'Ladenvordach', 'Ladenmarkise-Weit', 'Ausleger-Fahne', 'Kleiderstaender', 'Blumentreppe', 'Obstauslage', 'Strassencafe', 'Stehtisch-Imbiss', 'Buecherwagen', 'Buchskuebel',
  'Gartensitzgruppe', 'Sonnenschirm-Garten', 'Trampolin', 'Gartenschaukel', 'Kinderturm', 'Hochbeet', 'Gewaechshaus-Garten', 'Kompost', 'Holzstapel', 'Gartentor', 'Rundbecken',
  'Grabsteine-1', 'Grabsteine-2', 'Grabsteine-3', 'Grabsteine-4',
  ...FREIZEIT.filter((f) => 'wirft' in f).map((f) => f.name)]);
export const loadFassaden = () => Promise.all([loadModels(url), loadModels(wohnUrl), loadModels(ladenUrl), loadModels(gartenUrl), loadModels(freizeitUrl), loadModels(friedhofUrl), loadModels(parkenUrl), loadModels(strassenbildUrl)]);

/** Zahlenfeld einer Kachel → Wände mit Instanzmatrizen. */
export function tafeln({ waende, teile }: FassadenDaten): Panel<Teil>[] {
  const out: Panel<Teil>[] = [];
  for (let k = 0; k < waende.length; k += WAND) {
    const [x, y, z, r, nx, nz, cr, cg, cb, von, n] = waende.subarray(k, k + WAND), nach = new Map<number, number[]>(), dreh = nx || nz ? [nx, nz] : null;
    for (let i = von; i < von + n; i++) { const m = teile[i * TEIL], l = nach.get(m); if (l) l.push(i); else nach.set(m, [i]); }
    // Gauben sind von allen Seiten zu sehen; ihre Richtung steht in der letzten Zahl der Wand
    const s = dreh ? nx : Math.sin(waende[k + 11]), c = dreh ? nz : Math.cos(waende[k + 11]);
    const batches = [...nach].map(([m, list]): Batch<Teil> => {
      const mat = new Float32Array(list.length * 16), col = new Float32Array(list.length * 3);
      list.forEach((i, q) => { const a = i * TEIL; partMatrix(mat, q * 16, s, c, teile[a + 1], teile[a + 2], teile[a + 3], teile[a + 4], teile[a + 5], teile[a + 6]); const f = teile[a + 7], l = (b: number) => (((f >> b) & 255) / 255) ** 2.2; col.set(f ? [l(16), l(8), l(0)] : [cr, cg, cb], q * 3); });
      return { model: NAMEN[m], ring: TEILE[NAMEN[m]], n: list.length, m: mat, c: col };
    });
    out.push({ x, y, z, r, nx, nz, batches });
  }
  return out;
}

export class BonnFassaden extends PartField<Teil> {
  private tiles = new Map<string, Panel<Teil>[]>(); private fresh = false;
  constructor(parent: THREE.Object3D) { super('bonn-fassaden', TEILE, REACH, CASTS, facadeGeometry, facadeMaterial); parent.add(this.group); }
  add(key: string, d: FassadenDaten) { this.tiles.set(key, tafeln(d)); this.fresh = true; }
  drop(key: string) { if (this.tiles.delete(key)) this.fresh = true; }
  /** Je Bild vor dem Zeichnen; `scale` streckt die Sichtweiten mit der Grafikstufe. */
  update(camera: THREE.PerspectiveCamera, scale = 1) { const f = this.fresh; this.fresh = false; this.show(this.tiles.values(), camera, scale, f); }
}
