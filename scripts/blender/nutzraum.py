"""Geräte für Fitnessstudio und Kindergarten; `raeume.py` schreibt sie mit nach src/world/rooms.bin. Meter, Fuß bei y = 0, Vorderseite +z."""
import math

from autos import TAU
from karosserie import Teile
from stadttechnik import lathe

BLACK, DARK, STEEL, CHROME, WHITE = 0x17181a, 0x2a2d31, 0x8d949b, 0xc9ced3, 0xf0efe8
RED, YELLOW, BLUE, GREEN, WOOD = 0xc8281c, 0xf2c200, 0x2f80c8, 0x3fa34d, 0xc49a62
T, T2 = 'stoff', 'stoff2'


def cable_tower():
    """Kraftstation 1,3 x 2,2 x 1,5 m: Rahmen, Gewichtsblock mit Führungen, Latzug, Sitz mit Kniepolster."""
    t = Teile()
    on = t.on
    for x in (-0.55, 0.55):
        on(DARK).rbox((0.08, 0.06, 1.4), (x, 0.03, 0.0), 0.012)
        on(DARK).rbox((0.07, 2.1, 0.09), (x, 1.1, -0.55), 0.012)
        on(BLACK).rbox((0.1, 0.065, 0.08), (x, 0.034, 0.68), 0.012)
    for y in (0.06, 2.12):
        on(DARK).rbox((1.17, 0.08, 0.09), (0, y, -0.55), 0.012)
    on(DARK).rbox((0.07, 0.08, 1.0), (0, 2.12, -0.1), 0.012)
    for k in range(13):  # Gewichtsblock
        on(BLACK if k % 2 else 0x222428).rbox((0.36, 0.042, 0.12), (0, 0.17 + k * 0.047, -0.55), 0.006)
        on(WHITE).rbox((0.05, 0.016, 0.004), (0.1, 0.17 + k * 0.047, -0.488), 0)
    on(YELLOW).tube([(0, 0.405, -0.49), (0, 0.405, -0.43)], 0.009, seg=8)
    on(YELLOW).ellipsoid((0, 0.405, -0.425), (0.018, 0.018, 0.014), 10, 6)
    for x in (-0.13, 0.13):
        on(CHROME).tube([(x, 0.1, -0.55), (x, 2.08, -0.55)], 0.011, seg=8, caps=False)
    for z in (-0.55, 0.34):  # Rollen und Seil
        on(STEEL).tube([(-0.018, 2.05, z), (0.018, 2.05, z)], 0.062, seg=16)
        on(BLACK).tube([(-0.022, 2.05, z), (0.022, 2.05, z)], 0.02, seg=10)
    on(BLACK).tube([(0, 0.78, -0.49), (0, 2.05, -0.49), (0, 2.112, -0.55), (0, 2.112, 0.34), (0, 2.05, 0.402), (0, 1.86, 0.402)], 0.006, seg=5, caps=False)
    on(CHROME).tube([(-0.56, 1.72, 0.4), (-0.42, 1.83, 0.4), (0.42, 1.83, 0.4), (0.56, 1.72, 0.4)], 0.014, seg=8)
    for s in (-1, 1):
        on(BLACK).tube([(s * 0.57, 1.712, 0.4), (s * 0.43, 1.822, 0.4)], 0.019, seg=8)
    on(DARK).rbox((0.07, 0.42, 0.07), (0, 0.24, 0.36), 0.01)
    on(DARK).rbox((0.07, 0.06, 0.9), (0, 0.05, 0.1), 0.01)
    on(T).rbox((0.36, 0.075, 0.38), (0, 0.48, 0.38), 0.03)
    on(DARK).rbox((0.05, 0.34, 0.05), (0, 0.62, 0.13), 0.01)
    for s in (-1, 1):
        on(T).tube([(s * 0.04, 0.72, 0.16), (s * 0.27, 0.72, 0.16)], 0.06, seg=14)
    on(T).rbox((0.34, 0.6, 0.06), (0, 1.18, -0.44), 0.025)
    return t.skins


