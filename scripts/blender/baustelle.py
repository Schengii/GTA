"""Modelliert die Ausstattung von Baustellen, Schrottplätzen, Parkplätzen und kleinen Plätzen und schreibt src/world/sites.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/baustelle.py
Maße in Metern, Fuß bei y = 0, Vorderseite +z. `stoff` nimmt die Farbe der Aufstellung an, `stoff2` dieselbe dunkler.
Umrisse wie die einfachen Teile in siteDetail.ts, weil diese in der Ferne stehen und den Schatten werfen.
"""
import math
import os
import random
import sys

from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from hof import LEAF, leaves  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import bolts, lathe  # noqa: E402

DARK, BLACK, RUBBER, STEEL, ZINC, LIGHT = 0x34383d, 0x1b1d20, 0x232528, 0x8f969c, 0xb4babf, 0xd8dadb
YELLOW, YELLOW2, GLASS, RED = 0xe0a800, 0xb98a08, 0x2d4256, 0xc0392b
WOOD, WOOD2, CONCRETE, RUST = 0xb08a58, 0x8f6c42, 0xa3a199, 0x7a4a34
T, T2 = 'stoff', 'stoff2'


def beam(skin, a, b, w, h, up=(0, 1, 0)):
    """Kantholz oder Kastenträger von a nach b, Breite w quer, Höhe h."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    side = d.cross(Vector(up))
    side = (side if side.length > 1e-4 else d.cross(Vector((1, 0, 0)))).normalized()
    top = side.cross(d).normalized()
    ring = lambda p: [p + side * (sx * w / 2) + top * (sy * h / 2) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    r0, r1 = ring(a), ring(b)
    for k, n in enumerate((-top, side, top, -side)):
        skin.face([tuple(r0[k]), tuple(r0[(k + 1) % 4]), tuple(r1[(k + 1) % 4]), tuple(r1[k])], tuple(n))
    skin.face([tuple(p) for p in r0], tuple(-d))
    skin.face([tuple(p) for p in r1], tuple(d))


def ram(on, a, b, r=0.04):
    """Hydraulikzylinder: dickes Rohr, blanke Kolbenstange."""
    m = tuple(a[i] + (b[i] - a[i]) * 0.55 for i in range(3))
    on(DARK).tube([a, m], r, seg=8)
    on(LIGHT).tube([m, b], r * 0.55, seg=6)


def digger():
    """Minibagger: Raupen mit Stollen und Laufrollen, Kabine, Heckgewicht, Ausleger mit Zylindern, Löffel mit Zähnen, Schild."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        x, w, n = s * 0.72, 0.36, 30
        # Raupenband als Langloch mit Stollen
        path = []
        for k in range(n):
            u = k / n * TAU
            c, q = math.cos(u), math.sin(u)
            path.append((0.9 * (1 if c > 0 else -1) * min(1, abs(c) * 3) + 0.25 * c, 0.275 + 0.255 * q))
        for k in range(n):
            (z0, y0), (z1, y1) = path[k], path[(k + 1) % n]
            out = (0, (y0 + y1) / 2 - 0.275, (z0 + z1) / 2 * 0.25)
            on(RUBBER).face([(x - w / 2, y0, z0), (x + w / 2, y0, z0), (x + w / 2, y1, z1), (x - w / 2, y1, z1)], out)
        for e in (-1, 1):
            on(BLACK).face([(x + e * w / 2, y, z) for z, y in path], (e, 0, 0))
        for k in range(11):
            z = -0.95 + k * 0.19
            on(BLACK).rbox((0.4, 0.03, 0.06), (x, 0.535, z), 0)
        for z in (-0.88, 0.88):
            on(YELLOW2).tube([(x + s * 0.18, 0.275, z), (x + s * 0.205, 0.275, z)], 0.17, seg=12)
            on(DARK).tube([(x + s * 0.2, 0.275, z), (x + s * 0.225, 0.275, z)], 0.07, seg=8)
        for z in (-0.45, 0.0, 0.45):
            on(STEEL).tube([(x + s * 0.18, 0.15, z), (x + s * 0.2, 0.15, z)], 0.085, seg=8)
        on(DARK).rbox((0.03, 0.14, 1.3), (x + s * 0.185, 0.32, 0), 0.01)
    on(DARK).rbox((1.1, 0.22, 1.0), (0, 0.42, 0), 0.03)
    lathe(on(BLACK), [(0.42, 0.5), (0.42, 0.62)], seg=16)
    # Räumschild vorn
    for x in (-0.45, 0.45):
        beam(on(DARK), (x, 0.36, 0.45), (x, 0.24, 1.32), 0.08, 0.1)
    on(YELLOW).grid([[(-0.92, y, z), (0.92, y, z)] for y, z in ((0.05, 1.42), (0.16, 1.35), (0.3, 1.34), (0.44, 1.4))], lambda p: (0, 0, 1))
    on(YELLOW2).grid([[(-0.92, y, z - 0.03), (0.92, y, z - 0.03)] for y, z in ((0.05, 1.42), (0.16, 1.35), (0.3, 1.34), (0.44, 1.4))], lambda p: (0, 0, -1))
    # Oberwagen: Boden, Motorhaube mit rundem Heck
    rows = []
    for y, k in ((0.62, 0.96), (0.68, 1.0), (1.1, 1.0), (1.4, 0.95), (1.5, 0.82)):
        rows.append([(0.76 * k * math.cos(a), y, -0.35 - 0.85 * k * math.sin(a)) for a in [math.pi * j / 12 for j in range(13)]])
    on(YELLOW).grid(rows, lambda p: (p[0], 0.15, p[2] + 0.35))
    on(YELLOW).face(rows[-1], (0, 1, 0))
    on(YELLOW).rbox((1.5, 0.16, 1.32), (0, 0.7, 0.28), 0.04)
    on(YELLOW).rbox((0.62, 0.42, 0.95), (0.42, 0.98, 0.1), 0.06)
    for k in range(5):
        on(BLACK).rbox((0.36, 0.022, 0.012), (0.3, 0.86 + k * 0.05, -1.17), 0, 0.0)
    on(DARK).tube([(0.45, 1.46, -0.6), (0.45, 1.78, -0.6), (0.45, 1.84, -0.66)], 0.035, seg=8)
    # Kabine links
    cx, w, z0, z1, y0, y1 = -0.36, 0.76, -0.42, 0.72, 0.78, 2.22
    for x in (cx - w / 2, cx + w / 2):
        for z, zt in ((z0, z0 + 0.03), (z1, z1 - 0.12), (0.12, 0.12)):
            beam(on(YELLOW if z != 0.12 else DARK), (x, y0, z), (x, y1, zt), 0.05, 0.05)
        on(GLASS).face([(x, 1.12, z0), (x, 1.12, z1 - 0.03), (x, y1, z1 - 0.12), (x, y1, z0 + 0.03)], (x - cx, 0, 0))
        on(YELLOW).rbox((0.04, 0.36, z1 - z0), (x, 0.95, (z0 + z1) / 2), 0.012)
    on(GLASS).face([(cx - w / 2, 1.0, z1), (cx + w / 2, 1.0, z1), (cx + w / 2, y1, z1 - 0.12), (cx - w / 2, y1, z1 - 0.12)], (0, 0.1, 1))
    on(GLASS).face([(cx - w / 2, 1.3, z0), (cx + w / 2, 1.3, z0), (cx + w / 2, y1, z0 + 0.03), (cx - w / 2, y1, z0 + 0.03)], (0, 0, -1))
    on(YELLOW).rbox((w + 0.02, 0.24, 0.05), (cx, 0.89, z1), 0.015)
    on(YELLOW).rbox((w + 0.1, 0.08, 1.16), (cx, 2.27, 0.13), 0.035)
    on(BLACK).tube([(cx + 0.1, 1.1, z1 + 0.015), (cx - 0.18, 1.85, z1 - 0.06)], 0.01, seg=4)
    for x in (cx - 0.28, cx + 0.28):
        on(DARK).rbox((0.13, 0.1, 0.07), (x, 2.36, 0.62), 0.02)
        on('licht').rbox((0.1, 0.07, 0.01), (x, 2.36, 0.658), 0.003)
    on(0xd87a18).ellipsoid((cx, 2.35, -0.25), (0.06, 0.09, 0.06), 10, 5)
    on(DARK).rbox((0.05, 0.05, 0.3), (cx - w / 2 - 0.03, 1.28, 0.32), 0.015)
    # Ausleger: geknickter Kastenträger, Stiel, Löffel
    ax = 0.35
    for a, b, h in (((ax, 0.95, 0.72), (ax, 2.05, 1.35), 0.24), ((ax, 2.0, 1.3), (ax, 2.72, 2.2), 0.2)):
        beam(on(YELLOW), a, b, 0.17, h)
    beam(on(YELLOW), (ax, 2.95, 2.0), (ax, 1.35, 3.12), 0.14, 0.17)
    on(YELLOW).rbox((0.3, 0.42, 0.24), (ax, 0.9, 0.74), 0.05)
    for p, r in (((0.95, 0.76), 0.08), ((2.04, 1.33), 0.07), ((2.72, 2.2), 0.08), ((1.38, 3.1), 0.06)):
        on(STEEL).tube([(ax - 0.13, p[0], p[1]), (ax + 0.13, p[0], p[1])], r, seg=8)
    for s in (-1, 1):
        ram(on, (ax + s * 0.13, 0.82, 0.9), (ax + s * 0.13, 1.92, 1.42))
    ram(on, (ax, 2.3, 1.42), (ax, 3.0, 1.98), 0.045)
    ram(on, (ax, 2.72, 2.32), (ax, 1.62, 3.12), 0.035)
    on(BLACK).tube([(ax + 0.1, 1.1, 0.72), (ax + 0.11, 2.25, 1.25), (ax + 0.1, 2.95, 1.9), (ax + 0.09, 2.6, 2.4)], 0.014, seg=5)
    beam(on(DARK), (ax, 1.62, 3.12), (ax, 1.3, 3.3), 0.1, 0.05)
    prof = [(1.42, 3.22), (1.36, 3.46), (1.12, 3.55), (0.9, 3.42), (0.84, 3.16), (0.9, 2.94)]
    for x0, x1, m, k in ((ax - 0.33, ax + 0.33, DARK, 1), (ax - 0.31, ax + 0.31, BLACK, -1)):
        for (ya, za), (yb, zb) in zip(prof, prof[1:]):
            out = ((ya + yb) / 2 - 1.18, (za + zb) / 2 - 3.18)
            on(m).face([(x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)], (0, out[0] * k, out[1] * k))
    for x in (ax - 0.33, ax + 0.33):
        on(DARK).face([(x, y, z) for y, z in prof], (x - ax, 0, 0))
        on(BLACK).face([(x - (0.01 if x > ax else -0.01), y, z) for y, z in prof], (ax - x, 0, 0))
    for k in range(5):
        on(STEEL).rbox((0.05, 0.03, 0.13), (ax - 0.28 + k * 0.14, 0.9, 2.89), 0, 0.3)
    return t.skins


