import type { ChunkData } from './city';

/** Was die Fernstadt von einem Chunk braucht (Läden nur, damit Häuser mit eigener Tür dieselbe Fassade behalten). */
export type FarData = Pick<ChunkData, 'cx' | 'cz' | 'buildings' | 'towers' | 'blocks' | 'shops'>;
export const farData = ({ cx, cz, buildings, towers, blocks, shops }: ChunkData): FarData => ({ cx, cz, buildings, towers, blocks, shops });

/** Kurzfassung eines Chunks für Fahrplan und Schnellreise: Haltestellen und Ladentüren. */
export type ChunkBrief = Pick<ChunkData, 'busStops' | 'shops'>;
export const briefOf = ({ busStops, shops }: ChunkData): ChunkBrief => ({ busStops, shops });

/** Aufträge und Antworten des Chunk-Workers (`chunkFeed.ts`, `chunk.worker.ts`). */
export type FeedKind = 'chunk' | 'far' | 'brief';
export interface FeedOrder { id: number; kind: FeedKind; cx: number; cz: number; floors: Record<string, number> }
export interface FeedReply { id: number; data: ChunkData | FarData | ChunkBrief }
