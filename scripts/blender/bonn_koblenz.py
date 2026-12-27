"""Koblenzer Tor in Bonn (1751 bis 1757, Michael Leveilly und François de Cuvilliés) mit den langen Flügeln der Universität. Grundriss und
Höhen aus den amtlichen Daten, Gliederung nach freien Fotos. Schauseite nach Süden (+z). Die Straße führt durch den Mittelbogen und
durch einen Bogen im linken Flügel; beide sind offen."""
import math

from autos import TAU, lerp
from bauwerk import G, L, ZINC, Bau, Loch, Wand, schrift
import bonn_barock as B
import bonn_stockentor as T
import bonn_werk as W
from bonn_barock import WEISS, Fein
from bonn_schloss import BASALT, BLEI, FUGE, FUSS, GRAU, GRAU2, ORANGE, SCHIEFER, niedrig, niedrig_oben, niedrig_unten
from bonn_werk import EISEN, GOLDEN

M, HINTEN, FRONT = 0.15, -19.4, -0.2
STEIN, FIGUR, GEWOELBE = 0xb3ab9a, 0xa59d8c, 0x8b867a
# Durchgänge: Mitte x, halbe Breite, Kämpfer, Stich
MITTE, LINKS, RECHTS, FAHRT = (0.15, 2.42, 2.35, 1.85), (-6.08, 0.8, 3.45, 0.32), (6.4, 0.8, 3.45, 0.32), (-13.95, 2.35, 2.7, 1.6)
TRAUF = 11.5


def kurve(u, hb, s, ry, n=14):
    return [(u + hb * math.cos(math.pi * k / n), s + ry * math.sin(math.pi * k / n)) for k in range(n + 1)]


def bogenmauer(w, mat, y0, y1, loch, u0=0.0, u1=None, o=0.0):
    """Wand mit Korbbögen (u, halbe Breite, Kämpfer, Stich), die bis zum Boden reichen."""
    at = u0
    for u, hb, s, ry in sorted(loch):
        w.q(mat, at, u - hb, y0, y1, o)
        p = kurve(u, hb, s, ry)
        for (a, ya), (c, yc) in zip(p, p[1:]):
            w.poly(mat, [(c, yc), (a, ya), (a, y1), (c, y1)], o)
        at = u + hb
    w.q(mat, at, w.L if u1 is None else u1, y0, y1, o)


def gang(b, g, z0, z1, mat=GEWOELBE):
    """Gewölbter Durchgang von der Vorder- bis zur Rückseite, mit Gurten und Laternen."""
    x, hb, s, ry = g
    on = b.on
    p = [(x + hb, FUSS)] + kurve(x, hb, s, ry) + [(x - hb, FUSS)]
    for (a, ya), (c, yc) in zip(p, p[1:]):
        on(mat).face([(a, ya, z0), (c, yc, z0), (c, yc, z1), (a, ya, z1)], (x - (a + c) / 2, s - (ya + yc) / 2 - 0.01, 0))
    for e in (-1, 1):
        a, c = sorted((x + e * hb, x + e * (hb - 0.07)))
        b.quader(BASALT, a, c, FUSS, 0.55, z1, z0)
    n = 4 if hb > 2 else 2
    for k in range(n):
        z = lerp(z0, z1, (k + 0.5) / n)
        q, r = kurve(x, hb, s, ry), kurve(x, hb - 0.12, s, ry - 0.12)
        for i in range(len(q) - 1):  # Gurtbogen
            on(GRAU2).face([(r[i][0], r[i][1], z - 0.25), (r[i + 1][0], r[i + 1][1], z - 0.25), (r[i + 1][0], r[i + 1][1], z + 0.25), (r[i][0], r[i][1], z + 0.25)], (x - r[i][0], -1, 0))
            for d in (-1, 1):
                on(GRAU2).face([(q[i][0], q[i][1], z + d * 0.25), (q[i + 1][0], q[i + 1][1], z + d * 0.25), (r[i + 1][0], r[i + 1][1], z + d * 0.25), (r[i][0], r[i][1], z + d * 0.25)], (0, 0, d))
        zz = lerp(z0, z1, (k + 1) / (n + 1))
        for e in (-1, 1) if hb > 2 else (0,):
            y = s + 0.2 if e else s - 0.1
            on(EISEN).ellipsoid((x + e * (hb - 0.2), y + 0.32, zz), (0.13, 0.07, 0.13), 6, 4)
            on(L).ellipsoid((x + e * (hb - 0.2), y, zz), (0.13, 0.24, 0.13), 6, 5)


def block(b, x, hb, y0, y1, mat=GRAU, z1=1.2, sims=None):
    """Vorspringender Block über oder unter einem Säulenpaar, auf Wunsch mit umlaufendem Gesims (Ausladung, y)."""
    b.quader(mat, x - hb, x + hb, y0, y1, FRONT, z1, True)
    if sims:
        W.gesims(b.on, GRAU2, [(x - hb, z1), (x + hb, z1), (x + hb, FRONT), (x - hb, FRONT)], sims, nur=lambda i: i != 2)