def toilet():
    """Mobile Toilette: gerippte Wände, gewölbtes Dach, Tür mit Belegtanzeige und Lüftungsgittern."""
    t = Teile()
    on = t.on
    W = 0x2f7fb0
    W2 = 0x24658e
    on(DARK).rbox((1.12, 0.1, 1.12), (0, 0.05, 0), 0.02)
    for s in (-1, 1):
        on(W).rbox((0.05, 1.95, 1.0), (s * 0.5, 1.08, 0), 0.01)
        for k in range(5):
            on(W2).rbox((0.03, 1.3, 0.09), (s * 0.53, 1.0, -0.36 + k * 0.18), 0.008)
        for k in range(4):
            on(BLACK).rbox((0.01, 0.02, 0.5), (s * 0.528, 1.76 + k * 0.05, 0), 0)
        for z in (-0.5, 0.5):
            on(W2).rbox((0.09, 2.0, 0.09), (s * 0.5, 1.08, z), 0.025)
    on(W).rbox((1.0, 1.95, 0.05), (0, 1.08, -0.5), 0.01)
    on(W).rbox((0.14, 1.95, 0.05), (-0.4, 1.08, 0.5), 0.01)
    on(W).rbox((0.14, 1.95, 0.05), (0.4, 1.08, 0.5), 0.01)
    on(W2).rbox((0.68, 1.82, 0.035), (0, 1.02, 0.52), 0.012)
    on(W).rbox((0.54, 0.7, 0.02), (0, 0.6, 0.54), 0.01)
    on(W).rbox((0.54, 0.62, 0.02), (0, 1.36, 0.54), 0.01)
    on(LIGHT).rbox((0.07, 0.16, 0.05), (0.27, 1.03, 0.555), 0.014)
    on(0x2f9a4a).rbox((0.04, 0.03, 0.01), (0.27, 1.07, 0.583), 0)
    on(LIGHT).rbox((0.2, 0.2, 0.006), (0, 1.42, 0.553), 0.002)
    for x, m in ((-0.045, 0x2b5f94), (0.045, 0xb8456a)):  # Piktogramme
        on(m).ellipsoid((x, 1.485, 0.558), (0.016, 0.016, 0.004), 8, 4)
        on(m).rbox((0.036, 0.08, 0.004), (x, 1.42, 0.558), 0)
    rows = [[(x, 2.06 + 0.13 * k * (1 - (x / 0.6) ** 2), z) for x in [-0.6 + 0.12 * i for i in range(11)]] for z, k in ((-0.6, 0.55), (-0.5, 1), (0.5, 1), (0.6, 0.55))]
    on(LIGHT).grid(rows, lambda p: (p[0] * 0.3, 1, p[2] * 0.1))
    on(LIGHT).rbox((1.2, 0.05, 1.2), (0, 2.05, 0), 0.015)
    on(DARK).tube([(-0.38, 2.1, -0.4), (-0.38, 2.4, -0.4)], 0.045, seg=8)
    return t.skins


def scaffold():
    """Fassadengerüst 0,8 x 8,8 m, 8,4 m hoch: Fußspindeln, Kupplungen, Belagbohlen, Bordbretter, Leitern. Außenseite -x."""
    t = Teile()
    on = t.on
    zs = [-4.4 + 2.2 * k for k in range(5)]
    decks = (2.1, 4.1, 6.1)
    for z in zs:
        for x in (-0.4, 0.4):
            on(ZINC).tube([(x, 0.1, z), (x, 8.4, z)], 0.027, seg=6)
            on(STEEL).tube([(x, 0.02, z), (x, 0.24, z)], 0.017, seg=5)
            on(DARK).rbox((0.15, 0.015, 0.15), (x, 0.0325, z), 0)
            on(WOOD2).rbox((0.24, 0.03, 0.3), (x, 0.015, z), 0)
        for y in decks:
            on(ZINC).tube([(-0.4, y - 0.05, z), (0.4, y - 0.05, z)], 0.024, seg=5)
            for x in (-0.4, 0.4):
                on(STEEL).rbox((0.085, 0.08, 0.085), (x, y - 0.05, z), 0)
    for y in decks:
        for k in range(3):
            on((WOOD, WOOD2, WOOD)[k]).rbox((0.235, 0.045, 8.9), (-0.25 + k * 0.25, y + 0.01, 0.0), 0)
            for z in zs[1:-1]:
                on(DARK).rbox((0.236, 0.047, 0.012), (-0.25 + k * 0.25, y + 0.0105, z), 0)
        on(WOOD2).rbox((0.03, 0.15, 8.9), (-0.38, y + 0.11, 0), 0)
        for h in (0.55, 1.0):
            on(ZINC).tube([(-0.4, y + h, -4.5), (-0.4, y + h, 4.5)], 0.021, seg=5)
        for z in (-4.4, 4.4):
            on(ZINC).tube([(-0.4, y + 1.0, z), (0.4, y + 1.0, z)], 0.021, seg=5)
    for k, z in enumerate(zs[:-1]):
        y0 = 0.25 if k < 2 else 4.05
        on(ZINC).tube([(-0.43, y0, z), (-0.43, y0 + 1.95, z + 2.2)], 0.019, seg=5)
        on(ZINC).tube([(-0.43, y0 + 1.95 + 0.1, z + 2.2), (-0.43, y0 + 3.85, z)], 0.019, seg=5)
    for k, y in enumerate((0.05, 2.12, 4.12)):  # schräge Leitern
        z0, d = (1.2, 0.75) if k % 2 == 0 else (-1.0, -0.75)
        for x in (-0.06, 0.24):
            on(STEEL).tube([(x, y, z0), (x, y + 2.7, z0 + d)], 0.016, seg=4)
        for r in range(9):
            u = (r + 0.7) / 9.4
            on(STEEL).tube([(-0.06, y + 2.7 * u, z0 + d * u), (0.24, y + 2.7 * u, z0 + d * u)], 0.011, seg=4)
    for z, y in ((-3.0, 2.14), (3.3, 4.14)):  # Eimer
        lathe(on(BLACK), [(0.1, 0), (0.14, 0.26), (0.125, 0.26), (0.09, 0.05), (0, 0.05)], 0.1, z, 10, y)
    return t.skins


def pipes():
    """Rohrstapel: sechs hohle Kunststoffrohre mit Muffen auf Kanthölzern, mit Spannband."""
    t = Teile()
    on = t.on
    P, P2 = 0xc76b2e, 0xa5551f
    seg = 14
    for k in range(3):
        for i in range(3 - k):
            z, y = -0.4 + (i + k / 2) * 0.4, 0.25 + k * 0.335
            for r, x0, x1, m, s in ((0.185, -1.3, 1.12, P, 1), (0.2, 1.1, 1.3, P2, 1), (0.165, -1.3, 1.3, 0x5b2f14, -1)):
                on(m).grid([[(x, y + r * math.sin(j / seg * TAU), z + r * math.cos(j / seg * TAU)) for j in range(seg + 1)] for x in (x0, x1)], lambda p, s=s, y=y, z=z: (0, (p[1] - y) * s, (p[2] - z) * s))
            for x, r in ((-1.3, 0.185), (1.3, 0.2)):
                on(P2).grid([[(x, y + q * math.sin(j / seg * TAU), z + q * math.cos(j / seg * TAU)) for j in range(seg + 1)] for q in (0.165, r)], lambda p, x=x: (x, 0, 0))
    for x in (-0.8, 0.8):
        on(WOOD2).rbox((0.09, 0.065, 1.5), (x, 0.033, 0), 0)
        for s in (-1, 1):
            beam(on(WOOD), (x, 0.12, s * 0.63), (x, 0.09, s * 0.72), 0.09, 0.09)
    hull = [(-0.6, 0.2), (-0.585, 0.32), (-0.2, 1.05), (0, 1.115), (0.2, 1.05), (0.585, 0.32), (0.6, 0.2)]
    for x in (-0.45, 0.45):
        on(0x2c5f94).tube([(x, y, z) for z, y in hull], 0.012, seg=4)
    return t.skins


