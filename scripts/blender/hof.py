"""Modelliert die Ausstattung von Innenhöfen und Flachdächern und schreibt src/world/yard.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/hof.py
Maße in Metern, Fuß bei y = 0, Vorderseite +z (vom Haus weg). `stoff` nimmt die Farbe der Aufstellung an, `stoff2` dieselbe dunkler.
Umrisse wie die einfachen Teile in yardDetail.ts und roofDetail.ts, weil diese in der Ferne stehen und den Schatten werfen.
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import lathe  # noqa: E402

DARK, BLACK, STEEL, ZINC, LIGHT = 0x34383d, 0x1b1d20, 0x8f969c, 0xb4babf, 0xd8dadb
WOOD, WOOD2, SOIL, CLAY = 0x9a6d40, 0x7d5633, 0x3a2c20, 0xa85c3c
LEAF = (0x4f7a38, 0x5f8c42, 0x436b32, 0x6f9a4c)
T, T2 = 'stoff', 'stoff2'


def leaves(on, c, r, n, rnd, size=0.11, tones=LEAF, blossom=()):
    """Blätterkugel: gefaltete Blätter, außen dichter, nach außen und oben gerichtet."""
    for _ in range(n):
        a, h = rnd.uniform(0, TAU), rnd.uniform(-0.35, 1.0)
        q = math.sqrt(max(0.0, 1 - h * h))
        d = (q * math.cos(a), h, q * math.sin(a))
        k = rnd.uniform(0.55, 1.0)
        p = tuple(c[i] + d[i] * r[i] * k for i in range(3))
        t = rnd.uniform(0, TAU)
        side = (math.cos(t), rnd.uniform(-0.3, 0.3), math.sin(t))
        s = size * rnd.uniform(0.7, 1.25)
        tip = tuple(p[i] + (d[i] * 0.8 + (0.25 if i == 1 else 0)) * s * 1.7 for i in range(3))
        mid = tuple((p[i] + tip[i]) / 2 for i in range(3))
        l, m = tuple(mid[i] + side[i] * s * 0.5 for i in range(3)), tuple(mid[i] - side[i] * s * 0.5 for i in range(3))
        up = (d[0], d[1] + 0.6, d[2])
        on(rnd.choice(tones)).face([p, l, tip, m], up)
        if blossom and rnd.random() < 0.16:
            on(rnd.choice(blossom)).ellipsoid(tuple(tip[i] for i in range(3)), (0.035, 0.03, 0.035), 6, 3)


def bin120():
    """Mülltonne mit gewölbtem Deckel in Farbe, Rippen, Rädern und Griffstange (hinten)."""
    t = Teile()
    on = t.on
    G = 0x43474b
    rows = []
    for y, w, d in ((0.06, 0.44, 0.48), (0.55, 0.5, 0.55), (0.94, 0.55, 0.62), (0.99, 0.6, 0.68), (1.02, 0.6, 0.68)):
        c = 0.07
        hw, hd = w / 2, d / 2
        rows.append([(-hw, y, -hd + c), (-hw + c, y, -hd), (hw - c, y, -hd), (hw, y, -hd + c), (hw, y, hd - c), (hw - c, y, hd), (-hw + c, y, hd), (-hw, y, hd - c), (-hw, y, -hd + c)])
    on(G).grid(rows, lambda p: (p[0], 0, p[2]))
    on(G).face(rows[0][:-1], (0, -1, 0))
    for s in (-1, 1):
        on(0x393d41).rbox((0.03, 0.62, 0.05), (s * 0.15, 0.5, 0.262), 0.01, 0.07)
        on(BLACK).tube([(s * 0.24, 0.1, -0.24), (s * 0.29, 0.1, -0.24)], 0.1, seg=12)
        on(LIGHT).tube([(s * 0.29, 0.1, -0.24), (s * 0.295, 0.1, -0.24)], 0.05, seg=8)
    on(T).rbox((0.62, 0.06, 0.72), (0, 1.045, 0.0), 0.025)
    on(T).ellipsoid((0, 1.055, -0.02), (0.27, 0.05, 0.3), 14, 6)
    on(T2).rbox((0.4, 0.035, 0.05), (0, 1.05, 0.37), 0.012)
    on(G).tube([(-0.25, 0.98, -0.33), (-0.25, 0.98, -0.4), (0.25, 0.98, -0.4), (0.25, 0.98, -0.33)], 0.018, seg=6)
    on(LIGHT).rbox((0.16, 0.1, 0.008), (0, 0.8, 0.306), 0.002)
    return t.skins


def sack():
    """Zugebundener Müllsack."""
    t = Teile()
    on = t.on
    rnd = random.Random(3)
    n, rows = 12, []
    bump = [rnd.uniform(0.9, 1.1) for _ in range(n)]
    for y, r in ((0.0, 0.14), (0.03, 0.2), (0.12, 0.225), (0.22, 0.2), (0.3, 0.12), (0.34, 0.035), (0.37, 0.03), (0.43, 0.075)):
        rows.append([(r * bump[k % n] * math.cos(k / n * TAU), y, r * bump[(k + 3) % n] * 0.92 * math.sin(k / n * TAU)) for k in range(n + 1)])
    on(0x26282b).grid(rows, lambda p: (p[0], (p[1] - 0.14) * 0.7, p[2]))
    on(0xb8322a).tube([(0.036 * math.cos(k / 8 * TAU), 0.355, 0.036 * math.sin(k / 8 * TAU)) for k in range(9)], 0.008, seg=4, caps=False)
    return t.skins


def dumpster():
    """Umleerbehälter 1,1 m³: schräge Wanne mit Sicken, runder Deckel, Griffe, Lenkrollen."""
    t = Teile()
    on = t.on
    rows = []
    for y, w, d in ((0.2, 1.52, 0.7), (0.62, 1.64, 0.84), (1.06, 1.76, 0.96), (1.12, 1.84, 1.04), (1.17, 1.84, 1.04)):
        c, hw, hd = 0.08, w / 2, d / 2
        rows.append([(-hw, y, -hd + c), (-hw + c, y, -hd), (hw - c, y, -hd), (hw, y, -hd + c), (hw, y, hd - c), (hw - c, y, hd), (-hw + c, y, hd), (-hw, y, hd - c), (-hw, y, -hd + c)])
    on(T).grid(rows, lambda p: (p[0], 0, p[2]))
    on(T2).face(rows[0][:-1], (0, -1, 0))
    for x in (-0.6, -0.2, 0.2, 0.6):
        on(T2).rbox((0.09, 0.8, 0.05), (x, 0.66, 0.44), 0.015, 0.14)
    for s in (-1, 1):
        on(STEEL).tube([(s * 0.88, 0.95, -0.25), (s * 0.98, 0.95, -0.25), (s * 0.98, 0.95, 0.25), (s * 0.88, 0.95, 0.25)], 0.02, seg=6)
        on(STEEL).tube([(s * 0.9, 1.0, 0.0), (s * 1.0, 1.0, 0.0)], 0.035, seg=8)
        for z in (-0.28, 0.28):
            on(STEEL).rbox((0.08, 0.06, 0.1), (s * 0.62, 0.19, z), 0.01)
            on(BLACK).tube([(s * 0.62 - 0.03, 0.085, z), (s * 0.62 + 0.03, 0.085, z)], 0.085, seg=12)
    n, lid = 9, []
    for k in range(n + 1):  # Runddeckel
        a = k / n * math.pi
        lid.append([(x, 1.18 + 0.24 * math.sin(a), -0.5 * math.cos(a)) for x in (-0.91, 0.91)])
    on(T2).grid(lid, lambda p: (0, p[1] - 1.1, p[2]))
    for s in (-1, 1):
        on(T2).face([(s * 0.91, y, z) for (_, y, z) in [r[0] for r in lid]], (s, 0, 0))
    for x in (-0.55, 0, 0.55):
        on(T2).tube([(x, 1.185 + 0.245 * math.sin(k / 9 * math.pi), -0.505 * math.cos(k / 9 * math.pi)) for k in range(10)], 0.018, seg=5)
    on(DARK).tube([(-0.5, 1.23, 0.53), (0.5, 1.23, 0.53)], 0.018, seg=6)
    on(LIGHT).rbox((0.42, 0.2, 0.01), (0, 0.85, 0.485), 0.003, 0.14)
    return t.skins


def bicycle():
    """Stadtrad, Länge entlang x (vorn +x), Radmitten bei x = ±0,52."""
    t = Teile()
    on = t.on
    R, y0 = 0.335, 0.345
    for x in (-0.52, 0.52):
        ring = lambda r, n=20: [(x + r * math.cos(k / n * TAU), y0 + r * math.sin(k / n * TAU), 0) for k in range(n + 1)]
        on(BLACK).tube(ring(R), 0.02, seg=6, caps=False)
        on(LIGHT).tube(ring(R - 0.024), 0.01, seg=4, caps=False)
        for k in range(10):
            a = k / 10 * TAU
            on(LIGHT).tube([(x, y0, 0.018 * (-1) ** k), (x + (R - 0.03) * math.cos(a + 0.12), y0 + (R - 0.03) * math.sin(a + 0.12), 0)], 0.0035, seg=3)
        on(STEEL).tube([(x, y0, -0.045), (x, y0, 0.045)], 0.022, seg=8)
        on(T).tube([(x + (R + 0.03) * math.cos(a), y0 + (R + 0.03) * math.sin(a), 0) for a in [0.45 + k * 0.28 for k in range(8)]], 0.012, seg=5, squash=(2.2, 0.5))
    rear, front, crank = (-0.52, y0, 0), (0.52, y0, 0), (-0.07, 0.3, 0)
    seat, head, head2 = (-0.18, 0.76, 0), (0.33, 0.84, 0), (0.36, 0.74, 0)
    for a, b, r in ((seat, crank, 0.017), (crank, head2, 0.021), (seat, head, 0.017), (head, head2, 0.022)):
        on(T).tube([a, b], r, seg=7)
    for z in (-0.045, 0.045):
        on(T).tube([(rear[0], rear[1], z), (crank[0] - 0.03, crank[1], z * 0.6)], 0.01, seg=5)
        on(T).tube([(rear[0], rear[1], z), (seat[0], seat[1] - 0.03, z * 0.3)], 0.009, seg=5)
        on(T).tube([(0.37, 0.72, z * 0.8), (0.42, 0.55, z), (front[0], front[1], z)], 0.012, seg=5)
    on(STEEL).tube([seat, (-0.21, 0.9, 0)], 0.013, seg=6)
    on(BLACK).ellipsoid((-0.25, 0.92, 0), (0.13, 0.035, 0.085), 12, 5)
    on(BLACK).ellipsoid((-0.12, 0.925, 0), (0.1, 0.025, 0.035), 10, 4)
    on(STEEL).tube([head, (0.31, 0.98, 0)], 0.013, seg=6)
    on(STEEL).tube([(0.2, 1.0, -0.28), (0.3, 1.02, -0.2), (0.33, 0.985, 0), (0.3, 1.02, 0.2), (0.2, 1.0, 0.28)], 0.011, seg=6)
    for z in (-0.27, 0.27):
        on(BLACK).tube([(0.27, 1.013, z * 0.83), (0.19, 0.998, z * 1.06)], 0.017, seg=6)
    on(STEEL).tube([(-0.07, 0.3, 0.05), (-0.07, 0.3, 0.06)], 0.09, seg=16)
    on(DARK).tube([(-0.07, 0.385, 0.056), (-0.52, 0.375, 0.056)], 0.006, seg=4)
    on(DARK).tube([(-0.07, 0.215, 0.056), (-0.52, 0.315, 0.056)], 0.006, seg=4)
    for s in (-1, 1):
        on(STEEL).tube([(-0.07, 0.3, s * 0.07), (-0.07 + s * 0.14, 0.3 - s * 0.09, s * 0.08)], 0.01, seg=5)
        on(BLACK).rbox((0.09, 0.02, 0.07), (-0.07 + s * 0.14, 0.3 - s * 0.09, s * 0.12), 0.006)
    on(DARK).rbox((0.36, 0.015, 0.12), (-0.5, 0.73, 0), 0.005)
    for z in (-0.05, 0.05):
        on(DARK).tube([(-0.52, y0, z), (-0.6, 0.72, z)], 0.006, seg=4)
    on(0xf4f0dc).ellipsoid((0.42, 0.86, 0), (0.035, 0.035, 0.035), 8, 5)
    on(0xb0201a).ellipsoid((-0.7, 0.7, 0), (0.015, 0.03, 0.03), 6, 4)
    return t.skins


def pallet():
    """Europalette 1,2 x 0,8 m, 14,4 cm hoch."""
    t = Teile()
    on = t.on
    tones = (0xa97f4f, 0x9d7446, 0xb58b5b)
    for k in range(5):
        on(tones[k % 3]).rbox((1.2, 0.022, 0.14 if k % 2 == 0 else 0.1), (0, 0.133, -0.33 + k * 0.165), 0.004)
    for x in (-0.53, 0, 0.53):
        on(tones[1]).rbox((0.14, 0.02, 0.8), (x, 0.112, 0), 0.003)
        for z in (-0.33, 0, 0.33):
            on(0x86623b).rbox((0.13, 0.08, 0.12), (x, 0.062, z), 0.005)
    for z in (-0.33, 0, 0.33):
        on(tones[0]).rbox((1.2, 0.02, 0.1), (0, 0.011, z), 0.003)
    return t.skins


def crate():
    """Getränkekiste mit Griffmulden und zwanzig Flaschen."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        on(T).rbox((0.4, 0.2, 0.018), (0, 0.11, s * 0.15), 0.005)
        on(T).rbox((0.018, 0.27, 0.3), (s * 0.195, 0.135, 0), 0.005)
        on(T2).rbox((0.006, 0.05, 0.12), (s * 0.206, 0.21, 0), 0.002)
        on(T).rbox((0.4, 0.03, 0.022), (0, 0.255, s * 0.15), 0.006)
        on(LIGHT).rbox((0.2, 0.09, 0.004), (0, 0.11, s * 0.161), 0.001)
    on(T2).rbox((0.38, 0.015, 0.29), (0, 0.012, 0), 0.002)
    for i in range(5):
        for j in range(4):
            x, z = -0.144 + i * 0.072, -0.105 + j * 0.07
            on(0x4a2f18).tube([(x, 0.17, z), (x, 0.262, z)], lambda u: 0.029 - 0.017 * u, seg=5, caps=False)
            on(ZINC).rbox((0.026, 0.01, 0.026), (x, 0.264, z), 0)
    return t.skins


