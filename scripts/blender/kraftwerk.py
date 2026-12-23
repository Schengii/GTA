"""Modelliert das E-Werk für die Nähe und schreibt src/world/plant.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/kraftwerk.py
Maße aus `world/powerPlant.ts` (Ursprung in der Mitte der Grundfläche, Vorderseite +z); Fensterflächen und Lampen zeichnet
`buildLights` in `powerPlantMesh.ts`, die Rahmen hier müssen dazu passen. Von weitem gelten die einfachen Teile.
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
from laden import front  # noqa: E402
from moebel import lathe  # noqa: E402

BLACK, DARK, STEEL, CHROME, WHITE = 0x17181a, 0x3d4148, 0x70767e, 0xb4bac0, 0xe9ecef
BRICK, BRICK2, BRICK3, STONE = 0x9a5a44, 0x7f4735, 0xa8674f, 0xb0aa9c
CONCRETE, RED, YELLOW, GREEN, COPPER = 0xb6b9bd, 0xc0392b, 0xf2c230, 0x3f7d55, 0xb87333
PANEL, PANEL2, GLASS, PORC = 0x7d8791, 0x6d7680, 0x2a3a48, 0x8a4a34


def rail(on, pts, mat=YELLOW, h=1.05, t=0.03):
    """Geländer entlang einer Punktfolge."""
    for p in pts:
        beam(on(mat), p, (p[0], p[1] + h, p[2]), t * 1.6, t * 1.6)
    for a, b in zip(pts, pts[1:]):
        for k in (0.55, 1.0):
            beam(on(mat), (a[0], a[1] + h * k, a[2]), (b[0], b[1] + h * k, b[2]), t * 1.4, t * 1.4)


def ladder(on, x, z, y0, y1, out, mat=STEEL, cage=True):
    """Steigleiter mit Rückenschutz an einer Wand; `out`: Richtung vom Bauwerk weg in z."""
    for s in (-1, 1):
        beam(on(mat), (x + s * 0.22, y0, z + out * 0.15), (x + s * 0.22, y1, z + out * 0.15), 0.05, 0.05)
    n = int((y1 - y0) / 0.45)
    for k in range(1, n):
        beam(on(mat), (x - 0.22, y0 + k * 0.45, z + out * 0.15), (x + 0.22, y0 + k * 0.45, z + out * 0.15), 0.03, 0.03)
    if cage:
        y = y0 + 2.4
        while y < y1:
            pts = [(x + 0.36 * math.cos(a), y, z + out * (0.15 + 0.62 * math.sin(a))) for a in (0, 0.8, 1.57, 2.34, math.pi)]
            for a, b in zip(pts, pts[1:]):
                beam(on(mat), a, b, 0.03, 0.03)
            y += 1.4
        for a in (0.8, 1.57, 2.34):
            p = (x + 0.36 * math.cos(a), z + out * (0.15 + 0.62 * math.sin(a)))
            beam(on(mat), (p[0], y0 + 2.4, p[1]), (p[0], y1 - 0.3, p[1]), 0.03, 0.03)


def window(on, x, y, z, w, h, frame=0xd8d2c4, nx=3, ny=4, sill=STONE):
    """Rahmen, Sprossen und Sohlbank um eine Fensterfläche, die das Spiel bei z zeichnet."""
    for s in (-1, 1):
        on(frame).rbox((0.12, h + 0.24, 0.16), (x + s * (w / 2 + 0.05), y, z), 0)
    on(frame).rbox((w + 0.22, 0.12, 0.16), (x, y + h / 2 + 0.05, z), 0)
    on(sill).rbox((w + 0.5, 0.14, 0.4), (x, y - h / 2 - 0.08, z + 0.02), 0)
    for k in range(1, nx):
        on(DARK).rbox((0.05, h, 0.06), (x - w / 2 + k * w / nx, y, z + 0.06), 0)
    for k in range(1, ny):
        on(DARK).rbox((w, 0.05, 0.06), (x, y - h / 2 + k * h / ny, z + 0.06), 0)


def hall():
    """Turbinenhalle 40 x 13 x 24: Backstein mit Lisenen, Friesen und Rundbögen, Rolltore, Oberlicht, Lüfter, Fallrohre."""
    t = Teile()
    on = t.on
    W, H, D = 40.0, 13.0, 24.0
    f = D / 2
    on(BRICK).rbox((W, H, D), (0, H / 2, 0), 0)
    on(STONE).rbox((W + 0.4, 0.9, D + 0.4), (0, 0.45, 0), 0)
    for y, o, m in ((11.7, 0.3, BRICK3), (12.15, 0.5, STONE), (13.1, 0.9, STONE)):
        on(m).rbox((W + o, 0.28, D + o), (0, y, 0), 0)
    on(0x2e3238).rbox((W - 0.4, 0.2, D - 0.4), (0, 13.2, 0), 0)
    for s in (-1, 1):
        on(BRICK).rbox((W + 0.2, 0.6, 0.35), (0, 13.4, s * (f + 0.0)), 0)
        on(BRICK).rbox((0.35, 0.6, D + 0.2), (s * W / 2, 13.4, 0), 0)
        on(STONE).rbox((W + 0.5, 0.12, 0.55), (0, 13.74, s * f), 0)
        on(STONE).rbox((0.55, 0.12, D + 0.5), (s * W / 2, 13.74, 0), 0)
        for k in range(-4, 5):  # Lisenen vorn und hinten
            on(BRICK2).rbox((0.7, 10.7, 0.5), (k * 4.6, 6.2, s * (f + 0.12)), 0)
            on(STONE).rbox((0.9, 0.25, 0.62), (k * 4.6, 11.4, s * (f + 0.12)), 0)
        for z in (-9, -4.5, 0, 4.5, 9):
            on(BRICK2).rbox((0.5, 10.7, 0.7), (s * (W / 2 + 0.12), 6.2, z), 0)
        for k in range(26):  # Zahnfries
            on(BRICK3).rbox((0.5, 0.3, 0.3), (-W / 2 + 0.8 + k * (W - 1.6) / 25, 11.9, s * (f + 0.2)), 0)
    for k in (-3, -1, 0, 1, 3):  # Fenster mit Rundbogen vorn
        x = k * 5.4 + 0.2
        window(on, x, 8.0, f + 0.33, 2.4, 4.5, nx=4, ny=6)
        n = 8
        for j in range(n):
            a, b = j / n * math.pi, (j + 1) / n * math.pi
            q = lambda r, c, x=x: (x + r * math.cos(c), 10.3 + r * 0.62 * math.sin(c))  # noqa: E731
            p = [q(1.3, a), q(1.3, b), q(1.75, b), q(1.75, a)]
            on(STONE if j % 2 else BRICK3).face([(u, v, f + 0.42) for u, v in p], (0, 0, 1))
            on(STONE).face([(*q(1.75, a), f + 0.42), (*q(1.75, b), f + 0.42), (*q(1.75, b), f), (*q(1.75, a), f)], (math.cos(a), math.sin(a) + 0.1, 0))
        on(GLASS).face([(x + 1.3 * math.cos(j / n * math.pi), 10.3 + 0.8 * math.sin(j / n * math.pi), f + 0.36) for j in range(n + 1)], (0, 0, 1))
    for k in (-3, -2, -1, 0, 1, 2, 3):  # Rückseite: dunkle Fenster
        x = k * 4.6 + (2.3 if k < 0 else -2.3 if k > 0 else 2.3)
        on(GLASS).rbox((2.2, 4.5, 0.1), (x, 7.4, -f - 0.04), 0)
        for j in range(4):
            on(0xd8d2c4).rbox((2.3, 0.06, 0.16), (x, 5.4 + j * 1.4, -f - 0.05), 0)
        on(STONE).rbox((2.7, 0.14, 0.4), (x, 5.05, -f - 0.1), 0)
    for s in (-1, 1):
        for z in (-6.7, -2.2, 2.2, 6.7):
            on(GLASS).rbox((0.1, 4.0, 2.2), (s * (W / 2 + 0.03), 7.6, z), 0)
            for j in range(4):
                on(0xd8d2c4).rbox((0.16, 0.06, 2.3), (s * (W / 2 + 0.04), 5.8 + j * 1.25, z), 0)
            on(STONE).rbox((0.4, 0.14, 2.6), (s * (W / 2 + 0.1), 5.5, z), 0)
    for x in (-12, 12):  # Rolltore mit Betonrahmen, Lampe und Prellpfosten
        on(CONCRETE).rbox((6.5, 5.6, 0.5), (x, 2.8, f + 0.15), 0)
        on(0x56606a).rbox((5.5, 5.0, 0.2), (x, 2.5, f + 0.36), 0)
        for k in range(16):
            on(0x4a535c).rbox((5.5, 0.05, 0.05), (x, 0.3 + k * 0.31, f + 0.47), 0)
        on(DARK).rbox((6.0, 0.5, 0.6), (x, 5.3, f + 0.5), 0.05)
        for s in (-1, 1):
            on(YELLOW).tube([(x + s * 3.0, 0, f + 1.0), (x + s * 3.0, 1.1, f + 1.0)], 0.13, seg=8)
            on(BLACK).tube([(x + s * 3.0, 0.55, f + 1.0), (x + s * 3.0, 0.75, f + 1.0)], 0.135, seg=8)
        on(DARK).tube([(x, 5.9, f + 0.3), (x, 6.2, f + 0.8), (x, 6.0, f + 1.0)], 0.04, seg=5)
        on(GREEN).tube([(x, 6.0, f + 1.0), (x, 5.82, f + 1.0)], lambda u: 0.1 + 0.22 * u, seg=10)
        t.text(WHITE, front(f + 0.81), '1' if x < 0 else '2', x, 5.13, 0.36)
    # Personaltür mit Stufen und Vordach
    on(CONCRETE).rbox((2.4, 3.1, 0.4), (0, 1.55, f + 0.2), 0)
    on(GREEN).rbox((1.4, 2.4, 0.1), (0, 1.35, f + 0.44), 0.01)
    on(CHROME).rbox((0.05, 0.3, 0.08), (0.5, 1.3, f + 0.5), 0)
    on(0x2e3238).rbox((2.8, 0.12, 1.3), (0, 3.15, f + 0.8), 0.02)
    on(CONCRETE).rbox((2.4, 0.15, 1.1), (0, 0.075, f + 0.8), 0)
    on(0x20242a).rbox((9.0, 1.0, 0.14), (0, 4.45, f + 0.52), 0.03)
    t.text(WHITE, front(f + 0.6), 'TURBINENHALLE', 0, 4.2, 0.66)
    # Oberlicht längs über dem Dach
    y0 = 13.2
    for s in (-1, 1):
        on(0x9ab4c0).face([(-15, y0 + 0.5, s * 2.6), (15, y0 + 0.5, s * 2.6), (15, y0 + 1.9, 0), (-15, y0 + 1.9, 0)], (0, 1, s))
        on(STEEL).face([(-15, y0, s * 2.6), (15, y0, s * 2.6), (15, y0 + 0.5, s * 2.6), (-15, y0 + 0.5, s * 2.6)], (0, 0, s))
        on(STEEL).face([(s * 15, y0, -2.6), (s * 15, y0, 2.6), (s * 15, y0 + 0.5, 2.6), (s * 15, y0 + 1.9, 0), (s * 15, y0 + 0.5, -2.6)], (s, 0, 0))
        for k in range(16):
            beam(on(WHITE), (-15 + k * 2, y0 + 0.52, s * 2.6), (-15 + k * 2, y0 + 1.94, 0), 0.09, 0.09)
    on(STEEL).rbox((30.2, 0.12, 0.3), (0, y0 + 1.93, 0), 0)
    for k in range(-2, 3):  # Lüfter
        x = k * 7
        lathe(on(STEEL), [(1.25, y0), (1.05, y0 + 0.9), (1.05, y0 + 1.5)], x, -6.5, 14)
        lathe(on(DARK), [(1.5, y0 + 1.5), (1.5, y0 + 1.7), (0.4, y0 + 2.1), (0, y0 + 2.12)], x, -6.5, 14)
        on(PANEL).rbox((2.0, 1.1, 1.6), (x + 1.5, y0 + 0.6, 7.6), 0.04)
        on(BLACK).tube([(x + 1.5, y0 + 1.15, 7.6), (x + 1.5, y0 + 1.2, 7.6)], 0.6, seg=12)
    for x in (-19.3, -7.2, 7.2, 19.3):
        on(COPPER).tube([(x, 0.4, f + 0.45), (x, 11.6, f + 0.45), (x, 12.6, f + 0.2)], 0.1, seg=6)
    ladder(on, 17.3, -f - 0.1, 0.4, 14.4, -1)
    return t.skins


def boiler():
    """Kesselhaus 10 x 18 x 18: Trapezblech zwischen Stahlrahmen, Außentreppe mit Podesten, Kanäle, Dachaufbauten."""
    t = Teile()
    on = t.on
    W, H, D = 10.0, 18.0, 18.0
    on(PANEL).rbox((W, H, D), (0, H / 2, 0), 0)
    on(CONCRETE).rbox((W + 0.4, 1.4, D + 0.4), (0, 0.7, 0), 0)
    for s in (-1, 1):  # Trapezblech
        for k in range(30):
            on(PANEL2).rbox((0.08, 16.3, 0.22), (s * (W / 2 + 0.03), 9.7, -8.7 + k * 0.6), 0)
        for k in range(17):
            on(PANEL2).rbox((0.22, 16.3, 0.08), (-4.8 + k * 0.6, 9.7, s * (D / 2 + 0.03)), 0)
        for x in (-W / 2, 0, W / 2):
            on(DARK).rbox((0.4, H, 0.4), (x, H / 2, s * (D / 2 + 0.05)), 0)
        for z in (-3, 3):
            on(DARK).rbox((0.4, H, 0.4), (s * (W / 2 + 0.05), H / 2, z), 0)
        for y in (4, 8.5, 13, 17.6):
            on(DARK).rbox((W + 0.5, 0.3, 0.35), (0, y, s * (D / 2 + 0.08)), 0)
            on(DARK).rbox((0.35, 0.3, D + 0.5), (s * (W / 2 + 0.08), y, 0), 0)
        for y in (4, 8.5, 13):
            for a, b in ((-4.8, -0.2), (0.2, 4.8)):
                beam(on(STEEL), (a, y + 0.2, s * (D / 2 + 0.12)), (b, y + 4.4, s * (D / 2 + 0.12)), 0.16, 0.12)
    x = W / 2
    for y in (6, 10.5, 15):  # Fensterrahmen Ostseite
        for z in (-5, 0, 5):
            for d in (-1, 1):
                on(WHITE).rbox((0.16, 1.6, 0.1), (x + 0.06, y, z + d * 1.24), 0)
                on(WHITE).rbox((0.16, 0.1, 2.5), (x + 0.06, y + d * 0.75, z), 0)
            for d in (-0.4, 0.4):
                on(DARK).rbox((0.14, 1.4, 0.05), (x + 0.05, y, z + d), 0)
    # Außentreppe: vier Läufe mit Wangen, Stufen und Podesten
    for i in range(4):
        a = 1 if i % 2 else -1
        y0, y1 = i * 4.5, (i + 1) * 4.5
        z0, z1 = -a * 5.0, a * 5.0
        for d in (0.35, 1.25):
            beam(on(STEEL), (x + d, y0 + 0.1, z0), (x + d, y1, z1), 0.08, 0.28)
        for k in range(18):
            u = (k + 0.5) / 18
            on(DARK).rbox((0.9, 0.04, 0.28), (x + 0.8, y0 + (y1 - y0) * u + 0.12, z0 + (z1 - z0) * u), 0)
        rail(on, [(x + 1.27, y0 + (y1 - y0) * u, z0 + (z1 - z0) * u) for u in (0, 0.25, 0.5, 0.75, 1)])
        on(DARK).rbox((1.4, 0.1, 1.8), (x + 0.75, y1, a * 5.9), 0)
        rail(on, [(x + 1.42, y1, a * 5.0), (x + 1.42, y1, a * 6.75), (x + 0.1, y1, a * 6.75)])
        beam(on(STEEL), (x + 1.3, y1, a * 6.6), (x + 0.1, y1 - 1.4, a * 6.6), 0.1, 0.1)
        beam(on(STEEL), (x + 1.35, 0, a * 6.6), (x + 1.35, y1, a * 6.6), 0.12, 0.12)
        if i < 3:
            on(GREEN).rbox((0.08, 2.1, 1.0), (x + 0.1, y1 + 1.1, a * 6.0), 0)
    # Dach: Attika, Kesselkopf, Lüfter, Abgaskanal
    on(DARK).rbox((W + 0.8, 0.5, D + 0.8), (0, H + 0.25, 0), 0)
    rail(on, [(-4.9, H + 0.5, 8.9), (4.9, H + 0.5, 8.9), (4.9, H + 0.5, -8.9), (-4.9, H + 0.5, -8.9), (-4.9, H + 0.5, 8.9)], YELLOW)
    on(PANEL2).rbox((5.0, 2.6, 7.0), (-1.0, H + 1.8, -3.0), 0.05)
    for k in range(9):
        on(DARK).rbox((5.06, 0.06, 0.4), (-1.0, H + 1.0 + (k % 3) * 0.5, -5.6 + (k // 3) * 2.6), 0)
    for z in (2.6, 5.8):
        lathe(on(STEEL), [(1.1, H + 0.5), (1.0, H + 1.6), (1.35, H + 1.7), (1.35, H + 1.9), (0.3, H + 2.3), (0, H + 2.3)], 1.6, z, 14)
    for z in (2.0, 4.0, 6.0):
        on(CHROME).tube([(-3.0, H + 0.5, z), (-3.0, H + 2.4, z), (-3.3, H + 2.7, z)], 0.16, seg=8)
    on(0x6a7078).rbox((3.0, 3.0, 1.4), (0, 14, -D / 2 - 0.7), 0.06)
    for z in (-0.35, 0.35):
        on(DARK).rbox((3.2, 3.2, 0.1), (0, 14, -D / 2 - 0.7 + z), 0)
    on(CONCRETE).rbox((3.6, 4.2, 0.4), (-1.6, 2.1, D / 2 + 0.2), 0)
    on(0x56606a).rbox((3.0, 3.6, 0.1), (-1.6, 1.8, D / 2 + 0.42), 0)
    for k in range(11):
        on(0x4a535c).rbox((3.0, 0.05, 0.05), (-1.6, 0.3 + k * 0.32, D / 2 + 0.48), 0)
    return t.skins


def cooling():
    """Kühlturm r = 12, h = 32 (das Spiel streckt ihn): Schale mit Rippen, innen offen, X-Stützen, Becken mit Wasser, Randgang, Treppe."""
    t = Teile()
    on = t.on
    R, H = 12.0, 32.0
    n = 40

    def rad(y):
        u = (y - 2) / (H - 2)
        w = (0.7 * H - 2) / (H - 2)
        k = (u - w) / w if u < w else (u - w) / (1 - w) * 0.52
        return R * (0.58 + (0.39 * k * k if u < w else 0.37 * k * k))
    ys = [2, 5, 8.5, 12, 15.5, 19, 22.4, 25.5, 28.5, H]
    c2 = lambda k, r, y: (r * math.cos(k / n * TAU), y, r * math.sin(k / n * TAU))  # noqa: E731
    on(CONCRETE).grid([[c2(k, rad(y), y) for k in range(n + 1)] for y in ys], lambda p: (p[0], 0, p[2]))
    on(0x7a7d82).grid([[c2(k, rad(y) - 0.4, y) for k in range(n + 1)] for y in ys[3:]], lambda p: (-p[0], 0, -p[2]))
    on(0x9fa2a6).grid([[c2(k, rad(2), 2) for k in range(n + 1)], [c2(k, rad(2) - 0.6, 2) for k in range(n + 1)]], (0, -1, 0))
    for k in range(0, n, 2):  # senkrechte Rippen
        a = (k + 0.5) / n * TAU
        for y0, y1 in zip(ys, ys[1:]):
            beam(on(0xa6a9ad), (rad(y0) * math.cos(a), y0, rad(y0) * math.sin(a)), (rad(y1) * math.cos(a), y1, rad(y1) * math.sin(a)), 0.2, 0.2)
    for y in (2.2, 22.4):
        lathe(on(0xa6a9ad), [(rad(y), y - 0.3), (rad(y) + 0.18, y - 0.25), (rad(y) + 0.18, y + 0.25), (rad(y), y + 0.3)], seg=n)
    lathe(on(0x9a9da2), [(rad(H), H - 0.5), (rad(H) + 0.9, H - 0.3), (rad(H) + 0.9, H), (rad(H) - 0.45, H), (rad(H) - 0.45, H - 0.4)], seg=n)
    rail(on, [c2(k, rad(H) + 0.8, H) for k in range(0, n + 1, 2)], STEEL)
    for k in range(20):  # X-Stützen
        a, b = k / 20 * TAU, (k + 1) / 20 * TAU
        for p, q in ((a, b), (b, a)):
            beam(on(CONCRETE), (R * math.cos(p), 0.2, R * math.sin(p)), (rad(2) * 0.98 * math.cos(q), 2.1, rad(2) * 0.98 * math.sin(q)), 0.36, 0.36)
    lathe(on(CONCRETE), [(R + 0.7, -0.2), (R + 0.7, 0.75), (R + 0.35, 0.75), (R + 0.35, 0.4)], seg=n)
    on(0x3f6f7c).face([c2(k, R + 0.36, 0.42) for k in range(n)], (0, 1, 0))
    for k in range(9):  # Rieselwerk unter der Schale
        x = -9 + k * 2.25
        w = math.sqrt(max(0.1, 10.8 ** 2 - x * x))
        on(0x55605f).rbox((0.5, 1.0, w * 2), (x, 1.6, 0), 0)
    pts = []  # Wendeltreppe
    for k in range(33):
        u = k / 32
        y = 0.5 + u * (H - 0.6)
        a = 1.2 + u * 3.6
        r = rad(max(2, y)) + 0.75
        pts.append((r * math.cos(a), y, r * math.sin(a)))
    for p, q in zip(pts, pts[1:]):
        beam(on(STEEL), p, q, 0.9, 0.12)
    rail(on, [(p[0] * 1.03, p[1], p[2] * 1.03) for p in pts[::2]], STEEL)
    return t.skins


def chimney():
    """Schornstein r = 2,2, h = 46: sechs Farbbänder, drei Bühnen mit Geländer, Steigleiter mit Rückenschutz, Abgasanschluss, Mündung."""
    t = Teile()
    on = t.on
    R, H = 2.2, 46.0
    rad = lambda y: R * (1 - 0.3 * y / H)  # noqa: E731
    lathe(on(CONCRETE), [(R + 0.7, 0), (R + 0.7, 0.6), (R + 0.3, 0.9), (R, 0.95)], seg=22)
    for k in range(6):
        y0, y1 = k * H / 6, (k + 1) * H / 6
        lathe(on(WHITE if k % 2 else RED), [(rad(y0), y0), (rad(y1), y1)], seg=22)
        lathe(on(STEEL), [(rad(y1 - 2), y1 - 2.08), (rad(y1 - 2) + 0.05, y1 - 2.05), (rad(y1 - 2) + 0.05, y1 - 1.95), (rad(y1 - 2), y1 - 1.92)], seg=22)
    lathe(on(DARK), [(rad(H) + 0.02, H - 0.6), (rad(H) + 0.2, H - 0.4), (rad(H) + 0.2, H + 0.1), (rad(H) - 0.25, H + 0.1), (rad(H) - 0.3, H - 1.5)], seg=22)
    on(BLACK).face([((rad(H) - 0.3) * math.cos(k / 22 * TAU), H - 1.4, (rad(H) - 0.3) * math.sin(k / 22 * TAU)) for k in range(22)], (0, 1, 0))
    for y in (H * 0.5, H * 0.83, H - 2.6):
        r = rad(y)
        lathe(on(DARK), [(r, y - 0.1), (r + 1.0, y - 0.1), (r + 1.0, y), (r, y)], seg=20)
        rail(on, [((r + 0.95) * math.cos(k / 14 * TAU), y, (r + 0.95) * math.sin(k / 14 * TAU)) for k in range(15)], STEEL)
        for k in range(7):
            a = k / 7 * TAU
            beam(on(STEEL), ((r + 0.9) * math.cos(a), y - 0.1, (r + 0.9) * math.sin(a)), (rad(y - 0.9) * math.cos(a), y - 0.95, rad(y - 0.9) * math.sin(a)), 0.09, 0.09)
    for s in (-1, 1):  # Leiter folgt der Neigung
        beam(on(STEEL), (s * 0.22, 0.6, R + 0.2), (s * 0.22, H, rad(H) + 0.2), 0.05, 0.05)
    for k in range(1, 98):
        y = 0.6 + k * 0.46
        on(STEEL).rbox((0.44, 0.03, 0.03), (0, y, rad(y) + 0.2), 0)
    for k in range(29):
        y = 3 + k * 1.5
        z = rad(y) + 0.2
        for a, b in (((-0.36, 0), (-0.26, 0.45)), ((-0.26, 0.45), (0.26, 0.45)), ((0.26, 0.45), (0.36, 0))):
            beam(on(STEEL), (a[0], y, z + a[1]), (b[0], y, z + b[1]), 0.03, 0.03)
    for x in (-0.26, 0.26):
        beam(on(STEEL), (x, 3, rad(3) + 0.65), (x, 45, rad(45) + 0.65), 0.03, 0.03)
    on(GREEN).rbox((0.9, 1.9, 0.3), (1.6, 1.0, R - 0.55), 0.02)
    return t.skins


def transformer():
    """Umspanner 5 x 6 x 3,4 m: Kessel mit Rippen, Kühlbatterien mit Lüftern, Ausdehnungsgefäß, drei gerippte Durchführungen, Steuerkasten, Ölwanne."""
    t = Teile()
    on = t.on
    on(CONCRETE).rbox((6.0, 0.3, 7.0), (0, 0.05, 0), 0.02)
    on(0x6a6a66).rbox((5.6, 0.04, 6.6), (0, 0.2, 0), 0)
    G, G2 = 0x7a838c, 0x656e77
    for x in (-1.2, 1.2):
        on(DARK).rbox((0.3, 0.3, 5.4), (x, 0.36, 0), 0)
    on(G).rbox((2.7, 2.2, 4.8), (0, 1.6, 0), 0.06)
    on(G2).rbox((2.95, 0.16, 5.05), (0, 2.74, 0), 0.02)
    for k in range(9):
        on(G2).rbox((2.86, 1.9, 0.08), (0, 1.55, -2.2 + k * 0.55), 0)
    for s in (-1, 1):  # Kühlbatterien
        for b in (-1.25, 1.25):
            for k in range(9):
                on(G).rbox((0.75, 1.9, 0.07), (s * 1.95, 1.5, b - 0.88 + k * 0.22), 0)
            for y in (0.62, 2.4):
                on(G2).tube([(s * 1.95, y, b - 0.98), (s * 1.95, y, b + 0.98)], 0.09, seg=8)
                on(G2).tube([(s * 1.35, y, b), (s * 1.95, y, b)], 0.08, seg=7)
            on(BLACK).tube([(s * 2.36, 1.5, b), (s * 2.42, 1.5, b)], 0.52, seg=14)
            on(STEEL).tube([(s * 2.42, 1.5, b), (s * 2.46, 1.5, b)], 0.14, seg=8)
            for k in range(3):
                a = k / 3 * math.pi
                beam(on(STEEL), (s * 2.44, 1.5 + 0.5 * math.sin(a), b + 0.5 * math.cos(a)), (s * 2.44, 1.5 - 0.5 * math.sin(a), b - 0.5 * math.cos(a)), 0.02, 0.03)
    on(G).tube([(-1.15, 3.35, -2.35), (1.15, 3.35, -2.35)], 0.36, seg=14)
    for x in (-0.7, 0.7):
        beam(on(G2), (x, 2.8, -2.35), (x, 3.1, -2.35), 0.12, 0.3)
    on(G2).tube([(0.4, 3.05, -2.2), (0.4, 2.95, -1.6), (0.4, 2.8, -1.5)], 0.06, seg=6)
    for z in (-1.8, 0, 1.8):  # Durchführungen bis zur Sammelschiene
        prof = [(0.26, 2.8), (0.26, 2.92)]
        for k in range(7):
            y = 2.94 + k * 0.145
            prof += [(0.11, y), (0.24 - k * 0.012, y + 0.05), (0.11, y + 0.1)]
        lathe(on(PORC), prof, 0, z, 12)
        on(COPPER).tube([(0, 3.95, z), (0, 4.14, z)], 0.05, seg=6)
    on(0x8e979f).rbox((0.7, 1.3, 0.34), (0.5, 1.4, 2.58), 0.02)
    on(YELLOW).face([(0.36, 1.55, 2.755), (0.64, 1.55, 2.755), (0.5, 1.8, 2.755)], (0, 0, 1))
    on(BLACK).face([(0.47, 1.6, 2.757), (0.51, 1.6, 2.757), (0.53, 1.74, 2.757), (0.49, 1.7, 2.757)], (0, 0, 1))
    on(WHITE).rbox((0.5, 0.34, 0.02), (-0.6, 1.8, 2.42), 0)
    ladder(on, -0.95, 2.4, 0.3, 2.8, 1, STEEL, False)
    on(RED).tube([(1.1, 0.5, 2.55), (1.1, 0.95, 2.55)], 0.09, seg=8)
    return t.skins


def oil_tank():
    """Öltank r = 4, h = 7: Blechschüsse, roter Ring, Kegeldach mit Dom und Geländer, Wendeltreppe, Rohranschluss mit Schiebern, Auffangwanne."""
    t = Teile()
    on = t.on
    R, H, n = 4.0, 7.0, 32
    lathe(on(CONCRETE), [(R + 0.35, 0), (R + 0.35, 0.25), (R, 0.3)], seg=n)
    for k in range(4):
        y0, y1 = 0.25 + k * 1.69, 0.25 + (k + 1) * 1.69
        lathe(on(0xdfe3e6 if k % 2 else WHITE), [(R, y0), (R, y1)], seg=n)
        lathe(on(0xc4c9ce), [(R, y1 - 0.05), (R + 0.04, y1 - 0.03), (R + 0.04, y1 + 0.03), (R, y1 + 0.05)], seg=n)
    lathe(on(RED), [(R + 0.02, H * 0.6), (R + 0.03, H * 0.6 + 0.02), (R + 0.03, H * 0.6 + 0.4), (R + 0.02, H * 0.6 + 0.42)], seg=n)
    lathe(on(0xcfd4d9), [(R + 0.08, H - 0.05), (R + 0.08, H + 0.05), (0.8, H + 0.8), (0.0, H + 0.85)], seg=n)
    lathe(on(STEEL), [(0.45, H + 0.8), (0.45, H + 1.15), (0.6, H + 1.2), (0.1, H + 1.4), (0, H + 1.4)], seg=12)
    ang = [k / 20 * TAU for k in range(21)]
    rail(on, [((R - 0.05) * math.cos(a), H + 0.05, (R - 0.05) * math.sin(a)) for a in ang[:20]], YELLOW)
    P = lambda a, r, y: (r * math.cos(a), y, r * math.sin(a))  # noqa: E731
    m = 26
    for k in range(m):
        u = (k + 0.5) / m
        a = 1.57 + u * 2.2
        da = 0.045
        on(DARK).face([P(a - da, R + 0.02, 0.3 + u * (H - 0.2)), P(a + da, R + 0.02, 0.3 + u * (H - 0.2)), P(a + da, R + 0.8, 0.3 + u * (H - 0.2)), P(a - da, R + 0.8, 0.3 + u * (H - 0.2))], (0, 1, 0))
        on(DARK).face([P(a - da, R + 0.02, 0.27 + u * (H - 0.2)), P(a + da, R + 0.02, 0.27 + u * (H - 0.2)), P(a + da, R + 0.8, 0.27 + u * (H - 0.2)), P(a - da, R + 0.8, 0.27 + u * (H - 0.2))], (0, -1, 0))
    pts = [P(1.57 + k / 9 * 2.2, R + 0.8, 0.3 + k / 9 * (H - 0.2)) for k in range(10)]
    for p, q in zip(pts, pts[1:]):
        beam(on(STEEL), p, q, 0.06, 0.2)
    rail(on, pts, YELLOW)
    for x, c in ((-0.9, 0x2a6a9a), (0.0, YELLOW)):
        on(c).tube([(x, 0.7, R - 0.1), (x, 0.7, R + 1.0), (x, 0.1, R + 1.15)], 0.13, seg=8)
        on(DARK).tube([(x, 0.7, R + 0.42), (x, 0.7, R + 0.56)], 0.22, seg=10)
        on(DARK).tube([(x, 0.7, R + 0.5), (x, 1.15, R + 0.5)], 0.03, seg=5)
        on(RED).tube([(x + 0.18 * math.cos(k / 10 * TAU), 1.16, R + 0.5 + 0.18 * math.sin(k / 10 * TAU)) for k in range(11)], 0.025, seg=5, caps=False)
    on(WHITE).rbox((1.5, 0.6, 0.05), (1.6, 2.2, R - 0.03), 0)
    for x in (1.0, 2.2):
        on(STEEL).rbox((0.06, 0.06, 0.9), (x, 2.2, R - 0.48), 0)
    t.text(BLACK, front(R + 0.0), 'HEIZÖL', 1.6, 2.08, 0.3)
    return t.skins


def control():
    """Leitstand 16 x 6 x 9: Putzbau mit Fensterband, Eingang, Attika, Klimageräte, Antennenmast mit Schüssel, Schriftzug."""
    t = Teile()
    on = t.on
    W, H, D = 16.0, 6.0, 9.0
    f = D / 2
    on(0xd8d2c4).rbox((W, H, D), (0, H / 2, 0), 0)
    on(0x8a857a).rbox((W + 0.25, 0.8, D + 0.25), (0, 0.4, 0), 0)
    on(0x4a5a6a).rbox((W + 0.12, 0.5, D + 0.12), (0, 5.3, 0), 0)
    on(0x2e3238).rbox((W + 0.8, 0.35, D + 0.8), (0, H + 0.1, 0), 0.03)
    on(0x9aa0a6).rbox((W - 0.2, 0.06, D - 0.2), (0, H + 0.3, 0), 0)
    for x in (-5.5, -3.0, -0.5, 6.0):
        window(on, x, 3.2, f + 0.06, 1.7, 1.4, 0x4a5a6a, 2, 2, 0xb8b2a4)
        on(0x4a5a6a).rbox((1.9, 0.08, 0.7), (x, 4.15, f + 0.4), 0)
    for s in (-1, 1):
        for z in (-2.4, 0.4, 2.8):
            on(GLASS).rbox((0.1, 1.4, 1.5), (s * (W / 2 + 0.02), 3.2, z), 0)
            on(0x4a5a6a).rbox((0.16, 0.1, 1.7), (s * (W / 2 + 0.03), 3.95, z), 0)
            on(0xb8b2a4).rbox((0.3, 0.1, 1.8), (s * (W / 2 + 0.06), 2.45, z), 0)
    for x in (-5, -1.5, 2, 5.5):
        on(GLASS).rbox((1.6, 1.2, 0.1), (x, 3.3, -f - 0.02), 0)
        on(0xb8b2a4).rbox((1.9, 0.1, 0.3), (x, 2.65, -f - 0.06), 0)
    on(0x4a5a6a).rbox((2.0, 2.75, 0.2), (3, 1.4, f + 0.08), 0)
    for d in (-0.42, 0.42):
        on(GLASS).rbox((0.76, 2.2, 0.06), (3 + d, 1.35, f + 0.2), 0)
        on(CHROME).rbox((0.04, 0.8, 0.07), (3 + d * 0.24, 1.3, f + 0.27), 0)
    on(0x2e3238).rbox((3.2, 0.14, 1.8), (3, 2.95, f + 0.9), 0.02)
    for x in (1.6, 4.4):
        on(CHROME).tube([(x, 0, f + 1.65), (x, 2.9, f + 1.65)], 0.05, seg=8)
    for k in range(2):
        on(CONCRETE).rbox((2.8 + k * 0.4, 0.14, 0.9 + k * 0.4), (3, 0.21 - k * 0.14, f + 0.55 + k * 0.1), 0)
    on(WHITE).rbox((4.0, 0.62, 0.08), (-3, 4.72, f + 0.1), 0)
    t.text(0x1f3f6a, front(f + 0.15), 'LEITSTAND', -3, 4.55, 0.42)
    for x in (-5, -2):  # Klimageräte
        on(0xc9ced3).rbox((1.8, 1.0, 1.4), (x, H + 0.95, 0), 0.04)
        on(DARK).rbox((1.7, 0.1, 1.3), (x, H + 0.4, 0), 0)
        for d in (-0.42, 0.42):
            on(BLACK).tube([(x + d, H + 1.45, 0), (x + d, H + 1.48, 0)], 0.36, seg=12)
        for k in range(6):
            on(0x9aa0a6).rbox((1.6, 0.04, 0.02), (x, H + 0.65 + k * 0.12, 0.71), 0)
    on(CHROME).tube([(-2, H + 0.6, -0.7), (-2, H + 0.6, -2.4), (1, H + 0.6, -2.4), (1, H + 0.2, -2.4)], 0.14, seg=7)
    beam(on(STEEL), (6, H + 0.2, 0), (6, H + 5, 0), 0.1, 0.1)
    for y, l in ((2.4, 0.5), (4.6, 0.9), (4.2, 0.6)):
        beam(on(STEEL), (6 - l, H + y, 0), (6 + l, H + y, 0), 0.05, 0.05)
    rows = [[(6 + 0.9 * r * math.cos(k / 14 * TAU), H + 3.4 + 0.9 * r * math.sin(k / 14 * TAU), 0.2 + 0.22 * r * r) for k in range(15)] for r in (0.02, 0.4, 0.75, 1)]
    on(WHITE).grid(rows, (0, 0, 1))
    on(0xb0b4b8).grid([[(p[0], p[1], p[2] - 0.03) for p in r] for r in rows], (0, 0, -1))
    beam(on(DARK), (6, H + 3.4, 0.22), (6, H + 3.4, 0.7), 0.05, 0.05)
    for sx, sz in ((-1, -1), (1, -1), (0, 1)):
        beam(on(DARK), (6, H + 4.5, 0), (6 + sx * 1.6, H + 0.3, sz * 2.2), 0.015, 0.015)
    return t.skins


def guardhouse():
    """Pförtnerhaus 3 x 3 x 3: Brüstung, Fenster vorn und rechts, Tür links, auskragendes Dach, Lampe, Schild."""
    t = Teile()
    on = t.on
    on(WHITE).rbox((3, 2.9, 3), (0, 1.45, 0), 0)
    on(0x4a5a6a).rbox((3.06, 1.0, 3.06), (0, 0.55, 0), 0)
    on(CONCRETE).rbox((3.5, 0.14, 3.5), (0, 0.07, 0), 0)
    on(RED).rbox((3.9, 0.3, 3.9), (0, 3.05, 0), 0.05)
    on(0xa8332a).rbox((3.5, 0.06, 3.5), (0, 3.22, 0), 0)
    window(on, 0, 1.7, 1.56, 2.2, 1.1, DARK, 2, 1, STONE)
    for d in (-1, 1):
        on(DARK).rbox((0.16, 1.3, 0.1), (1.56, 1.7, d * 1.14), 0)
        on(DARK).rbox((0.16, 0.1, 2.4), (1.56, 1.7 + d * 0.6, 0), 0)
    on(DARK).rbox((0.12, 1.1, 0.06), (1.56, 1.7, 0), 0)
    on(STONE).rbox((0.4, 0.1, 2.5), (1.62, 1.08, 0), 0)
    on(0x4a5a6a).rbox((0.08, 2.1, 1.0), (-1.53, 1.15, 0.4), 0.01)
    on(GLASS).rbox((0.1, 0.8, 0.7), (-1.54, 1.65, 0.4), 0)
    on(DARK).tube([(1.4, 2.88, 1.8), (1.4, 2.75, 1.8)], lambda u: 0.08 + 0.12 * u, seg=8)
    on(0x1f4e8c).rbox((1.8, 0.34, 0.06), (0, 2.62, 1.56), 0)
    t.text(WHITE, front(1.6), 'PFORTE', 0, 2.52, 0.24)
    on(PANEL).rbox((1.0, 0.5, 0.7), (-0.6, 3.5, -0.6), 0.03)
    return t.skins


def coal():
    """Kohlehalde mit Radlader-Rampe, Aufgabetrichter und Förderbrücke zum Kesselhaus; Ursprung in der Haldenmitte."""
    t = Teile()
    on = t.on
    rnd = random.Random(77)

    def heap(cx, cz, R, H, seg, rings, seed):
        r2 = random.Random(seed)
        rows = []
        for i in range(rings + 1):
            u = i / rings
            rows.append([(cx + R * (1 - u) * (1 + r2.uniform(-0.09, 0.09)) * math.cos(k / seg * TAU), H * (u ** 0.85) + (r2.uniform(-0.12, 0.12) if 0 < i < rings else 0), cz + R * (1 - u) * (1 + r2.uniform(-0.09, 0.09)) * math.sin(k / seg * TAU)) for k in range(seg)])
            rows[-1].append(rows[-1][0])
        on(0x17181a).grid(rows, lambda p: (p[0] - cx, R * 0.9, p[2] - cz))
    heap(0, 0, 6.0, 3.5, 24, 6, 5)
    heap(-2.5, 2.5, 3.6, 2.6, 18, 5, 6)
    heap(2.6, 2.2, 2.8, 1.7, 16, 4, 7)
    for k in range(46):  # Brocken am Fuß
        a, r = rnd.uniform(0, TAU), rnd.uniform(4.6, 6.4)
        s = rnd.uniform(0.14, 0.34)
        x, z = r * math.cos(a), r * math.sin(a)
        if -4 < x < 2 and z < -1.5:
            continue
        beam(on((0x1d1e21, 0x26282b, 0x121315)[k % 3]), (x, 0, z), (x + s * 0.3, s, z + s * 0.2), s, s * 1.2)
    for k in range(7):  # Stützwand
        on(CONCRETE).rbox((1.9, 1.7, 0.35), (-5.7 + k * 1.92, 0.85, 6.5), 0.02)
    A, B = (-1.0, 1.2, -3.0), (-3.0, 14.0, -15.0)
    P = lambda u, side, up: (A[0] + (B[0] - A[0]) * u + side, A[1] + (B[1] - A[1]) * u + up, A[2] + (B[2] - A[2]) * u)  # noqa: E731
    for s in (-1, 1):  # Fachwerk der Brücke
        for up in (-0.75, 0.15):
            beam(on(YELLOW), P(0, s * 0.95, up), P(1, s * 0.95, up), 0.13, 0.13)
        for k in range(12):
            a, b = k / 12, (k + 1) / 12
            beam(on(YELLOW), P(a, s * 0.95, -0.75), P(a, s * 0.95, 0.15), 0.08, 0.08)
            beam(on(YELLOW), P(a, s * 0.95, -0.75 if k % 2 else 0.15), P(b, s * 0.95, 0.15 if k % 2 else -0.75), 0.07, 0.07)
    beam(on(0x2b2d30), P(-0.02, 0, 0.0), P(1.0, 0, 0.0), 1.25, 0.08)
    beam(on(0x2b2d30), P(0, 0, -0.5), P(1.0, 0, -0.5), 1.25, 0.06)
    for k in range(17):
        u = k / 16
        on(STEEL).tube([P(u, -0.8, -0.1), P(u, 0.8, -0.1)], 0.1, seg=7)
    for u in (0.0, 1.0):
        on(DARK).tube([P(u, -0.75, -0.22), P(u, 0.75, -0.22)], 0.3, seg=12)
    for s in (1.45,):  # Laufsteg mit Geländer
        beam(on(DARK), P(0.02, s, -0.55), P(0.98, s, -0.55), 0.8, 0.08)
        rail(on, [P(0.02 + k * 0.12, s + 0.38, -0.5) for k in range(9)])
    for u in (0.33, 0.68):  # Portalstützen
        q = P(u, 0, -0.8)
        for s in (-1, 1):
            beam(on(STEEL), (q[0] + s * 0.95, q[1], q[2]), (q[0] + s * 1.6, 0, q[2]), 0.26, 0.22)
        beam(on(STEEL), (q[0] - 1.35, q[1] * 0.4, q[2]), (q[0] + 1.35, q[1] * 0.4, q[2]), 0.16, 0.16)
        beam(on(STEEL), (q[0] - 1.3, q[1] * 0.4, q[2]), (q[0] + 0.98, q[1] * 0.92, q[2]), 0.1, 0.1)
        beam(on(STEEL), (q[0] + 1.3, q[1] * 0.4, q[2]), (q[0] - 0.98, q[1] * 0.92, q[2]), 0.1, 0.1)
    # Aufgabetrichter
    x, z = -1.0, -1.9
    for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        beam(on(DARK), (x + sx * 1.15, 0, z + sz * 1.15), (x + sx * 1.15, 2.3, z + sz * 1.15), 0.18, 0.18)
    up, lo = [(-1.4, -1.4), (1.4, -1.4), (1.4, 1.4), (-1.4, 1.4)], [(-0.5, -0.6), (0.5, -0.6), (0.5, 0.5), (-0.5, 0.5)]
    for k in range(4):
        a, b, c, d = up[k], up[(k + 1) % 4], lo[(k + 1) % 4], lo[k]
        o = ((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2)
        ring = [(x + a[0], 2.9, z + a[1]), (x + b[0], 2.9, z + b[1]), (x + c[0], 1.4, z + c[1]), (x + d[0], 1.4, z + d[1])]
        on(YELLOW).face(ring, (o[0], -0.6, o[2]))
        on(0x9a7a1a).face([(p[0], p[1] + 0.02, p[2]) for p in ring], (-o[0], 0.6, -o[2]))
        beam(on(YELLOW), (x + a[0], 2.92, z + a[1]), (x + b[0], 2.92, z + b[1]), 0.12, 0.14)
    on(0x17181a).face([(x + p[0] * 0.82, 2.55, z + p[1] * 0.82) for p in up], (0, 1, 0))
    return t.skins


def cabinet():
    """Schaltanlage 1,6 x 2,1 x 0,8 m auf Sockel: zwei Türen mit Griffen und Lüftung, Warnschild, Messgeräte, Meldelampen, Kabelrohre."""
    t = Teile()
    on = t.on
    G, G2 = 0x5f6b76, 0x55606b
    on(CONCRETE).rbox((2.4, 0.2, 1.6), (0, 0.1, 0), 0.02)
    on(G2).rbox((1.6, 2.0, 0.8), (0, 1.2, 0), 0.02)
    on(0x3d4148).rbox((1.8, 0.08, 1.0), (0, 2.24, 0.02), 0.02)
    for s in (-1, 1):
        on(G).rbox((0.76, 1.84, 0.03), (s * 0.39, 1.22, 0.41), 0.008)
        on(CHROME).rbox((0.03, 0.2, 0.05), (s * 0.08, 1.2, 0.44), 0.006)
        for k in range(5):
            on(BLACK).rbox((0.44, 0.018, 0.01), (s * 0.39, 0.45 + k * 0.045, 0.428), 0)
        for y in (0.5, 1.9):
            on(CHROME).tube([(s * 0.775, y - 0.05, 0.42), (s * 0.775, y + 0.05, 0.42)], 0.016, seg=6)
        on(STEEL).tube([(s * 0.6, 0.2, -0.42), (s * 0.6, 1.5, -0.46), (s * 0.6, 1.6, -0.38)], 0.05, seg=6)
    on(YELLOW).face([(-0.62, 1.2, 0.43), (-0.16, 1.2, 0.43), (-0.39, 1.6, 0.43)], (0, 0, 1))
    on(BLACK).face([(-0.42, 1.38, 0.432), (-0.36, 1.38, 0.432), (-0.33, 1.52, 0.432), (-0.4, 1.42, 0.432)], (0, 0, 1))
    on(BLACK).face([(-0.4, 1.24, 0.432), (-0.38, 1.4, 0.432), (-0.42, 1.4, 0.432), (-0.44, 1.32, 0.432)], (0, 0, 1))
    for x in (0.22, 0.55):
        on(BLACK).rbox((0.24, 0.24, 0.02), (x, 1.68, 0.435), 0.006)
        on(WHITE).rbox((0.2, 0.2, 0.004), (x, 1.68, 0.447), 0)
        beam(on(RED), (x - 0.06, 1.62, 0.452), (x + 0.05, 1.74, 0.452), 0.01, 0.004)
    for k in range(5):
        on((RED, GREEN)[k % 2]).tube([(0.14 + k * 0.125, 1.42, 0.42), (0.14 + k * 0.125, 1.42, 0.45)], 0.03, seg=8)
    on(RED).tube([(0.39, 1.12, 0.42), (0.39, 1.12, 0.47)], 0.055, seg=10)
    beam(on(RED), (0.39, 1.12, 0.48), (0.39, 0.96, 0.48), 0.05, 0.03)
    return t.skins


def flood():
    """Flutlichtmast 11 m: Fuß mit Bolzen, konischer Mast, Traverse mit Scheinwerfer (Lichtfläche zeichnet das Spiel), Steigeisen."""
    t = Teile()
    on = t.on
    on(CONCRETE).rbox((0.9, 0.3, 0.9), (0, 0.1, 0), 0.02)
    on(STEEL).rbox((0.5, 0.05, 0.5), (0, 0.28, 0), 0)
    on(STEEL).tube([(0, 0.28, 0), (0, 10.9, 0)], lambda u: 0.17 - 0.08 * u, seg=9)
    on(PANEL).rbox((0.24, 0.6, 0.16), (0, 1.3, 0.17), 0.01)
    beam(on(STEEL), (-0.75, 10.85, 0), (0.75, 10.85, 0), 0.09, 0.09)
    on(DARK).rbox((1.15, 0.3, 0.52), (0, 11.15, 0), 0.05)
    for k in range(6):
        on(STEEL).rbox((0.03, 0.12, 0.46), (-0.45 + k * 0.18, 11.35, 0), 0)
    for s in (-1, 1):
        on(DARK).tube([(s * 0.72, 10.95, 0), (s * 0.72, 11.12, 0.12)], lambda u: 0.1 + 0.08 * u, seg=8)
    for k in range(14):
        on(STEEL).rbox((0.3, 0.025, 0.025), (0, 3.2 + k * 0.5, 0.0), 0)
    return t.skins


def pylon():
    """Zubehör eines Strommasts (22 m): Fachwerk zwischen den einfachen Stielen, Traversen, drei Isolatorketten, Fundamente, Warnschild."""
    t = Teile()
    on = t.on
    H = 22.0
    w = lambda y: 1.6 - 1.3 * (y + 1) / (H + 1)  # noqa: E731
    ys = [0, 4, 8, 11.5, 15, 18, 20.4, 22]
    for i, (y0, y1) in enumerate(zip(ys, ys[1:])):
        a, b = w(y0), w(y1)
        for s in (-1, 1):
            for d in (-1, 1):
                beam(on(0x7a8088), (s * a, y0, d * a), (s * b, y1, -d * b), 0.08, 0.08)
                beam(on(0x7a8088), (d * a, y0, s * a), (-d * b, y1, s * b), 0.08, 0.08)
    for sx in (-1, 1):
        for sz in (-1, 1):
            lathe(on(CONCRETE), [(0.42, -0.8), (0.36, 0.35), (0, 0.36)], sx * w(0), sz * w(0), 9)
    for s in (-1, 1):  # Traverse unterspannt
        beam(on(0x7a8088), (0, 20.6, s * 0.4), (0, 21.9, s * 4.4), 0.1, 0.1)
        for z in (1.4, 2.8):
            beam(on(0x7a8088), (0, 20.55 + 1.3 * (z - 0.4) / 4, s * z), (0, 21.95, s * (z + 0.6)), 0.06, 0.06)
    for z in (-4, 0, 4):  # Isolatorketten zu beiden Seiten
        for s in (-1, 1):
            prof = [(s * (0.15 + k * 0.13), 22 - 0.02 * k, z) for k in range(8)]
            on(PORC).tube(prof, 0.045, seg=5)
            for p in prof[1::2]:
                on(PORC).tube([(p[0] - 0.02, p[1], z), (p[0] + 0.02, p[1], z)], 0.12, seg=8)
    on(YELLOW).rbox((0.7, 0.5, 0.03), (0, 2.4, w(2.4)), 0)
    on(BLACK).rbox((0.08, 0.3, 0.04), (0, 2.4, w(2.4)), 0)
    return t.skins


MODELS = {
    'Turbinenhalle': (hall, 1400), 'Kesselhaus': (boiler, 1400), 'Kuehlturm': (cooling, 900), 'Werksschlot': (chimney, 650), 'Umspanner': (transformer, 5000), 'Oeltank': (oil_tank, 3200),
    'Werksleitstand': (control, 2500), 'Pforte': (guardhouse, 5000), 'Kohlehalde': (coal, 1800), 'Schaltanlage': (cabinet, 5000), 'Werksflutlicht': (flood, 2700), 'Strommast': (pylon, 1400),
}


def main():
    sc = scene()
    models = {}
    for name, (build, scale) in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': scale}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('PLANT_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'plant.bin'))
    print('PLANT', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