def heap(seed=1, clods=26):
    """Schütthaufen, Radius 1 und Höhe 1 (die Aufstellung streckt ihn): unruhige Oberfläche mit Klumpen am Fuß."""
    t = Teile()
    on = t.on
    rnd = random.Random(seed)
    n, rings = 22, ((1.0, 0.0), (0.86, 0.1), (0.68, 0.33), (0.48, 0.62), (0.28, 0.86), (0.1, 0.99))
    wob = [rnd.uniform(0.88, 1.1) for _ in range(n)]
    rows = []
    for q, h in rings:
        rows.append([((q * wob[k] * rnd.uniform(0.94, 1.06)) * math.cos(k / n * TAU), 0 if h == 0 else h + rnd.uniform(-0.035, 0.035), (q * wob[k]) * math.sin(k / n * TAU)) for k in range(n)])
    top = (0.02, 1.0, 0.01)
    for a, b in zip(rows, rows[1:]):
        for k in range(n):
            q = [a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]]
            w = (k + 0.5) / n * TAU
            on(T).face(q, (math.cos(w), 0.8, math.sin(w)))
    for k in range(n):
        on(T).face([rows[-1][k], rows[-1][(k + 1) % n], top], (0, 1, 0))
    for _ in range(clods):
        a, q = rnd.uniform(0, TAU), rnd.uniform(0.62, 1.1)
        h = max(0.0, 1 - q) * 0.95
        s = rnd.uniform(0.025, 0.07)
        on(T2 if rnd.random() < 0.4 else T).ellipsoid((q * math.cos(a), h + s * 0.4, q * math.sin(a)), (s, s * 0.9, s * rnd.uniform(0.7, 1.2)), 5, 3)
    return t.skins


def crane_foot():
    """Kranfuß: Kreuzrahmen mit Betonballast, Eckstiele mit Bolzen, Schaltschrank."""
    t = Teile()
    on = t.on
    on(CONCRETE).rbox((2.6, 0.14, 2.6), (0, 0.07, 0), 0.02)
    for s in (-1, 1):
        beam(on(YELLOW), (s * -1.25, 0.28, -1.25), (s * 1.25, 0.28, 1.25), 0.22, 0.26)
        for z in (-1, 1):
            on(DARK).tube([(s * 1.12, 0.14, z * 1.12), (s * 1.12, 0.2, z * 1.12)], 0.16, seg=10)
            on(YELLOW2).rbox((0.24, 0.5, 0.24), (s * 0.55, 0.62, z * 0.55), 0.02)
            bolts(on, 0.09, 4, 0.87, 0.02, s * 0.55, z * 0.55)
    for s in (-1, 1):
        for k in range(2):
            on((0xa8a69e, 0x97958d)[k]).rbox((2.0, 0.3, 0.42), (0, 0.58 + k * 0.31, s * 0.98), 0.02)
            for x in (-0.6, 0.6):
                on(STEEL).tube([(x - 0.06, 0.73 + k * 0.31, s * 0.98), (x - 0.05, 0.79 + k * 0.31, s * 0.98), (x + 0.05, 0.79 + k * 0.31, s * 0.98), (x + 0.06, 0.73 + k * 0.31, s * 0.98)], 0.014, seg=4)
    on(0xd8dadb).rbox((0.5, 0.75, 0.28), (-1.0, 0.72, 0.1), 0.02)
    on(YELLOW).rbox((0.012, 0.12, 0.12), (-1.257, 0.85, 0.1), 0)
    on(BLACK).tube([(-1.0, 0.36, 0.1), (-1.1, 0.16, 0.5), (-1.25, 0.15, 1.2)], 0.025, seg=5)
    return t.skins


def ladder():
    """Steigleiter 22,4 m mit Rückenschutz, an der Nordseite des Mastes innen."""
    t = Teile()
    on = t.on
    for x in (-0.2, 0.2):
        on(ZINC).tube([(x, 0, 0), (x, 22.4, 0)], 0.022, seg=4, caps=False)
    for k in range(64):
        on(STEEL).tube([(-0.2, 0.3 + k * 0.35, 0), (0.2, 0.3 + k * 0.35, 0)], 0.013, seg=3, caps=False)
    return t.skins


def crane_cab():
    """Krankabine 1,2 x 1,7 x 1,3 m: rundum verglast, schräge Frontscheibe, Dach mit Leuchten. Blick nach +z."""
    t = Teile()
    on = t.on
    W = 0xd2d0c6
    lo = [(-0.55, 0.0, -0.6), (0.55, 0.0, -0.6), (0.55, 0.0, 0.48), (-0.55, 0.0, 0.48)]
    mi = [(-0.6, 0.42, -0.62), (0.6, 0.42, -0.62), (0.6, 0.42, 0.68), (-0.6, 0.42, 0.68)]
    hi = [(-0.58, 1.55, -0.6), (0.58, 1.55, -0.6), (0.58, 1.55, 0.52), (-0.58, 1.55, 0.52)]
    outs = ((0, 0, -1), (1, 0, 0), (0, 0, 1), (-1, 0, 0))
    for k in range(4):
        j = (k + 1) % 4
        on(W if k != 2 else GLASS).face([lo[k], lo[j], mi[j], mi[k]], (outs[k][0], -0.2, outs[k][2]))
        on(GLASS if k else W).face([mi[k], mi[j], hi[j], hi[k]], outs[k])
        beam(on(DARK), mi[k], hi[k], 0.06, 0.06)
        beam(on(DARK), mi[k], mi[j], 0.06, 0.06)
        beam(on(DARK), lo[k], mi[k], 0.05, 0.05)
    on(W).face(lo, (0, -1, 0))
    beam(on(DARK), (0.6, 0.42, 0.05), (0.58, 1.55, 0.05), 0.05, 0.05)
    beam(on(DARK), (-0.6, 0.42, 0.05), (-0.58, 1.55, 0.05), 0.05, 0.05)
    on(W).rbox((1.3, 0.11, 1.32), (0, 1.6, -0.02), 0.04)
    for x in (-0.4, 0.4):
        on(DARK).rbox((0.16, 0.12, 0.09), (x, 1.6, 0.68), 0.02)
        on('licht').rbox((0.13, 0.09, 0.012), (x, 1.6, 0.728), 0.003)
    on(BLACK).tube([(0.15, 0.46, 0.7), (-0.2, 1.15, 0.6)], 0.012, seg=4)
    on(DARK).rbox((0.44, 0.1, 0.42), (0, 0.5, -0.12), 0.03)  # Sitz
    on(DARK).rbox((0.44, 0.6, 0.1), (0, 0.85, -0.34), 0.03, -0.12)
    for x in (-0.72, 0.72):
        on(ZINC).tube([(x * 0.86, 0.1, -0.5), (x, 0.1, -0.5), (x, 1.05, -0.5), (x * 0.86, 1.05, -0.5)], 0.014, seg=4)
    return t.skins


def crane_top():
    """Drehwerk, Winde, Gegengewicht, Laufkatze, Seile, Hakenflasche und Bohlenbündel am Haken. Ursprung = Drehkranz, Ausleger nach -x."""
    t = Teile()
    on = t.on
    lathe(on(DARK), [(0.8, 0.0), (0.8, 0.16), (0.68, 0.18), (0.68, 0.34), (0.8, 0.36), (0.8, 0.5), (0, 0.5)], seg=18)
    for k in range(18):
        a = k / 18 * TAU
        on(STEEL).rbox((0.05, 0.12, 0.05), (0.72 * math.cos(a), 0.26, 0.72 * math.sin(a)), 0)
    on(ZINC).rbox((5.0, 0.05, 0.9), (2.6, 0.47, 0.75), 0.01)  # Laufsteg
    for y in (0.95, 1.45):
        on(YELLOW).tube([(0.2, y, 1.18), (5.1, y, 1.18), (5.1, y, 0.3)], 0.018, seg=4)
    for k in range(6):
        on(YELLOW).tube([(0.2 + k * 0.98, 0.5, 1.18), (0.2 + k * 0.98, 1.45, 1.18)], 0.018, seg=4)
    # Winde
    on(STEEL).tube([(3.0, 0.9, -0.4), (3.0, 0.9, 0.4)], 0.26, seg=14)
    for z in (-0.4, 0.0, 0.4):
        on(DARK).tube([(3.0, 0.9, z - 0.02), (3.0, 0.9, z + 0.02)], 0.36, seg=14)
    on(0x3f6f9c).rbox((0.5, 0.4, 0.36), (2.45, 0.82, 0.2), 0.05)
    for k in range(4):
        on((0x8b8d8a, 0x9a9c98)[k % 2]).rbox((0.4, 1.8, 1.2), (3.96 + k * 0.425, 0.0, 0), 0.02)
        on(YELLOW).rbox((0.3, 0.06, 0.06), (3.96 + k * 0.425, 0.93, 0), 0.01)
    # Laufkatze, Seile, Flasche
    h = -10.6
    on(YELLOW2).rbox((1.1, 0.12, 0.95), (h, 0.42, 0), 0.02)
    for x in (-0.42, 0.42):
        for z in (-0.45, 0.45):
            on(DARK).tube([(h + x, 0.42, z - 0.04), (h + x, 0.42, z + 0.04)], 0.11, seg=10)
    for x in (-0.15, 0.15):
        on(STEEL).tube([(h + x, 0.33, -0.07), (h + x, 0.33, 0.07)], 0.14, seg=10)
        on(DARK).tube([(h + x, 0.4, 0), (h + x, -6.85, 0)], 0.014, seg=4)
    on(RED).rbox((0.52, 0.46, 0.2), (h, -6.95, 0), 0.05)
    for x in (-0.15, 0.15):
        on(STEEL).tube([(h + x, -6.86, -0.13), (h + x, -6.86, 0.13)], 0.13, seg=10)
    hook = [(h, -7.15, 0), (h, -7.3, 0), (h + 0.1, -7.38, 0), (h + 0.11, -7.5, 0), (h, -7.57, 0), (h - 0.1, -7.5, 0), (h - 0.1, -7.42, 0)]
    on(STEEL).tube(hook, lambda u: 0.04 - 0.018 * u, seg=6)
    for s in (-1, 1):
        for z in (-0.52, 0.52):
            on(0x2c5f94).tube([(h, -7.55, 0), (h + s * 1.1, -8.74, z), (h + s * 1.1, -9.12, z), (h + s * 1.1, -9.14, 0)], 0.02, seg=4)
    rnd = random.Random(4)
    for r in range(3):
        for k in range(5):
            on(rnd.choice((WOOD, WOOD2, 0x9a7648))).rbox((3.4 + rnd.uniform(-0.12, 0.12), 0.11, 0.19), (h + rnd.uniform(-0.06, 0.06), -9.04 + r * 0.122, -0.4 + k * 0.2), 0)
    return t.skins


