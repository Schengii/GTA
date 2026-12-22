/** Erzeugt Chunk-Daten außerhalb des Hauptprogramms: Ein Chunk braucht 30 bis 100 ms, das wäre im Spiel ein Ruckler. */
import { generateChunk } from './city';
import './wild'; // meldet sich selbst an, sonst blieben Wildnis-Chunks leer
import { propertyFloors } from '../gameplay/home';
import { terrainGrid } from './terrainGrid';
import { briefOf, farData, type FeedOrder } from './farData';

const port = self as unknown as { onmessage: ((e: MessageEvent<FeedOrder>) => void) | null; postMessage(d: unknown, move: Transferable[]): void };
port.onmessage = (e) => {
  const { id, kind, cx, cz, floors } = e.data;
  Object.assign(propertyFloors, floors); // Aufstockungen der eigenen Häuser, sonst hätte das Haus die falsche Höhe
  const d = generateChunk(cx, cz);
  if (kind === 'chunk' && d.kind === 'wild') d.ground = terrainGrid(cx, cz); // Geländenetz gleich mit
  port.postMessage({ id, data: kind === 'chunk' ? d : kind === 'far' ? farData(d) : briefOf(d) }, d.ground ? [d.ground.pos.buffer, d.ground.nor.buffer, d.ground.col.buffer, d.ground.road.buffer, d.ground.idx.buffer] : []);
};