def carton():
    """Pappkarton, halb offen, mit Klebeband."""
    t = Teile()
    on = t.on
    C = 0xb08d60
    on(C).rbox((0.55, 0.4, 0.42), (0, 0.2, 0), 0.01)
    on(0x8f6f48).rbox((0.52, 0.004, 0.39), (0, 0.401, 0), 0.0)
    on(0xc9b48c).rbox((0.06, 0.2, 0.004), (0, 0.29, 0.212), 0.001)
    for s in (-1, 1):
        on(C).face([(-0.27, 0.4, s * 0.21), (0.27, 0.4, s * 0.21), (0.26, 0.47, s * 0.34), (-0.26, 0.47, s * 0.34)], (0, 1, -s * 0.5))
        on(0x9a7a50).face([(-0.27, 0.396, s * 0.21), (0.27, 0.396, s * 0.21), (0.26, 0.466, s * 0.34), (-0.26, 0.466, s * 0.34)], (0, -1, s * 0.5))
    on(0x5a4a34).rbox((0.12, 0.08, 0.004), (0.16, 0.12, 0.212), 0.001)
    return t.skins


def pot():
    """Terrakottatopf mit buschiger Pflanze."""
    t = Teile()
    on = t.on
    rnd = random.Random(5)
    lathe(on(CLAY), [(0.0, 0.0), (0.13, 0.0), (0.19, 0.3), (0.21, 0.31), (0.21, 0.38), (0.18, 0.38), (0.17, 0.33), (0.0, 0.33)], seg=16)
    leaves(on, (0, 0.55, 0), (0.27, 0.28, 0.27), 90, rnd, 0.1, blossom=(0xd9d4dc, 0xc2405a))
    return t.skins