def punching_bag():
    """Boxsack am Ständer 1,1 x 2,15 x 1,3 m."""
    t = Teile()
    on = t.on
    on(DARK).rbox((1.0, 0.05, 0.12), (0, 0.025, -0.55), 0.01)
    for s in (-1, 1):
        on(DARK).rbox((0.09, 0.05, 1.2), (s * 0.48, 0.025, 0.0), 0.01)
        on(BLACK).tube([(s * 0.48, 0.05, -0.45), (s * 0.48, 0.11, -0.45)], 0.17, seg=20)
        on(STEEL).tube([(s * 0.48, 0.11, -0.45), (s * 0.48, 0.2, -0.45)], 0.025, seg=10)
    on(DARK).rbox((0.09, 2.05, 0.09), (0, 1.05, -0.55), 0.012)
    on(DARK).rbox((0.08, 0.08, 0.75), (0, 2.08, -0.22), 0.012)
    on(DARK).tube([(0, 1.72, -0.52), (0, 2.05, -0.2)], 0.022, seg=8)
    on(CHROME).ellipsoid((0, 2.02, 0.08), (0.025, 0.03, 0.025), 10, 6)
    for k in range(4):
        a = k / 4 * TAU + 0.4
        on(CHROME).tube([(0, 2.0, 0.08), (0.14 * math.cos(a), 1.66, 0.08 + 0.14 * math.sin(a))], 0.006, seg=5)
    lathe(on(T), [(0.0, 1.66), (0.15, 1.655), (0.172, 1.63), (0.178, 1.2), (0.182, 0.8), (0.178, 0.56), (0.16, 0.53), (0.0, 0.52)][::-1], z=0.08, seg=24)
    for y in (1.52, 1.05, 0.68):
        lathe(on(BLACK), [(0.1835, y - 0.03), (0.186, y - 0.026), (0.186, y + 0.026), (0.1835, y + 0.03)], z=0.08, seg=24)
    on(WHITE).rbox((0.13, 0.13, 0.006), (0, 1.3, 0.264), 0.002)
    return t.skins


def rower():
    """Rudergerät 0,6 x 1,1 x 2,3 m, Schwungrad an der Wandseite (-z)."""
    t = Teile()
    on = t.on
    on(CHROME).rbox((0.09, 0.07, 1.75), (0, 0.33, 0.3), 0.012)
    on(DARK).rbox((0.56, 0.05, 0.07), (0, 0.03, 1.1), 0.012)
    on(DARK).tube([(0, 0.05, 1.1), (0, 0.3, 1.08)], 0.03, seg=8)
    on(DARK).rbox((0.56, 0.05, 0.07), (0, 0.03, -0.98), 0.012)
    for s in (-1, 1):
        on(DARK).tube([(s * 0.16, 0.05, -0.98), (s * 0.05, 0.35, -0.62)], 0.022, seg=8)
        on(DARK).rbox((0.12, 0.04, 0.3), (s * 0.15, 0.34, -0.22), 0.012, 0.75)
        on(BLACK).tube([(s * 0.09, 0.4, -0.24), (s * 0.15, 0.44, -0.2), (s * 0.21, 0.4, -0.24)], 0.014, seg=5)
    on(DARK).tube([(-0.09, 0.42, -0.82), (0.09, 0.42, -0.82)], 0.3, seg=26)
    for s in (-1, 1):
        for k in range(12):
            a = k / 12 * TAU
            on(BLACK).rbox((0.004, 0.13, 0.03), (s * 0.092, 0.42 + 0.17 * math.sin(a), -0.82 + 0.17 * math.cos(a)), 0, -a + math.pi / 2)
        on(T).tube([(s * 0.088, 0.42, -0.82), (s * 0.096, 0.42, -0.82)], 0.07, seg=16)
    on(T).rbox((0.32, 0.055, 0.25), (0, 0.42, 0.62), 0.024)
    on(BLACK).rbox((0.2, 0.05, 0.18), (0, 0.375, 0.62), 0.01)
    on(BLACK).tube([(-0.22, 0.56, -0.38), (0.22, 0.56, -0.38)], 0.017, seg=8)
    on(STEEL).tube([(0, 0.56, -0.38), (0, 0.53, -0.62)], 0.005, seg=4)
    on(DARK).tube([(0, 0.66, -0.78), (0, 1.02, -0.6)], 0.018, seg=7)
    on(DARK).rbox((0.2, 0.17, 0.035), (0, 1.08, -0.57), 0.012, -0.25)
    on('schirm').rbox((0.16, 0.12, 0.004), (0, 1.085, -0.551), 0, -0.25)
    return t.skins


