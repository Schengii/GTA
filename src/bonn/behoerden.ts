/**
 * Behörden in Bonn statt FBI und Militär (nachgeladen mit dem Verkehr): SEK der Polizei NRW ab 4 Sternen, GSG 9 der Bundespolizei ab 5,
 * Kriminalbeamte von BKA (getötete Beamte) und LKA (übrige Kapitaltaten). Wagen und Ausrüstung aus `scripts/blender/bonn_behoerden.py`.
 * Trägt sich in `npc/ortsKraefte.ts` ein; Taktik in `zugriff.ts`, Abseilen in `abseilen.ts`, Sperren in `sperre.ts`, Funk in `funkverkehr.ts`.
 */
import * as THREE from 'three';
import { createHuman, type Human, type HumanOpts } from '../npc/human';
import { BODY } from '../npc/humanBody';
import { kraefte, type KraftArt, type Kripo, type OrtsKraefte, type Schritt } from '../npc/ortsKraefte';
import { gearGeometry, gearMat } from '../traffic/gearModels';
import { loadModels } from '../vehicles/carData';
import { VEHICLE_SPECS, type VehicleSpec } from '../vehicles/vehicle';
import { Abseilen } from './abseilen';
import behoerdenUrl from './behoerden.bin?url';
import { Way, WayFlag } from './mapFormat';
import { bonnTown, inBonn } from './region';
import { sperrOrt, sperre } from './sperre';
import { Zugriff } from './zugriff';

const S = VEHICLE_SPECS, HAUT = [0xf0c8a0, 0xe6b48e, 0xd9a577, 0xa8714a];
/** Einsatzanzüge: SEK graugrün, GSG 9 dunkler oliv; Stoff der Ausrüstung im selben Ton. */
const ANZUG: Record<KraftArt, number> = { sek: 0x50534c, gsg9: 0x45493d };
const anzug = (art: KraftArt, seed = 0.4): HumanOpts => ({ shirt: ANZUG[art], pants: ANZUG[art], accent: 0x23261f, skin: HAUT[Math.floor(seed * 9) % 4], hair: 0x1c1712, hairStyle: 1, shoes: 0x15140f, legs: 3, top: 0, scale: 1.08, seed });
const zivil = (seed = 0.3): HumanOpts => ({ shirt: [0x2b323c, 0x3b3a36, 0x26303a][Math.floor(seed * 13) % 3], pants: 0x23262c, accent: 0xdfe3e6, skin: HAUT[Math.floor(seed * 7) % 4], hair: [0x2a1c12, 0x5a4632, 0x15100c][Math.floor(seed * 11) % 3], hairStyle: 1, shoes: 0x17161a, top: 3, seed, scale: 1.03 });
/** Spurensicherung: weißer Einweganzug. */
const overall = (seed = 0.6): HumanOpts => ({ shirt: 0xeef0f0, pants: 0xeef0f0, accent: 0xdfe3e3, skin: HAUT[Math.floor(seed * 5) % 4], hair: 0xeef0f0, hairStyle: 1, shoes: 0xdfe3e3, legs: 1, top: 0, seed });

const DIENST = { dienst: 'police', engine: 'diesel', fixedColor: true } as const;
/** Gepanzerter Sonderwagen: 6,4 x 2,5 m. Farbe des SEK-Wagens ist eine Annahme (dunkles Grau), der GSG-9-Wagen trägt Silber und Blau. */
const PANZER: Partial<VehicleSpec> = { ...DIENST, style: 'armored', length: 6.4, width: 2.5, bodyH: 1.3, maxSpeed: 27, accel: 7, tough: 0.12, fragile: 0.35, besatzung: 4 };
export const WAGEN: Record<'Sonderwagen' | 'Sonderwagen-SEK' | 'SEK-Transporter' | 'BKA' | 'LKA', VehicleSpec> = {
  Sonderwagen: { ...S.suv, ...PANZER, name: 'Sonderwagen', color: 0xc3c7cb, kraft: 'gsg9', tracht: anzug('gsg9') },
  'Sonderwagen-SEK': { ...S.suv, ...PANZER, name: 'Sonderwagen-SEK', color: 0x2c3136, kraft: 'sek', tracht: anzug('sek') },
  'SEK-Transporter': { ...S.suv, ...DIENST, name: 'SEK-Transporter', style: 'armored', length: 5.9, width: 2.04, bodyH: 0.75, color: 0x141c2c, maxSpeed: 34, accel: 10, tough: 0.35, fragile: 0.5, kraft: 'sek', besatzung: 4, tracht: anzug('sek') },
  BKA: { ...S.wagon, ...DIENST, name: 'Zivilkombi', color: 0x0f1114, maxSpeed: 38, tracht: zivil() },
  LKA: { ...S.wagon, ...DIENST, name: 'Zivilkombi', color: 0x4a5058, maxSpeed: 38, tracht: zivil(0.7) },
};
const REIHE: Record<number, VehicleSpec[]> = { 4: [WAGEN['SEK-Transporter'], WAGEN['Sonderwagen-SEK']], 5: [WAGEN.Sonderwagen, WAGEN['SEK-Transporter'], WAGEN['Sonderwagen-SEK']] };
/** Welcher Wagen als Nächstes ausrückt: 4 Sterne zwei des SEK, 5 Sterne dazu die GSG 9; der Rest sind Streifen (null). */
export const naechsterWagen = (stars: number, da: readonly VehicleSpec[]): VehicleSpec | null => REIHE[Math.floor(stars)]?.find((w) => !da.some((d) => d.name === w.name)) ?? null;