def planter():
    """Pflanzkasten 1,8 x 0,46 x 0,56 m mit Kanten, Erde, Gräsern und Blumen."""
    t = Teile()
    on = t.on
    rnd = random.Random(9)
    for s in (-1, 1):
        for k in range(3):
            on(T if k % 2 == 0 else T2).rbox((1.76, 0.14, 0.04), (0, 0.09 + k * 0.148, s * 0.25), 0.01)
            on(T if k % 2 else T2).rbox((0.04, 0.14, 0.46), (s * 0.86, 0.09 + k * 0.148, 0), 0.01)
        for z in (-0.25, 0.25):
            on(T2).rbox((0.07, 0.48, 0.07), (s * 0.87, 0.24, z), 0.01)
    on(T).rbox((1.84, 0.03, 0.07), (0, 0.465, 0.255), 0.008)
    on(T).rbox((1.84, 0.03, 0.07), (0, 0.465, -0.255), 0.008)
    on(SOIL).rbox((1.7, 0.03, 0.46), (0, 0.41, 0), 0.0)
    for x in (-0.6, 0.02, 0.6):
        leaves(on, (x, 0.58, 0), (0.3, 0.26, 0.24), 55, rnd, 0.115, blossom=(0xc2405a, 0xd9b13a, 0xe6e0ea))
    for x in (-0.3, 0.32):  # Ziergras
        for _ in range(16):
            a, l = rnd.uniform(0, TAU), rnd.uniform(0.4, 0.62)
            dx, dz = math.cos(a), math.sin(a)
            on(0x8a9a52).face([(x - dz * 0.008, 0.42, dx * 0.008), (x + dz * 0.008, 0.42, -dx * 0.008), (x + dx * 0.12 + dz * 0.006, 0.42 + l * 0.75, dz * 0.12 - dx * 0.006), (x + dx * 0.24, 0.42 + l, dz * 0.24)], (-dx * 0.3, 0.5, -dz * 0.3))
    return t.skins


