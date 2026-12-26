// Bericht der CI: fehlgeschlagene und wackelige Szenarien aus test-results/results.json als Hinweise am Lauf (auch ohne Anmeldung lesbar).
// Aufruf: node scripts/ci-bericht.mjs <Teil, z. B. 4/6>
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

const datei = 'test-results/results.json', teil = process.argv[2] ?? '';
if (!existsSync(datei)) { console.log('kein Bericht'); process.exit(0); }
const bericht = JSON.parse(readFileSync(datei, 'utf8')), zeilen = [`### E2E Teil ${teil}`, `- bestanden: ${bericht.stats.expected}`, `- wackelig: ${bericht.stats.flaky}`, `- fehlgeschlagen: ${bericht.stats.unexpected}`];
/** Farbcodes weg; Prozent, Umbruch usw. so, wie die Hinweiszeilen von GitHub es verlangen. */
const sauber = (s) => s.replace(/\u001b\[[0-9;]*m/g, '').slice(0, 1500).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
function lauf(suite) {
  for (const s of suite.suites ?? []) lauf(s);
  for (const spec of suite.specs ?? []) for (const t of spec.tests) {
    if (t.status !== 'unexpected' && t.status !== 'flaky') continue;
    const fehler = t.results.map((r) => r.error?.message).find(Boolean) ?? 'ohne Meldung', art = t.status === 'flaky' ? 'warning' : 'error';
    console.log(`::${art} file=e2e/${spec.file},line=${spec.line}::${sauber(`${spec.title}${t.status === 'flaky' ? ' (erst im zweiten Versuch bestanden)' : ''}\n${fehler}`)}`);
    zeilen.push(`- ${t.status === 'flaky' ? 'wackelig' : 'fehlgeschlagen'}: ${spec.title}`);
  }
}
for (const s of bericht.suites ?? []) lauf(s);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, zeilen.join('\n') + '\n');