/** Ausrüstung an einen Knochen hängen; `figur`: Modell steht in Körperhöhe (Boden = 0), sonst sitzt sein Ursprung im Gelenk. */
export function anlegen(h: Human, name: string, knochen: string, farbe?: number, figur = 0): THREE.Mesh | null {
  const g = gearGeometry(name, farbe), j = h.group.getObjectByName(knochen); if (!g || !j) return null;
  const m = new THREE.Mesh(g, gearMat); m.name = name; m.position.y = -figur; m.castShadow = true; j.add(m); return m;
}
const KOPF = BODY.neckY, RUMPF = BODY.spineY;
/** Beamter der Spezialeinheit in voller Ausrüstung. */
export function spezialkraft(art: KraftArt, seed: number): Human {
  const f = ANZUG[art], h = createHuman(anzug(art, Math.abs(seed) % 1)), k = art === 'sek' ? 'SEK' : 'GSG9';
  anlegen(h, 'Sturmhaube', 'head', undefined, KOPF); anlegen(h, `Spezialhelm-${k}`, 'head', f, KOPF); anlegen(h, `Plattenträger-${k}`, 'spine', f, RUMPF);
  anlegen(h, 'Knieschützer', 'kneeL', f); anlegen(h, 'Knieschützer', 'kneeR', f); anlegen(h, 'Beinholster', 'legR', f);
  return h;
}
function ausruesten(h: Human, behoerde: 'BKA' | 'LKA', spuren: boolean) {
  if (spuren) { anlegen(h, 'Spurenhaube', 'head', undefined, KOPF); return; }
  anlegen(h, `Weste-${behoerde}`, 'spine', undefined, RUMPF); anlegen(h, 'Funkgerät', 'spine', undefined, RUMPF);
}
/** BKA bei getöteten Beamten, sonst das LKA. */
export function kripo(getoetet: boolean): Kripo {
  const b = getoetet ? 'BKA' : 'LKA';
  return { spec: WAGEN[b], ermittler: zivil, spuren: overall, ausruesten: (h, spuren) => ausruesten(h, b, spuren), banner: getoetet ? 'BUNDESKRIMINALAMT AM TATORT' : 'LANDESKRIMINALAMT AM TATORT' };
}

/** So nah (m) an der Einsatzstelle gilt der Gesuchte als Gefahr; Wartepunkt des Rettungsdiensts und längste Wartezeit (s). */
/** So lange (s) wartet ein Schritt höchstens auf die Absprache. */
export const FRIST: Record<Schritt, number> = { rettung: 20, abschleppen: 30, abbau: 80, landung: 25 };
export const GEFAHR_R = 45, BEREIT_R = 45, BEREIT_MAX = 40;

