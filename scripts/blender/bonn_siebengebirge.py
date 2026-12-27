"""Königswinter und Siebengebirge aus dem Baukasten `bonn_amt.py` → `src/bonn/siebengebirge.bin`. Aufruf:
blender -b --factory-startup -P scripts/blender/bonn_siebengebirge.py (Probe: NUR=<Modell,…> BONN_OUT=<Datei>)"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W
from autos import TAU
from bauwerk import DARK, G, Bau, Wand
from bonn_amt import Amt, kreuz
from bonn_beuel import chorschluss, dachtechnik, rundfenster, rundturm, zinnen
from bonn_godesberg import balkon, fachwerk, gelaender
from bonn_kirchen import dachreiter, portal
from bonn_sued import freitreppe, ringe, schrift_an

WEISS, EISEN, FLACH = 0xecebe5, 0x4a4f52, 0x8d8f8c


def mansard(a, ring, y, h, ein, dach, kappe, marke='mansard', oben=0.0):
    """Mansarddach über einem beliebigen Umriss: steile Fläche, darüber flacher Teil (`oben`: Anstieg zur Mitte)"""
    r = W.links(ring)
    q = W.einzug(r, ein)
    for i in range(len(r)):
        j = (i + 1) % len(r)
        a.dachflaeche((r[i][0], y, r[i][1]), (r[j][0], y, r[j][1]), (q[j][0], y + h, q[j][1]), (q[i][0], y + h, q[i][1]), marke=marke)
    W.deckel(a.on, kappe, q, y + h + 0.13)
    if oben:
        m = [sum(p[i] for p in q) / len(q) for i in (0, 1)]
        for i in range(len(q)):
            j = (i + 1) % len(q)
            a.on(kappe).face([(q[i][0], y + h + 0.13, q[i][1]), (q[j][0], y + h + 0.13, q[j][1]), (m[0], y + h + oben, m[1])], (0, 1, 0))
    return q


def traufe(d):
    """Länge der tiefsten Kante einer Dachfläche"""
    r = d.ring
    return max((math.dist(p, q) for p, q in zip(r, r[1:] + r[:1]) if max(p[1], q[1]) < d.y0 + 0.4), default=0)


def mauer(b, p, q, y0, y1, dick, mat, deckel, zinne=0.0, o=0.12):
    """Freistehende Mauer mit Abdeckung, wahlweise mit Zinnen"""
    w = Wand(b.on, p, q)
    w.bar(mat, 0, w.L, y0, y1, -dick, 0, back=True, bottom=False)
    w.bar(deckel, -o, w.L + o, y1, y1 + 0.18, -dick - o, o, back=True)
    if zinne:
        zinnen(w, 0, w.L, y1 + 0.18, mat, 0.9, zinne, -dick, 0.02)
    return w


# ---------------------------------------------------------------- Drachenfels

TRACHYT = ('stein#8e897c', 'stein#9b9687', 'stein#7e7a6e', 'stein#a39b88', 'stein#89806e')


def blockwerk(b, p, q, dick, y0, oben, loch=(), hoch=0.6, saat=1):
    """Ruinenmauer aus einzelnen Quadern: `oben(u)` = Mauerkrone, `loch` = [(u0, u1, y0, y1)]; an Krone und Enden brechen Steine aus"""
    w, z = Wand(b.on, p, q), random.Random(saat)
    n, k = int((max(oben(w.L * i / 40) for i in range(41)) - y0) / hoch) + 1, 0
    for i in range(n):
        y, u = y0 + hoch * i, -z.random() * 0.9
        while u < w.L:
            l = 0.75 + z.random() * 0.75
            teile = [(max(0, u), min(w.L, u + l))]
            u += l
            for a, c, e, f in loch:
                if y + hoch > e + 0.1 and y < f - 0.1:
                    teile = [t for s in teile for t in ((s[0], min(s[1], a)), (max(s[0], c), s[1])) if t[1] - t[0] > 0.08]
            for s, t in teile:
                if y + hoch * 0.6 > oben((s + t) / 2):
                    continue
                d = z.random() * 0.1
                w.bar(TRACHYT[int(z.random() * 5)], s, t, y, y + hoch, -dick - z.random() * 0.12, d, back=True, bottom=False, top=y + hoch * 1.7 > min(oben(max(0, s - 1)), oben(min(w.L, t + 1))) or any(abs(y + hoch - e) < 0.7 for _, _, e, _ in loch), ends=True)
    return w


def linie(*p):
    def f(u):
        for (a, y), (c, z) in zip(p, p[1:]):
            if u <= c:
                return y + (z - y) * max(0, u - a) / (c - a)
        return p[-1][1]
    return f


def ruine():
    b = Bau()
    zacke = lambda f, von, bis: lambda u: f(u) - (0.75 if von < u < bis and int(u / 0.95) % 2 else 0)
    Wp, N, E, S = (-4.85, 0.0), (-3.96, -8.72), (6.7, -7.46), (4.83, -2.1)
    # Bergfried: Rheinseite (NW), Feldseite (NO) und der abgebrochene Rest der Südostwand
    blockwerk(b, N, Wp, 2.1, -3, zacke(linie((0, 21.9), (4.6, 21.6), (5.0, 19.7), (7.0, 19.0), (8.77, 16.8)), 0, 4.8), [(3.4, 4.5, 15.6, 17.4), (3.6, 4.3, 9.6, 11.4)], saat=3)
    blockwerk(b, E, N, 2.0, -3, zacke(linie((0, 20.4), (3.2, 19.2), (6.5, 19.6), (8.0, 21.2), (10.74, 21.9)), 0, 11), [(4.7, 6.3, 14.9, 17.0), (5.0, 5.7, 8.8, 10.4), (5.0, 6.4, 3.4, 5.6)], saat=5)
    blockwerk(b, S, E, 2.0, -3, linie((0, 13.0), (1.2, 15.2), (2.6, 17.9), (4.2, 20.0), (5.7, 20.6)), saat=8)
    blockwerk(b, Wp, (-0.6, -0.4), 1.8, -4, linie((0, 9.5), (1.0, 7.6), (2.4, 5.4), (4.3, 3.6)), saat=13)
    blockwerk(b, (0.2, -0.5), S, 1.4, -4, linie((0, 3.4), (2.4, 4.2), (4.9, 5.6)), saat=17)
    b.on('stein#7d7768').face([(-4.6, 3.8, -0.4), (4.6, 3.8, -1.6), (6.4, 3.8, -7.2), (-3.7, 3.8, -8.4)], (0, 1, 0))
    # Reste der Ringmauer am Abbruch zum Rhein
    blockwerk(b, (-19.2, 0.6), (-16.6, 0.2), 1.8, -5, linie((0, 6.2), (1.0, 8.3), (2.6, 7.4)), saat=21)
    blockwerk(b, (-19.6, -4.4), (-16.8, -5.0), 1.5, -4, linie((0, 7.4), (1.6, 8.6), (2.9, 5.0)), saat=23)
    blockwerk(b, (-11.8, -11.0), (-8.0, -11.6), 1.2, -4, linie((0, 3.2), (2.0, 6.0), (3.8, 4.6)), saat=29)
    for x, z in ((-3.4, -7.9), (-0.4, -7.6), (5.2, -6.6)):
        b.on(0x6a6f72).tube([(x, 19, z), (x, 24.2, z)], 0.035, seg=4)
    # Aussichtsplatz am Fuß mit Geländer
    P = [(-2.4, 6.6, 4.4), (3.2, 6.6, 4.4)]
    return b.t.skins


def plateau():
    PU, ST, DA, LA = 'stoff#d9d3c4', 'stein#9a9180', 'schiefer#5b5e60', 0x46603f
    WE, AN, GL = 0xeae9e4, 0x3a3f42, 'spiegel#7f97a0'
    a = Amt('Drachenfels-Plateau')
    b = a.b
    z = random.Random(4)

    def regel(f):
        L, h = f.L, f.haus['base']
        if f.haus['eave'] > 8:
            f.mat = PU
            if f.y0 > 8 or f.eck < 5:
                return
            f.sockel(ST, 3.9, 0.12)
            if L > 1.4 and L < 20:
                f.reihe('r', 4.3, 1.5, 2.3, schritt=2.9, cols=2, rows=(0.7,), rahmen=0x4b4038, gewaende=(ST, 0.22, 0.05), t=0.25)
                f.reihe('r', 8.0, 1.2, 1.5, schritt=2.9, cols=2, rows=(0.5,), rahmen=WEISS, laden=LA, bank=ST, t=0.2)
            elif L < 1.4:
                f.offen('r', L / 2, 5.0, 0.7, 1.3, cols=1, rows=(), rahmen=WEISS, gewaende=(ST, 0.12, 0.04))
            f.quader(ST, 3.6, f.eck - 0.3, 0.55, (0.9, 0.5), 0.05) if L > 5 else None
            for _ in range(int(L * 2.2)):  # einzelne Bruchsteine im Putz
                u, y, s = z.uniform(0.4, max(0.5, L - 0.9)), z.uniform(4.2, f.eck - 0.9), z.uniform(0.25, 0.6)
                if u + s < L - 0.1 and not any(l['u'] - l['br'] - 0.4 < u + s and u < l['u'] + l['br'] + 0.4 and l['y'] - 0.4 < y + 0.4 and y < l['y'] + l['h'] + 0.4 for l in f.loch):
                    f.danach.append(lambda u=u, y=y, s=s: f.w.bar(ST, u, u + s, y, y + z.uniform(0.2, 0.36), 0, 0.03))
        elif f.haus['eave'] < 7.2:
            f.mat = AN
            f.offen('r', L / 2, 3.2, L - 0.5, 3.0, art='glastuer', rahmen=AN, glas=GL, t=0.25, luft=0.03)
        else:  # Glaswürfel: weißer Rahmen, hohe Scheiben zwischen weißen Pfeilern
            f.mat = WE
            y0 = 0.3 if f.n[1] > 0.5 or f.n[0] > 0.5 else 3.2
            n = max(3, round(L / 2.3))
            f.offen('r', L / 2, y0, L - 0.7, 7.1 - y0, cols=n, rows=(0.55,), rahmen=0x3c4144, glas=GL, t=0.35, b=0.07, luft=0.05)
            def rippen():
                for i in range(1, n):
                    u = 0.35 + (L - 0.7) * i / n
                    f.w.bar(WE, u - 0.09, u + 0.09, y0, 7.1, -0.35, 0.02, top=False)
            f.danach.append(rippen)
    a.waende(regel)
    a.daecher(lambda d: 0x6f7352 if d.y1 < 7.2 else 0xd8d8d2 if d.y1 < 8 else DA, 0.45, 0.2, trauf=0x5e564c, rand=WE, attika=0.35)
    for p, q, y, us in (((-18.5, -1.4), (0.5, 0.1), 11.1, (2.5, 6.6, 10.6, 14.6)), ((7.2, 0.0), (17.0, -1.5), 10.8, (1.8, 4.8)), ((14.8, -14.7), (-7.0, -12.5), 10.9, (3.0, 6.0, 9.0, 12.0, 15.0, 18.0)), ((-7.4, -12.4), (-16.5, -13.6), 11.0, (2.0, 5.5))):
        w = Wand(b.on, p, q, y)
        for u in us:
            W.gaube(b, w, u, 0.75, 1.3, 1.35, 1.9, DA, DA, WEISS, bogen=0.1, o=-1.0, spalten=2, sprossen=())
    for g in (-0.9, 0.0, 0.9):
        for y in (4.3, 7.0):
            rundfenster(b, 4.5, 0.0, 2.42, g, y, 0.8, 1.35, 'r', ST)
    for x, zz in ((-2.2, -4.0), (6.0, -6.6), (15.3, -9.5)):
        b.quader(ST, x - 0.9, x + 0.9, 13, 18.0, zz - 0.45, zz + 0.45, True)
        b.quader(0x5b5e60, x - 1.0, x + 1.0, 18.0, 18.15, zz - 0.55, zz + 0.55, True)
    # Solarfelder auf dem Würfel
    d = (0.986, 0.169)
    P = lambda u, v: (29.6 + d[0] * u + d[1] * v * 0.9, -10.2 - d[1] * u + d[0] * v)
    for i in range(7):
        for j in range(5):
            u, v = -4.6 + 1.45 * i, -4.6 + 2.0 * j
            q = [P(u, v), P(u + 1.25, v), P(u + 1.25, v + 1.8), P(u, v + 1.8)]
            b.on('spiegel#2f3a46').face([(x, 7.95 + 0.1 * (k > 1), zz) for k, (x, zz) in enumerate(q)], (0, 1, 0))
    # Aussichtswand mit Stützen hinter dem Würfel, Randmauer bis zum Denkmalplatz
    K = [(18.5, -31.5), (18.3, -34.5), (24.1, -38.9), (44.0, -24.1)]
    for p, q in zip(K[::-1], K[::-1][1:]):
        w = Wand(b.on, p, q)
        n = max(1, round(w.L / 2.6))
        w.bar(WE, 0, w.L, 3.0, 3.5, -0.5, 0, back=True)
        w.bar(WE, 0, w.L, -2.5, 0.9, -0.45, 0, back=True, bottom=False)
        for i in range(n + 1):
            u = min(max(w.L * i / n, 0.2), w.L - 0.2)
            w.bar(WE, u - 0.2, u + 0.2, 0.9, 3.0, -0.45, -0.05, back=True)
    R = [(44.0, -24.1), (50.6, 1.5), (40.7, 34.2), (42.1, 41.1), (38.5, 47.4), (31.4, 46.8)]
    for p, q in zip(R[::-1], R[::-1][1:]):
        mauer(b, p, q, -5, 1.05, 0.45, 'stein#a8a294', WE, o=0.05)
    # Sitzstufen und Treppe zwischen oberem und unterem Platz
    kante = [((26 + 3 * i, 1.6), (31 + 2.3 * i, 26 - 3 * i)) for i in range(4)]
    for i, (p, q) in enumerate(kante):
        y = 3.1 - 0.66 * i
        w = Wand(b.on, q, p)
        w.bar(WE, 0, w.L, -1.0, y, -0.6, 0, back=True, bottom=False)
        if i:
            r, t = kante[i - 1]
            b.on('stein#77746c').face([(r[0], y - 0.04, r[1]), (t[0], y - 0.04, t[1]), (q[0], y - 0.04, q[1]), (p[0], y - 0.04, p[1])], (0, 1, 0))
    # Schirme auf der Terrasse
    for i in range(4):
        for j in range(2):
            x, zz = -13.0 + 5.4 * i + 1.5 * j, 5.6 + 5.6 * j
            b.on(EISEN).tube([(x, 2.9, zz), (x, 5.7, zz)], 0.05, seg=5)
            for k in range(4):
                g = math.pi / 4 + TAU * k / 4
                h = g + TAU / 4
                b.on('stoff#e6e2d6').face([(x + math.cos(g) * 3.4, 5.35, zz + math.sin(g) * 3.4), (x + math.cos(h) * 3.4, 5.35, zz + math.sin(h) * 3.4), (x, 5.95, zz)], (0, 1, 0))
                b.on('stoff#cfcabd').face([(x + math.cos(g) * 3.4, 5.33, zz + math.sin(g) * 3.4), (x + math.cos(h) * 3.4, 5.33, zz + math.sin(h) * 3.4), (x, 5.93, zz)], (0, -1, 0))
    # Landsturmdenkmal: gotisches Türmchen auf Stufensockel
    x, zz, S = 34.6, 40.6, 'stein#8f8878'
    for i, r in enumerate((3.0, 2.4, 1.9)):
        b.dreh(S, x, zz, [(r, -0.6), (r, 0.35 + 0.35 * i), (0.05, 0.35 + 0.35 * i)], 8, False)
    b.quader(S, x - 0.95, x + 0.95, 1.0, 3.4, zz - 0.95, zz + 0.95)
    b.quader('stein#a19a89', x - 1.1, x + 1.1, 3.4, 3.65, zz - 1.1, zz + 1.1, True)
    b.dreh(S, x, zz, [(0.95, 3.65), (0.8, 7.4), (0.95, 7.5), (0.95, 7.8), (0.6, 8.2), (0.06, 11.0)], 8, False)
    for k in range(4):
        g = TAU * k / 4 + math.pi / 4
        b.pyramide(S, x + math.cos(g) * 1.1, zz + math.sin(g) * 1.1, 3.6, 0.3, 2.0)
    kreuz(b, x, 10.9, zz, 1.2)
    return a.fertig()


# ---------------------------------------------------------------- Schloss Drachenburg

def drachenburg():
    GE, RO, HE, DA = 'stein#b3a68d', 'stein#8c7467', 'stein#9a8172', 'schiefer#77848f'
    a = Amt('Schloss-Drachenburg')
    b, k = a.b, a.koerper
    a.leer()
    k(-20.5, 0, -17.6, -11, 0, 18.2, 5.6, 'x', marke='haupt')
    k(-17.5, -3.2, -24.5, -17.6, 0, 17.6, art='offen', marke='sued', ohne='v')
    for p in (((-17.5, -11.2), (-17.5, -24.5), (-10.3, -19.0), (-10.3, -14.5)), ((-3.2, -24.5), (-3.2, -11.2), (-10.3, -14.5), (-10.3, -19.0))):
        a.dachflaeche(*[(x, 17.6 if i < 2 else 26.3, z) for i, (x, z) in enumerate(p)], marke='sued')
    a.dachflaeche((-17.5, 17.6, -24.5), (-3.2, 17.6, -24.5), (-10.3, 26.3, -19.0), marke='sued')
    a.dachflaeche((-3.2, 17.6, -11.2), (-17.5, 17.6, -11.2), (-10.3, 26.3, -14.5), marke='sued')
    k(-13, -5, -28.3, -24.0, 0, 16.2, 5.6, marke='loggia', ohne='v')
    k(-18, -9, -11, 8.6, 0, 17.2, 5, marke='ost', ohne='h')
    k(-18.6, -9.3, 3.4, 8.8, 0, 18, 6, 'x', marke='quer')
    k(-12, -3.2, -10, -1.6, 0, 29.5, art='offen', marke='turm')
    k(-10.2, -2.5, -1.6, 26.3, 0, 10.8, 3.4, marke='kunst', ohne='vh')
    k(-10.6, -1.2, 10, 16, 0, 12.0, 4.2, 'x', marke='kapelle')
    k(-10, -3, 26.3, 33.7, 0, 27.3, art='flach', marke='nord')
    k(-3.3, 0.8, -24.6, -17.6, 0, 9.5, 2.0, 'l', 'pult', 'west', ohne='l')
    k(-24, -20.5, -14.2, -10, 0, 6.8, 3.6, 'x', marke='portal', ohne='r')
    k(-20.6, -10.2, 9.2, 16.7, 0, 4.9, art='flach', marke='flach', ohne='r')
    gew = dict(gewaende=(RO, 0.24, 0.08), t=0.35, cols=2, rows=(0.66,), rahmen=0x4b3a30)
    spitz = dict(gewaende=(RO, 0.26, 0.1), t=0.4, art='blei', mass=RO)

    def paar(f, u, form, y, br, h, **w):
        for e in (-1, 1):
            f.offen(form, u + e * (br / 2 + 0.14), y, br, h, **w)

    def geschosse(f, us, unten=3.2):
        for u in us:
            f.offen('s', u, unten, 1.7, 3.6, **spitz)
            paar(f, u, 'g', 8.9, 0.85, 2.3, **gew)
            paar(f, u, 'r', 13.4, 0.8, 2.0, **gew)

    def regel(f):
        L, m = f.L, f.marke
        f.mat = GE
        west, ost, sued, nord = f.n[0] > 0.9, f.n[0] < -0.9, f.n[1] < -0.9, f.n[1] > 0.9
        if m not in ('flach', 'portal'):
            f.sockel(RO, 2.6, 0.16)
        if m in ('haupt', 'sued', 'ost', 'quer', 'loggia'):
            f.quader(RO, 2.6, f.eck - 0.4, 0.5, (0.9, 0.5), 0.05)
            for y in (7.7, 12.4):
                f.band(RO, y, 0.35, 0.14)
            f.fries(RO, f.eck, 0.7, 0.6, 0.18)
        if m == 'haupt' and west:  # Rheingiebel: Spitzbogenfenster, Standbilder, Rosette
            f.offen('s', L / 2, 2.6, 3.4, 5.0, cols=3, **spitz)
            f.offen('s', L / 2, 9.0, 3.4, 7.2, cols=3, **spitz)
            f.offen('k', L / 2, 18.0, 1.7, 0, **spitz)
            for u in (0.95, L - 0.95):
                f.danach.append(lambda u=u: statue(b, f.w, u, 10.0))
                f.strebe(GE, u, 15.6, 0.9, 0.7, RO, 3)
            f.giebel(RO, 0.2, 0.4, 0.2)
            f.danach.append(lambda: f.w.bar(RO, L / 2 - 0.35, L / 2 + 0.35, 23.2, 25.0, -0.3, 0.3, back=True))
        elif m == 'haupt' and ost:  # Hoffront: großer Bogen mit Fensterrose über dem Portal
            f.offen('s', L / 2, 9.2, 3.8, 3.4, cols=4, **spitz)
            f.offen('k', L / 2, 14.6, 3.0, 0, **spitz)
            f.giebel(RO, 0.2, 0.4, 0.2)
            f.danach.append(lambda: f.w.bar(RO, L / 2 - 0.35, L / 2 + 0.35, 23.2, 25.0, -0.3, 0.3, back=True))
        elif m == 'haupt':
            geschosse(f, [2.2, L - 1.9] if L > 8 else [L / 2])
        elif m == 'sued':
            geschosse(f, [2.4, L - 2.4] if L > 9 else [L * 0.3, L * 0.72])
        elif m == 'loggia':
            if sued:  # Loggia mit drei Bögen, darüber Standbilder und Erker
                for i in range(3):
                    f.offen('s', L / 2 + (i - 1) * 2.25, 2.7, 1.8, 4.2, art='offen', t=1.2, luft=0.05, gewaende=(RO, 0.2, 0.08, 'offen'))
                paar(f, L / 2, 's', 8.9, 0.9, 2.9, cols=1, gewaende=gew['gewaende'], t=0.35, art='blei', mass=RO)
                paar(f, L / 2, 's', 13.3, 0.8, 2.6, cols=1, gewaende=gew['gewaende'], t=0.35, art='blei', mass=RO)
                f.offen('k', L / 2, 17.2, 1.2, 0, **spitz)
                for u in (1.3, L - 1.3):
                    f.danach.append(lambda u=u: statue(b, f.w, u, 9.6))
                def erker():
                    x, _, z = f.w.P(L / 2, 0, 0.2)
                    b.dreh(RO, x, z, [(0.1, 7.0), (0.9, 8.2), (1.05, 8.5), (1.05, 8.9)], 8, False)
                f.danach.append(erker)
                f.giebel(RO, 0.2, 0.4, 0.2)
                f.danach.append(lambda: f.w.q(DARK, 0.4, L - 0.4, 2.6, 7.2, -1.3))
            else:
                f.offen('s', L / 2, 3.2, 1.5, 3.4, **spitz)
        elif m == 'ost':
            if ost:
                geschosse(f, [1.6 + 3.1 * i for i in range(int((L - 1) / 3.1))])
        elif m == 'quer':
            if ost or west:
                for i in range(4):
                    f.offen('r', L / 2 + (i - 1.5) * 0.95, 13.2, 0.75, 2.2, cols=1, rows=(0.66,), gewaende=(RO, 0.12, 0.06), rahmen=0x4b3a30, t=0.3)
                    f.offen('r', L / 2 + (i - 1.5) * 0.95, 8.8, 0.75, 2.4, cols=1, rows=(0.66,), gewaende=(RO, 0.12, 0.06), rahmen=0x4b3a30, t=0.3)
                f.offen('s', L / 2, 3.0, 2.4, 3.8, cols=3, **spitz)
                f.offen('s', L / 2, 18.4, 1.0, 2.4, cols=1, art='blei', mass=RO, gewaende=(RO, 0.2, 0.08), t=0.3)
                f.giebel(RO, 0.2, 0.35, 0.2)
        elif m == 'turm':
            f.quader(RO, 2.6, 29, 0.55, (1.0, 0.6), 0.06)
            for y in (12.4, 19.6, 25.0):
                f.band(RO, y, 0.4, 0.2)
            if west:
                f.offen('s', L / 2, 2.7, 2.6, 5.2, cols=3, **spitz)
                f.offen('s', L / 2, 13.4, 2.4, 4.8, cols=3, **spitz)
                f.danach.append(lambda: W.uhr(f.w, L / 2, 22.3, 1.35, 0.1, blatt=0xcfc6b0, zeiger=0x2b2b2a, rand=0x8c7467))
            else:
                f.offen('s', L / 2, 20.4, 1.6, 3.4, **spitz)
            f.reihe('s', 26.0, 0.9, 2.6, n=4, rand=1.3, cols=1, art='blei', mass=RO, gewaende=(RO, 0.18, 0.08), t=0.35)
            f.fries(RO, 29.5, 0.75, 0.7, 0.25)
        elif m == 'kunst':
            if west or ost:
                n = round(L / 2.35)
                f.reihe('s', 3.4, 1.5, 5.4, n=n, rand=0.3, cols=2, **spitz)
                for i in range(n + 1):
                    f.strebe(GE, min(max(0.3 + (L - 0.6) * i / n, 0.35), L - 0.35), 9.8, 0.7, 0.5, RO, 3)
                f.band(RO, 10.3, 0.5, 0.25)
                f.danach.append(lambda: zinnen(f.w, 0, L, 10.8, RO, 0.5, 0.6, -0.1, 0.25))
        elif m == 'kapelle':
            if west or ost:
                f.offen('s', L / 2, 3.0, 3.2, 7.4, cols=3, **spitz)
                f.giebel(RO, 0.2, 0.35, 0.2)
                for u in (0.5, L - 0.5):
                    f.strebe(GE, u, 11.6, 1.0, 0.8, RO, 3)
        elif m == 'nord':
            f.quader(RO, 2.6, 26, 0.55, (1.0, 0.6), 0.06)
            for y in (10.8, 18.6):
                f.band(RO, y, 0.4, 0.18)
            for y in (4.0, 12.6):
                paar(f, L / 2, 's', y, 0.9, 3.0, cols=1, art='blei', mass=RO, gewaende=(RO, 0.2, 0.08), t=0.35)
            f.offen('s', L / 2, 20.2, 2.0, 4.4, **spitz)
            f.fries(RO, 27.3, 0.8, 0.9, 0.4)
            f.danach.append(lambda: zinnen(f.w, 0, L, 27.7, GE, 0.95, 1.1, -0.4, 0.4))
        elif m == 'west':
            f.mat = RO
            if L > 4:
                for i in range(3):
                    f.offen('b', L * (i + 0.5) / 3, 2.7, 1.7, 4.6, art='offen', t=0.6, luft=0.05, gewaende=(GE, 0.18, 0.08, 'offen'))
                f.danach.append(lambda: f.w.q(DARK, 0.2, L - 0.2, 2.6, 7.6, -0.7))
            f.band(GE, 9.1, 0.4, 0.2)
        elif m == 'portal':
            f.mat = RO
            if ost:
                f.offen('s', L / 2, 0.9, 2.2, 4.8, art='tuer', tuer=0x3f2d22, t=1.0, gewaende=(GE, 0.3, 0.12, 'offen'), stufen=4, luft=0.05)
                f.giebel(GE, 0.2, 0.3, 0.2)
                f.offen('s', L / 2, 7.0, 0.8, 1.7, cols=1, art='blei', mass=GE, gewaende=(GE, 0.14, 0.06))
            else:
                f.offen('s', L / 2, 1.6, 1.6, 3.2, art='offen', t=0.4, gewaende=(GE, 0.16, 0.06))
                f.danach.append(lambda: f.w.q(DARK, 0.4, L - 0.4, 1.4, 5.0, -0.45))
        elif m == 'flach':
            f.mat = RO
            f.reihe('g', 1.4, 1.4, 2.4, schritt=3.2, **gew)
    a.waende(regel)
    a.daecher(DA, 0.3, 0.05, trauf=RO, rand=RO, attika=0.5, flach=0x8f8a80)
    for d in a.dach:
        if d.marke == 'ost' and d.n[0] < -0.3 and d.flaeche > 40:
            a.gauben(d, [0.14, 0.36, 0.58], 1.3, 1.5, DA, RO, ein=0.8, bogen=0.0, spalten=2)
        elif d.marke == 'sued' and d.flaeche > 40:
            a.gauben(d, [0.35, 0.65], 0.9, 1.0, DA, RO, ein=2.6, bogen=0.0, spalten=1)
        elif d.marke == 'kunst' and d.flaeche > 60:
            a.gauben(d, [0.2, 0.75], 0.7, 0.8, DA, RO, ein=1.4, bogen=0.0, spalten=1)
    # Hauptturm: Eckerker, steiler Helm mit Kamm
    X, Z = -7.6, -5.8
    b.on(RO).face([(-12.3, 29.5, -1.3), (-2.9, 29.5, -1.3), (-2.9, 29.5, -10.3), (-12.3, 29.5, -10.3)], (0, 1, 0))
    for x in (-12, -3.2):
        for z in (-10, -1.6):
            b.dreh(RO, x, z, [(0.2, 24.4), (1.15, 26.2), (1.15, 26.6)], 10, False)
            b.dreh(GE, x, z, [(1.1, 26.6), (1.1, 32.6)], 10, False)
            b.dreh(RO, x, z, [(1.1, 32.4), (1.35, 32.7), (1.35, 33.0), (0.9, 33.0)], 10, False)
            b.dreh(DA, x, z, [(1.4, 33.0), (0.9, 34.0), (0.04, 37.2)], 10, False)
            b.on(EISEN).tube([(x, 37, z), (x, 38.4, z)], 0.04, seg=4)
            for i in range(5):
                g = TAU * i / 5
                w = Wand(b.on, (x + math.sin(g - 0.25) * 1.12, z + math.cos(g - 0.25) * 1.12), (x + math.sin(g + 0.25) * 1.12, z + math.cos(g + 0.25) * 1.12))
                w.q(DARK, 0.08, w.L - 0.08, 28.6, 31.4, 0.05)
    for p, q in (((-11, -1.6), (-4.2, -1.6)), ((-3.2, -2.7), (-3.2, -9)), ((-4.2, -10), (-11, -10)), ((-12, -9), (-12, -2.7))):
        zinnen(Wand(b.on, p, q), 0, math.dist(p, q), 29.5, RO, 0.7, 1.0, -0.3, 0.25)
    U = [(X + e * 3.7, Z + f * 3.5) for e, f in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    O = [(X + e * 0.9, Z + f * 0.8) for e, f in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    M = [(X + e * 2.6, Z + f * 2.45) for e, f in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    W.zone(b.on, DA, U, U, M, 29.6, 32.4)
    W.zone(b.on, DA, U, M, O, 32.4, 41.0)
    W.deckel(b.on, DA, O, 41.0)
    for i in range(4):
        gelaender(b, (O[i][0], 41.0, O[i][1]), (O[(i + 1) % 4][0], 41.0, O[(i + 1) % 4][1]), 0.8, EISEN)
        w = Wand(b.on, U[i], U[(i + 1) % 4])
        W.gaube(b, w, w.L / 2, 31.0, 1.5, 2.2, 1.8, RO, DA, RO, bogen=0.0, o=-0.5, spalten=2, sprossen=())
    for e in (-0.8, 0.8):
        kreuz(b, X + e, 41.0, Z, 3.2, EISEN)
    # Kapellenkuppel und Dachreiter
    b.dreh(DA, -6.3, 13, [(2.9, 14.4), (2.7, 15.6)], 8, False)
    b.dreh(RO, -6.3, 13, [(2.4, 15.4), (2.4, 17.2), (2.7, 17.3)], 8, False)
    for i in range(8):
        g = TAU * (i + 0.5) / 8 + math.pi / 8
        w = Wand(b.on, (-6.3 + math.sin(g - 0.2) * 2.3, 13 + math.cos(g - 0.2) * 2.3), (-6.3 + math.sin(g + 0.2) * 2.3, 13 + math.cos(g + 0.2) * 2.3))
        w.q('glas', 0, w.L, 15.8, 17.0, 0.06)
    b.dreh(DA, -6.3, 13, [(2.8, 17.2), (2.7, 18.4), (2.0, 19.8), (0.9, 20.8), (0.55, 21.6), (0.03, 26.5)], 8, False)
    kreuz(b, -6.3, 26.3, 13, 1.6, EISEN)
    dachreiter(b, -14, 6.1, 24.2, 0.75, 7.5, DA, RO, 1.8)
    # Nordturm: Ecktürmchen mit Zinnen, Fahne
    for x in (-10, -3):
        for z in (26.3, 33.7):
            hoch = 31.8 if (x, z) == (-3, 26.3) else 29.4
            b.dreh(RO, x, z, [(0.2, 22.4), (1.2, 24.6), (1.2, 25.0)], 10, False)
            b.dreh(GE, x, z, [(1.15, 25.0), (1.15, hoch)], 10, False)
            b.dreh(RO, x, z, [(1.15, hoch - 0.3), (1.4, hoch), (1.4, hoch + 0.3), (0.05, hoch + 0.3)], 10, False)
            for i in range(6):
                g = TAU * i / 6
                b.quader(GE, x + math.cos(g) * 1.15 - 0.22, x + math.cos(g) * 1.15 + 0.22, hoch + 0.3, hoch + 1.0, z + math.sin(g) * 1.15 - 0.22, z + math.sin(g) * 1.15 + 0.22)
    b.on(0xd6d6d2).tube([(-3, 32, 26.3), (-3, 38.5, 26.3)], 0.06, seg=5)
    for s in (1, -1):
        b.on('stoff#4f6f9c').face([(-3.05, 38.3, 26.3), (-5.2, 38.1, 26.6), (-5.2, 36.9, 26.6), (-3.05, 37.1, 26.3)], (0, 0, s))
    # Rundtürme
    for x, z, r, y1, sp, zi in ((-11.4, 29.6, 2.3, 17.5, 24, 0), (-0.6, 29.7, 2.2, 11.5, 19.5, 0), (-12.6, -24.8, 2.1, 20.5, 32, 0), (-2.4, -26.5, 2.2, 16.5, 28, 0)):
        rundturm(b, x, z, r, 0, y1, GE, DA, sp, RO, 16)
        for y in (7.7, 12.4, 17.0):
            if y < y1 - 1.5:
                ringe(b, x, z, RO, [(r, y), (r + 0.14, y + 0.05), (r + 0.14, y + 0.35), (r, y + 0.4)], 16)
        for y in (3.4, 8.8, 13.6, 17.6):
            if y + 2.4 < y1:
                for i in range(6):
                    g = TAU * i / 6 + 0.3
                    w = Wand(b.on, (x + math.sin(g - 0.24) * r, z + math.cos(g - 0.24) * r), (x + math.sin(g + 0.24) * r, z + math.cos(g + 0.24) * r))
                    w.q(RO, -0.12, w.L + 0.12, y - 0.15, y + 2.15, 0.09)
                    w.q('glas', 0.05, w.L - 0.05, y, y + 2.0, 0.12)
    for x, z, y0, y1 in ((-19.3, -16.6, 21, 25.5), (-1.4, -16.8, 20, 24.6), (-16.2, 1.6, 21, 25)):
        b.quader(RO, x - 0.45, x + 0.45, y0 - 4, y1, z - 0.4, z + 0.4, True)
        b.quader(GE, x - 0.55, x + 0.55, y1, y1 + 0.2, z - 0.5, z + 0.5, True)
    # Terrassen: Westmauer mit Zinnen, Rundbastion, Nord- und Südterrasse
    TE, BO = 'stein#a59c89', 'stein#9d9789'
    M1 = [(4.0, 39.3), (4.3, 0), (4.5, -8.5)]
    M2 = [(4.5, -17.9), (4.6, -44.6)]
    for p, q in list(zip(M1, M1[1:])) + list(zip(M2, M2[1:])):
        mauer(b, p, q, -7, 2.6, 0.6, TE, RO, 0.55, 0.1)
    n = 14
    bogen = [(5.6 + 5.0 * math.sin(math.radians(12 + 156 * i / n)), -13.2 + 5.0 * math.cos(math.radians(12 + 156 * i / n))) for i in range(n + 1)]
    bogen = [(4.5, -8.5)] + bogen + [(4.5, -17.9)]
    for p, q in zip(bogen, bogen[1:]):
        mauer(b, p, q, -8, 2.6, 0.5, TE, RO, 0.0, 0.08)
    b.dreh('stein#8c8577', 6.4, -13.2, [(1.6, 1.9), (1.7, 2.6), (1.45, 2.65), (1.4, 2.4), (0.05, 2.4)], 16, False)
    b.dreh(0x5b7a4a, 6.4, -13.2, [(1.35, 2.5), (0.9, 3.1), (0.05, 3.3)], 10, False)
    NO = [(4.0, 39.3), (-8.6, 46.5), (-15.2, 39.7), (-20.6, 27.0), (-20.6, 16.7)]
    for p, q in zip(NO[::-1], NO[::-1][1:]):
        mauer(b, p, q, -6, 2.6 if p[0] > -19 else 1.6, 0.5, TE, RO, 0.55, 0.1)
    W.deckel(b.on, BO, W.links([(4.0, 39.3), (-8.6, 46.5), (-15.2, 39.7), (-20.6, 27), (-20.6, 16.7), (-20.5, 9), (-20.4, 0), (-20.4, -9), (-20.4, -37.3), (4.6, -44.6), (4.6, -17.9), *bogen[::-1], (4.3, 0)]), 1.75)
    W.deckel(b.on, BO, W.links(bogen), 1.8)
    for x, z in ((-15.2, 39.7), (3.6, 39.3)):
        rundturm(b, x, z, 1.75, -6, 6.6, TE, DA, 11.6, RO, 14)
        for i in range(4):
            g = TAU * i / 4 + 0.6
            w = Wand(b.on, (x + math.sin(g - 0.15) * 1.8, z + math.cos(g - 0.15) * 1.8), (x + math.sin(g + 0.15) * 1.8, z + math.cos(g + 0.15) * 1.8))
            w.q(DARK, 0, w.L, 4.0, 5.6, 0.03)
    # Freitreppe unter der Bastion
    for s in (-1, 1):
        for i in range(14):
            b.quader('stein#8f897b', 10.6 + 0.5 * i, 11.2 + 0.5 * i, -9, 0.9 - 0.42 * i, -13.4 + s * (3.4 + 0.12 * i) - 1.1, -13.4 + s * (3.4 + 0.12 * i) + 1.1)
        mauer(b, *(((18.4, -13.4 + s * 6.4), (10.4, -13.4 + s * 4.7))[::s]), -9, -2.2, 0.45, TE, RO, 0, 0.08)
    mauer(b, (18.6, -8), (18.6, -18.8), -9, -3.6, 0.5, TE, RO, 0.5, 0.08)
    # Südgarten mit Brunnen und Tortürmchen
    S = [(4.6, -44.6), (2.2, -61.6), (-21.5, -60.3), (-20.5, -37.3)]
    W.deckel(b.on, BO, W.links(S), 1.0)
    for i, (p, q) in enumerate(zip(S, S[1:])):
        mauer(b, p, q, -7, 2.2, 0.55, TE, RO, 0.55, 0.1)
    x0, x1, z0, z1 = -17.2, 0.6, -58.2, -47.6
    b.on(0x67794c).face([(x0, 1.06, z0), (x1, 1.06, z0), (x1, 1.06, z1), (x0, 1.06, z1)], (0, 1, 0))
    b.on(0x67794c).face([(x0 + 2, 1.06, -46), (x1 - 2, 1.06, -46), (x1 - 2, 1.06, -39.5), (x0 + 2, 1.06, -39.5)], (0, 1, 0))
    for x, z, h in ((-7.3, -50.8, 1), (-7.4, -42.9, 0)):
        b.dreh(HE, x, z, [(2.4, 0.9), (2.4, 1.6), (2.15, 1.65), (2.1, 1.35)], 8, False)
        b.dreh('spiegel#7d938f', x, z, [(2.1, 1.4), (0.02, 1.4)], 8, False)
        b.dreh(HE, x, z, [(0.5, 1.3), (0.4, 2.8), (1.5, 3.1), (1.5, 3.3), (0.4, 3.35)] + ([(0.42, 7.0), (0.7, 7.2), (0.7, 7.5), (0.05, 7.5)] if h else [(0.05, 3.9)]), 8, False)
        if h:
            b.on('stein#8b8a80').ellipsoid((x, 8.4, z), (0.32, 0.95, 0.3), 8, 6)
            b.on('stein#8b8a80').ellipsoid((x, 9.5, z), (0.18, 0.22, 0.18), 7, 5)
    b.quader(TE, 0.9, 3.5, -7, 4.8, -62.9, -60.3, True)
    for p, q in (((0.9, -60.3), (3.5, -60.3)), ((3.5, -60.3), (3.5, -62.9)), ((3.5, -62.9), (0.9, -62.9)), ((0.9, -62.9), (0.9, -60.3))):
        w = Wand(b.on, p, q)
        zinnen(w, 0, w.L, 4.8, TE, 0.55, 0.7, -0.35, 0.12)
        w.bar(RO, -0.15, w.L + 0.15, 4.5, 4.8, 0, 0.15)
    return a.fertig()


def statue(b, w, u, y):
    """Standbild auf Konsole unter einem Baldachin"""
    x, _, z = w.P(u, 0, 0.5)
    b.dreh('stein#8c7467', x, z, [(0.08, y - 1.1), (0.42, y - 0.2), (0.42, y)], 8, False)
    b.on('stein#8f938a').ellipsoid((x, y + 0.9, z), (0.27, 0.92, 0.25), 8, 6)
    b.on('stein#8f938a').ellipsoid((x, y + 1.98, z), (0.15, 0.19, 0.15), 7, 5)
    b.dreh('stein#8c7467', x, z, [(0.45, y + 2.5), (0.45, y + 2.8), (0.05, y + 4.0)], 6, False)


def vorburg():
    GE, RO, DA = 'stein#c0b195', 'stein#8f7263', 'schiefer#98a4ab'
    a = Amt('Vorburg-Drachenburg')
    b = a.b
    gew = dict(gewaende=(RO, 0.2, 0.08), t=0.3, cols=2, rows=(0.66,), rahmen=0x5a4033, bank=RO)
    hof = [f for f in a.felder if f.haus['base'] > 2]
    a.felder = [f for f in a.felder if f.haus['base'] < 2 and not (abs(f.m[0]) < 4.4 and -17.3 < f.m[1] < -0.5)]
    a.dach = [d for d in a.dach if d.haus['base'] < 2]
    # Ziergiebel der Langseiten, der Nord- und der Schlossfront
    G2 = [((-13.0, -21.2), (-13.0, -16.8)), ((-13.0, -14.2), (-13.0, -9.8)), ((-13.0, -6.6), (-13.0, -2.2)), ((13.4, -2.4), (13.4, -6.8)), ((13.4, -9.6), (13.4, -14.0)), ((13.5, -17.0), (13.5, -21.4)),
          ((-10.4, 0.45), (-6.4, 0.45)), ((6.4, 0.4), (10.4, 0.4)), ((4.0, -26.55), (-3.4, -26.55))]

    def regel(f):
        L = f.L
        f.mat = GE
        if f.eck < 10 and L < 3:
            return
        f.sockel(RO, 1.6, 0.14)
        f.quader(RO, 1.6, f.eck - 0.5, 0.5, (0.9, 0.5), 0.05)
        f.band(RO, 6.0, 0.35, 0.14)
        f.fries(RO, f.eck, 0.7, 0.6, 0.2)
        if f.n[1] < -0.9 and f.m[1] < -26:
            f.offen('b', L / 2, 0.2, 3.6, 5.2, art='tor', tuer=0x33373a, t=0.8, cols=2, luft=0.02, gewaende=(RO, 0.4, 0.15, 'offen'))
            for e in (-2.6, 0, 2.6):
                f.offen('r', L / 2 + e, 7.0, 1.3, 2.2, **gew)
            for u in (1.3, L - 1.3):
                f.offen('b', u, 1.8, 0.9, 2.4, **{**gew, 'cols': 1})
            return
        for u in f.achsen(3.4, rand=0.7):
            f.offen('b', u, 2.0, 1.3, 2.9, **gew)
            f.offen('r', u, 7.0, 1.3, 2.2, **{**gew, 'rows': (0.62,)})
    a.waende(regel)
    a.daecher(DA, 0.4, 0.1, trauf=RO)
    for p, q in G2:
        w = Wand(b.on, p, q)
        L, m = w.L, w.L / 2
        y, h = 10.6, 4.4 if L < 5 else 6.4
        P = [(0, y), (L, y), (L, y + 1.2), (m + L * 0.16, y + h * 0.82), (m + L * 0.16, y + h), (m - L * 0.16, y + h), (m - L * 0.16, y + h * 0.82), (0, y + 1.2)]
        w.poly(GE, P, 0.05)
        w.on(GE).face([w.P(u, v, -0.45) for u, v in P], w.V(0, 0, -1))
        for i in range(1, len(P)):
            c, d = P[i], P[(i + 1) % len(P)]
            w.on(RO).face([w.P(*c, 0.16), w.P(*d, 0.16), w.P(*d, -0.5), w.P(*c, -0.5)], w.V(d[1] - c[1], c[0] - d[0], 0))
        w.bar(RO, -0.2, L + 0.2, y - 0.1, y + 0.25, 0, 0.3)
        w.bar(RO, m - L * 0.16 - 0.15, m + L * 0.16 + 0.15, y + h, y + h + 0.25, -0.5, 0.25, back=True)
        w.bar(RO, m - 0.25, m + 0.25, y + h, y + h + 1.1, -0.4, 0.1, back=True)
        for e in (0.12, L - 0.12):
            w.bar(RO, e - 0.25, e + 0.25, y + 1.0, y + 2.6, -0.45, 0.12, back=True)
        for e in (-0.62, 0.62) if L < 5 else (-1.3, 0, 1.3):
            w.bar(RO, m + e - 0.6, m + e + 0.6, y + 0.5, y + 2.7, 0.05, 0.1, ends=True)
            w.q('glas', m + e - 0.42, m + e + 0.42, y + 0.68, y + 2.5, 0.12)
        W.bogenband(w, RO, m, y + h * 0.7, 0.35, 0.5, 0.1, 10, a0=0, a1=TAU)
        t = min(5.0, (h - 1.0) / 1.3)
        for s in (0, 1):
            u0, u1 = (0.15, m) if s == 0 else (m, L - 0.15)
            v0, v1 = (y + 0.9, y + h - 0.6) if s == 0 else (y + h - 0.6, y + 0.9)
            w.on(DA).face([w.P(u0, v0, -0.4), w.P(u1, v1, -0.4), w.P(u1, v1, -t - 0.4), w.P(u0, v0, -t * 0.4)], w.V(-1 if s == 0 else 1, 1, 0))
    # Glashof: Tonnendach auf Stahlbögen, Glasfront mit hellem Portalgiebel
    x0, x1, z0, z1, n = -4.0, 4.2, -17.4, 0.2, 10
    B = lambda i: (x0 + (x1 - x0) * i / n, 11.6 + 3.0 * math.sin(math.pi * i / n))
    for j in range(8):
        for i in range(n):
            (xa, ya), (xb, yb) = B(i), B(i + 1)
            za, zb = z0 + (z1 - z0) * j / 8, z0 + (z1 - z0) * (j + 1) / 8
            b.on('spiegel#a9bcc4').face([(xa, ya, za), (xb, yb, za), (xb, yb, zb), (xa, ya, zb)], (0, 1, 0))
    for j in range(9):
        zz = z0 + (z1 - z0) * j / 8
        b.on(0xc9cdcd).tube([(*B(i), zz) for i in range(n + 1)], 0.06, seg=4)
    for i in range(n + 1):
        x, y = B(i)
        b.on(0xc9cdcd).tube([(x, y, z0), (x, y, z1)], 0.04, seg=4)
    w = Wand(b.on, (x0, z1), (x1, z1))
    w.poly('spiegel#8ca0a8', [(0, -0.2), (w.L, -0.2)] + [(B(n - i)[0] - x0, B(n - i)[1]) for i in range(n + 1)], 0.0)
    for i in range(9):
        w.bar(0xc4c8c8, w.L * i / 8 - 0.05, w.L * i / 8 + 0.05, 0, B(i * n / 8)[1], 0, 0.1)
    for y in (3.0, 5.6, 8.2, 10.8):
        w.bar(0xc4c8c8, 0, w.L, y - 0.05, y + 0.05, 0, 0.1)
    HE = 'stein#d0c2ab'
    p = Wand(b.on, (-3.4, 1.4), (3.6, 1.4))
    c = p.L / 2
    kontur = [(0, -0.2), (c - 1.6, -0.2)] + [(c - 1.6 * math.cos(math.pi * i / 10), 3.0 + 1.6 * math.sin(math.pi * i / 10)) for i in range(11)] + [(c + 1.6, -0.2), (p.L, -0.2), (p.L, 4.6), (c + 0.9, 7.0), (c - 0.9, 7.0), (0, 4.6)]
    from mathutils import Vector
    from mathutils.geometry import tessellate_polygon
    for t in tessellate_polygon([[Vector((u, v, 0)) for u, v in kontur]]):
        p.poly(HE, [kontur[i] for i in t], 0)
    for (u, v), (s, r) in zip(kontur[12:], kontur[13:] + kontur[:1]):
        b.on(RO).face([p.P(u, v, 0.1), p.P(s, r, 0.1), p.P(s, r, -1.2), p.P(u, v, -1.2)], p.V(r - v, u - s, 0))
    W.bogenband(p, RO, c, 3.0, 1.6, 1.95, 0.1, 10)
    p.q('glas', c - 1.6, c + 1.6, -0.2, 4.6, -0.5)
    for u in (c - 1.55, c, c + 1.55):
        p.bar(0x33373a, u - 0.05, u + 0.05, 0, 4.5, -0.5, -0.42)
    for x, z in ((-8.4, -3.2), (8.7, -3.2), (-8.0, -21.2), (9.0, -20.9)):
        b.on(EISEN).tube([(x, 17, z), (x, 18.4, z)], 0.04, seg=4)
    return a.fertig()


# ---------------------------------------------------------------- Am Drachenfelsweg

def burghof():
    PU, HO, DA, RO = 'stoff#e2dbc6', 0x54402f, 'ziegel#6f5c52', 'klinker#80594b'
    a = Amt('Burghof')
    b = a.b
    gew = dict(rahmen=WEISS, t=0.2, cols=2, rows=(0.62,), gewaende=(0xcfc6ae, 0.12, 0.04))

    def regel(f):
        L = f.L
        if f.haus['base'] > 0.3:  # langer Saalbau
            f.mat = RO
            f.sockel('stein#8d8678', 1.4, 0.08)
            f.reihe('r', 2.8, 1.5, 1.9, schritt=3.1, rand=0.6, **{**gew, 'gewaende': (0x5a4034, 0.14, 0.05)})
            f.giebel(HO, 0.15, 0.2)
            return
        f.mat = PU
        if f.eck < 9 or f.y0 > 8:
            return
        f.sockel('stein#8d8678', 1.2, 0.1)
        for i, u in enumerate(f.achsen(3.0, rand=0.5)):
            if L > 6 and i % 2 == 0:
                f.offen('b', u, 1.6, 1.9, 2.6, **{**gew, 'cols': 3})
            else:
                f.offen('g', u, 1.6, 1.1, 2.1, **gew)
            f.offen('g', u, 5.6, 1.15, 1.9, **gew)
            if f.offen('r', u, 9.4, 1.0, 1.5, **gew) and L > 8 and i % 3 == 1:
                balkon(f, u, 2.2, 5.5, 1.0, HO, HO)
        if L > 2:
            fachwerk(f, 8.6, min(12.6, f.eck), HO, 1.2, 0.5)
        f.band(0xcfc6ae, 4.7, 0.25, 0.12)
        if L > 6:
            for e in (-1.1, 1.1):
                f.offen('r', L / 2 + e, 13.3, 0.95, 1.5, **gew)
        f.giebel(HO, 0.4, 0.22)
    a.waende(regel)
    a.daecher(DA, 0.9, 0.7, trauf=HO)
    for x, z, y in ((4.4, -14.0, 20.0), (9.4, -10.0, 17.5)):
        b.quader(RO, x - 0.5, x + 0.5, 13, y, z - 0.4, z + 0.4, True)
    return a.fertig()


def nibelungen():
    BR, HE, OK, BL = 'stein#8a806f', 'stein#a59a86', 'stoff#c9a772', 'blech#8f979a'
    a = Amt('Nibelungenhalle')
    b, k = a.b, a.koerper
    a.leer()
    X, Z = 0.1, -12.6
    a.vieleck(X, Z, 9.2, 22, -1.5, 5.4, marke='rund')
    a.vieleck(0.4, -21.8, 3.4, 12, -1.5, 5.0, marke='apsis', wende=0)
    k(-4.2, 4.2, -5.0, 0, -0.6, 6.2, art='offen', marke='tor', ohne='h')

    def regel(f):
        f.mat, L = BR, f.L
        if f.marke == 'tor' and f.n[1] > 0.9:
            f.offen('r', L / 2, 0.9, 4.6, 4.5, art='offen', t=0.9, luft=0.05, laib=OK)
            def portalbau():
                w, m = f.w, L / 2
                w.q(OK, m - 2.3, m + 2.3, 0.9, 5.4, -0.9)
                for u in (-2.15, -0.85, 0.85, 2.15):
                    w.bar(OK, m + u - 0.16, m + u + 0.16, 0.9, 4.2, -0.9, -0.45)
                w.bar(OK, m - 2.3, m + 2.3, 3.6, 3.85, -0.9, -0.35)
                w.q(0x2c2620, m - 0.7, m + 0.7, 0.9, 3.4, -0.85)
                w.q(0x7a5a3a, m - 0.62, m - 0.05, 0.95, 3.3, -0.6)
                w.q('glas', m - 0.75, m + 0.75, 4.0, 5.0, -0.86)
                for e in (-1.5, 1.5):
                    w.poly(0x3b352c, [(m + e + 0.42 * math.cos(TAU * i / 12), 4.55 + 0.42 * math.sin(TAU * i / 12)) for i in range(12)], -0.86)
                for u in (0.55, L - 0.55):
                    w.bar(BR, u - 0.55, u + 0.55, -0.6, 5.6, 0, 0.35)
                w.bar(HE, -0.35, L + 0.35, 5.6, 5.95, 0, 0.5)
                bogen = [(L * i / 10, 6.0 + 0.95 * math.sin(math.pi * (0.12 + 0.76 * i / 10)) ) for i in range(11)]
                w.poly(BR, [(0, 5.95), (L, 5.95)] + bogen[::-1], 0.3)
                for p, q in zip(bogen, bogen[1:]):
                    w.on(HE).face([w.P(*p, 0.55), w.P(*q, 0.55), w.P(*q, -5), w.P(*p, -5)], (0, 1, 0))
                    w.on(HE).face([w.P(*p, 0.55), w.P(*q, 0.55), w.P(q[0], q[1] - 0.25, 0.55), w.P(p[0], p[1] - 0.25, 0.55)], w.V(0, 0, 1))
                schrift_an(w, 'NIBELUNGENHALLE', m, 6.2, 0.36, 0xb08d4a, 0.05, 0.31)
            f.danach.append(portalbau)
        elif f.marke == 'tor':
            f.offen('r', L / 2, 1.6, 0.6, 2.4, cols=1, rows=(), rahmen=0x4b3a30)
        elif f.marke == 'rund' and abs(f.n[0]) > 0.45:
            f.offen('b', L / 2, 1.4, 0.9, 2.2, cols=1, rows=(), rahmen=0x4b3a30, gewaende=(HE, 0.15, 0.06))
            f.lisene(BR, 0.2, 0.5, -1.5, 5.0, 0.3)
        f.band(HE, f.eck - 0.3, 0.35, 0.2)
    a.waende(regel)
    n = 22
    ringe(b, X, Z, BL, [(9.4, 5.5), (7.3, 6.0)], n)
    ringe(b, X, Z, BR, [(7.3, 5.9), (7.3, 6.7), (7.5, 6.75)], n)
    kuppel = [(7.5 * math.cos(math.radians(g)), 6.75 + 5.2 * math.sin(math.radians(g))) for g in (0, 14, 28, 42, 56, 70, 82)] + [(0.05, 12.0)]
    ringe(b, X, Z, BL, kuppel, n)
    for i in range(n):
        g = TAU * (i + 0.5) / n
        b.on(0x737b7f).tube([(X + r * math.cos(g), y + 0.03, Z + r * math.sin(g)) for r, y in kuppel[:-1]], 0.045, seg=3)
    for reihe, m, r in ((24, 8, 0.42), (62, 5, 0.3)):
        for i in range(m):
            g, t = TAU * (i + 0.5) / m, math.radians(reihe)
            c = (X + 7.5 * math.cos(t) * math.cos(g), 6.75 + 5.2 * math.sin(t), Z + 7.5 * math.cos(t) * math.sin(g))
            b.on(0x5d6468).ellipsoid(c, (r * 1.25, r, r * 1.25), 10, 6)
            b.on('spiegel#39464c').ellipsoid((c[0] + math.cos(g) * 0.12, c[1] + 0.14, c[2] + math.sin(g) * 0.12), (r, r * 0.95, r), 10, 6)
    b.dreh(BL, 0.4, -21.8, [(3.6, 5.0), (2.4, 5.9), (0.05, 6.3)], 12, False)
    freitreppe(Wand(b.on, (-2.6, 0.4), (2.6, 0.4)), 2.6, 5.0, 0.9, 5)
    for e in (-1, 1):
        gelaender(b, (e * 2.6, 0.9, 0.5), (e * 2.9, 0, 3.0), 0.95)
    return a.fertig()


# ---------------------------------------------------------------- Petersberg

def petersberg():
    GE, HE, DA = 'stoff#e4dcc0', 0xece7d6, 'schiefer#565b62'
    a = Amt('Petersberg-Hotel')
    b = a.b
    RX, RZ = -48.5, -46.0
    rund = lambda x, z: math.hypot(x - RX, z - RZ) < 14.2
    gew = dict(rahmen=WEISS, t=0.16, cols=2, rows=(0.66,))

    def regel(f):
        L, base = f.L, f.haus['base']
        if rund(*f.m) and f.eck < 10.6 or 9 < base < 10:
            f.mat = HE
            if L > 0.9:
                f.offen('r', L / 2, max(f.y0, 0) + 0.5, L - 0.3, f.eck - max(f.y0, 0) - 1.3, cols=max(1, round(L / 1.2)), rows=(0.33, 0.66), rahmen=WEISS, glas='spiegel#8ea6a4', t=0.1, luft=0.05)
            return
        f.mat = GE
        if L < 1.6 or f.eck - f.y0 < 2.2:
            return
        n = max(1, round((L - 0.8) / 3.3))
        y, s = 0.9, 0
        while y + 2.1 < f.eck - 0.4:
            if y > f.y0 + 0.2:
                f.reihe('b' if s == 0 and L > 8 else 'r', y, 1.7 if s == 0 else 1.25, 2.6 if s == 0 else 2.0, n=n, rand=0.4, **gew)
            y += 4.1 if s == 0 else 3.55
            s += 1
        if f.y0 < 3:
            f.band(HE, 4.5, 0.3, 0.14)
        if L > 5:
            f.quader(HE, max(0, f.y0), f.eck - 0.6, 0.6, (0.9, 0.55), 0.05)
        f.profil(HE, f.eck, 0.5, 0.35)
    a.waende(regel)
    a.dach = [d for d in a.dach if not (rund(d.m[0], d.m[2]) and d.y1 < 18)]
    a.daecher(DA, 0.4, 0.15, trauf=HE, rand=HE, flach='stein#b9b3a4', attika=0.9)
    for d in a.dach:
        n = int(traufe(d) / 3.3)
        if n > 1 and d.steil > 0.3 and d.y0 > 10.5 and d.flaeche > 12:
            a.gauben(d, [(i + 0.5) / n for i in range(n)], 1.2, 1.6, DA, WEISS, ein=0.9, bogen=0.15, spalten=2)
    # Rotunde mit gestuftem Glasdach
    KU, GL = 'blech#8fa39a', 'spiegel#9fb6b2'
    ringe(b, RX, RZ, HE, [(13.0, 9.6), (13.5, 9.8), (13.5, 10.4), (12.6, 10.4)], 32)
    ringe(b, RX, RZ, KU, [(12.8, 10.4), (9.6, 11.6)], 32)
    ringe(b, RX, RZ, GL, [(9.6, 11.6), (9.4, 12.8)], 32)
    ringe(b, RX, RZ, KU, [(9.8, 12.8), (6.6, 14.0)], 32)
    ringe(b, RX, RZ, GL, [(6.6, 14.0), (6.4, 15.0)], 32)
    ringe(b, RX, RZ, GL, [(6.8, 15.0), (3.4, 16.4), (0.05, 16.9)], 32)
    for i in range(16):
        g = TAU * i / 16
        c, s = math.cos(g), math.sin(g)
        b.on(WEISS).tube([(RX + c * r, y + 0.06, RZ + s * r) for r, y in ((12.8, 10.4), (9.6, 11.6), (9.4, 12.8), (9.8, 12.8), (6.6, 14.0), (6.4, 15.0), (6.8, 15.0), (3.4, 16.4), (0.1, 16.9))], 0.06, seg=3)
    # Kegeldach des Pavillons und Vorfahrt
    b.dreh(DA, 4.6, -30.6, [(5.3, 14.6), (3.0, 16.6), (0.05, 19.4)], 16, False)
    for x, z in ((-108, -86), (-41, -104), (18.2, -14.2), (-12.4, -14.2)):
        b.on(0xd6d6d2).tube([(x, 17 if x < -100 else 30, z), (x, 34 if x > -100 else 21, z)], 0.05, seg=5)
    for s in (1, -1):
        b.on('stoff#3f5f94').face([(-12.4, 33.8, -14.2), (-14.8, 33.6, -13.9), (-14.8, 32.2, -13.9), (-12.4, 32.4, -14.2)], (0, 0, s))
    # Terrasse vorn: Geländer und Kübel
    for p, q in (((-19.4, 0.3), (18.4, 0.3)),):
        gelaender(b, (p[0], 16.6, p[1]), (q[0], 16.6, q[1]), 0.5)
    return a.fertig()


def petersbergkapelle():
    PU, HE, DA = 'stoff#e6e3d9', 'stein#98907f', 'schiefer#50555b'
    a = Amt('Petersbergkapelle')
    b, k = a.b, a.koerper
    a.leer()
    k(-5.1, 5.3, -17.0, 0, -0.5, 7.4, 6.0, marke='schiff', ohne='h')
    chorschluss(a, [(5.3, -17), (3.2, -20.4), (0.1, -21.6), (-3.0, -20.4), (-5.1, -17)], -0.5, 7.4, (0.1, 13.4, -17), 'chor')

    def regel(f):
        L = f.L
        f.mat = PU
        f.sockel(HE, 0.8, 0.1)
        if f.n[1] > 0.9:
            f.offen('b', L / 2, 0.4, 1.6, 3.2, art='tuer', tuer=0x4a3524, t=0.4, gewaende=(HE, 0.28, 0.1, 'offen'), stufen=2)
            f.offen('b', L / 2, 8.6, 0.8, 1.5, art='blei', mass=HE, gewaende=(HE, 0.16, 0.06))
            for e in (-3.2, 3.2):
                f.offen('b', L / 2 + e, 2.6, 1.0, 2.6, art='blei', mass=HE, gewaende=(HE, 0.16, 0.06))
            f.giebel(HE, 0.16, 0.25)
        elif f.marke == 'schiff':
            f.reihe('b', 2.4, 1.3, 3.4, n=4, rand=0.8, art='blei', mass=HE, gewaende=(HE, 0.18, 0.06), t=0.35)
        else:
            f.offen('b', L / 2, 2.4, 1.1, 3.4, art='blei', mass=HE, gewaende=(HE, 0.18, 0.06), t=0.35)
        f.quader(HE, 0.8, f.eck - 0.4, 0.5, (0.7, 0.4), 0.04)
        f.profil(HE, f.eck, 0.4, 0.3) if f.n[1] < 0.9 else None
    a.waende(regel)
    a.daecher(DA, 0.45, 0.2, trauf=HE)
    dachreiter(b, 0.1, -13.2, 13.2, 0.85, 7.0, DA, 0x5b5650, 1.8)
    return a.fertig()


# ---------------------------------------------------------------- Königswinter

def talstation():
    BR, PU, RO, WE = 'stein#948b7b', 'stoff#d8d4ca', 0x9c4a4a, 0xdfe2e0
    a = Amt('Talstation-Drachenfelsbahn')
    b = a.b
    halle = lambda f: abs(f.m[0] + 33.7) < 0.6 and f.m[1] > -15 or 9.5 < f.haus['eave'] < 9.9 and f.haus['base'] > 4

    def regel(f):
        L = f.L
        if halle(f) or f.haus['base'] in (4.39,):
            return
        f.mat = BR
        if f.haus['base'] == 5.14:
            f.mat = 0x8b9490
            f.reihe('r', 8.0, 1.5, 1.5, schritt=3.0, cols=2, rows=(), rahmen=EISEN)
            f.band(0xc9ccc8, f.eck - 0.3, 0.4, 0.2)
        elif L > 4:
            f.mat = PU if f.n[1] < -0.5 else BR
            f.reihe('r', max(f.y0, f.haus['base']) + 2.0, 1.9, 2.2, schritt=3.6, cols=3, rows=(0.7,), rahmen=0x7c3f3f)
        f.band(0xc2bfb5, f.eck - 0.25, 0.3, 0.15)
    a.waende(regel)
    a.daecher(lambda d: WE if d.y0 > 7 and d.haus['base'] != 5.14 else 0x6f7a55, 0.3, 0.15, trauf=0xb9bcb8, rand=0xb9bcb8, attika=0.25, nur=lambda d: d.haus['base'] != 4.39)
    # Hallenmund: rote Leimbinder, dunkle Tiefe, Zahnstangengleise bis in die Halle
    for j in range(5):
        x = -33.9 + 5.4 * j
        P = [(x, min(5.0 + 8.0 * math.sin(math.pi * i / 14) ** 0.55 * (1 if 0 < i < 14 else 0), 13.0 - 0.4 * abs(-6.4 + 15.4 * i / 14)), -15.4 + 15.4 * i / 14) for i in range(15)]
        for p, q in zip(P, P[1:]):
            b.on(RO).face([(p[0], min(p[1], 12.9), p[2]), (q[0], min(q[1], 12.9), q[2]), (q[0], min(q[1], 12.9) - 0.75, q[2]), (p[0], min(p[1], 12.9) - 0.75, p[2])], (-1, 0, 0))
            b.on(RO).face([(p[0], min(p[1], 12.9) - 0.75, p[2]), (q[0], min(q[1], 12.9) - 0.75, q[2]), (q[0] + 0.4, min(q[1], 12.9) - 0.75, q[2]), (p[0] + 0.4, min(p[1], 12.9) - 0.75, p[2])], (0, -1, 0))
    b.on(0x2b2b2a).face([(-7.0, 5, -15.4), (-7.0, 5, -0.2), (-7.0, 10.1, -0.2), (-7.0, 10.1, -15.4)], (-1, 0, 0))
    for zz, n in ((-15.35, 1), (-0.15, -1)):
        b.on('stein#7f7666').face([(-33.8, 4.6, zz), (-7, 4.6, zz), (-7, 10.6, zz), (-33.8, 10.6, zz)], (0, 0, n))
    # Dampflok unter dem Schutzdach
    EI, TU, RT = 0x565d62, 0x4f9a90, 0x8f4038
    X, Z, Y = -35.0, -32.9, 5.0
    b.quader('stein#8d8a83', X - 4.6, X + 4.6, 3.4, 4.75, Z - 2.2, Z + 2.2)
    for x in (X - 3.9, X, X + 3.9):
        for z in (Z - 2.0, Z + 2.0):
            b.quader(EI, x - 0.09, x + 0.09, 4.7, 9.7, z - 0.09, z + 0.09)
    for z in (Z - 2.0, Z + 2.0):
        for y in (9.0, 9.7):
            b.on(EI).tube([(X - 4.2, y, z), (X + 4.2, y, z)], 0.06, seg=4)
        for i in range(12):
            b.on(EI).tube([(X - 4.2 + 0.7 * i, 9.0 + 0.7 * (i % 2), z), (X - 3.5 + 0.7 * i, 9.7 - 0.7 * (i % 2), z)], 0.035, seg=3)
    b.on(0x9aa09e).face([(X - 4.5, 9.8, Z - 2.5), (X + 4.5, 9.8, Z - 2.5), (X + 4.5, 10.2, Z), (X - 4.5, 10.2, Z)], (0, 1, 0))
    b.on(0x9aa09e).face([(X - 4.5, 9.8, Z + 2.5), (X + 4.5, 9.8, Z + 2.5), (X + 4.5, 10.2, Z), (X - 4.5, 10.2, Z)], (0, 1, 0))
    b.on(0x6d7371).face([(X - 4.5, 9.78, Z - 2.5), (X + 4.5, 9.78, Z - 2.5), (X + 4.5, 9.78, Z + 2.5), (X - 4.5, 9.78, Z + 2.5)], (0, -1, 0))
    for z in (Z - 0.5, Z + 0.5):
        b.quader(0x5b5148, X - 4.4, X + 4.4, 4.75, 4.9, z - 0.04, z + 0.04)
    b.quader(RT, X - 3.1, X + 2.9, 5.35, 5.65, Z - 0.75, Z + 0.75, True)
    b.on(0x26292b).tube([(X - 1.4, 6.9, Z), (X + 3.0, 6.7, Z)], 0.62, seg=12)
    b.on(0x33383b).tube([(X + 2.9, 6.7, Z), (X + 3.15, 6.69, Z)], 0.56, seg=12)
    for x0, x1, y0, y1, z0, z1 in ((-3.2, -1.3, 5.6, 7.1, -1.15, 1.15), (-1.3, 1.7, 5.7, 7.0, -1.15, -0.72), (-1.3, 1.7, 5.7, 7.0, 0.72, 1.15)):
        b.quader(TU, X + x0, X + x1, y0, y1, Z + z0, Z + z1, True)
    for x in (-3.15, -1.4):
        for z in (-1.1, 1.0):
            b.quader(TU, X + x, X + x + 0.1, 7.1, 8.2, Z + z, Z + z + 0.1)
    b.quader(0x2e3133, X - 3.4, X - 1.1, 8.2, 8.32, Z - 1.3, Z + 1.3, True)
    for x, r, y in ((2.5, 0.17, 8.3), (0.6, 0.26, 7.7), (-0.5, 0.22, 7.7)):
        b.dreh(0x26292b, X + x, Z, [(r, 7.1), (r, y), (r * 1.3, y + 0.05), (0.03, y + 0.08)], 10, False)
    for x, r in ((-2.4, 0.32), (-0.8, 0.45), (0.6, 0.45), (2.0, 0.45)):
        for z in (-0.62, 0.62):
            b.on(RT).tube([(X + x, 4.9 + r, Z + z - 0.06), (X + x, 4.9 + r, Z + z + 0.06)], r, seg=14)
            b.on(0x26292b).tube([(X + x, 4.9 + r, Z + z * 1.02 - 0.075), (X + x, 4.9 + r, Z + z * 1.02 + 0.075)], r * 0.55, seg=10)
    for z in (-0.85, 0.85):
        b.on(0x8b8f90).tube([(X - 0.8, 5.25, Z + z), (X + 2.0, 5.25, Z + z)], 0.05, seg=4)
        b.quader(0x26292b, X + 2.2, X + 3.0, 5.1, 5.7, Z + z - 0.2, Z + z + 0.2, True)
    for x in (-3.4, 3.15):
        b.quader(RT, X + x - 0.1, X + x + 0.1, 5.2, 5.65, Z - 1.1, Z + 1.1, True)
    return a.fertig()


def remigius():
    WE, GR, DA = 'stoff#e8e6de', 'stein#b3ada0', 'schiefer#6d7277'
    a = Amt('Remigiuskirche-Koenigswinter')
    b, k = a.b, a.koerper
    a.leer()
    k(-8.6, 8.4, -24.6, -0.4, -0.4, 14.0, art='offen', marke='schiff')
    k(-4.6, 4.5, -32.6, -24.6, -0.4, 14.0, 4.2, marke='chor', ohne='v')
    k(-8.4, -4.6, -32.2, -24.6, -0.4, 4.2, 1.2, 'r', 'pult', 'sakristei', ohne='vr')
    k(-3.9, 4.0, -40.0, -32.4, -0.4, 24.0, art='offen', marke='turm')
    A, B_, C, D = (-8.6, 14, -0.4), (8.4, 14, -0.4), (8.4, 14, -24.6), (-8.6, 14, -24.6)
    v, h = (-0.1, 22.2, -8.6), (-0.1, 22.2, -16.4)
    for p in ((A, B_, v), (B_, C, h, v), (C, D, h), (D, A, v, h)):
        a.dachflaeche(*p, marke='schiff')

    def regel(f):
        L, m = f.L, f.marke
        f.mat = WE
        f.sockel(GR, 0.9, 0.12)
        if m == 'schiff' and f.n[1] > 0.9:
            for u in (0.55, 5.2, L - 5.2, L - 0.55):
                f.lisene(GR, u, 1.0, 0.9, 12.6, 0.3)
            f.offen('r', L / 2, 0.5, 2.1, 4.4, art='tuer', tuer=0x4a3226, t=0.5, gewaende=(GR, 0.4, 0.18, 'offen'), sturz=(GR, 'gerade'), stufen=3)
            for u in (2.9, L - 2.9):
                f.offen('r', u, 1.6, 1.3, 3.2, cols=2, rows=(0.33, 0.66), rahmen=0x55504a, gewaende=(GR, 0.2, 0.08), t=0.35)
                f.offen('r', u, 6.6, 1.5, 4.0, art='blind', rahmen=WE, gewaende=(GR, 0.12, 0.05), t=0.12)
            f.offen('k', L / 2, 6.6, 2.9, 0, art='blei', mass=GR, gewaende=(GR, 0.4, 0.14), t=0.4)
            f.profil(GR, 14.0, 1.3, 0.6)
            def giebel():
                w, c, r = f.w, L / 2, 3.9
                P = [(c + r * math.cos(math.pi * i / 14), 14.0 + r * 0.86 * math.sin(math.pi * i / 14)) for i in range(15)]
                w.poly(WE, P, 0.1)
                w.on(WE).face([w.P(*p, -0.6) for p in P], w.V(0, 0, -1))
                for p, q in zip(P, P[1:]):
                    e = [(c + (x - c) * 1.1, 14 + (y - 14) * 1.12) for x, y in (p, q)]
                    w.poly(GR, [p, q, e[1], e[0]], 0.4)
                    w.on(GR).face([w.P(*e[0], 0.4), w.P(*e[1], 0.4), w.P(*e[1], -0.7), w.P(*e[0], -0.7)], (0, 1, 0))
                    w.on(GR).face([w.P(*p, 0.4), w.P(*q, 0.4), w.P(*q, 0.1), w.P(*p, 0.1)], (0, -1, 0))
                W.uhr(w, c, 15.5, 0.85, 0.12, blatt=0x7d5148, zeiger=0xd2b04a, rand=0xd2b04a)
                x, _, z = w.P(c, 0, -0.1)
                b.dreh(GR, x, z, [(0.45, 17.6), (0.3, 18.3), (0.55, 18.5), (0.4, 19.1), (0.05, 19.3)], 8, False)
            f.danach.append(giebel)
            return
        if m == 'turm':
            for y in (8.4, 16.4):
                f.band(GR, y, 0.4, 0.2)
            for u in (0.45, L - 0.45):
                f.lisene(GR, u, 0.8, 0.9, 23.2, 0.14)
            for y in (5.4, 12.4):
                f.offen('r', L / 2, y, 0.8, 1.6, cols=1, rows=(), rahmen=0x3f4548, gewaende=(GR, 0.15, 0.05))
            f.offen('b', L / 2, 18.0, 1.9, 3.8, art='lamellen', gewaende=(GR, 0.25, 0.1), t=0.5, rahmen=0x5f5b54, mass=GR)
            f.profil(GR, 24.0, 0.9, 0.55)
        elif m == 'sakristei':
            f.reihe('r', 1.3, 1.0, 1.6, schritt=3.0, cols=2, rows=(0.5,), rahmen=0x55504a, gewaende=(GR, 0.14, 0.05))
        else:
            if L > 5:
                n = 3 if L > 15 else 1
                f.reihe('b', 4.4, 1.8, 6.6, n=n, rand=1.0, art='blei', mass=0x55504a, gewaende=(GR, 0.25, 0.08), t=0.4)
                for u in [0.5, L - 0.5] + [1.0 + (L - 2.0) * i / n for i in range(1, n)]:
                    f.lisene(GR, u, 0.9, 0.9, 13.4, 0.3)
            f.profil(GR, 14.0, 0.7, 0.4)
    a.waende(regel)
    a.daecher(DA, 0.4, 0.2, trauf=GR)
    X, Z = 0.05, -36.2
    haube = [(5.9, 24.0), (5.2, 24.7), (4.9, 25.9), (3.9, 27.0), (2.2, 27.9), (1.75, 28.5)]
    b.dreh(DA, X, Z, haube, 8, False)
    b.dreh(0x4c4a46, X, Z, [(1.4, 28.4), (1.4, 30.0)], 8, False)
    for i in range(8):
        g = TAU * (i + 0.5) / 8
        b.on(WE).tube([(X + 1.5 * math.cos(g), 28.4, Z + 1.5 * math.sin(g)), (X + 1.5 * math.cos(g), 30.0, Z + 1.5 * math.sin(g))], 0.12, seg=4)
    b.dreh(DA, X, Z, [(1.95, 29.9), (1.7, 30.6), (0.7, 31.5), (0.3, 32.4), (0.05, 33.6)], 8, False)
    kreuz(b, X, 33.4, Z, 2.2, hahn=True)
    return a.fertig()


def christus():
    BR, HE, DA = 'klinker#8d7c6d', 'stein#b7a68d', 'schiefer#565b62'
    a = Amt('Christuskirche-Koenigswinter')
    b, k = a.b, a.koerper
    a.leer()
    k(-5.5, 5.5, -22.2, -5.4, -0.4, 10.4, 5.4, marke='schiff', ohne='h')
    chorschluss(a, [(5.5, -22.2), (3.1, -25.2), (-3.0, -25.2), (-5.5, -22.2)], -0.4, 10.4, (0, 15.8, -20), 'chor')
    k(-3.0, 3.0, -28.2, -25.0, -0.4, 6.2, 2.2, 'h', 'pult', 'sakristei', ohne='v')
    k(-2.75, 2.75, -5.6, 0, -0.4, 21.6, art='offen', marke='turm')
    a.vieleck(-3.6, -3.4, 1.25, 8, -0.4, 11.4, 3.0, marke='treppe')

    def regel(f):
        L, m = f.L, f.marke
        f.mat = BR
        gew = dict(art='blei', mass=HE, gewaende=(HE, 0.2, 0.07), t=0.4)
        f.sockel(HE, 0.8, 0.12)
        if m == 'turm':
            if f.n[1] > 0.9:
                portal(f, L / 2, 1.9, 4.4, HE, HE, 's', 0.8, 0x74402a, 2.2, 3, 0.45, 2, HE)
                f.offen('s', L / 2, 8.0, 1.7, 4.6, **gew)
                f.offen('k', L / 2, 14.0, 1.1, 0, art='blind', rahmen=0x9b5f54, gewaende=(HE, 0.14, 0.05))
            elif f.n[1] > -0.9:
                f.offen('k', L / 2, 14.0, 1.1, 0, art='blind', rahmen=0x9b5f54, gewaende=(HE, 0.14, 0.05))
            f.offen('s', L / 2, 16.3, 1.4, 4.0, art='lamellen', gewaende=(HE, 0.2, 0.07), t=0.5, rahmen=0x5a5854, mass=HE)
            for y in (7.0, 13.2, 15.6):
                f.band(HE, y, 0.25, 0.14)
            for u in (0.1, L - 0.1):
                f.strebe(BR, u, 14.6, 1.0, 0.8, HE, 4)
            f.band(HE, 21.2, 0.4, 0.4)
        elif m == 'schiff':
            if abs(f.n[0]) > 0.9:
                f.reihe('s', 3.0, 1.4, 5.4, n=4, rand=0.1, cols=2, **gew)
                for i in range(5):
                    f.strebe(BR, min(max(L * i / 4, 0.4), L - 0.4), 9.4, 1.2, 0.7, HE, 3)
            f.giebel(HE, 0.18, 0.3)
            f.band(HE, 10.0, 0.3, 0.14) if abs(f.n[0]) > 0.9 else None
        elif m == 'chor':
            f.offen('s', L / 2, 6.8 if f.n[1] < -0.9 else 3.0, 1.3, 2.8 if f.n[1] < -0.9 else 5.4, **gew)
            f.strebe(BR, 0.2, 9.2, 1.1, 0.7, HE, 3)
        elif m == 'treppe' and f.n[0] < 0.4:
            f.offen('r', L / 2, 4.0, 0.25, 1.2, art='dunkel', t=0.2)
            f.offen('r', L / 2, 8.4, 0.25, 1.2, art='dunkel', t=0.2)
            f.band(HE, 11.0, 0.3, 0.12)
    a.waende(regel)
    a.daecher(DA, 0.35, 0.1, trauf=HE)
    U = [(-3.3, 0.55), (3.3, 0.55), (3.3, -6.15), (-3.3, -6.15)]
    O = [(-2.0, -0.8), (2.0, -0.8), (2.0, -4.8), (-2.0, -4.8)]
    W.zone(b.on, DA, U, U, O, 21.6, 23.6)
    b.dreh(DA, 0, -2.8, [(2.3, 23.2), (1.7, 25.4), (0.05, 36.0)], 8, False)
    kreuz(b, 0, 35.8, -2.8, 1.8, hahn=True)
    return a.fertig()


def rathaus():
    WE, HE, DA = 'stoff#e9e8e2', 0xd9d8d0, 'blech#7f9288'
    a = Amt('Rathaus-Koenigswinter')
    b, k = a.b, a.koerper
    a.leer()
    k(-10.6, 10.6, -19.6, 0, -0.4, 11.4, art='offen', marke='haus')
    k(-10.6, -5.8, -1.0, 1.25, -0.4, 11.4, art='offen', marke='risalit', ohne='h')
    k(-17.2, -10.6, -7.0, 0.6, -0.4, 4.6, art='flach', marke='anbau')
    k(-17.4, -10.2, 0.6, 11.1, -0.4, 4.6, art='flach', marke='anbau', ohne='h')
    a.ring([(-1.9, 0), (-1.2, 1.45), (0.8, 1.45), (1.5, 0)], 0, 13.2, 'erker', 2, (3,))
    gew = dict(gewaende=(HE, 0.2, 0.08), t=0.22, cols=2, rows=(0.68,), rahmen=0xd8d6cc)

    def regel(f):
        L, m = f.L, f.marke
        f.mat = WE
        if m == 'anbau':
            f.reihe('r', 1.0, 1.6, 2.2, schritt=2.8, cols=2, rows=(), rahmen=EISEN)
            return
        f.sockel(HE, 0.9, 0.12)
        if m == 'erker':
            if L > 1.8:
                f.offen('r', L / 2, 0.5, 1.35, 3.4, art='glastuer', rahmen=WEISS, t=0.3, gewaende=(HE, 0.14, 0.06, 'offen'), stufen=2)
            f.offen('g', L / 2, 6.4, min(1.2, L * 0.62), 2.8, **{**gew, 'cols': 1})
        else:
            vorn = f.n[1] > 0.9
            us = [u for u in ([1.6, L - 1.6] if m == 'risalit' and vorn else [L / 2] if L < 3 else f.achsen(2.75, rand=0.6)) if not (vorn and m == 'haus' and (u < 5.6 or 8.4 < u < 12.4))]
            for u in us:
                f.offen('g', u, 1.5, 1.25, 2.8, **gew)
                f.offen('g', u, 6.4, 1.25, 2.8, **gew, sturz=(HE, 'giebel' if m == 'risalit' else 'gerade'))
        f.band(HE, 5.0, 0.35, 0.18)
        f.band(HE, 5.7, 0.2, 0.12)
        f.fugen(0xc9c8bf, 1.1, 4.8, 0.45) if L > 3 else None
        f.quader(HE, 5.9, 10.4, 0.5, (0.6, 0.4), 0.05) if m != 'erker' else None
        f.profil(HE, f.eck, 0.9, 0.55)
        f.zahn(HE, f.eck - 0.75, 0.5, 0.22, 0.3)
    a.waende(regel)
    mansard(a, [(-10.6, 0), (10.6, 0), (10.6, -19.6), (-10.6, -19.6)], 11.4, 2.9, 1.9, DA, 0x76746e)
    a.daecher(DA, 0.3, 0.15, trauf=HE, attika=0.3)
    # Kuppelhaube des Erkers, Ziergiebel über dem Risalit, Gauben
    b.dreh(DA, -0.2, 0.3, [(1.95, 13.2), (1.8, 14.2), (1.1, 15.2), (0.4, 15.7), (0.05, 17.0)], 8, False)
    w = Wand(b.on, (-10.6, 1.3), (-5.8, 1.3))
    ziergiebel(w, 0, w.L, 11.4, 6.2, WE, HE, 'glas')
    w2 = Wand(b.on, (4.2, 0.05), (8.6, 0.05))
    ziergiebel(w2, 0, w2.L, 11.4, 4.6, WE, HE, 'glas')
    for d in a.dach:
        if d.marke == 'mansard':
            us = [0.42, 0.62] if d.n[2] > 0.3 else [0.14, 0.38, 0.62, 0.86]
            a.gauben(d, us[:1] if d.n[2] > 0.3 else us, 1.5, 1.9, DA, WEISS, ein=0.5, bogen=0.25, spalten=2)
    b.quader('spiegel#a5b5ba', -3.4, 3.0, 14.3, 15.2, -15.5, -8.0, True)
    for x, z in ((-7.5, -12), (7.6, -9), (0.0, -17.6)):
        b.quader('klinker#8a6a5c', x - 0.5, x + 0.5, 14, 17, z - 0.35, z + 0.35, True)
    return a.fertig()


def ziergiebel(w, u0, u1, y, h, mat, hell, glas=G, dick=0.4, fenster=True):
    """Geschweifter Giebel (Neorenaissance/Neobarock) mit Voluten, Fenster und Aufsatz"""
    from mathutils import Vector
    from mathutils.geometry import tessellate_polygon
    m, b = (u0 + u1) / 2, (u1 - u0) / 2
    halb = [(1.0, 0.0), (1.0, 0.14), (0.86, 0.17), (0.78, 0.26), (0.66, 0.42), (0.62, 0.52), (0.62, 0.60), (0.5, 0.64), (0.42, 0.72), (0.36, 0.82), (0.24, 0.92), (0.1, 0.98)]
    P = [(m + b * x, y + h * v) for x, v in halb] + [(m - b * x, y + h * v) for x, v in halb[::-1]]
    for t in tessellate_polygon([[Vector((p[0], p[1], 0)) for p in P]]):
        w.poly(mat, [P[i] for i in t], 0.04)
        w.on(mat).face([w.P(*P[i], -dick) for i in t], w.V(0, 0, -1))
    for p, q in zip(P[1:], P[2:]):
        w.on(hell).face([w.P(*p, 0.18), w.P(*q, 0.18), w.P(*q, -dick - 0.05), w.P(*p, -dick - 0.05)], w.V(q[1] - p[1], p[0] - q[0] + 0.01, 0))
        n = math.dist(p, q) or 1
        d = ((p[1] - q[1]) / n * 0.16, (q[0] - p[0]) / n * 0.16)
        w.poly(hell, [p, q, (q[0] + d[0], q[1] + d[1]), (p[0] + d[0], p[1] + d[1])], 0.18)
    for v, k in ((0.0, 1.0), (0.53, 0.66)):
        w.bar(hell, m - b * k, m + b * k, y + h * v, y + h * v + 0.2, -dick, 0.26, back=True)
    w.bar(hell, m - 0.22, m + 0.22, y + h * 0.97, y + h + 0.5, -dick, 0.12, back=True)
    for e in (-1, 1):
        x, _, z = w.P(m + e * b * 0.93, 0, -dick / 2)
        w.on(hell).tube([(x, y + h * 0.14, z), (x, y + h * 0.3, z)], 0.14, seg=6)
    if fenster:
        br, hh = min(1.9, b * 0.8), h * 0.3
        R = umriss_b(m, y + h * 0.1, br, hh + 0.5)
        w.poly(hell, umriss_b(m, y + h * 0.1, br, hh + 0.5, 0.16), 0.1)
        w.poly(glas, R, 0.13)
        w.bar(WEISS, m - 0.05, m + 0.05, y + h * 0.1, y + h * 0.1 + hh, 0.13, 0.17)


def umriss_b(u, y, br, h, k=0.0):
    from bonn_amt import umriss
    return umriss('b', u, y, br, h, k)


def duesseldorf():
    WE, HE, DA, GR = 'stoff#e7e5dc', 'stein#a5a093', 'schiefer#575c62', 0x4f5558
    a = Amt('Duesseldorfer-Hof')
    b, k = a.b, a.koerper
    a.leer()
    k(-16.2, 5.0, -15.2, 0, 0, 14.6, art='offen', marke='alt')
    k(5.6, 26.0, -34.0, -18.2, 0, 19.6, art='offen', marke='neu')
    k(-4.0, 5.6, -44.0, -15.2, 0, 9.4, 4.0, marke='mitte', ohne='v')
    k(5.0, 25.6, -18.2, 0, -0.4, 3.6, art='flach', marke='terrasse', ohne='hl')
    gew = dict(gewaende=(HE, 0.16, 0.06), t=0.2, cols=2, rows=(0.66,), rahmen=WEISS)

    def regel(f):
        L, m, vorn = f.L, f.marke, f.n[1] > 0.9
        f.mat = WE
        if m == 'terrasse':
            f.mat = 'stein#8d8678'
            return
        f.sockel(HE, 1.0, 0.12)
        if m == 'alt':
            f.quader(HE, 0.6, 14.0, 0.55, (0.95, 0.55), 0.06)
            us = f.achsen(n=7 if vorn else None, schritt=2.9, rand=0.8)
            for i, u in enumerate(us):
                f.offen('g', u, 1.6, 1.3, 2.5, **gew)
                f.offen('g', u, 5.9, 1.25, 2.4, **gew)
                f.offen('g', u, 10.2, 1.25, 2.2, **gew)
                if vorn and i in (1, 3, 5):
                    balkon(f, u, 2.0, 5.8, 1.0, HE, GR)
                    balkon(f, u, 2.0, 10.1, 1.0, HE, GR)
            for y in (4.9, 9.3):
                f.band(HE, y, 0.25, 0.12)
        elif m == 'neu':
            us = f.achsen(n=6 if vorn else None, schritt=3.0, rand=0.8)
            for i, u in enumerate(us):
                for s, y in enumerate((1.6, 5.3, 8.9, 12.5, 16.1)):
                    f.offen('b' if s == 0 else 'r', u, y, 1.3, 2.4 if s < 4 else 2.0, **gew)
                    if vorn and 0 < s < 4 and i in (0, 2, 3, 5):
                        balkon(f, u, 1.9, y - 0.1, 0.9, 0xd9d7cd, GR)
            f.band(HE, 4.6, 0.3, 0.16)
            f.band(HE, 15.4, 0.3, 0.16)
        else:
            f.reihe('r', 1.4, 1.2, 1.8, schritt=3.4, **gew)
            f.reihe('r', 5.2, 1.2, 1.8, schritt=3.4, **gew)
        f.profil(HE, f.eck, 0.7, 0.5)
    a.waende(regel)
    mansard(a, [(-16.2, 0), (5.0, 0), (5.0, -15.2), (-16.2, -15.2)], 14.6, 3.6, 1.9, DA, 'schiefer#63686d', oben=2.6)
    mansard(a, [(5.6, -18.2), (26.0, -18.2), (26.0, -34.0), (5.6, -34.0)], 19.6, 4.2, 2.2, DA, FLACH, 'mansard2')
    a.daecher(DA, 0.35, 0.15, trauf=HE, rand=HE, attika=0.9, flach='stein#a8a294')
    for d in a.dach:
        if d.marke.startswith('mansard') and d.flaeche > 25:
            n = 4 if d.marke == 'mansard' else 5
            a.gauben(d, [(i + 0.5) / n for i in range(n) if not (d.marke == 'mansard2' and d.n[2] > 0.3 and i == 2)], 1.3, 1.9, DA, WEISS, ein=0.7, bogen=0.2, spalten=2)
    w = Wand(b.on, (12.6, -18.1), (19.0, -18.1))
    ziergiebel(w, 0, w.L, 19.6, 5.4, WE, HE, 'glas')
    w = Wand(b.on, (-9.6, 0.1), (-1.6, 0.1))
    w.poly(WE, [(0, 14.6), (w.L, 14.6), (w.L / 2, 17.0)], 0.1)
    for p, q in (((0, 14.6), (w.L / 2, 17.0)), ((w.L / 2, 17.0), (w.L, 14.6))):
        w.on(HE).face([w.P(*p, 0.4), w.P(*q, 0.4), w.P(*q, -2.4), w.P(*p, -0.2)], (0, 1, 0))
        w.poly(HE, [(p[0], p[1] - 0.3), (q[0], q[1] - 0.3), q, p], 0.4)
    for x, z in ((-12, -8), (1.5, -8), (10, -29), (22, -29)):
        y = 17.5 if x < 5 else 23.6
        b.quader('klinker#8a7468', x - 0.6, x + 0.6, y, y + 4.2, z - 0.4, z + 0.4, True)
    schrift_an(Wand(b.on, (5.6, -18.05), (26, -18.05)), 'RHEINBLICK', 10.2, 15.55, 0.7, 0x6d5a38, 0.12, 0.2)
    for p, q in (((5.2, -0.2), (25.4, -0.2)), ((25.4, -0.2), (25.4, -18))):
        gelaender(b, (p[0], 4.5, p[1]), (q[0], 4.5, q[1]), 0.4)
    return a.fertig()


def rheinhotel():
    SA, HE, DA, WE = 'stein#9c8a6c', 'stein#ac9c80', 'schiefer#5b5f63', 0xe9e8e3
    a = Amt('Rheinhotel-Koenigswinter')
    b, k = a.b, a.koerper
    a.leer()
    k(-10.8, 13.4, -28.4, 0, 0, 17.8, art='offen', marke='haus')
    k(-10.6, 8.4, -0.5, 4.0, 0, 4.4, art='flach', marke='vorbau', ohne='h')
    TX, TZ, TR = 10.8, -0.3, 2.7
    a.vieleck(TX, TZ, TR, 12, 0, 22.0, marke='turm')
    gew = dict(gewaende=(HE, 0.2, 0.09), t=0.3, cols=2, rows=(0.66,), rahmen=0xdcd9ce)

    def regel(f):
        L, m, vorn = f.L, f.marke, f.n[1] > 0.9
        f.mat = SA
        if m == 'vorbau':
            f.mat = WE
            f.offen('r', L / 2, 0.8, L - 0.4, 2.9, cols=max(2, round(L / 1.1)), rows=(0.72,), rahmen=WEISS, t=0.12, luft=0.05)
            return
        f.sockel(HE, 0.9, 0.14)
        if m == 'turm':
            for s, y in enumerate((1.2, 5.4, 9.2, 13.0, 18.6)):
                f.offen('b' if s in (1, 4) else 'r', L / 2, y, 0.86, 2.4, **{**gew, 'cols': 1, 'gewaende': (HE, 0.1, 0.07)})
            for y in (4.4, 8.3, 12.2, 16.6, 17.4):
                f.band(HE, y, 0.3, 0.2)
            f.profil(HE, 22.0, 0.6, 0.45)
            return
        us = f.achsen(n=6 if vorn else None, schritt=3.0, rand=1.0 if not vorn else 0.9)
        for i, u in enumerate(us):
            if vorn and u > L - 5.4:
                continue
            f.offen('r', u, 1.2, 1.4, 2.6, **gew) if not vorn else None
            for s, y in enumerate((5.6, 9.4, 13.2)):
                f.offen('g', u, y, 1.4, 2.5, **gew, sturz=(HE, 'segment') if s == 0 else None)
                if vorn and i in (1, 2, 3):
                    balkon(f, u, 2.1, y - 0.1, 1.0, HE, 0xd6d5cd)
        for y in (4.6, 8.5, 12.4):
            f.band(HE, y, 0.3, 0.16)
        f.quader(HE, 1, 17, 0.6, (0.9, 0.55), 0.07)
        f.profil(HE, f.eck, 0.8, 0.5)
    a.waende(regel)
    mansard(a, [(-10.8, 0), (13.4, 0), (13.4, -28.4), (-10.8, -28.4)], 17.8, 3.8, 2.0, DA, DA, oben=2.4)
    a.daecher(DA, 0.35, 0.15, trauf=HE, rand=WEISS, attika=0.35, flach=0xc9cbc8)
    for d in a.dach:
        if d.marke == 'mansard':
            a.gauben(d, [0.1, 0.62] if d.n[2] > 0.3 else [0.12, 0.3, 0.5, 0.7, 0.88], 1.4, 2.0, DA, WEISS, ein=0.7, bogen=0.15, spalten=2)
    w = Wand(b.on, (-7.0, 0.1), (3.4, 0.1))
    w.bar(SA, 0, w.L, 17.8, 19.2, -0.4, 0.04, back=True)
    ziergiebel(w, 0, w.L, 19.2, 7.6, SA, HE, 'glas')
    for e in (-3.2, -1.1, 1.1, 3.2):
        w.bar(HE, w.L / 2 + e - 0.75, w.L / 2 + e + 0.75, 17.9, 19.3, 0.04, 0.12)
        w.q('glas', w.L / 2 + e - 0.55, w.L / 2 + e + 0.55, 18.05, 19.2, 0.14)
    for e in (-0.9, 0, 0.9):
        w.bar(HE, w.L / 2 + e - 0.38, w.L / 2 + e + 0.38, 23.5, 25.1, 0.04, 0.12)
        w.q('glas', w.L / 2 + e - 0.26, w.L / 2 + e + 0.26, 23.65, 24.95, 0.14)
    w.on(DA).face([w.P(0.6, 19, -0.4), w.P(w.L / 2, 25.2, -0.4), w.P(w.L / 2, 25.2, -9), w.P(0.6, 19, -2.2)], w.V(-1, 1, 0))
    w.on(DA).face([w.P(w.L - 0.6, 19, -0.4), w.P(w.L / 2, 25.2, -0.4), w.P(w.L / 2, 25.2, -9), w.P(w.L - 0.6, 19, -2.2)], w.V(1, 1, 0))
    b.dreh(DA, TX, TZ, [(3.1, 22.0), (2.9, 23.0), (2.2, 24.3), (1.3, 25.0), (1.2, 25.6)], 12, False)
    b.dreh(DA, TX, TZ, [(1.3, 25.6), (0.9, 26.3), (0.05, 27.4)], 12, False)
    for i in range(6):
        g = TAU * i / 6
        W.gaube(b, Wand(b.on, (TX + math.sin(g - 0.25) * 2.9, TZ + math.cos(g - 0.25) * 2.9), (TX + math.sin(g + 0.25) * 2.9, TZ + math.cos(g + 0.25) * 2.9)), 0.72, 22.4, 0.8, 1.1, 0.8, DA, DA, WEISS, bogen=0.15, o=0.0, spalten=1, sprossen=())
    ringe(b, TX, TZ, WE, [(3.6, 4.0), (3.6, 4.5), (2.6, 4.7)], 12)
    schrift_an(Wand(b.on, (-10.6, 4.06), (8.4, 4.06)), 'HOTEL AM STROM', 9.5, 3.85, 0.45, 0x6d5a38, 0.08, 0.1)
    return a.fertig()


def grossesrheinhotel():
    WE, HE, OK, DA = 'stoff#eae8df', 0xd8d5c9, 'stoff#d3bf94', 'schiefer#5d6266'
    a = Amt('Grosses-Rheinhotel')
    b = a.b
    gew = dict(rahmen=WEISS, t=0.16, cols=2, rows=(0.66,))

    def regel(f):
        L = f.L
        u, o = f.geteilt(16.4) if f.eck > 17 else (None, None)
        if u is None:
            f.mat = WE
            return
        u.mat, o.mat = (OK if f.richtung(0, 1, 20) and f.m[1] > -0.4 and L > 6 else WE), DA
        if L < 1.4:
            return
        u.sockel(0xb9b4a6, 0.9, 0.1)
        us = f.achsen(3.1, rand=0.5)
        for i, x in enumerate(us):
            for s, y in enumerate((1.3, 5.0, 8.6, 12.2)):
                u.offen('b' if s == 0 else 'r', x, y, 1.7 if s == 0 else 1.35, 2.6 if s == 0 else 2.2, **gew, gewaende=(HE, 0.14, 0.05))
                if s and i % 2 == 0 and L > 7:
                    balkon(u, x, 2.4, y - 0.1, 1.0, HE, EISEN)
            o.offen('r', x, 17.0, 1.3, 1.7, **gew, gewaende=(WEISS, 0.18, 0.3))
        u.band(HE, 4.3, 0.3, 0.14)
        o.band(HE, 16.4, 0.45, 0.5)
    a.waende(regel)
    a.daecher(DA, 0.15, 0.1, trauf=0x5d6266, flach='schiefer#676b6e')
    for x0, x1 in ((-7.6, 7.6), (20.4, 35.4)):
        w = Wand(b.on, (x0, 0.12), (x1, 0.12))
        m = w.L / 2
        P = [(m + 4.2 * math.cos(math.pi * i / 12), 16.6 + 3.8 * math.sin(math.pi * i / 12)) for i in range(13)]
        w.poly(OK, P, 0.25)
        for p, q in zip(P, P[1:]):
            w.on(HE).face([w.P(*p, 0.5), w.P(*q, 0.5), w.P(*q, -2.5), w.P(*p, -2.5)], (0, 1, 0))
        w.poly('glas', [(m + 2.4 * math.cos(math.pi * i / 12), 17.1 + 2.2 * math.sin(math.pi * i / 12)) for i in range(13)], 0.3)
        for u in (m - 0.8, m + 0.8):
            w.bar(WEISS, u - 0.05, u + 0.05, 17.1, 19.1, 0.3, 0.34)
    return a.fertig()


def werksverwaltung():
    BR, HE = 'klinker#7f5447', 0xd3cebf
    a = Amt('Werksverwaltung-Koenigswinter')
    b, k = a.b, a.koerper
    a.leer()
    k(-19.5, 23.0, -16.3, -2.3, -0.4, 25.0, art='flach', marke='haus')
    k(17.0, 23.0, -19.6, -16.3, -0.4, 25.0, art='flach', marke='treppe', ohne='v')
    k(-16.4, 19.6, -15.0, -5.6, 25.0, 28.0, art='flach', marke='staffel')

    def regel(f):
        L = f.L
        f.mat = BR
        if f.marke == 'staffel':
            f.mat = HE
            f.reihe('r', 25.7, 1.6, 1.5, schritt=2.4, cols=2, rows=(), rahmen=EISEN)
            return
        lang = f.marke == 'haus' and abs(f.n[1]) > 0.9
        if lang:
            u0, u1 = (3.2, L - 3.2)
            n = 13
            t = (u1 - u0) / n
            for i in range(n):
                for s in range(8):
                    if s == 0 and i in (5, 6, 7) and f.n[1] > 0:
                        continue
                    f.offen('r', u0 + t * (i + 0.5), 1.4 + 2.95 * s, t - 0.75, 1.75, cols=2, rows=(), rahmen=WEISS, t=0.18)
            for i in range(n + 1):
                f.lisene(HE, u0 + t * i, 0.42, 0.6, 24.4, 0.28)
        elif f.marke == 'haus':
            for s in range(8):
                f.offen('r', L / 2, 1.4 + 2.95 * s, 1.6, 1.75, cols=2, rows=(), rahmen=WEISS, t=0.18)
            for u in (L / 2 - 1.3, L / 2 + 1.3):
                f.lisene(HE, u, 0.3, 0.6, 24.4, 0.2)
        f.band(HE, f.eck - 0.3, 0.45, 0.9)
    a.waende(regel)
    a.daecher(0x85888a, 0.3, 0.1, rand=HE, attika=0.3, flach=0x85888a)
    b.quader(HE, -4.6, 4.4, 3.2, 3.5, -2.3, 1.4, True)
    b.quader('spiegel#63777f', -3.4, 3.2, 0.2, 3.2, -2.3, -1.6)
    for x in (-4.2, -1.4, 1.2, 4.0):
        b.quader(HE, x - 0.12, x + 0.12, -0.2, 3.2, 0.9, 1.14)
    b.quader('stein#a19c90', -5, 4.8, -0.4, 0.2, -2.3, 1.8, True)
    b.quader(0xb9b6ac, 3.0, 8.6, 28.2, 29.6, -12, -9, True)
    b.on(0xd6d6d2).tube([(1.6, 28.2, -10), (1.6, 35.0, -10)], 0.05, seg=5)
    for i, c in enumerate((0xdcdcd6, 'stoff#44659a', 'stoff#8c4a44')):
        x = 8 + 2.0 * i
        b.on(0xd6d6d2).tube([(x, -0.3, 3.4), (x, 7.5, 3.4)], 0.05, seg=5)
        for s in (1, -1):
            b.on(c).face([(x, 7.3, 3.4), (x + 0.9, 7.2, 3.5), (x + 0.9, 5.2, 3.5), (x, 5.3, 3.4)], (0, 0, s))
    return a.fertig()


def laurentius():
    WE, TU, HE, DA = 'stoff#e8e6de', 'stein#a8987e', 'stein#8f8672', 'schiefer#686d70'
    a = Amt('Laurentiuskirche-Oberdollendorf')
    b, k = a.b, a.koerper
    a.felder = [f for f in a.felder if not (f.m[1] < -26.2 and -4.9 < f.m[0] < 4.0) and not f.y0 > 11.9]
    a.dach = [d for d in a.dach if not (d.m[2] < -26.4 and d.m[0] > -4.6)]
    X0, X1, Z0, Z1, E, S = -4.5, 1.5, -32.0, -26.3, 19.1, 29.4
    g = (E + S) / 2
    a.ring([(X0, Z1), (X1, Z1), (X1, Z0), (X0, Z0)], -0.4, E, 'turm', 2, (), {0: g, 1: g, 2: g, 3: g})
    mx, mz = (X0 + X1) / 2, (Z0 + Z1) / 2
    M = [(mx, g, Z1), (X1, g, mz), (mx, g, Z0), (X0, g, mz)]
    C = [(X1, E, Z1), (X1, E, Z0), (X0, E, Z0), (X0, E, Z1)]
    for i in range(4):
        a.dachflaeche(C[i], M[(i + 1) % 4], (mx, S, mz), M[i], marke='helm')
    a.vieleck(2.1, -28.4, 1.45, 10, -0.4, 12.6, 3.0, marke='rund')
    a.vieleck(-1.4, -31.6, 2.6, 12, -0.4, 6.4, 1.6, marke='apsis')

    def regel(f):
        L, m = f.L, f.marke
        if m == 'turm':
            unten, oben = f.geteilt(6.6)
            unten.mat, oben.mat = HE, TU
            for q in (oben,):
                for y in (12.2, 18.6):
                    q.band(HE, y, 0.3, 0.16)
                for e in (-0.95, 0, 0.95):
                    q.offen('b', L / 2 + e, 13.9, 0.62, 2.2 if e else 2.5, art='lamellen', t=0.45, rahmen=0x5a5854, cols=1, gewaende=(HE, 0.1, 0.05))
                q.offen('b', L / 2 - 0.42, 20.0, 0.6, 1.5, art='lamellen', t=0.4, rahmen=0x5a5854, cols=1, gewaende=(HE, 0.1, 0.05))
                q.offen('b', L / 2 + 0.42, 20.0, 0.6, 1.5, art='lamellen', t=0.4, rahmen=0x5a5854, cols=1, gewaende=(HE, 0.1, 0.05))
                q.fries(HE, 12.2, 0.6, 0.5, 0.12)
                q.quader(HE, 6.8, 18.4, 0.5, (0.7, 0.45), 0.04)
                q.giebel(HE, 0.2, 0.3)
        elif m == 'rund':
            f.mat = TU
            f.band(HE, 12.2, 0.4, 0.15)
            f.offen('r', L / 2, 7.5, 0.22, 0.9, art='dunkel', t=0.15) if f.n[0] > 0.8 else None
        elif m == 'apsis':
            f.mat = HE
            f.band(TU, 6.0, 0.4, 0.15)
        else:
            f.mat = WE
            f.sockel(HE, 0.9, 0.1)
            if L > 4 and f.eck > 7:
                f.reihe('b', 3.0, 1.7, 4.6, schritt=4.6, rand=0.6, art='blei', mass=HE, gewaende=(HE, 0.28, 0.08), t=0.4)
            f.quader(HE, 0.9, f.eck - 0.4, 0.5, (0.6, 0.4), 0.04) if L > 6 else None
            f.band(HE, f.eck - 0.35, 0.35, 0.2)
    a.waende(regel)
    a.daecher(DA, 0.4, 0.12, trauf=HE)
    kreuz(b, mx, S - 0.1, mz, 2.0, hahn=True)
    return a.fertig()


def hirschburg():
    BR, SA, HE, DA = 'klinker#9a7057', 'stein#a07f68', 'stein#b59a80', 'schiefer#8595a0'
    a = Amt('Hirschburg')
    b, k = a.b, a.koerper
    a.leer()
    k(-9.6, 12.6, -12.4, -1.0, 0, 13.4, art='offen', marke='haus')
    k(1.4, 5.8, -3.0, 1.8, 0, 21.0, art='offen', marke='turm')
    k(-9.8, -5.6, -2.0, -0.6, 0, 13.6, art='offen', marke='eck', ohne='h')
    k(-6.5, 5.5, -16.2, -12.4, 0, 8.4, art='flach', marke='hinten', ohne='v')
    a.ring([(1.2, 1.8), (2.2, 4.3), (5.0, 4.3), (6.0, 1.8)], 0, 12.6, 'erker', 2, (3,))
    a.vieleck(13.6, -9.0, 1.9, 12, 0, 15.6, marke='rund')
    gew = dict(gewaende=(SA, 0.2, 0.08), t=0.3, cols=2, rows=(0.66,), rahmen=0x3f3833)

    def regel(f):
        L, m, vorn = f.L, f.marke, f.n[1] > 0.9
        f.mat = BR
        f.sockel(SA, 3.4, 0.16)
        f.quader(SA, 3.4, f.eck - 0.4, 0.5, (0.75, 0.45), 0.05)
        if m == 'haus' or m == 'hinten':
            for u in f.achsen(2.75, rand=0.8):
                if vorn and 9.8 < u < 16.4 or vorn and u < 4:
                    continue
                f.offen('b', u, 3.8, 1.5, 2.9, **gew)
                f.offen('b', u, 8.6, 1.5, 3.0, **gew)
        elif m == 'eck' and vorn:
            f.offen('b', L / 2, 4.0, 1.0, 2.4, **{**gew, 'cols': 1})
            f.offen('b', L / 2, 8.6, 1.0, 2.8, **{**gew, 'cols': 1})
        elif m == 'erker':
            f.offen('b', L / 2, 3.6, min(1.5, L * 0.6), 3.3, **gew)
            f.offen('b', L / 2, 8.4, min(1.2, L * 0.5), 2.8, **{**gew, 'cols': 1})
        elif m == 'turm':
            f.offen('b', L / 2 - 0.45, 14.8, 0.75, 2.0, **{**gew, 'cols': 1})
            f.offen('b', L / 2 + 0.45, 14.8, 0.75, 2.0, **{**gew, 'cols': 1})
            f.offen('k', L / 2, 17.4, 0.9, 0, cols=1, rows=(), rahmen=0x3f3833, gewaende=(SA, 0.15, 0.06))
            f.band(SA, 19.4, 0.4, 0.2)
            f.fries(SA, 21.0, 0.6, 0.6, 0.22)
        elif m == 'rund':
            f.band(SA, 14.9, 0.5, 0.2)
            f.offen('b', L / 2, 11.6, 0.55, 1.7, **{**gew, 'cols': 1, 'gewaende': (SA, 0.08, 0.05)}) if f.n[0] * 0.3 + f.n[1] > 0.2 else None
        f.band(SA, 7.6, 0.3, 0.14)
        f.fries(SA, f.eck, 0.6, 0.5, 0.18) if m in ('haus', 'eck', 'erker') else None
    a.waende(regel)
    mansard(a, [(-9.6, -1.0), (12.6, -1.0), (12.6, -12.4), (-9.6, -12.4)], 13.4, 4.8, 2.6, DA, DA, oben=0.5)
    a.daecher(DA, 0.4, 0.1, trauf=SA, rand=SA, attika=0.4)
    for d in a.dach:
        if d.marke == 'mansard' and d.flaeche > 70:
            a.gauben(d, [0.3, 0.38, 0.8, 0.9] if d.n[2] > 0 else [0.2, 0.4, 0.6, 0.8], 0.9, 1.5, DA, 0x7c3b3b, ein=0.6, bogen=0.35, spalten=1, sprossen=())
    P = [(1.2, 1.8), (2.2, 4.3), (5.0, 4.3), (6.0, 1.8)]
    for p, q in zip(P, P[1:]):
        b.on(DA).face([(p[0], 12.7, p[1]), (q[0], 12.7, q[1]), (3.6, 14.8, 1.7)], (q[1] - p[1], 1, 1))
    # Bergfried: Zinnen, steiler Helm mit Kamm und Wetterfahnen
    T = [(1.4, 1.8), (5.8, 1.8), (5.8, -3.0), (1.4, -3.0)]
    for i in range(4):
        w = Wand(b.on, T[i], T[(i + 1) % 4])
        zinnen(w, 0.8, w.L - 0.8, 21.0, SA, 0.6, 0.9, -0.3, 0.25)
        x, z = T[i]
        b.quader(BR, x - 0.55, x + 0.55, 19.8, 22.6, z - 0.55, z + 0.55, True)
        b.quader(SA, x - 0.65, x + 0.65, 22.6, 22.8, z - 0.65, z + 0.65, True)
    U, O = [(1.7, 1.5), (5.5, 1.5), (5.5, -2.7), (1.7, -2.7)], [(2.9, 0.0), (4.3, 0.0), (4.3, -1.2), (2.9, -1.2)]
    W.zone(b.on, DA, U, U, O, 21.1, 28.6)
    W.deckel(b.on, DA, O, 28.6)
    for i in range(4):
        gelaender(b, (O[i][0], 28.6, O[i][1]), (O[(i + 1) % 4][0], 28.6, O[(i + 1) % 4][1]), 0.6, EISEN)
    for x in (2.9, 4.3):
        b.on(EISEN).tube([(x, 28.6, -0.6), (x, 31.4, -0.6)], 0.04, seg=4)
        b.on('blech#7fa596').face([(x, 31.2, -0.6), (x - 0.7, 31.3, -0.6), (x - 0.7, 30.9, -0.6), (x, 30.8, -0.6)], (0, 0, 1))
        b.on('blech#7fa596').face([(x, 31.2, -0.6), (x - 0.7, 31.3, -0.6), (x - 0.7, 30.9, -0.6), (x, 30.8, -0.6)], (0, 0, -1))
    # Eckpavillon mit spitzem Türmchen, Rundturm, verglaste Loggia
    b.dreh(DA, -7.7, -2.6, [(3.3, 13.6), (1.2, 17.2), (0.95, 17.4)], 4, False)
    b.dreh(0x7c3b3b, -7.7, -2.6, [(0.75, 17.3), (0.75, 18.6)], 6, False)
    b.dreh(DA, -7.7, -2.6, [(1.05, 18.5), (0.03, 23.6)], 6, False)
    kreuz(b, -7.7, 23.4, -2.6, 1.3, EISEN)
    b.dreh(SA, 13.6, -9.0, [(1.9, 15.2), (2.3, 15.6), (2.3, 15.8)], 12, False)
    b.dreh(DA, 13.6, -9.0, [(2.45, 15.7), (1.7, 17.2), (0.04, 24.0)], 12, False)
    kreuz(b, 13.6, 23.8, -9.0, 1.5, EISEN)
    b.quader(SA, 12.6, 17.2, 0, 7.4, -7.0, -1.4)
    b.on('stein#9b9486').face([(12.6, 7.42, -1.4), (17.2, 7.42, -1.4), (17.2, 7.42, -7.0), (12.6, 7.42, -7.0)], (0, 1, 0))
    for x, z in ((17.0, -1.6), (17.0, -6.8), (14.8, -1.6)):
        b.quader(EISEN, x - 0.06, x + 0.06, 7.4, 10.4, z - 0.06, z + 0.06)
    b.on('spiegel#b4c2c6').face([(12.6, 11.6, -1.2), (17.4, 10.4, -1.2), (17.4, 10.4, -7.2), (12.6, 11.6, -7.2)], (0.2, 1, 0))
    b.quader(BR, -10.2, -9.0, 9, 20.4, -6.5, -5.4, True)
    b.quader('klinker#8a6552', 7.4, 8.6, 17, 21.2, -7.6, -6.6, True)
    b.quader('stein#8f8979', -11.2, 12.8, -1.5, 2.6, -1.0, 3.2)
    b.on('stein#9b9486').face([(-11.2, 2.62, 3.2), (12.8, 2.62, 3.2), (12.8, 2.62, -1.0), (-11.2, 2.62, -1.0)], (0, 1, 0))
    b.quader('stein#8f8979', -0.4, 7.6, -1.5, 2.6, 3.2, 6.6)
    b.on('stein#9b9486').face([(-0.4, 2.62, 6.6), (7.6, 2.62, 6.6), (7.6, 2.62, 3.2), (-0.4, 2.62, 3.2)], (0, 1, 0))
    K = [(-11.0, 3.0), (-0.3, 3.0), (-0.3, 6.4), (7.4, 6.4), (7.4, 3.0), (12.6, 3.0)]
    for p, q in zip(K, K[1:]):
        gelaender(b, (p[0], 2.6, p[1]), (q[0], 2.6, q[1]), 0.95, EISEN)
    return a.fertig()


def bahnhof():
    PU, HE, DA = 'stoff#e7e1c9', 0xd8d2bd, 'schiefer#565a5e'
    a = Amt('Bahnhof-Koenigswinter')
    b = a.b
    gew = dict(gewaende=(HE, 0.16, 0.06), t=0.18, cols=2, rows=(0.66,), rahmen=0x6a6259)

    def regel(f):
        L = f.L
        f.mat = PU
        f.sockel(0x9d988b, 0.8, 0.08)
        if L < 1.4:
            return
        f.reihe('b' if f.eck > 9 else 'r', 1.2, 1.3, 2.7, schritt=2.9, **gew)
        if f.eck > 9:
            f.band(HE, 5.2, 0.3, 0.12)
            f.reihe('r', 6.6, 1.15, 2.1, schritt=2.9, **gew)
            f.giebel(HE, 0.3, 0.25)
        f.band(HE, f.eck - 0.3, 0.3, 0.15)
    a.waende(regel)
    a.daecher(DA, 0.7, 0.6, trauf=0x6b6258, rand=HE, attika=0.3)
    for x in (13, 29):
        b.quader('klinker#8a7468', x - 0.4, x + 0.4, 12.5, 15.8, -7.2, -6.4, True)
    schrift_an(Wand(b.on, (16, 0.85), (26, 0.85)), 'KÖNIGSWINTER', 5, 9.5, 0.6, 0x2f4a6a, 0.1, 0.14)
    return a.fertig()


def aquarium():
    WE, BL, GL = 0xc9cdcc, 0x5f8fa8, 'spiegel#6f8f98'
    a = Amt('Aquarium-Koenigswinter')
    b = a.b

    def regel(f):
        f.mat, L = WE, f.L
        f.w.q(0x4d7f86, 0.0, L, max(f.y0, 0), 1.0, 0.03)
        f.w.q(GL, 0.05, L - 0.05, 1.0, 3.9, 0.04)
        f.w.bar(0x4f7078, 0, 0.08, 0, 4.0, 0.0, 0.1)
        f.w.bar(WE, 0, L, 3.9, 4.3, 0, 0.18, ends=False)
        x, z = f.m
        if x < 6 and z > -14:  # Wandbild unter Wasser
            f.w.q(BL, 0, L, 4.4, 7.9, 0.03)
            f.w.q(0x86b4c4, 0, L, 5.6 + math.sin(x * 0.7 + z) * 0.6, 6.2 + math.sin(x * 0.7 + z) * 0.6, 0.05)
        else:
            f.w.q(0xb9bfbe, 0, L, 6.1, 6.16, 0.03)
    a.waende(regel)
    a.daecher(0xa39a8c, 0.2, 0.1, rand=0xd6d8d5, attika=0.45, flach=0xa39a8c)
    X, Z, R = -1.4, -12.0, 6.9
    ringe(b, X, Z, 0xc4c7c5, [(R, 8.1), (R, 12.2), (R + 0.12, 12.2), (R + 0.12, 12.5), (R - 0.3, 12.5), (R - 0.3, 12.1), (0.05, 12.1)], 36)
    for i in range(18):
        g = TAU * i / 18
        w = Wand(b.on, (X + math.sin(g) * (R + 0.02), Z + math.cos(g) * (R + 0.02)), (X + math.sin(g + 0.012) * (R + 0.02), Z + math.cos(g + 0.012) * (R + 0.02)))
        w.q(0x9a9f9d, 0, w.L, 8.2, 12.2, 0.02)
    dachtechnik(b, 7.4, 11.4, -13.5, -11.5, 8.2)
    return a.fertig()


def viadukt():
    """Viadukt der Drachenfelsbahn (Fotos 2013 bis Juni 2024): acht Segmentbögen aus Bruchstein, Kämpfer waagerecht, Krone in der Steigung des Gleises.
    x bergauf, y = 0 Schienenbett in der Mitte; Boden nach dem Geländemodell. Das Gleis zeichnet die Kachel (`MODELLVIADUKT`)."""
    b, z = Bau(), random.Random(7)
    STEIG, HALB, FELD, LICHT, STICH, GRUEN = 0.1456, 1.78, 6.6, 5.1, 1.75, 0x24594a
    boden = linie((-29.5, -6.4), (-24.5, -6.7), (-19.5, -6.2), (-14, -5.7), (-8.9, -5.2), (-3.7, -4.7), (1.5, -4.2), (6.5, -3.65), (11.8, -2.85), (17, -2.0), (22.1, -1.0), (30, 0.4))
    oben = lambda x: STEIG * x
    x0, x1 = -FELD * 4, FELD * 4
    mitten = [x0 + FELD * (i + 0.5) for i in range(8)]
    r = (LICHT * LICHT / 4 + STICH * STICH) / (2 * STICH)
    kaempf = lambda m: oben(m) - 1.0 - STICH
    def bogen(m, k=0.0, n=14):
        """Punkte der Leibung (k = weiter außen) von links nach rechts"""
        g = math.asin(LICHT / 2 / r)
        return [(m + (r + k) * math.sin(-g + 2 * g * i / n), kaempf(m) - (r - STICH) + (r + k) * math.cos(-g + 2 * g * i / n)) for i in range(n + 1)]
    for s in (1, -1):  # beide Ansichtsflächen
        w = Wand(b.on, (-s * 40, s * HALB), (s * 40, s * HALB))
        U = lambda x: 40 + s * x
        S = lambda mat, pts, o=0.0: w.poly(mat, [(U(x), y) for x, y in pts], o)
        for m in mitten:
            P = bogen(m)
            for (xa, ya), (xb, yb) in zip(P, P[1:]):
                S(TRACHYT[0], [(xa, ya), (xb, yb), (xb, oben(xb)), (xa, oben(xa))])
            Q, n = bogen(m, 0.0, 15), 15
            for i in range(n):  # Keilsteine, abwechselnd groß
                R = bogen(m, 0.5 + 0.16 * (i % 2) + 0.06 * z.random(), 15)
                S((0x9c9686, 0x8f8a7c, 0xa8a08c, 0x948c7a)[int(z.random() * 4)], [Q[i], Q[i + 1], R[i + 1], R[i]], 0.035)
        for i in range(9):  # Pfeiler mit Anlauf, an den Enden Widerlager
            m = x0 + FELD * i
            a, e = (m - (FELD - LICHT) / 2 if i else x0 - 2.9), (m + (FELD - LICHT) / 2 if i < 8 else x1 + 5.5)
            k = kaempf(mitten[min(i, 7)]) if i < 8 else kaempf(mitten[7])
            tief = boden(m) - 1.2
            for p, q in ((a, m), (m, e)):
                S(TRACHYT[0], [(p, k), (q, k), (q, oben(q)), (p, oben(p))])
            u = sorted((U(a), U(e)))
            w.prof(TRACHYT[0], [(0.0, k), (0.24, tief)], *u)
            if 0 < i < 8:
                w.bar(0x7f7a68, u[0] - 0.14, u[1] + 0.14, tief, boden(m) + 0.22, 0, 0.42)
                for d in (0.0, 1.0):  # hellere Ecksteine
                    for j in range(3):
                        y = k - 0.55 * (j + 1)
                        if y > boden(m) + 0.3:
                            c = u[0] if d == 0 else u[1]
                            t = 0.5 if j % 2 else 0.34
                            o = 0.24 * (k - y) / (k - tief) + 0.012
                            w.q(0x9c9686, c if d == 0 else c - t, c + t if d == 0 else c, y, y + 0.5, o)
        # Abdeckplatte und Geländer
        n = 30
        xs = [x0 - 2.9 + (x1 + 5.5 - x0 + 2.9) * i / n for i in range(n + 1)]
        for xa, xb in zip(xs, xs[1:]):
            for o0, o1, h0, h1, mat in ((-0.42, 0.16, -0.02, 0.215, 0x6f6c62),):
                P = lambda x, h, o: w.P(U(x), oben(x) + h, o)
                b.on(mat).face([P(xa, h1, o0), P(xb, h1, o0), P(xb, h1, o1), P(xa, h1, o1)], (0, 1, 0))
                b.on(mat).face([P(xa, h0, o1), P(xb, h0, o1), P(xb, h1, o1), P(xa, h1, o1)], w.V(0, 0, 1))
                b.on(mat).face([P(xa, h0, 0), P(xb, h0, 0), P(xb, h0, o1), P(xa, h0, o1)], (0, -1, 0))
                b.on(mat).face([P(xa, 0, o0), P(xb, 0, o0), P(xb, h1, o0), P(xa, h1, o0)], w.V(0, 0, -1))
            b.on(GRUEN).tube([P(xa, 0.2, 0.0), P(xa, 1.28, 0.0)], 0.035, seg=6)
        b.on(GRUEN).tube([P(xs[-1], 0.2, 0.0), P(xs[-1], 1.28, 0.0)], 0.035, seg=6)
        for h in (0.72, 1.26):
            b.on(GRUEN).tube([P(xs[0], h, 0.0), P(xs[-1], h, 0.0)], 0.03, seg=6)
    for i, m in enumerate(mitten):  # Leibungen und Pfeilerseiten
        P = bogen(m)
        for (xa, ya), (xb, yb) in zip(P, P[1:]):
            b.on(TRACHYT[2]).face([(xa, ya, -HALB), (xb, yb, -HALB), (xb, yb, HALB), (xa, ya, HALB)], (m - (xa + xb) / 2, -1, 0))
        for e, j in ((-1, i), (1, i + 1)):
            x, t = m + e * LICHT / 2, boden(x0 + FELD * j) - 1.2
            k = kaempf(m)
            b.on(TRACHYT[2]).face([(x, t, -HALB - 0.24), (x, t, HALB + 0.24), (x, k, HALB), (x, k, -HALB)], (-e, 0, 0))
            if j < 8 and e > 0:  # Stufe zwischen den verschieden hohen Kämpfern
                k2 = kaempf(m + FELD)
                b.on(TRACHYT[2]).face([(x, k, -HALB), (x, k, HALB), (x, k2, HALB), (x, k2, -HALB)], (-1, 0, 0))
    for x in (x0 - 2.9, x1 + 5.5):
        b.on(TRACHYT[0]).face([(x, boden(x) - 2, -HALB), (x, boden(x) - 2, HALB), (x, oben(x), HALB), (x, oben(x), -HALB)], (1 if x > 0 else -1, 0, 0))
    return b.t.skins


# ---------------------------------------------------------------- Tunnel Oberdollendorf

LICHTROSTE = {  # Umriss des offenen Schachts, Technikcontainer (Mitte, Richtung) und Bezugspunkt nach dem Luftbild 2025
    'Lichtrost-Nord': ((-4166, 4206), [(-4177, 4178), (-4175.3, 4178), (-4168.5, 4190), (-4161, 4203), (-4153.5, 4218), (-4151.5, 4232), (-4155, 4235.5), (-4158, 4235), (-4165, 4224), (-4173.5, 4212), (-4178, 4202), (-4178.5, 4180)], (-4187, 4152, 5, 12)),
    'Lichtrost-Mitte': ((-4120, 4335), [(-4151.5, 4250), (-4145.5, 4249), (-4135, 4265), (-4126, 4287), (-4116, 4320), (-4104, 4358), (-4093.5, 4392), (-4092.5, 4419), (-4099, 4421), (-4110, 4400), (-4121, 4362), (-4132, 4327), (-4143, 4292), (-4151, 4272)], (-4094, 4427, 3, 12)),
    'Lichtrost-Sued': ((-4061, 4516), [(-4077, 4478), (-4071, 4477), (-4062, 4492), (-4056, 4513), (-4049, 4537), (-4046.5, 4554), (-4051.5, 4555.5), (-4062, 4537), (-4070, 4512), (-4076, 4498)], (-4048, 4561, 3.5, 12)),
    'Lichtrost-Portal': ((-4020, 4640), [(-4036.5, 4602), (-4031, 4600.5), (-4022.5, 4613), (-4017, 4633), (-4009, 4657), (-4000.5, 4672.5), (-4020.5, 4672.5), (-4021, 4661), (-4028, 4642), (-4034, 4622)], (-4036.5, 4594, 3.5, 12)),
}


def lichtrost(name):
    """Offener Schacht über Stadtbahn und Fahrbahnen: Randmauer, Betonbalken quer und in der Mitte, darunter dunkel; daneben der weiße Technikcontainer. x nach Osten, z nach Süden"""
    def bau():
        (cx, cz), welt, (kx, kz, dx, dz) = LICHTROSTE[name]
        b, BETON, RAND = Bau(), 'stein#8b8780', 'stein#7d776f'
        on, ring = b.on, W.links([(x - cx, z - cz) for x, z in welt])
        W.deckel(on, 0x101214, ring, 0.32)
        for p, q in zip(ring, ring[1:] + ring[:1]):
            w = Wand(on, p, q)
            w.bar(RAND, -0.15, w.L + 0.15, -0.85, 1.0, -0.3, 0.3, back=True, bottom=False)
            w.bar(BETON, -0.2, w.L + 0.2, 1.0, 1.1, -0.36, 0.36, back=True)
        z0, z1 = min(z for _, z in ring), max(z for _, z in ring)

        def schnitt(z, schraeg):
            """Westliches und östliches Ende eines Balkens, der bei z durch die Mitte geht"""
            l = []
            for (ax, az), (bx, bz) in zip(ring, ring[1:] + ring[:1]):
                fa, fb = az - z - schraeg * ax, bz - z - schraeg * bx
                if (fa > 0) != (fb > 0):
                    t = fa / (fa - fb)
                    l.append((ax + (bx - ax) * t, az + (bz - az) * t))
            return (min(l), max(l)) if len(l) > 1 else None
        mitte, n = [], round((z1 - z0 - 1) / 4.2)
        for i in range(n + 1):
            z = z0 + 0.5 + (z1 - z0 - 1) * i / n
            e = schnitt(z, 0)
            if e:
                mitte.append(((e[0][0] + e[1][0]) / 2, z))
        for p, q in zip(mitte, mitte[1:]):  # Mittelbalken, daran quer zur Achse die Querbalken
            w = Wand(on, p, q)
            w.bar(BETON, -0.1, w.L + 0.1, 0.3, 0.86, -0.24, 0.24, back=True, bottom=False)
            k = -(q[0] - p[0]) / (q[1] - p[1])
            e = schnitt((p[1] + q[1]) / 2 - k * (p[0] + q[0]) / 2, k)
            if e and math.dist(*e) > 1.5:
                w = Wand(on, *e)
                w.bar(BETON, 0, w.L, 0.3, 0.8, -0.21, 0.21, back=True, bottom=False)
        # Technikcontainer der laufenden Sanierung
        l = math.hypot(dx, dz)
        ux, uz, x, z = dx / l, dz / l, kx - cx, kz - cz
        P = lambda u, v: (x + ux * u - uz * v, z + uz * u + ux * v)
        ecken = W.links([P(-5.9, -1.7), P(5.9, -1.7), P(5.9, 1.7), P(-5.9, 1.7)])
        W.deckel(on, 0xe9eaea, ecken, 3.05)
        for p, q in zip(ecken, ecken[1:] + ecken[:1]):
            w = Wand(on, p, q)
            w.bar('blech#dfe1e1', 0, w.L, -0.6, 3.05, -0.05, 0.0)
            w.bar(0xc3c7c8, 0, w.L, 2.9, 3.07, 0.0, 0.05)
            if w.L > 5:
                for u in (1.5, 5.9, 10.3):
                    w.bar(0x9aa1a5, u - 0.6, u + 0.6, 1.2, 2.2, 0.0, 0.04)
                    for i in range(5):
                        w.bar(0x6d7478, u - 0.54, u + 0.54, 1.28 + i * 0.18, 1.34 + i * 0.18, 0.04, 0.06)
        return b.t.skins
    return bau


if __name__ == '__main__':
    W.schreibe({**{n: lichtrost(n) for n in LICHTROSTE}, 'Drachenfels-Ruine': ruine, 'Drachenfels-Plateau': plateau, 'Schloss-Drachenburg': drachenburg, 'Vorburg-Drachenburg': vorburg, 'Burghof': burghof, 'Nibelungenhalle': nibelungen, 'Petersberg-Hotel': petersberg, 'Petersbergkapelle': petersbergkapelle, 'Talstation-Drachenfelsbahn': talstation, 'Remigiuskirche-Koenigswinter': remigius, 'Christuskirche-Koenigswinter': christus, 'Rathaus-Koenigswinter': rathaus, 'Duesseldorfer-Hof': duesseldorf, 'Rheinhotel-Koenigswinter': rheinhotel, 'Grosses-Rheinhotel': grossesrheinhotel, 'Werksverwaltung-Koenigswinter': werksverwaltung, 'Laurentiuskirche-Oberdollendorf': laurentius, 'Hirschburg': hirschburg, 'Bahnhof-Koenigswinter': bahnhof, 'Aquarium-Koenigswinter': aquarium, 'Viadukt-Drachenfelsbahn': viadukt}, 'siebengebirge.bin')
