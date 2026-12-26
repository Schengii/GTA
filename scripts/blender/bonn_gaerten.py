"""Ausstattung der Bonner Gärten (Sitzgruppen, Beete, Spielgeräte, Becken, Tore) nach src/bonn/garten.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_gaerten.py     (Probe: NUR=<Name,…>, BONN_OUT=<Pfad>)
Liste, Platzbedarf und Sichtweite stehen in src/bonn/gartendinge.ts. Maße in Metern, Boden bei y = 0, vorn +z, `stoff` nimmt die Farbe der Aufstellung an.
Beete, Becken und Pfosten reichen unter den Boden, weil Gärten am Hang liegen. Tore laufen quer (x) und werden in der Länge gestreckt.
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bonn_werk as W  # noqa: E402
from autos import TAU  # noqa: E402
from bonn_fassaden import neu  # noqa: E402
from bauwerk import Wand  # noqa: E402

T, G = 'stoff', 'glas'
TEAK, KIEFER, BOHLE, RINDE = 'holz#8a6844', 'holz#b08a58', 'holz#6e5236', 'holz#5b4a39'
ANTHRAZIT, EISEN, STAHL, CHROM, WEISS, KUNSTSTOFF = 0x3b3f43, 0x24272a, 0x8c9296, 0xb4b8ba, 0xe6e5df, 0xd9d7cf
ERDE, SAND, STEIN, TON = 0x3f2f22, 0xcdb386, 'stein#a9a295', 0x9c5a3e
GRUEN = ('laub#41602c', 'laub#54733a', 'laub#36532a')


def stab(b, mat, p, q, r=0.02, seg=5):
    b.on(mat).tube([p, q], r, seg=seg)


def pfosten(b, mat, x, z, h, d=0.045, unten=-0.4):
    b.quader(mat, x - d, x + d, unten, h, z - d, z + d)


def stuhl(b, x, z, r, lehne=T, gestell=ANTHRAZIT):
    """Gartenstuhl mit Armlehnen; r = Blickrichtung der Sitzenden."""
    s, c = math.sin(r), math.cos(r)

    def P(u, y, o):  # u quer, o nach vorn
        return (x + u * c + o * s, y, z - u * s + o * c)
    w = Wand(b.on, P(-0.25, 0, -0.24)[::2], P(0.25, 0, -0.24)[::2])
    w.bar(lehne, 0.02, 0.48, 0.42, 0.455, 0.02, 0.48)
    w.on(lehne).face([w.P(0.03, 0.47, 0.0), w.P(0.47, 0.47, 0.0), w.P(0.47, 0.98, -0.12), w.P(0.03, 0.98, -0.12)], w.V(0, 0.2, 1))
    w.on(lehne).face([w.P(0.03, 0.47, -0.02), w.P(0.47, 0.47, -0.02), w.P(0.47, 0.98, -0.14), w.P(0.03, 0.98, -0.14)], w.V(0, -0.2, -1))
    for u in (-0.26, 0.26):
        b.on(gestell).tube([P(u, 0, 0.24), P(u, 0.65, 0.2), P(u, 0.66, -0.2), P(u, 1.0, -0.38)], 0.014, seg=4, caps=False)
        b.on(gestell).tube([P(u, 0, -0.3), P(u, 0.65, -0.12)], 0.014, seg=4, caps=False)


def sitzgruppe():
    """Holztisch mit vier Stühlen, Windlicht und Obstschale."""
    b, _ = neu()
    for i in range(5):
        b.quader(TEAK, -0.72, 0.72, 0.705, 0.735, -0.44 + i * 0.178, -0.44 + i * 0.178 + 0.168, True)
    for x in (-0.62, 0.62):
        for z in (-0.35, 0.35):
            b.quader(TEAK, x - 0.03, x + 0.03, 0, 0.705, z - 0.03, z + 0.03)
    for z in (-0.35, 0.35):
        b.quader(TEAK, -0.59, 0.59, 0.62, 0.7, z - 0.012, z + 0.012, True)
    for x, z, r in ((-0.35, 0.72, math.pi), (0.36, 0.8, math.pi + 0.15), (-0.37, -0.76, 0.1), (0.34, -0.7, 0.0)):
        stuhl(b, x, z, r)
    b.dreh(0xcfd8d8, -0.3, 0.02, [(0.045, 0.736), (0.05, 0.86)], 8, False)
    b.dreh(WEISS, 0.2, 0.05, [(0.05, 0.736), (0.14, 0.79)], 8)
    for i in range(3):
        b.on((0xb4432c, 0xc9a13a, 0x7d9a3a)[i]).ellipsoid((0.2 + 0.05 * math.cos(i * 2.1), 0.81, 0.05 + 0.05 * math.sin(i * 2.1)), (0.04, 0.037, 0.04), 6, 4)
    return b.t.skins


def schirm():
    """Mittelmastschirm mit acht Feldern, Volant und Betonfuß."""
    b, _ = neu()
    b.dreh(0xa8a49a, 0, 0, [(0.26, 0), (0.25, 0.07), (0.05, 0.1)], 12)
    stab(b, TEAK, (0, 0.05, 0), (0, 2.45, 0), 0.021, 6)
    r, y = 1.35, 2.02
    for k in range(8):
        a, e = k / 8 * TAU, (k + 1) / 8 * TAU
        p, q = (r * math.cos(a), y, r * math.sin(a)), (r * math.cos(e), y, r * math.sin(e))
        m = ((p[0] + q[0]) / 2, 1.2, (p[2] + q[2]) / 2)
        b.on(T).face([p, q, (0, 2.42, 0)], m)
        b.on(T).face([p, q, (0, 2.4, 0)], (0, -1, 0))
        for s in (1, -1):
            b.on(T).face([p, q, (q[0], y - 0.14, q[2]), (p[0], y - 0.14, p[2])], (m[0] * s, 0, m[2] * s))
        b.on(TEAK).tube([(0, 2.36, 0), (p[0] * 0.98, y + 0.01, p[2] * 0.98)], 0.01, seg=3, caps=False)
        b.on(TEAK).tube([(0, 1.75, 0), (p[0] * 0.5, 2.18, p[2] * 0.5)], 0.008, seg=3, caps=False)
    b.on(TEAK).ellipsoid((0, 2.47, 0), (0.035, 0.05, 0.035), 6, 4)
    return b.t.skins


def grill():
    """Kugelgrill auf drei Beinen mit Rädern und Ascheschale."""
    b, _ = neu()
    b.on(0x1f2124).ellipsoid((0, 0.76, 0), (0.29, 0.24, 0.29), 14, 8)
    b.dreh(CHROM, 0, 0, [(0.296, 0.75), (0.3, 0.76), (0.296, 0.772)], 14, False)
    b.on(BOHLE).tube([(-0.06, 1.01, 0), (-0.05, 1.05, 0), (0.05, 1.05, 0), (0.06, 1.01, 0)], 0.012, seg=5)
    for k in range(3):
        a = k / 3 * TAU + 0.5
        stab(b, CHROM, (0.16 * math.cos(a), 0.58, 0.16 * math.sin(a)), (0.3 * math.cos(a), 0.03, 0.3 * math.sin(a)), 0.012)
    b.dreh(CHROM, 0, 0, [(0.02, 0.36), (0.17, 0.4)], 10)
    for k in (0, 1):
        a = k / 3 * TAU + 0.5
        b.on(0x1a1a1a).ellipsoid((0.3 * math.cos(a), 0.075, 0.3 * math.sin(a)), (0.05, 0.075, 0.07), 8, 6)
    return b.t.skins


def busch(b, x, y, z, r, mat, h=None, nu=8, nv=5):
    b.on(mat).ellipsoid((x, y, z), (r, h or r, r), nu, nv)


def kuebel():
    """Zwei Tontöpfe: Buchskugel und Lavendel."""
    b, _ = neu()
    b.dreh(TON, -0.1, 0, [(0.13, 0), (0.19, 0.3), (0.215, 0.3), (0.215, 0.36), (0.185, 0.36), (0.18, 0.32)], 12)
    busch(b, -0.1, 0.56, 0, 0.24, GRUEN[0], None, 10, 7)
    b.dreh(0x6a6f72, 0.24, 0.12, [(0.09, 0), (0.12, 0.21), (0.105, 0.21), (0.1, 0.19)], 10)
    for k in range(9):
        a, r = k * 2.4, 0.02 + 0.012 * k
        x, z = 0.24 + r * math.cos(a), 0.12 + r * math.sin(a)
        stab(b, 0x71805e, (x, 0.18, z), (x + 0.6 * r * math.cos(a), 0.4, z + 0.6 * r * math.sin(a)), 0.006, 3)
        b.on(0x7a639c).ellipsoid((x + 0.7 * r * math.cos(a), 0.44, z + 0.7 * r * math.sin(a)), (0.014, 0.05, 0.014), 4, 3)
    return b.t.skins


def liege():
    """Holzliege mit verstellter Rückenlehne, Auflage und Kissen."""
    b, _ = neu()
    for x in (-0.31, 0.31):
        b.quader(TEAK, x - 0.02, x + 0.02, 0.24, 0.31, -0.45, 1.0, True)
        for z in (-0.35, 0.85):
            b.quader(TEAK, x - 0.025, x + 0.025, 0, 0.24, z - 0.03, z + 0.03)
        b.on(TEAK).tube([(x, 0.29, -0.42), (x, 0.66, -0.95)], 0.02, seg=4)
        b.on(TEAK).tube([(x * 0.9, 0.02, -0.72), (x * 0.9, 0.52, -0.75)], 0.014, seg=4)
    for k in range(7):
        z = -0.3 + k * 0.2
        b.quader(TEAK, -0.3, 0.3, 0.29, 0.31, z - 0.05, z + 0.05, True)
    b.on(T).rbox((0.58, 0.06, 1.36), (0, 0.345, 0.3), 0.025)
    b.on(T).rbox((0.58, 0.06, 0.68), (0, 0.535, -0.65), 0.025, 0.61)
    b.on(WEISS).rbox((0.4, 0.07, 0.2), (0, 0.72, -0.8), 0.03, 0.61)
    return b.t.skins


def trampolin():
    """Rundes Trampolin, 3,05 m, mit Polsterring, Netzstangen und Eingang."""
    b, _ = neu()
    r, y, n = 1.5, 0.72, 16
    b.on(0x16181a).face([(1.24 * math.cos(k / n * TAU), y - 0.02, 1.24 * math.sin(k / n * TAU)) for k in range(n)], (0, 1, 0))
    b.on(0x16181a).face([(1.24 * math.cos(k / n * TAU), y - 0.03, 1.24 * math.sin(k / n * TAU)) for k in range(n)], (0, -1, 0))
    ring = [(math.cos(k / n * TAU), math.sin(k / n * TAU)) for k in range(n + 1)]
    b.on(0x2f6d9c).grid([[(c * q, h, s * q) for c, s in ring] for q, h in ((1.22, y), (1.28, y + 0.035), (r, y + 0.03), (r + 0.03, y - 0.03))], lambda p: (p[0] * 0.2, 1, p[2] * 0.2))
    b.on(CHROM).tube([(r * c, y - 0.05, r * s) for c, s in ring], 0.022, seg=4, caps=False)
    for k in range(4):
        a = k / 4 * TAU + 0.4
        p, q = [(r * math.cos(a + d), 0.02, r * math.sin(a + d)) for d in (-0.32, 0.32)]
        b.on(CHROM).tube([(p[0], y - 0.05, p[2]), p, q, (q[0], y - 0.05, q[2])], 0.02, seg=4, caps=False)
    oben = []
    for k in range(6):
        a = k / 6 * TAU + 0.1
        x, z = (r + 0.05) * math.cos(a), (r + 0.05) * math.sin(a)
        b.on(0x2b2e31).tube([(x, 0.25, z), (x, 2.3, z), (x * 0.94, 2.45, z * 0.94)], 0.022, seg=5)
        oben.append((x * 0.94, 2.42, z * 0.94))
        for j in range(1, 5):  # Netz: senkrechte und umlaufende Fäden
            e = a + j / 5 * TAU / 6
            b.on(0x2b2e31).tube([(1.36 * math.cos(e), y, 1.36 * math.sin(e)), (1.36 * math.cos(e), 2.4, 1.36 * math.sin(e))], 0.0035, seg=3, caps=False)
    b.on(0x2b2e31).tube(oben + oben[:1], 0.008, seg=3, caps=False)
    for h in (1.15, 1.6, 2.0):
        b.on(0x2b2e31).tube([(1.36 * c, h, 1.36 * s) for c, s in ring[::2]], 0.0035, seg=3, caps=False)
    return b.t.skins


def schaukel():
    """Doppelschaukel aus Rundholz."""
    b, _ = neu()
    for x in (-1.45, 1.45):
        for z in (-0.95, 0.95):
            stab(b, KIEFER, (x * 1.06, -0.2, z), (x * 0.98, 2.15, z * 0.06), 0.045, 6)
        stab(b, KIEFER, (x * 1.03, 0.7, -0.66), (x * 1.03, 0.7, 0.66), 0.032, 5)
    stab(b, KIEFER, (-1.62, 2.16, 0), (1.62, 2.16, 0), 0.055, 7)
    for m, w, mat in ((-0.62, 0.0, 0xb23a2e), (0.62, 0.22, 0x2f6d9c)):
        o, y = 1.68 * math.sin(w), 2.13 - 1.68 * math.cos(w)
        for x in (m - 0.21, m + 0.21):
            stab(b, 0xc9b98a, (x, 2.12, 0), (x, y, o), 0.009, 4)
        b.on(mat).rbox((0.46, 0.035, 0.18), (m, y - 0.01, o), 0.012, w)
    return b.t.skins


def turm():
    """Spielturm mit Podest, Zeltdach, Leiter und Rutsche nach vorn."""
    b, _ = neu()
    for x in (-0.55, 0.55):
        for z in (-0.95, 0.15):
            pfosten(b, KIEFER, x, z, 2.05)
    for i in range(6):
        b.quader(KIEFER, -0.6, 0.6, 1.02, 1.05, -1.0 + i * 0.2, -1.0 + i * 0.2 + 0.18, True)
    for z in (-0.98, 0.18):
        for y in (1.35, 1.6) if z < 0 else ():
            b.quader(KIEFER, -0.6, 0.6, y, y + 0.09, z - 0.012, z + 0.012, True)
    for x in (-0.58, 0.58):
        for y in (1.15, 1.35, 1.55):
            b.quader(KIEFER, x - 0.012, x + 0.012, y, y + 0.09, -0.95, 0.15, True)
    for s in (-1, 1):  # Zeltdach
        for v in (0.0, -0.015):
            b.on(T).face([(s * 0.68, 1.95 + v, -1.1), (s * 0.68, 1.95 + v, 0.3), (0, 2.55 + v, 0.3), (0, 2.55 + v, -1.1)], (s * 0.6, 1 if v == 0 else -1, 0))
    rutsche = [(1.05, 0.2), (0.98, 0.36), (0.22, 1.55), (0.14, 1.8), (0.14, 1.98)]
    b.on(0xd9a928).grid([[(x, y + h, z) for x, h in ((-0.25, 0.14), (-0.22, 0.0), (0.22, 0.0), (0.25, 0.14))] for y, z in rutsche], (0, 1, 0.4))
    b.on(0xd9a928).grid([[(x, y + h - 0.02, z) for x, h in ((-0.27, 0.16), (-0.24, 0.0), (0.24, 0.0), (0.27, 0.16))] for y, z in rutsche], (0, -1, -0.4))
    for z in (-0.72, -0.28):  # Leiter an der Seite
        stab(b, KIEFER, (1.15, 0, z), (0.58, 1.08, z), 0.03, 5)
    for k in range(4):
        t = (k + 0.6) / 4.3
        stab(b, KIEFER, (1.15 - 0.57 * t, 1.08 * t, -0.74), (1.15 - 0.57 * t, 1.08 * t, -0.26), 0.022, 5)
    return b.t.skins


def sand():
    """Sandkiste mit Sitzbrettern, Eimer, Schaufel und Förmchen."""
    b, _ = neu()
    for a, c, e, f in ((-0.75, 0.75, -0.75, -0.71), (-0.75, 0.75, 0.71, 0.75), (-0.75, -0.71, -0.71, 0.71), (0.71, 0.75, -0.71, 0.71)):
        b.quader(KIEFER, a, c, -0.3, 0.2, e, f)
    for z in (-0.68, 0.68):
        b.quader(KIEFER, -0.8, 0.8, 0.2, 0.225, z - 0.1, z + 0.1, True)
    n = 7
    b.on(SAND).grid([[(-0.71 + 1.42 * i / n, 0.1 + 0.07 * math.exp(-((i - 4.4) ** 2 + (j - 2.7) ** 2) / 2) + 0.015 * math.sin(i * 2.3 + j * 3.1), -0.71 + 1.42 * j / n) for i in range(n + 1)] for j in range(n + 1)], (0, 1, 0))
    b.dreh(0xc23b34, -0.25, 0.2, [(0.06, 0.1), (0.085, 0.26), (0.075, 0.26), (0.05, 0.13)], 9)
    b.on(0x2f6d9c).tube([(0.1, 0.14, 0.35), (0.35, 0.16, 0.25)], 0.012, seg=4)
    b.quader(0x2f6d9c, 0.34, 0.45, 0.13, 0.15, 0.19, 0.28, True)
    b.dreh(0xd9b13a, 0.05, 0.05, [(0.06, 0.12), (0.035, 0.18)], 7)
    return b.t.skins


def waeschespinne():
    """Wäschespinne mit vier Armen, vier Leinen und einigen Wäschestücken."""
    b, _ = neu()
    stab(b, CHROM, (0, -0.2, 0), (0, 1.95, 0), 0.026, 7)
    arme = [(math.cos(k / 4 * TAU), math.sin(k / 4 * TAU)) for k in range(4)]
    for c, s in arme:
        stab(b, CHROM, (0, 1.35, 0), (1.3 * c, 1.98, 1.3 * s), 0.013, 4)
        stab(b, CHROM, (0, 1.9, 0), (0.65 * c, 1.66, 0.65 * s), 0.009, 3)
    for r in (0.45, 0.75, 1.02, 1.28):
        y = 1.35 + 0.63 * r / 1.3
        b.on(0xe8e8e2).tube([(r * c, y, r * s) for c, s in arme + arme[:1]], 0.0035, seg=3, caps=False)
    for k, t, br, h, mat in ((0, 0.28, 0.42, 0.62, WEISS), (0, 0.68, 0.5, 0.42, 0x5f7f9e), (2, 0.35, 0.6, 0.75, T), (2, 0.8, 0.22, 0.45, 0xb98a8a), (1, 0.5, 0.44, 0.5, 0xd6cfb8)):
        (c, s), (c2, s2) = arme[k], arme[(k + 1) % 4]
        r, y = 1.28, 1.35 + 0.63 * 1.28 / 1.3
        d = (c2 - c, s2 - s)
        l = math.hypot(*d)
        d = (d[0] / l, d[1] / l)
        m = (r * (c + (c2 - c) * t), r * (s + (s2 - s) * t))
        for o in (-1, 1):
            b.on(mat).face([(m[0] - d[0] * br / 2, y, m[1] - d[1] * br / 2), (m[0] + d[0] * br / 2, y, m[1] + d[1] * br / 2), (m[0] + d[0] * br * 0.47, y - h, m[1] + d[1] * br * 0.47), (m[0] - d[0] * br * 0.47, y - h, m[1] - d[1] * br * 0.47)], (d[1] * o, 0, -d[0] * o))
    return b.t.skins


def oval(b, mat, rx, rz, pts, n=14):
    ring = [(math.cos(k / n * TAU), math.sin(k / n * TAU)) for k in range(n + 1)]
    b.on(mat).grid([[(c * (rx + o), y, s * (rz + o)) for c, s in ring] for o, y in pts], lambda p: (p[0] * 0.3, 1, p[2] * 0.3))


def blumenbeet():
    """Ovales Staudenbeet mit Steinrand, Rosen, Lavendel und Funkien."""
    b, _ = neu()
    rx, rz, n = 1.05, 0.62, 16
    for k in range(n):
        a = k / n * TAU
        b.on('stein#8f887b' if k % 3 else 'stein#7b756a').ellipsoid((rx * math.cos(a), 0.03, rz * math.sin(a)), (0.14, 0.09, 0.11), 5, 3)
    oval(b, ERDE, rx, rz, [(0.0, 0.02), (-0.3, 0.08), (-0.6, 0.1)])
    zeug = random.Random(5)
    for k in range(13):
        a, q = k * 2.4, math.sqrt((k + 0.5) / 13) * 0.82
        x, z, r = rx * q * math.cos(a), rz * q * math.sin(a), zeug.uniform(0.13, 0.2)
        busch(b, x, 0.1 + r * 0.8, z, r, GRUEN[k % 3], r * (1.25 if k % 3 == 0 else 0.85), 6, 3)
        farbe = (0xc2415a, 0xe3dcd2, 0xd8b23c, 0x7d64a8, 0xd77fa0)[k % 5]
        for j in range(4):
            w = zeug.uniform(0, TAU)
            b.on(farbe).ellipsoid((x + r * 0.7 * math.cos(w), 0.12 + r * zeug.uniform(1.2, 1.75), z + r * 0.7 * math.sin(w)), (0.042, 0.034, 0.042), 4, 2)
    return b.t.skins


def gemuesebeet():
    """Beet 2 × 1,2 m mit Reihen: Salat, Möhren, Bohnen an Stangen."""
    b, _ = neu()
    b.quader(ERDE, -1.05, 1.05, -0.2, 0.06, -0.62, 0.62)
    for a, c, e, f in ((-1.09, 1.09, -0.66, -0.62), (-1.09, 1.09, 0.62, 0.66), (-1.09, -1.05, -0.62, 0.62), (1.05, 1.09, -0.62, 0.62)):
        b.quader(BOHLE, a, c, -0.2, 0.12, e, f)
    for k in range(7):
        busch(b, -0.9 + k * 0.3, 0.1, 0.4, 0.1, 'laub#7d9a4a' if k % 2 else 'laub#6a4350', 0.075, 6, 4)
        busch(b, -0.9 + k * 0.3, 0.13, 0.05, 0.06, GRUEN[1], 0.11, 5, 3)
    for k in range(6):
        x = -0.85 + k * 0.34
        stab(b, KIEFER, (x, 0, -0.45), (x + (0.03 if k % 2 else -0.03), 1.45, -0.4), 0.011, 4)
        for j in range(4):
            busch(b, x + 0.03 * math.sin(j * 2 + k), 0.25 + j * 0.3, -0.42, 0.095 - j * 0.012, GRUEN[(j + k) % 3], 0.17, 5, 3)
    return b.t.skins


def hochbeet():
    """Hochbeet aus Lärchenbohlen mit Kräutern und Salat."""
    b, _ = neu()
    for k in range(4):
        y = -0.12 + k * 0.215
        for z in (-0.42, 0.42):
            b.quader(BOHLE, -0.8, 0.8, y, y + 0.2, z - 0.02, z + 0.02)
        for x in (-0.78, 0.78):
            b.quader(BOHLE, x - 0.02, x + 0.02, y, y + 0.2, -0.4, 0.4)
    for x in (-0.79, 0.79):
        for z in (-0.41, 0.41):
            b.quader(BOHLE, x - 0.04, x + 0.04, -0.3, 0.78, z - 0.04, z + 0.04)
    b.quader(ERDE, -0.76, 0.76, 0.4, 0.68, -0.4, 0.4)
    zeug = random.Random(9)
    for k in range(12):
        r = zeug.uniform(0.09, 0.16)
        busch(b, -0.62 + (k % 6) * 0.25, 0.68 + r * 0.6, -0.2 + (k // 6) * 0.4, r, ('laub#7d9a4a', *GRUEN)[k % 4], r * zeug.uniform(0.8, 1.5), 6, 4)
    return b.t.skins


def gewaechshaus():
    """Kleines Gewächshaus aus Alu und Glas (1,9 × 2,5 m) mit Tür vorn."""
    b, _ = neu()
    x, z, h, f = 0.95, 1.25, 1.45, 2.1
    b.rund('stein#8f8a80', 2 * x, 2 * z, [(0.03, -0.25), (0.03, 0.12), (-0.05, 0.12)])
    for s in (-1, 1):
        b.on(G).face([(s * x, 0.1, -z), (s * x, 0.1, z), (s * x, h, z), (s * x, h, -z)], (s, 0, 0))
        b.on(G).face([(s * x, h, -z), (s * x, h, z), (0, f, z), (0, f, -z)], (s * 0.5, 1, 0))
        b.on(G).face([(-x, 0.1, s * z), (x, 0.1, s * z), (x, h, s * z), (0, f, s * z), (-x, h, s * z)], (0, 0, s))
        for k in range(5):
            zz = -z + k * z / 2
            b.on(CHROM).tube([(s * (x + 0.01), 0.05, zz), (s * (x + 0.01), h, zz), (0, f + 0.01, zz)], 0.018, seg=4, caps=False)
        b.on(CHROM).tube([(s * (x + 0.01), h, -z), (s * (x + 0.01), h, z)], 0.024, seg=4)
        b.on(CHROM).tube([(-x, 0.85, s * (z + 0.01)), (x, 0.85, s * (z + 0.01))], 0.014, seg=4)
    b.on(CHROM).tube([(0, f + 0.01, -z), (0, f + 0.01, z)], 0.026, seg=5)
    for u in (-0.36, 0.36):
        b.quader(CHROM, u - 0.025, u + 0.025, 0.05, 1.85, z, z + 0.035)
    b.quader(CHROM, -0.36, 0.36, 1.8, 1.85, z, z + 0.035, True)
    b.quader(EISEN, 0.26, 0.3, 0.95, 1.08, z + 0.03, z + 0.06, True)
    return b.t.skins


def fussballtor():
    """Kindertor 1,8 × 1,2 m mit Netz."""
    b, _ = neu()
    b.on(WEISS).tube([(-0.9, 0, 0), (-0.9, 1.2, 0), (0.9, 1.2, 0), (0.9, 0, 0)], 0.03, seg=6)
    for x in (-0.9, 0.9):
        b.on(WEISS).tube([(x, 1.18, 0), (x, 0.03, -0.75), (x, 0.03, 0)], 0.018, seg=4, caps=False)
    b.on(WEISS).tube([(-0.9, 0.03, -0.75), (0.9, 0.03, -0.75)], 0.018, seg=4)
    for k in range(1, 12):
        x = -0.9 + k * 0.15
        b.on(0xc9ccca).tube([(x, 1.18, 0), (x, 0.03, -0.75)], 0.004, seg=3, caps=False)
    for k in range(1, 8):
        t = k / 8
        b.on(0xc9ccca).tube([(-0.9, 1.18 - 1.15 * t, -0.75 * t), (0.9, 1.18 - 1.15 * t, -0.75 * t)], 0.004, seg=3, caps=False)
    b.on(0xe8e6e0).ellipsoid((0.35, 0.1, 0.9), (0.1, 0.1, 0.1), 8, 6)
    return b.t.skins


def planschbecken():
    """Aufblasbares Planschbecken mit drei Ringen, Wasser und Ball."""
    b, _ = neu()
    for k, mat in enumerate((0x3f86b8, 0xe4e2da, 0x3f86b8)):
        n = 14
        rows = [[((0.95 + 0.085 * math.cos(w)) * math.cos(i / n * TAU), 0.075 + k * 0.125 + 0.075 * math.sin(w), (0.95 + 0.085 * math.cos(w)) * math.sin(i / n * TAU)) for i in range(n + 1)] for w in (-1.4, -0.3, 0.8, 1.8, 3.1)]
        b.on(mat).grid(rows, lambda p, m=0.075 + k * 0.125: (p[0] * (1 - 0.95 / max(0.01, math.hypot(p[0], p[2]))), p[1] - m, p[2] * (1 - 0.95 / max(0.01, math.hypot(p[0], p[2])))))
    b.on('wasser#5fb4cc').face([(0.93 * math.cos(k / 14 * TAU), 0.26, 0.93 * math.sin(k / 14 * TAU)) for k in range(14)], (0, 1, 0))
    b.on(0xd9a928).ellipsoid((0.3, 0.33, -0.2), (0.13, 0.13, 0.13), 8, 6)
    return b.t.skins


def feuerschale():
    b, _ = neu()
    b.dreh(0x5a3a2a, 0, 0, [(0.06, 0.2), (0.27, 0.27), (0.39, 0.4), (0.37, 0.4), (0.25, 0.3), (0.02, 0.26)], 14)
    for k in range(3):
        a = k / 3 * TAU
        stab(b, 0x4a3226, (0.22 * math.cos(a), 0.28, 0.22 * math.sin(a)), (0.3 * math.cos(a), 0, 0.3 * math.sin(a)), 0.016, 4)
    for k in range(4):
        a = k * 0.8
        b.on(0x2b2420 if k % 2 else RINDE).tube([(-0.2 * math.cos(a), 0.31 + k * 0.025, -0.2 * math.sin(a)), (0.2 * math.cos(a), 0.34 + k * 0.025, 0.2 * math.sin(a))], 0.032, seg=6)
    return b.t.skins


def vogelhaus():
    b, _ = neu()
    stab(b, BOHLE, (0, -0.2, 0), (0, 1.2, 0), 0.03, 6)
    b.quader(BOHLE, -0.2, 0.2, 1.2, 1.225, -0.16, 0.16, True)
    for x in (-0.16, 0.16):
        for z in (-0.12, 0.12):
            b.quader(BOHLE, x - 0.012, x + 0.012, 1.225, 1.42, z - 0.012, z + 0.012)
    for s in (-1, 1):
        for v in (0.0, -0.015):
            b.on('ziegel#5f3a31' if v == 0 else BOHLE).face([(s * 0.25, 1.38 + v, -0.2), (s * 0.25, 1.38 + v, 0.2), (0, 1.55 + v, 0.2), (0, 1.55 + v, -0.2)], (s * 0.5, 1 if v == 0 else -1, 0))
    b.on(SAND).ellipsoid((0, 1.235, 0), (0.1, 0.03, 0.08), 6, 4)
    return b.t.skins


def kompost():
    """Lattenkompost, 1 × 1 m, halb gefüllt."""
    b, _ = neu()
    for x in (-0.47, 0.47):
        for z in (-0.47, 0.47):
            pfosten(b, BOHLE, x, z, 0.82, 0.03, -0.2)
    for k in range(6):
        y = 0.04 + k * 0.13
        for z in (-0.48, 0.48):
            b.quader(BOHLE, -0.5, 0.5, y, y + 0.08, z - 0.01, z + 0.01, True)
        for x in (-0.48, 0.48):
            b.quader(BOHLE, x - 0.01, x + 0.01, y, y + 0.08, -0.47, 0.47, True)
    n = 5
    b.on(0x4a3a26).grid([[(-0.46 + 0.92 * i / n, 0.5 + 0.13 * math.sin(math.pi * i / n) * math.sin(math.pi * j / n) + 0.03 * math.sin(i * 2.1 + j * 3.7), -0.46 + 0.92 * j / n) for i in range(n + 1)] for j in range(n + 1)], (0, 1, 0))
    for k in range(5):
        busch(b, -0.25 + k * 0.13, 0.63, 0.1 * math.sin(k * 2.2), 0.07, GRUEN[k % 3], 0.03, 5, 3)
    return b.t.skins


def holzstapel():
    """Brennholz unter einem kleinen Pultdach."""
    b, _ = neu()
    for x in (-0.82, 0.82):
        for z, h in ((-0.2, 1.42), (0.22, 1.3)):
            pfosten(b, KIEFER, x, z, h, 0.032, -0.2)
    b.quader(KIEFER, -0.8, 0.8, 0.08, 0.12, -0.2, 0.22, True)
    zeug = random.Random(3)
    for j in range(7):
        for i in range(10):
            r = 0.076
            x, y = -0.7 + i * 0.155 + (0.077 if j % 2 else 0), 0.2 + j * 0.138
            if x > 0.76:
                continue
            a = zeug.uniform(0, TAU)
            ecken = [(x + r * math.cos(a + k / 5 * TAU), y + r * math.sin(a + k / 5 * TAU)) for k in range(5)]
            v = 0.2 + zeug.uniform(-0.02, 0.03)
            b.on(('holz#c39a63', 'holz#b48a56', 'holz#cba876')[(i + j) % 3]).face([(p, q, v) for p, q in ecken], (0, 0, 1))
            for k in range(5):
                (p, q), (p2, q2) = ecken[k], ecken[(k + 1) % 5]
                if (q + q2) / 2 > y - 0.02:
                    b.on(RINDE).face([(p, q, v), (p2, q2, v), (p2, q2, v - 0.12), (p, q, v - 0.12)], ((p + p2) / 2 - x, (q + q2) / 2 - y, 0))
    b.quader(RINDE, -0.76, 0.76, 0.14, 1.1, -0.2, 0.09)
    b.on('ziegel#5f3a31').face([(-0.95, 1.48, -0.32), (0.95, 1.48, -0.32), (0.95, 1.32, 0.38), (-0.95, 1.32, 0.38)], (0, 1, 0.2))
    b.on(KIEFER).face([(-0.95, 1.46, -0.32), (0.95, 1.46, -0.32), (0.95, 1.3, 0.38), (-0.95, 1.3, 0.38)], (0, -1, -0.2))
    return b.t.skins


def regentonne():
    """Grüne Regentonne mit Deckel, Hahn und Gießkanne."""
    b, _ = neu()
    b.dreh(0x33513a, 0, 0, [(0.24, 0), (0.3, 0.3), (0.31, 0.6), (0.285, 0.9), (0.3, 0.9), (0.3, 0.94), (0.05, 0.97)], 14)
    for y in (0.3, 0.6):
        b.dreh(0x2b4531, 0, 0, [(0.305, y - 0.015), (0.322, y), (0.305, y + 0.015)], 14, False)
    b.on(CHROM).tube([(0, 0.2, 0.26), (0, 0.2, 0.36), (0, 0.15, 0.37)], 0.014, seg=5)
    b.dreh(0x7f8c8d, 0.42, 0.18, [(0.1, 0), (0.1, 0.24), (0.06, 0.26)], 10)
    b.on(0x7f8c8d).tube([(0.5, 0.06, 0.2), (0.7, 0.3, 0.26)], 0.018, seg=5)
    b.on(0x7f8c8d).tube([(0.34, 0.1, 0.16), (0.26, 0.24, 0.13), (0.36, 0.34, 0.16), (0.46, 0.27, 0.19)], 0.01, seg=4, caps=False)
    return b.t.skins


def schwimmbecken():
    """Becken 8 × 4 m: Randplatten, Wasser, Leiter. Es sitzt auf dem Boden auf, der Rand steht nur wenige Zentimeter vor."""
    b, _ = neu()
    x, z, r = 4.0, 2.0, 0.35
    b.on('wasser#3f9fbe').grid([[(-x + 2 * x * i / 4, 0.045, -z + 2 * z * j / 2) for i in range(5)] for j in range(3)], (0, 1, 0))
    n = 10
    for s in (-1, 1):
        for k in range(n):
            a, c = -x - r + (2 * x + 2 * r) * k / n + 0.008, -x - r + (2 * x + 2 * r) * (k + 1) / n - 0.008
            b.quader(('stein#c9c2b2', 'stein#bfb7a6')[k % 2], a, c, -0.5, 0.085, *sorted((s * z, s * (z + r))))
        for k in range(5):
            a, c = -z + 2 * z * k / 5 + 0.008, -z + 2 * z * (k + 1) / 5 - 0.008
            b.quader(('stein#c9c2b2', 'stein#bfb7a6')[k % 2], *sorted((s * x, s * (x + r))), -0.5, 0.085, a, c)
        b.on(CHROM).tube([(x + 0.12, 0.05, 0.25 * s + 0.9), (x + 0.12, 0.75, 0.25 * s + 0.9), (x - 0.12, 0.85, 0.25 * s + 0.9), (x - 0.22, 0.7, 0.25 * s + 0.9), (x - 0.22, 0.02, 0.25 * s + 0.9)], 0.02, seg=6)
    return b.t.skins


def rundbecken():
    """Stahlwandbecken, 4 m Durchmesser, 1,1 m hoch, mit Handlauf, Leiter und Pumpe."""
    b, _ = neu()
    n = 20
    b.dreh(0xc9d3d6, 0, 0, [(1.93, -0.3), (1.93, 1.08)], n, False)
    b.dreh(0x4f9ab8, 0, 0, [(1.9, 1.08), (1.9, 0.9)], n, False)
    ring = [(math.cos(k / n * TAU), math.sin(k / n * TAU)) for k in range(n + 1)]
    b.on(WEISS).grid([[(c * r, y, s * r) for c, s in ring] for r, y in ((1.87, 1.07), (1.88, 1.1), (2.0, 1.1), (2.0, 1.06))], lambda p: (p[0] * 0.2, 1, p[2] * 0.2))
    b.on('wasser#3f9fbe').face([(1.89 * c, 0.97, 1.89 * s) for c, s in ring[:-1]], (0, 1, 0))
    for k in range(0, n, 2):
        c, s = ring[k]
        b.on(WEISS).tube([(1.96 * c, -0.1, 1.96 * s), (1.96 * c, 1.07, 1.96 * s)], 0.03, seg=4, caps=False)
    for x in (-0.24, 0.24):
        b.on(CHROM).tube([(x, 0, 2.55), (x, 1.55, 2.02), (x, 1.55, 1.85), (x, 0.8, 1.6)], 0.022, seg=5, caps=False)
    for k in range(4):
        t = (k + 0.7) / 5
        b.quader(WEISS, -0.23, 0.23, 1.55 * t, 1.55 * t + 0.03, 2.55 - 0.53 * t - 0.05, 2.55 - 0.53 * t + 0.05, True)
    b.dreh(0x55595c, 1.75, 1.55, [(0.17, 0), (0.17, 0.42), (0.08, 0.5)], 9)
    b.on(0x2f3336).tube([(1.75, 0.35, 1.5), (1.42, 0.45, 1.3)], 0.025, seg=5)
    return b.t.skins


def pforte():
    """Gartenpforte aus Holz (Einbaumaß 1,5 m): zwei Pfosten, Blatt mit Latten und Diagonale."""
    b, _ = neu()
    for x in (-0.7, 0.7):
        pfosten(b, BOHLE, x, 0, 1.18, 0.05)
        b.pyramide(BOHLE, x, 0, 1.18, 0.075, 0.05)
    for y in (0.22, 0.88):
        b.quader(BOHLE, -0.62, 0.62, y, y + 0.08, -0.045, -0.015, True)
    b.on(BOHLE).tube([(-0.6, 0.25, -0.03), (0.6, 0.9, -0.03)], 0.025, seg=4)
    for k in range(9):
        x = -0.58 + k * 0.145
        h = 1.02 + 0.06 * math.sin(math.pi * k / 8)
        b.quader(BOHLE, x - 0.045, x + 0.045, 0.08, h, -0.015, 0.008, True)
    b.quader(EISEN, 0.5, 0.6, 0.93, 0.96, 0.008, 0.05, True)
    return b.t.skins


def pforte_eisen():
    """Schmiedeeiserne Pforte (Einbaumaß 1,5 m) zwischen gemauerten Pfeilern."""
    b, w = neu()
    for x in (-0.62, 0.62):
        b.quader('stein#a59d8f', x - 0.13, x + 0.13, -0.4, 1.3, -0.13, 0.13)
        b.quader('stein#c3bcae', x - 0.17, x + 0.17, 1.3, 1.36, -0.17, 0.17, True)
        b.pyramide('stein#c3bcae', x, 0, 1.36, 0.22, 0.1)
    for y in (0.12, 0.85):
        b.quader(EISEN, -0.48, 0.48, y, y + 0.03, -0.015, 0.015, True)
    for k in range(9):
        x = -0.46 + k * 0.115
        h = 1.08 + 0.12 * math.sin(math.pi * k / 8)
        b.on(EISEN).tube([(x, 0.06, 0), (x, h, 0)], 0.009, seg=4)
        b.pyramide(EISEN, x, 0, h, 0.02, 0.06)
    for x in (-0.23, 0.0, 0.23):
        W.bogenband(w, EISEN, x, 0.5, 0.07, 0.084, -0.006, 10, 0.006, a1=TAU)
    b.quader(0x8a7440, 0.38, 0.47, 0.72, 0.8, -0.03, 0.03, True)
    return b.t.skins


def tor():
    """Zweiflügeliges Zufahrtstor aus Stabmatten (Einbaumaß 3,5 m)."""
    b, _ = neu()
    for x in (-1.7, 1.7):
        pfosten(b, ANTHRAZIT, x, 0, 1.32, 0.05)
    for s in (-1, 1):
        a, c = sorted((s * 0.02, s * 1.62))
        for y in (0.08, 1.14):
            b.quader(ANTHRAZIT, a, c, y, y + 0.045, -0.022, 0.022, True)
        for x in (a + 0.022, c - 0.022):
            b.quader(ANTHRAZIT, x - 0.022, x + 0.022, 0.08, 1.185, -0.022, 0.022, True)
        for k in range(1, 14):
            x = a + (c - a) * k / 14
            b.quader(ANTHRAZIT, x - 0.008, x + 0.008, 0.12, 1.14, -0.008, 0.008)
    b.quader(CHROM, 0.04, 0.14, 0.7, 0.74, 0.02, 0.06, True)
    return b.t.skins


BAUTEN = {
    'Gartensitzgruppe': sitzgruppe, 'Sonnenschirm-Garten': schirm, 'Gartengrill': grill, 'Pflanzkuebel': kuebel, 'Sonnenliege': liege, 'Trampolin': trampolin, 'Gartenschaukel': schaukel, 'Kinderturm': turm, 'Sandkiste': sand,
    'Waeschespinne': waeschespinne, 'Blumenbeet': blumenbeet, 'Gemuesebeet': gemuesebeet, 'Hochbeet': hochbeet, 'Gewaechshaus-Garten': gewaechshaus, 'Fussballtor': fussballtor, 'Planschbecken': planschbecken, 'Feuerschale': feuerschale,
    'Vogelhaus': vogelhaus, 'Kompost': kompost, 'Holzstapel': holzstapel, 'Regentonne': regentonne, 'Schwimmbecken': schwimmbecken, 'Gartenpforte': pforte, 'Gartenpforte-Eisen': pforte_eisen, 'Gartentor': tor, 'Rundbecken': rundbecken,
}

if __name__ == '__main__':
    random.seed(11)
    W.schreibe(BAUTEN, 'garten.bin')
