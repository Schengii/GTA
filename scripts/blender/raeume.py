"""Modelliert die Ausstattung von Tower, Hangar, Autohaus, Makler, FBI, Kaserne und Hotel und schreibt sie mit den Geräten
aus `nutzraum.py` (Fitnessstudio, Kindergarten) und `friseur.py` nach src/world/rooms.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/raeume.py
Wie `laden.py`: Meter, Fuß bei y = 0, Vorderseite +z; Wandteile haben die Rückseite bei z = 0.
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from baustelle import beam  # noqa: E402
from karosserie import Teile  # noqa: E402
from laden import front, tyre  # noqa: E402
from moebel import lathe  # noqa: E402
from friseur import FRISEUR  # noqa: E402
from nutzraum import NUTZRAUM  # noqa: E402

BLACK, DARK, STEEL, CHROME, WHITE = 0x17181a, 0x2a2d31, 0x8d949b, 0xc9ced3, 0xf0efe8
RED, YELLOW, BLUE, GREEN, ORANGE = 0xc8281c, 0xe6b21a, 0x2a6fd8, 0x2e9e5b, 0xf08a1c
GOLD, WOOD = 0xc9a227, 0x7a5a3a
T, T2 = 'stoff', 'stoff2'
ALU, PRIMER = 0xb8bec4, 0x8fa05a


# --- Tower ---------------------------------------------------------------------------------------------------------------------

def console():
    """Lotsenpult 1,8 x 1,9 x 0,85 m: geneigtes Radarbild mit Ringen und Zielen, Nebenschirme, Tastenfelder, Mikrofon, Telefon."""
    t = Teile()
    on = t.on
    on(BLACK).rbox((1.74, 0.1, 0.62), (0, 0.05, -0.08), 0)
    on(T).rbox((1.8, 0.66, 0.68), (0, 0.42, -0.08), 0.02)
    for k in range(3):
        on(T2).rbox((0.56, 0.54, 0.014), (-0.59 + k * 0.59, 0.43, 0.262), 0.008)
        for j in range(4):
            on(BLACK).rbox((0.3, 0.012, 0.004), (-0.59 + k * 0.59, 0.24 + j * 0.03, 0.27), 0)
    on(0x3a3f46).rbox((1.84, 0.05, 0.86), (0, 0.78, 0.0), 0.016)
    for s in (-1, 1):
        rows = [[(s * 0.9, y, z) for z in zz] for y, zz in ((0.8, (-0.4, 0.05)), (1.35, (-0.42, -0.08)), (1.72, (-0.42, -0.22)))]
        on(T).grid(rows, (s, 0, 0))
        on(T).grid([[(s * 0.87, y, z) for _, y, z in r] for r in rows], (-s, 0, 0))
        on(T).grid([[(s * 0.9, r[1][1], r[1][2]) for r in rows], [(s * 0.87, r[1][1], r[1][2]) for r in rows]], (0, 0.3, 1))
    on(T).rbox((1.8, 0.06, 0.24), (0, 1.74, -0.31), 0.015)
    on(T).rbox((1.8, 0.95, 0.03), (0, 1.27, -0.41), 0)
    a = 0.3

    def P(u, v, o=0.0):
        """Schirmebene: um a nach hinten geneigt."""
        return (u, 1.27 + v * math.cos(a) - o * math.sin(a) * -1, -0.18 - v * math.sin(a) + o * math.cos(a))
    N = (0, 0.3, 1)

    def panel(mat, u0, v0, u1, v1, o):
        on(mat).face([P(u0, v0, o), P(u1, v0, o), P(u1, v1, o), P(u0, v1, o)], N)
    panel(DARK, -0.87, -0.42, 0.87, 0.42, 0)
    panel(BLACK, -0.4, -0.38, 0.4, 0.38, 0.012)
    panel(0x0c2a18, -0.37, -0.35, 0.37, 0.35, 0.016)
    G = 0x46e07a
    for r in (0.1, 0.21, 0.32):
        n = 28
        for k in range(n):
            q = []
            for rr, kk in ((r, k), (r + 0.005, k), (r + 0.005, k + 1), (r, k + 1)):
                q.append(P(rr * math.cos(kk / n * TAU), rr * math.sin(kk / n * TAU), 0.02))
            on(G).face(q, N)
    w = [P(0, 0, 0.019)] + [P(0.32 * math.cos(k * 0.09 + 0.6), 0.32 * math.sin(k * 0.09 + 0.6), 0.019) for k in range(7)]
    for k in range(1, 7):
        on(0x1f7a44).face([w[0], w[k], w[k + 1]], N)
    for x, y in ((0.13, 0.1), (-0.2, 0.17), (-0.09, -0.2), (0.24, -0.09), (0.05, 0.27)):
        panel(0xeaffea, x - 0.008, y - 0.008, x + 0.008, y + 0.008, 0.022)
        panel(G, x + 0.015, y + 0.005, x + 0.06, y + 0.012, 0.022)
        panel(G, x + 0.015, y - 0.01, x + 0.045, y - 0.003, 0.022)
    for s in (-1, 1):
        for v in (-0.2, 0.2):
            panel(BLACK, s * 0.63 - 0.19, v - 0.17, s * 0.63 + 0.19, v + 0.17, 0.012)
            panel('schirm', s * 0.63 - 0.17, v - 0.15, s * 0.63 + 0.17, v + 0.15, 0.016)
            for k in range(5):
                panel(WHITE if k else YELLOW, s * 0.63 - 0.15, v + 0.1 - k * 0.05, s * 0.63 - 0.15 + 0.16 + 0.03 * ((k * 3) % 4), v + 0.118 - k * 0.05, 0.02)
    for b, x in enumerate((-0.62, 0.0, 0.62)):  # Tastenfelder
        on(BLACK).rbox((0.46, 0.022, 0.2), (x, 0.813, 0.24), 0.006)
        for r in range(4):
            for c in range(9):
                col = (0x4a5058, 0x4a5058, G, YELLOW, RED)[(r * 9 + c * 5 + b) % 5] if (r + c + b) % 4 == 0 else 0x4a5058
                on(col).rbox((0.036, 0.012, 0.034), (x - 0.19 + c * 0.0475, 0.828, 0.17 + r * 0.045), 0)
    on(BLACK).tube([(-0.32, 0.81, 0.05), (-0.32, 0.95, 0.08), (-0.3, 1.02, 0.18)], 0.009, seg=5)
    on(BLACK).tube([(-0.3, 1.02, 0.17), (-0.29, 1.035, 0.23)], 0.02, seg=8)
    on(0x3a3e44).rbox((0.16, 0.05, 0.2), (0.34, 0.83, 0.06), 0.012)
    on(BLACK).tube([(0.3, 0.88, -0.02), (0.3, 0.88, 0.14)], 0.022, seg=7)
    return t.skins


def strips():
    """Flugstreifen-Brett 1,4 x 0,8 m, Mitte y = 0, Rückseite z = 0: drei Spalten mit farbigen Haltern."""
    t = Teile()
    on = t.on
    rnd = random.Random(3)
    on(0x4a4036).rbox((1.4, 0.8, 0.03), (0, 0, 0.015), 0.006)
    for x in (-0.69, -0.23, 0.23, 0.69):
        on(ALU).rbox((0.02, 0.8, 0.05), (x, 0, 0.025), 0.004)
    for c in range(3):
        x = -0.46 + c * 0.46
        on((BLUE, YELLOW, GREEN)[c]).rbox((0.42, 0.05, 0.02), (x, 0.36, 0.035), 0)
        for k in range(12):
            if rnd.random() < 0.8:
                y = 0.3 - k * 0.055
                on(rnd.choice((BLUE, YELLOW, RED, GREEN))).rbox((0.42, 0.046, 0.016), (x, y, 0.036), 0)
                on(WHITE).rbox((0.36, 0.034, 0.004), (x + 0.015, y, 0.046), 0)
                for j in range(3):
                    on(DARK).rbox((0.05 + 0.02 * (j % 2), 0.008, 0.002), (x - 0.11 + j * 0.11, y + 0.005, 0.049), 0)
    return t.skins


def plan_table():
    """Planungstisch 2,4 x 1,2 m, Oberkante 0,89 (Karte legt das Spiel auf): Holzplatte, Stahlrahmen, Planfächer mit Rollen, Lineal, Lampe."""
    t = Teile()
    on = t.on
    on(T).rbox((2.4, 0.05, 1.2), (0, 0.865, 0), 0.014)
    on(DARK).rbox((2.2, 0.06, 1.0), (0, 0.81, 0), 0.006)
    for x in (-1.08, 1.08):
        for z in (-0.5, 0.5):
            on(DARK).rbox((0.07, 0.8, 0.07), (x, 0.4, z), 0.008)
        on(DARK).rbox((0.05, 0.05, 1.0), (x, 0.18, 0), 0.006)
    on(0x5a6068).rbox((2.1, 0.025, 0.9), (0, 0.2, 0), 0.004)
    rnd = random.Random(8)
    for k in range(7):
        z = -0.3 + (k % 4) * 0.13
        y = 0.26 + (k // 4) * 0.09
        l = rnd.uniform(0.5, 0.85)
        on(WHITE if k % 3 else 0xd8c8a0).tube([(-l - 0.1, y, z), (l - 0.2, y, z)], 0.045, seg=10)
        on(DARK).tube([(l - 0.2, y, z), (l - 0.198, y, z)], 0.028, seg=8)
    on(CHROME).rbox((0.6, 0.008, 0.04), (0.7, 0.9, 0.5), 0)
    on(YELLOW).tube([(0.2, 0.9, 0.52), (0.37, 0.9, 0.5)], 0.006, seg=5)
    on(DARK).tube([(-1.1, 0.89, -0.52), (-1.1, 1.25, -0.52), (-0.8, 1.42, -0.4)], 0.013, seg=6)
    on(DARK).tube([(-0.82, 1.43, -0.41), (-0.72, 1.36, -0.37)], lambda u: 0.03 + 0.055 * u, seg=12)
    on('licht').tube([(-0.722, 1.362, -0.371), (-0.72, 1.36, -0.37)], 0.075, seg=12)
    return t.skins


def binoculars():
    """Großes Fernglas auf Stativ, 1,55 m, Blick nach +z."""
    t = Teile()
    on = t.on
    for k in range(3):
        a = k / 3 * TAU + 0.5
        on(DARK).tube([(0.03 * math.cos(a), 1.2, 0.03 * math.sin(a)), (0.32 * math.cos(a), 0.02, 0.32 * math.sin(a))], 0.016, seg=6)
        on(BLACK).ellipsoid((0.32 * math.cos(a), 0.02, 0.32 * math.sin(a)), (0.025, 0.02, 0.025), 7, 4)
    on(DARK).tube([(0, 0.9, 0), (0, 1.36, 0)], 0.022, seg=8)
    on(BLACK).rbox((0.1, 0.05, 0.12), (0, 1.38, 0), 0.01)
    for s in (-1, 1):
        x = s * 0.055
        on(0x3a4238).tube([(x, 1.46, -0.12), (x, 1.46, 0.0), (x * 1.25, 1.46, 0.05), (x * 1.25, 1.46, 0.22)], lambda u: 0.032 + 0.016 * u, seg=12)
        on(BLACK).tube([(x, 1.46, -0.17), (x, 1.46, -0.11)], 0.027, seg=10)
        on(BLACK).tube([(x * 1.25, 1.46, 0.2), (x * 1.25, 1.46, 0.24)], 0.054, seg=12)
        on(0x4a6a9a).tube([(x * 1.25, 1.46, 0.24), (x * 1.25, 1.46, 0.242)], 0.044, seg=12)
    on(BLACK).rbox((0.09, 0.05, 0.1), (0, 1.46, -0.02), 0.012)
    return t.skins


# --- Hangar ----------------------------------------------------------------------------------------------------------------------

def wing():
    """Tragfläche in Reparatur, 3,6 m längs z, auf zwei Böcken: Profil mit offenen Rippen am Ende, Holmen, Querruder, Tankdeckel, Positionslicht."""
    t = Teile()
    on = t.on

    def prof(c, th):
        up = [(0, 0), (0.03, 0.42), (0.12, 0.8), (0.3, 1.0), (0.55, 0.78), (0.8, 0.36), (1, 0.02)]
        return [((u - 0.4) * c, v * th * 0.62) for u, v in up] + [((u - 0.4) * c, -v * th * 0.38) for u, v in reversed(up[1:-1])]
    y0 = 0.98

    def sec(z):
        u = (z + 1.8) / 3.6
        c, th = 1.35 - 0.35 * u, 0.24 - 0.09 * u
        return [(x + 0.06 * u, y0 + y, z) for x, y in prof(c, th)]
    zs = [-0.7, 0.2, 1.1, 1.7]
    rows = [sec(z) + sec(z)[:1] for z in zs]
    c = lambda p: (p[0] * 0.15, p[1] - y0, 0)  # noqa: E731
    on(T).grid(rows, c)
    tip = [(p[0] * 0.8, y0 + (p[1] - y0) * 0.45, 1.8) for p in sec(1.7)]
    on(T).grid([rows[-1], tip + tip[:1]], lambda p: (p[0] * 0.15, p[1] - y0, 0.4))
    on(T).face(tip, (0, 0, 1))
    for k in range(4):  # Rippen am offenen Ende
        s = sec(-1.75 + k * 0.33)
        for d in (-1, 1):
            on(PRIMER).face([(p[0], p[1], p[2] + d * 0.012) for p in s], (0, 0, d))
        on(PRIMER).grid([[(p[0], p[1], p[2] - 0.012) for p in s + s[:1]], [(p[0], p[1], p[2] + 0.012) for p in s + s[:1]]], c)
        for x in (-0.18, 0.12):
            for d in (-1, 1):
                on(0x3a4030).tube([(x, y0 + 0.03, s[0][2] + d * 0.013), (x, y0 + 0.03, s[0][2] + d * 0.014)], 0.045, seg=10)
    for x in (-0.3, 0.32):
        on(ALU).rbox((0.03, 0.14, 1.2), (x, y0 + 0.02, -1.25), 0.004)
    for k in range(5):
        on(ALU).tube([(-0.45 + k * 0.2, y0 + 0.1 - abs(k - 1.5) * 0.02, -1.85), (-0.45 + k * 0.2, y0 + 0.1 - abs(k - 1.5) * 0.02, -0.7)], 0.009, seg=4)
    on(T2).rbox((0.005, 0.03, 1.1), (0.4, y0 + 0.02, 0.9), 0)
    on(CHROME).tube([(-0.1, y0 + 0.132, 0.1), (-0.1, y0 + 0.14, 0.1)], 0.05, seg=10)
    on(RED).ellipsoid((-0.22, y0 + 0.01, 1.76), (0.05, 0.03, 0.05), 8, 5)
    for z in (-0.9, 1.0):  # Böcke
        on(0xe0a21f).rbox((1.1, 0.07, 0.1), (0, 0.8, z), 0.01)
        on(BLACK).rbox((1.0, 0.05, 0.12), (0, 0.855, z), 0.015)
        for s in (-1, 1):
            for d in (-1, 1):
                beam(on(0xe0a21f), (s * 0.45, 0.78, z), (s * 0.52, 0.0, z + d * 0.26), 0.05, 0.05)
            beam(on(0xe0a21f), (s * 0.49, 0.3, z - 0.16), (s * 0.49, 0.3, z + 0.16), 0.035, 0.035)
    return t.skins


def engine():
    """Triebwerk auf Montagewagen, 1,6 m längs x: Verdichterstufen, Brennkammer, Leitungen, Abgasrohr, Schaufelrad vorn (+x)."""
    t = Teile()
    on = t.on

    def body(mat, prof, seg=20):
        rows = [[(x, 0.95 + r * math.cos(k / seg * TAU), r * math.sin(k / seg * TAU)) for k in range(seg + 1)] for x, r in prof]
        for i in range(1, len(rows)):
            dr, dx = prof[i][1] - prof[i - 1][1], prof[i][0] - prof[i - 1][0]
            on(mat).grid(rows[i - 1:i + 1], lambda p, dr=dr, dx=dx: (-dr * (1 if dx >= 0 else -1), (p[1] - 0.95) * max(abs(dx) * 3, 0.01) + 1e-6, p[2] * max(abs(dx) * 3, 0.01)))
    body(CHROME, [(0.8, 0.4), (0.78, 0.42), (0.5, 0.42)])
    body(0x3a3e44, [(0.8, 0.4), (0.74, 0.37)])
    body(0x6a7076, [(0.5, 0.42), (0.45, 0.34), (0.1, 0.27), (0.05, 0.3), (-0.3, 0.3), (-0.35, 0.24)])
    body(0x8a6a4a, [(-0.35, 0.24), (-0.6, 0.27), (-0.8, 0.22)])
    body(0x2a2420, [(-0.8, 0.22), (-0.72, 0.19)])
    on(0x2a2420).tube([(-0.72, 0.95, 0), (-0.71, 0.95, 0)], 0.19, seg=20)
    on(0x26282b).tube([(0.72, 0.95, 0), (0.725, 0.95, 0)], 0.37, seg=20)
    for k in range(18):
        a = k / 18 * TAU
        c, s = math.cos(a), math.sin(a)
        q = [(0.735, 0.95 + 0.09 * c, 0.09 * s), (0.775, 0.95 + 0.09 * math.cos(a + 0.2), 0.09 * math.sin(a + 0.2)), (0.775, 0.95 + 0.36 * math.cos(a + 0.16), 0.36 * math.sin(a + 0.16)), (0.735, 0.95 + 0.36 * c, 0.36 * s)]
        on(ALU).face(q, (1, 0, 0))
    on(0x3a3e44).tube([(0.72, 0.95, 0), (0.78, 0.95, 0), (0.88, 0.95, 0)], lambda u: 0.1 * (1 - u) + 0.01, seg=12)
    for x in (0.3, 0.0, -0.15, -0.3):
        r = 0.34 if x > 0.2 else 0.32
        on(ALU).tube([(x - 0.012, 0.95, 0), (x + 0.012, 0.95, 0)], r, seg=20)
    for k in range(7):
        a = k / 7 * TAU
        c, s = math.cos(a), math.sin(a)
        on((0xb8703a, CHROME, 0x2f6fd0)[k % 3]).tube([(0.4, 0.95 + 0.36 * c, 0.36 * s), (0.15, 0.95 + 0.35 * math.cos(a + 0.2), 0.35 * math.sin(a + 0.2)), (-0.25, 0.95 + 0.34 * math.cos(a + 0.1), 0.34 * math.sin(a + 0.1)), (-0.36, 0.95 + 0.27 * c, 0.27 * s)], 0.012, seg=5)
    on(DARK).rbox((0.3, 0.16, 0.26), (0.15, 0.62, 0), 0.02)
    on(0xc9a227).rbox((0.14, 0.12, 0.1), (-0.05, 0.6, 0.12), 0.012)
    for z in (-0.34, 0.34):
        on(YELLOW).rbox((1.4, 0.07, 0.07), (0, 0.2, z), 0.008)
        for x in (-0.6, 0.6):
            on(BLACK).tube([(x, 0.08, z - 0.025), (x, 0.08, z + 0.025)], 0.08, seg=12)
        for x in (-0.25, 0.4):
            beam(on(YELLOW), (x, 0.2, z), (x, 0.78, z * 0.72), 0.06, 0.05)
    for x in (-0.6, 0.6):
        on(YELLOW).rbox((0.07, 0.07, 0.7), (x, 0.2, 0), 0.008)
    return t.skins


def propeller():
    """Dreiblatt-Propeller als Wandstück, Mitte y = 0, Rückseite z = 0, Halbmesser 0,95 m: verdrehte Blätter mit gelben Spitzen, Haube."""
    t = Teile()
    on = t.on
    on(WOOD).tube([(0, 0, 0), (0, 0, 0.04)], 0.24, seg=20)
    on(CHROME).tube([(0, 0, 0.04), (0, 0, 0.16)], 0.12, seg=16)
    lathe_pts = [(0.13, 0.13), (0.125, 0.19), (0.09, 0.27), (0.03, 0.33), (0.0, 0.335)]
    rows = [[(r * math.cos(k / 16 * TAU), r * math.sin(k / 16 * TAU), z) for k in range(17)] for r, z in lathe_pts]
    on(CHROME).grid(rows, lambda p: (p[0], p[1], 0.06))
    for b in range(3):
        a = b / 3 * TAU + math.pi / 2
        c, s = math.cos(a), math.sin(a)
        for r0, r1, mat in ((0.1, 0.84, 0x26282b), (0.84, 0.95, YELLOW)):
            for side in (-1, 1):
                rows = []
                for i in range(6 if mat != YELLOW else 3):
                    r = r0 + (r1 - r0) * i / (5 if mat != YELLOW else 2)
                    w = 0.035 + 0.055 * math.sin(min(1, (r - 0.08) / 0.55) * math.pi * 0.62)
                    if r > 0.88:
                        w *= 1 - ((r - 0.88) / 0.07) ** 2 * 0.75
                    tw = 0.9 - 0.75 * r
                    row = []
                    for v in (-1, -0.4, 0.3, 1):
                        o = v * w
                        th = 0.016 * (1 - v * v) + 0.001
                        row.append((c * r - s * o * math.cos(tw), s * r + c * o * math.cos(tw), 0.1 + o * math.sin(tw) + side * th))
                    rows.append(row)
                on(mat).grid(rows, (0, 0, side))
    return t.skins


def wheels():
    """Flugzeugräder: Stapel aus drei Reifen, daneben ein angelehntes Rad mit Bremsscheibe; 1,5 m längs x."""
    t = Teile()
    on = t.on
    for k in range(3):
        tyre(on, (-0.4 + 0.02 * (k % 2), 0.13 + k * 0.23, 0.01 * k), 'y', 0.32, 0.22, rim=k == 2, seg=18)
    tyre(on, (0.42, 0.31, 0.05), 'z', 0.31, 0.2, seg=18)
    on(BLACK).rbox((0.16, 0.07, 0.16), (0.12, 0.035, 0.05), 0.01)
    on(BLACK).rbox((0.16, 0.07, 0.16), (0.72, 0.035, 0.05), 0.01)
    return t.skins


def crate_shelf():
    """Lagerregal 3,0 x 2,4 x 0,45 m, Rückseite -z: drei Böden mit Metallkisten, Kunststoffboxen, Kanistern und Rollen."""
    t = Teile()
    on = t.on
    rnd = random.Random(31)
    for x in (-1.47, 0, 1.47):
        for z in (-0.19, 0.19):
            on(0x4a5058).rbox((0.05, 2.4, 0.04), (x, 1.2, z), 0.004)
        beam(on(0x4a5058), (x, 0.3, -0.18), (x, 2.2, 0.18), 0.02, 0.012)
    for r in range(4):
        y = 0.12 + r * 0.72
        on(0x7a8087).rbox((2.96, 0.04, 0.43), (0, y, 0), 0.004)
        if r == 3:
            break
        x = -1.42
        while x < 1.3:
            kind, yy = rnd.randint(0, 3), y + 0.02
            if kind == 0:
                w, h = rnd.uniform(0.42, 0.55), rnd.uniform(0.26, 0.4)
                c = rnd.choice((T, T2, T))
                on(c).rbox((w, h, 0.34), (x + w / 2, yy + h / 2, 0), 0.012)
                on(DARK).rbox((w + 0.004, 0.014, 0.344), (x + w / 2, yy + h * 0.76, 0), 0)
                for s in (-1, 1):
                    on(CHROME).rbox((0.04, 0.06, 0.016), (x + w / 2 + s * w * 0.3, yy + h * 0.75, 0.176), 0.004)
                on(WHITE).rbox((0.14, 0.06, 0.004), (x + w / 2, yy + h * 0.4, 0.172), 0)
            elif kind == 1:
                w = 0.3
                for j in range(rnd.randint(1, 2)):
                    on(rnd.choice((0x3a5a8a, 0x8a3a2a, 0x6a7078))).rbox((w, 0.2, 0.34), (x + w / 2, yy + 0.1 + j * 0.21, 0), 0.016)
                    on(BLACK).rbox((0.12, 0.035, 0.006), (x + w / 2, yy + 0.15 + j * 0.21, 0.171), 0.004)
            elif kind == 2:
                w = 0.24
                on(T2).rbox((0.2, 0.36, 0.3), (x + 0.12, yy + 0.18, 0), 0.03)
                beam(on(T), (x + 0.05, yy + 0.08, 0.152), (x + 0.19, yy + 0.3, 0.152), 0.025, 0.008)
                beam(on(T), (x + 0.19, yy + 0.08, 0.152), (x + 0.05, yy + 0.3, 0.152), 0.025, 0.008)
                on(BLACK).tube([(x + 0.12, yy + 0.38, -0.08), (x + 0.12, yy + 0.41, 0), (x + 0.12, yy + 0.38, 0.08)], 0.012, seg=5)
            else:
                w = 0.36
                on(0x9a8a60).tube([(x + 0.18, yy + 0.16, -0.14), (x + 0.18, yy + 0.16, 0.14)], 0.16, seg=14)
                on(0x4a4030).tube([(x + 0.18, yy + 0.16, 0.14), (x + 0.18, yy + 0.16, 0.143)], 0.06, seg=10)
            x += w + rnd.uniform(0.03, 0.1)
    return t.skins


# --- Autohaus, Makler ---------------------------------------------------------------------------------------------------------------

def price_stand():
    """Preisständer 1,1 m: Fußplatte, Stange, geneigte Tafel mit Preisfeld und Datenzeilen."""
    t = Teile()
    on = t.on
    lathe(on(DARK), [(0.19, 0), (0.18, 0.02), (0.04, 0.035)], seg=16)
    on(CHROME).tube([(0, 0.03, 0), (0, 0.86, 0)], 0.018, seg=8)
    a = 0.55

    def P(u, v, o=0.0):
        return (u, 0.98 + v * math.cos(a) + o * math.sin(a), 0.02 - v * math.sin(a) + o * math.cos(a))
    on(T).rbox((0.6, 0.44, 0.02), (0, 0.98, 0.02), 0.008, -a)
    for m, u0, v0, u1, v1, o in ((WHITE, -0.27, -0.19, 0.27, 0.11, 0.012), (T2, -0.24, 0.0, 0.05, 0.07, 0.014), (RED, 0.09, 0.0, 0.24, 0.07, 0.014), (WHITE, -0.2, 0.145, 0.2, 0.185, 0.012),
                                 (DARK, -0.24, -0.06, 0.2, -0.045, 0.014), (DARK, -0.24, -0.1, 0.14, -0.085, 0.014), (DARK, -0.24, -0.14, 0.18, -0.125, 0.014)):
        on(m).face([P(u0, v0, o), P(u1, v0, o), P(u1, v1, o), P(u0, v1, o)], (0, 1, 1))
    return t.skins


def brochures():
    """Prospektständer 0,5 x 1,5 m: vier schräge Fächer mit je zwei Stapeln, Kopftafel."""
    t = Teile()
    on = t.on
    on(CHROME).rbox((0.5, 0.03, 0.36), (0, 0.015, 0.02), 0.008)
    for x in (-0.23, 0.23):
        on(CHROME).tube([(x, 0.02, -0.1), (x, 1.45, -0.12)], 0.014, seg=7)
    on(T).rbox((0.5, 0.14, 0.02), (0, 1.43, -0.11), 0.006)
    cols = (0xc9302c, 0x2f80c8, 0x2e9e5b, 0xe8b820, 0x3a3f47, 0xd86a2a, 0x7a3ab8, 0xe8e4da)
    for r in range(4):
        y = 0.24 + r * 0.29
        on(0xdfe6ea).rbox((0.46, 0.012, 0.12), (0, y, -0.03), 0)
        on(0xdfe6ea).rbox((0.46, 0.09, 0.006), (0, y + 0.045, 0.03), 0)
        for k in range(2):
            x = -0.11 + k * 0.22
            for j in range(4):
                o = j * 0.012
                q = [(x - 0.095, y + 0.01, 0.02 - o), (x + 0.095, y + 0.01, 0.02 - o), (x + 0.095, y + 0.25, -0.05 - o), (x - 0.095, y + 0.25, -0.05 - o)]
                on(cols[r * 2 + k] if j == 0 else WHITE).face(q, (0, 0.3, 1))
                if j == 0:
                    f = lambda u, v: (x + u, y + 0.01 + v, 0.024 - v * 0.07 / 0.24)  # noqa: B023,E731
                    on(WHITE).face([f(-0.08, 0.2), f(0.08, 0.2), f(0.08, 0.225), f(-0.08, 0.225)], (0, 0.3, 1))
                    on(0xcfe0ea).face([f(-0.08, 0.1), f(0.08, 0.1), f(0.08, 0.18), f(-0.08, 0.18)], (0, 0.3, 1))
    return t.skins


def rims():
    """Felgenwand 1,7 x 1,7 m, Mitte y = 0, Rückseite z = 0: vier Leichtmetallfelgen mit verschiedenen Speichen auf dunkler Tafel."""
    t = Teile()
    on = t.on
    on(0x1c1f23).rbox((1.7, 1.7, 0.04), (0, 0, 0.02), 0.012)
    on(T).rbox((1.7, 0.03, 0.05), (0, -0.84, 0.025), 0.006)
    on('licht').rbox((1.4, 0.02, 0.03), (0, 0.83, 0.06), 0)
    for n, (x, y, c) in enumerate(((-0.42, 0.42, CHROME), (0.42, 0.42, 0x3a3e44), (-0.42, -0.42, 0xb8a06a), (0.42, -0.42, CHROME))):
        seg = 26
        ring = lambda r, z: [(x + r * math.cos(k / seg * TAU), y + r * math.sin(k / seg * TAU), z) for k in range(seg + 1)]  # noqa: B023,E731
        out = lambda p, x=x, y=y: (p[0] - x, p[1] - y, 0.2)  # noqa: E731
        inn = lambda p, x=x, y=y: (x - p[0], y - p[1], 0.3)  # noqa: E731
        on(c).grid([ring(0.31, 0.05), ring(0.31, 0.23), ring(0.325, 0.25)], out)
        on(c).grid([ring(0.325, 0.25), ring(0.3, 0.255)], (0, 0, 1))
        on(0x55595e).grid([ring(0.3, 0.255), ring(0.285, 0.12)], inn)
        on(0x26282b).face(ring(0.285, 0.12)[:-1], (0, 0, 1))
        spokes = (5, 10, 6, 7)[n]
        for k in range(spokes):
            a = k / spokes * TAU + 0.3
            for d in ((-0.12, 0.12) if n in (0, 2) else (0,)):
                beam(on(c), (x + 0.05 * math.cos(a), y + 0.05 * math.sin(a), 0.2), (x + 0.295 * math.cos(a + d), y + 0.295 * math.sin(a + d), 0.235), 0.034 if n != 1 else 0.024, 0.03)
        on(c).tube([(x, y, 0.12), (x, y, 0.225)], 0.065, seg=14)
        on(BLACK).tube([(x, y, 0.225), (x, y, 0.235)], 0.035, seg=12)
        for k in range(5):
            a = k / 5 * TAU
            on(BLACK).tube([(x + 0.05 * math.cos(a), y + 0.05 * math.sin(a), 0.225), (x + 0.05 * math.cos(a), y + 0.05 * math.sin(a), 0.229)], 0.008, seg=6)
    return t.skins


def podium():
    """Ausstellungspodest 1 x 1 m (das Spiel streckt es), Oberkante 0,19: abgerundeter Rand, Leuchtlinie, geriffelte Fläche."""
    t = Teile()
    on = t.on
    on(0x15171a).rbox((0.98, 0.06, 0.96), (0, 0.03, 0), 0)
    on(T).rbox((1.0, 0.035, 1.0), (0, 0.085, 0), 0)
    on(0x2c3036).rbox((0.985, 0.085, 0.97), (0, 0.145, 0), 0)
    for k in range(24):
        on(0x353a41).rbox((0.012, 0.004, 0.94), (-0.46 + k * 0.04, 0.188, 0), 0)
    return t.skins


def city_model():
    """Verkaufsmodell eines Viertels auf Tisch 3,8 x 1,8 m, Platte auf 0,95: Loft, Hochhaus, Villa mit Pool, Straße, Bäume, Autos."""
    t = Teile()
    on = t.on
    rnd = random.Random(12)
    y0 = 0.95
    on(0x6a5a3a).rbox((3.8, 0.1, 1.8), (0, 0.9, 0), 0.02)
    on(0x54462c).rbox((3.5, 0.16, 1.5), (0, 0.78, 0), 0.01)
    for x in (-1.65, 1.65):
        for z in (-0.65, 0.65):
            on(0x54462c).rbox((0.12, 0.72, 0.12), (x, 0.36, z), 0.015)
    on(0x7fae6a).rbox((3.6, 0.012, 1.6), (0, y0 + 0.006, 0), 0)
    y = y0 + 0.012
    for size, c in (((3.6, 0.006, 0.26), (0, 0, 0.52)), ((0.24, 0.006, 1.6), (-0.52, 0, 0)), ((0.24, 0.006, 1.6), (0.62, 0, 0))):
        on(0x4a4d52).rbox(size, (c[0], y + 0.003, c[2]), 0)
    for k in range(18):
        on(WHITE).rbox((0.1, 0.002, 0.012), (-1.7 + k * 0.2, y + 0.007, 0.52), 0)

    def windows(x, z, w, h, d, yb, nx, ny, c=0x3f5a70):
        for s in (-1, 1):
            for i in range(nx):
                for j in range(ny):
                    on(c).rbox((w / nx * 0.6, h / ny * 0.55, 0.004), (x + (i + 0.5) * w / nx - w / 2, yb + (j + 0.5) * h / ny, z + s * d / 2), 0)
            m = max(2, round(nx * d / w))
            for i in range(m):
                for j in range(ny):
                    on(c).rbox((0.004, h / ny * 0.55, d / m * 0.6), (x + s * w / 2, yb + (j + 0.5) * h / ny, z + (i + 0.5) * d / m - d / 2), 0)
    # Loft: Backstein mit Sägezahndach
    on(0xb5653a).rbox((0.8, 0.34, 0.5), (-1.22, y + 0.17, -0.1), 0)
    windows(-1.22, -0.1, 0.8, 0.32, 0.5, y + 0.01, 6, 2, 0x5a7a90)
    for k in range(4):
        x = -1.62 + k * 0.2
        for z, s in ((-0.35, -1), (0.15, 1)):
            on(0xb5653a).face([(x, y + 0.34, z), (x + 0.2, y + 0.34, z), (x, y + 0.44, z)], (0, 0, s))
        on(0x4a4d52).face([(x, y + 0.44, -0.35), (x, y + 0.44, 0.15), (x + 0.2, y + 0.34, 0.15), (x + 0.2, y + 0.34, -0.35)], (1, 2, 0))
        on(0x9ac8e0).face([(x, y + 0.44, -0.35), (x, y + 0.44, 0.15), (x, y + 0.34, 0.15), (x, y + 0.34, -0.35)], (-1, 0, 0))
    on(0x8a4a2a).tube([(-1.5, y + 0.3, -0.25), (-1.5, y + 0.62, -0.25)], 0.03, seg=8)
    # Hochhaus mit Sockel und Dachterrasse
    on(0xd8dce0).rbox((0.7, 0.12, 0.6), (0.05, y + 0.06, -0.2), 0)
    on(0x7d8da3).rbox((0.4, 0.86, 0.38), (0.05, y + 0.55, -0.2), 0)
    windows(0.05, -0.2, 0.4, 0.84, 0.38, y + 0.13, 6, 13, 0xa8cfe4)
    on(0xe8ecef).rbox((0.44, 0.02, 0.42), (0.05, y + 0.99, -0.2), 0)
    on(0x5a6068).rbox((0.16, 0.08, 0.14), (0.0, y + 1.04, -0.24), 0)
    for k in range(3):
        on(0x4f8f4a).ellipsoid((0.17, y + 1.02, -0.32 + k * 0.1), (0.025, 0.03, 0.025), 6, 4)
    # Villa mit Walmdach und Pool
    on(0xf2eadc).rbox((0.56, 0.2, 0.36), (1.25, y + 0.1, -0.25), 0)
    on(0xf2eadc).rbox((0.24, 0.16, 0.3), (1.58, y + 0.08, -0.1), 0)
    windows(1.25, -0.25, 0.56, 0.18, 0.36, y + 0.01, 5, 2)
    for x, z, w, d, yb, h in ((1.25, -0.25, 0.64, 0.44, 0.2, 0.13), (1.58, -0.1, 0.3, 0.36, 0.16, 0.09)):
        r = min(w, d) / 2
        a = [(x - w / 2, y + yb, z - d / 2), (x + w / 2, y + yb, z - d / 2), (x + w / 2, y + yb, z + d / 2), (x - w / 2, y + yb, z + d / 2)]
        p, q = ((x - w / 2 + r, y + yb + h, z), (x + w / 2 - r, y + yb + h, z)) if w > d else ((x, y + yb + h, z - d / 2 + r), (x, y + yb + h, z + d / 2 - r))
        if w > d:
            fs = (([a[0], a[1], q, p], (0, 1, -1)), ([a[3], a[2], q, p], (0, 1, 1)), ([a[0], a[3], p], (-1, 1, 0)), ([a[1], a[2], q], (1, 1, 0)))
        else:
            fs = (([a[0], a[3], q, p], (-1, 1, 0)), ([a[1], a[2], q, p], (1, 1, 0)), ([a[0], a[1], p], (0, 1, -1)), ([a[3], a[2], q], (0, 1, 1)))
        for f, o in fs:
            on(0xa8432e).face(f, o)
    on(WHITE).rbox((0.4, 0.01, 0.22), (1.2, y + 0.005, 0.16), 0)
    on(0x3ab0e0).rbox((0.34, 0.004, 0.16), (1.2, y + 0.012, 0.16), 0)
    trees = [(-1.72, -0.6), (-1.4, -0.62), (-1.0, -0.6), (-0.72, -0.4), (-0.72, 0.2), (-0.34, -0.66), (0.42, -0.62), (0.44, 0.28), (-0.34, 0.28), (0.85, -0.6), (1.1, -0.66), (1.5, -0.62), (1.74, -0.4), (1.7, 0.22), (0.86, 0.1), (-1.6, 0.28), (-1.1, 0.28), (-1.5, 0.73), (-0.9, 0.73), (0.1, 0.73), (1.0, 0.73), (1.5, 0.73)]
    for x, z in trees:
        s = rnd.uniform(0.8, 1.25)
        on(0x6a4a2a).tube([(x, y, z), (x, y + 0.06 * s, z)], 0.007, seg=4)
        on(rnd.choice((0x3f8f4a, 0x4fa054, 0x2f7a3e))).ellipsoid((x, y + 0.1 * s, z), (0.05 * s, 0.06 * s, 0.05 * s), 7, 5)
    for x, z, r, c in ((-1.2, 0.46, 0, RED), (-0.1, 0.58, 0, BLUE), (0.9, 0.46, 0, WHITE), (-0.57, -0.3, 1, YELLOW), (0.67, 0.05, 1, 0x2a2c30)):
        a, b = (0.09, 0.042) if not r else (0.042, 0.09)
        on(c).rbox((a, 0.018, b), (x, y + 0.018, z), 0.004)
        on(0x2a3a48).rbox((a * 0.55 if not r else a * 0.85, 0.016, b * 0.85 if not r else b * 0.55), (x, y + 0.034, z), 0.004)
    on(GOLD).rbox((0.5, 0.05, 0.012), (0, 0.9, 0.905), 0.003)
    return t.skins


# --- FBI, Kaserne, Hotel ---------------------------------------------------------------------------------------------------------------

def turnstile():
    """Zugangsschleuse 1,1 m breit, 1,05 m hoch, Durchgang längs z: zwei Säulen mit Kartenleser und Glasflügeln."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        on(CHROME).rbox((0.16, 0.98, 1.1), (s * 0.47, 0.49, 0), 0.03)
        on(BLACK).rbox((0.17, 0.03, 1.12), (s * 0.47, 1.0, 0), 0.014)
        on(DARK).rbox((0.004, 0.7, 0.8), (s * 0.388, 0.5, 0), 0)
        for z in (-0.42, 0.42):
            on('schirm').rbox((0.1, 0.004, 0.12), (s * 0.47, 1.017, z), 0)
            on(0x3aff7a).rbox((0.08, 0.03, 0.006), (s * 0.47, 0.88, z * 1.315), 0)
        on(0x9fc4d4).rbox((0.36, 0.62, 0.014), (s * 0.2, 0.58, 0), 0.006)
        on(RED).rbox((0.3, 0.02, 0.016), (s * 0.2, 0.84, 0), 0)
    return t.skins


