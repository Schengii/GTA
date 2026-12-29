import * as THREE from 'three';
import { carModel, loadModels } from '../vehicles/carData';
import { modelKit } from './modelKit';
import url from './furnishing.bin?url';
import { loadGear } from '../traffic/gearModels';
import shopUrl from './shopfit.bin?url';
import bonnUrl from './bonnshops.bin?url';
import dutyUrl from './duty.bin?url';
import roomsUrl from './rooms.bin?url';
import prisonUrl from './prison.bin?url';
import shellUrl from './shell.bin?url';

/** Einrichtung der Innenräume aus Blender (`scripts/blender/einrichtung.py`): Maße in Metern, Vorderseite +z, Fuß bei y = 0. */
export type Furnishing = 'Sofa' | 'Sessel' | 'Couchtisch' | 'Bett' | 'Nachttisch' | 'Esstisch' | 'Stuhl' | 'Schalenstuhl' | 'Buerostuhl' | 'Schreibtisch' | 'Schultisch' | 'Cafetisch'
  | 'Kaffeemaschine' | 'Buecherregal' | 'Buecherwand' | 'Fernseher' | 'Pflanze' | 'Kueche' | 'Stehlampe' | 'Kleiderschrank' | 'Tresor' | 'Waffenschrank' | 'Kirchenbank' | 'Altar'
  | 'Laufband' | 'Hantelbank' | 'Kurzhanteln' | 'Krankenbett' | 'Stockbett' | 'Spind' | 'Aktenschrank' | 'Wartebank' | 'Tresen' | 'Tresenkurz' | 'Kiste' | 'Werkbank' | 'Gepaeckwagen'
  | 'Konferenztisch' | 'Kindertisch' | 'Wasserspender' | 'Kuchenplatte';
/** Ladeneinrichtung (`scripts/blender/laden.py` → `shopfit.bin`), gleiche Regeln. */
export type ShopFitting = 'Warenregal' | 'Getraenkewand' | 'Tabakregal' | 'Kaffeestation' | 'Zeitungsstaender' | 'Sitzbank' | 'Dinertisch' | 'Barhocker' | 'Pendelleuchte' | 'Bestellterminal'
  | 'Musikbox' | 'Imbisskueche' | 'Broetchenregal' | 'Tablettstation' | 'Schmuckvitrine' | 'Schmucktheke' | 'Kronleuchter' | 'Tresortuer' | 'Banktresor' | 'Hebesaeule' | 'Reifenmontage' | 'Wuchtmaschine'
  | 'Kompressor' | 'Diagnosewagen' | 'Reifenregal' | 'Oelfass' | 'Werkstattwagen' | 'Werkzeugwand' | 'Teileregal' | 'Rolltor' | 'Geldautomat' | 'Absperrpfosten' | 'Kordel' | 'Waffentheke'
  | 'Westenpuppe' | 'Serverschrank' | 'Kartentisch';
/** Ausstattung der Diensträume, des Bahnhofs und des Terminals (`scripts/blender/wachen.py` → `duty.bin`), dazu die Trage der Sanitäter (`traffic/gear.bin`). */
export type DutyFitting = 'Zellengitter' | 'Zellenpritsche' | 'Zellensanitaer' | 'Schluesselschrank' | 'Metalldetektor' | 'Erfassungstisch' | 'Nummernautomat' | 'Fahne-DE' | 'Fahne-Stadt' | 'Holzbank'
  | 'Wandloescher' | 'Einsatzspind' | 'Atemschutzwand' | 'Schlauchhaspel' | 'Geraetewand' | 'Schlauchregal' | 'Rutschstange' | 'Kuehlschrank' | 'Notfallrucksack' | 'Sauerstoffgestell'
  | 'Materialregal' | 'Medikamentenschrank' | 'Defibrillator' | 'Verbandkasten' | 'Behandlungsliege' | 'Infusionsstaender' | 'Waschplatz' | 'Vitalmonitor' | 'Trennvorhang' | 'Rollstuhl'
  | 'Snackautomat' | 'Kartenautomat' | 'Schliessfaecher' | 'Baeckertheke' | 'Checkin' | 'Roentgenband' | 'Infosaeule' | 'DutyFree' | 'Trage-Liege' | 'Trage-Beine' | 'Trage-Rollen';
/** Tower, Hangar, Autohaus, Makler, FBI, Kaserne, Hotel, Fitnessstudio, Kindergarten und Friseur (`scripts/blender/raeume.py` → `rooms.bin`). */
export type RoomFitting = 'Lotsenpult' | 'Flugstreifen' | 'Planungstisch' | 'Fernglas' | 'Tragflaeche' | 'Triebwerk' | 'Wandpropeller' | 'Flugzeugraeder' | 'Lagerregal' | 'Preisstaender'
  | 'Prospektstaender' | 'Felgenwand' | 'Podest' | 'Viertelmodell' | 'Zugangsschleuse' | 'Fusskiste' | 'Hotelsaeule' | 'Aufzugtuer' | 'Schluesselfaecher'
  | 'Kraftstation' | 'Boxsack' | 'Rudergeraet' | 'Ergometer' | 'Spielhaus' | 'Schaukelpferd' | 'Spielzeugregal'
  | 'Frisierstuhl' | 'Frisierplatz' | 'Waschsessel' | 'Trockenhaube' | 'Barbiersaeule' | 'Produktregal' | 'Friseurwagen' | 'Friseurumhang' | 'Haarreste';
