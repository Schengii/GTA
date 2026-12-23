"""Modelliert Fahrzeuge und Ausstattung von Flughafen und Militärbasis und schreibt src/world/apron.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/vorfeld.py
Maße in Metern, Boden bei y = 0, Vorderseite +z. `stoff` nimmt die Farbe der Aufstellung an, `stoff2` dieselbe dunkler.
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

TIRE, RIM, DARK, BLACK, STEEL, LIGHT = 0x17181a, 0xb4b9be, 0x34383d, 0x1b1d20, 0x8b9197, 0xd8dadb
RED, WHITE, YELLOW, GLASS, AMBER = 0xb8241e, 0xe9eaea, 0xe0ab10, 0x223038, 0xf0901a
T, T2 = 'stoff', 'stoff2'


def wheel(on, x, y, z, r=0.5, w=0.32, seg=14):
    """Rad mit Achse längs x; die Außenseite zeigt von der Fahrzeugmitte weg."""
    s = 1 if x > 0 else -1
    prof = [(-0.5, 0.86), (-0.42, 1.0), (0.42, 1.0), (0.5, 0.86), (0.5, 0.62)]
    def turn(mat, pts):
        rows = [[(x + s * a * w, y + b * r * math.cos(k / seg * TAU), z + b * r * math.sin(k / seg * TAU)) for k in range(seg + 1)] for a, b in pts]
        for (a0, b0), (a1, b1), p, q in zip(pts, pts[1:], rows, rows[1:]):
            for k in range(1, seg + 1):
                v = (k - 0.5) / seg * TAU
                on(mat).face([p[k - 1], p[k], q[k], q[k - 1]], (-(b1 - b0) * r * s if b1 != b0 else 0, (a1 - a0) * w * math.cos(v), (a1 - a0) * w * math.sin(v)))
    turn(TIRE, prof)
    turn(RIM, [(0.5, 0.62), (0.36, 0.55), (0.3, 0.22), (0.44, 0.2), (0.46, 0.0)])


def pane(on, pts, out, mat=GLASS, off=0.006):
    n = math.sqrt(sum(v * v for v in out))
    on(mat).face([tuple(p[i] + out[i] / n * off for i in range(3)) for p in pts], out)


def rail(on, path, h, r=0.02, mat=YELLOW, posts=True):
    on(mat).tube([(x, y + h, z) for x, y, z in path], r, seg=6)
    on(mat).tube([(x, y + h * 0.55, z) for x, y, z in path], r * 0.8, seg=5)
    if posts:
        for x, y, z in path:
            on(mat).tube([(x, y, z), (x, y + h, z)], r, seg=6)


def lamps(on, x, y, z, front=True, s=0.11):
    for sx in (-1, 1):
        on(0xf6f3e6 if front else 0xb0201a).ellipsoid((sx * x, y, z), (s, s * 0.8, 0.04), 10, 5)
        on(DARK).rbox((s * 2.4, s * 2.0, 0.05), (sx * x, y, z - (0.03 if front else -0.03)), 0.012)


def crash_tender():
    """Flugfeldlöschfahrzeug 6x6, 7,4 x 2,6 x 3,2 m, Front +z, Dachwerfer, Panoramascheibe."""
    t = Teile()
    on = t.on
    on(DARK).rbox((1.7, 0.35, 6.8), (0, 0.78, -0.05), 0.05)
    # Kabine: Seitenprofil (z, y), gewölbte Front
    hw = 1.25
    prof = [(1.55, 0.72), (3.45, 0.72), (3.66, 1.15), (3.5, 1.75), (3.0, 2.72), (2.6, 2.84), (1.55, 2.84)]
    for sx in (-1, 1):
        on(RED).face([(sx * hw, y, z) for z, y in prof], (sx, 0, 0))
        pane(on, [(sx * hw, 1.62, 1.95), (sx * hw, 1.62, 3.38), (sx * hw, 2.55, 2.93), (sx * hw, 2.55, 1.95)], (sx, 0, 0))
        on(RED).rbox((0.03, 1.02, 0.07), (sx * 1.262, 2.08, 2.55), 0.008)
        on(DARK).rbox((0.05, 0.05, 0.22), (sx * 1.27, 1.45, 2.2), 0.01)
        on(DARK).rbox((0.42, 0.06, 0.55), (sx * 1.1, 0.55, 2.3), 0.012)
        on(BLACK).rbox((0.08, 0.42, 0.22), (sx * 1.5, 2.2, 3.28), 0.03)
        on(BLACK).tube([(sx * 1.24, 2.45, 3.0), (sx * 1.5, 2.45, 3.25)], 0.02, seg=6)
    for (z0, y0), (z1, y1) in zip(prof, prof[1:]):
        out = (0, -(z1 - z0), y1 - y0)
        if z1 == 1.55 or z0 == 1.55:
            out = (0, 1 if y0 > 2 else -1, 0)
        on(RED).face([(-hw, y0, z0), (hw, y0, z0), (hw, y1, z1), (-hw, y1, z1)], out)
    pane(on, [(-1.16, 1.78, 3.485), (1.16, 1.78, 3.485), (1.1, 2.66, 3.03), (-1.1, 2.66, 3.03)], (0, 0.46, 0.89))
    on(BLACK).tube([(0, 1.8, 3.5), (0, 2.66, 3.05)], 0.018, seg=5)
    for sx in (-1, 1):
        on(BLACK).tube([(sx * 0.3, 1.76, 3.52), (sx * 0.75, 2.35, 3.22)], 0.012, seg=5)
    on(WHITE).rbox((2.52, 0.2, 0.05), (0, 1.36, 3.6), 0.012, -0.28)
    on(LIGHT).rbox((2.56, 0.3, 0.34), (0, 0.72, 3.6), 0.05)
    on(RED).tube([(0, 0.95, 3.7), (0, 1.0, 4.05)], 0.09, seg=10)
    on(DARK).tube([(0, 1.0, 4.03), (0, 1.0, 4.15)], 0.06, seg=10)
    lamps(on, 0.98, 1.1, 3.72)
    # Aufbau mit Rollläden, Streifen und Trittkante
    on(RED).rbox((2.5, 1.95, 5.05), (0, 1.86, -1.02), 0.09)
    for sx in (-1, 1):
        on(WHITE).rbox((0.02, 0.16, 5.0), (sx * 1.256, 1.32, -1.02), 0.004)
        on(YELLOW).rbox((0.02, 0.06, 5.0), (sx * 1.256, 1.19, -1.02), 0.004)
        for z in (0.75, -0.55, -2.75):
            on(LIGHT).rbox((0.03, 1.12, 1.12), (sx * 1.255, 2.05, z), 0.008)
            for k in range(8):
                on(STEEL).rbox((0.014, 0.02, 1.04), (sx * 1.274, 1.6 + k * 0.13, z), 0.003)
            on(DARK).rbox((0.03, 0.04, 0.3), (sx * 1.28, 1.52, z), 0.006)
        on(DARK).rbox((0.2, 0.05, 2.3), (sx * 1.18, 0.86, 0.4), 0.012)
        rail(on, [(sx * 1.1, 2.82, z) for z in (1.1, -0.2, -1.5, -2.8)], 0.28, 0.018, LIGHT)
        for z in (2.62, -1.3, -2.62):
            wheel(on, sx * 1.06, 0.62, z, 0.62, 0.42)
            on(BLACK).tube([(sx * 1.13, 0.62 + 0.76 * math.sin(a), z + 0.76 * math.cos(a)) for a in (0.15, 0.7, 1.2, 1.57, 1.95, 2.45, 2.99)], 0.06, seg=5, squash=(3.0, 1.0))
    on(STEEL).rbox((1.7, 0.03, 3.9), (0, 2.85, -0.9), 0.005)
    # Werfer, Blaulichter, Leiter hinten
    lathe(on(DARK), [(0.34, 2.84), (0.3, 2.98), (0.18, 3.02), (0.0, 3.03)], 0, 1.95, 14)
    on(RED).tube([(0, 3.05, 1.7), (0, 3.16, 2.2), (0, 3.2, 2.95)], 0.1, seg=10)
    on(DARK).tube([(0, 3.2, 2.93), (0, 3.215, 3.2)], lambda u: 0.085 + 0.03 * u, seg=12)
    for x, z in ((-0.95, 2.55), (0.95, 2.55), (-1.0, -3.3), (1.0, -3.3)):
        lathe(on(0x2a6fe0), [(0.09, 2.84), (0.09, 2.98), (0.06, 3.04), (0.0, 3.05)], x, z, 10)
    for sx in (-1, 1):
        on(LIGHT).tube([(sx * 0.2, 0.7, -3.6), (sx * 0.2, 2.95, -3.58)], 0.022, seg=6)
    for k in range(7):
        on(LIGHT).tube([(-0.2, 0.85 + k * 0.32, -3.6), (0.2, 0.85 + k * 0.32, -3.6)], 0.016, seg=5)
    lamps(on, 1.02, 1.05, -3.56, False)
    on(LIGHT).rbox((2.5, 0.22, 0.12), (0, 0.72, -3.6), 0.03)
    return t.skins


def cab(on, z1, w=2.3, h=2.35, col=WHITE, depth=2.0):
    """Kippfahrerhaus eines Verteilers mit der Front bei z1."""
    hw, b = w / 2, 0.62
    p = [(z1 - depth, b), (z1 - 0.08, b), (z1, b + 0.3), (z1 - 0.05, 1.42), (z1 - 0.42, h - 0.08), (z1 - 0.6, h), (z1 - depth, h)]
    for sx in (-1, 1):
        on(col).face([(sx * hw, y, z) for z, y in p], (sx, 0, 0))
        pane(on, [(sx * hw, 1.42, z1 - 1.35), (sx * hw, 1.42, z1 - 0.2), (sx * hw, h - 0.2, z1 - 0.5), (sx * hw, h - 0.2, z1 - 1.35)], (sx, 0, 0))
        on(DARK).rbox((0.03, 0.035, 0.16), (sx * (hw + 0.012), 1.28, z1 - 1.2), 0.006)
        on(BLACK).rbox((0.07, 0.36, 0.18), (sx * (hw + 0.17), 1.75, z1 - 0.3), 0.025)
        on(BLACK).tube([(sx * hw, 1.95, z1 - 0.4), (sx * (hw + 0.17), 1.92, z1 - 0.3)], 0.015, seg=5)
        on(col).rbox((0.012, 1.55, 0.02), (sx * (hw + 0.002), 1.45, z1 - 1.42), 0.002)
    for (z0, y0), (z2, y2) in zip(p, p[1:]):
        on(col).face([(-hw, y0, z0), (hw, y0, z0), (hw, y2, z2), (-hw, y2, z2)], (0, -(z2 - z0), y2 - y0))
    on(col).face([(-hw, b, z1 - depth), (hw, b, z1 - depth), (hw, h, z1 - depth), (-hw, h, z1 - depth)], (0, 0, -1))
    pane(on, [(-hw + 0.1, 1.5, z1 - 0.08), (hw - 0.1, 1.5, z1 - 0.08), (hw - 0.14, h - 0.16, z1 - 0.4), (-hw + 0.14, h - 0.16, z1 - 0.4)], (0, 0.36, 0.93))
    on(DARK).rbox((w * 0.62, 0.3, 0.05), (0, 1.12, z1 - 0.02), 0.01)
    for k in range(4):
        on(STEEL).rbox((w * 0.58, 0.02, 0.02), (0, 1.02 + k * 0.065, z1 + 0.012), 0.003)
    on(DARK).rbox((w + 0.02, 0.26, 0.2), (0, 0.6, z1 - 0.02), 0.04)
    lamps(on, hw - 0.24, 0.84, z1 + 0.02)
    on(AMBER).ellipsoid((0, h + 0.06, z1 - 1.0), (0.1, 0.09, 0.1), 10, 5)


def bowser():
    """Flugfeld-Tankwagen 7,4 x 2,3 x 3,0 m, Front +z."""
    t = Teile()
    on = t.on
    on(DARK).rbox((0.9, 0.22, 6.9), (0, 0.72, -0.1), 0.03)
    cab(on, 3.6)
    # Tank: stehende Ellipse, gewölbte Böden
    n, y0, rx, ry = 22, 1.82, 1.12, 0.92
    prof = [(1.42, 0.0), (1.4, 0.55), (1.3, 0.86), (1.12, 1.0), (-3.2, 1.0), (-3.38, 0.86), (-3.48, 0.55), (-3.5, 0.0)]
    rows = [[(rx * k * math.cos(a / n * TAU), y0 + ry * k * math.sin(a / n * TAU), z) for a in range(n + 1)] for z, k in prof]
    for (z0, k0), (z1, k1), a, b in zip(prof, prof[1:], rows, rows[1:]):
        for i in range(n):
            w = (i + 0.5) / n * TAU
            band = k0 == k1
            quad = [a[i], a[i + 1], b[i + 1], b[i]]
            on(WHITE).face(quad, (math.cos(w), math.sin(w), (1 if z0 > 0 else -1) * (0 if band else 2)))
    for z in (0.6, -0.8, -2.2):
        on(LIGHT).tube([(1.13 * math.cos(a / 22 * TAU), y0 + 0.93 * math.sin(a / 22 * TAU), z) for a in range(23)], 0.018, seg=5, caps=False)
    for sx in (-1, 1):
        on(RED).rbox((0.025, 0.16, 4.3), (sx * 1.118, 1.84, -1.05), 0.005)
        on(YELLOW).rbox((0.03, 0.34, 0.34), (sx * 1.12, 2.1, 0.8), 0.005)
        on(DARK).rbox((0.3, 0.42, 1.3), (sx * 0.95, 0.78, 0.35), 0.03)
        on(STEEL).rbox((0.34, 0.5, 1.5), (sx * 0.95, 0.82, -1.0), 0.03)
        for z in (2.6, -2.25):
            wheel(on, sx * 0.98, 0.48, z, 0.48, 0.3)
            on(BLACK).tube([(sx * 1.0, 0.48 + 0.6 * math.sin(a), z + 0.6 * math.cos(a)) for a in (0.1, 0.65, 1.15, 1.57, 2.0, 2.5, 3.04)], 0.035, seg=5, squash=(4.2, 1.0))
        rail(on, [(sx * 0.42, 2.76, z) for z in (0.9, -0.6, -2.1, -3.0)], 0.32, 0.016, LIGHT)
    on(STEEL).rbox((0.7, 0.03, 4.1), (0, 2.755, -1.05), 0.006)
    for z in (0.3, -1.6):
        lathe(on(STEEL), [(0.24, 2.75), (0.24, 2.84), (0.2, 2.87), (0.0, 2.88)], 0, z, 14)
    # Schlauchtrommel und Schlauch hinten, Leiter
    for x in (-0.24, 0.24):
        on(YELLOW).tube([(x, 1.05, -3.75), (x + 0.03, 1.05, -3.75)], 0.36, seg=16)
    for k in range(5):
        on(BLACK).tube([(-0.19 + k * 0.095 + 0.0, 1.05 + 0.27 * math.cos(a / 14 * TAU), -3.75 + 0.27 * math.sin(a / 14 * TAU)) for a in range(15)], 0.045, seg=6, caps=False)
    on(BLACK).tube([(0.1, 0.8, -3.9), (0.4, 0.35, -4.1), (0.95, 0.06, -4.2), (1.5, 0.05, -3.6), (1.7, 0.05, -2.9)], 0.04, seg=7)
    for x in (0.72, 0.98):
        on(LIGHT).tube([(x, 0.75, -3.62), (x, 2.7, -3.4)], 0.016, seg=5)
    for k in range(6):
        on(LIGHT).tube([(0.72, 0.95 + k * 0.3, -3.6 + k * 0.034), (0.98, 0.95 + k * 0.3, -3.6 + k * 0.034)], 0.012, seg=5)
    on(DARK).rbox((2.2, 0.16, 0.1), (0, 0.62, -3.5), 0.02)
    lamps(on, 0.95, 0.75, -3.55, False, 0.09)
    return t.skins


def tractor():
    """Gepäckschlepper 2,4 x 1,45 m mit Dach und Gitter."""
    t = Teile()
    on = t.on
    on(YELLOW).rbox((1.4, 0.5, 2.3), (0, 0.62, 0), 0.07)
    on(YELLOW).rbox((1.2, 0.34, 0.95), (0, 0.98, 0.62), 0.08)
    on(DARK).rbox((1.44, 0.2, 0.14), (0, 0.45, 1.16), 0.03)
    on(DARK).rbox((0.7, 0.22, 0.03), (0, 0.95, 1.1), 0.006)
    for sx in (-1, 1):
        on(DARK).rbox((0.5, 0.12, 0.5), (sx * 0.32, 0.95, -0.42), 0.04)
        on(DARK).rbox((0.5, 0.5, 0.1), (sx * 0.32, 1.2, -0.68), 0.04)
        for z in (0.1, -0.85):
            on(DARK).tube([(sx * 0.62, 0.85, z), (sx * 0.6, 2.05, z - 0.04 if z < 0 else z - 0.15)], 0.028, seg=6)
        for z in (0.72, -0.72):
            wheel(on, sx * 0.62, 0.3, z, 0.3, 0.2, 14)
    on(YELLOW).rbox((1.36, 0.06, 1.25), (0, 2.08, -0.45), 0.025)
    pane(on, [(-0.56, 1.18, 0.1), (0.56, 1.18, 0.1), (0.56, 1.95, -0.04), (-0.56, 1.95, -0.04)], (0, 0.15, 1))
    on(BLACK).tube([(0.32 + 0.17 * math.cos(a / 10 * TAU), 1.25 + 0.08 * math.sin(a / 10 * TAU), -0.05 + 0.13 * math.sin(a / 10 * TAU)) for a in range(11)], 0.016, seg=5, caps=False)
    lamps(on, 0.5, 0.78, 1.17, True, 0.08)
    lamps(on, 0.52, 0.7, -1.16, False, 0.07)
    on(AMBER).ellipsoid((0, 2.16, -0.45), (0.08, 0.08, 0.08), 9, 5)
    on(DARK).tube([(0, 0.42, -1.1), (0, 0.42, -1.4)], 0.04, seg=7)
    return t.skins


def suitcase(on, x, y, z, w, h, l, c, stand=False):
    on(c).rbox((w, h, l), (x, y + h / 2, z), 0.05)
    on(DARK).rbox((w * 1.012, h * 1.01, 0.03), (x, y + h * 0.5, z - 0.1 * l), 0)


def cart():
    """Gepäckanhänger 2,7 x 1,55 m mit Dach, Bügeln und Koffern; Deichsel nach +z."""
    t = Teile()
    on = t.on
    on(0x35608c).rbox((1.5, 0.1, 2.66), (0, 0.53, 0), 0.02)
    on(DARK).rbox((0.7, 0.1, 2.2), (0, 0.43, 0), 0.02)
    on(DARK).tube([(0, 0.42, 1.2), (0, 0.4, 1.85)], 0.035, seg=6)
    for sx in (-1, 1):
        for z in (-1.28, 1.28):
            on(STEEL).tube([(sx * 0.72, 0.55, z), (sx * 0.72, 1.98, z)], 0.026, seg=6)
        on(STEEL).tube([(sx * 0.72, 0.86, -1.28), (sx * 0.72, 0.86, 1.28)], 0.018, seg=5)
        for z in (0.85, -0.85):
            wheel(on, sx * 0.6, 0.23, z, 0.23, 0.14, 10)
    for z in (-1.28, 1.28):
        for y in (0.95, 1.35, 1.7):
            on(STEEL).tube([(-0.72, y, z), (0.72, y, z)], 0.014, seg=5)
    on(0x2f527a).rbox((1.6, 0.05, 2.74), (0, 2.0, 0), 0.02)
    cs = (0x7a2a2a, 0x26282c, 0x2f5f9a, 0x5a5a28, 0x8a6a42, 0x5a2f6a)
    spots = ((-0.36, 0.58, -0.92, 0.6, 0.3, 0.5), (0.36, 0.58, -0.85, 0.55, 0.42, 0.62), (-0.33, 0.58, -0.2, 0.62, 0.36, 0.72), (0.36, 0.58, -0.02, 0.58, 0.28, 0.7), (-0.34, 0.58, 0.65, 0.56, 0.44, 0.66), (0.35, 0.58, 0.8, 0.6, 0.32, 0.64),
             (-0.3, 0.95, -0.25, 0.5, 0.26, 0.62), (0.34, 0.87, 0.02, 0.5, 0.24, 0.6), (0.3, 0.91, 0.8, 0.44, 0.22, 0.52))
    for k, (x, y, z, w, h, l) in enumerate(spots):
        suitcase(on, x, y, z, w, h, l, cs[k % 6])
    return t.skins


def stairs(top=2.2):
    """Fahrbare Passagiertreppe: Fahrgestell, Kabine an +z, Stufen steigen nach -z auf `top` m."""
    t = Teile()
    on = t.on
    on(WHITE).rbox((1.9, 0.42, 4.4), (0, 0.68, 0.4), 0.06)
    on(RED).rbox((1.93, 0.1, 4.3), (0, 0.72, 0.4), 0.01)
    on(DARK).rbox((1.95, 0.18, 0.16), (0, 0.52, 2.6), 0.03)
    for sx in (-1, 1):
        on(WHITE).rbox((0.06, 0.95, 0.06), (sx * 0.82, 1.35, 2.42), 0.015)
        for z in (1.8, -1.1):
            wheel(on, sx * 0.82, 0.36, z, 0.36, 0.24, 16)
    # Kabine links neben dem Treppenfuß
    on(WHITE).rbox((1.7, 0.45, 1.1), (0, 1.1, 1.95), 0.06)
    pane(on, [(-0.8, 1.35, 2.47), (0.8, 1.35, 2.47), (0.78, 1.95, 2.3), (-0.78, 1.95, 2.3)], (0, 0.27, 0.96))
    on(WHITE).rbox((1.72, 0.06, 1.0), (0, 2.0, 1.85), 0.02)
    for sx in (-1, 1):
        pane(on, [(sx * 0.85, 1.35, 1.45), (sx * 0.85, 1.35, 2.42), (sx * 0.83, 1.95, 2.28), (sx * 0.83, 1.95, 1.45)], (sx, 0, 0), off=0.0)
    lamps(on, 0.72, 0.85, 2.62, True, 0.08)
    lift = top - 0.08 - 0.95
    n = 9 if top > 2 else 7
    for k in range(n):
        u = k / (n - 1)
        y, z = 0.95 + lift * u, 1.25 - 2.75 * u
        on(STEEL).rbox((1.3, 0.05, 0.36), (0, y, z), 0.01)
        on(YELLOW).rbox((1.3, 0.02, 0.04), (0, y + 0.03, z + 0.16), 0.004)
    for sx in (-1, 1):
        on(LIGHT).tube([(sx * 0.68, 0.88, 1.35), (sx * 0.68, 0.91 + lift, -1.6)], 0.05, seg=6, squash=(0.6, 2.0))
        rail(on, [(sx * 0.7, 1.0 + lift * u, 1.2 - 2.75 * u) for u in (0, 0.33, 0.66, 1.0)] + [(sx * 0.7, top, -2.35)], 0.92, 0.024, YELLOW)
        on(STEEL).tube([(sx * 0.6, 0.85, -1.2), (sx * 0.6, top - 0.1, -1.95)], 0.045, seg=7)
        on(DARK).tube([(sx * 0.6, 0.85, 0.2), (sx * 0.6, 0.95 + lift * 0.55, -0.9)], 0.035, seg=7)
    on(STEEL).rbox((1.45, 0.08, 0.95), (0, top - 0.04, -1.95), 0.015)
    on(BLACK).rbox((1.45, 0.14, 0.08), (0, top - 0.04, -2.44), 0.03)
    return t.skins


def flood_mast():
    """Flutlichtmast 14,8 m: konischer Mast, Arbeitsbühne, Lampenfeld nach +z."""
    t = Teile()
    on = t.on
    lathe(on(STEEL), [(0.36, 0.0), (0.36, 0.05), (0.27, 0.07), (0.24, 1.2), (0.13, 14.0), (0.0, 14.02)], seg=12)
    on(DARK).rbox((0.22, 0.6, 0.05), (0, 1.1, 0.23), 0.01)
    on(DARK).rbox((0.7, 0.3, 0.7), (0, 0.12, 0), 0.05)
    on(DARK).rbox((3.5, 0.09, 0.12), (0, 13.9, 0.1), 0.02)
    on(DARK).rbox((3.5, 0.09, 0.12), (0, 14.62, 0.1), 0.02)
    for x in (-1.65, 0, 1.65):
        on(DARK).rbox((0.08, 0.85, 0.1), (x, 14.25, 0.08), 0.015)
    on(STEEL).rbox((3.2, 0.03, 0.7), (0, 13.55, -0.35), 0.006)
    rail(on, [(-1.6, 13.56, -0.7), (0, 13.56, -0.7), (1.6, 13.56, -0.7)], 0.8, 0.018, LIGHT)
    for k in range(6):
        x, y = -1.15 + (k % 3) * 1.15, 13.95 + (k // 3) * 0.62
        on(DARK).rbox((0.78, 0.46, 0.2), (x, y, 0.27), 0.03, 0.3)
        on('licht').rbox((0.68, 0.37, 0.03), (x, y - 0.03, 0.385), 0.008, 0.3)
    for k in range(26):
        on(LIGHT).tube([(-0.13, 1.7 + k * 0.46, -0.24 + k * 0.004), (0.13, 1.7 + k * 0.46, -0.24 + k * 0.004)], 0.014, seg=4)
    return t.skins


def tank():
    """Stehender Kerosintank: Radius 4 (wird skaliert), 5,5 m hoch, Wendeltreppe, Geländer, Warnraute."""
    t = Teile()
    on = t.on
    R = 4.0
    lathe(on('stoff'), [(R, 0.0), (R, 5.0)], seg=32)
    lathe(on('stoff'), [(R + 0.06, 4.92), (R + 0.06, 5.04), (R * 0.6, 5.36), (0.0, 5.5)], seg=32)
    lathe(on(STEEL), [(R + 0.25, 0.0), (R + 0.25, 0.12), (R, 0.14)], seg=32)
    for y in (1.25, 2.5, 3.75):
        on('stoff2').tube([(R * 1.004 * math.cos(a / 32 * TAU), y, R * 1.004 * math.sin(a / 32 * TAU)) for a in range(33)], 0.03, seg=5, caps=False)
    lathe(on(RED), [(R + 0.02, 2.75), (R + 0.02, 3.25)], seg=32)
    n = 26
    pts = []
    for k in range(n):
        a = 0.3 + k / n * 2.6
        y = 0.2 + k / (n - 1) * 4.8
        c, s = math.cos(a), math.sin(a)
        r0, r1 = R + 0.03, R + 0.85
        w = 0.06
        on(STEEL).face([(r0 * math.cos(a - w), y, r0 * math.sin(a - w)), (r1 * math.cos(a - w), y, r1 * math.sin(a - w)), (r1 * math.cos(a + w), y, r1 * math.sin(a + w)), (r0 * math.cos(a + w), y, r0 * math.sin(a + w))], (0, 1, 0))
        on(STEEL).face([(r0 * math.cos(a - w), y - 0.03, r0 * math.sin(a - w)), (r1 * math.cos(a - w), y - 0.03, r1 * math.sin(a - w)), (r1 * math.cos(a + w), y - 0.03, r1 * math.sin(a + w)), (r0 * math.cos(a + w), y - 0.03, r0 * math.sin(a + w))], (0, -1, 0))
        if k % 5 == 0 or k == n - 1:
            pts.append((r1 * c, y, r1 * s))
    rail(on, pts, 0.95, 0.03, YELLOW)
    rail(on, [((R - 0.1) * math.cos(a / 20 * TAU), 5.05, (R - 0.1) * math.sin(a / 20 * TAU)) for a in range(21)], 0.9, 0.028, YELLOW)
    on(YELLOW).rbox((1.0, 1.0, 0.04), (0, 1.9, R + 0.02), 0.006)
    on(BLACK).rbox((0.7, 0.12, 0.05), (0, 1.9, R + 0.025), 0.006)
    on(STEEL).tube([(0, 0.55, R - 0.1), (0, 0.55, R + 0.7)], 0.16, seg=10)
    on(RED).tube([(0, 0.55, R + 0.5), (0, 1.0, R + 0.5)], 0.03, seg=6)
    on(RED).tube([(0.2 * math.cos(a / 10 * TAU), 1.0, R + 0.5 + 0.2 * math.sin(a / 10 * TAU)) for a in range(11)], 0.025, seg=5, caps=False)
    lathe(on(STEEL), [(0.3, 5.42), (0.3, 5.7), (0.45, 5.72), (0.0, 5.95)], 0.6, 0.4, 10)
    return t.skins


def pushback():
    """Flugzeugschlepper, flach und schwer, 3,6 x 2,2 m; Zugstange nach +z."""
    t = Teile()
    on = t.on
    on(YELLOW).rbox((2.15, 0.62, 3.5), (0, 0.72, 0), 0.09)
    on(YELLOW).rbox((1.9, 0.22, 1.7), (0, 1.12, 0.75), 0.07)
    for k in range(5):
        on(DARK).rbox((1.2, 0.02, 0.08), (0, 1.235, 0.35 + k * 0.2), 0.004)
    on(DARK).rbox((2.18, 0.26, 0.16), (0, 0.52, 1.74), 0.03)
    on(DARK).rbox((2.18, 0.26, 0.16), (0, 0.52, -1.74), 0.03)
    for k in range(7):
        for z in (1.825, -1.825):
            on(BLACK if k % 2 else YELLOW).rbox((0.3, 0.16, 0.015), (-0.9 + k * 0.3, 0.55, z), 0.003)
    x, z = -0.5, -0.75
    on(YELLOW).rbox((1.0, 0.2, 1.1), (x, 1.12, z), 0.04)
    for dx, dz in ((-0.45, -0.5), (0.45, -0.5), (-0.45, 0.45), (0.45, 0.45)):
        on(DARK).tube([(x + dx, 1.1, z + dz), (x + dx * 0.94, 1.95, z + dz * 0.86)], 0.03, seg=6)
    for s, out in ((1, (0, 0.05, 1)), (-1, (0, 0.05, -1))):
        pane(on, [(x - 0.42, 1.24, z + s * 0.47), (x + 0.42, 1.24, z + s * 0.47), (x + 0.4, 1.9, z + s * 0.42), (x - 0.4, 1.9, z + s * 0.42)], out, off=0.0)
        pane(on, [(x + s * 0.45, 1.24, z - 0.46), (x + s * 0.45, 1.24, z + 0.42), (x + s * 0.43, 1.9, z + 0.38), (x + s * 0.43, 1.9, z - 0.42)], (s, 0.05, 0), off=0.0)
    on(YELLOW).rbox((1.05, 0.07, 1.1), (x, 1.98, z), 0.025)
    on(AMBER).ellipsoid((x, 2.07, z), (0.09, 0.08, 0.09), 9, 5)
    for sx in (-1, 1):
        for zz in (1.05, -1.05):
            wheel(on, sx * 0.94, 0.42, zz, 0.42, 0.32, 16)
    lamps(on, 0.8, 0.85, 1.77, True, 0.09)
    lamps(on, 0.85, 0.85, -1.77, False, 0.08)
    on(RED).tube([(0, 0.5, 1.8), (0, 0.42, 3.9)], 0.055, seg=8)
    for sx in (-1, 1):
        wheel(on, sx * 0.14, 0.14, 2.9, 0.14, 0.08, 10)
    on(DARK).rbox((0.5, 0.08, 0.12), (0, 0.42, 3.92), 0.02)
    return t.skins


def caterer():
    """Catering-Hubwagen: Fahrerhaus +z, Kofferaufbau auf Scherenhub angehoben."""
    t = Teile()
    on = t.on
    on(DARK).rbox((0.9, 0.22, 7.0), (0, 0.72, 0), 0.03)
    cab(on, 4.0, 2.2, 2.25)
    on(LIGHT).rbox((2.2, 0.12, 4.9), (0, 0.98, -0.95), 0.02)
    for sx in (-1, 1):
        for z0, z1 in ((-2.6, 0.7), (0.7, -2.6)):
            on(STEEL).tube([(sx * 0.72, 1.05, z0), (sx * 0.72, 2.55, z1)], 0.055, seg=6, squash=(0.7, 1.4))
        on(DARK).ellipsoid((sx * 0.72, 1.8, -0.95), (0.06, 0.09, 0.09), 8, 5)
        for z in (2.95, -2.2):
            wheel(on, sx * 0.93, 0.46, z, 0.46, 0.3)
            on(BLACK).tube([(sx * 0.95, 0.46 + 0.58 * math.sin(a), z + 0.58 * math.cos(a)) for a in (0.1, 0.65, 1.15, 1.57, 2.0, 2.5, 3.04)], 0.035, seg=5, squash=(4.0, 1.0))
        for k in range(9):
            on(LIGHT).rbox((0.02, 1.9, 0.05), (sx * 1.105, 3.62, -3.0 + k * 0.52), 0.004)
        on(0x2f7ac0).rbox((0.024, 0.5, 2.6), (sx * 1.112, 3.75, -0.95), 0.004)
        on(WHITE).rbox((0.03, 0.12, 2.0), (sx * 1.115, 3.8, -0.95), 0.004)
    on(WHITE).rbox((2.2, 2.05, 4.6), (0, 3.62, -0.95), 0.04)
    on(DARK).rbox((2.0, 0.1, 4.4), (0, 2.55, -0.95), 0.02)
    on(STEEL).rbox((2.0, 0.06, 0.9), (0, 2.62, 1.75), 0.01)
    for sx in (-1, 1):
        rail(on, [(sx * 0.98, 2.65, 1.36), (sx * 0.98, 2.65, 2.15)], 0.95, 0.022, YELLOW)
    on(LIGHT).rbox((1.7, 1.8, 0.03), (0, 3.6, 1.36), 0.008)
    lamps(on, 0.95, 0.8, -3.52, False, 0.09)
    on(DARK).rbox((2.2, 0.16, 0.1), (0, 0.66, -3.46), 0.02)
    return t.skins


def gpu():
    """Bodenstromgerät auf Anhänger mit Kabel."""
    t = Teile()
    on = t.on
    on(YELLOW).rbox((0.95, 0.75, 1.6), (0, 0.78, 0), 0.06)
    on(DARK).rbox((0.97, 0.08, 1.62), (0, 0.42, 0), 0.02)
    for sx in (-1, 1):
        for k in range(6):
            on(DARK).rbox((0.02, 0.03, 0.62), (sx * 0.48, 0.62 + k * 0.075, -0.3), 0.004)
        wheel(on, sx * 0.44, 0.22, 0.48, 0.22, 0.13, 12)
        wheel(on, sx * 0.44, 0.22, -0.48, 0.22, 0.13, 12)
    on(LIGHT).rbox((0.03, 0.3, 0.42), (0.48, 0.86, 0.42), 0.006)
    for k, c in enumerate((0x3fbf5a, RED, 0xf2f2f2)):
        on(c).ellipsoid((0.5, 0.94, 0.3 + k * 0.1), (0.012, 0.025, 0.025), 7, 4)
    on(STEEL).tube([(-0.25, 1.15, -0.55), (-0.25, 1.38, -0.55), (-0.25, 1.42, -0.68)], 0.035, seg=7)
    on(DARK).tube([(0, 0.4, 0.78), (0, 0.35, 1.45)], 0.03, seg=6)
    on(BLACK).tube([(0.5, 0.7, 0.62), (0.75, 0.4, 0.8), (0.95, 0.05, 1.1), (1.0, 0.04, 1.8), (0.6, 0.04, 2.5)], 0.035, seg=6)
    on(AMBER).ellipsoid((0.25, 1.2, 0.5), (0.06, 0.07, 0.06), 8, 4)
    return t.skins


def belt():
    """Gepäckförderband, 5,4 m, steigt nach -z auf 1,9 m; Fahrgestell mit Fahrerplatz."""
    t = Teile()
    on = t.on
    on(YELLOW).rbox((1.7, 0.4, 3.2), (0, 0.6, 0.3), 0.06)
    for sx in (-1, 1):
        for z in (1.35, -0.8):
            wheel(on, sx * 0.76, 0.32, z, 0.32, 0.22, 14)
    tilt = 0.24
    at = lambda u: (0.95 + 0.2 + (2.7 - u) * math.tan(tilt) * 0.95, u)
    on(BLACK).rbox((0.72, 0.09, 5.5), (0.3, 1.32, -0.3), 0.02, tilt)
    for sx in (-1, 1):
        on(LIGHT).rbox((0.06, 0.2, 5.6), (0.3 + sx * 0.4, 1.32, -0.3), 0.012, tilt)
        on(YELLOW).tube([(0.3 + sx * 0.44, 1.0 + 0.0, 2.0), (0.3 + sx * 0.44, 2.35, -2.9)], 0.02, seg=6)
    for k in range(9):
        z = 2.2 - k * 0.62
        on(DARK).rbox((0.7, 0.012, 0.03), (0.3, 1.32 - (z + 0.3) * math.tan(tilt) + 0.048, z), 0.003, tilt)
    for z, c in ((1.2, 0x7a2a2a), (0.0, 0x26282c), (-1.3, 0x2f5f9a)):
        y = 1.32 - (z + 0.3) * math.tan(tilt) + 0.05
        on(c).rbox((0.48, 0.28, 0.7), (0.3, y + 0.15, z), 0.05, tilt)
    on(STEEL).tube([(0.3, 0.7, -1.0), (0.3, 1.5, -1.6)], 0.06, seg=8)
    on(DARK).rbox((0.5, 0.12, 0.5), (-0.5, 0.86, 0.1), 0.04)
    on(DARK).rbox((0.5, 0.45, 0.1), (-0.5, 1.1, -0.18), 0.04)
    on(BLACK).tube([(-0.5 + 0.17 * math.cos(a / 10 * TAU), 1.2 + 0.05 * math.sin(a / 10 * TAU), 0.55 + 0.14 * math.sin(a / 10 * TAU)) for a in range(11)], 0.016, seg=5, caps=False)
    on(DARK).tube([(-0.5, 0.8, 0.75), (-0.5, 1.2, 0.56)], 0.02, seg=6)
    lamps(on, 0.7, 0.66, 1.92, True, 0.08)
    return t.skins


def windsock():
    """Windsack an 6,3 m hohem Mast, weht nach +x."""
    t = Teile()
    on = t.on
    on(LIGHT).tube([(0, 0, 0), (0, 6.3, 0)], lambda u: 0.09 - 0.03 * u, seg=9)
    on(DARK).rbox((0.5, 0.1, 0.5), (0, 0.05, 0), 0.02)
    on(STEEL).tube([(0.55 + 0.0, 6.0 + 0.44 * math.sin(a / 14 * TAU), 0.44 * math.cos(a / 14 * TAU)) for a in range(15)], 0.022, seg=5, caps=False)
    for a in (0.8, 2.3, 3.9, 5.5):
        on(STEEL).tube([(0.06, 6.0, 0), (0.55, 6.0 + 0.44 * math.sin(a), 0.44 * math.cos(a))], 0.01, seg=4)
    n = 14
    rows = []
    for j in range(11):
        u = j / 10
        r = 0.44 - 0.2 * u
        cx, cy = 0.55 + 3.1 * u, 6.0 - 0.55 * u * u + 0.05 * math.sin(u * 9)
        rows.append([(cx, cy + r * (1 + 0.06 * math.sin(u * 14 + a)) * math.sin(a / n * TAU), r * math.cos(a / n * TAU)) for a in range(n + 1)])
    for j in range(10):
        c = 0xe8641c if (j // 2) % 2 == 0 else 0xf0efe9
        for i in range(n):
            w = (i + 0.5) / n * TAU
            quad = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]]
            on(c).face(quad, (0, math.sin(w), math.cos(w)))
            on(c).face([(x, y - 0.006 * math.sin(w), z - 0.006 * math.cos(w)) for x, y, z in quad], (0, -math.sin(w), -math.cos(w)))
    return t.skins


def container():
    """20-Fuß-Container 2,44 x 2,59 x 6,1 m mit Trapezblech; Türen an +z."""
    t = Teile()
    on = t.on
    hw, h, hl = 1.18, 2.5, 2.98
    # Seiten aus Trapezblech
    n = 22
    for sx in (-1, 1):
        zs = []
        for k in range(n):
            z0 = -hl + k * 2 * hl / n
            s = 2 * hl / n
            zs += [(z0, 0.0), (z0 + s * 0.3, 0.0), (z0 + s * 0.42, 0.045), (z0 + s * 0.85, 0.045)]
        zs.append((hl, 0.0))
        for (a, da), (b, db) in zip(zs, zs[1:]):
            on(T).face([(sx * (hw - da), 0.16, a), (sx * (hw - db), 0.16, b), (sx * (hw - db), h - 0.08, b), (sx * (hw - da), h - 0.08, a)], (sx, 0, (db - da) * 8 * 1))
    m = 9
    for k in range(m):
        x0, s = -hw + k * 2 * hw / m, 2 * hw / m
        ps = [(x0, 0), (x0 + s * 0.3, 0), (x0 + s * 0.42, 0.045), (x0 + s * 0.85, 0.045), (x0 + s, 0)]
        for (a, da), (b, db) in zip(ps, ps[1:]):
            on(T).face([(a, 0.16, -hl + da), (b, 0.16, -hl + db), (b, h - 0.08, -hl + db), (a, h - 0.08, -hl + da)], (0, 0, -1))
    on(T).face([(-hw, h, -hl), (hw, h, -hl), (hw, h, hl), (-hw, h, hl)], (0, 1, 0))
    for sx in (-1, 1):
        for y in (0.09, h - 0.02):
            on(T2).rbox((0.09, 0.15, 6.0), (sx * 1.17, y, 0), 0.01)
        for z in (-1, 1):
            on(T2).rbox((0.12, 2.5, 0.12), (sx * 1.16, 1.27, z * 2.99), 0.01)
            for y in (0.07, 2.52):
                on(STEEL).rbox((0.17, 0.13, 0.17), (sx * 1.15, y, z * 2.98), 0.012)
    for z in (-1, 1):
        for y in (0.09, h - 0.02):
            on(T2).rbox((2.3, 0.15, 0.09), (0, y, z * 3.0), 0.01)
    # Türen mit Verriegelungsstangen
    for sx in (-1, 1):
        on(T).rbox((1.1, 2.24, 0.05), (sx * 0.56, 1.28, 3.0), 0.01)
        for k in range(4):
            on(T2).rbox((0.95, 0.05, 0.02), (sx * 0.56, 0.5 + k * 0.52, 3.03), 0.004)
        for x in (0.3, 0.82):
            on(STEEL).tube([(sx * x, 0.12, 3.06), (sx * x, 2.45, 3.06)], 0.02, seg=6)
            on(STEEL).rbox((0.24, 0.04, 0.03), (sx * x - sx * 0.08, 1.05, 3.085), 0.006)
    on(WHITE).rbox((0.4, 0.09, 0.005), (0.62, 2.1, 3.045), 0.001)
    on(WHITE).rbox((0.26, 0.05, 0.005), (0.62, 1.98, 3.045), 0.001)
    return t.skins


def sandbags():
    """Sandsackstellung: Dreiviertelkreis r = 2,2 in vier Lagen, Öffnung nach +x."""
    t = Teile()
    on = t.on
    rnd = random.Random(7)
    cols = (0x938860, 0x877c58, 0x9c916a, 0x7f7550)
    for row in range(4):
        n = 12
        for k in range(n):
            a = math.pi / 4 + (k + (row % 2) * 0.5) / (n - 1) * math.pi * 1.5
            if a > math.pi * 1.77:
                continue
            c, s = math.cos(a), math.sin(a)
            r = 2.2 - row * 0.035 + rnd.uniform(-0.03, 0.03)
            sk = on(cols[rnd.randrange(4)])
            nu, nv = 7, 4
            rows = []
            for j in range(nv + 1):  # abgeflachtes Kissen, längs der Tangente
                th = -math.pi / 2 + math.pi * j / nv
                ring = []
                for i in range(nu + 1):
                    ph = i / nu * TAU
                    sq = lambda v: math.copysign(abs(v) ** 0.6, v)
                    u, v, w = 0.45 * sq(math.cos(th)) * sq(math.cos(ph)), 0.13 * sq(math.sin(th)), 0.23 * sq(math.cos(th)) * sq(math.sin(ph))
                    ring.append((c * (r + w) - s * u, 0.13 + row * 0.225 + v - 0.02 * abs(u), s * (r + w) + c * u))
                rows.append(ring)
            m = (c * r, 0.13 + row * 0.225, s * r)
            sk.grid(rows, lambda p, m=m: (p[0] - m[0], (p[1] - m[1]) * 2 + 1e-4, p[2] - m[2]))
    return t.skins


def tent():
    """Feldzelt 4,8 x 6 m, First längs z, aufgeschlagener Eingang an -z, Fenster, Abspannung."""
    t = Teile()
    on = t.on
    C, C2 = 0x5f6a45, 0x4c5637
    n = 12
    def y_at(u, z):  # Dachlinie: durchhängend zwischen drei Stangen
        return -0.07 * math.sin(((z + 3) / 3 % 1) * math.pi) * (1 - abs(u - 0.5) * 0.4)
    for sx in (-1, 1):
        for k in range(n):
            z0, z1 = -3.1 + 6.2 * k / n, -3.1 + 6.2 * (k + 1) / n
            prev = None
            for u in (0, 0.33, 0.66, 1.0):
                x, y = sx * 2.55 * u, 3.0 - 1.45 * u ** 0.92
                cur = [(x, y + y_at(u, z0), z0), (x, y + y_at(u, z1), z1)]
                if prev:
                    on(C if k % 4 else C2).face([prev[0], prev[1], cur[1], cur[0]], (sx * 0.5, 1, 0))
                    on(C2).face([(p[0], p[1] - 0.012, p[2]) for p in (prev[0], prev[1], cur[1], cur[0])], (-sx * 0.5, -1, 0))
                prev = cur
            on(C2).face([(sx * 2.55, 1.55 + y_at(1, z0), z0), (sx * 2.55, 1.55 + y_at(1, z1), z1), (sx * 2.53, 1.3, z1), (sx * 2.53, 1.3, z0)], (sx, 0, 0))
        on(C).face([(sx * 2.4, 0, -3), (sx * 2.4, 0, 3), (sx * 2.4, 1.6, 3), (sx * 2.4, 1.6, -3)], (sx, 0, 0))
        for z in (-1.6, 0, 1.6):
            on(0x2a3024).rbox((0.02, 0.45, 0.7), (sx * 2.41, 1.0, z), 0.004)
            on(C2).tube([(sx * 2.43, 1.3, z - 0.4), (sx * 2.43, 1.3, z + 0.4)], 0.045, seg=7)
        for z in (-2.9, -1, 1, 2.9):
            on(0xb8ab86).tube([(sx * 2.54, 1.5, z), (sx * 3.6, 0.04, z)], 0.012, seg=4)
            on(0x6a5236).tube([(sx * 3.62, 0.22, z), (sx * 3.56, 0.0, z)], 0.03, seg=5)
    on(C).face([(-2.4, 0, 3), (2.4, 0, 3), (2.4, 1.6, 3), (0, 2.95, 3), (-2.4, 1.6, 3)], (0, 0, 1))
    for sx in (-1, 1):
        on(C).face([(sx * 0.75, 0, -3), (sx * 2.4, 0, -3), (sx * 2.4, 1.6, -3), (sx * 0.75, 2.52, -3)], (0, 0, -1))
        for k in range(5):  # geraffte Bahn
            on(C2).tube([(sx * (0.78 + k * 0.05), 0.03, -3.05 - 0.03 * (k % 2)), (sx * (0.8 + k * 0.06), 1.1, -3.1), (sx * (0.74 + k * 0.08), 2.2, -3.03)], 0.035, seg=5)
    on(C).face([(-0.75, 2.05, -3), (0.75, 2.05, -3), (0.75, 2.52, -3), (0, 2.95, -3), (-0.75, 2.52, -3)], (0, 0, -1))
    on(0x20241a).face([(-0.75, 0, -2.7), (0.75, 0, -2.7), (0.75, 2.1, -2.7), (-0.75, 2.1, -2.7)], (0, 0, -1))
    on(0x4a3a28).rbox((1.5, 0.04, 1.4), (0, 0.02, -3.2), 0.008)
    for z in (-3.05, 3.05):
        on(0x6a5236).tube([(0, 0, z), (0, 3.12, z)], 0.035, seg=6)
    on(WHITE).rbox((0.5, 0.5, 0.02), (1.5, 1.35, -3.02), 0.004)
    on(RED).rbox((0.36, 0.11, 0.02), (1.5, 1.35, -3.035), 0.003)
    on(RED).rbox((0.11, 0.36, 0.02), (1.5, 1.35, -3.036), 0.003)
    return t.skins


def barrel():
    t = Teile()
    on = t.on
    lathe(on(T), [(0.28, 0.02), (0.3, 0.03), (0.3, 0.28), (0.315, 0.3), (0.3, 0.32), (0.3, 0.57), (0.315, 0.59), (0.3, 0.61), (0.3, 0.87), (0.285, 0.9), (0.27, 0.87), (0.0, 0.87)], seg=16)
    on(STEEL).tube([(0.15, 0.87, 0), (0.15, 0.9, 0)], 0.04, seg=8)
    on(WHITE).rbox((0.24, 0.12, 0.01), (0, 0.46, 0.3), 0.002)
    return t.skins


def pallet():
    """Palette mit Kisten, verzurrt."""
    t = Teile()
    on = t.on
    W = (0x8a6a42, 0x7d5f3a, 0x967550)
    for k in range(7):
        on(W[k % 3]).rbox((0.24, 0.03, 1.2), (-0.87 + k * 0.29, 0.14, 0), 0.005)
    for z in (-0.52, 0, 0.52):
        on(W[1]).rbox((2.0, 0.1, 0.1), (0, 0.07, z), 0.008)
    for x, y, z, w, h, l, c in ((-0.45, 0.16, 0, 0.86, 0.95, 1.08, T), (0.46, 0.16, 0, 0.86, 0.95, 1.08, T), (-0.1, 1.12, 0, 1.15, 0.66, 0.95, T2)):
        on(c).rbox((w, h, l), (x, y + h / 2, z), 0.03)
        for sz in (-1, 1):
            for yy in (0.12, h - 0.12):
                on(W[0]).rbox((w * 0.98, 0.08, 0.025), (x, y + yy, z + sz * (l / 2 + 0.008)), 0.005)
        on(DARK).rbox((0.18, 0.12, 0.03), (x, y + h * 0.55, z + l / 2 + 0.01), 0.006)
    for x in (-0.6, 0.45):
        on(BLACK).tube([(x, 0.15, 0.57), (x, 1.12, 0.57), (x * 0.8, 1.8, 0.49), (x * 0.8, 1.8, -0.49), (x, 1.12, -0.57), (x, 0.15, -0.57)], 0.014, seg=4, squash=(2.0, 0.6))
    return t.skins


def generator():
    """Stromaggregat 2,6 x 1,3 m, länge entlang x, auf Kufen."""
    t = Teile()
    on = t.on
    for z in (-0.5, 0.5):
        on(DARK).rbox((2.7, 0.14, 0.14), (0, 0.07, z), 0.02)
    on(T).rbox((2.5, 1.2, 1.2), (0, 0.76, 0), 0.05)
    for sz in (-1, 1):
        for x in (-0.75, 0.15):
            on(T2).rbox((0.78, 0.92, 0.02), (x, 0.76, sz * 0.605), 0.006)
            for k in range(7):
                on(DARK).rbox((0.6, 0.03, 0.02), (x, 0.52 + k * 0.08, sz * 0.62), 0.004)
            on(STEEL).rbox((0.03, 0.12, 0.03), (x + 0.33, 0.76, sz * 0.63), 0.006)
        on(LIGHT).rbox((0.42, 0.4, 0.02), (0.92, 0.9, sz * 0.61), 0.006)
        on('schirm').rbox((0.16, 0.09, 0.01), (0.92, 1.0, sz * 0.622), 0.002)
        on(RED).ellipsoid((0.82, 0.82, sz * 0.625), (0.03, 0.03, 0.015), 8, 4)
    on(STEEL).tube([(0.8, 1.34, 0), (0.8, 1.72, 0), (0.86, 1.82, 0), (0.98, 1.84, 0)], 0.06, seg=8)
    on(DARK).rbox((0.9, 0.05, 0.8), (-0.55, 1.37, 0), 0.015)
    on(YELLOW).rbox((0.24, 0.24, 0.012), (-1.05, 1.1, 0.612), 0.003)
    for x in (-1.1, 1.1):
        on(STEEL).tube([(x, 1.34, -0.2), (x, 1.44, -0.12), (x, 1.44, 0.12), (x, 1.34, 0.2)], 0.018, seg=5)
    return t.skins


def flag():
    """Fahnenmast 8,1 m mit wehender Fahne in +x (Farbe `stoff`)."""
    t = Teile()
    on = t.on
    on(LIGHT).tube([(0, 0, 0), (0, 8.0, 0)], lambda u: 0.065 - 0.025 * u, seg=9)
    lathe(on(STEEL), [(0.22, 0.0), (0.22, 0.05), (0.1, 0.08), (0.09, 0.3), (0.0, 0.3)], seg=12)
    on(YELLOW).ellipsoid((0, 8.06, 0), (0.09, 0.09, 0.09), 10, 6)
    nx, ny = 10, 4
    at = lambda i, j: (0.05 + 1.7 * i / nx, 7.75 - 1.0 * j / ny - 0.05 * (i / nx) ** 2 - 0.02 * math.sin(i * 0.9), 0.13 * (i / nx) * math.sin(i * 0.95 + j * 0.25))
    for i in range(nx):
        for j in range(ny):
            quad = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
            c = T if j not in (1, 2) else T2 if i % 10 < 3 else T
            on(c).face(quad, (0, 0, 1))
            on(c).face([(x, y, z - 0.008) for x, y, z in quad], (0, 0, -1))
    on(WHITE).tube([(0.06, 0.9, 0.05), (0.05, 7.8, 0.03)], 0.006, seg=4)
    return t.skins


def radar():
    """Rundsuchradar, dreht um y: gebogener Gitterreflektor 6 m breit, Hornstrahler, Gegengewicht. Vorderseite -z."""
    t = Teile()
    on = t.on
    lathe(on(DARK), [(0.3, 0.0), (0.3, 0.12), (0.2, 0.16), (0.2, 0.5), (0.0, 0.5)], seg=12)
    on(DARK).rbox((1.4, 0.3, 0.7), (0, 0.62, 0.1), 0.05)
    f = lambda u: 0.55 - 0.62 * u * u * 0.9
    n, m = 14, 5
    pts = [[(3.0 * (i / n * 2 - 1), 0.75 + 1.75 * j / m, f(i / n * 2 - 1) - 0.28 * ((j / m * 2 - 1) ** 2)) for i in range(n + 1)] for j in range(m + 1)]
    for j in range(m + 1):
        on(T).tube(pts[j], 0.035 if j in (0, m) else 0.018, seg=5)
    for i in range(n + 1):
        on(T).tube([pts[j][i] for j in range(m + 1)], 0.035 if i in (0, n) else 0.016, seg=5)
    for j in range(m):
        for i in range(n):  # feines Lochblech zwischen den Stäben
            quad = [pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i]]
            on(T2).face([(x, y, z + 0.02) for x, y, z in quad], (0, 0, 1))
            on(T).face(quad, (0, 0, -1))
    for x in (-1.6, -0.5, 0.5, 1.6):
        on(DARK).tube([(x * 0.35, 0.7, 0.3), (x, 1.6, f(x / 3) + 0.05)], 0.035, seg=6)
        on(DARK).tube([(x, 0.8, f(x / 3) + 0.05), (x, 2.4, f(x / 3) + 0.05)], 0.03, seg=6)
    on(DARK).tube([(0, 0.62, -0.1), (0, 0.75, -1.4), (0, 1.35, -1.75)], 0.045, seg=7)
    on(LIGHT).rbox((0.7, 0.35, 0.25), (0, 1.5, -1.72), 0.04)
    on(DARK).rbox((0.8, 0.4, 0.4), (0, 0.7, 0.95), 0.05)
    return t.skins


def dish():
    """Satellitenschüssel auf Dreibein, r 1,1, Blick schräg nach oben (+z)."""
    t = Teile()
    on = t.on
    e = 0.75
    c, s = math.cos(e), math.sin(e)
    at = lambda r, a, d: (r * math.cos(a), 1.35 + r * math.sin(a) * c + d * s, -r * math.sin(a) * s + d * c)
    rows = [[at(1.1 * u, a / 20 * TAU, 0.38 * u * u) for a in range(21)] for u in (0, 0.35, 0.7, 1.0)]
    for p, q in zip(rows, rows[1:]):
        for i in range(20):
            quad = [p[i], p[i + 1], q[i + 1], q[i]]
            on(0xd4d6d4).face(quad, (0, s, c))
            on(0x9a9d9c).face([(x, y - 0.02 * s, z - 0.02 * c) for x, y, z in quad], (0, -s, -c))
    on(STEEL).tube(rows[-1], 0.022, seg=5, caps=False)
    for a in (0.5, 2.6, 4.71):
        on(STEEL).tube([at(1.05, a, 0.36), at(0.05, a, 1.15)], 0.014, seg=5)
    x, y, z = at(0, 0, 1.18)
    on(DARK).ellipsoid((x, y, z), (0.09, 0.09, 0.11), 8, 5)
    for k in range(3):
        a = k / 3 * TAU + 0.5
        on(DARK).tube([(0, 1.2, -0.12), (0.7 * math.cos(a), 0, 0.7 * math.sin(a))], 0.035, seg=6)
    return t.skins


def door():
    """Sektionaltor 5 x 4,4 m als Vorsatz vor der Hallenwand (Rückseite z = 0): Rahmen, Lamellen, Fensterreihe, Griff."""
    t = Teile()
    on = t.on
    for k in range(8):
        y = 0.28 + k * 0.535
        on(LIGHT if k != 5 else 0xc4c8cb).rbox((4.8, 0.5, 0.07), (0, y, 0.05), 0.02)
        if k == 5:
            for j in range(6):
                on(DARK).rbox((0.68, 0.38, 0.03), (-1.95 + j * 0.78, y, 0.085), 0.01)
                on(0x3a5260).rbox((0.58, 0.28, 0.03), (-1.95 + j * 0.78, y, 0.095), 0.008)
        else:
            for dy in (-0.1, 0.1):
                on(STEEL).rbox((4.7, 0.022, 0.012), (0, y + dy, 0.088), 0.004)
    for sx in (-1, 1):
        on(DARK).rbox((0.18, 4.55, 0.2), (sx * 2.5, 2.27, 0.08), 0.02)
        on(YELLOW).rbox((0.14, 1.1, 0.02), (sx * 2.5, 0.6, 0.185), 0.004)
        for k in range(3):
            on(BLACK).rbox((0.142, 0.16, 0.012), (sx * 2.5, 0.25 + k * 0.36, 0.192), 0.003)
    on(DARK).rbox((5.18, 0.22, 0.24), (0, 4.5, 0.09), 0.02)
    on(BLACK).rbox((4.8, 0.06, 0.08), (0, 0.03, 0.05), 0.01)
    on(STEEL).rbox((0.3, 0.05, 0.05), (0, 0.62, 0.11), 0.012)
    on(AMBER).ellipsoid((2.2, 4.7, 0.12), (0.09, 0.1, 0.09), 9, 5)
    return t.skins


MODELS = {
    'Flugfeld-Loescher': crash_tender, 'Flugfeld-Tankwagen': bowser, 'Gepaeckschlepper': tractor, 'Gepaeckanhaenger': cart, 'Passagiertreppe': stairs, 'Passagiertreppe-klein': lambda: stairs(1.62), 'Flutlichtmast': flood_mast, 'Kerosintank': tank,
    'Flugzeugschlepper': pushback, 'Caterer': caterer, 'Bodenstrom': gpu, 'Gepaeckband': belt, 'Windsack': windsock, 'Container': container, 'Sandsaecke': sandbags, 'Feldzelt': tent, 'Fass': barrel,
    'Palette': pallet, 'Aggregat': generator, 'Fahne': flag, 'Radar': radar, 'Satschuessel': dish, 'Sektionaltor': door,
}


def main():
    sc = scene()
    models = {}
    for name, build in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 2000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('VORFELD_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'apron.bin'))
    print('VORFELD', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
