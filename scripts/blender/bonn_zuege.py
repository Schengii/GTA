"""Modelliert die Regionalzüge in Bonn und schreibt src/bonn/zuege.bin: Endwagen (kopf), Mittelwagen (mitte) und Türflügel (tuer) von fünf Bauarten, dazu Faltenbalg und Drehgestell.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_zuege.py
Bauarten nach freien Fotos aus Bonn (Wikimedia Commons), Farben daran angelehnt, ohne Firmenzeichen: rrx (Endwagen einstöckig, Mittelwagen doppelstöckig), ml, tal, lint (Diesel), et.
Maße stehen auch in src/bonn/bahnWagen.ts (`WAGEN`). y = 0 ist die Schienenoberkante, Fahrtrichtung +z; das Heck ist der gedrehte Endwagen.
Materialien wie in bonn_bahn.py ('lampe': Kopf weiß, Heck rot).
"""
import math
import os
import sys
from types import SimpleNamespace as NS

import bpy  # noqa: F401

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import BLACK, CHROME, SEAM, curve, export, lerp, make, scene  # noqa: E402
from karosserie import ALU, GREY, RUBBER, Body, Teile, thin  # noqa: E402

DARK, UNTEN, STAHL = 0x22262b, 0x2b2f34, 0x3a3f44
INNEN = 1 << 24
FLOOR, WALL, POLE = (INNEN + c for c in (0x4d5359, 0xe2e1dc, 0xc8ccd0))
WIRE = 5.46
WEISS, SILBER, ROT, BLAU, GELB, ORANGE = 0xeceded, 0xdfe1e2, 0xc4161c, 0x1b4a9c, 0xf2c200, 0xee6a1e
GRUND = dict(W=2.82, BOT=0.42, SK=0.62, FL=0.8, LO=1.66, HI=2.72, T=3.72, DOOR=0.65, rF=0.62, bow=0.34, kup=1.02, dach=0xa9aeb2, sitz=(0x2f4a78, 0x3c5c92))

