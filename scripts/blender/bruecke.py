"""Modelliert die Ausstattung der Überführungen (Geländer, Wände, Lager, Pfeiler, Laternen) und schreibt src/world/bridge.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/bruecke.py
Maße wie `OP` in `world/overpass.ts`; Fahrbahn, Rampen und Platte zeichnet weiter `world/overpassScene.ts`. Achse längs z, Mitte im Ursprung.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from baustelle import beam  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import lathe  # noqa: E402

FLAT, RAMP, TOP, HALF = 13, 38, 4.6, 7.5  # OP.flat, OP.ramp, OP.h, OP.half
REACH = FLAT + RAMP
WALL = HALF - 0.1
STEEL, DARK, RAIL, GROOVE, ZINC = 0x7d858b, 0x24272b, 0x5d6b78, 0x6c6b66, 0x9aa3a9
YELLOW, BLACK, EDGE, CORE, PLINTH = 0xe6b422, 0x1d1f22, 0xb3afa6, 0x8d8c86, 0x6f6d68


def height(s):
    a = abs(s)
    return TOP if a <= FLAT else max(0.0, TOP * (1 - (a - FLAT) / RAMP))


def structure():
    """Alles, was am Bauwerk selbst sitzt."""
    t = Teile()
    on = t.on
    # Geländer: Handlauf, drei Füllstäbe, Flachstahlpfosten mit Fußplatte, Rückstrahler
    for sg in (-1, 1):
        x = sg * (HALF - 0.15)
        path = [-REACH + 0.6, -FLAT, FLAT, REACH - 0.6]
        for u, r, seg, c in ((1.08, 0.045, 8, ZINC), (0.92, 0.014, 4, RAIL), (0.78, 0.014, 4, RAIL), (0.64, 0.014, 4, RAIL)):
            on(c).tube([(x, height(z) + u, z) for z in path], r, seg=seg)
        for e in (-1, 1):
            z = e * (REACH - 0.6)
            on(ZINC).tube([(x, height(z) + 1.08, z), (x, height(z) + 1.0, z + e * 0.14), (x, height(z) + 0.5, z + e * 0.16)], 0.045, seg=8)
        for k in range(51):
            z = -50 + k * 2
            y = height(z)
            on(RAIL).rbox((0.03, 0.6, 0.08), (x, y + 0.78, z), 0)
            on(STEEL).rbox((0.16, 0.02, 0.16), (x, y + 0.51, z), 0)
            if k % 5 == 0:
                for d in (-1, 1):
                    on(0xf08a2a if d < 0 else 0xf4f2ea).face([(x - 0.05, y + 0.84, z + d * 0.045), (x + 0.05, y + 0.84, z + d * 0.045), (x + 0.05, y + 1.0, z + d * 0.045), (x - 0.05, y + 1.0, z + d * 0.045)], (0, 0, d))
        # Fugen der Kappe, Gehwegplatten, Abläufe
        for k in range(26):
            z = -50 + k * 4
            y = height(z)
            on(GROOVE).face([(sg * 7.2, y + 0.503, z - 0.02), (sg * 7.5, y + 0.503, z - 0.02), (sg * 7.5, y + 0.503, z + 0.02), (sg * 7.2, y + 0.503, z + 0.02)], (0, 1, 0))
            on(GROOVE).face([(sg * 7.503, y - 0.24, z - 0.02), (sg * 7.503, y - 0.24, z + 0.02), (sg * 7.503, y + 0.5, z + 0.02), (sg * 7.503, y + 0.5, z - 0.02)], (sg, 0, 0))
        for z in (-38, -26, -9, 9, 26, 38):
            y = height(z) + 0.07
            on(DARK).rbox((0.4, 0.012, 0.6), (sg * 4.52, y, z), 0)
            for q in range(5):
                on(ZINC).rbox((0.36, 0.014, 0.05), (sg * 4.52, y + 0.004, z - 0.22 + q * 0.11), 0)
        # Stützwände: Schalungsfugen, Ankerlöcher, Entwässerungsrohre mit Laufspuren
        X = sg * (WALL + 0.012)

        def patch(mat, z0, z1, y0, y1, o=0.0):
            on(mat).face([(X + sg * o, y0, z0), (X + sg * o, y0, z1), (X + sg * o, y1, z1), (X + sg * o, y1, z0)], (sg, 0, 0))
        for e in (-1, 1):
            z = FLAT
            while height(z) > 0.95:
                top = height(z) - 0.3
                if z > FLAT:
                    patch(GROOVE, e * z - 0.025, e * z + 0.025, 0.5, top)
                for y in (1.7, 2.9):
                    end = FLAT + RAMP * (1 - (y + 0.3) / TOP)  # hier schneidet die Fuge die Rampe
                    if z < end:
                        patch(GROOVE, *sorted((e * z, e * min(z + 4, end))), y - 0.015, y + 0.015)
                for dz in (1.0, 3.0):
                    for y in (1.1, 2.3, 3.5):
                        if y + 0.2 < height(z + dz) - 0.3:
                            patch(0x55544f, e * (z + dz) - 0.04, e * (z + dz) + 0.04, y - 0.04, y + 0.04)
                z += 4
            for z in (19, 27, 35):
                on(STEEL).tube([(sg * WALL, 0.95, e * z), (sg * (WALL + 0.12), 0.93, e * z)], 0.055, seg=8)
                patch(0x7b7a73, e * z - 0.07, e * z + 0.07, 0.5, 0.9, 0.002)
    # Fahrbahnübergang: Kammbleche
    for e in (-1, 1):
        z = e * FLAT
        for d in (-1, 1):
            on(ZINC).rbox((9.4, 0.014, 0.12), (0, TOP + 0.068, z + d * 0.13), 0)
        on(DARK).rbox((9.4, 0.01, 0.16), (0, TOP + 0.064, z), 0)
        for k in range(40):
            on(ZINC).rbox((0.1, 0.014, 0.14), (-4.6 + k * 0.236, TOP + 0.068, z + (0.03 if k % 2 else -0.03)), 0)
        for sg in (-1, 1):
            on(ZINC).rbox((2.2, 0.012, 0.3), (sg * 6.0, TOP + 0.127, z), 0)
        # Lager auf Pfeilern und Widerlagern
        for g in (-4, 0, 4):
            for zz, w in ((e * 8.2, 0.5), (e * (FLAT - 0.35), 0.46)):
                on(STEEL).rbox((0.74, 0.04, w + 0.08), (g, TOP - 1.44, zz), 0)
                on(BLACK).rbox((0.56, 0.05, w - 0.08), (g, TOP - 1.4, zz), 0)
                on(STEEL).rbox((0.74, 0.03, w + 0.08), (g, TOP - 1.365, zz), 0)
        # Widerlager: Sockel, Schalungsfugen, Leitbaken, Graffiti, Tür
        f = -e  # Blickrichtung der Wand
        Z = z + f * 0.012

        def wall(mat, x0, x1, y0, y1, o=0.0):
            on(mat).face([(x0, y0, Z + f * o), (x1, y0, Z + f * o), (x1, y1, Z + f * o), (x0, y1, Z + f * o)], (0, 0, f))
        on(PLINTH).rbox((WALL * 2, 1.0, 0.26), (0, 0.5, z + f * 0.13), 0)
        on(0x85837d).rbox((WALL * 2, 0.08, 0.2), (0, 1.03, z + f * 0.1), 0)
        for k in range(1, 6):
            x = -WALL + k * WALL / 3
            wall(GROOVE, x - 0.025, x + 0.025, 1.07, 3.2)
            for dx in (-1.8, -0.6):
                for y in (1.5, 2.7):
                    wall(0x55544f, x + dx - 0.04, x + dx + 0.04, y - 0.04, y + 0.04)
        wall(GROOVE, -WALL, WALL, 2.08, 2.11)
        for sg in (-1, 1):
            x = sg * (WALL - 0.24)
            on(YELLOW).rbox((0.44, 1.7, 0.05), (x, 1.95, z + f * 0.03), 0)
            for k in range(4):  # schräge Streifen
                y = 1.16 + k * 0.42
                a, b = (y, y + 0.2) if sg * f > 0 else (y + 0.2, y)
                on(BLACK).face([(x - 0.21, a, z + f * 0.058), (x + 0.21, b, z + f * 0.058), (x + 0.21, b + 0.2, z + f * 0.058), (x - 0.21, a + 0.2, z + f * 0.058)], (0, 0, f))
        place = lambda u, v, o=0.0, f=f, z=z: (f * u, v, z + f * (0.016 + o))  # noqa: E731
        for word, u, v, size, c, c2 in ((('NORD', -2.6, 2.0, 1.25, 0x2f7fb8, 0xe8eef2), ('KIEZ 04', 3.2, 1.9, 0.6, 0xb5432f, 0xf0d890)) if e > 0 else (('SÜDSIDE', 1.4, 2.0, 1.1, 0x7a4a9a, 0xf2c0d8), ('XO', -4.4, 1.85, 0.8, 0x2f8a5a, 0xd8f0c8))):
            t.text(c, place, word, u + 0.05, v - 0.05, size)
            t.text(c2, lambda a, b, o=0.0, p=place: p(a, b, o + 0.006), word, u, v, size * 0.98)
        on(0x4f5a60).rbox((1.0, 2.1, 0.06), (f * 5.6, 1.15, z + f * 0.28), 0.01)  # Wartungstür im Sockel
        on(ZINC).rbox((1.14, 2.24, 0.05), (f * 5.6, 1.17, z + f * 0.25), 0)
        on(ZINC).rbox((0.05, 0.16, 0.06), (f * 5.22, 1.15, z + f * 0.33), 0)
        # Fallrohre an den Pfeilern, Leuchten unter der Platte
        for sg in (-1, 1):
            x, zp = sg * (HALF - 0.45), e * 8.2 - e * 0.75
            on(STEEL).tube([(x, TOP - 1.0, zp), (x, 0.4, zp), (x, 0.24, zp - e * 0.12)], 0.07, seg=8)
            lathe(on(ZINC), [(0.09, TOP - 1.2), (0.14, TOP - 1.02), (0.14, TOP - 0.95)], x, zp, 8)
            for y in (1, 2.2):
                on(0x5b6268).rbox((0.2, 0.05, 0.05), (x, y, zp + e * 0.08), 0)
        for x in (-4.6, 0, 4.6):
            zz = e * (FLAT - 1.6)
            y = TOP - 0.89 if x else TOP - 0.9
            on(0xd6d9dc).rbox((1.5, 0.08, 0.36), (x, y, zz), 0)
            for s in (-1, 1):
                on(STEEL).rbox((1.5, 0.12, 0.03), (x, y - 0.04, zz + s * 0.19), 0)
                on(STEEL).rbox((0.04, 0.12, 0.4), (x + s * 0.75, y - 0.04, zz), 0)
            for k in range(5):
                beam(on(STEEL), (x - 0.5 + k * 0.25, y - 0.1, zz - 0.18), (x - 0.5 + k * 0.25, y - 0.1, zz + 0.18), 0.012, 0.012)
    # Querträger, Leitungen und Kabelrinne unter der Platte
    for z in (-4.8, 0, 4.8):
        on(CORE).rbox((14.0, 0.42, 0.34), (0, TOP - 0.99, z), 0)
    on(0x6a7a70).tube([(-2.1, TOP - 1.32, -12.9), (-2.1, TOP - 1.32, 12.9)], 0.11, seg=8)
    on(0x8a8f94).tube([(-1.75, TOP - 1.3, -12.9), (-1.75, TOP - 1.3, 12.9)], 0.06, seg=6)
    on(ZINC).rbox((0.34, 0.03, 25.8), (2.0, TOP - 1.36, 0), 0)
    for s in (-1, 1):
        on(ZINC).rbox((0.02, 0.1, 25.8), (2.0 + s * 0.17, TOP - 1.32, 0), 0)
    for z in range(-12, 13, 3):
        on(STEEL).rbox((0.7, 0.04, 0.05), (-1.95, TOP - 1.45, z), 0)
        on(STEEL).rbox((0.42, 0.04, 0.05), (2.0, TOP - 1.4, z), 0)
        for x in (-2.28, -1.62, 1.8, 2.2):
            beam(on(STEEL), (x, TOP - 1.44, z), (x, TOP - 0.8, z), 0.02, 0.02)
    return t.skins


def pillar():
    """Runder Pfeiler mit gefastem Sockel, Schalungsringen, Warnband und trichterförmigem Kopf."""
    t = Teile()
    on = t.on
    on(PLINTH).rbox((1.4, 0.3, 1.4), (0, 0.15, 0), 0.05)
    lathe(on(CORE), [(0.5, 0.3), (0.5, 0.95)], seg=20)
    lathe(on(CORE), [(0.5, 1.55), (0.5, 1.98), (0.485, 2.0), (0.485, 2.03), (0.5, 2.05), (0.5, 2.35), (0.52, 2.45), (0.66, 2.68)], seg=20)
    lathe(on(EDGE), [(0.66, 2.68), (0.68, 2.7), (0.68, 2.85)], seg=20)
    for k in range(20):  # Warnband
        a, b, g = k / 20 * TAU, (k + 1) / 20 * TAU, 0.16
        for j in range(3):
            y = 0.95 + j * 0.2
            on(YELLOW if (k + j) % 4 < 2 else BLACK).face([(0.503 * math.cos(a), y, 0.503 * math.sin(a)), (0.503 * math.cos(b), y, 0.503 * math.sin(b)), (0.503 * math.cos(b), y + 0.2, 0.503 * math.sin(b)), (0.503 * math.cos(a), y + 0.2, 0.503 * math.sin(a))], (math.cos(a + g), 0, math.sin(a + g)))
    for a, y, c in ((0.5, 1.75, 0xf0ece0), (0.72, 1.8, 0xc2482c), (3.4, 1.78, 0xe0c04a), (4.4, 1.74, 0x7fb0c8)):  # Zettel und Aufkleber
        p, q = (0.507 * math.cos(a), 0.507 * math.sin(a)), (0.507 * math.cos(a + 0.22), 0.507 * math.sin(a + 0.22))
        on(c).face([(p[0], y - 0.09, p[1]), (q[0], y - 0.09, q[1]), (q[0], y + 0.07, q[1]), (p[0], y + 0.07, p[1])], (math.cos(a + 0.1), 0, math.sin(a + 0.1)))
    return t.skins


def lamp():
    """Brückenlaterne: konischer Mast mit Flansch und Klappe, gebogener Ausleger nach +x, flacher Leuchtenkopf."""
    t = Teile()
    on = t.on
    on(STEEL).rbox((0.3, 0.03, 0.3), (0, 0.015, 0), 0)
    for a in (-1, 1):
        for b in (-1, 1):
            on(DARK).rbox((0.04, 0.05, 0.04), (a * 0.11, 0.05, b * 0.11), 0)
    lathe(on(0x3a3e44), [(0.12, 0.03), (0.1, 0.12), (0.055, 5.1)], seg=10)
    on(0x4d5259).rbox((0.03, 0.34, 0.11), (0.092, 0.7, 0), 0)
    on(0x3a3e44).tube([(0, 5.05, 0), (0.03, 5.3, 0), (0.16, 5.47, 0), (0.4, 5.55, 0), (0.95, 5.56, 0)], 0.045, seg=8)
    on(0x3a3e44).rbox((0.78, 0.1, 0.3), (1.25, 5.53, 0), 0.035)
    for k in range(4):
        on(0x2c3036).rbox((0.02, 0.04, 0.26), (1.05 + k * 0.1, 5.59, 0), 0)
    on(0x2c3036).rbox((0.56, 0.02, 0.34), (1.26, 5.48, 0), 0)
    return t.skins


MODELS = {'Brueckenbau': (structure, 620), 'Brueckenpfeiler': (pillar, 9000), 'Brueckenlaterne': (lamp, 5600)}


def main():
    sc = scene()
    models = {}
    for name, (build, scale) in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': scale}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('BRIDGE_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'bridge.bin'))
    print('BRIDGE', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
