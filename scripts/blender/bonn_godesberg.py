"""Bad Godesberg aus dem Baukasten `bonn_amt.py` → `src/bonn/godesberg.bin`. Aufruf:
blender -b --factory-startup -P scripts/blender/bonn_godesberg.py (Probe: NUR=<Modell,…> BONN_OUT=<Datei>)"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W
from autos import TAU
from bauwerk import DARK, G, HALLE, Bau, Wand
from bonn_amt import Amt, fassade, kreis, kreuz, turmuhr, umriss
from bonn_kirchen import balustrade, dachreiter, fiale, portal, wimperg
from bonn_mitte import bandfenster
from bonn_sued import freitreppe, ringe, schrift_an

SPROSSEN = dict(cols=2, rows=(0.36, 0.68))
WEISS = 0xecebe5


def gelaender(b, p, q, h=1.0, eisen=0x4a4f52):
    W.gitter(b.on, p, q, h, eisen=eisen, gold=eisen, reich=False)


def balkon(f, u, br, y, tief=1.1, platte=0xdedcd3, eisen=0x4a4f52, h=1.0):
    """Austritt mit Eisengeländer vor einer Fenstertür"""
    def baue():
        w, b = f.w, f.amt.b
        w.bar(platte, u - br / 2, u + br / 2, y - 0.2, y, 0, tief)
        P = [w.P(u + e * (br / 2 - 0.05), y, o) for e, o in ((-1, 0.02), (-1, tief - 0.06), (1, tief - 0.06), (1, 0.02))]
        for p, q in zip(P, P[1:]):
            gelaender(b, p, q, h, eisen)
    f.danach.append(baue)


def fachwerk(f, y0, y1, holz=0x43332a, feld=1.15, riegel=0.5, streben=True, o=0.03):
    """Sichtbare Balken auf verputzter Wand: Schwelle, Rähm, Riegel, Ständer (an den Fenstern ausgespart), Streben an den Enden"""
    def baue():
        w, L = f.w, f.L
        loch = [(l['u'] - l['br'] / 2 - 0.08, l['u'] + l['br'] / 2 + 0.08, l['y'], l['y'] + l['h']) for l in f.loch]
        def frei(u0, u1, a, c):
            return not any(u1 > p and u0 < q and c > r + 0.05 and a < s - 0.05 for p, q, r, s in loch)
        def innen(u, y):
            q = f.breit(y)
            return q[0] - 0.01 <= u <= q[1] + 0.01
        for y in (y0, y1 - 0.2):
            f.band(holz, y, 0.2, o)
        ym = y0 + (y1 - y0) * riegel
        n = max(1, round(L / feld))
        for i in range(n + 1):
            u = min(max(L * i / n, 0.1), L - 0.1)
            for a, c in ((y0 + 0.2, ym), (ym, y1 - 0.2)):
                if frei(u - 0.09, u + 0.09, a, c) and innen(u, c):
                    w.q(holz, u - 0.09, u + 0.09, a, c, o)
            if i < n:
                a, c = L * i / n, L * (i + 1) / n
                if frei(a, c, ym - 0.08, ym + 0.08) and innen((a + c) / 2, ym):
                    w.q(holz, a, c, ym - 0.08, ym + 0.08, o)
        for p, q, r, s in loch:
            for u in (p + 0.0, q - 0.14):
                w.q(holz, u, u + 0.14, y0 + 0.2, min(y1 - 0.2, s + 0.1), o + 0.005) if y0 < r < y1 else None
        if streben and L > 3:
            for u0, u1 in ((0.2, 1.15), (L - 0.2, L - 1.15)):
                if frei(min(u0, u1), max(u0, u1), y0, y1):
                    k = 0.09
                    p = [(u0 - k, y1 - 0.2), (u0 + k, y1 - 0.2), (u1 + k, y0 + 0.2), (u1 - k, y0 + 0.2)]
                    w.poly(holz, p[::-1], o + 0.004)
    f.danach.append(baue)


def ohne(a, weg):
    """Wände und Dächer der Häuser verwerfen, für die `weg(haus)` gilt"""
    a.felder = [f for f in a.felder if not weg(f.haus)]
    a.dach = [d for d in a.dach if not weg(a.haus[d.h])]


def flaechen(b, mat, P, hoch, oben=(0, 1, 0)):
    b.on(mat).face([(x, hoch if isinstance(hoch, (int, float)) else hoch[i], z) for i, (x, z) in enumerate(P)], oben)


def gemeinsam(a, marke, ring, y0, y1, side=2, flach=None):
    """Körper über einem Umriss mit flachem Dach (gegen den Uhrzeigersinn wie `Wand`)"""
    if W.flaeche(ring) > 0:
        ring = ring[::-1]
    a.ring(ring, y0, y1, marke, side)
    a.dachflaeche(*[(x, y1, z) for x, z in ring], marke=marke)


# ---------------------------------------------------------------- Rheinhotel

def rheinhotel():
    WE, DA = 'stoff#e8e6de', 'schiefer#62676b'
    a = Amt('Rheinhotel')
    b = a.b
    ohne(a, lambda h: h['base'] == 0 and h['eave'] < 3)

    def regel(f):
        f.mat, L = WE, f.L
        if f.y0 > 3 and f.side == 0 and L < 2:
            return
        rhein = f.richtung(0, 1, 8) and f.m[1] > -1.5
        seite = f.richtung(1, 0, 12) and f.m[0] > 11 or f.richtung(1, 1, 30) and f.m[0] > 10
        if (rhein or seite) and f.y0 < 1 and L > 1.2:
            n = max(1, round((L - 0.4) / 2.05))
            for u in f.achsen(n=n, rand=0.2):  # Veranda: große Scheiben zwischen Pfosten, darüber geschnitzter Fries
                f.offen('r', u, 3.2, min(1.7, (L - 0.4) / n - 0.3), 2.5, cols=1, rows=(), rahmen=0xb9b6ab, glas=HALLE, t=0.22)
            f.band('stoff#cfccc0', 2.75, 0.25, 0.14)
            f.band('stoff#d8d5ca', 5.95, 0.6, 0.1)
            f.danach.append(lambda: [f.w.bar('stoff#bdb9ac', L * i / n - 0.06, L * i / n + 0.06, 3.0, 6.5, 0, 0.2) for i in range(n + 1) if 0 < i < n])
            f.band('stoff#cfccc0', 6.55, 0.25, 0.3)
            m = max(1, round(L / 3.3))
            for u in f.achsen(n=m, rand=0.3):
                for k, y in enumerate((7.3, 10.4, 13.2, 16.0, 19.0)):
                    if f.offen('r', u, y, 1.25, 2.3, cols=2, rows=(0.72,), rahmen=0xf4f3ee, gewaende=('stoff#d9d6cb', 0.16, 0.05)):
                        balkon(f, u, 2.1, y, 1.0) if k < 3 and L > 3 else None
        elif f.y0 < 10 and L > 2.2 and f.side:
            fassade(f, WE, [(y, 1.8, 1.15) for y in (1.4, 4.6, 7.8, 10.8, 13.6, 16.6) if y + 2.1 < f.eck and y > f.y0], 3.0, was=dict(cols=2, rows=(0.7,), rahmen=0xf4f3ee, gewaende=('stoff#d9d6cb', 0.14, 0.05)))
        f.band('stoff#d3d0c5', f.eck - 0.35, 0.35, 0.3) if f.eck - f.y0 > 1 else None
    a.waende(regel)
    a.daecher(lambda d: 0x8a8c8c if d.steil < 0.14 else DA, 0.5, 0.25, trauf=WEISS, rand='stoff#d3d0c5', attika=0.7, flach=0x8a8c8c)
    for d in a.dach:
        if d.steil > 0.35 and d.flaeche > 45 and d.y0 > 14:
            L = max(math.dist(d.ring[i], d.ring[(i + 1) % len(d.ring)]) for i in range(len(d.ring)))
            n = max(1, round(L / 5))
            a.gauben(d, [(i + 0.5) / n for i in range(n)], 1.5, 1.5, DA, WEISS, ein=0.9, bogen=0.05)
    w = Wand(b.on, (-32, 0.02), (11.4, 0.02))
    schrift_an(w, 'RHEINHOTEL', 27, 1.0, 1.35, 0x6b3f3a, 0.17, 0.04)
    # Kastaniengarten: weiße Ufermauer, verglaster Gitterrahmen, Laubengang, Terrassen
    A, B = (-90.6, -3.6), (-38.4, -0.7)
    m = Wand(b.on, A, B)
    m.bar(WE, 0, m.L, -0.4, 2.8, -0.45, 0, back=True)
    m.bar('stoff#cfccc0', -0.05, m.L, 2.8, 3.0, -0.5, 0.06, back=True)
    schrift_an(m, 'BAD GODESBERG', m.L * 0.5, 1.0, 1.35, 0x6b3f3a, 0.17, 0.04)
    n = 20
    for i in range(n + 1):
        u = m.L * i / n
        m.bar(0xdedfda, max(0, u - 0.06), min(m.L, u + 0.06), 3.0, 6.6, -0.3, -0.16, back=True)
        q = m.P(u, 6.5, -0.22), m.P(u, 6.9, -11.5)
        b.on(0xd5d7d2).tube(q, 0.07, seg=4)
        b.on(0xd5d7d2).tube([m.P(u, 2.2, -11.5), m.P(u, 6.9, -11.5)], 0.06, seg=5, caps=False)
    for y in (3.05, 4.8, 6.55):
        m.bar(0xdedfda, 0, m.L, y, y + 0.09, -0.28, -0.18, back=True)
    m.q('klar#dfe9e6', 0, m.L, 3.05, 6.6, -0.23)
    flaechen(b, 'stein#a89c8c', [m.P(0, 0, -0.4)[::2], m.P(m.L, 0, -0.4)[::2], (-38.4, -26.5), (-89, -31)], 2.2)
    for i in range(19):  # Kastanien im Beet
        for t, r in ((-3.6, 1.5), (-8.6, 1.7)):
            x, _, z = m.P(m.L * (i + 0.5) / 19, 0, t)
            b.on(0x5b4a38).tube([(x, 2.2, z), (x, 4.2, z)], 0.11, seg=5, caps=False)
            b.on(0x4d6f35 if (i + (t < -5)) % 3 else 0x5d7d3c).ellipsoid((x, 5.0, z), (r * 0.85, 1.15, r), 7, 5)
    for i in range(16):  # Tische und Schirme auf der oberen Terrasse
        x, z = -86 + 6.1 * (i % 8), -16 - 6.4 * (i // 8)
        b.on(0x8a6f52).tube([(x, 2.2, z), (x, 2.95, z)], 0.05, seg=4)
        b.quader(0xc9c3b4, x - 0.6, x + 0.6, 2.95, 3.0, z - 0.6, z + 0.6)
        b.on(0xeae6da).tube([(x, 3.0, z), (x, 4.9, z)], 0.03, seg=4)
        b.dreh(0xe6dfcb, x, z, [(1.9, 4.5), (0.05, 5.1)], 8, False)
    return a.fertig()


# ---------------------------------------------------------------- Schaumburger Hof

def schaumburg():
    PU, ZG = 'stoff#e9e7e1', 'ziegel#6f655c'
    a = Amt('Schaumburger-Hof')
    b = a.b
    a.felder = [f for f in a.felder if not (f.m[0] < -25 and f.m[1] < -44)]
    a.dach = [d for d in a.dach if d.m[2] > -44]

    def regel(f):
        f.mat, L = PU, f.L
        f.sockel('stoff#8f8d88', 0.5, 0.04)
        klein = f.m[1] > -9.8 and f.m[0] > -4
        kopf = f.m[0] < -21.5 and f.m[1] > -21
        if klein:
            if L > 3:
                f.reihe('r', 1.0, 1.0, 1.25, schritt=1.9, cols=2, rows=(0.5,), rahmen=0xe9e6dc)
            fachwerk(f, 0.5, f.eck, 0x5a4334, 0.95)
            return
        if f.side and L > 2 and f.y0 < 2:
            kiefer = dict(rahmen=0x33493f)
            f.reihe('r', 1.2, 1.15 if not kopf else 1.5, 1.35, schritt=2.6 if not kopf else 3.2, **{**SPROSSEN, 'rahmen': 0xf3f1ea}, bank=0xcfccc2)
            f.reihe('r', 4.4, 0.95, 1.25, schritt=2.6 if not kopf else 3.2, cols=2, rows=(0.5,), rahmen=0x5a4334 if not kopf else 0x33493f, laden=None) if f.eck > 6 else None
            if kopf and f.top > 8.5:
                f.offen('r', L / 2, 7.0, 1.7, 1.1, cols=3, rows=(), **kiefer)
        if f.top > 5 and f.y0 < 2 and L > 0.5:
            fachwerk(f, 3.55, min(f.eck, 6.7) if not kopf else f.eck, 0x43332a, 1.25)
    a.waende(regel)
    a.daecher(lambda d: 'ziegel#b0694a' if d.m[2] > -9.8 and d.m[0] > -4 else 0x77756f if d.steil < 0.14 else ZG, 0.45, 0.25, trauf=0x5a4a3c, attika=None)
    vorn = next(f for f in a.felder if f.L > 15 and f.richtung(0, 1, 10) and f.m[1] > -12)
    for d in a.dach:
        if d.steil > 0.3 and d.flaeche > 60 and d.n.z > 0.2 and d.m[2] > -15:
            a.gauben(d, [(i + 0.6) / 9 for i in range(9)], 1.05, 1.15, 'schiefer#5c5f62', 0xe9e6dc, ein=1.1, bogen=0.0, seite='schiefer#5c5f62')
    w = vorn.w
    u = 4.6  # Windfang mit Schild
    w.bar(0x4a3528, u - 1.7, u + 1.7, 3.0, 3.25, 0, 2.3)
    b.on('ziegel#6f655c').face([w.P(u - 1.9, 3.25, 2.5), w.P(u + 1.9, 3.25, 2.5), w.P(u + 1.9, 3.75, 0), w.P(u - 1.9, 3.75, 0)], w.V(0, 1, 0.3))
    for e in (-1.6, 1.6):
        b.on(0x4a3528).tube([w.P(u + e, 0, 2.2), w.P(u + e, 3.0, 2.2)], 0.09, seg=4, caps=False)
        w.bar(0x5b3d2b, u + e * 0.9 - 0.05, u + e * 0.9 + 0.05, 0, 3.0, 0, 2.1, ends=True)
    w.q(0x4d2f20, u - 0.9, u + 0.9, 0, 2.4, 0.05)
    w.q(HALLE, u - 0.7, u - 0.1, 0.9, 2.2, 0.06)
    w.q(HALLE, u + 0.1, u + 0.7, 0.9, 2.2, 0.06)
    w.bar(0xefe9d8, u - 1.5, u + 1.5, 3.3, 3.85, 2.3, 2.42)
    schrift_an(w, 'GASTHOF', u, 3.42, 0.32, 0x2d2622, 0.17, 2.44)
    for x, z in ((-14, 1), (-8, 3)):  # Hoflaternen
        W.kandelaber(b, x, z, 2.6, 0x3f5b4a)
    # weiße Gartenmauer zum Rheinufer mit Schirmen davor
    for i in range(6):
        x, z = -34.5 + 1.4 * (i % 2), -16 + 4.0 * i
        b.on(0x8a6f52).tube([(x, 0, z), (x, 2.6, z)], 0.04, seg=4)
        b.dreh(0xb5523c if i % 2 else 0xe8e2d0, x, z, [(1.7, 2.3), (0.05, 2.9)], 8, False)
        b.quader(0x9a7a55, x - 0.6, x + 0.6, 0.7, 0.76, z - 0.6, z + 0.6)
    return a.fertig()


# ---------------------------------------------------------------- Haus Carstanjen

def rundturm(b, x, z, r, y1, ST, DA, HE, spitze, zinnen=True, fenster=6):
    """Runder Wartturm: Schaft mit Gesimsen, Konsolenkranz mit Zinnen, Obergeschoss mit Fenstern, Kegeldach"""
    ringe(b, x, z, ST, [(r + 0.12, -0.4), (r + 0.12, 1.2), (r, 1.3), (r, y1)], 28)
    for y in (6.2, 11.4):
        ringe(b, x, z, HE, [(r + 0.1, y), (r + 0.1, y + 0.22), (r, y + 0.24)], 28)
    for i in range(24):
        g = TAU * i / 24
        c, s = math.cos(g), math.sin(g)
        b.on(HE).tube([(x + c * r, y1 - 1.0, z + s * r), (x + c * (r + 0.5), y1, z + s * (r + 0.5))], 0.14, seg=4)
    ringe(b, x, z, HE, [(r, y1), (r + 0.62, y1 + 0.05), (r + 0.62, y1 + 0.4)], 28)
    ringe(b, x, z, ST, [(r + 0.55, y1 + 0.4), (r + 0.55, y1 + 1.0), (r + 0.25, y1 + 1.0), (r + 0.25, y1 + 0.3)], 28)
    if zinnen:
        for i in range(14):
            g = TAU * i / 14
            c, s = math.cos(g), math.sin(g)
            w = Wand(b.on, (x + c * (r + 0.56) + s * 0.4, z + s * (r + 0.56) - c * 0.4), (x + c * (r + 0.56) - s * 0.4, z + s * (r + 0.56) + c * 0.4))
            if w.n[0] * c + w.n[2] * s < 0:
                w = Wand(b.on, (w.P(w.L, 0)[0], w.P(w.L, 0)[2]), (w.P(0, 0)[0], w.P(0, 0)[2]))
            w.bar(ST, 0, w.L, y1 + 1.0, y1 + 1.65, -0.3, 0, back=True)
    q = r - 0.55
    ringe(b, x, z, ST, [(q, y1 + 0.3), (q, y1 + 4.4), (q + 0.35, y1 + 4.5), (q + 0.35, y1 + 4.75)], 28)
    for i in range(fenster * 2):
        g = TAU * i / (fenster * 2)
        c, s = math.cos(g), math.sin(g)
        t = 0.42
        p = [(x + c * (q + 0.02) - e * s * t, y, z + s * (q + 0.02) + e * c * t) for e, y in ((-1, y1 + 2.0), (1, y1 + 2.0), (1, y1 + 3.7), (-1, y1 + 3.7))]
        b.on(G).face([(px + c * 0.04, py, pz + s * 0.04) for px, py, pz in p], (c, 0, s))
        b.on(HE).face([(px + c * 0.02 + e * s * -0.12, py + v, pz + s * 0.02 + e * c * 0.12) for (px, py, pz), e, v in zip(p, (-1, 1, 1, -1), (-0.12, -0.12, 0.12, 0.12))], (c, 0, s))
    b.dreh(DA, x, z, [(q + 0.55, y1 + 4.7), (q - 0.35, y1 + 6.6), (0.06, spitze)], 24, False)
    b.on(0x5d5f5e).tube([(x, spitze - 0.2, z), (x, spitze + 3.4, z)], 0.05, seg=4)


def carstanjen():
    ST, HE, DA = 'stein#c8bb98', 'stein#d6ccb0', 'schiefer#5d646b'
    a = Amt('Haus-Carstanjen')
    b = a.b
    T = ((7.3, -17.6, 3.75), (0.8, -58.6, 4.3))
    nah = lambda x, z, k=1.0: any(math.dist((x, z), t[:2]) < t[2] + k for t in T)
    kreuzstock = dict(cols=2, rows=(0.62,), rahmen=0x5a4030, gewaende=(HE, 0.24, 0.07), b=0.09)

    def regel(f):
        if f.top > 19 and nah(*f.m):
            return
        f.mat, L = ST, f.L
        f.sockel('stein#a3977d', 1.3, 0.12)
        giebel = f.richtung(0, 1, 6) and f.m[1] > -6
        if giebel and f.m[1] < -2:
            f.offen('r', L / 2, 0.4, 2.0, 2.6, art='tuer', tuer=0x4a3324) if f.y0 < 1 else None
        if giebel and L > 9:
            for y, n in ((5.4, 3), (9.6, 5)):
                for i in range(n):
                    f.offen('r', L / 2 + (i - (n - 1) / 2) * 1.35, y, 1.05, 2.6, **kreuzstock)
            f.offen('r', L / 2, 14.0, 1.3, 1.3, cols=2, rows=(), rahmen=0x5a4030, gewaende=(HE, 0.2, 0.06))
            f.band(HE, 4.5, 0.25, 0.14)
            f.giebel(HE, 0.2, 0.3)
        elif f.y0 < 3 and L > 2:
            for y, h in ((1.8, 2.1), (5.6, 2.4), (9.5, 1.9)):
                if y + h < f.eck - 0.2 and y > f.y0:
                    f.reihe('r', y, 1.15, h, schritt=2.9, **kreuzstock)
            f.band(HE, 4.6, 0.22, 0.1) if f.eck > 6 else None
        if L > 4 and f.y0 < 3:
            f.quader(HE, 1.3, None, 0.5, (0.65, 0.4), 0.04)
        f.band(HE, f.eck - 0.3, 0.3, 0.2) if f.eck - f.y0 > 1 else None
    a.waende(regel)
    a.daecher(lambda d: 0x85847e if d.steil < 0.14 else DA, 0.35, 0.12, trauf=HE, rand=HE, attika=0.4, flach=0x85847e, nur=lambda d: not (d.y0 > 19 and nah(d.m[0], d.m[2])))
    for d in a.dach:
        if d.steil > 0.5 and d.flaeche > 70 and d.y0 < 14:
            L = max(math.dist(d.ring[i], d.ring[(i + 1) % len(d.ring)]) for i in range(len(d.ring)))
            n = max(1, round(L / 5.5))
            a.gauben(d, [(i + 0.5) / n for i in range(n)], 1.0, 1.2, DA, 0x8a7a5c, ein=1.4, bogen=0.0, sprossen=())
    rundturm(b, *T[0], 16.6, ST, DA, HE, 28.8)
    rundturm(b, *T[1], 15.4, ST, DA, HE, 27.6, zinnen=False)
    for x, z, y in ((-5.0, -14.6, 17.8), (-19.6, -26.6, 17.0), (-7.6, -40, 18.6)):  # Schornsteine
        b.quader(HE, x - 0.55, x + 0.55, 11, y, z - 0.4, z + 0.4)
        b.quader(ST, x - 0.7, x + 0.7, y, y + 0.25, z - 0.55, z + 0.55)
    # Spitzer Erkerhelm am Torhaus
    b.dreh(DA, -27.2, -15.0, [(1.5, 9.8), (1.1, 11.2), (0.05, 16.8)], 8, False)
    b.dreh(ST, -27.2, -15.0, [(1.3, 3), (1.3, 9.8)], 8, False)
    return a.fertig()


def carstanjenmausoleum():
    ST, HE, DA = 'stein#cfc3a4', 'stein#dccfb0', 'blech#5b6570'
    a = Amt('Carstanjen-Mausoleum')
    b = a.b
    a.leer()
    X, Z, R = 5.4, -10.4, 5.5
    b.quader('stein#a09886', X - 5.4, X + 5.4, -0.4, 1.7, -17.6, -2.4)
    ringe(b, X, Z, 'stein#a09886', [(R + 0.8, -0.4), (R + 0.8, 1.7), (R, 1.72)], 40)
    ringe(b, X, Z, ST, [(R, 1.7), (R, 7.0)], 40)
    ringe(b, X, Z, HE, [(R + 0.12, 1.7), (R + 0.12, 2.5), (R, 2.55)], 40)
    ringe(b, X, Z, HE, [(R, 6.9), (R + 0.2, 7.0), (R + 0.2, 7.5), (R + 0.6, 7.7), (R + 0.6, 8.0), (R - 0.1, 8.05)], 40)
    ringe(b, X, Z, ST, [(R - 0.2, 8.0), (R - 0.2, 9.0), (R, 9.05), (R, 9.35), (R - 0.5, 9.4)], 40)
    for i in range(20):  # Halbsäulen, dazwischen Rundbogennischen
        g = TAU * i / 20
        c, s = math.cos(g), math.sin(g)
        if s > 0.8:
            continue
        b.dreh(HE, X + c * (R + 0.05), Z + s * (R + 0.05), [(0.34, 2.5), (0.27, 2.75), (0.24, 6.4), (0.4, 6.9)], 8, False)
        h = TAU * (i + 0.5) / 20
        c, s = math.cos(h), math.sin(h)
        if s < 0.75:
            w = Wand(b.on, (X + c * (R - 0.05) - s * 0.6, Z + s * (R - 0.05) + c * 0.6), (X + c * (R - 0.05) + s * 0.6, Z + s * (R - 0.05) - c * 0.6))
            w.poly('stein#b5a988', umriss('b', w.L / 2, 3.0, 0.85, 3.2, 0.1), 0.03)
            w.poly(DARK if i % 3 == 0 else ST, umriss('b', w.L / 2, 3.0, 0.85, 3.2), 0.05)
    b.dreh(DA, X, Z, [(R - 0.45, 9.35)] + [((R - 0.6) * math.cos(TAU / 4 * k / 8), 9.5 + 3.6 * math.sin(TAU / 4 * k / 8)) for k in range(8)] + [(1.75, 13.0)], 32, False)
    for i in range(16):
        g = TAU * i / 16
        c, s = math.cos(g), math.sin(g)
        b.on('blech#76808a').tube([(X + c * (R - 0.6) * math.cos(TAU / 4 * k / 6), 9.55 + 3.6 * math.sin(TAU / 4 * k / 6), Z + s * (R - 0.6) * math.cos(TAU / 4 * k / 6)) for k in range(6)], 0.05, seg=3, caps=False)
    ringe(b, X, Z, 'blech#76808a', [(1.85, 12.7), (1.85, 13.3), (1.75, 13.35)], 24)
    b.dreh('klar#dfe9e6', X, Z, [(1.75, 13.3), (1.2, 14.0), (0.1, 14.4)], 16, False)
    kreuz(b, X, 14.3, Z, 1.7, 0x4b5054)
    # Vorhalle mit vier Säulen und Dreiecksgiebel
    b.quader(ST, 2.4, 8.4, 1.7, 7.0, -7.0, -5.2)
    for x in (2.6, 4.4, 6.4, 8.2):
        b.saeule(HE, x, -3.2, 1.7, 6.4, 0.3)
    b.quader(HE, 2.0, 8.8, 6.4, 7.3, -6.0, -2.7)
    b.quader(HE, 1.8, 9.0, 7.3, 7.55, -6.0, -2.5, True)
    w = Wand(b.on, (1.8, -2.6), (9.0, -2.6))
    w.poly(ST, [(0.0, 7.55), (7.2, 7.55), (3.6, 9.2)], -0.02)
    for e in (-1, 1):
        q = sorted(((3.6 + e * 3.7, 7.5), (3.6, 9.05)))
        w.poly(HE, [(q[0][0], q[0][1]), (q[1][0], q[1][1]), (q[1][0], q[1][1] + 0.25), (q[0][0], q[0][1] + 0.25)], 0.1)
        b.on(0x8d9396).face([w.P(q[0][0], q[0][1] + 0.25, 0.1), w.P(q[1][0], q[1][1] + 0.25, 0.1), w.P(q[1][0], q[1][1] + 0.25, -4.2), w.P(q[0][0], q[0][1] + 0.25, -4.2)], (e * 0.4, 1, 0))
    b.quader(ST, 3.6, 7.2, 1.7, 6.5, -5.4, -4.7)
    v = Wand(b.on, (2.4, -4.68), (8.4, -4.68))
    v.poly(HE, umriss('r', 3.0, 1.7, 1.7, 3.6, 0.2), 0.03)
    v.poly('blech#3f4a41', umriss('r', 3.0, 1.7, 1.7, 3.6), 0.06)
    v.bar('blech#6f7a5e', 2.97, 3.03, 1.7, 5.3, 0.06, 0.1, ends=False)
    for i in range(9):  # Freitreppe zwischen Wangen
        b.quader('stein#a9a394', 1.7, 9.1, -0.4, 1.7 - 0.19 * i, -2.4 + 0.32 * i, -2.08 + 0.32 * i)
    for x in (1.2, 9.6):
        b.quader(HE, x - 0.45, x + 0.45, -0.4, 1.9, -2.6, 0.7)
        b.on(HE).ellipsoid((x, 2.35, 0.2), (0.42, 0.42, 0.42), 10, 7)
    for x0, x1 in ((-2.2, 0.75), (10.05, 14.0)):
        b.quader('stein#a09886', x0, x1, -0.4, 1.2, -0.5, 0)
    return a.fertig()


# ---------------------------------------------------------------- Theater

def kammerspiele():
    PU, KA, GR = 'stoff#d9cfae', 'stoff#c2b894', 0x8c8b85
    a = Amt('Kammerspiele')
    b, k = a.b, a.koerper
    a.leer()
    r = 1.6
    ecke = lambda x, z, g0: [(x + r * math.cos(math.radians(g0 - 15 * i)), z + r * math.sin(math.radians(g0 - 15 * i))) for i in range(7)]
    # Foyer mit runden Ecken (von vorn links gegen den Uhrzeigersinn)
    foyer = [(-6.4, -0.2), (6.6, -0.2), (6.6, -1.0)] + ecke(13.8, -2.6, 90) + [(15.4, -19), (-14.8, -19)] + ecke(-13.2, -2.6, 180) + [(-6.4, -1.2)]
    a.ring(foyer, -0.4, 4.9, 'foyer', 1)
    a.dachflaeche(*[(x, 4.9, z) for x, z in foyer], marke='foyer')
    k(-8.8, 9.3, -40, -5.6, 4.0, 9.4, 0, art='offen', marke='saal')
    for z0, z1, q in ((-40, -13.5, 0),):
        a.dachflaeche((-8.8, 9.4, z1), (0.3, 10.5, z1), (0.3, 10.5, z0), (-8.8, 9.4, z0))
        a.dachflaeche((0.3, 10.5, z1), (9.3, 9.4, z1), (9.3, 9.4, z0), (0.3, 10.5, z0))
    a.dachflaeche((-8.8, 9.4, -5.6), (9.3, 9.4, -5.6), (0.3, 10.5, -13.5))
    a.dachflaeche((-8.8, 9.4, -5.6), (0.3, 10.5, -13.5), (-8.8, 9.4, -13.5))
    a.dachflaeche((9.3, 9.4, -5.6), (9.3, 9.4, -13.5), (0.3, 10.5, -13.5))
    k(-8.5, 9.4, -58.6, -40, 5, 16.0, 1.2, art='walm', marke='turm')
    k(-13.4, -8.5, -40, -19, -0.4, 6.4, art='flach', marke='seite', ohne='rh')
    k(9.3, 15.1, -40, -19, -0.4, 7.0, art='flach', marke='seite', ohne='lh')
    k(-14.2, -8.5, -58.6, -40, -0.4, 10.3, art='flach', marke='hinten', ohne='r')
    k(9.4, 15.6, -67, -40, -0.4, 10.3, art='flach', marke='hinten', ohne='l')
    k(-14.2, 9.4, -67.2, -58.6, -0.4, 12.0, art='flach', marke='hinten')

    def regel(f):
        f.mat, L, m = PU, f.L, f.marke
        f.sockel('stein#8c8576', 0.45, 0.04)
        if m == 'foyer':
            if f.richtung(0, 1, 5):
                if L > 10:  # Eingang: vier dunkle Pfeiler, Glastüren
                    f.offen('r', L / 2, 0.05, 7.6, 3.0, cols=3, rows=(0.72,), rahmen=0x3a3632, glas=HALLE, t=1.0)
                    f.danach.append(lambda: [f.w.bar('stein#4c4843', L / 2 + e - 0.28, L / 2 + e + 0.28, 0, 3.0, -0.5, 0.08) for e in (-3.8, -1.27, 1.27, 3.8)])
                    for e in (-5.3, 5.3):
                        f.offen('r', L / 2 + e, 1.0, 1.0, 1.7, cols=1, rows=(), rahmen=0x6b665a, glas=HALLE, t=0.15)
                elif L > 5:
                    f.offen('r', L / 2, 1.1, 4.4, 1.9, cols=1, rows=(), rahmen=0x6b665a, glas=HALLE, t=0.2)
            elif abs(f.n[0]) > 0.9 and L > 8:
                f.reihe('r', 1.6, 1.0, 1.6, schritt=2.4, cols=2, rows=())
            f.band(KA, 4.55, 0.35, 0.22)
        elif m == 'saal':
            if f.richtung(0, 1, 5):
                f.reihe('r', 5.6, 0.55, 2.4, schritt=0.95, rand=1.0, cols=1, rows=(), t=0.35, rahmen=0x5e584c)
            elif abs(f.n[0]) > 0.9:
                f.reihe('r', 7.4, 0.55, 1.4, schritt=0.95, rand=1.0, cols=1, rows=(), t=0.3, rahmen=0x5e584c)
            f.band(KA, 9.05, 0.35, 0.35)
        elif m == 'turm':
            if f.richtung(0, 1, 5):
                f.reihe('r', 11.4, 0.6, 2.2, schritt=1.3, rand=1.6, cols=1, rows=(), t=0.25, rahmen=0x5e584c)
            f.band(KA, 15.6, 0.4, 0.4)
        elif m == 'seite' and abs(f.n[0]) > 0.9:
            f.reihe('r', 1.0, 1.2, 1.7, schritt=3.0, cols=2, rows=())
            f.reihe('r', 4.2, 1.2, 1.2, schritt=3.0, cols=2, rows=())
            f.band(KA, f.eck - 0.3, 0.3, 0.2)
        elif m == 'hinten':
            for y in (1.0, 4.2, 7.4):
                f.reihe('r', y, 1.2, 1.7, schritt=3.2, cols=2, rows=()) if L > 4 else None
            f.band(KA, f.eck - 0.3, 0.3, 0.2)
    a.waende(regel)
    a.daecher(GR, 0.35, 0.2, trauf=KA, rand=KA, attika=0.35, flach=GR, rinne=False, first=False)
    w = Wand(b.on, (-6.4, -0.2), (6.6, -0.2))  # Vordach mit Schriftzug, Dachterrasse
    w.bar('stoff#b9b094', 0.6, w.L - 0.6, 3.25, 3.5, 0, 2.0)
    schrift_an(w, 'KAMMERSPIELE', w.L / 2, 3.65, 0.75, 'licht#e8efe9', 0.17, 1.0)
    w.bar(0x4a4b4a, 1.6, w.L - 1.6, 5.9, 8.0, -1.6, -1.35, back=True)
    w.q('licht#8fae4a', 1.8, w.L - 1.8, 6.1, 7.8, -1.33)
    for p, q in (((-13.4, -1.6), (13.9, -1.6)), ((-14.2, -2.6), (-14.2, -18.6)), ((14.8, -2.6), (14.8, -18.6))):
        gelaender(b, (p[0], 5.2, p[1]), (q[0], 5.2, q[1]), 0.95, 0x55564f)
    for x, z in ((-4.2, -44), (4.6, -44)):
        b.quader(0xd4d6d6, x - 1.4, x + 1.4, 16.2, 17.0, z - 0.9, z + 0.9)
    b.klima(-10.8, -47, 10.3, 2.4, 3.2, 1.4)
    b.klima(-3.4, -16.2, 10.2, 1.8, 1.8, 0.9)
    return a.fertig()


def kleinestheater():
    PU, ZG = 'stoff#dedcd4', 'ziegel#8a6a4c'
    a = Amt('Kleines-Theater')
    b, k = a.b, a.koerper
    a.leer()
    k(-7.7, 8.2, -11.9, -5.3, -0.4, 7.2, 5.4, art='walm', marke='haus')
    k(-5.2, 5.2, -5.4, 0, -0.4, 7.2, 4.4, 'z', 'sattel', 'giebel', ohne='h')
    a.vieleck(0.7, -11.9, 3.0, 8, -0.4, 5.6, 1.4, 'erker')
    a.vieleck(-7.7, -8, 2.0, 10, -0.4, 6.6, 1.6, 'erker')
    k(2.8, 10.2, 3, 11, -0.4, 3.7, art='offen', marke='foyer', side=1)

    def regel(f):
        f.mat, L, m = PU, f.L, f.marke
        f.sockel('stein#8f8b82', 0.4, 0.05)
        if m == 'foyer':
            n = 3 if abs(f.n[1]) > 0.5 else 3
            for u in f.achsen(n=n, rand=0.35):
                f.offen('r', u, 0.55, L / n - 0.75, 2.3, cols=2, rows=(), rahmen=0xd8d6cd, glas=HALLE, t=0.2)
            for i in range(n + 1):
                f.lisene('stoff#c9c7be', min(max(0.35 + (L - 0.7) * i / n, 0.22), L - 0.22), 0.4, 0, 3.2, 0.1)
            f.band('stoff#efede6', 3.0, 0.75, 0.14)
        elif L > 1.6:
            laden = dict(laden=0x4f6b57) if m != 'erker' else {}
            for y, h in ((1.1, 1.7), (4.1, 1.6)):
                f.reihe('r', y, 1.05, h, schritt=2.9, **SPROSSEN, rahmen=0xf1efe9, **laden) if y + h < f.eck - 0.2 else None
            if m == 'giebel' and f.richtung(0, 1, 5):
                f.offen('r', L / 2, 7.6, 1.2, 1.5, **SPROSSEN, rahmen=0xf1efe9)
    a.waende(regel)
    a.daecher(ZG, 0.55, 0.35, trauf=0x6b5a48)
    for d in a.dach:
        if d.flaeche > 40 and d.steil > 0.5:
            a.gauben(d, [0.2, 0.4, 0.6, 0.8], 1.0, 1.2, ZG, 0xe9e6dc, ein=1.3, bogen=0.0, seite='ziegel#7a5a40')
    # Kassenhaus: geschweiftes Ziegeldach mit Gaube, Schriftzug
    x, z = 6.5, 7
    prof = ((0.55, 3.75), (0.25, 4.7), (-0.35, 5.7), (-1.4, 6.7), (-3.0, 7.5))
    ecken = lambda o: [(x - 3.7 - o, z + 4 + o), (x + 3.7 + o, z + 4 + o), (x + 3.7 + o, z - 4 - o), (x - 3.7 - o, z - 4 - o)]
    for (o0, y0), (o1, y1) in zip(prof, prof[1:]):
        p, q = ecken(o0), ecken(o1)
        for i in range(4):
            j = (i + 1) % 4
            b.on(ZG).face([(p[i][0], y0, p[i][1]), (p[j][0], y0, p[j][1]), (q[j][0], y1, q[j][1]), (q[i][0], y1, q[i][1])], ((0, 1, 0.8), (0.8, 1, 0), (0, 1, -0.8), (-0.8, 1, 0))[i])
    flaechen(b, ZG, ecken(-3.0), 7.5)
    w = Wand(b.on, (2.8, 11), (10.2, 11))
    b.quader(PU, x - 1.0, x + 1.0, 4.4, 5.8, z + 2.2, z + 3.9)
    v = Wand(b.on, (x - 1.0, z + 3.9), (x + 1.0, z + 3.9))
    v.q(G, 0.2, 1.8, 4.55, 5.6, 0.02)
    for u in (0.2, 0.6, 1.0, 1.4, 1.76):
        v.bar(0xf1efe9, u, u + 0.05, 4.55, 5.6, 0.02, 0.05, ends=False)
    b.pyramide(ZG, x, z + 3.1, 5.75, 1.6, 1.3)
    schrift_an(w, 'KLEINES THEATER', 3.7, 3.2, 0.42, 0x44484a, 0.17, 0.2)
    return a.fertig()


# ---------------------------------------------------------------- Rathaus Bad Godesberg

def rathaus():
    a = Amt('Rathaus-Godesberg')
    b = a.b
    a.felder = [f for f in a.felder if not (f.richtung(0, 1, 5) and f.m[1] > -1.5)]
    HE = 'stoff#e6e4dc'
    #        x0,    x1, Wand,           Rahmen, Achsen
    teile = ((-65.6, -56, 'stoff#c3d0c4', HE, 3), (-56, -41, 'stoff#c3d0c4', HE, 5), (-41, -8, 'stoff#dcd6be', HE, 10), (-8, 8, 'stoff#deb9b0', 'stoff#dcdde0', 5), (8, 24.8, 'stoff#8c5a50', 'stoff#d9d2c2', 5), (28.6, 46, 'stoff#dccf9f', HE, 5))
    for i, (x0, x1, *_) in enumerate(teile):
        z = 0.4 if i == 1 else 0.0
        a.ring([(x0, z), (x1, z)], -0.4, 12.0 if i < 5 else 10.1, f'haus{i}', 1, (1,))
        if i == 1:
            for e, q in ((x0, 0), (x1, 1)):
                b.quader('stoff#c3d0c4', e - 0.02, e + 0.02, -0.4, 12.0, 0, 0.4)

    def regel(f):
        L = f.L
        if not f.marke:
            f.mat = 'stoff#dcd6be' if f.m[0] < 26 else 'stoff#dccf9f'
            if f.side and L > 2 and f.y0 < 1:
                fassade(f, f.mat, [(1.2, 1.8, 1.15), (4.9, 2.0, 1.15), (8.4, 1.6, 1.15)], 3.1, was=dict(cols=2, rows=(0.36, 0.68), rahmen=0xf4f3ee))
            f.band(HE, f.eck - 0.35, 0.35, 0.25)
            return
        i = int(f.marke[4:])
        _, _, f.mat, rah, n = teile[i]
        gew = dict(**SPROSSEN, rahmen=0xf4f3ee, gewaende=(rah, 0.2, 0.06), t=0.2)
        f.sockel('stein#8f8c84', 0.6, 0.06)
        us = f.achsen(n=n, rand=0.9)
        if i == 3:
            sg = 'stoff#dcdde0'
            f.offen('r', L / 2, 0.02, 8.4, 3.2, cols=3, rows=(), rahmen=0x3a3734, glas=HALLE, t=1.3)
            f.danach.append(lambda: [f.w.bar('stein#c4bfb0', L / 2 + e - 0.35, L / 2 + e + 0.35, 0, 3.2, -0.6, 0.02) for e in (-1.4, 1.4)])
            for u in (us[0] - 0.1, us[-1] + 0.1):
                f.offen('r', u, 1.2, 1.15, 1.8, **gew)
            for u in us:
                f.offen('r', u, 5.0, 1.25, 2.5, sturz=(sg, 'giebel'), **gew)
                f.offen('r', u, 8.6, 1.2, 1.9, **gew)
                f.danach.append(lambda u=u: gelaender(b, f.w.P(u - 0.7, 5.0, 0.2), f.w.P(u + 0.7, 5.0, 0.2), 0.7, 0x33363a))
            f.fugen('stoff#c2c3c6', 0.8, 4.0, 0.42)
            f.band(sg, 4.1, 0.3, 0.16)
            f.quader(sg, 4.4, 11.4, 0.5, (0.9, 0.6), 0.05)
            schrift_an(f.w, 'RATHAUS', L / 2, 3.42, 0.46, 0xa88a4a, 0.16, 0.05)
        else:
            for k, (y, h) in enumerate(((1.2, 1.9), (4.9, 2.2), (8.5, 1.8)) if i < 5 else ((1.2, 1.9), (4.6, 2.1), (7.6, 1.4))):
                for u in us:
                    f.offen('r', u, y, 1.15, h, bank=rah, **gew)
                    f.danach.append(lambda u=u, y=y: gelaender(b, f.w.P(u - 0.62, y, 0.16), f.w.P(u + 0.62, y, 0.16), 0.55, 0x33363a)) if k == 1 else None
            f.band(rah, 4.0, 0.25, 0.12)
            if i in (1, 4):
                f.quader(rah, 0.6, 11.4, 0.5, (0.8, 0.5), 0.05)
        f.profil(rah, f.eck, 0.55, 0.45)
    a.waende(regel)
    a.daecher('schiefer#4f555c', 0.4, 0.2, trauf=HE)
    tr = Wand(b.on, (-65, 0), (25, 0), 12.1)  # Gauben je Haus auf der Straßenseite
    for x in (-62, -58.5, -53, -48.5, -44, -37, -31, -25, -19, -13, 11.5, 16.4, 21):
        W.gaube(b, tr, x + 65, 0.74, 1.1, 1.3, 1.8, 'schiefer#4f555c', 'schiefer#4f555c', WEISS, bogen=0.0, o=-0.9, spalten=2, sprossen=(0.5,))
    # Dreiecksgiebel mit rundem Fenster über dem Rathaus
    w = Wand(b.on, (-5.6, 0.1), (5.6, 0.1))
    w.poly('stoff#deb9b0', [(0, 12), (w.L, 12), (w.L / 2, 16.6)], 0)
    for e in (-1, 1):
        q = sorted(((w.L / 2 + e * (w.L / 2 + 0.4), 11.9), (w.L / 2, 16.7)))
        w.poly('stoff#dcdde0', [q[0], q[1], (q[1][0], q[1][1] + 0.4), (q[0][0], q[0][1] + 0.4)], 0.3)
        b.on('schiefer#4f555c').face([w.P(q[0][0], q[0][1] + 0.42, 0.3), w.P(q[1][0], q[1][1] + 0.42, 0.3), w.P(q[1][0], q[1][1] + 0.42, -6), w.P(q[0][0], q[0][1] + 0.42, -6)], (e * 0.6, 1, 0))
    kreis(w, 'stoff#dcdde0', w.L / 2, 13.9, 1.05, 0.3, 0.1, 20)
    w.poly(DARK, umriss('k', w.L / 2, 13.0, 1.8, 0), 0.05)
    for i in range(7):  # Pflanzkübel vor der Front
        x = -52 + 11 * i
        b.quader('stein#8b877e', x - 1.1, x + 1.1, 0, 0.55, 2.0, 3.1)
        b.on(0x55753a).ellipsoid((x, 0.75, 2.55), (0.95, 0.4, 0.45), 7, 5)
    return a.fertig()


# ---------------------------------------------------------------- Kurfürstenbad

def kurfuerstenbad():
    HO, SW, ST = 'holz#4a4650', 'stein#6d6e6c', 0x8f8d86
    a = Amt('Kurfuerstenbad')
    b = a.b

    def regel(f):
        L = f.L
        f.mat = 'stein#a9a79f'
        if f.top < 5:  # Eingangsflügel aus Schieferbruch
            f.mat = SW
            f.reihe('r', 1.7, 2.2, 1.3, schritt=3.6, cols=1, rows=(), rahmen=0xd0d2d0) if L > 4 and f.side else None
            return
        if f.top > 12:
            if f.side and L > 8:  # Schwimmhalle: hohe Glaswand unter dunkler Holzblende
                f.offen('r', L / 2, 2.4, L - 2.4, 6.4, cols=round(L / 2.2), rows=(0.34, 0.67), rahmen=0xb9bcba, glas='spiegel#46595c', t=0.4)
            f.danach.append(lambda: f.w.bar(HO, -0.1, L + 0.1, 9.3, 13.6, 0, 0.14)) if L > 1 else None
            return
        if f.side and L > 2 and f.y0 < 2:
            if f.richtung(0, 1, 5) and f.m[0] < 27:
                f.offen('r', L / 2, 0.1, L - 1.0, 2.9, cols=4, rows=(0.7,), rahmen=0xd8dad8, glas=HALLE, t=0.9)
                schrift_an(f.w, 'KURFÜRSTENBAD', L / 2, 3.25, 0.42, 0xc9ccca, 0.16, 0.12)
            else:
                f.reihe('r', 1.2, 2.2, 1.4, schritt=3.4, cols=2, rows=(), rahmen=0xd0d2d0)
            f.reihe('r', 5.4, 2.4, 1.3, schritt=3.4, cols=2, rows=(), rahmen=0xe6e7e4, t=0.1, luft=0.02)
        f.danach.insert(0, lambda: [f.w.bar(HO, p, q, y0, y1, 0, 0.1) for p, q, y0, y1 in ((-0.05, L + 0.05, 3.9, 5.3), (-0.05, L + 0.05, 6.8, f.top))]) if L > 1 and f.y0 < 5 else None
    a.waende(regel)
    a.daecher(0x77736f, rand='blech#8d9294', attika=0.4, flach=0x77736f)
    b.klima(-14, -2.0, 13.5, 2.4, 1.8, 1.4)
    b.klima(22.8, -9.6, 8.3, 1.6, 1.8, 1.0)
    b.klima(22.8, -3, 8.3, 1.6, 1.8, 1.0)
    return a.fertig()


# ---------------------------------------------------------------- Wissenschaftszentrum mit Technikmuseum

def wissenschaft():
    RO, GR, LA = 'blech#7f4038', 'stein#b5b3aa', 'blech#8d9194'
    a = Amt('Wissenschaftszentrum')
    b = a.b
    a.leer()
    ho = [(-37, -50), (-20, -50), (-8, -38), (-30.5, -15), (-50, -36.5)]
    re = [(43, -58), (64, -38), (51.5, -25), (35.5, -25), (22.8, -37.5)]
    gemeinsam(a, 'buero', ho, 2, 28)
    gemeinsam(a, 'buero', re, 2, 21.3)
    gemeinsam(a, 'mitte', [(-13, -44.4), (6, -44.4), (6, -41), (27, -41.6), (22.8, -37.5), (8.6, -30), (-1, -32), (-8, -38)], 3, 18)
    gemeinsam(a, 'sockel', [(-34, -11.5), (-24, -9), (-14, -9), (-5, 0), (7, 0), (12, -5), (12, -18), (20, -25), (35.5, -25), (22.8, -37.5), (8.6, -30), (-1, -32), (-8, -38), (-30.5, -15)], 0, 8.2, 1)
    gemeinsam(a, 'museum', [(-67, -14), (-60, -17), (-42, -17), (-42, -4.5), (-57.5, -4.5), (-67, -9)], 2, 15)
    gemeinsam(a, 'fuss', [(-76.5, -15), (-70, -19.6), (-41, -19.6), (-40, -3.4), (-76.5, -3.4)], 0, 8.8, 1)
    a.koerper(-37, -21, -44, -32, 28, 31.4, art='flach', marke='technik')
    a.koerper(35.5, 48, -43, -32, 21.3, 25, art='flach', marke='technik')
    a.koerper(-60, -36, -36, -17, 0, 7.8, art='flach', marke='fuss')

    def regel(f):
        L, m = f.L, f.marke
        f.mat = GR
        if m in ('buero', 'mitte', 'museum'):
            st = 3.65
            n = int((f.top - 3) / st)
            for j in range(n):  # Fensterband, darunter roter Umgang mit Geländer und Lamellen
                y = f.top - st * (n - j) + 0.75
                f.offen('r', L / 2, y, L - 0.6, 2.3, cols=max(1, round(L / 1.3)), rows=(0.3,), rahmen=0x7a463e, glas='spiegel#3b474c', t=0.2)

                def umgang(y=y):
                    f.w.bar(RO, -0.7, L + 0.7, y - 0.45, y - 0.15, 0, 1.0)
                    for q in (0.35, 0.8):
                        f.w.bar(RO, -0.6, L + 0.6, y + q, y + q + 0.06, 0.92, 0.98)
                    k = max(1, round(L / 3.9))
                    for i in range(k + 1):
                        u = min(max(L * i / k, 0.05), L - 0.05)
                        f.w.bar(RO, u - 0.05, u + 0.05, y - 0.15, y + 0.85, 0.9, 1.0, ends=True)
                        if i < k and (i * 7 + int(y)) % 3 == 0:
                            f.w.bar(LA, L * i / k + 0.15, L * (i + 1) / k - 0.15, y + 1.0, y + 2.35, 0.3, 0.36)
                f.danach.append(umgang)
            f.band(RO, f.top - 0.35, 0.35, 0.5)
        elif m == 'sockel':
            if f.y0 < 1 and L > 5 and f.richtung(0, 1, 60):
                f.offen('r', L / 2, 3.2, L - 1.6, 2.7, cols=max(2, round(L / 1.6)), rows=(), rahmen=0x7a463e, glas=HALLE, t=0.8)
            f.danach.append(lambda: (f.w.bar(LA, -0.5, L + 0.5, 6.4, 8.5, 0, 0.9), f.w.bar(RO, -0.5, L + 0.5, 6.1, 6.4, 0, 0.95)))
        elif m == 'fuss':
            if L > 4 and f.y0 < 1:
                f.offen('r', L / 2, 4.0, L - 1.6, 2.0, cols=max(2, round(L / 1.6)), rows=(), rahmen=0x7a463e, glas=HALLE, t=0.5)
            f.danach.append(lambda: (f.w.bar(LA, -0.4, L + 0.4, f.top - 1.2, f.top + 0.3, 0, 0.6), f.w.bar(RO, -0.4, L + 0.4, f.top - 1.5, f.top - 1.2, 0, 0.65)))
        else:
            f.mat = LA
    a.waende(regel)
    a.daecher(lambda d: 0xa5a39b, rand='blech#9da1a2', attika=0.35, flach=0xa5a39b)
    # begrünte Terrassen und Kollektoren
    for x, z, rx, rz, y in ((-3, -40, 2.4, 2.6, 18), (12, -38, 3, 1.4, 18), (20, -39, 2, 1.0, 18), (-49, -26, 5, 4, 7.8), (-71, -12, 2.4, 2, 8.8), (-46, -30, 4, 2, 7.8), (-54, -18.6, 6, 0.7, 8.8)):
        b.on(0x55753a).ellipsoid((x, y, z), (rx, 0.9, rz), 9, 5)
    for i in range(5):
        for j in range(3):
            x, z = -62 + 4.2 * i, -14.6 + 3.4 * j
            if j == 0 and i == 0:
                continue
            b.on('spiegel#1d2a40').face([(x, 15.4, z + 1.4), (x + 3.4, 15.4, z + 1.4), (x + 3.4, 15.9, z), (x, 15.9, z)], (0, 1, 0.3))
    # Eingang des Museums: gläsernes Zeltdach auf Stahlstützen, dunkle Dreieckssäulen
    cx, cz, r = -83.5, -5.5, 4.6
    P = [(cx - r, cz + r), (cx + r, cz + r), (cx + r, cz - r), (cx - r, cz - r)]
    for i in range(4):
        p, q = P[i], P[(i + 1) % 4]
        b.on('klar#cfe0dc').face([(p[0], 6.2, p[1]), (q[0], 6.2, q[1]), (cx, 8.4, cz)], ((0, 1, 1), (1, 1, 0), (0, 1, -1), (-1, 1, 0))[i])
        b.on(0x9aa3a5).tube([(p[0], 6.2, p[1]), (q[0], 6.2, q[1])], 0.09, seg=5)
        b.on(0x9aa3a5).tube([(p[0], 6.2, p[1]), (cx, 8.4, cz)], 0.07, seg=5)
        b.on(0x9aa3a5).tube([(p[0], 2.6, p[1]), (p[0], 6.2, p[1])], 0.1, seg=6, caps=False)
        for k in range(1, 6):
            t = k / 6
            b.on(0xaab2b3).tube([(p[0] + (q[0] - p[0]) * t, 6.22, p[1] + (q[1] - p[1]) * t), (cx + (p[0] + (q[0] - p[0]) * t - cx) * 0.12, 8.2, cz + (p[1] + (q[1] - p[1]) * t - cz) * 0.12)], 0.03, seg=3)
    for i in range(3):
        x, z = -84.5 + 1.9 * i, 0.6 + 1.0 * i
        b.on(0x33383b).tube([(x, 2.4, z), (x, 7.6, z)], 0.09, seg=6)
        b.dreh(0x33383b, x, z, [(0.75, 7.4), (0.02, 10.6)], 3, True)
    return a.fertig()


def transrapid():
    """Magnetschwebebahn von 1983 als Denkmal auf ihrem Betonfahrweg (ohne Firmenzeichen)"""
    b = Bau()
    WE, GR = 0xe2e5e0, 0x3f8f57
    BE = 'stein#b3b1a8'
    #   Querschnitt des Wagenkastens (z, y) ab Unterkante, eine Hälfte
    q = [(1.55, 0.0), (1.72, 0.5), (1.75, 1.5), (1.62, 2.3), (1.25, 2.85), (0.6, 3.1), (0.0, 3.15)]
    ring = [(z, y) for z, y in q] + [(-z, y) for z, y in q[-2::-1]]
    Y = 2.7
    st = [(-13.3, 1, 1, 0), (8.6, 1, 1, 0), (10.6, 0.96, 0.93, 0.02), (12.0, 0.84, 0.74, 0.08), (13.0, 0.6, 0.45, 0.2), (13.5, 0.3, 0.16, 0.32)]
    pt = [[(x, Y + h * 3.15 * 0.3 + y * ky, z * kz) for z, y in ring] for x, kz, ky, h in st]
    for k, (p, r) in enumerate(zip(pt, pt[1:])):
        for i in range(len(ring) - 1):
            m = ((p[i][1] + p[i + 1][1]) / 2, (p[i][2] + p[i + 1][2]) / 2)
            y = ring[i][1] / 2 + ring[i + 1][1] / 2
            mat = 'spiegel#26332f' if k == 2 and y > 1.6 or k == 1 and 1.6 < y < 2.2 else WE  # umlaufende Frontscheibe
            b.on(mat).face([p[i], p[i + 1], r[i + 1], r[i]], (0.2 if r is not pt[1] else 0, m[0] - Y - 1.4, m[1]))
    b.on(WE).face(pt[-1], (1, 0, 0))
    b.on(WE).face(pt[0], (-1, 0, 0))
    for s in (-1, 1):
        n = (0, 0.15, s)
        P = lambda x, y, z: (x, Y + y, s * z)
        b.on(GR).face([P(-13.3, 1.32, 1.765), P(8.6, 1.32, 1.765), P(8.6, 2.28, 1.635), P(-13.3, 2.28, 1.635)], n)  # grünes Fensterband
        for i in range(12):
            x = -12.4 + 1.72 * i
            b.on('spiegel#26332f').face([P(x, 1.42, 1.775), P(x + 1.4, 1.42, 1.775), P(x + 1.4, 2.18, 1.67), P(x, 2.18, 1.67)], n)
        for x in (-5.4, 5.2):
            b.on(0xcfd4cf).face([P(x, 0.2, 1.71), P(x + 1.0, 0.2, 1.71), P(x + 1.0, 2.2, 1.67), P(x, 2.2, 1.67)], n)
        b.quader(WE, -13.3, 9.6, Y - 1.05, Y + 0.02, s * 1.55 - 0.18, s * 1.55 + 0.18, True)  # umgreifende Schürze
        b.quader(0x6d7270, -13.2, 9.4, Y - 1.2, Y - 1.05, s * 1.35 - 0.3, s * 1.35 + 0.3, True)
    b.quader(BE, -13.6, 10.6, Y - 0.65, Y - 0.12, -1.2, 1.2, True)  # Fahrwegträger auf zwei Stützen
    b.quader(BE, -13.6, 10.6, Y - 1.5, Y - 0.65, -0.55, 0.55, True)
    for x in (-10.5, 7.2):
        b.quader(BE, x - 0.8, x + 0.8, -0.4, Y - 1.5, -0.9, 0.9)
        b.quader(BE, x - 1.1, x + 1.1, Y - 1.8, Y - 1.5, -1.1, 1.1, True)
    return b.t.skins


# ---------------------------------------------------------------- Hochkreuz

def hochkreuz():
    """Gotische Wegesäule (Kopie von 1981): vier Geschosse aus Wimpergen, Fialen und Nischen mit Figuren (allgemeine Formen), Kreuzblume"""
    b = Bau()
    ST, DU = 'stein#6f6152', 0x4a4038
    for i in range(3):
        r = 2.1 - 0.42 * i
        b.quader('stein#8a7f70', -r, r, -0.4 + 0.28 * i if i else -0.4, 0.28 * (i + 1), -r, r)
    ab, breit = 0.84, 0.92
    for g, (h, br) in enumerate(((2.7, 0.92), (2.5, 0.72), (2.1, 0.52), (1.6, 0.34))):
        b.quader(ST, -br, br, ab, ab + 0.3, -br, br)
        k = br * 0.8
        b.quader(ST, -k, k, ab + 0.3, ab + h, -k, k)
        for e, s in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
            b.quader(ST, e * br - 0.13, e * br + 0.13, ab, ab + h * 0.92, s * br - 0.13, s * br + 0.13)
            fiale(b, ST, e * br, s * br, ab + h * 0.92, 0.13, 1.3)
        for w in b.haus(2 * k, 2 * k, 0, 0, 0):
            w.poly(DU, umriss('s', w.L / 2, ab + 0.55, w.L * 0.62, h * 0.66), 0.012)
            wimperg(b, w, w.L / 2, ab + h * 0.72, w.L * 1.05, h * 0.42, ST, ST, 0.2, 0.06, ST, False)
            if g in (1, 2):  # Figur in der Nische
                x, _, z = w.P(w.L / 2, 0, 0.12)
                b.dreh('stein#85725c', x, z, [(0.17, ab + 0.6), (0.14, ab + 1.0), (0.17, ab + 1.35), (0.07, ab + 1.5)], 7, False)
                b.on('stein#85725c').ellipsoid((x, ab + 1.6, z), (0.09, 0.12, 0.09), 7, 5)
        ab += h
    b.pyramide(ST, 0, 0, ab, 0.36, 1.5, r1=0.07)
    for i in range(4):
        for e, s in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            b.on(ST).ellipsoid((e * 0.2 * (1 - i / 5), ab + 0.3 + 0.32 * i, s * 0.2 * (1 - i / 5)), (0.08, 0.08, 0.08), 5, 4)
    for y, r in ((ab + 1.5, 0.3), (ab + 1.95, 0.2)):
        for e, s in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            b.on(ST).ellipsoid((e * r * 0.6, y, s * r * 0.6), (r * 0.6, 0.12, r * 0.6), 6, 4)
    b.on(ST).ellipsoid((0, ab + 2.2, 0), (0.1, 0.2, 0.1), 6, 5)
    return b.t.skins


# ---------------------------------------------------------------- Kirchen

def herzjesu():
    PU, ZG, SO, DA = 'stoff#e4e0d5', 'ziegel#96503c', 'stein#857b6d', 'schiefer#565b60'
    a = Amt('Herz-Jesu-Godesberg')
    b, k = a.b, a.koerper
    a.leer()
    k(-6, -1, -8.1, 0, -0.4, 21, 3.2, art='walm', marke='turm')
    k(-1, 26, -12.4, 5, -0.4, 8.8, 7.2, 'x', marke='schiff')
    k(6, 13.3, -14.5, 8.6, -0.4, 10.6, 5.4, marke='quer')
    a.vieleck(9.65, 8.6, 3.95, 8, -0.4, 10.6, 3.6, 'quer')
    a.vieleck(28.5, -3, 5, 8, -0.4, 13, 4, 'chor')
    k(2.7, 6, -15, -11, -0.4, 13.4, 3, art='zelt', marke='neben')
    k(1, 6, 4.4, 10.4, -0.4, 4.6, art='flach', marke='anbau')
    k(19.8, 33, 4, 8.5, -0.4, 4.5, 2.2, art='pult', first='h', marke='anbau')

    def regel(f):
        f.mat, L, m = PU, f.L, f.marke
        f.sockel(SO, 1.1, 0.14)
        vorn = f.richtung(-1, 0, 10)
        if m == 'turm':
            if vorn:  # dunkles Hauptportal unter einem Rundbogen, darüber schmale Schlitze
                f.offen('b', L / 2, 0.5, 3.4, 4.4, art='tuer', t=1.1, tuer=0x3a2c22, gewaende=(SO, 0.3, 0.1, 'offen'), oben=0x3a2c22)
                f.danach.append(lambda: freitreppe(f.w, L / 2, 5.0, 0.5, 4))
            for i in range(4):
                f.offen('b', L / 2 + (i - 1.5) * 1.25, 15.4, 0.6, 3.6, art='dunkel', t=0.5)
            f.band(PU, 20.6, 0.4, 0.18)
        elif m == 'schiff' and abs(f.n[1]) > 0.9:
            f.reihe('b', 3.6, 1.0, 3.9, schritt=3.4, rand=1.2, art='blei', mass=PU, t=0.4)
        elif m == 'quer':
            if L > 6:
                for i in range(3):
                    f.offen('b', L / 2 + (i - 1) * 1.7, 4.2, 0.95, 4.6 + (0.9 if i == 1 else 0), art='blei', mass=PU, t=0.4)
            else:
                f.offen('b', L / 2, 4.4, 0.95, 4.2, art='blei', mass=PU, t=0.4)
        elif m == 'chor':
            f.offen('b', L / 2, 7.6, 0.95, 3.8, art='blei', mass=PU, t=0.4)
        elif m == 'neben':
            f.offen('b', L / 2, 10.4, 0.9, 1.8, art='lamellen', t=0.3)
        elif m == 'anbau':
            f.reihe('b', 1.5, 0.9, 1.7, schritt=2.2, cols=2, rows=(0.6,), rahmen=0x6b5a48)
        f.band(PU, f.eck - 0.25, 0.25, 0.12) if m != 'turm' else None
    a.waende(regel)
    a.daecher(lambda d: DA if d.marke in ('turm', 'neben') else 0x85837c if d.steil < 0.14 else ZG, 0.45, 0.25, trauf=0x7b5a48, rand=ZG, attika=0.25, flach=0x85837c)
    kreuz(b, -3.5, 24.2, -4, 2.8, quer=(0, 1))
    kreuz(b, 4.35, 16.4, -13, 1.6)
    return a.fertig()


def andreaskirche():
    NE, AL, DA, ST = 'klinker#9c5f4c', 'klinker#7d6656', 'schiefer#4f545b', 'stein#a08c74'
    a = Amt('Andreaskirche')
    b, k = a.b, a.koerper
    a.leer()
    k(10.5, 32.6, -20.3, -0.3, -0.4, 8, 13.6, 'x', marke='halle')
    for z in (-4.7, -15.8):
        a.vieleck(7, z, 5.3, 8, -0.4, 14.5, 5.5, 'apsis')
    k(-4, 11, -16, -5, -0.4, 14.9, 6.7, 'x', marke='alt', ohne='l')
    for p, q in zip([(-4, -16), (-7, -14), (-8.4, -10.5), (-7, -7)], [(-7, -14), (-8.4, -10.5), (-7, -7), (-4, -5)]):
        a.ring([p, q], -0.4, 14.9, 'chor', 2, (1,))
        a.dachflaeche((p[0], 14.9, p[1]), (q[0], 14.9, q[1]), (-3.9, 21.6, -10.5))
    k(-2.4, 2.3, -5.2, 0, -0.4, 6.3, 3.4, art='pult', first='h', marke='tor')
    k(-8.2, 4.2, -22, -16.2, -0.4, 4, art='flach', marke='sakristei')

    def regel(f):
        L, m = f.L, f.marke
        f.mat = NE if m == 'halle' else AL
        f.sockel(ST, 0.7, 0.08)
        if m == 'halle':
            if abs(f.n[1]) > 0.9:
                f.reihe('r', 3.6, 0.5, 3.4, schritt=1.55, rand=1.0, art='dunkel', t=0.45)
            elif L > 12:
                for i in range(7):
                    h = (4.5, 6.5, 8.5, 9.5, 8.5, 6.5, 4.5)[i]
                    f.offen('r', L / 2 + (i - 3) * 2.0, 3.2, 0.5, h, art='dunkel', t=0.45)
                f.giebel('blech#5d6266', 0.12, 0.25)
        elif m in ('apsis', 'chor', 'alt'):
            br = min(2.0, L - 1.3)
            if L < 6:
                f.offen('s', L / 2, 5.2, br, 7.4, art='blei', mass=ST, cols=2, gewaende=(ST, 0.22, 0.08), t=0.45)
            f.band(ST, 4.6, 0.25, 0.12)
            f.band(ST, 14.4, 0.4, 0.2)
        elif m == 'tor' and f.richtung(0, 1, 10):
            f.offen('s', L / 2, 0.3, 2.0, 3.6, art='tuer', t=0.6, tuer=0x4a2f20, gewaende=(ST, 0.3, 0.1, 'offen'), oben=0x4a2f20)
        elif m == 'sakristei':
            f.reihe('r', 1.4, 1.0, 1.5, schritt=2.6, cols=2, rows=(), rahmen=0x5a4a3c)
    a.waende(regel)
    for z in (-4.7, -15.8):  # Eckstreben am Altbau
        for i in range(8):
            g = TAU * (i + 0.5) / 8
            x0, z0 = 7 + 5.45 * math.sin(g), z + 5.45 * math.cos(g)
            if (z0 - (-10.2)) * (1 if z > -10 else -1) > 5:
                b.quader(ST, x0 - 0.3, x0 + 0.3, -0.4, 12.2, z0 - 0.3, z0 + 0.3)
                b.pyramide(ST, x0, z0, 12.2, 0.42, 1.2)
    a.daecher(lambda d: 0x7d7a74 if d.steil < 0.14 else 'ziegel#6b5048' if d.m[0] > 11 else DA, 0.4, 0.2, trauf=0x5e4d42, rand=ST, attika=0.3, flach=0x7d7a74)
    b.dreh(AL, -2, -4.4, [(1.9, -0.4), (1.9, 16.5)], 8, False)
    b.dreh(ST, -2, -4.4, [(1.9, 16.4), (2.15, 16.6), (2.15, 17.0), (1.8, 17.1)], 8, False)
    b.dreh(DARK, -2, -4.4, [(1.45, 17.0), (1.45, 19.4)], 8, False)
    for i in range(8):
        g = TAU * i / 8
        b.on(ST).tube([(-2 + 1.65 * math.cos(g), 17.0, -4.4 + 1.65 * math.sin(g)), (-2 + 1.65 * math.cos(g), 19.5, -4.4 + 1.65 * math.sin(g))], 0.16, seg=4, caps=False)
    b.dreh(DA, -2, -4.4, [(2.15, 19.4), (1.5, 21.0), (0.04, 27.8)], 8, False)
    kreuz(b, -2, 27.7, -4.4, 2.0)
    return a.fertig()


def turmruengsdorf():
    PU, DA, ST = 'stoff#ece9e0', 'schiefer#4d5259', 'stein#a59a86'
    a = Amt('Kirchturm-Ruengsdorf')
    b, k = a.b, a.koerper
    a.leer()
    X, Z = 1.95, -3.0
    k(-1.3, 5.2, -6, 0, 2.2, 15.6, art='offen', marke='turm')
    k(-5.2, -1.3, -5.2, -0.8, -0.4, 3.2, 1.9, art='pult', first='r', marke='anbau', ohne='r')
    a.vieleck(1.9, -6.2, 2.9, 12, -0.4, 4.7, 1.4, 'apsis')

    def regel(f):
        f.mat, L, m = PU, f.L, f.marke
        if m == 'turm':
            for e in (-1.15, 1.15):  # gekuppelte Klangarkaden
                f.offen('b', L / 2 + e, 11.4, 1.5, 2.6, art='lamellen', t=0.45, gewaende=(ST, 0.16, 0.04))
            f.band(ST, 10.5, 0.3, 0.16)
            f.offen('b', L / 2, 6.8, 0.6, 1.5, art='dunkel', t=0.45)
            f.profil(ST, 15.6, 0.6, 0.4)
        elif m == 'anbau':
            f.offen('b', L / 2, 1.2, 0.7, 1.2, art='blei', mass=0x55504a, t=0.3)
        elif m == 'apsis' and f.n[1] < 0.2:
            f.offen('b', L / 2, 1.8, 0.65, 1.7, art='blei', mass=0x55504a, t=0.3)
    a.waende(regel)
    a.daecher(DA, 0.3, 0.15, trauf=ST)
    # geböschter Fuß mit Rundbogentor
    A, B, o = (6.5, 6.0), 2.2, 0.55
    q0 = [(-1.3 - o, o), (5.2 + o, o), (5.2 + o, -6 - o), (-1.3 - o, -6 - o)]
    q1 = [(-1.3, 0), (5.2, 0), (5.2, -6), (-1.3, -6)]
    for i, n in enumerate(((0, 0.2, 1), (1, 0.2, 0), (0, 0.2, -1), (-1, 0.2, 0))):
        j = (i + 1) % 4
        b.on(PU).face([(q0[i][0], -0.4, q0[i][1]), (q0[j][0], -0.4, q0[j][1]), (q1[j][0], B, q1[j][1]), (q1[i][0], B, q1[i][1])], n)
    w = Wand(b.on, (-1.3, 0.6), (5.2, 0.6))
    w.poly(ST, umriss('b', w.L / 2, 0, 1.7, 2.9, 0.3), 0.02)
    w.poly(0x4a3122, umriss('b', w.L / 2, 0, 1.7, 2.9), 0.05)
    w.q(0x2f2018, w.L / 2 - 0.02, w.L / 2 + 0.02, 0, 2.8, 0.06)
    for u0, u1 in ((w.L / 2 - 1.15, w.L / 2 - 1.13), (w.L / 2 + 1.13, w.L / 2 + 1.15)):
        w.bar(PU, u0, u1, 0, 3.0, -0.6, 0.02)
    # Helm: vom Viereck ins Achteck
    E = [(X + 3.75 * e, 15.6, Z + 3.5 * s) for e, s in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    r = 2.35
    A8 = [(X + r * math.sin(TAU * (i + 0.5) / 8), 19.4, Z + r * math.cos(TAU * (i + 0.5) / 8)) for i in range(8)]
    # Ecken 0 vorn rechts (22,5°), 7 vorn links
    paar = {0: (7, 0), 1: (1, 2), 2: (3, 4), 3: (5, 6)}
    for i in range(4):
        p, q = E[i], E[(i + 1) % 4]
        u, v = A8[paar[i][0]], A8[paar[i][1]]
        n = ((p[0] + q[0]) / 2 - X, 2, (p[2] + q[2]) / 2 - Z)
        b.on(DA).face([p, q, v, u], n)
        nx = A8[(paar[i][1] + 1) % 8]
        b.on(DA).face([q, nx, v], (q[0] - X, 2, q[2] - Z))
    for i in range(8):
        p, q = A8[i], A8[(i + 1) % 8]
        b.on(DA).face([p, q, (X, 29.6, Z)], ((p[0] + q[0]) / 2 - X, 0.5, (p[2] + q[2]) / 2 - Z))
    kreuz(b, X, 29.4, Z, 3.0, hahn=True)
    return a.fertig()


def erloeserkirche():
    TU, HE, DA = 'klinker#7f6859', 'klinker#927a69', 'schiefer#4c5157'
    a = Amt('Erloeserkirche')
    b, k = a.b, a.koerper
    ohne(a, lambda h: h is a.haus[0])
    a.felder = [f for f in a.felder if f.m[1] > -44]
    a.dach = [d for d in a.dach if d.m[2] > -44]
    k(-7, 7, -25, -4, -0.4, 12, 4.8, marke='schiff')
    k(-9, 9, -8.6, -5.2, -0.4, 10.6, 2.0, 'x', marke='quer')
    a.vieleck(0, -25, 5.4, 12, -0.4, 13.2, 3.0, 'apsis')
    for e in (-1, 1):
        a.vieleck(e * 6.2, -24.5, 2.6, 10, -0.4, 7.6, 2.2, 'apside')
        a.vieleck(e * 5.6, -3.6, 1.7, 8, -0.4, 8.6, 2.4, 'treppe')
    k(-2.6, 2.6, -5.2, 0, -0.4, 22.6, art='offen', marke='turm')

    def regel(f):
        L, m = f.L, f.marke
        if not m:  # Gemeindehaus
            f.mat = 'klinker#a07a6b'
            if L > 9 and f.richtung(0, 1, 20) and f.eck > 6:
                f.offen('r', L / 2, 4.4, L * 0.62, 2.6, cols=3, rows=(0.22,), rahmen=0x4b4e52, glas=0x73777c, t=0.12)
            elif L > 3 and f.side:
                for y in (1.0, 4.6):
                    f.reihe('r', y, 1.7, 1.6, schritt=2.6, cols=2, rows=(), rahmen=0xe4e3dc) if y + 1.8 < f.eck and y > f.y0 else None
            f.band('blech#8d9294', f.eck - 0.3, 0.3, 0.1)
            return
        f.mat = TU
        f.sockel('stein#7c6a56', 0.9, 0.12)
        if m == 'turm':
            if f.richtung(0, 1, 5):
                f.offen('b', L / 2, 0.7, 1.9, 3.6, art='tuer', t=0.9, tuer=0x5a3522, gewaende=(HE, 0.4, 0.16, 'offen'), oben=HE)
                f.danach.append(lambda: freitreppe(f.w, L / 2, 3.0, 0.7, 5))
                for i in range(3):
                    f.offen('b', L / 2 + (i - 1) * 1.15, 7.4, 0.75, 2.6, art='blei', mass=HE, t=0.4)
            turmuhr(f, 15.0, 0.95)
            for i in range(3):
                f.offen('b', L / 2 + (i - 1) * 1.3, 17.6, 0.95, 3.2, art='lamellen', t=0.5, gewaende=(HE, 0.12, 0.05))
            for y in (6.0, 12.4, 16.8):
                f.band(HE, y, 0.28, 0.14)
            f.fries(HE, 12.4), f.fries(HE, 22.3)
            for u in (0.35, L - 0.35):
                f.lisene(HE, u, 0.7, 0.8, 22.3, 0.12)
        elif m == 'schiff':
            if abs(f.n[0]) > 0.9:
                f.reihe('b', 5.2, 1.5, 4.8, schritt=3.9, rand=2.4, art='blei', mass=HE, cols=2, gewaende=(HE, 0.22, 0.06), t=0.45)
                f.reihe('b', 1.5, 0.8, 1.7, schritt=3.9, rand=2.4, art='blei', mass=HE, t=0.4)
            f.fries(HE, f.eck - 0.2) if f.eck > 11 else None
            f.giebel(HE, 0.15, 0.3)
        elif m == 'quer':
            f.offen('b', L / 2, 4.5, 1.1, 3.6, art='blei', mass=HE, t=0.4) if L < 5 else None
            f.giebel(HE, 0.12, 0.25)
        elif m == 'apsis' and f.n[1] < 0.3:
            f.offen('b', L / 2, 6.0, 1.0, 4.4, art='blei', mass=HE, gewaende=(HE, 0.16, 0.05), t=0.4)
            f.fries(HE, 13.0)
        elif m in ('apside', 'treppe'):
            f.offen('b', L / 2, 3.0, 0.5, 2.2, art='blei', mass=HE, t=0.35)
            f.band(HE, f.eck - 0.3, 0.3, 0.12)
    a.waende(regel)
    a.daecher(lambda d: 0x7c7a74 if d.steil < 0.14 else DA, 0.35, 0.12, trauf=HE, rand='blech#8d9294', attika=0.35, flach=0x7c7a74)
    for w in b.haus(5.2, 5.2, 0, -2.6, 0):  # vier Giebel, Rautenhelm
        w.poly(TU, [(0, 22.6), (w.L, 22.6), (w.L / 2, 26.6)], 0)
        kreis(w, HE, w.L / 2, 24.0, 0.6, 0.16, 0.05)
        for e in (-1, 1):
            q = sorted(((w.L / 2 + e * w.L / 2, 22.6), (w.L / 2, 26.7)))
            w.poly(HE, [(q[0][0], q[0][1] - 0.15), (q[1][0], q[1][1] - 0.15), (q[1][0], q[1][1] + 0.12), (q[0][0], q[0][1] + 0.12)], 0.12)
            c = w.P(w.L / 2 + e * w.L / 2, 22.6)
            m = w.P(w.L / 2, 26.6)
            b.on(DA).face([c, m, (0, 35.2, -2.6)], (c[0] + m[0], 1.5, c[2] + m[2] + 5.2))
    kreuz(b, 0, 35.0, -2.6, 2.4, hahn=True)
    # verglaste Front des Gemeindehauses zum Vorplatz
    w = Wand(b.on, (-28.5, -18.9), (-15, -18.9))
    w.q('spiegel#3f5054', 0, w.L, 0.1, 3.4, 0.06)
    for i in range(10):
        u = w.L * i / 9
        w.bar(0x5d6567, max(0, u - 0.05), min(w.L, u + 0.05), 0.0, 3.5, 0.04, 0.16)
    w.bar('blech#8d9294', -0.3, w.L + 0.3, 3.4, 3.65, 0, 1.6)
    b.quader('klinker#a07a6b', -12.2, -6.9, -0.4, 4.2, -24.5, -20.5)
    b.quader('blech#8d9294', -12.4, -6.9, 4.2, 4.45, -24.7, -20.3, True)
    v = Wand(b.on, (-12.0, -20.46), (-7.1, -20.46))
    v.q('spiegel#3f5054', 0.2, v.L - 0.2, 0.2, 3.7, 0.02)
    return a.fertig()


def johanneskirche():
    ZI, BE, DA = 'klinker#8f8474', 'stein#b8b4a9', 'blech#6d7274'
    a = Amt('Johanneskirche')
    b, k = a.b, a.koerper
    a.leer()
    P = [(2.2, 0), (8, 1), (13.4, 2.3), (22.5, -13.6), (13.4, -23.8), (1, -19)]
    H = [16, 16.5, 16, 18, 20, 18]
    n = len(P)
    for i in range(n):
        p, q = P[i], P[(i + 1) % n]
        l = math.dist(p, q)
        a.ring([p, q], -0.4, min(H[i], H[(i + 1) % n]), f'w{i}', 2, (1,))
        f = a.felder[-1]
        f.poly = [(0, -0.4), (l, -0.4), (l, H[(i + 1) % n]), (0, H[i])]
        f.top = max(H[i], H[(i + 1) % n])
    A, B = (8, 17, 1), (13.4, 20.5, -23.8)
    q = [(p[0], h, p[1]) for p, h in zip(P, H)]
    a.dachflaeche(q[0], A, B, q[5])
    a.dachflaeche(A, q[2], q[3], B)
    a.ring([(-2.2, 0), (2.2, 0)], -0.4, 4.5, 'seite', 2, (1,))
    k(-2.2, 1.8, -23, 0, -0.4, 4.5, art='flach', marke='seite', ohne='r')
    d = (22.5 - 13.4, -13.6 - 2.3)
    l = math.hypot(*d)
    nx, nz = -d[1] / l, d[0] / l
    R = [(13.4 + nx * 3.4, 2.3 + nz * 3.4), (22.5 + nx * 3.4, -13.6 + nz * 3.4), (22.5, -13.6), (13.4, 2.3)]
    a.ring(R, -0.4, 4.5, 'seite', 2, (2,))
    a.dachflaeche(*[(x, 4.5, z) for x, z in R], marke='seite')

    def regel(f):
        f.mat, L, m = ZI, f.L, f.marke
        if m == 'seite':
            f.reihe('r', 1.2, 1.4, 1.7, schritt=3.0, cols=1, rows=(), rahmen=0x4a4d4c) if L > 6 else None
            f.band(BE, 4.05, 0.45, 0.1)
            return
        i = int(m[1:])
        if i in (0, 1):  # Schauseite: Betonraster mit farbigem Glas
            c, r = max(2, round(L / 1.35)), 9
            f.offen('r', L / 2, 4.2, L - 1.1, 10.6, cols=c, rows=tuple(j / r for j in range(1, r)), rahmen=BE, glas='spiegel#4c5964', t=0.35, b=0.16)
            f.offen('r', L / 2, 0.2, min(L - 1.6, 3.6), 3.0, cols=4, rows=(0.75,), rahmen=0x3a3734, glas=HALLE, t=0.6)
            f.danach.append(lambda: f.w.bar(BE, 0.2, L - 0.2, 3.3, 3.7, 0, 1.8 if i else 1.2))
        elif i in (3, 4):  # hohes Fensterband an der hohen Ecke
            f.offen('r', L / 2, 14.4, L - 1.8, 2.1, cols=round(L / 1.1), rows=(), rahmen=BE, glas='spiegel#4c5964', t=0.35, b=0.12)
        elif i == 2:
            f.offen('r', L - 2.4, 5.6, 2.2, 9.2, cols=2, rows=(0.2, 0.4, 0.6, 0.8), rahmen=BE, glas='spiegel#4c5964', t=0.35, b=0.12)
        for u in (0.25, L - 0.25):
            f.lisene(BE, u, 0.5, -0.3, f.eck, 0.1)
        f.giebel(BE, 0.1, 0.5, 0.12)
    a.waende(regel)
    a.daecher(lambda d: 0x83817a if d.steil < 0.05 or d.marke == 'seite' else DA, 0.3, 0.2, trauf=BE, rand=BE, attika=None)
    for z in (-3.5, -7.5, -11.5, -15.5, -19.5):  # runde Oberlichter
        b.dreh('klar#dfe9e6', -0.2, z, [(0.8, 4.6), (0.8, 5.0), (0.5, 5.25), (0.05, 5.35)], 12, False)
    for i in range(4):
        t = (i + 0.7) / 4.4
        x, z = 13.4 + d[0] * t + nx * 1.7, 2.3 + d[1] * t + nz * 1.7
        b.dreh('klar#dfe9e6', x, z, [(0.8, 4.6), (0.8, 5.0), (0.5, 5.25), (0.05, 5.35)], 12, False)
    # Freiturm: vier Betonpfeiler, Klinkerfüllung, Schalllamellen
    c, s = math.cos(math.radians(14)), math.sin(math.radians(14))
    T = lambda x, z: (23.3 + x * c - z * s, 19.2 + x * s + z * c)
    h = 2.35
    e = [T(-h, h), T(h, h), T(h, -h), T(-h, -h)]
    for i in range(4):
        w = Wand(b.on, e[i], e[(i + 1) % 4])
        w.bar(BE, 0, 0.75, -0.4, 31.8, -0.75, 0, back=True)
        w.q(ZI, 0.75, w.L - 0.75, -0.4, 24.2, -0.3)
        w.q(DARK, 0.75, w.L - 0.75, 24.2, 31.0, -0.6)
        for j in range(13):
            w.bar(BE, 0.75, w.L - 0.75, 24.4 + 0.5 * j, 24.52 + 0.5 * j, -0.5, -0.2, back=True)
        for y in (8, 16, 24):
            w.bar(BE, 0.75, w.L - 0.75, y, y + 0.35, -0.4, -0.08)
        w.bar(BE, 0, w.L, 31.0, 31.8, -0.75, 0.0, back=True)
    b.on(0x83817a).face([(x, 31.6, z) for x, z in e], (0, 1, 0))
    kreuz(b, 23.3, 31.6, 19.2, 3.6, 0x4b5054, quer=(c, s))
    return a.fertig()


def marienkirche():
    ST, HE, DA = 'stein#83735f', 'stein#9a8a74', 'schiefer#4c5157'
    a = Amt('Marienkirche-Godesberg')
    b, k = a.b, a.koerper
    a.leer()
    k(-8.6, 8.9, -30, -7, -0.4, 13.3, 7.1, marke='schiff', ohne='h')
    k(-4.4, 4.7, -47, -30, -0.4, 13.3, 7.1, marke='vierung', ohne='vh')
    for z0, z1 in ((-38.5, -30), (-47, -38.5)):
        for x0, x1, o in ((-14, 0, 'r'), (0, 14, 'l')):
            k(x0, x1, z0, z1, -0.4, 9, 8, 'x', marke='quer', ohne=o)
    k(-4.7, 5, -54, -47, -0.4, 16, 3.5, marke='chor', ohne='vh')
    ch = [(5, -54), (3.4, -57.8), (0.15, -59.2), (-3.1, -57.8), (-4.7, -54)]
    for p, q in zip(ch, ch[1:]):
        a.ring([p, q], -0.4, 16, 'chor', 2, (1,))
        a.dachflaeche((p[0], 16, p[1]), (q[0], 16, q[1]), (0.15, 19.5, -54))
    k(-8.7, -4.7, -52, -47, -0.4, 13.6, 2.5, art='pult', first='r', marke='neben', ohne='r')
    k(5, 8.3, -52, -47, -0.4, 13.6, 2.5, art='pult', first='l', marke='neben', ohne='l')
    k(8.3, 14, -58.5, -50, -0.4, 8.5, 4.5, marke='neben')
    k(-3.7, 3.4, -7.1, 0, -0.4, 28, art='offen', marke='turm')
    a.vieleck(-4.6, -5.6, 1.7, 8, -0.4, 17, 3.5, 'treppe')

    def regel(f):
        f.mat, L, m = ST, f.L, f.marke
        f.sockel('stein#6d604f', 1.1, 0.15)
        gew = dict(art='blei', mass=HE, gewaende=(HE, 0.24, 0.1), t=0.5)
        if m == 'turm':
            if f.richtung(0, 1, 5):
                portal(f, L / 2, 1.9, 4.6, ST, HE, 's', 0.9, 0x5b3520, 2.4, 5, 0.6, 2, HE)
                f.offen('s', L / 2, 9.6, 2.2, 6.4, cols=3, **gew)
            else:
                f.offen('s', L / 2, 9.6, 1.4, 5.0, cols=2, **gew)
            for e in (-1.35, 1.35):
                f.offen('s', L / 2 + e, 19.6, 1.35, 6.6, art='lamellen', gewaende=(HE, 0.16, 0.06), t=0.6)
            turmuhr(f, 27.0, 0.75, 0xe6e2d6, 0x8e2f28)
            for y in (8.4, 18.2, 27.6):
                f.band(HE, y, 0.4, 0.22) if y < 20 else None
            for u in (0.55, L - 0.55):
                f.strebe(ST, u, 25.5, 1.5, 0.95, HE, 4)
        elif m == 'schiff':
            if abs(f.n[0]) > 0.9:
                us = f.reihe('s', 3.6, 2.0, 7.6, schritt=4.6, rand=0.4, cols=2, **gew)
                n = 5
                for i in range(n + 1):
                    f.strebe(ST, min(max(L * i / n, 0.5), L - 0.5), 11.6, 1.5, 0.8, HE, 3)
            f.band(HE, 12.9, 0.4, 0.2) if f.eck > 12 else None
            f.giebel(HE, 0.2, 0.35)
        elif m == 'quer':
            if abs(f.n[0]) > 0.9:
                f.offen('s', L / 2, 3.6, 2.6, 8.6, cols=3, **gew)
                f.offen('k', L / 2, 13.2, 0.9, 0, art='blei', mass=HE, t=0.4)
                f.giebel(HE, 0.2, 0.35)
                for u in (0.45, L - 0.45):
                    f.strebe(ST, u, 9.5, 1.3, 0.8, HE, 3)
            elif L > 6:
                f.reihe('s', 3.2, 1.3, 4.6, schritt=4.4, rand=0.8, cols=2, **gew)
        elif m == 'chor':
            if L < 5:
                f.offen('s', L / 2, 5.0, 1.7, 9.4, cols=2, **gew)
                f.strebe(ST, 0.35, 14.0, 1.4, 0.7, HE, 3)
            f.band(HE, 15.6, 0.4, 0.2)
        elif m == 'neben':
            f.reihe('s', 2.4, 1.0, 3.2, schritt=2.6, cols=2, **gew)
        elif m == 'treppe':
            f.offen('r', L / 2, 5, 0.3, 1.1, art='dunkel', t=0.3)
    a.waende(regel)
    a.daecher(DA, 0.35, 0.1, trauf=HE)
    dachreiter(b, 0, -38, 20.2, 0.9, 9.5, DA)
    X, Z = -0.15, -3.55  # Achteckgeschoss mit Ecktürmchen und steinernem Helm
    b.on(HE).face([(-3.8, 28, 0.1), (3.5, 28, 0.1), (3.5, 28, -7.2), (-3.8, 28, -7.2)], (0, 1, 0))
    r, w8 = 3.25, math.pi / 8
    P = lambda i: (X + r * math.sin(w8 + TAU * i / 8), Z + r * math.cos(w8 + TAU * i / 8))
    for i in range(8):
        w = Wand(b.on, P(i - 1), P(i))
        w.q(ST, 0, w.L, 28, 35.6)
        w.poly(HE, umriss('s', w.L / 2, 29.2, 1.15, 4.6, 0.2), 0.03)
        w.poly(DARK, umriss('s', w.L / 2, 29.2, 1.15, 4.6), 0.05)
        for j in range(7):
            w.bar('blech#5e5a52', w.L / 2 - 0.55, w.L / 2 + 0.55, 29.5 + 0.45 * j, 29.62 + 0.45 * j, 0.05, 0.12)
        w.bar(HE, -0.05, w.L + 0.05, 35.3, 35.7, 0, 0.22)
        if i % 2 == 0:
            wimperg(b, w, w.L / 2, 33.7, w.L * 0.8, 1.5, ST, HE, 0.3, 0.1, HE, False)
        x, z = P(i)
        fiale(b, HE, x, z, 34.4, 0.22, 3.4)
    b.dreh('stein#99917e', X, Z, [(3.1, 35.7), (0.12, 50.4)], 8, False)
    for i in range(8):  # Krabben auf den Graten
        g = w8 + TAU * i / 8
        for j in range(9):
            t = (j + 0.8) / 10
            q = 3.1 * (1 - t) + 0.12 * t
            b.on(HE).ellipsoid((X + q * math.sin(g), 35.7 + 14.7 * t, Z + q * math.cos(g)), (0.16, 0.14, 0.16), 5, 4)
    for e, s in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
        fiale(b, HE, X + e * 3.15, Z + s * 3.15, 28, 0.42, 6.8)
    kreuz(b, X, 50.2, Z, 2.6, hahn=True)
    return a.fertig()


def christuskirche():
    PU, HE, DA = 'stoff#dcc2b4', 'stoff#e8dcd0', 'schiefer#5a5552'
    a = Amt('Christuskirche')
    b, k = a.b, a.koerper
    a.leer()
    k(2.3, 11.5, -32, -1.7, -0.4, 10, 3.5, marke='halle')
    li = [(-5, -1.7), (2.9, -1.7), (2.7, -31.5), (-6.8, -14.8)]
    re = [(11.4, -1.7), (19.3, -1.8), (21.5, -14.8), (11.4, -31.4)]
    for r, innen in ((li, (1, 2)), (re, (0, 3))):
        a.ring(r, -0.4, 3.9, 'seite', 2)
        h = [7.1 if i in innen else 3.9 for i in range(4)]
        for t in ((0, 1, 2), (0, 2, 3)) if innen == (1, 2) else ((0, 1, 3), (1, 2, 3)):
            a.dachflaeche(*[(r[i][0], h[i], r[i][1]) for i in t], marke='seite')
    for f in a.felder:
        if f.marke == 'seite':  # Stirnseiten steigen zur Halle an
            p = [(f.w.a[0], f.w.a[1]), (f.w.a[0] + f.w.d[0] * f.L, f.w.a[1] + f.w.d[1] * f.L)]
            y = [7.1 if 2 < q[0] < 12 else 3.9 for q in p]
            f.poly = [(0, -0.4), (f.L, -0.4), (f.L, y[1]), (0, y[0])]
            f.top = max(y)
    k(-5, 4.9, -1.8, 0, -0.4, 5, art='flach', marke='vor')
    k(9, 19.2, -1.8, 0, -0.4, 5, art='flach', marke='vor')
    k(2.7, 11.3, -52, -31.5, -0.4, 7, 2, marke='heim')

    def regel(f):
        f.mat, L, m = PU, f.L, f.marke
        f.sockel('stein#8b8179', 0.45, 0.05)
        if m == 'halle':
            if abs(f.n[0]) > 0.9:
                f.offen('r', L / 2, 7.8, L - 2.0, 1.5, cols=18, rows=(), rahmen=HE, glas=G, t=0.25)
            elif f.n[1] > 0.9:  # Eingang zwischen den Vorbauten, darüber senkrechte Lamellen
                f.offen('r', L / 2, 0.1, 3.6, 3.0, cols=4, rows=(0.75,), rahmen=0x5a4030, glas=HALLE, t=0.4)
                for i in range(7):
                    u = L / 2 + (i - 3) * 0.95
                    f.offen('r', u, 5.4, 0.5, 5.2 + 0.6 * (3 - abs(i - 3)), cols=1, rows=(), rahmen=HE, glas=G, t=0.5)
            f.giebel(HE, 0.1, 0.25)
        elif m == 'seite':
            f.reihe('r', 1.0, 0.6, 2.2, schritt=1.7, rand=1.2, cols=1, rows=(), rahmen=HE, t=0.3) if f.eck < 5 and L > 5 else None
        elif m == 'vor':
            f.reihe('r', 1.2, 1.1, 2.4, schritt=2.3, cols=1, rows=(), rahmen=HE, t=0.25) if f.n[1] > 0.9 else None
            f.band(HE, 4.6, 0.4, 0.1)
        else:
            for y in (1.0, 4.0):
                f.reihe('r', y, 1.3, 1.4, schritt=2.9, cols=2, rows=(), rahmen=0xf1efe9)
    a.waende(regel)
    a.daecher(DA, 0.4, 0.2, trauf=HE, rand=HE, attika=0.3, flach=0x7c7974)
    WE = 'stoff#e9e6df'
    X, Z = -17, -20.3
    for x in (-1.45, 1.45):  # Freiturm aus zwei Scheiben, oben Glocken
        b.quader(WE, X + x - 0.25, X + x + 0.25, -0.4, 25.6, Z - 1.1, Z + 1.1)
    b.quader(PU, X - 1.2, X + 1.2, -0.4, 17.5, Z - 0.8, Z + 0.8)
    b.quader(WE, X - 1.2, X + 1.2, 17.5, 17.8, Z - 1.1, Z + 1.1, True)
    for y in (18.6, 21.6):
        b.dreh('blech#7a6844', X, Z, [(0.72, y), (0.55, y + 0.5), (0.4, y + 1.2), (0.1, y + 1.4)], 12, False)
        b.on(0x3a3734).tube([(X - 1.2, y + 1.5, Z), (X + 1.2, y + 1.5, Z)], 0.07, seg=4)
    for w in b.haus(3.6, 2.4, X, Z, 25.3):
        w.bar(HE, 0, w.L, 0, 0.35, -0.3, 0)
    b.on(DA).face([(X - 1.9, 25.6, Z + 1.3), (X + 1.9, 25.6, Z + 1.3), (X + 1.9, 26.8, Z), (X - 1.9, 26.8, Z)], (0, 1, 1))
    b.on(DA).face([(X - 1.9, 25.6, Z - 1.3), (X + 1.9, 25.6, Z - 1.3), (X + 1.9, 26.8, Z), (X - 1.9, 26.8, Z)], (0, 1, -1))
    for e in (-1, 1):
        b.on(WE).face([(X + e * 1.72, 25.6, Z + 1.1), (X + e * 1.72, 25.6, Z - 1.1), (X + e * 1.72, 26.7, Z)], (e, 0, 0))
    kreuz(b, X, 26.7, Z, 2.4, 0x4b5054)
    return a.fertig()


# ---------------------------------------------------------------- Villen, Bahnhof, Kommende

def camphausen():
    PU, HE, DA, LA = 'stoff#e8e6db', 'stoff#f1efe6', 'schiefer#5a6068', 0x9a9e9b
    a = Amt('Villa-Camphausen')
    b, k = a.b, a.koerper
    a.leer()
    k(-11.5, 11.5, -16, 0, -0.4, 20, 5, 'x', art='walm', marke='mitte')
    k(-3.2, 3.2, -1, 0.9, 6, 20.5, 3.0, marke='risalit', ohne='h')
    a.vieleck(0, -16, 3.5, 8, -0.4, 18.4, 0, 'erker')
    for e in (-1, 1):
        x0, x1 = sorted((e * 12, e * 28))
        k(x0, x1, -47, -1, -0.4, 12.6, art='offen', marke='fluegel')
        X0, X1 = x0 + 2.6, x1 - 2.6
        g = [(x0, -1), (x1, -1), (x1, -47), (x0, -47)]
        h = [(X0, -3.6), (X1, -3.6), (X1, -44.4), (X0, -44.4)]
        for i in range(4):
            j = (i + 1) % 4
            a.dachflaeche((g[i][0], 12.6, g[i][1]), (g[j][0], 12.6, g[j][1]), (h[j][0], 15.6, h[j][1]), (h[i][0], 15.6, h[i][1]), marke='mansard')
        a.dachflaeche(*[(x, 15.6, z) for x, z in h], marke='oben')
        x0, x1 = sorted((e * 13.4, e * 22.6))
        k(x0, x1, -5, -0.3, 6, 13.4, 3.6, marke='giebel', ohne='h')
        k(*sorted((e * 11, e * 12.5)), -14, -2.5, -0.4, 12.4, art='flach', marke='gang', ohne='lr')

    def regel(f):
        f.mat, L, m = PU, f.L, f.marke
        vorn = f.n[1] > 0.9
        gw = dict(**SPROSSEN, rahmen=0xf4f3ee, gewaende=(HE, 0.16, 0.06), t=0.2)
        if m == 'mitte':
            for y, h in ((8.8, 2.3), (12.8, 2.2), (16.6, 1.6)) + (((1.4, 2.2), (4.8, 2.0)) if not vorn else ()):
                for u in (2.2, 5.4, L - 5.4, L - 2.2) if L > 18 else f.achsen(3.2):
                    f.offen('r', u, y, 1.2, h, laden=LA if y < 16 else None, **gw)
            f.band(HE, 12.0, 0.25, 0.14)
            f.profil(HE, 20, 0.6, 0.5)
        elif m == 'risalit':
            if vorn:
                f.offen('b', L / 2, 7.9, 2.0, 3.2, art='glastuer', cols=2, rows=(), rahmen=0x55504a, t=0.5, gewaende=(HE, 0.3, 0.1, 'offen'))
                for e in (-1.75, 0, 1.75):
                    f.offen('b', L / 2 + e, 13.0, 1.25, 2.9, **gw)
                for i in range(5):  # Triforium
                    f.offen('b', L / 2 + (i - 2) * 1.0, 17.4, 0.7, 1.9, **{**gw, 'cols': 1, 'gewaende': (HE, 0.1, 0.05)})
                f.band(HE, 16.7, 0.25, 0.14)
            f.giebel(HE, 0.2, 0.35)
        elif m == 'erker' and f.n[1] < 0.5:
            for y in (1.2, 7.6, 11.6, 15.2):
                f.offen('b' if y < 9 else 'r', L / 2, y, 1.3, 2.4, **gw)
            for y in (7.0, 10.9, 14.6, 17.9):
                f.band(HE, y, 0.3, 0.16)
        elif m == 'fluegel':
            for y in (1.2, 4.6) if not vorn else ():
                f.reihe('r', y, 1.2, 1.9, schritt=3.4, **gw)
            f.reihe('r', 8.6, 1.3, 2.4, schritt=3.4, **gw) if not vorn else None
            f.band(HE, 7.2, 0.25, 0.12)
            f.profil(HE, 12.6, 0.5, 0.4)
        elif m == 'giebel' and vorn:
            for e in (-2, 2):
                f.offen('b', L / 2 + e, 8.6, 2.2, 3.4, cols=3, rows=(0.6,), rahmen=0xf4f3ee, gewaende=(HE, 0.25, 0.08), t=0.25)
            for e in (-1.3, 0, 1.3):
                f.offen('b', L / 2 + e, 13.2, 0.95, 2.0, cols=1, rows=(), rahmen=0xf4f3ee, gewaende=(HE, 0.12, 0.05), t=0.2)
            f.giebel(HE, 0.2, 0.35)
            f.band(HE, 12.5, 0.25, 0.15)
        elif m == 'gang' and vorn:
            f.offen('r', L / 2, 8.6, 0.9, 2.2, cols=1, rows=(), rahmen=0xf4f3ee)
    a.waende(regel)
    a.daecher(lambda d: 0x7f8285 if d.marke in ('oben', 'gang') else DA, 0.4, 0.2, trauf=HE, rand=HE, attika=0.3, flach=0x7f8285)
    for d in a.dach:
        if d.marke == 'mansard' and d.flaeche > 100:
            a.gauben(d, [(i + 0.5) / 9 for i in range(9)], 2.2, 1.7, DA, WEISS, ein=0.5, bogen=0.1, spalten=3)
        elif d.marke == 'mitte' and d.flaeche > 80:
            a.gauben(d, [0.2, 0.8], 1.4, 1.5, DA, WEISS, ein=1.0, bogen=0.15)
    ringe(b, 0, -16, HE, [(3.7, 18.3), (3.9, 18.5), (3.9, 18.9), (3.4, 19.0)], 16)
    ringe(b, 0, -16, DA, [(3.6, 18.9), (3.45, 20.2), (2.7, 21.6), (1.5, 22.5), (0.5, 23.0), (0.35, 23.8), (0.05, 25.0)], 16)
    for x, z in ((-7.5, -8), (7.5, -8), (-19, -24), (19, -24)):
        y = 25.8 if abs(x) < 10 else 17.4
        b.quader(PU, x - 0.7, x + 0.7, 15, y, z - 0.45, z + 0.45)
        b.quader(HE, x - 0.85, x + 0.85, y, y + 0.25, z - 0.6, z + 0.6)
    # Straßenseite liegt höher: Vorplatz, gläsernes Vordach
    b.quader('stein#a59d8c', -29, 29, -0.4, 7.7, -0.9, 2.4)
    w = Wand(b.on, (-2.6, 0.95), (2.6, 0.95))
    w.bar(0x4a4f50, 0, w.L, 11.5, 11.62, 0, 2.2)
    b.on('klar#cfe0dc').face([w.P(0, 11.65, 2.2), w.P(w.L, 11.65, 2.2), w.P(w.L, 12.1, 0), w.P(0, 12.1, 0)], (0, 1, 0.3))
    for u in (0.15, w.L - 0.15):
        b.on(0x4a4f50).tube([w.P(u, 7.7, 1.35), w.P(u, 11.5, 1.35)], 0.07, seg=6, caps=False)
    v = Wand(b.on, (-2.6, 0.95), (2.6, 0.95))
    v.bar(HE, 0.2, v.L - 0.2, 12.55, 12.8, 0, 0.9)
    gelaender(b, v.P(0.25, 12.8, 0.85), v.P(v.L - 0.25, 12.8, 0.85), 0.9)
    # Gartenterrasse mit doppelläufiger Treppe
    b.quader(PU, -11.8, 11.8, -0.4, 6.6, -22, -15.5)
    t = Wand(b.on, (11.8, -22), (-11.8, -22))
    for i in range(7):
        u = t.L * (i + 0.5) / 7
        if i != 3:
            t.poly(HE, umriss('b', u, 0.6, 2.0, 4.2, 0.2), 0.02)
            t.poly(DARK, umriss('b', u, 0.6, 2.0, 4.2), 0.04)
    b.on('stein#b3ab9a').face([(-11.8, 6.62, -15.5), (11.8, 6.62, -15.5), (11.8, 6.62, -22), (-11.8, 6.62, -22)], (0, 1, 0))
    t.bar(HE, 0, t.L, 6.3, 6.65, -0.3, 0.2, back=True)
    balustrade(b, t, 0, t.L, 6.62, HE, 1.0, 0.0, 24)
    n = 22
    for e in (-1, 1):
        for i in range(n):
            g0, g1 = math.pi * 0.5 * i / n, math.pi * 0.5 * (i + 1) / n
            q = lambda g, r: (e * (r * math.cos(g)), -22 - r * math.sin(g) * 1.1)
            y = 6.6 * (1 - (i + 1) / (n + 1))
            p = [q(g0, 7.0), q(g0, 10.0), q(g1, 10.0), q(g1, 7.0)]
            b.on('stein#bdb5a4').face([(x, y, z) for x, z in p], (0, 1, 0))
            b.on('stein#aaa291').face([(p[2][0], y, p[2][1]), (p[3][0], y, p[3][1]), (p[3][0], y - 0.3, p[3][1]), (p[2][0], y - 0.3, p[2][1])], (p[2][0] - p[1][0], 0, p[2][1] - p[1][1]))
            for r, s in ((7.0, -1), (10.0, 1)):
                c0, c1 = q(g0, r), q(g1, r)
                m = ((c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2 + 22)
                b.on(PU).face([(c0[0], -0.4, c0[1]), (c1[0], -0.4, c1[1]), (c1[0], y + 0.8, c1[1]), (c0[0], y + 1.1, c0[1])], (m[0] * s, 0, m[1] * s))
                b.on(PU).face([(c0[0], -0.4, c0[1]), (c1[0], -0.4, c1[1]), (c1[0], y + 0.8, c1[1]), (c0[0], y + 1.1, c0[1])], (-m[0] * s, 0, -m[1] * s))
                b.on(HE).tube([(c0[0], y + 1.12, c0[1]), (c1[0], y + 0.82, c1[1])], 0.12, seg=5, caps=False)
    return a.fertig()


def bahnhofmehlem():
    PU, HE, DA, RA = 'stoff#d8cbae', 'stoff#e6dcc4', 'ziegel#6b5348', 0x7a4030
    a = Amt('Bahnhof-Mehlem')
    b, k = a.b, a.koerper
    a.leer()
    k(-21.9, -13.5, -10, 0, -0.4, 7.3, 3.2, marke='kopf', side=1)
    k(-13.5, 4, -9, 0, -0.4, 7.9, 2.8, 'x', marke='lang', side=1)

    def regel(f):
        f.mat, L = PU, f.L
        f.sockel('stein#857d70', 0.6, 0.06)
        n = max(1, round((L - 0.6) / 2.9))
        for i, u in enumerate(f.achsen(n=n, rand=0.3)):
            tuer = f.marke == 'lang' and abs(f.n[1]) > 0.9 and i in (1, n - 2)
            gw = dict(gewaende=(HE, 0.16, 0.05), rahmen=RA)
            f.offen('g', u, 0.1, 1.4, 2.9, art='glastuer', cols=2, rows=(0.72,), t=0.25, **gw) if tuer else f.offen('g', u, 1.1, 1.2, 1.9, **SPROSSEN, bank=HE, t=0.2, **gw)
            f.offen('g', u, 4.8, 1.1, 1.7, **SPROSSEN, bank=HE, t=0.2, **gw)
        if L < 12 and f.top > f.eck + 1:
            f.offen('b', L / 2, 7.6, 0.9, 1.3, **SPROSSEN, rahmen=RA)
            f.giebel(0x6b4a3a, 0.35, 0.22)
        f.band(HE, 3.9, 0.22, 0.1)
    a.waende(regel)
    a.daecher(DA, 0.7, 0.6, trauf=0x5a4032)
    for x, z in ((-10.5, -4.4), (-3.5, -4.6), (1.4, -4.5), (-17.7, -6.5)):
        b.quader('klinker#83604f', x - 0.35, x + 0.35, 9, 12.1, z - 0.5, z + 0.5)
        b.quader('stein#9a9186', x - 0.45, x + 0.45, 12.1, 12.25, z - 0.6, z + 0.6)
    for z, s in ((0, 1), (-9, -1)):  # Vordach an Straße und Gleis, Uhr und Schild
        w = Wand(b.on, (-12.8, z), (3.4, z)) if s > 0 else Wand(b.on, (3.4, z), (-12.8, z))
        if s < 0:
            w.bar('blech#7a7d7c', 0, w.L, 3.55, 3.75, 0, 2.6)
            for i in range(5):
                u = 0.4 + (w.L - 0.8) * i / 4
                b.on(0x5b5f5e).tube([w.P(u, 0, 2.4), w.P(u, 3.55, 2.4)], 0.07, seg=6, caps=False)
        w.bar(0x24428a, w.L / 2 - 2.0, w.L / 2 + 2.0, 4.05, 4.6, 0, 0.08)
        schrift_an(w, 'BONN-MEHLEM', w.L / 2, 4.18, 0.3, 0xf2f2ee, 0.16, 0.1)
    return a.fertig()


def kommende():
    PU, HE, DA, BL = 'stoff#cfaa97', 'stein#a9a59b', 'schiefer#565b61', 0x5f7596
    a = Amt('Kommende-Muffendorf')
    b, k = a.b, a.koerper
    schloss = lambda x, z: x < 6 and z > 17 and x > -37
    a.felder = [f for f in a.felder if not schloss(*f.m)]
    a.dach = [d for d in a.dach if not schloss(d.m[0], d.m[2])]
    k(-27, -6, 25, 35.5, -0.4, 11.8, 0, art='offen', marke='schloss')
    k(-7, 5, 18, 34, -0.4, 12.4, 0, art='offen', marke='schloss')
    k(-36, -26.8, 26, 35, -0.4, 6.6, 4.0, art='walm', marke='seiten', ohne='r')
    k(-19, -14, 23.9, 25.2, 0, 12.0, 2.6, marke='risalit', ohne='h')
    for x0, x1, z0, z1, y, g in ((-27, -6, 25, 35.5, 11.8, 16.2), (-7, 5, 18, 34, 12.4, 16.8)):  # Mansarde: steil, dann flach zum First
        t = 1.3
        p = [(x0, z1), (x1, z1), (x1, z0), (x0, z0)]
        q = [(x0 + t, z1 - t), (x1 - t, z1 - t), (x1 - t, z0 + t), (x0 + t, z0 + t)]
        for i in range(4):
            j = (i + 1) % 4
            a.dachflaeche((p[i][0], y, p[i][1]), (p[j][0], y, p[j][1]), (q[j][0], y + 2.6, q[j][1]), (q[i][0], y + 2.6, q[i][1]), marke='mansard')
        X0, X1, Z0, Z1 = x0 + t, x1 - t, z0 + t, z1 - t
        Y, K = y + 2.6, min(X1 - X0, Z1 - Z0) / 2
        A, B, C, D = [(u[0], Y, u[1]) for u in q]
        if X1 - X0 > Z1 - Z0:
            m = (Z0 + Z1) / 2
            e, f = (X0 + K, g, m), (X1 - K, g, m)
            fl = ((A, B, f, e), (B, C, f), (C, D, e, f), (D, A, e))
        else:
            m = (X0 + X1) / 2
            e, f = (m, g, Z1 - K), (m, g, Z0 + K)
            fl = ((A, B, e), (B, C, f, e), (C, D, f), (D, A, e, f))
        for q4 in fl:
            a.dachflaeche(*q4, marke='schloss')

    def regel(f):
        f.mat, L, m = PU, f.L, f.marke
        f.sockel(HE, 0.7, 0.08) if f.y0 < 1 else None
        gw = dict(**SPROSSEN, rahmen=0xf3f2ec, gewaende=(HE, 0.16, 0.05), t=0.18)
        if m == 'schloss':
            for y, h in ((1.4, 2.1), (4.9, 2.2), (8.5, 1.9)):
                f.reihe('g', y, 1.15, h, schritt=2.6, laden=BL, bank=HE, **gw)
            f.band(HE, 4.1, 0.2, 0.08)
            f.profil(HE, f.eck, 0.5, 0.4)
        elif m == 'risalit':
            if f.n[1] < -0.9:
                f.offen('g', L / 2, 0.75, 1.5, 2.7, art='tuer', tuer=BL, gewaende=(HE, 0.3, 0.12, 'offen'), oben=BL, t=0.3)
                f.danach.append(lambda: freitreppe(f.w, L / 2, 2.4, 0.75, 5))
                for y in (4.9, 8.5):
                    f.offen('g', L / 2, y, 1.4, 2.1, **gw)
                f.offen('k', L / 2, 12.4, 0.9, 0, cols=1, rows=(), rahmen=0xf3f2ec, gewaende=(HE, 0.12, 0.05))
            f.giebel(HE, 0.2, 0.3)
            f.band(HE, 11.6, 0.35, 0.2)
        elif L > 2 and f.y0 < 2 and f.side:
            if f.richtung(0, 1, 15) and -36 < f.m[0] < -20 and 0 < f.m[1] < 9:
                f.offen('b', L / 2, 1.0, 2.6, 4.2, cols=3, rows=(0.3, 0.55, 0.78), rahmen=0xf3f2ec, gewaende=(HE, 0.22, 0.08))
            else:
                f.reihe('g', 1.3, 1.1, 1.7, schritt=2.8, laden=BL if L > 6 else None, **gw)
                f.reihe('r', 4.6, 0.9, 1.1, schritt=2.8, **gw) if f.eck > 6.2 else None
            f.band(HE, f.eck - 0.25, 0.25, 0.16)
    a.waende(regel)
    a.daecher(DA, 0.4, 0.25, trauf=0xe6e2d8, attika=0.3, flach=0x7f8285)
    for d in a.dach:
        if d.marke == 'mansard' and d.flaeche > 25:
            n = max(1, round(d.flaeche / 3.0 / 3.2))
            a.gauben(d, [(i + 0.5) / n for i in range(n)], 1.15, 1.45, DA, WEISS, ein=0.15, bogen=0.2)
        elif d.marke == '' and d.steil > 0.5 and d.flaeche > 90:
            a.gauben(d, [(i + 0.5) / 5 for i in range(5)], 1.1, 1.2, DA, WEISS, ein=1.1, bogen=0.1)
    # runder Treppenturm in der Hofecke mit geschweifter Haube und Laterne
    X, Z = -7.6, 23.6
    ringe(b, X, Z, PU, [(2.1, -0.4), (2.1, 14.6)], 18)
    ringe(b, X, Z, HE, [(2.1, 14.3), (2.4, 14.6), (2.4, 14.9), (2.0, 15.0)], 18)
    ringe(b, X, Z, DA, [(2.45, 14.85), (2.3, 15.7), (1.6, 16.7), (0.9, 17.2), (0.75, 17.5)], 18)
    b.dreh(0xe6e2d8, X, Z, [(0.72, 17.4), (0.72, 18.9)], 8, False)
    for i in range(8):
        g = TAU * (i + 0.5) / 8
        w = Wand(b.on, (X + math.sin(g - 0.25) * 0.76, Z + math.cos(g - 0.25) * 0.76), (X + math.sin(g + 0.25) * 0.76, Z + math.cos(g + 0.25) * 0.76))
        w.poly(DARK, umriss('b', w.L / 2, 17.6, 0.3, 1.05), 0.0)
    ringe(b, X, Z, DA, [(1.0, 18.85), (0.95, 19.3), (0.4, 20.0), (0.06, 21.0)], 12)
    b.on(0x5d5f5e).tube([(X, 20.8, Z), (X, 22.6, Z)], 0.04, seg=4)
    for y in (4.0, 8.0, 11.6):
        for g in (math.pi * 0.85, math.pi * 1.25):
            w = Wand(b.on, (X + math.sin(g - 0.2) * 2.1, Z + math.cos(g - 0.2) * 2.1), (X + math.sin(g + 0.2) * 2.1, Z + math.cos(g + 0.2) * 2.1))
            w.poly(HE, umriss('b', w.L / 2, y, 0.62, 1.5, 0.12), 0.05)
            w.poly(G, umriss('b', w.L / 2, y, 0.62, 1.5), 0.07)
    # Zwiebeltürmchen auf dem Südflügel
    y = a.drueber(-31.5, 2) or 9.0
    b.quader(PU, -32.4, -30.6, y - 2, y + 1.6, 1.1, 2.9)
    b.quader(HE, -32.6, -30.4, y + 1.6, y + 1.8, 0.9, 3.1, True)
    b.dreh(DA, -31.5, 2, [(1.3, y + 1.8), (1.0, y + 2.2), (1.15, y + 2.8), (0.9, y + 3.5), (0.3, y + 4.1), (0.05, y + 5.0)], 8, False)
    kreuz(b, -31.5, y + 4.9, 2, 1.2)
    return a.fertig()


def villa(name, wand, hell, dach, schmuck, stock=((1.6, 2.4), (5.6, 2.4), (9.4, 1.8)), sockel='stein#8f8b82', eckig=False, trauf=0xe6e3da, vor=None):
    """Stadtvilla aus den amtlichen Daten; `schmuck(a, f, vorn)` liefert True, wenn die Wand schon fertig belegt ist"""
    def baue():
        a = Amt(name)
        if vor:
            vor(a)

        def regel(f):
            f.mat = wand(f) if callable(wand) else wand
            vorn = f.richtung(0, 1, 25)
            f.sockel(sockel, 1.0, 0.1) if f.y0 < 1 else None
            if not schmuck(a, f, vorn) and f.L > 1.5 and f.side and f.y0 < 4:
                for y, h in stock:
                    if y > f.y0 and y + h < f.eck - 0.25:
                        f.reihe('r', y, 1.15, h, schritt=2.7, cols=2, rows=(0.7,), rahmen=0xf4f3ee, gewaende=(hell, 0.18, 0.06), bank=hell, t=0.2)
                if eckig and f.L > 4:
                    f.quader(hell, 1.0, None, 0.5, (0.7, 0.45), 0.04)
            f.band(hell, 4.7, 0.25, 0.12) if f.y0 < 1 and f.eck > 6 else None
            f.profil(hell, f.eck, 0.5, 0.4) if f.eck > 6 and f.L > 1.5 and f.eck - f.y0 > 1 else None
            f.giebel(hell, 0.15, 0.3) if vorn else None
        a.waende(regel)
        a.daecher(lambda d: 0x8d8c86 if d.steil < 0.14 else dach(d) if callable(dach) else dach, 0.45, 0.2, trauf=trauf, rand=hell, attika=0.4, flach=0x8d8c86)
        for d in a.dach:
            if d.steil > 0.4 and d.flaeche > 30 and d.n.z > 0.3 and d.steil < 3:
                L = max(math.dist(d.ring[i], d.ring[(i + 1) % len(d.ring)]) for i in range(len(d.ring)))
                n = max(1, round(L / 4))
                a.gauben(d, [(i + 0.5) / n for i in range(n)], 1.3, 1.4, dach(d) if callable(dach) else dach, WEISS, ein=0.8, bogen=0.12)
        return a
    return baue


def zaun(b, x0, x1, z, hell, tor=None, hoch=1.7, schritt=3.2):
    """Vorgartenzaun: niedrige Mauer, Eisengitter, Pfeiler; `tor`: (Mitte, Breite) frei"""
    n = max(1, round((x1 - x0) / schritt))
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        if tor and abs(x - tor[0]) < tor[1] / 2 - 0.1:
            continue
        b.quader(hell, x - 0.22, x + 0.22, -0.4, hoch, z - 0.22, z + 0.22)
        b.quader(hell, x - 0.3, x + 0.3, hoch, hoch + 0.15, z - 0.3, z + 0.3, True)
    for i in range(n):
        p, q = x0 + (x1 - x0) * i / n + 0.22, x0 + (x1 - x0) * (i + 1) / n - 0.22
        if tor and q > tor[0] - tor[1] / 2 and p < tor[0] + tor[1] / 2:
            continue
        b.quader(hell, p, q, -0.4, 0.5, z - 0.15, z + 0.15)
        gelaender(b, (p, 0.5, z), (q, 0.5, z), hoch - 0.7, 0x2f3335)


def rheinallee24():
    ST, HE = 'stein#c6b48f', 'stein#d8c9a8'

    def schmuck(a, f, vorn):
        L = f.L
        if f.y0 < 1:
            f.fugen('stein#a2926f', 1.2, 4.6, 0.55, stoss=1.3)
        if not vorn or L < 2:
            return False
        mitte = abs(f.m[0]) < 1.5
        if mitte:
            f.offen('b', L / 2, 1.0, 1.9, 3.3, art='tuer', t=0.8, tuer=0x4a3020, gewaende=(HE, 0.35, 0.14, 'offen'), oben=0x4a3020)
            f.danach.append(lambda: freitreppe(f.w, L / 2, 2.6, 1.0, 6, 'stein#b0a283'))
            f.offen('b', L / 2, 5.6, min(3.0, L - 1.6), 4.0, cols=3, rows=(0.62,), t=1.2, rahmen=0x5a4030, gewaende=(HE, 0.35, 0.12))
            f.danach.append(lambda: balustrade(a.b, f.w, L / 2 - 1.7, L / 2 + 1.7, 5.3, HE, 1.0, 0.5))
            for e in (-1.3, 0, 1.3):
                f.offen('b', L / 2 + e, 11.0, 0.95, 2.0, cols=1, rows=(), rahmen=0x5a4030, gewaende=(HE, 0.12, 0.05))
        else:
            for u in f.achsen(3.4):
                for e in (-0.6, 0.6):
                    f.offen('b', u + e, 1.7, 0.95, 2.4, cols=1, rows=(0.65,), rahmen=0x5a4030, gewaende=(HE, 0.12, 0.05))
                f.offen('r', u, 5.8, 1.3, 2.6, cols=2, rows=(0.7,), rahmen=0x5a4030, gewaende=(HE, 0.2, 0.08), sturz=(HE, 'giebel'), bank=HE)
                f.offen('r', u, 10.9, 1.2, 1.9, cols=2, rows=(0.7,), rahmen=0x5a4030, gewaende=(HE, 0.18, 0.06), bank=HE)
        f.band(HE, 10.0, 0.3, 0.16)
        f.zahn(HE, f.eck - 0.55, 0.6, 0.3, 0.3)
        return True
    def vor(a):  # die Karte teilt die Schauseite in schmale Streifen
        a.felder = [f for f in a.felder if not (f.richtung(0, 1, 10) and f.m[1] > -1)]
        for p, q in (((-7.75, -0.75), (-3.1, -0.75)), ((-3.1, 0), (3.15, 0)), ((3.15, -0.7), (8.05, -0.7))):
            a.ring([p, q], -0.4, 14.9, '', 1, (1,))
    a = villa('Rheinallee-24', ST, HE, 'schiefer#5f6468', schmuck, vor=vor)()
    zaun(a.b, -9.5, 9.5, 5.6, HE, (0, 3.4))
    return a.fertig()


def rheinallee20():
    PU, HE, ZG = 'stoff#ebe6d6', 'stoff#d9cfb8', 'ziegel#a0553f'

    def schmuck(a, f, vorn):
        L = f.L
        if f.marke == 'erker':
            f.offen('r', L / 2, 1.5, L * 0.72, 2.6, cols=3 if L > 2 else 1, rows=(0.65,), rahmen=0xf4f3ee) if L > 1 else None
            f.band(HE, 4.8, 0.25, 0.15)
            return True
        if f.marke == 'giebel':
            f.offen('r', L / 2, 5.4, 1.8, 2.7, cols=3, rows=(0.7,), rahmen=0xf4f3ee)
            f.offen('r', L / 2, 9.6, 1.6, 2.4, cols=2, rows=(0.7,), rahmen=0xf4f3ee)
            balkon(f, L / 2, 2.6, 9.5, 1.0, HE)
            def welle():  # geschweifter Giebel mit Voluten
                y0, h = f.eck, 4.0
                p = [(0.0, 0.0), (0.0, 0.3), (0.07, 0.36), (0.13, 0.5), (0.16, 0.68), (0.23, 0.84), (0.35, 0.96), (0.5, 1.0)]
                p = p + [(1 - u, v) for u, v in p[-2::-1]]
                f.w.poly(PU, [(u * L, y0 + v * h) for u, v in p][::-1], 0.0)
                f.w.poly(PU, [(u * L, y0 + v * h) for u, v in p], -0.35, -1)
                for e in (-1, 1):
                    q = f.w
                    q.on(ZG).face([q.P(L / 2 - e * L * 0.5, y0, -0.3), q.P(L / 2, y0 + 3.3, -0.3), q.P(L / 2, y0 + 3.3, -5.5), q.P(L / 2 - e * L * 0.5, y0, -4)], q.V(-e, 0.8, 0))
                for (u, v), (s, t) in zip(p, p[1:]):
                    f.w.on(HE).tube([f.w.P(u * L, y0 + v * h, 0.05), f.w.P(s * L, y0 + t * h, 0.05)], 0.14, seg=5)
                umriss_f = umriss('r', L / 2, y0 + 0.5, 1.2, 1.5)
                f.w.poly(G, umriss_f, 0.03)
                f.w.poly(0xf4f3ee, umriss('r', L / 2, y0 + 0.5, 1.2, 1.5, 0.1), 0.02)
            f.danach.append(welle)
            return True
        return False
    def vor(a):  # Erker nur im Erdgeschoss, darüber bündiger Giebelteil
        a.felder = [f for f in a.felder if not (f.m[1] > -1.6 and -3.2 < f.m[0] < 3)]
        for d in [d for d in a.dach if max(p[2] for p in d.ring) > -1.2]:  # Dachzunge über dem Erker kappen
            a.dach.remove(d)
            rest = [p for p in d.ring if p[2] < -1.2]
            a.dachflaeche(*rest) if len(rest) > 2 else None
        e = [(-2.3, -1.45), (-1.45, 0), (1.45, 0), (2.3, -1.45)]
        for p, q in zip(e, e[1:]):
            a.ring([p, q], -0.8, 5.0, 'erker', 1, (1,))
        a.dachflaeche(*[(x, 5.0, z) for x, z in e])
        a.ring([(-3.05, -1.45), (2.8, -1.45)], -0.8, 12.5, 'giebel', 1, (1,))
    a = villa('Rheinallee-20', PU, HE, ZG, schmuck, vor=vor)()
    for p, q in (((-2.1, -1.3), (-1.4, -0.15)), ((-1.4, -0.15), (1.4, -0.15)), ((1.4, -0.15), (2.1, -1.3))):
        gelaender(a.b, (p[0], 5.4, p[1]), (q[0], 5.4, q[1]), 0.9)
    zaun(a.b, -11, 6, 5.2, HE, (-1, 3.4))
    return a.fertig()


def rheinallee28():
    PU, HE, DA = 'stoff#eceae3', 'stoff#d8d4c8', 'schiefer#5c6166'
    a = villa('Rheinallee-28', PU, HE, DA, lambda a, f, vorn: False)()
    b = a.b
    z = max((f.m[1] for f in a.felder if f.richtung(0, 1, 15) and abs(f.m[0]) < 4.8 and f.L > 2), default=0)
    w = Wand(b.on, (-4.8, z), (4.8, z))
    for y0, y1 in ((0.9, 4.6), (5.0, 8.6)):  # zweigeschossige Säulenloggia
        for i in range(4):
            x, _, q = w.P(0.4 + 2.93 * i, 0, 1.9)
            b.saeule(HE, x, q, y0, y1, 0.24)
        w.bar(HE, -0.1, w.L + 0.1, y1, y1 + 0.42, 0, 2.25)
        gelaender(b, w.P(0.4, y1 + 0.42, 2.1), w.P(w.L - 0.4, y1 + 0.42, 2.1), 0.95)
        for u in (0.05, w.L - 0.05):
            gelaender(b, w.P(u, y1 + 0.42, 0.05), w.P(u, y1 + 0.42, 2.1), 0.95)
    w.bar('stein#a59d8c', -0.2, w.L + 0.2, -0.4, 0.9, 0, 2.3)
    v = Wand(b.on, tuple(w.P(0, 0, 2.3)[::2]), tuple(w.P(w.L, 0, 2.3)[::2]))
    freitreppe(v, v.L / 2, 2.8, 0.9, 5)
    zaun(b, -9, 9, z + 7.5, HE, (0, 3.4))
    return a.fertig()


def rheinallee32():
    HE, BL = 'stoff#dcd9cf', 'stoff#a9b0b6'
    links = lambda x: x < -15

    def schmuck(a, f, vorn):
        L = f.L
        if f.eck < 5.2 and vorn:
            f.offen('r', L / 2, 0.15, max(1.2, L - 1.0), 3.0, cols=max(2, round(L / 1.2)), rows=(0.75,), rahmen=0x55595a, glas=HALLE, t=0.3) if L > 2 else None
            return True
        if links(f.m[0]) and vorn and f.top > f.eck + 1.5 and L > 4:
            for y, h in ((1.6, 2.4), (5.6, 2.3)):
                f.reihe('r', y, 1.15, h, schritt=2.4, cols=2, rows=(0.7,), rahmen=0xf4f3ee, gewaende=(HE, 0.18, 0.06))
            f.offen('r', L / 2, f.eck + 0.7, 1.6, 1.4, **SPROSSEN, rahmen=0xf4f3ee)
            fachwerk(f, f.eck - 0.2, f.top - 0.3, 0x5a3f30, 1.0, 0.45, False)
            return True
        if links(f.m[0]) and vorn and f.m[1] > 1:  # Vorbau mit Fachwerkgiebel
            f.offen('b', L / 2, 0.9, 3.2, 3.0, cols=4, rows=(0.6,), rahmen=0xf4f3ee, gewaende=(BL, 0.25, 0.1))
            for e in (-1.6, 1.6):
                f.offen('r', L / 2 + e, 5.7, 1.3, 2.2, cols=3, rows=(0.65,), rahmen=0xf4f3ee, gewaende=(BL, 0.18, 0.06))
            def giebel():
                w, y, g = f.w, f.eck, f.eck + 5.6
                w.poly('stoff#ebe9e1', [(0, y), (L, y), (L / 2, g)], 0)
                for u in (0.2, 0.35, 0.5, 0.65, 0.8):
                    w.bar(BL, u * L - 0.09, u * L + 0.09, y, y + (g - y) * (1 - abs(2 * u - 1)) - 0.1, 0, 0.05)
                w.bar(BL, 0, L, y - 0.1, y + 0.2, 0, 0.12)
                for e in (-1, 1):
                    q = sorted(((L / 2 + e * (L / 2 + 0.4), y - 0.5), (L / 2, g)))
                    w.poly(BL, [q[0], q[1], (q[1][0], q[1][1] + 0.35), (q[0][0], q[0][1] + 0.35)], 0.3)
                    w.on('ziegel#a0553f').face([w.P(q[0][0], q[0][1] + 0.35, 0.3), w.P(q[1][0], q[1][1] + 0.35, 0.3), w.P(q[1][0], q[1][1] + 0.35, -6), w.P(q[0][0], q[0][1] + 0.35, -6)], w.V(e, 0.7, 0))
            f.danach.append(giebel)
            return True
        return False
    a = villa('Rheinallee-32', lambda f: 'stoff#ebe9e1' if links(f.m[0]) else 'stoff#dfe0dc', HE, lambda d: 'ziegel#a0553f' if links(d.m[0]) else 'schiefer#5c6166', schmuck)()
    b = a.b
    w = Wand(b.on, (-18.0, 0.3), (-12.9, 0.3))
    b.on('klar#cfe0dc').face([w.P(0, 3.4, 1.8), w.P(w.L, 3.4, 1.8), w.P(w.L, 3.7, 0), w.P(0, 3.7, 0)], (0, 1, 0.2))
    for i in range(4):
        u = w.L * i / 3
        b.on(0x55595a).tube([w.P(u, 3.36, 1.8), w.P(u, 3.66, 0)], 0.05, seg=4)
    w.bar(0x55595a, 0, w.L, 3.3, 3.4, 1.74, 1.84)
    zaun(b, -30, 2.5, 5.6, 'stoff#e9e7df', (-15.5, 4))
    return a.fertig()


def viktoria15():
    ZI, HE, DA = 'klinker#7d4438', 'stoff#e9e6dc', 'schiefer#565b61'

    def schmuck(a, f, vorn):
        L = f.L
        if not vorn or L < 2.5:
            for y in (2.8, 6.8, 9.0):
                f.band(HE, y, 0.16, 0.03) if y < f.eck - 0.5 and f.y0 < 1 else None
            return False
        aussen = f.m[0] < -5 or f.m[0] > 1.4
        for y in (1.4, 2.6, 6.6, 8.2):
            f.band(HE, y, 0.18, 0.03) if y < f.eck - 0.4 else None
        gw = dict(cols=2, rows=(0.68,), rahmen=0xf1eee4, gewaende=(HE, 0.22, 0.07), t=0.22)
        if aussen:
            for y, h in ((1.6, 2.6), (5.6, 2.5)):
                f.offen('g', L / 2, y, min(2.2, L - 1.6), h, **{**gw, 'cols': 3})
            f.offen('b', L / 2, 9.6, 1.1, 1.8, **gw)
            f.quader(HE, 1.0, None, 0.5, (0.7, 0.45), 0.05)
            def welle():
                y0, h = f.eck, max(2.6, f.top - f.eck)
                p = [(0.0, 0.0), (0.0, 0.22), (0.14, 0.24), (0.2, 0.5), (0.26, 0.52), (0.26, 0.72), (0.36, 0.76), (0.42, 1.02), (0.5, 1.1)]
                p = p + [(1 - u, v) for u, v in p[-2::-1]]
                f.w.poly(ZI, [(u * L, y0 + v * h) for u, v in p][::-1], 0.06)
                f.w.poly(ZI, [(u * L, y0 + v * h) for u, v in p], -0.3, -1)
                for (u, v), (s, t) in zip(p, p[1:]):
                    f.w.on(HE).tube([f.w.P(u * L, y0 + v * h, -0.1), f.w.P(s * L, y0 + t * h, -0.1)], 0.2, seg=5)
                f.w.on(HE).ellipsoid(f.w.P(L / 2, y0 + h * 1.1 + 0.3, -0.1), (0.25, 0.3, 0.25), 8, 6)
            f.danach.append(welle)
        else:
            for e in (-1.65, 1.65):  # Loggia mit zwei Bögen, darüber Balkon
                f.offen('b', L / 2 + e, 1.0, 2.6, 3.4, cols=3, rows=(0.6,), t=1.3, rahmen=0xf1eee4, gewaende=(HE, 0.3, 0.1, 'offen'))
                f.offen('g', L / 2 + e, 6.0, 1.7, 2.4, cols=3, rows=(0.68,), rahmen=0xf1eee4, gewaende=(HE, 0.22, 0.07), t=0.22)
                f.danach.append(lambda e=e: balustrade(a.b, f.w, L / 2 + e - 1.25, L / 2 + e + 1.25, 0.95, HE, 0.9, 0.0))
            f.danach.append(lambda: balustrade(a.b, f.w, 0.3, L - 0.3, 4.9, HE, 0.95, 0.4))
        return True
    def vor(a):
        a.felder = [f for f in a.felder if not (f.richtung(0, 1, 10) and f.m[1] > -0.4 and -5.6 < f.m[0] < 1.7)]
        a.ring([(-5.55, 0), (1.65, 0)], -0.4, 9.75, '', 1, (1,))
    a = villa('Viktoriastrasse-15', ZI, HE, DA, schmuck, trauf=0xe6e2d6, vor=vor)()
    zaun(a.b, -10, 7, 4.6, HE, (-0.6, 3))
    return a.fertig()


if __name__ == '__main__':
    W.schreibe({'Rheinhotel': rheinhotel, 'Schaumburger-Hof': schaumburg, 'Haus-Carstanjen': carstanjen, 'Carstanjen-Mausoleum': carstanjenmausoleum, 'Kammerspiele': kammerspiele, 'Kleines-Theater': kleinestheater,
                'Rathaus-Godesberg': rathaus, 'Kurfuerstenbad': kurfuerstenbad, 'Wissenschaftszentrum': wissenschaft, 'Transrapid-06': transrapid, 'Hochkreuz': hochkreuz, 'Herz-Jesu-Godesberg': herzjesu,
                'Andreaskirche': andreaskirche, 'Kirchturm-Ruengsdorf': turmruengsdorf, 'Erloeserkirche': erloeserkirche, 'Johanneskirche': johanneskirche, 'Marienkirche-Godesberg': marienkirche,
                'Christuskirche': christuskirche, 'Villa-Camphausen': camphausen, 'Bahnhof-Mehlem': bahnhofmehlem, 'Kommende-Muffendorf': kommende, 'Rheinallee-24': rheinallee24, 'Rheinallee-20': rheinallee20,
                'Rheinallee-28': rheinallee28, 'Rheinallee-32': rheinallee32, 'Viktoriastrasse-15': viktoria15}, 'godesberg.bin')
