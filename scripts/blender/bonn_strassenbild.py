"""Schranken, Tore, Umlaufsperren, Pfosten und Kreiselbeet am Bonner Straßenrand nach src/bonn/strassenbild.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_strassenbild.py     (Probe: NUR=<Name,…>, BONN_OUT=<Pfad>)
Liste, Maße und Sichtweite stehen in src/bonn/strassenbild.ts. Maße in Metern, Boden bei y = 0, x quer zum Weg, z in Wegrichtung. Rot-weiße Bänder und Leitpfosten nach den
Regelformen der StVO und RPS, ohne Hersteller- oder Betreiberzeichen.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bonn_werk as W  # noqa: E402
from bonn_fassaden import neu  # noqa: E402
from bonn_freizeit import kiste, rohr  # noqa: E402

ZINK, HELL, ROT, WEISS, SCHWARZ, GELB = 0x9aa1a5, 0xb9bec1, 0xb3261f, 0xeeede8, 0x1c1e20, 0xe0a21c
GRUEN, ANTH, BETON, STEIN = 0x2f5a3c, 0x3a4046, 0xa09d95, 0x8b857a


def baender(b, a, c, r, n, seg=8):
    """Rohr von a nach c in n rot-weißen Feldern."""
    for k in range(n):
        p, q = [tuple(a[i] + (c[i] - a[i]) * u / n for i in range(3)) for u in (k, k + 1)]
        rohr(b, ROT if k % 2 == 0 else WEISS, p, q, r=r, seg=seg, caps=k in (0, n - 1))


def buegel(b, x0, x1, z):
    """Verzinkter Bügel mit runden Ecken, Knieholm und rot-weißen Reflexbändern."""
    s, r = (1 if x1 > x0 else -1), 0.16
    bogen = [(x0 + s * r * (1 - math.cos(t * math.pi / 8)), 0.89 + r * math.sin(t * math.pi / 8), z) for t in range(5)]
    ende = [(x1 - s * r * (1 - math.cos(t * math.pi / 8)), 0.89 + r * math.sin(t * math.pi / 8), z) for t in range(4, -1, -1)]
    rohr(b, ZINK, (x0, -0.2, z), *bogen, *ende, (x1, -0.2, z), r=0.027, seg=8)
    rohr(b, ZINK, (x0, 0.5, z), (x1, 0.5, z), r=0.02, seg=6)
    baender(b, (x0 + s * 0.2, 1.05, z), (x1 - s * 0.2, 1.05, z), 0.0315, 4)
    for x in (x0, x1):
        kiste(b, BETON, x - 0.11, x + 0.11, -0.05, 0.012, z - 0.11, z + 0.11)
        rohr(b, WEISS, (x, 0.62, z), (x, 0.74, z), r=0.0295, seg=8, caps=False)


def umlaufsperre():
    b, _ = neu()
    buegel(b, -1.22, -0.45, -0.84)
    buegel(b, 1.22, 0.45, 0.84)
    return b.t.skins


def scheibe_rot(b, x, y, z):
    """Runde Tafel „Verbot für Fahrzeuge aller Art“, nach vorn und hinten."""
    for s in (-1, 1):
        for mat, r, o in ((ROT, 0.2, 0.012), (WEISS, 0.145, 0.016)):
            b.on(mat).face([(x + r * math.cos(k / 20 * math.tau), y + r * math.sin(k / 20 * math.tau), z + s * o) for k in range(20)], (0, 0, s))


def schlagbaum():
    """Forst- und Wegeschranke: geschlossener Baum auf Bock und Auflage, Gegengewicht, Schloss."""
    b, _ = neu()
    for z in (-0.09, 0.09):
        kiste(b, GRUEN, -2.12, -1.98, -0.25, 1.08, z - 0.012, z + 0.012)
    rohr(b, HELL, (-2.05, 0.95, -0.13), (-2.05, 0.95, 0.13), r=0.022, seg=8)
    baender(b, (-1.9, 0.95, 0), (1.95, 0.95, 0), 0.047, 8, 10)
    rohr(b, GRUEN, (-2.55, 0.95, 0), (-1.9, 0.95, 0), r=0.047, seg=10)
    kiste(b, ANTH, -2.72, -2.42, 0.8, 1.1, -0.1, 0.1)
    rohr(b, GRUEN, (1.8, -0.25, 0), (1.8, 0.84, 0), r=0.04, seg=8)
    kiste(b, GRUEN, 1.72, 1.88, 0.84, 0.9, -0.07, 0.07)
    for z in (-0.07, 0.07):
        kiste(b, GRUEN, 1.72, 1.88, 0.84, 1.03, z - 0.006, z + 0.006)
    kiste(b, GELB, 1.77, 1.83, 0.72, 0.8, 0.04, 0.07)
    scheibe_rot(b, 0, 0.95, 0.06)
    return b.t.skins


def schranke():
    """Parkplatzschranke mit Antriebskasten, Baum hochgestellt."""
    b, _ = neu()
    kiste(b, BETON, -2.82, -2.33, -0.2, 0.05, -0.28, 0.28)
    kiste(b, WEISS, -2.74, -2.41, 0.05, 1.02, -0.17, 0.17)
    kiste(b, ROT, -2.745, -2.405, 0.62, 0.74, -0.175, 0.175)
    kiste(b, ANTH, -2.76, -2.39, 1.02, 1.07, -0.19, 0.19)
    kiste(b, ZINK, -2.6, -2.44, 0.8, 1.0, 0.17, 0.24)
    s, c = math.sin(math.radians(84)), math.cos(math.radians(84))
    P = lambda t: (-2.52 + c * t, 0.9 + s * t, 0.26)  # noqa: E731
    rohr(b, ANTH, P(-0.35), P(0.25), r=0.05, seg=8)
    baender(b, P(0.25), P(4.6), 0.036, 9)
    kiste(b, ANTH, 2.28, 2.36, -0.2, 0.86, 0.2, 0.3)
    kiste(b, ANTH, 2.24, 2.4, 0.86, 0.92, 0.18, 0.32)
    rohr(b, ROT, (-2.575, 1.07, 0), (-2.575, 1.15, 0), r=0.045, seg=10)
    return b.t.skins


def fluegel(b, x, s, br, h, mat, n):
    """Offener Torflügel entlang -z an der Angel x: Rahmen, Querholm, Stäbe."""
    rahmen = [(x, 0.12, -0.05), (x, 0.12, -br), (x, h, -br), (x, h, -0.05), (x, 0.12, -0.05)]
    for p, q in zip(rahmen, rahmen[1:]):
        rohr(b, mat, p, q, r=0.026, seg=4)
    rohr(b, mat, (x, h * 0.55, -0.05), (x, h * 0.55, -br), r=0.018, seg=4)
    for k in range(1, n):
        z = -0.05 - (br - 0.05) * k / n
        rohr(b, mat, (x, 0.12, z), (x, h, z), r=0.009, seg=4, caps=False)
    kiste(b, SCHWARZ, x - 0.02, x + 0.02, h * 0.55 - 0.1, h * 0.55 + 0.1, -br + 0.03, -br + 0.12)
    rohr(b, HELL, (x + s * 0.03, h * 0.57, -br + 0.07), (x + s * 0.08, h * 0.57, -br + 0.07), (x + s * 0.08, h * 0.57, -br + 0.2), r=0.008, seg=5)


def tor():
    b, _ = neu()
    for s in (-1, 1):
        kiste(b, GRUEN, s * 2.03 - 0.06, s * 2.03 + 0.06, -0.3, 1.62, -0.06, 0.06)
        kiste(b, ANTH, s * 2.03 - 0.07, s * 2.03 + 0.07, 1.62, 1.65, -0.07, 0.07)
        fluegel(b, s * 2.03, -s, 1.9, 1.48, GRUEN, 14)
        for y in (0.3, 1.3):
            rohr(b, HELL, (s * 2.03, y, -0.09), (s * 2.03, y + 0.1, -0.09), r=0.02, seg=6)
    return b.t.skins


def pforte():
    b, _ = neu()
    for s in (-1, 1):
        kiste(b, GRUEN, s * 0.67 - 0.04, s * 0.67 + 0.04, -0.3, 1.26, -0.04, 0.04)
        kiste(b, ANTH, s * 0.67 - 0.05, s * 0.67 + 0.05, 1.26, 1.285, -0.05, 0.05)
    fluegel(b, 0.67, -1, 1.1, 1.16, GRUEN, 9)
    return b.t.skins


def sperrpfosten():
    """Herausnehmbarer Sperrpfosten: Vierkant in Bodenhülse, rot-weiß, Dreikantschloss."""
    b, _ = neu()
    kiste(b, ANTH, -0.075, 0.075, -0.05, 0.012, -0.075, 0.075)
    for k, (y0, y1) in enumerate(((0.0, 0.2), (0.2, 0.4), (0.4, 0.6), (0.6, 0.8), (0.8, 0.94))):
        kiste(b, WEISS if k % 2 else ROT, -0.035, 0.035, y0, y1, -0.035, 0.035)
    kiste(b, ANTH, -0.038, 0.038, 0.94, 0.955, -0.038, 0.038)
    rohr(b, HELL, (0, 0.1, 0.034), (0, 0.1, 0.045), r=0.014, seg=8)
    return b.t.skins


def betonblock():
    b, _ = neu()
    f = 0.05
    ring = lambda x, z: [(-x + f, -z), (x - f, -z), (x, -z + f), (x, z - f), (x - f, z), (-x + f, z), (-x, z - f), (-x, -z + f)]  # noqa: E731
    rows = [[(px, y, pz) for px, pz in ring(x, z) + ring(x, z)[:1]] for x, z, y in ((0.6, 0.3, -0.1), (0.6, 0.3, 0.53), (0.55, 0.25, 0.6))]
    b.on(BETON).grid(rows, lambda p: (p[0], 0.0, p[2] * 2))
    b.on(BETON).face([(px, 0.6, pz) for px, pz in ring(0.55, 0.25)], (0, 1, 0))
    for x in (-0.3, 0.3):
        rohr(b, ZINK, (x - 0.05, 0.59, 0), (x - 0.05, 0.64, 0), (x + 0.05, 0.64, 0), (x + 0.05, 0.59, 0), r=0.008, seg=5)
    return b.t.skins


def findling():
    b, _ = neu()
    n, m, rows = 12, 6, []
    for j in range(m + 1):
        v = j / m * math.pi * 0.62
        row = []
        for i in range(n + 1):
            u = (i % n) / n * math.tau
            k = 1 + 0.09 * math.sin(3 * u + 1.3 * j) + 0.07 * math.sin(5 * u - 2 * j)
            row.append((0.5 * k * math.sin(v) * math.cos(u), 0.22 + 0.4 * math.cos(v) * (1 + 0.05 * math.sin(2 * u)), 0.42 * k * math.sin(v) * math.sin(u)))
        rows.append(row)
    b.on(STEIN).grid(rows, lambda p: (p[0], p[1] - 0.1, p[2]))
    return b.t.skins


def begrenzer():
    """Höhenbegrenzer: zwei Pfosten, rot-weißer Balken an Ketten."""
    b, _ = neu()
    for s in (-1, 1):
        kiste(b, ZINK, s * 2.03 - 0.05, s * 2.03 + 0.05, -0.3, 2.62, -0.05, 0.05)
    kiste(b, ZINK, -2.08, 2.08, 2.62, 2.72, -0.05, 0.05)
    for s in (-1.5, 1.5):
        rohr(b, ANTH, (s, 2.62, 0), (s, 2.24, 0), r=0.008, seg=4)
    baender(b, (-1.9, 2.18, 0), (1.9, 2.18, 0), 0.06, 10, 10)
    return b.t.skins


def leitpfosten():
    """Leitpfosten (Zeichen 620): weiß, schräge Kappe, schwarzes Band mit Rückstrahler."""
    b, _ = neu()
    q = [(-0.06, 0.05), (0.06, 0.05), (0.045, -0.03), (0.0, -0.055), (-0.045, -0.03)]
    def ring(y0, y1, mat, g=1.0):  # noqa: E306
        for (ax, az), (cx, cz) in zip(q, q[1:] + q[:1]):
            b.on(mat).face([(ax * g, y0, az * g), (cx * g, y0, cz * g), (cx * g, y1, cz * g), (ax * g, y1, az * g)], ((ax + cx), 0, (az + cz)))
    ring(-0.1, 0.72, WEISS)
    ring(0.72, 0.94, SCHWARZ, 1.01)
    ring(0.94, 1.0, WEISS)
    b.on(WEISS).face([(x, 1.0 + (0.03 if z > 0 else 0.0), z) for x, z in q], (0, 1, 0))
    b.on(WEISS).face([(-0.06, 1.0, 0.05), (0.06, 1.0, 0.05), (0.06, 1.03, 0.05), (-0.06, 1.03, 0.05)], (0, 0, 1))
    kiste(b, 0xf0b23a, -0.022, 0.022, 0.74, 0.92, 0.05, 0.056)
    for s in (-1, 1):
        rohr(b, WEISS, (s * 0.02, 0.83 + s * 0.05, -0.05), (s * 0.02, 0.83 + s * 0.05, -0.058), r=0.02, seg=8)
    return b.t.skins


def kreiselbeet():
    """Staudenbeet auf der Mittelinsel: Gräser, Lavendel, Sonnenhut, zwei Steine."""
    b, _ = neu()
    for k in range(26):
        a, r = k * 2.399, 1.12 * math.sqrt((k + 0.5) / 26)
        x, z, h = r * math.cos(a), r * math.sin(a), 0.34 + 0.2 * abs(math.sin(k * 1.9))
        art = k % 4
        if art == 0:  # Ziergras
            for j in range(9):
                w = j / 9 * math.tau
                rohr(b, 'laub#8a9a52', (x, 0, z), (x + 0.07 * math.cos(w), h, z + 0.07 * math.sin(w)), (x + 0.22 * math.cos(w), h * 1.35, z + 0.22 * math.sin(w)), r=0.006, seg=3, caps=False)
        else:
            b.on(('laub#4d6b38', 'laub#5d7a42', 'laub#6b7f5e')[art - 1]).ellipsoid((x, h * 0.4, z), (0.19, h * 0.45, 0.19), 7, 4)
            for j in range(7):
                w, q = j * 2.399 + k, 0.13 * math.sqrt((j + 0.5) / 7)
                p = (x + q * math.cos(w), h * 0.8, z + q * math.sin(w))
                if art == 1:
                    rohr(b, 0x6a559c, p, (p[0], p[1] + 0.13, p[2]), r=0.016, seg=4)
                else:
                    b.on((0xe0b02a, 0xc4553f)[art - 2]).ellipsoid((p[0], p[1] + 0.05, p[2]), (0.035, 0.02, 0.035), 6, 3)
    for x, z, r in ((0.55, -0.35, 0.22), (-0.45, 0.5, 0.17)):
        b.on(STEIN).ellipsoid((x, r * 0.35, z), (r, r * 0.7, r * 0.85), 9, 5)
    return b.t.skins


MODELS = {
    'Umlaufsperre': umlaufsperre, 'Schlagbaum': schlagbaum, 'Schranke-offen': schranke, 'Tor-offen': tor, 'Pforte-offen': pforte, 'Sperrpfosten': sperrpfosten,
    'Betonblock': betonblock, 'Findling': findling, 'Hoehenbegrenzer': begrenzer, 'Leitpfosten-Bonn': leitpfosten, 'Kreiselbeet': kreiselbeet,
}
BAUTEN = MODELS

if __name__ == '__main__':
    W.schreibe(BAUTEN, 'strassenbild.bin')
