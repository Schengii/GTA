// Fasst die Zeilen „LAUF {…}“ aller Arbeitsprozesse von `npm run measure:dispatch` zusammen (Standardeingabe).
let text = '';
for await (const part of process.stdin) text += part;
const runs = text.split('\n').filter((l) => l.startsWith('LAUF ')).map((l) => JSON.parse(l.slice(5)));
const at = runs.filter((r) => r.arrival !== null).map((r) => r.arrival).sort((a, b) => a - b), q = (p) => at[Math.floor(p * (at.length - 1))]?.toFixed(1);
const jumped = runs.filter((r) => r.jumps > 0);
console.log(`Feuerwehr: ${runs.length} Läufe, ${at.length} angekommen, Median ${q(0.5)} s, P90 ${q(0.9)} s, Maximum ${q(1)} s, mit Sprung ${jumped.length} (${((100 * jumped.length) / runs.length).toFixed(1)} %)`);
console.log(jumped.map((r) => `${r.seed} ${r.spot} ${r.arrival?.toFixed(1)}`).join(' | '));
