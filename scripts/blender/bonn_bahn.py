"""Modelliert die Bonner Bahnen und schreibt src/bonn/bahn.bin: Niederflurwagen der Straßenbahn (Kopf, Mitte), Hochflurwagen der Stadtbahn (Kopf), Türflügel, Faltenbälge.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_bahn.py
Beide sind Zweirichtungswagen mit Türen auf beiden Seiten: Das Heckteil ist der gedrehte Kopf. Maße stehen auch in src/bonn/bahnModel.ts (`WAGEN`).
Formen nach freien Fotos (Wikimedia Commons), Farben frei gewählt, ohne Firmenzeichen. y = 0 ist die Schienenoberkante.
Materialien wie in strassenbahn.py, dazu 'lampe' (Kopf weiß, Heck rot).
"""
import math
import os
import sys
from types import SimpleNamespace as NS

import bpy  # noqa: F401

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import BLACK, CHROME, SEAM, curve, export, lerp, make, scene  # noqa: E402
from bonn_busse import tupfen  # noqa: E402
from karosserie import ALU, GREY, RUBBER, WHITE, YELLOW, Body, Teile, thin  # noqa: E402

RED, HELL, ROOF, DARK, UNTEN = 0xc8202c, 0xdfe2e3, 0xb9bec2, 0x22262b, 0x2f3338
INNEN = 1 << 24
FLOOR, WALL, CLOTH, CLOTH2, POLE = (INNEN + c for c in (0x4d5359, 0xe2e1dc, 0x7d1f2a, 0xa83440, 0xe0b62a))
WIRE = 5.34

# Niederflurwagen: tiefer Boden, hohe geneigte Frontscheibe, rotes Dachband, schwarzes Fensterband
NF = NS(name='nf', W=2.4, BOT=0.24, SK=0.4, FL=0.4, LO=1.2, HI=2.48, T=3.42, DOOR=0.66, rF=0.46, bow=0.24, joint=0.7,
        front=[(0.24, -0.14), (0.5, -0.03), (0.75, 0.0), (1.08, -0.02), (1.42, -0.14), (2.9, -0.78), (3.05, -0.86), (3.25, -1.02), (3.36, -1.2), (3.42, -1.5)],
        inset=[(0.24, 0.1), (0.42, 0.02), (0.7, 0.0), (1.2, 0.0), (2.48, 0.03), (2.7, 0.05), (3.1, 0.12), (3.3, 0.2), (3.42, 0.36)], cab=1.95, sill=1.4, brow=2.9)
# Hochflurwagen: kantige Front mit großer Scheibe und Zielfilm darüber, Boden 1 m über der Schiene, sichtbare Drehgestelle
SB = NS(name='sb', W=2.65, BOT=0.62, SK=0.78, FL=1.0, LO=1.9, HI=2.92, T=3.46, DOOR=0.66, rF=0.3, bow=0.12, joint=0.7,
        front=[(0.62, -0.16), (0.85, -0.03), (1.1, 0.0), (1.78, 0.0), (1.92, -0.04), (2.78, -0.3), (3.12, -0.4), (3.3, -0.52), (3.4, -0.72), (3.46, -1.1)],
        inset=[(0.62, 0.12), (0.8, 0.02), (1.0, 0.0), (1.9, 0.0), (2.92, 0.05), (3.1, 0.08), (3.25, 0.16), (3.36, 0.28), (3.46, 0.5)], cab=1.7, sill=1.84, brow=3.12)


K_TUER = NF.DOOR


