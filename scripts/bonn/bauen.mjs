/**
 * Die ganze Baukette für Bonn in der richtigen Reihenfolge, mit Zeit je Schritt:
 *   node --no-warnings scripts/bonn/bauen.mjs <Datenordner> [--port=5173] [--ab=<Schritt>] [cx0,cz0,cx1,cz1[;…]]
 * Kacheln → Nacharbeit → Orte → Garagen → Spurprüfung → Karte → Stellplätze → Busse, Dienstwagen und Fernbild gleichzeitig. Mit Ausschnitt entstehen nur dessen Kacheln neu, alles
 * Weitere läuft trotzdem, weil es über Kachelgrenzen reicht. Die Spurprüfung braucht einen Dev-Server auf dieses Verzeichnis (`--port`), sie prüft nur die Umgebung geänderter Kacheln;
 * ohne Server entfällt sie mit Hinweis. Kacheln mit unverändertem Inhalt behalten am Ende die Datei aus Git, eingecheckt wird also nur, was sich wirklich geändert hat.
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import { entpackt, lies } from './datei.mjs';

const args = process.argv.slice(2), wert = (n) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1], [dir, ausschnitt] = args.filter((a) => !a.startsWith('--')), port = wert('port'), ab = wert('ab'), ORT = 'public/bonn/';
if (!dir || !fs.existsSync(`${dir}/daten.v8`)) { console.log('Datenordner mit daten.v8 fehlt (siehe sammeln.mjs)'); process.exit(1); }
const zeiten = [], t0 = Date.now(), SPERREN = 'scripts/bonn/gesperrt.json';
let los = !ab;
/** Ein Schritt als eigener Prozess; ausgegeben wird nur das Ende, bei einem Fehler alles. */
const lauf = (name, ...rest) => new Promise((ok, bad) => {
  if (!los && name !== ab) return ok(); los = true; const t = Date.now(), p = spawn(process.execPath, ['--no-warnings', '--max-old-space-size=8000', `scripts/bonn/${name}.mjs`, ...rest]); let aus = '';
  p.stdout.on('data', (d) => (aus += d)); p.stderr.on('data', (d) => (aus += d));
  p.on('close', (c) => { const s = (Date.now() - t) / 1000; zeiten.push([name, s]); if (c) { console.log(aus); return bad(Error(`${name} ist gescheitert (${c})`)); } console.log(`== ${name}${rest.at(-1) === 'karte' ? ' karte' : ''}: ${s.toFixed(1)} s\n${aus.trim().split('\n').slice(-2).map((l) => `   ${l.slice(0, 260)}`).join('\n')}`); ok(); });
});
/** Stand aus Git: Name → Bytes. */
function ausGit() {
  const l = execFileSync('git', ['ls-tree', '-r', 'HEAD', ORT], { maxBuffer: 1e8 }).toString().trim().split('\n').filter(Boolean).map((z) => { const [k, f] = z.split('\t'); return [f, k.split(' ')[2]]; });
  const b = execFileSync('git', ['cat-file', '--batch'], { input: l.map((q) => q[1]).join('\n') + '\n', maxBuffer: 2e9 }), aus = new Map(); let i = 0;
  for (const [f] of l) { const e = b.indexOf(10, i), n = +b.toString('latin1', i, e).split(' ')[2]; aus.set(f, b.subarray(e + 1, e + 1 + n)); i = e + n + 2; } return aus;
}
const git = ausGit(), alle = () => fs.readdirSync(ORT, { recursive: true }).map((f) => ORT + String(f).replaceAll('\\', '/')).filter((f) => f.endsWith('.bin'));
const anders = () => alle().filter((f) => { const g = git.get(f); return !g || !entpackt(g).equals(lies(f)); });

await lauf('kacheln', dir, ...(ausschnitt ? [ausschnitt] : []));
// Die Nacharbeiten wirken aufeinander (geglättete Fahrbahn, neuer Rand, neues Geländer): wiederholen, bis kaum noch eine Kachel dazukommt
const seit = (t) => fs.readdirSync(ORT).filter((n) => n.endsWith('.bin') && fs.statSync(ORT + n).mtimeMs > t).length;
for (let runde = 0; runde < 3; runde++) {
  let t = 0; for (const n of ['fahrbahnglatt', 'durchlass', 'wegluecken', 'anschluss', 'bahnbruecken', 'anschluss']) { t ||= Date.now(); await lauf(n); }
  const n = seit(t); console.log(`-- Runde ${runde + 1}: ${n} Kacheln geändert`); if (n < 5) break;
}
await lauf('orte', dir); await lauf('garagen');
// Spuren mit Hindernissen: nur rings um geänderte Kacheln; die Karte entsteht nur neu, wenn sich dabei etwas ergibt
const kacheln = anders().map((f) => /\/(-?\d+)_(-?\d+)\.bin$/.exec(f)).filter((m) => m && !m.input.includes('/fern/')).map((m) => [+m[1], +m[2]]), vor = fs.readFileSync(SPERREN, 'utf8');
if (kacheln.length && port) await lauf('sperren', port, ...(kacheln.length > 500 ? [] : [kacheln.map(([x, z]) => [x * 248, z * 248, (x + 1) * 248, (z + 1) * 248].join(',')).join(';'), 'schreiben'])); // sonst alles, auch weil Windows die Befehlszeile begrenzt
else if (kacheln.length) console.log(`!! ${kacheln.length} Kacheln geändert, Spurprüfung ausgelassen: mit --port=<Dev-Server> --ab=sperren nachholen`);
if (ausschnitt || fs.readFileSync(SPERREN, 'utf8') !== vor) await lauf('kacheln', dir, 'karte');
await lauf('stellfrei'); await Promise.all([lauf('busse', dir), lauf('dienst', dir), lauf('fern')]);
let zurueck = 0, neu = 0, bytes = 0; for (const f of alle()) { const g = git.get(f), b = fs.readFileSync(f); if (g && entpackt(g).equals(entpackt(b))) { if (!g.equals(b)) { fs.writeFileSync(f, g); zurueck++; } } else { neu++; bytes += b.length; } }
console.log(`\n${neu} Dateien geändert (${(bytes / 1e6).toFixed(1)} MB), ${zurueck} unveränderte aus Git behalten, zusammen ${((Date.now() - t0) / 1000).toFixed(0)} s: ${zeiten.map(([n, s]) => `${n} ${s.toFixed(0)}`).join(', ')}`);