def michael(on, x, y, z):
    """Vergoldeter Erzengel Michael mit Flammenschwert und Schild über dem Drachen, 2,4 m hoch."""
    k, s = 2.4 / 1.95, on(GOLDEN)
    P = lambda a, v, d: (x + a * k, y + v * k, z + d * k)
    e = lambda c, r, nu=9, nv=6: s.ellipsoid(P(*c), tuple(q * k for q in r), nu, nv)
    t = lambda pts, r, seg=7: s.tube([P(*p) for p in pts], (lambda f: r(f) * k) if callable(r) else r * k, seg=seg)
    e((0.0, 0.06, 0), (0.42, 0.1, 0.24))
    t([(-0.3, 0.1, -0.05), (-0.62, 0.05, 0.05), (-0.62, 0.3, 0.05), (-0.38, 0.42, 0.0), (-0.48, 0.62, 0.0), (-0.62, 0.72, 0.0)], lambda f: 0.12 - 0.09 * f)  # Drache
    t([(0.25, 0.1, 0.05), (0.55, 0.12, 0.08), (0.62, 0.38, 0.06), (0.52, 0.5, 0.1), (0.4, 0.46, 0.16)], lambda f: 0.12 - 0.04 * f)
    e((0.4, 0.47, 0.15), (0.13, 0.08, 0.08))
    t([(-0.08, 0.75, 0.0), (-0.12, 0.45, 0.02), (-0.08, 0.12, 0.0)], lambda f: 0.095 - 0.04 * f)  # Beine
    t([(0.1, 0.75, 0.02), (0.26, 0.5, 0.14), (0.26, 0.2, 0.06)], lambda f: 0.095 - 0.04 * f)
    s.grid([[P(q * (0.3 + 0.03 * math.cos(i / 16 * TAU * 8)) * math.cos(i / 16 * TAU), v, 0.02 + q * 0.24 * math.sin(i / 16 * TAU)) for i in range(17)] for v, q in ((0.62, 1.0), (0.85, 0.78), (0.95, 0.6))], lambda p: (p[0] - x, 0, p[2] - z))
    e((0.0, 1.12, 0.02), (0.2, 0.27, 0.15))
    e((0.0, 1.28, 0.02), (0.23, 0.15, 0.14))
    t([(0.0, 1.36, 0.02), (0.02, 1.5, 0.04)], 0.055)
    e((0.02, 1.57, 0.05), (0.085, 0.11, 0.095))
    e((0.02, 1.63, 0.02), (0.11, 0.08, 0.12))
    t([(0.02, 1.68, 0.08), (0.02, 1.82, 0.0), (0.1, 1.84, -0.14), (0.14, 1.72, -0.22)], lambda f: 0.05 + 0.03 * math.sin(math.pi * f))
    t([(-0.2, 1.32, 0.0), (-0.44, 1.42, 0.05), (-0.42, 1.74, 0.08)], lambda f: 0.075 - 0.03 * f)  # Schwertarm
    e((-0.42, 1.78, 0.08), (0.06, 0.05, 0.05), 6, 4)
    t([(-0.55, 1.75, 0.08), (-0.3, 1.82, 0.08), (0.0, 1.9, 0.09), (0.3, 2.02, 0.1)], lambda f: 0.034 - 0.02 * f, 4)
    t([(-0.36, 1.7, 0.08), (-0.34, 1.92, 0.08)], 0.022, 4)
    t([(0.2, 1.32, 0.0), (0.42, 1.12, 0.06), (0.38, 0.98, 0.16)], lambda f: 0.075 - 0.03 * f)
    e((0.42, 1.0, 0.2), (0.27, 0.29, 0.07), 12, 6)  # Schild
    for sx in (-1, 1):  # Flügel aus drei Federreihen
        for r in range(4):
            a = math.radians(62 - 24 * r)
            l = 0.66 - 0.08 * r
            c, d = math.cos(a), math.sin(a)
            q = [(0.1 * sx, 1.28 - 0.05 * r, -0.14), (sx * (0.1 + c * l * 0.55), 1.3 + d * l * 0.55, -0.2), (sx * (0.1 + c * l), 1.26 + d * l * 0.9, -0.2)]
            t(q, lambda f: 0.09 * (1 - 0.75 * f) + 0.012, 5)


