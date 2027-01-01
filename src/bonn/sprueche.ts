/**
 * Was Passanten in Bonn sagen (rein, testbar): kurze Sätze je Lage, abhängig von Uhrzeit, Wetter und Wochentag. Ältere sprechen öfter rheinisch gefärbt.
 * Das ist allgemeine rheinische Umgangssprache, kein Bönnsch: Für echten Bonner Dialekt fehlen belegte Sätze.
 */
export type Lage = 'gruss' | 'rempel' | 'knapp' | 'panik' | 'haende' | 'ruft110' | 'ruft112' | 'gafft' | 'hilft' | 'wut' | 'telefon' | 'verletzt';
export interface Umstand { stunde: number; tag: number; regen: number; schnee: number; markt?: boolean }
const HOCH: Record<Lage, readonly string[]> = {
  gruss: ['Hallo.', 'Entschuldigung, darf ich mal durch?', 'Schönen Tag noch.', 'Hi.'],
  rempel: ['He, pass doch auf!', 'Können Sie nicht gucken?', 'Geht’s noch?', 'Aua! Sachte!', 'Nicht so stürmisch!'],
  knapp: ['Sind Sie wahnsinnig?', 'Hier ist Gehweg!', 'Den Führerschein sollte man dir abnehmen!', 'Um ein Haar!', 'Idiot!', 'Das zeige ich an!'],
  panik: ['Hilfe!', 'Weg hier!', 'Lauft!', 'Oh Gott!', 'In Deckung!', 'Nichts wie weg!'],
  haende: ['Bitte nicht schießen!', 'Nehmen Sie alles!', 'Ich hab nichts gesehen!', 'Ganz ruhig, ganz ruhig!'],
  ruft110: ['Polizei? Kommen Sie schnell!', 'Ja, 110? Hier ist gerade was passiert!', 'Ich möchte eine Straftat melden!', 'Der steht noch hier, beeilen Sie sich!'],
  ruft112: ['Wir brauchen einen Rettungswagen!', '112? Hier liegt jemand!', 'Schnell, da ist jemand verletzt!'],
  gafft: ['Was ist denn da passiert?', 'Hast du das gesehen?', 'Das muss ich filmen.', 'Oh je, der schöne Wagen.', 'Hoffentlich ist keiner verletzt.'],
  hilft: ['Hören Sie mich? Hilfe ist unterwegs.', 'Ganz ruhig liegen bleiben.', 'Ich bin bei Ihnen.'],
  wut: ['Jetzt reicht’s!', 'Na warte!', 'Komm du mal her!', 'Das hast du nicht umsonst gemacht!'],
  telefon: ['Nein, ich bin noch in der Stadt.', 'Ja, bis gleich.', 'Die Bahn hat mal wieder Verspätung.', 'Kannst du Brot mitbringen?', 'Ich ruf dich später zurück.', 'Wir treffen uns am Münsterplatz.'],
  verletzt: ['Hilfe … bitte …', 'Mein Bein!', 'Einen Arzt …'],
};
/** Rheinisch gefärbt. */
const RHEIN: Partial<Record<Lage, readonly string[]>> = {
  gruss: ['Tach zusammen.', 'Tach.', 'Na, wie isset?', 'Tschö!'],
  rempel: ['Hömma, pass doch op!', 'Wat soll dat dann?', 'Nu mal langsam!', 'Dat jibbet doch nit!'],
  knapp: ['Biste jeck?', 'Dat is hier keine Rennbahn!', 'Wat fährst du dir denn da zusammen?', 'Haste keine Augen im Kopp?'],
  panik: ['Leev Jott!', 'Bloß weg hier!'],
  gafft: ['Wat is dat dann?', 'Nä, wat en Driss.', 'Dat jibbet doch nit.', 'Nä, nä, nä.'],
  wut: ['Dir helf isch!', 'Pass op, du!'],
  telefon: ['Ja, isch bin am kommen.', 'Et rejnet, wat sonst.', 'Tschö, bis morjen!'],
};
/** Anteil rheinischer Sätze: Ältere und Jüngere. */
export const FAERBUNG = { alt: 0.6, jung: 0.18 } as const;
/** Grüße, die zur Stunde, zum Wetter und zum Tag passen. */
export function gruesse(u: Umstand): string[] {
  const o = u.stunde >= 5 && u.stunde < 11 ? ['Guten Morgen.', 'Morgen!'] : u.stunde >= 18 || u.stunde < 5 ? ['Guten Abend.', ...(u.stunde >= 22 || u.stunde < 5 ? ['So spät noch unterwegs?'] : [])] : ['Guten Tag.'];
  if (u.schnee > 0.3) o.push('Vorsicht, ist glatt heute.', 'Endlich mal Schnee in Bonn.'); else if (u.regen > 0.3) o.push('Was für ein Wetter.', 'Und ich hab den Schirm vergessen.');
  if (u.tag >= 5 && u.stunde >= 8 && u.stunde < 20) o.push('Schönes Wochenende.'); return o;
}
/** Wählt einen Satz; `zuletzt` kommt nicht gleich wieder dran. `rnd` liefert 0 bis 1. */
export function spruch(lage: Lage, alt: boolean, u: Umstand, rnd: () => number, zuletzt: readonly string[] = []): string {
  const rhein = RHEIN[lage], l = rhein && rnd() < (alt ? FAERBUNG.alt : FAERBUNG.jung) ? [...rhein] : lage === 'gruss' ? [...HOCH.gruss, ...gruesse(u), ...gruesse(u)] : [...HOCH[lage]];
  const q = l.filter((t) => !zuletzt.includes(t) && !(t.includes('rejnet') && u.regen < 0.3)), w = q.length ? q : [...HOCH[lage]]; return w[Math.min(w.length - 1, Math.floor(rnd() * w.length))];
}
/** Alle Sätze (Prüfung). */
export const alleSprueche = () => [...Object.values(HOCH), ...Object.values(RHEIN)].flat();
