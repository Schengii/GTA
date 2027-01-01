/** Kopfgeld auf den Spieler nach getöteten Beamten (rein). Läuft nach Spielzeit ab, Freikauf im Kopfgeldbüro. */

export const BOUNTY_PER_COP = 5000;
export const BOUNTY_CAP = 50000;
/** Laufzeit in Sekunden Spielzeit; jede neue Tat setzt sie zurück. */
export const BOUNTY_TIME = 600;
/** Freikauf kostet das Eineinhalbfache. */
export const PAYOFF_FACTOR = 1.5;

export interface BountyData { amount: number; left: number }

export class Bounty {
  amount = 0;
  left = 0;

  get active() { return this.amount > 0; }

  add(n = BOUNTY_PER_COP) {
    this.amount = Math.min(BOUNTY_CAP, this.amount + n);
    this.left = BOUNTY_TIME;
  }

  /** true in dem Aufruf, in dem das Kopfgeld abläuft. */
  update(dt: number): boolean {
    if (!this.active) return false;
    this.left -= dt;
    if (this.left > 0) return false;
    this.clear();
    return true;
  }

  clear() { this.amount = 0; this.left = 0; }

  payoffCost() { return Math.round(this.amount * PAYOFF_FACTOR); }

  toJSON(): BountyData | undefined {
    return this.active ? { amount: this.amount, left: Math.ceil(this.left) } : undefined;
  }

  static parse(raw: unknown): Bounty {
    const b = new Bounty(), d = raw as Partial<BountyData> | null | undefined;
    if (d && typeof d.amount === 'number' && typeof d.left === 'number' && d.amount > 0 && d.left > 0) {
      b.amount = Math.min(BOUNTY_CAP, Math.floor(d.amount));
      b.left = Math.min(BOUNTY_TIME, d.left);
    }
    return b;
  }
}

/** Gesuchte, die das Büro als Auftrag ausschreibt. */
export const TARGET_NAMES = ['„Messer-Mike“', '„Die Ratte“ Rolf', 'Nina „Blitz“ Berger', '„Doppel-Dieter“', 'Karla Knall'];
/** Gesuchte in Bonn (erfunden). */
export const BONN_NAMEN = ['„Kölsch-Kurt“', '„Der Lotse“ Pützfeld', 'Rita „Tresor“ Lommerzheim', '„Schiefer Jupp“', 'Manni „Maserati“ Krings'];
export const jobReward = (rnd: () => number) => 2000 + Math.floor(rnd() * 9) * 500;