def wappen(b, w, u, y):
    """Goldene Kartusche mit kurfürstlichem Wappen, Krone, Löwen, Fahnen und Trophäen über dem Mittelfenster."""
    on = b.on
    oval = lambda r: [(u + r * math.cos(k / 20 * TAU), y + r * 1.2 * math.sin(k / 20 * TAU)) for k in range(21)]
    on(GOLDEN).grid([[w.P(a, c, o) for a, c in oval(r)] for r, o in ((0.98, 0.05), (1.0, 0.3), (0.86, 0.46), (0.74, 0.4), (0.68, 0.32))], w.V(0, 0.01, 1))
    for k in range(12):
        a = (k + 0.5) / 12 * TAU
        W.blatt(w, GOLDEN, u + 0.9 * math.cos(a), y + 1.08 * math.sin(a), 0.42, a + 0.5, 0.36)
    farben = (0xe8e4da, 0xa82a2a, 0x2f5f9e, 0xb8862e)
    for q in range(4):  # geviertes Feld mit Herzschild
        a0, a1 = q * math.pi / 2, (q + 1) * math.pi / 2
        for t in range(2):
            b0, b1 = lerp(a0, a1, t / 2), lerp(a0, a1, (t + 1) / 2)
            w.poly(farben[(q + t) % 4], [(u, y), (u + 0.7 * math.cos(b0), y + 0.84 * math.sin(b0)), (u + 0.7 * math.cos(b1), y + 0.84 * math.sin(b1))], 0.36)
    w.poly(0xa82a2a, [(u + 0.26 * math.cos(k / 12 * TAU), y + 0.32 * math.sin(k / 12 * TAU)) for k in range(12)], 0.38)
    w.bar(0xf0eee6, u - 0.05, u + 0.05, y - 0.3, y + 0.3, 0.38, 0.39)
    w.bar(0xf0eee6, u - 0.24, u + 0.24, y - 0.05, y + 0.05, 0.38, 0.392)
    W.krone(on, w.P(u, y + 1.12, 0.3), 0.36, 0.72)
    for s in (-1, 1):
        k = 0.92
        W.loewe(on, lambda x, v, z, s=s: w.P(u + s * (1.95 - x * k), y - 1.0 + v * k + 0.25 * x, 0.35 + s * z * k), FIGUR)
        for a in (0.5, 0.85, 1.2):  # Fahnen
            c, d = math.cos(a), math.sin(a)
            on(GOLDEN).tube([w.P(u + s * 0.8, y + 0.1, 0.12), w.P(u + s * (0.8 + 1.9 * c), y + 0.1 + 1.5 * d, 0.14)], 0.03, seg=4)
            rows = [[w.P(u + s * (0.8 + c * t + d * q * 0.5), y + 0.1 + d * t * 0.8 - c * q * 0.55, 0.16 + 0.05 * math.sin(t * 5 + q * 3)) for q in (0, 0.5, 1)] for t in (0.9, 1.25, 1.6, 1.85)]
            on(0xcfc6b2).grid(rows, w.V(0, 0, 1))
        for x, v, r in ((2.75, -1.1, 0.24), (3.05, -1.35, 0.2), (2.6, -1.45, 0.22)):  # Kugeln und Helm
            on(FIGUR if r > 0.21 else GOLDEN).ellipsoid(w.P(u + s * x, y + v, 0.3), (r, r, r), 8, 6)


def grosses_fenster(b, w, u, br, h, y0=6.85, gold=True):
    r, s = br / 2, y0 + h - br / 2
    W.bogenband(w, GRAU, u, s, r, r + 0.24, 0.1, n=12)
    W.bogenband(w, GRAU2, u, s, r + 0.24, r + 0.34, 0.16, n=12)
    for e in (-1, 1):
        w.bar(GRAU, *sorted((u + e * r, u + e * (r + 0.3))), 6.0, s, 0, 0.1, top=False, bottom=False)
        w.bar(GRAU2, *sorted((u + e * (r - 0.0), u + e * (r + 0.42))), s - 0.16, s + 0.02, 0, 0.18)
    a, c = w.P(u - r, 6.05, 0.12), w.P(u + r, 6.05, 0.12)
    W.gitter(b.on, a, c, 0.72, feld=0.72)
    if gold:
        W.ranke(w, GOLDEN, u, s + r + 0.02, 1.9, 0.5, 0.14, 0.04)
        b.on(GOLDEN).ellipsoid(w.P(u, s + r + 0.42, 0.26), (0.19, 0.25, 0.17), 8, 6)
        W.blatt(w, GOLDEN, u, s + r + 0.55, 0.45, math.pi / 2, 0.2)


def attika(b, w, u0, u1, pfosten, y=16.4):
    """Brüstung mit Docken zwischen Sockeln über dem Hauptgesims."""
    for u, br, o in pfosten:
        w.bar(STEIN, u - br / 2, u + br / 2, y, y + 1.0, -0.62, o)
        w.bar(STEIN, u - br / 2 - 0.08, u + br / 2 + 0.08, y + 1.0, y + 1.14, -0.7, o + 0.08)
    kanten = [u0] + [q for u, br, _ in sorted(pfosten) for q in (u - br / 2, u + br / 2)] + [u1]
    for a, c in zip(kanten[::2], kanten[1::2]):
        if c - a > 0.4:
            W.baluster(b, w, a, c, y, 1.0, STEIN, o=-0.2, r=0.095, dick=0.34, seg=7, n=max(2, round((c - a) / 0.36)))


