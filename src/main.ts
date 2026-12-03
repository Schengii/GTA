import { manualTime, noRender } from './devFlags';
import { frameSteps } from './timestep';
import * as THREE from 'three';
import { ChunkManager } from './world/chunkManager';
import { BLOCK, ROAD, PRISON_BLOCK, HOSPITAL_BLOCK, groundHeight, decksIn, deckNear, CHUNK_SIZE, SCRAP_LOTS, lotCenter } from './world/city';
import { DEFAULT_SETTINGS, QUALITY, SETTINGS_KEY, changeSetting, parseSettings, pixelRatioFor, settingRows, type Settings } from './ui/settings';
import { Vehicle, VEHICLE_SPECS, type VehicleSpec, collideVehicles, impactDamage, roadConditions } from './vehicles/vehicle';
import { createHuman, randomLook } from './npc/human';
import { TaxiJob } from './gameplay/taxi';
import { Bullets, type Bullet } from './combat/bullets';
import { Grenades, blastDamage } from './combat/grenades';
import { AMMO_PACK, Loadout, WEAPONS, MeleeCombo, type WeaponId, type WeaponSpec } from './combat/weapons';
import { installAutoDispose } from './render/autoDispose';
import { EjectedDrivers } from './gameplay/ejected';
import { DebrisField } from './gameplay/debris';
import { createBankAlarm, createJail, jailTime, type LockupEnv } from './gameplay/lockups';
import { createShopHoldup } from './gameplay/holdup';
import { createStallRunner, createVanHeistRunner } from './gameplay/holdupWiring';
import { RepairCrew } from './traffic/repairCrew';
import { createShopCtx } from './ui/shopContext';
import { statRows } from './ui/statRows';
import { ramps } from './world/ramps';
import { buildRampMesh } from './world/rampMesh';
import { BridgeArches } from './world/bridgeArch';
import { COLLECTIBLE_COUNT, collectibleAt, collectibles, foundCount, markFound, pickupReward } from './world/collectibles';
import { buildPackageMesh, updatePackageMesh } from './world/collectibleMesh';
import { StuntTracker, STUNT_XP, hasStunt, stuntCount, stuntMessage } from './gameplay/stunts';
import { DispatchService, DISPATCH_INFO, dispatchableAt, type DispatchKind } from './traffic/dispatch';
import { PhoneMenu, taxiFare, FETCH_FEE, createJobBoard, type JobContact, type PhoneEnv, type NavTarget } from './gameplay/phone';
import { createPhoneView } from './ui/phone';
import { createPlaceLabel } from './ui/placeLabel';
import { createWeaponMenu } from './ui/weaponMenu';
import { heldModel, type HeldId } from './combat/models';
import { HitboxDebug } from './combat/debug';
import { HUMAN, aimAt, humanZone, pickAimTarget, rayCylinder, rayObb, vehicleTop, type AimCandidate, type Ray, type Zone } from './combat/hitbox';
import { PedestrianManager, type Ped } from './npc/pedestrians';
import { TrafficManager } from './traffic/trafficManager';
import { CountryTraffic } from './traffic/countryTraffic';
import { Wildlife } from './world/wildlife';
import { ParkedCars } from './vehicles/parkedCars';
import { RescueService } from './traffic/rescue';
import { MedicService, BRIBE, BRIBE_AMMO } from './traffic/medics';
import { BusPassengers } from './traffic/busPassengers';
import { makeWaterMaterial, waterTime, wetUniform } from './render/materials';
import { inCityRiver, riverBlockWater, RIVER_SWIM_Y } from './world/river';
import { CELL } from './world/dims';
import { biomeSky, SEA_LEVEL, PIER_X, PIER_Z, PIER_LEN, tunnelFloorAt } from './world/terrain';
import { signalState } from './traffic/signals';
import { BUST_PENALTY, DEATH_PENALTY, PENALTY_KEEP, PlayerStats, penaltyCap } from './gameplay/health';
import { Wanted } from './gameplay/wanted';
import { clearSave, loadSave, writeSave } from './gameplay/save';
import { Input, type InputTarget } from './ui/input';
import { createGamepad } from './ui/gamepadDom';
import { padLocalize } from './ui/gamepad';
import { installDebugApi } from './debugApi';
import { homeMenuHtml, interiorHint, shopMenuHtml } from './ui/shopMenu';
import { pullCameraOut, type ClipBox } from './render/cameraClip';
import { KEYMAP_KEY, REBINDABLE, bindingRows, keyLabel, localizeKeys, parseBindings, rebind, setKeyLayout, translate, type KeyBindings } from './ui/keymap';
import { KEY_HELP, helpHtml } from './ui/keyHelp';
import { prefersReducedMotion, shakeFactor } from './ui/motion';
import { saveToState, settlePendingDeath, snapshotToSave, type GameSnapshot, type PendingDeath } from './gameplay/saveState';
import { OUTFITS, PROPERTIES, accrueRent, buyProperty, syncVisuals, upgradeLevel, emptyHome, propertyPos } from './gameplay/home';
import { Pickups, emptyProgress, rollDrop, type Drop } from './gameplay/progress';
import { Sfx, sirenPan, type SirenEmitter, type SirenKind } from './audio/sfx';
const camDir = new THREE.Vector3();
import { TrainSystem, type TrainCar } from './trains/train';
import { TramSystem, TRAM_TOTAL, TRAM_STOP_SPOTS, type TramCar } from './trains/tram';
import { TrainPassengers } from './trains/passengers';
import { RAIL_H, RAIL_Z, STATIONS, stationX } from './world/rail';
import { Particles } from './render/particles';
import { Radio } from './audio/radio';
import { Rain, Weather, overcast } from './render/weather';
import { BOAT_SLOTS, FLEET, FLEET_PADS, type FleetKind, type FleetSave } from './gameplay/fleet';
import { HOME_TITLES, homeItems, type HomeCtx, type HomePage } from './ui/homeMenu';
import { XP, addXp, levelInfo, levelOf, levelReward, maxHealthFor, ownedCapFor, perkText, priceFactor, xpForReward } from './gameplay/level';
import { decodeVehicle, encodeVehicle, isTuned } from './gameplay/tuning';
import { createRobberyAftermath } from './gameplay/robberyAftermath';
import { PRIVATE_KINDS, SERVICE_KINDS, SHOPS, buy, type DealerVehicle, type ShopKind, carSellValue, robberyLoot, muggingLoot } from './gameplay/shops';
import { freeParkingSpot } from './world/parking';
import { homeDecor } from './world/interior';
import { INTERIOR_Y, ROOM, CLERK_Z, DOOR_Z, buildInterior, clampToRoom, pushOutOfBoxes, type Interior } from './world/interior';
import { hideSpot, type HideSpot } from './gameplay/hiding';
import { overpassHeight } from './world/overpass';
import { SoldCars } from './gameplay/carSale';
import { TaxiPassenger } from './gameplay/taxiPassenger';
import { runStoryCommands, type StoryExecEnv } from './gameplay/storyExec';
import { SIDE_CHAPTERS, StoryRunner, cellPos, type Cmd, type Line } from './gameplay/story';
import { streetAt } from './world/names';
import { BigMap, Minimap, TRAM_COLOR, type MapDot } from './ui/minimap';
import { SHOP_SYMBOLS, STATION_SYMBOLS, PARKHAUS_SYMBOL, SCRAP_SYMBOL, RAIL_SYMBOL, ATM_SYMBOL, STUNT_SYMBOL } from './ui/mapSymbols';
import { BANKVAN_SPEC, JEWELVAN_SPEC, isCashVan } from './traffic/trafficManager';
import { Menus, markTutorialSeen, nextState, penaltyPreview, tutorialSeen, type GameEvent, type GameState } from './ui/menus';
import { MissionManager } from './gameplay/missions';
import { PoliceManager, OFFICER_DAMAGE, ARMY_HELI_DAMAGE, POLICE_SPEC, type Officer } from './npc/police';
import { DutyJob, DUTY_NAMES, DUTY_XP, type DutyKind } from './gameplay/duty';
import { driveRoute, type RouteState } from './traffic/autodrive';
import { AirTraffic } from './traffic/airTraffic';
import { BridgeWalkers } from './npc/bridgeWalkers';
import { Aircraft, type FlightInput } from './vehicles/aircraft';
import { FLYABLES } from './world/airport';
import { airportY, biomeAt } from './world/terrain';
import { HELI_DAMAGE } from './npc/helicopter';
import { Clouds, HORIZON_COLOR, createSky, createStars } from './render/sky';
import { angleDelta } from './util/angle';
import { drawHitboxes } from './combat/hitboxView';
import { travelSpots } from './world/travelSpots';
import { atmosphereAt, formatClock, nightUniform, sunDirection } from './render/daynight';

// Start mitten auf einer Kreuzung
const START_X = BLOCK + ROAD / 2;
const START_Z = BLOCK + ROAD / 2;
/** Startpunkt des Spielers: Gehweg östlich der Startkreuzung (die Kreuzungsmitte liegt auf den Straßenbahngleisen). */
const PLAYER_START = { x: START_X + ROAD / 2 + 1.6, z: START_Z + 17 };

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
installAutoDispose(scene);
scene.background = new THREE.Color(HORIZON_COLOR);
const fog = new THREE.Fog(HORIZON_COLOR, 130, 340);
scene.fog = fog;

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 450);

const sky = createSky();
const clouds = new Clouds();
const stars = createStars();
scene.add(sky, clouds.group, stars);
const weather = new Weather();
const rain = new Rain();
scene.add(rain.lines);
let timeOfDay = 0.4; // Vormittag; ein Tag dauert 10 Minuten
const DAY_SECONDS = 600;

const hemi = new THREE.HemisphereLight(0xdcecff, 0x7d7a6c, 0.9);
/** Scheinwerfer des gefahrenen Autos (immer in der Szene, nachts hell, damit sich die Lichtanzahl der Shader nie ändert). */
const headlight = new THREE.SpotLight(0xfff0d0, 0, 70, 0.55, 0.65, 1.2);
scene.add(headlight, headlight.target);
/** Sichtbarer Lichtkegel (additiv, zum Ende hin ausgeblendet), nur nachts am gefahrenen Auto. */
const beamCone = (() => {
  const len = 26, g = new THREE.ConeGeometry(5.5, len, 18, 1, true);
  g.translate(0, -len / 2, 0); g.rotateX(-Math.PI / 2); // Spitze im Ursprung, Öffnung nach +z
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const k = 0.55 * (1 - pos.getZ(i) / len); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xfff0d0, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.visible = false; m.frustumCulled = false;
  return m;
})();
scene.add(beamCone);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 1.6);
sun.position.set(40, 60, 20);
sun.castShadow = true;
sun.shadow.camera.left = sun.shadow.camera.bottom = -55;
sun.shadow.camera.right = sun.shadow.camera.top = 55;
sun.shadow.camera.far = 220;
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

// Ferner Boden unter allem (nur in nicht geladenen Bereichen sichtbar), folgt dem Spieler. Stadt: Asphalt je Chunk, Wildnis: Geländenetze.
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(4000, 4000),
  new THREE.MeshLambertMaterial({ color: 0x3a3d42 }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// Meer und Flüsse: eine Wasserfläche auf Meereshöhe, folgt dem Spieler
const water = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), makeWaterMaterial());
water.rotation.x = -Math.PI / 2;
water.position.y = SEA_LEVEL;
water.renderOrder = 2;
scene.add(water);

// Stadt (Chunk-Streaming)
const city = new ChunkManager(scene, 1);
city.shadowLight = sun;
city.update(START_X, START_Z, 9);

// Spielfigur (Low-Poly)
let playerHuman = createHuman({ shirt: 0xd9531e, pants: 0x223355, skin: 0xf0c8a0, scale: 1.1 });
let player = playerHuman.group;
player.position.set(PLAYER_START.x, 0, PLAYER_START.z);
scene.add(player);

// Fahrzeuge: drei Parkplätze an der Straße vor dem Start
const vehicles: Vehicle[] = [
  new Vehicle(VEHICLE_SPECS.sport, START_X - 3.5, START_Z + 16, 0),
  new Vehicle(VEHICLE_SPECS.sedan, START_X + 3.5, START_Z + 30, Math.PI),
  new Vehicle(VEHICLE_SPECS.van, START_X - 3.5, START_Z + 44, 0),
  new Vehicle(VEHICLE_SPECS.taxi, START_X - 3.5, START_Z - 16, 0),
  new Vehicle(VEHICLE_SPECS.bus, START_X + 3.5, START_Z - 34, 0),
  new Vehicle(VEHICLE_SPECS.bike, START_X + 3.5, START_Z + 105, 0),
];
// Zwei Motorboote am Pier (Südstrand), im offenen Wasser neben dem Steg
for (const [dx, dz, h] of [[8, PIER_LEN - 4, 0.3], [-9, PIER_LEN + 8, -0.2]] as const) vehicles.push(new Vehicle(VEHICLE_SPECS.boat, PIER_X + dx, PIER_Z + dz, h));
for (const v of vehicles) scene.add(v.group);
let driving: Vehicle | null = null;
/** Fahrgast im Linienbus (Spieler unsichtbar, Bus fährt weiter seinen Rundkurs). */
/** Mitfahrt: Linienbus (Fahrzeug) oder Zug (Wagen). */
type Rideable = Vehicle | TrainCar | TramCar;
let riding: Rideable | null = null;
const isTrainCar = (r: Rideable): r is TrainCar => 'index' in r;
const isTramCar = (r: Rideable): r is TramCar => 'tram' in r;

// Leben in der Stadt: KI-Verkehr und Fußgänger
const traffic = new TrafficManager(scene, vehicles, 14);
traffic.hotspots = () => [...city.shopsNear(player.position.x, player.position.z, 500).filter((s) => s.kind === 'bank').map((s) => ({ x: s.x, z: s.z, bank: true })), ...city.shopsNear(player.position.x, player.position.z, 500).filter((s) => s.kind === 'jewelry').map((s) => ({ x: s.x, z: s.z, jewel: true })), ...city.stationsNear(player.position.x, player.position.z, 500).filter((s) => !s.kind || s.kind === 'police')];
const trains = new TrainSystem(scene);
/** Straßenbahn auf dem Ring (trains/tram.ts); Mitfahren mit B an der Haltestelle (TRAM_FARE). */
const trams = new TramSystem(scene);
trams.onHorn = (x, z) => { if (Math.hypot(x - player.position.x, z - player.position.z) < 80) sfx.horn(); };
const trainPassengers = new TrainPassengers(scene);
trains.onHorn = () => sfx.horn();
trains.onAnnounce = (t) => { if (riding && isTrainCar(riding)) banner(t); };
let trainHitCd = 0;
/** Schaden, wenn die fahrende Straßenbahn den Spieler zu Fuß erfasst. */
const TRAM_HIT_DAMAGE = 80;
const countryTraffic = new CountryTraffic(scene, vehicles, 9);
const wildlife = new Wildlife(scene, 14);
const parkedCars = new ParkedCars(scene, vehicles, 22);
const busPassengers = new BusPassengers(scene);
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
  if (d.kind === 'money') { stats.earn(d.amount); return `+$${d.amount}`; }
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
  stats.maxHealth = maxHealthFor(lv);
  stats.heal(stats.maxHealth * 0.25);
  const reward = ups.reduce((s, l) => s + levelReward(l), 0);
  stats.earn(reward);
  banner(`LEVEL ${lv}!  +$${reward}${ups.map(perkText).join('')}`);
}
function onKill(kind: 'ped' | 'cop', x: number, z: number) {
  if (kind === 'ped') { progress.kills++; if (police.witness(x, z)) { wanted.atLeast(8); wanted.markLethal(); } police.report(x, z); } else { progress.copKills++; wanted.atLeast(15); wanted.markLethal(); }
  gainXp(kind === 'ped' ? XP.kill : XP.copKill);
  dropAt(x, z);
}
const wanted = new Wanted();
const police = new PoliceManager(scene, vehicles);
/** Rettungsdienst (Verletzte ins Krankenhaus), Patienten wartet im Krankenhaus. */
let medics!: MedicService;
police.releasePatrol = (v) => { traffic.release(v); v.disposable = true; };
medics = new MedicService(scene, vehicles, pedestrians, { hospitals: (x, z, r) => city.stationsNear(x, z, r).filter((s) => s.kind === 'hospital') });
/** Notruf vom Handy: Streife, Rettungswagen und Feuerwehr fahren zum Spieler (traffic/dispatch.ts). */
const ejectedDrivers = new EjectedDrivers(scene);
const debris = new DebrisField(scene);
/** Bautrupp richtet umgefahrene Laternen und Ampeln wieder auf. */
const repairCrew = new RepairCrew(scene, vehicles, { spark: (x, y, z) => particles.sparks(x, y, z, 5), sound: (_k, x, z) => { const g = 1 - Math.hypot(x - player.position.x, z - player.position.z) / 60; if (g > 0.05) sfx.crash(3 * g); } });
const dispatch: DispatchService = new DispatchService(scene, vehicles, {
  arrived: (kind) => banner(`${DISPATCH_INFO[kind].name.toUpperCase()} IST DA`),
  near: (v) => Math.hypot(v.x - (driving ? driving.x : player.position.x), v.z - (driving ? driving.z : player.position.z)) < 35,
  notice: (_kind, text) => banner(text.toUpperCase()),
  serve: (kind, dt, done) => {
    const call = dispatch.calls.find((c) => c.kind === kind);
    if (!call) return;
    if (kind === 'ambulance') {
      stats.heal(stats.maxHealth / DISPATCH_INFO.ambulance.serveTime * dt);
      if (done) { stats.heal(stats.maxHealth); const fee = Math.min(DISPATCH_INFO.ambulance.fee, stats.money); stats.earn(-fee); banner(`VERSORGT  -$${fee}`); }
    } else if (kind === 'fire') {
      const fire = vehicles.find((v) => v.wrecked && v.burn > 0 && Math.hypot(v.x - call.r.v.x, v.z - call.r.v.z) < 90);
      if (fire) particles.emit(call.r.v.x, 2.6, call.r.v.z, (fire.x - call.r.v.x) / 0.55, 2.2, (fire.z - call.r.v.z) / 0.55, 0xbfe6ff, 0.28, 0.55, 0.6, 0.75);
      if (done) { for (const v of vehicles) if (v.wrecked && v.burn > 0 && Math.hypot(v.x - call.r.v.x, v.z - call.r.v.z) < 90) v.burn = Math.min(v.burn, 6); banner('BRAND GELÖSCHT'); }
    } else if (done) banner('STREIFE: ANZEIGE AUFGENOMMEN');
  },
});
const rescue = new RescueService(scene, vehicles, {
  skip: (v) => v === driving || v === riding || v === dutyWreck || dutyDoneWrecks.has(v) || v === dutySuspect?.v || owned.some((o) => o.v === v) || [...storyVehicles.values()].includes(v),
  spray: (x, y, z, tx, ty, tz) => particles.emit(x, y, z, (tx - x) / 0.55, (ty - y) / 0.55 + 2.2, (tz - z) / 0.55, 0xbfe6ff, 0.28, 0.55, 0.6, 0.75),
  smoke: (x, z) => particles.steam(x, 0.9, z),
  sound: (kind, x, z) => { const g = 1 - Math.hypot(x - (driving ? driving.x : player.position.x), z - (driving ? driving.z : player.position.z)) / 90; if (g > 0.05) sfx.tow(kind, g); },
});
const airTraffic = new AirTraffic(scene);
const bridgeWalkers = new BridgeWalkers(scene);
/** Flugfähige Maschinen am Flughafen (Einsteigen mit F in der Nähe). */
const aircraft: Aircraft[] = FLYABLES.map((f) => new Aircraft(f.kind, f.name, { x: f.x, z: f.z, y: airportY() + 0.1, heading: f.heading }, f.color, { jet: f.jet, scale: f.scale }));
for (const a of aircraft) scene.add(a.group);
/** Eigene Flugzeuge und Boote (Hangar-Service, siehe fleet.ts). */
const fleet: { kind: FleetKind; plane?: Aircraft; boat?: Vehicle }[] = [];
function addFleet(kind: FleetKind, at?: { x: number; z: number; heading: number }) {
  const def = FLEET[kind];
  if (kind === 'boat') {
    const n = fleet.filter((f) => f.boat).length, s = BOAT_SLOTS[n % BOAT_SLOTS.length];
    const p = at ?? { x: PIER_X + s.dx, z: PIER_Z + PIER_LEN + s.dz, heading: 0.4 };
    const v = new Vehicle({ ...VEHICLE_SPECS.boat, color: def.color }, p.x, p.z, p.heading);
    scene.add(v.group); vehicles.push(v);
    fleet.push({ kind, boat: v });
    return;
  }
  const n = fleet.filter((f) => f.plane).length, pad = FLEET_PADS[n % FLEET_PADS.length];
  const p = at ?? { x: pad.x, z: pad.z, heading: Math.PI / 2 };
  const a = new Aircraft(kind === 'heli' ? 'heli' : 'plane', 'Eigene ' + def.name, { x: p.x, z: p.z, y: airportY() + 0.1, heading: p.heading }, def.color, kind === 'jet' ? { jet: true, scale: 1 } : kind === 'plane' ? { scale: 0.75 } : {});
  scene.add(a.group); aircraft.push(a);
  fleet.push({ kind, plane: a });
}
/** Abstellposition für den Spielstand (Flugzeuge in der Luft kehren zum Platz zurück). */
function fleetSave(): FleetSave[] {
  return fleet.flatMap((f): FleetSave[] => {
    if (f.boat) return f.boat.wrecked ? [] : [{ kind: f.kind, x: f.boat.x, z: f.boat.z, heading: f.boat.heading }];
    const a = f.plane!;
    const parked = !a.crashed && a.y <= groundHeight(a.x, a.z, a.y) + 1.5;
    return [{ kind: f.kind, x: parked ? a.x : a.home.x, z: parked ? a.z : a.home.z, heading: parked ? a.heading : a.home.heading }];
  });
}
let flying: Aircraft | null = null;
const NO_INPUT: FlightInput = { throttle: 0, pitch: 0, turn: 0 };
const nearestAircraft = () => aircraft.find((a) => a !== flying && Math.hypot(a.x - player.position.x, a.z - player.position.z) < (a.kind === 'plane' ? 9 : 6) && Math.abs(a.y - player.position.y) < 4) ?? null;

function updateFlying(dt: number, a: Aircraft) {
  const k = (c: string) => (keys.has(c) ? 1 : 0);
  const input: FlightInput = a.kind === 'plane'
    ? { throttle: k('KeyW') - k('KeyS'), pitch: k('ArrowDown') + k('Space') - k('ArrowUp') - k('ShiftLeft'), turn: k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft') }
    : { throttle: k('Space') - k('KeyC') - k('ShiftLeft'), pitch: k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown'), turn: k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft') };
  const ground = groundHeight(a.x, a.z, a.y);
  let crashed = a.update(dt, input, ground, true);
  if (!crashed && (a.y < ground + 150) && (Math.abs(a.speed) > 8 || a.y > ground + 1)) { // Zusammenstoß mit Gebäuden, Masten, Bäumen oder Zäunen
    const s = Math.sin(a.heading), c = Math.cos(a.heading), len = a.kind === 'plane' ? 7 : 4, wing = a.kind === 'plane' ? 6 : 0;
    const pts: [number, number][] = [[0, 0], [len, 0], [-len, 0]];
    if (wing) pts.push([0, wing], [0, -wing]);
    for (const [f, sd] of pts) {
      if (city.solidAt(a.x + s * f + c * sd, a.y + 1.2, a.z + c * f - s * sd, a.kind === 'plane' ? 1.1 : 2.2)) { crashed = true; break; }
    }
    if (crashed) a.crashed = true;
  }
  if (!crashed) { // Zusammenstoß mit Verkehrsmaschine oder Hubschrauber: beide verunglücken
    const at = airTraffic.hit(a.x, a.y + 1, a.z, a.kind === 'plane' ? 5 : 3, true);
    if (at) { explodeGrenade(at.x, at.y, at.z); a.crashed = true; crashed = true; }
  }
  player.position.set(a.x, a.y, a.z);
  player.rotation.y = a.heading;
  vy = 0;
  if (crashed) {
    explodeGrenade(a.x, a.y + 1, a.z);
    stats.damage(999);
    a.reset();
    flying = null;
    player.visible = true;
    player.position.set(a.x + 4, groundHeight(a.x + 4, a.z), a.z);
    banner('ABGESTÜRZT');
    return;
  }
  const alt = Math.round(a.y - ground), kmh = Math.round(Math.abs(a.speed) * 3.6);
  const landed = a.onGround(ground) && Math.abs(a.speed) < 4;
  hintEl.textContent = `${a.name} · ${kmh} km/h · Höhe ${alt} m${a.kind === 'plane' ? ` · Gas ${Math.round(a.throttle * 100)} %` : ''}` + (landed ? ' · F: aussteigen' : a.kind === 'plane' ? ' · W/S Gas, A/D Kurve, Leertaste/Pfeil ↓ Nase hoch' : ' · Leertaste steigen, C sinken, W/S vor/zurück');
  if (landed && pressed.has('KeyF')) {
    flying = null;
    player.visible = true;
    const ox = a.x + Math.cos(a.heading) * (a.kind === 'plane' ? 6 : 4), oz = a.z - Math.sin(a.heading) * (a.kind === 'plane' ? 6 : 4);
    player.position.set(ox, groundHeight(ox, oz), oz);
    dragging = false;
  }
}
police.onMilitary.push(() => banner('DAS MILITÄR RÜCKT AN'));
police.onTrespass.push(() => { wanted.crime(3); banner('SPERRGEBIET! WACHEN SCHIESSEN'); });
police.stationsNear = (x, z, r) => city.stationsNear(x, z, r).filter((s) => !s.kind || s.kind === 'police');
/** Sichtlinie des Hubschraubers zum Spieler (Gebäude verdecken). */
police.copLos = (ax, az, bx, bz) => {
  const d = Math.hypot(bx - ax, bz - az) || 1;
  return !city.rayHit({ ox: ax, oy: 1.6, oz: az, dx: (bx - ax) / d, dy: 0, dz: (bz - az) / d }, d - 1.5, 'building');
};
police.onStrip.push((v) => { if (v === driving) banner('NAGELBAND – REIFEN PLATT'); sfx.crash(6); });
police.heliSight = (ax, ay, az, bx, by, bz) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz) || 1;
  return !city.rayHit({ ox: ax, oy: ay, oz: az, dx: dx / d, dy: dy / d, dz: dz / d }, d - 2, 'building');
};
const missions = new MissionManager();
missions.offerNear(START_X, START_Z);
const marker = new THREE.Group();
const beamMat = new THREE.MeshBasicMaterial({ color: 0xffd21f, transparent: true, opacity: 0.35, depthWrite: false, fog: false });
marker.add(new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 90, 20, 1, true), beamMat));
const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(4, 0.25, 8, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
marker.add(ringMesh);
marker.children[0].position.y = 45;
scene.add(marker);
// Story: Dialogfenster, Marker, markierte Fahrzeuge
const story = new StoryRunner(loadSave()?.story ?? 0);
const side = new StoryRunner(loadSave()?.side ?? 0, SIDE_CHAPTERS, true);
const storyVehicles = new Map<string, Vehicle>();
let dialogue: { lines: Line[]; i: number } | null = null;
const storyMarker = new THREE.Group();
storyMarker.add(new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 90, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xb06bff, transparent: true, opacity: 0.38, depthWrite: false, fog: false })));
storyMarker.children[0].position.y = 45;
storyMarker.add(new THREE.Mesh(new THREE.TorusGeometry(4, 0.25, 8, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe6d1ff, fog: false })));
scene.add(storyMarker);
const sideMarker = new THREE.Group();
sideMarker.add(new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 90, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x2fe0c0, transparent: true, opacity: 0.38, depthWrite: false, fog: false })));
sideMarker.children[0].position.y = 45;
sideMarker.add(new THREE.Mesh(new THREE.TorusGeometry(4, 0.25, 8, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xc8fff2, fog: false })));
scene.add(sideMarker);
// Läden: Innenräume liegen unter der Stadt (siehe world/interior.ts)
const interiors = new Map<ShopKind, Interior>();
let interior: { kind: ShopKind; data: Interior; cx: number; cz: number; prop?: string } | null = null;
/** Immobilien, Lager und Garage des Spielers (siehe gameplay/home.ts). */
let home = emptyHome();
let homePage: HomePage = 'main';
let homeMsg = '';
let shopMenu: ShopKind | null = null;
let lastDriven: Vehicle | null = null;
/** Gekaufte Fahrzeuge (bleiben bestehen und werden gespeichert). */
const owned: { key: DealerVehicle; v: Vehicle }[] = [];
const OWNED_COLORS = [0xc9302c, 0x2f6fb5, 0x2f8f4f, 0x202020, 0xe8e8e8, 0x6a3fa0];

