"""Poppelsdorfer Schloss (Schloss Clemensruhe, ab 1715, Robert de Cotte, ab 1746 Balthasar Neumann): vier Flügel um einen runden Arkadenhof,
Eckpavillons mit Mansarddach, vier Mittelpavillons mit geschweifter Haube. Grundriss und Höhen aus den amtlichen Daten, Gliederung nach freien
Fotos. Schauseite zur Poppelsdorfer Allee (+z); der Boden liegt dort 1,45 m über y = 0, an der Gartenseite links 0,3 m darunter."""
import math

from autos import TAU, lerp
from bauwerk import G, L, Bau, Loch, Wand, lit
import bonn_barock as B
import bonn_werk as W
from bonn_barock import WEISS, Fein
from bonn_koblenz import kurve
from bonn_schloss import BASALT, BLEI, SCHIEFER
from bonn_werk import EISEN, GOLDEN

GELB, DUNKEL, GRAU, GRAU2, FELD, STEIN = 0xe6c580, 0xa88b50, 0xc4c1b8, 0xaeaba2, 0xf1ede2, 0x9f9789
HELL, ROT = 0x928e88, 0x968680  # Pflaster
FUSS, SOCKEL, GURT = -1.0, 1.95, 9.5
C, R, RW = (0.2, -35.2), 17.45, 21.0  # Mitte und Halbmesser des Hofs, Rückwand der Arkaden


class Hofwand(Wand):
    """Zum Hof gebogene Wand: u läuft vom Hof aus gesehen von links nach rechts, o zeigt zur Hofmitte."""

    def __init__(self, on, g0, g1, r):
        self.on, self.g0, self.r, self.L, self.y = on, g0, r, (g0 - g1) * r, 0.0
        m = (g0 + g1) / 2
        self.d, self.n = (-math.cos(m), math.sin(m)), (-math.sin(m), 0, -math.cos(m))

    def P(self, u, y, o=0.0):
        g = self.g0 - u / self.r
        return (C[0] + (self.r - o) * math.sin(g), y, C[1] + (self.r - o) * math.cos(g))


# ---------------------------------------------------------------- Außenseiten

def zwickel(w, us, r, s, oben, rand):
    """Weiße Felder zwischen den Bögen."""
    n = 6
    for k in range(len(us) + 1):
        a = us[k - 1] if k else None
        c = us[k] if k < len(us) else None
        l = [(a + r * math.cos(g), s + r * math.sin(g)) for g in (lerp(0.12, 1.2, i / n) for i in range(n + 1))] if a is not None else [(rand, s + 0.15), (rand, oben)]
        q = [(c - r * math.cos(g), s + r * math.sin(g)) for g in (lerp(0.12, 1.2, i / n) for i in range(n + 1))] if c is not None else [(w.L - rand, s + 0.15), (w.L - rand, oben)]
        if len(l) == 2 and len(q) == 2:
            continue
        m = (l[0][0] + q[0][0]) / 2
        for i in range(max(len(l), len(q)) - 1):
            for seite in (l, q):
                if len(seite) > 2:
                    (x0, y0), (x1, y1) = seite[i], seite[i + 1]
                    w.poly(FELD, [(m, y0), (x0, y0), (x1, y1), (m, y1)] if x0 > m else [(x0, y0), (m, y0), (m, y1), (x1, y1)], 0.014)
                else:
                    y0, y1 = (l if len(l) > 2 else q)[i][1], (l if len(l) > 2 else q)[i + 1][1]
                    w.q(FELD, *sorted((m, seite[0][0])), y0, y1, 0.014)


def erdgeschoss(b, w, us, kl, kr, fenster=True, saeulchen=True, rand=0.5, keller=False):
    """Hohe Rundbogenfenster in grauen Bögen mit Schlussstein, dazwischen Halbsäulchen und weiße Felder."""
    br, s = 1.75, 6.05
    fen = [Fein(u, 2.2, br, s - 2.2 + br / 2, spalten=4, zeilen=8, kaempfer=0.78, bogen=True, rahmen=WEISS) for u in us]
    w.flaeche(GELB, SOCKEL, 8.75, fen, t=0.28, laibung=GRAU)
    w.bar(BASALT, 0, w.L, FUSS, SOCKEL - 0.25, 0, 0.12, bottom=False)
    B.sims(w, GRAU2, [(0, SOCKEL + 0.02), (0.14, SOCKEL - 0.04), (0.14, SOCKEL - 0.25), (0.12, SOCKEL - 0.27)], kl, kr)
    r = br / 2
    for h in fen:
        u = h.u
        B.saum(w, GRAU, h, 0.16, 0.03)
        W.bogenband(w, GRAU2, u, s, r + 0.3, r + 0.6, 0.1, n=10)
        w.bar(GRAU2, u - 0.17, u + 0.17, s + r + 0.22, s + r + 0.72, 0, 0.2)
        b.on(GRAU2).ellipsoid(w.P(u, s + r + 0.5, 0.2), (0.15, 0.2, 0.12), 6, 4)
        w.bar(GRAU2, u - r - 0.12, u + r + 0.12, 2.06, 2.2, 0, 0.14)
        for e in (-1, 1):
            q = u + e * (r + 0.45)
            if saeulchen:
                w.on(GRAU).tube([w.P(q, SOCKEL + 0.1, 0.08), w.P(q, s - 0.2, 0.08)], 0.13, seg=7, caps=False)
                w.bar(GRAU2, q - 0.18, q + 0.18, SOCKEL, SOCKEL + 0.16, 0, 0.22)
            w.bar(GRAU2, q - 0.2, q + 0.2, s - 0.22, s, 0, 0.24)
        if keller:
            w.q(0x23262a, u - 0.5, u + 0.5, 0.45, 1.05, 0.125)
    mitten = [(a + c) / 2 for a, c in zip(us, us[1:])]
    for u in mitten:  # weiße Felder zwischen den Achsen
        h = (us[1] - us[0]) / 2 - r - 0.75
        if h > 0.12:
            w.q(FELD, u - h, u + h, 2.4, s - 0.5, 0.014)
    zwickel(w, us, r + 0.72, s, 8.2, rand)


