// Modul mit top-level await: main.ts läuft erst weiter, wenn die Baummodelle da sind.
import { loadTrees } from './treeData';

await loadTrees();
