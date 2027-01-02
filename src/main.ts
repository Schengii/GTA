import { manualTime, noRender } from './devFlags';
import { frameSteps } from './timestep';
import { createFaultGuard, isOwnError, retryLoad, type FaultView } from './faultGuard';
import { createFuel } from './gameplay/fuel';
import { createHud, createLine, dialTop, wayBeats } from './ui/hud';
import * as THREE from 'three';
import { loadGear } from './traffic/gearModels';
import { ChunkFeed } from './world/chunkFeed';
import { createBonnGate } from './bonn/gate';
import { BONN_EAST, bonnFlutAt, bonnTown, bonnWasser, inBonn } from './bonn/region';
import { ChunkManager, PEOPLE_REACH, sampleChunkMeshes, setStreetPower, slowShaderMeshes } from './world/chunkManager';
import { BLOCK, ROAD, PRISON_BLOCK, groundHeight, deckNear, CHUNK_SIZE } from './world/city';
import { type Jahreszeit, WINTER, jahreszeit, schneeTakt, schneedecke, stelleJahr } from './world/jahreszeit';
import { TAGE, kalender, stelleUhr } from './world/wochentag';
import { setKahl } from './world/treeData';
import { DEFAULT_SETTINGS, QUALITY, SETTINGS_KEY, changeSetting, parseSettings, pixelRatioFor, settingRows, type Settings } from './ui/settings';
import { Vehicle, VEHICLE_SPECS, type DriveInput, type VehicleSpec, collideVehicles, roadConditions, transitEvents } from './vehicles/vehicle';
import './modelsLoad';
import { createHuman, randomLook } from './npc/human';
import { createCine } from './gameplay/cine';
import { createMissionRun } from './gameplay/missionRun';
import { airLift, airView, createAtmosphere, farView, nahGrenze } from './render/atmosphere';
import { TaxiJob } from './gameplay/taxi';
import { Bullets } from './combat/bullets';
import { Grenades } from './combat/grenades';
import { Gear } from './gameplay/gear';
import { AMMO_PACK, Loadout, WEAPONS, MeleeCombo, pickMeleeTarget, canDriveBy, carWeaponSwap, restoreCarSwap, type WeaponId } from './combat/weapons';
import { installAutoDispose } from './render/autoDispose';
import { EjectedDrivers } from './gameplay/ejected';
import { DebrisField } from './gameplay/debris';
import { createVehicleDamage } from './vehicles/damageWiring';
import { createBankAlarm, createJail, jailTime, type LockupEnv } from './gameplay/lockups';
import type { StationRuns } from './traffic/stationRuns';
import type { createShopHoldup } from './gameplay/holdup';
import type { createStallRunner, createVanHeistRunner } from './gameplay/holdupWiring';
import { createRepairCrewShell } from './traffic/repairCrewShell';
import { blessedTerms, fitnessBonus } from './gameplay/wellness';
import type { NavPoint, createNav } from './ui/navRoute';
import { AutoBlinker, routeTurn } from './vehicles/autoBlinker';
import { DIFFICULTIES } from './gameplay/difficulty';
import { ramps } from './world/ramps';
import { buildRampMesh, RampDetail } from './world/rampMesh';
import { BridgeArches } from './world/bridgeArch';
import { SITE_REACH, SITE_CENTERS } from './world/siteLayout';
import { BONN_COLLECTIBLES, COLLECTIBLE_COUNT, collectibleAt, collectibles, foundCount, isFound, markFound, pickupReward } from './world/collectibles';
import { buildPackageMesh, updatePackageMesh } from './world/collectibleMesh';
import { StuntTracker, STUNT_XP, stuntCount, stuntMessage } from './gameplay/stunts';
import { doorAccess, nightClosed } from './gameplay/doorAccess';
import { exitSpot } from './vehicles/exitSpot';
import type * as DriveSkillMod from './gameplay/driveSkill';
import type { DriveSkill, SkillEvent } from './gameplay/driveSkill';
import { createDispatchShell } from './traffic/dispatchWiring';
import type { JobContact } from './gameplay/phone';
import type { PhoneKit } from './ui/phoneKit';
import { createPlaceLabel } from './ui/placeLabel';
import { createWeaponMenu } from './ui/weaponMenu';
import { AIM_POSES, heldModel, weaponMesh, type HeldId } from './combat/models';
import { MOD_IDS, SCOPE_ZOOM, modRow } from './combat/mods';
import { carCover } from './combat/cover';
import { weaponIcon } from './ui/weaponIcons';
import { HitboxDebug } from './combat/debug';
import { HUMAN } from './combat/hitbox';
import { PedestrianManager, sidewalkPoint, type Ped } from './npc/pedestrians';
import { TrafficManager } from './traffic/trafficManager';
import type { CountryTraffic } from './traffic/countryTraffic';
import type { Wildlife } from './world/wildlife';
import { PHOTO_KINDS, PhotoAlbum, photoCount } from './gameplay/photo';
import { FISH, createFishing, fishCount } from './gameplay/fishing';
import { claimGoals, goalViews, rollDay } from './gameplay/dailyGoals';
import { achRows, unlockAchievements } from './gameplay/achievements';
import { ParkedCars } from './vehicles/parkedCars';
import type { RescueHooks, RescueService } from './traffic/rescue';
import type { MedicService } from './traffic/medics';
import type { Casualty } from './npc/firstAid';
import { BRIBE, BRIBE_AMMO } from './traffic/hospitalTerms';
import type { BusPassengers } from './traffic/busPassengers';
import { ZOB_BAY_STOPS } from './world/busStation';
import type { RefuseRounds } from './traffic/refuse';
import type { TaxiFares } from './traffic/taxiFares';
import type { BuildingFire } from './gameplay/buildingFire';
import type { TrafficAI } from './traffic/trafficAI';
import { DIRS, ROAD_CENTER, laneOffset } from './traffic/trafficAI';
import { crownFocus, waterTime, wetUniform } from './render/materials';
import { createSpray } from './render/spray';
import { ShootingRange } from './gameplay/shootingRange';
import { createSceneBasics } from './render/sceneSetup';
import { skipHidden, splitShadowMaterials, warmDepth } from './render/drawCost';
import { createBoot, programsOf, programsReady, settled, touchPrograms } from './render/firstFrame';
import { createCarLights } from './render/carLights';
import { inCityRiver, riverBlockWater } from './world/river';
import { CELL } from './world/dims';
import { CURB_OFFSET, clearCurbSpot, freeParkingSpot } from './world/parking';
import { boardingTargets } from './gameplay/boarding';
import { desertAt, isCityChunk, terrainHeight, SEA_LEVEL, PIER_X, PIER_Z, PIER_LEN, tunnelFloorAt } from './world/terrain';
import { signalState, grid as powerGrid } from './traffic/signals';
import { createBlackout, seededRng } from './gameplay/blackout';
import { createAmbientCrash } from './gameplay/ambientCrash';
import { BUST_PENALTY, DEATH_PENALTY, PENALTY_KEEP, PlayerStats, bailPrice, penaltyCap } from './gameplay/health';
import { STAR_THRESHOLDS, Wanted, COP_KILL_HEAT, COP_MIN_HEAT, SHOT_HEAT_MAX } from './gameplay/wanted';
import { clearSave, loadSave, writeSave } from './gameplay/save';
import { completionNews, completionParts, type CompletionPart } from './gameplay/completion';
import type { HeistDirector } from './gameplay/bankHeist';
import { Input, type InputTarget } from './ui/input';
import type { createGamepad } from './ui/gamepadDom';
import { installDebugApi } from './debugApi';
import { driverLookFor } from './npc/driverLook';
import { createCameraRig, speedFovFor } from './render/cameraRig';
import { createMouse } from './ui/mouse';
import { CAM_REPAIR, camHead, camsNear, cameraSeeing, type SecCam } from './world/cameras';
import { buildCameraMeshes, swivelCameras, updateCameraMeshes } from './world/cameraMesh';
import { KEYMAP_KEY, REBINDABLE, bindingRows, keyLabel, localizeKeys, parseBindings, rebind, setKeyLayout, translate, type KeyBindings } from './ui/keymap';
import { prefersReducedMotion, shakeFactor } from './ui/motion';
import type { AirOps } from './gameplay/airMissionWiring';
import { saveToState, settlePendingDeath, snapshotToSave, type GameSnapshot, type PendingDeath } from './gameplay/saveState';
import { NEW_LOOK_TIME, type HairChoice } from './gameplay/barber';
import { playerLook } from './gameplay/playerLook';
import { OUTFITS, PROPERTIES, accrueRent, syncVisuals, upgradeLevel, emptyHome, propertyPos } from './gameplay/home';
import { Pickups, emptyProgress, rollDrop, type Drop } from './gameplay/progress';
import type { RailAudio } from './audio/railSound';
import type { StationFixtures } from './world/stationFixtures';
import type { RailScene } from './world/railScene';
import type { CarDetail } from './vehicles/carDetail';
import type { CockpitSteuerung } from './vehicles/cockpit';
import type { LooseParts } from './vehicles/looseParts';
import type { Umbrellas } from './npc/umbrellas';
import type { OverpassScene } from './world/overpassScene';
import type { GrassField } from './world/grassField';
import type { RiverScene } from './world/riverScene';
import type { LotScene } from './world/lotScene';
import type { NightScene } from './world/nightScene';
import type { FacadeScene } from './world/facadeScene';
import type { SpecialScene } from './world/specialScene';
import type { StopDecor } from './world/stopDecor';
import type { TramPassengers } from './trains/tramPassengers';
import { createRangeRun } from './gameplay/rangeRun';
import { createFootWorld, fallDamage } from './gameplay/footWorld';
import { Sfx, hornGain, sirenPan, type SirenEmitter, type SirenKind } from './audio/sfx';
const camDir = new THREE.Vector3();
import type { TrainSystem, TrainCar, boardableCar } from './trains/train';
import { RAIL_Z, SERVICES, STATIONS, railState } from './world/rail';
import type { TramCar, TramSystem } from './trains/tram';
import type { RingCar, RingLike, RingTrain } from './trains/ringTrain';
import type { Foe } from './gameplay/businessWiring';
import { createBusinessShell } from './gameplay/businessShell';
import type { PowerWorks } from './gameplay/powerWiring';
import type { TrainPassengers } from './trains/passengers';
import { Particles } from './render/particles';
import { Radio } from './audio/radio';
import { rainCover } from './render/rainCover';
import { Lightning, Rain, Weather } from './render/weather';
import { crowdTargets, zentrumBonn } from './gameplay/crowd';
import { KLINIKEN, naechsterOrt, WACHEN } from './bonn/aufwachen';
import { createFleet, createFlight, flightSaveSpot } from './gameplay/flightWiring';
import type { HomeCtx, HomePage } from './ui/homeMenu';
import { XP, addXp, levelInfo, levelOf, levelReward, maxHealthFor, ownedCapFor, perkText, priceFactor, xpForReward } from './gameplay/level';
import { decodeVehicle, encodeVehicle, isTuned } from './gameplay/tuning';
import { createRobberyAftermath } from './gameplay/robberyAftermath';
import { isBonnKind } from './gameplay/bonnShops';
import type { Parkschein } from './gameplay/parkschein';
import type { Parken } from './bonn/parken';
import { SHOPS, type OwnedVehicle, type ShopKind, carSellValue, robberyLoot } from './gameplay/shops';
import { INTERIOR_Y, ROOM, CLERK_Z, backLimit, clampToRoom, pushOutOfBoxes, roomOf, type Interior, type RoomView } from './world/interiorLayout';
import { CELL_VIEW } from './world/prisonLayout';
import type { Custody } from './gameplay/custody';
import { hideSpot, type HideSpot } from './gameplay/hiding';
import { overpassHeight } from './world/overpass';
import { SoldCars } from './gameplay/carSale';
import { TaxiPassenger } from './gameplay/taxiPassenger';
import type { QuestSave, Quests } from './gameplay/quests';
import { createPoliceEvents } from './gameplay/policeEvents';
/** Kampf, Aktionen zu Fuß, Mitfahrt, Kartenpunkte, Ladenmenüs: gleich nach dem Start nachgeladen (playKit.ts), bis dahin ruhen sie. */
let kit: typeof import('./playKit') | null = null;
const kitLoad = retryLoad(() => import('./playKit'));
import { streetAt } from './world/names';
import { Minimap, type MapDot } from './ui/minimap';
import type { BigMap } from './ui/bigMap';
import type { MapSource } from './ui/mapDots';
import { BANKVAN_SPEC, JEWELVAN_SPEC, isCashVan } from './traffic/trafficManager';
import { Menus, markTutorialSeen, nextState, penaltyPreview, tutorialSeen, type GameEvent, type GameState } from './ui/menus';
import { MissionManager } from './gameplay/missions';
import type { Rival, StreetRace } from './gameplay/race';
import { PoliceManager, POLICE_SPEC, type Officer } from './npc/police';
import { DUTY_NAMES, DUTY_XP, dutyKindOf } from './gameplay/dutyKinds';
import { driveHint } from './gameplay/driveHint';
import { esc, money } from './ui/html';
import type { DutyEnv } from './gameplay/dutyWiring';
import type { BountyRun } from './gameplay/bountyWiring';
import type { StreetEvents } from './gameplay/streetEvents';
import { TUNE_DISCOUNT, perkFree } from './gameplay/bizPerks';
import type { AirTarget } from './combat/airTarget';
import type { AirTraffic } from './traffic/airTraffic';
import { Aircraft, type FlightInput } from './vehicles/aircraft';
import { FLYABLES } from './world/airport';
import { FIELD_FLYABLES } from './world/airfield';
import { BASE_FLYABLES } from './world/military';
import { loadAircraftModels } from './vehicles/modelLoader';
import type { AirArms } from './combat/airWeapons';
import { wildSolid } from './traffic/wildAccess';
import { investigationReady } from './npc/investigationDesk';
import { airportY, baseY, fieldY } from './world/terrain';
import { HORIZON_COLOR, createSky, createStars } from './render/sky';
import type { PostFx } from './render/post';
import { angleDelta } from './util/angle';
import { drawHitboxes } from './combat/hitboxView';
import type { TravelSpot } from './world/travelSpots';
import { markerClock, questMarker } from './render/markerBeam';
import { installToneCurve } from './render/toneCurve';
import { formatClock, nightUniform, powerUniform, sunDirection } from './render/daynight';

// Start mitten auf einer Kreuzung
const START_X = BLOCK + ROAD / 2;
const START_Z = BLOCK + ROAD / 2;
/** Startpunkt des Spielers: Gehweg östlich der Startkreuzung (die Kreuzungsmitte liegt auf den Straßenbahngleisen). */
const PLAYER_START = { x: START_X + ROAD / 2 + 1.6, z: START_Z + 17 };

const renderer = new THREE.WebGLRenderer({ antialias: true });
// `flat` in den Fassaden-Shadern: erster statt letzter Eckpunkt, sonst muss Direct3D dafür eine langsame Zusatzstufe einschieben
{
  const pv = renderer.getContext().getExtension('WEBGL_provoking_vertex') as { FIRST_VERTEX_CONVENTION_WEBGL: number; provokingVertexWEBGL(mode: number): void } | null;
  pv?.provokingVertexWEBGL(pv.FIRST_VERTEX_CONVENTION_WEBGL);
}
renderer.debug.checkShaderErrors = import.meta.env.DEV; // die Fehlerprotokolle abzufragen kostet je Programm Zeit
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
installToneCurve(renderer);
renderer.toneMappingExposure = 1.0;
renderer.info.autoReset = false; // frame() setzt die Zähler einmal je Bild zurück (Nachbearbeitung zeichnet mehrfach)
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
installAutoDispose(scene);
scene.background = new THREE.Color(HORIZON_COLOR);
const fog = new THREE.Fog(HORIZON_COLOR, 130, 340);
scene.fog = fog;

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 450);

const sky = createSky();
const stars = createStars();
scene.add(sky, stars);
const weather = new Weather();
/** Gewitter bei Starkregen: Blitz hellt Himmel und Licht auf, Donner folgt verzögert. */
const lightning = new Lightning();
let crowdT = 0;
const rain = new Rain();
scene.add(rain.mesh);
let timeOfDay = 0.4; // Vormittag; ein Tag dauert 10 Minuten
const DAY_SECONDS = 600;

splitShadowMaterials(); skipHidden(scene);
const { hemi, sun, ground, water, aimHeadlight } = createSceneBasics(scene);
/** Lichtflecken der KI-Fahrzeuge bei Nacht (ein InstancedMesh). */
const carLights = createCarLights(scene);
const spray = createSpray(scene);

/** Einstellungen aus dem Pausenmenü (Lautstärke, Schatten, Grafikstufe). */
let settings: Settings = (() => { try { return parseSettings(localStorage.getItem(SETTINGS_KEY)); } catch { return { ...DEFAULT_SETTINGS }; } })();
/** Ersatzziel zum Übersetzen, solange die Nachbearbeitung noch lädt: Es zählt nur der Farbraum. */
const warmTarget = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
if (!noRender) { // die langsamsten Shader zuerst: der Treiber übersetzt sie, während die Stadt entsteht
  if (settings.effects) renderer.setRenderTarget(warmTarget);
  renderer.compile(slowShaderMeshes(), camera, scene); renderer.setRenderTarget(null);
}
// Stadt (Chunk-Streaming)
const city = new ChunkManager(scene, 1);
city.shadowLight = sun;
city.update(START_X, START_Z, 9);

// Spielfigur (Low-Poly)
let ownLook = playerLook({ outfit: 0 }), playerHuman = createHuman(ownLook);
let player = playerHuman.group;
player.position.set(PLAYER_START.x, 0, PLAYER_START.z);
player.rotation.y = Math.PI; // blickt zur Kreuzung, Kamera dahinter (yaw 0)
scene.add(player);

// Fahrzeuge: am Bordstein der Straße vor dem Start (nicht in der Fahrspur, auf der Straße fährt die Straßenbahn),
// in Fahrtrichtung der jeweils rechten Spur: West-Bordstein Richtung +z, Ost-Bordstein Richtung -z
// Plätze in Baustellen (Leitkegel am Rand) und an anderen Hindernissen rücken entlang des Bordsteins weiter.
// Breite Wagen (Bus) stehen mit der Flanke am Bordstein statt mittig auf dem Parkstreifen.
const curbBlocked = (x: number, z: number, r: number) => city.pushOutCircle(x, z, r) !== null;
const startCar = (spec: VehicleSpec, east: boolean, z: number) => {
  const off = Math.max(CURB_OFFSET, spec.width / 2 + 0.12), h = east ? Math.PI : 0;
  const s = clearCurbSpot(east ? START_X + ROAD / 2 - off : START_X - ROAD / 2 + off, z, h, curbBlocked, spec);
  return new Vehicle(spec, s.x, s.z, s.heading);
};
const vehicles: Vehicle[] = [
  startCar(VEHICLE_SPECS.sport, false, START_Z + 16),
  startCar(VEHICLE_SPECS.sedan, true, START_Z + 30),
  startCar(VEHICLE_SPECS.van, false, START_Z + 44),
  startCar(VEHICLE_SPECS.taxi, false, START_Z - 16),
  startCar(VEHICLE_SPECS.bus, true, START_Z - 34),
  startCar(VEHICLE_SPECS.bike, true, START_Z + 105),
];
// Zwei Motorboote am Pier (Südstrand), im offenen Wasser neben dem Steg
for (const [dx, dz, h] of [[8, PIER_LEN - 4, 0.3], [-9, PIER_LEN + 8, -0.2]] as const) vehicles.push(new Vehicle(VEHICLE_SPECS.boat, PIER_X + dx, PIER_Z + dz, h));
for (const v of vehicles) scene.add(v.group);
/** Hauptstadt Bonn, 10 km westlich: lädt sich in der Nähe nach. */
const bonnGate = createBonnGate(scene, city, vehicles, (o) => void warmShaders(o, scene));
let driving: Vehicle | null = null;
/** Fahrgast im Linienbus (Spieler unsichtbar, Bus fährt weiter seinen Rundkurs). */
/** Mitfahrt: Linienbus (Fahrzeug) oder Zug (Wagen). */
type Rideable = Vehicle | TrainCar | TramCar | RingCar;
let riding: Rideable | null = null;
const isTrainCar = (r: Rideable): r is TrainCar => 'index' in r;
const isTramCar = (r: Rideable): r is TramCar => 'tram' in r;
const isRingCar = (r: Rideable): r is RingCar => 'ring' in r;

// Leben in der Stadt: KI-Verkehr und Fußgänger
const traffic = new TrafficManager(scene, vehicles, 14);
traffic.hotspots = () => [...city.shopsNear(player.position.x, player.position.z, 500).filter((s) => s.kind === 'bank').map((s) => ({ x: s.x, z: s.z, bank: true })), ...city.shopsNear(player.position.x, player.position.z, 500).filter((s) => s.kind === 'jewelry').map((s) => ({ x: s.x, z: s.z, jewel: true })), ...city.stationsNear(player.position.x, player.position.z, 500).filter((s) => !s.kind || s.kind === 'police')];
/** Eisenbahn (trains/train.ts, nachgeladen): bis dahin ist die Liste leer und es fährt kein Zug.
 *  Es gibt nur Gleis 1 mit der S1. */
const trainList: TrainSystem[] = [];
let findTrainCar: typeof boardableCar | null = null;
/** Bahnton (Rollen, Schienenstöße, Übergangsglocke, Türsignale; audio/railSound.ts): wird nachgeladen, sobald Audio freigeschaltet ist. */
let railAudio: RailAudio | null = null, railAudioLoading = false;
function railSound(): RailAudio | null {
  const o = !railAudio && !railAudioLoading ? sfx.envOut : null;
  if (o) { railAudioLoading = true; void retryLoad(() => import('./audio/railSound')).then((m) => { railAudio = new m.RailAudio(o.ctx, o.out); }).catch(() => { railAudioLoading = false; }); }
  return railAudio;
}
transitEvents.busDoors = (open, x, z) => railAudio?.busDoors(open, x, z, player.position.x, player.position.z);
bonnGate.onBahn = (b) => { b.onDoors = doorSound; b.onHorn = (x, z, zug) => { const d = Math.hypot(x - player.position.x, z - player.position.z); if (zug) sfx.horn(hornGain(d)); else railAudio?.tramBell(Math.max(0, 1 - d / 90) ** 1.3); }; };
const doorSound = (open: boolean, x: number, z: number) => railAudio?.doorChime(open, x, z, player.position.x, player.position.z);
/** Abfahrtstafeln und Ausfahrsignale an den Bahnhöfen (world/stationFixtures.ts, nachgeladen). */
let stationFx: StationFixtures | null = null;
/** Stellwerk der Bahn (nachgeladen mit den Zügen): stellt die Signale, die Züge halten sich daran. */
let signalBox: import('./trains/signalBox').SignalBox | null = null;
/** Regenschirme der Passanten (npc/umbrellas.ts, nachgeladen). */
let umbrellas: Umbrellas | null = null;
const umbrellasReady = retryLoad(() => import('./npc/umbrellas')).then((m) => { umbrellas = new m.Umbrellas(scene); }).catch(() => {});
/** Fahrer hinter den Scheiben und Kennzeichen (vehicles/carDetail.ts, nachgeladen). */
let carDetail: CarDetail | null = null;
const carDetailReady = retryLoad(() => import('./vehicles/carDetail')).then((m) => { carDetail = new m.CarDetail(scene); }).catch(() => {});
/** Sichtbare Bahnanlage: Gleise, Weichen, Oberleitung, Übergänge, Bahnsteige (world/railScene.ts, nachgeladen). */
let railScene: RailScene | null = null;
const railSceneReady = retryLoad(() => import('./world/railScene')).then((m) => { railScene = new m.RailScene(scene); }).catch(() => {});
/** Kaimauern, Treppen, Bogenbrücken und Boote des Stadtflusses (world/riverScene.ts, nachgeladen). */
let riverScene: RiverScene | null = null;
/** Dächer, Baustellen, Schrottplätze, Parkplätze und kleine Plätze (world/lotScene.ts, nachgeladen). */
let lotScene: LotScene | null = null;
/** Wandleuchten, Leuchtreklamen und ihr Schein (world/nightScene.ts, nachgeladen). */
let nightScene: NightScene | null = null;
const nightSceneReady = retryLoad(() => import('./world/nightScene')).then((m) => { nightScene = new m.NightScene(scene); }).catch(() => {});
/** Fassadenteile aus Blender an gewöhnlichen Häusern (world/facadeScene.ts, nachgeladen). */
let facadeScene: FacadeScene | null = null;
const facadeReady = retryLoad(() => import('./world/facadeScene')).then(async (m) => { await m.loadFacade(); facadeScene = new m.FacadeScene(scene); }).catch(() => {});
/** Sondergebäude aus Blender (world/specialScene.ts, nachgeladen). */
let specialScene: SpecialScene | null = null, specialReach = 0;
/** Tor, Häftlinge und Wachen am Gefängnis (world/prisonYard.ts, mit den Innenräumen geladen). */
let prisonYard: import('./world/prisonYard').PrisonYard | null = null;
const specialReady = retryLoad(() => import('./world/specialScene')).then(async (m) => { await m.loadSpecials(); specialReach = m.SPECIAL_REACH; specialScene = new m.SpecialScene(scene); }).catch(() => {});
const lotSceneReady = retryLoad(() => import('./world/lotScene')).then(async (m) => { await m.loadYard(); lotScene = new m.LotScene(scene); }).catch(() => {});
const riverSceneReady = retryLoad(() => import('./world/riverScene')).then(async (m) => { await m.loadShore().catch(() => {}); riverScene = new m.RiverScene(scene); }).catch(() => {});
/** Gras, Getreide und Strandhafer rund um den Spieler (world/grassField.ts, nachgeladen). */
let grassField: GrassField | null = null;
const grassReady = retryLoad(() => import('./world/grassField')).then((m) => { grassField = new m.GrassField(scene, city.lawnAt); }).catch(() => {});
/** Sichtbare Überführungen: Rampen, Fahrbahn, Geländer (world/overpassScene.ts, nachgeladen). */
let overpassScene: OverpassScene | null = null;
/** Wildnis-Chunks (world/wild.ts) werden nachgeladen; bis dahin baut der ChunkManager nur Stadt-Chunks. */
const wildReady = retryLoad(() => import('./world/wild')).catch(() => {});
/** Stadt-Chunks (world/cityBuild.ts) ebenso: gleich nach dem Laden entsteht die Umgebung. */
const cityBuilt = retryLoad(() => import('./world/cityBuild')).then(() => city.update(player.position.x, player.position.z, 9)).catch((e) => console.error('Stadtbau nicht geladen:', e));
const overpassSceneReady = retryLoad(() => import('./world/overpassScene')).then((m) => { overpassScene = new m.OverpassScene(scene); }).catch(() => {});
let stopDecor: StopDecor | null = null;
/** Fahrgäste an den Straßenbahnhaltestellen (nachgeladen, sobald die Bahn da ist). */
let tramPax: TramPassengers | null = null;
const trainsReady = retryLoad(() => Promise.all([import('./trains/train'), import('./trains/railModels').then((r) => Promise.all([r.loadTrainModels(), r.loadGateModels()]))])).then(([m]) => {
  trainList.push(new m.TrainSystem(scene, 0, SERVICES[0].stops[1], city.extraColliders));
  for (const t of trainList) {
    t.peers = trainList;
    t.onHorn = (x, z) => sfx.horn(hornGain(Math.hypot(x - player.position.x, z - player.position.z))); // leiser mit Abstand, sonst dröhnt sie überall gleich laut
    t.onAnnounce = (text) => { if (riding && isTrainCar(riding) && riding.track === t.track) banner(text); };
    t.onDoors = doorSound;
  }
  findTrainCar = m.boardableCar;
});
void trainsReady.then(() => retryLoad(() => import('./trains/signalBox'))).then((m) => { signalBox = new m.SignalBox(); }).catch(() => {});
void trainsReady.then(() => retryLoad(() => import('./world/stationFixtures'))).then((m) => { stationFx = new m.StationFixtures(scene); }).catch(() => {});
const stopDecorReady = retryLoad(() => import('./world/stopDecor')).then(async (m) => { await m.loadStops(); stopDecor = new m.StopDecor(scene, city.extraColliders); }).catch(() => {});
/** Straßenbahn auf dem Ring (trains/tram.ts); Mitfahren mit B an der Haltestelle (TRAM_FARE). */
/** Eigener Teil des Bundles, gleich beim Start nachgeladen; bis dahin fährt keine Bahn. */
let trams: TramSystem | null = null, tramLoad: Promise<void> | null = null;
function loadTrams() {
  return tramLoad ??= retryLoad(() => Promise.all([import('./trains/tram'), import('./trains/railModels').then((r) => r.loadTramModels())])).then(([m]) => {
    trams = new m.TramSystem(scene, 2, city.extraColliders);
    trams.onDoors = doorSound;
    trams.onHorn = tramHorn;
  }).catch((e: unknown) => { tramLoad = null; throw e; });
}
/** Klingel statt Hupe. */
function tramHorn(x: number, z: number) { railAudio?.tramBell(Math.max(0, 1 - Math.hypot(x - player.position.x, z - player.position.z) / 90) ** 1.3); }
void loadTrams().catch(() => {});
void loadTrams().then(() => retryLoad(() => import('./trains/tramPassengers'))).then((m) => { tramPax = new m.TramPassengers(scene); }).catch(() => {});
/** Durchsage im Ringbahnzug, in dem der Spieler mitfährt. */
const railAnnounce = (text: string, from: RingLike) => { if (riding && isRingCar(riding) && riding.train === from) banner(text); };
/** Ringbahn um die Stadt (trains/ringTrain.ts, nachgeladen). */
let ringTrain = null as RingTrain | null;
const ringTrainReady = retryLoad(() => Promise.all([import('./trains/ringTrain'), import('./trains/railModels').then((r) => Promise.all([r.loadTrainModels(), r.loadStationModels()]))])).then(([m]) => {
  ringTrain = new m.RingTrain(scene);
  ringTrain.onDoors = doorSound;
  ringTrain.onAnnounce = railAnnounce;
});
/** Alle Ringbahnzüge (beide Züge). */
const railRiders = (): RingLike[] => [...(ringTrain ? (ringTrain.twin ? [ringTrain, ringTrain.twin] : [ringTrain]) : [])];
/** Nachgeladene Nebensysteme (Start-Bundle): bis sie da sind, fehlen sie nur im Bild. */
const trainPassengers: TrainPassengers[] = [];
/** Fahrgäste an den Haltestellen der Ringbahn (nachgeladen, `trains/platformPax.ts`). */
let platformPax: import('./trains/platformPax').PlatformPax | null = null;
const trainPassengersReady = Promise.all([retryLoad(() => import('./trains/passengers')), trainsReady]).then(([m]) => { trainPassengers.push(...trainList.map(() => new m.TrainPassengers(scene))); });
void retryLoad(() => import('./trains/platformPax')).then((m) => { platformPax = new m.PlatformPax(scene); }).catch(() => {});
let trainHitCd = 0;
/** Schaden, wenn die fahrende Straßenbahn den Spieler zu Fuß erfasst. */
const TRAM_HIT_DAMAGE = 80;
function tramHit() { if (trainHitCd <= 0) { trainHitCd = 1.5; stats.damage(TRAM_HIT_DAMAGE, 0.6); hurtEl.style.opacity = '1'; hurtT = 0.3; sfx.crash(10); banner('VON DER STRASSENBAHN ERFASST'); } }
let countryTraffic = null as CountryTraffic | null;
const countryReady = retryLoad(() => import('./traffic/countryTraffic')).then((m) => { countryTraffic = new m.CountryTraffic(scene, vehicles, 9); countryTraffic.nachBonn = (v) => !!bonnGate.traffic?.uebernehmen(v); countryTraffic.onHorn = (x, z) => { const d = Math.hypot(x - player.position.x, z - player.position.z); if (d < 160) sfx.carHorn(hornGain(d)); }; });
/** Badegäste am Strand (nachgeladen, `world/beachLife.ts`). */
let beachLife: import('./world/beachLife').BeachLife | null = null;
const beachLifeReady = retryLoad(() => import('./world/beachLife')).then((m) => { beachLife = new m.BeachLife(scene); }).catch(() => {});
let wildlife = null as Wildlife | null;
const wildlifeReady = retryLoad(() => import('./world/wildlife')).then((m) => { wildlife = new m.Wildlife(scene, 14); });
const album = new PhotoAlbum();
const parkedCars = new ParkedCars(scene, vehicles, 22);
let busPassengers = null as BusPassengers | null;
let buildingFire = null as BuildingFire | null;
let refuse = null as RefuseRounds | null;
void retryLoad(() => import('./traffic/refuse')).then((m) => { refuse = new m.RefuseRounds(scene, (x, z) => groundHeight(x, z)); }).catch(() => {});
let taxiFares = null as TaxiFares | null;
const taxiFaresReady = retryLoad(() => import('./traffic/taxiFares')).then((m) => { taxiFares = new m.TaxiFares(scene); });
const busPassengersReady = retryLoad(() => import('./traffic/busPassengers')).then((m) => { busPassengers = new m.BusPassengers(scene); });
const pedestrians = new PedestrianManager(scene, 40);

const stats = new PlayerStats();
const progress = emptyProgress();