def obergeschoss(b, w, us, y1, kl, kr, y0=9.9, h=2.45, rand=0.45):
    fen = [Fein(u, y0, 1.5, h, spalten=4, zeilen=5, kaempfer=0.7, rahmen=WEISS, fasche=(GRAU, 0.24, 0.05)) for u in us]
    w.flaeche(GELB, 8.75, y1 - 0.65, fen, t=0.2, laibung=GRAU)
    for q in fen:
        w.bar(GRAU2, q.u0 - 0.3, q.u1 + 0.3, y0 - 0.12, y0, 0, 0.12)
    for u in [(a + c) / 2 for a, c in zip(us, us[1:])]:
        w.q(FELD, u - 0.34, u + 0.34, y0 + 0.1, y0 + h - 0.05, 0.014)


def ordnung(w, y1, kl, kr, a=0.6, gurt=True):
    if gurt:
        B.gurt(w, GRAU2, GURT, kl, kr, 0.36, 0.95)
    B.traufe(w, GRAU2, y1, kl, kr, a, 0.72)


def ecklisene(w, u0, u1, y0, y1):
    """Weiße Eckquaderung der Pavillons."""
    n = round((y1 - y0) / 0.5)
    for k in range(n):
        a, e = lerp(y0, y1, k / n), lerp(y0, y1, (k + 1) / n)
        w.bar(FELD, u0, u1, a + 0.03, e - 0.03, 0, 0.09)


def gauben(b, w, us, y, o=-0.1, tief=1.5):
    for u in us:
        B.dachhaus(b, w, u, y, 1.3, 1.65, o, tief, WEISS, SCHIEFER, 0.42, WEISS, zeilen=5)


def eckpavillon(b, x0, x1, z0, z1, aussen):
    """`aussen`: Nummern der Schauseiten (0 vorn, 1 rechts, 2 hinten, 3 links)."""
    on = b.on
    ring = [(x0, z1), (x1, z1), (x1, z0), (x0, z0)]
    for i, (w, kl, kr) in enumerate(B.kette(on, ring, True)):
        if i in aussen:
            us = [w.L / 2 + k * 3.55 for k in (-1, 0, 1)]
            erdgeschoss(b, w, us, kl, kr, saeulchen=False, rand=1.35, keller=i == 3)
            obergeschoss(b, w, us, 13.3, kl, kr)
            for u0, u1 in ((0, 1.15), (w.L - 1.15, w.L)):
                ecklisene(w, u0, u1, SOCKEL, 8.55)
                ecklisene(w, u0, u1, GURT, 12.6)
            ordnung(w, 13.32, kl, kr)
            gauben(b, w, us, 13.95, -0.35)
        else:
            w.flaeche(GELB, 1.0, 12.7, [])
            ordnung(w, 13.32, kl, kr, gurt=False)
            gauben(b, w, [w.L / 2], 13.95, -0.35)
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    W.mansarde(b, ring, 13.3, 3.1, 1.75, 2.9, 0, SCHIEFER, BLEI, 0.6, first=[(cx + s * 0.5, cz + r * 0.5) for s, r in ((-1, 1), (1, 1), (1, -1), (-1, -1))])
    W.deckel(on, BLEI, [(cx - 0.5, cz + 0.5), (cx + 0.5, cz + 0.5), (cx + 0.5, cz - 0.5), (cx - 0.5, cz - 0.5)], 19.3)
    b.dreh(0x4f8a75, cx, cz, [(0.3, 19.3), (0.12, 19.55), (0.1, 19.75), (0.24, 19.95), (0.26, 20.1), (0.14, 20.3), (0.03, 20.6)], 10, False)


