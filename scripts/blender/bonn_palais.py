"""Palais Schaumburg (1858–1860, erweitert um 1890): weißer spätklassizistischer Bau, bis 1976 Bundeskanzleramt. Parkseite (+z) mit Terrasse,
Freitreppe, Vieleckerker und Loggia, rechts der Seitenflügel; Stadtseite (−z) mit Rundturm, Risalit und dem Vorbau samt Vordach von 1950.
Der Verlauf der Parkseite folgt dem Oberflächenmodell: Der amtliche Umriss lässt den Rücksprung vor der Loggia aus.
"""
import math

from autos import TAU, lerp
from bauwerk import Bau, Loch, Wand, lit
import bonn_barock as B
import bonn_werk as W
from bonn_barock import Fein
from bonn_villa import FUGE, KIES, REIN, WEISS, arkade, balu, gesimschen, rand

STEIN, SOCKEL, BASALT, STUFEN = 0xa19d92, 0xc9c7bf, 0x5b5a57, 0x8a6a5d
SCHIEFER, RAHMEN, EISEN, BRONZE, HECKE = lit('schiefer', 0x55585c), 0xf4f3ee, 0x1f2326, 0xb5873d, 0x33502a
FUSS, EG, GURT, OG, TRAUFE = 0.4, 3.0, 7.85, 8.55, 15.3
C = -13.45  # Mitte von Erker und Freitreppe


def f_eg(u, tief=True, br=1.35):
    y, h = (3.2, 3.5) if tief else (3.95, 2.85)
    return Fein(u, y, br, h, spalten=4, zeilen=6 if tief else 5, kaempfer=0.68, rahmen=RAHMEN, fasche=(STEIN, 0.27, 0.05))


def f_og(u, br=1.35):
    return Fein(u, OG + 0.08, br, 2.9, spalten=4, zeilen=5, kaempfer=0.66, rahmen=RAHMEN, fasche=(STEIN, 0.27, 0.05))


def mezzanin(w, us, rund=()):
    """Kleine Fenster im Fries unter dem Kranzgesims, dazwischen gerahmte Felder."""
    for u in us:
        if u in rund:
            ring = [(u + 0.34 * math.cos(k / 12 * TAU), 13.75 + 0.34 * math.sin(k / 12 * TAU)) for k in range(12)]
            w.poly('glas', ring, 0.015)
            w.on(REIN).tube([w.P(x, y, 0.02) for x, y in ring + ring[:1]], 0.07, seg=5, caps=False)
            w.q(RAHMEN, u - 0.02, u + 0.02, 13.41, 14.09, 0.025)
            w.q(RAHMEN, u - 0.34, u + 0.34, 13.73, 13.77, 0.025)
            continue
        w.q('glas', u - 0.45, u + 0.45, 13.4, 14.05, 0.015)
        for p in (u - 0.45, u - 0.03, u + 0.39):
            w.q(RAHMEN, p, p + 0.06, 13.4, 14.05, 0.03)
        for y in (13.4, 13.7, 13.99):
            w.q(RAHMEN, u - 0.45, u + 0.45, y, y + (0.03 if y == 13.7 else 0.06), 0.028)
        rand(w, u - 0.45, u + 0.45, 13.4, 14.05, 0.12, 0.06)
    at = [0.35, *[x for u in sorted(us) for x in (u - 0.85, u + 0.85)], w.L - 0.35]
    for a, c in zip(at[::2], at[1::2]):
        if c - a > 0.7:
            for p, q, e, f in ((a, c, 13.3, 13.34), (a, c, 14.1, 14.14), (a, a + 0.04, 13.3, 14.14), (c - 0.04, c, 13.3, 14.14)):
                w.q(FUGE, p, q, e, f, 0.012)


def kranz(w, kl, kr, konsolen=True):
    B.traufe(w, REIN, TRAUFE + 0.08, kl, kr, 0.72, 0.62, rinne=0x8a8f90)
    n = max(2, round(w.L / 0.62)) if konsolen and w.L > 0.9 else 0
    for k in range(n):
        u = w.L * (k + 0.5) / n
        w.prof(REIN, [(0.55, 14.86), (0.55, 14.72), (0.3, 14.62), (0.12, 14.4)], u - 0.1, u + 0.1)


