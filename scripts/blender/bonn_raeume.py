"""Modelliert die Einrichtung der begehbaren Bonner Läden und schreibt src/world/bonnshops.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_raeume.py     (Probe: NUR=<Name,…>, BONN_OUT=<Pfad>)
Wie `laden.py`: Meter, Fuß bei y = 0, Vorderseite +z; Wandmöbel haben den Rücken bei z = 0, alles andere die Mitte. `stoff` nimmt die Farbe der
Aufstellung an. Aufgestellt von src/world/bonnRooms.ts, Kästen für die Kollision in src/world/bonnShopLayout.ts. Waren und Beschriftung erfunden.
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bonn_laeden  # noqa: E402
import hof  # noqa: E402
from autos import TAU, export, make, scene  # noqa: E402
from baustelle import beam  # noqa: E402
from karosserie import Teile  # noqa: E402
from laden import bottle, can, packet  # noqa: E402
from moebel import lathe  # noqa: E402

T, T2, L, S = 'stoff', 'stoff2', 'licht', 'schirm'
BLACK, DARK, STEEL, CHROME, WHITE = 0x17181a, 0x2a2d31, 0x8d949b, 0xc9ced3, 0xf0efe8
WOOD, WOODD, OAK, BRASS, PAPER = 0x9a6c40, 0x5a3a22, 0xc09a68, 0xc9a24a, 0xe9e2d0
CLOTH = (0x2b3a55, 0x8c2f34, 0xd8cdb8, 0x4a5a42, 0x1d1f24, 0xb98a5a, 0x7a8ea6, 0xc4b0b8, 0x5a4636, 0xe6e4de)
BOOKS = (0x9c2f2f, 0x2f5a8a, 0xd9b24a, 0x4a7a4a, 0xe4ddd0, 0x7a4a7a, 0xc8703a, 0x2f3338, 0x3a8a8a)
BREAD = (0xb5702c, 0xc98a3c, 0xd9a35a, 0x8a5220)


def neu():
    t = Teile()
    return t.on, t


def frame(on, w, h, d, c, y0=0.0, back=None):
    """Offener Schrank: Seiten, Boden, Deckel, Rückwand."""
    for s in (-1, 1):
        on(c).rbox((0.04, h, d), (s * (w / 2 - 0.02), y0 + h / 2, d / 2), 0.006)
    on(c).rbox((w, 0.04, d), (0, y0 + h - 0.02, d / 2), 0.006)
    on(c).rbox((w - 0.08, 0.08, d - 0.03), (0, y0 + 0.04, d / 2 - 0.01), 0)
    on(back if back is not None else c).rbox((w - 0.06, h - 0.04, 0.02), (0, y0 + h / 2, 0.012), 0)


def price(on, x, y, z, w=0.07):
    on(WHITE).rbox((w, 0.035, 0.004), (x, y, z), 0)
    on(DARK).rbox((w * 0.55, 0.008, 0.002), (x, y, z + 0.003), 0)


def fold(on, x, y, z, c, n=3, w=0.28, d=0.32):
    """Stapel gefalteter Wäsche."""
    for k in range(n):
        q = c if isinstance(c, int) else c[k % len(c)]
        on(q).rbox((w - 0.01 * (k % 2), 0.042, d), (x, y + 0.022 + k * 0.045, z), 0.013)
    return y + n * 0.045


def garment(on, x, y, z, c, l, face='x', w=0.42):
    """Kleidungsstück am Bügel, quer (face x) oder nach vorn (face z): Schultern, Leib, Ärmel, Haken."""
    if face == 'x':
        P = lambda u, v, o: (x + o, y + v, z + u)
    else:
        P = lambda u, v, o: (x + u, y + v, z + o)
    n = (lambda s: (s, 0, 0)) if face == 'x' else (lambda s: (0, 0, s))
    h = w / 2
    for s in (-1, 1):
        o = s * (0.022 if face == 'x' else 0.05)
        on(c).face([P(-0.05, 0, o * 0.5), P(0.05, 0, o * 0.5), P(h, -0.09, o * 0.7), P(h * 0.9, -l, o), P(-h * 0.9, -l, o), P(-h, -0.09, o * 0.7)], n(s))
        e = 1 if face == 'x' else 0
        on(c).face([P(s * h, -0.09, -0.02), P(s * h, -0.09, 0.02), P(s * h * 0.9, -l, 0.022 if e else 0.05), P(s * h * 0.9, -l, -0.022 if e else -0.05)], (0, 0, s) if e else (s, 0, 0))
        on(c).face([P(s * 0.05, 0, -0.012), P(s * 0.05, 0, 0.012), P(s * h, -0.09, 0.02), P(s * h, -0.09, -0.02)], (0, 1, 0))
        if face == 'z':
            on(c).tube([P(s * h * 0.86, -0.1, 0), P(s * h * 1.16, -0.32, 0.01), P(s * h * 1.18, -0.56, 0.02)], 0.045, seg=6)
    on(STEEL).tube([P(0, 0, 0), P(0, 0.05, 0)], 0.004, seg=4)


# ---------------------------------------------------------------- Bäckerei

def bread_wall():
    """Brotwand 3,4 x 2,3 x 0,5 m: schräge Holzböden mit Laiben, Stangen, Kränzen, darunter Mehlsäcke und Körbe."""
    on, t = neu()
    rnd = random.Random(4)
    frame(on, 3.4, 2.3, 0.5, WOOD, 0, 0xd9c3a0)
    for x in (-0.57, 0.57):
        on(WOOD).rbox((0.03, 2.2, 0.46), (x, 1.13, 0.25), 0)
    for lv, y in enumerate((0.72, 1.16, 1.6)):
        for k in range(3):
            x0 = -1.66 + k * 1.13
            for j in range(4):
                beam(on(OAK), (x0 + 0.02, y + 0.07 - j * 0.035, 0.08 + j * 0.115), (x0 + 1.05, y + 0.07 - j * 0.035, 0.08 + j * 0.115), 0.08, 0.018)
            on(WOODD).rbox((1.06, 0.06, 0.02), (x0 + 0.535, y - 0.01, 0.48), 0)
            price(on, x0 + 0.3, y - 0.01, 0.494, 0.12)
            price(on, x0 + 0.8, y - 0.01, 0.494, 0.12)
            kind, c = (lv + k) % 4, BREAD[(lv * 2 + k) % 4]
            if kind == 0:
                for i in range(4):
                    x = x0 + 0.17 + i * 0.25
                    on(c).ellipsoid((x, y + 0.13, 0.26), (0.11, 0.075, 0.17), 10, 6)
                    for j in range(3):
                        beam(on(0xf0dcb0), (x - 0.05, y + 0.2, 0.18 + j * 0.07), (x + 0.05, y + 0.2, 0.2 + j * 0.07), 0.014, 0.008)
            elif kind == 1:
                for i in range(7):
                    x = x0 + 0.11 + i * 0.145
                    on(c).ellipsoid((x, y + 0.11, 0.26), (0.045, 0.045, 0.2), 8, 5)
            elif kind == 2:
                for i in range(3):
                    for r in range(2):
                        on(BREAD[(i + r) % 4]).ellipsoid((x0 + 0.2 + i * 0.33, y + 0.13 - r * 0.05, 0.16 + r * 0.22), (0.13, 0.065, 0.1), 10, 5)
            else:
                for i in range(12):
                    on(rnd.choice(BREAD)).ellipsoid((x0 + 0.1 + (i % 6) * 0.17, y + 0.11 - (i // 6) * 0.05, 0.17 + (i // 6) * 0.2), (0.07, 0.045, 0.08), 8, 5)
    on(L).rbox((3.2, 0.02, 0.05), (0, 2.245, 0.42), 0)
    on(WOODD).rbox((3.44, 0.16, 0.05), (0, 2.18, 0.5), 0.01)
    for k in range(3):
        x = -1.12 + k * 1.12
        on(0xd8c8a4).ellipsoid((x - 0.2, 0.3, 0.26), (0.2, 0.24, 0.16), 10, 6)
        on(0xb0a078).tube([(x - 0.2, 0.5, 0.26), (x - 0.2, 0.56, 0.26)], 0.05, seg=8)
        lathe(on(0x9a7038), [(0.15, 0.08), (0.2, 0.3), (0.21, 0.32), (0.18, 0.3)], x + 0.24, 0.26, 12)
        for j in range(5):
            on(BREAD[j % 4]).tube([(x + 0.24 + 0.08 * math.cos(j * 1.25), 0.2, 0.26 + 0.08 * math.sin(j * 1.25)), (x + 0.24 + 0.14 * math.cos(j * 1.25), 0.62, 0.26 + 0.1 * math.sin(j * 1.25))], 0.032, seg=7)
    return t.skins


# ---------------------------------------------------------------- Kleidung

def clothes_wall():
    """Kleiderwand 2,4 x 2,25 x 0,5 m: Rückwand, Bord mit Pullovern, Stange mit Jacken, unten Schubfächer mit Hosen."""
    on, t = neu()
    on(T).rbox((2.4, 2.25, 0.04), (0, 1.125, 0.02), 0.006)
    on(OAK).rbox((2.4, 0.035, 0.42), (0, 1.86, 0.23), 0.006)
    on(OAK).rbox((2.4, 0.3, 0.46), (0, 0.15, 0.25), 0.008)
    on(L).rbox((2.2, 0.012, 0.03), (0, 1.838, 0.4), 0)
    for x in (-1.1, 0, 1.1):
        beam(on(BLACK), (x, 1.68, 0.04), (x, 1.68, 0.28), 0.02, 0.02)
    on(BLACK).tube([(-1.14, 1.68, 0.27), (1.14, 1.68, 0.27)], 0.013, seg=6)
    x, k = -1.05, 0
    while x < 1.06:
        c = CLOTH[(k // 4 * 3) % 10]
        garment(on, x, 1.62, 0.27, c, (0.78, 0.92, 0.66, 1.05)[k // 4 % 4])
        x += 0.07 if k % 4 != 3 else 0.12
        k += 1
    for i in range(7):
        fold(on, -1.0 + i * 0.335, 1.878, 0.24, CLOTH[(i * 7 + 2) % 10], 3 + i % 3)
        fold(on, -1.0 + i * 0.335, 0.3, 0.26, (0x33476b, 0x22314d, 0x54678a)[i % 3], 2 + i % 2)
    return t.skins


def round_rack():
    """Kleiderkarussell, Durchmesser 1,2 m, 1,45 m hoch."""
    on, t = neu()
    for k in range(4):
        a = k / 4 * TAU + 0.4
        beam(on(CHROME), (0, 0.05, 0), (0.42 * math.cos(a), 0.03, 0.42 * math.sin(a)), 0.04, 0.03)
    on(CHROME).tube([(0, 0.03, 0), (0, 1.4, 0)], 0.02, seg=8)
    on(CHROME).tube([(0.36 * math.cos(i / 20 * TAU), 1.38, 0.36 * math.sin(i / 20 * TAU)) for i in range(21)], 0.012, seg=5, caps=False)
    for k in range(3):
        a = k / 3 * TAU
        beam(on(CHROME), (0, 1.38, 0), (0.36 * math.cos(a), 1.38, 0.36 * math.sin(a)), 0.015, 0.015)
    n = 26
    for k in range(n):
        a, c, l = k / n * TAU, CLOTH[(k // 4 * 3 + 1) % 10], (0.8, 0.95, 0.7)[k // 4 % 3]
        u, v = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
        P = lambda r, h, o: (u[0] * r + v[0] * o, h, u[1] * r + v[1] * o)
        for s in (-1, 1):
            on(c).face([P(0.31, 1.34, 0.01 * s), P(0.41, 1.34, 0.01 * s), P(0.58, 1.25, 0.018 * s), P(0.56, 1.34 - l, 0.026 * s), P(0.17, 1.34 - l, 0.02 * s), P(0.15, 1.25, 0.012 * s)], (v[0] * s, 0, v[1] * s))
        on(c).face([P(0.58, 1.25, -0.018), P(0.58, 1.25, 0.018), P(0.56, 1.34 - l, 0.026), P(0.56, 1.34 - l, -0.026)], (u[0], 0, u[1]))
        on(c).face([P(0.41, 1.34, -0.01), P(0.41, 1.34, 0.01), P(0.58, 1.25, 0.018), P(0.58, 1.25, -0.018)], (u[0] * 0.4, 1, u[1] * 0.4))
    on(T).rbox((0.24, 0.17, 0.02), (0, 1.5, 0), 0.004)
    on(WHITE).rbox((0.16, 0.05, 0.024), (0, 1.51, 0), 0)
    return t.skins


def sweater_table():
    """Auslegetisch 1,6 x 0,95 x 0,85 m mit Stapeln, Hemden und kleinem Aufsteller."""
    on, t = neu()
    on(OAK).rbox((1.6, 0.05, 0.95), (0, 0.8, 0), 0.01)
    on(OAK).rbox((1.4, 0.03, 0.78), (0, 0.3, 0), 0.006)
    for sx in (-1, 1):
        for sz in (-1, 1):
            on(BLACK).rbox((0.045, 0.78, 0.045), (sx * 0.74, 0.39, sz * 0.41), 0.004)
    for i in range(4):
        for j in range(2):
            fold(on, -0.57 + i * 0.38, 0.825, -0.23 + j * 0.46, CLOTH[(i * 3 + j * 4) % 10], 2 + (i + j) % 4, 0.31, 0.36)
        fold(on, -0.5 + i * 0.33, 0.315, 0, CLOTH[(i * 7 + 1) % 10], 4, 0.29, 0.5)
    on(T).rbox((0.2, 0.26, 0.014), (0, 1.2, 0), 0.003)
    on(BLACK).tube([(0, 0.82, 0), (0, 1.08, 0)], 0.006, seg=5)
    on(WHITE).rbox((0.13, 0.04, 0.018), (0, 1.23, 0), 0)
    return t.skins


def mannequin():
    """Kleiderpuppe ohne Gesicht, 1,85 m, in Mantel (Farbe der Aufstellung), Hose und Schal."""
    on, t = neu()
    SKIN = 0xe6e0d4

    def body(c, rows, n=14):
        on(c).grid([[(x + rx * math.cos(i / n * TAU), y, z + rz * math.sin(i / n * TAU)) for i in range(n + 1)] for x, y, z, rx, rz in rows], lambda p, r=rows: (p[0] - r[0][0], 0, p[2] - r[0][2]))
    lathe(on(CHROME), [(0.2, 0), (0.2, 0.012), (0.0, 0.016)], 0, 0, 18)
    for s in (-1, 1):
        on(0x2a2320).ellipsoid((s * 0.09, 0.06, 0.05), (0.045, 0.045, 0.12), 10, 5)
        body(0x2c3444, [(s * 0.09, 0.06, 0, 0.065, 0.07), (s * 0.09, 0.5, 0, 0.07, 0.075), (s * 0.095, 0.86, 0, 0.1, 0.1)])
        body(T, [(s * 0.3, 0.86, 0.05, 0.04, 0.045), (s * 0.285, 1.12, 0.0, 0.05, 0.052), (s * 0.235, 1.38, 0, 0.06, 0.062), (s * 0.17, 1.5, 0, 0.05, 0.06)])
        on(SKIN).ellipsoid((s * 0.305, 0.8, 0.07), (0.03, 0.07, 0.04), 8, 5)
        on(T2).face([(s * 0.03, 1.12, 0.163), (s * 0.11, 1.36, 0.152), (s * 0.09, 1.5, 0.1), (s * 0.04, 1.5, 0.12)], (0, 0, 1))
    body(T, [(0, 0.7, 0, 0.225, 0.165), (0, 0.95, 0, 0.2, 0.145), (0, 1.12, 0, 0.175, 0.13), (0, 1.33, 0, 0.205, 0.138), (0, 1.46, 0, 0.21, 0.11), (0, 1.53, 0, 0.09, 0.08)], 20)
    for y in (0.85, 0.98, 1.1):
        on(BLACK).ellipsoid((0.04, y, 0.158), (0.012, 0.012, 0.006), 6, 4)
    body(SKIN, [(0, 1.5, 0, 0.055, 0.055), (0, 1.62, 0.005, 0.05, 0.052)])
    on(SKIN).ellipsoid((0, 1.73, 0.01), (0.078, 0.12, 0.095), 14, 9)
    on(0xb8322c).tube([(0.085 * math.cos(i / 12 * TAU), 1.54, 0.08 * math.sin(i / 12 * TAU)) for i in range(13)], 0.032, seg=7, caps=False)
    on(0xb8322c).tube([(0.03, 1.52, 0.11), (0.05, 1.3, 0.175), (0.05, 1.1, 0.17)], 0.028, seg=6)
    return t.skins


def cabins():
    """Zwei Umkleidekabinen, 2,4 x 2,2 x 1,2 m, eine offen mit Spiegel und Hocker, eine mit zugezogenem Vorhang; Rücken bei z = 0."""
    on, t = neu()
    for x in (-1.18, 0, 1.18):
        on(0xe2d9c8).rbox((0.04, 2.1, 1.2), (x, 1.05, 0.6), 0.004)
    on(0xe2d9c8).rbox((2.4, 2.1, 0.03), (0, 1.05, 0.015), 0)
    on(OAK).rbox((2.42, 0.12, 0.06), (0, 2.14, 1.18), 0.008)
    on(BRASS).tube([(-1.16, 2.04, 1.16), (1.16, 2.04, 1.16)], 0.012, seg=6)
    on(0xb9ced6).rbox((0.5, 1.5, 0.012), (-0.59, 1.15, 0.04), 0)
    on(OAK).rbox((0.56, 1.56, 0.01), (-0.59, 1.15, 0.034), 0)
    lathe(on(T), [(0.18, 0.4), (0.19, 0.44), (0.17, 0.48), (0.0, 0.485)], -0.85, 0.35, 14)
    lathe(on(WOODD), [(0.16, 0.0), (0.15, 0.4)], -0.85, 0.35, 10)

    def curtain(x0, x1, n):
        rows = [[(x0 + (x1 - x0) * i / n, y, 1.16 + 0.035 * math.sin(i * 1.9) * k) for i in range(n + 1)] for y, k in ((2.03, 0.6), (1.2, 1.0), (0.08, 1.2))]
        on(T).grid(rows, (0, 0, 1))
        on(T2).grid([[(a, b, c - 0.012) for a, b, c in r] for r in rows], (0, 0, -1))
    curtain(0.03, 1.15, 30)
    curtain(-0.3, -0.03, 14)
    garment(on, -0.35, 1.75, 0.08, CLOTH[1], 0.7, 'z', 0.36)
    for i, x in enumerate((-0.59, 0.59)):
        on(BRASS).rbox((0.12, 0.09, 0.01), (x, 2.14, 1.214), 0)
        on(WOODD).rbox((0.015 if i == 0 else 0.05, 0.05, 0.004), (x, 2.14, 1.221), 0)
    return t.skins


def mirror():
    """Standspiegel 0,7 x 1,9 m, leicht geneigt."""
    on, t = neu()
    q = lambda y: -0.12 * (y - 0.05) / 1.85
    for s in (-1, 1):
        beam(on(WOODD), (s * 0.33, 0.03, 0.05), (s * 0.33, 1.92, q(1.92) + 0.05), 0.045, 0.04)
        beam(on(WOODD), (s * 0.33, 1.3, -0.05), (s * 0.33, 0.02, -0.34), 0.03, 0.03)
    for y in (0.12, 1.9):
        beam(on(WOODD), (-0.33, y, q(y) + 0.05), (0.33, y, q(y) + 0.05), 0.045, 0.04)
    on(0xc4d8e0).face([(-0.31, 0.14, q(0.14) + 0.062), (0.31, 0.14, q(0.14) + 0.062), (0.31, 1.88, q(1.88) + 0.062), (-0.31, 1.88, q(1.88) + 0.062)], (0, 0.06, 1))
    on(0xe4eef2).face([(-0.2, 0.5, q(0.5) + 0.065), (-0.12, 0.5, q(0.5) + 0.065), (0.16, 1.7, q(1.7) + 0.065), (0.02, 1.7, q(1.7) + 0.065)], (0, 0.06, 1))
    return t.skins


# ---------------------------------------------------------------- Schuhe

def shoe(on, x, y, z, c, kind=0, ry=0):
    """Schuh, Spitze nach +z: 0 Halbschuh, 1 Turnschuh, 2 Stiefel."""
    sole = 0xf2f0ea if kind == 1 else 0x2a2018
    on(sole).ellipsoid((x, y + 0.015, z + 0.01), (0.045, 0.017, 0.135), 10, 4)
    on(c).ellipsoid((x, y + 0.042, z + 0.055), (0.041, 0.036, 0.085), 10, 5)
    on(c).ellipsoid((x, y + 0.055, z - 0.06), (0.038, 0.05, 0.062), 10, 5)
    if kind == 2:
        lathe(on(c), [(0.037, 0.05), (0.038, 0.16), (0.045, 0.27), (0.038, 0.272)], x, z - 0.06, 9, y)
    else:
        on(BLACK).ellipsoid((x, y + 0.092, z - 0.055), (0.026, 0.014, 0.045), 8, 4)
        on(WHITE if kind == 1 else BLACK).rbox((0.03, 0.006, 0.06), (x, y + 0.078, z + 0.015), 0)


def shoe_wall():
    """Schuhwand 2,4 x 2,2 x 0,35 m: sechs beleuchtete Borde, unten Kartons."""
    on, t = neu()
    cs = (0x2a1c14, 0x6a3f22, 0x1b1c20, 0x9a3530, 0xd8d2c4, 0x3a5a86, 0xb98a5a, 0x4f6a4a)
    on(0xe4ddd0).rbox((2.4, 2.2, 0.03), (0, 1.1, 0.015), 0)
    for x in (-1.18, 0, 1.18):
        on(OAK).rbox((0.035, 2.2, 0.34), (x, 1.1, 0.17), 0.004)
    on(T).rbox((2.4, 0.2, 0.05), (0, 2.12, 0.33), 0.008)
    for lv in range(5):
        y = 0.62 + lv * 0.29
        on(OAK).rbox((2.32, 0.022, 0.31), (0, y, 0.165), 0.003)
        on(L).rbox((2.2, 0.006, 0.02), (0, y - 0.014, 0.3), 0)
        for i in range(10):
            k = (lv + i // 5) % 3
            if k == 2 and lv < 5:
                k = 2 if lv == 0 else 1
            x = -1.05 + (i % 5) * 0.225 + (0 if i < 5 else 1.18)
            shoe(on, x, y + 0.011, 0.17, cs[(lv * 3 + i // 5 * 2 + i % 5) % 8], k if k != 2 or lv == 4 else 0)
            if i % 5 == 2:
                price(on, x, y, 0.325)
    for i in range(10):
        for j in range(4):
            on((0xd8c8a4, WHITE, 0x3a4a5e, 0xb8322c)[(i * 3 + j) % 4]).rbox((0.215, 0.125, 0.3), (-1.045 + (i % 5) * 0.225 + (0 if i < 5 else 1.17), 0.07 + j * 0.13, 0.17), 0)
            on(WHITE).rbox((0.08, 0.04, 0.004), (-1.045 + (i % 5) * 0.225 + (0 if i < 5 else 1.17), 0.07 + j * 0.13, 0.322), 0)
    return t.skins


def shoe_bench():
    """Anprobebank 1,6 x 0,6 m mit Polster, Fußspiegel und einem offenen Karton."""
    on, t = neu()
    for x in (-0.7, 0.7):
        beam(on(BLACK), (x, 0.02, -0.2), (x, 0.02, 0.2), 0.04, 0.03)
        on(BLACK).rbox((0.04, 0.36, 0.04), (x, 0.2, 0), 0.004)
    on(T).rbox((1.6, 0.12, 0.5), (0, 0.42, 0), 0.05)
    on(CHROME).tube([(-0.35, 0.02, 0.42), (0.05, 0.02, 0.42)], 0.014, seg=6)
    on(OAK).rbox((0.4, 0.34, 0.02), (-0.15, 0.2, 0.42), 0.004)
    on(0xc4d8e0).rbox((0.35, 0.29, 0.004), (-0.15, 0.2, 0.432), 0)
    on(0xd8c8a4).rbox((0.22, 0.1, 0.3), (0.5, 0.05, 0.42), 0)
    shoe(on, 0.46, 0.1, 0.42, 0x9a3530, 1)
    shoe(on, 0.55, 0.1, 0.42, 0x9a3530, 1)
    shoe(on, 0.25, 0.48, 0, 0x2a1c14)
    return t.skins


# ---------------------------------------------------------------- Optiker, Apotheke, Arzt

def glasses(on, x, y, z, c, glass=0xaac4cc):
    for s in (-1, 1):
        on(c).tube([(x + s * 0.034 + 0.027 * math.cos(i / 10 * TAU), y + 0.021 * math.sin(i / 10 * TAU), z) for i in range(11)], 0.0036, seg=4, caps=False)
        on(glass).face([(x + s * 0.034 + 0.025 * math.cos(i / 10 * TAU), y + 0.019 * math.sin(i / 10 * TAU), z - 0.001) for i in range(10)], (0, 0, 1))
        on(c).tube([(x + s * 0.061, y + 0.006, z), (x + s * 0.064, y + 0.002, z - 0.11)], 0.003, seg=4)
    on(c).tube([(x - 0.008, y + 0.006, z), (x + 0.008, y + 0.006, z)], 0.0036, seg=4)


def glasses_wall():
    """Brillenwand 2,4 x 2,2 x 0,3 m: Leuchtfelder mit sechs Reihen Fassungen, Spiegelstreifen in der Mitte, Schubladen."""
    on, t = neu()
    on(T).rbox((2.4, 2.2, 0.06), (0, 1.1, 0.03), 0.008)
    on(WHITE).rbox((2.4, 0.6, 0.3), (0, 0.3, 0.15), 0.01)
    for i in range(6):
        on(0xd8d6ce).rbox((0.37, 0.24, 0.01), (-1.0 + i * 0.4, 0.44, 0.303), 0)
        on(0xd8d6ce).rbox((0.37, 0.24, 0.01), (-1.0 + i * 0.4, 0.17, 0.303), 0)
        on(CHROME).rbox((0.12, 0.012, 0.02), (-1.0 + i * 0.4, 0.5, 0.312), 0)
        on(CHROME).rbox((0.12, 0.012, 0.02), (-1.0 + i * 0.4, 0.23, 0.312), 0)
    on(0xc4d8e0).rbox((0.34, 1.4, 0.01), (0, 1.4, 0.065), 0)
    cs = (BLACK, 0x6a3f22, 0x9a2a2a, BRASS, 0x2a4a7a, STEEL, 0x3a6a4a)
    for s in (-1, 1):
        on(0xf2f0e8).rbox((0.92, 1.42, 0.012), (s * 0.68, 1.4, 0.064), 0)
        for e in (-1, 1):
            on(L).rbox((0.018, 1.42, 0.02), (s * 0.68 + e * 0.46, 1.4, 0.075), 0)
        for r in range(6):
            y = 0.8 + r * 0.235
            on(CHROME).rbox((0.88, 0.008, 0.1), (s * 0.68, y - 0.028, 0.115), 0)
            for i in range(5):
                glasses(on, s * 0.68 - 0.34 + i * 0.17, y, 0.165, cs[(r * 2 + i * 3 + (s > 0)) % 7], 0x4a5258 if r == 5 else 0xb4ccd2)
    return t.skins


def eye_test():
    """Sehtestplatz: Behandlungsstuhl und schwenkbares Phoropter an der Säule, 1,3 x 1,0 m."""
    on, t = neu()
    lathe(on(DARK), [(0.3, 0), (0.3, 0.04), (0.06, 0.07), (0.05, 0.4)], -0.3, 0, 16)
    on(T).rbox((0.52, 0.12, 0.5), (-0.3, 0.46, 0), 0.04)
    on(T).rbox((0.48, 0.66, 0.1), (-0.3, 0.86, -0.24), 0.04)
    for s in (-1, 1):
        on(DARK).rbox((0.06, 0.05, 0.36), (-0.3 + s * 0.29, 0.66, 0.02), 0.02)
    lathe(on(WHITE), [(0.22, 0), (0.22, 0.05), (0.05, 0.08), (0.045, 1.6), (0.0, 1.62)], 0.42, -0.15, 14)
    beam(on(WHITE), (0.42, 1.45, -0.15), (-0.26, 1.45, 0.24), 0.06, 0.07)
    on(DARK).tube([(-0.26, 1.43, 0.24), (-0.28, 1.28, 0.26)], 0.018, seg=6)
    for s in (-1, 1):
        on(DARK).tube([(-0.28 + s * 0.09, 1.2, 0.22), (-0.28 + s * 0.09, 1.2, 0.3)], 0.1, seg=18)
        on(CHROME).tube([(-0.28 + s * 0.09, 1.2, 0.3), (-0.28 + s * 0.09, 1.2, 0.306)], 0.075, seg=16)
        on(BLACK).tube([(-0.28 + s * 0.05, 1.2, 0.306), (-0.28 + s * 0.05, 1.2, 0.31)], 0.018, seg=8)
    on(WHITE).rbox((0.44, 0.03, 0.36), (0.42, 0.8, 0.1), 0.01)
    on(DARK).rbox((0.28, 0.2, 0.02), (0.42, 0.95, 0.02), 0.006)
    on(S).rbox((0.25, 0.17, 0.004), (0.42, 0.95, 0.032), 0)
    return t.skins


def eye_chart():
    """Leuchttafel für den Sehtest, 0,6 x 0,9 m, für die Wand (Unterkante y = 0)."""
    on, t = neu()
    on(DARK).rbox((0.62, 0.92, 0.05), (0, 0.46, 0.025), 0.006)
    on(L).rbox((0.56, 0.86, 0.006), (0, 0.46, 0.052), 0)
    for r, n in enumerate((1, 2, 3, 4, 5, 6)):
        s = 0.15 * 0.74 ** r
        y = 0.79 - sum(0.15 * 0.74 ** k + 0.035 for k in range(r))
        for i in range(n):
            x, g = (i - (n - 1) / 2) * s * 1.7, (i * 5 + r * 3) % 4
            for a, b, w, h in ((0, 0.4, 1, 0.2), (0, 0, 1, 0.2), (0, -0.4, 1, 0.2), (-0.4, 0, 0.2, 1)):  # Snellen-Haken, viermal gedreht
                for _ in range(g):
                    a, b, w, h = -b, a, h, w
                on(BLACK).rbox((w * s, h * s, 0.002), (x + a * s, y + b * s, 0.057), 0)
    return t.skins


def pharmacy_wall():
    """Apothekenschrank 3,2 x 2,3 x 0,42 m: Generalalphabet aus Schubladen, darüber Borde mit Schachteln und Standgefäßen."""
    on, t = neu()
    rnd = random.Random(12)
    frame(on, 3.2, 2.3, 0.42, OAK, 0, 0xefe9dc)
    for i in range(12):
        for j in range(4):
            x, y = -1.43 + i * 0.26, 0.17 + j * 0.22
            on(WHITE).rbox((0.25, 0.205, 0.02), (x, y, 0.42), 0)
            on(PAPER).rbox((0.12, 0.045, 0.004), (x, y + 0.045, 0.433), 0)
            on(DARK).rbox((0.07, 0.01, 0.002), (x, y + 0.045, 0.436), 0)
            on(BRASS).ellipsoid((x, y - 0.03, 0.438), (0.014, 0.014, 0.012), 6, 4)
    on(OAK).rbox((3.2, 0.04, 0.46), (0, 0.985, 0.23), 0.006)
    box = (WHITE, 0x3a7ac8, 0x3fa06a, 0xd84a3a, 0xf0c040, 0x7a5ab0, 0xe88a9a, 0x58b0c0)
    for lv, y in enumerate((1.005, 1.34, 1.66, 1.98)):
        if lv:
            on(OAK).rbox((3.12, 0.022, 0.34), (0, y - 0.011, 0.18), 0)
        x = -1.52
        if lv == 3:
            while x < 1.45:
                c = rnd.choice((0xf4f2ec, 0x6a3a1c, 0xf4f2ec, 0x2a4a6a))
                lathe(on(c), [(0.06, 0), (0.07, 0.03), (0.07, 0.15), (0.045, 0.18)], x + 0.08, 0.2, 10, y)
                lathe(on(BRASS), [(0.05, 0.18), (0.05, 0.2), (0.015, 0.215), (0.0, 0.225)], x + 0.08, 0.2, 8, y)
                on(PAPER).rbox((0.08, 0.05, 0.006), (x + 0.08, y + 0.09, 0.269), 0)
                x += 0.185
            continue
        while x < 1.48:
            c, w, h, n = rnd.choice(box), rnd.choice((0.07, 0.1, 0.13)), rnd.uniform(0.12, 0.25), rnd.randint(2, 4)
            for _ in range(n):
                if x + w > 1.53:
                    break
                packet(on, x + w / 2, y, 0.24, c, w - 0.006, h, 0.14)
                x += w
            x += 0.015
    on(L).rbox((3.0, 0.014, 0.03), (0, 2.25, 0.38), 0)
    on(0xc8141c).rbox((0.1, 0.34, 0.03), (0, 2.12, 0.45), 0)
    on(0xc8141c).rbox((0.34, 0.1, 0.03), (0, 2.12, 0.45), 0)
    return t.skins


# ---------------------------------------------------------------- Bücher, Geschenke, Blumen

def book(on, x, y, z, c, w, h, d):
    on(c).rbox((w, h, d), (x, y + h / 2, z), 0)
    on(PAPER).rbox((w * 0.6, h * 0.12, 0.002), (x, y + h * 0.72, z + d / 2 + 0.001), 0)


def book_table():
    """Büchertisch 1,7 x 1,0 m: Stapel mit Neuerscheinungen, zwei Aufsteller, Bücher unter der Platte."""
    on, t = neu()
    rnd = random.Random(6)
    on(OAK).rbox((1.7, 0.05, 1.0), (0, 0.76, 0), 0.01)
    on(OAK).rbox((1.5, 0.03, 0.8), (0, 0.22, 0), 0.006)
    for sx in (-1, 1):
        for sz in (-1, 1):
            on(WOODD).rbox((0.07, 0.74, 0.07), (sx * 0.77, 0.37, sz * 0.42), 0.008)
    for i in range(6):
        for j in range(3):
            c, n, w, d = rnd.choice(BOOKS), rnd.randint(2, 6), 0.17, 0.24
            x, z = -0.68 + i * 0.272, -0.32 + j * 0.32
            for k in range(n):
                on(c).rbox((w, 0.03, d), (x + rnd.uniform(-0.004, 0.004), 0.802 + k * 0.033, z), 0)
                on(PAPER).rbox((w - 0.012, 0.022, 0.003), (x + 0.004, 0.802 + k * 0.033, z + d / 2 + 0.001), 0)
            on(WHITE).rbox((w * 0.65, 0.002, d * 0.16), (x, 0.819 + (n - 1) * 0.033, z - 0.05), 0)
            on(BOOKS[(i + j * 2 + 3) % 9]).rbox((w * 0.6, 0.002, d * 0.3), (x, 0.819 + (n - 1) * 0.033, z + 0.05), 0)
    x = -0.7
    while x < 0.66:
        w, h = rnd.uniform(0.025, 0.05), rnd.uniform(0.18, 0.26)
        for s in (-1, 1):
            on(rnd.choice(BOOKS)).rbox((w, h, 0.17), (x + w / 2, 0.235 + h / 2, s * 0.26), 0)
        x += w + 0.002
    return t.skins


def gift_table():
    """Geschenketisch 1,7 x 1,0 m, zwei Stufen: Tassen, Kerzen, Vasen, Schachteln mit Schleife, Bilderrahmen."""
    on, t = neu()
    on(T).rbox((1.7, 0.05, 1.0), (0, 0.72, 0), 0.01)
    on(T).rbox((1.5, 0.67, 0.8), (0, 0.35, 0), 0.01)
    on(OAK).rbox((1.1, 0.22, 0.46), (0, 0.855, 0), 0.01)
    for i in range(6):  # Tassen
        x, c = -0.74 + (i % 3) * 0.13, (0xd84a3a, 0xf2efe6, 0x3a6a9a, 0xe8b83a, 0x5a8a5a, 0x2a2d31)[i]
        z = 0.3 + (i // 3) * 0.13
        lathe(on(c), [(0.036, 0), (0.042, 0.09), (0.036, 0.088), (0.032, 0.012)], x, z, 11, 0.745)
        on(c).tube([(x + 0.04, 0.81, z), (x + 0.07, 0.8, z), (x + 0.07, 0.77, z), (x + 0.04, 0.765, z)], 0.007, seg=5)
    for i in range(7):  # Kerzen
        x, z, h = -0.2 + (i % 4) * 0.12, 0.34 + (i // 4) * 0.09, (0.1, 0.16, 0.13)[i % 3]
        lathe(on((0xe9dcc0, 0xb8443a, 0x6a8a78, 0xd8c0a0)[i % 4]), [(0.032, 0), (0.032, h), (0.0, h - 0.004)], x, z, 10, 0.745)
        on(BLACK).tube([(x, 0.745 + h, z), (x, 0.76 + h, z)], 0.002, seg=3)
    for i in range(4):  # Vasen
        x, c = -0.42 + i * 0.27, (0x2f6a78, 0xe4e0d6, 0xb8703a, 0x44506a)[i]
        k = 0.8 + 0.15 * (i % 3)
        lathe(on(c), [(0.045, 0), (0.08 * k, 0.09 * k), (0.03, 0.24 * k), (0.042, 0.28 * k), (0.03, 0.27 * k)], x, -0.02, 14, 0.965)
    for i in range(5):  # Geschenke
        x, z, s = 0.36 + (i % 3) * 0.17, 0.3 + (i // 3) * 0.15, 0.12 + 0.02 * (i % 2)
        c, b = ((0xb8322c, BRASS), (0x2a5a4a, WHITE), (0xe8e0cc, 0xb8322c), (0x3a4a7a, 0xd8d8e0), (BRASS, 0x7a1f2a))[i]
        on(c).rbox((s, 0.09, s), (x, 0.79, z), 0)
        on(b).rbox((0.02, 0.092, s + 0.003), (x, 0.7905, z), 0)
        on(b).rbox((s + 0.003, 0.092, 0.02), (x, 0.7905, z), 0)
        for e in (-1, 1):
            on(b).ellipsoid((x + e * 0.022, 0.848, z), (0.024, 0.012, 0.012), 7, 4)
    for i in range(5):  # Bilderrahmen auf der Rückseite
        x = -0.64 + i * 0.32
        on((WOODD, BRASS, WHITE)[i % 3]).rbox((0.2, 0.26, 0.018), (x, 0.88, -0.38), 0.004)
        on((0x86a8b8, 0xd8b88a, 0x8aa878)[i % 3]).rbox((0.15, 0.2, 0.004), (x, 0.88, -0.391), 0)
        on((0x86a8b8, 0xd8b88a, 0x8aa878)[i % 3]).rbox((0.15, 0.2, 0.004), (x, 0.88, -0.369), 0)
    return t.skins


def bouquet(on, x, y, z, cs, r=0.12, n=9):
    on(0x46702f).ellipsoid((x, y + 0.02, z), (r, r * 0.7, r), 8, 5)
    for k in range(n):
        a, q = k * 2.4, r * math.sqrt((k + 0.5) / n)
        on(cs[k % len(cs)]).ellipsoid((x + q * math.cos(a), y + 0.11 - 1.8 * q * q + 0.012 * (k % 3), z + q * math.sin(a)), (0.036, 0.03, 0.036), 6, 4)


def florist_table():
    """Bindetisch 2,0 x 0,8 m: Papierrolle, Bänder, Schere, ein fertiger Strauß, Eimer mit Schnittgrün darunter."""
    on, t = neu()
    on(OAK).rbox((2.0, 0.06, 0.8), (0, 0.9, 0), 0.01)
    on(OAK).rbox((1.84, 0.03, 0.6), (0, 0.16, 0), 0.004)
    for sx in (-1, 1):
        for sz in (-1, 1):
            on(WOODD).rbox((0.07, 0.88, 0.07), (sx * 0.92, 0.44, sz * 0.32), 0.006)
    on(0xb99a6a).tube([(-0.9, 1.0, -0.2), (-0.3, 1.0, -0.2)], 0.06, seg=12)
    on(0xc9ac7a).rbox((0.58, 0.004, 0.4), (-0.6, 0.933, 0.08), 0)
    for k in range(5):
        on((0xc8283a, 0xe8e0cc, 0x3a7a4a, 0xd8a83a, 0x7a4a8a)[k]).tube([(0.55 + k * 0.08, 0.99, -0.26), (0.6 + k * 0.08, 0.99, -0.26)], 0.045, seg=12)
    on(CHROME).rbox((0.16, 0.006, 0.02), (-0.05, 0.935, 0.2), 0)
    on(0xc8281c).tube([(0.03, 0.938, 0.2), (0.09, 0.938, 0.23)], 0.012, seg=5)
    lathe(on(0xd9c49a), [(0.03, 0), (0.12, 0.26), (0.115, 0.255)], 0.32, 0.12, 12, 0.93)
    bouquet(on, 0.32, 1.2, 0.12, (0xe0566a, 0xf4f0ea, 0xd890c8), 0.14, 13)
    for k in range(5):
        x = -0.72 + k * 0.36
        lathe(on((0x8f989b, 0x3f4a44)[k % 2]), [(0.1, 0), (0.13, 0.3), (0.12, 0.29)], x, 0, 11, 0.175)
        for j in range(7):
            a = j * 0.9
            on(0x4a7a38).tube([(x + 0.03 * math.cos(a), 0.4, 0.03 * math.sin(a)), (x + 0.12 * math.cos(a), 0.68 + 0.03 * (j % 3), 0.12 * math.sin(a))], lambda u: 0.012 + 0.02 * u, seg=5)
    return t.skins


def flower_wall():
    """Blumenwand 2,4 x 2,1 x 0,55 m: drei Stufen mit Zinkeimern, oben Töpfe mit Hängepflanzen."""
    on, t = neu()
    pal = ((0xc8283a, 0xe0566a), (0xf0b820, 0xf5d46a), (0xf4f0ea, 0xe8c8d4), (0xb04a9a, 0xd890c8), (0xe8762a, 0xf0a860), (0x6a5ab0, 0x9a8ad0))
    for x in (-1.15, 1.15):
        on(WOODD).rbox((0.05, 2.1, 0.05), (x, 1.05, 0.04), 0.004)
    for lv, (y, z, d) in enumerate(((0.12, 0.4, 0.3), (0.58, 0.24, 0.3), (1.04, 0.16, 0.28))):
        on(OAK).rbox((2.4, 0.035, d), (0, y - 0.018, z), 0.005)
        for k in range(8):
            x = -1.02 + k * 0.291
            lathe(on((0x9aa3a6, 0x868f92)[k % 2]), [(0.08, 0), (0.105, 0.2), (0.11, 0.205), (0.095, 0.195)], x, z, 11, y)
            bouquet(on, x, y + 0.26, z, pal[(k * 2 + lv * 3 + k // 3) % 6], 0.125, 9)
        price(on, -0.3, y - 0.018, z + d / 2 + 0.004, 0.12)
        price(on, 0.7, y - 0.018, z + d / 2 + 0.004, 0.12)
    on(OAK).rbox((2.4, 0.035, 0.26), (0, 1.72, 0.14), 0.005)
    for k in range(6):
        x = -1.0 + k * 0.4
        lathe(on((0xb8643a, 0xe4e0d6, 0x4a5a6a)[k % 3]), [(0.07, 0), (0.095, 0.15), (0.085, 0.145)], x, 0.15, 11, 1.738)
        for j in range(9):
            a = j * 0.7
            on((0x4a7a38, 0x5f9048)[j % 2]).tube([(x, 1.88, 0.15), (x + 0.1 * math.cos(a), 1.96, 0.16 + 0.08 * abs(math.sin(a))), (x + 0.15 * math.cos(a), 1.7 - 0.05 * (j % 4), 0.2 + 0.1 * abs(math.sin(a)))], lambda u: 0.02 - 0.012 * u, seg=4)
    return t.skins


# ---------------------------------------------------------------- Technik, Fahrräder

def phone_table():
    """Vorführtisch 2,0 x 0,9 m mit Telefonen, Tablets und einem Klapprechner."""
    on, t = neu()
    on(OAK).rbox((2.0, 0.06, 0.9), (0, 0.88, 0), 0.012)
    for x in (-0.86, 0.86):
        on(WHITE).rbox((0.06, 0.85, 0.8), (x, 0.425, 0), 0.006)
    for i in range(6):
        for s in (-1, 1):
            x, z, tab = -0.8 + i * 0.32, s * 0.26, i in (1, 4)
            w, h = (0.17, 0.24) if tab else (0.075, 0.155)
            on(WHITE).rbox((0.07, 0.03, 0.05), (x, 0.925, z), 0.006)
            tilt = -s * 0.95
            on(BLACK).rbox((w, h, 0.01), (x, 0.99, z), 0.004, tilt)
            n = (0, abs(math.sin(tilt)), s * math.cos(tilt))
            up = (0, math.cos(tilt), -s * abs(math.sin(tilt)))
            c = (x, 0.99 + n[1] * 0.007, z + n[2] * 0.007)
            q = [(c[0] + a * (w / 2 - 0.006), c[1] + up[1] * b * (h / 2 - 0.008), c[2] + up[2] * b * (h / 2 - 0.008)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            on(S).face(q, n)
            price(on, x + 0.08, 0.925, z + s * 0.12, 0.05)
    on(CHROME).rbox((0.34, 0.014, 0.23), (0, 0.918, 0.02), 0.004)
    on(DARK).rbox((0.3, 0.002, 0.1), (0, 0.926, -0.02), 0)
    on(CHROME).rbox((0.34, 0.22, 0.01), (0, 1.03, -0.11), 0.004)
    on(S).rbox((0.32, 0.2, 0.002), (0, 1.03, -0.103), 0)
    return t.skins


def screen_wall():
    """Bildschirmwand 3,2 x 2,3 x 0,45 m: zwei große und drei kleine Fernseher, unten Lautsprecher und Kartons."""
    on, t = neu()
    on(0x2f343a).rbox((3.2, 2.3, 0.05), (0, 1.15, 0.025), 0.006)
    on(T).rbox((3.2, 0.08, 0.06), (0, 2.26, 0.05), 0)
    on(WHITE).rbox((3.2, 0.46, 0.42), (0, 0.23, 0.22), 0.008)
    for x, y, w, h in ((-0.82, 1.78, 1.4, 0.8), (0.82, 1.78, 1.4, 0.8), (-1.05, 0.98, 0.94, 0.55), (0, 0.98, 0.94, 0.55), (1.05, 0.98, 0.94, 0.55)):
        on(BLACK).rbox((w, h, 0.045), (x, y, 0.075), 0.006)
        on(S).rbox((w - 0.03, h - 0.03, 0.002), (x, y, 0.099), 0)
        on(0x7fb0d8).face([(x - w * 0.47, y - h * 0.05, 0.101), (x + w * 0.47, y - h * 0.05, 0.101), (x + w * 0.47, y + h * 0.46, 0.101), (x - w * 0.47, y + h * 0.46, 0.101)], (0, 0, 1))
        on(0x3f6a48).face([(x - w * 0.47, y - h * 0.05, 0.102), (x - w * 0.2, y + h * 0.2, 0.102), (x + w * 0.05, y + h * 0.02, 0.102), (x + w * 0.25, y + h * 0.26, 0.102), (x + w * 0.47, y - h * 0.05, 0.102)], (0, 0, 1))
        price(on, x + w * 0.34, y - h / 2 - 0.035, 0.085, 0.1)
    for k in range(6):
        x = -1.3 + k * 0.52
        if k % 2:
            on(BLACK).rbox((0.2, 0.34, 0.2), (x, 0.63, 0.26), 0.01)
            for yy, r in ((0.7, 0.035), (0.58, 0.07)):
                on(STEEL).tube([(x, yy, 0.36), (x, yy, 0.366)], r, seg=14)
                on(DARK).tube([(x, yy, 0.366), (x, yy, 0.37)], r * 0.8, seg=14)
        else:
            on((0xe8e4da, 0x3a7ac8, 0xd84a3a)[k // 2]).rbox((0.3, 0.2, 0.22), (x, 0.56, 0.26), 0)
            on(WHITE if k else DARK).rbox((0.2, 0.07, 0.002), (x, 0.57, 0.372), 0)
    return t.skins


def shop_bike():
    """Fahrrad im Bodenständer (Farbe der Aufstellung), Länge entlang x."""
    skins = hof.bicycle()
    t = Teile(skins)
    for s in (-1, 1):
        t.on(BLACK).tube([(-0.52 - 0.22, 0.012, s * 0.05), (-0.52, 0.2, s * 0.04), (-0.52 + 0.22, 0.012, s * 0.05)], 0.008, seg=5)
        beam(t.on(BLACK), (-0.74, 0.012, s * 0.05), (-0.3, 0.012, s * 0.05), 0.025, 0.02)
    for x in (-0.74, -0.3):
        beam(t.on(BLACK), (x, 0.012, -0.2), (x, 0.012, 0.2), 0.03, 0.02)
    t.on(WHITE).rbox((0.09, 0.13, 0.004), (0.08, 0.62, 0.028), 0)
    t.on(0xc8281c).rbox((0.07, 0.03, 0.002), (0.08, 0.64, 0.031), 0)
    return t.skins


def helmet_wall():
    """Zubehörwand 2,4 x 2,1 x 0,35 m: Lochwand mit Helmen, Schlössern, Körben, Schläuchen."""
    on, t = neu()
    on(0xd8d4ca).rbox((2.4, 2.1, 0.04), (0, 1.05, 0.02), 0.006)
    on(T).rbox((2.4, 0.22, 0.06), (0, 1.98, 0.05), 0.006)
    cs = (0xc8281c, 0x2a6fd8, BLACK, 0xf0f0ea, 0xf2c200, 0x2fa84f, 0x8d949b, 0xe07b1a)
    for r in range(2):
        for k in range(7):
            x, y = -1.0 + k * 0.33, 1.68 - r * 0.32
            c = cs[(k * 3 + r * 5) % 8]
            on(c).ellipsoid((x, y, 0.17), (0.1, 0.075, 0.13), 12, 7)
            for j in (-1, 0, 1):
                on(BLACK).ellipsoid((x + j * 0.04, y + 0.045 - abs(j) * 0.008, 0.2), (0.011, 0.035, 0.075), 6, 4)
            on(STEEL).tube([(x, y - 0.03, 0.04), (x, y - 0.03, 0.12)], 0.006, seg=4)
    for k in range(6):
        x = -1.0 + k * 0.2
        on(STEEL).tube([(x, 1.08, 0.04), (x, 1.08, 0.14)], 0.005, seg=4)
        on(cs[k % 8]).tube([(x + 0.05 * math.cos(i / 12 * TAU), 0.99 + 0.09 * math.sin(i / 12 * TAU), 0.1) for i in range(13)], 0.012, seg=5, caps=False)
    for k in range(3):
        x = 0.42 + k * 0.34
        on(0xb89058).grid([[(x + a * r, y, 0.18 + b * r * 0.75) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))] for y, r in ((0.9, 0.11), (1.1, 0.15))], lambda p, x=x: (p[0] - x, 0, p[2] - 0.18))
        on(0x9a7444).rbox((0.22, 0.01, 0.17), (x, 0.9, 0.18), 0)
    for lv, y in enumerate((0.1, 0.44)):
        on(OAK).rbox((2.4, 0.03, 0.34), (0, y, 0.19), 0.004)
        for k in range(10):
            c = cs[(k * 5 + lv * 3) % 8]
            packet(on, -1.06 + k * 0.235, y + 0.015, 0.2, c, 0.19, 0.16 + 0.03 * (k % 3), 0.2)
    return t.skins


# ---------------------------------------------------------------- Supermarkt

def freezer():
    """Kühltruhe 2,4 x 0,95 m: isolierte Wanne, Schiebedeckel, Schachteln und Tüten."""
    on, t = neu()
    on(DARK).rbox((2.3, 0.1, 0.8), (0, 0.05, 0), 0)
    on(WHITE).rbox((2.4, 0.62, 0.95), (0, 0.4, 0), 0.03)
    on(T).rbox((2.41, 0.12, 0.96), (0, 0.55, 0), 0.01)
    for s in (-1, 1):
        on(WHITE).rbox((2.4, 0.14, 0.06), (0, 0.78, s * 0.445), 0.01)
        on(WHITE).rbox((0.06, 0.14, 0.95), (s * 1.17, 0.78, 0), 0.01)
        on(CHROME).rbox((2.3, 0.015, 0.03), (0, 0.852, s * 0.44), 0)
    on(0xdfeaf0).rbox((2.28, 0.01, 0.83), (0, 0.715, 0), 0)
    cs = (0x2a6fd8, 0xd8342a, 0xf0f0ea, 0x2fa84f, 0xf2c200, 0x7a3ab8, 0x58b0d0)
    for i in range(9):
        for j in range(3):
            c = cs[(i * 2 + j * 3) % 7]
            for k in range(2 if (i + j) % 3 else 1):
                on(c).rbox((0.22, 0.045, 0.24), (-1.0 + i * 0.25, 0.745 + k * 0.047, -0.27 + j * 0.27), 0)
                on(WHITE if c != 0xf0f0ea else 0x2a6fd8).rbox((0.13, 0.002, 0.09), (-1.0 + i * 0.25, 0.7685 + k * 0.047, -0.27 + j * 0.27), 0)
    for x in (-0.02, 0.02):
        on(CHROME).rbox((0.03, 0.02, 0.88), (x * 2, 0.862, 0), 0)
    for x in (-1.0, 1.0):
        on(STEEL).rbox((0.12, 0.02, 0.05), (x * 0.1, 0.875, 0.2 * x), 0.004)
    return t.skins


def checkout():
    """Kassentisch 3,0 x 0,9 m, Kundenseite +z: Laufband mit Einkauf, Scanner, Kasse, Kartenleser, Quengelware."""
    on, t = neu()
    on(DARK).rbox((2.9, 0.1, 0.7), (0, 0.05, 0), 0)
    on(T).rbox((3.0, 0.7, 0.86), (0, 0.45, 0), 0.02)
    on(CHROME).rbox((3.04, 0.05, 0.92), (0, 0.82, 0), 0.012)
    on(BLACK).rbox((1.7, 0.012, 0.5), (0.55, 0.85, 0.08), 0)
    on(0x101418).rbox((0.36, 0.01, 0.36), (-0.52, 0.851, 0.08), 0)
    on(0xc8281c).rbox((0.2, 0.002, 0.012), (-0.52, 0.858, 0.08), 0)
    can(on, 0.2, 0.858, 0.1, 0xd8342a)
    can(on, 0.3, 0.858, 0.16, 0xd8342a)
    bottle(on, 0.5, 0.858, 0.05, 0x2fa84f, 0.3)
    packet(on, 0.75, 0.858, 0.1, 0xf2c200, 0.14, 0.2, 0.07)
    on(BREAD[1]).ellipsoid((1.02, 0.91, 0.08), (0.14, 0.055, 0.08), 10, 5)
    on(0x3fa06a).rbox((0.03, 0.04, 0.4), (1.22, 0.878, 0.08), 0)
    on(DARK).rbox((0.4, 0.1, 0.32), (-1.1, 0.9, -0.16), 0.012)
    on(BLACK).rbox((0.36, 0.26, 0.03), (-1.1, 1.14, -0.12), 0.008)
    on(S).rbox((0.32, 0.22, 0.004), (-1.1, 1.14, -0.138), 0)
    on(S).rbox((0.16, 0.06, 0.004), (-1.1, 1.18, -0.102), 0)
    on(BLACK).rbox((0.09, 0.17, 0.03), (-0.82, 0.96, 0.32), 0.006, 0.5)
    for lv in range(3):
        y = 0.3 + lv * 0.17
        on(CHROME).rbox((1.5, 0.015, 0.14), (0.6, y, 0.49), 0)
        for k in range(14):
            on((0xd8342a, 0xf2c200, 0x7a3ab8, 0x2a6fd8, 0x3a2a22)[(k // 2 + lv) % 5]).rbox((0.085, 0.1, 0.09), (-0.08 + k * 0.105, y + 0.06, 0.49), 0)
    on(CHROME).tube([(-1.4, 0.84, -0.3), (-1.4, 1.95, -0.3)], 0.016, seg=6)
    on(L).rbox((0.2, 0.2, 0.05), (-1.4, 2.0, -0.3), 0.012)
    on(DARK).rbox((0.03, 0.12, 0.052), (-1.4, 2.0, -0.3), 0)
    return t.skins


# ---------------------------------------------------------------- Gaststätte

def bar():
    """Schanktresen 5,0 x 0,95 m aus dunklem Holz, Vorderseite +z: Zapfsäule mit fünf Hähnen, Gläser, Messinglauf."""
    on, t = neu()
    on(BLACK).rbox((4.8, 0.1, 0.65), (0, 0.05, 0), 0)
    on(WOODD).rbox((4.9, 0.92, 0.72), (0, 0.56, -0.02), 0.01)
    for k in range(8):
        x = -2.14 + k * 0.612
        on(0x6e472a).rbox((0.52, 0.66, 0.03), (x, 0.56, 0.35), 0.01)
        on(WOODD).rbox((0.4, 0.52, 0.02), (x, 0.56, 0.366), 0.012)
    on(0x7a4e2c).rbox((5.0, 0.06, 0.95), (0, 1.05, 0.03), 0.02)
    on(BRASS).tube([(-2.4, 0.2, 0.5), (2.4, 0.2, 0.5)], 0.022, seg=8)
    for k in range(6):
        on(BRASS).tube([(-2.3 + k * 0.92, 0.2, 0.5), (-2.3 + k * 0.92, 0.2, 0.34)], 0.014, seg=6)
    on(CHROME).rbox((1.3, 0.012, 0.34), (0, 1.086, 0.1), 0)  # Tropfblech
    for x in (-0.45, 0.45):
        lathe(on(BRASS), [(0.06, 0), (0.035, 0.04), (0.03, 0.34)], x, 0, 12, 1.08)
    on(BRASS).tube([(-0.62, 1.45, 0), (0.62, 1.45, 0)], 0.05, seg=12)
    for k in range(5):
        x = -0.48 + k * 0.24
        on(BRASS).tube([(x, 1.44, 0.04), (x, 1.44, 0.12), (x, 1.37, 0.13)], 0.014, seg=6)
        on((WHITE, 0x1c3a2a, 0x8c1f1f, WHITE, 0x1c2a4a)[k]).tube([(x, 1.49, 0.03), (x, 1.62, 0.05)], lambda u: 0.014 + 0.014 * u, seg=8)

    def glass(x, z, beer, h=0.17, r=0.03):  # Kölschstange
        if beer:
            lathe(on(0xe0a020), [(r, 0.01), (r, h * 0.8)], x, z, 9, 1.082)
            lathe(on(0xfaf4e4), [(r, h * 0.8), (r, h), (0, h + 0.008)], x, z, 9, 1.082)
        else:
            lathe(on(0xc8d8dc), [(r, 0), (r, h), (r * 0.85, h - 0.002), (r * 0.85, 0.02), (0, 0.02)], x, z, 9, 1.082)
    for k in range(4):
        glass(-0.18 + k * 0.09, 0.2, k < 3)
    for k in range(15):
        glass(-2.2 + (k % 5) * 0.08, -0.22 + (k // 5) * 0.09, False)
    lathe(on(CHROME), [(0.17, 0), (0.17, 0.02), (0.165, 0.022)], 1.5, 0.18, 18, 1.08)  # Kranz mit Kölsch
    on(CHROME).tube([(1.5, 1.09, 0.18), (1.5, 1.36, 0.18)], 0.01, seg=6)
    for k in range(9):
        a = k / 9 * TAU
        x, z = 1.5 + 0.12 * math.cos(a), 0.18 + 0.12 * math.sin(a)
        lathe(on(0xe0a020), [(0.024, 0.02), (0.024, 0.15)], x, z, 7, 1.082)
        lathe(on(0xfaf4e4), [(0.024, 0.15), (0.024, 0.18), (0, 0.185)], x, z, 7, 1.082)
    on(DARK).rbox((0.36, 0.09, 0.3), (2.15, 1.125, -0.1), 0.01)
    on(BLACK).rbox((0.32, 0.22, 0.03), (2.15, 1.3, -0.1), 0.008)
    on(S).rbox((0.28, 0.18, 0.004), (2.15, 1.3, -0.118), 0)
    return t.skins


def back_bar():
    """Rückbüfett 4,4 x 2,3 x 0,45 m: Unterschrank, Spiegel, Borde mit Flaschen und Krügen."""
    on, t = neu()
    on(WOODD).rbox((4.4, 0.95, 0.45), (0, 0.475, 0.225), 0.008)
    on(0x7a4e2c).rbox((4.46, 0.05, 0.5), (0, 0.97, 0.24), 0.01)
    for k in range(6):
        x = -1.83 + k * 0.732
        on(0x6e472a).rbox((0.66, 0.78, 0.02), (x, 0.5, 0.455), 0.008)
        on(BRASS).ellipsoid((x + 0.26, 0.6, 0.475), (0.016, 0.016, 0.014), 6, 4)
    for x in (-2.16, -0.74, 0.74, 2.16):
        on(WOODD).rbox((0.09, 1.3, 0.3), (x, 1.64, 0.15), 0.008)
    on(WOODD).rbox((4.46, 0.14, 0.36), (0, 2.28, 0.18), 0.012)
    on(0x8fa8b0).rbox((4.2, 1.2, 0.02), (0, 1.62, 0.02), 0)
    on(L).rbox((4.1, 0.012, 0.03), (0, 2.2, 0.28), 0)
    cs = (0x2a5a2a, 0x7a3a12, 0xd8c070, 0x9ac0c8, 0x5a1a1a, 0xb87a20, 0x1f2f1f, 0xe4e0d0)
    for lv, y in enumerate((1.0, 1.38, 1.78)):
        if lv:
            on(0x7a4e2c).rbox((4.2, 0.028, 0.26), (0, y - 0.014, 0.15), 0.004)
        for part in range(3):
            for k in range(11):
                x, c = -1.45 * (1 - part) - 0.6 + k * 0.12, cs[(k * 3 + lv * 5 + part) % 8]
                if part == 1 and lv == 2:
                    if k % 2 == 0:  # Steinkrüge
                        lathe(on((0x7a8288, 0x5a6a86)[k // 2 % 2]), [(0.055, 0), (0.065, 0.08), (0.05, 0.17), (0.042, 0.165)], x, 0.16, 10, y)
                        on(0x5a6a86).tube([(x + 0.055, y + 0.14, 0.16), (x + 0.1, y + 0.1, 0.16), (x + 0.06, y + 0.04, 0.16)], 0.01, seg=5)
                    continue
                bottle(on, x, y, 0.15 + 0.02 * (k % 2), c, 0.29 + 0.02 * (k % 3), 0.034)
    return t.skins


def tavern_table():
    """Wirtshaustisch 1,7 x 0,8 m mit zwei Bänken (Grundfläche 1,7 x 2,0 m): Bierdeckel, Kölsch, Teller, Kerze."""
    on, t = neu()
    on(0x8a5a34).rbox((1.7, 0.055, 0.8), (0, 0.745, 0), 0.014)
    for x in (-0.6, 0.6):
        beam(on(WOODD), (x, 0.03, -0.33), (x, 0.72, 0.2), 0.08, 0.06, (1, 0, 0))
        beam(on(WOODD), (x, 0.03, 0.33), (x, 0.72, -0.2), 0.08, 0.06, (1, 0, 0))
    beam(on(WOODD), (-0.6, 0.38, 0), (0.6, 0.38, 0), 0.06, 0.05)
    for s in (-1, 1):
        on(0x8a5a34).rbox((1.7, 0.045, 0.34), (0, 0.455, s * 0.78), 0.012)
        on(T).rbox((1.6, 0.035, 0.32), (0, 0.49, s * 0.78), 0.012)
        on(0x8a5a34).rbox((1.7, 0.2, 0.035), (0, 0.86, s * 0.965), 0.01)
        for x in (-0.72, 0.72):
            on(WOODD).rbox((0.05, 0.44, 0.3), (x, 0.22, s * 0.78), 0.006)
            beam(on(WOODD), (x, 0.44, s * 0.93), (x, 0.96, s * 0.975), 0.05, 0.04)
    for k, (x, z) in enumerate(((-0.5, 0.2), (0.15, 0.22), (-0.2, -0.2), (0.55, -0.2))):
        on((0xf0ece0, 0xc8302a)[k % 2]).tube([(x, 0.773, z), (x, 0.777, z)], 0.05, seg=14)
        lathe(on(0xe0a020), [(0.028, 0), (0.028, 0.13 - 0.03 * (k % 3))], x, z, 9, 0.778)
        lathe(on(0xfaf4e4), [(0.028, 0.13 - 0.03 * (k % 3)), (0.028, 0.16 - 0.03 * (k % 3)), (0, 0.16 - 0.03 * (k % 3))], x, z, 9, 0.778)
    lathe(on(WHITE), [(0.06, 0), (0.13, 0.016), (0.12, 0.018), (0.0, 0.01)], -0.5, -0.18, 18, 0.773)
    on(0x9a5a2a).ellipsoid((-0.5, 0.8, -0.18), (0.07, 0.025, 0.05), 10, 5)
    on(0xd8b04a).ellipsoid((-0.44, 0.795, -0.12), (0.03, 0.018, 0.03), 7, 4)
    lathe(on(0x7a2a1c), [(0.035, 0), (0.04, 0.07), (0.034, 0.068)], 0.4, 0.05, 10, 0.773)
    on(L).ellipsoid((0.4, 0.85, 0.05), (0.01, 0.022, 0.01), 6, 5)
    return t.skins


MODELS = {
    'Brotwand': bread_wall, 'Kleiderwand': clothes_wall, 'Kleiderkarussell': round_rack, 'Pullovertisch': sweater_table, 'Kleiderpuppe': mannequin, 'Umkleiden': cabins, 'Standspiegel': mirror,
    'Schuhwand': shoe_wall, 'Anprobebank': shoe_bench, 'Brillenwand': glasses_wall, 'Sehtest': eye_test, 'Sehtafel': eye_chart, 'Apothekenwand': pharmacy_wall,
    'Buechertisch': book_table, 'Geschenketisch': gift_table, 'Bindetisch': florist_table, 'Blumenwand': flower_wall, 'Vorfuehrtisch': phone_table, 'Bildschirmwand': screen_wall,
    'Ladenrad': shop_bike, 'Zubehoerwand': helmet_wall, 'Obststand': bonn_laeden.obstauslage, 'Kuehltruhe': freezer, 'Kassentisch': checkout,
    'Zapftheke': bar, 'Rueckbuefett': back_bar, 'Wirtshaustisch': tavern_table,
}


def main():
    sc = scene()
    nur = [n for n in os.environ.get('NUR', '').split(',') if n]
    models = {}
    for name, build in MODELS.items():
        if nur and name not in nur:
            continue
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 4000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('BONN_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'bonnshops.bin'))
    print('BONNSHOPS', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
