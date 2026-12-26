"""Bonner Südstadt, Poppelsdorf und Venusberg aus dem Baukasten `bonn_amt.py` → `src/bonn/suedstadt.bin`. Aufruf:
blender -b --factory-startup -P scripts/blender/bonn_sued.py (Probe: NUR=<Modell,…> BONN_OUT=<Datei>)"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W
from autos import TAU, lerp
from bauwerk import DARK, G, GOLD, HALLE, WHITE, ZINC, Wand
from bonn_amt import KUPFER, SCHIEFER, Amt, Feld, fassade, kreis, kreuz, umriss
from bonn_kirchen import balustrade, fiale, helmkrone, portal, wimperg
from bonn_mitte import bandfenster


# ---------------------------------------------------------------- gemeinsame Teile

def freitreppe(w, u, br, y, n=5, mat='stein#8d8a83', tief=0.32):
    for i in range(n):
        w.bar(mat, u - br / 2 - 0.12 * (n - i), u + br / 2 + 0.12 * (n - i), -0.5, y * (i + 1) / n, 0, 0.6 + tief * (n - i), bottom=False)


def ringe(b, x, z, mat, pts, n=24):
    """Drehkörper mit glattem Rand (Rotunden, Kuppeln)"""
    b.dreh(mat, x, z, pts, n, False)


def rundwand(b, x, z, r, y0, y1, n, mat, je):
    """Runde Wand aus n Feldern; `je(w, i)` schmückt jedes Feld"""
    P = lambda i: (x + r * math.sin(TAU * i / n), z + r * math.cos(TAU * i / n))
    for i in range(n):
        w = Wand(b.on, P(i), P(i + 1))
        w.q(mat, 0, w.L, y0, y1)
        je(w, i)


def tuerme(a, ab, lmax=1.6, nah=5.0):
    """Runde Türme des amtlichen Modells: Mitte und Halbmesser aus den kurzen Wandstücken, die höher als `ab` reichen"""
    haufen = []
    for f in a.felder:
        if f.top > ab and f.L < lmax:
            h = next((h for h in haufen if math.dist(h[0], f.m) < nah), None)
            if h:
                h[1].append(f)
            else:
                haufen.append((f.m, [f]))
    out = []
    for _, fs in haufen:
        if len(fs) > 7:
            xs, zs = [f.m[0] for f in fs], [f.m[1] for f in fs]
            x, z = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2
            out.append((x, z, sum(math.dist((x, z), f.m) for f in fs) / len(fs), max(f.top for f in fs)))
    return out


# ---------------------------------------------------------------- St. Elisabeth

def elisabeth():
    PU, ST = 'stoff#e9e3d6', 'stein#a98e6d'
    a = Amt('Elisabethkirche')
    b, k = a.b, a.koerper
    a.leer()
    k(-7.7, 7.7, -11, 0, -0.4, 19, art='offen', marke='unten', side=1)
    T = [(-5.6, -0.15), (5.6, -0.15), (5.6, -10.85), (-5.6, -10.85)]
    a.ring(T, 19, 33, 'turm', 1, giebel={0: 44.6, 1: 44.2, 2: 44.6, 3: 44.2})
    M = [(0, 44.6, -0.15), (5.6, 44.2, -5.5), (0, 44.6, -10.85), (-5.6, 44.2, -5.5)]
    for i in range(4):  # Rautendach: vier Giebel, vier Rauten
        c = T[(i + 1) % 4]
        a.dachflaeche((c[0], 33, c[1]), M[(i + 1) % 4], (0, 56.4, -5.5), M[i])
    for s in (-1, 1):
        x0, x1 = sorted((s * 12.2, s * 7.7))
        k(x0, x1, -10.6, -0.8, -0.4, 10.6, 5.2, 'x', 'sattel', 'kapelle', ohne='r' if s < 0 else 'l')
        k(x0, x1, -35, -10.6, -0.4, 8.6, 3.2, 'r' if s < 0 else 'l', 'pult', 'seite', ohne='rv' if s < 0 else 'lv')
        k(*sorted((s * 14.2, s * 7.2)), -44.4, -33.6, -0.4, 18.4, 5.6, 'x', 'sattel', 'quer', ohne='r' if s < 0 else 'l')
        k(*sorted((s * 12, s * 7.2)), -52, -44.4, -0.4, 9, 3.0, 'r' if s < 0 else 'l', 'pult', 'seite', ohne='rv' if s < 0 else 'lv')
        a.vieleck(s * 6.6, -52.2, 1.9, 8, -0.4, 19.5, 5.2, 'eck')
        for z in (-1.5, -9.5):
            a.vieleck(s * 6.6, z, 1.45, 8, 19, 24, 3.4, 'eck')
    k(-7.2, 7.2, -52, -11, -0.4, 17.4, 6.4, 'z', 'sattel', 'schiff', ohne='v')
    a.vieleck(0, -39, 7.2, 8, 17.4, 27, 12.6, 'vierung')
    a.vieleck(0, -52, 7.0, 12, -0.4, 14.4, 5.6, 'apsis', wende=math.pi / 2, bis=6)
    k(14.2, 23.2, -47, -30.6, -0.4, 8.6, 4.2, 'z', 'walm', 'sakristei', ohne='l')

    def regel(f):
        f.mat = PU
        m, L = f.marke, f.L
        f.sockel('stein#7b7165', 1.1, 0.14)
        if m == 'unten':
            unten, oben = f.geteilt(5.6)
            unten.mat = ST
            unten.fugen('stein#8a7359', 0.6, 5.4, 0.6, stoss=1.3)
            oben.mat = PU
            if f.richtung(0, 1, 10):
                portal(unten, L / 2, 2.3, 3.4, ST, ST, 'b', giebel=0, y=0.9, stufen=6, tuer=0x6e2f20)
                wimperg(b, f.w, L / 2, 5.4, 5.6, 3.0, ST, ST, 0.3, 0.3, ST)
                oben.offen('k', L / 2, 9.3, 4.4, 0, art='blei', mass=ST, gewaende=(ST, 0.55, 0.22), t=0.6)
                for q in range(8):
                    g = TAU * q / 8
                    kreis(f.w, ST, L / 2 + math.cos(g) * 1.62, 11.5 + math.sin(g) * 1.62, 0.52, 0.14, 0.1)
            oben.quader(ST, 5.6, 17.6, 0.6, (2.3, 1.5), 0.05)
            oben.fries(ST, 18.2, 0.8, 0.8, 0.2)
            oben.profil(ST, 19.1, 0.7, 0.4)
        elif m == 'turm':
            f.quader(ST, 19.2, 32.4, 0.6, (1.3, 0.8), 0.06)
            for u in (L / 2 - 3.1, L / 2 - 1.05, L / 2 + 1.05, L / 2 + 3.1):
                f.lisene(ST, u, 0.35, 20, 26.6, 0.1)
            W.uhr(f.w, L / 2, 25.0, 0.95, 0.12, blatt=0xe9e3d6, zeiger=0xb8902f, rand=0xb8902f)
            f.offen('b', L / 2, 20.8, 0.7, 1.9, art='dunkel', gewaende=(ST, 0.18, 0.06))
            f.band(ST, 26.7, 0.4, 0.2)
            for i in range(5):
                u = L / 2 + (i - 2) * 1.95
                for e in (-0.34, 0.34):
                    f.offen('b', u + e, 27.7, 0.52, 2.5, art='lamellen', rahmen=0x3a3836, cols=1, gewaende=(ST, 0.14, 0.05), t=0.35)
            f.fries(ST, 32.0, 0.7, 0.7, 0.18)
            f.band(ST, 32.2, 0.7, 0.3)
            for u in (-1.15, 0, 1.15):
                f.offen('b', L / 2 + u, 35.4, 0.72, 3.3 if u else 4.4, art='lamellen', rahmen=0x3a3836, cols=1, gewaende=(ST, 0.2, 0.08), t=0.35)
            f.offen('k', L / 2, 40.8, 0.8, 0, art='dunkel', gewaende=(ST, 0.16, 0.06), t=0.2)
            f.giebel(ST, 0.24, 0.5, 0.1)
        elif m == 'kapelle':
            f.quader(ST, 1.1, 10, 0.6, (0.7, 0.4))
            if abs(f.n[0]) > 0.9:
                f.offen('k', L / 2, 7.6, 2.4, 0, art='blei', mass=ST, gewaende=(ST, 0.35, 0.1), t=0.35)
                f.reihe('b', 2.4, 1.0, 3.2, n=3, rand=1.4, art='blei', cols=1, mass=ST, gewaende=(ST, 0.22, 0.05), t=0.35)
                f.giebel(ST, 0.18, 0.35)
            elif f.n[1] > 0.9:
                f.offen('b', L / 2, 1.0, 1.4, 2.9, art='tuer', gewaende=(ST, 0.3, 0.1), tuer=0x6e2f20, stufen=4)
                f.offen('b', L / 2, 5.8, 1.1, 2.7, art='blei', cols=1, mass=ST, gewaende=(ST, 0.24, 0.05), t=0.35)
        elif m == 'seite':
            us = f.achsen(4.6, rand=0.6) if L > 8 else [L / 2]
            for u in us:
                for e in (-0.85, 0.85):
                    f.offen('b', u + e, 3.4, 1.05, 3.4, art='blei', cols=1, mass=ST, gewaende=(ST, 0.24, 0.05), t=0.35)
            for u in ([0.5] + [(p + q) / 2 for p, q in zip(us, us[1:])] + [L - 0.5]) if abs(f.n[0]) > 0.9 else ():
                f.strebe(ST, u, 8.0, 0.8, 0.8, stufen=1)
            f.profil(ST, f.eck, 0.4, 0.22) if abs(f.n[0]) > 0.9 else f.giebel(ST)
        elif m == 'schiff':
            if abs(f.n[0]) > 0.9:
                for u in f.achsen(3.05, rand=0.4):
                    x, _, z = f.w.P(u, 0)
                    if -32.6 < z:
                        f.offen('b', u, 13.0, 1.15, 2.9, art='blei', cols=1, mass=ST, gewaende=(ST, 0.26, 0.06), t=0.35)
                f.fries(ST, 17.2, 0.75, 0.7, 0.15)
        elif m == 'quer':
            f.quader(ST, 1.1, 18, 0.6, (0.9, 0.55))
            if abs(f.n[0]) > 0.9:
                for e in (-2.7, 0, 2.7):
                    f.offen('b', L / 2 + e, 6.4 if e else 6.4, 1.7, 5.6 if e else 7.0, art='blei', cols=2, mass=ST, gewaende=(ST, 0.34, 0.08), t=0.45)
                f.band(ST, 14.6, 0.4, 0.2)
                f.fries(ST, 14.6, 0.75, 0.6, 0.16)
                for i, h in enumerate((1.6, 2.4, 3.2, 2.4, 1.6)):
                    f.offen('b', L / 2 + (i - 2) * 1.3, 15.8, 0.75, h, art='blind', rahmen=0xd9d1c0, gewaende=(ST, 0.16, 0.05), t=0.18)
                f.giebel(ST, 0.22, 0.45)
                f.offen('b', L / 2, 0.6, 1.7, 3.6, art='tuer', gewaende=(ST, 0.4, 0.12), tuer=0x6e2f20, stufen=3)
            else:
                f.offen('b', L / 2, 13.2, 1.2, 3.0, art='blei', cols=1, mass=ST, gewaende=(ST, 0.24, 0.05), t=0.35)
                f.profil(ST, 18.4, 0.5, 0.3)
        elif m == 'eck':
            f.lisene(ST, 0.0, 0.3, f.y0, f.top, 0.06)
            f.offen('b', L / 2, f.top - 3.6, 0.42, 2.3, art='dunkel', gewaende=(ST, 0.13, 0.05), t=0.25)
            f.profil(ST, f.top, 0.5, 0.25)
        elif m == 'vierung':
            f.offen('k', L / 2, 18.7, 1.9, 0, art='blei', mass=ST, gewaende=(ST, 0.34, 0.1), t=0.35)
            for i in range(4):
                f.offen('b', L / 2 + (i - 1.5) * 1.05, 23.0, 0.62, 2.2, art='dunkel', gewaende=(ST, 0.16, 0.06), t=0.3)
            f.band(ST, 22.2, 0.35, 0.18)
            f.lisene(ST, 0.1, 0.6, 17.4, 26.4, 0.1)
            f.lisene(ST, L - 0.1, 0.6, 17.4, 26.4, 0.1)
            f.profil(ST, 27, 0.6, 0.4)
        elif m == 'apsis':
            f.offen('b', L / 2, 5.4, 1.4, 4.6, art='blei', cols=1, mass=ST, gewaende=(ST, 0.3, 0.06), t=0.35)
            f.lisene(ST, 0.05, 0.5, -0.4, 12.6, 0.2)
            f.fries(ST, 14.0, 0.7, 0.6, 0.18)
            f.profil(ST, 14.4, 0.4, 0.3)
        elif m == 'sakristei':
            f.reihe('b', 1.6, 1.0, 2.2, schritt=2.6, art='blei', cols=1, mass=ST, gewaende=(ST, 0.22, 0.05), t=0.3)
            f.reihe('r', 5.4, 0.9, 1.5, schritt=2.6, cols=2, gewaende=(ST, 0.18, 0.05))
            f.profil(ST, 8.6, 0.4, 0.25)
    a.waende(regel)
    a.daecher(SCHIEFER, 0.35, 0.12, trauf=0x6f675b, rand=ST)
    kreuz(b, 0, 56.2, -5.5, 4.2, 0x3a3b3a, hahn=True)
    kreuz(b, 0, 39.4, -39, 2.4, KUPFER)
    for s in (-1, 1):
        for z in (-1.5, -9.5):
            kreuz(b, s * 6.6, 27.2, z, 0.9)
        kreuz(b, s * 6.6, 24.6, -52.2, 1.1)
        for z in (-17, -25):
            fiale(b, ST, s * 11.6, z, 8.4, 0.3, 1.8)
    return a.fertig()


# ---------------------------------------------------------------- Lutherkirche

def luther():
    ST, DU, GR = 'stein#b3a27c', 'stein#95866a', 'blech#6fa892'
    a = Amt('Lutherkirche')
    b, k = a.b, a.koerper
    a.leer()
    T = (-12.1, -6.3, -7.0, -0.8)
    k(T[0], T[1], T[2], T[3], -0.5, 27.6, art='offen', marke='turm', side=1)
    k(-7.8, 7.8, -26, -0.5, -0.5, 8.6, 8.6, 'z', 'sattel', 'schiff', ohne='v')
    k(-4.7, 4.7, -34.2, -26, -0.5, 10.6, 5.6, 'z', 'sattel', 'chor', ohne='v')
    k(-8.7, -4.7, -31.3, -26, -0.5, 6.6, 1.6, 'r', 'pult', 'neben', ohne='vr')
    k(4.7, 10, -31.3, -26, -0.5, 4.8, 2.4, 'l', 'pult', 'neben', ohne='vl')
    k(6.2, 9.2, -7.5, -0.7, -0.5, 5.4, 1.4, 'l', 'pult', 'neben', ohne='l')

    def regel(f):
        f.mat, L, m = ST, f.L, f.marke
        f.sockel(DU, 1.0, 0.14)
        if m == 'turm':
            f.quader(DU, 1.0, 27, 0.55, (0.9, 0.55), 0.045)
            f.fugen(DU, 1.6, 26.4, 0.55)
            for i in (-1, 0, 1):
                f.offen('r', L / 2 + i * 0.95, 11.4, 0.5, 1.7, art='dunkel', gewaende=(DU, 0.14, 0.05), t=0.3)
            f.offen('b', L / 2, 18.2, 1.5, 5.4, art='lamellen', rahmen=0x4b473f, cols=1, gewaende=(DU, 0.34, 0.1), bank=DU, t=0.4)
            f.offen('b', L / 2, 0.5, 1.1, 2.7, art='tuer', gewaende=(DU, 0.25, 0.1)) if f.n[1] > 0.9 else None
            f.band(DU, 9.9, 0.3, 0.16)
            f.zahn(DU, 27.0, 0.5, 0.35, 0.25)
            f.profil(DU, 27.7, 0.7, 0.55)
        elif m == 'schiff':
            for u in f.achsen(4.2, rand=1.0):
                for e in (-1.0, 0, 1.0):
                    f.offen('b', u + e, 3.0, 0.8, 3.6 if e else 4.3, art='blei', cols=1, mass=ST, gewaende=(DU, 0.18, 0.05), t=0.35)
            for u in f.achsen(4.2, rand=1.0)[1:]:
                f.strebe(ST, u - 2.1, 7.4, 0.8, 0.8, DU, 2)
            f.profil(DU, 8.6, 0.45, 0.3)
        elif m == 'chor':
            f.reihe('b', 4.2, 1.1, 5.0, n=3 if L > 8.5 else 2, art='blei', cols=1, mass=ST, gewaende=(DU, 0.22, 0.05), t=0.35)
            f.giebel(DU) if f.n[1] < -0.9 else f.profil(DU, 10.6, 0.4, 0.28)
        else:
            f.reihe('r', 1.4, 0.8, 1.7, schritt=1.7, cols=2, gewaende=(DU, 0.2, 0.05), t=0.25)
            f.giebel(DU, 0.12, 0.2) if abs(f.n[1]) > 0.9 else f.profil(DU, f.eck, 0.35, 0.2)
    a.waende(regel)
    a.daecher(SCHIEFER, 0.3, 0.1, trauf=0x6f675b, rand=DU)
    # geschweifter Giebel der Schauseite
    zug = [(6.35, -0.5), (6.35, 9.4), (6.0, 9.9), (6.0, 10.6), (5.0, 12.2), (3.9, 13.0), (3.9, 13.6), (3.1, 13.7), (2.9, 15.0), (2.2, 15.9), (1.7, 16.1), (1.5, 17.0), (0.75, 17.9)]
    p = [(6.35 + x, y) for x, y in zug] + [(6.35 - x, y) for x, y in zug[::-1]]
    f = Feld(a, 0, a.haus[0], {'side': 1, 'at': (-6.3, 0.05), 'd': (1, 0)}, p)
    f.mat, M = ST, 6.35
    f.fugen(DU, 0.6, 17, 0.55)
    f.sockel(DU, 1.0, 0.14)
    f.offen('b', M, 0.7, 1.9, 3.4, art='tuer', t=0.6, gewaende=(DU, 0.35, 0.16, 'offen'), tuer=0x26241f)
    for i, (u, h) in enumerate(((-2.1, 2.6), (-1.05, 3.5), (0, 3.9), (1.05, 3.5), (2.1, 2.6))):
        f.offen('b', M + u, 7.0, 0.86, h, art='blei', cols=1, mass=0xc9cdd0, gewaende=(DU, 0.1, 0.06), t=0.35)
    for e in (-1, 1):
        f.offen('r', M + e * 4.2, 2.0, 1.3, 1.3, cols=2, rows=(), gewaende=(DU, 0.2, 0.1), sturz=(DU, 'giebel'), t=0.25)
        f.offen('r', M + e * 0.7, 14.3, 0.6, 1.0, art='dunkel', gewaende=(DU, 0.12, 0.05), t=0.2)
    f.fertig()
    v = f.w
    W.bogenband(v, DU, M, 8.4, 3.1, 3.5, 0.2, 16)
    for y, h in ((13.4, 3.9), (9.6, 6.2)):
        for q, r in ((M - h - 0.15, M - h + 1.6), (M + h - 1.6, M + h + 0.15)) if y < 10 else ((M - h, M + h),):
            v.bar(DU, q, r, y, y + 0.3, 0, 0.28)
    for e in (-1, 1):
        z = [(M + e * x, y) for x, y in zug[3:]]
        for (x, y), (x2, y2) in zip(z, z[1:]):
            b.on(DU).face([v.P(x, y, 0.16), v.P(x2, y2, 0.16), v.P(x2, y2, -0.5), v.P(x, y, -0.5)], (e, 1, 0))
            v.poly(DU, [(x, y), (x2, y2), (x2 - e * 0.28, y2 - 0.12), (x - e * 0.28, y - 0.12)], 0.16)
        v.bar(DU, M + e * 1.5 - 0.3, M + e * 1.5 + 0.3, -0.2, 4.6, 0, 0.5)
        b.on(DU).ellipsoid(v.P(M + e * 6.0, 10.6, -0.1), (0.42, 0.55, 0.42), 8, 6)
    b.on(ST).face([v.P(x, y, -0.5) for x, y in p[1:-1]], (0, 0, -1))
    v.bar(DU, M - 2.1, M + 2.1, 4.6, 5.3, 0, 0.6)
    v.poly(DU, [(M - 1.9, 5.3), (M + 1.9, 5.3), (M, 6.7)], 0.4)
    freitreppe(v, M, 3.0, 0.7, 4)
    kreuz(b, *v.P(M, 17.8, -0.2), 2.4, DU, DU)
    # Turmhaube: vier Uhrgiebel, Kupferglocke, Laterne, Spitze
    cx, cz = (T[0] + T[1]) / 2, (T[2] + T[3]) / 2
    for w in b.haus(5.8, 6.2, cx, cz, 0):
        W.uhr(w, w.L / 2, 29.7, 1.15, 0.14, blatt=0x24463a, zeiger=0xd9b64a, rand=0xd9b64a)
        pf = [(0.7, 27.7), (w.L - 0.7, 27.7), (w.L - 0.9, 29.4), (w.L / 2 + 1.5, 30.9), (w.L / 2 + 0.6, 32.0), (w.L / 2 - 0.6, 32.0), (w.L / 2 - 1.5, 30.9), (0.9, 29.4)]
        w.poly(ST, pf, 0.06)
        w.poly(DU, [(w.L / 2 - 0.9, 31.9), (w.L / 2 + 0.9, 31.9), (w.L / 2, 32.8)], 0.16)
        for p0, p1 in zip(pf[2:], pf[3:]):
            b.on(DU).face([w.P(*p0, 0.12), w.P(*p1, 0.12), w.P(*p1, -1.6), w.P(*p0, -1.6)], w.V(0, 1, 0))
    for ex in (T[0] + 0.45, T[1] - 0.45):
        for ez in (T[2] + 0.45, T[3] - 0.45):
            fiale(b, DU, ex, ez, 27.7, 0.32, 3.0)
    b.dreh(GR, cx, cz, [(3.6, 27.9), (3.3, 30.4), (2.6, 32.0), (1.6, 33.0), (1.35, 33.6), (1.55, 33.8), (1.55, 34.0), (1.1, 34.05)], 8, False)
    for q in range(8):
        g = TAU * (q + 0.5) / 8
        b.on(GR).tube([(cx + math.cos(g) * 1.05, 34.0, cz + math.sin(g) * 1.05), (cx + math.cos(g) * 1.05, 36.2, cz + math.sin(g) * 1.05)], 0.11, seg=5, caps=False)
    b.dreh(0x2a2d2b, cx, cz, [(0.75, 34), (0.75, 36.2)], 8, False)
    b.dreh(GR, cx, cz, [(1.5, 36.1), (1.5, 36.3), (1.0, 37.2), (0.45, 38.2), (0.3, 39.6), (0.04, 44.5)], 8, False)
    kreuz(b, cx, 44.3, cz, 1.7)
    return a.fertig()


# ---------------------------------------------------------------- Alte Sternwarte und Volkssternwarte

def drehkuppel(b, x, z, r, y, h, weiss=0xe6e8e6, breit=1.22):
    """Weißer Zylinder mit ausladendem Rand und flachem Kegel (Drehkuppeln der Sternwarte)"""
    rundwand(b, x, z, r, y, y + h, 16, weiss, lambda w, i: (w.bar(0xc9cecc, -0.02, 0.05, y, y + h, 0, 0.03, ends=False, top=False, bottom=False), w.q(DARK, w.L * 0.2, w.L * 0.8, y + h * 0.35, y + h * 0.72, 0.012) if i % 4 == 1 and r > 3 else None))
    ringe(b, x, z, weiss, [(r, y + h), (r * breit, y + h + r * 0.24), (r * breit, y + h + r * 0.3), (r * 0.9, y + h + r * 0.42), (0.05, y + h + r * 0.62)], 16)
    ringe(b, x, z, 0xaeb6b4, [(r * 1.1, y - 0.12), (r * 1.1, y + 0.12), (r, y + 0.13)], 16)


def sternwarte():
    ZI, HE = 'klinker#7d6153', 'stein#cfc3a8'
    a = Amt('Sternwarte')
    b = a.b
    rund = [t for t in tuerme(a, 12.5) if t[2] < 4]

    def regel(f):
        f.mat = ZI
        turm = next((t for t in rund if math.dist(f.m, t[:2]) < t[2] + 0.5 and f.L < 1.6), None)
        if turm:
            f.poly = [(u, min(y, 11.6)) for u, y in f.poly]
            f.top = max(p[1] for p in f.poly)
            f.eck = min(f.eck, 11.6)
            if f.top - f.y0 < 0.1:
                f.mat = None
                return
            f.band(HE, 7.9, 0.2, 0.1) if f.y0 < 7 else None
            f.band(HE, f.top - 0.3, 0.3, 0.14)
            return
        f.sockel('stein#6c625a', 0.9, 0.08)
        f.band(HE, 0.95, 0.12, 0.09) if f.y0 < 0.5 else None
        if f.top > 13:  # Hauptbau
            if f.L > 3 and f.y0 < 1:
                if f.richtung(0, 1):
                    us = [2.1, 6.0, -6.0, -2.1] if f.L > 15 else f.achsen(4.4, rand=0.3)
                    if f.L < 5:
                        f.offen('r', f.L / 2, 1.4, 1.5, 3.4, art='tuer', gewaende=(0x4f4b46, 0.35, 0.16), tuer=0x2c3a37, stufen=0)
                        freitreppe(f.w, f.L / 2, 1.9, 1.4, 7, 'stein#6c625a')
                        f.offen('r', f.L / 2, 8.6, 1.3, 2.5, cols=2, rows=(0.33, 0.66), bank=HE)
                    else:
                        for y, h in ((2.4, 3.2), (8.6, 2.5)):
                            f.reihe('r', y, 1.3, h, us=us, cols=2, rows=(0.33, 0.66), bank=HE)
                else:
                    for y, h in ((2.4, 3.2), (8.6, 2.5)):
                        f.reihe('r', y, 1.3, h, schritt=3.4, cols=2, rows=(0.33, 0.66), bank=HE)
            f.band(HE, 7.1, 0.3, 0.1)
            f.zahn(HE, 7.1, 0.4, 0.18, 0.08)
            f.zahn(HE, f.eck - 0.35, 0.5, 0.5, 0.3)
            f.band(0xe8e6de, f.eck - 0.35, 0.35, 0.55)
            return
        if f.L > 2 and f.y0 < 1:  # niedrige Flügel
            for y, h in ((1.6, 1.8), (4.6, 1.8)):
                f.reihe('r', y, 1.35, h, schritt=2.9, cols=2, rows=(0.5,), bank=HE)
            f.zahn(HE, f.eck - 0.2, 0.45, 0.3, 0.14)
            f.band(HE, f.eck - 0.2, 0.2, 0.2)
        else:
            f.band(HE, f.eck - 0.2, 0.2, 0.14)
    a.waende(regel)
    oben = lambda d: not any(math.dist((d.m[0], d.m[2]), t[:2]) < t[2] + 0.4 and d.m[1] > 11 for t in rund) and not d.y0 > 14.95
    a.daecher(lambda d: 0x6e7376 if d.m[1] < 12.5 else 'blech#7c8286', 0.75, 0.75, trauf=0xe8e6de, nur=oben, rand=HE, attika=0.35)
    for x, z, r, _ in rund:
        drehkuppel(b, x, z, r - 0.05, 11.6, 3.0)
    drehkuppel(b, 0.3, -7.6, 4.0, 14.8, 4.6)
    ringe(b, 0.3, -7.6, 0x9aa09e, [(5.2, 14.2), (5.2, 14.9), (3.9, 14.92)], 24)
    for i in range(24):  # Umgang mit Geländer
        g, q = TAU * i / 24, TAU * (i + 1) / 24
        p, r = [(0.3 + math.sin(v) * 5.1, -7.6 + math.cos(v) * 5.1) for v in (g, q)]
        b.on(0x5c6463).tube([(p[0], 14.9, p[1]), (p[0], 15.9, p[1])], 0.025, seg=4, caps=False)
        for y in (15.4, 15.9):
            b.on(0x5c6463).tube([(p[0], y, p[1]), (r[0], y, r[1])], 0.022, seg=4, caps=False)
    return a.fertig()


def volkssternwarte():
    a = Amt('Volkssternwarte')
    b, WE = a.b, 'stoff#dcdcd6'
    a.leer()
    a.koerper(-2.1, 2.1, -5, 0, -0.4, 4.6, art='flach', marke='bau', side=1)

    def regel(f):
        f.mat = WE
        if f.n[1] > 0.9:
            f.offen('r', f.L / 2, 0.1, 1.1, 2.3, art='tuer', tuer=0x4d5a5c)
            f.offen('r', f.L / 2, 3.0, 2.4, 0.8, cols=3, rows=())
    a.waende(regel)
    a.daecher(0x777a7a, rand=ZINC, attika=0.3)
    x, z, r = 0, -8.6, 4.8
    rundwand(b, x, z, r, -0.4, 5.2, 24, WE, lambda w, i: w.poly(G, [(w.L * 0.25, 2.2), (w.L * 0.75, 2.2), (w.L * 0.75, 3.3), (w.L * 0.25, 3.3)], 0.015) if i % 4 == 2 else None)
    ringe(b, x, z, 0x9aa2a4, [(r, 5.2), (r + 0.2, 5.25), (r + 0.2, 5.6), (r - 0.1, 5.62)], 24)
    kup = [(r * math.cos(g), 5.6 + r * math.sin(g) * 1.12) for g in [math.pi / 2 * i / 8 for i in range(8)]] + [(0.05, 5.6 + r * 1.12)]
    ringe(b, x, z, 'blech#c3c9cb', kup, 24)
    for e in (-0.55, 0.55):  # Spalt der Kuppel
        b.on(0x6d7577).tube([(x + e, 5.6 + r * 1.12 * math.sin(g) + 0.06, z + (r + 0.05) * math.cos(g)) for g in [0.05 + math.pi / 2 * i / 9 for i in range(10)]], 0.07, seg=4)
    return a.fertig()


# ---------------------------------------------------------------- Akademisches Kunstmuseum

def kunstmuseum():
    PU, ST = 'stoff#e2cf96', 'stein#d9c9a0'
    a = Amt('Kunstmuseum-Hofgarten')
    b = a.b
    X, Z = -7.7, -11.2
    b.pf = []

    def regel(f):
        f.mat = PU
        vorn = f.h == 0 and f.m[1] > -21.8 and f.y0 < 1
        f.sockel(ST, 1.7 if vorn else 1.0, 0.1)
        loggia = vorn and 10 < f.L < 11 and f.n[1] > 0.9
        if loggia:
            f.reihe('r', 1.8, 1.25, 4.0, n=5, rand=0.4, art='glastuer', rahmen=0x3b4a46, t=1.2, laib=ST)
            f.profil(ST, f.eck, 0.9, 0.4)
            f.danach.append(lambda: W.schrift_wand(f.w, 'AKADEMISCHES KUNSTMUSEUM'))
        elif vorn and f.L > 7 and abs(f.n[0]) > 0.9:
            f.reihe('r', 2.5, 1.6, 2.9, schritt=2.3, rand=0.8, cols=2, rows=(0.5,), rahmen=0x3d4442, gewaende=(ST, 0.16, 0.05), t=0.3)
            f.reihe('r', 0.35, 1.1, 0.9, schritt=2.3, rand=0.8, cols=2, rows=(), rahmen=0x3d4442, t=0.25)
            f.profil(ST, f.eck, 0.7, 0.4)
            f.band(ST, 1.7, 0.2, 0.12)
        elif vorn and f.L > 2.8 and f.n[1] > 0.9:
            for u in f.achsen(1.15, rand=0.1):
                f.offen('r', u, 2.5, 0.75, 2.9, cols=1, rows=(0.5,), rahmen=0x3d4442, gewaende=(ST, 0.12, 0.05), t=0.3)
            f.band(ST, 6.1, 0.7, 0.18)
            f.giebel(ST, 0.35, 0.3)
        elif f.L > 3 and f.side and f.y0 < 1:
            f.reihe('r', 2.4, 1.3, 2.6, schritt=2.8, cols=2, rows=(0.5,), rahmen=0x3d4442, gewaende=(ST, 0.16, 0.05), t=0.25)
            if f.eck > 8.9:
                f.reihe('r', 6.3, 1.2, 1.5, schritt=2.8, cols=2, rows=(), rahmen=0x3d4442, gewaende=(ST, 0.14, 0.05))
            f.profil(ST, f.eck, 0.5, 0.3)
            f.giebel(ST, 0.25, 0.25)
        else:
            f.band(ST, f.eck - 0.35, 0.35, 0.2) if f.y0 < 6.8 else None
    W.schrift_wand = lambda w, t: schrift_an(w, t, w.L / 2, 6.02, 0.42)
    a.waende(regel)
    a.daecher(lambda d: 'blech#7f8d88' if d.steil > 0.05 else 0x8a8f8e, 0.35, 0.25, trauf=ST, rand=ST, attika=0.25)
    # Rotunde: Pfeilerkranz mit Fenstern, Gesims, flacher Kegel
    r = 5.7

    def feld(w, i):
        w.q(0x2b3436, 0.3, w.L - 0.3, 9.2, 12.6, 0.01)
        w.bar('stein#e2d4b0', -0.24, 0.24, 9.0, 12.7, 0, 0.28, top=False, bottom=False)
        w.bar(0x3d4442, w.L / 2 - 0.04, w.L / 2 + 0.04, 9.2, 12.6, 0, 0.05, ends=False)
    rundwand(b, X, Z, r, 7.4, 13.6, 20, PU, feld)
    ringe(b, X, Z, ST, [(r + 0.3, 12.7), (r + 0.3, 13.2), (r + 0.75, 13.5), (r + 0.75, 13.75), (r + 0.4, 13.8)], 40)
    ringe(b, X, Z, 'blech#7a8a86', [(r + 0.72, 13.77), (0.6, 15.3)], 40)
    ringe(b, X, Z, 'blech#7a8a86', [(0.6, 15.3), (0.5, 15.9), (0.04, 16.4)], 12)
    ringe(b, X, Z, ST, [(r + 0.6, 7.4), (r + 0.6, 9.0), (r, 9.02)], 40)
    # Treppen zur Loggia von beiden Seiten
    for i in range(9):
        for e in (-1, 1):
            x0, x1 = sorted((X + e * (2.0 + 0.36 * i), X + e * (2.0 + 0.36 * (i + 1))))
            b.quader(ST, x0, x1, -0.4, 1.7 - 0.19 * i, -0.3, 1.8)
    b.quader(ST, X - 2.0, X + 2.0, -0.4, 1.7, -1.8, 1.8)
    b.quader(ST, X - 5.3, X + 5.3, -0.4, 1.7, -1.8, -0.3)
    for e in (-1, 1):
        b.on(0x2c302f).tube([(X + e * 2.0, 2.65, 1.75), (X + e * 5.2, 1.0, 1.75)], 0.03, seg=5)
        b.dreh('stein#8b8674', X + e * 6.4, 1.6, [(0.55, -0.4), (0.55, 1.3), (0.65, 1.32), (0.65, 1.5), (0.2, 1.52)], 4, True)
        b.on('blech#4c5a50').ellipsoid((X + e * 6.4, 2.6, 1.6), (0.32, 1.1, 0.3), 8, 6)
    b.on(0x2c302f).tube([(X - 2.0, 2.65, 1.75), (X + 2.0, 2.65, 1.75)], 0.03, seg=5)
    return a.fertig()


def schrift_an(w, text, u, y, hoch, mat=0x2f3230, dick=0.15, o=0.05):
    from bauwerk import schrift
    schrift(w.on, mat, text, lambda x, v, t=0.0: w.P(u + x, y + v, o + t), w.V(0, 0, 1), hoch, dick)


# ---------------------------------------------------------------- Universitätsbibliothek, Juridicum

def unibibliothek():
    WE, BE = 'stoff#e4e4de', 'stein#7d7a72'
    a = Amt('Unibibliothek')
    b, k = a.b, a.koerper
    a.leer()
    k(-29, 29, -15.8, 0, 4.6, 16.3, art='flach', marke='kopf', side=1)
    k(-24, 26, -13.6, -3.4, -0.4, 4.6, art='offen', marke='unten', side=1, ohne='h')
    k(-23.6, 23.6, -40, -15.8, -0.4, 9.4, art='offen', marke='halle', ohne='v')
    k(-23.6, 23.6, -71.5, -40, -0.4, 9.7, art='offen', marke='block', ohne='v')
    a.ring([(9.3, -39.9), (-2.7, -39.9), (-2.7, -55.7), (9.3, -55.7)], 4, 9.7, 'atrium')

    def regel(f):
        f.mat, L, m = WE, f.L, f.marke
        if m == 'kopf':
            if abs(f.n[1]) > 0.9:
                f.offen('r', L / 2, 5.5, L - 1.6, 3.6, cols=36, rows=(0.3, 0.42), rahmen=0xd6d9d6, glas='spiegel#4e5b60', t=0.35)
                if f.n[1] < 0:
                    f.offen('r', L / 2, 11.2, L - 1.6, 3.2, cols=36, rows=(0.4,), rahmen=0xd6d9d6, t=0.3)
            else:
                for y in (5.6, 10.6):
                    f.offen('r', L / 2, y, L - 2.0, 4.2, cols=9, rows=(0.3,), rahmen=0xd6d9d6, glas='spiegel#4e5b60', t=0.6)
            f.band(0xc9ccc8, 16.0, 0.3, 0.06)
        elif m == 'unten':
            f.mat = BE
            f.offen('r', L / 2, 0.1, L - 1.0, 4.2, cols=max(3, round(L / 1.6)), rows=(0.6,), rahmen=0x55595a, glas=HALLE, t=0.12) if abs(f.n[0]) > 0.9 else None
            if f.n[1] > 0.9:
                f.offen('r', 38, 0.1, 18, 4.1, cols=11, rows=(0.6,), rahmen=0x55595a, glas=HALLE, t=0.12)
                for i in range(12):
                    f.danach.append(lambda i=i: f.w.q('stein#6c6a63', 1 + 2.2 * i, 1.06 + 2.2 * i, 0, 4.5, 0.01))
        elif m == 'halle':
            bandfenster(f, 1.0, 3.0, 0.6, 1.5)
            f.band(0xb9bcb8, 9.0, 0.4, 0.1)
        elif m == 'block':
            f.offen('r', L / 2, 5.0, L - 1.2, 3.6, cols=round(L / 1.6), rows=(0.35,), rahmen=0xd6d9d6, t=0.3)
            f.offen('r', L / 2, 0.8, L - 1.2, 2.6, cols=round(L / 1.6), rows=(), rahmen=0x8a8f8d, t=0.5)
            f.band(0xb9bcb8, 9.35, 0.35, 0.08)
        else:
            f.offen('r', L / 2, 4.8, L - 0.8, 4.0, cols=round(L / 1.6), rows=(0.5,), rahmen=0xd6d9d6, t=0.1)
    a.waende(regel)
    a.daecher(0x85898a, rand=0xcfd1cc, attika=0.35)
    b.quader(0xcfd1cc, -29, 29, 4.55, 4.62, -15.8, 0, True)
    b.on('stein#b9b8b2').face([(-29, 4.59, 0), (29, 4.59, 0), (29, 4.59, -15.8), (-29, 4.59, -15.8)], (0, -1, 0))
    for i in range(9):  # Stützen unter dem auskragenden Obergeschoss
        for z in (-1.4, -14.4):
            b.quader('stein#a8a69e', -26 + 6.5 * i - 0.25, -26 + 6.5 * i + 0.25, -0.4, 4.6, z - 0.25, z + 0.25)
    # Dach des Lesesaals mit Reihen von Oberlichtern, Innenhof
    b.on(0x85898a).face([(-23.6, 9.4, -15.8), (23.6, 9.4, -15.8), (23.6, 9.4, -40), (-23.6, 9.4, -40)], (0, 1, 0))
    for i in range(13):
        for z in (-19.5, -35.5):
            b.quader(0xd6d9d6, -21.6 + 3.6 * i - 0.8, -21.6 + 3.6 * i + 0.8, 9.4, 9.9, z - 0.8, z + 0.8)
            b.on(G).face([(-21.6 + 3.6 * i + s * 0.68, 9.93, z + t * 0.68) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (0, 1, 0))
    for x0, x1, z0, z1 in ((-23.6, -2.7, -71.5, -40), (9.3, 23.6, -71.5, -40), (-2.7, 9.3, -71.5, -55.7)):
        b.on(0x85898a).face([(x0, 9.7, z1), (x1, 9.7, z1), (x1, 9.7, z0), (x0, 9.7, z0)], (0, 1, 0))
    b.on(0x6f7a5a).face([(-2.7, 4, -39.9), (9.3, 4, -39.9), (9.3, 4, -55.7), (-2.7, 4, -55.7)], (0, 1, 0))
    b.quader(0xdcdcd6, -16, -11, 16.3, 18.3, -12, -8)
    b.quader(0xdcdcd6, 12, 22, 16.3, 17.3, -11.5, -8.5)
    for x in (-24, -8, 5):
        b.klima(x, -26, 9.4, 2.4, 1.6, 1.2)
    return a.fertig()


def opart(w, u0, u1, y0, y1, zell=1.6):
    """Schwarz-weißes Rasterbild aus Streifen und ineinanderliegenden Quadraten (eigenes Muster nach der allgemeinen Form)"""
    nx, ny = round((u1 - u0) / zell), max(1, round((y1 - y0) / zell))
    dx, dy = (u1 - u0) / nx, (y1 - y0) / ny
    w.q(0xeeeeea, u0, u1, y0, y1, 0.05)
    S = 0x15161a
    for i in range(nx):
        for j in range(ny):
            a, c, art = u0 + dx * i, y0 + dy * j, (i * 7 + j * 11 + (i // 3) * 5 + (i * j) % 4) % 6
            if art == 0:
                for q in (0.0, 0.24):
                    for x0, x1, v0, v1 in ((q, 1 - q, q, q + 0.12), (q, 1 - q, 0.88 - q, 1 - q), (q, q + 0.12, q, 1 - q), (0.88 - q, 1 - q, q, 1 - q)):
                        w.q(S, a + dx * x0, a + dx * x1, c + dy * v0, c + dy * v1, 0.06)
                w.q(S, a + dx * 0.44, a + dx * 0.56, c + dy * 0.44, c + dy * 0.56, 0.06)
            else:
                n = 4 if art % 3 else 3
                for q in range(n):
                    if art % 2:
                        w.q(S, a, a + dx, c + dy * q / n, c + dy * (q + 0.5) / n, 0.06)
                    else:
                        w.q(S, a + dx * q / n, a + dx * (q + 0.5) / n, c, c + dy, 0.06)


def juridicum():
    BE, HE = 'stein#8f8268', 'stein#a59a82'
    a = Amt('Juridicum')
    b = a.b

    def regel(f):
        f.mat = BE
        if f.h == 1:  # Bürohaus mit quadratischem Grundriss
            if f.L > 4 and f.y0 < 7:
                for i in range(5):
                    bandfenster(f, max(1.8, f.y0 + 0.5) + 0.2 if i == 0 else 1.9 + 3.6 * i, 1.7, 0.7, 1.4, rahmen=0x4b4d4c)
                for i in range(6):
                    f.band(HE, min(19.6, 0.9 + 3.6 * i), 0.8, 0.12)
            return
        f.poly = [(u, min(y, 8.0)) for u, y in f.poly]
        f.top = max(p[1] for p in f.poly)
        f.eck = min(f.eck, 8.0)
        if f.top - f.y0 < 0.3 or f.L < 0.1:
            f.mat = None
            return
        if f.L > 3 and f.y0 < 1 and f.top > 6:
            for i in range(max(1, round(f.L / 7))):
                n = max(1, round(f.L / 7))
                u, br = f.L * (i + 0.5) / n, f.L / n - 1.0
                f.offen('r', u, 1.3, br, 2.2, cols=max(2, round(br / 1.4)), rows=(), rahmen=0x4a3f33, t=0.4)
            bandfenster(f, 4.9, 0.9, 0.4, 1.4, rahmen=0x4a3f33, t=0.4)
            f.band(HE, 3.9, 0.7, 0.35)
            f.band(HE, 6.1, 1.9, 0.5)
            for v in (6.6, 7.1, 7.6):
                f.band('stein#7a6f59', v, 0.06, 0.52)
    a.waende(regel)
    dach = 0x6d675c
    for s in a.haus[0]['solids']:
        W.deckel(b.on, dach, [tuple(p) for p in s['ring']], 7.95 if s['top'] < 9 else 7.97)
    a.daecher(dach, nur=lambda d: d.h == 1, rand=HE, attika=0.8, flach=dach)
    # Aufbau der Bibliothek mit den Rasterbildern an beiden Langseiten
    for i, w in enumerate(b.haus(14.6, 25.5, 33.4, 36.6, 7.95)):
        w.q(BE, 0, w.L, 0, 6.6)
        if w.L > 20:
            opart(w, 0.3, w.L - 0.3, 0.35, 6.15)
        w.bar(0x6a4a36, -0.1, w.L + 0.1, 6.3, 6.75, 0, 0.12)
    b.on(dach).face([(26.1, 14.6, 23.85), (40.7, 14.6, 23.85), (40.7, 14.6, 49.35), (26.1, 14.6, 49.35)], (0, 1, 0))
    # Sheddach aus grünlichem Glas über dem Lesesaal
    for i in range(8):
        z = -3.5 + 2.1 * i
        b.on('blech#8fc4b4').face([(20.5, 8, z), (44.5, 8, z), (44.5, 9.6, z + 1.5), (20.5, 9.6, z + 1.5)], (0, 1, -1))
        b.on(G).face([(20.5, 8, z + 2.1), (44.5, 8, z + 2.1), (44.5, 9.6, z + 1.5), (20.5, 9.6, z + 1.5)], (0, 0.6, 1))
        for x, e in ((20.5, -1), (44.5, 1)):
            b.on(HE).face([(x, 8, z), (x, 8, z + 2.1), (x, 9.6, z + 1.5)], (e, 0, 0))
    for i in range(3):
        b.klima(20 + 6 * i, 72, 7.95, 2.6, 1.7, 1.3)
    b.dreh(0xc9ccc8, 0, -9.8, [(2.6, 20.4), (2.6, 21.6), (0.1, 21.9)], 16, False)
    return a.fertig()


# ---------------------------------------------------------------- Gewächshäuser des Botanischen Gartens

def glashaus(b, x0, x1, z0, z1, traufe, first, quer=False, sockel=0.7, bar=0xdfe3e0, feld=1.4, ohne=''):
    """Gewächshaus mit Glaswänden, Sprossen und gläsernem Satteldach; `quer`: First entlang x"""
    B = b.on(bar)
    X, Z = (x0 + x1) / 2, (z0 + z1) / 2
    for name, w in zip('vrhl', (Wand(b.on, (x0, z1), (x1, z1)), Wand(b.on, (x1, z1), (x1, z0)), Wand(b.on, (x1, z0), (x0, z0)), Wand(b.on, (x0, z0), (x0, z1)))):
        if name in ohne:
            continue
        L, giebel = w.L, (name in 'lr') == quer
        w.bar('stein#9a978c', 0, L, -0.4, sockel, -0.15, 0.06)
        p = [(0, sockel), (L, sockel), (L, traufe)] + ([(L / 2, first)] if giebel else []) + [(0, traufe)]
        w.poly('klar#dcebe4', p, 0)
        n = max(2, round(L / feld))
        for i in range(n + 1):
            u = L * i / n
            h = traufe + (first - traufe) * (1 - abs(u - L / 2) / (L / 2)) if giebel else traufe
            w.bar(bar, max(0, u - 0.04), min(L, u + 0.04), sockel, h, 0, 0.05, ends=False, top=False, bottom=False)
        for y in (sockel + 0.04, (sockel + traufe) / 2, traufe):
            w.bar(bar, 0, L, y - 0.04, y + 0.04, 0, 0.06, ends=False)
    r = [((x0, z1), (x0, z0), (X, z0), (X, z1), -1), ((x1, z0), (x1, z1), (X, z1), (X, z0), 1)] if not quer else [((x0, z1), (x1, z1), (x1, Z), (x0, Z), 1), ((x1, z0), (x0, z0), (x0, Z), (x1, Z), -1)]
    for a, c, d, e, s in r:
        q = [(a[0], traufe, a[1]), (c[0], traufe, c[1]), (d[0], first, d[1]), (e[0], first, e[1])]
        nn = (0, 1, s) if quer else (s, 1, 0)
        b.on('klar#dcebe4').face(q, nn)
        n = max(2, round(math.dist(a, c) / feld))
        for i in range(n + 1):
            t = i / n
            P, Q = [lerp(q[0][j], q[1][j], t) for j in range(3)], [lerp(q[3][j], q[2][j], t) for j in range(3)]
            B.tube([(P[0], P[1] + 0.03, P[2]), (Q[0], Q[1] + 0.03, Q[2])], 0.035, seg=4, caps=False)
        for t in (0.0, 0.5):
            P, Q = [lerp(q[0][j], q[3][j], t) for j in range(3)], [lerp(q[1][j], q[2][j], t) for j in range(3)]
            B.tube([(P[0], P[1] + 0.03, P[2]), (Q[0], Q[1] + 0.03, Q[2])], 0.03 if t else 0.07, seg=4, caps=False)
    f = ((X, z0), (X, z1)) if not quer else ((x0, Z), (x1, Z))
    B.tube([(p[0], first + 0.05, p[1]) for p in f], 0.09, seg=5)


def pflanzen(b, x0, x1, z0, z1, hoch, rnd, dicht=9.0):
    """Beete, Kübel und Palmen hinter dem Glas"""
    b.on('stein#8d887c').face([(x0, 0.03, z1), (x1, 0.03, z1), (x1, 0.03, z0), (x0, 0.03, z0)], (0, 1, 0))
    for _ in range(int((x1 - x0) * (z1 - z0) / dicht)):
        x, z, r = rnd.uniform(x0 + 1.1, x1 - 1.1), rnd.uniform(z0 + 1.1, z1 - 1.1), rnd.uniform(0.5, 1.05)
        if hoch > 7 and rnd.random() < 0.35:  # Palme
            h = rnd.uniform(4.0, hoch - 3.2)
            b.on(0x7a6148).tube([(x, 0, z), (x + 0.2, h, z)], 0.13, seg=5, caps=False)
            for i in range(8):
                g = TAU * i / 8 + r
                c, s = math.cos(g), math.sin(g)
                for n in (1, -1):
                    b.on((0x5d8a3f, 0x4a7836)[i % 2]).face([(x + 0.2, h, z), (x + 0.2 + c * 1.1 - s * 0.32, h + 0.5, z + s * 1.1 + c * 0.32), (x + 0.2 + c * 2.1, h - 0.5, z + s * 2.1), (x + 0.2 + c * 1.1 + s * 0.32, h + 0.5, z + s * 1.1 - c * 0.32)], (0, n, 0))
        else:
            h = min(rnd.uniform(0.7, 2.2), hoch / 2 - 0.6)
            b.on(rnd.choice((0x5d8a3f, 0x4a7836, 0x6f9a48, 0x3f6b35))).ellipsoid((x, h * 0.75, z), (r, h * 0.75, r), 7, 5)


def gewaechshaeuser():
    a = Amt('Gewaechshaeuser')
    b = a.b
    glashaus(b, -25, 30, -11.8, -2.2, 6.0, 9.0, True, ohne='h')
    glashaus(b, -4.6, 8.6, -13.2, 0, 9.0, 12.5, False, 0.7)
    for x0, x1, h in ((-24.5, -15.5, 5.7), (-15.5, -5, 5.8), (-5, 9.4, 6.9), (9.4, 19, 5.8), (19, 29.2, 5.8)):
        glashaus(b, x0, x1, -44.2, -11.8, 3.6, h, False, 0.7, ohne='vl' if x0 > -24 and x1 > 29 else 'vlr' if x0 > -24 else 'vr')
    for i, (x0, x1, z0, z1, t, f) in enumerate(((-42.4, -34.4, -17.8, 2.4, 3.8, 6.4), (-48.2, -42.4, -27.8, 2.2, 3.6, 5.6), (31, 38.4, -1.5, 10.8, 1.9, 3.0))):
        glashaus(b, x0, x1, z0, z1, t, f, False, 0.6)
    rnd = random.Random(5)
    for q in ((-24.8, -4.8, -11.6, -2.4, 6), (8.8, 29.6, -11.6, -2.4, 6), (-4.4, 8.4, -13, -0.2, 9), (-24.3, 29.0, -44, -12, 3.6), (-42.2, -34.6, -17.6, 2.2, 3.8), (-48, -42.6, -27.6, 2, 3.6), (31.2, 38.2, -1.3, 10.6, 1.9)):
        pflanzen(b, *q[:4], q[4], rnd)
    # Betriebshaus aus Klinker mit Ziegeldach
    ZI = 'klinker#a3694d'
    a.leer()
    a.koerper(30.7, 38.9, -37.2, -12.2, -0.4, 5.4, 3.0, 'z', 'sattel', 'haus')
    a.koerper(29.8, 39.4, -12.2, -1.8, -0.4, 9.6, 3.4, 'z', 'walm', 'haus')

    def regel(f):
        f.mat = ZI
        f.reihe('r', 1.0, 1.4, 1.8, schritt=2.9, cols=2, rows=(0.5,), bank='stein#b7ae9b')
        f.reihe('r', 5.6, 1.2, 1.7, schritt=2.9, cols=2, rows=(0.5,), bank='stein#b7ae9b') if f.eck > 8 else None
    a.waende(regel)
    a.daecher('ziegel#775a4d', 0.4, 0.15)
    for i in range(2):  # Solarfelder
        for z in (-34, -28, -22, -16):
            y = lambda x: 8.4 - abs(x - 34.8) / 4.1 * 3.0 + 0.24
            x0, x1 = (31.2, 34.2) if i else (35.4, 38.4)
            b.on('spiegel#1f2c44').face([(x0, y(x0), z + 2.6), (x1, y(x1), z + 2.6), (x1, y(x1), z - 2.6), (x0, y(x0), z - 2.6)], (0, 1, 0))
    return a.fertig()


# ---------------------------------------------------------------- St. Sebastian

def sebastian():
    ZI, ST, BL = 'klinker#8a4436', 'stein#c2a880', 'schiefer#5a6468'
    a = Amt('Sebastiankirche')
    b, k = a.b, a.koerper
    a.leer()
    k(-4.9, 3.7, -9.8, -0.6, -0.4, 36, art='offen', marke='turm', side=1)
    k(3.7, 14.4, -38, -2.4, -0.4, 14.6, 6.2, 'z', 'sattel', 'schiff', side=1)
    k(-2.6, 3.7, -30, -9.8, -0.4, 7.4, 3.0, 'r', 'pult', 'seite', ohne='r')
    k(14.4, 20.4, -30, -14.6, -0.4, 7.4, 3.0, 'l', 'pult', 'seite', ohne='l')
    k(-4.9, 22.6, -38.2, -30, -0.4, 14.6, 6.2, 'x', 'sattel', 'quer')
    k(14.4, 22.6, -14.8, -4.4, -0.4, 10.6, 5.6, 'x', 'sattel', 'kapelle', ohne='l')
    a.vieleck(17.4, -2.6, 2.2, 8, -0.4, 17.6, 8.6, 'eck')
    a.vieleck(9.05, -41.5, 5.6, 8, -0.4, 14.0, 6.4, 'chor', wende=math.pi / 8 + math.pi / 2, bis=5)
    k(3.7, 14.4, -41.5, -38.2, -0.4, 14.0, 6.6, 'z', 'sattel', 'chor', ohne='vh')
    k(-3.2, 3.7, -45, -38.2, -0.4, 7.6, 2.8, 'r', 'pult', 'seite', ohne='rv')
    k(14.4, 28.8, -45, -38.2, -0.4, 8.6, 2.8, 'x', 'walm', 'sakristei', ohne='l')

    def regel(f):
        f.mat, L, m = ZI, f.L, f.marke
        f.sockel('stein#8d8578', 0.9, 0.14)
        blei = dict(art='blei', mass=ST, t=0.4)
        if m == 'turm':
            for y in (9.4, 15.6, 22.4):
                f.band(ST, y, 0.3, 0.18)
            f.lisene(ZI, 0.55, 1.1, 0.9, 34, 0.28)
            f.lisene(ZI, L - 0.55, 1.1, 0.9, 34, 0.28)
            for y in range(4, 34, 3):  # helle Schichten
                f.band(ST, y, 0.09, 0.3, 0, 1.1)
                f.band(ST, y, 0.09, 0.3, L - 1.1, L)
            if f.n[1] > 0.9:
                portal(f, L / 2, 2.2, 5.0, ZI, ST, giebel=2.0, y=0.7, stufen=5, tuer=0x3a2a22)
            f.offen('s', L / 2, 10.4, 1.4, 4.2, cols=2, gewaende=(ST, 0.22, 0.05), **blei)
            for i in range(5):
                f.offen('s', L / 2 + (i - 2) * 1.05, 16.8, 0.6, 3.6, art='blind', rahmen=ZI, gewaende=(ST, 0.1, 0.04), t=0.2)
            for e in (-1.55, 1.55):
                f.offen('b', L / 2 + e, 23.6, 1.75, 7.8, art='lamellen', rahmen=0x9b978c, cols=2, mass=ZI, gewaende=(ST, 0.3, 0.12), bank=ST, t=0.5)
            f.fries(ST, 34.4, 0.75, 0.7, 0.3)
            f.profil(ST, 36, 1.4, 0.5)
        elif m == 'schiff':
            if abs(f.n[0]) > 0.9:
                for u in f.achsen(5.2, rand=0.6):
                    f.offen('k', u, 11.4, 2.0, 0, gewaende=(ST, 0.24, 0.08), **blei)
                f.fries(ST, 14.4, 0.6, 0.5, 0.14)
            elif f.n[1] > 0.9:
                f.offen('b', L / 2, 5.4, 2.6, 7.0, cols=2, gewaende=(ST, 0.4, 0.1), **blei)
                f.offen('k', L / 2, 14.6, 1.6, 0, gewaende=(ST, 0.2, 0.08), **blei)
                f.band(ST, 4.4, 0.24, 0.12)
                f.giebel(ST, 0.2, 0.35)
        elif m == 'seite':
            if abs(f.n[0]) > 0.9:
                us = f.achsen(5.0, rand=0.5)
                for u in us:
                    for e in (-1.05, 0, 1.05):
                        f.offen('s', u + e, 2.6, 0.72, 3.0 if e else 3.8, cols=1, gewaende=(ZI, 0.1, 0.05), **blei)
                for u in [0.4] + [(p + q) / 2 for p, q in zip(us, us[1:])] + [L - 0.4]:
                    f.strebe(ZI, u, 6.9, 0.7, 0.7, ST, 1)
            f.fries(ST, f.eck, 0.6, 0.4, 0.12) if abs(f.n[0]) > 0.9 else f.giebel(ST)
        elif m in ('quer', 'kapelle'):
            if abs(f.n[0]) > 0.9:
                if m == 'quer':
                    f.offen('k', L / 2, 8.4, 3.2, 0, gewaende=(ST, 0.36, 0.12), **blei)
                    f.reihe('s', 2.2, 0.9, 4.0, n=3, rand=1.4, cols=1, gewaende=(ST, 0.14, 0.05), **blei)
                else:
                    f.offen('s', L / 2, 0.6, 2.2, 5.0, art='tuer', tuer=0x2f2b2a, gewaende=(ST, 0.5, 0.2, 'offen'), oben='stein#b99b52', t=0.7)
                    f.offen('k', L / 2, 7.2, 2.2, 0, gewaende=(ST, 0.26, 0.1), **blei)
                for i, h in enumerate((1.2, 1.9, 2.6, 1.9, 1.2)):
                    f.offen('s', L / 2 + (i - 2) * 1.05, f.eck + 0.9, 0.55, h, art='blind', rahmen=0x74392d, gewaende=(ST, 0.08, 0.04), t=0.15)
                f.quader(ZI, 0.9, f.eck, 0.5, (0.8, 0.8), 0.1)
                f.giebel(ST, 0.24, 0.4)
            else:
                f.fries(ST, f.eck - 0.1, 0.6, 0.5, 0.14)
        elif m == 'eck':
            f.lisene(ZI, 0, 0.3, 0, 17.6, 0.08)
            f.offen('s', L / 2, 14, 0.5, 2.4, art='dunkel', gewaende=(ST, 0.1, 0.04), t=0.25)
            for y in (6, 13):
                f.band(ST, y, 0.2, 0.1)
            f.profil(ST, 17.6, 0.5, 0.25)
        elif m == 'chor':
            if L > 3:
                f.offen('s', L / 2, 5.0, 1.5, 7.4, cols=2, gewaende=(ST, 0.24, 0.06), **blei)
            f.fries(ST, 13.8, 0.6, 0.5, 0.14)
            f.strebe(ZI, 0.1, 12, 1.1, 0.8, ST, 2)
        elif m == 'sakristei':
            f.reihe('s', 1.6, 0.9, 2.4, schritt=2.6, cols=1, gewaende=(ST, 0.12, 0.05), **blei)
            f.reihe('r', 5.2, 0.9, 1.5, schritt=2.6, cols=2, gewaende=(ST, 0.12, 0.05))
            f.profil(ST, 8.6, 0.4, 0.2)
    a.waende(regel)
    a.daecher(BL, 0.3, 0.12, trauf=0x6f675b, rand=ST)
    # Turmhelm: Brüstung, vier Uhrgiebel, achteckiger Helm mit Knick
    x, z = -0.6, -5.2
    for w in b.haus(8.6, 9.2, x, z, 0):
        balustrade(b, w, 0, w.L, 36.0, ST, 1.0, 0.45)
        wimperg(b, w, w.L / 2, 37.0, 3.6, 4.2, ZI, BL, 2.6, -0.6, ST, False)
        W.uhr(w, w.L / 2, 38.5, 0.95, -0.48, blatt=0xe6e1d4, zeiger=0x2a2b2b, rand=0x2a2b2b)
    for w in b.haus(7.4, 8.0, x, z, 0):
        w.q(ZI, 0, w.L, 36, 38.6)
    b.dreh(BL, x, z, [(4.4, 38.4), (3.2, 41.0), (2.5, 44.0), (0.05, 61.6)], 8, False)
    kreuz(b, x, 61.4, z, 3.4, 0x3a3b3a, hahn=True)
    kreuz(b, 17.4, 26, -2.6, 1.4)
    kreuz(b, 22.4, 20.8, -34.1, 1.8)
    return a.fertig()


# ---------------------------------------------------------------- Rosenburg

def rosenburg():
    PU, ST, DA = 'stoff#e3e2dc', 'stein#a08470', 'schiefer#5a6067'
    a = Amt('Rosenburg')
    b = a.b
    tx, tz, tr = 25.2, -19.1, 3.6
    turm = lambda x, z, r=0.7: math.dist((x, z), (tx, tz)) < tr + r

    def regel(f):
        if f.top > 20.5 and turm(*f.m):
            return
        burg = f.m[0] > 15 and f.m[1] > -17
        f.mat = ST if burg else PU
        f.sockel('stein#7f7565', 1.0, 0.1)
        if burg:
            if f.y0 < 1 and f.L > 1.8:
                for y, h in ((1.6, 2.2), (5.0, 2.4)):
                    if y + h < f.eck:
                        f.reihe('g', y, 1.15, h, schritt=2.6, cols=2, rows=(0.65,), gewaende=('stein#c9b385', 0.24, 0.06), rahmen=0xe4e0d4)
            f.quader('stein#c9b385', 1.0, None, 0.5, (0.6, 0.35))
            f.band('stein#c9b385', f.eck - 0.3, 0.3, 0.16)
            f.danach.append(lambda: [f.w.bar(ST, u, u + 0.55, f.eck, f.eck + 0.6, -0.3, 0.1, back=True) for u in [f.L * i / max(1, round(f.L / 1.1)) + 0.2 for i in range(round(f.L / 1.1))]]) if f.L > 2 and f.y0 < 1 else None
            return
        if f.top > 17 and 4.8 < f.L < 5.4:  # verglaste Treppenhäuser mit gestuftem Giebel
            for i in range(4):
                f.offen('r', f.L / 2, 1.4 + 3.4 * i, 2.6, 2.9, cols=3, rows=(0.33, 0.66), rahmen=0xf0efea, t=0.15)
            f.danach.append(lambda: [f.w.bar(PU, f.L * (0.5 - q), f.L * (0.5 + q), 16.6 + k * 0.75, 17.4 + k * 0.75, -0.35, 0.08, back=True) for k, q in enumerate((0.52, 0.4, 0.28, 0.16))])
            return
        if f.side and f.y0 < 1 and f.L > 1.8:
            fassade(f, PU, [(y, 1.7, 1.15) for y in (1.5, 4.6, 7.7, 10.8) if y + 1.9 < f.eck], 2.9, was=dict(cols=2, rows=(), rahmen=0x5b6165, bank=0xc9c7bf))
        f.band(0xc9c7bf, f.eck - 0.25, 0.25, 0.2) if f.y0 < 5 else None
    a.waende(regel)
    a.daecher(lambda d: 0x75797c if d.steil < 0.14 else DA, 0.35, 0.12, nur=lambda d: not (d.y0 > 20.4 and turm(d.m[0], d.m[2])), rand=0xc9c7bf)
    for d in a.dach:  # Gauben auf den langen Flügeln
        if d.steil > 0.5 and d.flaeche > 60 and d.y0 < 14.5:
            L = max(math.dist(d.ring[i], d.ring[(i + 1) % len(d.ring)]) for i in range(len(d.ring)))
            n = max(1, round(L / 6.5))
            a.gauben(d, [(i + 0.5) / n for i in range(n)], 2.8, 1.7, DA, 0xe8e6e0, ein=1.0, bogen=0.05, spalten=3, sprossen=())
    # Bergfried: runder Schaft, Konsolenkranz, achteckiges Obergeschoss, zweistufiger Helm
    ringe(b, tx, tz, ST, [(tr, -0.4), (tr, 18.6)], 24)
    for y in (4.6, 8.6, 12.6, 16.6):
        ringe(b, tx, tz, 'stein#c9b385', [(tr + 0.1, y), (tr + 0.1, y + 0.25), (tr, y + 0.27)], 24)
    for i in range(20):
        g = TAU * i / 20
        c, s = math.cos(g), math.sin(g)
        b.on('stein#3f3a34').tube([(tx + c * tr, 17.4, tz + s * tr), (tx + c * (tr + 0.65), 18.8, tz + s * (tr + 0.65))], 0.16, seg=4)
    ringe(b, tx, tz, 'stein#4b463e', [(tr + 0.1, 18.6), (tr + 0.75, 18.7), (tr + 0.75, 19.5), (tr + 0.2, 19.55)], 24)
    P = lambda i, r: (tx + r * math.sin(TAU * (i + 0.5) / 8), tz + r * math.cos(TAU * (i + 0.5) / 8))
    for i in range(8):
        w = Wand(b.on, P(i, tr + 0.35), P(i + 1, tr + 0.35))
        w.q(ST, 0, w.L, 19.5, 23.6)
        w.poly('stein#c9b385', umriss('b', w.L / 2, 20.4, 1.0, 2.3, 0.2), 0.03)
        w.poly(G, umriss('b', w.L / 2, 20.4, 1.0, 2.3), 0.045)
        w.bar(0xe4e0d4, w.L / 2 - 0.03, w.L / 2 + 0.03, 20.4, 22.7, 0.045, 0.07, ends=False)
        w.bar('stein#4b463e', -0.05, w.L + 0.05, 23.3, 23.7, 0, 0.3)
        wimperg(b, w, w.L / 2, 23.7, 1.7, 1.5, ST, DA, 1.4, 0.2, ST, False) if i % 2 == 0 else None
    b.dreh(DA, tx, tz, [(tr + 0.8, 23.6), (tr - 0.4, 25.6), (2.1, 28.2), (1.5, 30.0), (1.75, 30.1), (1.75, 30.5), (1.0, 32.0), (0.05, 36.0)], 8, False)
    kreuz(b, tx, 35.8, tz, 1.8, hahn=True)
    for q in range(4):
        x, z = tx + math.sin(TAU * q / 4 + 0.4) * (tr + 0.02), tz + math.cos(TAU * q / 4 + 0.4) * (tr + 0.02)
        b.on(DARK).ellipsoid((x, 6.8 + 2.6 * q, z), (0.22, 0.75, 0.22), 6, 5)
    return a.fertig()


# ---------------------------------------------------------------- Bundesrechnungshof

def rechnungshof():
    PU, ST, RA = 'stoff#dedacd', 'stein#9c978a', 0x5f8a8b
    a = Amt('Bundesrechnungshof')
    b = a.b

    def regel(f):
        f.mat = PU
        rhein = f.m[1] < -88 and f.eck < 12.8 and f.h == 0
        if f.y0 < 9:
            f.sockel(ST, 1.0, 0.1)
        if rhein:  # verglaster Speisesaal zum Rhein
            if f.L > 2 and f.y0 < 5:
                f.offen('r', f.L / 2, 1.0, f.L - 0.4, f.eck - 1.8, cols=max(2, round(f.L / 1.3)), rows=(0.33, 0.66), rahmen=0x4f8583, glas=HALLE, t=0.15)
            return
        if f.side == 4 or f.side == 0 or f.L < 2.4:
            f.band(ST, f.eck - 0.3, 0.3, 0.25) if f.y0 < 19 and f.side != 4 else None
            return
        ab = 1.9 + 3.75 * math.ceil(max(0, f.y0 - 1.6) / 3.75)
        n = max(1, round((f.L - 0.8) / 2.1))
        for j in range(8):
            y = ab + 3.75 * j
            if y + 2.0 > f.eck - 0.4:
                break
            for i in range(n):
                f.offen('r', 0.4 + (f.L - 0.8) * (i + 0.5) / n, y, 1.35, 1.95, cols=2, rows=(), rahmen=RA, bank=0xb9b5a8, t=0.22, b=0.09)
        f.band(ST, 1.0, 0.12, 0.12) if f.y0 < 1 else None
        f.profil(PU, f.eck, 0.5, 0.45)
    a.waende(regel)
    a.daecher(lambda d: 'schiefer#5d646b' if d.steil > 0.14 else 0x7d8184, 0.55, 0.3, trauf=0xd0ccbe, rand=ST)
    for f in [f for f in a.felder if f.h == 0 and f.side == 1 and f.L > 40]:  # Haupteingang zur Adenauerallee
        u = f.L / 2
        f.w.bar('stein#8d8778', u - 4.4, u + 4.4, -0.4, 5.6, 0, 0.7, bottom=False)
        for e in (-2.6, 0, 2.6):
            f.w.q(HALLE, u + e - 1.0, u + e + 1.0, 0.2, 3.9, 0.72)
            for x in (-1.0, 0, 1.0):
                f.w.bar(RA, u + e + x - 0.04, u + e + x + 0.04, 0.2, 3.9, 0.7, 0.78, ends=False)
        f.w.bar(0x6b7476, u - 5, u + 5, 5.4, 5.7, 0, 2.6)
        schrift_an(f.w, 'BUNDESRECHNUNGSHOF', u, 4.4, 0.5, 0x2f3230, 0.15, 0.74)
        W.fahne(b, *f.w.P(u - 9, 0, 7)[::2], 10.0, (0x1b1b1b, 0xb3202a, 0xd9a91f), -0.3, quer=True)
    return a.fertig()


# ---------------------------------------------------------------- Uniklinikum auf dem Venusberg

def notfall():
    TU, WE = 'blech#86bdb1', 'stoff#e6e6e1'
    a = Amt('Notfallzentrum')
    b = a.b

    def regel(f):
        hell = f.top > 36.5 or (12.8 < f.m[0] and f.y0 < 34) or f.y0 > 32
        f.mat = WE if hell else TU
        if f.L < 1.2:
            return
        if hell:
            if f.y0 < 1 and f.L > 6:
                for i in range(int((f.eck - 3) / 3.7)):
                    f.offen('r', f.L / 2, 2.2 + 3.7 * i, 1.6, 2.4, cols=2, rows=(), rahmen=0x6d7577, t=0.2)
            f.band(0xc9ccc8, f.eck - 0.3, 0.3, 0.08)
            return
        ab = 1.0 + 3.7 * math.ceil(max(0, f.y0 - 0.6) / 3.7)
        for j in range(12):
            y = ab + 3.7 * j
            if y + 2.1 > f.eck - 0.6:
                break
            bandfenster(f, y, 1.75, 0.5, 1.25, rahmen=0xcfe0da, t=0.12)
            f.band('blech#6fa89c', y - 0.32, 0.22, 0.12)
            f.band(0xd8dcd9, y + 1.95, 0.08, 0.35)
        f.band('blech#6fa89c', f.eck - 0.4, 0.4, 0.15)
    a.waende(regel)
    a.daecher(0x7f8486, rand='blech#6fa89c', attika=0.7)
    # Dachlandeplatz auf Stahlgerüst
    x, z, y, r = -9.2, -14.4, 39.6, 13.4
    ringe(b, x, z, 0x6f7678, [(r - 1.2, y - 0.9), (r, y - 0.35), (r, y), (0.02, y + 0.01)], 32)
    b.on(0x565c5e).face([(x + (r - 0.4) * math.cos(TAU * i / 32), y - 0.88, z + (r - 0.4) * math.sin(TAU * i / 32)) for i in range(32)], (0, -1, 0))
    ringe(b, x, z, 0xe9e9e4, [(r - 1.0, y + 0.03), (r - 1.45, y + 0.031)], 32)
    ringe(b, x, z, 0xc8322b, [(4.6, y + 0.03), (4.2, y + 0.031)], 32)
    for x0, x1, z0, z1 in ((-1.7, -1.1, -2, 2), (1.1, 1.7, -2, 2), (-1.1, 1.1, -0.3, 0.3)):
        b.on(0xe9e9e4).face([(x + x0, y + 0.04, z + z1), (x + x1, y + 0.04, z + z1), (x + x1, y + 0.04, z + z0), (x + x0, y + 0.04, z + z0)], (0, 1, 0))
    for i in range(16):  # Fangnetz und Stützen
        g, q = TAU * i / 16, TAU * (i + 1) / 16
        P = lambda v, rr, yy: (x + rr * math.cos(v), yy, z + rr * math.sin(v))
        b.on(0x8f979a).tube([P(g, r, y - 0.2), P(g, r + 1.6, y + 0.15)], 0.06, seg=4)
        b.on(0x8f979a).tube([P(g, r + 1.6, y + 0.15), P(q, r + 1.6, y + 0.15)], 0.05, seg=4, caps=False)
        if i % 2 == 0:
            b.on(0x9aa2a5).tube([P(g, r * 0.62, 35.8), P(g, r * 0.92, y - 0.6)], 0.16, seg=6)
            b.on(0x9aa2a5).tube([P(g, r * 0.62, 35.8), P(g + TAU / 16, r * 0.9, y - 0.6)], 0.1, seg=5)
    for f in [f for f in a.felder if f.richtung(0, 1, 8) and f.y0 < 1 and 23 < f.L < 24.5]:
        schrift_an(f.w, 'NOTFALLZENTRUM', f.L / 2, 11.1, 0.8, 0xf2f2ee, 0.16, 0.18)
        f.w.bar(0xd8dcd9, 3, f.L - 3, 4.4, 4.8, 0, 6.0)
    return a.fertig()


def kinderzentrum():
    GE, HE = 'blech#c79c38', 0xd9dad5
    a = Amt('Kinderzentrum')

    def regel(f):
        f.mat = 'stoff#cfcfc8'
        if f.L < 1.4 or f.side == 0:
            return
        ab = 1.0 + 4.1 * math.ceil(max(0, f.y0 - 0.6) / 4.1)
        k = 0
        for j in range(8):
            y = ab + 4.1 * j
            if y + 2.8 > f.eck:
                break
            bandfenster(f, y, 2.6, 0.25, 1.2, rahmen=0x5d6466, t=0.3)
            f.band(HE, y + 2.95, 0.4, 0.3)
            n = int(f.L / 0.9)
            for i in range(n):  # versetzte goldene Lamellen vor dem Fensterband
                if (i * 5 + j * 3 + k) % 7 < 3:
                    u = 0.4 + 0.9 * i
                    f.danach.append(lambda u=u, y=y, q=(i + j) % 3: f.w.bar(('blech#c79c38', 'blech#b8a372', 'blech#dcc47e')[q], u, u + 0.35, y - 0.6, y + 2.95, 0.05, 0.22, ends=False))
        f.band(HE, f.eck - 0.4, 0.4, 0.3)
    a.waende(regel)
    a.daecher(0x7b8083, rand=HE, attika=0.6)
    b, n = a.b, 0
    for d in sorted(a.dach, key=lambda d: -d.flaeche)[:4]:
        b.klima(d.m[0], d.m[2], d.m[1], 3.0, 2.0, 1.6)
    return a.fertig()


def biomedizin1():
    WE = 0xe4e6e3
    a = Amt('Biomedizin-1')
    b = a.b

    def regel(f):
        f.mat = 'stoff#d3d6d3'
        if f.L < 0.4 or f.side == 0:
            return
        bogen = f.L < 4.5 and f.y0 < 1
        for j in range(5):
            y = 0.4 + 3.75 * j
            if y < f.y0 - 0.2 or y + 3.0 > f.eck:
                continue
            if f.L > 0.9:
                f.offen('r', f.L / 2, y + 0.1, f.L - 0.12, 3.0, cols=max(1, round(f.L / 1.3)), rows=(0.75,), rahmen=0x59625f, glas='halle' if j == 0 and bogen else G, t=0.1, luft=0.03)
            f.band(WE, y + 3.15, 0.4, 1.5 if bogen else 0.35, 0, f.L)
            if bogen and j < 4 and j:  # Umlaufende Balkone mit Geländer
                f.danach.append(lambda y=y: [f.w.bar(0x8f979a, 0, f.L, y + q, y + q + 0.04, 1.36, 1.4, ends=False) for q in (0.0, 0.35, 0.7, 1.0)])
        f.band(WE, f.eck - 0.5, 0.5, 0.5)
    a.waende(regel)
    a.daecher(lambda d: 'blech#a9b2b5' if d.steil > 0.03 else 0x84898b, 0.6, 0.4, rand=WE, attika=0.5, trauf=WE)
    return a.fertig()


def biomedizin2():
    HO, GR, WE = 'holz#94714a', 'blech#8fae3a', 0xe6e8e5
    a = Amt('Biomedizin-2')

    def regel(f):
        f.mat = 0x4c5355
        f.mat = 0x4c5355 if f.y0 < 5 else WE
        if f.L < 0.3 or f.top - f.y0 < 1:
            return
        for j in range(4):
            y = 0.2 + 3.9 * j
            if y + 3.2 > f.eck:
                break
            bandfenster(f, y + 0.1, 3.2, 0.1, 1.5, rahmen=0x3f4648, glas=HALLE if j == 0 else G, t=0.12) if f.L > 1 else None
            n = max(1, round(f.L / 0.75))
            for i in range(n):
                q = (i * 3 + j * 5) % 8
                if j and (q < 3 or f.L < 2):
                    f.danach.append(lambda u=f.L * i / n, br=f.L / n * 0.7, y=y, q=q: f.w.bar(GR if q == 0 and f.L > 2 else HO, u, u + br, y, y + 3.4, 0.08, 0.2, ends=False))
            f.band(WE, y + 3.45, 0.45, 0.9)
    a.waende(regel)
    for f in a.felder:  # Dachkante folgt dem schrägen Dach
        if f.L > 0.3 and f.y0 < 5:
            oben = sorted((u, y) for u, y in f.poly if y > 10)
            for p, q in zip(oben, oben[1:]):
                if q[0] - p[0] > 0.05:
                    w = f.w
                    w.poly(WE, [(p[0], p[1] - 0.5), (q[0], q[1] - 0.5), (q[0], q[1] + 0.25), (p[0], p[1] + 0.25)], 0.9)
                    for h, n in ((0.25, 1), (-0.5, -1)):
                        w.on(WE).face([w.P(p[0], p[1] + h, 0.9), w.P(q[0], q[1] + h, 0.9), w.P(q[0], q[1] + h, -0.4), w.P(p[0], p[1] + h, -0.4)], (0, n, 0))
    for d in a.dach:
        a.on('blech#c5cacb').face([(x, y + 0.1, z) for x, y, z in d.ring], (0, 1, 0))
    return a.fertig()


def kliniktor():
    PU, BA, ZG = 'stoff#e2e0d6', 'stein#4a4946', 'ziegel#5a4c47'
    a = Amt('Kliniktor')
    b = a.b
    for at, d in (((-6.15, 0.02), (1, 0)), ((6.2, -14.08), (-1, 0))):
        f = Feld(a, 0, a.haus[0], {'side': 1, 'at': at, 'd': d}, [(0, -0.45), (12.3, -0.45), (12.3, 12.8), (0, 12.8)])
        f.marke = 'tor'
        a.felder.append(f)

    def regel(f):
        if f.side == 4 or (abs(f.m[0]) < 6.5 and f.L > 11 and not f.marke and f.top < 13.4):
            return
        f.mat = PU
        if f.marke:  # Torhaus aus Basalt mit großem Rundbogen
            f.mat = BA
            f.offen('b', f.L / 2, -0.3, 6.2, 6.5, art='offen', gewaende=('stein#55534f', 0.7, 0.06, 'offen'), t=0.9, luft=0.02)
            for e in (-4.75, 4.75):
                f.offen('r', f.L / 2 + e, 0.0, 1.1, 2.3, art='tuer', tuer=0x23262a, gewaende=('stein#55534f', 0.2, 0.05))
            f.reihe('r', 9.4, 1.35, 1.9, n=5, rand=0.8, cols=1, rows=(0.75,), rahmen=0xe8e8e2)
            f.fugen('stein#8f8b82', 0.4, 12.4, 0.42, stoss=0.95, dick=0.03)
            return
        f.sockel(BA, 1.5, 0.05)
        if f.side and f.y0 < 1 and f.L > 1.8:
            for y in (2.3, 5.7, 9.3):
                f.reihe('r', y, 1.15, 1.8, schritt=2.75, cols=2, rows=(0.66,), rahmen=0xe8e8e2, bank=0x3c3b39, t=0.2)
            f.reihe('r', 0.2, 1.0, 0.7, schritt=2.75, cols=2, rows=(), rahmen=0xe8e8e2, t=0.2)
        elif f.y0 > 6 and f.L > 2 and f.side:
            f.reihe('r', 9.3, 1.15, 1.8, schritt=2.75, cols=2, rows=(0.66,), rahmen=0xe8e8e2, bank=0x3c3b39, t=0.2)
    a.waende(regel)
    a.daecher(lambda d: ZG if d.steil > 0.14 else 0x7d8184, 0.6, 0.2, trauf=0x55504a)
    for s in (-1, 1):  # Laibung der Durchfahrt
        w = Wand(b.on, (s * 3.1, -0.9) if s < 0 else (s * 3.1, -13.2), (s * 3.1, -13.2) if s < 0 else (s * 3.1, -0.9))
        b.on(PU).face([(s * 3.1, -0.4, -0.9), (s * 3.1, 6.2, -0.9), (s * 3.1, 6.2, -13.2), (s * 3.1, -0.4, -13.2)], (-s, 0, 0))
    b.on(PU).face([(-3.1, 6.2, -0.9), (3.1, 6.2, -0.9), (3.1, 6.2, -13.2), (-3.1, 6.2, -13.2)], (0, -1, 0))
    return a.fertig()


# ---------------------------------------------------------------- Campus Poppelsdorf und Institute

def campusbibliothek():
    WE, GL = 0xd9ddda, 'spiegel#7d969c'
    a = Amt('Campusbibliothek')
    b = a.b

    def regel(f):
        f.mat = 'blech#c9cecb'
        if f.y0 > 0.5 or f.L < 0.5:
            return
        f.offen('r', f.L / 2, 0.1, f.L - 0.2, 3.4, cols=max(1, round(f.L / 1.3)), rows=(0.7,), rahmen=0xe4e6e3, glas=HALLE, t=0.5, luft=0.03)
        for y in (4.7, 8.7):
            f.offen('r', f.L / 2, y, f.L - 0.2, 3.0, cols=max(1, round(f.L / 1.3)), rows=(0.35, 0.7), rahmen=0xe4e6e3, glas=GL, t=0.12, luft=0.03)
        f.danach.append(lambda: [(f.w.prof(WE, [(1.0, y + 0.55), (1.0, y + 0.3), (0, y - 0.35)], -0.42, f.L + 0.42), f.w.on(WE).face([f.w.P(-0.42, y + 0.55, 1.0), f.w.P(f.L + 0.42, y + 0.55, 1.0), f.w.P(f.L, y + 0.75, 0), f.w.P(0, y + 0.75, 0)], (0, 1, 0))) for y in (3.95, 7.95)])
        f.profil(WE, f.eck, 0.6, 0.6)
    a.waende(regel)
    a.daecher(0x8a8f8f, rand=WE, attika=0.5)
    # Treppenturm aus Glas mit Laterne, gestufte Oberlichter über dem Lesesaal
    P = lambda i, r: (4.7 + r * math.sin(TAU * (i + 0.5) / 8), 2.6 + r * math.cos(TAU * (i + 0.5) / 8))
    for i in range(8):
        w = Wand(b.on, P(i, 1.9), P(i + 1, 1.9))
        w.q('glas', 0, w.L, -0.4, 14.6)
        for u in (0, w.L / 2, w.L):
            w.bar(0xe4e6e3, u - 0.05, u + 0.05, -0.4, 14.6, 0, 0.08, ends=False, top=False)
        for k in range(8):
            w.bar(0xe4e6e3, 0, w.L, 1.8 * k, 1.8 * k + 0.07, 0, 0.07, ends=False)
    b.dreh(WE, 4.7, 2.6, [(2.3, 14.5), (2.3, 14.9), (1.2, 15.0), (1.1, 16.4), (0.05, 16.9)], 8, False)
    for i, (r, y) in enumerate(((9.5, 13.0), (7.4, 14.0), (5.2, 15.0), (3.0, 16.0))):
        x, z = 4.6, -21.5
        b.dreh('glas', x, z, [(r, y - 0.4), (r, y + 0.6)], 8, False)
        b.dreh(WE, x, z, [(r + 0.15, y + 0.6), (r + 0.15, y + 0.75), (max(0.02, r - 2.2), y + 0.9)], 8, False)
    return a.fertig()


def chemie():
    BE, HE = 'stein#a8a59b', 'stoff#d2d0c6'
    a = Amt('Chemisches-Institut')
    b = a.b

    def regel(f):
        treppe = f.L < 8.8 and f.top > 25
        f.mat = BE if treppe else HE
        if f.L < 2.2 or f.side == 0:
            return
        for j in range(8):
            y = 1.1 + 3.72 * j
            if y + 1.9 > f.eck - 0.6:
                break
            if treppe:
                f.offen('r', f.L / 2, y, 1.4, 2.2, cols=1, rows=(0.5,), rahmen=0x5d6466, t=0.25)
            else:
                bandfenster(f, y, 1.85, 0.4, 1.3, rahmen=0x6d7577, t=0.22)
                f.band(BE, y - 0.3, 0.2, 0.3)
        if not treppe:
            for i in range(1, max(1, round(f.L / 7.3))):
                f.lisene(BE, f.L * i / round(f.L / 7.3), 0.4, 0, f.eck, 0.24)
        f.band(BE, f.eck - 0.7, 0.7, 0.3)
    a.waende(regel)
    a.daecher(0x7d8080, rand=BE, attika=0.7)
    for d in sorted(a.dach, key=lambda d: -d.flaeche)[:3]:
        for q in range(4):  # Abluft der Labore
            i = q * len(d.ring) // 4
            x, z = lerp(d.m[0], d.ring[i][0], 0.55), lerp(d.m[2], d.ring[i][2], 0.55)
            b.quader(0x9aa1a3, x - 1.4, x + 1.4, d.m[1], d.m[1] + 2.0, z - 1.0, z + 1.0)
            b.rohr(x + 2.4, z, d.m[1], 3.4, 0.3)
    return a.fertig()


def anatomie():
    ZI, GE = 'klinker#8d6250', 'stein#b5a587'
    a = Amt('Anatomie')
    b = a.b
    pav = lambda f: f.top > 21 and f.y0 < 1

    def regel(f):
        f.mat = ZI
        f.sockel('stein#77706a', 1.6, 0.12)
        if f.y0 < 1:
            y = 2.3
            while y < f.eck - 1.6:  # gestreiftes Mauerwerk
                f.band(GE, y, 0.2, 0.012, 0, f.L)
                y += 1.05
        art = dict(cols=2, rows=(0.3, 0.6), rahmen=0xf0efe8, gewaende=(GE, 0.26, 0.06), t=0.25)
        if pav(f):
            if f.L > 5:
                vorn = f.n[1] < -0.95
                if vorn:
                    f.offen('b', f.L / 2, 1.6, 1.7, 4.2, art='tuer', tuer=0x2a2321, gewaende=(GE, 0.3, 0.14, 'offen'), t=0.5)
                    f.danach.append(lambda: ([f.w.bar(GE, f.L / 2 + e - 0.3, f.L / 2 + e + 0.3, 1.4, 6.6, 0, 0.55) for e in (-1.6, 1.6)], f.w.bar(GE, f.L / 2 - 2.2, f.L / 2 + 2.2, 6.6, 7.4, 0, 0.7), f.w.poly(GE, [(f.L / 2 - 2.2, 7.4), (f.L / 2 + 2.2, 7.4), (f.L / 2, 8.7)], 0.45), schrift_an(f.w, 'ANATOMISCHES INSTITUT', f.L / 2, 6.8, 0.3, 0x5a4a30, 0.15, 0.72), freitreppe(f.w, f.L / 2, 3.4, 1.6, 5)))
                else:
                    f.offen('b', f.L / 2, 2.6, 1.6, 3.8, **art)
                f.offen('b', f.L / 2, 12.4, 3.2, 6.6, art='blei', cols=3, mass=GE, gewaende=(GE, 0.4, 0.12), t=0.4)
                for i in range(4):
                    f.offen('r', f.L / 2 + (i - 1.5) * 0.85, 10.6, 0.5, 0.9, cols=1, rows=(), t=0.2)
                f.band(GE, 9.6, 0.4, 0.22)
                f.band(GE, 11.9, 0.3, 0.16)
            f.quader(GE, 1.6, 20, 0.5, (0.5, 0.3), 0.04)
            f.zahn(GE, f.eck - 0.7, 0.6, 0.6, 0.35)
            f.profil(GE, f.eck, 0.7, 0.6)
            return
        if f.y0 < 3 and f.L > 1.8 and f.side:
            for y, h in ((2.9, 3.2), (9.0, 3.4)):
                f.reihe('b', y, 1.35, h, schritt=3.1, **art) if y + h < f.eck - 0.8 else None
            f.band(GE, 7.7, 0.4, 0.2)
        if f.y0 < 13.8:
            f.quader(GE, 1.6, None, 0.5, (0.6, 0.35), 0.04) if f.L > 3 else None
            f.zahn(GE, f.eck - 0.55, 0.6, 0.55, 0.3)
            f.profil(GE, f.eck, 0.6, 0.5)
    a.waende(regel)
    a.daecher(lambda d: 'schiefer#5b6166' if d.steil > 0.14 else 0x75797c, 0.45, 0.3, trauf=GE, rand=GE, attika=0.7)
    return a.fertig()


def altechemie():
    PU, RO, ST = 'stoff#e4cf92', 'klinker#b0654c', 'stein#d8c79c'
    a = Amt('Altes-Chemisches-Institut')

    def regel(f):
        f.mat = PU
        if f.side == 4 or f.side == 0:
            f.mat = PU if f.side == 0 else 'stoff#cbb984'
            return
        f.sockel(RO, 1.3, 0.12)
        if f.y0 < 1:
            for i in range(5):  # rote Streifen im Erdgeschoss
                f.band(RO, 2.0 + 0.95 * i, 0.42, 0.012, 0, f.L) if 2.4 + 0.95 * i < f.eck else None
        turm = f.top > 18.5
        zwei = dict(cols=2, rows=(0.36, 0.7), gewaende=(ST, 0.2, 0.07), t=0.24)
        mitte = f.L > 35 and f.n[1] > 0.9
        if f.L > 1.8 and f.y0 < 3:
            us = f.achsen(2.75, rand=0.7) if f.L > 4 else f.achsen(n=1)
            if mitte:
                us = f.achsen(n=13, rand=0.7)
            for y, h, sturz in ((2.2, 2.8, None), (7.6, 3.0, (ST, 'gerade')), (12.0, 1.7, None)):
                if y + h > f.eck - 0.7 or (y == 12.0 and f.eck > 14.7 and f.eck < 15.5):
                    continue
                for i, u in enumerate(us):
                    if mitte and i == 6 and y < 3:
                        continue
                    f.offen('r', u, y, 1.2, h, sturz=sturz, bank=ST, **zwei)
            if turm and f.L > 8:
                for i in range(5):
                    f.offen('r', f.L / 2 + (i - 2) * 1.5, 16.6, 0.8, 1.6, cols=1, rows=(0.5,), gewaende=(ST, 0.14, 0.05))
                f.band(ST, 15.6, 0.4, 0.25)
        for y in (6.7, 11.4):
            f.band(ST, y, 0.35, 0.2) if y < f.eck - 1.5 and f.y0 < 3 else None
        if mitte:
            u = f.L / 2
            f.offen('r', u, 1.4, 1.9, 3.9, art='tuer', tuer=0x2c3a48, gewaende=(ST, 0.35, 0.14), t=0.5)
            f.danach.append(lambda: ([f.w.bar(ST, u + e - 0.35, u + e + 0.35, 1.3, 6.0, 0, 0.6) for e in (-1.9, 1.9)], f.w.bar(ST, u - 2.6, u + 2.6, 6.0, 6.7, 0, 0.8), f.w.poly(ST, [(u - 2.6, 11.8), (u + 2.6, 11.8), (u, 13.0)], 0.2), freitreppe(f.w, u, 3.6, 1.4, 6)))
        if f.y0 < 13:
            f.zahn(ST, f.eck - 0.5, 0.55, 0.3, 0.25)
            f.profil(ST, f.eck, 0.6, 0.5)
    a.waende(regel)
    a.daecher(lambda d: 'ziegel#6b5148' if d.steil > 0.14 else 'blech#8d989a', 0.45, 0.3, trauf=ST, rand=ST, attika=0.5)
    return a.fertig()


def landwirtschaft174():
    PU, ST = 'stoff#dfe1de', 'stein#c9c6bb'
    a = Amt('Landwirtschaft-174')

    def regel(f):
        f.mat = PU
        f.sockel('stein#8d8a82', 1.3, 0.12)
        if f.L < 2 or f.side == 0:
            return
        us = f.achsen(3.0, rand=0.5)
        mitte = f.L > 12 and f.n[1] > 0.9
        for y, h in ((2.0, 2.6), (6.3, 2.8), (10.8, 2.4)):
            if y + h < f.eck:
                form = 'b' if mitte and y > 6 else 'r'
                f.reihe(form, y, 1.25, h, us=us, cols=2, rows=(0.4,), rahmen=0x6e6a5e, gewaende=(ST, 0.2, 0.06), bank=ST, sturz=(ST, 'gerade') if form == 'r' and y > 6 else None)
        if mitte:
            f.reihe('b', 14.6, 0.75, 1.9, n=7, rand=2.0, cols=1, rows=(0.5,), rahmen=0x6e6a5e, gewaende=(ST, 0.14, 0.05))
        f.offen('k', f.L / 2, 14.0, 0.9, 0, cols=2, rows=(), gewaende=(ST, 0.16, 0.05)) if f.L < 9 else None
        f.band(ST, 5.4, 0.3, 0.16)
        f.band(ST, 9.8, 0.24, 0.12)
        f.giebel('holz#7a6a50', 0.5, 0.22)
    a.waende(regel)
    a.daecher('schiefer#4e5459', 0.8, 0.7, trauf='holz#7a6a50')
    return a.fertig()


def landwirtschaft176():
    PU, ST = 'stoff#e2e2dc', 'stein#cfccc0'
    a = Amt('Landwirtschaft-176')

    def regel(f):
        f.mat = PU
        f.sockel('stein#a29e94', 1.6, 0.12)
        if f.y0 > 14 and f.top > 20 or f.side == 0 or f.L < 2:
            return
        us = f.achsen(2.7, rand=0.6)
        for y, h, br, st in ((2.2, 2.7, 1.2, None), (6.4, 2.6, 1.2, 'giebel' if f.L < 10 else 'gerade'), (10.6, 1.9, 1.1, None), (13.6, 1.8, 1.1, None), (17.6, 1.6, 1.0, None)):
            if y + h < f.eck - 0.5:
                f.reihe('r', y, br, h, us=us, cols=2, rows=(0.6,), rahmen=0x4b4f50, gewaende=(ST, 0.18, 0.06), bank=ST, sturz=(ST, st) if st else None)
        f.fugen('stein#bdbab0', 1.8, 5.2, 0.5) if f.y0 < 1 else None
        f.band(ST, 5.5, 0.35, 0.2)
        f.band(ST, 9.8, 0.2, 0.1)
        f.profil(ST, f.eck, 0.7, 0.5)
        if f.n[1] > 0.9 and f.L > 13:
            f.offen('r', f.L / 2, 0.5, 1.5, 3.4, art='tuer', tuer=0x3b3f3c, gewaende=(ST, 0.3, 0.12))
    a.waende(regel)
    a.daecher(lambda d: 'schiefer#4e5459' if d.steil > 0.14 else 0x7d8184, 0.4, 0.2, trauf=ST, rand=ST)
    return a.fertig()


if __name__ == '__main__':
    W.schreibe({'Elisabethkirche': elisabeth, 'Lutherkirche': luther, 'Sternwarte': sternwarte, 'Volkssternwarte': volkssternwarte, 'Kunstmuseum-Hofgarten': kunstmuseum, 'Unibibliothek': unibibliothek,
                'Juridicum': juridicum, 'Gewaechshaeuser': gewaechshaeuser, 'Sebastiankirche': sebastian, 'Rosenburg': rosenburg, 'Bundesrechnungshof': rechnungshof, 'Notfallzentrum': notfall,
                'Kinderzentrum': kinderzentrum, 'Biomedizin-1': biomedizin1, 'Biomedizin-2': biomedizin2, 'Kliniktor': kliniktor, 'Campusbibliothek': campusbibliothek, 'Chemisches-Institut': chemie,
                'Anatomie': anatomie, 'Altes-Chemisches-Institut': altechemie, 'Landwirtschaft-174': landwirtschaft174, 'Landwirtschaft-176': landwirtschaft176}, 'suedstadt.bin')
