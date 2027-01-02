/**
 * Kopfgeld: Sonderkommission nach getöteten Beamten (npc/taskForce.ts), Kopfgeldjäger, Kopfgeldbüro neben der Polizeiwache
 * (Freikauf und eigene Kopfgeldaufträge) und die Anzeige. Wird nach dem Start nachgeladen.
 */
import * as THREE from 'three';
import { gearGeometry, gearMat, loadGear } from '../traffic/gearModels';
import { createHuman, randomLook, type Human } from '../npc/human';
import { createTaskForce, type TaskForceEnv } from '../npc/taskForce';
import { KNOCK_TIME, RUN_OVER_DAMAGE, thrown, underWheels } from '../npc/underWheels';
import { weaponMesh } from '../combat/models';
import { money } from '../ui/html';
import type { MapDot } from '../ui/minimap';
import { BONN_NAMEN, Bounty, BOUNTY_PER_COP, TARGET_NAMES, jobReward } from './bounty';

export const HUNTER_HP = 80, HUNTER_HIT = 0.3, HUNTER_DMG = 8, HUNTER_RANGE = 26;
const HUNTER_STOP = 11, HUNTER_SPEED = 3.6, HUNTER_LOST = 110;
/** Abstand zwischen zwei Angriffen in Sekunden (plus Zufall bis zur Hälfte). */
export const HUNT_GAP = 45;
const OFFICE_RANGE = 2.4;
const TARGET_ALERT = 22;

export interface BountyEnv extends Omit<TaskForceEnv, 'announce' | 'killed'> {
  stars: () => number;
  /** Draußen und treffbar: nicht im Laden, nicht im Flugzeug, nicht in Haft. */
  canBeShot: () => boolean;
  hurt: (dmg: number) => void;
  shot: (x: number, z: number) => void;
  blocked: (x: number, z: number) => boolean;
  money: () => number;
  pay: (n: number) => void;
  earn: (n: number) => void;
  xp: (n: number) => void;
  /** Ein Agent wurde vom Spieler getötet (zählt wie ein Beamter). */
  copKilled: (x: number, z: number) => void;
  choose: (title: string, sub: string, options: { label: string; desc: string }[], onPick: (i: number) => void, onCancel: () => void) => void;
  closeChoice: () => void;
  targets: MapDot[];
  goalLine: (t: string) => void;
  rnd: () => number;
  /** Straßenrand 110 bis 190 m um (x, z) in Bonn; null: alte Karte, dort zählt jeder freie Platz. */
  strasse?: (x: number, z: number) => { x: number; z: number } | null;
  inBonn?: (x: number, z: number) => boolean;
}

interface Gunman { h: Human; x: number; z: number; y: number; hp: number; cd: number; downT: number; stun?: number; target?: { name: string; reward: number; alert: boolean } }

/** Tür der Polizeiwache, die dem Stadtkern am nächsten liegt (fest eingetragen, der Test vergleicht mit der Stadt: Suchen kostete beim Start 1,3 s). */
export const OFFICE_DOOR = { x: 160, z: -86.2 };
/** Zweites Büro in Bonn: Hauswand an der Maxstraße (Mitte der Wand, Richtung nach draußen, Bodenhöhe); `bounty.test.ts` prüft sie an der Kachel. */
export const BONN_BUERO = { x: -10523.54, z: -801.81, nx: 0.578, nz: 0.816, y: 8.73 };

function signTexture(lines: string[], w: number, h: number, bg: string, fg: string): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((t, i) => {
    g.font = `bold ${Math.floor(Math.min(h / (lines.length + 0.8), (w * 1.6) / Math.max(6, t.length)))}px system-ui, sans-serif`;
    g.fillText(t, w / 2, (h * (i + 1)) / (lines.length + 1));
  });
  return new THREE.CanvasTexture(c);
}

