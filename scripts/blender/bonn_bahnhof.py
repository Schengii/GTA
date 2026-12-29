"""Bonner Hauptbahnhof (1883/84): Empfangsgebäude aus gelbem Klinker und rotem Sandstein. Grundriss aus den amtlichen Daten, Höhen aus
Fotos zurückgerechnet. Schauseite zur Stadt (+z), x von Südost nach Nordwest, y = 0 auf dem Gehweg, Hallenboden 0,9 m darüber."""
import math

from autos import TAU, lerp
from bauwerk import G, HALLE, L, ZINC, Bau, Loch, Wand, lit, schrift
import bonn_werk as W
from bonn_werk import EISEN, GOLDEN

KLINKER, SAND, SAND2, FUGE, HELL = lit('klinker', 0xc6a06c), 0x8d7067, 0x9d7f75, 0x66504a, 0xa98d83
STEIN, SCHIEFER, RAHMEN, SOCKEL = lit('stein', 0x8d7067), lit('schiefer', 0x4b4c4e), 0x2b2523, 0x3d3b3a


def rundfenster(u, y, br, h, **k):
    return Loch(u, y, br, h, cols=2, rows=(0.62,), bogen=True, rahmen=RAHMEN, b=0.07, **k)


def bogenreihe(b, w, us, y0=1.85, spring=4.35, br=1.42, mat=KLINKER, breit=0.3, bis=6.25):
    """Klinkerwand mit Rundbogenfenstern, Kämpferband, Archivolten und Sohlbänken aus Sandstein."""
    loch = [rundfenster(u, y0, br, spring - y0 + br / 2) for u in us]
    w.flaeche(mat, 1.7, bis, loch, t=0.3, laibung=SAND)
    r = br / 2
    for u in us:
        W.bogenband(w, SAND, u, spring, r, r + breit, 0.13, n=12)
        W.bogenband(w, HELL, u, spring, r + breit, r + breit + 0.07, 0.17, n=12)
        w.prof(SAND2, [(0, y0), (0.2, y0 - 0.03), (0.2, y0 - 0.16), (0.08, y0 - 0.24), (0, y0 - 0.24)], u - r - 0.22, u + r + 0.22)
        on = w.on(SAND2)
        on.face([w.P(u - 0.13, spring + r - 0.04, 0.2), w.P(u + 0.13, spring + r - 0.04, 0.2), w.P(u + 0.18, spring + r + 0.42, 0.24), w.P(u - 0.18, spring + r + 0.42, 0.24)], w.V(0, 0, 1))
        for s in (-1, 1):
            on.face([w.P(u + s * 0.13, spring + r - 0.04, 0.2), w.P(u + s * 0.18, spring + r + 0.42, 0.24), w.P(u + s * 0.18, spring + r + 0.42, 0), w.P(u + s * 0.13, spring + r - 0.04, 0)], w.V(s, 0, 0))
    kanten = [0.0] + [q for u in us for q in (u - r - breit, u + r + breit)] + [w.L]
    for a, e in zip(kanten[::2], kanten[1::2]):  # Kämpferband auf den Pfeilern
        if e - a > 0.1:
            w.prof(SAND, [(0, spring + 0.1), (0.14, spring + 0.07), (0.14, spring - 0.05), (0.06, spring - 0.14), (0, spring - 0.16)], a, e)
            w.bar(SAND, a, e, y0 - 0.02, y0 + 0.16, 0, 0.06, ends=True)


def unterbau(w, sockel=True):
    if sockel:
        w.bar(SOCKEL, 0, w.L, -0.6, 0.9, 0, 0.35, bottom=False)
    w.bar(SAND, 0, w.L, 0.9, 1.7, 0, 0.14, bottom=False)
    w.prof(SAND2, [(0, 1.8), (0.16, 1.74), (0.16, 1.62), (0.1, 1.56)], 0, w.L)


def gurt(w, y=6.65):
    """Sandsteingurt zwischen Erd- und Obergeschoss."""
    w.flaeche(KLINKER, y - 0.4, y - 0.05, [], t=0.1)
    w.prof(FUGE, [(0, y - 0.28), (0.05, y - 0.3), (0.05, y - 0.38), (0, y - 0.4)], 0, w.L)
    w.prof(SAND2, [(0, y + 0.42), (0.34, y + 0.34), (0.34, y + 0.2), (0.22, y + 0.08), (0.1, y - 0.02), (0.1, y - 0.12), (0, y - 0.14)], 0, w.L)


def gebaelk(w, y0, y1, a=0.55, konsolen=0.0):
    h = y1 - y0
    w.prof(SAND2, [(a, y1), (a, y1 - h * 0.16), (a * 0.8, y1 - h * 0.3), (a * 0.45, y1 - h * 0.42), (0.12, y1 - h * 0.5), (0.12, y0 + h * 0.16), (0.05, y0 + h * 0.1), (0.05, y0), (0, y0)], 0, w.L)
    if konsolen:
        n = max(2, round(w.L / konsolen))
        for k in range(n):
            u = w.L * (k + 0.5) / n
            w.bar(HELL, u - 0.11, u + 0.11, y1 - h * 0.5, y1 - h * 0.31, 0.1, a * 0.72)