/** Stellt ein gekauftes Fahrzeug an einen Platz. Wracks und Entfernte fallen aus der Liste. */
function addOwned(keyRaw: string, x: number, z: number, heading: number) {
  const { key: k0, tune } = decodeVehicle(keyRaw), key = k0 as DealerVehicle;
  for (let i = owned.length - 1; i >= 0; i--) if (owned[i].v.wrecked || !vehicles.includes(owned[i].v)) owned.splice(i, 1);
  if (owned.length >= ownedCapFor(levelOf(progress.xp))) return null;
  const base: VehicleSpec = VEHICLE_SPECS[key];
  const spec: VehicleSpec = { ...base, color: base.fixedColor ? base.color : OWNED_COLORS[Math.floor(Math.random() * OWNED_COLORS.length)] }; // immer eine eigene Kopie (Tuning ändert die Werte)
  const v = new Vehicle(spec, x, z, heading);
  if (isTuned(tune)) v.setTune(tune);
  scene.add(v.group);
  vehicles.push(v);
  owned.push({ key, v });
  return v;
}
// Kampf: Projektile, Nahkampf, Trefferkörper-Anzeige (F4)
const bullets = new Bullets(scene);
const hitDebug = new HitboxDebug(scene);
const reticleEl = document.getElementById('reticle')!;
const hitmarkEl = document.getElementById('hitmark')!;
const hurtEl = document.getElementById('hurt')!;
let meleeCd = 0, meleeT = 0, meleeVar: 0 | 1 | 2 = 0, hitmarkT = 0, hurtT = 0, recoilT = 0, shakeT = 0, combatTime = 0;
const loadout = Loadout.fromJSON(loadSave()?.weapons);
const grenades = new Grenades(scene);
const combo = new MeleeCombo();
const weaponEl = document.getElementById('weapon')!;
let wasReloading = false;
let bannerT = 0;

// HUD
const starsEl = document.getElementById('stars')!;
const moneyEl = document.getElementById('money')!;
const hpEl = document.getElementById('hp')!;
const bannerEl = document.getElementById('banner')!;
const missionEl = document.getElementById('mission')!;
const storyEl = document.getElementById('story')!;
const dialogEl = document.getElementById('dialog')!;
const shopEl = document.getElementById('shop')!;
const armorEl = document.getElementById('armor')!;
const lvlTxtEl = document.getElementById('lvltxt')!;
const lvlFillEl = document.getElementById('lvlfill')!;
const dialogWho = document.getElementById('dialogWho')!;
const dialogText = document.getElementById('dialogText')!;
const radioEl = document.getElementById('radio')!;
let crashCd = 0;
let airHitCd = 0;
const radio = new Radio();
const sfx = new Sfx();
/** Sichtweite der Grafikstufe (Faktor auf Nebel, Fernebene, Himmelskuppel) und Reichweite der vollen Baumform. */
let viewScale = 1;
/** Einstellungen aus dem Pausenmenü (Lautstärke, Schatten, Grafikstufe). */
let settings: Settings = (() => { try { return parseSettings(localStorage.getItem(SETTINGS_KEY)); } catch { return { ...DEFAULT_SETTINGS }; } })();
function applySettings() {
  radio.setVolume(settings.radio); sfx.setVolume(settings.sfx); sfx.setBusVolumes({ motor: settings.motor, siren: settings.sirens, env: settings.ambient });
  sun.castShadow = settings.shadows;
  // Grafikstufe: Pixeldichte, Schattenkarte, Sichtweite (Nebel wird pro Bild in updateSky mit viewScale gesetzt)
  const qp = QUALITY[settings.quality];
  renderer.setPixelRatio(pixelRatioFor(settings.quality, devicePixelRatio));
  if (sun.shadow.mapSize.x !== qp.shadowMap) { sun.shadow.mapSize.set(qp.shadowMap, qp.shadowMap); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  viewScale = qp.view;
  camera.far = 450 * viewScale; camera.updateProjectionMatrix();
  sky.scale.setScalar(viewScale);
  city.treeReach = qp.treeReach;
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* Speicher gesperrt */ }
}
applySettings();
const helpEl = document.getElementById('help')!;
/** Taxi-Dienst: Fahrgäste gibt es nur, wenn der Spieler ihn im Taxi mit J einschaltet. */
let taxiDuty = false;
const particles = new Particles(scene);
const unlockAudio = () => sfx.unlock();
addEventListener('keydown', unlockAudio);
addEventListener('mousedown', unlockAudio);
function banner(text: string) { bannerEl.textContent = text; bannerEl.style.opacity = '1'; bannerT = 2.5; }

// Verbrechen: Fußgänger überfahren
pedestrians.onWitness.push((x, z) => { police.report(x, z); });
pedestrians.onReport.push((x, z) => { wanted.crime(1.5); police.report(x, z); banner('EIN ZEUGE HAT DIE POLIZEI GERUFEN'); });
pedestrians.onHit.push((v) => { if (v === driving) { wanted.crime(1.5); if (police.witness(v.x, v.z)) { wanted.atLeast(8); wanted.markLethal(); } } });
pedestrians.onAttack.push((dmg) => { if (!driving && !interior) { stats.damage(dmg, 0.3); hurtEl.style.opacity = '1'; hurtT = 0.3; sfx.crash(4); } });
const speedEl = document.getElementById('speed')!;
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
  .then((m) => { setKeyLayout(m); helpEl.innerHTML = helpHtml(KEY_HELP, keyLabel); })
  .catch(() => { /* nicht verfügbar */ });
// Hinweistexte („E: Läden“) zeigen die belegte Taste: jede Zuweisung an #hint läuft durch localizeKeys
{
  const proto = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent')!;
  Object.defineProperty(hintEl, 'textContent', { configurable: true, get() { return proto.get!.call(this); }, set(v: string) { proto.set!.call(this, gamepad?.active ? padLocalize(String(v), gamepad.context) : localizeKeys(String(v), bindings)); } });
}
input.onKeyDown((e) => {
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyH' && !e.repeat && state === 'playing' && !interior) helpEl.classList.toggle('on'); // H: Steuerungshilfe
});
// Radio direkt im Tastendruck schalten (Browser erlauben Audio nur nach einer Nutzeraktion)
input.onKeyDown((e) => { if (e.code === 'KeyQ' && !e.repeat && driving && state === 'playing') { radio.next(); radioEl.textContent = radio.stationName; } });
let yaw = 0, pitch = 0.35, dragging = false;
/** Sekunden, in denen die Kamera nach einer Bewegung mit dem rechten Stick nicht von selbst nachdreht. */
let padLookT = 0;
const minimap = new Minimap();
// Stunt-Rampen im Umland (ein InstancedMesh) und Wertung der Sprünge im eigenen Fahrzeug
scene.add(buildRampMesh(ramps()));
/** Stahlbögen der Flussbrücken im Norden (nur in Spielernähe). */
const bridgeArches = new BridgeArches(scene);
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
// Versteckte Päckchen: aufheben zu Fuß oder im Fahrzeug, Geld je Fund, Bonus je Zehnerstufe
const pkgMesh = buildPackageMesh(collectibles());
scene.add(pkgMesh);
let pkgT = 0;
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
  updatePackageMesh(pkgMesh, collectibles(), progress.pkgA, progress.pkgB, pkgT);
}
const mapTargets: MapDot[] = [];
/** Eigene Markierung auf der großen Karte (Klick); erscheint auch auf der Minikarte. */
let waypoint: { x: number; z: number } | null = null;
const withWaypoint = (): MapDot[] => (waypoint ? [...mapTargets, { x: waypoint.x, z: waypoint.z, color: '#ffffff', label: 'Markierung' }] : mapTargets);
// Taxi-Fahrten: eigener Marker (orange) und wartender Fahrgast
const taxiJob = new TaxiJob();
const taxiMarker = new THREE.Group();
taxiMarker.add(new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 90, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xff9f1a, transparent: true, opacity: 0.4, depthWrite: false, fog: false })));
taxiMarker.children[0].position.y = 45;
taxiMarker.add(new THREE.Mesh(new THREE.TorusGeometry(4, 0.25, 8, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe0b0, fog: false })));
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
const BUS_COLOR = '#7fd0ff';
/** Straßenbahn auf den Karten: Haltestellen (gelb, weißer Rand) und die Bahnen selbst (weiß, Mittelteil). */
function tramDots(px: number, pz: number, range: number): MapDot[] {
  const out: MapDot[] = [];
  for (const st of TRAM_STOP_SPOTS) if (Math.abs(st.x - px) < range && Math.abs(st.z - pz) < range) out.push({ x: st.x, z: st.z, color: TRAM_COLOR, r: 3, ring: '#ffffff', kind: 'tram' });
  for (const c of trams.cars) if (c === c.tram.cars[1] && Math.abs(c.x - px) < range && Math.abs(c.z - pz) < range) out.push({ x: c.x, z: c.z, color: '#ffffff', r: 3.5, ring: TRAM_COLOR, kind: 'tram' });
  return out;
}
/** Parkhäuser um den Spieler (Chunk-Daten). */
/** Wo der Spieler gerade verborgen ist (für die Meldung beim Betreten eines Verstecks). */
let hideSpotNow: HideSpot | null = null;
function decksNearPlayer(px: number, pz: number, r: number) {
  const out: { cx: number; cz: number }[] = [];
  const kx0 = Math.floor((px - r) / CHUNK_SIZE), kx1 = Math.floor((px + r) / CHUNK_SIZE), kz0 = Math.floor((pz - r) / CHUNK_SIZE), kz1 = Math.floor((pz + r) / CHUNK_SIZE);
  for (let kx = kx0; kx <= kx1; kx++) for (let kz = kz0; kz <= kz1; kz++) for (const d of decksIn(kx, kz)) if (Math.hypot(d.cx - px, d.cz - pz) < r) out.push(d);
  return out;
}
const STATION_COLORS = { police: '#2a6bff', hospital: '#ff3b3b', prison: '#9aa0a6', school: '#f2c200', military: '#6b8e3a', airport: '#7fd0ff', fire: '#ff6a1a', ems: '#e8453c' };
const SHOP_COLORS: Record<ShopKind, string> = { hotel: '#b57edc', jewelry: '#e8c64a', house: '#d9b99a', office: '#6f8fb0', school: '#b5523a', kinder: '#f2c14e', kiosk: '#e07b1a', bank: '#2e9e5b', food: '#ff9d2e', gun: '#ff5a4a', garage: '#3fd0ff', dealer: '#ff6bd5', home: '#3ddc84', hospital: '#ff3b3b', market: '#3fa34d', police: '#2a6bff', prison: '#9aa0a6', military: '#6b8e3a', airport: '#7fd0ff', realtor: '#e8c64a', tower: '#7fd0ff', hangar: '#7fd0ff', barracks: '#6b8e3a', armory: '#6b8e3a', infirmary: '#6b8e3a' };
// Maus: Ein Klick ins Spiel fängt den Zeiger (Zeigersperre), danach dreht jede Bewegung die Kamera;
// Linksklick schießt (wie G), Rechtsklick zielt. Ohne Sperre (abgelehnt oder Esc) dreht Ziehen die Kamera.
let mouseFire = false, mouseAim = false, mouseFirePressed = false, lockLostAt = -1e9;
const pointerLocked = () => document.pointerLockElement === renderer.domElement;
const lockPointer = () => { try { void Promise.resolve(renderer.domElement.requestPointerLock?.()).catch(() => {}); } catch { /* nicht erlaubt */ } };
/** Waffe gezogen: G, Linksklick oder Rechtsklick gehalten. */
const gunDown = () => keys.has('KeyG') || mouseFire || mouseAim;
/** Abzug: G oder Linksklick gehalten. */
const triggerDown = () => keys.has('KeyG') || mouseFire;
const releaseMouse = () => { dragging = false; mouseFire = false; mouseAim = false; mouseFirePressed = false; };
addEventListener('mousedown', (e) => {
  if (state !== 'playing' || (e.target as Element | null)?.closest?.('button, input, select, a, [data-act], #phone')) return;
  if (!pointerLocked()) { dragging = true; if (e.button === 0) lockPointer(); return; } // erster Klick fängt nur den Zeiger
  if (e.button === 0) { mouseFire = true; mouseFirePressed = true; } else if (e.button === 2) mouseAim = true;
});
addEventListener('mouseup', (e) => { dragging = false; if (e.button === 0) mouseFire = false; else if (e.button === 2) mouseAim = false; });
addEventListener('contextmenu', (e) => { if (state === 'playing') e.preventDefault(); });
addEventListener('blur', releaseMouse);
document.addEventListener('pointerlockchange', () => {
  if (pointerLocked()) return;
  releaseMouse();
  if (state === 'playing' && !shopMenu && !dialogue) { lockLostAt = performance.now(); setState('pause'); } // Esc gibt den Zeiger frei: Pause wie bei Esc
});
addEventListener('mousemove', (e) => {
  if (state !== 'playing' || (!dragging && !pointerLocked())) return;
  const k = 0.005 * settings.mouse;
  yaw -= e.movementX * k;
  pitch = THREE.MathUtils.clamp(pitch + e.movementY * k * (settings.invertY ? -1 : 1), -0.2, 1.3);
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

let vy = 0;
let swimming = false, swimT = 0;
/** Setzt den Spieler an den nächsten trockenen Punkt Richtung Stadt. */
function rescueFromWater() {
  if (inCityRiver(player.position.x, player.position.z)) { // Stadtfluss: ans nächste Ufer
    const w = riverBlockWater(Math.floor(player.position.z / CELL));
    const x = player.position.x < (w.x0 + w.x1) / 2 ? w.x0 - 4 : w.x1 + 4;
    player.position.set(x, 0.25, player.position.z);
    return;
  }
  let x = player.position.x, z = player.position.z;
  const L = Math.hypot(x, z) || 1;
  for (let k = 0; k < 400 && groundHeight(x, z) < SEA_LEVEL + 0.5; k++) { x -= (x / L) * 8; z -= (z / L) * 8; }
  player.position.set(x, groundHeight(x, z), z);
}
const dir = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
let lastFrameMs = performance.now();
const ENTER_RANGE = 4;

function nearestVehicle(): Vehicle | null {
  let best: Vehicle | null = null;
  let bestD = ENTER_RANGE;
  for (const v of vehicles) {
    if (v.speed > 8 || v.wrecked || soldCars.has(v)) continue; // verkaufte Wagen gehören dem Käufer; fahrende Autos lassen sich nicht entern (Streifenwagen schon, wenn sie stehen)
    const d = Math.hypot(v.x - player.position.x, v.z - player.position.z);
    if (d < bestD) { best = v; bestD = d; }
  }
  return best;
}

/** Fahrpreis fürs Mitfahren im Linienbus. */
const BUS_FARE = 3;
/** Fahrpreis im Zug. */
const TRAIN_FARE = 6;
const TRAM_FARE = 2;
/** Zeitraffer im Bus (Y halten): so viele Spielschritte je Bild. */
const FAST_RIDE = 5;
/** Haltender Linienbus in Reichweite zum Mitfahren. */
function nearestBus(): Vehicle | null {
  for (const b of traffic.buses) {
    const v = b.vehicle;
    if (!v.wrecked && v.speed < 3 && Math.hypot(v.x - player.position.x, v.z - player.position.z) < 6) return v;
  }
  return null;
}

/** Nächste Haltestelle vor dem Bus (oder die, an der er gerade hält) mit Entfernung. */
function nextBusStop(bus: Vehicle) {
  const s = Math.sin(bus.heading), c = Math.cos(bus.heading);
  let best: { x: number; z: number; d: number } | null = null;
  for (const b of city.busStopsNear(bus.x, bus.z, 500)) {
    const dx = b.x - bus.x, dz = b.z - bus.z, ahead = dx * s + dz * c;
    if (ahead < -6) continue;
    const d = Math.hypot(dx, dz);
    if (!best || d < best.d) best = { x: b.x, z: b.z, d };
  }
  return best;
}
let lastStopAnnounced = '';
/** Mitfahrt im Zug: Anzeige des nächsten Halts, Aussteigen nur am Bahnsteig. */
function updateRidingTrain(_dt: number, car: TrainCar) {
  player.position.set(car.x, RAIL_H, car.z);
  const at = trains.atStation, nx = trains.nextStop;
  // Schnellreise (1-3): sofort zum Bahnsteig eines Bahnhofs
  for (let n = 0; n < STATIONS.length; n++) {
    if (!pressed.has(`Digit${n + 1}`)) continue;
    if (stats.money < 10) { banner('SCHNELLREISE $10 – ZU WENIG GELD'); break; }
    stats.earn(-10);
    trains.manual = false;
    const ex = stationX(STATIONS[n]) + 6, ez = RAIL_Z + 4.2;
    player.position.set(ex, groundHeight(ex, ez), ez);
    player.rotation.y = Math.PI; player.visible = true; riding = null;
    banner(`SCHNELLREISE: ${STATIONS[n].name.toUpperCase()}  -$10`);
    return;
  }
  if (pressed.has('KeyF')) { // Zugführer-Modus: nur am Bahnsteig übernehmen, nur im Stand abgeben
    if (!trains.manual && at) { trains.manual = true; trains.dwell = 0; banner('ZUGFÜHRER: W Gas · S Bremse · E Richtung'); }
    else if (trains.manual && trains.speed < 0.5) { trains.releaseManual(); banner('FAHRPLAN WIEDER AUTOMATISCH'); }
  }
  if (trains.manual) {
    trains.input = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    if (pressed.has('KeyE')) trains.reverse();
  }
  hintEl.textContent = (trains.manual ? `Zugführer · ${Math.round(trains.speed * 3.6)} km/h · nächster Halt ${nx.name} in ${Math.round(nx.dist)} m · W Gas · S Bremse · E Richtung · F abgeben` : (at ? `B: aussteigen (${at.name}) · F: Zugführer` : `Im Zug – nächster Halt ${nx.name} in ${Math.round(nx.dist)} m`) + ' · Y: Zeitraffer · 1-3: Schnellreise ($10)');
  if (pressed.has('KeyB') && at && !trains.manual) {
    const ex = car.x, ez = RAIL_Z + 4.2;
    player.position.set(ex, groundHeight(ex, ez), ez);
    player.rotation.y = Math.PI;
    player.visible = true;
    riding = null;
  }
}

/** Mitfahrt in der Straßenbahn: Anzeige der nächsten Haltestelle, Aussteigen am Halt auf den Gehweg (Türseite). */
function updateRidingTram(car: TramCar) {
  player.position.set(car.x, 0.3, car.z);
  const at = trams.atStop(car), nx = trams.nextStop(car), name = streetAt(nx.x, nx.z);
  if (at) {
    const key = `tram ${Math.round(nx.x)},${Math.round(nx.z)}`;
    if (key !== lastStopAnnounced) { lastStopAnnounced = key; banner('HALTESTELLE ' + name.toUpperCase()); }
  }
  hintEl.textContent = (at ? `B: aussteigen (${name})` : `In der Straßenbahn – nächster Halt ${name} in ${Math.round(nx.dist)} m`) + ' · Y: Zeitraffer (halten)';
  if (pressed.has('KeyB') && at) {
    const sp = trams.stopSpot(car.tram), along = 1.2;
    const ex = sp.x + Math.sin(sp.heading) * along, ez = sp.z + Math.cos(sp.heading) * along;
    player.position.set(ex, groundHeight(ex, ez), ez);
    player.rotation.y = sp.heading;
    player.visible = true;
    riding = null;
  }
}

function updateRiding(_dt: number, bus: Vehicle) {
  player.position.set(bus.x, bus.group.position.y, bus.z);
  const stop = nextBusStop(bus);
  const stopTxt = stop ? ` · Haltestelle ${streetAt(stop.x, stop.z)} in ${Math.round(stop.d)} m` : '';
  if (stop && stop.d < 9 && bus.speed < 1.5) {
    const key = `${Math.round(stop.x)},${Math.round(stop.z)}`;
    if (key !== lastStopAnnounced) { lastStopAnnounced = key; banner('HALTESTELLE ' + streetAt(stop.x, stop.z).toUpperCase()); }
  }
  hintEl.textContent = (bus.speed < 3 ? 'B: aussteigen' : 'Im Bus – aussteigen, sobald er hält') + ' · Y: Zeitraffer (halten)' + stopTxt;
  if (pressed.has('KeyB') && bus.speed < 3) {
    const s = Math.sin(bus.heading), c = Math.cos(bus.heading);
    const ex = bus.x + c * (bus.spec.width / 2 + 1.5), ez = bus.z - s * (bus.spec.width / 2 + 1.5);
    player.position.set(ex, groundHeight(ex, ez), ez);
    player.rotation.y = bus.heading;
    player.visible = true;
    riding = null;
  }
}


/** Zielen: G halten (nur zu Fuß, nicht im Laden). */
const aiming = () => !driving && !flying && !interior && gunDown();

/** Ducken (C halten, zu Fuß): 0 = aufrecht, 1 = geduckt. Senkt Figur und Trefferhöhe, damit niedrige Deckung (Autos, Mauern) Schüsse abfängt. */
let crouchK = 0;
const CROUCH_HEIGHT = 1.3;
const isCrouched = () => crouchK > 0.6;
function updateCrouch(dt: number) {
  const want = keys.has('KeyC') && !driving && !interior && !swimming;
  crouchK += ((want ? 1 : 0) - crouchK) * Math.min(1, dt * 12);
  if (Math.abs(crouchK) < 0.01) crouchK = 0;
  playerHuman.crouch(crouchK);
}

/** Auftraggeber der Story als Figuren: stehen neben dem Markierungsring (Voss im ersten Kapitel später an seiner Bar) und sehen dem Spieler nach. */
const CONTACT_LOOKS: Record<string, Parameters<typeof createHuman>[0]> = {
  Voss: { shirt: 0x24262e, pants: 0x16171c, skin: 0xd9a577, hair: 0x1a1410, hairStyle: 3, scale: 1.12 },
  Vinnie: { shirt: 0xb3261e, pants: 0x222226, skin: 0xc99366, hair: 0x1a1410, hairStyle: 1, scale: 1.1 },
  Rico: { shirt: 0x2f6a3a, pants: 0x3a3a2c, skin: 0xa8714a, hairStyle: 0, shortSleeves: true, scale: 1.12 },
  Maklerin: { shirt: 0xe8c64a, pants: 0x2a2a3a, skin: 0xf0c8a0, hair: 0x6b4423, hairStyle: 2, scale: 1.05 },
  Unteroffizier: { shirt: 0x6b8e3a, pants: 0x4a5a3a, skin: 0xd9a577, hair: 0x3a4a2a, hairStyle: 3, scale: 1.12 },
  Pilot: { shirt: 0xeeeeee, pants: 0x223355, skin: 0xf0c8a0, hair: 0x222222, hairStyle: 3, scale: 1.1 },
  Mechaniker: { shirt: 0x2f80e0, pants: 0x2f80e0, skin: 0xd9a577, hair: 0x2a2a2a, hairStyle: 3, scale: 1.1 },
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
    for (const runner of [story, side]) {
      const ch = runner.chapter;
      if (!ch) continue;
      const speaker = ch.intro.find((l) => l.who !== 'Kai' && l.who !== 'Erzähler')?.who;
      if (!speaker || shown.has(speaker)) continue;
      const atStart = runner.phase === 'offer' || runner.phase === 'intro';
      if (!atStart && ch.id !== 'ankunft') continue; // nur Voss wartet später an der Bar
      const goal = cellPos(atStart ? ch.start : ch.objectives[0] as { ci: number; cj: number });
      const x = goal.x + 3.6, z = goal.z + 3.4;
      if (Math.hypot(px - x, pz - z) > 160) continue;
      const h = contactHuman(speaker);
      h.group.visible = true; shown.add(speaker);
      h.group.position.set(x, groundHeight(x, z), z);
      h.group.rotation.y = Math.atan2(px - x, pz - z);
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
/** Türblatt für die Eintritts-Animation: schwingt am Ladeneingang nach außen auf. */
const animDoor = new THREE.Group();
const animDoorPivot = new THREE.Group();
{
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.4, 0.08), new THREE.MeshLambertMaterial({ color: 0x5a7fa6 }));
  leaf.position.set(0.6, 1.2, 0);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.2), new THREE.MeshLambertMaterial({ color: 0xd8d8d8 }));
  handle.position.set(1.05, 1.1, 0);
  animDoorPivot.add(leaf, handle);
  animDoorPivot.position.x = -0.6;
  animDoor.add(animDoorPivot);
  animDoor.visible = false;
  scene.add(animDoor);
}
function placeAnimDoor(tx: number, tz: number) {
  const sh = city.shopsNear(tx, tz, 1.5)[0];
  if (!sh) { animDoor.visible = false; return; }
  animDoor.position.set(sh.x - sh.nx * 0.82, groundHeight(sh.x, sh.z), sh.z - sh.nz * 0.82);
  animDoor.rotation.y = Math.atan2(sh.nx, sh.nz);
  animDoor.visible = true;
}
interface Cine { kind: 'car' | 'exit' | 'door' | 'fade' | 'bust' | 'fall' | 'wake'; veh?: Vehicle; t: number; dur: number; sx: number; sz: number; tx: number; tz: number; face: number; done: () => void; faded: boolean }
let cine: Cine | null = null;
/** Türen, die nach dem Ein- oder Aussteigen noch zufallen. */
const closingDoors: { v: Vehicle; k: number }[] = [];
function startCine(o: { kind: Cine['kind']; tx?: number; tz?: number; face?: number; done: () => void; veh?: Vehicle; from?: { x: number; z: number } }) {
  if (cine) return;
  const sx = o.from?.x ?? player.position.x, sz = o.from?.z ?? player.position.z, tx = o.tx ?? sx, tz = o.tz ?? sz;
  const dist = Math.hypot(tx - sx, tz - sz);
  cine = { kind: o.kind, t: 0, dur: o.kind === 'fade' ? 0.45 : o.kind === 'bust' ? 1.9 : o.kind === 'fall' ? 1.15 : o.kind === 'wake' ? 1.8 : Math.max(0.35, Math.min(0.8, dist / 4.5 + 0.2)), sx, sz, tx, tz, face: o.face ?? player.rotation.y, done: o.done, faded: false, veh: o.veh };
  dragging = false;
  keys.clear();
  if (o.kind === 'door' || o.kind === 'exit') sfx.door(true); else if (o.kind === 'fade') sfx.door(false);
  if (o.kind === 'door') placeAnimDoor(tx, tz); else animDoor.visible = false;
  if (o.kind === 'exit') { player.position.set(sx, groundHeight(sx, sz, player.position.y + 0.5), sz); player.visible = true; }
}
function updateCine(dt: number) {
  const c = cine!;
  if (stats.health <= 0 && c.kind !== 'fall') { cine = null; fadeEl.style.opacity = '0'; return; }
  c.t += dt;
  hintEl.textContent = '';
  const k = Math.min(1, c.t / c.dur), e = k * k * (3 - 2 * k);
  if (c.kind !== 'fade') { // zum Ziel gehen
    const walk = Math.min(1, k / 0.75);
    player.position.x = c.sx + (c.tx - c.sx) * walk; player.position.z = c.sz + (c.tz - c.sz) * walk;
    if (!interior) player.position.y = groundHeight(player.position.x, player.position.z, player.position.y + 0.5);
    const mv = Math.atan2(c.tx - c.sx, c.tz - c.sz);
    player.rotation.y += angleDelta(player.rotation.y, k < 0.75 && Math.hypot(c.tx - c.sx, c.tz - c.sz) > 0.3 ? mv : c.face) * Math.min(1, dt * 14);
    playerHuman.animate(k < 0.75 ? 3 : 0, dt);
    const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    if (c.kind === 'car') { // Tür auf, hineinbeugen
      playerHuman.crouch(k > 0.6 ? (k - 0.6) / 0.4 * 0.7 : 0);
      c.veh?.setDoor(ss(0.2, 0.55, k));
    } else if (c.kind === 'bust') { // Festnahme: Hände hoch (Waffenarm), in die Knie, Beamte stehen rundum
      playerHuman.handsUp(ss(0, 0.25, k)); // Hände hoch, dann auf die Knie
      playerHuman.kneel(ss(0.35, 0.8, k));
      bustBlinkEl.style.opacity = String(0.25 + 0.25 * Math.sin(c.t * 14));
    } else if (c.kind === 'fall') { // Tod: bricht zusammen, bleibt liegen
      playerHuman.fall(ss(0, 0.8, k));
    } else if (c.kind === 'wake') { // Aufwachen nach dem Krankenhaus: liegt, richtet sich auf
      playerHuman.fall(1 - ss(0.25, 0.95, k));
      fadeEl.style.opacity = String(Math.max(0, 1 - k * 2.2));
    } else if (c.kind === 'exit') { // Tür auf, aufstehen, Tür zu
      playerHuman.crouch(0.7 * (1 - ss(0, 0.35, k)));
      c.veh?.setDoor(k < 0.5 ? ss(0, 0.25, k) : 1 - ss(0.65, 0.95, k));
    }
  }
  if (c.kind === 'door') animDoorPivot.rotation.y = -1.75 * Math.min(1, Math.max(0, (k - 0.05) / 0.4));
  if ((c.kind === 'door' || c.kind === 'fade') && !c.faded && k > (c.kind === 'fade' ? 0.35 : 0.55)) { c.faded = true; fadeEl.style.opacity = '1'; }
  void e;
  if (c.t >= c.dur) {
    cine = null;
    animDoor.visible = false;
    if (c.kind === 'bust') { bustBlinkEl.style.opacity = '0'; playerHuman.handsUp(0); playerHuman.kneel(0); }
    if (c.kind === 'wake') { playerHuman.fall(0); fadeEl.style.opacity = '0'; }
    c.done();
    if (c.veh) { if (c.kind === 'car') closingDoors.push({ v: c.veh, k: 1 }); else c.veh.setDoor(0); }
    playerHuman.crouch(0);
    if (c.faded) fadeEl.style.opacity = '0'; // Überblendung wieder auf
  }
}

