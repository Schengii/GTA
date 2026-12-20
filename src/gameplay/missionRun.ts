/** Aufträge, Rennen und Taxi je Frame (aus `main.ts` ausgelagert). */
import type * as THREE from 'three';
import type { MissionManager } from './missions';
import type { TaxiJob } from './taxi';
import type { TaxiPassenger } from './taxiPassenger';
import type { JobContact } from './phone';
import type { PlayerStats } from './health';
import type { Wanted } from './wanted';
import type { ProgressData } from './progress';
import type { Human } from '../npc/human';
import type { Rival } from './race';
import type { Vehicle } from '../vehicles/vehicle';
import type { MapDot } from '../ui/minimap';
import { money } from '../ui/html';
import { showOfferLine } from '../ui/hudGoals';
import { xpForReward } from './level';
import { TAXI_BONUS } from './bizPerks';

/** Straßenrennen (Hülle aus `main.ts`, nachgeladen). */
export interface RaceView {
  readonly active: boolean;
  readonly countdown: number;
  readonly rivals: readonly Rival[];
  start(offer: unknown, steps: unknown, city: unknown, offroad?: boolean): void;
  update(dt: number, city: unknown, p: { x: number; z: number }): Rival[];
  finish(): number;
  end(): void;
  place(cp: number, dist: number): number;
  reward(r: number, place: number): number;
}

export interface MissionRunEnv {
  missions: MissionManager;
  race: RaceView;
  city: unknown;
  taxiJob: TaxiJob;
  taxiPassenger: Pick<TaxiPassenger, 'startExit' | 'startBoard' | 'update'>;
  passenger: Pick<Human, 'group' | 'animate'>;
  marker: THREE.Mesh & { material: THREE.MeshBasicMaterial };
  taxiMarker: THREE.Object3D;
  mapTargets: MapDot[];
  wanted: Pick<Wanted, 'atLeast'>;
  police: { report(x: number, z: number): void };
  stats: Pick<PlayerStats, 'money' | 'earn'>;
  progress: Pick<ProgressData, 'racesWon'>;
  missionEl: { textContent: string | null };
  storyEl: { textContent: string | null };
  groundHeight(x: number, z: number, hint?: number): number;
  driving(): Vehicle | null;
  interior(): boolean;
  questBusy(): boolean;
  smsJob(): JobContact | null;
  setSmsJob(j: JobContact | null): void;
  taxiDuty(): boolean;
  setTaxiDuty(on: boolean): void;
  /** Inhaber der Taxi-Zentrale. */
  ownsOffice(): boolean;
  gainXp(n: number): void;
  banner(text: string): void;
}