# Frontlinien: (Höhe, Versatz nach hinten); Einzug der Seiten: (Höhe, Maß)
RUND = [(0.42, 0.1), (0.62, 0.03), (0.9, 0.0), (2.7, 0.0), (3.1, 0.05), (3.4, 0.14), (3.6, 0.28), (3.72, 0.42)]
TYPEN = {
    # Weiß mit breitem Rahmen um eine schwarze Maske, Seiten anthrazit, orange Türen
    'rrx': NS(**GRUND, name='rrx', cab=3.4, sill=1.98, brow=3.02, inset=RUND, front=[(0.42, -0.42), (0.7, -0.14), (1.05, -0.02), (1.4, 0.0), (1.85, -0.06), (2.4, -0.34), (3.0, -0.78), (3.4, -1.2), (3.6, -1.56), (3.72, -1.98)],
              bug=WEISS, wange=WEISS, maske=BLACK, haube=0x54585c, seite=0x5a5552, unten=0xc9cccd, band=0x3b3836, tuer=ORANGE, rahmen=0x5a5552, oben=WEISS, streifen=(), anzeige=(3.06, 3.34),
              gehaeuse=((0.44, 1.1, 1.26, 1.34, 1.44, 1.56),), lampen=((0.94, 1.44, 0.075, 0.055, 'lampe'), (0.72, 1.4, 0.075, 0.05, 'lampe'))),
    # Silberweiß, graue Haube, gelbe Türen in gelbem Feld
    'ml': NS(**GRUND, name='ml', cab=3.2, sill=1.96, brow=2.98, inset=RUND, front=[(0.42, -0.4), (0.7, -0.12), (1.05, 0.0), (1.5, -0.04), (1.95, -0.2), (2.5, -0.58), (3.0, -1.0), (3.4, -1.45), (3.6, -1.8), (3.72, -2.2)],
             bug=SILBER, wange=SILBER, maske=SILBER, haube=0x6d7276, seite=SILBER, unten=SILBER, band=SILBER, tuer=GELB, rahmen=GELB, oben=SILBER, streifen=((3.02, 3.12, GELB),), anzeige=(3.02, 3.28),
             gehaeuse=((0.6, 1.02, 1.24, 1.28, 1.42, 1.46),), lampen=((0.74, 1.35, 0.07, 0.06, 'lampe'), (0.92, 1.37, 0.07, 0.06, 'lampe'))),
    # Weiß und blau, gewölbter Bug mit blauer Maske, weiße Türen
    'tal': NS(**{**GRUND, 'rF': 0.7, 'bow': 0.42}, name='tal', cab=3.6, sill=1.92, brow=2.9, inset=RUND, front=[(0.42, -0.5), (0.7, -0.16), (1.05, -0.02), (1.35, 0.0), (1.8, -0.16), (2.3, -0.52), (2.9, -1.12), (3.3, -1.66), (3.55, -2.1), (3.72, -2.5)],
              bug=WEISS, wange=WEISS, maske=BLAU, haube=BLAU, seite=WEISS, unten=0x4b5056, band=WEISS, tuer=0xf2f3f3, rahmen=WEISS, oben=WEISS, streifen=((0.92, 1.42, BLAU), (3.0, 3.2, BLAU)), anzeige=(2.94, 3.18), gehaeuse=((0.76, 1.1, 1.44, 1.52, 1.78, 1.9),),
              lampen=((0.94, 1.56, 0.1, 0.07, 'lampe'), (0.98, 1.74, 0.07, 0.06, 0x8c1218))),
    # Rot mit weißem Saum unten, schwarzes Fensterband, helle Türen
    'lint': NS(**GRUND, name='lint', cab=2.9, sill=2.02, brow=3.16, inset=RUND, front=[(0.42, -0.34), (0.7, -0.12), (1.05, -0.02), (1.3, 0.0), (1.75, -0.08), (2.2, -0.3), (2.8, -0.68), (3.2, -1.02), (3.5, -1.4), (3.72, -1.86)],
               bug=ROT, wange=ROT, maske=BLACK, haube=0xb4b9bc, seite=ROT, unten=0xd9dbdb, band=BLACK, tuer=0xe3e5e5, rahmen=ROT, oben=ROT, streifen=((2.98, 3.06, 0xd9dbdb),), anzeige=(1.7, 1.97), mu=1.62,
               gehaeuse=(), lampen=((0.9, 1.46, 0.085, 0.085, 0x8c1218), (0.72, 1.27, 0.075, 0.075, 'lampe'))),
    # Rot, kantige schräge Front mit schwarzer Scheibe, heller Streifen
    'et': NS(**{**GRUND, 'rF': 0.42, 'bow': 0.2}, name='et', cab=2.5, sill=1.8, brow=3.0, inset=RUND, front=[(0.42, -0.2), (0.7, -0.08), (1.05, 0.0), (1.55, 0.0), (1.8, -0.06), (2.4, -0.42), (3.0, -0.82), (3.35, -1.08), (3.55, -1.3), (3.72, -1.66)],
             bug=ROT, wange=ROT, maske=BLACK, haube=ROT, seite=ROT, unten=0x53585d, band=ROT, tuer=0xe3e5e5, rahmen=ROT, oben=ROT, streifen=((0.98, 1.1, 0xd9dbdb),), anzeige=(2.72, 2.95), gehaeuse=((0.44, 0.98, 1.2, 1.2, 1.44, 1.44),), lampen=((0.58, 1.32, 0.085, 0.085, 'lampe'), (0.82, 1.32, 0.085, 0.085, 'lampe'))),
}
# Wagen je Bauart: Länge, Mitten der Türen, Mitten der eigenen Drehgestelle, Stromabnehmer (z), Dachkästen (z, Länge)
WAGEN = {
    'rrx-kopf': (26.0, (5.4, -7.6), (8.6, -9.6), None, ((1.5, 5.0), (-4.6, 5.4), (-10.0, 3.2))),
    'rrx-mitte': (25.2, (8.6, -8.6), (9.9, -9.9), 11.2, ()),
    'ml-kopf': (25.2, (5.4, -5.6), (9.0,), None, ((3.2, 4.4), (-2.6, 4.6), (-8.6, 4.4))),
    'ml-mitte': (19.0, (4.6, -4.6), (), 6.6, ((1.6, 4.2), (-4.4, 4.6))),
    'tal-kopf': (19.5, (-2.6,), (5.6,), None, ((1.8, 3.8), (-5.4, 4.6))),
    'tal-mitte': (15.6, (2.6,), (), 5.0, ((-0.6, 3.6), (-5.0, 3.2))),
    'lint-kopf': (27.0, (4.2, -3.6), (9.6,), None, ((5.4, 3.0), (-0.4, 4.6), (-8.4, 5.0))),
    'lint-mitte': (25.6, (6.2, -6.2), (), None, ((7.4, 3.6), (0.0, 5.0), (-7.4, 3.6))),
    'et-kopf': (17.4, (3.4, -4.4), (5.6,), None, ((-0.6, 4.2), (-6.0, 2.6))),
    'et-mitte': (15.6, (3.9, -3.9), (), 5.4, ((-0.4, 4.6), (-5.4, 2.4))),
}


