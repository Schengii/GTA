"""Bonn: allgemeine Denkmäler, Wegekreuze, Brunnen und Plastiken → `src/bonn/mal.bin`. Die Karte nennt Art, Werkstoff und Standort; hier steht je
Art eine Form (moderne Kunst: eigene, allgemeine Formen, keine Nachbildung einzelner Werke). Maß: Meter, y = 0 am Boden, Schauseite nach +z.
blender -b --factory-startup -P scripts/blender/bonn_mal.py   (Probe: NUR=<Modell> BONN_OUT=<Datei>)"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_garten as Q  # noqa: E402
import bonn_werk as W  # noqa: E402
from autos import TAU, lerp  # noqa: E402
from bauwerk import Bau, Wand, lit, schrift  # noqa: E402
from bonn_barock import stand  # noqa: E402
from bonn_denkmal import ringe, steller, stufen  # noqa: E402

BRONZE, PATINA, DUNKEL, MESSING = 0x4c4f45, 0x6d8375, 0x34322d, 0xb8954a
GRANIT, SAND, TRACHYT, KALK, BETON = lit('fels', 0x8f8c86), 0xb7a686, 0x8b8578, 0xcbbfa5, 0xb3aea2
STAHL, ROST, NASS, STRAHL = 0xaeb4b8, 0x7c4529, lit('wasser', 0x7b908c), 0xd9e6e8


def block(b, mat, br, h, t, y=0.0, x=0.0, z=0.0, unten=0.0):
    b.quader(mat, x - br / 2, x + br / 2, y - unten, y + h, z - t / 2, z + t / 2)
    return y + h


def eck(r, t=None):
    t = r if t is None else t
    return W.links([(-r, -t), (r, -t), (r, t), (-r, t)])


def zeilen(on, mat, P, n, br, hoch, r, dick=0.012):
    """Eingemeißelte Schrift, die man nicht lesen kann: kurze Striche in Reihen."""
    for k in range(n):
        u, y = -br / 2 + r.uniform(0, br * 0.12), -k * hoch
        ende = br / 2 - r.uniform(0, br * 0.2)
        while u < ende:
            l = min(ende - u, r.uniform(0.05, 0.13) * br / 0.6)
            on(mat).face([P(u, y), P(u + l, y), P(u + l, y + dick), P(u, y + dick)], n_(P))
            u += l + 0.025


def n_(P):
    a, b, c = P(0, 0), P(1, 0), P(0, 1)
    u, v = [b[i] - a[i] for i in range(3)], [c[i] - a[i] for i in range(3)]
    return (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])


def tafel(on, mat, P, br, h, d=0.02):
    """Tafel um (0, 0) des ebenen Maßes P(u, v, vor)."""
    e = [(-br / 2, -h / 2), (br / 2, -h / 2), (br / 2, h / 2), (-br / 2, h / 2)]
    on(mat).face([P(*p, d) for p in e], n_(P))
    for i in range(4):
        a, c = e[i], e[(i + 1) % 4]
        m = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
        q, o = P(m[0], m[1], 0), P(0, 0, 0)
        on(mat).face([P(*a, -0.02), P(*c, -0.02), P(*c, d), P(*a, d)], [q[k] - o[k] for k in range(3)])


def kranz(on, P, r, schleife=0xa8342c):
    """Lorbeerkranz mit Schleife, liegt an der Fläche P(u, v, vor)."""
    z = random.Random(int(r * 100))
    for i in range(26):
        a = i / 26 * TAU
        c = P(r * math.cos(a), r * math.sin(a), 0.05)
        on((0x35502b, 0x43602f, 0x2c4526)[i % 3]).ellipsoid(c, (0.075 * r / 0.3, 0.06 * r / 0.3, 0.06), 5, 3)
    for s in (-1, 1):
        on(schleife).face([P(s * 0.02, -r * 0.95, 0.1), P(s * 0.1, -r * 0.98, 0.1), P(s * (0.16 + z.uniform(0, 0.04)), -r * 1.75, 0.07), P(s * 0.06, -r * 1.8, 0.07)], n_(P))
        on(schleife).ellipsoid(P(s * 0.07, -r * 0.92, 0.1), (0.07, 0.035, 0.02), 6, 4)


def sockel(b, y, breiten, mat=GRANIT, koerper=None):
    """Postament aus Stufen (br, h), Schaft mit Sims und Deckplatte; gibt die Oberkante zurück. breiten = (Stufe, Stufe, Schaftbreite, Schafthöhe)."""
    on, (s0, s1, w, h) = b.on, breiten
    block(b, mat, s0, 0.24, s0, y, unten=0.4)
    block(b, mat, s1, 0.2, s1, y + 0.24)
    y += 0.44
    r = w / 2
    k = koerper or mat
    W.gesims(on, k, eck(r), [(0.0, y + 0.26), (0.05, y + 0.2), (0.1, y + 0.14), (0.1, y)])
    for i in range(4):
        e = eck(r)
        Wand(on, e[i], e[(i + 1) % 4]).q(k, 0, w, y + 0.26, y + h, 0)
    W.gesims(on, k, eck(r), [(0.13, y + h + 0.2), (0.13, y + h + 0.1), (0.05, y + h + 0.05), (0.0, y + h - 0.02)])
    on(k).face([(-r - 0.13, y + h + 0.2, r + 0.13), (r + 0.13, y + h + 0.2, r + 0.13), (r + 0.13, y + h + 0.2, -r - 0.13), (-r - 0.13, y + h + 0.2, -r - 0.13)], (0, 1, 0))
    return y + h + 0.2


def kopf(on, mat, hell, P, k, y=1.68, haar='kurz', bart=False, keim=1):
    """Kopf nach +z: Schädel, Nase, Brauen, Mund, Haar; Maße eines 1,8 m großen Menschen."""
    s, d = on(hell), on(mat)
    s.ellipsoid(P(0, y, 0.035), (0.077 * k, 0.112 * k, 0.092 * k), 12, 9)
    s.ellipsoid(P(0, y - 0.065, 0.075), (0.05 * k, 0.045 * k, 0.05 * k), 8, 6)
    s.tube([P(0, y + 0.03, 0.122), P(0, y - 0.015, 0.148), P(0, y - 0.025, 0.127)], lambda t: k * (0.011 + 0.008 * t), seg=6)
    d.tube([P(-0.03, y - 0.05, 0.118), P(0, y - 0.047, 0.126), P(0.03, y - 0.05, 0.118)], k * 0.006, seg=4)
    for e in (-1, 1):
        d.ellipsoid(P(e * 0.032, y + 0.018, 0.113), (0.016 * k, 0.009 * k, 0.012 * k), 6, 4)
        s.tube([P(e * 0.012, y + 0.033, 0.125), P(e * 0.052, y + 0.04, 0.106)], k * 0.01, seg=5)
        s.ellipsoid(P(e * 0.082, y - 0.005, 0.02), (0.014 * k, 0.032 * k, 0.022 * k), 5, 4)
    r = random.Random(keim)
    if haar != 'kahl':
        d.ellipsoid(P(0, y + 0.035, -0.008), (0.088 * k, 0.103 * k, 0.1 * k), 11, 7)
        for i in range(24 if haar == 'kurz' else 38):
            a, h = i * 2.399, y - 0.05 + 0.17 * (i / 24 if haar == 'kurz' else i / 38)
            q = 0.098 * math.sqrt(max(0.05, 1 - ((h - y) / 0.15) ** 2))
            x, z = q * math.cos(a), q * math.sin(a)
            if z > 0.045 and h < y + 0.075:
                continue
            d.ellipsoid(P(x, h, z), (r.uniform(0.022, 0.034) * k, 0.028 * k, r.uniform(0.022, 0.034) * k), 5, 4)
    if bart:
        for i in range(16):
            a = lerp(-1.25, 1.25, (i % 8) / 7)
            d.ellipsoid(P(0.066 * math.sin(a), y - 0.07 - 0.035 * (i // 8), 0.035 + 0.075 * math.cos(a)), (0.024 * k, 0.04 * k, 0.024 * k), 5, 4)


def herr(on, mat, hell, x, y0, z, h, dreh=0.0, bart=True, arme=None):
    """Bürger des 19. Jahrhunderts im langen Gehrock: eine Hand am Aufschlag, in der anderen eine Schriftrolle; `arme`: je Arm (Ellbogen, Hand), rechts zuerst."""
    k = h / 1.8
    P = steller(x, y0, z, dreh, k)
    R = lambda f: on(mat).moved(f, P)
    I = lambda a, v, d: (a, v, d)
    for e, vor in ((-1, 0.0), (1, 0.09)):
        R(lambda: on(mat).tube([(e * 0.09, 0.62, 0.02), (e * 0.1, 0.36, vor * 0.6 + 0.01), (e * 0.105, 0.06, vor)], stufen(0.085, 0.07, 0.06), 8))
        R(lambda: on(mat).ellipsoid((e * 0.115, 0.045, vor + 0.06), (0.052, 0.045, 0.135), 8, 5))
    # Rock: Schoß mit Falten, hinten länger, vorn offen über der Weste
    n = 30
    rows = []
    for v, a, d, mz, f in ((0.42, 0.235, 0.19, -0.03, 0.07), (0.62, 0.225, 0.175, -0.02, 0.05), (0.85, 0.2, 0.155, 0.0, 0.03), (1.02, 0.178, 0.135, 0.01, 0.01), (1.2, 0.205, 0.14, 0.01, 0.0), (1.36, 0.205, 0.12, 0.0, 0.0), (1.46, 0.1, 0.085, 0.0, 0.0)):
        rows.append([(a * (1 + f * math.cos(i / n * TAU * 8)) * math.cos(i / n * TAU), v, mz + d * (1 + f * math.cos(i / n * TAU * 8)) * math.sin(i / n * TAU)) for i in range(n + 1)])
    R(lambda: on(mat).grid(rows, lambda p: (p[0], 0.05, p[2])))
    for e in (-1, 1):
        on(hell).moved(lambda: on(hell).tube([(e * 0.045, 1.44, 0.095), (e * 0.1, 1.3, 0.145), (e * 0.07, 1.05, 0.155), (e * 0.05, 0.8, 0.165), (e * 0.075, 0.44, 0.168)], stufen(0.026, 0.036, 0.02, 0.014, 0.014), 5), P)
        R(lambda: on(mat).ellipsoid((e * 0.2, 1.355, 0.0), (0.085, 0.075, 0.085), 8, 6))
    for i in range(5):
        on(hell).moved(lambda: on(hell).ellipsoid((0.0, 1.27 - i * 0.075, 0.158), (0.011, 0.011, 0.008), 5, 3), P)
    rechts, links = arme or (((-0.32, 1.12, 0.0), (-0.12, 1.16, 0.16)), ((0.3, 1.1, -0.01), (0.29, 0.88, 0.1)))
    R(lambda: on(mat).tube([(-0.235, 1.35, 0.0), *rechts], stufen(0.068, 0.058, 0.043), 8))
    R(lambda: on(mat).tube([(0.235, 1.35, 0.0), *links], stufen(0.068, 0.056, 0.043), 8))
    for c in (tuple(lerp(a, b, 1.12) for a, b in zip(*q)) for q in (rechts, links)) if arme else ((-0.09, 1.17, 0.17), (0.29, 0.85, 0.115)):
        on(hell).moved(lambda: on(hell).ellipsoid(c, (0.045, 0.045, 0.05), 7, 5), P)
    if not arme:
        on(hell).moved(lambda: on(hell).tube([(0.24, 0.79, 0.16), (0.33, 0.9, 0.08)], 0.028, seg=7), P)
    on(hell).moved(lambda: on(hell).tube([(0, 1.44, 0.0), (0, 1.58, 0.03)], 0.052, seg=8, caps=False), P)
    on(hell).moved(lambda: on(hell).tube([(-0.06, 1.475, 0.085), (0, 1.462, 0.115), (0.06, 1.475, 0.085)], 0.022, seg=6), P)
    kopf(on, mat, hell, P, k, bart=bart, keim=3)


# ---------------------------------------------------------------- Denkmäler

def standbild_bronze():
    b = Bau()
    y = sockel(b, 0, (2.1, 1.75, 1.15, 1.45))
    w = Wand(b.on, (-0.575, 0.575), (0.575, 0.575))
    kranz(b.on, lambda u, v, o=0.0: w.P(0.575 + u, 1.42 + v, o), 0.24, 0x8e7a35)
    block(b, BRONZE, 0.78, 0.08, 0.7, y)
    herr(b.on, BRONZE, PATINA, 0, y + 0.08, 0, 2.35)
    return b.t.skins


def standbild_marmor():
    b = Bau()
    y = sockel(b, 0, (1.9, 1.55, 1.0, 1.25), lit('fels', 0xb4ada0), 0xc9c3b5)
    w = Wand(b.on, (-0.5, 0.5), (0.5, 0.5))
    zeilen(b.on, 0x7f786a, lambda u, v: w.P(0.5 + u, 1.3 + v, 0.004), 4, 0.6, 0.1, random.Random(14), 0.03)
    block(b, 0xd6d1c4, 0.7, 0.07, 0.62, y)
    herr(b.on, 0xd3cec1, 0xdedacf, 0, y + 0.07, 0, 2.05)
    return b.t.skins


def standbild_stein():
    """Heiliger im Gewand mit Buch und Stab, Sandstein."""
    b = Bau()
    y = sockel(b, 0, (1.6, 1.3, 0.8, 1.35), SAND, 0xc0b092)
    w = Wand(b.on, (-0.4, 0.4), (0.4, 0.4))
    tafel(b.on, 0xa89a7c, lambda u, v, o=0.0: w.P(0.4 + u, 1.25 + v, o), 0.55, 0.55, 0.012)
    zeilen(b.on, 0x6d6350, lambda u, v: w.P(0.4 + u, 1.42 + v, 0.016), 5, 0.46, 0.085, random.Random(4))
    M = stand(b.on, 0xc4b598, 0, y, 0, 1.85, keim=2, arme=(((-0.33, 1.12, 0.03), (-0.13, 1.12, 0.2)), ((0.34, 1.12, 0.04), (0.36, 1.18, 0.2))))
    s = b.on(0xb5a688)
    s.moved(lambda: s.rbox((0.17, 0.22, 0.05), (-0.12, 1.18, 0.235), 0.01), M)
    s.moved(lambda: s.tube([(0.36, 0.02, 0.2), (0.36, 1.85, 0.2)], 0.018, seg=6), M)
    s.moved(lambda: s.tube([(0.27, 1.68, 0.2), (0.45, 1.68, 0.2)], 0.018, seg=6), M)
    s.moved(lambda: s.ellipsoid((0.03, 1.62, 0.115), (0.05, 0.075, 0.035), 7, 5), M)
    return b.t.skins


def bueste():
    b = Bau()
    on = b.on
    block(b, GRANIT, 0.95, 0.18, 0.85, unten=0.4)
    e = eck(0.26, 0.24)
    W.gesims(on, GRANIT, e, [(0.0, 1.5), (0.03, 0.32), (0.08, 0.26), (0.08, 0.18)])
    W.gesims(on, GRANIT, e, [(0.07, 1.66), (0.07, 1.58), (0.0, 1.5)])
    on(GRANIT).face([(-0.33, 1.66, 0.31), (0.33, 1.66, 0.31), (0.33, 1.66, -0.31), (-0.33, 1.66, -0.31)], (0, 1, 0))
    P = lambda u, v, o=0.0: (u, 1.1 + v, 0.262 - v * 0.02 + o)
    tafel(on, BRONZE, P, 0.36, 0.26, 0.015)
    zeilen(on, MESSING, lambda u, v: P(u, v + 0.07, 0.019), 3, 0.28, 0.07, random.Random(9), 0.02)
    k = 1.28
    M = steller(0, 1.8 - 1.3 * k + 0.02, 0, 0, k)
    s = on(BRONZE)
    b.dreh(BRONZE, 0, 0, [(0.13, 1.66), (0.13, 1.7), (0.08, 1.74), (0.09, 1.82)], 12)
    s.moved(lambda: ringe(s, [(0, 1.3, 0.02, 0.06, 0.06), (0, 1.33, 0.03, 0.17, 0.11), (0, 1.39, 0.02, 0.225, 0.125), (0, 1.44, 0.0, 0.2, 0.105), (0, 1.49, 0.0, 0.1, 0.08)], 18), M)
    for f in (-1, 1):
        on(PATINA).moved(lambda: on(PATINA).tube([(f * 0.05, 1.485, 0.075), (f * 0.1, 1.42, 0.135), (f * 0.03, 1.33, 0.14)], stufen(0.018, 0.03, 0.02), 5), M)
    on(PATINA).moved(lambda: on(PATINA).tube([(0, 1.45, 0.0), (0, 1.6, 0.03)], 0.054, seg=9, caps=False), M)
    kopf(on, BRONZE, PATINA, M, k, keim=5)
    return b.t.skins


def stele():
    b = Bau()
    on, r = b.on, random.Random(12)
    block(b, GRANIT, 1.25, 0.12, 0.75, unten=0.4)
    mat = 0x6f7173
    q = [(-0.42, 0.12), (0.42, 0.12), (0.4, 2.1), (0.16, 2.2), (-0.39, 2.13)]
    for s in (1, -1):
        on(mat).face([(x, y, s * 0.13) for x, y in q], (0, 0, s))
    for i in range(5):
        a, c = q[i], q[(i + 1) % 5]
        n = 5
        rows = [[(lerp(a[0], c[0], k / n), lerp(a[1], c[1], k / n), t * 0.13 * (1 + r.uniform(-0.12, 0.05) * (abs(t) < 1))) for k in range(n + 1)] for t in (-1, -0.4, 0.35, 1)]
        on(lit('fels', 0x7b7c7d)).grid(rows, (c[1] - a[1], a[0] - c[0], 0))
    P = lambda u, v: (u, v, 0.134)
    schrift(on, 0xd8d6cf, 'ZUM', lambda u, v: P(u, 1.72 + v), (0, 0, 1), 0.1, dick=0.17)
    schrift(on, 0xd8d6cf, 'GEDENKEN', lambda u, v: P(u, 1.54 + v), (0, 0, 1), 0.1, dick=0.17)
    zeilen(on, 0xc4c2ba, lambda u, v: P(u, 1.36 + v), 7, 0.62, 0.1, r, 0.02)
    return b.t.skins


def gedenkstein():
    b = Bau()
    on = b.on
    Q.fels(on, 0, 0.5, 0, 0.85, 0.95, 0.5, 23, lit('fels', 0x87837a), nu=14, nv=10, kante=0.18, dreh=0.2)
    P = lambda u, v, o=0.0: (u, 0.72 + v, 0.47 - v * 0.22 + o)
    tafel(on, BRONZE, P, 0.62, 0.44, 0.03)
    schrift(on, MESSING, 'ZUR ERINNERUNG', lambda u, v: P(u, 0.09 + v, 0.036), (0, 0.2, 1), 0.05, dick=0.18)
    zeilen(on, MESSING, lambda u, v: P(u, 0.03 + v, 0.036), 4, 0.5, 0.06, random.Random(2), 0.018)
    for i in range(9):
        a = i / 9 * TAU + 0.3
        Q.fels(on, 1.05 * math.cos(a), 0.04, 0.72 * math.sin(a), 0.16, 0.12, 0.14, 40 + i, nu=6, nv=4)
    r = random.Random(3)
    for i in range(26):
        a = r.uniform(0, TAU)
        q = r.uniform(0.75, 1.0)
        on(Q.LAUB[i % 4]).ellipsoid((q * math.cos(a), 0.07, q * 0.7 * math.sin(a)), (0.13, 0.09, 0.13), 5, 3)
    return b.t.skins


def ehrenmal():
    b = Bau()
    on, r = b.on, random.Random(8)
    stein = lit('stein', 0xa49c8b)
    for i, (br, t) in enumerate(((5.2, 2.4), (4.7, 1.95))):
        block(b, GRANIT, br, 0.15, t, i * 0.15, unten=0.4 if not i else 0)
    y = 0.3
    for s in (-1, 1):
        b.quader(stein, *sorted((s * 0.75, s * 2.1)), y, y + 1.75, -0.62, -0.14)
        b.quader(0x8f8878, *sorted((s * 0.75, s * 2.18)), y + 1.75, y + 1.89, -0.7, -0.06)
        P = lambda u, v, o=0.0, s=s: (s * 1.42 + u, y + 1.0 + v, -0.14 + o)
        tafel(on, 0x3b3c3a, P, 1.02, 1.05, 0.02)
        zeilen(on, 0xc9bf9c, lambda u, v: P(u, 0.4 + v, 0.024), 11, 0.86, 0.082, r, 0.018)
        b.dreh(0x77725f, s * 2.35, 0.35, [(0.2, y), (0.2, y + 0.1), (0.09, y + 0.2), (0.09, y + 0.55), (0.28, y + 0.75), (0.3, y + 0.82)], 12)
    b.quader(stein, -0.75, 0.75, y, y + 2.7, -0.7, 0.0)
    b.quader(0x8f8878, -0.84, 0.84, y + 2.7, y + 2.86, -0.78, 0.08)
    b.quader(0xc3baa4, -0.11, 0.11, y + 1.05, y + 2.5, 0.0, 0.07)
    b.quader(0xc3baa4, -0.42, 0.42, y + 1.9, y + 2.12, 0.0, 0.07)
    schrift(on, 0x5a5548, 'DEN OPFERN', lambda u, v: (u, y + 0.78 + v, 0.008), (0, 0, 1), 0.13, dick=0.17)
    kranz(on, lambda u, v, o=0.0: (u, y + 0.42 + v * 0.95, 0.12 + o - v * 0.25), 0.33)
    for s in (-1, 1):
        Q.busch(on, s * 1.45, y, 0.32, 0.5, 0.28, 0.26, 31 + s, dichte=1.2)
    return b.t.skins


def wegekreuz():
    """Rheinisches Steinwegkreuz des 18. Jahrhunderts aus Trachyt: Schaft mit Inschrift und Muschelnische, leicht verwittert."""
    b = Bau()
    on = b.on
    block(b, lit('fels', TRACHYT), 1.0, 0.22, 0.8, unten=0.4)
    block(b, TRACHYT, 0.78, 0.5, 0.52, 0.22)
    d = 0.11
    form = [(-0.3, 0.72), (0.3, 0.72), (0.3, 1.38), (0.19, 1.52), (0.15, 1.95), (0.52, 1.95), (0.56, 2.28), (0.15, 2.28), (0.18, 2.75), (-0.18, 2.75), (-0.15, 2.28), (-0.56, 2.28), (-0.52, 1.95), (-0.15, 1.95), (-0.19, 1.52), (-0.3, 1.38)]
    for s in (1, -1):
        for teil in ((0, 1, 2, 3, 14, 15), (3, 4, 13, 14), (4, 5, 6, 7, 10, 11, 12, 13), (7, 8, 9, 10)):
            on(TRACHYT).face([(form[i][0], form[i][1], s * d) for i in teil], (0, 0, s))
    for i in range(16):
        a, c = form[i], form[(i + 1) % 16]
        on(0x7d776a).face([(a[0], a[1], -d), (c[0], c[1], -d), (c[0], c[1], d), (a[0], a[1], d)], (c[1] - a[1], a[0] - c[0], 0))
    r = random.Random(17)
    zeilen(on, 0x57524a, lambda u, v: (u, 1.27 + v, d + 0.004), 6, 0.48, 0.09, r, 0.028)
    schrift(on, 0x57524a, 'IHS', lambda u, v: (u, 2.06 + v, d + 0.004), (0, 0, 1), 0.15, dick=0.16)
    schrift(on, 0x57524a, '1743', lambda u, v: (u, 0.42 + v, 0.264), (0, 0, 1), 0.13, dick=0.16)
    # Korpus
    s = on(0x9a9384)
    s.tube([(0, 2.62, d + 0.03), (0, 2.52, d + 0.03)], 0.035, seg=7)
    b.dreh(0x6b675b, 0, 0, [(0.001, 2.75), (0.001, 2.76)], 4)
    for x, fz in ((-0.3, 0.06), (0.24, 0.02)):  # Grablichter und Blumen
        b.dreh(0xb5271e, x, 0.42 + fz, [(0.045, 0.22), (0.05, 0.36), (0.03, 0.4)], 9)
    on(0x6d5a48).tube([(0.02, 0.22, 0.44), (0.02, 0.38, 0.44)], 0.06, seg=8)
    for i in range(14):
        a = i * 2.4
        q = 0.05 + 0.07 * (i / 14)
        on((0xd8c33f, 0xc8475a, 0xe7e2d6, 0x5a7a3d)[i % 4]).ellipsoid((0.02 + q * math.cos(a), 0.46 + 0.05 * math.cos(i), 0.44 + q * math.sin(a)), (0.035, 0.035, 0.035), 5, 3)
    return b.t.skins


def bildstock():
    b = Bau()
    on = b.on
    putz, stein, schiefer = 0xd9d0ba, lit('fels', 0x97907f), lit('schiefer', 0x4c5257)
    block(b, stein, 1.15, 0.2, 0.95, unten=0.4)
    block(b, putz, 0.72, 1.05, 0.58, 0.2)
    block(b, 0xa59b86, 0.86, 0.1, 0.7, 1.25)
    y0, y1, w, t = 1.35, 2.3, 0.4, 0.31
    # Gehäuse mit Rundbogennische
    n, rn, ym = 10, 0.24, 1.95
    bogen = [(rn, y0 + 0.08)] + [(rn * math.cos(k / n * math.pi), ym + rn * math.sin(k / n * math.pi)) for k in range(n + 1)] + [(-rn, y0 + 0.08)]
    for s in (-1, 1):
        on(putz).face([(s * w, y0, t), (s * rn, y0, t), (s * rn, ym, t), (s * w, ym, t)], (0, 0, 1))
        q = [p for p in bogen[1:-1] if p[0] * s >= -1e-6]
        q = q if s > 0 else q[::-1]
        for a, c in zip(q, q[1:]):
            on(putz).face([(s * w, a[1], t), (a[0], a[1], t), (c[0], c[1], t), (s * w, c[1], t)], (0, 0, 1))
        on(putz).face([(s * w, y0, t), (s * w, y0, -t), (s * w, y1, -t), (s * w, y1, t)], (s, 0, 0))
    on(putz).face([(-w, ym + rn, t), (w, ym + rn, t), (w, y1, t), (-w, y1, t)], (0, 0, 1))
    on(putz).face([(-w, y0, -t), (w, y0, -t), (w, y1, -t), (-w, y1, -t)], (0, 0, -1))
    on(putz).face([(-rn, y0, t), (rn, y0, t), (rn, y0 + 0.08, t), (-rn, y0 + 0.08, t)], (0, 0, 1))
    for a, c in zip(bogen, bogen[1:]):
        m = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2 - 1.75)
        on(0xb8ae98).face([(a[0], a[1], t), (c[0], c[1], t), (c[0], c[1], -0.02), (a[0], a[1], -0.02)], (-m[0], -m[1], 0))
    on(0x3f5f86).face([(p[0], p[1], -0.02) for p in bogen], (0, 0, 1))
    on(0xb8ae98).face([(-rn, y0 + 0.08, -0.02), (rn, y0 + 0.08, -0.02), (rn, y0 + 0.08, t), (-rn, y0 + 0.08, t)], (0, 1, 0))
    stand(on, 0xe6dfd0, 0, y0 + 0.08, 0.1, 0.62, keim=4, falten=7)
    on(0xd2b04a).tube([(0.045 * math.cos(k / 8 * TAU), y0 + 0.7, 0.1 + 0.045 * math.sin(k / 8 * TAU)) for k in range(9)], 0.006, seg=4, caps=False)
    for x in (-0.16, 0.0, 0.16):  # Gitter
        on(DUNKEL).tube([(x, y0 + 0.08, t - 0.02), (x, ym + math.sqrt(rn * rn - x * x), t - 0.02)], 0.008, seg=4)
    on(DUNKEL).tube([(-rn, 1.72, t - 0.02), (rn, 1.72, t - 0.02)], 0.008, seg=4)
    for s in (-1, 1):  # Satteldach quer
        on(schiefer).face([(s * 0.52, y1 - 0.06, 0.42), (s * 0.52, y1 - 0.06, -0.42), (0, y1 + 0.42, -0.42), (0, y1 + 0.42, 0.42)], (s, 1, 0))
        on(0x7a5a3e).face([(s * 0.52, y1 - 0.11, 0.42), (s * 0.52, y1 - 0.11, -0.42), (0, y1 + 0.37, -0.42), (0, y1 + 0.37, 0.42)], (-s, -1, 0))
        on(putz).face([(-w, y1, s * t), (w, y1, s * t), (0, y1 + 0.37, s * t)], (0, 0, s))
        for e in (-1, 1):
            on(0x7a5a3e).face([(s * 0.52, y1 - 0.11, e * 0.42), (s * 0.52, y1 - 0.06, e * 0.42), (0, y1 + 0.42, e * 0.42), (0, y1 + 0.37, e * 0.42)], (0, 0, e))
    on(DUNKEL).tube([(0, y1 + 0.38, 0), (0, y1 + 0.78, 0)], 0.016, seg=5)
    on(DUNKEL).tube([(-0.11, y1 + 0.64, 0), (0.11, y1 + 0.64, 0)], 0.014, seg=5)
    b.dreh(0xb5271e, 0.25, 0.37, [(0.045, 0.2), (0.05, 0.34), (0.03, 0.38)], 9)
    Q.busch(on, -0.32, 0.2, 0.38, 0.17, 0.16, 0.12, 12)
    return b.t.skins


def jupitersaeule():
    """Römische Jupitersäule (Kopie): Viergötterstein, Schuppensäule, Kapitell, thronender Gott."""
    b = Bau()
    on = b.on
    y = block(b, KALK, 1.5, 0.3, 1.5, unten=0.4)
    e = eck(0.42)
    W.gesims(on, KALK, e, [(0.0, y + 0.2), (0.07, y + 0.12), (0.07, y)])
    for i in range(4):
        w = Wand(on, e[i], e[(i + 1) % 4])
        w.q(KALK, 0, w.L, y + 0.2, y + 1.4, 0)
        w.q(0xa89c82, 0.1, w.L - 0.1, y + 0.3, y + 1.3, 0.004)
        a = math.atan2(w.V(0, 0, 1)[0], w.V(0, 0, 1)[2])
        c = w.P(w.L / 2, y + 0.32, 0.01)
        stand(on, 0xc2b698, c[0], c[1], c[2], 0.92, dreh=a, keim=i + 1, falten=6, mantel=False)
    W.gesims(on, KALK, e, [(0.1, y + 1.62), (0.1, y + 1.54), (0.0, y + 1.4)])
    on(KALK).face([(p[0] * 1.24, y + 1.62, p[1] * 1.24) for p in e], (0, 1, 0))
    y += 1.62
    b.dreh(KALK, 0, 0, [(0.36, y), (0.36, y + 0.08), (0.3, y + 0.14), (0.33, y + 0.2), (0.27, y + 0.26)], 16)
    y += 0.26
    H = 2.5
    b.dreh(KALK, 0, 0, [(0.26, y), (0.255, y + H * 0.5), (0.215, y + H)], 18, caps=False)
    for j in range(13):  # Schuppen
        for i in range(12):
            a = (i + 0.5 * (j % 2)) / 12 * TAU
            q = lerp(0.262, 0.222, j / 13)
            v = y + 0.1 + j * H / 13.4
            on(0xb7ab8f).ellipsoid((q * math.cos(a), v, q * math.sin(a)), (0.05, 0.085, 0.05), 5, 3)
    y += H
    b.dreh(KALK, 0, 0, [(0.23, y), (0.25, y + 0.05), (0.22, y + 0.08), (0.27, y + 0.24), (0.34, y + 0.36)], 16)
    for i in range(8):
        a = i / 8 * TAU
        on(0xb7ab8f).tube([(0.23 * math.cos(a), y + 0.08, 0.23 * math.sin(a)), (0.3 * math.cos(a), y + 0.27, 0.3 * math.sin(a)), (0.38 * math.cos(a), y + 0.3, 0.38 * math.sin(a))], stufen(0.05, 0.045, 0.02), 5)
    block(b, KALK, 0.8, 0.1, 0.8, y + 0.36)
    y += 0.46
    b.quader(KALK, -0.24, 0.24, y, y + 0.42, -0.28, 0.1)
    b.quader(KALK, -0.24, 0.24, y + 0.42, y + 0.98, -0.3, -0.2)
    s = on(0xd2c7ad)
    ringe(s, [(0, y + 0.4, -0.05, 0.19, 0.15), (0, y + 0.6, -0.07, 0.16, 0.12), (0, y + 0.85, -0.07, 0.2, 0.12), (0, y + 0.95, -0.07, 0.09, 0.08)], 12)
    for f in (-1, 1):
        s.tube([(f * 0.1, y + 0.46, 0.0), (f * 0.12, y + 0.47, 0.22), (f * 0.12, y + 0.06, 0.24)], stufen(0.09, 0.08, 0.05), 7)
        s.tube([(f * 0.19, y + 0.86, -0.06), (f * 0.28, y + 0.68, 0.0), (f * (0.3 if f > 0 else 0.12), y + (0.86 if f > 0 else 0.58), 0.16)], stufen(0.05, 0.045, 0.035), 6)
    s.tube([(0.31, y + 0.0, 0.17), (0.31, y + 1.25, 0.17)], 0.015, seg=5)
    kopf(on, 0xb7ab8f, 0xd2c7ad, steller(0, y + 1.07 - 1.68 * 0.95, -0.06, 0, 0.95), 0.95, bart=True)
    return b.t.skins


def grabstein():
    """Kopie eines römischen Grabsteins: Giebel mit Rosette, Reiter- oder Brustbild in der Nische, lateinische Zeilen."""
    b = Bau()
    on = b.on
    block(b, lit('fels', KALK), 1.1, 0.16, 0.6, unten=0.4)
    d, w = 0.14, 0.42
    umriss = [(-w, 0.16), (w, 0.16), (w, 1.95), (0, 2.35), (-w, 1.95)]
    for s in (-1, 1):
        on(KALK).face([(x, y, s * d) for x, y in umriss], (0, 0, s))
    for i in range(5):
        a, c = umriss[i], umriss[(i + 1) % 5]
        on(0xb9ad92).face([(a[0], a[1], -d), (c[0], c[1], -d), (c[0], c[1], d), (a[0], a[1], d)], (c[1] - a[1], a[0] - c[0], 0))
    n = 10
    rn, ym = 0.3, 1.52
    bogen = [(rn, 1.12)] + [(rn * math.cos(k / n * math.pi), ym + rn * math.sin(k / n * math.pi)) for k in range(n + 1)] + [(-rn, 1.12)]
    on(0x9b9077).face([(x, y, d + 0.004) for x, y in bogen], (0, 0, 1))
    for a, c in zip(bogen, bogen[1:]):
        on(0xd6cbb1).tube([(a[0], a[1], d + 0.01), (c[0], c[1], d + 0.01)], 0.022, seg=5)
    s = on(0xc9bea3)
    ringe(s, [(0, 1.12, d + 0.02, 0.2, 0.05), (0, 1.3, d + 0.02, 0.21, 0.07), (0, 1.42, d + 0.02, 0.17, 0.06), (0, 1.47, d + 0.02, 0.07, 0.05)], 12)
    kopf(on, 0xb2a78c, 0xc9bea3, steller(0, 1.6 - 1.68 * 0.9, d - 0.01, 0, 0.9), 0.9)
    s.tube([(-0.17, 1.4, d + 0.05), (-0.2, 1.22, d + 0.08), (-0.02, 1.2, d + 0.11)], 0.035, seg=6)
    for i in range(6):
        a = i / 6 * TAU
        s.ellipsoid((0.055 * math.cos(a), 2.05 + 0.055 * math.sin(a), d + 0.012), (0.035, 0.035, 0.016), 6, 3)
    for t, y in (('D M', 0.96), ('ANN XXII', 0.62)):
        schrift(on, 0x6f6550, t, lambda u, v, y=y: (u, y + v, d + 0.004), (0, 0, 1), 0.09, dick=0.16)
    zeilen(on, 0x6f6550, lambda u, v: (u, 0.86 + v, d + 0.004), 2, 0.64, 0.1, random.Random(5), 0.03)
    zeilen(on, 0x6f6550, lambda u, v: (u, 0.5 + v, d + 0.004), 3, 0.64, 0.09, random.Random(6), 0.03)
    return b.t.skins


# ---------------------------------------------------------------- Plastiken

def plastik_stahl():
    """Drei Edelstahlbänder, die sich umeinander winden."""
    b = Bau()
    on = b.on
    b.dreh(BETON, 0, 0, [(1.05, -0.3), (1.05, 0.12), (1.0, 0.16)], 24)
    for i in range(3):
        a0 = i / 3 * TAU
        n = 26
        rows = [[], [], [], []]
        for k in range(n + 1):
            t = k / n
            a = a0 + t * 3.4
            r = 0.72 * math.sin(math.pi * (0.12 + 0.8 * t)) + 0.1
            y = 0.14 + 3.1 * t
            dreh = a + 0.8 + t * 1.6
            c, s = math.cos(a) * r, math.sin(a) * r
            ux, uz = math.cos(dreh) * 0.17 * (1.1 - 0.5 * t), math.sin(dreh) * 0.17 * (1.1 - 0.5 * t)
            nx, nz = -math.sin(dreh) * 0.012, math.cos(dreh) * 0.012
            for q, (e, f) in enumerate(((-1, 1), (1, 1), (1, -1), (-1, -1))):
                rows[q].append((c + ux * e + nx * f, y, s + uz * e + nz * f))
        for q in range(4):
            u, v = rows[q], rows[(q + 1) % 4]
            m, o = rows[(q + 2) % 4], rows[(q + 3) % 4]
            for k in range(n):
                aus = [(u[k][j] + v[k][j] - m[k][j] - o[k][j]) for j in range(3)]
                on(STAHL if q % 2 == 0 else 0x8f969b).face([u[k], u[k + 1], v[k + 1], v[k]], aus)
    return b.t.skins


def plastik_rost():
    """Cortenstahl: geschlitzte Scheibe zwischen zwei geneigten Platten."""
    b = Bau()
    on = b.on
    b.quader(BETON, -1.5, 1.5, -0.3, 0.08, -0.9, 0.9)
    dick = 0.07
    n = 30
    for s in (-1, 1):
        P = lambda x, y, s=s: (x * 0.94, 1.18 + y, 0.12 + x * 0.34 + s * dick / 2)
        ring = [(1.08 * math.cos(k / n * TAU), 1.08 * math.sin(k / n * TAU)) for k in range(n)]
        innen = [(0.3 * math.cos(k / n * TAU) + 0.22, 0.3 * math.sin(k / n * TAU) + 0.18) for k in range(n)]
        for k in range(n):
            j = (k + 1) % n
            on(ROST).face([P(*ring[k]), P(*ring[j]), P(*innen[j]), P(*innen[k])], (-0.34 * s, 0, s))
    for kreis, s in ((1.08, 1), (0.3, -1)):
        for k in range(n):
            a, c = [((kreis * math.cos(q / n * TAU) + (0.22 if s < 0 else 0)), kreis * math.sin(q / n * TAU) + (0.18 if s < 0 else 0)) for q in (k, k + 1)]
            m = (math.cos((k + 0.5) / n * TAU) * s, math.sin((k + 0.5) / n * TAU) * s, 0)
            on(0x91542f).face([(a[0] * 0.94, 1.18 + a[1], 0.12 + a[0] * 0.34 + dick / 2), (c[0] * 0.94, 1.18 + c[1], 0.12 + c[0] * 0.34 + dick / 2), (c[0] * 0.94, 1.18 + c[1], 0.12 + c[0] * 0.34 - dick / 2), (a[0] * 0.94, 1.18 + a[1], 0.12 + a[0] * 0.34 - dick / 2)], m)
    for x, z, neig, h, br, g in ((-0.95, -0.35, 0.16, 2.7, 0.75, 0.3), (0.9, -0.2, -0.2, 2.1, 0.9, -0.5)):
        c, s = math.cos(g), math.sin(g)
        q = lambda u, y, o: (x + u * c + neig * y + o * s, y + 0.05, z - u * s + o * c)
        o = on(0x744024)
        for f in (-1, 1):
            o.face([q(-br / 2, 0, f * 0.045), q(br / 2, 0, f * 0.045), q(br / 2, h, f * 0.045), q(-br / 2, h - 0.35, f * 0.045)], (s * f, 0, c * f))
            on(0x91542f).face([q(f * br / 2, 0, -0.045), q(f * br / 2, 0, 0.045), q(f * br / 2, h if f > 0 else h - 0.35, 0.045), q(f * br / 2, h if f > 0 else h - 0.35, -0.045)], (c * f, 0, -s * f))
        on(0x91542f).face([q(-br / 2, h - 0.35, -0.045), q(-br / 2, h - 0.35, 0.045), q(br / 2, h, 0.045), q(br / 2, h, -0.045)], (0, 1, 0))
    return b.t.skins


def plastik_stein():
    """Durchbrochener Stein: glatter, in sich verdrehter Ring auf einem rauen Block."""
    b = Bau()
    on = b.on
    block(b, lit('fels', 0xa39d90), 1.15, 0.7, 0.85, unten=0.4)
    nu, nv = 34, 12
    rows = []
    for i in range(nu + 1):
        a = i / nu * TAU
        R = 0.62 + 0.09 * math.cos(2 * a + 0.6)
        r = 0.27 + 0.1 * math.sin(a + 0.8)
        m = (R * math.cos(a) * 0.92, 1.58 + R * math.sin(a) * 1.08, 0.1 * math.sin(a))
        rows.append([(m[0] + r * math.cos(v / nv * TAU + a * 0.5) * math.cos(a) * 0.85, m[1] + r * math.cos(v / nv * TAU + a * 0.5) * math.sin(a) * 0.85, m[2] + r * 1.05 * math.sin(v / nv * TAU + a * 0.5)) for v in range(nv + 1)])
    s = on(0xc9c3b6)
    for i in range(nu):
        a = (i + 0.5) / nu * TAU
        c = (0.62 * math.cos(a) * 0.92, 1.58 + 0.62 * math.sin(a) * 1.08, 0.0)
        s.grid([rows[i], rows[i + 1]], lambda p, c=c: (p[0] - c[0], p[1] - c[1], p[2] - c[2]))
    return b.t.skins


def plastik_bronze():
    """Hoher, gewundener Bronzekörper aus fließenden Schichten."""
    b = Bau()
    b.dreh(GRANIT, 0, 0, [(0.75, -0.3), (0.75, 0.2)], 20)
    n = 28
    rows = []
    for j in range(41):
        t = j / 40
        y = 0.2 + 2.9 * t
        mx, mz = 0.2 * math.sin(t * 5.2) * (1 - 0.3 * t), 0.17 * math.sin(t * 6.4 + 1.4)
        a, c = 0.46 - 0.17 * t + 0.12 * math.sin(t * 13 + 0.5), 0.4 - 0.13 * t + 0.11 * math.sin(t * 11 + 2.2)
        g = t * 2.6
        rows.append([(mx + a * math.cos(i / n * TAU) * math.cos(g) - c * math.sin(i / n * TAU) * math.sin(g), y, mz + a * math.cos(i / n * TAU) * math.sin(g) + c * math.sin(i / n * TAU) * math.cos(g)) for i in range(n + 1)])
    for j in range(40):
        m = [sum(p[k] for p in rows[j]) / (n + 1) for k in range(3)]
        b.on((BRONZE, 0x565947)[(j // 2) % 2]).grid([rows[j], rows[j + 1]], lambda p, m=m: (p[0] - m[0], 0.02, p[2] - m[2]))
    b.on(BRONZE).face(rows[-1][:-1], (0, 1, 0))
    return b.t.skins


def plastik_figur():
    """Kleine Gruppe stilisierter Figuren aus Bronze: Mann, Frau und Kind."""
    b = Bau()
    on = b.on
    b.quader(GRANIT, -0.95, 0.95, -0.3, 0.22, -0.55, 0.55)
    for x, z, k, br, dreh, mat in ((-0.42, -0.08, 1.18, 1.12, 0.35, BRONZE), (0.36, -0.1, 1.08, 1.0, -0.4, 0x565947), (0.02, 0.24, 0.66, 0.95, 0.05, PATINA)):
        P = steller(x, 0.22, z, dreh, k)
        s = on(mat)
        def bau():
            ringe(s, [(0, 0.0, 0, 0.2 * br, 0.15), (0, 0.35, 0.01, 0.17 * br, 0.135), (0, 0.8, 0.0, 0.19 * br, 0.15), (0, 1.02, 0.01, 0.15 * br, 0.125), (0, 1.25, 0.01, 0.2 * br, 0.135), (0, 1.38, 0.0, 0.16 * br, 0.11), (0, 1.46, 0.0, 0.07, 0.065)], 16)
            s.tube([(0, 1.44, 0), (0, 1.56, 0.01)], 0.05, 8, caps=False)
            s.ellipsoid((0, 1.68, 0.02), (0.09, 0.135, 0.105), 12, 9)
            for e in (-1, 1):
                s.tube([(e * 0.2 * br, 1.31, 0), (e * 0.29 * br, 1.05, 0.02), (e * 0.2 * br, 0.82, 0.13)], stufen(0.062, 0.052, 0.038), 8)
        s.moved(bau, P)
    return b.t.skins


def installation():
    """Reihe farbiger Stahlrahmen, jeder ein Stück weiter gedreht."""
    b = Bau()
    on = b.on
    farben = (0xb23a2e, 0xd07a2a, 0xd9b13b, 0x4f8a4a, 0x2f7f93, 0x2f5597, 0x6a4a8c)
    b.quader(BETON, -2.5, 2.5, -0.3, 0.06, -0.55, 0.55)
    for i, f in enumerate(farben):
        x = lerp(-2.1, 2.1, i / 6)
        g = lerp(-0.7, 0.7, i / 6)
        h, w = 2.0 + 0.7 * math.sin(i / 6 * math.pi), 0.62
        c, s = math.cos(math.pi / 2 + g), math.sin(math.pi / 2 + g)
        e = [(x + u * c, y, u * s) for u, y in ((-w / 2, 0.05), (-w / 2, h), (w / 2, h), (w / 2, 0.05))]
        for a, q in zip(e, e[1:]):
            on(f).tube([a, q], 0.045, seg=4)
    return b.t.skins


# ---------------------------------------------------------------- Brunnen

def becken(b, r, h, mat, wasser, dick=0.28, n=28, stufe=0.0):
    """Rundes Becken: Stufe, Wand mit gerundeter Krone, Wasserspiegel."""
    if stufe:
        b.dreh(mat, 0, 0, [(r + stufe, -0.4), (r + stufe, 0.13)], n)
    ring = lambda q, y: [(q * math.cos(k / n * TAU), y, q * math.sin(k / n * TAU)) for k in range(n + 1)]
    s = b.on(mat)
    s.grid([ring(r - 0.03, -0.4), ring(r - 0.03, h - 0.13), ring(r + 0.05, h - 0.1), ring(r + 0.05, h - 0.02), ring(r + 0.02, h)], lambda p: (p[0], 0.05, p[2]))
    s.grid([ring(r + 0.02, h), ring(r - dick, h)], (0, 1, 0))
    s.grid([ring(r - dick, h), ring(r - dick, wasser - 0.3)], lambda p: (-p[0], 0.05, -p[2]))
    b.on(NASS).face(ring(r - dick + 0.01, wasser)[:-1], (0, 1, 0))


def bogenstrahl(on, a, c, hoch, r=0.014):
    """Wasserstrahl von a nach c mit Scheitel `hoch` über a, unten Schaumkreis."""
    n = 9
    pts = []
    T = math.sqrt(hoch) + math.sqrt(max(0.01, a[1] + hoch - c[1]))
    for k in range(n + 1):
        t = k / n
        s = t * T - math.sqrt(hoch)
        pts.append((lerp(a[0], c[0], t), a[1] + hoch - s * s, lerp(a[2], c[2], t)))
    on(STRAHL).tube(pts, lambda t: r * (1 + 0.8 * t), seg=4)
    on(STRAHL).ellipsoid((c[0], c[1] + 0.01, c[2]), (0.09, 0.03, 0.09), 7, 3)


def brunnen_schale():
    b = Bau()
    on = b.on
    stein = 0xa29a89
    becken(b, 1.7, 0.55, stein, 0.4, stufe=0.35)
    b.dreh(stein, 0, 0, [(0.42, 0.1), (0.42, 0.45), (0.2, 0.6), (0.17, 1.15), (0.26, 1.25), (0.78, 1.42), (0.82, 1.5), (0.74, 1.5)], 22)
    b.dreh(NASS, 0, 0, [(0.735, 1.47), (0.735, 1.475)], 22)
    b.dreh(stein, 0, 0, [(0.12, 1.44), (0.09, 1.8), (0.14, 1.86), (0.36, 1.96), (0.38, 2.01), (0.33, 2.01)], 18)
    b.dreh(NASS, 0, 0, [(0.325, 1.99), (0.325, 1.995)], 18)
    b.dreh(BRONZE, 0, 0, [(0.05, 1.98), (0.03, 2.12)], 8)
    on(STRAHL).tube([(0, 2.1, 0), (0, 2.45, 0)], lambda t: 0.02 + 0.03 * t, seg=6)
    for i in range(8):
        a = i / 8 * TAU
        c, s = math.cos(a), math.sin(a)
        bogenstrahl(on, (0.37 * c, 2.0, 0.37 * s), (0.55 * c, 1.48, 0.55 * s), 0.015, 0.012)
        c, s = math.cos(a + 0.4), math.sin(a + 0.4)
        bogenstrahl(on, (0.8 * c, 1.49, 0.8 * s), (1.03 * c, 0.41, 1.03 * s), 0.02, 0.016)
    return b.t.skins


def brunnen_gross():
    """Rundes Becken von 8 m mit Fontäne und Strahlenkranz."""
    b = Bau()
    on = b.on
    becken(b, 4.0, 0.5, lit('fels', 0x9a948a), 0.34, 0.42, 48, 0.4)
    becken(b, 1.25, 0.62, 0x9a948a, 0.55, 0.2, 26)
    b.dreh(BRONZE, 0, 0, [(0.12, 0.4), (0.08, 0.75)], 10)
    for i in range(7):
        a = i / 7 * TAU
        q = 0.05 if i else 0
        on(STRAHL).tube([(q * math.cos(a), 0.74, q * math.sin(a)), (q * 1.8 * math.cos(a), 2.4 - 0.2 * (i % 3), q * 1.8 * math.sin(a))], lambda t: 0.035 + 0.035 * t, seg=6)
    on(STRAHL).ellipsoid((0, 2.42, 0), (0.2, 0.26, 0.2), 9, 6)
    on(STRAHL).ellipsoid((0, 0.57, 0), (0.62, 0.05, 0.62), 12, 4)
    for i in range(16):
        a = i / 16 * TAU
        c, s = math.cos(a), math.sin(a)
        b.dreh(BRONZE, 3.15 * c, 3.15 * s, [(0.035, 0.3), (0.025, 0.44)], 6)
        bogenstrahl(on, (3.15 * c, 0.44, 3.15 * s), (1.55 * c, 0.35, 1.55 * s), 0.95, 0.014)
    return b.t.skins


def brunnen_figur():
    """Marktbrunnen: achteckiges Becken, Pfeiler mit Löwenköpfen, Figur darauf."""
    b = Bau()
    on = b.on
    stein = 0xab9f87
    R, n = 2.3, 8
    ecke = lambda r, y, k: (r * math.cos((k + 0.5) / n * TAU), y, r * math.sin((k + 0.5) / n * TAU))
    for r0, r1, y0, y1 in ((R + 0.45, R + 0.45, -0.4, 0.14), (R, R, 0.14, 0.62), (R + 0.07, R + 0.07, 0.62, 0.76)):
        for k in range(n):
            a = (k + 1) / n * TAU
            on(stein).face([ecke(r0, y0, k), ecke(r0, y0, k + 1), ecke(r1, y1, k + 1), ecke(r1, y1, k)], (math.cos(a), 0, math.sin(a)))
    for k in range(n):
        a = (k + 1) / n * TAU
        on(stein).face([ecke(R + 0.45, 0.14, k), ecke(R + 0.45, 0.14, k + 1), ecke(R, 0.14, k + 1), ecke(R, 0.14, k)], (0, 1, 0))
        on(stein).face([ecke(R + 0.07, 0.76, k), ecke(R + 0.07, 0.76, k + 1), ecke(R - 0.24, 0.76, k + 1), ecke(R - 0.24, 0.76, k)], (0, 1, 0))
        on(stein).face([ecke(R - 0.24, 0.3, k), ecke(R - 0.24, 0.3, k + 1), ecke(R - 0.24, 0.76, k + 1), ecke(R - 0.24, 0.76, k)], (-math.cos(a), 0, -math.sin(a)))
        c, s = math.cos(a) * (R * 0.924 + 0.015), math.sin(a) * (R * 0.924 + 0.015)
        on(0x958a72).ellipsoid((c, 0.38, s), (0.13, 0.13, 0.13), 8, 5)
    on(NASS).face([ecke(R - 0.23, 0.58, k) for k in range(n)], (0, 1, 0))
    e = eck(0.36)
    W.gesims(on, stein, e, [(0.0, 0.95), (0.14, 0.85), (0.14, 0.3)])
    for i in range(4):
        w = Wand(on, e[i], e[(i + 1) % 4])
        w.q(stein, 0, w.L, 0.95, 2.05, 0)
        c = w.P(w.L / 2, 1.45, 0.02)
        v = w.V(0, 0, 1)
        on(BRONZE).ellipsoid(c, (0.15, 0.17, 0.15), 10, 7)
        on(BRONZE).ellipsoid((c[0] + v[0] * 0.1, 1.41, c[2] + v[2] * 0.1), (0.075, 0.06, 0.075), 7, 5)
        on(BRONZE).tube([(c[0] + v[0] * 0.12, 1.39, c[2] + v[2] * 0.12), (c[0] + v[0] * 0.24, 1.38, c[2] + v[2] * 0.24)], 0.018, seg=6)
        bogenstrahl(on, (c[0] + v[0] * 0.24, 1.38, c[2] + v[2] * 0.24), (c[0] + v[0] * 0.75, 0.59, c[2] + v[2] * 0.75), 0.01, 0.018)
    W.gesims(on, stein, e, [(0.14, 2.28), (0.14, 2.2), (0.0, 2.05)])
    on(stein).face([(p[0] * 1.39, 2.28, p[1] * 1.39) for p in e], (0, 1, 0))
    b.dreh(BRONZE, 0, 0, [(0.3, 2.28), (0.3, 2.34)], 12)
    stand(on, BRONZE, 0, 2.34, 0, 1.5, keim=3, arme=(((-0.33, 1.14, 0.03), (-0.2, 1.0, 0.2)), ((0.32, 1.45, 0.05), (0.28, 1.72, 0.12))))
    return b.t.skins


def brunnen_quelle():
    """Quellstein: Wasser läuft über einen Findling in ein Kiesbett."""
    b = Bau()
    on, r = b.on, random.Random(6)
    b.dreh(0x8d8779, 0, 0, [(1.35, -0.3), (1.35, 0.07), (1.2, 0.07)], 24, caps=False)
    b.dreh(NASS, 0, 0, [(1.2, 0.035), (1.2, 0.04)], 24)
    Q.fels(on, 0, 0.42, 0, 0.62, 0.72, 0.55, 5, lit('fels', 0x6d6c69), nu=14, nv=10, kante=0.12)
    for i in range(46):
        a, q = i * 2.399, 0.62 + 0.52 * ((i * 0.618) % 1)
        s = r.uniform(0.06, 0.12)
        on((0x9a958a, 0x837d70, 0xb0a998, 0x6f6c66)[i % 4]).ellipsoid((q * math.cos(a), 0.05, q * math.sin(a)), (s, s * 0.6, s * 0.85), 6, 4)
    for i in range(7):
        a = i / 7 * TAU + 0.2
        bogenstrahl(on, (0.1 * math.cos(a), 1.02, 0.1 * math.sin(a)), (0.72 * math.cos(a), 0.06, 0.6 * math.sin(a)), 0.03, 0.013)
    on(STRAHL).ellipsoid((0, 1.05, 0), (0.12, 0.1, 0.12), 8, 5)
    return b.t.skins


# ---------------------------------------------------------------- Kleines

def stolperstein():
    """Messingplatte von 96 mm Kantenlänge im Pflaster (ohne lesbaren Namen)."""
    b = Bau()
    on = b.on
    q, h = 0.055, 0.012
    on(MESSING).face([(-q, h, q), (q, h, q), (q, h, -q), (-q, h, -q)], (0, 1, 0))
    for a, c in (((-1, 1), (1, 1)), ((1, 1), (1, -1)), ((1, -1), (-1, -1)), ((-1, -1), (-1, 1))):
        on(0x8d6f34).face([(a[0] * q, h, a[1] * q), (c[0] * q, h, c[1] * q), (c[0] * (q + 0.012), -0.02, c[1] * (q + 0.012)), (a[0] * (q + 0.012), -0.02, a[1] * (q + 0.012))], (a[0] + c[0], 0.6, a[1] + c[1]))
    zeilen(on, 0x6b5222, lambda u, v: (u, h + 0.0015, -0.032 - v), 5, 0.085, 0.015, random.Random(1), 0.006)
    return b.t.skins


def geisterrad():
    """Weißes Fahrrad als Mahnung an einen Unfall, mit Blumen und Tafel."""
    b = Bau()
    on = b.on
    weiss = 0xe9e9e4
    P = lambda x, y, z=0.0: (x, y, z)
    for x in (-0.52, 0.52):
        ring = [P(x + 0.33 * math.cos(k / 18 * TAU), 0.35 + 0.33 * math.sin(k / 18 * TAU)) for k in range(19)]
        on(weiss).tube(ring, 0.02, seg=5, caps=False)
        for k in range(8):
            on(0xcfcfca).tube([P(x, 0.35), P(x + 0.32 * math.cos(k / 8 * TAU), 0.35 + 0.32 * math.sin(k / 8 * TAU))], 0.004, seg=3, caps=False)
    tret, sattel, lenk = P(-0.05, 0.32), P(-0.2, 0.86), P(0.38, 0.86)
    for a, c in ((tret, sattel), (tret, P(0.4, 0.74)), (P(-0.17, 0.78), lenk), (P(-0.52, 0.35), tret), (P(-0.52, 0.35), P(-0.17, 0.78)), (P(0.52, 0.35), P(0.36, 0.98)), (P(0.36, 0.98, -0.28), P(0.36, 0.98, 0.28))):
        on(weiss).tube([a, c], 0.018, seg=6)
    on(weiss).ellipsoid(P(-0.22, 0.92), (0.14, 0.04, 0.08), 8, 5)
    b.dreh(0x6f7478, -0.02, -0.18, [(0.03, -0.3), (0.03, 1.5)], 7)
    b.quader(0xe9e9e4, -0.2, 0.16, 1.15, 1.42, -0.15, -0.13)
    zeilen(on, 0x3c3f42, lambda u, v: (-0.02 + u, 1.36 + v, -0.128), 4, 0.28, 0.05, random.Random(3), 0.014)
    for i in range(22):
        a = i * 2.4
        q = 0.03 + 0.11 * ((i * 0.618) % 1)
        on((0xc8475a, 0xe7e2d6, 0xd8c33f, 0x4f7038)[i % 4]).ellipsoid((0.4 + q * math.cos(a), 0.12 + 0.05 * math.sin(i), 0.2 + q * math.sin(a)), (0.035, 0.035, 0.035), 5, 3)
    return b.t.skins


MODELS = {'Standbild-Bronze': standbild_bronze, 'Standbild-Stein': standbild_stein, 'Bueste': bueste, 'Stele': stele, 'Gedenkstein': gedenkstein, 'Ehrenmal': ehrenmal, 'Wegekreuz': wegekreuz, 'Bildstock': bildstock,
          'Jupitersaeule': jupitersaeule, 'Roemischer-Grabstein': grabstein, 'Plastik-Stahl': plastik_stahl, 'Plastik-Rost': plastik_rost, 'Plastik-Stein': plastik_stein, 'Plastik-Bronze': plastik_bronze,
          'Plastik-Figur': plastik_figur, 'Installation': installation, 'Brunnen-Schale': brunnen_schale, 'Brunnen-Gross': brunnen_gross, 'Brunnen-Figur': brunnen_figur, 'Brunnen-Quelle': brunnen_quelle,
          'Stolperstein': stolperstein, 'Geisterrad': geisterrad, 'Standbild-Marmor': standbild_marmor}

if __name__ == '__main__':
    W.schreibe(MODELS, 'mal.bin')