export function createMissionRun(env: MissionRunEnv) {
  const { missions, race, city, taxiJob, taxiPassenger, passenger, marker, taxiMarker, mapTargets, wanted, police, stats, progress, missionEl, storyEl, groundHeight, banner } = env;
  function updateMissions(dt: number, px: number, pz: number) {
    const driving = env.driving(), questBusy = env.questBusy();
    const rewardBefore = missions.def?.reward ?? 0;
    const ev = missions.update(dt, px, pz, !!driving);
    if (ev === 'start' && missions.def?.race) race.start(missions.offer, missions.def.steps, city, missions.def.offroad);
    if (ev === 'start') { banner(missions.def!.title.toUpperCase()); const heat = env.smsJob()?.heat; if (heat) { wanted.atLeast(heat); police.report(px, pz); } }
    else if (ev === 'step') banner('WEITER!');
    else if (ev === 'fail') { // Zeit abgelaufen: Vertragsstrafe von 5 % der Prämie, höchstens das vorhandene Geld
      const fine = Math.min(Math.round(rewardBefore * 0.05), stats.money);
      if (fine > 0) stats.earn(-fine);
      banner(fine > 0 ? `ZEIT ABGELAUFEN  -${money(fine)}` : 'ZEIT ABGELAUFEN'); env.setSmsJob(null);
    }
    else if (ev === 'complete') {
      let r = Math.round(missions.def!.reward * (env.smsJob()?.bonus ?? 1));
      const place = race.active ? race.finish() : 0;
      if (place) r = race.reward(r, place);
      env.setSmsJob(null);
      stats.earn(r);
      env.gainXp(xpForReward(r));
      banner(place ? `${place}. PLATZ  +${money(r)}` : `MISSION ERFOLGREICH  +${money(r)}`);
      if (place) progress.racesWon += place === 1 ? 1 : 0;
    }
    if (race.active) {
      if (missions.phase !== 'active') race.end();
      else for (const r of race.update(dt, city, { x: px, z: pz })) if (r.place === 1) banner('EIN GEGNER IST IM ZIEL');
    }
    const t = questBusy && missions.phase === 'offer' ? null : missions.target; // während Story/Nebenauftrag kein Angebotsmarker
    marker.visible = !!t;
    if (t && missions.phase === 'active') for (const r of missions.remaining.slice(1)) mapTargets.push({ x: r.x, z: r.z, color: '#7fdcff', label: r.label, r: 3.4 });
    for (const rv of race.rivals) if (!rv.out && rv.place === null) mapTargets.push({ x: rv.v.x, z: rv.v.z, color: rv.v.paint === 0xe0261b ? '#ff4a3a' : '#4a7dff', label: 'Gegner', r: 3 });
    if (t) {
      marker.position.set(t.x, groundHeight(t.x, t.z, 50) + 0.2, t.z); // im Umland auf dem Gelände
      marker.scale.set(t.radius / 4, 1, t.radius / 4);
      const active = missions.phase === 'active';
      mapTargets.push({ x: t.x, z: t.z, color: active ? '#3fd0ff' : '#ffd21f', label: t.label });
      marker.material.color.setHex(active ? 0x3fd0ff : 0xffd21f);
      const d = Math.round(Math.hypot(t.x - px, t.z - pz));
      if (active && missions.def) {
        missionEl.textContent = `${missions.def.title}: ${t.label} · ${d} m · ${Math.ceil(missions.timeLeft)} s`;
        if (race.active) missionEl.textContent = race.countdown > 0 ? `${missions.def.title}: START IN ${Math.ceil(race.countdown)} …` : missionEl.textContent + ` · Platz ${race.place(missions.step, d)}/${race.rivals.length + 1}`;
        if (t.needVehicle && !driving) missionEl.textContent += ' · Du musst im Auto sitzen!';
      } else missionEl.textContent = showOfferLine(!!storyEl.textContent, d) ? `Gelber Marker: ${t.label} · ${d} m` : '';
    } else missionEl.textContent = '';
  }

  /** Taxi-Fahrten: laufen nur im Taxi, solange keine Story-, Neben- oder Zufallsmission aktiv ist. */
  function updateTaxi(dt: number, px: number, pz: number) {
    const driving = env.driving(), interior = env.interior(), questBusy = env.questBusy();
    const inTaxi = !!driving && driving.spec.name === 'Taxi' && !driving.wrecked;
    if (!inTaxi) env.setTaxiDuty(false);
    const free = inTaxi && env.taxiDuty() && !interior && !questBusy && missions.phase !== 'active';
    const ev = taxiJob.update(dt, { active: free, x: px, z: pz, speed: driving?.speed ?? 0, hp: driving?.hp ?? 100 });
    if (ev?.type === 'offer') banner('TAXI: NEUER FAHRGAST');
    else if (ev?.type === 'pickup') banner('FAHRGAST EINGESTIEGEN');
    else if (ev?.type === 'fail') banner('FAHRGAST VERLOREN');
    else if (ev?.type === 'done') {
      const pay = Math.round(ev.pay * (env.ownsOffice() ? TAXI_BONUS : 1)); // Inhaber der Taxi-Zentrale
      stats.earn(pay + ev.tip);
      banner(`FAHRT  +${money(pay)}${ev.tip ? `  +${money(ev.tip)} TIPP` : ''}`);
    }
    const t = taxiJob.target;
    taxiMarker.visible = !!t;
    if (ev?.type === 'done' && driving) taxiPassenger.startExit({ x: driving.x, z: driving.z, y: driving.group.position.y, heading: driving.heading });
    if (ev?.type === 'pickup') taxiPassenger.startBoard(taxiJob.pickup.x, taxiJob.pickup.z);
    taxiPassenger.update(dt, taxiJob.phase, driving ? { x: driving.x, z: driving.z, y: driving.group.position.y, heading: driving.heading } : null);
    if (!t) return;
    taxiMarker.position.set(t.x, 0.2, t.z);
    taxiMarker.scale.set(t.radius / 4, 1, t.radius / 4);
    if (taxiJob.phase === 'pickup') { passenger.group.position.set(t.x + 3, 0, t.z); passenger.animate(0, dt); }
    mapTargets.push({ x: t.x, z: t.z, color: '#ff9f1a', label: t.label });
    const d = Math.round(Math.hypot(t.x - px, t.z - pz));
    missionEl.textContent = `Taxi: ${t.label} · ${d} m${taxiJob.phase === 'ride' ? ` · ${Math.ceil(taxiJob.timeLeft)} s` : ''}`;
  }

  return { updateMissions, updateTaxi };
}
