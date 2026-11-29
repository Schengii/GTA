/** Spielerzustand: Gesundheit, Geld, Tod. */
export class PlayerStats {
  readonly maxHealth = 100;
  health = 100;
  money = 500;
  /** Panzerung 0..100: fängt 70 % jedes Schadens ab, bis sie aufgebraucht ist. */
  armor = 0;
  /** Schnellfeuer-Umbau der Pistole gekauft. */
  rapid = false;
  /** Sekunden bis erneut Schaden durch Fahrzeugkontakt möglich ist. */
  private hurtCooldown = 0;

  get dead() { return this.health <= 0; }

  update(dt: number) { this.hurtCooldown = Math.max(0, this.hurtCooldown - dt); }

  damage(amount: number, cooldown = 0) {
    if (this.dead || (cooldown > 0 && this.hurtCooldown > 0)) return false;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, amount * 0.7);
      this.armor -= absorbed;
      amount -= absorbed;
    }
    this.health = Math.max(0, this.health - amount);
    if (cooldown > 0) this.hurtCooldown = cooldown;
    return true;
  }

  addArmor(n: number) { this.armor = Math.min(100, this.armor + n); }

  heal(amount: number) { this.health = Math.min(this.maxHealth, this.health + amount); }

  earn(n: number) { this.money += n; }

  /** Verliert einen Anteil des Geldes, höchstens `cap` (Tod, Festnahme). Gibt den Verlust zurück. */
  penalty(fraction: number, cap = Infinity) {
    const loss = Math.min(cap, Math.floor(this.money * fraction));
    this.money -= loss;
    return loss;
  }

  respawn() { this.health = this.maxHealth; this.armor = 0; this.hurtCooldown = 0; }
}
