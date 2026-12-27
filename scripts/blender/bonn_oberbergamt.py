"""Oberbergamt an der Konviktstraße mit Eckpavillon, dazu die Ziegelmauer der Straßenrampe mit dem alten Festungstor und der Rest der Stadtmauer am
Brassertufer (nach Fotos vom März 2018 und September 2026, Maße aus den amtlichen Daten). `bonn_altstadt.py` schreibt die Modelle in `innenstadt.bin`."""
import math
import random

import bonn_werk as W
from bauwerk import G, WHITE, Bau, Wand
from bonn_amt import SCHIEFER, Amt, umriss
from bonn_godesburg import basalt

SAND, KANTE, SOCKEL = 'stein#b5a585', 'stein#9c8a68', 'stein#a08d69'
EISEN = 0x24272a
BASALT = ('stein#4c4a4b', 'stein#5a5450', 'stein#6d5140', 'stein#7b5a3f', 'stein#454548', 'stein#66605a', 'stein#8b8374')
FENSTER = dict(gewaende=(KANTE, 0.24, 0.05), bank=KANTE, cols=2, rows=(0.25, 0.5, 0.75), t=0.24)


def stabgitter(w, u0, u1, y0, h, o, schritt=0.13, schwung=False):
    """Schmiedeeisernes Geländer: Stäbe zwischen zwei Holmen, wahlweise mit Ringen in der Mitte"""
    for y in (y0 + 0.06, y0 + h):
        w.bar(EISEN, u0, u1, y - 0.02, y + 0.02, o - 0.02, o + 0.02, back=True)
    n = max(2, round((u1 - u0) / schritt))
    for i in range(n + 1):
        u = u0 + (u1 - u0) * i / n
        w.bar(EISEN, u - 0.009, u + 0.009, y0, y0 + h, o - 0.009, o + 0.009, back=True, top=False, bottom=False)
    if schwung:
        for i in range(n // 2):
            u, r = u0 + (u1 - u0) * (2 * i + 1) / n, schritt * 0.8
            for m, e in ((0.3, 1), (0.68, -1)):
                w.on(EISEN).tube([w.P(u + e * r * math.cos(g * 0.7), y0 + h * m + r * math.sin(g * 0.7), o) for g in range(9)], 0.013, seg=4)


def balkon(b, w, u, y, br, h=0.95):
    """Steinerne Balustrade auf Konsolen vor einem Fenster"""
    w.bar(KANTE, u - br / 2 - 0.12, u + br / 2 + 0.12, y - 0.22, y, 0, 0.72)
    for s in (-1, 1):
        w.bar(KANTE, u + s * br * 0.36 - 0.14, u + s * br * 0.36 + 0.14, y - 0.72, y - 0.22, 0, 0.5)
        w.bar(KANTE, *sorted((u + s * br / 2, u + s * (br / 2 - 0.22))), y, y + h, 0.44, 0.68)
        for k in range(2):
            x, _, z = w.P(u + s * (br / 2 - 0.1), 0, 0.14 + 0.2 * k)
            b.dreh(KANTE, x, z, [(0.05, y), (0.08, y + 0.3), (0.05, y + 0.6), (0.06, y + h - 0.1)], 6, False)
    W.baluster(b, w, u - br / 2 + 0.2, u + br / 2 - 0.2, y, h, KANTE, 0.56, r=0.085)
    w.bar(KANTE, u - br / 2 - 0.05, u + br / 2 + 0.05, y + h - 0.1, y + h + 0.03, 0, 0.72)


def oberbergamt():
    """Zweiflügelbau von 1903: Sandstein mit Eckquadern, Sprossenfenster, Schieferwalm mit Gauben; Portal zum Hof, Mittelrisalit zum Rhein"""
    a = Amt('Oberbergamt')
    b = a.b
    # Die Vorderwand hinter dem Portal ersetzen (die amtliche springt dort als Kasten vor)
    a.felder = [f for f in a.felder if not (f.m[0] < 12.2 and f.m[1] > -0.1 and f.m[1] < 1.2)]
    a.ring([(-12.08, 0.03), (12.16, 0.03)], -3.5, 13.12, 'hof', 1, (1,))
    for d in a.dach:
        if any(p[2] > 0.2 for p in d.ring) and max(p[0] for p in d.ring) < 12.3:
            r = [p for p in d.ring if not (p[2] > 0.2 or (abs(p[2] - 0.03) < 0.2 and -8.6 < p[0] < -4.5))]
            d.ring, d.plan = r, [(p[0], p[2]) for p in r]
    UNTEN, OBEN, KELLER = (1.75, 3.4, 1.45), (7.25, 3.5, 1.45), (-2.35, 1.65, 1.25)

    def regel(f):
        f.mat = SAND
        if f.L < 0.2:
            return
        ganz, hof, fluss = f.y0 < 0, f.marke == 'hof', f.richtung(1, 0, 20) and f.m[0] > 20
        if ganz:
            f.w.bar(SOCKEL, -0.12, f.L + 0.12, f.y0, 0.55, 0, 0.12, bottom=False) if not hof else f.w.bar(SOCKEL, 0, f.L, f.y0, 0.55, 0, 0.12, bottom=False)
            f.profil(KANTE, 0.82, 0.3, 0.26)
        if f.side == 0 and not hof:
            return
        if ganz and f.L > 1:
            f.profil(KANTE, f.eck - 0.62, 0.6, 0.3)
        if ganz and f.L > 2.6:
            f.fugen('stein#a5946f', 1.4, f.eck - 1.0, 0.62, dick=0.02, stoss=1.5)
        us = []
        if hof:
            us = [-10.4, -6.5, -3.0, 0.3, 3.6, 6.9, 10.2]
            us = [u + 12.08 for u in us]
            f.offen('b', us[1], 0.62, 1.75, 4.3, art='tuer', gewaende=(KANTE, 0.3, 0.12), t=0.35, tuer=0x5a3420)
        elif fluss and abs(f.L - 11.38) < 0.3:  # Mittelrisalit
            us = [f.L / 2 + e * 3.1 for e in (-1, 0, 1)]
        elif fluss:
            us = f.achsen(3.4, 1 if f.L < 5 else 2, 0.5)
        elif f.m[1] > 8 or f.m[1] < -23.5:  # Stirnseiten des Rheinflügels
            us = [f.L / 2] if f.m[1] > 8 else f.achsen(n=2, rand=0.8)
        elif f.richtung(-1, 0, 20) and f.m[0] < -11:
            us = [f.L / 2] if f.L > 5 else []
        elif f.L > 2:
            us = f.achsen(3.3, rand=0.5)
        risalit = fluss and abs(f.L - 11.38) < 0.3
        for i, u in enumerate(us):
            if not (hof and i == 1) and not (f.m[1] > 8):
                f.offen('r', u, *UNTEN[:1], UNTEN[2], UNTEN[1], **FENSTER)
            f.offen('b' if risalit else 'r', u, OBEN[0], OBEN[2], OBEN[1] + (0.45 if risalit else 0), **FENSTER)
            if ganz and (hof and i > 2 or not hof and f.m[0] > 0):
                f.w.q(G, u - 0.6, u + 0.6, KELLER[0], KELLER[0] + KELLER[1], 0.13)
                for x0, x1, y0, y1 in ((-0.66, 0.66, -0.08, 0), (-0.66, 0.66, 1.65, 1.73), (-0.66, -0.58, 0, 1.65), (0.58, 0.66, 0, 1.65), (-0.035, 0.035, 0, 1.65), (-0.6, 0.6, 0.8, 0.85)):
                    f.w.bar(WHITE, u + x0, u + x1, KELLER[0] + y0, KELLER[0] + y1, 0.12, 0.16)
        if risalit:
            for k in range(4):  # Pilaster mit Kapitell über beide Geschosse
                W.pilaster(f.w, f.L / 2 + (k - 1.5) * 3.1, 0.82, f.eck - 1.2, 0.62, KANTE, 0.2, gold=KANTE)
            for u in us:
                f.danach.append(lambda u=u: balkon(b, f.w, u, 6.25, 1.7, 0.85))
        elif ganz and f.L > 4.5 or hof:
            f.quader(KANTE, 0.9, f.eck - 1.2, 0.62, (0.95, 0.95), 0.09)
        if f.m[1] > 8:
            f.danach.append(lambda: balkon(b, f.w, f.L / 2, 6.45, 2.5))
    a.waende(regel)
    a.daecher(lambda d: SCHIEFER if d.steil > 0.14 else 0x6d7074, 0.5, 0.2, trauf=0x5b564d, dick=0.12, attika=None)
    GA = dict(dachmat=SCHIEFER, rahmen=WHITE, bogen=0.24, spalten=2, sprossen=(0.33, 0.66), seite=SCHIEFER)
    for d in a.dach:
        n, (mx, _, mz) = d.n, d.m
        if d.flaeche < 14 or d.steil < 0.3:
            continue
        l = max(math.dist(p, q) for p, q in zip(d.ring, d.ring[1:] + d.ring[:1]))
        if mx < 12 and n.z > 0.2:
            a.gauben(d, [0.17, 0.31, 0.45, 0.59, 0.73, 0.87], 1.25, 1.55, **GA)
        elif mx < 12 and n.z < -0.2:
            w = Wand(b.on, (12.0, -14.93), (-3.5, -14.93), 13.12)
            for u in (2.4, 5.7, 9.0, 12.3):
                W.gaube(b, w, u, 0.6 * d.steil, 1.25, 1.55, 2.4, SCHIEFER, SCHIEFER, WHITE, 0.24, -0.6, (0.33, 0.66), 2)
    for za, zb, us in ((9.2, 2.9, (0.5,)), (1.6, -16.5, (0.12, 0.31, 0.5, 0.69, 0.88)), (-17.9, -24.1, (0.5,))):  # Rheinseite
        w = Wand(b.on, (23.3, za), (23.3, zb), 14.3)
        for u in us:
            if len(us) > 1 or za > 0:
                W.gaube(b, w, w.L * u, 0.5, 1.15, 1.45, 2.3, SCHIEFER, SCHIEFER, WHITE, 0.24, -0.65, (0.33, 0.66), 2)
    w = Wand(b.on, (15.04, 9.2), (23.27, 9.2), 14.26)
    W.gaube(b, w, w.L / 2, 0.6, 1.4, 1.7, 2.4, SCHIEFER, SCHIEFER, WHITE, 0.26, -0.6, (0.33, 0.66), 2)
    # Portal: zwei Säulen, geschwungenes Gebälk, Vasen, Freitreppe, geschweifte Verdachung über dem Fenster
    w, m = Wand(b.on, (-12.08, 0.03), (12.16, 0.03)), 12.08 - 6.5
    for s in (-1, 1):
        u = m + s * 1.75
        w.bar(SOCKEL, u - 0.48, u + 0.48, -0.5, 1.25, 0, 1.35, bottom=False)
        x, _, z = w.P(u, 0, 0.8)
        b.dreh(SAND, x, z, [(0.42, 1.25), (0.42, 1.4), (0.35, 1.48), (0.35, 3.2), (0.3, 5.0), (0.42, 5.3), (0.46, 5.5)], 16, False)
        w.bar(KANTE, u - 0.5, u + 0.5, 5.4, 6.05, 0, 1.35)
        b.dreh(KANTE, x, z, [(0.32, 6.3), (0.14, 6.5), (0.36, 6.95), (0.4, 7.3), (0.2, 7.5), (0.26, 7.62), (0.1, 7.85), (0.14, 8.0), (0.02, 8.2)], 10, False)
        for k in range(6):  # Schnecken und Laub neben der Tür
            g = k * 1.05
            b.on(KANTE).ellipsoid(w.P(m + s * (1.02 + 0.16 * math.cos(g)), 4.5 + 0.32 * math.sin(g), 0.14), (0.13, 0.13, 0.08), 6, 4)
    n = 10
    for k in range(n):  # Gebälk schwingt zwischen den Säulen zurück
        u0, u1 = m - 2.25 + 4.5 * k / n, m - 2.25 + 4.5 * (k + 1) / n
        tief = 1.4 - 0.45 * math.sin(math.pi * (k + 0.5) / n)
        w.bar(KANTE, u0, u1, 5.5, 5.95, 0, tief - 0.1)
        w.bar(0x4d5052, u0, u1, 5.95, 6.3, 0, tief + 0.12)
    b.on(KANTE).ellipsoid(w.P(m, 5.15, 0.2), (0.3, 0.34, 0.16), 10, 6)
    W.bogenband(w, KANTE, m, 10.2, 1.25, 1.55, 0.35, 10, a0=0.5, a1=math.pi - 0.5)
    for s in (-1, 1):
        w.bar(KANTE, *sorted((m + s * 0.98, m + s * 1.4)), 10.75, 11.0, 0, 0.35)
        w.bar(KANTE, *sorted((m + s * 0.95, m + s * 1.2)), 6.9, 10.75, 0, 0.12)
    b.on(KANTE).ellipsoid(w.P(m, 11.2, 0.12), (0.55, 0.32, 0.14), 10, 6)
    for i in range(4):
        W.deckel(b.on, 'stein#77726a', [(m - 12.08 + (1.35 + 0.34 * (3 - i)) * 1.25 * math.cos(math.pi * k / 10), 0.03 + (1.1 + 0.34 * (3 - i)) * math.sin(math.pi * k / 10)) for k in range(11)][::-1], 0.155 * (i + 1))
        r = [(m - 12.08 + (1.35 + 0.34 * (3 - i)) * 1.25 * math.cos(math.pi * k / 10), 0.03 + (1.1 + 0.34 * (3 - i)) * math.sin(math.pi * k / 10)) for k in range(11)]
        for p, q in zip(r, r[1:]):
            b.on('stein#6d6861').face([(p[0], 0.155 * i - (0.4 if not i else 0), p[1]), (q[0], 0.155 * i - (0.4 if not i else 0), q[1]), (q[0], 0.155 * (i + 1), q[1]), (p[0], 0.155 * (i + 1), p[1])], (p[0] + q[0] - 2 * (m - 12.08), 0, p[1] + q[1]))
    return a.fertig()


def pavillon():
    """Eckpavillon auf der Gartenmauer: Basaltbruchstein, Quadergeschoss mit Rundbogenfenstern, darüber die verglaste Loggia"""
    a = Amt('Oberbergamt-Pavillon')
    b, TUFF, DUNKEL = a.b, 'stein#a2947a', 'stein#5f584e'
    FUSS, GURT = 3.0, 6.55

    def regel(f):
        f.mat = TUFF
        w, strasse = f.w, f.richtung(0, 1, 20)
        w.bar('stein#8b867d', -0.12, f.L + 0.12, f.y0, FUSS - 0.12, 0, 0.12, bottom=False)
        basalt(w, -0.1, f.L + 0.1, 0.0, FUSS - 0.15, o=0.12, keim=3 + int(f.m[0] * 7) % 11, dichte=0.97, farben=BASALT)
        w.bar(DUNKEL, -0.24, f.L + 0.24, FUSS - 0.14, FUSS + 0.1, 0, 0.24)
        w.bar(DUNKEL, -0.05, f.L + 0.05, FUSS + 0.1, FUSS + 0.45, 0, 0.05)
        us = [f.L * 0.62] if strasse else [f.L * 0.27, f.L * 0.7]
        for u in us:
            f.offen('b', u, FUSS + (0.25 if strasse else 0.75), 1.05, 2.75 if strasse else 2.2, gewaende=(KANTE, 0.12, 0.03), cols=2, rows=(0.72,), t=0.2)
        if strasse:
            f.danach.append(lambda: stabgitter(w, us[0] - 0.62, us[0] + 0.62, FUSS + 0.2, 0.85, 0.12, 0.12, True))
        f.quader(DUNKEL, FUSS + 0.45, GURT - 0.15, 0.4, (0.62, 0.62), 0.06)
        f.fugen('stein#8f8269', FUSS + 0.45, GURT - 0.2, 0.4, dick=0.02, stoss=0.95)
        w.bar(DUNKEL, -0.2, f.L + 0.2, GURT - 0.1, GURT + 0.1, 0, 0.2)
        # Loggia: Eck- und Mittelpfeiler, dazwischen je drei Flügel hinter dem Gitter
        k = [(0.0, 0.62), (f.L / 2 - 0.28, f.L / 2 + 0.28), (f.L - 0.62, f.L)]
        for u0, u1 in k:
            for i in range(5):
                w.bar(DUNKEL, u0, u1, GURT + 0.1 + 0.56 * i, GURT + 0.1 + 0.56 * i + 0.53, 0, 0.09)
        for (_, u0), (u1, _) in zip(k, k[1:]):
            f.offen('r', (u0 + u1) / 2, GURT + 0.12, u1 - u0, 2.55, luft=0.02, art='offen', t=0.3)
            i = -0.3
            w.q(0xe3e4e0, u0, u1, GURT + 0.12, GURT + 0.92, i + 0.02)
            w.q(G, u0, u1, GURT + 0.92, GURT + 2.67, i)
            for n in range(4):
                x = u0 + (u1 - u0) * n / 3
                w.bar(WHITE, max(u0, x - 0.06), min(u1, x + 0.06), GURT + 0.12, GURT + 2.67, i, i + 0.08)
            for y in (GURT + 0.92, GURT + 2.6):
                w.bar(WHITE, u0, u1, y - 0.05, y + 0.05, i, i + 0.07)
            f.danach.append(lambda u0=u0, u1=u1: stabgitter(w, u0, u1, GURT + 0.12, 0.9, 0.02, 0.15, True))
            for x, s in ((u0, 1), (u1, -1)):
                w.bar(DUNKEL, *sorted((x, x + s * 0.2)), GURT + 2.3, GURT + 2.67, -0.1, 0.12)
        w.bar(0x3b3833, -0.1, f.L + 0.1, GURT + 2.75, f.eck, 0, 0.1)
    a.waende(regel)
    a.daecher(SCHIEFER, 0.75, 0.3, trauf=0x35332f)
    return a.fertig()


# ---------------------------------------------------------------- Rampe der Konviktstraße

A, B = (-9513.7, -370.6), (-9517.5, -386.9)  # wie in `bauten.ts`
LAUF = [(-9503.5, -358.4), (-9511.4, -367.8), (-9513.7, -370.6), (-9517.5, -386.9), (-9526.4, -415.9)]
KRONE = [9.6, 9.45, 9.4, 9.0, 5.7]
Y0 = 4.0


def lokal(x, z):
    l = math.dist(A, B)
    dx, dz = (B[0] - A[0]) / l, (B[1] - A[1]) / l
    x, z = x - (A[0] + B[0]) / 2, z - (A[1] + B[1]) / 2
    return x * dx + z * dz, -x * dz + z * dx


def konviktmauer():
    """Ziegelmauer mit Rundstab und Zahnfries, Bögen und dem zugesetzten Festungstor aus der Zeit um 1650 (Foto vom März 2018), oben das Geländer"""
    b, ZIEGEL, ROT, STEIN, KAPPE = Bau(), 'klinker#6d645b', 'klinker#85604f', 'stein#8b8370', 'stein#5c5a4c'
    p = [lokal(x, z) for x, z in LAUF]
    V = 0.35  # vor der Kante des Geländes
    bogen = {1: [], 2: [(5.2, 5.6, 4.1, 'tor'), (11.2, 2.7, 3.7, 'blind'), (14.5, 0.8, 1.9, 'tuer')],
             3: [(3.0, 1.6, 2.6, 'gitter'), (7.6, 1.6, 2.5, 'gitter'), (11.8, 1.35, 2.2, 'tuer')]}
    for i, (q, r) in enumerate(zip(p, p[1:])):
        w = Wand(b.on, q, r)
        h = lambda u: KRONE[i] - Y0 + (KRONE[i + 1] - KRONE[i]) * u / w.L
        loch = [(u, br, hh, art, umriss('g', u, -0.1, br, hh + 0.1)) for u, br, hh, art in bogen.get(i, ())]
        us = sorted({0.0, w.L, *(x for *_, ring in loch for x, _ in ring), *(w.L * k / 8 for k in range(9))})
        for u0, u1 in zip(us, us[1:]):  # Fläche in Streifen, über den Bögen erst ab der Leibung
            if u1 - u0 < 1e-4:
                continue
            c = next((l for l in loch if abs((u0 + u1) / 2 - l[0]) < l[1] / 2), None)
            y = lambda x: -1.2
            if c:
                kr = sorted(set(c[4][2:]))
                def y(x, kr=kr):
                    for (xa, ya), (xb, yb) in zip(kr, kr[1:]):
                        if xa - 1e-6 <= x <= xb + 1e-6:
                            return ya + (yb - ya) * (x - xa) / max(1e-9, xb - xa)
                    return kr[0][1] if x < kr[0][0] else kr[-1][1]
            w.poly(ZIEGEL, [(u0, y(u0)), (u1, y(u1)), (u1, h(u1)), (u0, h(u0))], V)
        w.on(ZIEGEL).face([w.P(0, h(0), V), w.P(w.L, h(w.L), V), w.P(w.L, h(w.L), -0.8), w.P(0, h(0), -0.8)], (0, 1, 0))
        # Fries aus versetzten Köpfen, Rundstab, Geländer
        n = int(w.L / 0.5)
        for k in range(n):
            u = (k + 0.5) * w.L / n
            for e, (du, dy) in enumerate(((0, -0.62), (0.12, -0.44))):
                w.bar(ZIEGEL, u + du - 0.12, u + du + 0.12, h(u) + dy, h(u) + dy + 0.2, V, V + 0.08 + 0.06 * e)
        b.on(KAPPE).tube([w.P(-0.02, h(0) - 0.05, V + 0.12), w.P(w.L + 0.02, h(w.L) - 0.05, V + 0.12)], 0.2, seg=8)
        n = max(1, round(w.L / 2.0))
        for k in range(n + 1):
            u = w.L * k / n
            w.bar(EISEN, u - 0.03, u + 0.03, h(u), h(u) + 1.05, 0.0, 0.06, back=True)
        for y in (0.16, 1.02):
            b.on(EISEN).tube([w.P(0, h(0) + y, 0.03), w.P(w.L, h(w.L) + y, 0.03)], 0.024, seg=4)
        n = round(w.L / 0.16)
        for k in range(n):
            u = (k + 0.5) * w.L / n
            for s in (1, -1):
                w.on(EISEN).face([w.P(u - 0.012, h(u) + 0.16, 0.03), w.P(u + 0.012, h(u) + 0.16, 0.03), w.P(u + 0.012, h(u) + 1.02, 0.03), w.P(u - 0.012, h(u) + 1.02, 0.03)], w.V(0, 0, s))
        for u, br, hh, art, ring in loch:
            t = -0.35 if art == 'tor' else V - 0.32 if art != 'blind' else V - 0.12
            for x, y in zip(ring[1:], ring[2:] + ring[:1]):
                b.on(ZIEGEL).face([w.P(*x, V), w.P(*y, V), w.P(*y, t), w.P(*x, t)], w.V(x[1] - y[1], y[0] - x[0], 0))
            aussen = umriss('g', u, -0.1, br, hh + 0.1, 0.36)
            for (x, y), (x2, y2) in zip(zip(ring[2:], ring[3:]), zip(aussen[2:], aussen[3:])):  # Rollschicht
                w.poly('klinker#776a5e', [x, y, y2, x2], V + 0.03)
            if art == 'tor':
                w.poly('klinker#5f5850', ring, t)
                z = random.Random(4)
                for s in (-1, 1):  # Werksteinbogen des alten Tors
                    for k in range(5):
                        w.bar(STEIN, *sorted((u + s * 1.1, u + s * (1.55 + 0.18 * (k % 2)))), 0.42 * k - 0.1, 0.42 * k + 0.3, t, t + 0.12 + 0.05 * z.random())
                for k in range(9):
                    g0, g1 = math.pi * k / 9 + 0.03, math.pi * (k + 1) / 9 - 0.03
                    w.poly((STEIN, 'stein#7d7665')[k % 2], [(u + r0 * math.cos(g), 2.0 + r0 * math.sin(g)) for r0, g in ((1.1, g0), (1.62, g0), (1.62, g1), (1.1, g1))], t + 0.13)
                w.poly('klinker#6f655a', [(u - 1.1, -0.1), (u + 1.1, -0.1), (u + 1.1, 2.0)] + [(u + 1.1 * math.cos(math.pi * k / 8), 2.0 + 1.1 * math.sin(math.pi * k / 8)) for k in range(1, 8)] + [(u - 1.1, 2.0)], t + 0.04)
                for k in range(14):  # Moos und Bewuchs
                    b.on((0x4c5a33, 0x3f4a2e)[k % 2]).ellipsoid(w.P(u + z.uniform(-2.5, 2.5), z.uniform(0.2, 3.2), t + 0.04), (0.22, 0.28, 0.05), 6, 4)
            elif art == 'blind':
                w.poly(ROT, ring, t)
            elif art == 'gitter':
                w.poly(0x1d1f21, ring, t)
                w.bar(ROT, u - br / 2, u + br / 2, -0.1, hh * 0.62, t, t + 0.12)
                for k in range(8):
                    x = u - br / 2 + br * (k + 0.5) / 8
                    w.bar(EISEN, x - 0.015, x + 0.015, hh * 0.62, hh * 0.86, t + 0.08, t + 0.11, top=False)
                w.bar(EISEN, u - br / 2, u + br / 2, hh * 0.74, hh * 0.74 + 0.03, t + 0.08, t + 0.12)
            else:
                w.poly(0x5b646c, ring, t)
                w.bar(0x474f56, u - 0.012, u + 0.012, 0, hh * 0.95, t, t + 0.02)
        if i == 3:  # Mauerpfeiler zwischen Tür und Bögen
            w.bar(ZIEGEL, 0.1, 1.0, -1.2, h(0.5) - 0.62, V, V + 0.22, bottom=False)
    return b.t.skins


def stadtmauerrest():
    """Rest der mittelalterlichen Stadtmauer im Beet am Brassertufer: Im Oberflächenmodell liegt er fast bodengleich, sichtbar sind nur die Steine (Luftbild 2025)"""
    b, z = Bau(), random.Random(9)
    mat = ('stein#a39a86', 'stein#8d8574', 'stein#b0a793', 'stein#7a7468', 'stein#97816b')
    for j in range(8):
        for i in range(3):
            x, y = -2.3 + 0.6 * j + z.uniform(-0.05, 0.05), -0.55 + 0.5 * i + z.uniform(-0.05, 0.05)
            a, c, h = z.uniform(0.24, 0.29), z.uniform(0.2, 0.25), z.uniform(0.14, 0.32)
            b.quader(mat[z.randrange(5)], x - a, x + a, -0.3, h, y - c, y + c)
    b.quader('stein#8f8878', -2.65, 2.55, -0.3, 0.1, -0.85, 0.75)
    return b.t.skins


MODELLE = {'Oberbergamt': oberbergamt, 'Oberbergamt-Pavillon': pavillon, 'Konviktmauer': konviktmauer, 'Stadtmauerrest': stadtmauerrest}