def torfront(b):
    on = b.on
    w = Wand(on, (-10.0, FRONT), (10.35, FRONT))
    U = lambda x: x + 10.0
    paare = [(-8.65, 0.95), (-3.25, 0.95), (3.55, 0.95), (8.98, 0.95)]
    bogen = [(U(x), hb, s, ry) for x, hb, s, ry in (MITTE, LINKS, RECHTS)]
    bogenmauer(w, GRAU, FUSS, 5.6, bogen)
    w.bar(BASALT, 0, U(LINKS[0]) - 1.5, FUSS, 0.35, 0, 0.08, bottom=False)
    w.bar(BASALT, U(RECHTS[0]) + 1.5, w.L, FUSS, 0.35, 0, 0.08, bottom=False)
    for g in bogen[1:]:  # orange Felder seitlich der Durchgänge, graues Gewände
        u, hb = g[0], g[1]
        aussen, innen = kurve(u, 1.5, 3.62, 0.5), kurve(u, 1.12, 3.62, 0.36)
        for e in (-1, 1):
            w.q(ORANGE, *sorted((u + e * 1.12, u + e * 1.5)), 0.35, 3.62, 0.014)
            w.bar(GRAU, *sorted((u + e * hb, u + e * 1.12)), FUSS, 3.45, 0, 0.09, top=False, bottom=False)
        for i in range(len(aussen) - 1):
            w.poly(ORANGE, [innen[i], aussen[i], aussen[i + 1], innen[i + 1]], 0.014)
        tief = kurve(u, hb, g[2], g[3])
        for i in range(len(innen) - 1):
            w.poly(GRAU, [tief[i], innen[i], innen[i + 1], tief[i + 1]], 0.09)
    B.fugen(w, FUGE, 0.35, 4.85, [(bogen[0][0], 2.45, 2.9, FUSS, True), (bogen[1][0], 1.5, 2.65, FUSS, True), (bogen[2][0], 1.5, 2.65, FUSS, True)], 0.45, keile=0.6)
    ring = kurve(U(M), MITTE[1] + 0.32, MITTE[2], MITTE[3] + 0.32)
    p = kurve(U(M), MITTE[1], MITTE[2], MITTE[3])
    for i in range(len(p) - 1):
        w.poly(GRAU2, [p[i], ring[i], ring[i + 1], p[i + 1]], 0.05)
    # Gebälke der Wand
    gebaelk1 = [(0, 6.04), (0.42, 5.98), (0.42, 5.84), (0.3, 5.72), (0.16, 5.6), (0.1, 5.5), (0.1, 4.85), (0, 4.8)]
    gebaelk2 = [(0, 12.3), (0.46, 12.24), (0.46, 12.1), (0.32, 11.96), (0.16, 11.82), (0.1, 11.72), (0.1, 11.1), (0, 11.02)]
    B.sims(w, GRAU2, gebaelk1, 0, 0)
    # Hauptgeschoss
    seite = [Fein(U(x), 6.85, 2.1, 3.55, spalten=6, zeilen=7, kaempfer=0.7, bogen=True, rahmen=WEISS) for x in (-6.08, 6.4)]
    mitte = Fein(U(M), 6.85, 3.0, 3.75, spalten=8, zeilen=7, kaempfer=0.6, bogen=True, rahmen=WEISS)
    w.flaeche(GRAU, 5.6, 12.3, seite + [mitte], t=0.35, laibung=GRAU)
    for h in seite:
        for e in (-1, 1):  # orange Zwickel neben den Bögen
            w.poly(ORANGE, [(h.u + e * 1.46, 9.45), (h.u + e * 1.46, 11.0), (h.u + e * 0.2, 11.0)] + [(h.u + e * 1.4 * math.cos(g), 9.35 + 1.4 * math.sin(g)) for g in (1.4, 1.1, 0.8, 0.5, 0.2)], 0.015)
        grosses_fenster(b, w, h.u, 2.1, 3.55)
    grosses_fenster(b, w, U(M), 3.0, 3.75, gold=False)
    B.sims(w, GRAU2, gebaelk2, 0, 0)
    # Säulenpaare
    for i, (x, hb) in enumerate(paare):
        b.quader(BASALT, x - hb - 0.08, x + hb + 0.08, FUSS, 0.1, FRONT, 1.28)
        b.quader(STEIN, x - hb, x + hb, 0.1, 0.42, FRONT, 1.2)
        for d in (-0.5, 0.5):
            B.toskana(b, x + d, 0.68, 0.42, 4.8, 0.36, STEIN)
        block(b, x, hb, 4.8, 5.5, GRAU, 1.12, [(-0.3, 6.04), (0.42, 5.98), (0.42, 5.84), (0.3, 5.72), (0.16, 5.6), (0.06, 5.5), (0.06, 5.2), (0, 5.15)])
        block(b, x, hb - 0.04, 6.0, 6.62, GRAU, 1.08, [(0, 6.68), (0.08, 6.66), (0.08, 6.56), (0, 6.5)])
        W.deckel(on, GRAU, [(x - hb, 1.12), (x + hb, 1.12), (x + hb, FRONT), (x - hb, FRONT)], 6.66)
        w.q(ORANGE, U(x) - 0.17, U(x) + 0.17, 6.7, 11.0, 0.014)
        for d in (-0.5, 0.5):
            B.korinth(b, x + d, 0.62, 6.66, 11.02, 0.31, STEIN)
            u = U(x + d)
            w.bar(GRAU, u - 0.27, u + 0.27, 12.3, 14.55, 0, 0.09, bottom=False)  # flache Pilaster im Obergeschoss
            w.bar(GOLDEN, u - 0.3, u + 0.3, 14.55, 14.62, 0, 0.14)
            w.bar(GOLDEN, u - 0.25, u + 0.25, 14.62, 15.05, 0, 0.12)
            for q in (-0.17, 0, 0.17):
                W.blatt(w, GOLDEN, u + q, 14.62, 0.36, math.pi / 2, 0.12)
            for e in (-1, 1):
                W.schnecke(w, GOLDEN, u + e * 0.24, 14.94, 0.1, e, 0.17, 0.028)
            w.bar(GRAU, u - 0.34, u + 0.34, 15.05, 15.2, 0, 0.17)
        block(b, x, hb, 11.02, 11.7, GRAU, 1.08, [(-0.3, 12.3), (0.46, 12.24), (0.46, 12.1), (0.32, 11.96), (0.16, 11.82), (0.06, 11.72), (0.06, 11.45), (0, 11.4)])
        W.deckel(on, GRAU2, [(x - hb - 0.4, 1.5), (x + hb + 0.4, 1.5), (x + hb + 0.4, FRONT), (x - hb - 0.4, FRONT)], 12.28)
        if i in (1, 2):  # gesprengter Giebel, steigt zur Mitte an
            s = 1 if i == 1 else -1
            a, c = U(x - s * 1.45), U(x + s * 1.1)
            pts = sorted([(a, 12.55), (c, 13.55)])
            w.poly(GRAU, sorted([(a, 12.25), (c, 12.25)]) + [(c, 13.3)], 1.1) if s > 0 else w.poly(GRAU, [(c, 12.25), (a, 12.25), (c, 13.3)], 1.1)
            B.leiste(w, GRAU2, pts, 0.3, 0, 1.78)
            w.on(GRAU).face([w.P(c, 12.25, 0), w.P(c, 12.25, 1.78), w.P(c, 13.55, 1.78), w.P(c, 13.55, 0)], w.V(s, 0, 0))
            w.on(GRAU2).face([w.P(a, 12.25, 0), w.P(a, 12.25, 1.78), w.P(a, 12.55, 1.78), w.P(a, 12.55, 0)], w.V(-s, 0, 0))
            B.stand(on, FIGUR, x + s * 0.05, 13.0, 0.75, 1.75, s * 0.5, i + 2, arme=(((-0.42, 1.12, 0.1), (-0.55, 0.95, 0.25)), ((0.36, 1.25, 0.1), (0.46, 1.5, 0.12))))
        else:
            B.stand(on, FIGUR, x, 12.45, 0.55, 2.0, 0.25 if i == 0 else -0.25, i + 5)
            b.quader(GRAU2, x - 0.55, x + 0.55, 12.28, 12.46, 0.05, 1.05)
            on(GOLDEN).tube([(x - 0.35, 13.9, 0.8), (x + 0.1, 13.3, 0.9), (x + 0.4, 12.9, 0.8)], 0.05, seg=5)
    # Obergeschoss
    klein = [Fein(U(x), 12.95, br, 1.95, spalten=4, zeilen=4, kaempfer=0, rahmen=WEISS, fasche=(GRAU, 0.24, 0.08)) for x, br in ((-6.08, 1.45), (M, 1.65), (6.4, 1.45))]
    w.flaeche(ORANGE, 12.3, 15.25, klein, t=0.22, laibung=GRAU)
    for h in klein:
        w.bar(GRAU2, h.u0 - 0.3, h.u1 + 0.3, h.y0 - 0.13, h.y0, 0, 0.14)
        for e in (-1, 1):  # graue Felder mit eingezogenen Ecken
            c, r = h.u + e * (1.52 if h.w < 1.6 else 1.75), 0.38
            w.poly(GRAU, [(c + q * r, v) for q, v in ((-0.75, 12.72), (0.75, 12.72), (1, 12.95), (1, 14.72), (0.75, 14.95), (-0.75, 14.95), (-1, 14.72), (-1, 12.95))], 0.018)
    W.gitter(on, w.P(U(M) - 0.85, 12.95, 0.12), w.P(U(M) + 0.85, 12.95, 0.12), 0.6, feld=0.6)
    B.sims(w, GRAU, [(0.06, 15.7), (0.06, 15.3), (0, 15.25)], 1, 1)
    B.traufe(w, GRAU2, 16.42, 1, 1, 0.75, 0.9)
    wappen(b, w, U(M), 11.45)
    # Brüstung mit Figuren
    y = 17.54
    attika(b, w, 0, w.L, [(U(-8.65), 1.95, 0.2), (U(-3.25), 1.45, 0.2), (U(M), 2.4, 0.3), (U(3.55), 1.45, 0.2), (U(8.98), 1.95, 0.2)])
    W.gesims(on, STEIN, [(M - 0.8, 0.25), (M + 0.8, 0.25), (M + 0.8, -0.85), (M - 0.8, -0.85)], [(0, y + 0.75), (0.14, y + 0.72), (0.14, y + 0.6), (0, y + 0.52), (0.05, y + 0.25), (0.35, y)])
    W.deckel(on, STEIN, [(M - 0.8, 0.25), (M + 0.8, 0.25), (M + 0.8, -0.85), (M - 0.8, -0.85)], y + 0.75)
    michael(on, M, y + 0.75, -0.3)
    for x, k in ((-8.65, 0), (8.98, 1)):
        B.trophaee(on, FIGUR, x, y, -0.2, 1.65, k)
    B.stand(on, FIGUR, -3.25, y, -0.2, 2.15, 0.2, 9)
    on(FIGUR).ellipsoid((-3.85, y + 0.35, -0.1), (0.35, 0.35, 0.3), 8, 6)
    B.stand(on, FIGUR, 3.55, y, -0.2, 2.15, -0.2, 11, arme=(((-0.34, 1.2, 0.05), (-0.42, 1.45, 0.12)), ((0.36, 1.1, 0.02), (0.42, 0.85, 0.12))))
    on(FIGUR).tube([(3.0, y + 2.5, 0.0), (4.35, y + 0.4, 0.15)], 0.035, seg=4)