def footlocker():
    """Fußkiste 0,9 x 0,45 x 0,45 m (längs x) mit Beschlägen, davor Stiefelpaar, darauf Stahlhelm."""
    t = Teile()
    on = t.on
    on(T).rbox((0.9, 0.3, 0.44), (0, 0.17, 0), 0.012)
    on(T).rbox((0.92, 0.1, 0.46), (0, 0.38, 0), 0.02)
    for x in (-0.43, 0.43):
        for y in (0.05, 0.4):
            on(0x8a7a4a).rbox((0.06, 0.06, 0.465), (x, y, 0), 0.008)
    for x in (-0.25, 0.25):
        on(CHROME).rbox((0.06, 0.1, 0.02), (x, 0.32, 0.23), 0.004)
    on(WHITE).rbox((0.2, 0.06, 0.004), (0, 0.2, 0.222), 0)
    for s in (-1, 1):
        on(BLACK).tube([(s * 0.46, 0.22, -0.06), (s * 0.49, 0.2, -0.04), (s * 0.49, 0.2, 0.04), (s * 0.46, 0.22, 0.06)], 0.01, seg=5)
        x = -0.12 + s * 0.065  # Stiefel
        rows = []
        for y, a, b, zz in ((0.02, 0.048, 0.135, 0.42), (0.08, 0.047, 0.13, 0.42), (0.12, 0.045, 0.085, 0.38), (0.3, 0.052, 0.062, 0.35)):
            rows.append([(x + a * math.cos(k / 10 * TAU), y, zz + b * math.sin(k / 10 * TAU)) for k in range(11)])
        on(0x1c1a18).grid(rows, lambda p, x=x: (p[0] - x, 0, p[2] - 0.38))
        on(0x1c1a18).rbox((0.1, 0.022, 0.28), (x, 0.011, 0.42), 0.006)
    lathe(on(0x4a5238), [(0.15, 0.43), (0.155, 0.45), (0.14, 0.49), (0.12, 0.55), (0.07, 0.595), (0.0, 0.605)], 0.18, 0.0, 16)
    on(0x3a4030).tube([(0.18 + 0.151 * math.cos(k / 16 * TAU), 0.445, 0.151 * math.sin(k / 16 * TAU)) for k in range(17)], 0.007, seg=4, caps=False)
    return t.skins


