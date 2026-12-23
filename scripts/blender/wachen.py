"""Modelliert die Ausstattung der Diensträume (Zellen, Feuer- und Rettungswache, Krankenhaus, Bahnhofshalle, Terminal) und schreibt src/world/duty.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/wachen.py
Wie `laden.py`: Meter, Fuß bei y = 0, Vorderseite +z; Wandteile haben die Rückseite bei z = 0. Maße der Räume aus `world/interior.ts`.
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
from laden import bottle, front  # noqa: E402
from moebel import lathe  # noqa: E402

BLACK, DARK, STEEL, CHROME, WHITE = 0x17181a, 0x2a2d31, 0x8d949b, 0xc9ced3, 0xf0efe8
RED, YELLOW, BLUE, GREEN, ORANGE = 0xc8281c, 0xe6b21a, 0x2a6fd8, 0x2e9e5b, 0xf08a1c
INOX, HIVIS, GOLD, WOOD = 0xb4babf, 0xd6e020, 0xc9a227, 0x7a5a3a
T, T2 = 'stoff', 'stoff2'


def ring(cx, cy, r, z, n=16):
    return [(cx + r * math.cos(k / n * TAU), cy + r * math.sin(k / n * TAU), z) for k in range(n + 1)]


def wheel(on, x, z, r=0.05, w=0.03, y=None):
    y = r if y is None else y
    on(BLACK).tube([(x - w / 2, y, z), (x + w / 2, y, z)], r, seg=10)
    on(STEEL).tube([(x - w / 2 - 0.003, y, z), (x + w / 2 + 0.003, y, z)], r * 0.45, seg=8)


def cross(on, x, y, z, s=0.1, c=WHITE):
    on(c).rbox((s, s * 0.32, 0.006), (x, y, z), 0)
    on(c).rbox((s * 0.32, s, 0.007), (x, y, z), 0)


# --- Zellen ------------------------------------------------------------------------------------------------------------------

def bars():
    """Zellengitter 2,2 x 2,7 m längs x mit Tür (Mitte), Durchreiche, Riegelschloss mit Lampe, Bändern und Bodenschiene."""
    t = Teile()
    on = t.on
    for y, h in ((0.05, 0.1), (2.62, 0.14)):
        on(DARK).rbox((2.2, h, 0.12), (0, y, 0), 0.012)
    for x in (-1.06, 1.06):
        on(DARK).rbox((0.08, 2.6, 0.1), (x, 1.32, 0), 0.008)
    for x in (-0.94, -0.81, -0.68, 0.68, 0.81, 0.94):
        on(0x3a3e44).tube([(x, 0.1, 0), (x, 2.56, 0)], 0.017, seg=7)
    for s in (-1, 1):
        for y in (0.95, 1.8):
            on(DARK).rbox((0.46, 0.05, 0.03), (s * 0.82, y, 0), 0.004)
    for x in (-0.55, 0.55):
        on(T).rbox((0.09, 2.14, 0.13), (x, 1.13, 0), 0.01)
    on(T).rbox((1.19, 0.1, 0.13), (0, 2.22, 0), 0.01)
    for k in range(7):
        x = -0.36 + k * 0.12
        on(0x3a3e44).tube([(x, 2.27, 0), (x, 2.56, 0)], 0.017, seg=7)
        if 1 < k < 5:
            on(0x4a4f56).tube([(x, 0.2, 0.02), (x, 0.98, 0.02)], 0.017, seg=7)
            on(0x4a4f56).tube([(x, 1.14, 0.02), (x, 2.1, 0.02)], 0.017, seg=7)
        else:
            on(0x4a4f56).tube([(x, 0.2, 0.02), (x, 2.1, 0.02)], 0.017, seg=7)
    for y in (0.17, 0.98, 1.14, 1.75, 2.12):
        on(DARK).rbox((0.98, 0.05, 0.045), (0, y, 0.02), 0.005)
    for x in (-0.47, 0.47):
        on(DARK).rbox((0.05, 2.0, 0.05), (x, 1.14, 0.02), 0.005)
    on(0x5a6068).rbox((0.4, 0.02, 0.16), (0, 0.99, 0.08), 0.004)
    on(STEEL).rbox((0.13, 0.3, 0.1), (0.42, 1.36, 0.05), 0.012)
    on(BLACK).rbox((0.02, 0.05, 0.004), (0.42, 1.33, 0.102), 0)
    on(CHROME).tube([(0.36, 1.46, 0.09), (0.36, 1.46, 0.13), (0.36, 1.26, 0.13), (0.36, 1.26, 0.09)], 0.011, seg=6)
    on(0xff3a2a).tube([(0.55, 1.62, 0.065), (0.55, 1.62, 0.08)], 0.02, seg=8)
    for y in (0.45, 1.85):
        on(STEEL).tube([(-0.5, y - 0.07, 0.07), (-0.5, y + 0.07, 0.07)], 0.022, seg=8)
    return t.skins


def cot():
    """Zellenpritsche 1,9 (x) x 0,7 m an Wandkonsolen, Kopf bei -x: Stahlwanne, Matratze, Kissen, gefaltete Decke."""
    t = Teile()
    on = t.on
    on(0x5a5e66).rbox((1.92, 0.05, 0.72), (0, 0.4, 0), 0.01)
    for x in (-0.94, 0.94):
        on(0x5a5e66).rbox((0.03, 0.12, 0.72), (x, 0.45, 0), 0.006)
        beam(on(0x4a4e55), (x * 0.8, 0.08, -0.33), (x * 0.8, 0.38, 0.28), 0.04, 0.03)
        on(0x4a4e55).rbox((0.05, 0.42, 0.03), (x * 0.8, 0.22, -0.345), 0.004)
    on(T).rbox((1.84, 0.11, 0.66), (0, 0.48, 0), 0.035)
    for k in range(8):
        on(T2).rbox((0.012, 0.012, 0.64), (-0.8 + k * 0.23, 0.532, 0), 0)
    on(WHITE).rbox((0.36, 0.1, 0.52), (-0.68, 0.575, 0), 0.045)
    for k in range(3):
        on(0x8a8f7a if k % 2 else 0x7a7f6a).rbox((0.36, 0.035, 0.5), (0.66, 0.55 + k * 0.035, 0), 0.014)
    return t.skins


def toilet():
    """Edelstahl-Kombination an der Wand (Rückseite z = 0), 1,5 m breit: Toilette links, Waschbecken mit Metallspiegel rechts."""
    t = Teile()
    on = t.on
    on(INOX).rbox((0.46, 1.05, 0.12), (-0.5, 0.53, 0.06), 0.012)
    rows = []
    for y, r, z in ((0.0, 0.15, 0.26), (0.18, 0.14, 0.27), (0.34, 0.19, 0.31), (0.4, 0.2, 0.32), (0.4, 0.145, 0.32), (0.26, 0.09, 0.31)):
        rows.append([(-0.5 + r * math.cos(k / 14 * TAU), y, z + r * 1.15 * math.sin(k / 14 * TAU)) for k in range(15)])
    on(INOX).grid(rows[:4], lambda p: (p[0] + 0.5, 0, p[2] - 0.3))
    on(CHROME).grid(rows[3:5], (0, 1, 0))
    on(0x6a7076).grid(rows[4:], lambda p: (-p[0] - 0.5, 0.3, 0.3 - p[2]))
    on(0x8fb4c4).face(rows[5][:-1], (0, 1, 0))
    on(BLACK).tube([(-0.5, 0.85, 0.12), (-0.5, 0.85, 0.135)], 0.035, seg=10)
    on(WHITE).tube([(-0.28, 0.62, 0.12), (-0.18, 0.62, 0.12)], 0.05, seg=10)
    on(INOX).rbox((0.56, 0.16, 0.36), (0.32, 0.84, 0.18), 0.03)
    rows = [[(0.32 + r * 1.25 * math.cos(k / 14 * TAU), y, 0.19 + r * math.sin(k / 14 * TAU)) for k in range(15)] for y, r in ((0.922, 0.135), (0.87, 0.115), (0.84, 0.05))]
    on(CHROME).tube([(p[0], 0.922, p[2]) for p in rows[0]], 0.007, seg=4, caps=False)
    on(0x7a8086).face([(p[0], 0.9225, p[2]) for p in rows[0][:-1]], (0, 1, 0))
    on(BLACK).face([(0.32 + 0.022 * math.cos(k / 8 * TAU), 0.924, 0.19 + 0.022 * math.sin(k / 8 * TAU)) for k in range(8)], (0, 1, 0))
    on(CHROME).tube([(0.32, 0.92, 0.045), (0.32, 1.02, 0.05), (0.32, 1.04, 0.1), (0.32, 1.0, 0.14)], 0.013, seg=7)
    on(STEEL).tube([(0.32, 0.76, 0.18), (0.32, 0.5, 0.18), (0.32, 0.45, 0.02)], 0.022, seg=7)
    on(STEEL).rbox((0.46, 0.5, 0.02), (0.32, 1.42, 0.01), 0.008)
    on(0xc4d0d8).rbox((0.4, 0.44, 0.006), (0.32, 1.42, 0.022), 0)
    return t.skins


def key_cabinet():
    """Schlüsselschrank 1,5 x 1,1 m, Mitte y = 0: offene Türen, drei Reihen Haken mit Schlüsseln und Anhängern."""
    t = Teile()
    on = t.on
    rnd = random.Random(4)
    on(0x4a5258).rbox((1.5, 1.1, 0.03), (0, 0, 0.015), 0)
    for y in (-0.535, 0.535):
        on(0x5a636a).rbox((1.5, 0.03, 0.14), (0, y, 0.07), 0.004)
    for x in (-0.735, 0.735):
        on(0x5a636a).rbox((0.03, 1.1, 0.14), (x, 0, 0.07), 0.004)
        s = 1 if x > 0 else -1
        on(0x5a636a).rbox((0.7, 1.08, 0.02), (s * 1.1, 0, 0.13), 0.006)
        on(WHITE).rbox((0.4, 0.5, 0.004), (s * 1.1, 0.1, 0.142), 0)
        for k in range(6):
            on(DARK).rbox((0.32, 0.012, 0.003), (s * 1.1, 0.28 - k * 0.07, 0.145), 0)
    for r in range(3):
        y = 0.36 - r * 0.34
        on(STEEL).rbox((1.4, 0.05, 0.012), (0, y, 0.036), 0)
        for k in range(12):
            x = -0.62 + k * 0.113
            on(WHITE).rbox((0.05, 0.028, 0.004), (x, y + 0.008, 0.044), 0)
            if rnd.random() < 0.85:
                on(CHROME).tube([(x + 0.018 * math.cos(a), y - 0.055 + 0.018 * math.sin(a), 0.055) for a in [i / 8 * TAU for i in range(9)]], 0.0035, seg=4, caps=False)
                beam(on(GOLD), (x, y - 0.072, 0.055), (x - 0.008, y - 0.15, 0.055), 0.014, 0.004)
                on(rnd.choice((RED, YELLOW, BLUE, GREEN))).rbox((0.026, 0.05, 0.006), (x + 0.02, y - 0.1, 0.06), 0.003)
    return t.skins


def detector():
    """Metalldetektor zum Durchgehen, Durchgang 1,7 m längs x: Säulen mit Zonenlichtern, Kopfteil mit Anzeige, Bodenplatten."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        on(0xb8bec4).rbox((0.12, 2.16, 0.52), (s * 0.95, 1.12, 0), 0.035)
        on(DARK).rbox((0.16, 0.05, 0.58), (s * 0.95, 0.025, 0), 0.01)
        for z in (-0.262, 0.262):
            on(BLACK).rbox((0.035, 1.8, 0.006), (s * 0.95, 1.15, z), 0)
            for k in range(8):
                on(0x3aff7a if k != 3 else 0xff4a3a).rbox((0.022, 0.05, 0.004), (s * 0.95, 0.45 + k * 0.2, z * 1.014), 0)
        on(BLUE).rbox((0.006, 1.9, 0.12), (s * 0.888, 1.12, 0), 0)
    on(0xb8bec4).rbox((2.02, 0.26, 0.52), (0, 2.28, 0), 0.04)
    for z in (-1, 1):
        on(BLACK).rbox((0.62, 0.16, 0.012), (0, 2.28, z * 0.258), 0.006)
        on('schirm').rbox((0.26, 0.1, 0.004), (-0.12, 2.28, z * 0.266), 0)
        on(0x3aff7a).rbox((0.12, 0.06, 0.004), (0.16, 2.28, z * 0.266), 0)
    return t.skins