/** Zwischenanimation abbrechen (Teleport, Tod, Menüwechsel): Überblendung und Türen zurücksetzen. */
function cancelCine() {
  animDoor.visible = false;
  bustBlinkEl.style.opacity = '0'; playerHuman.handsUp(0); playerHuman.kneel(0);
  if (cine?.kind === 'wake') playerHuman.fall(0);
  if (cine?.veh) cine.veh.setDoor(0);
  cine = null;
  fadeEl.style.opacity = '0';
  playerHuman.crouch(0);
}

function updateDoors(dt: number) {
  for (let i = closingDoors.length - 1; i >= 0; i--) {
    const d = closingDoors[i];
    d.k -= dt * 4;
    d.v.setDoor(Math.max(0, d.k));
    if (d.k <= 0) closingDoors.splice(i, 1);
  }
}

function updateOnFoot(dt: number) {
  footMove(dt);
  if (interior) { footInterior(); return; }
  footWorld(dt);
  const at = footTargets();
  footStreetActions(at.door);
  footDoorAndCuff(at.door, at.forSale);
  footMugging(at.door);
  footBoard(at);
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
  if (dir.lengthSq() > 0) {
    dir.normalize().applyAxisAngle(up, yaw);
    const speed = (keys.has('ShiftLeft') && !aiming() && !isCrouched() ? 9 : 4.5) * (swimming ? 0.45 : 1) * (1 - 0.55 * crouchK) * (tilt > 0 ? Math.max(0.35, tilt) : 1);
    player.position.addScaledVector(dir, speed * dt);
    const target = Math.atan2(dir.x, dir.z);
    if (!aiming()) player.rotation.y += angleDelta(player.rotation.y, target) * Math.min(1, dt * 12);
    playerHuman.animate(speed, dt);
  } else {
    playerHuman.animate(0, dt);
  }
  if (aiming()) player.rotation.y = Math.atan2(-Math.sin(yaw), -Math.cos(yaw)); // Zielen: Blick in Kamerarichtung
  vy -= 25 * dt;
  player.position.y += vy * dt;
}

/** Im Innenraum: Wände, Möbel und Tresen sind solide, Boden auf Innenraumhöhe. */
function footInterior() {
  if (!interior) return;
  {
    const c = clampToRoom(player.position.x, player.position.z, interior.cx, interior.cz);
    // Tresen ist solide: nicht hinter den Tresen laufen
    const p = pushOutOfBoxes(c.x, c.z, interior.cx, interior.cz, interior.kind); // Möbel sind solide
    player.position.x = p.x;
    player.position.z = Math.max(p.z, interior.cz + CLERK_Z + 2.4);
    if (player.position.y <= INTERIOR_Y) { player.position.y = INTERIOR_Y; vy = 0; }
    interiorHints();
  }
}

/** Draußen: Gebäude, Straßenmöbel und Fahrzeuge schieben den Spieler heraus; Boden, Springen, Schwimmen (nach 30 s ans Ufer gespült). */
function footWorld(dt: number) {
  city.resolveCollisions(player.position, 0.45);
  for (const v of vehicles) { // Fahrzeuge sind solide
    const dx = player.position.x - v.x, dz = player.position.z - v.z;
    const s = Math.sin(v.heading), c = Math.cos(v.heading);
    const lx = dx * c - dz * s, lz = dx * s + dz * c; // lokal: x = rechts/links, z = vorwärts
    const hw = v.spec.width / 2 + 0.45, hl = v.spec.length / 2 + 0.45;
    if (player.position.y < 1.6 && Math.abs(lx) < hw && Math.abs(lz) < hl) {
      const ox = hw - Math.abs(lx), oz = hl - Math.abs(lz);
      let px = 0, pz = 0;
      if (ox < oz) px = Math.sign(lx || 1) * ox; else pz = Math.sign(lz || 1) * oz;
      player.position.x += px * c + pz * s;
      player.position.z += -px * s + pz * c;
    }
  }
  const terrain = groundHeight(player.position.x, player.position.z, player.position.y);
  const inRiver = player.position.y < 1 && inCityRiver(player.position.x, player.position.z);
  swimming = inRiver || terrain < SEA_LEVEL - 0.55;
  // Im Wasser schwimmt man an der Oberfläche (langsamer, kein Springen); wer lange schwimmt, wird ans Ufer gespült
  const floor = inRiver ? RIVER_SWIM_Y : swimming ? SEA_LEVEL - 0.7 : terrain;
  if (player.position.y <= floor) { player.position.y = floor; vy = 0; if (keys.has('Space') && !swimming && !isCrouched()) vy = 8; }
  swimT = swimming ? swimT + dt : 0;
  if (swimT > 30) { swimT = 0; rescueFromWater(); banner('AN LAND GESPÜLT'); }
}

/** Was in Reichweite ist (Fahrzeug, Flugzeug, Bus, Zug, Tür) und der passende Hinweis. */
function footTargets() {
  const near = nearestVehicle();
  const plane = !near ? nearestAircraft() : null;
  const bus = nearestBus();
  const trainCar = !bus && trains.atStation ? trains.carNear(player.position.x, player.position.z, 5) : null;
  const tramCar = !bus && !trainCar ? trams.boardable(player.position.x, player.position.z) : null;
  const door = city.shopNear(player.position.x, player.position.z, 1.6);
  const forSale = door && door.kind === 'home' && door.prop && !home.properties.includes(door.prop) ? PROPERTIES[door.prop] : null;
  hintEl.textContent = door ? (forSale ? `E: ${forSale.name} kaufen ($${forSale.price})` : door.kind === 'home' ? `E: ${PROPERTIES[door.prop ?? 'home']?.name ?? 'Zuhause'} betreten` : `E: ${SHOPS[door.kind].name} betreten`) : near ? `F: ${near.spec.name} einsteigen${bus === near ? ` · B: mitfahren ($${BUS_FARE})` : ''}` : bus ? `B: im Bus mitfahren ($${BUS_FARE})` : trainCar ? `B: mit dem Zug fahren (${TRAIN_FARE}) · ${trains.atStation!.name}` : tramCar ? `B: mit der Straßenbahn fahren ($${TRAM_FARE})` : '';
  return { near, plane, bus, trainCar, tramCar, door, forSale };
}
type FootTargets = ReturnType<typeof footTargets>;

/** Geldautomat, Marktstand (kaufen, ausrauben) und Geld-/Schmucktransporter. */
function footStreetActions(door: FootTargets['door']) {
  { // Geldautomat und Geldtransporter
    const px0 = player.position.x, pz0 = player.position.z;
    if (shopMenu === 'bank' && !interior && !city.atmNear(px0, pz0, 3.5)) { shopMenu = null; renderShopMenu(); }
    const atm = !door && !interior && !shopMenu ? city.atmNear(px0, pz0, 2.4) : null;
    if (atm) {
      hintEl.textContent = 'E: Geldautomat';
      if (pressed.has('KeyE')) { shopMenu = 'bank'; homePage = 'main'; homeMsg = ''; keys.clear(); renderShopMenu(); }
    }
    const stall = !door && !atm && !interior && !shopMenu && !vans.heist?.active ? city.stallNear(px0, pz0, 2.8) : null;
    if (shopMenu === 'market' && (interior || !city.stallNear(px0, pz0, 4.2))) { shopMenu = null; renderShopMenu(); } // vom Stand weggegangen
    if (stalls.holdup.active) {
      hintEl.textContent = stalls.holdup.phase === 'threat' ? 'Händler: Hände hoch …' : `Kasse wird geleert … ${Math.round(stalls.holdup.progress * 100)} %  (nicht wegbewegen)`;
    } else if (stall && gunDown() && stalls.holdup.phase === 'idle') {
      const k = `stall ${Math.round(stall.x)},${Math.round(stall.z)}`, lr = robbedShops.get(k), empty = lr !== undefined && progress.playSeconds - lr < ROBBERY_COOLDOWN;
      hintEl.textContent = empty ? 'Die Kasse ist leer' : 'E: Stand ausrauben';
      if (!empty && pressed.has('KeyE')) { if (stalls.startRob(stall)) sfx.unlock(); }
    } else if (stall) {
      hintEl.textContent = 'E: Marktstand (Obst und Gemüse)';
      if (pressed.has('KeyE')) { shopMenu = 'market'; homePage = 'main'; homeMsg = ''; keys.clear(); renderShopMenu(); }
    }
    const van = !door && !atm && !interior ? vehicles.find((v) => isCashVan(v.spec) && !v.wrecked && v.speed < 1.5 && !vans.robbed.has(v) && !vans.heist && Math.hypot(v.x - px0, v.z - pz0) < 4.5 && (v.hp < 60 || gunDown())) : undefined;
    if (vans.heist?.active && vans.van) {
      hintEl.textContent = vans.heist.phase === 'surrender' ? 'Besatzung steigt aus …' : vans.nearRear(vans.van, px0, pz0) ? `Heck wird aufgebrochen … ${Math.round(vans.heist.progress * 100)} %` : 'Zum Heck des Transporters gehen';
    } else if (van) {
      hintEl.textContent = van.spec === JEWELVAN_SPEC ? 'E: Schmucktransporter überfallen' : 'E: Geldtransporter überfallen';
      if (pressed.has('KeyE')) { vans.start(van); sfx.unlock(); }
    }
  }
}

/** Tür (betreten, Haus kaufen) und niedergeschlagene Beamte fesseln. */
function footDoorAndCuff(door: FootTargets['door'], forSale: FootTargets['forSale']) {
  if (door && pressed.has('KeyE')) {
    if (forSale) { const r = buyProperty(home, stats, door.prop!); banner(r.msg.toUpperCase()); saveGame(); }
    else if ((wanted.stars > 0 && !canHideIn(door.kind, door.prop) && door.kind !== 'police') || (door.kind === 'police' && wanted.stars >= 4)) enterShop(door.kind, door.x, door.z, door.prop); // verschlossen: nur Hinweis
    else startCine({ kind: 'door', tx: door.x, tz: door.z, face: Math.atan2(door.x - player.position.x, door.z - player.position.z), done: () => enterShop(door.kind, door.x, door.z, door.prop) });
  }
  { // Niedergeschlagenen Polizisten oder Soldaten fesseln und ausnehmen
    const cop = !door && !driving ? police.cuffable(player.position.x, player.position.z) : null;
    if (cop) {
      hintEl.textContent = cop.army || cop.soldier ? 'E: Soldaten fesseln und ausnehmen' : 'E: Polizisten fesseln und ausnehmen';
      if (pressed.has('KeyE')) { const loot = police.cuff(cop); if (loot > 0) { stats.earn(loot); wanted.atLeast(8); banner(`FESTGENOMMEN & AUSGENOMMEN  +$${loot}`); sfx.unlock(); } }
    }
  }
}

/** Überfall auf Passanten: Schusswaffe gezückt und gezielt (G), Passant in Reichweite und im Blickfeld. */
function footMugging(door: FootTargets['door']) {
  if (aiming() && !door && loadout.current === 'grenade' && pedestrians.peds.some((p) => p.state === 'walk' && !p.robbed && Math.hypot(p.x - player.position.x, p.z - player.position.z) < 6)) hintEl.textContent = 'Für einen Überfall eine Schusswaffe wählen (1-4)';
  if (aiming() && loadout.current !== 'grenade' && !door) {
    const fx = Math.sin(player.rotation.y), fz = Math.cos(player.rotation.y);
    let target: Ped | null = null, bd = 6.5;
    for (const p of pedestrians.peds) {
      if (p.state !== 'walk' || p.robbed || p.angry) continue;
      const dx = p.x - player.position.x, dz = p.z - player.position.z, d = Math.hypot(dx, dz);
      if (d < bd && d > 0.3 && (dx * fx + dz * fz) / d > 0.6) { bd = d; target = p; }
    }
    if (target) {
      hintEl.textContent = 'E: Passanten überfallen';
      if (pressed.has('KeyE') && pedestrians.rob(target)) {
        const loot = muggingLoot(Math.random());
        stats.earn(loot); progress.muggings++; gainXp(XP.mugging);
        wanted.crime(1.3);
        police.report(target.x, target.z);
        if (police.witness(target.x, target.z)) wanted.atLeast(3);
        banner(`ÜBERFALL  +$${loot}`);
        sfx.unlock();
      }
    }
  }
}

/** Einsteigen: Bus, Zug, Flugzeug, Fahrzeug. */
function footBoard({ near, plane, bus, trainCar, tramCar, door }: FootTargets) {
  if (bus && pressed.has('KeyB')) {
    if (stats.money < BUS_FARE) banner('FAHRSCHEIN $' + BUS_FARE + ' – ZU WENIG GELD');
    else { stats.earn(-BUS_FARE); banner('FAHRSCHEIN -$' + BUS_FARE); riding = bus; player.visible = false; dragging = false; return; }
  }
  if (trainCar && pressed.has('KeyB')) {
    if (stats.money < TRAIN_FARE) banner('FAHRKARTE $' + TRAIN_FARE + ' – ZU WENIG GELD');
    else { stats.earn(-TRAIN_FARE); banner('FAHRKARTE -$' + TRAIN_FARE); riding = trainCar; player.visible = false; dragging = false; return; }
  }
  if (tramCar && pressed.has('KeyB')) {
    if (stats.money < TRAM_FARE) banner('FAHRSCHEIN $' + TRAM_FARE + ' – ZU WENIG GELD');
    else { stats.earn(-TRAM_FARE); banner('STRASSENBAHN -$' + TRAM_FARE); riding = tramCar; player.visible = false; dragging = false; return; }
  }
  if (plane && !door) hintEl.textContent = `F: ${plane.name} einsteigen`;
  if (plane && pressed.has('KeyF') && !door) { flying = plane; player.visible = false; dragging = false; banner(plane.name.toUpperCase()); return; }
  if (near && pressed.has('KeyF')) {
    const s = Math.sin(near.heading), c = Math.cos(near.heading);
    const ex = near.x + c * (near.spec.width / 2 + 1), ez = near.z - s * (near.spec.width / 2 + 1); // Fahrertür (Seite, auf der man auch aussteigt)
    startCine({ kind: 'car', veh: near, tx: ex, tz: ez, face: Math.atan2(near.x - ex, near.z - ez), done: () => boardVehicle(near) });
  }
}

/** Einsteigen: Fahrzeug übernehmen (nach der Einstiegsanimation). */
function boardVehicle(near: Vehicle) {
  const wasAi = near.aiControlled;
  if (near.aiControlled) near.fuel = 25 + Math.random() * 75; // fremdes Auto: Tankinhalt zufällig
  fuelWarn = null;
  {
    driving = near;
    lastDriven = near;
    const wasDispatch = dispatch.release(near);
    if (wasAi && near.spec.kind !== 'bus') ejectedDrivers.spawn(near.x + Math.cos(near.heading) * 0.8, near.z - Math.sin(near.heading) * 0.8, near.group.position.y, near.heading); // Fahrer fliegt raus
    if (police.release(near) || (wasDispatch && near.spec.style === 'police')) { wanted.crime(2.5); wanted.atLeast(8); banner('STREIFENWAGEN GEKLAUT – VERFOLGUNG!'); } // Polizeiauto-Klau
    else if (near.aiControlled) { wanted.crime(0.8); if (police.witness(near.x, near.z)) wanted.atLeast(3); } // Auto-Klau: bei Zeugen Verhaftung
    rescue.release(near);
    medics.release(near);
    traffic.release(near); // übernommenes KI-Auto
    countryTraffic.release(near);
    if (owned.some((o) => o.v === near)) near.disposable = false; // eigener Wagen bleibt bestehen, auch weit weg (traffic.release markiert sonst jedes Auto als wegräumbar)
    player.visible = false;
    dragging = false;
    playerHuman.crouch(0);
    sfx.door(false);
  }
}

/** Fahrzeug, das nach F zum Aussteigen abbremst (über EXIT_SPEED); erneut F bricht ab. */
let exitPending: Vehicle | null = null;
/** Bis zu diesem Tempo (m/s, etwa 22 km/h) steigt man sofort aus. */
const EXIT_SPEED = 6;
function updateDriving(dt: number, v: Vehicle) {
  let throttle = gamepad?.analog.throttle || (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  if (pressed.has('KeyF') && (v.speed >= EXIT_SPEED || v.airborne)) exitPending = exitPending === v ? null : v;
  if (exitPending === v) throttle = v.speed > 0.3 ? -1 : 0; // zum Aussteigen bremsen
  { // Spritverbrauch: Tankinhalt sinkt mit Tempo, bei 0 geht der Motor aus
    v.fuel = Math.max(0, v.fuel - (0.006 + Math.abs(v.speed) * 0.0022 * (0.6 + 0.4 * Math.abs(throttle))) * dt);
    if (v.fuel <= 0) { throttle = 0; if (fuelWarn !== 'empty') { fuelWarn = 'empty'; banner('TANK LEER'); } }
    else if (v.fuel < 15 && fuelWarn === null) { fuelWarn = 'low'; banner('TANK FAST LEER · TANKSTELLE ODER K'); }
    else if (v.fuel >= 15) fuelWarn = null;
  }
  const steer = gamepad?.analog.moveX ? -gamepad.analog.moveX : (keys.has('KeyA') ? 1 : 0) - (keys.has('KeyD') ? 1 : 0);
  v.update(dt, { throttle, steer, handbrake: keys.has('Space') }, city);
  player.position.set(v.x, v.group.position.y, v.z);

  // Ankauf: an Werkstätten mit Autoankauf lassen sich fremde Autos verkaufen (nicht eigene, keine Story-Wagen, nicht bei Fahndung)
  const buyer = city.shopNear(v.x, v.z, 10);
  const foreign = !owned.some((o) => o.v === v) && ![...storyVehicles.values()].includes(v) && !v.wrecked;
  const canSell = !!buyer && buyer.kind === 'garage' && !!buyer.buys && foreign && v.speed < EXIT_SPEED;
  if (v.spec.name === 'Taxi' && pressed.has('KeyJ')) { taxiDuty = !taxiDuty; banner(taxiDuty ? 'TAXI-DIENST AN' : 'TAXI-DIENST AUS'); }
  const dk = DUTY_VEHICLE[v.spec.name];
  if (dk && pressed.has('KeyJ')) { dutyOn = !dutyOn; banner(dutyOn ? `${DUTY_NAMES[dk].toUpperCase()}: DIENST AN` : 'DIENST BEENDET'); }
  const taxiHint = v.spec.name === 'Taxi' ? (taxiDuty ? ' · J: Dienst beenden' : ' · J: Taxi-Dienst starten') : dk ? (dutyOn ? ' · J: Dienst beenden' : ' · J: Einsatzdienst starten') : '';
  hintEl.textContent = exitPending === v ? 'Bremst zum Aussteigen … (F: weiterfahren)' : v.speed < EXIT_SPEED ? (canSell ? `E: Auto verkaufen (+$${carSellValue(v.spec, v.hp)}) · F: aussteigen` : 'F: aussteigen') + taxiHint : '';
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
      banner(`AUTO VERKAUFT  +$${price}`);
      sfx.unlock();
      return;
    }
  }
  if ((pressed.has('KeyF') || exitPending === v) && v.speed < EXIT_SPEED && !v.airborne) {
    exitPending = null;
    const s = Math.sin(v.heading), c = Math.cos(v.heading), hw = v.spec.width / 2;
    // Austritt links neben der Tür; steht dort ein Hindernis, ein Stück vor oder zurück versetzen, sonst rechts
    let off = 0, side = 1;
    search: for (const sd of [1, -1]) for (const o of [0, 1.6, -1.6, 3.2, -3.2]) {
      if (!city.pushOutCircle(v.x + sd * c * (hw + 1) + s * o, v.z - sd * s * (hw + 1) + c * o, 0.6)) { off = o; side = sd; break search; }
    }
    const sx = v.x + side * c * 0.3, sz = v.z - side * s * 0.3, ex = v.x + side * c * (hw + 1) + s * off, ez = v.z - side * s * (hw + 1) + c * off;
    player.rotation.y = v.heading + side * Math.PI / 2;
    driving = null;
    startCine({ kind: 'exit', veh: v, from: { x: sx, z: sz }, tx: ex, tz: ez, face: v.heading, done: () => { player.rotation.y = v.heading; } });
  }
}

