import { describe, it, expect } from 'vitest';
import { shopMenuHtml, homeMenuHtml, interiorHint, type ShopMenuView } from './shopMenu';
import { SHOPS } from '../gameplay/shops';
import { TUNES, TUNE_MAX } from '../gameplay/tuning';

const view = (o: Partial<ShopMenuView>): ShopMenuView => ({ kind: 'food', priceFactor: 1, fuelDebt: 0, msg: 'Du hast 100 €', ...o });
const count = (html: string) => (html.match(/class="sh-item"/g) ?? []).length;

describe('Laden-Menü (HTML)', () => {
  it('Imbiss: Titel, Preise mit Rabatt, Meldung, Tastenhinweis', () => {
    const html = shopMenuHtml(view({ priceFactor: 0.5 }));
    expect(html).toContain(SHOPS.food.name + ' · ' + SHOPS.food.clerk);
    expect(count(html)).toBe(SHOPS.food.items.length);
    expect(html).toContain(`<span class="sh-p">${Math.round(SHOPS.food.items[0].price * 0.5)} €</span>`);
    expect(html).toContain('Du hast 100 €');
    expect(html).toContain(`Taste 1-${SHOPS.food.items.length}`);
  });
  it('Kiosk: erste Zeile ist die Tankrechnung', () => {
    expect(shopMenuHtml(view({ kind: 'kiosk', fuelDebt: 12.2 }))).toContain('Tankrechnung bezahlen</span><span class="sh-p">13 €</span>');
    expect(shopMenuHtml(view({ kind: 'kiosk' }))).toContain('keine offen');
  });
  it('Polizeiwache ohne Fahndung: Verwarngeld und Stellen ohne Preis', () => {
    const html = shopMenuHtml(view({ kind: 'police', stars: 0 }));
    expect((html.match(/keine Fahndung/g) ?? []).length).toBe(2);
    expect(shopMenuHtml(view({ kind: 'police', stars: 2 }))).not.toContain('keine Fahndung');
  });
  it('Bank: Einträge ohne Preis', () => {
    expect(shopMenuHtml(view({ kind: 'bank' }))).not.toContain('sh-p');
  });
  it('Werkstatt: Tuning-Stufen des eigenen Wagens, volle Stufe ohne Preis', () => {
    const html = shopMenuHtml(view({ kind: 'garage', tune: { engine: TUNE_MAX, armor: 0, tires: 1 } }));
    expect(html).toContain(`${TUNES.engine.name} Stufe ${TUNE_MAX}/${TUNE_MAX} (voll)`);
    expect(html).toContain(`${TUNES.armor.name} Stufe 1/${TUNE_MAX}`);
    expect(html).toContain(`${TUNES.tires.name} Stufe 2/${TUNE_MAX}`);
  });
  it('Krankenhaus mit wartendem Patient: zwei Zusatzeinträge, Tasten bis 5', () => {
    const html = shopMenuHtml(view({ kind: 'hospital', patient: { bribe: 400, ammo: 30 } }));
    expect(html).toContain('Pfleger bestechen</span><span class="sh-p">400 €</span>');
    expect(html).toContain('30 Schuss');
    expect(html).toContain('Taste 1-5');
  });
  it('Preise mit Tausenderpunkt, Preis in eigener Spalte ohne Umbruch', () => {
    const html = shopMenuHtml(view({ kind: 'realtor' }));
    expect(html).toContain('<span class="sh-p">120.000 €</span>');
    expect(html).not.toMatch(/\d{4,} €/);
  });
  it('Titel ohne Ansprechpartner hat keinen hängenden Punkt', () => {
    const html = shopMenuHtml(view({ kind: 'office' }));
    expect(html).toContain(`<div class="sh-title">${SHOPS.office.name}</div>`);
  });
  it('Texte werden maskiert', () => {
    expect(shopMenuHtml(view({ msg: '<img src=x>' }))).toContain('&lt;img src=x&gt;');
    const home = homeMenuHtml('<script>', ['<i>'], '&', true);
    expect(home).toContain('&lt;script&gt;');
    expect(home).not.toMatch(/<script>|<i>/);
  });
  it('Zuhause-Menü: nummerierte Einträge, Hinweis schließen/zurück', () => {
    const html = homeMenuHtml('Zuhause', ['Schlafen', 'Garage'], 'Du hast 5 €', true);
    expect(count(html)).toBe(2);
    expect(html).toMatch(/<b>2<\/b>\s*(<span class="sh-l">)?Garage/);
    expect(html).toContain('E/Esc: schließen');
    expect(homeMenuHtml('Garage', [], '', false)).toContain('E/Esc: zurück');
  });
});

describe('Hinweis im Innenraum', () => {
  const base = { kind: 'bank' as const, nearClerk: true, nearDoor: false, armedAim: false, emptyTill: false };
  it('am Tresen: Ansprechpartner je Laden, Zuhause eigener Text, sonst Verkäufer', () => {
    expect(interiorHint(base)).toContain('Schalter');
    expect(interiorHint({ ...base, kind: 'home' })).toContain('Kleiderschrank');
    expect(interiorHint({ ...base, kind: 'food' })).toBe('E: Mit Verkäufer sprechen');
  });
  it('Überfall und leere Kasse', () => {
    expect(interiorHint({ ...base, armedAim: true })).toBe('H: Kasse ausrauben');
    expect(interiorHint({ ...base, armedAim: true, emptyTill: true })).toBe('Die Kasse ist leer');
    expect(interiorHint({ ...base, emptyTill: true })).toBe('Der Verkäufer bedient dich nicht mehr');
  });
  it('an der Tür und mitten im Raum', () => {
    expect(interiorHint({ ...base, kind: 'food', nearClerk: false, nearDoor: true })).toBe('E: Laden verlassen');
    expect(interiorHint({ ...base, kind: 'bank', nearClerk: false, nearDoor: true })).toBe('E: Bank verlassen');
    expect(interiorHint({ ...base, kind: 'hospital', nearClerk: false, nearDoor: true })).toBe('E: Krankenhaus verlassen');
    expect(interiorHint({ ...base, kind: 'police', nearClerk: false, nearDoor: true })).toBe('E: Wache verlassen');
    expect(interiorHint({ ...base, kind: 'tower', nearClerk: false, nearDoor: true })).toBe('E: Gebäude verlassen');
    expect(interiorHint({ ...base, nearClerk: false })).toBe('');
  });
});
