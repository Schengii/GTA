import type { BeachPerson, ChunkData, Furniture } from './city';

type Target = Pick<ChunkData, 'props' | 'furniture' | 'people'>;

/** Setzt mit `parts` die einfachen Quader für die Ferne und dazu die feinen Modelle, die sie in der Nähe ersetzen. */
export function withModel(data: Target, parts: () => void, ...models: Omit<Furniture, 'br'>[]) {
  const from = data.props.length;
  parts();
  for (const m of models) (data.furniture ??= []).push({ ...m, br: [from, data.props.length] });
}

/** Mensch am Strand: `parts` setzt die Blockfigur für die Ferne, nah steht dort eine Spielfigur (`beachLife.ts`). */
export function withPerson(data: Target, person: Omit<BeachPerson, 'br'>, parts: () => void) {
  const from = data.props.length;
  parts();
  (data.people ??= []).push({ ...person, br: [from, data.props.length] });
}