def haube(b, ring, y, fahne=False):
    """Geschweifte Haube der Mittelpavillons mit Rundfenstern und grüner Kugel."""
    on = b.on
    cx, cz = sum(p[0] for p in ring) / 4, sum(p[1] for p in ring) / 4
    prof = [(1.085, 0.0), (1.0, 0.28), (0.955, 0.75), (0.93, 1.5), (0.895, 2.3), (0.835, 3.1), (0.745, 3.8), (0.62, 4.4), (0.46, 4.85), (0.3, 5.05), (0.27, 5.07), (0.13, 5.5), (0.05, 6.1)]
    rows = [([(cx + (p[0] - cx) * k, cz + (p[1] - cz) * k) for p in ring], y + v) for k, v in prof]
    for (p, ya), (q, yb) in zip(rows, rows[1:]):
        for i in range(4):
            j = (i + 1) % 4
            m = ((ring[i][0] + ring[j][0]) / 2 - cx, (ring[i][1] + ring[j][1]) / 2 - cz)
            on(SCHIEFER).face([(p[i][0], ya, p[i][1]), (p[j][0], ya, p[j][1]), (q[j][0], yb, q[j][1]), (q[i][0], yb, q[i][1])], (m[0], 3, m[1]))
    for i in range(4):
        on(SCHIEFER).tube([(p[i][0], v + 0.02, p[i][1]) for p, v in rows[:10]], 0.09, seg=5, caps=False)
    for w, _, _ in B.kette(on, ring, True):
        B.ochsenauge(b, w, w.L / 2, y + 2.05, -0.38, 0.42, 1.2, WEISS, SCHIEFER, 1.2)
    b.dreh(0x4f8a75, cx, cz, [(0.4, y + 5.95), (0.16, y + 6.3), (0.12, y + 6.5)], 10, False)
    on(0x4f8a75).ellipsoid((cx, y + 6.85, cz), (0.4, 0.4, 0.4), 12, 8)
    if fahne:
        on(EISEN).tube([(cx, y + 7.2, cz), (cx, y + 9.9, cz)], 0.04, seg=4)
        for a in (0, math.pi / 2):
            on(EISEN).tube([(cx - 0.7 * math.cos(a), y + 8.0, cz - 0.7 * math.sin(a)), (cx + 0.7 * math.cos(a), y + 8.0, cz + 0.7 * math.sin(a))], 0.025, seg=4)
        on(EISEN).tube([(cx - 0.75, y + 8.7, cz - 0.3), (cx + 0.8, y + 8.75, cz + 0.3)], 0.03, seg=4)
        for d in (1, -1):
            on(EISEN).face([(cx - 0.75, y + 8.5, cz - 0.3), (cx - 0.4, y + 8.7, cz - 0.16), (cx - 0.75, y + 8.92, cz - 0.3)], (0, 0, d))
    else:
        on(0x4f8a75).tube([(cx, y + 7.2, cz), (cx, y + 7.8, cz)], 0.05, seg=4)


def ionisch(b, w, u, y0, y1, r, o, mat=GRAU):
    """Säule mit Volutenkapitell vor einer Wand."""
    x, _, z = w.P(u, 0, o)
    B.toskana(b, x, z, y0, y1, r, mat)
    for e in (-1, 1):
        for d in (-0.6, 0.6):
            w.on(mat).tube([w.P(u + e * r * 1.15, y1 - r * 0.62, o + d * r - 0.05), w.P(u + e * r * 1.15, y1 - r * 0.62, o + d * r + 0.05)], r * 0.36, seg=8)


def gebaelk(b, w, u0, u1, y0, y1, o, mat=GRAU2):
    """Verkröpftes Gebälk über einer Säulengruppe: `o` = Vorsprung."""
    h = y1 - y0
    w.bar(mat, u0, u1, y0, y1 - h * 0.4, 0, o)
    for a, c, p in ((0.4, 0.22, 0.12), (0.22, 0.08, 0.28), (0.08, 0.0, 0.34)):
        w.bar(mat, u0 - p, u1 + p, y1 - h * a, y1 - h * c, 0, o + p)


def mittelpavillon(b, ring, art):
    """`art`: 'tor' (Schauseite mit Durchfahrt) oder 'garten' (drei Fenstertüren zwischen Säulen). Wand 0 zeigt nach außen, 2 zum Hof."""
    on = b.on
    Y = 15.15
    for i, (w, kl, kr) in enumerate(B.kette(on, ring, True)):
        m = w.L / 2
        if i == 0 and art == 'tor':
            torseite(b, w, m)
        elif i == 0:
            gartenseite(b, w, m)
        elif i == 2:  # Hofseite: drei Achsen mit Bogenfeldern über der Terrasse
            us = [m - 3.9, m, m + 3.9]
            fen = [Fein(u, 8.9, 1.7, 2.7, spalten=4, zeilen=5, kaempfer=0.72, rahmen=WEISS, fasche=(GRAU, 0.24, 0.05)) for u in us]
            halb = [Fein(u, 12.25, 1.5, 0.95, spalten=4, zeilen=2, kaempfer=0, bogen=False, rahmen=WEISS, fasche=(GRAU, 0.14, 0.05)) for u in us]
            w.flaeche(GELB, 7.5, 14.5, fen + halb, t=0.2, laibung=GRAU)
            for u in us:
                W.bogenband(w, GRAU, u, 12.6, 1.35, 1.6, 0.07, n=10)
                W.bogenband(w, GRAU, u, 13.18, 0.0, 0.92, 0.055, n=8, aussen=False)
                for e in (-1, 1):
                    w.bar(GRAU, *sorted((u + e * 1.35, u + e * 1.6)), 8.7, 12.6, 0, 0.07, top=False, bottom=False)
            for u in (0.45, m - 1.95, m + 1.95, w.L - 0.45):
                w.bar(GRAU, u - 0.24, u + 0.24, 8.7, 14.2, 0, 0.13, bottom=False)
                w.bar(GRAU2, u - 0.32, u + 0.32, 14.05, 14.3, 0, 0.2)
        else:
            w.flaeche(GELB, FUSS + 1.0, 14.5, [])
        B.traufe(w, GRAU2, Y, kl, kr, 0.75, 0.72)
    haube(b, ring, Y - 0.02, art == 'tor')