// Beute getöteter Gegner: 33 % lassen etwas fallen (Geld, Munition, selten Waffen)
const pickups = new Pickups();
const pickupMeshes = new Map<number, THREE.Mesh>();
const PICKUP_STYLE = { money: [0.5, 0.08, 0.3, 0x3cc86b], ammo: [0.32, 0.22, 0.22, 0xe3b53a], weapon: [0.6, 0.14, 0.22, 0x2b2f36] } as const;
pickups.onRemove.push((p) => { const m = pickupMeshes.get(p.id); if (m) { scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); pickupMeshes.delete(p.id); } });
function dropAt(x: number, z: number) {
  const drop = rollDrop();
  if (!drop) return;
  const p = pickups.add(x, z, drop);
  const [w, h, d, color] = PICKUP_STYLE[drop.kind];
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.35 }));
  m.position.set(x, 0.6, z);
  scene.add(m);
  pickupMeshes.set(p.id, m);
}
function collectDrop(d: Drop): string {
  progress.pickups++;
  if (d.kind === 'money') { stats.earn(d.amount); return `+${money(d.amount)}`; }
  if (d.kind === 'ammo') {
    if (!loadout.owned.has(d.weapon)) { stats.earn(25); return '+$25'; }
    loadout.addAmmo(d.weapon, d.amount);
    return `+${d.amount} Schuss ${WEAPONS[d.weapon].name}`;
  }
  if (d.weapon === 'grenade') { loadout.give('grenade', 2); return '+2 Granaten'; }
  if (loadout.owned.has(d.weapon)) { loadout.addAmmo(d.weapon, AMMO_PACK[d.weapon]); return `+Munition ${WEAPONS[d.weapon].name}`; }
  loadout.give(d.weapon);
  return `${WEAPONS[d.weapon].name} gefunden!`;
}
/** Ein Spieler-Kill: Statistik und Beute. */
/** Erfahrungspunkte gutschreiben; bei neuer Stufe Prämie, mehr Leben und Hinweis. */
function gainXp(n: number) {
  const ups = addXp(progress, n);
  if (!ups.length) return;
  const lv = ups[ups.length - 1];
  stats.maxHealth = maxHealthFor(lv) + fitnessBonus(progress);
  stats.heal(stats.maxHealth * 0.25);
  const reward = ups.reduce((s, l) => s + levelReward(l), 0);
  stats.earn(reward);
  banner(`LEVEL ${lv}!  +${money(reward)}${ups.map(perkText).join('')}`);
}
function onKill(kind: 'ped' | 'cop', x: number, z: number) {
  if (kind === 'ped') { progress.kills++; wanted.offense(0, { x, z, r: 45, min: 8, lethal: true }); if (wanted.stars >= 3) bountyRun?.crimeScene(x, z); /* Mord unter schwerer Fahndung: das FBI rückt aus */ } else { progress.copKills++; wanted.atLeast(COP_MIN_HEAT); wanted.markLethal(); bountyRun?.officerKilled(x, z); }
  gainXp(kind === 'ped' ? XP.kill : XP.copKill);
  dropAt(x, z);
}
const wanted = new Wanted();
const police = new PoliceManager(scene, vehicles);
police.releasePatrol = (v) => { traffic.release(v); bonnGate.traffic?.release(v); v.disposable = true; };
/** Notruf vom Handy: Streife, Rettungswagen und Feuerwehr fahren zum Spieler (traffic/dispatch.ts). */
const ejectedDrivers = new EjectedDrivers(scene);
const debris = new DebrisField(scene);
/** Abgefallene Fahrzeugteile (vehicles/looseParts.ts, nachgeladen). */
let looseParts: LooseParts | null = null;
const loosePartsReady = retryLoad(() => import('./vehicles/looseParts')).then((m) => {
  looseParts = new m.LooseParts(scene, { ground: (x, z, y) => groundHeight(x, z, y), push: (x, z, r, y) => city.pushOutCircle(x, z, r, y),
    clank: (x, z, loud, round) => { const d = Math.hypot(x - player.position.x, z - player.position.z); if (d < 45) sfx.clank(loud * (1 - d / 45), round); } });
}).catch(() => {});
/** Bautrupp richtet umgefahrene Laternen und Ampeln wieder auf. */
/** Bautrupp (traffic/repairCrew.ts): eigener Teil des Bundles, nach dem Start nachgeladen; Meldungen davor warten in `crewQueue`. */
const crewShell = createRepairCrewShell({
  scene, vehicles,
  hooks: { spark: (x, y, z) => particles.sparks(x, y, z, 5), sound: (_k, x, z) => { const g = 1 - Math.hypot(x - player.position.x, z - player.position.z) / 60; if (g > 0.05) sfx.crash(3 * g); } },
});
void crewShell.load().catch(() => {});
/** Fernsehturm, Riesenrad, Leuchtturm (world/landmarks.ts, nachgeladen). */
let landmarks = null as import('./world/landmarks').Landmarks | null;
let landmarkT = performance.now();
const landmarksReady = retryLoad(() => import('./world/landmarks')).then((m) => { landmarks = new m.Landmarks(scene, city.extraColliders); });
void landmarksReady.catch(() => {});
/** Felsen, Schiffe, Tonnen (world/umland.ts, nachgeladen). */
let umland = null as import('./world/umland').Umland | null;
const umlandReady = retryLoad(() => import('./world/umland')).then((m) => { umland = new m.Umland(scene, city.extraColliders); });
void umlandReady.catch(() => {});
/** Sandsturm am Ort der Kamera 0..1 (nur Wüste); die Schwaden werden beim ersten Sturm nachgeladen. */
let dustNow = 0, dustTold = false, sandstorm = null as import('./render/sandstorm').Sandstorm | null, sandLoading = false;
/** Schlechte Sicht 0..1 durch Regen, Nebel oder Sandsturm. */
const murk = () => Math.max(weather.rain, weather.fog, dustNow);
function updateSandstorm(dt: number) {
  dustNow = weather.dust > 0 ? weather.dust * desertAt(camera.position.x, camera.position.z) : 0;
  police.sight = (1 - 0.5 * Math.max(weather.fog, dustNow)) * (isCrouched() && !driving ? CROUCH_SIGHT : 1); // geduckt fällt man weniger auf
  if (dustNow > 0.35 && !dustTold) { dustTold = true; banner('SANDSTURM: SCHLECHTE SICHT, WENIG GRIP'); }
  if (dustNow < 0.1) dustTold = false;
  if (dustNow > 0.03 && !sandstorm && !sandLoading) {
    sandLoading = true;
    void retryLoad(() => import('./render/sandstorm')).then((m) => { sandstorm = new m.Sandstorm(); scene.add(sandstorm.mesh); }).catch(() => { sandLoading = false; });
  }
  sandstorm?.update(dt, interior ? 0 : dustNow, fog.color);
}
/** Ferne Stadt für den Blick aus der Luft (world/farCity.ts, beim ersten Aufstieg nachgeladen). */
let farCity = null as import('./world/farCity').FarCity | null, farCityLoading = false;
/** Stadtteile aus dem Hintergrund (`world/chunkFeed.ts`), ab dem ersten Bild. Mit `?manual` rechnet das Hauptprogramm selbst, damit Tests Schritt für Schritt gleich ablaufen. */
let chunkFeed: ChunkFeed | null = null;
/** Blick aus der Höhe 0..1 und die daraus folgende Sichtweite als Faktor. */
let viewLift = 0, viewDist = 1, viewFar = 0;
/** Je Bild mit der endgültigen Kameralage: Fernebene, Himmel und Fernstadt der Höhe anpassen. */
function updateAirView(builds = 1) {
  viewLift = interior ? 0 : airLift(camera.position.y - terrainHeight(camera.position.x, camera.position.z), murk());
  viewFar = bonnGate.sight(camera.position.x, camera.position.z, interior ? 1 : murk(), viewScale);
  const dist = viewScale * Math.max(airView(viewLift), farView(viewFar)), near = flying ? 0.1 + 0.7 * viewLift : 0.1;
  nahGrenze.dist = viewFar > 0 ? 450 * viewScale * airView(1) : 0; nahGrenze.cam.copy(camera.position);
  if (Math.abs(dist - viewDist) > 0.004 || Math.abs(near - camera.near) > 0.01 || (dist === viewScale && viewDist !== dist)) {
    viewDist = dist;
    camera.far = 450 * dist; camera.near = near; camera.updateProjectionMatrix();
    sky.scale.setScalar(dist); stars.scale.setScalar(dist); water.scale.setScalar(viewFar > 0 ? 6 : 1);
  }
  if (viewLift > 0 && !farCity && !farCityLoading) {
    farCityLoading = true;
    void retryLoad(() => import('./world/farCity')).then((m) => { farCity = new m.FarCity(scene, (key) => city.has(key) || bonnGate.covers(key), m.feedSource(chunkFeed ??= new ChunkFeed())); }).catch(() => { farCityLoading = false; });
  }
  farCity?.update(camera.position.x, camera.position.z, viewLift > 0 ? Math.min(fog.far, 340 * airView(1)) : 0, builds);
}
function updateLandmarks() {
  const now = performance.now(), dt = Math.min((now - landmarkT) / 1000, 0.1);
  landmarkT = now;
  umland?.update(state === 'playing' || state === 'menu' ? dt : 0, camera.position, { night: nightUniform.value, rain: murk(), fog: fog.color, view: viewDist }, !interior);
  landmarks?.update(state === 'playing' || state === 'menu' ? dt : 0, camera.position, { night: nightUniform.value, rain: murk(), fog: fog.color, power: powerUniform.value, view: viewDist }, !interior);
}
/** E-Werk östlich der Stadt (gameplay/powerWiring.ts, nachgeladen). */
let powerWorks = null as PowerWorks | null;
const powerReady = retryLoad(() => import('./gameplay/powerWiring')).then((m) => {
  powerWorks = m.createPowerWorks({
    scene, vehicles, blackout,
    hooks: { spark: (x, y, z) => particles.sparks(x, y, z, 6), sound: (_k, x, z) => { const g = 1 - Math.hypot(x - player.position.x, z - player.position.z) / 60; if (g > 0.05) sfx.crash(3 * g); } },
    steam: (x, y, z) => particles.steam(x, y, z),
    foot: () => (!driving && !riding && !flying && !interior && !cineCtl.current && state === 'playing' ? player.position : null),
    player: () => player.position, pressed: () => pressed.has('KeyE'), hint: (t) => { hintEl.textContent = t; }, banner,
    offense: (x, z) => { wanted.offense(2, { x, z, r: 70, heard: true }); },
    night: () => nightUniform.value > 0.5, spotted: () => wanted.atLeast(COP_MIN_HEAT), siren: (g) => sfx.horn(g), smoke: (x, y, z) => { particles.smoke(x, z, y, 0x222222); particles.emit(x + (Math.random() - 0.5) * 2, y, z + (Math.random() - 0.5) * 2, 0, 2.5, 0, 0xff8a1a, 0.9, 0.7, 1.2, 0.95); }, // Rauch und Flamme
    isPlayerCar: (v) => v === driving, ranOver, killed: (x, z) => { wanted.offense(2, { x, z, r: 60 }); onKill('ped', x, z); },
  });
});
const repairCrew = crewShell.crew;
/** Nachgeladen (eigener Teil des Bundles, traffic/dispatchWiring.ts); die Hülle hält bis dahin still. */
const { dispatch, ready: dispatchReady } = createDispatchShell({
  scene, vehicles, stats, banner, money, emit: (...a) => particles.emit(...a),
  near: (v) => Math.hypot(v.x - (driving ? driving.x : player.position.x), v.z - (driving ? driving.z : player.position.z)) < 35,
});
void dispatchReady.catch(() => {});
/**
 * Wrack-Einsatz (Polizei sperrt ab, Rettung, Feuerwehr, Abschleppwagen): eigener Teil des Bundles, wird nach dem
 * Start im Hintergrund geladen. Bis dahin warten Wracks einfach (`rescue` ist eine Hülle mit leeren Werten).
 */
/** Verletzte ohne Sanitäter im Umkreis, denen Beamte Erste Hilfe leisten; liegt dort keiner, versuchen sie es bei gefallenen Kollegen. */
const casualtiesNear = (x: number, z: number, r: number): Casualty[] => {
  const near = (p: { x: number; z: number; taken?: boolean; relieved?: boolean; state: string }) => p.state === 'down' && !(p.taken && p.relieved !== false) && Math.hypot(p.x - x, p.z - z) < r;
  const hurt = pedestrians.peds.filter((p) => p.injured && p.hp > 0 && !p.bridge && near(p));
  return hurt.some((p) => !p.taken) ? hurt : [...hurt, ...police.officers.filter((o) => o.hp <= 0 && !o.cuffed && !o.soldier && near(o))];
};
const rescueHooks: RescueHooks = {
  casualties: (x, z, r) => casualtiesNear(x, z, r),
  hospital: (x, z) => { const h = city.shopsNear(x, z, 900).filter((s) => s.kind === 'hospital').sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; return h ? { x: h.x, z: h.z } : null; },
  dust: (x, z) => particles.smoke(x, z, 0.3, 0xcfc8b8),
  skip: (v) => v === driving || v === riding || dutyRun.owns(v) || !!airOps?.owns(v) || owned.some((o) => o.v === v) || [...storyVehicles.values()].includes(v),
  spray: (x, y, z, tx, ty, tz) => particles.emit(x, y, z, (tx - x) / 0.55, (ty - y) / 0.55 + 2.2, (tz - z) / 0.55, 0xbfe6ff, 0.28, 0.55, 0.6, 0.75),
  smoke: (x, z) => particles.steam(x, 0.9, z),
  policeAt: (x, z) => police.investigations.list.some((n) => Math.hypot(n.x - x, n.z - z) < 40),
  sound: (kind, x, z) => { const g = 1 - Math.hypot(x - (driving ? driving.x : player.position.x), z - (driving ? driving.z : player.position.z)) / 90; if (g > 0.05) sfx.tow(kind, g); },
  notice: (text) => banner(text.toUpperCase()),
};
let rescueSvc: RescueService | null = null, medicSvc: MedicService | null = null, rescueLoad: Promise<void> | null = null;
/** Wrack-Einsatz und Rettungsdienst (teilen sich die Trage-Animation) in einem nachgeladenen Teil. Auch Tote holt der Rettungswagen. */
function loadRescue() {
  return rescueLoad ??= Promise.all([import('./traffic/rescue'), import('./traffic/medics'), loadGear(), import('./traffic/towModels').then((m) => m.loadTow())]).then(([m, md]) => {
    rescueSvc = new m.RescueService(scene, vehicles, rescueHooks);
    medicSvc = new md.MedicService(scene, vehicles, pedestrians, { hospitals: (x, z, r) => city.stationsNear(x, z, r).filter((s) => s.kind === 'hospital'),
      fallen: { list: () => police.officers.filter((o) => o.state === 'down' && o.hp <= 0 && !o.cuffed), remove: (b) => { const i = police.officers.indexOf(b as (typeof police.officers)[number]); if (i >= 0) { scene.remove(police.officers[i].human.group); police.officers.splice(i, 1); } } } });
  }).catch((e: unknown) => { rescueLoad = null; throw e; });
}
void loadRescue().catch(() => {});
const rescue = {
  release: (v: Vehicle) => rescueSvc?.release(v) ?? false,
  get fireActive(): Vehicle[] { return rescueSvc?.fireActive ?? []; },
  get activeVehicles(): Vehicle[] { return rescueSvc?.activeVehicles ?? []; },
  get incidents(): RescueService['incidents'] { return rescueSvc?.incidents ?? []; },
  /** Großschadenslage (Tests: `__game.rescue.service?.major`). */
  get service(): RescueService | null { return rescueSvc; },
  settleTow() { rescueSvc?.settleTow(); },
  update: (dt: number, px: number, pz: number, world: ChunkManager | null) => { if (rescueSvc) rescueSvc.update(dt, px, pz, world); else void loadRescue().catch(() => {}); },
};
/** Rettungsdienst: Verletzte mit der Trage ins Krankenhaus (dort warten sie als Patienten), gefundene Tote zugedeckt weg; Hülle bis zum Nachladen. */
const medics = {
  release: (v: Vehicle) => medicSvc?.release(v) ?? false,
  takePatient: (x: number, z: number) => medicSvc?.takePatient(x, z) ?? false,
  patientsAt: (x: number, z: number) => medicSvc?.patientsAt(x, z) ?? [],
  get vehiclesActive(): Vehicle[] { return medicSvc?.vehiclesActive ?? []; },
  get vehiclesAll(): Vehicle[] { return medicSvc?.vehiclesAll ?? []; },
  get incidents(): MedicService['incidents'] { return medicSvc?.incidents ?? []; },
  update: (dt: number, px: number, pz: number, world: ChunkManager | null) => { medicSvc?.update(dt, px, pz, world); },
};
let airTraffic = null as AirTraffic | null;
const airTrafficReady = retryLoad(() => import('./traffic/airTraffic')).then((m) => { airTraffic = new m.AirTraffic(scene); airTraffic.onCrash = (x, y, z) => crashBoom(x, y, z); });
/** Flugfähige Maschinen am Flughafen (Einsteigen mit F in der Nähe). */
const aircraft: Aircraft[] = FLYABLES.map((f) => new Aircraft(f.kind, f.name, { x: f.x, z: f.z, y: airportY() + 0.1, heading: f.heading }, f.color, { jet: f.jet, variant: f.variant, scale: f.scale, speed: f.speed }))
  .concat(FIELD_FLYABLES.map((f) => new Aircraft(f.kind, f.name, { x: f.x, z: f.z, y: fieldY() + 0.1, heading: f.heading }, f.color, { jet: f.jet, variant: f.variant, scale: f.scale })))
  .concat(BASE_FLYABLES.map((f) => Object.assign(new Aircraft(f.kind, f.name, { x: f.x, z: f.z, y: baseY() + 0.1, heading: f.heading }, f.color, { jet: f.jet, scale: f.scale, speed: f.speed, military: true, attack: f.attack }), { armor: 3 })));
for (const a of aircraft) scene.add(a.group);
/** Eigene Flugzeuge und Boote (gameplay/flightWiring.ts, Hangar-Service siehe fleet.ts). */
const fleetMgr = createFleet(scene, vehicles, aircraft, groundHeight);
const fleet = fleetMgr.list;
let flying: Aircraft | null = null;
const NO_INPUT: FlightInput = { throttle: 0, pitch: 0, turn: 0 };
const nearestAircraft = () => aircraft.find((a) => a !== flying && Math.hypot(a.x - player.position.x, a.z - player.position.z) < (a.kind === 'plane' ? 9 : 6) && Math.abs(a.y - player.position.y) < 4) ?? null;
const flight = createFlight({
  down: (c) => keys.has(c), pressed: (c) => pressed.has(c), groundHeight,
  solidAt: (x, y, z, r) => city.solidAt(x, y, z, r),
  airHit: (x, y, z, r) => airTraffic?.hit(x, y, z, r, true) ?? null,
  player: () => player, explode: (x, y, z) => explodeGrenade(x, y, z), damage: (n) => stats.damage(n), banner,
  hint: (s) => { hintEl.textContent = s; },
  goal: () => [quests?.story, quests?.side, quests?.bonn, heistDir?.runner].find((r) => r?.phase === 'play' && r.mark)?.mark ?? null,
  leave: () => { flying = null; player.visible = true; mouse.dragging = false; },
  arms: (a) => (a.armor && airArms ? ` · G Kanone · B Rakete ${airArms.ammo}/8` : ''),
});
/** Bordwaffen der Militärmaschinen (combat/airWeapons.ts), nachgeladen beim ersten Flug damit. */
let airArms: AirArms | null = null, airArmsLoading: Promise<void> | null = null;
function loadAirArms() {
  airArmsLoading ??= import('./combat/airWeapons').then(({ createAirArms }) => {
    airArms = createAirArms({
      scene, bullets, particles, groundHeight, trace: (...a) => gunplay?.shots.trace(...a) ?? null,
      targets: () => [...vehicles.filter((v) => !v.wrecked).map((v) => ({ x: v.x, y: v.group.position.y + 0.8, z: v.z, vx: v.vx, vz: v.vz })), ...(airOps?.marks().map((m) => ({ x: m.x, y: m.y0 + 8.5, z: m.z })) ?? [])],
      sight: (a, b) => police.heliSight?.(a.x, a.y, a.z, b.x, b.y, b.z) ?? true, airHit: (x, y, z, r) => !!airTraffic?.hit(x, y, z, r, true),
      explode: (x, y, z) => explodeGrenade(x, y, z), sound: (kind) => sfx.shot(kind === 'gun' ? 'smg' : 'boom'),
      shake: (t) => { shakeT = Math.max(shakeT, t); }, fireHeld: () => triggerDown(), rocketHeld: () => keys.has('KeyB') || mouse.aim,
    });
  }, () => { airArmsLoading = null; });
  return airArmsLoading;
}
function updateAirArms(dt: number) {
  if (flying?.armor && !airArms) void loadAirArms();
  airArms?.update(dt, flying?.armor ? flying : null);
}
/** Tempo für die Polizei: In der Luft ist niemand festzunehmen, gelandet zählt das Rolltempo. */
const airSpeed = (a: Aircraft) => (a.y - groundHeight(a.x, a.z, a.y) > 2 ? 99 : Math.abs(a.speed));
function updateFlying(dt: number, a: Aircraft) {
  vy = 0;
  flight.update(dt, a);
}
police.onMilitary.push(() => banner('DAS MILITÄR RÜCKT AN'));
police.onTankWarning.push(() => banner('PANZER IN 15 SEKUNDEN'));
police.onTrespass.push(() => { wanted.crime(3); if (!interior) banner('SPERRGEBIET! WACHEN SCHIESSEN'); }); // im Gebäude liegt die Schrift sonst über dem Kaufmenü
police.stationsNear = (x, z, r) => city.stationsNear(x, z, r).filter((s) => !s.kind || s.kind === 'police');
/** Sichtbares Aus- und Einrücken an Wachen (nachgeladen). */
let stations = null as StationRuns | null;
const stationsReady = retryLoad(() => import('./traffic/stationRuns')).then((m) => {
  stations = m.stationRuns.current = new m.StationRuns(scene, vehicles, {
    stations: (x, z, r) => city.stationsNear(x, z, r), blocked: curbBlocked,
    player: () => (driving ? { x: driving.x, z: driving.z } : { x: player.position.x, z: player.position.z }),
    visible: (x, z) => { const p = driving ?? player.position; return police.copLos!(p.x, p.z, x, z); }, gate: (x, z, on) => specialScene?.openGate(x, z, on) ?? false,
    isIdle: (v) => police.isIdle(v), takeIdle: (v) => police.removeIdle(v), park: (v, st) => police.parkIdle(v, st.x, st.z),
  });
  police.stationHook = stations;
});
void stationsReady.catch(() => {});
/** Sichtlinie des Hubschraubers zum Spieler (Gebäude verdecken). */
police.copLos = (ax, az, bx, bz) => {
  const d = Math.hypot(bx - ax, bz - az) || 1, me = !driving && Math.hypot(bx - player.position.x, bz - player.position.z) < 1;
  if (me && d > 6 && parkour?.deckung.schuetzt(bx - ax, bz - az)) return false; // in Deckung, der Beobachter steht auf der anderen Seite
  if (isCrouched() && !driving && Math.hypot(bx - player.position.x, bz - player.position.z) < 1 && carCover(ax, az, bx, bz, vehicles)) return false; // hockt hinter einem Wagen
  const hoch = player.position.y + 4, ay = groundHeight(ax, az, hoch) + 1.6, by = groundHeight(bx, bz, hoch) + 1.6, l = Math.hypot(d, by - ay); // Augenhöhe über dem Boden: in Bonn und im Umland liegt er nicht auf null
  return !city.rayHit({ ox: ax, oy: ay, oz: az, dx: (bx - ax) / l, dy: (by - ay) / l, dz: (bz - az) / l }, l - 1.5, 'building');
};
police.onStrip.push((v) => { if (v === driving) banner('NAGELBAND – REIFEN PLATT'); sfx.crash(6); });
police.spikes.onThrow.push(() => { if (driving) banner('POLIZEI WIRFT NAGELBAND – AUSWEICHEN!'); });
police.bystanders = () => pedestrians.peds; // Streifen bremsen und weichen Passanten aus
/**
 * Fahndung nur mit Zeugen: eine Straftat zählt, wenn ein Beamter sie sieht (sofort), eine Überwachungskamera sie aufnimmt
 * (nach der Auswertung) oder ein Passant sie bemerkt und anruft. Im Gebäude zeichnen die Kameras des Ladens auf.
 */
const camMeshes = buildCameraMeshes();
scene.add(camMeshes.poles, camMeshes.walls, camMeshes.heads);
let camList: SecCam[] = [], camT = 0, camClock = 0, camBannerT = 0, spotT = 0, spotBannerT = 0, gawkT = 0;
/** Zerschossene Kameras: Sekunden bis zum Ersatz. Gehäuse der intakten Kameras (für Treffer) werden mit der Liste neu bestimmt. */
const camOff = new Map<string, number>();
let camHeads: { id: string; x: number; y: number; z: number }[] = [];
const camBroken = { has: (id: string) => camOff.has(id) };
function refreshCams(px: number, pz: number) {
  camList = interior ? [] : camsAt(px, pz, 130);
  updateCameraMeshes(camMeshes, camList, (x, z) => groundHeight(x, z), camBroken);
  camHeads = camList.filter((c) => !camOff.has(c.id)).map((c) => ({ id: c.id, ...camHead(c, groundHeight(c.x, c.z)) }));
}
const camsAt = (x: number, z: number, r: number) => camsNear(x, z, r, city.shopsNear(x, z, r + 30));
wanted.where = () => (driving ? { x: driving.x, z: driving.z } : { x: player.position.x, z: player.position.z });
wanted.gate = (x, z, r, heard) => {
  if (interior) return 'camera';
  if (police.spots(x, z, 50)) return 'police';
  if (cameraSeeing(camsAt(x, z, 45), x, z, police.copLos!, camBroken)) return 'camera';
  if (pedestrians.witnessCrime(x, z, r, heard, police.copLos!)) return 'witness';
  return null;
};
wanted.onReported.push((x, z, by) => {
  if (by === 'police') return; // Beamter vor Ort: die Verfolgung beginnt sofort
  police.tip(x, z); police.report(x, z);
  banner(by === 'camera' ? 'ÜBERWACHUNGSKAMERA: POLIZEI ALARMIERT' : 'EIN ZEUGE HAT DIE POLIZEI GERUFEN');
});
police.heliSight = (ax, ay, az, bx, by, bz) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz) || 1;
  return !city.rayHit({ ox: ax, oy: ay, oz: az, dx: dx / d, dy: dy / d, dz: dz / d }, d - 2, 'building');
};
const missions = new MissionManager();
/** Gegner im Straßenrennen (gameplay/race.ts). */
let raceSvc: StreetRace | null = null, raceMod: typeof import('./gameplay/race') | null = null, raceLoad: Promise<void> | null = null;
/** Eigener Teil des Bundles, nach dem Start nachgeladen; bis dahin gibt es kein Rennen (die Hülle meldet „inaktiv“). */
function loadRace() {
  return raceLoad ??= import('./gameplay/race').then((m) => { raceMod = m; raceSvc = new m.StreetRace(scene, vehicles); })
    .catch((e: unknown) => { raceLoad = null; throw e; });
}
void loadRace().catch(() => {});
const race = {
  get active() { return raceSvc?.active ?? false; },
  get countdown() { return raceSvc?.countdown ?? 0; },
  get rivals(): readonly Rival[] { return raceSvc?.rivals ?? []; },
  start: (...a: Parameters<StreetRace['start']>) => { if (raceSvc) raceSvc.start(...a); else void loadRace().catch(() => {}); },
  update: (...a: Parameters<StreetRace['update']>): Rival[] => raceSvc?.update(...a) ?? [],
  finish: () => raceSvc?.finish() ?? 0,
  end: () => raceSvc?.end(),
  place: (cp: number, dist: number) => raceSvc?.place(cp, dist) ?? 1,
  release: (v: Vehicle) => raceSvc?.release(v) ?? false,
  /** Prämie nach Platz (`placeReward`). */
  reward: (r: number, place: number) => raceMod ? raceMod.placeReward(r, place) : r,
};
missions.offerNear(START_X, START_Z);
const marker = questMarker(0xffd21f);
scene.add(marker);
/** Hauptgeschichte, Nebenaufträge, FBI-Aufträge und ihre Darsteller (gameplay/quests.ts, nachgeladen; bis dahin gilt `questSaved`). */
let quests: Quests | null = null;
const questSaved: QuestSave = (() => { const d = loadSave(); return { story: d?.story ?? 0, side: d?.side ?? 0, quest: d?.quest }; })();
const questState = () => quests?.save() ?? questSaved;
// Bankraub (Endspiel, gameplay/bankHeist.ts): nachgeladen, sobald die Hauptstory fertig ist
let heistDir: HeistDirector | null = null, heistLoad: Promise<void> | null = null, raubEffekt: ((id: string) => void) | null = null;
function loadHeist() {
  return heistLoad ??= Promise.all([retryLoad(() => import('./gameplay/bankHeist')), retryLoad(() => import('./bonn/raub'))]).then(([m, r]) => {
    const q = quests!; // geladen wird der Bankraub erst aus `quests` heraus
    const frei = (x: number, z: number, w: number) => !city.pushOutCircle(x, z, w), lager = new r.Belagerung({ scene, boden: groundHeight, frei, zugriff: () => bonnGate.funk?.b.zugriff ?? null, halten: (x, z) => { wanted.unseen = 0; police.tip(x, z); } });
    let tat: import('./bonn/raub').Tatort | null = null;
    raubEffekt = (id) => {
      const o = tat; if (!o) return;
      if (id === 'durch') { for (const w of [4, 9]) { const x = o.x + o.nx * w, z = o.z + o.nz * w; gear.nebel({ x, y: groundHeight(x, z), z }); } sfx.shot('pistol'); }
      else if (id === 'geiseln') { wanted.heat = Math.min(wanted.heat, 20); lager.freilassen(o); } // drei Sterne
      else if (id === 'keller') { const p = r.kellerausgang(o, sidewalkPoint, (x, z) => frei(x, z, 0.5), (ax, az, bx, bz) => police.copLos!(ax, az, bx, bz)); lager.entwischt(); if (p) startCine({ kind: 'fade', done: () => { leaveShop(); player.position.set(p.x, groundHeight(p.x, p.z), p.z); police.tip(o.x, o.z); wanted.unseen = 6; } }); }
    };
    heistDir = m.createHeistDirector({
      scene, progress: () => progress, storyDone: () => q.heistOpen,
      cellPos: q.cellPos, cellOf: q.cellOf, money, runner: q.heistRunner, proDriver: () => q.proDriver, marker: questMarker,
      busy: () => questBusy || missions.phase === 'active', boden: groundHeight,
      orteBei: (x) => (x < BONN_EAST && bonnTown.map ? { orte: r.BONN_RAUB, offen: q.heistOpen || q.bonn.phase === 'done' } : null),
      lage: (dt, ziel, bank) => { tat = bank && 'nx' in bank ? bank as import('./bonn/raub').Tatort : null; if (!tat && !lager.geiseln.length && !lager.aktiv) return; lager.update(dt, ziel, tat, !!interior, wanted.stars); },
      findBank: (x, z, kind = 'bank') => {
        let best: { x: number; z: number } | null = null, bd = Infinity;
        for (const sh of city.shopsNear(x, z, 700)) { const d = Math.hypot(sh.x - x, sh.z - z); if (sh.kind === kind && sh.y === undefined && d > 60 && d < bd) { bd = d; best = { x: sh.x, z: sh.z }; } }
        return best;
      },
      choose: (title, sub, options, onPick, onCancel) => { if (state === 'playing') setState('pause'); menus.showChoices(title, sub, options, onPick, onCancel); },
      closeChoice: () => { if (state === 'paused') setState('resume'); },
      hint: (t) => { hintEl.textContent = t; },
      banner,
    });
  }).catch((e: unknown) => { heistLoad = null; throw e; });
}
const storyVehicles = new Map<string, Vehicle>();
// Läden: Innenräume liegen unter der Stadt (siehe world/interior.ts)
const interiors = new Map<ShopKind, Interior>();
/** Innenräume bauen (world/interior.ts) wird nachgeladen: beim Start im Hintergrund, spätestens beim ersten Betreten. */
type InteriorModule = typeof import('./world/interior');
let interiorMod: InteriorModule | null = null, interiorLoad: Promise<InteriorModule> | null = null;
/** Zuhause-Menü: gibt es nur drinnen, daher zusammen mit den Innenräumen geladen. */
let homeUi: typeof import('./ui/homeMenu') | null = null;
/** Festnahme, Einlieferung, Entlassung (gameplay/custody.ts), ebenfalls mit den Innenräumen geladen. */
let custody: Custody | null = null;
function loadInterior() {
  return interiorLoad ??= Promise.all([import('./world/interior'), import('./ui/homeMenu'), import('./world/furnishing').then((f) => f.loadFurnishing()), import('./gameplay/custody'), import('./world/prisonYard')]).then(([m, h, , c, y]) => { homeUi = h; prisonYard ??= new y.PrisonYard(scene, PRISON_GATE.x, PRISON_GATE.z - 21, (o) => sfx.door(o)); custody ??= c.createCustody(custodyEnv); return (interiorMod = m); }).catch((e: unknown) => { interiorLoad = null; throw e; });
}
void loadInterior().catch(() => {});
let interior: { kind: ShopKind; data: Interior; cx: number; cz: number; prop?: string; /** Name des Bonner Ladens */ name?: string; /** Kameragrenzen in der Zelle. */ view?: RoomView } | null = null;
/** Immobilien, Lager und Garage des Spielers (siehe gameplay/home.ts). */
let home = emptyHome();
let homePage: HomePage = 'main';
let homeMsg = '';
let shopMenu: ShopKind | null = null;
let lastDriven: Vehicle | null = null;
/** Gekaufte Fahrzeuge (bleiben bestehen und werden gespeichert). */
const owned: { key: OwnedVehicle; v: Vehicle }[] = [];
/** Bus des Spielers als Haltestellen-Partner für `BusPassengers` (braucht nur `vehicle` und `dwell`; je Bus ein Objekt, damit der Halt erkannt wird). */
const playerBusStubs = new WeakMap<Vehicle, { vehicle: Vehicle; dwell: number }>();
function playerBusStub(v: Vehicle) {
  let s = playerBusStubs.get(v);
  if (!s) playerBusStubs.set(v, s = { vehicle: v, dwell: 1 });
  return s as unknown as TrafficAI;
}
/** Ab dieser Entfernung (m) von der Kamera fehlen den Fahrzeugen die Räder. */
const WHEEL_FAR = 70;
/** Nur so nah (m) zeigen Fahrzeuge alle Feinheiten (Fugen, Gitter, Instrumente, Reifenprofil). */
const FINE_NEAR = 24;
const OWNED_COLORS = [0xc9302c, 0x2f6fb5, 0x2f8f4f, 0x202020, 0xe8e8e8, 0x6a3fa0];

/** Stellt ein gekauftes Fahrzeug an einen Platz. Wracks und Entfernte fallen aus der Liste. */
function addOwned(keyRaw: string, x: number, z: number, heading: number) {
  const { key: k0, tune } = decodeVehicle(keyRaw), key = k0 as OwnedVehicle;
  for (let i = owned.length - 1; i >= 0; i--) if (owned[i].v.wrecked || !vehicles.includes(owned[i].v)) owned.splice(i, 1);
  if (owned.length >= ownedCapFor(levelOf(progress.xp))) return null;
  const base: VehicleSpec = VEHICLE_SPECS[key];
  const spec: VehicleSpec = { ...base, color: base.fixedColor ? base.color : OWNED_COLORS[Math.floor(Math.random() * OWNED_COLORS.length)] }; // immer eine eigene Kopie (Tuning ändert die Werte)
  const v = new Vehicle(spec, x, z, heading);
  if (isTuned(tune)) v.setTune(tune);
  scene.add(v.group);
  vehicles.push(v);
  owned.push({ key, v });
  if (key === 'flatbed') void import('./traffic/towGear').then((m) => m.outfitTow(v)); // Aufbau nachgeladen
  return v;
}
// Kampf: Projektile, Nahkampf, Trefferkörper-Anzeige (F4)
const bullets = new Bullets(scene);
/** Nur im Dev-Modus (F4); im Produktions-Build fällt die Anzeige samt Modulen weg. */
const hitDebug = import.meta.env.DEV ? new HitboxDebug(scene) : null;
const reticleEl = document.getElementById('reticle')!;
const hitmarkEl = document.getElementById('hitmark')!;
const hurtEl = document.getElementById('hurt')!;
let meleeCd = 0, meleeT = 0, meleeVar: 0 | 1 | 2 = 0, hitmarkT = 0, hurtT = 0, recoilT = 0, shakeT = 0, combatTime = 0;
const loadout = Loadout.fromJSON(loadSave()?.weapons);
const gear = Gear.fromJSON(loadSave()?.gear);
const grenades = new Grenades(scene);
const combo = new MeleeCombo();
const weaponEl = document.getElementById('weapon')!;
let weaponTxt = '';
let wasReloading = false;
let bannerT = 0;

