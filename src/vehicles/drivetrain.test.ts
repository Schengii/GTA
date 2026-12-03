import { describe, expect, it } from 'vitest';
import { DOWN_RPM, Drivetrain, IDLE_RPM, UP_RPM, driveProfile, engineOf, gearTop, rpmAt, torqueAt } from './drivetrain';
import { VEHICLE_SPECS, Vehicle, type VehicleSpec } from './vehicle';

/** Zeit (s) bis `frac` der Höchstgeschwindigkeit mit Vollgas, über die Pull-Funktion. */
function timeTo(frac: number, accel: number, vmax: number, pull: (r: number, dt: number) => number) {
  let v = 0, t = 0;
  const dt = 1 / 60;
  while (v < frac * vmax && t < 60) { v += accel * dt * pull(v / vmax, dt); t += dt; }
  return t;
}

describe('Antrieb: Motorart', () => {
  it('leitet die Motorart aus der Bauart ab', () => {
    expect(engineOf(VEHICLE_SPECS.sedan)).toBe('petrol');
    expect(engineOf(VEHICLE_SPECS.sport)).toBe('sport');
    expect(engineOf(VEHICLE_SPECS.bike)).toBe('bike');
    expect(engineOf(VEHICLE_SPECS.scooter)).toBe('cvt');
    expect(engineOf(VEHICLE_SPECS.bus)).toBe('diesel');
    expect(engineOf(VEHICLE_SPECS.truck)).toBe('diesel');
    expect(engineOf(VEHICLE_SPECS.van)).toBe('diesel'); // ausdrücklich gesetzt
  });

  it('Gangbereiche wachsen und der letzte reicht bis zum Höchsttempo', () => {
    for (let g = 1; g < 6; g++) expect(gearTop(g + 1, 6)).toBeGreaterThan(gearTop(g, 6));
    expect(gearTop(6, 6)).toBe(1);
    expect(rpmAt(0, 1, 5)).toBeCloseTo(IDLE_RPM);
  });

  it('Diesel hat das Drehmoment unten, Sportmotor oben', () => {
    expect(torqueAt('diesel', 0.3)).toBeGreaterThan(torqueAt('diesel', 0.95));
    expect(torqueAt('sport', 0.8)).toBeGreaterThan(torqueAt('sport', 0.3));
    for (const e of ['petrol', 'sport', 'diesel', 'bike'] as const) for (let x = 0; x <= 1; x += 0.05) {
      expect(torqueAt(e, x)).toBeGreaterThan(0.4);
      expect(torqueAt(e, x)).toBeLessThanOrEqual(1);
    }
  });
});

describe('Antrieb: Schalten', () => {
  it('schaltet beim Beschleunigen hoch, mit Schaltpause ohne Vortrieb', () => {
    const d = new Drivetrain(driveProfile(VEHICLE_SPECS.sedan));
    let r = 0, sawPause = false;
    for (let i = 0; i < 600; i++) {
      const f = d.step(1 / 60, r, 1);
      if (d.shiftT > 0) { sawPause = true; expect(f).toBe(0); }
      r = Math.min(1, r + f * 12 / 38 / 60);
    }
    expect(sawPause).toBe(true);
    expect(d.gear).toBe(5);
    expect(d.rpm).toBeLessThanOrEqual(1.05);
  });

  it('schaltet beim Abbremsen zurück und die Drehzahl fällt beim Hochschalten', () => {
    const d = new Drivetrain(driveProfile(VEHICLE_SPECS.sport));
    for (let i = 0; i < 30; i++) d.step(1 / 60, 0.9, 1);
    const top = d.gear;
    for (let r = 0.9; r > 0; r -= 0.01) d.step(1 / 60, r, 0);
    expect(d.gear).toBeLessThan(top);
    expect(d.gear).toBe(1);
    // Hochschaltpunkt liegt über, Rückschaltpunkt unter dem Drehzahlbereich des nächsten Gangs
    expect(rpmAt(gearTop(2, 6) * 0.99, 3, 6)).toBeGreaterThan(DOWN_RPM);
    expect(UP_RPM).toBeLessThan(1);
  });

  it('stufenlos: nie ein Gangwechsel', () => {
    const d = new Drivetrain(driveProfile(VEHICLE_SPECS.scooter));
    for (let r = 0; r < 1; r += 0.01) { d.step(1 / 60, r, 1); expect(d.gear).toBe(1); expect(d.shiftT).toBe(0); }
  });

  it('beschleunigt im Mittel ähnlich wie die alte Kurve (Verkehrsabläufe bleiben gültig)', () => {
    for (const s of Object.values(VEHICLE_SPECS) as VehicleSpec[]) {
      if (s.kind === 'boat') continue;
      const d = new Drivetrain(driveProfile(s));
      const old50 = timeTo(0.5, s.accel, s.maxSpeed, (r) => 1 - r);
      const new50 = timeTo(0.5, s.accel, s.maxSpeed, (r, dt) => d.step(dt, r, 1));
      expect(new50 / old50, s.name).toBeGreaterThan(0.85);
      expect(new50 / old50, s.name).toBeLessThan(1.2);
      d.reset();
      const new80 = timeTo(0.8, s.accel, s.maxSpeed, (r, dt) => d.step(dt, r, 1));
      expect(new80 / timeTo(0.8, s.accel, s.maxSpeed, (r) => 1 - r), s.name).toBeGreaterThan(0.75);
    }
  });
});

describe('Antrieb im Fahrzeug', () => {
  const run = (v: Vehicle, secs: number, gears: boolean) => { for (let i = 0; i < secs * 60; i++) v.update(1 / 60, { throttle: 1, steer: 0, handbrake: false, gears }, null); };

  it('Spieler fährt mit Getriebe bis nahe Höchsttempo, ohne es zu überschreiten', () => {
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    run(v, 20, true);
    expect(v.gearbox?.gear).toBe(5);
    expect(v.forwardSpeed).toBeGreaterThan(VEHICLE_SPECS.sedan.maxSpeed * 0.9);
    expect(v.forwardSpeed).toBeLessThanOrEqual(VEHICLE_SPECS.sedan.maxSpeed);
  });

  it('KI ohne Getriebe bleibt bei der alten Kurve', () => {
    const v = new Vehicle(VEHICLE_SPECS.sedan, 0, 0, 0);
    run(v, 5, false);
    expect(v.gearbox).toBeNull();
  });
});