def drillinge(b, w, us, y0=7.1, y1=8.7, feld=2.9):
    """Obergeschoss der Flügel: je Achse drei Fenster zwischen Sandsteinpfeilern."""
    loch = [Loch(u + q * 0.72, y0 + 0.12, 0.54, y1 - y0 - 0.24, cols=1, rows=(0.6,), rahmen=RAHMEN, b=0.045) for u in us for q in (-1, 0, 1)]
    w.flaeche(STEIN, y0 - 0.1, y1, loch, t=0.24, laibung=SAND)
    for u in us:
        for q in (-0.36, 0.36):
            w.bar(HELL, u + q - 0.09, u + q + 0.09, y0 + 0.02, y1 - 0.02, 0, 0.07)
        for q in (-1.18, 1.18):
            w.bar(SAND2, u + q - 0.17, u + q + 0.17, y0, y1, 0, 0.13, top=False)
            w.bar(HELL, u + q - 0.2, u + q + 0.2, y1 - 0.16, y1, 0, 0.17)


def fluegel(b, x0, x1, z, dir_=1):
    w = Wand(b.on, (x0, z), (x1, z)) if dir_ > 0 else Wand(b.on, (x1, z), (x0, z))
    n = round(w.L / 2.975)
    us = [w.L * (k + 0.5) / n for k in range(n)]
    unterbau(w)
    bogenreihe(b, w, us)
    gurt(w)
    drillinge(b, w, us)
    gebaelk(w, 8.7, 9.6, 0.5)
    b.on(ZINC).tube([w.P(0, 9.62, 0.52), w.P(w.L, 9.62, 0.52)], 0.09, seg=6)
    return w


def quaderung(w, u0, u1, y0, y1, frei=None, reihe=0.55, o=0.0, d=0.1, mat=SAND):
    """Bossenquader in Lagen mit tiefen Fugen, ausgespart um ein Rundbogenfenster `frei` = (Mitte, Halbmesser, Sohle, Kämpfer)."""
    n = round((y1 - y0) / reihe)
    h = (y1 - y0) / n
    for k in range(n):
        a, e = y0 + k * h + 0.035, y0 + (k + 1) * h - 0.035
        teile = [(u0, u1)]
        if frei:
            m, r, s, t = frei
            c = (a + e) / 2
            if e > s and a < t + r:
                q = r if a < t else math.sqrt(max(0.0, r * r - (a - t) ** 2))
                teile = [(u0, m - q), (m + q, u1)]
        for p, q in teile:
            if q - p > 0.05:
                w.bar(mat if k % 3 else SAND2, p, q, a, e, o, o + d)


def halbfenster(b, w, u, y, r, speichen=6):
    """Großes Halbrundfenster der Halle: Speichen, Ringe, blaue Glasmalerei, Uhr."""
    on = b.on
    n = 24
    bogen = [(u + r * math.cos(math.pi * k / n), y + r * math.sin(math.pi * k / n)) for k in range(n + 1)]
    w.poly(HALLE, bogen, -0.75)
    for p, q in zip(bogen, bogen[1:]):
        on(SAND).face([w.P(*p, 0.0), w.P(*q, 0.0), w.P(*q, -0.75), w.P(*p, -0.75)], w.V(u - p[0], y - p[1] - 0.01, 0))
    for k in range(1, speichen):
        g = math.pi * k / speichen
        on(RAHMEN).tube([w.P(u + 1.3 * math.cos(g), y + 1.3 * math.sin(g), -0.68), w.P(u + r * math.cos(g), y + r * math.sin(g), -0.68)], 0.045, seg=4, caps=False)
    for q in (1.3, 2.75):
        on(RAHMEN).tube([w.P(u + q * math.cos(math.pi * k / n), y + q * math.sin(math.pi * k / n), -0.68) for k in range(n + 1)], 0.04, seg=4, caps=False)
    w.bar(RAHMEN, u - r, u + r, y, y + 0.12, -0.75, -0.6)
    # Glasbild: blauer Bogen mit weißen Bändern, grüner Kreis in der Mitte
    blau = (0x1f5fa8, 0x2f86c4, 0x174a86, 0x58a9d6)
    for i in range(3):
        for k in range(16):
            g0, g1 = math.pi * k / 16, math.pi * (k + 1) / 16
            f = lambda g, t: (u + (0.9 + (3.05 - 0.9) * t) * math.cos(g), y + 0.12 + (0.55 + (2.0 - 0.55) * t) * math.sin(g))
            w.poly(blau[(k * 3 + i * 5) % 4], [f(g0, i / 3), f(g0, (i + 1) / 3), f(g1, (i + 1) / 3), f(g1, i / 3)][::-1], -0.715)
    for s in (-1, 1):
        for y0, d in ((0.35, 0.5), (0.8, 0.75), (0.2, 0.95)):
            on(0xdfe9ee).tube([w.P(u + s * (1.0 + t * 1.75), y + y0 + d * math.sin(t * 2.4) * 0.6, -0.705) for t in (k / 7 for k in range(8))], lambda t: 0.035 + 0.05 * math.sin(math.pi * t), seg=4, squash=(1.0, 0.25))
    w.poly(0x2f6b45, [(u + 0.95 * math.cos(k / 16 * TAU), y + 0.8 + 0.62 * math.sin(k / 16 * TAU)) for k in range(16)], -0.705)
    for k in range(14):
        g = k * 2.399
        q = 0.25 + 0.6 * (k * 0.618 % 1)
        w.poly((0x4f9a5e, 0x8fbf8a, 0x1f4a34)[k % 3], [(u + q * math.cos(g) + 0.13 * math.cos(j / 5 * TAU), y + 0.8 + 0.62 * q * math.sin(g) + 0.1 * math.sin(j / 5 * TAU)) for j in range(5)], -0.698)
    on(0x3a3a3a).ellipsoid(w.P(u, y + 1.95, -0.62), (0.6, 0.6, 0.14), 18, 6)
    W.uhr(w, u, y + 1.95, 0.52, -0.47, 0xf4efdc, 0x1a1a1a, GOLDEN, (10, 9))


