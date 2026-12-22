/** Kauflogik der Läden (nachgeladen: nur im Laden gebraucht). Daten und Typen stehen in `shops.ts`. */
import { buyBonn, isBonnKind } from './bonnShops';
import { TUNE_KEYS } from './tuning';
import { FLEET_KINDS, MIL_FLEET } from './fleet';
import { restyled } from './barber';
import { CHARGES_PACK, SMOKES_PACK } from './gear';
import { MOD_FIT, MOD_IDS, MOD_NAMES } from '../combat/mods';
import { WEAPONS } from '../combat/weapons';
import { DEALER_STOCK, MAX_OWNED, REALTOR_STOCK, SHOPS, type BuyResult, type ShopCtx, type ShopKind } from './shops';

/** Kauft Artikel `index` im Laden `kind`. Prüft zuerst, ob der Kauf sinnvoll ist, erst dann wird gezahlt. */
export function buy(kind: ShopKind, index: number, ctx: ShopCtx): BuyResult {
  const item = SHOPS[kind].items[index];
  if (!item) return { ok: false, msg: 'Diesen Artikel gibt es nicht.' };
  const { stats } = ctx;
  if (kind === 'kiosk' && index === 0) return ctx.payFuel ? ctx.payFuel() : { ok: false, msg: 'Keine Rechnung offen.' };
  if (kind === 'fbi' || (kind === 'fbi2' && index === 0)) return { ok: true, msg: ctx.wantedStars ? `Agent: Fahndungsstufe ${ctx.wantedStars}. Die Einsatzlage ist an alle Streifen gemeldet.` : 'Agent: Keine offene Fahndung. Aktive Ermittlungsakten bleiben unter Verschluss.' };
  if (kind === 'bank') return ctx.bank ? ctx.bank(index) : { ok: false, msg: 'Die Bank ist geschlossen.' };
  if (kind === 'hangar' && index >= 1) return ctx.buyFleet ? ctx.buyFleet(FLEET_KINDS[index - 1]) : { ok: false, msg: 'Der Hangar ist geschlossen.' };
  if (kind === 'military' && (index === 9 || index === 10 || index === 13)) return ctx.buyFleet ? ctx.buyFleet(index === 13 ? 'pboat' : MIL_FLEET[index - 9]) : { ok: false, msg: 'Der Flugdienst ist geschlossen.' };
  if (kind === 'garage' && index >= 2) return ctx.tune ? ctx.tune(TUNE_KEYS[index - 2]) : { ok: false, msg: 'Die Werkstatt ist geschlossen.' };
  const price = ctx.free?.(kind, index) ? 0 : Math.round(item.price * (ctx.priceFactor ?? 1));
  if (kind === 'gym' || kind === 'library' || kind === 'church') return ctx.visit ? ctx.visit(kind, price) : { ok: false, msg: 'Gerade geschlossen.' };
  if (isBonnKind(kind)) return buyBonn(kind, index, price, ctx);
  if (stats.money < price) return { ok: false, msg: 'Nicht genug Geld.' };
  const pay = () => { stats.money -= price; };

  if (kind === 'dealer') {
    if (!ctx.deliver) return { ok: false, msg: 'Kein Lieferservice verfügbar.' };
    if (!ctx.deliver(DEALER_STOCK[index])) return { ok: false, msg: `Dein Parkplatz ist voll (höchstens ${ctx.ownedCap ?? MAX_OWNED} Fahrzeuge).` };
    pay();
    return { ok: true, msg: 'Verkauft! Der Wagen steht vor der Tür.' };
  }

  if (kind === 'barber') {
    const next = restyled(ctx.hair, index);
    if (!next) return { ok: false, msg: 'So trägst du es schon.' };
    if (!ctx.restyle) return { ok: false, msg: 'Gerade ist kein Stuhl frei.' };
    pay(); ctx.restyle(next);
    if (ctx.capped && !item.label.startsWith('Bart')) return { ok: true, msg: 'Fertig! Unter der Mütze sieht man davon noch nichts.' };
    return { ok: true, msg: item.label.startsWith('Bart') ? 'Ein warmes Tuch, ein paar Züge mit dem Messer: fertig.' : 'Frisch vom Friseur. Ältere Beschreibungen passen nicht mehr auf dich.' };
  }
  if (kind === 'jewelry') {
    if (stats.armor >= 100) return { ok: false, msg: 'Deine Weste ist noch intakt.' };
    pay(); stats.addArmor(index === 0 ? 30 : 70);
    return { ok: true, msg: index === 0 ? 'Die Silberkette glänzt.' : 'Die Goldkette sitzt.' };
  }
  if (kind === 'hospital') {
    if (index === 2) {
      if (stats.armor >= 100) return { ok: false, msg: 'Deine Weste ist noch intakt.' };
      pay(); stats.addArmor(100);
      return { ok: true, msg: 'Weste angelegt.' };
    }
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Dir fehlt nichts.' };
    pay(); stats.heal(index === 0 ? 100 : 300);
    return { ok: true, msg: index === 0 ? 'Notdürftig versorgt.' : 'Wieder wie neu.' };
  }
  if (kind === 'hotel') {
    if (!ctx.hotelSleep) return { ok: false, msg: 'Die Rezeption ist unbesetzt.' };
    const price = Math.round(item.price * (ctx.priceFactor ?? 1));
    if (stats.money < price) return { ok: false, msg: 'Nicht genug Geld.' };
    stats.money -= price;
    return { ok: true, msg: ctx.hotelSleep(index === 1) };
  }
  if (kind === 'kiosk' && index === 3) {
    if (!ctx.addCanister || !ctx.addCanister()) return { ok: false, msg: 'Du kannst höchstens 3 Kanister tragen.' };
    pay();
    return { ok: true, msg: 'Kanister gekauft. Mit K nachfüllen.' };
  }
  if (kind === 'kiosk') { // Snack oder Kaffee
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Dir fehlt nichts.' };
    pay(); stats.heal(index === 1 ? 30 : 60);
    return { ok: true, msg: index === 1 ? 'Lecker.' : 'Der Kaffee wirkt.' };
  }
  if (kind === 'market') {
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Dir fehlt nichts.' };
    pay(); stats.heal([25, 60, 100][index] ?? 25);
    return { ok: true, msg: ['Knackige Äpfel.', 'Frisches Gemüse, gesund!', 'Der Saft belebt.'][index] ?? 'Danke!' };
  }
  if (kind === 'fire') {
    if (index === 2) { pay(); return { ok: true, msg: 'Die Wache bedankt sich für die Spende.' }; }
    if (index === 1) {
      if (stats.armor >= 100) return { ok: false, msg: 'Dein Schutz ist noch intakt.' };
      pay(); stats.addArmor(100);
      return { ok: true, msg: 'Der Wachführer reicht dir einen Feuerschutzanzug.' };
    }
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Dir fehlt nichts.' };
    pay(); stats.heal(60);
    return { ok: true, msg: 'Die Sanitäter der Wache versorgen dich.' };
  }
  if (kind === 'station') {
    if (index === 2) { pay(); return { ok: true, msg: 'Die Bahnhofsmission bedankt sich.' }; }
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Dir fehlt nichts.' };
    pay(); stats.heal(index === 1 ? stats.maxHealth : 35);
    return { ok: true, msg: index === 1 ? 'Gestärkt für die Weiterreise.' : 'Frische Brezel, heißer Kaffee.' };
  }
  if (kind === 'rescue') {
    if (index === 2) { pay(); return { ok: true, msg: 'Der Rettungsdienst bedankt sich für die Spende.' }; }
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Dir fehlt nichts.' };
    pay(); stats.heal(index === 1 ? stats.maxHealth : 60);
    return { ok: true, msg: index === 1 ? 'Der Rettungsassistent versorgt dich vollständig.' : 'Der Rettungsassistent legt dir einen Verband an.' };
  }
  if (kind === 'police') {
    if (index === 2) {
      if (stats.armor >= 100) return { ok: false, msg: 'Deine Weste ist noch intakt.' };
      pay(); stats.addArmor(100);
      return { ok: true, msg: 'Der Wachtmeister gibt dir eine Weste.' };
    }
    if (!ctx.lowerWanted || !ctx.lowerWanted(index === 0 ? 1 : 'all')) return { ok: false, msg: 'Gegen dich liegt nichts vor.' };
    pay();
    return { ok: true, msg: index === 0 ? 'Verwarngeld bezahlt. Eine Anzeige wird fallen gelassen.' : 'Du hast dich gestellt. Die Fahndung ist beendet.' };
  }
  if (kind === 'prison') {
    if (!ctx.lowerWanted || !ctx.lowerWanted(index === 0 ? 2 : 'all')) return { ok: false, msg: 'Gegen dich liegt nichts vor.' };
    pay();
    return { ok: true, msg: index === 0 ? 'Der Anwalt hat zwei Anzeigen vom Tisch.' : 'Kaution bezahlt. Die Fahndung ist beendet.' };
  }
  if (kind === 'military') {
    const lo = ctx.loadout;
    if (index === 4 || index === 7 || index === 8 || index === 12) {
      const key = index === 4 ? 'tank' : index === 7 ? 'jeep' : index === 12 ? 'armytruck' : 'apc';
      if (!ctx.deliverTank) return { ok: false, msg: 'Der Fuhrpark ist geschlossen.' };
      if (!ctx.deliverTank(key)) return { ok: false, msg: `Kein Platz: Stellplätze belegt oder schon ${ctx.ownedCap ?? MAX_OWNED} eigene Fahrzeuge.` };
      pay();
      return { ok: true, msg: key === 'tank' ? 'Der Kampfpanzer steht vor dem Kommando. G oder Linksklick: Kanone, Maus: Turm.' : key === 'jeep' ? 'Der Militärjeep steht vor dem Kommando.' : key === 'armytruck' ? 'Der Truppentransporter steht vor dem Kommando. Platz für die ganze Truppe, aber kaum Panzerung.' : 'Der Radpanzer steht vor dem Kommando. Fast nichts bringt ihn aus der Ruhe.' };
    }
    if (index >= 14 && index <= 16) {
      const gear = ctx.gear;
      if (!gear) return { ok: false, msg: 'Das Ausrüstungslager ist zu.' };
      if (index === 14) {
        if (gear.nvg) return { ok: false, msg: 'Das Nachtsichtgerät hast du schon.' };
        pay(); gear.nvg = true;
        return { ok: true, msg: 'Nachtsichtgerät ausgegeben. Taste N: ein/aus.' };
      }
      if (index === 15) {
        if (!gear.giveCharges(CHARGES_PACK)) return { ok: false, msg: 'Mehr Sprengladungen kannst du nicht tragen.' };
        pay();
        return { ok: true, msg: 'Zwei Sprengladungen ausgegeben. U: legen, O: zünden (Fernzünder, bis 120 m).' };
      }
      if (!gear.giveSmokes(SMOKES_PACK)) return { ok: false, msg: 'Mehr Rauchgranaten kannst du nicht tragen.' };
      pay();
      return { ok: true, msg: 'Drei Rauchgranaten ausgegeben. L: werfen. Im Rauch sieht dich die Polizei kaum.' };
    }
    if (index === 0) {
      if (stats.armor >= 100) return { ok: false, msg: 'Deine Weste ist noch intakt.' };
      pay(); stats.addArmor(100);
      return { ok: true, msg: 'Kampfweste angelegt.' };
    }
    if (!lo) return { ok: false, msg: 'Das Waffenlager ist zu.' };
    if (index === 11) {
      if (!lo.owned.has('rpg')) { pay(); lo.give('rpg'); lo.select('rpg'); return { ok: true, msg: 'Raketenwerfer ausgegeben (Taste Mausrad/Menü). Feuer frei, auch gegen Hubschrauber und Flugzeuge.' }; }
      if (!lo.addAmmo('rpg', 2)) return { ok: false, msg: 'Mehr Raketen kannst du nicht tragen.' };
      pay();
      return { ok: true, msg: 'Zwei Raketen nachgeladen.' };
    }
    if (index === 6) {
      if (lo.owned.has('lmg')) return { ok: false, msg: 'Das Leichte MG hast du schon.' };
      pay(); lo.give('lmg'); lo.select('lmg');
      return { ok: true, msg: 'Leichtes MG ausgegeben (Taste 0). 75 Schuss im Kasten, Dauerfeuer.' };
    }
    if (index === 5) {
      if (lo.owned.has('sniper')) return { ok: false, msg: 'Das Scharfschützengewehr hast du schon.' };
      pay(); lo.give('sniper'); lo.select('sniper');
      return { ok: true, msg: 'Scharfschützengewehr ausgegeben. Rechtsklick: Zielfernrohr.' };
    }
    if (index === 1) {
      if (lo.owned.has('rifle')) return { ok: false, msg: 'Das Sturmgewehr hast du schon.' };
      pay(); lo.give('rifle'); lo.select('rifle');
      return { ok: true, msg: 'Sturmgewehr ausgegeben.' };
    }
    if (index === 2) {
      if (lo.total('grenade') >= 15) return { ok: false, msg: 'Mehr Granaten kannst du nicht tragen.' };
      pay(); lo.give('grenade', 5);
      return { ok: true, msg: 'Granaten ausgegeben.' };
    }
    if (!lo.addAmmoAll()) return { ok: false, msg: 'Deine Taschen sind voll.' };
    pay();
    return { ok: true, msg: 'Munition aufgefüllt.' };
  }
  if (kind === 'tower') {
    if (index === 0) {
      if (!ctx.clearSky || !ctx.clearSky()) return { ok: false, msg: 'Der Himmel ist schon klar.' };
      pay();
      return { ok: true, msg: 'Der Lotse meldet: Wetterberuhigung folgt.' };
    }
    if (!ctx.setDayTime) return { ok: false, msg: 'Keine Verbindung zum Tower.' };
    pay(); ctx.setDayTime([0, 0.29, 0.5, 0.96][index]);
    return { ok: true, msg: 'Zeit umgestellt.' };
  }
  if (kind === 'fbi2') {
    if (!ctx.tipPackage?.()) return { ok: false, msg: 'In den Akten steht nichts mehr: Du hast alle Päckchen gefunden.' };
    pay();
    return { ok: true, msg: 'Der Ort steht auf deinem Navi. Von mir haben Sie das nicht.' };
  }
  if (kind === 'fbi3' && index === 1) {
    if (stats.armor >= 100) return { ok: false, msg: 'Deine Weste ist noch intakt.' };
    pay(); stats.addArmor(100);
    return { ok: true, msg: 'Weste angelegt. Bitte hier unterschreiben.' };
  }
  if (kind === 'fbi3') {
    if (!ctx.loadout?.addAmmoAll()) return { ok: false, msg: 'Deine Taschen sind voll.' };
    pay();
    return { ok: true, msg: 'Munition ausgehändigt. Das Formular füllt der Verwalter aus.' };
  }
  if (kind === 'armory') {
    const lo = ctx.loadout;
    if (index === 2) {
      if (stats.armor >= 100) return { ok: false, msg: 'Deine Weste ist noch intakt.' };
      pay(); stats.addArmor(100);
      return { ok: true, msg: 'Weste angelegt.' };
    }
    if (!lo) return { ok: false, msg: 'Die Waffenkammer ist zu.' };
    if (index === 0) {
      if (!lo.addAmmoAll()) return { ok: false, msg: 'Deine Taschen sind voll.' };
      pay();
      return { ok: true, msg: 'Munition aufgefüllt.' };
    }
    if (index === 1) {
      if (lo.total('grenade') >= 15) return { ok: false, msg: 'Mehr Granaten kannst du nicht tragen.' };
      pay(); lo.give('grenade', 5);
      return { ok: true, msg: 'Granaten ausgegeben.' };
    }
    if (lo.owned.has('smg')) return { ok: false, msg: 'Die hast du schon. Nimm Munition.' };
    pay(); lo.give('smg'); lo.select('smg');
    return { ok: true, msg: 'Maschinenpistole ausgegeben.' };
  }
  if (kind === 'infirmary') {
    if (index === 2) {
      if (!ctx.lowerWanted || !ctx.lowerWanted(2)) return { ok: false, msg: 'Gegen dich liegt nichts vor.' };
      pay();
      return { ok: true, msg: 'Die Papiere sind gefälscht, aber sie wirken: zwei Sterne weniger.' };
    }
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Dir fehlt nichts.' };
    pay(); stats.heal(index === 0 ? 150 : stats.maxHealth);
    return { ok: true, msg: index === 0 ? 'Verbunden.' : 'Wieder wie neu.' };
  }
  if (kind === 'barracks') {
    if (index === 0) {
      if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Du bist satt und gesund.' };
      pay(); stats.heal(100);
      return { ok: true, msg: 'Eintopf. Schmeckt nach Kaserne, hilft aber.' };
    }
    if (index === 1) {
      pay(); stats.heal(stats.maxHealth);
      if (ctx.setDayTime) ctx.setDayTime(0.29);
      return { ok: true, msg: 'Geschlafen. Es ist Morgen, du bist wieder fit.' };
    }
    if (!ctx.lowerWanted || !ctx.lowerWanted(1)) return { ok: false, msg: 'Gegen dich liegt nichts vor.' };
    pay();
    return { ok: true, msg: 'Der Befehl wirkt: ein Stern weniger.' };
  }
  if (kind === 'hangar') {
    const n = ctx.resetAircraft ? ctx.resetAircraft() : 0;
    if (n <= 0) return { ok: false, msg: 'Alle Maschinen stehen schon an ihrem Platz.' };
    pay();
    return { ok: true, msg: `${n} Maschine${n > 1 ? 'n' : ''} zurückgebracht.` };
  }
  if (kind === 'realtor') {
    if (!ctx.buyEstate) return { ok: false, msg: 'Das Büro ist geschlossen.' };
    return ctx.buyEstate(REALTOR_STOCK[index]);
  }
  if (kind === 'airport') {
    if (!ctx.travel) return { ok: false, msg: 'Kein Flug verfügbar.' };
    pay();
    ctx.travel((['city', 'beach', 'north'] as const)[index]);
    return { ok: true, msg: 'Guten Flug!' };
  }

  if (kind === 'cafe') {
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Du bist topfit, kein Bedarf.' };
    pay();
    stats.heal(index === 0 ? 40 : 90);
    return { ok: true, msg: index === 0 ? 'Ein starker Kaffee. Weiter geht es.' : 'Ein Stück Kuchen. Das tut gut.' };
  }
  if (kind === 'food') {
    if (stats.health >= stats.maxHealth) return { ok: false, msg: 'Du bist topfit, kein Hunger.' };
    pay();
    stats.heal(index === 0 ? 80 : 200);
    return { ok: true, msg: 'Lecker. Gesundheit aufgefüllt.' };
  }
  if (kind === 'gun') {
    if (index === 0) {
      if (stats.armor >= 100) return { ok: false, msg: 'Deine Weste ist noch intakt.' };
      pay();
      stats.addArmor(50);
      return { ok: true, msg: 'Weste angelegt.' };
    }
    if (index === 1) {
      if (stats.rapid) return { ok: false, msg: 'Die Pistole ist schon umgebaut.' };
      pay();
      stats.rapid = true;
      return { ok: true, msg: 'Pistole feuert jetzt schneller.' };
    }
    const lo = ctx.loadout;
    if (!lo) return { ok: false, msg: 'Das Waffenlager ist gerade zu.' };
    if (index >= 2 && index <= 4) {
      const id = (['smg', 'shotgun', 'rifle'] as const)[index - 2];
      if (lo.owned.has(id)) return { ok: false, msg: 'Die hast du schon. Kauf Munition.' };
      pay();
      lo.give(id);
      lo.select(id);
      return { ok: true, msg: 'Gekauft und einsatzbereit (Tasten 1 bis 0 wechseln die Waffe).' };
    }
    if (index === 5) {
      if (lo.total('grenade') >= 15) return { ok: false, msg: 'Mehr Granaten kannst du nicht tragen.' };
      pay();
      lo.give('grenade', 5);
      return { ok: true, msg: 'Granaten gekauft (Taste 7 wählt sie, G wirft).' };
    }
    if (index === 6) {
      if (!lo.addAmmoAll()) return { ok: false, msg: 'Deine Taschen sind voll.' };
      pay();
      return { ok: true, msg: 'Munition aufgefüllt.' };
    }
    if (index === 15) {
      lo.cycle(1); // Aufsätze gibt es für die Waffe in der Hand
      return { ok: true, msg: `${WEAPONS[lo.current].name} liegt auf dem Tresen.` };
    }
    if (index >= 12) {
      const mod = MOD_IDS[index - 12], id = lo.current, name = WEAPONS[id].name;
      if (!MOD_FIT[id].includes(mod)) return { ok: false, msg: `${MOD_NAMES[mod]}: passt nicht auf ${name}.` };
      if (lo.hasMod(id, mod)) return { ok: false, msg: `${name}: ${MOD_NAMES[mod]} ist schon montiert.` };
      pay(); lo.addMod(id, mod);
      const msgs = { silencer: 'Schüsse hört nur noch, wer ganz nah ist.', scope: 'Beim Zielen näher dran und genauer.', mag: `${lo.magSize(id)} Schuss je Magazin.` } as const;
      return { ok: true, msg: `${name}: ${msgs[mod]}` };
    }
    if (index >= 8) {
      const id = (['revolver', 'sniper', 'autoshot', 'dmr'] as const)[index - 8];
      if (lo.owned.has(id)) return { ok: false, msg: 'Die hast du schon. Kauf Munition.' };
      pay(); lo.give(id); lo.select(id);
      const msgs = { revolver: 'Revolver gekauft. Er geht auch aus dem Autofenster.', sniper: 'Scharfschützengewehr gekauft. Rechtsklick blickt durchs Zielfernrohr.', autoshot: 'Kampfschrotflinte gekauft (Taste 8). Zehn Schuss, schnell hintereinander.', dmr: 'Selbstladegewehr gekauft (Taste 9). Rechtsklick zoomt.' } as const;
      return { ok: true, msg: msgs[id] };
    }
    if (lo.bat) return { ok: false, msg: 'Den Schläger hast du schon.' };
    pay();
    lo.bat = true;
    return { ok: true, msg: 'Schläger gekauft: V schlägt jetzt hart zu.' };
  }
  if (index === 0) {
    const r = ctx.repair();
    if (r === 'none') return { ok: false, msg: 'Du hast keinen Wagen hier.' };
    if (r === 'full') return { ok: false, msg: 'Dein Wagen ist unbeschädigt.' };
    if (r === 'wrecked') return { ok: false, msg: 'Totalschaden. Da hilft nur ein neuer Wagen.' };
    pay();
    return { ok: true, msg: 'Wagen repariert.' };
  }
  if (!ctx.recolor()) return { ok: false, msg: 'Du hast keinen Wagen hier.' };
  pay();
  return { ok: true, msg: 'Neue Farbe, neues Kennzeichen. Nach dem Wagen sucht jetzt keiner mehr.' };
}
