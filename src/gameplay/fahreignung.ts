/**
 * Fahreignungsregister (rein, testbar): Punkte in Flensburg, Fahrverbot, Entzug der Fahrerlaubnis.
 * Sätze nach Bußgeldkatalog-Verordnung (Stand August 2026), Anlage 13 FeV und § 4 StVG. Gekürzt ist nur die Zeit: Ein Monat dauert im Spiel einen Tag (600 s).
 */
export const MONAT = 600;
/** Tilgung: ein Punkt nach zweieinhalb, zwei Punkte nach fünf Jahren; nach einem Entzug frühestens nach sechs Monaten ein neuer Führerschein. */
export const TILGUNG = [0, 30, 60] as const, SPERRFRIST = 6;
export interface Akte { /** n Punkte bis Spielsekunde */ punkte: { n: 1 | 2; bis: number }[]; /** Fahrverbot bis */ verbot: number; /** Fahrerlaubnis entzogen bis */ entzug: number; /** Zuletzt mindestens 26 km/h zu schnell */ raser: number }
export const leereAkte = (): Akte => ({ punkte: [], verbot: 0, entzug: 0, raser: -Infinity });
export interface Ahndung { betrag: number; punkte: 0 | 1 | 2; /** Fahrverbot */ monate: number }

/** Folgen zu schnellen Fahrens mit dem Pkw (Nr. 11.3.1 bis 11.3.10) neben dem Bußgeld. */
export function tempoFolgen(zuviel: number, innerorts: boolean): Pick<Ahndung, 'punkte' | 'monate'> {
  const punkte = zuviel < 21 ? 0 : zuviel > (innerorts ? 30 : 40) ? 2 : 1;
  const monate = innerorts ? (zuviel > 60 ? 3 : zuviel > 50 ? 2 : zuviel > 30 ? 1 : 0) : zuviel > 70 ? 3 : zuviel > 60 ? 2 : zuviel > 40 ? 1 : 0;
  return { punkte, monate };
}
/** Rotlicht (Nr. 132 und 132.3): länger als eine Sekunde rot kostet mehr und ein Fahrverbot. */
export const rotlicht = (lange: boolean): Ahndung => (lange ? { betrag: 200, punkte: 2, monate: 1 } : { betrag: 90, punkte: 1, monate: 0 });

/** Fahren trotz Fahrverbot oder ohne Fahrerlaubnis ist eine Straftat (§ 21 StVG); Betrag und ein weiterer Monat Verbot sind Spielwerte. */
export const OHNE_SCHEIN: Ahndung = { betrag: 900, punkte: 0, monate: 1 };

export type Parkverstoss = 'gehweg' | 'feuerwehr' | 'zweite';
/** Parken auf dem Gehweg (52a), vor einer Feuerwehrzufahrt (53) und mitten auf der Fahrbahn (58, mit Behinderung 58.1). */
export const PARKEN: Record<Parkverstoss, Ahndung & { text: string; /** wird abgeschleppt */ haken: boolean }> = {
  gehweg: { betrag: 55, punkte: 0, monate: 0, text: 'PARKEN AUF DEM GEHWEG', haken: false },
  feuerwehr: { betrag: 55, punkte: 0, monate: 0, text: 'PARKEN IN DER FEUERWEHRZUFAHRT', haken: true },
  zweite: { betrag: 80, punkte: 1, monate: 0, text: 'FAHRBAHN ZUGEPARKT', haken: true },
};

export const punktestand = (a: Akte, jetzt: number) => a.punkte.reduce((n, p) => n + (p.bis > jetzt ? p.n : 0), 0);
export const darfFahren = (a: Akte, jetzt: number) => jetzt >= a.verbot && jetzt >= a.entzug;
/** Trägt eine Ahndung ein; `tempo` = vorwerfbare Überschreitung. Liefert, was in der Post steht (leer = nur Geld). */
export function ahnde(a: Akte, f: Ahndung, jetzt: number, tempo = 0): string[] {
  const out: string[] = []; a.punkte = a.punkte.filter((p) => p.bis > jetzt); let { monate } = f;
  if (tempo >= 26) { if (!monate && jetzt - a.raser < 12 * MONAT) monate = 1; a.raser = jetzt; } // zweimal in einem Jahr mindestens 26 km/h zu schnell (§ 4 Abs. 2 BKatV)
  if (f.punkte) { const vor = punktestand(a, jetzt); a.punkte.push({ n: f.punkte, bis: jetzt + TILGUNG[f.punkte] * MONAT }); const n = vor + f.punkte;
    if (n >= 8) { a.entzug = jetzt + SPERRFRIST * MONAT; a.punkte = []; a.verbot = 0; return ['8 PUNKTE: FÜHRERSCHEIN ENTZOGEN']; }
    out.push(`${f.punkte === 1 ? '1 PUNKT' : `${f.punkte} PUNKTE`} IN FLENSBURG (${n} VON 8)${n >= 6 && vor < 6 ? ' · VERWARNUNG' : n >= 4 && vor < 4 ? ' · ERMAHNUNG' : ''}`);
  }
  if (monate) { a.verbot = Math.max(a.verbot, jetzt) + monate * MONAT; out.push(`${monate} ${monate === 1 ? 'MONAT' : 'MONATE'} FAHRVERBOT`); }
  return out;
}
/** Zeile fürs Handy. */
export function aktenText(a: Akte, jetzt: number): string {
  const rest = (bis: number) => { const m = Math.max(1, Math.ceil((bis - jetzt) / 60)); return `noch ${m} ${m === 1 ? 'Minute' : 'Minuten'}`; }, n = punktestand(a, jetzt);
  return `${n} ${n === 1 ? 'Punkt' : 'Punkte'} in Flensburg${jetzt < a.entzug ? `, Führerschein entzogen (${rest(a.entzug)})` : jetzt < a.verbot ? `, Fahrverbot (${rest(a.verbot)})` : ''}`;
}
/** Liest eine gespeicherte Akte streng; Unbekanntes fällt weg. */
export function parseAkte(raw: unknown, jetzt: number): Akte {
  const a = leereAkte(); if (!raw || typeof raw !== 'object') return a; const q = raw as Record<string, unknown>, zeit = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(v, jetzt + max * MONAT)) : 0);
  a.verbot = zeit(q.verbot, 36); a.entzug = zeit(q.entzug, SPERRFRIST); if (typeof q.raser === 'number' && Number.isFinite(q.raser)) a.raser = Math.min(jetzt, q.raser);
  if (Array.isArray(q.punkte)) for (const p of q.punkte.slice(0, 8) as { n?: unknown; bis?: unknown }[]) if (p && (p.n === 1 || p.n === 2) && typeof p.bis === 'number' && p.bis > jetzt) a.punkte.push({ n: p.n, bis: zeit(p.bis, TILGUNG[p.n]) });
  return a;
}