def block_wall():
    """Angefangene Wand aus Hochlochziegeln, 7,2 m lang, nach +x abgetreppt; Mörtelfugen."""
    t = Teile()
    on = t.on
    rnd = random.Random(8)
    hs = [2.8, 2.8, 2.1, 1.7, 1.7, 1.0, 0.6]
    L, Hh = 0.5, 0.25
    for c in range(11):
        y = c * Hh
        xs = []
        x = -3.6 - (0.25 if c % 2 else 0)
        while x < 3.6:
            a, b = max(x, -3.6), min(x + L, 3.6)
            i = min(6, int(((a + b) / 2 + 3.6) / 1.03))
            if b - a > 0.1 and y + Hh <= hs[i] + 0.1:
                xs.append((a, b))
            x += L
        for a, b in xs:
            on(rnd.choice((0xa65b43, 0x9c523c, 0xb0664b, 0x93493a))).rbox((b - a - 0.014, Hh - 0.014, 0.28), ((a + b) / 2, y + Hh / 2, 0), 0)
        if xs:
            on(0xb7b2a6).rbox((xs[-1][1] - xs[0][0] - 0.02, Hh, 0.25), ((xs[-1][1] + xs[0][0]) / 2, y + Hh / 2, 0), 0)
    return t.skins


def brick_pallet():
    """Palette mit Hochlochziegeln, eine Ecke abgeräumt, mit Umreifungsband."""
    t = Teile()
    on = t.on
    rnd = random.Random(3)
    for z in (-0.38, 0, 0.38):
        on(WOOD2).rbox((1.2, 0.09, 0.1), (0, 0.045, z), 0)
    for k in range(5):
        on(WOOD).rbox((0.16, 0.025, 0.86), (-0.52 + k * 0.26, 0.1, 0), 0)
    for y in range(4):
        for x in range(2):
            for z in range(3):
                if y == 3 and (x == 1 or z == 2):
                    continue
                on(rnd.choice((0xa65b43, 0x9c523c, 0xb0664b))).rbox((0.56, 0.235, 0.265), (-0.29 + x * 0.58, 0.235 + y * 0.245, -0.28 + z * 0.28), 0)
    for x in (-0.29, 0.29):
        on(0x2b2e31).tube([(x, 0.12, 0.425), (x, 0.86, 0.425)], 0.008, seg=4)
    return t.skins


def mixer():
    """Betonmischer: gekippte Trommel mit Zahnkranz, Fahrgestell, Motorkasten, Handrad."""
    t = Teile()
    on = t.on
    O, G = 0xd8641c, 0x3a6f9c
    a = 0.75
    c, s = math.cos(a), math.sin(a)
    P = lambda r, h, w: (r * math.cos(w), 0.86 + h * c - r * math.sin(w) * s, 0.02 + h * s + r * math.sin(w) * c)
    seg = 18
    prof = [(0.12, -0.36), (0.3, -0.34), (0.38, -0.2), (0.39, 0.06), (0.2, 0.42), (0.21, 0.45)]
    rows = [[P(r, h, k / seg * TAU) for k in range(seg + 1)] for r, h in prof]
    mid = Vector((0, 0.86, 0.02))
    on(O).grid(rows, lambda p: tuple(Vector(p) - mid))
    on(O).face(rows[0][:-1], (0, -c, -s))
    inn = [[P(r, h, k / seg * TAU) for k in range(seg + 1)] for r, h in ((0.21, 0.45), (0.18, 0.4), (0.3, 0.08))]
    on(0x6e6a62).grid(inn, lambda p: tuple(mid + Vector((0, c, s)) * 0.2 - Vector(p)))
    on(0x55524b).face(inn[-1][:-1], (0, c, s))
    for k in range(24):
        w = (k + 0.5) / 24 * TAU
        p = P(0.41, 0.02, w)
        on(DARK).ellipsoid(p, (0.028, 0.028, 0.028), 4, 2)
    for x in (-0.44, 0.44):
        on(G).tube([(x, 0.9, 0.0), (x, 0.86, 0.02), (x * 0.95, 0.12, 0.42)], 0.03, seg=6)
        on(G).tube([(x, 0.86, 0.02), (x * 0.95, 0.2, -0.42)], 0.03, seg=6)
        on(RUBBER).tube([(x * 1.02 - 0.05, 0.17, -0.42), (x * 1.02 + 0.05, 0.17, -0.42)], 0.17, seg=14)
        on(LIGHT).tube([(x * 1.02 - 0.055, 0.17, -0.42), (x * 1.02 + 0.055, 0.17, -0.42)], 0.08, seg=8)
        on(DARK).rbox((0.12, 0.03, 0.14), (x * 0.95, 0.1, 0.43), 0.01)
    on(G).tube([(-0.42, 0.2, 0.39), (0.42, 0.2, 0.39)], 0.025, seg=6)
    on(G).tube([(-0.42, 0.2, -0.42), (0.42, 0.2, -0.42)], 0.025, seg=6)
    on(O).rbox((0.22, 0.42, 0.36), (0.56, 0.84, 0), 0.05)
    on(BLACK).rbox((0.01, 0.1, 0.1), (0.672, 0.9, 0.06), 0)
    ring = [(-0.56, 0.86 + 0.22 * math.sin(k / 14 * TAU), 0.02 + 0.22 * math.cos(k / 14 * TAU)) for k in range(15)]
    on(DARK).tube(ring, 0.014, seg=5)
    for k in range(4):
        w = k / 4 * TAU
        on(DARK).tube([(-0.54, 0.86, 0.02), (-0.56, 0.86 + 0.22 * math.sin(w), 0.02 + 0.22 * math.cos(w))], 0.01, seg=4)
    return t.skins


def barrow():
    """Schubkarre mit Mulde, Luftrad, Rohrgestell; Rad nach +z."""
    t = Teile()
    on = t.on
    on(RUBBER).tube([(-0.045, 0.19, 0.62), (0.045, 0.19, 0.62)], 0.19, seg=16)
    on(YELLOW).tube([(-0.05, 0.19, 0.62), (0.05, 0.19, 0.62)], 0.1, seg=10)
    lo = [(-0.2, 0.3, -0.2), (0.2, 0.3, -0.2), (0.18, 0.3, 0.32), (-0.18, 0.3, 0.32)]
    hi = [(-0.33, 0.58, -0.4), (0.33, 0.58, -0.4), (0.3, 0.6, 0.62), (-0.3, 0.6, 0.62)]
    for k, o in enumerate(((0, 0, -1), (1, 0, 0), (0, 0, 1), (-1, 0, 0))):
        j = (k + 1) % 4
        on(0x4a7a52).face([lo[k], lo[j], hi[j], hi[k]], (o[0], -0.5, o[2]))
        inn = lambda p: (p[0] * 0.97, p[1] + 0.012, p[2] * 0.97)
        on(0x3a5f41).face([inn(lo[k]), inn(lo[j]), inn(hi[j]), inn(hi[k])], (-o[0], 0.5, -o[2]))
        on(0x4a7a52).tube([hi[k], hi[j]], 0.013, seg=5)
    on(0x4a7a52).face(lo, (0, -1, 0))
    on(0x8d8574).face([(-0.27, 0.46, -0.3), (0.27, 0.46, -0.3), (0.25, 0.47, 0.48), (-0.25, 0.47, 0.48)], (0, 1, 0))
    on(0x8d8574).ellipsoid((0, 0.45, 0.06), (0.24, 0.12, 0.34), 12, 5)
    for s in (-1, 1):
        on(STEEL).tube([(s * 0.06, 0.19, 0.62), (s * 0.18, 0.28, 0.3), (s * 0.24, 0.3, -0.3), (s * 0.28, 0.5, -0.9)], 0.017, seg=6)
        on(BLACK).tube([(s * 0.273, 0.465, -0.8), (s * 0.282, 0.51, -0.93)], 0.024, seg=6)
        on(STEEL).tube([(s * 0.23, 0.3, -0.15), (s * 0.25, 0.015, -0.3), (s * 0.23, 0.3, -0.42)], 0.015, seg=5)
    return t.skins


