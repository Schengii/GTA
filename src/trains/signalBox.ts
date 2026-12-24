import { TRACK_ZS } from '../world/rail';
import { railSignals, sectionBlock, sectionTrain, signalAspect, type Aspect, type SignalTrain, type TrackBlock } from '../world/railSignals';
import { CLEARANCE } from './obstacles';

/** Fahrzeug, Person oder Einsatzstelle, die auf dem Gleis liegen kann: Mitte, halbe Ausdehnung quer zum Gleis, Tempo. */
export interface TrackThing { x: number; z: number; hw: number; speed: number; ref: object }
/** So lange (s) muss etwas auf dem Gleis stehen, bis der Abschnitt gesperrt wird: Querende Autos lösen kein Rot aus. */
export const BLOCK_AFTER = 2.5;
/** Halbe Wagenbreite, Haltabstand vor einem roten Signal (m), Planverzögerung (m/s²). */
const HALF_W = 1.5, SIGNAL_GAP = 5, SIGNAL_BRAKE = 0.9;
/** Höchsttempo (m/s), um vor einem roten Signal in `room` m zu halten. */
export const signalSpeed = (room: number) => (Number.isFinite(room) ? Math.sqrt(2 * SIGNAL_BRAKE * Math.max(0, room - SIGNAL_GAP)) : Infinity);

/** Stellwerk: merkt sich, was auf den Gleisen steht, stellt die Signale und sagt jedem Zug, wie weit er fahren darf. */
export class SignalBox {
  readonly signals = railSignals();
  aspects: Aspect[] = this.signals.map(() => 'fahrt');
  private since = new Map<object, number>();
  private blocks: TrackBlock[] = [];
  private trains: readonly SignalTrain[] = [];

  update(dt: number, trains: readonly SignalTrain[], things: Iterable<TrackThing>) {
    this.trains = trains;
    const next = new Map<object, number>();
    this.blocks = [];
    for (const o of things) {
      const track = TRACK_ZS.findIndex((z) => Math.abs(o.z - z) < HALF_W + CLEARANCE * 0.5 + o.hw);
      if (track < 0 || o.speed > 0.6) continue;
      const t = (this.since.get(o.ref) ?? 0) + dt;
      next.set(o.ref, t);
      if (t > BLOCK_AFTER) this.blocks.push({ track, x: o.x, ref: o.ref });
    }
    this.since = next;
    this.aspects = this.signals.map((s) => signalAspect(s, trains, this.blocks));
  }

  /** Nächstes rotes Signal vor der Zugspitze: Entfernung (sonst unendlich) und das Hindernis dahinter. `until`: Signale jenseits dieses Punkts (Halt am Bahnsteig) zählen noch nicht. */
  ahead(track: number, dir: 1 | -1, front: number, until = Infinity * dir): { room: number; block: TrackBlock | null } {
    let room = Infinity, block: TrackBlock | null = null;
    this.signals.forEach((s, i) => {
      const d = (s.x - front) * dir;
      if (s.track !== track || s.dir !== dir || d < 0 || d >= room || (s.x - until) * dir > 0 || this.aspects[i] !== 'halt') return;
      room = d; block = sectionBlock(s, this.blocks);
    });
    return { room, block };
  }

  /** Ist der Abschnitt hinter dem Ausfahrsignal von `station` belegt (Zug oder Hindernis)? Dann bleibt der Zug mit offenen Türen stehen. */
  exitBlock(track: number, dir: 1 | -1, station: number): { blocked: boolean; block: TrackBlock | null } {
    const s = this.signals.find((o) => o.track === track && o.dir === dir && o.kind === 'exit' && o.station === station);
    if (!s) return { blocked: false, block: null };
    const block = sectionBlock(s, this.blocks);
    return { blocked: !!block || sectionTrain(s, this.trains), block };
  }
}
