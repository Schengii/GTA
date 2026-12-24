import { describe, expect, it } from 'vitest';

/**
 * Wächter gegen HTML-Einschleusung: Jede Einsetzung `${…}` in einer Zeile mit HTML-Tag (in Dateien, die
 * `innerHTML` setzen oder `…Html(` bauen) muss `esc(…)` nutzen, offensichtlich harmlos sein (Zahl, Ternär
 * aus festen Texten, enthält selbst `esc(`) oder hier geprüft eingetragen sein. Neue Fundstelle: prüfen,
 * ob der Wert vom Spieler oder aus dem Spielstand kommen kann; dann `esc`, sonst hier mit Grund eintragen.
 */
const REVIEWED: Record<string, string[]> = {
  'ui/hud.ts': ["'★'.repeat(5 - n)"], // Zahl (Fahndungssterne)
  // feste Tabelle KEY_HELP; Tastenbeschriftungen lässt keyLabel nur als einzelnen Buchstaben durch
  'ui/keyHelp.ts': ['x.g', 'k.keys', 'k.action', 'x.items.map((k) => fillKeys(k.text ?? `${k.keys} ${k.action}`, label)).join(\', \')'],
  'ui/menus.ts': [
    'html', // render(): Aufrufer liefern fertiges, escaptes HTML
    'msg', // Tastenbelegung: schon mit esc gebaut
    'r.key', 'r.code', // feste Schlüssel der Einstellungen bzw. KeyboardEvent.code-Werte aus der Belegungstabelle
  ],
  'ui/phone.ts': [
    'ICONS[k][0]', 'ICONS[k][1]', 'ICONS[k][2]', 'ICONS.sms[0]', "icon(it.icon ?? 'more')", "v.icon ? icon(v.icon) : ''", 'look.wallpaper()', // feste Symbole, Farben und Hintergründe
    'orb', 'wet ? Array.from({ length: drops }, (_, i) => `<path d="M${22 + i * 7} 50l-3 8" stroke="#9fd4ff" stroke-width="3" stroke-linecap="round"/>`).join(\'\') : \'\'', // Wetterbild aus festen Teilen
    "w.dust > 0.4 ? '#d9b27a' : '#e4ebf2'", '22 + i * 7', 'skyBack(h.state)', 'skyIcon(h.state)', "e.amount > 0 ? ' in' : ''", "e.amount > 0 ? '+' : '−'",
    '(pct / 100) * 19', "pct > 20 ? '#fff' : '#ff5a46'", 'it.badge', 'Math.round(it.bar * 100)', 'barColor(it.bar)', // Zahlen und Farben daraus
    "v.hero ? heroHtml(v.hero) : ''", 'bar', 'body', // oben schon mit esc gebaut
  ],
  'ui/shopMenu.ts': ['label', 'right', 'maxKey', "lines.join('')"], // item(): Aufrufer escapen Bezeichnungen, Preise sind Zahlen; die Zeilen kommen fertig aus item()
  'ui/weaponMenu.ts': ['id', 'has ? ammo : \'nicht im Besitz\'', 'weaponIcon(id)'], // WeaponId, Munitionszahlen, festes SVG aus ui/weaponIcons.ts
};

/**
 * Quelltext aller Module unter src (ohne Tests), Schlüssel relativ zu src.
 * Bewusst über fs statt `import.meta.glob('?raw')`: als Modul geladen gälten alle Dateien für die
 * Coverage als getestet und zählten mit 0 Zeilen (main.ts fehlte so im Bericht, die Schwelle griff nicht).
 */
type Fs = { readFileSync(p: string, enc: 'utf8'): string; readdirSync(p: string, o: { recursive: true }): string[] };
const fs = (globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }).process.getBuiltinModule('node:fs') as Fs;
const SOURCES: Record<string, string> = Object.fromEntries(
  fs.readdirSync('src', { recursive: true }).map((p) => p.replace(/\\/g, '/'))
    .filter((p) => p.endsWith('.ts') && !p.endsWith('.test.ts'))
    .map((p) => [p, fs.readFileSync(`src/${p}`, 'utf8')]));

/** Inhalte aller `${…}` einer Zeile (verschachtelte Klammern berücksichtigt). */
function interpolations(line: string): string[] {
  const out: string[] = [];
  for (let i = line.indexOf('${'); i >= 0; i = line.indexOf('${', i + 2)) {
    let depth = 1, j = i + 2;
    while (j < line.length && depth > 0) { if (line[j] === '{') depth++; else if (line[j] === '}') depth--; j++; }
    out.push(line.slice(i + 2, j - 1).trim());
  }
  return out;
}

// Feste Texte oder Vorlagen; deren innere `${…}` prüft interpolations() ohnehin einzeln.
const literal = String.raw`(?:'[^']*'|"[^"]*"|\`[^\`]*\`)`;
const SAFE = [
  /^esc\(/, // escapt
  /esc\(/, // Baustein, der selbst escapt (map über Zeilen)
  new RegExp(String.raw`^[\w.!=&|() ]+ \? ${literal} : ${literal}$`), // Ternär aus Texten
  /^(i|n|[\w.]+ \+ 1|[\w.]+\.length)$/, // Zähler und Längen
  /^money\([\w.]+\)$/, // Geldbetrag: nur $, Ziffern und Punkte
];

function findUnreviewed() {
  const found: Record<string, string[]> = {};
  const used = new Set<string>();
  for (const [rel, src] of Object.entries(SOURCES)) {
    if (!/innerHTML|Html\(/.test(src)) continue;
    for (const line of src.split('\n')) {
      if (!/<[a-z]/.test(line)) continue;
      for (const e of interpolations(line)) {
        if (SAFE.some((re) => re.test(e))) continue;
        if ((REVIEWED[rel] ?? []).includes(e)) { used.add(rel + ' ' + e); continue; }
        (found[rel] ??= []).push(e);
      }
    }
  }
  const stale = Object.entries(REVIEWED).flatMap(([f, list]) => list.filter((e) => !used.has(f + ' ' + e)).map((e) => f + ' ' + e));
  return { found, stale };
}

describe('Escaping in HTML-Bausteinen', () => {
  it('keine ungeprüfte Einsetzung ohne esc()', () => {
    const { found, stale } = findUnreviewed();
    expect(found).toEqual({});
    expect(stale).toEqual([]); // Eintrag in REVIEWED kommt nicht mehr vor: entfernen
  });

  it('liest die Quellen (main.ts und ui/menus.ts dabei)', () => {
    expect(SOURCES['main.ts']).toContain('innerHTML');
    expect(SOURCES['ui/menus.ts']).toContain('innerHTML');
  });

  it('Wächter erkennt eine neue, nicht escapte Einsetzung', () => {
    expect(interpolations('el.innerHTML = `<b>${name}</b><i>${esc(x)}</i>`')).toEqual(['name', 'esc(x)']);
    const e = 'name';
    expect(SAFE.some((re) => re.test(e))).toBe(false);
  });
});