// HUD
const hud = createHud((id) => document.getElementById(id)!);
const bannerEl = document.getElementById('banner')!;
const goalBox = [document.getElementById('mission')!, document.getElementById('story')!];
const missionEl = createLine(goalBox[0]), storyEl = createLine(goalBox[1]);
/** Entfernung und Richtung zur Kartenmarkierung; leer ohne Markierung. */
let wayLine = '';
const dialogEl = document.getElementById('dialog')!;
const shopEl = document.getElementById('shop')!;
const dialogWho = document.getElementById('dialogWho')!;
const dialogText = document.getElementById('dialogText')!;
const radioEl = document.getElementById('radio')!;
let crashCd = 0;
let airHitCd = 0;
const radio = new Radio();
radio.lage = () => ({
  stunde: timeOfDay * 24, regen: weather.rain, nebel: weather.fog, sand: dustNow, jahr: settings.season, flut: settings.flood, sterne: wanted.stars, sicht: !interior && !police.playerHidden && !police.searching, ende: jailer.state ? 'gefasst' : stats.dead ? 'tot' : 'frei',
  x: driving?.x ?? player.position.x, z: driving?.z ?? player.position.z, ort: placeEl.firstChild?.textContent || 'am Stadtrand', v: driving, staus: bonnGate.traffic?.roads.staus?.liste ?? [], stellen: bonnGate.funk?.bild.stellen ?? null, blitzer: bonnGate.kontrolle?.blitzer?.stellen ?? [],
});
const sfx = new Sfx();
/** Sichtweite der Grafikstufe (Faktor auf Nebel, Fernebene, Himmelskuppel) und Reichweite der vollen Baumform. */
let viewScale = 1;
/** Nachbearbeitung (Leuchten, Farbkorrektur): nachgeladen, solange die Einstellung an ist. */
let postFx: PostFx | null = null;
/** Pixeldichte der Nachbearbeitung: höchstens 1,5 (bei 2x-Bildschirmen kosten AO und Leuchten sonst das Vierfache). */
const postRatio = () => Math.min(renderer.getPixelRatio(), 1.5);
let postLoad: Promise<typeof import('./render/post')> | null = null;
/** Shader vorab übersetzen, und zwar für das Ziel, in das wirklich gezeichnet wird: Mit Nachbearbeitung ist das ein lineares HDR-Bild, für das Three.js eigene Programme braucht (sonst war die Vorbereitung wirkungslos). */
function warmShaders(obj: THREE.Object3D, into: THREE.Scene | null = null) {
  const before = renderer.getRenderTarget();
  if (settings.effects) renderer.setRenderTarget(postFx?.target ?? warmTarget);
  try { return renderer.compileAsync(obj, camera, into); } finally { renderer.setRenderTarget(before); } // die Programme entstehen sofort, gewartet wird nur auf den Treiber
}
function syncPostFx() {
  if (noRender) return;
  if (!settings.effects) { postFx?.dispose(); postFx = null; return; }
  const ao = settings.quality === 2;
  if (postFx && postFx.ao !== ao) { postFx.dispose(); postFx = null; }
  if (postFx) { postFx.setSize(innerWidth, innerHeight, postRatio()); return; }
  postLoad ??= retryLoad(() => import('./render/post'));
  postLoad.then((m) => {
    if (!settings.effects || postFx) return;
    postFx = m.createPostFx(renderer, scene, camera, settings.quality === 2);
    postFx.setSize(innerWidth, innerHeight, postRatio());
  }).catch(() => { /* ohne Effekte weiter */ });
}
function applySettings() {
  stelleJahr(settings.season as Jahreszeit); setKahl(settings.season === WINTER);
  bonnGate.flut(settings.flood, water.material as THREE.Material, () => { for (const p of [...pedestrians.peds]) if (bonnFlutAt(p.x, p.z) !== null) pedestrians.removePed(p); });
  radio.setVolume(settings.radio, settings.sprecher); sfx.setVolume(settings.sfx); sfx.setBusVolumes({ motor: settings.motor, siren: settings.sirens, env: settings.ambient });
  sun.castShadow = settings.shadows;
  // Grafikstufe: Pixeldichte, Schattenkarte, Sichtweite (Nebel wird pro Bild in updateSky mit viewScale gesetzt)
  const qp = QUALITY[settings.quality];
  renderer.setPixelRatio(pixelRatioFor(settings.quality, devicePixelRatio));
  if (sun.shadow.mapSize.x !== qp.shadowMap) { sun.shadow.mapSize.set(qp.shadowMap, qp.shadowMap); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  viewScale = qp.view;
  viewDist = 0; // Fernebene und Himmel setzt `updateAirView`
  city.treeReach = qp.treeReach;
  syncPostFx();
  const diff = DIFFICULTIES[settings.difficulty];
  stats.damageScale = diff.damage; wanted.coolScale = diff.cooling;
  storeSettings();
}
function storeSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* Speicher gesperrt */ } }
applySettings();
const helpEl = document.getElementById('help')!;
/** Taxi-Dienst: Fahrgäste gibt es nur, wenn der Spieler ihn im Taxi mit J einschaltet. */
let taxiDuty = false;
const particles = new Particles(scene);
const unlockAudio = () => sfx.unlock();
addEventListener('keydown', unlockAudio);
addEventListener('mousedown', unlockAudio);
function banner(text: string) { bannerEl.textContent = text; bannerEl.classList.toggle('long', text.length > 40); bannerEl.style.opacity = '1'; bannerT = 2.5; } // lange Meldungen (Radio) kleiner

// Verbrechen: Fußgänger überfahren
pedestrians.onWitness.push((x, z) => { police.report(x, z); });
wildSolid.hit = (x, z, r) => !!city.pushOutCircle(x, z, r);
police.investigations.witnesses = pedestrians; // Streife befragt die Zeugen am Ort
police.investigations.casualties = casualtiesNear;
police.investigations.covered = (x, z) => rescue.incidents.some((n) => Math.hypot(n.wreck.x - x, n.wreck.z - z) < 40); // Wrack-Einsatz bringt eigene Streife mit
pedestrians.onTestimony.push((x, z, culprit) => { // Täterbeschreibung: die Fahndung flammt wieder auf
  if (!culprit || jailer.state) return;
  if (wanted.stars === 0 && newLookT > 0) { banner('NEUE FRISUR: DIE BESCHREIBUNG PASST NICHT MEHR'); return; }
  if (wanted.stars === 0) banner('EIN ZEUGE HAT DICH BESCHRIEBEN');
  wanted.atLeast(STAR_THRESHOLDS[0]); police.tip(x, z);
});
pedestrians.onReport.push((x, z) => { // Anruf eines Zeugen: offene Taten dort werden gemeldet; sonst (Überfall-Zeuge) wie bisher
  if (wanted.witnessCall(x, z)) return;
  wanted.crime(1.5); police.tip(x, z); police.report(x, z); banner('EIN ZEUGE HAT DIE POLIZEI GERUFEN');
});
pedestrians.onSighting.push((x, z) => { // Passant hat den Gesuchten gesehen: Polizei sucht dort weiter
  if (wanted.stars === 0) return;
  police.tip(x, z); wanted.unseen = Math.min(wanted.unseen, 2);
  spotT = 12; // nach einer Meldung eine Weile keine weitere
  if (spotBannerT <= 0) { spotBannerT = 10; banner('EIN PASSANT HAT DICH GEMELDET'); }
});
pedestrians.onHit.push((v) => { if (v === driving && wanted.offense(1.5, { x: v.x, z: v.z, r: 40 }) === 'police') { wanted.atLeast(8); wanted.markLethal(); } });
pedestrians.onAttack.push((dmg) => { if (!driving && !interior) { stats.damage(dmg, 0.3); hurtEl.style.opacity = '1'; hurtT = 0.3; sfx.crash(4); } });
const hintEl = document.getElementById('hint')!;

/** Controller; wird nach den Menüs angelegt. */
let gamepad: ReturnType<typeof createGamepad> | undefined;
// Eingabe
const input = new Input(window as unknown as InputTarget);
const { keys, pressed } = input;
/** Änderbare Tastenbelegung (ui/keymap.ts): echte Taste → logische Taste, gespeichert in `gta-keys-v1`. */
let bindings = (() => { try { return parseBindings(localStorage.getItem(KEYMAP_KEY)); } catch { return {} as KeyBindings; } })();
function applyBindings() {
  input.setTranslator((c) => translate(bindings, c));
  try { localStorage.setItem(KEYMAP_KEY, JSON.stringify(bindings)); } catch { /* Speicher gesperrt */ }
}
applyBindings();
// Tastenbeschriftung der echten Tastatur (Chrome, Edge); ohne sie gilt die deutsche Belegung (Y und Z vertauscht)
(navigator as Navigator & { keyboard?: { getLayoutMap?: () => Promise<ReadonlyMap<string, string>> } }).keyboard?.getLayoutMap?.()
  .then(async (m) => { setKeyLayout(m); const h = await import('./ui/keyHelp'); helpEl.innerHTML = h.helpHtml(h.KEY_HELP, keyLabel); }) // nachgeladen; index.html hat die Hilfe schon
  .catch(() => { /* nicht verfügbar */ });
// Hinweistexte („E: Läden“) zeigen die belegte Taste: jede Zuweisung an #hint läuft durch localizeKeys
{
  const proto = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent')!;
  // Screenreader: #hint selbst ist still (Zähler wie „Schießstand · 12 s“ ändern sich je Sekunde); angesagt wird über #hintlive, aber nur,
  // wenn sich der Text ohne Ziffern ändert.
  const live = document.getElementById('hintlive')!;
  let liveKey = '';
  Object.defineProperty(hintEl, 'textContent', { configurable: true, get() { return proto.get!.call(this); }, set(v: string) {
    const t = gamepad?.active ? gamepad.localize(String(v)) : localizeKeys(String(v), bindings);
    proto.set!.call(this, t);
    const key = t.replace(/\d+/g, '#');
    if (key !== liveKey) { liveKey = key; live.textContent = t; }
  } });
}
input.onKeyDown((e) => {
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyH' && !e.repeat && state === 'playing' && !interior) helpEl.classList.toggle('on'); // H: Steuerungshilfe
});
// Radio direkt im Tastendruck schalten (Browser erlauben Audio nur nach einer Nutzeraktion)
input.onKeyDown((e) => { if (e.code === 'KeyQ' && !e.repeat && driving && state === 'playing') radio.next(); });
let yaw = 0, pitch = 0.35;
/** Sekunden, in denen die Kamera nach einer Bewegung mit dem rechten Stick nicht von selbst nachdreht. */
let padLookT = 0;
/** Kamera-Neigung: beim Zielen darf man weiter nach oben blicken (Hubschrauber, Dächer). */
const PITCH_MIN = -0.2, PITCH_MIN_AIM = -0.45, PITCH_MIN_EGO = -1.25, PITCH_MAX = 1.3;
/** Ego-Ansicht (Ich-Perspektive, Taste I): zu Fuß, im Fahrzeug und im Flugzeug; nicht in Innenräumen und bei Mitfahrt. */
const pitchMin = () => (settings.ego ? PITCH_MIN_EGO : aiming() || carAiming() ? PITCH_MIN_AIM : PITCH_MIN);
const minimap = new Minimap();
let minimapElapsed = 1 / 15;
// Stunt-Rampen im Umland (ein InstancedMesh) und Wertung der Sprünge im eigenen Fahrzeug
const rampDetail = new RampDetail(buildRampMesh(ramps()), ramps());
scene.add(rampDetail.far);
/** Stahlbögen der Flussbrücken im Norden (nur in Spielernähe). */
const bridgeArches = new BridgeArches(scene);
/** Ausstattung von Flughafen und Basis: Modul erst in der Nähe nachladen (spart Startgröße). */
let siteDecor: { update(px: number, pz: number, dt: number, night?: number): void } | null = null, siteDecorLoading = false;
function updateSiteDecor(px: number, pz: number, dt: number) {
  if (siteDecor) { siteDecor.update(px, pz, dt, traffic.night); return; }
  if (siteDecorLoading || !SITE_CENTERS.some((c) => Math.hypot(px - c.x, pz - c.z) < SITE_REACH + 150)) return;
  siteDecorLoading = true;
  void import('./world/siteDecor').then(async (m) => { await m.loadApron(); siteDecor = new m.SiteDecor(scene); }).catch(() => { siteDecorLoading = false; });
}
const stunts = new StuntTracker(0, (id) => ramps()[id]?.goal ?? 24);
function updateStunts(dt: number) {
  const v = driving;
  if (!v) { stunts.reset(); return; }
  stunts.mask = progress.stuntMask;
  const r = stunts.update({ airborne: v.airborne, x: v.x, z: v.z, y: v.group.position.y, rampId: v.launchRamp }, dt);
  if (!r) return;
  progress.stuntMask = stunts.mask;
  if (r.dist > progress.bestJump) progress.bestJump = Math.floor(r.dist);
  if (r.reward <= 0) return;
  stats.earn(r.reward);
  banner(stuntMessage(r, stuntCount(progress.stuntMask), ramps().length));
  if (r.first) gainXp(STUNT_XP);
}
// Fahrkunst: Beinahe-Unfälle und Gegenspur bei Tempo, ausgezahlt nach einer Pause oder beim Aussteigen
/** Nachgeladen (eigener Teil des Bundles); bis dahin gibt es keine Fahrkunst-Wertung. */
let skillMod: typeof DriveSkillMod | null = null;
let driveSkill: DriveSkill | null = null;
const driveSkillReady = retryLoad(() => import('./gameplay/driveSkill')).then((m) => { skillMod = m; driveSkill = new m.DriveSkill(); }).catch(() => {});
/** Fahrgefühl (vehicles/roadFeel.ts, nachgeladen): Reifenspuren, Staub, Reifenton und das realistische Fahrverhalten. */
let roadFeel: import('./vehicles/roadFeel').RoadFeel | null = null, lastDrive: DriveInput | null = null;
const roadFeelReady = retryLoad(() => import('./vehicles/roadFeel')).then((m) => {
  roadFeel = m.createRoadFeel({
    scene, particles, audio: () => sfx.envOut, lawn: city.lawnAt,
    crash: (v, n) => { sfx.crash(n); particles.sparks(v.x, v.group.position.y + 0.5, v.z, 8); particles.debris(v.x, v.group.position.y, v.z, v.paint, 4); shakeT = Math.max(shakeT, 0.2); gamepad?.rumble(1, 0.6, 220); damageVehicle(v, n); },
  });
}).catch(() => {});
function skillEvents(events: SkillEvent[]) {
  for (const e of events) {
    if (e.type === 'payout') {
      stats.earn(e.money);
      if (e.money > progress.bestSkill) progress.bestSkill = e.money;
      banner(skillMod!.payoutMessage(e));
    } else if (e.type === 'lost' && e.points >= 50) banner(`FAHRKUNST VERLOREN (${e.points})`);
  }
}
function updateDriveSkill(dt: number) {
  const v = driving;
  if (!driveSkill || !skillMod) return;
  if (!v || v.spec.kind === 'tank' || v.wrecked) { if (driveSkill.active) skillEvents(driveSkill.cashOut()); return; }
  const others = vehicles.filter((o) => o !== v && !o.wrecked && !o.towedBy);
  skillEvents(driveSkill.update(dt, { x: v.x, z: v.z, heading: v.heading, speed: v.speed, width: v.spec.width }, others, v.airborne ? 'none' : skillMod.laneStateAt(v.x, v.z, v.heading), v.lastImpact));
}
// Versteckte Päckchen: aufheben zu Fuß oder im Fahrzeug, Geld je Fund, Bonus je Zehnerstufe
const pkgMesh = buildPackageMesh(collectibles());
scene.add(pkgMesh);
let pkgT = 0;
// Gesamtfortschritt (gameplay/completion.ts): einmal je Sekunde prüfen, fertige Bereiche melden
function completionNow() {
  return completionParts({ story: questState().story, storyTotal: quests?.story.total ?? 0, progress, businessKinds: new Set(bizRun.biz.owned.map((b) => b.kind)).size, properties: home.properties });
}
let completionPrev: CompletionPart[] | null = null, completionT = 0;
function updateCompletion(dt: number) {
  if ((completionT -= dt) > 0) return;
  completionT = 1;
  if (saveEnabled) { const ar = unlockAchievements(progress); if (ar.reward) { stats.earn(ar.reward); banner(`ERFOLG: ${ar.names.join(', ')}  +${money(ar.reward)}`); } }
  if (saveEnabled) { const gr = claimGoals(progress); if (gr.total) { stats.earn(gr.total); banner(`TAGESZIEL ERFÜLLT  +${money(gr.total)}`); } }
  const now = completionNow();
  const news = completionPrev ? completionNews(completionPrev, now) : [];
  if (news.length) banner(news.join('  ·  ')); // eine Zeile, sonst überschreibt die zweite Meldung die erste
  completionPrev = now;
}

function updateCollectibles(dt: number, px: number, pz: number) {
  pkgT += dt;
  const v = driving, cx = v ? v.x : px, cz = v ? v.z : pz, cy = v ? v.group.position.y : player.position.y;
  const c = collectibleAt(cx, cy, cz, progress.pkgA, progress.pkgB);
  if (c) {
    [progress.pkgA, progress.pkgB] = markFound(progress.pkgA, progress.pkgB, c.id);
    const n = foundCount(progress.pkgA, progress.pkgB), r = pickupReward(n);
    stats.earn(r.money);
    banner(`PÄCKCHEN ${n}/${COLLECTIBLE_COUNT}  +${r.money}${r.stage ? '  ·  STUFENBONUS' : ''}`);
    gainXp(r.xp);
  }
  updatePackageMesh(pkgMesh, collectibles(), progress.pkgA, progress.pkgB, pkgT, cx, cz);
  const b = inBonn(cx, cz) ? bonnGate.pakete?.update(dt, cx, cy, cz, progress.pkgC) : null;
  if (b) { // Bonn zählt für sich, mit denselben Prämien
    [progress.pkgC] = markFound(progress.pkgC, 0, b.id); const n = foundCount(progress.pkgC, 0), r = pickupReward(n); stats.earn(r.money); gainXp(r.xp);
    banner(`PÄCKCHEN IN BONN ${n}/${BONN_COLLECTIBLES}: ${b.name.toUpperCase()}  +${r.money}${r.stage ? '  ·  STUFENBONUS' : ''}`);
  }
}
const mapTargets: MapDot[] = [];
/** Eigene Markierung auf der großen Karte (Klick); erscheint auch auf der Minikarte. */
let waypoint: { x: number; z: number } | null = null;
/** Weg entlang der Straßen zur Markierung (ui/navRoute.ts). */
/** Nachgeladen: ohne Markierung braucht es das Navi nicht; bis es da ist, gibt es keine Route. */
let nav: ReturnType<typeof createNav> | null = null;
let routeDirection: ((path: readonly { x: number; z: number }[]) => string | null) | null = null;
const navReady = retryLoad(() => import('./ui/navRoute')).then((m) => { nav = m.createNav(); routeDirection = m.routeDirection; }).catch(() => {});
const navRoute = (dt: number, px: number, pz: number) => nav?.(dt, px, pz, waypoint, driving && driving.speed > 3 ? driving.heading : null) ?? null;
const withWaypoint = (): MapDot[] => (waypoint ? [...mapTargets, { x: waypoint.x, z: waypoint.z, color: '#ffffff', label: 'Markierung' }] : mapTargets);
// Taxi-Fahrten: eigener Marker (orange) und wartender Fahrgast
const taxiJob = new TaxiJob();
const taxiMarker = questMarker(0xff9f1a);
taxiMarker.visible = false;
scene.add(taxiMarker);
const passenger = createHuman(randomLook());
passenger.group.visible = false;
scene.add(passenger.group);
let questBusy = false;
/** Spielzustand: die Welt läuft nur bei 'playing' (siehe Animation-Loop am Dateiende). */
let state: GameState = 'menu';
let saveEnabled = false;
let testMode = false; // Tests: Tod respawnt sofort ohne Todesbildschirm
let mapReturn: GameState = 'playing';
let deathInfo: { text: string; penalty: number } | null = null;
/** Wo der Spieler gerade verborgen ist (für die Meldung beim Betreten eines Verstecks). */
let hideSpotNow: HideSpot | null = null;
/** Quellen der Kartenpunkte (ui/mapDots.ts). */
const mapSource = (period: number): MapSource => ({
  city, police, vehicles, owned, driving, trainXs: trainList.map((t) => t.x), stuntMask: progress.stuntMask, wantedStars: wanted.stars,
  railCars: [...(bonnGate.bahn && inBonn(player.position.x, player.position.z) ? bonnGate.bahn.punkte() : []), ...(ringTrain ? [ringTrain, ...(ringTrain.twin ? [ringTrain.twin] : [])].map((t) => ({ x: t.cars[1].x, z: t.cars[1].z, color: '#f2c200' })) : [])],
  fleet: fleet.map((f) => f.plane ?? f.boat!), trams: (trams?.cars ?? []).map((c) => ({ x: c.x, z: c.z, mid: c === c.tram.cars[1] })),
  onMission: questBusy || missions.phase === 'active' || taxiJob.phase === 'pickup' || taxiJob.phase === 'ride',
  flash: Math.floor(performance.now() / period) % 2 === 0, cams: camList.map((c) => ({ x: c.x, z: c.z, off: camOff.has(c.id) })),
});
// Maus (ui/mouse.ts): Klick fängt den Zeiger, Bewegung dreht die Kamera, links schießt (wie G), rechts zielt.
const pointerLocked = () => document.pointerLockElement === renderer.domElement;
const mouse = createMouse({
  target: window, lockTarget: document, locked: pointerLocked,
  requestLock: () => { try { void Promise.resolve(renderer.domElement.requestPointerLock?.()).catch(() => {}); } catch { /* nicht erlaubt */ } },
  playing: () => state === 'playing',
  isUi: (t) => !!(t as Element | null)?.closest?.('button, input, select, a, [data-act], #phone'),
  look: (dx, dy) => { yaw += dx; gunplay?.fire.recoil.counter(dy); pitch = THREE.MathUtils.clamp(pitch + dy, pitchMin(), PITCH_MAX); },
  sensitivity: () => settings.mouse, invertY: () => settings.invertY,
  onLockLost: () => {
    if (phoneKit?.menu.open) closePhone(); // Esc bei offenem Handy: nur Handy zu
    else if (!shopMenu) setState('pause'); // Esc gibt den Zeiger frei: Pause wie bei Esc
  },
});
/** Waffe gezogen: G, Linksklick oder Rechtsklick gehalten. */
const gunDown = () => !swimming && (keys.has('KeyG') || mouse.fire || mouse.aim); // im Wasser keine Waffe
/** Abzug: G oder Linksklick gehalten. */
const triggerDown = () => !swimming && (keys.has('KeyG') || mouse.fire);
/** Freies Zielen aus dem Auto (Pistole/MP, kein Panzer): rechte Maustaste halten oder Kamera mit dem rechten Stick drehen. */
/** Waffe, die vor dem automatischen Wechsel im Auto gewählt war (zu Fuß wieder aktiv). */
let carSwapBack: WeaponId | null = null;
/** Zielfernrohr der aktuellen Waffe beim Zielen zu Fuß (Grad Zoom, 0 = keins). */
const scopeDeg = () => (aiming() && !driving && !flying && !interior ? WEAPONS[loadout.current].scope ?? 0 : 0);
/** Visier (Aufsatz): etwas Zoom über die Schulter, ohne Fernrohr-Rahmen. */
const sightDeg = () => (aiming() && !flying && !interior && loadout.hasMod(loadout.current, 'scope') ? SCOPE_ZOOM : 0);
const scopeEl = document.getElementById('scope') as HTMLElement;
const carAiming = () => !!driving && driving.spec.kind !== 'tank' && !interior && canDriveBy(loadout.current) && (mouse.aim || padLookT > 0);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  postFx?.setSize(innerWidth, innerHeight, postRatio());
});

let vy = 0;
let swimming = false;
/** Setzt den Spieler an den nächsten trockenen Punkt Richtung Stadt. */
function rescueFromWater() {
  if (inCityRiver(player.position.x, player.position.z)) { // Stadtfluss: ans nächste Ufer
    const w = riverBlockWater(Math.floor(player.position.z / CELL));
    const x = player.position.x < (w.x0 + w.x1) / 2 ? w.x0 - 4 : w.x1 + 4;
    player.position.set(x, 0.25, player.position.z);
    return;
  }
  let x = player.position.x, z = player.position.z;
  const strom = x < BONN_EAST ? bonnGate.town?.stroemung(x, z) : null; // Rhein: ans nähere Ufer
  if (strom) { const hoch = bonnFlutAt(x, z), nass = hoch ?? SEA_LEVEL, boden = () => groundHeight(x, z, nass + 1); for (let k = 0; k < 90 && boden() < nass + (hoch === null ? 0.5 : 0); k++) { x += strom.ufer[0] * 4; z += strom.ufer[1] * 4; } player.position.set(x, boden(), z); return; } // mit Höhe, sonst landet man auf einer Brücke
  const L = Math.hypot(x, z) || 1;
  for (let k = 0; k < 400 && groundHeight(x, z) < SEA_LEVEL + 0.5; k++) { x -= (x / L) * 8; z -= (z / L) * 8; }
  player.position.set(x, groundHeight(x, z), z);
}
const dir = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
let lastFrameMs = performance.now();
/** Einsteigbarer Wagen (Reichweite ab Fahrzeugrand, `gameplay/boarding.ts`); verkaufte Wagen gehören dem Käufer,
 * fahrende Autos lassen sich nicht entern (Streifenwagen schon, wenn sie stehen). */
function boardTargets() { return boardingTargets(vehicles, player.position.x, player.position.z, (v) => soldCars.has(v) || (v as Vehicle).site || ((v as Vehicle).towedBy && !(v as Vehicle).wrecked) || Math.abs((v as Vehicle).group.position.y - player.position.y) > 2.2); } // nicht durchs Brückendeck einsteigen
function nearestVehicle(): Vehicle | null { return boardTargets().near; }
/** Hinweis „zu weit weg“ nach F ohne erreichbaren Wagen (Restzeit in s). */
let farHint = { text: '', t: 0 };

/** Zeitraffer im Bus (Y halten): so viele Spielschritte je Bild. */
const FAST_RIDE = 5;
/** Linienbusse in Bonn. */
const bonnBusse = () => bonnGate.traffic?.busse?.fahrer ?? [];
/** Haltender Linienbus in Reichweite zum Mitfahren. */
function nearestBus(): Vehicle | null {
  for (const b of [...traffic.buses, ...bonnBusse()]) {
    const v = b.vehicle;
    if (!v.wrecked && v.speed < 3 && Math.hypot(v.x - player.position.x, v.z - player.position.z) < v.spec.length / 2 + 1) return v;
  }
  return null;
}

/** Mitfahrt in Zug, Straßenbahn und Bus (gameplay/ridingWiring.ts). */
let ride: ReturnType<typeof import('./playKit').createRiding> | null = null;
void kitLoad.then((m) => { ride = m.createRiding({
  trains: trainList, get trams() { return trams!; }, city, stats, player: () => player, keys, pressed, banner,
  hint: (t) => { hintEl.textContent = t; },
  stop: () => { player.visible = true; riding = null; }, buslinie: (v) => bonnGate.traffic?.busse?.info(v) ?? null,
}); }).catch(() => {});

/** Fahrkarten und Kontrollen in Bus und Bahn (gameplay/fahrkartenWiring.ts). */
let fahrkarten: import('./gameplay/fahrkartenWiring').FahrkartenSpiel | null = null, fahrkartenSave: unknown, kontrollStimme: import('./audio/stimme').Stimme | null = null;
void kitLoad.then((m) => { fahrkarten = m.createFahrkarten({
  scene, player: () => player, jetzt: () => progress.playSeconds, geld: () => stats.money, zahle: (n) => stats.earn(-n), banner, hinweis: hintEl, pressed,
  raus: (x, z, r, y) => { const q = city.pushOutCircle(x, z, r, y); return q && { x: x + q.x, z: z + q.z }; }, boden: groundHeight, zuFuss: () => !driving && !flying && !riding && !interior, wagen: () => riding?.group ?? null,
  angriff: (x, z) => { if (wanted.offense(1.3, { x, z, r: 30 }) === 'police') wanted.atLeast(3); }, sichern: () => saveGame(),
  sage: (t, frau) => { if (!settings.sprecher || settings.sfx <= 0) return; void import('./audio/stimme').then((s) => { kontrollStimme ??= new s.Stimme(); kontrollStimme.laut = settings.sfx; kontrollStimme.sage(t, 0, () => {}, { frau, alt: false }); }).catch(() => {}); },
}, fahrkartenSave); }).catch(() => {});

/** Deckung und Klettern (gameplay/parkour.ts). */
let parkour: import('./gameplay/parkour').Parkour | null = null;
void kitLoad.then((m) => { parkour = m.createParkour({
  city, vehicles, player: () => player, figur: () => playerHuman, keys, pressed, groundHeight, hinweis: hintEl, sfx, zielen: () => aiming(), gefahr: () => wanted.stars > 0 || aiming(),
  frei: () => !driving && !flying && !riding && !interior && !swimming && !cineCtl.current, vy: { get: () => vy, set: (v) => { vy = v; } },
}); }).catch(() => {});

/** Zielen: G halten (nur zu Fuß, nicht im Laden). */
const aiming = () => !driving && !flying && (!interior || range.active) && gunDown();

/** Ducken (C halten, zu Fuß): 0 = aufrecht, 1 = geduckt. Senkt Figur und Trefferhöhe, damit niedrige Deckung (Autos, Mauern) Schüsse abfängt. */
let crouchK = 0;
/** Trefferhöhe geduckt und Faktor auf die Sichtweite der Polizei. */
const CROUCH_HEIGHT = 1.3, CROUCH_SIGHT = 0.65;
const isCrouched = () => crouchK > 0.6;
function updateCrouch(dt: number) {
  const want = (keys.has('KeyC') || !!parkour?.hocke) && !driving && (!interior || !!burglary?.inside) && !swimming;
  crouchK += ((want ? 1 : 0) - crouchK) * Math.min(1, dt * 12);
  if (Math.abs(crouchK) < 0.01) crouchK = 0;
  playerHuman.crouch(crouchK);
}

/** Auftraggeber der Story als Figuren: stehen neben dem Markierungsring (Voss im ersten Kapitel später an seiner Bar) und sehen dem Spieler nach. */
const CONTACT_LOOKS: Record<string, Parameters<typeof createHuman>[0]> = {
  Merle: { shirt: 0x2f6f73, pants: 0x2c3440, skin: 0xefc6a4, hair: 0x9c4a22, hairStyle: 5, female: true, scale: 1.06, top: 3, seed: 0.37 }, Demir: { shirt: 0x23272e, pants: 0x1d2026, accent: 0xe4e6e8, skin: 0xd6a078, hair: 0x17110d, hairStyle: 5, female: true, scale: 1.07, top: 3, seed: 0.62 }, // Bonner Reihe
  Brockmann: { shirt: 0x2b2d33, pants: 0x1e2026, skin: 0xe2b18c, hair: 0x4a4036, scale: 1.14, seed: 0.8 },
  Voss: { shirt: 0x24262e, pants: 0x16171c, skin: 0xd9a577, hair: 0x1a1410, hairStyle: 3, scale: 1.12, beard: true, seed: 0.7, top: 7 },
  Vinnie: { shirt: 0xb3261e, pants: 0x222226, skin: 0xc99366, hair: 0x1a1410, hairStyle: 8, scale: 1.1, girth: 0.7, top: 2, extras: { shades: true } },
  Rico: { shirt: 0x2f6a3a, pants: 0x3a3a2c, skin: 0xa8714a, hairStyle: 0, shortSleeves: true, scale: 1.12, beard: true, seed: 0.2, extras: { neck: 2, watch: true } },
  Maklerin: { shirt: 0xe8c64a, pants: 0x2a2a3a, skin: 0xf0c8a0, hair: 0x6b4423, hairStyle: 5, scale: 1.05, female: true, top: 2, legs: 2, shorts: true, glasses: true, extras: { ears: 2, neck: 3, color: 0x1f3358 } },
  Unteroffizier: { shirt: 0x6b8e3a, pants: 0x4a5a3a, skin: 0xd9a577, hair: 0x3a4a2a, hairStyle: 3, scale: 1.12 },
  Pilot: { shirt: 0xeeeeee, pants: 0x223355, skin: 0xf0c8a0, hair: 0x222222, hairStyle: 3, scale: 1.1 },
  Mechaniker: { shirt: 0x2f80e0, pants: 0x2f80e0, skin: 0xd9a577, hair: 0x2a2a2a, hairStyle: 3, scale: 1.1 },
  'Agentin Kern': { shirt: 0x2a3140, pants: 0x1c212b, skin: 0xe6b48e, hair: 0x8a2c1a, hairStyle: 5, scale: 1.05, female: true, top: 2, accent: 0xf2f2ee, glasses: true },
  Käufer: { shirt: 0x7a5a3a, pants: 0x333333, skin: 0xd9a577, hair: 0x1a1410, hairStyle: 1, scale: 1.1 },
};
const contacts = new Map<string, ReturnType<typeof createHuman>>();
function contactHuman(name: string) {
  let h = contacts.get(name);
  if (!h) {
    h = createHuman(CONTACT_LOOKS[name] ?? { shirt: 0x555555, pants: 0x333333, skin: 0xd9a577, scale: 1.1 });
    h.group.visible = false;
    scene.add(h.group);
    contacts.set(name, h);
  }
  return h;
}
function updateContacts(dt: number) {
  const shown = new Set<string>();
  if (!interior && state === 'playing') {
    const px = driving ? driving.x : player.position.x, pz = driving ? driving.z : player.position.z;
    for (const c of quests?.contacts(px, pz) ?? []) {
      const h = contactHuman(c.who);
      h.group.visible = true; shown.add(c.who);
      h.group.position.set(c.x, groundHeight(c.x, c.z), c.z);
      h.group.rotation.y = Math.atan2(px - c.x, pz - c.z);
      h.animate(0, dt);
    }
  }
  for (const [name, h] of contacts) if (!shown.has(name)) h.group.visible = false;
}

// Zwischenanimationen: Einsteigen (zur Tür gehen, hineinbeugen), Gebäude betreten und verlassen (Überblendung)
const fadeEl = document.createElement('div');
fadeEl.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:40;transition:opacity .3s ease';
document.body.appendChild(fadeEl);
/** Blaulicht-Blitz bei der Festnahme. */
const bustBlinkEl = document.createElement('div');
bustBlinkEl.style.cssText = 'position:fixed;inset:0;background:radial-gradient(circle at 20% 50%,rgba(255,40,30,.55),transparent 55%),radial-gradient(circle at 80% 50%,rgba(40,90,255,.55),transparent 55%);opacity:0;pointer-events:none;z-index:39';
document.body.appendChild(bustBlinkEl);
/** Verkaufte Wagen: der Käufer fährt sie weg, danach verschwinden sie. */
const soldCars = new SoldCars(scene, vehicles);
/** Kamerablitz (Handyfoto, Erkennungsaufnahme). */
const flashEl = Object.assign(document.createElement('div'), { id: 'photoFlash' });
flashEl.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:40';
document.body.append(flashEl);
/** Was die Haft-Szenen vom Spiel brauchen. */
const custodyEnv: import('./gameplay/custody').CustodyEnv = {
  scene, human: () => playerHuman, ground: (x, z, y) => groundHeight(x, z, y), dress: (w) => dress(w), leave: () => leaveShop(), gate: (k) => prisonYard?.hold(k), get gateAt() { return PRISON_GATE; },
  clear: (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz) || 1; const hit = city.rayHit({ ox: ax, oy: ay, oz: az, dx: dx / d, dy: dy / d, dz: dz / d }, d, 'building'); return hit ? hit.t / d : 1; },
  officer: () => { let best: (typeof police.officers)[number] | null = null, bd = 14; for (const o of police.officers) { const d = Math.hypot(o.x - player.position.x, o.z - player.position.z); if (o.state !== 'down' && d < bd) { bd = d; best = o; } } return best && { x: best.x, z: best.z, group: best.human.group }; },
  car: () => { let best: Vehicle | null = null, bd = 16; for (const { vehicle: v } of police.cops) { const d = Math.hypot(v.x - player.position.x, v.z - player.position.z); if (v.hasDoor && !v.wrecked && Math.abs(v.speed) < 2 && d < bd) { bd = d; best = v; } } return best; },
  prison: () => (interior?.kind === 'prison' && interior.data.prison ? { rig: interior.data.prison, group: interior.data.group, cx: interior.cx, cz: interior.cz } : null),
  fade: fadeEl, blink: bustBlinkEl, flash: flashEl, sparks: (x, y, z, n) => particles.sparks(x, y, z, n), banner,
  sfx: { crash: (n) => sfx.crash(n), unlock: () => sfx.door(true), door: (o) => sfx.door(o), shutter: () => sfx.shutter() },
};
const cineCtl = createCine({
  scene, shopAt: (x, z) => city.shopsNear(x, z, 1.5)[0], groundHeight, player, human: () => playerHuman, health: () => stats.health,
  interior: () => !!interior, fade: fadeEl, blink: bustBlinkEl, hint: hintEl, keys, stopDrag: () => { mouse.dragging = false; }, door: (o) => sfx.door(o),
  skip: () => pressed.has('Space') || pressed.has('Enter'),
});
const startCine = cineCtl.start, cancelCine = cineCtl.cancel, updateCine = cineCtl.update, updateDoors = cineCtl.updateDoors;

