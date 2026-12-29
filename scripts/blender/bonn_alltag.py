"""Bonner Alltag → `src/bonn/alltag.bin`: Biertischgarnitur, Sonnenschirm und Ausschank der Biergärten, Picknickdecken für die Hofgartenwiese, Verkaufswagen
für den Wochenmarkt. Aufgestellt von `src/bonn/alltag.ts` je nach Uhrzeit und Wetter.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_alltag.py
Maß: Mitte im Ursprung, y = 0 Boden. Garnitur: Tisch entlang x, Bänke bei z = ±0,62 (Sitzhöhe 0,47). Wagen und Ausschank: Theke nach +z.
"""
import math
import os
import random
import sys

import bpy  # noqa: F401

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import lathe  # noqa: E402

HOLZ, HOLZ2, STAHL, WEISS, CREME, DUNKEL = 0xc58a4a, 0xb27a3f, 0x4b5a4c, 0xf1efe8, 0xe9dfc3, 0x2a2d30
BIER, SCHAUM, GLAS, ALU = 0xd9982a, 0xf6efd9, 0xbfd0d2, 0xb4b8bb


def krug(on, x, y, z, leer=False):
    """Halber Liter: Glas mit Henkel, Bier und Schaum."""
    lathe(on(GLAS if leer else BIER), [(0.0, y + 0.005), (0.036, y + 0.005), (0.04, y + 0.12)] + ([(0.0, y + 0.02)] if leer else []), x, z, 8)
    if not leer:
        lathe(on(SCHAUM), [(0.041, y + 0.12), (0.041, y + 0.145), (0.0, y + 0.155)], x, z, 8)
    on(GLAS).tube([(x + 0.038, y + 0.11, z), (x + 0.07, y + 0.1, z), (x + 0.07, y + 0.05, z), (x + 0.038, y + 0.035, z)], 0.006, seg=4, caps=False)


def garnitur(gedeckt):
    def bau():
        t = Teile()
        on = t.on
        for j in range(3):  # Tischplatte aus drei Brettern
            on(HOLZ if j % 2 else HOLZ2).rbox((2.2, 0.03, 0.218), (0, 0.755, -0.224 + j * 0.224), 0.006)
        for s in (-0.78, 0.78):
            for z in (-0.24, 0.24):
                on(STAHL).tube([(s, 0.0, z * 1.15), (s, 0.735, z)], 0.014, seg=5)
            on(STAHL).tube([(s, 0.3, -0.26), (s, 0.3, 0.26)], 0.011, seg=5)
            on(STAHL).tube([(s, 0.32, 0.0), (s * 0.45, 0.73, 0.0)], 0.01, seg=4)
        for e in (-1, 1):
            on(HOLZ).rbox((2.2, 0.03, 0.25), (0, 0.455, e * 0.62), 0.006)
            for s in (-0.78, 0.78):
                for z in (-0.09, 0.09):
                    on(STAHL).tube([(s, 0.0, e * 0.62 + z * 1.2), (s, 0.44, e * 0.62 + z)], 0.012, seg=5)
                on(STAHL).tube([(s, 0.2, e * 0.62 - 0.1), (s, 0.2, e * 0.62 + 0.1)], 0.01, seg=4)
        if gedeckt:
            r = random.Random(7)
            for x, z in ((-0.72, -0.16), (-0.2, -0.19), (0.45, -0.14), (-0.5, 0.17), (0.12, 0.2), (0.7, 0.15)):
                krug(on, x + r.uniform(-0.05, 0.05), 0.77, z, r.random() < 0.3)
            for x, z in ((-0.35, 0.02), (0.62, -0.02)):  # Teller mit Brezel
                lathe(on(WEISS), [(0.0, 0.774), (0.075, 0.774), (0.115, 0.79)], x, z, 12)
                on(0x8a5224).tube([(x + 0.06 * math.cos(a) * (1 + 0.25 * math.cos(3 * a)), 0.797, z + 0.05 * math.sin(a)) for a in [TAU * k / 14 for k in range(15)]], 0.012, seg=4, caps=False)
            on(0xb8322c).rbox((0.09, 0.05, 0.09), (0.0, 0.795, 0.0), 0.006)  # Bierdeckel und Karte
            on(WEISS).face([(-0.02, 0.77, 0.07), (0.09, 0.77, 0.07), (0.09, 0.92, 0.03), (-0.02, 0.92, 0.03)], (0, 0.2, 1))
            on(WEISS).face([(-0.02, 0.77, -0.01), (0.09, 0.77, -0.01), (0.09, 0.92, 0.03), (-0.02, 0.92, 0.03)], (0, 0.2, -1))
        return t.skins
    return bau


