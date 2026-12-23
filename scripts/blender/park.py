"""Modelliert Spielgeräte, Brunnen, Teich und Parkmöbel und schreibt src/world/park.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/park.py
Maße in Metern, Boden bei y = 0, Vorderseite +z. `d` dunkelt ab, weil das Spiel Möbel aufhellt (`PROP_BOOST`).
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


def d(c, k=0.72):
    return sum(min(255, round(((c >> s) & 255) * k)) << s for s in (16, 8, 0))


WOODS = [d(c) for c in (0x9a7248, 0x8c6540, 0xa87e52, 0x7f5a38)]
RED, BLUE, YELLOW, GREEN = d(0xd2362a), d(0x2f80c8), d(0xf2c21a), d(0x2f9f5a)
STEEL, DARK, ROPE, SAND = d(0x9aa1a8), d(0x3a3f45), d(0xc8ab78), d(0xdcc694)
STONE = [d(c) for c in (0x9b968a, 0x8b867b, 0xa8a398, 0x7f7b72)]
WATER, FOAM = d(0x3f8ab8), d(0xd6ecf6, 0.8)
LEAVES = [d(c) for c in (0x4a7a32, 0x3f6b2c, 0x5a8c3c)]


def ring(skin, r0, r1, y, seg=40, a0=0.0, a1=TAU, kx=1.0):
    """Flacher Ring (r0 = 0: Scheibe) mit Blick nach oben; kx staucht die z-Achse."""
    n = max(1, round(seg * (a1 - a0) / TAU))
    p = lambda r, a: (r * math.cos(a), y, r * kx * math.sin(a))
    for k in range(n):
        a, b = a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n
        skin.face([p(r0, a), p(r1, a), p(r1, b), p(r0, b)], (0, 1, 0))


def stones(on, rx, rz, n, size, rnd, y=0.0, flat=0.6):
    for k in range(n):
        a = (k + rnd.uniform(-0.2, 0.2)) / n * TAU
        s = size * rnd.uniform(0.8, 1.2)
        on(rnd.choice(STONE)).ellipsoid((rx * math.cos(a), y + s * flat * 0.35, rz * math.sin(a)), (s, s * flat, s * 0.85), 7, 4)


def tower():
    """Spielturm: Podest auf Rundhölzern, Zeltdach, Wellenrutsche nach +x, Leiter an -x, Kletternetz an +z."""
    t = Teile()
    on = t.on
    for sx in (-1, 1):
        for sz in (-1, 1):
            on(WOODS[0]).tube([(sx * 0.68, 0, sz * 0.68), (sx * 0.68, 2.3, sz * 0.68)], 0.075, seg=8)
            on(RED).ellipsoid((sx * 0.68, 2.3, sz * 0.68), (0.09, 0.05, 0.09), 8, 4)
    for k in range(8):
        on(WOODS[k % 4]).rbox((0.17, 0.05, 1.42), (-0.63 + k * 0.18, 1.3, 0), 0.008)
    for sz in (-1, 1):
        on(WOODS[1]).rbox((1.4, 0.12, 0.05), (0, 1.22, sz * 0.66), 0.01)
        on(WOODS[1]).rbox((1.4, 0.06, 0.06), (0, 2.02, sz * 0.68), 0.012)
    for k in range(9):  # Lattengeländer hinten, mit buntem Spielbrett
        on((RED, YELLOW, BLUE)[k % 3]).rbox((0.09, 0.62, 0.025), (-0.56 + k * 0.14, 1.68, -0.68), 0.006)
    # Zeltdach: vier gebogene Bahnen, abwechselnd blau und gelb
    n = 5
    for q in range(4):
        w = q * TAU / 4
        c, s = math.cos(w), math.sin(w)
        rows = []
        for j in range(n + 1):
            u = j / n
            half = 0.95 * (1 - u)
            y = 2.28 + 0.75 * u ** 1.35
            rows.append([(c * half - s * (v * half), y, s * half + c * (v * half)) for v in (-1, -0.33, 0.33, 1)])
        for j in range(n):
            for i in range(3):
                sk = on(BLUE if i != 1 else YELLOW)
                quad = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]]
                sk.face(quad, (c, 0.8, s))
                on(d(0x24588a)).face([(a, y - 0.012, b) for a, y, b in quad], (-c, -0.8, -s))
    on(RED).ellipsoid((0, 3.06, 0), (0.07, 0.08, 0.07), 10, 6)
    # Rutsche: Wanne mit hochgezogenen Rändern
    path = [(0.72, 1.34), (0.95, 1.31), (1.3, 1.08), (1.75, 0.78), (2.2, 0.48), (2.6, 0.28), (3.0, 0.2), (3.35, 0.19)]
    prof = [(-0.3, 0.2), (-0.27, 0.06), (-0.2, 0.0), (0.2, 0.0), (0.27, 0.06), (0.3, 0.2)]
    rows = [[(x, y + dy, z) for z, dy in prof] for x, y in path]
    for a, b in zip(rows, rows[1:]):
        for i in range(len(prof) - 1):
            quad = [a[i], a[i + 1], b[i + 1], b[i]]
            nz = -1 if i > 2 else 1 if i < 2 else 0
            on(RED).face(quad, (0.3, 1.0, nz * 2.0))
            on(d(0xa02a20)).face([(x, y - 0.018, z * 1.05) for x, y, z in quad], (-0.3, -1.0, -nz * 2.0))
    for sz in (-1, 1):
        on(RED).tube([(x, y + 0.2, sz * 0.3) for x, y in path], 0.022, seg=6)
        on(STEEL).tube([(2.35, 0, sz * 0.24), (2.35, 0.4, sz * 0.24)], 0.025, seg=6)
        on(YELLOW).tube([(0.7, 1.3, sz * 0.36), (0.72, 1.95, sz * 0.36), (0.98, 1.95, sz * 0.36), (1.05, 1.4, sz * 0.32)], 0.02, seg=6)
    # Leiter und Griffe
    for sz in (-1, 1):
        on(WOODS[2]).tube([(-1.12, 0, sz * 0.26), (-0.74, 1.3, sz * 0.26), (-0.72, 1.95, sz * 0.26)], 0.035, seg=7)
    for k in range(5):
        y = 0.22 + k * 0.24
        on((YELLOW, RED, BLUE)[k % 3]).tube([(-1.12 + y * 0.292, y, -0.27), (-1.12 + y * 0.292, y, 0.27)], 0.024, seg=7)
    # Kletternetz
    for k in range(6):
        x = -0.6 + k * 0.24
        on(ROPE).tube([(x, 1.26, 0.72), (x * 1.15, 0.02, 1.25)], 0.013, seg=5)
    for k in range(5):
        y = 0.2 + k * 0.22
        z = 1.25 - (y - 0.02) / 1.24 * 0.53
        w = 0.69 - y * 0.07
        on(ROPE).tube([(-w, y, z), (w, y, z)], 0.013, seg=5)
    return t.skins


def swing():
    """Doppelschaukel: Balken längs x auf A-Böcken, Sitze an Ketten."""
    t = Teile()
    on = t.on
    for sx in (-1, 1):
        for sz in (-1, 1):
            on(GREEN).tube([(sx * 1.62, 0, sz * 1.0), (sx * 1.5, 2.34, sz * 0.05)], 0.05, seg=8)
            on(DARK).rbox((0.2, 0.05, 0.2), (sx * 1.62, 0.025, sz * 1.0), 0.01)
        on(GREEN).tube([(sx * 1.57, 0.95, -0.62), (sx * 1.57, 0.95, 0.62)], 0.028, seg=6)
    on(YELLOW).tube([(-1.68, 2.36, 0), (1.68, 2.36, 0)], 0.058, seg=10)
    for x, c, a in ((-0.7, BLUE, 0.1), (0.7, RED, -0.16)):
        z, y = 1.82 * math.sin(a), 2.36 - 1.82 * math.cos(a)
        on(DARK).rbox((0.46, 0.035, 0.2), (x, y, z), 0.01, a)
        on(c).rbox((0.4, 0.012, 0.15), (x, y + 0.024, z), 0.003, a)
        for sx in (-1, 1):
            on(STEEL).tube([(x + sx * 0.21, 2.32, 0), (x + sx * 0.21, y + 0.02, z)], 0.011, seg=5)
            on(DARK).rbox((0.05, 0.1, 0.08), (x + sx * 0.21, 2.32, 0), 0.01)
            for k in range(6):
                u = 0.1 + k * 0.16
                on(STEEL).ellipsoid((x + sx * 0.21, 2.32 + (y - 2.32) * u, z * u), (0.02, 0.035, 0.014), 5, 3)
    return t.skins


def seesaw():
    t = Teile()
    on = t.on
    k = math.tan(0.17)
    at = lambda x, y: (x, 0.5 + y + x * k, 0)
    on(BLUE).tube([at(-1.6, 0), at(1.6, 0)], 0.06, seg=8, squash=(1.5, 0.8))
    for sz in (-1, 1):
        on(DARK).tube([(-0.28, 0, sz * 0.16), (0, 0.46, sz * 0.12), (0.28, 0, sz * 0.16)], 0.035, seg=7)
    on(STEEL).tube([(0, 0.47, -0.17), (0, 0.47, 0.17)], 0.03, seg=8)
    for sx, c in ((-1, RED), (1, YELLOW)):
        x, y, _ = at(sx * 1.38, 0.075)
        on(c).ellipsoid((x, y, 0), (0.21, 0.035, 0.17), 12, 5)
        hx, hy, _ = at(sx * 1.05, 0)
        on(STEEL).tube([(hx, hy, 0), (hx, hy + 0.3, 0)], 0.018, seg=6)
        on(c).tube([(hx, hy + 0.3, -0.17), (hx, hy + 0.3, 0.17)], 0.022, seg=7)
        # halber Autoreifen als Puffer
        on(DARK).tube([(sx * 1.55 + 0.17 * math.cos(a / 6 * math.pi), 0.14 * math.sin(a / 6 * math.pi), 0) for a in range(7)], 0.06, seg=7)
    return t.skins


def sandbox():
    """Sandkasten 2,8 x 1,9 m mit Sitzbrettern, Hügel, Burg, Eimer und Schaufel."""
    t = Teile()
    on = t.on
    rnd = random.Random(4)
    for sz in (-1, 1):
        on(WOODS[0]).rbox((2.8, 0.26, 0.09), (0, 0.13, sz * 0.88), 0.02)
        on(WOODS[2]).rbox((2.86, 0.045, 0.24), (0, 0.28, sz * 0.88), 0.012)
    for sx in (-1, 1):
        on(WOODS[1]).rbox((0.09, 0.26, 1.7), (sx * 1.36, 0.13, 0), 0.02)
        on(WOODS[3]).rbox((0.24, 0.04, 1.56), (sx * 1.36, 0.275, 0), 0.012)
    nx, nz = 12, 8
    h = lambda x, z: 0.15 + 0.13 * math.exp(-((x + 0.65) ** 2 + (z - 0.2) ** 2) * 3.5) + 0.05 * math.exp(-((x - 0.75) ** 2 + (z + 0.3) ** 2) * 5) + 0.012 * math.sin(x * 9 + z * 4)
    rows = [[(-1.32 + 2.64 * i / nx, h(-1.32 + 2.64 * i / nx, -0.84 + 1.68 * j / nz), -0.84 + 1.68 * j / nz) for i in range(nx + 1)] for j in range(nz + 1)]
    on(SAND).grid(rows, (0, 1, 0))
    for x, z, r, e in ((0.62, -0.32, 0.09, 0.2), (0.88, -0.32, 0.08, 0.17), (0.75, -0.12, 0.075, 0.15)):  # Burg
        lathe(on(d(0xc9b07a)), [(r, 0), (r * 0.86, e), (r * 0.4, e + 0.005), (0, e + 0.09)], x, z, 10, 0.17)
    lathe(on(RED), [(0.07, 0.17), (0.1, 0.36), (0.085, 0.36), (0.06, 0.2)], 0.1, 0.45, 12)
    on(YELLOW).tube([(0.1 + 0.1 * math.cos(a / 6 * math.pi), 0.36 + 0.12 * math.sin(a / 6 * math.pi), 0.45) for a in range(7)], 0.008, seg=5)
    on(BLUE).rbox((0.09, 0.012, 0.13), (-0.2, 0.2, -0.35), 0.003)
    on(BLUE).tube([(-0.2, 0.2, -0.3), (-0.2, 0.23, -0.08)], 0.012, seg=6)
    return t.skins


def goal():
    """Tor 3,1 x 2,0 m, Öffnung nach +z, Netz aus Schnüren bis z = -0,95."""
    t = Teile()
    on = t.on
    W, B = d(0xf4f4f2, 0.76), d(0xdfe3e4, 0.62)
    on(W).tube([(-1.5, 0, 0), (-1.5, 1.98, 0), (-1.499, 2.0, 0), (1.499, 2.0, 0), (1.5, 1.98, 0), (1.5, 0, 0)], 0.055, seg=8)
    for sx in (-1, 1):
        on(STEEL).tube([(sx * 1.5, 1.98, 0), (sx * 1.5, 1.9, -0.45), (sx * 1.5, 0.03, -0.95), (sx * 1.5, 0.03, 0)], 0.024, seg=6)
    on(STEEL).tube([(-1.5, 0.03, -0.95), (1.5, 0.03, -0.95)], 0.024, seg=6)

    def cord(a, b, n):
        s = 0.006
        for q in ((s, 0, 0), (0, s, 0)) if n != 'y' else ((s, 0, 0), (0, 0, s)):
            quad = [tuple(a[i] - q[i] for i in range(3)), tuple(a[i] + q[i] for i in range(3)), tuple(b[i] + q[i] for i in range(3)), tuple(b[i] - q[i] for i in range(3))]
            on(B).face(quad, (0.1, 0.2, 1))
            on(B).face(quad, (-0.1, -0.2, -1))
    back = [(1.98, 0.0), (1.9, -0.45), (1.0, -0.69), (0.03, -0.95)]
    for k in range(1, 15):
        x = -1.5 + k * 0.2
        for (y0, z0), (y1, z1) in zip(back, back[1:]):
            cord((x, y0, z0), (x, y1, z1), 'x')
    for k in range(10):
        y = 0.2 + k * 0.19
        z = -0.95 + (y - 0.03) / 1.87 * 0.5
        cord((-1.5, y, z), (1.5, y, z), 'y')
        for sx in (-1, 1):
            cord((sx * 1.5, y, z), (sx * 1.5, y, 0), 'y')
    for sx in (-1, 1):
        for k in range(1, 5):
            z = -0.19 * k
            cord((sx * 1.5, 0.03, z), (sx * 1.5, min(1.94, 1.9 - (-z - 0.45) / 0.5 * 1.87 if z < -0.45 else 1.94), z), 'x')
    return t.skins


def basket():
    """Basketballkorb: Mast nach hinten (-z), Brett mit Zielfeld, Ring in 3,05 m Höhe mit Netz."""
    t = Teile()
    on = t.on
    on(DARK).tube([(0, 0, -0.55), (0, 2.7, -0.55), (0, 3.2, -0.1)], 0.07, seg=8)
    on(DARK).rbox((0.5, 0.06, 0.5), (0, 0.03, -0.55), 0.015)
    on(d(0xf0f2f2, 0.76)).rbox((1.5, 0.95, 0.04), (0, 3.35, 0), 0.012)
    for w, h, y in ((1.4, 0.05, 3.79), (1.4, 0.05, 2.91), (0.6, 0.04, 3.55), (0.6, 0.04, 3.13)):
        on(RED).rbox((w, h, 0.01), (0, y, 0.024), 0.002)
    for sx in (-1, 1):
        on(RED).rbox((0.05, 0.93, 0.01), (sx * 0.69, 3.35, 0.024), 0.002)
        on(RED).rbox((0.04, 0.42, 0.01), (sx * 0.28, 3.34, 0.024), 0.002)
    on(d(0xe8641c)).tube([(0.225 * math.cos(k / 14 * TAU), 3.05, 0.3 + 0.225 * math.sin(k / 14 * TAU)) for k in range(15)], 0.014, seg=6)
    on(DARK).rbox((0.14, 0.05, 0.1), (0, 3.05, 0.05), 0.01)
    for k in range(10):
        for s in (-1, 1):
            a, b = k / 10 * TAU, (k + s) / 10 * TAU
            on(d(0xf4f4f2, 0.76)).tube([(0.22 * math.cos(a), 3.04, 0.3 + 0.22 * math.sin(a)), (0.13 * math.cos(b), 2.65, 0.3 + 0.13 * math.sin(b))], 0.006, seg=3, caps=False)
    return t.skins


def fountain(big):
    """Schalenbrunnen: gegliederter Beckenrand, Wasser, Säule mit Schalen, Wasserstrahlen in Bögen."""
    t = Teile()
    on = t.on
    R, top = (4.72, 3.42) if big else (2.7, 2.7)
    edge, n = 0.72, 36 if big else 28
    lathe(on(STONE[2]), [(R, 0), (R, 0.1), (R - 0.08, 0.16), (R - 0.1, edge - 0.18), (R + 0.02, edge - 0.1), (R + 0.02, edge), (R - 0.34, edge), (R - 0.36, 0.5)], seg=n)
    for k in range(n // 2):  # Pfeiler am Rand
        a = (k * 2 + 1) / n * TAU
        on(STONE[1]).tube([((R - 0.07) * math.cos(a), 0.1, (R - 0.07) * math.sin(a)), ((R - 0.07) * math.cos(a), edge - 0.12, (R - 0.07) * math.sin(a))], 0.06, seg=6)
    ring(on(WATER), 0, R - 0.34, 0.58, n)
    bowls = [(1.9, 1.75), (1.05, 3.0)] if big else [(1.2, 1.45), (0.5, 2.2)]
    lathe(on(STONE[0]), [(0.62, 0.5), (0.6, 0.75), (0.34, 0.9), (0.22, 1.05), (0.2, bowls[0][1] - 0.25), (0.34, bowls[0][1] - 0.12)], seg=14)
    lathe(on(STONE[0]), [(0.2, bowls[0][1]), (0.13, bowls[0][1] + 0.25), (0.13, bowls[1][1] - 0.16), (0.22, bowls[1][1] - 0.08)], seg=12)
    for r, y in bowls:
        lathe(on(STONE[2]), [(0.2, y - 0.2), (r * 0.6, y - 0.15), (r * 0.93, y - 0.03), (r, y + 0.06), (r * 0.95, y + 0.07), (r * 0.9, y)], seg=24)
        ring(on(WATER), 0, r * 0.93, y + 0.035, 24)
    lathe(on(STONE[1]), [(0.1, bowls[1][1]), (0.08, bowls[1][1] + 0.12), (0.12, bowls[1][1] + 0.18), (0.0, bowls[1][1] + 0.24)], seg=10)

    def fall(r0, y0, r1, y1, m, w, lift=0.0, turn=0.0):
        for k in range(m):
            a = (k + turn) / m * TAU
            pts = []
            for j in range(6):
                u = j / 5
                r = r0 + (r1 - r0) * u
                pts.append((r * math.cos(a), y0 + 4 * lift * u * (1 - u) + (y1 - y0) * (u * u if not lift else u), r * math.sin(a)))
            on(FOAM).tube(pts, lambda u: w * (0.7 + 0.6 * u), seg=5, caps=False)
            on(FOAM).ellipsoid((r1 * math.cos(a), y1 + 0.01, r1 * math.sin(a)), (w * 5, 0.02, w * 5), 8, 3)
    (r0, y0), (r1, y1) = bowls
    fall(0.03, y1 + 0.24, r1 * 0.7, y1 + 0.05, 6, 0.014, 0.12 if big else 0.18)
    fall(r1, y1 + 0.05, r1 + 0.28, y0 + 0.05, 10, 0.014)
    fall(r0, y0 + 0.05, r0 + 0.3, 0.58, 14 if big else 10, 0.018, 0.0, 0.5)
    if big:
        fall(R - 0.5, 0.66, 2.5, 0.6, 12, 0.02, 0.55)
    return t.skins


def pond():
    """Teich 16,6 x 12,6 m: Ufer aus Steinen, flacher Rand, Wasser mit hellerem Flachwasser, Kies."""
    t = Teile()
    on = t.on
    rnd = random.Random(8)
    k = 5.75 / 7.75
    ring(on(d(0x8a7f68)), 7.4, 8.25, 0.075, 44, kx=6.25 / 8.25)
    tones = (0x4a8490, 0x43798a, 0x3c6f84, 0x35667e, 0x2f5e79, 0x2a5876)
    for q, c in enumerate(tones):
        ring(on(d(c)), 0 if q == 5 else 7.25 - q * 0.5, 7.75 - q * 0.5, 0.15, 44, kx=k)
    stones(on, 7.85, 5.85, 46, 0.42, rnd, 0.06, 0.55)
    stones(on, 8.0, 6.05, 22, 0.24, rnd, 0.04, 0.6)
    return t.skins


def lily():
    """Seerosenblatt mit Kerbe, Blüte und Nebenblatt."""
    t = Teile()
    on = t.on
    for x, z, r, a in ((0, 0, 0.42, 0.4), (0.52, 0.2, 0.26, 2.2), (-0.2, 0.5, 0.22, 4.0)):
        for sk, r0, r1, y in ((LEAVES[2], 0.0, r * 0.88, 0.008), (LEAVES[0], r * 0.88, r, 0.012)):
            for k in range(14):
                p, q = a + 0.25 + (TAU - 0.5) * k / 14, a + 0.25 + (TAU - 0.5) * (k + 1) / 14
                on(sk).face([(x + r0 * math.cos(p), y, z + r0 * math.sin(p)), (x + r1 * math.cos(p), y, z + r1 * math.sin(p)), (x + r1 * math.cos(q), y, z + r1 * math.sin(q)), (x + r0 * math.cos(q), y, z + r0 * math.sin(q))], (0, 1, 0))
    for ringn, (m, r, h, c) in enumerate(((8, 0.15, 0.07, d(0xf0a8c4, 0.76)), (6, 0.09, 0.12, d(0xf8d4e0, 0.76)))):
        for k in range(m):
            a = (k + ringn * 0.5) / m * TAU
            p = lambda rr, w, y: (rr * math.cos(a + w), y, rr * math.sin(a + w))
            for s in (1, -1):
                on(c).face([p(0.02, 0, 0.03), p(r * 0.7, 0.3, 0.03 + h * 0.6), p(r, 0, 0.03 + h), p(r * 0.7, -0.3, 0.03 + h * 0.6)], (-math.cos(a) * s, s, -math.sin(a) * s))
    on(YELLOW).ellipsoid((0, 0.05, 0), (0.04, 0.03, 0.04), 8, 4)
    return t.skins


def reeds():
    t = Teile()
    on = t.on
    rnd = random.Random(3)
    for k in range(26):
        x, z = rnd.gauss(0, 0.2), rnd.gauss(0, 0.17)
        h, a, lean = rnd.uniform(0.7, 1.45), rnd.uniform(0, TAU), rnd.uniform(0.08, 0.42)
        w = (-math.sin(a) * 0.017, 0, math.cos(a) * 0.017)
        pts = [(x + math.cos(a) * lean * u * u, h * (u - 0.12 * u * u), z + math.sin(a) * lean * u * u) for u in (0, 0.4, 0.75, 1)]
        for (p, q, s0, s1) in ((pts[0], pts[1], 1, 1), (pts[1], pts[2], 1, 0.7), (pts[2], pts[3], 0.7, 0.08)):
            quad = [tuple(p[i] - w[i] * s0 for i in range(3)), tuple(p[i] + w[i] * s0 for i in range(3)), tuple(q[i] + w[i] * s1 for i in range(3)), tuple(q[i] - w[i] * s1 for i in range(3))]
            sk = on((d(0x7f9a42), d(0x6d8a38), d(0x93a552))[k % 3])
            sk.face(quad, (math.cos(a), 0.4, math.sin(a)))
            sk.face(quad, (-math.cos(a), -0.4, -math.sin(a)))
    for k in range(6):
        x, z, h = rnd.gauss(0, 0.16), rnd.gauss(0, 0.14), rnd.uniform(1.15, 1.42)
        on(d(0x7a8a42)).tube([(x, 0, z), (x + 0.04, h, z)], 0.009, seg=4)
        on(d(0x6a4224)).tube([(x + 0.034, h - 0.26, z), (x + 0.04, h - 0.06, z)], 0.026, seg=7)
    return t.skins


def duck():
    """Stockente, schwimmend; Blick nach +z, Wasserlinie bei y = 0."""
    t = Teile()
    on = t.on
    on(d(0x9b9488)).ellipsoid((0, 0.055, -0.02), (0.1, 0.085, 0.19), 12, 8)
    on(d(0x5f4634)).ellipsoid((0, 0.075, 0.115), (0.08, 0.08, 0.08), 10, 6)
    for sx in (-1, 1):
        on(d(0x7a7468)).ellipsoid((sx * 0.082, 0.085, -0.05), (0.03, 0.055, 0.145), 9, 5)
        on(d(0x3558a0)).ellipsoid((sx * 0.105, 0.075, -0.1), (0.01, 0.018, 0.04), 6, 4)
    on(d(0x2c2a28)).tube([(0, 0.09, -0.17), (0, 0.13, -0.26)], lambda u: 0.045 * (1 - 0.75 * u), seg=7, squash=(1.3, 0.6))
    on(d(0x1f5a3a)).tube([(0, 0.11, 0.14), (0, 0.18, 0.165), (0, 0.23, 0.175)], 0.036, seg=9)
    on(d(0xe8e4d8)).tube([(0, 0.135, 0.15), (0, 0.15, 0.155)], 0.041, seg=9)
    on(d(0x1f5a3a)).ellipsoid((0, 0.255, 0.19), (0.044, 0.045, 0.056), 10, 7)
    on(d(0xe0a82a)).tube([(0, 0.248, 0.23), (0, 0.236, 0.3)], lambda u: 0.024 - 0.006 * u, seg=7, squash=(1.3, 0.55))
    for sx in (-1, 1):
        on(d(0x0c0c0c)).ellipsoid((sx * 0.038, 0.268, 0.208), (0.007, 0.008, 0.008), 6, 4)
    return t.skins


def jetty():
    """Steg 3,6 x 1,5 m längs x mit Bohlen, Pfählen und einem Geländer an -z."""
    t = Teile()
    on = t.on
    for k in range(18):
        on(WOODS[(k * 3) % 4]).rbox((0.185, 0.045, 1.5 + 0.03 * (k % 3)), (-1.7 + k * 0.2, 0.2, 0), 0.008)
    for sz in (-1, 1):
        on(WOODS[3]).rbox((3.6, 0.1, 0.08), (0, 0.13, sz * 0.55), 0.012)
        for x in (-1.6, 0, 1.6):
            hi = 0.5 if sz > 0 else 1.05
            on(WOODS[1]).tube([(x, 0, sz * 0.7), (x, hi, sz * 0.7)], 0.06, seg=8)
            on(WOODS[2]).ellipsoid((x, hi, sz * 0.7), (0.066, 0.02, 0.066), 8, 3)
    on(ROPE).tube([(-1.6 + k * 0.4, 0.94 - 0.1 * math.sin((k % 4) / 4 * math.pi), -0.7) for k in range(9)], 0.018, seg=6)
    return t.skins


def play_ground():
    """Fallschutzfläche 14,2 x 11,2 m: Sand mit Rundholz-Palisaden als Rand."""
    t = Teile()
    on = t.on
    k = 5.5 / 7.0
    ring(on(SAND), 0, 3.0, 0.09, 40, kx=k)
    ring(on(d(0xd4bd8a)), 3.0, 6.9, 0.09, 40, kx=k)
    n = 88
    for i in range(n):
        a = i / n * TAU
        h = 0.17 + 0.035 * ((i * 7) % 3)
        x, z = 7.0 * math.cos(a), 5.5 * math.sin(a)
        on(WOODS[(i * 5) % 4]).tube([(x, 0, z), (x, h, z)], 0.21 * (0.9 + 0.2 * abs(math.sin(a))), seg=7)
    return t.skins


def plaza():
    """Platz um den Brunnen, 18,6 m: Plattenringe mit Fugen, Sternmotiv und Randstein."""
    t = Teile()
    on = t.on
    fuge = d(0x7d776b)
    ring(on(fuge), 0, 9.3, 0.03, 48)
    rings = [(2.75, 3.75), (3.8, 4.75), (4.8, 5.75), (5.8, 6.5), (6.55, 7.6), (7.65, 8.75), (8.8, 9.3)]
    for q, (r0, r1) in enumerate(rings):
        n = 24 if q < 3 else 48
        for k in range(n):
            a, b = (k + 0.5 * (q % 2)) / n * TAU, (k + 1 + 0.5 * (q % 2)) / n * TAU
            g0, g1 = 0.02 / r0, 0.02 / r1
            col = d(0x9c9488) if q in (0, 3, 6) else d((0xb8b1a1, 0xb1a998, 0xbeb7a8)[(k * 5 + q) % 3])
            p = lambda r, w: (r * math.cos(w), 0.06, r * math.sin(w))
            on(col).face([p(r0, a + g0), p(r1, a + g1), p(r1, b - g1), p(r0, b - g0)], (0, 1, 0))
    return t.skins


def flower_bed():
    """Rundbeet 2,4 m: Steinkranz und gewölbte Erde (Blumen setzt das Spiel)."""
    t = Teile()
    on = t.on
    rnd = random.Random(6)
    lathe(on(d(0x5a4430)), [(1.12, 0.06), (0.9, 0.16), (0.5, 0.21), (0.0, 0.23)], seg=20)
    stones(on, 1.12, 1.12, 20, 0.19, rnd, 0.03, 0.75)
    for k in range(26):
        a, r = rnd.uniform(0, TAU), rnd.uniform(0.15, 0.95)
        x, z, y = r * math.cos(a), r * math.sin(a), 0.22 - 0.08 * r
        for q in range(3):
            w = a + q * 2.1
            tip = (x + 0.12 * math.cos(w), y + 0.13, z + 0.12 * math.sin(w))
            for s in (1, -1):
                on(LEAVES[(k + q) % 3]).face([(x - 0.025 * math.sin(w), y - 0.01, z + 0.025 * math.cos(w)), (x + 0.025 * math.sin(w), y - 0.01, z - 0.025 * math.cos(w)), tip], (-math.cos(w) * s, s, -math.sin(w) * s))
    return t.skins


def big_bed():
    """Rundbeet 4,4 m in der Wegkreuzung: Mauerkranz, Erdring, Rasenkuppe."""
    t = Teile()
    on = t.on
    ring(on(d(0xcfc8b6)), 2.1, 3.0, 0.03, 36)
    lathe(on(d(0x4a3a2a)), [(2.05, 0.1), (1.9, 0.2), (1.62, 0.23)], seg=28)
    lathe(on(d(0x4f8a3a)), [(1.66, 0.22), (1.2, 0.27), (0.6, 0.3), (0.0, 0.31)], seg=28)
    n = 34
    for k in range(n):
        a, b = (k + 0.04) / n * TAU, (k + 0.96) / n * TAU
        p = lambda r, y, w: (r * math.cos(w), y, r * math.sin(w))
        c = STONE[(k * 7) % 4]
        out = (math.cos((a + b) / 2), 0, math.sin((a + b) / 2))
        on(c).face([p(2.24, 0, a), p(2.22, 0.24, a), p(2.22, 0.24, b), p(2.24, 0, b)], out)
        on(c).face([p(2.22, 0.24, a), p(2.0, 0.24, a), p(2.0, 0.24, b), p(2.22, 0.24, b)], (0, 1, 0))
        on(c).face([p(2.0, 0.24, a), p(2.0, 0.1, a), p(2.0, 0.1, b), p(2.0, 0.24, b)], (-out[0], 0, -out[2]))
    return t.skins


def pergola():
    """Pergola 3,8 x 2,9 m mit geschwungenen Balkenköpfen, Rankgitter und Kletterrosen."""
    t = Teile()
    on = t.on
    W = d(0xf0ece0, 0.74)
    rnd = random.Random(12)
    for sx in (-1, 1):
        for sz in (-1, 1):
            on(W).rbox((0.16, 2.5, 0.16), (sx * 1.6, 1.25, sz * 1.2), 0.02)
            on(W).rbox((0.24, 0.16, 0.24), (sx * 1.6, 0.08, sz * 1.2), 0.02)
            on(W).tube([(sx * 1.6, 1.95, sz * 1.2), (sx * 1.15, 2.45, sz * 1.2)], 0.04, seg=6)
    for sz in (-1, 1):
        on(W).rbox((3.7, 0.16, 0.08), (0, 2.56, sz * 1.2), 0.02)
    for k in range(9):
        x = -1.72 + k * 0.43
        on(W).rbox((0.06, 0.12, 2.9), (x, 2.68, 0), 0.012)
    for k in range(6):  # Rankgitter an -z
        on(W).rbox((3.05, 0.03, 0.02), (0, 0.5 + k * 0.32, -1.2), 0.004)
    for k in range(9):
        on(W).rbox((0.03, 1.85, 0.02), (-1.4 + k * 0.35, 1.2, -1.21), 0.004)
    for k in range(330):  # Laub: einzelne Blätter, am Gitter hoch und über das Dach
        if k < 150:
            side = rnd.choice((-1, 1))
            y = 2.5 * rnd.random()
            p = (side * (1.45 - rnd.random() ** 2 * (0.5 + 0.35 * y)), y, -1.2 + rnd.gauss(0, 0.08))
        else:
            p = (rnd.uniform(-1.85, 1.85), 2.76 + rnd.uniform(0, 0.13), -1.5 + 2.3 * rnd.random() ** 1.4)
        a, tilt, size = rnd.uniform(0, TAU), rnd.uniform(-0.35, 0.5), rnd.uniform(0.09, 0.15)
        ax, az = math.cos(a), math.sin(a)
        up = 0.35 if k < 150 else tilt
        tip = (p[0] + ax * size * 1.6, p[1] - up * size, p[2] + az * size * 1.6)
        l = (p[0] + ax * size * 0.7 - az * size * 0.6, p[1] + 0.02, p[2] + az * size * 0.7 + ax * size * 0.6)
        r = (p[0] + ax * size * 0.7 + az * size * 0.6, p[1] + 0.02, p[2] + az * size * 0.7 - ax * size * 0.6)
        for q in (1, -1):
            on(LEAVES[k % 3]).face([p, l, tip, r], (ax * 0.3 * q, q, az * 0.3 * q))
        if k % 9 == 0:
            on(d((0xe0507a, 0xf2a0b8)[k // 9 % 2])).ellipsoid((p[0], p[1] + 0.05, p[2] + 0.05), (0.055, 0.045, 0.055), 6, 4)
    for side in (-1, 1):
        on(WOODS[3]).tube([(side * 1.42 + 0.05 * math.sin(q * 1.9), q * 0.45, -1.14 + 0.03 * math.cos(q * 2.3)) for q in range(7)], 0.022, seg=5)
    return t.skins


def circle():
    """Mittelkreis des Bolzplatzes (Kreidelinie)."""
    t = Teile()
    ring(t.on(d(0xe8e8e0, 0.78)), 2.0, 2.1, 0.012, 48)
    ring(t.on(d(0xe8e8e0, 0.78)), 0, 0.12, 0.012, 12)
    return t.skins


MODELS = {
    'Spielturm': tower, 'Schaukel': swing, 'Wippe': seesaw, 'Sandkasten': sandbox, 'Tor': goal, 'Basketballkorb': basket, 'Brunnen': lambda: fountain(False), 'Brunnen-gross': lambda: fountain(True),
    'Teich': pond, 'Seerose': lily, 'Schilf': reeds, 'Ente': duck, 'Steg': jetty, 'Spielsand': play_ground, 'Brunnenplatz': plaza, 'Beet': flower_bed, 'Rundbeet': big_bed, 'Pergola': pergola,
    'Mittelkreis': circle,
}


def main():
    sc = scene()
    models = {}
    for name, build in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 3000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('PARK_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'park.bin'))
    print('PARK', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