def torseite(b, w, m):
    on = b.on
    g, tuer = (m, 1.7, 6.2, 1.7), 4.25
    # Wand mit drei Öffnungen; die mittlere führt in den Hof
    fen = [Fein(m + e * tuer, 6.35, 1.5, 1.1, spalten=4, zeilen=2, kaempfer=0, rahmen=WEISS) for e in (-1, 1)]
    for a, c in ((0.0, m - 1.7), (m + 1.7, w.L)):
        u = (m - tuer) if a == 0 else (m + tuer)
        w.flaeche(GELB, FUSS, 8.75, [Loch(u, FUSS, 1.6, 6.15, art='leer')] + [h for h in fen if a < h.u < c], t=0.3, laibung=STEIN, u0=a, u1=c)
        w.q(0x1c1b1a, u - 0.82, u + 0.82, 1.2, 5.2, -0.29)
        for k in range(9):  # Eisengitter vor den Seitentüren
            q = lerp(u - 0.76, u + 0.76, k / 8)
            on(EISEN).tube([w.P(q, 1.4, -0.12), w.P(q, 5.1, -0.12)], 0.022, seg=4, caps=False)
        for y in (1.6, 3.2, 4.8):
            w.bar(EISEN, u - 0.8, u + 0.8, y, y + 0.06, -0.15, -0.09)
        for e in (-1, 1):
            w.bar(STEIN, *sorted((u + e * 0.8, u + e * 1.12)), 1.3, 5.15, 0, 0.1, bottom=False)
        w.bar(STEIN, u - 1.12, u + 1.12, 5.15, 5.5, 0, 0.12)
        w.bar(GRAU, u - 1.0, u + 1.0, 6.05, 6.32, 0, 0.12)
    p = kurve(*g)
    for (a, ya), (c, yc) in zip(p, p[1:]):
        w.poly(GELB, [(c, yc), (a, ya), (a, 8.75), (c, 8.75)], 0)
    q = kurve(m, 2.05, 6.2, 2.05)
    for i in range(len(p) - 1):
        w.poly(STEIN, [p[i], q[i], q[i + 1], p[i + 1]], 0.14)
        w.on(STEIN).face([w.P(*q[i], 0), w.P(*q[i + 1], 0), w.P(*q[i + 1], 0.14), w.P(*q[i], 0.14)], w.V(q[i][0] - m, q[i][1] - 6.19, 0))
    for e in (-1, 1):
        w.bar(STEIN, *sorted((m + e * 1.7, m + e * 2.05)), 1.0, 6.2, 0, 0.14, top=False)
        w.bar(GRAU2, *sorted((m + e * 1.66, m + e * 2.15)), 6.1, 6.32, 0, 0.22)
        w.poly(FELD, [(m + e * 1.95, 8.5), (m + e * 2.28, 8.5), (m + e * 2.28, 6.6)] + [(m + e * 2.2 * math.cos(a), 6.2 + 2.2 * math.sin(a)) for a in (0.35, 0.6, 0.85)], 0.014)
    w.bar(STEIN, m - 0.3, m + 0.3, 7.75, 8.6, 0, 0.34)
    on(STEIN).ellipsoid(w.P(m, 8.2, 0.36), (0.2, 0.28, 0.14), 8, 5)
    w.bar(BASALT, 0, m - 5.25, FUSS, 1.75, 0, 0.14, bottom=False)
    w.bar(BASALT, m + 5.25, w.L, FUSS, 1.75, 0, 0.14, bottom=False)
    for e in (-1, 1):  # untere Säulen mit Gebälk
        for d in (2.75, 5.7):
            x, _, z = w.P(m + e * d, 0, 0.42)
            b.quader(BASALT, x - 0.62, x + 0.62, FUSS, 1.95, z - 0.55, z + 0.55)
            B.toskana(b, x, z, 1.95, 7.85, 0.37, GRAU)
        w.bar(GRAU, *sorted((m + e * 6.3, m + e * 6.75)), 1.95, 7.85, 0, 0.2)
        gebaelk(b, w, *sorted((m + e * 2.35, m + e * 6.1)), 7.85, 8.45, 0.72)
        w.bar(GELB, *sorted((m + e * 2.35, m + e * 6.1)), 8.45, 8.85, 0, 0.72, bottom=False)
        gebaelk(b, w, *sorted((m + e * 2.35, m + e * 6.1)), 8.8, 9.3, 0.72)
    B.gurt(w, GRAU2, 9.3, 1, 1, 0.36, 0.55)
    # Obergeschoss
    mitte = Fein(m, 9.6, 2.1, 4.25, spalten=6, zeilen=8, kaempfer=0.72, bogen=True, rahmen=WEISS)
    seite = [Fein(m + e * tuer, 9.6, 1.55, 2.4, spalten=4, zeilen=5, kaempfer=0.7, rahmen=WEISS, fasche=(GRAU, 0.28, 0.06)) for e in (-1, 1)]
    w.flaeche(GELB, 8.75, 14.5, [mitte] + seite, t=0.24, laibung=GRAU)
    B.saum(w, GRAU, mitte, 0.38, 0.05)
    w.bar(GRAU2, m - 1.5, m + 1.5, 9.35, 9.6, 0, 0.16)
    for e in (-1, 1):
        w.bar(GRAU, *sorted((m + e * 1.4, m + e * 6.75)), 12.55, 12.75, 0, 0.08)
        w.poly(FELD, [(m + e * 1.62, 13.1), (m + e * 2.28, 13.1), (m + e * 2.28, 14.3), (m + e * 1.05, 14.3)], 0.014)
        oval(b, w, m + e * tuer, 13.55, 0.62, 0.48)
        for d in (2.75, 5.7):
            u = m + e * d
            w.bar(GRAU2, u - 0.45, u + 0.45, 9.3, 9.75, 0, 0.72)
            ionisch(b, w, u, 9.75, 14.45, 0.31, 0.38)
        w.bar(GRAU, *sorted((m + e * 6.3, m + e * 6.75)), 9.3, 14.45, 0, 0.18)
        gebaelk(b, w, *sorted((m + e * 2.4, m + e * 6.05)), 14.45, 15.12, 0.62)