/** Einbrüche bei Nacht (gameplay/burglaryWiring.ts, Regeln in burglary.ts), nachgeladen. */
let burglary = null as import('./gameplay/burglaryWiring').BurglaryRun | null, lootSave: unknown;
const burglaryReady = retryLoad(() => import('./gameplay/burglaryWiring')).then((m) => { burglary = m.createBurglary({
  player: () => player, pressed, keys, hint: hintEl, gunDown, playSeconds: () => progress.playSeconds, stars: () => wanted.stars,
  offense: (pts, o) => { wanted.offense(pts, o); }, report: (x, z) => { police.report(x, z); }, hunt: (x, z, heat) => { wanted.atLeast(heat); police.tip(x, z); },
  parkedCar: (x, z) => (lastDriven && lastDriven !== driving && Math.hypot(lastDriven.x - x, lastDriven.z - z) < 30 ? lastDriven : null), notePlate: (x, z, v) => plates?.reported(x, z, 'witness', v),
  startCine, enter: (k, x, z, p) => enterShop(k, x, z, p), leave: () => leaveShop(), pay: (n) => { stats.earn(n); progress.burglaries++; gainXp(XP.burglary); saveGame(); }, message: (f, t) => phoneKit?.inbox.add(f, t), banner, sfx,
}, lootSave); }).catch(() => {});
let footActions: ReturnType<typeof import('./playKit').createFootActions> | null = null;
void kitLoad.then((m) => { footActions = m.createFootActions({
  city, player: () => player, vehicles, stats, wanted, police, pedestrians, loadout, progress, keys, pressed, hintEl, mouse, sfx, banner, gainXp, aiming, gunDown,
  driving: () => driving, interior: () => interior, home: () => home, trainList, findTrainCar: () => findTrainCar, trams: () => (bonnGate.bahn && inBonn(player.position.x, player.position.z) ? bonnGate.bahn : trams),
  fahrkarten: () => fahrkarten, ringPrompt: (x, z) => (ringTrain && ride ? ride.ringPrompt(railRiders(), x, z) : null) ?? bonnGate.bahn?.prompt(x, z) ?? bonnGate.traffic?.busse?.prompt(x, z) ?? null,
  nearestVehicle, nearestAircraft, nearestBus, boardTargets, farHint: () => farHint, setFarHint: (h) => { farHint = h; },
  setRiding: (r) => { riding = r; }, setFlying: (a) => { flying = a; }, boardVehicle, startCine, enterShop, doorFor: (k, p) => doorFor(k, p), burglary: () => burglary, saveGame,
  shopMenu: () => shopMenu, openMenu: (k) => { shopMenu = k; if (!k) renderShopMenu(); }, resetMenu: () => { homePage = 'main'; homeMsg = ''; renderShopMenu(); },
  vans: () => vans, stalls: () => stalls, bountyRun: () => bountyRun, streetRun: () => streetRun, robbedShops: () => robbedShops,
}); }).catch(() => {});

function updateOnFoot(dt: number) {
  farHint.t = Math.max(0, farHint.t - dt);
  if (parkour?.vorher(dt)) return; // klettert gerade
  footMove(dt);
  if (interior) { footInterior(dt); return; }
  footWorld(dt);
  footActions?.update();
  parkour?.hinweise(dt);
}

/** Zu Fuß: Laufen (Tasten oder Stick), Drehen, Zielen, Schwerkraft. */
function footMove(dt: number) {
  updateCrouch(dt);
  dir.set(0, 0, 0);
  if (keys.has('KeyW')) dir.z -= 1;
  if (keys.has('KeyS')) dir.z += 1;
  if (keys.has('KeyA')) dir.x -= 1;
  if (keys.has('KeyD')) dir.x += 1;
  const stickMove = gamepad?.analog, tilt = stickMove ? Math.hypot(stickMove.moveX, stickMove.moveY) : 0;
  if (tilt > 0) dir.set(stickMove!.moveX, 0, stickMove!.moveY); // Stick: Richtung und Tempo stufenlos
  playerHuman.swim(swimming); // Haltung vom letzten Bild (Wasserprüfung folgt unten)
  if (dir.lengthSq() > 0) dir.normalize().applyAxisAngle(up, yaw);
  if (parkour?.lauf(dt, dir)) { /* in Deckung an der Wand entlang */ } else if (dir.lengthSq() > 0) {
    const speed = (keys.has('ShiftLeft') && !aiming() && !isCrouched() ? 9 : 4.5) * (swimming ? 0.45 : 1) * (1 - 0.55 * crouchK) * (tilt > 0 ? Math.max(0.35, tilt) : 1);
    player.position.addScaledVector(dir, speed * dt);
    const target = Math.atan2(dir.x, dir.z);
    if (!aiming() && !settings.ego) player.rotation.y += angleDelta(player.rotation.y, target) * Math.min(1, dt * 12);
    playerHuman.animate(speed, dt);
  } else {
    playerHuman.animate(0, dt);
  }
  if (aiming() || settings.ego) player.rotation.y = Math.atan2(-Math.sin(yaw), -Math.cos(yaw)); // Zielen und Ego-Ansicht: Blick in Kamerarichtung
  vy -= 25 * dt;
  player.position.y += vy * dt;
}

/** Im Innenraum: Wände, Möbel und Tresen sind solide, Boden auf Innenraumhöhe. */
function footInterior(dt: number) {
  if (!interior) return;
  {
    const c = clampToRoom(player.position.x, player.position.z, interior.cx, interior.cz, 0.6, roomOf(interior.kind));
    // Tresen ist solide: nicht hinter den Tresen laufen
    const p = pushOutOfBoxes(c.x, c.z, interior.cx, interior.cz, interior.kind); // Möbel sind solide
    player.position.x = p.x;
    player.position.z = Math.max(p.z, interior.cz + backLimit(interior.kind, p.x - interior.cx));
    if (player.position.y <= INTERIOR_Y + 0.1) { player.position.y = INTERIOR_Y + 0.1; vy = 0; }
    interiorHints(dt);
    updateRange(dt);
  }
}

/** Schießstand im Waffenladen (gameplay/rangeRun.ts, Regeln in gameplay/shootingRange.ts). */
const range = new ShootingRange();
const updateRange = createRangeRun({
  range, interior: () => interior, busy: () => !!shopMenu || !!shopHoldup?.active, player: () => player, hintEl, pressed, progress, stats, loadout, banner, gainXp, triggerDown, sfx, particles,
});

const footWorld = createFootWorld({
  city, player: () => player, vehicles, keys, seaLevel: SEA_LEVEL, pool: bonnWasser, current: (x, z) => (x < BONN_EAST ? bonnGate.town?.stroemung(x, z) ?? null : null), isCityChunk, chunkSize: CHUNK_SIZE, groundHeight, isCrouched, rescueFromWater, banner,
  hardLanding: (v) => { stats.damage((fallDamage(v) / 100) * stats.maxHealth); sfx.crash(v * 0.6); shakeT = Math.max(shakeT, 0.15); hurtEl.style.opacity = '1'; hurtT = 0.4; gamepad?.rumble(0.8, 0.4, 200); },
  cordons: () => [...rescue.incidents.map((n) => n.cordon?.build), ...police.investigations.list.map((n) => n.cordon)],
  vy: { get: () => vy, set: (v) => { vy = v; } }, swimming: { get: () => swimming, set: (v) => { swimming = v; } },
}).update;

/** Ein Zweirad wurde umgefahren: Fahrer fliegt ab, die KI lässt los, Lärm und Funken; war es der Spieler, kann die Polizei kommen. */
function bikeKnocked(v: Vehicle) {
  v.knocked = false;
  if (v.hasRider) {
    ejectedDrivers.fling(v.x, v.z, v.group.position.y, v.vx, v.vz, driverLookFor(v.spec));
    v.dropRider();
  }
  race.release(v); traffic.release(v); countryTraffic?.release(v); bonnGate.traffic?.release(v);
  if (owned.some((o) => o.v === v)) v.disposable = false;
  particles.sparks(v.x, 0.4, v.z);
  sfx.crash(Math.min(12, v.speed));
  pedestrians.alarm(v.x, v.z, 18, 5);
  if (driving && Math.hypot(driving.x - v.x, driving.z - v.z) < driving.spec.length + 2) wanted.offense(1, { x: v.x, z: v.z, r: 60, heard: true });
}

/** Einsteigen: Fahrzeug übernehmen (nach der Einstiegsanimation). */
function boardVehicle(near: Vehicle) {
  const wasAi = near.aiControlled;
  near.standUp(); // liegendes Zweirad aufheben, Fahrer sitzt wieder drauf
  swimming = false; playerHuman.swim(false, true); // aus dem Wasser in ein Boot: sofort aufrecht sitzen
  if (near.aiControlled) near.fuel = 25 + Math.random() * 75; // fremdes Auto: Tankinhalt zufällig
  fuel.resetWarn();
  near.anchored = false; near.careful = false; near.staged = false; // Einsatzwagen am Unfallort: der Spieler fährt ihn ganz normal
  {
    driving = near; near.setIndicator(0, 0); // ein übernommener Verkehrswagen blinkt sonst dauerhaft weiter
    lastDriven = near;
    const wasDispatch = dispatch.release(near);
    if (wasAi && near.spec.kind !== 'bus') ejectedDrivers.spawn(near.doorPoint(-0.8).x, near.doorPoint(-0.8).z, near.group.position.y, near.heading, undefined, driverLookFor(near.spec)); // Fahrer fliegt raus: der Mensch, der zum Fahrzeug gehört
    const ownTank = near.spec.kind === 'tank' && owned.some((o) => o.v === near);
    if (!ownTank && near.spec.kind === 'tank' && police.release(near)) { wanted.crime(6); wanted.atLeast(STAR_THRESHOLDS[3]); banner('PANZER GEKLAUT – DAS MILITÄR RÜCKT AN!'); } // Panzer aus der Basis
    else if (!ownTank && (police.release(near) || (wasDispatch && near.spec.style === 'police'))) { wanted.crime(2.5); wanted.atLeast(8); banner('STREIFENWAGEN GEKLAUT – VERFOLGUNG!'); } // Polizeiauto-Klau
    else if (near.aiControlled && wanted.offense(0.8, { x: near.x, z: near.z, r: 25 }) === 'police') wanted.atLeast(3); // Auto-Klau: sieht ein Beamter zu, Verhaftung
    rescue.release(near);
    medics.release(near);
    race.release(near); // Gegnerwagen im Rennen: scheidet aus
    traffic.release(near); // übernommenes KI-Auto
    countryTraffic?.release(near); bonnGate.traffic?.release(near); bonnGate.werktag?.raeum.release(near);
    if (owned.some((o) => o.v === near)) near.disposable = false; // eigener Wagen bleibt bestehen, auch weit weg (traffic.release markiert sonst jedes Auto als wegräumbar)
    player.visible = false;
    mouse.dragging = false;
    playerHuman.crouch(0);
    sfx.door(false);
  }
}

/** Fahrzeug, das nach F zum Aussteigen abbremst (über EXIT_SPEED); erneut F bricht ab. */
let exitPending: Vehicle | null = null;
/** Bis zu diesem Tempo (m/s, etwa 22 km/h) steigt man sofort aus. */
const EXIT_SPEED = 6;
/** Ganganzeige für den Tacho: „R“ beim Rückwärtsfahren, sonst der Gang (nur bei Schaltgetrieben). */
function gearLabel(v: Vehicle) {
  const gb = v.gearbox;
  if (!gb || gb.profile.gears <= 1) return '';
  return v.forwardSpeed < -0.5 ? 'R' : String(gb.gear);
}

/** Blinker des eigenen Wagens: gehen beim Abbiegen von selbst an und aus (vehicles/autoBlinker.ts), nach dem Aussteigen aus. */
const autoBlinker = new AutoBlinker();
let blinkCar: Vehicle | null = null, shownRoute: NavPoint[] | null = null;
function updateBlinker(dt: number, v: Vehicle | null) {
  if (blinkCar !== v) { blinkCar?.setIndicator(0, 0); blinkCar = v; autoBlinker.reset(); }
  if (!v) return;
  if (v.wrecked || v.airborne) autoBlinker.reset();
  else autoBlinker.update(dt, { steer: v.steer, speed: v.forwardSpeed, route: waypoint ? routeTurn(shownRoute, v.x, v.z, v.heading) : 0 });
  v.setIndicator(autoBlinker.side, autoBlinker.t);
}