def wand(w, kl, kr, eg, og, mez, rund=(), sockel=EG, fugen=True):
    """Regelwand: Quaderung, Gurt- und Sohlbankgesims, Fenster in grauem Stein, Mezzanin, Konsolgesims."""
    w.flaeche(WEISS, FUSS, TRAUFE, eg + og, t=0.24, laibung=STEIN)
    if fugen and w.L > 0.7:
        B.fugen(w, FUGE, sockel + 0.1, GURT - 0.5, [(h.u, h.w / 2 + 0.28, 99, h.y0 - 0.1, False) for h in eg], 0.58, dick=0.03)
        B.fugen(w, FUGE, OG + 0.1, 12.8, [(h.u, h.w / 2 + 0.28, 99, h.y0 - 0.1, False) for h in og], 0.7, dick=0.03)
    B.sims(w, SOCKEL, [(0, sockel + 0.02), (0.1, sockel - 0.04), (0.1, FUSS)], kl, kr)
    B.gurt(w, REIN, GURT, kl, kr, 0.18, 0.4)
    B.sims(w, REIN, [(0, OG + 0.04), (0.14, OG), (0.14, OG - 0.1), (0, OG - 0.18)], kl, kr)
    B.sims(w, REIN, [(0, 13.12), (0.12, 13.08), (0.12, 13.0), (0.05, 12.9), (0, 12.88)], kl, kr)
    for h in og:
        gesimschen(w, h.u, h.w + 0.95, h.y1 + 0.42, 0.24)
    for h in eg:
        if h.y0 > 3.5:
            w.bar(STEIN, h.u0 - 0.33, h.u1 + 0.33, h.y0 - 0.13, h.y0, 0, 0.15)
    mezzanin(w, mez, rund)
    kranz(w, kl, kr)


def drilling(w, u, y0, y1, br=0.8, ab=1.18):
    """Dreiteiliges Fenster zwischen flachen Pfeilern."""
    for e in (-1.5, -0.5, 0.5, 1.5):
        x = u + e * ab
        w.bar(REIN, x - 0.17, x + 0.17, y0 - 0.1, y1 + 0.12, 0, 0.12)
        w.bar(REIN, x - 0.22, x + 0.22, y1 + 0.02, y1 + 0.16, 0, 0.17)
    w.bar(REIN, u - 1.5 * ab - 0.24, u + 1.5 * ab + 0.24, y1 + 0.16, y1 + 0.5, 0, 0.14)
    gesimschen(w, u, 3 * ab + 0.9, y1 + 0.5, 0.28)
    return [Fein(u + e * ab, y0, br, y1 - y0, spalten=2, zeilen=5, kaempfer=0.68, rahmen=RAHMEN) for e in (-1, 0, 1)]


def loggia(b, w, kl, kr):
    """Drei offene Bogen im Obergeschoss, darunter Fenstertüren."""
    us, r, ys, tief, y0, y1 = [1.7, 4.5, 7.3], 1.1, 11.05, 2.4, 7.95, 12.6
    eg = [f_eg(u) for u in us]
    w.flaeche(WEISS, FUSS, GURT, eg, t=0.24, laibung=STEIN)
    B.fugen(w, FUGE, EG + 0.1, GURT - 0.5, [(h.u, h.w / 2 + 0.28, 99, 3, False) for h in eg], 0.58, dick=0.03)
    B.gurt(w, REIN, GURT + 0.08, kl, kr, 0.2, 0.42)
    u0, u1 = us[0] - r, us[-1] + r
    arkade(w, us, r, ys, 12.6, 0.42, WEISS)
    for a, c in ((0, u0), (u1, w.L)):
        w.q(WEISS, a, c, GURT, 12.6)
        w.on(WEISS).face([w.P(u0 if a == 0 else u1, y, o) for y, o in ((GURT, 0), (12.6, 0), (12.6, -0.42), (GURT, -0.42))], w.V(1 if a == 0 else -1, 0, 0))
        w.bar(REIN, a, c, ys - 0.18, ys, 0, 0.08)
    w.q(WEISS, 0, w.L, 12.6, TRAUFE)
    hinten = Wand(b.on, w.P(u0, 0, -tief)[::2], w.P(u1, 0, -tief)[::2])
    fen = [f_og(u - u0, 1.15) for u in us]
    hinten.flaeche(0xe9e6dd, y0, y1, fen, t=0.15, laibung=STEIN)
    for u, e in ((u0, 1), (u1, -1)):
        w.on(0xe9e6dd).face([w.P(u, y0, -0.4), w.P(u, y0, -tief), w.P(u, y1, -tief), w.P(u, y1, -0.4)], w.V(e, 0, 0))
    w.on(0xe2dfd6).face([w.P(u0, y1, 0), w.P(u1, y1, 0), w.P(u1, y1, -tief), w.P(u0, y1, -tief)], (0, -1, 0))
    w.on(KIES).face([w.P(u0, y0, 0), w.P(u1, y0, 0), w.P(u1, y0, -tief), w.P(u0, y0, -tief)], (0, 1, 0))
    for p, q in zip(us, us[1:]):
        x, _, z = w.P((p + q) / 2, 0, -0.21)
        b.quader(REIN, x - 0.3, x + 0.3, y0, 8.8, z - 0.24, z + 0.24)
        B.toskana(b, x, z, 8.8, ys, 0.23, REIN)
        b.quader(REIN, x - 0.3, x + 0.3, ys - 0.02, ys + 0.12, z - 0.26, z + 0.26, True)
    for u in us:
        W.baluster(b, w, u - r + (0 if u == us[0] else -0.02), u + r, y0, 0.86, REIN, -0.2, 7, 0.085, 0.24, 6)
        w.bar(REIN, u - 0.14, u + 0.14, ys + r - 0.04, ys + r + 0.32, 0, 0.12)
    B.sims(w, REIN, [(0, 13.12), (0.12, 13.08), (0.12, 13.0), (0.05, 12.9), (0, 12.88)], kl, kr)
    mezzanin(w, us)
    kranz(w, kl, kr)