def torrueck(b):
    """Nordseite: dieselben Durchgänge, flache Lisenen, drei große Bogenfenster."""
    on = b.on
    w = Wand(on, (10.35, HINTEN), (-10.0, HINTEN))
    U = lambda x: 10.35 - x
    bogenmauer(w, GRAU, FUSS, 5.6, [(U(x), hb, s, ry) for x, hb, s, ry in (MITTE, LINKS, RECHTS)])
    B.fugen(w, FUGE, 0.35, 5.3, [(U(M), 2.45, 2.9, FUSS, True), (U(LINKS[0]), 0.9, 2.95, FUSS, True), (U(RECHTS[0]), 0.9, 2.95, FUSS, True)], 0.45, keile=0.6)
    B.gurt(w, GRAU2, 6.04, 1, 1, 0.4, 0.6)
    gross = [Fein(U(x), 6.85, br, h, spalten=6, zeilen=7, kaempfer=0.65, bogen=True, rahmen=WEISS) for x, br, h in ((-6.08, 2.0, 3.4), (M, 2.6, 3.7), (6.4, 2.0, 3.4))]
    w.flaeche(GRAU, 5.6, 12.3, gross, t=0.3, laibung=GRAU)
    for h in gross:
        grosses_fenster(b, w, h.u, h.w, h.y1 - h.y0, gold=h.w < 2.5)
    B.gurt(w, GRAU2, 12.3, 1, 1, 0.45, 0.7)
    klein = [Fein(U(x), 12.95, 1.45, 1.95, spalten=4, zeilen=4, kaempfer=0, rahmen=WEISS, fasche=(GRAU, 0.24, 0.08)) for x in (-6.08, M, 6.4)]
    w.flaeche(ORANGE, 12.3, 15.25, klein, t=0.22, laibung=GRAU)
    for x in (-9.6, -8.4, -3.7, -2.9, 3.2, 4.0, 8.75, 9.95):
        for y0, y1 in ((6.04, 11.6), (12.3, 15.25)):
            w.bar(STEIN, U(x) - 0.3, U(x) + 0.3, y0, y1, 0, 0.14, bottom=False)
            w.bar(GOLDEN, U(x) - 0.32, U(x) + 0.32, y1 - 0.5, y1 - 0.08, 0, 0.18)
    B.sims(w, GRAU, [(0.06, 15.7), (0.06, 15.3), (0, 15.25)], 1, 1)
    B.traufe(w, GRAU2, 16.42, 1, 1, 0.75, 0.9)
    wappen(b, w, U(M), 11.6)
    attika(b, w, 0, w.L, [(U(-9.0), 1.6, 0.2), (U(-3.25), 1.45, 0.2), (U(M), 1.6, 0.2), (U(3.55), 1.45, 0.2), (U(9.35), 1.6, 0.2)])


