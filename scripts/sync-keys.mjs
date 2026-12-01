// Schreibt die Tastenliste aus src/ui/keyHelp.ts in index.html (#help) und README.md (Abschnitt Steuerung).
// Aufruf: npm run docs:keys (Node 22.18 oder neuer, lädt die TypeScript-Datei direkt)
import fs from 'node:fs';
import { KEY_HELP, helpHtml, keysMarkdown, README_KEYS_START, README_KEYS_END } from '../src/ui/keyHelp.ts';

const root = new URL('../', import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, root), 'utf8');
const write = (f, t) => fs.writeFileSync(new URL(f, root), t);

// index.html: Inhalt von <div id="help" ...>…</div>
let html = read('index.html');
const m = /(<div id="help"[^>]*>)(.*?)(<\/div>)/s.exec(html);
if (!m) throw new Error('#help in index.html nicht gefunden');
html = html.replace(m[0], `${m[1]}${helpHtml(KEY_HELP)}${m[3]}`);
write('index.html', html);

// README.md: Block zwischen den Markierungen; beim ersten Lauf den alten Fließtext unter „## Steuerung“ ersetzen
let readme = read('README.md');
const block = `${README_KEYS_START}\n${keysMarkdown(KEY_HELP)}\n${README_KEYS_END}`;
if (readme.includes(README_KEYS_START)) {
  const s = readme.indexOf(README_KEYS_START), e = readme.indexOf(README_KEYS_END) + README_KEYS_END.length;
  readme = readme.slice(0, s) + block + readme.slice(e);
} else {
  const h = readme.indexOf('## Steuerung\n');
  if (h < 0) throw new Error('Abschnitt Steuerung im README nicht gefunden');
  const start = h + '## Steuerung\n'.length, end = readme.indexOf('\n## ', start);
  readme = readme.slice(0, start) + block + '\n\nBuchstabentasten lassen sich im Pausenmenü unter Einstellungen > Tastenbelegung ändern (gespeichert im Browser). Hinweise im Spiel (z. B. „E: Läden“) zeigen die belegte Taste, die Hilfe die Standardtasten.\n' + readme.slice(end);
}
write('README.md', readme);
console.log('Tastenliste aktualisiert: index.html, README.md');
