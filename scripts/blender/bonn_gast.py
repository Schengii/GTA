"""Parkrestaurant Rheinaue (Achteckbau mit zweistufigem Zeltdach, Terrasse mit Brunnen) und der Biergarten dahinter. Genordet um den Standort in
`ORT`; Dachhöhen aus dem amtlichen Oberflächenmodell, Lage von Tischen, Schirmen und Buden aus dem Luftbild."""
import math
import random

import bonn_garten as Q
from autos import TAU, lerp
from bauwerk import HALLE, Bau, Loch, Wand, lit, schrift
from bonn_denkmal import steller
from bonn_gelaende import boden

ORT = {'rest': (-7265.4, 2385.6, 18.9), 'bier': (-7254.0, 2432.0, 18.2)}
A0, C = math.radians(10.4), math.cos(math.pi / 8)
ROT, KOPF, BALKEN, FENSTER, KUPFER, SCHINDEL = 0x6d201b, 0x96382a, 0x4d1c18, 0x232226, lit('blech', 0xa9623c), lit('schiefer', 0x6a5f4c)
ALU, LATTE = 0xb4b8bb, 0x40332c


def ort(name):
    x0, z0, y0 = ORT[name]
    return lambda x, z: boden(x0 + x, z0 + z) - y0


def kiste(on, mat, g, m):
    """Quader mit den Kantenlängen g um m."""
    (a, b, c), (x, y, z) = [v / 2 for v in g], m
    for i, n in enumerate(((1, 0, 0), (0, 1, 0), (0, 0, 1))):
        for s in (1, -1):
            e = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
            on(mat).face([(x + s * a, y + p * b, z + q * c) if i == 0 else (x + p * a, y + s * b, z + q * c) if i == 1 else (x + p * a, y + q * b, z + s * c) for p, q in e], tuple(v * s for v in n))


def eck(r, k):
    return (r * math.cos(A0 + k * TAU / 8), r * math.sin(A0 + k * TAU / 8))


def wand(on, r, k, y=0.0):
    """Seite k eines Achtecks mit Eckradius r, von außen gesehen links nach rechts."""
    return Wand(on, eck(r, k + 1), eck(r, k), y)


def kranz(on, mat, p):
    """Achteckiges Band durch die Punkte (Abstand der Seite von der Mitte, Höhe), Blick nach außen und oben."""
    for (a, y), (c, z) in zip(p, p[1:]):
        for k in range(8):
            u, v = eck(a / C, k), eck(a / C, k + 1)
            s, t = eck(c / C, k), eck(c / C, k + 1)
            m = A0 + (k + 0.5) * TAU / 8
            nx, ny = z - y, a - c
            on(mat).face([(u[0], y, u[1]), (v[0], y, v[1]), (t[0], z, t[1]), (s[0], z, s[1])], (nx * math.cos(m), ny, nx * math.sin(m)))


