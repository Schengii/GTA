/** Mitfahrt in Zug, Straßenbahn und Linienbus: Anzeige des nächsten Halts, Schnellreise, Zugführer, Aussteigen (aus main.ts ausgelagert). */
import type * as THREE from 'three';
import type { Vehicle } from '../vehicles/vehicle';
import type { ChunkManager } from '../world/chunkManager';
import { groundHeight } from '../world/city';
import { RAIL_H, STATIONS, platformZ, serviceDest, stationX } from '../world/rail';
import { stopName } from '../world/names';
import type { TrainCar, TrainSystem } from '../trains/train';
import type { TramCar, TramSys, TramSystem } from '../trains/tram';
import type { RingCar, RingLike } from '../trains/ringTrain';
import type { PlayerStats } from './health';

export interface RidingEnv {
  /** Züge je Gleis (Index = `TrainCar.track`) */
  trains: readonly TrainSystem[];
  /** Straßenbahn (nachgeladen; `tram()` läuft nur beim Mitfahren, dann ist sie da). */
  readonly trams: TramSystem;
  city: ChunkManager;
  stats: PlayerStats;
  player: () => THREE.Object3D;
  keys: Set<string>;
  pressed: Set<string>;
  banner: (text: string) => void;
  hint: (text: string) => void;
  /** Linienbus mit festem Fahrplan (Bonn): Linie und nächster Halt. */
  buslinie?: (v: Vehicle) => { label: string; name: string; d: number; steht: boolean; letzter: boolean; ende: boolean } | null;
  /** Mitfahrt beenden (Spieler sichtbar, `riding` leer). */
  stop: () => void;
}

