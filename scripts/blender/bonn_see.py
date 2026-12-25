"""Bootsverleih auf der Insel im Auensee: zwei Holzstege auf Schwimmern, Ruderboote quer am Kai, Tretboote, Hütte mit Fächerdach. Lage nach dem
Luftbild und OpenStreetMap, genordet um den Standort in `ORT`; Wasserspiegel bei y = 0."""
import math
import random

import bonn_garten as Q
from autos import TAU, lerp
from bauwerk import Bau, Loch, Wand, lit, schrift
from bonn_denkmal import steller
from bonn_gast import kiste
from bonn_gelaende import boden
from bonn_park import band, dicht, versetzt

ORT = {'boote': (-7650.0, 1905.0, 4.54)}
GRUEN, HELL, CREME, BOHLE, STAMM = 0x2c8468, 0x3f9c7e, 0xe6dcc0, lit('holz', 0x8b7a64), lit('holz', 0x4a3d31)


def ruderboot(on, x, z, w, farbe, r, y=0.0):
    """Ruderboot: 4 m lang, drei Bänke, Riemen im Boot."""
    P, L = steller(x, y, z, w), 4.1
    innen = HELL if farbe == GRUEN else 0xcfc3a4
    b = lambda t: 0.64 * (lerp(0.78, 1, min(1, t / 0.35)) if t < 0.35 else 1 if t < 0.5 else max(0.03, math.cos((t - 0.5) / 0.5 * math.pi / 2) ** 0.75))
    h = lambda t: 0.36 * (1 + 0.4 * max(0, t - 0.5) / 0.5)
    n = 10
    def aussen():
        rows = [[(sx * b(i / n), sy, (i / n - 0.5) * L) for sx, sy in ((-1, h(i / n)), (-0.92, 0.1), (-0.6, -0.14 * (1 - 0.7 * (i / n) ** 3)), (0.6, -0.14 * (1 - 0.7 * (i / n) ** 3)), (0.92, 0.1), (1, h(i / n)))] for i in range(n + 1)]
        on(farbe).grid(rows, lambda p: (p[0], p[1] - 0.4, 1e-4))
        on(farbe).face(rows[0], (0, 0, -1))
    def drin():
        rows = [[(sx * max(0.012, b(i / n) - 0.035), sy, (i / n - 0.5) * L * 0.985) for sx, sy in ((-1, h(i / n)), (-0.78, 0.05), (0.78, 0.05), (1, h(i / n)))] for i in range(n + 1)]
        on(innen).grid(rows, lambda p: (-p[0], 0.5, 1e-4))
        on(innen).face(rows[0], (0, 0, 1))
        for s in (-1, 1):
            on(innen).tube([(s * b(i / n), h(i / n) + 0.012, (i / n - 0.5) * L) for i in range(n + 1)], 0.028, seg=4)
        on(innen).tube([(-b(0), h(0) + 0.012, -L / 2), (b(0), h(0) + 0.012, -L / 2)], 0.028, seg=4)
    def baenke():
        for t, d in ((0.12, 0.3), (0.42, 0.24), (0.7, 0.24)):
            kiste(on, BOHLE, (2 * b(t) - 0.06, 0.03, d), (0, 0.27, (t - 0.5) * L))
        for s in (-0.16, 0.13):
            on(BOHLE).tube([(s, 0.33, -1.35), (s * 1.3, 0.36, 0.9)], 0.02, seg=4)
            kiste(on, BOHLE, (0.12, 0.02, 0.42), (s * 1.35, 0.37, 1.1))
    on(farbe).moved(aussen, P)
    on(innen).moved(drin, P)
    on(BOHLE).moved(baenke, P)