def dachlaterne(b, x, z, y0):
    """Weißes achteckiges Türmchen mit Schieferhaube und Wetterfahne."""
    on = b.on
    ring = W.links([(x + 1.45 * math.cos((k + 0.5) / 8 * TAU), z + 1.45 * math.sin((k + 0.5) / 8 * TAU)) for k in range(8)])
    for w, _, _ in B.kette(on, ring, True):
        w.flaeche(WEISS, y0, y0 + 2.5, [Fein(w.L / 2, y0 + 1.0, 0.66, 1.2, spalten=2, zeilen=3, kaempfer=0, bogen=True, rahmen=WEISS)], t=0.1)
    W.gesims(on, WEISS, ring, [(0, y0 + 2.7), (0.26, y0 + 2.66), (0.26, y0 + 2.54), (0.08, y0 + 2.38), (0, y0 + 2.34)])
    b.dreh(SCHIEFER, x, z, [(1.68, y0 + 2.66), (1.52, y0 + 3.1), (1.15, y0 + 3.65), (0.62, y0 + 4.05), (0.2, y0 + 4.2), (0.12, y0 + 4.5)], 8, False)
    on(GOLDEN).ellipsoid((x, y0 + 4.62, z), (0.17, 0.17, 0.17), 8, 6)
    on(EISEN).tube([(x, y0 + 4.6, z), (x, y0 + 7.0, z)], 0.03, seg=4)
    for a in (0, math.pi / 2):
        on(EISEN).tube([(x - 0.45 * math.cos(a), y0 + 5.6, z - 0.45 * math.sin(a)), (x + 0.45 * math.cos(a), y0 + 5.6, z + 0.45 * math.sin(a))], 0.018, seg=4)
    on(GOLDEN).face([(x, y0 + 6.5, z), (x + 0.75, y0 + 6.4, z + 0.05), (x + 0.6, y0 + 6.62, z + 0.05), (x + 0.75, y0 + 6.84, z + 0.05), (x, y0 + 6.75, z)], (0, 0, 1))
    on(GOLDEN).face([(x, y0 + 6.5, z), (x + 0.75, y0 + 6.4, z + 0.05), (x + 0.6, y0 + 6.62, z + 0.05), (x + 0.75, y0 + 6.84, z + 0.05), (x, y0 + 6.75, z)], (0, 0, -1))