function updateDriving(dt: number, v: Vehicle) {
  let throttle = gamepad?.analog.throttle || (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  if (pressed.has('KeyF') && (v.speed >= EXIT_SPEED || v.airborne || v.rolling)) exitPending = exitPending === v ? null : v;
  if (exitPending === v) throttle = v.speed > 0.3 ? -1 : 0; // zum Aussteigen bremsen
  if (!v.spec.muskel) throttle = fuel.consume(dt, v, throttle); // Spritverbrauch: bei leerem Tank geht der Motor aus
  const raceHold = race.countdown > 0; // Startaufstellung: alle warten auf das Los
  if (raceHold) throttle = 0;
  const steer = gamepad?.analog.moveX ? -gamepad.analog.moveX : (keys.has('KeyA') ? 1 : 0) - (keys.has('KeyD') ? 1 : 0);
  lastDrive = { throttle, steer, handbrake: raceHold || keys.has('Space'), gears: true, real: settings.handling && v.spec.kind !== 'tank' ? roadFeel?.real : null };
  if (!lastDrive.real && v.flipped) v.upright(); // Einstellung umgestellt: wieder auf die Räder
  v.update(dt, lastDrive, city);
  updateBlinker(dt, v);
  player.position.set(v.x, v.group.position.y, v.z);

  // Ankauf: an Werkstätten mit Autoankauf lassen sich fremde Autos verkaufen (nicht eigene, keine Story-Wagen, nicht bei Fahndung)
  const buyer = city.shopNear(v.x, v.z, 10);
  const foreign = !owned.some((o) => o.v === v) && ![...storyVehicles.values()].includes(v) && !v.wrecked;
  const canSell = !!buyer && buyer.kind === 'garage' && !!buyer.buys && foreign && v.speed < EXIT_SPEED;
  if (v.spec.roofSign && pressed.has('KeyJ')) { taxiDuty = !taxiDuty; banner(taxiDuty ? 'TAXI-DIENST AN' : 'TAXI-DIENST AUS'); }
  const dk = dutyKindOf(v);
  if (dk && pressed.has('KeyJ')) { dutyRun.on = !dutyRun.on; banner(dutyRun.on ? `${DUTY_NAMES[dk].toUpperCase()}: DIENST AN` : 'DIENST BEENDET'); }
  hintEl.textContent = driveHint({
    exitPending: exitPending === v, slow: v.speed < EXIT_SPEED, sellPrice: canSell ? carSellValue(v.spec, v.hp) : null,
    taxiDuty: v.spec.roofSign ? taxiDuty : null, dutyOn: dk ? dutyRun.on : null,
    combo: driveSkill?.active ? skillMod!.comboLabel(driveSkill) : null, tankCd: v.spec.kind === 'tank' ? gunplay?.fire.tankCd ?? null : null, flipped: v.flipped,
  });
  if (canSell && pressed.has('KeyE')) {
    if (wanted.stars > 0) banner('KEIN ANKAUF BEI FAHNDUNG');
    else {
      const price = carSellValue(v.spec, v.hp);
      const sn = Math.sin(v.heading), cs = Math.cos(v.heading);
      const ex = v.x + cs * (v.spec.width / 2 + 1), ez = v.z - sn * (v.spec.width / 2 + 1);
      driving = null;
      soldCars.add(v, { x: ex, z: ez }, { x: buyer!.x, z: buyer!.z }); // der Käufer kommt aus der Werkstatt und fährt ihn weg
      startCine({ kind: 'exit', veh: v, from: { x: v.x + cs * 0.3, z: v.z - sn * 0.3 }, tx: ex, tz: ez, face: v.heading, done: () => { player.rotation.y = v.heading; } });
      if (lastDriven === v) lastDriven = null;
      stats.earn(price); progress.carsSold++; gainXp(XP.carSold);
      banner(`AUTO VERKAUFT  +${money(price)}`);
      sfx.unlock();
      return;
    }
  }
  if ((pressed.has('KeyF') || exitPending === v) && v.speed < EXIT_SPEED && !v.airborne && !v.rolling) {
    exitPending = null;
    const dp = v.doorPoint(-v.spec.width / 2); // Fahrzeugmitte auf Höhe der Fahrertür: von dort aus wird gesucht, sonst stiege man in Wagenmitte aus
    const ex = exitSpot({ x: dp.x, z: dp.z, heading: v.heading, width: v.spec.width }, (x, z) => !!city.pushOutCircle(x, z, 0.6)); // links, sonst versetzt oder rechts
    player.rotation.y = v.heading + ex.side * Math.PI / 2;
    driving = null;
    startCine({ kind: 'exit', veh: ex.side === 1 ? v : undefined, from: ex.from, tx: ex.x, tz: ex.z, face: v.heading, done: () => { player.rotation.y = v.heading; } });
  }
}

/** Fahrerplatz in der Ego-Ansicht (vehicles/cockpit.ts): erst geladen, wenn der Spieler zum ersten Mal so fährt. */
let cockpit: CockpitSteuerung | null = null, cockpitLoad: Promise<void> | null = null;
function updateCockpit(dt: number) {
  const ego = settings.ego && !!driving && !driving.spec.kind?.match(/bike|boat|tank/) && !riding && !cineCtl.current;
  if (ego) cockpitLoad ??= retryLoad(() => import('./vehicles/cockpit')).then((m) => { cockpit = m.createCockpit(); }).catch(() => {});
  cockpit?.update(dt, {
    ego, wagen: driving, ich: ownLook, karte: minimap.canvas, nacht: nightUniform.value,
    stand: (v) => ({
      kmh: Math.abs(v.forwardSpeed) * 3.6, top: dialTop(v.spec.maxSpeed), rpm: v.gearbox?.rpm ?? 0, gear: gearLabel(v), fuel: v.fuel, schaden: 1 - v.hp / 100,
      links: autoBlinker.side < 0 && Math.floor(autoBlinker.t * 3.2) % 2 === 0, rechts: autoBlinker.side > 0 && Math.floor(autoBlinker.t * 3.2) % 2 === 0, licht: nightUniform.value > 0.3, bremse: keys.has('Space'),
      uhr: formatClock(timeOfDay), sender: radio.titel && Math.floor(performance.now() / 5000) % 2 ? radio.titel : radio.stationName, ort: placeEl.firstChild?.textContent ?? '', weg: progress.distance,
    }),
    warm: (o) => warmShaders(o, scene), figur: (an) => { if (carDetail) carDetail.ohneMich = !an; document.body.classList.toggle('cockpit', !an); },
  });
}
function updateCamera(dt: number) {
  updateCockpit(dt);
  updateCameraBase(dt);
  if (shakeT > 0 || recoilT > 0) { // Explosionsbeben und Rückstoß
    const k = (shakeT * 0.6 + recoilT * 1.5) * shakeFactor(prefersReducedMotion());
    camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k * 0.7; camera.position.z += (Math.random() - 0.5) * k;
  }
}

/** Verfolgerkamera (render/cameraRig.ts); bei Festnahme, Tod und Aufwachen zoomt sie sanft heran bzw. wieder heraus. */
const cameraRig = createCameraRig(camera, city, vehicles);
/** Übernimmt die feste Kamera einer laufenden Szene; false = Verfolgerkamera. */
function sceneCamera() {
  const s = cineCtl.current?.scene?.shot;
  if (!s) return false;
  playerHuman.headless(false);
  camera.position.set(s.x, s.y, s.z); camera.lookAt(s.tx, s.ty, s.tz);
  if (camera.fov !== s.fov) { camera.fov = s.fov; camera.updateProjectionMatrix(); }
  return true;
}
const dramaticKinds: ReadonlySet<string> = new Set(['bust', 'fall', 'wake']);
function updateCameraBase(dt: number) {
  mouse.tick(dt);
  if (sceneCamera()) return;
  if (pitch < pitchMin()) pitch += (pitchMin() - pitch) * Math.min(1, dt * 6); // nach dem Zielen sanft in den normalen Bereich
  const cn = cineCtl.current, dramatic = cn && dramaticKinds.has(cn.kind) ? Math.min(1, cn.t / cn.dur) : 0;
  if (!riding && ride?.windowView) ride.windowView = false;
  const r = cameraRig.update(dt, {
    window: !!riding && (!!ride?.windowView || !!bonnGate.bahn?.unten), ego: settings.ego && !riding && !(cn && dramaticKinds.has(cn.kind)), headless: (on) => playerHuman.headless(on),
    yaw, pitch, free: mouse.dragging || padLookT > 0 || mouse.lookT > 0 || carAiming(), zoom: cineCtl.current?.kind === 'wake' ? 1 - dramatic : dramatic, interior, flying,
    follow: driving ?? riding, driving, player, aim: aiming() || carAiming(), carAim: carAiming(), scope: scopeDeg(), sight: sightDeg(), crouchK,
    speedFov: driving && !carAiming() ? speedFovFor(driving.speed, prefersReducedMotion()) : 0, // Tempogefühl
  });
  yaw = r.yaw; pitch = r.pitch;
}

/** Trägt gerade Anstaltskleidung (Haft; nach einem Ausbruch, bis die Fahndung vorbei ist). */
let inmate = false;
/** Kleidung wechseln. */
function setOutfit(i: number) {
  if (!OUTFITS[i]) return;
  home.outfit = i;
  inmate = false;
  wear();
}
/** Restzeit (s), in der die Beschreibung älterer Zeugen nicht mehr passt (neue Frisur). */
let newLookT = 0;
/** Friseur: neue Wahl übernehmen. */
function restyle(next: HairChoice) {
  home.hair = next;
  newLookT = NEW_LOOK_TIME;
  sfx.snip();
  wear();
  saveGame();
}
/** Anstaltskleidung an- und ausziehen. */
function dress(who: 'own' | 'inmate') {
  if (inmate === (who === 'inmate')) return;
  inmate = !inmate;
  wear();
}
/** Neue Figur mit denselben Maßen an derselben Stelle. */
function wear() {
  const old = player;
  playerHuman = createHuman(ownLook = playerLook(home, inmate));
  player = playerHuman.group;
  player.position.copy(old.position); player.rotation.copy(old.rotation); player.visible = old.visible;
  scene.remove(old); scene.add(player);
  heldKey = undefined; // neue Figur, leere Hand
}

let decor: THREE.Group | null = null, decorLevel = -1;
/** Türregel bei Fahndung (gameplay/doorAccess.ts); Versteck: Garage und eigene Immobilie bis vier Sterne. */
const doorFor = (kind: ShopKind, prop?: string) => doorAccess(kind, wanted.stars, !!prop && home.properties.includes(prop), nightClosed(timeOfDay) && !questBusy);
/** `inner`: Wechsel des Stockwerks im selben Gebäude (Aufzug, Treppenhaus), ohne Türregel. */
function enterShop(kind: ShopKind, dx: number, dz: number, prop?: string, name?: string, inner = false) {
  const access = inner || burglary?.entering ? 'open' : doorFor(kind, prop);
  if (access === 'closed') { banner('NACHTS GESCHLOSSEN'); return; }
  if (access === 'guarded') { banner('DIE WACHEN SPERREN DIE TÜR'); return; }
  if (access === 'locked') { banner('TÜR VERSCHLOSSEN'); return; }
  if (!interiorMod) { // noch nicht geladen (sehr früh nach dem Start): betreten, sobald das Modul da ist
    loadInterior().then(() => enterShop(kind, dx, dz, prop, name, inner), () => banner('TÜR KLEMMT – SPÄTER NOCH EINMAL'));
    return;
  }
  if (isBonnKind(kind) && !interiorMod.bonnShopsReady()) { interiorMod.loadBonnShops().then(() => enterShop(kind, dx, dz, prop, name, inner), () => banner('TÜR KLEMMT – SPÄTER NOCH EINMAL')); return; }
  let data = interiors.get(kind);
  if (!data) { data = interiorMod.buildInterior(kind); interiors.set(kind, data); }
  if (kind === 'home') { // Einrichtungsstufe der Immobilie als Schmuck im Wohnraum
    const lv = upgradeLevel(home, prop ?? 'home', 'comfort');
    if (decorLevel !== lv || !decor) { if (decor) data.group.remove(decor); decor = interiorMod.homeDecor(lv); decorLevel = lv; }
    data.group.add(decor);
  }
  data.group.position.set(dx, INTERIOR_Y, dz);
  data.rename(name ?? SHOPS[kind].name); // Bonner Läden tragen den Namen von der Straße
  data.guard?.fall(0); // Wachmann steht wieder
  if (interior) scene.remove(interior.data.group);
  scene.add(data.group);
  interior = { kind, data, cx: dx, cz: dz, prop, name };
  policeAlarmed = false;
  burglary?.entered(data, dx, dz);
  if (kind === 'police' && wanted.stars > 0) banner('DER WACHTMEISTER MUSTERT DICH · E: ZUM STELLEN');
  else if (access === 'hide') banner('VERSTECKT · DIE FAHNDUNG KLINGT AB');
  if (prop && (home.rent[prop] ?? 0) >= 1) banner(`MIETE WARTET: ${money(Math.floor(home.rent[prop]))}`);
  player.position.set(dx, INTERIOR_Y + 0.1, dz + ROOM.hz - 1.8);
  player.rotation.y = Math.PI;
  vy = 0;
  yaw = 0;
  pitch = 0.42;
}

function leaveShop() {
  if (!interior) return;
  if (interior.view) custody?.sawing(false, 0);
  burglary?.left();
  scene.remove(interior.data.group);
  const { cx, cz } = interior;
  interior = null;
  shopMenu = null;
  shopEl.style.display = 'none';
  player.position.set(cx, groundHeight(cx, cz), cz);
  vy = 0;
  aftermath.exited(cx, cz);
}

/** Das Zuhause-Menü (ui/homeMenu.ts) bekommt Zugriff auf den Spielzustand über diesen Kontext. */
const homeCtx: HomeCtx = {
  get home() { return home; },
  stats, loadout, owned, vehicles, scene, blocked: curbBlocked,
  get priceFactor() { return priceFactor(levelOf(progress.xp)); },
  get ownedCap() { return ownedCapFor(levelOf(progress.xp)); },
  get prop() { return interior?.prop ?? 'home'; },
  get spot() { return interior ? { cx: interior.cx, cz: interior.cz } : null; },
  get stellplatz() { return interior && inBonn(interior.cx, interior.cz) ? (x: number, z: number) => parkedCars.platzFrei(x, z, 80, city) : null; },
  setPage: (p) => { homePage = p; },
  sleep: (pid) => {
    stats.health = stats.maxHealth;
    const cf = upgradeLevel(home, pid, 'comfort');
    if (cf > 0) stats.addArmor(25 * cf);
    timeOfDay = stelleUhr(timeOfDay, 0.3);
    const saved = saveGame();
    return (cf > 0 ? 'Gut geschlafen auf der neuen Matratze: Panzerung nachgelegt.' : 'Gut geschlafen.') + (saved ? ' Spielstand gespeichert.' : ' Speichern fehlgeschlagen: Browser-Speicher voll oder gesperrt.');
  },
  forgetVehicle: (v) => { if (lastDriven === v) lastDriven = null; },
  addOwned: (key, x, z, h) => addOwned(key, x, z, h),
  gainXp: (n) => gainXp(n),
  rebuildHouse: () => { if (interior) city.reloadChunkAt(interior.cx, interior.cz); },
  setOutfit: (i) => setOutfit(i),
};
const homeItemsNow = () => homeUi?.homeItems(homePage, homeCtx) ?? [];

/** Sprit, Tankstelle, Kanister und Pannenhilfe (gameplay/fuel.ts). */
const fuel = createFuel({
  money: () => stats.money, pay: (n) => stats.earn(-n), stars: () => wanted.stars, banner,
  hint: (t) => { hintEl.textContent = t; },
  pumpNear: (x, z, r) => city.pumpNear(x, z, r), gratis: () => bizRun.owns('kiosk'),
  fraud: (x, z) => { wanted.offense(1.2, { x, z, r: 30, min: 3 }); }, // Tankstellen haben Kameras
  pumpSound: () => sfx.pump(),
});
/** Kommando-Ausrüstung: Nachtsicht (N), Sprengladung legen (U) und zünden (O), Rauchgranate werfen (L). */
const nvgEl = document.createElement('div');
nvgEl.id = 'nvg';
nvgEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;display:none;background:radial-gradient(ellipse at center,rgba(40,255,90,0.10) 40%,rgba(0,20,0,0.72) 100%);mix-blend-mode:multiply';
document.body.appendChild(nvgEl);
let nvgShown = false;
const smokeAcc = new WeakMap<object, number>();
function stepGear(dt: number) {
  gear.update(dt);
  const live = state === 'playing' && !cineCtl.current && !phoneKit?.menu.open;
  const px = driving ? driving.x : player.position.x, pz = driving ? driving.z : player.position.z;
  if (live && pressed.has('KeyN')) {
    if (!gear.toggleNvg()) banner('KEIN NACHTSICHTGERÄT (Militärbasis oder Elektronikladen in Bonn)'); else banner(gear.nvgOn ? 'NACHTSICHT AN' : 'NACHTSICHT AUS');
  }
  const wantNvg = gear.nvgOn && state === 'playing';
  if (wantNvg !== nvgShown) {
    nvgShown = wantNvg;
    nvgEl.style.display = wantNvg ? 'block' : 'none';
    renderer.domElement.style.filter = wantNvg ? 'brightness(1.5) contrast(1.2) sepia(1) hue-rotate(60deg) saturate(2.4)' : '';
  }
  if (live && !interior && !flying && pressed.has('KeyU')) {
    const y = driving ? groundHeight(px, pz) : player.position.y;
    if (gear.place({ x: px, y, z: pz })) { sfx.shot('pistol'); banner(`SPRENGLADUNG GELEGT (${gear.placed.length}): O zündet`); }
    else banner(gear.charges <= 0 ? 'KEINE SPRENGLADUNGEN' : 'SCHON ZU VIELE LADUNGEN GELEGT');
  }
  if (live && pressed.has('KeyO') && gear.placed.length) {
    const hit = gear.detonate(px, pz);
    if (!hit.length) banner('LADUNG NOCH NICHT SCHARF ODER ZU WEIT WEG');
    for (const c of hit) explodeGrenade(c.x, c.y + 0.4, c.z, true);
  }
  if (live && !interior && !flying && pressed.has('KeyL')) {
    const f = driving ? { x: Math.sin(driving.heading), z: Math.cos(driving.heading) } : { x: Math.sin(player.rotation.y), z: Math.cos(player.rotation.y) };
    if (gear.throwSmoke({ x: px + f.x * 6, y: groundHeight(px + f.x * 6, pz + f.z * 6), z: pz + f.z * 6 })) { sfx.shot('pistol'); banner('RAUCHGRANATE GEWORFEN'); }
    else banner('KEINE RAUCHGRANATEN');
  }
  for (const c of gear.placed) { // blinkende Ladung
    const k = Math.floor(c.age * 2) % 2;
    if (k === 0 && Math.random() < dt * 8) particles.sparks(c.x, c.y + 0.15, c.z, 1);
  }
  for (const c of gear.clouds) {
    const prev = smokeAcc.get(c) ?? 0, next = prev + dt * 9 * Math.min(1, c.t / 3);
    smokeAcc.set(c, next % 1);
    for (let n = 0; n < Math.floor(next); n++) { const a = Math.random() * Math.PI * 2, r = Math.random() * 5.5; particles.smokeScreen(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, c.y + 0.5 + Math.random() * 2.2); }
  }
}
function refuelHelp() {
  if (interior || flying) return;
  const v = driving ?? nearestVehicle();
  fuel.help(v, !!driving && v === driving);
}
function updateFuelStation() {
  const pos = driving ? { x: driving.x, z: driving.z } : { x: player.position.x, z: player.position.z };
  fuel.update(pos, driving, !!interior, pressed.has('KeyE'));
}

/** Überfallene Läden (Schlüssel = Tür) mit Spielzeit des Überfalls; 8 Minuten Sperre, danach füllt sich die Kasse wieder. */
const robbedShops = new Map<string, number>();
/** Überfälle auf Transporter und Marktstände: Ablauf in gameplay/holdupWiring.ts, hier nur die Anbindung an den Spielzustand. */
const crimeAt = (x: number, z: number, pts: number) => { wanted.crime(pts); wanted.atLeast(8); police.report(x, z); pedestrians.alarm(x, z, 35, 7); };
/** Überfall vor Zeugen: Passanten reagieren; sieht ein Beamter hin, beginnt die Fahndung sofort (`heat`: 8 = 1 Stern, 15 = 2 Sterne). */
const witnessHoldup = (x: number, z: number, heat: number) => {
  pedestrians.witnessHoldup(x, z);
  if (police.spots(x, z)) { wanted.atLeast(heat); police.report(x, z); banner('EIN BEAMTER HAT DICH GESEHEN'); }
};
/** Überfälle (Laden, Stand, Transporter): nach dem Start nachgeladen, bis dahin `null`. */
let vans: ReturnType<typeof createVanHeistRunner> | null = null;
let stalls: ReturnType<typeof createStallRunner> | null = null;
let shopHoldup: ReturnType<typeof createShopHoldup> | null = null;
const holdupReady = retryLoad(() => Promise.all([import('./gameplay/holdup'), import('./gameplay/holdupWiring')])).then(([{ createShopHoldup }, { createStallRunner, createVanHeistRunner }]) => {
vans = createVanHeistRunner({
  witnessed: (x, z) => witnessHoldup(x, z, 15),
  scene, vehicles: () => vehicles,
  player: () => ({ x: player.position.x, y: player.position.y, z: player.position.z, heading: player.rotation.y }),
  onFoot: () => !driving && !flying && !interior,
  outsideVehicle: () => !driving && !interior,
  canBeShot: () => !driving && !interior && state === 'playing',
  aimKeyDown: gunDown,
  releaseTraffic: (v) => traffic.release(v),
  spawnEjected: (x, z, y, h, look) => ejectedDrivers.spawn(x, z, y, h, undefined, look),
  alarm: (x, z, r, n) => pedestrians.alarm(x, z, r, n),
  sfxShot: () => sfx.shot('pistol'), sfxCrash: (n) => sfx.crash(n), sfxClick: () => sfx.click(),
  sparks: (x, y, z, n) => particles.sparks(x, y, z, n),
  pushOut: (x, z, r) => { // wie die Figur aus Gebäuden, Masten und Bäumen schieben, damit jeder Sack erreichbar bleibt
    const p = new THREE.Vector3(x, groundHeight(x, z) + 0.3, z); city.resolveCollisions(p, r + 0.5);
    return p.x !== x || p.z !== z ? { x: p.x - x, z: p.z - z } : null;
  },
  hurt: (dmg) => { stats.damage(dmg, 0.3); hurtEl.style.opacity = '1'; hurtT = 0.3; sfx.crash(4); },
  earn: (n) => stats.earn(n),
  holdupDone: () => { gainXp(XP.holdup * 2); progress.holdups++; },
  banner,
  crime: (pts, x, z) => crimeAt(x, z, pts),
  rnd: Math.random,
});
stalls = createStallRunner({
  witnessed: (x, z) => witnessHoldup(x, z, 8),
  scene, stallsNear: (x, z, r) => city.stallsNear(x, z, r), now: () => progress.playSeconds, banner,
  crime: (p) => wanted.crime(p), alarm: (x, z, r, n) => pedestrians.alarm(x, z, r, n), reportPolice: (x, z) => police.report(x, z),
  earn: (n) => stats.earn(n), holdupDone: () => { progress.holdups++; }, gainXp: () => gainXp(XP.holdup * 0.5),
  robbedShops, rnd: Math.random,
});
shopHoldup = createShopHoldup(shopHoldupEnv);
});
void holdupReady.catch(() => {});

/** Bankgeschäfte am Schalter und am Geldautomaten. */
function bankAction(index: number): { ok: boolean; msg: string } {
  const take = (n: number) => { const x = Math.min(n, stats.bank); if (x <= 0) return { ok: false, msg: 'Auf dem Konto ist nichts.' }; stats.bank -= x; stats.money += x; return { ok: true, msg: `${money(x)} abgehoben.` }; };
  const put = (n: number) => { const x = Math.min(n, stats.money); if (x <= 0) return { ok: false, msg: 'Du hast kein Bargeld.' }; stats.money -= x; stats.bank += x; return { ok: true, msg: `${money(x)} eingezahlt.` }; };
  switch (index) {
    case 0: return take(100);
    case 1: return take(500);
    case 2: return take(stats.bank);
    case 3: return stats.money < 500 ? { ok: false, msg: 'So viel Bargeld hast du nicht.' } : put(500);
    case 4: return put(stats.money);
    default:
      if (stats.money + stats.bank >= 100) return { ok: false, msg: 'Du hast noch genug Geld.' };
      stats.earn(300);
      return { ok: true, msg: 'Die Bank gibt dir 300 € Starthilfe.' };
  }
}

/** Mitgenommener Patient (nach der Bestechung): Dank gibt es nach 300 m Fahrt. */
let patient: { x: number; z: number } | null = null;
function takePatient(withAmmo: boolean): string {
  if (!interior) return '';
  if (patient) return 'Du hast schon einen Patienten.';
  if (withAmmo) {
    const a = loadout.ammo.pistol;
    if (a.mag + a.reserve < BRIBE_AMMO) return 'So viel Munition hast du nicht.';
    const fromReserve = Math.min(a.reserve, BRIBE_AMMO); a.reserve -= fromReserve; a.mag = Math.max(0, a.mag - (BRIBE_AMMO - fromReserve));
  } else {
    if (stats.money < BRIBE) return 'Nicht genug Geld.';
    stats.earn(-BRIBE);
  }
  medics.takePatient(interior.cx, interior.cz);
  patient = { x: interior.cx, z: interior.cz };
  return 'Der Pfleger schaut weg. Der Patient sitzt in deinem Wagen, sobald du einsteigst.';
}
/** Patient im Auto: Dank und Trinkgeld, wenn du ihn 300 m weit gebracht hast; steigst du vorher aus, läuft er davon. */
function updatePatient() {
  if (!patient) return;
  if (!driving) { if (!interior && Math.hypot(player.position.x - patient.x, player.position.z - patient.z) > 8) { patient = null; banner('PATIENT IST AUSGESTIEGEN'); } return; }
  hintEl.textContent = hintEl.textContent || `Patient an Bord (${Math.max(0, Math.round(300 - Math.hypot(driving.x - patient.x, driving.z - patient.z)))} m)`;
  if (Math.hypot(driving.x - patient.x, driving.z - patient.z) > 300) {
    const tip = 150 + Math.floor(Math.random() * 200);
    stats.earn(tip); gainXp(XP.holdup); patient = null;
    banner(`PATIENT ABGELIEFERT  +${money(tip)}`);
  }
}

function renderShopMenu(msg = '') {
  if (!shopMenu || !kit) { shopEl.style.display = 'none'; return; }
  if (shopMenu === 'home') {
    const title = (homeUi?.HOME_TITLES[homePage] ?? '') + (interior?.prop ? ' · ' + PROPERTIES[interior.prop].name : '');
    shopEl.innerHTML = kit.homeMenuHtml(title, homeItemsNow().map((it) => it.label), msg || homeMsg || `Du hast ${money(stats.money)}`, homePage === 'main');
  } else {
    const cur = shopMenu === 'garage' ? owned.find((e) => e.v === lastDriven) : undefined; // Tuning-Stufen des letzten eigenen Wagens
    const patient = shopMenu === 'hospital' && interior && medics.patientsAt(interior.cx, interior.cz).length ? { bribe: BRIBE, ammo: BRIBE_AMMO } : undefined; // nur gegen Bestechung herauszuholen
    const info = shopMenu === 'bank' ? `Bargeld ${money(stats.money)} · Konto ${money(stats.bank)}` : `Du hast ${money(stats.money)}`;
    const sm = shopMenu;
    shopEl.innerHTML = kit.shopMenuHtml({
      kind: sm, name: interior?.name, priceFactor: priceFactor(levelOf(progress.xp)) * (sm === 'gun' ? quests?.perks.guns ?? 1 : 1), tune: cur?.v.tune, fuelDebt: fuel.debt, stars: wanted.stars, patient, hair: home.hair, msg: msg || info,
      free: (i) => perkFree(bizRun.owns, sm, i), tuneFactor: bizRun.owns('garage') ? TUNE_DISCOUNT : 1, extra: bizItemsNow().map((it) => it.label),
      mods: sm === 'gun' ? MOD_IDS.map((k) => modRow(loadout, k)) : undefined,
    });
  }
  shopEl.style.display = 'block';
}

/** Waffe in der Polizeiwache gezogen: der Wachtmeister hat schon Alarm gegeben (pro Besuch einmal). */
let policeAlarmed = false;
const ROBBERY_COOLDOWN = 480;

/** Gefängnis und Bankalarm (gameplay/lockups.ts) */
const lockupEnv: LockupEnv = {
  interior: () => interior,
  playerPos: () => ({ x: player.position.x, z: player.position.z }),
  pressed: (c) => pressed.has(c),
  held: (c) => keys.has(c),
  banner, hint: (t) => { hintEl.textContent = t; }, leaveShop: () => leaveShop(),
  release: () => releaseScene(), busy: () => !!cineCtl.current?.scene,
  wantedAtLeast: (h) => wanted.atLeast(h),
  sfx: { unlock: () => sfx.unlock(), crash: (n) => sfx.crash(n), shot: () => sfx.shot() },
  hurtPlayer: (d) => { stats.damage(d, 0.2); hurtEl.style.opacity = '1'; hurtT = 0.5; },
};
const bankAlarm = createBankAlarm(lockupEnv);
/** Folgen des Laden-Überfalls draußen (Passanten, Zeuge, Absperrung, Farbbeutel, Radiomeldung): gameplay/robberyAftermath.ts. */
const aftermath = createRobberyAftermath({
  rnd: () => Math.random(),
  banner, radio: (t) => radio.melde(t),
  alarm: (x, z, r, n) => pedestrians.alarm(x, z, r, n),
  witness: (x, z) => witnessHoldup(x, z, 8),
  cordon: (x, z) => { police.report(x, z, true); },
  spend: (n) => stats.earn(-Math.min(n, stats.money)),
  holdHeat: (h) => wanted.atLeast(h),
  smoke: (x, z, y, c) => particles.smoke(x, z, groundHeight(x, z) + y, c),
  placeName: (x, z) => streetAt(x, z),
});
/** Laden-Überfall als Ablauf: Hände hoch, Kasse leeren (Fortschritt), stiller Alarm, Auszahlung. */
let holdupShop: { key: string; kind: ShopKind } | null = null;
const shopHoldupEnv: Parameters<typeof createShopHoldup>[0] = {
  clerk: () => interior?.data.clerk,
  rnd: Math.random,
  banner,
  crime: (p) => wanted.crime(p),
  alarm: (bank) => {
    if (!interior) return;
    wanted.crime(bank ? 5 : 4.5);
    if (bank) { wanted.atLeast(15); bankAlarm.start(); banner('ALARM · TÜREN ZU · WACHMANN SCHIESST'); }
    police.report(interior.cx, interior.cz, true); // Streifenwagen rückt zum Laden aus und sperrt den Tatort mit Leitkegeln ab
  },
  pay: () => {
    const h = holdupShop; holdupShop = null;
    if (!h) return 0;
    const loot = robberyLoot(h.kind, Math.random());
    stats.earn(loot); progress.holdups++; gainXp(XP.holdup);
    robbedShops.set(h.key, progress.playSeconds);
    if (interior) aftermath.robbed({ x: interior.cx, z: interior.cz, label: interior.name ?? SHOPS[h.kind]?.name ?? 'Laden', loot, bank: h.kind === 'bank', alarmed: !!shopHoldup?.alarmed });
    return loot;
  },
};
/** Tür des Gefängnisses (feste Lage). */
const PRISON_GATE = { x: PRISON_BLOCK.i * CELL + BLOCK / 2, z: PRISON_BLOCK.j * CELL + BLOCK / 2 + 21 };
const PRISON_DOOR = { x: PRISON_BLOCK.i * CELL + BLOCK / 2, z: PRISON_BLOCK.j * CELL + BLOCK / 2 + 5.2 };
const jailer = createJail(lockupEnv, (scene) => {
  enterShop('prison', PRISON_DOOR.x, PRISON_DOOR.z);
  if (!interior) return;
  interior.view = CELL_VIEW;
  yaw = 0; pitch = 0.12;
  const s = scene ? custody?.intake() : null;
  if (s) startCine({ kind: 'jailIn', scene: s, done: () => { yaw = 0; pitch = 0.12; } }); else custody?.lockUp();
});
/** Entlassung: Zellentür, eigene Sachen, Gang durchs Tor (gameplay/custody.ts). */
function releaseScene() {
  const s = testMode ? null : custody?.release();
  if (s) startCine({ kind: 'release', scene: s, done: () => { yaw = 0; pitch = 0.3; heimBonn(); } }); else { leaveShop(); dress('own'); heimBonn(); }
}
/** Wer in Bonn festgenommen wurde, wird nach der Entlassung zur nächsten Bonner Wache gefahren. */
function heimBonn() {
  const o = haftBonn; haftBonn = null; if (!o) return; const von = { x: player.position.x, z: player.position.z }; banner('DIE POLIZEI BRINGT DICH ZURÜCK NACH BONN');
  void bonnGate.arrive(o.x, o.z).then(() => { // wer inzwischen weggelaufen oder eingestiegen ist, bleibt hier
    if (state !== 'playing' || interior || driving || riding || flying || wanted.stars || Math.hypot(player.position.x - von.x, player.position.z - von.z) > 25) return;
    startCine({ kind: 'fade', done: () => { const s = sidewalkPoint(o.x, o.z); player.position.set(s.x, groundHeight(s.x, s.z) + 0.1, s.z); city.update(s.x, s.z, 20); vy = 0; banner('POLIZEIWACHE BONN'); } });
  }).catch(() => {});
}
const startJail = (stars: number, scene = false) => jailer.start(stars, undefined, scene);
/** Haft je Bild: Rundgang des Wärters, Säge in der Hand; nach einem Ausbruch bleibt die Anstaltskleidung an, bis die Fahndung vorbei ist. */
function stepJail(dt: number) {
  const j = jailer.state;
  if (j && interior?.kind === 'prison' && !cineCtl.current) {
    interior.data.prison?.patrol(j.guard.phase, dt);
    custody?.sawing(keys.has('KeyF'), dt);
  } else if (inmate && !j && !cineCtl.current && !wanted.stars) dress('own');
}
/** Restzeit einer geladenen Haft, solange das Innenraum-Modul noch lädt (siehe loadInterior). */
let pendingJail = 0;

const NO_HOLDUP = { active: false, phase: 'idle', progress: 0 };
function interiorHints(dt: number) {
  const scared = (!!shopHoldup && shopHoldup.phase !== 'idle') || !!bankAlarm.state || policeAlarmed;
  interior!.data.prison?.update(dt, player.position.x - interior!.cx);
  interior!.data.update(dt, scared, (!!shopHoldup && shopHoldup.phase !== 'idle') || !!jailer.state);
  if (!interior) return;
  if (jailer.state) return;
  if (burglary?.inside) { burglary.indoor(dt); return; }
  if (shopMenu || !kit) { hintEl.textContent = ''; return; }
  const key = `${Math.round(interior.cx)},${Math.round(interior.cz)}`;
  const lastRob = robbedShops.get(key), emptyTill = lastRob !== undefined && progress.playSeconds - lastRob < ROBBERY_COOLDOWN;
  const { hint, action } = kit.interiorStep({
    kind: interior.kind, lz: player.position.z - interior.cz, lx: player.position.x - interior.cx, pass: !!quests?.pass, gunDown: gunDown(), policeAlarmed, emptyTill,
    holdup: shopHoldup ?? NO_HOLDUP, locked: !!bankAlarm.state, pressedH: pressed.has('KeyH'), pressedE: pressed.has('KeyE'),
  });
  hintEl.textContent = hint;
  switch (action?.type) {
    case 'policeAlarm': // Waffe in der Wache: sofortiger Alarm, Türen verriegelt, der Beamte im Raum schießt (V schlägt ihn nieder)
      policeAlarmed = true; wanted.crime(10); wanted.atLeast(15); police.report(interior.cx, interior.cz); bountyRun?.crimeScene(interior.cx, interior.cz);
      interior.data.clerk?.handsUp(1); interior.data.clerk?.animate(0, 0);
      bankAlarm.start();
      banner('WAFFE GEZOGEN! TÜREN ZU · BEAMTER SCHIESST');
      break;
    case 'holdup': if (!shopHoldup) break; holdupShop = { key, kind: interior.kind }; shopHoldup.start(action.bank); sfx.unlock(); break;
    case 'refuse': banner('DER VERKÄUFER WEIGERT SICH'); break;
    case 'menu': if (interior.kind === 'bounty') { keys.clear(); bountyRun?.openOffice(); break; } shopMenu = interior.kind; homePage = 'main'; homeMsg = ''; keys.clear(); renderShopMenu(); break;
    case 'doorLocked': banner('TÜR VERRIEGELT'); break;
    case 'noPass': banner('DER AUFZUG BRAUCHT EINEN DIENSTAUSWEIS'); break;
    case 'stairs': { const { cx, cz } = interior, k = action.kind; startCine({ kind: 'fade', done: () => enterShop(k, cx, cz, undefined, undefined, true) }); break; }
    case 'lift': {
      const { cx, cz } = interior, { floors } = action;
      setState('pause');
      menus.showChoices('Aufzug', 'Wohin?', floors, (i) => {
        setState('resume');
        startCine({ kind: 'fade', done: () => { sfx.unlock(); enterShop(floors[i].kind, cx, cz, undefined, undefined, true); player.position.set(cx + ROOM.hx - 1.3, INTERIOR_Y, cz + 1); player.rotation.y = -Math.PI / 2; yaw = Math.PI / 2; } }); // aus der Aufzugtür heraus
      }, () => setState('resume'));
      break;
    }
    case 'leave': startCine({ kind: 'fade', done: () => leaveShop() }); break;
  }
}

// Esc: Pause (im Laden schließt Esc zuerst das Menü); M: große Karte
input.onKeyDown((e) => {
  if (e.repeat) return;
  if (e.code === 'Escape') {
    if (state === 'playing') { if (phoneKit?.menu.open) closePhone(); else if (!shopMenu) setState('pause'); } // Esc schließt zuerst das Handy
    else if (state === 'paused' && performance.now() - mouse.lockLostAt > 300) setState('resume'); // nicht dasselbe Esc, das eben den Zeiger freigab
    else if (state === 'map') closeMap();
  } else if (e.code === 'KeyM') {
    if (state === 'playing' && !interior && !shopMenu) openMap('playing');
    else if (state === 'map') closeMap();
  }
});

// Waffenmenü (Tab), Tasten 1 bis 0 und Mausrad: siehe ui/weaponMenu.ts
/** Controller (ui/gamepadDom.ts): erst laden, wenn einer angeschlossen ist. */
const padConnected = () => [...(navigator.getGamepads?.() ?? [])].some((g) => !!g && g.connected !== false);
let padLoad: Promise<void> | null = null;
const loadPad = () => padLoad ??= retryLoad(() => import('./ui/gamepadDom')).then((m) => { gamepad = m.createGamepad(padEnv); gamepad.vibrate = settings.rumble; padEnv.onConnect(); }).catch(() => {});
const padEnv: Parameters<typeof createGamepad>[0] = {
  context: () => (menus.visible ? 'menu' : state === 'map' ? 'map' : state !== 'playing' ? 'menu' : shopMenu ? 'shop' : phoneKit?.menu.open ? 'phone' : quests?.run.dialogue ? 'dialogue' : flying ? 'air' : driving ? 'car' : 'foot'),
  menuRoot: () => menus.el,
  paused: () => state === 'paused',
  onConnect: () => banner('CONTROLLER ERKANNT · MENÜ-TASTE ZEIGT DIE BELEGUNG'),
};
const weaponMenu = createWeaponMenu(loadout, document.getElementById('wmenu')!, () => state === 'playing' && !shopMenu && !quests?.run.dialogue && !interior && !phoneKit?.menu.open, () => state === 'playing');

/** Kaufkontext für Läden (ui/shopContext.ts): frisch pro Kauf, damit Level und Preisfaktor aktuell sind. */
const shopCtx = (m: typeof import('./playKit')) => m.createShopCtx({
  stats, loadout, gear, wanted, police, weather, home, vehicles, aircraft, fleet, owned, blocked: curbBlocked,
  xp: () => progress.xp, progress: () => progress, lastDriven: () => lastDriven, flying: () => flying, interior: () => interior,
  bankAction: (i) => bankAction(i), payFuelDebt: () => (bizRun.owns('kiosk') ? fuel.forgive() : fuel.payDebt()),
  free: (k, i) => perkFree(bizRun.owns, k, i), tuneFactor: () => (bizRun.owns('garage') ? TUNE_DISCOUNT : 1),
  gunFactor: () => quests?.perks.guns ?? 1,
  tipPackage: () => {
    const p = player.position, left = collectibles().filter((c) => !isFound(progress.pkgA, progress.pkgB, c.id)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    if (left) waypoint = { x: left.x, z: left.z };
    return !!left;
  },
  setTimeOfDay: (t) => { timeOfDay = stelleUhr(timeOfDay, t); }, save: () => saveGame(), restyle, dress: (i) => { setOutfit(i); newLookT = NEW_LOOK_TIME; },
  addCanister: () => fuel.addCanister(),
  addOwned: (key, x, z, h) => addOwned(key, x, z, h), addFleet: (k) => fleetMgr.add(k), gainXp: (n) => gainXp(n),
  teleport: (x, z) => { leaveShop(); player.position.set(x, groundHeight(x, z) + 0.1, z); city.update(x, z, 20); vy = 0; },
});

/** Handy (Taste P): Notruf, Taxi, Wagen holen, Bank, Navi (gameplay/phone.ts, ui/phone.ts). */
const phonePos = () => ({ x: driving ? driving.x : player.position.x, z: driving ? driving.z : player.position.z });
const phoneBlock = (): string | null => jailer.state ? 'Dein Handy wurde einkassiert.' : cineCtl.current ? 'Gerade nicht möglich.' : null;
/** Auftrag, den ein Kontakt per SMS vergeben hat (Bonus, Hitze bei heißer Ware). */
let smsJob: JobContact | null = null;
const fishing = createFishing(() => Math.random());
/** Rute, Schnur und Schwimmer; nachgeladen beim ersten Auswerfen. */
let fishGear: import('./gameplay/fishingGear').FishingGear | null = null;
function castLine() {
  const was = fishing.state, { x, z } = player.position, msg = fishing.cast(x, z, waterNear(x, z));
  if (was === 'idle' && fishing.state === 'wait') void Promise.all([import('./gameplay/fishingGear'), loadGear()]).then(([m]) => {
    if (fishing.state === 'idle') return;
    fishGear ??= new m.FishingGear(scene); fishGear.cast(x, z, player.rotation.y, (a, b) => groundHeight(a, b));
    player.rotation.y = fishGear.facing(x, z) ?? player.rotation.y;
  }).catch(() => {});
  return msg;
}
const ambientCrash = createAmbientCrash(seededRng((Date.now() + 7919) % 2147483647));
const blackout = createBlackout(seededRng(Date.now() % 2147483647), powerGrid);
/** Wasser (Meer) höchstens 12 m um den Punkt. */
function waterNear(x: number, z: number) {
  for (let a = 0; a < 16; a++) { const r = a < 8 ? 6 : 12, an = a * Math.PI / 4; if (terrainHeight(x + Math.cos(an) * r, z + Math.sin(an) * r) < SEA_LEVEL - 0.2) return true; }
  return false;
}
const statNow = () => kit?.statRows(progress, stats.money, stats.earned, missions.completed + questState().story + questState().side, { earned: bizRun.biz.earned, defended: bizRun.biz.defended, owned: bizRun.biz.owned.length }, completionNow()) ?? [];
/** Das Handy (ui/phoneKit.ts) wird nach dem Start nachgeladen; bis dahin tut Taste P nichts. */
let phoneKit = null as PhoneKit | null;
const phoneReady = retryLoad(() => import('./ui/phoneKit')).then((mod) => { phoneKit = mod.createPhoneKit({
  stats, wanted, dispatch, vehicles, owned, city, missions, progress, playerStart: PLAYER_START,
  home: () => home, pos: phonePos, blocked: phoneBlock, indoors: () => !!interior, driving: () => driving, riding: () => !!riding,
  lastDriven: () => lastDriven, hotCar: (v) => !!plates?.level(v), questBusy: () => questBusy, waypoint: () => waypoint, setWaypoint: (w) => { waypoint = w; },
  funk: () => bonnGate.funk?.handy() ?? null, licence: () => bonnGate.kontrolle?.recht ? bonnGate.kontrolle.text(progress.playSeconds) : null,
  setSmsJob: (c) => { smsJob = c; },
  freeTaxi: () => bizRun.owns('office'),
  photo: () => {
    camera.getWorldDirection(camDir);
    const me = driving ? { x: driving.x, z: driving.z } : player.position;
    const back = Math.hypot(camera.position.x - me.x, camera.position.z - me.z);
    const r = album.shoot({ x: camera.position.x, y: camera.position.y, z: camera.position.z, dx: camDir.x, dy: camDir.y, dz: camDir.z, back }, wildlife?.list ?? [], progress.photoMask);
    progress.photoMask = r.mask;
    if (r.pay) stats.earn(r.pay);
    flashPhoto();
    snapped = true; // zählt auch für einen Fotoauftrag
    return r.text;
  },
  clock: () => formatClock(timeOfDay), banner, flash: () => flashPhoto(), ding: () => sfx.click(), earned: () => bizRun.biz.earned,
  figure: () => (driving || riding || swimming || flying ? null : playerHuman), winter: () => jahreszeit() === WINTER, weather, timeOfDay: () => timeOfDay, radio, statRows: () => statNow(),
  photoHint: () => `Tierfotos ${photoCount(progress.photoMask)}/${PHOTO_KINDS.length}`,
  fish: castLine,
  fishHint: () => `Arten ${fishCount(progress.fishMask)}/${FISH.length}`,
  achievements: () => achRows(progress),
  goals: () => { rollDay(progress); return goalViews(progress).map((v) => ({ label: v.def.text, hint: v.claimed ? `erledigt +${money(v.def.reward)}` : `${Math.min(v.have, v.def.target)} / ${v.def.target} · ${money(v.def.reward)}` })); },
  taxiRide: (x, z, fare) => {
    closePhone();
    const los = () => startCine({ kind: 'fade', done: () => {
      stats.earn(-fare);
      const s = inBonn(x, z) && city.pushOutCircle(x, z, 0.5) ? sidewalkPoint(x, z) : { x, z }; // Ziel im Haus: auf dem Gehweg davor
      player.position.set(s.x, groundHeight(s.x, s.z) + 0.1, s.z); city.update(s.x, s.z, 20); vy = 0;
      waypoint = null;
      banner(`TAXI ANGEKOMMEN  -${money(fare)}`);
    } });
    if (inBonn(x, z)) void bonnGate.arrive(x, z).then(los); else los(); // Fahrt nach Bonn: vorher laden
  },
}); }).catch((e: unknown) => console.error(e));
/** Blitz beim Foto: kurzes weißes Aufleuchten über dem Bild. */
function flashPhoto() { flashEl.style.transition = 'none'; flashEl.style.opacity = '0.7'; void flashEl.offsetWidth; flashEl.style.transition = 'opacity .35s'; flashEl.style.opacity = '0'; setTimeout(() => { flashEl.style.transition = 'none'; }, 400); }
const closePhone = () => phoneKit?.close();
input.onKeyDown((e) => {
  if (!phoneKit) return;
  const { menu, view } = phoneKit;
  if (e.code === 'KeyP' && !e.repeat) {
    if (menu.open) { closePhone(); return; }
    if (state !== 'playing' || shopMenu) return;
    const bl = phoneBlock(); if (bl) { banner(bl); return; }
    menu.show(); view.render();
    return;
  }
  if (!menu.open) return;
  if (state !== 'playing' || shopMenu) { closePhone(); return; }
  if (/^Digit[1-9]$/.test(e.code)) { menu.choose(Number(e.code.slice(5))); view.render(); }
  else if (e.code === 'Backspace') { e.preventDefault(); menu.back(); view.render(); }
});

/** Nummer des gewählten Postens im Ladenmenü: 1 bis 9, 0 = 10, mit Umschalt +10. */
const shopKey = (e: { code: string; shiftKey?: boolean }) => (Number(e.code.slice(5)) || 10) + (e.shiftKey ? 10 : 0);
// Während das Ladenmenü offen ist, stehen Figur und Kamera still; Tasten 1/2 kaufen
input.onKeyDown((e) => {
  if (!shopMenu) return;
  if (shopMenu === 'home') {
    if (e.code === 'KeyE' || e.code === 'Escape') { if (homePage === 'main') { shopMenu = null; saveGame(); } else homePage = 'main'; homeMsg = ''; renderShopMenu(); }
    else if (/^Digit[1-9]$/.test(e.code)) {
      const it = homeItemsNow()[Number(e.code.slice(5)) - 1];
      const r = it ? it.run() : undefined;
      renderShopMenu(typeof r === 'string' ? r : '');
    }
    input.consume(e.code);
    return;
  }
  if (e.code === 'KeyE' || e.code === 'Escape') { shopMenu = null; renderShopMenu(); }
  else if (shopMenu === 'hospital' && interior && (e.code === 'Digit4' || e.code === 'Digit5') && medics.patientsAt(interior.cx, interior.cz).length) {
    renderShopMenu(takePatient(e.code === 'Digit5'));
  }
  else if (/^Digit[0-9]$/.test(e.code) && shopKey(e) <= SHOPS[shopMenu].items.length) { // Taste 0 = zehnter Artikel, Umschalt + Ziffer = Artikel 11 bis 20
    const r = kit ? kit.buy(shopMenu, shopKey(e) - 1, shopCtx(kit)) : { ok: false, msg: 'Einen Moment, die Kasse startet noch.' };
    renderShopMenu(r.msg);
  } else if (/^Digit[0-9]$/.test(e.code)) { // Unternehmen: Posten nach den Artikeln
    const it = bizItemsNow()[shopKey(e) - 1 - SHOPS[shopMenu].items.length];
    if (it) { renderShopMenu(it.run()); saveGame(); }
  }
  input.consume(e.code);
});

/** Höchstverlust bei Tod oder Festnahme, gestaffelt nach Level (siehe `penaltyCap`). */
const capFor = (busted: boolean) => penaltyCap(levelOf(progress.xp), busted);

/** Anteil und Obergrenze des Geldverlusts: Schwierigkeitsgrad, dann Segen. */
function lossTerms(busted: boolean, penalty: number) {
  const f = DIFFICULTIES[settings.difficulty].loss;
  return blessedTerms(progress, penalty * f, capFor(busted) * f);
}

/** Angekündigter Geldverlust auf dem Todes- bzw. Festnahmebildschirm. */
function previewLoss(busted: boolean, penalty: number) {
  const t = lossTerms(busted, penalty);
  return penaltyPreview(stats.money, t.penalty, t.cap, PENALTY_KEEP);
}

/** Mindestreserve der Pistole nach dem Aufwachen (zwei Magazine). */
const RESPAWN_PISTOL_RESERVE = 24;

/** Aufwachpunkt nach dem Tod: in Bonn ohne eigene Wohnung dort auf dem Gehweg vor dem nächsten Krankenhaus, sonst vor der Tür der Immobilie, die als Respawn-Punkt gewählt ist. */
function wakeSpot() {
  const o = driving ?? player.position; if (inBonn(o.x, o.z) && bonnTown.walk && !PROPERTIES[home.respawn]?.bonn) { const k = naechsterOrt(KLINIKEN, o.x, o.z); return sidewalkPoint(k.x, k.z); }
  const d = propertyPos(home.respawn in PROPERTIES ? home.respawn : 'home').door;
  return { x: d.x + d.nx * 1.8, z: d.z + d.nz * 1.8 };
}

/** In Bonn festgenommen: Wache, zu der es nach der Entlassung zurückgeht. */
let haftBonn: { x: number; z: number } | null = null;
function respawnPlayer(text: string, penalty: number) {
  cancelCine();
  aftermath.reset(); burglary?.reset();
  bountyRun?.caught();
  bountySave = undefined;
  airOps?.abort();
  const ort = driving ?? player.position, inB = inBonn(ort.x, ort.z), w = wakeSpot(); // vor `leaveShop`, das den Spieler versetzt
  leaveShop();
  const starsBefore = wanted.stars;
  const busted = text === 'FESTGENOMMEN';
  haftBonn = busted && inB ? naechsterOrt(WACHEN, ort.x, ort.z) : null;
  const terms = lossTerms(busted, penalty);
  const loss = stats.penalty(terms.penalty, terms.cap, PENALTY_KEEP);
  progress.blessed = 0;
  const taken = busted ? loadout.confiscate() : 0; // Festnahme: Waffen eingezogen (Lager zu Hause bleibt)
  stats.respawn();
  if (!busted && loadout.owned.has('pistol')) { const a = loadout.ammo.pistol; a.reserve = Math.max(a.reserve, RESPAWN_PISTOL_RESERVE); } // nach dem Tod nicht waffenlos
  wanted.clear(); plates?.clear(); // samt offener Meldungen (Kamera-Auswertung, Zeugen)
  police.clear();
  pedestrians.cancelReports(); // telefonierende Zeugen melden nach dem Tod nichts mehr
  grenades.clear(); bullets.clear(); // nichts, was noch fliegt, zählt als neue Tat
  if (missions.fail()) { banner('MISSION GESCHEITERT'); smsJob = null; }
  quests?.fail(); // Gespräch und laufende Aufträge enden mit Tod oder Haft
  quests?.run.run(heistDir?.fail() ?? []);
  if (driving) { driving = null; }
  if (flying) { flying.reset(); flying = null; }
  riding = null;
  player.visible = true;
  { // Aufwachen vor der Tür der Immobilie, die als Respawn-Punkt gewählt ist, oder vor dem Krankenhaus
    player.position.set(w.x, groundHeight(w.x, w.z), w.z);
    player.rotation.y = -Math.PI / 2; yaw = Math.PI / 2; // zur Tür gedreht, Kamera auf der Straßenseite
  }
  vy = 0;
  banner(`${text}  -${money(loss)}${taken > 0 ? ' · WAFFEN EINGEZOGEN' : ''}`);
  if (busted && !testMode) startJail(starsBefore, true);
  else if (!testMode) { playerHuman.fall(1); startCine({ kind: 'wake', done: () => {} }); } // wacht vor der Tür auf
}

// ---------------------------------------------------------------- Kampf und Trefferkörper

const isStoryVehicle = (v: Vehicle) => [...storyVehicles.values()].includes(v);

/** Trefferanzeige in der Bildmitte; bei einem Abschuss länger. */
function hitMarker(kill: boolean) {
  hitmarkEl.style.opacity = '1';
  hitmarkT = kill ? 0.4 : 0.18;
}

function damageVehicle(v: Vehicle, amount: number) {
  if (v === driving) amount *= DIFFICULTIES[settings.difficulty].damage;
  if (v.damage(amount)) explode(v);
}

/** Geschosse, Treffer, Zielhilfe, Hörweite (combat/bulletWiring.ts). */
type Kit = typeof import('./playKit');
let gunplay: { shots: ReturnType<Kit['createBulletHits']>; fire: ReturnType<Kit['createPlayerFire']> } | null = null;
const bulletEnv: Parameters<Kit['createBulletHits']>[0] = {
  bullets, city, vehicles, pedestrians, police, particles, sfx, wanted, stats,
  player: () => player, driving: () => driving, indoors: () => !!interior, playerHeight: () => (parkour?.hocke ? 1 : isCrouched() ? CROUCH_HEIGHT : HUMAN.height),
  isStoryVehicle, damageVehicle, hitMarker, hurtFlash: (t) => { hurtEl.style.opacity = '1'; hurtT = t; }, onKill,
  shake: (n) => { shakeT = n; },
  cameraHeads: () => camHeads,
  cover: (b) => (flying?.armor ? 0.2 : !driving && parkour?.deckung.schuetzt(b.vx, b.vz) ? 0 : 1),
  impact: (x, y, z, wall, floor, dmg) => gunFx?.impact(x, y, z, wall, floor, dmg > 60 ? 1.5 : dmg < 13 ? 0.75 : 1),
  shotAt: (x, y, z, m) => buildingFire?.shotAt(x, y, z, m),
  foes: () => allFoes(), onBlast: (x, z) => powerWorks?.blast(x, z), air: () => airTargets(),
  marks: () => [...(airOps?.marks() ?? []), ...(powerWorks?.marks() ?? [])], sanctioned: (x, z) => !!airOps?.sanctioned(x, z),
  onCameraHit: (id) => { // Kamera zerschossen: fällt bis zum Ersatz aus, Gehäuse klappt herunter
    camOff.set(id, CAM_REPAIR);
    refreshCams(player.position.x, player.position.z);
    if (camBannerT <= 0) { camBannerT = 4; banner('KAMERA AUSGESCHALTET'); }
  },
};
const blood = (x: number, y: number, z: number) => gunplay?.shots.blood(x, y, z);
const explodeGrenade = (x: number, y: number, z: number, byPlayer?: boolean) => gunplay?.shots.explosion(x, y, z, byPlayer);

/** Abschießbare Flieger: Polizei- und Armeehubschrauber sowie Verkehrsmaschinen am Flughafen (combat/airTarget.ts). */
function airTargets(): AirTarget[] {
  const out: AirTarget[] = airTraffic?.targets() ?? [];
  for (const [h, kind] of [[police.heli, 'police'], [police.armyHeli, 'army']] as const) {
    if (h && h.alive) out.push({ x: h.x, y: h.y, z: h.z, r: 3.2, h: 2.2, kind, down: h.crashing, hit: (d) => h.damage(d) });
  }
  return out;
}
/** Abgestürzter Flieger schlägt auf: Feuerball und Druckwelle (keine zusätzliche Fahndung, der Abschuss zählte schon). */
function crashBoom(x: number, y: number, z: number) {
  const gy = groundHeight(x, z, y);
  particles.fireball(x, gy + 1, z, 3.2);
  explodeGrenade(x, gy + 0.5, z, false);
  shakeT = Math.max(shakeT, 0.6);
}
police.onHeliCrash.push((x, y, z) => crashBoom(x, y, z));

/** Patronenhülsen und Einschusslöcher (combat/gunFx.ts, nachgeladen). */
let gunFx = null as import('./combat/gunFx').GunFx | null;
const gunFxReady = retryLoad(() => import('./combat/gunFx')).then((m) => { gunFx = m.createGunFx(scene, groundHeight); });
void gunFxReady.catch(() => {});

/** Schießen des Spielers: Waffe, Arm im Auto, Granate, Panzerkanone, Fadenkreuz (combat/playerFire.ts). */
const kitReady = kitLoad.then((m) => {
  kit = m;
  const shots = m.createBulletHits(bulletEnv), { aimAssist, crosshairAssist, crosshairPoint, shotHeard } = shots;
  police.onOfficerFire.push(shots.officerFire);
  police.onHeliFire.push(shots.heliFire);
  gunplay = { shots, fire: m.createPlayerFire({
  camera, scene, bullets, grenades, particles, sfx, pedestrians, loadout, city, vehicles,
  sleeve: () => ownLook.shirt,
  player: () => player, driving: () => driving, indoors: () => !!interior, gunDown, triggerDown, carAim: carAiming, yaw: () => yaw,
  aimAssist, crosshairAssist, crosshairPoint, shotHeard,
  crouched: isCrouched, aimed: () => mouse.aim, kick: (k) => playerHuman.kick(k),
  casing: (id, x, y, z, fx, fz) => gunFx?.casing(id, x, y, z, fx, fz),
  onShot: (crime, muffled) => { progress.shots++; police.unterFeuer = 8; quests?.actors.noise(player.position.x, player.position.z, muffled); if (crime > 0 && !bizRun.selfDefense(player.position.x, player.position.z) && !bountyRun?.selfDefense(player.position.x, player.position.z) && !streetRun?.selfDefense(player.position.x, player.position.z) && !quests?.actors.selfDefense(player.position.x, player.position.z)) wanted.offense(crime, { r: muffled ? 14 : 70, heard: true, max: SHOT_HEAT_MAX }); }, // Notwehr am eigenen Laden
  noteShot: (x, z) => stalls?.noteShot(x, z),
  crime: (n) => { wanted.offense(n, { r: 40 }); },
  recoil: (t) => { recoilT = t; },
  shake: (t) => { shakeT = Math.max(shakeT, t); },
  shell: (sh) => shells.push(sh),
  }) };
}).catch(() => {});

/**
 * Nahkampf (V): Fausthieb-Kombination (Gerade, Gerade, Tritt mit Niederschlag) oder Schläger.
 * Trifft den nächsten Menschen im Halbkreis (±60°) in Reichweite; der Spieler setzt dabei leicht nach.
 */
/** Alle Figuren außer Passanten und Polizei, die man treffen kann. */
function allFoes(): Foe[] { return [...bizRun.foes(), ...(bountyRun?.foes() ?? []), ...(streetRun?.foes() ?? []), ...(powerWorks?.foes() ?? []), ...(quests?.actors.foes() ?? []), ...(fahrkarten?.foes() ?? [])]; }
/** Jemand wurde umgefahren. */
function ranOver(x: number, y: number, z: number, v: Vehicle) { blood(x, y + 1.1, z); sfx.crash(v === driving ? 6 : 3); if (v === driving) hitMarker(true); }
function melee() {
  const strike = combo.next(combatTime, loadout.bat);
  meleeVar = strike.variant;
  meleeCd = strike.cooldown;
  const fx = Math.sin(player.rotation.y), fz = Math.cos(player.rotation.y);
  type Target = { kind: 'ped'; p: Ped; x: number; z: number } | { kind: 'officer'; o: Officer; x: number; z: number } | { kind: 'foe'; f: Foe; x: number; z: number };
  const cands: Target[] = [];
  for (const p of pedestrians.peds) if (p.state === 'walk' && Math.abs(p.human.group.position.y - player.position.y) < 2) cands.push({ kind: 'ped', p, x: p.x, z: p.z });
  for (const o of police.officers) if (o.state === 'run') cands.push({ kind: 'officer', o, x: o.x, z: o.z });
  for (const f of allFoes()) cands.push({ kind: 'foe', f, x: f.x, z: f.z });
  const t = pickMeleeTarget(player.position.x, player.position.z, player.rotation.y, strike.reach, cands);
  sfx.crash(t ? (strike.variant === 2 || loadout.bat ? 9 : 5) : 2);
  if (!t) return;
  player.position.x += fx * 0.3; player.position.z += fz * 0.3; // Ausfallschritt
  if (t.kind === 'foe') {
    const res = t.f.hit(strike.damage);
    blood(t.f.x, t.f.feetY + 1.3, t.f.z); hitMarker(res === 'killed');
  } else if (t.kind === 'ped') {
    const res = pedestrians.damage(t.p, strike.damage, fx, fz, { stun: strike.stun, knock: strike.knock, anger: 0.4 });
    blood(t.p.x, t.p.human.group.position.y + 1.3, t.p.z); hitMarker(res === 'killed' || strike.stun > 0);
    wanted.offense(res === 'killed' ? 1.5 : 0.8, { x: t.p.x, z: t.p.z, r: 30 });
    if (res === 'killed') { stats.earn(10); onKill('ped', t.p.x, t.p.z); }
  } else {
    const res = police.damageOfficer(t.o, strike.damage, { stun: strike.stun });
    blood(t.o.x, 1.3, t.o.z); hitMarker(res === 'killed' || strike.stun > 0);
    if (res === 'killed') wanted.crime(COP_KILL_HEAT);
    if (res === 'killed') { stats.earn(50); loadout.addAmmo('pistol', 8); onKill('cop', t.o.x, t.o.z); }
  }
}

/** Waffe in der Hand je nach Zustand: gewählte Waffe, beim Schlag mit Schläger der Schläger, im Auto nichts. */
let heldKey: string | null | undefined;
function updateHeld() {
  if (cineCtl.current?.scene) { heldKey = undefined; return; } // Festnahme und Haft: die Szene bestimmt, was die Figur hält
  let want: HeldId | null = null;
  if (!driving && (!interior || range.active) && !swimming && !phoneKit?.menu.open) want = meleeT > 0 && loadout.bat ? 'bat' : loadout.current;
  if (fishGear?.active) { heldKey = undefined; playerHuman.setAim(false); return; } // Angel in der Hand
  const mods = want && want !== 'bat' ? loadout.mods[want] : undefined, key = want && want + (mods ?? '');
  if (key !== heldKey) { heldKey = key; playerHuman.hold(want ? heldModel(want, mods) : null); }
  playerHuman.reload(!driving && !interior && loadout.reloading ? 1 - loadout.reloadT / WEAPONS[loadout.current].reload : 0);
  playerHuman.setAim(!driving && (!interior || range.active) && gunDown() && loadout.current !== 'grenade', AIM_POSES[loadout.current]);
}

/** Trefferkörper sichtbar machen (F4): Fahrzeug-Quader, Zylinder für Figuren und Hindernisse, Gebäudekästen. */
// Polizisten schießen echte Geschosse: Streuung wächst mit der Entfernung, wer in Bewegung ist, wird seltener getroffen
/** Panzergranaten im Flug: schlagen nach der Flugzeit am Zielpunkt ein (Ausweichen möglich). */
const shells: { t: number; x: number; z: number; y?: number; byPlayer?: boolean }[] = [];
createPoliceEvents(police, {
  cineActive: () => !!cineCtl.current, testMode: () => testMode, arrestScene: (face) => custody?.arrest(face) ?? null, outdoors: () => !flying && !interior && state === 'playing',
  driving: () => driving, riding: () => !!riding, inside: () => !!interior, playing: () => state === 'playing',
  player, stars: () => wanted.stars, leaveVehicle: () => { driving = null; },
  alight: () => {
    if (!flying) return;
    const a = flying, x = a.x + Math.cos(a.heading) * 3.5, z = a.z - Math.sin(a.heading) * 3.5;
    player.position.set(x, groundHeight(x, z, a.y), z);
    a.speed = 0; flying = null; player.visible = true; mouse.dragging = false;
  },
  startCine, busted: () => triggerDeath('FESTGENOMMEN', BUST_PENALTY), banner, sfx,
  sparks: (x, y, z, n) => particles.sparks(x, y, z, n),
  fireShell: (x, y, z, dx, dy, dz, speed, life) => bullets.fire(x, y, z, dx, dy, dz, speed, 0, 'enemy', life),
  shell: (sh) => shells.push(sh),
  wanted, hurt: (dmg, share, flash) => { stats.damage(dmg, share); hurtEl.style.opacity = '1'; hurtT = flash; },
  earn: (n) => stats.earn(n), onKill,
});

/** Kamera des Handys oder Taste E bei einem Fotoauftrag: gilt für das laufende Bild. */
let snapped = false;
/** Ist (x, z) höchstens `dist` m vom Spieler entfernt, im Bild und nicht verdeckt? */
function photoShows(x: number, z: number, dist: number) {
  const me = driving ? { x: driving.x, z: driving.z } : player.position;
  if (!(snapped || pressed.has('KeyE')) || interior || state !== 'playing' || Math.hypot(x - me.x, z - me.z) > dist) return false;
  camera.getWorldDirection(camDir);
  const dx = x - camera.position.x, dz = z - camera.position.z, d = Math.hypot(dx, dz) || 1, l = Math.hypot(camDir.x, camDir.z) || 1;
  if ((dx * camDir.x + dz * camDir.z) / (d * l) < 0.9 || !police.copLos!(me.x, me.z, x, z)) { banner('NICHT IM BILD'); return false; }
  if (!snapped) flashPhoto();
  return true;
}
/** Freie Sicht zu Fuß: Häuser, Autostapel, Mauern und (geduckt) Wagen verdecken; vom Auge zur Brust, geduckt tiefer. */
function clearView(ax: number, az: number, bx: number, bz: number) {
  if (interior || !police.copLos!(ax, az, bx, bz)) return false; // der Innenraum liegt unter der Stadt an derselben Stelle
  const ay = groundHeight(ax, az) + 1.6, by = groundHeight(bx, bz) + (isCrouched() && !driving ? 0.8 : 1.35), d = Math.hypot(bx - ax, by - ay, bz - az) || 1;
  return !city.rayHit({ ox: ax, oy: ay, oz: az, dx: (bx - ax) / d, dy: (by - ay) / d, dz: (bz - az) / d }, d - 0.6);
}
const questsReady = retryLoad(() => import('./gameplay/quests')).then((m) => { quests = m.createQuests({
  saved: questSaved, side: { doorOf: (id) => propertyPos(id).door, PIER_X, PIER_Z, PIER_LEN }, scene, marker: questMarker, shutter: photoShows,
  melde: (t) => radio.melde(t),
  actorEnv: {
    scene, vehicles, world: city, player: () => (driving ? driving.group.position : player.position), playerCar: () => driving, crouched: isCrouched, groundHeight,
    blocked: (x, z) => !!city.pushOutCircle(x, z, 0.45), sees: clearView,
    canBeShot: () => state === 'playing' && !interior && !jailer.state && !flying && !riding && !stats.dead && !quests?.run.dialogue,
    hurt: (dmg) => { stats.damage(dmg, 0.3); hurtEl.style.opacity = '1'; hurtT = 0.3; },
    shot: (x, y, z, w) => { sfx.shot(w); particles.sparks(x, y, z, 3); pedestrians.alarm(x, z, 40, 4); }, sparks: (x, y, z, n) => particles.sparks(x, y, z, n),
    banner, xp: (n) => gainXp(n), ranOver, rnd: Math.random,
  },
  heist: () => heistDir, loadHeist: () => { void loadHeist().catch(() => {}); }, mapTargets, storyEl: { get textContent() { return storyEl.textContent; }, set textContent(t) { storyEl.textContent = gamepad?.active ? gamepad.localize(t ?? '') : localizeKeys(t ?? '', bindings); } },
  missionActive: () => missions.phase === 'active', driving: () => driving, flying: () => flying, interiorKind: () => interior ? interior.kind : null,
  stars: () => wanted.stars, groundHeight, setQuestBusy: (b) => { questBusy = b; },
  exec: {
    scene, vehicles, storyVehicles,
    reward: (amount) => { stats.earn(amount); gainXp(xpForReward(amount)); },
    crime: (amount) => wanted.crime(amount),
    banner: (text) => banner(text),
    route: (x, z) => { waypoint = { x, z }; },
    bounty: (n) => bountyRun?.place(n), effekt: (id) => raubEffekt?.(id),
    driving: () => driving,
    dismount: (x, z) => { player.position.set(x, 0, z); player.visible = true; driving = null; },
    choose: (title, text, options, onPick) => {
      if (state === 'playing') setState('pause');
      menus.showChoices(title, text, [...options], (i) => { if (state === 'paused') setState('resume'); onPick(i); });
    },
  },
  ui: {
    line: (who, text) => { dialogWho.textContent = who; dialogText.textContent = text; dialogEl.style.display = 'block'; },
    hide: () => { dialogEl.style.display = 'none'; },
    talking: (on) => { document.body.classList.toggle('talking', on); },
  },
  keys, onKeyDown: (h) => input.onKeyDown(h), consume: (c) => input.consume(c),
  playing: () => state === 'playing', phoneOpen: () => !!phoneKit?.menu.open,
}); });
void questsReady.catch((e: unknown) => { console.error(e); banner('Story nicht geladen: Seite neu laden'); }); // sonst ruht die Geschichte still

const taxiPassenger = new TaxiPassenger(passenger, (x, z) => groundHeight(x, z));
const missionRun = createMissionRun({
  missions, race, city, taxiJob, taxiPassenger, passenger, marker, taxiMarker, mapTargets, wanted, police, stats, progress, missionEl, storyEl, groundHeight,
  driving: () => driving, interior: () => !!interior, questBusy: () => questBusy, smsJob: () => smsJob, setSmsJob: (j) => { smsJob = j; },
  taxiDuty: () => taxiDuty, setTaxiDuty: (on) => { taxiDuty = on; }, ownsOffice: () => bizRun.owns('office'), gainXp, banner,
});
const updateMissions = missionRun.updateMissions, updateTaxi = missionRun.updateTaxi;

// ---------------------------------------------------------------- Einsatzfahrten im Dienstwagen (J)
/**
 * Unternehmen (gameplay/business.ts, businessWiring.ts): Kasse, Lieferengpass, Überfall auf den eigenen Laden. Nachgeladen (spart
 * rund 20 kB im Start-Bundle): bis dahin ist `bizRun` leer, ein Spielstand wartet in `bizSave`; statisch nur `import type`.
 */
const bizShell = createBusinessShell();
const bizReady = retryLoad(() => Promise.all([import('./gameplay/businessWiring'), import('./gameplay/business')])).then(([w, b]) => {
  bizShell.attach(w.createBusiness({
  scene, marker: questMarker(0x4cff8a), groundHeight: (x, z) => groundHeight(x, z, 0),
  player: () => (driving ? { x: driving.x, z: driving.z } : player.position), platz: (x, z) => { const p = city.pushOutCircle(x, z, 0.5); return p ? { x: x + p.x, z: z + p.z } : { x, z }; },
  stars: () => wanted.stars, dead: () => stats.dead, canBeShot: () => !interior && !jailer.state && cineCtl.current?.kind !== 'bust',
  hurt: (dmg) => { stats.damage(dmg, 0.3); hurtEl.style.opacity = '1'; hurtT = 0.3; },
  sparks: (x, y, z, n) => particles.sparks(x, y, z, n), sfxShot: () => sfx.shot('pistol'),
  alarm: (x, z) => pedestrians.alarm(x, z, 40, 8), banner,
  earn: (n) => stats.earn(n), xp: (n) => gainXp(n), rnd: () => Math.random(),
  targets: mapTargets,
  goalLine: (t) => { if (missions.phase !== 'active' && !taxiJob.target) missionEl.textContent = t; },
}), (x) => b.Business.parse(x));
});
const bizRun = bizShell.run;
function updateBusiness(dt: number) {
  traffic.jewelChance = bizRun.owns('jewelry') ? 0.04 : 0.12;
  if (bizRun.owns('kiosk') && fuel.debt > 0) fuel.forgive(); // Inhaber tankt gratis
  bizRun.update(dt);
  bountyRun?.update(dt);
  airOps?.update(dt);
  streetRun?.update(dt);
}
/** Unternehmensposten im offenen Menü: am eigenen bzw. käuflichen Laden, beim Makler die Übersicht. */
function bizItemsNow(kind: ShopKind | null = shopMenu) {
  if (!kind || !interior) return [];
  if (kind === 'realtor') return bizRun.overviewItems((x, z) => { waypoint = { x, z }; });
  return bizRun.shopItems(kind, interior.cx, interior.cz, () => stats.money, (n) => { stats.money -= n; });
}
/** Kopfgeld (gameplay/bountyWiring.ts): nachgeladen; ein gespeicherter Stand wartet bis dahin in `bountySave`. */
/** Einsätze der Militärflugzeuge (nachgeladen); bis dahin bleibt der Rekord aus dem Spielstand in `airSave`. */
let airOps = null as AirOps | null, airSave: unknown;
void retryLoad(() => import('./gameplay/airMissionWiring')).then((mod) => {
  airOps = mod.createAirOps({
    scene, vehicles, bullets, groundHeight: (x, z) => groundHeight(x, z, 0),
    aircraft: () => (flying?.armor ? flying : null), playing: () => state === 'playing', pressed: (code) => pressed.has(code),
    choose: (title, sub, options, onPick, onCancel) => { keys.clear(); if (state === 'playing') setState('pause'); menus.showChoices(title, sub, options, onPick, onCancel); },
    closeChoice: () => { if (state === 'paused') setState('resume'); },
    banner, earn: (n) => { stats.earn(n); saveGame(); }, sound: () => sfx.shot('smg'),
    hurt: (n) => { stats.damage(n, 0.5); hurtEl.style.opacity = '1'; hurtT = 0.3; shakeT = Math.max(shakeT, 0.15); },
    pardon: () => { if (wanted.stars > 2 || wanted.lethal) return false; wanted.clear(); police.clear(); return true; },
    clearance: (on) => { police.clearance = on; },
  }, airSave);
});
const inCityAt = (x: number, z: number) => isCityChunk(Math.floor(x / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE)) || (inBonn(x, z) && !!bonnTown.walk);
/** Zufallsereignisse auf der Straße (gameplay/streetEvents.ts): nachgeladen. */
let streetRun = null as StreetEvents | null;
void retryLoad(() => import('./gameplay/streetEvents')).then((mod) => {
  streetRun = mod.createStreetEvents({
    scene, vehicles, isPlayerCar: (v) => v === driving,
    player: () => (driving ? { x: driving.x, z: driving.z } : player.position), onFoot: () => !driving && !riding && !flying,
    // im Testmodus (?manual) nur auf Befehl (`__game.streetEvents.start()`), sonst stören sie die Szenarien
    allowed: () => !manualTime && state === 'playing' && !interior && !jailer.state && !flying && !riding && !wanted.stars && !stats.dead && !questBusy && missions.phase !== 'active' && !taxiJob.target
      && inCityAt(driving ? driving.x : player.position.x, driving ? driving.z : player.position.z),
    inCity: inCityAt, groundHeight: (x, z) => groundHeight(x, z, 0), blocked: (x, z, r) => !!city.pushOutCircle(x, z, r),
    sidewalk: sidewalkPoint,
    parking: (x, z) => inBonn(x, z) ? parkedCars.platzFrei(x, z, 45, city) : freeParkingSpot(x, z, (sx, sz) => !vehicles.some((v) => Math.hypot(v.x - sx, v.z - sz) < 7), (bx, bz, r) => !!city.pushOutCircle(bx, bz, r)),
    holdingUse: () => keys.has('KeyE'), banner, earn: (n) => stats.earn(n), xp: (n) => gainXp(n),
    alarm: (x, z) => pedestrians.alarm(x, z, 25, 5), rnd: () => Math.random(), targets: mapTargets,
    goalLine: (t) => { missionEl.textContent = t; },
  });
}).catch((e: unknown) => console.error(e));
let bountyRun = null as BountyRun | null, bountySave: unknown;
/** Fahndung nach dem Wagen (gameplay/plateWiring.ts, Regeln in plateWatch.ts): nachgeladen, bis dahin merkt sich niemand Kennzeichen. */
let plates: import('./gameplay/plateWiring').PlateRun | null = null;
const platesReady = retryLoad(() => import('./gameplay/plateWiring')).then((m) => { plates = m.createPlateWatch({
  wanted, police, driving: () => driving, exempt: (v) => isStoryVehicle(v) || dutyRun.owns(v) || questBusy || race.active,
  camera: (x, z) => !!cameraSeeing(camList, x, z, police.copLos!, camBroken), hidden: () => police.playerHidden || !!interior,
  banner, message: (from, text) => phoneKit?.inbox.add(from, text), el: document.getElementById('watch')!,
}); }).catch(() => {});
wanted.onReported.push((x, z, by) => plates?.reported(x, z, by));
void retryLoad(() => import('./gameplay/bountyWiring')).then((mod) => {
  bountyRun = mod.createBounty({
    scene, vehicles, world: city, groundHeight: (x, z, y) => groundHeight(x, z, y ?? 0), witnesses: pedestrians,
    player: () => (driving ? { x: driving.x, z: driving.z } : player.position), isPlayerCar: (v) => v === driving, banner,
    stars: () => wanted.stars, canBeShot: () => state === 'playing' && !interior && !jailer.state && !flying && !riding,
    hurt: (dmg) => { stats.damage(dmg, 0.3); hurtEl.style.opacity = '1'; hurtT = 0.3; },
    shot: (x, z) => { sfx.shot('pistol'); particles.sparks(x, groundHeight(x, z, 0) + 1.35, z, 3); },
    blocked: (x, z) => !!city.pushOutCircle(x, z, 0.5) || (inBonn(x, z) && bonnWasser(x, z) !== null), inBonn: (x, z) => inBonn(x, z) && !!bonnTown.map && !!bonnTown.spot,
    strasse: (x, z) => { for (let i = 0; i < 12; i++) { const q = bonnTown.spot!(bonnTown.map!, x, z, 110, 190, Math.random); if (!q) continue; const s = sidewalkPoint(q.x, q.z); if (!city.pushOutCircle(s.x, s.z, 0.5) && bonnWasser(s.x, s.z) === null) return s; } return null; },
    money: () => stats.money, pay: (n) => { stats.money -= n; saveGame(); }, earn: (n) => stats.earn(n), xp: (n) => gainXp(n),
    copKilled: (x, z) => onKill('cop', x, z), ranOver, evidence: (x, z) => plates?.evidence(x, z),
    choose: (title, sub, options, onPick, onCancel) => { if (state === 'playing') setState('pause'); menus.showChoices(title, sub, options, onPick, onCancel); },
    closeChoice: () => { if (state === 'paused') setState('resume'); },
    targets: mapTargets, goalLine: (t) => { if (missions.phase !== 'active' && !taxiJob.target) missionEl.textContent = t; },
    rnd: () => Math.random(),
  }, bountySave);
}).catch((e: unknown) => console.error(e));
const bizFlash = () => Math.floor(performance.now() / 450) % 2 === 0;

/** Einsatzfahrten (gameplay/dutyWiring.ts): eigener Teil des Bundles, nach dem Start nachgeladen; bis dahin ist die Hülle leer. */
const dutyEnv: DutyEnv = {
  scene, vehicles, city, marker: questMarker(0xff4a3a), mapTargets, missionEl,
  driving: () => driving, blocked: () => !!interior || questBusy || missions.phase === 'active', stars: () => wanted.stars, banner,
  pay: (n) => { stats.earn(n); progress.dutyJobs++; gainXp(DUTY_XP); },
  towSound: (kind, x, z) => rescueHooks.sound?.(kind, x, z), buslinien: () => bonnGate.traffic?.busse ?? null,
};
let dutySvc: ReturnType<typeof import('./gameplay/dutyWiring').createDutyRunner> | null = null, dutyLoad: Promise<void> | null = null;
function loadDuty() {
  return dutyLoad ??= import('./gameplay/dutyWiring').then((m) => { dutySvc = m.createDutyRunner(dutyEnv); })
    .catch((e: unknown) => { dutyLoad = null; throw e; });
}
void loadDuty().catch(() => {});
const dutyRun = {
  get on() { return dutySvc?.on ?? false; },
  set on(b: boolean) { if (dutySvc) dutySvc.on = b; else void loadDuty().catch(() => {}); },
  get duty() { return dutySvc?.duty ?? null; },
  owns: (v: Vehicle) => dutySvc?.owns(v) ?? false,
  update: (dt: number, px: number, pz: number) => { dutySvc?.update(dt, px, pz); },
  suspect: () => dutySvc?.suspect() ?? null,
  wreck: () => dutySvc?.wreck() ?? null,
};

/** Fahrzeugschäden aus Aufprällen, Rauch, Feuer und Explosionen (vehicles/damageWiring.ts). */
const vehicleDamage = createVehicleDamage({
  vehicles, city, particles, sfx, debris, repairCrew, police, pedestrians,
  driving: () => driving, player: () => player.position, hurt: (n, k) => stats.damage(n, k), crime: (n) => { wanted.offense(n, { r: 90, heard: true }); },
  eject: (x, z) => { player.position.set(x, 0, z); player.visible = true; driving = null; },
  shake: (n) => { shakeT = Math.max(shakeT, n); }, loose: () => looseParts,
});
const explode = vehicleDamage.explode;
const buildingFireReady = retryLoad(() => import('./gameplay/buildingFire')).then((m) => {
  buildingFire = m.createBuildingFire({
    scene, vehicles, city, particles, explosion: explodeGrenade, shake: (n) => { shakeT = Math.max(shakeT, n); },
    player: () => player.position, driving: () => driving, allowed: () => state === 'playing' && !interior && wanted.stars === 0,
    notice: (t) => banner(t),
    retten: {
      zuFuss: () => state === 'playing' && !driving && !interior && !riding && !flying, taste: () => keys.has('KeyE'), hinweis: (t) => { hintEl.textContent = t; }, schaden: (n) => stats.damage(n, 0.3),
      gerettet: () => { stats.earn(450); gainXp(60); banner('BEWOHNER GERETTET  +$450'); },
    },
  });
});

const lootEl = document.getElementById('loot')!;
let tunnelLight = 0;
/** Grundhelligkeit in Innenräumen (dazu zwei Deckenlampen, world/interior.ts). */
let lootT = 0, lastPx = NaN, lastPz = NaN;
/** Gesundheit, Miete, Tunnellicht, Wasser, Strecke, Beute am Boden. */
function updateWorldState(dt: number, px: number, pz: number) {
  stats.update(dt);
  progress.playSeconds += dt;
  accrueRent(home, dt / DAY_SECONDS);
  { // Im Tunnel heller (Raumlicht), sanft ein- und ausblenden
    const ty = driving ? driving.group.position.y : player.position.y;
    const inTunnel = tunnelFloorAt(driving ? driving.x : px, driving ? driving.z : pz) !== null && ty < 40 + 60 && (tunnelFloorAt(driving ? driving.x : px, driving ? driving.z : pz) as number) + 7 > ty;
    tunnelLight += ((inTunnel ? 0.9 : 0) - tunnelLight) * Math.min(1, dt * 4);
  }
  // Fernstufe: Fahrzeuge weit von der Kamera ohne Räder zeichnen (Draw-Calls); mit Spielraum, damit nichts flackert
  for (const v of vehicles) { const d = Math.hypot(v.x - camera.position.x, v.z - camera.position.z); v.setFar(v !== driving && (v.isFar ? d > WHEEL_FAR - 12 : d > WHEEL_FAR), traffic.night < 0.2); v.setFine(v === driving || d < (v.isFine ? FINE_NEAR + 4 : FINE_NEAR)); }
  // Fahrzeuge im Wasser werden gebremst und gehen nach wenigen Sekunden unter (Wrack)
  for (const v of vehicles) {
    if (v.wrecked || interior) continue;
    if (v.spec.kind !== 'boat' && groundHeight(v.x, v.z, v.group.position.y) < (bonnWasser(v.x, v.z) ?? SEA_LEVEL) - 0.5) { v.vx *= 1 - Math.min(1, dt * 1.8); v.vz *= 1 - Math.min(1, dt * 1.8); if (v.damage(dt * 30) && v === driving) banner('FAHRZEUG VERSUNKEN'); }
  }
  { const fx = driving ? driving.x : px, fz = driving ? driving.z : pz; if (!Number.isNaN(lastPx)) { const dd = Math.hypot(fx - lastPx, fz - lastPz); if (dd < 20 && !riding) progress.distance += dd; } lastPx = fx; lastPz = fz; }
  for (const got of pickups.update(dt, driving ? driving.x : px, driving ? driving.z : pz, !interior)) {
    lootEl.textContent = collectDrop(got.drop); lootEl.style.opacity = '1'; lootT = 1.8;
  }
  if (lootT > 0 && (lootT -= dt) <= 0) lootEl.style.opacity = '0';
  for (const p of pickups.items) { const m = pickupMeshes.get(p.id); if (m) { m.position.y = 0.6 + Math.sin(p.age * 3) * 0.1; m.rotation.y += dt * 2; m.visible = p.age < 50 || Math.floor(p.age * 6) % 2 === 0; } }
}

/** Schaden durch Aufprall und Überfahren, Rammen von Polizeiwagen. */
function updateCollisionDamage(dt: number, px: number, pz: number) {
  // Schaden: Auto-Aufprall (Fahrer) bzw. Überfahren (zu Fuß)
  if (driving) {
    if (driving.lastImpact > 9) stats.damage((driving.lastImpact - 7) * 2.2, 0.3);
  } else if (!riding) { // Mitfahrer im Bus (Spielfigur sitzt im Wagen) werden nicht überfahren
    for (const v of vehicles) {
      if (v.speed < 4 || Math.hypot(v.x - px, v.z - pz) > 4) continue;
      stats.damage(v.speed * 2.5, 0.8);
    }
  }
  // Rammen von Polizeiwagen durch den Spieler ist ein Verbrechen
  if (driving) for (const v of vehicles) {
    if (police.isCop(v) && Math.hypot(v.x - driving.x, v.z - driving.z) < 4.4 && driving.speed > 8) { wanted.crime(dt * 0.6); }
  }
}

/** Kampf: Zielen, Schießen, Nachladen, Granaten, Nahkampf, Projektile. */
function updateCombat(dt: number) {
  // Kampf: Zielen mit G (Fadenkreuz, Kamera über der Schulter), Nahkampf mit V
  reticleEl.style.display = aiming() || carAiming() ? 'block' : 'none';
  combatTime += dt;
  loadout.update(dt);
  const carFireSide = keys.has('KeyZ') ? -1 : keys.has('KeyC') ? 1 : 0;
  // Im Auto mit Langwaffe zielen oder schießen: automatisch auf die beste einhändige Waffe; zu Fuß zurück zur vorigen
  const swap = carWeaponSwap(loadout, !!driving && driving.spec.kind !== 'tank' && !interior && (mouse.aim || triggerDown() || carFireSide !== 0), carSwapBack);
  carSwapBack = driving ? swap : swap ? restoreCarSwap(loadout, swap) : null;
  gunplay?.fire.update(dt, carFireSide, reticleEl, aiming());
  { const want = cameraRig.scoped ? 'block' : 'none'; if (scopeEl.style.display !== want) scopeEl.style.display = want; } // Fernrohr-Rahmen
  const inTank = !!driving && driving.spec.kind === 'tank' && !!driving.turret;
  if (inTank) gunplay?.fire.updateTankGun(dt, driving!);
  const carGun = !inTank && !!driving && !interior && (triggerDown() || carFireSide !== 0) && canDriveBy(loadout.current);
  if (carGun || (!driving && !flying && !interior && triggerDown())) {
    const shot = loadout.trigger(stats.rapid);
    if (shot && 'empty' in shot) { if (pressed.has('KeyG') || mouse.firePressed) sfx.click(); }
    else if (shot) { if (shot.id === 'grenade') gunplay?.fire.throwGrenade(); else gunplay?.fire.fireWeapon(shot.id, shot.spec); }
  }
  if (!interior && pressed.has('KeyX') && (!driving || canDriveBy(loadout.current))) loadout.reload();
  if (loadout.reloading && !wasReloading) sfx.click();
  wasReloading = loadout.reloading;
  grenades.update(dt, groundHeight, (ox, oy, oz, dx, dy, dz, len) => city.rayHit({ ox, oy, oz, dx, dy, dz }, len)?.t ?? null, explodeGrenade);
  meleeCd = Math.max(0, meleeCd - dt);
  if (meleeT > 0) { meleeT = Math.max(0, meleeT - dt * 3.2); playerHuman.punch(1 - meleeT, meleeVar); }
  if (!driving && !interior && pressed.has('KeyV') && meleeCd <= 0) { meleeT = 1; melee(); }
  updateHeld();
  { const k = gunplay?.fire.recoil.step(dt); if (k && (k.up || k.side)) { pitch = THREE.MathUtils.clamp(pitch - k.up, pitchMin(), PITCH_MAX); yaw -= k.side; } } // Rückstoß zieht das Ziel hoch
  gunFx?.update(dt);
  recoilT = Math.max(0, recoilT - dt); shakeT = Math.max(0, shakeT - dt);
  newLookT = wanted.stars > 0 ? 0 : Math.max(0, newLookT - dt); // neue Tat: neue Beschreibung
  const wtxt = (driving && !carAiming()) || flying || interior ? '' : loadout.hud(); // im Auto nur beim Zielen
  if (wtxt !== weaponTxt) { weaponTxt = wtxt; weaponEl.replaceChildren(); if (wtxt) { weaponEl.insertAdjacentHTML('afterbegin', weaponIcon(loadout.current)); weaponEl.append(wtxt); } } // nur bei Änderung neu aufbauen
  weaponEl.classList.toggle('empty', !driving && loadout.total() === 0);
  if (gunplay) bullets.update(dt, gunplay.shots.trace, gunplay.shots.onHit);
  hitmarkT = Math.max(0, hitmarkT - dt); if (hitmarkT <= 0) hitmarkEl.style.opacity = '0';
  hurtT = Math.max(0, hurtT - dt); if (hurtT <= 0) hurtEl.style.opacity = '0';
  mouse.firePressed = false;
  if (hitDebug?.visible) drawHitboxes(hitDebug, { vehicles, peds: pedestrians.peds, police, owned, city, player, driving, interior: !!interior });
}

/** Effekte und Ton: Aufprall, Reifenqualm, Motor, Sirenen, Partikel. */
function updateVehicleEffects(dt: number, px: number, pz: number) {
  // Effekte: Aufprall, Reifenqualm
  if (driving) {
    crashCd -= dt;
    if (driving.lastImpact > 5 && crashCd <= 0) {
      crashCd = 0.25;
      sfx.crash(driving.lastImpact);
      particles.sparks(driving.x + Math.sin(driving.heading) * 2, 0.6, driving.z + Math.cos(driving.heading) * 2);
    }
    if (driving.lastImpact > 3) gamepad?.rumble(Math.min(1, driving.lastImpact / 16), 0.5, 180);
  }
  if (roadFeel) { roadFeel.update(dt, driving, lastDrive); if (roadFeel.slip > 0.3) gamepad?.rumble(0, roadFeel.slip * 0.35, 90); }
  if (shakeT > 0.1) gamepad?.rumble(Math.min(1, shakeT * 1.6), 0.4, 160); else if (recoilT > 0.04) gamepad?.rumble(recoilT * 3, 0.45, 80);
  const throttle = driving ? (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0) : 0;
  sfx.update(!!driving && !driving.spec.muskel, driving ? driving.gearbox?.rpm ?? Math.abs(driving.forwardSpeed) / driving.spec.maxSpeed : 0, throttle, Infinity, 0, police.heli ? police.heli.distTo(px, pz) : Infinity);
  {
    const em: SirenEmitter[] = [], yawC = Math.atan2(camera.getWorldDirection(camDir).x, camDir.z);
    const add = (v: Vehicle, kind: SirenKind) => { const dx = v.x - px, dz = v.z - pz; em.push({ kind, dist: Math.hypot(dx, dz), pan: sirenPan(dx, dz, yawC) }); };
    if (wanted.stars > 0) for (const c of police.cops) add(c.vehicle, 'police');
    for (const v of medics.vehiclesAll) add(v, 'ambulance');
    for (const v of rescue.fireActive) add(v, 'fire');
    for (const c of dispatch.calls) add(c.r.v, c.kind);
    em.sort((a, b) => a.dist - b.dist);
    sfx.setSirens(em.slice(0, 3));
  }
  particles.update(dt);
}

/** Flugverkehr, Brückengänger, Polizei, Fahndung, Fahrzeugschaden, Tod. */
function updatePolice(dt: number, px: number, pz: number) {
  airTraffic?.update(dt, px, pz);
  for (const a of airTargets()) if (a.down && Math.hypot(a.x - px, a.z - pz) < 400) particles.smoke(a.x + (Math.random() - 0.5) * 2, a.z + (Math.random() - 0.5) * 2, a.y, a.kind === 'plane' ? 0x2a2a2a : 0x3a3a3a); // brennende Maschine im Absturz
  airHitCd = Math.max(0, airHitCd - dt);
  if (airHitCd <= 0 && airTraffic && airTraffic.count > 0) { // rollendes Flugzeug erfasst Fußgänger und Fahrzeuge auf der Piste
    if (!driving && !flying && !interior && !riding && airTraffic.groundHazard(px, pz, 1.2)) { stats.damage(70, 0.3); hurtEl.style.opacity = '1'; hurtT = 0.3; sfx.crash(6); banner('VOM FLUGZEUG ERFASST'); airHitCd = 1.5; }
    for (const v of vehicles) if (!v.wrecked && airTraffic.groundHazard(v.x, v.z, v.spec.length / 2)) { if (v.damage(120)) explode(v); sfx.crash(6); airHitCd = 1.5; }
  }
  police.playerCar = driving;
  police.lethal = wanted.lethal;
  { // Versteckt: im Tunnel, im Parkhaus oder im Gebäude sieht der Hubschrauber den Spieler nicht
    const spot = hideSpot({ x: driving ? driving.x : px, z: driving ? driving.z : pz, y: player.position.y, inInterior: !!interior, tunnelFloor: tunnelFloorAt, deck: deckNear, overpass: overpassHeight });
    police.playerHidden = spot !== null || (!interior && gear.inSmoke(driving ? driving.x : px, driving ? driving.z : pz));
    if (spot !== hideSpotNow && spot && wanted.stars > 0) banner(`VERSTECKT: ${spot.toUpperCase()}`);
    hideSpotNow = spot;
  }
  police.update(dt, wanted.stars, driving ? driving.x : px, driving ? driving.z : pz, driving ? driving.speed : flying ? airSpeed(flying) : 0, city, driving && driving.speed > 6 ? { x: driving.vx, z: driving.vz } : undefined);
  // Fahndung: gesehen wird man nur mit freier Sichtlinie (Häuser verdecken), der Hubschrauber sieht von oben
  { // Kameras um den Spieler: zeichnen, und bei Fahndung melden sie seine Position (die Polizei sucht dann dort)
    camT -= dt; camBannerT -= dt;
    for (const [id, t] of camOff) { if (t - dt <= 0) { camOff.delete(id); camT = 0; } else camOff.set(id, t - dt); } // Ersatz montiert
    if (camT <= 0) { camT = 0.5; refreshCams(px, pz); }
    if (camList.length) swivelCameras(camMeshes, camList, (x, z) => groundHeight(x, z), camClock += dt, dt, wanted.stars > 0 && !police.playerHidden ? { x: px, z: pz } : null, camBroken);
    if (wanted.stars > 0 && police.cover === 1 && !interior && !police.playerHidden && !police.seesPlayer(px, pz) && cameraSeeing(camList, px, pz, police.copLos!, camBroken)) {
      police.tip(px, pz);
      wanted.unseen = Math.min(wanted.unseen, 2);
      if (camBannerT <= 0) { camBannerT = 8; banner('KAMERA HAT DICH ERFASST'); }
    }
    // Passanten erkennen den Gesuchten und rufen an (gemeldet wird der Ort, an dem sie ihn gesehen haben)
    spotT -= dt; spotBannerT -= dt;
    if (spotT <= 0) { spotT = 2; if (wanted.stars > 0 && police.cover === 1 && police.searching && !interior && !police.playerHidden && (!driving || driving.speed < 12) && Math.random() < 0.3) pedestrians.spotWanted(px, pz, police.copLos!); } // aus einem schnellen Auto erkennt dich keiner
  }
  plates?.update(dt, driving ? driving.x : px, driving ? driving.z : pz);
  wanted.update(dt, police.seesPlayer(px, pz), police.nearest(px, pz) > 120 && police.heliDistance(px, pz) > 160, police.playerHidden);
  // KI-Unfall unmittelbar vor dem Schadenssystem: `Vehicle.update` setzt `lastImpact` zurück, es muss im selben Bild verbraucht werden
  if (settings.crashes && saveEnabled && !interior && !flying) ambientCrash.update(dt, traffic.aiVehicles, player.position.x, player.position.z);
  if (driving && !interior) bonnGate.kontrolle?.recht?.stoss(driving); // auch vor dem Schadenssystem
  vehicleDamage.update(dt);
  if (stats.dead) triggerDeath('GESTORBEN', DEATH_PENALTY);
}

/** Anzeige: Sterne, Minikarte, Geld, Leben, Level. */
function updateHud(dt: number, px: number, pz: number) {
  weaponMenu.update();
  for (const el of goalBox) el.style.display = interior ? 'none' : '';
  minimap.visible = !interior;
  if (!interior) {
    if (waypoint && Math.hypot(waypoint.x - px, waypoint.z - pz) < 18) { waypoint = null; banner('ZIEL ERREICHT'); }
    minimapElapsed += dt;
    if (minimapElapsed >= 1 / 15) {
      minimapElapsed %= 1 / 15;
      const dots = [...(bonnGate.funk?.punkte() ?? []), ...(kit?.minimapDots(mapSource(250), px, pz) ?? []), ...bizRun.mapDots(bizFlash()), ...(bountyRun?.mapDots() ?? []), ...(airOps?.mapDots() ?? [])];
      const route = shownRoute = navRoute(dt, px, pz);
      wayLine = waypoint && route?.length && routeDirection
        ? `Markierung · ${Math.round(route.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - route[i].x, p.z - route[i].z), 0))} m · ${routeDirection(route)}` : '';
      minimap.draw({ px, pz, yaw, dots, targets: withWaypoint(), route, zone: police.searching && police.lastSeen ? { x: police.lastSeen.x, z: police.lastSeen.z, r: 90 } : null });
    }
  } else minimapElapsed = 1 / 15;
  const li = levelInfo(progress.xp);
  hud.stats(dt, { stars: wanted.stars, searching: police.searching, money: stats.money, health: stats.health, maxHealth: stats.maxHealth, armor: stats.armor, level: li.level, into: li.into, need: li.need, fraction: li.fraction });
  if (bannerT > 0 && (bannerT -= dt) <= 0) bannerEl.style.opacity = '0';
}

function updateGameplay(dt: number) {
  const px = player.position.x, pz = player.position.z;
  updateWorldState(dt, px, pz);
  updateCollisionDamage(dt, px, pz);
  updateStunts(dt);
  updateDriveSkill(dt);
  updateCollectibles(dt, px, pz);
  updateCompletion(dt);
  updateCombat(dt);
  updateVehicleEffects(dt, px, pz);
  updatePolice(dt, px, pz);
  quests?.update(dt, px, pz); snapped = false;
  wanted.coolScale = DIFFICULTIES[settings.difficulty].cooling * (quests?.perks.cool ?? 1); // Folge der Geschichte: das FBI legt ein gutes Wort ein
  markerClock.value += dt;
  updateMissions(dt, px, pz);
  updateTaxi(dt, px, pz);
  dutyRun.update(dt, px, pz);
  updateBusiness(dt);
  updateHud(dt, px, pz);
  if (wayLine && wayBeats(missionEl.textContent)) missionEl.textContent = wayLine;
  missionEl.show(); storyEl.show();
}

const skyUniforms = (sky.material as THREE.ShaderMaterial).uniforms;
const placeEl = document.getElementById('place')!;
const updatePlace = createPlaceLabel(placeEl);
const atmosphere = createAtmosphere({
  timeOfDay: () => timeOfDay, dust: () => dustNow, interior: () => !!interior, indoorLight: () => (burglary?.inside ? 0.3 : 1), tunnelLight: () => tunnelLight, driving: () => driving,
  viewScale: () => viewScale, lift: () => viewLift, weit: () => viewFar, look: () => ownLook, carDetail: () => carDetail, postFx: () => postFx,
  camera, player, scene, fog, sun, hemi, weather, lightning, skyUniforms, stars, vehicles, traffic, police, carLights,
  aimHeadlight: (car, night, rain) => aimHeadlight(car, night, rain, interior?.data.lamps),
  place: updatePlace, clock: (t) => hud.clock(`${TAGE[kalender.tag]} ${t}`),
});
const applyAtmosphere = atmosphere.apply;

/** Einsatzfahrzeuge mit Blaulicht im Einsatz: Verkehr gibt ihnen Vorfahrt. */
const lookDir = new THREE.Vector3();
function emergencyVehicles(): Vehicle[] {
  const out: Vehicle[] = [...medics.vehiclesActive, ...rescue.activeVehicles, ...dispatch.active];
  if (wanted.stars > 0) for (const c of police.cops) out.push(c.vehicle);
  for (const n of police.investigations.list) if (n.phase === 'drive') out.push(n.cop.vehicle);
  return out;
}

/** Ein Fahrzeug blockiert seit Langem die Gleise (Unfall, Absperrung, Rückstau): es kommt auf die nächste Straße südlich der Gleise. */
function clearTrack(v: Vehicle, trackZ: number) {
  const d = DIRS[2], o = laneOffset(d), rx = ROAD_CENTER + Math.round((v.x - ROAD_CENTER) / CELL) * CELL;
  v.x = rx + o.x; v.z = trackZ + 30; v.heading = Math.atan2(d.dx, d.dz); v.vx = 0; v.vz = 0; v.anchored = false; v.sync();
}

/** Fahrzeuge ohne Fahrer, Verkehr, Busfahrgäste, Wild. */
function stepTraffic(dt: number) {
  // Fahrzeuge ohne Fahrer rollen aus und kollidieren
  for (const v of vehicles) {
    if (v !== driving && !v.aiControlled && !v.towedBy && (v.speed > 0.02 || v.settling)) v.update(dt, { throttle: 0, steer: 0, handbrake: true }, city);
  }
  // KI-Autos bremsen für Fußgänger und für den Spieler zu Fuß
  const obstacles = pedestrians.positions();
  if (trams) {
    const tramBlockers = [...vehicles.map((v) => ({ x: v.x, z: v.z })), ...obstacles, ...(driving || riding ? [] : [{ x: player.position.x, z: player.position.z }])];
    trams.update(dt, { time: traffic.time, blockers: tramBlockers, night: nightUniform.value, px: player.position.x, pz: player.position.z, cx: camera.position.x, cz: camera.position.z });
    { // Spieler zu Fuß aus den Wagenkästen schieben; erfasst die fahrende Bahn ihn, gibt es Schaden (sie bremst sonst vor ihm)
      const foot = !driving && !riding && !flying && !interior && state === 'playing' ? { x: player.position.x, z: player.position.z } : null;
      trams.collide(vehicles, foot, (hit) => { if (hit) tramHit(); });
      if (foot) { player.position.x = foot.x; player.position.z = foot.z; }
    }
    obstacles.push(...trams.obstaclePoints());
  }
  const bahn = bonnGate.bahn;
  if (bahn && player.position.x < BONN_EAST + 600) { // Straßen-, Stadt- und Regionalbahnen in Bonn
    const foot = !driving && !riding && !flying && !interior && state === 'playing' ? { x: player.position.x, y: player.position.y, z: player.position.z } : null;
    bahn.update(dt, { vehicles, peds: obstacles, foot, px: player.position.x, py: player.position.y, pz: player.position.z, cx: camera.position.x, cz: camera.position.z, night: nightUniform.value, mit: riding && isTramCar(riding) && riding.tram.sys ? riding : null, zeit: traffic.time });
    bahn.collide(vehicles, foot, (hit) => { if (hit && trainHitCd <= 0) { trainHitCd = 1.5; stats.damage(TRAM_HIT_DAMAGE, 0.6); hurtEl.style.opacity = '1'; hurtT = 0.3; sfx.crash(10); banner('VON DER BAHN ERFASST'); } });
    if (foot) { player.position.x = foot.x; player.position.z = foot.z; }
    obstacles.push(...bahn.obstaclePoints());
  }
  if (!driving && !flying && !interior && !bahn?.imBahnhof) obstacles.push({ x: player.position.x, z: player.position.z });
  for (const v of vehicles) if (isCashVan(v.spec) && v.aiControlled && !v.wrecked && (v.hp < 60 || vans?.aimedAt(v))) { traffic.release(v); banner('DER FAHRER HÄLT AN'); } // Fahrer gibt auf
  if (!driving && !flying && !interior && !riding && gunDown() && pedestrians.intimidate(player.position.x, player.position.z, player.rotation.y) > 0) banner('ZEUGE EINGESCHÜCHTERT');
  for (const v of vehicles) if (v.wrecked && v.burn > 0 && Math.hypot(v.x - player.position.x, v.z - player.position.z) < 150) obstacles.push({ x: v.x, z: v.z }); // Fahrer umfahren Brandherde
  traffic.update(dt, player.position.x, player.position.z, city, obstacles, emergencyVehicles());
  // Der vom Spieler gefahrene Linienbus zählt wie ein Verkehrsbus: hält er an einer Haltestelle, steigen Fahrgäste ein und aus
  const playerBus = driving && driving.spec.kind === 'bus' && !driving.wrecked ? playerBusStub(driving) : null;
  busPassengers?.update(dt, player.position.x, player.position.z, [...city.busStopsNear(player.position.x, player.position.z, 110, true), ...ZOB_BAY_STOPS.filter((q) => Math.hypot(q.x - player.position.x, q.z - player.position.z) < 110)], [...traffic.buses, ...traffic.lineRunners.filter((a) => !traffic.buses.includes(a)), ...bonnBusse(), ...(playerBus ? [playerBus] : [])]);
  buildingFire?.update(dt, player.position.x, player.position.z);
  refuse?.update(dt, player.position.x, player.position.z, traffic.garbage, city);
  taxiFares?.update(dt, player.position.x, player.position.z, bonnGate.traffic && inBonn(player.position.x, player.position.z) ? bonnGate.traffic.drivers.filter((d) => d.vehicle.spec.roofSign) : traffic.taxis, timeOfDay * 600);
  countryTraffic?.update(dt, player.position.x, player.position.z, city, obstacles);
  if (bonnGate.traffic) { bonnGate.traffic.voll = settings.quality ? 1.8 : 1.2; bonnGate.traffic.leute ??= pedestrians.peds; bonnGate.traffic.nachLand ??= (v) => !!countryTraffic?.uebernehmen(v); const l = camera.getWorldDirection(lookDir), h = Math.hypot(l.x, l.z) || 1; bonnGate.traffic.update(dt, player.position.x, player.position.z, city, obstacles, emergencyVehicles(), traffic.time, Math.round(traffic.target * 1.4), nightUniform.value, { x: camera.position.x, z: camera.position.z, dx: l.x / h, dz: l.z / h, y: player.position.y }); }
  updateParken(); parkedCars.update(dt, player.position.x, player.position.z, city, driving); bonnGate.traffic?.parked.update(player.position.x, player.position.z, city, parkedCars);
  album.update(dt);
  if (bonnGate.alltag && player.position.x < BONN_EAST + 600) { pedestrians.onAlarm ??= (x, z, r) => { bonnGate.alltag!.schreck(x, z, r); bonnGate.werktag?.schreck(x, z, r); bonnGate.kontrolle?.schreck(x, z, r); }; bonnGate.alltag.update(dt, { px: player.position.x, pz: player.position.z, stunde: timeOfDay * 24, regen: weather.rain, nacht: nightUniform.value, wagen: driving }); }
  bonnGate.stunde = timeOfDay * 24; if (bonnGate.traffic) bonnGate.traffic.stunde = timeOfDay * 24;
  if (bonnGate.werktag && player.position.x < BONN_EAST + 600) bonnGate.werktag.update(dt, { px: player.position.x, pz: player.position.z, stunde: timeOfDay * 24, fahrzeuge: vehicles, eigener: driving, audio: sfx.envOut, dumpf: !!interior, regen: weather.rain });
  const kontrolle = bonnGate.kontrolle; if (kontrolle && player.position.x < BONN_EAST + 600) { if (!kontrolle.blitzer) kontrolle.verbinde(kontrollEnv(), rechtSave); kontrolle.update(dt, { px: player.position.x, pz: player.position.z, stunde: timeOfDay * 24, nacht: nightUniform.value, fahrzeuge: vehicles, eigener: driving, tag: kalender.tag, ampel: traffic.time, dunkel: powerGrid.out, jetzt: progress.playSeconds, letzter: lastDriven, gesucht: wanted.stars > 0 }); if (kontrolle.recht?.hof.length) mapTargets.push({ x: kontrolle.recht.ort.x, z: kontrolle.recht.ort.z, color: '#ff9d2e', label: `Verwahrplatz: ${kontrolle.recht.hof.length} Wagen`, r: 3 }); }
  beachLife?.update(dt, player.position.x, player.position.z, Math.min(PEOPLE_REACH, city.treeReach), (x, z, r) => city.peopleNear(x, z, r));
  wildlife?.update(dt, player.position.x, player.position.z, [
    ...(driving || interior ? [] : [{ x: player.position.x, z: player.position.z, speed: 1 }]),
    ...vehicles.filter((v) => v.speed > 1 && Math.hypot(v.x - player.position.x, v.z - player.position.z) < 200).map((v) => ({ x: v.x, z: v.z, speed: v.speed })),
  ]);
}

/** Blitzer und Verkehrskontrollen in Bonn: Geld, Fahndung, Ton und Funk des Spiels. */
function kontrollEnv(): Parameters<NonNullable<typeof bonnGate.kontrolle>['verbinde']>[0] {
  const eigen = (v: Vehicle) => owned.some((o) => o.v === v) || isStoryVehicle(v) || dutyRun.owns(v), zahle = (n: number) => { const z = Math.min(n, stats.money); if (z > 0) stats.earn(-z); return z; };
  return {
    banner, zahle, eigener: eigen, stars: () => wanted.stars, gesucht: (v) => plates?.level(v) === 2, erlaubt: (v) => !questBusy && !race.active && !dutyRun.owns(v) && !v.spec.dienst && !v.spec.muskel && v.spec.kind !== 'tank',
    sperre: (id) => parkedCars.sperre(id), klick: (x, z) => { if (Math.hypot(x - player.position.x, z - player.position.z) < 45) sfx.click(); },
    geblitzt: (q, m, v) => {
      flashPhoto(); if (v.spec.dienst && dutyRun.on) return false; // im Dienst mit Sonderrechten
      if (eigen(v)) return true; banner(`GEBLITZT: ${q.kmh} STATT ${m.erlaubt} KM/H IM GESTOHLENEN WAGEN`); plates?.reported(v.x, v.z, 'camera'); return false;
    },
    vehicles, owned, geld: () => stats.money, jetzt: () => progress.playSeconds, parkt: (v) => !!parken?.haelt(v), gesehen: (x, z) => police.spots(x, z, 60),
    notiert: (x, z, v) => plates?.reported(x, z, 'police', v), unfallflucht: (x, z, v) => { wanted.offense(1, { x, z, r: 60, heard: true }); plates?.reported(x, z, 'witness', v); },
    flucht: (x, z, grund) => { wanted.atLeast(COP_MIN_HEAT); police.tip(x, z); banner(grund === 'durchgefahren' ? 'KONTROLLE MISSACHTET: DIE POLIZEI VERFOLGT DICH' : grund === 'gestohlen' ? 'DER WAGEN IST ALS GESTOHLEN GEMELDET' : 'DAS KENNZEICHEN STEHT IN DER FAHNDUNG'); },
    beamter: (x, z) => { police.spawnOfficerAt(x, z, true); }, funk: (text) => bonnGate.funk?.funk.sende({ kanal: 'polizei', von: 'Bonn 14', an: 'Leitstelle', text }),
  };
}
/** Stromausfall, Ampeln, Passanten, Einsatzdienste, Handy. */
function stepCityLife(dt: number) {
  if (!settings.blackouts && blackout.out && !blackout.sabotaged) blackout.reset(); // im Menü ausgeschaltet: Strom sofort zurück
  { const bm = settings.blackouts && saveEnabled && !interior ? blackout.update(dt) : null; if (bm) banner(bm); }
  { const pw = powerGrid.out ? 0 : 1; if (powerUniform.value !== pw) { powerUniform.value = pw; setStreetPower(pw === 1); } }
  city.setSignalStates(powerGrid.out ? 'off' : signalState(traffic.time, 'x'), powerGrid.out ? 'off' : signalState(traffic.time, 'z'));
  if ((gawkT -= dt) <= 0) { gawkT = 3; for (const v of vehicles) if (v.wrecked && v.burn <= 0 && !v.towedBy && Math.hypot(v.x - player.position.x, v.z - player.position.z) < 120) pedestrians.gather(v.x, v.z); } // Schaulustige am Wrack, erst wenn das Feuer aus ist
  pedestrians.update(dt, player.position.x, player.position.z, vehicles, traffic.time, city);
  umbrellas?.update(dt, pedestrians.peds, weather.rain, player.position.x, player.position.z);
  rescue.update(dt, player.position.x, player.position.z, city);
  medics.update(dt, player.position.x, player.position.z, city);
  dispatch.update(dt, player.position.x, player.position.z, city);
  stations?.update(dt);
  phoneKit?.tick(dt, state === 'playing' && !phoneBlock());
  updatePatient();
}

/** Entfernte Fahrzeuge aufräumen, Flugzeuge, Türen, Wracks. */
function stepHousekeeping(dt: number) {
  // Verlassene, weit entfernte Fahrzeuge aufräumen
  for (let i = vehicles.length - 1; i >= 0; i--) {
    const v = vehicles[i];
    if (v.disposable && v !== driving && v !== riding && Math.hypot(v.x - player.position.x, v.z - player.position.z) > 350) {
      scene.remove(v.group);
      vehicles.splice(i, 1);
    }
  }
  if (riding && !isTrainCar(riding) && !isTramCar(riding) && !isRingCar(riding) && !vehicles.includes(riding)) { riding = null; player.visible = true; }
  for (const a of aircraft) if (a !== flying) a.update(dt, NO_INPUT, groundHeight(a.x, a.z, a.y), false);
  updateDoors(dt);
  soldCars.update(dt, city, player.position.x, player.position.z);
  debris.update(dt);
  looseParts?.update(dt);
  ejectedDrivers.update(dt, (x, z, y) => groundHeight(x, z, y));
}

/** Spieler je nach Lage (Filmszene, Flug, Fahrt, Mitfahrt, zu Fuß), Tankstelle, Kontakte, Angeln. */
function stepPlayer(dt: number) {
  if (!driving && blinkCar) updateBlinker(dt, null);
  if (cineCtl.current) updateCine(dt); else if (flying) updateFlying(dt, flying); else if (driving) updateDriving(dt, driving); else if (riding && ride) { if (isTrainCar(riding)) ride.train(riding); else if (isTramCar(riding)) ride.tram(riding); else if (isRingCar(riding)) ride.ring(riding); else ride.bus(riding); } else updateOnFoot(dt);
  { const r = riding; fahrkarten?.update(dt, r && ride ? ride.steht : null, !(r && isTrainCar(r) && trainList[r.track].manual)); kontrollStimme?.update(dt); }
  updateFuelStation();
  updateContacts(dt);
  heistDir?.update(dt, player.position.x, player.position.z, pressed.has('KeyE'), !driving && !interior && !riding && !flying && !quests?.run.dialogue && !shopMenu);
  buildingFire?.retten(dt, player.position.x, player.position.z);
  if (fishing.state !== 'idle') {
    if (driving || interior || riding || flying) fishing.cancel();
    else {
      const fr = fishing.update(dt, pressed.has('KeyE'), player.position.x, player.position.z, progress.fishMask);
      if (fr.msg) banner(fr.msg);
      if (fr.money) stats.earn(fr.money);
      if (fr.mask !== undefined) progress.fishMask = fr.mask;
      if (fr.fish !== undefined) fishGear?.land(fr.fish);
      const fh = fishing.hint();
      if (fh) hintEl.textContent = fh;
    }
  }
  fishGear?.update(dt, fishing.state, playerHuman, !driving && !interior && !riding && !flying && !swimming);
}

/** Haft, Überfälle, Nachspiel, Panzergranaten. */
function stepIncidents(dt: number) {
  jailer.update(dt);
  stepJail(dt);
  bankAlarm.update(dt);
  vans?.update(dt, player.position.x, player.position.z);
  stalls?.updateVendors(dt, player.position.x, player.position.z);
  repairCrew.update(dt, player.position.x, player.position.z, city);
  powerWorks?.update(dt, city);
  stalls?.updateHoldup(dt, player.position.x, player.position.z, !interior && !driving);
  shopHoldup?.update(dt, !!interior && player.position.z - interior.cz < CLERK_Z + 4.2);
  burglary?.update(dt);
  aftermath.update(dt, player.position.x, player.position.z, !interior);
  if (state === 'playing' && pressed.has('KeyK') && !cineCtl.current) refuelHelp();
  stepGear(dt);
  if (state === 'playing' && (pressed.has('KeyI') || (driving && pressed.has('KeyV'))) && !cineCtl.current && !riding) { settings = changeSetting(settings, 'ego', 1); storeSettings(); if (settings.ego && !driving && !flying) pitch = 0; banner(settings.ego ? 'EGO-ANSICHT' : 'VERFOLGERKAMERA'); }
  for (let i = shells.length - 1; i >= 0; i--) { const s = shells[i]; s.t -= dt; if (s.t <= 0) { explodeGrenade(s.x, s.y ?? 0.4, s.z, !!s.byPlayer); shells.splice(i, 1); } }
}

/** Züge, Straßenbahn, Bahn-Szenen und Zugkollisionen. */
function stepRail(dt: number) {
  // Zug: fährt nach Fahrplan, Schranken, Kollision mit Fahrzeugen und der Spielfigur zu Fuß
  const onFoot = !driving && !riding && !interior ? player.position : null;
  if (signalBox) { // Stellwerk: Züge, stehende Fahrzeuge und Verletzte auf dem Gleis bestimmen die Signale
    const near = (z: number) => Math.abs(z - RAIL_Z - 4) < 14, ground = ringTrain?.groundTrain();
    const things: import('./trains/signalBox').TrackThing[] = [];
    for (const v of vehicles) if (near(v.z)) things.push({ x: v.x, z: v.z, hw: Math.abs(Math.cos(v.heading)) * v.spec.length / 2 + Math.abs(Math.sin(v.heading)) * v.spec.width / 2, speed: Math.abs(v.speed), ref: v });
    for (const p of pedestrians.peds) if (p.state === 'down' && near(p.human.group.position.z)) things.push({ x: p.human.group.position.x, z: p.human.group.position.z, hw: 0.8, speed: 0, ref: p });
    signalBox.update(dt, [...trainList.map((t) => t.signalTrain()), ...(ground ? [ground] : [])], things);
    for (const t of trainList) t.obey(signalBox);
    ringTrain?.obey(signalBox);
  }
  for (const t of trainList) {
    if (t.manual && !(riding && isTrainCar(riding) && riding.track === t.track)) t.releaseManual();
    t.watch(vehicles, onFoot);
    t.update(dt, player.position.x, player.position.z, nightUniform.value);
    const jam = t.stuckBlocker;
    if (jam && jam !== driving) clearTrack(jam, t.trackZ);
  }
  if (ringTrain) { ringTrain.onHorn = ringTrain.onHorn ?? ((x, z) => sfx.horn(hornGain(Math.hypot(x - player.position.x, z - player.position.z)))); ringTrain.watch(vehicles, onFoot); }
  ringTrain?.update(dt, player.position.x, player.position.z);
  if (trams) tramPax?.update(dt, player.position.x, player.position.z, trams.trams);
  stopDecor?.update(dt, player.position.x, player.position.z, city.busStopsNear(player.position.x, player.position.z, 100), timeOfDay, trams, { svc: traffic.busService, now: traffic.time, ais: traffic.lineRunners });
  railScene?.update(player.position.x, player.position.z);
  prisonYard?.update(dt, player.position.x, interior ? 1e6 : player.position.z, timeOfDay);
  overpassScene?.update(player.position.x, player.position.z);
  grassField?.update(player.position.x, player.position.z);
  nightScene?.update(city.lots, camera.position.x, camera.position.z);
  lotScene?.update(city.lots, camera.position.x, camera.position.y, camera.position.z);
  riverScene?.update(player.position.x, player.position.z, waterTime.value);
  stationFx?.update(dt, player.position.x, () => trainList.map((t) => ({ x: t.x, dir: t.dir, speed: t.speed, target: t.target, stopAt: t.atStation ? STATIONS.indexOf(t.atStation) : -1, dwell: t.dwell })), timeOfDay, () => { const r = ringTrain; if (!r) return null; const hub = r.stations.length - 1, at = r.waitingAt(hub); return { atHub: !!at, ready: !!at && r.dwell < 4, sec: at ? r.dwell : r.eta(hub) }; }, signalBox?.aspects);
  bonnGate.alltag?.klang?.update(dt, sfx.envOut, { x: player.position.x, z: player.position.z, stunde: timeOfDay * 24, regen: weather.rain, dumpf: !!interior || !!driving || !!riding, unten: !!bonnGate.bahn?.unten || !!bonnGate.bahn?.imBahnhof, leute: interior ? 0 : bonnGate.alltag.nah(player.position.x, player.position.z, 45) });
  railSound()?.tick(dt, player.position.x, player.position.z, { trains: bonnGate.bahn ? [...trainList, ...bonnGate.bahn.sichtbar(true)] : trainList, trams: [...(trams?.trams ?? []), ...(bonnGate.bahn?.sichtbar(false) ?? [])], rings: railRiders(), bells: bonnGate.bahn?.uebergaenge?.glocken }, !!riding && (isTrainCar(riding) || isTramCar(riding) || isRingCar(riding)));
  trainPassengers.forEach((p, i) => p.update(dt, player.position.x, player.position.z, trainList[i]));
  if (platformPax && ringTrain?.twin) platformPax.update(dt, player.position.x, player.position.z, [ringTrain.twin]); // der reine Ring; der Abstecherzug hält an denselben Bahnsteigen
  {
    const foot = !driving && !riding && !interior ? { x: player.position.x, z: player.position.z } : null;
    trainHitCd -= dt;
    const trainHit = (deadly: boolean) => {
      if (deadly && trainHitCd <= 0) { trainHitCd = 1.5; stats.damage(400, 1.0); hurtEl.style.opacity = '1'; hurtT = 0.3; sfx.crash(20); banner('VOM ZUG ERFASST'); }
    };
    for (const t of trainList) t.collide(vehicles, foot, trainHit);
    ringTrain?.collide(vehicles, foot, trainHit); // Abstecherzug auf der Bodenstrecke (Gleis 2)
    if (foot) player.position.z = foot.z;
  }
}

/** Fahrzeugkollisionen, umgefahrene Zweiräder. */
function stepCollisions() {
  for (let i = 0; i < vehicles.length; i++) {
    for (let j = i + 1; j < vehicles.length; j++) collideVehicles(vehicles[i], vehicles[j], driving);
  }
  rescue.settleTow();
  for (const v of vehicles) if (v.knocked) bikeKnocked(v);
  if (lastDriven && lastDriven !== driving && !lastDriven.aiControlled) lastDriven.dropRider(); // abgestellt: niemand bleibt sitzen
}

/** Spielregeln und Tacho. */
function stepGameplay(dt: number) {
  updateGameplay(dt);
  radio.setActive(!!driving || !!phoneKit?.env.music!.on());
  radio.update(dt);
  { const t = radio.titel ? `${radio.stationName} · ${radio.titel}` : radio.index ? radio.stationName : 'Radio aus (Q)'; if (radioEl.textContent !== t) radioEl.textContent = t; }
  radioEl.style.opacity = driving ? '1' : '0';
  hud.drive(driving && { kmh: Math.abs(driving.forwardSpeed) * 3.6, top: dialTop(driving.spec.maxSpeed), gear: gearLabel(driving), rpm: driving.gearbox?.rpm ?? 0, fuel: driving.fuel });
}

/** Welt um den Spieler nachziehen, Wasser, Wetter. */
function stepWorld(dt: number) {
  bonnGate.update(player.position.x, player.position.z, 1, dt);
  bonnGate.funk?.update(dt, { police, stars: wanted.stars, x: driving?.x ?? player.position.x, z: driving?.z ?? player.position.z, driving, sichtbar: wanted.stars > 0 && !interior && !police.playerHidden && !police.searching, medics: medics.incidents, rescue: rescue.incidents, fall: bountyRun?.taskForce.current ?? null, notrufe: dispatch.calls, bau: repairCrew, raeum: bonnGate.werktag?.raeum ?? null, staus: bonnGate.traffic?.roads.staus?.liste ?? [], kontrolle: bonnGate.kontrolle?.stellen?.da ?? null, gross: rescue.service?.major.active ? rescue.service.major : null, regen: weather.rain, glatt: schneedecke() > 0.3, eigen: !!driving && owned.some((o) => o.v === driving), vorlesen: settings.sprecher && !(!!driving && radio.index > 0 || !!phoneKit?.env.music!.on()), an: settings.funk, ton: sfx.envOut, ende: jailer.state ? 'gefasst' : stats.dead ? 'tot' : 'frei' });
  city.update(player.position.x, player.position.z);
  bridgeArches.update(player.position.x, player.position.z); rampDetail.update(player.position.x, player.position.z);
  updateSiteDecor(player.position.x, player.position.z, dt);
  updateAirArms(dt);
  ground.position.set(player.position.x, -14.5, player.position.z);
  water.position.set(Math.round(player.position.x / 62) * 62, SEA_LEVEL, Math.round(player.position.z / 62) * 62);
  waterTime.value += dt;
  weather.update(dt);
}

/** Stadtleben nach Tageszeit, Gewitter, Regen, Sandsturm, Gischt. */
function stepWeather(dt: number) {
  crowdT -= dt;
  if (crowdT <= 0) { // Stadtleben: Passanten und Verkehr nach Tageszeit, Regen und Stadtteil
    crowdT = 1;
    const { x: hx, z: hz } = player.position, c = crowdTargets(timeOfDay, weather.rain, inBonn(hx, hz) ? zentrumBonn(hx, hz) : Math.hypot(hx, hz));
    pedestrians.target = c.peds; traffic.target = c.cars;
  }
  const winter = jahreszeit() === WINTER; schneeTakt(dt, weather.rain, !!interior || !!bonnGate.bahn?.unten);
  const thunderIn = lightning.update(dt, interior || winter ? 0 : weather.rain);
  if (thunderIn !== null) setTimeout(() => sfx.thunder(thunderIn), thunderIn * 1000);
  if (import.meta.env.DEV && pressed.has('KeyR')) weather.toggle(); // Entwicklertaste
  rain.update(dt, weather.rain, camera.position.y, groundHeight(camera.position.x, camera.position.z, camera.position.y), 1 - nightUniform.value * 0.85, bonnGate.bahn?.unten ? 1e3 : rainCover(player.position.x, player.position.y + 1.7, player.position.z), winter);
  if (interior) rain.mesh.visible = false;
  updateSandstorm(dt);
  spray.update(dt, interior ? [] : vehicles, wetUniform.value, (x, z) => groundHeight(x, z), camera.position.x, camera.position.z); // Gischt hinter Autos auf nasser Straße
}

/** Tageszeit, Licht, Kamera. */
function stepSky(dt: number) {
  timeOfDay = stelleUhr(timeOfDay, timeOfDay + dt / DAY_SECONDS);
  if (import.meta.env.DEV && pressed.has('KeyT')) timeOfDay = stelleUhr(timeOfDay, timeOfDay + 1 / 24); // Entwicklertaste
  applyAtmosphere();
  { const g = inBonn(player.position.x, player.position.z) ? bonnGate.werktag?.winter.griff(player.position.x, player.position.z, weather.rain) : null; if (g) roadConditions.grip = g; } // geräumte und verschneite Straßen
  const sd = sunDirection(timeOfDay).multiplyScalar(70);
  sun.position.set(player.position.x + sd.x, sd.y, player.position.z + sd.z);
  sun.target.position.copy(player.position);
  sun.target.updateMatrixWorld();
  updateCamera(dt); passantenReden(dt);
  sky.position.copy(camera.position);
}
/** Passanten in Bonn: erst nach der Kamera, sonst hinkt die Sprechblase nach. */
function passantenReden(dt: number) {
  const s = bonnGate.stimmen, { x, y, z } = player.position; if (!s) return; if (interior || riding || flying || cineCtl.current || bonnGate.bahn?.unten || !inBonn(x, z)) { s.still(); return; }
  camera.updateMatrixWorld(); s.update(dt, { peds: pedestrians.peds, px: x, py: y, pz: z, sicht: police.copLos!, fuss: !driving, kamera: camera, radio: !!driving && radio.index > 0 || !!phoneKit?.env.music!.on() || !!bonnGate.funk?.anzeige.redet, laut: settings.sprecher ? settings.sfx : 0, stunde: timeOfDay * 24, tag: kalender.tag, regen: weather.rain, schnee: schneedecke() });
}

function update(dt: number) {
  stepTraffic(dt);
  stepCityLife(dt);
  stepHousekeeping(dt);
  stepPlayer(dt);
  stepIncidents(dt);
  stepRail(dt);
  stepCollisions();
  stepGameplay(dt);
  stepWorld(dt);
  stepWeather(dt);
  stepSky(dt);
  pressed.clear();
}

// Spielstand: beim Start laden, alle 10 s und beim Schließen speichern (Taste N: neues Spiel)
/** Parkscheine der Bonner Parkhäuser (bonn/parken.ts); bis das Modul da ist, warten sie hier. */
/** Führerschein und Verwahrplatz aus dem Spielstand, bis `bonn/kontrollStart.ts` da ist. */
let rechtSave: { akte?: unknown; hof?: unknown } | null = null;
let parkSave: Parkschein[] = [], parken: Parken | null = null, parkLoad = false;
function updateParken() {
  if (parken) { parken.update(); if (inBonn(player.position.x, player.position.z)) for (const o of parken.orte()) mapTargets.push({ x: o.x, z: o.z, color: '#6fa8ff', label: `Geparkt: ${o.name}`, r: 3 }); return; }
  if (parkLoad || !bonnGate.garagen) return; parkLoad = true;
  retryLoad(() => import('./bonn/parken')).then((m) => {
    parken = new m.Parken({ scene, vehicles, owned, garagen: () => bonnGate.garagen, driving: () => driving, jetzt: () => progress.playSeconds, geld: () => stats.money, zahle: (n) => stats.earn(-n), banner, sperre: (id) => parkedCars.sperre(id) }); parken.scheine = parkSave;
  }).catch(() => { parkLoad = false; });
}
function saveGame(): boolean {
  if (!saveEnabled) return true; // im Startmenü darf der Spielstand nicht überschrieben werden
  const spot = flying ? flightSaveSpot(player.position.x, player.position.z) : player.position;
  const snap: GameSnapshot = {
    money: stats.money, bank: stats.bank, health: stats.health, timeOfDay, tag: kalender.tag,
    missionsCompleted: missions.completed, x: interior ? interior.cx : spot.x, z: interior ? interior.cz : spot.z, ...questState(),
    armor: stats.armor, rapid: stats.rapid,
    parken: parken ? parken.sichern() : parkSave, recht: bonnGate.kontrolle?.recht ? bonnGate.kontrolle.sichern() : rechtSave ?? undefined, fahrkarten: fahrkarten ? fahrkarten.sichern() : fahrkartenSave, owned: owned.filter((o) => !o.v.wrecked && !parken?.haelt(o.v)).map((o) => encodeVehicle(o.key, o.v.tune)),
    weapons: loadout.toJSON(),
    progress, earned: stats.earned, home, fleet: fleetMgr.save(), canisters: fuel.canisters,
    heat: wanted.heat, lethal: wanted.lethal, jail: jailer.state?.t ?? pendingJail,
    business: bizRun.save(), bounty: bountyRun ? bountyRun.save() : bountySave, air: airOps ? airOps.record : airSave, gear: gear.toJSON(), loot: burglary ? burglary.save() : lootSave,
  };
  const pending = pendingDeath();
  return writeSave(snapshotToSave(pending ? settlePendingDeath(snap, pending) : snap));
}
/** Tod oder Festnahme, deren Folgen noch ausstehen (Todesbildschirm, Sturz, Festnahme-Animation): Neuladen darf sie nicht umgehen. */
function pendingDeath(): PendingDeath | null {
  const d = deathInfo ?? (cineCtl.current?.kind === 'bust' ? { text: 'FESTGENOMMEN', penalty: BUST_PENALTY } : stats.dead ? { text: 'GESTORBEN', penalty: DEATH_PENALTY } : null);
  if (!d) return null;
  const busted = d.text === 'FESTGENOMMEN';
  return { busted, ...lossTerms(busted, d.penalty), keep: PENALTY_KEEP, spot: busted ? PRISON_DOOR : wakeSpot(), maxHealth: stats.maxHealth, jail: jailTime(wanted.stars) };
}
const loaded = loadSave();
/** Frische Welt ohne geladenen Stand: „Spiel starten“ geht dann ohne Neuladen der Seite. */
let pristine = !loaded;
if (loaded) {
  const saved = saveToState(loaded);
  stats.money = saved.money;
  stats.bank = saved.bank;
  stats.health = saved.health;
  stats.earned = saved.earned;
  Object.assign(progress, saved.progress);
  stats.maxHealth = saved.maxHealth;
  home = saved.home;
  syncVisuals(home);
  for (const f of saved.fleet) fleetMgr.add(f.kind, f);
  fuel.canisters = saved.canisters;
  bizRun.load(saved.business);
  bountySave = saved.bounty;
  bountyRun?.load(saved.bounty);
  lootSave = saved.loot;
  burglary?.load(saved.loot);
  airSave = saved.air; parkSave = saved.parken ?? []; rechtSave = saved.recht ?? null; fahrkartenSave = saved.fahrkarten; (fahrkarten as import('./gameplay/fahrkartenWiring').FahrkartenSpiel | null)?.lade(fahrkartenSave);
  airOps?.load(saved.air);
  if (home.outfit > 0 || home.hair) setOutfit(home.outfit);
  stats.armor = saved.armor;
  stats.rapid = saved.rapid;
  timeOfDay = saved.timeOfDay; kalender.tag = saved.tag ?? 0;
  missions.completed = saved.missionsCompleted;
  wanted.heat = saved.heat; if (saved.lethal) wanted.markLethal();
  player.position.set(saved.x, groundHeight(saved.x, saved.z), saved.z);
  city.update(saved.x, saved.z, 9);
  // Gekaufte Fahrzeuge parken in einer Reihe am Bordstein neben dem Startpunkt
  saved.owned.forEach((key, i) => addOwned(key, START_X + 18 + i * 9, START_Z - 5.5, -Math.PI / 2));
  missions.offerNear(saved.x, saved.z);
  if (saved.jail > 0) { // Haft läuft nach dem Neuladen weiter, sobald der Innenraum geladen ist (bis dahin im Spielstand gemerkt)
    pendingJail = saved.jail;
    loadInterior().then(() => { if (pendingJail > 0) jailer.start(1, pendingJail); pendingJail = 0; }, () => {});
  }
  banner('SPIEL GELADEN');
}
let saveWarned = false; // Fehler des Autosaves höchstens einmal je Sitzung melden
setInterval(() => { if (!document.hidden && state === 'playing' && !saveGame() && !saveWarned) { saveWarned = true; banner('SPEICHERN FEHLGESCHLAGEN: Browser-Speicher voll oder gesperrt'); } }, 10000);
addEventListener('beforeunload', saveGame);
/** Vor dem Neuladen nach „Neues Spiel“: kein Sichern mehr beim Verlassen (auch nicht über `visibilitychange`). */
function stopAutosave() { removeEventListener('beforeunload', saveGame); document.removeEventListener('visibilitychange', onHidden); }

// ---------------------------------------------------------------- Menüs, Pause, Tod, Karte
const SKIP_MENU_KEY = 'gta-skipmenu';
/** Große Karte (Taste M): nach dem Start nachgeladen. */
let bigMap: BigMap | null = null;
const bigMapReady = retryLoad(() => import('./ui/bigMap')).then((m) => {
  const map = bigMap = new m.BigMap(m.LEGENDE);
  map.onPick = (x, z) => { waypoint = waypoint && Math.hypot(waypoint.x - x, waypoint.z - z) < map.range * 0.05 ? null : { x, z }; };
  if (state === 'map') zeigeKarte();
});
const zeigeKarte = () => { const o = driving ?? player.position; bigMap?.open(inBonn(o.x, o.z)); };
void bigMapReady.catch(() => {});

function showSettingsMenu() { menus.showSettings(settingRows(settings), () => menus.showPause()); }
function showKeysMenu() { menus.showKeys(bindingRows(bindings), () => showSettingsMenu()); }

// Spielstände: Seite nachgeladen (ui/slotsMenu.ts), erst beim ersten Öffnen
let slotsMenu: import('./ui/slotsMenu').SlotsMenu | null = null;
function openSlots() {
  void import('./ui/slotsMenu').then((m) => {
    slotsMenu ??= m.createSlotsMenu({
      menus, paused: () => state === 'paused', saveGame, resume: () => setState('resume'), beginPlay,
      reload: (play) => { if (play) sessionStorage.setItem(SKIP_MENU_KEY, '1'); stopAutosave(); location.reload(); },
    });
    slotsMenu.show();
  }, () => banner('Spielstände nicht geladen: Verbindung prüfen'));
}

/** Ziele der zuletzt geöffneten Schnellreise-Liste. */
let travel: TravelSpot[] = [];
const menus = new Menus({
  onSlots: openSlots,
  onSlotLoad: (i) => slotsMenu?.load(i),
  onSlotSave: (i) => slotsMenu?.saveTo(i),
  onSlotExport: (i) => slotsMenu?.exportFile(i),
  onSlotImport: (i) => slotsMenu?.importFile(i),
  onContinue: () => beginPlay(),
  onNewGame: () => { clearSave(); if (pristine) { beginPlay(); return; } sessionStorage.setItem(SKIP_MENU_KEY, '1'); stopAutosave(); location.reload(); },
  onTutorial: () => { const back = state === 'paused' ? () => menus.showPause() : () => menus.showStart(!!loadSave()); menus.showTutorial(() => { markTutorialSeen(localStorage); back(); }); },
  onResume: () => setState('resume'),
  onMap: () => openMap('paused'),
  onSave: () => { const ok = saveGame(); const b = document.querySelector('#menus button[data-act="save"]'); if (b) b.textContent = ok ? 'Gespeichert' : 'Speichern fehlgeschlagen (Speicher voll oder gesperrt)'; },
  onMainMenu: () => { saveGame(); saveEnabled = false; blackout.reset(); setState('menu'); },
  onSettings: () => showSettingsMenu(),
  onSetting: (key, dir) => { settings = changeSetting(settings, key as keyof Settings, dir); applySettings(); if (gamepad) gamepad.vibrate = settings.rumble; showSettingsMenu(); },
  onKeys: () => showKeysMenu(),
  onKeyBind: (logical, physical) => {
    const r = rebind(bindings, logical, physical);
    if (!r.ok) return r.reason;
    bindings = r.bindings; applyBindings();
    return `Gespeichert: ${REBINDABLE.find((x) => x.code === logical)?.label} = ${keyLabel(physical)}`;
  },
  onKeysReset: () => { bindings = {}; applyBindings(); showKeysMenu(); },
  onTravel: () => void retryLoad(() => import('./world/travelSpots')).then((m) => {
    if (state !== 'paused') return; // während des Ladens weitergespielt
    travel = m.allSpots(home.properties, PLAYER_START.x, PLAYER_START.z);
    menus.showTravel(travel, () => menus.showPause());
  }).catch(() => {}),
  onTravelTo: async (i) => {
    const t = travel[i];
    if (!t || state !== 'paused') return;
    if (inBonn(t.x, t.z)) { // erst laden, dann hinstellen (Knopf zeigt es an)
      const b = document.querySelector<HTMLButtonElement>(`#menus button[data-act="travelto"][data-i="${i}"]`); if (b?.disabled) return; if (b) { b.disabled = true; b.textContent = 'Wird geladen …'; }
      await bonnGate.arrive(t.x, t.z); if (state !== 'paused') return;
    }
    if (interior) leaveShop();
    driving = null; riding = null;
    player.visible = true;
    player.rotation.y = t.heading; yaw = t.heading + Math.PI;
    player.position.set(t.x, groundHeight(t.x, t.z) + 0.1, t.z);
    vy = 0;
    city.update(t.x, t.z, 20);
    setState('resume');
    banner(t.name.toUpperCase());
  },
  onStats: () => {
    const back = state === 'paused' ? () => menus.showPause() : () => menus.showStart(!!loadSave());
    menus.showStats(statNow(), back);
  },
  onBail: () => {
    if (state !== 'dead' || !deathInfo || bailOffer === null || stats.money < bailOffer) return;
    const price = bailOffer; deathInfo = null; bailOffer = null;
    setState('respawn');
    stats.earn(-price);
    wanted.clear(); police.clear(); plates?.clear(); burglary?.reset(); aftermath.reset(); bountyRun?.caught(); bountySave = undefined; airOps?.abort(); // Einsatz vorbei, die Flugrekorde bleiben
    banner(`KAUTION BEZAHLT  -${money(price)}`);
  },
  onRespawn: async () => {
    if (state !== 'dead' || !deathInfo || wacheAuf) return;
    const w = wakeSpot(); if (inBonn(w.x, w.z) && deathInfo.text !== 'FESTGENOMMEN') { // erst die Kacheln am Krankenhaus laden, der Todesbildschirm bleibt so lange stehen
      wacheAuf = true; await bonnGate.arrive(w.x, w.z).catch(() => {}); wacheAuf = false; if (state !== 'dead' || !deathInfo) return;
    }
    const d = deathInfo; deathInfo = null;
    setState('respawn');
    respawnPlayer(d.text, d.penalty);
  },
});

/** Zustandswechsel mit allen Nebenwirkungen (Eingabe leeren, Overlays, Audio). */
function setState(ev: GameEvent): boolean {
  const s = nextState(state, ev);
  if (s === state) return false;
  state = s;
  if (state !== 'playing') cancelCine();
  keys.clear(); pressed.clear(); mouse.release();
  if (state !== 'playing' && pointerLocked()) document.exitPointerLock();
  if (state !== 'playing') hintEl.textContent = ''; // keine Hinweise wie „F: einsteigen“ über Tod, Pause oder Karte
  document.body.classList.toggle('in-menu', state === 'menu');
  document.body.classList.toggle('frozen', state !== 'playing');
  if (state === 'playing') { menus.hide(); bigMap?.close(); sfx.resume(); }
  else if (state === 'paused') { sfx.pause(); menus.showPause(); }
  else if (state === 'map') { menus.hide(); zeigeKarte(); }
  else if (state === 'menu') { sfx.pause(); minimap.visible = false; menus.showStart(!!loadSave()); }
  else if (state === 'dead') sfx.pause();
  return true;
}

function openMap(from: 'playing' | 'paused') { void bonnGate.loadMap(); mapReturn = from === 'paused' ? 'paused' : 'playing'; setState('map'); }
function closeMap() {
  if (state !== 'map') return;
  if (mapReturn === 'paused') { state = 'paused'; bigMap?.close(); menus.showPause(); keys.clear(); pressed.clear(); } else setState('closeMap');
}

/** Spiel beginnen oder fortsetzen; beim allerersten Mal mit Einweisung. */
function beginPlay() {
  saveEnabled = true; pristine = false;
  sfx.unlock();
  const go = () => boot.after(() => { yaw = player.rotation.y - Math.PI; setState('start'); }); // Kamera hinter die Figur, im Menü kreist sie
  if (tutorialSeen(localStorage)) go();
  else menus.showTutorial(() => { markTutorialSeen(localStorage); go(); });
}

let bailOffer: number | null = null;
/** Das Aufwachen lädt gerade Kacheln. */
let wacheAuf = false;
let deathFallDone = false;
function triggerDeath(text: string, penalty: number) {
  if (state !== 'playing') return;
  if (cineCtl.current?.kind === 'fall') return; // Zusammenbruch läuft noch
  if (!testMode && !deathFallDone && text !== 'FESTGENOMMEN' && !cineCtl.current && !driving && !riding && !flying && !interior) {
    startCine({ kind: 'fall', done: () => { deathFallDone = true; triggerDeath(text, penalty); deathFallDone = false; } });
    return;
  }
  if (testMode) { if (text === 'FESTGENOMMEN') progress.busted++; else progress.deaths++; respawnPlayer(text, penalty); return; }
  deathInfo = { text, penalty };
  if (text === 'FESTGENOMMEN') progress.busted++; else progress.deaths++;
  setState('die');
  if (text === 'FESTGENOMMEN') { // Wer nur gestohlen hat, kann sich freikaufen; bei schweren Taten gibt es keine Kaution
    const bail = wanted.lethal || wanted.stars >= 4 ? null : bailPrice(wanted.stars);
    bailOffer = bail;
    menus.showBusted(bail, bail !== null && stats.money >= bail, previewLoss(true, penalty), loadout.owned.size > 1);
  } else menus.showDeath(text, previewLoss(false, penalty));
}

/** Eingefrorenes Bild (Menü, Pause, Karte, Tod): nur Hintergrund und Karte zeichnen. */
function frozenFrame(dt: number) {
  pressed.clear();
  radio.setActive(false);
  if (state === 'menu') { // langsame Kamerafahrt um den Spieler
    yaw += dt * 0.08;
    city.update(player.position.x, player.position.z, 3);
    applyAtmosphere();
    updateCamera(dt);
    sky.position.copy(camera.position);
  } else if (state === 'map' && bigMap) {
    const px = player.position.x, pz = player.position.z;
    const dots = [...(bonnGate.funk?.punkte() ?? []), ...(kit?.bigMapDots(mapSource(300), px, pz, bigMap.range) ?? []), ...bizRun.mapDots(bizFlash()), ...(bountyRun?.mapDots() ?? []), ...(airOps?.mapDots() ?? [])];
    bigMap.draw({ px, pz, heading: driving ? driving.heading : player.rotation.y, dots, targets: withWaypoint(), route: navRoute(0, px, pz) });
  }
}
// Umschalt+N: Spielstand sofort zurücksetzen, nur für Tests im Dev-Modus (im Spiel geht das über „Neues Spiel“ mit Rückfrage)
if (import.meta.env.DEV) input.onKeyDown((e) => {
  if (e.code === 'KeyN' && e.shiftKey) { clearSave(); stopAutosave(); location.reload(); }
});

if (import.meta.env.DEV) void Promise.allSettled([cityBuilt, wildReady, beachLifeReady, driveSkillReady, navReady, railSceneReady, carDetailReady, loosePartsReady, umbrellasReady, overpassSceneReady, grassReady, riverSceneReady, lotSceneReady, facadeReady, specialReady, nightSceneReady, loadInterior(), loadTrams(), bizReady, loadAircraftModels(), loadAirArms(), investigationReady, phoneReady, kitReady, platesReady, burglaryReady, bigMapReady, wildlifeReady, countryReady, airTrafficReady, busPassengersReady, taxiFaresReady, buildingFireReady, trainPassengersReady, ringTrainReady, powerReady, landmarksReady, umlandReady, trainsReady, dispatchReady, stationsReady, holdupReady, questsReady, padConnected() ? loadPad() : null]).finally(() => installDebugApi({ // Tests starten erst, wenn Innenräume und Straßenbahn da sind
  bonn: bonnGate, get bounty() { return bountyRun; }, get plates() { return plates; }, get burglary() { return burglary; }, get airOps() { return airOps; }, get streetEvents() { return streetRun; },
  biz: bizRun, bizItems: () => bizItemsNow(interior?.kind ?? null).map((it) => it.label), runBizItem: (i: number) => bizItemsNow(interior?.kind ?? null)[i]?.run(),
  progress, railState,
  ramps,
  stunts,
  get driveSkill() { return driveSkill; },
  race,
  collectibles,
  get duty() { return dutyRun.duty; },
  get parken() { return parken; },
  homeTest: { props: PROPERTIES, home: () => home, pkgC: () => progress.pkgC, ausparken: () => homeUi?.homeItems('garage', homeCtx).find((q) => q.label.startsWith('Ausparken'))?.run() },
  get buslinie() { return dutySvc?.linienfahrt ?? null; },
  getDutySuspect: dutyRun.suspect,
  getDutyWreck: dutyRun.wreck,
  pickups,
  onKill,
  ui: { start: () => { saveEnabled = true; markTutorialSeen(localStorage); setState('start'); }, state: () => state, setState, setTestMode: (v: boolean) => { testMode = v; }, menus, bigMap: bigMap! },
  loadout,
  aiming,
  get shotHeard() { return gunplay!.shots.shotHeard; },
  grenades, gear,
  combo,
  explodeGrenade,
  explode,
  contactHuman,
  CONTACT_LOOKS,
  VehicleCls: Vehicle,
  SPECS: VEHICLE_SPECS,
  POLICE_SPEC,
  bullets,
  hitDebug,
  melee,
  get fireWeapon() { return gunplay!.fire.fireWeapon; }, get throwGrenade() { return gunplay!.fire.throwGrenade; },
  owned,
  taxiJob,
  get side() { return quests?.side; }, get fbi() { return quests?.fbi; }, get bonnStory() { return quests?.bonn; }, get quests() { return quests; },
  bankHeist: () => heistDir, loadHeist, blackout, ambientCrash,
  get phone() { return phoneKit!.menu; },
  get phoneEnv() { return phoneKit!.env; },
  dispatch,
  ejectedDrivers,
  debris,
  soldCars,
  jailTest: { start: startJail, state: () => jailer.state, arrest: () => startCine({ kind: 'bust', scene: custody?.arrest(player.rotation.y), done: () => {} }) },
  cine: () => cineCtl.current?.kind ?? null,
  shop: { enter: enterShop, leave: leaveShop, state: () => ({ interior: !!interior, menu: shopMenu }) },
  get story() { return quests?.story; },
  storyVehicles,
  info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures }),
  particles,
  sfx,
  saveGame,
  /** Eigene Flugzeuge und Boote (Hangar, Kommando). */
  fleet,
  radio,
  weather, rain,
  missions,
  setTime: (t: number) => { timeOfDay = t; }, kalender,
  /** Nässe der Böden (0 trocken … 1 nass), folgt sonst langsam dem Regen. */
  wet: wetUniform,
  /** Schießstand im Waffenladen. */
  range,
  get busPassengers() { return busPassengers!; },
  get railAudio() { return railAudio; },
  get umbrellas() { return umbrellas; }, get cockpit() { return cockpit; }, get tramPax() { return tramPax; }, get taxiFares() { return taxiFares; }, get refuse() { return refuse; }, get buildingFire() { return buildingFire; }, get signalBox() { return signalBox; }, get stationFx() { return stationFx; }, get railScene() { return railScene; }, get carDetail() { return carDetail; }, get looseParts() { return looseParts; }, get stopDecor() { return stopDecor; },
  get trains() { return trainList[0]; },
  get ringTrain() { return ringTrain!; },
  get riding() { return !!riding; },
  get powerWorks() { return powerWorks!; },
  get trainPassengers() { return trainPassengers[0]; }, get platformPax() { return platformPax; },
  tp: (x: number, z: number, heading = 0, y?: number, pit?: number) => { cancelCine(); if (pit !== undefined) pitch = pit; if (interior) leaveShop(); driving = null; riding = null; player.visible = true; player.rotation.y = heading; yaw = heading + Math.PI; player.position.set(x, y ?? groundHeight(x, z) + 0.1, z); vy = 0; city.update(x, z, 20); },
  /** Kamerawinkel setzen (Kamera sitzt bei yaw, blickt nach yaw + π), z. B. für freies Zielen aus dem Auto. */
  setYaw: (y: number) => { yaw = y; },
  carAiming,
  /** Nach `look` aus der Höhe: Sichtweite und Fernstadt sofort herstellen; liefert den Stand der Fernstadt. */
  airView: (builds = 0) => { updateAirView(builds); applyAtmosphere(); updateAirView(builds); return { lift: viewLift, far: camera.far, fog: fog.far, tiles: farCity?.tiles.size ?? 0, on: !!farCity?.group.visible }; },
  /** Bildschirmfotos mit `?manual`: Spieler beiseite, Kamera frei setzen (die Spielschleife bewegt sie dann nicht), Stadt um den Blickpunkt laden. */
  look: (cx: number, cy: number, cz: number, tx: number, ty: number, tz: number) => { player.position.set(cx + 40, groundHeight(cx + 40, cz + 40) + 0.1, cz + 40); player.visible = false; city.update(tx, tz, 20); camera.position.set(cx, cy, cz); camera.lookAt(tx, ty, tz); camera.updateMatrixWorld(); sky.position.copy(camera.position); bannerEl.style.display = 'none'; },
  stats,
  wanted,
  police,
  rescue,
  medics,
  get player() { return player; },
  /** Figur des Spielers (Posen wie handsUp); Getter, weil setOutfit sie ersetzt. */
  get playerHuman() { return playerHuman; }, get parkour() { return parkour; }, get fahrkarten() { return fahrkarten; },
  get trams() { return trams; },
  vehicles,
  traffic,
  get wildlife() { return wildlife!; }, get beachLife() { return beachLife; },
  get countryTraffic() { return countryTraffic!; },
  parkedCars,
  pedestrians,
  camsAt, secCams: () => camList, camOff, camHeads: () => camHeads,
  city,
  scene,
  renderer,
  camera,
  get airTraffic() { return airTraffic!; },
  aircraft,
  getFlying: () => flying,
  step: update,
  getDriving: () => driving,
  heist: () => ({ van: vans?.heist?.phase ?? null, shop: shopHoldup?.phase ?? 'idle', bags: vans?.bagCount ?? 0, robbed: vans?.van ? vans.robbed.has(vans.van) : null }),
  BANKVAN_SPEC,
  JEWELVAN_SPEC,
  repairCrew,
  aftermath,
})).catch(() => {});

