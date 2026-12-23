"""Modelliert Boote und Uferausstattung (src/world/shore.bin) sowie Bahnübergang und Ausfahrsignal (src/trains/gates.bin).

Aufruf:  blender -b --factory-startup -P scripts/blender/ufer.py
Maße in Metern, Boote mit der Wasserlinie bei y = 0 und dem Bug nach +z. Schranke und Signal passen zu den Lampen, die das Spiel setzt
(`trains/crossing.ts`, `world/stationFixtures.ts`): Lage der Leuchten nicht verändern.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from baustelle import beam  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import bolts, lathe  # noqa: E402

DARK, BLACK, STEEL, ZINC, WHITE, RED = 0x34383d, 0x17181a, 0x8f969c, 0xb4babf, 0xf1efe8, 0xc4281c
GLASS, WOOD, WOOD2, NAVY, CONCRETE = 0x2c4252, 0x9a7a52, 0x7f6240, 0x1f4468, 0x9a978f
GATE_LEN = 7.1  # wie GATE_LEN in crossing.ts


def ring_buoy(on, c, r, axis='x', w=0.06, seg=20):
    """Rettungsring in der Ebene quer zu `axis`: weiß mit vier roten Bändern und Greifleine."""
    P = lambda a, q: (c[0], c[1] + q * math.sin(a), c[2] + q * math.cos(a)) if axis == 'x' else (c[0] + q * math.cos(a), c[1] + q * math.sin(a), c[2])
    for k in range(4):
        a0 = k * TAU / 4
        for m, u0, u1 in ((0xf4f2ea, 0.16, 0.84), (0xd23a2a, -0.16, 0.16)):
            n = max(2, int(seg / 4 * (u1 - u0)))
            on(m).tube([P(a0 + (u0 + (u1 - u0) * j / n) * TAU / 4, r) for j in range(n + 1)], w * (1 if m != 0xd23a2a else 1.06), seg=7, caps=False)
    on(0xd8c6a0).tube([P(k / 16 * TAU, r + w * (1.0 + 0.75 * abs(math.sin(k / 16 * TAU * 2)))) for k in range(17)], 0.009, seg=3, caps=False)


def tour_boat():
    """Ausflugsschiff 17 m: geschwungener Rumpf mit Scheuerleiste, Fahrgastraum, Oberdeck mit Bänken, Steuerhaus, Radarmast."""
    t = Teile()
    on = t.on
    st = [(-8.0, 0.93, 0.0), (-7.6, 1.0, 0.0), (-4, 1.0, 0.0), (0, 1.0, 0.0), (3, 1.0, 0.0), (5, 0.96, 0.02), (6.5, 0.8, 0.07), (7.7, 0.52, 0.14), (8.6, 0.25, 0.2), (9.15, 0.03, 0.24)]
    lev = [(-0.5, 0.8, NAVY), (-0.06, 0.95, 0x8f2a20), (0.05, 0.965, NAVY), (0.5, 1.0, WHITE), (0.94, 1.02, None)]
    for s in (-1, 1):
        for (y0, k0, m), (y1, k1, _) in zip(lev, lev[1:]):
            rows = [[(s * 2.1 * w * k, y + lift * (1 if y > 0.2 else 0.2), z - (0.5 - y) * 0.5 * (1 if z > 6 else 0)) for z, w, lift in st] for y, k in ((y0, k0), (y1, k1))]
            on(m).grid(rows, lambda p, s=s: (s, -0.1, 0.25 if p[2] > 5 else 0))
        inner = [[(s * (2.1 * w * k - 0.05), y + lift, z) for z, w, lift in st] for y, k in ((0.6, 1.0), (0.94, 1.02))]
        on(0xd9d6cc).grid(inner, lambda p, s=s: (-s, 0, 0))
        on(BLACK).tube([(s * 2.1 * w * 1.01, 0.5 + lift, z) for z, w, lift in st], 0.055, seg=6)
        on(WOOD2).tube([(s * (2.1 * w * 1.02 - 0.02), 0.96 + lift, z) for z, w, lift in st], 0.045, seg=6)
        for z in (-6.2, -2.2, 1.8, 4.6):  # Reifenfender an Tauen
            ring = [(s * 2.2, 0.22 + 0.2 * math.sin(k / 10 * TAU), z + 0.2 * math.cos(k / 10 * TAU)) for k in range(11)]
            on(BLACK).tube(ring, 0.075, seg=6, caps=False)
            on(0xc9b98f).tube([(s * 2.13, 0.98, z), (s * 2.2, 0.4, z)], 0.012, seg=4)
        on(STEEL).rbox((0.03, 0.3, 0.2), (s * 1.62, 0.62, 7.0), 0.01)
        t.text(NAVY, lambda u, y, o, s=s: (s * (2.135 + o), y, 3.3 - s * u), 'MS HAFENLICHT', 0, 0.73, 0.26, 0.004)
    on(WHITE).face([(-1.95, -0.4, -8), (1.95, -0.4, -8), (1.98, 0.94, -8.0), (-1.98, 0.94, -8.0)], (0, 0, -1))
    on(NAVY).face([(-1.94, -0.45, -8.004), (1.94, -0.45, -8.004), (1.96, 0.5, -8.004), (-1.96, 0.5, -8.004)], (0, 0, -1))
    deck = [(2.1 * w - 0.05, z) for z, w, _ in st]
    on(WOOD).grid([[(-w, 0.6, z), (w, 0.6, z)] for w, z in deck], lambda p: (0, 1, 0))
    for k in range(9):
        on(WOOD2).rbox((0.018, 0.004, 3.0), (-1.4 + k * 0.35, 0.603, 6.1 - abs(k - 4) * 0.35), 0)
    # Fahrgastraum: Brüstung, Fenster mit Rahmen, gewölbte Stirn
    W, za, zb = 1.7, -7.0, 4.6
    n = 7
    for s in (-1, 1):
        on(WHITE).rbox((0.08, 0.52, zb - za), (s * W, 0.85, (za + zb) / 2), 0.015)
        on(NAVY).rbox((0.012, 0.07, zb - za - 0.1), (s * (W + 0.042), 1.0, (za + zb) / 2), 0)
        on(GLASS).face([(s * W, 1.1, za), (s * W, 1.1, zb), (s * (W - 0.05), 1.96, zb), (s * (W - 0.05), 1.96, za)], (s, 0, 0))
        for k in range(n + 1):
            z = za + 0.06 + k * (zb - za - 0.12) / n
            beam(on(WHITE), (s * (W + 0.01), 1.08, z), (s * (W - 0.04), 1.98, z), 0.11, 0.05, (1, 0, 0))
        for k in range(n):
            z = za + 0.06 + (k + 0.5) * (zb - za - 0.12) / n
            on(WHITE).rbox((0.03, 0.035, 1.5), (s * (W - 0.03), 1.72, z), 0)
            on(0xb4552f).rbox((0.7, 0.3, 0.42), (s * 1.1, 1.0, z), 0.04)  # Sitze hinter Glas
        on(WHITE).tube([(s * W, 1.08, za), (s * W, 1.08, zb)], 0.03, seg=5)
    for z, e in ((za, -1), (zb, 1)):
        on(WHITE).rbox((3.4, 0.52, 0.08), (0, 0.85, z), 0.015)
        on(GLASS).face([(-W, 1.1, z), (W, 1.1, z), (W - 0.05, 1.96, z), (-W + 0.05, 1.96, z)], (0, 0, e))
        for x in (-1.66, -0.56, 0.56, 1.66):
            on(WHITE).rbox((0.1, 0.9, 0.06), (x, 1.53, z), 0.012)
    on(WHITE).rbox((0.8, 1.32, 0.05), (0, 1.28, za - 0.03), 0.01)
    on(GLASS).rbox((0.5, 0.5, 0.01), (0, 1.62, za - 0.06), 0)
    on(STEEL).tube([(0.28, 1.2, za - 0.06), (0.28, 1.2, za - 0.11), (0.16, 1.2, za - 0.11)], 0.012, seg=4)
    on(WHITE).rbox((3.76, 0.13, 12.1), (0, 2.02, -1.2), 0.05)
    on(NAVY).rbox((3.78, 0.05, 12.12), (0, 2.02, -1.2), 0.02)
    on(0x8d9a94).rbox((3.4, 0.012, 11.6), (0, 2.09, -1.2), 0)
    # Oberdeck: Reling, Bänke, Rettungsringe, Treppe
    rail = [(-1.76, 1.35), (-1.76, -7.1), (1.76, -7.1), (1.76, 1.35)]
    for y, r in ((2.98, 0.028), (2.7, 0.014), (2.42, 0.014)):
        on(ZINC).tube([(x, y, z) for x, z in rail], r, seg=6)
    for s in (-1, 1):
        for k in range(8):
            on(ZINC).tube([(s * 1.76, 2.08, -7.1 + k * 1.2), (s * 1.76, 2.98, -7.1 + k * 1.2)], 0.018, seg=5)
        for z in (-5.6, -4.2, -2.8, -1.4):
            for k in range(3):
                on(0xb0603a).rbox((1.15, 0.03, 0.12), (s * 0.85, 2.5, z - 0.14 + k * 0.14), 0.008)
            for k in range(2):
                on(0xb0603a).rbox((1.15, 0.12, 0.03), (s * 0.85, 2.68 + k * 0.15, z - 0.25 - k * 0.03), 0.008)
            for x in (0.38, 1.32):
                beam(on(DARK), (s * x, 2.09, z + 0.1), (s * x, 2.5, z + 0.1), 0.04, 0.04, (0, 0, 1))
                beam(on(DARK), (s * x, 2.09, z - 0.16), (s * x, 2.9, z - 0.29), 0.04, 0.04, (0, 0, 1))
        ring_buoy(on, (s * 1.84, 2.62, 0.2), 0.27)
    for x in (-0.6, 0.6):
        on(ZINC).tube([(x, 2.08, -7.1), (x, 2.98, -7.1)], 0.018, seg=5)
    # Steuerhaus mit schrägen Scheiben
    lo, mi, hi = 2.09, 2.72, 3.34
    A = [(-1.1, 1.5), (1.1, 1.5), (1.1, 3.55), (0.7, 3.85), (-0.7, 3.85), (-1.1, 3.55)]
    B = [(-1.06, 1.55), (1.06, 1.55), (1.06, 3.35), (0.66, 3.6), (-0.66, 3.6), (-1.06, 3.35)]
    for k in range(6):
        j = (k + 1) % 6
        o = ((A[k][0] + A[j][0]) / 2, 0, (A[k][1] + A[j][1]) / 2 - 2.6)
        on(WHITE).face([(A[k][0], lo, A[k][1]), (A[j][0], lo, A[j][1]), (A[j][0], mi, A[j][1]), (A[k][0], mi, A[k][1])], o)
        on(GLASS).face([(A[k][0], mi, A[k][1]), (A[j][0], mi, A[j][1]), (B[j][0], hi, B[j][1]), (B[k][0], hi, B[k][1])], o)
        beam(on(WHITE), (A[k][0], mi, A[k][1]), (B[k][0], hi, B[k][1]), 0.08, 0.08, (0, 0, 1))
        beam(on(WHITE), (A[k][0], mi, A[k][1]), (A[j][0], mi, A[j][1]), 0.06, 0.06)
    on(NAVY).rbox((2.5, 0.1, 2.5), (0, 3.39, 2.6), 0.04)
    on(WHITE).tube([(0, 3.42, 2.2), (0, 4.5, 2.05)], 0.045, seg=8)
    on(WHITE).tube([(-0.55, 4.1, 2.1), (0.55, 4.1, 2.1)], 0.022, seg=6)
    on(WHITE).rbox((0.95, 0.09, 0.13), (0, 4.56, 2.05), 0.03)
    on('licht').ellipsoid((0, 4.68, 2.05), (0.05, 0.06, 0.05), 8, 4)
    for s, c in ((-1, 0x2f9a4a), (1, 0xd23a2a)):  # Backbord liegt bei +x (Bug +z)
        on(c).rbox((0.06, 0.09, 0.12), (s * 1.16, 3.0, 3.2), 0.015)
        on(STEEL).tube([(s * 0.35, 3.44, 3.4), (s * 0.35, 3.52, 3.4)], 0.09, seg=10)
    on(BLACK).tube([(0.3, 2.78, 3.86), (-0.15, 3.2, 3.71)], 0.012, seg=4)
    # Bug: Ankerwinde, Poller, Reling; Heck: Flagge
    on(DARK).tube([(-0.25, 0.8, 7.0), (0.25, 0.8, 7.0)], 0.13, seg=12)
    on(DARK).rbox((0.7, 0.14, 0.4), (0, 0.67, 7.0), 0.03)
    for s in (-1, 1):
        for z in (6.4, -7.5):
            lathe(on(DARK), [(0.07, 0.6), (0.06, 0.78), (0.09, 0.8), (0.09, 0.84), (0, 0.85)], s * 1.1, z, 10)
        pts = [(s * (2.1 * w - 0.08), 1.5 + lift, z) for z, w, lift in st if z >= 5]
        on(ZINC).tube(pts, 0.022, seg=5)
        for x, y, z in pts[:-1]:
            on(ZINC).tube([(x, y - 0.55, z), (x, y, z)], 0.015, seg=4)
    coil = [(0.55 + (0.24 - 0.012 * k / 6) * math.cos(k / 10 * TAU), 0.63 + 0.012 * k / 3, -7.4 + (0.24 - 0.012 * k / 6) * math.sin(k / 10 * TAU)) for k in range(41)]
    on(0xc9b98f).tube(coil, 0.02, seg=4)
    on(WHITE).tube([(0, 0.9, -7.95), (0, 2.0, -8.35)], 0.018, seg=5)
    for k, c in enumerate((0x1a1a1a, 0xc4281c, 0xe0b020)):
        a = 0.62 - k * 0.1
        rows = [[(0.05 * math.sin(u * 5), 0.9 + 1.1 * (a + 0.3 - d) + 0.0 - 0.06 * u, -7.95 - 0.4 * (a + 0.3 - d) - u * 0.55) for u in (0, 0.33, 0.66, 1)] for d in (0.0, 0.1)]
        on(c).grid(rows, lambda p: (1, 0, 0))
        on(c).grid([[(x - 0.004, y, z) for x, y, z in r] for r in rows], lambda p: (-1, 0, 0))
    return t.skins


def rowboat():
    """Ruderboot 3,9 m in Klinkerbauweise: geplankter Rumpf, Spanten, drei Duchten, Riemen in Dollen, Leine am Bug."""
    t = Teile()
    on = t.on
    st = [(-1.72, 0.62, 0.42, 0.0), (-1.2, 0.84, 0.39, 0.0), (-0.5, 0.98, 0.38, 0.0), (0.2, 1.0, 0.38, 0.0), (0.9, 0.84, 0.4, 0.02), (1.5, 0.5, 0.45, 0.07), (1.9, 0.2, 0.49, 0.13), (2.1, 0.02, 0.52, 0.2)]
    prof = [(0.0, -0.2), (0.42, -0.17), (0.74, -0.04), (0.92, 0.16), (1.0, 1.0)]

    def pt(s, k, z, w, top, keel, off=0.0):
        u, v = prof[k]
        y = v if k < 4 else top
        y = max(y, -0.2 + keel) if k == 0 else y + keel * (1 - k / 4)
        return (s * max(0, 0.72 * w * u - off), y + (off * 0.5 if k < 3 else 0), z)
    P1, P2, IN = 0x7c4630, 0x8a5238, 0xb48a5c
    for s in (-1, 1):
        for k in range(4):
            lap = 0.014 if k < 3 else 0
            rows = [[pt(s, k, *q) for q in st], [(p[0] + s * lap, p[1], p[2]) for p in (pt(s, k + 1, *q) for q in st)]]
            on(P1 if k % 2 else P2).grid(rows, lambda p, s=s: (s, -0.5, 0))
            on(IN).grid([[pt(s, k + d, *q, 0.03) for q in st] for d in (0, 1)], lambda p, s=s: (-s, 0.6, 0))
        on(0xd8c6a0).tube([pt(s, 4, *q) for q in st], 0.026, seg=6)
        for z, w, top, keel in st[1:6]:
            on(WOOD2).tube([pt(s, k, z, w, top, keel, 0.045) for k in range(5)], 0.014, seg=4)
        on(STEEL).tube([(s * 0.72, 0.38, 0.2), (s * 0.72, 0.46, 0.17), (s * 0.72, 0.46, 0.23)], 0.013, seg=5)  # Dolle
        a, b = (s * 0.28, 0.3, -1.45), (s * 0.4, 0.4, 1.3)
        on(0xd8c6a0).tube([a, b], 0.021, seg=6)
        on(0xd8c6a0).rbox((0.13, 0.016, 0.55), (s * 0.27, 0.29, -1.6), 0.005)
        on(DARK).tube([(s * 0.345, 0.35, 0.0), (s * 0.352, 0.356, 0.16)], 0.026, seg=6)
    tr = [pt(-1, k, *st[0]) for k in range(4, 0, -1)] + [pt(1, k, *st[0]) for k in range(0, 5)]
    on(P1).face(tr, (0, 0, -1))
    on(IN).face([(x * 0.97, y, z + 0.03) for x, y, z in tr], (0, 0, 1))
    for z, w in ((-1.35, 1.02), (-0.35, 1.3), (0.65, 1.2)):
        on(IN).rbox((w, 0.035, 0.24), (0, 0.22, z), 0.01)
        on(WOOD2).rbox((0.05, 0.15, 0.05), (0, 0.135, z), 0)
    for x in (-0.2, 0, 0.2):
        on(WOOD2).rbox((0.16, 0.02, 2.5), (x, 0.075, -0.35), 0)
    # Boden über der Wasserlinie, sonst zeichnet das Spiel Wasser ins Boot
    on(0x8f6a42).grid([[(-0.62 * w, 0.06, z), (0.62 * w, 0.06, z)] for z, w, _, _ in st], lambda p: (0, 1, 0))
    on(0xc9b98f).tube([(0, 0.5, 2.05), (0.05, 0.3, 1.8), (0.16, 0.085, 1.35), (0.0, 0.085, 1.15), (-0.14, 0.085, 1.3), (0.02, 0.095, 1.42), (0.12, 0.095, 1.22)], 0.014, seg=5)
    on(STEEL).tube([(0, 0.44, 2.1), (0, 0.52, 2.16)], 0.02, seg=6)
    return t.skins


def quay_rail():
    """Geländerfeld 1 m breit (wird gestreckt), 1 m hoch, entlang z: Handlauf, Stäbe, Bogenfries; Pfosten mit Kugel am Anfang."""
    t = Teile()
    on = t.on
    I = 0x2f363c
    on(I).tube([(0, 1.02, -0.5), (0, 1.02, 0.5)], 0.04, seg=6, caps=False)
    for y in (0.86, 0.12):
        beam(on(I), (0, y, -0.5), (0, y, 0.5), 0.025, 0.03)
    for k in range(7):
        z = -0.5 + (k + 0.5) / 7
        on(I).tube([(0, 0.12, z), (0, 0.86, z)], 0.011, seg=4, caps=False)
    for k in range(7):
        z = -0.5 + (k + 0.5) / 7
        on(I).tube([(0, 0.862, z - 0.07), (0, 0.97, z), (0, 0.862, z + 0.07)], 0.008, seg=3, caps=False)
    return t.skins


def quay_post():
    """Geländerpfosten aus Guss mit Fuß, Bund und Kugel."""
    t = Teile()
    on = t.on
    on(0x2f363c).rbox((0.17, 0.03, 0.17), (0, 0.015, 0), 0.006)
    lathe(on(0x2f363c), [(0.07, 0.03), (0.07, 0.1), (0.045, 0.14), (0.04, 0.78), (0.058, 0.82), (0.058, 0.86), (0.04, 0.9), (0.045, 1.05), (0.03, 1.08)], seg=6)
    on(0x3a4249).ellipsoid((0, 1.13, 0), (0.06, 0.06, 0.06), 6, 4)
    return t.skins


def buoy_station():
    """Rettungsring an Halterung mit Schild und aufgeschossener Leine; Blick nach +x."""
    t = Teile()
    on = t.on
    on(0xc4281c).rbox((0.03, 0.86, 0.72), (0.0, 0.62, 0), 0.01)
    on(WHITE).rbox((0.008, 0.12, 0.56), (0.018, 1.14 - 0.17, 0), 0.002)
    ring_buoy(on, (0.08, 0.56, 0), 0.27)
    on(0xd8902a).tube([(0.06, 0.56 + 0.12 * math.sin(k / 8 * TAU), 0.12 * math.cos(k / 8 * TAU)) for k in range(17)], 0.018, seg=4)
    t.text(0xc4281c, lambda u, y, o: (0.022 + o, y, -u), 'RETTUNGSRING', 0, 0.97, 0.075, 0.001)
    return t.skins


def bollard():
    """Festmacher-Poller am Kai mit umgelegtem Tau."""
    t = Teile()
    on = t.on
    lathe(on(0x2a2e32), [(0.2, 0.0), (0.2, 0.03), (0.12, 0.06), (0.1, 0.26), (0.19, 0.32), (0.19, 0.38), (0.1, 0.42), (0, 0.42)], seg=10)
    bolts(on, 0.16, 4, 0.03, 0.02)
    on(0xc9b98f).tube([(0.135 * math.cos(k / 10 * TAU), 0.1 + 0.05 * k / 10, 0.135 * math.sin(k / 10 * TAU)) for k in range(25)], 0.022, seg=4)
    return t.skins


def hood(on, x, y, z0, z1, r, m=0x1f2327, seg=10, a0=-0.25, a1=math.pi + 0.25):
    """Schute über einer Leuchte, Achse z, offen nach unten."""
    pts = [a0 + (a1 - a0) * k / seg for k in range(seg + 1)]
    for e, q in ((1, r), (-1, r - 0.008)):
        on(m).grid([[(x + q * math.cos(a), y + q * math.sin(a), z0) for a in pts], [(x + q * math.cos(a), y + q * math.sin(a), z1 - 0.09 * (1 - max(0, math.sin(a)))) for a in pts]], lambda p, e=e: ((p[0] - x) * e, (p[1] - y) * e, 0))


def crossing_post():
    """Schrankenantrieb mit Türen und Lüftung; Mast mit Andreaskreuz, Lichtzeichen und Läutewerk. Leuchten: x -0,27 und 0,17, y 2,0, z 0,82."""
    t = Teile()
    on = t.on
    B, B2 = 0xb9bec2, 0xa2a8ad
    on(CONCRETE).rbox((0.64, 0.14, 0.78), (0, 0.06, 0), 0.02)
    on(B).rbox((0.42, 0.98, 0.55), (0, 0.62, 0), 0.03)
    on(0x59616a).rbox((0.5, 0.05, 0.64), (0, 1.13, 0), 0.02)
    on(0x59616a).rbox((0.4, 0.05, 0.5), (0, 1.17, 0), 0.02)
    on(B2).rbox((0.34, 0.8, 0.012), (0, 0.6, 0.278), 0.004)
    for k in range(5):
        on(DARK).rbox((0.2, 0.014, 0.008), (0, 0.3 + k * 0.035, 0.286), 0)
    on(DARK).rbox((0.035, 0.12, 0.03), (0.12, 0.66, 0.29), 0.008)
    on(0xe0b020).face([(-0.07, 0.78, 0.2855), (0.03, 0.78, 0.2855), (-0.02, 0.87, 0.2855)], (0, 0, 1))
    for y in (0.35, 0.85):
        on(STEEL).tube([(-0.175, y, 0.285), (-0.175, y + 0.07, 0.285)], 0.012, seg=5)
    on(STEEL).tube([(0, 1.0, -0.27), (0, 1.0, -0.46)], 0.07, seg=12)  # Schrankenwelle
    on(DARK).tube([(0, 1.0, -0.275), (0, 1.0, -0.3)], 0.13, seg=14)
    # Mast
    x, z = -0.05, 0.75
    on(CONCRETE).rbox((0.42, 0.12, 0.42), (x, 0.05, z), 0.02)
    on(STEEL).rbox((0.24, 0.025, 0.24), (x, 0.12, z), 0.004)
    bolts(on, 0.12, 4, 0.13, 0.02, x, z, 0.78)
    on(0x8d949a).tube([(x, 0.12, z), (x, 3.3, z)], 0.052, seg=10)
    for y0, c in ((0.75, RED), (1.0, WHITE), (1.25, RED)):
        on(c).tube([(x, y0, z), (x, y0 + 0.25, z)], 0.055, seg=10, caps=False)
    # Andreaskreuz: gewölbte Bretter mit abgeschrägten Enden
    for a in (0.62, -0.62):
        c, s = math.cos(a), math.sin(a)
        P = lambda d, e, o: (d * c - e * s, 2.95 + d * s + e * c, 0.815 + o)
        zo = 0.0 if a > 0 else 0.014
        on(RED).face([P(-0.74, 0, zo), P(-0.68, -0.105, zo), P(0.68, -0.105, zo), P(0.74, 0, zo), P(0.68, 0.105, zo), P(-0.68, 0.105, zo)], (0, 0, 1))
        on(WHITE).face([P(-0.46, -0.08, zo + 0.004), P(0.46, -0.08, zo + 0.004), P(0.46, 0.08, zo + 0.004), P(-0.46, 0.08, zo + 0.004)], (0, 0, 1))
        on(0x8d949a).face([P(-0.74, 0, zo - 0.012), P(-0.68, -0.105, zo - 0.012), P(0.68, -0.105, zo - 0.012), P(0.74, 0, zo - 0.012), P(0.68, 0.105, zo - 0.012), P(-0.68, 0.105, zo - 0.012)], (0, 0, -1))
    on(STEEL).rbox((0.14, 0.2, 0.03), (x, 2.95, 0.795), 0.006)
    # Lichtzeichen: Blende mit weißem Rand, Gehäuse, Schuten
    on(WHITE).rbox((0.94, 0.58, 0.03), (x, 2.0, 0.775), 0.014)
    on(0x15171a).rbox((0.88, 0.52, 0.03), (x, 2.0, 0.795), 0.014)
    for lx in (-0.27, 0.17):
        on(DARK).tube([(lx, 2.0, 0.76), (lx, 2.0, 0.64)], lambda u: 0.15 - 0.04 * u, seg=12)
        on(0x2a2e33).grid([[(lx + r * math.cos(k / 16 * TAU), 2.0 + r * math.sin(k / 16 * TAU), zz) for k in range(17)] for r, zz in ((0.17, 0.811), (0.165, 0.835), (0.135, 0.835))], lambda p: (0, 0, 1))
        hood(on, lx, 2.0, 0.812, 1.04, 0.168)
    on(BLACK).tube([(x, 1.82, 0.7), (x + 0.02, 1.5, 0.69), (x + 0.03, 0.4, 0.69)], 0.016, seg=5)
    # Läutewerk
    lathe(on(0x6b7177), [(0.05, 3.3), (0.16, 3.32), (0.155, 3.38), (0.11, 3.46), (0.04, 3.5), (0.0, 3.5)], x, z, 14)
    on(0x3a3e44).ellipsoid((x, 3.51, z), (0.03, 0.03, 0.03), 6, 4)
    return t.skins


def crossing_arm():
    """Schrankenbaum entlang +x ab Drehpunkt: achteckiges, verjüngtes Rohr mit rot-weißen Feldern, Behang, Gegengewicht, Reflektoren."""
    t = Teile()
    on = t.on
    n, l = 8, GATE_LEN / 8
    R = lambda x: 0.068 - 0.022 * x / (GATE_LEN + 0.25)
    for k in range(n):
        x0, x1 = 0.25 + k * l, 0.25 + (k + 1) * l
        on(WHITE if k % 2 else RED).tube([(x0, 0, 0), (x1, 0, 0)], lambda u, x0=x0, x1=x1: R(x0 + (x1 - x0) * u), seg=8, caps=k == n - 1)
        if k % 2 == 0:
            for s in (-1, 1):
                on(0xe87a30).rbox((0.12, 0.05, 0.01), ((x0 + x1) / 2, 0, s * (R(x0) + 0.002)), 0)
    on(0x59616a).rbox((0.62, 0.2, 0.09), (0.08, 0, 0), 0.02)
    on(STEEL).tube([(0, 0, -0.12), (0, 0, 0.12)], 0.09, seg=12)
    for x in (0.16, 0.3):
        for y in (-0.06, 0.06):
            on(STEEL).tube([(x, y, -0.06), (x, y, 0.06)], 0.016, seg=6)
    for s in (-1, 1):
        beam(on(0x59616a), (0.05, 0, s * 0.075), (-0.8, 0, s * 0.17), 0.025, 0.1)
    for z in (-0.17, 0.0, 0.17):
        on(0x3a3e44).rbox((0.3, 0.46, 0.15), (-0.95, 0, z), 0.025)
    on(STEEL).tube([(-0.95, 0.06, -0.27), (-0.95, 0.06, 0.27)], 0.022, seg=6)
    xs = [1.0 + k * 0.36 for k in range(17)]
    for k, x in enumerate(xs):  # Behang: Gliederstäbe an zwei Ketten
        on(RED if k % 2 else WHITE).tube([(x, -0.06, 0), (x, -0.52, 0)], 0.011, seg=4)
    for y in (-0.3, -0.52):
        on(ZINC).tube([(xs[0], y, 0), (xs[-1], y, 0)], 0.008, seg=4)
    for x in (2.4, 4.6, GATE_LEN + 0.1):
        on(DARK).rbox((0.2, 0.025, 0.15), (x, 0.055, 0), 0.006)
    return t.skins


def rail_signal():
    """Ausfahrsignal: Rohrmast, Schirm mit hellem Rand, drei Optiken (y 4,5 / 4,12 / 3,74), Mastschild, Leiter mit Korb, Schaltkasten. Blick +z."""
    t = Teile()
    on = t.on
    on(CONCRETE).rbox((0.52, 0.22, 0.52), (0, 0.1, 0), 0.025)
    on(STEEL).rbox((0.3, 0.03, 0.3), (0, 0.22, 0), 0.005)
    bolts(on, 0.17, 4, 0.235, 0.022, turn=0.78)
    on(0x59616a).tube([(0, 0.22, 0), (0, 4.95, 0)], lambda u: 0.075 - 0.015 * u, seg=10)
    on(DARK).ellipsoid((0, 4.95, 0), (0.07, 0.04, 0.07), 8, 4)

    def plate(w, h, z, m, back=False):
        c, y0 = 0.1, 4.12
        pts = [(-w + c, y0 - h), (w - c, y0 - h), (w, y0 - h + c), (w, y0 + h - c), (w - c, y0 + h), (-w + c, y0 + h), (-w, y0 + h - c), (-w, y0 - h + c)]
        on(m).face([(x, y, z) for x, y in pts], (0, 0, -1 if back else 1))
    plate(0.29, 0.72, 0.085, 0xe9ebec)
    plate(0.25, 0.68, 0.09, 0x14171a)
    plate(0.29, 0.72, 0.07, 0x59616a, True)
    on(DARK).rbox((0.3, 1.2, 0.14), (0, 4.12, 0.0), 0.03)
    for y in (4.5, 4.12, 3.74):
        on(0x2a2e33).grid([[(r * math.cos(k / 14 * TAU), y + r * math.sin(k / 14 * TAU), zz) for k in range(15)] for r, zz in ((0.15, 0.091), (0.145, 0.105), (0.115, 0.105))], lambda p: (0, 0, 1))
        hood(on, 0, y, 0.092, 0.31, 0.146, seg=8)
    for k, c in enumerate((WHITE, RED, WHITE)):
        on(c).rbox((0.2, 0.28, 0.012), (0, 2.24 + k * 0.28, 0.085), 0)
    on(0xf0efe9).rbox((0.24, 0.16, 0.012), (0, 1.8, 0.085), 0.003)
    t.text(0x1b1e22, lambda u, y, o: (u, y, 0.092 + o), 'N2', 0, 1.8, 0.12, 0.001)
    for x in (-0.15, 0.15):
        on(ZINC).tube([(x, 0.25, -0.24), (x, 4.9, -0.24), (x, 5.0, -0.12)], 0.017, seg=5)
    for k in range(15):
        on(ZINC).tube([(-0.15, 0.5 + k * 0.3, -0.24), (0.15, 0.5 + k * 0.3, -0.24)], 0.011, seg=4, caps=False)
    for y in (1.2, 2.8, 4.4):
        on(STEEL).rbox((0.34, 0.03, 0.25), (0, y, -0.12), 0.004)
    for y in (3.1, 3.6, 4.1, 4.6):  # Rückenschutz
        on(ZINC).tube([(0.15 * math.cos(a) * 1.7, y, -0.24 - 0.5 * math.sin(a)) for a in [math.pi * k / 8 for k in range(9)]], 0.012, seg=4)
    on(ZINC).tube([(0, 3.1, -0.74), (0, 4.6, -0.74)], 0.012, seg=4)
    on(0x8f969b).rbox((0.34, 0.8, 0.36), (0.55, 0.45, 0), 0.025)
    on(0x7c8388).rbox((0.38, 0.04, 0.42), (0.55, 0.87, 0), 0.012)
    on(DARK).rbox((0.025, 0.09, 0.02), (0.65, 0.5, 0.185), 0.004)
    on(BLACK).tube([(0.38, 0.2, 0), (0.2, 0.06, 0.02), (0.05, 0.3, 0.07)], 0.02, seg=5)
    return t.skins


FILES = (
    ('SHORE_OUT', 'world', 'shore.bin', {'Ausflugsschiff': tour_boat, 'Ruderboot': rowboat, 'Kaigelaender': quay_rail, 'Kaipfosten': quay_post, 'Rettungsring': buoy_station, 'Poller': bollard}),
    ('GATES_OUT', 'trains', 'gates.bin', {'Schrankenantrieb': crossing_post, 'Schrankenbaum': crossing_arm, 'Ausfahrsignal': rail_signal}),
)


def main():
    sc = scene()
    for env, folder, file, kinds in FILES:
        models = {}
        for name, build in kinds.items():
            skins = build()
            models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 2500 if name == 'Ausflugsschiff' else 4000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
        path = os.environ.get(env) or os.path.normpath(os.path.join(HERE, '..', '..', 'src', folder, file))
        print('BIN', file, export(models, path))
        for n, (_, objs) in models.items():
            co = [v.co for o in objs.values() for v in o.data.vertices]
            box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
            print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