def cement():
    """Zementsäcke auf Palette, kreuzweise in vier Lagen, einer offen."""
    t = Teile()
    on = t.on
    rnd = random.Random(12)
    for z in (-0.33, 0, 0.33):
        on(WOOD2).rbox((1.1, 0.09, 0.09), (0, 0.045, z), 0)
    for k in range(5):
        on(WOOD).rbox((0.14, 0.025, 0.76), (-0.48 + k * 0.24, 0.1, 0), 0)
    for y in range(4):
        for x in range(2):
            for z in range(2):
                if y == 3 and x == 1:
                    continue
                c = (-0.27 + x * 0.54 + rnd.uniform(-0.015, 0.015), 0.18 + y * 0.122, -0.19 + z * 0.38 + rnd.uniform(-0.015, 0.015))
                on(rnd.choice((0xc9bfa6, 0xc2b79c, 0xd0c7b0))).ellipsoid(c, (0.285, 0.078, 0.2), 10, 5)
                on(0x3a6f9c).rbox((0.22, 0.008, 0.13), (c[0], c[1] + 0.074, c[2]), 0)
    return t.skins


def container_front():
    """Schauseite zweier gestapelter Baucontainer 6 x 5,2 m: Trapezblech, Rahmen, Eckbeschläge, Tür, Fenster mit Gitter, Stufe, Schild."""
    t = Teile()
    on = t.on
    F, R = 0x3b3f43, 0x4a4f54
    for y0 in (0.0, 2.6):
        for y in (0.08, 2.52):
            on(F).rbox((6.0, 0.16, 0.07), (0, y0 + y, 0.035), 0.01)
        for s in (-1, 1):
            on(F).rbox((0.16, 2.6, 0.08), (s * 2.93, y0 + 1.3, 0.04), 0.01)
            for y in (0.07, 2.53):
                on(STEEL).rbox((0.2, 0.14, 0.05), (s * 2.92, y0 + y, 0.075), 0.01)
        gaps = ((-2.45, -1.35), (-0.3, 1.5)) if y0 == 0 else ((-1.9, -0.3), (0.7, 2.3))
        n = 25
        for k in range(n):
            x = -2.7 + k * 5.4 / (n - 1)
            if any(a < x < b for a, b in gaps):
                continue
            p = [(x - 0.08, 0.0), (x - 0.045, 0.035), (x + 0.045, 0.035), (x + 0.08, 0.0)]
            for (xa, za), (xb, zb) in zip(p, p[1:]):
                on(R).face([(xa, y0 + 0.16, za), (xb, y0 + 0.16, zb), (xb, y0 + 2.44, zb), (xa, y0 + 2.44, za)], ((xa + xb) / 2 - x, 0, 0.04))
        wins = [(0.6, 1.5)] if y0 == 0 else [(-1.1, 1.5), (1.5, 1.5)]
        for x, w in wins:
            on(LIGHT).rbox((w + 0.16, 1.12, 0.06), (x, y0 + 1.5, 0.03), 0.012)
            on(GLASS).rbox((w, 0.94, 0.01), (x, y0 + 1.5, 0.063), 0)
            on(LIGHT).rbox((0.05, 0.94, 0.02), (x, y0 + 1.5, 0.068), 0)
            on(DARK).rbox((w + 0.2, 0.05, 0.12), (x, y0 + 0.93, 0.07), 0.01)
            on(0xc4c7c9).rbox((w + 0.1, 0.18, 0.1), (x, y0 + 2.12, 0.06), 0.02)
            if y0 == 0:
                for k in range(8):
                    on(DARK).tube([(x - w / 2 + 0.1 + k * (w - 0.2) / 7, 1.0, 0.1), (x - w / 2 + 0.1 + k * (w - 0.2) / 7, 2.0, 0.1)], 0.009, seg=4)
    on(LIGHT).rbox((1.0, 2.12, 0.06), (-1.9, 1.16, 0.03), 0.012)
    on(0xb9bec2).rbox((0.86, 2.0, 0.02), (-1.9, 1.14, 0.068), 0.006)
    on(DARK).tube([(-1.58, 1.1, 0.08), (-1.58, 1.1, 0.13), (-1.7, 1.1, 0.13)], 0.012, seg=5)
    on(0xd09a10).rbox((0.34, 0.24, 0.008), (-1.9, 1.62, 0.082), 0.002)
    on(STEEL).rbox((1.1, 0.13, 0.42), (-1.9, 0.065, 0.24), 0.012)
    on(DARK).rbox((0.22, 0.1, 0.14), (-1.9, 2.36, 0.12), 0.02)
    on('licht').rbox((0.18, 0.012, 0.11), (-1.9, 2.305, 0.125), 0.002)
    on(0xf0efe9).rbox((1.7, 0.34, 0.03), (0.0, 2.6, 0.085), 0.006)
    t.text(0x2b3f55, lambda u, y, o: (u, y, 0.101 + o), 'BAULEITUNG', 0, 2.6, 0.2, 0.002)
    return t.skins


def container_wall(w, doors):
    """Seite (6 m) oder Türseite (2,4 m) zweier gestapelter Baucontainer: Rahmen, Eckbeschläge, Trapezblech oder Doppeltür mit Stangen."""
    t = Teile()
    on = t.on
    F, R = 0x3b3f43, 0x4a4f54
    for y0 in (0.0, 2.6):
        for y in (0.08, 2.52):
            on(F).rbox((w, 0.16, 0.07), (0, y0 + y, 0.035), 0.01)
        for s in (-1, 1):
            on(F).rbox((0.14, 2.6, 0.08), (s * (w / 2 - 0.07), y0 + 1.3, 0.04), 0.01)
            for y in (0.07, 2.53):
                on(STEEL).rbox((0.18, 0.14, 0.05), (s * (w / 2 - 0.08), y0 + y, 0.075), 0.01)
        n = 0 if doors else 25
        for k in range(n):
            x = -2.7 + k * 5.4 / (n - 1)
            p = [(x - 0.08, 0.0), (x - 0.045, 0.035), (x + 0.045, 0.035), (x + 0.08, 0.0)]
            for (xa, za), (xb, zb) in zip(p, p[1:]):
                on(R).face([(xa, y0 + 0.16, za), (xb, y0 + 0.16, zb), (xb, y0 + 2.44, zb), (xa, y0 + 2.44, za)], ((xa + xb) / 2 - x, 0, 0.04))
        if doors:
            on(BLACK).rbox((0.02, 2.24, 0.02), (0, y0 + 1.3, 0.01), 0)
            for s in (-1, 1):
                for k in range(4):
                    on(R).rbox((0.9, 0.06, 0.03), (s * 0.54, y0 + 0.45 + k * 0.55, 0.015), 0.006)
                for x in (0.22, 0.72):
                    on(STEEL).tube([(s * x, y0 + 0.14, 0.06), (s * x, y0 + 2.46, 0.06)], 0.018, seg=6)
                    on(STEEL).rbox((0.24, 0.035, 0.03), (s * (x + 0.1), y0 + 1.05, 0.085), 0.006)
                    for y in (0.35, 1.3, 2.25):
                        on(DARK).rbox((0.08, 0.05, 0.05), (s * x, y0 + y, 0.045), 0)
    return t.skins


def fence_foot():
    """Bauzaunfuß mit Pfosten, Schelle und Rohrrahmen-Ecken; Zaun läuft entlang x."""
    t = Teile()
    on = t.on
    rows = []
    for y, w, d in ((0.0, 0.12, 0.36), (0.1, 0.12, 0.36), (0.14, 0.09, 0.32)):
        c = 0.045
        rows.append([(-w, y, -d + c), (-w + c, y, -d), (w - c, y, -d), (w, y, -d + c), (w, y, d - c), (w - c, y, d), (-w + c, y, d), (-w, y, d - c), (-w, y, -d + c)])
    on(CONCRETE).grid(rows, lambda p: (p[0], 0, p[2]))
    on(CONCRETE).face(rows[-1][:-1], (0, 1, 0))
    for z in (-0.2, 0.2):
        on(BLACK).rbox((0.07, 0.004, 0.05), (0, 0.141, z), 0)
    for s in (-1, 1):
        on(ZINC).tube([(s * 0.045, 0.1, 0), (s * 0.045, 1.93, 0), (s * 0.075, 1.99, 0), (s * 0.2, 2.0, 0)], 0.021, seg=6)
    for y in (0.75, 1.55):
        on(DARK).rbox((0.15, 0.05, 0.065), (0, y, 0), 0.01)
        on(STEEL).tube([(0, y, -0.05), (0, y, 0.055)], 0.012, seg=5)
    return t.skins