def oval(b, w, u, y, rx, ry):
    """Liegendes Rundfenster."""
    n = 16
    ring = lambda k, d: [w.P(u + rx * k * math.cos(i / n * TAU), y + ry * k * math.sin(i / n * TAU), d) for i in range(n + 1)]
    w.poly(G, [(u + rx * math.cos(i / n * TAU), y + ry * math.sin(i / n * TAU)) for i in range(n)], 0.03)
    w.on(GRAU).grid([ring(1.0, 0.03), ring(1.0, 0.1), ring(1.45, 0.1), ring(1.45, 0.0)], w.V(0, 0.001, 1))
    for d in (-0.33, 0, 0.33):
        w.q(WEISS, u + d * rx - 0.018, u + d * rx + 0.018, y - ry * 0.93, y + ry * 0.93, 0.04)
    for d in (-0.35, 0.35):
        w.q(WEISS, u - rx * 0.9, u + rx * 0.9, y + d * ry - 0.018, y + d * ry + 0.018, 0.04)


def gartenseite(b, w, m):
    on = b.on
    us = [m - 4.2, m, m + 4.2]
    s, r = 6.0, 1.45
    tueren = [Fein(u, 1.95, 2 * r, s - 1.95 + r, spalten=6, zeilen=8, kaempfer=0.74, bogen=True, rahmen=WEISS, voll=0.75) for u in us]
    w.flaeche(GELB, 1.7, 8.75, tueren, t=0.3, laibung=GRAU)
    w.bar(BASALT, 0, w.L, FUSS, 1.75, 0, 0.14, bottom=False)
    for u in us:
        B.saum(w, GRAU, Loch(u, 1.95, 2 * r, s - 1.95 + r, bogen=True), 0.18, 0.04)
        W.bogenband(w, STEIN, u, s, r + 0.18, r + 0.42, 0.16, n=12)
        w.bar(STEIN, u - 0.2, u + 0.2, s + r + 0.1, s + r + 0.75, 0, 0.3)
        W.muschel(w, u, s + r + 0.42, 0.24, STEIN, 0.3, n=5)
    zwickel(w, us, r + 0.52, s, 8.0, 0.6)
    saeulen = [m - 6.35, m - 2.1, m + 2.1, m + 6.35]
    for u in saeulen:
        x, _, z = w.P(u, 0, 0.36)
        h = 0.55
        b.quader(BASALT, x - h, x + h, FUSS, 1.95, z - h, z + h)
        B.toskana(b, x, z, 1.95, 8.0, 0.35, STEIN)
        w.bar(GRAU2, u - 0.45, u + 0.45, 8.0, 8.55, 0, 0.72)
    gebaelk(b, w, 0.05, w.L - 0.05, 8.35, GURT + 0.05, 0.6)
    fen = [Fein(u, 9.95, 1.75, 2.45, spalten=4, zeilen=5, kaempfer=0.7, rahmen=WEISS, fasche=(GRAU, 0.26, 0.06)) for u in us]
    w.flaeche(GELB, 8.75, 14.5, fen, t=0.22, laibung=GRAU)
    for u in us:
        oval(b, w, u, 13.45, 0.6, 0.45)
        W.bogenband(w, FELD, u, 12.7, 1.42, 1.62, 0.03, n=10, a0=0.25, a1=math.pi - 0.25)
    for u in saeulen:
        w.bar(GRAU2, u - 0.42, u + 0.42, GURT + 0.05, 9.9, 0, 0.62)
        ionisch(b, w, u, 9.9, 14.45, 0.28, 0.33, STEIN)
    gebaelk(b, w, 0.05, w.L - 0.05, 14.45, 15.12, 0.52)


# ---------------------------------------------------------------- Rundhof

