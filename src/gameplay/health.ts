/** Spielerzustand: Gesundheit, Geld, Tod. */
/** Geldverlust bei Tod oder Festnahme: Anteil `fraction` des Bargelds über `keep`, höchstens `cap`. */
export const penaltyLoss = (money: number, fraction: number, cap = Infinity, keep = 0) => Math.min(cap, Math.floor(Math.max(0, money - keep) * fraction));

/** Kaution nach einer Festnahme je Sterne: erspart Haftzeit und den Verlust der Waffen. */
export const bailPrice = (stars: number) => 100 + 100 * Math.max(1, stars);

/** Anteil des Bargelds (über PENALTY_KEEP), den Tod (Krankenhausrechnung) bzw. Festnahme kosten. */
export const DEATH_PENALTY = 0.1, BUST_PENALTY = 0.15;
/** Die ersten Dollar sind geschützt (Anfang nicht zu hart). */
export const PENALTY_KEEP = 150;
/** Höchstverlust nach Level: Stufe 1 wie bisher 300 €, je Stufe +150 €, Festnahme das 1,5-Fache (Tod höchstens 2000 €, Festnahme 3000 €). */
export function penaltyCap(level: number, busted: boolean): number {
  const base = Math.min(2000, 300 + 150 * Math.max(0, Math.floor(level) - 1));
  return busted ? Math.round(base * 1.5) : base;
}

export class PlayerStats {
  /** Höchstleben: 200, steigt mit dem Spieler-Level (siehe level.ts, main.ts setzt es). */
  maxHealth = 200;
  /** Faktor des Schwierigkeitsgrads auf jeden Schaden. */
  damageScale = 1;
  /** Anteil des Schadens, der tatsächlich ankommt (nach der Rüstung). */
  static readonly DAMAGE_TAKEN = 0.6;
  /** Sekunden ohne Treffer, bis die Gesundheit langsam nachwächst, und Heilung pro Sekunde. */
  static readonly REGEN_DELAY = 7;
  static readonly REGEN_RATE = 4;
  private sinceHit = 99;
  health = 200;
  money = 500;
  /** Guthaben auf dem Bankkonto (sicher vor dem Verlust nach Tod und Festnahme). */
  bank = 0;
  /** Insgesamt eingenommenes Geld (Statistik). */
  earned = 0;
  /** Panzerung 0..100: fängt 70 % jedes Schadens ab, bis sie aufgebraucht ist. */
  armor = 0;
  /** Schnellfeuer-Umbau der Pistole gekauft. */
  rapid = false;
  /** Sekunden bis erneut Schaden durch Fahrzeugkontakt möglich ist. */
  private hurtCooldown = 0;

  get dead() { return this.health <= 0; }

  update(dt: number) {
    this.hurtCooldown = Math.max(0, this.hurtCooldown - dt);
    this.sinceHit += dt;
    if (!this.dead && this.sinceHit > PlayerStats.REGEN_DELAY && this.health < this.maxHealth) this.heal(PlayerStats.REGEN_RATE * dt);
  }

  damage(amount: number, cooldown = 0) {
    if (this.dead || (cooldown > 0 && this.hurtCooldown > 0)) return false;
    amount *= this.damageScale;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, amount * 0.7);
      this.armor -= absorbed;
      amount -= absorbed;
    }
    this.health = Math.max(0, this.health - amount * PlayerStats.DAMAGE_TAKEN);
    this.sinceHit = 0;
    if (cooldown > 0) this.hurtCooldown = cooldown;
    return true;
  }

  addArmor(n: number) { this.armor = Math.min(100, this.armor + n); }

  heal(amount: number) { this.health = Math.min(this.maxHealth, this.health + amount); }

  /** Ungültige Beträge (NaN, Unendlich) werden ignoriert: ein NaN im Geld würde den Spielstand unlesbar machen. */
  earn(n: number) { if (!Number.isFinite(n)) return; this.money += n; if (n > 0) this.earned += n; }

  /** Verliert einen Anteil des Geldes, höchstens `cap` (Tod, Festnahme); die ersten `keep` Dollar sind geschützt. Gibt den Verlust zurück. */
  penalty(fraction: number, cap = Infinity, keep = 0) {
    const loss = penaltyLoss(this.money, fraction, cap, keep);
    this.money -= loss;
    return loss;
  }

  respawn() { this.health = this.maxHealth; this.armor = 0; this.hurtCooldown = 0; this.sinceHit = 99; }
}