def yard_bed():
    """Hofbeet 2,4 x 2,4 m: Mauer mit Sitzauflage, Stauden; Mitte frei für den Baumstamm."""
    t = Teile()
    on = t.on
    rnd = random.Random(12)
    for s in (-1, 1):
        for k in range(6):
            for row in range(2):
                off = 0.2 if row else 0
                x = -1.0 + k * 0.4 + off - 0.0
                if x > 1.05:
                    continue
                c = rnd.choice((0x8f8b82, 0x85817a, 0x99948a))
                on(c).rbox((0.385, 0.185, 0.26), (x, 0.1 + row * 0.195, s * 1.07), 0)
                on(c).rbox((0.26, 0.185, 0.385), (s * 1.07, 0.1 + row * 0.195, x * 0.86), 0)
        for e in (-1, 1):  # halbe Steine an den Ecken der oberen Lage
            on(0x8f8b82).rbox((0.195, 0.185, 0.26), (e * 1.095, 0.295, s * 1.07), 0)
        for k in range(3):
            on(WOOD if k % 2 else WOOD2).rbox((2.4, 0.04, 0.1), (0, 0.42, s * (0.96 + k * 0.11)), 0.01)
            on(WOOD2 if k % 2 else WOOD).rbox((0.1, 0.04, 1.8), (s * (0.96 + k * 0.11), 0.42, 0), 0.01)
    on(SOIL).rbox((1.9, 0.04, 1.9), (0, 0.32, 0), 0.0)
    on(0x5f5a52).face([(-2.3, 0.008, -2.3), (2.3, 0.008, -2.3), (2.3, 0.008, 2.3), (-2.3, 0.008, 2.3)], (0, 1, 0))
    for i in range(10):  # Pflaster rundum
        for j in range(10):
            x, z = -2.3 + i * 0.46, -2.3 + j * 0.46
            if 2 < i < 7 and 2 < j < 7:
                continue
            on(rnd.choice((0x8d857a, 0x968e83, 0x847c71))).face([(x + 0.012, 0.014, z + 0.012), (x + 0.448, 0.014, z + 0.012), (x + 0.448, 0.014, z + 0.448), (x + 0.012, 0.014, z + 0.448)], (0, 1, 0))
    for k in range(7):
        a = k / 7 * TAU + 0.2
        leaves(on, (math.cos(a) * 0.62, 0.46, math.sin(a) * 0.62), (0.26, 0.2, 0.26), 40, rnd, 0.12, blossom=(0x9a6ac0, 0xe6e0ea, 0xd9b13a) if k % 2 else ())
    return t.skins


