/** Tür zur Hauptstadt Bonn (Startcode, deshalb klein): lädt Gelände, Szene und Kacheln erst, wenn der Spieler in die Nähe kommt oder dorthin reist. */
import type * as THREE from 'three';
import type { ChunkManager } from '../world/chunkManager';
import { fetchBin } from '../binFile';
import { retryLoad } from '../faultGuard';
import { forgetHeights } from '../world/terrain';
import { BONN_EAST, bonnFlut, bonnDist, bonnHeight, bonnReady, bonnTown, setBonnBase } from './region';
import type { Vehicle } from '../vehicles/vehicle';
import type { BonnScene } from './bonnScene';
import type { BonnTraffic } from './traffic';
import type { BonnBahn } from './bahnen';
import type { Alltag } from './alltag';
import type { BonnKontrolle } from './kontrollStart';
import type { BonnWerktag } from './werktagStart';
import type { Garagen } from './garage';
import type { BonnPakete } from './pakete';
import type { Muenster } from './muenster';
import type { Bahnhofshalle } from './bahnhofshalle';
import type { HausDerGeschichte } from './hdg';

/** Ab diesem Abstand (m) lädt alles nach. Das Geländeraster allein kommt schon früher (westlich von `BASE_X`): Die Hügel ringsum richten sich danach. */
const NEAR = 1500, BASE_X = 300;
export const bonnUrl = (name: string) => `${import.meta.env.BASE_URL}bonn/${name}.bin`;