def column():
    """Säule 3,9 m: Plinthe, Wulst, kannelierter Schaft, Kapitell mit vergoldeten Ringen."""
    t = Teile()
    on = t.on
    M = 0xf2ead8
    on(M).rbox((0.6, 0.14, 0.6), (0, 0.07, 0), 0.012)
    lathe(on(GOLD), [(0.28, 0.14), (0.3, 0.17), (0.3, 0.2), (0.27, 0.23)], seg=22)
    lathe(on(M), [(0.27, 0.23), (0.24, 0.26), (0.24, 0.3), (0.22, 0.34)], seg=22)
    n = 48
    rows = []
    for y, r in ((0.34, 0.215), (1.3, 0.215), (3.35, 0.185)):
        rows.append([((r - 0.012 * (k % 2 == 0)) * math.cos(k / n * TAU), y, (r - 0.012 * (k % 2 == 0)) * math.sin(k / n * TAU)) for k in range(n + 1)])
    on(M).grid(rows, lambda p: (p[0], 0, p[2]))
    lathe(on(GOLD), [(0.19, 3.35), (0.215, 3.37), (0.215, 3.4), (0.19, 3.42)], seg=22)
    lathe(on(M), [(0.19, 3.42), (0.2, 3.5), (0.26, 3.62), (0.29, 3.66)], seg=22)
    for k in range(8):
        a = k / 8 * TAU
        c, s = math.cos(a), math.sin(a)
        on(GOLD).tube([(0.19 * c, 3.43, 0.19 * s), (0.225 * c, 3.54, 0.225 * s), (0.29 * c, 3.61, 0.29 * s), (0.3 * c, 3.57, 0.3 * s)], lambda u: 0.022 - 0.01 * u, seg=5)
    on(M).rbox((0.62, 0.12, 0.62), (0, 3.72, 0), 0.015)
    on(GOLD).rbox((0.66, 0.05, 0.66), (0, 3.8, 0), 0.01)
    on(M).rbox((0.62, 0.08, 0.62), (0, 3.86, 0), 0)
    return t.skins


