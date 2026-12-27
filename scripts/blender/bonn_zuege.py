"""Modelliert die Regionalzüge in Bonn und schreibt src/bonn/zuege.bin: Endwagen (kopf), Mittelwagen (mitte) und Türflügel (tuer) von sieben Bauarten, dazu Lok, Faltenbalg und Drehgestell.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_zuege.py
Bauarten nach freien Fotos aus Bonn (Wikimedia Commons), Farben daran angelehnt, ohne Firmenzeichen: rrx (Endwagen einstöckig, Mittelwagen doppelstöckig), ml, tal, lint (Diesel), et, ice (Fernzug mit langem Bug), ic (Reisezugwagen mit Lok).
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
    # Weiß, schwarzes Fensterband, roter Streifen, langer flacher Bug
    'ice': NS(**{**GRUND, 'T': 3.86, 'rF': 0.95, 'bow': 0.75, 'kup': 0.5, 'dach': 0xc4c8ca, 'sitz': (0x3a4048, 0x56606a)}, name='ice', cab=5.8, sill=2.0, brow=2.86, inset=RUND[:-1] + [(3.72, 0.4), (3.86, 0.6)],
              front=[(0.42, -0.95), (0.7, -0.34), (1.0, -0.06), (1.25, 0.0), (1.55, -0.24), (1.85, -0.84), (2.2, -1.62), (2.86, -3.0), (3.2, -3.72), (3.5, -4.4), (3.72, -4.98), (3.86, -5.5)],
              bug=WEISS, wange=WEISS, maske=BLACK, haube=WEISS, seite=WEISS, unten=0xc9cccd, band=0x1b1d20, tuer=WEISS, rahmen=WEISS, oben=WEISS, streifen=((1.14, 1.32, ROT),), anzeige=(2.62, 2.8), mu=1.86,
              gehaeuse=((0.5, 0.98, 1.24, 1.3, 1.46, 1.6),), lampen=((0.62, 1.38, 0.07, 0.05, 'lampe'), (0.8, 1.42, 0.07, 0.05, 'lampe')), kz=(0.35, 4.75)),
    # Weiß mit rotem Streifen unter den Fenstern; Steuerwagen mit schwarzer Maske
    'ic': NS(**{**GRUND, 'rF': 0.5, 'bow': 0.26, 'dach': 0x8b9195}, name='ic', cab=2.9, sill=1.92, brow=2.98, inset=RUND, front=[(0.42, -0.34), (0.7, -0.1), (1.05, 0.0), (1.55, -0.02), (1.95, -0.16), (2.5, -0.5), (3.0, -0.84), (3.4, -1.2), (3.6, -1.5), (3.72, -1.86)],
             bug=WEISS, wange=WEISS, maske=BLACK, haube=WEISS, seite=WEISS, unten=0x9ea3a6, band=WEISS, tuer=WEISS, rahmen=WEISS, oben=WEISS, streifen=((1.2, 1.42, ROT),), anzeige=(3.04, 3.24),
             gehaeuse=((0.5, 1.02, 1.22, 1.22, 1.44, 1.44),), lampen=((0.64, 1.33, 0.08, 0.075, 'lampe'), (0.88, 1.33, 0.08, 0.075, 'lampe'))),
    # Lokomotive: rot, glatte Seiten mit Lüfterband, beide Enden schräg
    'lok': NS(**{**GRUND, 'W': 2.95, 'rF': 0.4, 'bow': 0.22, 'dach': 0x7f8588}, name='lok', cab=2.3, sill=2.0, brow=2.96, inset=RUND, front=[(0.42, -0.1), (0.7, -0.03), (1.05, 0.0), (1.6, -0.06), (2.0, -0.26), (2.5, -0.62), (3.0, -0.98), (3.4, -1.32), (3.6, -1.6), (3.72, -1.9)],
              bug=ROT, wange=ROT, maske=BLACK, haube=ROT, seite=ROT, unten=0x4b5055, band=ROT, tuer=ROT, rahmen=ROT, oben=ROT, streifen=(), anzeige=(3.04, 3.24), gehaeuse=((0.6, 1.08, 1.26, 1.26, 1.5, 1.5),), lampen=((0.72, 1.38, 0.085, 0.085, 'lampe'), (0.96, 1.38, 0.085, 0.085, 'lampe'))),
    # Zahnradbahn: grün in zwei Tönen, fast senkrechte Front mit silbernem Winkel und einem Scheinwerfer
    'zahn': NS(**{**GRUND, 'W': 2.36, 'HI': 2.62, 'T': 3.3, 'DOOR': 0.52, 'rF': 0.5, 'bow': 0.3, 'dach': 0xb3b8b6, 'sitz': (0x7a4a30, 0x8a5a3c)}, name='zahn', spur=0.52, cab=1.5, sill=1.7, brow=2.66, inset=[(0.42, 0.06), (0.62, 0.0), (1.6, 0.0), (2.6, 0.06), (2.95, 0.14), (3.15, 0.28), (3.3, 0.46)],
               front=[(0.42, -0.08), (0.7, 0.0), (1.4, 0.0), (1.8, -0.06), (2.6, -0.24), (3.0, -0.42), (3.3, -0.7)], bug=0x216b5a, wange=0x216b5a, maske=0x7fae98, haube=0x7fae98, seite=0x216b5a, unten=0x216b5a, band=0x7fae98, tuer=0x216b5a, rahmen=0x216b5a, oben=0x7fae98, streifen=((1.5, 1.55, 0xc9cdca),), anzeige=(2.76, 2.92),
               gehaeuse=(), lampen=((0.0, 1.16, 0.13, 0.13, 'lampe'), (0.78, 0.82, 0.05, 0.05, 0x8c1218)), kz=(0.2, 0.42)),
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
    'ice-kopf': (28.6, (5.4, -12.4), (8.8, -9.9), None, ((-2.4, 5.6), (-9.0, 3.6))),
    'ice-mitte': (27.9, (12.2, -12.2), (9.9, -9.9), None, ((3.2, 5.6), (-4.4, 5.6))),
    'ice-strom': (27.9, (12.2, -12.2), (9.9, -9.9), 10.4, ((2.0, 5.6), (-5.4, 5.6))),
    'ic-kopf': (26.4, (6.6, -11.4), (9.0, -9.2), None, ((-1.0, 3.6),)),
    'ic-mitte': (26.4, (11.4, -11.4), (9.2, -9.2), None, ((3.4, 2.6), (-6.0, 2.6))),
}
LOK, ZAHN = 19.1, 11.6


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
    elif K.name == 'lok':
        reihen = []
    else:
        reihen = [(LO, HI, fenster(last, first - 0.2, doors, D, 1.62))]
    glas = lambda y, z: any(lo < y < hi and any(a < z < b for a, b in w) for lo, hi, w in reihen)
    kz = (first + 0.22, zF - 2.35) if K.name == 'tal' else (first + 0.35, zF - (1.75 if K.name == 'ml' else 1.5))  # Seitenscheibe des Führerstands
    if hasattr(K, 'kz'):
        kz = (first + K.kz[0], zF - K.kz[1])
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
        if K.name == 'lok':  # Lüfterband unter dem Dach
            for k in range(5):
                a = last + 0.5 + k * 1.22
                b.patch(DARK, s, (a, a + 1.06, 2.5, 2.5, 3.04, 3.04), 0.006, 2, 1, (sx, 0, 0))
                for j in range(5):
                    b.line(0x8d1217, s, [(a + 0.03, 2.55 + j * 0.105), (a + 1.03, 2.55 + j * 0.105)], 0.012, 0.004, 4)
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
            drehgestell(b, sx, bz, getattr(K, 'spur', 0.7175))
    frei = [z for z in [zR + 1.6 + 2.0 * k for k in range(int(L / 2))] if all(abs(z - q) > 2.6 for q in bogies) and zR + 1.7 < z < zF - (3.6 if nose else 1.7)]
    for k, z in enumerate(frei):  # Geräte unter dem Wagenboden
        b.on(UNTEN).rbox((2.3, 0.4, 1.6), (0, 0.56, z), 0.03)
        for sx in (-1, 1):
            for j in range(4 if k % 2 else 1):
                b.on(DARK).rbox((0.02, 0.24, 0.22 if k % 2 else 1.0), (sx * 1.155, 0.56, z + (j - 1.5) * 0.34 * (k % 2)), 0.006)
    if nose:
        bug(b, K, f, zF, hw, first)
    if K.name != 'lok':
        innenraum(b, K, doors, nose, first, zF, zR, hw, doppel)
    dach(b, K, L, T, panto, kaesten, doppel)
    return {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 2150 if L > 28 else 2300}, b.skins


def drehgestell(b, sx, bz, spur=0.7175):
    r, x = (0.42, 0.7175) if spur > 0.6 else (0.34, spur)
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
    ice = K.name == 'ice'
    if ice:  # Kupplung hinter der Bugklappe
        for u in (-0.36, 0.36):
            b.line(SEAM, f, [(u, 0.72), (u, 1.2), (u * 0.7, 1.5)], 0.008, 0.002, 4)
    else:
        b.on(STAHL).tube([(0, 0.98, zF - 0.6), (0, 0.98, zF + 0.16)], 0.11, seg=10)
        b.on(DARK).rbox((0.42, 0.36, 0.2), (0, 0.98, zF + 0.22), 0.04)
        b.on(GREY).rbox((0.2, 0.16, 0.08), (0, 0.98, zF + 0.34), 0.03)
    b.on(DARK).rbox((2.3 - 0.5 * ice, 0.22, 0.16), (0, 0.34, zF - 0.62 - 0.6 * ice), 0.04)  # Bahnräumer
    for sx in (-1, 1):
        for k in range(0 if ice else 4):  # Rippen der Stoßkörper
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


def lok():
    """Lokomotive aus zwei Hälften, die Rücken an Rücken stehen; vorn Kopf, hinten Schluss ohne Licht"""
    K, h = TYPEN['lok'], LOK / 2
    meta, a = wagen(K, h, True, (), (-0.6,), None, ((-2.4, 3.6),))
    _, e = wagen(K, h, True, (), (-0.6,), -0.9, ((-3.6, 1.6),))
    for s in a.values():
        s.verts = [(p[0], p[1], p[2] + h / 2 - 0.015) for p in s.verts]
    for s in e.values():
        s.verts = [(-p[0], p[1], -p[2] - h / 2 + 0.015) for p in s.verts]
    e = {(0x4a4d50 if m == 'lampe' else m): s for m, s in e.items()}
    return meta, zusammen(a, e)


def zahnradwagen():
    """Triebwagen der Drachenfelsbahn: an beiden Enden ein Führerstand, je Seite zwei Türen"""
    K, h = TYPEN['zahn'], ZAHN / 2
    meta, a = wagen(K, h, True, (0.35,), (0.4,), 0.9, ())
    _, e = wagen(K, h, True, (0.35,), (0.4,), None, ((0.2, 2.4),))
    for s in (*a.values(), *e.values()):  # Trennwand in der Mitte entfällt
        s.faces = [f for f in s.faces if not all(abs(s.verts[i][2] + h / 2) < 0.02 for i in f)]
    for s in a.values():
        s.verts = [(p[0], p[1], p[2] + h / 2 - 0.015) for p in s.verts]
    for s in e.values():
        s.verts = [(-p[0], p[1], -p[2] - h / 2 + 0.015) for p in s.verts]
    t = Teile()
    for z in (1, -1):
        for sx in (-1, 1):
            t.on(0xc9cdca).tube([(0, 1.36, z * (h + 0.012)), (sx * 0.5, 1.56, z * (h - 0.05)), (sx * 0.98, 1.68, z * (h - 0.24))], 0.022, seg=5)
    for sx in (-1, 1):  # Zahnrad als Zierde an der Seite
        for k in range(12):
            g = math.tau * k / 12
            t.on(0xb99a3e).rbox((0.012, 0.05, 0.05), (sx * (K.W / 2 + 0.006), 1.12 + math.sin(g) * 0.24, -1.2 + math.cos(g) * 0.24), 0.004)
        t.on(0xb99a3e).tube([(sx * (K.W / 2 + 0.008), 1.12 + math.sin(math.tau * k / 24) * 0.19, -1.2 + math.cos(math.tau * k / 24) * 0.19) for k in range(25)], 0.018, seg=4)
    e = {(0x4a4d50 if m == 'lampe' else m): s for m, s in e.items()}
    return meta, zusammen(a, e, t.skins)


def kuppelstange():
    p = Teile()
    p.on(STAHL).tube([(0, 0.7, -0.5), (0, 0.7, 0.5)], 0.06, seg=8)
    return {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': ''}, p.skins


def zusammen(*teile):
    out = {}
    for skins in teile:
        for mat, s in skins.items():
            if mat not in out:
                out[mat] = s
                continue
            o = out[mat]
            n = len(o.verts)
            o.verts = list(o.verts) + list(s.verts)
            o.faces = list(o.faces) + [tuple(i + n for i in f) for f in s.faces]
    return out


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
    out['Zug-ic-lok'], out['Zug-zahn-kopf'], out['Zug-zahn-balg'] = lok(), zahnradwagen(), kuppelstange()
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
            if name.endswith(('kopf', 'mitte', 'strom', 'lok')) and (mat == 'glass' or (isinstance(mat, int) and mat < INNEN)):
                thin(ob, 0.15)
        models[name] = (meta, objects)
    size = export(models, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'bonn', 'zuege.bin')))
    print('BONN', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})


if __name__ == '__main__':
    main()
