/** Aktionen des Handys (Notruf, Taxi, Wagen holen, Bank, Navi, Aufträge) gegen den Spielzustand (aus main.ts ausgelagert). */
import type { Vehicle } from '../vehicles/vehicle';
import { plateText } from '../vehicles/carDetail';
import type { ChunkManager } from '../world/chunkManager';
import { groundHeight } from '../world/city';
import { inBonn } from '../bonn/region';
import { KLINIKEN, naechsterOrt, WACHEN } from '../bonn/aufwachen';
import { bonnSpots } from '../bonn/sights';
import { freeParkingSpot } from '../world/parking';
import { allSpots, travelSpots } from '../world/travelSpots';
import { BASE_GATES } from '../world/military';
import { AIRPORT_DOOR } from '../world/airport';
import { FIELD_DOOR } from '../world/airfield';
import { DISPATCH_INFO, dispatchableAt, type DispatchKind, type DispatchService } from '../traffic/dispatch';
import type { PlayerStats } from './health';
import type { Wanted } from './wanted';
import type { MissionManager } from './missions';
import type { ProgressData } from './progress';
import { PROPERTIES, type HomeState } from './home';
import { taxiFare, FETCH_FEE, type createJobBoard, type JobContact, type PhoneCar, type PhoneEnv, type NavTarget } from './phone';
import type { Radio } from '../audio/radio';
import { money } from '../ui/html';

type Spot = { x: number; z: number };
/** Name in `SIGHTS` (`bonn/sights.ts`). */
const BONN_HBF = 'Bonn Hauptbahnhof';

export interface PhoneDeps {
  stats: PlayerStats;
  wanted: Wanted;
  dispatch: Pick<DispatchService, 'calls' | 'active' | 'busy' | 'call' | 'release' | 'update'>;
  vehicles: Vehicle[];
  owned: { v: Vehicle }[];
  /** Punkte in Flensburg und Verbote (Bonn) */
  licence?: () => string | null;
  city: ChunkManager;
  missions: MissionManager;
  progress: ProgressData;
  jobBoard: ReturnType<typeof createJobBoard>;
  playerStart: Spot;
  home: () => HomeState;
  /** Standort des Spielers (im Auto: das Auto). */
  pos: () => Spot;
  /** Grund, warum das Handy gerade nicht geht (Gefängnis, Zwischensequenz), sonst null. */
  blocked: () => string | null;
  indoors: () => boolean;
  driving: () => Vehicle | null;
  riding: () => boolean;
  lastDriven: () => Vehicle | null;
  /** Sucht die Polizei nach diesem Wagen (gameplay/plateWatch.ts)? */
  hotCar?: (v: Vehicle) => boolean;
  questBusy: () => boolean;
  waypoint: () => Spot | null;
  /** Einsatzfunk in Bonn */
  funk?: PhoneEnv['funk'];
  setWaypoint: (w: Spot | null) => void;
  /** Taxi: Handy schließen, abblenden, bezahlen und ans Ziel setzen. */
  taxiRide: (x: number, z: number, fare: number) => void;
  /** Taxi-Zentrale gehört dem Spieler: Schnellreise gratis (gameplay/business.ts). */
  freeTaxi?: () => boolean;
  setSmsJob: (c: JobContact) => void;
  photo: () => string;
  photoHint: () => string;
  fish?: () => string;
  fishHint?: () => string;
  goals?: () => { label: string; hint: string }[];
  /** Handykamera (ui/phoneCamera.ts). */
  camera?: { shoot: () => void; cycle: () => string; name: () => string; shots: string[] };
  weather?: { rain: number; fog: number; dust: number; timer: number };
  timeOfDay?: () => number; winter?: () => boolean;
  radio?: Pick<Radio, 'index' | 'next' | 'stationName'>;
  statRows?: () => [string, string][];
  prefs?: PhoneEnv['prefs'];
  achievements?: () => { label: string; hint: string }[];
}