def exercise_bike():
    """Fahrrad-Ergometer 0,55 x 1,4 x 1,2 m, Lenker zur Wandseite (-z)."""
    t = Teile()
    on = t.on
    for z in (-0.5, 0.5):
        on(DARK).rbox((0.52, 0.05, 0.08), (0, 0.03, z), 0.014)
        for s in (-1, 1):
            on(BLACK).rbox((0.05, 0.06, 0.1), (s * 0.25, 0.032, z), 0.014)
    on(DARK).rbox((0.09, 0.08, 1.0), (0, 0.09, 0.0), 0.02)
    on(T).tube([(-0.05, 0.34, -0.3), (0.05, 0.34, -0.3)], 0.25, seg=26)
    for s in (-1, 1):
        on(BLACK).tube([(s * 0.05, 0.34, -0.3), (s * 0.058, 0.34, -0.3)], 0.17, seg=22)
        on(CHROME).tube([(s * 0.058, 0.34, -0.3), (s * 0.064, 0.34, -0.3)], 0.05, seg=14)
    on(T).rbox((0.09, 0.3, 0.42), (0, 0.38, 0.04), 0.03)
    for s in (-1, 1):
        d = 1 if s > 0 else -1
        on(CHROME).tube([(s * 0.05, 0.33, 0.02), (s * 0.1, 0.33, 0.02), (s * 0.11, 0.33 - d * 0.12, 0.02 + d * 0.1)], 0.013, seg=7)
        on(BLACK).rbox((0.1, 0.025, 0.11), (s * 0.17, 0.33 - d * 0.12, 0.02 + d * 0.1), 0.008)
    on(CHROME).tube([(0, 0.45, 0.16), (0, 0.9, 0.3)], 0.022, seg=9)
    on(BLACK).rbox((0.22, 0.06, 0.2), (0, 0.93, 0.36), 0.028)
    on(BLACK).rbox((0.08, 0.05, 0.16), (0, 0.935, 0.22), 0.022)
    on(CHROME).tube([(0, 0.5, -0.24), (0, 1.08, -0.4)], 0.022, seg=9)
    on(BLACK).tube([(-0.24, 1.14, -0.18), (-0.22, 1.1, -0.38), (0, 1.08, -0.42), (0.22, 1.1, -0.38), (0.24, 1.14, -0.18)], 0.016, seg=8)
    on(DARK).rbox((0.24, 0.18, 0.04), (0, 1.24, -0.42), 0.014, -0.35)
    on('schirm').rbox((0.19, 0.12, 0.004), (0, 1.247, -0.397), 0, -0.35)
    return t.skins