def fenster(last, first, doors, D, breit):
    """Fenster zwischen den Türen gleichmäßig verteilen: Liste (z0, z1)."""
    g, out = sorted([last, first, *(d + e * (D + 0.24) for d in doors for e in (-1, 1))]), []
    for a, e in zip(g[::2], g[1::2]):
        if e - a > 0.8:
            n = max(1, round((e - a) / (breit + 0.28)))
            out += [(lerp(a, e, k / n) + 0.13, lerp(a, e, (k + 1) / n) - 0.13) for k in range(n)]
    return out


def wagen(K, L, nose, doors, bogies, panto, kaesten, doppel=False):
    """Wagen entlang z, Führerstand in +z. `doppel`: zwei Decks zwischen den Türen."""
    if doppel:
        K = NS(**{**vars(K), 'T': 4.5, 'inset': [(0.42, 0.06), (0.62, 0.02), (0.9, 0.0), (3.3, 0.0), (3.9, 0.08), (4.2, 0.2), (4.38, 0.36), (4.5, 0.56)]})
    hw, zF, zR, D, LO, HI, T = K.W / 2, L / 2, -L / 2, K.DOOR, K.LO, K.HI, K.T
    first, last, front, inset = (zF - K.cab if nose else zF - 0.35), zR + 0.35, (lambda y: curve(K.front, y)) if nose else (lambda y: 0.0), lambda y: curve(K.inset, y)
    tuer = lambda z, m=0.0: any(abs(z - d) < D + m for d in doors)
    if doppel:  # an den Wagenenden einstöckig, dazwischen unten und oben eine Fensterreihe
        innen = (min(doors) + D + 0.9, max(doors) - D - 0.9)
        reihen = [(LO, HI, fenster(last, min(doors) - D - 0.24, (), D, 1.5) + fenster(max(doors) + D + 0.24, first, (), D, 1.5)), (1.12, 1.92, fenster(*innen, (), D, 1.62)), (2.94, 3.72, fenster(*innen, (), D, 1.62))]
    else:
        reihen = [(LO, HI, fenster(last, first - 0.2, doors, D, 1.62))]
    glas = lambda y, z: any(lo < y < hi and any(a < z < b for a, b in w) for lo, hi, w in reihen)
    kz = (first + 0.22, zF - 2.35) if K.name == 'tal' else (first + 0.35, zF - (1.75 if K.name == 'ml' else 1.5))  # Seitenscheibe des Führerstands
    mu = getattr(K, 'mu', K.sill - 0.12)  # Unterkante der Maske

    def cell(seg, y, z):
        if y < K.SK:
            return DARK
        if nose and seg in 'FC':
            if seg == 'F':
                if y < K.kup:
                    return BLACK
                if y < mu:
                    return K.bug
                return 'glass' if K.sill < y < K.brow else K.maske if y < K.brow else K.haube
            if K.name == 'lint' and y < 0.95:
                return K.unten if y > 0.72 else DARK
            return K.bug if y < mu or K.maske == BLACK else K.wange if y < 3.3 or K.haube == BLACK else K.haube
        if seg in 'FR' or seg == 'D' or (seg == 'C' and not nose):
            return DARK if seg in 'FR' else K.band if LO - 0.1 < y < HI + 0.1 else K.seite if y < 3.3 else K.oben
        if seg == 'S':
            if nose and z > first:
                if K.sill + 0.02 < y < HI and kz[0] < z < kz[1]:
                    return 'glass'
                return K.unten if y < 0.9 and K.unten != 0x5a5552 else K.wange if K.maske in (BLACK, K.wange) or y < 3.0 else K.maske
            if tuer(z) and y < HI + 0.14:
                return BLACK
            if glas(y, z):
                return 'glass'
            if tuer(z, 0.3 if K.rahmen == GELB else 0.0) and K.rahmen != K.seite and y > 0.62:
                return K.rahmen
            for y0, y1, c in K.streifen:
                if y0 < y < y1:
                    return c
            if y < 0.9:
                return K.unten
            return K.oben if y > (3.9 if doppel else 3.2) else K.band if any(lo - 0.1 < y < hi + 0.1 for lo, hi, _ in reihen) else K.seite
        return K.seite

    ys = [K.BOT, K.SK, K.FL, 0.9, K.kup, 1.2, 1.5, LO - 0.1, LO, 2.2, HI, HI + 0.1, HI + 0.14, 3.0, 3.2, 3.3, 3.45, 3.6, T, *(y for s in K.streifen for y in s[:2]), 0.72, *((mu, K.sill, K.sill + 0.02, K.brow) if nose else ()),
          *((1.02, 1.12, 1.92, 2.02, 2.84, 2.94, 3.72, 3.82, 3.9, 4.05, 4.2, 4.38) if doppel else ())]
    zs = [first, last, *(d + e * (D + m) for d in doors for e in (-1, 1) for m in ((0.0, 0.3) if K.rahmen == GELB else (0.0,))), *(z for _, _, w in reihen for q in w for z in q), *(kz if nose else ())]
    b = Body(K.W, zF, zR, [y for y in ys if y >= K.BOT], [z for z in zs if zR + 0.08 < z < zF - (0.9 if nose else 0.08)], front, inset, rF=K.rF if nose else 0.05, rR=0.05, bow=K.bow if nose else 0.0, piv=first, crown=0.09, cell=cell, lean=0.12, yLean=1.5)
    b.roof = K.dach if K.haube != BLACK or not nose else 0xc9cccd
    b.gap = lambda sx, seg, y, z: seg == 'S' and K.FL < y < HI and tuer(z)
    b.build()
    f = b.f
    for sx in (-1, 1):
        s = b.s(sx)
        for lo, hi, w in reihen:  # Dichtungen der Fenster, Klappflügel
            for k, (z0, z1) in enumerate(w):
                for y in (lo, hi):
                    b.on(RUBBER).tube([s(z0, y, 0.0), s(z1, y, 0.0)], 0.012, seg=4)
                if k % 2 == 0 and not doppel:
                    b.line(BLACK, s, [(z0 + 0.04, hi - 0.3), (z1 - 0.04, hi - 0.3)], 0.011, 0.0, 4)
        z = last + 0.4
        while z < first - 0.3:  # Fugen und Klappen der Schürze
            if not tuer(z, 0.1):
                b.line(SEAM, s, [(z, K.SK + 0.02), (z, 1.0)], 0.006)
            z += 1.55
        b.line(ALU, s, [(zR + 0.06, T - 0.34), (first, T - 0.34)], 0.014, 0.004, 4)
        for d in doors:  # Türrahmen, Trittstufe, Taster, Leuchten
            for e in (-1, 1):
                b.on(BLACK).tube([s(d + e * (D + 0.02), K.FL - 0.06, 0.0), s(d + e * (D + 0.02), LO, 0.0), s(d + e * (D + 0.02), HI, 0.0)], 0.026, seg=4)
            b.on(BLACK).rbox((0.05, 0.08, 2 * D + 0.1), s(d, HI + 0.02, 0.005), 0.012)
            b.on(0xd8b400).rbox((0.16, 0.035, 2 * D), s(d, K.FL - 0.05, 0.03), 0.008)
            b.on(STAHL).rbox((0.12, 0.1, 2 * D + 0.1), s(d, K.FL - 0.13, 0.0), 0.01)
            b.on(BLACK).rbox((0.02, 0.14, 0.1), s(d + D + 0.13, LO - 0.24, 0.008), 0.01)
            b.on(0x38c060).ellipsoid(s(d + D + 0.13, LO - 0.23, 0.02), (0.012, 0.028, 0.028), 8, 4)
            b.on(0xd8641c).ellipsoid(s(d, HI + 0.12, 0.01), (0.02, 0.03, 0.05), 8, 4)
        if nose and K.name == 'tal':  # Tür des Führerstands
            for z in (first + 0.1, zF - 2.23):
                b.line(SEAM, s, [(z, K.SK + 0.05), (z, HI + 0.1)], 0.008)
        if nose and K.name == 'tal':  # feine blaue Linien hinter dem Führerstand
            for k in range(9):
                z = first - 1.2 - k * 0.34
                b.line(BLAU, s, [(z, 3.1), (z + 0.1, HI + 0.12)], 0.016, 0.003, 4)
                b.line(BLAU, s, [(z, LO - 0.12), (z - 0.16, 1.46)], 0.016, 0.003, 4)
        for bz in bogies:
            drehgestell(b, sx, bz)
    frei = [z for z in [zR + 1.6 + 2.0 * k for k in range(int(L / 2))] if all(abs(z - q) > 2.6 for q in bogies) and zR + 1.7 < z < zF - (3.6 if nose else 1.7)]
    for k, z in enumerate(frei):  # Geräte unter dem Wagenboden
        b.on(UNTEN).rbox((2.3, 0.4, 1.6), (0, 0.56, z), 0.03)
        for sx in (-1, 1):
            for j in range(4 if k % 2 else 1):
                b.on(DARK).rbox((0.02, 0.24, 0.22 if k % 2 else 1.0), (sx * 1.155, 0.56, z + (j - 1.5) * 0.34 * (k % 2)), 0.006)
    if nose:
        bug(b, K, f, zF, hw, first)
    innenraum(b, K, doors, nose, first, zF, zR, hw, doppel)
    dach(b, K, L, T, panto, kaesten, doppel)
    return {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 2300}, b.skins


