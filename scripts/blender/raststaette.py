"""Modelliert die Raststätte in der Wüste für die Nähe und schreibt src/world/rest.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/raststaette.py
Maße und Plätze wie in `world/restStop.ts` (dort die einfachen Quader für die Ferne); Schriften und Leuchtflächen bleiben im Spiel.
Ursprung je Modell: Mitte am Boden. Rasthaus schaut nach +z, Motel nach -z.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from baustelle import beam  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import lathe  # noqa: E402

BLACK, DARK, STEEL, CHROME, WHITE = 0x17181a, 0x2c333a, 0x8a8f94, 0xc4c9ce, 0xf2ece0
RED, CREAM, GLASS, CONCRETE = 0xc2482c, 0xe9dcc0, 0x1c2a31, 0xbdb8ac


def q(on, mat, x0, x1, y0, y1, z, f=1):
    """Rechteck in der Ebene z mit Blick nach f."""
    on(mat).face([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], (0, 0, f))


def ac_unit(on, x, y, z, w=1.7, d=1.2, h=0.95):
    """Dachklimagerät mit Lüfterrad und Lamellen."""
    on(0xa9a89f).rbox((w, h, d), (x, y + h / 2 + 0.08, z), 0.03)
    for s in (-1, 1):
        on(DARK).rbox((0.12, 0.08, d), (x + s * w * 0.38, y + 0.04, z), 0)
        for k in range(5):
            on(0x6f716c).rbox((w * 0.8, 0.05, 0.03), (x, y + 0.25 + k * 0.13, z + s * d / 2), 0)
    lathe(on(DARK), [(0.4, h + 0.08), (0.4, h + 0.16), (0.34, h + 0.16), (0.34, h + 0.1), (0, h + 0.1)], x, z, 14, y)
    for k in range(3):
        a = k * TAU / 6
        beam(on(STEEL), (x - 0.34 * math.cos(a), y + h + 0.14, z - 0.34 * math.sin(a)), (x + 0.34 * math.cos(a), y + h + 0.14, z + 0.34 * math.sin(a)), 0.09, 0.015)


def dish(on, x, y, z):
    beam(on(STEEL), (x, y, z), (x, y + 0.7, z), 0.05, 0.05)
    n = 12
    rows = [[(x + r * math.cos(k / n * TAU), y + 0.85 + r * math.sin(k / n * TAU), z + 0.05 + r * r * 0.55) for k in range(n + 1)] for r in (0.02, 0.22, 0.42)]
    on(CHROME).grid(rows, (0, 0, 1))
    on(STEEL).grid(rows, (0, 0, -1))
    beam(on(DARK), (x, y + 0.5, z + 0.12), (x, y + 0.85, z + 0.5), 0.025, 0.025)


def diner():
    """Kiosk und Diner: Putzbau mit Klinkersockel, Pfeilern, Sprossenfenstern, Blechvordach mit Chromleisten, Dachtechnik, Kaktus auf dem Dach."""
    t = Teile()
    on = t.on
    on(CREAM).rbox((30.16, 4.2, 9.16), (0, 2.1, 0), 0)
    # Klinkersockel mit Fugen
    on(0xa8452e).rbox((30.26, 0.55, 9.26), (0, 0.275, 0), 0)
    on(0xd8ccb2).rbox((30.32, 0.07, 9.32), (0, 0.58, 0), 0)
    for y in (0.14, 0.28, 0.42):
        for s in (-1, 1):
            q(on, 0x7e3322, -15.13, 15.13, y - 0.008, y + 0.008, s * 4.634, s)
    for x in (-15, -9.9, -5.4, 0, 5.9, 9.9, 15):  # Wandpfeiler (außen und Trennwand)
        if abs(x) in (15, 0):
            on(WHITE).rbox((0.34, 3.6, 0.1), (x * 0.99, 2.4, 4.62), 0)
        on(0xdccdae).rbox((0.4, 3.6, 0.12), (x * 0.985, 2.4, -4.62), 0)
    # Schaufenster: Rahmen, Sprosse, Bank, halb gezogene Jalousie (Diner), Plakate (Kiosk)
    for n, x in enumerate((-11.4, -3, 1.2, 4.4, 11.6)):
        q(on, GLASS, x - 1.4, x + 1.4, 0.85, 2.55, 4.62)
        for w, h, cx, cy in ((3.0, 0.1, x, 2.6), (3.0, 0.1, x, 0.82), (0.1, 1.9, x - 1.45, 1.7), (0.1, 1.9, x + 1.45, 1.7), (0.06, 1.7, x, 1.7), (2.8, 0.06, x, 2.12)):
            on(WHITE).rbox((w, h, 0.12), (cx, cy, 4.65), 0)
        on(CHROME).rbox((3.1, 0.05, 0.2), (x, 0.75, 4.68), 0)
        if n >= 2:
            for k in range(6):
                q(on, 0xd8c9a4, x - 1.38, x + 1.38, 2.18 + k * 0.06, 2.215 + k * 0.06, 4.625)
            q(on, 0x6e2a1e, x - 1.1, x - 0.25, 0.87, 1.3, 4.625)  # Lehnen der Sitznischen
            q(on, 0x6e2a1e, x + 0.25, x + 1.1, 0.87, 1.3, 4.625)
            q(on, 0xe2b86a, x - 0.1, x + 0.1, 1.72, 1.86, 4.625)
        else:
            for dx, c in ((-1.0, 0xe0ac2a), (-0.42, 0x3f8a5a), (0.5, 0xb5432f), (1.05, 0x2f6f9a)):
                q(on, c, x + dx - 0.22, x + dx + 0.22, 1.05, 1.62, 4.626)
                q(on, WHITE, x + dx - 0.16, x + dx + 0.16, 1.3, 1.5, 4.63)
    # Doppeltüren
    for x, c in ((-8, 0x3f6a5a), (8, RED)):
        q(on, GLASS, x - 0.8, x + 0.8, 0.12, 2.36, 4.62)
        for w, h, cx, cy in ((1.9, 0.12, x, 2.44), (0.12, 2.4, x - 0.88, 1.25), (0.12, 2.4, x + 0.88, 1.25)):
            on(WHITE).rbox((w, h, 0.14), (cx, cy, 4.65), 0)
        for s in (-1, 1):
            m = x + s * 0.41
            for w, h, cx, cy in ((0.8, 0.22, m, 0.23), (0.8, 0.08, m, 2.05), (0.07, 1.9, m - 0.365, 1.08), (0.07, 1.9, m + 0.365, 1.08)):
                on(c).rbox((w, h, 0.06), (cx, cy, 4.64), 0)
            on(CHROME).tube([(x + s * 0.13, 0.85, 4.7), (x + s * 0.13, 1.45, 4.7)], 0.02, seg=6)
        q(on, 0xf0d060, x + 0.25, x + 0.6, 1.5, 1.68, 4.63)
        on(0x4a3a30).rbox((1.7, 0.02, 0.9), (x, 0.16, 5.15), 0)
    # Gehweg mit Fugen
    on(CONCRETE).rbox((30, 0.1, 2.6), (0, 0.1, 5.8), 0)
    for k in range(1, 12):
        on(0x8f8a80).rbox((0.03, 0.004, 2.6), (-15 + k * 2.5, 0.152, 5.8), 0)
    # Vordach: Trapezblech, Blende mit Chromleisten, Stützen mit Kopfband
    on(RED).rbox((30, 0.1, 2.3), (0, 3.0, 5.6), 0)
    for k in range(38):
        on(0xa33a22).rbox((0.09, 0.06, 2.1), (-14.8 + k * 0.8, 3.07, 5.55), 0)
    on(RED).rbox((30.1, 0.3, 0.08), (0, 2.96, 6.74), 0)
    for y in (2.84, 3.08):
        on(CHROME).rbox((30.12, 0.035, 0.1), (0, y, 6.75), 0)
    on(0xe6dcc6).face([(-14.95, 2.945, 4.6), (14.95, 2.945, 4.6), (14.95, 2.945, 6.68), (-14.95, 2.945, 6.68)], (0, -1, 0))
    for x in (-11.5, -3.9, 3.7, 11.3):
        lathe(on(0xe9e4d6), [(0.16, 0.15), (0.16, 0.2), (0.07, 0.26), (0.07, 2.9)], x, 6.5, 10)
        beam(on(0xe9e4d6), (x - 0.6, 2.9, 6.5), (x, 2.4, 6.5), 0.06, 0.08)
        beam(on(0xe9e4d6), (x + 0.6, 2.9, 6.5), (x, 2.4, 6.5), 0.06, 0.08)
    # Schildtafeln hinter den Schriften
    for x, w in ((-8, 7.6), (8, 10.6)):
        on(0x6e2418).rbox((w, 1.06, 0.06), (x, 3.65, 4.6), 0)
        for y in (3.13, 4.17):
            on(CHROME).rbox((w + 0.06, 0.04, 0.1), (x, y, 4.62), 0)
    # Dachrand, Kiesdach, Technik
    for z in (-4.8, 4.8):
        on(0xb9a988).rbox((30.8, 0.4, 0.22), (0, 4.4, z), 0)
        on(0x8d7f64).rbox((30.9, 0.05, 0.32), (0, 4.62, z), 0)
    for x in (-15.3, 15.3):
        on(0xb9a988).rbox((0.22, 0.4, 9.6), (x, 4.4, 0), 0)
        on(0x8d7f64).rbox((0.32, 0.05, 9.7), (x, 4.62, 0), 0)
    on(0x8c867a).rbox((30.4, 0.12, 9.4), (0, 4.24, 0), 0)
    ac_unit(on, -10, 4.3, -1.6)
    ac_unit(on, 1.5, 4.3, -2.2)
    for x in (-5, -2.4):  # Lichtkuppeln
        on(CHROME).rbox((1.1, 0.16, 1.1), (x, 4.38, -0.5), 0)
        on(0x9fb4bd).ellipsoid((x, 4.44, -0.5), (0.48, 0.24, 0.48), 10, 4)
    lathe(on(STEEL), [(0.24, 4.3), (0.24, 5.5), (0.38, 5.5), (0.38, 5.6), (0.05, 5.8)], 11.6, -2.6, 12)
    on(STEEL).tube([(9.6, 4.75, -2.6), (11.6, 4.75, -2.6)], 0.2, seg=8)
    on(0xa9a89f).rbox((0.9, 0.8, 0.9), (9.4, 4.7, -2.6), 0.03)
    dish(on, -13.4, 4.3, 2.0)
    beam(on(STEEL), (13.6, 4.3, 0), (13.6, 7.6, 0), 0.05, 0.05)
    for k in range(4):
        beam(on(STEEL), (13.6 - 0.7 + k * 0.1, 7.5 - k * 0.3, 0), (13.6 + 0.7 - k * 0.1, 7.5 - k * 0.3, 0), 0.03, 0.03)
    # Kaktus auf dem Dach des Diners
    G = 0x3f8f4e
    on(G).tube([(8, 4.3, 3.4), (8, 6.9, 3.4), (8, 7.1, 3.4)], lambda u: 0.34 if u < 0.95 else 0.18, seg=12)
    for s, y in ((-1, 5.2), (1, 5.6)):
        on(G).tube([(8, y, 3.4), (8 + s * 0.55, y, 3.4), (8 + s * 0.78, y + 0.15, 3.4), (8 + s * 0.8, y + 0.4, 3.4), (8 + s * 0.8, y + 1.05, 3.4), (8 + s * 0.8, y + 1.15, 3.4)], lambda u: 0.2 if u < 0.97 else 0.1, seg=10)
    for k in range(8):
        a = k / 8 * TAU
        beam(on(0x7fc27a), (8 + 0.34 * math.cos(a), 4.4, 3.4 + 0.34 * math.sin(a)), (8 + 0.34 * math.cos(a), 6.75, 3.4 + 0.34 * math.sin(a)), 0.035, 0.035)
    for k in range(5):
        a = k / 5 * TAU
        on(0xe85a8a).ellipsoid((8 + 0.12 * math.cos(a), 7.16, 3.4 + 0.12 * math.sin(a)), (0.1, 0.07, 0.1), 6, 4)
    beam(on(STEEL), (8, 4.3, 2.0), (8, 6.2, 3.2), 0.05, 0.05)
    # Rückseite: Lieferanteneingang, Gasflaschen, Zähler, Fallrohre, Lüfter
    for x, c in ((-6, 0x5a6a72), (9.5, 0x5a6a72)):
        on(WHITE).rbox((1.2, 2.3, 0.08), (x, 1.2, -4.61), 0)
        on(c).rbox((1.0, 2.16, 0.08), (x, 1.13, -4.64), 0)
        on(CHROME).rbox((0.14, 0.05, 0.08), (x + 0.36, 1.1, -4.71), 0)
        on(CONCRETE).rbox((1.6, 0.14, 0.9), (x, 0.07, -5.05), 0)
        beam(on(RED), (x - 0.75, 2.62, -4.62), (x - 0.75, 2.5, -5.3), 0.04, 0.04)
        on(RED).rbox((1.6, 0.05, 0.75), (x, 2.58, -4.95), 0)
    for k in range(3):
        lathe(on(0xb8bcbe if k else 0xc2482c), [(0.17, 0), (0.17, 1.15), (0.1, 1.3), (0.05, 1.32), (0.05, 1.42), (0, 1.42)], 6.6 + k * 0.42, -4.95, 10)
    on(0x7a8488).rbox((0.6, 0.8, 0.2), (3.4, 1.5, -4.72), 0.02)
    on(STEEL).tube([(3.4, 1.9, -4.68), (3.4, 4.1, -4.68)], 0.03, seg=6)
    for x in (-14.6, -1.4, 14.6):
        on(0x8d7f64).tube([(x, 4.2, -4.74), (x, 0.25, -4.74), (x, 0.12, -4.95)], 0.06, seg=7)
    for x in (-11.5, 0.8):
        q(on, GLASS, x - 0.7, x + 0.7, 1.7, 2.4, -4.6, -1)
        for w, h, cx, cy in ((1.5, 0.07, x, 2.43), (1.5, 0.07, x, 1.67), (0.07, 0.8, x - 0.72, 2.05), (0.07, 0.8, x + 0.72, 2.05)):
            on(WHITE).rbox((w, h, 0.1), (cx, cy, -4.62), 0)
        for k in range(5):
            beam(on(DARK), (x - 0.56 + k * 0.28, 1.68, -4.68), (x - 0.56 + k * 0.28, 2.42, -4.68), 0.025, 0.025)
    # Seitenfenster
    for s in (-1, 1):
        for z in (-1.8, 1.8):
            on(WHITE).rbox((0.1, 1.5, 2.3), (s * 15.09, 1.75, z), 0)
            on(GLASS).rbox((0.1, 1.32, 2.12), (s * 15.11, 1.75, z), 0)
            on(WHITE).rbox((0.12, 1.34, 0.06), (s * 15.12, 1.75, z), 0)
    # Eistruhe und Abfalleimer
    x, z = -14, 5.0
    on(0xd8e4ea).rbox((0.9, 1.42, 0.6), (x, 0.9, z), 0.04)
    on(0x2f6f9a).rbox((0.92, 0.3, 0.62), (x, 1.42, z), 0.02)
    for s in (-1, 1):
        on(0xf4f8fa).rbox((0.4, 0.86, 0.04), (x + s * 0.21, 0.76, z + 0.31), 0.01)
        on(CHROME).rbox((0.03, 0.3, 0.05), (x + s * 0.05, 0.85, z + 0.35), 0)
    t.text(WHITE, lambda u, v, o=0.0: (x + u, v, z + 0.315 + o), 'EIS', 0, 1.42, 0.24)
    x, z = -16.6, 3.0
    lathe(on(0x2f6f4a), [(0.27, 0.05), (0.3, 0.85), (0.32, 0.87), (0.32, 0.93), (0.27, 1.05), (0.12, 1.12), (0, 1.12)], x, z, 14)
    q(on, BLACK, x - 0.13, x + 0.13, 0.7, 0.82, z + 0.305)
    return t.skins


def canopy():
    """Tankdach: Blechverkleidung mit Chromkanten, Untersicht mit Paneelen und Leuchtenrahmen, runde Stützen mit Anprallschutz, Säuleninseln."""
    t = Teile()
    on = t.on
    on(RED).rbox((17, 0.6, 10), (0, 5.0, 0), 0)
    on(0x8c867a).rbox((16.6, 0.04, 9.6), (0, 5.31, 0), 0)
    for s in (-1, 1):
        for y, h, c in ((4.68, 0.08, CHROME), (4.8, 0.07, CREAM), (5.32, 0.08, CHROME)):
            on(c).rbox((17.16, h, 0.08), (0, y, s * 5.02), 0)
            on(c).rbox((0.08, h, 10.1), (s * 8.52, y, 0), 0)
        on(0xb03e24).rbox((7.6, 0.56, 0.06), (0, 5.02, s * 5.05), 0)
    on(0xf0e6cc).rbox((16.9, 0.06, 9.9), (0, 4.67, 0), 0)
    for k in range(1, 12):
        on(0xc9bfa4).rbox((0.03, 0.01, 9.9), (-8.45 + k * 1.41, 4.638, 0), 0)
    for dx in (-5, 0, 5):
        for dz in (-2.6, 2.6):
            for s in (-1, 1):
                on(CHROME).rbox((2.2, 0.1, 0.08), (dx, 4.61, dz + s * 0.5), 0)
                on(CHROME).rbox((0.08, 0.1, 1.06), (dx + s * 1.06, 4.61, dz), 0)
    for dx in (-7, 7):
        for dz in (-3.6, 3.6):
            lathe(on(0xd8d4c8), [(0.21, 0.05), (0.21, 4.5), (0.36, 4.64)], dx, dz, 14)
            lathe(on(CONCRETE), [(0.42, 0), (0.42, 0.3), (0.34, 0.36), (0.2, 0.36)], dx, dz, 14)
            for y in (0.42, 0.9):
                lathe(on(RED if y < 0.5 else 0xe0ac2a), [(0.225, y), (0.225, y + 0.44)], dx, dz, 14)
        beam(on(STEEL), (dx * 0.955, 4.6, -3.4), (dx * 0.955, 0.4, -3.4), 0.08, 0.08)  # Fallrohr
        on(0xc23a2c).rbox((0.22, 0.5, 0.14), (dx * 0.96, 1.3, 3.6), 0.02)  # Feuerlöscherkasten
    # Inseln mit Bordkante, Anfahrbügeln, Eimer mit Wischer
    for px in (-3.4, 3.4):
        on(CONCRETE).rbox((1.3, 0.16, 5.4), (px, 0.13, 0), 0.03)
        for s in (-1, 1):
            on(0xe0ac2a).rbox((1.32, 0.1, 0.12), (px, 0.13, s * 2.66), 0)
            on(0xe0ac2a).tube([(px - 0.45, 0.2, s * 2.45), (px - 0.45, 0.85, s * 2.45), (px - 0.36, 0.95, s * 2.45), (px + 0.36, 0.95, s * 2.45), (px + 0.45, 0.85, s * 2.45), (px + 0.45, 0.2, s * 2.45)], 0.045, seg=7)
        lathe(on(0x2f6f9a), [(0.12, 0.21), (0.15, 0.52), (0.13, 0.52), (0.12, 0.4), (0, 0.4)], px, 0.25, 10)
        beam(on(DARK), (px, 0.4, 0.25), (px + 0.12, 0.95, 0.2), 0.025, 0.025)
        on(0x4a5258).rbox((0.4, 0.75, 0.4), (px, 0.58, -0.3), 0.03)
        on(BLACK).rbox((0.24, 0.1, 0.42), (px, 0.84, -0.3), 0)
    return t.skins


def pump():
    """Zapfsäule: Gehäuse mit Farbschürze, Anzeige und Tastenfeld, drei Zapfpistolen mit Schläuchen an jeder Seite."""
    t = Teile()
    on = t.on
    on(0x55595c).rbox((0.8, 0.1, 0.54), (0, 0.05, 0), 0)
    on(0xe9e4d6).rbox((0.76, 1.5, 0.46), (0, 0.8, 0), 0.03)
    on(RED).rbox((0.84, 0.3, 0.56), (0, 1.68, 0), 0.04)
    on(CHROME).rbox((0.8, 0.03, 0.5), (0, 1.52, 0), 0)
    for f in (-1, 1):
        q(on, RED, -0.36, 0.36, 0.14, 0.42, f * 0.233, f)
        on(0x3a4046).rbox((0.56, 0.4, 0.03), (0, 1.28, f * 0.235), 0.01)
        q(on, 0xb8c8a0, -0.22, 0.12, 1.33, 1.43, f * 0.253, f)
        q(on, 0xb8c8a0, -0.22, 0.12, 1.2, 1.29, f * 0.253, f)
        for k in range(6):
            x = f * (0.17 + (k % 2) * 0.055)
            q(on, WHITE, x - 0.02, x + 0.02, 1.2 + (k // 2) * 0.07, 1.24 + (k // 2) * 0.07, f * 0.253, f)
        place = lambda u, v, o=0.0, f=f: (f * u, v, f * (0.285 + o))  # noqa: E731
        t.text(WHITE, place, 'WÜSTENTANK', 0, 1.68, 0.11)
        for k, c in enumerate((0x2f8a50, 0xe0ac2a, 0x23272b)):
            x = -0.24 + k * 0.24
            on(0x2c333a).rbox((0.17, 0.34, 0.05), (x, 0.85, f * 0.24), 0.01)
            q(on, c, x - 0.07, x + 0.07, 1.03, 1.08, f * 0.236, f)
            on(c).rbox((0.05, 0.16, 0.07), (x, 0.9, f * 0.285), 0.012)
            on(CHROME).tube([(x, 0.84, f * 0.29), (x, 0.74, f * 0.3), (x, 0.68, f * 0.27)], 0.014, seg=6)
            on(BLACK).tube([(x, 0.97, f * 0.29), (x + 0.02, 0.9, f * 0.36), (x + 0.03, 0.55, f * 0.39), (x + 0.03, 0.3, f * 0.36), (x + 0.05, 0.24, f * 0.31), (x + 0.07, 0.34, f * 0.26), (x + 0.08, 0.6, f * 0.245)], 0.017, seg=5)
    return t.skins


def motel():
    """Motel mit Laubengang: Zimmertüren mit Nummern, Fenster mit Vorhängen und Klimageräten, Holzstützen mit Kopfbändern, Pultdach mit Sparren und Blechbahnen."""
    t = Teile()
    on = t.on
    W = 0xe0bd94
    on(W).rbox((46.16, 3.4, 7.16), (0, 1.7, 0), 0)
    on(0x9a5a3c).rbox((46.24, 0.45, 7.24), (0, 0.225, 0), 0)
    on(0xc9a67c).rbox((46.28, 0.05, 7.28), (0, 0.47, 0), 0)
    on(CONCRETE).rbox((46, 0.1, 2.0), (0, 0.1, -4.5), 0)
    for k in range(1, 18):
        on(0x8f8a80).rbox((0.03, 0.004, 2.0), (-23 + k * 2.55, 0.152, -4.5), 0)
    # Dach
    on(0x8a4a32).rbox((47, 0.12, 9.6), (0, 3.62, -0.9), 0)
    for k in range(48):
        on(0x74391f).rbox((0.07, 0.06, 9.6), (-23.4 + k * 0.996, 3.7, -0.9), 0)
    on(0x5e2e1e).rbox((47.06, 0.26, 0.06), (0, 3.55, -5.71), 0)
    on(0x5e2e1e).rbox((47.06, 0.26, 0.06), (0, 3.55, 3.91), 0)
    on(0x7a4a30).rbox((46.4, 0.18, 0.16), (0, 3.4, -5.4), 0)
    for k in range(29):
        on(0x7a4a30).rbox((0.09, 0.14, 2.1), (-23.1 + k * 1.65, 3.49, -4.6), 0)
    for s in (-1, 1):
        on(0x5e2e1e).rbox((0.06, 0.26, 9.6), (s * 23.5, 3.55, -0.9), 0)
    cols = (0x2f7f8a, 0xc2482c, 0xd9a52a)
    for k in range(7):
        x, c = -20 + k * 6.6, cols[k % 3]
        # Tür
        on(WHITE).rbox((1.25, 2.2, 0.08), (x, 1.2, -3.6), 0)
        on(c).rbox((1.05, 2.06, 0.08), (x, 1.13, -3.63), 0)
        dk = ((c >> 16 & 255) * 3 // 4 << 16) | ((c >> 8 & 255) * 3 // 4 << 8) | ((c & 255) * 3 // 4)
        for y, h in ((0.6, 0.7), (1.5, 0.8)):
            q(on, dk, x - 0.36, x + 0.36, y - h / 2, y + h / 2, -3.675, -1)
            q(on, c, x - 0.3, x + 0.3, y - h / 2 + 0.06, y + h / 2 - 0.06, -3.68, -1)
        on(CHROME).ellipsoid((x + 0.42, 1.08, -3.71), (0.04, 0.04, 0.04), 7, 5)
        q(on, WHITE, x - 0.13, x + 0.13, 1.6, 1.84, -3.684, -1)
        t.text(DARK, lambda u, v, o=0.0, x=x: (x - u, v, -3.686 - o), str(k + 1), 0, 1.72, 0.2)
        on(0x6a4a30).rbox((0.95, 0.02, 0.5), (x, 0.165, -4.0), 0)
        # Fenster
        w = x + 2
        on(WHITE).rbox((1.86, 1.3, 0.08), (w, 1.57, -3.6), 0)
        q(on, GLASS, w - 0.84, w + 0.84, 1.0, 2.14, -3.645, -1)
        for s in (-1, 1):  # Vorhang in Falten
            for j in range(4 if k % 2 else 3):
                a = w + s * (0.8 - j * 0.13)
                q(on, (0xd8c49a, 0xc4ae82)[j % 2], min(a, a - s * 0.13), max(a, a - s * 0.13), 1.02, 2.12, -3.65, -1)
        on(WHITE).rbox((0.05, 1.16, 0.06), (w, 1.57, -3.66), 0)
        on(0xc9a67c).rbox((2.0, 0.07, 0.16), (w, 0.92, -3.66), 0)
        on(0xb4b2a8).rbox((0.8, 0.42, 0.26), (w, 0.68, -3.68), 0.02)
        for j in range(4):
            q(on, 0x5c5e5a, w - 0.34, w + 0.34, 0.54 + j * 0.08, 0.57 + j * 0.08, -3.815, -1)
        # Wandlampe, Stütze
        on(DARK).rbox((0.24, 0.05, 0.2), (x + 0.9, 2.35, -3.66), 0)
        on(DARK).rbox((0.05, 0.4, 0.04), (x + 0.9, 2.2, -3.59), 0)
        p = x - 2
        on(0xe9e4d6).rbox((0.16, 3.2, 0.16), (p, 1.7, -5.4), 0)
        on(CONCRETE).rbox((0.3, 0.2, 0.3), (p, 0.2, -5.4), 0.02)
        for s in (-1, 1):
            beam(on(0xe9e4d6), (p, 2.75, -5.4), (p + s * 0.55, 3.3, -5.4), 0.1, 0.1)
        # Rückseite: Badfenster und Boiler
        on(WHITE).rbox((0.9, 0.7, 0.08), (x, 2.1, 3.6), 0)
        on(0x8fa4ac).rbox((0.76, 0.56, 0.08), (x, 2.1, 3.62), 0)
        on(STEEL).tube([(x + 1.6, 0.3, 3.66), (x + 1.6, 3.4, 3.66)], 0.04, seg=6)
    # Schild am Vordach (Schrift kommt aus dem Spiel)
    on(0x6e2418).rbox((7.4, 0.86, 0.07), (0, 3.0, -5.395), 0)
    for y in (2.57, 3.43):
        on(CHROME).rbox((7.46, 0.04, 0.1), (0, y, -5.4), 0)
    for k in range(4):  # Dachlüfter und Klimagerät
        lathe(on(STEEL), [(0.13, 3.68), (0.13, 4.1), (0.24, 4.1), (0.22, 4.24), (0, 4.3)], -16.7 + k * 9.9, 1.6, 10)
    ac_unit(on, 10, 3.7, 1.2)
    ac_unit(on, -8, 3.7, 1.2)
    dish(on, 21, 3.7, -1)
    # Seitenwände: Notleuchte und Stromkasten
    on(0x7a8488).rbox((0.18, 0.9, 0.6), (23.14, 1.4, 1.5), 0.02)
    on(WHITE).rbox((0.08, 1.1, 1.5), (-23.1, 1.7, -0.5), 0)
    on(GLASS).rbox((0.08, 0.96, 1.36), (-23.12, 1.7, -0.5), 0)
    # Eingang zur Rezeption: Türglocke, Aushang
    on(0xb0885a).rbox((0.6, 0.8, 0.04), (-21.05, 1.65, -3.6), 0)
    q(on, WHITE, -21.3, -21.08, 1.4, 1.95, -3.625, -1)
    q(on, 0xf0d060, -21.03, -20.82, 1.55, 1.9, -3.625, -1)
    return t.skins


def table():
    """Picknicktisch aus Bohlen mit gespreizten Beinen und angebauten Bänken."""
    t = Teile()
    on = t.on
    for k in range(5):
        on((0x8a6a3c, 0x7e6035)[k % 2]).rbox((1.8, 0.05, 0.165), (0, 0.78, -0.36 + k * 0.18), 0.012)
    for s in (-1, 1):
        for d in (-0.1, 0.1):
            on(0x7a5b3a).rbox((1.8, 0.05, 0.18), (0, 0.475, s * 0.95 + d), 0.012)
        x = s * 0.62
        beam(on(0x6a4e2e), (x, 0.42, -1.12), (x, 0.42, 1.12), 0.06, 0.1)
        beam(on(0x6a4e2e), (x, 0.72, -0.42), (x, 0.72, 0.42), 0.06, 0.08)
        for f in (-1, 1):
            beam(on(0x6a4e2e), (x + s * 0.05, 0.0, f * 0.68), (x + s * 0.05, 0.74, f * 0.24), 0.06, 0.1)
            on(STEEL).rbox((0.02, 0.05, 0.05), (x + s * 0.09, 0.42, f * 0.43), 0)
        beam(on(0x6a4e2e), (x, 0.4, 0), (s * 0.12, 0.74, 0), 0.05, 0.07)
    return t.skins


def lamp():
    """Hofleuchte: konischer Mast auf Betonsockel, flacher Doppelkopf."""
    t = Teile()
    on = t.on
    lathe(on(CONCRETE), [(0.3, 0), (0.3, 0.35), (0.25, 0.4), (0, 0.4)], seg=12)
    lathe(on(0x3a3f46), [(0.17, 0.4), (0.17, 0.46), (0.1, 0.5), (0.065, 6.3), (0, 6.3)], seg=10)
    on(0x4a5058).rbox((0.03, 0.4, 0.12), (0.095, 0.95, 0), 0)
    on(0x3a3f46).tube([(-0.75, 6.34, 0), (0, 6.42, 0), (0.75, 6.34, 0)], 0.035, seg=6)
    for s in (-1, 1):
        on(0x3a3f46).rbox((0.7, 0.09, 0.4), (s * 0.42, 6.32, 0), 0.02)
        for k in range(4):
            on(0x2a2e33).rbox((0.03, 0.05, 0.34), (s * (0.2 + k * 0.14), 6.39, 0), 0)
    return t.skins


def pylon():
    """Leuchtmast an der Autobahn: Gitterbeine, gerahmte Schilder, Preistafel und Stern im Stil der Fünfziger."""
    t = Teile()
    on = t.on
    on(CONCRETE).rbox((3.2, 0.5, 1.3), (0, 0.25, 0), 0.05)
    for s in (-1, 1):
        on(0x6a7077).rbox((0.4, 16.6, 0.4), (s * 1.1, 8.7, 0), 0)
        on(DARK).rbox((0.6, 0.06, 0.6), (s * 1.1, 0.53, 0), 0)
        for dx in (-0.24, 0.24):
            for dz in (-0.24, 0.24):
                on(CHROME).rbox((0.05, 0.1, 0.05), (s * 1.1 + dx, 0.6, dz), 0)
    for k in range(6):  # Gitter zwischen den Beinen
        y = 1.0 + k * 1.2
        beam(on(0x7d838a), (-0.9, y, 0), (0.9, y + 1.2, 0), 0.07, 0.07)
        beam(on(0x7d838a), (0.9, y, 0), (-0.9, y + 1.2, 0), 0.07, 0.07)
        beam(on(0x7d838a), (-0.9, y, 0), (0.9, y, 0), 0.08, 0.08)
    for k in range(38):  # Steigleiter
        beam(on(STEEL), (1.32, 0.9 + k * 0.32, -0.14), (1.32, 0.9 + k * 0.32, 0.14), 0.025, 0.025)

    def board(w, h, y, d, c, rim):
        on(c).rbox((w, h, d), (0, y + h / 2, 0), 0)
        for s in (-1, 1):
            for e in (0.03, h - 0.03):
                on(rim).rbox((w + 0.1, 0.1, 0.07), (0, y + e, s * (d / 2 + 0.005)), 0)
                on(rim).rbox((0.1, h, 0.07), (s * w / 2, y + h / 2, (1 if e < 1 else -1) * (d / 2 + 0.005)), 0)
    board(6.2, 3.6, 13, 0.6, 0x8a2f20, CREAM)
    board(4.6, 1.8, 10.6, 0.5, 0x1f3a44, CHROME)
    board(3.4, 1.9, 8.5, 0.4, 0x1a1c1e, CHROME)
    for f in (-1, 1):
        for k, (a, b) in enumerate((('SUPER', '1.79'), ('DIESEL', '1.69'), ('E10', '1.73'))):
            y = 9.98 - k * 0.55
            place = lambda u, v, o=0.0, f=f: (f * u, v, f * (0.21 + o))  # noqa: E731
            t.text(WHITE, place, a, -0.75, y, 0.4)
            t.text(0xffb43a, place, b, 0.9, y, 0.46)
    # Stern auf dem Mast
    beam(on(CHROME), (0, 16.6, 0), (0, 18.6, 0), 0.12, 0.12)
    on(0xffc85a).ellipsoid((0, 18.7, 0), (0.42, 0.42, 0.42), 12, 8)
    for k in range(12):
        a = k / 12 * TAU
        r = 1.35 if k % 2 == 0 else 0.95
        e = (r * math.cos(a), 18.7 + r * math.sin(a), 0)
        beam(on(CHROME), (0.35 * math.cos(a), 18.7 + 0.35 * math.sin(a), 0), e, 0.05, 0.05)
        on(RED if k % 2 else 0xffc85a).ellipsoid(e, (0.11, 0.11, 0.11), 7, 5)
    return t.skins


MODELS = {'Rasthaus': (diner, 1900), 'Tankdach': (canopy, 3400), 'Zapfsaeule-Rast': (pump, 12000), 'Motelbau': (motel, 1300), 'Picknicktisch': (table, 12000), 'Hofleuchte': (lamp, 5000), 'Rasthofmast': (pylon, 1600)}


def main():
    sc = scene()
    models = {}
    for name, (build, scale) in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': scale}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('REST_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'rest.bin'))
    print('REST', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
