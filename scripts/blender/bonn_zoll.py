"""Bonn: Alter Zoll (Bastion von 1644 am Rhein) mit Kanonen und Arndt-Denkmal → `src/bonn/zoll.bin`. Maße aus dem amtlichen Luftbild und dem
Oberflächenmodell, Mauerwerk nach Fotos. Beide Modelle liegen genordet (x nach Osten, z nach Süden), y = 0 ist die Terrasse (17,5 m); Terrasse und
Hang dahinter liefert das Gelände (`EINSCHNITTE` in `scripts/bonn/korrektur.mjs`), die Hindernisse `src/bonn/zoll.ts`.
blender -b --factory-startup -P scripts/blender/bonn_zoll.py   (Probe: NUR=<Modell> BONN_OUT=<Datei>)"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_garten as Q  # noqa: E402
import bonn_werk as W  # noqa: E402
from autos import TAU, lerp  # noqa: E402
from bauwerk import Bau, Wand, lit, schrift  # noqa: E402
from bonn_denkmal import steller, stufen  # noqa: E402
from bonn_mal import block, eck, herr  # noqa: E402

X0, Z0 = -9530.0, -338.0
MAUER, TURM, HANG = lit('feldziegel', 0xffffff), lit('bruch', 0x6f6a5f), lit('bruch', 0x8a8173)
BRUST, KAPPE, KORDON, QUADER = lit('bruch', 0xa09482), lit('fels', 0x9b9588), lit('fels', 0x5c5a55), lit('fels', 0xc2b79f)
BOESCHUNG, CORDON, KRONE = 0.27, -0.4, 0.8  # Neigung der Mauer (m je m), Höhe des Kordongesimses und der Brustwehr über der Terrasse


def m(*pts):
    """Weltkoordinaten → Maß des Modells."""
    return [(x - X0, z - Z0) for x, z in pts]


def versatz(p):
    """Eckpunkte eines Linienzugs mit Gehrung: `f(i, d)` rückt Ecke i um d nach außen (links herum gegangen, Süden = +z)."""
    n = [(-(b[1] - a[1]) / math.dist(a, b), (b[0] - a[0]) / math.dist(a, b)) for a, b in zip(p, p[1:])]

    def f(i, d):
        a, b = n[max(0, i - 1)], n[min(len(n) - 1, i)]
        k = 1 + a[0] * b[0] + a[1] * b[1]
        return p[i][0] + (a[0] + b[0]) / k * d, p[i][1] + (a[1] + b[1]) / k * d
    f.n = n
    return f


def baender(on, mat, p, prof, innen=False):
    """Zieht ein Profil [(Abstand nach außen, Höhe)] an einem Linienzug entlang; die Seitennormale zeigt nach außen (`innen`: nach innen)."""
    f, s = versatz(p), -1 if innen else 1
    for (d0, y0), (d1, y1) in zip(prof, prof[1:]):
        for i in range(len(p) - 1):
            a, b, c, e = f(i, d0), f(i + 1, d0), f(i + 1, d1), f(i, d1)
            t, h = d1 - d0, y1 - y0  # Normale des Streifens im Querschnitt
            nx, ny = (h, -t) if h > 1e-6 or (abs(h) <= 1e-6 and t < 0) else (-h, t)
            if abs(h) <= 1e-6:
                nx, ny = 0.0, 1.0
            on(mat).face([(a[0], y0, a[1]), (b[0], y0, b[1]), (c[0], y1, c[1]), (e[0], y1, e[1])], (f.n[i][0] * nx * s, ny if abs(h) <= 1e-6 else ny * s, f.n[i][1] * nx * s))


def brustwehr(on, p, y=0.0, h=KRONE, dick=0.65, aussen=None, mat=BRUST):
    """Brüstung mit Deckplatten; `aussen`: Unterkante der Außenseite."""
    baender(on, mat, p, [(0, y + CORDON if aussen is None else aussen), (0, y + h)])
    baender(on, mat, p, [(-dick, y - 0.15), (-dick, y + h)], True)
    baender(on, KAPPE, p, [(0.0, y + h - 0.02), (0.07, y + h), (0.07, y + h + 0.13)])
    baender(on, KAPPE, p, [(0.07, y + h + 0.13), (-dick - 0.05, y + h + 0.13)])
    baender(on, KAPPE, p, [(-dick, y + h - 0.02), (-dick - 0.05, y + h), (-dick - 0.05, y + h + 0.13)], True)


def ende(on, p, i, y0, y1, dick=0.65, mat=BRUST):
    """Stirnseite einer Brüstung am ersten (0) oder letzten (-1) Punkt."""
    f = versatz(p)
    k = 0 if i == 0 else len(p) - 1
    a, b = f(k, 0), f(k, -dick)
    q = (p[0][0] - p[1][0], p[0][1] - p[1][1]) if i == 0 else (p[-1][0] - p[-2][0], p[-1][1] - p[-2][1])
    on(mat).face([(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])], (q[0], 0, q[1]))
    on(KAPPE).face([(a[0], y1, a[1]), (b[0], y1, b[1]), (b[0], y1 + 0.13, b[1]), (a[0], y1 + 0.13, a[1])], (q[0], 0, q[1]))


def ecke(on, p, i, unten, keim):
    """Helle Eckquader, abwechselnd lang und kurz, die der Böschung folgen."""
    f, r = versatz(p), random.Random(keim)
    d0 = [(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), (p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1])]
    d = [(a / math.hypot(a, b), b / math.hypot(a, b)) for a, b in d0]
    y, k = CORDON - 0.12, 0
    while y > unten:
        h = r.uniform(0.36, 0.5)
        lang = (r.uniform(0.95, 1.2), r.uniform(0.5, 0.66))
        for s in (0, 1):
            l = lang[(k + s) % 2]
            q = []
            for v in (y - h + 0.02, y):
                e = f(i, BOESCHUNG * (CORDON - v) + 0.045)
                g = d[s]
                z = -1 if s == 0 else 1
                q.append(((e[0], v, e[1]), (e[0] + g[0] * l * z, v, e[1] + g[1] * l * z)))
            n = f.n[i - 1 + s]
            on(QUADER).face([q[0][0], q[0][1], q[1][1], q[1][0]], (n[0], 0.26, n[1]))
            rand = [q[0][1], q[1][1]]
            on(QUADER).face([rand[0], rand[1], (rand[1][0] - n[0] * 0.08, rand[1][1], rand[1][2] - n[1] * 0.08), (rand[0][0] - n[0] * 0.08, rand[0][1], rand[0][2] - n[1] * 0.08)], (g[0] * z, 0, g[1] * z))
        y -= h
        k += 1


def kanone(on, x, z, dreh):
    """Vorderlader auf Wandlafette mit Speichenrädern, Mündung nach `dreh` (0 = Süden)."""
    P = steller(x, 0, z, dreh)
    ROHR, HOLZ, REIF, EISEN = 0x43342b, 0x5a382c, 0x47545b, 0x2c2f31
    auf = lambda mat, f: on(mat).moved(lambda: f(on(mat)), P)
    st = [(-1.55, 0.03), (-1.5, 0.1), (-1.42, 0.06), (-1.34, 0.21), (-1.26, 0.255), (-1.18, 0.235), (-0.45, 0.215), (-0.42, 0.24), (-0.36, 0.24), (-0.33, 0.205), (0.35, 0.185), (0.38, 0.205), (0.44, 0.205), (0.47, 0.178), (1.35, 0.15), (1.42, 0.185), (1.5, 0.205), (1.58, 0.19), (1.6, 0.12), (1.45, 0.1)]
    neig = 0.055  # das Rohr zeigt leicht nach oben

    def rohr(s):
        s.grid([[(r * math.cos(k / 16 * TAU), 1.12 + d * neig + r * math.sin(k / 16 * TAU), d) for k in range(17)] for d, r in st], lambda p: (p[0], p[1] - 1.12 - p[2] * neig, 0.001))
        s.tube([(-0.42, 1.12, 0.05), (0.42, 1.12, 0.05)], 0.075, seg=8)
        for e in (-1, 1):  # Henkel
            s.tube([(e * 0.09, 1.3, -0.25), (e * 0.09, 1.4, -0.18), (e * 0.09, 1.4, 0.0), (e * 0.09, 1.3, 0.08)], 0.022, seg=5)
    auf(ROHR, rohr)
    auf(EISEN, lambda s: s.face([(0.1 * math.cos(k / 12 * TAU), 1.12 + 1.52 * neig + 0.1 * math.sin(k / 12 * TAU), 1.52) for k in range(12)], (0, 0, 1)))

    def wangen(s):  # zwei Bohlen, die nach hinten auf den Boden laufen
        for e in (-1, 1):
            a, b = e * 0.24, e * 0.35
            seite = [(0.55, 1.12), (0.5, 0.78), (-0.6, 0.62), (-2.75, 0.02), (-2.9, 0.12), (-2.75, 0.26), (-0.75, 1.0), (-0.35, 1.12), (-0.05, 1.18)]
            for u, n in ((a, -e), (b, e)):
                s.face([(u, v, d) for d, v in seite], (n, 0, 0))
            for i in range(len(seite)):
                (d0, v0), (d1, v1) = seite[i], seite[(i + 1) % len(seite)]
                mx, my = (v1 - v0), -(d1 - d0)
                cx, cy = (d0 + d1) / 2 + 0.7, (v0 + v1) / 2 - 0.65
                k = 1 if mx * cx + my * cy > 0 else -1
                s.face([(a, v0, d0), (b, v0, d0), (b, v1, d1), (a, v1, d1)], (0, my * k, mx * k))
        for d, v in ((-2.6, 0.12), (-1.5, 0.52), (0.3, 0.92)):
            s.tube([(-0.25, v, d), (0.25, v, d)], 0.065, seg=6)
    auf(HOLZ, wangen)
    auf(EISEN, lambda s: [s.tube([(-0.95, 0.72, 0.1), (0.95, 0.72, 0.1)], 0.05, seg=8)] + [s.tube([(e * 0.355, v - 0.06, d - 0.1), (e * 0.355, v + 0.06, d + 0.12)], 0.02, seg=4) for e in (-1, 1) for d, v in ((0.3, 1.0), (-0.2, 0.95), (-0.9, 0.7), (-1.7, 0.4))])
    for e in (-1, 1):
        x1 = e * 0.72
        ring = [(x1, 0.72 + 0.68 * math.sin(k / 28 * TAU), 0.1 + 0.68 * math.cos(k / 28 * TAU)) for k in range(29)]
        auf(REIF, lambda s: s.tube(ring, 0.042, seg=6, caps=False))
        auf(HOLZ, lambda s: s.tube([(x1, 0.72 + (p[1] - 0.72) * 0.9, 0.1 + (p[2] - 0.1) * 0.9) for p in ring], 0.05, seg=6, caps=False))
        auf(REIF, lambda s: s.tube([(x1 - 0.14, 0.72, 0.1), (x1 + 0.14, 0.72, 0.1)], stufen(0.1, 0.13, 0.13, 0.08), seg=10))
        auf(HOLZ, lambda s: [s.tube([(x1, 0.72, 0.1), (x1, 0.72 + 0.6 * math.sin(k / 12 * TAU), 0.1 + 0.6 * math.cos(k / 12 * TAU))], lambda t: lerp(0.045, 0.028, t), seg=5, caps=False) for k in range(12)])
        a = [P(x1 + u, 0, 0.1 + w) for u, w in ((-0.2, -0.3), (0.2, -0.3), (0.2, 0.3), (-0.2, 0.3))]
        on(KAPPE).face([(q[0], 0.045, q[2]) for q in a], (0, 1, 0))
        for i in range(4):
            q, w = a[i], a[(i + 1) % 4]
            c = P(x1, 0, 0.1)
            on(KAPPE).face([(q[0], -0.05, q[2]), (w[0], -0.05, w[2]), (w[0], 0.045, w[2]), (q[0], 0.045, q[2])], ((q[0] + w[0]) / 2 - c[0], 0, (q[2] + w[2]) / 2 - c[2]))


def leuchte(b, x, z, dreh):
    """Schlanke Mastleuchte mit flachem Kopf."""
    b.dreh(0x4b4e50, x, z, [(0.085, -0.1), (0.085, 0.9), (0.055, 1.0), (0.05, 5.6)], 8)
    P = steller(x, 5.5, z, dreh)
    e = [(-0.08, -0.1), (0.08, -0.1), (0.08, 0.62), (-0.08, 0.62)]
    for y, n in ((0.1, 1), (0.0, -1)):
        b.on(0x4b4e50).face([P(a, y, d) for a, d in e], (0, n, 0))
    for i in range(4):
        (a, d), (c, f) = e[i], e[(i + 1) % 4]
        q, o = P((a + c) / 2, 0, (d + f) / 2), P(0, 0, 0.26)
        b.on(0x4b4e50).face([P(a, 0, d), P(c, 0, f), P(c, 0.1, f), P(a, 0.1, d)], (q[0] - o[0], 0, q[2] - o[2]))
    b.on('licht').face([P(a * 0.8, -0.006, 0.12 + d * 0.72) for a, d in e], (0, -1, 0))


def tor(b, x, z, boden):
    """Kasemattentor in der Südmauer (seit 1926 Denkmal des Husarenregiments): Pfeiler aus Quadern, Rundbogen, schweres Gesims, darin Tafel und Kranz."""
    on, S, T = b.on, lit('stein', 0xa89d88), lit('fels', 0xa2977f)
    y0, h = boden, 3.7
    w = Wand(on, (x - 2.05, z), (x + 2.05, z))
    P = lambda u, v, o=0.0: (x + u, y0 + v, z + o)
    r, ks = 0.98, 2.15
    # Schauseite mit Bogenöffnung
    n = 14
    bogen = [(r * math.cos(math.pi * k / n), ks + r * math.sin(math.pi * k / n)) for k in range(n + 1)]
    for s in (-1, 1):
        on(S).face([P(s * r, -0.6), P(s * 1.75, -0.6), P(s * 1.75, ks), P(s * r, ks)], (0, 0, 1))
        on(S).face([P(s * 1.75, -0.6), P(s * 1.75, h), P(s * 1.75, h, -2.2), P(s * 1.75, -0.6, -0.6)], (s, 0, 0))
        for k in range(8):  # Bossenquader der Pfeiler
            v = 0.12 + k * 0.45
            if v + 0.42 > h - 0.05:
                break
            br = 0.16 if k % 2 else 0.0
            a, c, t = s * (r + 0.02 if v < ks - 0.3 else 1.36), s * (1.8 - br * 0.3), 0.07
            a, c = min(a, c), max(a, c)
            on(T).face([P(a, v, t), P(c, v, t), P(c, v + 0.4, t), P(a, v + 0.4, t)], (0, 0, 1))
            for u, m_ in ((a, -1), (c, 1)):
                on(T).face([P(u, v, 0), P(u, v, t), P(u, v + 0.4, t), P(u, v + 0.4, 0)], (m_, 0, 0))
            on(T).face([P(a, v + 0.4, 0), P(c, v + 0.4, 0), P(c, v + 0.4, t), P(a, v + 0.4, t)], (0, 1, 0))
            on(T).face([P(a, v, 0), P(c, v, 0), P(c, v, t), P(a, v, t)], (0, -1, 0))
        b.quader(T, x + min(s * 0.93, s * 1.85), x + max(s * 0.93, s * 1.85), y0 + ks - 0.24, y0 + ks, z - 0.02, z + 0.16, True)  # Kämpfer
        b.quader(T, x + min(s * 0.98, s * 1.95), x + max(s * 0.98, s * 1.95), y0 - 0.6, y0 + 0.12, z - 0.02, z + 0.2)
    for (u0, v0), (u1, v1) in zip(bogen, bogen[1:]):
        on(S).face([P(u0, v0), P(u1, v1), P(u1, h), P(u0, h)], (0, 0, 1))
        on(S).face([P(u0, v0), P(u1, v1), P(u1, v1, -0.7), P(u0, v0, -0.7)], (-(u0 + u1), 2 * ks - v0 - v1 - 0.01, 0))
        a, c = [(math.cos(math.pi * k / n), math.sin(math.pi * k / n)) for k in (bogen.index((u0, v0)), bogen.index((u1, v1)))]  # Bogensteine
        on(T).face([P(u0, v0, 0.05), P(u1, v1, 0.05), P(u1 + c[0] * 0.36, v1 + c[1] * 0.36, 0.05), P(u0 + a[0] * 0.36, v0 + a[1] * 0.36, 0.05)], (0, 0, 1))
        on(T).face([P(u0 + a[0] * 0.36, v0 + a[1] * 0.36, 0.05), P(u1 + c[0] * 0.36, v1 + c[1] * 0.36, 0.05), P(u1 + c[0] * 0.36, v1 + c[1] * 0.36, 0), P(u0 + a[0] * 0.36, v0 + a[1] * 0.36, 0)], (a[0] + c[0], a[1] + c[1], 0))
    b.quader(T, x - 0.17, x + 0.17, y0 + ks + r - 0.05, y0 + ks + r + 0.5, z - 0.02, z + 0.14, True)
    # Nische: Rückwand, Tafel, Relief zweier Reiter, Kranz
    on(lit('bruch', 0x4c4943)).face([P(-r, -0.6, -0.7), P(r, -0.6, -0.7)] + [P(u, v, -0.7) for u, v in bogen], (0, 0, 1))
    for s in (-1, 1):
        on(S).face([P(s * r, -0.6, 0), P(s * r, ks, 0), P(s * r, ks, -0.7), P(s * r, -0.6, -0.7)], (-s, 0, 0))
    b.quader(0x2e302d, x - 0.68, x + 0.68, y0 + 1.15, y0 + 2.45, z - 0.7, z - 0.62, True)
    schrift(on, 0x8f8464, '1815 HUSARENREGIMENT', lambda u, v: P(u, 2.2 + v, -0.615), (0, 0, 1), 0.085)
    schrift(on, 0x8f8464, 'KÖNIG WILHELM I. 1918', lambda u, v: P(u, 2.03 + v, -0.615), (0, 0, 1), 0.085)
    for s in (-1, 1):
        M = steller(x + s * 0.33, y0 + 1.2, z - 0.6, math.pi / 2, 0.36)
        k = on(0x51534a)
        k.moved(lambda: (k.ellipsoid((0, 1.15, 0), (0.24, 0.3, 0.7), 9, 6), k.tube([(0, 1.3, 0.55), (0, 1.75, 0.85), (0, 1.7, 1.15)], stufen(0.2, 0.15, 0.09), 7), [k.tube([(0, 1.0, d), (0, 0.5, d + e), (0, 0.05, d - e * 0.3)], 0.06, seg=5) for d, e in ((0.5, 0.2), (0.35, -0.05), (-0.5, -0.15), (-0.4, 0.1))],
                         k.tube([(0, 1.35, -0.05), (0, 1.95, -0.05)], stufen(0.17, 0.15), 7), k.ellipsoid((0, 2.15, -0.02), (0.11, 0.14, 0.12), 7, 5), k.tube([(0, 2.25, -0.03), (0, 2.5, -0.05)], 0.11, seg=7)), M)
    for i in range(22):
        a = i / 22 * TAU
        on((0x35502b, 0x43602f, 0x2c4526)[i % 3]).ellipsoid(P(0.27 * math.cos(a), 0.62 + 0.27 * math.sin(a), -0.5), (0.075, 0.065, 0.06), 5, 3)
    # Gebälk: Architrav, Fries mit Aufschrift, ausladendes Gesims; tief in die geböschte Mauer gebaut
    for v0, v1, o, br, mat in ((h, h + 0.2, 0.1, 1.85, T), (h + 0.2, h + 0.62, 0.02, 1.78, S), (h + 0.62, h + 0.74, 0.16, 1.92, T), (h + 0.74, h + 0.86, 0.34, 2.1, T), (h + 0.86, h + 1.0, 0.46, 2.22, T)):
        b.quader(mat, x - br, x + br, y0 + v0, y0 + v1, z - 2.4, z + o, True)
    schrift(on, 0x5d5545, 'ALTER ZOLL 1644', lambda u, v: P(u, h + 0.3 + v, 0.03), (0, 0, 1), 0.2)


SUED, OST, NORD, KNICK = (-9541.8, -323.0), (-9499.6, -322.2), (-9505.4, -354.2), (-9518.5, -350.2)
RUND = [(-9525.8 + 7.35 * math.cos(a), -351.5 - 7.35 * math.sin(a)) for a in (lerp(0.0, math.pi, k / 18) for k in range(19))]


def zoll():
    b = Bau()
    on = b.on
    # Bastion: geböschte Mauer aus Feldstein und Ziegel, Kordongesims, Brustwehr
    haupt = m(SUED, OST, NORD, KNICK)
    tief = -14.6
    baender(on, MAUER, haupt, [(BOESCHUNG * (CORDON - tief), tief), (0, CORDON)])
    kordon = [(0.0, CORDON - 0.24), (0.1, CORDON - 0.19), (0.17, CORDON - 0.08), (0.17, CORDON + 0.03), (0.09, CORDON + 0.12), (0.0, CORDON + 0.16)]
    baender(on, KORDON, haupt, kordon)
    sockel = -12.75  # heller Sockel über dem Gehweg am Brassertufer
    o = lambda y, d: (BOESCHUNG * (CORDON - y) + d, y)
    baender(on, QUADER, haupt, [o(tief, 0.2), o(sockel, 0.2), o(sockel + 0.14, 0.02)])
    for i, k in ((1, 1), (2, 2)):
        ecke(on, haupt, i, sockel, k)
    brustwehr(on, haupt)
    ende(on, haupt, 0, -1.7, KRONE)
    # Rundturm der Stadtmauer: dunkles, unregelmäßiges Mauerwerk
    turm = m(KNICK, *RUND)
    baender(on, TURM, turm, [(2.0, -9.4), (0, CORDON)])
    baender(on, KORDON, turm, kordon)
    brustwehr(on, turm, mat=TURM)
    ende(on, turm, -1, -1.0, KRONE)
    # Niedrige Brüstung zum Hang mit Treppe
    west = m((-9533.2, -347.1), (-9541.75, -346.45), (-9541.75, -332.45), (-9539.45, -332.4))
    west2 = m((-9539.45, -328.35), (-9541.75, -328.3), (-9541.75, -323.0))
    for p in (west, west2):
        brustwehr(on, p, 0, 0.5, 0.5, -1.6, HANG)
        ende(on, p, 0, -1.6, 0.5, 0.5, HANG)
        ende(on, p, -1, -1.6, 0.5, 0.5, HANG)
    a, c = m((-9542.25, -332.2))[0], m((-9539.6, -328.5))[0]
    for i in range(6):
        x = lerp(a[0], c[0], i / 6)
        b.quader(lit('fels', 0xaaa497), x, c[0] + 0.05, -1.05 + 0.15 * i, -0.9 + 0.15 * (i + 1), a[1], c[1])
    for z in (a[1] + 0.12, c[1] - 0.12):
        g = on(0x3a3d3f)
        g.tube([(a[0] - 0.35, 0.02, z), (a[0], 0.05, z), (c[0], 0.95, z), (c[0] + 0.3, 0.95, z)], 0.024, seg=6)
        for x, y in ((a[0], -0.9), (c[0], 0.0)):
            g.tube([(x, y - 0.1, z), (x, y + 0.95, z)], 0.02, seg=6)
    # Stützmauern des Hangs: Süden zur Rampe, Norden zur Konviktstraße
    sued = [((-9573.2, -321.6), 13.85), ((-9567.8, -322.7), 14.15), ((-9561.8, -323.0), 14.55), ((-9552.0, -323.0), 15.05), ((-9541.8, -323.0), 16.05)]
    nord = [((-9533.2, -358.4), 13.6), ((-9533.4, -364.7), 13.45), ((-9545.0, -364.4), 13.45), ((-9557.0, -364.0), 13.3), ((-9565.4, -362.4), 13.2)]
    for zug, unten in ((sued, 9.2), (nord, 9.4)):
        p = m(*(q[0] for q in zug))
        f = versatz(p)
        for i in range(len(p) - 1):
            y = [zug[k][1] - 17.5 for k in (i, i + 1)]
            g = lambda k, d, v: (f(i + k, d)[0], v, f(i + k, d)[1])
            n = f.n[i]
            on(HANG).face([g(0, 0.35, unten - 17.5), g(1, 0.35, unten - 17.5), g(1, 0, y[1]), g(0, 0, y[0])], (n[0], 0, n[1]))
            on(HANG).face([g(0, -0.45, y[0] - 1.2), g(1, -0.45, y[1] - 1.2), g(1, -0.45, y[1]), g(0, -0.45, y[0])], (-n[0], 0, -n[1]))
            for d0, d1, v0, v1, r in ((0.06, 0.06, -0.02, 0.12, (n[0], 0, n[1])), (0.06, -0.5, 0.12, 0.12, (0, 1, 0)), (-0.5, -0.5, 0.12, -0.02, (-n[0], 0, -n[1]))):
                on(KAPPE).face([g(0, d0, y[0] + v0), g(1, d0, y[1] + v0), g(1, d1, y[1] + v1), g(0, d1, y[0] + v1)], r)
    tor(b, *m((-9514.6, -319.05))[0], -12.35)
    (x1, z1), (x2, z2) = m((-9510.3, -347.7), (-9506.9, -329.7))
    kanone(on, x1, z1, math.atan2(0.72, -0.69))
    kanone(on, x2, z2, math.atan2(0.96, 0.28))
    for x, z, d in ((-9535.1, -326.2, 0.0), (-9523.1, -325.9, 0.0), (-9511.2, -325.7, 0.0), (-9504.9, -332.4, 1.6), (-9507.4, -344.1, 1.6), (-9516.4, -347.6, 3.1), (-9527.3, -346.1, 3.1), (-9538.6, -345.0, 3.1)):
        leuchte(b, x - X0, z - Z0, d + math.pi)
    return b.t.skins


def arndt():
    """Ernst Moritz Arndt (Bernhard Afinger, 1865): Bronze auf Sandsteinsockel, die Rechte zum Rhein gestreckt, die Linke auf einem Eichenstumpf."""
    b = Bau()
    on, S, H = b.on, lit('stein', 0xb7ab93), lit('fels', 0xb2a78f)
    y = 0
    for br, h in ((2.7, 0.22), (2.25, 0.2)):
        y = block(b, H, br, h, br, y, unten=0.3 if not y else 0)
    r = 0.86
    k = eck(r)
    W.gesims(on, H, k, [(0.0, y + 0.72), (0.07, y + 0.62), (0.1, y + 0.55), (0.1, y)])
    y += 0.7
    r2 = 0.74
    q = eck(r2)
    W.gesims(on, H, q, [(0.0, y + 0.2), (0.12, y + 0.02), (0.12, y)])
    for i in range(4):
        w = Wand(on, q[i], q[(i + 1) % 4])
        w.q(S, 0, 2 * r2, y + 0.18, y + 1.45, 0)
        # Inschriften: Name nach Osten (Schauseite), an den Seiten zwei seiner Sätze, hinten die Stifter
        text = ('ERNST', 'MORITZ', 'ARNDT') if w.n[0] > 0.5 else ('DER RHEIN', 'DEUTSCHLANDS STROM', 'NICHT', 'DEUTSCHLANDS GRENZE') if w.n[2] > 0.5 else ('DER GOTT', 'DER EISEN', 'WACHSEN LIESS') if w.n[2] < -0.5 else ('ERRICHTET VOM', 'DEUTSCHEN VOLKE', '1865')
        gr = 0.15 if w.n[0] > 0.5 else 0.075
        for j, t in enumerate(text):
            schrift(on, 0x6f6756, t, lambda u, v, w=w, j=j: w.P(r2 + u, y + 1.12 - j * gr * 1.75 + v, 0.006), w.n, gr)
    y += 1.45
    W.gesims(on, H, q, [(0.16, y + 0.2), (0.16, y + 0.1), (0.05, y + 0.04), (0.0, y - 0.02)])
    e = r2 + 0.16
    on(H).face([(-e, y + 0.2, e), (e, y + 0.2, e), (e, y + 0.2, -e), (-e, y + 0.2, -e)], (0, 1, 0))
    y = block(b, 0x4f7d6d, 1.25, 0.1, 1.1, y + 0.2)
    BR, HE, h, d = 0x4f7d6d, 0x6c9a88, 2.5, math.pi / 2
    herr(on, BR, HE, 0, y, 0, h, d, False, arme=(((-0.4, 1.2, 0.14), (-0.58, 1.12, 0.46)), ((0.36, 1.12, -0.02), (0.42, 0.98, 0.14))))
    P = steller(0, y, 0, d, h / 1.8)
    s = on(BR)
    s.moved(lambda: (s.tube([(0.43, 0.0, 0.02), (0.41, 0.4, 0.03), (0.44, 0.92, 0.05)], stufen(0.17, 0.12, 0.13), 9), [s.tube([(0.43 + 0.1 * math.cos(a), 0.1, 0.02 + 0.1 * math.sin(a)), (0.43 + 0.24 * math.cos(a), 0.01, 0.02 + 0.24 * math.sin(a))], stufen(0.06, 0.025), 5) for a in (0.4, 1.7, 2.9, 4.3)],
                     s.tube([(0.43, 0.62, 0.05), (0.55, 0.75, 0.12)], stufen(0.05, 0.03), 5), [s.ellipsoid((0.5 + 0.09 * math.cos(i * 2.4), 0.72 + 0.07 * math.sin(i * 1.7), 0.12 + 0.07 * math.sin(i * 2.4)), (0.05, 0.035, 0.05), 5, 3) for i in range(7)]), P)
    return b.t.skins


MODELS = {'Alter-Zoll': zoll, 'Arndt-Denkmal': arndt}

if __name__ == '__main__':
    W.schreibe(MODELS, 'zoll.bin')
