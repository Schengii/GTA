"""Bausteine für die Wohnhäuser in Friesdorf (`src/bonn/hausteile.bin`): Gauben, Solarfelder, Haustüren mit Vordach, Balkone, Klappläden, Vorgarten und
Garten. `src/bonn/hausteile.ts` stellt sie beim Bau der Kachel an die Häuser. Ursprung am Fuß der Wand, vorn ist +z; Baustoffe ohne feste Farbe
(`ziegel`, `putz`) nehmen die Farbe der Aufstellung an. Wenige Dreiecke: Von jedem Teil stehen Hunderte in Sicht.
Aufruf: blender -b --factory-startup -P scripts/blender/bonn_hausteile.py"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W
from autos import TAU, lerp
from bauwerk import G, ZINC, Bau, Loch, Wand, lit
from bonn_fachwerk import LAUB, WEISS

PUTZ, ZIEGEL = 'putz', 'ziegel'
HELL, GRAU, DUNKEL = 0xe9e7e0, 0x8f9296, 0x2b2e31
SCHIEFER = lit('schiefer', 0x4a4f56)


def busch(on, x, y, z, r, h=None, mat=LAUB, seed=3, n=3, bluete=None):
    """Sparsamer Strauch: ein bis drei Laubballen, Blüten als kleine Vierecke (der aus `bonn_fachwerk` hat das Zehnfache an Dreiecken)."""
    rnd, h = random.Random(seed * 7 + 1), h or r
    m = 1 if r < 0.24 else 3
    for i in range(m):
        g, q = i * TAU / m + seed, 0.0 if m == 1 else r * 0.36
        k = 1.0 if m == 1 else 0.72 + 0.12 * rnd.random()
        on(mat).ellipsoid((x + q * math.cos(g), y + h * 0.42 * (1 if i else 1.12), z + q * math.sin(g)), (r * k, h * 0.58 * k, r * k), 7, 4)
    if bluete is None:
        return
    f = max(0.028, r * 0.17)
    for i in range(6 if m == 1 else 12):
        g, e = i * 2.4 + seed, 0.25 + 0.6 * rnd.random()
        c, s, a = math.cos(g), math.sin(g), math.cos(e)
        p = (x + r * 0.98 * a * c, y + h * 0.42 + h * 0.62 * math.sin(e), z + r * 0.98 * a * s)
        on(bluete).face([(p[0] - s * f, p[1] - f * 0.6, p[2] + c * f), (p[0] + s * f, p[1] - f * 0.6, p[2] - c * f), (p[0] + s * f * 0.8 - c * 0.02, p[1] + f, p[2] - c * f * 0.8 - s * 0.02), (p[0] - s * f * 0.8 - c * 0.02, p[1] + f, p[2] + c * f * 0.8 - s * 0.02)], (c * a, 0.7, s * a))


def kasten(b, mat, x0, x1, y0, y1, z0, z1, unten=False):
    b.quader(mat, x0, x1, y0, y1, z0, z1, unten)


def scheibe(w, u, y, br, h, rahmen=WEISS, fluegel=2, o=0.0):
    """Flaches Fenster vor der Wand: Rahmen und Scheibe, billiger als `Loch`."""
    w.q(G, u - br / 2, u + br / 2, y, y + h, o + 0.012)
    f, t = 0.07, 0.05
    for a, c, d, e in ((u - br / 2, u + br / 2, y, y + f), (u - br / 2, u + br / 2, y + h - f, y + h), (u - br / 2, u - br / 2 + f, y + f, y + h - f), (u + br / 2 - f, u + br / 2, y + f, y + h - f)):
        w.bar(rahmen, a, c, d, e, o, o + t)
    for i in range(1, fluegel):
        x = u - br / 2 + br * i / fluegel
        w.bar(rahmen, x - 0.05, x + 0.05, y + f, y + h - f, o, o + t, top=False)


# ---------------------------------------------------------------- Dach

TIEF = 3.0


def gaube(br, h, dach, fenster, wange=SCHIEFER, front=PUTZ, stirn=HELL):
    """Dachgaube: Front in z = 0, Körper läuft nach hinten ins Dach. `dach`: 'schlepp', 'sattel' oder 'flach'."""
    def bau():
        b = Bau()
        on, x = b.on, br / 2
        v = Wand(on, (-x, 0), (x, 0))
        hinten = {'schlepp': h + 0.55, 'sattel': h, 'flach': h + 0.06}[dach]
        v.q(front, 0, br, -0.9, h, 0)
        for s in (-1, 1):
            on(wange).face([(s * x, -0.9, 0), (s * x, h, 0), (s * x, hinten, -TIEF), (s * x, -0.9, -TIEF)], (s, 0, 0))
        n = fenster
        w = (br - 0.24) / n
        for i in range(n):
            scheibe(v, 0.12 + w * (i + 0.5), 0.14, w - 0.1, h - 0.3, WEISS, 2 if w > 0.95 else 1)
        v.bar(ZINC, -0.02, br + 0.02, -0.06, 0.03, 0, 0.12)
        ue = 0.16
        if dach == 'sattel':
            f = h + br * 0.42
            v.poly(front, [(0, h), (br, h), (br / 2, f - 0.02)], 0)
            for s in (-1, 1):
                a, d = (s * (x + ue), h - ue * 0.84), (0, f)
                on(ZIEGEL).face([(a[0], a[1] + 0.07, ue), (d[0], d[1] + 0.07, ue), (d[0], d[1] + 0.07, -TIEF), (a[0], a[1] + 0.07, -TIEF)], (s * 0.8, 1, 0))
                on(stirn).face([(a[0], a[1] - 0.09, ue), (d[0], d[1] - 0.09, ue), (d[0], d[1] + 0.07, ue), (a[0], a[1] + 0.07, ue)], (0, 0, 1))
                on(stirn).face([(a[0], a[1] - 0.09, ue), (d[0], d[1] - 0.09, ue), (d[0], d[1] - 0.09, 0), (a[0], a[1] - 0.09, 0)], (0, -1, 0))
                on(ZINC).face([(a[0] + s * 0.06, a[1] - 0.02, ue), (a[0] + s * 0.06, a[1] - 0.02, -TIEF), (a[0] + s * 0.06, a[1] + 0.07, -TIEF), (a[0] + s * 0.06, a[1] + 0.07, ue)], (s, 0, 0))
        else:
            d = 0.09
            y0, y1 = h + 0.05, hinten + 0.05
            m = ZIEGEL if dach == 'schlepp' else ZINC
            vorn = y0 - (y1 - y0) / TIEF * 0.28
            on(m).face([(-x - ue, vorn + d, 0.28), (x + ue, vorn + d, 0.28), (x + ue, y1 + d, -TIEF), (-x - ue, y1 + d, -TIEF)], (0, 1, 0.2))
            on(stirn).face([(-x - ue, vorn - d, 0.28), (x + ue, vorn - d, 0.28), (x + ue, vorn + d, 0.28), (-x - ue, vorn + d, 0.28)], (0, 0, 1))
            on(stirn).face([(-x - ue, vorn - d, 0.28), (x + ue, vorn - d, 0.28), (x + ue, y0 - d, 0), (-x - ue, y0 - d, 0)], (0, -1, 0))
            for s in (-1, 1):
                on(stirn).face([(s * (x + ue), vorn - d, 0.28), (s * (x + ue), vorn + d, 0.28), (s * (x + ue), y1 + d, -TIEF), (s * (x + ue), y1 - d, -TIEF)], (s, 0, 0))
        return b.t.skins
    return bau


def solar():
    """Drei Module nebeneinander, liegend (Normale +y), Oberkante bei -z."""
    b = Bau()
    on = b.on
    kasten(b, 0xb4b8bc, -1.6, 1.6, 0.05, 0.12, -0.86, 0.86)
    for i in range(3):
        x0, x1 = -1.58 + 1.06 * i, -0.56 + 1.06 * i
        on(0x10182a).face([(x0, 0.125, -0.84), (x1, 0.125, -0.84), (x1, 0.125, 0.84), (x0, 0.125, 0.84)], (0, 1, 0))
        for k in range(1, 6):
            z = -0.84 + 0.28 * k
            on(0x39455c).face([(x0, 0.127, z - 0.006), (x1, 0.127, z - 0.006), (x1, 0.127, z + 0.006), (x0, 0.127, z + 0.006)], (0, 1, 0))
        for k in range(1, 4):
            x = lerp(x0, x1, k / 4)
            on(0x39455c).face([(x - 0.006, 0.127, -0.84), (x + 0.006, 0.127, -0.84), (x + 0.006, 0.127, 0.84), (x - 0.006, 0.127, 0.84)], (0, 1, 0))
    return b.t.skins


# ---------------------------------------------------------------- Wand

def stufen(b, mat=lit('fels', 0x9a968c), br=0.85):
    """Zwei Stufen vor der Tür, tief genug für geneigten Boden; Fußmatte."""
    kasten(b, mat, -br, br, -1.2, 0.02, 0, 0.75)
    kasten(b, mat, -br - 0.15, br + 0.15, -1.2, -0.15, 0, 1.08)
    kasten(b, 0x4a3b2c, -0.35, 0.35, 0.02, 0.035, 0.14, 0.55)


def leuchte(b, x, y, z=0.0):
    kasten(b, DUNKEL, x - 0.05, x + 0.05, y - 0.12, y + 0.12, z, z + 0.05)
    b.on('licht').ellipsoid((x, y, z + 0.13), (0.075, 0.1, 0.075), 7, 5)


def kaesten(v, u, n, mat):
    for i in range(n):
        v.bar(mat, u - 0.19, u + 0.19, 1.05 + 0.34 * i, 1.35 + 0.34 * i, 0, 0.12)
        v.bar(DUNKEL, u - 0.14, u + 0.14, 1.28 + 0.34 * i, 1.3 + 0.34 * i, 0.12, 0.125)


def tuer(art):
    def bau():
        b = Bau()
        on, v = b.on, Wand(b.on, (-2, 0), (2, 0))
        stufen(b, lit('klinker', 0x8a4a3a) if art == 'ziegel' else lit('fels', 0x9a968c))
        v.bar(HELL, 1.28, 1.41, 0, 2.38, 0, 0.07)
        v.bar(HELL, 2.59, 2.72, 0, 2.38, 0, 0.07)
        v.bar(HELL, 1.28, 2.72, 2.25, 2.38, 0, 0.07)
        if art == 'ziegel':  # kleines Satteldach auf Holzkonsolen
            for s in (-1, 1):
                on(0x5a3f2c).tube([(s * 0.95, 1.9, 0.04), (s * 0.95, 2.5, 0.85)], 0.045, seg=4, caps=False)
                kasten(b, 0x5a3f2c, s * 0.95 - 0.05, s * 0.95 + 0.05, 2.48, 2.58, 0, 1.0, True)
                on(ZIEGEL).face([(s * 1.2, 2.5, 1.12), (0, 3.16, 1.12), (0, 3.16, 0), (s * 1.2, 2.5, 0)], (s * 0.55, 1, 0))
                on(0x5a3f2c).face([(s * 1.2, 2.44, 1.1), (0, 3.1, 1.1), (0, 3.1, 0), (s * 1.2, 2.44, 0)], (-s * 0.55, -1, 0))
                on(0x5a3f2c).face([(s * 1.2, 2.38, 1.12), (0, 3.04, 1.12), (0, 3.18, 1.12), (s * 1.2, 2.52, 1.12)], (0, 0, 1))
            leuchte(b, 0.0, 2.62)
            kaesten(v, 3.05, 1, 0x3f5a44)
        elif art == 'beton':  # Platte der Fünfzigerjahre mit Seitenwand aus Glasbausteinen
            kasten(b, 0xc9c6bd, -1.35, 1.35, 2.48, 2.62, 0, 1.2, True)
            kasten(b, ZINC, -1.38, 1.38, 2.6, 2.66, 0, 1.23)
            for i in range(4):
                for k in range(8):
                    kasten(b, lit('spiegel', 0xa9c4c0), -1.27, -1.17, 0.1 + 0.295 * k, 0.375 + 0.295 * k, 0.06 + 0.265 * i, 0.305 + 0.265 * i)
            kasten(b, 0xc9c6bd, -1.3, -1.14, -1.0, 0.1, 0, 1.15)
            leuchte(b, 1.0, 2.05)
            kaesten(v, 3.0, 2, 0xb8bcc0)
        elif art == 'glas':
            on(lit('spiegel', 0xc6d8dc)).face([(-1.15, 2.62, 0.0), (1.15, 2.62, 0.0), (1.15, 2.5, 1.1), (-1.15, 2.5, 1.1)], (0, 1, 0))
            on(lit('spiegel', 0xc6d8dc)).face([(-1.15, 2.6, 0.0), (1.15, 2.6, 0.0), (1.15, 2.48, 1.1), (-1.15, 2.48, 1.1)], (0, -1, 0))
            for s in (-0.85, 0.85):
                on(0xc0c4c8).tube([(s, 3.05, 0.02), (s, 2.55, 0.85)], 0.014, seg=4, caps=False)
                on(0xc0c4c8).tube([(s, 2.57, 0.02), (s, 2.47, 1.05)], 0.02, seg=4, caps=False)
            leuchte(b, -1.0, 2.0)
            kaesten(v, 3.02, 1, 0xc4c8cc)
        else:  # Blechhaube mit geschlossenen Wangen
            kasten(b, 0xe2dfd6, -1.2, 1.2, 2.45, 2.72, 0, 0.95, True)
            on(ZINC).face([(-1.26, 2.72, 1.02), (1.26, 2.72, 1.02), (1.26, 2.98, 0), (-1.26, 2.98, 0)], (0, 1, 0.3))
            on(ZINC).face([(-1.26, 2.62, 1.02), (1.26, 2.62, 1.02), (1.26, 2.72, 1.02), (-1.26, 2.72, 1.02)], (0, 0, 1))
            on(0x5a5e62).tube([(1.08, -0.1, 0.92), (1.08, 0.95, 0.92), (1.08, 0.95, 0.05)], 0.02, seg=5)
            leuchte(b, -0.95, 2.0)
            kaesten(v, 3.0, 1, 0xe2dfd6)
        for s, k in ((-1, 1), (1, 2)):  # Kübel an der Tür
            b.dreh(lit('fels', 0x9a5a40), s * 1.22 if art != 'beton' or s > 0 else -1.5, 0.35, [(0.12, -0.45), (0.13, -0.1), (0.17, 0.12), (0.18, 0.16)], 8)
            busch(on, s * 1.22 if art != 'beton' or s > 0 else -1.5, 0.12, 0.35, 0.22, 0.45, LAUB, k, 4, (0xd84a6a, 0xf0eee6)[k - 1])
        return b.t.skins
    return bau


def balkon(art):
    """Balkon mit Tür: y = 0 ist der Boden des Geschosses, 2,9 m breit."""
    def bau():
        b = Bau()
        on, v, x, t = b.on, Wand(b.on, (-1.5, 0), (1.5, 0)), 1.45, 1.3
        kasten(b, 0xc6c2b8, -x, x, -0.16, 0.02, 0, t, True)
        kasten(b, ZINC, -x - 0.02, x + 0.02, -0.06, 0.03, 0, t + 0.02)
        scheibe(v, 1.5, 0.06, 1.44, 2.2, WEISS, 2)
        v.bar(HELL, 0.72, 2.28, 2.26, 2.36, 0, 0.06)
        if art == 'beton':  # verputzte Brüstung mit Handlauf
            for x0, x1, z0, z1 in ((-x, x, t - 0.1, t), (-x, -x + 0.1, 0, t - 0.1), (x - 0.1, x, 0, t - 0.1)):
                kasten(b, PUTZ, x0, x1, 0.02, 0.88, z0, z1)
            on(0x4a4d50).tube([(-x + 0.05, 1.02, 0), (-x + 0.05, 1.02, t - 0.05), (x - 0.05, 1.02, t - 0.05), (x - 0.05, 1.02, 0)], 0.025, seg=5, caps=False)
        elif art == 'platten':  # Stahlgeländer mit farbigen Tafeln
            for x0, x1, z0, z1 in ((-x + 0.06, x - 0.06, t - 0.05, t - 0.03), (-x + 0.03, -x + 0.05, 0.1, t - 0.1), (x - 0.05, x - 0.03, 0.1, t - 0.1)):
                kasten(b, PUTZ, x0, x1, 0.14, 0.86, z0, z1, True)
            on(0xb4b8bc).tube([(-x + 0.03, 1.0, 0), (-x + 0.03, 1.0, t - 0.03), (x - 0.03, 1.0, t - 0.03), (x - 0.03, 1.0, 0)], 0.025, seg=5, caps=False)
            for px in (-x + 0.03, -0.48, 0.48, x - 0.03):
                on(0xb4b8bc).tube([(px, 0, t - 0.03), (px, 1.0, t - 0.03)], 0.02, seg=4, caps=False)
        else:  # Stabgeländer
            for y in (0.12, 1.0):
                on(DUNKEL).tube([(-x + 0.03, y, 0), (-x + 0.03, y, t - 0.03), (x - 0.03, y, t - 0.03), (x - 0.03, y, 0)], 0.02, seg=4, caps=False)
            for i in range(23):
                px = lerp(-x + 0.03, x - 0.03, i / 22)
                on(DUNKEL).face([(px - 0.008, 0.12, t - 0.03), (px + 0.008, 0.12, t - 0.03), (px + 0.008, 1.0, t - 0.03), (px - 0.008, 1.0, t - 0.03)], (0, 0, 1))
                on(DUNKEL).face([(px - 0.008, 0.12, t - 0.031), (px + 0.008, 0.12, t - 0.031), (px + 0.008, 1.0, t - 0.031), (px - 0.008, 1.0, t - 0.031)], (0, 0, -1))
            for s in (-1, 1):
                for i in range(1, 9):
                    z = t * i / 9
                    for d in (-1, 1):
                        on(DUNKEL).face([(s * (x - 0.03), 0.12, z - 0.008), (s * (x - 0.03), 0.12, z + 0.008), (s * (x - 0.03), 1.0, z + 0.008), (s * (x - 0.03), 1.0, z - 0.008)], (d, 0, 0))
        kasten(b, 0x6a5038, -0.95, 0.35, 0.86, 1.02, t, t + 0.17, True)  # Blumenkasten
        busch(on, -0.62, 0.95, t + 0.09, 0.2, 0.25, LAUB, 3, 4, 0xe0405a)
        busch(on, -0.05, 0.95, t + 0.09, 0.2, 0.25, LAUB, 5, 4, 0xf0eee6)
        b.dreh(0xe8e6e0, 0.95, 0.62, [(0.03, 0.02), (0.03, 0.66), (0.28, 0.68), (0.28, 0.71)], 8)
        for px, pz in ((0.45, 0.6),):
            kasten(b, 0x3f6a4a, px - 0.2, px + 0.2, 0.42, 0.46, pz - 0.2, pz + 0.2, True)
            kasten(b, 0x3f6a4a, px - 0.2, px - 0.16, 0.46, 0.85, pz - 0.2, pz + 0.2)
        return b.t.skins
    return bau


def laeden():
    """Ein Paar Klappläden für ein 1,42 m breites Fenster; y = 0 ist die Fensterbank, 1,34 m hoch."""
    b = Bau()
    v = Wand(b.on, (-1.4, 0), (1.4, 0))
    for s in (-1, 1):
        u = 1.4 + s * 1.05
        v.bar('holz', u - 0.32, u + 0.32, 0, 1.34, 0, 0.035)
        for y0, y1 in ((0, 0.08), (0.63, 0.71), (1.26, 1.34)):
            v.bar(PUTZ, u - 0.32, u + 0.32, y0, y1, 0.035, 0.055)
        for q in (-1, 1):
            v.bar(PUTZ, *sorted((u + q * 0.32, u + q * 0.25)), 0, 1.34, 0.035, 0.055)
        for y0 in (0.1, 0.73):
            for k in range(6):
                v.bar(PUTZ, u - 0.25, u + 0.25, y0 + 0.085 * k + 0.02, y0 + 0.085 * k + 0.06, 0.03, 0.05, ends=False)
    return b.t.skins


def kasten_blumen(farbe, seed):
    def bau():
        b = Bau()
        kasten(b, 0x7a4a34, -0.62, 0.62, -0.02, 0.17, 0.03, 0.22, True)
        for i in range(4):
            busch(b.on, -0.46 + 0.31 * i, 0.12, 0.13, 0.17, 0.24, LAUB, seed + i, 4, farbe if i % 2 else 0xf2efe6)
        return b.t.skins
    return bau


def fallrohr():
    """Fallrohr von 1 m Länge; die Höhe kommt aus der Aufstellung."""
    b = Bau()
    b.on(ZINC).tube([(0, 0, 0.09), (0, 1, 0.09)], 0.045, seg=6, caps=False)
    for y in (0.12, 0.5, 0.88):
        kasten(b, 0x7a7e82, -0.055, 0.055, y, y + 0.012, 0, 0.145)
    kasten(b, 0x5a5048, -0.055, 0.055, 0, 0.16, 0.035, 0.145)
    return b.t.skins


def schuessel():
    b = Bau()
    on = b.on
    on(0x8f9296).tube([(0, 0, 0), (0, 0, 0.22), (0, 0.28, 0.24)], 0.02, seg=5)
    R = 0.4
    P = lambda r, k: (r * math.cos(k * TAU / 14), 0.42 + r * math.sin(k * TAU / 14) * 0.96, 0.34 + 0.35 * (r / R) ** 2 * 0.35 - 0.25 * r * math.sin(k * TAU / 14))
    for d in (1, -1):
        on(0xd9d9d6 if d > 0 else 0x9a9c9e).grid([[P(r, k) for k in range(15)] for r in (0.0, 0.22, R)], (0, 0.25 * d, d))
    on(0x5a5e62).tube([(0, 0.05, 0.36), (0, 0.2, 0.75), (0, 0.4, 0.78)], 0.013, seg=4)
    on(0xe4e2dc).ellipsoid((0, 0.42, 0.77), (0.04, 0.05, 0.07), 6, 4)
    return b.t.skins


# ---------------------------------------------------------------- Vor dem Haus

def tonnen():
    """Drei Mülltonnen: Rest, Papier, Bio."""
    b = Bau()
    on = b.on
    for i, (br, h, deckel) in enumerate(((0.48, 0.96, 0x3a3d40), (0.58, 1.0, 0x2a5aa0), (0.44, 0.88, 0x7a5230))):
        x = -0.68 + 0.66 * i
        u, o = br / 2 * 0.84, br / 2
        a = [(x - u, 0.02), (x + u, 0.02), (x + u, 0.44), (x - u, 0.44)]
        c = [(x - o, -0.03 + 0.03), (x + o, 0.0), (x + o, 0.54), (x - o, 0.54)]
        W.zone(on, 0x44484c, a, a, c, -0.1, h - 0.06)
        kasten(b, deckel, x - o - 0.02, x + o + 0.02, h - 0.06, h, -0.02, 0.58)
        on(deckel).tube([(x - o + 0.04, h - 0.05, -0.07), (x + o - 0.04, h - 0.05, -0.07)], 0.02, seg=4)
        for s in (-1, 1):
            on(0x1c1d1f).tube([(x + s * (u + 0.03) - 0.025, 0.1, 0.05), (x + s * (u + 0.03) + 0.025, 0.1, 0.05)], 0.1, seg=9)
    return b.t.skins


def rad():
    """Fahrrad auf dem Ständer, parallel zur Wand."""
    b = Bau()
    on, F = b.on, PUTZ
    z = 0.35
    for x in (-0.52, 0.52):
        on(0x1a1b1c).tube([(x + 0.33 * math.cos(k * TAU / 14), 0.35 + 0.33 * math.sin(k * TAU / 14), z) for k in range(15)], 0.018, seg=4, caps=False)
        for k in range(5):
            g = k * TAU / 10
            on(0xb8bcc0).tube([(x + 0.32 * math.cos(g), 0.35 + 0.32 * math.sin(g), z), (x - 0.32 * math.cos(g), 0.35 - 0.32 * math.sin(g), z)], 0.003, seg=3, caps=False)
    for p in ([(-0.52, 0.35), (-0.08, 0.32), (-0.2, 0.82), (-0.52, 0.35)], [(-0.08, 0.32), (0.4, 0.72), (-0.17, 0.72)], [(0.52, 0.35), (0.38, 0.95)]):
        on(F).tube([(x, y, z) for x, y in p], 0.017, seg=5, caps=False)
    on(0x2a2a2a).ellipsoid((-0.22, 0.88, z), (0.13, 0.035, 0.07), 7, 4)
    on(0x3a3a3a).tube([(0.3, 0.98, z - 0.27), (0.4, 0.98, z - 0.1), (0.4, 0.98, z + 0.1), (0.3, 0.98, z + 0.27)], 0.014, seg=4)
    on(0x5a5e62).tube([(-0.1, 0.3, z), (-0.14, 0.0, z + 0.14)], 0.01, seg=3)
    kasten(b, 0x8a6a44, 0.48, 0.78, 0.75, 0.95, z - 0.15, z + 0.15, True)
    return b.t.skins


def hecke(mat, seed, h):
    """2 m geschnittene Hecke, leicht unregelmäßig, vorn bei z = +0,25."""
    def bau():
        b, rnd = Bau(), random.Random(seed)
        n = 6
        prof = [(0.24, -0.4), (0.27, h * 0.45), (0.23, h * 0.9), (0.13, h), (-0.13, h), (-0.23, h * 0.9), (-0.27, h * 0.45), (-0.24, -0.4)]
        w = lambda i, k: 0.035 * math.sin(i * 2.1 + k * 1.7 + seed) if 0 < i < n else 0.0
        rows = [[(-1 + 2 * i / n, y + (w(i, k) if y > 0 else 0), z + w(i, k + 3)) for i in range(n + 1)] for k, (z, y) in enumerate(prof)]
        for k in range(len(rows) - 1):
            (z0, y0), (z1, y1) = prof[k], prof[k + 1]
            b.on(mat).grid([rows[k], rows[k + 1]], (0, -(z1 - z0), (y1 - y0)))
        for s, i in ((-1, 0), (1, n)):
            b.on(mat).face([r[i] for r in rows], (s, 0, 0))
        return b.t.skins
    return bau


def holzzaun():
    b = Bau()
    H = lit('holz', 0x9a7a58)
    for i in range(12):
        x = -1 + (i + 0.5) / 6
        kasten(b, H, x - 0.045, x + 0.045, -0.35, 0.86 + 0.02 * (i % 3), 0, 0.025)
    for y in (0.2, 0.66):
        kasten(b, H, -1, 1, y, y + 0.07, -0.04, 0, True)
    kasten(b, lit('holz', 0x7a5c40), -1.05, -0.95, -0.5, 0.95, -0.09, 0.0)
    return b.t.skins


def metallzaun():
    b = Bau()
    M = 0x2f4238
    for y in (0.05, 0.3, 0.55, 0.8):
        kasten(b, M, -1, 1, y, y + 0.012, -0.008, 0.008, True)
    for i in range(20):
        x = -1 + (i + 0.5) / 10
        for d in (1, -1):
            b.on(M).face([(x - 0.004, -0.3, 0), (x + 0.004, -0.3, 0), (x + 0.004, 0.85, 0), (x - 0.004, 0.85, 0)], (0, 0, d))
    kasten(b, M, -1.03, -0.97, -0.5, 0.92, -0.03, 0.03)
    return b.t.skins


def maeuerchen(mat, kappe, seed):
    """Niedrige Vorgartenmauer, dahinter Stauden."""
    def bau():
        b = Bau()
        kasten(b, mat, -1, 1, -0.7, 0.42, -0.12, 0.12)
        kasten(b, kappe, -1, 1, 0.42, 0.48, -0.16, 0.16, True)
        for i in range(4):
            busch(b.on, -0.78 + 0.5 * i, 0.12, -0.42, 0.3, 0.55 + 0.12 * (i % 2), (LAUB, lit('laub', 0x6a8a44))[i % 2], seed + i, 4, (0xe8a0b8, None, 0xf0eee6, None)[(i + seed) % 4])
        return b.t.skins
    return bau


def pfoertchen():
    """Gartentor zwischen zwei Pfosten, 1,3 m breit, halb offen."""
    b = Bau()
    on = b.on
    for x in (-0.68, 0.68):
        kasten(b, lit('klinker', 0x9a5a44), x - 0.14, x + 0.14, -0.7, 1.02, -0.14, 0.14)
        b.pyramide(0xb0aca2, x, 0, 1.02, 0.17, 0.0, 4, math.pi / 4, 0.1)
    g = 1.05
    P = lambda t, y: (-0.52 + t * math.cos(g), y, -t * math.sin(g))
    for y in (0.12, 0.85):
        on(DUNKEL).tube([P(0, y), P(1.02, y)], 0.018, seg=4)
    for i in range(9):
        on(DUNKEL).tube([P(1.02 * i / 8, 0.05), P(1.02 * i / 8, 0.95)], 0.009, seg=3)
    return b.t.skins


def trittplatten():
    """1 m Gartenweg aus Betonplatten entlang z."""
    b = Bau()
    for i in range(2):
        for k in range(2):
            f = lit('fels', (0xb0aca2, 0xa39f94, 0xb8b4aa, 0xaaa69b)[i * 2 + k])
            kasten(b, f, -0.61 + 0.615 * k, -0.005 + 0.615 * k, -0.25, 0.045, 0.01 + 0.5 * i, 0.49 + 0.5 * i)
    return b.t.skins


def beet(farbe, seed):
    """Staudenbeet, 2 × 0,9 m, mit Rosen oder Hortensien."""
    def bau():
        b, rnd = Bau(), random.Random(seed)
        on = b.on
        n = 12
        P = lambda k, r, y: (r * math.cos(k * TAU / n), y, 0.45 * r * math.sin(k * TAU / n))
        on(0x4a3826).face([P(k, 1.0, 0.05) for k in range(n)][::-1], (0, 1, 0))
        for k in range(n):
            x, y, z = P(k, 1.03, 0.0)
            on(lit('fels', 0x8f8a80)).ellipsoid((x, 0.03, z), (0.14, 0.09, 0.09), 5, 4)
        for i in range(5):
            busch(on, -0.7 + 0.35 * i, 0.05, 0.12 * (-1) ** i, 0.27, 0.42 + 0.25 * (i % 3 == 1), (LAUB, lit('laub', 0x7a9a50))[i % 2], seed + i, 5, farbe if i % 3 != 2 else 0xf2efe6)
        return b.t.skins
    return bau


# ---------------------------------------------------------------- Garten

def terrasse(farbe):
    """Terrasse an der Hauswand mit Tisch, vier Stühlen und Sonnenschirm."""
    def bau():
        b = Bau()
        on = b.on
        for i in range(5):
            for k in range(4):
                kasten(b, lit('fels', (0xb4a894, 0xa89c88, 0xbcb09c)[(i * 2 + k) % 3]), -2.0 + 0.8 * i, -1.21 + 0.8 * i, -0.5, 0.05, 0.02 + 0.75 * k, 0.76 + 0.75 * k)
        z = 1.65
        kasten(b, lit('holz', 0x8a6242), -0.8, 0.8, 0.74, 0.78, z - 0.45, z + 0.45, True)
        for x in (-0.68, 0.68):
            for q in (-0.35, 0.35):
                kasten(b, lit('holz', 0x6f4e34), x - 0.03, x + 0.03, 0.05, 0.74, z + q - 0.03, z + q + 0.03)
        for x, s in ((-0.4, -1), (0.4, -1), (-0.4, 1), (0.4, 1)):
            q = z + s * 0.72
            kasten(b, 0xe4e2dc, x - 0.22, x + 0.22, 0.46, 0.5, q - 0.22, q + 0.22, True)
            kasten(b, 0xe4e2dc, x - 0.22, x + 0.22, 0.5, 0.95, *sorted((q + s * 0.22, q + s * 0.18)))
            for px in (-0.19, 0.19):
                for pz in (-0.19, 0.19):
                    on(0xc8c6c0).tube([(x + px, 0.05, q + pz), (x + px, 0.46, q + pz)], 0.014, seg=3, caps=False)
        sx = 1.35
        on(0xc8ccd0).tube([(sx, 0.05, z), (sx, 2.6, z)], 0.024, seg=5)
        n = 8
        for k in range(n):
            p, q = ((sx + 1.4 * math.cos(j * TAU / n), 2.1, z + 1.4 * math.sin(j * TAU / n)) for j in (k, k + 1))
            for d in (1, -1):
                on(farbe if k % 2 else 0xf0ece0).face([p, q, (sx, 2.62, z)], (d * math.cos((k + 0.5) * TAU / n) * 0.3, d, d * math.sin((k + 0.5) * TAU / n) * 0.3))
        b.dreh(0x55585a, sx, z, [(0.24, 0.05), (0.22, 0.13)], 8)
        for x, s in ((-1.75, 1), (-1.75, 2)):  # Kübel
            pz = 0.4 + (s - 1) * 2.1
            b.dreh(lit('fels', 0xa05a3c), x, pz, [(0.16, 0.05), (0.22, 0.4), (0.24, 0.42)], 8)
            busch(on, x, 0.36, pz, 0.32, 0.7, LAUB, s, 5, 0xd8406a)
        return b.t.skins
    return bau


def trampolin():
    b = Bau()
    on, n, R = b.on, 14, 1.55
    P = lambda k, r, y: (r * math.cos(k * TAU / n), y, r * math.sin(k * TAU / n))
    on(0x17191b).face([P(k, 1.25, 0.72) for k in range(n)][::-1], (0, 1, 0))
    for k in range(n):
        for m, r0, r1, y0, y1, nn in ((0x2f6fb0, 1.25, R, 0.73, 0.73, (0, 1, 0)), (0x2f6fb0, R, R, 0.6, 0.73, None)):
            q = nn or P(k + 0.5, 1, 0)
            on(m).face([P(k, r0, y0 if nn else y0), P(k + 1, r0, y0), P(k + 1, r1, y1), P(k, r1, y1)], q)
        if k % 2 == 0:
            on(0xb0b4b8).tube([P(k, R, 0.0), P(k, R, 0.65), P(k, R - 0.05, 2.35)], 0.022, seg=4, caps=False)
    on(0x3a3d40).tube([P(k, R - 0.05, 2.35) for k in range(n + 1)], 0.018, seg=4, caps=False)
    for y in (1.1, 1.5, 1.9):  # Netz als waagerechte Schnüre
        on(0x2a2d30).tube([P(k, R - 0.02, y) for k in range(n + 1)], 0.006, seg=3, caps=False)
    return b.t.skins


def spinne():
    """Wäschespinne mit Wäsche."""
    b, rnd = Bau(), random.Random(3)
    on = b.on
    on(0xc4c8cc).tube([(0, 0, 0), (0, 2.0, 0)], 0.024, seg=6)
    e = [(1.25, 0), (0, 1.25), (-1.25, 0), (0, -1.25)]
    for x, z in e:
        on(0xc4c8cc).tube([(0, 1.3, 0), (x, 1.95, z)], 0.014, seg=4)
    for q in (0.45, 0.72, 1.0):
        on(0xe8e8e4).tube([(x * q, 1.62 + 0.33 * q, z * q) for x, z in e + e[:1]], 0.005, seg=3, caps=False)
    for i in range(4):
        (x0, z0), (x1, z1) = e[i], e[(i + 1) % 4]
        for k in range(3):
            if (i * 3 + k) % 5 == 4:
                continue
            a, c, h = 0.08 + 0.3 * k, 0.32 + 0.3 * k, 0.5 + 0.35 * rnd.random()
            p, q = (lerp(x0, x1, a), lerp(z0, z1, a)), (lerp(x0, x1, c), lerp(z0, z1, c))
            m = (0xf0efe8, 0x6a8ab8, 0xd86a5a, 0xe8d070, 0xe4e4e0, 0x5a9a7a)[(i * 3 + k) % 6]
            for d in (1, -1):
                on(m).face([(p[0], 1.94, p[1]), (q[0], 1.94, q[1]), (q[0] * 1.03, 1.94 - h, q[1] * 1.03), (p[0] * 1.03, 1.94 - h, p[1] * 1.03)], (d * (x0 + x1), 0, d * (z0 + z1)))
    return b.t.skins


def schaukel():
    b = Bau()
    on, H = b.on, lit('holz', 0xa9824f)
    for x in (-1.5, 1.5):
        for s in (-1, 1):
            on(H).tube([(x, -0.1, s * 0.95), (x * 0.95, 2.2, 0)], 0.055, seg=6)
    on(H).tube([(-1.65, 2.2, 0), (1.65, 2.2, 0)], 0.06, seg=6)
    for x, y, m in ((-0.65, 0.5, 0xc8322a), (0.6, 0.55, 0x2f6fb0)):
        for s in (-0.2, 0.2):
            on(0x3f7a4c).tube([(x + s, 2.17, 0), (x + s, y, 0.05)], 0.009, seg=3, caps=False)
        kasten(b, m, x - 0.24, x + 0.24, y - 0.03, y, -0.05, 0.15, True)
    return b.t.skins


def sandkasten():
    b = Bau()
    H = lit('holz', 0xa98a5c)
    b.on(0xd8bf8a).face([(-0.75, 0.12, -0.75), (-0.75, 0.12, 0.75), (0.75, 0.12, 0.75), (0.75, 0.12, -0.75)], (0, 1, 0))
    for x0, x1, z0, z1 in ((-0.85, 0.85, 0.65, 0.88), (-0.85, 0.85, -0.88, -0.65), (-0.88, -0.65, -0.65, 0.65), (0.65, 0.88, -0.65, 0.65)):
        kasten(b, H, x0, x1, -0.2, 0.24, z0, z1)
    b.dreh(0xc8322a, 0.3, 0.2, [(0.08, 0.12), (0.11, 0.32)], 8)
    b.dreh(0xd2b87e, -0.3, -0.15, [(0.24, 0.12), (0.12, 0.26), (0.02, 0.3)], 8)
    b.on(0x2f6fb0).tube([(0.0, 0.14, 0.45), (0.3, 0.16, 0.5)], 0.025, seg=4)
    return b.t.skins


def hochbeet():
    b = Bau()
    H = lit('holz', 0x8a6844)
    for k in range(4):
        kasten(b, H, -0.9, 0.9, -0.2 if k == 0 else 0.19 * k + 0.01, 0.19 * (k + 1), -0.45, 0.45)
    kasten(b, 0x3f2f20, -0.82, 0.82, 0.74, 0.78, -0.38, 0.38)
    for i in range(8):
        busch(b.on, -0.68 + 0.45 * (i % 4), 0.76, -0.18 + 0.36 * (i // 4), 0.16, 0.24, (lit('laub', 0x7fae4a), LAUB, lit('laub', 0x6a3f5a))[i % 3], i, 3)
    for i in range(3):
        b.on(lit('holz', 0xb08a5a)).tube([(-0.5 + 0.5 * i, 0.76, -0.3), (-0.5 + 0.5 * i, 1.9, -0.3)], 0.012, seg=3)
        busch(b.on, -0.5 + 0.5 * i, 1.0, -0.3, 0.16, 0.7, LAUB, 20 + i, 4, 0xd8322a)
    return b.t.skins


def grill():
    b = Bau()
    on = b.on
    b.dreh(0x26282a, 0, 0, [(0.02, 0.62), (0.2, 0.68), (0.28, 0.85), (0.27, 0.98), (0.16, 1.1), (0.02, 1.13)], 12)
    on(0x8a6a44).tube([(-0.07, 1.18, 0), (0.07, 1.18, 0)], 0.018, seg=4)
    for g in (0.5, 2.6, 4.7):
        on(0x9a9ea2).tube([(0.17 * math.cos(g), 0.7, 0.17 * math.sin(g)), (0.34 * math.cos(g), 0.0, 0.34 * math.sin(g))], 0.013, seg=4)
    kasten(b, lit('holz', 0x8a6242), 0.55, 1.05, 0.68, 0.72, -0.25, 0.25, True)
    for x in (0.6, 1.0):
        for z in (-0.2, 0.2):
            on(0x5a5e62).tube([(x, 0, z), (x, 0.68, z)], 0.013, seg=3)
    return b.t.skins


MODELS = {
    'Gaube-Schlepp': gaube(2.3, 1.32, 'schlepp', 2), 'Gaube-Sattel': gaube(1.55, 1.3, 'sattel', 1), 'Gaube-Flach': gaube(2.7, 1.38, 'flach', 2, ZINC, 0xe4e1d8), 'Gaube-Breit': gaube(4.3, 1.32, 'schlepp', 4),
    'Solarfeld': solar,
    'Tuer-Ziegel': tuer('ziegel'), 'Tuer-Beton': tuer('beton'), 'Tuer-Glas': tuer('glas'), 'Tuer-Blech': tuer('blech'),
    'Balkon-Beton': balkon('beton'), 'Balkon-Platten': balkon('platten'), 'Balkon-Stab': balkon('stab'),
    'Klapplaeden': laeden, 'Blumenkasten-rot': kasten_blumen(0xd8283a, 2), 'Blumenkasten-lila': kasten_blumen(0x9a4ab0, 7), 'Fallrohr': fallrohr, 'Satellitenschuessel': schuessel,
    'Muelltonnen': tonnen, 'Fahrrad-Hof': rad,
    'Hecke-Buche': hecke(lit('laub', 0x4f7a38), 2, 1.05), 'Hecke-Eibe': hecke(lit('laub', 0x35562f), 5, 0.8), 'Zaun-Holz': holzzaun, 'Zaun-Metall': metallzaun,
    'Mauer-Klinker': maeuerchen(lit('klinker', 0x9a5444), 0xb4afa4, 1), 'Mauer-Bruchstein': maeuerchen(lit('bruch', 0x9a9284), lit('fels', 0x8f897c), 6),
    'Gartentor': pfoertchen, 'Trittplatten': trittplatten, 'Beet-Rosen': beet(0xd8324a, 1), 'Beet-Hortensien': beet(0x7a8ad8, 9),
    'Terrasse-rot': terrasse(0xc84a3a), 'Terrasse-gruen': terrasse(0x4a8a5a), 'Trampolin': trampolin, 'Waeschespinne': spinne, 'Schaukel-Garten': schaukel, 'Sandkasten': sandkasten, 'Hochbeet': hochbeet, 'Kugelgrill': grill,
}

if __name__ == '__main__':
    W.schreibe({'Haus-' + k: v for k, v in MODELS.items()}, 'hausteile.bin')  # Vorsilbe: Modellnamen gibt es im ganzen Spiel nur einmal