def tretboot(on, x, z, w, farbe, r, y=0.0):
    """Tretboot: breiter Rumpf mit hochgezogenem Bug, zwei Schalensitze, Heckbank mit runder Lehne, Schaufelkasten."""
    P, L, B, n = steller(x, y, z, w), 3.0, 1.55, 8
    dunkel = 0x226a54 if farbe == GRUEN else 0xc9bc98
    h = lambda t: 0.3 + 0.16 * max(0, t - 0.6) / 0.4
    b = lambda t: B / 2 * (0.92 if t < 0.05 else 1 if t < 0.75 else lerp(1, 0.8, (t - 0.75) / 0.25))
    def boot():
        rows = []
        for i in range(n + 1):
            t = i / n
            u = -0.12 + 0.22 * max(0, t - 0.7) / 0.3
            rows.append([(sx * b(t), sy, (t - 0.5) * L) for sx, sy in ((-1, h(t)), (-1, 0.12), (-0.86, u), (-0.5, u), (-0.42, 0.08), (0.42, 0.08), (0.5, u), (0.86, u), (1, 0.12), (1, h(t)))])
        on(farbe).grid(rows, lambda p: (p[0], p[1] - 0.5, 1e-4))
        # Deck: seitliche Wülste, vertiefter Fußraum
        for s in (-1, 1):
            on(farbe).grid([[(s * b(i / n), h(i / n), (i / n - 0.5) * L), (s * (b(i / n) - 0.1), h(i / n) + 0.07, (i / n - 0.5) * L), (s * (b(i / n) - 0.2), h(i / n) + 0.02, (i / n - 0.5) * L)] for i in range(n + 1)], lambda p: (0, 1, 0))
        for e, s in ((0, -1), (n, 1)):
            on(farbe).face([p for p in rows[e]], (0, 0, s))
        for s in (-1, 1):  # Vordersitze
            c = s * 0.32
            schale = [[(c + 0.25 * math.sin(a) * k, yy + 0.05 * (1 - math.cos(a)), zz + 0.1 * (1 - math.cos(a)) * (1 if j > 2 else 0)) for a in (-1.2, -0.6, 0, 0.6, 1.2)] for j, (yy, zz, k) in enumerate(((0.36, 0.42, 0.9), (0.34, 0.2, 1.0), (0.38, -0.02, 1.0), (0.62, -0.14, 1.0), (0.86, -0.22, 0.86)))]
            on(farbe).grid(schale, lambda p: (0, 0.5, 1))
            on(farbe).grid([[(q[0], q[1] - 0.03, q[2] - 0.05) for q in z_] for z_ in schale], lambda p: (0, -0.5, -1))
        for f in (1, -1):  # Heckbank mit runder Lehne
            on(farbe).grid([[(0.68 * u, yy + 0.02 * f, zz - 0.05 * (1 - u * u) + 0.02 * f) for u in (-1, -0.5, 0, 0.5, 1)] for yy, zz in ((0.36, -0.62), (0.36, -0.98), (0.6, -1.12), (0.84, -1.2), (0.9, -1.3))], lambda p, f=f: (0, 0.6 * f, f))
        on(farbe).grid([[(0.24 * math.cos(a) * 0.9, 0.3 + 0.3 * math.sin(a), zz) for a in (j / 6 * math.pi for j in range(7))] for zz in (-0.62, -0.05)], lambda p: (p[0], p[1] - 0.3, 0))
    def wanne():
        on(dunkel).face([(-B / 2 + 0.18, 0.2, -L / 2 + 0.1), (B / 2 - 0.18, 0.2, -L / 2 + 0.1), (B / 2 - 0.24, 0.3, L / 2 - 0.1), (-B / 2 + 0.24, 0.3, L / 2 - 0.1)], (0, 1, 0))
    def eisen():
        on(0x9aa0a4).tube([(0, 0.3, 0.72), (0, 0.74, 0.52)], 0.018, seg=5)
        on(0x23262a).tube([(-0.12, 0.76, 0.51), (0.12, 0.76, 0.51)], 0.02, seg=5)
        for s in (-0.32, 0.32):
            on(0x9aa0a4).tube([(s - 0.14, 0.36, 0.86), (s + 0.14, 0.36, 0.86)], 0.014, seg=4)
            for d in (-0.1, 0.1):
                kiste(on, 0x23262a, (0.09, 0.03, 0.14), (s + d, 0.36 + d * 0.8, 0.86))
    on(farbe).moved(boot, P)
    on(dunkel).moved(wanne, P)
    # Gestänge liegt in zwei Baustoffen: beide auf einmal versetzen
    on(0x9aa0a4).moved(lambda: on(0x23262a).moved(eisen, P), P)