function updateCamera(dt: number) {
  updateCameraBase(dt);
  if (shakeT > 0 || recoilT > 0) { // Explosionsbeben und Rückstoß
    const k = (shakeT * 0.6 + recoilT * 1.5) * shakeFactor(prefersReducedMotion());
    camera.position.x += (Math.random() - 0.5) * k; camera.position.y += (Math.random() - 0.5) * k * 0.7; camera.position.z += (Math.random() - 0.5) * k;
  }
}

function updateCameraBase(dt: number) {
  // Im kleinen Raum weiterer Blickwinkel; bei Festnahme, Tod und Aufwachen zoomt die Kamera sanft heran bzw. wieder heraus
  const dramatic = cine && (cine.kind === 'bust' || cine.kind === 'fall' || cine.kind === 'wake') ? Math.min(1, cine.t / cine.dur) : 0;
  const zoom = cine?.kind === 'wake' ? 1 - dramatic : dramatic;
  const fov = (interior ? 80 : 65) - 11 * zoom;
  if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const cam = driving ?? riding;
  if (flying) {
    const a = flying;
    if (!(dragging || padLookT > 0)) { yaw += angleDelta(yaw, a.heading + Math.PI) * Math.min(1, dt * 2.5); pitch += (0.2 - pitch) * Math.min(1, dt * 2); }
    const dist = a.kind === 'plane' ? 18 : 15;
    camera.position.set(a.x + Math.sin(yaw) * Math.cos(pitch) * dist, a.y + 3.5 + Math.sin(pitch) * dist, a.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.position.y = Math.max(camera.position.y, groundHeight(camera.position.x, camera.position.z, a.y) + 1);
    camera.lookAt(a.x, a.y + 1.5, a.z);
  } else if (cam) {
    if (!(dragging || padLookT > 0)) {
      // Kamera schwenkt hinter das Fahrzeug
      yaw += angleDelta(yaw, cam.heading + Math.PI) * Math.min(1, dt * 3);
      pitch += (0.22 - pitch) * Math.min(1, dt * 3);
    }
    const dist = (cam.spec.kind === 'tram' ? 4 + TRAM_TOTAL * 0.75 : 5 + cam.spec.length) + cam.speed * 0.08; // Straßenbahn: hinter dem letzten Wagenteil
    const ty = (cam.spec.kind === 'train' ? 3.2 : cam.spec.kind === 'tram' ? 3.6 : cam.spec.kind === 'bus' ? 2.4 : 1.4) + cam.group.position.y;
    camera.position.set(
      cam.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      ty + Math.sin(pitch) * dist,
      cam.z + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    camera.position.y = Math.max(camera.position.y, groundHeight(camera.position.x, camera.position.z, cam.group.position.y) + 0.7); // nicht in Hängen versinken
    keepCameraOutOfWalls(cam.x, ty, cam.z, dt);
    camera.lookAt(cam.x, ty, cam.z);
  } else {
    const aim = aiming();
    if (aim && !(dragging || padLookT > 0)) pitch += (0.1 - pitch) * Math.min(1, dt * 6); // beim Zielen waagerecht blicken
    const dist = interior ? 6.4 : aim ? 4.6 : 7;
    // Zielen: Kamera über der rechten Schulter, damit das Fadenkreuz in der Bildmitte die Schussrichtung zeigt
    const sx = aim ? Math.cos(yaw) * 0.9 : 0, sz = aim ? -Math.sin(yaw) * 0.9 : 0;
    camera.position.set(
      player.position.x + sx + Math.sin(yaw) * Math.cos(pitch) * dist,
      player.position.y + 1.5 + Math.sin(pitch) * dist,
      player.position.z + sz + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    if (interior) { // Kamera bleibt im Raum
      const c = clampToRoom(camera.position.x, camera.position.z, interior.cx, interior.cz, 0.35);
      camera.position.x = c.x;
      camera.position.z = c.z;
      camera.position.y = Math.min(camera.position.y, INTERIOR_Y + ROOM.h - 0.3);
      camera.position.y = Math.max(camera.position.y, INTERIOR_Y + 0.4);
    }
    if (!interior) camera.position.y = Math.max(camera.position.y, groundHeight(camera.position.x, camera.position.z, player.position.y) + 0.7);
    if (!interior) keepCameraOutOfWalls(player.position.x, player.position.y + 1.5, player.position.z, dt);
    if (!interior) { // Kamera nicht in der Karosserie (z. B. am Heck eines Transporters)
      const boxes: ClipBox[] = [];
      for (const v of vehicles) {
        if (v === driving || Math.hypot(v.x - camera.position.x, v.z - camera.position.z) > 14) continue;
        boxes.push({ x: v.x, z: v.z, heading: v.heading, halfW: v.spec.width / 2, halfL: v.spec.length / 2, top: v.spec.bodyH + v.spec.cabinH + 0.3, y: v.group.position.y });
      }
      if (boxes.length) { const p = pullCameraOut(camera.position, { x: player.position.x, y: player.position.y + 1.5, z: player.position.z }, boxes); camera.position.set(p.x, p.y, p.z); }
    }
    let ax = 0, az = 0;
    if (interior) { // im Raum etwas vor die Figur schauen, damit Tresen und Einrichtung im Bild liegen
      const fx = player.position.x - camera.position.x, fz = player.position.z - camera.position.z, fl = Math.hypot(fx, fz) || 1;
      ax = (fx / fl) * 2.4; az = (fz / fl) * 2.4;
    }
    camera.lookAt(player.position.x + ax + (aiming() ? Math.cos(yaw) * 0.9 : 0), player.position.y + (interior ? 1.1 : 1.5) - 0.45 * crouchK, player.position.z + az + (aiming() ? -Math.sin(yaw) * 0.9 : 0));
  }
}

/** Erlaubter Abstand der Kamera vom Drehpunkt (zieht vor Hauswänden sofort heran, gibt danach weich nach). */
let camReach = Infinity;
const CAM_WALL_GAP = 0.35, CAM_MIN_REACH = 0.6, CAM_EASE_OUT = 8;
/** Kamera nicht hinter Hauswänden: Strahl vom Drehpunkt (Kopf bzw. Fahrzeug) zur Kamera; bei Treffer vor die Wand ziehen. */
function keepCameraOutOfWalls(px: number, py: number, pz: number, dt: number) {
  const dx = camera.position.x - px, dy = camera.position.y - py, dz = camera.position.z - pz, d = Math.hypot(dx, dy, dz);
  if (d < 0.5) return;
  const hit = city.rayHit({ ox: px, oy: py, oz: pz, dx: dx / d, dy: dy / d, dz: dz / d }, d + CAM_WALL_GAP, 'building');
  const want = hit ? Math.max(CAM_MIN_REACH, hit.t - CAM_WALL_GAP) : d;
  camReach = Math.min(want, d, camReach + dt * CAM_EASE_OUT);
  if (camReach < d) { const k = camReach / d; camera.position.set(px + dx * k, py + dy * k, pz + dz * k); }
}

/** Kleidung wechseln: neue Figur mit denselben Maßen an derselben Stelle. */
function setOutfit(i: number) {
  const o = OUTFITS[i];
  if (!o) return;
  home.outfit = i;
  const old = player;
  playerHuman = createHuman({ shirt: o.shirt, pants: o.pants, skin: 0xf0c8a0, scale: 1.1, hair: o.hair, hairStyle: o.hairStyle, shortSleeves: o.shortSleeves, shorts: o.shorts });
  player = playerHuman.group;
  player.position.copy(old.position); player.rotation.copy(old.rotation); player.visible = old.visible;
  scene.remove(old); scene.add(player);
}

let decor: THREE.Group | null = null, decorLevel = -1;
/** Garagen und das eigene Zuhause nehmen Flüchtige bis vier Sterne auf (Versteck: die Fahndung klingt dort ab). */
const canHideIn = (kind: ShopKind, prop?: string) => wanted.stars < 5 && (kind === 'garage' || (kind === 'home' && !!prop && home.properties.includes(prop)));
function enterShop(kind: ShopKind, dx: number, dz: number, prop?: string) {
  if (kind === 'police' && wanted.stars >= 4) { banner('DIE WACHEN SPERREN DIE TÜR'); return; }
  if (wanted.stars > 0 && !canHideIn(kind, prop) && kind !== 'prison' && (kind !== 'police' || wanted.stars >= 4) && kind !== 'military' && kind !== 'barracks' && kind !== 'armory' && kind !== 'infirmary') { banner('TÜR VERSCHLOSSEN'); return; } // Gefängnis (Kaution), Kommando und Kaserne (Sperrgebiet, Wachen) bleiben bei Fahndung offen
  let data = interiors.get(kind);
  if (!data) { data = buildInterior(kind); interiors.set(kind, data); }
  if (kind === 'home') { // Einrichtungsstufe der Immobilie als Schmuck im Wohnraum
    const lv = upgradeLevel(home, prop ?? 'home', 'comfort');
    if (decorLevel !== lv || !decor) { if (decor) data.group.remove(decor); decor = homeDecor(lv); decorLevel = lv; }
    data.group.add(decor);
  }
  data.group.position.set(dx, INTERIOR_Y, dz);
  data.guard?.fall(0); // Wachmann steht wieder
  scene.add(data.group);
  interior = { kind, data, cx: dx, cz: dz, prop };
  policeAlarmed = false;
  if (kind === 'police' && wanted.stars > 0) banner('DER WACHTMEISTER MUSTERT DICH · E: ZUM STELLEN');
  else if (wanted.stars > 0 && canHideIn(kind, prop)) banner('VERSTECKT · DIE FAHNDUNG KLINGT AB');
  if (prop && (home.rent[prop] ?? 0) >= 1) banner(`MIETE WARTET: $${Math.floor(home.rent[prop])}`);
  player.position.set(dx, INTERIOR_Y, dz + ROOM.hz - 1.8);
  player.rotation.y = Math.PI;
  vy = 0;
  yaw = 0;
  pitch = 0.42;
}

function leaveShop() {
  if (!interior) return;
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
  stats, loadout, owned, vehicles, scene,
  get priceFactor() { return priceFactor(levelOf(progress.xp)); },
  get ownedCap() { return ownedCapFor(levelOf(progress.xp)); },
  get prop() { return interior?.prop ?? 'home'; },
  get spot() { return interior ? { cx: interior.cx, cz: interior.cz } : null; },
  setPage: (p) => { homePage = p; },
  sleep: (pid) => {
    stats.health = stats.maxHealth;
    const cf = upgradeLevel(home, pid, 'comfort');
    if (cf > 0) stats.addArmor(25 * cf);
    timeOfDay = 0.3; saveGame();
    return cf > 0 ? 'Gut geschlafen auf der neuen Matratze: Panzerung nachgelegt. Spielstand gespeichert.' : 'Gut geschlafen. Spielstand gespeichert.';
  },
  forgetVehicle: (v) => { if (lastDriven === v) lastDriven = null; },
  addOwned: (key, x, z, h) => addOwned(key, x, z, h),
  gainXp: (n) => gainXp(n),
  rebuildHouse: () => { if (interior) city.reloadChunkAt(interior.cx, interior.cz); },
  setOutfit: (i) => setOutfit(i),
};
const homeItemsNow = () => homeItems(homePage, homeCtx);

/** Spritverbrauch: Warnstufe (damit der Hinweis nur einmal kommt). */
let fuelWarn: 'low' | 'empty' | null = null;
/** Offene Tankrechnung (im Kiosk bezahlen) und Ort der Tankstelle; wer wegfährt, begeht Tankbetrug. */
let fuelDebt = 0, fuelAt: { x: number; z: number } | null = null;
function payFuelDebt(): { ok: boolean; msg: string } {
  if (fuelDebt <= 0) return { ok: false, msg: 'Es ist keine Rechnung offen.' };
  const price = Math.ceil(fuelDebt);
  if (stats.money < price) return { ok: false, msg: `Du brauchst $${price}.` };
  stats.earn(-price); fuelDebt = 0; fuelAt = null;
  return { ok: true, msg: `Rechnung bezahlt: $${price}.` };
}
/** Benzinkanister in der Tasche; Pannenhilfe (Taste K) kostet mehr als ein Kanister. */
let canisters = 0;
const BREAKDOWN_FEE = 80;
function refuelHelp() {
  const v = driving ?? nearestVehicle();
  if (!v || interior || flying) return;
  if (v.fuel > 85) { banner('TANK NOCH VOLL GENUG'); return; }
  if (canisters > 0) { canisters--; v.fuel = Math.min(100, v.fuel + 30); fuelWarn = null; banner(`KANISTER LEER GEKIPPT (NOCH ${canisters})`); return; }
  if (!driving || v.fuel > 0) { banner('KEIN KANISTER (KIOSK, 25 $)'); return; }
  if (wanted.stars > 0) { banner('PANNENHILFE KOMMT NICHT BEI FAHNDUNG'); return; }
  if (stats.money < BREAKDOWN_FEE) { banner(`PANNENHILFE: ${BREAKDOWN_FEE} $ NÖTIG`); return; }
  stats.earn(-BREAKDOWN_FEE); v.fuel = 20; fuelWarn = null; banner(`PANNENHILFE: 20 % SPRIT, ${BREAKDOWN_FEE} $`);
}
/** Tankstelle: am Zapfsäulenplatz tanken, Tankbetrug beim Wegfahren ohne Zahlung. */
function updateFuelStation() {
  const pos = driving ? { x: driving.x, z: driving.z } : { x: player.position.x, z: player.position.z };
  if (fuelDebt > 0 && fuelAt && !interior && Math.hypot(pos.x - fuelAt.x, pos.z - fuelAt.z) > 45) {
    police.report(fuelAt.x, fuelAt.z); wanted.crime(1.2); wanted.atLeast(3);
    banner('TANKBETRUG! DIE POLIZEI WURDE GERUFEN');
    fuelDebt = 0; fuelAt = null;
  }
  if (!driving || interior) return;
  const pump = city.pumpNear(driving.x, driving.z, 4.5);
  if (!pump || driving.speed > 2.5 || driving.fuel > 97) return;
  const cost = Math.round((100 - driving.fuel) * 0.6);
  hintEl.textContent = `E: tanken (${Math.round(100 - driving.fuel)} % = $${cost}, bezahlen im Kiosk)`;
  if (pressed.has('KeyE')) {
    fuelDebt += (100 - driving.fuel) * 0.6; fuelAt = { x: pump.x, z: pump.z };
    driving.fuel = 100; fuelWarn = null; sfx.pump();
    banner(`GETANKT – RECHNUNG $${Math.ceil(fuelDebt)}, BITTE IM KIOSK BEZAHLEN`);
  }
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
const vans = createVanHeistRunner({
  witnessed: (x, z) => witnessHoldup(x, z, 15),
  scene, vehicles: () => vehicles,
  player: () => ({ x: player.position.x, y: player.position.y, z: player.position.z, heading: player.rotation.y }),
  onFoot: () => !driving && !flying && !interior,
  outsideVehicle: () => !driving && !interior,
  canBeShot: () => !driving && !interior && state === 'playing',
  aimKeyDown: gunDown,
  releaseTraffic: (v) => traffic.release(v),
  spawnEjected: (x, z, y, h) => ejectedDrivers.spawn(x, z, y, h),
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
const stalls = createStallRunner({
  witnessed: (x, z) => witnessHoldup(x, z, 8),
  scene, stallsNear: (x, z, r) => city.stallsNear(x, z, r), now: () => progress.playSeconds, banner,
  crime: (p) => wanted.crime(p), alarm: (x, z, r, n) => pedestrians.alarm(x, z, r, n), reportPolice: (x, z) => police.report(x, z),
  earn: (n) => stats.earn(n), holdupDone: () => { progress.holdups++; }, gainXp: () => gainXp(XP.holdup * 0.5),
  robbedShops, rnd: Math.random,
});

/** Bankgeschäfte am Schalter und am Geldautomaten. */
function bankAction(index: number): { ok: boolean; msg: string } {
  const take = (n: number) => { const x = Math.min(n, stats.bank); if (x <= 0) return { ok: false, msg: 'Auf dem Konto ist nichts.' }; stats.bank -= x; stats.money += x; return { ok: true, msg: `$${x} abgehoben.` }; };
  const put = (n: number) => { const x = Math.min(n, stats.money); if (x <= 0) return { ok: false, msg: 'Du hast kein Bargeld.' }; stats.money -= x; stats.bank += x; return { ok: true, msg: `$${x} eingezahlt.` }; };
  switch (index) {
    case 0: return take(100);
    case 1: return take(500);
    case 2: return take(stats.bank);
    case 3: return stats.money < 500 ? { ok: false, msg: 'So viel Bargeld hast du nicht.' } : put(500);
    case 4: return put(stats.money);
    default:
      if (stats.money + stats.bank >= 100) return { ok: false, msg: 'Du hast noch genug Geld.' };
      stats.earn(300);
      return { ok: true, msg: 'Die Bank gibt dir $300 Starthilfe.' };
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
    banner(`PATIENT ABGELIEFERT  +$${tip}`);
  }
}

function renderShopMenu(msg = '') {
  if (!shopMenu) { shopEl.style.display = 'none'; return; }
  if (shopMenu === 'home') {
    const title = HOME_TITLES[homePage] + (interior?.prop ? ' · ' + PROPERTIES[interior.prop].name : '');
    shopEl.innerHTML = homeMenuHtml(title, homeItemsNow().map((it) => it.label), msg || homeMsg || `Du hast $${stats.money}`, homePage === 'main');
  } else {
    const cur = shopMenu === 'garage' ? owned.find((e) => e.v === lastDriven) : undefined; // Tuning-Stufen des letzten eigenen Wagens
    const patient = shopMenu === 'hospital' && interior && medics.patientsAt(interior.cx, interior.cz).length ? { bribe: BRIBE, ammo: BRIBE_AMMO } : undefined; // nur gegen Bestechung herauszuholen
    const info = shopMenu === 'bank' ? `Bargeld $${stats.money} · Konto $${stats.bank}` : `Du hast $${stats.money}`;
    shopEl.innerHTML = shopMenuHtml({ kind: shopMenu, priceFactor: priceFactor(levelOf(progress.xp)), tune: cur?.v.tune, fuelDebt, patient, msg: msg || info });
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
  banner, hint: (t) => { hintEl.textContent = t; }, leaveShop: () => leaveShop(),
  wantedAtLeast: (h) => wanted.atLeast(h),
  sfx: { unlock: () => sfx.unlock(), crash: (n) => sfx.crash(n), shot: () => sfx.shot() },
  hurtPlayer: (d) => { stats.damage(d, 0.2); hurtEl.style.opacity = '1'; hurtT = 0.5; },
};
const bankAlarm = createBankAlarm(lockupEnv);
/** Folgen des Laden-Überfalls draußen (Passanten, Zeuge, Absperrung, Farbbeutel, Radiomeldung): gameplay/robberyAftermath.ts. */
const aftermath = createRobberyAftermath({
  rnd: () => Math.random(),
  banner,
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
const shopHoldup = createShopHoldup({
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
    if (interior) aftermath.robbed({ x: interior.cx, z: interior.cz, label: SHOPS[h.kind]?.name ?? 'Laden', loot, bank: h.kind === 'bank', alarmed: shopHoldup.alarmed });
    return loot;
  },
});
/** Tür des Gefängnisses (feste Lage). */
const PRISON_DOOR = { x: PRISON_BLOCK.i * CELL + BLOCK / 2, z: PRISON_BLOCK.j * CELL + BLOCK / 2 + 5.2 };
const jailer = createJail(lockupEnv, () => {
  const pr = PRISON_DOOR;
  enterShop('prison', pr.x, pr.z);
  player.position.set(pr.x - 5.6, INTERIOR_Y, pr.z + 1.2);
  player.rotation.y = Math.PI / 2; yaw = -Math.PI / 2;
});
const startJail = (stars: number) => jailer.start(stars);

function interiorHints() {
  if (!interior) return;
  if (jailer.state) return;
  if (shopMenu) { hintEl.textContent = ''; return; }
  const lz = player.position.z - interior.cz;
  const nearClerk = lz < CLERK_Z + 3.2 && !PRIVATE_KINDS.includes(interior.kind);
  const nearDoor = lz > DOOR_Z - 1.4;
  const key = `${Math.round(interior.cx)},${Math.round(interior.cz)}`;
  const lastRob = robbedShops.get(key), emptyTill = lastRob !== undefined && progress.playSeconds - lastRob < ROBBERY_COOLDOWN;
  if (interior.kind === 'police' && gunDown() && !policeAlarmed) { // Waffe in der Wache: sofortiger Alarm
    policeAlarmed = true; wanted.crime(10); wanted.atLeast(15); police.report(interior.cx, interior.cz);
    interior.data.clerk?.handsUp(1); interior.data.clerk?.animate(0, 0);
    bankAlarm.start(); // Türen verriegelt, der Beamte im Raum schießt (V schlägt ihn nieder)
    banner('WAFFE GEZOGEN! TÜREN ZU · BEAMTER SCHIESST');
  }
  const armedAim = gunDown() && interior.kind !== 'home' && (!SERVICE_KINDS.includes(interior.kind) || interior.kind === 'bank');

  hintEl.textContent = interiorHint({ kind: interior.kind, nearClerk, nearDoor, armedAim, emptyTill });
  if (shopHoldup.active) { // Überfall läuft: Fortschritt anzeigen, Menü gesperrt
    hintEl.textContent = shopHoldup.phase === 'threat' ? 'Verkäufer: Hände hoch …' : `Kasse wird geleert … ${Math.round(shopHoldup.progress * 100)} %  (nicht wegbewegen)`;
    return;
  }
  if (nearClerk && armedAim && !emptyTill && pressed.has('KeyH') && shopHoldup.phase === 'idle') {
    holdupShop = { key, kind: interior.kind };
    shopHoldup.start(interior.kind === 'bank');
    sfx.unlock();
    return;
  }
  if (pressed.has('KeyE')) {
    if (nearClerk) {
      if (emptyTill && interior.kind !== 'home') banner('DER VERKÄUFER WEIGERT SICH');
      else { shopMenu = interior.kind; homePage = 'main'; homeMsg = ''; keys.clear(); renderShopMenu(); }
    } else if (nearDoor) { if (bankAlarm.state) banner('TÜR VERRIEGELT'); else startCine({ kind: 'fade', done: () => leaveShop() }); }
  }
}

// Esc: Pause (im Laden und im Dialog schließt Esc zuerst diese); M: große Karte
input.onKeyDown((e) => {
  if (e.repeat) return;
  if (e.code === 'Escape') {
    if (state === 'playing') { if (!shopMenu && !dialogue) setState('pause'); }
    else if (state === 'paused' && performance.now() - lockLostAt > 300) setState('resume'); // nicht dasselbe Esc, das eben den Zeiger freigab
    else if (state === 'map') closeMap();
  } else if (e.code === 'KeyM') {
    if (state === 'playing' && !interior && !shopMenu && !dialogue) openMap('playing');
    else if (state === 'map') closeMap();
  }
});

// Waffenmenü (Tab), Tasten 1 bis 5 und Mausrad: siehe ui/weaponMenu.ts
gamepad = createGamepad({
  context: () => (menus.visible ? 'menu' : state === 'map' ? 'map' : state !== 'playing' ? 'menu' : dialogue ? 'dialogue' : shopMenu ? 'shop' : phone.open ? 'phone' : flying ? 'air' : driving ? 'car' : 'foot'),
  menuRoot: () => menus.el,
  paused: () => state === 'paused',
  onConnect: () => banner('CONTROLLER ERKANNT · MENÜ-TASTE ZEIGT DIE BELEGUNG'),
});
createWeaponMenu(loadout, document.getElementById('wmenu')!, () => state === 'playing' && !shopMenu && !dialogue && !interior && !phone.open, () => state === 'playing');

/** Kaufkontext für Läden (ui/shopContext.ts): frisch pro Kauf, damit Level und Preisfaktor aktuell sind. */
const shopCtx = () => createShopCtx({
  stats, loadout, wanted, police, weather, home, vehicles, aircraft, fleet, owned,
  xp: () => progress.xp, lastDriven: () => lastDriven, flying: () => flying, interior: () => interior,
  bankAction: (i) => bankAction(i), payFuelDebt: () => payFuelDebt(),
  setTimeOfDay: (t) => { timeOfDay = t; }, save: () => saveGame(),
  addCanister: () => { if (canisters >= 3) return false; canisters++; return true; },
  addOwned: (key, x, z, h) => addOwned(key, x, z, h), addFleet: (k) => addFleet(k), gainXp: (n) => gainXp(n),
  teleport: (x, z) => { leaveShop(); player.position.set(x, groundHeight(x, z) + 0.1, z); city.update(x, z, 20); vy = 0; },
});

/** Handy (Taste P): Notruf, Taxi, Wagen holen, Bank, Navi (gameplay/phone.ts, ui/phone.ts). */
const phonePos = () => ({ x: driving ? driving.x : player.position.x, z: driving ? driving.z : player.position.z });
const phoneBlock = (): string | null => jailer.state ? 'Dein Handy wurde einkassiert.' : cine ? 'Gerade nicht möglich.' : null;
const nearest = (list: { x: number; z: number }[]) => { const p = phonePos(); return list.slice().sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; };
const jobBoard = createJobBoard();
/** Auftrag, den ein Kontakt per SMS vergeben hat (Bonus, Hitze bei heißer Ware). */
let smsJob: JobContact | null = null;
const phoneEnv: PhoneEnv = {
  money: () => stats.money, bank: () => stats.bank, stars: () => wanted.stars,
  emergency: (kind: DispatchKind) => {
    const bl = phoneBlock(); if (bl) return bl;
    const p = phonePos(), info = DISPATCH_INFO[kind];
    if (interior) return 'Drinnen kommt kein Einsatzwagen. Geh nach draußen.';
    if (!dispatchableAt(p.x, p.z)) return 'Hier draußen findet dich kein Einsatzwagen. Geh in die Stadt.';
    if (kind === 'police' && wanted.stars > 0) { wanted.crime(2); wanted.atLeast(8); return 'Das war keine gute Idee: Der Anruf wurde zurückverfolgt!'; }
    if (dispatch.busy(kind)) return `${info.name} ist schon unterwegs.`;
    if (kind === 'ambulance' && stats.health >= stats.maxHealth) return 'Dir fehlt nichts.';
    if (kind === 'ambulance' && stats.money < info.fee) return `Zu teuer: $${info.fee} nötig.`;
    if (kind === 'fire' && !vehicles.some((v) => v.wrecked && v.burn > 0 && Math.hypot(v.x - p.x, v.z - p.z) < 90)) return 'Hier brennt nichts.';
    if (!dispatch.call(kind, p.x, p.z)) return 'Kein Fahrzeug verfügbar. Versuch es auf einer Straße in der Stadt.';
    return kind === 'ambulance' ? `Rettungswagen unterwegs. Bleib auf der Straße (${'$'}${info.fee} bei Behandlung).` : `${info.name} ist unterwegs.`;
  },
  taxiToWaypoint: () => {
    const bl = phoneBlock(); if (bl) return bl;
    if (interior) return 'Geh erst nach draußen.';
    if (driving || riding) return 'Steig erst aus.';
    if (wanted.stars > 0) return 'Der Fahrer nimmt dich nicht mit: Du wirst gesucht.';
    if (!waypoint) return 'Setze erst eine Markierung (Karte M oder Navi).';
    const p = phonePos(), dist = Math.hypot(waypoint.x - p.x, waypoint.z - p.z), fare = taxiFare(dist);
    if (dist < 80) return 'Das Ziel ist zu nah, geh zu Fuß.';
    if (stats.money < fare) return `Zu teuer: $${fare} nötig.`;
    const w = waypoint;
    phone.hide(); phoneView.render();
    startCine({ kind: 'fade', done: () => {
      stats.earn(-fare);
      player.position.set(w.x, groundHeight(w.x, w.z) + 0.1, w.z); city.update(w.x, w.z, 20); vy = 0;
      waypoint = null;
      banner(`TAXI ANGEKOMMEN  -$${fare}`);
    } });
    return `Taxi unterwegs: $${fare}`;
  },
  fetchCar: () => {
    const bl = phoneBlock(); if (bl) return bl;
    const o = lastDriven ? owned.find((e) => e.v === lastDriven) : undefined;
    if (!o) return 'Du brauchst einen eigenen Wagen (zuletzt gefahren).';
    if (driving) return 'Du sitzt schon im Auto.';
    if (o.v.wrecked) return 'Totalschaden. Der Wagen kommt nicht mehr.';
    if (!vehicles.includes(o.v)) return 'Der Wagen steht in der Garage.';
    if (stats.money < FETCH_FEE) return `Zu teuer: $${FETCH_FEE} nötig.`;
    const p = phonePos();
    const spot = freeParkingSpot(p.x, p.z, (x, z) => !vehicles.some((w) => w !== o.v && Math.hypot(w.x - x, w.z - z) < 5.5));
    if (!spot) return 'Kein Parkplatz in der Nähe.';
    stats.earn(-FETCH_FEE);
    o.v.x = spot.x; o.v.z = spot.z; o.v.heading = spot.heading; o.v.vx = 0; o.v.vz = 0;
    o.v.group.position.y = groundHeight(spot.x, spot.z); o.v.sync();
    return `Dein ${o.v.spec.name} steht am Bordstein. -$${FETCH_FEE}`;
  },
  deposit: (amount) => {
    const n = amount === 'all' ? Math.floor(stats.money) : amount;
    if (n <= 0 || stats.money < n) return 'Nicht genug Bargeld.';
    stats.money -= n; stats.bank += n; return `$${n} eingezahlt. Konto: $${stats.bank}`;
  },
  withdraw: (amount) => {
    const n = amount === 'all' ? Math.floor(stats.bank) : amount;
    if (n <= 0 || stats.bank < n) return 'Nicht genug auf dem Konto.';
    stats.bank -= n; stats.money += n; return `$${n} abgehoben. Bargeld: $${Math.floor(stats.money)}`;
  },
  navTargets: () => {
    const p = phonePos(), out: NavTarget[] = [];
    const add = (label: string, t: { x: number; z: number } | undefined | null) => { if (t) out.push({ label, x: t.x, z: t.z, dist: Math.hypot(t.x - p.x, t.z - p.z) }); };
    for (const t of travelSpots(home.properties, PLAYER_START.x, PLAYER_START.z)) if (home.properties.some((id) => PROPERTIES[id].name === t.name)) add(t.name, t);
    add('Tankstelle', city.pumpNear(p.x, p.z, 1500));
    for (const [kind, label] of [['hospital', 'Krankenhaus'], ['police', 'Polizeiwache'], ['fire', 'Feuerwache']] as const) add(label, nearest(city.stationsNear(p.x, p.z, 1500).filter((st) => (st.kind ?? 'police') === kind)));
    return out.sort((a, b) => a.dist - b.dist);
  },
  setWaypoint: (x, z, label) => { waypoint = { x, z }; return `Navi: ${label}. Markierung gesetzt.`; },
  clearWaypoint: () => { waypoint = null; return 'Markierung gelöscht.'; },
  requestJob: (name) => {
    const bl = phoneBlock(); if (bl) return bl;
    const r = jobBoard.request(name, progress.playSeconds, questBusy || missions.phase === 'active');
    if (!r.ok || !r.contact) return r.msg;
    const p = phonePos();
    missions.forceOffer(p.x, p.z);
    smsJob = r.contact;
    waypoint = { x: missions.offer.x, z: missions.offer.z };
    return r.msg;
  },
};
const phone = new PhoneMenu(phoneEnv);
const phoneView = createPhoneView(phone, () => formatClock(timeOfDay), () => {});
const closePhone = () => { phone.hide(); phoneView.render(); };
input.onKeyDown((e) => {
  if (e.code === 'KeyP' && !e.repeat) {
    if (phone.open) { closePhone(); return; }
    if (state !== 'playing' || shopMenu || dialogue) return;
    const bl = phoneBlock(); if (bl) { banner(bl); return; }
    phone.show(); phoneView.render();
    return;
  }
  if (!phone.open) return;
  if (state !== 'playing' || shopMenu) { closePhone(); return; }
  if (/^Digit[1-9]$/.test(e.code)) { phone.choose(Number(e.code.slice(5))); phoneView.render(); }
  else if (e.code === 'Backspace') { e.preventDefault(); phone.back(); phoneView.render(); }
});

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
  else if (/^Digit[1-9]$/.test(e.code) && Number(e.code.slice(5)) <= SHOPS[shopMenu].items.length) {
    const r = buy(shopMenu, Number(e.code.slice(5)) - 1, shopCtx());
    renderShopMenu(r.msg);
  }
  input.consume(e.code);
});

/** Höchstverlust bei Tod oder Festnahme, gestaffelt nach Level (siehe `penaltyCap`). */
const capFor = (busted: boolean) => penaltyCap(levelOf(progress.xp), busted);

/** Aufwachpunkt nach dem Tod: vor der Tür der Immobilie, die als Respawn-Punkt gewählt ist. */
function wakeSpot() {
  const d = propertyPos(home.respawn in PROPERTIES ? home.respawn : 'home').door;
  return { x: d.x + 1.8, z: d.z };
}

function respawnPlayer(text: string, penalty: number) {
  cancelCine();
  aftermath.reset();
  leaveShop();
  const starsBefore = wanted.stars;
  const busted = text === 'FESTGENOMMEN';
  const loss = stats.penalty(penalty, capFor(busted), PENALTY_KEEP);
  const taken = busted ? loadout.confiscate() : 0; // Festnahme: Waffen eingezogen (Lager zu Hause bleibt)
  stats.respawn();
  wanted.clear();
  police.clear();
  if (missions.fail()) { banner('MISSION GESCHEITERT'); smsJob = null; }
  runStory(story.fail());
  runStory(side.fail());
  if (driving) { driving = null; }
  if (flying) { flying.reset(); flying = null; }
  riding = null;
  player.visible = true;
  { // Aufwachen vor der Tür der Immobilie, die als Respawn-Punkt gewählt ist
    const w = wakeSpot();
    player.position.set(w.x, groundHeight(w.x, w.z), w.z);
    player.rotation.y = -Math.PI / 2; yaw = Math.PI / 2; // zur Tür gedreht, Kamera auf der Straßenseite
  }
  vy = 0;
  banner(`${text}  -$${loss}${taken > 0 ? ' · WAFFEN EINGEZOGEN' : ''}`);
  if (busted && !testMode) startJail(starsBefore);
  else if (!testMode) { playerHuman.fall(1); startCine({ kind: 'wake', done: () => {} }); } // wacht vor der Tür auf
}

// ---------------------------------------------------------------- Kampf und Trefferkörper

type Hit = { t: number } & (
  | { kind: 'world' | 'ground' }
  | { kind: 'vehicle'; v: Vehicle }
  | { kind: 'ped'; p: Ped; zone: Zone }
  | { kind: 'officer'; o: Officer; zone: Zone }
  | { kind: 'player'; zone: Zone }
);

const isStoryVehicle = (v: Vehicle) => [...storyVehicles.values()].includes(v);

/** Strahltest eines Geschosses gegen Welt, Fahrzeuge, Passanten, Polizisten und (bei Feindfeuer) den Spieler. */
function traceBullet(b: Bullet, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number): Hit | null {
  const r: Ray = { ox, oy, oz, dx, dy, dz };
  let best: Hit | null = null;
  const take = (h: Hit) => { if (!best || h.t < best.t) best = h; };
  const w = city.rayHit(r, len);
  if (w) take({ t: w.t, kind: 'world' });
  if (dy < 0) { const t = (0.1 - oy) / dy; if (t >= 0 && t <= len) take({ t, kind: 'ground' }); }
  const limit = () => (best ? (best as Hit).t : len);
  for (const v of vehicles) {
    if (Math.hypot(v.x - ox, v.z - oz) > len + v.spec.length) continue;
    const t = rayObb(r, v.x, v.z, v.heading, v.spec.width / 2, v.spec.length / 2, 0.25, vehicleTop(v.spec), limit());
    if (t !== null) take({ t, kind: 'vehicle', v });
  }
  const human = (x: number, z: number, feetY: number, height: number = HUMAN.height) => {
    const t = rayCylinder(r, x, z, HUMAN.radius, feetY, feetY + height, limit());
    return t === null ? null : { t, zone: humanZone(oy + dy * t - feetY) };
  };
  for (const p of pedestrians.peds) {
    if (p.state !== 'walk' || Math.hypot(p.x - ox, p.z - oz) > len + 1) continue;
    const h = human(p.x, p.z, groundHeight(p.x, p.z));
    if (h) take({ ...h, kind: 'ped', p });
  }
  if (b.owner === 'player') {
    for (const o of police.officers) {
      if (o.state !== 'run' || Math.hypot(o.x - ox, o.z - oz) > len + 1) continue;
      const h = human(o.x, o.z, groundHeight(o.x, o.z));
      if (h) take({ ...h, kind: 'officer', o });
    }
  } else if (!driving && !interior) {
    const h = human(player.position.x, player.position.z, player.position.y, isCrouched() ? CROUCH_HEIGHT : HUMAN.height);
    if (h) take({ ...h, kind: 'player' });
  }
  return best;
}

function blood(x: number, y: number, z: number) {
  for (let i = 0; i < 4; i++) particles.emit(x, y, z, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 0xb01818, 0.12, 0.5, 0, 0.9);
}

/** Trefferanzeige in der Bildmitte; bei einem Abschuss länger. */
function hitMarker(kill: boolean) {
  hitmarkEl.style.opacity = '1';
  hitmarkT = kill ? 0.4 : 0.18;
}

function damageVehicle(v: Vehicle, amount: number) {
  if (v.damage(amount)) explode(v);
}

const HEAD_MULT = 3;
function onBulletHit(b: Bullet, h: Hit, px: number, py: number, pz: number) {
  const sp = Math.hypot(b.vx, b.vz) || 1;
  const dx = b.vx / sp, dz = b.vz / sp;
  const mine = b.owner === 'player';
  switch (h.kind) {
    case 'ground': case 'world':
      particles.sparks(px, py, pz, 4);
      break;
    case 'vehicle':
      particles.sparks(px, py, pz, 5);
      sfx.crash(5);
      // Story-Fahrzeuge zählen Schüsse nicht (siehe Auftragstext)
      if (!(mine && isStoryVehicle(h.v))) damageVehicle(h.v, mine ? 9 : 5);
      if (mine && police.isCop(h.v)) wanted.crime(0.4);
      if (!mine && h.v === driving) stats.damage(1.5, 0.15); // Splitter
      break;
    case 'ped': {
      blood(px, py, pz);
      const res = pedestrians.damage(h.p, h.zone === 'head' ? b.damage * HEAD_MULT : b.damage, dx, dz, { anger: mine ? 0.15 : 0.05 });
      if (mine) { hitMarker(res === 'killed'); wanted.crime(res === 'killed' ? 2 : 0.8); if (police.witness(h.p.x, h.p.z)) { wanted.atLeast(8); wanted.markLethal(); } if (res === 'killed') { stats.earn(h.zone === 'head' ? 25 : 15); onKill('ped', h.p.x, h.p.z); } }
      break;
    }
    case 'officer': {
      blood(px, py, pz);
      const res = police.damageOfficer(h.o, h.zone === 'head' ? b.damage * HEAD_MULT : b.damage);
      hitMarker(res === 'killed');
      wanted.crime(res === 'killed' ? 3 : 1);
      if (res === 'killed') { stats.earn(h.zone === 'head' ? 75 : 50); onKill('cop', h.o.x, h.o.z); }
      break;
    }
    case 'player':
      blood(px, py, pz);
      stats.damage(h.zone === 'head' ? b.damage * 2.2 : b.damage, 0.08);
      hurtEl.style.opacity = '1'; hurtT = 0.4;
      break;
  }
}

/** Zielhilfe: Mensch nahe der Zielrichtung (±9°) im Umkreis von 40 m, Ziel ist die Brust. */
function aimAssist(fx: number, fz: number, ox: number, oy: number, oz: number, cone = 0.16) {
  const cands: AimCandidate[] = [];
  for (const p of pedestrians.peds) if (p.state === 'walk') cands.push({ x: p.x, z: p.z, feetY: groundHeight(p.x, p.z) });
  for (const o of police.officers) if (o.state === 'run') cands.push({ x: o.x, z: o.z, feetY: groundHeight(o.x, o.z), threat: wanted.stars > 0 || !!o.soldier || !!o.army || !!o.guard });
  return pickAimTarget(cands, fx, fz, ox, oy, oz, cone, (x, y, z, dx, dy, dz, len) => !!city.rayHit({ ox: x, oy: y, oz: z, dx, dy, dz }, len - 0.5, 'building'));
}

/** Schuss mit der gewählten Waffe: bei Schrot mehrere Kugeln, jede mit eigener Streuung (Kegel). */
/** Schussrichtung aus dem Auto relativ zur Fahrtrichtung: 0 = vorn, -1 = links (Z), 1 = rechts (C). */
const aimDir = new THREE.Vector3();
let carFireSide = 0;
/** Schießender Arm samt Waffe, der beim Schuss aus dem Autofenster ragt. */
const carArm = new THREE.Group();
{
  const bx = (w: number, h: number, d: number, c: number, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); carArm.add(m); };
  bx(0.2, 0.2, 0.4, 0xd9531e, 0, 0, 0.1); // Ärmel
  bx(0.13, 0.13, 0.4, 0xf0c8a0, 0, 0, 0.45); // Unterarm und Hand
  bx(0.09, 0.15, 0.32, 0x1a1a1c, 0, 0.1, 0.78); // Waffe
  carArm.visible = false;
}
let carArmT = 0;
function showCarArm() {
  if (!driving) return;
  const sp = driving.spec;
  if (carArm.parent !== driving.group) driving.group.add(carArm);
  // Fahrzeug-lokal: +z vorn, -x rechts
  if (carFireSide === 0) { carArm.position.set(0.35, 1.05, sp.length / 2 - 0.9); carArm.rotation.y = 0; }
  else { carArm.position.set(-carFireSide * (sp.width / 2 - 0.1), 1.0, 0.3); carArm.rotation.y = -carFireSide * Math.PI / 2; }
  carArm.visible = true; carArmT = 0.22;
}
/** Hört jemand den Schuss? In der Stadt immer; im Umland nur Passanten (60 m), Beamte (90 m) oder Autofahrer (50 m) in der Nähe. */
function shotHeard(x: number, z: number) {
  if (biomeAt(x, z) === 'city') return true;
  const near = (px: number, pz: number, r: number) => (px - x) ** 2 + (pz - z) ** 2 < r * r;
  return pedestrians.peds.some((p) => p.state === 'walk' && near(p.x, p.z, 60)) || police.officers.some((o) => o.state === 'run' && near(o.x, o.z, 90))
    || vehicles.some((v) => v !== driving && v.aiControlled && !v.wrecked && near(v.x, v.z, 50));
}
function fireWeapon(id: WeaponId, spec: WeaponSpec) {
  pedestrians.alarm(player.position.x, player.position.z, 40, 5); // Schüsse: Passanten fliehen
  // Aus dem Auto: Schuss in Fahrtrichtung oder seitlich aus dem Fenster, größerer Zielassistent
  const hs = driving ? Math.sin(driving.heading) : 0, hc = driving ? Math.cos(driving.heading) : 0;
  const fx = driving ? (carFireSide === 0 ? hs : -carFireSide * hc) : Math.sin(player.rotation.y);
  const fz = driving ? (carFireSide === 0 ? hc : carFireSide * hs) : Math.cos(player.rotation.y);
  const off = driving ? (carFireSide === 0 ? driving.spec.length / 2 : driving.spec.width / 2) + 0.5 : 0.7;
  const bx0 = driving ? driving.x : player.position.x, bz0 = driving ? driving.z : player.position.z;
  const mx = bx0 + fx * off, my = (driving ? driving.group.position.y + 1.2 : player.position.y + 1.35), mz = bz0 + fz * off;
  const assist = aimAssist(fx, fz, mx, my, mz, driving ? 0.35 : 0.3);
  let bx = assist ? assist.dx : fx, bz = assist ? assist.dz : fz, by = assist ? assist.dy : 0;
  if (!assist && !driving && !interior) { // Zu Fuß: auf den Punkt in der Bildmitte zielen (Kamerastrahl), auch nach oben und unten
    camera.getWorldDirection(aimDir);
    const tx = camera.position.x + aimDir.x * 60, ty = camera.position.y + aimDir.y * 60, tz = camera.position.z + aimDir.z * 60;
    const l = Math.hypot(tx - mx, ty - my, tz - mz) || 1;
    bx = (tx - mx) / l; by = (ty - my) / l; bz = (tz - mz) / l;
    const h = Math.hypot(bx, bz) || 1; bx /= h; bz /= h; by /= h; // waagerechten Anteil auf Länge 1, Neigung relativ dazu
  }
  const aimK = !driving && gunDown() ? 0.45 : 1; // Zielen: deutlich weniger Streuung
  for (let i = 0; i < spec.pellets; i++) {
    const a = (Math.random() - 0.5) * 2 * spec.spread * aimK, e = (Math.random() - 0.5) * 2 * spec.spread * 0.6 * aimK;
    const c = Math.cos(a), s = Math.sin(a);
    bullets.fire(mx, my, mz, bx * c - bz * s, by + e, bx * s + bz * c, spec.speed, spec.damage, 'player', spec.life);
  }
  progress.shots++;
  if (driving) showCarArm();
  sfx.shot(spec.sound); stalls.noteShot(player.position.x, player.position.z);
  particles.flash(mx, my, mz);
  if (id === 'shotgun') particles.flash(mx + fx * 0.3, my, mz + fz * 0.3);
  recoilT = id === 'shotgun' ? 0.12 : 0.05;
  if (shotHeard(player.position.x, player.position.z)) wanted.crime(id === 'shotgun' ? 0.4 : 0.15); // Schüsse fallen in der Stadt oder vor Zeugen auf
}

function throwGrenade() {
  const fx = Math.sin(player.rotation.y), fz = Math.cos(player.rotation.y);
  grenades.throw(player.position.x + fx * 0.6, player.position.y + 1.6, player.position.z + fz * 0.6, fx, fz, 15);
  wanted.crime(0.5);
}

/** Explosion einer Granate: Schaden fällt mit dem Abstand; trifft Passanten, Polizisten, Fahrzeuge und den Spieler. */
function explodeGrenade(x: number, y: number, z: number) {
  pedestrians.alarm(x, z, 70, 8);
  sfx.shot('boom');
  particles.sparks(x, y + 0.3, z, 20);
  for (let i = 0; i < 10; i++) particles.emit(x, y + 0.4, z, (Math.random() - 0.5) * 7, 2 + Math.random() * 4, (Math.random() - 0.5) * 7, 0xff8a1a, 0.9, 0.6, 1.8, 0.9);
  for (let i = 0; i < 6; i++) particles.smoke(x + (Math.random() - 0.5) * 2, z + (Math.random() - 0.5) * 2, y + 0.6, 0x2a2a2a);
  shakeT = 0.45 * Math.max(0, 1 - Math.hypot(player.position.x - x, player.position.z - z) / 40);
  let kills = 0;
  for (const p of pedestrians.peds) {
    if (p.state !== 'walk') continue;
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
    const dmg = blastDamage(120, d);
    if (dmg <= 0) continue;
    const res = pedestrians.damage(p, dmg, dx / (d || 1), dz / (d || 1), { stun: 1.8, knock: 5, anger: 0.1 });
    if (res === 'killed') { kills++; stats.earn(15); onKill('ped', p.x, p.z); }
  }
  for (const o of police.officers) {
    if (o.state !== 'run') continue;
    const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz);
    const dmg = blastDamage(120, d);
    if (dmg <= 0) continue;
    if (police.damageOfficer(o, dmg, { stun: 2 }) === 'killed') { kills++; stats.earn(50); onKill('cop', o.x, o.z); }
  }
  for (const v of vehicles) {
    const dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz);
    const dmg = blastDamage(80, d, 6, 2);
    if (dmg <= 0) continue;
    v.vx += (dx / (d || 1)) * (dmg / 12); v.vz += (dz / (d || 1)) * (dmg / 12);
    if (!isStoryVehicle(v)) damageVehicle(v, dmg);
    if (police.isCop(v)) wanted.crime(0.5);
  }
  if (!interior) {
    const dx = player.position.x - x, dz = player.position.z - z, d = Math.hypot(dx, dz);
    const dmg = blastDamage(70, d);
    if (dmg > 0) { stats.damage(dmg); hurtEl.style.opacity = '1'; hurtT = 0.6; if (!driving) { player.position.x += (dx / (d || 1)) * 1.2; player.position.z += (dz / (d || 1)) * 1.2; } }
  }
  wanted.crime(2 + kills * 1.2);
}

/**
 * Nahkampf (V): Fausthieb-Kombination (Gerade, Gerade, Tritt mit Niederschlag) oder Schläger.
 * Trifft den nächsten Menschen im Halbkreis (±60°) in Reichweite; der Spieler setzt dabei leicht nach.
 */
function melee() {
  const strike = combo.next(combatTime, loadout.bat);
  meleeVar = strike.variant;
  meleeCd = strike.cooldown;
  const fx = Math.sin(player.rotation.y), fz = Math.cos(player.rotation.y);
  type Target = { kind: 'ped'; p: Ped; d: number } | { kind: 'officer'; o: Officer; d: number };
  let best: Target | null = null;
  const test = (x: number, z: number) => {
    const dx = x - player.position.x, dz = z - player.position.z, d = Math.hypot(dx, dz);
    if (d > strike.reach || d < 1e-3) return null;
    return (dx * fx + dz * fz) / d > 0.5 ? d : null; // innerhalb von ±60°
  };
  for (const p of pedestrians.peds) {
    if (p.state !== 'walk') continue;
    const d = test(p.x, p.z);
    if (d !== null && (!best || d < (best as Target).d)) best = { kind: 'ped', p, d };
  }
  for (const o of police.officers) {
    if (o.state !== 'run') continue;
    const d = test(o.x, o.z);
    if (d !== null && (!best || d < (best as Target).d)) best = { kind: 'officer', o, d };
  }
  const t = best as Target | null;
  sfx.crash(t ? (strike.variant === 2 || loadout.bat ? 9 : 5) : 2);
  if (!t) return;
  player.position.x += fx * 0.3; player.position.z += fz * 0.3; // Ausfallschritt
  if (t.kind === 'ped') {
    const res = pedestrians.damage(t.p, strike.damage, fx, fz, { stun: strike.stun, knock: strike.knock, anger: 0.4 });
    blood(t.p.x, 1.3, t.p.z); hitMarker(res === 'killed' || strike.stun > 0);
    wanted.crime(res === 'killed' ? 1.5 : 0.8);
    if (res === 'killed') { stats.earn(10); onKill('ped', t.p.x, t.p.z); }
  } else {
    const res = police.damageOfficer(t.o, strike.damage, { stun: strike.stun });
    blood(t.o.x, 1.3, t.o.z); hitMarker(res === 'killed' || strike.stun > 0);
    wanted.crime(res === 'killed' ? 3 : 1);
    if (res === 'killed') { stats.earn(50); loadout.addAmmo('pistol', 8); onKill('cop', t.o.x, t.o.z); }
  }
}

/** Waffe in der Hand je nach Zustand: gewählte Waffe, beim Schlag mit Schläger der Schläger, im Auto nichts. */
let heldKey: HeldId | null | undefined;
function updateHeld() {
  let want: HeldId | null = null;
  if (!driving && !interior) want = meleeT > 0 && loadout.bat ? 'bat' : loadout.current;
  if (want !== heldKey) { heldKey = want; playerHuman.hold(want ? heldModel(want) : null); }
  playerHuman.reload(!driving && !interior && loadout.reloading ? 1 - loadout.reloadT / WEAPONS[loadout.current].reload : 0);
  playerHuman.setAim(!driving && !interior && gunDown() && loadout.current !== 'grenade');
}

/** Trefferkörper sichtbar machen (F4): Fahrzeug-Quader, Zylinder für Figuren und Hindernisse, Gebäudekästen. */
// Polizisten schießen echte Geschosse: Streuung wächst mit der Entfernung, wer in Bewegung ist, wird seltener getroffen
police.onOfficerFire.push((x, z, tx, tz, army) => {
  pedestrians.alarm(x, z, 35, 5);
  sfx.shot();
  particles.flash(x, 1.4, z);
  const ty = driving ? 0.9 : player.position.y + (isCrouched() ? 0.8 : 1.15);
  const dist = Math.hypot(tx - x, tz - z);
  const spread = 0.02 + dist * 0.0013, rnd = () => (Math.random() - 0.5) * 2 * spread * dist;
  const a = aimAt(x, 1.35, z, tx + rnd(), ty + rnd() * 0.6, tz + rnd());
  if (a) bullets.fire(x, 1.35, z, a.dx, a.dy, a.dz, army ? 90 : 70, OFFICER_DAMAGE * (army ? 2 : 1), 'enemy'); // Soldaten: Sturmgewehr, schneller und härter
});
police.onHeliFire.push((x, y, z, tx, tz, army) => {
  sfx.shot();
  const ty = driving ? 0.9 + driving.group.position.y : player.position.y + 1.15;
  const dist = Math.hypot(tx - x, tz - z, y - ty), spread = 0.05, rnd = () => (Math.random() - 0.5) * 2 * spread * dist;
  bullets.fire(x, y, z, tx + rnd() - x, ty + rnd() - y, tz + rnd() - z, 80, HELI_DAMAGE * (army ? ARMY_HELI_DAMAGE : 1), 'enemy', 1.6);
});
/** Panzergranaten im Flug: schlagen nach der Flugzeit am Zielpunkt ein (Ausweichen möglich). */
const shells: { t: number; x: number; z: number }[] = [];
police.onTankFire.push((x, y, z, tx, tz) => {
  const lx = tx + (driving ? driving.vx * 0.6 : 0), lz = tz + (driving ? driving.vz * 0.6 : 0);
  const d3 = Math.hypot(lx - x, 0.4 - y, lz - z), t = d3 / 48;
  sfx.shot('boom'); particles.sparks(x, y, z, 12); banner('PANZER FEUERT!');
  bullets.fire(x, y, z, lx - x, 0.4 - y, lz - z, 48, 0, 'enemy', t + 0.05);
  shells.push({ t, x: lx, z: lz });
});
police.onOfficerHurt.push(() => { wanted.crime(1); wanted.atLeast(8); wanted.markLethal(); });
police.onRunOver.push((o, v, killed) => {
  if (v !== driving) return;
  wanted.crime(killed ? 2 : 1);
  wanted.atLeast(killed ? 15 : 8);
  wanted.markLethal();
  sfx.crash(6);
  if (killed) { stats.earn(50); onKill('cop', o.x, o.z); }
});
police.onOfficerMelee.push((dmg) => { if (!driving && !interior) { stats.damage(dmg, 0.3); hurtEl.style.opacity = '1'; hurtT = 0.3; sfx.crash(4); } });
police.onBusted.push(() => {
  if (cine) return;
  // Am Steuer: Polizisten reißen die Tür auf und ziehen den Fahrer heraus (ab 3 Sternen ruppig), dann die Festnahme-Szene
  if (!testMode && driving && !flying && !interior && state === 'playing') {
    const v = driving, s = Math.sin(v.heading), c = Math.cos(v.heading), hw = v.spec.width / 2;
    const sx = v.x + c * 0.3, sz = v.z - s * 0.3, ex = v.x + c * (hw + 1.2), ez = v.z - s * (hw + 1.2);
    player.rotation.y = v.heading + Math.PI / 2;
    driving = null;
    banner(wanted.stars >= 3 ? 'AUS DEM WAGEN! DIE POLIZEI ZIEHT DICH HERAUS' : 'AUSSTEIGEN! FESTNAHME'); sfx.unlock(); sfx.door(true);
    startCine({ kind: 'exit', veh: v, from: { x: sx, z: sz }, tx: ex, tz: ez, face: v.heading, done: () => { sfx.door(false); if (state === 'playing') policeBustedOnFoot(); } });
    return;
  }
  policeBustedOnFoot();
});
function policeBustedOnFoot() {
  if (cine) return;
  // Zu Fuß: kurze Festnahme-Szene (Hände hoch, in die Knie, Blaulicht-Blitz), danach die Verhaftungsmeldung
  if (!testMode && !driving && !riding && !flying && !interior && state === 'playing') {
    let face = player.rotation.y, bd = 40;
    for (const o of police.officers) { const d = Math.hypot(o.x - player.position.x, o.z - player.position.z); if (d < bd) { bd = d; face = Math.atan2(o.x - player.position.x, o.z - player.position.z); } }
    for (const c of police.cops) { const d = Math.hypot(c.vehicle.x - player.position.x, c.vehicle.z - player.position.z); if (d < bd) { bd = d; face = Math.atan2(c.vehicle.x - player.position.x, c.vehicle.z - player.position.z); } }
    banner('FESTNAHME!'); sfx.unlock();
    startCine({ kind: 'bust', face, done: () => triggerDeath('FESTGENOMMEN', BUST_PENALTY) });
  } else triggerDeath('FESTGENOMMEN', BUST_PENALTY);
}

function showDialogue() {
  if (!dialogue) { dialogEl.style.display = 'none'; return; }
  const l = dialogue.lines[dialogue.i];
  dialogWho.textContent = l.who;
  dialogText.textContent = l.text;
  dialogEl.style.display = 'block';
}
function advanceDialogue() {
  if (!dialogue) return;
  dialogue.i++;
  if (dialogue.i >= dialogue.lines.length) dialogue = null;
  showDialogue();
}
// Während eines Dialogs steht die Spielfigur still (Enter/E blättert weiter)
input.onKeyDown((e) => {
  if (!dialogue) return;
  if (e.code === 'Enter' || e.code === 'KeyE') advanceDialogue();
  if (e.code !== 'F3') { input.consume(e.code); }
});

const storyExecEnv: StoryExecEnv = {
  scene, vehicles, storyVehicles,
  say: (lines) => { dialogue = { lines, i: 0 }; keys.clear(); showDialogue(); },
  reward: (amount) => { stats.earn(amount); gainXp(xpForReward(amount)); },
  crime: (amount) => wanted.crime(amount),
  banner: (text) => banner(text),
  driving: () => driving,
  dismount: (x, z) => { player.position.set(x, 0, z); player.visible = true; driving = null; },
};
const runStory = (cmds: Cmd[]) => runStoryCommands(cmds, storyExecEnv);

function updateStory(dt: number, px: number, pz: number) {
  let drivingTag: string | null = null;
  for (const [tag, v] of storyVehicles) if (v === driving) drivingTag = tag;
  const base = {
    px, pz, drivingTag, stars: wanted.stars,
    interiorKind: interior ? interior.kind : null,
    flying: !!flying,
    boating: driving?.spec.kind === 'boat',
    altitude: flying ? flying.y - groundHeight(flying.x, flying.z, flying.y) : 0,
    wrecked: (tag: string) => !!storyVehicles.get(tag)?.wrecked,
    tagPos: (tag: string) => { const v = storyVehicles.get(tag); return v ? { x: v.x, z: v.z } : null; },
  };
  const busy = (r: StoryRunner) => r.phase === 'intro' || r.phase === 'play' || r.phase === 'outro';
  const storyBusy = busy(story), sideBusy = busy(side);
  questBusy = storyBusy || sideBusy;
  // Hauptgeschichte und Nebenauftrag laufen nie gleichzeitig: ein aktiver Strang sperrt den Start des anderen
  runStory(story.update(dt, { ...base, dialogueActive: !!dialogue || sideBusy }));
  runStory(side.update(dt, { ...base, dialogueActive: !!dialogue || storyBusy }));

  const show = (marker: THREE.Group, r: StoryRunner, visible: boolean) => {
    const m = r.mark;
    marker.visible = visible && !!m;
    if (marker.visible && m) {
      marker.position.set(m.x, 0.2, m.z);
      marker.scale.set(m.radius / 4, 1, m.radius / 4);
      marker.children[1].rotation.y += dt * 1.2;
    }
  };
  // Der aktive Strang zeigt Ziel und Marker; ohne aktiven Strang erscheinen beide Startmarker
  const missionRunning = missions.phase === 'active';
  show(storyMarker, story, !sideBusy && !missionRunning);
  show(sideMarker, side, !storyBusy && !missionRunning);
  mapTargets.length = 0;
  if (!sideBusy && !missionRunning && story.mark) mapTargets.push({ x: story.mark.x, z: story.mark.z, color: '#b06bff', label: story.mark.text });
  if (!storyBusy && !missionRunning && side.mark) mapTargets.push({ x: side.mark.x, z: side.mark.z, color: '#b06bff', label: side.mark.text });
  const lead = sideBusy ? side : story.phase !== 'done' ? story : side;
  const m = lead.mark;
  const t = lead.hasTimer ? ` · ${Math.ceil(lead.time)} s` : '';
  const d = m ? ` · ${Math.round(Math.hypot(m.x - px, m.z - pz))} m` : '';
  storyEl.textContent = lead.objectiveText && !missionRunning ? lead.objectiveText + d + t : '';
}

function updateMissions(dt: number, px: number, pz: number) {
  const ev = missions.update(dt, px, pz, !!driving);
  if (ev === 'start') { banner(missions.def!.title.toUpperCase()); if (smsJob?.heat) { wanted.atLeast(smsJob.heat); police.report(px, pz); } }
  else if (ev === 'step') banner('WEITER!');
  else if (ev === 'fail') { banner('ZEIT ABGELAUFEN'); smsJob = null; }
  else if (ev === 'complete') {
    const r = Math.round(missions.def!.reward * (smsJob?.bonus ?? 1));
    smsJob = null;
    stats.earn(r);
    gainXp(xpForReward(r));
    banner(`MISSION ERFOLGREICH  +$${r}`);
  }
  const t = questBusy && missions.phase === 'offer' ? null : missions.target; // während Story/Nebenauftrag kein Angebotsmarker
  marker.visible = !!t;
  if (t && missions.phase === 'active') for (const r of missions.remaining.slice(1)) mapTargets.push({ x: r.x, z: r.z, color: '#7fdcff', label: r.label, r: 3.4 });
  if (t) {
    marker.position.set(t.x, 0.2, t.z);
    marker.scale.set(t.radius / 4, 1, t.radius / 4);
    const active = missions.phase === 'active';
    mapTargets.push({ x: t.x, z: t.z, color: active ? '#3fd0ff' : '#ffd21f', label: t.label });
    beamMat.color.setHex(active ? 0x3fd0ff : 0xffd21f);
    ringMesh.rotation.y += dt * 1.5;
    const d = Math.round(Math.hypot(t.x - px, t.z - pz));
    if (active && missions.def) {
      missionEl.textContent = `${missions.def.title}: ${t.label} · ${d} m · ${Math.ceil(missions.timeLeft)} s`;
      if (t.needVehicle && !driving) missionEl.textContent += ' · Du musst im Auto sitzen!';
    } else missionEl.textContent = `Gelber Marker: ${t.label} · ${d} m`;
  } else missionEl.textContent = '';
}

const fireTick = new WeakMap<Vehicle, number>();

/** Animation des Fahrgasts (Einsteigen, Mitfahren, Aussteigen). */
const taxiPassenger = new TaxiPassenger(passenger, (x, z) => groundHeight(x, z));
/** Taxi-Fahrten: laufen nur im Taxi, solange keine Story-, Neben- oder Zufallsmission aktiv ist. */
function updateTaxi(dt: number, px: number, pz: number) {
  const inTaxi = !!driving && driving.spec.name === 'Taxi' && !driving.wrecked;
  if (!inTaxi) taxiDuty = false;
  const free = inTaxi && taxiDuty && !interior && !questBusy && missions.phase !== 'active';
  const ev = taxiJob.update(dt, { active: free, x: px, z: pz, speed: driving?.speed ?? 0, hp: driving?.hp ?? 100 });
  if (ev?.type === 'offer') banner('TAXI: NEUER FAHRGAST');
  else if (ev?.type === 'pickup') banner('FAHRGAST EINGESTIEGEN');
  else if (ev?.type === 'fail') banner('FAHRGAST VERLOREN');
  else if (ev?.type === 'done') {
    stats.earn(ev.pay + ev.tip);
    banner(`FAHRT  +$${ev.pay}${ev.tip ? `  +$${ev.tip} TIPP` : ''}`);
  }
  const t = taxiJob.target;
  taxiMarker.visible = !!t;
  for (const o of vehicles) if (o.spec.name === 'Taxi') o.setPassengerView(o === driving && taxiJob.phase === 'ride'); // Glasdach nur mit Fahrgast
  if (ev?.type === 'done' && driving) taxiPassenger.startExit({ x: driving.x, z: driving.z, y: driving.group.position.y, heading: driving.heading });
  if (ev?.type === 'pickup') taxiPassenger.startBoard(taxiJob.pickup.x, taxiJob.pickup.z);
  taxiPassenger.update(dt, taxiJob.phase, driving ? { x: driving.x, z: driving.z, y: driving.group.position.y, heading: driving.heading } : null);
  if (!t) return;
  taxiMarker.position.set(t.x, 0.2, t.z);
  taxiMarker.scale.set(t.radius / 4, 1, t.radius / 4);
  taxiMarker.children[1].rotation.y += dt * 1.4;
  if (taxiJob.phase === 'pickup') { passenger.group.position.set(t.x + 3, 0, t.z); passenger.animate(0, dt); }
  mapTargets.push({ x: t.x, z: t.z, color: '#ff9f1a', label: t.label });
  const d = Math.round(Math.hypot(t.x - px, t.z - pz));
  missionEl.textContent = `Taxi: ${t.label} · ${d} m${taxiJob.phase === 'ride' ? ` · ${Math.ceil(taxiJob.timeLeft)} s` : ''}`;
}

// ---------------------------------------------------------------- Einsatzfahrten im Dienstwagen (J)
const DUTY_VEHICLE: Record<string, DutyKind> = { [VEHICLE_SPECS.ambulance.name]: 'ambulance', [VEHICLE_SPECS.firetruck.name]: 'fire', [POLICE_SPEC.name]: 'police' };
/** Ziel des Rettungswagens: Straße an der Südseite des Krankenhauses. */
const HOSPITAL_DROP = { x: HOSPITAL_BLOCK.i * CELL + BLOCK / 2, z: HOSPITAL_BLOCK.j * CELL + BLOCK + ROAD / 2 };
const duty = new DutyJob(HOSPITAL_DROP, dispatchableAt);
let dutyOn = false;
let dutyPatient: ReturnType<typeof createHuman> | null = null;
let dutyWreck: Vehicle | null = null;
/** Vom Spieler gelöschte Wracks: der Rettungsdienst würde sie sonst neu entzünden; sie verschwinden aus der Ferne. */
const dutyDoneWrecks = new WeakSet<Vehicle>();
let dutySuspect: { v: Vehicle; st: RouteState; aimT: number; tx: number; tz: number } | null = null;
const dutyMarker = taxiMarker.clone();
dutyMarker.visible = false;
scene.add(dutyMarker);

/** Einsatzort aufräumen; der Brand bleibt nach Fehlschlag stehen und geht an den Rettungsdienst. */
function dutyCleanup() {
  if (dutyPatient) { scene.remove(dutyPatient.group); dutyPatient = null; }
  dutyWreck = null;
  if (dutySuspect) { dutySuspect.v.aiControlled = false; dutySuspect.v.disposable = true; dutySuspect = null; }
}

/** Einsatzort einrichten: Verletzter am Gehweg, brennendes Wrack am Straßenrand oder Fluchtwagen. */
function dutySpawn(kind: DutyKind) {
  const t = duty.target, side = ROAD / 2 + 2;
  if (kind === 'ambulance') {
    const h = createHuman({ ...randomLook(), scale: 1.1 });
    const x = t.x + side, z = t.z + side;
    h.group.position.set(x, groundHeight(x, z), z); h.group.rotation.y = 0.8; h.fall(1);
    scene.add(h.group);
    dutyPatient = h;
  } else if (kind === 'fire') {
    const car = new Vehicle(VEHICLE_SPECS.sedan, t.x + 18, t.z + 3.5, Math.PI / 2);
    scene.add(car.group); vehicles.push(car);
    car.damage(9999); car.burn = 900; car.sync();
    dutyWreck = car;
    duty.target = { x: car.x, z: car.z };
  } else {
    const specs = [VEHICLE_SPECS.sedan, VEHICLE_SPECS.sport, VEHICLE_SPECS.muscle];
    const v = new Vehicle(specs[Math.floor(Math.random() * specs.length)], t.x + 3.5, t.z + 20, 0);
    v.aiControlled = true; v.disposable = false;
    scene.add(v.group); vehicles.push(v); v.sync();
    dutySuspect = { v, st: { side: 0, stuckT: 0, reverseT: 0 }, aimT: 0, tx: v.x, tz: v.z + 100 };
  }
}

function updateDuty(dt: number, px: number, pz: number) {
  const v = driving, kind = v && !v.wrecked ? DUTY_VEHICLE[v.spec.name] ?? null : null;
  if (!kind) dutyOn = false;
  const free = kind && dutyOn && !interior && !questBusy && missions.phase !== 'active' && !(kind === 'police' && wanted.stars > 0);
  const s = dutySuspect;
  const ev = duty.update(dt, { kind: free ? kind : null, x: px, z: pz, speed: v?.speed ?? 0, suspect: s ? { x: s.v.x, z: s.v.z, hp: s.v.wrecked ? 0 : s.v.hp, speed: s.v.speed } : null });
  if (ev?.type === 'offer') {
    dutySpawn(ev.kind);
    banner(ev.kind === 'ambulance' ? 'EINSATZ: VERLETZTE PERSON' : ev.kind === 'fire' ? 'EINSATZ: FAHRZEUGBRAND' : 'EINSATZ: FLUCHTWAGEN STELLEN');
  } else if (ev?.type === 'arrived') banner(duty.kind === 'fire' ? 'LÖSCHEN – STEHEN BLEIBEN' : 'VERLETZTER STEIGT EIN – STEHEN BLEIBEN');
  else if (ev?.type === 'loaded') { if (dutyPatient) { scene.remove(dutyPatient.group); dutyPatient = null; } banner('INS KRANKENHAUS'); }
  else if (ev?.type === 'done') {
    if (dutyWreck) { dutyWreck.burn = Math.min(dutyWreck.burn, 6); dutyDoneWrecks.add(dutyWreck); dutyWreck.disposable = true; }
    dutyCleanup();
    stats.earn(ev.pay); progress.dutyJobs++; gainXp(DUTY_XP);
    banner(`EINSATZ ERLEDIGT · STUFE ${ev.level}  +${ev.pay}`);
  } else if (ev?.type === 'fail') { dutyCleanup(); banner(`EINSATZ GESCHEITERT: ${ev.reason}`); }
  else if (ev?.type === 'cancel') { dutyCleanup(); banner('EINSATZ ABGEBROCHEN'); }

  // Fluchtwagen fährt vom Spieler weg (Ziel alle 3 s neu, 200 m voraus in Fluchtrichtung)
  if (dutySuspect && duty.busy && !dutySuspect.v.wrecked && dutySuspect.v.hp > 45) {
    const d = dutySuspect;
    if ((d.aimT -= dt) <= 0) {
      d.aimT = 3;
      const ax = d.v.x - px, az = d.v.z - pz, l = Math.hypot(ax, az) || 1;
      d.tx = d.v.x + (ax / l) * 200; d.tz = d.v.z + (az / l) * 200;
    }
    driveRoute(d.v, d.st, d.tx, d.tz, 8, dt, city);
  }
  // Löschen: Flammen werden mit dem Fortschritt kleiner
  if (dutyWreck && duty.phase === 'work') dutyWreck.burn = Math.max(0.5, 10 * (1 - duty.progress));

  const busy = duty.busy;
  dutyMarker.visible = busy && duty.kind !== 'police';
  if (!busy) return;
  const t = duty.target;
  dutyMarker.position.set(t.x, 0.2, t.z);
  dutyMarker.children[1].rotation.y += dt * 1.4;
  mapTargets.push({ x: t.x, z: t.z, color: '#ff4040', label: duty.label });
  const dist = Math.round(Math.hypot(t.x - px, t.z - pz));
  missionEl.textContent = `${DUTY_NAMES[duty.kind!]} · Stufe ${duty.level}: ${duty.label} · ${dist} m · ${Math.ceil(duty.timeLeft)} s${duty.phase === 'work' ? ` · ${Math.round(duty.progress * 100)} %` : ''}`;
}

let dmgClock = 0;
const lastHitAt = new WeakMap<Vehicle, number>();
/** Fahrzeugschäden aus Aufprällen, Rauch, Feuer und Explosionen. */
function updateVehicleDamage(dt: number) {
  dmgClock += dt;
  for (const v of vehicles) {
    if (v.lastImpact > 0) {
      const cool = dmgClock - (lastHitAt.get(v) ?? -9) < 0.5; // Schleifen an der Wand zählt nicht Bild für Bild
      const dmg = cool ? 0 : impactDamage(v.lastImpact) * (v.spec.fragile ?? 1);
      if (dmg > 0) lastHitAt.set(v, dmgClock);
      // Motorradfahrer spüren harte Stürze am eigenen Körper
      if (v === driving && v.spec.kind === 'bike' && v.lastImpact > 10) stats.damage(Math.min(30, (v.lastImpact - 10) * 1.2), 1.0);
      if (v.lastImpact > 2.5 && Math.hypot(v.x - player.position.x, v.z - player.position.z) < 90) { // Straßenmöbel zerschlagen
        const fx = v.x + Math.sin(v.heading) * v.spec.length * 0.5 * Math.sign(v.speed || 1), fz = v.z + Math.cos(v.heading) * v.spec.length * 0.5 * Math.sign(v.speed || 1);
        const smashed = city.smashProps(fx, fz, 1.6, v.lastImpact);
        for (const s of smashed) { if (s.pole) { if (s.restore) repairCrew.report(s.x, s.z, s.restore); debris.topple(s.x, s.z, s.h, s.color, v.x, v.z, groundHeight(s.x, s.z), s.pole === 'lamp'); particles.sparks(s.x, 1.2, s.z); sfx.crash(Math.min(6, v.lastImpact)); continue; } debris.burst(s.x, s.z, s.h, s.color, v.x, v.z, Math.abs(v.lastImpact) + 4, groundHeight(s.x, s.z)); particles.sparks(s.x, 0.5, s.z); sfx.crash(Math.min(6, v.lastImpact)); }
      }
      v.lastImpact = 0; // verbraucht, sonst würden stehende Wracks jedes Bild erneut Schaden nehmen
      const wrecked = v.damage(dmg);
      if (wrecked) explode(v);
      if (!wrecked && dmg >= 20 && v.spec.style !== 'police' && Math.hypot(v.x - player.position.x, v.z - player.position.z) < 160) police.report(v.x, v.z, true); // Unfall: Streife sichert die Stelle ab
    }
    const burning = v.wrecked ? v.burn > 0 : v.hp < 40;
    if (v.wrecked && v.burn > 0) v.burn -= dt;
    if (v.wrecked && v.burn > 0 && Math.hypot(v.x - player.position.x, v.z - player.position.z) < 120 && (dmgClock % 1.5) < dt) pedestrians.alarm(v.x, v.z, 26, 3.5); // Feuer: Abstand halten
    if (burning && Math.hypot(v.x - player.position.x, v.z - player.position.z) < 120) {
      const t = (fireTick.get(v) ?? 0) - dt;
      if (t <= 0) {
        const dark = v.wrecked || v.hp < 20;
        if (v.wrecked) particles.flames(v.x, 0.9, v.z, v.burn > 10 ? Math.min(1, v.burn / 600) : v.burn / 10); // Flammen schwinden beim Löschen
        else particles.smoke(v.x + Math.sin(v.heading) * 1.4, v.z + Math.cos(v.heading) * 1.4, 1.0, dark ? 0x222222 : 0xbbbbbb);
        fireTick.set(v, 0.08);
      } else fireTick.set(v, t);
    }
  }
}

function explode(v: Vehicle) {
  pedestrians.alarm(v.x, v.z, 70, 8);
  sfx.crash(30);
  sfx.shot('boom');
  particles.sparks(v.x, 1, v.z, 24);
  particles.fireball(v.x, 0.4, v.z, v.spec.length > 6 ? 1.6 : 1);
  particles.debris(v.x, 0.4, v.z, v.paint, 10);
  shakeT = Math.max(shakeT, 0.5 * Math.max(0, 1 - Math.hypot(player.position.x - v.x, player.position.z - v.z) / 45));
  const killed = pedestrians.blast(v.x, v.z, 7);
  const px = player.position.x, pz = player.position.z;
  if (v === driving) {
    // Explosion im eigenen Wagen: Spieler wird herausgeschleudert
    const s = Math.sin(v.heading), c = Math.cos(v.heading);
    player.position.set(v.x + c * 3, 0, v.z - s * 3);
    player.visible = true;
    driving = null;
    stats.damage(35);
  } else if (Math.hypot(v.x - px, v.z - pz) < 6) stats.damage(45);
  if (killed > 0) wanted.crime(killed * 1.5);
  for (const o of vehicles) { // Druckwelle schiebt Nachbarn und beschädigt sie
    if (o === v) continue;
    const d = Math.hypot(o.x - v.x, o.z - v.z);
    if (d < 7) { o.vx += ((o.x - v.x) / (d || 1)) * 6; o.vz += ((o.z - v.z) / (d || 1)) * 6; o.damage(25); }
  }
}

const lootEl = document.getElementById('loot')!;
let tunnelLight = 0;
let lootT = 0, lastPx = NaN, lastPz = NaN;
/** Gesundheit, Miete, Tunnellicht, Wasser, Strecke, Beute am Boden. */
function updateWorldState(dt: number, px: number, pz: number) {
  stats.update(dt);
  progress.playSeconds += dt;
  accrueRent(home, dt / DAY_SECONDS);
  { // Im Tunnel heller (Raumlicht), sanft ein- und ausblenden
    const ty = driving ? driving.group.position.y : player.position.y;
    const inTunnel = tunnelFloorAt(driving ? driving.x : px, driving ? driving.z : pz) !== null && ty < 40 + 60 && (tunnelFloorAt(driving ? driving.x : px, driving ? driving.z : pz) as number) + 7 > ty;
    tunnelLight += ((inTunnel ? 0.9 : interior ? 1.1 : 0) - tunnelLight) * Math.min(1, dt * 4); // auch Innenräume bekommen Raumlicht (unabhängig von der Tageszeit)
  }
  // Fahrzeuge im Wasser werden gebremst und gehen nach wenigen Sekunden unter (Wrack)
  for (const v of vehicles) {
    if (v.wrecked || interior) continue;
    if (v.spec.kind !== 'boat' && groundHeight(v.x, v.z, v.group.position.y) < SEA_LEVEL - 0.5 || (v.group.position.y < 1 && inCityRiver(v.x, v.z))) { v.vx *= 1 - Math.min(1, dt * 1.8); v.vz *= 1 - Math.min(1, dt * 1.8); if (v.damage(dt * 30) && v === driving) banner('FAHRZEUG VERSUNKEN'); }
  }
  { const fx = driving ? driving.x : px, fz = driving ? driving.z : pz; if (!Number.isNaN(lastPx)) { const dd = Math.hypot(fx - lastPx, fz - lastPz); if (dd < 20) progress.distance += dd; } lastPx = fx; lastPz = fz; }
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
  } else {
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
  reticleEl.style.display = aiming() ? 'block' : 'none';
  combatTime += dt;
  loadout.update(dt);
  if (carArmT > 0 && (carArmT -= dt) <= 0 || !driving) carArm.visible = false;
  carFireSide = keys.has('KeyZ') ? -1 : keys.has('KeyC') ? 1 : 0;
  const carGun = !!driving && !interior && (triggerDown() || carFireSide !== 0) && (loadout.current === 'pistol' || loadout.current === 'smg');
  if (carGun || (!driving && !flying && !interior && triggerDown())) {
    const shot = loadout.trigger(stats.rapid);
    if (shot && 'empty' in shot) { if (pressed.has('KeyG') || mouseFirePressed) sfx.click(); }
    else if (shot) { if (shot.id === 'grenade') throwGrenade(); else fireWeapon(shot.id, shot.spec); }
  }
  if (!interior && pressed.has('KeyX') && (!driving || loadout.current === 'pistol' || loadout.current === 'smg')) loadout.reload();
  if (loadout.reloading && !wasReloading) sfx.click();
  wasReloading = loadout.reloading;
  grenades.update(dt, groundHeight, (ox, oy, oz, dx, dy, dz, len) => city.rayHit({ ox, oy, oz, dx, dy, dz }, len)?.t ?? null, explodeGrenade);
  meleeCd = Math.max(0, meleeCd - dt);
  if (meleeT > 0) { meleeT = Math.max(0, meleeT - dt * 3.2); playerHuman.punch(1 - meleeT, meleeVar); }
  if (!driving && !interior && pressed.has('KeyV') && meleeCd <= 0) { meleeT = 1; melee(); }
  updateHeld();
  recoilT = Math.max(0, recoilT - dt); shakeT = Math.max(0, shakeT - dt);
  weaponEl.textContent = driving || flying || interior ? '' : loadout.hud();
  weaponEl.classList.toggle('empty', !driving && loadout.total() === 0);
  bullets.update(dt, traceBullet, onBulletHit);
  hitmarkT = Math.max(0, hitmarkT - dt); if (hitmarkT <= 0) hitmarkEl.style.opacity = '0';
  hurtT = Math.max(0, hurtT - dt); if (hurtT <= 0) hurtEl.style.opacity = '0';
  mouseFirePressed = false;
  if (hitDebug.visible) drawHitboxes(hitDebug, { vehicles, peds: pedestrians.peds, police, owned, city, player, driving, interior: !!interior });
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
    if (driving.speed > 7 && keys.has('Space')) {
      const s = Math.sin(driving.heading), c = Math.cos(driving.heading);
      particles.smoke(driving.x - s * 1.6 + c * 0.8, driving.z - c * 1.6 - s * 0.8);
      particles.smoke(driving.x - s * 1.6 - c * 0.8, driving.z - c * 1.6 + s * 0.8);
    }
  }
  const throttle = driving ? (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0) : 0;
  sfx.update(!!driving, driving ? Math.abs(driving.forwardSpeed) / driving.spec.maxSpeed : 0, throttle, Infinity, 0, police.heli ? police.heli.distTo(px, pz) : Infinity);
  {
    const em: SirenEmitter[] = [], yawC = Math.atan2(camera.getWorldDirection(camDir).x, camDir.z);
    const add = (v: Vehicle, kind: SirenKind) => { const dx = v.x - px, dz = v.z - pz; em.push({ kind, dist: Math.hypot(dx, dz), pan: sirenPan(dx, dz, yawC) }); };
    if (wanted.stars > 0) for (const c of police.cops) add(c.vehicle, 'police');
    for (const v of medics.vehiclesActive) add(v, 'ambulance');
    for (const v of rescue.fireActive) add(v, 'fire');
    for (const c of dispatch.calls) add(c.r.v, c.kind);
    em.sort((a, b) => a.dist - b.dist);
    sfx.setSirens(em.slice(0, 3));
  }
  particles.update(dt);
}

/** Flugverkehr, Brückengänger, Polizei, Fahndung, Fahrzeugschaden, Tod. */
function updatePolice(dt: number, px: number, pz: number) {
  airTraffic.update(dt, px, pz);
  airHitCd = Math.max(0, airHitCd - dt);
  if (airHitCd <= 0 && airTraffic.count > 0) { // rollendes Flugzeug erfasst Fußgänger und Fahrzeuge auf der Piste
    if (!driving && !flying && !interior && !riding && airTraffic.groundHazard(px, pz, 1.2)) { stats.damage(70, 0.3); hurtEl.style.opacity = '1'; hurtT = 0.3; sfx.crash(6); banner('VOM FLUGZEUG ERFASST'); airHitCd = 1.5; }
    for (const v of vehicles) if (!v.wrecked && airTraffic.groundHazard(v.x, v.z, v.spec.length / 2)) { if (v.damage(120)) explode(v); sfx.crash(6); airHitCd = 1.5; }
  }
  bridgeWalkers.update(dt, px, pz);
  police.playerCar = driving;
  police.lethal = wanted.lethal;
  { // Versteckt: im Tunnel, im Parkhaus oder im Gebäude sieht der Hubschrauber den Spieler nicht
    const spot = hideSpot({ x: driving ? driving.x : px, z: driving ? driving.z : pz, y: player.position.y, inInterior: !!interior, tunnelFloor: tunnelFloorAt, deck: deckNear, overpass: overpassHeight });
    police.playerHidden = spot !== null;
    if (spot !== hideSpotNow && spot && wanted.stars > 0) banner(`VERSTECKT: ${spot.toUpperCase()}`);
    hideSpotNow = spot;
  }
  police.update(dt, wanted.stars, driving ? driving.x : px, driving ? driving.z : pz, driving ? driving.speed : 0, city, driving && driving.speed > 6 ? { x: driving.vx, z: driving.vz } : undefined);
  // Fahndung: gesehen wird man nur mit freier Sichtlinie (Häuser verdecken), der Hubschrauber sieht von oben
  wanted.update(dt, police.sees(px, pz, 70, police.copLos!) || (police.heliLit && police.heliDistance(px, pz) < 150), police.nearest(px, pz) > 120 && police.heliDistance(px, pz) > 160, police.playerHidden);
  updateVehicleDamage(dt);
  if (stats.dead) triggerDeath('GESTORBEN', DEATH_PENALTY);
}

/** Anzeige: Sterne, Minikarte, Geld, Leben, Level. */
function updateHud(dt: number, px: number, pz: number) {
  starsEl.innerHTML = '★'.repeat(wanted.stars) + `<span class="off">${'★'.repeat(5 - wanted.stars)}</span>` + (police.searching ? ' <span class="srch">POLIZEI SUCHT</span>' : '');
  storyEl.style.display = missionEl.style.display = interior ? 'none' : '';
  minimap.visible = !interior;
  if (!interior) {
    const onMission = questBusy || missions.phase === 'active' || taxiJob.phase === 'pickup' || taxiJob.phase === 'ride';
    const dots: MapDot[] = onMission ? [] : city.shopsNear(px, pz, 200).map((sh) => ({ x: sh.x, z: sh.z, color: SHOP_COLORS[sh.kind], r: sh.kind === 'home' ? 7 : 4, icon: sh.kind === 'home' ? 'home' as const : undefined, glyph: SHOP_SYMBOLS[sh.kind]?.glyph }));
    if (!onMission) for (const l of SCRAP_LOTS) { const c = lotCenter(l); if (Math.hypot(c.x - px, c.z - pz) < 260) dots.push({ x: c.x, z: c.z, color: SCRAP_SYMBOL.color, glyph: SCRAP_SYMBOL.glyph }); }
    if (!onMission) for (const d of decksNearPlayer(px, pz, 220)) dots.push({ x: d.cx, z: d.cz, color: PARKHAUS_SYMBOL.color, glyph: PARKHAUS_SYMBOL.glyph });
    if (!onMission) for (const a of city.atmsNear(px, pz, 120)) dots.push({ x: a.x, z: a.z, color: ATM_SYMBOL.color, glyph: ATM_SYMBOL.glyph });
    if (!onMission) for (const r of ramps()) if (!hasStunt(progress.stuntMask, r.id) && Math.hypot(r.x - px, r.z - pz) < 260) dots.push({ x: r.x, z: r.z, color: STUNT_SYMBOL.color, glyph: STUNT_SYMBOL.glyph }); // offene Stunt-Rampen
    for (const b of city.busStopsNear(px, pz, 200)) dots.push({ x: b.x, z: b.z, color: BUS_COLOR, r: 2.6 });
    for (const d of tramDots(px, pz, 220)) dots.push(d);
    for (const p of city.stationsNear(px, pz, 200)) dots.push({ x: p.x, z: p.z, color: STATION_COLORS[p.kind ?? 'police'], r: p.big ? 7 : 5, ring: '#ffffff', glyph: STATION_SYMBOLS[p.kind ?? 'police'].glyph });
    for (const s of STATIONS) dots.push({ x: stationX(s), z: RAIL_Z, color: RAIL_SYMBOL.color, r: 5, glyph: RAIL_SYMBOL.glyph });
    dots.push({ x: trains.x, z: RAIL_Z, color: '#ffffff', r: 3.2 });
    if (waypoint && Math.hypot(waypoint.x - px, waypoint.z - pz) < 18) { waypoint = null; banner('ZIEL ERREICHT'); }
    const flash = Math.floor(performance.now() / 250) % 2 === 0;
    for (const v of vehicles) {
      if (v === driving) continue;
      const cop = police.isCop(v);
      const mine = owned.some((o) => o.v === v);
      dots.push({ x: v.x, z: v.z, color: mine ? '#4cff8a' : cop ? (flash ? '#ff3030' : '#3a7bff') : '#c9c9c9', r: mine ? 4 : cop ? 5.2 : 2.4, ring: cop ? (wanted.stars > 0 ? (flash ? '#ffffff' : '#ffd24a') : '#7fa8ff') : undefined });
    }
    for (const o of police.officers) if (o.state === 'run') dots.push({ x: o.x, z: o.z, color: flash ? '#ff3030' : '#3a7bff', r: 3.6, ring: '#ffffff' });
    for (const b of police.blocks) for (const c of b.cars) dots.push({ x: c.vehicle.x, z: c.vehicle.z, color: flash ? '#3a7bff' : '#ff3030', r: 4.4, ring: '#ffd24a' });
    if (police.heli) dots.push({ x: police.heli.x, z: police.heli.z, color: '#ffffff', r: 5.5, ring: flash ? '#ff3030' : '#3a7bff' });
    if (police.armyHeli) dots.push({ x: police.armyHeli.x, z: police.armyHeli.z, color: '#6b8e3a', r: 5.5, ring: '#ffffff' });
    minimap.draw({ px, pz, yaw, dots, targets: withWaypoint(), zone: police.searching && police.lastSeen ? { x: police.lastSeen.x, z: police.lastSeen.z, r: 90 } : null });
  }
  moneyEl.textContent = `$${stats.money}`;
  armorEl.style.width = `${stats.armor}%`;
  hpEl.style.width = `${(stats.health / stats.maxHealth) * 100}%`;
  const li = levelInfo(progress.xp);
  lvlTxtEl.textContent = li.need ? `Level ${li.level} · ${li.into}/${li.need} XP` : `Level ${li.level} (Höchststufe)`;
  lvlFillEl.style.width = `${li.fraction * 100}%`;
  if (bannerT > 0 && (bannerT -= dt) <= 0) bannerEl.style.opacity = '0';
}

function updateGameplay(dt: number) {
  const px = player.position.x, pz = player.position.z;
  updateWorldState(dt, px, pz);
  updateCollisionDamage(dt, px, pz);
  updateStunts(dt);
  updateCollectibles(dt, px, pz);
  updateCombat(dt);
  updateVehicleEffects(dt, px, pz);
  updatePolice(dt, px, pz);
  updateStory(dt, px, pz);
  updateMissions(dt, px, pz);
  updateTaxi(dt, px, pz);
  updateDuty(dt, px, pz);
  updateHud(dt, px, pz);
}

const skyUniforms = (sky.material as THREE.ShaderMaterial).uniforms;
const clockEl = document.getElementById('clock')!;
const placeEl = document.getElementById('place')!;
const updatePlace = createPlaceLabel(placeEl);
// Gebiets-Himmel: weich zur Zielstimmung blenden (Tönung, Nebelweite)
const biomeNow = { r: 1, g: 1, b: 1, amount: 0, near: 0, far: 0 };
const tintTmp = new THREE.Color();
function applyAtmosphere() {
  const a = atmosphereAt(timeOfDay);
  const r = weather.rain, bright = Math.max(0.12, 1 - a.night * 0.88);
  const bs = biomeSky(camera.position.x, camera.position.z), k = 0.04;
  biomeNow.r += (bs.color[0] - biomeNow.r) * k; biomeNow.g += (bs.color[1] - biomeNow.g) * k; biomeNow.b += (bs.color[2] - biomeNow.b) * k;
  biomeNow.amount += (bs.amount - biomeNow.amount) * k; biomeNow.near += (bs.fogNear - biomeNow.near) * k; biomeNow.far += (bs.fogFar - biomeNow.far) * k;
  tintTmp.setRGB(biomeNow.r * bright, biomeNow.g * bright, biomeNow.b * bright);
  skyUniforms.top.value.copy(overcast(a.top, r, bright * 0.8)).lerp(tintTmp, biomeNow.amount * 0.5);
  skyUniforms.mid.value.copy(overcast(a.mid, r, bright)).lerp(tintTmp, biomeNow.amount * 0.8);
  skyUniforms.horizon.value.copy(overcast(a.horizon, r, bright)).lerp(tintTmp, biomeNow.amount);
  (scene.background as THREE.Color).copy(skyUniforms.horizon.value);
  fog.color.copy(skyUniforms.horizon.value);
  roadConditions.grip = 1 - 0.38 * r; // Regen: rutschige Straße
  fog.near = (130 - 90 * r + biomeNow.near * (1 - r)) * viewScale;
  fog.far = (340 - 170 * r + biomeNow.far * (1 - r)) * viewScale;
  sun.color.copy(a.sun);
  sun.intensity = a.sunIntensity * (1 - 0.65 * r);
  hemi.intensity = a.hemiIntensity * (1 - 0.2 * r) + tunnelLight;
  nightUniform.value = a.night;
  traffic.night = a.night;
  if (driving && !driving.wrecked && !interior && a.night > 0.15) {
    const hs = Math.sin(driving.heading), hc = Math.cos(driving.heading), hy = driving.group.position.y;
    headlight.position.set(driving.x + hs * 1.8, hy + 0.9, driving.z + hc * 1.8);
    headlight.target.position.set(driving.x + hs * 24, hy - 0.2, driving.z + hc * 24);
    headlight.intensity = 90 * a.night;
    beamCone.visible = true;
    beamCone.position.set(driving.x + hs * 2.2, hy + 0.75, driving.z + hc * 2.2);
    beamCone.rotation.set(0.04, driving.heading, 0, 'YXZ');
    (beamCone.material as THREE.MeshBasicMaterial).opacity = 0.22 * a.night * (1 + r);
  } else { headlight.intensity = 0; beamCone.visible = false; }
  wetUniform.value += (r - wetUniform.value) * 0.004; // Nässe folgt dem Regen langsam (Boden trocknet später)
  (stars.material as THREE.PointsMaterial).opacity = Math.max(0, a.night * 1.2 - 0.2);
  clouds.mat.color.copy(a.horizon).lerp(new THREE.Color(0xffffff), 1 - a.night * 0.85);
  overcast(clouds.mat.color, r, bright * 0.9);
  stars.position.copy(camera.position);
  clockEl.textContent = formatClock(timeOfDay);
  updatePlace(driving ? driving.x : player.position.x, driving ? driving.z : player.position.z, !!interior);
}

/** Einsatzfahrzeuge mit Blaulicht im Einsatz: Verkehr gibt ihnen Vorfahrt. */
function emergencyVehicles(): Vehicle[] {
  const out: Vehicle[] = [...medics.vehiclesActive, ...rescue.activeVehicles, ...dispatch.active];
  if (wanted.stars > 0) for (const c of police.cops) out.push(c.vehicle);
  for (const n of police.investigations.list) if (n.phase === 'drive') out.push(n.cop.vehicle);
  return out;
}

let phoneT = 0;
function update(dt: number) {
  // Fahrzeuge ohne Fahrer rollen aus und kollidieren
  for (const v of vehicles) {
    if (v !== driving && !v.aiControlled && v.speed > 0.02) v.update(dt, { throttle: 0, steer: 0, handbrake: true }, city);
  }
  // KI-Autos bremsen für Fußgänger und für den Spieler zu Fuß
  const obstacles = pedestrians.positions();
  const tramBlockers = [...vehicles.map((v) => ({ x: v.x, z: v.z })), ...obstacles, ...(driving || riding ? [] : [{ x: player.position.x, z: player.position.z }])];
  trams.update(dt, { time: traffic.time, blockers: tramBlockers, night: nightUniform.value });
  { // Spieler zu Fuß aus den Wagenkästen schieben; erfasst die fahrende Bahn ihn, gibt es Schaden (sie bremst sonst vor ihm)
    const foot = !driving && !riding && !flying && !interior && state === 'playing' ? { x: player.position.x, z: player.position.z } : null;
    trams.collide(vehicles, foot, (hit) => {
      if (hit && trainHitCd <= 0) { trainHitCd = 1.5; stats.damage(TRAM_HIT_DAMAGE, 0.6); hurtEl.style.opacity = '1'; hurtT = 0.3; sfx.crash(10); banner('VON DER STRASSENBAHN ERFASST'); }
    });
    if (foot) { player.position.x = foot.x; player.position.z = foot.z; }
  }
  obstacles.push(...trams.obstaclePoints());
  if (!driving && !flying && !interior) obstacles.push({ x: player.position.x, z: player.position.z });
  for (const v of vehicles) if (isCashVan(v.spec) && v.aiControlled && !v.wrecked && (v.hp < 60 || vans.aimedAt(v))) { traffic.release(v); banner('DER FAHRER HÄLT AN'); } // Fahrer gibt auf
  for (const v of vehicles) if (v.wrecked && v.burn > 0 && Math.hypot(v.x - player.position.x, v.z - player.position.z) < 150) obstacles.push({ x: v.x, z: v.z }); // Fahrer umfahren Brandherde
  traffic.update(dt, player.position.x, player.position.z, city, obstacles, emergencyVehicles());
  busPassengers.update(dt, player.position.x, player.position.z, city.busStopsNear(player.position.x, player.position.z, 110), traffic.buses);
  countryTraffic.update(dt, player.position.x, player.position.z, city, obstacles);
  parkedCars.update(dt, player.position.x, player.position.z, city, driving);
  wildlife.update(dt, player.position.x, player.position.z, [
    ...(driving || interior ? [] : [{ x: player.position.x, z: player.position.z, speed: 1 }]),
    ...vehicles.filter((v) => v.speed > 1 && Math.hypot(v.x - player.position.x, v.z - player.position.z) < 200).map((v) => ({ x: v.x, z: v.z, speed: v.speed })),
  ]);
  city.setSignalStates(signalState(traffic.time, 'x'), signalState(traffic.time, 'z'));
  pedestrians.update(dt, player.position.x, player.position.z, vehicles, traffic.time, city);
  rescue.update(dt, player.position.x, player.position.z, city);
  medics.update(dt, player.position.x, player.position.z, city);
  dispatch.update(dt, player.position.x, player.position.z, city);
  if (phone.open) { if (state !== 'playing' || phoneBlock() || interior) closePhone(); else { phoneT -= dt; if (phoneT <= 0) { phoneT = 0.5; phoneView.render(); } } }
  updatePatient();
  // Verlassene, weit entfernte Fahrzeuge aufräumen
  for (let i = vehicles.length - 1; i >= 0; i--) {
    const v = vehicles[i];
    if (v.disposable && v !== driving && v !== riding && Math.hypot(v.x - player.position.x, v.z - player.position.z) > 350) {
      scene.remove(v.group);
      vehicles.splice(i, 1);
    }
  }
  if (riding && !isTrainCar(riding) && !isTramCar(riding) && !vehicles.includes(riding)) { riding = null; player.visible = true; }
  for (const a of aircraft) if (a !== flying) a.update(dt, NO_INPUT, groundHeight(a.x, a.z, a.y), false);
  updateDoors(dt);
  soldCars.update(dt, city, player.position.x, player.position.z);
  debris.update(dt);
  ejectedDrivers.update(dt, (x, z, y) => groundHeight(x, z, y));
  if (cine) updateCine(dt); else if (flying) updateFlying(dt, flying); else if (driving) updateDriving(dt, driving); else if (riding) { if (isTrainCar(riding)) updateRidingTrain(dt, riding); else if (isTramCar(riding)) updateRidingTram(riding); else updateRiding(dt, riding); } else updateOnFoot(dt);
  updateFuelStation();
  updateContacts(dt);
  jailer.update(dt);
  bankAlarm.update(dt);
  vans.update(dt, player.position.x, player.position.z);
  stalls.updateVendors(dt, player.position.x, player.position.z);
  repairCrew.update(dt, player.position.x, player.position.z, city);
  stalls.updateHoldup(dt, player.position.x, player.position.z, !interior && !driving);
  shopHoldup.update(dt, !!interior && player.position.z - interior.cz < CLERK_Z + 4.2);
  aftermath.update(dt, player.position.x, player.position.z, !interior);
  if (state === 'playing' && pressed.has('KeyK') && !cine) refuelHelp();
  for (let i = shells.length - 1; i >= 0; i--) { const s = shells[i]; s.t -= dt; if (s.t <= 0) { explodeGrenade(s.x, 0.4, s.z); shells.splice(i, 1); } }
  // Zug: fährt nach Fahrplan, Schranken, Kollision mit Fahrzeugen und der Spielfigur zu Fuß
  if (trains.manual && !(riding && isTrainCar(riding))) trains.releaseManual();
  trains.update(dt, player.position.x, player.position.z, nightUniform.value);
  trainPassengers.update(dt, player.position.x, player.position.z, trains);
  {
    const foot = !driving && !riding && !interior ? { x: player.position.x, z: player.position.z } : null;
    trainHitCd -= dt;
    trains.collide(vehicles, foot, (deadly) => {
      if (deadly && trainHitCd <= 0) { trainHitCd = 1.5; stats.damage(400, 1.0); hurtEl.style.opacity = '1'; hurtT = 0.3; sfx.crash(20); banner('VOM ZUG ERFASST'); }
    });
    if (foot) player.position.z = foot.z;
  }
  for (let i = 0; i < vehicles.length; i++) {
    for (let j = i + 1; j < vehicles.length; j++) collideVehicles(vehicles[i], vehicles[j]);
  }

  updateGameplay(dt);
  radio.setActive(!!driving);
  radioEl.style.opacity = driving ? '1' : '0';
  speedEl.textContent = driving ? `${Math.round(Math.abs(driving.forwardSpeed) * 3.6)} km/h · Tank ${Math.round(driving.fuel)} %` : '';
  city.update(player.position.x, player.position.z);
  bridgeArches.update(player.position.x, player.position.z);
  ground.position.set(player.position.x, -14.5, player.position.z);
  water.position.set(Math.round(player.position.x / 62) * 62, SEA_LEVEL, Math.round(player.position.z / 62) * 62);
  waterTime.value += dt;
  weather.update(dt);
  if (import.meta.env.DEV && pressed.has('KeyR')) weather.toggle(); // Entwicklertaste
  rain.update(dt, weather.rain, camera.position.x, camera.position.y, camera.position.z);
  if (interior) rain.lines.visible = false;
  timeOfDay = (timeOfDay + dt / DAY_SECONDS) % 1;
  if (import.meta.env.DEV && pressed.has('KeyT')) timeOfDay = (timeOfDay + 1 / 24) % 1; // Entwicklertaste
  applyAtmosphere();
  const sd = sunDirection(timeOfDay).multiplyScalar(70);
  sun.position.set(player.position.x + sd.x, sd.y, player.position.z + sd.z);
  sun.target.position.copy(player.position);
  sun.target.updateMatrixWorld();
  updateCamera(dt);
  sky.position.copy(camera.position);
  clouds.update(dt, camera.position.x, camera.position.z);
  pressed.clear();
}

// Spielstand: beim Start laden, alle 10 s und beim Schließen speichern (Taste N: neues Spiel)
function saveGame() {
  if (!saveEnabled) return; // im Startmenü darf der Spielstand nicht überschrieben werden
  const snap: GameSnapshot = {
    money: stats.money, bank: stats.bank, health: stats.health, timeOfDay,
    missionsCompleted: missions.completed, x: interior ? interior.cx : player.position.x, z: interior ? interior.cz : player.position.z, story: story.index, side: side.progress,
    armor: stats.armor, rapid: stats.rapid,
    owned: owned.filter((o) => !o.v.wrecked).map((o) => encodeVehicle(o.key, o.v.tune)),
    weapons: loadout.toJSON(),
    progress, earned: stats.earned, home, fleet: fleetSave(), canisters,
    heat: wanted.heat, lethal: wanted.lethal, jail: jailer.state?.t ?? 0,
  };
  const pending = pendingDeath();
  writeSave(snapshotToSave(pending ? settlePendingDeath(snap, pending) : snap));
}
/** Tod oder Festnahme, deren Folgen noch ausstehen (Todesbildschirm, Sturz, Festnahme-Animation): Neuladen darf sie nicht umgehen. */
function pendingDeath(): PendingDeath | null {
  const d = deathInfo ?? (cine?.kind === 'bust' ? { text: 'FESTGENOMMEN', penalty: BUST_PENALTY } : stats.dead ? { text: 'GESTORBEN', penalty: DEATH_PENALTY } : null);
  if (!d) return null;
  const busted = d.text === 'FESTGENOMMEN';
  return { busted, penalty: d.penalty, cap: capFor(busted), keep: PENALTY_KEEP, spot: busted ? PRISON_DOOR : wakeSpot(), maxHealth: stats.maxHealth, jail: jailTime(wanted.stars) };
}
const loaded = loadSave();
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
  for (const f of saved.fleet) addFleet(f.kind, f);
  canisters = saved.canisters;
  if (home.outfit > 0) setOutfit(home.outfit);
  stats.armor = saved.armor;
  stats.rapid = saved.rapid;
  timeOfDay = saved.timeOfDay;
  missions.completed = saved.missionsCompleted;
  wanted.heat = saved.heat; if (saved.lethal) wanted.markLethal();
  player.position.set(saved.x, groundHeight(saved.x, saved.z), saved.z);
  city.update(saved.x, saved.z, 9);
  // Gekaufte Fahrzeuge parken in einer Reihe am Bordstein neben dem Startpunkt
  saved.owned.forEach((key, i) => addOwned(key, START_X + 18 + i * 9, START_Z - 5.5, -Math.PI / 2));
  missions.offerNear(saved.x, saved.z);
  if (saved.jail > 0) jailer.start(1, saved.jail); // Haft läuft nach dem Neuladen weiter
  banner('SPIEL GELADEN');
}
setInterval(() => { if (!document.hidden && state === 'playing') saveGame(); }, 10000);
addEventListener('beforeunload', saveGame);

// ---------------------------------------------------------------- Menüs, Pause, Tod, Karte
const SKIP_MENU_KEY = 'gta-skipmenu';
const CIVIC_NAMES = { hospital: 'Krankenhaus', prison: 'Gefängnis', school: 'Schule', military: 'Militär', airport: 'Flughafen', fire: 'Feuerwache', ems: 'Rettungswache' };
const bigMap = new BigMap([
  { color: '#ff9d2e', label: 'Burger-Bude', glyph: 'E', key: 'food' }, { color: '#ff5a4a', label: 'Waffen & Schutz', glyph: 'W', key: 'gun' }, { color: '#3fd0ff', label: 'Werkstatt', glyph: 'K', key: 'garage' }, { color: '#ffffff', label: 'Autoankauf (Ring)' }, { color: '#6fa8ff', label: 'Parkplatz / Parkhaus (PH)', glyph: 'PH', key: 'parking' }, { color: SCRAP_SYMBOL.color, label: 'Schrottplatz', glyph: SCRAP_SYMBOL.glyph, key: 'scrap' }, { color: '#ff6bd5', label: 'Autohaus', glyph: 'A', key: 'dealer' },
  { color: '#3ddc84', label: 'Immobilien', key: 'home' }, { color: '#e8c64a', label: 'Immobilienmakler', glyph: 'I', key: 'realtor' }, { color: '#e8c64a', label: 'Juwelier', glyph: 'J', key: 'jewelry' }, { color: '#2e9e5b', label: 'Bank $ / Geldautomat €', glyph: '$', key: 'bank' }, { color: '#e07b1a', label: 'Tankstelle', glyph: 'T', key: 'kiosk' }, { color: '#b57edc', label: 'Hotel', glyph: 'H', key: 'hotel' }, { color: BUS_COLOR, label: 'Bushaltestelle', key: 'bus' }, { color: TRAM_COLOR, label: 'Straßenbahn', key: 'tram' }, { color: '#5a63c8', label: 'Bahnhof / Zug', glyph: 'B', key: 'rail' }, { color: '#2a6bff', label: 'Polizeiwache', glyph: 'P', key: 'police' }, ...(['hospital', 'prison', 'school', 'military', 'airport', 'fire', 'ems'] as const).map((k) => ({ color: STATION_SYMBOLS[k].color, label: CIVIC_NAMES[k], glyph: STATION_SYMBOLS[k].glyph, key: 'civic' })),
  { color: STUNT_SYMBOL.color, label: 'Stunt-Rampe (grau: geschafft)', glyph: STUNT_SYMBOL.glyph, key: 'stunt' }, { color: '#b06bff', label: 'Auftrag' }, { color: '#ffd21f', label: 'Mission' }, { color: '#ff9f1a', label: 'Taxi' }, { color: '#4cff8a', label: 'Deine Fahrzeuge', key: 'owned' }, { color: '#ffffff', label: 'Markierung' },
]);
bigMap.onPick = (x, z) => { waypoint = waypoint && Math.hypot(waypoint.x - x, waypoint.z - z) < bigMap.range * 0.05 ? null : { x, z }; };

function showSettingsMenu() { menus.showSettings(settingRows(settings), () => menus.showPause()); }
function showKeysMenu() { menus.showKeys(bindingRows(bindings), () => showSettingsMenu()); }

const menus = new Menus({
  onContinue: () => beginPlay(),
  onNewGame: () => { clearSave(); sessionStorage.setItem(SKIP_MENU_KEY, '1'); removeEventListener('beforeunload', saveGame); location.reload(); },
  onTutorial: () => { const back = state === 'paused' ? () => menus.showPause() : () => menus.showStart(!!loadSave()); menus.showTutorial(() => { markTutorialSeen(localStorage); back(); }); },
  onResume: () => setState('resume'),
  onMap: () => openMap('paused'),
  onSave: () => { saveGame(); const b = document.querySelector('#menus button[data-act="save"]'); if (b) b.textContent = 'Gespeichert'; },
  onMainMenu: () => { saveGame(); saveEnabled = false; setState('menu'); },
  onSettings: () => showSettingsMenu(),
  onSetting: (key, dir) => { settings = changeSetting(settings, key as keyof Settings, dir); applySettings(); showSettingsMenu(); },
  onKeys: () => showKeysMenu(),
  onKeyBind: (logical, physical) => {
    const r = rebind(bindings, logical, physical);
    if (!r.ok) return r.reason;
    bindings = r.bindings; applyBindings();
    return `Gespeichert: ${REBINDABLE.find((x) => x.code === logical)?.label} = ${keyLabel(physical)}`;
  },
  onKeysReset: () => { bindings = {}; applyBindings(); showKeysMenu(); },
  onTravel: () => menus.showTravel(travelSpots(home.properties, PLAYER_START.x, PLAYER_START.z).map((t) => t.name), () => menus.showPause()),
  onTravelTo: (i) => {
    const t = travelSpots(home.properties, PLAYER_START.x, PLAYER_START.z)[i];
    if (!t || state !== 'paused') return;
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
    menus.showStats(statRows(progress, stats.money, stats.earned, missions.completed + story.index + side.progress), back);
  },
  onBail: () => {
    if (state !== 'dead' || !deathInfo || bailOffer === null || stats.money < bailOffer) return;
    const price = bailOffer; deathInfo = null; bailOffer = null;
    setState('respawn');
    stats.earn(-price);
    wanted.clear(); police.clear(); aftermath.reset();
    banner(`KAUTION BEZAHLT  -$${price}`);
  },
  onRespawn: () => {
    if (state !== 'dead' || !deathInfo) return;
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
  keys.clear(); pressed.clear(); releaseMouse();
  if (state !== 'playing' && pointerLocked()) document.exitPointerLock();
  if (state !== 'playing') hintEl.textContent = ''; // keine Hinweise wie „F: einsteigen“ über Tod, Pause oder Karte
  document.body.classList.toggle('in-menu', state === 'menu');
  document.body.classList.toggle('frozen', state !== 'playing');
  if (state === 'playing') { menus.hide(); bigMap.close(); sfx.resume(); }
  else if (state === 'paused') { sfx.pause(); menus.showPause(); }
  else if (state === 'map') { menus.hide(); bigMap.open(); }
  else if (state === 'menu') { sfx.pause(); minimap.visible = false; menus.showStart(!!loadSave()); }
  else if (state === 'dead') sfx.pause();
  return true;
}

function openMap(from: 'playing' | 'paused') { mapReturn = from === 'paused' ? 'paused' : 'playing'; setState('map'); }
function closeMap() {
  if (state !== 'map') return;
  if (mapReturn === 'paused') { state = 'paused'; bigMap.close(); menus.showPause(); keys.clear(); pressed.clear(); } else setState('closeMap');
}

/** Spiel beginnen oder fortsetzen; beim allerersten Mal mit Einweisung. */
function beginPlay() {
  saveEnabled = true;
  sfx.unlock();
  const go = () => { setState('start'); };
  if (tutorialSeen(localStorage)) go();
  else menus.showTutorial(() => { markTutorialSeen(localStorage); go(); });
}

let bailOffer: number | null = null;
let deathFallDone = false;
function triggerDeath(text: string, penalty: number) {
  if (state !== 'playing') return;
  if (cine?.kind === 'fall') return; // Zusammenbruch läuft noch
  if (!testMode && !deathFallDone && text !== 'FESTGENOMMEN' && !cine && !driving && !riding && !flying && !interior) {
    startCine({ kind: 'fall', done: () => { deathFallDone = true; triggerDeath(text, penalty); deathFallDone = false; } });
    return;
  }
  if (testMode) { if (text === 'FESTGENOMMEN') progress.busted++; else progress.deaths++; respawnPlayer(text, penalty); return; }
  deathInfo = { text, penalty };
  if (text === 'FESTGENOMMEN') progress.busted++; else progress.deaths++;
  setState('die');
  if (text === 'FESTGENOMMEN') { // Wer nur gestohlen hat, kann sich freikaufen; bei schweren Taten gibt es keine Kaution
    const bail = wanted.lethal || wanted.stars >= 4 ? null : 250 + 250 * wanted.stars;
    bailOffer = bail;
    menus.showBusted(bail, bail !== null && stats.money >= bail, penaltyPreview(stats.money, penalty, capFor(true), PENALTY_KEEP), loadout.owned.size > 1);
  } else menus.showDeath(text, penaltyPreview(stats.money, penalty, capFor(false), PENALTY_KEEP));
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
  } else if (state === 'map') {
    const px = player.position.x, pz = player.position.z;
    const onMissionMap = questBusy || missions.phase === 'active' || taxiJob.phase === 'pickup' || taxiJob.phase === 'ride';
    const dots: MapDot[] = (onMissionMap ? [] : city.shopsNear(px, pz, bigMap.range * 1.3)).map((sh) => ({ x: sh.x, z: sh.z, color: SHOP_COLORS[sh.kind], r: 4, kind: sh.kind, icon: sh.kind === 'home' ? 'home' as const : undefined, glyph: SHOP_SYMBOLS[sh.kind]?.glyph }));
    if (!onMissionMap) for (const a of city.atmsNear(px, pz, bigMap.range * 1.3)) dots.push({ x: a.x, z: a.z, color: ATM_SYMBOL.color, r: 4, kind: 'bank', glyph: ATM_SYMBOL.glyph });
    if (!onMissionMap) for (const l of SCRAP_LOTS) { const c = lotCenter(l); dots.push({ x: c.x, z: c.z, color: SCRAP_SYMBOL.color, r: 5, kind: 'scrap', glyph: SCRAP_SYMBOL.glyph }); }
    if (!onMissionMap) for (const d of decksNearPlayer(px, pz, bigMap.range * 1.3)) dots.push({ x: d.cx, z: d.cz, color: PARKHAUS_SYMBOL.color, r: 5, kind: 'parking', glyph: PARKHAUS_SYMBOL.glyph });
    for (const b of city.busStopsNear(px, pz, bigMap.range * 1.3)) dots.push({ x: b.x, z: b.z, color: BUS_COLOR, r: 2.6, kind: 'bus' });
    for (const d of tramDots(px, pz, bigMap.range * 1.3)) dots.push(d);
    for (const p of city.stationsNear(px, pz, bigMap.range * 1.3)) dots.push({ x: p.x, z: p.z, color: STATION_COLORS[p.kind ?? 'police'], r: p.big ? 8 : 5, ring: '#ffffff', kind: p.kind === 'police' || !p.kind ? 'police' : 'civic', glyph: STATION_SYMBOLS[p.kind ?? 'police'].glyph });
    for (const s of STATIONS) dots.push({ x: stationX(s), z: RAIL_Z, color: RAIL_SYMBOL.color, r: 5, kind: 'rail', glyph: RAIL_SYMBOL.glyph });
    dots.push({ x: trains.x, z: RAIL_Z, color: '#ffffff', r: 3.5, kind: 'rail' });
    if (!onMissionMap) for (const r of ramps()) dots.push({ x: r.x, z: r.z, color: hasStunt(progress.stuntMask, r.id) ? '#8a8f96' : STUNT_SYMBOL.color, r: 5, kind: 'stunt', glyph: STUNT_SYMBOL.glyph });
    if (!onMissionMap) {
      for (const d of dots) { const sh = city.shopsNear(d.x, d.z, 1).find((q) => q.buys); if (sh) d.ring = '#ffffff'; } // Werkstatt mit Autoankauf
      const lots = new Set<string>();
      for (const k of city.parkingNear(px, pz, bigMap.range * 1.3)) { const lot = k.id.split(',').slice(0, 4).join(','); if (lots.has(lot)) continue; lots.add(lot); dots.push({ x: k.x, z: k.z, color: '#6fa8ff', r: 3, kind: 'parking' }); }
    }
    for (const o of owned) if (!o.v.wrecked) dots.push({ x: o.v.x, z: o.v.z, color: '#4cff8a', r: 4, kind: 'owned' });
    for (const f of fleet) { const p = f.plane ?? f.boat!; dots.push({ x: p.x, z: p.z, color: '#4cff8a', r: 4, kind: 'owned' }); }
    const bflash = Math.floor(performance.now() / 300) % 2 === 0;
    for (const c of police.cops) dots.push({ x: c.vehicle.x, z: c.vehicle.z, color: bflash ? '#ff3030' : '#3a7bff', r: 6, ring: '#ffffff' });
    for (const b of police.blocks) for (const c of b.cars) dots.push({ x: c.vehicle.x, z: c.vehicle.z, color: bflash ? '#3a7bff' : '#ff3030', r: 5, ring: '#ffd24a' });
    if (police.heli) dots.push({ x: police.heli.x, z: police.heli.z, color: '#ffffff', r: 7, ring: bflash ? '#ff3030' : '#3a7bff' });
    if (police.armyHeli) dots.push({ x: police.armyHeli.x, z: police.armyHeli.z, color: '#6b8e3a', r: 7, ring: '#ffffff' });
    for (const o of police.officers) if (o.state === 'run') dots.push({ x: o.x, z: o.z, color: '#3a7bff', r: 4, ring: '#ffffff' });
    bigMap.draw({ px, pz, heading: driving ? driving.heading : player.rotation.y, dots, targets: withWaypoint(), route: waypoint });
  }
}
// Umschalt+N: Spielstand sofort zurücksetzen, nur für Tests im Dev-Modus (im Spiel geht das über „Neues Spiel“ mit Rückfrage)
if (import.meta.env.DEV) input.onKeyDown((e) => {
  if (e.code === 'KeyN' && e.shiftKey) { clearSave(); removeEventListener('beforeunload', saveGame); location.reload(); }
});

if (import.meta.env.DEV) installDebugApi({
  progress,
  ramps,
  stunts,
  collectibles,
  duty,
  getDutySuspect: () => dutySuspect?.v ?? null,
  getDutyWreck: () => dutyWreck,
  pickups,
  onKill,
  ui: { start: () => { saveEnabled = true; markTutorialSeen(localStorage); setState('start'); }, state: () => state, setState, setTestMode: (v: boolean) => { testMode = v; }, menus, bigMap },
  loadout,
  aiming,
  shotHeard,
  grenades,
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
  fireWeapon,
  throwGrenade,
  traceBullet,
  owned,
  taxiJob,
  side,
  phone,
  phoneEnv,
  dispatch,
  ejectedDrivers,
  debris,
  soldCars,
  jailTest: { start: startJail, state: () => jailer.state },
  shop: { enter: enterShop, leave: leaveShop, state: () => ({ interior: !!interior, menu: shopMenu }) },
  story,
  storyVehicles,
  info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures }),
  particles,
  sfx,
  saveGame,
  radio,
  weather,
  missions,
  setTime: (t: number) => { timeOfDay = t; },
  busPassengers,
  trains,
  trainPassengers,
  tp: (x: number, z: number, heading = 0, y?: number, pit?: number) => { cancelCine(); if (pit !== undefined) pitch = pit; if (interior) leaveShop(); driving = null; riding = null; player.visible = true; player.rotation.y = heading; yaw = heading + Math.PI; player.position.set(x, y ?? groundHeight(x, z) + 0.1, z); vy = 0; city.update(x, z, 20); },
  /** Bildschirmfotos mit `?manual`: Spieler beiseite, Kamera frei setzen (die Spielschleife bewegt sie dann nicht), Stadt um den Blickpunkt laden. */
  look: (cx: number, cy: number, cz: number, tx: number, ty: number, tz: number) => { player.position.set(cx + 40, groundHeight(cx + 40, cz + 40) + 0.1, cz + 40); player.visible = false; city.update(tx, tz, 20); camera.position.set(cx, cy, cz); camera.lookAt(tx, ty, tz); camera.updateMatrixWorld(); bannerEl.style.display = 'none'; },
  stats,
  wanted,
  police,
  rescue,
  medics,
  get player() { return player; },
  /** Figur des Spielers (Posen wie handsUp); Getter, weil setOutfit sie ersetzt. */
  get playerHuman() { return playerHuman; },
  trams,
  vehicles,
  traffic,
  wildlife,
  countryTraffic,
  parkedCars,
  pedestrians,
  city,
  scene,
  renderer,
  camera,
  airTraffic,
  bridgeWalkers,
  aircraft,
  getFlying: () => flying,
  step: update,
  getDriving: () => driving,
  heist: () => ({ van: vans.heist?.phase ?? null, shop: shopHoldup.phase, bags: vans.bagCount, robbed: vans.van ? vans.robbed.has(vans.van) : null }),
  robbedVans: vans.robbed,
  BANKVAN_SPEC,
  JEWELVAN_SPEC,
  repairCrew,
  aftermath,
});

