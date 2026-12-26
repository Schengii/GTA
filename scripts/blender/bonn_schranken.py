"""Modelliert die Bahnübergänge in Bonn und schreibt src/bonn/schranken.bin: Mast mit Andreaskreuz und Lichtzeichen, Schrankenantrieb, Schrankenbäume, Schalthaus.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_schranken.py
Vorbild sind freie Fotos der Übergänge an der Rheinstrecke (Wikimedia Commons). Lokal: Blick des Wartenden nach -z, die Straße liegt in -x.
Leuchten setzt das Spiel (src/bonn/uebergang.ts): Rot x 0, y 3,02, Gelb y 2,74, je z 0,1. Drehpunkt der Bäume ist ihr Ursprung.
"""
import math
import os
import sys

import bpy  # noqa: F401

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from baustelle import beam  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import bolts, lathe  # noqa: E402
from ufer import hood  # noqa: E402

ZINC, STEEL, DARK, BLACK, WHITE, RED = 0xa3a9ad, 0x8f969c, 0x34383d, 0x15171a, 0xf1efe8, 0xc4201c
GREEN, GREEN2, BETON = 0x55705a, 0x47604c, 0xa39f96
LAENGEN = (3.0, 4.5, 6.0, 7.5, 9.0)  # wie BAUM in uebergang.ts


def kreuz(t, y, z):
    """Andreaskreuz, steil stehend, rote Enden, Blitzpfeil in der Mitte (Oberleitung)."""
    for a, zo in ((1.02, 0.0), (-1.02, 0.016)):
        c, s = math.cos(a), math.sin(a)
        P = lambda d, e, o: (d * c - e * s, y + d * s + e * c, z + zo + o)
        h, w = 0.6, 0.075
        t.on(RED).face([P(-h, -w, 0), P(h, -w, 0), P(h, w, 0), P(-h, w, 0)], (0, 0, 1))
        t.on(WHITE).face([P(-0.36, -w, 0.003), P(0.36, -w, 0.003), P(0.36, w, 0.003), P(-0.36, w, 0.003)], (0, 0, 1))
        t.on(ZINC).face([P(-h, -w, -0.012), P(h, -w, -0.012), P(h, w, -0.012), P(-h, w, -0.012)], (0, 0, -1))
        for e in (-w, w):
            t.on(ZINC).face([P(-h, e, -0.012), P(h, e, -0.012), P(h, e, 0), P(-h, e, 0)], (-s * e, c * e, 0))
    q = z + 0.024
    zack = [(0.035, 0.2), (-0.045, -0.02), (0.012, 0.0), (-0.03, -0.2), (0.05, 0.03), (-0.006, 0.012)]
    t.on(RED).face([(zack[0][0], y + zack[0][1], q), (zack[1][0], y + zack[1][1], q), (zack[2][0], y + zack[2][1], q), (zack[5][0], y + zack[5][1], q)], (0, 0, 1))
    t.on(RED).face([(zack[2][0], y + zack[2][1], q), (zack[3][0], y + zack[3][1], q), (zack[4][0], y + zack[4][1], q), (zack[5][0], y + zack[5][1], q)], (0, 0, 1))
    t.on(RED).face([(-0.075, y - 0.13, q), (-0.035, y - 0.29, q), (0.035, y - 0.15, q)], (0, 0, 1))