def steg(on, a, b, br, H=0.42):
    """Steg aus Bohlen auf Schwimmern: Längsträger, Belag quer, Poller."""
    L = math.dist(a, b)
    d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
    P = lambda u, y, v: (a[0] + d[0] * u - d[1] * v, y, a[1] + d[1] * u + d[0] * v)
    n = round(L / 0.16)
    for i in range(n):
        u0, u1 = L * (i + 0.05) / n, L * (i + 0.95) / n
        on(BOHLE).face([P(u0, H, -br / 2), P(u1, H, -br / 2), P(u1, H, br / 2), P(u0, H, br / 2)], (0, 1, 0))
        for s in (-1, 1):
            on(BOHLE).face([P(u0, H, s * br / 2), P(u1, H, s * br / 2), P(u1, H - 0.05, s * br / 2), P(u0, H - 0.05, s * br / 2)], (-d[1] * s, 0, d[0] * s))
    for s in (-1, 1):
        v = s * (br / 2 - 0.08)
        for f in (1, -1):
            on(STAMM).face([P(0, H - 0.05, v + 0.05 * f), P(L, H - 0.05, v + 0.05 * f), P(L, H - 0.24, v + 0.05 * f), P(0, H - 0.24, v + 0.05 * f)], (-d[1] * f, 0, d[0] * f))
    on(0x3a332b).face([P(0, H - 0.06, -br / 2), P(L, H - 0.06, -br / 2), P(L, H - 0.06, br / 2), P(0, H - 0.06, br / 2)], (0, -1, 0))
    for i in range(max(2, round(L / 2.4)) + 1):  # Schwimmer
        u = min(L - 0.35, max(0.35, i * 2.4))
        on(0x2a3138).tube([P(u, 0.04, -br / 2 + 0.05), P(u, 0.04, br / 2 - 0.05)], 0.2, seg=8)