def ac_unit():
    """Klimagerät 1,8 x 1,2 x 1,1 m auf Schienen: Lamellen, zwei Lüfter mit Schutzgitter, Rohre."""
    t = Teile()
    on = t.on
    G = 0xc4c8c9
    for x in (-0.6, 0.6):
        on(DARK).rbox((0.12, 0.14, 1.2), (x, 0.09, 0), 0.01)
        for z in (-0.5, 0.5):
            on(BLACK).rbox((0.2, 0.05, 0.16), (x, 0.025, z), 0.01)
    on(G).rbox((1.8, 0.95, 1.1), (0, 0.64, 0), 0.03)
    for s in (-1, 1):
        on(0x5e6468).rbox((1.5, 0.6, 0.01), (0, 0.64, s * 0.551), 0.002)
        for k in range(9):
            on(0x9aa0a4).rbox((1.5, 0.022, 0.03), (0, 0.38 + k * 0.066, s * 0.56), 0.004, s * 0.4)
        on(0x5e6468).rbox((0.01, 0.6, 0.8), (s * 0.901, 0.64, 0), 0.002)
        for k in range(9):
            on(0x9aa0a4).rbox((0.024, 0.022, 0.8), (s * 0.906, 0.38 + k * 0.066, 0), 0.004)
        x = s * 0.44
        lathe(on(0x7d8388), [(0.4, 1.11), (0.4, 1.2), (0.36, 1.2), (0.35, 1.13)], x, 0, 18)
        on(0x24272b).tube([(x, 1.118, 0), (x, 1.122, 0)], 0.35, seg=18)
        for k in range(5):
            a = k / 5 * TAU
            c, sn = math.cos(a), math.sin(a)
            on(DARK).face([(x + c * 0.06 - sn * 0.05, 1.135, sn * 0.06 + c * 0.05), (x + c * 0.33 - sn * 0.09, 1.135, sn * 0.33 + c * 0.09), (x + c * 0.33 + sn * 0.09, 1.16, sn * 0.33 - c * 0.09), (x + c * 0.06 + sn * 0.05, 1.16, sn * 0.06 - c * 0.05)], (0, 1, 0))
        for r in (0.12, 0.2, 0.28):
            on(STEEL).tube([(x + r * math.cos(k / 14 * TAU), 1.205, r * math.sin(k / 14 * TAU)) for k in range(15)], 0.006, seg=4, caps=False)
        for a in (0, math.pi / 2):
            on(STEEL).tube([(x - 0.38 * math.cos(a), 1.207, -0.38 * math.sin(a)), (x + 0.38 * math.cos(a), 1.207, 0.38 * math.sin(a))], 0.007, seg=4)
        on(DARK).ellipsoid((x, 1.18, 0), (0.06, 0.03, 0.06), 10, 4)
    for z in (-0.12, 0.06):
        on(0x2a2d30).tube([(0.88, 0.28, z), (1.0, 0.24, z), (1.04, 0.08, z), (1.04, 0.0, z)], 0.03, seg=6)
    on(0xe0ab10).rbox((0.12, 0.12, 0.006), (-0.8, 0.98, 0.553), 0.001)
    return t.skins


def solar():
    """Solarfeld 3 x 3,1 m: drei geneigte Reihen (nach +z) aus je drei Modulen mit Zellraster, Rahmen und Gestell."""
    t = Teile()
    on = t.on
    lo, hi = 0.2, 0.62
    for r in (-1, 0, 1):
        z0 = r * 1.15
        at = lambda x, v, up=0.0: (x, lo + (hi - lo) * v + up * 0.885, z0 + 0.4 - 0.8 * v + up * 0.465)
        for m in (-1, 0, 1):
            a, b = m - 0.48, m + 0.48
            on(LIGHT).face([at(a, 0.01), at(b, 0.01), at(b, 0.99), at(a, 0.99)], (0, 0.88, 0.46))
            on(0x9aa0a4).face([at(a, 0.01, -0.035), at(b, 0.01, -0.035), at(b, 0.99, -0.035), at(a, 0.99, -0.035)], (0, -0.88, -0.46))
            for p, q, o in ((at(a, 0.01), at(b, 0.01), (0, -0.4, 1)), (at(b, 0.99), at(a, 0.99), (0, 0.4, -1))):
                on(ZINC).face([p, q, (q[0], q[1] - 0.032, q[2] - 0.016), (p[0], p[1] - 0.032, p[2] - 0.016)], o)
            for i in range(6):
                for j in range(5):
                    x0, x1, v0, v1 = a + 0.03 + i * 0.15, a + 0.03 + i * 0.15 + 0.14, 0.05 + j * 0.182, 0.05 + j * 0.182 + 0.17
                    on(0x1b2d4d if (i + j) % 2 else 0x203558).face([at(x0, v0, 0.004), at(x1, v0, 0.004), at(x1, v1, 0.004), at(x0, v1, 0.004)], (0, 0.88, 0.46))
        for x in (-1.2, 0, 1.2):
            on(STEEL).tube([(x, 0.02, z0 - 0.36), (x, hi - 0.03, z0 - 0.36)], 0.02, seg=5)
            on(STEEL).tube([(x, 0.03, z0 + 0.42), (x, 0.03, z0 - 0.4)], 0.02, seg=5)
            on(0x8a8780).rbox((0.24, 0.09, 0.2), (x, 0.045, z0 - 0.36), 0.01)
    on(BLACK).tube([(1.45, 0.05, 1.5), (1.45, 0.05, -1.5)], 0.02, seg=5)
    return t.skins


