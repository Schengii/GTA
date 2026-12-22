// Wildnis-Chunks werden im Spiel nachgeladen; die Tests brauchen sie sofort.
import './world/wild';
// Figurenmodelle: im Spiel per fetch, in den Tests direkt aus der Datei.
import figures from './npc/figures.bin?inline';
import cars from './vehicles/cars.bin?inline';
import trees from './world/trees.bin?inline';
import { setTreeData } from './world/treeData';
import { setCarData } from './vehicles/carData';
import { setFigureData } from './npc/figureData';

setFigureData(Uint8Array.from(atob(figures.slice(figures.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer);
setTreeData(Uint8Array.from(atob(trees.slice(trees.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer);
setCarData(Uint8Array.from(atob(cars.slice(cars.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer);