def bootsverleih():
    b, r = Bau(), random.Random(21)
    on, H = b.on, (lambda x, z: boden(ORT['boote'][0] + x, ORT['boote'][1] + z) - ORT['boote'][2])
    # Kaimauer: helle Abdeckung auf Beton, senkrecht ins Wasser
    kai = dicht([(-28.5, -15.6), (-23, -13.1), (-16.9, -8.7), (-11.8, -2.7), (-7.4, 3.8), (-4.0, 11.5), (-2.0, 19.0), (-1.3, 25.0), (-1.8, 29.4), (-3.4, 34.4)], 1.4)
    STEIN = lit('stein', 0xa9a294)
    k0, k1 = versetzt(kai, 0.12), versetzt(kai, -0.42)
    if math.dist(k0[4], (0, 0)) < math.dist(k1[4], (0, 0)):
        k0, k1 = k1, k0
    band(on, STEIN, versetzt(kai, 0.1), versetzt(kai, -0.42), 0.34, 0.52, 1)
    for p, q in zip(kai, kai[1:]):
        L = math.dist(p, q)
        n = (-(q[1] - p[1]) / L, (q[0] - p[0]) / L)
        for s in (1, -1):
            on(lit('stein', 0x77736a)).face([(p[0], -1.3, p[1]), (q[0], -1.3, q[1]), (q[0], 0.36, q[1]), (p[0], 0.36, p[1])], (n[0] * s, 0, n[1] * s))
    for a, c, w in (((-22.6, -12.8), (-17.9, -20.0), 1.2), ((-20.5, -22.1), (-14.9, -18.3), 1.0), ((-22.9, -17.7), (-17.7, -14.4), 0.7), ((-1.0, 24.5), (8.6, 23.8), 1.2), ((3.7, 21.0), (4.2, 26.9), 0.8), ((8.3, 20.8), (8.8, 26.7), 0.8)):
        steg(on, a, c, w)
    for x, z in ((-20.6, -22.5), (-14.6, -18.0), (-17.4, -20.9), (3.6, 20.7), (4.3, 27.2), (9.1, 20.7), (9.2, 26.8), (-0.6, 23.6)):  # Haltepfähle
        on(STAMM).tube([(x, -1.4, z), (x, 1.15, z)], 0.11, seg=8)
        on(0xcfd2d0).tube([(x, 1.13, z), (x, 1.2, z)], 0.12, seg=8)
    # Ruderboote dicht an dicht quer zum Kai
    for i in range(8):
        t = i / 7
        x, z = lerp(-20.2, -11.6, t) + 1.0, lerp(-12.0, -5.2, t) - 1.2 - 0.9 * math.sin(t * math.pi)
        ruderboot(on, x, z, math.pi - 0.62 - 0.35 * t + r.uniform(-0.05, 0.05), GRUEN, r, r.uniform(-0.02, 0.02))
    for x, z, w, f in ((-20.9, -20.6, 1.05, CREME), (-21.6, -18.9, 1.35, CREME), (-23.5, -15.6, 1.05, CREME), (-15.6, -17.0, 1.05, GRUEN), (-17.0, -15.4, 0.6, GRUEN),
                       (-4.9, 3.4, 2.03, GRUEN), (-1.6, 12.1, 3.05, GRUEN), (-0.2, 16.1, 1.4, GRUEN), (0.3, 18.2, 1.3, GRUEN), (0.4, 21.2, 0.3, GRUEN), (6.2, 22.2, 1.6, CREME), (10.3, 23.6, 0.05, GRUEN)):
        tretboot(on, x, z, w, f, r, r.uniform(-0.02, 0.02))
    # Hütte mit Fächerdach aus Blech
    ring = [(-18.3, 2.8), (-14.3, 3.9), (-12.4, 7.5), (-13.5, 11.1), (-16.4, 13.2), (-20.0, 12.6), (-22.4, 9.2), (-21.6, 5.1)]  # amtlicher Umriss
    n = len(ring)
    y = min(H(*p) for p in ring)
    M = (-17.4, 8.2)
    wand = [(lerp(p[0], M[0], 0.2), lerp(p[1], M[1], 0.2)) for p in ring]
    BRETT = lit('holz', 0x4b3b2f)
    for i in range(n):
        w = Wand(on, wand[(i + 1) % n], wand[i], y)
        loch = [Loch(w.L / 2, 1.05, w.L - 0.7, 1.05, 'leer')] if i in (1, 2) else [Loch(w.L / 2, 0, 0.95, 2.05, 'tuer', tuer=0x2f5a4c)] if i == 5 else []
        w.flaeche(BRETT, -0.2, 2.75, loch, 0.1)
        if i in (1, 2):
            w.q('halle', 0.3, w.L - 0.3, 1.0, 2.15, -0.25)
            w.bar(BOHLE, 0.25, w.L - 0.25, 1.0, 1.06, -0.2, 0.38)
        for u in (0.04, w.L - 0.04):
            w.bar(STAMM, u - 0.07, u + 0.07, -0.2, 2.8, 0, 0.05)
        if i == 1:
            w.bar(0x2f5a4c, 0.05, w.L - 0.05, 2.3, 2.68, 0.06, 0.12, back=True)
            schrift(on, 0xf1ead6, 'BOOTSVERLEIH', lambda u, v: w.P(w.L / 2 + u, 2.4 + v, 0.125), w.n, 0.17)
        if i == 2:
            w.bar(0xe9e4d4, w.L / 2 - 0.5, w.L / 2 + 0.5, 0.2, 0.85, 0.01, 0.04)
            schrift(on, 0x2f3b3a, 'TRETBOOT', lambda u, v: w.P(w.L / 2 + u, 0.62 + v, 0.045), w.n, 0.1)
            schrift(on, 0x2f3b3a, '30 MIN  9 $', lambda u, v: w.P(w.L / 2 + u, 0.4 + v, 0.045), w.n, 0.09)
    for i in range(n):
        a, c = ring[i], ring[(i + 1) % n]
        A, B_, T = (a[0], y + 2.72, a[1]), (c[0], y + 2.72, c[1]), (M[0], y + 4.1, M[1])
        on(lit('blech', 0x8b9094)).face([A, B_, T], ((a[0] + c[0]) / 2 - M[0], 2.5, (a[1] + c[1]) / 2 - M[1]))
        on(BRETT).face([A, B_, T], ((M[0] - (a[0] + c[0]) / 2), -2.5, M[1] - (a[1] + c[1]) / 2))
        on(0x6f7478).tube([A, B_], 0.05, seg=5, caps=False)
        on(0x9da2a6).tube([A, T], 0.03, seg=4, caps=False)
    w = Wand(on, wand[4], wand[3], y)  # Rettungsring
    for k in range(12):
        a0, a1 = k / 12 * TAU, (k + 1) / 12 * TAU
        q = [(w.L - 0.75 + 0.3 * math.cos(a), 1.5 + 0.3 * math.sin(a)) for a in (a0, a1)]
        on(0xd8432e if k % 3 else 0xf0ede4).tube([w.P(*q[0], 0.1), w.P(*q[1], 0.1)], 0.055, seg=6, caps=False)
    for x, z, w in ((-10.6, 13.2, 0.4), (-10.0, 16.0, 0.3)):  # Bänke aus halben Stämmen für die Wartenden
        P = steller(x, H(x, z), z, w + math.pi / 2)
        on(BOHLE).moved(lambda: kiste(on, BOHLE, (1.9, 0.09, 0.36), (0, 0.45, 0)), P)
        on(STAMM).moved(lambda: [kiste(on, STAMM, (0.22, 0.42, 0.32), (s, 0.21, 0)) for s in (-0.7, 0.7)], P)
    for i in range(3):  # Riemen am Ständer
        Q.drehung(on, STAMM, -11.2 + i * 0.3, 1.6 + i * 0.4, [(0.03, H(-11.2, 1.6)), (0.03, H(-11.2, 1.6) + 1.7)], 5)
    return b.t.skins