def risalit(b, w, kl, kr):
    """Mitte der Stadtseite: Rundbogenfenster zwischen Pilastern, unten die Tür zur Freitreppe."""
    m = w.L / 2
    tuer = Fein(m, EG + 0.05, 1.45, 3.75, spalten=4, zeilen=6, kaempfer=0.76, bogen=True, rahmen=RAHMEN, voll=0.8)
    eg = [Fein(m - 2.13, 3.95, 0.95, 2.5, spalten=2, zeilen=5, kaempfer=0.8, bogen=True, rahmen=RAHMEN), tuer, Fein(m + 2.13, 3.95, 0.95, 2.5, spalten=2, zeilen=5, kaempfer=0.8, bogen=True, rahmen=RAHMEN)]
    og = [Fein(m + e * 2.13, OG + 0.08, br, h, spalten=n, zeilen=5, kaempfer=0.76, bogen=True, rahmen=RAHMEN) for e, br, h, n in ((-1, 0.95, 2.85, 2), (0, 1.45, 3.2, 4), (1, 0.95, 2.85, 2))]
    w.flaeche(WEISS, FUSS, TRAUFE, eg + og, t=0.24, laibung=REIN)
    for h in eg + og:
        W.bogenband(w, REIN, h.u, h.y1 - h.w / 2, h.w / 2, h.w / 2 + 0.13, 0.05, n=9)
    for y0, y1 in ((EG + 0.05, GURT - 0.45), (OG + 0.02, 12.2)):
        for u in (0.28, m - 1.2, m + 1.2, w.L - 0.28):
            w.bar(REIN, u - 0.25, u + 0.25, y0, y0 + 0.4, 0, 0.16, bottom=False)
            w.bar(REIN, u - 0.2, u + 0.2, y0 + 0.4, y1, 0, 0.11, top=False, bottom=False)
            w.bar(REIN, u - 0.26, u + 0.26, y1 - 0.02, y1 + 0.16, 0, 0.18)
    B.gurt(w, REIN, 12.85, kl, kr, 0.3, 0.55)
    B.sims(w, SOCKEL, [(0, EG + 0.02), (0.1, EG - 0.04), (0.1, FUSS)], kl, kr)
    B.gurt(w, REIN, GURT, kl, kr, 0.24, 0.44)
    B.sims(w, REIN, [(0, OG + 0.04), (0.2, OG), (0.2, OG - 0.12), (0, OG - 0.2)], kl, kr)
    mezzanin(w, [m - 2.1, m, m + 2.1])
    kranz(w, kl, kr)


def erker(b, ring, top, mat_fuss=FUSS):
    """Zweigeschossiger Vieleckerker mit einem Fenster je Seite."""
    for w, kl, kr in B.kette(b.on, ring, False, (0, 0)):
        gross = w.L > 1.7
        eg, og = ([f_eg(w.L / 2, True, 1.2)], [f_og(w.L / 2, 1.2)]) if gross else ([], [])
        w.flaeche(WEISS, mat_fuss, top, eg + og, t=0.2, laibung=STEIN)
        B.gurt(w, REIN, GURT, kl, kr, 0.18, 0.4)
        B.sims(w, REIN, [(0, OG + 0.04), (0.14, OG), (0.14, OG - 0.1), (0, OG - 0.18)], kl, kr)
        B.traufe(w, REIN, top + 0.06, kl, kr, 0.45, 0.7, rinne=0x8a8f90)
        for h in og:
            gesimschen(w, h.u, h.w + 0.8, h.y1 + 0.3, 0.2)
    W.deckel(b.on, 0x8d9294, ring, top + 0.05)