/** Mitte des Sektors, den Wagen `nr` von `von` um (cx, cz) absucht. */
export function sektor(nr: number, von: number, cx: number, cz: number) { const a = ((nr + 0.5) / Math.max(1, von)) * Math.PI * 2; return { x: cx + Math.sin(a) * 75, z: cz + Math.cos(a) * 75 }; }
/** Zustand der Bonner Kräfte; `funkverkehr.ts` liest und meldet hier. */
export class Behoerden implements OrtsKraefte {
  readonly zugriff = new Zugriff();
  readonly abseilen = new Abseilen();
  funkOrt: { x: number; z: number } | null = null;
  /** Einsätze des Rettungsdiensts, die auf Freigabe warten: Sekunden, Ort, freigegeben. */
  readonly wartend = new Map<object, { t: number; x: number; z: number; sicher: boolean; frei: boolean; gesehen: number }>();
  private absprachen = new WeakMap<object, Partial<Record<Schritt, { seit: number; frei: boolean }>>>();
  /** Abgefahrene Sektoren der Suche (leert `funkverkehr.ts`): Nummer des Wagens und Stelle. */ readonly abgesucht: { nr: number; x: number; z: number }[] = [];
  /** Wagen, der den Weg abschneidet, sein Ziel und bis wann. */ abfang: { wagen: object; x: number; z: number; bis: number } | null = null;
  uhr = 0; private stars = 0; private spieler = { x: 0, z: 0 };
  gilt(x: number, z: number) { return inBonn(x, z); }
  wagen(stars: number, da: readonly VehicleSpec[]) { return naechsterWagen(stars, da); }
  figur(art: KraftArt, seed: number) { return spezialkraft(art, seed); }
  lage: OrtsKraefte['lage'] = (p, dt, stars, tx, tz, speed, world) => {
    this.uhr += dt; this.stars = stars; this.spieler = { x: tx, z: tz }; if (!stars) this.funkOrt = null;
    this.zugriff.update(p, dt, stars, tx, tz, speed); this.abseilen.update(p, dt, stars, tx, tz, speed, world);
    for (const [k, w] of this.wartend) { if (this.uhr - w.gesehen > 1) { this.wartend.delete(k); continue; } w.t += dt; w.sicher = !this.gefahr(w.x, w.z); if (w.t > BEREIT_MAX) w.frei = true; }
  };
  auftrag: OrtsKraefte['auftrag'] = (o) => this.zugriff.auftrag(o);
  schiesst: OrtsKraefte['schiesst'] = (o) => this.zugriff.schiesst(o);
  umstellt() { return this.zugriff.belagert !== null; }
  haltung: OrtsKraefte['haltung'] = (o, dt) => this.zugriff.haltung(o, dt);
  /** Eigener Sektor je Wagen um den letzten bekannten Ort, auf einer echten Straße. */
  suchpunkt(nr: number, von: number, cx: number, cz: number) {
    const t = bonnTown.map; if (!t) return null; if (this.abgesucht.length < 4) this.abgesucht.push({ nr, ...sektor(nr, von, cx, cz) });
    for (let i = 0; i < 6; i++) {
      const a = ((nr + Math.random()) / Math.max(1, von)) * Math.PI * 2, r = 30 + Math.random() * 90;
      const s = t.drive.snap(cx + Math.sin(a) * r, cz + Math.cos(a) * r, 50, (w) => w.cls >= Way.bundes && w.cls <= Way.spiel && !(w.flags & WayFlag.tunnel)); if (s) return { x: s.x, z: s.z };
    }
    return null;
  }
  sperrOrt = sperrOrt; sperre = sperre; kripo = kripo;
  private gefahr(x: number, z: number) { return this.stars > 0 && Math.hypot(this.spieler.x - x, this.spieler.z - z) < GEFAHR_R; }
  private schritt(e: object, s: Schritt) { let a = this.absprachen.get(e); if (!a) this.absprachen.set(e, a = {}); return (a[s] ??= { seit: this.uhr, frei: false }); }
  freigabe(e: object, s: Schritt) { const a = this.schritt(e, s); return a.frei || this.uhr - a.seit > FRIST[s]; }
  /** Über Funk abgesprochen. */
  erteile(e: object, s: Schritt) { this.schritt(e, s).frei = true; }
  /** Feststeckende Wagen, die die Leitstelle ablöst (`funklage.ts`). */ readonly umleitung = new Set<object>();
  umleiten(w: object) { return this.umleitung.delete(w); }
  abfangOrt(w: object) { const a = this.abfang; return a && a.wagen === w && this.uhr < a.bis ? a : null; }
  bereitstellung(einsatz: object, x: number, z: number) {
    let w = this.wartend.get(einsatz);
    if (!w) { if (!this.gefahr(x, z)) return 0; this.wartend.set(einsatz, w = { t: 0, x, z, sicher: false, frei: false, gesehen: this.uhr }); }
    w.gesehen = this.uhr; w.x = x; w.z = z; return w.frei ? 0 : BEREIT_R;
  }
}
/** Holt die Modelle und trägt die Bonner Kräfte ein. */
export async function ladeBehoerden(): Promise<Behoerden> { await loadModels(behoerdenUrl); const b = new Behoerden(); kraefte.bonn = b; return b; }