// Leistungsanzeige (F3): FPS, Drawcalls, Dreiecke
const perfEl = document.getElementById('perf')!;
let perfOn = false, frames = 0, perfT = 0;
input.onKeyDown((e) => {
  if (hitDebug && e.code === 'F4') { e.preventDefault(); hitDebug.visible = !hitDebug.visible; banner(hitDebug.visible ? 'TREFFERKÖRPER AN' : 'TREFFERKÖRPER AUS'); }
  if (e.code === 'F3') { e.preventDefault(); perfOn = !perfOn; perfEl.style.display = perfOn ? 'block' : 'none'; }
});

// Start: Welt kurz vorwärmen (Hintergrund hinter dem Menü), dann Startmenü oder (nach "Neues Spiel") direkt los
for (let i = 0; i < 3; i++) update(0.016);
/** Startbildschirm; gezeichnet wird erst, wenn die Shader übersetzt sind (`render/firstFrame.ts`). Mit `?manual` sofort: Browsertests warten sonst doppelt. */
const boot = createBoot();
let drawing = manualTime;
if (noRender || drawing) boot.done();
document.body.classList.add('in-menu'); minimap.visible = false;
if (sessionStorage.getItem(SKIP_MENU_KEY)) { sessionStorage.removeItem(SKIP_MENU_KEY); beginPlay(); }
else menus.showStart(!!loadSave());
function tick() {
  try { frame(); } catch (e) { fault.crash(e); }
}
function frame() {
  const nowMs = performance.now(); const dt = (nowMs - lastFrameMs) / 1000; lastFrameMs = nowMs;
  if (gamepad) gamepad.poll(); else if (padConnected()) void loadPad();
  const look = gamepad?.analog;
  padLookT = Math.max(0, padLookT - dt);
  if (look && state === 'playing' && (look.lookX || look.lookY)) { // rechter Stick dreht die Kamera
    yaw -= look.lookX * 2.8 * Math.min(dt, 0.05); pitch = THREE.MathUtils.clamp(pitch + look.lookY * 1.8 * Math.min(dt, 0.05), pitchMin(), PITCH_MAX); padLookT = 1.2;
  }
  if (state === 'playing') { const fast = riding && keys.has('KeyY') && (isTrainCar(riding) ? !trainList[riding.track].manual && (trainList[riding.track].nextStop.dist > 150 || trainList[riding.track].atStation !== null) : isTramCar(riding) ? !!trams && ((riding.tram.sys ?? trams).nextStop(riding).dist > 60 || (riding.tram.sys ?? trams).atStop(riding)) : isRingCar(riding) ? riding.train.nextStop.dist > 200 || riding.train.atStation !== null : !((ride?.nextBusStop(riding)?.d ?? 999) < 45)) ? FAST_RIDE : 1; // Zeitraffer endet vor der Haltestelle
       if (!manualTime) { const st = frameSteps(dt); for (let k = 0; k < fast; k++) for (let j = 0; j < st.n; j++) update(st.h); } } else frozenFrame(dt); // Y im Bus: Zeitraffer
  const seen = driving ?? player.position; crownFocus.value.set(seen.x, (driving ? driving.group.position.y : player.position.y) + 1.5, seen.z);
  if (!noRender) {
    updateAirView(); updateLandmarks(); city.specialReach = specialReach * city.treeReach / 55; city.cull(camera); facadeScene?.update(city.lots, camera, city.treeReach / 55); bonnGate.town?.cull(camera, city.treeReach / 55); specialScene?.update(city.nearSpecials, state === 'playing' ? dt : 0); overpassScene?.showNear(city.nearSpecials); bridgeArches.showNear(city.nearSpecials); renderer.info.reset(); // mehrere Durchgänge je Bild (Nachbearbeitung): Zähler selbst zurücksetzen
    if (drawing) { const zurueck = bonnGate.bahn?.unterErde(scene); if (postFx) postFx.render(); else renderer.render(scene, camera); zurueck?.(); phoneKit?.afterRender(renderer.domElement); }
  }
  frames++;
  perfT += dt;
  if (perfT >= 0.5) {
    if (perfOn) {
      const i = renderer.info.render;
      perfEl.textContent = `${Math.round(frames / perfT)} FPS · ${i.calls} Calls · ${(i.triangles / 1000).toFixed(0)}k Dreiecke`;
    }
    frames = 0; perfT = 0;
  }
}