def mast(glocke=True):
    """Mast am Straßenrand: Andreaskreuz, darüber Lichtzeichen mit weißem Rand, oben das Läutewerk."""
    t = Teile()
    on = t.on
    on(BETON).rbox((0.4, 0.14, 0.4), (0, 0.03, 0), 0.02)
    on(ZINC).rbox((0.24, 0.025, 0.24), (0, 0.11, 0), 0.004)
    bolts(on, 0.11, 4, 0.12, 0.018, 0, 0, 0.78)
    on(ZINC).tube([(0, 0.1, 0), (0, 3.34, 0)], 0.05, seg=10)
    kreuz(t, 1.98, 0.075)
    for y in (1.8, 2.16):
        on(STEEL).rbox((0.12, 0.04, 0.07), (0, y, 0.03), 0.008)
    # Lichtzeichen: weiß gerandete Blende, schwarzes Gehäuse, zwei Optiken mit langen Schuten
    t.panel(WHITE, lambda u, y, o: (u, y, 0.055 + o), 0, 2.88, 0.48, 0.74, 0.07, 0)
    t.panel(WHITE, lambda u, y, o: (u, y, 0.03 - o), 0, 2.88, 0.48, 0.74, 0.07, 0)
    t.panel(BLACK, lambda u, y, o: (u, y, 0.06 + o), 0, 2.88, 0.42, 0.68, 0.06, 0)
    on(DARK).rbox((0.34, 0.6, 0.16), (0, 2.88, -0.05), 0.03)
    for y in (3.02, 2.74):
        on(0x2a2e33).grid([[(r * math.cos(k / 14 * TAU), y + r * math.sin(k / 14 * TAU), z) for k in range(15)] for r, z in ((0.125, 0.064), (0.12, 0.08), (0.1, 0.08))], lambda p: (0, 0, 1))
        hood(on, 0, y, 0.066, 0.34, 0.122, seg=9)
    if glocke:
        lathe(on(0x6b7177), [(0.05, 3.34), (0.14, 3.36), (0.135, 3.41), (0.1, 3.48), (0.03, 3.52), (0.0, 3.52)], 0, 0, 12)
    on(BLACK).tube([(-0.02, 2.6, -0.08), (-0.055, 2.3, -0.05), (-0.055, 0.2, -0.04)], 0.014, seg=5)
    return t.skins


def kabel(t, on):
    on(BLACK).tube([(0.22, 0.12, 0.1), (0.42, 0.05, 0.16), (0.7, 0.02, 0.2)], 0.022, seg=5)


def antrieb():
    """Schrankenantrieb: grüner Schrank auf Betonsockel, Welle nach -x zur Straße; Drehpunkt y 1,02 bei z 0."""
    t = Teile()
    on = t.on
    on(BETON).rbox((0.66, 0.2, 0.86), (0.34, 0.04, 0), 0.025)
    on(GREEN).rbox((0.44, 1.02, 0.66), (0.36, 0.64, 0), 0.03)
    on(GREEN2).rbox((0.5, 0.05, 0.74), (0.36, 1.17, 0), 0.02)
    for z in (-1, 1):
        on(GREEN2).rbox((0.36, 0.86, 0.012), (0.36, 0.64, z * 0.334), 0.004)
        for k in range(6):
            on(DARK).rbox((0.22, 0.012, 0.008), (0.36, 0.32 + k * 0.034, z * 0.342), 0)
        on(DARK).rbox((0.03, 0.12, 0.03), (0.48, 0.68, z * 0.346), 0.008)
    on(GREEN2).rbox((0.012, 0.86, 0.54), (0.585, 0.64, 0), 0.004)
    on(0xe0b020).face([(0.592, 0.8, 0.07), (0.592, 0.8, -0.07), (0.592, 0.93, 0)], (1, 0, 0))
    on(STEEL).tube([(0.16, 1.02, 0), (-0.02, 1.02, 0)], 0.075, seg=12)
    on(DARK).tube([(0.15, 1.02, 0), (0.12, 1.02, 0)], 0.13, seg=14)
    kabel(t, on)
    return t.skins


def baum(l):
    """Schrankenbaum entlang -x ab Drehpunkt: rot-weißes Rohr mit Rückstrahlern, Gegengewicht."""
    def bau():
        t = Teile()
        on = t.on
        n = max(4, round(l / 0.75))
        s, R = l / n, lambda x: 0.066 - 0.024 * x / l
        for k in range(n):
            a, b = 0.12 + k * s, 0.12 + (k + 1) * s
            on(WHITE if k % 2 else RED).tube([(-a, 0, 0), (-b, 0, 0)], lambda u, a=a, b=b: R(a + (b - a) * u), seg=8, caps=k == n - 1)
            if k % 2 == 0:
                for e in (-1, 1):
                    on(0xf07028).rbox((0.12, 0.05, 0.008), (-(a + b) / 2, 0, e * (R(a) + 0.002)), 0)
        on(STEEL).rbox((0.5, 0.2, 0.1), (-0.02, 0, 0), 0.02)
        for e in (-1, 1):
            beam(on(STEEL), (0.05, 0, e * 0.42), (0.95, 0, e * 0.42), 0.03, 0.1)
            beam(on(STEEL), (0.05, 0, e * 0.42), (0.0, 0, 0), 0.03, 0.1)
            on(DARK).rbox((0.34, 0.44, 0.12), (0.92, 0, e * 0.42), 0.02)
        on(STEEL).tube([(0.95, 0, -0.42), (0.95, 0, 0.42)], 0.03, seg=6)
        return t.skins
    return bau