def elevator():
    """Aufzug 1,7 x 2,75 m, Rückseite z = 0: Messingrahmen, zweiflügelige Tür mit Prägung, Stockwerksanzeige, Ruftaste."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        on(GOLD).rbox((0.12, 2.42, 0.09), (s * 0.76, 1.21, 0.045), 0.014)
        on(0xa8aeb4).rbox((0.69, 2.32, 0.03), (s * 0.35, 1.16, 0.03), 0.004)
        on(0xc4c9ce).rbox((0.52, 0.9, 0.012), (s * 0.35, 1.7, 0.048), 0.006)
        on(0xc4c9ce).rbox((0.52, 0.9, 0.012), (s * 0.35, 0.66, 0.048), 0.006)
        on(GOLD).rbox((0.4, 0.012, 0.006), (s * 0.35, 1.18, 0.046), 0)
        for k in range(5):
            beam(on(GOLD), (s * 0.13, 1.35, 0.056), (s * (0.13 + 0.42 * math.cos(0.15 + k * 0.32)), 1.35 + 0.72 * math.sin(0.15 + k * 0.32), 0.056), 0.012, 0.006)
    on(BLACK).rbox((0.008, 2.3, 0.032), (0, 1.16, 0.031), 0)
    on(GOLD).rbox((1.7, 0.34, 0.1), (0, 2.56, 0.05), 0.02)
    on(BLACK).rbox((0.5, 0.17, 0.012), (0, 2.56, 0.102), 0.006)
    t.text(0xffb020, front(0.11), '3', 0.0, 2.505, 0.13)
    on(0xffb020).face([(-0.17, 2.52, 0.11), (-0.09, 2.52, 0.11), (-0.13, 2.6, 0.11)], (0, 0, 1))
    on(GOLD).rbox((0.12, 0.24, 0.02), (0.98, 1.15, 0.01), 0.006)
    for y in (1.2, 1.1):
        on('licht').tube([(0.98, y, 0.02), (0.98, y, 0.028)], 0.025, seg=10)
    on(0x8a8f95).rbox((1.6, 0.02, 0.14), (0, 0.01, 0.08), 0)
    return t.skins


def pigeonholes():
    """Schlüsselfächer der Rezeption 3,0 x 0,95 m, Unterkante y = 0, Rückseite z = 0: vier Reihen zu zehn Fächern mit Schlüsseln, Briefen und Nummern."""
    t = Teile()
    on = t.on
    rnd = random.Random(41)
    W, L = 0x5a3a28, 0x7a5236
    on(W).rbox((3.0, 0.95, 0.02), (0, 0.475, 0.01), 0)
    for k in range(11):
        on(L).rbox((0.022, 0.95, 0.2), (-1.48 + k * 0.296, 0.475, 0.11), 0.003)
    for r in range(5):
        on(L).rbox((3.0, 0.022, 0.2), (0, 0.012 + r * 0.23, 0.11), 0.003)
    on(L).rbox((3.08, 0.05, 0.25), (0, 0.965, 0.12), 0.012)
    for r in range(4):
        for k in range(10):
            x, y = -1.332 + k * 0.296, 0.023 + r * 0.23
            on(GOLD).rbox((0.07, 0.03, 0.006), (x, y - 0.011, 0.213), 0)
            if rnd.random() < 0.7:
                on(GOLD).tube([(x - 0.06, y + 0.17, 0.02), (x - 0.06, y + 0.17, 0.05)], 0.006, seg=5)
                beam(on(CHROME), (x - 0.06, y + 0.17, 0.05), (x - 0.055, y + 0.09, 0.05), 0.014, 0.006)
                on(T).rbox((0.035, 0.075, 0.016), (x - 0.05, y + 0.06, 0.055), 0.006)
            if rnd.random() < 0.45:
                on(WHITE).face([(x + 0.0, y + 0.004, 0.17), (x + 0.12, y + 0.004, 0.17), (x + 0.12, y + 0.14, 0.09), (x + 0.0, y + 0.14, 0.09)], (0, 0.4, 1))
    return t.skins


MODELS = {
    'Lotsenpult': console, 'Flugstreifen': strips, 'Planungstisch': plan_table, 'Fernglas': binoculars, 'Tragflaeche': wing, 'Triebwerk': engine, 'Wandpropeller': propeller, 'Flugzeugraeder': wheels, 'Lagerregal': crate_shelf,
    'Preisstaender': price_stand, 'Prospektstaender': brochures, 'Felgenwand': rims, 'Podest': podium, 'Viertelmodell': city_model, 'Zugangsschleuse': turnstile, 'Fusskiste': footlocker,
    'Hotelsaeule': column, 'Aufzugtuer': elevator, 'Schluesselfaecher': pigeonholes, **NUTZRAUM, **FRISEUR,
}


def main():
    sc = scene()
    models = {}
    for name, build in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 4000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('ROOMS_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'rooms.bin'))
    print('ROOMS', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
