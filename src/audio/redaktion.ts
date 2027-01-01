/**
 * Redaktion der Radiosender, rein und testbar: beobachtet, was im Spiel passiert (Staus, Sperren, Unfälle, Fahndung, Wetter, Hochwasser, Falschfahrt), und schreibt
 * daraus Meldungen. Nur was es gibt, wird gemeldet; frei erfunden sind allein Moderation, Werbung und die bunten Nachrichten (keine echten Personen oder Firmen).
 */
export type Beitragsart = 'verkehr' | 'eil' | 'warnung' | 'nachrichten' | 'wetter' | 'blitzer' | 'moderation' | 'werbung';
/** Überschrift in der Anzeige. */
export const RUBRIK: Record<Beitragsart, string> = { verkehr: 'VERKEHR', eil: 'EILMELDUNG', warnung: 'WARNUNG', nachrichten: 'NACHRICHTEN', wetter: 'WETTER', blitzer: 'BLITZER', moderation: 'IM STUDIO', werbung: 'WERBUNG' };
export interface Beitrag { art: Beitragsart; saetze: string[]; /** 2 unterbricht sofort, 1 die Musik, 0 wartet auf das Ende des Stücks */ rang: 0 | 1 | 2 }

export type Stoerung = 'stau' | 'brand' | 'unfall' | 'sperre' | 'reinigung';
export interface Vorfall { k: object; art: Stoerung; /** „A 565, Höhe Bonn-Poppelsdorf“ */ ort: string; name: string; /** Meter */ laenge?: number; d: number }
export interface RadioLage {
  stunde: number; bonn: boolean; regen: number; nebel: number; sand: number; /** 0 Frühling bis 3 Winter */ jahr: number; flut: boolean;
  sterne: number; /** Hat die Polizei Sichtkontakt? */ sicht: boolean; ort: string; richtung: string; /** „Kombi, Farbe silbern“ oder `null` zu Fuß */ wagen: string | null; ende: 'frei' | 'gefasst' | 'tot';
  vorfaelle: readonly Vorfall[]; blitzer: readonly string[]; /** Straße, auf der ein Falschfahrer unterwegs ist */ falsch: string | null;
}

/** So lange (s) muss etwas dauern, bis der Sender davon weiß; danach frühestens die nächste Verkehrsmeldung; Abstand der Berichte von einer Verfolgung. */
export const FRIST = { vorfall: 6, verkehr: 50, fahndung: 7, bericht: 38, falsch: 1.5, wetter: 8 } as const;
const STADT = (l: RadioLage) => (l.bonn ? 'Bonn' : 'der Stadt');
export const uhrzeit = (h: number) => { const m = Math.floor((((h % 24) + 24) % 24) * 60), s = Math.floor(m / 60), r = m % 60; return `${s} Uhr${r ? ` ${r}` : ''}`; };
const strecke = (m: number) => (m < 950 ? `${Math.max(1, Math.round(m / 100)) * 100} Meter` : `${(Math.round(m / 100) / 10).toFixed(1).replace('.', ',')} Kilometer`);