def schirm(stoff, saum):
    """Marktschirm, vier Bahnen auf 3,4 × 3,4 m, Volant und Streben, Fuß aus Gehwegplatten."""
    def bau():
        t = Teile()
        on = t.on
        R, h, top = 1.7, 2.25, 2.95
        on(HOLZ2).tube([(0, 0.0, 0), (0, top + 0.1, 0)], 0.032, seg=8)
        on(0x8d8a82).rbox((0.62, 0.08, 0.62), (0, 0.04, 0), 0.01)
        E = [(-R, -R), (R, -R), (R, R), (-R, R)]
        for k in range(4):
            (a, b), (c, d) = E[k], E[(k + 1) % 4]
            n = ((a + c) / 2 / R, (b + d) / 2 / R)
            for u0, y0, u1, y1 in ((1.0, h, 0.5, h + 0.4), (0.5, h + 0.4, 0.03, top)):
                q = [(a * u0, y0, b * u0), (c * u0, y0, d * u0), (c * u1, y1, d * u1), (a * u1, y1, b * u1)]
                on(stoff).face(q, (n[0] * 0.4, 1, n[1] * 0.4))
                on(stoff).face([(x, y - 0.012, z) for x, y, z in q], (-n[0] * 0.4, -1, -n[1] * 0.4))
            for f in (1, -1):
                on(saum).face([(a, h, b), (c, h, d), (c, h - 0.2, d), (a, h - 0.2, b)], (n[0] * f, 0, n[1] * f))
            on(HOLZ2).tube([(a * 0.03, h - 0.15, b * 0.03), (a * 0.62, h + 0.27, b * 0.62)], 0.014, seg=4, caps=False)
        return t.skins
    return bau