def drehgestell(b, sx, bz):
    r, x = 0.42, 0.7175
    for az in (-1.2, 1.2):
        b.on(BLACK).tube([(sx * (x - 0.02), r, bz + az), (sx * (x + 0.1), r, bz + az)], r, seg=18)
        b.on(GREY).tube([(sx * (x + 0.1), r, bz + az), (sx * (x + 0.112), r, bz + az)], r * 0.66, seg=14)
        b.on(BLACK).tube([(0, r, bz + az), (sx * x, r, bz + az)], 0.08, seg=8)
        b.on(STAHL).rbox((0.16, 0.26, 0.34), (sx * (x + 0.24), r, bz + az), 0.02)
        b.on(DARK).tube([(sx * (x + 0.24), r + 0.1, bz + az * 0.76), (sx * (x + 0.24), r + 0.36, bz + az * 0.76)], 0.09, seg=8)
    b.on(STAHL).rbox((0.14, 0.18, 3.1), (sx * (x + 0.24), r + 0.14, bz), 0.03)
    b.on(DARK).tube([(sx * (x + 0.3), r + 0.24, bz - 0.28), (sx * (x + 0.3), r + 0.24, bz + 0.28)], 0.13, seg=10)
    b.on(STAHL).rbox((0.7, 0.2, 0.6), (sx * 0.4, r + 0.14, bz), 0.02)


