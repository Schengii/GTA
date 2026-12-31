// Messlauf (kein Test): Wo bleiben Einsatzwagen in Bonn hängen? node scripts/einsatz-haenger.mjs <Port> [Orte=8] [Saat=1] [bruecke|abseits|jagd|dienst]
// Je Ort fahren vier Wagen mit `spawnOnRoad` an wie im Spiel; gemeldet wird jeder Halt über 6 s abseits des Ziels, mit Grund und Hindernis.
import { launchBrowser } from './lib/browser.mjs';
const [, , port = '5173', orte = '8', saat = '1', art = ''] = process.argv;
const br = await launchBrowser({ gpu: false }), page = await br.newPage({ viewport: { width: 640, height: 360 } }); page.on('pageerror', (e) => console.log('FEHLER', e.message));
await page.goto(`http://localhost:${port}/?seed=${saat}&manual&norender`); await page.waitForFunction(() => !!window.__game, null, { timeout: 90000 });
const r = await page.evaluate(async ([orte, saat, art]) => {
  const g = window.__game, warte = (ms) => new Promise((ok) => setTimeout(ok, ms)); g.ui.start(); g.step(0.05); g.ui.setTestMode(true); await g.bonn.arrive(-9465, 232); for (let i = 0; i < 400 && !g.bonn.traffic; i++) { g.step(0.05); await warte(25); }
  const { Vehicle, VEHICLE_SPECS: S } = await import('/src/vehicles/vehicle.ts'), { bonnTown } = await import('/src/bonn/region.ts'), { driveRoute } = await import('/src/traffic/autodrive.ts'), { spawnOnRoad } = await import('/src/traffic/responder.ts'), { drivers } = await import('/src/traffic/pathDriver.ts');
  const { POLICE_SPEC } = await import('/src/npc/police.ts'); const T = g.bonn.traffic, net = T.roads, G = net.graph, aus = []; let z = saat * 7919; const zuf = () => ((z = (z * 48271) % 2147483647) / 2147483647);
  const gut = G.edges.map((e, i) => i).filter((i) => net.good[i * 2] && G.edges[i].len > 25 && G.ways[G.edges[i].way].cls <= 5 && !(G.ways[G.edges[i].way].flags & 0)), brk = gut.filter((i) => net.way(i * 2).flags & 2);
  const liste = art === 'bruecke' || art === 'jagd' ? brk : gut, zeiten = []; let gefahren = 0;
  /** Dienste des Spiels selbst: Klemmzeit = wird gefahren, steht aber, je Wagen summiert. */
  const echt = async (o, p) => {
    const klemm = new Map(); g.wanted.clear(); g.police.clear();
    if (art === 'dienst') { const q = g.pedestrians.peds.filter((k) => k.state !== 'down').sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; if (q) { q.x = p.x + 3; q.z = p.z; q.state = 'down'; q.injured = true; q.hp = 5; } const r = net.at(liste[0] * 2, 5), w = new Vehicle(S.sedan, p.x, p.z + 7, 0); w.sync(); T.scene.add(w.group); g.vehicles.push(w); w.damage?.(1e4); w.wrecked = true; void r; }
    for (let i = 0; i < 1800; i++) {
      g.stats.health = 200; g.police.arrestTimer = 0; if (art === 'jagd') { g.wanted.atLeast(60); g.wanted.unseen = 0; } g.player.position.x = p.x; g.player.position.z = p.z; g.step(0.05); if (i % 25 === 0) await warte(1);
      for (const v of g.vehicles) { if (!v.careful && !g.police.cops.some((c) => c.vehicle === v)) continue; const A = drivers.get(v), d = Math.hypot(v.x - p.x, v.z - p.z); let k = klemm.get(v); if (!k) klemm.set(v, (k = { t: 0, max: 0, jetzt: 0, x: 0, z: 0, d: 0, y: 0, name: v.spec.name, why: '', vor: '' })); const faehrt = !!A && 'alter' in A && A.alter !== k.alter; k.alter = A?.alter; if (v.speed < 0.4 && faehrt && !A.da && d > 16) { k.t += 0.05; k.jetzt += 0.05; if (k.jetzt > k.max) { k.max = k.jetzt; k.x = Math.round(v.x); k.z = Math.round(v.z); k.y = +v.group.position.y.toFixed(1); k.d = Math.round(d); k.why = A.why; const b = A.blocker ?? A.leader; k.vor = b ? b.spec.name + (b.wrecked ? ' Wrack' : b.anchored ? ' fest' : '') : A.obst ? 'fest' : '-'; k.n = A.stuckCount; k.rest = +(A.ende - A.s).toFixed(1); k.will = +A.desiredNow.toFixed(1); k.kehre = +A.kehreT.toFixed(1); k.halt = A.holdNow; k.quer = +A.quer.toFixed(0); k.str = A.route?.legs[0] ? net.way(A.route.legs[0].lane).name + '/' + net.way(A.route.legs[0].lane).flags : ''; } } else if (v.speed > 1.5) k.jetzt = 0; }
    }
    gefahren += klemm.size; for (const k of klemm.values()) if (k.max > 4) aus.push({ ort: [Math.round(p.x), Math.round(p.z)], klemmt: +k.max.toFixed(1), ...k, t: +k.t.toFixed(1), alter: undefined, max: undefined, jetzt: undefined }); else zeiten.push(k.t);
    for (const v of [...g.vehicles]) if (v.careful) { v.group.removeFromParent(); g.vehicles.splice(g.vehicles.indexOf(v), 1); } g.wanted.clear(); g.police.clear();
  };
  for (let o = 0; o < orte; o++) {
    const e = liste[Math.floor(zuf() * liste.length)], p0 = net.at(e * 2, G.edges[e].len / 2), q0 = 25 + zuf() * 45, p = art === 'bruecke' || !art ? p0 : { x: p0.x - p0.tz * q0, z: p0.z + p0.tx * q0 }; if (art !== 'bruecke' && g.city.pushOutCircle(p.x, p.z, 1, 0)) { o--; continue; } if (Math.hypot(p.x + 9000, p.z - 1500) > 7000) { o--; continue; }
    await g.bonn.arrive(p.x, p.z); g.tp(p.x, p.z); for (let i = 0; i < 40; i++) { g.step(0.05); await warte(8); }
    if (art === 'jagd' || art === 'dienst') { await echt(o, p); continue; }
    const wagen = []; for (const [spec, weite] of [[S.ambulance, [70, 100]], [S.firetruck, [70, 100]], [POLICE_SPEC, [110, 170]], [S.ambulance, [150, 230]]]) { const k = spawnOnRoad(T.scene, g.vehicles, spec, p.x, p.z, p.x, p.z, undefined, weite); if (k) wagen.push({ v: k.v, st: k, t: 0, steht: 0, da: false, start: [Math.round(k.v.x), Math.round(k.v.z)] }); }
    for (let i = 0; i < 1800 && wagen.some((w) => !w.da); i++) {
      g.player.position.x = p.x; g.player.position.z = p.z; g.step(0.05); g.wanted.clear();
      for (const w of wagen) { if (w.da) continue; const d = driveRoute(w.v, w.st, p.x, p.z, 12, 0.05, g.city); w.t += 0.05; if (d <= 12.5) { w.da = true; zeiten.push(w.t); continue; }
        if (w.v.speed < 0.4) { w.steht += 0.05; if (w.steht > 6 && !w.gemeldet) { const f = w.v.__f ?? null, A = drivers.get(w.v), b = A?.blocker ?? A?.leader; w.gemeldet = { ort: o, wagen: w.v.spec.name, x: +w.v.x.toFixed(1), z: +w.v.z.toFixed(1), y: +w.v.group.position.y.toFixed(1), ziel: Math.round(d), strasse: net.way(A.route.legs[0].lane).name, flags: net.way(A.route.legs[0].lane).flags, why: A.why, want: +A.desiredNow.toFixed(1), vor: b ? `${b.spec.name} ${b.wrecked ? 'Wrack' : b.anchored ? 'fest' : b.aiControlled ? 'KI ' + drivers.get(b)?.why : 'steht'}` : A.obst ? 'fest' : '-', n: A.stuckCount }; aus.push(w.gemeldet); } if (w.gemeldet) w.gemeldet.dauer = +w.steht.toFixed(0); } else if (w.v.speed > 2) { w.steht = 0; w.gemeldet = null; } }
      if (i % 25 === 0) await warte(1);
    }
    gefahren += wagen.length; for (const w of wagen) { if (!w.da) aus.push({ ort: o, nieDa: w.v.spec.name, start: w.start, x: Math.round(w.v.x), z: Math.round(w.v.z), ziel: [Math.round(p.x), Math.round(p.z)], strasse: net.way(e * 2).name, flags: net.way(e * 2).flags, weg: Math.round((drivers.get(w.v)?.ende ?? 0) - (drivers.get(w.v)?.s ?? 0)) }); w.v.group.removeFromParent(); const k = g.vehicles.indexOf(w.v); if (k >= 0) g.vehicles.splice(k, 1); }
  }
  zeiten.sort((a, b) => a - b); return { gefahren, da: zeiten.length, median: zeiten[zeiten.length >> 1]?.toFixed(0), langsam: zeiten.at(-1)?.toFixed(0), aus };
}, [+orte, +saat, art]);
console.log(`${r.da} von ${r.gefahren} angekommen, Median ${r.median} s, längste ${r.langsam} s, ${r.aus.length} Meldungen`); for (const a of r.aus) console.log(JSON.stringify(a)); await br.close();
