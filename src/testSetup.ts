// Wildnis-Chunks werden im Spiel nachgeladen; die Tests brauchen sie sofort.
import './world/wild';
import './world/cityBuild';
import { setWeaponData } from './combat/weaponData';
import { setTreeData } from './world/treeData';
import { setCarData } from './vehicles/carData';
import { setFigureData } from './npc/figureData';

// Modelle: im Spiel per fetch, in den Tests direkt von der Platte (`?inline` von Vite dauerte je Testdatei Sekunden).
const fs = (globalThis as unknown as { process: { getBuiltinModule(n: string): { readFileSync(p: string): Uint8Array } } }).process.getBuiltinModule('node:fs');
const read = (file: string) => Uint8Array.from(fs.readFileSync(`src/${file}.bin`)).buffer as ArrayBuffer;

setFigureData(read('npc/figures'));
setWeaponData(read('combat/weapons'));
setTreeData(read('world/trees'));
for (const file of ['vehicles/cars', 'vehicles/service', 'vehicles/military', 'vehicles/rescueheli', 'vehicles/cockpit/bus', 'vehicles/cockpit/cabrio', 'vehicles/cockpit/fahrer', 'vehicles/cockpit/feuerwehr', 'vehicles/cockpit/gelaendewagen', 'vehicles/cockpit/kleinwagen', 'vehicles/cockpit/kombi', 'vehicles/cockpit/leichenwagen', 'vehicles/cockpit/limousine', 'vehicles/cockpit/lkw', 'vehicles/cockpit/militaer', 'vehicles/cockpit/muell', 'vehicles/cockpit/muscle', 'vehicles/cockpit/pickup', 'vehicles/cockpit/polizeibus', 'vehicles/cockpit/rettung', 'vehicles/cockpit/sport', 'vehicles/cockpit/streife', 'vehicles/cockpit/stretch', 'vehicles/cockpit/taxi', 'vehicles/cockpit/transporter', 'vehicles/cockpit/wohnmobil', 'world/animals', 'world/nature', 'world/street', 'bonn/strasse', 'bonn/freizeit', 'bonn/friedhof', 'bonn/parken', 'bonn/strassenbild', 'bonn/halte', 'bonn/bushof', 'bonn/steg', 'bonn/stadion', 'bonn/gross', 'bonn/skyline', 'bonn/innenstadt', 'bonn/suedstadt', 'bonn/bundesviertel', 'bonn/godesberg', 'bonn/beuel', 'bonn/west', 'bonn/siebengebirge', 'bonn/strom', 'bonn/faehren', 'bonn/ubahn', 'world/park', 'world/market', 'world/walk', 'world/furnishing', 'world/shopfit', 'world/bonnshops', 'world/duty', 'world/rooms', 'world/prison', 'world/shell', 'world/sights', 'world/plant', 'world/apron', 'world/yard', 'world/facade', 'world/special', 'world/country', 'world/stops', 'world/sites', 'trains/tram', 'trains/zug', 'trains/gates', 'world/shore', 'traffic/gear', 'traffic/tow', 'gameplay/items', 'world/deck', 'world/rest', 'world/highway', 'world/beach', 'world/ships', 'bonn/markt', 'bonn/schloss', 'bonn/bund', 'bonn/aue', 'bonn/mal', 'bonn/zoll', 'bonn/bruecken', 'bonn/aussen', 'bonn/fassaden', 'bonn/wohnhaus', 'bonn/laeden', 'bonn/garten']) setCarData(read(file));
