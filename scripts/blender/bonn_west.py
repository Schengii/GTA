"""Endenich, Duisdorf, Hardtberg und der Bonner Norden aus dem Baukasten `bonn_amt.py` → `src/bonn/west.bin`. Aufruf:
blender -b --factory-startup -P scripts/blender/bonn_west.py (Probe: NUR=<Modell,…> BONN_OUT=<Datei>)"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W
from autos import TAU
from bauwerk import DARK, G, Bau, Wand, lit
from bonn_amt import Amt, kreuz
from bonn_beuel import apsis, chorschluss, dachtechnik, rundturm, staffelgiebel, zinnen
from bonn_godesberg import balkon, gelaender
from bonn_kirchen import balustrade, dachreiter, portal, wimperg
from bonn_mitte import bandfenster
from bonn_sued import freitreppe, ringe, schrift_an

WEISS, EISEN, FLACH = 0xecebe5, 0x4a4f52, 0x8d8f8c


def stockwerke(f, h=3.5, hoch=1.9, br=1.4, schritt=3.0, erst=1.0, form='r', n=None, rand=0.5, **was):
    """Fensterreihen vom Fuß des Hauses bis unter die Traufe, soweit die Wand sichtbar ist"""
    y = f.haus['base'] + erst
    while y + hoch < f.eck - 0.35:
        if y > f.y0 + 0.25:
            f.reihe(form, y, br, hoch, schritt=schritt, n=n, rand=rand, **was)
        y += h


def raster(f, h, y0, wand, glas, bruest=1.1, feld=3.6, pfeiler=0x9b9c97, br=0.3, vor=0.3, rahmen=0x5a6266, teil=1.2, oben=None):
    """Bürofassade ohne Löcher: je Geschoss Glasband und Brüstung, davor Pfeiler; spart bei langen Wänden viele Dreiecke"""
    w, L, y1 = f.w, f.L, f.eck if oben is None else oben
    def baue():
        n = max(1, round((y1 - y0) / h))
        t = (y1 - y0) / n
        for s in range(n):
            y = y0 + t * s
            if y + t < f.y0 + 1:
                continue
            w.q(glas, 0.05, L - 0.05, y + bruest, y + t, 0.03)
            w.bar(wand, 0, L, y, y + bruest, 0, vor * 0.6, ends=False)
            k = max(1, round(L / teil))
            for i in range(1, k):
                w.q(rahmen, L * i / k - 0.03, L * i / k + 0.03, y + bruest, y + t, 0.05)
        m = max(1, round(L / feld))
        for i in range(m + 1) if L > 2 else ():
            u = min(max(L * i / m, br / 2), L - br / 2)
            w.bar(pfeiler, u - br / 2, u + br / 2, max(y0, f.y0), y1, 0, vor, bottom=False)
    f.danach.append(baue)


# ---------------------------------------------------------------- Endenich

def endenich():
    WE, HE, DA = 'stoff#e6e4da', 'stein#a39a84', 'schiefer#4d5054'
    a = Amt('Burg-Endenich')
    b = a.b
    a.felder = [f for f in a.felder if not (f.richtung(0, 1, 15) and f.m[0] > 13.4 and f.y0 > 3)]
    a.ring([(13.35, 0), (16.6, 0)], 0.3, 8.46, 'tor', 1, (1,))
    gew = dict(gewaende=(HE, 0.22, 0.06), t=0.25, cols=2, rows=(0.34, 0.67), rahmen=WEISS)

    def regel(f):
        f.mat = WE
        if f.marke == 'tor':
            f.offen('b', f.L / 2, 0.35, 2.6, 4.5, art='offen', t=0.5, luft=0.02)
            f.offen('r', f.L / 2, 5.95, 1.1, 1.6, **gew)
            for u in (0.02, f.L - 0.02):
                f.w.bar(HE, u - 0.28, u + 0.28, 0.3, 5.5, 0, 0.12)
                f.w.bar(HE, u - 0.36, u + 0.36, 5.3, 5.6, 0, 0.2)
            f.danach.append(lambda: f.w.bar(HE, f.L / 2 - 0.22, f.L / 2 + 0.22, 4.65, 5.35, 0, 0.16))
            return
        if f.L < 2.4 or f.side in (4, 5, 6):
            return
        f.reihe('r', 2.0, 1.2, 1.5, schritt=3.3, rand=0.7, **gew)
        f.reihe('r', 5.95, 1.2, 1.6, schritt=3.3, rand=0.7, **gew)
    a.waende(regel)
    a.daecher(DA, 0.45, 0.2, trauf=0x5a5148)
    for d in a.dach:
        if d.flaeche > 70 and d.steil > 0.4:
            a.gauben(d, [0.2, 0.5, 0.8], 0.6, 0.8, DA, 0xdad7cc, ein=1.7, bogen=0.0, spalten=1, sprossen=())
    for x, z in ((3, -5.2), (-9, -4.6)):
        b.quader('klinker#5f5a56', x - 0.6, x + 0.6, 11.4, 14.4, z - 0.45, z + 0.45, True)
    return a.fertig()


def schumann():
    WE, RO, HE, DA, LA = 'stoff#e5e4dd', 'stoff#cfa9a2', 0x9da09c, 'schiefer#4b5259', 0x223f3a
    a = Amt('Schumannhaus')
    b = a.b
    gew = dict(gewaende=(HE, 0.14, 0.05), t=0.2, cols=2, rows=(0.33, 0.66), rahmen=WEISS, laden=LA, bank=HE)

    def regel(f):
        L = f.L
        vorn = f.richtung(0, 1, 15)
        us = [L * v for v in (0.09, 0.265, 0.397, 0.5, 0.603, 0.735, 0.91)] if L > 15 else [L * 0.27, L * 0.73]
        unten, oben = f.geteilt(3.7)
        unten.mat, oben.mat = WE, RO
        unten.sockel(HE, 0.35, 0.05)
        for i, u in enumerate(us):
            if vorn and i == 3:
                unten.offen('g', u, 0.35, 1.15, 2.45, art='tuer', tuer=0x1f4a44, gewaende=(HE, 0.18, 0.08, 'offen'), t=0.3, stufen=1, luft=0.05)
            else:
                unten.offen('g', u, 0.95, 1.15, 1.85, **gew)
            oben.offen('g', u, 4.35, 1.15, 1.8, **gew)
        unten.fugen(0xc3c2ba, 0.45, 3.5, 0.5)
        oben.band(WE, 3.7, 0.18, 0.08)
        f.quader(WE, 3.9, 6.4, 6, (0.35, 0.35), 0.03)
        oben.profil(WE, f.eck, 0.35, 0.28)
    a.waende(regel)
    a.daecher(DA, 0.4, 0.2, trauf=0x8d9090)
    for d in a.dach:
        if d.flaeche > 60:
            a.gauben(d, [0.29, 0.5, 0.71], 0.6, 0.75, DA, 0x8d9494, ein=1.9, bogen=0.25, spalten=1, sprossen=())
    y, z = max(d.y1 for d in a.dach), -4.65
    b.dreh('schiefer#59655f', 0, z, [(1.15, y - 0.8), (0.95, y + 0.9), (1.1, y + 1.0)], 8, False)
    for i in range(8):
        g = TAU * (i + 0.5) / 8
        b.on(0x4c5a55).tube([(math.cos(g) * 0.7, y + 1.0, z + math.sin(g) * 0.7), (math.cos(g) * 0.7, y + 2.2, z + math.sin(g) * 0.7)], 0.09, seg=4)
    b.on(0x7a6a3a).ellipsoid((0, y + 1.7, z), (0.25, 0.3, 0.25), 8, 6)
    b.dreh('schiefer#59655f', 0, z, [(1.05, y + 2.15), (0.95, y + 2.5), (0.5, y + 2.95), (0.25, y + 3.3), (0.32, y + 3.6), (0.04, y + 4.1)], 8, False)
    kreuz(b, 0, y + 4.0, z, 1.5)
    return a.fertig()


def magdalena():
    BR, RO, HE, DA = 'klinker#75645a', 'klinker#806c60', 'stein#a89d89', 'schiefer#565d64'
    a = Amt('Magdalenenkirche')
    b, k = a.b, a.koerper
    a.leer()
    X = -0.65
    k(X - 5, X + 5, -50, -8, -0.4, 17.4, 6.2, marke='ober', ohne='vh')
    chorschluss(a, [(X + 5, -50), (X + 4.2, -53.6), (X + 2, -56), (X - 2, -56), (X - 4.2, -53.6), (X - 5, -50)], -0.4, 17.4, (X, 23.6, -50), 'chor')
    k(-15.1, 14.4, -39.4, -29.6, -0.4, 17.4, 6.4, 'x', marke='quer')
    for z0, z1 in ((-29.6, -12.4), (-51.5, -39.4)):
        k(-10, X - 5, z0, z1, -0.4, 9.0, 2.6, 'r', 'pult', 'seite', ohne='r')
        k(X + 5, 9.6, z0, z1, -0.4, 9.0, 2.6, 'l', 'pult', 'seite', ohne='l')
    k(7.0, 12.9, -54, -46, -0.4, 7.4, 4.6, marke='sakristei')
    for x0, x1, o in ((-12.4, -4.7, 'r'), (3.4, 12.2, 'l')):
        k(x0, x1, -12.4, -5.5, -0.4, 8.0, 6.0, 'x', marke='kapelle', ohne=o)
    k(X - 4.1, X + 4.1, -8.3, 0, -0.4, 34.5, art='offen', marke='turm')

    def regel(f):
        L, m = f.L, f.marke
        f.mat = BR
        gew = dict(art='blei', mass=HE, gewaende=(HE, 0.2, 0.07), t=0.45)
        f.sockel('stein#7b7164', 0.9, 0.14)
        if m == 'turm':
            if f.richtung(0, 1, 5):
                portal(f, L / 2, 2.7, 5.6, HE, HE, 's', 1.1, 0x2f3d38, 3.0, 5, 0.7, 3, HE)
                f.offen('k', L / 2, 11.2, 2.4, 0, **gew)
            else:
                f.offen('s', L / 2, 9.0, 1.1, 4.4, cols=1, **gew)
            for e in (-0.9, 0.9):
                f.offen('s', L / 2 + e, 16.4, 0.8, 2.6, cols=1, **gew)
            f.offen('s', L / 2, 21.6, 2.0, 8.4, art='lamellen', gewaende=(HE, 0.24, 0.08), t=0.6, rahmen=0x5a5854, cols=2, mass=HE)
            for y in (9.0, 15.2, 20.4):
                f.band(HE, y, 0.3, 0.18)
            for u in (0.45, L - 0.45):
                f.strebe(BR, u, 27.5, 1.2, 0.9, HE, 4)
            f.fries(HE, 33.2, 0.8, 0.7, 0.16)
            f.band(HE, 33.2, 0.4, 0.4)
            f.danach.append(lambda: W.uhr(f.w, L / 2, 31.7, 0.95, 0.2, blatt=0x2c4a3f, zeiger=0xd2b04a, rand=0xd2b04a))
        elif m == 'kapelle':
            if abs(f.n[0]) > 0.9:
                f.offen('s', L / 2, 2.6, 2.0, 5.2, cols=2, **gew)
                f.offen('k', L / 2, 9.2, 1.3, 0, **gew)
            else:
                f.offen('s', L / 2, 2.6, 1.4, 4.0, cols=2, **gew)
            for u in (0.4, L - 0.4):
                f.strebe(BR, u, 7.2, 1.0, 0.8, HE, 3)
            f.giebel(HE, 0.2, 0.3)
        elif m in ('ober', 'chor'):
            if m == 'ober':
                f.reihe('s', 12.4, 1.7, 4.0, schritt=5.0, rand=0.4, cols=2, **gew)
            else:
                f.offen('s', L / 2, 5.4, min(1.7, L * 0.5), 10.2, cols=2, **gew)
                f.strebe(BR, 0.2, 15.8, 1.4, 0.75, HE, 4)
            f.band(HE, 16.9, 0.4, 0.16)
        elif m == 'quer':
            if abs(f.n[0]) > 0.9:
                f.offen('s', L / 2, 5.6, 3.6, 10.2, cols=4, **gew)
                f.offen('k', L / 2, 18.0, 2.0, 0, **gew)
                f.giebel(HE, 0.2, 0.35)
                for u in (0.45, L - 0.45):
                    f.strebe(BR, u, 16.4, 1.4, 0.9, HE, 4)
            f.band(HE, 16.9, 0.35, 0.14)
        elif m == 'seite':
            if abs(f.n[0]) > 0.9:
                n = max(1, round(L / 5.0))
                f.reihe('s', 3.0, 1.8, 4.6, n=n, rand=0.1, cols=2, **gew)
                for i in range(n + 1):
                    f.strebe(BR, min(max(L * i / n, 0.4), L - 0.4), 8.4, 1.3, 0.75, HE, 3)
            f.band(HE, 8.5, 0.35, 0.12)
        else:
            f.reihe('s', 2.0, 1.0, 2.4, schritt=2.8, cols=1, **gew)
            f.giebel(HE, 0.15, 0.25)
    a.waende(regel)
    a.daecher(DA, 0.35, 0.1, trauf=HE)
    Z = -4.15
    b.on(HE).face([(X - 4.4, 34.5, 0.3), (X + 4.4, 34.5, 0.3), (X + 4.4, 34.5, -8.6), (X - 4.4, 34.5, -8.6)], (0, 1, 0))
    for p, q in (((-4.2, 0.1), (4.2, 0.1)), ((4.2, 0.1), (4.2, -8.4)), ((4.2, -8.4), (-4.2, -8.4)), ((-4.2, -8.4), (-4.2, 0.1))):
        balustrade(b, Wand(b.on, (X + p[0], p[1]), (X + q[0], q[1])), 0, 8.4, 34.5, HE, 1.1, 0.1)
    for ex in (-1, 1):
        for ez in (0, -8.3):
            x, z = X + ex * 3.95, ez + (-0.15 if ez == 0 else 0.15)
            b.dreh(RO, x, z, [(0.35, 29.0), (0.85, 30.2), (0.85, 36.6)], 8, False)
            b.dreh(HE, x, z, [(0.85, 36.4), (1.05, 36.6), (1.05, 36.8), (0.8, 36.9)], 8, False)
            b.dreh(DA, x, z, [(1.05, 36.8), (0.03, 42.0)], 8, False)
            b.on(0x5d5f5e).tube([(x, 41.8, z), (x, 42.9, z)], 0.035, seg=4)
    b.dreh(DA, X, Z, [(3.9, 34.6), (3.3, 36.6), (2.5, 41), (0.05, 57.5)], 8, False)
    for i in range(4):
        g = TAU * i / 4
        w = Wand(b.on, (X + math.sin(g) * 3.0 - math.cos(g) * 0.7, Z + math.cos(g) * 3.0 + math.sin(g) * 0.7), (X + math.sin(g) * 3.0 + math.cos(g) * 0.7, Z + math.cos(g) * 3.0 - math.sin(g) * 0.7))
        wimperg(b, w, 0.7, 38.6, 1.2, 1.9, 0x4a4c4c, DA, 1.4, 0.1, HE, False)
    kreuz(b, X, 57.3, Z, 3.0, hahn=True)
    dachreiter(b, X, -34.5, 24.2, 0.95, 12.0, DA, 0xb9b3a4, 2.4)
    freitreppe(Wand(b.on, (X - 5, 0.4), (X + 5, 0.4)), 5, 5.5, 0.7, 4)
    return a.fertig()


def trinitatis():
    WE, BE = 'stoff#dddbd2', 0xc9c7be
    a = Amt('Trinitatiskirche')
    b = a.b

    def regel(f):
        f.mat, L = WE, f.L
        if f.eck < 6:
            f.reihe('r', 0.9, 1.6, 1.6, schritt=2.6, cols=2, rows=(), rahmen=EISEN)
            return
        if f.richtung(1, 0, 20):  # Betongitter mit Glas, bringt Licht an die Altarwand
            c = max(2, round(L / 0.95))
            f.offen('r', L / 2, 1.0, L - 0.5, 8.9, cols=c, rows=[i / 9 for i in range(1, 9)], rahmen=0xbdbbb1, glas='halle', t=0.25, b=0.1)
        elif L > 6:
            n = max(2, round(L / 3.3))
            for i in range(n + 1):
                f.lisene(BE, min(max(L * i / n, 0.18), L - 0.18), 0.36, f.y0, f.eck - 0.3, 0.16)
            f.reihe('r', 8.0, 2.3, 1.5, n=n, rand=0.1, cols=3, rows=(), rahmen=EISEN)
            if f.richtung(0, 1, 15) and f.m[0] < -12:
                f.offen('r', L / 2, 0.15, 2.2, 2.6, art='glastuer', rahmen=EISEN)
        f.band(BE, f.eck - 0.35, 0.35, 0.18)
    a.waende(regel)
    a.daecher(0x85898a, 0.3, 0.15, rand=BE, attika=0.25, flach=0x85898a)
    # Glockenträger: zwei Betonscheiben, dazwischen Schallgitter und offene Treppe
    x0, x1, z0, z1 = 0.0, 3.5, -20.6, -16.2
    for x in (x0, x1 - 0.35):
        b.quader(WE, x, x + 0.35, -0.4, 21.2, z0, z1, True)
    for z in (z0 + 0.15, z1 - 0.35):
        b.quader(0x7f8886, x0 + 0.35, x1 - 0.35, 12.6, 20.8, z, z + 0.2)
        for i in range(1, 7):
            x = x0 + 0.35 + (x1 - x0 - 0.7) * i / 7
            b.quader(0x565f5f, x - 0.05, x + 0.05, 12.6, 20.8, z - 0.08, z + 0.28)
        for i in range(1, 4):
            b.quader(WE, x0 + 0.3, x1 - 0.3, 12.5 + 2.05 * i, 12.62 + 2.05 * i, z - 0.05, z + 0.25)
    for y in (3.4, 6.4, 9.4, 12.3):
        b.quader(WE, x0 + 0.3, x1 - 0.3, y, y + 0.25, z0 + 0.2, z1 - 0.2)
    for i in range(3):
        b.on(EISEN).tube([(x0 + 0.8, 0.6 + 3 * i if i else 0, z0 + 1), (x1 - 0.8, 3.5 + 3 * i, z1 - 1)], 0.09, seg=4)
    m = (x0 + x1) / 2
    for e in (-1, 1):
        b.on(0x74797a).face([(m, 22.3, z0 - 0.1), (m, 22.3, z1 + 0.1), (m + e * 1.9, 21.15, z1 + 0.1), (m + e * 1.9, 21.15, z0 - 0.1)], (e * 0.5, 1, 0))
    for z, s in ((z1, 1), (z0, -1)):
        b.on(WE).face([(x0, 21.2, z), (x1, 21.2, z), (m, 22.25, z)], (0, 0, s))
    kreuz(b, m, 22.2, (z0 + z1) / 2, 2.2)
    return a.fertig()


# ---------------------------------------------------------------- Kloster und Marterkapelle

def marter():
    BR, HE, WE, DA = 'klinker#867d72', 'stein#b3a68c', 'stoff#e8e7e0', 'schiefer#5d646c'
    a = Amt('Marterkapelle')
    b, k = a.b, a.koerper
    neu = lambda x, z: x < 29 and z > 0.8
    a.felder = [f for f in a.felder if not neu(*f.m)]
    a.dach = [d for d in a.dach if not neu(d.m[0], d.m[2])]
    k(13, 24, 1, 36, 1.5, 17.4, 3.0, marke='schiff', ohne='v')
    k(10.5, 20.4, 35, 45, 1.5, 20.4, 10.8, art='zelt', marke='turm')
    k(20.4, 24, 35.9, 46, 1.5, 11.8, art='flach', marke='saal')
    k(9.3, 13, 3.2, 20.2, 1.5, 8.6, 2.2, 'r', 'pult', 'seite', ohne='r')
    k(24, 27.6, 3.2, 34, 1.5, 9.4, 2.6, 'l', 'pult', 'seite', ohne='l')
    k(-4.2, 5.8, 19.8, 28.3, 0.8, 11.2, 5.2, 'x', marke='torhaus')
    k(5.6, 13, 20.8, 28.3, 1.5, 11.2, 5.2, 'x', marke='torhaus', ohne='lr')
    k(5.6, 10.7, 19.9, 25, 1.5, 11.2, 5.4, marke='kapelle', ohne='v')
    k(4.6, 10.6, 28.2, 44, 9.0, 14.0, art='flach', marke='saal')
    P = [(-9, 52.2), (23.3, 55.9), (26.8, 36), (11, 36), (11, 28.3), (-5.2, 28.3)]
    a.ring(P, -0.4, 11.4, 'fluegel', 1)
    a.dachflaeche(*[(x, 11.4, z) for x, z in P], marke='fluegel')
    k(0.4, 6.8, 46.6, 53.5, 11.3, 13.2, 4.4, art='zelt', marke='haube')
    k(-8.7, -4.0, 46.9, 52.2, 11.3, 11.7, 3.0, art='zelt', marke='haube')
    gew = dict(gewaende=(HE, 0.14, 0.04), t=0.35, cols=2, rows=(0.66,), rahmen=0x3f4548)
    blei = dict(art='blei', mass=0x4a4742, gewaende=(HE, 0.16, 0.06), t=0.4)

    def regel(f):
        L, m = f.L, f.marke
        f.mat = BR
        if m == 'schiff':
            f.reihe('b', 11.8, 1.6, 3.6, schritt=4.2, rand=0.6, cols=2, **blei) if abs(f.n[0]) > 0.9 else None
            f.fries(HE, 17.2, 0.7, 0.6, 0.14)
        elif m == 'seite':
            if abs(f.n[0]) > 0.9:
                n = max(1, round(L / 4.2))
                f.reihe('b', 4.8, 1.5, 2.8, n=n, rand=0.1, cols=2, **blei)
                for i in range(n + 1):
                    f.strebe(BR, min(max(L * i / n, 0.4), L - 0.4), 8.0, 0.9, 0.75, HE, 2)
            f.band(HE, 8.2, 0.3, 0.12)
        elif m == 'turm':
            for e in (-1.8, 0, 1.8):
                f.offen('b', L / 2 + e, 16.8, 1.1, 2.4, art='lamellen', gewaende=(HE, 0.14, 0.05), t=0.4, rahmen=0x5a5854)
            f.band(HE, 16.2, 0.3, 0.14)
            f.fries(HE, 20.2, 0.7, 0.5, 0.14)
        elif m == 'kapelle':
            f.mat = WE
            if f.n[1] < -0.9:
                f.band('stein#c9c5b8', 10.6, 0.35, 0.25)
                f.giebel('stein#c9c5b8', 0.2, 0.3)
                f.quader('stein#d4d1c6', 1.8, 10.4, 0.6, (0.5, 0.35), 0.05)
                f.offen('b', L / 2, 4.0, 1.5, 2.9, art='tuer', tuer=0x3d3a33, gewaende=('stein#a59d8a', 0.25, 0.08, 'offen'), t=0.5)
        elif m == 'torhaus':
            if f.n[0] < -0.9:  # Straßengiebel mit hoher Bogennische
                f.offen('b', L / 2, 1.6, 4.4, 8.2, art='blind', rahmen='stoff#cfcbbd', t=1.0, gewaende=(BR, 0.4, 0.05, 'offen'))
                f.offen('r', L / 2, 11.6, 0.6, 1.8, cols=1, rows=(), rahmen=0x3f4548, gewaende=(HE, 0.12, 0.04))
                f.giebel(HE, 0.1, 0.2)
            elif f.n[1] < -0.9:
                for u in (L * 0.35, L * 0.72):
                    for e in (-0.42, 0.42):
                        f.offen('r', u + e, 7.0, 0.65, 1.5, cols=1, rows=(), rahmen=0x3f4548, gewaende=(HE, 0.1, 0.04), t=0.3)
        elif m in ('fluegel', 'saal', 'haube'):
            if m == 'fluegel' and L > 4:
                for y, h in ((2.4, 1.8), (5.8, 2.1), (9.0, 1.5)):
                    for u in f.achsen(3.6, rand=0.6):
                        for e in ((-0.55, 0.55) if y > 3 else (0,)):
                            f.offen('g', u + e, y, 0.85 if y > 3 else 1.2, h, **{**gew, 'cols': 1 if y > 3 else 2})
                f.band('stein#5b564d', 5.0, 0.22, 0.12)
        else:
            f.reihe('g', f.haus['base'] + 1.1, 1.2, 1.9, schritt=3.4, rand=0.8, **gew) if L > 3 else None
            stockwerke(f, 3.6, 1.9, 1.15, 3.4, 4.7, 'g', rand=0.8, **gew) if L > 3 else None
            f.fries(HE, f.eck - 0.1, 0.8, 0.5, 0.1) if L > 5 and f.eck > 11 else None
    a.waende(regel)
    a.daecher(lambda d: FLACH if d.steil < 0.14 else DA, 0.35, 0.12, trauf=0x77706a, rand=0x9c958a, attika=0.4, flach=FLACH)
    for d in a.dach:
        if d.flaeche > 60 and d.steil > 0.45 and d.m[0] < 25 and d.m[2] < 1:
            a.gauben(d, [0.18, 0.4, 0.62, 0.84], 1.1, 1.3, DA, WEISS, ein=1.2, bogen=0.0, spalten=2)
        elif d.marke == 'turm':
            for e in (1.6, 3.4):
                a.gauben(d, [0.36, 0.64] if e < 2 else [0.5], 0.6, 0.7, DA, 0x5a5854, ein=e, bogen=0.0, spalten=1, sprossen=())
    x, z, y = 8.15, 22.4, 16.4
    b.dreh(DA, x, z, [(1.2, y - 1.0), (1.0, y + 0.5)], 8, False)
    b.dreh(WEISS, x, z, [(0.95, y + 0.5), (0.95, y + 1.9)], 8, False)
    for i in range(8):
        g = TAU * i / 8
        w = Wand(b.on, (x + math.sin(g - 0.25) * 0.93, z + math.cos(g - 0.25) * 0.93), (x + math.sin(g + 0.25) * 0.93, z + math.cos(g + 0.25) * 0.93))
        w.q(G, 0.04, w.L - 0.04, y + 0.7, y + 1.75, 0.05)
    b.dreh(DA, x, z, [(1.25, y + 1.85), (1.15, y + 2.5), (0.7, y + 3.1), (0.2, y + 3.4), (0.05, y + 3.9)], 8, False)
    kreuz(b, x, y + 3.8, z, 1.4)
    kreuz(b, 15.45, 31.0, 40, 1.8)
    return a.fertig()


# ---------------------------------------------------------------- Burgen

def medinghoven():
    GE, HE, WE, DA, ZI = 'stoff#cbbd98', 'stoff#d9d5c8', 'stoff#e6e5de', 'schiefer#55565a', 'klinker#85706a'
    a = Amt('Burg-Medinghoven')
    b, k = a.b, a.koerper
    burg = lambda x, z: x < 7.3 and z < 0.5
    a.felder = [f for f in a.felder if not burg(*f.m)]
    a.dach = [d for d in a.dach if not burg(d.m[0], d.m[2])]
    k(-7, 6.6, -10.2, 0, 0.5, 12.2, art='flach', marke='haupt')
    k(-14.6, -7, -14.2, -1.8, 0.5, 17.4, art='flach', marke='hoch')
    k(-17.3, -12.9, -6.2, -1.5, 0.5, 21.8, art='flach', marke='eck')
    gew = dict(gewaende=(HE, 0.16, 0.06), t=0.3, cols=2, rows=(0.6,), rahmen=0x6a5a48, bank=HE)
    stall = dict(gewaende=(GE, 0.14, 0.04), t=0.2, cols=2, rahmen=WEISS)

    def regel(f):
        L, m, F = f.L, f.marke, f.haus['base']
        if m in ('haupt', 'hoch', 'eck'):
            f.mat = GE
            f.sockel('stein#9a937f', 2.6, 0.1) if m != 'eck' else None
            for y in {'haupt': (3.4, 8.2), 'hoch': (3.4, 8.2, 13.0), 'eck': (3.4, 8.2, 13.0)}[m]:
                f.reihe('b', y, 1.15, 2.5, schritt=2.7, rand=0.5, **gew) if m != 'eck' else f.offen('b', L / 2, y, 0.9, 2.0, **{**gew, 'cols': 1})
            if m == 'eck':
                for e in (-0.62, 0.62):
                    f.offen('b', L / 2 + e, 18.0, 0.85, 2.1, **{**gew, 'cols': 1})
                f.band(HE, 17.2, 0.25, 0.15)
            else:
                f.band(HE, 7.3, 0.25, 0.12)
            f.fries(GE, f.eck, 0.7, 0.7, 0.28)
            f.band(HE, f.eck, 0.18, 0.34)
            f.danach.append(lambda: zinnen(f.w, 0, L, f.eck + 0.18, GE, 0.75, 0.85, -0.1, 0.3))
        elif f.m[0] < 1 and f.m[1] > 26:  # Remise mit Treppengiebeln
            f.mat = WE
            f.reihe('r', F + 1.2, 1.2, 1.4, schritt=5.0, **stall) if L > 20 else None
            if L < 10:
                f.danach.append(lambda: staffelgiebel(b, f.w, 0, L, f.eck - 0.2, f.top + 0.9, WE, DA, 4, 1.2))
        else:
            hell = f.m[1] > 19.5 or f.m[0] < 0
            f.mat = WE if hell else ZI
            if f.m[1] > 30 or f.m[0] > 24:  # Scheune
                f.offen('r', L * 0.5, F + 0.1, 4.2, 4.0, art='tor', tuer=0x4f4136, cols=4) if f.n[0] < -0.9 and L > 15 else None
                f.offen('r', L * 0.2, F + 0.1, 4.2, 4.0, art='dunkel') if f.n[0] < -0.9 and L > 15 else None
            else:
                stockwerke(f, 3.1, 1.4, 1.2, 2.7, 1.1, rand=0.6, **stall)
    a.waende(regel)
    a.daecher(lambda d: 0x7d5f57 if d.marke == 'haupt' else FLACH if d.steil < 0.14 else 'schiefer#75706f' if d.flaeche > 130 and d.m[1] < 11 and d.m[0] > 8 else DA, 0.3, 0.1, rand=GE, attika=0.25, flach=FLACH, trauf=0x6b5f55)
    rundturm(b, 7.3, 0.2, 1.95, 0.5, 19.6, GE, DA, None, HE, 8, zinne=True)
    for y in (4, 8.4, 12.8, 17):
        for i in range(8):
            g = TAU * (i + 0.5) / 8
            w = Wand(b.on, (7.3 + math.sin(g - 0.16) * 1.95, 0.2 + math.cos(g - 0.16) * 1.95), (7.3 + math.sin(g + 0.16) * 1.95, 0.2 + math.cos(g + 0.16) * 1.95))
            if i % 2 == 0 or y == 17:
                w.q(HE, 0.0, w.L, y, y + 1.5, -0.08)
                w.q(G, 0.09, w.L - 0.09, y + 0.09, y + 1.4, -0.05)
    b.on(0xb9bbb8).tube([(-15.1, 21.8, -3.9), (-15.1, 27.5, -3.9)], 0.06, seg=5)
    for i in range(3):  # weiße Gauben der Gartenseite
        x = -4.6 + 3.7 * i
        b.quader(WE, x - 0.9, x + 0.9, 12.2, 14.0, -10.0, -8.0, True)
        b.quader(G, x - 0.7, x + 0.7, 12.8, 13.7, -10.06, -10.0)
    return a.fertig()


def burgkapelle():
    WE, DA, HO = 'klinker#dcdad2', 'schiefer#5a5e60', 0x33302b
    a = Amt('Burgkapelle-Dransdorf')
    b = a.b

    def regel(f):
        f.mat, L = WE, f.L
        kap = f.m[0] < 3.3 and f.eck < 7
        f.sockel('stein#8d897e', 0.5, 0.06)
        if kap and abs(f.n[1]) > 0.9:
            f.reihe('s', 2.3, 0.7, 1.7, n=2, rand=0.7, art='blei', mass=0x3f4548, gewaende=('stein#a9a494', 0.12, 0.04), t=0.4)
        elif kap and f.n[0] < -0.9:
            f.offen('s', L * 0.68, 0.1, 1.2, 2.5, art='tuer', tuer=0x2c2a27, gewaende=('stein#a9a494', 0.14, 0.05, 'offen'), t=0.4)
            f.offen('r', L * 0.3, 1.5, 0.7, 0.9, cols=1, rows=(), rahmen=0x3f4548)
            f.offen('r', L / 2, 6.4, 0.4, 0.8, art='dunkel')
        elif not kap and L > 4:
            f.reihe('r', 1.2, 1.0, 1.4, schritt=2.9, cols=2, rahmen=WEISS, gewaende=('stein#a9a494', 0.12, 0.04))
            f.reihe('r', 4.2, 1.0, 1.4, schritt=2.9, cols=2, rahmen=WEISS, gewaende=('stein#a9a494', 0.12, 0.04))
    a.waende(regel)
    a.daecher(DA, 0.35, 0.15, trauf=0x4a443c)
    x0, z0, z1 = -5.7, -8.3, -1.0  # Vordach auf Eichenpfosten
    b.on(DA).face([(x0, 2.7, z0 - 0.3), (x0, 2.7, z1 + 0.3), (-3.4, 3.9, z1 + 0.3), (-3.4, 3.9, z0 - 0.3)], (-0.5, 1, 0))
    b.quader(HO, x0 + 0.1, x0 + 0.3, 2.45, 2.7, z0, z1)
    for i in range(4):
        z = z0 + 0.15 + (z1 - z0 - 0.3) * i / 3
        b.quader(HO, x0 + 0.1, x0 + 0.3, -0.4, 2.6, z - 0.11, z + 0.11)
        b.on(HO).tube([(x0 + 0.2, 1.9, z), (x0 + 0.2, 2.5, z + (0.6 if i < 3 else -0.6))], 0.07, seg=4)
    y, x, z = 7.8, -2.6, -4.4
    for ex in (-0.5, 0.5):
        for ez in (-0.5, 0.5):
            b.quader(HO, x + ex - 0.08, x + ex + 0.08, y - 0.6, y + 1.3, z + ez - 0.08, z + ez + 0.08)
    b.dreh(0x6d6a60, x, z, [(0.3, y + 0.35), (0.22, y + 0.8), (0.05, y + 0.95)], 8)
    b.dreh(DA, x, z, [(1.15, y + 1.2), (0.55, y + 1.8), (0.03, y + 5.2)], 8, False)
    kreuz(b, x, y + 5.1, z, 1.0)
    return a.fertig()


def dransdorf():
    ZI, HE, DA = 'klinker#776a62', 'stein#a09a8c', 'schiefer#5a5f62'
    a = Amt('Burg-Dransdorf')
    gew = dict(gewaende=(HE, 0.18, 0.06), t=0.25, cols=2, rows=(0.34, 0.67), rahmen=WEISS, bank=HE)

    def regel(f):
        f.mat, L = ZI, f.L
        f.sockel(HE, 0.7, 0.1)
        vorn = f.richtung(0, 1, 20)
        for i, u in enumerate(f.achsen(n=5 if L > 15 else 4, rand=0.8)):
            if vorn and i == 2:
                f.offen('r', u, 0.7, 1.5, 3.0, art='tuer', tuer=0xd8d6cd, gewaende=(HE, 0.5, 0.3, 'offen'), sturz=(HE, 'giebel'), t=0.35, stufen=4)
            else:
                f.offen('r', u, 1.8, 1.15, 1.9, **gew)
            f.offen('r', u, 6.6, 1.15, 1.9, **gew)
            if f.top > 12 and 0 < i < 3:
                f.offen('r', u, 11.4, 0.9, 1.4, **gew)
        f.quader(HE, 0.7, 9.2, 0.5, (0.6, 0.4), 0.04)
        f.band(HE, 5.0, 0.2, 0.08)
        f.giebel(HE, 0.1, 0.2)
    a.waende(regel)
    a.daecher(DA, 0.45, 0.2, trauf=0x5a5148)
    b = a.b
    for d in a.dach:
        if d.flaeche > 60:
            a.gauben(d, [0.25, 0.5, 0.75], 0.8, 0.9, DA, 0xd6d5cf, ein=1.4, bogen=0.0, spalten=1, sprossen=())
    b.quader('klinker#6b6059', -0.6, 0.6, 16.0, 19.2, -7.6, -6.8, True)
    return a.fertig()


def graurheindorf():
    RO, HE, DA = 'stoff#96695f', 'stein#aaa596', 'schiefer#565e63'
    a = Amt('Graurheindorfer-Burg')
    b = a.b
    gew = dict(gewaende=(HE, 0.16, 0.06), t=0.2, cols=2, rows=(0.34, 0.67), rahmen=WEISS, bank=HE)

    def regel(f):
        f.mat, L = RO, f.L
        f.sockel('stein#8d897c', 3.0, 0.12)
        if L < 2:
            return
        f.quader(HE, 3.1, 11.0, 0.55, (0.65, 0.42), 0.06)
        f.band(HE, 3.0, 0.22, 0.16)
        vorn = f.richtung(0, 1, 15)
        us = f.achsen(n=5, rand=0.55) if L > 9 else f.achsen(2.3, rand=0.5)
        for i, u in enumerate(us):
            if vorn and i == 2:
                f.offen('r', u, 3.25, 1.2, 2.9, art='tuer', tuer=0x2f2a26, gewaende=(HE, 0.25, 0.1, 'offen'), t=0.3)
                f.offen('r', u, 7.6, 1.15, 2.6, **gew)
                balkon(f, u, 2.6, 7.5, 1.0, HE, 0x2b2e30)
            else:
                f.offen('r', u, 4.1, 1.0, 2.0, **gew)
                f.offen('r', u, 7.9, 1.0, 2.0, **gew)
            f.offen('r', u, 1.2, 0.8, 0.9, cols=2, rows=(), rahmen=WEISS, gewaende=(HE, 0.1, 0.03))
        f.profil(HE, f.eck, 0.5, 0.4)
        if vorn:
            wimperg(b, f.w, L / 2, 11.6, 5.4, 1.9, RO, DA, 3.0, 0.1, HE, False)
            f.danach.append(lambda: (f.w.q(HE, L / 2 - 0.5, L / 2 + 0.5, 11.75, 12.75, 0.13), f.w.q(G, L / 2 - 0.38, L / 2 + 0.38, 11.85, 12.65, 0.15)))
    a.waende(regel)
    a.daecher(DA, 0.5, 0.2, trauf=HE)
    for d in a.dach:
        if d.flaeche > 25:
            a.gauben(d, [0.25, 0.75], 0.7, 0.95, DA, WEISS, ein=1.5, bogen=0.2, spalten=2, sprossen=())
    X, Z, y = 0.0, -6.7, 13.6
    b.dreh(DA, X, Z, [(1.9, y), (1.9, 18.0), (2.15, 18.1), (2.15, 18.3)], 8, False)
    for i in range(8):
        g = TAU * (i + 0.5) / 8 + math.pi / 8
        for y0, h, t in ((16.3, 1.2, 0.17),):
            w = Wand(b.on, (X + math.sin(g - t) * 1.88, Z + math.cos(g - t) * 1.88), (X + math.sin(g + t) * 1.88, Z + math.cos(g + t) * 1.88))
            w.q(WEISS, -0.05, w.L + 0.05, y0, y0 + h, 0.02)
            w.q(G, 0.05, w.L - 0.05, y0 + 0.08, y0 + h - 0.08, 0.04)
    b.dreh(DA, X, Z, [(2.35, 18.25), (1.9, 18.9), (0.9, 20.2), (0.12, 21.2)], 8, False)
    kreuz(b, X, 21.0, Z, 1.8, hahn=True)
    for x in (-3.6, 3.6):
        b.quader('klinker#8d8478', x - 0.5, x + 0.5, 13.0, 16.4, Z - 0.6, Z + 0.6, True)
    freitreppe(Wand(b.on, (-3, 0.5), (3, 0.5)), 3, 2.6, 3.2, 14, 'stein#8d8a83', 0.3)
    return a.fertig()


# ---------------------------------------------------------------- Duisdorf und Lessenich

def laurentius():
    WE, RO, DA = 'stoff#e9e8e2', 'stein#a5705f', 'schiefer#5b6165'
    a = Amt('Laurentiuskirche')
    b, k = a.b, a.koerper
    a.leer()
    k(-4.7, 4.7, -17.6, 0, -0.4, 7.9, 4.6, marke='schiff', ohne='h')
    k(-8.9, -4.7, -17.6, -0.05, -0.4, 3.3, 2.7, 'r', 'pult', 'seite', ohne='r')
    k(4.7, 8.8, -17.6, -0.05, -0.4, 3.3, 2.7, 'l', 'pult', 'seite', ohne='l')
    k(-4.9, 3.3, -25.0, -17.0, -0.4, 18.2, art='offen', marke='turm')
    k(-9.4, -4.9, -24.2, -17.6, -0.4, 5.0, 3.6, 'x', marke='sakristei', ohne='r')
    apsis(a, -0.8, -25, 2.9, -0.4, 8.0, 2.4, 'apsis')
    gew = dict(art='blei', mass=0x4a4742, gewaende=(RO, 0.16, 0.05), t=0.45)

    def regel(f):
        f.mat, L, m = WE, f.L, f.marke
        f.sockel(RO, 0.7, 0.1)
        if m == 'schiff':
            if f.n[1] > 0.9:
                f.offen('b', L / 2, 0.2, 1.7, 3.7, art='tuer', tuer=0x5b2f2a, gewaende=(RO, 0.35, 0.1, 'offen'), t=0.6)
                f.offen('b', L / 2, 4.9, 0.6, 2.9, cols=1, **gew)
                for e in (-1.6, 1.6):
                    f.offen('k', L / 2 + e, 4.9, 1.5, 0, **gew)
                f.offen('b', L / 2, 9.2, 0.7, 1.3, art='blind', rahmen='stein#8d897c', gewaende=(RO, 0.12, 0.05), t=0.3)
                f.offen('k', L / 2, 11.1, 0.5, 0, art='dunkel', gewaende=(RO, 0.1, 0.04))
                f.band('stein#7d7a72', 4.4, 0.15, 0.1)
                f.zahn(RO, 8.9, 0.3, 0.25, 0.1)
                f.quader(RO, 0.8, 7.6, 0.45, (0.55, 0.35), 0.05)
                f.giebel(RO, 0.15, 0.3)
            else:
                f.reihe('b', 6.3, 0.6, 1.2, schritt=3.2, rand=0.6, cols=1, **gew)
        elif m == 'seite':
            if abs(f.n[0]) > 0.9:
                f.reihe('b', 1.5, 0.65, 1.3, schritt=3.2, rand=0.6, cols=1, **gew)
            else:
                f.offen('b', L / 2, 1.3, 0.6, 1.4, cols=1, **gew) if L > 3 and f.n[0] > 0 else None
            f.quader(RO, 0.8, 3.1, 0.45, (0.55, 0.35), 0.05)
        elif m == 'turm':
            f.quader(RO, 0.8, 17.8, 0.5, (0.7, 0.42), 0.05)
            for e in (-0.62, 0.62):
                f.offen('b', L / 2 + e, 14.6, 0.85, 1.9, art='lamellen', gewaende=(RO, 0.18, 0.06), t=0.5, rahmen=0x5a5854)
            f.offen('b', L / 2, 9.4, 0.4, 1.3, art='dunkel', gewaende=(RO, 0.1, 0.04), t=0.4)
            f.band(RO, 17.9, 0.3, 0.2)
        elif m == 'apsis':
            f.lisene(RO, 0, 0.35, -0.4, 7.4, 0.08)
            f.offen('b', L / 2, 4.4, 0.42, 1.5, cols=1, luft=0.04, **{**gew, 'gewaende': (RO, 0.1, 0.04)})
            f.fries(RO, 7.8, 0.34, 0.45, 0.08)
            f.band('stein#6b6a66', 7.75, 0.25, 0.25)
        else:
            f.offen('b', L / 2, 1.6, 0.8, 1.5, cols=1, **gew) if L > 3 else None
            f.giebel(RO, 0.1, 0.2)
    a.waende(regel)
    a.daecher(DA, 0.3, 0.1, trauf=0x6b5f55)
    X, Z = -0.8, -21.0
    for i in range(4):  # quadratisch angesetzter Helm, der ins Achteck übergeht
        g = TAU * i / 4
        e = lambda s: (X + 4.35 * (math.cos(g) * s + math.sin(g)), Z + 4.25 * (math.cos(g) - math.sin(g) * s))
        p, q = e(-1), e(1)
        b.on(DA).face([(p[0], 18.1, p[1]), (q[0], 18.1, q[1]), (X + (q[0] - X) * 0.62, 21.0, Z + (q[1] - Z) * 0.62), (X + (p[0] - X) * 0.62, 21.0, Z + (p[1] - Z) * 0.62)], (math.sin(g), 1, math.cos(g)))
    b.dreh(DA, X, Z, [(3.2, 20.2), (2.6, 22.2), (0.05, 38.5)], 8, False)
    kreuz(b, X, 38.3, Z, 2.2, hahn=True)
    return a.fertig()


def augustinus():
    ZI, BE = 'klinker#bfb091', 0xd9d6ca
    a = Amt('Augustinuskirche')
    b = a.b
    a.felder = [f for f in a.felder if f.eck > 12]
    import random
    rnd = random.Random(7)

    def regel(f):
        f.mat, L = ZI, f.L
        if f.y0 > 3:
            return
        y = 9.0  # versetzte schmale Öffnungen, nach unten hin seltener
        for s in range(6):
            yy = 11.6 - 1.35 * s
            if L > 1 and rnd.random() < 0.95 - 0.16 * s:
                f.offen('r', L * (0.3 if s % 2 else 0.7), yy, 0.34, 0.75, art='blind', rahmen='halle', t=0.3, luft=0.06)
        f.band(BE, 13.75, 0.6, 0.12)
        if abs(f.m[0]) < 2 and f.m[1] > -0.6:
            f.offen('r', L / 2, 0.1, min(2.6, L - 0.4), 2.7, art='tuer', tuer=0x4a3a2c, t=0.4)
    a.waende(regel)
    a.daecher('schiefer#5b6166', 0.3, 0.1, trauf=BE, rand=BE, attika=0.25, flach=0x5b6166)
    b.quader(BE, -1.7, 1.9, 2.95, 3.2, 0, 3.2)
    for x in (-1.5, 1.7):
        b.quader(BE, x - 0.1, x + 0.1, -0.4, 3.0, 2.8, 3.0)
    augustinusturm(b, -38.3, -33.4)
    for x, z in ((-2, -15), (0, -15), (-2.6, -13.5), (1, -13.5), (-1.5, -12), (0.3, -12)):
        b.quader(0xdfe2e0, x - 0.35, x + 0.35, 15.9, 16.8, z - 0.35, z + 0.35)
    return a.fertig()


# ---------------------------------------------------------------- Feuerwachen und Polizeipräsidium

ROT = 0xa03a34


def wachentor(f, u, y, br, h, rahmen=0xc9cbc7):
    if f.offen('r', u, y, br, h, art='tor', tuer=ROT, cols=2, rows=(0.25, 0.5, 0.75), t=0.35, gewaende=(rahmen, 0.14, 0.05, 'offen')):
        f.danach.append(lambda: [f.w.q('glas', u - br / 2 + 0.25 + (br - 0.4) / 4 * i, u - br / 2 + 0.15 + (br - 0.4) / 4 * (i + 1), y + h * 0.52, y + h * 0.7, -0.24) for i in range(4)])


def wache1():
    BE, PF, HE = 'stein#b5b4ad', 0xa19f97, 0xd2d2cc
    a = Amt('Feuerwache-1')
    b = a.b
    a.dach = [d for d in a.dach if not (d.m[0] < 17 and d.m[2] < -45)]
    a.dachflaeche(*[(x, 11.6, z) for x, z in ((-17.4, -50), (16.7, -50), (16.7, -69.6), (-17.4, -69.6))])
    a.koerper(-17.2, 7.2, -65.6, -54.4, 11.5, 13.4, art='flach')

    def regel(f):
        f.mat, L = BE, f.L
        F = f.haus['base']
        if f.eck > 20:  # Schlauchturm
            for y in (5.5, 9.5, 13.5, 17.5):
                f.offen('r', L / 2, y, 1.1, 2.4, cols=1, rows=(0.5,), rahmen=EISEN)
            f.offen('r', L / 2, 20.6, L - 1.2, 1.9, art='lamellen', rahmen=0x5a5f60, t=0.3)
            f.fugen(0x97968f, 1, 23, 3.0, 0.02)
            return
        if L < 2.5:
            return
        n = max(1, round(L / 4.2))
        hof = f.m[0] > 36 and f.n[0] < -0.9 and f.eck > 8
        for i in range(n + 1):
            f.lisene(PF, min(max(L * i / n, 0.2), L - 0.2), 0.4, f.y0, f.eck - 0.6, 0.18)
        for i in range(n):
            u = L * (i + 0.5) / n
            y = F + 0.9
            if hof and y > f.y0:
                wachentor(f, u, F + 0.05, L / n - 0.7, 3.7)
                y = F + 5.0
            while y + 1.6 < f.eck - 0.6:
                if y > f.y0 + 0.2 and y - F < 14:
                    f.offen('r', u, y, L / n - 0.6, 1.6, cols=3, rows=(), rahmen=HE, t=0.25)
                y += 3.35
        f.band(HE, f.eck - 0.6, 0.6, 0.28)
    a.waende(regel)
    a.daecher(FLACH, 0.1, 0.05, rand=HE, attika=0.4, flach=FLACH)
    w = Wand(b.on, (30, 1.95), (46.2, 1.95))
    schrift_an(w, 'FEUERWACHE 1', 8.1, 3.05, 0.5, ROT, 0.1, 0.72)
    for x, z in ((4, -7), (22, -6), (46, -40), (48, -70)):
        b.quader(0xaeb2b1, x - 1.2, x + 1.2, 7.2 if x < 12 else 10.3 if z > -50 else 13.3, 8.2 if x < 12 else 11.5 if z > -50 else 14.4, z - 0.8, z + 0.8, True)
    return a.fertig()


def wache2():
    WE, GR = 0xd9dad5, 0x8d9293
    a = Amt('Feuerwache-2')

    def regel(f):
        f.mat, L = WE, f.L
        F = f.haus['base']
        lang = abs(f.n[1]) > 0.7 and L > 20
        if lang:
            vorn = f.n[1] > 0
            n = 8
            for i in range(n):
                u = L * (i + 0.5) / n
                if i < 7 if vorn else i > 0:
                    wachentor(f, u, F + 0.05, L / n - 0.75, 3.9)
                else:
                    f.offen('r', u, F + 0.05, 1.3, 2.5, art='glastuer', rahmen=ROT)
            for i in range(n + 1):
                f.lisene(GR, min(max(L * i / n, 0.2), L - 0.2), 0.3, f.y0, F + 4.3, 0.12)
            f.band(ROT, F + 4.35, 0.22, 0.14)
            bandfenster(f, F + 5.0, 1.45, 0.4, 1.15, ROT)
            if vorn:
                f.danach.append(lambda: (f.w.bar(WE, L * 0.29, L * 0.71, F + 7.35, F + 8.55, -0.2, 0.1), schrift_an(f.w, 'FEUERWACHE 2', L / 2, F + 7.62, 0.7, ROT, 0.13, 0.12)))
        elif L > 6:
            bandfenster(f, F + 5.0, 1.45, 1.2, 1.15, ROT)
            f.offen('r', L * 0.3, F + 1.1, 1.8, 1.4, cols=2, rows=(), rahmen=ROT)
        f.band(0xb9bcb8, f.eck - 0.4, 0.4, 0.12)
    a.waende(regel)
    a.daecher(FLACH, 0.1, 0.05, rand=0xb9bcb8, attika=0.35, flach=FLACH)
    return a.fertig()


def wache3():
    BE, HE, SF = 'stein#beb7a5', 0xcfcabd, 'schiefer#565b5f'
    a = Amt('Feuerwache-3')
    b = a.b

    def regel(f):
        L, x, z = f.L, *f.m
        F = f.haus['base']
        if z < -19 and x < 11.8 and L > 12:  # Fahrzeughalle
            f.mat = 0xc3c4be
            if L > 40:
                n = 15
                for i in range(n):
                    wachentor(f, L * (i + 0.5) / n, F + 0.05, L / n - 0.8, 3.7) if x > 5 else f.offen('r', L * (i + 0.5) / n, F + 2.6, L / n - 0.8, 1.3, cols=4, rows=(), rahmen=EISEN)
            return
        if x > 10.4:  # Schieferbau
            f.mat = BE
            if L > 8:
                f.reihe('r', F + 1.0, 1.5, 1.5, schritt=2.8, cols=2, rows=(), rahmen=0x5c4a3c)
                f.reihe('r', F + 3.9, 1.5, 1.4, schritt=2.8, cols=2, rows=(), rahmen=0x5c4a3c)
            f.band(SF, f.eck - 0.9, 0.9, 0.25)
            return
        f.mat = BE
        if L < 4:
            return
        n = max(2, round(L / 3.8))
        for i in range(n):
            u = L * (i + 0.5) / n
            for y, h in ((1.0, 1.6), (4.6, 1.7), (8.0, 1.5)):
                if F + y > f.y0:
                    f.offen('r', u, F + y, L / n - 0.7, h, cols=3, rows=(), rahmen=0x5c4a3c, t=0.7 if y > 7 else 0.25)
        f.band(HE, F + 3.5, 0.55, 0.45)
        f.band(HE, F + 6.9, 0.35, 0.2)
        f.fugen(0xa8a294, F + 4.1, f.eck, 0.95, 0.015)
        if f.richtung(0, 1, 20):
            f.danach.append(lambda: (f.w.bar(HE, 5, 14.5, F + 7.0, F + 7.9, 0.1, 0.32), schrift_an(f.w, 'FEUERWACHE 3', 9.7, F + 7.17, 0.55, ROT, 0.11, 0.34)))
    a.waende(regel)
    a.daecher(lambda d: SF if d.m[0] > 10.4 and d.m[2] > -22 else FLACH, 0.25, 0.1, rand=HE, attika=0.35, flach=FLACH, trauf=0x55585a)
    return a.fertig()


def polizei():
    TE, HE, WE = 'stein#80695f', 0xb5aa9f, 0xe3e4e0
    a = Amt('Polizei-Ramersdorf')
    b = a.b
    spange = lambda x: -34 < x < -26

    def regel(f):
        L, x, z = f.L, *f.m
        F = f.haus['base']
        if x < -80:  # Parkhaus: offene Decks hinter Metallgittern
            f.mat = 0xb3b6b2
            if L > 3 and f.eck > 10:
                for s in range(4):
                    y = F + 1.1 + 3.1 * s
                    f.offen('r', L / 2, y, L - 0.6, 1.7, art='dunkel', t=0.5) if y > f.y0 else None
                def gitter():
                    for i in range(int(L / 0.9)):
                        f.w.bar(0x9aa19f, 0.45 + 0.9 * i, 0.55 + 0.9 * i, max(F + 0.9, f.y0), f.eck - 0.2, 0.05, 0.12, ends=False)
                f.danach.append(gitter)
            return
        if f.eck > F + 18.5 and spange(x):
            f.mat = WE
            if L > 1.5:
                f.offen('r', L / 2, max(f.y0, F) + 0.6, L - 0.4, f.eck - max(f.y0, F) - 1.4, cols=max(1, round(L / 1.4)), rows=[i / 6 for i in range(1, 6)] if f.y0 < 5 else (), rahmen=WE, t=0.2)
            return
        f.mat = TE
        if f.y0 > F + 12 or L < 2:
            return
        n = max(1, round(L / 3.6))
        hoch = f.eck > F + 13
        for s in range(5 if hoch else 2):
            y = F + 0.6 + 3.45 * s
            if y < f.y0 or y + 1.9 > f.eck - 0.3:
                continue
            for i in range(n):
                u = L * (i + 0.5) / n
                if s == 0:
                    f.offen('r', u, y, L / n - 0.5, 2.5, cols=3, rows=(0.7,), rahmen=0x4a4c4c, t=1.1 if hoch else 0.3)
                else:
                    for e in (-0.8, 0.8):
                        f.offen('r', u + e, y + 0.3, 1.3, 1.7, cols=1, rows=(), rahmen=0x3d4042, t=0.25)
            if s:
                f.band('stein#6f5a51', y - 0.35, 0.35, 0.1)
                f.band(HE, y + 2.35, 0.08, 0.05)
        for i in range(n + 1):
            f.lisene(HE, min(max(L * i / n, 0.22), L - 0.22), 0.44, f.y0, F + 3.4, 0.12) if f.y0 < F + 1 else None
        f.band('stein#6f5a51', f.eck - 0.5, 0.5, 0.15)
    a.waende(regel)
    a.daecher(lambda d: 0xc2c9c9 if spange(d.m[0]) and d.y1 > 18.6 else FLACH, 0.1, 0.05, rand='stein#6f5a51', attika=0.4, flach=FLACH)
    for x, z in ((-61, -118), (-61, -88), (-61, -44), (-2, -120), (-2, -100), (-2, -45), (-2, -12), (-61, -10)):
        dachtechnik(b, x - 4, x + 3, z - 2.5, z + 2.5, 17.9)
    # weiße Rahmen am Haupteingang
    for x in (-38, -32, -26, -20):
        for z in (2.0, 5.6):
            b.quader(WE, x - 0.22, x + 0.22, -0.4, 8.0, z - 0.22, z + 0.22)
        b.quader(WE, x - 0.22, x + 0.22, 7.6, 8.1, 0, 5.8)
    for z in (2.0, 5.6):
        b.quader(WE, -38.2, -19.8, 7.6, 8.1, z - 0.22, z + 0.22)
    b.quader(0xc9cdcb, -38, -20, 4.1, 4.35, 0, 5.4)
    # Module auf dem Parkhausdach
    for i in range(12):
        z = -188 + 13 * i
        m = -92 - (z + 192) * 0.095
        b.on(0x2e3540).face([(m - 6, 15.6, z), (m + 7, 15.6, z), (m + 6, 15.2, z + 11), (m - 7, 15.2, z + 11)], (0, 1, 0))
    return a.fertig()


# ---------------------------------------------------------------- Krankenhäuser

def marienhospital():
    WE, HE, DA = 'stoff#e4e3dc', 'stein#b8b2a4', 'schiefer#596066'
    a = Amt('Marienhospital')
    b = a.b
    schraeg = lambda x, z: -21.5 < x < 21 and 28 < z < 48
    a.felder = [f for f in a.felder if not schraeg(*f.m)]
    a.dach = [d for d in a.dach if not schraeg(d.m[0], d.m[2])]
    a.koerper(-21, 19.8, 29, 47.5, 4.3, 11.3, art='flach')
    gew = dict(gewaende=(HE, 0.14, 0.04), t=0.2, cols=2, rows=(0.68,), rahmen=0xd8dad6)

    def regel(f):
        f.mat, L = WE, f.L
        x, z = f.m
        F = max(f.haus['base'], f.y0)
        if L < 2.4 or f.eck - f.y0 < 2.5:
            return
        kap = -84 < x < -53 and 2 < z < 24
        if kap:
            f.reihe('b', F + 2.4, 1.3, min(5.0, f.eck - F - 3.2), schritt=3.6, rand=0.5, cols=2, art='blei', mass=HE, gewaende=(HE, 0.18, 0.05), t=0.35)
            return
        neu = (x < -45 and z < -28) or (z < -56 and x < 1) or (x > 60) or (x > 20 and z < -57) or (x > -27 and 28 < z < 50) or z > 58
        if neu:
            y = F + 1.0
            while y + 1.6 < f.eck - 0.4:
                bandfenster(f, y, 1.6, 0.6, 1.5, 0x767d80, 0.2)
                y += 3.5
            f.band(0xb9bdbb, f.eck - 0.3, 0.3, 0.12)
            return
        stockwerke(f, 3.7, 1.9, 1.15, 2.9, 1.1, rand=0.6, **gew)
        f.band(HE, f.eck - 0.3, 0.3, 0.2)
        if f.top > f.eck + 3 and L > 9:
            f.giebel(HE, 0.25, 0.3)
            f.offen('r', L / 2, f.eck + 1.2, 1.1, 1.7, **gew)
        if f.n[0] > 0.9 and -4 < x < 3 and L > 7:
            f.offen('b', L / 2, F + 0.1, 2.4, 3.6, art='glastuer', rahmen=0x4b3c30, gewaende=(HE, 0.4, 0.15, 'offen'), t=0.5)
    a.waende(regel)
    a.daecher(lambda d: FLACH if d.steil < 0.14 else DA, 0.35, 0.12, rand=0xc4c7c4, attika=0.35, flach=FLACH, trauf=0x8d9090)
    for d in a.dach:
        if d.flaeche > 90 and d.steil > 0.5:
            a.gauben(d, [0.14, 0.32, 0.5, 0.68, 0.86], 1.1, 1.3, DA, WEISS, ein=1.3, bogen=0.0, spalten=2, sprossen=())
    dachreiter(b, -56, 11.5, 35.5, 0.95, 8.0, DA, 0xb9b3a4, 2.0)
    for x, z, y in ((-14, -70, 19.8), (-12, -62, 19.8), (-52, -42, 20.1), (-60, -45, 20.1), (90, -12, 19.1)):
        dachtechnik(b, x - 3, x + 3, z - 2, z + 2, y)
    return a.fertig()


def johannes():
    WE, HE, DA = 'stoff#e5e3da', 'stein#b0a58c', 'schiefer#5c6165'
    a = Amt('Johanneshospital')
    b = a.b
    gew = dict(gewaende=(HE, 0.16, 0.05), t=0.22, cols=2, rows=(0.68,), rahmen=WEISS)

    def regel(f):
        f.mat, L = WE, f.L
        x, z = f.m
        F = max(f.haus['base'], f.y0)
        if L < 1.2 or f.eck - f.y0 < 2.2:
            return
        if x > 33.2 and z > -16.5:  # Kapelle mit Chor
            f.sockel(HE, 0.8, 0.1)
            if L > 1.8:
                f.reihe('s', max(F, 0) + 3.0, 1.2, max(2.2, f.eck - max(F, 0) - 4.2), schritt=3.6, rand=0.35, cols=2, art='blei', mass=HE, gewaende=(HE, 0.18, 0.05), t=0.4)
            f.strebe(HE, 0.2, f.eck - 1.5, 0.9, 0.6, HE, 3) if L > 1.8 and f.y0 < 1 else None
            f.band(HE, f.eck - 0.35, 0.35, 0.16)
            return
        if x < -17 and z < -13.5 or (x < 5.8 and z < -21) or 4 < x < 16 and f.eck < 9.5:
            y = F + 1.0
            while y + 1.7 < f.eck - 0.4:
                bandfenster(f, y, 1.7, 0.5, 1.5, 0x767d80, 0.2)
                y += 3.4
            f.band(0xcfd1cc, f.eck - 0.4, 0.4, 0.15)
            return
        mitte = -7.2 < x < 7.2 and f.n[1] > 0.9
        f.sockel(HE, 1.2, 0.12)
        if mitte:
            f.mat = HE
            for e in (-4.6, 0, 4.6):
                if e:
                    f.offen('b', L / 2 + e, 1.6, 1.7, 2.4, **gew)
                else:
                    f.offen('b', L / 2, 0.4, 2.2, 3.8, art='tuer', tuer=0x4b3c30, gewaende=(HE, 0.4, 0.2, 'offen'), t=0.6, stufen=2)
                f.offen('b', L / 2 + e, 5.7, 1.8, 2.5, **gew)
                f.offen('b', L / 2 + e, 9.7, 1.8, 2.4, **gew)
                for v in (-0.6, 0.6):
                    f.offen('r', L / 2 + e + v, 13.6, 0.9, 1.8, **{**gew, 'cols': 1})
                    f.offen('r', L / 2 + e + v, 17.3, 0.9, 1.6, **{**gew, 'cols': 1})
            for u in (0.35, L / 2 - 2.3, L / 2 + 2.3, L - 0.35):
                f.lisene(HE, u, 0.5, 1.2, 19.4, 0.22)
            for y in (4.8, 9.0, 13.0, 16.7):
                f.band(HE, y, 0.3, 0.16)
        else:
            stockwerke(f, 3.95, 2.1, 1.2, 2.75, 1.7, 'g', rand=0.6, **gew)
            f.band(HE, 4.8, 0.25, 0.1) if f.y0 < 4 else None
            f.quader(HE, max(1.2, f.y0), f.eck - 0.8, 0.5, (0.6, 0.4), 0.05)
        f.profil(HE, f.eck, 0.6, 0.4)
    a.waende(regel)
    a.daecher(lambda d: FLACH if d.steil < 0.14 else DA, 0.45, 0.15, rand=0xd3d4cf, attika=0.35, flach=FLACH, trauf=0x8d9090)
    # geschweifter Giebel über dem Mittelbau
    w = Wand(b.on, (-6.7, 0), (6.7, 0))
    P = [(0.6, 20.9), (0.6, 21.6), (2.4, 22.2), (3.2, 24.2), (4.6, 24.9), (5.2, 26.0), (8.2, 26.0), (8.8, 24.9), (10.2, 24.2), (11.0, 22.2), (12.8, 21.6), (12.8, 20.9)]
    for i in range(len(P) - 1):
        (u0, y0), (u1, y1) = P[i], P[i + 1]
        if u1 - u0 > 0.05:
            for o, s in ((0.05, 1), (-0.45, -1)):
                b.on(HE).face([w.P(u0, 20.9, o), w.P(u1, 20.9, o), w.P(u1, y1, o), w.P(u0, y0, o)], w.V(0, 0, s))
        b.on('stein#968c76').face([w.P(u0, y0 + 0.04, 0.12), w.P(u1, y1 + 0.04, 0.12), w.P(u1, y1 + 0.04, -0.5), w.P(u0, y0 + 0.04, -0.5)], (0, 1, 0.01))
    W.uhr(w, 6.7, 23.4, 0.8, 0.12, blatt=0xe6e2d2, zeiger=DARK, rand=0x8a8068)
    dachreiter(b, 38, -7.0, 17.6, 0.8, 7.5, DA, 0xb9b3a4, 1.8)
    for d in a.dach:
        if d.flaeche > 90 and d.steil > 0.5:
            a.gauben(d, [0.2, 0.4, 0.6, 0.8], 1.1, 1.2, DA, WEISS, ein=1.3, bogen=0.0, spalten=2, sprossen=())
    for z in (-51, -42, -34):
        b.quader(0xdfe2e0, -0.8, 0.8, 10.3, 11.0, z - 0.8, z + 0.8)
    return a.fertig()


def elisabeth():
    WE, GR, DA = 'stein#d3d3cc', 0xb4b5ae, 'schiefer#6a6e70'
    a = Amt('Elisabethkrankenhaus')
    b = a.b
    gew = dict(gewaende=(0xc3c3bc, 0.12, 0.05), t=0.2, cols=2, rows=(), rahmen=0xe6e7e4)

    def regel(f):
        f.mat, L = WE, f.L
        F = max(f.haus['base'], f.y0)
        if L < 2.4 or f.eck - f.y0 < 2.2:
            return
        stock = 3.6 if f.eck > 14 else 3.4
        lang = L > 18 and (f.n[0] > 0.9 or f.n[1] > 0.9)
        y = F + 1.1
        while y + 1.8 < f.eck - 0.3:
            f.reihe('r', y, 1.55, 1.8, schritt=2.3 if lang else 2.8, rand=0.5, **gew)
            y += stock
        if lang:
            f.fugen(0xbebeb6, F + 0.6, f.eck, 0.6, 0.012)
            f.band(GR, F + 4.3, 0.18, 0.1)
            def kragen():
                f.w.bar(0xd9dad4, 0, L, f.eck - 0.05, f.eck + 0.22, 0, 1.0)
                for i in range(int(L / 1.15)):
                    f.w.bar(GR, 0.5 + 1.15 * i, 0.72 + 1.15 * i, f.eck - 0.3, f.eck - 0.05, 0, 0.9)
            f.danach.append(kragen)
        else:
            f.band(GR, f.eck - 0.3, 0.3, 0.14)
        if f.n[1] > 0.9 and L > 30:
            f.offen('r', L * 0.62, F + 0.05, 4.2, 2.9, art='glastuer', rahmen=EISEN, t=0.5)
            f.danach.append(lambda: f.w.bar(0xd9dad4, L * 0.62 - 3.4, L * 0.62 + 3.4, F + 3.2, F + 3.45, 0, 2.6))
    a.waende(regel)
    a.daecher(lambda d: FLACH if d.steil < 0.14 else DA, 0.3, 0.12, rand=GR, attika=0.3, flach=FLACH, trauf=GR)
    for d in a.dach:
        if d.flaeche > 90 and d.steil > 0.4:
            a.gauben(d, [i / 9 for i in range(1, 9)], 1.2, 1.15, DA, WEISS, ein=1.0, bogen=0.0, spalten=2, sprossen=())
    # Erker mit Kupferhauben an der Allee
    for x, z in ((24.6, -45), (22.9, -22.5)):
        b.dreh(WE, x, z, [(1.7, 4.6), (1.7, 18.6)], 8, False)
        b.dreh(GR, x, z, [(1.95, 18.5), (1.95, 18.8)], 8, False)
        b.dreh('schiefer#6f8078', x, z, [(1.9, 18.8), (1.7, 19.8), (1.0, 20.8), (0.15, 21.3), (0.05, 22.6)], 8, False)
        for s in range(4):
            for i in range(8):
                g = TAU * (i + 0.5) / 8
                w = Wand(b.on, (x + math.sin(g) * 1.6 - math.cos(g) * 0.5, z + math.cos(g) * 1.6 + math.sin(g) * 0.5), (x + math.sin(g) * 1.6 + math.cos(g) * 0.5, z + math.cos(g) * 1.6 - math.sin(g) * 0.5))
                if math.sin(g) > -0.2:
                    w.q(G, 0.08, 0.92, 5.6 + 3.5 * s, 7.4 + 3.5 * s, 0.02)
    return a.fertig()


def josefhospital():
    ZI, WE, HE, DA = 'klinker#7c6055', 'stoff#dcdcd6', 'stein#b9b1a0', 'ziegel#6d5049'
    a = Amt('Josefhospital')
    b = a.b
    gew = dict(gewaende=(HE, 0.12, 0.04), t=0.22, cols=2, rows=(0.68,), rahmen=WEISS)

    def regel(f):
        L, (x, z) = f.L, f.m
        F = max(f.haus['base'], f.y0)
        alt = f.haus['top'] > 20.5 if 'top' in f.haus else f.top > 20.5 or (z < -31 and x > 5.9 and f.eck > 19)
        alt = alt or (z < -31.5 and x > 5.9 and f.eck > 17)
        f.mat = ZI if alt else WE
        if L < 2 or f.eck - f.y0 < 2.2:
            return
        if alt:
            stockwerke(f, 3.8, 2.0, 1.15, 2.7, 1.4, 'g', rand=0.6, **gew)
            f.fries(HE, f.eck - 0.1, 0.8, 0.6, 0.12) if f.eck > 15 and L > 3 else None
            f.band(HE, 5.0, 0.22, 0.08) if f.y0 < 4 else None
            f.giebel(HE, 0.15, 0.25) if f.top > f.eck + 2 else None
        else:
            y = F + 0.9
            while y + 1.8 < f.eck - 0.4:
                bandfenster(f, y, 1.8, 0.7, 1.45, 0x6f777a, 0.2)
                y += 3.6
            f.band(0xa9acaa, f.eck - 0.45, 0.45, 0.15)
        if f.n[1] > 0.9 and z > -1 and L > 25 and f.y0 < 1:
            f.danach.append(lambda: (f.w.bar(0xb9bcb9, L * 0.35, L * 0.65, 3.3, 3.6, 0, 3.0), [f.w.bar(EISEN, L * v - 0.08, L * v + 0.08, -0.3, 3.3, 2.7, 2.86) for v in (0.37, 0.5, 0.63)]))
    a.waende(regel)
    a.daecher(lambda d: FLACH if d.steil < 0.14 else 'schiefer#565b5f' if d.m[0] < 27 else DA, 0.35, 0.12, rand=0xb5b8b5, attika=0.35, flach=FLACH, trauf=0x6b5f55)
    for d in a.dach:
        if d.flaeche > 80 and d.steil > 0.35:
            a.gauben(d, [0.14, 0.32, 0.5, 0.68, 0.86] if d.flaeche > 200 else [0.3, 0.7], 1.3, 1.3, DA, WEISS, ein=1.2, bogen=0.0, spalten=2, sprossen=())
    dachreiter(b, 33.6, -38.5, 23.0, 1.1, 12.0, 'schiefer#565b5f', 0xb9b3a4, 2.4)
    dachtechnik(b, 28, 32, -20, -9, 16.0)
    for r in range(4):
        for i in range(7):
            x, z = 11 + 4.1 * i, -14 + 3.4 * r
            if x < 26:
                b.on(0x2e3540).face([(x, 16.5, z), (x + 3.6, 16.5, z), (x + 3.6, 16.9, z - 1.2), (x, 16.9, z - 1.2)], (0, 1, 0.3))
    for i in range(10):
        b.on(0x2e3540).face([(-8, 20.3, -82 + 3.6 * i), (3, 20.3, -82 + 3.6 * i), (3, 20.6, -84 + 3.6 * i), (-8, 20.6, -84 + 3.6 * i)], (0, 1, 0.2))
    return a.fertig()


def johanniter():
    ZI, BB = 'klinker#80594c', 0xdcdcd5
    a = Amt('Johanniterkrankenhaus')
    b = a.b

    def regel(f):
        L, (x, z) = f.L, f.m
        F = f.haus['base']
        f.mat = ZI
        if L < 3 or f.eck - f.y0 < 2:
            return
        if f.eck > 28 and L > 25:  # Bettenhaus: Brüstungsbänder über die ganze Länge
            f.mat = BB
            raster(f, 3.4, F + (0 if z < 0 else 0), BB, 'halle', 1.15, 7.2, BB, 0.22, 0.9 if z < -1 else 0.35, 0x6b7274, 1.8)
        elif abs(f.n[1]) > 0.7 or f.eck < 17:
            y = max(F, f.y0) + 1.0
            while y + 1.7 < f.eck - 0.4:
                bandfenster(f, y, 1.7, 0.8, 1.5, 0xd5d7d3, 0.2)
                y += 3.45
        elif f.eck > 28:
            for s in range(8):
                f.offen('r', L * 0.5, F + 1.2 + 3.4 * s, 1.3, 1.8, cols=1, rows=(), rahmen=0xd5d7d3) if F + 1.2 + 3.4 * s > f.y0 else None
        f.band(BB, f.eck - 0.4, 0.4, 0.15)
    a.waende(regel)
    a.daecher(FLACH, 0.1, 0.05, rand=BB, attika=0.4, flach=FLACH)
    for r in range(4):
        for x0, x1 in ((-107, -84), (-44, -11)):
            z = -14 + 3.2 * r
            b.on(0x2e3540).face([(x0, 30.6, z), (x1, 30.6, z), (x1, 30.95, z - 2.2), (x0, 30.95, z - 2.2)], (0, 1, 0.2))
    dachtechnik(b, -82, -70, -13, -6, 30.3)
    b.quader(0xd9dad4, -59, -44, 8.6, 9.0, 31, 37.4)
    return a.fertig()


def waldklinik():
    BE, ST, GE = 'stein#cdc8ba', 'stein#aaa598', 'stoff#c9ab62'
    a = Amt('Waldkrankenhaus')
    b = a.b

    def regel(f):
        L, (x, z) = f.L, f.m
        F = f.haus['base']
        f.mat = ST
        if L < 2.5 or f.eck - f.y0 < 2:
            return
        if f.eck > 18 and abs(f.n[1]) > 0.9 and L > 14:
            raster(f, 3.45, F, BE, 'halle', 1.3, 7.2, BE, 0.3, 0.5, 0x55595a, 1.8)
            if f.n[1] > 0:  # ausgestellte Markisen in einzelnen Fensterfeldern
                def markisen():
                    n = round(L / 3.6)
                    for s in range(1, 7):
                        for i in range(n):
                            y = F + 3.45 * (s + 1) - 0.05
                            if (i * 5 + s * 3) % 4 < 2 and y < f.eck and y - 2 > f.y0:
                                u = L * i / n
                                f.w.on(GE).face([f.w.P(u + 0.15, y, 0.2), f.w.P(u + 3.4, y, 0.2), f.w.P(u + 3.4, y - 0.75, 1.0), f.w.P(u + 0.15, y - 0.75, 1.0)], f.w.V(0, 0.5, 1))
                f.danach.append(markisen)
        elif f.eck > 18 and abs(f.n[0]) > 0.9:
            f.fugen(0x97928a, F, f.eck, 1.1, 0.02)
        else:
            y = max(F, f.y0) + 0.9
            while y + 1.6 < f.eck - 0.35:
                bandfenster(f, y, 1.6, 0.6, 1.5, 0x55595a, 0.2)
                y += 3.45
        f.band(BE, f.eck - 0.6, 0.6, 0.25)
    a.waende(regel)
    a.daecher(FLACH, 0.1, 0.05, rand=BE, attika=0.45, flach=FLACH)
    b.quader('stein#b7b3a8', 20.5, 38, 21, 28.2, -37.5, -15, True)
    dachtechnik(b, 24, 35, -34, -19, 28.2)
    b.quader('stein#b7b3a8', 69.5, 81.5, 15, 18.2, -32, -25.5, True)
    b.quader(BE, 3, 16, 3.6, 3.95, -36, -29)
    for x in (4, 15):
        b.quader(BE, x - 0.15, x + 0.15, -0.3, 3.7, -29.6, -29.2)
    return a.fertig()


# ---------------------------------------------------------------- Hardthöhe

def kreuzbau():
    BE, BR, BL = 'stein#b9b5a9', 0xc2beb2, 'blech#4b5764'
    a = Amt('Hardthoehe-Kreuzbau')
    b = a.b

    def regel(f):
        f.mat, L = BE, f.L
        F = f.haus['base']
        if f.eck - f.y0 < 2:
            return
        if L < 9:
            f.mat = BL
            if L > 2:
                f.offen('r', L / 2, F + 1.2, min(1.4, L - 0.8), f.eck - F - 2.6, cols=1, rows=[i / 7 for i in range(1, 7)], rahmen=0x3a434d, glas='halle', t=0.2)
        else:
            raster(f, 3.48, F, BR, 'halle', 1.25, 7.2, BE, 0.45, 0.4, 0x5b6063, 1.8)
    a.waende(regel)
    from mathutils import Vector
    from mathutils.geometry import tessellate_polygon
    haupt = max(a.dach, key=lambda d: len(d.ring))
    ringe_ = [[(p[0], p[2]) for p in haupt.ring]] + [[(-108.4, 40.9), (-60.9, 41.0), (-61.0, 88.4), (-108.5, 88.3)], [(-90.3, -18.2), (-42.8, -18.1), (-42.9, 29.4), (-90.4, 29.3)], [(-72.2, -77.1), (-24.7, -77.0), (-24.8, -29.5), (-72.3, -29.6)]]
    alle = [p for r in ringe_ for p in r]
    for t in tessellate_polygon([[Vector((x, z, 0)) for x, z in r] for r in ringe_]):
        b.on(FLACH).face([(alle[i][0], 24.39, alle[i][1]) for i in t], (0, 1, 0))
    for f in a.felder:
        if f.eck > 24 and f.L > 0.3:
            f.w.bar(BR, -0.06, f.L + 0.06, 24.25, 24.85, -0.28, 0.5 if f.L > 9 else 0.07, back=True)
    y = 24.4
    for x, z in ((-75, -88), (-65, -95), (-18, -78), (-17, -69), (-88, -38), (-96, -28), (-26, -20), (-38, -8), (-101, 22), (-112, 32), (-50, 38), (-57, 50), (-118, 82), (-130, 92), (-72, 108), (-63, 100)):
        b.quader(BL, x - 4, x + 4, y, y + 3.4, z - 4, z + 4, True)
        b.quader(BR, x - 4.2, x + 4.2, y + 3.4, y + 3.7, z - 4.2, z + 4.2, True)
    return a.fertig()


def pyramide():
    PL, GL, BE, WE = 'blech#8d9a94', 'spiegel#5f86a0', 'stein#b4b1a7', 'blech#d5d8d6'
    a = Amt('Hardthoehe-Pyramide')
    b = a.b
    a.leer()
    X, Z, H = 23.5, -7.0, 16.5
    E = [(56, Z), (X, 22), (-8.5, Z), (X, -36)]
    S = (X, H, Z)
    for i in range(4):  # vier Dachflächen, dazwischen verglaste Kehlen
        p, q = E[i], E[(i + 1) % 4]
        m = ((p[0] + q[0]) / 2 + (X - (p[0] + q[0]) / 2) * 0.16, (p[1] + q[1]) / 2 + (Z - (p[1] + q[1]) / 2) * 0.16)
        n0 = (m[0] - X, 14, m[1] - Z)
        for u, v in ((p, m), (m, q)):
            P = lambda s, t: tuple(S[k] + ((((u[0], 0.6, u[1])[k] - S[k]) * (1 - t) + ((v[0], 0.6, v[1])[k] - S[k]) * t)) * s for k in range(3))
            for r in range(8):
                s0, s1 = r / 8, (r + 1) / 8
                breit = lambda s: min(0.9, 1.9 / (22 * max(s, 0.06)))  # Glasband gleichbleibender Breite an der Kante
                if u is p:
                    g0, g1 = breit(s0), breit(s1)
                    b.on(GL).face([P(s0, 0), P(s1, 0), P(s1, g1), P(s0, g0)], n0)
                    b.on(PL).face([P(s0, g0), P(s1, g1), P(s1, 1), P(s0, 1)], n0)
                else:
                    g0, g1 = 1 - breit(s0), 1 - breit(s1)
                    b.on(GL).face([P(s0, g0), P(s1, g1), P(s1, 1), P(s0, 1)], n0)
                    b.on(PL).face([P(s0, 0), P(s1, 0), P(s1, g1), P(s0, g0)], n0)
                if r:
                    A, B = P(s0, 0), P(s0, 1)
                    b.on(0x75817c).tube([(A[0], A[1] + 0.04, A[2]), (B[0], B[1] + 0.04, B[2])], 0.05, seg=3)
            # Bodenkante und Betonsockel
            w = Wand(b.on, (v[0], v[1]), (u[0], u[1])) if (v[0] - u[0]) * (Z - u[1]) - (v[1] - u[1]) * (X - u[0]) < 0 else Wand(b.on, (u[0], u[1]), (v[0], v[1]))
            w.bar(BE, 0, w.L, -1.5, 0.7, -0.5, 0.15)
        # Einschnitt in der Mitte der Seite: dreieckige Glasfront mit Betonrahmen
        d = (m[0] - X, m[1] - Z)
        l = math.hypot(*d)
        d = (d[0] / l, d[1] / l)
        t = (-d[1], d[0])
        O = lambda s, y, o: (m[0] + t[0] * s + d[0] * o, y, m[1] + t[1] * s + d[1] * o)
        b.on('glas').face([O(-6.5, 0.1, 0.6), O(6.5, 0.1, 0.6), O(0, 6.8, 0.6)], (d[0], 0, d[1]))
        for s in (-1, 1):
            b.on(BE).face([O(6.5 * s, 0.1, 0.6), O(0, 6.8, 0.6), O(0, 6.8, -9), O(6.5 * s, 0.1, -3)], (t[0] * s, 1, t[1] * s))
            b.on(BE).tube([O(7.1 * s, -0.6, 0.9), O(0, 7.3, 0.9)], 0.42, seg=4)
            b.on(0x5d6466).tube([O(3.2 * s, 0.1, 0.7), O(3.2 * s, 3.4, 0.7)], 0.07, seg=4)
        b.on(0x5d6466).tube([O(0, 0.1, 0.7), O(0, 6.6, 0.7)], 0.07, seg=4)
        b.on(0x5d6466).tube([O(-3.9, 2.8, 0.7), O(3.9, 2.8, 0.7)], 0.07, seg=4)
    b.dreh(GL, X, Z, [(1.6, H - 0.4), (0.05, H + 1.3)], 4, False)
    # Röhrenbrücken über den Teich
    def rohr(z0, z1, r=1.75, y=5.0, offen=False):
        n = max(2, round(abs(z1 - z0) / (2.2 if offen else 6)))
        k = 14
        for j in range(n):
            za, zc = z0 + (z1 - z0) * j / n, z0 + (z1 - z0) * (j + (0.42 if offen else 1)) / n
            dreh = (z1 - z0) / n * 0.8 if offen else 0
            for i in range(k):
                g, h = TAU * i / k, TAU * (i + 1) / k
                if offen and 9 <= i <= 12:
                    continue
                p = lambda w, z: (X + math.cos(w) * r, y + math.sin(w) * r, z + dreh * w / TAU)
                fenster = not offen and i in (0, 6) and j % 1 == 0
                b.on('halle' if fenster else WE).face([p(g, za), p(h, za), p(h, zc), p(g, zc)], (math.cos(g + 0.2), math.sin(g + 0.2), 0))
                if offen:
                    b.on(0xb9bdbb).face([p(g, za), p(h, za), p(h, zc), p(g, zc)], (-math.cos(g + 0.2), -math.sin(g + 0.2), 0))
        b.quader(BE, X - 1.2, X + 1.2, y - r + 0.1, y - r + 0.35, min(z0, z1), max(z0, z1), True)
        m = max(1, round(abs(z1 - z0) / 14))
        for j in range(m + 1):
            z = z0 + (z1 - z0) * j / m
            b.dreh(BE, X, z, [(0.45, -2.5), (0.4, y - r + 0.2)], 10)
    rohr(8, 34)
    rohr(34, 60, offen=True)
    rohr(-25, -52)
    return a.fertig()


# ---------------------------------------------------------------- Hallen

def basketball():
    WE, HE, GR = 0xe2e4e2, 0xcfd2d0, 0x8f9698
    a = Amt('Basketball-Halle')  # Vorplatz liegt auf y = 6, der Rundbau steht am Hang auf 4
    b = a.b
    a.leer()
    halle = [(-44, 0), (44, 0), (44, -75), (-44, -75)]
    a.ring(halle, -1.0, 16.6, 'halle', 1)
    a.dachflaeche(*[(x, 16.6, z) for x, z in halle], marke='halle')

    def regel(f):
        L = f.L
        f.mat = WE
        n = max(1, round(L / 5.5))
        f.fugen(0xc6c9c7, 4, 16, 1.2, 0.012)
        for i in range(n + 1):
            f.lisene(HE, min(max(L * i / n, 0.2), L - 0.2), 0.3, -1, 16.2, 0.2)
        if f.n[1] < 0.9:
            for i in range(n):
                f.offen('r', L * (i + 0.5) / n, 13.6, L / n - 0.7, 1.4, cols=3, rows=(), rahmen=GR)
        f.band(GR, 16.1, 0.5, 0.2)
    a.waende(regel)
    a.daecher(0xa9adab, 0.1, 0.05, rand=WE, attika=0.5, flach=0xa9adab)
    # geschwungene Vorderwand: links hoch, nach rechts auslaufend
    K = []
    for i in range(17):
        t = i / 16
        K.append((-25 + 53.5 * t, 28 - 7.4 * t - 4.6 * math.sin(math.pi * t), 13.4 - 3.0 * t ** 0.8))
    for (x0, z0, h0), (x1, z1, h1) in zip(K, K[1:]):
        w = Wand(b.on, (x0, z0), (x1, z1))
        i = K.index((x0, z0, h0))
        for o, s in ((0, 1), (-0.45, -1)):
            b.on(WE).face([w.P(0, -1, o), w.P(w.L, -1, o), w.P(w.L, h1, o), w.P(0, h0, o)], w.V(0, 0, s))
        b.on(GR).face([w.P(0, h0 + 0.03, 0.08), w.P(w.L, h1 + 0.03, 0.08), w.P(w.L, h1 + 0.03, -0.5), w.P(0, h0 + 0.03, -0.5)], (0, 1, 0))
        w.bar(GR, 0, w.L, -1, 6.5, 0, 0.05, ends=False)
        if i in (1, 15):
            w.q(DARK, 0.5, 2.7, 5.9, 9.6 if i == 1 else 8.4, 0.03)
            w.bar(GR, 0.4, 0.5, 5.9, 9.7 if i == 1 else 8.5, 0, 0.08)
            w.bar(GR, 2.7, 2.8, 5.9, 9.7 if i == 1 else 8.5, 0, 0.08)
        if i % 4 == 2:
            w.bar(DARK, 1, 1.5, h0 - 1.1, h0 - 0.95, 0, 0.35)
    b.on(WE).face([(-25, -1, 28), (-25, 13.4, 28), (-25.35, 13.4, 27.7), (-25.35, -1, 27.7)], (-1, 0, 0.5))
    w = Wand(b.on, (28.5, 20.4), (28.5, 0))
    w.bar(WE, 0, w.L, -1, 10.6, -0.4, 0)
    for i in range(3):
        w.q('halle', 2.5 + 6 * i, 6.5 + 6 * i, 7.2, 9.4, 0.04)
    # Dach über dem Foyer und offener Eingang unter dem Fachwerkträger
    dach = [(-34, 0), (-33, 9), (-25.2, 27.4)] + [(x, z - 0.4) for x, z, h in K[1:]] + [(28.3, 0)]
    b.on(0xa9adab).face([(x, 10.6, z) for x, z in dach], (0, 1, 0))
    b.on(0xd3d5d2).face([(x, 9.9, z) for x, z in dach], (0, -1, 0))
    for i in range(6):
        b.quader('halle', -20 + 8 * i, -15.5 + 8 * i, 10.5, 11.1, 4, 14, True)
    w = Wand(b.on, (-34, 5), (-25.3, 27.4))
    w.bar(0xc3c8c8, 0, w.L, 9.7, 11.3, -0.3, 0.1)
    for i in range(int(w.L / 0.6)):
        w.bar(GR, 0.6 * i, 0.6 * i + 0.04, 9.75, 11.2, 0.1, 0.13, ends=False)
    n = 12
    w.bar(WE, 0, w.L, 8.05, 8.3, -0.15, 0.1)
    for i in range(n):
        u, v = w.L * i / n, w.L * (i + 1) / n
        for p, q in (((u, 8.2), ((u + v) / 2, 9.75)), (((u + v) / 2, 9.75), (v, 8.2))):
            b.on(WE).tube([w.P(*p, 0), w.P(*q, 0)], 0.11, seg=4)
    for u in (0.4, w.L - 0.6):
        b.dreh(WE, *[w.P(u, 0, -0.2)[k] for k in (0, 2)], [(0.28, 3), (0.28, 9.8)], 10)
    w = Wand(b.on, (-26.5, 0), (-18.5, 24.5))  # Glaswand hinter dem überdachten Vorplatz
    w.q('halle', 0, w.L, 5.5, 9.9, 0)
    for i in range(17):
        w.bar(0x4d5558, w.L * i / 16 - 0.05, w.L * i / 16 + 0.05, 5.5, 9.9, 0, 0.08)
    w.bar(0x4d5558, 0, w.L, 8.3, 8.4, 0, 0.08)
    b.quader('stein#a5a5a0', -33.6, -18.5, 4.5, 6.05, 0, 9)
    # Rundbau mit Balkonring auf Stützen
    X, Z = -42, -4
    b.dreh('stein#b9b9b3', X, Z, [(8.5, 0), (8.5, 10)], 32)
    ringe(b, X, Z, 0xc3c8c8, [(8, 9.7), (14.0, 9.8), (14.2, 9.8), (14.2, 11.2), (13.9, 11.2), (10.5, 11.2)], 48)
    ringe(b, X, Z, WE, [(11.0, 11.2), (11.0, 15.6), (12.2, 15.7), (12.2, 15.9), (11.0, 16.0), (11.0, 16.6), (0.05, 16.7)], 48)
    for g0, g1 in ((-2.6, -1.9), (-1.7, -1.0)):
        for i in range(6):
            g, h = g0 + (g1 - g0) * i / 6, g0 + (g1 - g0) * (i + 1) / 6
            w = Wand(b.on, (X + math.sin(g) * 11.05, Z + math.cos(g) * 11.05), (X + math.sin(h) * 11.05, Z + math.cos(h) * 11.05))
            w.q('glas', 0.03, w.L - 0.03, 11.4, 14.4, 0.03)
    for i in range(24):
        g, h = TAU * i / 24, TAU * (i + 1) / 24
        P = lambda q, r, y: (X + math.sin(q) * r, y, Z + math.cos(q) * r)
        if i % 2 == 0:
            b.dreh('stein#b9b9b3', *P(g, 12.6, 0)[::2], [(0.32, 0), (0.32, 9.8)], 10)
        b.on(GR).tube([P(g, 14.0, 11.2), P(g, 14.0, 12.25)], 0.04, seg=4)
        for y in (11.55, 11.9, 12.25):
            b.on(GR).tube([P(g, 14.0, y), P(h, 14.0, y)], 0.03, seg=4)
        b.on(GR).tube([P(g, 11.0, 15.1), P(g, 12.6, 15.5)], 0.05, seg=4)
    for x, z in ((-20, -20), (18, -20), (-10, -52), (24, -50)):
        dachtechnik(b, x - 5, x + 5, z - 2, z + 2, 16.6)
    return a.fertig()


def hardtberg():
    WE, BL, GR = 'stoff#dadbd6', 'blech#8b99a5', 'blech#76848f'
    a = Amt('Hardtberghalle')
    b = a.b
    a.leer()
    k = a.koerper
    k(-4.5, 37.5, -77.5, -9, -0.6, 6.0, art='flach', marke='halle')
    k(-7, 40, -9, 0, -0.6, 5.6, art='flach', marke='vorbau')
    k(-19.5, -7, -70, 0, -0.6, 3.9, art='flach', marke='west')
    k(40, 46.5, -60, -6, -0.6, 3.0, art='flach', marke='ost')

    def regel(f):
        f.mat, L, m = WE, f.L, f.marke
        if m == 'vorbau' and f.n[1] > 0.9:
            n = 9
            for i in range(n):
                u = L * (i + 0.5) / n
                if 2 <= i <= 6:
                    f.offen('r', u, 0.05, L / n - 0.5, 2.6, art='glastuer', rahmen=ROT, cols=4, t=0.4)
                    f.offen('r', u, 3.0, L / n - 0.5, 1.5, cols=4, rows=(), rahmen=0x6d7577)
                else:
                    f.offen('r', u, 1.0, L / n - 1.0, 1.6, cols=4, rows=(), rahmen=0x6d7577)
        elif m == 'west' and L > 20:
            f.reihe('r', 1.5, 2.6, 1.3, schritt=4.4, cols=3, rows=(), rahmen=0x6d7577)
        elif m == 'ost':
            f.mat = 'stoff#8b9f8b'
            f.reihe('r', 1.0, 2.2, 1.2, schritt=4.4, cols=2, rows=(), rahmen=0x6d7577) if L > 20 else None
        elif m == 'halle' and abs(f.n[1]) > 0.9:
            f.offen('r', L / 2, 0.05, 3.2, 3.0, art='tuer', tuer=ROT)
        f.band(GR, f.eck - 0.4, 0.4, 0.2)
    a.waende(regel)
    a.daecher(lambda d: 0x8d948c if d.marke == 'ost' else FLACH, 0.1, 0.05, rand=GR, attika=0.25, flach=FLACH, nur=lambda d: d.marke != 'halle')
    # Halle: geneigte Blechflanken, darüber acht Sheds mit Lichtbändern
    x0, x1, z0, z1, i0, i1 = -4.5, 37.5, -77.5, -9, 1.5, 31.5
    for x, xi, s in ((x0, i0, -1), (x1, i1, 1)):
        b.on(BL).face([(x, 6, z0), (x, 6, z1), (xi, 10.2, z1), (xi, 10.2, z0)], (s, 1.4, 0))
        for j in range(18):
            z = z0 + (z1 - z0) * j / 17
            b.on(GR).tube([(x, 6.08, z), (xi, 10.28, z)], 0.07, seg=3)
    n, t = 8, (z1 - z0) / 8
    for j in range(n):
        za, zc = z0 + t * j, z0 + t * (j + 1)
        b.on(BL).face([(i0, 10.2, zc), (i1, 10.2, zc), (i1, 12.4, za + 0.6), (i0, 12.4, za + 0.6)], (0, 1, 0.3))
        b.on('halle').face([(i0, 10.2, za), (i1, 10.2, za), (i1, 12.4, za + 0.6), (i0, 12.4, za + 0.6)], (0, 0.2, -1))
        for x, s in ((i0, -1), (i1, 1)):
            b.on(WE).face([(x, 10.2, za), (x, 10.2, zc), (x, 12.4, za + 0.6)], (s, 0, 0))
        for i in range(1, 12):
            x = i0 + (i1 - i0) * i / 12
            b.on(0x6d7577).tube([(x, 10.25, za - 0.03), (x, 12.4, za + 0.55)], 0.05, seg=3)
    for z, s in ((z0, -1), (z1, 1)):
        b.on(BL).face([(x0, 6, z), (x1, 6, z), (i1, 10.2, z), (i0, 10.2, z)], (0, 0, s))
    # spitz zulaufendes Vordach
    y = 4.1
    b.on(BL).face([(4, y + 0.3, 0), (29, y + 0.3, 0), (16.7, y + 1.6, 12)], (0, 1, 0))
    b.on(0xc9ccc9).face([(4, y, 0), (29, y, 0), (16.7, y + 1.3, 12)], (0, -1, 0))
    for p, q in (((4, 0), (16.7, 12)), ((16.7, 12), (29, 0))):
        h0, h1 = (0, 1.3) if p[0] < 10 else (1.3, 0)
        b.on(ROT).face([(p[0], y + h0, p[1]), (q[0], y + h1, q[1]), (q[0], y + h1 + 0.32, q[1]), (p[0], y + h0 + 0.32, p[1])], (q[1] - p[1] and (-1 if p[0] < 10 else 1), 0, 1))
    b.dreh(0xc9ccc9, 16.7, 9.6, [(0.2, -0.6), (0.2, y + 1.0)], 10)
    for j in range(7):
        b.dreh(0xd7dcdb, -13.2, -64 + 9.6 * j, [(1.1, 3.9), (1.1, 4.3), (0.7, 4.8), (0.05, 5.0)], 10)
    schrift_an(Wand(b.on, (-7, 0), (40, 0)), 'HARDTBERGHALLE', 37.5, 4.75, 0.55, 0x4a5358, 0.1, 0.24)
    return a.fertig()


def augustinusturm(b, x, z):
    BE = 'stein#c9c6bb'
    b.dreh(BE, x, z, [(2.4, -0.5), (2.3, 26.0)], 24)
    for i in range(12):
        g = TAU * i / 12
        w = Wand(b.on, (x + math.sin(g - 0.09) * 2.33, z + math.cos(g - 0.09) * 2.33), (x + math.sin(g + 0.09) * 2.33, z + math.cos(g + 0.09) * 2.33))
        w.q(DARK, 0, w.L, 20.6, 24.8, 0.05)
    ringe(b, x, z, BE, [(2.3, 26.0), (2.45, 26.0), (2.45, 26.4), (0.05, 26.5)], 24)
    kreuz(b, x, 26.4, z, 2.4)


def bastion():
    """Alte Bastionsmauer am Annagraben (Fotos 2004 bis November 2019): zwei Seiten der Bastion Sterntor, geböschter Ziegel mit eingestreuten Basalten, Rundgesims,
    dunkle Abdeckung und an der Spitze die Wappenkartusche mit zwei Löwen. Spitze im Ursprung, x nach Süden, z nach Westen, y = 0 auf 6,4 m."""
    b, z = Bau(), random.Random(5)
    on, SAND, ZIEGEL = b.on, 0xb5a88c, lit('klinker', 0x7f5c4e)
    ring = [(-23.0, -35.3), (0.0, 0.0), (41.0, -22.5), (52.5, -28.6)]
    norm = [Wand(on, p, q).n for p, q in zip(ring, ring[1:])]
    def an(i, o):
        """Punkt i um o nach außen gerückt, an den Ecken auf Gehrung"""
        n = [norm[k] for k in (i - 1, i) if 0 <= k < len(norm)]
        s = [sum(c) for c in zip(*n)]
        k = o * len(n) / (s[0] ** 2 + s[2] ** 2) * (len(n) if len(n) == 2 else 1) if len(n) == 1 else 2 * o / (s[0] ** 2 + s[2] ** 2)
        return ring[i][0] + s[0] * k, ring[i][1] + s[2] * k
    def lauf(mat, pts):
        """Profil aus (o, y) von oben nach unten um alle Seiten"""
        for i, n in enumerate(norm):
            for (oa, ya), (ob, yb) in zip(pts, pts[1:]):
                p, q, r, s = an(i, oa), an(i + 1, oa), an(i + 1, ob), an(i, ob)
                on(mat).face([(p[0], ya, p[1]), (q[0], ya, q[1]), (r[0], yb, r[1]), (s[0], yb, s[1])], (n[0] * (ya - yb), ob - oa, n[2] * (ya - yb)))
    FUSS, KOPF, H = 1.35, 0.86, 3.45
    tiefe = lambda y: KOPF + (FUSS - KOPF) * (H - y) / (H + 0.6)
    lauf(ZIEGEL, [(KOPF, H), (FUSS, -0.6)])
    rund = [(KOPF + 0.13 * math.sin(math.pi * k / 6), H + 0.12 + 0.12 * math.cos(math.pi * k / 6)) for k in range(7)]
    lauf(0x9d9480, [(-0.3, H + 0.24)] + rund)
    lauf(0x5d5555, [(-0.3, H + 0.72), (0.78, H + 0.72), (0.78, H + 0.24)])
    basalt = (0x3f4147, 0x4a4b4f, 0x55524e, 0x47484a, 0x8c8474, 0x6d665c)
    for p, q in zip(ring, ring[1:]):
        w = Wand(on, p, q)
        n = round(w.L / 0.92)
        for i in range(n):
            for j in range(5):
                if z.random() < 0.17:
                    continue
                u, y = (i + 0.5 + 0.5 * (j % 2) + z.uniform(-0.22, 0.22)) * w.L / n, 0.05 + j * 0.7 + z.uniform(-0.14, 0.14)
                if not 0.5 < u < w.L - 0.5 or (p == (0.0, 0.0) and u < 2.3 and y > 1.1) or (q == (0.0, 0.0) and w.L - u < 2.3 and y > 1.1):
                    continue
                r, g, m = z.uniform(0.17, 0.33), z.random() * 6.28, z.choice((5, 6, 6, 7))
                P = [(r * z.uniform(0.8, 1.1) * math.cos(g + 6.283 * k / m), 1.12 * r * z.uniform(0.8, 1.1) * math.sin(g + 6.283 * k / m)) for k in range(m)]
                on(z.choice(basalt)).face([w.P(u + a, y + c, tiefe(y + c) + 0.022) for a, c in P], w.V(0, 0.13, 1))
    # Spitze: helle Eckquader und das Wappen
    d = (norm[0][0] + norm[1][0], norm[0][2] + norm[1][2])
    d = (d[0] / math.hypot(*d), d[1] / math.hypot(*d))
    ecke = lambda y, o=0.0: (an(1, tiefe(y))[0] + d[0] * o, y, an(1, tiefe(y))[1] + d[1] * o)
    links, rechts = Wand(on, ring[1], ring[0]), Wand(on, ring[1], ring[2])
    A = lambda s, u, y, o: ((ring[1][0] + (links if s < 0 else rechts).d[0] * u + norm[0 if s < 0 else 1][0] * (tiefe(y) + o)), y, (ring[1][1] + (links if s < 0 else rechts).d[1] * u + norm[0 if s < 0 else 1][2] * (tiefe(y) + o)))
    for y, r in ((-0.1, 0.34), (0.32, 0.3), (0.72, 0.36), (1.1, 0.33), (1.38, 0.3)):
        on(0x8f8a78).ellipsoid(ecke(y, -0.52), (r + 0.2, 0.25, r + 0.2), 8, 5)
    for s in (-1, 1):
        on(SAND).tube([ecke(1.64, -0.1)] + [A(s, u, y, 0.06) for u, y in ((0.3, 1.6), (0.6, 1.56), (0.95, 1.49), (1.35, 1.42), (1.75, 1.4))], 0.13, seg=8)
        for k in range(5):  # Falten des Tuchs
            on(0xa3977c).tube([A(s, 0.25 + k * 0.32, 1.7 - k * 0.05, 0.15), A(s, 0.42 + k * 0.32, 1.5 - k * 0.05, 0.19)], 0.022, seg=4)
        # Löwe, aufgerichtet, die Pranke am Schild
        l = lambda u, y, o=0.16: A(s, u, y, o)
        T, E = on(SAND).tube, on(SAND).ellipsoid
        E(l(1.14, 2.0), (0.17, 0.22, 0.17), 10, 7), E(l(1.05, 2.25), (0.13, 0.24, 0.14), 10, 7), E(l(0.98, 2.48), (0.16, 0.22, 0.17), 10, 7), E(l(0.9, 2.8, 0.2), (0.14, 0.14, 0.14), 10, 7), E(l(0.77, 2.76, 0.22), (0.1, 0.065, 0.075), 8, 5), E(l(0.8, 2.69, 0.22), (0.07, 0.035, 0.06), 6, 4)
        for y, o in ((2.92, 0.12), (2.92, 0.28)):
            E(l(0.98, y, o), (0.035, 0.05, 0.035), 5, 4)
        T([l(1.16, 1.98), l(0.93, 1.86, 0.25), l(1.0, 1.64, 0.2), l(0.97, 1.56, 0.2), l(0.8, 1.55, 0.24)], 0.075, seg=7)
        T([l(1.22, 1.95, 0.1), l(1.4, 1.74, 0.12), l(1.62, 1.56, 0.12), l(1.6, 1.48, 0.12), l(1.44, 1.48, 0.16)], 0.07, seg=7)
        T([l(0.95, 2.5, 0.26), l(0.76, 2.36, 0.32), l(0.56, 2.42, 0.3), l(0.42, 2.44, 0.26)], 0.062, seg=7)
        T([l(0.95, 2.52, 0.1), l(0.74, 2.56, 0.18), l(0.5, 2.66, 0.2)], 0.055, seg=7)
        T([l(1.26, 1.95), l(1.5, 2.05), l(1.44, 2.32), l(1.56, 2.42)], 0.03, seg=5)
        for k in range(14):  # Mähne in Locken um Kopf und Brust
            g = k * 2.4
            on(0xa89c80 if k % 2 else SAND).ellipsoid(l(1.03 + 0.03 * math.sin(g), 2.98 - 0.045 * k, 0.17 + 0.12 * math.cos(g)), (0.085, 0.09, 0.085), 6, 4)
        # Rollwerk am Schild
        for y0, r0, u0 in ((1.9, 0.15, 0.3), (2.2, 0.11, 0.38), (2.62, 0.12, 0.36), (2.96, 0.15, 0.4)):
            T([A(s, u0 + r0 * (1 - k / 17) * math.cos(k * 0.6 - 1.5), y0 + r0 * (1 - k / 17) * math.sin(k * 0.6 - 1.5), 0.14) for k in range(14)], 0.04, seg=6)
    on(0xc2b699).ellipsoid(ecke(2.3, -0.36), (0.55, 0.52, 0.55), 16, 10)
    on(SAND).ellipsoid(ecke(1.76, -0.3), (0.46, 0.15, 0.46), 12, 6)
    e = ecke(2.74, -0.2)
    W.krone(on, e, 0.24, 0.5, SAND, SAND)
    e = ecke(H, -0.2)
    b.dreh(SAND, e[0], e[2], [(0.2, H - 0.14), (0.5, H + 0.02), (0.56, H + 0.2), (0.6, H + 0.26), (0.0, H + 0.28)], 14)
    return b.t.skins


def klaerbecken(felder, um, hoch):
    """Abgedeckte Becken des Klärwerks an der Nordbrücke (Luftbild 2025): Felder aus gerippten, graugrünen Kunststoffplatten auf Betonwänden, in der Mitte eine Rinne,
    am Rand Geländer. Felder als Ecken W, N, O, S in Spielmetern, Rippen laufen von W nach N. x nach Osten, z nach Süden, y = 0 auf dem Boden des Hofs."""
    def bau():
        b = Bau()
        on, PLATTE, RIPPE, BETON, RINNE = b.on, 0xa7ab98, 0x959a87, 'stein#a39f96', 0x6d7067
        for ecken in felder:
            w, n, o, s = [(x - um[0], z - um[1]) for x, z in ecken]
            ring = W.links([w, n, o, s])
            for p, q in zip(ring, ring[1:] + ring[:1]):
                f = Wand(on, p, q)
                f.bar(BETON, -0.1, f.L + 0.1, -0.4, hoch - 0.22, -0.25, 0.1, back=True)
            lang = math.dist(w, s)
            zahl = round(lang / 1.04)

            def P(u, t, y):  # u von W nach N, t von W nach S
                a = [w[i] + (n[i] - w[i]) * u for i in (0, 1)]
                c = [s[i] + (o[i] - s[i]) * u for i in (0, 1)]
                return (a[0] + (c[0] - a[0]) * t, y, a[1] + (c[1] - a[1]) * t)
            for u0, u1 in ((0.0, 0.488), (0.512, 1.0)):
                for i in range(zahl):  # Trapezrippe: Tal, Flanke, Rücken, Flanke
                    for a, c, ya, yc, mat in ((0, 0.24, 0, 0, RIPPE), (0.24, 0.36, 0, 0.2, PLATTE), (0.36, 0.88, 0.2, 0.2, PLATTE), (0.88, 1, 0.2, 0, PLATTE)):
                        ta, tc = (i + a) / zahl, (i + c) / zahl
                        d = P(u0, tc, 0)[0] - P(u0, ta, 0)[0], P(u0, tc, 0)[2] - P(u0, ta, 0)[2]
                        l = math.hypot(*d)
                        k = -(yc - ya) / l
                        on(mat).face([P(u0, ta, hoch - 0.2 + ya), P(u1, ta, hoch - 0.2 + ya), P(u1, tc, hoch - 0.2 + yc), P(u0, tc, hoch - 0.2 + yc)], (d[0] / l * k, 1, d[1] / l * k))
                    # Stirnseiten der Rippe
                    for u, z in ((u0, -1), (u1, 1)):
                        r = (P(1, 0, 0)[0] - P(0, 0, 0)[0], P(1, 0, 0)[2] - P(0, 0, 0)[2])
                        on(RIPPE).face([P(u, (i + 0.24) / zahl, hoch - 0.2), P(u, (i + 1) / zahl, hoch - 0.2), P(u, (i + 0.88) / zahl, hoch), P(u, (i + 0.36) / zahl, hoch)], (r[0] * z, 0, r[1] * z))
            on(RINNE).face([P(0.488, 0, hoch - 0.21), P(0.512, 0, hoch - 0.21), P(0.512, 1, hoch - 0.21), P(0.488, 1, hoch - 0.21)], (0, 1, 0))
        return b.t.skins
    return bau


KLAER = {
    'Klaerbecken-Sued': (((-10365.3, -2641.2), (-10351.6, -2655.5), (-10324.9, -2629.5), (-10339.1, -2615.75)), ((-10348.25, -2656.6), (-10329.5, -2675.75), (-10306.6, -2653.25), (-10325.3, -2634.5))),
    'Klaerbecken-Nord': (((-10287.6, -2694.9), (-10269.3, -2714.0), (-10244.0, -2688.9), (-10262.2, -2670.7)), ((-10267.0, -2716.7), (-10253.8, -2730.1), (-10216.1, -2693.5), (-10229.5, -2680.5))),
}

W.schreibe({'Klaerbecken-Sued': klaerbecken(KLAER['Klaerbecken-Sued'], (-10336, -2646), 2.25), 'Klaerbecken-Nord': klaerbecken(KLAER['Klaerbecken-Nord'], (-10252, -2700), 2.4), 'Bastion-Sterntor': bastion, 'Burg-Endenich': endenich, 'Schumannhaus': schumann, 'Magdalenenkirche': magdalena, 'Trinitatiskirche': trinitatis, 'Marterkapelle': marter, 'Burg-Medinghoven': medinghoven, 'Burg-Dransdorf': dransdorf, 'Burgkapelle-Dransdorf': burgkapelle, 'Graurheindorfer-Burg': graurheindorf, 'Hardthoehe-Pyramide': pyramide, 'Hardthoehe-Kreuzbau': kreuzbau, 'Basketball-Halle': basketball, 'Hardtberghalle': hardtberg, 'Laurentiuskirche': laurentius, 'Augustinuskirche': augustinus, 'Feuerwache-1': wache1, 'Feuerwache-2': wache2, 'Feuerwache-3': wache3, 'Polizei-Ramersdorf': polizei, 'Marienhospital': marienhospital, 'Johanneshospital': johannes, 'Elisabethkrankenhaus': elisabeth, 'Josefhospital': josefhospital, 'Johanniterkrankenhaus': johanniter, 'Waldkrankenhaus': waldklinik}, 'west.bin')