def booking():
    """Erfassungstisch der Wache 1,9 x 0,8 m: Fingerabdruckleser, Kamera auf Stativarm, Bildschirm, Tastatur, Formulare, Schubladen."""
    t = Teile()
    on = t.on
    on(0xdfe3e8).rbox((1.9, 0.045, 0.8), (0, 0.88, 0), 0.014)
    for s in (-1, 1):
        on(0x5a6068).rbox((0.46, 0.84, 0.7), (s * 0.66, 0.43, 0), 0.012)
        for k in range(3):
            on(0x6a7078).rbox((0.42, 0.24, 0.014), (s * 0.66, 0.17 + k * 0.26, 0.354), 0.006)
            on(CHROME).rbox((0.16, 0.016, 0.02), (s * 0.66, 0.25 + k * 0.26, 0.365), 0.005)
    on(0x5a6068).rbox((0.9, 0.6, 0.02), (0, 0.55, -0.32), 0)
    on(DARK).rbox((0.36, 0.09, 0.28), (-0.6, 0.95, 0.12), 0.018)
    on('schirm').rbox((0.24, 0.006, 0.17), (-0.6, 0.997, 0.13), 0)
    on(0x3aff7a).rbox((0.03, 0.006, 0.012), (-0.45, 0.997, 0.01), 0)
    on(BLACK).rbox((0.54, 0.34, 0.035), (0.55, 1.18, -0.14), 0.012)
    on('schirm').rbox((0.49, 0.29, 0.005), (0.55, 1.18, -0.121), 0)
    on(BLACK).tube([(0.55, 0.91, -0.17), (0.55, 1.1, -0.17)], 0.022, seg=7)
    on(BLACK).rbox((0.24, 0.014, 0.18), (0.55, 0.91, -0.15), 0.005)
    on(DARK).rbox((0.42, 0.02, 0.15), (0.55, 0.915, 0.17), 0.005)
    for r in range(3):
        on(0x5a6068).rbox((0.38, 0.005, 0.032), (0.55, 0.927, 0.13 + r * 0.042), 0)
    on(DARK).tube([(-0.12, 0.9, -0.25), (-0.12, 1.5, -0.25), (-0.12, 1.56, -0.1)], 0.014, seg=6)
    on(BLACK).rbox((0.15, 0.1, 0.1), (-0.12, 1.58, -0.04), 0.012)
    on(DARK).tube([(-0.12, 1.58, 0.01), (-0.12, 1.58, 0.07)], 0.036, seg=12)
    on('schirm').tube([(-0.12, 1.58, 0.07), (-0.12, 1.58, 0.073)], 0.026, seg=10)
    for k in range(4):
        on(WHITE).rbox((0.21, 0.004, 0.29), (0.04 + k * 0.006, 0.906 + k * 0.004, 0.18), 0)
    return t.skins


def ticket_pole():
    """Nummernautomat 1,15 m: Säule, geneigter Kopf mit Bildschirm, Zettelschlitz mit Nummer."""
    t = Teile()
    on = t.on
    lathe(on(DARK), [(0.19, 0), (0.18, 0.02), (0.05, 0.04)], seg=14)
    on(T).rbox((0.16, 0.86, 0.1), (0, 0.46, 0), 0.02)
    on(T).rbox((0.36, 0.34, 0.14), (0, 1.0, 0.02), 0.03, -0.35)
    m = lambda u, v, o=0.0: (u, 1.0 + v * math.cos(0.35) + (0.074 + o) * math.sin(0.35), 0.02 - v * math.sin(0.35) + (0.074 + o) * math.cos(0.35))  # noqa: E731
    on('schirm').face([m(-0.14, 0.0), m(0.14, 0.0), m(0.14, 0.13), m(-0.14, 0.13)], (0, 0.3, 1))
    on(BLACK).face([m(-0.09, -0.08), m(0.09, -0.08), m(0.09, -0.06), m(-0.09, -0.06)], (0, 0.3, 1))
    on(WHITE).face([m(-0.06, -0.14, 0.02), m(0.06, -0.14, 0.02), m(0.06, -0.07, 0.002), m(-0.06, -0.07, 0.002)], (0, 0.3, 1))
    return t.skins


def flag(colors):
    """Fahne an Standfuß, 3,0 m: Mast mit Goldspitze, Tuch hängt in Falten."""
    t = Teile()
    on = t.on
    lathe(on(DARK), [(0.21, 0), (0.2, 0.03), (0.06, 0.06), (0.035, 0.12)], seg=14)
    on(CHROME).tube([(0, 0.08, 0), (0, 2.88, 0)], 0.017, seg=8)
    lathe(on(GOLD), [(0.0, 2.86), (0.03, 2.89), (0.03, 2.92), (0.012, 2.95), (0.0, 3.02)], seg=8)
    n = 12

    def P(u, v):
        fold = 0.045 * math.sin(u * 11 + v * 1.5) * min(1, u * 3)
        return (0.02 + u * (0.78 - v * 0.28), 2.8 - v * 0.95 - u * 0.12 - 0.1 * u * v, fold + v * 0.04 * math.sin(u * 5))
    for b, c in enumerate(colors):
        for side in (-1, 1):
            rows = [[tuple(p + (0, 0, side * 0.002)[i] for i, p in enumerate(P(i / n, (b + j / 3) / 3))) for i in range(n + 1)] for j in range(4)]
            on(c).grid(rows, (0, 0, side))
    return t.skins


def bench():
    """Holzbank 2,6 m mit Rückenlehne: Latten, Stahlwangen, Armlehnen."""
    t = Teile()
    on = t.on
    for k in range(4):
        on(T).rbox((2.6, 0.035, 0.105), (0, 0.45, -0.17 + k * 0.118), 0.01)
    for k in range(4):
        on(T).rbox((2.6, 0.095, 0.03), (0, 0.56 + k * 0.112, -0.245 - k * 0.018), 0.01, -0.16)
    for x in (-1.15, 0, 1.15):
        beam(on(DARK), (x, 0.43, -0.22), (x, 0.43, 0.24), 0.05, 0.03)
        beam(on(DARK), (x, 0.0, 0.2), (x, 0.43, 0.16), 0.05, 0.03)
        beam(on(DARK), (x, 0.0, -0.3), (x, 0.44, -0.22), 0.05, 0.03)
        beam(on(DARK), (x, 0.44, -0.25), (x, 0.95, -0.33), 0.05, 0.03)
        if x:
            on(DARK).tube([(x, 0.43, 0.2), (x, 0.66, 0.2), (x, 0.69, 0.12), (x, 0.69, -0.26)], 0.017, seg=6)
    return t.skins


def extinguisher():
    """Feuerlöscher am Wandhalter, Rückseite z = 0, Fuß y = 0: Flasche, Armatur, Schlauch, Schild darüber."""
    t = Teile()
    on = t.on
    on(0x6a7077).rbox((0.12, 0.4, 0.02), (0, 0.27, 0.01), 0.004)
    lathe(on(RED), [(0.0, 0.0), (0.07, 0.0), (0.082, 0.02), (0.082, 0.4), (0.065, 0.46), (0.03, 0.49), (0.028, 0.52)], 0, 0.11, 14)
    on(WHITE).rbox((0.1, 0.15, 0.02), (0, 0.24, 0.184), 0.004)
    on(RED).rbox((0.08, 0.025, 0.004), (0, 0.29, 0.195), 0)
    on(DARK).rbox((0.05, 0.05, 0.06), (0, 0.54, 0.11), 0.008)
    beam(on(DARK), (0, 0.57, 0.06), (0, 0.6, 0.2), 0.022, 0.012)
    beam(on(DARK), (0, 0.55, 0.12), (0, 0.55, 0.21), 0.02, 0.01)
    on(BLACK).tube([(0.03, 0.54, 0.11), (0.11, 0.5, 0.12), (0.115, 0.3, 0.13), (0.1, 0.14, 0.14)], 0.012, seg=6)
    on(BLACK).tube([(0.1, 0.16, 0.14), (0.095, 0.06, 0.145)], lambda u: 0.014 + 0.012 * u, seg=8)
    on(RED).rbox((0.2, 0.2, 0.01), (0, 0.86, 0.006), 0.004)
    on(WHITE).tube([(-0.02, 0.8, 0.013), (-0.02, 0.89, 0.013)], 0.022, seg=8)
    beam(on(WHITE), (-0.02, 0.9, 0.013), (0.05, 0.87, 0.013), 0.015, 0.006)
    return t.skins


# --- Feuerwache -----------------------------------------------------------------------------------------------------------------