const BUNT = [
  'In der Rheinaue suchen Spaziergänger seit gestern nach einem entflogenen Wellensittich. Er hört auf den Namen Beethoven und singt bei Regen.', 'Ein Bonner Kleingartenverein hat nach eigenen Angaben die längste Zucchini des Rheinlands geerntet. Gemessen wurde mit einem Fahrradschlauch.',
  'Vor einem Café in der Innenstadt stand am Morgen eine Schlange bis zur nächsten Ecke. Grund war eine kaputte Kasse, die nur noch halbe Preise kannte.', 'Die Stadtreinigung hat im Hofgarten zweiundvierzig einzelne Handschuhe eingesammelt. Wer den passenden zweiten hat, darf sich melden.',
  'Ein Schüler hat auf dem Weg zur Schule tausend Euro gefunden und im Fundbüro abgegeben. Der Finderlohn reicht für sehr viel Eis.', 'Auf dem Rhein hat ein Schwan am Vormittag eine Fähre begleitet, einmal hin und wieder zurück. Bezahlt hat er nicht.',
  'Bei einem Schachturnier im Park hat eine Zwölfjährige alle acht Gegner geschlagen. Danach ging sie auf den Spielplatz.', 'Eine Umfrage unter Pendlern ergab: Die meisten singen im Auto. Die wenigsten geben es zu.',
  'Der Sessel, der seit Wochen an einer Bushaltestelle stand, ist weg. Mehrere Fahrgäste bedauern das.', 'In einem Treppenhaus in der Südstadt hat jemand anonym alle Glühbirnen ausgetauscht. Die Hausgemeinschaft sucht den Täter, um sich zu bedanken.',
];
const WERBUNG = [
  ['Der Motor klappert, die Bremse singt?', 'Autohaus Kolbenfresser. Wir hören zu. Und zwar dem Wagen.'], ['Matratzen Müde. Heute alles im Liegen kaufen.', 'Matratzen Müde. Gute Nacht, Rückenschmerz.'],
  ['Hunger? Kein Plan? Nudelhaus Gabelstapler.', 'So viel Pasta, dass Sie zweimal gehen müssen.'], ['Reifen Rundum. Vier Stück, ein Preis, kein Quietschen.', 'Reifen Rundum. Läuft.'], ['Versicherung Glück im Unglück.', 'Wir zahlen, bevor es knallt. Naja, fast.'],
  ['Baumarkt Schraubstock. Heute: Dübel, die halten.', 'Morgen: Schwiegereltern, die staunen.'], ['Kaffeerösterei Früher Vogel.', 'Weil der Wurm ohne Kaffee auch nicht schmeckt.'], ['Umzüge Hebmal. Sie packen die Kisten, wir finden die Treppe.', 'Umzüge Hebmal. Vorsicht, zerbrechlich.'],
] as const;

export class Redaktion {
  private uhr = 0; private da = new Map<object, { t: number; gemeldet: boolean; v: Vorfall }>(); private verkehrT = -999; private frei: string[] = [];
  private jagd: { t: number; gemeldet: boolean; stufe: number; bericht: number; ort: string; sicht: boolean; was: string } | null = null; private schluss: Beitrag | null = null;
  private wetter = { art: '', t: 0, gewarnt: '' }; private flut = false; private falsch = { t: 0, weg: 0, name: '', gemeldet: false }; private eigen: Beitrag[] = []; private letzte: Record<string, number> = {};
  /** Für die Nachrichten: was zuletzt los war, mit Zeitpunkt. */ private archiv: { t: number; text: string }[] = []; private l: RadioLage | null = null;
  constructor(private rnd: () => number = Math.random) {}

  private merke(text: string) { this.archiv.unshift({ t: this.uhr, text }); this.archiv.length = Math.min(this.archiv.length, 6); }
  /** Zufällige Auswahl ohne direkte Wiederholung. */
  private aus<T>(was: string, l: readonly T[]): T { let i = Math.floor(this.rnd() * l.length); if (i === this.letzte[was]) i = (i + 1) % l.length; this.letzte[was] = i; return l[i]; }
  /** Fertige Meldung aus dem Spiel, zum Beispiel nach einem Überfall. */
  melde(satz: string) { this.eigen.push({ art: 'eil', rang: 1, saetze: ['Eine Meldung aus der Redaktion.', satz, 'Hinweise nimmt jede Polizeidienststelle entgegen.'] }); this.merke(satz); }

