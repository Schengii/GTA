"""Modelliert die Ausstattung der Gehwege und Fahrbahnränder und schreibt src/world/walk.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/gehweg.py
Maße in Metern, Boden bei y = 0, Vorderseite (zur Straße) +z, Länge entlang x. Farben über `d()` dunkel (`PROP_BOOST`).
Gesetzt in `world/walkways.ts` (Baumscheiben, Möbel) und `world/roadMarks.ts` (Abläufe, Kanaldeckel).
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import hof  # noqa: E402
from autos import TAU  # noqa: E402
from karosserie import Teile  # noqa: E402
from markt import d, dome, write  # noqa: E402
from moebel import lathe  # noqa: E402

IRON, DARK, STEEL, BLACK = d(0x33373b), d(0x3f454b), d(0xaab0b6), d(0x17191b)
WHITE, YELLOW, GOLD = d(0xeeeae0), d(0xf0c020), d(0xc89a30)
WOODS = [d(c) for c in (0xa87a4c, 0x9a6c40, 0xb58858, 0x8c6038)]


def flat(skin, pts, y):
    skin.face([(x, y, z) for x, z in pts], (0, 1, 0))


def ring_top(skin, r0, r1, y, seg=16, a0=0.0, a1=TAU):
    for k in range(seg):
        a, b = a0 + (a1 - a0) * k / seg, a0 + (a1 - a0) * (k + 1) / seg
        flat(skin, [(r0 * math.cos(a), r0 * math.sin(a)), (r1 * math.cos(a), r1 * math.sin(a)), (r1 * math.cos(b), r1 * math.sin(b)), (r0 * math.cos(b), r0 * math.sin(b))], y)


def tree_grate(guard):
    """Gusseiserne Baumscheibe 1,5 × 1,5 m: Rahmen, Ringe und Stege über dunkler Erde; auf Wunsch mit Schutzgitter um den Stamm."""
    t = Teile()
    on = t.on
    h = 0.75
    flat(on(d(0x2e241a)), [(-h, -h), (h, -h), (h, h), (-h, h)], 0.006)
    for a, b in (((-h, -h), (h, -h + 0.07)), ((-h, h - 0.07), (h, h)), ((-h, -h), (-h + 0.07, h)), ((h - 0.07, -h), (h, h))):
        flat(on(IRON), [a, (b[0], a[1]), b, (a[0], b[1])], 0.022)
    for r0, r1 in ((0.27, 0.32), (0.39, 0.43), (0.5, 0.54), (0.61, 0.65)):
        ring_top(on(IRON), r0, r1, 0.02, 20)
    for k in range(16):
        a = (k + 0.5) / 16 * TAU
        c, s, w = math.cos(a), math.sin(a), 0.014
        end = min((h - 0.04) / max(abs(c), abs(s)), 0.98)
        flat(on(IRON), [(0.3 * c - w * s, 0.3 * s + w * c), (0.3 * c + w * s, 0.3 * s - w * c), (end * c + w * s, end * s - w * c), (end * c - w * s, end * s + w * c)], 0.018)
    if guard:
        n = 10
        for k in range(n):
            a = k / n * TAU
            c, s = math.cos(a), math.sin(a)
            on(d(0x2a4038)).tube([(0.36 * c, 0.02, 0.36 * s), (0.36 * c, 1.15, 0.36 * s), (0.45 * c, 1.36, 0.45 * s)], 0.011, seg=4, caps=False)
        for y, r in ((0.35, 0.36), (1.1, 0.36)):
            on(d(0x2a4038)).tube([(r * math.cos(k / n * TAU), y, r * math.sin(k / n * TAU)) for k in range(n + 1)], 0.014, seg=4, caps=False)
    return t.skins


def manhole():
    """Kanaldeckel Ø 0,66 m: Rahmen, Noppenring, Betonfüllung."""
    t = Teile()
    on = t.on
    ring_top(on(d(0x55585c)), 0.0, 0.2, 0.012, 14)
    ring_top(on(IRON), 0.2, 0.29, 0.013, 14)
    ring_top(on(BLACK), 0.29, 0.305, 0.008, 14)
    ring_top(on(d(0x4a4e52)), 0.305, 0.34, 0.014, 14)
    for k in range(8):
        a = k / 8 * TAU
        c, s = 0.245 * math.cos(a), 0.245 * math.sin(a)
        flat(on(BLACK), [(c - 0.025, s - 0.025), (c + 0.025, s - 0.025), (c + 0.025, s + 0.025), (c - 0.025, s + 0.025)], 0.0145)
    for x, z in ((-0.1, 0), (0.1, 0), (0, 0.1), (0, -0.1)):
        flat(on(d(0x6e7276)), [(x - 0.03, z - 0.03), (x + 0.03, z - 0.03), (x + 0.03, z + 0.03), (x - 0.03, z + 0.03)], 0.0135)
    return t.skins


def gully():
    """Straßenablauf 0,75 × 0,45 m: Gussrahmen mit schrägen Schlitzen."""
    t = Teile()
    on = t.on
    flat(on(BLACK), [(-0.36, -0.21), (0.36, -0.21), (0.36, 0.21), (-0.36, 0.21)], 0.004)
    f = d(0x4e5256)
    for x0, x1, z0, z1 in ((-0.375, 0.375, -0.225, -0.18), (-0.375, 0.375, 0.18, 0.225), (-0.375, -0.33, -0.18, 0.18), (0.33, 0.375, -0.18, 0.18), (-0.33, 0.33, -0.018, 0.018)):
        flat(on(f), [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], 0.014)
    for k in range(9):
        x = -0.29 + k * 0.0725
        for z0, z1 in ((-0.18, -0.018), (0.018, 0.18)):
            flat(on(IRON), [(x - 0.018, z0), (x + 0.018, z0), (x + 0.018, z1), (x - 0.018, z1)], 0.012)
    return t.skins


def city_map():
    """Stadtplan-Stele 1,15 m breit: beidseitig Karte mit Straßen, Park, Fluss und Standort, Kopfleiste, Dach."""
    t = Teile()
    on = t.on
    G = d(0x2f3a40)
    for x in (-0.55, 0.55):
        on(G).tube([(x, 0.0, 0), (x, 2.18, 0)], 0.035, seg=8)
        on(G).rbox((0.16, 0.02, 0.16), (x, 0.01, 0), 0.004)
    on(G).rbox((1.06, 1.5, 0.07), (0, 1.4, 0), 0.012)
    prof = [(-0.13, 2.2), (0, 2.27), (0.13, 2.2)]
    for (za, ya), (zb, yb) in zip(prof, prof[1:]):
        on(d(0x27506a)).face([(-0.65, ya, za), (0.65, ya, za), (0.65, yb, zb), (-0.65, yb, zb)], (0, 1, (za + zb)))
    on(d(0x1c3a4c)).face([(-0.65, 2.19, -0.13), (0.65, 2.19, -0.13), (0.65, 2.19, 0.13), (-0.65, 2.19, 0.13)], (0, -1, 0))
    for s in (1, -1):
        q = lambda mat, x0, x1, y0, y1, o: on(mat).face([(s * x0, y0, s * (0.036 + o)), (s * x1, y0, s * (0.036 + o)), (s * x1, y1, s * (0.036 + o)), (s * x0, y1, s * (0.036 + o))], (0, 0, s))
        q(d(0x27506a), -0.5, 0.5, 1.96, 2.12, 0.002)
        q(d(0xe6e2d2), -0.49, 0.49, 0.9, 1.92, 0.002)
        q(WHITE, -0.5, 0.5, 0.68, 0.86, 0.002)
        rnd = random.Random(3)
        for i in range(6):
            for j in range(6):  # Häuserblöcke
                x0, y0 = -0.45 + i * 0.152, 0.94 + j * 0.162
                c = 0x8ab070 if (i, j) in ((1, 3), (4, 1), (4, 2)) else 0x7aa8c8 if i == 3 and j != 2 else rnd.choice((0xc8b898, 0xc0b090, 0xcabea4))
                q(d(c), x0, x0 + 0.125, y0, y0 + 0.13, 0.004)
        q(d(0xd06038), -0.47, 0.47, 1.405, 1.42, 0.005)
        q(d(0xd06038), -0.165, -0.15, 0.92, 1.9, 0.005)
        on(d(0xd02020)).face([(s * (-0.157 + 0.03 * math.cos(k / 8 * TAU)), 1.412 + 0.03 * math.sin(k / 8 * TAU), s * 0.043) for k in range(8)], (0, 0, s))
        for k in range(3):
            q(d(0x5a5a56), -0.44, 0.1 + 0.1 * (k % 2), 0.8 - k * 0.045, 0.815 - k * 0.045, 0.004)
        t.text(WHITE, lambda u, y, o: (s * u, y, s * (0.04 + o)), 'STADTPLAN', 0.0, 2.04, 0.13, 0.002)
    return t.skins


def lockers():
    """Paketstation 2,0 × 0,55 × 1,95 m: gelber Schrank mit Fächern, Bedienfeld und Vordach."""
    t = Teile()
    on = t.on
    Y, Y2 = d(0xeab818), d(0xd8a40c)
    on(DARK).rbox((2.0, 0.1, 0.5), (0, 0.05, -0.01), 0.01)
    on(Y2).rbox((2.0, 1.85, 0.5), (0, 1.02, -0.02), 0.015)
    on(d(0xb0281e)).rbox((2.1, 0.07, 0.72), (0, 1.985, 0.06), 0.012)
    cols = (-0.83, -0.5, 0.17, 0.5, 0.83)
    for i, x in enumerate(cols):
        y, k = 0.14, 0
        hs = ((0.44, 0.29, 0.29, 0.44, 0.29), (0.29, 0.29, 0.44, 0.29, 0.44))[i % 2]
        for h in hs:
            on(Y).rbox((0.315, h - 0.018, 0.02), (x, y + h / 2, 0.238), 0.006)
            on(DARK).rbox((0.03, 0.05, 0.012), (x + 0.12, y + h / 2, 0.252), 0.002)
            y += h
    on(d(0x2a2e33)).rbox((0.32, 1.76, 0.03), (-0.165, 1.02, 0.236), 0.008)
    on(d(0x9fd0f0)).rbox((0.24, 0.17, 0.012), (-0.165, 1.42, 0.256), 0.003)
    on(STEEL).rbox((0.26, 0.03, 0.12), (-0.165, 1.16, 0.29), 0.006)
    for k in range(9):
        on(STEEL).rbox((0.035, 0.028, 0.008), (-0.215 + (k % 3) * 0.05, 1.28 - (k // 3) * 0.04, 0.256), 0.001)
    on(WHITE).rbox((0.24, 0.3, 0.006), (-0.165, 1.72, 0.253), 0.001)
    on(d(0xb0281e)).rbox((0.16, 0.06, 0.004), (-0.165, 1.78, 0.258), 0)
    t.text(d(0xf4ecd0), lambda u, y, o: (u, y, 0.42 + o), 'PAKETE', 0.0, 1.985, 0.075, 0.004)
    return t.skins


def glass_bins():
    """Zwei Altglasbehälter (Weiß- und Grünglas): Tonnenform mit Einwurflöchern, Hakenbügel, Schild."""
    t = Teile()
    on = t.on
    for x, body, word in ((-0.62, 0x3f7a4a, 'GRÜN'), (0.62, 0xdad8d0, 'WEISS')):
        lathe(on(d(body)), [(0.0, 0.05), (0.46, 0.05), (0.5, 0.1), (0.53, 0.75), (0.5, 1.15), (0.38, 1.42), (0.18, 1.55), (0.0, 1.57)], x, 0, 16)
        lathe(on(DARK), [(0.5, 0.0), (0.52, 0.0), (0.53, 0.12), (0.5, 0.13)], x, 0, 16)
        lathe(on(d(0x2f5e38 if x < 0 else 0xa8a69c)), [(0.532, 0.78), (0.545, 0.8), (0.545, 0.86), (0.53, 0.88)], x, 0, 16)
        on(STEEL).tube([(x - 0.12, 1.55, 0), (x - 0.1, 1.72, 0), (x + 0.1, 1.72, 0), (x + 0.12, 1.55, 0)], 0.018, seg=5)
        for a in (-0.55, 0.55, math.pi - 0.55, math.pi + 0.55):  # Einwurf mit Gummirosette
            c = (x + 0.475 * math.sin(a), 1.22, 0.475 * math.cos(a))
            n = (math.sin(a) * 0.88, 0.47, math.cos(a) * 0.88)
            u, v = (math.cos(a), 0, -math.sin(a)), (-math.sin(a) * 0.47, 0.88, -math.cos(a) * 0.47)
            P = lambda r, g, o: tuple(c[i] + (u[i] * math.cos(g) + v[i] * math.sin(g)) * r + n[i] * o for i in range(3))
            on(STEEL).face([P(0.125, q / 10 * TAU, 0.012) for q in range(10)], n)
            on(BLACK).face([P(0.095, q / 10 * TAU, 0.018) for q in range(10)], n)
        place = lambda u, y, o: (x + math.sin(u / 0.53) * (0.53 + o), y, math.cos(u / 0.53) * (0.53 + o))
        t.panel(WHITE, place, 0.0, 0.52, 0.42, 0.26, 0.02, 0.006)
        t.text(d(0x2a4a34 if x < 0 else 0x3a3f45), place, word, 0.0, 0.54, 0.13, 0.012)
    return t.skins


def charger():
    """Ladesäule mit Anzeige, Leuchtring, zwei Kabeln und Bodenplatte."""
    t = Teile()
    on = t.on
    B = d(0xe4e8ea)
    on(DARK).rbox((0.5, 0.05, 0.34), (0, 0.025, 0), 0.01)
    on(B).rbox((0.38, 1.5, 0.22), (0, 0.8, 0), 0.03)
    on(d(0x1f7ab0)).rbox((0.385, 0.18, 0.225), (0, 1.44, 0), 0.03)
    on(BLACK).rbox((0.26, 0.2, 0.012), (0, 1.2, 0.112), 0.006)
    on(d(0x6ad8a0)).rbox((0.2, 0.05, 0.006), (0, 1.23, 0.12), 0.001)
    on(d(0x3aa870)).rbox((0.24, 0.02, 0.014), (0, 1.335, 0.112), 0.002)
    bolt = [(0.02, 0.1), (-0.045, -0.015), (-0.005, -0.015), (-0.02, -0.1), (0.045, 0.02), (0.005, 0.02)]
    on(WHITE).face([(x, 1.44 + y * 0.7, 0.116) for x, y in bolt], (0, 0, 1))
    for s in (-1, 1):
        on(DARK).rbox((0.05, 0.13, 0.09), (s * 0.215, 1.0, 0.04), 0.012)
        on(BLACK).tube([(s * 0.23, 0.97, 0.06), (s * 0.26, 0.6, 0.12), (s * 0.24, 0.24, 0.13), (s * 0.2, 0.16, 0.1), (s * 0.16, 0.3, 0.1), (s * 0.12, 0.62, 0.115)], 0.013, seg=5)
        on(BLACK).tube([(s * 0.23, 1.03, 0.05), (s * 0.24, 1.0, 0.12)], 0.028, seg=6)
    return t.skins


def news_boxes():
    """Drei Zeitungskästen mit Sichtfenster und Titelseite auf Ständern."""
    t = Teile()
    on = t.on
    rnd = random.Random(6)
    for x, c in ((-0.46, 0xc02a20), (0.0, 0xe8b818), (0.46, 0x2a66a8)):
        z = rnd.uniform(-0.02, 0.02)
        for sx in (-0.15, 0.15):
            for sz in (-0.1, 0.1):
                on(DARK).rbox((0.03, 0.42, 0.03), (x + sx, 0.21, z + sz), 0.003)
        prof = [(-0.17, 0.4), (0.17, 0.4), (0.17, 0.85), (0.06, 1.1), (-0.17, 1.14)]
        for (za, ya), (zb, yb) in zip(prof, prof[1:] + prof[:1]):
            on(d(c)).face([(x - 0.21, ya, z + za), (x + 0.21, ya, z + za), (x + 0.21, yb, z + zb), (x - 0.21, yb, z + zb)], (0, -(zb - za), yb - ya))
        for s in (-1, 1):
            on(d(c, 0.6)).face([(x + s * 0.21, y, z + a) for a, y in prof], (s, 0, 0))
        q = lambda mat, u0, u1, y0, y1, o: on(mat).face([(x + u0, y0, z + 0.17 + o), (x + u1, y0, z + 0.17 + o), (x + u1, y1, z + 0.17 + o), (x + u0, y1, z + 0.17 + o)], (0, 0, 1))
        q(BLACK, -0.17, 0.17, 0.5, 0.83, 0.002)
        q(WHITE, -0.15, 0.15, 0.52, 0.81, 0.004)
        q(d(c), -0.14, 0.14, 0.74, 0.79, 0.006)
        q(d(0x6a7a88), -0.13, 0.02, 0.6, 0.71, 0.006)
        for k in range(4):
            q(DARK, 0.04, 0.13, 0.7 - k * 0.03, 0.71 - k * 0.03, 0.006)
        q(DARK, -0.13, 0.12, 0.555, 0.57, 0.006)
        on(STEEL).tube([(x - 0.08, 0.87, z + 0.17), (x - 0.08, 0.87, z + 0.2), (x + 0.08, 0.87, z + 0.2), (x + 0.08, 0.87, z + 0.17)], 0.008, seg=4)
        on(STEEL).rbox((0.07, 0.09, 0.02), (x + 0.12, 0.98, z + 0.125), 0.004, 0.42)
    return t.skins


def scooters():
    """Zwei abgestellte E-Roller, schräg nebeneinander."""
    t = Teile()
    for n, (ox, turn, c) in enumerate(((-0.32, 0.35, 0x2fb878), (0.34, 0.12, 0x2fb878))):
        ca, sa = math.cos(turn), math.sin(turn)
        lean = 0.09
        P = lambda x, y, z: (ox + x * ca + z * sa + y * lean * ca, y, -x * sa + z * ca - y * lean * sa)
        T = lambda mat, pts, r, **k: t.on(mat).tube([P(*p) for p in pts], r, **k)
        for z in (-0.42, 0.42):
            T(BLACK, [(-0.022, 0.11, z), (0.022, 0.11, z)], 0.11, seg=12)
            T(STEEL, [(-0.026, 0.11, z), (0.026, 0.11, z)], 0.055, seg=8)
        T(DARK, [(0, 0.13, -0.42), (0, 0.15, -0.26), (0, 0.15, 0.24), (0, 0.24, 0.36)], 0.035, seg=6, squash=(2.1, 0.7))
        T(d(c), [(0, 0.176, -0.24), (0, 0.176, 0.2)], 0.012, seg=4, squash=(5.0, 0.6))
        T(d(c), [(0, 0.11, 0.42), (0, 0.3, 0.385), (0, 1.08, 0.24)], 0.024, seg=7)
        T(DARK, [(-0.23, 1.1, 0.2), (-0.1, 1.12, 0.235), (0.1, 1.12, 0.235), (0.23, 1.1, 0.2)], 0.014, seg=5)
        for s in (-1, 1):
            T(BLACK, [(s * 0.15, 1.115, 0.222), (s * 0.24, 1.098, 0.196)], 0.019, seg=6)
        T(WHITE, [(0, 1.0, 0.275), (0, 1.0, 0.3)], 0.026, seg=8)
        T(d(0xc02020), [(0, 0.27, -0.52), (0, 0.27, -0.535)], 0.018, seg=6)
        T(d(c), [(0, 0.25, -0.38), (0, 0.27, -0.46), (0, 0.24, -0.54)], 0.012, seg=4, squash=(3.0, 0.7))
        T(STEEL, [(-0.02, 0.13, -0.05), (0.12, 0.0, -0.08)], 0.01, seg=4)
    return t.skins


def pump():
    """Schwengelpumpe der Altstadt: gusseiserne Säule mit Ringen, Schwengel, Auslauf, Steintrog."""
    t = Teile()
    on = t.on
    G = d(0x2c5644)
    lathe(on(G), [(0.2, 0.0), (0.2, 0.08), (0.14, 0.14), (0.12, 0.3), (0.105, 1.0), (0.15, 1.06), (0.15, 1.12), (0.12, 1.16), (0.12, 1.5), (0.16, 1.55), (0.16, 1.6), (0.1, 1.72), (0.03, 1.84), (0.0, 1.86)], 0, -0.12, 14)
    for y, r in ((0.32, 0.125), (1.09, 0.155), (1.575, 0.165)):
        lathe(on(GOLD), [(r - 0.01, y - 0.015), (r + 0.004, y), (r - 0.01, y + 0.015)], 0, -0.12, 14)
    dome(on(GOLD), (0, 1.87, -0.12), 0.045, 8)
    on(G).tube([(0, 1.3, -0.02), (0, 1.32, 0.16), (0, 1.27, 0.24), (0, 1.18, 0.26)], 0.035, seg=8)
    on(IRON).tube([(0.1, 1.42, -0.12), (0.22, 1.46, -0.12), (0.34, 1.3, -0.12), (0.42, 0.85, -0.12), (0.4, 0.62, -0.12)], 0.02, seg=6)
    on(IRON).ellipsoid((0.4, 0.6, -0.12), (0.035, 0.05, 0.035), 7, 4)
    S = d(0x9b968a)
    for x0, x1, z0, z1 in ((-0.34, 0.34, 0.08, 0.16), (-0.34, 0.34, 0.46, 0.54), (-0.34, -0.26, 0.16, 0.46), (0.26, 0.34, 0.16, 0.46)):
        on(S).rbox((x1 - x0, 0.42, z1 - z0), ((x0 + x1) / 2, 0.21, (z0 + z1) / 2), 0.012)
    flat(on(d(0x4a86a8)), [(-0.26, 0.16), (0.26, 0.16), (0.26, 0.46), (-0.26, 0.46)], 0.34)
    return t.skins


def bollards():
    """Drei gusseiserne Poller mit Ketten, 3 m lang."""
    t = Teile()
    on = t.on
    for x in (-1.5, 0, 1.5):
        lathe(on(d(0x2b3236)), [(0.11, 0.0), (0.11, 0.06), (0.075, 0.1), (0.062, 0.7), (0.085, 0.73), (0.085, 0.77), (0.06, 0.8), (0.075, 0.86), (0.05, 0.93), (0.0, 0.95)], x, 0, 10)
        lathe(on(d(0xe4e0d4)), [(0.067, 0.56), (0.07, 0.565), (0.068, 0.64), (0.063, 0.645)], x, 0, 10)
    for x in (-1.5, 0):
        pts = [(x + 0.07 + 1.36 * k / 12, 0.7 - 0.2 * math.sin(k / 12 * math.pi), 0) for k in range(13)]
        for k, (a, b) in enumerate(zip(pts, pts[1:])):
            on(IRON).tube([a, b], 0.017, seg=4, squash=(1.5, 0.45) if k % 2 else (0.45, 1.5), caps=False)
    return t.skins


def works():
    """Pflasterarbeiten am Gehweg: Palette mit Steinen, Sandhaufen mit Schaufel, Rüttelplatte, Schubkarre voller Sand, 2,8 m lang."""
    t = Teile()
    on = t.on
    rnd = random.Random(12)
    for k in range(5):  # Palette
        on(WOODS[k % 4]).rbox((0.9, 0.022, 0.11), (-0.95, 0.13, -0.32 + k * 0.16), 0.003)
    for x in (-1.33, -0.95, -0.57):
        on(WOODS[3]).rbox((0.1, 0.11, 0.76), (x, 0.06, 0), 0.004)
    tones = [d(c) for c in (0x9a948a, 0x8c867c, 0xa69e92, 0x7f7a72)]
    for j in range(4):
        for i in range(4):
            for q in range(3):
                if j == 3 and (i + q) % 3 != 0:
                    continue
                on(tones[rnd.randrange(4)]).rbox((0.205, 0.095, 0.225), (-1.27 + i * 0.213, 0.192 + j * 0.1, -0.24 + q * 0.235), 0.004)
    n = 12  # Sandhaufen
    rows = [[(0.02 + r * math.cos(k / n * TAU) * rnd.uniform(0.93, 1.07), h + rnd.uniform(-0.01, 0.01), 0.02 + r * 0.85 * math.sin(k / n * TAU) * rnd.uniform(0.93, 1.07)) for k in range(n)] for r, h in ((0.5, 0.0), (0.4, 0.12), (0.22, 0.29), (0.07, 0.38))]
    rows = [r + r[:1] for r in rows] + [[(0.02, 0.4, 0.02)] * (n + 1)]
    on(d(0xd0b078)).grid(rows, lambda p: (p[0], 0.4, p[2]))
    on(WOODS[0]).tube([(0.06, 0.3, 0.05), (0.4, 1.2, 0.32)], 0.017, seg=5)  # Schaufel
    on(STEEL).rbox((0.2, 0.3, 0.012), (0.03, 0.27, 0.02), 0.004, 0.4)
    # Rüttelplatte
    x = 0.95
    on(IRON).rbox((0.42, 0.05, 0.52), (x, 0.045, 0.02), 0.012)
    on(d(0xe8a818)).rbox((0.3, 0.16, 0.34), (x, 0.17, 0.0), 0.02)
    on(DARK).rbox((0.24, 0.2, 0.24), (x, 0.35, 0.02), 0.02)
    on(d(0xe8a818)).rbox((0.2, 0.06, 0.2), (x, 0.47, 0.02), 0.015)
    on(STEEL).tube([(x + 0.13, 0.36, 0.1), (x + 0.18, 0.36, 0.1)], 0.04, seg=7)
    on(DARK).tube([(x - 0.14, 0.2, -0.16), (x - 0.15, 0.55, -0.4), (x - 0.15, 0.92, -0.52), (x + 0.15, 0.92, -0.52), (x + 0.15, 0.55, -0.4), (x + 0.14, 0.2, -0.16)], 0.017, seg=5)
    for k in range(5):  # lose Steine am Boden
        on(tones[k % 4]).rbox((0.2, 0.09, 0.1), (-0.42 + 0.27 * (k % 3), 0.045, 0.42 + 0.1 * (k // 3)), 0.004)
    on(d(0xc02a20)).rbox((0.4, 0.2, 0.22), (1.38, 0.1, 0.12), 0.015)  # Werkzeugkiste
    on(STEEL).tube([(1.26, 0.2, 0.12), (1.28, 0.27, 0.12), (1.48, 0.27, 0.12), (1.5, 0.2, 0.12)], 0.01, seg=4)
    return t.skins


def show_scooter(d):
    """Podest vor dem Autohaus mit rotem Motorroller (vorn +x), Preisschild und Absperrseil; Teil von `Ladenhof-dealer` (sonderbau.py), `d` setzt die Farben um."""
    t = Teile()
    on = t.on
    DARK, BLACK, WHITE = d(0x3f454b), d(0x17191b), d(0xeeeae0)
    R, CR, SEAT = d(0xc82a22), d(0xc8ced2), d(0x5a3a26)
    on(d(0x33383f)).rbox((2.5, 0.16, 1.5), (0, 0.08, 0), 0.02)
    on(d(0x8a9096)).rbox((2.4, 0.05, 1.4), (0, 0.19, 0), 0.012)
    y0 = 0.215
    for x in (-0.6, 0.62):  # Räder mit Weißwand
        w = lambda q, z0, z1, mat, seg=16: on(mat).tube([(x, y0 + 0.21, z0), (x, y0 + 0.21, z1)], q, seg=seg)
        w(0.21, -0.045, 0.045, BLACK)
        w(0.165, -0.049, 0.049, WHITE)
        w(0.12, -0.053, 0.053, CR, 12)
    # Heck mit Backen, Sitzbank, Trittbrett, Beinschild
    rows = []
    for x, hw, lo, hi in ((-0.92, 0.05, 0.42, 0.56), (-0.82, 0.15, 0.3, 0.66), (-0.6, 0.21, 0.27, 0.72), (-0.35, 0.2, 0.25, 0.72), (-0.17, 0.13, 0.22, 0.66), (-0.1, 0.1, 0.2, 0.3)):
        m = (lo + hi) / 2
        ring = [(math.cos(a) * hw, m + math.sin(a) * (hi - lo) / 2) for a in [k / 12 * TAU for k in range(13)]]
        rows.append([(x, y0 + y, z) for z, y in ring])
    on(R).grid(rows, lambda p: (0, p[1] - y0 - 0.48, p[2] or 0.01))
    on(R).rbox((0.55, 0.05, 0.34), (0.12, y0 + 0.24, 0), 0.02)
    for z in (-0.1, 0, 0.1):
        on(CR).rbox((0.46, 0.012, 0.018), (0.12, y0 + 0.27, z), 0.002)
    shield = [[(0.36 + 0.03 * math.cos(v * 2) + 0.16 * h * 0.35 + 0.05 * (1 - (v / 0.9) ** 2), y0 + 0.26 + h * 0.62, v * 0.23 * (1 - 0.25 * h)) for v in (-0.9, -0.45, 0, 0.45, 0.9)] for h in (0, 0.35, 0.7, 1.0)]
    on(R).grid(shield, (1, 0, 0))
    on(d(0xe0d6c4)).grid([[(x - 0.02, y, z) for x, y, z in row] for row in shield], (-1, 0, 0))
    on(CR).tube([shield[k][0] for k in range(4)] + [shield[3][k] for k in range(1, 5)] + [shield[k][4] for k in (2, 1, 0)], 0.01, seg=5)
    on(R).tube([(0.63, y0 + 0.24, 0), (0.55, y0 + 0.5, 0), (0.44, y0 + 0.92, 0)], 0.035, seg=8)
    fender = [[(0.62 + 0.25 * math.cos(a), y0 + 0.22 + 0.25 * math.sin(a), z) for z in (-0.075, 0, 0.075)] for a in (0.1, 0.6, 1.2, 1.9, 2.6)]
    on(R).grid(fender, lambda p: (p[0] - 0.62, p[1] - y0 - 0.22, 0))
    on(R).ellipsoid((0.45, y0 + 0.97, 0), (0.11, 0.075, 0.1), 10, 6)
    on(CR).tube([(0.53, y0 + 0.97, 0), (0.565, y0 + 0.97, 0)], 0.062, seg=12)
    on(d(0xf6eed0)).tube([(0.56, y0 + 0.97, 0), (0.572, y0 + 0.97, 0)], 0.05, seg=12)
    on(CR).tube([(0.36, y0 + 1.0, -0.32), (0.44, y0 + 1.0, -0.1), (0.44, y0 + 1.0, 0.1), (0.36, y0 + 1.0, 0.32)], 0.014, seg=6)
    for s in (-1, 1):
        on(BLACK).tube([(0.4, y0 + 1.0, s * 0.21), (0.352, y0 + 1.0, s * 0.34)], 0.021, seg=7)
        on(CR).tube([(0.42, y0 + 1.0, s * 0.17), (0.4, y0 + 1.11, s * 0.24)], 0.006, seg=4)
        on(CR).tube([(0.392, y0 + 1.12, s * 0.25), (0.41, y0 + 1.12, s * 0.25)], 0.045, seg=10)
        on(CR).tube([(-0.78, y0 + 0.4, s * 0.17), (-0.6, y0 + 0.36, s * 0.225), (-0.35, y0 + 0.36, s * 0.215)], 0.009, seg=5)
    on(SEAT).tube([(-0.72, y0 + 0.76, 0), (-0.4, y0 + 0.77, 0), (-0.16, y0 + 0.75, 0)], 0.055, seg=8, squash=(2.4, 1.0))
    on(CR).tube([(-0.8, y0 + 0.72, -0.12), (-0.94, y0 + 0.78, -0.1), (-0.94, y0 + 0.78, 0.1), (-0.8, y0 + 0.72, 0.12)], 0.01, seg=5)
    on(d(0xd01818)).ellipsoid((-0.92, y0 + 0.6, 0), (0.03, 0.035, 0.05), 8, 4)
    on(CR).tube([(-0.2, y0 + 0.14, 0.12), (-0.62, y0 + 0.13, 0.17), (-0.82, y0 + 0.16, 0.17)], 0.03, seg=8)
    on(CR).tube([(0.0, y0 + 0.2, 0.08), (-0.06, y0 + 0.0, 0.2)], 0.012, seg=5)
    # Preisschild und Seil
    on(DARK).tube([(0.95, 0.21, 0.55), (0.95, 0.75, 0.52)], 0.012, seg=5)
    on(WHITE).rbox((0.42, 0.26, 0.012), (0.95, 0.86, 0.52), 0.003, -0.15)
    on(d(0xc82a22)).rbox((0.34, 0.06, 0.004), (0.95, 0.93, 0.539), 0, -0.15)
    on(DARK).rbox((0.26, 0.05, 0.004), (0.95, 0.83, 0.524), 0, -0.15)
    for x, z in ((-1.15, 0.66), (1.17, 0.66), (-1.15, -0.62)):
        lathe(on(CR), [(0.06, 0.2), (0.06, 0.225), (0.016, 0.24), (0.016, 0.82), (0.03, 0.84), (0.0, 0.87)], x, z, 8)
    for a, b in (((-1.15, 0.66), (1.17, 0.66)), ((-1.15, 0.66), (-1.15, -0.62))):
        on(d(0x8a1c24)).tube([(a[0] + (b[0] - a[0]) * k / 8, 0.8 - 0.14 * math.sin(k / 8 * math.pi), a[1] + (b[1] - a[1]) * k / 8) for k in range(9)], 0.013, seg=5)
    return t.skins


def bike(tone):
    """Abgestelltes Stadtrad aus `hof.py` in fester Farbe, quer zum Gehweg (Vorderrad +z)."""
    def build():
        old = hof.T
        hof.T = d(tone)
        skins = hof.bicycle()
        hof.T = old
        out = {}
        for mat, s in skins.items():
            s.verts = [(-z, y, x) for x, y, z in s.verts]
            s.faces = [f[:] for f in s.faces]
            out[mat if mat == d(tone) else d(mat)] = s
        return out
    return build


MODELS = {
    'Baumscheibe': lambda: tree_grate(False), 'Baumgitter': lambda: tree_grate(True), 'Kanaldeckel': manhole, 'Strassenablauf': gully, 'Stadtplan': city_map, 'Paketstation': lockers,
    'Altglas': glass_bins, 'Ladesaeule': charger, 'Zeitungskasten': news_boxes, 'E-Roller': scooters, 'Schwengelpumpe': pump, 'Pollerkette': bollards, 'Pflasterarbeiten': works,
    'Stadtrad': bike(0xb0342a), 'Stadtrad-blau': bike(0x2f6a9a),
}

if __name__ == '__main__':
    write(MODELS, 'walk.bin', 'GEHWEG_OUT', 'GEHWEG')