def aufsatz(b, x, z, y):
    """Kugel mit Krone zwischen zwei sitzenden Knaben auf dem Segmentgiebel."""
    on = b.on
    b.quader(SAND, x - 0.5, x + 0.5, y, y + 0.35, z - 0.4, z + 0.4)
    b.dreh(SAND2, x, z, [(0.36, y + 0.35), (0.2, y + 0.55), (0.24, y + 0.7), (0.46, y + 0.95), (0.55, y + 1.3), (0.46, y + 1.65), (0.2, y + 1.9), (0.28, y + 2.0), (0.34, y + 2.2), (0.12, y + 2.4), (0.1, y + 2.6), (0.02, y + 2.75)], 12, False)
    for k in range(3):
        on(HELL).tube([(x + 0.56 * math.cos(g), y + 1.3 + 0.18 * (k - 1), z + 0.56 * math.sin(g)) for g in (i / 12 * TAU for i in range(13))], 0.025, seg=4, caps=False)
    for s in (-1, 1):
        e = lambda dx, dy, dz, r: on(SAND2).ellipsoid((x + s * dx, y + dy, z + dz), r, 8, 6)
        e(0.95, 0.62, 0.05, (0.2, 0.33, 0.2))
        e(0.93, 1.1, 0.05, (0.15, 0.17, 0.15))
        on(SAND2).tube([(x + s * 0.98, y + 0.42, z + 0.12), (x + s * 1.3, y + 0.5, z + 0.2), (x + s * 1.36, y + 0.08, z + 0.22)], 0.09, seg=6)
        on(SAND2).tube([(x + s * 0.92, y + 0.85, z + 0.1), (x + s * 0.72, y + 0.75, z + 0.25), (x + s * 0.55, y + 0.95, z + 0.2)], 0.06, seg=5)
        on(SAND2).tube([(x + s * 1.02, y + 0.85, z + 0.05), (x + s * 1.22, y + 0.65, z + 0.05)], 0.06, seg=5)