  /** Beobachten, auch wenn das Radio aus ist. */
  update(dt: number, l: RadioLage) {
    this.l = l; this.uhr += dt; const jetzt = new Set<object>();
    for (const v of l.vorfaelle) { jetzt.add(v.k); const q = this.da.get(v.k); if (q) { q.t += dt; q.v = v; } else this.da.set(v.k, { t: 0, gemeldet: false, v }); }
    for (const [k, q] of this.da) if (!jetzt.has(k)) { this.da.delete(k); if (q.gemeldet && !this.frei.includes(q.v.name)) this.frei.push(q.v.name); }
    this.fahndung(dt, l);
    const art = l.sand > 0.6 ? 'sand' : l.regen > 0.85 ? (l.jahr === 3 ? 'schnee' : 'gewitter') : l.nebel > 0.6 ? 'nebel' : ''; if (art !== this.wetter.art) { this.wetter.art = art; this.wetter.t = 0; } else this.wetter.t += dt; if (!art && this.wetter.t > 60) this.wetter.gewarnt = '';
    if (!l.flut) this.flut = false;
    const f = this.falsch; if (l.falsch) { if (f.name !== l.falsch) { f.name = l.falsch; f.t = 0; } f.t += dt; f.weg = 0; } else if (f.name) { f.weg += dt; if (f.weg > 2 && !f.gemeldet) f.name = ''; }
  }
  private fahndung(dt: number, l: RadioLage) {
    const was = l.wagen ? `Gesucht wird ein Fahrzeug: ${l.wagen}` : 'Gesucht wird eine Person, die zu Fuß unterwegs ist'; let j = this.jagd;
    if (l.sterne >= 2) { if (!j) j = this.jagd = { t: 0, gemeldet: false, stufe: l.sterne, bericht: 0, ort: l.ort, sicht: true, was }; j.t += dt; j.bericht += dt; j.was = was; }
    else if (j && !l.sterne) {
      if (j.gemeldet) { const text = l.ende === 'frei' ? 'Die Polizei hat die Fahndung ergebnislos beendet. Von der gesuchten Person fehlt jede Spur' : l.ende === 'gefasst' ? 'Die Polizei hat die gesuchte Person festgenommen' : 'Die Verfolgung ist zu Ende, die gesuchte Person kam verletzt in eine Klinik'; this.merke(`${text}.`);
        this.schluss = { art: 'eil', rang: 1, saetze: [`Neues zur Verfolgungsfahrt in ${STADT(l)}.`, `${text}.`, l.ende === 'frei' ? `Zuletzt wurde sie hier gesehen: ${j.ort}. Hinweise bitte an die 110.` : 'Die Straßen sind nach und nach wieder frei. Danke für Ihre Geduld.'] }; }
      this.jagd = null;
    }
  }

  /** Was jetzt unterbrechen darf: Falschfahrer, Verfolgung, Warnungen, neue Verkehrsstörungen. Wird mit dem Abholen als gesendet vermerkt. */
  dringend(): Beitrag | null {
    const l = this.l; if (!l) return null; const f = this.falsch;
    if (f.name && !f.gemeldet && f.t > FRIST.falsch) { f.gemeldet = true; return { art: 'warnung', rang: 2, saetze: ['Achtung, Autofahrer!', `${f.name}: Dort kommt Ihnen ein Falschfahrer entgegen.`, 'Fahren Sie langsam und ganz rechts, überholen Sie nicht. Wir melden uns, wenn die Gefahr vorbei ist.'] }; }
    if (f.gemeldet && f.weg > 6) { const n = f.name; this.falsch = { t: 0, weg: 0, name: '', gemeldet: false }; return { art: 'warnung', rang: 1, saetze: [`${n}: Die Gefahr durch den Falschfahrer besteht nicht mehr.`] }; }
    const j = this.jagd;
    if (j && !j.gemeldet && j.t > FRIST.fahndung) {
      j.gemeldet = true; j.bericht = 0; j.stufe = l.sterne; j.ort = l.ort; j.sicht = l.sicht; this.merke(`In ${STADT(l)} hat sich eine Person eine Verfolgung mit der Polizei geliefert.`);
      return { art: 'eil', rang: 2, saetze: ['Wir unterbrechen das Programm für eine Eilmeldung.', `In ${STADT(l)} läuft zur Stunde eine Verfolgung durch die Polizei. ${j.was}.`, `Zuletzt gesehen: ${l.ort}.`, 'Halten Sie Abstand, bleiben Sie rechts und lassen Sie Einsatzfahrzeuge vorbei.'] };
    }
    if (j?.gemeldet) {
      if (l.sterne > j.stufe) { j.stufe = l.sterne; j.bericht = 0; return { art: 'eil', rang: 2, saetze: ['Die Verfolgung weitet sich aus.', l.sterne >= 5 ? 'Im Einsatz sind jetzt auch schwere Kräfte. Bleiben Sie in den Häusern und halten Sie sich von Fenstern fern.' : l.sterne === 4 ? (l.bonn ? 'Spezialkräfte von SEK und GSG 9 sind auf dem Weg.' : 'Spezialkräfte sind auf dem Weg.') : 'Die Polizei zieht weitere Streifen zusammen und richtet Straßensperren ein.', `Meiden Sie diese Gegend: ${l.ort}.`] }; }
      if (j.sicht !== l.sicht && j.bericht > 12) { j.sicht = l.sicht; j.bericht = 0; j.ort = l.ort; return { art: 'eil', rang: 1, saetze: l.sicht ? [`Die Polizei hat die flüchtige Person wieder entdeckt: ${l.ort}.`] : ['Die Polizei hat den Sichtkontakt verloren.', `${j.was}. Zuletzt gesehen: ${l.ort}.`, 'Wer etwas beobachtet, wählt die 110. Bitte nicht selbst eingreifen.'] }; }
      if (j.bericht > FRIST.bericht && l.sicht) { j.bericht = 0; const neu = l.ort !== j.ort; j.ort = l.ort; return { art: 'eil', rang: 1, saetze: [neu ? `Die Verfolgung hat sich verlagert: jetzt ${l.ort}${l.wagen && l.richtung ? `, in Richtung ${l.richtung}` : ''}.` : `Die Verfolgung dauert an, weiterhin hier: ${l.ort}.`, `${j.was}.`] }; }
    }
    if (this.schluss) { const s = this.schluss; this.schluss = null; return s; }
    if (l.flut && !this.flut) { this.flut = true; return { art: 'warnung', rang: 1, saetze: ['Hochwasserwarnung für Bonn.', 'Der Rhein ist über die Ufer getreten, die Wege und Straßen am Wasser sind überflutet.', 'Fahren Sie nicht in überflutete Straßen und stellen Sie keine Autos am Ufer ab.'] }; }
    const w = this.wetter; if (w.art && w.t > FRIST.wetter && w.gewarnt !== w.art) { w.gewarnt = w.art; return { art: 'warnung', rang: 1, saetze: w.art === 'gewitter' ? ['Unwetterwarnung.', `Über ${STADT(l)} zieht ein kräftiges Gewitter. Es drohen Starkregen und Aquaplaning.`, 'Nehmen Sie Tempo raus und stellen Sie sich nicht unter Bäume.'] : w.art === 'schnee' ? ['Achtung, Autofahrer.', `In ${STADT(l)} schneit es kräftig, auf den Straßen ist es glatt.`, 'Bremsen Sie früh, und lassen Sie Platz für den Winterdienst.'] : w.art === 'nebel' ? ['Vorsicht, dichter Nebel.', 'Die Sicht liegt stellenweise unter hundert Metern. Licht an, Abstand halten, runter vom Gas.'] : ['Warnung vor einem Sandsturm.', 'Halten Sie Fenster geschlossen und fahren Sie nur, wenn es sein muss.'] }; }
    if (this.eigen.length) return this.eigen.shift()!;
    if (this.uhr - this.verkehrT > FRIST.verkehr && ([...this.da.values()].some((q) => !q.gemeldet && q.t > FRIST.vorfall) || this.frei.length)) return this.verkehr(true);
    return null;
  }