def turnout():
    """Offener Einsatzspind 0,78 x 2,35 x 0,6 m: Jacke mit Reflexstreifen am Haken, Hose, Helm mit Visier, Stiefel, Namensschild."""
    t = Teile()
    on = t.on
    on(0x3a4048).rbox((0.76, 2.3, 0.03), (0, 1.17, -0.27), 0)
    for x in (-0.37, 0.37):
        on(RED).rbox((0.03, 2.32, 0.56), (x, 1.17, 0), 0.006)
    for y, h in ((0.04, 0.08), (1.98, 0.03), (2.34, 0.05)):
        on(RED if h > 0.03 else 0x4a5058).rbox((0.76, h, 0.56), (0, y, 0), 0.006)
    on(WHITE).rbox((0.36, 0.09, 0.012), (0, 2.29, 0.285), 0.004)
    on(CHROME).tube([(-0.34, 1.9, 0.0), (0.34, 1.9, 0.0)], 0.012, seg=6)
    on(CHROME).tube([(0, 1.9, 0), (0, 1.84, 0.0), (-0.2, 1.74, 0), (0.2, 1.74, 0), (0, 1.84, 0)], 0.007, seg=4)
    J = 0xc9a63a
    rows = []
    for y, w, d in ((1.76, 0.07, 0.05), (1.72, 0.19, 0.08), (1.62, 0.23, 0.1), (1.35, 0.235, 0.11), (1.0, 0.26, 0.12), (0.88, 0.27, 0.12)):
        rows.append([(w * math.cos(a), y + 0.01 * math.sin(a * 5) * (y < 1), d * math.sin(a) * (1 + 0.12 * math.cos(a * 6))) for a in [i / 24 * TAU for i in range(25)]])
    on(J).grid(rows, lambda p: (p[0], 0, p[2]))
    for y in (1.0, 1.32):
        for c, o, h in ((HIVIS, 0.004, 0.09), (CHROME, 0.007, 0.045)):
            r = [[((0.255 if y < 1.2 else 0.236) * math.cos(a) * (1 + o * 5), y + dy, ((0.12 if y < 1.2 else 0.11) * (1 + 0.12 * math.cos(a * 6)) + o) * math.sin(a)) for a in [i / 24 * TAU for i in range(25)]] for dy in (-h / 2, h / 2)]
            on(c).grid(r, lambda p: (p[0], 0, p[2]))
    for s in (-1, 1):
        on(J).tube([(s * 0.19, 1.68, 0), (s * 0.28, 1.5, 0.03), (s * 0.3, 1.2, 0.07), (s * 0.29, 1.08, 0.09)], lambda u: 0.075 - 0.015 * u, seg=9)
        on(CHROME).tube([(s * 0.3, 1.24, 0.065), (s * 0.3, 1.19, 0.071)], 0.069, seg=9, caps=False)
        on(J).rbox((0.16, 0.16, 0.03), (s * 0.12, 1.14, 0.135), 0.01)
    on(DARK).rbox((0.012, 0.8, 0.01), (0, 1.3, 0.124), 0)
    z = 0.04  # Helm auf dem Boden des Fachs
    lathe(on(WHITE), [(0.17, 2.0), (0.165, 2.03), (0.15, 2.06), (0.148, 2.12), (0.12, 2.19), (0.06, 2.225), (0.0, 2.23)], 0, z, 18)
    on(0xf0c020).rbox((0.03, 0.03, 0.26), (0, 2.225, z), 0.012)
    rows = [[(0.158 * math.sin(a), y, z + 0.158 * math.cos(a)) for a in [-1.2 + i / 10 * 2.4 for i in range(11)]] for y in (2.03, 2.12)]
    on(0xd89a28).grid(rows, lambda p: (p[0], 0, p[2] - z))
    for s in (-1, 1):  # Stiefel
        x = s * 0.13
        rows = []
        for y, a, b, zz in ((0.085, 0.062, 0.14, 0.1), (0.14, 0.062, 0.135, 0.1), (0.2, 0.06, 0.09, 0.05), (0.27, 0.06, 0.07, 0.03), (0.42, 0.07, 0.078, 0.03)):
            rows.append([(x + a * math.cos(k / 12 * TAU), y, zz + b * math.sin(k / 12 * TAU)) for k in range(13)])
        on(BLACK).grid(rows, lambda p, x=x: (p[0] - x, 0, p[2] - 0.05))
        on(YELLOW).tube([(x, 0.39, 0.03), (x, 0.42, 0.03)], 0.075, seg=12, caps=False)
        on(YELLOW).rbox((0.13, 0.025, 0.29), (x, 0.095, 0.1), 0.01)
    return t.skins


def scba():
    """Atemschutz-Gestell 2,0 m an der Wand (Rückseite z = 0): vier Geräte mit Flasche, Trageplatte, Gurten, Manometer und Maske."""
    t = Teile()
    on = t.on
    for y in (0.36, 1.5):
        on(0x4a4f55).rbox((2.0, 0.07, 0.05), (0, y, 0.03), 0.008)
    on(0x4a4f55).rbox((2.0, 0.04, 0.4), (0, 0.38, 0.22), 0.008)
    for x in (-0.95, 0.95):
        on(0x4a4f55).rbox((0.06, 1.55, 0.05), (x, 0.78, 0.03), 0.006)
    for k in range(4):
        x = -0.72 + k * 0.48
        on(BLACK).rbox((0.26, 0.72, 0.03), (x, 0.8, 0.1), 0.012)
        lathe(on(YELLOW if k % 2 else 0xc8ccd0), [(0.0, 0.42), (0.06, 0.43), (0.085, 0.47), (0.085, 0.95), (0.06, 1.02), (0.025, 1.05), (0.025, 1.08)], x, 0.22, 14)
        on(BLACK).tube([(x, 0.62, 0.22), (x, 0.66, 0.22)], 0.088, seg=14, caps=False)
        on(BLACK).tube([(x, 0.84, 0.22), (x, 0.88, 0.22)], 0.088, seg=14, caps=False)
        on(CHROME).rbox((0.05, 0.05, 0.05), (x, 1.1, 0.22), 0.008)
        on(BLACK).tube([(x + 0.03, 1.1, 0.22), (x + 0.07, 1.1, 0.22)], 0.028, seg=8)
        for s in (-1, 1):
            on(DARK).tube([(x + s * 0.09, 1.14, 0.12), (x + s * 0.15, 0.98, 0.26), (x + s * 0.15, 0.72, 0.28), (x + s * 0.1, 0.5, 0.14)], 0.022, seg=5, squash=(1.0, 0.45))
        on(BLACK).tube([(x + 0.05, 1.08, 0.24), (x + 0.17, 1.0, 0.31), (x + 0.16, 0.8, 0.33)], 0.009, seg=5)
        on(WHITE).tube([(x + 0.16, 0.8, 0.325), (x + 0.16, 0.8, 0.345)], 0.03, seg=10)
        on(CHROME).tube([(x, 1.5, 0.05), (x, 1.5, 0.12), (x, 1.53, 0.13)], 0.01, seg=5)  # Maske am Haken
        on(BLACK).ellipsoid((x, 1.37, 0.12), (0.085, 0.115, 0.07), 12, 8)
        on(0x6f93a6).ellipsoid((x, 1.4, 0.14), (0.072, 0.07, 0.062), 12, 8)
        on(DARK).tube([(x, 1.3, 0.17), (x, 1.29, 0.225)], 0.035, seg=10)
    return t.skins


def reel():
    """Schlauchhaspel an der Wand, Mitte der Trommel 0,85 m hoch: rote Scheiben, gewickelter Schlauch, Strahlrohr, Konsole."""
    t = Teile()
    on = t.on
    c = 0.85
    on(0x4a4f55).rbox((0.24, 0.5, 0.04), (0, c, 0.02), 0.01)
    on(STEEL).tube([(0, c, 0.02), (0, c, 0.4)], 0.035, seg=8)
    for z in (0.12, 0.34):
        on(RED).tube([(0, c, z), (0, c, z + 0.02)], 0.38, seg=26)
        on(RED).tube(ring(0, c, 0.38, z + 0.01, 26), 0.016, seg=5, caps=False)
    for j in range(5):
        on(BLACK if j % 2 else 0x26282b).tube([(0, c, 0.145 + j * 0.039), (0, c, 0.182 + j * 0.039)], 0.32, seg=24, caps=False)
    for k in range(5):
        a = k / 5 * TAU + 0.3
        on(0x8a1a14).tube([(0.24 * math.cos(a), c + 0.24 * math.sin(a), 0.36), (0.24 * math.cos(a), c + 0.24 * math.sin(a), 0.362)], 0.07, seg=12)
    on(CHROME).tube([(0, c, 0.36), (0, c, 0.4)], 0.07, seg=12)
    on(BLACK).tube([(0.3, c - 0.08, 0.24), (0.36, c - 0.35, 0.26), (0.34, c - 0.55, 0.25)], 0.02, seg=7)
    on(CHROME).tube([(0.34, c - 0.53, 0.25), (0.335, c - 0.68, 0.25)], lambda u: 0.026 - 0.008 * u, seg=8)
    on(0x4a4f55).rbox((0.12, 0.04, 0.24), (0.34, c - 0.52, 0.12), 0.006)
    return t.skins


def tool_board():
    """Gerätewand der Feuerwehr 2,0 x 0,95 m, Mitte y = 0: Feuerwehraxt, Halligan-Werkzeug, Bolzenschneider, Einreißhaken, Handlampe."""
    t = Teile()
    on = t.on
    on(0x6a4a2a).rbox((2.0, 0.95, 0.03), (0, 0, 0.015), 0.008)
    for y in (-0.455, 0.455):
        on(0x4e351d).rbox((2.0, 0.05, 0.04), (0, y, 0.02), 0.006)
    z = 0.07
    on(0xc8a070).tube([(-0.78, -0.36, z), (-0.76, 0.3, z)], 0.019, seg=7)
    on(RED).face([(-0.8, 0.2, z + 0.012), (-0.72, 0.21, z + 0.012), (-0.6, 0.13, z), (-0.58, 0.37, z), (-0.72, 0.32, z + 0.012), (-0.8, 0.31, z + 0.012)], (0, 0, 1))
    on(RED).rbox((0.12, 0.08, 0.035), (-0.77, 0.26, z), 0.008)
    beam(on(RED), (-0.83, 0.26, z), (-0.93, 0.23, z), 0.03, 0.02)
    on(CHROME).face([(-0.605, 0.128, z + 0.004), (-0.58, 0.12, z + 0.002), (-0.56, 0.38, z + 0.002), (-0.585, 0.372, z + 0.004)], (0, 0, 1))
    on(STEEL).tube([(-0.35, -0.36, z), (-0.2, 0.32, z)], 0.017, seg=7)
    beam(on(STEEL), (-0.27, 0.32, z), (-0.1, 0.3, z), 0.04, 0.03)
    beam(on(STEEL), (-0.2, 0.32, z), (-0.17, 0.43, z), 0.03, 0.03)
    for s in (-1, 1):
        beam(on(STEEL), (-0.35, -0.34, z), (-0.37 + s * 0.025, -0.43, z), 0.02, 0.016)
        on(RED).tube([(0.2 + s * 0.02, 0.06, z), (0.2 + s * 0.09, -0.1, z), (0.2 + s * 0.07, -0.38, z)], 0.016, seg=6)  # Bolzenschneider
        on(BLACK).tube([(0.2 + s * 0.075, -0.24, z), (0.2 + s * 0.07, -0.39, z)], 0.021, seg=6)
        beam(on(STEEL), (0.2 + s * 0.02, 0.06, z), (0.2 + s * 0.03, 0.2, z), 0.05, 0.025)
        beam(on(STEEL), (0.2 + s * 0.035, 0.18, z), (0.2 + s * 0.006, 0.3, z), 0.035, 0.02)
    on(CHROME).tube([(0.2, 0.09, z - 0.02), (0.2, 0.09, z + 0.025)], 0.022, seg=8)
    on(YELLOW).tube([(0.55, -0.4, z), (0.55, 0.36, z)], 0.018, seg=7)
    beam(on(STEEL), (0.55, 0.34, z), (0.55, 0.45, z), 0.03, 0.02)
    on(STEEL).tube([(0.55, 0.38, z), (0.64, 0.4, z), (0.66, 0.3, z)], 0.011, seg=5)
    on(YELLOW).rbox((0.15, 0.13, 0.1), (0.82, 0.12, 0.09), 0.02)  # Handlampen
    on(BLACK).tube([(0.76, 0.2, 0.09), (0.76, 0.25, 0.09), (0.88, 0.25, 0.09), (0.88, 0.2, 0.09)], 0.012, seg=5)
    on(BLACK).tube([(0.82, 0.12, 0.14), (0.82, 0.12, 0.16)], 0.055, seg=12)
    on('licht').tube([(0.82, 0.12, 0.16), (0.82, 0.12, 0.163)], 0.044, seg=12)
    on(DARK).tube([(0.82 + 0.13 * math.cos(k / 16 * TAU), -0.22 + 0.13 * math.sin(k / 16 * TAU), 0.06) for k in range(17)], 0.022, seg=5, caps=False)
    return t.skins