def portalbau(b):
    on = b.on
    w = Wand(on, (-9.16, 0.0), (9.16, 0.0))
    m, T = w.L / 2, 4.38  # Breite der Ecktürme
    R, Y = 4.15, 7.0
    # Türme: unten gequadert mit Rundbogenfenster, oben Pilaster und Muschelnische
    for s in (-1, 1):
        a, e = (0.0, T) if s < 0 else (w.L - T, w.L)
        c = (a + e) / 2
        f = rundfenster(c, 1.95, 1.5, 3.25)
        w.flaeche(FUGE, 0.9, 6.35, [f], t=0.35, laibung=SAND, u0=a, u1=e)
        w.bar(SOCKEL, a, e, -0.6, 0.9, 0, 0.3, bottom=False)
        quaderung(w, a, e, 0.95, 6.3, (c, 0.97, 1.95, 4.45))
        W.bogenband(w, SAND2, c, 4.45, 0.75, 1.05, 0.16, n=12)
        w.prof(SAND2, [(0, 1.95), (0.2, 1.92), (0.2, 1.78), (0, 1.7)], c - 0.95, c + 0.95)
        w.prof(SAND2, [(0, 6.98), (0.3, 6.92), (0.3, 6.78), (0.18, 6.6), (0.12, 6.42), (0, 6.36)], a, e)
        w.flaeche(STEIN, 6.35, 13.2, [], u0=a, u1=e)
        for q in (a + 0.42, e - 0.42):
            W.pilaster(w, q, 7.0, 12.1, 0.7, SAND, d=0.16, sockel=0.4, kapitell=0.7, gold=HELL)
        for q in (c - 0.72, c + 0.72):
            W.pilaster(w, q, 7.0, 10.0, 0.3, SAND2, d=0.13, sockel=0.3, kapitell=0.0)
            w.prof(HELL, [(0, 10.1), (0.2, 10.06), (0.2, 9.96), (0, 9.88)], q - 0.24, q + 0.24)
        w.bar(HELL, c - 0.46, c + 0.46, 7.5, 9.5, 0, 0.05)
        w.bar(SAND, c - 0.36, c + 0.36, 7.6, 9.4, 0, 0.09)
        w.prof(HELL, [(0, 10.02), (0.15, 9.98), (0.15, 9.9), (0, 9.84)], c - 0.6, c + 0.6)
        W.bogenband(w, SAND2, c, 10.1, 0.58, 0.92, 0.18, n=12)
        W.muschel(w, c, 10.1, 0.55, HELL, 0.02, n=7, tief=0.1)
        w.bar(SAND2, c - 0.1, c + 0.1, 10.95, 11.25, 0, 0.24)
        w.bar(HELL, a + 0.9, e - 0.9, 11.42, 12.08, 0, 0.04)
        W.ranke(w, SAND2, c, 11.5, 2.2, 0.5, 0.05, 0.035)
    # Mittelfeld mit dem großen Bogen
    n = 24
    for q in range(n):  # Zwickel um das Halbrund
        g0, g1 = math.pi * q / n, math.pi * (q + 1) / n
        p0, p1 = (m + R * math.cos(g0), Y + R * math.sin(g0)), (m + R * math.cos(g1), Y + R * math.sin(g1))
        w.poly(STEIN, [p0, p1, (p1[0], 13.2), (p0[0], 13.2)][::-1], 0)
    for s in (-1, 1):
        a, e = sorted((m + s * R, m + s * (m - T)))
        w.q(STEIN, a, e, 6.0, 13.2, 0)
    for r0, r1, d in ((R, R + 0.18, 0.1), (R + 0.18, R + 0.52, 0.17), (R + 0.52, R + 0.62, 0.24)):
        W.bogenband(w, SAND if d == 0.17 else SAND2, m, Y, r0, r1, d, n=n)
    w.bar(HELL, m - 0.24, m + 0.24, Y + R - 0.1, Y + R + 0.75, 0, 0.34)
    on(HELL).ellipsoid(w.P(m, Y + R + 0.35, 0.36), (0.2, 0.26, 0.16), 8, 6)
    for s in (-1, 1):  # Rundschilde in den Zwickeln
        c = (m + s * 4.0, 11.75)
        ring = [w.P(c[0] + 0.52 * math.cos(k / 14 * TAU), c[1] + 0.52 * math.sin(k / 14 * TAU), 0.05) for k in range(15)]
        on(HELL).tube(ring, 0.07, seg=5, caps=False)
        on(SAND2).ellipsoid(w.P(*c, 0.03), (0.36, 0.36, 0.12), 10, 6)
        for g in (0.5, 2.0, 3.6, 5.2):
            W.blatt(w, HELL, c[0] + 0.55 * math.cos(g), c[1] + 0.55 * math.sin(g), 0.4, g, 0.05)
    halbfenster(b, w, m, Y, R)
    # Gebälk mit Konsolen, darüber die Segmentgiebel der Türme
    w.prof(SAND2, [(0, 12.55), (0.16, 12.5), (0.16, 12.38), (0.06, 12.28), (0, 12.2)], 0, w.L)
    for a, e, o in ((0, T, 0.28), (T, w.L - T, 0.0), (w.L - T, w.L, 0.28)):
        w.flaeche(STEIN, 12.5, 13.1, [], u0=a, u1=e, o=o * 0.4)
        w.prof(SAND2, [(0.72 + o, 13.55), (0.72 + o, 13.4), (0.6 + o, 13.25), (0.34 + o, 13.15), (0.3, 13.02), (0, 12.98)], a - (0.25 if a == 0 else 0), e + (0.25 if e == w.L else 0))
        k = max(4, round((e - a) / 0.52))
        for i in range(k):
            u = lerp(a, e, (i + 0.5) / k)
            w.bar(HELL, u - 0.1, u + 0.1, 12.72, 13.08, 0, 0.3 + o)
    for s in (-1, 1):
        c = T / 2 if s < 0 else w.L - T / 2
        r, hh = 2.75, 1.15
        bo = [(c - r + 2 * r * k / 14, 13.55 + hh * math.sin(math.pi * k / 14) ** 0.8) for k in range(15)]
        w.poly(STEIN, [(c - r, 13.55)] + bo[1:-1] + [(c + r, 13.55)], 0.55)
        for p, q in zip(bo, bo[1:]):
            for d0, o0, d1, o1 in ((0.0, 1.05, 0.2, 1.05), (0.2, 1.05, 0.34, 0.75), (0.34, 0.75, 0.42, 0.56)):
                on(SAND2).face([w.P(p[0], p[1] + 0.22 - d0, o0), w.P(q[0], q[1] + 0.22 - d0, o0), w.P(q[0], q[1] + 0.22 - d1, o1), w.P(p[0], p[1] + 0.22 - d1, o1)], w.V(0, o1 - o0 - 0.01, 1))
            on(SCHIEFER).face([w.P(p[0], p[1] + 0.22, 1.05), w.P(q[0], q[1] + 0.22, 1.05), w.P(q[0], q[1] + 0.22, -1.6), w.P(p[0], p[1] + 0.22, -1.6)], w.V((p[0] + q[0]) / 2 - c, 2, 0))
        aufsatz(b, w.P(c, 0)[0], -0.1, 13.55 + hh + 0.2)
        W.fahne(b, w.P(c, 0)[0] - s * 0.2, -1.9, 5.6, [0xb3202a, 0xd8d6cf, 0xb3202a, 0xd8d6cf, 0xb3202a], y=13.6, br=1.1, lang=2.7)
    # Eingang: Balken, vier Säulen, drei Doppeltüren in der Vorhalle
    a, e = T, w.L - T
    w.prof(SAND2, [(0.42, 7.0), (0.42, 6.86), (0.3, 6.74), (0.16, 6.62), (0.16, 6.3), (0.08, 6.22), (0.08, 5.95), (-1.6, 5.95)], a, e, ends=False)
    on(SAND).face([w.P(a, 7.0, 0.42), w.P(e, 7.0, 0.42), w.P(e, 7.0, -0.75), w.P(a, 7.0, -0.75)], (0, 1, 0))
    for u in (a + 0.4, m - 1.45, m + 1.45, e - 0.4):
        x, _, z = w.P(u, 0, -0.3)
        b.quader(SAND, x - 0.42, x + 0.42, 0.9, 1.25, z - 0.42, z + 0.42)
        b.dreh(SAND2, x, z, [(0.4, 1.25), (0.4, 1.35), (0.33, 1.45), (0.33, 3.0), (0.28, 5.45), (0.33, 5.5), (0.3, 5.56), (0.4, 5.72)], 16, False)
        b.quader(SAND, x - 0.42, x + 0.42, 5.72, 5.96, z - 0.42, z + 0.42)
    hinten = -1.6
    w.q(SAND, a, e, 5.4, 5.96, hinten + 0.02)
    for s, u in ((1, a), (-1, e)):
        on(SAND).face([w.P(u, 0.9, 0), w.P(u, 5.96, 0), w.P(u, 5.96, hinten), w.P(u, 0.9, hinten)], w.V(s, 0, 0))
    w.q(HALLE, a, e, 0.9, 5.4, hinten)
    for k in range(3):
        c = lerp(a, e, (k + 0.5) / 3)
        h = (e - a) / 6 - 0.35
        for u in (c - h, c - h / 3, c, c + h / 3, c + h):
            gr = u in (c - h, c, c + h)
            w.bar(RAHMEN, u - (0.07 if gr else 0.03), u + (0.07 if gr else 0.03), 0.9, 5.4, hinten, hinten + 0.12, top=False, bottom=False)
        for y in (1.0, 3.35, 3.7):
            w.bar(RAHMEN, c - h, c + h, y - 0.08, y + 0.08, hinten, hinten + 0.14)
        for s in (-1, 1):  # Bogengriffe, Anzeigetafel
            on(0xc9cdd0).tube([w.P(c + s * 0.12, 1.65, hinten + 0.16), w.P(c + s * 0.3, 1.8, hinten + 0.2), w.P(c + s * 0.3, 2.1, hinten + 0.2), w.P(c + s * 0.12, 2.25, hinten + 0.16)], 0.025, seg=5)
        w.q(L, c + 0.1, c + h - 0.15, 4.2, 4.95, hinten + 0.05)
        w.q(0x1d49a8, c + 0.12, c + h - 0.17, 4.22, 4.93, hinten + 0.06)
        for j in range(5):
            w.q(0xe6ecf2, c + 0.17, c + h - 0.35 - 0.1 * (j % 2), 4.3 + j * 0.12, 4.35 + j * 0.12, hinten + 0.07)
        w.bar(SAND, c + h + 0.07, c + h + 0.63, 0.9, 5.4, hinten, hinten + 0.1) if k < 2 else None
    # Freitreppe mit Wangen und Handläufen
    b.quader(0x6f6c68, -(e - a) / 2 - 0.05, (e - a) / 2 + 0.05, -0.6, 0.9, -1.7, 0.3)
    for k in range(6):
        b.quader(0x6f6c68 if k % 2 else 0x77746f, -(e - a) / 2 - 0.9, (e - a) / 2 + 0.9, -0.6, 0.9 - 0.15 * k, 0.3 + 0.36 * k, 0.3 + 0.36 * (k + 1))
    for x in (-(e - a) / 2 + 0.25, -1.45, 1.45, (e - a) / 2 - 0.25):
        on(0xb9bec2).tube([(x, 0.95, 0.35), (x, 1.85, 0.35), (x, 1.05, 2.3), (x, 0.1, 2.3)], 0.03, seg=6)
    schrift(on, 0xd9c9b4, 'HAUPTBAHNHOF BONN', lambda u, v: w.P(m + u, 6.36 + v, 0.175), w.V(0, 0, 1), 0.2, dick=0.15, eng=1.2)
    b.quader(0xe9e9e6, -1.15, 1.15, 13.75, 15.1, -0.25, 0.05)
    b.quader(0xc0242c, -1.05, 1.05, 13.85, 15.0, 0.05, 0.08)
    b.quader(0xf2f2ef, -0.95, 0.95, 13.95, 14.9, 0.08, 0.1)
    schrift(on, 0xc0242c, 'HBF', lambda u, v: (u, 14.1 + v, 0.115), (0, 0, 1), 0.62, dick=0.24)
    for x in (-0.8, 0.8):
        b.quader(EISEN, x - 0.05, x + 0.05, 13.4, 13.8, -0.15, -0.05)
    # Seiten des Portalbaus und Hallenkörper aus Klinker mit Walmdach
    for x, d in ((-9.16, -1), (9.16, 1)):
        v = Wand(on, (x, -1.8), (x, 0.0)) if d < 0 else Wand(on, (x, 0.0), (x, -1.8))
        v.flaeche(FUGE, 0.9, 6.35, [])
        v.bar(SOCKEL, 0, v.L, -0.6, 0.9, 0, 0.3, bottom=False)
        quaderung(v, 0, v.L, 0.95, 6.3)
        v.flaeche(STEIN, 6.35, 13.2, [])
        v.prof(SAND2, [(0, 6.98), (0.3, 6.92), (0.3, 6.78), (0.18, 6.6), (0.12, 6.42), (0, 6.36)], 0, v.L)
        W.pilaster(v, 0.9, 7.0, 12.1, 0.7, SAND, d=0.16, sockel=0.4, kapitell=0.7, gold=HELL)
        v.prof(SAND2, [(0.95, 13.55), (0.95, 13.4), (0.8, 13.25), (0.5, 13.15), (0.3, 13.02), (0, 12.98)], 0, v.L)
        k = Wand(on, (x * 0.93, -18.6), (x * 0.93, -1.6)) if d < 0 else Wand(on, (x * 0.93, -1.6), (x * 0.93, -18.6))
        k.flaeche(KLINKER, 9.0, 12.4, [])
        k.prof(SAND2, [(0.5, 13.0), (0.5, 12.86), (0.36, 12.72), (0.16, 12.6), (0.1, 12.36), (0, 12.3)], 0, k.L)
    on(0x5b5d60).face([(-9.2, 13.5, 0.1), (9.2, 13.5, 0.1), (9.2, 13.5, -1.9), (-9.2, 13.5, -1.9)], (0, 1, 0))
    r = Wand(on, (8.52, -18.6), (-8.52, -18.6))
    hoch = [Loch(r.L * q, 8.2, 2.2, 3.4, cols=3, rows=(0.33, 0.66), bogen=True, rahmen=RAHMEN, fasche=(SAND, 0.25, 0.08)) for q in (0.2, 0.5, 0.8)]
    r.flaeche(KLINKER, 0.0, 12.4, hoch + [Loch(r.L * q, 1.86, 2.0, 2.48, 'tuer', rahmen=RAHMEN, fasche=(SAND, 0.2, 0.08)) for q in (0.2, 0.5, 0.8)], t=0.3, laibung=SAND)
    r.prof(SAND2, [(0.5, 13.0), (0.5, 12.86), (0.36, 12.72), (0.16, 12.6), (0.1, 12.36), (0, 12.3)], 0, r.L)
    b.walmdach(17.04, 17.0, 13.0, 3.1, SCHIEFER, 0.5, 0.0, -10.1, SAND2)
    return w


