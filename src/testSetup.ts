// Wildnis-Chunks werden im Spiel nachgeladen; die Tests brauchen sie sofort.
import './world/wild';
// Figurenmodelle: im Spiel per fetch, in den Tests direkt aus der Datei.
import figures from './npc/figures.bin?inline';
import { setFigureData } from './npc/figureData';

setFigureData(Uint8Array.from(atob(figures.slice(figures.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer);
