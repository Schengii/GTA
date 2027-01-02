/** Maskiert Text für den Einbau in HTML (`innerHTML`): Textinhalt und Attributwerte in doppelten oder einfachen Anführungszeichen. */
export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
/** Geldbetrag mit Tausenderpunkt, z. B. `45.000 €` (Läden, HUD, Unternehmen). */
export const money = (n: number): string => `${Math.round(n).toLocaleString('de-DE')} €`;
