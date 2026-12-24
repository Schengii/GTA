/** Rechnet Chunks außerhalb des Hauptprogramms (`chunkFeed.ts`): Einer braucht 10 bis 100 ms, das wäre im Spiel ein Ruckler. */
import { generateChunk } from './city';
import { farData } from './farData';
import { propertyFloors } from '../gameplay/home';
import { terrainNet } from './terrainNet';
import type { FeedOrder } from './chunkFeed';
import './wild'; // trägt die Wildnis ein

const port = self as unknown as { onmessage: ((e: MessageEvent<FeedOrder>) => void) | null; postMessage(d: unknown): void };
port.onmessage = (e) => {
  const [key, kind, cx, cz, floors] = e.data;
  Object.assign(propertyFloors, floors); // Spielstand: aufgestockte eigene Häuser
  const d = generateChunk(cx, cz);
  if (kind === 'all' && d.kind === 'wild') d.net = terrainNet(cx, cz);
  port.postMessage([key, kind === 'all' ? d : kind === 'far' ? farData(d) : d.busStops]);
};
