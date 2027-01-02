/** Lädt Blitzer und Verkehrskontrollen in Bonn (nachgeladen von `gate.ts`, nach den Baustellen, deren Handgriffe sie mitbenutzen). */
import * as THREE from 'three';
import type { Verstoss } from '../gameplay/bussgeld';
import { type Ahndung, ahnde as ahndeAkte, aktenText, darfFahren, leereAkte, parseAkte, tempoFolgen } from '../gameplay/fahreignung';
import { loadModels } from '../vehicles/carData';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { type BlitzerEnv, type BlitzerLage, Blitzer, blitzerMuster } from './blitzer';
import type { Messstelle } from './blitzerplan';
import kontrolleUrl from './kontrolle.bin?url';
import { type KontrollEnv, type KontrollLage, Kontrollen } from './kontrolle';
import type { BonnTraffic } from './traffic';
import { type RechtEnv, type RechtLage, Verkehrsrecht, type Verwahrt, parseVerwahrt } from './verkehrsrecht';
import { werkMuster } from './werkzeug';

export interface RechtStand { akte?: unknown; hof?: Verwahrt[] | unknown }

export async function ladeKontrolle(scene: THREE.Scene, city: ChunkManager, warm: (o: THREE.Object3D) => void, traffic: BonnTraffic) {
  await loadModels(kontrolleUrl); const m = new THREE.Group(); m.add(werkMuster(), blitzerMuster()); warm(m);
  return {
    blitzer: null as Blitzer | null, stellen: null as Kontrollen | null, recht: null as Verkehrsrecht | null, akte: leereAkte(),
    /** Verbindung zum Spiel (Geld, Fahndung, Töne), einmal von `main.ts`. */
    verbinde(s: SpielEnv, stand: RechtStand | null) {
      const akte = this.akte = parseAkte(stand?.akte, s.jetzt()), ahnde = (was: string, f: Ahndung, tempo = 0) => { const n = f.betrag ? s.zahle(f.betrag) : 0; s.banner([f.betrag ? `${was}  -${n} €` : was, ...ahndeAkte(akte, f, s.jetzt(), tempo)].join(' · ')); };
      const e = { ...s, scene, ahnde, schein: () => darfFahren(akte, s.jetzt()), drivers: () => traffic.drivers, stellplatz: (x: number, z: number) => city.parkingNear(x, z, 1.8).length > 0, frei: (x: number, z: number, r: number) => !city.pushOutCircle(x, z, r), geblitzt: (q: Verstoss, m: Messstelle, v: Vehicle) => { if (s.geblitzt(q, m, v)) ahnde(`GEBLITZT: ${q.kmh} STATT ${m.erlaubt} KM/H`, { betrag: q.betrag, ...tempoFolgen(q.zuviel, m.innerorts) }, q.zuviel); } };
      this.blitzer = new Blitzer(scene, city, traffic.roads, e); this.stellen = new Kontrollen(scene, city, traffic.roads, e); this.recht = new Verkehrsrecht(traffic.roads, e); this.recht.hof = parseVerwahrt(stand?.hof, s.jetzt());
    },
    /** Für den Spielstand. */
    sichern(): RechtStand { return { akte: this.akte, hof: this.recht?.hof ?? [] }; },
    text(jetzt: number) { return aktenText(this.akte, jetzt); },
    update(dt: number, u: Omit<BlitzerLage & KontrollLage, 'fahrer'> & RechtLage) { this.recht?.update(dt, u); this.blitzer?.update(dt, u); this.stellen?.update(dt, { ...u, fahrer: traffic.drivers }); },
    schreck(x: number, z: number, r?: number) { this.stellen?.schreck(x, z, r); }, neu() { this.blitzer?.neu(traffic.vehicles); this.stellen?.neu(traffic.vehicles); },
  };
}
/** Was `main.ts` beisteuert; Ahndung und Führerschein ergänzt `verbinde`. `geblitzt` liefert, ob der Spieler zahlen muss. */
type SpielEnv = Omit<BlitzerEnv & KontrollEnv & RechtEnv, 'geblitzt' | 'ahnde' | 'schein' | 'scene' | 'drivers' | 'stellplatz' | 'frei'> & { geblitzt(v: Verstoss, m: Messstelle, wagen: Vehicle): boolean; jetzt(): number };
export type BonnKontrolle = Awaited<ReturnType<typeof ladeKontrolle>>;
