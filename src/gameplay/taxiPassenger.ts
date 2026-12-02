/** Das Notwendige an der Fahrgast-Figur (Human aus npc/human.ts erfüllt es). */
export interface PassengerBody {
  group: { visible: boolean; position: { set(x: number, y: number, z: number): void }; rotation: { y: number } };
  crouch(k: number): void;
  animate(speed: number, dt: number): void;
  /** Winken (optional, Human kann es). */
  wave?(on: boolean): void;
}
export interface TaxiPose { x: number; z: number; y: number; heading: number }

export const BOARD_TIME = 1.8, EXIT_TIME = 6, PAX_WALK = 1.7;

/**
 * Animation des Taxi-Fahrgasts: läuft zum Taxi und steigt rechts ein, sitzt hinten rechts, steigt nach der Fahrt aus und geht weg.
 * Reine Logik ohne Spielzustand, die Figur wird nur bewegt.
 */
export class TaxiPassenger {
  private exit: { t: number; x: number; z: number; h: number } | null = null;
  private board: { t: number; sx: number; sz: number } | null = null;

  constructor(private body: PassengerBody, private ground: (x: number, z: number) => number) {}

  get boarding() { return this.board !== null; }
  get leaving() { return this.exit !== null; }

  /** Fahrgast wartet am Treffpunkt und steigt gleich ein. */
  startBoard(pickupX: number, pickupZ: number) { this.board = { t: 0, sx: pickupX + 3, sz: pickupZ }; }
  /** Fahrt ist zu Ende: Fahrgast steigt rechts aus. */
  startExit(taxi: TaxiPose) { this.exit = { t: 0, x: taxi.x + Math.cos(taxi.heading) * 1.9, z: taxi.z - Math.sin(taxi.heading) * 1.9, h: taxi.heading }; }

  /** Pro Bild: Phase der Taxi-Fahrt ('pickup' wartet, 'ride' fährt), Taxi des Spielers (oder null). */
  update(dt: number, phase: string, taxi: TaxiPose | null) {
    const b = this.body, g = b.group;
    if (phase !== 'pickup') b.wave?.(false);
    if (phase === 'ride' && taxi) {
      this.exit = null;
      if (this.board) {
        this.board.t += dt;
        const k = Math.min(1, this.board.t / BOARD_TIME), tx = taxi.x + Math.cos(taxi.heading) * 1.7, tz = taxi.z - Math.sin(taxi.heading) * 1.7;
        b.crouch(0);
        g.visible = k < 1;
        g.position.set(this.board.sx + (tx - this.board.sx) * k, this.ground(tx, tz), this.board.sz + (tz - this.board.sz) * k);
        g.rotation.y = Math.atan2(tx - this.board.sx, tz - this.board.sz);
        b.animate(PAX_WALK, dt);
        if (k >= 1) this.board = null;
      } else { // sitzt hinten rechts im Taxi
        const sn = Math.sin(taxi.heading), cs = Math.cos(taxi.heading);
        g.visible = true;
        g.position.set(taxi.x - sn * 0.8 + cs * 0.42, taxi.y - 0.2, taxi.z - cs * 0.8 - sn * 0.42);
        g.rotation.y = taxi.heading;
        b.crouch(1); b.animate(0, dt);
      }
    } else if (this.exit) { // nach der Fahrt: steigt rechts aus und geht weg
      const e = this.exit;
      e.t += dt;
      const rx = Math.cos(e.h), rz = -Math.sin(e.h);
      b.crouch(0);
      g.visible = e.t < EXIT_TIME;
      g.position.set(e.x + rx * e.t * PAX_WALK, this.ground(e.x, e.z), e.z + rz * e.t * PAX_WALK);
      g.rotation.y = Math.atan2(rx, rz);
      b.animate(PAX_WALK, dt);
      if (e.t >= EXIT_TIME) this.exit = null;
    } else { b.crouch(0); g.visible = phase === 'pickup'; b.wave?.(phase === 'pickup'); }
  }
}