export function createRiding(env: RidingEnv) {
  const { pressed } = env;
  let lastStopAnnounced = '';
  let lastNextAnnounced = '';
  /** Fensterblick (V): Kamera sitzt im Wagen. */
  let windowView = false;
  /** Hält das Fahrzeug gerade an einer Haltestelle? (für die Fahrkartenkontrolle) */
  let steht = true;
  const checkWindow = () => { if (pressed.has('KeyV')) windowView = !windowView; };
  /** Aussteigen an (x, z) mit Blickrichtung. */
  const getOut = (x: number, z: number, heading: number, y = groundHeight(x, z)) => {
    const p = env.player();
    p.position.set(x, y, z);
    p.rotation.y = heading;
    windowView = false;
    env.stop();
  };

  /** Nächste Haltestelle vor dem Bus (oder die, an der er gerade hält) mit Entfernung. */
  function nextBusStop(bus: Vehicle) {
    const s = Math.sin(bus.heading), c = Math.cos(bus.heading);
    let best: { x: number; z: number; d: number } | null = null;
    for (const b of env.city.busStopsNear(bus.x, bus.z, 500)) {
      const dx = b.x - bus.x, dz = b.z - bus.z, ahead = dx * s + dz * c;
      if (ahead < -6) continue;
      const d = Math.hypot(dx, dz);
      if (!best || d < best.d) best = { x: b.x, z: b.z, d };
    }
    return best;
  }

  /** Mitfahrt im Zug: Anzeige des nächsten Halts, Aussteigen nur am Bahnsteig. */
  function train(car: TrainCar) {
    checkWindow();
    env.player().position.set(car.x, RAIL_H, car.z);
    const trains = env.trains[car.track];
    const at = trains.atStation, nx = trains.nextStop; steht = !!at;
    // Schnellreise (1-3): sofort zum Bahnsteig eines Bahnhofs
    for (let n = 0; n < STATIONS.length; n++) {
      if (!pressed.has(`Digit${n + 1}`)) continue;
      if (!trains.service.stops.includes(n)) { env.banner(`${STATIONS[n].name.toUpperCase()}: KEIN HALT DER ${trains.service.code} – UMSTEIGEN AM HAUPTBAHNHOF`); break; }
      if (at === STATIONS[n]) { env.banner(`DU BIST SCHON AM ${STATIONS[n].name.toUpperCase()} – B: AUSSTEIGEN`); break; }
      if (env.stats.money < 10) { env.banner('SCHNELLREISE 10 € – ZU WENIG GELD'); break; }
      env.stats.earn(-10);
      trains.manual = false;
      getOut(stationX(STATIONS[n]) + 6, platformZ(n), Math.PI);
      env.banner(`SCHNELLREISE: ${STATIONS[n].name.toUpperCase()}  -10 €`);
      return;
    }
    if (pressed.has('KeyF')) { // Zugführer-Modus: nur am Bahnsteig übernehmen, nur im Stand abgeben
      if (!trains.manual && at) { trains.manual = true; trains.dwell = 0; env.banner('ZUGFÜHRER: W Gas · S Bremse · E Richtung'); }
      else if (trains.manual && trains.speed < 0.5) { trains.releaseManual(); env.banner('FAHRPLAN WIEDER AUTOMATISCH'); }
    }
    if (trains.manual) {
      trains.input = (env.keys.has('KeyW') ? 1 : 0) - (env.keys.has('KeyS') ? 1 : 0);
      if (pressed.has('KeyE')) trains.reverse();
    }
    env.hint((trains.manual ? `Zugführer · ${Math.round(trains.speed * 3.6)} km/h · nächster Halt ${nx.name} in ${Math.round(nx.dist)} m · W Gas · S Bremse · E Richtung · F abgeben` : (at ? `B: aussteigen (${at.name}) · F: Zugführer` : `${trains.service.code} → ${serviceDest(trains.service, trains.dir)} – nächster Halt ${nx.name} in ${Math.round(nx.dist)} m`) + ` · Y: Zeitraffer · V: Fensterblick · ${trains.service.stops.map((q) => q + 1).join('/')}: Schnellreise (10 €)`));
    if (pressed.has('KeyB') && at && !trains.manual) getOut(car.x, platformZ(STATIONS.indexOf(at)), Math.PI);
  }

  /** Mitfahrt in der Straßenbahn: Anzeige der nächsten Haltestelle, Aussteigen am Halt auf den Gehweg (Türseite). */
  function tram(car: TramCar) {
    checkWindow();
    env.player().position.set(car.x, car.tram.sys ? car.group.position.y : 0.3, car.z);
    const trams: TramSys = car.tram.sys ?? env.trams, at = trams.atStop(car), nx = trams.nextStop(car), name = nx.name ?? stopName(nx.x, nx.z), ende = !!trams.letzter?.(car); steht = !!at;
    if (at) {
      const key = `tram ${Math.round(nx.x)},${Math.round(nx.z)}`;
      if (key !== lastStopAnnounced) { lastStopAnnounced = key; env.banner('HALTESTELLE ' + name.toUpperCase()); }
    }
    env.hint((at ? `${ende ? 'Endstation – ' : ''}B: aussteigen (${name})` : `${car.tram.label ?? 'In der Straßenbahn'} – ${ende ? 'letzter' : 'nächster'} Halt ${name} in ${Math.round(nx.dist)} m`) + ' · Y: Zeitraffer (halten) · V: Fensterblick');
    if (at && (pressed.has('KeyB') || (ende && car.tram.dwell < 3))) { // an der Endstation müssen alle aussteigen
      const sp = trams.stopSpot(car.tram, car), along = 1.2;
      getOut(sp.x + Math.sin(sp.heading) * along, sp.z + Math.cos(sp.heading) * along, sp.heading, sp.y);
    }
  }

  /** Mitfahrt im Linienbus: Aussteigen, sobald er hält. */
  function bus(b: Vehicle) {
    checkWindow();
    env.player().position.set(b.x, b.group.position.y, b.z);
    const aussteigen = () => { const s = Math.sin(b.heading), c = Math.cos(b.heading); getOut(b.x - c * (b.spec.width / 2 + 1.5), b.z + s * (b.spec.width / 2 + 1.5), b.heading); }, linie = env.buslinie?.(b); // Türen rechts
    if (linie) {
      steht = linie.steht;
      if (linie.name !== lastNextAnnounced && !linie.steht && linie.d < 180) { lastNextAnnounced = linie.name; env.banner(`${linie.letzter ? 'ENDSTATION' : 'NÄCHSTE HALTESTELLE'} ${linie.name.toUpperCase()}`); }
      env.hint(`${linie.steht ? `${linie.letzter ? 'Endstation – ' : ''}B: aussteigen (${linie.name})` : `${linie.label} – ${linie.letzter ? 'letzter' : 'nächster'} Halt ${linie.name} in ${Math.round(linie.d)} m${b.speed < 3 ? ' · B: aussteigen' : ''}`} · Y: Zeitraffer (halten) · V: Fensterblick`);
      if ((pressed.has('KeyB') || linie.ende) && b.speed < 3) aussteigen(); return; // an der Endstation müssen alle aussteigen
    }
    const stop = nextBusStop(b); steht = !!stop && stop.d < 9 && b.speed < 1.5;
    const stopTxt = stop ? ` · Haltestelle ${stopName(stop.x, stop.z)} in ${Math.round(stop.d)} m` : '';
    if (stop && stop.d >= 9 && stop.d < 150) { // Ansage vor der Haltestelle
      const key = `${Math.round(stop.x)},${Math.round(stop.z)}`;
      if (key !== lastNextAnnounced) { lastNextAnnounced = key; env.banner('NÄCHSTE HALTESTELLE ' + stopName(stop.x, stop.z).toUpperCase()); }
    }
    if (stop && stop.d < 9 && b.speed < 1.5) {
      const key = `${Math.round(stop.x)},${Math.round(stop.z)}`;
      if (key !== lastStopAnnounced) { lastStopAnnounced = key; env.banner('HALTESTELLE ' + stopName(stop.x, stop.z).toUpperCase()); }
    }
    env.hint((b.speed < 3 ? 'B: aussteigen' : 'Im Bus – aussteigen, sobald er hält') + ' · Y: Zeitraffer (halten) · V: Fensterblick' + stopTxt);
    if (pressed.has('KeyB') && b.speed < 3) {
      aussteigen();
    }
  }

  /** Am Aufgang einer Ring- oder Regionalbahn-Haltestelle: Hinweis und, wenn der Zug dort steht, der Wagen zum Einsteigen. */
  function ringPrompt(trains: readonly RingLike[], px: number, pz: number): { hint: string; car: RingCar | null } | null {
    // Am Hauptbahnhof teilen sich mehrere Linien den Aufgang: steht eine da, steigt man in sie ein, sonst zählt die früheste
    let best: { rt: RingLike; i: number; here: RingLike | null; eta: number } | null = null;
    for (const rt of trains) {
      const i = rt.stations.findIndex((s) => Math.hypot(s.ex - px, s.ez - pz) < 5);
      if (i < 0) continue;
      const here = rt.waitingAt(i), eta = here ? -1 : rt.eta(i);
      if (!best || eta < best.eta) best = { rt, i, here, eta };
    }
    if (!best) return null;
    const { rt, i, here } = best, name = rt.stations[i].name;
    return here ? { hint: `B: mit ${rt.label} fahren · ${name}`, car: here.cars[1] }
      : { hint: `${name} (${rt.label}) – der Zug kommt in etwa ${Math.max(5, Math.round(best.eta / 5) * 5)} s`, car: null };
  }

  /** Mitfahrt in der Ringbahn: Aussteigen an jeder Haltestelle, unten am Aufgang. */
  function ring(car: RingCar) {
    checkWindow();
    const rt = car.train;
    env.player().position.set(car.x, car.group.position.y, car.z);
    const at = rt.atStation, nx = rt.nextStop; steht = !!at;
    env.hint((at ? `B: aussteigen (${at.name})` : `In der ${rt.label} – nächster Halt ${nx.name} in ${Math.round(nx.dist)} m`) + ` · 1-${rt.stations.length}: Schnellreise (10 €) · Y: Zeitraffer (halten) · V: Fensterblick`);
    for (let n = 0; n < rt.stations.length; n++) { // Schnellreise: sofort zum Aufgang eines Halts dieser Linie
      if (!pressed.has(`Digit${n + 1}`)) continue;
      const st = rt.stations[n];
      if (at === st) { env.banner(`DU BIST SCHON AM ${st.name.toUpperCase()} – B: AUSSTEIGEN`); break; }
      if (env.stats.money < 10) { env.banner('SCHNELLREISE 10 € – ZU WENIG GELD'); break; }
      env.stats.earn(-10);
      const o = Math.atan2(-st.ex, -st.ez);
      getOut(st.ex + Math.sin(o) * 3, st.ez + Math.cos(o) * 3, o);
      env.banner(`SCHNELLREISE: ${st.name.toUpperCase()}  -10 €`);
      return;
    }
    if (pressed.has('KeyB') && at) {
      const out = Math.atan2(-at.ex, -at.ez); // Richtung Stadt
      getOut(at.ex + Math.sin(out) * 3, at.ez + Math.cos(out) * 3, out);
    }
  }

  return { train, tram, bus, nextBusStop, ring, ringPrompt, get steht() { return steht; }, get windowView() { return windowView; }, set windowView(v: boolean) { windowView = v; } };
}