# ---------------------------------------------------------------- Dächer, Turm

def walm(on, x0, x1, z0, z1, h, l0, l1, y=TRAUFE + 0.12):
    """Walmdach mit First entlang x; `l0`, `l1` = Länge der Walme (0 = offen)."""
    m, a, c = (z0 + z1) / 2, x0 + l0, x1 - l1
    for z, s in ((z1, 1), (z0, -1)):
        on(SCHIEFER).face([(x0, y, z), (x1, y, z), (c, y + h, m), (a, y + h, m)], (0, 1, s * 0.4))
    for x, e, l, s in ((x0, a, l0, -1), (x1, c, l1, 1)):
        if l:
            on(SCHIEFER).face([(x, y, z0), (x, y, z1), (e, y + h, m)], (s * 0.4, 1, 0))
            for z in (z0, z1):
                on(0x6c7073).tube([(x, y + 0.02, z), (e, y + h + 0.02, m)], 0.07, seg=4, caps=False)
    on(0x6c7073).tube([(a, y + h + 0.03, m), (c, y + h + 0.03, m)], 0.08, seg=4)


def daecher(b):
    on, u = b.on, 0.6
    walm(on, -24 - u, -2.6 + u, -20.2 - u, -3.3 + u, 3.65, 9.0, 9.0)
    walm(on, -7.6, 27.8 + u, -14.3 - u, -3.4 + u, 2.3, 0, 6.0)
    quer = lambda mat: Dreh(on(mat))
    walm(quer, -8.8, 14.9 + u, 13.7 - u, 23.6 + u, 2.25, 0, 5.4)  # Seitenflügel, First entlang z
    walm(quer, -8.0, 0.4 + u, 6.5 - u, 13.7 + 2 * u, 1.75, 0, 4.0)
    for x, z, y1 in ((-19.5, -8.0, 19.4), (-7.0, -15.0, 19.2), (9.0, -11.5, 18.4), (22.5, -6.5, 18.3), (18.6, 6.0, 18.9)):
        B.kamin(b, x, z, 15.6, y1, REIN, 1.2, 0.7)
    W.fahne(b, 4.6, -6.0, 8.0, [0x1a1a1a, 0xb01f24, 0xd9a520], 16.4, 1.5, 2.5, 0.5, quer=True)


class Dreh:
    """Vertauscht x und z, damit ein Dach entlang z laufen kann."""

    def __init__(self, s):
        self.s = s

    def face(self, p, n):
        self.s.face([(z, y, x) for x, y, z in p], (n[2], n[1], n[0]))

    def tube(self, p, *a, **k):
        self.s.tube([(z, y, x) for x, y, z in p], *a, **k)


