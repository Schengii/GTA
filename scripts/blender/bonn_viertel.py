"""Bonner Bundesviertel aus dem Baukasten `bonn_amt.py` → `src/bonn/bundesviertel.bin`. Aufruf:
blender -b --factory-startup -P scripts/blender/bonn_viertel.py (Probe: NUR=<Modell,…> BONN_OUT=<Datei>)"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W
from autos import TAU
from bauwerk import DARK, G, HALLE, Wand
from bonn_amt import Amt, kreuz
from bonn_mitte import bandfenster
from bonn_sued import freitreppe, ringe, rundwand, schrift_an

SOLAR = 'spiegel#1d2a40'


def groesste(a, n, ab=6):
    """Mitten der n größten Flachdächer für Lüftungsgeräte"""
    return [d for d in sorted(a.dach, key=lambda d: -d.flaeche) if d.steil < 0.05 and d.m[1] > ab][:n]


# ---------------------------------------------------------------- Bundeskanzleramt

def kanzleramt():
    BR, HE = 'blech#4b423c', 'blech#5a5049'
    a = Amt('Bundeskanzleramt')
    b = a.b

    def regel(f):
        f.mat = BR
        L = f.L
        if L < 2 or f.top < 10:
            return
        f.offen('r', L / 2, 0.15, L - 0.9, 3.5, cols=max(2, round(L / 1.8)), rows=(0.75,), rahmen=0x3b342f, glas=HALLE, t=1.7)
        for y in (5.2, 9.1, 13.0):
            f.offen('r', L / 2, y, L - 0.9, 2.45, cols=max(2, round(L / 1.8)), rows=(0.22,), rahmen=0x3b342f, t=1.1)
            f.band(HE, y - 0.12, 0.12, 0.1)
            f.band(HE, y - 1.4, 0.1, 0.1)
        n = max(1, round(L / 7.2))
        for i in range(n + 1):  # Stützenraster steht vor den Fensterbändern
            f.danach.append(lambda u=L * i / n: f.w.bar(BR, max(0, u - 0.3), min(L, u + 0.3), -0.4, f.top - 0.8, -0.55, 0.14, ends=False))
        f.band(HE, f.top - 0.15, 0.15, 0.16)
    a.waende(regel)
    a.daecher(0x8a8478, rand=BR, attika=0.5, flach=0x8a8478)
    for x, z in ((-14.4, -52.6), (15.9, -48.9), (-15, -88.5), (15, -88.5)):  # Lichthöfe
        b.on(0x23261f).face([(x + e * 6.3, 16.14, z + g * 5.3) for e, g in ((-1, 1), (1, 1), (1, -1), (-1, -1))], (0, 1, 0))
        for x0, x1, z0, z1 in ((-6.7, 6.7, 5.3, 5.7), (-6.7, 6.7, -5.7, -5.3), (-6.7, -6.3, -5.3, 5.3), (6.3, 6.7, -5.3, 5.3)):
            b.quader(BR, x + x0, x + x1, 16.1, 16.6, z + z0, z + z1)
        for e in (-3, 2.6):
            b.on(0x4a6b38).ellipsoid((x + e, 16.0, z + e / 3), (2.4, 0.8, 2.2), 8, 5)
    for d in groesste(a, 3):
        for q in range(4):
            i = q * len(d.ring) // 4
            b.klima(d.m[0] * 0.5 + d.ring[i][0] * 0.5, d.m[2] * 0.5 + d.ring[i][2] * 0.5, d.m[1], 2.6, 1.8, 1.4)
    freitreppe(next(f.w for f in a.felder if f.L > 20 and f.richtung(0, 1, 5) and abs(f.m[0]) < 1), 10.2, 8, 0.45, 3)
    return a.fertig()


# ---------------------------------------------------------------- Umweltministerium am Robert-Schuman-Platz

def umwelt():
    BE, GR, GL = 'stein#a7a59c', 'blech#5f7a58', 'spiegel#3e4a44'
    a = Amt('Umweltministerium')
    b = a.b

    def regel(f):
        f.mat = BE
        L = f.L
        if f.top < 11:
            bandfenster(f, max(1.0, f.y0 + 0.8), 2.2, 0.5, 1.4, rahmen=0x5f7a58)
            f.band('blech#5f7a58', f.eck - 0.5, 0.5, 0.2)
            return
        if L < 4 or f.side == 0:
            return
        vorn = f.richtung(0, 1, 10) and f.m[1] > -2
        n = max(1, round(L / 8.9))
        for i in range(n):
            u0, u1 = L * i / n + 0.55, L * (i + 1) / n - 0.55
            if u1 - u0 < 2.5:
                continue
            m = (u0 + u1) / 2
            f.offen('r', m, 0.1, u1 - u0, 3.5, cols=max(2, round((u1 - u0) / 1.5)), rows=(0.7,), rahmen=0x55665a, glas=HALLE, t=1.4 if vorn else 0.5)
            ab = 5.0 if vorn else 4.4
            f.danach.append(lambda u0=u0, u1=u1, ab=ab: [f.w.bar(GR, u0, u1, ab + 3.55 * j, ab + 3.55 * j + 1.5, 0, 0.12) for j in range(4)])
            for j in range(4):
                k = max(2, round((u1 - u0) / 1.35))
                f.offen('r', m, ab + 1.5 + 3.55 * j, u1 - u0, 2.0, cols=k, rows=(), rahmen=0x5f7a58, glas=GL if (i + j) % 3 else G, t=0.18, luft=0.01)
            if vorn:  # schräge Lamellen über dem Eingang
                f.danach.append(lambda u0=u0, u1=u1: [f.w.on(GR).face([f.w.P(u0, 5.0, 0.1), f.w.P(u1, 5.0, 0.1), f.w.P(u1, 3.7, -1.3), f.w.P(u0, 3.7, -1.3)], f.w.V(0, -1, 1))])
            k = 3 if u1 - u0 > 6 else 2
            for j in range(k):
                f.offen('r', u0 + (u1 - u0) * (j + 0.5) / k, 19.7, 1.7, 1.6, cols=2, rows=(), rahmen=0x55665a, t=0.35)
        for i in range(1, n):
            f.lisene('stein#b5b3aa', L * i / n, 0.55, -0.4, f.top, 0.55)
        f.band('stein#b5b3aa', f.top - 0.4, 0.4, 0.12)
    a.waende(regel)
    a.daecher(0x7f7d70, rand='blech#7f9382', attika=0.6, flach=0x7f7d70)
    for f in a.felder:  # Reihen von Sonnenkollektoren auf den Flügeln
        if f.L > 26 and f.top > 20 and f.n[0] + f.n[1] * 1.3 > 0 and f.side:
            for i in range(int(f.L / 7)):
                for t in (-3.6, -6.6):
                    p = [f.w.P(4 + 7 * i + e, f.top + 0.35 + h, t - q) for e, q, h in ((0, 0, 0), (5.6, 0, 0), (5.6, 1.6, 0.6), (0, 1.6, 0.6))]
                    b.on(SOLAR).face(p, (0, 1, 0))
    for i in range(3):
        W.fahne(b, -33 + 3.2 * i, 7, 11, ((0x1b1b1b, 0xb3202a, 0xd9a91f), (0x23459a,) * 3, (0xf0f0ec, 0x3a6fb0, 0xf0f0ec))[i], -0.3, quer=True)
    return a.fertig()


# ---------------------------------------------------------------- Bundesinstitut für Arzneimittel

def arznei():
    ST, HE, RA = 'stein#b6b3a8', 0xc9ccc8, 0x8d979a
    a = Amt('Arzneimittelinstitut')
    b = a.b

    def regel(f):
        f.mat = ST
        L = f.L
        if L < 1.5 or f.side == 0 and f.y0 > 15:
            return
        if f.y0 > 6 and f.top < 7.3 or f.top - f.y0 < 1.2:
            f.mat = 'blech#b9bfc0'
            return
        if L > 49 and L < 51 and f.richtung(-0.17, 1, 6):  # gläserne Eingangshalle
            f.offen('r', L / 2, max(0.2, f.y0 + 0.2), L - 7, f.eck - max(0.2, f.y0) - 1.2, cols=22, rows=(0.2, 0.4, 0.6, 0.8), rahmen=0x5d7370, glas='spiegel#4c6a68', t=0.25)
            return
        if f.y0 > 16:
            bandfenster(f, f.y0 + 0.6, 1.7, 0.4, 1.5, rahmen=RA)
            return
        if f.m[0] > 105 and L > 9 and f.m[1] > -40:
            f.offen('r', L / 2, 0.3, L - 2, f.eck - 3, cols=max(2, round(L / 1.6)), rows=(0.25, 0.5, 0.75), rahmen=0x5d7370, glas='spiegel#4c6a68', t=0.25)
        ab = 0.9 if f.y0 < 1 else f.y0 + 0.9
        n = max(1, round(L / 14))
        for j in range(6):
            y = ab + 3.75 * j
            if y + 2.0 > f.eck - 0.5:
                break
            for i in range(n):
                f.offen('r', L * (i + 0.5) / n, y, L / n - 0.8, 1.95, cols=max(1, round((L / n - 0.8) / 1.35)), rows=(), rahmen=RA, glas=G if (i + j) % 4 else 'spiegel#7f8f92', t=0.16)
            f.band('stein#9c9a90', y - 0.2, 0.06, 0.02)
        f.band(HE, f.eck - 0.25, 0.25, 0.15)
    a.waende(regel)
    a.daecher(lambda d: 0x74805f if d.flaeche > 250 else 0x8b8a82, rand=HE, attika=0.6, flach=0x8b8a82)
    for f in [f for f in a.felder if f.L > 70 and f.richtung(0, 1, 5) and 3 < f.y0 < 5]:
        for i in range(12):  # Stützenreihe unter der langen Straßenfront
            x, _, z = f.w.P(3 + 6.35 * i, 0, -0.6)
            b.on(0xd8dad6).tube([(x, -0.4, z), (x, f.y0, z)], 0.28, seg=10, caps=False)
        f.w.q(HALLE, 0.5, f.L - 0.5, 0.0, f.y0, -3.2)
        b.on('stein#9c9a90').face([f.w.P(0, f.y0, 0), f.w.P(f.L, f.y0, 0), f.w.P(f.L, f.y0, -3.3), f.w.P(0, f.y0, -3.3)], (0, -1, 0))
    for f in [f for f in a.felder if 49 < f.L < 51 and f.richtung(-0.17, 1, 6) and f.y0 < 5]:
        for i in range(7):
            x, _, z = f.w.P(3 + 7.3 * i, 0, -0.6)
            b.on(0xd8dad6).tube([(x, -0.4, z), (x, f.y0, z)], 0.3, seg=10, caps=False)
        f.w.q(HALLE, 0.5, f.L - 0.5, 0.0, f.y0, -3.0)
        f.w.bar(0xd8dad6, f.L * 0.5 - 5, f.L * 0.5 + 5, 3.5, 3.8, 0, 3.5)
    for d in groesste(a, 4, 15):
        b.klima(d.m[0], d.m[2], d.m[1], 3.2, 2.0, 1.5)
    return a.fertig()


# ---------------------------------------------------------------- Kongresshotel

def hotel():
    ST, HE, RA = 'stein#9b9686', 'stein#87826f', 0x46535c
    a = Amt('Kongresshotel')
    b = a.b
    X, Z, R = 23.4, -12.4, 8.2

    def regel(f):
        f.mat = ST
        L = f.L
        if f.y0 < 1:
            f.sockel('stein#6d6a60', 0.8, 0.08)
        y = max(1.6, f.y0 + 0.6)
        while y < f.eck - 0.8:  # Lagerfugen der Granitplatten
            f.band(HE, y, 0.09, 0.012, 0, L)
            y += 1.55
        if L < 2.5 or f.side == 0 and f.y0 < 7:
            return
        if f.top > 20:
            for j in range(4):
                yy = 8.4 + 3.35 * j
                if yy < f.y0 + 0.2:
                    continue
                f.reihe('r', yy, 1.3, 1.5, schritt=2.6, rand=0.6, cols=1, rows=(), rahmen=RA, t=0.2)
            f.offen('r', L / 2, 21.0, L - 0.6, 1.9, cols=max(1, round(L / 1.3)), rows=(), rahmen=RA, glas='spiegel#36506a', t=0.12) if L > 6 else None
            return
        if f.eck - f.y0 > 4 and f.y0 < 8:
            f.offen('r', L / 2, max(1.2, f.y0 + 0.8), L - 1.0, 2.6, cols=max(1, round(L / 1.6)), rows=(0.7,), rahmen=RA, glas=HALLE if f.n[1] > 0.5 else G, t=0.2) if L < 45 else [f.offen('r', L * (i + 0.5) / 5, 1.6, L / 5 - 1, 2.6, cols=6, rows=(0.7,), rahmen=RA, t=0.2) for i in range(5)]
            f.reihe('r', 8.0, 1.6, 1.2, schritt=3.6, cols=2, rows=(), rahmen=RA) if f.eck > 10 else None
        f.band(HE, f.eck - 0.4, 0.4, 0.15)
    a.waende(regel)
    a.daecher(0x8a877a, rand=HE, attika=0.6, flach=0x8a877a)
    # Gläserner Zylinder der Halle
    GL = 'spiegel#58788a'
    rundwand(b, X, Z, R, -0.4, 28.6, 24, GL, lambda w, i: [w.bar(0x9fb0b8, 0, 0.09, 0, 28.6, 0, 0.1, ends=False)] + [w.bar(0x9fb0b8, 0, w.L, 1.75 * k, 1.75 * k + 0.08, 0, 0.06, ends=False) for k in range(1, 17)])
    ringe(b, X, Z, 0xb9c2c6, [(R + 0.35, 28.3), (R + 0.35, 28.9), (R - 0.1, 28.95)], 32)
    ringe(b, X, Z, 'spiegel#4f6f86', [(R - 0.1, 28.6), (0.2, 30.4)], 24)
    # Vordach mit Rampe
    b.quader('blech#4f5f72', X - 13, X + 13, 4.6, 5.3, -4, 9.5)
    for x in (X - 12, X - 4, X + 4, X + 12):
        b.on(0x9fb0b8).tube([(x, -0.4, 8.6), (x, 4.6, 8.6)], 0.2, seg=8, caps=False)
    for f in [f for f in a.felder if f.L > 130 and f.top > 20]:
        schrift_an(f.w, 'KONGRESSHOTEL', f.L * 0.78, 24.3, 2.0, 'licht#3a6fc0', 0.17, 0.3)
        for i in range(int(f.L / 5.4)):  # Sonnenkollektoren
            u = 3 + 5.4 * i
            if abs(f.w.P(u + 2.4, 0)[0] - X) < R + 3:
                continue
            for t in (-3.5, -8.0, -12.5):
                b.on(SOLAR).face([f.w.P(u, 24.0, t), f.w.P(u + 4.9, 24.0, t), f.w.P(u + 4.9, 24.7, t - 3.4), f.w.P(u, 24.7, t - 3.4)], (0, 1, 0))
    for i in range(6):
        W.fahne(b, X - 26 + 2.6 * i, 13, 9, ((0x23459a,) * 3, (0x1b1b1b, 0xb3202a, 0xd9a91f), (0xf0f0ec, 0x3a6fb0, 0xf0f0ec))[i % 3], -0.3, quer=True)
    return a.fertig()


# ---------------------------------------------------------------- Villa Prieger

def prieger():
    RO, WE, ST = 'stoff#a84a35', 'stoff#e3e1d8', 'stein#b9ad97'
    a = Amt('Villa-Prieger')
    b = a.b
    weiss = lambda f: f.top < 8 or (f.m[0] < -8 and f.m[1] > -7)

    def regel(f):
        f.mat = WE if weiss(f) else RO
        L = f.L
        if f.top > 19 and not weiss(f):  # Dachgeschoss: Glas hinter umlaufendem Balkon
            f.poly = [(u, min(y, 16.2)) for u, y in f.poly]
            f.top, f.eck = 16.2, min(f.eck, 16.2)
        f.sockel(WE, 1.2, 0.06) if f.y0 < 0 else None
        gew = dict(gewaende=(ST, 0.28, 0.08), bank=ST, cols=2, rows=(0.68,), rahmen=0xe9e6dc)
        if weiss(f) and f.top > 8:
            for i in range(4):
                f.offen('r', L / 2, 5.4 + 3.6 * i, 1.1, 1.5, cols=1, rows=(), rahmen=0x77706a)
            return
        if L > 1.8:
            for y, h, st in ((1.7, 2.9, 'gerade'), (6.4, 2.8, 'giebel'), (11.4, 2.0, None)):
                if y + h < f.eck - 0.3 and y > f.y0:
                    f.reihe('r', y, 1.15, h, schritt=3.0, rand=0.5, sturz=(ST, st) if st else None, **gew)
        f.band(WE, f.eck - 0.3, 0.3, 0.12)
    a.waende(regel)
    a.daecher(lambda d: None if d.m[1] > 15 else 0x8a8d8c, rand=WE, attika=0.5)
    x0, x1, z0, z1 = -13.4, 4.4, -25.0, -3.6
    b.on(0x8a8d8c).face([(-14.6, 16.2, -2), (5.5, 16.2, -2), (5.5, 16.2, -26), (-14.6, 16.2, -26)], (0, 1, 0))
    for w in (Wand(b.on, (x0, z1), (x1, z1)), Wand(b.on, (x1, z1), (x1, z0)), Wand(b.on, (x1, z0), (x0, z0)), Wand(b.on, (x0, z0), (x0, z1))):
        w.q(G, 0, w.L, 16.2, 19.4)
        for i in range(round(w.L / 1.5) + 1):
            u = min(w.L - 0.05, 1.5 * i)
            w.bar(0x6f6a62, u, u + 0.06, 16.2, 19.4, 0, 0.05, ends=False)
    b.quader('holz#6f4f3c', -15.6, 6.6, 19.4, 19.75, -27.0, -2.0, True)
    b.on('holz#7d5a44').face([(-15.6, 19.4, -2), (6.6, 19.4, -2), (6.6, 19.4, -27), (-15.6, 19.4, -27)], (0, -1, 0))
    b.on('blech#a4abad').face([(-15.4, 19.78, -2.2), (6.4, 19.78, -2.2), (6.4, 19.78, -26.8), (-15.4, 19.78, -26.8)], (0, 1, 0))
    for w in b.haus(19.8, 23.8, -4.55, -14.05, 0):
        for y in (16.75, 17.2):
            w.bar(0x9aa1a3, 0, w.L, y, y + 0.04, -0.05, 0, ends=False)
        for i in range(round(w.L / 2) + 1):
            w.bar(0x9aa1a3, min(w.L - 0.04, 2.0 * i), min(w.L, 2.0 * i + 0.04), 16.2, 17.24, -0.05, 0, ends=False)
    b.quader(WE, -14.6, -9.6, 16.0, 22.4, -6.4, -2.4)  # Treppenturm mit Stabkrone
    for i in range(9):
        z = -6.2 + 0.46 * i
        b.on(0x55504a).tube([(-15.2, 23.3, z), (-8.8, 23.3, z)], 0.04, seg=4)
    for x in (-14.2, -10):
        b.on(0x55504a).tube([(x, 22.4, -6.2), (x, 23.3, -6.2)], 0.05, seg=4)
        b.on(0x55504a).tube([(x, 22.4, -2.6), (x, 23.3, -2.6)], 0.05, seg=4)
    return a.fertig()


# ---------------------------------------------------------------- St. Winfried

def winfried():
    ZI, BE = 'klinker#6f4d45', 'stein#b3afa4'
    a = Amt('Winfriedkirche')
    b = a.b
    X, Z = 10.2, -0.5

    def regel(f):
        L = f.L
        if f.top > 21:  # Glockenturm: neu unten
            return
        f.mat = ZI
        heim = f.m[0] > 14.9 and f.top < 9
        if heim:
            for y in (0.9, 4.6):
                f.reihe('r', y, 1.7, 1.7, schritt=3.2, cols=2, rows=(), rahmen=0x2f4a44, bank=BE) if L > 3 and f.y0 < 1 else None
            f.band(BE, 3.4, 0.7, 0.1)
            f.band(BE, f.top - 0.8, 0.8, 0.14)
            if L > 20 and f.n[1] > 0.9:
                f.danach.append(lambda: (f.w.bar(BE, 1, L - 1, 3.4, 4.6, 0, 1.6), f.w.bar(BE, 1, L - 1, 7.4, 8.6, 0, 1.6)))
            return
        if f.top > 14 and f.y0 < 3:
            f.offen('r', L / 2, 2.6, 0.75, f.top - 4.6, art='blei', mass=0x55504a, t=0.4) if L < 5 else None
            if L > 10:
                f.offen('r', L / 2, 12.6, L - 1.6, 1.4, cols=round(L / 1.2), rows=(), art='blei', mass=0x55504a, t=0.35)
                for i in range(1, 4):
                    f.offen('r', L * i / 4, 3.4, 0.5, 5.6, art='blei', mass=0x55504a, t=0.4)
        elif f.top < 10 and L > 3 and f.n[1] > 0.9:
            f.offen('r', L / 2, 1.6, min(L - 0.8, 5.4), 2.7, cols=5, rows=(), rahmen=0x3a3734, glas=HALLE, t=0.4)
        f.band(BE, f.eck - 0.7, 0.7, 0.12)
        f.band(BE, 4.9, 0.6, 0.1) if f.y0 < 3 and L > 3 else None
    a.waende(regel)
    a.daecher(lambda d: None if d.m[1] > 21 else 0x7c776c, rand=BE, attika=0.45, flach=0x7c776c)
    # Turm aus vier Sichtbetonscheiben, oben offen mit Glocken
    for s in (-1, 1):
        b.quader(BE, X + s * 2.0 - 0.3, X + s * 2.0 + 0.3, 1.0, 23.4, Z - 2.9, Z + 2.9)
        b.quader(BE, X - 1.7, X + 1.7, 1.0, 16.8, Z + s * 2.3 - 0.25, Z + s * 2.3 + 0.25)
        b.quader(BE, X - 1.7, X + 1.7, 21.6, 23.4, Z + s * 2.6 - 0.25, Z + s * 2.6 + 0.25)
    b.quader(BE, X - 1.7, X + 1.7, 23.0, 23.4, Z - 2.4, Z + 2.4)
    b.quader(BE, X - 1.7, X + 1.7, 16.6, 16.9, Z - 2.4, Z + 2.4)
    for z in (Z - 1.1, Z + 1.1):
        b.dreh('blech#7a6844', X, z, [(0.75, 18.6), (0.6, 19.0), (0.45, 19.8), (0.1, 20.0)], 12, False)
        b.on(0x3a3734).tube([(X - 1.7, 20.1, z), (X + 1.7, 20.1, z)], 0.08, seg=5)
    kreuz(b, X, 23.3, Z, 2.6, 0x3a3734)
    b.quader('blech#3f3a35', -5.2, 5.2, 4.3, 4.6, -1.0, 4.6)  # Vordach
    for x in (-4.8, 0, 4.8):
        b.on(0x3a3734).tube([(x, 1.0, 4.2), (x, 4.3, 4.2)], 0.08, seg=6, caps=False)
    return a.fertig()


# ---------------------------------------------------------------- Friedenskirche

def frieden():
    PU, BE, ZG = 'stoff#d8d0bd', 'stein#bdb8ab', 'ziegel#85604c'
    a = Amt('Friedenskirche')
    b = a.b

    def regel(f):
        if f.top > 25:
            return
        f.mat = PU
        f.sockel('stein#8a857b', 0.6, 0.06) if f.y0 < 0 else None
        if f.L > 4 and f.eck > 9 and f.y0 < 1:
            n = max(1, round((f.L - 1) / 2.4))
            for i in range(n):
                f.offen('r', 0.5 + (f.L - 1) * (i + 0.5) / n, 2.4, 1.1, 6.2, art='blei', mass=BE, gewaende=(BE, 0.16, 0.1), t=0.35)
        elif f.L > 2 and f.y0 < 1:
            f.reihe('r', 0.9, 1.4, 1.6, schritt=2.4, cols=2, rows=(), rahmen=0x6b5a48)
        f.band(BE, f.eck - 0.3, 0.3, 0.12)
    a.waende(regel)
    a.daecher(lambda d: None if d.m[1] > 25 else ZG if d.steil > 0.1 else 0x85847e, 0.7, 0.4, trauf=0x6f675b, rand=BE)
    b.quader(PU, -2.6, 2.6, -0.4, 22.0, -3.7, 0)
    for w in b.haus(5.2, 3.7, 0, -1.85, 0):
        w.bar(BE, 0, w.L, 21.7, 22.1, 0, 0.12)
        for i in range(3):
            w.q(DARK, w.L / 2 - 0.35, w.L / 2 + 0.35, 5 + 5 * i, 6.3 + 5 * i, 0.012)
        for u in (0, w.L / 2 - 0.13, w.L - 0.26):  # offenes Betongitter der Glockenstube
            w.bar(BE, u, u + 0.26, 22, 29.3, -0.26, 0)
        for y in (24.2, 26.6):
            w.bar(BE, 0, w.L, y, y + 0.22, -0.24, -0.02, back=True)
        w.bar(BE, 0, w.L, 29.1, 29.7, -0.4, 0.05, back=True)
    b.on('blech#8b9190').face([(-2.6, 29.7, 0), (2.6, 29.7, 0), (2.6, 29.7, -3.7), (-2.6, 29.7, -3.7)], (0, 1, 0))
    for x in (-1.2, 1.2):
        b.dreh('blech#7a6844', x, -1.85, [(0.7, 23.0), (0.55, 23.5), (0.4, 24.3), (0.1, 24.5)], 12, False)
    kreuz(b, 0, 29.6, -1.85, 3.6, 0x3a3734)
    return a.fertig()


# ---------------------------------------------------------------- Bürohäuser an der Allee

def lamellenbau(name):
    """Bürozeile mit weißen, senkrechten Betonstreben vor schmalen Fenstern (Friedrich-Ebert-Allee 71 bis 77)"""
    def bau():
        WE = 'stoff#dfe0dc'
        a = Amt(name)
        b = a.b

        def regel(f):
            f.mat = WE
            L = f.L
            if L < 2 or f.top - f.y0 < 3:
                return
            n = max(2, round(L / 1.35))
            ab = f.y0 if f.y0 > 2 else 0.3
            k = max(1, round((f.top - ab - 0.8) / 3.4))
            st = (f.top - ab - 0.8) / k
            for j in range(k):
                f.offen('r', L / 2, ab + st * j + 0.2, L - 0.5, st - 0.26, cols=n, rows=(), rahmen=0xdfe0dc, b=0.52, t=0.32)
            if f.richtung(0, 1, 10) and L > 24 and f.y0 < 1.5:  # Eingang mit dunklem Portal
                f.danach.append(lambda: (f.w.bar('stein#5c5a54', L * 0.3 - 4, L * 0.3 + 4, -0.4, 4.6, 0, 0.5), f.w.q(HALLE, L * 0.3 - 3.5, L * 0.3 + 3.5, 0.2, 4.2, 0.52)))
        a.waende(regel)
        a.daecher(lambda d: 0x858a72 if d.m[1] < 20 else 0xa3a29b, rand=0xe4e5e1, attika=0.5, flach=0xaaa89f)
        for d in groesste(a, 3):
            b.klima(d.m[0], d.m[2], d.m[1], 3.4, 2.2, 1.8)
            b.quader(0xb9bdbc, d.m[0] - 5, d.m[0] - 2.4, d.m[1], d.m[1] + 2.2, d.m[2] - 1.5, d.m[2] + 1.5)
        return a.fertig()
    return bau


def allee114():
    ST, RA = 'stein#c0b8a8', 0x9aa9b0
    GL = 'spiegel#8fa9b4'
    a = Amt('Allee-114')
    b = a.b
    strasse = lambda f: f.L > 50 and f.n[0] > 0.9 and f.top > 20

    def regel(f):
        f.mat = ST
        L = f.L
        if f.side == 5 or strasse(f):
            f.mat = 'stein#8d867a' if f.side == 5 else 'blech#a9b4b8'
        if strasse(f):
            p, q = L * 0.38, L * 0.55
            for u0, u1 in ((0.6, p), (q, L - 0.6)):
                for j in range(4):
                    f.offen('r', (u0 + u1) / 2, 7.7 + 3.5 * j, u1 - u0, 3.2, cols=round((u1 - u0) / 1.45), rows=(0.3,), rahmen=RA, glas=GL if j % 2 else 'spiegel#7a949f', t=0.1)
            f.danach.append(lambda: (f.w.q(0x1f2f7a, p, p + 3.4, 4.2, 22.2, 0.35), f.w.bar(0x1f2f7a, p, q, 21.6, 22.4, 0, 0.5), f.w.bar(0x1f2f7a, q - 0.4, q, 4.2, 22.2, 0, 0.5), f.w.q(HALLE, p + 3.4, q - 0.4, 0.2, 21.6, 0.02),
                                     [f.w.bar(RA, p + 3.4 + 1.4 * i, p + 3.46 + 1.4 * i, 0.2, 21.6, 0.02, 0.1, ends=False) for i in range(1, int((q - p - 4) / 1.4) + 1)]))
            return
        if L < 2.4 or f.side in (0, 5):
            return
        ab = 1.2 if f.y0 < 1 else f.y0 + 0.8
        for j in range(7):
            y = ab + 3.5 * j
            if y + 1.9 > f.eck - 0.6:
                break
            bandfenster(f, y, 1.8, 0.7, 1.45, rahmen=RA, t=0.2)
        f.band('stein#a89f8e', f.eck - 0.4, 0.4, 0.12)
    a.waende(regel)
    a.daecher(0x8f8f88, rand='stein#a89f8e', attika=0.5, flach=0x8f8f88)
    for f in [f for f in a.felder if strasse(f)]:  # Säulen, schwebendes Flugdach auf Stützen
        for i in range(9):
            x, _, z = f.w.P(1.5 + (f.L - 3) * i / 8, 0, -0.5)
            b.on('stoff#dedcd2').tube([(x, -0.4, z), (x, f.y0, z)], 0.4, seg=10, caps=False)
            x, _, z = f.w.P(1.5 + (f.L - 3) * i / 8, 0, -1.2)
            b.on(0x9aa3a6).tube([(x, 24.6, z), (x, 27.4, z)], 0.16, seg=6, caps=False)
            x, _, z = f.w.P(1.5 + (f.L - 3) * i / 8, 0, -9)
            b.on(0x9aa3a6).tube([(x, 24.6, z), (x, 27.8, z)], 0.16, seg=6, caps=False)
        P = lambda u, y, t: f.w.P(u, y, t)
        for y, n in ((27.4, -1), (27.85, 1)):
            b.on('blech#8d8c86').face([P(-2, y, 3.6), P(f.L + 2, y, 3.6), P(f.L + 2, y + 0.5, -11), P(-2, y + 0.5, -11)], (0, n, 0))
        f.w.bar('blech#a3a29b', -2, f.L + 2, 27.4, 27.85, 3.55, 3.65)
        for u, e in ((-2, -1), (f.L + 2, 1)):
            b.on('blech#a3a29b').face([P(u, 27.4, 3.6), P(u, 27.85, 3.6), P(u, 28.35, -11), P(u, 27.9, -11)], f.w.V(e, 0, 0))
    for i, z in enumerate((-20, -23, -26)):
        W.fahne(b, 34, z, 8.5, ((0x1b1b1b, 0xb3202a, 0xd9a91f), (0xf0f0ec, 0x2c4a9a, 0xf0f0ec), (0x23459a,) * 3)[i], -0.3, quer=True)
    return a.fertig()


def allee32():
    HE, RA = 0xd3d7d4, 0x9da8aa
    a = Amt('Allee-32')
    b = a.b

    def regel(f):
        f.mat = 0xc3c8c6
        L = f.L
        if L < 0.4 or f.top - f.y0 < 2:
            return
        ab = max(0.2, f.y0 + 0.2)
        k = max(1, round((f.eck - ab - 0.5) / 3.65))
        st = (f.eck - ab - 0.5) / k
        for j in range(k):
            f.offen('r', L / 2, ab + st * j + 0.1, L - 0.16, st - 0.75, cols=max(1, round(L / 1.4)), rows=(0.28,), rahmen=RA, glas=HALLE if j == 0 and f.y0 < 1 else ('spiegel#6f8a92', G, 'spiegel#86a0a8')[j % 3], t=0.12, luft=0.03)
            f.band(HE, ab + st * (j + 1) - 0.62, 0.42, 0.35, 0, L)
    a.waende(regel)
    a.daecher(0x7a6a62, rand=HE, attika=0.6, flach=0x7a6a62)
    for d in groesste(a, 3):
        for q in range(3):
            i = q * len(d.ring) // 3
            b.klima(d.m[0] * 0.4 + d.ring[i][0] * 0.6, d.m[2] * 0.4 + d.ring[i][2] * 0.6, d.m[1], 3.2, 2.0, 1.6)
    return a.fertig()


def steinhof(name, dach):
    """Vierflügelbau aus hellem Naturstein mit Fensterbändern (Friedrich-Ebert-Allee 38 und 40)"""
    def bau():
        ST, RA, HE = 'stein#c2b9aa', 0x46555c, 0xb9c0c0
        a = Amt(name)
        b = a.b

        def regel(f):
            f.mat = ST
            f.poly = [(u, min(y, dach)) for u, y in f.poly]
            f.top, f.eck = min(f.top, dach), min(f.eck, dach)
            L = f.L
            if f.top - f.y0 < 1:
                f.mat = None
                return
            if L < 2.4 or f.y0 > 5:
                return
            if 18 < L < 19 or (L < 5 and f.eck > 12):  # gläserne Treppenhäuser an den Ecken
                f.offen('r', L / 2, 0.3, L - 0.7, f.eck - 1.0, cols=max(2, round(L / 1.4)), rows=(0.2, 0.4, 0.6, 0.8), rahmen=0x6f8288, glas='spiegel#5f7c86', t=0.2)
                return
            n = max(1, round(L / 11))
            for j in range(4):
                y = 0.5 + 4.1 * j
                if y + 2.4 > f.eck - 0.3:
                    break
                for i in range(n):
                    u, br = L * (i + 0.5) / n, L / n - 1.3
                    if j == 3 or br < 3:
                        for q in range(4):
                            f.offen('r', u - br / 2 + br * (q + 0.5) / 4, y + 0.3, br / 4 - 0.6, 1.6, cols=1, rows=(), rahmen=RA, t=0.22) if br > 3 else None
                    else:
                        f.offen('r', u, y, br, 2.6 if j == 0 else 1.95, cols=round(br / 1.3), rows=(0.7,) if j == 0 else (), rahmen=RA, t=0.22)
                f.band('stein#a59c8c', y - 0.55, 0.05, 0.015)
            f.offen('k', L - 1.6, f.eck - 2.6, 1.3, 0, cols=1, rows=(), rahmen=RA, gewaende=('stein#a59c8c', 0.15, 0.05)) if L > 40 else None
            f.band(HE, f.eck - 0.2, 0.2, 0.7)
        a.waende(regel)
        for s in (s for h in a.haus for s in h['solids']):
            W.deckel(b.on, 0x8d8c84, [tuple(p) for p in s['ring']], min(s['top'], dach) + 0.02)
        for f in [f for f in a.felder if f.L > 40 and f.richtung(0, 1, 5)]:
            for i, u in enumerate((8, 14, 20)):  # blaue Stelen am Platz
                x, _, z = f.w.P(u, 0, 3.2)
                b.on('blech#6b78a8').tube([(x, -0.6, z), (x, 7.4, z)], 0.26, seg=10)
        return a.fertig()
    return bau


def allee63():
    ST, HE, RA = 'stein#b39f85', 'stein#9a8a74', 0x3f3a35
    a = Amt('Allee-63')
    b = a.b

    def regel(f):
        f.mat = ST
        L = f.L
        if L < 2 or f.side == 0:
            return
        n = max(1, round(L / 4.6))
        for y, h in ((0.5, 2.6), (4.3, 2.3), (7.8, 2.3), (11.3, 1.4)):
            if y + h > f.eck - 0.4 or y < f.y0:
                continue
            for i in range(n):
                f.offen('r', L * (i + 0.5) / n, y, min(3.0, L / n - 1.0), h, cols=3, rows=(0.3,) if h > 2 else (), rahmen=RA, t=0.35)
        for y in (3.6, 7.1, 10.6):
            f.band(HE, y, 0.05, 0.02) if y < f.eck else None
        f.band(HE, f.eck - 0.5, 0.5, 0.1)
        if f.richtung(0, 1, 15) and L > 8:
            for e in (0.28, 0.72):
                f.danach.append(lambda u=L * e: (f.w.poly('blech#5a625f', [(u - 1.8, 3.1), (u + 1.8, 3.1), (u, 4.1)], 1.4), f.w.on('blech#6b7370').face([f.w.P(u - 1.8, 3.1, 0), f.w.P(u, 4.1, 0), f.w.P(u, 4.1, 1.4), f.w.P(u - 1.8, 3.1, 1.4)], f.w.V(-1, 1, 0)), f.w.on('blech#6b7370').face([f.w.P(u + 1.8, 3.1, 0), f.w.P(u, 4.1, 0), f.w.P(u, 4.1, 1.4), f.w.P(u + 1.8, 3.1, 1.4)], f.w.V(1, 1, 0))))
    a.waende(regel)
    a.daecher(0x8b8a82, rand=HE, attika=0.4, flach=0x8b8a82)
    return a.fertig()


if __name__ == '__main__':
    W.schreibe({'Bundeskanzleramt': kanzleramt, 'Umweltministerium': umwelt, 'Arzneimittelinstitut': arznei, 'Kongresshotel': hotel, 'Villa-Prieger': prieger, 'Winfriedkirche': winfried, 'Friedenskirche': frieden,
                **{f'Allee-{n}': lamellenbau(f'Allee-{n}') for n in (71, 73, 75, 77)}, 'Allee-114': allee114, 'Allee-32': allee32, 'Allee-38': steinhof('Allee-38', 18.8), 'Allee-40': steinhof('Allee-40', 18.0), 'Allee-63': allee63}, 'bundesviertel.bin')