/** Zellentrakt, Aufnahme und Requisiten der Haft (`scripts/blender/gefaengnis.py` → `prison.bin`). */
export type PrisonFitting = 'Zellentrakt' | 'Zellentuer' | 'Schleusentor' | 'Hafttisch' | 'Zellenpult' | 'Fotowand' | 'Fotostativ' | 'Kleiderkammer' | 'Besuchertelefon' | 'Namenstafel' | 'Handschellen' | 'Effektenkiste'
  | 'Eisensaege' | 'Gefaengnistor';
/** Bauteile der Raumhülle (`scripts/blender/raumhuelle.py` → `shell.bin`), aufgestellt von `roomShell.ts`. Deckenteile hängen von y = 0. */
export type ShellFitting = 'Fussleiste' | 'Fussleiste-hoch' | 'Stuck' | 'Zahnstuck' | 'Wandbord' | 'Kassettenwand' | 'Bretterwand' | 'Wandpfeiler' | 'Steinvorlage' | 'Deckenkassette' | 'Holzbalken' | 'Stahltraeger'
  | 'Luftrohr' | 'Luftauslass' | 'Luftgitter' | 'Rauchmelder' | 'Rasterleuchte' | 'Lichtband' | 'Hallenstrahler' | 'Kugelleuchte' | 'Schirmleuchte' | 'Radleuchter' | 'Strahlerschiene' | 'Innenfenster' | 'Gardinen'
  | 'Jalousie' | 'Heizkoerper' | 'Kirchenfenster' | 'Ladentuer' | 'Holztuer' | 'Stahltuer' | 'Wandschild' | 'Fluchtweg' | 'Lichtschalter' | 'Steckdose';

/** Bonner Läden (`scripts/blender/bonn_raeume.py` → `bonnshops.bin`), Grundrisse in `bonnShopLayout.ts`. */
export type BonnFitting = import('./bonnShopLayout').LadenMoebel | 'Sehtafel';
let loading: Promise<void> | null = null;
/** Modelle laden, bevor der erste Innenraum gebaut wird (nach einem Fehler erneut). */
export const loadFurnishing = () => loading ??= Promise.all([loadModels(url), loadModels(shopUrl), loadModels(dutyUrl), loadModels(roomsUrl), loadModels(prisonUrl), loadModels(shellUrl), loadGear()]).then(() => {}).catch((e: unknown) => { loading = null; throw e; });

let bonnLaden: Promise<void> | null = null;
/** Einrichtung der Bonner Läden (`scripts/blender/bonn_raeume.py`), geladen erst in Bonn. */
export const loadBonnShops = () => bonnLaden ??= loadModels(bonnUrl).catch((e: unknown) => { bonnLaden = null; throw e; });
export const bonnShopsReady = () => !!carModel('Brotwand');

/** Oberkante des Bodens in den Innenräumen. */
const FLOOR = 0.1;
const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true }), glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
/** Leuchten und Bildschirme aller Räume dimmen (1 = an); es ist immer nur ein Raum zu sehen. */
export const glowLevel = (k: number) => { glowMat.color.setScalar(k); };

/** Einzelnes Modell als eigene Gruppe (bewegliche Teile, Requisiten in der Hand), Ursprung wie im Modell. */
export function single(model: Parameters<ReturnType<typeof furnish>['put']>[0], tint?: number): THREE.Group {
  const g = new THREE.Group(), kit = modelKit().put(model, 0, 0, 0, 0, tint);
  for (const [geo, mat] of [[kit.solid(), solidMat], [kit.glow(), glowMat]] as const) if (geo) g.add(new THREE.Mesh(geo, mat));
  return g;
}

/** Sammelt Möbel eines Raums und fasst sie zu höchstens zwei Meshes zusammen (matt und leuchtend). */
export function furnish() {
  const kit = modelKit();
  const api = {
    /** Stellt ein Möbel auf: Lage im Raum, Drehung, Farbe des Bezugs (`stoff`), Maßstab, Höhe über dem Boden. */
    put(model: Furnishing | ShopFitting | DutyFitting | RoomFitting | PrisonFitting | ShellFitting | BonnFitting, x: number, z: number, ry = 0, tint?: number, s?: number | [number, number, number], y = 0) { kit.put(model, x, FLOOR + y, z, ry, tint, s); return api; },
    /** Hängt die fertigen Meshes in die Gruppe. */
    into(group: THREE.Object3D) {
      for (const [g, mat] of [[kit.solid(), solidMat], [kit.glow(), glowMat]] as const) {
        if (!g) continue;
        const mesh = new THREE.Mesh(g, mat);
        mesh.name = 'einrichtung';
        group.add(mesh);
      }
    },
  };
  return api;
}