def out_(place, u, y):
    """Außenrichtung der Haut an einer Stelle."""
    p, q = place(u, y, 0.0), place(u, y, 0.1)
    return tuple(b - a for a, b in zip(p, q))


def bug(b, K, f, zF, hw, first):
    """Kupplung, Stoßkörper, Leuchten, Wischer und Führerstand."""
    b.on(STAHL).tube([(0, 0.98, zF - 0.6), (0, 0.98, zF + 0.16)], 0.11, seg=10)
    b.on(DARK).rbox((0.42, 0.36, 0.2), (0, 0.98, zF + 0.22), 0.04)
    b.on(GREY).rbox((0.2, 0.16, 0.08), (0, 0.98, zF + 0.34), 0.03)
    b.on(DARK).rbox((2.3, 0.22, 0.16), (0, 0.34, zF - 0.62), 0.04)  # Bahnräumer
    for sx in (-1, 1):
        for k in range(4):  # Rippen der Stoßkörper
            b.on(DARK).tube([f(sx * d, 0.68 + k * 0.095, 0.02) for d in (0.34, 0.5, 0.64, 0.76)], 0.036, seg=5)
        for u0, u1, b0, b1, t0, t1 in K.gehaeuse:
            b.patch(BLACK, f, (sx * u0, sx * u1, b0, b1, t0, t1), 0.006, 6, 2, out_(f, sx * (u0 + u1) / 2, b0))
        for u, y, rx, ry, m in K.lampen:
            b.on(CHROME).ellipsoid(f(sx * u, y, 0.008), (rx + 0.012, ry + 0.012, 0.022), 14, 4)
            b.on(m).ellipsoid(f(sx * u, y, 0.018), (rx, ry, 0.026), 14, 4)
        z, yy = first + 0.5, K.HI - 0.1  # Kamera statt Spiegel
        b.on(BLACK).rbox((0.12, 0.1, 0.2), (sx * (hw + 0.05), yy + 0.24, z), 0.03)
    b.on('lampe').ellipsoid(f(0, K.brow + 0.3, 0.004), (0.12, 0.05, 0.03), 10, 4)  # drittes Spitzenlicht
    b.patch(BLACK, f, (-0.7, 0.7, K.anzeige[0], K.anzeige[0], K.anzeige[1], K.anzeige[1]), 0.012, 6, 2, out_(f, 0, K.anzeige[0]))  # Zielanzeige, Schrift kommt im Spiel dazu
    if K.name == 'lint':  # Spitzenlicht sitzt auf der Haube
        b.on(GREY).ellipsoid(f(0, 3.42, 0.03), (0.17, 0.09, 0.1), 12, 5)
    wy = K.sill + 0.03
    for x0, x1, h in ((0.1, 0.34, 0.55), (0.18, 0.62, 0.86)):
        b.on(BLACK).tube([f(x0, wy, 0.012), f(x1, wy + h, 0.02)], 0.015, seg=4)
    # Pult, Sitz, Rückwand mit Glastür
    d = -curve(K.front, 2.2) + 0.5
    b.on(INNEN + 0x3a3f45).rbox((1.9, 0.24, 0.6), (0, K.sill - 0.18, zF - 0.5 - d), 0.05)
    b.on(INNEN + 0x2b2d33).rbox((0.5, 0.12, 0.48), (0, K.sill - 0.44, zF - 1.35 - d), 0.04)
    b.on(INNEN + 0x2b2d33).rbox((0.48, 0.7, 0.1), (0, K.sill - 0.04, zF - 1.6 - d), 0.04, -0.1)
    b.on(INNEN + BLACK).tube([(0, K.FL, zF - 1.35 - d), (0, K.sill - 0.44, zF - 1.35 - d)], 0.05, seg=8)
    x, top, w = hw - 0.08, K.HI + 0.3, b.on(INNEN + 0xb9b6ac)
    for n in (1, -1):
        for x0, x1, y0, y1 in ((-x, x, K.FL, K.LO), (-x, -0.36, K.LO, top), (0.36, x, K.LO, top), (-0.36, 0.36, K.HI - 0.14, top)):
            z = first + 0.02 * n
            w.face([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], (0, 0, n))


