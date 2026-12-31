import type { Crew, Role, Stop } from '../gameplay/siteStaff';
import type { HumanOpts } from '../npc/human';
import { HARBOR_CENTER, QUAY_Y } from './harborSpot';
import { siteById, type SiteId } from './sites';
import { siteY } from './terrain';

/** Leute an den Orten im Umland und im Hafen: Wege, Haltung und Kleidung (Verhalten: `gameplay/siteStaff.ts`). */
const s = (x: number, z: number, look = 0, pause?: number): Stop => ({ x, z, look, pause });
const vest = (shirt = 0xff7a1a): Partial<HumanOpts> => ({ shirt, pants: 0x2b3440, top: 6, accent: 0xd8e2e2, legs: 1, shoes: 0x3a2a1a, shortSleeves: false, shorts: false });
const E = Math.PI / 2, N = Math.PI, W = -Math.PI / 2, S = 0;
const role = (route: readonly Stop[], look?: Partial<HumanOpts>, pose?: Role['pose']): Role => ({ route, look, pose });
const crew = (id: SiteId, roles: Role[]): Crew => { const p = siteById(id); return { id, x: (p.x0 + p.x1) / 2, z: (p.z0 + p.z1) / 2, y: siteY(id) + 0.05, roles }; };

export const siteCrews = (): Crew[] => [
  { id: 'hafen', ...HARBOR_CENTER, y: QUAY_Y, roles: [
    role([s(160, 897.7, N), s(198, 897.7, S)], vest()), role([s(343, 845.8, N), s(323, 845.8, N)], vest(0xc8e42a)), role([s(272, 903.6, S)], { shirt: 0xf0ede4, pants: 0x2f4a6a, accent: 0x2f6f8a }, 'wave'),
    role([s(256, 911.45, S)], { shirt: 0x3a5a44, old: true }, 'sit'), role([s(258, 1003.2, S), s(275, 1003.2, S)], vest()), role([s(222.4, 830.4, E)], { shirt: 0x24364a, pants: 0x1c2430 }, 'phone'), role([s(214, 901, E, 3), s(204, 893, W, 6)], vest(0xc8e42a)),
  ] },
  crew('dorf', [
    role([s(130.6, -1372.8, N, 8), s(143, -1373.4, E, 0.1), s(143.4, -1392.6, E, 0.1), s(150.2, -1392.4, E, 7), s(143.4, -1392.4, N, 0.1), s(143, -1373.2, W, 0.1)]), role([s(124, -1387, E)], { old: true }, 'sit'), role([s(107.4, -1385.4, E)], { shirt: 0xf0ede4, pants: 0x2a2a30 }, 'wave'),
    role([s(95, -1405.2, N, 9), s(100.6, -1405.2, N, 9)], { shirt: 0x3f6b3a }), role([s(134, -1386.4, W)], undefined, 'sit'),
  ]),
  crew('hof', [
    role([s(-374.6, -1356, W, 6), s(-367.4, -1344.4, W, 6)], { shirt: 0x3a5a8a, pants: 0x33425a }), role([s(-380, -1340.2, S)], { shirt: 0x8a3b2b, female: true }), role([s(-344.6, -1381.2, E, 8), s(-352, -1380.8, S, 8)], { shirt: 0x6a7a3a, old: true }),
  ]),
  crew('camp', [
    role([s(687, -1380.9, N)], undefined, 'sit'), role([s(690.1, -1384, W)], undefined, 'sit'), role([s(683.9, -1384, E)], undefined, 'sit'), role([s(730.05, -1391, E)], { shorts: true, shortSleeves: true }, 'sit'),
    role([s(680.4, -1408.6, S, 7), s(686.4, -1402, S, 5)], { shirt: 0x3f6b3a, pants: 0x5a4a3a }), role([s(648.6, -1386, W, 6), s(662.6, -1390, E, 6)], { shorts: true, shortSleeves: true }),
  ]),
  crew('saege', [role([s(-1370.6, 595.6, W)], vest(), 'grip'), role([s(-1391, 575, N, 4), s(-1391, 602, S, 0.1), s(-1386, 616, W, 6), s(-1391, 602, N, 0.1)], vest(0xc8e42a)), role([s(-1403.4, 587.4, S)], { shirt: 0x5a3a24 }, 'phone')]),
  crew('kies', [role([s(1696.4, 846.4, W, 5), s(1672, 846.6, N, 4)], vest()), role([s(1655.4, 852, S)], vest(0xc8e42a), 'phone')]),
];
