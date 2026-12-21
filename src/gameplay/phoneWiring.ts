/** Aktionen des Handys (Notruf, Taxi, Wagen holen, Bank, Navi, Aufträge) gegen den Spielzustand (aus main.ts ausgelagert). */
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { groundHeight } from '../world/city';
import { freeParkingSpot } from '../world/parking';
import { travelSpots } from '../world/travelSpots';
import { BASE_GATES } from '../world/military';
import { AIRPORT_DOOR } from '../world/airport';
import { FIELD_DOOR } from '../world/airfield';
import { DISPATCH_INFO, dispatchableAt, type DispatchKind, type DispatchService } from '../traffic/dispatch';
import type { PlayerStats } from './health';
import type { Wanted } from './wanted';
import type { MissionManager } from './missions';
import type { ProgressData } from './progress';
import { PROPERTIES, type HomeState } from './home';
import { taxiFare, FETCH_FEE, type createJobBoard, type JobContact, type PhoneEnv, type NavTarget } from './phone';
import { money } from '../ui/html';

type Spot = { x: number; z: number };

export interface PhoneDeps {
  stats: PlayerStats;
  wanted: Wanted;
  dispatch: Pick<DispatchService, 'calls' | 'active' | 'busy' | 'call' | 'release' | 'update'>;
  vehicles: Vehicle[];
  owned: { v: Vehicle }[];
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
  questBusy: () => boolean;
  waypoint: () => Spot | null;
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
  shot?: () => string;
  cycleFilter?: () => string;
  filterName?: () => string;
  achievements?: () => { label: string; hint: string }[];
}

export function createPhoneEnv(d: PhoneDeps): PhoneEnv {
  const { stats, wanted, dispatch, vehicles, city } = d;
  const near = (list: Spot[]) => { const p = d.pos(); return list.slice().sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; };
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
      return kind === 'ambulance' ? `Rettungswagen unterwegs. Bleib auf der Straße (${'$'}${info.fee} bei Behandlung).` : `${info.name} ist unterwegs.`;
    },
    taxiToWaypoint: () => {
      const bl = d.blocked(); if (bl) return bl;
      if (d.indoors()) return 'Geh erst nach draußen.';
      if (d.driving() || d.riding()) return 'Steig erst aus.';
      if (wanted.stars > 0) return 'Der Fahrer nimmt dich nicht mit: Du wirst gesucht.';
      const w = d.waypoint();
      if (!w) return 'Setze erst eine Markierung (Karte M oder Navi).';
      const p = d.pos(), dist = Math.hypot(w.x - p.x, w.z - p.z), fare = d.freeTaxi?.() ? 0 : taxiFare(dist);
      if (dist < 80) return 'Das Ziel ist zu nah, geh zu Fuß.';
      if (stats.money < fare) return `Zu teuer: ${money(fare)} nötig.`;
      d.taxiRide(w.x, w.z, fare);
      return `Taxi unterwegs: ${money(fare)}`;
    },
    fetchCar: () => {
      const bl = d.blocked(); if (bl) return bl;
      const last = d.lastDriven(), o = last ? d.owned.find((e) => e.v === last) : undefined;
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
      for (const [kind, label] of [['hospital', 'Krankenhaus'], ['police', 'Polizeiwache'], ['fire', 'Feuerwache'], ['fbi', 'FBI-Hauptquartier']] as const) add(label, near(city.stationsNear(p.x, p.z, 1500).filter((st) => (st.kind ?? 'police') === kind)));
      out.sort((a, b) => a.dist - b.dist);
      // feste Ziele außerhalb der Stadt immer am Ende: Militärbasis (vor dem Westtor) und Flughafen (vor dem Terminal)
      add('Militärbasis (Tor)', BASE_GATES[0]);
      add('Flughafen (Terminal)', AIRPORT_DOOR);
      add('Stadtflughafen (Terminal)', FIELD_DOOR);
      return out;
    },
    setWaypoint: (x, z, label) => { d.setWaypoint({ x, z }); return `Navi: ${label}. Markierung gesetzt.`; },
    clearWaypoint: () => { d.setWaypoint(null); return 'Markierung gelöscht.'; },
    requestJob: (name) => {
      const bl = d.blocked(); if (bl) return bl;
      const r = d.jobBoard.request(name, d.progress.playSeconds, d.questBusy() || d.missions.phase === 'active');
      if (!r.ok || !r.contact) return r.msg;
      const p = d.pos();
      d.missions.forceOffer(p.x, p.z);
      d.setSmsJob(r.contact);
      d.setWaypoint({ x: d.missions.offer.x, z: d.missions.offer.z });
      return r.msg;
    },
    photo: () => d.blocked() ?? (d.indoors() ? 'Drinnen gibt es keine Tiere.' : d.photo()),
    photoHint: d.photoHint,
    fish: d.fish && (() => d.blocked() ?? (d.driving() ? 'Zum Angeln musst du zu Fuß sein.' : d.indoors() ? 'Drinnen gibt es kein Wasser.' : d.fish!())),
    fishHint: d.fishHint,
    goals: d.goals,
    shot: d.shot,
    cycleFilter: d.cycleFilter,
    filterName: d.filterName,
    achievements: d.achievements,
  };
}