def section(K, L, nose, doors, bogies, panto):
    """Wagenteil entlang z, Führerstand in +z; `doors`: Mitten der Türen (beide Seiten), `bogies`: Mitten der Drehgestelle."""
    hw, zF, zR, D, LO, HI, T = K.W / 2, L / 2, -L / 2, K.DOOR, K.LO, K.HI, K.T
    nf = K is NF
    first, last, P = (zF - K.cab if nose else zF - 0.3), zR + 0.3, 0.045
    front = (lambda y: curve(K.front, y)) if nose else (lambda y: 0.0)
    inset = lambda y: curve(K.inset, y)
    tuer = lambda z, m=0.0: any(abs(z - d) < D + m for d in doors)
    # Fensterpfosten zwischen den Türen gleichmäßig verteilen
    grenzen = sorted([last, first, *(d + e * (D + 0.12) for d in doors for e in (-1, 1))])
    posts = []
    for a, e in zip(grenzen[::2], grenzen[1::2]):
        if e - a > 0.9:
            n = max(1, round((e - a) / 1.55))
            posts += [lerp(a, e, k / n) for k in range(n + 1)]
    posts = [p for p in posts if last + 0.05 < p < first - 0.05]

    def cell(seg, y, z):
        if y < K.SK:
            return DARK
        if seg in 'FC' and nose:
            if nf:
                if y < 1.06:
                    return HELL
                if seg == 'C':  # heller Holm neben der Scheibe, rotes Dach läuft um die Ecke
                    return BLACK if y < K.sill else HELL if y < 2.62 else RED
                return RED if y > 3.3 else BLACK if y < K.sill or y > K.brow else 'glass'
            if seg == 'C':
                return HELL if y < K.sill else RED
            if y < K.sill:
                return RED if y < 1.3 else HELL
            return 'glass' if y < 2.74 else BLACK if y < 3.1 else RED
        if seg == 'S':
            if nose and z > first:  # Seitenscheibe des Führerstands
                if LO - (0.0 if nf else 0.02) < y < HI and first + 0.14 < z < zF - (1.0 if nf else 0.55):
                    return 'glass'
                return (BLACK if nf and 1.06 < y < 2.62 else HELL if y < (1.06 if nf else LO) else RED)
            if LO < y < HI:
                if tuer(z):
                    return BLACK
                return (BLACK if nf else RED) if z < last or z > first - 0.05 or any(abs(z - q) < P for q in posts) else 'glass'
        if seg == 'D' and LO < y < HI:
            return BLACK
        if seg in 'FR' and not (nose and seg == 'F'):
            return None if K.FL < y < HI + 0.14 else DARK
        if nf:
            if y > 2.62:
                return RED
            if y > 1.06:
                return BLACK
            return RED if tuer(z, 0.9) else HELL
        if y > 3.1:
            return ROOF
        return HELL if nose and z > first - 1.0 and y < LO else RED

    ys = [K.BOT, K.SK, K.FL, K.FL + 0.1, 0.7, 0.85, 1.02, 1.06, 1.3, K.sill, 1.6, LO - 0.1, LO, 2.0, 2.3, 2.62, 2.74, HI, K.brow, 3.02, 3.1, 3.2, 3.3, 3.36, T]
    ys = [y for y in ys if y >= K.BOT and not (not nf and (y == 1.06 or y == 1.3 and not nose)) and not (not nose and y in (K.sill, K.brow))]
    zs = [first, last, *(d + e * D for d in doors for e in (-1, 1)), *(d + e * (D + 0.9) for d in doors for e in (-1, 1) if nf), *(q + d for q in posts for d in (-P, P))]
    if nose:
        zs += [first + 0.14, zF - (1.0 if nf else 0.55), *(() if nf else (first - 1.0,))]
    b = Body(K.W, zF, zR, ys, [z for z in zs if zR + 0.08 < z < zF - (0.5 if nose else 0.08)], front, inset, rF=K.rF if nose else 0.05, rR=0.05, bow=K.bow if nose else 0.0, piv=first, crown=0.05, cell=cell, lean=0.1, yLean=1.1 if nf else 1.8)
    b.roof = ROOF
    b.gap = lambda sx, seg, y, z: (seg == 'S' and K.FL < y < HI and tuer(z)) or (seg == 'F' and not nose and K.FL < y < HI + 0.14)
    b.build()
    f = b.f
    for sx in (-1, 1):
        s = b.s(sx)
        runs, a = [], last
        for d in sorted(doors):
            runs.append((a, d - D - 0.03))
            a = d + D + 0.03
        runs.append((a, first))
        for z0, z1 in runs:
            if z1 - z0 < 0.2:
                continue
            for y in (LO, HI):
                b.on(RUBBER).tube([s(z0, y, 0.0), s((z0 + z1) / 2, y, 0.0), s(z1, y, 0.0)], 0.013, seg=4)
            z = z0 + 0.25
            while z < z1 - 0.2:  # Fugen und Klappen der Schürze
                b.line(SEAM, s, [(z, K.SK + 0.02), (z, LO - 0.14)], 0.005)
                z += 1.5
        for z0, z1 in zip(posts, posts[1:]):  # Klappfenster
            if 1.0 < z1 - z0 < 1.95 and not any(z0 < d < z1 for d in doors):
                b.line(BLACK, s, [(z0 + 0.06, HI - 0.28), (z1 - 0.06, HI - 0.28)], 0.012, 0.0, 4)
        b.line(ALU, s, [(zR + 0.05, HI + 0.2), (first, HI + 0.2)], 0.013, 0.004, 4)
        if nose:
            beklebung(b, s, sx, nf, first, zF, doors)
        for bz in bogies if nf else ():  # helle Blenden vor den Drehgestellen, an den Türen ausgespart
            z0, z1 = bz - 1.2, bz + 1.2
            for d in doors:
                z0 = max(z0, d + D + 0.06) if d < bz else z0
                z1 = min(z1, d - D - 0.06) if d > bz else z1
            b.on(BLACK).rbox((0.03, 0.44, z1 - z0 + 0.1), s((z0 + z1) / 2, 0.42, -0.004), 0.01)
            b.on(HELL).rbox((0.07, 0.34, z1 - z0 - 0.04), s((z0 + z1) / 2, 0.4, 0.006), 0.03)
            for z in (z0 + 0.25, z1 - 0.25):
                b.on(GREY).ellipsoid(s(z, 0.46, 0.044), (0.008, 0.022, 0.022), 8, 4)
        for d in doors:  # Türrahmen, Trittkante, Taster, Warnleuchte
            for e in (-1, 1):
                b.on(BLACK).tube([s(d + e * (D + 0.02), K.FL, 0.0), s(d + e * (D + 0.02), LO, 0.0), s(d + e * (D + 0.02), HI, 0.0)], 0.024, seg=4)
            b.on(BLACK).rbox((0.05, 0.07, 2 * D + 0.1), s(d, HI + 0.02, 0.005), 0.012)
            b.on(YELLOW).rbox((0.09, 0.03, 2 * D), s(d, K.FL - 0.02, 0.0), 0.008)
            b.on(BLACK).rbox((0.02, 0.15, 0.1), s(d + D + 0.18, LO - 0.22, 0.008), 0.01)
            b.on(0x38c060).ellipsoid(s(d + D + 0.18, LO - 0.21, 0.02), (0.012, 0.03, 0.03), 8, 4)
            b.on(0xd8641c).ellipsoid(s(d, HI + 0.1, 0.01), (0.02, 0.03, 0.05), 8, 4)
        if nose:
            zt, yt = (first + 0.6, 0.86) if nf else (first - 0.35, LO - 0.32)
            b.panel(WHITE, s, zt, yt, 0.34, 0.16, 0.03, 0.006)
            b.text(RED, s, 'BONN', zt, yt, 0.1, 0.012, -sx, 1.2)
        for bz in bogies:
            drehgestell(b, K, sx, bz)
    if not nf:  # Geräte unter dem Wagenboden
        frei = [z for z in (-3.4, -1.7, 0.0, 1.7) if all(abs(z - q) > 2.0 for q in bogies) and zR + 1 < z < zF - 2]
        for k, z in enumerate(frei):
            b.on(UNTEN).rbox((2.0, 0.36, 1.4), (0, 0.52, z), 0.03)
            for sx in (-1, 1):
                for j in range(4 if k % 2 else 1):
                    b.on(DARK).rbox((0.02, 0.24, 0.2 if k % 2 else 0.9), (sx * 1.005, 0.52, z + (j - 1.5) * 0.3 * (k % 2)), 0.006)
    if nose:
        cockpit(b, K, f, zF, hw, first)
    interior(b, K, L, doors, bogies, nose, first, zF, zR, hw)
    roof(b, K, L, nose, panto)
    return {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 4000}, b.skins