def innenraum(b, K, doors, nose, first, zF, zR, hw, doppel):
    iw, z0, end, D, top = hw - 0.06, zR + 0.04, first if nose else zF - 0.04, K.DOOR, K.HI + 0.3
    sitz, kopf = INNEN + K.sitz[0], INNEN + K.sitz[1]

    def deck(a, e, fl, decke, tueren=()):
        b.on(FLOOR).face([(-iw, fl, a), (iw, fl, a), (iw, fl, e), (-iw, fl, e)], (0, 1, 0))
        b.on(WALL).face([(-iw + 0.2, decke, a), (iw - 0.2, decke, a), (iw - 0.2, decke, e), (-iw + 0.2, decke, e)], (0, -1, 0))
        for sx in (-1, 1):
            b.on('head').face([(sx * 0.4, decke - 0.01, a + 0.2), (sx * 0.52, decke - 0.01, a + 0.2), (sx * 0.52, decke - 0.01, e - 0.2), (sx * 0.4, decke - 0.01, e - 0.2)], (0, -1, 0))
            q = a
            for d in [*sorted(tueren), None]:
                r = e if d is None else d - D
                if r > q:
                    b.on(WALL).face([(sx * iw, fl, q), (sx * iw, fl, r), (sx * iw, fl + 0.84, r), (sx * iw, fl + 0.84, q)], (-sx, 0, 0))
                q = d + D if d is not None else q
            for d in tueren:
                for u in (-1, 1):
                    z = d + u * (D + 0.16)
                    if a + 0.1 < z < e - 0.1:
                        b.on(POLE).tube([(sx * (iw - 0.42), fl, z), (sx * (iw - 0.42), decke - 0.02, z)], 0.02, seg=6)
                        b.on(INNEN + 0x9fb2ba).rbox((0.42, 1.0, 0.02), (sx * (iw - 0.21), fl + 0.62, z), 0.006)
        z, n = a + 0.8, 0
        while z < e - 0.5:
            if all(abs(z - d) > D + 0.55 for d in tueren):
                for sx in (-1, 1):
                    x, y, v = sx * (hw - 0.56), fl + 0.44, 1 if n % 2 == 0 else -1
                    for u in (-0.23, 0.23):
                        b.on(sitz).rbox((0.43, 0.08, 0.44), (x + u, y, z), 0.012)
                        b.on(sitz).rbox((0.43, 0.66, 0.08), (x + u, y + 0.35, z - v * 0.24), 0.012, -0.1 * v)
                        b.on(kopf).rbox((0.32, 0.16, 0.09), (x + u, y + 0.62, z - v * 0.265), 0.01, -0.1 * v)
                    b.on(INNEN + 0x3a3f45).rbox((0.7, 0.4, 0.08), (x, fl + 0.2, z), 0.01)
                n += 1
            z += 0.9

    if not doppel:
        deck(z0, end, K.FL + 0.01, top, doors)
        return
    a, e = min(doors) + D + 0.75, max(doors) - D - 0.75
    deck(z0, a, K.FL + 0.01, top, (min(doors),))
    deck(e, end, K.FL + 0.01, top, (max(doors),))
    deck(a, e, 0.5, 2.36)
    deck(a, e, 2.44, 4.28)
    for z, n in ((a, 1), (e, -1)):  # Stirnwände der beiden Decks mit Treppenöffnung
        for x0, x1 in ((-iw, -0.5), (0.5, iw)):
            for m in (n, -n):
                b.on(WALL).face([(x0, 0.5, z + 0.01 * m), (x1, 0.5, z + 0.01 * m), (x1, 4.2, z + 0.01 * m), (x0, 4.2, z + 0.01 * m)], (0, 0, m))