def hof(b):
    on = b.on
    grad = math.radians
    breit, schmal = grad(19.5), grad(70.5 / 5)
    felder = []
    for q in range(4):
        m = q * math.pi / 2
        felder.append((m + breit / 2, m - breit / 2, q))
        for k in range(5):
            a = m - breit / 2 - k * schmal
            felder.append((a, a - schmal, None))
    s, yt = 6.15, 8.7
    boden = 1.35
    for g0, g1, achse in felder:
        w = Hofwand(on, g0, g1, R)
        r, m = 1.4 if achse is None else (1.7 if achse == 0 else 1.5), w.L / 2
        kt = s if achse is None else s + (1.4 - r)
        l = Loch(m, boden, 2 * r, kt - boden + r, art='leer', bogen=True)
        w.flaeche(GELB, boden, 8.15, [l], t=0.75, laibung=GELB)
        W.bogenband(w, GRAU, m, kt, r, r + 0.22, 0.07, n=12)
        hinten = Hofwand(on, g0, g1, RW)
        for e, (u0, u1) in ((-1, (0.0, m - r)), (1, (m + r, w.L))):
            w.bar(BASALT, u0, u1, boden, 2.05, 0, 0.05, bottom=False)
            w.bar(GRAU2, u0, u1, kt - 0.14, kt + 0.04, 0, 0.12)
            if achse is None:
                a, c = (0.0, m - r - 0.2) if e < 0 else (m + r + 0.2, w.L)
                w.q(FELD, a, c, 2.45, kt - 0.4, 0.014)  # weiße Pfeilerfelder, über die Fuge durchgehend
        n = 6
        for e in (-1, 1):  # weiße Zwickel
            rand = 0.0 if e < 0 else w.L
            pts = [(m + e * (r + 0.36) * math.cos(a), kt + (r + 0.36) * math.sin(a)) for a in (lerp(0.2, 1.05, i / n) for i in range(n + 1))]
            for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
                if achse is None:
                    w.poly(FELD, [(rand, y0), (x0, y0), (x1, y1), (rand, y1)] if e < 0 else [(x0, y0), (rand, y0), (rand, y1), (x1, y1)], 0.014)
        # Rückwand mit Fenster, Tür oder Durchgang, dazu Gewölbe und Boden
        hm = hinten.L / 2
        if achse == 0:
            for a, c in ((0, hm - 1.7), (hm + 1.7, hinten.L)):
                hinten.q(DUNKEL, a, c, boden, 8.0)
            hinten.q(DUNKEL, hm - 1.7, hm + 1.7, 7.4, 8.0)
        else:
            hinten.q(DUNKEL, 0, hm, boden, 8.0)
            hinten.q(DUNKEL, hm, hinten.L, boden, 8.0)
            if achse is None:
                hinten.q(GRAU2, hm - 0.8, hm + 0.8, 2.9, 4.6, 0.02)
                hinten.q(0x1d2126, hm - 0.62, hm + 0.62, 3.08, 4.42, 0.03)
                for d in (-0.3, 0, 0.3):
                    hinten.q(WEISS, hm + d - 0.02, hm + d + 0.02, 3.08, 4.42, 0.04)
                for d in (3.5, 3.95):
                    hinten.q(WEISS, hm - 0.62, hm + 0.62, d - 0.02, d + 0.02, 0.04)
            else:
                hinten.q(GRAU2, hm - 1.2, hm + 1.2, boden, 5.1, 0.02)
                hinten.q(0x2e241c, hm - 0.95, hm + 0.95, boden, 4.85, 0.04)
                hinten.q(G, hm - 0.8, hm + 0.8, 3.9, 4.7, 0.05)
        for i in range(2):
            a, c = w.L * i / 2, w.L * (i + 1) / 2
            ha, hc = hinten.L * i / 2, hinten.L * (i + 1) / 2
            on(0xb79f63).face([w.P(a, 8.0, -0.7), w.P(c, 8.0, -0.7), hinten.P(hc, 8.0), hinten.P(ha, 8.0)], (0, -1, 0))
            on(0x8d887c).face([w.P(a, 1.76, 0.3), w.P(c, 1.76, 0.3), hinten.P(hc, 1.76), hinten.P(ha, 1.76)], (0, 1, 0))
        on(L).ellipsoid(w.P(m, 5.6, -2.0), (0.14, 0.22, 0.14), 6, 5)
        # Gesims, Terrasse, Gitter
        B.sims(w, GRAU2, [(-0.4, yt + 0.02), (0.55, yt), (0.55, yt - 0.14), (0.38, yt - 0.26), (0.2, yt - 0.4), (0.1, yt - 0.52), (0, yt - 0.6)])
        if achse is not None:  # Säulenpaare mit verkröpftem Gebälk
            for d in (-2.62, -2.02, 2.02, 2.62) if achse else (-2.72, -2.14, 2.14, 2.72):
                x, _, z = w.P(m + d, 0, 0.4)
                b.quader(BASALT, x - 0.4, x + 0.4, boden, 2.05, z - 0.4, z + 0.4)
                B.toskana(b, x, z, 2.05, 7.4, 0.27, STEIN, n=12)
            for e in (-1, 1):
                a, c = sorted((m + e * 1.78, m + e * 2.98))
                w.bar(GRAU2, a, c, 7.4, 7.62, 0, 0.72)
                w.bar(GELB, a, c, 7.62, 8.12, 0, 0.68, bottom=False)
        pts = [w.P(w.L * k / 3, yt, 0.42) for k in range(4)]
        B.eisengitter(b, pts, 1.0, feld=0.36, posten=1.5, bogen=False)
        k = max(1, round(w.L / 0.95))
        for i in range(k):
            c = w.L * (i + 0.5) / k
            for e in (-1, 1):
                on(EISEN).tube([w.P(c + e * q, yt + v, 0.42) for q, v in ((0.02, 0.18), (0.3, 0.2), (0.36, 0.42), (0.16, 0.5), (0.06, 0.66), (0.24, 0.76))], 0.014, seg=3, caps=False)
    # Terrasse zwischen Hofrund und Flügeln
    x0, x1, z0, z1 = -21.9, 22.3, -57.5, -12.9
    rand = lambda g: min((x1 - C[0]) / math.sin(g) if math.sin(g) > 1e-6 else 1e9, (x0 - C[0]) / math.sin(g) if math.sin(g) < -1e-6 else 1e9, (z1 - C[1]) / math.cos(g) if math.cos(g) > 1e-6 else 1e9, (z0 - C[1]) / math.cos(g) if math.cos(g) < -1e-6 else 1e9)
    winkel = sorted({round(k * TAU / 48, 5) for k in range(48)} | {round(math.atan2(x - C[0], z - C[1]) % TAU, 5) for x in (x0, x1) for z in (z0, z1)})
    P = lambda g, r: (C[0] + r * math.sin(g), 8.69, C[1] + r * math.cos(g))
    for a, c in zip(winkel, winkel[1:] + [winkel[0] + TAU]):
        on(0x8f9296).face([P(a, R + 0.3), P(c, R + 0.3), P(c, rand(c)), P(a, rand(a))], (0, 1, 0))
    # Pflaster des Hofs: helle und rötliche Ringe
    farben = (HELL, ROT, HELL, 0x6b6966, ROT, HELL, ROT, 0x6b6966, HELL, ROT)
    radien = (0.0, 1.6, 3.4, 5.0, 5.35, 7.6, 9.8, 12.0, 12.35, 14.8, R + 0.1)
    for f, ra, rb in zip(farben, radien, radien[1:]):
        for k in range(32):
            a, c = k * TAU / 32, (k + 1) * TAU / 32
            q = lambda g, r: (C[0] + r * math.sin(g), 1.75, C[1] + r * math.cos(g))
            on(f if k % 4 < 2 or f == 0x6b6966 else HELL + ROT - f).face([q(a, ra), q(c, ra), q(c, rb), q(a, rb)], (0, 1, 0))


