import type { Vehicle } from '../vehicles/vehicle';
import { plateText } from '../vehicles/carDetail';
import type { Wanted } from './wanted';
import { inBonn } from '../bonn/region';
import { COVER_SIGHT, Cover, PlateWatch, TireTracks, describeCar, watchable, type WatchLevel, type WatchSource } from './plateWatch';

/** Verdrahtung der Fahndung nach dem Wagen (Regeln in `plateWatch.ts`); nachgeladen, in `main.ts` nur als Hülle. */
export interface PlateEnv {
  wanted: Pick<Wanted, 'stars' | 'atLeast'>;
  police: { cover: number; seesPlayer(x: number, z: number): boolean; spots(x: number, z: number, range?: number): boolean; tip(x: number, z: number): void };
  driving(): Vehicle | null;
  /** Wagen einer Mission oder eines Dienstes: Niemand sucht danach. */
  exempt(v: Vehicle): boolean;
  /** Sieht eine heile Kamera den Punkt? */
  camera(x: number, z: number): boolean;
  /** Versteckt (Tunnel, Parkhaus, Gebäude): Niemand liest das Kennzeichen. */
  hidden(): boolean;
  banner(t: string): void;
  /** Nachricht aufs Handy. */
  message(from: string, text: string): void;
  /** Anzeige unter den Sternen. */
  el: { textContent: string | null; style: { setProperty(k: string, v: string): void }; classList: { toggle(c: string, on: boolean): unknown } };
}

/** So nah (m) muss eine Streife sein, um das Kennzeichen zu lesen; so weit vom gemeldeten Ort gehört der Wagen noch zur Tat. */
export const READ_RANGE = 32, SCENE_REACH = 30;
/** Mindesthitze (3 bzw. 2 Sterne), wenn der gesuchte Wagen erkannt wird: am Kennzeichen, nach Beschreibung. */
const PLATE_HEAT = 15, LOOK_HEAT = 8;

/** In Bonn ermitteln deutsche Behörden. */
const ermittler = (x: number, z: number) => (inBonn(x, z) ? ['KRIPO', 'Die Kripo'] : ['FBI', 'Das FBI']);

export function createPlateWatch(env: PlateEnv) {
  const watch = new PlateWatch(), cover = new Cover(), tracks = new TireTracks();
  let told = false, eyeT = 0, eyes = { police: false, camera: false }, shown = '';
  const plate = (v: Vehicle) => plateText(v.tag, v.spec.style).trim();
  const car = () => { const v = env.driving(); return v && !v.wrecked && watchable(v) && !env.exempt(v) ? v : null; };

  function tell(v: Vehicle, l: WatchLevel, by: WatchSource) {
    if (!l) return;
    env.banner(by === 'fbi' ? `${ermittler(v.x, v.z)[0]}: REIFENSPUREN GEHÖREN ZU ${plate(v)}` : l === 2 ? `KENNZEICHEN NOTIERT: ${plate(v)}` : `WAGEN BESCHRIEBEN: ${describeCar(v).toUpperCase()}`);
    if (told) return;
    told = true;
    env.message('Tony', `Die Cops suchen deinen Wagen: ${describeCar(v)}${l === 2 ? `, ${plate(v)}` : ''}. Lass ihn in der Werkstatt umlackieren oder nimm einen anderen.`);
  }
  const note = (v: Vehicle, by: WatchSource) => tell(v, watch.note(v, by), by);

  function show(text: string, hot: boolean, risk: number) {
    const key = `${text}|${hot}|${Math.round(risk * 20)}`;
    if (key === shown) return;
    shown = key;
    env.el.textContent = text;
    env.el.classList.toggle('on', !!text); env.el.classList.toggle('hot', hot);
    env.el.style.setProperty('--risk', `${Math.round(risk * 100)}%`);
  }

  return {
    watch, cover,
    level: (v: Vehicle) => watch.level(v),
    /** Eine Tat bei (x, z) ist der Polizei bekannt; `parked`: Wagen, der vor der Tür stand. */
    reported(x: number, z: number, by: 'police' | 'camera' | 'witness', parked?: Vehicle) {
      const v = parked && !parked.wrecked && watchable(parked) && !env.exempt(parked) ? parked : car();
      if (!v || Math.hypot(v.x - x, v.z - z) > SCENE_REACH) return;
      note(v, by); if (v === env.driving()) cover.burn(v);
    },
    /** Das FBI ist mit dem Tatort (x, z) fertig: Reifenspuren führen zum Wagen, der dort war. */
    evidence(x: number, z: number) {
      const v = tracks.at(x, z) as Vehicle | null;
      if (!v || v.wrecked || watch.level(v) === 2) return;
      note(v, 'fbi');
      env.message('Tony', `${ermittler(x, z)[1]} war am Tatort. Deine Reifenspuren passen zu ${plate(v)}, der Wagen ist verbrannt.`);
    },
    update(dt: number, px: number, pz: number) {
      const v = car(), stars = env.wanted.stars, l = v ? watch.level(v) : 0;
      tracks.drive(dt, v, px, pz);
      if ((eyeT -= dt) <= 0) { // Sichtlinien nur fünfmal je Sekunde
        eyeT = 0.2;
        const look = l > 0 && stars === 0 && !env.hidden();
        eyes = { police: look && env.police.spots(px, pz, READ_RANGE), camera: look && l === 2 && env.camera(px, pz) };
      }
      if (watch.update(dt, stars === 0 ? v : null, eyes)) {
        env.wanted.atLeast(l === 2 ? PLATE_HEAT : LOOK_HEAT); env.police.tip(px, pz); cover.burn(v);
        env.banner(l === 2 ? `KENNZEICHEN ERKANNT: ${plate(v!)}` : 'DEIN WAGEN WURDE ERKANNT');
      }
      const e = cover.update(dt, stars, v, l === 0, env.police.seesPlayer(px, pz));
      if (e === 'noted' && v) note(v, 'police');
      else if (e === 'hidden') env.banner('UNBEMERKT UMGESTIEGEN: DIE POLIZEI SUCHT DEN ALTEN WAGEN');
      else if (e === 'blown') env.banner('DU WURDEST IM NEUEN WAGEN ERKANNT');
      env.police.cover = cover.on ? COVER_SIGHT : 1;
      if (cover.on) show('Unerkannt unterwegs', false, 0);
      else if (v && l) show(l === 2 ? `${plate(v)} gesucht` : `${describeCar(v)} gesucht`, watch.risk > 0.05, watch.risk);
      else show('', false, 0);
    },
    clear() { watch.clear(); cover.reset(); tracks.clear(); env.police.cover = 1; },
  };
}
export type PlateRun = ReturnType<typeof createPlateWatch>;