def playhouse():
    """Spielhaus 1,5 x 1,75 x 1,3 m: Bretterwände, Bogentür, Fenster mit Läden und Blumenkasten, Schindeldach, Schornstein."""
    t = Teile()
    on = t.on
    W, D, H = 0.66, 0.52, 1.05
    on(WOOD).rbox((1.5, 0.05, 1.24), (0, 0.025, 0.02), 0.01)

    def wall(p0, p1, out):
        n = max(3, round(math.dist(p0, p1) / 0.1))
        for k in range(n):
            a, b = k / n, (k + 0.94) / n
            q = lambda u, y, o: (p0[0] + (p1[0] - p0[0]) * u + out[0] * o, y, p0[1] + (p1[1] - p0[1]) * u + out[1] * o)
            top = lambda u: H + (0.52 * (1 - abs(2 * u - 1)) if out[1] else 0)
            on(T).face([q(a, 0.05, 0.012), q(b, 0.05, 0.012), q(b, top(b), 0.012), q(a, top(a), 0.012)], (out[0], 0, out[1]))
            on(T2).face([q(b, 0.05, 0.004), q((k + 1) / n, 0.05, 0.004), q((k + 1) / n, top((k + 1) / n), 0.004), q(b, top(b), 0.004)], (out[0], 0, out[1]))
    wall((-W, D), (W, D), (0, 1))
    wall((W, -D), (-W, -D), (0, -1))
    wall((W, D), (W, -D), (1, 0))
    wall((-W, -D), (-W, D), (-1, 0))
    for s in (-1, 1):  # Dach mit Schindelreihen
        for r in range(6):
            x0, x1 = 0.8 * (1 - r / 6), 0.8 * (1 - (r + 1.12) / 6)
            y = lambda x: H + 0.55 - abs(x) * 0.79
            for k in range(11):
                z0 = -0.66 + k * 0.12 + (0.06 if r % 2 else 0)
                z1 = min(z0 + 0.114, 0.68)
                on((RED, 0xb52318, 0xd6402f)[(k * 5 + r * 3) % 3]).face([(s * x0, y(x0) + 0.03, z0), (s * x0, y(x0) + 0.03, z1), (s * max(x1, 0), y(max(x1, 0)) + 0.014, z1), (s * max(x1, 0), y(max(x1, 0)) + 0.014, z0)], (s * 0.79, 1, 0))
        for z in (-0.66, 0.68):  # Ortgang
            on(WHITE).tube([(s * 0.82, H + 0.55 - 0.82 * 0.79, z), (0, H + 0.57, z)], 0.026, seg=4)
        on(WHITE).tube([(s * 0.81, H - 0.08, -0.66), (s * 0.81, H - 0.08, 0.68)], 0.02, seg=4)
    on(RED).tube([(0, H + 0.575, -0.67), (0, H + 0.575, 0.69)], 0.03, seg=6)
    n = 8  # Bogentür
    arch = [(-0.42, 0.05)] + [(-0.22 - 0.2 * math.cos(k / n * math.pi), 0.66 + 0.2 * math.sin(k / n * math.pi)) for k in range(n + 1)] + [(-0.02, 0.05)]
    on(BLUE).face([(x, y, D + 0.03) for x, y in arch], (0, 0, 1))
    on(WHITE).tube([(x, y, D + 0.03) for x, y in arch], 0.018, seg=5)
    for x in (-0.32, -0.22, -0.12):
        on(0x24649c).rbox((0.008, 0.6, 0.004), (x, 0.36, D + 0.032), 0)
    on(YELLOW).ellipsoid((-0.08, 0.42, D + 0.045), (0.018, 0.018, 0.018), 8, 6)
    on(0xbfe0f0).rbox((0.3, 0.3, 0.008), (0.32, 0.66, D + 0.022), 0)  # Fenster
    for a, b in (((0.32, 0.02, 0.02), (0.32, 0.51)), ((0.32, 0.02, 0.02), (0.32, 0.81)), ((0.02, 0.32, 0.02), (0.17, 0.66)), ((0.02, 0.32, 0.02), (0.47, 0.66)), ((0.014, 0.3, 0.02), (0.32, 0.66)), ((0.3, 0.014, 0.02), (0.32, 0.66))):
        on(WHITE).rbox(a, (b[0], b[1], D + 0.03), 0.004)
    for s in (-1, 1):
        on(GREEN).rbox((0.11, 0.32, 0.016), (0.32 + s * 0.225, 0.66, D + 0.026), 0.004)
        for k in range(4):
            on(0x2f7d3b).rbox((0.08, 0.02, 0.006), (0.32 + s * 0.225, 0.56 + k * 0.065, D + 0.036), 0)
    on(WOOD).rbox((0.4, 0.09, 0.09), (0.32, 0.45, D + 0.06), 0.01)
    for k in range(7):
        x = 0.16 + k * 0.053
        on(0x3f8f46).ellipsoid((x, 0.51, D + 0.06), (0.03, 0.03, 0.03), 6, 4)
        on((RED, YELLOW, 0xf08a9c, 0xb455e0)[k % 4]).ellipsoid((x, 0.545, D + 0.075), (0.018, 0.018, 0.018), 6, 4)
    on(0xb0563c).rbox((0.14, 0.34, 0.14), (0.38, H + 0.46, -0.3), 0.01)
    on(WHITE).rbox((0.18, 0.04, 0.18), (0.38, H + 0.64, -0.3), 0.01)
    return t.skins


