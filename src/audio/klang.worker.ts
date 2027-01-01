/** Rechnet Abschnitte der Radiomusik abseits des Spiels (`klang.ts`). */
import { rechne } from './klang';
import type { Abschnitt, Stueck } from './musik';

self.onmessage = (e: MessageEvent<{ nr: number; s: Omit<Stueck, 'abschnitte'>; a: Abschnitt }>) => {
  const { nr, s, a } = e.data, { l, r } = rechne({ ...s, abschnitte: [] }, a);
  (self as unknown as Worker).postMessage({ nr, l, r }, [l.buffer, r.buffer]);
};
