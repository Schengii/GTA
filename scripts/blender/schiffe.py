"""Modelliert Frachter, Segelboot, Fischkutter und Fahrwassertonne für die Nähe und schreibt src/world/ships.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/schiffe.py
Bug bei +z, Wasserlinie bei y = 0. Maße und Lage von Fenstern und Lichtern wie in `world/umland.ts` (dort die einfache Fassung für die Ferne).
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

BLACK, DARK, STEEL, CHROME, WHITE = 0x17181a, 0x2c333a, 0x8a8f94, 0xc4c9ce, 0xece9e0
RED, ORANGE, YELLOW, GLASS = 0xb5432f, 0xe06a1c, 0xe0ac2a, 0x1f2c36
T = 'stoff'


def make_rng(seed):
    """Zufallsstrom wie `makeRng` in `world/rng.ts` (mulberry32)."""
    a = [seed & 0xffffffff]
    imul = lambda x, y: (x * y) & 0xffffffff  # noqa: E731

    def nxt():
        a[0] = (a[0] + 0x6d2b79f5) & 0xffffffff
        t = a[0]
        t = imul(t ^ (t >> 15), t | 1)
        t ^= (t + imul(t ^ (t >> 7), t | 61)) & 0xffffffff
        return ((t ^ (t >> 14)) & 0xffffffff) / 4294967296
    return nxt


def hull(on, stations, bands, deck):
    """Rumpf aus Spanten: `stations` = [(z, w(v), y(v))] vom Heck zum Bug, `bands` = [(Farbe, v0, v1, Teilung)], `deck` = Farbe des Decks."""
    for mat, v0, v1, n in bands:
        for s in (-1, 1):
            rows = [[(s * w(v0 + (v1 - v0) * i / n), y(v0 + (v1 - v0) * i / n), z(v0 + (v1 - v0) * i / n)) for i in range(n + 1)] for z, w, y in stations]
            on(mat).grid(rows, lambda p, s=s: (s, -0.15, 0.0))
        z, w, y = stations[0]
        q = [v0 + (v1 - v0) * i / n for i in range(n + 1)]
        on(mat).face([(-w(v), y(v), z(v)) for v in q] + [(w(v), y(v), z(v)) for v in reversed(q)], (0, 0, -1))
    for (z0, w0, y0), (z1, w1, y1) in zip(stations, stations[1:]):
        a = [(-w0(1), y0(1), z0(1)), (w0(1), y0(1), z0(1)), (w1(1), y1(1), z1(1)), (-w1(1), y1(1), z1(1))]
        on(deck).face(a if w1(1) > 0.01 else a[:3], (0, 1, 0))


def rail(on, pts, h, t, mat=WHITE, bars=2, posts=True):
    if posts:
        for p in pts:
            beam(on(mat), p, (p[0], p[1] + h, p[2]), t, t)
    for a, b in zip(pts, pts[1:]):
        for k in range(1, bars + 1):
            beam(on(mat), (a[0], a[1] + h * k / bars, a[2]), (b[0], b[1] + h * k / bars, b[2]), t, t)


def freighter():
    """Containerfrachter, 118 m: geschwungener Bug mit Wulst, Lukendeckel, Container mit Rahmen, Aufbau mit Umgängen, Brückennock, Rettungsboote, Kräne."""
    t = Teile()
    on = t.on
    H0, H1 = -2.0, 8.9

    def station(z, full, flare, rake, sheer=0.0):
        """full: Halbbreite an Deck; flare: Einzug an der Wasserlinie; rake: Vorlauf an Deck."""
        return (lambda v: z + rake * v ** 1.3, lambda v: full * (1 - flare * (1 - v) ** 1.5), lambda v: H0 + (H1 + sheer - H0) * v)
    st = [station(-56, 8.2, 0.42, -3.0), station(-50, 9, 0.2, 0), station(-40, 9, 0.05, 0), station(-15, 9, 0.02, 0), station(15, 9, 0.02, 0), station(32, 9, 0.06, 0), station(40, 8.6, 0.2, 0.3, 0.3),
          station(47, 6.9, 0.42, 1.2, 1.0), station(52, 4.4, 0.65, 2.4, 1.7), station(55, 2.0, 0.85, 3.4, 2.1), station(56.4, 0.0, 1, 3.6, 2.3)]
    hull(on, st, [(0x7d2f26, 0, 0.29, 3), (WHITE, 0.29, 0.31, 1), (0x22303c, 0.31, 1, 5)], 0x6d4a3e)
    on(0x7d2f26).ellipsoid((0, -1.5, 55.5), (1.5, 1.5, 4.2), 12, 8)
    # Schanzkleid und Reling
    side = lambda z: next(((a[1](1) + (b[1](1) - a[1](1)) * (z - a[0](1)) / (b[0](1) - a[0](1)), a[2](1) + (b[2](1) - a[2](1)) * (z - a[0](1)) / (b[0](1) - a[0](1))) for a, b in zip(st, st[1:]) if a[0](1) <= z <= b[0](1)), (0, H1))  # noqa: E731
    for s in (-1, 1):
        zs = [42, 46, 49, 52, 55, 57.5, 59.5]
        for a, b in zip(zs, zs[1:]):
            (wa, ya), (wb, yb) = side(a), side(b)
            for d in (0, 0.12):
                on(0x22303c if d == 0 else 0xb8bcc0).face([(s * (wa - d), ya, a), (s * (wb - d if wb > d else 0), yb, b), (s * (wb - d if wb > d else 0), yb + 1.1, b), (s * (wa - d), ya + 1.1, a)], (s if d == 0 else -s, 0, 0))
        pts = [(s * (side(z)[0] - 0.12), side(z)[1], z) for z in range(-56, 43, 7)]
        rail(on, pts, 1.1, 0.09)
        # Ankerklüse und Anker
        on(BLACK).tube([(s * 5.0, 7.4, 51.3), (s * 5.4, 7.2, 51.5)], 0.6, seg=10)
        beam(on(STEEL), (s * 5.1, 7.3, 51.6), (s * 4.7, 5.0, 51.9), 0.25, 0.25)
        beam(on(STEEL), (s * 4.75, 5.1, 51.0), (s * 4.75, 5.1, 52.8), 0.3, 0.3)
        for k in range(4):  # Tiefgangsmarken
            on(WHITE).rbox((0.06, 0.5, 0.3), (s * 8.93, 1.8 + k * 1.1, 30), 0)
    # Luken, Laschbrücken, Container (gleicher Zufallsstrom wie in umland.ts)
    cols = [0xb5432f, 0x2f6f9a, 0x3f8a5a, 0xd9a52a, 0x8a8f94, 0x7a4a8a, 0xd8d4c8]
    rng = make_rng(77)
    for b in range(5):
        z = -27 + b * 13
        on(0x5a6068).rbox((16.4, 1.1, 12.4), (0, 9.4, z), 0)
        for s in (-1, 1):
            beam(on(STEEL), (-8.2, 13.6, z + s * 6.35), (8.2, 13.6, z + s * 6.35), 0.25, 0.3)
            for x in (-8.1, 8.1):
                beam(on(STEEL), (x, 8.9, z + s * 6.35), (x, 14.6, z + s * 6.35), 0.25, 0.25)
        for i in range(6):
            n = 2 + int(rng() * 3.4)
            for k in range(n):
                x, y, c = -6.6 + i * 2.64, 10.2 + k * 2.6, cols[int(rng() * 7)]
                on(c).rbox((2.42, 2.44, 11.7), (x, y, z), 0)
                hexd = tuple(int(((c >> q) & 255) * 0.72) for q in (16, 8, 0))
                dk = (hexd[0] << 16) | (hexd[1] << 8) | hexd[2]
                on(dk).rbox((2.5, 0.05, 0.3), (x, y + 1.22, z - 5.7), 0)
                on(dk).rbox((2.5, 0.05, 0.3), (x, y + 1.22, z + 5.7), 0)
                for s in ((-1,) if b == 0 else (1,) if b == 4 else ()):  # Rahmen und Riegel nur an den sichtbaren Stirnseiten
                    on(dk).rbox((2.5, 0.16, 0.16), (x, y + 1.18, z + s * 5.84), 0)
                    on(dk).rbox((2.5, 0.16, 0.16), (x, y - 1.18, z + s * 5.84), 0)
                    for d in (-1.17, 1.17):
                        on(dk).rbox((0.16, 2.5, 0.16), (x + d, y, z + s * 5.84), 0)
                    for d in (-0.35, 0.35):
                        on(CHROME).rbox((0.05, 2.1, 0.05), (x + d, y, z + s * 5.88), 0)
                if i in (0, 5):  # Sicken der Außenseite
                    s = -1 if i == 0 else 1
                    for q in range(8):
                        on(dk).face([(x + s * 1.225, y - 1.05, z - 5.1 + q * 1.4), (x + s * 1.225, y - 1.05, z - 4.6 + q * 1.4), (x + s * 1.225, y + 1.05, z - 4.6 + q * 1.4), (x + s * 1.225, y + 1.05, z - 5.1 + q * 1.4)], (s, 0, 0))
    # Aufbau
    on(WHITE).rbox((15, 15, 8), (0, 16.4, -44), 0)
    for k in range(4):  # Umgänge mit Reling und Türen
        y = 11.0 + k * 3.4
        for s in (-1, 1):
            on(0xc9ccc8).rbox((1.3, 0.14, 8.6), (s * 8.1, y + 2.0, -44), 0)
            rail(on, [(s * 8.7, y + 2.07, z) for z in (-48.2, -46, -44, -42, -39.8)], 1.0, 0.07)
            on(0x5a6a72).rbox((0.08, 2.0, 0.9), (s * 7.53, y + 3.1 if k < 3 else y + 3.1, -47.2), 0)
            if k < 3:
                beam(on(STEEL), (s * 8.1, y + 2.1, -47.8), (s * 8.1, y + 5.4, -42.5), 0.7, 0.12)
        on(GLASS).rbox((13, 0.8, 0.1), (0, 12 + k * 3, -39.97), 0)
        for q in range(9):
            on(WHITE).rbox((0.5, 0.86, 0.16), (-6.4 + q * 1.6, 12 + k * 3, -39.95), 0)
    on(WHITE).rbox((18.4, 2.6, 5), (0, 25, -43), 0)
    on(GLASS).rbox((18.5, 1.1, 5.1), (0, 25.3, -43), 0)
    for q in range(13):
        on(WHITE).rbox((0.16, 1.16, 5.16), (-8.7 + q * 1.45, 25.3, -43), 0)
    on(0xc9ccc8).rbox((19, 0.2, 5.6), (0, 26.4, -43), 0)
    rail(on, [(-9.4, 26.5, -45.7), (-9.4, 26.5, -40.3), (0, 26.5, -40.3), (9.4, 26.5, -40.3), (9.4, 26.5, -45.7), (0, 26.5, -45.7), (-9.4, 26.5, -45.7)], 0.9, 0.07)
    for s in (-1, 1):
        beam(on(WHITE), (s * 9.0, 23.8, -43), (s * 7.4, 21.4, -43), 0.3, 2.4)
    beam(on(WHITE), (0, 26.4, -43), (0, 33, -43), 0.5, 0.5)
    for y, w in ((28.6, 3.2), (30.8, 2.2)):
        on(WHITE).rbox((w, 0.12, 0.8), (0, y, -43), 0)
        on(DARK).rbox((w * 1.1, 0.25, 0.25), (0, y + 0.4, -42.7), 0)
    on(WHITE).ellipsoid((-3.6, 27.6, -44), (1.0, 1.1, 1.0), 12, 8)
    on(WHITE).ellipsoid((3.8, 27.3, -44), (0.7, 0.8, 0.7), 10, 7)
    # Schornstein mit Reedereizeichen
    on(WHITE).rbox((6, 13, 6), (0, 15, -52), 0)
    lathe(on(0xc2482c), [(2.1, 21), (1.9, 26.6)], 0, -52, 16)
    lathe(on(WHITE), [(2.04, 23.2), (2.02, 23.3), (1.98, 24.5), (1.96, 24.6)], 0, -52, 16)
    lathe(on(BLACK), [(1.9, 26.6), (1.95, 26.7), (1.9, 27.9), (1.5, 27.9), (1.4, 27)], 0, -52, 16)
    for x in (-0.6, 0.6):
        on(DARK).tube([(x, 27.4, -52), (x, 28.6, -52), (x, 28.9, -52.4)], 0.3, seg=8)
    for s in (-1, 1):  # Freifallboot und Kran am Heck
        on(ORANGE).ellipsoid((s * 6.2, 12.9, -52), (1.25, 1.25, 3.4), 12, 8)
        on(GLASS).rbox((1.6, 0.4, 1.0), (s * 6.2, 13.9, -53.2), 0.1)
        for z in (-54, -50):
            beam(on(WHITE), (s * 5.0, 9, z), (s * 6.4, 15.2, z), 0.3, 0.3)
            beam(on(WHITE), (s * 6.4, 15.2, z), (s * 7.6, 15.0, z), 0.25, 0.25)
    for z in (-20.5, 5.5):  # Ladegeschirr zwischen den Stapeln
        lathe(on(YELLOW), [(1.0, 8.9), (0.9, 22), (1.2, 22.2), (1.2, 23.4), (0, 23.6)], -8.0, z, 12)
        beam(on(YELLOW), (-8.0, 22.8, z), (-8.0, 24.6, z + 21), 0.7, 0.9)
        beam(on(DARK), (-8.0, 25.4, z - 1), (-8.0, 24.9, z + 20.5), 0.08, 0.08)
        beam(on(YELLOW), (-8.0, 23.2, z - 0.4), (-8.0, 25.6, z - 1), 0.4, 0.4)
        on(GLASS).rbox((1.2, 1.2, 1.2), (-6.9, 22.4, z + 0.8), 0.05)
    # Back: Winden, Poller, Vormast
    for s in (-1, 1):
        on(0x3f6a5a).tube([(s * 1.4, 11.2, 49), (s * 3.0, 11.2, 49)], 0.8, seg=12)
        on(0x3f6a5a).rbox((0.4, 1.4, 1.6), (s * 1.2, 10.8, 49), 0)
        for z in (45.5, 52.5):
            for d in (-0.35, 0.35):
                on(DARK).tube([(s * 3.1, 9.6, z + d), (s * 3.1, 10.9, z + d)], 0.2, seg=8)
    beam(on(WHITE), (0, 9.6, 50), (0, 19, 50), 0.4, 0.4)
    beam(on(WHITE), (-1.2, 17.2, 50), (1.2, 17.2, 50), 0.14, 0.14)
    for z in (-55.5, -53):
        for x in (-4, 4):
            on(DARK).tube([(x, 8.9, z), (x, 10.0, z)], 0.25, seg=8)
    # Name am Bug und Heck
    for s in (-1, 1):
        def place(u, v, o, s=s):
            z = 42.5 - s * u if s < 0 else 42.5 - u
            z = 42.5 + (u if s < 0 else -u)
            w = side(z)[0]
            return (s * (w * 0.985 + 0.14 + o), 7.2 + v, z)
        t.text(WHITE, place, 'NORDSTERN', 0, 0, 1.5)
    t.text(WHITE, lambda u, v, o: (-u, 6.6 + v, -59.1 - o), 'HAMBURG', 0, 0, 1.0)
    return t.skins


def yacht():
    """Segelyacht, 9 m: gerundeter Rumpf in `stoff`, Teakdeck, Kajüte, Cockpit mit Steuerrad, gewölbte Segel mit Latten, Wanten und Stage."""
    t = Teile()
    on = t.on

    def station(z, w, k, rake=0.0, sheer=0.0):
        return (lambda v: z + rake * v, lambda v: w * (1 - k * (1 - v) ** 2), lambda v: -0.4 + (1.25 + sheer) * v)
    st = [station(-4.0, 1.0, 0.5, -0.3), station(-2.6, 1.22, 0.35), station(-0.5, 1.36, 0.3), station(1.2, 1.2, 0.4, 0.05, 0.02), station(2.6, 0.82, 0.6, 0.15, 0.08), station(3.7, 0.38, 0.8, 0.35, 0.14), station(4.2, 0.0, 1, 0.5, 0.18)]
    hull(on, st, [(0x7d2f26, 0, 0.34, 2), (WHITE, 0.34, 0.4, 1), (T, 0.4, 0.93, 4), (WHITE, 0.93, 1.0, 1)], 0xb98a55)
    for k in range(9):  # Fugen im Teakdeck
        x = -0.8 + k * 0.2
        beam(on(0x8a6238), (x, 0.862, -3.9), (x, 0.875, 1.6 - abs(x) * 0.5), 0.02, 0.012)
    on(WHITE).rbox((1.5, 0.42, 2.7), (0, 1.06, 0.7), 0.12)
    on(WHITE).rbox((1.2, 0.16, 2.2), (0, 1.3, 0.6), 0.07)
    for s in (-1, 1):
        for z in (-0.1, 0.7, 1.5):
            on(GLASS).rbox((0.02, 0.16, 0.5), (s * 0.755, 1.1, z), 0)
        on(0xa87040).rbox((0.36, 0.1, 1.7), (s * 0.62, 1.05, -2.3), 0.02)
        on(WHITE).rbox((0.12, 0.26, 2.2), (s * 0.86, 0.98, -2.2), 0.03)
        on(CHROME).tube([(s * 0.78, 1.1, -1.35), (s * 0.78, 1.26, -1.35)], 0.07, seg=8)
        pts = [(s * 0.95, 0.86, -3.9), (s * 1.2, 0.86, -2.2), (s * 1.27, 0.86, -0.4), (s * 1.08, 0.88, 1.5), (s * 0.66, 0.94, 3.0), (s * 0.12, 1.02, 4.5)]
        rail(on, pts, 0.55, 0.022, CHROME)
        for z in (-0.4, 1.2):
            on(WHITE).tube([(s * (1.38 if z < 0 else 1.27), 0.62, z), (s * (1.38 if z < 0 else 1.27), 0.2, z)], 0.09, seg=8)
        beam(on(CHROME), (s * 1.22, 0.9, 0.9), (s * 0.05, 11.7, 0.9), 0.014, 0.014)
        beam(on(CHROME), (s * 1.2, 0.9, 0.5), (s * 0.6, 6.6, 0.9), 0.012, 0.012)
        beam(on(CHROME), (s * 0.05, 6.6, 0.9), (s * 0.62, 6.7, 0.85), 0.05, 0.035)
    on(0xd8d2c4).rbox((0.9, 0.05, 1.8), (0, 0.9, -2.3), 0)
    on(WHITE).rbox((0.24, 0.62, 0.2), (0, 1.15, -2.9), 0.04)
    for ring in (0.34,):
        on(CHROME).tube([(ring * math.cos(k / 16 * TAU), 1.45 + ring * math.sin(k / 16 * TAU), -3.02) for k in range(17)], 0.018, seg=5, caps=False)
        for k in range(3):
            a = k / 3 * math.pi
            beam(on(CHROME), (ring * math.cos(a), 1.45 + ring * math.sin(a), -3.02), (-ring * math.cos(a), 1.45 - ring * math.sin(a), -3.02), 0.014, 0.014)
    beam(on(0x2f6f9a), (0, 1.0, -4.1), (0, 2.1, -4.35), 0.025, 0.025)
    on(0x2a4a9a).face([(0, 2.05, -4.34), (0, 1.65, -4.25), (0.0, 1.6, -4.85), (0.0, 2.0, -4.95)], (1, 0, 0))
    on(0x2a4a9a).face([(-0.01, 2.05, -4.34), (-0.01, 1.65, -4.25), (-0.01, 1.6, -4.85), (-0.01, 2.0, -4.95)], (-1, 0, 0))
    on(CHROME).tube([(0, 0.9, 0.9), (0, 12.0, 0.9)], lambda u: 0.075 - 0.025 * u, seg=8)
    on(CHROME).tube([(0.0, 1.95, 0.85), (0.66, 1.9, -3.35)], 0.055, seg=7)
    beam(on(CHROME), (0, 11.8, 0.92), (0, 1.0, 4.65), 0.014, 0.014)
    beam(on(CHROME), (0, 11.9, 0.88), (0, 0.95, -4.2), 0.012, 0.012)

    def sail(a, b, c, depth, mat):
        """Dreieckssegel (Hals a, Schothorn b, Kopf c) mit Wölbung nach +x, beidseitig."""
        n = 8
        rows = []
        for i in range(n + 1):
            v = i / n
            row = []
            for j in range(n + 1):
                u = j / n
                p = [a[q] + (b[q] - a[q]) * u * (1 - v) + (c[q] - a[q]) * v for q in range(3)]
                p[0] += depth * math.sin(math.pi * min(1, u * 0.9 + 0.05)) * (1 - v) ** 0.7
                if u > 0.5:
                    p[2] -= 0.28 * math.sin(math.pi * v) * (u - 0.5) * 2 * (1 if b[2] < a[2] else 0)
                row.append(tuple(p))
            rows.append(row)
        on(mat).grid(rows, (1, 0, 0))
        on(mat).grid([[(p[0] - 0.012, p[1], p[2]) for p in r] for r in rows], (-1, 0, 0))
        for i in (2, 4, 6):  # Nähte
            for x, d in ((0.012, 1), (-0.024, -1)):
                for p, q in zip(rows[i], rows[i][1:]):
                    on(0xcfcabc).face([(p[0] + x, p[1] - 0.02, p[2]), (q[0] + x, q[1] - 0.02, q[2]), (q[0] + x, q[1] + 0.02, q[2]), (p[0] + x, p[1] + 0.02, p[2])], (d, 0, 0))
    sail((0.02, 2.05, 0.8), (0.64, 2.0, -3.3), (0.0, 11.6, 0.85), 0.42, 0xf6f3ea)
    sail((0.05, 1.5, 4.4), (0.75, 1.75, 1.2), (0.0, 10.6, 1.35), 0.4, 0xf1ede2)
    t.text(RED, lambda u, v, o: (0.5 + o, 7.2 + v, -0.5 - u), 'GER 27', 0, 0, 0.5)
    return t.skins


def cutter():
    """Fischkutter, 16 m: Holzrumpf mit Scheuerleiste, Steuerhaus, Netztrommel, Ausleger mit Netzen, Fischkisten, Rettungsring, Möwensitz."""
    t = Teile()
    on = t.on

    def station(z, w, k, rake=0.0, sheer=0.0):
        return (lambda v: z + rake * v, lambda v: w * (1 - k * (1 - v) ** 1.8), lambda v: -0.6 + (2.4 + sheer) * v)
    st = [station(-7.0, 2.0, 0.45, -0.6, 0.1), station(-4.5, 2.35, 0.25), station(-1, 2.42, 0.2), station(2, 2.4, 0.25, 0, 0.1), station(4.4, 1.95, 0.45, 0.3, 0.4), station(6.2, 1.1, 0.7, 0.8, 0.8), station(7.1, 0.0, 1, 1.2, 1.0)]
    hull(on, st, [(0x7d2f26, 0, 0.3, 2), (WHITE, 0.3, 0.34, 1), (0x2f5f7a, 0.34, 0.86, 4), (WHITE, 0.86, 1.0, 1)], 0x8a6a48)
    side = lambda z: next(((a[1](1) + (b[1](1) - a[1](1)) * (z - a[0](1)) / (b[0](1) - a[0](1)), a[2](1) + (b[2](1) - a[2](1)) * (z - a[0](1)) / (b[0](1) - a[0](1))) for a, b in zip(st, st[1:]) if a[0](1) <= z <= b[0](1)), (0, 2.8))  # noqa: E731
    zs = [-7.5, -5.5, -3.5, -1, 1.5, 3.5, 5, 6.3, 7.4, 8.3]
    for s in (-1, 1):
        P = [(s * side(z)[0], side(z)[1], z) for z in zs]
        for a, b in zip(P, P[1:]):  # Schanzkleid mit Handlauf, Scheuerleiste
            for d in (0, 0.09):
                on(WHITE if d == 0 else 0xb8c4c4).face([(a[0] - s * d, a[1], a[2]), (b[0] - s * d, b[1], b[2]), (b[0] - s * d, b[1] + 0.6, b[2]), (a[0] - s * d, a[1] + 0.6, a[2])], (s if d == 0 else -s, 0, 0))
            beam(on(0x8a5a30), (a[0] - s * 0.04, a[1] + 0.62, a[2]), (b[0] - s * 0.04, b[1] + 0.62, b[2]), 0.2, 0.08)
            beam(on(0x8a5a30), (a[0] + s * 0.03, a[1] - 0.3, a[2]), (b[0] + s * 0.03, b[1] - 0.3, b[2]), 0.12, 0.14)
        for z in (-4.5, -1.5, 1.6):  # Reifen als Fender
            on(BLACK).tube([(s * 2.52, 1.05 + 0.34 * math.cos(k / 12 * TAU), z + 0.34 * math.sin(k / 12 * TAU)) for k in range(13)], 0.11, seg=6, caps=False)
            beam(on(0xb8a070), (s * 2.5, 1.4, z), (s * 2.4, 2.35, z), 0.03, 0.03)
    on(WHITE).face([(-2.0, 1.9, -7.62), (2.0, 1.9, -7.62), (2.0, 2.5, -7.62), (-2.0, 2.5, -7.62)], (0, 0, -1))
    on(0xb8c4c4).face([(-2.0, 1.9, -7.53), (2.0, 1.9, -7.53), (2.0, 2.5, -7.53), (-2.0, 2.5, -7.53)], (0, 0, 1))
    for k in range(9):
        beam(on(0x6a5036), (-2.0 + k * 0.5, 1.83, -7.2), (-2.0 + k * 0.5, 1.86, 3.0), 0.03, 0.02)
    # Steuerhaus
    on(WHITE).rbox((2.8, 2.7, 3.0), (0, 3.2, 2.2), 0.04)
    on(0x2f5f7a).rbox((2.86, 0.5, 3.06), (0, 2.2, 2.2), 0)
    on(0xc2482c).rbox((3.3, 0.16, 3.6), (0, 4.62, 2.2), 0.04)
    for x in (-0.88, 0, 0.88):
        on(GLASS).rbox((0.76, 0.8, 0.04), (x, 3.8, 3.72), 0)
        on(GLASS).rbox((0.04, 0.8, 0.78), (1.42, 3.8, 2.2 + x), 0)
        on(GLASS).rbox((0.04, 0.8, 0.78), (-1.42, 3.8, 2.2 + x), 0)
    on(0x7a4a28).rbox((0.8, 1.9, 0.05), (0.5, 2.85, 0.69), 0)
    on(GLASS).rbox((0.5, 0.5, 0.02), (0.5, 3.4, 0.66), 0)
    for k in range(17):
        a, b = k / 16 * TAU, (k + 1) / 16 * TAU
        if k < 16:
            beam(on(ORANGE if (k // 2) % 2 else WHITE), (-0.65 + 0.3 * math.cos(a), 3.2 + 0.3 * math.sin(a), 0.64), (-0.65 + 0.3 * math.cos(b), 3.2 + 0.3 * math.sin(b), 0.64), 0.1, 0.1)
    on(WHITE).tube([(0.9, 4.7, 1.6), (0.9, 5.3, 1.6)], 0.05, seg=6)
    on(WHITE).tube([(0.9, 5.3, 1.6), (0.9, 5.42, 1.6)], 0.36, seg=12)
    beam(on(CHROME), (-1.1, 4.7, 1.2), (-1.15, 7.8, 1.0), 0.025, 0.025)
    on(DARK).tube([(-0.7, 4.7, 1.0), (-0.7, 5.6, 1.0), (-0.75, 5.75, 0.8)], 0.1, seg=8)
    for x in (-0.9, 0.0, 0.9):
        on(CHROME).tube([(x, 4.78, 3.7), (x, 4.78, 3.86)], lambda u: 0.07 + 0.05 * u, seg=8)
    # Mast, Ausleger, Netze
    on(YELLOW).tube([(0, 1.8, -1.5), (0, 8.5, -1.5)], lambda u: 0.14 - 0.05 * u, seg=9)
    for s in (-1, 1):
        beam(on(YELLOW), (0, 2.6, -1.5), (s * 3.6, 5.6, -4.6), 0.14, 0.14)
        beam(on(DARK), (0, 8.2, -1.5), (s * 3.6, 5.6, -4.6), 0.025, 0.025)
        beam(on(DARK), (0, 8.2, -1.5), (s * 2.2, 2.4, 0.4), 0.025, 0.025)
        for j in range(9):  # aufgehängtes Netz
            u = j / 8
            top = (s * (1.4 + 2.0 * u), 3.75 + 1.7 * u, -2.7 - 1.75 * u)
            for i in range(2):
                e = (top[0] * 0.9 + (0.16 if i else -0.16), 2.0 + 1.1 * abs(u - 0.4), top[2] - 0.1)
                beam(on(0x2f7a5a), top, e, 0.025, 0.025)
        for i in range(4):
            v = (i + 1) / 5
            pts = [(s * (1.4 + 2.0 * u) * (1 - 0.1 * v), 3.75 + 1.7 * u - v * (1.75 + 1.7 * u - 1.1 * abs(u - 0.4)), -2.7 - 1.75 * u) for u in (0, 0.25, 0.5, 0.75, 1)]
            for a, b in zip(pts, pts[1:]):
                beam(on(0x2f7a5a), a, b, 0.025, 0.025)
    beam(on(DARK), (0, 8.4, -1.5), (0, 3.2, 8.4), 0.025, 0.025)
    beam(on(DARK), (0, 8.4, -1.5), (0, 2.5, -7.5), 0.025, 0.025)
    # Netztrommel
    for s in (-1, 1):
        on(0x3a6a8a).tube([(s * 1.15, 2.7, -5.8), (s * 1.22, 2.7, -5.8)], 0.8, seg=14)
        beam(on(0x3a6a8a), (s * 1.3, 1.8, -5.8), (s * 1.3, 2.75, -5.8), 0.16, 0.3)
    on(0x2f7a5a).tube([(-1.12, 2.7, -5.8), (1.12, 2.7, -5.8)], 0.55, seg=14)
    for k in range(6):
        on(ORANGE).ellipsoid((-0.9 + k * 0.36, 2.7 + 0.56 * math.sin(k * 1.3 + 0.6), -5.8 + 0.56 * math.cos(k * 1.3 + 0.6)), (0.12, 0.12, 0.12), 7, 5)
    # Luke, Fischkisten, Taue
    on(0x6a7a80).rbox((1.7, 0.4, 1.7), (0, 2.02, -3.2), 0.03)
    on(0x55646a).rbox((1.8, 0.08, 1.8), (0, 2.25, -3.2), 0.02)
    for k, (x, z, y, c) in enumerate(((-1.7, -1.4, 0, 0x2f6fb5), (-1.7, -1.4, 0.3, 0xe0ac2a), (-1.7, -0.5, 0, 0x2f6fb5), (1.75, -1.0, 0, 0xe0ac2a), (1.75, -1.0, 0.3, 0x2f6fb5), (1.75, -1.0, 0.6, 0x2f6fb5))):
        on(c).rbox((0.6, 0.26, 0.84), (x, 1.97 + y, z), 0.02)
        on(0xa8b8c4).rbox((0.52, 0.02, 0.76), (x, 2.1 + y, z), 0)
    for r in (0.34, 0.26, 0.18):
        on(0xb8a070).tube([(1.4 + r * math.cos(k / 12 * TAU), 1.9 + (0.34 - r) * 0.4, -4.6 + r * math.sin(k / 12 * TAU)) for k in range(13)], 0.045, seg=5, caps=False)
    on(DARK).tube([(0, 2.6, 6.2), (0, 3.1, 6.2)], 0.16, seg=8)
    for s in (-1, 1):
        t.text(WHITE, lambda u, v, o, s=s: (s * (side(3.2 - s * u)[0] + 0.07 + o), 1.2 + v, 3.2 - s * u), 'HAI 7', 0, 0, 0.42)
    return t.skins


def buoy():
    """Fahrwassertonne: Schwimmkörper mit Wulst und Hebeaugen, Gittergestell, Radarreflektor; Weiß nimmt die Tonnenfarbe an."""
    t = Teile()
    on = t.on
    W = 0xffffff
    lathe(on(W), [(0.6, -0.7), (0.9, -0.45), (0.92, 0.35), (0.84, 0.52), (0.5, 0.6), (0, 0.62)], seg=20)
    lathe(on(0x3a3c40), [(0.9, -0.06), (0.99, -0.02), (0.99, 0.12), (0.9, 0.16)], seg=20)
    for k in range(4):
        a = k / 4 * TAU + 0.4
        c, s = math.cos(a), math.sin(a)
        beam(on(W), (0.6 * c, 0.55, 0.6 * s), (0.2 * c, 2.45, 0.2 * s), 0.07, 0.07)
        b = a + TAU / 4
        for y0, y1, r0, r1 in ((0.7, 1.55, 0.57, 0.39), (1.55, 2.3, 0.39, 0.24)):
            beam(on(W), (r0 * c, y0, r0 * s), (r1 * math.cos(b), y1, r1 * math.sin(b)), 0.035, 0.035)
        for y, r in ((1.55, 0.39), (2.3, 0.24)):
            beam(on(W), (r * c, y, r * s), (r * math.cos(b), y, r * math.sin(b)), 0.045, 0.045)
        on(0x9a9ea2).tube([(0.72 * c, 0.52, 0.72 * s), (0.72 * c, 0.68, 0.72 * s)], 0.05, seg=5)
    for a in (0.4, 0.4 + TAU / 4):  # Radarreflektor
        c, s = math.cos(a) * 0.26, math.sin(a) * 0.26
        for q in (1, -1):
            on(0xc8c8c8).face([(-c, 1.65, -s), (c, 1.65, s), (c, 2.15, s), (-c, 2.15, -s)], (-s * q, 0, c * q))
    lathe(on(0x555a5e), [(0.3, 2.45), (0.3, 2.55), (0.2, 2.6), (0, 2.6)], seg=12)
    on(W).rbox((0.4, 0.3, 0.02), (0, 1.15, 0.5), 0)
    return t.skins


MODELS = {'Containerfrachter': (freighter, 500), 'Segelyacht': (yacht, 2500), 'Fischkutter': (cutter, 3400), 'Fahrwassertonne': (buoy, 5000)}


def main():
    sc = scene()
    models = {}
    for name, (build, scale) in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': scale}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('SHIPS_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'ships.bin'))
    print('SHIPS', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
