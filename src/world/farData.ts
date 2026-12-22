import type { ChunkData } from './city';

/** Was die Fernstadt von einem Chunk braucht (Läden nur, damit Häuser mit eigener Tür dieselbe Fassade behalten). */
export type FarData = Pick<ChunkData, 'cx' | 'cz' | 'buildings' | 'towers' | 'blocks' | 'shops'>;
export const farData = ({ cx, cz, buildings, towers, blocks, shops }: ChunkData): FarData => ({ cx, cz, buildings, towers, blocks, shops });