/** `warm`: übersetzt die Shader der neuen Materialien im Hintergrund, bevor die erste Kachel steht. `vehicles`: Fahrzeugliste des Spiels für den Verkehr. */
export function createBonnGate(scene: THREE.Scene, city: ChunkManager, vehicles: Vehicle[], warm: (o: THREE.Object3D) => void) {
  let stimmen: import('./stimmen').PassantenStimmen | null = null, funk: import('./funkverkehr').FunkVerkehr | null = null, town: BonnScene | null = null, traffic: BonnTraffic | null = null, bahn: BonnBahn | null = null, alltag: Alltag | null = null, werktag: BonnWerktag | null = null, kontrolle: BonnKontrolle | null = null, pakete: BonnPakete | null = null, garagen: Garagen | null = null, muenster: Muenster | null = null, halle: Bahnhofshalle | null = null, museum: HausDerGeschichte | null = null, onBahn: ((b: BonnBahn) => void) | null = null, living = false, loading: Promise<void> | null = null, mapping: Promise<void> | null = null, basing: Promise<void> | null = null;
  const loadBase = () => (basing ??= retryLoad(() => fetchBin(bonnUrl('basis'))).then((b) => { setBonnBase(new Uint8Array(b)); forgetHeights(); }).catch((e) => { basing = null; throw e; }));
  /** Karte, Straßennamen und Navi. */
  const loadMap = () => (mapping ??= Promise.all([retryLoad(() => import('./town')), retryLoad(() => fetchBin(bonnUrl('karte')))]).then(([m, b]) => { const t = new m.BonnTown(new Uint8Array(b)); t.houses = (cx, cz) => town?.solids(cx, cz) ?? null; bonnTown.drive = m.bonnDrive; bonnTown.spawn = m.bonnSpawn; bonnTown.spot = m.bonnSpot; bonnTown.map = t; }).catch((e) => { mapping = null; if (import.meta.env.DEV) console.warn('Bonn-Karte:', e); }));
  /** Verkehr, sobald die Karte da ist. */
  const loadLife = () => { if (living) return; living = true; Promise.all([retryLoad(() => import('./traffic')), loadMap(), retryLoad(() => import('./einsatz')).then((e) => retryLoad(e.ladeEinsatz).then(() => e))]).then(([m, , e]) => { if (bonnTown.map) { city.bonnDienst = e.dienstNah; traffic = new m.BonnTraffic(scene, vehicles, bonnTown.map); bonnTown.walk = traffic.walk(city); bonnTown.einsatz = m.einsatzfahrt(traffic); bonnTown.rennen = m.rennen(bonnTown.map); warm(traffic.parked.sample()); void loadPakete(); void loadStimmen(); void loadBahn().then(loadAlltag).then(loadWerktag).then(loadKontrolle); void loadBusse(traffic); void retryLoad(() => import('./radfahrer')).then((r) => { traffic!.raeder = new r.Raeder(traffic!); }).catch((err) => { if (import.meta.env.DEV) console.warn('Bonner Radfahrer:', err); }); void loadBehoerden(); } else living = false; }).catch(() => { living = false; }); };
  /** BKA, LKA, SEK, GSG 9 und der Funk der Einsatzkräfte. */
  const loadBehoerden = () => Promise.all([retryLoad(() => import('./behoerden')), retryLoad(() => import('./funkverkehr')), retryLoad(() => import('../traffic/rescue'))]).then(([b, f, r]) => b.ladeBehoerden().then((k) => { funk = new f.FunkVerkehr(k, r.towKindFor); })).catch((e) => { if (import.meta.env.DEV) console.warn('Bonner Behörden:', e); });
  const loadBusse = (t: BonnTraffic) => Promise.all([retryLoad(() => import('./busse')), retryLoad(() => fetchBin(bonnUrl('bus')))]).then(([m, b]) => m.ladeBusse(new Uint8Array(b), t)).then((q) => { t.busse = q; city.bonnStops = (x, z, r) => q.halteNah(x, z, r); }).catch((e) => { if (import.meta.env.DEV) console.warn('Bonner Busse:', e); });
  /** Züge und Schranken, zuletzt: Bis sie da sind, bleiben die Gleise leer. */
  const loadBahn = () => retryLoad(() => import('./bahnStart')).then((m) => m.ladeBahn(scene, city, warm, bonnUrl('bahn'))).then((b) => { bahn = b; onBahn?.(b); }).catch((e) => { if (import.meta.env.DEV) console.warn('Bonner Bahnen:', e); }).then(() => retryLoad(() => import('./garage'))).then((m) => { warm(m.garagenMuster()); const g = new m.Garagen(scene, bonnTown.unten), dienst = city.bonnDienst; bonnTown.unten = garagen = g; if (traffic) traffic.garagen = g; city.bonnDienst = (x, z, r) => [...g.plaetze(x, z, r), ...(dienst?.(x, z, r) ?? [])]; }).catch((e) => { if (import.meta.env.DEV) console.warn('Bonner Garagen:', e); }).then(() => retryLoad(() => import('./muenster'))).then((m) => { warm(m.muensterMuster()); bonnTown.unten = muenster = new m.Muenster(scene, bonnTown.unten); if (traffic) traffic.muenster = muenster; }).catch((e) => { if (import.meta.env.DEV) console.warn('Bonner Münster:', e); }).then(() => retryLoad(() => import('./bahnhofshalle'))).then((m) => { warm(m.hallenMuster()); bonnTown.unten = halle = new m.Bahnhofshalle(scene, bonnTown.unten, () => m.zeilen(bahn)); if (traffic) traffic.halle = halle; }).catch((e) => { if (import.meta.env.DEV) console.warn('Bonner Bahnhofshalle:', e); }).then(() => retryLoad(() => import('./hdg'))).then((m) => { warm(m.hausMuster()); bonnTown.unten = museum = new m.HausDerGeschichte(scene, bonnTown.unten); if (traffic) traffic.museum = museum; }).catch((e) => { if (import.meta.env.DEV) console.warn('Haus der Geschichte:', e); });
  /** Wochenmarkt, Biergärten, Picknick und Wartende an Schulen. */
  const loadPakete = () => retryLoad(() => import('./pakete')).then((m) => { pakete = new m.BonnPakete(scene, bonnHeight); }).catch((e) => { if (import.meta.env.DEV) console.warn('Bonner Päckchen:', e); });
  const loadAlltag = () => retryLoad(() => import('./alltagStart')).then((m) => m.ladeAlltag(scene, city, warm, bonnUrl('orte'))).then((a) => { alltag = a; }).catch((e) => { if (import.meta.env.DEV) console.warn('Bonner Alltag:', e); });
  /** Tagesbaustellen, Müllabfuhr und Kehrmaschinen. */
  const loadWerktag = () => retryLoad(() => import('./werktagStart')).then((m) => m.ladeWerktag(scene, city, warm, traffic!, vehicles)).then((w) => { werktag = w; }).catch((e) => { if (import.meta.env.DEV) console.warn('Bonner Werktag:', e); });
  /** Was Passanten sagen. */
  const loadStimmen = () => retryLoad(() => import('./stimmen')).then((m) => { stimmen = new m.PassantenStimmen(); }).catch((e) => { if (import.meta.env.DEV) console.warn('Bonner Stimmen:', e); });
  /** Blitzer und Verkehrskontrollen; `kontrollEnv` setzt `main.ts`. */
  const loadKontrolle = () => retryLoad(() => import('./kontrollStart')).then((m) => m.ladeKontrolle(scene, city, warm, traffic!)).then((k) => { kontrolle = k; }).catch((e) => { if (import.meta.env.DEV) console.warn('Bonner Kontrollen:', e); });
  const load = () => (loadLife(), loading ??= Promise.all([retryLoad(() => import('./bonnScene')), bonnReady() ? null : loadBase()]).then(([m]) => {
    warm(m.sampleMeshes()); town = new m.BonnScene(scene, (cx, cz) => abs(`${cx}_${cz}`)); city.bonn = town;
  }).catch((e) => { loading = null; if (import.meta.env.DEV) console.warn('Bonn:', e); }));
  /** Bis dahin (ms) gehören die Kacheln dem Reiseziel (`arrive`): Der Aufruf je Bild am alten Standort räumte sie sonst gleich wieder ab. */
  let reise = 0, ziel: { x: number; z: number } | null = null; const HALTEN = 4000;
  /** Hochwasser: gewünscht, geschaltet und in Verkehr, Wegenetz und Schifffahrt eingetragen (die laden nacheinander). */
  let flut = false, wasser: THREE.Material | null = null, trocken: (() => void) | null = null, hw: typeof import('./hochwasser') | null = null, holt = false, netz = false, verkehr: BonnTraffic | null = null, ort: Alltag | null = null, nass = () => {};
  const pegel = () => {
    if (flut && !hw) { if (!holt) { holt = true; retryLoad(() => import('./hochwasser')).then((m) => { hw = m; }).catch(() => { holt = false; }); } return; } if (!hw || !bonnReady()) return;
    if (flut !== !!bonnFlut.hoehe) { if (flut) trocken = hw.flutAn(scene, wasser!); else { trocken?.(); trocken = null; } ort = null; verkehr = null; netz = false; nass(); }
    const an = flut; if (town) town.schiffe.ruht = town.faehren.ruht = an; if (alltag && ort !== alltag) { ort = alltag; alltag.neu(); werktag?.neu(); kontrolle?.neu(); }
    if (!netz && bonnTown.map) { netz = true; hw.flutNetz(bonnTown.map.drive, an); hw.flutNetz(bonnTown.map.foot, an); } if (netz && traffic && verkehr !== traffic) { verkehr = traffic; traffic.flut(bonnTown.map!.drive.zu); }
  };
  let weit = 0; const abs = (name: string) => new URL(bonnUrl(name), document.baseURI).href;
  return {
    /** Fernsicht je Bild: 0 = Dunst wie überall, 1 = klar bis zum Siebengebirge. `trueb` = schlechte Sicht 0..1, `weite` = Faktor der Grafikstufe. */
    sight(x: number, z: number, trueb: number, weite: number): number {
      const nah = town && weite > 0 && x < BONN_EAST ? Math.min(1, Math.max(0, (1100 - bonnDist(x, z)) / 700)) : 0; if (!nah && !weit) return 0;
      const f = nah ? town!.far(x, z, weite, (k) => city.has(k), (name) => abs(`fern/${name}`)) : town!.fern!, ziel = f.ready ? nah * Math.max(0, 1 - trueb * 1.5) : 0; weit += (ziel - weit) * 0.05; if (Math.abs(ziel - weit) < 0.003) weit = ziel; f.group.visible = weit > 0; return weit;
    },
    /** Zeigt die Fernfassung diesen Chunk (`x,z`)? Dann lässt ihn die Fernstadt aus. */
    covers(key: string) { const [cx, cz] = key.split(',').map(Number); return !!town?.fern?.covers(cx, cz); },
    load, loadMap, get stimmen() { return stimmen; }, get town() { return town; }, get funk() { return funk; }, get traffic() { return traffic; }, get bahn() { return bahn; }, get alltag() { return alltag; }, get werktag() { return werktag; }, get kontrolle() { return kontrolle; }, get pakete() { return pakete; }, get garagen() { return garagen; }, get muenster() { return muenster; }, get halle() { return halle; }, get museum() { return museum; }, /** Uhrzeit 0 bis 24 für Anzeigetafel und Besucher */ set stunde(h: number) { if (halle) halle.stunde = h; if (museum) museum.stunde = h; }, /** Einmal, sobald die Bahnen da sind (Ton anschließen). */ set onBahn(f: (b: BonnBahn) => void) { onBahn = f; },
    update(x: number, z: number, builds = 1, dt = 0) { if (ziel) { if (performance.now() < reise && Math.hypot(x - ziel.x, z - ziel.z) > 200) return; ziel = null; } if (x > BONN_EAST + NEAR) { if (town?.count) town.update(x, z); if (x < BASE_X && !basing && !bonnReady()) loadBase().catch(() => {}); return; } if (!town) { if (bonnDist(x, z) < NEAR) void load(); return; } town.update(x, z, builds, dt); town.near(x, z); if (flut || hw) pegel(); },
    /** Hochwasser ein- oder ausschalten; `mat` = Material der Wasserfläche, `danach` läuft nach jedem Wechsel. */
    flut(an: boolean, mat: THREE.Material, danach: () => void) { flut = an; wasser = mat; nass = danach; },
    /** Wartet, bis die Umgebung einer Stelle steht (Schnellreise), höchstens `ms`. */
    async arrive(x: number, z: number, ms = 15000) {
      await load(); const end = performance.now() + ms, hier = { x, z }; ziel = hier; reise = end + HALTEN; while (town && !town.ready(x, z) && performance.now() < end) { town.update(x, z, 2); await new Promise((ok) => setTimeout(ok, 30)); }
      if (ziel === hier) reise = performance.now() + HALTEN;
    },
  };
}
export type BonnGate = ReturnType<typeof createBonnGate>;