def dach(b, K, L, T, panto, kaesten, doppel):
    y = T + 0.04
    for k, (z, l) in enumerate(kaesten):
        h, w = (0.36, 1.7) if k % 2 == 0 else (0.28, 1.5)
        b.on((0x8f9599, 0xa7acb0)[k % 2]).rbox((w, h, l), (0, y + h / 2, z), 0.07)
        for j in range(int(l / 0.42)):
            for sx in (-1, 1):
                b.on(STAHL).rbox((0.012, h * 0.55, 0.2), (sx * (w / 2 + 0.002), y + h / 2, z - l / 2 + 0.3 + j * 0.42), 0.004)
        for q in (-0.25, 0.25):
            if k % 2 == 0:
                b.on(BLACK).tube([(0, y + h, z + q * l), (0, y + h + 0.012, z + q * l)], 0.38, seg=18)
    if panto is None:
        return
    z = lambda q: panto - (0.9 if panto > 0 else -0.9) + q
    base, top = y + 0.16, WIRE
    knie = (0, lerp(base, top, 0.5), z(-1.15))
    for x in (-0.5, 0.5):
        b.on(GREY).tube([(x, base, z(-0.95)), (x, base, z(0.75))], 0.035, seg=6)
        for q in (-0.85, 0.65):
            b.on(0x6b3b2a).tube([(x, y - 0.06, z(q)), (x, base, z(q))], 0.055, seg=8)
    for q in (-0.8, 0.6):
        b.on(GREY).tube([(-0.5, base, z(q)), (0.5, base, z(q))], 0.03, seg=6)
    b.on(STAHL).tube([(0, base + 0.03, z(0.6)), knie], 0.05, seg=8)
    b.on(GREY).tube([(0.1, base + 0.02, z(0.3)), (0.06, knie[1] - 0.06, knie[2] + 0.06)], 0.018, seg=5)
    b.on(BLACK).ellipsoid(knie, (0.1, 0.07, 0.07), 10, 6)
    for sx in (-1, 1):
        b.on(STAHL).tube([(sx * 0.06, knie[1], knie[2]), (sx * 0.28, top - 0.13, z(0.12))], 0.026, seg=6)
        b.on(BLACK).tube([(sx * 0.62, top - 0.02, z(0.15)), (sx * 0.8, top - 0.06, z(0.15)), (sx * 0.98, top - 0.3, z(0.15))], 0.02, seg=5)
    b.on(GREY).tube([(-0.28, top - 0.13, z(0.12)), (0.28, top - 0.13, z(0.12))], 0.022, seg=6)
    for q in (0.0, 0.3):
        b.on(BLACK).rbox((1.32, 0.035, 0.05), (0, top - 0.02, z(q)), 0.01)