def gauben(b, w, us, y=12.05, o=-0.02):
    for u in us:
        B.dachhaus(b, w, u, y, 1.45, 1.6, o, 1.3, WEISS, SCHIEFER, 0.42, WEISS, True, zeilen=5)


def fluegel(b):
    on = b.on
    vorn = lambda pts, enden=(-1.0, -1.0): B.kette(on, pts, False, enden)

    def reihe(pts, enden=(-1.0, -1.0), tueren=None, abstand=3.55, ohne_gauben=()):
        for i, (w, kl, kr) in enumerate(vorn(pts, enden)):
            if w.L < 2.6:
                w.flaeche(0xaaa89e, FUSS, TRAUF - 0.7, [])
                B.gurt(w, GRAU2, 5.75, kl, kr, 0.22, 0.45)
                B.traufe(w, GRAU2, TRAUF, kl, kr, 0.6, 0.78)
                continue
            us = B.achsen(w.L, abstand, 0.6)
            niedrig(b, w, us, TRAUF, kl, kr, (tueren or {}).get(i, ()))
            if i not in ohne_gauben:
                gauben(b, w, us)

    def durchfahrt(w, u, kl, kr):
        """Feld mit dem Fahrbogen im linken Flügel."""
        g = (u, FAHRT[1], FAHRT[2], FAHRT[3])
        bogenmauer(w, 0xaaa89e, FUSS, 5.3, [g])
        B.fugen(w, FUGE, 0.75, 5.3, [(u, 2.4, 2.75, FUSS, True)], 0.46, keile=0.5)
        us = [u - 1.95, u + 1.95]
        niedrig(b, w, us, TRAUF, kl, kr, unten=False)
        gauben(b, w, us)
    def stockentor(w, U, boegen, u0, u1, kl, kr, tor_links):
        """Wand mit den Bögen des Stockentors an einem Ende, daneben die gewohnten Achsen."""
        us = B.achsen(w.L, 3.55, 0.6)
        rest = [u for u in us if u - 0.9 > u1] if tor_links else [u for u in us if u + 0.9 < u0]
        q = Wand(on, w.P(u1, 0)[::2], w.P(w.L, 0)[::2]) if tor_links else Wand(on, w.P(0, 0)[::2], w.P(u0, 0)[::2])
        B.gurt(w, GRAU2, 5.75, kl, kr, 0.22, 0.45)
        niedrig_unten(q, [u - (u1 if tor_links else 0) for u in rest], (), 0xaaa89e)
        T.front(w, U, boegen, BASALT, FUGE, u0, u1)
        niedrig_oben(w, us, TRAUF, kl, kr, 0xaaa89e)
        gauben(b, w, us)
        for u in us:  # Gitter vor den hohen Fenstern über den Bögen
            if u0 < u < u1:
                W.gitter(on, w.P(u - 0.62, 6.5, 0.1), w.P(u + 0.62, 6.5, 0.1), 0.85, feld=0.6)
    w = Wand(on, (-121.4, -6.13), (-61.35, -6.2))
    stockentor(w, lambda x: x + 121.4, (T.GROSS, T.OST, T.WEST), 0.0, 12.9, 0, -1, True)
    w = Wand(on, (-61.15, -17.35), (-120.4, -17.32))
    stockentor(w, lambda x: -61.15 - x, (T.nord(T.GROSS), T.nord(T.OST)), 52.4, w.L, -1, 0, False)
    T.innen(b, BASALT)
    # Südseite
    reihe([(-61.35, -6.2), (-61.35, -1.0), (-17.0, -1.07)], (-1, 0), {1: (3, 4)}, ohne_gauben=(0,))
    w = Wand(on, (-17.0, -1.07), (-10.0, -1.1))
    durchfahrt(w, FAHRT[0] + 17.0, 0, -1)
    reihe([(10.35, -1.1), (61.7, -1.04), (61.54, -18.18), (10.35, -18.28)], (-1, -1), {0: (3, 4)}, ohne_gauben=(1,))
    # Nordseite
    w = Wand(on, (-10.0, -18.28), (-17.0, -18.26))
    durchfahrt(w, -10.0 - FAHRT[0], -1, 0)
    reihe([(-17.0, -18.26), (-61.12, -18.1), (-61.15, -17.35)], (0, -1), ohne_gauben=(1,))
    # Dächer
    voll = [(-0.65, 11.55), (-1.0, 11.95), (-1.95, 15.05), (-6.5, 17.8), (-12.8, 17.8), (-17.35, 15.05), (-18.3, 11.95), (-18.7, 11.55)]
    schmal = [(-5.75, 11.55), (-6.1, 11.95), (-7.0, 15.05), (-10.4, 17.8), (-13.0, 17.8), (-16.4, 15.05), (-17.35, 11.95), (-17.8, 11.55)]
    B.mansarddach(b, SCHIEFER, BLEI, -61.7, -10.0, voll, (1.6, None))
    B.mansarddach(b, SCHIEFER, BLEI, 10.35, 62.1, voll, (None, 6.5))
    B.mansarddach(b, SCHIEFER, BLEI, -121.6, -61.0, schmal)
    for x, z in ((-28, -9.6), (-45, -9.6), (-75, -11.7), (-98, -11.7), (24, -9.6), (42, -9.6)):
        B.kamin(b, x, z, 16.5, 19.3, GRAU2)


