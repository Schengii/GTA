"""Tankstellen, Spielplätze, Sportplätze, Freibäder und Schulhöfe in Bonn nach src/bonn/freizeit.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_freizeit.py     (Probe: NUR=<Name,…>, BONN_OUT=<Pfad>)
Liste, Hindernisse, begehbare Flächen und Sichtweite stehen in src/bonn/freizeit.ts; wer hier Maße ändert, muss sie dort nachziehen. Maße in Metern, Boden bei y = 0,
vorn +z, `stoff` nimmt die Farbe der Aufstellung an. Pfosten reichen unter den Boden, weil Plätze am Hang liegen. Marken und Schriften sind erfunden.
Vorbilder (nur angesehen): Römerbad und Melbbad, Sportpark Nord, Bonner Spiel- und Bolzplätze, übliche Bauarten nach DIN EN 1176 und den Fußballregeln (Tor 7,32 × 2,44 m).
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bonn_werk as W  # noqa: E402
from autos import TAU, lerp  # noqa: E402
from bauwerk import schrift  # noqa: E402
from bonn_fassaden import neu  # noqa: E402

T, G, L = 'stoff', 'glas', 'licht'
STAHL, ZINK, ANTHRAZIT, SCHWARZ, WEISS, HELL = 0x9aa0a4, 0x8c9296, 0x3b3f43, 0x202225, 0xe9e8e3, 0xcfd2d2
ROT, BLAU, GELB, GRUEN, ORANGE = 0xb8322c, 0x2b5fa8, 0xe0a92e, 0x3f8a4a, 0xd9702a
HOLZ, BRETT, DUNKEL = 'holz#94795a', 'holz#b89c74', 'holz#6e5236'
BETON, EDEL, SEIL, NETZ = 'stein#aaa69c', 0xb9bdc0, 0x2f4a86, 0xd6d8d6


def rohr(b, mat, *p, r=0.03, seg=6, caps=True):
    b.on(mat).tube(list(p), r, seg=seg, caps=caps)


def kiste(b, mat, x0, x1, y0, y1, z0, z1):
    b.quader(mat, x0, x1, y0, y1, z0, z1, True)


def scheibe(b, mat, x, y, z, r, n=12, hoch=1):
    b.on(mat).face([(x + r * math.cos(k / n * TAU), y, z + r * math.sin(k / n * TAU)) for k in range(n)], (0, hoch, 0))


def tafel(b, mat, x0, x1, y0, y1, z, s=1):
    b.on(mat).face([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], (0, 0, s))


def text(b, mat, wort, x, y, z, hoch, s=1, dick=0.2, eng=1.0):
    """Schrift auf einer Fläche mit Blick nach +z (s = 1) oder −z."""
    schrift(b.on, mat, wort, lambda u, v: (x + u * s, y + v, z), (0, 0, s), hoch, dick, True, eng)


def geflecht(b, mat, ecken, nu, nv, r=0.006, seg=3, bauch=0.0):
    """Netz über ein Viereck [a, b, c, d]."""
    a, q, c, d = ecken
    f = lambda u, v: tuple(lerp(lerp(a[i], q[i], u), lerp(d[i], c[i], u), v) - (bauch * math.sin(u * math.pi) * math.sin(v * math.pi) if i == 1 else 0) for i in range(3))
    m = 3 if bauch else 1
    for i in range(nu + 1):
        b.on(mat).tube([f(i / nu, k / m) for k in range(m + 1)], r, seg=seg, caps=False)
    for j in range(nv + 1):
        b.on(mat).tube([f(k / m, j / nv) for k in range(m + 1)], r, seg=seg, caps=False)


def platte(b, mat, p, dick, n=(0, 1, 0)):
    """Vieleck mit Dicke nach unten."""
    u = [(x, y - dick, z) for x, y, z in p]
    b.on(mat).face(p, n)
    b.on(mat).face(u, (-n[0], -n[1], -n[2]))
    m = [sum(q[i] for q in p) / len(p) for i in range(3)]
    for i in range(len(p)):
        j = (i + 1) % len(p)
        b.on(mat).face([p[i], p[j], u[j], u[i]], ((p[i][0] + p[j][0]) / 2 - m[0], 0, (p[i][2] + p[j][2]) / 2 - m[2]))


# ---------------------------------------------------------------- Tankstelle

def zapfsaeule():
    """Doppelseitige Säule: Sockel, Anzeige, vier Zapfpistolen je Seite mit Schläuchen, Kartenleser."""
    b, _ = neu()
    kiste(b, 0x55595c, -0.56, 0.56, 0, 0.22, -0.28, 0.28)
    kiste(b, HELL, -0.54, 0.54, 0.22, 1.42, -0.24, 0.24)
    kiste(b, T, -0.56, 0.56, 1.42, 1.95, -0.27, 0.27)
    kiste(b, SCHWARZ, -0.55, 0.55, 1.39, 1.43, -0.262, 0.262)
    farben = (0x1c1c1c, 0x3f8a4a, 0x2b5fa8, 0xd0a020)
    for s in (-1, 1):
        z = s * 0.243
        tafel(b, SCHWARZ, -0.5, 0.18, 1.5, 1.88, s * 0.272, s)
        for k, y in enumerate((1.74, 1.58)):
            text(b, 'licht#d8f0c0', ('45.12', '28.64')[k], -0.16 * s, y, s * 0.275, 0.1, s, 0.22)
        tafel(b, 0x2f3336, 0.24 if s > 0 else -0.5, 0.5 if s > 0 else -0.24, 1.0, 1.36, z, s)
        tafel(b, 'licht#a8c8e0', 0.28 if s > 0 else -0.46, 0.46 if s > 0 else -0.28, 1.22, 1.32, z + s * 0.003, s)
        for k in range(4):
            x = (-0.42 + k * 0.17) * s
            kiste(b, SCHWARZ, x - 0.055, x + 0.055, 0.78, 1.22, min(z, z + s * 0.035), max(z, z + s * 0.035))
            tafel(b, farben[k], x - 0.055, x + 0.055, 1.24, 1.34, z + s * 0.004, s)
            rohr(b, farben[k], (x, 0.86, z + s * 0.05), (x, 1.08, z + s * 0.1), r=0.022, seg=5)
            rohr(b, STAHL, (x, 0.86, z + s * 0.05), (x, 0.74, z + s * 0.09), r=0.012, seg=4)
            rohr(b, SCHWARZ, (x, 1.07, z + s * 0.1), (x + 0.03 * s, 0.85, z + s * 0.17), (x + 0.05 * s, 0.38, z + s * 0.13), (x + 0.02 * s, 0.27, z + s * 0.02), r=0.014, seg=5, caps=False)
    return b.t.skins


def zapfinsel():
    """Betoninsel mit Anfahrbügeln, Papierkorb und Scheibenwascheimer (Einbaumaß 5 m)."""
    b, _ = neu()
    p = [(-2.5, -0.35), (-2.2, -0.6), (2.2, -0.6), (2.5, -0.35), (2.5, 0.35), (2.2, 0.6), (-2.2, 0.6), (-2.5, 0.35)]
    platte(b, BETON, [(x, 0.14, z) for x, z in p], 0.3)
    for s in (-1, 1):
        rohr(b, GELB, (s * 2.25, 0.05, -0.38), (s * 2.25, 0.72, -0.38), (s * 2.25, 0.8, -0.3), (s * 2.25, 0.8, 0.3), (s * 2.25, 0.72, 0.38), (s * 2.25, 0.05, 0.38), r=0.045, seg=7)
        for y in (0.25, 0.5):
            for z in (-0.38, 0.38):
                rohr(b, SCHWARZ, (s * 2.25, y, z), (s * 2.25, y + 0.09, z), r=0.047, seg=7, caps=False)
    kiste(b, 0x5b6266, -1.75, -1.4, 0.14, 0.95, -0.16, 0.16)
    kiste(b, SCHWARZ, -1.71, -1.44, 0.74, 0.86, -0.165, 0.165)
    b.dreh(BLAU, 1.6, 0, [(0.12, 0.55), (0.14, 0.8), (0.12, 0.8)], 10)
    rohr(b, ZINK, (1.6, 0.14, 0), (1.6, 0.6, 0), r=0.03)
    rohr(b, GELB, (1.62, 0.7, 0.02), (1.72, 1.05, 0.04), r=0.011, seg=4)
    return b.t.skins


def preismast(name, grund, schriftfarbe, akzent, form):
    """Leuchtender Preismast, 6 m: erfundene Marke oben, darunter fünf Preise."""
    def bau():
        b, _ = neu()
        for x in (-0.7, 0.7):
            kiste(b, ANTHRAZIT, x - 0.08, x + 0.08, -0.4, 5.9, -0.1, 0.1)
        kiste(b, grund, -0.95, 0.95, 4.15, 6, -0.17, 0.17)
        kiste(b, 0x2a2d30, -0.9, 0.9, 1.35, 4.1, -0.14, 0.14)
        kiste(b, akzent, -0.95, 0.95, 4.08, 4.18, -0.175, 0.175)
        for s in (-1, 1):
            z = s * 0.172
            if form == 0:  # Welle
                for k in range(3):
                    q = [(-0.5 + i * 0.1, 5.18 + k * 0.17 + 0.07 * math.sin(i * 0.63 + k)) for i in range(11)]
                    for (x0, y0), (x1, y1) in zip(q, q[1:]):
                        b.on(schriftfarbe).face([(x0, y0, z), (x1, y1, z), (x1, y1 + 0.09, z), (x0, y0 + 0.09, z)], (0, 0, s))
            elif form == 1:  # Raute
                b.on(akzent).face([(0, 5.0, z), (0.42, 5.4, z), (0, 5.8, z), (-0.42, 5.4, z)], (0, 0, s))
                b.on(schriftfarbe).face([(0, 5.17, z * 1.01), (0.24, 5.4, z * 1.01), (0, 5.63, z * 1.01), (-0.24, 5.4, z * 1.01)], (0, 0, s))
            elif form == 2:  # Pfeile
                for k in range(3):
                    x = (-0.5 + k * 0.32) * s
                    b.on((akzent, schriftfarbe, akzent)[k]).face([(x, 5.05, z), (x + 0.2 * s, 5.05, z), (x + 0.48 * s, 5.4, z), (x + 0.2 * s, 5.75, z), (x, 5.75, z), (x + 0.28 * s, 5.4, z)], (0, 0, s))
            else:  # Berge
                for x, h, m in ((-0.25, 0.5, akzent), (0.18, 0.72, schriftfarbe)):
                    b.on(m).face([(x - 0.42, 5.03, z * (1 + 0.003 * h)), (x + 0.42, 5.03, z * (1 + 0.003 * h)), (x, 5.03 + h, z * (1 + 0.003 * h))], (0, 0, s))
            text(b, schriftfarbe, name, 0, 4.42, z, 0.36 if len(name) < 7 else 0.31, s, 0.24, 0.85)
            for k, (sorte, preis) in enumerate((('SUPER E10', '1.689'), ('SUPER', '1.749'), ('DIESEL', '1.619'), ('LPG', '1.069'), ('ADBLUE', '0.899'))):
                y = 3.62 - k * 0.52
                tafel(b, 0x17191b, -0.84, 0.84, y - 0.06, y + 0.4, s * 0.142, s)
                text(b, HELL, sorte, -0.44 * s, y + 0.12, s * 0.144, 0.12, s, 0.18, 0.8)
                text(b, 'licht#ffd070', preis, 0.36 * s, y + 0.02, s * 0.144, 0.3, s, 0.2, 0.85)
        platte(b, BETON, [(-1.1, 0.12, -0.35), (1.1, 0.12, -0.35), (1.1, 0.12, 0.35), (-1.1, 0.12, 0.35)], 0.5)
        return b.t.skins
    return bau


def dachband():
    """Attika des Tankdachs, 1 m lang, wird gestreckt: farbiges Band mit heller Lichtkante, Außenseite +z."""
    b, _ = neu()
    kiste(b, T, -0.5, 0.5, -0.12, 0.62, -0.1, 0.06)
    kiste(b, WEISS, -0.5, 0.5, 0.62, 0.7, -0.12, 0.08)
    b.on('licht#fff3d8').face([(-0.5, -0.02, 0.063), (0.5, -0.02, 0.063), (0.5, 0.06, 0.063), (-0.5, 0.06, 0.063)], (0, 0, 1))
    return b.t.skins


def tankleuchte():
    """Flache Leuchte unter dem Dach; y = Unterkante der Decke."""
    b, _ = neu()
    kiste(b, WEISS, -0.65, 0.65, -0.08, 0, -0.35, 0.35)
    b.on('licht#fff6e4').face([(-0.58, -0.083, -0.28), (0.58, -0.083, -0.28), (0.58, -0.083, 0.28), (-0.58, -0.083, 0.28)], (0, -1, 0))
    return b.t.skins


def tankdach():
    """Freistehendes Dach 11 × 6 m auf zwei Stützen, wo das Gebäudemodell keines kennt."""
    b, _ = neu()
    kiste(b, HELL, -5.5, 5.5, 4.75, 5.05, -3, 3)
    for s in (-1, 1):
        kiste(b, STAHL, s * 3.55 - 0.14, s * 3.55 + 0.14, -0.4, 4.75, -0.14, 0.14)
        kiste(b, T, -5.55, 5.55, 4.68, 5.4, min(s * 2.95, s * 3.08), max(s * 2.95, s * 3.08))
        kiste(b, T, min(s * 5.45, s * 5.58), max(s * 5.45, s * 5.58), 4.68, 5.4, -3.08, 3.08)
        for x in (-3, 0, 3):
            b.on('licht#fff6e4').face([(x - 0.5, 4.74, s * 1.5 - 0.25), (x + 0.5, 4.74, s * 1.5 - 0.25), (x + 0.5, 4.74, s * 1.5 + 0.25), (x - 0.5, 4.74, s * 1.5 + 0.25)], (0, -1, 0))
    return b.t.skins


def luftsaeule():
    """Luft und Wasser: Säule mit Anzeige und aufgerolltem Schlauch."""
    b, _ = neu()
    kiste(b, BLAU, -0.24, 0.24, 0, 1.5, -0.18, 0.18)
    kiste(b, WEISS, -0.245, 0.245, 1.12, 1.42, -0.185, 0.185)
    text(b, BLAU, 'LUFT', 0, 1.2, 0.188, 0.13)
    for r in (0.13, 0.16, 0.19):
        b.on(SCHWARZ).tube([(r * math.cos(k / 14 * TAU), 0.72 + r * math.sin(k / 14 * TAU), 0.21) for k in range(15)], 0.014, seg=4, caps=False)
    rohr(b, SCHWARZ, (0.19, 0.72, 0.21), (0.25, 0.4, 0.26), (0.05, 0.1, 0.3), r=0.014, seg=4)
    return b.t.skins


def staubsauger():
    b, _ = neu()
    b.dreh(T, 0, 0, [(0.36, 0), (0.36, 1.35), (0.3, 1.5), (0.02, 1.58)], 14)
    b.dreh(WEISS, 0, 0, [(0.365, 0.95), (0.365, 1.2)], 14, False)
    text(b, SCHWARZ, 'SAUGER', 0, 1.02, 0.37, 0.09, 1, 0.2, 0.8)
    rohr(b, ZINK, (0.25, 1.4, 0), (0.4, 1.9, 0), r=0.02)
    rohr(b, SCHWARZ, (0.4, 1.9, 0), (0.72, 1.6, 0.1), (0.8, 0.7, 0.2), (0.55, 0.15, 0.35), (0.42, 0.6, 0.2), r=0.032, seg=6)
    platte(b, BETON, [(-0.5, 0.08, -0.5), (0.5, 0.08, -0.5), (0.5, 0.08, 0.5), (-0.5, 0.08, 0.5)], 0.3)
    return b.t.skins


def gasflaschen():
    """Gitterschrank mit grauen und roten Tauschflaschen."""
    b, _ = neu()
    for x in (-0.75, 0.75):
        for z in (-0.35, 0.35):
            kiste(b, ZINK, x - 0.02, x + 0.02, 0, 1.7, z - 0.02, z + 0.02)
    for y in (0.05, 0.86, 1.68):
        kiste(b, ZINK, -0.75, 0.75, y, y + 0.03, -0.35, 0.35)
    for j, y in enumerate((0.08, 0.89)):
        for k in range(4):
            m = (0x9b9fa0, ROT, 0x9b9fa0, ROT, ROT, 0x9b9fa0, ROT, 0x9b9fa0)[j * 4 + k]
            b.dreh(m, -0.54 + k * 0.36, 0, [(0.15, y), (0.15, y + 0.42), (0.09, y + 0.52), (0.09, y + 0.6), (0.07, y + 0.6)], 9)
    for x in [-0.75 + k * 0.15 for k in range(11)]:
        for z in (-0.36, 0.36):
            rohr(b, ZINK, (x, 0.05, z), (x, 1.7, z), r=0.006, seg=3, caps=False)
    return b.t.skins


def ladesaeule():
    """Ladesäule mit zwei Steckdosen, Kabel und Anzeige."""
    b, _ = neu()
    kiste(b, WEISS, -0.2, 0.2, 0.05, 1.55, -0.12, 0.12)
    kiste(b, T, -0.205, 0.205, 1.4, 1.6, -0.125, 0.125)
    kiste(b, ANTHRAZIT, -0.22, 0.22, 0, 0.06, -0.14, 0.14)
    tafel(b, 'licht#bfe0c8', -0.11, 0.11, 1.15, 1.32, 0.123)
    for x in (-0.1, 0.1):
        kiste(b, SCHWARZ, x - 0.055, x + 0.055, 0.8, 0.95, 0.12, 0.16)
    rohr(b, SCHWARZ, (0.1, 0.87, 0.16), (0.16, 0.6, 0.26), (0.2, 0.2, 0.2), (0.21, 0.45, 0.1), (0.21, 0.9, 0.06), r=0.016, seg=5)
    b.on(T).face([(-0.03, 1.02, 0.1235), (0.04, 1.06, 0.1235), (0.0, 1.065, 0.1235), (0.03, 1.12, 0.1235), (-0.04, 1.07, 0.1235), (0.0, 1.065, 0.1235)], (0, 0, 1))
    return b.t.skins


# ---------------------------------------------------------------- Spielplatz

def gestell(b, mat, x, h, tief=0.95, r=0.05):
    for s in (-1, 1):
        rohr(b, mat, (x, -0.4, s * tief), (x, h, s * 0.04), r=r, seg=7)


def schaukel():
    """Zwei Brettschaukeln an einem Stahlgestell."""
    b, _ = neu()
    for x in (-1.85, 1.85):
        gestell(b, T, x, 2.3)
    rohr(b, T, (-1.95, 2.3, 0), (1.95, 2.3, 0), r=0.055, seg=8)
    for c, w in ((-0.85, 0.12), (0.85, -0.2)):
        for s in (-1, 1):
            rohr(b, ZINK, (c + s * 0.22, 2.26, 0), (c + s * 0.22, 2.3 - 1.8 * math.cos(w), 1.8 * math.sin(w)), r=0.008, seg=4, caps=False)
        y, z = 2.28 - 1.8 * math.cos(w), 1.8 * math.sin(w)
        kiste(b, SCHWARZ, c - 0.24, c + 0.24, y - 0.03, y + 0.02, z - 0.1, z + 0.1)
    return b.t.skins


def nestschaukel():
    b, _ = neu()
    for x in (-1.85, 1.85):
        gestell(b, HOLZ, x, 2.5, 1.0, 0.08)
    rohr(b, ZINK, (-1.95, 2.45, 0), (1.95, 2.45, 0), r=0.06, seg=8)
    R = 0.6
    b.on(T).tube([(R * math.cos(k / 16 * TAU), 0.55, R * math.sin(k / 16 * TAU)) for k in range(17)], 0.06, seg=7, caps=False)
    for k in range(-3, 4):
        e = math.sqrt(R * R - (k * 0.16) ** 2)
        rohr(b, SCHWARZ, (k * 0.16, 0.54, -e), (k * 0.16, 0.48, 0), (k * 0.16, 0.54, e), r=0.012, seg=3, caps=False)
        rohr(b, SCHWARZ, (-e, 0.54, k * 0.16), (0, 0.48, k * 0.16), (e, 0.54, k * 0.16), r=0.012, seg=3, caps=False)
    for s in (-1, 1):
        for v in (-1, 1):
            rohr(b, SCHWARZ, (s * 0.43, 0.58, v * 0.42), (s * 0.85, 2.42, 0), r=0.011, seg=4, caps=False)
    return b.t.skins


def rutschbahn(b, x, y, z, lauf, unten=0.32, breit=0.5, aus=0.5, mat=EDEL, wange=0.2):
    """Rutsche von (x, y, z) nach +z."""
    n = 10
    bahn = [(z - 0.1, y + 0.01), (z + 0.15, y)]
    for k in range(1, n + 1):
        t = k / n
        bahn.append((z + 0.15 + lauf * t, lerp(y, unten, t - math.sin(TAU * t) / TAU * 0.5)))
    bahn.append((z + 0.15 + lauf + aus, unten - 0.04))
    h = breit / 2
    q = [(-h, wange), (-h + 0.03, 0.03), (-h + 0.1, 0), (h - 0.1, 0), (h - 0.03, 0.03), (h, wange)]
    b.on(mat).grid([[(x + u, a + v, c) for u, v in q] for c, a in bahn], lambda p: (-(p[0] - x) * 2, 1, 0))
    b.on(ZINK).grid([[(x + u * 1.04, a + v - 0.03, c) for u, v in q] for c, a in bahn], lambda p: ((p[0] - x) * 2, -1, 0))
    for s in (-1, 1):
        b.on(mat).tube([(x + s * h, a + wange, c) for c, a in bahn], 0.022, seg=5)
        rohr(b, ZINK, (x + s * h * 0.8, -0.3, z + lauf + 0.2), (x + s * h * 0.8, unten + 0.02, z + lauf + 0.2), r=0.025)


def podest(b, x, z, y, a, brett=BRETT, n=7):
    for k in range(n):
        u = -a + 2 * a * k / n
        kiste(b, brett, x + u + 0.01, x + u + 2 * a / n - 0.01, y - 0.05, y, z - a, z + a)
    for s in (-1, 1):
        kiste(b, HOLZ, x - a, x + a, y - 0.17, y - 0.05, z + s * a - 0.03, z + s * a + 0.03)


def bruestung(b, mat, x0, z0, x1, z1, y, h=0.8, n=6):
    for v in (0.12, h):
        rohr(b, HOLZ, (x0, y + v, z0), (x1, y + v, z1), r=0.032, seg=6)
    for k in range(n + 1):
        t = k / n
        x, z = lerp(x0, x1, t), lerp(z0, z1, t)
        rohr(b, mat, (x, y + 0.12, z), (x, y + h, z), r=0.022, seg=5, caps=False)


def spitzdach(b, mat, x, z, y, a, h):
    e = [(x - a, y, z - a), (x + a, y, z - a), (x + a, y, z + a), (x - a, y, z + a)]
    for i in range(4):
        p, q = e[i], e[(i + 1) % 4]
        o = ((p[0] + q[0]) / 2 - x, 1, (p[2] + q[2]) / 2 - z)
        b.on(mat).face([p, q, (x, y + h, z)], o)
        b.on(mat).face([p, q, (x, y + h - 0.05, z)], (-o[0], -1, -o[2]))


def stufenweg(b, x0, z0, x1, z1, h, breit):
    """Rampe mit Trittleisten von (x0, 0, z0) nach (x1, h, z1)."""
    d = math.hypot(x1 - x0, z1 - z0)
    ux, uz = (x1 - x0) / d, (z1 - z0) / d
    nx, nz = -uz * breit / 2, ux * breit / 2
    p = [(x0 + nx, 0.03, z0 + nz), (x0 - nx, 0.03, z0 - nz), (x1 - nx, h, z1 - nz), (x1 + nx, h, z1 + nz)]
    platte(b, BRETT, p, 0.06, (0, 1, 0))
    n = max(4, round(d / 0.28))
    for k in range(1, n):
        t = k / n
        x, y, z = lerp(x0, x1, t), h * t + 0.035, lerp(z0, z1, t)
        rohr(b, DUNKEL, (x + nx * 0.95, y, z + nz * 0.95), (x - nx * 0.95, y, z - nz * 0.95), r=0.025, seg=5)


def turmpfosten(b, x, z, a, h, kappe=T):
    for s in (-1, 1):
        for t in (-1, 1):
            rohr(b, HOLZ, (x + s * a, -0.4, z + t * a), (x + s * a, h, z + t * a), r=0.065, seg=8)
            rohr(b, kappe, (x + s * a, h - 0.02, z + t * a), (x + s * a, h + 0.09, z + t * a), r=0.075, seg=8)


def kletterturm():
    """Turm mit Podest auf 1,5 m, Satteldach, Rutsche nach vorn, Rampe rechts, Kletterwand hinten."""
    b, _ = neu()
    turmpfosten(b, 0, -0.9, 0.8, 3)
    podest(b, 0, -0.9, 1.5, 0.75)
    bruestung(b, T, -0.8, -1.7, -0.8, -0.1, 1.5)
    for s in (-1, 1):
        bruestung(b, T, s * 0.8, -0.1, s * 0.34, -0.1, 1.5, 0.8, 2)
    for s in (-1, 1):
        b.on(T).face([(s * 1.05, 2.72, -2), (s * 1.05, 2.72, 0.2), (0, 3.45, 0.2), (0, 3.45, -2)], (s, 1.3, 0))
        b.on(T).face([(s * 1.05, 2.68, -2), (s * 1.05, 2.68, 0.2), (0, 3.41, 0.2), (0, 3.41, -2)], (-s, -1.3, 0))
    for z in (-1.7, -0.1):
        b.on(BRETT).face([(-0.8, 2.86, z), (0.8, 2.86, z), (0, 3.4, z)], (0, 0, 1))
        b.on(BRETT).face([(-0.8, 2.86, z - 0.01), (0.8, 2.86, z - 0.01), (0, 3.4, z - 0.01)], (0, 0, -1))
    rutschbahn(b, 0, 1.5, -0.1, 2.3)
    stufenweg(b, 2.6, -0.9, 0.8, -0.9, 1.5, 0.95)
    for k in range(9):
        kiste(b, BRETT, -0.78 + k * 0.175, -0.78 + k * 0.175 + 0.16, 0.05, 2.0, -1.8, -1.75)
    r = random.Random(7)
    for i in range(12):
        b.on((ROT, BLAU, GELB, GRUEN)[i % 4]).ellipsoid((r.uniform(-0.65, 0.65), 0.3 + i * 0.13, -1.82), (0.055, 0.045, 0.04), 6, 4)
    return b.t.skins


def spielburg():
    """Zwei Türme mit Hängebrücke, Rutsche, Rampe, Netz und Feuerwehrstange."""
    b, _ = neu()
    for x, h, d, f in ((-2.6, 1.8, 4, ROT), (2.6, 1.4, 3.4, BLAU)):
        turmpfosten(b, x, 0, 0.85, d - 0.9, f)
        podest(b, x, 0, h, 0.82)
        spitzdach(b, f, x, 0, d - 0.95, 1.15, 0.9)
        bruestung(b, f, x - 0.85, -0.85, x + 0.85, -0.85, h)
    bruestung(b, ROT, -3.45, -0.85, -3.45, 0.2, 1.8, 0.8, 4)
    for s in (-1, 1):
        bruestung(b, ROT, -2.6 + s * 0.85, 0.85, -2.6 + s * 0.34, 0.85, 1.8, 0.8, 2)
    bruestung(b, BLAU, 3.45, -0.85, 3.45, 0.85, 1.4)
    f = lambda t: (-1.75 + 3.5 * t, 1.8 - 0.4 * t - 0.14 * math.sin(t * math.pi))
    for i in range(16):
        x, y = f((i + 0.5) / 16)
        kiste(b, BRETT, x - 0.09, x + 0.09, y - 0.045, y, -0.45, 0.45)
    for s in (-1, 1):
        for v in (0.02, 0.45, 0.85):
            b.on(SEIL).tube([(f(k / 8)[0], f(k / 8)[1] + v, s * 0.48) for k in range(9)], 0.018, seg=4, caps=False)
        for i in range(0, 17, 2):
            x, y = f(i / 16)
            rohr(b, SEIL, (x, y, s * 0.48), (x, y + 0.85, s * 0.48), r=0.01, seg=3, caps=False)
    rutschbahn(b, -2.6, 1.8, 0.85, 2.9)
    stufenweg(b, 2.6, 3.0, 2.6, 0.85, 1.4, 0.95)
    geflecht(b, SEIL, [(-3.5, 0.05, -2.2), (-1.7, 0.05, -2.2), (-1.75, 2.55, -0.9), (-3.45, 2.55, -0.9)], 6, 8, 0.013, 4)
    rohr(b, EDEL, (-4.1, -0.3, 0.5), (-4.1, 3.0, 0.5), (-3.45, 3.05, 0.5), r=0.03, seg=7)
    return b.t.skins


def rutsche():
    """Einzelrutsche mit Leiter."""
    b, _ = neu()
    kiste(b, BRETT, -0.33, 0.33, 1.75, 1.8, -1.55, -1.0)
    for s in (-1, 1):
        rohr(b, T, (s * 0.3, -0.3, -2.3), (s * 0.3, 1.8, -1.55), (s * 0.3, 2.55, -1.4), (s * 0.3, 2.5, -1.0), (s * 0.3, 1.85, -0.85), r=0.028, seg=6)
        rohr(b, ZINK, (s * 0.3, -0.3, -1.1), (s * 0.3, 1.76, -1.1), r=0.03)
    for k in range(7):
        t = (k + 0.5) / 7
        kiste(b, ZINK, -0.3, 0.3, 1.8 * t - 0.02, 1.8 * t + 0.02, lerp(-2.27, -1.58, t) - 0.06, lerp(-2.27, -1.58, t) + 0.06)
    rutschbahn(b, 0, 1.8, -1.0, 2.4)
    return b.t.skins


def seilpyramide():
    """Kletternetz um einen 4,5 m hohen Mast mit sechs Abspannungen."""
    b, _ = neu()
    rohr(b, T, (0, -0.4, 0), (0, 4.5, 0), r=0.08, seg=10)
    b.on(T).ellipsoid((0, 4.55, 0), (0.14, 0.12, 0.14), 8, 6)
    n, R = 6, 3.1
    P = lambda k, t: (R * (1 - t) * math.cos(k / n * TAU), 0.25 + 4.2 * t, R * (1 - t) * math.sin(k / n * TAU))
    for k in range(n):
        x, _y, z = P(k, 0)
        rohr(b, ZINK, (x * 1.06, -0.1, z * 1.06), (x, 0.25, z), r=0.03)
        rohr(b, SEIL, P(k, 0), P(k, 0.97), r=0.018, seg=4, caps=False)
        for j in range(8):
            t = j / 9
            p, q = P(k, t), P((k + 1) % n, t)
            rohr(b, SEIL, p, ((p[0] + q[0]) / 2, p[1] - 0.05, (p[2] + q[2]) / 2), q, r=0.012, seg=3, caps=False)
            u = P((k + 1) % n, t + 1 / 9)
            v = P(k, t + 1 / 9)
            rohr(b, SEIL, ((p[0] + q[0]) / 2, p[1] - 0.05, (p[2] + q[2]) / 2), ((u[0] + v[0]) / 2, u[1] - 0.05, (u[2] + v[2]) / 2), r=0.012, seg=3, caps=False)
            if j % 2:
                rohr(b, SEIL, p, (0, p[1] + 0.1, 0), r=0.012, seg=3, caps=False)
    return b.t.skins


def klettergeruest():
    """Gerüst aus Stahlrohr mit Hangelleiter, wie auf älteren Schulhöfen."""
    b, _ = neu()
    for x in (-1.4, 1.4):
        for z in (-0.6, 0.6):
            rohr(b, T, (x, -0.4, z), (x, 2.2, z), r=0.035, seg=7)
        for y in (0.4, 0.8, 1.2, 1.6, 2.0):
            rohr(b, T, (x, y, -0.6), (x, y, 0.6), r=0.02, seg=5, caps=False)
    for z in (-0.6, 0.6):
        rohr(b, T, (-1.4, 2.2, z), (1.4, 2.2, z), r=0.035, seg=7)
    for k in range(1, 8):
        rohr(b, ZINK, (-1.4 + k * 0.35, 2.2, -0.6), (-1.4 + k * 0.35, 2.2, 0.6), r=0.02, seg=5, caps=False)
    return b.t.skins


def reckstangen():
    b, _ = neu()
    for x, h in ((-1.45, 1.75), (0, 1.75), (1.45, 1.35)):
        rohr(b, HOLZ, (x, -0.4, 0), (x, h + 0.12, 0), r=0.065, seg=8)
    rohr(b, EDEL, (-1.45, 1.7, 0), (0, 1.7, 0), r=0.018, seg=6)
    rohr(b, EDEL, (0, 1.25, 0), (1.45, 1.25, 0), r=0.018, seg=6)
    return b.t.skins


def wippe():
    b, _ = neu()
    rohr(b, ZINK, (-0.22, 0.42, 0), (0.22, 0.42, 0), r=0.05, seg=8)
    for s in (-1, 1):
        rohr(b, ZINK, (s * 0.2, -0.3, 0), (s * 0.2, 0.45, 0), r=0.045)
    f = lambda z: 0.47 + z * 0.17
    b.on(HOLZ).tube([(0, f(-1.7), -1.7), (0, f(1.7), 1.7)], 0.075, seg=8)
    for s in (-1, 1):
        z = s * 1.45
        platte(b, T, [(-0.16, f(z) + 0.1, z - 0.18), (0.16, f(z) + 0.1, z - 0.18), (0.16, f(z) + 0.1, z + 0.18), (-0.16, f(z) + 0.1, z + 0.18)], 0.04)
        rohr(b, ZINK, (-0.2, f(z) + 0.36, z - s * 0.33), (0.2, f(z) + 0.36, z - s * 0.33), r=0.016, seg=5)
        rohr(b, ZINK, (0, f(z) + 0.05, z - s * 0.33), (0, f(z) + 0.36, z - s * 0.33), r=0.016, seg=5)
        b.on(SCHWARZ).tube([(0.0, 0.02 + 0.13 * math.sin(k / 8 * math.pi), z + 0.16 * math.cos(k / 8 * math.pi)) for k in range(9)], 0.05, seg=6)
    return b.t.skins


def federtier(umriss, farbe, akzent, auge):
    def bau():
        b, _ = neu()
        b.on(SCHWARZ).tube([(0.1 * math.cos(k * 0.9), 0.02 + k * 0.0125, 0.1 * math.sin(k * 0.9)) for k in range(31)], 0.016, seg=4)
        kiste(b, 0x4a4d50, -0.17, 0.17, 0.4, 0.43, -0.2, 0.2)
        cy = sum(v for _a, v in umriss) / len(umriss)
        cz = sum(a for a, _v in umriss) / len(umriss)
        for s in (-0.13, 0.13):
            for e in (-1, 1):
                for (a, v), (c, w) in zip(umriss, umriss[1:] + umriss[:1]):
                    b.on(farbe).face([(s + e * 0.02, v, a), (s + e * 0.02, w, c), (s + e * 0.02, cy, cz)], (e, 0, 0))
            for (a, v), (c, w) in zip(umriss, umriss[1:] + umriss[:1]):
                b.on(akzent).face([(s - 0.02, v, a), (s + 0.02, v, a), (s + 0.02, w, c), (s - 0.02, w, c)], (0, (v + w) / 2 - cy, (a + c) / 2 - cz))
            b.on(SCHWARZ).ellipsoid((s * 1.17, auge[1], auge[0]), (0.012, 0.028, 0.028), 6, 4)
        kiste(b, akzent, -0.15, 0.15, 0.69, 0.73, -0.2, 0.12)
        for y, z in ((0.92, 0.26), (0.52, 0.2)):
            rohr(b, SCHWARZ, (-0.28, y, z), (0.28, y, z), r=0.018)
        return b.t.skins
    return bau


def karussell():
    """Drehscheibe mit Sitzbank und Griffrad."""
    b, _ = neu()
    b.dreh(T, 0, 0, [(0.95, 0.06), (0.95, 0.13), (0.93, 0.14), (0.001, 0.14)], 20)
    b.dreh(ZINK, 0, 0, [(0.05, 0.1), (0.05, 0.75)], 8, False)
    b.on(EDEL).tube([(0.3 * math.cos(k / 14 * TAU), 0.76, 0.3 * math.sin(k / 14 * TAU)) for k in range(15)], 0.022, seg=6, caps=False)
    for k in range(4):
        w = (k + 0.5) / 4 * TAU
        p = [(r * math.cos(w + d), 0.47, r * math.sin(w + d)) for r, d in ((0.52, -0.5), (0.85, -0.5), (0.9, 0), (0.85, 0.5), (0.52, 0.5))]
        platte(b, BRETT, p, 0.04)
        rohr(b, EDEL, (0.7 * math.cos(w), 0.13, 0.7 * math.sin(w)), (0.7 * math.cos(w), 0.45, 0.7 * math.sin(w)), r=0.025)
        rohr(b, EDEL, (0.0, 0.75, 0.0), (0.3 * math.cos(w), 0.76, 0.3 * math.sin(w)), r=0.015, seg=5)
    return b.t.skins


def sandbagger():
    b, _ = neu()
    rohr(b, ZINK, (0, -0.3, 0), (0, 0.55, 0), r=0.05, seg=8)
    platte(b, SCHWARZ, [(-0.17, 0.6, -0.36), (0.17, 0.6, -0.36), (0.17, 0.6, -0.06), (-0.17, 0.6, -0.06)], 0.05)
    for s in (-0.05, 0.05):
        rohr(b, T, (s, 0.55, 0), (s, 0.95, 0.35), (s, 0.7, 0.8), r=0.022, seg=5)
        rohr(b, SCHWARZ, (s * 3, 0.6, 0.0), (s * 3, 0.95, 0.05), r=0.013, seg=5)
    b.on(T).grid([[(x, 0.68 - 0.02 * abs(k), 0.8 + 0.07 * k) for k in range(3)] + [(x, 0.4, 0.85), (x, 0.38, 0.7)] for x in (-0.12, 0.12)], (0, 0, 1))
    b.on(T).grid([[(x, 0.68 - 0.02 * abs(k), 0.79 + 0.07 * k) for k in range(3)] + [(x, 0.41, 0.84), (x, 0.39, 0.69)] for x in (-0.12, 0.12)], (0, 0, -1))
    return b.t.skins


def sandtisch():
    b, _ = neu()
    for x in (-0.5, 0.5):
        rohr(b, HOLZ, (x, -0.3, 0), (x, 0.52, 0), r=0.06, seg=8)
    kiste(b, BRETT, -0.62, 0.62, 0.52, 0.57, -0.36, 0.36)
    for s in (-1, 1):
        kiste(b, HOLZ, -0.62, 0.62, 0.57, 0.64, min(s * 0.33, s * 0.38), max(s * 0.33, s * 0.38))
    b.on(0xcdb386).ellipsoid((-0.2, 0.57, 0.05), (0.2, 0.09, 0.17), 8, 4)
    b.dreh(ROT, 0.25, -0.05, [(0.06, 0.57), (0.08, 0.7), (0.07, 0.7)], 8)
    rohr(b, HOLZ, (0.55, 0.5, -0.3), (0.55, 1.35, -0.3), (0.55, 1.4, 0.3), r=0.035)
    rohr(b, ZINK, (0.55, 1.38, 0.2), (0.55, 0.95, 0.2), r=0.008, seg=3)
    b.dreh(ZINK, 0.55, 0.2, [(0.07, 0.75), (0.1, 0.94), (0.09, 0.94)], 8)
    return b.t.skins


def spielhaus():
    """Holzhütte mit Fenstern, Bank und Satteldach."""
    b, _ = neu()
    for x in (-0.8, 0.8):
        for z in (-0.6, 0.55):
            kiste(b, HOLZ, x - 0.05, x + 0.05, -0.3, 1.3, z - 0.05, z + 0.05)
    for k in range(6):
        y = 0.05 + k * 0.2
        kiste(b, BRETT, -0.8, 0.8, y, y + 0.185, -0.63, -0.6)
        for s in (-1, 1):
            if k in (3, 4):
                for z0, z1 in ((-0.6, -0.28), (0.2, 0.55)):
                    kiste(b, BRETT, min(s * 0.83, s * 0.8), max(s * 0.83, s * 0.8), y, y + 0.185, z0, z1)
            else:
                kiste(b, BRETT, min(s * 0.83, s * 0.8), max(s * 0.83, s * 0.8), y, y + 0.185, -0.6, 0.55)
    for s in (-1, 1):
        if s:
            for k in range(3):
                kiste(b, BRETT, min(s * 0.8, s * 0.36), max(s * 0.8, s * 0.36), 0.05 + k * 0.2, 0.235 + k * 0.2, 0.55, 0.58)
        b.on(T).face([(s * 1.05, 1.18, -0.8), (s * 1.05, 1.18, 0.75), (0, 1.75, 0.75), (0, 1.75, -0.8)], (s, 1.6, 0))
        b.on(T).face([(s * 1.05, 1.15, -0.8), (s * 1.05, 1.15, 0.75), (0, 1.72, 0.75), (0, 1.72, -0.8)], (-s, -1.6, 0))
    for z, n in ((-0.62, -1), (0.57, 1)):
        for e in (0, 1):
            b.on(BRETT).face([(-0.82, 1.28, z + 0.02 * e), (0.82, 1.28, z + 0.02 * e), (0, 1.7, z + 0.02 * e)], (0, 0, 1 if e else -1))
    kiste(b, HOLZ, -0.75, 0.75, 0.3, 0.34, -0.58, -0.3)
    return b.t.skins


def balancierbalken():
    b, _ = neu()
    b.on(HOLZ).tube([(-1.9, 0.27, 0), (0, 0.3, 0), (1.9, 0.27, 0)], 0.1, seg=9)
    for x in (-1.4, 1.4):
        rohr(b, DUNKEL, (x, -0.3, 0), (x, 0.2, 0), r=0.09, seg=8)
    return b.t.skins


def seilbahn():
    """Seilbahn 26 m (wird in z gestreckt): zwei Böcke, Tragseil, Laufkatze mit Tellersitz."""
    b, _ = neu()
    for z in (-13, 13):
        for s in (-1, 1):
            rohr(b, HOLZ, (s * 0.75, -0.4, z), (s * 0.12, 3.4, z), r=0.09, seg=8)
        rohr(b, ZINK, (-0.2, 3.3, z), (0.2, 3.3, z), r=0.04)
    b.on(ZINK).tube([(0, 3.3 - 0.75 * math.sin((k / 12) * math.pi), -13 + 26 * k / 12) for k in range(13)], 0.012, seg=4, caps=False)
    rohr(b, SCHWARZ, (0, 2.72, -7), (0, 0.62, -7), r=0.014, seg=4)
    kiste(b, ZINK, -0.06, 0.06, 2.68, 2.84, -7.15, -6.85)
    b.dreh(SCHWARZ, 0, -7, [(0.001, 0.5), (0.17, 0.52), (0.17, 0.58), (0.001, 0.62)], 10)
    return b.t.skins


def spielplatzschild():
    b, _ = neu()
    rohr(b, ZINK, (0, -0.3, 0), (0, 2.05, 0), r=0.03)
    kiste(b, 0xeef0ec, -0.25, 0.25, 1.25, 2.0, 0.03, 0.05)
    tafel(b, GRUEN, -0.25, 0.25, 1.78, 2.0, 0.052)
    text(b, WEISS, 'SPIELPLATZ', 0, 1.86, 0.054, 0.06, 1, 0.2, 0.85)
    for k in range(4):
        tafel(b, 0x7f8784, -0.19, 0.19 - 0.05 * (k % 2), 1.62 - k * 0.09, 1.645 - k * 0.09, 0.052)
    return b.t.skins


def sandkasten():
    """Einfassung aus Rundholz mit Sitzecken (3 × 3 m, wird gestreckt)."""
    b, _ = neu()
    for s in (-1, 1):
        rohr(b, HOLZ, (-1.5, 0.1, s * 1.5), (1.5, 0.1, s * 1.5), r=0.11, seg=8)
        rohr(b, HOLZ, (s * 1.5, 0.1, -1.5), (s * 1.5, 0.1, 1.5), r=0.11, seg=8)
        for t in (-1, 1):
            platte(b, BRETT, [(s * 1.55, 0.26, t * 1.55), (s * 0.9, 0.26, t * 1.55), (s * 1.55, 0.26, t * 0.9)], 0.05)
    b.on(0xcdb386).face([(-1.45, 0.05, -1.45), (1.45, 0.05, -1.45), (1.45, 0.05, 1.45), (-1.45, 0.05, 1.45)], (0, 1, 0))
    b.on(0xc6aa7c).ellipsoid((0.4, 0.05, -0.3), (0.5, 0.14, 0.4), 9, 4)
    b.dreh(ROT, -0.5, 0.5, [(0.07, 0.05), (0.1, 0.22), (0.09, 0.22)], 9)
    return b.t.skins


# ---------------------------------------------------------------- Sport

def tor(b2, h, tief, oben, r=0.055, nx=14, ny=6, bg=2):
    """Fußballtor mit Netz: Mündung bei z = 0 nach +z."""
    def bau():
        b, _ = neu()
        b.on(WEISS).tube([(-b2, -0.2, 0), (-b2, h, 0), (b2, h, 0), (b2, -0.2, 0)], r, seg=7)
        for s in (-1, 1):
            rohr(b, HELL, (s * b2, h, 0), (s * b2, h, -oben), (s * b2, 0.04, -tief), (s * b2, 0.04, 0), r=0.022, seg=5, caps=False)
            geflecht(b, NETZ, [(s * b2, 0.04, 0), (s * b2, 0.04, -tief), (s * b2, h, -oben), (s * b2, h, 0)], 4, ny, 0.005)
        rohr(b, HELL, (-b2, 0.04, -tief), (b2, 0.04, -tief), r=0.022, seg=5)
        geflecht(b, NETZ, [(-b2, 0.04, -tief), (b2, 0.04, -tief), (b2, h, -oben), (-b2, h, -oben)], nx, ny, 0.005, 3, 0)
        geflecht(b, NETZ, [(-b2, h, -oben), (b2, h, -oben), (b2, h, 0), (-b2, h, 0)], nx, bg, 0.005)
        return b.t.skins
    return bau


def bolztor():
    """Stahltor mit Stabgitter für Bolzplätze."""
    b, _ = neu()
    b.on(T).tube([(-1.5, -0.3, 0), (-1.5, 2, 0), (1.5, 2, 0), (1.5, -0.3, 0)], 0.05, seg=7)
    b.on(T).tube([(-1.5, -0.3, -1), (-1.5, 2, -1), (1.5, 2, -1), (1.5, -0.3, -1)], 0.035, seg=6)
    for s in (-1, 1):
        rohr(b, T, (s * 1.5, 2, 0), (s * 1.5, 2, -1), r=0.035)
        for k in range(1, 7):
            rohr(b, ZINK, (s * 1.5, 0, -k / 7), (s * 1.5, 2, -k / 7), r=0.01, seg=4, caps=False)
    for k in range(1, 20):
        rohr(b, ZINK, (-1.5 + k * 0.15, 0.02, -1), (-1.5 + k * 0.15, 2, -1), (-1.5 + k * 0.15, 2, 0), r=0.01, seg=4, caps=False)
    for y in (0.5, 1.0, 1.5):
        rohr(b, ZINK, (-1.5, y, -1), (1.5, y, -1), r=0.012, seg=4, caps=False)
    return b.t.skins


def basketballkorb():
    """Mast mit Ausleger, Brett und Kettennetz; der Korb hängt über z = 0, Feld liegt vorn."""
    b, _ = neu()
    rohr(b, T, (0, -0.4, -1.25), (0, 2.7, -1.25), (0, 3.2, -0.62), r=0.075, seg=8)
    kiste(b, 0xdedfdb, -0.9, 0.9, 2.9, 3.95, -0.6, -0.55)
    for x0, x1, y0, y1 in ((-0.9, 0.9, 2.9, 2.95), (-0.9, 0.9, 3.9, 3.95), (-0.9, -0.85, 2.9, 3.95), (0.85, 0.9, 2.9, 3.95), (-0.3, 0.3, 3.05, 3.1), (-0.3, 0.3, 3.45, 3.5), (-0.3, -0.25, 3.05, 3.5), (0.25, 0.3, 3.05, 3.5)):
        tafel(b, ROT, x0, x1, y0, y1, -0.546)
    R = 0.225
    b.on(ORANGE).tube([(R * math.cos(k / 14 * TAU), 3.05, R * math.sin(k / 14 * TAU) - 0.1) for k in range(15)], 0.014, seg=5, caps=False)
    rohr(b, ORANGE, (-0.08, 3.05, -0.31), (-0.08, 3.05, -0.55), r=0.014, seg=4)
    rohr(b, ORANGE, (0.08, 3.05, -0.31), (0.08, 3.05, -0.55), r=0.014, seg=4)
    for k in range(9):
        w, v = k / 9 * TAU, (k + 1) / 9 * TAU
        rohr(b, NETZ, (R * math.cos(w), 3.04, R * math.sin(w) - 0.1), (0.15 * math.cos(v), 2.82, 0.15 * math.sin(v) - 0.1), (0.12 * math.cos(w), 2.62, 0.12 * math.sin(w) - 0.1), r=0.006, seg=3, caps=False)
    return b.t.skins


def tennisnetz():
    b, _ = neu()
    for s in (-1, 1):
        rohr(b, GRUEN, (s * 6.4, -0.3, 0), (s * 6.4, 1.09, 0), r=0.04, seg=8)
        b.on(SCHWARZ).face([(0, 0.05, 0.004 * s), (6.4 * s, 0.05, 0.004 * s), (6.4 * s, 0.14, 0.004 * s), (0, 0.14, 0.004 * s)], (0, 0, 1))
    y = lambda x: 0.914 + 0.156 * abs(x) / 6.4
    for k in range(-32, 33):
        x = k * 0.2
        rohr(b, 0x2c3130, (x, 0.05, 0), (x, y(x), 0), r=0.007, seg=3, caps=False)
    for j in range(1, 7):
        rohr(b, 0x2c3130, (-6.4, 0.14 * j, 0), (0, 0.125 * j, 0), (6.4, 0.14 * j, 0), r=0.007, seg=3, caps=False)
    for e in (-1, 1):
        for s in (-1, 1):
            b.on(WEISS).face([(0, 0.86, 0.012 * e), (s * 6.4, 1.01, 0.012 * e), (s * 6.4, 1.07, 0.012 * e), (0, 0.92, 0.012 * e)], (0, 0, e))
    kiste(b, WEISS, -0.03, 0.03, 0, 0.9, -0.014, 0.014)
    return b.t.skins


def volleyballnetz():
    b, _ = neu()
    for s in (-1, 1):
        rohr(b, T, (s * 4.72, -0.3, 0), (s * 4.72, 2.5, 0), r=0.05, seg=8)
        rohr(b, ZINK, (s * 4.72, 2.42, 0), (s * 4.25, 2.4, 0), r=0.008, seg=3)
        rohr(b, ZINK, (s * 4.72, 1.45, 0), (s * 4.25, 1.45, 0), r=0.008, seg=3)
    geflecht(b, 0x2c3130, [(-4.25, 1.45, 0), (4.25, 1.45, 0), (4.25, 2.4, 0), (-4.25, 2.4, 0)], 42, 6, 0.006)
    for y in (2.38, 1.42):
        kiste(b, WEISS if y > 2 else BLAU, -4.25, 4.25, y, y + 0.06, -0.012, 0.012)
    return b.t.skins


def tischtennis():
    """Betontischtennisplatte mit Stahlnetz."""
    b, _ = neu()
    kiste(b, 0x5f8a72, -1.37, 1.37, 0.69, 0.76, -0.7625, 0.7625)
    kiste(b, WEISS, -1.375, 1.375, 0.758, 0.7615, -0.765, -0.745)
    kiste(b, WEISS, -1.375, 1.375, 0.758, 0.7615, 0.745, 0.765)
    for s in (-1, 1):
        kiste(b, WEISS, min(s * 1.375, s * 1.355), max(s * 1.375, s * 1.355), 0.758, 0.7615, -0.765, 0.765)
        kiste(b, BETON, s * 0.85 - 0.14, s * 0.85 + 0.14, -0.2, 0.69, -0.45, 0.45)
    kiste(b, WEISS, -1.36, 1.36, 0.758, 0.761, -0.008, 0.008)
    kiste(b, STAHL, -0.012, 0.012, 0.76, 0.92, -0.8, 0.8)
    return b.t.skins


def flutlicht():
    """Lichtmast 16 m mit sechs Strahlern, leuchtet nach +z."""
    b, _ = neu()
    b.on(ZINK).tube([(0, -0.4, 0), (0, 8, 0), (0, 16, 0)], lambda t: lerp(0.17, 0.08, t), seg=9)
    for y in (15.3, 16.0):
        kiste(b, ZINK, -1.3, 1.3, y - 0.04, y + 0.04, 0.02, 0.1)
        for x in (-1.0, 0, 1.0):
            q = [(x - 0.32, y - 0.26, 0.22), (x + 0.32, y - 0.26, 0.22), (x + 0.32, y + 0.2, 0.48), (x - 0.32, y + 0.2, 0.48)]
            b.on('licht#fdf8ea').face(q, (0, -0.5, 1))
            k = (x, y + 0.02, 0.1)
            for i in range(4):
                a, c = q[i], q[(i + 1) % 4]
                b.on(ANTHRAZIT).face([a, c, k], ((a[0] + c[0]) / 2 - x, (a[1] + c[1]) / 2 - y, -0.3))
    kiste(b, 0x7d8386, -0.17, 0.17, 0.6, 1.3, 0.12, 0.3)
    return b.t.skins


def spielerbank():
    """Auswechselbank mit gebogenem Dach aus Kunststoff."""
    b, _ = neu()
    q = [(0, -0.72), (1.35, -0.72), (1.85, -0.55), (2.08, -0.15), (2.12, 0.45)]
    for e in (1, -1):
        b.on(0xb9c6cc).grid([[(x, y - 0.01 * (e < 0), z + 0.01 * (e < 0)) for y, z in q] for x in (-2.45, 2.45)], (0, 0.3 * e, -e) if e > 0 else (0, -0.4, 1))
    for x in (-2.45, -0.82, 0.82, 2.45):
        b.on(ANTHRAZIT).tube([(x, y, z) for y, z in q], 0.03, seg=5)
    for x in (-2.45, 2.45):
        for e in (-1, 1):
            b.on(0xb9c6cc).face([(x + 0.004 * e, 0.1, -0.7), (x + 0.004 * e, 0.1, 0.1), (x + 0.004 * e, 1.6, 0.3), (x + 0.004 * e, 2.05, 0.2), (x + 0.004 * e, 1.85, -0.55), (x + 0.004 * e, 1.35, -0.7)], (e, 0, 0))
    for k in range(9):
        x = -2.12 + k * 0.53
        kiste(b, T, x - 0.2, x + 0.2, 0.4, 0.45, -0.55, -0.15)
        kiste(b, T, x - 0.2, x + 0.2, 0.45, 0.8, -0.58, -0.54)
    kiste(b, ZINK, -2.4, 2.4, 0.34, 0.4, -0.42, -0.32)
    return b.t.skins


def eckfahne():
    b, _ = neu()
    rohr(b, WEISS, (0, 0, 0), (0, 1.5, 0), r=0.013, seg=5)
    for e in (-1, 1):
        b.on(ROT).face([(0, 1.5, 0.002 * e), (0, 1.15, 0.002 * e), (0.38, 1.28, 0.06 + 0.002 * e)], (0, 0, e))
    return b.t.skins


def ballfangnetz():
    """Ballfang 4 × 5 m, wird aneinandergereiht."""
    b, _ = neu()
    for x in (-2, 2):
        rohr(b, GRUEN, (x, -0.4, 0), (x, 5.05, 0), r=0.04, seg=7)
    for y in (0.05, 5.0):
        rohr(b, GRUEN, (-2, y, 0), (2, y, 0), r=0.018, seg=5)
    geflecht(b, 0x46604c, [(-2, 0.05, 0), (2, 0.05, 0), (2, 5, 0), (-2, 5, 0)], 20, 25, 0.0055)
    return b.t.skins


def bandenzaun():
    """Barriere am Spielfeldrand: Rohr auf Pfosten (2 m)."""
    b, _ = neu()
    for x in (-1, 1):
        rohr(b, ZINK, (x, -0.3, 0), (x, 1.08, 0), r=0.028)
    rohr(b, ZINK, (-1, 1.08, 0), (1, 1.08, 0), r=0.03, seg=7)
    rohr(b, ZINK, (-1, 0.55, 0), (1, 0.55, 0), r=0.018, seg=5)
    return b.t.skins


def anzeigetafel():
    b, _ = neu()
    for x in (-1.2, 1.2):
        kiste(b, ZINK, x - 0.05, x + 0.05, -0.4, 3.4, -0.05, 0.05)
    kiste(b, 0x23272b, -1.6, 1.6, 2.1, 3.5, 0.05, 0.17)
    text(b, WEISS, 'HEIM', -0.95, 3.2, 0.174, 0.16)
    text(b, WEISS, 'GAST', 0.95, 3.2, 0.174, 0.16)
    text(b, 'licht#ff7a3a', '2:1', 0, 2.5, 0.174, 0.5, 1, 0.22)
    text(b, 'licht#ff7a3a', '67', 0, 2.2, 0.174, 0.2)
    return b.t.skins


def quarterpipe():
    b, _ = neu()
    n, R = 8, 1.45
    lauf = [(0.95 - 1.9 * 0 - (R * math.sin(k / n * 1.32)) * 1.0, R * (1 - math.cos(k / n * 1.32))) for k in range(n + 1)]
    lauf = [(z * 1.0, y * 1.2 / lauf[-1][1]) for z, y in lauf]
    rand = lauf + [(-1.9, 1.2)]
    b.on(0x8a8f92).grid([[(x, y, z) for z, y in rand] for x in (-1.8, 1.8)], (0, 1, 0.3))
    for s in (-1, 1):
        for (z0, y0), (z1, y1) in zip(rand, rand[1:]):
            b.on(BRETT).face([(s * 1.8, y0, z0), (s * 1.8, y1, z1), (s * 1.8, 0, z1), (s * 1.8, 0, z0)], (s, 0, 0))
        rohr(b, ZINK, (s * 1.75, 1.2, -1.88), (s * 1.75, 2.2, -1.88), r=0.025)
    b.on(BRETT).face([(-1.8, 0, -1.9), (1.8, 0, -1.9), (1.8, 1.2, -1.9), (-1.8, 1.2, -1.9)], (0, 0, -1))
    rohr(b, EDEL, (-1.8, 1.21, lauf[-1][0]), (1.8, 1.21, lauf[-1][0]), r=0.028)
    for y in (1.7, 2.2):
        rohr(b, ZINK, (-1.75, y, -1.88), (1.75, y, -1.88), r=0.025)
    return b.t.skins


def skatebank():
    b, _ = neu()
    q = [(-2.3, 0.01), (-0.8, 0.6), (0.8, 0.6), (2.3, 0.01)]
    b.on(0x8a8f92).grid([[(x, y, z) for x, y in q] for z in (-1.2, 1.2)], (0, 1, 0))
    for s in (-1, 1):
        b.on(BRETT).face([(x, y, s * 1.2) for x, y in q] + [(0.8, -0.1, s * 1.2), (-0.8, -0.1, s * 1.2)], (0, 0, s))
        rohr(b, EDEL, (s * 0.8, 0.6, -1.2), (s * 0.8, 0.6, 1.2), r=0.02, seg=5)
    return b.t.skins


def skatestange():
    b, _ = neu()
    for x in (-1.3, 1.3):
        kiste(b, ZINK, x - 0.03, x + 0.03, 0, 0.38, -0.03, 0.03)
        kiste(b, ZINK, x - 0.15, x + 0.15, 0, 0.02, -0.15, 0.15)
    rohr(b, T, (-1.7, 0.4, 0), (1.7, 0.4, 0), r=0.03, seg=8)
    return b.t.skins


def weitsprung():
    """Sandgrube mit Einfassung (3 × 8 m, wird gestreckt)."""
    b, _ = neu()
    b.on(0xd8c294).face([(-1.45, 0.03, -3.95), (1.45, 0.03, -3.95), (1.45, 0.03, 3.95), (-1.45, 0.03, 3.95)], (0, 1, 0))
    for s in (-1, 1):
        kiste(b, 0xc9c5ba, min(s * 1.45, s * 1.55), max(s * 1.45, s * 1.55), -0.1, 0.06, -4.05, 4.05)
        kiste(b, 0xc9c5ba, -1.45, 1.45, -0.1, 0.06, min(s * 3.95, s * 4.05), max(s * 3.95, s * 4.05))
    return b.t.skins


# ---------------------------------------------------------------- Freibad

BETONHELL = 'stein#c9c6bd'


def stufen(b, x, breit, y0, z0, y1, z1, mat=BETONHELL):
    """Freitragende Treppe mit Wangen und Geländer."""
    n = max(3, round(abs(y1 - y0) / 0.2))
    s = 1 if z1 > z0 else -1
    for k in range(n):
        y, z = lerp(y0, y1, (k + 1) / n), lerp(z0, z1, k / n)
        kiste(b, mat, x - breit / 2, x + breit / 2, y - 0.07, y, min(z, z + s * (abs(z1 - z0) / n + 0.05)), max(z, z + s * (abs(z1 - z0) / n + 0.05)))
    for e in (-1, 1):
        u = x + e * breit / 2
        b.on(STAHL).face([(u, y0 - 0.12, z0), (u, y0 + 0.12, z0), (u, y1 + 0.06, z1), (u, y1 - 0.18, z1)], (e, 0, 0))
        b.on(STAHL).face([(u - 0.02 * e, y0 - 0.12, z0), (u - 0.02 * e, y0 + 0.12, z0), (u - 0.02 * e, y1 + 0.06, z1), (u - 0.02 * e, y1 - 0.18, z1)], (-e, 0, 0))
        for h in (0.55, 1.0):
            rohr(b, EDEL, (u, y0 + h, z0), (u, y1 + h, z1), r=0.022, seg=5)
        for t in (0, 0.5, 1):
            y, z = lerp(y0, y1, t), lerp(z0, z1, t)
            rohr(b, EDEL, (u, y, z), (u, y + 1.0, z), r=0.02, seg=5)


def umwehrung(b, x0, x1, z0, z1, y, seiten):
    for a, c, name in (((x0, z0), (x1, z0), 'h'), ((x0, z0), (x0, z1), 'l'), ((x1, z0), (x1, z1), 'r')):
        if name not in seiten:
            continue
        for h in (0.35, 0.7, 1.05):
            rohr(b, EDEL, (a[0], y + h, a[1]), (c[0], y + h, c[1]), r=0.02, seg=5)
        n = max(1, round(math.hypot(c[0] - a[0], c[1] - a[1]) / 1.4))
        for k in range(n + 1):
            x, z = lerp(a[0], c[0], k / n), lerp(a[1], c[1], k / n)
            rohr(b, EDEL, (x, y, z), (x, y + 1.05, z), r=0.02, seg=5)


def sprungturm():
    """Zehnmeterturm aus Beton mit Plattformen auf 5 und 10 m, Brettern auf 1 und 3 m; das Becken liegt vor z = 0."""
    b, _ = neu()
    for s in (-1, 1):
        kiste(b, BETONHELL, s * 1.2 - 0.11, s * 1.2 + 0.11, -0.4, 9.75, -4.2, -0.6)
    for y, vor in ((5, 1.5), (10, 1.7)):
        kiste(b, BETONHELL, -1.35, 1.35, y - 0.25, y, -4.3, vor)
        kiste(b, 0x3f7a96, -1.3, 1.3, y, y + 0.012, -4.25, vor - 0.02)
        umwehrung(b, -1.3, 1.3, -4.25, vor - 0.9, y, 'hl')
        umwehrung(b, -1.3, 1.3, 0.2, vor - 0.9, y, 'r')
    # Treppen rechts: je Geschoss zwei Läufe mit Zwischenpodest hinten
    for y in (0, 5):
        stufen(b, 2.9, 0.9, y, 0.4 if not y else -0.4, y + 2.5, -4.2)
        kiste(b, BETONHELL, 1.4, 3.5, y + 2.38, y + 2.5, -5.3, -4.2)
        umwehrung(b, 1.45, 3.45, -5.25, -4.25, y + 2.5, 'hlr')
        stufen(b, 1.95, 0.9, y + 2.5, -4.2, y + 5, -0.7)
        kiste(b, BETONHELL, 1.35, 3.4, y + 4.85, y + 5, -0.7, 0.2)
        umwehrung(b, 1.35, 3.4, -0.7, 0.2, y + 5, 'r')
    for x, z in ((3.4, -5.2), (1.5, -5.2), (3.35, 0.1)):
        rohr(b, STAHL, (x, -0.4, z), (x, 9.9 if z > 0 else 7.4, z), r=0.07, seg=8)
    for x, y, vor in ((-2.6, 3, 1.7), (-4.4, 1, 1.6)):
        kiste(b, STAHL, x - 0.3, x + 0.3, -0.2, y - 0.12, -2.4, -1.7)
        kiste(b, 0x8fb7c6, x - 0.25, x + 0.25, y - 0.05, y, -2.6, vor)
        for s in (-1, 1):
            rohr(b, EDEL, (x + s * 0.36, y - 0.1, -2.6), (x + s * 0.36, y + 0.95, -2.5), (x + s * 0.36, y + 0.95, -0.4), (x + s * 0.36, y - 0.1, -0.35), r=0.022, seg=5)
            rohr(b, EDEL, (x + s * 0.3, 0, -3.2 - y * 0.1), (x + s * 0.3, y, -2.6), r=0.022, seg=5)
        for k in range(1, y * 3 + 1):
            t = k / (y * 3 + 1)
            kiste(b, STAHL, x - 0.3, x + 0.3, y * t - 0.02, y * t + 0.02, lerp(-3.2 - y * 0.1, -2.6, t) - 0.07, lerp(-3.2 - y * 0.1, -2.6, t) + 0.07)
    return b.t.skins


def sprungbrett(h):
    def bau():
        b, _ = neu()
        kiste(b, BETONHELL, -0.32, 0.32, -0.2, h - 0.12, -2.4 if h > 2 else -2, -1.6 if h > 2 else -1.2)
        z0 = -2.6 if h > 2 else -2.3
        kiste(b, 0x8fb7c6, -0.25, 0.25, h - 0.05, h, z0, 1.65)
        lauf = -4.4 if h > 2 else -3.0
        for s in (-1, 1):
            rohr(b, EDEL, (s * 0.34, 0, lauf), (s * 0.34, h, z0), (s * 0.34, h + 0.95, z0 + 0.1), (s * 0.34, h + 0.95, -0.4), (s * 0.34, h - 0.1, -0.35), r=0.024, seg=5)
            rohr(b, EDEL, (s * 0.34, 0.9, lauf + 0.1), (s * 0.34, h + 0.95, z0 + 0.1), r=0.022, seg=5)
            rohr(b, EDEL, (s * 0.34, 0, lauf + 0.1), (s * 0.34, 0.9, lauf + 0.1), r=0.022, seg=5)
        n = max(3, round(h / 0.25))
        for k in range(1, n):
            t = k / n
            kiste(b, STAHL, -0.33, 0.33, h * t - 0.02, h * t + 0.02, lerp(lauf, z0, t) - 0.1, lerp(lauf, z0, t) + 0.1)
        return b.t.skins
    return bau


def startblock():
    b, _ = neu()
    kiste(b, WEISS, -0.17, 0.17, 0, 0.55, -0.12, 0.12)
    platte(b, 0x3f7a96, [(-0.25, 0.72, -0.3), (0.25, 0.72, -0.3), (0.25, 0.62, 0.32), (-0.25, 0.62, 0.32)], 0.07)
    kiste(b, STAHL, -0.24, -0.2, 0, 0.35, -0.42, -0.1)
    kiste(b, STAHL, 0.2, 0.24, 0, 0.35, -0.42, -0.1)
    kiste(b, STAHL, -0.24, 0.24, 0.3, 0.35, -0.42, -0.16)
    return b.t.skins


def schwimmleine():
    """Trennleine mit Schwimmkörpern, 5 m, wird aneinandergereiht."""
    b, _ = neu()
    for k in range(20):
        x = -2.5 + 0.25 * k
        m = ROT if (k // 4) % 2 else 0xe8e8e4
        b.on(m).tube([(x + 0.02, 0.02, 0), (x + 0.23, 0.02, 0)], 0.055, seg=7)
    return b.t.skins


def beckenleiter():
    """Einstiegsleiter; der Beckenrand liegt bei z = 0, das Wasser bei +z."""
    b, _ = neu()
    for s in (-1, 1):
        rohr(b, EDEL, (s * 0.25, 0, -0.45), (s * 0.25, 0.75, -0.4), (s * 0.25, 0.85, -0.15), (s * 0.25, 0.6, 0.1), (s * 0.25, -1.1, 0.12), r=0.022, seg=6)
    for y in (-0.1, -0.4, -0.7):
        kiste(b, EDEL, -0.25, 0.25, y - 0.015, y + 0.015, 0.06, 0.18)
    return b.t.skins


def wasserrutsche():
    """Kurvenrutsche mit Treppenturm; die Rinne endet bei z = +3 über dem Wasser."""
    b, _ = neu()
    stufen(b, 0, 0.9, 0, -10, 3.5, -6.3)
    kiste(b, STAHL, -0.75, 0.75, 3.38, 3.5, -6.3, -4.8)
    umwehrung(b, -0.72, 0.72, -6.3, -4.9, 3.5, 'lr')
    for x in (-0.68, 0.68):
        for z in (-6.2, -4.9):
            rohr(b, STAHL, (x, -0.4, z), (x, 3.4, z), r=0.055, seg=7)
    w = [(0, 3.5, -4.9), (0.35, 3.2, -4.0), (0.95, 2.6, -2.6), (1.25, 2.1, -1.4), (1.2, 1.65, -0.3), (0.85, 1.2, 0.8), (0.35, 0.8, 1.8), (0.0, 0.5, 2.6), (0.0, 0.42, 3.1)]
    P = []
    for i in range(len(w) - 1):
        for k in range(3):
            t = k / 3
            a, c = w[i], w[i + 1]
            P.append(tuple(lerp(a[j], c[j], t) for j in range(3)))
    P.append(w[-1])
    reihen, aussen = [], []
    for i, p in enumerate(P):
        a, c = P[max(0, i - 1)], P[min(len(P) - 1, i + 1)]
        d = math.hypot(c[0] - a[0], c[2] - a[2]) or 1
        nx, nz = (c[2] - a[2]) / d, -(c[0] - a[0]) / d
        q = [(-0.5, 0.42), (-0.47, 0.2), (-0.32, 0.04), (0, 0), (0.32, 0.04), (0.47, 0.2), (0.5, 0.42)]
        reihen.append([(p[0] + nx * u, p[1] + v, p[2] + nz * u) for u, v in q])
        aussen.append([(p[0] + nx * u * 1.06, p[1] + v - 0.04, p[2] + nz * u * 1.06) for u, v in q])
    b.on(T).grid(reihen, (0, 1, 0))
    b.on(T).grid(aussen, (0, -1, 0))
    for k in (0, 6):
        b.on(WEISS).tube([r[k] for r in reihen], 0.03, seg=5)
    for i in (7, 13):
        p = P[i]
        rohr(b, STAHL, (p[0], -0.8, p[2]), (p[0], p[1] - 0.02, p[2]), r=0.06, seg=7)
    return b.t.skins


def breitrutsche():
    """Familienrutsche aus Edelstahl, 2,6 m breit; endet bei z = +1,8 im Wasser."""
    b, _ = neu()
    stufen(b, 0, 2.6, 0, -6.4, 2, -4.2)
    kiste(b, STAHL, -1.45, 1.45, 1.9, 2, -4.2, -3.1)
    umwehrung(b, -1.42, 1.42, -4.2, -3.2, 2, 'lr')
    for x in (-1.35, 1.35):
        for z in (-4.1, -3.2):
            rohr(b, STAHL, (x, -0.4, z), (x, 1.95, z), r=0.05, seg=7)
    n = 12
    bahn = [(-3.1 + 4.6 * k / n, lerp(2, 0.22, k / n - math.sin(TAU * k / n) / TAU * 0.6)) for k in range(n + 1)] + [(1.9, 0.18)]
    q = [(-1.35, 0.35), (-1.3, 0.05), (-1.22, 0), (1.22, 0), (1.3, 0.05), (1.35, 0.35)]
    b.on(EDEL).grid([[(u, y + v, z) for u, v in q] for z, y in bahn], (0, 1, 0))
    b.on(STAHL).grid([[(u * 1.03, y + v - 0.05, z) for u, v in q] for z, y in bahn], (0, -1, 0))
    for s in (-1, 1):
        b.on(EDEL).tube([(s * 1.35, y + 0.35, z) for z, y in bahn], 0.03, seg=5)
    b.on(EDEL).tube([(0, y + 0.03, z) for z, y in bahn], 0.03, seg=5)
    return b.t.skins


def aufsichtsturm():
    """Hochsitz der Badeaufsicht mit Dach und Leiter."""
    b, _ = neu()
    for x in (-0.7, 0.7):
        for z in (-0.7, 0.7):
            rohr(b, STAHL, (x, -0.3, z), (x, 2.1, z), r=0.045, seg=7)
            rohr(b, STAHL, (x, 2.1, z), (x, 4.1, z), r=0.03)
    kiste(b, BRETT, -0.8, 0.8, 2.05, 2.12, -0.8, 0.8)
    for (x0, x1, z0, z1) in ((-0.8, 0.8, 0.76, 0.8), (-0.8, -0.76, -0.8, 0.8), (0.76, 0.8, -0.8, 0.8)):
        kiste(b, WEISS, x0, x1, 2.12, 2.95, z0, z1)
        kiste(b, ROT, x0 - 0.005, x1 + 0.005, 2.62, 2.8, z0 - 0.005, z1 + 0.005)
    kiste(b, WEISS, -1.0, 1.0, 4.1, 4.2, -1.0, 1.0)
    kiste(b, 0x44525c, -0.25, 0.25, 2.55, 2.6, -0.3, 0.15)
    for s in (-1, 1):
        rohr(b, EDEL, (s * 0.22, 0, -1.3), (s * 0.22, 3.0, -0.85), r=0.02, seg=5)
    for k in range(1, 8):
        rohr(b, EDEL, (-0.22, k * 0.27, -1.3 + k * 0.04), (0.22, k * 0.27, -1.3 + k * 0.04), r=0.016, seg=5)
    b.on(ORANGE).tube([(0.95 + 0.0 * k, 1.35 + 0.26 * math.sin(k / 12 * TAU), 0.26 * math.cos(k / 12 * TAU)) for k in range(13)], 0.05, seg=6, caps=False)
    return b.t.skins


def dusche():
    b, _ = neu()
    platte(b, 0x9fb4ba, [(-0.6, 0.02, -0.4), (0.6, 0.02, -0.4), (0.6, 0.02, 0.8), (-0.6, 0.02, 0.8)], 0.2)
    rohr(b, EDEL, (0, 0, 0), (0, 2.25, 0), (0, 2.3, 0.25), r=0.045, seg=8)
    b.dreh(EDEL, 0, 0.28, [(0.03, 2.3), (0.09, 2.24), (0.09, 2.22), (0.001, 2.22)], 9)
    b.on(BLAU).ellipsoid((0, 1.15, 0.05), (0.04, 0.04, 0.03), 6, 4)
    return b.t.skins


def umkleide():
    """Doppelkabine mit Schwingtüren."""
    b, _ = neu()
    kiste(b, WEISS, -1.4, 1.4, 0.15, 2.0, -0.75, -0.7)
    for x in (-1.4, -0.02, 1.36):
        kiste(b, WEISS, x, x + 0.04, 0.15, 2.0, -0.75, 0.75)
        for z in (-0.72, 0.72):
            kiste(b, STAHL, x, x + 0.04, -0.2, 2.1, z - 0.02, z + 0.02)
    for x0, x1 in ((-1.3, -0.1), (0.1, 1.3)):
        kiste(b, T, x0, x1, 0.35, 1.85, 0.7, 0.74)
        kiste(b, BRETT, x0, x1, 0.44, 0.48, -0.7, -0.4)
    platte(b, WEISS, [(-1.55, 2.2, -0.9), (1.55, 2.2, -0.9), (1.55, 2.12, 0.9), (-1.55, 2.12, 0.9)], 0.06)
    return b.t.skins


def badeliege():
    b, _ = neu()
    for x in (-0.3, 0.3):
        b.on(WEISS).tube([(x, 0.3, 0.95), (x, 0.3, -0.3), (x, 0.72, -0.95)], 0.022, seg=5)
        for z in (-0.3, 0.7):
            rohr(b, WEISS, (x, 0, z), (x, 0.3, z), r=0.02, seg=5)
    for k in range(9):
        kiste(b, T, -0.29, 0.29, 0.305, 0.32, -0.28 + k * 0.135, -0.17 + k * 0.135)
    platte(b, T, [(-0.29, 0.33, -0.32), (0.29, 0.33, -0.32), (0.29, 0.73, -0.93), (-0.29, 0.73, -0.93)], 0.015, (0, 1, 0.6))
    return b.t.skins


def badeschirm():
    b, _ = neu()
    rohr(b, WEISS, (0, 0, 0), (0, 2.45, 0), r=0.022)
    b.dreh(BETON, 0, 0, [(0.25, 0), (0.24, 0.08), (0.05, 0.1)], 12)
    r, y = 1.3, 2.02
    for k in range(10):
        a, e = k / 10 * TAU, (k + 1) / 10 * TAU
        p, q = (r * math.cos(a), y, r * math.sin(a)), (r * math.cos(e), y, r * math.sin(e))
        m = T if k % 2 else 0xe9e6dc
        b.on(m).face([p, q, (0, 2.42, 0)], (p[0] + q[0], 1.5, p[2] + q[2]))
        b.on(m).face([p, q, (0, 2.4, 0)], (0, -1, 0))
        for s in (1, -1):
            b.on(m).face([p, q, (q[0], y - 0.13, q[2]), (p[0], y - 0.13, p[2])], ((p[0] + q[0]) * s, 0, (p[2] + q[2]) * s))
    return b.t.skins


def drehkreuz():
    b, _ = neu()
    for s in (-1, 1):
        kiste(b, STAHL, s * 1.0 - 0.1, s * 1.0 + 0.1, 0, 1.05, -0.3, 0.3)
        for k in range(3):
            w = k / 3 * TAU + 0.3
            rohr(b, EDEL, (s * 0.88, 0.95, 0), (s * 0.35, 0.95 + 0.25 * math.sin(w) - 0.1, 0.35 * math.cos(w)), r=0.02, seg=5)
    kiste(b, T, -1.3, 1.3, 2.3, 2.75, -0.05, 0.05)
    text(b, WEISS, 'FREIBAD', 0, 2.42, 0.055, 0.2)
    text(b, WEISS, 'FREIBAD', 0, 2.42, -0.055, 0.2, -1)
    for s in (-1, 1):
        rohr(b, STAHL, (s * 1.25, -0.2, 0), (s * 1.25, 2.75, 0), r=0.04)
    return b.t.skins


# ---------------------------------------------------------------- Schule

def schulschild(art):
    """Tafel an der Einfahrt: Art der Schule, Balken für den Namen, bunte Kante."""
    def bau():
        b, _ = neu()
        for x in (-0.85, 0.85):
            rohr(b, ANTHRAZIT, (x, -0.3, 0), (x, 1.85, 0), r=0.035)
        kiste(b, 0xf0efe8, -0.9, 0.9, 0.85, 1.75, -0.03, 0.03)
        for s in (-1, 1):
            z = s * 0.033
            tafel(b, T, -0.9, 0.9, 1.6, 1.75, z, s)
            text(b, 0x2c3a4a, art, 0, 1.3, z, 0.17 if len(art) < 9 else 0.13, s, 0.2, 0.8 if len(art) > 10 else 0.95)
            tafel(b, 0x7f8a92, -0.6, 0.6, 1.14, 1.17, z, s)
            tafel(b, 0x7f8a92, -0.45, 0.45, 1.04, 1.07, z, s)
            for k, m in enumerate((ROT, GELB, GRUEN, BLAU)):
                tafel(b, m, -0.9 + k * 0.45, -0.45 + k * 0.45, 0.85, 0.9, z, s)
        return b.t.skins
    return bau


def rundbank():
    """Achteckige Bank um einen Baum (oder frei auf dem Hof)."""
    b, _ = neu()
    for k in range(8):
        a, e = (k + 0.02) / 8 * TAU, (k + 0.98) / 8 * TAU
        for r0, r1 in ((0.55, 0.7), (0.72, 0.87), (0.89, 1.04)):
            platte(b, BRETT, [(r0 * math.cos(a), 0.46, r0 * math.sin(a)), (r1 * math.cos(a), 0.46, r1 * math.sin(a)), (r1 * math.cos(e), 0.46, r1 * math.sin(e)), (r0 * math.cos(e), 0.46, r0 * math.sin(e))], 0.04)
        w = k / 8 * TAU
        rohr(b, ANTHRAZIT, (0.6 * math.cos(w), 0, 0.6 * math.sin(w)), (0.6 * math.cos(w), 0.4, 0.6 * math.sin(w)), (1.0 * math.cos(w), 0.4, 1.0 * math.sin(w)), (1.0 * math.cos(w), 0, 1.0 * math.sin(w)), r=0.025, seg=5)
    return b.t.skins


def sitzstufen():
    """Zwei Reihen Sitzblöcke aus Beton mit Holzauflagen."""
    b, _ = neu()
    kiste(b, BETON, -2.5, 2.5, -0.3, 0.76, -0.9, 0)
    kiste(b, BETON, -2.5, 2.5, -0.3, 0.38, 0, 0.6)
    for y, z in ((0.76, -0.55), (0.38, 0.12)):
        for x in (-1.65, 0, 1.65):
            for k in range(3):
                kiste(b, BRETT, x - 0.7, x + 0.7, y, y + 0.035, z + k * 0.145, z + k * 0.145 + 0.13)
    return b.t.skins


def pausendach():
    """Unterstand auf dem Schulhof mit Pultdach und Bank."""
    b, _ = neu()
    for x in (-2.7, 0, 2.7):
        for z, h in ((-1.2, 2.75), (1.2, 2.5)):
            kiste(b, ANTHRAZIT, x - 0.05, x + 0.05, -0.3, h, z - 0.05, z + 0.05)
    platte(b, 0x7c858a, [(-3.1, 2.9, -1.6), (3.1, 2.9, -1.6), (3.1, 2.58, 1.6), (-3.1, 2.58, 1.6)], 0.09, (0, 1, 0.1))
    kiste(b, T, -3.12, 3.12, 2.45, 2.62, 1.56, 1.62)
    kiste(b, BRETT, -2.5, 2.5, 0.42, 0.47, -1.1, -0.72)
    for x in (-2.2, 0, 2.2):
        kiste(b, ANTHRAZIT, x - 0.04, x + 0.04, 0, 0.42, -1.0, -0.82)
    return b.t.skins


def fahrraddach():
    """Überdachung über sechs Bügeln mit vier Rädern."""
    b, _ = neu()
    for x in (-2.85, 0, 2.85):
        b.on(ANTHRAZIT).tube([(x, -0.3, -0.85), (x, 1.9, -0.85), (x, 2.2, -0.6), (x, 2.42, 0.95)], 0.045, seg=6)
    b.on(0x9fb0b6).grid([[(x, 2.2, -0.75), (x, 2.36, 0.1), (x, 2.46, 1.05)] for x in (-3.05, 3.05)], (0, 1, 0))
    b.on(0x9fb0b6).grid([[(x, 2.18, -0.75), (x, 2.34, 0.1), (x, 2.44, 1.05)] for x in (-3.05, 3.05)], (0, -1, 0))
    for k in range(6):
        x = -2.4 + k * 0.95
        rohr(b, EDEL, (x, 0, -0.35), (x, 0.75, -0.35), (x, 0.8, -0.28), (x, 0.8, 0.28), (x, 0.75, 0.35), (x, 0, 0.35), r=0.024, seg=6)
        if k in (0, 1, 3, 4):
            u, m = x + 0.12, (T, BLAU, 0, ROT, GRUEN)[k] if k != 2 else T
            for z in (-0.5, 0.52):
                b.on(SCHWARZ).tube([(u, 0.34 + 0.32 * math.sin(i / 14 * TAU), z + 0.32 * math.cos(i / 14 * TAU)) for i in range(15)], 0.018, seg=4, caps=False)
            for p, q in (((0.34, -0.5), (0.86, -0.22)), ((0.86, -0.22), (0.84, 0.4)), ((0.84, 0.4), (0.34, 0.52)), ((0.3, -0.02), (0.84, 0.38)), ((0.3, -0.02), (0.92, -0.24)), ((0.34, -0.5), (0.3, -0.02)), ((0.84, 0.4), (1.02, 0.34))):
                rohr(b, m, (u, p[0], p[1]), (u, q[0], q[1]), r=0.017, seg=4)
            rohr(b, SCHWARZ, (u - 0.27, 1.02, 0.3), (u + 0.27, 1.02, 0.3), r=0.014, seg=4)
            kiste(b, SCHWARZ, u - 0.06, u + 0.06, 0.92, 0.97, -0.38, -0.12)
    return b.t.skins


PFERD = [(-0.45, 0.72), (-0.36, 0.46), (0.22, 0.46), (0.36, 0.62), (0.5, 0.82), (0.6, 0.94), (0.52, 1.1), (0.4, 1.16), (0.28, 1.04), (0.16, 0.76), (-0.24, 0.72), (-0.4, 0.84)]
ENTE = [(-0.5, 0.82), (-0.36, 0.5), (0.2, 0.46), (0.36, 0.6), (0.34, 0.86), (0.6, 0.94), (0.58, 1.0), (0.44, 1.02), (0.4, 1.16), (0.24, 1.18), (0.12, 1.04), (0.14, 0.8), (-0.2, 0.7)]
BAUTEN = {
    'Zapfsaeule': zapfsaeule, 'Zapfinsel': zapfinsel, 'Preismast-Rheinol': preismast('RHEINOL', 0x1f4f96, 0xf2f2ee, 0x5fb4dc, 0), 'Preismast-Tankeck': preismast('TANKECK', 0xb8241f, 0xf6e9c8, 0xe8b62a, 1),
    'Preismast-Sprint': preismast('SPRINT', 0xeceae2, 0x1d6b3a, 0x8fbf3a, 2), 'Preismast-Bergoel': preismast('BERGÖL', 0xe07a1c, 0xf6f4ec, 0x3a3f45, 3),
    'Tankdach-Band': dachband, 'Tankleuchte': tankleuchte, 'Tankdach-Bonn': tankdach, 'Luftsaeule': luftsaeule, 'Staubsauger': staubsauger, 'Gasflaschen': gasflaschen, 'Ladesaeule-Bonn': ladesaeule,
    'Schaukel-Bonn': schaukel, 'Nestschaukel': nestschaukel, 'Kletterturm': kletterturm, 'Spielburg': spielburg, 'Rutsche': rutsche, 'Seilpyramide': seilpyramide, 'Klettergeruest': klettergeruest, 'Reckstangen': reckstangen, 'Wippe-Bonn': wippe,
    'Federtier-Pferd': federtier(PFERD, 0xc27a3a, 0x7a4524, (0.42, 1.04)), 'Federtier-Ente': federtier(ENTE, 0xe8c23a, 0xd9702a, (0.32, 1.08)), 'Karussell': karussell, 'Sandbagger': sandbagger, 'Sandtisch': sandtisch,
    'Spielhaus-Bonn': spielhaus, 'Balancierbalken': balancierbalken, 'Seilbahn': seilbahn, 'Spielplatzschild': spielplatzschild, 'Sandkasten-Bonn': sandkasten,
    'Fussballtor-Gross': tor(3.72, 2.5, 2.0, 0.9), 'Fussballtor-Jugend': tor(2.56, 2.05, 1.4, 0.7, 0.045, 11, 5), 'Bolztor': bolztor, 'Basketballkorb-Bonn': basketballkorb, 'Tennisnetz': tennisnetz, 'Volleyballnetz-Bonn': volleyballnetz,
    'Tischtennisplatte': tischtennis, 'Flutlichtmast-Bonn': flutlicht, 'Spielerbank': spielerbank, 'Eckfahne': eckfahne, 'Ballfangnetz': ballfangnetz, 'Bandenzaun': bandenzaun, 'Anzeigetafel': anzeigetafel,
    'Quarterpipe': quarterpipe, 'Skatebank': skatebank, 'Skatestange': skatestange, 'Weitsprunggrube': weitsprung,
    'Sprungturm': sprungturm, 'Sprungbrett-3m': sprungbrett(3), 'Sprungbrett-1m': sprungbrett(1), 'Startblock': startblock, 'Schwimmleine': schwimmleine, 'Beckenleiter': beckenleiter, 'Wasserrutsche': wasserrutsche, 'Breitrutsche': breitrutsche,
    'Aufsichtsturm': aufsichtsturm, 'Freibaddusche': dusche, 'Umkleide': umkleide, 'Badeliege': badeliege, 'Badeschirm': badeschirm, 'Drehkreuz': drehkreuz,
    'Schulschild-Grundschule': schulschild('GRUNDSCHULE'), 'Schulschild-Gymnasium': schulschild('GYMNASIUM'), 'Schulschild-Gesamtschule': schulschild('GESAMTSCHULE'), 'Schulschild-Realschule': schulschild('REALSCHULE'),
    'Schulschild-Berufskolleg': schulschild('BERUFSKOLLEG'), 'Schulschild-Schule': schulschild('SCHULE'), 'Schulschild-Kita': schulschild('KITA'),
    'Rundbank': rundbank, 'Sitzstufen': sitzstufen, 'Pausendach': pausendach, 'Fahrraddach': fahrraddach,
}

if __name__ == '__main__':
    W.schreibe(BAUTEN, 'freizeit.bin')
