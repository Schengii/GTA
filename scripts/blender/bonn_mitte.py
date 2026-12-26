"""Bonner Innenstadt und Nordstadt: Haus der Bildung, Museen, Gericht, Collegien, Bäder, Kaufhäuser, Römerkran. Maße amtlich (`bonn_amt.py`), Schmuck nach Fotos."""
import math
import random

import bonn_werk as W
from autos import TAU
from bauwerk import DARK, G, GOLD, WHITE, Bau, Wand, schrift
from bonn_amt import SCHIEFER, Amt, Feld, fassade, kreuz, turmuhr, umriss
from bonn_kirchen import dachreiter, fiale, wimperg

SPR = dict(cols=2, rows=(0.33, 0.66))


def laden(f, y0=0.15, h=3.0, breit=3.4, rahmen=0x2c2f33, glas='halle', luft=0.3, tuer=True):
    """Schaufenster im Erdgeschoss, jedes dritte mit Eingang"""
    if f.L < 2.5 or f.y0 > 1 or f.side == 0:
        return
    n = max(1, round((f.L - luft) / breit))
    b = (f.L - luft) / n
    for i in range(n):
        f.offen('r', luft / 2 + b * (i + 0.5), y0, b - luft, h, art='glastuer' if tuer and i % 3 == n // 2 % 3 else 'fenster', cols=2, rows=(0.8,), rahmen=rahmen, glas=glas, t=0.35, luft=0.05)


def markise(w, u0, u1, y, farbe, tief=1.3, hell=0xe9e6dd):
    n = max(2, round((u1 - u0) / 0.4))
    for i in range(n):
        a, b = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
        w.on(farbe if i % 2 else hell).face([w.P(a, y, 0.05), w.P(b, y, 0.05), w.P(b, y - 0.55, tief), w.P(a, y - 0.55, tief)], w.V(0, 1, 0.5))
        w.on(farbe if i % 2 else hell).face([w.P(a, y - 0.55, tief), w.P(b, y - 0.55, tief), w.P(b, y - 0.78, tief), w.P(a, y - 0.78, tief)], w.V(0, 0, 1))
        w.on(farbe).face([w.P(a, y - 0.03, 0.05), w.P(b, y - 0.03, 0.05), w.P(b, y - 0.58, tief), w.P(a, y - 0.58, tief)], w.V(0, -1, -0.5))


def bandfenster(f, y, h, rand=0.4, feld=1.3, rahmen=0xd9dad6, t=0.18, glas=G, u0=None, u1=None):
    """Fensterband über die ganze Wandbreite"""
    a, b = rand if u0 is None else u0, f.L - rand if u1 is None else u1
    if b - a < 0.6:
        return
    f.offen('r', (a + b) / 2, y, b - a, h, cols=max(1, round((b - a) / feld)), rows=(), rahmen=rahmen, glas=glas, t=t)


# ---------------------------------------------------------------- Haus der Bildung

def hausderbildung():
    GE, GR, HE = 'stoff#dcb15f', 'stein#8d877c', 'stein#b9b2a4'
    a = Amt('Haus-der-Bildung')
    b = a.b
    gew = dict(gewaende=(HE, 0.2, 0.05), t=0.2, **SPR)

    def regel(f):
        if f.y0 > 12:
            f.mat = GE
            return
        hell = f.side != 0
        if f.y0 > 5:  # über der Durchfahrt
            fassade(f, GE, [(9.4, 2.1, 1.25), (13.0, 1.9, 1.25)], 2.7, was=gew, trauf=(HE, 0.7, 0.55), alle=True)
            f.band(HE, 12.2, 0.2, 0.12)
            return
        u, o = f.geteilt(5.3)
        portal = abs(f.m[0] - 25.4) < 0.5 and f.richtung(0, 1, 10)
        if u:
            fassade(u, GR, [] if portal else [(1.6, 2.2, 1.25)], 2.75, was=gew, sockel=('stein#6f6a61', 0.8, 0.12))
            if portal:
                u.offen('b', 3.2, 1.3, 1.9, 3.7, art='tuer', t=0.5, tuer=0x4a2d1e, laib=HE)
                u.offen('r', 6.3, 1.6, 1.25, 2.2, **gew)
            u.fugen('stein#6f6a61', 1.1, 5.0, 0.42)
            u.band(HE, 5.15, 0.3, 0.16)
        if o:
            fassade(o, GE, [(5.9, 2.2, 1.25), (9.4, 2.1, 1.25), (13.0, 1.9, 1.25)], 2.75, was=gew, trauf=(HE, 0.7, 0.55))
            o.band(HE, 12.2, 0.2, 0.12)
        if portal:
            w = f.w
            for e in (-1, 1):
                x, _, z = w.P(3.2 + e * 1.75, 0, 0.55)
                b.saeule('stein#b3a893', x, z, 0.9, 5.3, 0.27, 12, False)
                w.bar(GR, 3.2 + e * 1.75 - 0.45, 3.2 + e * 1.75 + 0.45, -0.4, 0.9, 0, 1.0, bottom=False)
                w.bar(HE, 3.2 + e * 1.75 - 0.5, 3.2 + e * 1.75 + 0.5, 5.3, 6.0, 0, 1.0)
                p, q = sorted(((3.2 + e * 2.35, 6.0), (3.2 + e * 0.9, 7.1)))  # gesprengter Giebel
                w.poly(HE, [p, q, (q[0], q[1] + 0.35), (p[0], p[1] + 0.35)], 0.95)
                w.on(HE).face([w.P(p[0], p[1] + 0.35, 0.95), w.P(q[0], q[1] + 0.35, 0.95), w.P(q[0], q[1] + 0.35, 0), w.P(p[0], p[1] + 0.35, 0)], (0, 1, 0))
                w.on(HE).face([w.P(*p, 0.95), w.P(*q, 0.95), w.P(*q, 0), w.P(*p, 0)], (0, -1, 0))
                b.dreh(HE, x, z, [(0.2, 6.9), (0.14, 7.1), (0.34, 7.5), (0.3, 7.9), (0.12, 8.1), (0.05, 8.5)], 8)
            w.bar(HE, 3.2 - 2.2, 3.2 + 2.2, 5.6, 5.75, 0, 0.9)
            for i in range(8):
                w.bar('stein#77736a', 1.6, 4.8, -0.4, 1.3 * (8 - i) / 8, 0, 1.4 + 0.32 * i, bottom=False)
            for e, u0 in ((-1, 1.35), (1, 5.05)):
                w.bar(HE, u0 - 0.2, u0 + 0.2, -0.4, 1.9, 0, 3.4, bottom=False)
            W.baluster(b, w, -3.2, 1.1, 0.9, 1.0, HE, o=1.3)
            w.bar(GR, -3.2, 1.1, -0.4, 0.9, 0, 1.5, bottom=False)
    a.waende(regel)
    a.daecher(SCHIEFER, 0.35, 0.1, trauf=0xb9b2a4)
    for d in a.dach:
        if d.steil > 0.3 and d.flaeche > 24 and d.y0 > 15:
            n = max(1, int(max(math.dist(p, q) for p, q in zip(d.ring, d.ring[1:]) if abs(p[1] - q[1]) < 0.4) / 4.2)) if any(abs(p[1] - q[1]) < 0.4 for p, q in zip(d.ring, d.ring[1:])) else 0
            if n:
                a.gauben(d, [(i + 0.5) / n for i in range(n)], 1.3, 1.5, SCHIEFER, ein=0.9, bogen=0.12, seite=SCHIEFER)
    # Hauben der beiden Ecktürme, eine mit Uhr
    for x, z, uhr in ((13.4, -7.0, True), (-37.0, -16.5, False)):
        b.dreh(SCHIEFER, x, z, [(5.4, 16.6), (5.3, 18.2), (4.8, 20.0), (3.6, 21.6), (1.6, 22.7), (0.3, 23.1), (0.12, 24.4)], 12, False)
        b.on(GOLD).ellipsoid((x, 24.6, z), (0.25, 0.25, 0.25), 7, 5)
        if uhr:
            w = Wand(b.on, (x - 2, z + 4.7), (x + 2, z + 4.7))
            w.bar(0x7d3a30, 0.6, 3.4, 17.3, 20.0, -1.6, 0.5)
            W.uhr(w, 2.0, 18.65, 1.05, 0.52, blatt=0x22242a)
    return a.fertig()


# ---------------------------------------------------------------- Stadtmuseum

def stadtmuseum():
    TR, KA = 'stein#b5b0a3', 0xc9ccc8
    a = Amt('Stadtmuseum')

    def regel(f):
        f.mat = TR
        if f.y0 > 1 or f.side == 0:
            return
        if f.richtung(0, 1, 10):
            links = f.m[0] < 5
            if links:
                f.offen('r', 5.0, 0.0, 6.4, 3.6, art='dunkel', t=1.6)
                bandfenster(f, 7.2, 1.35, u0=13.5, u1=f.L - 0.3, rahmen=KA)
                bandfenster(f, 11.6, 1.35, u0=13.5, u1=f.L - 0.3, rahmen=KA)
                for i in range(4):
                    f.offen('r', 11.2 + 4.4 * i, 0.15, 4.0, 3.1, art='glastuer' if i == 1 else 'fenster', cols=3, rows=(0.75,), rahmen=0x2c2f33, glas='halle', t=0.3)
                f.danach.append(lambda: markise(f.w, 9.2, 26.6, 4.3, 0x3f6f9a, hell=0x4a7ba6))

                def relief():  # gefaltete Blechplastik über der Einfahrt
                    for i in range(9):
                        u, h = 3.4 + 0.62 * i, 3.0 + 1.2 * math.sin(i * 1.7)
                        f.on('blech#8f969a').face([f.w.P(u, 8 - h * 0.2, 0.08), f.w.P(u + 0.36, 8 - h * 0.25, 0.55), f.w.P(u + 0.36, 8 + h, 0.55), f.w.P(u, 8 + h * 0.95, 0.08)], f.w.V(-1, 0, 1))
                        f.on('blech#b9bfc2').face([f.w.P(u + 0.36, 8 - h * 0.25, 0.55), f.w.P(u + 0.62, 8 - h * 0.2, 0.1), f.w.P(u + 0.62, 8 + h * 0.95, 0.1), f.w.P(u + 0.36, 8 + h, 0.55)], f.w.V(1, 0, 1))
                f.danach.append(relief)
            else:
                bandfenster(f, 7.2, 1.35, rahmen=KA)
                bandfenster(f, 11.6, 1.35, rahmen=KA)
                laden(f, 0.15, 3.2, 3.8)
                f.danach.append(lambda: f.w.bar(0x55585a, 2, f.L - 3, 3.7, 4.0, 0, 2.6))
            f.fugen('stein#9a9587', 5.0, 15.4, 0.95, stoss=1.9)
            f.band(0x8f8a7e, 4.4, 0.1, 0.05)
        else:
            bandfenster(f, 7.2, 1.35, rahmen=KA)
            bandfenster(f, 11.6, 1.35, rahmen=KA)
    a.waende(regel)
    a.daecher('blech#8b8f90', 0.2, 0.1, rand=0x8f9294, attika=0.35)
    a.b.klima(24, -8, 16)
    a.b.klima(-6, -7, 16.1)
    return a.fertig()


# ---------------------------------------------------------------- Viktoriabad

def viktoriabad():
    BE = 'stein#b3b1a8'
    a = Amt('Viktoriabad')
    z = random.Random(26)

    def regel(f):
        f.mat = BE
        if f.richtung(0, 1, 10) and f.y0 < 1 and f.L > 30:  # farbige Glaswand der Schwimmhalle, frei gestaltet
            f.offen('r', f.L / 2, 2.4, 27.2, 8.4, art='offen', t=0.3)
            f.fugen('stein#97958c', 0.4, 13.0, 1.05, stoss=2.6)

            def glaswand():
                w, u0, cols, rows = f.w, f.L / 2 - 13.6, 26, 9
                b, h = 27.2 / cols, 8.4 / rows
                for i in range(cols):
                    for j in range(rows):
                        k = z.random()
                        tief = j + 2.2 * math.sin(i * 0.5) + 1.3 * math.sin(i * 1.3)
                        m = 'licht#e8b44a' if tief < 2.2 and k < 0.75 else 0xb9802e if k < 0.45 else 0x2c3f38 if k < 0.75 else 0x8a5a24
                        if i in (3, 4, 19, 20, 25) and k < 0.7:
                            m = 0x9a3324
                        x, y = u0 + b * i, 2.4 + h * j
                        w.q(m, x, x + b, y, y + h, -0.28)
                        for _ in range(2):  # Linienzüge wie Leitungen
                            v, l = y + h * z.uniform(0.15, 0.85), z.uniform(0.3, 1)
                            w.q(0x1f2f33 if m != 0x2c3f38 else 0xc08f3a, x + b * (1 - l) / 2, x + b * (1 + l) / 2, v - 0.05, v + 0.05, -0.27)
                        v = x + b * z.uniform(0.2, 0.8)
                        w.q(0x1f2f33 if m != 0x2c3f38 else 0xc08f3a, v - 0.05, v + 0.05, y, y + h * z.uniform(0.4, 1), -0.268)
                for i in range(cols + 1):
                    w.bar(0xc9cbc8, u0 + b * i - 0.03, u0 + b * i + 0.03, 2.4, 10.8, -0.28, -0.18, top=False, bottom=False)
                for j in range(rows + 1):
                    w.bar(0xc9cbc8, u0, u0 + 27.2, 2.4 + h * j - 0.03, 2.4 + h * j + 0.03, -0.28, -0.17, ends=False)
                r = [(u0 + 7.2 + 1.5 * math.cos(TAU * k / 14), 9.2 + 1.3 * math.sin(TAU * k / 14)) for k in range(14)]
                w.poly(0xb03425, r, -0.262)
            f.danach.append(glaswand)
            f.band(0x8f9294, 13.1, 0.3, 0.06)
        elif f.eck > 5 and f.y0 < 1 and f.L > 4:
            bandfenster(f, 3.4, 2.2, rahmen=0x4a4e50)
    a.waende(regel)
    a.daecher(0x6f7274, 0.2, 0.1, rand='stein#b9b7ae', attika=0.4)
    for x, zz in ((-12, -24), (6, -30), (-8, -40)):
        a.b.klima(x, zz, 6.9)
    return a.fertig()


# ---------------------------------------------------------------- Landgericht

def landgericht():
    HE, DU, BR = 'stein#cdc6b6', 'stein#a59e8d', 'stein#a38e6b'
    a = Amt('Landgericht')
    b = a.b

    def neu(f):
        f.mat = 'blech#c9cdcc'
        if f.y0 > 20 or f.L < 2:
            return
        for y in (0.6, 5.2, 9.8, 14.0, 17.4):
            if f.y0 < y:
                bandfenster(f, y, 2.9 if y < 14 else 2.4, rahmen=0x8f9798, feld=1.5, glas='halle' if y < 5 else G)

    def regel(f):
        if f.h == 0:
            return neu(f)
        if f.m[1] > -1.7 and f.top < 11:  # Säulenhalle statt Quader
            return
        if f.m[1] > -2 and abs(f.m[0]) < 6 and f.y0 < 1 and f.L < 2:
            return
        if f.m[0] > 25 and f.m[1] < -27 and f.top < 19.5 and f.m[0] < 42 or f.top < 8 or (f.m[0] > 40 and f.m[1] < -40):
            fassade(f, 'stoff#dcd9d0', [(y, 1.7, 1.6, 'r', dict(cols=2, rows=())) for y in (1.6, 5.1, 8.6, 12.1, 15.4)], 3.0, trauf=('blech#aeb3b4', 0.3, 0.25), alle=True)
            return
        if f.m[0] > 34:  # Sandsteinflügel
            fassade(f, BR, [(1.4, 1.4, 1.3, 'r'), (5.0, 3.0, 1.35, 'g'), (10.4, 3.0, 1.35, 'g'), (15.6, 2.9, 1.35, 'r', dict(cols=2, rows=(0.66,)))], 3.1, was=dict(gewaende=('stein#8f7a58', 0.24, 0.06), t=0.35, **SPR), sockel=('stein#857253', 1.2, 0.14), trauf=('stein#8f7a58', 0.8, 0.5), baender=[('stein#8f7a58', 9.4, 0.3, 0.16), ('stein#8f7a58', 14.6, 0.25, 0.14)])
            f.fugen('stein#8a7655', 1.7, 9.2, 0.5)
            return
        hoch_ = f.top > 22
        stock = [(1.2, 0.9, 0.9, 'r', dict(cols=1, rows=())), (4.4, 2.9, 1.0, 'b', dict(paar=1.18)), (10.6, 3.3, 1.0, 'b', dict(paar=1.18)), (15.9, 2.9, 0.95, 'b', dict(paar=1.18))]
        if hoch_:
            stock.append((20.0, 1.7, 0.9, 'b', dict(paar=3)))
        front = f.richtung(0, 1, 10) and abs(f.m[0]) < 1
        if front:
            stock = stock[2:]
        fassade(f, HE, stock, 3.3, rand=0.7, was=dict(gewaende=(HE, 0.22, 0.09), t=0.4, cols=2, rows=(0.66,), rahmen=0x5a4a3c), sockel=(HE, 2.6, 0.18), trauf=(HE, 1.1, 0.75), alle=f.L > 4, baender=[(HE, 8.9, 0.45, 0.3), (HE, 14.6, 0.35, 0.22)] + ([(HE, 19.2, 0.3, 0.2)] if hoch_ else []))
        if front:
            for e in (-3.0, 0, 3.0):
                f.offen('r', f.L / 2 + e, 0.5, 2.1, 6.4, art='glastuer', rahmen=0x4a3423, t=0.5, glas='halle')
        f.fugen(DU, 2.7, 14.4, 0.62)
    a.waende(regel)
    a.daecher(lambda d: 'blech#8f999e' if d.steil > 0.14 else 0x77797a, 0.45, 0.2, trauf=0xb9b2a2, attika=0.4, rand=HE)
    # Säulenhalle mit Gebälk
    for x in (-4.4, -1.5, 1.5, 4.4):
        b.saeule(HE, x, -0.55, 0.45, 8.6, 0.55, 16)
    b.quader(HE, -5.6, 5.6, 8.6, 9.7, -1.6, 0.15, True)
    b.quader(HE, -6.1, 6.1, 9.7, 10.1, -1.6, 0.65, True)
    b.quader(HE, -5.7, 5.7, 10.1, 10.6, -1.6, 0.2)
    schrift(b.on, 0x6f6757, 'LANDGERICHT', lambda u, v: (u, 8.95 + v, 0.17), (0, 0, 1), 0.5)
    b.treppe('stein#8f8b82', -6.6, 6.6, -1.6, 4, 0.55, 0.12)
    # Glasdach über der Halle des Neubaus
    m = (3.3, -59.2)
    for d in a.dach:
        if d.h == 0 and d.y1 > 23:
            for k in range(1, 9):
                p, q = d.ring[0], d.ring[1]
            s = max(d.ring, key=lambda v: v[1])
            u = [v for v in d.ring if v is not s]
            for k in range(9):
                t = k / 8
                v = tuple(u[0][i] * (1 - t) + u[-1][i] * t for i in range(3))
                b.on(0xdfe4e4).tube([(v[0], v[1] + 0.2, v[2]), (s[0], s[1] + 0.2, s[2])], 0.06, seg=4, caps=False)
            b.on('spiegel#7fa9b5').face([(v[0], v[1] + 0.17, v[2]) for v in d.ring], tuple(d.n))
    return a.fertig()


def amtsgericht():
    WE, GL = 'blech#d3d6d5', 'spiegel#6f9a90'
    a = Amt('Amtsgericht')
    b = a.b

    def regel(f):
        f.mat = WE
        if f.y0 > 9 and f.top < 23:
            if f.L > 0.9:
                for y in (10.9, 14.0, 17.0, 20.0):
                    n = max(1, round(f.L / 1.55))
                    for i in range(n):
                        f.offen('r', f.L * (i + 0.5) / n, y, f.L / n - 0.35 if f.L / n < 1.9 else 1.3, 1.7, cols=1, rows=(), rahmen=0x44494c, t=0.16, luft=0.06)
            f.band(0xb4b9b9, 22.0, 0.35, 0.1)
        elif f.y0 > 20:
            bandfenster(f, 22.8, 2.3, rahmen=0x9aa1a3)
        elif f.side in (5, 6) or f.y0 < 1:
            f.mat = 0xaeb4b2
            for y in (0.3, 5.0):
                n = max(1, round(f.L / 1.9))
                for i in range(n):
                    if f.top > y + 4.4 and f.L > 1:
                        f.offen('r', f.L * (i + 0.5) / n, y, f.L / n - 0.1, 4.4, cols=2, rows=(0.25, 0.5, 0.75), rahmen=0x5f8f84, glas='halle', t=0.12, luft=0.03)
    a.waende(regel)
    a.daecher(lambda d: 0x7b7d72 if d.steil < 0.14 else 'blech#9aa1a3', 0.9, 0.5, attika=0.3, rand=0xb4b9b9)
    f0 = [f for f in a.felder if f.y0 > 9 and f.top < 23 and f.richtung(0, 1, 25)]
    for f in f0:  # Rundstützen unter dem Überhang, Untersicht
        n = max(1, round(f.L / 5.2))
        for i in range(n):
            x, _, z = f.w.P(f.L * (i + 0.5) / n, 0, -0.55)
            b.dreh('stein#c4c4bd', x, z, [(0.32, -0.8), (0.32, 9.9)], 12, False)
        f.on(WE).face([f.w.P(0, 9.9, 0), f.w.P(f.L, 9.9, 0), f.w.P(f.L, 9.9, -2.2), f.w.P(0, 9.9, -2.2)], (0, -1, 0))
        if f.L > 10 and f.m[0] > -10:
            for k in range(int(f.L / 1.2)):  # Sonnenschutzlamellen der Dachkante
                f.w.bar(0xaab0b1, 1.2 * k + 0.1, 1.2 * k + 0.2, 25.2, 25.35, -1.8, 1.1)
            for o in (-0.6, 0.2, 1.0):
                f.w.bar(0xaab0b1, 0, f.L, 25.35, 25.42, o, o + 0.25)
    for x in (30, 34):
        b.dreh('blech#b9bfc0', x, -8, [(0.9, 26), (0.9, 28.6), (1.05, 28.7), (1.05, 29.2), (0.2, 29.5)], 12, False)
    return a.fertig()


# ---------------------------------------------------------------- Collegium Leoninum

def leoninum():
    ZI, ST = 'klinker#84594a', 'stein#c2b394'
    a = Amt('Collegium-Leoninum')
    b = a.b
    neu = lambda f: f.m[0] > 24 and f.m[1] < 27.5 or (f.m[0] > 3 and f.m[1] < -30)

    def regel(f):
        if neu(f) or f.top < 11:
            fassade(f, 'stoff#d8d0bd', [(y, 1.8, 1.7, 'r', dict(cols=2, rows=())) for y in (0.9, 4.0, 7.1, 10.2, 13.0)], 3.2, trauf=('blech#9aa1a3', 0.25, 0.2), alle=f.y0 < 1)
            return
        st = [(1.2, 2.9, 1.25, 'b', dict(cols=2, rows=(0.62,))), (5.4, 2.4, 1.2, 'g'), (9.0, 2.4, 1.2, 'g'), (12.5, 2.0, 0.8, 'b', dict(paar=1.25, cols=1))]
        fassade(f, ZI, st, 3.1, was=dict(gewaende=(ST, 0.2, 0.04), t=0.3, bank=ST, cols=2, rows=(0.66,)), sockel=('stein#8f8571', 0.9, 0.12), alle=f.y0 < 1 and f.L > 4)
        for y in (4.6, 8.3, 11.8):
            f.band(ST, y, 0.22, 0.09)
        for y in (2.4, 6.6, 10.2, 13.4):  # Werksteinstreifen an den Kanten
            for u0, u1 in ((0, 0.5), (f.L - 0.5, f.L)):
                if f.L > 2.5 and f.y0 < y:
                    f.danach.append(lambda u0=u0, u1=u1, y=y: f.w.bar(ST, u0, u1, y, y + 0.22, 0, 0.03))
        if f.y0 < 10:
            f.zahn(ST, f.eck - 0.1, 0.8, 0.5, 0.16) if f.L > 1.5 and abs(f.top - f.eck) < 0.5 else None
        else:
            f.giebel(ST, 0.15, 0.25)
    a.waende(regel)
    a.daecher(lambda d: 'schiefer#5c5a5a' if d.steil > 0.14 else 0x7d8074, 0.35, 0.12, trauf=0x7a6a58, attika=0.35, rand='stein#a99b80')
    # Eingangsbau: Staffelgiebel, Ecktürmchen, Portal mit Figurennische
    f = min((f for f in a.felder if abs(f.m[0] + 26.4) < 0.3 and f.L > 4), key=lambda f: abs(f.m[1] + 5.7), default=None)
    e = next((f for f in a.felder if f.richtung(-1, 0, 10) and f.m[0] < -21 and -8 < f.m[1] < -3 and f.y0 < 1), f)
    if e:
        w = Wand(b.on, (-23.4 if e.m[0] > -24 else e.m[0] - 0.05, -11.6), (-23.4 if e.m[0] > -24 else e.m[0] - 0.05, 0.2))
        M = w.L / 2
        for i, (br, h) in enumerate(((8.6, 1.4), (6.8, 1.3), (5.0, 1.3), (3.2, 1.3), (1.6, 1.2))):
            y = 18.2 + sum(q[1] for q in ((8.6, 1.4), (6.8, 1.3), (5.0, 1.3), (3.2, 1.3), (1.6, 1.2))[:i])
            w.bar(ZI, M - br / 2, M + br / 2, y, y + h, -0.6, 0.0, back=True)
            for s in (-1, 1):
                w.bar(ST, *sorted((M + s * br / 2, M + s * (br / 2 - 1.0))), y + h, y + h + 0.16, -0.68, 0.08)
        for s in (-1, 1):
            w.poly(ST, umriss('b', M + s * 0.9, 19.2, 0.9, 2.6, 0.16), 0.03)
            w.poly(G, umriss('b', M + s * 0.9, 19.2, 0.9, 2.6), 0.045)
            x, _, z = w.P(M + s * 5.2, 0, 0)
            b.dreh(ZI, x, z, [(0.3, 11), (0.95, 12.6), (0.95, 20.2), (1.12, 20.4), (1.12, 20.8)], 8, False)
            b.dreh('blech#7f9a8f', x, z, [(1.15, 20.8), (0.4, 23.0), (0.04, 25.2)], 8, False)
        # Portal
        w.bar(ST, M - 2.2, M + 2.2, -0.4, 5.6, 0, 0.7, bottom=False)
        w.poly(0x3b2416, umriss('b', M, 0.3, 2.2, 4.2), 0.72)
        W.bogenband(w, ST, M, 3.4, 1.1, 1.5, 0.9, 10)
        w.poly(ST, [(M - 2.4, 5.6), (M + 2.4, 5.6), (M, 8.4)], 0.6)
        wimperg(b, w, M, 5.5, 4.4, 2.6, ST, ST, 0.7, 0.6, ST)
        b.on('stein#d6c9aa').ellipsoid(w.P(M, 9.6, 0.5), (0.35, 1.0, 0.3), 8, 6)
        w.bar(ST, M - 0.8, M + 0.8, 11.0, 11.3, 0, 0.9)
    dachreiter(b, 1.5, -5.7, 22.6, 1.0, 11.5, 'schiefer#5c5a5a')
    return a.fertig()


# ---------------------------------------------------------------- Collegium Albertinum

def albertinum():
    ZI, ST = 'klinker#7a5243', 'stein#a08d72'
    a = Amt('Collegium-Albertinum')
    b = a.b
    st = [(2.2, 2.1, 1.15, 'g'), (6.4, 2.6, 1.15, 'g'), (10.6, 2.6, 1.15, 'g'), (14.8, 2.4, 1.15, 'g'), (18.8, 2.3, 1.15, 'g'), (22.4, 1.5, 0.8, 'r', dict(paar=1.4, cols=1))]

    def regel(f):
        fassade(f, ZI, st, 3.3, was=dict(gewaende=(ST, 0.16, 0.04), t=0.3, bank=ST, **SPR), sockel=('stein#847763', 1.6, 0.14), alle=True, baender=[(ST, 5.4, 0.25, 0.12), (ZI, 21.6, 0.3, 0.14)], trauf=(ST, 0.6, 0.3) if f.L > 1.4 else None)
        if f.L > 9:
            for u in f.achsen(6.6):
                f.lisene(ZI, u, 0.7, 1.6, 21.6, 0.22)
        if f.richtung(0, 1, 10) and f.L > 5 and f.L < 6:  # Kapellenstirn zum Rhein
            f.loch = []
            f.offen('s', f.L / 2, 8.5, 2.8, 12.0, art='blei', cols=3, mass=ST, gewaende=(ST, 0.35, 0.08), t=0.5)
    a.waende(regel)
    a.daecher(0x6d6a66, 0.3, 0.1, attika=0.55, rand=ST)
    W.deckel(b.on, SCHIEFER, [(16.8, 11.2), (22.2, 11.2), (22.2, -3.9), (16.8, -3.9)], 26.0)
    for x0, x1, s in ((16.7, 19.5, -1), (19.5, 22.3, 1)):  # steiles Dach der Kapelle
        b.on(SCHIEFER).face([(16.6 if s < 0 else 22.4, 25.4, 11.4), (16.6 if s < 0 else 22.4, 25.4, -4.0), (19.5, 33.0, -4.0), (19.5, 33.0, 11.4)], (s, 0.6, 0))
    for z, n in ((11.15, 1), (-3.95, -1)):
        b.on(ZI).face([(16.8, 25.4, z), (22.2, 25.4, z), (19.5, 32.6, z)], (0, 0, n))
    for x in (17.0, 22.0):
        fiale(b, ST, x, 10.9, 25.4, 0.45, 4.6, SCHIEFER)
    dachreiter(b, 19.5, 2.0, 32.4, 0.9, 8.5)
    for x, z in ((-7.4, 3.4),):  # Eckturm
        b.dreh(ZI, x + 1.2, z, [(2.9, 25.4), (2.9, 30.0), (3.1, 30.2), (3.1, 30.7)], 8, False)
        for k in range(8):
            g = TAU * (k + 0.5) / 8
            b.quader(0x23262a, x + 1.2 + math.cos(g) * 2.6 - 0.3, x + 1.2 + math.cos(g) * 2.6 + 0.3, 26.8, 29.2, z + math.sin(g) * 2.6 - 0.3, z + math.sin(g) * 2.6 + 0.3)
        b.dreh(SCHIEFER, x + 1.2, z, [(3.3, 30.7), (1.2, 35.0), (0.05, 38.4)], 8, False)
        kreuz(b, x + 1.2, 38.2, z, 1.8)
    return a.fertig()


# ---------------------------------------------------------------- Museen und Bäder der Nordstadt

def frauenmuseum():
    WE, RO = 'stoff#e2dfd6', 'stoff#b3768a'
    a = Amt('Frauenmuseum')

    def regel(f):
        rosa = f.top > 9 and f.L > 14 or (f.L < 7 and f.y0 < 1)
        f.mat = RO if f.L < 7 and f.y0 < 1 and abs(f.n[0]) < 0.5 else WE
        if f.y0 > 3 or f.L < 3:
            return
        if f.mat == RO:
            f.offen('r', f.L / 2, 0.2, 2.4, 2.8, art='glastuer', rahmen=0x3b3f42)
            f.offen('r', f.L / 2, 3.8, 2.4, 1.9, cols=3, rows=(0.5,), rahmen=0x3b3f42)
            return
        n = max(1, round(f.L / 11))
        for i in range(n):
            u0, u1 = f.L * i / n + 0.6, f.L * (i + 1) / n - 0.6
            for y, h in ((1.4, 0.8), (4.7, 0.9)):
                bandfenster(f, y, h, u0=u0, u1=u1, rahmen=0x3b3f42, feld=1.2)
        f.band('blech#8f9294', f.eck - 0.12, 0.14, 0.12)
        if f.richtung(0, 1, 10) and f.L > 30:
            f.danach.append(lambda: schrift(f.on, 0x9a5b72, 'FRAUENMUSEUM', lambda u, v: f.w.P(f.L / 2 + u, 3.0 + v, 0.03), f.w.V(0, 0, 1), 0.55))
    a.waende(regel)
    a.daecher(0x7b7d7c, 0.25, 0.1, rand=0x9a9c9a, attika=0.3)
    b = a.b  # Klettergerüst aus bunten Rohren im Hof
    for i, c in enumerate((0x3d6fa5, 0xc7a52c, 0xb04a3a, 0x3f8a5a)):
        b.on(c).tube([(8 + 1.4 * i, 0, 4.5), (8 + 1.4 * i, 2.4, 4.5), (8 + 1.4 * i, 2.4, 7.5), (8 + 1.4 * i, 0, 7.5)], 0.06, seg=6)
        b.on(c).tube([(8, 2.4, 4.5 + i), (12.2, 2.4, 4.5 + i)], 0.05, seg=5)
    return a.fertig()


def frankenbad():
    BE, ST = 0xd8d7d0, 'stein#a89f8a'
    a = Amt('Frankenbad')
    b = a.b

    def regel(f):
        f.mat = BE
        if f.L < 4 or f.top < 5:
            return
        hoch_ = f.eck - 0.9
        if f.y0 < 1:
            n = max(1, round(f.L / 3.2))
            for i in range(n):
                u = f.L * (i + 0.5) / n
                br = f.L / n - 0.35
                f.offen('r', u, 0.25, br, 3.3, cols=2, rows=(), rahmen=0x5b6063, glas='halle', t=0.5, luft=0.05)
                f.offen('r', u, 4.6, br, min(7.6, hoch_ - 4.8), cols=2, rows=(0.5,), rahmen=0x5b6063, glas='halle', t=0.5, luft=0.05)
                f.danach.append(lambda u=u - br / 2 - 0.17: f.w.bar(0xe4e3dc, u - 0.14, u + 0.14, -0.8, f.eck - 0.1, 0, 0.35))
        f.band(0xc2c1b9, f.eck - 0.55, 0.55, 0.45)
    a.waende(regel)
    a.daecher(0x62666a, 0.3, 0.25, rinne=False)
    # Eingangsbau mit Travertin und Buchstabenreihe
    w = b.haus(15, 7, 9, 3.6, 0)
    for i, q in enumerate(w):
        q.q(ST, 0, q.L, -0.8, 3.9)
        if i != 2:
            q.q('halle', 0.6, q.L - 0.6, 2.7, 3.6, 0.02)
            for k in range(1, int(q.L / 2.4)):
                q.bar(0xc9cac6, 2.4 * k - 0.05, 2.4 * k + 0.05, 2.7, 3.6, 0, 0.06)
    b.quader(0xc2c1b9, 1.2, 16.8, 3.9, 4.3, -0.2, 7.5, True)
    w[0].q('halle', 10.2, 13.8, -0.1, 2.5, 0.03)
    for i, c in enumerate('FRANKENBAD'):
        w[0].bar(0xe6e2d2, 0.9 + i * 0.86, 1.5 + i * 0.86, 1.6, 2.2, 0, 0.12)
        schrift(b.on, 0x2b2d2f, c, lambda u, v, i=i: w[0].P(1.2 + i * 0.86 + u, 1.7 + v, 0.13), (0, 0, 1), 0.4)
    return a.fertig()


def malermuseum():
    GR, ZI, PU = 'stoff#a9aaa6', 'klinker#8a5343', 'stoff#b3a690'
    a = Amt('Malermuseum')
    b = a.b

    def regel(f):
        if f.richtung(1, 0, 15) and f.L > 9:  # gemalte Fassade der Giebelseite
            fassade(f, GR, [(5.6, 2.0, 1.1, 'r', dict(sturz=('stoff#d3d3cf', 'giebel'))), (9.0, 1.9, 1.1, 'r', dict(sturz=('stoff#d3d3cf', 'segment'))), (12.6, 1.5, 1.0)], 2.5, was=dict(gewaende=('stoff#d3d3cf', 0.18, 0.03), **SPR), baender=[('stoff#d3d3cf', 8.2, 0.2, 0.05), ('stoff#d3d3cf', 11.9, 0.2, 0.05)])
            f.giebel('stoff#8d8e8a', 0.12, 0.2)
        elif f.top < 6:
            fassade(f, ZI, [(1.0, 2.2, 1.4, 'r', dict(cols=3, rows=(0.33, 0.66)))], 2.4, sockel=('stein#8d877c', 0.6, 0.08))
        else:
            fassade(f, PU, [(0.9, 2.8, 1.2, 'r', dict(cols=3, rows=(0.25, 0.5, 0.75))), (6.4, 1.5, 0.9, 'r', dict(paar=1.2)), (8.9, 1.4, 0.9)], 2.7, was=SPR, sockel=('stein#8d877c', 0.6, 0.08), alle=f.L > 3)
    a.waende(regel)
    a.daecher('schiefer#6d6a63', 0.6, 0.3, trauf=0x9a8c76)
    return a.fertig()


# ---------------------------------------------------------------- Bertha-von-Suttner-Platz, Markt, Kaufhäuser

def suttnerkino():
    WE, SI = 'blech#b9bdbf', 'blech#a6abae'
    a = Amt('Suttner-Kino')
    b = a.b

    def rillen(f, y0, y1, schritt=0.32):
        f.danach.append(lambda: [f.w.bar('blech#cdd1d2', 0, f.L, y0 + schritt * k, y0 + schritt * k + schritt * 0.42, 0, 0.07, ends=False) for k in range(int((y1 - y0) / schritt))])

    def regel(f):
        f.mat = WE
        if f.top > 20:
            f.mat = SI
            if f.L > 9:
                n = 5 if f.L > 11 else 4
                for y in range(7):
                    for i in range(n):
                        if y * 2.75 + 4.8 > f.y0 + 0.2:
                            f.offen('r', f.L * (i + 0.6) / (n + 0.2), 4.9 + 2.75 * y, 1.25, 1.15, cols=1, rows=(), rahmen=0x55595c, t=0.2)
            if f.y0 < 1:
                f.offen('r', f.L / 2, 0.1, f.L - 1.0, 3.9, art='fenster', cols=6, rows=(0.7,), rahmen=0x23262a, glas='halle', t=0.9, luft=0.05)
                f.danach.append(lambda: (f.w.bar(0x1b1c1e, 0.3, f.L - 0.3, 3.2, 4.3, 0, 0.25), schrift(f.on, 'licht#f2d13c', 'KINO', lambda u, v: f.w.P(f.L / 2 + u, 3.38 + v, 0.27), f.w.V(0, 0, 1), 0.72)))
            return
        if f.y0 > 1 or f.L < 5 or f.side == 0:
            return
        laden(f, 0.1, 4.0, 3.6)
        f.band(0xd9dcda, 4.3, 0.35, 0.25)
        rillen(f, 4.8, f.eck - 0.2)

        def tafeln():
            n = max(2, round(f.L / 6.5))
            for i in range(n):
                u = f.L * (i + 0.5) / n
                f.w.bar(0xe8e6df, u - 1.0, u + 1.0, 6.4, 8.4, 0, 0.18)
                c = (0xa83a35, 0x3c7a55, 0x3d5f8c, 0xc08a2d, 0x6a4a80)[i % 5]
                f.w.poly(c, [(u + 0.62 * math.cos(TAU * k / 12), 7.4 + 0.62 * math.sin(TAU * k / 12)) for k in range(12)], 0.19)
        f.danach.append(tafeln)
    a.waende(regel)
    a.daecher(0x6c7073, 0.2, 0.1, rand=0xb9bdbf, attika=0.4)
    for x, z in ((20, -4), (24, -9), (22.5, -12)):  # Antennen
        b.dreh(0xb9bdbf, x, z, [(0.09, 24.5), (0.07, 29.5)], 6)
        for k in range(3):
            g = TAU * k / 3
            b.quader(0xe2e4e3, x + math.cos(g) * 0.3 - 0.1, x + math.cos(g) * 0.3 + 0.1, 27.6, 29.4, z + math.sin(g) * 0.3 - 0.1, z + math.sin(g) * 0.3 + 0.1)
    b.klima(-6, -9, 10.9)
    return a.fertig()


def suttnerecke():
    ST = 'stein#b7b3a8'
    a = Amt('Suttner-Ecke')
    b = a.b

    def regel(f):
        f.mat = ST
        if f.y0 > 1:
            f.mat = 'spiegel#5f8f8a' if f.y0 > 15 else ST
            return
        if f.L < 3 or f.side == 0:
            return
        laden(f, 0.1, 3.0, 3.0)
        f.danach.append(lambda: f.w.bar(0xa8322c, 0.2, f.L - 0.2, 3.25, 3.75, 0, 0.14))
        for y in (4.5, 7.4, 10.3, 13.2):
            if y + 1.7 < f.eck:
                bandfenster(f, y, 1.6, rand=0.7, rahmen=0x5b6063, feld=1.1)
        f.fugen('stein#9b978c', 4.0, f.eck - 0.2, 1.45, stoss=1.6)
    a.waende(regel)
    a.daecher(lambda d: 'blech#8a8f92' if d.steil > 0.14 else 0x74777a, 0.5, 0.35, rinne=False, trauf=0xd9d8d2, rand=ST, attika=0.35)
    W.gitter(b.on, (3.2, 16.6, -0.4), (3.2, 16.6, -11.4), 0.9, 0xb9bdbf, 0xb9bdbf, 1.2, reich=False)
    return a.fertig()


def sternhotel():
    CR, ST = 'stoff#ddd6c6', 'stein#a69c8a'
    a = Amt('Sternhotel')
    b = a.b

    def regel(f):
        vorn = f.richtung(0, 1, 10) and f.m[1] > -1
        if not vorn:
            fassade(f, 'stoff#d2ccbd', [(y, 1.9, 1.2) for y in (1.4, 5.4, 9.4, 13.4, 16.6)], 3.2, was=SPR, trauf=(ST, 0.4, 0.3), alle=False)
            return
        u, o = f.geteilt(4.6)
        fassade(u, 'stein#8f877a', [(0.1, 3.8, 2.3, 'b', dict(cols=2, rows=(0.62,), glas='halle', rahmen=0x3b2f25, t=0.45, gewaende=('stein#a69c8a', 0.18, 0.05)))], n=9, rand=0.5)
        n = 9
        ax = o.achsen(n=n, rand=0.5)
        for y, h, form in ((5.6, 2.3, 'g'), (9.7, 2.4, 'r'), (13.6, 2.4, 'r')):
            for i, x in enumerate(ax):
                if form == 'r' and i in (2, 6):
                    continue
                o.offen(form, x, y, 1.6 if form == 'g' else 1.35, h, cols=3 if form == 'g' else 2, rows=(0.35, 0.7), gewaende=(ST, 0.2, 0.05), t=0.2, bank=ST)
        o.mat = CR
        o.band(ST, 4.6, 0.3, 0.2)
        o.band(ST, 8.7, 0.25, 0.14)
        o.profil(ST, 18.9, 0.8, 0.6)
        for i in (2, 6):  # polygonale Erker über zwei Geschosse
            x, _, z = f.w.P(ax[i], 0, 0)
            r = [(x - 1.5, z), (x - 0.95, z + 1.0), (x + 0.95, z + 1.0), (x + 1.5, z)]
            for p, q in zip(r, r[1:]):
                w = Wand(b.on, p, q)
                w.q(ST, 0, w.L, 8.6, 18.2)
                for y in (9.7, 13.6):
                    w.q(WHITE, 0.14, w.L - 0.14, y - 0.06, y + 2.46, 0.02)
                    w.q(G, 0.2, w.L - 0.2, y, y + 2.4, 0.03)
                    if w.L > 1.5:
                        w.q(WHITE, w.L / 2 - 0.04, w.L / 2 + 0.04, y, y + 2.4, 0.04)
                    w.q(WHITE, 0.2, w.L - 0.2, y + 1.6, y + 1.67, 0.04)
                for y, h, d in ((8.4, 0.3, 0.12), (12.6, 0.35, 0.12), (17.9, 0.4, 0.2)):
                    w.bar(ST, -0.05, w.L + 0.05, y, y + h, 0, d)
            b.on(ST).face([(r[0][0], 8.6, r[0][1]), (r[1][0], 8.6, r[1][1]), (r[2][0], 8.6, r[2][1]), (r[3][0], 8.6, r[3][1])], (0, -1, 0))
            b.dreh(ST, x, z + 0.1, [(0.1, 6.9), (0.5, 7.6), (1.2, 8.5)], 8, False)
            b.dreh(SCHIEFER, x, z + 0.05, [(1.65, 18.3), (1.5, 19.3), (1.0, 20.6), (0.3, 21.5), (0.05, 22.4)], 8, False)
        o.danach.append(lambda: schrift(b.on, GOLD, 'HOTEL AM MARKT', lambda p, q: o.w.P(o.L / 2 + p, 8.78 + q, 0.26), o.w.V(0, 0, 1), 0.5))
        for i in range(3):
            markise(f.w, 3.4 + 9 * i, 9.6 + 9 * i, 4.5, (0x2f5a43, 0xb9ad92, 0xb9ad92)[i], 1.6, (0x37694e, 0xcfc4aa, 0xcfc4aa)[i])
    a.waende(regel)
    a.daecher(SCHIEFER, 0.35, 0.15, trauf=0xa69c8a, attika=0.3)
    for d in a.dach:
        if d.steil > 0.4 and d.n.z > 0.4 and d.flaeche > 40 and d.m[1] > 18:
            a.gauben(d, [(i + 0.5) / 9 for i in range(9)], 1.4, 1.7, SCHIEFER, ein=0.8, bogen=0.35, seite=SCHIEFER)
    return a.fertig()


def kaufhauspost():
    SA = 'stein#c3ae84'
    a = Amt('Kaufhaus-Poststrasse')

    def regel(f):
        f.mat = SA
        if f.L < 2:
            return
        lang = f.L > 12
        if f.y0 < 1 and f.top > 10 and lang:
            n = round(f.L / 5.2)
            for i in range(n):
                if (i + 2) % 7 < 5:
                    f.offen('r', f.L * (i + 0.5) / n, 0.2, f.L / n - 1.0, 8.2, cols=3, rows=(0.3, 0.55, 0.8), rahmen=0x3d342a, glas='halle', t=0.5)
        elif f.y0 < 1 and f.side != 0:
            laden(f, 0.1, min(3.4, f.top - 0.5), 3.4, 0x3d342a)
        if f.top > 21 and f.y0 < 18 and f.side != 0:
            n = max(1, round(f.L / 3.4))
            for i in range(n):
                f.offen('r', f.L * (i + 0.5) / n, 17.6 if f.top < 22.5 else 19.0, min(2.2, f.L / n - 0.5), 1.8, cols=2, rows=(), rahmen=0x3d342a, t=0.25)
                if f.richtung(1, 1, 60) and f.L < 11 or f.richtung(1, 0, 25):
                    for y in (5.2, 9.4, 13.5):
                        f.offen('r', f.L * (i + 0.5) / n, y, min(2.2, f.L / n - 0.5), 2.6, cols=2, rows=(), rahmen=0x3d342a, t=0.35)
        f.fugen('stein#ab9870', max(f.y0, 0) + 0.8, f.eck - 0.3, 1.2)
        f.band('stein#ab9870', f.eck - 0.3, 0.3, 0.08)
    a.waende(regel)
    a.daecher(0x77797a, 0.2, 0.1, rand=SA, attika=0.6)
    for x, z in ((-20, -12), (-30, -20), (-48, -14), (-12, -22)):
        a.b.klima(x, z, 24.8, 3.2, 2.2, 1.8)
    for i in range(3):
        W.fahne(a.b, -4 + 3 * i, -4 - 0.5 * i, 5.0, [(0x3d6f8f, 0xe4e4de, 0x3d6f8f), (0xb9ad92, 0xe4e4de), (0x3d6f8f, 0xe4e4de, 0x3d6f8f)][i], 24.8 if i == 0 else 22.8, 1.2, 1.8, quer=True)
    return a.fertig()


def kaufhausmuenster():
    ST = 'stein#c9c2b1'
    a = Amt('Kaufhaus-Muensterplatz')

    def regel(f):
        f.mat = ST
        if f.y0 > 20 or f.L < 1.2:
            return
        if f.side == 5 or (f.y0 < 1 and f.side == 1):
            laden(f, 0.1, min(3.6, f.top - 0.6), 3.4, 0x3a3d40) if f.side == 1 else [f.offen('r', f.L * (i + 0.5) / max(1, round(f.L / 3.2)), 0.1, f.L / max(1, round(f.L / 3.2)) - 0.3, 4.4, cols=2, rows=(0.7,), rahmen=0x3a3d40, glas='halle', t=0.25, luft=0.05) for i in range(max(1, round(f.L / 3.2))) if f.L > 1.5]
        if f.top > 14 and f.side == 1:
            n = max(1, round(f.L / 3.3))
            for y in (7.2, 10.7, 14.2):
                if y > f.y0 + 0.2:
                    for i in range(n):
                        f.offen('r', f.L * (i + 0.5) / n, y, 1.15, 2.7, cols=1, rows=(0.75,), rahmen=0x3a3d40, t=0.35)
                        f.w.q(0x4a4d50, f.L * (i + 0.5) / n - 0.5, f.L * (i + 0.5) / n + 0.5, y + 2.75, y + 3.45, 0.02) if y < 14 else None
            f.profil('stein#d9d3c4', f.eck, 0.6, 0.45)
    a.waende(regel)
    a.daecher(lambda d: 'schiefer#7b8186' if d.steil > 0.14 else 0x777a7a, 0.3, 0.12, rand='stein#d9d3c4', attika=0.5)
    for d in a.dach:
        L = max(math.dist(d.ring[i], d.ring[(i + 1) % len(d.ring)]) for i in range(len(d.ring)))
        if 0.14 < d.steil and L > 7:
            a.gauben(d, [(i + 0.5) / round(L / 5.1) for i in range(round(L / 5.1))], 2.6, 2.3, 'schiefer#7b8186', 0x3a3d40, ein=0.5, bogen=0.9, spalten=3)
    for x, z in ((8, 26), (15, 30), (24, 34), (-2, 36)):
        a.b.klima(x, z, 26.0 if x < 20 else 22.4, 3.0, 2.0, 1.7)
    return a.fertig()


# ---------------------------------------------------------------- Nachbau des römischen Krans

def roemerkran():
    b = Bau()
    H, D, S = 'holz#5e4a36', 'holz#4a3a2b', 0x9a8a6c
    b.quader('stein#8f8a7d', -3.2, 3.2, -0.3, 0.25, -2.6, 2.6)
    for z in (-1.5, 1.5):
        b.quader(D, -3.6, 3.6, 0.25, 0.65, z - 0.2, z + 0.2)
        b.on(H).tube([(1.6, 0.4, z), (-1.5, 9.6, z * 0.12)], 0.2, seg=6)
    for k in range(9):  # Sprossen zwischen den Holmen
        t = 0.1 + 0.095 * k
        x, y, z = 1.6 - 3.1 * t, 0.4 + 9.2 * t, 1.5 * (1 - 0.88 * t)
        b.on(D).tube([(x, y, -z - 0.25), (x, y, z + 0.25)], 0.09, seg=5)
    b.on(D).tube([(-1.7, 9.7, -0.6), (-1.7, 9.7, 0.6)], 0.16, seg=8)
    # Tretrad
    X, Y, R = 1.0, 2.5, 2.1
    for z in (2.0, 2.9):
        ring = [(X + R * math.cos(TAU * k / 20), Y + R * math.sin(TAU * k / 20), z) for k in range(21)]
        b.on(H).tube(ring, 0.1, seg=5, caps=False)
        for k in range(10):
            g = TAU * k / 10
            b.on(H).tube([(X, Y, z), (X + R * math.cos(g), Y + R * math.sin(g), z)], 0.055, seg=4, caps=False)
    for k in range(20):
        g = TAU * k / 20
        c, s = math.cos(g), math.sin(g)
        b.on(D).face([(X + R * c - 0.12 * s, Y + R * s + 0.12 * c, 2.0), (X + R * c + 0.12 * s, Y + R * s - 0.12 * c, 2.0), (X + R * c + 0.12 * s, Y + R * s - 0.12 * c, 2.9), (X + R * c - 0.12 * s, Y + R * s + 0.12 * c, 2.9)], (-c, -s, 0))
        b.on(D).face([(X + R * c - 0.12 * s, Y + R * s + 0.12 * c, 2.0), (X + R * c + 0.12 * s, Y + R * s - 0.12 * c, 2.0), (X + R * c + 0.12 * s, Y + R * s - 0.12 * c, 2.9), (X + R * c - 0.12 * s, Y + R * s + 0.12 * c, 2.9)], (c, s, 0))
    b.on(D).tube([(X, Y, -1.9), (X, Y, 3.1)], 0.16, seg=8)
    for z in (-1.7, 1.75, 3.1):
        b.on(H).tube([(X - 0.7, 0.4, z), (X, Y + 0.2, z), (X + 0.7, 0.4, z)], 0.11, seg=5)
    # Seile und Last
    for x, z in ((7.5, 3.2), (7.5, -3.2), (-7.5, 3.0), (-7.5, -3.0)):
        b.on(S).tube([(-1.6, 9.5, 0), (x, 0.1, z)], 0.03, seg=4)
        b.quader(D, x - 0.1, x + 0.1, -0.2, 0.6, z - 0.1, z + 0.1)
    for z in (-0.12, 0.12):
        b.on(S).tube([(X, Y, z * 4), (-1.7, 9.7, z), (-2.4, 1.6, z)], 0.025, seg=4)
    b.quader('stein#b5ad9b', -3.2, -1.7, 0.4, 1.4, -0.6, 0.6, True)
    return b.t.skins