export function createBounty(env: BountyEnv, saved?: unknown) {
  const bounty = Bounty.parse(saved);
  let gunmen: Gunman[] = [];
  let huntT = HUNT_GAP * 0.4;
  let clock = 0;

  const taskForce = createTaskForce({
    ...env,
    announce: () => { env.banner(`KOPFGELD AUSGESETZT: ${money(bounty.amount || BOUNTY_PER_COP)}`); drawBoard(); },
    killed: (x, z) => env.copKilled(x, z),
  });

  // ---------------------------------------------------------------- Büro
  const office = { x: OFFICE_DOOR.x + 3.6, z: OFFICE_DOOR.z + 0.4 };
  const boardMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  /** Vorderseite an einer Wand: `x`, `z` Wandfläche, `h` Richtung nach draußen. */
  const front = (x: number, y: number, z: number, h: number, gross = 1) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = h; g.scale.setScalar(gross);
    const wood = new THREE.MeshLambertMaterial({ color: 0x5a3d22 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.55), new THREE.MeshBasicMaterial({ map: signTexture(['KOPFGELDBÜRO'], 512, 100, '#2a1a0c', '#ffcf4a'), color: 0xffffff }));
    sign.position.set(0, 2.75, 0);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.25, 0.08), wood);
    frame.position.set(-0.55, 1.55, -0.03);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.05), boardMat);
    board.position.set(-0.55, 1.55, 0.02);
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.3, 0.08), wood); // Eingangstür
    jamb.position.set(0.85, 1.15, -0.02);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.1, 0.1), new THREE.MeshLambertMaterial({ color: 0x2a1a0c }));
    leaf.position.set(0.85, 1.05, 0);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.1, 0.9), new THREE.MeshLambertMaterial({ color: 0x7a1f1a }));
    awning.position.set(0, 2.35, 0.35);
    g.add(sign, frame, board, jamb, leaf, awning);
    env.scene.add(g);
    void loadGear().then(() => { // Front aus Blender; die Tafel zeichnet weiter das Spiel
      const fine = gearGeometry('Kopfgeldbuero');
      if (!fine) return;
      const m = new THREE.Mesh(fine, gearMat);
      m.castShadow = m.receiveShadow = true;
      g.clear(); board.position.z = 0.045; g.add(m, board);
    });
  };
  const B = BONN_BUERO, tueren = [{ x: office.x + 0.85, z: office.z }, { x: B.x + B.nz * 0.85 + B.nx * 1.12, z: B.z - B.nx * 0.85 + B.nz * 1.12 }];
  front(office.x, env.groundHeight(office.x, office.z), office.z - 1.12, 0); front(B.x, B.y, B.z, Math.atan2(B.nx, B.nz), 1.1); // etwas größer: verdeckt die Fensterbögen dahinter
  const tuer = (x: number, z: number) => tueren.find((t) => Math.hypot(t.x - x, t.z - z) < OFFICE_RANGE) ?? null;
  function drawBoard() {
    const tex = signTexture(bounty.active ? ['GESUCHT', 'DU', money(bounty.amount)] : ['GESUCHT', TARGET_NAMES[0], 'Auftrag am Tresen'], 320, 260, '#d9c38f', '#3a1d0a');
    boardMat.map?.dispose();
    boardMat.map = tex;
    boardMat.needsUpdate = true;
  }
  drawBoard();

  // ---------------------------------------------------------------- Anzeige
  const hud = typeof document === 'undefined' ? null : document.createElement('div');
  if (hud) {
    hud.id = 'bounty';
    hud.style.cssText = 'position:fixed;right:12px;top:210px;padding:5px 10px;border-radius:8px;background:rgba(60,8,8,.82);color:#ffd36b;font:700 14px system-ui,sans-serif;z-index:5;pointer-events:none;display:none';
    document.body.appendChild(hud);
  }

  // ---------------------------------------------------------------- Bewaffnete (Jäger und Gesuchte)
  function freeSpot(x: number, z: number, min: number, max: number): { x: number; z: number } | null {
    for (let k = 0; k < 20; k++) {
      const a = env.rnd() * Math.PI * 2, d = min + env.rnd() * (max - min);
      const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
      if (!env.blocked(px, pz) && env.groundHeight(px, pz) > -0.5) return { x: px, z: pz };
    }
    return null;
  }
  function spawnGunman(x: number, z: number, target?: Gunman['target']): Gunman {
    const h = createHuman(target ? { ...randomLook(), shirt: 0x7a1f1a } : { ...randomLook(), shirt: 0x3a2c1c, pants: 0x23201c, hair: 0x15100c });
    const y = env.groundHeight(x, z);
    h.group.position.set(x, y, z);
    env.scene.add(h.group);
    const m: Gunman = { h, x, z, y, hp: target ? HUNTER_HP * 1.5 : HUNTER_HP, cd: 1.2 + env.rnd(), downT: 0, target };
    gunmen.push(m);
    return m;
  }
  const alive = (m: Gunman) => m.hp > 0;
  const hunters = () => gunmen.filter((m) => !m.target && alive(m));
  const job = () => gunmen.find((m) => m.target) ?? null;
  function remove(list: Gunman[]) {
    for (const m of list) env.scene.remove(m.h.group);
    gunmen = gunmen.filter((m) => !list.includes(m));
  }

  function ambush() {
    const p = env.player();
    let n = 0;
    for (let k = 0; k < 2; k++) {
      const s = freeSpot(p.x, p.z, 28, 45);
      if (s) { spawnGunman(s.x, s.z); n++; }
    }
    if (n) env.banner('KOPFGELDJÄGER!');
    return n;
  }

  /** Schaden durch Schuss, Faust oder Wagen; `reward`: der Spieler war es. */
  function wound(m: Gunman, dmg: number, reward = true): 'hit' | 'killed' {
    m.hp -= dmg;
    if (m.target) m.target.alert = true;
    if (m.hp > 0) return 'hit';
    m.downT = 0;
    if (!reward) return 'killed';
    if (m.target) { env.earn(m.target.reward); env.xp(60); env.banner(`${m.target.name} GESTELLT  +${money(m.target.reward)}`); }
    else { env.earn(250); env.xp(20); }
    return 'killed';
  }

  function updateGunman(m: Gunman, dt: number) {
    const p = env.player(), dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz) || 1;
    if (alive(m) && !m.stun) {
      const v = underWheels(env.vehicles, m.x, m.y, m.z);
      if (v) {
        const push = thrown(v);
        env.ranOver?.(m.x, m.y, m.z, v);
        m.x += push.x; m.z += push.z; m.h.group.position.set(m.x, m.y, m.z);
        m.stun = KNOCK_TIME; m.downT = 0;
        wound(m, Math.abs(v.speed) * RUN_OVER_DAMAGE, env.isPlayerCar(v));
      }
    }
    if (!alive(m) || m.stun) {
      m.downT += dt; m.h.fall(Math.min(1, m.downT / 0.35)); m.h.animate(0, dt);
      if (alive(m) && (m.stun! -= dt) <= 0) { m.stun = 0; m.downT = 0; m.h.fall(0); }
      return;
    }
    if (m.target && !m.target.alert) {
      if (d < TARGET_ALERT) { m.target.alert = true; env.banner(`${m.target.name} HAT DICH BEMERKT`); }
      else { m.h.phone(clock % 9 < 5); m.h.animate(0, dt); return; }
    }
    m.h.phone(false);
    let speed = 0;
    if (d > HUNTER_STOP) {
      const nx = m.x + (dx / d) * HUNTER_SPEED * dt, nz = m.z + (dz / d) * HUNTER_SPEED * dt;
      if (!env.blocked(nx, nz)) { m.x = nx; m.z = nz; speed = HUNTER_SPEED; }
      else { const sx = m.x - (dz / d) * HUNTER_SPEED * dt, sz = m.z + (dx / d) * HUNTER_SPEED * dt; if (!env.blocked(sx, sz)) { m.x = sx; m.z = sz; speed = HUNTER_SPEED; } } // am Hindernis entlang
      m.y = env.groundHeight(m.x, m.z, m.y);
    }
    m.h.group.position.set(m.x, m.y, m.z);
    m.h.group.rotation.y = Math.atan2(dx, dz);
    const aiming = d < HUNTER_RANGE;
    m.h.hold(aiming ? (m.h.group.userData.gun ??= weaponMesh('pistol')) : null);
    m.h.setAim(aiming);
    m.h.animate(speed, dt);
    m.cd -= dt;
    if (aiming && m.cd <= 0 && env.canBeShot()) {
      m.cd = 1.3 + env.rnd() * 0.8;
      env.shot(m.x, m.z);
      if (env.rnd() < HUNTER_HIT) env.hurt(HUNTER_DMG);
    }
  }

  // ---------------------------------------------------------------- Ablauf
  function update(dt: number) {
    clock += dt;
    taskForce.update(dt);
    if (bounty.update(dt)) { env.banner('DAS KOPFGELD IST VERFALLEN'); remove(hunters()); drawBoard(); }
    // Jäger kommen nur, solange die Polizei nicht ohnehin hinter dem Spieler her ist
    if (bounty.active && env.stars() === 0 && env.canBeShot() && !hunters().length) {
      huntT -= dt;
      if (huntT <= 0) huntT = ambush() ? HUNT_GAP * (1 + env.rnd() * 0.5) : 5;
    }
    const p = env.player();
    for (const m of gunmen) updateGunman(m, dt);
    remove(gunmen.filter((m) => (!alive(m) && m.downT > 8) || (!m.target && alive(m) && Math.hypot(m.x - p.x, m.z - p.z) > HUNTER_LOST)));

    const j = job();
    if (j?.target && alive(j)) {
      env.targets.push({ x: j.x, z: j.z, color: '#ffb020', label: 'Kopfgeld' });
      env.goalLine(`Kopfgeldauftrag: ${j.target.name} stellen · ${Math.round(Math.hypot(j.x - p.x, j.z - p.z))} m · ${money(j.target.reward)}`);
    }
    if (hud) {
      hud.style.display = bounty.active ? 'block' : 'none';
      if (bounty.active) hud.textContent = `Kopfgeld auf dich: ${money(bounty.amount)} · ${Math.floor(bounty.left / 60)}:${String(Math.floor(bounty.left % 60)).padStart(2, '0')}`;
    }
  }

  /** Ein Beamter wurde vom Spieler getötet. */
  function officerKilled(x: number, z: number) {
    const first = !bounty.active;
    bounty.add();
    if (first) huntT = HUNT_GAP;
    drawBoard();
    taskForce.report(x, z, env.groundHeight(x, z));
  }

  /** Jemand anderes setzt ein Kopfgeld aus (Dante): die Jäger kommen, sobald die Polizei Ruhe gibt. */
  function place(amount: number) { bounty.add(amount); huntT = HUNT_GAP * 0.4; drawBoard(); env.banner(`KOPFGELD AUSGESETZT: ${money(bounty.amount)}`); }

  /** Schwere Straftat (Mord, Banküberfall): das FBI rückt vom Hauptquartier aus, sichert den Tatort und befragt Zeugen (ohne Kopfgeld). */
  function crimeScene(x: number, z: number) { taskForce.report(x, z, env.groundHeight(x, z), false); }

  /** Festnahme oder Tod: das Kopfgeld ist kassiert, alle ziehen ab. */
  function caught() {
    bounty.clear();
    remove(gunmen);
    taskForce.clear();
    drawBoard();
    if (hud) hud.style.display = 'none';
  }

  function foes() {
    const own = gunmen.filter(alive).map((m) => ({
      x: m.x, z: m.z, feetY: m.y,
      hit: (dmg: number) => wound(m, dmg),
    }));
    return [...own, ...taskForce.foes()];
  }

  /** Schüsse auf Jäger und Gesuchte sind keine Straftat. */
  const selfDefense = (x: number, z: number) => gunmen.some((m) => alive(m) && Math.hypot(m.x - x, m.z - z) < 60);

  const near = (x: number, z: number) => tuer(x, z) !== null;

  function startJob(): boolean {
    const p = env.player(), bonn = !!env.inBonn?.(p.x, p.z), s = bonn ? env.strasse!(p.x, p.z) : freeSpot(p.x, p.z, 110, 190), namen = bonn ? BONN_NAMEN : TARGET_NAMES;
    if (!s) return false;
    const name = namen[Math.floor(env.rnd() * namen.length)];
    spawnGunman(s.x, s.z, { name, reward: jobReward(env.rnd), alert: false });
    env.banner(`AUFTRAG: ${name}`);
    return true;
  }

  function openOffice() {
    const options: { label: string; desc: string; run: () => void }[] = [];
    if (bounty.active) {
      const cost = bounty.payoffCost();
      options.push({
        label: `Freikaufen für ${money(cost)}`, desc: `Kopfgeld ${money(bounty.amount)} wird gestrichen`,
        run: () => {
          if (env.money() < cost) { env.banner('NICHT GENUG GELD'); return; }
          env.pay(cost); bounty.clear(); remove(hunters()); drawBoard();
          env.banner('KOPFGELD GESTRICHEN');
        },
      });
    }
    const j = job();
    options.push(j && alive(j)
      ? { label: 'Auftrag abbrechen', desc: `${j.target!.name} läuft dann wieder frei`, run: () => remove([j]) }
      : { label: 'Kopfgeldauftrag annehmen', desc: 'Gesuchten finden und ausschalten, Prämie 2.000 € bis 6.000 €', run: () => { if (j) remove([j]); if (!startJob()) env.banner('GERADE KEIN AUFTRAG'); } });
    env.choose('Kopfgeldbüro', bounty.active ? `Auf dich sind ${money(bounty.amount)} ausgesetzt.` : 'Auf dich ist nichts ausgesetzt.', options,
      (i) => { env.closeChoice(); options[i]?.run(); }, () => env.closeChoice());
  }

  return {
    bounty, taskForce, office, /** Standplatz vor der nächsten Tür (alte Karte oder Bonn). */ get entrance() { const p = env.player(); return tuer(p.x, p.z) ?? tueren[0]; }, update, officerKilled, place, crimeScene, caught, foes, selfDefense, openOffice, near, ambush,
    save: () => bounty.toJSON(),
    /** Büro auf Minikarte und großer Karte. */
    mapDots: (): MapDot[] => [{ x: office.x, z: office.z, color: '#ffcf4a', r: 4, ring: '#7a1f1a' }, { x: B.x, z: B.z, color: '#ffcf4a', r: 4, ring: '#7a1f1a' }],
    /** Nach dem Laden eines Spielstands. */
    load: (data: unknown) => { caught(); Object.assign(bounty, Bounty.parse(data)); drawBoard(); },
    get gunmen() { return gunmen; },
  };
}
export type BountyRun = ReturnType<typeof createBounty>;