def dach(on, a0, y0, a1, k, innen, abstand):
    """Stufe des Zeltdachs: Schindeln, Kupferstreifen an der Traufe, Untersicht und Sparren bis zur Wand `innen`. y0 = Oberkante der Traufe."""
    y = lambda a: y0 + (a0 - a) * k
    kranz(on, SCHINDEL, [(a0 - 0.95, y(a0 - 0.95)), (a1, y(a1))])
    kranz(on, KUPFER, [(a0 + 0.12, y0 - 0.17), (a0 + 0.12, y0 - 0.03), (a0 - 0.92, y(a0 - 0.92) + 0.05), (a0 - 0.95, y(a0 - 0.95))])
    kranz(on, BALKEN, [(innen, y(innen) - 0.2), (a0, y0 - 0.2)][::-1])
    unten = [(a0 + 0.1, y0 - 0.17), (innen - 0.05, y(innen) - 0.17)]
    for i in range(8):  # Untersicht
        m = A0 + (i + 0.5) * TAU / 8
        (a, p), (c, q) = unten
        u, v, s, t = eck(a / C, i), eck(a / C, i + 1), eck(c / C, i), eck(c / C, i + 1)
        on(0x3a2723).face([(u[0], p, u[1]), (v[0], p, v[1]), (t[0], q, t[1]), (s[0], q, s[1])], (0, -1, 0))
        c_, s_ = math.cos(m), math.sin(m)
        P = lambda a, u, y_: (a * c_ - u * s_, y_, a * s_ + u * c_)
        halb = a0 * math.tan(math.pi / 8)
        n = round(2 * halb / abstand)
        for j in range(n):
            u = (j + 0.5) / n * 2 * halb - halb
            a = max(innen, abs(u) / math.tan(math.pi / 8) + 0.05)
            e = a0 + 0.02
            if e - a < 0.3:
                continue
            for w in (-0.055, 0.055):
                on(ROT).face([P(a, u + w, y(a) - 0.17), P(e, u + w, y(e) - 0.17), P(e, u + w, y(e) - 0.36), P(a, u + w, y(a) - 0.4)], (-s_ * w, 0, c_ * w))
            on(ROT).face([P(a, u - 0.055, y(a) - 0.4), P(a, u + 0.055, y(a) - 0.4), P(e, u + 0.055, y(e) - 0.36), P(e, u - 0.055, y(e) - 0.36)], (0, -1, 0))
            on(KOPF).face([P(e, u - 0.055, y(e) - 0.36), P(e, u + 0.055, y(e) - 0.36), P(e, u + 0.055, y(e) - 0.17), P(e, u - 0.055, y(e) - 0.17)], (c_, 0, s_))
        e = eck(1, i)  # Gratsparren
        for w in (-0.09, 0.09):
            on(ROT).face([(e[0] * r - e[1] * w, yy, e[1] * r + e[0] * w) for r, yy in ((innen / C, y(innen) - 0.17), (a0 / C, y0 - 0.17), (a0 / C, y0 - 0.45), (innen / C, y(innen) - 0.5))], (-e[1] * w, 0, e[0] * w))
        on(KOPF).face([(e[0] * a0 / C - e[1] * w, yy, e[1] * a0 / C + e[0] * w) for w, yy in ((-0.09, y0 - 0.45), (0.09, y0 - 0.45), (0.09, y0 - 0.17), (-0.09, y0 - 0.17))], (e[0], 0, e[1]))
        on(KUPFER).tube([(e[0] * r, yy + 0.03, e[1] * r) for r, yy in (((a0 - 0.9) / C, y(a0 - 0.9)), (a1 / C, y(a1)))], 0.055, seg=4, caps=False)
    return y


def sprossen(u0, u1, y0, y1, glas, spalten=3, zeilen=5):
    return Loch((u0 + u1) / 2, y0, u1 - u0, y1 - y0, 'glas', spalten, [j / zeilen for j in range(1, zeilen)], rahmen=FENSTER, b=0.045, glas=glas)


def stuhl(on, P, holz=LATTE):
    """Terrassenstuhl: Alurohr mit Armlehnen, Sitz und Lehne aus dunklen Latten (Blick nach +z)."""
    def bau():
        for s in (-0.27, 0.27):
            on(ALU).tube([(s, 0.0, 0.24), (s, 0.6, 0.2), (s, 0.66, 0.1), (s, 0.66, -0.2)], 0.016, seg=3, caps=False)
            on(ALU).tube([(s, 0.0, -0.3), (s * 0.95, 0.44, -0.2), (s * 0.95, 0.9, -0.34)], 0.016, seg=3, caps=False)
    def latten():
        for j in range(4):
            z = 0.2 - j * 0.115
            on(holz).face([(-0.25, 0.45, z), (0.25, 0.45, z), (0.25, 0.44, z - 0.095), (-0.25, 0.44, z - 0.095)], (0, 1, 0))
            y, zz = 0.55 + j * 0.09, -0.235 - j * 0.028
            for n in (1, -1):
                on(holz).face([(-0.25, y, zz + 0.004 * n), (0.25, y, zz + 0.004 * n), (0.25, y + 0.07, zz - 0.022 + 0.004 * n), (-0.25, y + 0.07, zz - 0.022 + 0.004 * n)], (0, 0.3 * n, n))
        on(holz).face([(-0.25, 0.41, 0.2), (0.25, 0.41, 0.2), (0.25, 0.41, -0.24), (-0.25, 0.41, -0.24)], (0, -1, 0))
    on(ALU).moved(bau, P)
    on(holz).moved(latten, P)


