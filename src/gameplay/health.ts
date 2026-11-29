/** Spielerzustand: Gesundheit, Geld, Tod. */
export class PlayerStats {
  readonly maxHealth = 100;
  health = 100;
  money = 500;
  /** Sekunden bis erneut Schaden durch Fahrzeugkontakt möglich ist. */
  private hurtCooldown = 0;

  get dead() { return this.health <= 0; }

  update(dt: number) { this.hurtCooldown = Math.max(0, this.hurtCooldown - dt); }

  damage(amount: number, cooldown = 0) {
    if (this.dead || (cooldown > 0 && this.hurtCooldown > 0)) return false;
    this.health = Math.max(0, this.health - amount);
    if (cooldown > 0) this.hurtCooldown = cooldown;
    return true;
  }

  heal(amount: number) { this.health = Math.min(this.maxHealth, this.health + amount); }

  earn(n: number) { this.money += n; }

  /** Verliert einen Anteil des Geldes (Tod, Festnahme). Gibt den Verlust zurück. */
  penalty(fraction: number) {
    const loss = Math.floor(this.money * fraction);
    this.money -= loss;
    return loss;
  }

  respawn() { this.health = this.maxHealth; this.hurtCooldown = 0; }
}