def hose_roll(on, x, y, z, r, c, s, w=0.085):
    """Doppelt gerollter Schlauch, Achse z, mit Kupplung; nur die Stirnseite `s` ist ausgearbeitet."""
    n = 18
    for j, q in enumerate((1.0, 0.82, 0.64, 0.46)):
        rows = [[(x + r * q * math.cos(k / n * TAU), y + r * q * math.sin(k / n * TAU), z + dz) for k in range(n + 1)] for dz in (-w / 2, w / 2)]
        if j == 0:
            on(c).grid(rows, lambda p: (p[0] - x, p[1] - y, 0))
        a = [(x + r * q * math.cos(k / n * TAU), y + r * q * math.sin(k / n * TAU), z + s * w / 2) for k in range(n + 1)]
        b = [(x + r * (q - 0.15) * math.cos(k / n * TAU), y + r * (q - 0.15) * math.sin(k / n * TAU), z + s * w / 2) for k in range(n + 1)]
        d = [(x + r * (q - 0.18) * math.cos(k / n * TAU), y + r * (q - 0.18) * math.sin(k / n * TAU), z + s * w * 0.4) for k in range(n + 1)]
        on(c).grid([a, b], (0, 0, s))
        on(0x4a4a44).grid([b, d], (0, 0, s))
    on(0x4a4a44).tube([(x, y, z - w * 0.4), (x, y, z + w * 0.4)], r * 0.29, seg=12)
    on(CHROME).tube([(x + r * 0.95, y + r * 0.2, z), (x + r * 1.0, y + r * 0.5, z)], 0.035, seg=9)


def hose_rack():
    """Schlauchregal 2,0 x 1,6 x 0,5 m: zwei Böden mit je vier stehenden Schlauchrollen, oben Strahlrohre und Verteiler."""
    t = Teile()
    on = t.on
    for x in (-0.97, 0.97):
        for z in (-0.21, 0.21):
            on(0x4a4f55).rbox((0.05, 1.55, 0.05), (x, 0.78, z), 0.006)
    for y in (0.1, 0.68, 1.26):
        on(0x5a6068).rbox((1.96, 0.035, 0.48), (0, y, 0), 0.006)
    for r, y in enumerate((0.32, 0.9)):
        for k in range(4):
            hose_roll(on, -0.71 + k * 0.47, y, 0.05, 0.2, (0xd8d2b8, 0xc8281c, 0xd8d2b8, 0xe0c23a)[(k + r) % 4], 1)
            hose_roll(on, -0.71 + k * 0.47, y, -0.1, 0.2, (0xd8d2b8, 0xc8281c, 0xd8d2b8, 0xe0c23a)[(k + r + 1) % 4], -1)
    for k in range(3):
        x = -0.7 + k * 0.2
        on(RED if k % 2 else CHROME).tube([(x, 1.31, -0.1), (x, 1.31, 0.18)], lambda u: 0.036 - 0.014 * u, seg=9)
        on(BLACK).tube([(x, 1.31, -0.12), (x, 1.31, -0.08)], 0.045, seg=9)
    on(RED).tube([(0.3, 1.36, -0.1), (0.3, 1.36, 0.06)], 0.07, seg=10)  # Verteiler
    for s in (-1, 0, 1):
        on(CHROME).tube([(0.3, 1.36, 0.04), (0.3 + s * 0.13, 1.36, 0.18)], 0.036, seg=8)
        on(RED).tube([(0.3 + s * 0.08, 1.4, 0.12), (0.3 + s * 0.08, 1.45, 0.12)], 0.03, seg=8)
    return t.skins


def pole():
    """Rutschstange 4,0 m mit Fußpolster, Deckenkranz und Geländerring."""
    t = Teile()
    on = t.on
    lathe(on(0x3a3d42), [(0.62, 0.0), (0.62, 0.05), (0.56, 0.075), (0.08, 0.08)], seg=26)
    lathe(on(YELLOW), [(0.63, 0.005), (0.635, 0.03), (0.63, 0.055)], seg=26)
    on(GOLD).tube([(0, 0.05, 0), (0, 3.98, 0)], 0.038, seg=12)
    lathe(on(GOLD), [(0.1, 0.08), (0.09, 0.1), (0.045, 0.14)], seg=14)
    lathe(on(0x1a1c1e), [(0.0, 3.86), (0.46, 3.86)], seg=26)
    lathe(on(YELLOW), [(0.46, 3.86), (0.46, 3.8), (0.54, 3.8), (0.54, 3.89)], seg=26)
    return t.skins


def fridge():
    """Kühlschrank 0,65 x 1,8 x 0,62 m: Gefrierfach, Griffe, Zettel mit Magneten."""
    t = Teile()
    on = t.on
    on(CHROME).rbox((0.65, 1.76, 0.56), (0, 0.91, -0.02), 0.02)
    on(BLACK).rbox((0.6, 0.05, 0.5), (0, 0.025, -0.02), 0)
    on(0xd6dade).rbox((0.65, 1.16, 0.05), (0, 0.64, 0.285), 0.018)
    on(0xd6dade).rbox((0.65, 0.54, 0.05), (0, 1.51, 0.285), 0.018)
    for a, b in ((0.8, 1.15), (1.32, 1.6)):
        on(STEEL).tube([(-0.25, a, 0.31), (-0.25, a + 0.02, 0.35), (-0.25, b - 0.02, 0.35), (-0.25, b, 0.31)], 0.012, seg=6)
    for x, y, c in ((0.1, 0.98, 0xf4ecc0), (0.0, 0.78, WHITE), (0.16, 1.5, 0xbfe0f0)):
        on(c).rbox((0.13, 0.15, 0.003), (x, y, 0.312), 0)
        on(RED).tube([(x, y + 0.06, 0.312), (x, y + 0.06, 0.32)], 0.012, seg=7)
    return t.skins


# --- Rettungswache, Krankenhaus ----------------------------------------------------------------------------------------------------

def backpack():
    """Notfallrucksack 0,5 x 0,45 x 0,28 m: Fronttaschen, Reflexstreifen, Kreuz, Griff."""
    t = Teile()
    on = t.on
    on(T).rbox((0.48, 0.44, 0.22), (0, 0.23, 0), 0.05)
    on(T).rbox((0.36, 0.2, 0.09), (0, 0.15, 0.13), 0.03)
    on(T2).rbox((0.37, 0.012, 0.02), (0, 0.235, 0.165), 0)
    for y in (0.29, 0.06):
        on(0xe8ecd0).rbox((0.485, 0.03, 0.225), (0, y, 0), 0.05)
    on(WHITE).tube([(0, 0.36, 0.108), (0, 0.36, 0.114)], 0.055, seg=14)
    cross(on, 0, 0.36, 0.117, 0.07, GREEN)
    on(BLACK).tube([(-0.07, 0.44, 0), (-0.05, 0.49, 0), (0.05, 0.49, 0), (0.07, 0.44, 0)], 0.014, seg=6)
    for s in (-1, 1):
        on(BLACK).rbox((0.03, 0.4, 0.23), (s * 0.15, 0.23, 0), 0.01)
    return t.skins


def oxygen():
    """Sauerstoffgestell 2,0 m: vier Flaschen mit Schulter, Ventil, Druckminderer und Kettensicherung."""
    t = Teile()
    on = t.on
    on(0x4a4f55).rbox((2.0, 0.06, 0.42), (0, 0.06, 0), 0.01)
    for x in (-0.96, 0.96):
        on(0x4a4f55).rbox((0.05, 1.3, 0.05), (x, 0.7, -0.17), 0.006)
    for y in (0.6, 1.15):
        on(0x4a4f55).rbox((1.96, 0.05, 0.04), (0, y, -0.17), 0.006)
        on(CHROME).tube([(-0.95 + k * 0.1, y - 0.015 * (k % 2), 0.135) for k in range(20)], 0.007, seg=4)
    for k in range(4):
        x = -0.68 + k * 0.45
        c = T if k % 2 else WHITE
        lathe(on(c), [(0.0, 0.09), (0.11, 0.09), (0.118, 0.11), (0.118, 1.1)], x, 0, 16)
        lathe(on(WHITE), [(0.118, 1.1), (0.1, 1.2), (0.05, 1.27), (0.032, 1.29)], x, 0, 16)
        on(0xb8903a).tube([(x, 1.28, 0), (x, 1.38, 0)], 0.022, seg=8)
        on(DARK).tube([(x, 1.38, 0), (x, 1.41, 0)], 0.045, seg=9)
        on(CHROME).tube([(x, 1.33, 0), (x, 1.33, 0.12)], 0.017, seg=7)
        for s in (-1, 1):
            on(WHITE).tube([(x + s * 0.045, 1.37, 0.1), (x + s * 0.045, 1.37, 0.12)], 0.034, seg=10)
        on(GREEN).rbox((0.13, 0.16, 0.012), (x, 0.8, 0.115), 0)
        on(WHITE).rbox((0.09, 0.02, 0.014), (x, 0.84, 0.116), 0)
    return t.skins


def supply_shelf():
    """Materialregal 2,2 x 2,1 x 0,45 m: vier Böden mit Sichtlagerkästen, Verbandspäckchen, Rollen und Handschuhspendern."""
    t = Teile()
    on = t.on
    rnd = random.Random(9)
    F = 0xdfe3e6
    on(F).rbox((2.2, 2.06, 0.02), (0, 1.05, -0.21), 0)
    for x in (-1.09, 0, 1.09):
        on(F).rbox((0.03, 2.1, 0.44), (x, 1.05, 0), 0.005)
    on(F).rbox((2.2, 0.04, 0.45), (0, 2.1, 0), 0.008)
    for r in range(4):
        y = 0.1 + r * 0.5
        on(CHROME).rbox((2.16, 0.03, 0.43), (0, y, 0), 0.004)
        for b in range(2):
            x0 = -1.06 + b * 1.09
            kind = (r + b) % 3
            if kind == 0:
                for k in range(4):
                    x = x0 + 0.14 + k * 0.25
                    c = (0x2f6fd0, 0xd8342a, 0x2f6fd0, YELLOW)[k]
                    on(c).rbox((0.22, 0.14, 0.34), (x, y + 0.09, 0), 0.012)
                    on(WHITE).rbox((0.12, 0.05, 0.004), (x, y + 0.07, 0.172), 0)
                    for _ in range(4):
                        on(rnd.choice((WHITE, 0xe9d9b0, 0xbfe0c8))).rbox((0.08, 0.05, 0.1), (x + rnd.uniform(-0.05, 0.05), y + 0.17, rnd.uniform(-0.1, 0.1)), 0.008)
            elif kind == 1:
                for k in range(3):
                    x = x0 + 0.19 + k * 0.34
                    on((WHITE, 0xbfe0c8, 0xd0e2f0)[k]).rbox((0.3, 0.22, 0.32), (x, y + 0.127, 0), 0.006)
                    cross(on, x - 0.07, y + 0.14, 0.163, 0.09, RED if k != 1 else GREEN)
                    for j in range(2):
                        on(0x5a7a9a).rbox((0.1, 0.014, 0.004), (x + 0.07, y + 0.17 - j * 0.04, 0.163), 0)
            else:
                for k in range(8):
                    x = x0 + 0.08 + k * 0.13
                    for j in range(2):
                        on(WHITE if (k + j) % 3 else 0xe9d9b0).tube([(x, y + 0.075 + j * 0.115, -0.05), (x, y + 0.075 + j * 0.115, 0.14)], 0.055, seg=10)
                        on(0xb8b0a0).tube([(x, y + 0.075 + j * 0.115, 0.14), (x, y + 0.075 + j * 0.115, 0.142)], 0.018, seg=7)
    return t.skins


