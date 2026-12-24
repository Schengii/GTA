// Modul mit top-level await: main.ts läuft erst weiter, wenn Figuren, Wagen, Bäume und Waffen da sind.
// Ein einziges Modul für alle: Je ein eigenes `await` liefe im gebündelten Spiel nacheinander statt gleichzeitig.
import { loadWeapons } from './combat/weaponData';
import { loadFigures } from './npc/figureData';
import { loadCars } from './vehicles/carData';
import { loadTrees } from './world/treeData';

await Promise.all([loadFigures(), loadCars(), loadTrees(), loadWeapons()]);