def eckbau(b, x0, x1, z0, z1, nur_oben=()):
    """Zweigeschossiger Eckbau: unten Bogenfenster, oben Klinker mit Rechteckfenstern, gequaderte Ecken, Walmdach."""
    on = b.on
    ring = W.links([(x0, z0), (x1, z0), (x1, z1), (x0, z1)])
    for i in range(4):
        w = Wand(on, ring[i], ring[(i + 1) % 4])
        n = 3 if w.L < 13 else 5
        us = [1.6 + (w.L - 3.2) * k / (n - 1) for k in range(n)] if n == 3 else [1.8 + (w.L - 3.6) * k / (n - 1) for k in range(n)]
        if i not in nur_oben:
            unterbau(w)
            bogenreihe(b, w, us)
            for a, e in ((0, 0.75), (w.L - 0.75, w.L)):
                quaderung(w, a, e, 1.75, 6.25, d=0.16)
        gurt(w)
        w.flaeche(KLINKER, 6.6, 10.2, [Loch(u, 7.45, 1.05, 2.0, cols=2, rows=(0.65,), rahmen=RAHMEN, fasche=(SAND, 0.2, 0.09), b=0.06) for u in us], t=0.25, laibung=SAND)
        for u in us:
            w.prof(SAND2, [(0, 9.95), (0.24, 9.9), (0.24, 9.8), (0.1, 9.7), (0, 9.62)], u - 0.85, u + 0.85)
            w.poly(SAND, [(u - 0.62, 9.95)] + [(u - 0.62 + 1.24 * k / 6, 9.95 + 0.26 * math.sin(math.pi * k / 6)) for k in range(7)] + [(u + 0.62, 9.95)], 0.08)
            w.prof(SAND2, [(0, 7.45), (0.18, 7.42), (0.18, 7.28), (0, 7.2)], u - 0.75, u + 0.75)
        for a, e in ((0, 0.6), (w.L - 0.6, w.L)):
            w.bar(SAND, a, e, 7.05, 10.2, 0, 0.1, top=False)
        gebaelk(w, 10.15, 11.3, 0.7, 0.75)
        on(ZINC).tube([w.P(-0.6, 11.32, 0.72), w.P(w.L + 0.6, 11.32, 0.72)], 0.09, seg=6)
    b.walmdach(x1 - x0, abs(z1 - z0), 11.3, 3.0, SCHIEFER, 0.7, (x0 + x1) / 2, (z0 + z1) / 2, SAND2)
    b.quader(KLINKER, (x0 + x1) / 2 - 0.5, (x0 + x1) / 2 + 0.5, 12.5, 15.2, (z0 + z1) / 2 - 3.4, (z0 + z1) / 2 - 2.8)