def turm(b):
    x, z, r, on = -1.1, -15.45, 1.8, b.on
    b.dreh(WEISS, x, z, [(r + 0.08, FUSS), (r + 0.08, EG), (r, EG + 0.03), (r, 15.0)], 24, False)
    for y, d in ((GURT, 0.14), (OG, 0.1), (13.1, 0.1)):
        b.dreh(REIN, x, z, [(r, y - 0.3), (r + d, y - 0.12), (r + d, y - 0.02), (r, y + 0.02)], 24, False)
    b.dreh(REIN, x, z, [(r, 14.6), (r + 0.15, 14.75), (r + 0.45, 15.1), (r + 0.5, 15.35), (r + 0.1, 15.45), (r - 0.05, 15.5)], 24, False)
    q = r - 0.1
    b.dreh(WEISS, x, z, [(q, 15.4), (q, 18.55)], 24, False)
    b.dreh(REIN, x, z, [(q + 0.02, 16.5), (q + 0.12, 16.56), (q + 0.12, 16.66), (q + 0.02, 16.7)], 24, False)
    b.dreh(REIN, x, z, [(q, 18.35), (q + 0.1, 18.45), (q + 0.3, 18.7), (q + 0.32, 18.85), (q + 0.05, 18.92)], 24, False)
    for k in range(8):  # Rundbogenfenster der Laterne, darunter Schmuckfelder
        a = k / 8 * TAU + 0.2
        w = Wand(on, *[(x + math.cos(t) * (q * 0.985), z + math.sin(t) * (q * 0.985)) for t in (a + 0.27, a - 0.27)][::-1])
        m = w.L / 2
        h = Loch(m, 16.75, 0.72, 1.5, bogen=True)
        w.poly('glas', h.umriss(), 0.06)
        for dx in (-0.36, -0.02, 0.32):
            w.q(RAHMEN, m + dx, m + dx + 0.04, 16.75, 18.0, 0.07)
        for y in (17.05, 17.4, 17.75):
            w.q(RAHMEN, m - 0.36, m + 0.36, y - 0.015, y + 0.015, 0.07)
        W.bogenband(w, REIN, m, h.y1 - 0.36, 0.36, 0.46, 0.1, n=8)
        if k % 2 == 0:
            on(REIN).tube([w.P(m + 0.28 * math.cos(t), 15.98 + 0.28 * math.sin(t), 0.06) for t in (i / 14 * TAU for i in range(15))], 0.035, seg=4, caps=False)
    kuppel = [(1.78 * math.cos(t), 18.9 + 1.55 * math.sin(t)) for t in (math.pi / 2 * i / 9 for i in range(8))]
    b.dreh(SCHIEFER, x, z, kuppel + [(0.5, 20.45), (0.44, 20.6), (0.32, 21.0), (0.2, 21.9), (0.1, 23.0), (0.05, 23.5)], 20, False)
    b.dreh(0x6c7073, x, z, [(0.42, 20.42), (0.56, 20.5), (0.42, 20.6)], 16, False)
    on(EISEN).ellipsoid((x, 23.6, z), (0.2, 0.2, 0.2), 9, 7)
    on(EISEN).tube([(x, 23.5, z), (x, 25.0, z)], 0.03, seg=5)
    on(EISEN).face([(x, 24.4, z), (x + 0.75, 24.45, z), (x + 0.75, 24.75, z), (x, 24.7, z)], (0, 0, 1))
    on(EISEN).face([(x, 24.4, z), (x + 0.75, 24.45, z), (x + 0.75, 24.75, z), (x, 24.7, z)], (0, 0, -1))
    for a, y in ((-1.9, 5.0), (-1.25, 9.6), (-1.9, 12.0)):  # kleine Turmfenster
        w = Wand(on, *[(x + math.cos(t) * r * 0.99, z + math.sin(t) * r * 0.99) for t in (a - 0.2, a + 0.2)])
        w.q('glas', 0.05, w.L - 0.05, y, y + 1.0, 0.06)
        rand(w, 0.05, w.L - 0.05, y, y + 1.0, 0.1, 0.1)
        w.q(RAHMEN, w.L / 2 - 0.02, w.L / 2 + 0.02, y, y + 1.0, 0.075)


# ---------------------------------------------------------------- Vorbau, Terrasse, Garten

