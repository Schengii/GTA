"""Auslagen und Rückwände der Bonner Läden als Bildatlas (`src/bonn/auslagen.webp`) für den Wand-Shader (`wallMat` in src/bonn/materials.ts).

Aufruf: blender -b --factory-startup -P scripts/blender/bonn_auslagen.py   (NUR=mode,wbar rendert nur diese Felder, AUS=<Ordner> einzeln, PROBEN=12 grob)

Maße, Rand und Werkzeug wie in `auslagen.py`: oben drei Zeilen mit zwölf Auslagen (durchsichtig, 2,4 m breit, Höhe 0,5 bis 2,9 m, Podest bei 0,78 m),
unten zwei Zeilen mit acht Rückwänden (3,2 m). Welche Ladenart welches Feld zeigt, steht in src/bonn/laden.ts (`AUSLAGE`, `RUECKWAND`).
Vorbilder: Sternstraße, Remigiusstraße, Friedrichstraße, Wenzelgasse (siehe docs/BONN-VORLAGEN.md); Ware und Beschriftung erfunden.
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import auslagen as A  # noqa: E402
from auslagen import CHROM, DUNKEL, HOLZ, HOLZD, MESSING, TAU, WEISS, bildschirm, blatt, bord, brot, buch, buegel, dreh, kasten, korb, kugel, loft, mat, objekt, pflanze, podest, rohr, schild, schuh, strauss, tasche, text, wand  # noqa: E402

GLAS = 0xd4e2e2


def spots(xs, z=2.86, y=-0.1):
    """Kleine Strahler an der Decke."""
    kasten(mat(0x2a2c2f), -0.6, 3.0, y - 0.012, y + 0.012, z + 0.02, z + 0.04, 0)
    for x in xs:
        dreh(mat(0x2a2c2f, 0.4), x, y, [(0.03, z - 0.09), (0.036, z - 0.08), (0.03, z + 0.02)], 16)
        kugel(mat(0xfff0d0, licht=3.0), (x, y, z - 0.092), (0.026, 0.026, 0.008), 14)


def preis(x, y, z, t, b=0.09):
    kasten(mat(WEISS), x - b / 2, x + b / 2, y - 0.004, y, z, z + 0.05, 0.001)
    text(mat(DUNKEL), t, x, y - 0.006, z + 0.026, 0.026)


# ---------------------------------------------------------------- Mode

def puppe(x, y, haut=0xe9e4da, dreh_=0.0, hoch=1.0):
    """Schaufensterpuppe ohne Gesicht, 1,82 m; gibt eine Funktion für Höhen zurück."""
    m = mat(haut, 0.28)
    z = lambda v: 0.78 + v * hoch
    for s in (-1, 1):
        loft(m, [(x + s * 0.075, y - 0.02, z(0.0), 0.035, 0.09), (x + s * 0.075, y, z(0.05), 0.034, 0.045), (x + s * 0.08, y, z(0.28), 0.052, 0.055), (x + s * 0.085, y, z(0.48), 0.05, 0.055), (x + s * 0.085, y, z(0.8), 0.082, 0.085)], 18)
        ell = (x + s * 0.255, y - 0.02 * s, z(1.08))
        loft(m, [(x + s * 0.27, y - 0.09, z(0.8), 0.022, 0.028), (x + s * 0.265, y - 0.05, z(0.93), 0.03, 0.032), (*ell, 0.034, 0.036), (x + s * 0.225, y, z(1.3), 0.042, 0.045), (x + s * 0.185, y, z(1.45), 0.05, 0.05)], 16)
    loft(m, [(x, y, z(0.78), 0.165, 0.11), (x, y, z(0.92), 0.17, 0.11), (x, y, z(1.08), 0.12, 0.09), (x, y, z(1.28), 0.16, 0.11), (x, y, z(1.42), 0.185, 0.09), (x, y, z(1.48), 0.1, 0.07), (x, y, z(1.52), 0.05, 0.05), (x, y, z(1.6), 0.046, 0.048)], 24)
    kugel(m, (x, y - 0.012, z(1.71)), (0.075, 0.092, 0.115), 24)
    return z


def hose(x, y, z, c, weit=1.0):
    m = mat(c, 0.85, koernung=0.2)
    for s in (-1, 1):
        loft(m, [(x + s * 0.08, y, z(0.05), 0.075 * weit, 0.08 * weit), (x + s * 0.083, y, z(0.45), 0.078 * weit, 0.08 * weit), (x + s * 0.085, y, z(0.8), 0.1, 0.1)], 22)
    loft(m, [(x, y, z(0.76), 0.178, 0.12), (x, y, z(0.92), 0.182, 0.122), (x, y, z(1.02), 0.15, 0.108)], 26)


def mantel(x, y, z, c, saum, offen=0.3, hemd=0xe2ddd2, aermel=True):
    """Mantel oder Jacke: hinten geschlossen, vorn offen; Kragen und Ärmel."""
    m, n = mat(c, 0.9, koernung=0.25), 36
    loft(mat(hemd, 0.8, koernung=0.1), [(x, y, z(0.9), 0.172, 0.115), (x, y, z(1.08), 0.135, 0.1), (x, y, z(1.28), 0.168, 0.116), (x, y, z(1.42), 0.18, 0.092), (x, y, z(1.5), 0.075, 0.066)])
    prof = [(saum, 0.235, 0.17), (0.92, 0.2, 0.145), (1.1, 0.17, 0.125), (1.3, 0.195, 0.138), (1.43, 0.215, 0.115), (1.5, 0.12, 0.09)]
    v, f = [], []
    for h, rx, ry in prof:
        o = offen * (1.0 if h < 1.2 else 1.6)
        v += [(x + rx * math.cos(a), y + ry * math.sin(a), z(h)) for a in (-math.pi / 2 + o + (TAU - 2 * o) * j / n for j in range(n + 1))]
    for i in range(len(prof) - 1):
        for j in range(n):
            f.append((i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j))
    objekt('mantel', v, f, m).modifiers.new('d', 'SOLIDIFY').thickness = 0.014
    if aermel:
        for s in (-1, 1):
            loft(m, [(x + s * 0.268, y - 0.075, z(0.85), 0.044, 0.048), (x + s * 0.262, y - 0.02, z(1.08), 0.052, 0.056), (x + s * 0.232, y, z(1.3), 0.06, 0.062), (x + s * 0.18, y, z(1.46), 0.05, 0.06)], 18)
            objekt('kragen', [(x + s * 0.045, y - 0.145, z(1.16)), (x + s * 0.13, y - 0.135, z(1.32)), (x + s * 0.12, y - 0.1, z(1.46)), (x + s * 0.06, y - 0.085, z(1.51))], [(0, 1, 2, 3)], m, False).modifiers.new('d', 'SOLIDIFY').thickness = 0.012
        for q in range(3):
            kugel(mat(0x1c1a18, 0.3), (x + 0.085, y - 0.146, z(0.8 + q * 0.13)), (0.012, 0.006, 0.012), 10)


def schal(x, y, z, c):
    m = mat(c, 0.95, koernung=0.3)
    loft(m, [(x, y, z(1.44), 0.12, 0.1), (x, y, z(1.5), 0.125, 0.105), (x, y, z(1.56), 0.085, 0.08)], 20)
    loft(m, [(x - 0.05, y - 0.165, z(1.02), 0.045, 0.014), (x - 0.045, y - 0.15, z(1.3), 0.042, 0.018), (x - 0.03, y - 0.1, z(1.5), 0.04, 0.03)], 14)


def mode(rnd):
    podest(0xd9d4ca, 0xe9e5dd)
    z = puppe(0.42, 0.02)
    hose(0.42, 0.02, z, 0x2b2f38, 0.95), mantel(0.42, 0.02, z, 0xa9835a, 0.42), schal(0.42, 0.02, z, 0x7a2a30)
    z = puppe(1.18, 0.08, 0x2d2c2b)
    hose(1.18, 0.08, z, 0xb9b2a2, 1.25), mantel(1.18, 0.08, z, 0x3e5247, 0.74, 0.2, 0xe8e2d4)
    z = puppe(1.94, 0.0)
    m = mat(0x5a2436, 0.8, koernung=0.15)
    loft(m, [(1.94, 0, z(0.42), 0.25, 0.2), (1.94, 0, z(0.75), 0.21, 0.15), (1.94, 0, z(1.06), 0.133, 0.102), (1.94, 0, z(1.28), 0.172, 0.12), (1.94, 0, z(1.42), 0.186, 0.094), (1.94, 0, z(1.47), 0.12, 0.08)])
    kasten(mat(0x1c1a18, 0.3), 1.8, 2.08, -0.115, -0.1, z(1.05), z(1.09), 0.004)
    for x, h, w in ((0.8, 0.28, 0.15), (1.56, 0.4, 0.15)):
        kasten(mat(WEISS, 0.5), x - w, x + w, -0.26, 0.04, 0.78, 0.78 + h, 0.003)
    tasche(0.8, -0.1, 1.06, 0x3a2a22, 0.26, 0.18)
    for s in (-1, 1):
        schuh(1.56 + s * 0.02, -0.11 + s * 0.06, 1.18, 0x2a2220)
    preis(0.8, -0.35, 0.79, '89,-'), preis(1.56, -0.35, 0.79, '129,-'), preis(2.2, -0.35, 0.79, '159,-')
    spots((0.3, 0.9, 1.5, 2.1))


def schuhe(rnd):
    podest(0xc9b799, 0xded2ba)
    toene = (0x2a2220, 0x6e4426, 0x8a2f2c, 0x1f2a3a, 0xc9b79a, 0x4a4a46, 0xa8632e)
    for k, (z, y) in enumerate(((0.785, -0.28), (1.06, -0.04), (1.34, 0.14), (1.62, 0.26))):
        if k:
            kasten(mat(GLAS, 0.1), 0.06, 2.34, y - 0.12, y + 0.14, z - 0.012, z, 0.002)
            for x in (0.1, 1.2, 2.3):
                rohr(mat(CHROM, 0.25, 1.0), [(x, y + 0.1, 0.78), (x, y + 0.1, z)], 0.009)
        for q in range(7):
            x, c = 0.24 + q * 0.32, toene[(q * 3 + k * 2) % 7]
            if (q + k) % 5 == 3:
                tasche(x, y, z, c, 0.24, 0.16)
                continue
            for s in (-1, 1):
                schuh(x + s * 0.025, y + s * 0.055, z, c)
            if (q + k) % 3 == 0:  # Stiefelschaft
                for s in (-1, 1):
                    loft(mat(c, 0.35), [(x + 0.07 + s * 0.025, y + s * 0.055, z + 0.08, 0.042, 0.036), (x + 0.07 + s * 0.025, y + s * 0.055, z + 0.24, 0.05, 0.042)], 16)
            if k < 2:
                preis(x, y - 0.105, z, ('49,-', '79,-', '119,-', '65,-')[(q + k) % 4], 0.075)
    kasten(mat(0x8a2f2c, 0.6), 0.86, 1.54, 0.3, 0.31, 2.16, 2.5, 0.003), text(mat(WEISS), 'NEUE SAISON', 1.2, 0.29, 2.33, 0.066, 0.002)
    for x in (0.9, 1.5):
        rohr(mat(CHROM), [(x, 0.3, 2.5), (x, 0.3, 2.9)], 0.002)
    spots((0.35, 0.95, 1.55, 2.15))


# ---------------------------------------------------------------- Bäckerei und Café

def torte(x, y, z, r, guss, oben):
    dreh(mat(0xe9e6de, 0.2), x, y, [(0.06, z), (0.02, z + 0.02), (0.018, z + 0.1), (r + 0.03, z + 0.115), (r + 0.03, z + 0.125)], 30)
    dreh(mat(guss, 0.5, koernung=0.1), x, y, [(r, z + 0.125), (r, z + 0.2), (r - 0.012, z + 0.21)], 34)
    for k in range(10):
        a = k / 10 * TAU
        kugel(mat(oben, 0.3), (x + (r - 0.035) * math.cos(a), y + (r - 0.035) * math.sin(a), z + 0.222), 0.019, 12)


def brotauslage(rnd):
    podest(0x9a7448, HOLZ)
    kasten(mat(GLAS, 0.1), 0.05, 2.35, -0.12, 0.2, 1.12, 1.132, 0.002)
    for x in (0.08, 1.2, 2.32):
        rohr(mat(MESSING, 0.3, 1.0), [(x, -0.08, 0.78), (x, -0.08, 1.12)], 0.009)
    for q in range(5):  # unten Bleche mit Teilchen
        x = 0.26 + q * 0.47
        kasten(mat(0x3a3a3c, 0.4, 0.6), x - 0.21, x + 0.21, -0.36, -0.08, 0.785, 0.8, 0.003)
        for a in range(4):
            for t in range(3):
                p = (x - 0.15 + a * 0.1, -0.31 + t * 0.09, 0.81)
                if q % 3 == 0:
                    brot(rnd, *p, 'semmel')
                elif q % 3 == 1:  # Berliner
                    kugel(mat(0xb97332, 0.6, koernung=0.4), (p[0], p[1], 0.835), (0.045, 0.04, 0.034), 16), kugel(mat(0xf4efe6, 0.9), (p[0], p[1], 0.846), (0.036, 0.032, 0.028), 14)
                else:  # Hörnchen
                    rohr(mat(0xb06a2c, 0.5, koernung=0.4), [(p[0] - 0.04, p[1] - 0.025, 0.815), (p[0] - 0.02, p[1], 0.825), (p[0] + 0.02, p[1], 0.825), (p[0] + 0.04, p[1] - 0.025, 0.815)], 0.019)
        schild(x, -0.37, 0.785, ('0,45', '1,60', '1,40', '0,55', '1,75')[q], 0.12)
    torte(0.36, 0.03, 1.132, 0.14, 0x5a2f1c, 0xa82a2a), torte(0.82, 0.03, 1.132, 0.13, 0xf0e8da, 0xc23a4a)
    for q in range(3):
        korb(1.32 + q * 0.42, 0.04, 1.132, 0.38, 0.26, 0.11)
        for a in range(2 if q % 2 else 3):
            brot(rnd, 1.32 + q * 0.42 + (a - (0.5 if q % 2 else 1)) * (0.17 if q % 2 else 0.12), 0.02 + a * 0.02, 1.23, 'laib' if q % 2 else 'rund')
    for q in range(7):  # Brezeln an der Stange
        brot(rnd, 0.3 + q * 0.3, 0.2, 1.86, 'brezel')
    rohr(mat(MESSING, 0.3, 1.0), [(-0.6, 0.18, 1.99), (3.0, 0.18, 1.99)], 0.008)
    spots((0.35, 0.95, 1.55, 2.15))


def stuhl(x, y, c, s=1):
    """Kaffeehausstuhl von der Seite gesehen, Sitz bei 0,46 m über dem Raumboden (0 = Boden)."""
    m = mat(c, 0.35)
    dreh(m, x, y, [(0.19, 0.44), (0.2, 0.455), (0.19, 0.47)], 28)
    for a, b in ((-0.14, -0.12), (0.14, -0.12), (-0.14, 0.12), (0.14, 0.12)):
        rohr(m, [(x + a * 0.8, y + b * 0.8, 0.44), (x + a * 1.15, y + b * 1.15, 0.0)], 0.013)
    rohr(m, [(x + s * 0.17, y - 0.13, 0.45), (x + s * 0.2, y - 0.14, 0.72), (x + s * 0.215, y - 0.08, 0.88), (x + s * 0.215, y + 0.08, 0.88), (x + s * 0.2, y + 0.14, 0.72), (x + s * 0.17, y + 0.13, 0.45)], 0.013)
    rohr(m, [(x + s * 0.18, y - 0.06, 0.46), (x + s * 0.2, y - 0.05, 0.78), (x + s * 0.2, y + 0.05, 0.78), (x + s * 0.18, y + 0.06, 0.46)], 0.009)


def haengelampe(x, z, c, y=0.0):
    rohr(mat(DUNKEL), [(x, y, 2.95), (x, y, z + 0.16)], 0.004)
    dreh(mat(c, 0.35), x, y, [(0.15, z), (0.13, z + 0.06), (0.05, z + 0.13), (0.025, z + 0.17)], 30)
    kugel(mat(0xffe2a8, licht=4.0), (x, y, z + 0.02), (0.05, 0.05, 0.04), 16)


def gast(rnd):
    """Gedeckte Tische am Fenster, darüber Lampen (Gasthaus, Hotel)."""
    for x in (0.6, 1.8):
        dreh(mat(0xeeeae0, 0.9), x, 0, [(0.4, 0.55), (0.375, 0.74), (0.37, 0.755)], 40)
        rohr(mat(HOLZD), [(x, 0, 0.5), (x, 0, 0.7)], 0.03)
        for s in (-1, 1):
            stuhl(x + s * 0.52, 0.02, HOLZD, s)
            dreh(mat(0xf6f4ee, 0.2), x + s * 0.2, -0.08, [(0.06, 0.757), (0.105, 0.768), (0.11, 0.77)], 28)
            g = mat(0xdfe8e8, 0.05)
            dreh(g, x + s * 0.13, 0.1, [(0.032, 0.757), (0.006, 0.762), (0.005, 0.83), (0.034, 0.87), (0.03, 0.93)], 18)
        dreh(mat(0x24402c, 0.15), x + 0.02, 0.1, [(0.036, 0.757), (0.037, 0.93), (0.014, 0.99), (0.014, 1.05)], 18)
        kugel(mat(0xffd890, licht=5.0), (x - 0.06, -0.06, 0.85), (0.01, 0.01, 0.022), 10), dreh(mat(0xf2ead8, 0.5), x - 0.06, -0.06, [(0.018, 0.757), (0.016, 0.83)], 14)
        haengelampe(x, 1.72, 0x8a5a2a)
    pflanze(rnd, 1.2, 0.3, 0.62, 0x6a4a34, 26, 0.6, 0.22, 0.035)


def cafe(rnd):
    podest(0x5a3d28, 0x7a5638)
    for q, (x, r, g, o) in enumerate(((0.36, 0.15, 0x4a2616, 0xd8b45a), (0.9, 0.13, 0xf2e6cf, 0xb52a36), (1.44, 0.14, 0xd98a4a, 0x7a3a1c))):
        torte(x, -0.12, 0.78 + (0.14 if q == 1 else 0), r, g, o)
        if q == 1:
            kasten(mat(WEISS, 0.4), x - 0.16, x + 0.16, -0.28, 0.04, 0.78, 0.92, 0.004)
    for q in range(4):  # Kaffeetüten
        x = 1.78 + q * 0.13
        kasten(mat((0x2b2b2d, 0xa8582a, 0x34504a, 0xc9b48a)[q], 0.6), x - 0.055, x + 0.055, -0.1, -0.02, 0.78, 1.0, 0.012), kasten(mat(WEISS), x - 0.035, x + 0.035, -0.104, -0.1, 0.84, 0.92, 0)
    for q in range(5):  # Tassen
        x = 1.72 + q * 0.12
        dreh(mat(WEISS, 0.2), x, -0.32, [(0.045, 0.78), (0.047, 0.786), (0.02, 0.79), (0.036, 0.84), (0.038, 0.842)], 20)
    kasten(mat(0x26332c, 0.9), 0.62, 1.14, 0.2, 0.23, 1.5, 2.2, 0.005)
    for e in (0.62, 1.14):
        kasten(mat(HOLZ), e - 0.018, e + 0.018, 0.19, 0.235, 1.48, 2.22, 0.003)
    for q, t in enumerate(('KAFFEE', 'KUCHEN', 'WAFFELN', 'FRÜHSTÜCK')):
        text(mat(0xeae4d2), t, 0.88, 0.196, 2.08 - q * 0.15, 0.054)
    for x in (0.4, 1.4, 2.1):
        haengelampe(x, 2.3, 0x2f4a48)
    pflanze(rnd, 2.2, 0.12, 0.78, 0xd8d0c0, 24, 0.5, 0.2, 0.03, (0x6a8f3c, 0x86a850, 0x49702c))


# ---------------------------------------------------------------- Schmuck, Brillen

def schmuck(rnd):
    podest(0x2a2634, 0x3a3546)
    samt, samt2 = mat(0x1e2a4a, 0.95), mat(0xe8e2d6, 0.9)
    gold = mat(0xd9a93c, 0.15, 1.0)
    silber = mat(0xdfe3e6, 0.12, 1.0)
    for q in range(5):  # Büsten mit Ketten
        x, m, k = 0.26 + q * 0.47, samt if q % 2 else samt2, gold if q % 2 else silber
        loft(m, [(x, 0.06, 0.78, 0.09, 0.05), (x, 0.06, 0.95, 0.105, 0.05), (x, 0.06, 1.08, 0.115, 0.045), (x, 0.06, 1.14, 0.05, 0.035), (x, 0.06, 1.26, 0.032, 0.028)], 24)
        for g in range(17):
            a = (g / 16 - 0.5) * 2.7
            kugel(k, (x + 0.07 * math.sin(a), 0.01 - 0.012 * math.cos(a), 1.12 - 0.085 * math.cos(a)), 0.0075, 10)
        kugel(mat((0xb0203a, 0x2a5aa8, 0x1f8a5a)[q % 3], 0.05), (x, -0.005, 1.02), (0.014, 0.008, 0.018), 14)
    for q in range(6):  # Tabletts mit Ringen und Uhren
        x = 0.22 + q * 0.39
        ob = kasten(samt if q % 2 == 0 else samt2, x - 0.16, x + 0.16, -0.37, -0.13, 0.785, 0.815, 0.004)
        ob.rotation_euler = (0.18, 0, 0)
        for a in range(5):
            for t in range(3):
                p = (x - 0.12 + a * 0.06, -0.33 + t * 0.075, 0.825 + t * 0.014)
                if q % 2:
                    kugel(silber, p, (0.02, 0.018, 0.008), 14), kugel(mat(0xf2f0ea), (p[0], p[1], p[2] + 0.004), (0.016, 0.014, 0.006), 12), kasten(mat(0x3a2418), p[0] - 0.008, p[0] + 0.008, p[1] - 0.034, p[1] + 0.034, p[2] - 0.004, p[2] + 0.001, 0)
                else:
                    kugel(gold, p, (0.013, 0.012, 0.012), 12), kugel(mat(0xeef6ff, 0.02), (p[0], p[1], p[2] + 0.012), 0.006, 8)
        preis(x, -0.4, 0.782, ('240,-', '1.150,-', '89,-')[q % 3], 0.08)
    kasten(mat(GLAS, 0.1), 0.05, 2.35, 0.1, 0.34, 1.5, 1.512, 0.002)
    for q in range(4):  # Wanduhren und Dosen
        x = 0.36 + q * 0.56
        kasten(mat(HOLZD, 0.3), x - 0.12, x + 0.12, 0.2, 0.3, 1.512, 1.86, 0.01), kugel(mat(0xf4f0e4, 0.4), (x, 0.198, 1.72), (0.085, 0.006, 0.085), 28), kugel(gold, (x, 0.2, 1.58), (0.03, 0.006, 0.03), 16)
        rohr(mat(DUNKEL), [(x, 0.19, 1.72), (x + 0.03, 0.19, 1.77)], 0.003), rohr(mat(DUNKEL), [(x, 0.19, 1.72), (x - 0.055, 0.19, 1.735)], 0.002)
    spots((0.2, 0.6, 1.0, 1.4, 1.8, 2.2))


def brille(x, y, z, c, glas=0xbfd0d4):
    m = mat(c, 0.25)
    for s in (-1, 1):
        rohr(m, [(x + s * 0.034 + 0.026 * math.cos(a), y, z + 0.021 * math.sin(a)) for a in [k / 16 * TAU for k in range(17)]], 0.0036)
        kugel(mat(glas, 0.05), (x + s * 0.034, y + 0.002, z), (0.024, 0.002, 0.019), 14)
        rohr(m, [(x + s * 0.06, y, z + 0.008), (x + s * 0.064, y + 0.1, z + 0.006)], 0.0028)
    rohr(m, [(x - 0.009, y, z + 0.006), (x, y, z + 0.01), (x + 0.009, y, z + 0.006)], 0.003)


def brillen(rnd):
    podest(0xe6e8e6, 0xf2f2ee)
    toene = (0x23201e, 0x7a4a24, 0x2a3f6a, 0x8a2430, 0xb8a27a, 0x4a4f54)
    for k in range(5):  # beleuchtete Glasböden
        z = 0.9 + k * 0.2
        kasten(mat(GLAS, 0.1), 0.1, 1.5, -0.02, 0.16, z - 0.012, z, 0.002)
        kasten(mat(0xfff4dc, licht=0.9), 0.1, 1.5, 0.14, 0.15, z - 0.02, z - 0.012, 0)
        for q in range(8):
            brille(0.2 + q * 0.17, 0.0, z + 0.03, toene[(q * 5 + k) % 6], 0x5a5048 if (q + k) % 4 == 0 else 0xbfd0d4)
    for x in (0.1, 1.5):
        rohr(mat(CHROM, 0.25, 1.0), [(x, 0.08, 0.78), (x, 0.08, 1.95)], 0.009)
    kasten(mat(0xf4f2ec, 0.6), 1.68, 2.26, 0.12, 0.14, 1.1, 2.3, 0.003)  # Plakat: große Brille
    for s in (-1, 1):
        rohr(mat(0x23201e, 0.3), [(1.97 + s * 0.12 + 0.092 * math.cos(a), 0.11, 1.78 + 0.08 * math.sin(a)) for a in [k / 28 * TAU for k in range(29)]], 0.013)
    rohr(mat(0x23201e, 0.3), [(1.942, 0.11, 1.8), (1.97, 0.11, 1.815), (1.998, 0.11, 1.8)], 0.011)
    text(mat(0x2a5a6a), 'SEHTEST', 1.97, 0.115, 1.48, 0.085, 0.002), text(mat(0x6a6a66), 'ohne Termin', 1.97, 0.115, 1.34, 0.05)
    for q in range(4):
        x = 1.74 + q * 0.15
        dreh(mat(WEISS, 0.3), x, -0.22, [(0.04, 0.78), (0.012, 0.8), (0.012, 0.9), (0.02, 0.91)], 16), brille(x, -0.24, 0.93, toene[(q * 2 + 1) % 6])
    spots((0.3, 0.8, 1.3, 1.9))


# ---------------------------------------------------------------- Bücher, Blumen, Haushalt, Technik, Praxis

EINBAND = (0x7c2a26, 0x24506c, 0xc99a3e, 0x386244, 0xe0d8c4, 0x58406e, 0xc0562a, 0x20242c, 0x7fa0a8, 0xd9c7b2)


def stehbuch(rnd, x, y, z, b=0.15, h=0.22):
    """Aufgestelltes Buch mit erfundenem Umschlag: Farbfläche, Motiv, zwei Zeilen."""
    c, d = rnd.sample(EINBAND, 2)
    kasten(mat(c, 0.5), x - b / 2, x + b / 2, y, y + 0.028, z, z + h, 0.002)
    art = rnd.randrange(3)
    if art == 0:
        kugel(mat(d, 0.5), (x, y - 0.001, z + h * 0.42), (b * 0.27, 0.002, b * 0.27), 20)
    elif art == 1:
        kasten(mat(d, 0.5), x - b * 0.5, x + b * 0.5, y - 0.002, y, z + h * 0.1, z + h * 0.48, 0)
    else:
        objekt('keil', [(x - b * 0.4, y - 0.002, z + h * 0.1), (x + b * 0.4, y - 0.002, z + h * 0.1), (x + b * 0.1, y - 0.002, z + h * 0.6)], [(0, 1, 2)], mat(d, 0.5), False)
    hell = WEISS if c not in (0xe0d8c4, 0xd9c7b2, 0xc99a3e) else 0x2a2622
    for q, (w, zz) in enumerate(((0.36, 0.84), (0.28, 0.74))):
        kasten(mat(hell), x - b * w, x + b * w, y - 0.002, y, z + h * zz, z + h * (zz + (0.055 if q == 0 else 0.03)), 0)


def buecher(rnd):
    podest(0x7a5a3a, 0x8f6c48)
    for k, (z, y) in enumerate(((0.79, -0.32), (0.98, -0.12), (1.22, 0.08), (1.46, 0.24))):
        if k:
            kasten(mat(HOLZ, koernung=0.4), 0.04, 2.36, y - 0.09, y + 0.12, 0.78, z, 0.003)
        for q in range(11):
            x = 0.16 + q * 0.21 + (k % 2) * 0.03
            if x > 2.32:
                continue
            if rnd.random() < 0.2:
                for t in range(rnd.randrange(2, 5)):
                    buch(x - 0.08, y - 0.05, z + t * 0.031, 0.16, 0.14, 0.029, rnd.choice(EINBAND), True)
            else:
                stehbuch(rnd, x, y, z, rnd.uniform(0.13, 0.17), rnd.uniform(0.19, 0.25))
    for x, t in ((0.62, 'NEU'), (1.8, 'LESUNG')):
        kasten(mat(0xf0ebdc, 0.7), x - 0.2, x + 0.2, 0.3, 0.31, 1.95, 2.45, 0.002), text(mat(0x7c2a26), t, x, 0.295, 2.33, 0.062, 0.002)
        for q in range(5):
            kasten(mat(0x8a8a86), x - 0.14, x + 0.14 - 0.03 * (q % 3), 0.297, 0.3, 2.2 - q * 0.04, 2.21 - q * 0.04, 0)
        for s in (-1, 1):
            rohr(mat(CHROM), [(x + s * 0.17, 0.3, 2.45), (x + s * 0.17, 0.3, 2.9)], 0.0015)
    spots((0.3, 0.9, 1.5, 2.1))


def blumen(rnd):
    podest(0x5a6a58, 0x6e7a68)
    bunt = ((0xc8283a, 0xe0566a), (0xf0b820, 0xf5d46a), (0xf4f0ea, 0xf0d6dc), (0xb04a9a, 0xd890c8), (0xe8762a, 0xf0a860), (0x6a5ab0, 0x9a8ad0))
    for k, (z, y) in enumerate(((0.78, -0.28), (1.06, -0.02), (1.38, 0.2))):
        if k:
            kasten(mat(HOLZD, koernung=0.4), 0.02, 2.38, y - 0.14, y + 0.14, z - 0.03, z, 0.003)
        for q in range(7):
            x, f = 0.2 + q * 0.33, bunt[(q + k * 2) % 6]
            dreh(mat((0x9aa4a6, 0x7a8486, 0x8a8f86)[q % 3], 0.35, 0.6), x, y, [(0.075, z), (0.1, z + 0.2), (0.104, z + 0.205)], 24)
            for t in range(15):
                a, r = t * 2.4, 0.13 * math.sqrt((t + 0.5) / 15)
                p = (x + r * math.cos(a), y + r * 0.8 * math.sin(a), z + 0.36 - 1.6 * r * r + rnd.uniform(-0.03, 0.04))
                rohr(mat(0x4a7030), [(x + r * 0.3 * math.cos(a), y, z + 0.18), p], 0.004)
                c = mat(rnd.choice(f), 0.7)
                kugel(c, p, (0.03, 0.028, 0.026), 12)
                for g in range(5):
                    kugel(c, (p[0] + 0.022 * math.cos(g / 5 * TAU), p[1] - 0.012, p[2] + 0.02 * math.sin(g / 5 * TAU)), (0.017, 0.012, 0.017), 8)
                if t % 3 == 0:
                    blatt(mat(0x4a7a34), (x, y, z + 0.2), (x + 0.16 * math.cos(a), y + 0.1 * math.sin(a), z + 0.28), 0.024)
    for x in (0.55, 1.75):
        dreh(mat(0xa8805a, 0.8, koernung=0.3), x, 0.1, [(0.06, 2.2), (0.1, 2.32), (0.105, 2.33)], 22)
        for t in range(22):
            a = t * 2.4
            blatt(mat(rnd.choice((0x3d6a2c, 0x557f34))), (x, 0.1, 2.33), (x + 0.24 * math.cos(a), 0.1 + 0.15 * math.sin(a), 2.12 - 0.018 * t), 0.022, 0.1)
        for s in (-1, 1):
            rohr(mat(0x6a5a40), [(x + s * 0.1, 0.1, 2.33), (x, 0.1, 2.9)], 0.003)


def haus(rnd):
    """Geschenke, Geschirr, Kissen, Kerzen, Spielzeug."""
    podest(0xb89a72, 0xcdb28c)
    for a, z in ((0.1, 1.2), (0.1, 1.6), (1.3, 1.34), (1.3, 1.76)):
        kasten(mat(HOLZ, koernung=0.4), a, a + 1.0, -0.02, 0.26, z - 0.025, z, 0.003)
    for a, h in ((0.1, 1.6), (1.3, 1.76)):
        for x in (a + 0.02, a + 0.98):
            kasten(mat(HOLZD), x - 0.014, x + 0.014, 0.0, 0.24, 0.78, h, 0.002)
    toene = (0x3f6a78, 0xc9743a, 0xe8e2d4, 0x7a8f6a, 0x9a3a3a, 0xd9b45a)

    def ding(x, y, z, k):
        c = toene[(k * 5 + int(x * 7)) % 6]
        if k % 6 == 0:  # Vase
            dreh(mat(c, 0.25), x, y, [(0.04, z), (0.075, z + 0.08), (0.05, z + 0.18), (0.025, z + 0.22), (0.035, z + 0.25)], 26)
        elif k % 6 == 1:  # Teller auf Ständer
            kugel(mat(c, 0.2), (x, y, z + 0.11), (0.11, 0.016, 0.11), 28), kugel(mat(WEISS, 0.2), (x, y - 0.008, z + 0.11), (0.075, 0.012, 0.075), 26)
        elif k % 6 == 2:  # Windlicht
            dreh(mat(0xcfdada, 0.1), x, y, [(0.05, z), (0.055, z + 0.16)], 24), kugel(mat(0xffd890, licht=2.5), (x, y - 0.05, z + 0.09), (0.018, 0.01, 0.035), 12)
        elif k % 6 == 3:  # Schachtel mit Schleife
            kasten(mat(c, 0.6), x - 0.08, x + 0.08, y - 0.07, y + 0.07, z, z + 0.12, 0.003), kasten(mat(WEISS, 0.4), x - 0.012, x + 0.012, y - 0.073, y + 0.073, z, z + 0.123, 0), kugel(mat(WEISS, 0.4), (x, y, z + 0.13), (0.035, 0.02, 0.016), 12)
        elif k % 6 == 4:  # Kanne
            dreh(mat(c, 0.3), x, y, [(0.05, z), (0.075, z + 0.06), (0.06, z + 0.13), (0.03, z + 0.15), (0.008, z + 0.17)], 24), rohr(mat(c, 0.3), [(x + 0.06, y, z + 0.05), (x + 0.11, y, z + 0.12)], 0.012)
        else:  # Becher
            for q in range(3):
                dreh(mat(toene[(k + q) % 6], 0.3), x - 0.08 + q * 0.08, y, [(0.032, z), (0.034, z + 0.085)], 18)

    k = 0
    for a, zs in ((0.1, (1.2, 1.6)), (1.3, (1.34, 1.76))):
        for z in (0.78, *zs):
            for q in range(4):
                ding(a + 0.14 + q * 0.24, 0.1, z, k)
                k += 1
    for x, c in ((0.36, 0xb8483a), (0.74, 0x3f6a78), (1.62, 0xd9b45a), (2.0, 0x7a8f6a)):  # Kissen vorn
        ob = kasten(mat(c, 0.95, koernung=0.25), x - 0.16, x + 0.16, -0.36, -0.26, 0.79, 1.08, 0.05)
        ob.rotation_euler = (-0.25, 0, 0)
    preis(0.55, -0.43, 0.782, '19,90'), preis(1.8, -0.43, 0.782, '12,50')
    for x in (0.4, 1.2, 2.0):  # Laternen und Sterne von oben
        rohr(mat(DUNKEL), [(x, 0, 2.95), (x, 0, 2.5)], 0.003)
        kugel(mat(0xffe0a0, licht=1.2), (x, 0, 2.4), (0.1, 0.1, 0.1 if x != 1.2 else 0.13), 22)


def technik(rnd):
    podest(0x33373c, 0x45494e)
    bilder = ((0x8fc0dd, 0x4c7a86, 0x2f5a34), (0xe8a878, 0x9a5a4a, 0x4a2c30), (0x6a90c8, 0x3a5a8a, 0x1c2c4a))
    bildschirm(0.62, 0.12, 1.5, 0.96, 0.56, bilder[0]), bildschirm(1.78, 0.12, 1.5, 0.96, 0.56, bilder[1])
    kasten(mat(0xe6e6e2, 0.4), 0.06, 1.16, 0.0, 0.3, 0.78, 1.4, 0.004), kasten(mat(0xe6e6e2, 0.4), 1.24, 2.34, 0.0, 0.3, 0.78, 1.4, 0.004)
    for q in range(9):  # Telefone auf Haltern
        x = 0.2 + q * 0.25
        kasten(mat(CHROM, 0.3, 1.0), x - 0.014, x + 0.014, -0.28, -0.25, 0.78, 0.84, 0.002)
        kasten(mat(0x101216, 0.2), x - 0.04, x + 0.04, -0.31, -0.3, 0.82, 0.99, 0.007), kasten(mat((0x3a78b8, 0xc0527a, 0x48a070, 0xe0a030)[q % 4], 0.3, licht=0.6), x - 0.034, x + 0.034, -0.313, -0.31, 0.83, 0.98, 0)
        preis(x, -0.38, 0.782, ('199,-', '349,-', '89,-')[q % 3], 0.08)
    for q in range(6):  # Kopfhörer, Kameras, Lautsprecher davor
        x = 0.2 + q * 0.4
        if q % 3 == 0:
            rohr(mat(0x1c1e22, 0.4), [(x + 0.07 * math.cos(a), -0.08, 1.14 + 0.09 * math.sin(a)) for a in [k / 12 * math.pi for k in range(13)]], 0.01)
            for s in (-1, 1):
                kugel(mat(0x1c1e22, 0.6), (x + s * 0.07, -0.08, 1.12), (0.022, 0.04, 0.045), 16)
        elif q % 3 == 1:
            kasten(mat(0x26292e, 0.4), x - 0.09, x + 0.09, -0.12, -0.04, 1.02, 1.14, 0.014), kugel(mat(0x0f1114, 0.1), (x, -0.13, 1.075), (0.045, 0.04, 0.045), 22), kugel(mat(0x4a5a7a, 0.05), (x, -0.165, 1.075), (0.026, 0.008, 0.026), 18)
        else:
            kasten(mat(0x3a302a, 0.5), x - 0.07, x + 0.07, -0.12, 0.0, 1.0, 1.28, 0.006), kugel(mat(0x101112, 0.5), (x, -0.12, 1.08), (0.05, 0.012, 0.05), 22), kugel(mat(0x101112, 0.5), (x, -0.12, 1.2), (0.028, 0.01, 0.028), 18)
    kasten(mat(0xffffff, licht=0.7), -0.6, 3.0, 0.05, 0.07, 2.62, 2.66, 0)


def praxis(rnd):
    """Fenster mit Sichtschutzfolie, Orchideen und Aufstellern (Praxis, Apotheke, Friseur, Bank)."""
    podest(0xdfe3e0, 0xeef0ec)
    for q in range(12):  # halbhohe Lamellen
        kasten(mat(0xf2f3f0, 0.8), q * 0.2 + 0.006, q * 0.2 + 0.194, 0.24, 0.25, 0.78, 1.72, 0)
    for x in (0.28, 1.26):  # Orchideen
        dreh(mat(WEISS, 0.3), x, -0.1, [(0.06, 0.78), (0.085, 0.92), (0.09, 0.925)], 24)
        for t in range(6):
            a = t * 1.05
            blatt(mat(0x3d6a2c, 0.4), (x, -0.1, 0.92), (x + 0.17 * math.cos(a), -0.1 + 0.08 * math.sin(a), 0.97), 0.03, 0.2)
        for s in (-1, 1):
            pts = [(x, -0.1, 0.92), (x + s * 0.03, -0.1, 1.2), (x + s * 0.12, -0.12, 1.36), (x + s * 0.24, -0.14, 1.36)]
            rohr(mat(0x5a7a3a), pts, 0.005)
            for t in range(5):
                p = (x + s * (0.08 + t * 0.045), -0.15, 1.34 + 0.02 * math.sin(t) - t * 0.008)
                for g in range(5):
                    kugel(mat(0xf2e6f0 if x < 1 else 0xd89ac0, 0.6), (p[0] + 0.022 * math.cos(g / 5 * TAU), p[1], p[2] + 0.022 * math.sin(g / 5 * TAU)), (0.017, 0.006, 0.017), 10)
                kugel(mat(0xb0407a), (p[0], p[1] - 0.006, p[2]), 0.007, 8)
    for x, c, t in ((0.76, 0x2f7a74, 'BERATUNG'), (1.84, 0x9a4a5a, 'VORSORGE')):
        kasten(mat(0xf6f5f0, 0.6), x - 0.21, x + 0.21, 0.0, 0.015, 0.79, 1.39, 0.002), kasten(mat(c, 0.6), x - 0.21, x + 0.21, -0.002, 0.0, 1.06, 1.39, 0), text(mat(c), t, x, -0.003, 0.98, 0.049, 0.002)
        kugel(mat(WEISS, 0.6), (x, -0.004, 1.23), (0.09, 0.002, 0.09), 28)
        for q in range(3):
            kasten(mat(0x9a9a96), x - 0.15, x + 0.15 - q * 0.05, -0.002, 0.0, 0.9 - q * 0.035, 0.908 - q * 0.035, 0)
    for q in range(6):
        x = 1.42 + (q % 3) * 0.075
        dreh(mat((0xdfe8e4, 0x2f7a74, 0xe8dcc8)[q % 3], 0.3), x, -0.3 + 0.1 * (q // 3), [(0.028, 0.78), (0.03, 0.9), (0.014, 0.92), (0.014, 0.95)], 18)
    pflanze(rnd, 2.2, 0.06, 0.78, 0x8a8f8c, 24, 0.62, 0.2, 0.04)


# ---------------------------------------------------------------- Rückwände (3,2 × 3,2 m)

def regal_mode(rnd):
    wand(0xe2dcd2, 0xf0eae0, 0xb39a7c)
    toene = (0x2a2d33, 0xa9835a, 0x5a2436, 0xe6e0d6, 0x3e5247, 0x6f7f92, 0xc9b79a, 0x7a3a2c)
    for a in (0.1, 1.7):  # Wandfelder mit Licht, Stangen und Fächern
        kasten(mat(0xcabda8, 0.7, koernung=0.2), a, a + 1.4, 0.44, 0.5, 0.12, 2.5, 0.004), kasten(mat(0xfff2d8, licht=1.6), a + 0.02, a + 1.38, 0.3, 0.42, 2.46, 2.48, 0)
        rohr(mat(0x2a2c2f, 0.4), [(a + 0.04, 0.26, 1.72), (a + 1.36, 0.26, 1.72)], 0.012)
        for q in range(18):
            c = toene[(q // 3 + (2 if a > 1 else 0)) % 8]
            A.buegel(rnd, a + 0.1 + q * 0.071, 1.72, c, (q // 3) % 2)
        for z in (1.98, 2.24):
            kasten(mat(HOLZ, koernung=0.3), a, a + 1.4, 0.14, 0.5, z - 0.03, z, 0.003)
            for q in range(5):
                for t in range(3):
                    kasten(mat(toene[(q * 3 + t + int(z * 10)) % 8], 0.95), a + 0.05 + q * 0.27, a + 0.27 + q * 0.27, 0.18, 0.44, z + t * 0.045, z + 0.042 + t * 0.045, 0.014)
        for q in range(4):
            for s in (-1, 1):
                schuh(a + 0.2 + q * 0.33 + s * 0.02, 0.14 + s * 0.06, 0.0, toene[(q * 3) % 8])
    kasten(mat(0xb8c8d0, 0.1, 0.7), 1.52, 1.68, 0.46, 0.49, 0.2, 2.4, 0)


def regal_waren(rnd):
    """Supermarkt- und Kioskregal mit Kühlschrank."""
    wand(0xe6e4dc, 0x6a6e70, 0xb9b6ac)
    zs = (0.22, 0.58, 0.94, 1.3, 1.66)
    bord(0.06, 2.3, zs, 0xd8d8d4, 0.34)
    for k, z in enumerate(zs):
        x = 0.1
        while x < 2.12:
            c, art = rnd.choice((0xc23a2c, 0x2f6fae, 0xe2b23a, 0x3f8a4a, 0xe8e2d4, 0x8a3f7a, 0xe07a2c, 0x2a2e34)), rnd.randrange(4)
            n, b = rnd.randrange(3, 6), (0.075, 0.1, 0.085, 0.13)[art]
            for q in range(n):
                if x + b > 2.26:
                    break
                if art == 0:
                    dreh(mat(c, 0.2), x + b / 2, 0.3, [(0.032, z), (0.033, z + 0.16), (0.013, z + 0.21), (0.013, z + 0.25)], 16)
                    kasten(mat(WEISS), x + 0.012, x + b - 0.012, 0.262, 0.266, z + 0.05, z + 0.12, 0)
                elif art == 1:
                    dreh(mat(c, 0.4, 0.3), x + b / 2, 0.3, [(0.045, z), (0.045, z + 0.12)], 20), dreh(mat(WEISS, 0.4), x + b / 2, 0.3, [(0.0457, z + 0.03), (0.0457, z + 0.09)], 20)
                else:
                    h = 0.24 if art == 3 else 0.2
                    kasten(mat(c, 0.55), x + 0.004, x + b - 0.004, 0.22, 0.4, z, z + h, 0.003), kasten(mat(rnd.choice((WEISS, 0xf0d060))), x + b * 0.15, x + b * 0.85, 0.216, 0.22, z + h * 0.5, z + h * 0.8, 0)
                x += b
            x += 0.01
        kasten(mat(0xf4f2ea), 0.06, 2.3, 0.148, 0.16, z - 0.035, z - 0.002, 0)
        for q in range(8):
            kasten(mat(0xd8382c if (q + k) % 3 == 0 else 0x2a2e34), 0.16 + q * 0.27, 0.23 + q * 0.27, 0.146, 0.148, z - 0.03, z - 0.008, 0)
    kasten(mat(0x33383c, 0.4), 2.4, 3.12, 0.0, 0.5, 0.04, 2.1, 0.01), kasten(mat(0xeaf4f6, licht=0.9), 2.46, 3.06, 0.02, 0.4, 0.3, 1.86, 0), kasten(mat(0xc23a2c, licht=0.4), 2.42, 3.1, -0.01, 0.0, 1.9, 2.06, 0)
    for k in range(4):
        z = 0.32 + k * 0.39
        kasten(mat(0xb8bcc0), 2.46, 3.06, 0.0, 0.3, z - 0.02, z, 0)
        for q in range(8):
            c = ((0x2a7a3a, 0xb8281e), (0xe07a1c, 0x2f6fae), (0x7a4a1c, 0xd8d2c0), (0x3f8a4a, 0x1c1e22))[k][q // 4]
            dreh(mat(c, 0.15), 2.5 + q * 0.074, 0.0, [(0.028, z), (0.029, z + 0.17), (0.012, z + 0.22), (0.012, z + 0.26)], 14)
    text(mat(0x3f6a4a), 'FRISCH & GUT', 1.2, 0.49, 2.6, 0.15)


def regal_buch(rnd):
    wand(0xb8a488, HOLZD, 0x8a6a48)
    for a in (0.04, 1.64):
        zs = (0.2, 0.54, 0.88, 1.22, 1.56, 1.9, 2.24)
        bord(a, a + 1.52, zs, HOLZD, 0.28)
        for z in zs:
            x = a + 0.03
            while x < a + 1.44:
                if x < a + 1.3 and rnd.random() < 0.07:
                    stehbuch(rnd, x + 0.08, 0.26, z, 0.15, 0.22)
                    x += 0.17
                    continue
                b = min(rnd.uniform(0.018, 0.045), a + 1.49 - x)
                buch(x, 0.26 + rnd.uniform(0, 0.02), z, b, 0.2, rnd.uniform(0.18, 0.27), rnd.choice(EINBAND))
                x += b + 0.001
        kasten(mat(0xfff2d8, licht=1.0), a, a + 1.52, 0.18, 0.2, 2.6, 2.62, 0)
    text(mat(0x4a3420), 'ROMANE', 0.8, 0.49, 2.8, 0.1), text(mat(0x4a3420), 'KUNST', 2.4, 0.49, 2.8, 0.1)


def theke_brot(rnd):
    """Bäckerei- und Cafétheke, dahinter schräge Brotregale."""
    wand(0x7a5236, 0x3a2a1e, 0xa8937a)
    for q in range(16):  # Holzpaneele
        kasten(mat((0x8a5e3e, 0x7f5538)[q % 2], 0.6, koernung=0.3), q * 0.2 + 0.004, (q + 1) * 0.2 - 0.004, 0.47, 0.5, 0.12, 2.5, 0.002)
    for z in (1.25, 1.62, 1.99):
        kasten(mat(HOLZ, koernung=0.4), 0.05, 3.15, 0.2, 0.47, z - 0.03, z, 0.003), kasten(mat(0xffe8c0, licht=1.0), 0.05, 3.15, 0.44, 0.46, z + 0.31, z + 0.33, 0)
        x = 0.2
        while x < 3.0:
            art = rnd.choice(('laib', 'laib', 'rund'))
            brot(rnd, x, 0.32, z, art), brot(rnd, x + 0.02, 0.38, z + 0.09, art)
            x += 0.27 if art == 'laib' else 0.22
    kasten(mat(0x4a3626, 0.5, koernung=0.3), 0.0, 3.2, -0.5, -0.02, 0.0, 0.62, 0), kasten(mat(0xf2ead8, licht=0.6), 0.0, 3.2, -0.46, -0.06, 0.64, 1.02, 0), kasten(mat(0x2c2622, 0.3), 0.0, 3.2, -0.52, 0.0, 1.08, 1.12, 0)
    for q in range(10):
        x = 0.17 + q * 0.32
        kasten(mat(WEISS, 0.3), x - 0.14, x + 0.14, -0.5, -0.46, 0.66, 0.68, 0)
        for a in range(3):
            kugel(mat((0x5a2f1c, 0xd98a4a, 0xf0e0c0, 0xb52a36, 0xb97332)[(q + a // 2) % 5], 0.5, koernung=0.2), (x - 0.09 + a * 0.09, -0.5, 0.72), (0.042, 0.03, 0.04), 14)
    kasten(mat(CHROM, 0.25, 0.8), 2.2, 2.8, -0.4, -0.1, 1.12, 1.52, 0.02), kasten(mat(0x1c1e22, 0.3), 2.26, 2.74, -0.41, -0.4, 1.2, 1.36, 0.004)  # Kaffeemaschine
    for q in range(6):
        dreh(mat(WEISS, 0.2), 2.26 + q * 0.09, -0.25, [(0.03, 1.52), (0.036, 1.58)], 16)
    for x, z in ((0.8, ('BROT', 'BRÖTCHEN')), (2.4, ('KAFFEE', 'KUCHEN'))):
        kasten(mat(0x26302a, 0.9), x - 0.55, x + 0.55, 0.45, 0.47, 2.5, 2.95, 0.004)
        for q, t in enumerate(z):
            text(mat(0xeae4d2), t, x, 0.446, 2.82 - q * 0.17, 0.09)


def gastraum(rnd):
    """Gasthaus: dunkle Täfelung, Bilder, Flaschenbord, Lampen."""
    wand(0xc9a874, HOLZD, 0x6a4a30)
    for q in range(8):
        kasten(mat(0x5a3a22, 0.5, koernung=0.35), q * 0.4 + 0.01, (q + 1) * 0.4 - 0.01, 0.46, 0.5, 0.12, 1.3, 0.008), kasten(mat(0x4a2e1a, 0.5, koernung=0.35), q * 0.4 + 0.07, (q + 1) * 0.4 - 0.07, 0.45, 0.46, 0.24, 1.18, 0.006)
    kasten(mat(0x4a2e1a, 0.5), -0.8, 4.0, 0.38, 0.5, 1.3, 1.35, 0.004)
    for x, c in ((0.4, 0x6a8a70), (1.06, 0x8a6a4a)):
        kasten(mat(0x3a2414, 0.4), x - 0.24, x + 0.24, 0.46, 0.5, 1.66, 2.3, 0.008), kasten(mat(0xe0d4b8), x - 0.2, x + 0.2, 0.455, 0.46, 1.7, 2.26, 0), kasten(mat(c, 0.8, koernung=0.3), x - 0.14, x + 0.14, 0.45, 0.455, 1.78, 2.18, 0)
    kasten(mat(0x4a2e1a, 0.4, koernung=0.3), 1.6, 3.1, -0.3, 0.1, 0.0, 1.08, 0.006), kasten(mat(0x3a2414, 0.25), 1.55, 3.15, -0.36, 0.14, 1.08, 1.13, 0.006)
    for q in range(3):
        kasten(mat(0x5a3a22, 0.4), 1.68 + q * 0.47, 2.06 + q * 0.47, -0.315, -0.3, 0.14, 0.94, 0.006)
    for z in (1.62, 1.98, 2.34):
        kasten(mat(0x5a3a22, 0.4), 1.6, 3.1, 0.24, 0.5, z - 0.03, z, 0.003)
        for q in range(16):
            c = rnd.choice((0x24482a, 0x5a2a18, 0xc9a050, 0xd8dcd8, 0x7a2a20))
            dreh(mat(c, 0.12), 1.68 + q * 0.09, 0.36, [(0.032, z), (0.033, z + 0.16), (0.013, z + 0.21), (0.013, z + 0.26)], 16)
    for q in range(3):  # Zapfhähne
        rohr(mat(MESSING, 0.2, 1.0), [(2.1 + q * 0.16, -0.1, 1.13), (2.1 + q * 0.16, -0.1, 1.42), (2.1 + q * 0.16, -0.2, 1.42), (2.1 + q * 0.16, -0.2, 1.36)], 0.014)
    for x in (0.7, 2.35):
        haengelampe(x, 1.94 if x < 1 else 1.76, 0x9a6a2a, -0.2)
    for x in (0.36, 1.1):
        stuhl(x, -0.1, 0x4a2e1a, -1 if x < 1 else 1)
    dreh(mat(0x4a2e1a, 0.4), 0.74, -0.1, [(0.2, 0.0), (0.05, 0.04), (0.04, 0.7), (0.34, 0.72), (0.34, 0.75)], 30)


def apotheke(rnd):
    """Apotheke, Praxis, Bank: helle Schränke mit Schubladen, Tresen mit Bildschirm."""
    wand(0xe9ece8, 0xd8dcd8, 0xb8b4a8)
    for a in range(4):
        x = 0.05 + a * 0.4
        for k in range(8):
            kasten(mat(0xf4f3ee, 0.5), x + 0.006, x + 0.394, 0.3, 0.5, 0.14 + k * 0.14, 0.27 + k * 0.14, 0.004), kasten(mat(CHROM, 0.3, 1.0), x + 0.15, x + 0.25, 0.285, 0.3, 0.2 + k * 0.14, 0.212 + k * 0.14, 0)
    for z in (1.42, 1.74, 2.06):
        kasten(mat(0xf4f3ee, 0.5), 0.05, 1.65, 0.24, 0.5, z - 0.025, z, 0.002), kasten(mat(0xf4fff8, licht=0.9), 0.05, 1.65, 0.46, 0.48, z + 0.27, z + 0.285, 0)
        x = 0.09
        while x < 1.52:
            b, c = rnd.uniform(0.06, 0.12), rnd.choice((0xf2f0ea, 0x7fb0c0, 0xe8a0a0, 0x9ac09a, 0xf0d890, 0x4a7a9a))
            kasten(mat(c, 0.5), x, x + b, 0.3, 0.42, z, z + rnd.uniform(0.09, 0.19), 0.003)
            x += b + 0.008
    kasten(mat(0xf2f1ec, 0.4), 1.95, 3.1, -0.3, 0.1, 0.0, 1.0, 0.012), kasten(mat(0x3f8a80, 0.4), 1.95, 3.1, -0.306, -0.3, 0.55, 0.68, 0), kasten(mat(0xb99a70, 0.4, koernung=0.3), 1.9, 3.14, -0.34, 0.14, 1.0, 1.04, 0.004)
    kasten(mat(DUNKEL, 0.3), 2.5, 2.92, -0.1, -0.07, 1.14, 1.4, 0.006), kasten(mat(DUNKEL, 0.3), 2.69, 2.73, -0.1, -0.07, 1.04, 1.16, 0)
    pflanze(rnd, 2.12, -0.08, 1.04, WEISS, 18, 0.3, 0.16, 0.026)
    kasten(mat(0x3f8a80, 0.6), 2.1, 2.9, 0.48, 0.5, 1.75, 2.35, 0.004), kugel(mat(0xf0f4f0, 0.6), (2.5, 0.478, 2.05), (0.18, 0.003, 0.18), 32)
    kasten(mat(0xffffff, licht=1.6), 0.2, 3.0, -0.3, -0.1, 2.94, 2.96, 0)


def vitrine(rnd):
    """Beleuchtete Wandvitrinen (Juwelier, Optiker)."""
    wand(0x4a4650, 0x2a2830, 0x6a5a4a)
    for a in range(4):
        x = 0.06 + a * 0.79
        kasten(mat(0x2c2a32, 0.4), x, x + 0.7, 0.2, 0.5, 0.0, 0.9, 0.006), kasten(mat(0xf2ead8, 0.8, licht=0.35), x + 0.03, x + 0.67, 0.46, 0.5, 0.95, 2.35, 0)
        for z in (0.95, 1.3, 1.65, 2.0, 2.35):
            kasten(mat(0x2c2a32 if z in (0.95, 2.35) else GLAS, 0.2), x, x + 0.7, 0.2, 0.5, z - 0.015, z, 0)
            if z > 2.2:
                continue
            for q in range(5):
                p = (x + 0.1 + q * 0.125, 0.3, z)
                if (a + q) % 2:
                    dreh(mat(0x1e2a4a, 0.9), *p[:2], [(0.035, z), (0.03, z + 0.07), (0.034, z + 0.12)], 16), kugel(mat(0xd9a93c, 0.15, 1.0), (p[0], 0.26, z + 0.1), (0.028, 0.01, 0.02), 14)
                else:
                    brille(p[0], 0.28, z + 0.05, (0x23201e, 0x7a4a24, 0x8a2430)[q % 3])
        for s in (0, 0.7):
            kasten(mat(0x2c2a32, 0.4), x + s - 0.012, x + s + 0.012, 0.2, 0.5, 0.9, 2.4, 0.002)
        kasten(mat(0xfff0d0, licht=1.6), x + 0.03, x + 0.67, 0.22, 0.24, 2.3, 2.33, 0)


def regal_haus(rnd):
    """Haushalt, Geschenke, Technik: Holzregale mit gemischter Ware."""
    wand(0xd8cfc0, 0xf0eae0, 0xa88a68)
    toene = (0x3f6a78, 0xc9743a, 0xe8e2d4, 0x7a8f6a, 0x9a3a3a, 0xd9b45a, 0x4a4f58)
    for a in (0.08, 1.12, 2.16):
        zs = (0.3, 0.74, 1.18, 1.62, 2.06)
        bord(a, a + 0.96, zs, HOLZ, 0.3)
        for k, z in enumerate(zs):
            x = a + 0.1
            while x < a + 0.88:
                c, art = rnd.choice(toene), rnd.randrange(5)
                if art == 0:
                    dreh(mat(c, 0.3), x, 0.32, [(0.04, z), (0.07, z + 0.08), (0.045, z + 0.18), (0.03, z + 0.22)], 22)
                elif art == 1:
                    for t in range(4):
                        dreh(mat(toene[(t + k) % 7], 0.3), x, 0.32, [(0.05, z + t * 0.035), (0.075, z + 0.034 + t * 0.035)], 22)
                elif art == 2:
                    kasten(mat(c, 0.7), x - 0.07, x + 0.07, 0.24, 0.42, z, z + rnd.uniform(0.14, 0.28), 0.004)
                elif art == 3:
                    korb(x, 0.32, z, 0.15, 0.14, 0.11)
                else:
                    kasten(mat(HOLZD, 0.5), x - 0.075, x + 0.075, 0.36, 0.38, z, z + 0.24, 0.003), kasten(mat(c, 0.6), x - 0.055, x + 0.055, 0.355, 0.36, z + 0.02, z + 0.22, 0)
                x += 0.17
        kasten(mat(0xfff2d8, licht=1.0), a, a + 0.96, 0.2, 0.22, 2.5, 2.52, 0)


FELDER = {
    'mode': (mode, 0, 4), 'schuhe': (schuhe, 1, 4), 'brot': (brotauslage, 2, 4), 'schmuck': (schmuck, 3, 4),
    'brillen': (brillen, 0, 3), 'buecher': (buecher, 1, 3), 'blumen': (blumen, 2, 3), 'gast': (gast, 3, 3),
    'cafe': (cafe, 0, 2), 'haus': (haus, 1, 2), 'technik': (technik, 2, 2), 'praxis': (praxis, 3, 2),
    'wmode': (regal_mode, 0, 1), 'wwaren': (regal_waren, 1, 1), 'wbuch': (regal_buch, 2, 1), 'wbrot': (theke_brot, 3, 1),
    'wgast': (gastraum, 0, 0), 'wapo': (apotheke, 1, 0), 'wvitrine': (vitrine, 2, 0), 'whaus': (regal_haus, 3, 0),
}

if __name__ == '__main__':
    A.main(FELDER, 5, 2, ('bonn', 'auslagen.webp'))
