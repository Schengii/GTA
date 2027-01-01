import * as THREE from 'three';
import type { Interior } from '../world/interiorLayout';
import type { Vehicle } from '../vehicles/vehicle';
import { createHuman, type Human } from '../npc/human';
import { money } from '../ui/html';
import { SHOPS, type ShopKind } from './shops';
import { BACKUP, BED, DISARM_TIME, HotGoods, LockPick, MAX_MISS, PANEL, PINS, RESPONSE, Raid, isRaidKind, parseLoot, standPoint, type LootSave, type RaidEvent, type RaidKind } from './burglary';

/** Verdrahtung der Einbrüche (Regeln in `burglary.ts`): Tür, Raum bei Nacht, Alarm, Hehler. Nachgeladen, in `main.ts` nur als Hülle. */
export interface BurglaryEnv {
  player(): THREE.Object3D;
  pressed: Set<string>;
  keys: Set<string>;
  hint: { textContent: string | null };
  /** Waffe im Anschlag. */
  gunDown(): boolean;
  playSeconds(): number;
  stars(): number;
  /** Tat, die jemand bemerken muss. */
  offense(points: number, o: { x: number; z: number; r: number; min: number; heard?: boolean }): void;
  /** Streife zum Tatort; `heat`: Fahndung mindestens auf diese Hitze, Suche beginnt am Tatort. */
  report(x: number, z: number): void;
  hunt(x: number, z: number, heat: number): void;
  /** Der Fluchtwagen vor der Tür wird notiert. */
  parkedCar(x: number, z: number): Vehicle | null;
  notePlate(x: number, z: number, v: Vehicle): void;
  startCine(c: { kind: 'door'; tx: number; tz: number; face: number; done: () => void } | { kind: 'fade'; done: () => void }): void;
  enter(kind: ShopKind, x: number, z: number, prop?: string): void;
  leave(): void;
  /** Der Hehler zahlt: Geld, XP, Statistik. */
  pay(amount: number): void;
  message(from: string, text: string): void;
  banner(t: string): void;
  sfx: { click(): void; crash(n: number): void; glass(gain?: number): void; clank(gain?: number): void; alarmBell(gain?: number): void };
}
export interface RaidDoor { kind: ShopKind; x: number; z: number; prop?: string }

/** So lange (s Spielzeit) ist ein ausgeräumtes Gebäude leer, so lange klemmt ein Schloss nach dem dritten Fehlversuch. */
export const RAID_COOLDOWN = 900, JAM_TIME = 45;
/** Deckenlicht bei Nacht (Anteil), Stärke der Taschenlampe. */
const NIGHT_LAMP = 0.06, TORCH = 7;
const key = (x: number, z: number) => `${Math.round(x)},${Math.round(z)}`;

/** Anzeige über dem Hinweis: Schloss (Leiste mit grünem Feld und Zeiger) oder Lärm. */
function createPanel() {
  const div = (css: string, p?: HTMLElement) => { const e = document.createElement('div'); e.style.cssText = css; p?.append(e); return e; };
  const root = div('position:fixed;z-index:6;left:50%;bottom:112px;transform:translateX(-50%);width:min(320px,80vw);padding:8px 12px 10px;border-radius:10px;background:rgba(10,12,18,.72);color:#fff;font:600 13px sans-serif;text-align:center;pointer-events:none;display:none');
  root.id = 'burglary';
  const title = div('margin-bottom:6px', root), bar = div('position:relative;height:14px;border-radius:7px;background:#ffffff26;overflow:hidden', root);
  const zone = div('position:absolute;top:0;bottom:0;background:#3ddc84', bar), mark = div('position:absolute;top:0;bottom:0;width:4px;margin-left:-2px;background:#fff', bar), fill = div('position:absolute;left:0;top:0;bottom:0', bar);
  document.body.append(root);
  const vis = (lock: boolean) => { root.style.display = 'block'; zone.style.display = mark.style.display = lock ? 'block' : 'none'; fill.style.display = lock ? 'none' : 'block'; };
  return {
    lock(p: LockPick) {
      vis(true);
      title.textContent = `Schloss · Stift ${Math.min(p.set + 1, p.pins)} von ${p.pins}${p.misses ? ` · Fehlversuch ${p.misses} von ${MAX_MISS}` : ''}`;
      zone.style.left = `${(p.zone - p.width / 2) * 100}%`; zone.style.width = `${p.width * 100}%`; mark.style.left = `${p.pos * 100}%`;
    },
    noise(k: number, text: string, red: boolean) { vis(false); title.textContent = text; title.style.color = red ? '#ff8a8a' : '#fff'; fill.style.width = `${k * 100}%`; fill.style.background = k > 0.7 ? '#ff5a46' : k > 0.4 ? '#ffc14a' : '#6fb7ff'; },
    hide() { root.style.display = 'none'; title.style.color = '#fff'; },
  };
}

