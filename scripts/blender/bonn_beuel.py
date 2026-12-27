"""Beuel und das rechte Rheinufer aus dem Baukasten `bonn_amt.py` → `src/bonn/beuel.bin`. Aufruf:
blender -b --factory-startup -P scripts/blender/bonn_beuel.py (Probe: NUR=<Modell,…> BONN_OUT=<Datei>)"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W
from autos import TAU
from bauwerk import DARK, G, HALLE, Wand
from bonn_amt import Amt, Feld, fassade, kreis, kreuz, turmuhr, umriss
from bonn_godesberg import balkon, fachwerk, gelaender, ohne
from bonn_kirchen import dachreiter, fiale, portal, wimperg
from bonn_mitte import bandfenster, laden
from bonn_sued import freitreppe, ringe, schrift_an

WEISS = 0xecebe5
EISEN = 0x4a4f52


def zinnen(w, u0, u1, y, mat, br=0.7, h=0.75, o0=-0.3, o1=0.05):
    """Zinnenkranz auf der Mauerkrone"""
    n = max(1, round((u1 - u0) / (br * 1.9)))
    t = (u1 - u0) / n
    for i in range(n):
        a = u0 + t * (i + 0.5)
        w.bar(mat, a - br / 2, a + br / 2, y, y + h, o0, o1, back=True)


def staffelgiebel(b, w, u0, u1, y0, y1, mat, dach, n=4, tief=4.0, o=0.06):
    """Treppengiebel mit Abdeckplatten und kleinem Querdach dahinter"""
    m, st = (u0 + u1) / 2, (u1 - u0) / 2 / (n + 0.5)
    h = (y1 - y0) / (n + 1)
    p = [(u0, y0), (u1, y0)]
    for i in range(n + 1):
        p += [(u1 - st * i, y0 + h * (i + 1)), (u1 - st * (i + 1), y0 + h * (i + 1))] if i < n else [(u1 - st * i, y1), (u0 + st * i, y1)]
    for i in range(n - 1, -1, -1):
        p += [(u0 + st * (i + 1), y0 + h * (i + 1)), (u0 + st * i, y0 + h * (i + 1))]
    for i in range(n + 1):  # Stufen als waagerechte Streifen
        w.bar(mat, u0 + st * i, u1 - st * i, y0 + h * i, y0 + h * (i + 1), -0.35, o, back=True)
        for a, c in ((u0 + st * i, u0 + st * (i + 1)), (u1 - st * (i + 1), u1 - st * i)) if i < n else ((u0 + st * i, u1 - st * i),):
            w.bar(mat, a - 0.08, c + 0.08, y0 + h * (i + 1), y0 + h * (i + 1) + 0.14, -0.43, o + 0.08, back=True)
    k = y1 - 0.7
    for a, c, e in ((u0 + 0.3, m, -1), (m, u1 - 0.3, 1)):
        q = [(a, y0 if e < 0 else k), (c, k if e < 0 else y0)]
        w.on(dach).face([w.P(*q[0], -0.3), w.P(*q[1], -0.3), w.P(*q[1], -tief), w.P(*q[0], -tief)], w.V(e, 1, 0))


def rundturm(b, x, z, r, y0, y1, mat, dach, spitze, hell=None, n=14, zinne=False, fuss=None):
    """Schlankes Rundtürmchen; `fuss`: Höhe, ab der es aus der Wand kragt"""
    if fuss is not None:
        ringe(b, x, z, mat, [(0.1, fuss), (r * 0.6, fuss + 0.5), (r, y0)], n)
    ringe(b, x, z, mat, [(r, y0), (r, y1)], n)
    ringe(b, x, z, hell or mat, [(r, y1 - 0.45), (r + 0.22, y1 - 0.15), (r + 0.22, y1 + 0.1), (r - 0.2, y1 + 0.1)], n)
    if zinne:
        ringe(b, x, z, 0x85847e, [(r, y1 + 0.02), (0.02, y1 + 0.02)], n)
        for i in range(8):
            g = TAU * i / 8
            c, s = math.cos(g), math.sin(g)
            b.quader(mat, x + c * r * 0.95 - 0.2, x + c * r * 0.95 + 0.2, y1 + 0.1, y1 + 0.7, z + s * r * 0.95 - 0.2, z + s * r * 0.95 + 0.2)
    if spitze:
        b.dreh(dach, x, z, [(r + 0.3, y1 + 0.05), (r * 0.75, y1 + (spitze - y1) * 0.18), (0.03, spitze)], n, False)
        b.on(0x5d5f5e).tube([(x, spitze - 0.1, z), (x, spitze + 0.9, z)], 0.035, seg=4)


def rundfenster(b, x, z, r, g, y, br, h, form='b', rahmen=WEISS, glas=G, rand=0.12):
    """Fenster an einem Rundbau in Richtung g (0 = nach vorn, im Uhrzeigersinn über rechts)"""
    t = br * 0.72 / r
    w = Wand(b.on, (x + math.sin(g - t) * r, z + math.cos(g - t) * r), (x + math.sin(g + t) * r, z + math.cos(g + t) * r))
    o = r * (1 - math.cos(t)) + 0.03
    w.poly(rahmen, umriss(form, w.L / 2, y, br, h, rand), o)
    w.poly(glas, umriss(form, w.L / 2, y, br, h), o + 0.03)


def apsis(a, x, z, r, y0, yt, h, marke, n=9, spitze=None):
    """Halbrund nach hinten (−z) mit Kegeldach"""
    P = [(x + r * math.cos(math.pi * i / n), z - r * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for p, q in zip(P, P[1:]):
        a.ring([p, q], y0, yt, marke, 2, (1,))
        a.dachflaeche((p[0], yt, p[1]), (q[0], yt, q[1]), (x, yt + h, z), marke=marke)


def chorschluss(a, P, y0, yt, spitze, marke):
    for p, q in zip(P, P[1:]):
        a.ring([p, q], y0, yt, marke, 2, (1,))
        a.dachflaeche((p[0], yt, p[1]), (q[0], yt, q[1]), spitze, marke=marke)


# ---------------------------------------------------------------- St. Josef

def josef():
    BR, RO, HE, DA = 'klinker#7c6e5e', 'klinker#8e6a5a', 'stein#a08a72', 'schiefer#5a626a'
    a = Amt('Josefkirche-Beuel')
    b, k = a.b, a.koerper
    a.leer()
    k(-5, 5, -48, -8, -0.4, 14.2, 7.1, marke='ober', ohne='vh')
    chorschluss(a, [(5, -48), (3.4, -51.4), (0, -52.6), (-3.4, -51.4), (-5, -48)], -0.4, 14.2, (0, 21.3, -48), 'chor')
    k(-10.8, 10.8, -40, -30, -0.4, 13.6, 7.4, 'x', marke='quer')
    for z0, z1 in ((-30, -9.4), (-45, -40)):
        k(-10, -5, z0, z1, -0.4, 8.4, 1.4, 'r', 'pult', 'seite', ohne='r')
        k(5, 10, z0, z1, -0.4, 8.4, 1.4, 'l', 'pult', 'seite', ohne='l')
    for x0, x1, o in ((-11, -3.8, 'r'), (3.8, 11, 'l')):
        k(x0, x1, -9.6, -1.8, -0.4, 12.6, 6.0, 'x', marke='kapelle', ohne=o)
    k(-10, 3, -60, -51, -0.4, 4.2, art='flach', marke='sakristei')
    k(4, 10, -58, -45, -0.4, 5.8, 2.6, marke='sakristei')
    k(-4, 4, -8, 0, -0.4, 36, art='offen', marke='turm')

    def regel(f):
        L, m = f.L, f.marke
        f.mat = BR
        gew = dict(art='blei', mass=HE, gewaende=(RO, 0.28, 0.08), t=0.45)
        f.sockel('stein#6b6157', 1.0, 0.14)
        if m == 'turm':
            f.mat = BR
            unten, oben = f.geteilt(20.5)
            unten.mat, oben.mat = BR, RO
            if f.richtung(0, 1, 5):
                portal(unten, L / 2, 2.1, 4.4, RO, HE, 's', 0.9, 0x4a3324, 2.0, 5, 0.8, 2, RO)
                unten.offen('s', L / 2, 9.6, 1.9, 6.0, cols=2, **gew)
            else:
                unten.offen('s', L / 2, 9.8, 1.1, 4.0, cols=1, **gew)
            unten.reihe('s', 17.0, 0.7, 2.4, n=3, rand=1.4, art='blind', rahmen=HE, gewaende=(RO, 0.16, 0.05), t=0.2)
            for e in (-1.45, 1.45):
                oben.offen('s', L / 2 + e, 22.2, 1.5, 8.2, art='lamellen', gewaende=(HE, 0.2, 0.08), t=0.6, rahmen=0x6a655e)
            for y in (8.8, 16.2):
                unten.band(HE, y, 0.35, 0.16)
            oben.band(HE, 20.5, 0.4, 0.2)
            oben.fries(HE, 34.6, 0.8, 0.8, 0.16)
            oben.band(HE, 34.6, 0.4, 0.25)
            for u in (0.5, L - 0.5):
                f.strebe(RO, u, 33.5, 1.2, 0.9, HE, 5)
        elif m == 'kapelle':
            if abs(f.n[0]) > 0.9:
                f.offen('s', L / 2, 6.4, 1.6, 5.2, cols=2, **gew)
                f.offen('s', L / 2, 1.0, 1.5, 3.4, art='tuer', tuer=0x4a3324, gewaende=(RO, 0.3, 0.12, 'offen'), t=0.5)
                f.reihe('s', 13.6, 0.6, 1.9, n=3, rand=2.3, art='blind', rahmen=HE, gewaende=(RO, 0.14, 0.05), t=0.2)
            else:
                f.offen('s', L / 2, 6.0, 1.1, 5.0, cols=2, **gew)
            for u in (0.4, L - 0.4):
                f.strebe(BR, u, 11.6, 1.0, 0.8, HE, 3)
            f.giebel(HE, 0.2, 0.3)
            f.band(RO, 12.1, 0.3, 0.1)
        elif m in ('ober', 'chor'):
            if m == 'ober':
                f.reihe('s', 10.4, 1.5, 3.0, schritt=5.1, rand=0.5, cols=2, **gew)
            else:
                f.offen('s', L / 2, 5.0, 1.5, 7.8, cols=2, **gew)
                f.strebe(BR, 0.3, 12.5, 1.3, 0.7, HE, 3)
            f.band(RO, 13.7, 0.4, 0.14)
        elif m == 'quer':
            if abs(f.n[0]) > 0.9:
                f.offen('s', L / 2, 4.6, 3.2, 8.4, cols=4, **gew)
                f.offen('k', L / 2, 14.4, 2.0, 0, art='blei', mass=HE, gewaende=(RO, 0.24, 0.08), t=0.4)
                f.giebel(HE, 0.2, 0.35)
                for u in (0.45, L - 0.45):
                    f.strebe(BR, u, 12.8, 1.3, 0.9, HE, 3)
        elif m == 'seite':
            if abs(f.n[0]) > 0.9:
                n = max(1, round(L / 5.1))
                f.reihe('s', 2.6, 1.7, 4.6, n=n, rand=0.1, cols=2, **gew)
                for i in range(n + 1):
                    f.strebe(BR, min(max(L * i / n, 0.4), L - 0.4), 7.6, 1.3, 0.75, HE, 3)
            f.band(RO, 7.9, 0.4, 0.12)
        else:
            f.reihe('s', 1.6, 0.9, 1.9, schritt=2.6, cols=1, rahmen=WEISS, gewaende=(HE, 0.14, 0.05))
    a.waende(regel)
    a.daecher(lambda d: 0x77797a if d.steil < 0.14 else DA, 0.35, 0.1, trauf=HE, rand=HE, attika=0.3, flach=0x77797a)
    for x in (-4.0, 4.0):
        rundturm(b, x, -8.6, 1.3, -0.4, 30, BR, DA, 35.5, HE, 10)
    # Turmhelm: Ziergiebel mit Uhr, vier Ecktürmchen, achteckiger Schieferhelm
    b.on(HE).face([(-4.1, 36, 0.1), (4.1, 36, 0.1), (4.1, 36, -8.1), (-4.1, 36, -8.1)], (0, 1, 0))
    for p, q in (((-4, 0), (4, 0)), ((4, 0), (4, -8)), ((4, -8), (-4, -8)), ((-4, -8), (-4, 0))):
        w = Wand(b.on, p, q)
        wimperg(b, w, 4, 35.9, 4.8, 5.0, RO, DA, 2.6, 0.12, HE)
        W.uhr(w, 4, 37.6, 0.95, 0.2, blatt=0xe6e2d6, zeiger=0x22201d, rand=0x22201d)
    for e, s in ((-1, 0), (1, 0), (1, -8), (-1, -8)):
        x, z = e * 3.85, s + (-0.15 if s == 0 else 0.15)
        b.dreh(RO, x, z, [(0.75, 33.6), (0.75, 38.2)], 8, False)
        b.dreh(HE, x, z, [(0.75, 38.0), (0.95, 38.2), (0.95, 38.45), (0.7, 38.5)], 8, False)
        b.dreh(DA, x, z, [(0.95, 38.45), (0.03, 43.2)], 8, False)
        b.on(0x5d5f5e).tube([(x, 43.0, z), (x, 44.0, z)], 0.035, seg=4)
    b.dreh(RO, 0, -4, [(3.3, 36), (3.3, 38.6)], 8, False)
    b.dreh(DA, 0, -4, [(3.7, 38.4), (2.4, 42.6), (0.05, 57.0)], 8, False)
    for i in range(4):
        g = TAU * i / 4
        w = Wand(b.on, (math.sin(g) * 2.75 - math.cos(g) * 0.7, -4 + math.cos(g) * 2.75 + math.sin(g) * 0.7), (math.sin(g) * 2.75 + math.cos(g) * 0.7, -4 + math.cos(g) * 2.75 - math.sin(g) * 0.7))
        w.y = 0
        wimperg(b, w, 0.7, 42.0, 1.2, 1.9, 0x6f3e33, DA, 1.4, 0.1, HE, False)
    kreuz(b, 0, 56.8, -4, 3.0, hahn=True)
    freitreppe(Wand(b.on, (-7, 0.4), (7, 0.4)), 7, 13, 0.75, 5)
    return a.fertig()


# ---------------------------------------------------------------- Kommende Ramersdorf

def kommende():
    WE, HE, DA, ZI, BA = 'stoff#e6e4dc', 'stoff#d6d3c9', 'schiefer#4c4d50', 'blech#9aa1a6', 'stein#6f665b'
    a = Amt('Kommende-Ramersdorf')
    b, k = a.b, a.koerper
    fluegel = lambda x, z: (x < -17.3 and z > -45) or z <= -45
    a.felder = [f for f in a.felder if fluegel(*f.m) and f.top > 5]
    a.dach = [d for d in a.dach if fluegel(d.m[0], d.m[2]) and d.y1 < 15]
    for f in a.felder:
        f.marke = 'fluegel'
    k(-10, 9.6, -8.5, 2.0, -0.4, 12.4, 5.8, 'x', marke='links')
    k(9.6, 27.4, -8.5, 3.0, -0.4, 14.2, 4.8, 'x', marke='rechts')
    k(-16.2, -9.8, -4.8, 5.4, -0.4, 16.2, art='flach', marke='zinnenturm')
    a.ring([(27.3, 1.2), (34.5, 3.4), (34.5, -3), (27.3, -6)], -0.4, 11.2, 'gang', 1, (3,))
    a.dachflaeche((27.3, 11.2, 1.2), (34.5, 11.2, 3.4), (34.5, 11.2, -3), (27.3, 11.2, -6), marke='gang')
    a.ring([(34.8, 5.0), (44.0, 4.8), (42.4, -2.6), (34.2, -2.6)], -0.4, 11.4, 'tor', 1, (1,))
    a.dachflaeche((44.0, 11.4, 4.8), (42.4, 11.4, -2.6), (38.4, 16.0, -2.6), (39.4, 16.0, 4.6), marke='tor')
    a.dachflaeche((34.8, 11.4, 5.0), (39.4, 16.0, 4.6), (38.4, 16.0, -2.6), (34.2, 11.4, -2.6), marke='tor')
    T = [(44.1, 5.0), (52.6, 2.8), (50.0, -7.9), (41.7, -5.9)]
    a.ring(T, -0.4, 17.0, 'wehrturm', 1)

    def regel(f):
        L, m = f.L, f.marke
        f.mat = WE
        gw = dict(cols=2, rows=(0.62,), rahmen=0x5b4a3c, gewaende=(HE, 0.18, 0.06), t=0.25)
        vorn = f.n[1] > 0.7
        if m == 'fluegel':
            if f.eck < 6:
                f.mat = BA
                return
            unten, oben = f.geteilt(4.2)
            for t in (unten, oben):
                if t:
                    t.mat = BA if t is unten else 'klinker#77655a'
            if unten and L > 1.8:
                unten.reihe('g', 1.2, 1.0, 1.9, schritt=2.7, cols=2, rows=(0.65,), rahmen=0xe8e6df, gewaende=('stein#8c8272', 0.14, 0.05))
            if oben and L > 1.8:
                oben.reihe('r', 5.2, 0.95, 1.3, schritt=2.7, cols=2, rows=(), rahmen=0xe8e6df)
                fachwerk(oben, 4.2, min(oben.eck, 8.4), 0x33291f, 1.3)
            return
        f.sockel(HE, 0.8, 0.12)
        f.fugen(HE, 1.2, f.eck - 0.6, 0.55, 0.006, 0.03)
        if m == 'zinnenturm':
            if L > 4:
                for y, h in ((1.4, 1.9), (6.0, 3.0), (11.4, 1.5)):
                    for e in (-0.62, 0.62):
                        f.offen('s' if y == 6.0 else 'r', L / 2 + e, y, 0.72, h, **{**gw, 'cols': 1})
            f.fries(HE, 15.4, 0.75, 0.7, 0.3)
            f.band(HE, 15.4, 0.35, 0.36)
            f.danach.append(lambda: (f.w.bar(WE, -0.3, L + 0.3, 15.75, 16.9, -0.1, 0.32, back=True), zinnen(f.w, 1.0, L - 1.0, 16.9, WE, 0.7, 0.8, -0.05, 0.32)))
        elif m in ('links', 'rechts'):
            dy = 1.0 if m == 'rechts' else 0
            n = max(1, round(L / 3.3)) if L > 12 else max(1, round(L / 2.8))
            us = [L * (i + 0.5) / n for i in range(n)]
            if vorn or f.n[1] < -0.7:
                f.reihe('r', 1.0, 1.25, 2.5, us=us, **gw)
                f.reihe('r', 5.9 + dy * 0.4, 1.3, 2.7, us=us, **gw)
                f.band(HE, 4.8 + dy * 0.3, 0.3, 0.14)
                f.fries(HE, f.eck - 0.5, 0.9, 0.6, 0.2)
                f.band(HE, f.eck - 0.5, 0.35, 0.25)
                f.danach.append(lambda: (f.w.bar(WE, 0, L, f.eck - 0.15, f.eck + 0.5, -0.1, 0.24, back=True), zinnen(f.w, 0.2, L - 0.2, f.eck + 0.5, WE, 0.6, 0.65, -0.05, 0.24)))
            else:
                f.reihe('r', 6.0, 1.2, 2.5, schritt=3.2, **gw)
                f.giebel(HE, 0.2, 0.3)
        elif m == 'gang':
            if L > 5:
                f.reihe('r', 1.0, 1.1, 2.4, n=2, **gw)
                f.reihe('r', 6.0, 1.0, 2.4, n=2, **gw)
            f.band(HE, 10.2, 0.35, 0.18)
            f.danach.append(lambda: zinnen(f.w, 0.1, L - 0.1, 11.2, WE, 0.6, 0.7))
        elif m == 'tor':
            unten, oben = f.geteilt(5.6)
            unten.mat, oben.mat = 'stein#a08f73', WE
            if vorn:
                unten.offen('b', L * 0.42, 0.05, 3.7, 4.7, art='tor', t=1.3, tuer=0x4a3a2c, gewaende=('stein#8c7b60', 0.5, 0.14, 'offen'))
                unten.offen('b', L * 0.82, 0.05, 1.7, 3.6, art='tuer', t=0.8, tuer=0x4a3a2c, gewaende=('stein#8c7b60', 0.35, 0.12, 'offen'))
                oben.reihe('g', 6.6, 0.95, 1.7, n=4, rand=0.9, **{**gw, 'cols': 1})
                oben.reihe('b', 10.0, 0.62, 1.3, n=5, rand=2.6, art='blind', rahmen=0x5a564e, gewaende=(HE, 0.1, 0.05))
            else:
                oben.reihe('g', 6.6, 0.95, 1.7, n=3, rand=0.9, **{**gw, 'cols': 1})
            oben.band(HE, 5.6, 0.3, 0.16)
        elif m == 'wehrturm':
            f.offen('r', L / 2, 1.8, 1.0, 1.7, **gw)
            f.offen('s', L / 2, 6.6, 1.7, 3.2, **gw)
            for e in (-0.75, 0.75):
                f.offen('r', L / 2 + e, 12.2, 0.8, 1.9, **{**gw, 'cols': 1})
            f.band(HE, 5.4, 0.3, 0.14)
            f.fries(HE, 16.2, 0.8, 0.7, 0.3)
            f.band(HE, 16.2, 0.35, 0.36)
            f.danach.append(lambda: (f.w.bar(WE, -0.3, L + 0.3, 16.5, 17.2, -0.1, 0.32, back=True), zinnen(f.w, 0.8, L - 0.8, 17.2, WE, 0.6, 0.7, -0.05, 0.32)))
    a.waende(regel)
    a.daecher(lambda d: 0x85847e if d.steil < 0.14 else 'schiefer#4b4744' if d.marke in ('fluegel', 'tor') or not d.marke else ZI if d.marke == 'links' else DA, 0.3, 0.1, trauf=HE, rand=HE, attika=0.2, flach=0x85847e)
    M = (47.1, -1.5)
    q = [(M[0] + (x - M[0]) * 0.93, M[1] + (z - M[1]) * 0.93) for x, z in T]
    for p, r in zip(q, q[1:] + q[:1]):
        b.on('schiefer#4b4744').face([(p[0], 17.1, p[1]), (r[0], 17.1, r[1]), (M[0], 25.2, M[1])], ((p[0] + r[0]) / 2 - M[0], 4, (p[1] + r[1]) / 2 - M[1]))
    b.on(0x5d5f5e).tube([(M[0], 25.1, M[1]), (M[0], 26.4, M[1])], 0.04, seg=4)
    for x, z in T:
        rundturm(b, x, z, 0.72, 14.6, 18.2, WE, DA, None, HE, 10, True, 13.4)
    for x, z in ((-16.2, 5.4), (-9.8, 5.4), (-9.8, -4.8), (-16.2, -4.8)):
        rundturm(b, x, z, 1.05, 14.4, 18.8, WE, DA, None, HE, 12, True, 13.0)
    b.on(0x5b4636).tube([(-13, 16.4, 0.3), (-13, 25.5, 0.3)], 0.09, seg=6)
    for e in (-1, 1):
        b.on(0x5b4636).tube([(-13, 23.4, 0.3), (-13 + e * 2.6, 17.4, 0.3)], 0.03, seg=4)
    # vorn: Treppengiebel mit Rose, Wappengiebel, Ecktürmchen
    w = Wand(b.on, (-10, 2.0), (9.6, 2.0))
    staffelgiebel(b, w, 5.6, 14.4, 12.2, 18.6, WE, ZI, 4, 5.0, 0.28)
    kreis(w, HE, 10, 15.6, 0.95, 0.2, 0.36, 16)
    w.poly(DARK, [(10 + 0.95 * math.cos(TAU * i / 16), 15.6 + 0.95 * math.sin(TAU * i / 16)) for i in range(16)], 0.3)
    for i in range(5):
        kreis(w, HE, 10 + 0.5 * math.sin(TAU * i / 5), 15.6 + 0.5 * math.cos(TAU * i / 5), 0.32, 0.08, 0.35, 8)
        w.poly(HE, umriss('s', 8.2 + i * 0.9, 12.7, 0.6, 1.5, 0.08), 0.3)
        w.poly(G, umriss('s', 8.2 + i * 0.9, 12.7, 0.6, 1.5), 0.32)
    for u in (2.6, 17.2):
        staffelgiebel(b, w, u - 1.3, u + 1.3, 12.6, 15.6, WE, ZI, 2, 2.6, 0.26)
        w.poly(DARK, umriss('s', u, 13.0, 0.7, 1.4), 0.3)
    w = Wand(b.on, (9.6, 3.0), (27.4, 3.0))
    staffelgiebel(b, w, 4.4, 13.4, 14.0, 20.4, WE, DA, 3, 5.0, 0.28)
    wimperg(b, w, 8.9, 16.6, 5.0, 5.4, WE, DA, 1.0, 0.3, HE)
    kreis(w, HE, 8.9, 18.4, 0.7, 0.2, 0.42, 14)
    for u in (6.2, 8.9, 11.6):
        w.poly(HE, umriss('r', u, 14.6, 1.0, 1.7, 0.14), 0.3)
        w.poly(G, umriss('r', u, 14.6, 1.0, 1.7), 0.42)
    fiale(b, HE, 18.5, 2.9, 21.6, 0.3, 1.8)
    for u in (2.6, 15.2):
        staffelgiebel(b, w, u - 1.2, u + 1.2, 14.4, 17.2, WE, DA, 2, 2.6, 0.26)
        w.poly(DARK, umriss('s', u, 14.8, 0.7, 1.4), 0.3)
    for x in (9.8, 27.2):
        rundturm(b, x, 3.0, 0.8, 12.6, 17.0, WE, ZI, 21.6, HE, 10, False, 11.4)
    # Loggia mit drei Flachbögen und Altan
    L0 = Wand(b.on, (13.4, 6.4), (23.8, 6.4))
    for z, o in ((6.4, 0), ):
        for i in range(4):
            x = 13.4 + 10.4 * i / 3
            b.quader(HE, x - 0.4, x + 0.4, -0.4, 0.9, z - 0.7, z + 0.1)
            b.dreh(WE, x, z - 0.3, [(0.26, 0.9), (0.22, 3.6), (0.4, 4.0)], 10, False)
    for i in range(3):
        u0, u1 = 10.4 * i / 3 + 0.3, 10.4 * (i + 1) / 3 - 0.3
        n = 8
        bo = [(u0 + (u1 - u0) * j / n, 3.9 + 0.9 * math.sin(math.pi * j / n)) for j in range(n + 1)]
        L0.poly(WE, [(u0 - 0.3, 5.4), (u0 - 0.3, 3.9)] + bo + [(u1 + 0.3, 3.9), (u1 + 0.3, 5.4)], 0.05)
        L0.poly(WE, [(u0 - 0.3, 5.4), (u0 - 0.3, 3.9)] + bo + [(u1 + 0.3, 3.9), (u1 + 0.3, 5.4)], -0.5, -1)
        for p, q in zip(bo, bo[1:]):
            b.on(WE).face([L0.P(*p, 0.05), L0.P(*q, 0.05), L0.P(*q, -0.5), L0.P(*p, -0.5)], (0, -1, 0))
    b.quader(HE, 12.9, 24.3, 5.4, 5.7, 2.9, 6.6, True)
    for p, q in (((13.0, 3.2), (13.0, 6.5)), ((13.0, 6.5), (24.2, 6.5)), ((24.2, 6.5), (24.2, 3.2))):
        w = Wand(b.on, p, q)
        W.baluster(b, w, 0, w.L, 5.7, 0.95, WE, 0.0)
    # Tor: Staffelgiebel mit Rose, Rundtürmchen; Bergfried dahinter; Dachreiter
    w = Wand(b.on, (34.8, 5.0), (44.0, 4.8))
    staffelgiebel(b, w, 0.7, 8.7, 11.3, 17.4, WE, 'schiefer#4b4744', 4, 1.0, 0.1)
    kreis(w, HE, 4.7, 14.4, 1.3, 0.22, 0.18, 18)
    for i in range(6):
        kreis(w, 0x9a958a, 4.7 + 0.8 * math.sin(TAU * i / 6), 14.4 + 0.8 * math.cos(TAU * i / 6), 0.36, 0.08, 0.17, 8)
    kreis(w, 0x9a958a, 4.7, 14.4, 0.34, 0.08, 0.17, 8)
    rundturm(b, 34.6, 4.4, 1.5, -0.4, 13.6, WE, 'schiefer#4b4744', 22.5, HE, 14)
    for g in (-0.7, 0.0, 0.7):
        rundfenster(b, 34.6, 4.4, 1.5, g, 8.2, 0.5, 1.8, 's', HE)
        rundfenster(b, 34.6, 4.4, 1.5, g, 2.2, 0.45, 1.4, 's', HE)
    rundturm(b, 42.0, -5.4, 2.0, -0.4, 19.4, WE, 'schiefer#4b4744', 26.8, HE, 16)
    for i in range(6):
        rundfenster(b, 42.0, -5.4, 2.0, TAU * i / 6, 16.4, 0.6, 1.6, 's', HE)
    dachreiter(b, -5.5, -3.2, 18.2, 0.5, 8.0, ZI, 0x8d9296, 1.6)
    for x, z, y in ((4, -5.5, 19.6), (12, -4.4, 20.6), (25, -5.0, 20.4)):
        b.quader('stein#a08f73', x - 0.6, x + 0.6, 14, y, z - 0.4, z + 0.4)
    # Terrassenmauer
    for p, q in (((-28, 9.9), (31.5, 9.9)),):
        w = Wand(b.on, p, q)
        w.bar(BA, 0, w.L, -0.4, 1.05, -0.4, 0, back=True)
        w.bar(HE, -0.05, w.L + 0.05, 1.05, 1.2, -0.46, 0.06, back=True)
    return a.fertig()


# ---------------------------------------------------------------- Oberkassel

def altekirche():
    OK, HE, DA = 'stoff#c9ae74', 'stein#a9a08c', 'schiefer#6f7274'
    a = Amt('Alte-Kirche-Oberkassel')
    b = a.b
    a.felder = [f for f in a.felder if not (f.richtung(0, 1, 15) or f.richtung(1, 0, 15))]  # Front und rechte Seite liegen amtlich in Stücken vor
    a.ring([(-2.5, 0), (7.47, 0), (7.47, -13.15)], -0.4, 7.2, '', 1, (2,), {0: 14.2})

    def regel(f):
        f.mat, L = OK, f.L
        f.w.bar('stoff#e8e5dc', -0.05, L + 0.05, f.y0, 0.7, 0, 0.05)
        gew = dict(art='blei', mass=0x3f4548, gewaende=(HE, 0.16, 0.05), t=0.3, cols=2)
        if L > 11:
            f.reihe('b', 2.4, 1.35, 2.4, n=2, rand=1.4, **gew)
        elif f.n[1] > 0.9:
            f.offen('b', L / 2, 0.35, 1.5, 3.0, art='tuer', tuer=0x7a2f28, gewaende=(HE, 0.24, 0.08, 'offen'), t=0.3, stufen=2)
            for e in (-2.9, 2.9):
                f.offen('b', L / 2 + e, 2.6, 1.1, 2.1, **gew)
            f.offen('k', L / 2, 5.0, 1.0, 0, art='blei', mass=0x3f4548, gewaende=(HE, 0.14, 0.05))
            f.offen('b', L / 2, 9.0, 0.7, 1.4, art='lamellen', gewaende=(HE, 0.12, 0.05), rahmen=0x5a4a3c)
        f.band(0xe8e5dc, f.eck - 0.3, 0.3, 0.15) if L > 11 else f.giebel(0x6f6a62, 0.12, 0.25)
    a.waende(regel)
    a.daecher(DA, 0.4, 0.15, trauf=0xe8e5dc)
    for d in a.dach:
        a.gauben(d, [0.5], 0.6, 0.6, DA, 0x7a3a30, ein=2.4, bogen=0.1, spalten=1, sprossen=())
    X, Z = 2.5, -1.9  # achteckiger Dachreiter: Schieferfuß, rot gerahmte Schalläden, spitzer Helm
    b.dreh(DA, X, Z, [(1.35, 11.6), (1.25, 14.6)], 8, False)
    b.dreh(0x7c3a30, X, Z, [(1.42, 14.6), (1.42, 14.9), (1.15, 14.95), (1.15, 17.0), (1.75, 17.3), (1.75, 17.45)], 8, False)
    for i in range(8):
        g = TAU * (i + 0.5) / 8
        w = Wand(b.on, (X + math.sin(g - 0.3) * 1.1, Z + math.cos(g - 0.3) * 1.1), (X + math.sin(g + 0.3) * 1.1, Z + math.cos(g + 0.3) * 1.1))
        w.q(0xd9d7cf, 0, w.L, 15.1, 16.8, 0.04)
        for j in range(5):
            w.bar(0xb9b7af, 0, w.L, 15.2 + j * 0.32, 15.28 + j * 0.32, 0.04, 0.1)
    b.dreh(DA, X, Z, [(1.8, 17.4), (0.95, 18.8), (0.12, 23.6)], 8, False)
    kreuz(b, X, 23.5, Z, 1.6, hahn=True)
    return a.fertig()


def grossekirche():
    WE, HE, DA, GR = 'stoff#e4e4e0', 'stein#8f938f', 'schiefer#565b5c', 'blech#6f9c8a'
    a = Amt('Grosse-Kirche-Oberkassel')
    b, k = a.b, a.koerper
    a.leer()
    k(-13.2, 1.8, -28.2, -7.4, -0.4, 9.6, 9.2, marke='schiff')
    k(-10.9, -0.5, -34.4, -28.2, -0.4, 9.0, 7.0, marke='chor', ohne='vh')
    chorschluss(a, [(-0.5, -34.4), (-2.9, -37), (-8.6, -37), (-10.9, -34.4)], -0.4, 9.0, (-5.7, 16.0, -34.4), 'chor')
    for x0, x1, o, st in ((-14.4, -10.9, 'r', 'r'), (-0.5, 3.4, 'l', 'l')):
        k(x0, x1, -34.3, -28.2, -0.4, 4.6, 2.4, st, 'pult', 'neben', ohne=o)
    k(-10.4, -1.2, -8.6, -2.0, -0.4, 20.6, art='offen', marke='turm')
    k(-1.2, 1.9, -8.2, -2.6, -0.4, 7.0, 3.4, 'l', 'pult', 'treppe', ohne='l')
    k(-13.4, -10.4, -8.2, -2.6, -0.4, 7.0, 3.4, 'r', 'pult', 'treppe', ohne='r')
    a.vieleck(-14.2, -5.8, 2.3, 8, -0.4, 10.8, 3.2, 'erker')

    def regel(f):
        f.mat, L, m = WE, f.L, f.marke
        f.sockel(HE, 0.9, 0.08)
        gew = dict(art='blei', mass=0x565b5c, gewaende=(HE, 0.16, 0.05), t=0.35)
        if m == 'schiff':
            if abs(f.n[0]) > 0.9:
                f.reihe('b', 4.6, 1.9, 4.2, schritt=4.3, rand=2.2, cols=3, **gew)
                f.reihe('r', 1.4, 1.7, 1.1, schritt=4.3, rand=2.2, cols=3, rows=(), rahmen=WEISS, gewaende=(HE, 0.12, 0.05))
            f.giebel(HE, 0.25, 0.4)
            f.band(HE, 9.2, 0.35, 0.2) if abs(f.n[0]) > 0.9 else None
        elif m == 'chor':
            f.reihe('b', 4.0, 1.3, 3.8, schritt=3.0, rand=0.3, cols=2, **gew)
            f.band(HE, 8.7, 0.3, 0.18)
        elif m == 'turm':
            if f.n[1] > 0.9:
                f.offen('b', L / 2, 5.6, 2.4, 4.8, cols=4, **gew)
                f.reihe('r', 1.3, 0.7, 2.4, n=5, rand=2.4, cols=1, rows=(0.6,), rahmen=WEISS, gewaende=(HE, 0.1, 0.05))
            for u in (1.3, L - 1.3):
                f.offen('r', u, 17.4, 0.75, 1.5, cols=2, rows=(), rahmen=WEISS, gewaende=(HE, 0.16, 0.06))
                f.offen('r', u, 12.8, 0.5, 1.3, cols=1, rows=(), rahmen=WEISS, gewaende=(HE, 0.14, 0.06))
        elif m == 'erker':
            f.offen('b', L / 2, 3.4, 0.8, 3.4, cols=1, **gew)
        else:
            f.reihe('r', 1.6, 0.9, 1.4, schritt=2.6, cols=2, rows=(0.6,), rahmen=WEISS, gewaende=(HE, 0.12, 0.05))
    a.waende(regel)
    a.daecher(DA, 0.4, 0.12, trauf=0xb9bab4)
    for d in a.dach:
        if d.marke == 'schiff':
            a.gauben(d, [0.2, 0.5, 0.8], 1.0, 0.7, DA, 0x6f7270, ein=3.2, bogen=0.25, spalten=2, sprossen=())
    # Glockenstube: verschiefertes Band, offene Holzgalerie, steiles Dach mit Uhrgiebeln, Laterne
    HO = 0x4a4038
    x0, x1, z0, z1 = -10.75, -0.85, -8.95, -1.65
    b.quader(DA, x0, x1, 20.4, 22.3, z0, z1, True)
    b.quader(0x1d2022, x0 + 1.0, x1 - 1.0, 22.3, 25.2, z0 + 1.0, z1 - 1.0)
    for p, q in (((x0, z1), (x1, z1)), ((x1, z1), (x1, z0)), ((x1, z0), (x0, z0)), ((x0, z0), (x0, z1))):
        w = Wand(b.on, p, q)
        n = round(w.L / 1.2)
        for i in range(n + 1):
            u = w.L * i / n
            w.bar(HO, max(0, u - 0.12), min(w.L, u + 0.12), 22.3, 25.2, -0.24, 0, back=True)
        w.bar(HO, 0, w.L, 23.2, 23.35, -0.16, 0, back=True)
        w.bar(HO, 0, w.L, 24.8, 25.2, -0.24, 0.02, back=True)
    X, Z = (x0 + x1) / 2, (z0 + z1) / 2
    u, y, g = 0.5, 25.1, 35.0
    for s, zk in ((1, z1 + u), (-1, z0 - u)):
        b.on(DA).face([(x0 - 0.3, y, zk), (x1 + 0.3, y, zk), (x1 - 0.5, g, Z), (x0 + 0.5, g, Z)], (0, 0.5, s))
    for e, xk, xo in ((1, x1, x1 - 0.6), (-1, x0, x0 + 0.6)):
        p = [(xk, y, z1 + u - 0.15), (xk, y, z0 - u + 0.15), (xo, g - 0.1, Z)]
        b.on(DA).face(p, (e, 0.08, 0))
        w = Wand(b.on, (xk, z1) if e > 0 else (xk, z0), (xk, z0) if e > 0 else (xk, z1))
        W.uhr(w, w.L / 2, 28.6, 1.25, 0.12, blatt=0x4d5253, zeiger=0xd2b04a, rand=0xd2b04a)
    b.dreh(GR, X - 0.3, Z, [(1.25, 33.4), (1.15, 36.6), (1.5, 36.7), (1.5, 36.95)], 8, False)
    b.dreh(0x2d3a35, X - 0.3, Z, [(0.85, 36.9), (0.85, 38.9)], 8, False)
    for i in range(8):
        t = TAU * i / 8
        b.on(GR).tube([(X - 0.3 + math.cos(t) * 1.1, 36.9, Z + math.sin(t) * 1.1), (X - 0.3 + math.cos(t) * 1.1, 38.9, Z + math.sin(t) * 1.1)], 0.12, seg=4)
    b.dreh(GR, X - 0.3, Z, [(1.65, 38.85), (1.5, 39.3), (0.95, 40.2), (0.35, 40.9), (0.45, 41.3), (0.06, 42.6)], 8, False)
    kreuz(b, X - 0.3, 42.5, Z, 1.9)
    for x0, x1 in ((-2.2, 1.9), (-13.6, -9.5)):  # Vorhallen mit gedrungenen Säulen und geschweiften Hauben
        for x in (x0 + 0.35, x1 - 0.35):
            b.quader(HE, x - 0.4, x + 0.4, -0.4, 0.9, 0.5, 1.3)
            b.dreh(WE, x, 0.9, [(0.3, 0.9), (0.26, 3.0), (0.42, 3.4)], 10, False)
        b.quader(WE, x0, x1, 3.4, 4.1, -2.0, 1.3, True)
        m, zm = (x0 + x1) / 2, -0.3
        r = (x1 - x0) / 2 + 0.3
        pr = [(1.0, 4.1), (0.93, 4.5), (0.62, 5.4), (0.3, 5.9), (0.16, 6.5), (0.02, 6.9)]
        for (q0, y0), (q1, y1) in zip(pr, pr[1:]):
            for s in range(4):
                ec = lambda q, i: (m + (1 if i in (1, 2) else -1) * r * q, zm + (1 if i in (0, 1) else -1) * 1.9 * q)
                p0, p1, p2, p3 = ec(q0, s), ec(q0, (s + 1) % 4), ec(q1, (s + 1) % 4), ec(q1, s)
                b.on(DA).face([(p0[0], y0, p0[1]), (p1[0], y0, p1[1]), (p2[0], y1, p2[1]), (p3[0], y1, p3[1])], ((p0[0] + p1[0]) / 2 - m, 0.6, (p0[1] + p1[1]) / 2 - zm))
        b.quader('stein#8d8a83', x0 - 0.4, x1 + 0.4, -0.4, 0.3, -2, 1.9)
    b.quader(0x5a3a28, -1.3, 1.0, 0.3, 2.9, -2.6, -2.45)
    return a.fertig()


def rautenhelm(b, x0, x1, z0, z1, y, g, t, mat):
    """Rautendach über vier Giebeln: jede Raute reicht von der Traufecke über zwei Giebelspitzen bis zur Turmspitze"""
    X, Z = (x0 + x1) / 2, (z0 + z1) / 2
    G4 = [(X, z1), (x1, Z), (X, z0), (x0, Z)]
    E4 = [(x1, z1), (x1, z0), (x0, z0), (x0, z1)]
    for i in range(4):
        e, p, q = E4[i], G4[i], G4[(i + 1) % 4]
        n = (e[0] - X, 1.5, e[1] - Z)
        k = 1.05
        S = lambda c, h: (X + (c[0] - X) * k, h, Z + (c[1] - Z) * k)
        b.on(mat).face([S(e, y - 0.1), S(p, g + 0.15), (X, t, Z)], n)
        b.on(mat).face([S(e, y - 0.1), S(q, g + 0.15), (X, t, Z)], n)
        b.on(0x8d969b).tube([S(e, y - 0.05), (X, t, Z)], 0.07, seg=4, caps=False)


def caecilia():
    ZI, HE, DA, BA, BL = 'klinker#967767', 'klinker#a08272', 'schiefer#50565c', 'stein#6c675f', 'blech#a3adb3'
    SA = 'stein#b5a88c'
    a = Amt('Caecilienkirche')
    b, k = a.b, a.koerper
    a.leer()
    k(-5.8, 5.6, -37, -5.5, -0.4, 11.0, 3.4, marke='schiff', ohne='h')
    a.ring([(5.6, -37), (-5.8, -37)], -0.4, 11.0, 'giebel', 2, (1,), {0: 14.4})
    k(-10.7, 10.1, -31.9, -21.2, -0.4, 11.4, 3.0, 'x', marke='quer')
    for x0, x1, st in ((-10.7, -5.8, 'r'), (5.6, 10.1, 'l')):
        k(x0, x1, -21.2, -7.2, -0.4, 4.4, 1.8, st, 'pult', 'seite', ohne=st + 'h')
    apsis(a, -0.2, -37, 4.2, -0.4, 10.2, 2.6, 'apsis')
    k(5.6, 17.7, -37.3, -31.6, -0.4, 3.3, 2.2, 'x', 'walm', 'sakristei', ohne='l')
    k(-9.4, -5.8, -36, -31.9, -0.4, 5.6, 1.5, 'r', 'pult', 'sakristei', ohne='rv')
    k(-3.2, 3.2, -6.8, 0, -0.4, 17.6, marke='turm', art='offen')
    for i, f in enumerate(a.felder[-4:]):
        f.poly = [(0, -0.4), (f.L, -0.4), (f.L, 17.6), (f.L / 2, 21.4), (0, 17.6)]
        f.top = 21.4
    k(3.2, 11.3, -7.2, -3.4, -0.4, 4.6, 3.0, 'x', marke='vor', ohne='l')
    k(-10.2, -3.2, -7.2, -2.7, -0.4, 4.6, 3.0, 'x', marke='vor', ohne='r')
    a.vieleck(-10.6, -5.0, 2.1, 10, -0.4, 5.4, 2.4, 'taufe')

    def regel(f):
        L, m = f.L, f.marke
        f.mat = BA if m in ('turm', 'vor', 'taufe') else ZI
        gew = dict(art='blei', mass=0x4a4742, gewaende=(HE, 0.24, 0.07), t=0.4)
        hell = dict(art='blei', mass=0x4a4742, gewaende=(SA, 0.2, 0.06), t=0.35)
        f.sockel('stein#6b665e', 0.7, 0.1)
        if m == 'turm':
            for e in (-1.15, 1.15):  # gekuppelte Schallöffnungen, darüber eine im Giebel
                f.offen('b', L / 2 + e, 14.2, 1.3, 2.3, art='lamellen', rahmen=0x7a3a34, gewaende=(SA, 0.16, 0.06), t=0.4, cols=2, mass=SA)
            f.offen('b', L / 2, 18.1, 1.2, 1.9, art='lamellen', rahmen=0x7a3a34, gewaende=(SA, 0.16, 0.06), t=0.4, cols=2, mass=SA)
            f.fries(BA, 17.4, 0.7, 0.55, 0.14)
            f.band(SA, 13.4, 0.25, 0.12)
            for y in (5.0, 9.6):
                f.offen('b', L / 2, y, 0.35, 1.1, art='dunkel', t=0.3)
            f.offen('b', L / 2, 0.3, 1.5, 3.0, art='tuer', tuer=0x5b3520, gewaende=(SA, 0.3, 0.1, 'offen'), t=0.5, stufen=2) if f.n[1] > 0.9 else None
            f.giebel(SA, 0.12, 0.22)
        elif m == 'schiff':
            if abs(f.n[0]) > 0.9:
                for u, y in [(L * 0.08 + 4.6 * i, 7.0) for i in range(3)] if False else []:
                    pass
                n = 7
                for i in range(n):
                    f.offen('b', L * (i + 0.5) / n, 6.9, 1.5, 1.7, cols=2, **gew)
                    f.lisene(HE, L * i / n, 0.7, 5.5, 10.8, 0.12) if i else None
                f.reihe('b', 9.2, 0.42, 1.0, schritt=0.86, rand=0.5, art='blind', rahmen='klinker#7d5040', t=0.16)
            f.band(HE, 10.4, 0.45, 0.2)
        elif m == 'giebel':
            f.giebel(HE, 0.2, 0.4)
        elif m == 'quer':
            if abs(f.n[0]) > 0.9:
                f.offen('b', L / 2, 2.6, 2.6, 5.4, cols=3, **gew)
                f.offen('k', L / 2, 9.0, 1.5, 0, art='blei', mass=SA, gewaende=(HE, 0.24, 0.08), t=0.35)
                for u in (0.5, L - 0.5):
                    f.lisene(ZI, u, 1.0, -0.4, 10.2, 0.3)
                f.giebel(HE, 0.22, 0.5)
            else:
                f.offen('k', L * 0.3, 6.6, 1.3, 0, art='blei', mass=0x4a4742, gewaende=(HE, 0.2, 0.07), t=0.35)
            f.fries(HE, 11.1, 0.75, 0.6, 0.16)
        elif m == 'seite':
            if abs(f.n[0]) > 0.9:
                for i in range(3):
                    for e in (-0.62, 0.62):
                        f.offen('b', L * (i + 0.5) / 3 + e, 1.3, 0.95, 2.0, cols=1, **hell)
                    f.lisene(HE, L * i / 3, 0.6, -0.4, 4.0, 0.25) if i else None
            f.band(HE, 4.0, 0.3, 0.14)
        elif m == 'apsis':
            f.offen('b', L / 2, 4.4, 0.85, 3.0, cols=1, luft=0.08, **gew)
            f.band('stein#6b665e', 4.0, 0.2, 0.12)
            f.fries(HE, 9.8, 0.5, 0.5, 0.14)
            f.band(HE, 9.8, 0.35, 0.22)
        elif m == 'taufe':
            f.offen('b', L / 2, 1.8, 0.62, 1.9, cols=1, luft=0.05, **{**hell, 'gewaende': (SA, 0.1, 0.05)})
            f.fries(SA, 5.1, 0.4, 0.4, 0.1)
        elif m == 'vor':
            f.reihe('b', 1.3, 0.9, 2.0, schritt=2.6, rand=0.8, cols=1, **hell) if L > 3.6 else None
            f.giebel(SA, 0.12, 0.2)
        else:
            f.reihe('r', 1.4, 0.8, 1.2, schritt=1.8, rand=0.8, cols=2, rows=(), rahmen=0x4a4742, bank=HE)
    a.waende(regel)
    a.daecher(lambda d: BL if d.marke in ('apsis',) else 'blech#6f777b' if d.marke == 'seite' else DA, 0.35, 0.15, trauf=0x5a524a)
    rautenhelm(b, -3.2, 3.2, -6.8, 0, 17.6, 21.4, 25.0, BL)
    kreuz(b, 0, 24.9, -3.4, 2.0)
    return a.fertig()


# ---------------------------------------------------------------- Vilich

def vilich():
    WE, HE, DA, RO = 'stoff#e9e8e2', 'stein#8f8574', 'schiefer#555c66', 0x7a332b
    a = Amt('Stiftskirche-Vilich')
    b, k = a.b, a.koerper
    a.leer()
    k(-5.5, 5.1, -15, -6.4, -0.4, 17.0, 6.2, marke='schiff', ohne='h')
    k(-12.0, 12.3, -22.6, -14.4, -0.4, 16.0, 7.0, 'x', 'walm', 'quer')
    k(-5.1, 5.1, -28.3, -22, -0.4, 17.0, 6.2, marke='chor', ohne='vh')
    chorschluss(a, [(5.1, -28.3), (2.5, -32), (-2.4, -32), (-5.1, -28.3)], -0.4, 17.0, (0, 23.2, -28.3), 'chor')
    for s in (-1, 1):  # Seitenkapellen mit eigenem Schluss
        x = [s * v for v in (5.1, 11.8, 10.2, 5.1)]
        P = [(x[1], -22.6), (x[2] - s * 0.2, -26.8), (x[0], -26.8)]
        P = P if s > 0 else P[::-1]
        chorschluss(a, P, -0.4, 9.4, (s * 6.6, 12.6, -23.6), 'kapelle')
    k(-13, -5.5, -14.4, -6.8, -0.4, 6.0, 3.4, 'r', 'pult', 'seite', ohne='rh')
    k(5.1, 13, -14.4, -6.2, -0.4, 6.0, 3.4, 'l', 'pult', 'seite', ohne='lh')
    k(9.2, 12.3, -6.2, -2.8, -0.4, 4.6, 3.0, marke='vor', ohne='h')
    k(-3.8, 3.6, -7, 0, -0.4, 25.8, art='offen', marke='turm')
    a.vieleck(-5.6, -26.6, 1.3, 8, -0.4, 13.0, 3.0, 'treppe')

    def regel(f):
        f.mat, L, m = WE, f.L, f.marke
        f.sockel('stein#6f685c', 0.7, 0.12)
        gew = dict(art='blei', mass=HE, gewaende=(HE, 0.26, 0.07), t=0.4)
        if m == 'turm':
            f.quader(HE, 0.6, 25.2, 0.5, (0.62, 0.38), 0.05)
            for y in (9.4, 16.4, 20.4):
                f.band(0x5a5650, y, 0.25, 0.18)
            f.profil(HE, 25.8, 0.5, 0.35)
            if f.n[1] > 0.9:
                f.offen('r', L / 2, 0.5, 2.0, 3.0, art='tuer', tuer=0x4b2f22, gewaende=('stein#6a6156', 0.4, 0.25, 'offen'), sturz=('stein#6a6156', 'segment'), t=0.5, stufen=3)
                for e in (-1.85, 1.85):
                    f.offen('b', L / 2 + e, 5.7, 1.25, 2.6, cols=2, **gew)
                    f.offen('g', L / 2 + e, 11.8, 1.1, 1.8, cols=2, **gew)
                    f.offen('g', L / 2 + e, 17.6, 0.8, 1.2, cols=2, **gew)
                f.offen('b', L / 2, 5.7, 1.05, 2.7, art='blind', rahmen=HE, gewaende=('stein#6a6156', 0.2, 0.08), t=0.4)
                def figur():
                    x, _, z = f.w.P(L / 2, 0, -0.12)
                    b.dreh('stein#7d7466', x, z, [(0.3, 5.8), (0.24, 6.6), (0.27, 7.2), (0.12, 7.4)], 8, False)
                    b.on('stein#7d7466').ellipsoid((x, 7.6, z), (0.14, 0.19, 0.14), 8, 6)
                f.danach.append(figur)
            else:
                f.offen('b', L / 2, 11.6, 0.9, 1.9, cols=1, **gew)
            for e in (-0.95, 0, 0.95):
                f.offen('b', L / 2 + e, 21.8, 0.78, 2.0 + (0.3 if e == 0 else 0), art='dunkel', gewaende=(HE, 0.1, 0.05), t=0.5)
        elif m == 'schiff':
            f.reihe('b', 11.4, 1.35, 2.8, schritt=3.6, rand=0.6, cols=2, **gew) if abs(f.n[0]) > 0.9 else None
            f.band(HE, 16.6, 0.35, 0.2)
        elif m == 'quer':
            if abs(f.n[0]) > 0.9:
                f.offen('s', L / 2, 4.2, 1.9, 8.0, cols=2, **gew)
                for u in (0.4, L - 0.4):
                    f.strebe(WE, u, 13.0, 1.1, 0.75, HE, 3)
            f.band(HE, 15.6, 0.35, 0.2)
        elif m == 'chor':
            f.offen('s', L / 2, 4.6, min(1.9, L * 0.42), 11.0, cols=2, **gew)
            for u in ((0.0,) if L < 5.5 else (L - 0.4,)):
                f.strebe(WE, u, 16.4, 1.3, 0.8, HE, 3)
            f.band(HE, 3.6, 0.2, 0.1)
            f.band(HE, 16.6, 0.35, 0.22)
        elif m == 'kapelle':
            f.offen('s', L / 2, 3.4, 1.2, 4.8, cols=2, **gew) if L > 3 else None
            f.strebe(WE, 0.0 if L < 5 else L - 0.3, 8.8, 0.9, 0.65, HE, 3)
            f.band(HE, 9.0, 0.35, 0.18)
        elif m == 'seite':
            f.reihe('b', 1.6, 1.0, 1.7, schritt=3.4, rand=0.8, cols=2, **gew) if abs(f.n[0]) > 0.9 else None
            f.giebel(HE, 0.15, 0.25)
        elif m == 'vor':
            f.offen('b', L / 2, 0.3, 1.2, 2.5, art='tuer', tuer=0x5b3520, gewaende=(HE, 0.2, 0.08, 'offen')) if f.n[1] > 0.9 else None
        elif m == 'treppe':
            f.offen('r', L / 2, 6.0, 0.22, 0.9, art='dunkel', t=0.25, luft=0.05)
    a.waende(regel)
    a.daecher(DA, 0.35, 0.12, trauf=HE)
    for d in a.dach:
        if d.marke in ('schiff', 'quer') and d.flaeche > 30:
            a.gauben(d, [0.3, 0.7], 0.75, 0.8, DA, RO, ein=1.4, bogen=0.0, spalten=1, sprossen=())
    # Welsche Haube mit zwei roten Laternen
    X, Z = -0.1, -3.5
    q = [(1.0, 25.75), (0.97, 26.3), (0.9, 27.2), (0.74, 28.3), (0.5, 29.2), (0.33, 29.7)]
    for (p0, y0), (p1, y1) in zip(q, q[1:]):
        r0, r1 = 4.15 * p0, 4.15 * p1
        for i in range(8):  # quadratisch unten, nach oben zum Achteck
            def P(r, y, i):
                g = TAU * i / 8 + math.pi / 8
                f8 = min(1.0, (y - 25.7) / 3.5)
                c, s = math.sin(g), math.cos(g)
                m = max(abs(c), abs(s))
                e = (1 - f8) / m + f8 * 1.0
                return X + c * r * e, y, Z + s * r * e
            a0, a1, a2, a3 = P(r0, y0, i), P(r0, y0, i + 1), P(r1, y1, i + 1), P(r1, y1, i)
            b.on(DA).face([a0, a1, a2, a3], ((a0[0] + a1[0]) / 2 - X, 0.8, (a0[2] + a1[2]) / 2 - Z))
    for r, y0, y1 in ((1.25, 29.7, 32.6), (0.7, 34.3, 36.2)):
        b.dreh(RO, X, Z, [(r + 0.25, y0 - 0.1), (r + 0.25, y0 + 0.15), (r, y0 + 0.2)], 8, False)
        b.dreh(0x2a2220, X, Z, [(r * 0.7, y0 + 0.1), (r * 0.7, y1)], 8, False)
        for i in range(8):
            g = TAU * (i + 0.5) / 8
            b.on(RO).tube([(X + math.sin(g) * r, y0, Z + math.cos(g) * r), (X + math.sin(g) * r, y1, Z + math.cos(g) * r)], 0.12 * (0.6 + r * 0.3), seg=4)
        b.dreh(RO, X, Z, [(r, y1 - 0.35), (r + 0.3, y1), (r + 0.3, y1 + 0.12)], 8, False)
    b.dreh(DA, X, Z, [(1.65, 32.6), (1.55, 33.1), (1.15, 33.8), (0.75, 34.2)], 12, False)
    b.dreh(DA, X, Z, [(1.05, 36.2), (1.0, 36.7), (0.6, 37.3), (0.22, 37.8), (0.3, 38.1), (0.05, 39.4)], 12, False)
    kreuz(b, X, 39.3, Z, 1.9, hahn=True)
    return a.fertig()


def strahlenladen(w, u, y, br, h, o=0.05):
    """Klappladen mit rot-weißen Strahlen, die von der Mitte ausgehen"""
    w.bar(0xe6e2d8, u - br / 2, u + br / 2, y, y + h, 0, o)
    R = [(u + br / 2 * max(-1, min(1, 1.6 * math.cos(TAU * i / 24))), y + h / 2 + h / 2 * max(-1, min(1, 1.6 * math.sin(TAU * i / 24)))) for i in range(25)]
    for i in range(0, 24, 2):
        w.poly(0xa33a3c, [(u, y + h / 2), R[i], R[i + 1]], o + 0.006)


def burglede():
    ST, HE, PU, ZI, DA = 'stein#83776a', 'stein#a3967f', 'stoff#a89a80', 'ziegel#85655a', 'ziegel#5f5855'
    a = Amt('Burg-Lede')
    b = a.b

    def regel(f):
        f.mat, L = ST, f.L
        if f.top - f.y0 < 1.2 or f.y0 > 9 and f.haus is a.haus[0] and L < 4 and f.side == 0:
            return
        if f.haus is a.haus[1]:
            f.reihe('b', 1.2, 1.1, 2.2, schritt=2.4, cols=2, rows=(0.6,), rahmen=0xe4e1d7)
            return
        f.quader(HE, 0.3, None, 0.55, (0.7, 0.45), 0.03)
        gw = dict(cols=2, rows=(0.34, 0.67), rahmen=0xe4e1d7, gewaende=(HE, 0.18, 0.05), t=0.3)
        if L > 4.5 and f.y0 < 1:
            hoch = f.eck > 13
            reihen = ((4.6, 1.9), (7.7, 1.7), (10.9, 1.3)) if hoch else ((4.3, 1.8), (7.6, 1.8))
            n = 5 if L > 15 else 2 if L < 7 else 3
            for y, h in reihen:
                for i, u in enumerate(f.achsen(n=n, rand=0.9)):
                    if f.offen('r', u, y, 1.25, h, **gw) and (i % 2 == 0 or n < 4):
                        for e in (-1, 1):
                            f.danach.append(lambda u=u, y=y, h=h, e=e: strahlenladen(f.w, u + e * 1.12, y - 0.05, 0.62, h + 0.1))
            for u in f.achsen(n=n, rand=1.2):
                f.offen('r', u, 1.2, 0.7, 1.2, cols=2, rows=(), rahmen=0xe4e1d7, gewaende=(HE, 0.16, 0.05), t=0.35)
            if hoch:
                f.danach.append(lambda: f.w.bar(PU, 0.05, L - 0.05, f.eck - 0.55, f.eck, 0, 0.05))
    a.waende(regel)
    a.daecher(lambda d: 0x77797a if d.steil < 0.14 or d.haus is a.haus[1] else ZI if d.y1 > 17 else DA, 0.7, 0.25, trauf=0x5a4a3c, attika=0.8, rand=ST, flach=0x8f8b84)
    for d in a.dach:
        if d.y1 > 17 and d.flaeche > 60 and d.n.z > 0.2:
            a.gauben(d, [0.35, 0.65], 2.2, 0.9, ZI, 0x8a6a50, ein=2.2, bogen=0.1, spalten=4, sprossen=())
    # Kamin, Wetterfahne
    b.quader(HE, -8.9, -7.7, 12, 21.6, -5.8, -5.0)
    b.quader(ST, -9.05, -7.55, 21.6, 21.9, -5.95, -4.85)
    b.quader(HE, 3.7, 4.7, 14, 19.8, -6.8, -6.0)
    b.on(0x3d3f40).tube([(-5, 18.8, -4.2), (-5, 21.4, -4.2)], 0.04, seg=4)
    b.on(0x3d3f40).face([(-5, 20.7, -4.2), (-4.1, 20.8, -4.2), (-4.1, 21.1, -4.2), (-5, 21.2, -4.2)], (0, 0, 1))
    b.on(0x3d3f40).face([(-5, 20.7, -4.21), (-4.1, 20.8, -4.21), (-4.1, 21.1, -4.21), (-5, 21.2, -4.21)], (0, 0, -1))
    # Treppentürmchen in der Hofecke, oben verschiefert
    X, Z = -2.7, -11.2
    ringe(b, X, Z, ST, [(1.75, -0.4), (1.75, 9.4)], 16)
    ringe(b, X, Z, 'schiefer#565b60', [(1.75, 9.4), (2.05, 9.7), (2.05, 13.6)], 16)
    ringe(b, X, Z, 'schiefer#565b60', [(2.6, 13.4), (1.5, 14.6), (0.05, 17.6)], 16)
    for g in (math.pi * 0.75, math.pi, math.pi * 1.25):
        rundfenster(b, X, Z, 2.05, g, 10.9, 0.8, 1.3, 'r', WEISS)
        rundfenster(b, X, Z, 1.75, g, 6.4, 0.6, 1.1, 'r', HE)
    # Steinerker auf der Schauseite
    w = Wand(b.on, (5.2, 0.75), (7.6, 0.75))
    b.quader(HE, 5.2, 7.6, 4.0, 10.6, 0, 0.75, True)
    b.on(HE).face([(5.2, 4.0, 0.75), (7.6, 4.0, 0.75), (6.8, 2.6, 0.02), (6.0, 2.6, 0.02)], (0, -0.5, 1))
    for y in (4.9, 7.9):
        for u in (0.55, 1.2, 1.85):
            w.q(G, u - 0.24, u + 0.24, y, y + 1.6, 0.02)
            w.q(0xe4e1d7, u - 0.02, u + 0.02, y, y + 1.6, 0.03)
    b.on(DA).face([(5.0, 10.6, 0.95), (7.8, 10.6, 0.95), (7.8, 11.5, 0), (5.0, 11.5, 0)], (0, 1, 0.8))
    # Ringmauer und Mauerrest im Hof, Bogenbrücken über den Graben
    for p, q, y in (((-5.6, -24.2), (3.9, -24.2), 0.9), ((3.9, -24.2), (3.9, -18.0), 3.2)):
        w = Wand(b.on, p, q)
        w.bar(ST, 0, w.L, -1.6, y, -0.7, 0, back=True)
    w = Wand(b.on, (-5.6, -18.6), (-1.4, -18.6))
    w.poly(ST, [(0, -1), (4.2, -1), (4.2, 4.6), (3.0, 6.2), (2.2, 9.2), (0.8, 10.6), (0, 10.2)], 0)
    w.poly(ST, [(0, -1), (4.2, -1), (4.2, 4.6), (3.0, 6.2), (2.2, 9.2), (0.8, 10.6), (0, 10.2)], -1.3, -1)
    w.on(ST).face([w.P(0, -1, 0), w.P(0, 10.2, 0), w.P(0, 10.2, -1.3), w.P(0, -1, -1.3)], (-1, 0, 0))
    for p, q in zip([(4.2, 4.6), (3.0, 6.2), (2.2, 9.2), (0.8, 10.6)], [(3.0, 6.2), (2.2, 9.2), (0.8, 10.6), (0, 10.2)]):
        w.on(ST).face([w.P(*p, 0), w.P(*q, 0), w.P(*q, -1.3), w.P(*p, -1.3)], w.V(1, 1, 0))
    for x0, x1, z in ((-18.0, -10.4, -8.0), (10.0, 18.0, -8.9)):
        n = 10
        bo = [(x0 + 1.4 + (x1 - x0 - 2.8) * j / n, -1.6 + 1.5 * math.sin(math.pi * j / n)) for j in range(n + 1)]
        for s in (-1, 1):
            zz = z + s * 1.3
            b.on(ST).face([(x0, -1.6, zz), *[(x, y, zz) for x, y in bo], (x1, -1.6, zz), (x1, 0.9, zz), (x0, 0.9, zz)], (0, 0, s))
            b.quader(HE, x0, x1, 0.9, 1.05, min(zz, zz - s * 0.45), max(zz, zz - s * 0.45))
            b.on(ST).face([(x0, 0.05, zz - s * 0.45), (x1, 0.05, zz - s * 0.45), (x1, 0.9, zz - s * 0.45), (x0, 0.9, zz - s * 0.45)], (0, 0, -s))
        for p, q in zip(bo, bo[1:]):
            b.on(ST).face([(p[0], p[1], z - 1.3), (q[0], q[1], z - 1.3), (q[0], q[1], z + 1.3), (p[0], p[1], z + 1.3)], (0, -1, 0))
        b.on('stein#8d867a').face([(x0, 0.06, z - 0.9), (x1, 0.06, z - 0.9), (x1, 0.06, z + 0.9), (x0, 0.06, z + 0.9)], (0, 1, 0))
    return a.fertig()


# ---------------------------------------------------------------- Brückenforum

def brueckenforum():
    GE, GR, HE, DA, GL = 'stoff#c8b076', 'stoff#8a8b8a', 'stoff#d9d8d2', 'ziegel#6d4a43', 'klar#7f9f90'
    a = Amt('Brueckenforum')
    b = a.b

    def regel(f):
        f.mat, L = GE, f.L
        if f.side in (4, 5, 6) or f.y0 > 5 or f.eck < 4:
            f.mat = HE
            return
        if L < 2:
            return
        ecke = 9 < L < 11 and f.eck < 14 and f.n[1] > 0.3
        if f.side == 1:
            laden(f, 0.2, 3.0, 3.4, 0x6a6e6c)
            n = max(1, round((L - 1.6) / 4.6))
            for i in range(n):
                u = 0.8 + (L - 1.6) * (i + 0.5) / n
                f.offen('g', u, 5.0, min(3.4, (L - 1.6) / n - 0.7), 2.4, cols=3, rows=(0.72,), rahmen=0xeceae4, gewaende=(HE, 0.12, 0.05))
                for y in (8.9, 12.2):
                    for e in (-0.95, 0.95):
                        if y + 1.7 < f.eck - 0.2:
                            f.offen('r', u + e, y, 1.25, 1.65, cols=2, rows=(), rahmen=0xeceae4, bank=HE)
            for u in (0.45, L - 0.45) if L > 5 else ():
                for e in (-0.22, 0.22):
                    f.lisene(HE, u + e, 0.3, 0.2, f.eck - 0.5, 0.14)
                f.lisene(GR, u, 0.95, 0.0, f.eck - 0.3, 0.08)
            f.band(GR, 4.35, 0.3, 0.1)
            def dach():  # umlaufendes Glasvordach
                w = f.w
                n = max(1, round(L / 1.6))
                w.on(GL).face([w.P(-0.1, 4.2, 0.05), w.P(L + 0.1, 4.2, 0.05), w.P(L + 0.1, 3.75, 2.0), w.P(-0.1, 3.75, 2.0)], w.V(0, 1, 0.2))
                w.on(GL).face([w.P(-0.1, 4.17, 0.05), w.P(L + 0.1, 4.17, 0.05), w.P(L + 0.1, 3.72, 2.0), w.P(-0.1, 3.72, 2.0)], w.V(0, -1, -0.2))
                for i in range(n + 1):
                    u = L * i / n
                    w.on(0x4d6a5c).tube([w.P(u, 4.22, 0.05), w.P(u, 3.77, 2.0)], 0.04, seg=4)
                w.bar(0x4d6a5c, -0.1, L + 0.1, 3.66, 3.78, 1.94, 2.04)
            f.danach.append(dach) if L > 5 else None
            if ecke:
                f.danach.append(lambda: schrift_an(f.w, 'BRÜCKENFORUM', L / 2, 7.9, 0.62, 0xeceae4, 0.13, 0.25))
        else:
            for y in (1.0, 4.9, 8.9, 12.2):
                if y + 1.7 < f.eck - 0.2:
                    f.reihe('r', y, 1.3, 1.6, schritt=3.2, cols=2, rows=(), rahmen=0xeceae4)
        f.profil(HE, f.eck, 0.35, 0.3) if f.eck > 9 else None
    a.waende(regel)
    a.daecher(lambda d: 0x7d7b78 if d.steil < 0.14 else DA, 0.45, 0.2, trauf=0x4d3b36, rand=HE, attika=0.35, flach=0x7d7b78)
    # Haupteingang in der langen Straßenseite: Glasbogen über dem Vordach
    w = Wand(b.on, (28.55, -66), (28.55, -73))
    n = 12
    bo = [(3.5 + 2.9 * math.cos(math.pi * i / n), 4.2 + 2.3 * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for p, q in zip(bo, bo[1:]):
        b.on('klar#7f9f90').face([w.P(*p, 0), w.P(*q, 0), w.P(*q, 2.6), w.P(*p, 2.6)], (0, 1, 0))
        for o in (0.05, 1.3, 2.6):
            b.on(0x4d6a5c).tube([w.P(*p, o), w.P(*q, o)], 0.06, seg=4)
    schrift_an(w, 'BRÜCKENFORUM', 3.5, 5.0, 0.5, 0xeceae4, 0.11, 2.65)
    b.dreh('klar#c9d2d2', 0, -25, [(4.8, 9.4), (4.8, 10.0), (0.3, 12.0)], 12, False)  # Glaspyramide über dem Saal
    for i in range(12):
        g = TAU * i / 12
        b.on(0xe2e3df).tube([(4.8 * math.cos(g), 10.0, -25 + 4.8 * math.sin(g)), (0, 12.0, -25)], 0.06, seg=4)
    for x, z in ((-1.6, -62.5), (2, -62.5), (-5, -33.5)):
        b.klima(x, z, 13.3 if z < -60 else 9.4, 1.8, 2.6)
    return a.fertig()


# ---------------------------------------------------------------- Bonner Bogen

def rasterwand(f, stock, h, y0, rahmen, glas, feld=1.35, u0=0.12, u1=None, lam=None, t=0.2, bruest=0.45):
    """Glasfassade: je Geschoss ein Fensterband zwischen schmalen Deckenstreifen; `lam`: Lamellen vor jedem zweiten Feld"""
    u1 = f.L - 0.12 if u1 is None else u1
    if u1 - u0 < 0.8:
        return
    n = max(1, round((u1 - u0) / (feld * 4)))
    for s in range(stock):
        y = y0 + h * s + bruest * 0.5
        for i in range(n):
            a, c = u0 + (u1 - u0) * i / n + 0.07, u0 + (u1 - u0) * (i + 1) / n - 0.07
            if f.offen('r', (a + c) / 2, y, c - a, h - bruest, cols=4, rows=(0.72,), rahmen=rahmen, glas=glas, t=t, luft=0.05) and lam and (i * 7 + s * 5) % 3 == 0:
                def leiste(a=a, c=c, y=y):
                    for k in range(int((h - bruest) / 0.3)):
                        f.w.bar(lam, a + 0.05, c - 0.05, y + 0.1 + 0.3 * k, y + 0.18 + 0.3 * k, -0.02, 0.06, ends=False)
                f.danach.append(leiste)


def dachtechnik(b, x0, x1, z0, z1, y, seed=0):
    b.quader(0xa9adae, x0, x1, y, y + 1.5, z0, z1)
    n = max(1, int((x1 - x0) / 2.4))
    for i in range(n):
        b.dreh(DARK, x0 + (x1 - x0) * (i + 0.5) / n, (z0 + z1) / 2, [(0.7, y + 1.5), (0.7, y + 1.62)], 10)


GRUEN, KIES = 0x6d7152, 0xa9a193


def rheinwerk1():
    WE = 0xe4e6e5
    a = Amt('Rheinwerk-1')
    b = a.b

    def regel(f):
        f.mat = WE
        if f.eck - f.y0 < 2:
            return
        if f.eck < 10:
            rasterwand(f, 2, 4.3, 0.1, 0xcfd4d4, 'spiegel#8fa9a4', 1.2)
            return
        st = 5 if f.eck > 18 else 4
        rasterwand(f, st, (f.eck - 0.5) / st, 0.2, 0xeef0ef, 'spiegel#93a9b4', 1.35, lam=0xd9dcdb)
        for s in range(1, st):
            f.band(0xf0f1f0, (f.eck - 0.5) / st * s + 0.1, 0.12, 0.28)
    a.waende(regel)
    a.daecher(GRUEN, 0.1, 0.1, rand=0xf0f1f0, attika=0.9, flach=GRUEN)
    for p, q in (((-27.5, -40), (-17.3, -16)), ((17.3, -40), (27.5, -16)), ((-27.5, -16.2), (27.5, -2.2)), ((-28, -81), (-17.4, -60.5)), ((17.4, -81), (28, -60.5))):
        y = 19.2 if p[1] > -50 else 15.8
        for u, v in (((p[0], q[1]), q), (q, (q[0], p[1])), ((q[0], p[1]), p), (p, (p[0], q[1]))):
            w = Wand(b.on, u, v)
            w.bar(0xf0f1f0, 0, w.L, y, y + 1.15, -0.45, 0, back=True)
    dachtechnik(b, -4, 4.5, -11, -8.8, 19.3)
    dachtechnik(b, -4, 4.5, -7, -4.8, 19.3)
    dachtechnik(b, -22, -12, -11.5, -4, 19.3)
    for x, z, y in ((-25.5, -23, 19.3), (24.5, -23, 19.3), (-26, -61, 15.9), (26, -61, 15.9)):
        dachtechnik(b, x - 1.3, x + 1.3, z - 1.3, z + 1.3, y)
    b.quader(WE, -2.5, 3.5, 3.4, 3.65, 0, 2.6, True)
    return a.fertig()


def rohmuehle():
    ZI, HE, ME = 'klinker#a08870', 'klinker#877060', 0x5a5f62
    a = Amt('Rohmuehle')
    b, k = a.b, a.koerper
    a.leer()
    k(-15.7, 19.5, -21, -7.1, -0.4, 17.2, art='offen', marke='speicher', ohne='rl')
    k(-15.2, 19.5, -20.4, -7.8, 17.2, 21.0, art='offen', marke='dach', ohne='r')
    k(19.5, 27.1, -20.7, -7.0, -0.4, 21.0, art='offen', marke='glas', ohne='l')
    k(-21.6, -15.7, -15.4, -8.2, -0.4, 21.6, art='flach', marke='turm')
    k(-10.6, 10.6, -6.9, 0, -0.4, 3.0, art='offen', marke='terrasse', ohne='h')
    a.ring([(-15.7, -21), (-15.7, -15.4)], -0.4, 17.2, 'speicher', 2, (1,))
    a.ring([(-15.7, -8.2), (-15.7, -7.1)], -0.4, 17.2, 'speicher', 2, (1,))
    a.dachflaeche((-15.2, 21, -7.8), (27.1, 21, -7.0), (27.1, 21, -20.7), (-15.2, 21, -20.4))

    def regel(f):
        L, m = f.L, f.marke
        f.mat = ZI
        rb = dict(cols=2, rows=(0.55,), rahmen=0x3b4144, gewaende=(HE, 0.18, 0.05), t=0.3)
        if m == 'speicher':
            if L < 8:
                return
            felder = 4
            for i in range(felder):
                a0 = L * i / felder
                br = L / felder
                f.lisene(ZI, a0 + (0.35 if i == 0 else 0), 0.7, -0.4, 16.2, 0.16)
                for e in (0.32, 0.7):
                    u = a0 + br * e
                    f.offen('b', u, 1.6, 1.35, 2.5, **rb)
                    f.offen('b', u, 6.0, 1.15, 1.9, **rb)
                    f.offen('b', u, 9.6, 1.15, 1.9, **rb)
                    for d in (-0.36, 0.36):
                        f.offen('r', u + d, 13.2, 0.42, 0.75, cols=1, rows=(), rahmen=0x3b4144, t=0.25)
                for e, y, h in ((0.12, 1.4, 2.6), (0.5, 5.6, 2.6), (0.9, 9.2, 2.6)):
                    f.offen('r', a0 + br * e, y, 0.5, h, cols=1, rows=(), rahmen=0x6e8084, glas='spiegel#7f959a', t=0.2)
            f.lisene(ZI, L - 0.35, 0.7, -0.4, 16.2, 0.16)
            f.band(HE, 5.0, 0.25, 0.1)
            f.fries(ZI, 16.6, 0.62, 0.8, 0.22)
            f.zahn(HE, 16.9, 0.45, 0.25, 0.28)
            f.band(HE, 16.9, 0.3, 0.32)
        elif m in ('dach', 'glas'):
            f.mat = ME
            st, y0 = (1, 17.4) if m == 'dach' else (6, 0.0)
            h = 3.5
            n = max(1, round(L / 1.25))
            for s in range(st):
                y = y0 + h * s
                f.offen('r', L / 2, y + 0.18, L - 0.24, h - 0.36, cols=n, rows=(), rahmen=0x9fb0b1, glas='spiegel#a3b7b8', t=0.1, luft=0.05, b=0.05)
        elif m == 'turm':
            vorn = abs(f.n[1]) > 0.9
            f.offen('r', L / 2, 18.0, L - 1.8, 2.5, cols=4, rows=(), rahmen=0x3b4144, t=0.4)
            for e in (-0.5, 0.5):
                f.offen('r', L / 2 + e, 14.2, 0.42, 1.0, cols=1, rows=(), rahmen=0x3b4144, t=0.25)
                f.offen('r', L / 2 + e, 1.6, 0.5, 2.0, cols=1, rows=(), rahmen=0x3b4144, t=0.25)
            for y in (6.0, 9.8):
                f.offen('b', L / 2, y, 1.1, 1.9, **rb)
            if not vorn:
                for y in (5.6, 9.4, 13.2):
                    f.offen('r', L - 1.1, y, 0.5, 2.4, cols=1, rows=(), rahmen=0x6e8084, glas='spiegel#7f959a', t=0.2)
            f.band(HE, 5.0, 0.25, 0.1)
            f.band(HE, 5.5, 0.12, 0.06)
        else:
            f.mat = 0x3b3f42
            f.offen('r', L / 2, 0.2, L - 0.3, 2.5, cols=max(2, round(L / 1.7)), rows=(), rahmen=0x3b3f42, glas=HALLE, t=0.1, luft=0.05)
    a.waende(regel)
    a.daecher(0x9a9184, 0.1, 0.1, rand=0x8a8f91, attika=0.35, flach=0x9a9184)
    for i in range(4):  # Markisendach der Terrasse, davor Schirme
        x = -10.4 + 5.2 * i
        for zz0, zz1, y0, y1 in ((-6.7, 0.0, 3.5, 3.05), ):
            b.on(0xd8d6cf).face([(x + 0.05, y0, zz0), (x + 5.1, y0, zz0), (x + 5.1, y1, zz1), (x + 0.05, y1, zz1)], (0, 1, 0))
        b.dreh(0x55595b, x + 2.6, 5.2, [(0.05, 0), (0.05, 2.9)], 6, False)
        b.pyramide(0xd8d6cf, x + 2.6, 5.2, 2.5, 3.5, 0.75)
    for x, z in ((-19, -3), (-14.4, -3), (-18.8, 2.8), (-14.2, 2.8)):
        b.dreh(0x55595b, x, z, [(0.05, 0), (0.05, 2.9)], 6, False)
        b.pyramide(0x66696b, x, z, 2.4, 3.0, 0.75)
    for i in range(7):
        x = -9.3 + 3.1 * i
        b.dreh(0x4a4038, x, 2.0, [(0.45, 0.72), (0.45, 0.76)], 10)
        b.dreh(0x4a4038, x, 2.0, [(0.04, 0), (0.04, 0.72)], 5, False)
        for e in (-0.75, 0.75):
            b.quader(0x3b3f42, x + e - 0.22, x + e + 0.22, 0.42, 0.47, 1.78, 2.22, True)
            b.quader(0x3b3f42, x + e - 0.22, x + e + 0.22, 0.0, 0.42, 1.98, 2.02)
    for p, q in (((-11.5, 9.0), (13.5, 9.0)), ((13.5, 9.0), (13.5, 0.5))):
        w = Wand(b.on, p, q)
        w.bar(0x9c9c97, 0, w.L, -0.4, 0.15, -0.3, 0, back=True)
        w.q('klar#bfd0cc', 0, w.L, 0.15, 1.1, -0.1)
        w.poly('klar#bfd0cc', [(0, 0.15), (w.L, 0.15), (w.L, 1.1), (0, 1.1)], -0.12, -1)
    dachtechnik(b, 12.5, 15.2, -18.5, -15.8, 21.1)
    dachtechnik(b, 10.4, 12.2, -12.8, -8.2, 21.1)
    return a.fertig()


def rheinwerk2():
    ZI, HE, DU = 'klinker#7a675c', 'stein#96857a', 0x4b5150
    a = Amt('Rheinwerk-2')
    b, k = a.b, a.koerper
    a.leer()
    k(-29.5, -15.5, -25.5, 9.8, -0.2, 11.1, art='flach', marke='ziegel')
    k(15.5, 29.5, -25.5, 9.8, -0.2, 11.1, art='flach', marke='ziegel')
    k(-15.5, 15.5, -18.1, 0, -0.2, 11.1, art='offen', marke='mitte', ohne='rl')
    k(-26.8, 26.0, -16.4, -2.2, 11.1, 15.0, art='flach', marke='staffel')
    k(-15.5, 15.5, -2.2, 0, 11.0, 11.1, art='flach', marke='rand', ohne='vhrl')
    k(-29.3, 29.1, -117, -97.8, -0.4, 18.4, art='flach', marke='glas')
    for x0, x1 in ((-29.3, -15), (14.9, 29.1)):
        k(x0, x1, -97.8, -81.6, -0.4, 15, art='flach', marke='glas', ohne='h')
        k(x0, x1, -71.8, -43.1, -0.2, 15, art='flach', marke='glas')

    def regel(f):
        L, m = f.L, f.marke
        if m in ('ziegel', 'mitte'):
            f.mat = ZI
            n = max(1, round(L / 2.75))
            for s in range(3):
                if m == 'mitte' and s == 0 and f.n[1] > 0.9:
                    f.offen('r', L / 2, 0.1, L - 1.0, 2.9, cols=14, rows=(), rahmen=0x3b3f42, glas=HALLE, t=0.6)
                    continue
                f.reihe('r', 0.9 + 3.65 * s, 2.05, 2.15, n=n, rand=0.3, cols=2, rows=(), rahmen=0x55595a, gewaende=(HE, 0.14, 0.04), t=0.35)
                f.band(HE, 3.55 + 3.65 * s, 0.25, 0.05)
        elif m == 'staffel':
            f.mat = HE
            f.offen('r', L / 2, 11.5, L - 0.8, 2.7, cols=max(2, round(L / 1.6)), rows=(), rahmen=0x55595a, t=0.3)
        else:
            f.mat = DU
            st = 5 if f.eck > 17 else 4
            rasterwand(f, st, (f.eck - 0.3) / st, 0.0, 0x5c6362, 'spiegel#4f6a68', 1.3, t=0.15)
    a.waende(regel)
    a.daecher(lambda d: 0x786a58 if d.marke == 'staffel' else GRUEN if d.marke != 'glas' or d.y0 < 16 else 0x85705f, 0.1, 0.1, rand=0x9a9d9b, attika=0.55, flach=GRUEN)
    dachtechnik(b, -24, -13, -114.5, -109, 18.5)
    dachtechnik(b, 14, 22, -114.5, -110, 18.5)
    for x, z, y in ((-20.5, -11, 15.1), (19.6, -11, 15.1), (-26, -58, 15.1), (26, -58, 15.1)):
        dachtechnik(b, x - 1.3, x + 1.3, z - 1.2, z + 1.2, y)
    return a.fertig()


def rheinwerk3():
    RA, WE = 0x4d4642, 0xe3e4e1
    a = Amt('Rheinwerk-3')
    b = a.b
    a.leer()
    # je Riegel: Mitte vorn, Mitte hinten, Dachhöhe, Höhe des vorderen Teils
    R = [((46.4, -6.0), (29.4, -129.4), 18.9, 15.3), ((0, 0), (0, -104.4), 19.3, 15.8), ((-47.3, 0.4), (-28.2, -137.7), 19.6, 16.0)]
    stirn = []
    for (vx, vz), (hx, hz), H, V in R:
        L = math.dist((vx, vz), (hx, hz))
        d = ((vx - hx) / L, (vz - hz) / L)
        r = (d[1], -d[0])  # rechts, von vorn gesehen
        r = r if r[0] > 0 else (-r[0], -r[1])
        P = lambda t, s, d=d, r=r, hx=hx, hz=hz: (hx + d[0] * t + r[0] * s, hz + d[1] * t + r[1] * s)
        B = 7.3
        # rechte Seite: von vorn nach hinten; linke: von hinten nach vorn
        for s, vorn in ((B, True), (-B, False)):
            p, q = (P(L, s), P(0, s)) if vorn else (P(0, s), P(L, s))
            pol = [(7.2, -0.4), (L - 8.8, -0.4), (L, H), (19, H), (19, V), (0, V)]
            pol = pol if vorn else [(L - u, y) for u, y in pol][::-1]
            f = Feld(a, 0, a.haus[0], {'side': 2, 'at': p, 'd': ((q[0] - p[0]) / L, (q[1] - p[1]) / L)}, pol)
            f.marke, f.vorn = 'lang', vorn
            a.felder.append(f)
        for t0, t1, y in ((0, L - 19, H), (L - 19, L, V)):
            c = [P(t1, -B), P(t1, B), P(t0, B), P(t0, -B)]
            a.dachflaeche(*[(x, y, z) for x, z in c], marke='oben')
        a.ring([P(L - 19, -B), P(L - 19, B)], V, H, 'stufe', 2, (1,))
        stirn.append((P, L, H, V, B))

    def regel(f):
        f.mat, L = RA, f.L
        if f.marke == 'stufe':
            f.offen('r', L / 2, f.y0 + 0.3, L - 1, f.top - f.y0 - 0.7, cols=8, rows=(), rahmen=RA, t=0.2)
            return
        st = 5
        h = (f.top - 0.4) / st
        for s in range(st):
            y = 0.35 + h * s
            u, n = 0.6, round((L - 1.2) / 2.75)
            for i in range(n):
                f.offen('r', 0.6 + (L - 1.2) * (i + 0.5) / n, y, (L - 1.2) / n - 0.3, h - 0.75, cols=2, rows=(), rahmen=0x6a625c, glas='spiegel#5d7378', t=0.3, luft=0.18)
            f.band(0x6a625c, h * s + h - 0.05, 0.12, 0.06) if s < st - 1 else None
    a.waende(regel)
    a.daecher(0x75655a, 0.05, 0.05, rand=WE, attika=0.5, flach=0x75655a)
    for P, L, H, V, B in stirn:
        # schräge Glasstirnen: oben auskragend, weiß gerahmt, darunter schräge Stützen
        for t0, t1, y1, s in ((L - 7.2, L, V, 1), (8.8, 0, H, -1)):
            def S(u, v, o=0.0):  # u -1..1 quer, v 0..1 hoch
                x, z = P(t0 + (t1 - t0) * v + o * s, u * B)
                return x, -0.4 + (y1 + 0.4) * v, z
            m0, m1 = P(L / 2, 0), P(L, 0)
            n = ((m1[0] - m0[0]) * s, -4, (m1[1] - m0[1]) * s)
            b.on('spiegel#5d7378').face([S(-1, 0), S(1, 0), S(1, 1), S(-1, 1)], n)
            for i in range(7):
                u = -1 + 2 * i / 6
                b.on(WE if i in (0, 6) else 0x6a625c).tube([S(u, 0, 0.05), S(u, 1, 0.05)], 0.28 if i in (0, 6) else 0.09, seg=4)
            for j in range(5):
                b.on(0x6a625c).tube([S(-1, (j + 0.5) / 5, 0.05), S(1, (j + 0.5) / 5, 0.05)], 0.16 if j else 0.08, seg=4)
            for q0, q1, v0 in ((-1, 1, 1), (-1, 1, 0.02)):
                b.on(WE).tube([S(q0, v0, 0.05), S(q1, v0, 0.05)], 0.28, seg=4)
            for u in (-0.6, 0.0, 0.6):  # schräge Rundstützen unter der Auskragung
                x0, z0 = P(t0 + (t1 - t0) * 0.42, u * B)
                x1, y1b, z1 = S(u * 0.8, 0.3)
                b.on(WE).tube([(x0, -0.4, z0), (x1, y1b, z1)], 0.26, seg=8)
        n = max(2, int((L - 45) / 13))
        for i in range(n):
            t = 18 + (L - 45) * i / n
            x, z = P(t, 1.5)
            b.quader(0xa9adae, x - 1.6, x + 1.6, H + 0.02, H + 1.7, z - 3.2, z + 3.2)
            x, z = P(t + 5.5, 1.0)
            b.quader(0x8f9596, x - 0.8, x + 0.8, H + 0.02, H + 1.1, z - 1.6, z + 1.6)
    return a.fertig()


def rheinpalais():
    WE, HE, BR = 'stein#dcd9d0', 'stein#e6e3da', 'stein#82766f'
    a = Amt('Rhein-Palais')
    b, k = a.b, a.koerper
    a.leer()
    H = [(-26, 29, -14.5, 0, 18.8, 1), (6.3, 26.3, -49.6, -29.6, 18.8, 1), (47, 61.3, -39, 0, 22.0, 1), (47, 61.3, -76.5, -39, 14.7, 1), (-26, -11.5, -70.2, -29.7, 22.2, 1), (-26, 14.5, -84.6, -70.2, 20.4, 1), (14.5, 47.4, -84.6, -67.6, 14.9, 0), (14.5, 29, -67.6, -62.1, 14.9, 0)]
    for i, (x0, x1, z0, z1, h, st) in enumerate(H):
        y = h - 3.5 if st else h
        k(x0, x1, z0, z1, -0.6, y, art='flach', marke='haus')
        if st:
            k(x0 + 1.7, x1 - 1.7, z0 + 1.7, z1 - 1.7, y, h, art='flach', marke='staffel')

    def regel(f):
        f.mat, L = WE, f.L
        x, z = f.m[0] + f.n[0] * 0.6, f.m[1] + f.n[1] * 0.6
        if any(x0 < x < x1 and z0 < z < z1 and h - 3.5 * st > f.y0 + 1 for x0, x1, z0, z1, h, st in H) and L < 41 and f.marke == 'haus':
            if sum(1 for q in (0.1, 0.5, 0.9) if any(x0 < f.w.P(L * q, 0, 0.6)[0] < x1 and z0 < f.w.P(L * q, 0, 0.6)[2] < z1 for x0, x1, z0, z1, h, st in H)) == 3:
                return
        n = max(1, round(L / 3.05))
        if f.marke == 'staffel':
            f.reihe('r', f.y0 + 0.5, 1.35, 2.3, n=n, rand=0.2, cols=2, rows=(), rahmen=0x4a4541, t=0.2)
            f.profil(HE, f.eck, 0.4, 0.4)
            return
        unten, oben = f.geteilt(4.3)
        unten.mat, oben.mat = BR, WE
        st = round((f.eck - 4.3) / 3.6)
        h = (f.eck - 4.3) / st
        unten.reihe('r', 0.7, 1.5, 2.8, n=n, rand=0.2, cols=2, rows=(), rahmen=0x4a4541, gewaende=('stein#7e675c', 0.14, 0.05), t=0.28)
        for s in range(st):
            for i, u in enumerate(oben.reihe('r', 4.75 + h * s, 1.5, h - 1.05, n=n, rand=0.2, cols=2, rows=(), rahmen=0x4a4541, gewaende=(HE, 0.16, 0.05), t=0.28)):
                f.danach.append(lambda u=u, s=s: None)
            for u in f.achsen(n=n, rand=0.2):  # gläserne Brüstung vor jedem Fenster
                oben.danach.append(lambda u=u, s=s: (f.w.bar(0x3b3f42, u - 0.78, u + 0.78, 5.65 + h * s, 5.7 + h * s, 0.02, 0.07), [f.w.bar(0x3b3f42, u - 0.75 + 0.25 * j, u - 0.72 + 0.25 * j, 4.85 + h * s, 5.65 + h * s, 0.03, 0.06, ends=False, top=False, bottom=False) for j in range(7)]))
            oben.band(HE, 4.3 + h * s, 0.22, 0.08)
        f.profil(HE, f.eck + 0.05, 0.55, 0.55)
        f.danach.append(None) if False else None
        oben.danach.append(lambda: gelaender(b, f.w.P(0.1, f.eck + 0.1, 0.25), f.w.P(L - 0.1, f.eck + 0.1, 0.25), 0.95, 0x3b3f42) if f.eck < 19.5 else None)
        if f.n[1] > 0.9 and L > 10 and f.m[1] > -1:  # Loggien mit Rundstützen an der Ecke
            for s in range(st):
                y = 4.4 + h * s
                oben.danach.append(lambda y=y: (f.w.bar(HE, L - 4.6, L + 0.2, y - 0.1, y + 0.2, 0, 1.7), gelaender(b, f.w.P(L - 4.5, y + 0.2, 1.6), f.w.P(L + 0.1, y + 0.2, 1.6), 1.0, 0x2e3234)))
            def saeulen():
                for u in (L - 4.3, L - 0.2):
                    x, _, z = f.w.P(u, 0, 1.4)
                    b.quader(BR, x - 0.32, x + 0.32, -0.4, 4.3, z - 0.32, z + 0.32)
                    b.quader(WE, x - 0.26, x + 0.26, 4.3, f.eck, z - 0.26, z + 0.26)
                f.w.bar(HE, L - 4.7, L + 0.3, f.eck - 0.3, f.eck + 0.1, 0, 1.9)
            oben.danach.append(saeulen)
    a.waende(regel)
    a.daecher(lambda d: GRUEN if d.marke == 'staffel' else 0xb9b4a8, 0.1, 0.1, rand=HE, attika=0.35, flach=GRUEN)
    for x, z, y in ((-12, -12.5, 18.8), (15, -12.5, 18.8), (16.3, -47, 18.8), (50, -19, 22), (50, -57, 14.7), (-23.5, -49, 22.2), (-12, -82, 20.4)):
        b.quader(HE, x - 1.7, x + 1.7, y, y + 1.7, z - 1.4, z + 1.4)
    return a.fertig()


# ---------------------------------------------------------------- Pantheon, Brotfabrik, Tapetenfabrik

def pantheon():
    ZI, HE = 'klinker#5f5148', 'klinker#6f5f53'
    a = Amt('Pantheon-Halle')
    b = a.b

    def regel(f):
        f.mat, L = ZI, f.L
        if f.eck - f.y0 < 1:
            return
        if f.eck < 4.5 and f.top < 4.5:
            f.mat = 'stoff#a9a49a'
            f.reihe('r', 1.2, 1.4, 1.2, schritt=3.4, cols=3, rows=(), rahmen=0x6a6e70) if L > 3 and f.side else None
            return
        bogen = dict(cols=4, rows=(0.25, 0.5, 0.75), rahmen=0x3b3f42, gewaende=(HE, 0.28, 0.07), bank=HE, t=0.35)
        n = max(1, round(L / 4.4))
        if L > 8:
            for i in range(n):
                u = L * (i + 0.5) / n
                if abs(f.n[1]) > 0.9 and i == n // 2 and f.n[1] > 0:
                    f.offen('g', u, 0.05, 2.8, 3.4, art='tor', tuer=0x3b3f42, gewaende=(HE, 0.3, 0.08, 'offen'), t=0.3)
                else:
                    f.offen('b', u, 1.5, 1.9, min(3.6, f.eck - 2.6), **bogen)
            for i in range(n + 1):
                f.lisene(HE, min(max(L * i / n, 0.35), L - 0.35), 0.7, -0.4, f.eck - 0.6, 0.18)
            f.zahn(HE, f.eck - 0.35, 0.5, 0.25, 0.16)
            f.band(HE, f.eck - 0.6, 0.25, 0.14)
        if f.top > f.eck + 1.5 and L > 8:
            f.offen('k', L * 0.45, 7.0, 1.7, 0, cols=4, rows=(), rahmen=0x3b3f42, gewaende=(HE, 0.3, 0.09), t=0.3)
            f.giebel(HE, 0.18, 0.4)
    a.waende(regel)
    a.daecher(lambda d: 0x77787a if d.steil < 0.14 else 0x6d6e6e, 0.35, 0.2, trauf=0x55524e, rand=0x8d9091, attika=0.3, flach=0x77787a)
    w = Wand(b.on, (-7.4, 0.02), (28, 0.02))
    w.q(0x1a1b1d, 8, 13.4, 4.3, 6.1, 0.24)
    schrift_an(w, 'PANTHEON', 10.7, 4.85, 0.75, 0xa8322f, 0.17, 0.26)
    for x in (0, 12.2):
        for z in (-8, -18, -28, -38):
            y = a.drueber(x, z) or 9
            b.quader(0xdfe2e1, x - 0.9, x + 0.9, y, y + 0.6, z - 0.9, z + 0.9)
    return a.fertig()


def brotfabrik():
    GR, HE, DA = 'stoff#b3b2ac', 'stoff#d2d0c8', 0x7f7364
    a = Amt('Brotfabrik')
    b = a.b

    def regel(f):
        f.mat, L = HE if f.haus is a.haus[1] else GR, f.L
        if f.side == 4:
            f.mat = 'stoff#8f7a70'
            f.reihe('r', 0.2, 1.6, 2.4, schritt=5.0, art='glastuer', rahmen=0x4a4d50, glas=HALLE)
            return
        if L < 2.5 or f.eck - f.y0 < 1:
            return
        fa = dict(cols=3, rows=(0.5,), rahmen=0x6d6a62, t=0.2)
        for y, h in ((0.95, 1.9), (4.9, 2.0), (8.0, 1.3)):
            if y > f.y0 + 0.1 and y + h < f.eck - 0.3:
                f.reihe('r', y, 1.9 if y < 7 else 1.6, h, schritt=3.1, **fa)
        f.band('stoff#9d9b94', f.eck - 0.3, 0.3, 0.12)
        f.band('stoff#9d9b94', 4.3, 0.18, 0.06) if f.y0 < 4 and f.eck > 6 else None
    a.waende(regel)
    a.daecher(DA, 0.1, 0.1, rand=0x9a9c9b, attika=0.35, flach=DA)
    # Durchfahrt: Leuchtkasten an beiden Enden, Decke
    b.on('stoff#a59a90').face([(-17, 3.8, 0), (17, 3.8, 0), (17, 3.8, 6.5), (-17, 3.8, 6.5)], (0, -1, 0))
    for p, q in (((-17.05, 0.2), (-17.05, 6.3)), ((17.05, 6.3), (17.05, 0.2))):
        w = Wand(b.on, p, q)
        w.bar('licht#e8d9a8', 0.4, 5.7, 3.85, 4.65, 0, 0.35)
        schrift_an(w, 'BROTFABRIK', 3.05, 4.0, 0.5, 0x33302b, 0.11, 0.37)
        w.bar(0x9a9c9b, 0.1, 6.0, 3.7, 3.85, 0, 0.9)
    for x, z, y in ((-2, -4, 9.8), (6.5, -3.4, 9.8), (0.4, 3, 9.6), (12, 11.8, 11.8), (-8.2, 15, 9.8)):
        b.quader(0xdfe2e1, x - 1.1, x + 1.1, y, y + 0.7, z - 0.6, z + 0.6)
    b.quader(0x8d8f8e, -2.6, -0.8, 9.7, 12.2, -13.6, -11.6)
    b.klima(3.4, -10, 9.8)
    b.klima(17, 11, 11.8)
    return a.fertig()


def tapetenfabrik():
    GE, RO, HE, DA = 'stoff#bda263', 'klinker#75564c', 'stoff#e3dccb', 0x9a9c9b
    a = Amt('Tapetenfabrik')
    b = a.b

    def regel(f):
        f.mat, L = GE, f.L
        if L < 2 or f.eck - f.y0 < 1.5:
            return
        sp = dict(cols=4, rows=(0.2, 0.4, 0.6, 0.8), rahmen=0x3f4244, b=0.045, gewaende=(RO, 0.26, 0.06), bank=RO, t=0.3)
        if f.side == 1:
            hoch = f.eck > 12
            n = max(1, round(L / 3.9))
            for i in range(n):
                u = L * (i + 0.5) / n
                if i == n // 2 and L > 30:
                    f.offen('g', u, 0.05, 2.5, 3.5, art='tor', tuer=0x3a4a40, gewaende=(RO, 0.28, 0.08, 'offen'), t=0.4)
                else:
                    f.offen('g', u, 1.1, 1.7, 2.9, **{**sp, 'rows': (0.35, 0.7)})
                f.offen('g', u, 6.2, 1.75, 3.6, **sp)
                if hoch:  # Pfeilerattika mit hellen Putzfeldern
                    for j in range(5):
                        v = u + (j - 2) * 0.62
                        f.w.q(HE, v - 0.2, v + 0.2, 10.6 if abs(j - 2) < 2 else 9.8, 13.4, 0.03)
                    for y in (13.4, 14.3):
                        f.band(RO, y, 0.25, 0.1, max(0, u - L / n / 2), min(L, u + L / n / 2))
            for i in range(n + 1):
                u = min(max(L * i / n, 0.3), L - 0.3)
                f.lisene(RO, u, 0.6, -0.4, f.eck, 0.2)
                if hoch:
                    f.danach.append(lambda u=u: (f.w.bar(RO, u - 0.32, u + 0.32, f.eck, f.eck + 0.9, -0.4, 0.2, back=True), f.w.bar('klinker#6b3f34', u - 0.4, u + 0.4, f.eck + 0.9, f.eck + 1.1, -0.48, 0.28, back=True)))
            f.w.bar('stoff#5a5a58', 0, L, -0.4, 0.7, 0, 0.06, bottom=False)
        elif f.side == 2 or f.eck > 12:
            if f.y0 > 3 and f.eck > 12:
                f.reihe('g', 4.6, 1.6, 2.6, schritt=3.9, **sp)
                f.reihe('g', 8.8, 1.6, 2.8, schritt=3.9, **sp)
            elif f.y0 < 1:
                f.reihe('g', 1.0, 1.5, min(2.4, f.eck - 1.8), schritt=3.9, **{**sp, 'rows': (0.35, 0.7)}) if f.side else None
            n = max(1, round(L / 7.8))
            for i in range(n + 1):
                f.lisene(RO, min(max(L * i / n, 0.3), L - 0.3), 0.55, f.y0, f.eck - 0.1, 0.14)
        f.band(RO, f.eck - 0.3, 0.3, 0.12)
    a.waende(regel)
    a.daecher(lambda d: 0xb7b8b5 if d.y0 > 9 else GRUEN if d.y1 < 4 else DA, 0.2, 0.1, trauf=0x5a4a40, rand=RO, attika=0.35, flach=DA)
    # Treppenhäuser zum Hof
    for x0, x1, z0 in ((-27, -13, -21.6), (12, 26, -23.4)):
        for w in (Wand(b.on, (x1, z0), (x0, z0)), Wand(b.on, (x0, z0), (x0, -15.6)), Wand(b.on, (x1, -15.6), (x1, z0))):
            w.q(GE, 0, w.L, -0.4, 13.2)
            w.bar(RO, 0, w.L, 12.8, 13.2, 0, 0.12)
            n = max(1, round(w.L / 3.5))
            for i in range(n):
                for y in (1.2, 5.0, 8.9):
                    w.poly(RO, umriss('g', w.L * (i + 0.5) / n, y, 1.6, 2.5, 0.22), 0.04)
                    w.poly(G, umriss('g', w.L * (i + 0.5) / n, y, 1.6, 2.5), 0.06)
                    for j in range(1, 4):
                        w.q(0x3f4244, w.L * (i + 0.5) / n - 0.8, w.L * (i + 0.5) / n + 0.8, y + 0.58 * j, y + 0.58 * j + 0.05, 0.07)
        W.deckel(b.on, 0x77787a, [(x0, -15.6), (x1, -15.6), (x1, z0), (x0, z0)], 13.2)
    # Schornstein: Ziegel, Spannringe, Steigeisen
    X, Z, ZI = 1.2, -35.4, 'klinker#8a6248'
    ringe(b, X, Z, ZI, [(1.75, 0), (1.55, 8), (1.05, 40.4), (1.2, 40.6), (1.2, 41.2), (0.7, 41.2), (0.7, 39)], 20)
    for y in (16, 20, 24, 28, 31.5, 35, 38):
        r = 1.55 - 0.5 * (y - 8) / 32.4
        ringe(b, X, Z, 0x2f2c2a, [(r + 0.03, y), (r + 0.03, y + 0.16)], 20)
    for i in range(70):
        y = 6.5 + 0.48 * i
        r = 1.6 - 0.5 * (y - 8) / 32.4
        b.on(0x3a3633).tube([(X - r + 0.05, y, Z - 0.2), (X - r - 0.18, y, Z - 0.2), (X - r - 0.18, y, Z + 0.2), (X - r + 0.05, y, Z + 0.2)], 0.018, seg=3)
    return a.fertig()


# ---------------------------------------------------------------- Bürostadt am Landgrabenweg

def campus():
    HE, WE, BL, ME = 'stoff#c3cbbb', 'stoff#e6e7e3', 'stoff#7a86ab', 'blech#a7b0b6'
    a = Amt('Telekom-Campus')
    b = a.b
    rund = lambda x, z: z < -176.5 or (x < 14.2 and z < -177)
    kanzel = lambda x, z: -52.5 < z < -32 and 5 < x < 31
    a.felder = [f for f in a.felder if not rund(*f.m) and not (kanzel(*f.m) and f.y0 > 12) and f.eck - f.y0 > 0.8]
    a.dach = [d for d in a.dach if not rund(d.m[0], d.m[2]) and not (kanzel(d.m[0], d.m[2]) and d.y1 > 25)]
    stark = lambda x: 0 if x > 27 else 1

    def regel(f):
        f.mat, L = HE if f.m[0] < 13 else WE, f.L
        if f.side in (4, 5, 6):
            f.mat = 0xb9bbb6
            return
        if L < 2 or f.y0 > 12.5:
            return
        st = max(1, round((f.eck + 0.2) / 3.25))
        h = (f.eck - 0.3) / st
        n = max(1, round(L / 2.9))
        for s in range(st):
            y = 0.8 + h * s
            if y < f.y0 + 0.2:
                continue
            oben = s == st - 1
            if oben and L > 9:
                f.offen('r', L / 2, y - 0.1, L - 0.8, h - 1.1, cols=max(2, round(L / 1.45)), rows=(), rahmen=0x7a4a3e, t=0.25)
            else:
                f.reihe('r', y, 1.9, h - 1.35, n=n, rand=0.2, cols=2, rows=(), rahmen=0x5d6466, t=0.2)
            if L > 9 and f.side == 2 and s:  # Laufstege vor den Längsseiten
                f.danach.append(lambda y=y: (f.w.bar(0x737b7c, 0.1, L - 0.1, y - 0.55, y - 0.45, 0, 0.8), f.w.bar(0x737b7c, 0.1, L - 0.1, y + 0.4, y + 0.45, 0.76, 0.8, ends=False)))
        f.band(0x8d9698, f.eck - 0.15, 0.2, 0.25)
    a.waende(regel)
    riegel = [(-167, -154), (-127.6, -114), (-89.6, -76), (-51.6, -38), (-13.6, 0)]
    a.daecher(lambda d: 0xb7b2a6 if 13.8 < d.m[0] < 24.4 and d.y0 > 18 else 0xa9adab, 0.15, 0.1, rand=0x9aa3a6, attika=0.35, flach=0xa9adab)
    # flach gewölbte Blechdächer über den Querriegeln
    def tonne(x0, x1, z0, z1, y, schraeg=0.0, stich=0.9):
        n = 6
        for i in range(n):
            q = [(z0 + (z1 - z0) * t, y + 0.35 + stich * math.sin(math.pi * t)) for t in (i / n, (i + 1) / n)]
            (za, ya), (zc, yc) = q
            b.on(ME).face([(x0, ya, za - schraeg * x0), (x1, ya, za - schraeg * x1), (x1, yc, zc - schraeg * x1), (x0, yc, zc - schraeg * x0)], (0, 1, 0))
        for x, e in ((x0, -1), (x1, 1)):
            b.on(0x8d9698).face([(x, y + 0.35 + stich * math.sin(math.pi * t / n), z0 + (z1 - z0) * t / n - schraeg * x) for t in range(n + 1)], (e, 0, 0))
    for (z0, z1), xl in zip(riegel, (-29.5, -43, -52, -60, -24)):
        s = -0.124 if z0 < -160 else 0.0
        if s:
            tonne(-30, 13.5, -165.6, -154.4, 16.2, s)
            tonne(29.5, 88, -164.2, -151.6, 13.0 if False else 13.0, s)
        else:
            tonne(xl + 3, 13.5, z0 + 0.4, z1 - 0.4, 16.2)
            tonne(29.5, 88, z0 + 0.4, z1 - 0.4, 13.0)
        x, z = -17, (z0 + z1) / 2 + (2 if s else 0)
        for X, y in ((-17, 17.3), (60, 14.1)):
            zz = z - s * X
            b.quader('klar#c5cfcf', X - 3, X + 3, y, y + 0.75, zz - 2.8, zz + 2.8)
            for i in range(4):
                b.quader(0xe2e4e1, X - 3 + 2 * i - 0.06, X - 3 + 2 * i + 0.06, y, y + 0.8, zz - 2.85, zz + 2.85)
    for i in range(1, 12):  # Langdach über der Ostseite, gerippt
        b.quader(ME, 92.5, 100.2, 13.36, 13.5, -153 + 12.7 * i - 0.1, -153 + 12.7 * i + 0.1)
    # runder Dachgarten auf dem Mittelbau
    X, Z = 19, -43.5
    ringe(b, X, Z, 'spiegel#8fa3a8', [(9.6, 16.2), (9.6, 26.6)], 32)
    for y in (16.3, 19.8, 23.2, 26.6):
        ringe(b, X, Z, WE, [(9.62, y), (9.85, y), (9.85, y + 0.5), (9.62, y + 0.5)], 32)
    for i in range(32):
        g = TAU * i / 32
        b.on(0x737b7c).tube([(X + math.cos(g) * 9.66, 16.4, Z + math.sin(g) * 9.66), (X + math.cos(g) * 9.66, 26.7, Z + math.sin(g) * 9.66)], 0.06, seg=4, caps=False)
    ringe(b, X, Z, WE, [(9.6, 27.0), (10.9, 27.1), (10.9, 27.6), (8.0, 27.8), (8.0, 27.1), (0.05, 27.1)], 32)
    b.quader(0x8d9596, X + 1, X + 5, 27.1, 30.4, Z - 6, Z - 2.5)
    # Rundes Kasino mit Fensterband und Dachterrasse
    X, Z, R = 25.0, -193.6, 18.6
    ringe(b, X, Z, 'stoff#a5654c', [(R - 2.2, -0.4), (R - 2.2, 4.2)], 40)
    ringe(b, X, Z, 'spiegel#8fa3a8', [(R - 0.5, 5.2), (R - 0.5, 8.4)], 40)
    ringe(b, X, Z, WE, [(R - 2.2, 4.2), (R, 4.3), (R, 5.3), (R - 0.5, 5.3)], 40)
    ringe(b, X, Z, 0x6d7578, [(R - 0.5, 8.4), (R + 1.2, 8.5), (R + 1.2, 8.75), (R - 0.2, 8.9)], 40)
    ringe(b, X, Z, WE, [(R - 0.2, 8.9), (R - 0.2, 10.9), (R - 0.7, 10.9), (R - 0.7, 10.4)], 40)
    ringe(b, X, Z, 0xb9b4a8, [(R - 0.7, 10.45), (0.05, 10.45)], 40)
    for i in range(40):
        g = TAU * i / 40
        c, s = math.cos(g), math.sin(g)
        b.on(WE).tube([(X + c * (R - 0.45), 5.2, Z + s * (R - 0.45)), (X + c * (R - 0.45), 8.5, Z + s * (R - 0.45))], 0.07, seg=4, caps=False)
        b.on(0x5d6466).tube([(X + c * (R - 0.45), 10.9, Z + s * (R - 0.45)), (X + c * (R - 0.45), 11.9, Z + s * (R - 0.45))], 0.025, seg=3, caps=False)
    ringe(b, X, Z, 0x5d6466, [(R - 0.42, 11.85), (R - 0.48, 11.9)], 40)
    for w in b.haus(20, 18, 25.5, -193, 10.4):
        w.q('spiegel#8fa3a8', 0, w.L, 0, 3.0)
        w.bar(WE, -0.3, w.L + 0.3, 3.0, 3.4, 0, 0.6)
        for i in range(9):
            w.bar(WE, max(0, w.L * i / 8 - 0.06), min(w.L, w.L * i / 8 + 0.06), 0, 3.0, 0, 0.06)
    W.deckel(b.on, 0xc4bcab, [(15.5, -184), (35.5, -184), (35.5, -202), (15.5, -202)], 13.8)
    # Turm mit auskragender Kanzel und Antennen
    x0, x1, z0, z1 = 11.5, 23.5, -192, -179.5
    for i, w in enumerate((Wand(b.on, (x0, z1), (x1, z1)), Wand(b.on, (x1, z1), (x1, z0)), Wand(b.on, (x1, z0), (x0, z0)), Wand(b.on, (x0, z0), (x0, z1)))):
        w.q(BL if i in (0, 2) else WE, 0, w.L, -0.4, 21.6)
        for u, y, br, h in ((2.4, 9.0, 1.5, 1.8), (6.4, 6.0, 1.5, 1.8), (7.0, 12.6, 0.6, 0.7), (7.0, 16.0, 0.6, 0.7), (9.2, 18.2, 1.1, 1.2)):
            w.q(0xf0f1ee, u - br / 2 - 0.08, u + br / 2 + 0.08, y - 0.08, y + h + 0.08, 0.02)
            w.q(G, u - br / 2, u + br / 2, y, y + h, 0.03)
    K = (x0 - 3.6, x1 + 3.6, z0 - 3.4, z1 + 2.4)
    r0 = [(x0, z1), (x1, z1), (x1, z0), (x0, z0)]
    r1 = [(K[0], K[3]), (K[1], K[3]), (K[1], K[2]), (K[0], K[2])]
    for i in range(4):
        j = (i + 1) % 4
        b.on(WE).face([(r0[i][0], 21.3, r0[i][1]), (r0[j][0], 21.3, r0[j][1]), (r1[j][0], 22.6, r1[j][1]), (r1[i][0], 22.6, r1[i][1])], (0, -1, 0))
        w = Wand(b.on, r1[i], r1[j])
        w.q(WE, 0, w.L, 22.6, 24.0)
        w.q('spiegel#8fa3a8', 0, w.L, 24.0, 26.3)
        n = round(w.L / 1.5)
        for q in range(n + 1):
            u = w.L * q / n
            w.bar(WE, max(0, u - 0.05), min(w.L, u + 0.05), 24.0, 26.3, 0, 0.07)
        for y in (24.75, 25.5):
            w.bar(WE, 0, w.L, y, y + 0.06, 0, 0.06, ends=False)
        w.bar(0x9aa19f, -1.5, w.L + 1.5, 26.3, 26.75, -0.2, 1.5)
        w.bar(WE, 0, w.L, 26.75, 27.4, -0.3, 0, back=True)
        gelaender(b, w.P(0.1, 27.4, -0.2), w.P(w.L - 0.1, 27.4, -0.2), 1.0, 0x8d9698)
        for u in (w.L * 0.3, w.L * 0.7):  # Konsolen
            b.on(WE).tube([w.P(u, 19.6, -3.0 if i in (1, 3) else -2.4), w.P(u, 22.7, -0.4)], 0.4, seg=4)
    W.deckel(b.on, 0xb1ada2, r1, 27.0)
    b.on(0x3f4548).tube([(17.5, 27, -186), (17.5, 41, -186)], 0.2, seg=6)
    for y in (30, 32.5, 35, 37.5, 39.5):
        g = y * 2.1
        b.quader(0x55595b, 17.5 + math.cos(g) * 0.4 - 0.14, 17.5 + math.cos(g) * 0.4 + 0.14, y, y + 1.4, -186 + math.sin(g) * 0.4 - 0.14, -186 + math.sin(g) * 0.4 + 0.14)
    for x, z in ((10, -193.5), (25, -179)):
        b.on(0x9aa19f).tube([(x, 27, z), (x, 32.4, z)], 0.07, seg=5)
        b.quader(0xd9dbd8, x - 0.16, x + 0.16, 30, 32, z - 0.16, z + 0.16)
    return a.fertig()


# ---------------------------------------------------------------- St. Adelheid in Pützchen

def adelheid():
    GE, HE, DA, RO, KU = 'stoff#d8cda8', 'stein#a39c8e', 'schiefer#5a5f63', 0x743630, 'blech#6fa58f'
    a = Amt('Adelheidkirche')
    b = a.b
    K = a.haus[0]

    def regel(f):
        L = f.L
        if f.haus is not K:  # Kloster
            f.mat = 'stoff#dedacb'
            if f.haus is a.haus[2] or f.eck < 7:
                f.reihe('r', 1.2, 1.3, 1.6, schritt=3.0, cols=2, rows=(), rahmen=WEISS, gewaende=(HE, 0.12, 0.04)) if L > 2 and f.side else None
                return
            if L > 3 and f.side:
                fassade(f, 'stoff#dedacb', [(1.6, 2.0, 1.15), (5.2, 2.2, 1.15), (9.0, 1.5, 1.15)], 2.9, was=dict(cols=2, rows=(0.65,), rahmen=0xf1efe6, gewaende=(HE, 0.16, 0.05)), sockel=(HE, 0.9), trauf=(HE, 0.4, 0.35), baender=((HE, 4.4, 0.2, 0.08), (HE, 8.2, 0.15, 0.06)))
            return
        f.mat = GE
        f.sockel(HE, 1.6, 0.12)
        gew = dict(art='blei', mass=0x4a4f50, gewaende=(HE, 0.16, 0.04), t=0.35)
        if f.richtung(0, 1, 10) and L > 12:
            m = L / 2
            for e, h, y in ((-3.9, 4.8, 6.6), (0, 5.8, 6.9), (3.9, 4.8, 6.6)):
                f.offen('b', m + e, y, 1.6 if e else 1.9, h, cols=3, **gew)
            for e, y, br in ((-4.4, 2.6, 1.6), (4.4, 2.6, 1.6)):
                f.offen('k', m + e, y, br, 0, art='blei', mass=0x4a4f50, gewaende=(HE, 0.18, 0.05), t=0.35)
            for e, y, br in ((-3.4, 15.0, 1.3), (3.4, 15.0, 1.3), (0, 18.0, 1.3), (0, 21.6, 0.9)):
                f.offen('k', m + e, y, br, 0, art='blind', rahmen=0x8d8f86, gewaende=(HE, 0.16, 0.05), t=0.15)
            f.offen('b', m, 14.2, 1.1, 2.3, art='blind', rahmen=HE, gewaende=(HE, 0.18, 0.06), t=0.4)
            f.offen('r', m, 0.6, 1.9, 3.2, art='tuer', tuer=0x3a4a40, gewaende=('stein#8d8578', 0.3, 0.15, 'offen'), t=0.4, stufen=3)
            def schmuck():  # Barockportal mit Säulenpaaren, Gebälk und Wappenaufsatz; Figur in der Nische
                w, S = f.w, 'stein#8d8578'
                for e in (-1.75, -1.35, 1.35, 1.75):
                    w.bar(S, m + e - 0.14, m + e + 0.14, 0.4, 4.1, 0, 0.36 if abs(e) > 1.5 else 0.26)
                w.bar(S, m - 2.05, m + 2.05, 4.1, 4.65, 0, 0.42)
                w.bar(S, m - 2.2, m + 2.2, 4.65, 4.82, 0, 0.55)
                for e in (-1.9, 1.9):
                    w.on(S).ellipsoid(w.P(m + e, 5.3, 0.25), (0.2, 0.42, 0.2), 8, 6)
                w.poly(S, [(m - 1.2, 4.82), (m + 1.2, 4.82), (m + 1.0, 5.6), (m + 0.5, 5.9), (m, 6.25), (m - 0.5, 5.9), (m - 1.0, 5.6)], 0.22)
                kreis(w, 'stein#a39c8e', m, 5.4, 0.35, 0.1, 0.28)
                x, _, z = w.P(m, 0, -0.1)
                b.dreh('stein#b3a37f', x, z, [(0.26, 14.3), (0.2, 15.0), (0.24, 15.5), (0.1, 15.7)], 8, False)
                b.on('stein#b3a37f').ellipsoid((x, 15.9, z), (0.13, 0.18, 0.13), 8, 6)
            f.danach.append(schmuck)
            f.giebel(HE, 0.18, 0.3)
            for u in (0.5, L - 0.5):
                f.w.bar(HE, u - 0.8, u + 0.8, 13.9, 14.3, 0, 0.25)
        elif L > 4 and f.y0 < 1.5 or L > 5:
            f.reihe('b', 5.0, 1.7, 5.2, schritt=6.5, rand=0.3, cols=3, **gew)
        elif 1.5 < L <= 4 and f.m[1] < -36 and f.eck > 11:
            f.offen('b', L / 2, 5.0, min(1.6, L - 0.6), 5.2, cols=2, **gew)
        f.band(HE, f.eck - 0.4, 0.4, 0.22) if f.eck > 9 and not f.richtung(0, 1, 10) else None
    a.waende(regel)
    a.daecher(lambda d: 0x85847e if d.steil < 0.14 else DA, 0.4, 0.12, trauf=HE, rand=HE, attika=0.35, flach=0x85847e)
    for d in a.dach:
        if d.steil > 0.8 and d.flaeche > 150 and d.y1 > 20:
            a.gauben(d, [(i + 0.5) / 5 for i in range(5)], 0.8, 0.9, DA, 0x55524e, ein=1.8, bogen=0.0, spalten=1, sprossen=())
    for z in (-1.0, -8.6, -15.8, -23.2, -30.5):  # Strebepfeiler der Straßenseite
        if a.drueber(9.6, z) is None or True:
            w = Wand(b.on, (9.1, z + 0.55), (9.1, z - 0.55))
            w.bar(GE, 0, w.L, -0.3, 11.6, -0.1, 1.5, top=False, bottom=False)
            b.on(HE).face([w.P(-0.08, 11.55, 1.6), w.P(w.L + 0.08, 11.55, 1.6), w.P(w.L + 0.08, 12.7, 0), w.P(-0.08, 12.7, 0)], w.V(0, 1, 0.7))
            for u, e in ((0, -1), (w.L, 1)):
                b.on(GE).face([w.P(u, 11.55, 0), w.P(u, 11.55, 1.5), w.P(u, 12.6, 0)], w.V(e, 0, 0))
    X, Z = 0.2, -4.6  # roter Dachreiter mit grüner Haube
    b.dreh(DA, X, Z, [(1.9, 22.8), (1.75, 24.3), (1.35, 24.9)], 8, False)
    b.dreh(RO, X, Z, [(1.45, 24.8), (1.45, 25.05), (1.2, 25.1), (1.2, 27.4), (1.5, 27.6), (1.5, 27.8)], 8, False)
    for i in range(8):
        g = TAU * (i + 0.5) / 8
        w = Wand(b.on, (X + math.sin(g - 0.27) * 1.17, Z + math.cos(g - 0.27) * 1.17), (X + math.sin(g + 0.27) * 1.17, Z + math.cos(g + 0.27) * 1.17))
        w.q(0x2a1d1b, 0.04, w.L - 0.04, 25.3, 27.2, 0.03)
        for j in range(5):
            w.bar(RO, 0.04, w.L - 0.04, 25.4 + j * 0.36, 25.52 + j * 0.36, 0.03, 0.1, ends=False)
    b.dreh(KU, X, Z, [(1.75, 27.7), (1.55, 28.4), (1.1, 28.9), (0.55, 29.2), (0.4, 29.7), (0.05, 32.6)], 8, False)
    kreuz(b, X, 32.5, Z, 1.8, hahn=True)
    kreuz(b, 0, 24.9, -31.6, 1.8)
    return a.fertig()


def kapelle():
    GE, HE, DA, RO = 'stoff#dacd9f', 'stein#aba493', 'schiefer#5f6467', 0x743630
    a = Amt('Adelheidiskapelle')
    b = a.b
    a.felder = [f for f in a.felder if not (f.richtung(0, 1, 15) and f.m[1] > -0.6)]  # Front liegt amtlich in zwei Hälften vor
    a.ring([(-1.45, 0), (4.4, 0)], -0.4, 4.7, '', 1, (1,), {0: 7.8})

    def regel(f):
        f.mat, L = GE, f.L
        f.sockel(HE, 0.45, 0.08)
        if f.richtung(0, 1, 15) and L > 4:
            f.offen('b', L / 2, 0.05, 1.7, 2.7, art='offen', gewaende=(HE, 0.26, 0.09, 'offen'), t=0.5)
            f.offen('g', L / 2, 5.0, 0.7, 1.2, art='blind', rahmen=0x6d5a45, t=0.3)
            f.offen('k', L / 2, 6.6, 0.42, 0, art='dunkel', t=0.2)
            for e in (-1.7, 1.7):
                f.offen('g', L / 2 + e, 1.3, 0.3, 0.32, art='dunkel', t=0.15)
            def tor():
                w = f.w
                w.poly(0x2f5a45, umriss('b', L / 2, 0.05, 1.7, 2.7), -0.5)
                for i in range(9):  # Gittertor
                    u = L / 2 - 0.8 + 0.2 * i
                    w.on(0x33373a).tube([w.P(u, 0.1, -0.12), w.P(u, 1.9 + 0.82 * math.sqrt(max(0, 1 - ((u - L / 2) / 0.86) ** 2)), -0.12)], 0.016, seg=4)
                for y in (0.4, 1.2, 1.95):
                    w.bar(0x33373a, L / 2 - 0.83, L / 2 + 0.83, y, y + 0.05, -0.14, -0.1)
                for u in (0.32, L - 0.32):
                    w.bar(HE, u - 0.32, u + 0.32, 0, 4.4, 0, 0.09)
                    w.bar(HE, u - 0.4, u + 0.4, 4.3, 4.65, 0, 0.18)
            f.danach.append(tor)
            f.giebel(HE, 0.14, 0.24)
        elif L > 3:
            f.reihe('b', 1.8, 0.8, 1.7, n=2, rand=0.6, cols=2, art='blei', mass=0x4a4f50, gewaende=(HE, 0.12, 0.04))
        elif L > 1.2:
            f.offen('b', L / 2, 1.8, 0.7, 1.7, cols=2, art='blei', mass=0x4a4f50, gewaende=(HE, 0.1, 0.04))
        f.band(HE, f.eck - 0.25, 0.25, 0.14) if not f.richtung(0, 1, 15) else None
    a.waende(regel)
    a.daecher(DA, 0.3, 0.12, trauf=HE)
    X, Z = 1.5, -7.6
    b.dreh(DA, X, Z, [(0.62, 6.9), (0.55, 8.0)], 8, False)
    b.dreh(0x2a1d1b, X, Z, [(0.34, 8.0), (0.34, 9.0)], 8, False)
    for i in range(8):
        g = TAU * (i + 0.5) / 8
        b.on(RO).tube([(X + math.cos(g) * 0.5, 8.0, Z + math.sin(g) * 0.5), (X + math.cos(g) * 0.5, 9.05, Z + math.sin(g) * 0.5)], 0.06, seg=4)
    b.dreh(DA, X, Z, [(0.78, 8.95), (0.74, 9.4), (0.5, 10.0), (0.16, 10.4), (0.04, 11.0)], 8, False)
    kreuz(b, X, 10.9, Z, 1.0)
    for x0, x1 in ((-5.4, -1.6), (4.7, 8.4)):  # Friedhofsmauer aus Bruchstein
        w = Wand(b.on, (x0, -0.6), (x1, -0.6))
        w.bar('stein#7d766a', 0, w.L, -0.4, 2.3, -0.5, 0, back=True)
        w.bar(HE, -0.05, w.L + 0.05, 2.3, 2.45, -0.56, 0.06, back=True)
    return a.fertig()


# ---------------------------------------------------------------- Mühle Holzlar, Wolfsburg

def muehle():
    ZI, WE, DA, HO, GR = 'klinker#8d7363', 'stoff#e4e1d7', 'schiefer#6d6a66', 0x33291f, 0x3d5c50
    a = Amt('Muehle-Holzlar')
    b = a.b
    M = a.haus[1]

    def regel(f):
        L = f.L
        if f.haus is not M:
            f.mat = WE
            if L > 2.5 and f.side:
                if f.n[1] > 0.9 and L > 6:
                    f.offen('r', L * 0.2, 0.15, 1.9, 2.2, art='tor', tuer=0x2f5a5c, t=0.15) if f.y0 < 0.1 else None
                f.reihe('r', max(2.7, f.y0 + 1.5), 1.0, 1.1, schritt=2.4, cols=2, rows=(0.5,), rahmen=0x3f4244, gewaende=(0xd8d4c8, 0.08, 0.03))
            f.band(0x8d857a, max(f.y0, -0.4), 0.4, 0.04)
            return
        f.mat = ZI
        wasser = f.richtung(-1, 0, 25)
        if wasser:  # Wasserradseite: Ziegel mit kleinem Bogenfenster
            f.offen('b', L * 0.55, 4.2, 0.6, 1.1, cols=2, rows=(0.5,), rahmen=0x5a3a30, t=0.25)
            return
        if f.y0 < 1 and L > 2.5:
            f.w.bar('stein#7d766a', 0, L, -0.4, 0.8, 0, 0.06)
            f.offen('r', L * (0.3 if f.n[1] > 0.7 else 0.7), 3.0, 0.85, 1.0, cols=2, rows=(0.5,), rahmen=0xe6e3d9, gewaende=(GR, 0.1, 0.05))
            fachwerk(f, 0.8, min(f.eck, 6.6), HO, 1.45, 0.5, True, 0.05)
            if f.top > f.eck + 1:
                f.danach.append(lambda: [f.w.bar(HO, L / 2 + e - 0.09, L / 2 + e + 0.09, 6.6, 8.6 - abs(e) * 0.75, 0, 0.05) for e in (-1.6, -0.55, 0.55, 1.6)])
    a.waende(regel)
    a.daecher(DA, 0.4, 0.3, trauf=0x5a4a3c)
    # Aufzugserker auf der Hofseite
    c, s = math.cos(math.radians(11)), math.sin(math.radians(11))
    w = Wand(b.on, (-10.2, 3.3), (-9.35, -1.0))
    w.bar(GR, 1.6, 3.0, 6.2, 8.0, -1.8, 0.1, back=True)
    w.poly(GR, [(1.6, 8.0), (3.0, 8.0), (2.3, 8.75)], 0.1)
    for e, (u0, y0, u1, y1) in ((-1, (1.35, 7.9, 2.3, 8.85)), (1, (2.3, 8.85, 3.25, 7.9))):
        b.on(DA).face([w.P(u0, y0, 0.45), w.P(u1, y1, 0.45), w.P(u1, y1, -2.4), w.P(u0, y0, -2.4)], w.V(e, 1, 0))
    w.bar(0x2f473e, 1.95, 2.65, 6.35, 7.8, 0.1, 0.15)
    # oberschlächtiges Wasserrad mit Schaufelkranz, Welle, Gerinne
    w = Wand(b.on, (-14.6, -4.9), (-15.9, 2.4))
    U, Y, R, T = 3.4, 1.75, 2.45, 1.0
    n = 24
    HZ = 0x5f4e3a
    for o in (0.55, 0.55 + T):
        for i in range(n):
            g0, g1 = TAU * i / n, TAU * (i + 1) / n
            q = [(U + r * math.cos(g), Y + r * math.sin(g)) for r, g in ((R - 0.34, g0), (R, g0), (R, g1), (R - 0.34, g1))]
            for e in (-1, 1):
                w.poly(HZ, q, o + 0.05 * e, e)
            w.on(HZ).face([w.P(*q[1], o - 0.05), w.P(*q[2], o - 0.05), w.P(*q[2], o + 0.05), w.P(*q[1], o + 0.05)], w.V(math.cos(g0), math.sin(g0), 0))
        for i in range(4):
            g = math.pi * i / 4 + 0.2
            w.on(HZ).tube([w.P(U - math.cos(g) * (R - 0.2), Y - math.sin(g) * (R - 0.2), o), w.P(U + math.cos(g) * (R - 0.2), Y + math.sin(g) * (R - 0.2), o)], 0.08, seg=4)
    for i in range(n):  # Schaufeln
        g = TAU * i / n
        p, q = (U + (R - 0.34) * math.cos(g), Y + (R - 0.34) * math.sin(g)), (U + R * math.cos(g + 0.16), Y + R * math.sin(g + 0.16))
        for e in (-1, 1):
            w.on(0x4e4030).face([w.P(*p, 0.55), w.P(*q, 0.55), w.P(*q, 0.55 + T), w.P(*p, 0.55 + T)], w.V(-math.sin(g) * e, math.cos(g) * e, 0))
    w.on(0x3f3a35).tube([w.P(U, Y, -0.1), w.P(U, Y, 2.3)], 0.16, seg=8)
    w.bar('stein#8d867a', U - 0.5, U + 0.5, -0.8, Y - 0.15, 1.9, 2.4)
    y = Y + R + 0.18  # Gerinne vom Bach zum Radscheitel
    for z0, z1 in ((-7.5, U + 0.2),):
        w.bar(0x7a6b52, z0, z1, y, y + 0.08, 0.6, 1.5, bottom=True, back=True)
        for o in (0.55, 1.5):
            w.bar(0x7a6b52, z0, z1, y, y + 0.45, o, o + 0.07, back=True)
        w.q(0x5f7470, z0, z1, y + 0.1, y + 0.11, 1.05)
        w.on('klar#8fa9a6').face([w.P(z0, y + 0.25, 0.62), w.P(z1, y + 0.25, 0.62), w.P(z1, y + 0.25, 1.5), w.P(z0, y + 0.25, 1.5)], (0, 1, 0))
        for u in (-6.8, -3.6, -0.4):
            for o in (0.5, 1.6):
                w.on(0x7a6b52).tube([w.P(u, -0.5, o), w.P(u, y, o)], 0.09, seg=4)
            w.bar(0x7a6b52, u - 0.08, u + 0.08, y - 0.18, y, 0.35, 1.75, back=True)
    for x, z, r in ((-7.9, 1.6, 0.62), (-6.6, 1.3, 0.75)):  # Mühlsteine am Hof
        for e in (1, -1):
            b.on('stein#8d867a').face([(x + r * math.cos(TAU * i / 18), r + r * math.sin(TAU * i / 18), z + 0.12 * e + 0.0) for i in range(18)], (0, 0, e))
        for i in range(18):
            g0, g1 = TAU * i / 18, TAU * (i + 1) / 18
            b.on('stein#8d867a').face([(x + r * math.cos(g0), r + r * math.sin(g0), z - 0.12), (x + r * math.cos(g1), r + r * math.sin(g1), z - 0.12), (x + r * math.cos(g1), r + r * math.sin(g1), z + 0.12), (x + r * math.cos(g0), r + r * math.sin(g0), z + 0.12)], (math.cos(g0), math.sin(g0), 0))
        b.on(DARK).face([(x + 0.1 * math.cos(TAU * i / 8), r + 0.1 * math.sin(TAU * i / 8), z + 0.13) for i in range(8)], (0, 0, 1))
    return a.fertig()


def wolfsburg():
    BA, ZI, HE, DA, TD = 'stein#75706a', 'klinker#7a6555', 'stein#9a9182', 'ziegel#5d5452', 'ziegel#74574c'
    a = Amt('Wolfsburg')
    b, k = a.b, a.koerper
    k(-4.7, 0.7, -11.6, -5.4, -0.3, 11.2, 4.6, art='zelt', marke='turm')
    scheune = a.haus[1]

    def regel(f):
        L = f.L
        if L < 0.8 or f.eck - f.y0 < 0.8:
            f.mat = BA
            return
        gw = dict(cols=2, rows=(0.5,), rahmen=0xe4e1d7, gewaende=(HE, 0.16, 0.05), t=0.25)
        if f.marke == 'turm':
            f.mat = BA
            f.quader(HE, 0.4, None, 0.5, (0.6, 0.35), 0.03)
            f.offen('r', L / 2, 8.8, 0.9, 1.3, **gw)
            f.offen('r', L / 2, 4.6, 0.8, 1.2, **gw)
        elif f.haus is scheune:
            unten, oben = f.geteilt(3.9)
            if unten:
                unten.mat = BA
            if oben:
                oben.mat = ZI
                if abs(f.n[0]) > 0.9 and L > 5:
                    oben.fries(ZI, 6.3, 0.55, 0.55, 0.12)
                    oben.band(ZI, 3.9, 0.15, 0.08)
                oben.giebel(ZI, 0.12, 0.3)
        else:
            f.mat = BA
            if f.side and L > 2.4:
                f.reihe('r', 1.1, 0.95, 1.5, schritt=2.8, **gw)
                f.reihe('r', 4.4, 0.85, 1.3, schritt=2.8, **gw) if f.eck > 6 else None
                if f.n[1] < -0.9 and f.haus is a.haus[2]:
                    f.offen('g', L * 0.2, 0.2, 2.4, 2.8, art='tor', tuer=0x4a3a2c, t=0.4)
            f.quader(HE, 0.2, None, 0.5, (0.55, 0.35), 0.03) if L > 3 else None
            f.giebel(HE, 0.1, 0.22)
    a.waende(regel)
    a.daecher(lambda d: 0x77787a if d.steil < 0.1 else TD if d.marke == 'turm' else DA, 0.3, 0.2, trauf=0x7d6a58, rand=HE, attika=0.3, flach=0x77787a)
    b.on(0x3d3f40).tube([(-2, 15.7, -8.5), (-2, 18.0, -8.5)], 0.04, seg=4)
    for e in (-1, 1):
        b.on(0x3d3f40).face([(-2, 17.2, -8.5), (-1.1, 17.3, -8.5), (-1.1, 17.7, -8.5), (-2, 17.8, -8.5)], (0, 0, e))
    b.quader('klinker#7a4f42', -9.4, -8.6, 9.5, 12.2, -8.7, -8.0)
    for x in (-10.2, -6.4, -2.7):  # Stützpfeiler der Gartenseite
        w = Wand(b.on, (x - 0.35, 0), (x + 0.35, 0))
        w.bar(BA, 0, 0.7, -0.3, 2.4, 0, 1.0, top=False)
        b.on(HE).face([w.P(0, 2.4, 1.0), w.P(0.7, 2.4, 1.0), w.P(0.7, 3.4, 0), w.P(0, 3.4, 0)], (0, 1, 1))
    return a.fertig()


if __name__ == '__main__':
    W.schreibe({'Josefkirche-Beuel': josef, 'Brueckenforum': brueckenforum, 'Kommende-Ramersdorf': kommende, 'Rheinwerk-1': rheinwerk1, 'Rohmuehle': rohmuehle, 'Rheinwerk-2': rheinwerk2,
                'Rheinwerk-3': rheinwerk3, 'Rhein-Palais': rheinpalais, 'Alte-Kirche-Oberkassel': altekirche, 'Grosse-Kirche-Oberkassel': grossekirche, 'Caecilienkirche': caecilia,
                'Stiftskirche-Vilich': vilich, 'Burg-Lede': burglede, 'Pantheon-Halle': pantheon, 'Brotfabrik': brotfabrik, 'Tapetenfabrik': tapetenfabrik, 'Telekom-Campus': campus,
                'Adelheidkirche': adelheid, 'Muehle-Holzlar': muehle, 'Wolfsburg': wolfsburg, 'Adelheidiskapelle': kapelle}, 'beuel.bin')