def skylight():
    """Lichtkuppel 1,7 x 1,3 m: Aufsatzkranz, Rahmen, gewölbte Haube."""
    t = Teile()
    on = t.on
    on(0xd6d8d6).rbox((1.7, 0.32, 1.3), (0, 0.16, 0), 0.02)
    on(ZINC).rbox((1.6, 0.06, 1.2), (0, 0.35, 0), 0.015)
    nu, nv = 10, 8
    f = lambda u, v: (0.74 * u, 0.37 + 0.36 * (1 - abs(u) ** 2.6) * (1 - abs(v) ** 2.6), 0.54 * v)
    rows = [[f(-1 + 2 * i / nu, -1 + 2 * j / nv) for i in range(nu + 1)] for j in range(nv + 1)]
    on(0x8fb4c8).grid(rows, lambda p: (p[0] * 0.6, 0.5, p[2] * 0.6))
    for s in (-1, 1):
        on(LIGHT).rbox((1.56, 0.03, 0.05), (0, 0.385, s * 0.55), 0.008)
        on(LIGHT).rbox((0.05, 0.03, 1.1), (s * 0.755, 0.385, 0), 0.008)
        on(DARK).rbox((0.1, 0.05, 0.04), (s * 0.4, 0.36, 0.61), 0.008)
    return t.skins


def chimney():
    """Gemauerter Schornstein 1,1 x 0,7 m mit Betonkrone, zwei Rohren und Trittstufen."""
    t = Teile()
    on = t.on
    rnd = random.Random(4)
    on(0x6f4a3e).rbox((1.06, 1.5, 0.66), (0, 0.75, 0), 0)
    for row in range(13):
        y, off = 0.06 + row * 0.115, (row % 2) * 0.12
        for s in (-1, 1):
            for k in range(5):
                x0 = max(-0.55, -0.55 + k * 0.24 - off)
                x1 = min(0.55, -0.55 + (k + 1) * 0.24 - off - 0.012)
                if x1 - x0 > 0.03:
                    on(rnd.choice((0x8a4c3a, 0x95543f, 0x7f4434, 0x9c5a42))).rbox((x1 - x0, 0.1, 0.03), ((x0 + x1) / 2, y, s * 0.338), 0.005)
            for k in range(3):
                z0, z1 = -0.35 + k * 0.24 - off * 0.5, -0.35 + (k + 1) * 0.24 - off * 0.5 - 0.012
                z0, z1 = max(z0, -0.35), min(z1 if k < 2 else 0.35, 0.35)
                on(rnd.choice((0x8a4c3a, 0x95543f, 0x7f4434))).rbox((0.03, 0.1, z1 - z0), (s * 0.538, y, (z0 + z1) / 2), 0.005)
    on(0xa5a39c).rbox((1.3, 0.12, 0.9), (0, 1.56, 0), 0.025)
    on(0x6d747a).rbox((1.16, 0.12, 0.76), (0, 0.06, 0), 0.01)
    for s in (-0.28, 0.28):
        lathe(on(0xb5674a), [(0.15, 1.6), (0.13, 1.92), (0.16, 1.95), (0.16, 2.0), (0.11, 2.0), (0.1, 1.8), (0.0, 1.8)], s, 0, 14)
    for k in range(3):
        on(STEEL).tube([(-0.14, 0.4 + k * 0.38, 0.35), (-0.14, 0.4 + k * 0.38, 0.47), (0.14, 0.4 + k * 0.38, 0.47), (0.14, 0.4 + k * 0.38, 0.35)], 0.012, seg=5)
    return t.skins


def vents():
    """Drei Entlüftungsrohre mit Hauben und Dachmanschetten."""
    t = Teile()
    on = t.on
    for x, z, h in ((-0.5, 0.2, 0.8), (0.1, -0.3, 1.15), (0.6, 0.3, 0.7)):
        lathe(on(ZINC), [(0.2, 0.0), (0.19, 0.03), (0.12, 0.1), (0.1, 0.12), (0.1, h)], x, z, 14)
        lathe(on(0x8d949a), [(0.13, h - 0.02), (0.22, h + 0.02), (0.22, h + 0.05), (0.05, h + 0.16), (0.0, h + 0.17)], x, z, 14)
        lathe(on(DARK), [(0.105, h * 0.5), (0.115, h * 0.5 + 0.01), (0.115, h * 0.5 + 0.04), (0.105, h * 0.5 + 0.05)], x, z, 14)
    return t.skins


def dish():
    """Satellitenschüssel r 0,48 am Mast, blickt nach +z."""
    t = Teile()
    on = t.on
    on(STEEL).tube([(0, 0, 0), (0, 1.0, 0)], 0.03, seg=8)
    on(0x8a8780).rbox((0.5, 0.08, 0.5), (0, 0.04, 0), 0.015)
    s, c = 0.5, 0.866
    at = lambda r, a, d: (r * math.cos(a), 1.08 + r * math.sin(a) * c + d * s, 0.09 - r * math.sin(a) * s + d * c)
    rows = [[at(0.48 * u, a / 18 * TAU, 0.13 * u * u) for a in range(19)] for u in (0, 0.4, 0.75, 1.0)]
    on(0xd9dcdd).grid(rows, lambda p: (0, s, c))
    on(0xa4a8aa).grid([[(x, y - 0.012 * s, z - 0.012 * c) for x, y, z in r] for r in rows], lambda p: (0, -s, -c))
    on(LIGHT).tube(rows[-1], 0.009, seg=5, caps=False)
    tip = at(0, 0, 0.55)
    on(DARK).tube([at(0.46, -math.pi / 2, 0.12), (0, tip[1] - 0.08, tip[2] - 0.02), tip], 0.012, seg=5)
    on(LIGHT).tube([tip, at(0, 0, 0.43)], 0.032, seg=9)
    on(BLACK).tube([(0.03, 0.9, 0), (0.05, 0.4, 0.02), (0.1, 0.02, 0.1), (0.5, 0.012, 0.5)], 0.008, seg=4)
    return t.skins