// Leistungsanzeige (F3): FPS, Drawcalls, Dreiecke
const perfEl = document.getElementById('perf')!;
let perfOn = false, frames = 0, perfT = 0;
input.onKeyDown((e) => {
  if (import.meta.env.DEV && e.code === 'F4') { e.preventDefault(); hitDebug.visible = !hitDebug.visible; banner(hitDebug.visible ? 'TREFFERKÖRPER AN' : 'TREFFERKÖRPER AUS'); }
  if (e.code === 'F3') { e.preventDefault(); perfOn = !perfOn; perfEl.style.display = perfOn ? 'block' : 'none'; }
});

// Start: Welt kurz vorwärmen (Hintergrund hinter dem Menü), dann Startmenü oder (nach "Neues Spiel") direkt los
for (let i = 0; i < 3; i++) update(0.016);
if (sessionStorage.getItem(SKIP_MENU_KEY)) { sessionStorage.removeItem(SKIP_MENU_KEY); beginPlay(); }
else { document.body.classList.add('in-menu'); minimap.visible = false; menus.showStart(!!loadSave()); }

renderer.setAnimationLoop(() => {
  const nowMs = performance.now(); const dt = (nowMs - lastFrameMs) / 1000; lastFrameMs = nowMs;
  gamepad?.poll();
  const look = gamepad?.analog;
  padLookT = Math.max(0, padLookT - dt);
  if (look && state === 'playing' && (look.lookX || look.lookY)) { // rechter Stick dreht die Kamera
    yaw -= look.lookX * 2.8 * Math.min(dt, 0.05); pitch = THREE.MathUtils.clamp(pitch + look.lookY * 1.8 * Math.min(dt, 0.05), -0.2, 1.3); padLookT = 1.2;
  }
  if (state === 'playing') { const fast = riding && keys.has('KeyY') && (isTrainCar(riding) ? !trains.manual && (trains.nextStop.dist > 150 || trains.atStation !== null) : isTramCar(riding) ? trams.nextStop(riding).dist > 60 || trams.atStop(riding) : !((nextBusStop(riding)?.d ?? 999) < 45)) ? FAST_RIDE : 1; // Zeitraffer endet vor der Haltestelle
       if (!manualTime) { const st = frameSteps(dt); for (let k = 0; k < fast; k++) for (let j = 0; j < st.n; j++) update(st.h); } } else frozenFrame(dt); // Y im Bus: Zeitraffer
  if (!noRender) { city.cull(camera); renderer.render(scene, camera); }
  frames++;
  perfT += dt;
  if (perfT >= 0.5) {
    if (perfOn) {
      const i = renderer.info.render;
      perfEl.textContent = `${Math.round(frames / perfT)} FPS · ${i.calls} Calls · ${(i.triangles / 1000).toFixed(0)}k Dreiecke`;
    }
    frames = 0; perfT = 0;
  }
});