def wreck(kind):
    """Ausgeschlachtetes Auto 4 x 1,7 m, 0,7 bis 0,8 m hoch: verbeulte Haut, eingedrücktes Dach, leere Fenster, offene Hauben. Bug +z."""
    t = Teile()
    on = t.on
    rnd = random.Random(20 + kind)
    dent = lambda k=1.0: rnd.uniform(-0.045, 0.045) * k
    zs = [-2.0, -1.72, -1.3, -0.85, -0.3, 0.25, 0.8, 1.25, 1.7, 2.0]
    deck = {0: [0.36, 0.46, 0.48, 0.48, 0.47, 0.47, 0.47, 0.45, 0.41, 0.33], 1: [0.42, 0.5, 0.5, 0.49, 0.48, 0.47, 0.46, 0.44, 0.4, 0.32], 2: [0.44, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.48, 0.44, 0.36]}[kind]
    wide = [0.7, 0.8, 0.84, 0.85, 0.85, 0.85, 0.85, 0.83, 0.79, 0.66]
    rows = []
    for z, y, w in zip(zs, deck, wide):
        arch = 0.17 if abs(abs(z) - 1.27) < 0.1 else 0.0
        half = lambda s: [(s * (w - 0.05), 0.12 + arch, z), (s * (w + dent()), 0.24 + arch * 0.7, z + dent()), (s * (w - 0.01 + dent()), y - 0.08 + dent(0.4), z + dent()), (s * (w - 0.1), y + dent(0.6), z + dent())]
        rows.append(half(-1) + [(0.0, y + 0.02 + dent(1.2), z + dent())] + half(1)[::-1])
    open_front, open_rear = kind != 1, kind == 0
    for r0, r1, z in zip(rows, rows[1:], zs):
        for k in range(8):
            top = k in (3, 4)
            if top and ((open_front and 0.8 <= z < 1.7) or (open_rear and z < -1.3) or -1.3 <= z < 0.8):
                continue
            out = (0, 1, 0) if top else (-1 if k < 4 else 1, 0.1, 0)
            on(T if rnd.random() < 0.8 or top else T2).face([r0[k], r0[k + 1], r1[k + 1], r1[k]], out)
            if rnd.random() < 0.13 and not top:
                a, b = Vector(r0[k]), Vector(r1[k + 1])
                m = (a + b) / 2 + Vector((out[0] * 0.012, 0, 0))
                on(RUST).face([tuple(m + Vector((0, -0.05, -0.1))), tuple(m + Vector((0, -0.04, 0.11))), tuple(m + Vector((0, 0.05, 0.07))), tuple(m + Vector((0, 0.045, -0.08)))], out)
    for r, s in ((rows[0], -1), (rows[-1], 1)):
        on(T2).face(r, (0, 0, s))
        on(DARK).rbox((1.36, 0.13, 0.1), (dent(), 0.2, s * 2.02), 0.03)
        for x in (-0.5, 0.5):
            if rnd.random() < 0.6:
                on(BLACK).rbox((0.26, 0.11, 0.03), (x, 0.32, s * 1.99), 0.01)
            else:
                on(0xb9bdbf if s > 0 else 0x7a1f1a).rbox((0.26, 0.11, 0.03), (x, 0.32, s * 1.995), 0.01)
    # Innenraum: dunkle Wanne, Sitzreste, Lenkrad, Motor
    on(BLACK).rbox((1.5, 0.05, 3.7), (0, 0.17, 0), 0)
    for x in (-0.36, 0.36):
        if rnd.random() < 0.75:
            on(0x3d3a38).rbox((0.46, 0.12, 0.44), (x, 0.3, -0.1), 0.04)
            on(0x3d3a38).rbox((0.44, 0.34, 0.1), (x, 0.46, -0.36), 0.04, -0.35)
    if open_front:
        on(0x55595c).rbox((0.5, 0.2, 0.42), (0.05, 0.32, 1.28), 0.04)
        on(STEEL).rbox((0.42, 0.06, 0.18), (0.05, 0.44, 1.28), 0.02)
        on(BLACK).tube([(-0.3, 0.38, 1.5), (0.0, 0.46, 1.42), (0.35, 0.36, 1.1)], 0.02, seg=5)
    # Aufbau: Säulen, eingedrücktes Dach
    y0 = 0.47
    top = {0: 0.74, 1: 0.78, 2: 0.8}[kind]
    zb, zt0, zt1, zf = {0: (-1.25, -0.8, 0.2, 0.8), 1: (-1.72, -1.5, 0.25, 0.85), 2: (-1.75, -1.65, 0.55, 1.05)}[kind]
    pil = [(zb, zt0), (zf, zt1), ((zb + zf) / 2, (zt0 + zt1) / 2)] + ([(-0.95, -0.95)] if kind else [])
    for a, b in pil:
        for s in (-1, 1):
            beam(on(T2), (s * 0.79, y0 - 0.02, a), (s * 0.67, top - 0.03, b), 0.07, 0.05, (1, 0, 0))
    n, m = 6, 4
    roof = [[(-0.69 + 1.38 * i / m, top + dent(0.7) - 0.09 * math.exp(-((i - m * 0.6) ** 2 + (j - n * 0.4) ** 2) / 1.8), zt0 - 0.03 + (zt1 - zt0 + 0.06) * j / n) for i in range(m + 1)] for j in range(n + 1)]
    on(T).grid(roof, lambda p: (0, 1, 0))
    on(T2).grid([[(x, y - 0.025, z) for x, y, z in r] for r in roof], lambda p: (0, -1, 0))
    for r in (roof[0], roof[-1]):
        on(T2).tube(r, 0.02, seg=4)
    if kind == 2:  # geschlossene Seitenwand des Kastenwagens
        for s in (-1, 1):
            on(T).face([(s * 0.8, y0 - 0.02, zb), (s * 0.8, y0 - 0.02, -0.4), (s * 0.7, top, -0.4), (s * 0.7, top, zt0)], (s, 0.2, 0))
    # Räder: Reifen, nackte Bremsscheibe oder leer
    for z in (-1.27, 1.27):
        for s in (-1, 1):
            q = rnd.random()
            if q < 0.4:
                on(RUBBER).tube([(s * 0.66, 0.2, z), (s * 0.85, 0.2, z)], 0.25, seg=14)
                on(0x6b6f73).tube([(s * 0.8, 0.2, z), (s * 0.86, 0.2, z)], 0.15, seg=10)
            elif q < 0.85:
                on(0x7a5b48).tube([(s * 0.72, 0.21, z), (s * 0.76, 0.21, z)], 0.15, seg=12)
                on(DARK).tube([(s * 0.76, 0.21, z), (s * 0.8, 0.21, z)], 0.06, seg=8)
    return t.skins


def bale():
    """Presspaket 0,95 x 0,7 x 0,75 m aus zerknülltem Blech."""
    t = Teile()
    on = t.on
    rnd = random.Random(31)
    n = (6, 4, 5)
    size = (0.95, 0.7, 0.75)
    cache = {}

    def pt(i, j, k):
        if (i, j, k) not in cache:
            cache[(i, j, k)] = tuple((v / n[a] - (0.5 if a != 1 else 0)) * size[a] + (0 if a == 1 and v == 0 else rnd.uniform(-0.038, 0.03) * (1 if v in (0, n[a]) else 0.7)) for a, v in enumerate((i, j, k)))
        return cache[(i, j, k)]
    for axis in range(3):
        u, v = [a for a in range(3) if a != axis]
        for side in (0, n[axis]):
            if axis == 1 and side == 0:
                continue
            for a in range(n[u]):
                for b in range(n[v]):
                    q = []
                    for da, db in ((0, 0), (1, 0), (1, 1), (0, 1)):
                        c = [0, 0, 0]
                        c[axis], c[u], c[v] = side, a + da, b + db
                        q.append(pt(*c))
                    out = [0, 0, 0]
                    out[axis] = 1 if side else -1
                    m = rnd.choice((T,) * 11 + (T2,) * 7 + (0x666b6f, 0x4a342a))
                    on(m).face(q[:3], tuple(out))
                    on(m if rnd.random() < 0.7 else T2).face([q[0], q[2], q[3]], tuple(out))
    for z in (-0.2, 0.16):
        on(DARK).tube([(-0.5, 0.05, z), (-0.5, 0.71, z), (0.5, 0.71, z), (0.5, 0.05, z)], 0.008, seg=4)
    return t.skins


def tyre():
    """Liegender Altreifen, r = 0,34, h = 0,2, mit Profilstollen."""
    t = Teile()
    on = t.on
    lathe(on(RUBBER), [(0.19, 0.03), (0.22, 0.005), (0.3, 0.0), (0.33, 0.04), (0.33, 0.16), (0.3, 0.2), (0.22, 0.195), (0.19, 0.17), (0.19, 0.03)], seg=16)
    for k in range(16):
        a = (k + 0.5) / 16 * TAU
        x, z = 0.333 * math.cos(a), 0.333 * math.sin(a)
        d = (-math.sin(a) * 0.045, math.cos(a) * 0.045)
        on(BLACK).face([(x - d[0], 0.045, z - d[1]), (x + d[0], 0.045, z + d[1]), (x + d[0], 0.155, z + d[1]), (x - d[0], 0.155, z - d[1])], (x, 0, z))
    return t.skins