def medicine():
    """Medikamentenschrank 2,0 x 2,0 x 0,45 m: unten Türen, oben zwei Glasflügel (Scheibe setzt das Spiel) mit Flaschen und Schachteln."""
    t = Teile()
    on = t.on
    rnd = random.Random(14)
    F = 0xe6eaec
    on(F).rbox((2.0, 0.86, 0.44), (0, 0.47, 0), 0.01)
    on(DARK).rbox((1.96, 0.06, 0.4), (0, 0.03, 0), 0)
    on(CHROME).rbox((2.02, 0.03, 0.46), (0, 0.915, 0), 0.006)
    for k in range(4):
        x = -0.74 + k * 0.494
        on(WHITE).rbox((0.47, 0.76, 0.016), (x, 0.48, 0.226), 0.008)
        on(CHROME).rbox((0.014, 0.16, 0.022), (x + (0.18 if k % 2 == 0 else -0.18), 0.68, 0.242), 0.005)
    on(F).rbox((2.0, 1.1, 0.02), (0, 1.47, -0.2), 0)
    for x in (-0.985, 0, 0.985):
        on(F).rbox((0.035, 1.1, 0.42), (x, 1.47, 0), 0.005)
    on(F).rbox((2.0, 0.05, 0.44), (0, 2.02, 0), 0.01)
    for s in (-1, 1):
        for a in (0.03, 0.96):
            on(CHROME).rbox((0.03, 1.06, 0.025), (s * a, 1.47, 0.212), 0.005)
        for y in (0.95, 1.98):
            on(CHROME).rbox((0.95, 0.03, 0.025), (s * 0.495, y, 0.212), 0.005)
        on(BLACK).tube([(s * 0.06, 1.38, 0.225), (s * 0.06, 1.38, 0.25), (s * 0.06, 1.55, 0.25), (s * 0.06, 1.55, 0.225)], 0.007, seg=5)
    for r in range(3):
        y = 0.935 + r * 0.35
        if r:
            on(0xc8dce4).rbox((1.94, 0.014, 0.36), (0, y - 0.007, -0.01), 0)
        for s in (-1, 1):
            x = 0.09
            while x < 0.9:
                kind = rnd.randint(0, 2)
                if kind == 0:
                    c, w = rnd.choice((0x7a4a20, 0x7a4a20, 0x2a5a8a, WHITE)), 0.03
                    for _ in range(3):
                        if x + 0.07 > 0.94:
                            break
                        lathe(on(c), [(w, 0), (w, 0.1), (w * 0.5, 0.125), (w * 0.5, 0.14)], s * (x + 0.035), 0.06, 8, y)
                        lathe(on(WHITE), [(w * 0.62, 0.135), (w * 0.62, 0.165), (0, 0.165)], s * (x + 0.035), 0.06, 8, y)
                        on(WHITE).tube([(s * (x + 0.035), y + 0.03, 0.06), (s * (x + 0.035), y + 0.08, 0.06)], w * 1.04, seg=8, caps=False)
                        x += 0.072
                else:
                    w, h = rnd.uniform(0.07, 0.14), rnd.uniform(0.1, 0.22)
                    if x + w > 0.95:
                        break
                    on(rnd.choice((WHITE, 0xbfe0c8, 0xf0c0a0, 0xd0e2f0))).rbox((w, h, 0.18), (s * (x + w / 2), y + h / 2, 0.0), 0)
                    on(rnd.choice((RED, BLUE, GREEN, ORANGE))).rbox((w * 0.8, 0.025, 0.004), (s * (x + w / 2), y + h * 0.7, 0.092), 0)
                    x += w + 0.008
                x += 0.01
    return t.skins


def defib():
    """Defibrillator-Wandkasten 0,38 x 0,42 m, Mitte y = 0, Rückseite z = 0: grüner Kasten, Sichtfenster mit Gerät, Herz, Bereitschaftslampe."""
    t = Teile()
    on = t.on
    on(WHITE).rbox((0.38, 0.42, 0.18), (0, 0, 0.09), 0.025)
    on(GREEN).rbox((0.38, 0.13, 0.186), (0, 0.145, 0.09), 0.025)
    t.text(WHITE, front(0.184), 'AED', 0.03, 0.115, 0.075)
    cross(on, -0.12, 0.145, 0.186, 0.07)
    on(0x2a3a44).rbox((0.28, 0.22, 0.008), (0, -0.06, 0.182), 0.008)
    on(0xe0a21f).rbox((0.2, 0.14, 0.008), (0, -0.07, 0.186), 0.01)
    on(DARK).rbox((0.09, 0.05, 0.006), (-0.03, -0.05, 0.192), 0)
    on(RED).tube([(0.055, -0.05, 0.19), (0.055, -0.05, 0.197)], 0.02, seg=10)
    on(0x3aff7a).tube([(0.15, 0.03, 0.18), (0.15, 0.03, 0.19)], 0.01, seg=7)
    return t.skins


def first_aid():
    """Verbandkasten 0,42 x 0,4 m, Mitte y = 0, Rückseite z = 0."""
    t = Teile()
    on = t.on
    on(GREEN).rbox((0.42, 0.4, 0.14), (0, 0, 0.07), 0.02)
    on(0x1f7a44).rbox((0.4, 0.38, 0.012), (0, 0, 0.142), 0.012)
    cross(on, 0, 0.01, 0.151, 0.22)
    on(CHROME).rbox((0.05, 0.03, 0.016), (0.17, 0, 0.15), 0.004)
    for s in (-1, 1):
        on(CHROME).tube([(-0.2, s * 0.13 - 0.03, 0.145), (-0.2, s * 0.13 + 0.03, 0.145)], 0.008, seg=6)
    return t.skins


def couch():
    """Behandlungsliege 2,0 (x) x 0,75 m, Kopf bei -x: verstellbares Kopfteil, Papierauflage, Hubgestell, Rollen."""
    t = Teile()
    on = t.on
    for x in (-0.7, 0.7):
        for z in (-0.28, 0.28):
            wheel(on, x, z, 0.055)
        on(0x6a7077).rbox((0.08, 0.06, 0.66), (x, 0.13, 0), 0.01)
    on(0x6a7077).rbox((1.5, 0.05, 0.08), (0, 0.14, 0), 0.01)
    for s in (-1, 1):
        beam(on(STEEL), (-0.55, 0.16, s * 0.22), (0.5, 0.6, s * 0.22), 0.05, 0.03)
        beam(on(STEEL), (0.55, 0.16, s * 0.18), (-0.5, 0.6, s * 0.18), 0.05, 0.03)
    on(0xe9edf0).rbox((1.9, 0.06, 0.66), (0.02, 0.64, 0), 0.012)
    on(T).rbox((1.36, 0.1, 0.74), (0.3, 0.72, 0), 0.035)
    m = lambda x, y: (x, y)  # noqa: E731
    a = 0.5
    rows = []
    for v, d in ((0, 0), (0, 0.1), (0.62, 0.1), (0.62, 0)):
        x, y = -0.4 - v * math.cos(a) - d * math.sin(a), 0.69 + v * math.sin(a) + d * math.cos(a)
        rows.append([(x, y, -0.36), (x, y, 0.36)])
    c = (-0.65, 0.88)
    on(T).grid(rows + rows[:1], lambda p: (p[0] - c[0], p[1] - c[1], 0))
    for s in (-1, 1):
        on(T).face([(r[0][0], r[0][1], s * 0.36) for r in rows], (0, 0, s))
    P = lambda v, z, o: (-0.4 - v * math.cos(a) - (0.1 + o) * math.sin(a), 0.69 + v * math.sin(a) + (0.1 + o) * math.cos(a), z)  # noqa: E731
    on(WHITE).face([P(0.02, -0.25, 0.004), P(0.6, -0.25, 0.004), P(0.6, 0.25, 0.004), P(0.02, 0.25, 0.004)], (-0.5, 1, 0))
    on(WHITE).rbox((1.34, 0.004, 0.5), (0.3, 0.773, 0), 0)
    rows = [[P(v, -0.2 + 0.4 * k / 6, 0.01 + 0.07 * math.sin(math.pi * k / 6) * w) for k in range(7)] for v, w in ((0.24, 0.1), (0.34, 0.9), (0.5, 0.9), (0.6, 0.1))]
    on(0xe4eef4).grid(rows, (-0.5, 1, 0))
    on(WHITE).tube([(0.99, 0.62, -0.3), (0.99, 0.62, 0.3)], 0.05, seg=12)
    return t.skins