def vorbau(b):
    """Vorbau von 1950 mit Bronzetür und Vordach auf zwei Stützen."""
    on = b.on
    x0, x1, z0, z1, top = 13.9, 19.5, -14.3, -18.6, 7.55
    ring = [(x1, z0), (x1, z1), (x0, z1), (x0, z0)]
    for i, (w, kl, kr) in enumerate(B.kette(on, ring, False, (0, 0))):
        m = w.L / 2
        if i == 1:
            h = Loch(m, 2.25, 3.0, 4.0, art='leer')
            w.flaeche(WEISS, FUSS, top, [h], t=0.35, laibung=REIN)
            w.q('halle', h.u0, h.u1, h.y0, h.y1, -0.35)
            for u in (h.u0 + 0.04, m - 0.95, m, m + 0.95, h.u1 - 0.04):
                w.bar(BRONZE, u - 0.045, u + 0.045, h.y0, h.y1, -0.34, -0.24, top=False, bottom=False)
            for y in (h.y0 + 0.05, h.y0 + 1.0, h.y0 + 3.1, h.y1 - 0.04):
                w.bar(BRONZE, h.u0, h.u1, y - 0.045, y + 0.045, -0.34, -0.25, ends=False)
            for k in range(1, 12):
                w.q(BRONZE, h.u0 + 0.25 * k - 0.01, h.u0 + 0.25 * k + 0.01, h.y0, h.y1, -0.335)
            for k in range(1, 8):
                w.q(BRONZE, h.u0, h.u1, h.y0 + 0.45 * k - 0.01, h.y0 + 0.45 * k + 0.01, -0.335)
            pil = (0.32, 0.82, w.L - 0.82, w.L - 0.32)
        else:
            h = Fein(m, 2.75, 2.3, 4.0, spalten=6, zeilen=9, kaempfer=0.72, rahmen=RAHMEN)
            w.flaeche(WEISS, FUSS, top, [h], t=0.25, laibung=REIN)
            pil = (0.4, w.L - 0.4)
        for u in pil:
            w.bar(REIN, u - 0.22, u + 0.22, 2.7, 6.45, 0, 0.14, top=False)
            w.bar(REIN, u - 0.28, u + 0.28, 6.45, 6.62, 0, 0.2)
        B.sims(w, STEIN, [(0, 2.72), (0.16, 2.68), (0.16, FUSS)], kl, kr)
        B.sims(w, REIN, [(0, 6.8), (0.08, 6.77), (0.08, 6.66), (0, 6.64)], kl, kr)
        n = max(3, round(w.L / 0.85))
        for k in range(n):  # Fries mit Rundscheiben und Dreischlitz
            u = w.L * (k + 0.5) / n
            on(REIN).ellipsoid(w.P(u, 7.05, 0.02), (0.15, 0.15, 0.05) if i == 1 else (0.05, 0.15, 0.15), 9, 5)
            for q in (-0.09, 0, 0.09):
                w.bar(REIN, w.L * (k + 1) / n - 0.03 + q, w.L * (k + 1) / n + 0.03 + q, 6.85, 7.25, 0, 0.05) if k < n - 1 else None
        B.traufe(w, REIN, top + 0.05, kl, kr, 0.42, 0.42, rinne=REIN)
        if i == 1:
            for e in (0, 1):
                W.baluster(b, w, *((0.3, m - 0.45) if e == 0 else (m + 0.45, w.L - 0.3)), top + 0.05, 0.85, REIN, -0.12, 6, 0.085, 0.24, 6)
            w.bar(REIN, m - 0.45, m + 0.45, top + 0.05, top + 0.95, -0.24, 0, back=True)
            adler(b, w, m, top + 0.55)
            for u in (0.15, w.L - 0.15):
                w.bar(REIN, u - 0.15, u + 0.15, top + 0.05, top + 0.98, -0.3, 0, back=True)
        else:
            w.bar(REIN, 0, w.L, top + 0.05, top + 0.92, -0.24, 0, back=True)
    on(KIES).face([(x0, top + 0.06, z0), (x1, top + 0.06, z0), (x1, top + 0.06, z1), (x0, top + 0.06, z1)], (0, 1, 0))
    # Vordach
    cx, y, za, ze = (x0 + x1) / 2, 6.25, z1 + 0.0, -25.6
    r = [(cx - 2.9, za), (cx + 2.9, za), (cx + 2.9, ze + 0.9), (cx + 2.63, ze + 0.27), (cx + 2.0, ze), (cx - 2.0, ze), (cx - 2.63, ze + 0.27), (cx - 2.9, ze + 0.9)]
    for p, q in zip(r[1:], r[2:] + r[:1]):
        on(REIN).face([(p[0], y, p[1]), (q[0], y, q[1]), (q[0], y + 0.42, q[1]), (p[0], y + 0.42, p[1])], ((p[0] + q[0]) / 2 - cx, 0, (p[1] + q[1]) / 2 - (za + ze) / 2))
    on(0x9a9f9f).face([(x, y + 0.42, z) for x, z in r], (0, 1, 0))
    on(REIN).face([(x, y, z) for x, z in r], (0, -1, 0))
    on('licht').face([(cx - 2.1, y - 0.01, za - 0.7), (cx + 2.1, y - 0.01, za - 0.7), (cx + 2.1, y - 0.01, ze + 1.4), (cx - 2.1, y - 0.01, ze + 1.4)], (0, -1, 0))
    for k in range(9):
        x = cx - 2.1 + 4.2 * k / 8
        b.quader(REIN, x - 0.025, x + 0.025, y - 0.05, y - 0.005, ze + 1.4, za - 0.7, True)
    for k in range(10):
        z = lerp(ze + 1.4, za - 0.7, k / 9)
        b.quader(REIN, cx - 2.1, cx + 2.1, y - 0.05, y - 0.005, z - 0.025, z + 0.025, True)
    for x in (cx - 2.1, cx + 2.1):
        b.dreh(BRONZE, x, ze + 0.75, [(0.15, 1.9), (0.13, y - 0.05)], 14, False)
        b.dreh(REIN, x, ze + 0.75, [(0.2, y - 0.14), (0.24, y)], 12, False)
    b.quader(BASALT, cx - 3.2, cx + 3.2, FUSS, 2.2, z1 - 1.9, z1 + 0.3)
    b.quader(BASALT, cx - 2.9, cx + 2.9, FUSS, 2.08, ze + 0.2, ze + 1.4)
    b.quader(BASALT, cx - 3.4, cx + 3.4, FUSS, 2.02, ze + 1.4, z1 - 1.9)