def kopfbau(b):
    """Sandsteinfront am Südostende: Mittelfeld mit Halbrundfenster und Wappen, an beiden Ecken offene Bogenlauben."""
    on = b.on
    x0, x1, z0, z1 = -48.1, -44.0, -1.6, -18.75
    w = Wand(on, (x0, z1), (x0, z0))
    c, H = w.L / 2, 3.75
    a, e = c - H, c + H
    # Lauben: Eckpfeiler und Bögen auf Säulen
    def laube(v, u0, u1):
        m, r = (u0 + u1) / 2, (u1 - u0) / 2 - 0.55
        bo = [(m + r * math.cos(math.pi * k / 12), 4.1 + r * math.sin(math.pi * k / 12)) for k in range(13)]
        for s in (-1, 1):
            q = u1 if s > 0 else u0
            half = bo[:7] if s > 0 else bo[6:][::-1]
            for p, t in zip([(m + s * r, 0.9)] + half, half):
                v.poly(STEIN, [(q, p[1]), p, t, (q, t[1])], 0)
            v.poly(STEIN, [(q, half[-1][1]), half[-1], (m, 6.35), (q, 6.35)], 0)
        for p, t in zip(bo, bo[1:]):
            on(SAND).face([v.P(*p, 0), v.P(*t, 0), v.P(*t, -0.55), v.P(*p, -0.55)], v.V(m - p[0], 4.0 - p[1], 0))
        W.bogenband(v, SAND2, m, 4.1, r, r + 0.3, 0.12, n=12)
        for s in (-1, 1):
            on(SAND).face([v.P(m + s * r, 0.9, 0), v.P(m + s * r, 4.1, 0), v.P(m + s * r, 4.1, -0.55), v.P(m + s * r, 0.9, -0.55)], v.V(-s, 0, 0))
            p = v.P(m + s * (r - 0.12), 0, 0.02)
            b.dreh(HELL, p[0], p[2], [(0.22, 0.9), (0.2, 1.1), (0.14, 1.2), (0.13, 3.7), (0.22, 3.95), (0.22, 4.1)], 10, False)
        v.bar(SOCKEL, u0, u1, -0.6, 0.0, 0, 0.3, bottom=False)
        for k in range(6):  # Stufen in die Laube
            v.bar(0x6f6c68, m - r, m + r, -0.6, 0.9 - 0.15 * k, -0.1 + 0.3 * k, -0.1 + 0.3 * (k + 1), bottom=False)
        v.prof(SAND2, [(0, 6.98), (0.34, 6.92), (0.34, 6.78), (0.18, 6.6), (0.12, 6.42), (0, 6.36)], u0, u1)
    laube(w, 0.0, a)
    laube(w, e, w.L)
    for z, d in ((z0, 1), (z1, -1)):  # Stirnseiten der Lauben
        v = Wand(on, (x0, z), (x1, z)) if d > 0 else Wand(on, (x1, z), (x0, z))
        laube(v, 0.0, v.L)
        on(SAND).face([(x0, 6.35, z), (x1, 6.35, z), (x1, 6.35, z - d * 4.7), (x0, 6.35, z - d * 4.7)], (0, -1, 0))
        on(0x77736b).face([(x0, 0.9, z), (x1, 0.9, z), (x1, 0.9, z - d * 4.7), (x0, 0.9, z - d * 4.7)], (0, 1, 0))
        on(STEIN).face([(x0, 0.9, z - d * 4.8), (x1, 0.9, z - d * 4.8), (x1, 6.35, z - d * 4.8), (x0, 6.35, z - d * 4.8)], (0, 0, d))
        on(KLINKER).face([(x1 - 0.02, 0.9, z), (x1 - 0.02, 0.9, z - d * 4.8), (x1 - 0.02, 6.35, z - d * 4.8), (x1 - 0.02, 6.35, z)], (-1, 0, 0))
        on(0x2a2320).face([(x1 - 0.05, 0.9, z - d * 1.4), (x1 - 0.05, 0.9, z - d * 3.2), (x1 - 0.05, 3.6, z - d * 3.2), (x1 - 0.05, 3.6, z - d * 1.4)], (-1, 0, 0))
        on(SCHIEFER).face([(x0 - 0.3, 6.98, z + d * 0.3), (x1, 6.98, z + d * 0.3), (x1, 7.6, z - d * 4.8), (x0 - 0.3, 7.6, z - d * 4.8)], (0, 1, 0.1 * d))
    # Mittelfeld, 0,35 m vorgezogen
    v = Wand(on, (x0 - 0.35, z1 + a), (x0 - 0.35, z1 + e))
    g = v.L / 2
    v.bar(SOCKEL, 0, v.L, -0.6, 0.9, 0, 0.4, bottom=False)
    fenster = [Loch(g, 1.95, 2.65, 3.0, cols=3, rows=(0.6,), rahmen=RAHMEN, b=0.08)] + [Loch(g + s * 2.6, 1.95, 1.2, 1.95, cols=2, rahmen=RAHMEN, b=0.07) for s in (-1, 1)]
    v.flaeche(STEIN, 0.9, 5.85, fenster, t=0.35, laibung=SAND)
    v.flaeche(STEIN, 5.85, 9.45, [Loch(g, 6.2, 2.5, 1.27, 'leer')], t=0.3)
    n = 14
    for s in range(1):
        bo = [(g + 1.25 * math.cos(math.pi * k / n), 6.2 + 1.25 * math.sin(math.pi * k / n)) for k in range(n + 1)]
        v.poly(G, bo, -0.25)
        for p, q in zip(bo, bo[1:]):
            v.poly(STEIN, [p, q, (q[0], 7.47), (p[0], 7.47)][::-1], 0)
            on(SAND).face([v.P(*p, 0), v.P(*q, 0), v.P(*q, -0.25), v.P(*p, -0.25)], v.V(g - p[0], 6.0 - p[1], 0))
        W.bogenband(v, SAND2, g, 6.2, 1.25, 1.6, 0.14, n=n)
        W.bogenband(v, HELL, g, 6.2, 1.6, 1.7, 0.2, n=n)
        for q in (-0.42, 0.42):
            v.bar(RAHMEN, g + q - 0.04, g + q + 0.04, 6.2, 7.35, -0.25, -0.17, top=False)
    v.bar(HELL, g - 0.2, g + 0.2, 7.35, 8.1, 0, 0.32)
    for u in (0.35, g - 1.72, g + 1.72, v.L - 0.35):
        W.pilaster(v, u, 1.2, 5.3, 0.55, SAND2, d=0.14, sockel=0.5, kapitell=0.0)
        v.prof(HELL, [(0, 5.4), (0.24, 5.36), (0.24, 5.24), (0.16, 5.16), (0, 5.12)], u - 0.34, u + 0.34)
        v.bar(HELL, u - 0.3, u + 0.3, 8.1, 8.75, 0, 0.12)
        on(SAND2).ellipsoid(v.P(u, 8.45, 0.14), (0.2, 0.24, 0.14), 8, 6)  # Löwenköpfe
        on(HELL).ellipsoid(v.P(u, 8.4, 0.24), (0.1, 0.1, 0.1), 7, 5)
        v.bar(SAND2, u - 0.28, u + 0.28, 6.1, 8.0, 0, 0.1)
    v.prof(SAND2, [(0, 5.98), (0.4, 5.92), (0.4, 5.8), (0.24, 5.68), (0.14, 5.56), (0.14, 5.44), (0, 5.4)], 0, v.L)
    v.prof(SAND2, [(0, 8.12), (0.26, 8.08), (0.26, 7.98), (0, 7.88)], 0, v.L)
    for s in (-1, 1):
        u = g + s * 2.6
        W.bogenband(v, SAND2, u, 4.15, 0.62, 0.86, 0.14, n=10)
        W.muschel(v, u, 4.15, 0.58, HELL, 0.0, n=7, tief=0.09)
        on(HELL).ellipsoid(v.P(u, 4.32, 0.12), (0.12, 0.17, 0.1), 7, 5)
        c_ = (u, 7.05)  # Wappen zwischen Putten
        on(SAND2).ellipsoid(v.P(*c_, 0.02), (0.52, 0.62, 0.14), 12, 8)
        on(HELL).ellipsoid(v.P(c_[0], c_[1], 0.1), (0.24, 0.34, 0.1), 9, 6)
        W.krone(on, v.P(u, 7.62, 0.14), 0.16, 0.2, HELL, SAND2)
        for q in (-1, 1):
            on(HELL).ellipsoid(v.P(u + q * 0.58, 7.15, 0.06), (0.12, 0.28, 0.1), 7, 5)
            on(HELL).ellipsoid(v.P(u + q * 0.55, 7.52, 0.08), (0.09, 0.1, 0.09), 6, 5)
            W.schnecke(v, HELL, u + q * 0.45, 6.5, 0.22, q, 0.08, 0.04)
    v.bar(HELL, g - 1.25, g + 1.25, 8.24, 8.68, 0, 0.05)
    schrift(on, FUGE, 'ERBAUT 1883-1884', lambda p, q: v.P(g + p, 8.35 + q, 0.056), v.V(0, 0, 1), 0.22, dick=0.17)
    v.prof(SAND2, [(0.85, 9.55), (0.85, 9.42), (0.68, 9.28), (0.36, 9.14), (0.22, 8.95), (0.12, 8.8), (0, 8.76)], -0.2, v.L + 0.2)
    for s, u in ((-1, 0), (1, v.L)):
        on(STEIN).face([v.P(u, -0.5, 0), v.P(u, 9.5, 0), v.P(u, 9.5, -4.4), v.P(u, -0.5, -4.4)], v.V(s, 0, 0))
    on(SCHIEFER).face([v.P(-0.2, 9.55, 0.85), v.P(v.L + 0.2, 9.55, 0.85), v.P(v.L + 0.2, 10.4, -4.5), v.P(-0.2, 10.4, -4.5)], (-0.2, 1, 0))