def rocking_horse():
    """Schaukelpferd 0,35 x 0,85 x 1,0 m, Blick nach +z."""
    t = Teile()
    on = t.on
    for s in (-1, 1):  # Kufen
        path = [(s * 0.15, 0.03 + 0.42 * (1 - math.cos(a)), 0.95 * math.sin(a)) for a in [(-0.55 + 1.1 * k / 12) for k in range(13)]]
        on(RED).tube(path, 0.022, seg=6)
        for z, x in ((-0.26, 0.09), (0.26, 0.09)):
            on(WOOD).tube([(s * 0.15, 0.06, z * 1.25), (s * x, 0.42, z * 0.8)], 0.024, seg=7)
    for z in (-0.33, 0.33):
        on(RED).tube([(-0.15, 0.07, z), (0.15, 0.07, z)], 0.016, seg=6)
    on(T).ellipsoid((0, 0.5, 0.0), (0.13, 0.125, 0.33), 16, 10)
    on(T).tube([(0, 0.53, 0.22), (0, 0.68, 0.33), (0, 0.79, 0.38)], lambda u: 0.095 - 0.03 * u, seg=12)
    on(T).ellipsoid((0, 0.8, 0.45), (0.062, 0.075, 0.13), 12, 8)
    for s in (-1, 1):
        on(T).tube([(s * 0.035, 0.86, 0.38), (s * 0.045, 0.93, 0.37)], lambda u: 0.022 * (1.02 - u), seg=6)
        on(BLACK).ellipsoid((s * 0.056, 0.82, 0.47), (0.01, 0.014, 0.014), 6, 5)
        on(BLACK).ellipsoid((s * 0.03, 0.775, 0.565), (0.008, 0.008, 0.006), 5, 4)
    for k in range(7):  # Mähne
        u = k / 6
        on(0x6a3a1c).ellipsoid((0, 0.88 - 0.28 * u, 0.36 - 0.13 * u - 0.03), (0.026, 0.055, 0.045), 7, 5)
    on(0x6a3a1c).tube([(0, 0.55, -0.31), (0, 0.5, -0.41), (0, 0.34, -0.42)], lambda u: 0.035 * (1.1 - 0.8 * u), seg=7)
    on(BLUE).ellipsoid((0, 0.6, -0.03), (0.115, 0.05, 0.15), 12, 6)
    on(RED).ellipsoid((0, 0.65, -0.03), (0.075, 0.03, 0.1), 10, 6)
    on(WOOD).tube([(-0.17, 0.75, 0.3), (0.17, 0.75, 0.3)], 0.016, seg=7)
    return t.skins