// Absicherung: Absturz in der Schleife, Grafikkontext verloren, Tab gewechselt (Logik in faultGuard.ts)
const faultEl = document.createElement('div');
faultEl.id = 'fault'; faultEl.setAttribute('role', 'alertdialog'); faultEl.setAttribute('aria-live', 'assertive');
document.body.appendChild(faultEl);
const FAULT_TEXT: Record<FaultView['kind'], [string, string]> = {
  crash: ['FEHLER', 'Das Spiel ist auf einen Fehler gestoßen. Der Spielstand wurde gesichert.'],
  'gpu-lost': ['GRAFIK UNTERBROCHEN', 'Die Grafikkarte wurde zurückgesetzt. Das Spiel wartet auf sie …'],
  'gpu-stuck': ['GRAFIK UNTERBROCHEN', 'Die Grafik kommt nicht zurück. Der Spielstand ist gesichert, bitte neu laden.'],
};
function showFault(v: FaultView | null) {
  faultEl.style.display = v ? 'flex' : 'none';
  if (!v) { faultEl.innerHTML = ''; return; }
  const [title, text] = FAULT_TEXT[v.kind];
  faultEl.innerHTML = `<div class="m-box"><div class="m-title small">${esc(title)}</div><div class="m-sub">${esc(text)}</div>`
    + (v.detail ? `<div class="m-hint">${esc(v.detail)}</div>` : '')
    + (v.canContinue ? '<button data-f="go">Weiterspielen versuchen</button>' : '')
    + (v.kind !== 'gpu-lost' ? '<button class="primary" data-f="reload">Neu laden</button>' : '') + '</div>';
  (faultEl.querySelector('button.primary, button') as HTMLButtonElement | null)?.focus();
}
faultEl.addEventListener('click', (e) => {
  const f = (e.target as HTMLElement).closest('button')?.dataset.f;
  if (f === 'go') fault.resume(); else if (f === 'reload') location.reload();
});
const fault = createFaultGuard({
  save: saveGame,
  stop: () => renderer.setAnimationLoop(null),
  start: () => { lastFrameMs = performance.now(); renderer.setAnimationLoop(tick); },
  pause: () => { if (state === 'playing') setState('pause'); },
  show: showFault,
  now: () => performance.now(),
  later: (ms, fn) => { setTimeout(fn, ms); },
  log: (e) => console.error(e),
});
addEventListener('error', (e) => { if (isOwnError(e.filename, location.origin) && e.error) fault.crash(e.error); });
addEventListener('unhandledrejection', (e) => console.error('Nicht behandelt:', e.reason)); // nur melden: Nachladen fängt seine Fehler selbst
renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fault.contextLost(); }); // preventDefault erlaubt die Wiederherstellung
renderer.domElement.addEventListener('webglcontextrestored', () => fault.contextRestored());
function onHidden() {
  if (!document.hidden) return;
  saveGame(); // Tab weg oder Mobilgerät schließt die Seite: lieber jetzt sichern
  if (state === 'playing' && !shopMenu) setState('pause'); // nach der Rückkehr nicht mitten in der Verfolgung weiterlaufen
}
document.addEventListener('visibilitychange', onHidden);
/** Shader vorab übersetzen (auch verborgene Effekte und Beläge fern vom Start), dann das erste Bild zeichnen. Danach ruckelt nichts mehr beim ersten Anblick. */
async function firstFrame() {
  const parts = [cityBuilt, wildReady, postLoad, railSceneReady, carDetailReady, umbrellasReady, overpassSceneReady, grassReady, riverSceneReady, lotSceneReady, facadeReady, specialReady, nightSceneReady, stopDecorReady, landmarksReady, umlandReady, trainsReady, ringTrainReady, tramLoad];
  void warmShaders(scene); // das meiste steht schon: übersetzen, während der Rest lädt
  await settled(parts, 6000);
  await new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); }); // die Startteile stellen ihre Meshes im nächsten Bild auf
  const sample = sampleChunkMeshes();
  sample.group.add(weaponMesh('pistol'));
  try {
    void warmShaders(scene); void warmShaders(sample.group, scene);
    warmDepth(renderer, scene, camera); postFx?.warm();
    await programsReady(programsOf(renderer), boot.report);
    touchPrograms(programsOf(renderer)());
  } catch (e) { console.warn('Shader-Vorbereitung:', e); } finally { sample.dispose(); }
  drawing = true;
  requestAnimationFrame(() => requestAnimationFrame(boot.done));
  if (!manualTime) {
    city.feed = traffic.busService.feed = chunkFeed ??= new ChunkFeed();
    void import('./render/prebuild').then((m) => m.inIdle(m.prebuild(), () => (state === 'playing' ? 7 : 2)), () => { /* dann eben beim ersten Auftauchen */ });
  }
  void Promise.allSettled(parts).then(() => import('./render/lateShaders')).then((m) => Promise.all([warmShaders(scene), warmShaders(m.lateShaders(), scene)])).then(() => touchPrograms(programsOf(renderer)())); // was erst danach ankam
  void roadFeelReady.then(() => { if (roadFeel) void warmShaders(roadFeel.marks.mesh, scene); });
  void gunFxReady.then(() => gunFx?.meshes.forEach((o) => { void warmShaders(o, scene); })).catch(() => {});
}
if (!noRender) void firstFrame();
renderer.setAnimationLoop(tick);