def adler(b, w, u, y):
    """Bundesadler als Relief auf der Brüstung."""
    s = w.on(0x8c867a)
    s.ellipsoid(w.P(u, y + 0.05, 0.1), (0.26, 0.42, 0.14), 9, 7)
    s.ellipsoid(w.P(u, y + 0.52, 0.12), (0.12, 0.14, 0.12), 7, 5)
    s.tube([w.P(u - 0.08, y + 0.52, 0.14), w.P(u - 0.24, y + 0.5, 0.16)], 0.045, seg=4)
    for e in (-1, 1):
        for k in range(5):
            s.tube([w.P(u + e * 0.18, y + 0.32 - 0.05 * k, 0.08), w.P(u + e * (0.55 - 0.03 * k), y + 0.45 - 0.17 * k, 0.05), w.P(u + e * (0.52 - 0.05 * k), y + 0.22 - 0.19 * k, 0.04)], 0.06, seg=4)
        s.tube([w.P(u + e * 0.1, y - 0.3, 0.1), w.P(u + e * 0.24, y - 0.5, 0.12)], 0.05, seg=4)


def topf(b, x, z, y):
    """Blumenschale mit Geranien."""
    b.dreh(REIN, x, z, [(0.12, y), (0.1, y + 0.08), (0.3, y + 0.3), (0.38, y + 0.42), (0.34, y + 0.42)], 10)
    b.on(0x3f6a34).ellipsoid((x, y + 0.52, z), (0.48, 0.26, 0.48), 9, 6)
    for k in range(9):
        a = k * 2.4
        q = 0.16 + 0.26 * (k % 3) / 2
        b.on(0xc4262b).ellipsoid((x + q * math.cos(a), y + 0.74 - q * 0.45, z + q * math.sin(a)), (0.13, 0.1, 0.13), 6, 4)


def terrasse(b):
    on = b.on
    rund = lambda m, s: [(m + s * 2.5 * math.sin(t), 1.0 + 2.65 * math.cos(t)) for t in (math.pi / 2 * k / 5 for k in range(6))]
    l, r = rund(-19.6, -1)[::-1], rund(-6.4, 1)
    linie = [(-24.0, 1.0), *l, *r, (-2.7, 1.0), (-2.7, -0.4), (6.45, -0.4)]
    W.deckel(on, KIES, [(-24.0, -3.4), *linie, (6.45, -3.6)], EG)
    t0, t1 = C - 3.3, C + 3.3
    for i, (p, q) in enumerate(zip(linie, linie[1:])):
        w = Wand(on, p, q)
        w.bar(WEISS, 0, w.L, FUSS, EG - 0.12, -0.2, 0, ends=False, bottom=False)
        w.bar(SOCKEL, 0, w.L, FUSS, 1.75, 0, 0.07, bottom=False, ends=False)
        B.sims(w, REIN, [(-0.2, EG + 0.02), (0.12, EG), (0.12, EG - 0.12), (0, EG - 0.18)])
        if w.L > 12:
            for a, c in ((0, t0 - p[0]), (t1 - p[0], w.L)):
                balu(b, w, EG, 0.85, 2.0, 0.0, a, c)
            for u in (t0 - p[0] - 0.12, t1 - p[0] + 0.12):
                topf(b, p[0] + u, p[1] - 0.13, EG + 0.92)
        elif w.L < 1.2:
            W.baluster(b, w, 0, w.L, EG, 0.85, REIN, -0.14, 2, 0.075, 0.2, 5)
        else:
            balu(b, w, EG, 0.85, 1.9, 0.0)
    for x, z in ((-21.9, 1.15), (-4.1, 1.15), (1.8, -0.55), (6.0, -0.55)):
        topf(b, x, z, EG + 0.92)
    # Freitreppe: elf Stufen aus Basalt, nach unten breiter
    n = 11
    for k in range(n):
        y, br = lerp(EG, 1.3, (k + 1) / (n + 1)), 3.3 + 0.24 * (k + 1)
        b.quader(BASALT, C - br, C + br, FUSS, y, 3.5, 3.75 + 0.36 * (k + 1))
        b.quader(0x747370, C - br - 0.01, C + br + 0.01, y - 0.05, y + 0.005, 3.74 + 0.36 * k, 3.77 + 0.36 * (k + 1))
    # Hecken und Laternen am Fuß
    for x0, x1, z0, z1, h in ((-24.4, -20.4, 4.0, 5.1, 2.5), (-19.8, C - 6.3, 4.4, 5.4, 2.5), (C + 6.3, -2.2, 4.4, 5.4, 2.5), (-1.8, 6.2, 0.2, 1.2, 2.5), (6.8, 12.6, 1.2, 2.2, 2.5), (12.2, 13.2, 3.0, 14.6, 2.5)):
        b.quader(HECKE, x0, x1, FUSS, h, z0, z1)
    for x, z in ((-20.2, 8.6), (-5.0, 7.6), (5.2, 3.2), (11.2, 15.5)):
        b.dreh(EISEN, x, z, [(0.16, FUSS), (0.16, 1.9), (0.07, 2.1), (0.05, 4.3)], 8, False)
        W.laterne(b, x, z, 4.25, 0.9)