def duct():
    """Lüftungskanal 4,6 m längs x auf Böcken, mit Flanschen, Bogen ins Dach und Wetterhaube."""
    t = Teile()
    on = t.on
    on(ZINC).rbox((4.5, 0.5, 0.6), (0, 0.5, 0), 0.02)
    for k in range(5):
        x = -2.2 + k * 1.1
        on(0x8f969b).rbox((0.07, 0.58, 0.68), (x, 0.5, 0), 0.01)
        if k % 2 == 0:
            for z in (-0.28, 0.28):
                on(DARK).rbox((0.06, 0.24, 0.06), (x, 0.12, z), 0.008)
            on(DARK).rbox((0.14, 0.03, 0.8), (x, 0.015, 0), 0.006)
    for k in range(4):  # Kreuzsicken
        x = -1.65 + k * 1.1
        for s in (-1, 1):
            on(0x9aa1a6).tube([(x - 0.45, 0.3, s * 0.3), (x + 0.45, 0.7, s * 0.3)], 0.008, seg=4)
            on(0x9aa1a6).tube([(x - 0.45, 0.7, s * 0.3), (x + 0.45, 0.3, s * 0.3)], 0.008, seg=4)
    on(DARK).rbox((0.02, 0.4, 0.5), (2.26, 0.5, 0), 0.004)
    for k in range(5):
        on(STEEL).rbox((0.05, 0.015, 0.5), (2.275, 0.35 + k * 0.075, 0), 0.003)
    on(0x8f969b).rbox((0.5, 0.32, 0.5), (-1.65, 0.86, 0), 0.02)
    on(ZINC).rbox((0.72, 0.05, 0.72), (-1.65, 1.1, 0), 0.015)
    return t.skins


def stair_house():
    """Dachausstieg 2,6 x 2,4 x 3 m: verputzt (stoff), Blechdach, Stahltür nach +z, Leuchte, Lüftungsgitter, Fallrohr."""
    t = Teile()
    on = t.on
    on(T).rbox((2.6, 2.3, 3.0), (0, 1.15, 0), 0.02)
    on(T2).rbox((2.64, 0.18, 3.04), (0, 0.09, 0), 0.01)
    on(0x6f757a).rbox((2.84, 0.1, 3.24), (0, 2.35, 0), 0.02)
    on(ZINC).tube([(-1.44, 2.32, 1.64), (1.44, 2.32, 1.64)], 0.045, seg=7)
    on(ZINC).tube([(1.36, 2.3, 1.62), (1.34, 2.1, 1.54), (1.34, 0.1, 1.54), (1.34, 0.05, 1.7)], 0.03, seg=7)
    on(0x3d4850).rbox((1.1, 2.1, 0.06), (0, 1.07, 1.505), 0.01)
    on(0x55646e).rbox((0.94, 1.96, 0.05), (0, 1.03, 1.53), 0.012)
    for y in (0.62, 1.42):
        on(0x4b5963).rbox((0.68, 0.56, 0.02), (0, y, 1.555), 0.012)
    on(ZINC).tube([(0.36, 1.05, 1.56), (0.36, 1.05, 1.61), (0.24, 1.05, 1.61)], 0.014, seg=6)
    on(STEEL).rbox((0.07, 0.18, 0.012), (0.36, 1.02, 1.556), 0.003)
    for y in (0.35, 1.0, 1.7):
        on(DARK).tube([(-0.49, y - 0.06, 1.55), (-0.49, y + 0.06, 1.55)], 0.016, seg=6)
    on(STEEL).rbox((1.1, 0.03, 0.4), (0, 0.015, 1.72), 0.004)
    on(DARK).rbox((0.36, 0.1, 0.12), (0, 2.18, 1.55), 0.02)
    on('licht').rbox((0.3, 0.05, 0.1), (0, 2.13, 1.57), 0.01)
    on(DARK).rbox((0.03, 0.5, 0.7), (-1.305, 1.6, -0.5), 0.006)
    for k in range(6):
        on(ZINC).rbox((0.04, 0.03, 0.66), (-1.315, 1.4 + k * 0.08, -0.5), 0.006)
    return t.skins


