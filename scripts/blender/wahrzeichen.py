"""Modelliert Fernsehturm, Riesenrad und Leuchtturm für die Nähe und schreibt src/world/sights.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/wahrzeichen.py
Maße wie in `landmarkSpots.ts`: Ursprung am Fuß, Vorderseite +z. Von weitem zeichnet `landmarks.ts` die einfache Fassung, deshalb
müssen die Umrisse übereinstimmen. Beim Riesenrad liegt der Ursprung von Rad und Lichtern in der Nabe, bei der Gondel im Aufhängepunkt.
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

BLACK, DARK, STEEL, CHROME, WHITE = 0x17181a, 0x3a3f46, 0x9aa2aa, 0xc9ced3, 0xe9e7e0
RED, CONCRETE, STONE = 0xb8281e, 0xb9b6ae, 0xa5a29a
WOOD, GLASS = 0x8a7a62, 0x26323e


def ring(r, y, n, a0=0.0):
    return [(r * math.cos(a0 + k / n * TAU), y, r * math.sin(a0 + k / n * TAU)) for k in range(n + 1)]


def railing(on, mat, r, y, n, h=1.0, thick=0.05, rails=2):
    """Rundes Geländer aus Pfosten und Holmen."""
    for k in range(n):
        a = k / n * TAU
        on(mat).tube([(r * math.cos(a), y, r * math.sin(a)), (r * math.cos(a), y + h, r * math.sin(a))], thick, seg=3, caps=False)
    for j in range(rails):
        on(mat).tube(ring(r, y + h * (j + 1) / rails, n), thick * 0.9, seg=3, caps=False)


# --- Fernsehturm -----------------------------------------------------------------------------------------------------------------

SHAFT = [(3.3, 0.4), (2.75, 14), (2.45, 40), (2.2, 80), (1.95, 134.5)]


def tower_foot():
    """Fuß des Fernsehturms: Sockel, sechs Strebpfeiler, Eingang mit Vordach und Schriftzug."""
    t = Teile()
    on = t.on
    lathe(on(0x8e8a80), [(4.9, 0), (4.9, 0.18), (4.6, 0.22), (4.6, 0.4), (3.2, 0.42)], seg=24)
    for k in range(6):  # Strebpfeiler
        a = k / 6 * TAU
        c, s = math.cos(a), math.sin(a)
        w = 0.36
        p = lambda r, y, d: (c * r - s * d, y, s * r + c * d)  # noqa: B023,E731
        prof = [(4.75, 0.1), (4.6, 2.4), (3.9, 9), (2.9, 16.5)]
        for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
            on(STONE).face([p(r0, y0, -w), p(r0, y0, w), p(r1, y1, w * 0.8), p(r1, y1, -w * 0.8)], (c, 0.2, s))
            for d in (-1, 1):
                on(STONE).face([p(r0, y0, d * w), p(2.2, y0, d * w), p(2.2, y1, d * w * 0.8), p(r1, y1, d * w * 0.8)], (-s * d, 0, c * d))
        on(0x8f8c84).face([p(4.77, 0.2, -0.1), p(4.77, 0.2, 0.1), p(4.63, 2.3, 0.1), p(4.63, 2.3, -0.1)], (c, 0, s))
    # Eingang
    on(DARK).rbox((3.0, 3.0, 1.5), (0, 1.9, 3.75), 0.05)
    for x in (-0.95, 0, 0.95):
        on(GLASS).rbox((0.84, 2.3, 0.04), (x, 1.62, 4.51), 0)
        on(CHROME).rbox((0.04, 0.9, 0.06), (x + (0.3 if x <= 0 else -0.3), 1.5, 4.55), 0)
        on(CHROME).rbox((0.88, 0.05, 0.05), (x, 2.8, 4.52), 0)
    on(WHITE).rbox((3.8, 0.22, 2.2), (0, 3.45, 4.5), 0.06)
    on('licht').rbox((3.2, 0.03, 0.2), (0, 3.33, 4.9), 0)
    on(0x1f4e8c).rbox((3.2, 0.62, 0.1), (0, 3.9, 5.35), 0.03)
    t.text(WHITE, front(5.41), 'FERNSEHTURM', 0, 3.76, 0.36)
    for x in (-1.5, 1.5):
        on(CHROME).tube([(x, 3.55, 5.4), (x * 0.9, 5.4, 3.2)], 0.035, seg=5)
    return t.skins


def tv_tower():
    """Ab Schaft: Schalungsringe, Kanzel mit Fensterstreben und Aussichtsdeck, Richtfunk, Antennenmast bis 214 m."""
    t = Teile()
    on = t.on
    shaft = SHAFT
    lathe(on(CONCRETE), shaft, seg=20)

    def rad(y):
        for (r0, y0), (r1, y1) in zip(shaft, shaft[1:]):
            if y <= y1:
                return r0 + (r1 - r0) * (y - y0) / (y1 - y0)
        return shaft[-1][0]
    for k in range(9):  # Schalungsringe und Lüftungsschlitze
        y = 20 + k * 12.6
        lathe(on(0xa09d95), [(rad(y) + 0.01, y - 0.14), (rad(y) + 0.09, y - 0.08), (rad(y) + 0.09, y + 0.08), (rad(y) + 0.01, y + 0.14)], seg=20)
        a = 1.2 + k * 0.9
        c, s = math.cos(a), math.sin(a)
        beam(on(DARK), (c * rad(y + 5), y + 4.4, s * rad(y + 5)), (c * rad(y + 6), y + 6.2, s * rad(y + 6)), 0.5, 0.16)
    # Kanzel: Kelch mit Rippen, Aussichtsband, Technikgeschoss
    lathe(on(STEEL), [(1.95, 133.5), (2.6, 134.2), (4.2, 136), (6.6, 138.6), (8.6, 141)], seg=30)
    for k in range(15):
        a = k / 15 * TAU
        c, s = math.cos(a), math.sin(a)
        on(CHROME).tube([(2.7 * c, 134.1, 2.7 * s), (4.3 * c, 135.95, 4.3 * s), (6.7 * c, 138.55, 6.7 * s), (8.7 * c, 140.95, 8.7 * s)], 0.1, seg=3, caps=False)
    lathe(on(WHITE), [(8.6, 141), (9.35, 141.15), (9.4, 141.5), (9.35, 141.95), (9.0, 142)], seg=36)
    for k in range(30):
        a = k / 30 * TAU
        c, s = math.cos(a), math.sin(a)
        beam(on(DARK), (9.06 * c, 142, 9.06 * s), (9.06 * c, 146, 9.06 * s), 0.12, 0.12)
    for y in (143.3, 144.7):
        on(DARK).tube(ring(9.05, y, 30), 0.06, seg=3, caps=False)
    lathe(on(WHITE), [(9.0, 146), (9.35, 146.05), (9.4, 146.5), (9.35, 147), (8.4, 147.05)], seg=36)
    lathe(on(0x82898f), [(8.4, 147.05), (7.4, 147.1)], seg=30)
    railing(on, CHROME, 9.15, 147, 24, 1.3, 0.06, 2)
    lathe(on(STEEL), [(7.4, 147.1), (7.2, 149.6), (6.6, 150.2), (4.0, 152), (3.2, 152.2)], seg=30)
    for k in range(20):
        a = k / 20 * TAU
        c, s = math.cos(a), math.sin(a)
        beam(on(GLASS), (7.34 * c, 147.7, 7.34 * s), (7.25 * c, 149.2, 7.25 * s), 1.4, 0.1) if k % 2 else None
    lathe(on(CONCRETE), [(3.2, 152), (2.9, 155), (2.2, 160)], seg=18)
    for y, r in ((153.4, 3.9), (156.6, 3.4)):  # Richtfunkbühnen
        lathe(on(DARK), [(2.4, y - 0.1), (r, y - 0.1), (r, y + 0.1), (2.4, y + 0.12)], seg=18)
        railing(on, STEEL, r - 0.05, y + 0.1, 12, 1.0, 0.045)
        for k in range(5):
            a = k / 5 * TAU + y
            c, s = math.cos(a), math.sin(a)
            on(WHITE).tube([(c * (r - 0.5), y + 1.1, s * (r - 0.5)), (c * (r + 0.05), y + 1.1, s * (r + 0.05))], lambda u: 0.35 + 0.35 * u, seg=8)
            on(CHROME).tube([(c * (r + 0.05), y + 1.1, s * (r + 0.05)), (c * (r + 0.07), y + 1.1, s * (r + 0.07))], 0.6, seg=8)
    # Antennenmast: rot und weiß, mit Bühnen und Dipolfeldern
    for k in range(9):
        y, r = 160 + k * 6, 1.25 - k * 0.12
        lathe(on(WHITE if k % 2 else RED), [(r, y), (r - 0.1, y + 6)], seg=10)
        lathe(on(DARK), [(r + 0.02, y - 0.1), (r + 0.3, y - 0.05), (r + 0.3, y + 0.08), (r - 0.05, y + 0.1)], seg=10)
        if k in (1, 3, 5):
            for q in range(4):
                a = q / 4 * TAU
                c, s = math.cos(a), math.sin(a)
                for j in range(3):
                    beam(on(0xd8d6ce), (c * (r + 0.22), y + 0.7 + j * 1.75, s * (r + 0.22)), (c * (r + 0.22), y + 2.1 + j * 1.75, s * (r + 0.22)), 0.5, 0.12)
    return t.skins


# --- Riesenrad --------------------------------------------------------------------------------------------------------------------

HUB, R = 22.5, 19.0


def ferris_stand():
    """Gestell: Bohlenpodest mit Stufen und Geländern, vier Rohrstützen mit Verbänden, Antrieb, Einstieg, Kasse mit Markise, Leuchtschild."""
    t = Teile()
    on = t.on
    for k in range(18):
        on(WOOD if k % 3 else 0x7e6e56).rbox((22, 0.06, 0.48), (0, 0.32, -4.25 + k * 0.5), 0)
    on(0x5e523f).rbox((21.8, 1.4, 8.8), (0, -0.42, 0), 0)
    on(0xcfc3a8).rbox((22.1, 0.14, 0.08), (0, 0.27, 4.52), 0)
    for s in (-1, 1):
        for x in (-9, 9):
            on(WHITE).tube([(x, 0.3, s * 3.4), (x * 0.03, HUB, s * 1.72)], lambda u: 0.4 - 0.1 * u, seg=10)
            lathe(on(STONE), [(0.95, -0.8), (0.9, 0.62), (0.6, 0.7)], x, s * 3.4, 12)
            for q in range(6):
                a = q / 6 * TAU
                on(CHROME).rbox((0.09, 0.09, 0.09), (x + 0.7 * math.cos(a), 0.72, s * 3.4 + 0.7 * math.sin(a)), 0)
        w = lambda y: 9 * (1 - (y - 0.3) / (HUB - 0.3))  # noqa: E731
        z = lambda y: s * (3.4 - 1.68 * (y - 0.3) / (HUB - 0.3))  # noqa: B023,E731
        ys = (6.0, 11.5, 16.5)
        for y in ys:
            on(WHITE).tube([(-w(y), y, z(y)), (w(y), y, z(y))], 0.17, seg=7)
        for y0, y1 in zip(ys, ys[1:]):
            for d in (-1, 1):
                on(STEEL).tube([(d * w(y0), y0, z(y0)), (-d * w(y1), y1, z(y1))], 0.07, seg=5)
        on(RED).tube([(0, HUB, s * 1.95), (0, HUB, s * 2.3)], 0.95, seg=16)
        on(CHROME).tube([(0, HUB, s * 2.3), (0, HUB, s * 2.36)], 0.5, seg=14)
        for q in range(8):
            a = q / 8 * TAU
            on(CHROME).tube([(0.74 * math.cos(a), HUB + 0.74 * math.sin(a), s * 2.3), (0.74 * math.cos(a), HUB + 0.74 * math.sin(a), s * 2.36)], 0.07, seg=6)
    on(STEEL).tube([(0, HUB, -2.0), (0, HUB, 2.0)], 0.34, seg=12)
    # Antrieb: Reibräder am unteren Radkranz, Motorkasten
    for s in (-1, 1):
        for x in (-2.6, 2.6):
            on(BLACK).tube([(x, 3.05, s * 1.62), (x, 3.05, s * 1.9)], 0.42, seg=14)
            on(CHROME).tube([(x, 3.05, s * 1.9), (x, 3.05, s * 1.94)], 0.2, seg=10)
            beam(on(0xe0a21f), (x, 0.3, s * 2.2), (x, 3.1, s * 1.98), 0.2, 0.14)
    on(0x3f6a8a).rbox((1.8, 1.2, 0.9), (-4.6, 0.95, -2.9), 0.05)
    for k in range(5):
        on(BLACK).rbox((1.2, 0.05, 0.02), (-4.6, 0.7 + k * 0.12, -2.44), 0)
    # Einstieg: erhöhte Rampe, Geländer, Wartegasse
    on(0x4a4d52).rbox((3.6, 0.16, 2.2), (0, 0.42, 0), 0.02)
    on(0xe6b21a).rbox((3.6, 0.01, 0.12), (0, 0.505, 1.02), 0)
    for x0, x1, z0 in ((-10.6, -2.4, 4.3), (2.4, 6.4, 4.3), (-10.6, -2.4, 2.9)):
        n = round((x1 - x0) / 1.35)
        for k in range(n + 1):
            x = x0 + (x1 - x0) * k / n
            on(STEEL).tube([(x, 0.34, z0), (x, 1.36, z0)], 0.035, seg=6)
        for y in (0.7, 1.02, 1.36):
            on(STEEL).tube([(x0, y, z0), (x1, y, z0)], 0.03, seg=6)
    for k in range(3):
        on(0x7e6e56).rbox((4.4, 0.14, 0.34), (0, 0.2 - k * 0.13, 4.7 + k * 0.32), 0)
    # Kasse
    on(0xd9c9a0).rbox((3.0, 3.7, 2.2), (8.6, 0.95, 5.9), 0.05)
    on(0x9a3a2a).rbox((3.06, 0.9, 2.26), (8.6, 0.7, 5.9), 0.03)
    on(WHITE).rbox((3.08, 0.08, 2.28), (8.6, 1.17, 5.9), 0.01)
    on(RED).rbox((3.5, 0.2, 2.7), (8.6, 2.9, 5.9), 0.05)
    on(GLASS).rbox((1.8, 0.95, 0.04), (8.6, 1.85, 7.01), 0)
    for x in (-0.92, 0, 0.92):
        on(WHITE).rbox((0.07, 1.0, 0.07), (8.6 + x, 1.85, 7.03), 0)
    on(WHITE).rbox((2.1, 0.06, 0.36), (8.6, 1.33, 7.14), 0.01)
    for k in range(9):  # Markise
        x = 8.6 - 1.4 + k * 0.35
        on(RED if k % 2 else WHITE).face([(x - 0.175, 2.78, 7.0), (x + 0.175, 2.78, 7.0), (x + 0.175, 2.42, 7.75), (x - 0.175, 2.42, 7.75)], (0, 1, 1))
        on(RED if k % 2 else WHITE).face([(x - 0.175, 2.78, 6.99), (x + 0.175, 2.78, 6.99), (x + 0.175, 2.41, 7.74), (x - 0.175, 2.41, 7.74)], (0, -1, -1))
        on(RED if k % 2 else WHITE).face([(x - 0.175, 2.42, 7.75), (x + 0.175, 2.42, 7.75), (x + 0.1, 2.25, 7.76), (x - 0.1, 2.25, 7.76)], (0, 0, 1))
    on(0x7a2a1e).rbox((0.9, 2.0, 0.05), (7.08, 1.1, 5.6), 0)
    on(WHITE).rbox((2.2, 0.5, 0.1), (8.6, 3.3, 7.1), 0.03)
    t.text(RED, front(7.16), 'KASSE', 8.6, 3.18, 0.34)
    # Leuchtschild über dem Einstieg
    for x in (-3.4, 3.4):
        on(WHITE).tube([(x, 0.3, 4.6), (x, 4.6, 4.6)], 0.11, seg=8)
        on('licht').ellipsoid((x, 4.75, 4.6), (0.2, 0.2, 0.2), 10, 6)
    on(0x1f3f7a).rbox((6.9, 0.95, 0.14), (0, 3.95, 4.6), 0.06)
    on(0xe0b040).rbox((7.0, 0.07, 0.2), (0, 4.46, 4.6), 0.02)
    on(0xe0b040).rbox((7.0, 0.07, 0.2), (0, 3.44, 4.6), 0.02)
    t.text('licht', front(4.68), 'RIESENRAD', 0, 3.7, 0.62)
    return t.skins


def ferris_wheel():
    """Rad in der x-y-Ebene: je Seite zwei Kränze mit Streben, 16 Seile, Nabenstern; Querachsen für 16 Gondeln."""
    t = Teile()
    on = t.on
    n = 48
    P = lambda r, a, z: (r * math.cos(a), r * math.sin(a), z)  # noqa: E731
    for z in (-1.35, 1.35):
        for r, w, m in ((R, 0.15, WHITE), (R - 1.5, 0.1, WHITE)):
            on(m).tube([P(r, k / n * TAU, z) for k in range(n + 1)], w, seg=6, caps=False)
        for k in range(n):
            a, b = k / n * TAU, (k + 0.5) / n * TAU
            on(STEEL).tube([P(R, a, z), P(R - 1.5, b, z)], 0.05, seg=3)
            on(STEEL).tube([P(R - 1.5, b, z), P(R, (k + 1) / n * TAU, z)], 0.05, seg=3)
        for k in range(16):
            a = k / 16 * TAU
            on(STEEL).tube([P(1.0, a, z * 1.1), P(R - 1.5, a, z)], 0.06, seg=5)
            b = a + TAU / 32
            on(STEEL).tube([P(1.0, b, z * 1.1), P(R - 1.5, b, z)], 0.03, seg=3)
        on(RED).tube([(0, 0, z * 1.02), (0, 0, z * 1.2)], 1.25, seg=20)
        on(WHITE).tube([(0, 0, z * 1.2), (0, 0, z * 1.23)], 0.8, seg=16)
        on(WHITE).tube([P(10, k / 32 * TAU, z) for k in range(33)], 0.06, seg=4, caps=False)
    on(RED).tube([(0, 0, -1.4), (0, 0, 1.4)], 0.62, seg=14)
    for k in range(16):
        a = k / 16 * TAU
        on(CHROME).tube([P(R, a, -1.45), P(R, a, 1.45)], 0.09, seg=6)
        on(STEEL).tube([P(R - 1.5, a, -1.35), P(R - 1.5, a, 1.35)], 0.05, seg=4)
        on(STEEL).tube([P(R - 1.5, a + TAU / 32, -1.35), P(R, a + TAU / 32, 1.35)], 0.04, seg=3)
    return t.skins


def ferris_bulbs():
    """Glühlampen auf beiden Radseiten: bunter Kranz, warmweiße Speichen, Stern um die Nabe."""
    t = Teile()
    on = t.on
    WARM, PINK, BLUE = 0xffd9a0, 0xff6a8a, 0x7ac8ff
    for s in (-1, 1):
        for k in range(96):
            a = k / 96 * TAU
            on((WARM, PINK, BLUE)[k % 3]).rbox((0.24, 0.24, 0.16), (R * math.cos(a), R * math.sin(a), s * 1.55), 0)
        for k in range(16):
            a = k / 16 * TAU
            for q in range(9):
                r = 2.4 + q * 1.75
                on(WARM if q % 2 else (PINK if k % 2 else BLUE)).rbox((0.17, 0.17, 0.12), (r * math.cos(a), r * math.sin(a), s * 1.47), 0)
        for k in range(10):
            a = k / 10 * TAU
            on(WARM).rbox((0.17, 0.17, 0.1), (1.05 * math.cos(a), 1.05 * math.sin(a), s * 1.68), 0)
    return t.skins


def gondola():
    """Gondel, Aufhängung bei y = 0: Bügel, gewölbtes Dach, Fenster rundum, Brüstung mit Zierstreifen, Sitzbänke. Weiß nimmt die Gondelfarbe an."""
    t = Teile()
    on = t.on
    W = 0xffffff
    on(0x6a6e74).tube([(0, 0, -0.95), (0, 0, 0.95)], 0.12, seg=6)
    for z in (-0.88, 0.88):
        on(0xb0b4b8).tube([(0, 0, z), (0, -0.3, z), (0.0, -0.5, z * 0.8)], 0.05, seg=4)
    rows = []
    for y, k in ((-0.72, 1.0), (-0.6, 0.94), (-0.5, 0.72), (-0.44, 0.34), (-0.43, 0.02)):
        rows.append([(1.02 * k * x, y, 0.94 * k * z) for x, z in ((-1, -0.72), (-0.76, -1), (0.76, -1), (1, -0.72), (1, 0.72), (0.76, 1), (-0.76, 1), (-1, 0.72), (-1, -0.72))])
    on(W).grid(rows, lambda p: (p[0] * 0.5, 1.0 + (p[1] + 0.5) * -1, p[2] * 0.5))
    on(0x8a8e92).rbox((1.9, 0.05, 1.74), (0, -0.74, 0), 0)
    on(W).rbox((1.8, 0.78, 1.64), (0, -2.12, 0), 0.09)
    on(0xd8d8d8).rbox((1.84, 0.07, 1.68), (0, -1.74, 0), 0)
    on(0x505458).rbox((1.6, 0.1, 1.44), (0, -2.53, 0), 0)
    for s in (-1, 1):
        on(0xbdbdbd).rbox((1.4, 0.12, 0.01), (0, -2.05, s * 0.825), 0)
        on(0xbdbdbd).rbox((0.01, 0.12, 1.2), (s * 0.905, -2.05, 0), 0)
        for r in (-1, 1):
            on(W).rbox((0.09, 1.0, 0.09), (s * 0.83, -1.24, r * 0.75), 0)
        on(W).rbox((0.06, 1.0, 0.06), (0, -1.24, s * 0.76), 0)
        on(0x2c3640).rbox((1.6, 0.52, 0.02), (0, -1.04, s * 0.74), 0)
        on(0x2c3640).rbox((0.02, 0.52, 1.44), (s * 0.82, -1.04, 0), 0)
    return t.skins


# --- Leuchtturm --------------------------------------------------------------------------------------------------------------------

DECK, LIGHT, ROCK = 1.0, 25.5, 7.5


def lighthouse():
    """Turm auf Felsen: Granitsockel mit Fugen, gestrichene Bänder, Tür mit Treppe, Fenster mit Gewänden, Galerie auf Konsolen, Laterne mit Kuppel, Wärterhaus."""
    t = Teile()
    on = t.on
    rnd = random.Random(17)
    n = 26
    rows = []
    for y, r in ((-4.0, ROCK), (-1.6, ROCK * 0.97), (-0.2, ROCK * 0.9), (0.6, ROCK * 0.82), (DECK, ROCK * 0.72)):
        o = [1 + rnd.uniform(-0.05, 0.05) for _ in range(n)]
        rows.append([(r * o[k % n] * math.cos(k / n * TAU), y + (rnd.uniform(-0.15, 0.15) if -3 < y < DECK and k < n else 0), r * o[k % n] * math.sin(k / n * TAU)) for k in range(n + 1)])
        rows[-1][-1] = rows[-1][0]
    on(0x6f6a62).grid(rows, lambda p: (p[0], 2.5, p[2]))
    on(0x8a857a).face(rows[-1][:-1], (0, 1, 0))
    for k in range(20):  # Felsblöcke in der Brandung
        a = k / 20 * TAU + rnd.uniform(-0.1, 0.1)
        r = ROCK * rnd.uniform(0.86, 0.99)
        q = rnd.uniform(0.7, 1.35)
        m = (0x7c766c, 0x5f5b54, 0x6a665c)[k % 3]
        beam(on(m), (r * math.cos(a), -1.6, r * math.sin(a)), (r * math.cos(a) + rnd.uniform(-0.5, 0.5), -0.3 + rnd.uniform(-0.3, 0.6), r * math.sin(a) + rnd.uniform(-0.5, 0.5)), 1.3 * q, 1.1 * q)
    H = LIGHT - DECK - 2.4
    rad = lambda y: 2.7 - 1.2 * (y - DECK) / H  # noqa: E731
    lathe(on(0x8f8b82), [(3.15, DECK - 0.1), (3.1, DECK + 0.5), (2.95, DECK + 0.6), (2.9, DECK + 1.3), (2.68, DECK + 1.4)], seg=26)
    for k in range(5):
        y0, y1 = DECK + k * H / 5, DECK + (k + 1) * H / 5
        m = RED if k % 2 else WHITE
        lathe(on(m), [(rad(y0), y0), (rad(y1), y1)], seg=26)
        lathe(on(WHITE if k % 2 else RED), [(rad(y1) + 0.0, y1 - 0.06), (rad(y1) + 0.05, y1 - 0.03), (rad(y1) + 0.05, y1 + 0.03), (rad(y1), y1 + 0.06)], seg=26) if k < 4 else None
    # Eingang mit Granitgewände, Vordach und Stufen
    on(0x8f8b82).rbox((1.7, 2.7, 0.7), (0, DECK + 1.35, 2.72), 0.05)
    on(0x2f5a72).rbox((1.05, 2.05, 0.08), (0, DECK + 1.35, 3.08), 0.02)
    for y in (0.95, 1.75):
        on(0x244858).rbox((0.8, 0.55, 0.02), (0, DECK + y, 3.13), 0.01)
    on(0xc9a227).ellipsoid((0.38, DECK + 1.3, 3.16), (0.05, 0.05, 0.05), 7, 5)
    on(DARK).rbox((1.9, 0.1, 1.0), (0, DECK + 2.75, 3.0), 0.02)
    for k in range(2):
        on(0x9a958a).rbox((1.9 + k * 0.5, 0.17, 0.4), (0, DECK + 0.25 - k * 0.17, 3.3 + k * 0.38), 0.02)
    for y, a in ((DECK + 5.4, 1.571), (DECK + 10.2, 0.9), (DECK + 15.0, 1.571), (DECK + 8.0, 4.4), (DECK + 13.0, 3.6)):  # Fenster
        c, s = math.cos(a), math.sin(a)
        r = rad(y)
        p = lambda d, h, o: (c * (r + o) - s * d, y + h, s * (r + o) + c * d)  # noqa: B023,E731
        beam(on(WHITE), p(0, -0.75, -0.02), p(0, 0.75, -0.08), 0.95, 0.3)
        beam(on(GLASS), p(0, -0.55, 0.14), p(0, 0.55, 0.08), 0.62, 0.05)
        beam(on(WHITE), p(0, -0.55, 0.17), p(0, 0.55, 0.11), 0.06, 0.04)
        beam(on(0x8f8b82), p(-0.6, -0.8, 0.12), p(0.6, -0.8, 0.12), 0.14, 0.3)
    # Galerie mit Konsolen
    g = LIGHT - 2.4
    for k in range(13):
        a = k / 13 * TAU
        c, s = math.cos(a), math.sin(a)
        on(DARK).face([(c * 1.45 - s * 0.05, g, s * 1.45 + c * 0.05), (c * 2.2 - s * 0.05, g, s * 2.2 + c * 0.05), (c * 1.5 - s * 0.05, g - 0.9, s * 1.5 + c * 0.05)], (-s, 0, c))
        on(DARK).face([(c * 1.45 + s * 0.05, g, s * 1.45 - c * 0.05), (c * 2.2 + s * 0.05, g, s * 2.2 - c * 0.05), (c * 1.5 + s * 0.05, g - 0.9, s * 1.5 - c * 0.05)], (s, 0, -c))
        on(DARK).face([(c * 2.2 - s * 0.05, g, s * 2.2 + c * 0.05), (c * 2.2 + s * 0.05, g, s * 2.2 - c * 0.05), (c * 1.5 + s * 0.05, g - 0.9, s * 1.5 - c * 0.05), (c * 1.5 - s * 0.05, g - 0.9, s * 1.5 + c * 0.05)], (c, -1, s))
    lathe(on(DARK), [(1.4, g), (2.32, g), (2.36, g + 0.1), (2.36, g + 0.26), (2.28, g + 0.35), (1.2, g + 0.36)], seg=26)
    railing(on, WHITE, 2.24, g + 0.35, 18, 1.05, 0.032, 3)
    # Laterne: Sockel, Sprossen, Kuppel mit Wetterfahne
    lathe(on(RED), [(1.55, g + 0.35), (1.55, g + 0.85), (1.45, g + 0.9), (1.2, g + 0.9)], seg=20)
    top = LIGHT + 1.15
    m = 10
    for k in range(m):
        a, b = k / m * TAU, (k + 1) / m * TAU
        A, B = (1.42 * math.cos(a), 1.42 * math.sin(a)), (1.42 * math.cos(b), 1.42 * math.sin(b))
        beam(on(DARK), (A[0], g + 0.85, A[1]), (A[0], top, A[1]), 0.08, 0.08)
        ym = (g + 0.9 + top) / 2
        on(DARK).tube([(A[0], g + 0.9, A[1]), (B[0], ym, B[1])], 0.022, seg=4)
        on(DARK).tube([(B[0], ym, B[1]), (A[0], top, A[1])], 0.022, seg=4)
        on(DARK).tube([(A[0], ym, A[1]), (B[0], ym, B[1])], 0.025, seg=4)
    lathe(on(DARK), [(1.3, top - 0.05), (1.62, top), (1.62, top + 0.2), (1.5, top + 0.26)], seg=20)
    lathe(on(RED), [(1.52, top + 0.24), (1.42, top + 0.62), (1.1, top + 1.02), (0.6, top + 1.3), (0.24, top + 1.42), (0.2, top + 1.6)], seg=20)
    on(0xc9a227).ellipsoid((0, top + 1.75, 0), (0.24, 0.24, 0.24), 12, 8)
    on(DARK).tube([(0, top + 1.9, 0), (0, top + 3.1, 0)], 0.03, seg=5)
    beam(on(0xc9a227), (-0.45, top + 2.4, 0), (0.5, top + 2.4, 0), 0.03, 0.03)
    on(0xc9a227).face([(-0.45, top + 2.3, 0.01), (-0.75, top + 2.55, 0.01), (-0.75, top + 2.25, 0.01)], (0, 0, 1))
    on(0xc9a227).face([(-0.45, top + 2.3, -0.01), (-0.75, top + 2.55, -0.01), (-0.75, top + 2.25, -0.01)], (0, 0, -1))
    # Wärterhaus auf dem Felsen
    x0, z0 = -3.9, -0.6
    on(WHITE).rbox((1.9, 2.2, 2.6), (x0, DECK + 1.0, z0), 0.03)
    for s in (-1, 1):
        on(0x9a3a2a).face([(x0 - 1.15, DECK + 2.0, z0 + s * 1.5), (x0 + 1.15, DECK + 2.0, z0 + s * 1.5), (x0 + 1.15, DECK + 2.95, z0), (x0 - 1.15, DECK + 2.95, z0)], (0, 1, s))
        on(0x7a2e22).face([(x0 - 1.15, DECK + 1.95, z0 + s * 1.5), (x0 + 1.15, DECK + 1.95, z0 + s * 1.5), (x0 + 1.15, DECK + 2.9, z0), (x0 - 1.15, DECK + 2.9, z0)], (0, -1, -s))
        on(WHITE).face([(x0 + s * 0.95, DECK + 2.05, z0 - 1.3), (x0 + s * 0.95, DECK + 2.05, z0 + 1.3), (x0 + s * 0.95, DECK + 2.88, z0)], (s, 0, 0))
    on(GLASS).rbox((0.9, 0.7, 0.06), (x0, DECK + 1.2, z0 + 1.31), 0)
    for y in (0.82, 1.58):
        on(0x2f5a72).rbox((1.05, 0.08, 0.1), (x0, DECK + y, z0 + 1.32), 0)
    on(0x7a6a58).rbox((0.4, 1.0, 0.4), (x0 - 0.5, DECK + 2.9, z0 - 0.6), 0.02)
    # Steigleiter und Geländer zum Anleger
    for x in (-0.3, 0.3):
        on(STEEL).tube([(x + 1.5, DECK + 0.9, 5.25), (x + 1.5, DECK - 0.1, 5.6), (x + 1.5, -1.6, 7.3)], 0.04, seg=5)
    for k in range(8):
        u = k / 7
        on(STEEL).tube([(1.2, DECK - 0.15 - u * 2.2, 5.65 + u * 1.5), (1.8, DECK - 0.15 - u * 2.2, 5.65 + u * 1.5)], 0.03, seg=4)
    for k in range(9):
        a = 1.9 + k * 0.42
        c, s = math.cos(a), math.sin(a)
        on(STEEL).tube([(5.1 * c, DECK - 0.1, 5.1 * s), (5.1 * c, DECK + 0.95, 5.1 * s)], 0.035, seg=5)
    for y in (0.5, 0.95):
        on(STEEL).tube([(5.1 * math.cos(1.9 + k * 0.21), DECK + y, 5.1 * math.sin(1.9 + k * 0.21)) for k in range(17)], 0.028, seg=4)
    return t.skins


def lens():
    """Fresnel-Linse der Laterne: gestufte Ringe (leuchtet im Spiel über das eigene Material)."""
    t = Teile()
    y = LIGHT - 1.5
    prof = [(0.35, y), (0.62, y + 0.12)]
    for k in range(9):
        r = 0.62 + 0.34 * math.sin((k + 0.5) / 9 * math.pi)
        yy = y + 0.15 + k * 0.235
        prof += [(r - 0.06, yy), (r + 0.05, yy + 0.1), (r - 0.06, yy + 0.2)]
    prof += [(0.35, y + 2.4)]
    lathe(t.on('licht'), prof, seg=14)
    return t.skins


MODELS = {
    'Fernsehturm-Fuss': (tower_foot, 1850),     'Fernsehturm': (tv_tower, 150), 'Riesenrad-Gestell': (ferris_stand, 1300), 'Riesenrad': (ferris_wheel, 1600), 'Radlichter': (ferris_bulbs, 1600), 'Gondel': (gondola, 5000),
    'Leuchtturm': (lighthouse, 1000), 'Leuchtlinse': (lens, 1000),
}


def main():
    sc = scene()
    models = {}
    for name, (build, scale) in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': scale}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('SIGHTS_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'sights.bin'))
    print('SIGHTS', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