def scrap_heap():
    """Schrotthaufen r = 1,5, h = 0,9: Bleche, Rohre, Felgen, Türen, Federn."""
    t = Teile()
    on = t.on
    rnd = random.Random(44)
    n = 16
    rows = [[(q * 1.42 * rnd.uniform(0.88, 1.08) * math.cos(k / n * TAU), h * 0.72, q * 1.42 * rnd.uniform(0.88, 1.08) * math.sin(k / n * TAU)) for k in range(n)] for q, h in ((1, 0), (0.75, 0.35), (0.42, 0.8), (0.1, 1.0))]
    for a, b in zip(rows, rows[1:]):
        for k in range(n):
            w = (k + 0.5) / n * TAU
            on(rnd.choice((0x5b4a40, 0x4d4038, 0x6a5445))).face([a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]], (math.cos(w), 0.8, math.sin(w)))
    on(0x5b4a40).face(rows[-1], (0, 1, 0))
    cols = (0x7a3b2e, 0x8d9296, 0x3a5a7a, 0x9a8440, 0x5a2f2f, 0x4a4f55, 0x4f6b4a, 0xb9b4a6, RUST, RUST)

    def spot(lift=0.05):
        a, q = rnd.uniform(0, TAU), math.sqrt(rnd.random()) * 1.25
        return Vector((q * math.cos(a), 0.72 * max(0, 1 - q / 1.4) ** 0.85 + lift, q * math.sin(a))), a
    for _ in range(26):  # geknickte Bleche
        p, a = spot()
        u = Vector((rnd.uniform(-1, 1), rnd.uniform(-0.2, 0.5), rnd.uniform(-1, 1))).normalized() * rnd.uniform(0.18, 0.42)
        v = u.cross(Vector((rnd.uniform(-0.4, 0.4), 1, rnd.uniform(-0.4, 0.4)))).normalized() * rnd.uniform(0.12, 0.3)
        f = Vector((0, rnd.uniform(-0.12, 0.16), 0))
        c = rnd.choice(cols)
        for q in ([p - u - v, p - v + f, p + v + f, p - u + v], [p - v + f, p + u - v, p + u + v, p + v + f]):
            on(c).face([tuple(x) for x in q], (0, 1, 0))
            on(DARK).face([tuple(x - Vector((0, 0.012, 0))) for x in q], (0, -1, 0))
    for _ in range(12):  # Rohre und Träger
        p, a = spot()
        d = Vector((rnd.uniform(-1, 1), rnd.uniform(-0.1, 0.6), rnd.uniform(-1, 1))).normalized() * rnd.uniform(0.25, 0.6)
        if rnd.random() < 0.6:
            on(rnd.choice((RUST, STEEL, DARK))).tube([tuple(p - d), tuple(p + d)], rnd.uniform(0.02, 0.045), seg=6)
        else:
            beam(on(rnd.choice((RUST, 0x4a4f55))), tuple(p - d), tuple(p + d), 0.09, 0.05)
    for _ in range(4):  # Felgen
        p, a = spot(0.08)
        d = Vector((math.cos(a) * 0.6, 1, math.sin(a) * 0.6)).normalized() * 0.07
        on(rnd.choice((0x9aa0a4, RUST))).tube([tuple(p - d), tuple(p + d)], 0.2, seg=12)
        on(BLACK).tube([tuple(p + d * 0.95), tuple(p + d * 1.06)], 0.09, seg=8)
    return t.skins


def grab():
    """Mehrschalengreifer, 1,75 m hoch, fünf gebogene Zinken mit Zylindern. Ursprung = Zinkenspitze unten."""
    t = Teile()
    on = t.on
    lathe(on(RED), [(0.0, 1.1), (0.3, 1.1), (0.36, 1.2), (0.36, 1.42), (0.24, 1.56), (0.0, 1.56)], seg=14)
    on(DARK).tube([(0, 1.54, 0), (0, 1.76, 0)], 0.1, seg=10)
    on(STEEL).tube([(-0.12, 1.78, 0), (0.12, 1.78, 0)], 0.09, seg=10)
    prof = ((0.3, 1.18), (0.62, 0.98), (0.8, 0.66), (0.74, 0.34), (0.52, 0.1), (0.3, 0.0))
    for k in range(5):
        a = k / 5 * TAU
        u, v = math.cos(a), math.sin(a)
        at = lambda r, y, w=0.0: (r * u - w * v, y, r * v + w * u)
        for j, ((r0, y0), (r1, y1)) in enumerate(zip(prof, prof[1:])):
            w0, w1 = [0.1 + 0.075 * math.sin(math.pi * min(1, (j + q) / 4.4)) if j + q < 5 else 0.02 for q in (0, 1)]
            nr, ny = -(y1 - y0), r1 - r0
            for e, m in ((1, 0x45494e), (-1, 0x5a5f64)):
                o = 0.03 * e
                L = math.hypot(nr, ny)
                dr, dy = nr / L * o, ny / L * o
                on(m).face([at(r0 + dr, y0 + dy, -w0), at(r0 + dr, y0 + dy, w0), at(r1 + dr, y1 + dy, w1), at(r1 + dr, y1 + dy, -w1)], (nr * e * u, ny * e, nr * e * v))
            for s in (-1, 1):
                L = math.hypot(nr, ny)
                dr, dy = nr / L * 0.03, ny / L * 0.03
                on(0x3a3d41).face([at(r0 - dr, y0 - dy, s * w0), at(r0 + dr, y0 + dy, s * w0), at(r1 + dr, y1 + dy, s * w1), at(r1 - dr, y1 - dy, s * w1)], (-s * v, 0, s * u))
        ram(on, at(0.3, 1.45), at(0.68, 0.98), 0.045)
        on(BLACK).tube([at(0.2, 1.55), at(0.42, 1.62), at(0.45, 1.36)], 0.014, seg=4)
    return t.skins


def scrap_crane():
    """Säulenkran: Fundamentring, Drehkranz mit Podest, Motorkasten mit Lüftung. Ursprung = Mastfuß, Ausleger nach -x."""
    t = Teile()
    on = t.on
    on(CONCRETE).rbox((1.8, 0.42, 1.8), (0, 0.21, 0), 0.05)
    for x in (-0.35, 0.35):
        for z in (-0.35, 0.35):
            on(DARK).rbox((0.3, 0.04, 0.3), (x, 0.44, z), 0.01)
            bolts(on, 0.11, 4, 0.46, 0.022, x, z, 0.78)
    lathe(on(DARK), [(0.62, 6.35), (0.62, 6.55), (0.52, 6.57), (0, 6.57)], seg=16)
    on(0x55595d).rbox((1.05, 1.0, 0.95), (0.95, 8.7, 0), 0.06)
    for k in range(6):
        on(BLACK).rbox((0.012, 0.04, 0.6), (1.478, 8.45 + k * 0.1, 0), 0)
    on(YELLOW).rbox((1.07, 0.12, 0.97), (0.95, 8.98, 0), 0.02)
    on(DARK).tube([(1.2, 9.2, 0.25), (1.2, 9.6, 0.25), (1.28, 9.68, 0.25)], 0.05, seg=8)
    on(STEEL).tube([(-7.0, 8.55, -0.25), (-7.0, 8.55, 0.25)], 0.2, seg=12)
    for z in (-0.27, 0.27):
        on(DARK).tube([(-7.0, 8.55, z - 0.02), (-7.0, 8.55, z + 0.02)], 0.26, seg=12)
    on(BLACK).tube([(0.4, 8.75, 0.12), (-2.5, 8.62, 0.12), (-5.0, 8.7, 0.12), (-6.9, 8.5, 0.12), (-7.05, 6.5, 0.1), (-6.95, 3.9, 0.08)], 0.028, seg=5)
    return t.skins