def begehbar(t):
    """Schneidet Halle, Eingangsflügel und Türen zum Bahnsteig frei (Maße: src/bonn/hallenplan.ts); die Schiebeflügel stellt das Spiel."""
    kasten = lambda x0, x1, z0, z1, y0, y1: ([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], y0, y1)
    raeume = [kasten(-8.25, 8.25, -18.38, -1.88, 0.91, 12.05)]
    raeume += [kasten(x - 0.6, x + 0.6, -1.8, -1.3, 0.92, 3.3) for x in (-3.187, 0.0, 3.187)]
    raeume += [kasten(x - 0.95, x + 0.95, -19.2, -18.2, 1.84, 4.3) for x in (-5.112, 0.0, 5.112)]
    t.skins = W.aushoehlen(t.skins, raeume)
    return t


def hauptbahnhof():
    b = Bau()
    on = b.on
    portalbau(b)
    b.t = begehbar(b.t)
    on = b.on
    for x0, x1 in ((-33.0, -9.16), (9.16, 33.0)):
        fluegel(b, x0, x1, -1.8)
        fluegel(b, x0, x1, -18.6, -1)
        on(SCHIEFER).face([(x0, 9.65, -1.3), (x1, 9.65, -1.3), (x1, 11.2, -10.2), (x0, 11.2, -10.2)], (0, 1, 0.2))
        on(SCHIEFER).face([(x0, 9.65, -19.1), (x1, 9.65, -19.1), (x1, 11.2, -10.2), (x0, 11.2, -10.2)], (0, 1, -0.2))
        for x in (x0 + 5, x1 - 6):
            b.quader(KLINKER, x - 0.45, x + 0.45, 10.4, 12.4, -9.6, -9.0)
    eckbau(b, 33.0, 44.0, -1.2, -18.9)
    eckbau(b, -44.0, -33.0, -1.3, -18.9)
    kopfbau(b)
    return b.t.skins