# ---------------------------------------------------------------- Aufbau

def durchfahrt(b):
    """Tonnengewölbe vom Tor bis zur Arkade, die eisernen Torflügel stehen offen."""
    on = b.on
    z0, z1 = -0.1, C[1] + RW + 0.05
    x = 0.08
    p = [(x + 1.7, 1.0)] + kurve(x, 1.7, 6.2, 1.7) + [(x - 1.7, 1.0)]
    for (a, ya), (c, yc) in zip(p, p[1:]):
        on(0xb99a55).face([(a, ya, z0), (c, yc, z0), (c, yc, z1), (a, ya, z1)], (x - (a + c) / 2, 5.0 - (ya + yc) / 2 - 0.01, 0))
    for e in (-1, 1):  # gepflasterte Streifen neben dem Weg
        s = [(-0.2, 1.6), (-5, 1.65), (-10, 1.7), (-14, 1.73), (z1 - 0.2, 1.77)]
        for (a, ya), (c, yc) in zip(s, s[1:]):
            on(HELL).face([(x + e * 0.95, ya, a), (x + e * 1.7, ya, a), (x + e * 1.7, yc, c), (x + e * 0.95, yc, c)], (0, 1, 0))
            on(HELL).face([(x + e * 0.95, ya - 0.2, a), (x + e * 0.95, ya, a), (x + e * 0.95, yc, c), (x + e * 0.95, yc - 0.2, c)], (-e, 0, 0))
    for z in (-4.5, -9.0):
        on(EISEN).tube([(x, 7.9, z), (x, 6.6, z)], 0.02, seg=4)
        W.laterne(b, x, z, 5.7, 0.8)
    for e in (-1, 1):
        for k in range(9):
            z = -0.5 - 1.55 * k / 8
            on(EISEN).tube([(x + e * 1.6, 1.5, z), (x + e * 1.6, 5.9, z)], 0.024, seg=4, caps=False)
        for y in (1.6, 3.4, 5.8):
            b.quader(EISEN, *sorted((x + e * 1.57, x + e * 1.63)), y, y + 0.07, -2.08, -0.47, True)


def terrasse(b):
    """Gartenterrasse links mit zwei Treppenläufen."""
    on = b.on
    x0, x1, za, zb = -38.6, -34.9, -42.6, -27.9
    b.quader(STEIN, x0, x1, FUSS, 1.75, za, zb)
    b.quader(GRAU2, x0 - 0.15, x1, 1.75, 1.92, za - 0.1, zb + 0.1, True)
    n = 13
    for s, z in ((1, zb), (-1, za)):
        for k in range(n):
            a, c = sorted((z + s * 0.36 * k, z + s * 0.36 * (k + 1)))
            b.quader(STEIN if k % 2 else GRAU2, x0 + 0.1, x0 + 2.4, FUSS, 1.75 - (k + 1) * 2.05 / (n + 1), a, c)
        e = z + s * 0.36 * n
        B.eisengitter(b, [(x0 + 0.05, 1.92, z), (x0 + 0.05, -0.2, e)], 0.95, feld=0.25, bogen=False)
        B.eisengitter(b, [(x0 + 2.45, 1.92, z), (x0 + 2.45, -0.2, e)], 0.95, feld=0.25, bogen=False)
        B.eisengitter(b, [(x0 + 2.45, 1.92, z), (x1, 1.92, z)], 0.95, feld=0.25, bogen=False)
    B.eisengitter(b, [(x0, 1.92, za), (x0, 1.92, zb)], 0.95, feld=0.25, bogen=False)
    w = Wand(on, (x0 - 0.01, za), (x0 - 0.01, zb))
    for u in (2.4, w.L / 2, w.L - 2.4):
        w.q(GRAU2, u - 0.85, u + 0.85, -0.35, 1.5, 0.012)
        w.q(0x24272b, u - 0.7, u + 0.7, -0.35, 1.38, 0.02)