def leaf(K):
    """Türflügel, Mitte bei z = 0, außen -x, y ab Schienenoberkante."""
    p, h, y0, y1 = Teile(), K.DOOR / 2, K.FL + 0.02, K.HI - 0.02
    fr = p.on(K.tuer)
    for z in (-h + 0.06, h - 0.06):
        fr.rbox((0.045, y1 - y0, 0.12), (0, (y0 + y1) / 2, z), 0.012)
    for y, t in ((y0 + 0.36, 0.72), (y1 - 0.09, 0.18)):
        fr.rbox((0.045, t, 2 * h - 0.2), (0, y, 0), 0.012)
    for x, o in ((-0.004, -1), (0.004, 1)):
        p.on('glass').face([(x, y0 + 0.71, -h + 0.1), (x, y0 + 0.71, h - 0.1), (x, y1 - 0.17, h - 0.1), (x, y1 - 0.17, -h + 0.1)], (o, 0, 0))
    for z in (-h, h):
        p.on(RUBBER).tube([(0, y0, z), (0, y1, z)], 0.016, seg=5)
    return {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': ''}, p.skins


def bellows():
    """Faltenbalg am Wagenübergang."""
    p, n, W, lo, hi, span = Teile(), 6, 2.44, 0.72, 3.42, 0.78
    prof = lambda k: [(sx * (W / 2 - k) * a, lerp(lo, hi - k, v)) for sx, a, v in ((-1, 0.94, 0), (-1, 1, 0.05), (-1, 1, 0.84), (-1, 0.93, 0.95), (-1, 0.8, 1), (1, 0.8, 1), (1, 0.93, 0.95), (1, 1, 0.84), (1, 1, 0.05), (1, 0.94, 0))]
    rings = [[(x, y, -span / 2 + span * i / (2 * n)) for x, y in prof(0.09 if i % 2 else 0.0)] for i in range(2 * n + 1)]
    p.on(0x2c3035).grid(rings, lambda q: (q[0], (q[1] - 2) * 0.8, 0))
    p.on(FLOOR).rbox((1.6, 0.05, span), (0, 0.78, 0), 0.01)
    return {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': ''}, p.skins


def jakob():
    """Gemeinsames Drehgestell unter dem Übergang (Mitte bei z = 0)."""
    p = Teile()
    for sx in (-1, 1):
        drehgestell(p, sx, 0.0)
    return {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': ''}, p.skins


def alle():
    out = {}
    for name, (L, doors, bogies, panto, kaesten) in WAGEN.items():
        t, teil = name.split('-')
        out[f'Zug-{name}'] = wagen(TYPEN[t], L, teil == 'kopf', doors, bogies, panto, kaesten, name == 'rrx-mitte')
    for t, K in TYPEN.items():
        out[f'Zug-{t}-tuer'] = leaf(K)
    out['Zug-balg'], out['Zug-jakob'] = bellows(), jakob()
    return out


def main():
    sc = scene()
    models = {}
    for name, (meta, skins) in alle().items():
        objects = {}
        for mat, skin in skins.items():
            ob = objects[mat] = make(sc, f'{name}_{mat}', skin)
            if name.endswith(('kopf', 'mitte')) and (mat == 'glass' or (isinstance(mat, int) and mat < INNEN)):
                thin(ob, 0.15)
        models[name] = (meta, objects)
    size = export(models, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'bonn', 'zuege.bin')))
    print('BONN', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})


if __name__ == '__main__':
    main()