def beklebung(b, s, sx, nf, first, zF, doors):
    """Weiße Tupfen auf Rot, vom Bug nach hinten kleiner und seltener."""
    D = K_TUER
    frei = lambda z: all(abs(z - d) > D + 0.1 for d in doors)
    if nf:
        for k in range(15):  # Dachband
            z, q = zF - 1.25 - 0.27 * k, 1 - k / 16
            for j in range(3):
                y = 2.76 + 0.15 * j + (0.07 if k % 2 else 0)
                if y < 3.14 and (k * 5 + j * 3) % 7 > (1 if k < 7 else 3):
                    tupfen(b, s, sx, z, y, 0.05 + 0.075 * q, 0.022 + 0.034 * q, 0.35 - 0.05 * k)
        for d in doors:  # rote Felder neben den Türen
            for k in range(5):
                z, q = d - D - 0.86 + 0.13 * k, 1 - k / 6
                for j in range(2):
                    tupfen(b, s, sx, z, 0.7 + 0.2 * j + (0.1 if k % 2 else 0), 0.012 + 0.034 * q, 0.02 + 0.055 * q, 0.1)
        return
    for k in range(17):  # Übergang vom weißen Bug ins Rot
        z, q = first - 1.06 - 0.19 * k, 1 - k / 18
        for j in range(5):
            y = 0.94 + 0.19 * j + (0.095 if k % 2 else 0)
            if frei(z) and y < 1.8 and (k < 5 or (k * 3 + j * 5) % 7 > 1 + k // 5):
                tupfen(b, s, sx, z, y, 0.012 + 0.055 * q, 0.02 + 0.078 * q, 0.15)
    for k in range(12):  # über den Fenstern
        z, q = zF - 0.75 - 0.24 * k, 1 - k / 13
        tupfen(b, s, sx, z, 3.0 + (0.04 if k % 2 else -0.01), 0.03 + 0.06 * q, 0.016 + 0.03 * q, 0.5)


def drehgestell(b, K, sx, bz):
    r, x = (0.3, 0.7175) if K is NF else (0.37, 0.7175)
    for az in (-0.9, 0.9):
        b.on(BLACK).tube([(sx * (x - 0.02), r, bz + az), (sx * (x + 0.1), r, bz + az)], r, seg=16)
        b.on(GREY).tube([(sx * (x + 0.1), r, bz + az), (sx * (x + 0.112), r, bz + az)], r * 0.62, seg=12)
        b.on(BLACK).tube([(0, r, bz + az), (sx * x, r, bz + az)], 0.07, seg=8)
    b.on(0x3a3f44).rbox((0.12, 0.16, 2.5), (sx * (x + 0.18), r + 0.06, bz), 0.03)
    for az in (-0.9, 0.9):
        b.on(0x3a3f44).rbox((0.14, 0.24, 0.28), (sx * (x + 0.19), r, bz + az), 0.012)
        if K is SB:
            b.on(DARK).tube([(sx * (x + 0.19), r + 0.1, bz + az * 0.72), (sx * (x + 0.19), r + 0.3, bz + az * 0.72)], 0.07, seg=8)
    b.on(0x3a3f44).rbox((0.5, 0.18, 0.5), (sx * 0.5, r + 0.1, bz), 0.02)


def cockpit(b, K, f, zF, hw, first):
    nf, ax = K is NF, hw - K.rF
    if nf:  # schwarzes Feld mit eng gesetzten Leuchten, tiefer heller Stoßfänger
        b.on(RUBBER).tube([f(ax * k / 5, 1.06, 0.002) for k in range(-7, 8)], 0.012, seg=5)
        b.panel(HELL, f, 0, 0.62, 1.5, 0.24, 0.06, 0.006, SEAM, 0.005)
        lampen, yL = ((0.62, 0.07), (0.79, 0.055)), 1.24
    else:  # runde Lampen paarweise im roten Band, Kupplung
        for sx in (-1, 1):
            b.patch(BLACK, f, (sx * 0.48, sx * 0.92, 1.01, 1.01, 1.23, 1.23), 0.008, 6, 2)
        b.on(DARK).tube([(0, 0.66, zF - 0.5), (0, 0.66, zF + 0.3)], 0.09, seg=10)
        b.on(DARK).rbox((0.34, 0.3, 0.16), (0, 0.66, zF + 0.34), 0.03)
        b.on(GREY).rbox((0.16, 0.12, 0.06), (0, 0.66, zF + 0.44), 0.02)
        lampen, yL = ((0.6, 0.085), (0.8, 0.085)), 1.12
        b.on(DARK).rbox((2.1, 0.16, 0.12), (0, 0.42, zF - 0.42), 0.03)  # Bahnräumer
    for sx in (-1, 1):
        for u, r in lampen:
            b.on(CHROME).ellipsoid(f(sx * u, yL, 0.008), (r + 0.014, r + 0.014, 0.016), 14, 4)
            b.on('lampe').ellipsoid(f(sx * u, yL, 0.018), (r, r, 0.02), 14, 4)
        b.on('amber').ellipsoid(f(sx * (0.93 if nf else 0.42), yL, 0.012), (0.035, 0.05, 0.03), 10, 4)
        z, y = first + 0.3, K.HI - 0.04  # Spiegelarm (Kamera beim Niederflurwagen)
        b.on(BLACK).tube([b.side(sx, z, y), (sx * (hw + 0.14), y + 0.05, z + 0.25), (sx * (hw + 0.17), y - 0.1, z + 0.32)], 0.02, seg=5)
        b.on(BLACK).rbox((0.08, 0.14 if nf else 0.4, 0.12 if nf else 0.2), (sx * (hw + 0.17), y - (0.12 if nf else 0.3), z + 0.34), 0.03)
    b.on('lampe').ellipsoid(f(0, K.T - 0.2, 0.0) if nf else (0, K.T + 0.06, zF - 1.3), (0.1, 0.045, 0.04), 10, 4)  # drittes Spitzenlicht
    wy = K.sill + 0.02  # Scheibenwischer
    b.on(BLACK).tube([f(0.12, wy, 0.012), f(0.42, wy + 0.5, 0.02)], 0.014, seg=4)
    b.on(BLACK).tube([f(0.2, wy + 0.1, 0.02), f(0.62, wy + 0.9, 0.02)], 0.011, seg=4)
    if not nf:
        b.on(BLACK).tube([f(-0.12, wy, 0.012), f(-0.42, wy + 0.5, 0.02)], 0.014, seg=4)
        b.on(BLACK).tube([f(-0.2, wy + 0.1, 0.02), f(-0.62, wy + 0.9, 0.02)], 0.011, seg=4)
    # Pult, Sitz, Rückwand mit Glastür
    d = 0.35 if nf else 0.0
    b.on(INNEN + 0x3a3f45).rbox((1.8, 0.22, 0.6), (0, K.sill - 0.16, zF - 0.62 - d), 0.05)
    b.on(INNEN + BLACK).rbox((0.6, 0.2, 0.06), (0.0, K.sill + 0.03, zF - 0.72 - d), 0.02, -0.5)
    sy = K.sill - 0.42
    b.on(INNEN + 0x2b2d33).rbox((0.48, 0.12, 0.46), (0, sy, zF - 1.3 - d), 0.04)
    b.on(INNEN + 0x2b2d33).rbox((0.46, 0.66, 0.1), (0, sy + 0.38, zF - 1.55 - d), 0.04, -0.1)
    b.on(INNEN + BLACK).tube([(0, K.FL, zF - 1.3 - d), (0, sy, zF - 1.3 - d)], 0.05, seg=8)
    x, top = hw - 0.08, K.HI + 0.16
    w = b.on(INNEN + 0xb9b6ac)
    for n in (1, -1):
        for x0, x1, y0, y1 in ((-x, x, K.FL, K.LO), (-x, -0.36, K.LO, top), (0.36, x, K.LO, top), (-0.36, 0.36, K.HI - 0.14, top)):
            z = first + 0.02 * n
            w.face([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], (0, 0, n))


def seats(K, L, doors, first, zR, nose):
    """Doppelsitze (Seite, z, Blickrichtung), dieselbe Rechnung wie `sitze` in src/bonn/bahnModel.ts."""
    out, z = [], zR + 0.75
    while z < (first if nose else L / 2) - 0.55:
        if all(abs(z - d) > K.DOOR + 0.52 for d in doors):
            for sx in (-1, 1):
                out.append((sx, round(z, 3), 1 if len(out) // 2 % 2 == 0 else -1))
        z += 0.86
    return out


def interior(b, K, L, doors, bogies, nose, first, zF, zR, hw):
    iw, fl, end, z0, top, D = hw - 0.05, K.FL + 0.01, first if nose else zF - 0.02, zR + 0.02, K.HI + 0.18, K.DOOR
    b.on(FLOOR).face([(-iw, fl, z0), (iw, fl, z0), (iw, fl, zF - 0.5 if nose else end), (-iw, fl, zF - 0.5 if nose else end)], (0, 1, 0))
    w = b.on(WALL)
    for sx in (-1, 1):
        a = z0
        for d in [*sorted(doors), None]:
            e = end if d is None else d - D
            w.face([(sx * iw, fl, a), (sx * iw, fl, e), (sx * iw, K.LO, e), (sx * iw, K.LO, a)], (-sx, 0, 0))
            a = d + D if d is not None else a
        w.face([(sx * (iw - 0.05), K.HI, z0), (sx * (iw - 0.05), K.HI, end), (sx * (iw - 0.34), top, end), (sx * (iw - 0.34), top, z0)], (-sx, -0.5, 0))
        b.on('head').face([(sx * 0.42, top - 0.008, z0 + 0.2), (sx * 0.52, top - 0.008, z0 + 0.2), (sx * 0.52, top - 0.008, end - 0.2), (sx * 0.42, top - 0.008, end - 0.2)], (0, -1, 0))
        b.on(POLE).tube([(sx * 0.46, top - 0.34, z0 + 0.2), (sx * 0.46, top - 0.34, end - 0.15)], 0.016, seg=5)
        for d in doors:  # Haltestangen und Windfang
            for e in (-1, 1):
                z = d + e * (D + 0.14)
                if z0 + 0.1 < z < end - 0.1:
                    b.on(POLE).tube([(sx * (iw - 0.4), fl, z), (sx * (iw - 0.4), top - 0.03, z)], 0.018, seg=6)
                    b.on(INNEN + 0x9fb2ba).rbox((0.4, 0.9, 0.02), (sx * (iw - 0.2), fl + 0.6, z), 0.006)
        if K is NF:
            for bz in bogies:  # Podeste über den Drehgestellen
                a, e = max(bz - 1.3, z0), min(bz + 1.3, end)
                for d in doors:
                    if a < d + D + 0.2 and e > d - D - 0.2:
                        a, e = (max(a, d + D + 0.2), e) if bz > d else (a, min(e, d - D - 0.2))
                if e - a > 0.5:
                    b.on(WALL).rbox((0.52, 0.3, e - a), (sx * (iw - 0.26), fl + 0.15, (a + e) / 2), 0.012)
    w.face([(-iw + 0.34, top, z0), (iw - 0.34, top, z0), (iw - 0.34, top, end), (-iw + 0.34, top, end)], (0, -1, 0))
    for sx, z, face in seats(K, L, doors, first, zR, nose):
        x, y = sx * (hw - 0.52), fl + 0.44
        for d in (-0.21, 0.21):
            b.on(CLOTH).rbox((0.4, 0.07, 0.42), (x + d, y, z), 0.025)
            b.on(CLOTH).rbox((0.4, 0.6, 0.06), (x + d, y + 0.32, z - face * 0.22), 0.025, -0.1 * face)
            b.on(CLOTH2).rbox((0.3, 0.14, 0.064), (x + d, y + 0.52, z - face * 0.24), 0.004, -0.1 * face)
        b.on(INNEN + 0x3a3f45).rbox((0.6, 0.4, 0.08), (x, fl + 0.2, z), 0.01)
        b.on(POLE).tube([(sx * (hw - 0.95), y + 0.3, z - face * 0.24), (sx * (hw - 0.97), y + 0.66, z - face * 0.27), (sx * (hw - 0.76), y + 0.68, z - face * 0.27)], 0.013, seg=5)


def roof(b, K, L, nose, panto):
    y, nf = K.T + 0.03, K is NF

    def kasten(z, l, h=0.24, w=1.3, c=0xd3d7da):
        b.on(c).rbox((w, h, l), (0, y + h / 2, z), 0.06)
        for k in range(int(l / 0.24)):
            for sx in (-1, 1):
                b.on(GREY).rbox((0.012, h * 0.5, 0.05), (sx * (w / 2 + 0.002), y + h / 2, z - l / 2 + 0.2 + k * 0.24), 0.004)
    if nose:
        kasten(-L * 0.28, 2.4)
        kasten(L * 0.14, 1.9, 0.2, 1.1, 0xa9aeb2)
        for k in (-0.5, 0.5):
            c = (0, y + 0.242, -L * 0.28 + k * 1.1)
            b.on(BLACK).tube([c, (0, y + 0.252, c[2])], 0.3, seg=18)
    if not panto:
        return
    z = (lambda q: q + (-0.6 if nose else 0.0))
    base, top, knee = y + 0.14, WIRE, (0, lerp(y + 0.14, WIRE, 0.46), z(0.95))
    if nose:
        base += 0.02
    for x in (-0.42, 0.42):
        b.on(GREY).tube([(x, base, z(-0.75)), (x, base, z(0.65))], 0.035, seg=6)
        for q in (-0.65, 0.55):
            b.on(0x6b3b2a).tube([(x, y - 0.02, z(q)), (x, base, z(q))], 0.05, seg=8)
    for q in (-0.6, 0.5):
        b.on(GREY).tube([(-0.42, base, z(q)), (0.42, base, z(q))], 0.03, seg=6)
    b.on(RED).tube([(0, base + 0.03, z(-0.55)), knee], 0.045, seg=8)
    b.on(GREY).tube([(0.1, base + 0.02, z(-0.3)), (0.06, knee[1] - 0.08, knee[2] - 0.05)], 0.016, seg=5)
    b.on(BLACK).ellipsoid(knee, (0.09, 0.06, 0.06), 10, 6)
    for sx in (-1, 1):
        b.on(RED).tube([(sx * 0.05, knee[1], knee[2]), (sx * 0.24, top - 0.14, z(-0.12))], 0.024, seg=6)
        b.on(BLACK).tube([(sx * 0.6, top - 0.02, z(-0.15)), (sx * 0.78, top - 0.06, z(-0.15)), (sx * 0.95, top - 0.3, z(-0.15))], 0.018, seg=5)
    b.on(GREY).tube([(-0.24, top - 0.14, z(-0.12)), (0.24, top - 0.14, z(-0.12))], 0.02, seg=6)
    for q in (-0.28, 0.0):
        b.on(BLACK).rbox((1.3, 0.035, 0.05), (0, top - 0.02, z(q)), 0.01)


def leaf(K):
    """Türflügel, Mitte bei z = 0, außen -x, y ab Schienenoberkante."""
    p, h, y0, y1 = Teile(), K.DOOR / 2, K.FL + 0.02, K.HI - 0.02
    fr = p.on(BLACK if K is NF else RED)
    for z in (-h + 0.035, h - 0.035):
        fr.rbox((0.045, y1 - y0, 0.07), (0, (y0 + y1) / 2, z), 0.012)
    unten = 0.18 if K is NF else 0.62
    for y, t in ((y0 + unten / 2, unten), (y1 - 0.05, 0.1)):
        fr.rbox((0.045, t, 2 * h - 0.13), (0, y, 0), 0.012)
    for x, o in ((-0.004, -1), (0.004, 1)):
        p.on('glass').face([(x, y0 + unten - 0.01, -h + 0.06), (x, y0 + unten - 0.01, h - 0.06), (x, y1 - 0.09, h - 0.06), (x, y1 - 0.09, -h + 0.06)], (o, 0, 0))
    for z in (-h, h):
        p.on(RUBBER).tube([(0, y0, z), (0, y1, z)], 0.016, seg=5)
    return {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': ''}, p.skins


def bellows(K, bogie):
    """Faltenbalg über dem Gelenk; beim Hochflurwagen sitzt darunter das gemeinsame Drehgestell."""
    p, n, W, lo, hi = Teile(), 9, K.W, K.FL - 0.08, K.HI + 0.34
    prof = lambda k: [(sx * (W / 2 - 0.13 - k) * a, lerp(lo, hi - k, v)) for sx, a, v in
                      ((-1, 0.94, 0), (-1, 1, 0.05), (-1, 1, 0.5), (-1, 1, 0.84), (-1, 0.93, 0.95), (-1, 0.8, 1), (1, 0.8, 1), (1, 0.93, 0.95), (1, 1, 0.84), (1, 1, 0.5), (1, 1, 0.05), (1, 0.94, 0))]
    span, m = K.joint + 0.16, (lo + hi) / 2
    rings = [[(x, y, -span / 2 + span * i / (2 * n)) for x, y in prof(0.075 if i % 2 else 0.0)] for i in range(2 * n + 1)]
    out = lambda q: (q[0], (q[1] - m) * 0.8, 0)
    p.on(0x2c3035).grid(rings, out)
    p.on(INNEN + 0x8a8d90).grid([[(x * 0.955, lerp(m, y, 0.97), z) for x, y, z in r] for r in rings], lambda q: tuple(-c for c in out(q)))
    p.on(FLOOR).rbox((1.8, 0.05, span), (0, K.FL - 0.02, 0), 0.01)
    p.on(DARK).tube([(0, K.FL - 0.2, 0), (0, K.FL - 0.06, 0)], 0.5, seg=16)
    if bogie:
        for sx in (-1, 1):
            drehgestell(p, K, sx, 0.0)
    return {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': ''}, p.skins


def teile():
    return {
        'Bonn-nf-kopf': section(NF, 10.6, True, (2.35, -2.9), (3.35, -0.3), False), 'Bonn-nf-mitte': section(NF, 5.4, False, (0.0,), (), True),
        'Bonn-sb-kopf': section(SB, 13.2, True, (2.3, -3.3), (3.4,), True), 'Bonn-nf-tuer': leaf(NF), 'Bonn-sb-tuer': leaf(SB),
        'Bonn-nf-balg': bellows(NF, False), 'Bonn-sb-balg': bellows(SB, True),
    }


MODELS = {'Bonn-nf-kopf': lambda: section(NF, 10.6, True, (2.35, -2.9), (3.35, -0.3), False)[1], 'Bonn-sb-kopf': lambda: section(SB, 13.2, True, (2.3, -3.3), (3.4,), True)[1]}


def main():
    sc = scene()
    models = {}
    for name, (meta, skins) in teile().items():
        objects = {}
        for mat, skin in skins.items():
            ob = objects[mat] = make(sc, f'{name}_{mat}', skin)
            if mat in (RED, HELL, ROOF, DARK, BLACK, 'glass') and not name.endswith(('tuer', 'balg')):
                thin(ob, 0.15)
        models[name] = (meta, objects)
    size = export(models, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'bonn', 'bahn.bin')))
    print('BAHN', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})


if __name__ == '__main__':
    main()