def tor():
    b, f = Bau(), Bau()
    torfront(b)
    torrueck(b)
    on = b.on
    for g in (MITTE, LINKS, RECHTS):
        gang(b, g, FRONT, HINTEN)
    gang(f, FAHRT, -1.08, -18.27)
    for x, s in ((-10.0, -1), (10.35, 1)):  # Seiten über den Flügeldächern
        w = Wand(on, (x, HINTEN), (x, FRONT)) if s < 0 else Wand(on, (x, FRONT), (x, HINTEN))
        w.flaeche(GRAU, FUSS, 12.3, [])
        w.flaeche(ORANGE, 12.3, 15.3, [])
        B.sims(w, GRAU, [(0.06, 15.7), (0.06, 15.3), (0, 15.25)], 1, 1)
        B.traufe(w, GRAU2, 16.42, 1, 1, 0.75, 0.9)
        attika(b, w, 0.6, w.L - 0.6, [(1.1, 1.2, 0.1), (w.L / 2, 1.2, 0.1), (w.L - 1.1, 1.2, 0.1)])
    b.walmdach(18.6, 17.4, 16.5, 1.9, SCHIEFER, 0.0, x=0.17, z=-9.8, trauf=ZINC, oben=(5.6, BLEI))
    W.deckel(on, BLEI, [(-10.0, FRONT), (10.35, FRONT), (10.35, HINTEN), (-10.0, HINTEN)], 16.45)
    dachlaterne(b, M, -5.2, 17.0)
    fluegel(f)
    return W.vereint(b.t.skins, f.t.skins)
