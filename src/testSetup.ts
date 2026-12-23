// Wildnis-Chunks werden im Spiel nachgeladen; die Tests brauchen sie sofort.
import './world/wild';
// Figurenmodelle: im Spiel per fetch, in den Tests direkt aus der Datei.
import figures from './npc/figures.bin?inline';
import cars from './vehicles/cars.bin?inline';
import service from './vehicles/service.bin?inline';
import military from './vehicles/military.bin?inline';
import animals from './world/animals.bin?inline';
import nature from './world/nature.bin?inline';
import street from './world/street.bin?inline';
import furnishing from './world/furnishing.bin?inline';
import tram from './trains/tram.bin?inline';
import train from './trains/zug.bin?inline';
import trees from './world/trees.bin?inline';
import weapons from './combat/weapons.bin?inline';
import { setWeaponData } from './combat/weaponData';
import { setTreeData } from './world/treeData';
import { setCarData } from './vehicles/carData';
import { setFigureData } from './npc/figureData';

setFigureData(Uint8Array.from(atob(figures.slice(figures.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer);
setWeaponData(Uint8Array.from(atob(weapons.slice(weapons.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer);
setTreeData(Uint8Array.from(atob(trees.slice(trees.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer);
for (const file of [cars, service, military, animals, nature, street, furnishing, tram, train]) setCarData(Uint8Array.from(atob(file.slice(file.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer);