  /** Verkehrsmeldung über alles Bekannte, Nächstes zuerst. */
  verkehr(neu = false): Beitrag {
    this.verkehrT = this.uhr; const l = [...this.da.values()].filter((q) => q.t > FRIST.vorfall).sort((a, b) => +a.gemeldet - +b.gemeldet || a.v.d - b.v.d), saetze: string[] = [], ort = this.l ? STADT(this.l) : 'der Stadt', dran = l.slice(0, 3); let gasse = false;
    for (const q of dran) { q.gemeldet = true; const v = q.v; gasse ||= v.art === 'stau';
      saetze.push(v.art === 'stau' ? `${v.ort}: ${strecke(v.laenge ?? 300)} Stau.` : v.art === 'brand' ? `${v.ort}: Dort brennt ein Fahrzeug. Die Feuerwehr ist im Einsatz.` : v.art === 'unfall' ? `${v.ort}: Unfall, Rettungskräfte sind vor Ort. Fahren Sie langsam vorbei und gaffen Sie nicht.` : v.art === 'sperre' ? `${v.ort}: Die Straße ist gesperrt. Bitte weichen Sie aus.` : `${v.ort}: Die Fahrbahn wird gereinigt, es kann rutschig sein.`); }
    if (gasse) saetze.push('Denken Sie im Stau an die Rettungsgasse: ganz links nach links, alle anderen nach rechts.'); for (const f of this.frei.splice(0, 2)) saetze.push(`${f}: Die Störung ist vorbei, die Fahrt ist wieder frei.`);
    if (!saetze.length) saetze.push(`In ${ort} und Umgebung rollt der Verkehr. Uns sind keine Störungen gemeldet.`);
    return { art: 'verkehr', rang: neu ? 1 : 0, saetze: [neu ? `Der Verkehr für ${ort === 'Bonn' ? 'Bonn' : 'die Stadt'}.` : `Und so sieht es auf den Straßen aus.`, ...saetze, ...(neu ? ['Kommen Sie gut an.'] : [])] };
  }
  blitzer(): Beitrag | null { const l = this.l; if (!l?.blitzer.length) return null; const n = [...new Set(l.blitzer)], i = Math.floor(this.rnd() * n.length), dran = [0, 1, 2, 3].slice(0, n.length).map((k) => n[(i + k) % n.length]); return { art: 'blitzer', rang: 0, saetze: ['Geblitzt wird heute unter anderem hier:', `${dran.length > 1 ? `${dran.slice(0, -1).join(', ')} und ${dran[dran.length - 1]}` : dran[0]}.`, 'Fuß vom Gas, dann gibt es auch kein Foto.'] }; }
  wetterbericht(): Beitrag {
    const l = this.l!, tag = l.stunde > 7 && l.stunde < 20, basis = [12, 24, 11, 2][l.jahr] ?? 12, grad = Math.round(basis + (tag ? 3 : -4) - l.regen * 3 - l.nebel * 2), kalt = l.jahr === 3 && grad < 2;
    const jetzt = l.sand > 0.5 ? 'Sandsturm, die Luft ist voller Staub' : l.jahr === 3 && l.regen > 0.15 ? (l.regen > 0.6 ? 'kräftiger Schneefall' : 'leichter Schneefall') : l.regen > 0.85 ? 'Gewitter mit kräftigem Regen' : l.regen > 0.6 ? 'Regen, zeitweise stark' : l.regen > 0.15 ? 'leichter Regen' : l.nebel > 0.4 ? 'neblig und trüb' : tag ? 'trocken und meist sonnig' : 'klar und trocken';
    return { art: 'wetter', rang: 0, saetze: [`Das Wetter für ${l.bonn ? 'Bonn und den Rhein-Sieg-Kreis' : 'die Stadt'}: ${jetzt}.`, `Wir messen ${Math.abs(grad)} Grad${grad < 0 ? ' unter null' : ''}. ${kalt ? 'Rechnen Sie mit glatten Straßen.' : l.regen > 0.15 ? 'Die Straßen sind nass, halten Sie mehr Abstand.' : l.flut ? 'Am Rhein bleibt es beim Hochwasser.' : 'Es bleibt vorerst so.'}`] };
  }
  nachrichten(sender: string): Beitrag {
    const l = this.l!, aktuell = this.archiv.filter((a) => this.uhr - a.t < 420).slice(0, 2).map((a) => a.text); if (this.jagd?.gemeldet) aktuell[0] = `In ${STADT(l)} dauert die Verfolgung einer flüchtigen Person an. ${this.jagd.was}.`;
    const bunt = this.aus('bunt', BUNT), zweite = this.aus('bunt', BUNT); return { art: 'nachrichten', rang: 0, saetze: [`${uhrzeit(l.stunde)}. ${sender} mit den Nachrichten.`, ...aktuell, bunt, ...(aktuell.length ? [] : [zweite]), 'Das waren die Nachrichten.'] };
  }
  werbung(): Beitrag { return { art: 'werbung', rang: 0, saetze: [...this.aus('werbung', WERBUNG)] }; }
  /** Zwischen zwei Stücken. */
  moderation(sender: string, spruch: string, vorbei: { titel: string; interpret: string } | null, kommt: { titel: string; interpret: string } | null): Beitrag {
    const l = this.l, saetze: string[] = [], n = Math.floor(this.rnd() * 4);
    if (vorbei) saetze.push(n % 2 ? `Das war „${vorbei.titel}“ von ${vorbei.interpret}.` : `${vorbei.interpret} mit „${vorbei.titel}“.`);
    saetze.push(n < 2 ? `Sie hören ${sender}. ${spruch}` : l ? `Es ist ${uhrzeit(l.stunde)} bei ${sender}.` : `${sender}. ${spruch}`);
    if (kommt) saetze.push(n % 2 ? `Jetzt kommt ${kommt.interpret} mit „${kommt.titel}“.` : `Weiter geht es mit „${kommt.titel}“ von ${kommt.interpret}.`);
    return { art: 'moderation', rang: 0, saetze };
  }
}