def drip():
    """Infusionsständer 1,95 m: fünf Rollen, Teleskopstange, vier Haken, zwei Beutel mit Tropfkammer, Infusionspumpe."""
    t = Teile()
    on = t.on
    for k in range(5):
        a = k / 5 * TAU
        beam(on(DARK), (0, 0.09, 0), (0.25 * math.cos(a), 0.07, 0.25 * math.sin(a)), 0.035, 0.025)
        on(BLACK).ellipsoid((0.25 * math.cos(a), 0.03, 0.25 * math.sin(a)), (0.028, 0.03, 0.028), 8, 5)
    on(CHROME).tube([(0, 0.08, 0), (0, 1.1, 0)], 0.016, seg=8)
    on(CHROME).tube([(0, 1.1, 0), (0, 1.9, 0)], 0.01, seg=7)
    on(DARK).tube([(0, 1.06, 0), (0, 1.14, 0)], 0.025, seg=8)
    for s in (-1, 1):
        on(CHROME).tube([(0, 1.9, 0), (s * 0.15, 1.92, 0), (s * 0.18, 1.89, 0), (s * 0.18, 1.86, 0)], 0.006, seg=5)
        on(CHROME).tube([(0, 1.9, 0), (0, 1.92, s * 0.15), (0, 1.89, s * 0.18)], 0.006, seg=5)
        x = s * 0.18
        rows = [[(x + w * math.cos(k / 10 * TAU), y, d * math.sin(k / 10 * TAU)) for k in range(11)] for y, w, d in ((1.86, 0.03, 0.006), (1.82, 0.06, 0.02), (1.7, 0.062, 0.028), (1.62, 0.05, 0.024), (1.6, 0.015, 0.012))]
        on(0xcfe6ee if s < 0 else 0xf0e0b0).grid(rows, lambda p, x=x: (p[0] - x, 0, p[2] * 4))
        on(WHITE).rbox((0.07, 0.07, 0.006), (x, 1.74, 0.028), 0)
        on(0xe4eef2).tube([(x, 1.6, 0), (x, 1.53, 0)], 0.011, seg=7)
        on(0xd8e4e8).tube([(x, 1.53, 0), (x * 0.9, 1.3, 0.03), (0.02, 1.2, 0.07)], 0.004, seg=4)
    on(0xe4e8ea).rbox((0.16, 0.2, 0.11), (0.02, 1.24, 0.05), 0.015)
    on('schirm').rbox((0.1, 0.05, 0.004), (0.02, 1.29, 0.107), 0)
    for k in range(6):
        on(BLUE if k else GREEN).rbox((0.022, 0.018, 0.005), (-0.02 + (k % 3) * 0.04, 1.23 - (k // 3) * 0.03, 0.107), 0)
    return t.skins


def washbasin():
    """Waschplatz 0,95 x 0,6 m an der Wand: Unterschrank, Becken, Armatur mit Ellenbogenhebel, Spiegel, Seifen- und Handtuchspender."""
    t = Teile()
    on = t.on
    on(0xe9edf0).rbox((0.95, 0.8, 0.52), (0, 0.45, 0.28), 0.012)
    on(DARK).rbox((0.9, 0.06, 0.46), (0, 0.03, 0.27), 0)
    for s in (-1, 1):
        on(WHITE).rbox((0.45, 0.7, 0.016), (s * 0.232, 0.46, 0.546), 0.008)
        on(CHROME).rbox((0.014, 0.14, 0.02), (s * 0.05, 0.66, 0.56), 0.005)
    on(WHITE).rbox((0.98, 0.05, 0.58), (0, 0.875, 0.29), 0.014)
    n = 18
    rows = [[(r * 1.3 * math.cos(k / n * TAU), y, 0.31 + r * math.sin(k / n * TAU)) for k in range(n + 1)] for r, y in ((0.2, 0.901), (0.19, 0.915), (0.175, 0.905))]
    on(0xf8fafa).grid(rows, (0, 1, 0))
    on(0xc4ccd2).face([(p[0], 0.903, p[2]) for p in rows[2][:-1]], (0, 1, 0))
    on(DARK).face([(0.02 * math.cos(k / 8 * TAU), 0.905, 0.31 + 0.02 * math.sin(k / 8 * TAU)) for k in range(8)], (0, 1, 0))
    on(CHROME).tube([(0, 0.9, 0.07), (0, 1.08, 0.07), (0, 1.13, 0.12), (0, 1.12, 0.22), (0, 1.07, 0.24)], 0.014, seg=7)
    beam(on(CHROME), (0, 0.99, 0.08), (0.14, 1.02, 0.12), 0.022, 0.01)
    on(CHROME).rbox((0.64, 0.7, 0.016), (0, 1.6, 0.008), 0.006)
    on(0xc6d8e0).rbox((0.6, 0.66, 0.006), (0, 1.6, 0.018), 0)
    on(WHITE).rbox((0.1, 0.22, 0.1), (-0.42, 1.42, 0.05), 0.015)
    beam(on(CHROME), (-0.42, 1.3, 0.08), (-0.42, 1.28, 0.17), 0.04, 0.01)
    on(BLUE).rbox((0.06, 0.06, 0.004), (-0.42, 1.45, 0.102), 0)
    on(WHITE).rbox((0.2, 0.32, 0.12), (0.47, 1.46, 0.06), 0.015)
    on(0xf4f0e0).rbox((0.15, 0.06, 0.09), (0.47, 1.29, 0.06), 0)
    return t.skins


def monitor():
    """Vitalmonitor am Wandarm, Mitte y = 0, Rückseite z = 0: Kurven, Zahlen, Kabel."""
    t = Teile()
    on = t.on
    on(STEEL).rbox((0.12, 0.2, 0.02), (0, 0, 0.01), 0.004)
    on(STEEL).tube([(0, 0, 0.02), (0.06, 0, 0.12), (0, 0, 0.2)], 0.018, seg=7)
    on(0xe4e8ea).rbox((0.46, 0.34, 0.09), (0, 0, 0.24), 0.02)
    on(BLACK).rbox((0.4, 0.27, 0.006), (0, 0.01, 0.287), 0.004)
    z = 0.292
    for r, c in enumerate((0x3aff7a, 0x4ac8ff, 0xffd23a)):
        y = 0.09 - r * 0.08
        pts, x = [], -0.185
        while x < 0.085:
            u = (x * 16 + r * 0.3) % 1
            pts.append((x, y + ((0.05 if 0.4 < u < 0.5 else -0.018 if 0.5 <= u < 0.6 else 0) if r == 0 else 0.02 * math.sin(x * (50 + r * 25))), z))
            x += 0.009
        on(c).tube(pts, 0.0022, seg=4)
        on(c).rbox((0.03, 0.045, 0.002), (0.12, y, z), 0)
        on(c).rbox((0.03, 0.045, 0.002), (0.16, y, z), 0)
    on(BLACK).tube([(-0.2, -0.17, 0.24), (-0.25, -0.35, 0.26), (-0.18, -0.5, 0.3)], 0.006, seg=4)
    return t.skins


def curtain():
    """Trennvorhang 2,6 m (x), 2,1 m hoch, Fuß 0,25 m über dem Boden: Falten, Netzstreifen oben, Schiene mit Rollen."""
    t = Teile()
    on = t.on
    on(CHROME).tube([(-1.35, 2.38, 0), (1.35, 2.38, 0)], 0.014, seg=7)
    n = 66
    for a, b, c in ((0.25, 1.95, T), (1.95, 2.33, 0xdfe8ea)):
        for s in (-1, 1):
            rows = [[(-1.3 + 2.6 * k / n, y, 0.045 * math.sin(k * 1.15) * (1 if y < 1 else 0.7) + s * 0.002) for k in range(n + 1)] for y in (a, (a + b) / 2, b)]
            on(c).grid(rows, (0, 0, s))
    for k in range(13):
        on(CHROME).tube([(-1.25 + k * 0.208, 2.33, 0), (-1.25 + k * 0.208, 2.38, 0)], 0.006, seg=4)
    return t.skins


def wheelchair():
    """Rollstuhl: Greifreifen mit Speichen, Lenkrollen, Sitz und Rücken aus Stoff, Fußrasten, Schiebegriffe, Bremsen."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        x = s * 0.29
        c = (x, 0.3, -0.12)
        pts = [(x, c[1] + 0.285 * math.sin(k / 24 * TAU), c[2] + 0.285 * math.cos(k / 24 * TAU)) for k in range(25)]
        on(BLACK).tube(pts, 0.017, seg=6, caps=False)
        on(CHROME).tube([(x + s * 0.035, c[1] + (p[1] - c[1]) * 0.88, c[2] + (p[2] - c[2]) * 0.88) for p in pts], 0.008, seg=5, caps=False)
        on(CHROME).tube([(x - 0.03, c[1], c[2]), (x + 0.03, c[1], c[2])], 0.03, seg=8)
        for k in range(12):
            a = k / 12 * TAU
            on(CHROME).tube([(x, c[1], c[2]), (x, c[1] + 0.27 * math.sin(a), c[2] + 0.27 * math.cos(a))], 0.0028, seg=3)
        f = s * 0.23
        on(CHROME).tube([(f, 0.5, -0.24), (f, 0.96, -0.29), (f, 0.99, -0.38)], 0.013, seg=6)
        on(BLACK).tube([(f, 0.985, -0.35), (f, 0.99, -0.45)], 0.019, seg=7)
        on(CHROME).tube([(f, 0.5, -0.24), (f, 0.5, 0.2), (f, 0.42, 0.28), (f * 0.75, 0.12, 0.42)], 0.013, seg=6)
        on(CHROME).tube([(f, 0.5, -0.2), (f, 0.18, -0.2), (f, 0.18, 0.2), (f, 0.5, 0.2)], 0.011, seg=6)
        on(CHROME).tube([(f, 0.5, -0.18), (f, 0.72, -0.18), (f, 0.72, 0.12), (f, 0.5, 0.14)], 0.011, seg=6)
        on(BLACK).rbox((0.055, 0.03, 0.28), (f, 0.735, -0.03), 0.012)
        wheel(on, f, 0.24, 0.07, 0.03)
        on(CHROME).tube([(f, 0.14, 0.24), (f, 0.2, 0.22)], 0.012, seg=6)
        on(DARK).rbox((0.15, 0.015, 0.16), (f * 0.5, 0.1, 0.44), 0.006)
        beam(on(RED), (f + s * 0.02, 0.5, 0.1), (f + s * 0.02, 0.58, 0.16), 0.016, 0.01)
    for a, b in ((-1, 1), (1, -1)):
        beam(on(CHROME), (a * 0.22, 0.2, 0), (b * 0.22, 0.48, 0), 0.02, 0.016)
    on(T).rbox((0.45, 0.05, 0.42), (0, 0.51, 0.0), 0.02)
    on(T).rbox((0.45, 0.42, 0.035), (0, 0.76, -0.27), 0.015, -0.1)
    return t.skins


def vending():
    """Snack- und Getränkeautomat 0,95 x 1,85 x 0,75 m, Vorderseite +z: Sichtfenster mit Spiralen und Ware, Bedienfeld, Ausgabeklappe."""
    t = Teile()
    on = t.on
    rnd = random.Random(6)
    on(T).rbox((0.95, 1.8, 0.66), (0, 0.95, -0.04), 0.025)
    on(BLACK).rbox((0.9, 0.06, 0.6), (0, 0.03, -0.04), 0)
    on(BLACK).rbox((0.66, 1.24, 0.02), (-0.1, 1.14, 0.29), 0.01)
    on(0xe8f0f2).rbox((0.6, 1.18, 0.006), (-0.1, 1.14, 0.302), 0)
    cols = (0xd8342a, 0x2a6fd8, 0xf2c200, 0x2fa84f, 0xf07a1a, 0x7a3ab8)
    for r in range(5):
        y = 0.6 + r * 0.235
        on(STEEL).rbox((0.6, 0.018, 0.05), (-0.1, y, 0.325), 0)
        for k in range(5):
            x, c = -0.34 + k * 0.12, rnd.choice(cols)
            if r < 2:
                bottle(on, x, y + 0.01, 0.335, c, 0.19, 0.03)
            else:
                on(c).rbox((0.09, 0.13, 0.03), (x, y + 0.08, 0.33), 0.01)
                on(WHITE).rbox((0.06, 0.04, 0.004), (x, y + 0.09, 0.346), 0)
            on(WHITE).rbox((0.035, 0.016, 0.004), (x, y, 0.352), 0)
    for x in (-0.44, 0.24):
        on(CHROME).rbox((0.025, 1.26, 0.09), (x, 1.14, 0.33), 0.006)
    for y in (0.52, 1.76):
        on(CHROME).rbox((0.7, 0.025, 0.09), (-0.1, y, 0.33), 0.006)
    on(DARK).rbox((0.19, 0.7, 0.02), (0.355, 1.35, 0.295), 0.008)
    on('schirm').rbox((0.14, 0.12, 0.006), (0.355, 1.58, 0.307), 0)
    for r in range(4):
        for c in range(3):
            on(CHROME).rbox((0.034, 0.028, 0.008), (0.315 + c * 0.04, 1.45 - r * 0.038, 0.307), 0.003)
    on(BLACK).rbox((0.1, 0.02, 0.008), (0.355, 1.25, 0.307), 0)
    on(CHROME).rbox((0.12, 0.09, 0.02), (0.355, 1.12, 0.305), 0.006)
    on(BLACK).rbox((0.6, 0.2, 0.03), (-0.1, 0.3, 0.29), 0.015)
    on(0x3a3e44).rbox((0.54, 0.14, 0.012), (-0.1, 0.3, 0.308), 0.008)
    return t.skins


# --- Bahnhofshalle, Terminal ---------------------------------------------------------------------------------------------------------

def ticket_machine():
    """Fahrkartenautomat 0,9 x 2,1 x 0,6 m: geneigter Bildschirm, Kartenterminal, Münz- und Scheinschlitz, Ausgabefach, Leuchtkopf."""
    t = Teile()
    on = t.on
    on(DARK).rbox((0.88, 0.08, 0.52), (0, 0.04, -0.02), 0.008)
    on(T).rbox((0.9, 1.78, 0.5), (0, 0.96, -0.04), 0.03)
    on(RED).rbox((0.94, 0.24, 0.58), (0, 1.97, -0.01), 0.03)
    t.text(WHITE, front(0.283), 'FAHRKARTEN', 0, 1.925, 0.1)
    on(CHROME).rbox((0.8, 0.98, 0.03), (0, 1.26, 0.215), 0.012)
    on(BLACK).rbox((0.52, 0.42, 0.03), (-0.1, 1.48, 0.225), 0.01)
    on('schirm').rbox((0.47, 0.37, 0.006), (-0.1, 1.48, 0.243), 0)
    for r in range(3):
        for c in range(2):
            on(WHITE if (r + c) % 3 else YELLOW).rbox((0.2, 0.07, 0.003), (-0.21 + c * 0.22, 1.58 - r * 0.1, 0.248), 0)
    on(DARK).rbox((0.15, 0.24, 0.05), (0.29, 1.44, 0.24), 0.012)
    on('schirm').rbox((0.1, 0.06, 0.004), (0.29, 1.51, 0.267), 0)
    for r in range(4):
        for c in range(3):
            on(CHROME).rbox((0.024, 0.02, 0.006), (0.258 + c * 0.032, 1.45 - r * 0.028, 0.266), 0)
    on(BLACK).rbox((0.012, 0.06, 0.006), (0.29, 1.17, 0.233), 0)
    on(BLACK).rbox((0.16, 0.022, 0.006), (0.02, 1.17, 0.233), 0)
    on(0x3aff7a).rbox((0.16, 0.006, 0.006), (0.02, 1.19, 0.234), 0)
    on(BLACK).rbox((0.46, 0.17, 0.03), (0, 0.92, 0.225), 0.015)
    on(0x7f96a2).rbox((0.4, 0.12, 0.008), (0, 0.92, 0.242), 0.008)
    on(T2).rbox((0.78, 0.56, 0.014), (0, 0.44, 0.212), 0.01)
    on(WHITE).rbox((0.3, 0.2, 0.004), (0, 0.5, 0.222), 0)
    for k in range(4):
        on(BLUE if k == 0 else DARK).rbox((0.24, 0.014, 0.003), (0, 0.565 - k * 0.04, 0.225), 0)
    return t.skins


def lockers():
    """Gepäckschließfächer 4,4 x 2,2 x 0,7 m, Vorderseite +z: 3 x 8 Türen mit Griff, Zahlenfeld, Nummernschild und Lampe, Bedienpult in der Mitte."""
    t = Teile()
    on = t.on
    on(DARK).rbox((4.36, 0.1, 0.64), (0, 0.05, -0.01), 0.006)
    on(0x5a6068).rbox((4.4, 2.1, 0.66), (0, 1.14, -0.02), 0.012)
    for r in range(3):
        for k in range(8):
            x, y = -1.9 + k * 0.543, 0.46 + r * 0.68
            c = (T, 0xd8dde2, 0xe0a21f)[(k + r) % 3]
            on(c).rbox((0.51, 0.64, 0.024), (x, y, 0.316), 0.012)
            on(BLACK).rbox((0.07, 0.13, 0.014), (x + 0.18, y + 0.02, 0.33), 0.006)
            on(CHROME).rbox((0.03, 0.08, 0.03), (x + 0.18, y + 0.02, 0.342), 0.006)
            on(WHITE).rbox((0.11, 0.06, 0.004), (x - 0.15, y + 0.23, 0.33), 0)
            on(DARK).rbox((0.05, 0.03, 0.003), (x - 0.15, y + 0.23, 0.333), 0)
            on(0x3aff7a if (k * 5 + r * 3) % 4 else 0xff4a3a).tube([(x + 0.18, y + 0.12, 0.328), (x + 0.18, y + 0.12, 0.336)], 0.012, seg=7)
            for j in range(3):
                on(0x3a3e44).rbox((0.16, 0.01, 0.003), (x - 0.02, y - 0.22 - j * 0.03, 0.3295), 0)
    return t.skins


def bakery():
    """Bäckertheke 4,1 x 1,05 m, Vorderseite +z: Holzfront, beleuchtete Auslage mit Broten, Brezeln, Törtchen (Glas setzt das Spiel), Kaffeemaschine, Kasse."""
    t = Teile()
    on = t.on
    rnd = random.Random(3)
    on(BLACK).rbox((3.9, 0.1, 0.7), (0, 0.05, 0), 0)
    on(0xb98d58).rbox((4.0, 0.72, 0.82), (0, 0.44, 0), 0.012)
    for k in range(10):
        on(0xc9a06a).rbox((0.37, 0.6, 0.016), (-1.8 + k * 0.4, 0.45, 0.415), 0.006)
    on(WHITE).rbox((4.1, 0.04, 0.96), (0, 0.82, 0), 0.01)
    on(0xe8e4da).rbox((4.1, 0.05, 0.4), (0, 1.34, -0.28), 0.01)
    for x in (-2.0, -0.68, 0.68, 2.0):
        on(CHROME).rbox((0.03, 0.5, 0.03), (x, 1.09, 0.42), 0.005)
        on(CHROME).rbox((0.03, 0.5, 0.03), (x, 1.09, -0.44), 0.005)
        beam(on(CHROME), (x, 1.34, 0.42), (x, 1.34, -0.44), 0.02, 0.02)
    on(CHROME).rbox((4.03, 0.025, 0.025), (0, 1.34, 0.42), 0.005)
    on('licht').rbox((3.9, 0.02, 0.03), (0, 1.31, 0.36), 0)
    on(0xe4d8c0).rbox((3.96, 0.012, 0.5), (0, 1.09, -0.12), 0)
    B = (0xb5702c, 0xc98a3c, 0xd9a35a, 0x8a5220)
    x = -1.9
    while x < 1.85:
        for y, z in ((0.85, 0.16), (1.1, -0.12)):
            c = rnd.choice(B)
            k = rnd.randint(0, 3)
            if k == 0:  # Laib
                on(c).ellipsoid((x + 0.1, y + 0.05, z), (0.1, 0.06, 0.16), 10, 6)
                for j in range(3):
                    beam(on(0xf0dcb0), (x + 0.05, y + 0.108, z - 0.07 + j * 0.07), (x + 0.15, y + 0.108, z - 0.05 + j * 0.07), 0.012, 0.006)
            elif k == 1:  # Brezeln
                for j in range(2):
                    zz = z - 0.09 + j * 0.18
                    pts = []
                    for i in range(17):
                        a = i / 16 * TAU
                        pts.append((x + 0.1 + 0.075 * math.sin(a) * (1 - 0.35 * math.cos(2 * a)), y + 0.02 + 0.008 * (i % 2), zz + 0.055 * math.cos(a) + 0.02 * math.cos(2 * a)))
                    on(0x8a4a1c).tube(pts, 0.014, seg=5, caps=False)
            elif k == 2:  # Brötchen
                for j in range(6):
                    on(c).ellipsoid((x + 0.05 + (j % 2) * 0.1, y + 0.032, z - 0.12 + (j // 2) * 0.12), (0.045, 0.035, 0.05), 8, 5)
            else:  # Törtchen
                on(CHROME).rbox((0.2, 0.01, 0.32), (x + 0.1, y + 0.005, z), 0.004)
                for j in range(6):
                    px, pz = x + 0.05 + (j % 2) * 0.1, z - 0.11 + (j // 2) * 0.11
                    lathe(on(0xc98a3c), [(0.028, 0), (0.04, 0.03)], px, pz, 9, y + 0.01)
                    lathe(on((0xf4e8d8, 0xe86a7a, 0x5a3220)[j % 3]), [(0.04, 0.03), (0.034, 0.05), (0.015, 0.065), (0.0, 0.068)], px, pz, 9, y + 0.01)
                    on(RED).ellipsoid((px, y + 0.082, pz), (0.011, 0.011, 0.011), 6, 4)
        x += 0.235
    on(0x3a3e44).rbox((0.5, 0.36, 0.34), (1.6, 1.55, -0.28), 0.02)  # Kaffeemaschine auf dem Bord
    on(CHROME).rbox((0.46, 0.05, 0.3), (1.6, 1.755, -0.28), 0.01)
    on(CHROME).rbox((0.4, 0.02, 0.1), (1.6, 1.4, -0.06), 0.004)
    for d in (-0.11, 0.11):
        on(CHROME).tube([(1.6 + d, 1.56, -0.11), (1.6 + d, 1.56, -0.04), (1.6 + d, 1.51, -0.04)], 0.02, seg=7)
        on(BLACK).tube([(1.6 + d, 1.54, -0.04), (1.6 + d, 1.53, 0.08)], 0.013, seg=6)
    on(DARK).rbox((0.36, 0.1, 0.3), (0.9, 1.42, -0.28), 0.012)  # Kasse
    on(BLACK).rbox((0.32, 0.24, 0.03), (0.9, 1.6, -0.3), 0.01)
    on('schirm').rbox((0.28, 0.2, 0.004), (0.9, 1.6, -0.318), 0)
    for k in range(3):  # Brotkörbe oben
        x = -1.6 + k * 0.62
        rows = [[(x + r * 1.3 * math.cos(i / 14 * TAU), y, -0.28 + r * 0.8 * math.sin(i / 14 * TAU)) for i in range(15)] for y, r in ((1.365, 0.13), (1.42, 0.17), (1.47, 0.18))]
        on(0x9a7038).grid(rows, lambda p, x=x: (p[0] - x, 0, p[2] + 0.28))
        for j in range(5):
            a = j / 5 * TAU
            on(B[j % 4]).ellipsoid((x + 0.1 * math.cos(a), 1.48, -0.28 + 0.06 * math.sin(a)), (0.08, 0.05, 0.05), 8, 5)
    return t.skins


def checkin():
    """Check-in-Schalter 2,5 x 1,1 m, Vorderseite +z: Tresen mit zwei Plätzen, Bildschirme, Kofferanhänger, davor Waage und Band mit Lamellen und Koffer."""
    t = Teile()
    on = t.on
    on(0xe8ecef).rbox((2.4, 0.98, 0.72), (0, 0.51, 0), 0.02)
    on(DARK).rbox((2.36, 0.08, 0.68), (0, 0.04, 0), 0)
    on(T).rbox((2.5, 0.06, 0.86), (0, 1.03, 0), 0.015)
    on(T).rbox((2.42, 0.12, 0.012), (0, 0.8, 0.363), 0)
    for s in (-1, 1):
        x = s * 0.6
        on(BLACK).rbox((0.46, 0.32, 0.03), (x, 1.36, -0.2), 0.01)
        on('schirm').rbox((0.42, 0.28, 0.005), (x, 1.36, -0.217), 0)
        on(T2).rbox((0.4, 0.26, 0.004), (x, 1.36, -0.183), 0)
        on(BLACK).tube([(x, 1.06, -0.22), (x, 1.24, -0.22)], 0.02, seg=7)
        on(BLACK).rbox((0.2, 0.014, 0.15), (x, 1.067, -0.2), 0.004)
        on(DARK).rbox((0.36, 0.018, 0.13), (x, 1.07, -0.32), 0.004)
        on(0x3a3e44).rbox((0.16, 0.13, 0.18), (x + 0.38, 1.125, -0.12), 0.012)
        on(WHITE).face([(x + 0.33, 1.12, -0.028), (x + 0.43, 1.12, -0.028), (x + 0.43, 1.02, 0.05), (x + 0.33, 1.02, 0.05)], (0, 0.5, 1))
    on(0x4a5058).rbox((1.7, 0.3, 0.74), (0, 0.16, 0.76), 0.015)
    on(BLACK).rbox((1.6, 0.02, 0.56), (0, 0.315, 0.76), 0)
    for k in range(16):
        on(0x2e3135).rbox((0.012, 0.006, 0.56), (-0.75 + k * 0.1, 0.327, 0.76), 0)
    for z in (0.44, 1.08):
        on(CHROME).rbox((1.7, 0.06, 0.05), (0, 0.33, z), 0.01)
    on(0x8a2a3a).rbox((0.62, 0.42, 0.26), (-0.3, 0.54, 0.76), 0.05)  # Koffer
    for k in range(5):
        on(0x74202e).rbox((0.02, 0.36, 0.27), (-0.5 + k * 0.1, 0.54, 0.76), 0.006)
    on(BLACK).tube([(-0.38, 0.75, 0.76), (-0.38, 0.79, 0.76), (-0.22, 0.79, 0.76), (-0.22, 0.75, 0.76)], 0.013, seg=5)
    on(WHITE).rbox((0.05, 0.12, 0.004), (-0.18, 0.7, 0.895), 0)
    on('schirm').rbox((0.16, 0.06, 0.006), (0.9, 0.62, 0.366), 0)
    return t.skins


def xray():
    """Röntgenband 3,2 (z) x 1,0 m: Rollenbahn, Tunnel mit Bleilamellen, Bildschirm auf Arm, Wannen, Koffer; Durchlauf längs z."""
    t = Teile()
    on = t.on
    for z in (-1.45, -0.6, 0.6, 1.45):
        for x in (-0.4, 0.4):
            on(0x5a6068).rbox((0.06, 0.8, 0.06), (x, 0.4, z), 0.006)
    for x in (-0.46, 0.46):
        on(0x8a9096).rbox((0.06, 0.12, 3.1), (x, 0.84, 0), 0.012)
    on(BLACK).rbox((0.86, 0.03, 1.5), (0, 0.87, -0.1), 0)
    for k in range(15):
        z = 0.72 + k * 0.056
        on(CHROME).tube([(-0.43, 0.87, z), (0.43, 0.87, z)], 0.02, seg=7)
    for k in range(10):
        z = -1.5 + k * 0.066
        on(CHROME).tube([(-0.43, 0.87, z), (0.43, 0.87, z)], 0.022, seg=7)
    on(0xd4d8dc).rbox((1.02, 0.18, 1.1), (0, 1.62, -0.1), 0.04)
    for x in (-0.47, 0.47):
        on(0xd4d8dc).rbox((0.09, 0.8, 1.1), (x, 1.2, -0.1), 0.02)
        on(T).rbox((0.006, 0.14, 1.0), (x * 1.1, 1.4, -0.1), 0)
    on(0xd4d8dc).rbox((1.0, 0.7, 0.8), (0, 0.48, -0.1), 0.02)
    for z in (-0.64, 0.44):
        for k in range(9):
            on(0x33373c).rbox((0.088, 0.62, 0.008), (-0.38 + k * 0.095, 1.21, z + 0.008 * (k % 2)), 0)
    on(YELLOW).rbox((0.2, 0.18, 0.006), (0.25, 1.62, 0.452), 0)
    on(BLACK).tube([(0.25, 1.61, 0.456), (0.25, 1.61, 0.458)], 0.03, seg=6)
    on(ORANGE).tube([(-0.36, 1.71, 0.3), (-0.36, 1.8, 0.3)], 0.045, seg=10)
    on(DARK).tube([(-0.5, 1.7, -0.5), (-0.56, 1.95, -0.5)], 0.02, seg=6)
    on(BLACK).rbox((0.04, 0.34, 0.54), (-0.58, 2.02, -0.5), 0.012)
    on('schirm').rbox((0.006, 0.29, 0.49), (-0.603, 2.02, -0.5), 0)
    for k in range(4):  # Wannen
        y = 0.9 + k * 0.035
        on(0x7a8a98).rbox((0.56, 0.02, 0.4), (0, y, 1.3), 0.008)
        for a, b, c, d in ((0, 0.2, 0.6, 0.02), (0, -0.2, 0.6, 0.02), (0.29, 0, 0.02, 0.42), (-0.29, 0, 0.02, 0.42)):
            on(0x8a9aa8).rbox((c, 0.09, d), (a, y + 0.045, 1.3 + b), 0.006)
    on(0x2a4a7a).rbox((0.4, 0.22, 0.3), (0.05, 1.0, 0.78), 0.05)
    on(BLACK).tube([(-0.05, 1.1, 0.78), (-0.03, 1.16, 0.78), (0.13, 1.16, 0.78), (0.15, 1.1, 0.78)], 0.012, seg=5)
    return t.skins


def info_pillar():
    """Infosäule 0,6 x 2,0 m mit hochkantem Bildschirm auf beiden Seiten und Leuchtkopf „i“."""
    t = Teile()
    on = t.on
    on(DARK).rbox((0.7, 0.05, 0.5), (0, 0.025, 0), 0.01)
    on(T).rbox((0.6, 1.75, 0.2), (0, 0.92, 0), 0.03)
    on(YELLOW).rbox((0.6, 0.28, 0.21), (0, 1.86, 0), 0.03)
    for s in (-1, 1):
        t.text(BLACK, lambda u, v, o=0.0, s=s: (u * s, v, s * (0.108 + o)), 'i', 0, 1.77, 0.2)
        on(BLACK).rbox((0.52, 0.9, 0.012), (0, 1.2, s * 0.102), 0.008)
        on('schirm').rbox((0.47, 0.85, 0.005), (0, 1.2, s * 0.11), 0)
        for k in range(5):
            on(WHITE if k else YELLOW).rbox((0.4, 0.07 if k else 0.09, 0.003), (0, 1.55 - k * 0.13, s * 0.114), 0)
            on(BLUE).rbox((0.3 - k * 0.03, 0.018, 0.003), (-0.03, 1.55 - k * 0.13, s * 0.1165), 0)
    return t.skins


def duty_free():
    """Duty-Free-Regal 2,2 x 2,1 x 0,55 m, Rückseite -z, beleuchtete Böden mit Spirituosen, Parfüm und Pralinen."""
    t = Teile()
    on = t.on
    rnd = random.Random(17)
    on(BLACK).rbox((2.2, 2.1, 0.03), (0, 1.05, -0.25), 0)
    for x in (-1.09, 1.09):
        on(0x2a2422).rbox((0.04, 2.1, 0.52), (x, 1.05, 0), 0.006)
    on(0x2a2422).rbox((2.2, 0.2, 0.54), (0, 0.1, 0), 0.008)
    on(0x2a2422).rbox((2.2, 0.08, 0.54), (0, 2.12, 0), 0.008)
    on(GOLD).rbox((2.2, 0.012, 0.546), (0, 2.075, 0), 0)
    for r in range(4):
        y = 0.22 + r * 0.47
        on(0xd8c8a8).rbox((2.12, 0.025, 0.46), (0, y, 0), 0.004)
        on(GOLD).rbox((2.12, 0.03, 0.008), (0, y, 0.232), 0)
        on('licht').rbox((2.1, 0.012, 0.02), (0, y + 0.44, -0.2), 0)
        x = -1.02
        while x < 0.98:
            c = rnd.choice((0x7a2a1a, 0x2a6a4a, 0xc9a227, 0x1a3a6a, 0xe8d8c0, 0xd8a0b0, 0x5a2a6a))
            if r < 2:
                for z in (0.02, 0.14):
                    lathe(on(c), [(0.045, 0), (0.045, 0.19), (0.018, 0.25), (0.018, 0.31)], x + 0.05, z, 8, y + 0.013)
                    lathe(on(GOLD if c != 0xc9a227 else BLACK), [(0.022, 0.29), (0.022, 0.34), (0.0, 0.34)], x + 0.05, z, 7, y + 0.013)
                    on(WHITE).tube([(x + 0.05, y + 0.07, z), (x + 0.05, y + 0.15, z)], 0.0465, seg=8, caps=False)
                x += 0.115
            elif r == 2:
                on(c).rbox((0.09, 0.15, 0.09), (x + 0.05, y + 0.09, -0.02), 0.004)
                on(0xe4eef2).rbox((0.06, 0.08, 0.035), (x + 0.05, y + 0.053, 0.13), 0.008)
                on(GOLD).tube([(x + 0.05, y + 0.09, 0.13), (x + 0.05, y + 0.125, 0.13)], 0.014, seg=7)
                x += 0.125
            else:
                on(c).rbox((0.22, 0.07, 0.3), (x + 0.12, y + 0.05, 0.03), 0.004)
                on(c).rbox((0.2, 0.07, 0.28), (x + 0.12, y + 0.12, 0.02), 0.004)
                on(GOLD).rbox((0.02, 0.15, 0.305), (x + 0.12, y + 0.085, 0.03), 0)
                x += 0.255
    return t.skins


MODELS = {
    'Zellengitter': bars, 'Zellenpritsche': cot, 'Zellensanitaer': toilet, 'Schluesselschrank': key_cabinet, 'Metalldetektor': detector, 'Erfassungstisch': booking, 'Nummernautomat': ticket_pole,
    'Fahne-DE': lambda: flag((0x151515, 0xc8281c, 0xe8b820)), 'Fahne-Stadt': lambda: flag((T, WHITE, T)), 'Holzbank': bench, 'Wandloescher': extinguisher,
    'Einsatzspind': turnout, 'Atemschutzwand': scba, 'Schlauchhaspel': reel, 'Geraetewand': tool_board, 'Schlauchregal': hose_rack, 'Rutschstange': pole, 'Kuehlschrank': fridge,
    'Notfallrucksack': backpack, 'Sauerstoffgestell': oxygen, 'Materialregal': supply_shelf, 'Medikamentenschrank': medicine, 'Defibrillator': defib, 'Verbandkasten': first_aid, 'Behandlungsliege': couch,
    'Infusionsstaender': drip, 'Waschplatz': washbasin, 'Vitalmonitor': monitor, 'Trennvorhang': curtain, 'Rollstuhl': wheelchair, 'Snackautomat': vending,
    'Kartenautomat': ticket_machine, 'Schliessfaecher': lockers, 'Baeckertheke': bakery, 'Checkin': checkin, 'Roentgenband': xray, 'Infosaeule': info_pillar, 'DutyFree': duty_free,
}


def main():
    sc = scene()
    models = {}
    for name, build in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 4000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('DUTY_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'duty.bin'))
    print('DUTY', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