def netz(l):
    """Behanggitter unter dem Baum; das Spiel schert es beim Öffnen, damit die Stäbe senkrecht hängen."""
    def bau():
        t = Teile()
        on = t.on
        xs = [0.75 + k * 0.15 for k in range(int((l - 0.9) / 0.15) + 1)]
        for x in xs:  # Behang gegen Unterlaufen
            on(0xd7dadb).tube([(-x, -0.05, 0), (-x, -0.74, 0)], 0.009, seg=3)
        for y in (-0.4, -0.74):
            on(0xd7dadb).tube([(-xs[0], y, 0), (-xs[-1], y, 0)], 0.01, seg=4)
        on(RED).tube([(-xs[-1], -0.05, 0), (-xs[-1], -0.76, 0)], 0.014, seg=4)
        return t.skins
    return bau


def schalthaus():
    """Schalthaus am Übergang: Betonkabine mit Stahltür, Lüftung und flachem Dach. Vorderseite +z."""
    t = Teile()
    on = t.on
    w, h, d = 2.5, 2.45, 2.2
    on(0x7e7b74).rbox((w + 0.16, 0.24, d + 0.16), (0, 0.02, 0), 0.02)
    on(0xb9b4a8).rbox((w, h, d), (0, 0.14 + h / 2, 0), 0.025)
    on(0x8b8880).rbox((w + 0.34, 0.14, d + 0.34), (0, 0.14 + h + 0.06, 0), 0.02)
    on(0x5c5f61).rbox((w + 0.22, 0.03, d + 0.22), (0, 0.14 + h + 0.145, 0), 0.008)
    for x in (-w / 2, -0.3, w / 2 - 0.01):
        on(0x9c978c).rbox((0.03, h - 0.04, 0.012), (x if x != -0.3 else 0.35, 0.14 + h / 2, d / 2 + 0.002), 0)
    on(GREEN2).rbox((1.0, 2.04, 0.05), (-0.55, 1.18, d / 2 + 0.01), 0.012)
    on(GREEN).rbox((0.88, 1.92, 0.03), (-0.55, 1.18, d / 2 + 0.03), 0.01)
    on(DARK).rbox((0.03, 0.14, 0.05), (-0.18, 1.18, d / 2 + 0.06), 0.008)
    on(0xe0b020).face([(-0.64, 1.62, d / 2 + 0.048), (-0.46, 1.62, d / 2 + 0.048), (-0.55, 1.78, d / 2 + 0.048)], (0, 0, 1))
    for y0, n in ((0.42, 6), (1.95, 5)):
        for k in range(n):
            on(DARK).rbox((0.5, 0.02, 0.012), (0.8, y0 + k * 0.05, d / 2 + 0.004), 0)
    for e in (-1, 1):
        for k in range(6):
            on(DARK).rbox((0.012, 0.02, 0.5), (e * (w / 2 + 0.004), 1.95 + k * 0.05, 0), 0)
    on(STEEL).tube([(0.8, 0.14 + h + 0.1, -0.6), (0.8, 0.14 + h + 0.62, -0.6)], 0.05, seg=8)
    lathe(on(STEEL), [(0.13, h + 0.7), (0.0, h + 0.82)], 0.8, -0.6, 10)
    return t.skins


KINDS = {'BU-mast': mast, 'BU-antrieb': antrieb, 'BU-haus': schalthaus, **{f'BU-baum-{l:g}'.replace('.', '_'): baum(l) for l in LAENGEN}, **{f'BU-netz-{l:g}'.replace('.', '_'): netz(l) for l in LAENGEN}}


def main():
    sc = scene()
    models = {}
    for name, build in KINDS.items():
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 3000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in build().items()})
    size = export(models, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'bonn', 'schranken.bin')))
    print('BONN', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})


if __name__ == '__main__':
    main()
