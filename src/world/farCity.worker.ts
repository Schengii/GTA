/** Erzeugt Stadt-Chunks für die Fernstadt außerhalb des Hauptprogramms: Ein Chunk braucht 30 bis 100 ms, das wäre im Spiel ein Ruckler. */
import { generateChunk } from './city';
import { farData } from './farData';

const port = self as unknown as { onmessage: ((e: MessageEvent<[number, number]>) => void) | null; postMessage(d: unknown): void };
port.onmessage = (e) => { const [cx, cz] = e.data; port.postMessage(farData(generateChunk(cx, cz))); };