def ausschank():
    """Holzhütte mit Klappe: Zapfanlage, Gläser, Tafel; Theke nach +z."""
    t = Teile()
    on = t.on
    W, D, H = 3.4, 2.2, 2.3
    on(0x6b4a2c).rbox((W, 0.12, D), (0, 0.06, 0), 0.01)
    for x, z in ((-W / 2, -D / 2), (W / 2, -D / 2), (W / 2, D / 2), (-W / 2, D / 2)):
        on(0x5a3c22).rbox((0.12, H, 0.12), (x * 0.97, H / 2, z * 0.955), 0.01)
    for k in range(11):  # Bretterwände, vorn nur bis zur Theke
        y = 0.18 + k * 0.2
        ton = 0x7a5532 if k % 2 else 0x82603b
        on(ton).rbox((W - 0.1, 0.19, 0.04), (0, y, -D / 2 + 0.05), 0.004)
        for e in (-1, 1):
            on(ton).rbox((0.04, 0.19, D - 0.1), (e * (W / 2 - 0.05), y, 0), 0.004)
        if k < 5:
            on(ton).rbox((W - 0.1, 0.19, 0.04), (0, y, D / 2 - 0.05), 0.004)
    on(HOLZ).rbox((W + 0.1, 0.05, 0.5), (0, 1.12, D / 2), 0.01)
    for s in (-1, 1):  # Satteldach
        P = [(-W / 2 - 0.25, H, s * (D / 2 + 0.35)), (W / 2 + 0.25, H, s * (D / 2 + 0.35)), (W / 2 + 0.25, H + 0.75, 0), (-W / 2 - 0.25, H + 0.75, 0)]
        on(0x7d3527).face(P, (0, 1, s * 0.5))
        on(0x4b3420).face([(x, y - 0.05, z) for x, y, z in P], (0, -1, -s * 0.5))
        on(0x5a3c22).face([P[0], P[1], (P[1][0], H - 0.12, P[1][2]), (P[0][0], H - 0.12, P[0][2])], (0, 0, s))
    for e in (-1, 1):
        on(0x82603b).face([(e * (W / 2 - 0.03), H - 0.02, -D / 2), (e * (W / 2 - 0.03), H - 0.02, D / 2), (e * (W / 2 - 0.03), H + 0.6, 0)], (e, 0, 0))
    on(ALU).rbox((0.5, 0.04, 0.3), (-0.7, 1.16, D / 2 - 0.02), 0.01)  # Zapfsäule
    on(ALU).tube([(-0.7, 1.15, 0.95), (-0.7, 1.55, 0.95)], 0.045, seg=8)
    on(ALU).tube([(-0.95, 1.55, 0.95), (-0.45, 1.55, 0.95)], 0.045, seg=8)
    for x in (-0.88, -0.7, -0.52):
        on(ALU).tube([(x, 1.55, 0.97), (x, 1.53, 1.07), (x, 1.46, 1.09)], 0.013, seg=5)
        on(DUNKEL).tube([(x, 1.58, 0.98), (x, 1.7, 1.02)], 0.014, seg=5)
    for k in range(7):
        krug(on, 0.15 + (k % 4) * 0.11, 1.145, 0.95 + (k // 4) * 0.12, k > 2)
    on(DUNKEL).rbox((0.9, 0.62, 0.03), (0.95, 1.9, -D / 2 + 0.09), 0.006)
    for k in range(5):
        on(WEISS).rbox((0.7 - 0.11 * (k % 3), 0.018, 0.004), (0.92, 2.1 - k * 0.1, -D / 2 + 0.108), 0)
    for x in (-1.2, -0.75, -0.3):  # Fässer
        lathe(on(ALU), [(0.0, 0.13), (0.19, 0.13), (0.2, 0.2), (0.185, 0.35), (0.2, 0.5), (0.19, 0.62), (0.0, 0.62)], x, -0.65, 12)
    return t.skins


def decke(karo, seed):
    """Picknickdecke 2,0 × 1,7 m mit Karos, Rucksack, Flaschen, Buch oder Laptop."""
    def bau():
        t = Teile()
        on, r = t.on, random.Random(seed)
        n, m, W, D = 8, 7, 2.0, 1.7
        welle = lambda i, j: 0.022 + 0.012 * math.sin(i * 2.1 + seed) * math.cos(j * 1.7)
        for i in range(n):
            for j in range(m):
                P = [(-W / 2 + W * a / n, welle(a, b), -D / 2 + D * b / m) for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]
                on(karo[(i % 2) + (j % 2)]).face(P, (0, 1, 0))
        x, z = 0.72, -0.55  # Rucksack
        on(karo[3]).rbox((0.32, 0.42, 0.2), (x, 0.23, z), 0.07)
        on(DUNKEL).rbox((0.24, 0.2, 0.07), (x, 0.16, z + 0.12), 0.03)
        on(DUNKEL).tube([(x - 0.06, 0.43, z), (x, 0.49, z), (x + 0.06, 0.43, z)], 0.012, seg=5)
        for k in range(3):  # Flaschen
            u, v = -0.15 + k * 0.16 + r.uniform(-0.03, 0.03), 0.1 + r.uniform(-0.12, 0.12)
            lathe(on(0x5a3a16 if k % 2 else 0x2f5a34), [(0.0, 0.03), (0.031, 0.03), (0.031, 0.17), (0.012, 0.22), (0.012, 0.265), (0.0, 0.265)], u, v, 8)
        if seed % 2:
            on(ALU).rbox((0.34, 0.016, 0.24), (-0.5, 0.045, 0.2), 0.005)  # Laptop
            on(ALU).rbox((0.34, 0.23, 0.012), (-0.5, 0.16, 0.07), 0.004)
            on(0x24364a).face([(-0.65, 0.07, 0.078), (-0.35, 0.07, 0.078), (-0.35, 0.26, 0.078), (-0.65, 0.26, 0.078)], (0, 0, 1))
        else:
            for k, c in enumerate((0x2b5fa8, 0xb8322c, 0xe0a92e)):
                on(c).rbox((0.2, 0.028, 0.28), (-0.5 + k * 0.015, 0.05 + k * 0.03, 0.18 - k * 0.01), 0.004)
        return t.skins
    return bau


def marktwagen(streif, ware):
    """Verkaufsanhänger mit hochgeklappter Seite, Kühltheke und Streifenvolant."""
    def bau():
        t = Teile()
        on, r = t.on, random.Random(ware[0])
        W, D = 5.2, 2.1
        on(0xd9dbda).rbox((W, 0.14, D), (0, 0.52, 0), 0.02)
        on(WEISS).rbox((W, 2.05, 0.06), (0, 1.6, -D / 2 + 0.03), 0.01)
        for e in (-1, 1):
            on(WEISS).rbox((0.06, 2.05, D), (e * (W / 2 - 0.03), 1.6, 0), 0.01)
            on(ALU).rbox((0.07, 2.05, 0.07), (e * (W / 2 - 0.03), 1.6, D / 2 - 0.03), 0.01)
        on(WEISS).rbox((W + 0.06, 0.08, D + 0.06), (0, 2.66, 0), 0.03)
        on(WEISS).rbox((W, 0.55, 0.05), (0, 0.85, D / 2 - 0.03), 0.01)  # Front unter der Theke
        on(streif).rbox((W - 0.3, 0.1, 0.012), (0, 0.98, D / 2 + 0.002), 0)
        # Streifen rundum, hinten Tür mit Griff und Lüftungsgitter
        for y, h in ((0.92, 0.16), (1.12, 0.05)):
            on(streif).rbox((W + 0.01, h, 0.012), (0, y, -D / 2 - 0.004), 0)
            for e in (-1, 1):
                on(streif).rbox((0.012, h, D - 0.1), (e * (W / 2 + 0.004), y, 0), 0)
        for x, y, w, h in ((1.35, 2.5, 0.8, 0.03), (0.95, 1.55, 0.03, 1.9), (1.75, 1.55, 0.03, 1.9)):
            on(0xb4b9ba).rbox((w, h, 0.014), (x, y, -D / 2 - 0.006), 0)
        on(DUNKEL).rbox((0.12, 0.03, 0.04), (1.06, 1.5, -D / 2 - 0.02), 0.006)
        for k in range(5):
            on(0x9aa0a2).rbox((0.5, 0.03, 0.014), (-1.7, 2.1 + k * 0.06, -D / 2 - 0.006), 0)
        # Klappe als Vordach mit Gasdruckfedern
        K = [(-W / 2 + 0.05, 2.62, D / 2), (W / 2 - 0.05, 2.62, D / 2), (W / 2 - 0.05, 2.86, D / 2 + 1.25), (-W / 2 + 0.05, 2.86, D / 2 + 1.25)]
        on(WEISS).face(K, (0, 1, -0.2))
        on(0xe4e6e4).face([(x, y - 0.04, z) for x, y, z in K], (0, -1, 0.2))
        n = 13
        for k in range(n):
            a, b = -W / 2 + 0.05 + (W - 0.1) * k / n, -W / 2 + 0.05 + (W - 0.1) * (k + 1) / n
            for f in (1, -1):
                on(streif if k % 2 else WEISS).face([(a, 2.86, D / 2 + 1.25), (b, 2.86, D / 2 + 1.25), (b, 2.64, D / 2 + 1.26), ((a + b) / 2, 2.6, D / 2 + 1.26), (a, 2.64, D / 2 + 1.26)], (0, 0, f))
        for e in (-1, 1):
            on(ALU).tube([(e * (W / 2 - 0.1), 1.9, D / 2 - 0.02), (e * (W / 2 - 0.1), 2.74, D / 2 + 0.7)], 0.018, seg=6)
        # Theke: Auslage hinter gewölbtem Glas (Ware offen sichtbar), Preisschilder
        on(0xdfe3e4).rbox((W - 0.4, 0.05, 0.75), (0, 1.14, D / 2 - 0.42), 0.01)
        on(ALU).rbox((W - 0.4, 0.03, 0.3), (0, 1.52, D / 2 - 0.66), 0.01)
        for x in (-W / 2 + 0.25, -0.9, 0.9, W / 2 - 0.25):
            on(ALU).tube([(x, 1.16, D / 2 - 0.08), (x, 1.36, D / 2 - 0.14), (x, 1.52, D / 2 - 0.52)], 0.012, seg=5)
        m = 15
        for k in range(m):
            x = -W / 2 + 0.42 + (W - 0.84) * k / (m - 1)
            for j in range(3):
                c, s = ware[1 + (k * 2 + j * 3 + r.randrange(2)) % (len(ware) - 1)], r.uniform(0.85, 1.1)
                z = D / 2 - 0.2 - j * 0.2
                if (k + j) % 3:
                    on(c).rbox((0.2 * s, 0.09 * s, 0.14 * s), (x, 1.21, z), 0.025)
                else:
                    lathe(on(c), [(0.0, 1.17), (0.09 * s, 1.17), (0.095 * s, 1.21), (0.085 * s, 1.26), (0.0, 1.265)], x, z, 10)
            if k % 2:
                on(0xf4e58a).face([(x - 0.05, 1.18, D / 2 - 0.09), (x + 0.05, 1.18, D / 2 - 0.09), (x + 0.05, 1.25, D / 2 - 0.11), (x - 0.05, 1.25, D / 2 - 0.11)], (0, 0.2, 1))
        for y in (1.75, 2.1):  # Regal an der Rückwand
            on(0xc9ccca).rbox((W - 0.5, 0.03, 0.24), (0, y, -D / 2 + 0.2), 0.004)
            for k in range(16):
                on(ware[1 + (k + int(y * 10)) % (len(ware) - 1)]).rbox((0.16, 0.16 + 0.04 * (k % 3), 0.14), (-W / 2 + 0.42 + k * 0.29, y + 0.11, -D / 2 + 0.2), 0.02)
        # Räder, Deichsel, Stützen, Trittstufe
        for e in (-1, 1):
            for x in (-0.42, 0.42):
                def rad():
                    lathe(on(DUNKEL), [(0.0, -0.09), (0.29, -0.09), (0.31, -0.05), (0.31, 0.05), (0.29, 0.09), (0.0, 0.09)], 0, 0, 16)
                on(DUNKEL).moved(rad, lambda a, b, c, x=x, e=e: (x + a, 0.31 + c, e * (D / 2 - 0.16) + b))
            on(0xd9dbda).rbox((1.7, 0.05, 0.24), (0, 0.66, e * (D / 2 - 0.14)), 0.02)
            for x in (-W / 2 + 0.3, W / 2 - 0.3):
                on(ALU).tube([(x, 0.0, e * (D / 2 - 0.25)), (x, 0.46, e * (D / 2 - 0.25))], 0.03, seg=6)
                on(ALU).rbox((0.16, 0.02, 0.16), (x, 0.01, e * (D / 2 - 0.25)), 0)
        on(DUNKEL).tube([(W / 2 - 0.1, 0.45, -0.35), (W / 2 + 1.1, 0.42, 0.0), (W / 2 - 0.1, 0.45, 0.35)], 0.035, seg=6)
        lathe(on(DUNKEL), [(0.0, 0.02), (0.1, 0.02), (0.1, 0.09), (0.0, 0.09)], W / 2 + 0.85, 0.0, 10)
        on(DUNKEL).tube([(W / 2 + 0.85, 0.05, 0.0), (W / 2 + 0.85, 0.5, 0.0)], 0.028, seg=6)
        return t.skins
    return bau


KAROS = [(0xc23a30, 0xd9786c, 0xf0e6da, 0x2b5fa8), (0x2f5f9e, 0x7597c2, 0xe9edf0, 0x3a3f45), (0x3f7a4a, 0x86a97f, 0xece8d6, 0xc06a2c)]
KINDS = {
    'AL-garnitur': garnitur(False), 'AL-gedeckt': garnitur(True), 'AL-schirm-gruen': schirm(0x2f6a43, 0xece5cf), 'AL-schirm-creme': schirm(0xe9dfc3, 0xb8322c), 'AL-ausschank': ausschank,
    **{f'AL-decke-{i + 1}': decke(k, i + 1) for i, k in enumerate(KAROS)},
    'AL-wagen-kaese': marktwagen(0xe0a92e, (3, 0xe6b84a, 0xf0d78a, 0xd98f2e, 0xf3ead0, 0xb8522c)), 'AL-wagen-fleisch': marktwagen(0xb8322c, (5, 0xa83a34, 0xc8665a, 0xd99a8a, 0x7a2a22, 0xe6cbb8)), 'AL-wagen-fisch': marktwagen(0x2f6fa8, (8, 0xb9c6cc, 0xe79a78, 0xd9dfe0, 0x8fa3ad, 0xf0c9b4)),
}


def main():
    sc = scene()
    models = {}
    for name, build in KINDS.items():
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 3000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in build().items()})
    size = export(models, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'bonn', 'alltag.bin')))
    print('BONN', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})


if __name__ == '__main__':
    main()