def tisch(on, x, y, z, w, r, schirm=None, stuehle=4):
    """Tisch mit Stühlen, auf Wunsch unter einem runden Schirm."""
    P = steller(x, y, z, w)
    on(LATTE).moved(lambda: on(LATTE).rbox((1.15, 0.04, 0.78), (0, 0.735, 0), 0.01), P)
    def fuss():
        for s in (-0.38, 0.38):
            kiste(on, ALU, (0.05, 0.7, 0.05), (s, 0.36, 0))
            kiste(on, ALU, (0.05, 0.03, 0.62), (s, 0.015, 0))
    on(ALU).moved(fuss, P)
    for j in range(stuehle):
        s = 1 if j % 2 else -1
        u, v = (-0.3 + 0.62 * (j // 2) + r.uniform(-0.05, 0.05)), s * r.uniform(0.66, 0.82)
        c, d = math.cos(w), math.sin(w)
        stuhl(on, steller(x + u * c + v * d, y, z - u * d + v * c, w + (math.pi if s > 0 else 0) + r.uniform(-0.25, 0.25)))
    if schirm:
        dachschirm(on, x, y, z, 1.35, schirm, 8, w)


def dachschirm(on, x, y, z, R, stoff, n, w, h=2.15, hoch=0.5, pol=0.028):
    """Schirm mit n Ecken, Volant und Streben."""
    on(0xd8d6cf).tube([(x, y, z), (x, y + h + hoch + 0.08, z)], pol, seg=6)
    E = [(math.cos(w + k / n * TAU), math.sin(w + k / n * TAU)) for k in range(n)]
    for k in range(n):
        (a, b), (c, d) = E[k], E[(k + 1) % n]
        m = ((a + c) / 2, (b + d) / 2)
        for r0, y0, r1, y1 in ((1.0, h, 0.5, h + hoch * 0.62), (0.5, h + hoch * 0.62, 0.02, h + hoch)):
            q = [(x + a * R * r0, y + y0, z + b * R * r0), (x + c * R * r0, y + y0, z + d * R * r0), (x + c * R * r1, y + y1, z + d * R * r1), (x + a * R * r1, y + y1, z + b * R * r1)]
            on(stoff).face(q, (m[0] * 0.4, 1, m[1] * 0.4))
            on(stoff).face([(a_, b_ - 0.012, c_) for a_, b_, c_ in q], (-m[0] * 0.4, -1, -m[1] * 0.4))
        for f in (1, -1):
            on(stoff).face([(x + a * R, y + h, z + b * R), (x + c * R, y + h, z + d * R), (x + c * R * 1.004, y + h - 0.17, z + d * R * 1.004), (x + a * R * 1.004, y + h - 0.17, z + b * R * 1.004)], (m[0] * f, 0, m[1] * f))
        on(0xd8d6cf).tube([(x + a * 0.05, y + h - 0.25, z + b * 0.05), (x + a * R * 0.55, y + h + hoch * 0.52, z + b * R * 0.55)], 0.012, seg=3, caps=False)


def kasten(on, x, y, z, w, l, r, holz=0x4a3527, blumen=(0xe2c21f, 0xd9b417, 0xf0d74a)):
    """Pflanzkasten mit Primeln."""
    P = steller(x, y, z, w)
    def k():
        kiste(on, holz, (l, 0.3, 0.34), (0, 0.15, 0))
    on(holz).moved(k, P)
    c, s = math.cos(w), math.sin(w)
    n = max(2, round(l / 0.34))
    for j in range(n):
        u = (j + 0.5) / n * l - l / 2
        Q.busch(on, x + u * c, y + 0.36, z - u * s, 0.19, 0.13, 0.17, r.randrange(999), (0x5d7a2e, 0x6f8d36) + blumen, 0.55, 0.09)


def leuchte(on, x, y, z, w=0.0, h=2.9):
    """Parkleuchte mit drei Glockenschirmen."""
    GR = 0x74787b
    on(GR).tube([(x, y, z), (x, y + h, z)], 0.055, seg=8)
    on(GR).tube([(x, y, z), (x, y + 0.5, z)], 0.075, seg=8)
    for k in range(3):
        a = w + k * TAU / 3
        c, s = math.cos(a), math.sin(a)
        on(GR).tube([(x, y + h - 0.06, z), (x + 0.2 * c, y + h + 0.05, z + 0.2 * s), (x + 0.36 * c, y + h, z + 0.36 * s)], 0.028, seg=5, caps=False)
        Q.drehung(on, GR, x + 0.36 * c, z + 0.36 * s, [(0.2, y + h - 0.22), (0.17, y + h - 0.1), (0.1, y + h + 0.02), (0.03, y + h + 0.06)], 10)
        Q.drehung(on, 'licht#fff0cf', x + 0.36 * c, z + 0.36 * s, [(0.02, y + h - 0.27), (0.11, y + h - 0.25), (0.13, y + h - 0.2)], 8, oben=False)


def gelaender(on, p, H, h=0.85, mat=0x55585b, feld=2.0):
    """Rohrgeländer mit Handlauf und Knieholm."""
    for (a, b), (c, d) in zip(p, p[1:]):
        L = math.dist((a, b), (c, d))
        n = max(1, round(L / feld))
        for y in (h, h * 0.52):
            on(mat).tube([(a, H(a, b) + y, b), (c, H(c, d) + y, d)], 0.024, seg=5, caps=False)
        for k in range(n + 1):
            x, z = lerp(a, c, k / n), lerp(b, d, k / n)
            on(mat).tube([(x, H(x, z) - 0.05, z), (x, H(x, z) + h, z)], 0.026, seg=5)


TISCHE = [(14.2, 10.9), (12.8, 13.6), (17, 12.7), (20.1, 14.1), (21.9, 19.6), (2.1, 18.9), (2.4, 21.6), (7.6, 17.2), (17.7, 23.2), (9, 23.4), (16, 8.5), (21.5, 11.6), (14.4, 21.1)]
SCHIRME = [(15.7, 15.9), (18.9, 16.8), (17.3, 19), (20, 22.2), (24, 17), (10.4, 20.6), (5.5, 18.6), (12.1, 23.4), (15, 25.2), (4.6, 24.2)]


def restaurant():
    """Unten rundum Glas hinter roten Stützen, oben ein kleineres Achteck, darüber Laterne und Antennenmast."""
    b, r, H = Bau(), random.Random(11), ort('rest')
    on = b.on
    unten = dach(on, 16.17, 3.42, 6.2, 0.33, 11.6, 0.72)
    oben = dach(on, 8.55, 9.42, 1.9, 0.41, 6.3, 0.56)
    kranz(on, 0x77736b, [(13.3, 0.0), (13.3, 0.06), (11.5, 0.06)])  # Sockelplatte
    for k in range(8):
        w = wand(on, 12.6, k)
        m, tuer = w.L / 2, k == 7
        a, c = 1.15, 3.45
        loch = [sprossen(0.12, m - c - 0.06, 0.12, 2.75, HALLE, 2), sprossen(m + c + 0.06, w.L - 0.12, 0.12, 2.75, HALLE, 2)]
        for u in (-1, 0, 1):
            loch.append(Loch(m + u * 2 * a, 0.12, 2 * a - 0.12, 2.63, 'glastuer' if tuer and u == 0 else 'glas', 1 if (k + u) % 3 else 4, () if (k + u) % 3 else [0.2, 0.4, 0.6, 0.8], rahmen=FENSTER, b=0.06, glas=HALLE))
        w.flaeche(BALKEN, 0.0, 3.05, loch, 0.08)
        w.q(0x33211e, 0, w.L, 3.05, unten(11.6) - 0.1)
        w.bar(ROT, 0, w.L, 2.8, 3.05, 0.0, 0.1)
        w.bar(ROT, -0.1, w.L + 0.1, unten(12.1) - 0.78, unten(12.1) - 0.42, 0.32, 0.54, back=True)  # Pfette auf den Stützen
        for u in (-c, -a, a, c):
            x, _, z = w.P(m + u, 0, 0.43)
            b.dreh(ROT, x, z, [(0.17, 0.0), (0.17, 0.1), (0.135, 0.14), (0.13, unten(12.1) - 0.75)], 10, False)
            w.bar(ROT, m + u - 0.05, m + u + 0.05, 2.86, 3.02, 0.08, 0.4)
        if tuer:  # Schild über dem Eingang
            w.bar(0x2d1613, m - 1.1, m + 1.1, 2.92, 3.4, 0.5, 0.62, back=True)
            w.q(0xb79a5a, m - 1.05, m + 1.05, 2.96, 3.36, 0.625)
            w.q(0x35201a, m - 1.02, m + 1.02, 2.99, 3.33, 0.63)
            schrift(on, 0xe3c983, 'PARKRESTAURANT', lambda u, v: w.P(m + u, 3.08 + v, 0.64), w.n, 0.16)
        o = wand(on, 6.9, k)
        n = o.L / 2
        o.flaeche(BALKEN, unten(6.37) - 0.1, 8.75, [sprossen(0.1, n - 1.52, 6.98, 8.6, 'glas', 3, 4), Loch(n - 0.735, 6.98, 1.37, 1.62, 'glas', 1, rahmen=FENSTER, b=0.05), Loch(n + 0.735, 6.98, 1.37, 1.62, 'glas', 1, rahmen=FENSTER, b=0.05), sprossen(n + 1.52, o.L - 0.1, 6.98, 8.6, 'glas', 3, 4)], 0.07)
        o.q(0x33211e, 0, o.L, 8.75, oben(6.37) - 0.1)
        o.bar(ROT, 0, o.L, 8.62, 8.86, 0.0, 0.1)
        o.bar(ROT, 0, o.L, unten(6.37) + 0.02, unten(6.37) + 0.16, 0.0, 0.16)
        o.bar(ROT, -0.12, o.L + 0.12, oben(6.8) - 0.72, oben(6.8) - 0.42, 0.24, 0.42, back=True)
        for u in (-1.47, 0, 1.47, -n + 0.12, n - 0.12):
            o.bar(ROT, n + u - 0.075, n + u + 0.075, unten(6.65) - 0.05, oben(6.65) - 0.6, 0.18, 0.33, back=True, top=False, bottom=False)
    # Laterne mit Zeltdach, Mast und Antenne
    kranz(on, ROT, [(1.72, oben(1.75) - 0.1), (1.72, 12.42)])
    kranz(on, KUPFER, [(2.05, oben(2.05) - 0.02), (1.72, oben(1.72) + 0.06)])
    kranz(on, BALKEN, [(2.12, 12.3), (2.12, 12.42)])
    kranz(on, SCHINDEL, [(2.16, 12.42), (0.3, 13.15)])
    for k in range(8):
        e, f = eck(2.16 / C, k), eck(2.16 / C, k + 1)
        on(BALKEN).face([(e[0], 12.3, e[1]), (f[0], 12.3, f[1]), (0, 12.3, 0)], (0, -1, 0))
        on(ROT).tube([(e[0], 12.45, e[1]), (eck(0.3 / C, k)[0], 13.18, eck(0.3 / C, k)[1])], 0.04, seg=4, caps=False)
    for k in range(4):
        a = k * TAU / 4 + 0.4
        on(BALKEN).tube([(0.42 * math.cos(a), 13.05, 0.42 * math.sin(a)), (0.13 * math.cos(a), 14.25, 0.13 * math.sin(a))], 0.035, seg=5)
        for y in (13.4, 13.8):
            q = lerp(0.42, 0.13, (y - 13.05) / 1.2)
            on(BALKEN).tube([(q * math.cos(a), y, q * math.sin(a)), (q * math.cos(a + TAU / 4), y, q * math.sin(a + TAU / 4))], 0.02, seg=4)
        kiste(on, 0xcfd2d2, (0.12, 0.34, 0.08), (0.3 * math.cos(a), 13.75, 0.3 * math.sin(a)))
    b.dreh(0xe4e6e4, 0, 0, [(0.05, 14.1), (0.12, 14.2), (0.12, 15.75), (0.05, 15.85)], 10)
    on(0xb9bcbd).tube([(0, 13.1, 0), (0, 17.1, 0)], 0.03, seg=5)
    # Edelstahlkamin durch die obere Traufe
    b.dreh(0xb7bcbf, -2.2, 6.95, [(0.19, unten(6.9) - 0.1), (0.19, 11.6), (0.25, 11.62), (0.25, 11.72), (0.21, 11.74), (0.21, 11.95)], 12)
    # Terrasse
    f = (12.6, 18.1)
    y = H(*f)
    Q.drehung(on, lit('stein', 0xb0968a), *f, [(1.62, y - 0.1), (1.62, y + 0.14), (1.52, y + 0.16), (1.5, y + 0.92), (1.62, y + 0.96), (1.62, y + 1.06)], 8, 0.39, oben=False)
    Q.drehung(on, 0xb7a094, *f, [(1.62, y + 1.06), (1.24, y + 1.06)], 8, 0.39, oben=False)
    for k in range(8):
        a, c = (0.39 + q * TAU / 8 for q in (k, k + 1))
        on(0x8f7a70).face([(f[0] + 1.24 * math.cos(q), h, f[1] + 1.24 * math.sin(q)) for q, h in ((a, y + 1.06), (c, y + 1.06), (c, y + 0.7), (a, y + 0.7))], (-math.cos((a + c) / 2), 0, -math.sin((a + c) / 2)))
    on(Q.WASSER).face([(f[0] + 1.24 * math.cos(0.39 + k * TAU / 8), y + 0.9, f[1] + 1.24 * math.sin(0.39 + k * TAU / 8)) for k in range(8)], (0, 1, 0))
    SAND = lit('stein', 0xc6b8a2)
    for h, br, t, d in ((0.72, 0.5, 0.5, 0.2), (1.2, 1.7, 1.05, 0.15), (1.38, 0.55, 0.5, 0.4), (1.52, 1.45, 0.95, 0.75), (1.7, 0.5, 0.45, 0.2), (1.84, 1.0, 0.75, 1.3)):
        P = steller(f[0], y + h, f[1], d)
        on(SAND).moved(lambda: on(SAND).rbox((br, 0.16 if br > 0.6 else 0.36, t), (0, 0, 0), 0.03), P)
    on(Q.WASSER).ellipsoid((f[0], y + 1.95, f[1]), (0.07, 0.1, 0.07), 6, 4)
    for i, (x, z) in enumerate(TISCHE):
        tisch(on, x, H(x, z), z, r.uniform(0, TAU), r)
    for i, (x, z) in enumerate(SCHIRME):
        tisch(on, x, H(x, z), z, r.uniform(0, TAU), r, 0xeeeade)
    for x, z in ((13.9, 6.6), (6.6, 13.6), (-1.2, 14.6), (14.4, -5.6), (15.0, -1.4), (10.2, -10.4)):  # Säulenlebensbäume im Kübel
        yy = H(x, z)
        Q.drehung(on, 0x3c3a38, x, z, [(0.24, yy), (0.31, yy + 0.5), (0.27, yy + 0.5), (0.25, yy + 0.42)], 9)
        Q.saeule(on, x, yy + 0.4, z, 1.5, 0.3, r.randrange(99), (0x6f8a2f, 0x5b7a2b, 0x86993a, 0x4d6b28))
    for x, z, w, l in ((23.9, 19.4, 0.85, 1.6), (22.4, 21.3, 0.85, 1.6), (19.6, 24.2, 0.75, 1.6), (18.0, 25.7, 0.75, 1.6), (25.6, 14.4, 1.2, 1.6), (12.2, 8.2, 0.99, 1.4), (4.2, 14.6, 0.2, 1.6), (15.2, 3.6, 1.36, 1.4), (9.1, 11.4, 0.99, 1.4)):
        kasten(on, x, H(x, z), z, w, l, r)
    for x, z, w in ((22.8, 13.2, 0.3), (10.4, 25.6, 1.2), (6.6, 20.9, 0.7), (19.0, 20.4, 2.0)):
        leuchte(on, x, H(x, z), z, w)
    gelaender(on, [(25.4, 17.4), (21.6, 22.2), (16.2, 27.0)], H, 0.9)
    gelaender(on, [(28.0, -11.2), (25.9, -9.0), (25.0, -5.6), (25.3, -1.2), (27.6, 2.3), (31.0, 4.7)], H, 0.75)
    for x, z, rx, h in ((27.6, 15.6, 1.9, 1.5), (29.4, 14.4, 1.4, 1.3), (26.6, 13.4, 1.0, 1.1), (3.6, 27.6, 1.7, 2.0), (5.4, 29.4, 1.6, 1.7), (6.6, 27.6, 1.4, 1.5)):
        Q.busch(on, x, H(x, z) + h * 0.42, z, rx, h * 0.6, rx * 0.85, r.randrange(999), dichte=0.8)
    return b.t.skins


def bank(on, x, y, z, w, l=2.2, farbe=0xc77a34):
    """Biertischgarnitur: Tisch und zwei Bänke mit grünen Klappgestellen."""
    P, GRUEN = steller(x, y, z, w), 0x2f4d38
    def bretter():
        for u, h, t in ((0, 0.76, 0.5), (-0.62, 0.46, 0.25), (0.62, 0.46, 0.25)):
            kiste(on, farbe, (l, 0.035, t), (0, h, u))
    def beine():
        for u, h, t in ((0, 0.74, 0.4), (-0.62, 0.44, 0.2), (0.62, 0.44, 0.2)):
            for s in (-0.78, 0.78):
                for v in (-t / 2, t / 2):
                    kiste(on, GRUEN, (0.03, h, 0.03), (s, h / 2, u + v))
                kiste(on, GRUEN, (0.03, 0.03, t), (s, h * 0.4, u))
    on(farbe).moved(bretter, P)
    on(GRUEN).moved(beine, P)


def zelt(on, x, y, z, br, t, w, h=2.3, hoch=1.1, stoff=0xeceae2):
    """Pavillonzelt mit vier Pfosten und spitzem Dach."""
    c, s = math.cos(w), math.sin(w)
    P = lambda u, yy, v: (x + u * c + v * s, y + yy, z - u * s + v * c)
    E = [(-br / 2, -t / 2), (br / 2, -t / 2), (br / 2, t / 2), (-br / 2, t / 2)]
    for (a, b), (d, e) in zip(E, E[1:] + E[:1]):
        on(ALU).tube([P(a, 0, b), P(a, h, b)], 0.035, seg=5)
        m = ((a + d) / 2, (b + e) / 2)
        n = lambda f: (P(m[0] * f, 0, m[1] * f)[0] - x, 1.2 * f, P(m[0] * f, 0, m[1] * f)[2] - z)
        for (r0, h0), (r1, h1) in zip(((1.0, h), (0.45, h + hoch * 0.45)), ((0.45, h + hoch * 0.45), (0.01, h + hoch))):
            q = [P(a * r0, h0, b * r0), P(d * r0, h0, e * r0), P(d * r1, h1, e * r1), P(a * r1, h1, b * r1)]
            on(stoff).face(q, n(1))
            on(stoff).face([(i, j - 0.015, k) for i, j, k in q], n(-1))
        for f in (1, -1):
            on(stoff).face([P(a, h, b), P(d, h, e), P(d, h - 0.26, e), P(a, h - 0.26, b)], (n(f)[0], 0, n(f)[2]))


def biergarten():
    """Neun große Schirme über Biertischen, Ausschank, Grillhütte und Lagerhütte, Lichterketten."""
    b, r, H = Bau(), random.Random(5), ort('bier')
    on = b.on
    dx, dz = ORT['rest'][0] - ORT['bier'][0], ORT['rest'][1] - ORT['bier'][1]
    M = lambda *p: [(x + dx, z + dz) for x, z in p]
    schirme = M((5.2, 43.9), (10.9, 42.9), (16.8, 43.8), (8.0, 47.9), (18.6, 48.6), (9.0, 52.6), (14.0, 51.0), (13.0, 59.0), (18.0, 57.6))
    for i, (x, z) in enumerate(schirme):
        y, w = H(x, z), math.pi / 4 + 0.22
        dachschirm(on, x, y, z, 3.35, (0xece6d6, 0xe6dfcd, 0xf0ebdf)[i % 3], 4, w, 2.45, 1.0, 0.05)
        b.quader(0x6d6a64, x - 0.45, x + 0.45, y, y + 0.12, z - 0.45, z + 0.45)
        for s in (-1, 1):
            a = 0.22
            bank(on, x + s * 1.25 * math.sin(a), y, z + s * 1.25 * math.cos(a), a)
    for x, z in M((24.6, 53.0), (23.4, 55.6), (1.8, 53.5), (0.4, 57.0), (23.6, 45.5)):
        bank(on, x, H(x, z), z, r.uniform(0.8, 1.4))
    def huette(x, z, br, t, w, h, holz, dachfarbe, tresen=True, text=None):
        """Holzhütte mit Pultdach, vorn der Ausschank mit Klappe."""
        y = H(x, z)
        c, s = math.cos(w), math.sin(w)
        E = [(x + u * c + v * s, z - u * s + v * c) for u, v in ((-br / 2, t / 2), (br / 2, t / 2), (br / 2, -t / 2), (-br / 2, -t / 2))]
        for i in range(4):
            q = Wand(on, E[i], E[(i + 1) % 4], y)
            if i == 0 and tresen:
                q.flaeche(holz, 0, h, [Loch(q.L / 2, 1.05, q.L - 0.9, 1.15, 'leer')], 0.12)
                q.q('halle', 0.45, q.L - 0.45, 1.05, 2.2, -0.3)
                q.bar(0x8a6a45, 0.3, q.L - 0.3, 0.98, 1.05, -0.25, 0.4)
                for k in range(4):
                    b.dreh((0xd8b04a, 0x7a4a22, 0x3f6d3f, 0xc9ccd0)[k], q.P(0.8 + k * 0.35, 0, 0.12)[0], q.P(0.8 + k * 0.35, 0, 0.12)[2], [(0.05, y + 1.05), (0.055, y + 1.25)], 7)
                q.bar(0x8a6a45, 0.35, q.L - 0.35, 2.24, 2.28, 0, 0.95)
                if text:
                    q.bar(0x3a5a3c, 0.4, q.L - 0.4, h - 0.02, h + 0.36, 0.08, 0.14, back=True)
                    schrift(on, 0xf2ead6, text, lambda u, v: q.P(q.L / 2 + u, h + 0.06 + v, 0.145), q.n, 0.2)
            else:
                q.flaeche(holz, 0, h, [Loch(q.L * 0.3, 0.0, 0.95, 2.05, 'tuer', tuer=0x4b4038)] if i == 2 else (), 0.06)
        D = [(x + u * c + v * s, z - u * s + v * c, y + h + (0.42 if v < 0 else 0.05)) for u, v in ((-br / 2 - 0.25, t / 2 + 0.35), (br / 2 + 0.25, t / 2 + 0.35), (br / 2 + 0.25, -t / 2 - 0.25), (-br / 2 - 0.25, -t / 2 - 0.25))]
        on(dachfarbe).face([(p, q_ + 0.06, o) for p, o, q_ in D], (0, 1, 0))
        on(holz).face([(p, q_, o) for p, o, q_ in D], (0, -1, 0))
        for (p, o, q1), (p2, o2, q2) in zip(D, D[1:] + D[:1]):
            on(dachfarbe).face([(p, q1, o), (p2, q2, o2), (p2, q2 + 0.06, o2), (p, q1 + 0.06, o)], ((p + p2) / 2 - x, 0, (o + o2) / 2 - z))
        for i in (1, 3):  # Giebeldreieck unter dem Pultdach
            q = Wand(on, E[i], E[(i + 1) % 4], y)
            q.poly(holz, [(0, h), (q.L, h), (q.L, h + 0.4)] if i == 1 else [(0, h), (q.L, h), (0, h + 0.4)], 0)
        Wand(on, E[2], E[3], y).q(holz, 0, br, h, h + 0.4)
    (x1, z1), (x2, z2) = M((-0.6, 38.4), (-1.0, 47.0))
    huette(x1, z1, 4.0, 4.0, math.pi / 2, 2.5, 'holz#d9d4c6', 0xdedbd0, True, 'AUSSCHANK')
    huette(x2, z2, 7.6, 5.0, math.pi / 2 - 0.05, 2.6, 'holz#5b6066', 0x4d5257, True, 'GRILL')
    for (x, z), br, t, w in zip(M((21.9, 40.0), (9.8, 34.7)), (4.6, 3.2), (4.6, 2.6), (0.75, 0.1)):
        zelt(on, x, H(x, z), z, br, t, w)
        bank(on, x, H(x, z), z, w)
    maste = M((1.5, 42.5), (3.5, 56.0), (12.0, 63.0), (23.5, 57.0), (26.5, 49.5), (14.0, 38.2))
    for x, z in maste:
        y = H(x, z)
        on(0x5a4a3a).tube([(x, y, z), (x, y + 3.9, z)], 0.06, seg=6)
    for (a, c), (d, e) in zip(maste, maste[1:] + maste[:1]):  # Lichterketten
        n = max(6, round(math.dist((a, c), (d, e)) / 0.8))
        p = [(lerp(a, d, k / n), lerp(H(a, c), H(d, e), k / n) + 3.8 - 0.7 * math.sin(k / n * math.pi), lerp(c, e, k / n)) for k in range(n + 1)]
        on(0x2b2b2b).tube(p, 0.012, seg=3, caps=False)
        for q in p[1:-1]:
            on('licht#ffdc9a').ellipsoid((q[0], q[1] - 0.07, q[2]), (0.04, 0.06, 0.04), 5, 3)
    for x, z in M((3.3, 34.4), (24.5, 42.5), (25.5, 51.5)):  # Weinfässer als Stehtische
        y = H(x, z)
        Q.drehung(on, 'holz#7d5a37', x, z, [(0.29, y), (0.36, y + 0.3), (0.37, y + 0.55), (0.35, y + 0.75), (0.29, y + 1.0)], 12)
        for h, q in ((0.18, 0.345), (0.82, 0.345)):
            Q.drehung(on, 0x3b3d3f, x, z, [(q, y + h), (q, y + h + 0.05)], 12, oben=False)
    return b.t.skins