def treppe(b):
    """Stufen vor der Tür der Stadtseite."""
    m = -13.35
    for k in range(7):
        y, br = lerp(EG, 1.75, k / 7), 2.6 + 0.3 * k
        b.quader(STUFEN, m - br, m + br, FUSS, y, -20.9 - 0.34 * (k + 1), -20.3)


# ---------------------------------------------------------------- Haus

def schaumburg():
    b = Bau()
    on = b.on
    ring = [(-24.0, -3.3), (-2.7, -3.3), (-2.7, -3.55), (6.5, -3.55), (6.5, 0.4), (13.7, 0.4), (13.7, 14.9), (23.6, 14.9), (23.6, -0.3), (27.8, -0.3), (27.8, -14.3),
            (-2.6, -14.3), (-2.6, -20.1), (-10.0, -20.1), (-10.0, -20.45), (-16.7, -20.45), (-16.7, -20.1), (-24.0, -20.1)]
    for i, (w, kl, kr) in enumerate(B.kette(on, ring, True)):
        if i == 0:
            us = [2.4, 5.35, 15.5, 19.1]
            wand(w, kl, kr, [f_eg(u) for u in us], [f_og(u) for u in us], [2.4, 5.35, 8.6, 10.55, 12.5, 15.5, 19.1])
        elif i == 2:
            loggia(b, w, kl, kr)
        elif i == 3:
            wand(w, kl, kr, [f_eg(1.95)], [f_og(1.95)], [1.95])
        elif i == 4:
            m = w.L / 2
            wand(w, kl, kr, drilling(w, m, 3.3, 6.35), drilling(w, m, OG + 0.08, 11.45), [m - 1.9, m + 1.9])
        elif i == 5:
            us = [1.75, 4.55, 7.35, 10.15, 12.95]
            wand(w, kl, kr, [f_eg(u, False) for u in us], [f_og(u) for u in us], us)
        elif i == 6:
            m = w.L / 2
            wand(w, kl, kr, [f_eg(m, False)], [f_og(m)], [m - 2.8, m, m + 2.8])
        elif i in (7, 9):
            us = B.achsen(w.L, 2.9, 0.4) if i == 7 else B.achsen(w.L, 3.2, 0.5)
            wand(w, kl, kr, [f_eg(u, False) for u in us], [f_og(u) for u in us], us)
        elif i == 10:  # Stadtseite, langer Teil: Vorbau in der Mitte, Turm am rechten Ende
            X = lambda x: 27.8 - x
            us, m = [X(x) for x in (25.6, 22.4, 10.9, 7.9, 4.9, 2.1)], X(16.7)
            wand(w, kl, kr, [f_eg(u, False) for u in us], [f_og(u) for u in us] + drilling(w, m, OG + 0.08, 11.45), us + [m - 1.3, m + 1.3])
        elif i in (12, 16):
            us = [2.4, 5.3] if i == 12 else [2.0, 5.0]
            wand(w, kl, kr, [f_eg(u, False) for u in us], [f_og(u) for u in us], us, us)
        elif i == 14:
            risalit(b, w, kl, kr)
        elif i == 17:
            us = [2.4, 14.5]
            wand(w, kl, kr, [f_eg(u, False) for u in us], [f_og(u) for u in us], [2.4, 6.4, 8.6, 10.8, 14.5])
        else:
            wand(w, kl, kr, [], [], [w.L - 1.8] if i == 11 else [])
    return b


def palais():
    b = schaumburg()
    erker(b, [(-16.8, -3.3), (-16.8, -2.3), (-14.95, -0.35), (-11.95, -0.35), (-10.1, -2.3), (-10.1, -3.3)], 13.0)
    erker(b, [(-24.0, -14.1), (-25.9, -14.1), (-27.6, -12.5), (-27.6, -10.6), (-25.9, -8.9), (-24.0, -8.9)], 12.6)
    b.dreh(WEISS, 24.7, 1.3, [(1.95, FUSS), (1.95, 13.9)], 20, False)  # Treppenturm im Winkel
    b.dreh(REIN, 24.7, 1.3, [(1.95, 13.6), (2.25, 13.95), (2.25, 14.1), (1.9, 14.15)], 20, False)
    b.dreh(SCHIEFER, 24.7, 1.3, [(2.2, 14.1), (0.05, 15.3)], 20, False)
    daecher(b)
    turm(b)
    vorbau(b)
    terrasse(b)
    treppe(b)
    return b.t.skins