export function createPhoneEnv(d: PhoneDeps): PhoneEnv {
  const { stats, wanted, dispatch, vehicles, city } = d;
  const near = (list: Spot[]) => { const p = d.pos(); return list.slice().sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; };
  let label = '', labelAt: Spot | null = null, music = false;
  const distTo = (t: Spot) => { const p = d.pos(); return Math.hypot(t.x - p.x, t.z - p.z); };
  const taxiPrice = (x: number, z: number) => (d.freeTaxi?.() ? 0 : taxiFare(distTo({ x, z })));
  /** Taxi nach (x, z) mit allen Prüfungen. */
  const taxiTo = (x: number, z: number) => {
    const bl = d.blocked(); if (bl) return bl;
    if (d.indoors()) return 'Geh erst nach draußen.';
    if (d.driving() || d.riding()) return 'Steig erst aus.';
    if (wanted.stars > 0) return 'Der Fahrer nimmt dich nicht mit: Du wirst gesucht.';
    const fare = taxiPrice(x, z);
    if (distTo({ x, z }) < 80) return 'Das Ziel ist zu nah, geh zu Fuß.';
    if (stats.money < fare) return `Zu teuer: ${money(fare)} nötig.`;
    d.taxiRide(x, z, fare);
    return `Taxi unterwegs: ${money(fare)}`;
  };
  const carState = (v: Vehicle): PhoneCar['state'] => (v.wrecked ? 'wrack' : v === d.driving() ? 'besetzt' : vehicles.includes(v) ? 'da' : 'garage');
  return {
    money: () => stats.money, bank: () => stats.bank, stars: () => wanted.stars,
    emergency: (kind: DispatchKind) => {
      const bl = d.blocked(); if (bl) return bl;
      const p = d.pos(), info = DISPATCH_INFO[kind];
      if (d.indoors()) return 'Drinnen kommt kein Einsatzwagen. Geh nach draußen.';
      if (!dispatchableAt(p.x, p.z)) return 'Mitten im Wasser findet dich kein Einsatzwagen.';
      if (kind === 'police' && wanted.stars > 0) { wanted.crime(2); wanted.atLeast(8); return 'Das war keine gute Idee: Der Anruf wurde zurückverfolgt!'; }
      if (dispatch.busy(kind)) return `${info.name} ist schon unterwegs.`;
      if (kind === 'ambulance' && stats.health >= stats.maxHealth) return 'Dir fehlt nichts.';
      if (kind === 'ambulance' && stats.money < info.fee) return `Zu teuer: ${money(info.fee)} nötig.`;
      if (kind === 'fire' && !vehicles.some((v) => v.wrecked && v.burn > 0 && Math.hypot(v.x - p.x, v.z - p.z) < 90)) return 'Hier brennt nichts.';
      if (!dispatch.call(kind, p.x, p.z)) return 'Kein Fahrzeug verfügbar. Versuch es auf einer Straße in der Stadt.';
      return kind === 'ambulance' ? `Rettungswagen unterwegs. Bleib auf der Straße (${money(info.fee)} bei Behandlung).` : `${info.name} ist unterwegs.`;
    },
    taxiToWaypoint: () => {
      const bl = d.blocked(); if (bl) return bl;
      if (d.indoors()) return 'Geh erst nach draußen.';
      if (d.driving() || d.riding()) return 'Steig erst aus.';
      if (wanted.stars > 0) return 'Der Fahrer nimmt dich nicht mit: Du wirst gesucht.';
      const w = d.waypoint();
      return w ? taxiTo(w.x, w.z) : 'Setze erst eine Markierung (Karte M oder Navi).';
    },
    taxiTo, taxiPrice,
    licence: () => d.licence?.() ?? null,
    cars: () => d.owned.map(({ v }) => ({ name: v.spec.name, hp: v.wrecked ? 0 : Math.max(0, Math.min(1, v.hp / 100)), dist: distTo(v), state: carState(v), plate: plateText(v.tag, v.spec.style).trim(), hot: !!d.hotCar?.(v) })),
    locateCar: (i) => {
      const v = d.owned[i]?.v, st = v && carState(v);
      if (!v || st === 'wrack') return 'Der Wagen ist nicht mehr zu finden.';
      if (st !== 'da') return st === 'garage' ? 'Der Wagen steht in der Garage.' : 'Du sitzt gerade drin.';
      label = v.spec.name; d.setWaypoint(labelAt = { x: v.x, z: v.z });
      return `Dein ${v.spec.name} ist auf der Karte markiert.`;
    },
    fetchCar: (i) => {
      const bl = d.blocked(); if (bl) return bl;
      const last = d.lastDriven(), o = i !== undefined ? d.owned[i] : last ? d.owned.find((e) => e.v === last) : undefined;
      if (!o) return 'Du brauchst einen eigenen Wagen (zuletzt gefahren).';
      if (d.driving()) return 'Du sitzt schon im Auto.';
      if (o.v.wrecked) return 'Totalschaden. Der Wagen kommt nicht mehr.';
      if (!vehicles.includes(o.v)) return 'Der Wagen steht in der Garage.';
      if (stats.money < FETCH_FEE) return `Zu teuer: ${money(FETCH_FEE)} nötig.`;
      const p = d.pos();
      const spot = freeParkingSpot(p.x, p.z, (x, z) => !vehicles.some((w) => w !== o.v && Math.hypot(w.x - x, w.z - z) < 5.5), (x, z, r) => city.pushOutCircle(x, z, r) !== null);
      if (!spot) return 'Kein Parkplatz in der Nähe.';
      stats.earn(-FETCH_FEE);
      o.v.x = spot.x; o.v.z = spot.z; o.v.heading = spot.heading; o.v.vx = 0; o.v.vz = 0;
      o.v.group.position.y = groundHeight(spot.x, spot.z); o.v.sync();
      return `Dein ${o.v.spec.name} steht am Bordstein. -${money(FETCH_FEE)}`;
    },
    deposit: (amount) => {
      const n = amount === 'all' ? Math.floor(stats.money) : amount;
      if (n <= 0 || stats.money < n) return 'Nicht genug Bargeld.';
      stats.money -= n; stats.bank += n; return `${money(n)} eingezahlt. Konto: ${money(stats.bank)}`;
    },
    withdraw: (amount) => {
      const n = amount === 'all' ? Math.floor(stats.bank) : amount;
      if (n <= 0 || stats.bank < n) return 'Nicht genug auf dem Konto.';
      stats.bank -= n; stats.money += n; return `${money(n)} abgehoben. Bargeld: ${money(Math.floor(stats.money))}`;
    },
    navTargets: () => {
      const p = d.pos(), out: NavTarget[] = [], home = d.home();
      const add = (label: string, t: Spot | undefined | null) => { if (t) out.push({ label, x: t.x, z: t.z, dist: Math.hypot(t.x - p.x, t.z - p.z) }); };
      for (const t of travelSpots(home.properties, d.playerStart.x, d.playerStart.z)) if (home.properties.some((id) => PROPERTIES[id].name === t.name)) add(t.name, t);
      add('Tankstelle', city.pumpNear(p.x, p.z, 1500));
      if (inBonn(p.x, p.z)) { // Hauptstadt: eigene Wachen und Kliniken, Hauptbahnhof und die nächsten Sehenswürdigkeiten; die Ziele der alten Stadt stehen unter „Alle Orte“
        add('Krankenhaus', naechsterOrt(KLINIKEN, p.x, p.z)); add('Polizeiwache', naechsterOrt(WACHEN, p.x, p.z));
        const [hbf, andere] = [bonnSpots().filter((s) => s.name === BONN_HBF), bonnSpots().filter((s) => s.name !== BONN_HBF && distTo(s) > 30)];
        for (const s of [...hbf, ...andere.sort((a, b) => distTo(a) - distTo(b)).slice(0, 2)]) add(s.name, s);
        return out.sort((a, b) => a.dist - b.dist);
      }
      for (const [kind, label] of [['hospital', 'Krankenhaus'], ['police', 'Polizeiwache'], ['fire', 'Feuerwache'], ['fbi', 'FBI-Hauptquartier']] as const) add(label, near(city.stationsNear(p.x, p.z, 1500).filter((st) => (st.kind ?? 'police') === kind)));
      out.sort((a, b) => a.dist - b.dist);
      // feste Ziele außerhalb der Stadt immer am Ende: Militärbasis (vor dem Westtor) und Flughafen (vor dem Terminal)
      add('Militärbasis (Tor)', BASE_GATES[0]);
      add('Flughafen (Terminal)', AIRPORT_DOOR);
      add('Stadtflughafen (Terminal)', FIELD_DOOR);
      return out;
    },
    places: () => { const p = d.pos(), vorn = Number(inBonn(p.x, p.z)), alle = allSpots(d.home().properties, d.playerStart.x, d.playerStart.z), bonn = (t: Spot) => Number(inBonn(t.x, t.z)) === vorn; return [...alle.filter(bonn), ...alle.filter((t) => !bonn(t))].map((t) => ({ group: t.group, label: t.name, x: t.x, z: t.z, dist: distTo(t) })); },
    funk: d.funk,
    waypoint: () => { const w = d.waypoint(); return w && { label: w === labelAt ? label : 'Markierung', x: w.x, z: w.z, dist: distTo(w) }; },
    setWaypoint: (x, z, name) => { label = name; d.setWaypoint(labelAt = { x, z }); return `Navi: ${name}. Markierung gesetzt.`; },
    clearWaypoint: () => { d.setWaypoint(null); return 'Markierung gelöscht.'; },
    requestJob: (name) => {
      const bl = d.blocked(); if (bl) return bl;
      const r = d.jobBoard.request(name, d.progress.playSeconds, d.questBusy() || d.missions.phase === 'active');
      if (!r.ok || !r.contact) return r.msg;
      const p = d.pos();
      d.missions.forceOffer(p.x, p.z);
      d.setSmsJob(r.contact);
      label = `Auftrag von ${name}`; d.setWaypoint(labelAt = { x: d.missions.offer.x, z: d.missions.offer.z });
      return r.msg;
    },
    jobWait: (name) => d.jobBoard.wait(name, d.progress.playSeconds),
    photo: () => d.blocked() ?? (d.indoors() ? 'Drinnen gibt es keine Tiere.' : d.photo()),
    photoHint: d.photoHint,
    fish: d.fish && (() => d.blocked() ?? (d.driving() ? 'Zum Angeln musst du zu Fuß sein.' : d.indoors() ? 'Drinnen gibt es kein Wasser.' : d.fish!())),
    fishHint: d.fishHint,
    goals: d.goals,
    ...(d.camera && { shot: () => { d.camera!.shoot(); return 'Foto wird gespeichert (Download).'; }, cycleFilter: d.camera.cycle, filterName: d.camera.name, shots: () => d.camera!.shots }),
    ...(d.weather && d.timeOfDay && { weather: () => ({ rain: d.weather!.rain, fog: d.weather!.fog, dust: inBonn(d.pos().x, d.pos().z) ? 0 : d.weather!.dust, next: Math.max(0, d.weather!.timer), day: d.timeOfDay!(), winter: d.winter?.() ?? false }) }),
    ...(d.radio && { music: {
      name: () => d.radio!.stationName, on: () => d.radio!.index > 0 && (music || !!d.driving()),
      toggle: () => { const r = d.radio!, on = r.index > 0 && (music || !!d.driving()); music = !on; if (on) while (r.index) r.next(); else if (!r.index) r.next(); },
      next: () => { const r = d.radio!; music = true; r.next(); if (!r.index) r.next(); }, // „aus“ überspringen
    } }),
    stats: d.statRows,
    prefs: d.prefs,
    achievements: d.achievements,
  };
}