def terrace():
    """Dachterrasse 4,2 x 3,6 m: Dielen, runder Tisch, zwei Lehnstühle, Sonnenschirm (stoff), Kübel, Lichterkette."""
    t = Teile()
    on = t.on
    rnd = random.Random(8)
    for k in range(20):
        on(rnd.choice((0x8a6544, 0x937050, 0x7f5c3c))).rbox((0.198, 0.05, 3.6), (-2.0 + k * 0.21, 0.095, 0), 0.006)
    for z in (-1.5, 0, 1.5):
        on(0x5c4330).rbox((4.16, 0.07, 0.09), (0, 0.035, z), 0.004)
    lathe(on(LIGHT), [(0.0, 0.88), (0.54, 0.88), (0.56, 0.865), (0.54, 0.85), (0.0, 0.85)], 0, 0.2, 22)
    for k in range(3):
        a = k / 3 * TAU + 0.5
        on(STEEL).tube([(0.04 * math.cos(a), 0.86, 0.2 + 0.04 * math.sin(a)), (0.36 * math.cos(a), 0.12, 0.2 + 0.36 * math.sin(a))], 0.016, seg=6)
    for s in (-1, 1):
        x = s * 0.98
        for k in range(5):
            on(WOOD).rbox((0.08, 0.025, 0.46), (x - 0.18 + k * 0.09, 0.56, 0.2), 0.006)
        for k in range(4):
            on(WOOD).rbox((0.025, 0.07, 0.46), (x + s * (0.23 + k * 0.025), 0.68 + k * 0.11, 0.2), 0.006)
        for z in (-0.03, 0.43):
            on(WOOD2).tube([(x + s * 0.2, 0.12, z), (x + s * 0.21, 0.56, z), (x + s * 0.32, 1.06, z)], 0.018, seg=5)
            on(WOOD2).tube([(x - s * 0.2, 0.12, z), (x - s * 0.2, 0.78, z), (x + s * 0.25, 0.8, z)], 0.016, seg=5)
        lathe(on(CLAY), [(0.0, 0.12), (0.2, 0.12), (0.29, 0.58), (0.31, 0.59), (0.31, 0.66), (0.26, 0.66), (0.0, 0.6)], s * 1.75, -1.4, 16)
        leaves(on, (s * 1.75, 0.92, -1.4), (0.36, 0.36, 0.36), 120, rnd, 0.12, blossom=(0xe6e0ea, 0xd98a9a))
    on(0xe4e0d6).tube([(0, 0.12, 0.2), (0, 2.42, 0.2)], 0.024, seg=8)
    n, R = 8, 1.38
    for k in range(n):  # Schirm mit Volant
        a0, a1 = k / n * TAU, (k + 1) / n * TAU
        am = (a0 + a1) / 2
        p0, p1 = (R * math.cos(a0), 1.98, 0.2 + R * math.sin(a0)), (R * math.cos(a1), 1.98, 0.2 + R * math.sin(a1))
        m0, m1 = (0.7 * math.cos(a0), 2.24, 0.2 + 0.7 * math.sin(a0)), (0.7 * math.cos(a1), 2.24, 0.2 + 0.7 * math.sin(a1))
        top = (0, 2.4, 0.2)
        c = T if k % 2 else 0xf0ece0
        out = (math.cos(am) * 0.35, 1, math.sin(am) * 0.35)
        on(c).face([top, m0, m1], out)
        on(c).face([m0, p0, p1, m1], out)
        on(c).face([p0, (p0[0], 1.84, p0[2]), (p1[0], 1.84, p1[2]), p1], (math.cos(am), 0, math.sin(am)))
        dn = lambda p: (p[0], p[1] - 0.012, p[2])
        on(T2).face([dn(top), dn(m0), dn(m1)], (0, -1, 0))
        on(T2).face([dn(m0), dn(p0), dn(p1), dn(m1)], (0, -1, 0))
        on(WOOD2).tube([(0.02, 2.36, 0.2), (0.7 * math.cos(a0), 2.215, 0.2 + 0.7 * math.sin(a0)), (R * math.cos(a0), 1.96, 0.2 + R * math.sin(a0))], 0.009, seg=4)
    on(0xe4e0d6).ellipsoid((0, 2.45, 0.2), (0.04, 0.05, 0.04), 8, 5)
    for x in (-2.0, 2.0):
        on(DARK).tube([(x, 0.12, 1.7), (x, 2.0, 1.7)], 0.022, seg=6)
    pts = [(-2.0 + 0.4 * k, 1.98 - 0.32 * (1 - (k / 5 - 1) ** 2), 1.7) for k in range(11)]
    on(BLACK).tube(pts, 0.007, seg=4)
    for x, y, z in pts[1:-1]:
        on('licht').ellipsoid((x, y - 0.05, z), (0.03, 0.04, 0.03), 7, 4)
    for x, z, c in ((-0.18, 0.05, 0xf4f4f0), (0.2, 0.34, 0xf4f4f0)):
        lathe(on(c), [(0.0, 0.89), (0.05, 0.89), (0.06, 0.96), (0.05, 0.96), (0.0, 0.9)], x, z, 10)
    return t.skins


MODELS = {
    'Muelltonne': bin120, 'Muellsack': sack, 'Muellcontainer': dumpster, 'Fahrrad': bicycle, 'Europalette': pallet, 'Getraenkekiste': crate, 'Karton': carton, 'Topfpflanze': pot, 'Pflanzkasten': planter, 'Hofbeet': yard_bed,
    'Klimageraet': ac_unit, 'Solarfeld': solar, 'Lichtkuppel': skylight, 'Schornstein': chimney, 'Dachluefter': vents, 'Dachschuessel': dish, 'Lueftungskanal': duct, 'Dachhaus': stair_house, 'Dachterrasse': terrace,
}


def main():
    sc = scene()
    models = {}
    for name, build in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 6000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('HOF_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'yard.bin'))
    print('HOF', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