def poppelsdorf():
    b, h = Bau(), Bau()
    on = b.on
    # Eckpavillons
    for x0, x1, z0, z1, seiten in ((-35.0, -21.75, -13.15, -0.2, (0, 3)), (22.1, 35.1, -12.85, 0.0, (0, 1)), (22.1, 35.3, -70.2, -57.0, (1, 2)), (-34.8, -21.7, -70.5, -57.3, (2, 3))):
        eckpavillon(b, x0, x1, z0, z1, seiten)
    # Mittelpavillons (erste Wand nach außen)
    mittelpavillon(b, [(-6.85, -0.1), (7.0, -0.1), (7.0, -13.05), (-6.85, -13.05)], 'tor')
    mittelpavillon(b, [(7.2, -69.55), (-6.9, -69.6), (-6.85, -57.2), (7.1, -57.1)], 'garten')
    mittelpavillon(b, [(-34.95, -42.2), (-34.95, -28.3), (-21.7, -28.2), (-21.7, -42.1)], 'garten')
    mittelpavillon(b, [(34.95, -28.2), (34.95, -41.75), (22.1, -41.8), (22.1, -28.3)], 'garten')
    # Torflügel zur Allee: ein Geschoss und Mansarddach
    for x0, x1 in ((-21.8, -6.85), (7.0, 22.1)):
        w = Wand(on, (x0, -0.75), (x1, -0.75))
        us = B.achsen(w.L, 3.75, 0.25)
        erdgeschoss(b, w, us, 0, 0, rand=0.15)
        w.flaeche(GELB, 8.6, 8.8, [])
        B.traufe(w, GRAU2, 9.32, 0, 0, 0.6, 0.75)
        gauben(b, w, us, 9.95, -0.12)
        B.mansarddach(b, SCHIEFER, BLEI, x0, x1, [(-0.13, 9.27), (-0.6, 9.75), (-1.75, 13.0), (-4.6, 14.6), (-10.0, 14.6), (-13.0, 13.35), (-13.4, 13.2)])
        innen = Wand(on, (x1, -13.05), (x0, -13.05))
        fen = [Fein(u, 10.4, 1.2, 1.7, spalten=4, zeilen=4, kaempfer=0, rahmen=WEISS, fasche=(GRAU, 0.18, 0.05)) for u in us]
        innen.flaeche(GELB, 8.5, 12.8, fen, t=0.18, laibung=GRAU)
        B.traufe(innen, GRAU2, 13.25, 0, 0, 0.45, 0.6)
    # Übrige Flügel: zwei Geschosse, Satteldach
    def fluegel(a, c, ia, ic, keller=False):
        w = Wand(on, a, c)
        us = B.achsen(w.L, 3.75, 0.25)
        erdgeschoss(b, w, us, 0, 0, rand=0.15, keller=keller)
        obergeschoss(b, w, us, 13.3, 0, 0)
        ordnung(w, 13.32, 0, 0)
        i = Wand(on, ia, ic)
        fen = [Fein(u, 9.7, 1.35, 2.3, spalten=4, zeilen=5, kaempfer=0.7, rahmen=WEISS, fasche=(GRAU, 0.2, 0.05)) for u in B.achsen(i.L, 3.75, 0.25)]
        i.flaeche(GELB, 8.5, 12.7, fen, t=0.18, laibung=GRAU)
        B.traufe(i, GRAU2, 13.3, 0, 0, 0.5, 0.65)
    first = lambda aussen, innen: [(aussen + 0.62, 13.26), (aussen + 0.1, 13.6), ((aussen + innen) / 2, 16.75), (innen - 0.1, 13.6), (innen - 0.52, 13.24)]
    for x0, x1 in ((-21.7, -6.9), (7.2, 22.1)):  # Gartenseite hinten
        fluegel((x1, -69.55), (x0, -69.6), (x0, -57.25), (x1, -57.1))
        B.mansarddach(b, SCHIEFER, BLEI, x0, x1, first(-57.2, -69.6))
    for z0, z1 in ((-57.2, -42.15), (-28.25, -13.1)):  # Botanischer Garten
        fluegel((-34.1, z0), (-34.1, z1), (-21.7, z1), (-21.7, z0), True)
        B.mansarddach(b, SCHIEFER, BLEI, z0, z1, first(34.1, 21.7), rahmen=(0.0, 0.0, math.pi / 2))
    for z0, z1 in ((-57.0, -41.8), (-28.2, -12.85)):
        fluegel((34.45, z1), (34.45, z0), (22.1, z0), (22.1, z1))
        B.mansarddach(b, SCHIEFER, BLEI, z0, z1, first(-22.1, -34.45), rahmen=(0.0, 0.0, math.pi / 2))
    for x, z in ((-23.0, -62), (23.3, -62), (-28, -16.5), (28.5, -16.5), (-28, -54.0), (28.5, -54.0)):
        B.kamin(b, x, z, 14.0, 18.6, GRAU2, 0.9, 0.9)
    durchfahrt(h)
    hof(h)
    terrasse(h)
    return W.vereint(b.t.skins, h.t.skins)