def toy_shelf():
    """Spielzeugregal 1,6 x 0,95 x 0,4 m: bunte Kisten, Ball, Teddy, Ringpyramide, Bücher."""
    t = Teile()
    on = t.on
    for x in (-0.78, -0.26, 0.26, 0.78):
        on(WOOD).rbox((0.03, 0.9, 0.38), (x, 0.47, 0.2), 0.006)
    for y in (0.04, 0.47, 0.92):
        on(WOOD).rbox((1.6, 0.03, 0.4), (0, y, 0.2), 0.006)
    on(0xe8d6b4).rbox((1.56, 0.86, 0.01), (0, 0.48, 0.015), 0)
    for k, c in enumerate((RED, YELLOW, BLUE)):  # Kisten unten
        x = -0.52 + k * 0.52
        on(c).rbox((0.44, 0.26, 0.32), (x, 0.19, 0.21), 0.02)
        on(BLACK).rbox((0.14, 0.035, 0.004), (x, 0.25, 0.371), 0)
        for j in range(4):
            on((GREEN, 0xf08a9c, YELLOW, 0xb455e0)[(j + k) % 4]).ellipsoid((x - 0.14 + j * 0.095, 0.33, 0.2 + 0.05 * (j % 2)), (0.055, 0.05, 0.055), 8, 6)
    for k in range(9):  # Bilderbücher
        on((RED, BLUE, GREEN, YELLOW, 0xf08a9c)[k % 5]).rbox((0.03, 0.24 + 0.03 * (k % 3), 0.2), (-0.7 + k * 0.04, 0.61 + 0.015 * (k % 3), 0.2), 0.003)
    for k, r in enumerate((0.085, 0.072, 0.059, 0.046)):  # Ringpyramide
        on((RED, YELLOW, GREEN, BLUE)[k]).ellipsoid((0.0, 0.515 + k * 0.045, 0.2), (r, 0.027, r), 14, 6)
    on(WOOD).ellipsoid((0, 0.7, 0.2), (0.022, 0.03, 0.022), 8, 5)
    for k, (x, y) in enumerate(((0.38, 0.54), (0.5, 0.54), (0.62, 0.54), (0.44, 0.65), (0.56, 0.65))):  # Würfel
        on((BLUE, RED, YELLOW, GREEN, 0xb455e0)[k]).rbox((0.105, 0.105, 0.105), (x, y, 0.2), 0.012)
    B = 0x9a6438  # Teddy
    on(B).ellipsoid((-0.45, 1.05, 0.2), (0.085, 0.11, 0.075), 12, 8)
    on(B).ellipsoid((-0.45, 1.2, 0.21), (0.072, 0.066, 0.064), 12, 8)
    on(0xd8b088).ellipsoid((-0.45, 1.185, 0.268), (0.032, 0.026, 0.02), 8, 5)
    for s in (-1, 1):
        on(B).ellipsoid((-0.45 + s * 0.055, 1.255, 0.2), (0.026, 0.026, 0.016), 8, 5)
        on(B).ellipsoid((-0.45 + s * 0.085, 1.07, 0.24), (0.03, 0.03, 0.055), 8, 5)
        on(B).ellipsoid((-0.45 + s * 0.055, 0.975, 0.28), (0.036, 0.036, 0.065), 8, 5)
        on(BLACK).ellipsoid((-0.45 + s * 0.025, 1.215, 0.268), (0.008, 0.008, 0.006), 5, 4)
    on(RED).ellipsoid((0.35, 1.05, 0.2), (0.11, 0.11, 0.11), 16, 10)  # Ball mit weißem Band
    lathe(on(WHITE), [(0.1105, 1.03), (0.112, 1.04), (0.112, 1.06), (0.1105, 1.07)], x=0.35, z=0.2, seg=18)
    return t.skins


NUTZRAUM = {
    'Kraftstation': cable_tower, 'Boxsack': punching_bag, 'Rudergeraet': rower, 'Ergometer': exercise_bike,
    'Spielhaus': playhouse, 'Schaukelpferd': rocking_horse, 'Spielzeugregal': toy_shelf,
}