def bureau(out):
    """Bürocontainer 5,6 x 5,2 x 2,6 m: Trapezblech, Rahmen, Tür und Fenster nach +x und zur Straße (out), Vordach, Stufe, Regenrohr."""
    t = Teile()
    on = t.on
    B, B2 = 0x3f6f9c, 0x32597e
    W, D, h = 5.6, 5.2, 2.6

    def wall(p, half, holes):
        """p(u, y, o): Punkt der Wand, u längs, o nach außen; Felder um die Öffnungen (u0, u1, y0, y1)."""
        n = 26
        O = Vector(p(0, 0, 1)) - Vector(p(0, 0, 0))
        U = Vector(p(1, 0, 0)) - Vector(p(0, 0, 0))
        for k in range(n):
            a = -half + 2 * half * k / n
            s = 2 * half / n
            spans = [(0.12, h - 0.1)]
            for u0, u1, y0, y1 in holes:
                if a + s > u0 and a < u1:
                    spans = [(0.12, y0), (y1, h - 0.1)]
            for (ua, oa), (ub, ob), side in (((a, 0.03), (a + s * 0.35, 0.03), 0), ((a + s * 0.35, 0.03), (a + s * 0.5, 0.07), -1), ((a + s * 0.5, 0.07), (a + s * 0.85, 0.07), 0), ((a + s * 0.85, 0.07), (a + s, 0.03), 1)):
                for ya, yb in spans:
                    if yb - ya > 0.02:
                        on(B if side <= 0 else B2).face([p(ua, ya, oa), p(ub, ya, ob), p(ub, yb, ob), p(ua, yb, oa)], tuple(O + U * side))
        for y in (0.06, h - 0.05):
            beam(on(B2), p(-half - 0.06, y, 0.05), p(half + 0.06, y, 0.05), 0.12, 0.13)

    def window(p, u, w, y0=0.95, hh=1.15):
        for a, b in (((u - w / 2, y0), (u + w / 2, y0)), ((u - w / 2, y0 + hh), (u + w / 2, y0 + hh)), ((u - w / 2, y0), (u - w / 2, y0 + hh)), ((u + w / 2, y0), (u + w / 2, y0 + hh)), ((u, y0), (u, y0 + hh))):
            beam(on(LIGHT), p(*a, 0.07), p(*b, 0.07), 0.08, 0.08)
        q = [p(u - w / 2, y0, 0.05), p(u + w / 2, y0, 0.05), p(u + w / 2, y0 + hh, 0.05), p(u - w / 2, y0 + hh, 0.05)]
        on(GLASS).face(q, tuple(Vector(p(0, 0, 1)) - Vector(p(0, 0, 0))))
        for k in range(5):  # halb geschlossene Jalousie
            on(0xc4c7c9).face([p(u - w / 2, y0 + hh - 0.08 * k - 0.065, 0.056), p(u + w / 2, y0 + hh - 0.08 * k - 0.065, 0.056), p(u + w / 2, y0 + hh - 0.08 * k, 0.056), p(u - w / 2, y0 + hh - 0.08 * k, 0.056)], tuple(Vector(p(0, 0, 1)) - Vector(p(0, 0, 0))))
        beam(on(LIGHT), p(u - w / 2 - 0.08, y0 - 0.06, 0.12), p(u + w / 2 + 0.08, y0 - 0.06, 0.12), 0.14, 0.04)
    east = lambda u, y, o: (W / 2 + o, y, u)
    west = lambda u, y, o: (-W / 2 - o, y, u)
    street = lambda u, y, o: (u, y, out * (D / 2 + o))
    back = lambda u, y, o: (u, y, -out * (D / 2 + o))
    dz, wz = -out * 1.4, out * 0.8
    wall(east, D / 2, [(dz - 0.52, dz + 0.52, 0.12, 2.2), (wz - 0.97, wz + 0.97, 0.93, 2.12)])
    wall(west, D / 2, [])
    wall(street, W / 2, [(-1.02, 1.02, 0.93, 2.12)])
    wall(back, W / 2, [])
    window(east, wz, 1.85)
    window(street, 0, 1.95)
    for x in (-1, 1):
        for z in (-1, 1):
            on(B2).rbox((0.16, h, 0.16), (x * (W / 2 + 0.03), h / 2, z * (D / 2 + 0.03)), 0.015)
            on(STEEL).rbox((0.2, 0.14, 0.2), (x * (W / 2 + 0.03), h - 0.05, z * (D / 2 + 0.03)), 0.015)
    on(0xb9bcbe).rbox((W + 0.3, 0.09, D + 0.3), (0, h + 0.045, 0), 0.02)
    # Tür mit Rahmen, Glasausschnitt, Drücker, Vordach, Gitterrost-Stufe
    fx = W / 2 + 0.05
    on(LIGHT).rbox((0.07, 2.14, 1.06), (fx, 1.13, dz), 0.012)
    on(0xa9adb0).rbox((0.03, 2.0, 0.92), (fx + 0.035, 1.12, dz), 0.006)
    on(GLASS).rbox((0.01, 0.62, 0.5), (fx + 0.052, 1.62, dz), 0)
    on(DARK).tube([(fx + 0.05, 1.08, dz + 0.36), (fx + 0.11, 1.08, dz + 0.36), (fx + 0.11, 1.08, dz + 0.24)], 0.012, seg=5)
    on(STEEL).rbox((0.85, 0.05, 1.25), (fx + 0.44, 0.115, dz), 0.008)
    for k in range(8):
        on(DARK).rbox((0.8, 0.004, 0.02), (fx + 0.44, 0.142, dz - 0.5 + k * 0.143), 0)
    for x in (0.08, 0.8):
        on(STEEL).rbox((0.05, 0.09, 1.2), (fx + x, 0.045, dz), 0)
    on(0xb9bcbe).rbox((0.75, 0.04, 1.4), (fx + 0.36, 2.34, dz), 0.012)
    on(DARK).rbox((0.12, 0.1, 0.2), (fx + 0.08, 2.24, dz), 0.02)
    on('licht').rbox((0.1, 0.012, 0.17), (fx + 0.08, 2.185, dz), 0.002)
    on(0xe8e4d8).rbox((0.012, 0.3, 0.42), (fx + 0.035, 1.62, dz + out * 0.85), 0.003)
    for k in range(4):
        on(0x3b4a5a).rbox((0.004, 0.022, 0.3 - 0.05 * (k % 2)), (fx + 0.043, 1.71 - k * 0.055, dz + out * 0.85), 0)
    c = (-W / 2 - 0.13, D / 2 * -out)
    on(ZINC).tube([(c[0], h, c[1] + out * 0.3), (c[0], 0.2, c[1] + out * 0.3), (c[0] - 0.12, 0.08, c[1] + out * 0.3)], 0.045, seg=8)
    return t.skins


def shrub():
    """Heckenbusch 1,2 x 0,55 x 0,65 m."""
    t = Teile()
    rnd = random.Random(6)
    t.on(0x35542b).ellipsoid((0, 0.26, 0), (0.5, 0.27, 0.26), 12, 6)
    for x, y, z, k in ((-0.3, 0.24, 0.03, 1.0), (0.02, 0.32, -0.03, 1.15), (0.32, 0.23, 0.02, 0.95)):
        leaves(t.on, (x, y, z), (0.27 * k, 0.23 * k, 0.27 * k), 58, rnd, 0.075)
    return t.skins


def perennial(seed, blossom, n=34):
    """Staude r = 0,3, h = 0,45 mit Blüten."""
    t = Teile()
    rnd = random.Random(seed)
    leaves(t.on, (0, 0.13, 0), (0.24, 0.24, 0.24), n, rnd, 0.13)
    for _ in range(7 if blossom else 0):
        a, q = rnd.uniform(0, TAU), rnd.uniform(0.02, 0.2)
        x, z, y = q * math.cos(a), q * math.sin(a), rnd.uniform(0.36, 0.5)
        t.on(LEAF[0]).tube([(x * 0.5, 0.1, z * 0.5), (x, y, z)], 0.006, seg=3, caps=False)
        t.on(rnd.choice(blossom)).ellipsoid((x, y, z), (0.042, 0.032, 0.042), 5, 3)
    return t.skins


def wheel_stop():
    """Radstopper aus Gummi, 1,7 m, mit gelben Reflexstreifen und Schrauben."""
    t = Teile()
    on = t.on
    p = [(0.0, 0.085), (0.06, 0.078), (0.12, 0.045), (0.12, -0.045), (0.06, -0.078), (0.0, -0.085)]
    for a, b, m in [(-0.85, -0.62, 0x2a2c2f), (-0.62, -0.42, 0xd8a818), (-0.42, -0.1, 0x2a2c2f), (-0.1, 0.1, 0xd8a818), (0.1, 0.42, 0x2a2c2f), (0.42, 0.62, 0xd8a818), (0.62, 0.85, 0x2a2c2f)]:
        for (y0, z0), (y1, z1) in zip(p, p[1:]):
            on(m).face([(a, y0, z0), (b, y0, z0), (b, y1, z1), (a, y1, z1)], (0, y0 + y1 - 0.08, z0 + z1))
    for s in (-1, 1):
        on(0x2a2c2f).face([(s * 0.85, y, z) for y, z in p], (s, 0, 0))
        on(STEEL).tube([(s * 0.5, 0.115, 0), (s * 0.5, 0.128, 0)], 0.02, seg=6)
    return t.skins


MODELS = {
    'Minibagger': digger, 'Bautoilette': toilet, 'Geruest': scaffold, 'Rohrstapel': pipes, 'Haufen': heap, 'Kranfuss': crane_foot, 'Kranleiter': ladder, 'Krankabine': crane_cab, 'Krankopf': crane_top,
    'Ziegelwand': block_wall, 'Ziegelpalette': brick_pallet, 'Betonmischer': mixer, 'Schubkarre': barrow, 'Zementpalette': cement, 'Containerfront': container_front, 'Containerseite': lambda: container_wall(6.0, False), 'Containertueren': lambda: container_wall(2.4, True), 'Bauzaunfuss': fence_foot,
    'Wrack-1': lambda: wreck(0), 'Wrack-2': lambda: wreck(1), 'Wrack-3': lambda: wreck(2), 'Presspaket': bale, 'Altreifen': tyre, 'Schrotthaufen': scrap_heap, 'Greifer': grab, 'Schrottkran': scrap_crane,
    'Buerocontainer': lambda: bureau(1), 'Buerocontainer-r': lambda: bureau(-1), 'Heckenbusch': shrub, 'Staude': lambda: perennial(1, ()), 'Staude-rosa': lambda: perennial(2, (0xc0607f, 0xd88aa4)),
    'Staude-gelb': lambda: perennial(3, (0xe0b83a, 0xd89a28)), 'Radstopp': wheel_stop,
}


def main():
    sc = scene()
    models = {}
    for name, build in MODELS.items():
        skins = build()
        big = name in ('Geruest', 'Krankopf', 'Kranleiter', 'Schrottkran', 'Containerfront', 'Buerocontainer', 'Buerocontainer-r', 'Minibagger')
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 1400 if big else 6000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('SITE_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'sites.bin'))
    print('SITES', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