export function createBurglary(env: BurglaryEnv, saved?: unknown) {
  const panel = createPanel(), goods = new HotGoods(), emptied = new Map<string, number>(), jammed = new Map<string, number>();
  let pick: { p: LockPick; k: string } | null = null, atDoor = false;
  let raid: Raid | null = null, room: Interior | null = null, at = { x: 0, z: 0 }, next: { kind: RaidKind; loud: boolean } | null = null;
  let lamps: { l: THREE.PointLight; base: number; color: number; pos: THREE.Vector3 }[] = [], rings: THREE.Mesh[] = [], keypad: THREE.Group | null = null, sleeper: Human | null = null, clerkSeen = true;
  let t = 0, bellT = 0, huntT = 0, lost = false, up = 0, lastX = 0, lastZ = 0, speed = 0, telling: { t: number; x: number; z: number } | null = null, tipT = 0;
  const ringGeo = new THREE.RingGeometry(0.22, 0.32, 20).rotateX(-Math.PI / 2);

  function go(d: RaidDoor, kind: RaidKind, loud: boolean) {
    const p = env.player().position;
    pick = null; panel.hide(); env.keys.clear();
    env.offense(1, { x: d.x, z: d.z, r: loud ? 45 : 14, min: 3, heard: loud });
    env.startCine({ kind: 'door', tx: d.x, tz: d.z, face: Math.atan2(d.x - p.x, d.z - p.z), done: () => { next = { kind, loud }; env.enter(d.kind, d.x, d.z, d.prop); next = null; } });
  }

  function onEvent(e: RaidEvent) {
    const r = raid!;
    if (e === 'beep') { if (r.arm! < 8 || Math.ceil(r.arm!) % 2 === 0) env.sfx.click(); }
    else if (e === 'disarmed') { env.sfx.click(); env.banner('ALARMANLAGE AUS'); }
    else if (e === 'found') { if (r.kind === 'jewelry') env.sfx.glass(0.4); else env.sfx.clank(0.3); if (!r.left) env.banner('ALLES AUSGERÄUMT · RAUS HIER'); }
    else if (e === 'woke') { env.sfx.clank(0.6); env.banner('„WER IST DA?“ · DER BEWOHNER GREIFT ZUM TELEFON'); }
    else if (e === 'cowed') env.banner('DER BEWOHNER LEGT AUF');
    else if (e === 'alarm') { env.report(at.x, at.z); env.banner(r.sleeper === 'called' ? 'DIE POLIZEI IST VERSTÄNDIGT!' : 'ALARM! DIE POLIZEI KOMMT'); }
    else if (e === 'police') caught(8);
    else if (e === 'backup') env.hunt(at.x, at.z, 15);
  }
  /** Die Streife ist da: Fahndung am Tatort, der Wagen vor der Tür wird notiert. */
  function caught(heat: number) {
    env.hunt(at.x, at.z, heat);
    const v = env.parkedCar(at.x, at.z);
    if (v) env.notePlate(at.x, at.z, v);
  }

  function sleeperPose(dt: number) {
    if (!sleeper || !raid) return;
    const awake = raid.sleeper !== 'asleep';
    up = Math.max(0, Math.min(1, up + (awake ? dt * 1.6 : -dt)));
    sleeper.fall(1 - up);
    sleeper.group.position.set(BED.x - up * 1.6, 0.1 + (1 - up) * 0.5, BED.z);
    sleeper.handsUp(raid.sleeper === 'cowed' ? up : 0); sleeper.phone(raid.sleeper === 'calling' || raid.sleeper === 'called');
    if (up >= 1) { const p = env.player().position; sleeper.group.rotation.y = Math.atan2(p.x - at.x - sleeper.group.position.x, p.z - at.z - sleeper.group.position.z); }
    sleeper.animate(0, dt);
  }

  const api = {
    /** Läuft gerade ein Einbruch im Raum? */
    get inside() { return !!raid; },
    get raid() { return raid; }, get pick() { return pick?.p ?? null; }, goods,
    /** `enterShop` darf die verschlossene Tür passieren. */
    get entering() { return !!next; },

    /** Verschlossene Tür bei Nacht vor dem Spieler (jedes Bild). */
    door(d: RaidDoor) {
      const k = key(d.x, d.z), now = env.playSeconds();
      atDoor = true;
      if (!isRaidKind(d.kind)) { env.hint.textContent = `${SHOPS[d.kind].name}: nachts geschlossen (22 bis 6 Uhr)`; return; }
      const kind = d.kind;
      if (now - (emptied.get(k) ?? -1e9) < RAID_COOLDOWN) { env.hint.textContent = 'Hier ist nichts mehr zu holen'; return; }
      if (pick?.k !== k) pick = null;
      if (env.pressed.has('KeyV')) { env.sfx.crash(9); env.banner('TÜR EINGETRETEN'); go(d, kind, true); return; }
      const jam = JAM_TIME - (now - (jammed.get(k) ?? -1e9));
      if (jam > 0) { env.hint.textContent = `Dietrich abgebrochen, Schloss klemmt noch ${Math.ceil(jam)} s · V: Tür eintreten (laut)`; return; }
      if (!pick) {
        env.hint.textContent = `${SHOPS[kind].name} ist nachts geschlossen · E: Schloss knacken · V: Tür eintreten (laut)`;
        if (env.pressed.has('KeyE')) { pick = { p: new LockPick(PINS[kind], Math.random), k }; env.sfx.click(); }
        return;
      }
      env.hint.textContent = 'E, wenn der Zeiger im grünen Feld ist';
      if (env.pressed.has('KeyE')) {
        const r = pick.p.press();
        if (r === 'set') env.sfx.click();
        else if (r === 'open') { env.sfx.click(); env.banner('SCHLOSS OFFEN'); go(d, kind, false); }
        else {
          env.sfx.clank(0.5); env.offense(0.6, { x: d.x, z: d.z, r: 14, min: 3 });
          if (r === 'broken') { jammed.set(k, now); pick = null; panel.hide(); env.banner('DIETRICH ABGEBROCHEN'); }
        }
      }
    },

    /** Raum betreten (von `enterShop`): dunkel, ohne Personal, Beute mit Ring am Boden. */
    entered(data: Interior, x: number, z: number) {
      if (!next) return;
      raid = new Raid(next.kind, Math.random, next.loud); room = data; at = { x, z }; t = 0; huntT = 0; lost = false; up = 0; speed = 0; tipT = 6;
      const p = env.player().position; lastX = p.x; lastZ = p.z;
      clerkSeen = data.clerk.group.visible; data.clerk.group.visible = false;
      lamps = data.lamps.map((l) => ({ l, base: l.intensity, color: l.color.getHex(), pos: l.position.clone() }));
      rings = raid.spots.map((l) => { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd34a, transparent: true, depthWrite: false })); const at = standPoint(next!.kind, l) ?? l; m.position.set(at.x, 0.14, at.z); data.group.add(m); return m; });
      if (raid.arm !== null) { // Schaltkasten an der Vorderwand neben der Tür
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.08), new THREE.MeshLambertMaterial({ color: 0xd8dce0 }));
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.12).rotateY(Math.PI), new THREE.MeshBasicMaterial({ color: 0xff3a2a })); face.name = 'led'; face.position.set(0, 0.12, -0.045);
        const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.18).rotateY(Math.PI), new THREE.MeshLambertMaterial({ color: 0x30343a })); pad.position.set(0, -0.09, -0.045);
        keypad = new THREE.Group(); keypad.add(body, face, pad); keypad.position.set(PANEL.x, 1.45, 5.54); data.group.add(keypad);
      }
      if (raid.kind === 'house') {
        sleeper ??= createHuman({ shirt: 0x9ab0d0, pants: 0x9ab0d0, skin: 0xe0b48c, hair: 0x5a4636, hairStyle: 1, seed: 0.4 });
        sleeper.group.rotation.y = 0; data.group.add(sleeper.group); sleeperPose(0);
      }
      env.banner(raid.arm !== null ? 'ALARMANLAGE SCHARF · SCHALTKASTEN NEBEN DER TÜR' : 'LEISE · HIER SCHLÄFT JEMAND');
    },

    /** Statt der Ladenlogik im Raum. */
    indoor(dt: number) {
      const r = raid!, p = env.player().position, lx = p.x - at.x, lz = p.z - at.z, hold = env.keys.has('KeyE');
      t += dt; tipT -= dt;
      const v = dt > 0 ? Math.hypot(p.x - lastX, p.z - lastZ) / dt : 0; lastX = p.x; lastZ = p.z;
      speed += (Math.min(v, 12) - speed) * Math.min(1, dt * 10);
      for (const e of r.update(dt, { x: lx, z: lz, speed, hold, threat: env.gunDown() })) onEvent(e);
      if (raid !== r) return;
      // Die Polizei weiß, wo er steckt: Drinnen klingt die Fahndung nicht ab
      if (r.alarmed && r.alarmT! > RESPONSE && (huntT -= dt) <= 0) { huntT = 4; env.hunt(at.x, at.z, r.alarmT! > BACKUP ? 15 : 8); }
      // Licht: Decke fast aus, die zweite Lampe ist die Taschenlampe; bei Alarm blinkt es rot
      if (r.alarmed && r.sleeper === 'none' && (bellT -= dt) <= 0) { bellT = 0.75; env.sfx.alarmBell(); }
      const [a, b] = lamps, face = env.player().rotation.y;
      if (a) { a.l.intensity = r.alarmed && r.sleeper === 'none' ? 5 + 5 * Math.sin(t * 9) : a.base * (r.sleeper === 'asleep' || r.sleeper === 'none' ? NIGHT_LAMP : 0.6); a.l.color.setHex(r.alarmed && r.sleeper === 'none' ? 0xff3020 : a.color); }
      if (b) { b.l.intensity = TORCH; b.l.color.setHex(0xe8f0ff); b.l.position.set(lx + Math.sin(face) * 1.6, 1.5, lz + Math.cos(face) * 1.6); }
      rings.forEach((m, i) => { const k = r.spots[i].k; m.visible = k < 1; m.scale.setScalar(r.at === i ? 1.5 : 1 + 0.12 * Math.sin(t * 4 + i)); (m.material as THREE.MeshBasicMaterial).opacity = r.at === i ? 1 : 0.65; });
      const led = keypad?.getObjectByName('led') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | undefined;
      led?.material.color.setHex(r.alarmed ? 0xff3a2a : r.arm === null ? 0x35d06a : t % 0.8 < 0.4 ? 0xff3a2a : 0x5a1a14);
      sleeperPose(dt);
      const door = lz > 3.9 && Math.abs(lx) < 1.6;
      const spot = typeof r.at === 'number' ? r.spots[r.at] : null;
      env.hint.textContent = r.at === 'panel' ? (hold ? `Anlage wird abgeschaltet … ${Math.round(r.disarm / DISARM_TIME * 100)} %` : 'E halten: Alarmanlage abschalten')
        : spot ? (hold ? `${spot.label} … ${Math.round(spot.k * 100)} %` : `E halten: ${spot.label}`)
        : door ? `E: verschwinden${r.bag ? ` (Beute ${money(r.bag)})` : ''}` : r.arm !== null ? 'Schaltkasten der Anlage: hinter dir, links neben der Tür' : tipT > 0 ? 'C halten: schleichen (lautlos) · Umschalt macht Lärm' : '';
      const state = r.alarmed ? (r.alarmT! < RESPONSE ? `POLIZEI IN ${Math.ceil(RESPONSE - r.alarmT!)} S` : 'POLIZEI VOR DER TÜR') : r.arm !== null ? `Alarmanlage scharf: ${Math.ceil(r.arm)} s` : r.sleeper === 'calling' ? 'Bewohner ruft die Polizei · Waffe auf ihn richten' : 'Lärm';
      panel.noise(r.noise, `${state}${r.bag ? ` · Beute ${money(r.bag)}` : ''}`, r.alarmed || r.arm !== null || r.sleeper === 'calling');
      if (door && !spot && r.at !== 'panel' && env.pressed.has('KeyE')) env.startCine({ kind: 'fade', done: () => env.leave() });
    },

    /** Raum verlassen (von `leaveShop`): alles zurückstellen. */
    left() {
      if (!raid || !room) return;
      const r = raid;
      for (const s of lamps) { s.l.intensity = s.base; s.l.color.setHex(s.color); s.l.position.copy(s.pos); }
      for (const m of rings) { m.removeFromParent(); (m.material as THREE.Material).dispose(); }
      keypad?.traverse((m) => { if (m instanceof THREE.Mesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); keypad?.removeFromParent(); keypad = null;
      sleeper?.group.removeFromParent();
      room.clerk.group.visible = clerkSeen;
      raid = null; room = null; lamps = []; rings = []; panel.hide();
      if (lost) return;
      if (r.bag > 0 || !r.left) emptied.set(key(at.x, at.z), env.playSeconds());
      if (r.bag > 0) { goods.add(r.bag, at.x, at.z); env.banner(`BEUTE ${money(r.bag)} · HÄNG ALLE AB, DANN ZAHLT DER HEHLER`); }
      // Alarm läuft noch oder der Bewohner wählt, sobald die Tür zu ist: Die Streife kommt etwas später
      if (r.alarmed && r.alarmT! < RESPONSE) telling = { t: RESPONSE - r.alarmT!, x: at.x, z: at.z };
      else if (r.sleeper === 'cowed' || r.sleeper === 'calling') telling = { t: 14, x: at.x, z: at.z };
    },

    /** Jedes Bild draußen und drinnen: Schloss, späte Meldung, Hehler. */
    update(dt: number) {
      if (pick) { if (!atDoor) { pick = null; panel.hide(); } else { pick.p.update(dt); panel.lock(pick.p); } }
      atDoor = false;
      const p = env.player().position;
      if (telling && (telling.t -= dt) <= 0) {
        const c = telling; telling = null; env.report(c.x, c.z);
        if (Math.hypot(p.x - c.x, p.z - c.z) < 70) { at = { x: c.x, z: c.z }; caught(8); } // noch in der Nähe: Beschreibung passt
      }
      if (raid) return;
      const paid = goods.update(dt, env.stars(), p.x, p.z);
      if (paid) { env.pay(paid); env.banner(`HEHLER ZAHLT  +${money(paid)}`); env.message('Tony', `Saubere Arbeit. Mein Hehler hat dir ${money(paid)} für die Ware überwiesen.`); }
    },
    /** Tod, Festnahme, neues Spiel: Beute weg. */
    reset() { pick = null; lost = true; telling = null; goods.clear(); panel.hide(); },
    /** Für den Spielstand: offene Beute und Gebäude, die noch leer sind. */
    save(): LootSave | undefined {
      const now = env.playSeconds(), g = goods.toJSON(), empty = [...emptied].filter(([, at]) => now - at < RAID_COOLDOWN).map(([k, at]): [string, number] => [k, Math.round(at)]);
      return g || empty.length ? { ...(g ? { goods: g } : {}), ...(empty.length ? { empty } : {}) } : undefined;
    },
    load(raw: unknown) {
      const d = parseLoot(raw);
      goods.clear(); emptied.clear();
      if (d.goods) goods.add(d.goods.worth, d.goods.x, d.goods.z);
      for (const [k, at] of d.empty ?? []) emptied.set(k, at);
    },
  };
  api.load(saved);
  return api;
}
export type BurglaryRun = ReturnType<typeof createBurglary>;
