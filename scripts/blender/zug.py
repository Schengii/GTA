"""Modelliert den Zug der S1 und der Ringbahn (End- und Mittelwagen, Türflügel) und schreibt src/trains/zug.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/zug.py
Maße folgen trains/train.ts: Endwagen 15 m, Mittelwagen 14 m, Breite 3 m, Türen beidseits bei z = ±3,9, y = 0 ist die Schienenoberkante.
Der Endwagen hat den Führerstand in +z (am anderen Zugende dreht ihn das Spiel). Materialien wie bei `strassenbahn.py`,
dazu 'stripe' = Linienfarbe.
"""
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import BLACK, CHROME, SEAM, TAU, TRIM, curve, export, lerp, make, scene  # noqa: E402
from karosserie import ALU, GREY, RUBBER, WHITE, YELLOW, Body, Teile, thin  # noqa: E402
from strassenbahn import CLOTH, CLOTH2, FLOOR, INNEN, POLE, WALL, wheelchair  # noqa: E402

LACK, ROOF, UNDER = 0xe6e8ec, 0xa9afb5, 0x2b2e33
W, BOT, FL, LO, HI, T = 3.0, 0.52, 1.0, 2.0, 2.95, 3.78
DOOR_Z, DOOR, WIRE = 3.9, 0.76, 5.17
META = {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 4000}  # 7,95 m Reichweite je Richtung


def car(L, cab):
    hw, end = W / 2, L / 2 - 0.15
    zF, zR = (L / 2 if cab else end), -end
    first, last, P = (zF - 2.75 if cab else zF - 0.3), zR + 0.3, 0.06
    front = (lambda y: curve([(BOT, -0.42), (0.75, -0.2), (1.05, -0.03), (1.35, 0.0), (1.75, -0.08), (LO, -0.2), (HI, -1.02), (3.32, -1.36), (3.5, -1.6), (3.66, -1.95), (T, -2.55)], y)) if cab else (lambda y: 0.0)
    inset = lambda y: curve([(BOT, 0.12), (0.95, 0.0), (LO, 0.0), (HI, 0.035), (3.32, 0.06), (3.46, 0.13), (3.62, 0.3), (T, 0.62)], y)
    doors = [-DOOR_Z, DOOR_Z]
    # Fenster zwischen den Türen und an den Enden
    mids = [-1.8, 0.0, 1.8] if not cab else [-1.8, 0.0, 1.8]
    panes = [(z - 0.82, z + 0.82) for z in mids] + [(zR + 0.45, -DOOR_Z - DOOR - 0.32)] + ([] if cab else [(DOOR_Z + DOOR + 0.32, zF - 0.45)])
    side_cab = (zF - 2.55, zF - 1.75)  # Seitenfenster des Führerstands
    in_pane = lambda z: any(a < z < b for a, b in panes)

    def cell(seg, y, z):
        if y < 0.95:
            return UNDER if y < 0.72 or seg not in 'FC' or not cab else 'stripe'
        if seg in 'FC' and cab:
            if y < 1.9:
                return 'stripe'
            if y < LO:
                return BLACK
            if y < HI:
                return 'glass' if seg == 'F' else BLACK
            return BLACK if y < 3.32 else ROOF
        if seg == 'R' or (seg == 'F' and not cab):
            return UNDER
        if y > 3.32:
            return ROOF
        if seg == 'S':
            if LO < y < HI:
                if in_pane(z) or (cab and side_cab[0] < z < side_cab[1]):
                    return 'glass'
                return BLACK if z < DOOR_Z + 1.2 or not cab else 'stripe'
            if cab and z > DOOR_Z + 1.02:
                return 'stripe'
        return 'stripe' if 1.3 < y < 1.62 else LACK

    ys = [BOT, 0.72, 0.84, 0.95, 1.05, 1.18, 1.3, 1.46, 1.62, 1.76, 1.9, LO, 2.3, 2.6, HI, 3.1, 3.32, 3.4, 3.5, 3.6, 3.7, T]
    zs = [first, last, *(d + e * DOOR for d in doors for e in (-1, 1)), *(q for p in panes for q in p), DOOR_Z + 1.02, DOOR_Z + 1.2, *(side_cab if cab else ())]
    b = Body(W, zF, zR, ys, [z for z in zs if z < zF - 0.05], front, inset, rF=0.62 if cab else 0.05, rR=0.05, bow=0.34 if cab else 0.0, piv=side_cab[1] if cab else None, crown=0.06, cell=cell, lean=0.2, yLean=1.9)
    b.roof = ROOF
    in_door = lambda z: any(abs(z - d) < DOOR for d in doors)
    b.gap = lambda sx, seg, y, z: (seg == 'S' and 0.95 < y < HI and in_door(z)) or (seg in ('R',) + (() if cab else ('F',)) and 0.95 < y < 3.32)
    b.build()
    for sx in (-1, 1):
        s = b.s(sx)
        for a, e in panes + ([side_cab] if cab else []):
            b.on(RUBBER).tube([s(z, y, 0.001) for z, y in ((a, LO), ((a + e) / 2, LO), (e, LO), (e, 2.5), (e, HI), ((a + e) / 2, HI), (a, HI), (a, 2.5), (a, LO))], 0.014, seg=4, caps=False)
            if e - a > 1.2:
                b.line(BLACK, s, [(a + 0.05, 2.68), (e - 0.05, 2.68)], 0.014, 0.0, 4)
        for d in doors:
            for e in (-1, 1):
                b.on(BLACK).tube([s(d + e * (DOOR + 0.02), 0.95, 0.0), s(d + e * (DOOR + 0.02), LO, 0.0), s(d + e * (DOOR + 0.02), HI, 0.0)], 0.026, seg=4)
            b.on(BLACK).rbox((0.05, 0.08, 2 * DOOR + 0.1), s(d, HI + 0.03, 0.004), 0.012)
            b.on(ALU).rbox((0.2, 0.05, 2 * DOOR), s(d, 0.93, 0.02), 0.01)
            b.on(YELLOW).rbox((0.03, 0.052, 2 * DOOR), s(d, 0.93, 0.125), 0.006)
            b.on(BLACK).rbox((0.02, 0.2, 0.12), s(d - 0.92, 1.76, 0.008), 0.01)
            b.on(0x3aa84a).ellipsoid(s(d - 0.92, 1.78, 0.02), (0.012, 0.035, 0.035), 8, 4)
            b.on(0xd9641c).rbox((0.03, 0.04, 0.2), s(d, HI + 0.12, 0.012), 0.006)
        b.panel(0x1f5fbf, s, DOOR_Z - 1.12, 1.12, 0.26, 0.26, 0.03, 0.006)
        wheelchair(b, s, DOOR_Z - 1.12, 1.12, sx)
        b.text(WHITE, s, 'S-BAHN', -1.85 if sx > 0 else 1.85, 1.46, 0.24, 0.007, -sx, 1.25)
        b.line(ALU, s, [(zR + 0.05, 3.33), (zF - (1.6 if cab else 0.05), 3.33)], 0.018, 0.004, 4)
        z = zR + 1.1
        while z < zF - 1.4:  # Schürzenklappen
            b.line(SEAM, s, [(z, 0.56), (z, 0.93)], 0.006)
            for k in range(3):
                if round(z * 10) % 3 == 0:
                    b.on(BLACK).rbox((0.012, 0.025, 0.7), s(z + 0.6, 0.66 + 0.07 * k, 0.0), 0.004)
            z += 1.2
    under(b, L, cab, zF, zR)
    if cab:
        head(b, zF, hw, first)
    interior(b, L, cab, first, zF, zR, hw)
    roof(b, L, cab)
    if not cab:
        bellows(b, end, 1)
    bellows(b, -end, -1)
    return dict(META), b.skins


def under(b, L, cab, zF, zR):
    """Drehgestelle mit Rädern, Federn und Bremsscheiben, dazwischen Gerätekästen."""
    frame = 0x24272b
    for bz in (L * 0.33, -L * 0.33):
        b.on(UNDER).rbox((2.0, 0.22, 2.6), (0, 0.66, bz), 0.012)
        for sx in (-1, 1):
            b.on(frame).rbox((0.14, 0.2, 2.9), (sx * 1.06, 0.6, bz), 0.04)
            b.on(frame).rbox((0.16, 0.18, 0.9), (sx * 1.06, 0.46, bz), 0.04)
            for az in (-1.1, 1.1):
                b.on(0x3a3632).tube([(sx * 0.68, 0.46, bz + az), (sx * 0.82, 0.46, bz + az)], 0.46, seg=20)
                b.on(GREY).tube([(sx * 0.82, 0.46, bz + az), (sx * 0.835, 0.46, bz + az)], 0.36, seg=16)
                b.on(frame).tube([(sx * 0.835, 0.46, bz + az), (sx * 1.16, 0.46, bz + az)], 0.13, seg=10)
                b.on(YELLOW).tube([(sx * 1.16, 0.46, bz + az), (sx * 1.17, 0.46, bz + az)], 0.05, seg=8)
                for d in (-0.2, 0.2):
                    b.on(0x8a2a20).tube([(sx * 1.06, 0.5, bz + az + d), (sx * 1.06, 0.72, bz + az + d)], 0.07, seg=8)
            b.on(ALU).tube([(sx * 1.16, 0.52, bz - 0.3), (sx * 1.16, 0.8, bz + 0.28)], 0.035, seg=6)  # Schlingerdämpfer
    for z, w in ((0, 3.0), (-1.9, 0.5), (1.9, 0.5)):
        b.on(0x3a3e44).rbox((2.3, 0.4, w), (0, 0.5, z), 0.03)
    for k in range(5):
        for sx in (-1, 1):
            b.on(BLACK).rbox((0.012, 0.22, 0.34), (sx * 1.152, 0.5, -1.1 + k * 0.55), 0.004)


def head(b, zF, hw, first):
    f = b.f
    ax = hw - b.rF
    b.on(RUBBER).tube([f(ax * k / 5, LO - 0.02, 0.002) for k in range(-8, 9)], 0.016, seg=5)
    for sx in (-1, 1):
        # Leuchteneinheit: schwarzes Feld, zwei Linsen, Lichtleiste
        q = (sx * 0.5, sx * 1.36, 1.5, 1.56, 1.78, 1.86)
        b.patch(BLACK, f, q, 0.008, 12, 3)
        for u, r in ((0.66, 0.085), (0.9, 0.085)):
            y = 1.64 + (u - 0.5) * 0.06
            b.on(CHROME).ellipsoid(f(sx * u, y, 0.008), (r + 0.014, r + 0.014, 0.018), 14, 4)
            b.on('head').ellipsoid(f(sx * u, y, 0.02), (r, r, 0.024), 14, 4)
        b.patch('head', f, (sx * 0.52, sx * 1.33, 1.515, 1.57, 1.532, 1.587), 0.018, 10, 1)
        b.on(BLACK).tube([f(sx * 0.12, LO + 0.02, 0.014), f(sx * 0.5, LO + 0.62, 0.02)], 0.016, seg=4)
        b.on(BLACK).tube([f(sx * 0.28, LO + 0.52, 0.02), f(sx * 0.72, LO + 0.7, 0.02)], 0.012, seg=4)
        # Kamera statt Spiegel
        b.on(BLACK).tube([b.side(sx, zF - 2.65, 2.9), (sx * (hw + 0.1), 2.88, zF - 2.6)], 0.025, seg=5)
        b.on(BLACK).rbox((0.08, 0.1, 0.2), (sx * (hw + 0.1), 2.88, zF - 2.56), 0.02)
        b.on(0x23262a).tube([(sx * 0.34, 0.74, zF - 0.32), (sx * 0.4, 0.55, zF - 0.16), (sx * 0.36, 0.44, zF - 0.24)], 0.028, seg=5)
    b.on('head').ellipsoid(f(0, 3.42, 0.0), (0.1, 0.05, 0.05), 10, 4)
    # Emblem: grüner Kreis mit S
    b.panel(WHITE, f, 0, 1.55, 0.36, 0.36, 0.175, 0.01)
    b.panel(0x2a8a3e, f, 0, 1.55, 0.31, 0.31, 0.15, 0.015)
    b.text(WHITE, f, 'S', 0, 1.55, 0.3, 0.02, 1)
    b.line(SEAM, f, [(-ax - 0.4, 1.2), (ax + 0.4, 1.2)], 0.007)
    # Kupplung, Schienenräumer
    b.on(0x3a3e44).rbox((0.5, 0.34, 0.2), (0, 0.85, zF - 0.1), 0.05)
    b.on(0x2a2d31).tube([(0, 0.85, zF - 0.1), (0, 0.85, zF + 0.1)], 0.1, seg=10)
    b.on(0x4a4f55).rbox((0.36, 0.32, 0.16), (0, 0.85, zF + 0.14), 0.03)
    b.on(0x8a9096).ellipsoid((0.07, 0.85, zF + 0.22), (0.07, 0.07, 0.05), 10, 5)
    b.on(BLACK).ellipsoid((-0.08, 0.85, zF + 0.215), (0.06, 0.06, 0.02), 10, 4)
    b.on(0x33373c).rbox((2.1, 0.3, 0.1), (0, 0.34, zF - 0.5), 0.02, 0.2)
    b.on(YELLOW).rbox((2.12, 0.05, 0.11), (0, 0.47, zF - 0.47), 0.008, 0.2)
    # Führerstand: Pult, Monitore, Sitz, Rückwand mit Tür
    dark, mon = b.on(INNEN + 0x3a3f45), b.on(INNEN + 0x3f7fae)
    dark.rbox((2.3, 0.3, 0.7), (0, LO - 0.2, zF - 1.15), 0.05)
    for x in (-0.42, 0.0, 0.42):
        b.on(INNEN + BLACK).rbox((0.36, 0.24, 0.05), (x, LO + 0.06, zF - 1.3), 0.012, -0.5)
        mon.rbox((0.3, 0.18, 0.01), (x, LO + 0.072, zF - 1.327), 0.004, -0.5)
    seat = b.on(INNEN + 0x2b2d33)
    seat.rbox((0.52, 0.13, 0.5), (0, 1.53, zF - 1.95), 0.04)
    seat.rbox((0.5, 0.7, 0.11), (0, 1.93, zF - 2.22), 0.04, -0.1)
    b.on(INNEN + BLACK).tube([(0, FL, zF - 1.95), (0, 1.5, zF - 1.95)], 0.06, seg=8)
    x, w = hw - 0.07, b.on(INNEN + 0xc9c6bc)
    for n in (1, -1):
        for x0, x1, y0, y1 in ((-x, x, FL, LO), (-x, -0.36, LO, 3.34), (0.36, x, LO, 3.34), (-0.36, 0.36, 2.8, 3.34)):
            z = first + 0.02 * n
            w.face([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], (0, 0, n))


def seats(cab):
    """Doppelsitze einer Seite: (z, Blickrichtung), beidseits gleich. Dieselbe Liste steht als `CAR_SEATS` in trains/train.ts."""
    rows = [(-6.45, 1), (-5.2, -1), (-2.3, 1), (-1.0, -1), (-0.35, 1), (0.95, -1), (1.6, 1)]
    return rows if cab else rows + [(5.2, 1), (6.45, -1)]


def interior(b, L, cab, first, zF, zR, hw):
    iw, end, z0 = hw - 0.06, first if cab else zF - 0.02, zR + 0.02
    fe = zF - 0.75 if cab else end
    b.on(FLOOR).face([(-iw, FL, z0), (iw, FL, z0), (iw, FL, fe), (-iw, FL, fe)], (0, 1, 0))
    w, e0, e1 = b.on(WALL), DOOR_Z - DOOR, DOOR_Z + DOOR
    for sx in (-1, 1):
        for a, e in ((z0, -e1), (-e0, e0), (e1, end)):
            w.face([(sx * iw, FL, a), (sx * iw, FL, e), (sx * iw, LO, e), (sx * iw, LO, a)], (-sx, 0, 0))
        w.face([(sx * (iw - 0.03), HI, z0), (sx * (iw - 0.03), HI, end), (sx * (iw - 0.4), 3.4, end), (sx * (iw - 0.4), 3.4, z0)], (-sx, -0.5, 0))
        b.on(INNEN + 0xffffff).face([(sx * 0.55, 3.392, z0 + 0.2), (sx * 0.68, 3.392, z0 + 0.2), (sx * 0.68, 3.392, end - 0.2), (sx * 0.55, 3.392, end - 0.2)], (0, -1, 0))
        b.on(POLE).tube([(sx * 0.5, 3.0, z0 + 0.2), (sx * 0.5, 3.0, end - 0.15)], 0.018, seg=5)
        for d in (-DOOR_Z, DOOR_Z):
            for e in (-1, 1):
                z = d + e * (DOOR + 0.14)
                b.on(INNEN + 0x9fb2ba).rbox((0.5, 1.3, 0.025), (sx * (iw - 0.25), FL + 0.75, z), 0.006)
                b.on(POLE).tube([(sx * (iw - 0.52), FL, z), (sx * (iw - 0.52), 3.38, z)], 0.02, seg=6)
        for z, face in seats(cab):
            x, y = sx * (hw - 0.6), FL + 0.45
            b.on(CLOTH).rbox((0.92, 0.09, 0.45), (x, y, z), 0.03)
            b.on(CLOTH).rbox((0.92, 0.68, 0.075), (x, y + 0.36, z - face * 0.24), 0.03, -0.1 * face)
            b.on(CLOTH2).rbox((0.86, 0.17, 0.082), (x, y + 0.58, z - face * 0.262), 0.004, -0.1 * face)
            b.on(INNEN + BLACK).rbox((0.02, 0.5, 0.084), (x, y + 0.24, z - face * 0.228), 0.004, -0.1 * face)
            b.on(INNEN + BLACK).rbox((0.02, 0.092, 0.42), (x, y, z), 0.004)
            b.on(INNEN + 0x3a3f45).rbox((0.6, 0.36, 0.1), (sx * (hw - 0.42), FL + 0.22, z), 0.01)
            b.on(POLE).tube([(sx * (hw - 1.07), y + 0.35, z - face * 0.26), (sx * (hw - 1.09), y + 0.76, z - face * 0.3), (sx * (hw - 0.85), y + 0.78, z - face * 0.3)], 0.014, seg=5)
    w.face([(-iw + 0.4, 3.4, z0), (iw - 0.4, 3.4, z0), (iw - 0.4, 3.4, end), (-iw + 0.4, 3.4, end)], (0, -1, 0))
    for d in (-DOOR_Z, DOOR_Z):
        b.on(POLE).tube([(0, FL, d), (0, 3.38, d)], 0.02, seg=6)


def roof(b, L, cab):
    y = T + 0.04

    def ac(z, l=2.4):
        b.on(0xc3c8cd).rbox((1.7, 0.28, l), (0, y + 0.1, z), 0.08)
        for k in (-1, 0, 1):
            c = (0, y + 0.25, z + k * l * 0.3)
            b.on(BLACK).tube([(0, y + 0.23, c[2]), c], 0.29, seg=18)
            for j in range(4):
                g = j / 4 * math.pi
                b.on(GREY).tube([(0.27 * math.cos(g), y + 0.255, c[2] + 0.27 * math.sin(g)), (-0.27 * math.cos(g), y + 0.255, c[2] - 0.27 * math.sin(g))], 0.011, seg=4)
        for k in range(9):
            for sx in (-1, 1):
                b.on(GREY).rbox((0.012, 0.13, 0.08), (sx * 0.852, y + 0.1, z - l * 0.36 + k * l * 0.09), 0.004)
    ac(-L * 0.22)
    if not cab:
        ac(L * 0.22)
    for sx in (-1, 1):
        b.on(GREY).tube([(sx * 0.72, y - 0.01, -L / 2 + 0.4), (sx * 0.72, y - 0.01, L / 2 - (3.2 if cab else 0.4))], 0.022, seg=4)
    if not cab:
        return
    b.on(0x8f959b).rbox((1.3, 0.24, 1.5), (0, y + 0.08, 0.1), 0.03)
    for k in range(10):
        b.on(UNDER).rbox((1.1, 0.012, 0.06), (0, y + 0.206, -0.5 + k * 0.13), 0.004)
    # Einholm-Stromabnehmer (Schleifleiste am Fahrdraht)
    zc, base = L / 2 - 4.4, y + 0.16
    knee = (0, lerp(base, WIRE, 0.5), zc + 0.95)
    for x in (-0.48, 0.48):
        b.on(GREY).tube([(x, base, zc - 0.75), (x, base, zc + 0.65)], 0.035, seg=6)
        for z in (zc - 0.65, zc + 0.55):
            for k in range(3):
                b.on(0x6b3b2a).tube([(x, y - 0.01 + k * 0.045, z), (x, y + 0.012 + k * 0.045, z)], 0.07, seg=10)
            b.on(0x6b3b2a).tube([(x, y - 0.03, z), (x, base, z)], 0.04, seg=8)
    for z in (zc - 0.6, zc + 0.5):
        b.on(GREY).tube([(-0.48, base, z), (0.48, base, z)], 0.03, seg=6)
    b.on(ALU).tube([(0, base + 0.03, zc - 0.55), knee], 0.05, seg=8)
    b.on(BLACK).tube([(-0.1, base + 0.04, zc - 0.2), (-0.05, lerp(base, knee[1], 0.45), zc + 0.2)], 0.035, seg=8)
    b.on(BLACK).ellipsoid(knee, (0.1, 0.07, 0.07), 10, 6)
    for sx in (-1, 1):
        b.on(ALU).tube([(sx * 0.05, knee[1], knee[2]), (sx * 0.28, WIRE - 0.13, zc - 0.12)], 0.026, seg=6)
        b.on(BLACK).tube([(sx * 0.66, WIRE - 0.02, zc - 0.14), (sx * 0.86, WIRE - 0.06, zc - 0.14), (sx * 1.0, WIRE - 0.18, zc - 0.14), (sx * 1.05, WIRE - 0.32, zc - 0.14)], 0.02, seg=5)
        for z in (zc - 0.28, zc):
            b.on(GREY).tube([(sx * 0.28, WIRE - 0.13, zc - 0.12), (sx * 0.28, WIRE - 0.04, z)], 0.013, seg=4)
    b.on(GREY).tube([(-0.28, WIRE - 0.13, zc - 0.12), (0.28, WIRE - 0.13, zc - 0.12)], 0.022, seg=6)
    for z in (zc - 0.28, zc):
        b.on(BLACK).rbox((1.4, 0.035, 0.055), (0, WIRE - 0.018, z), 0.01)


def bellows(b, z, e):
    """Halber Faltenbalg bis zur Mitte der Lücke (0,45 m), innen heller, Kupplung darunter."""
    pr = lambda k: [(sx * (W / 2 - 0.12 - k) * a, lerp(0.95, 3.52 - k, v)) for sx, a, v in
                    ((-1, 1, 0), (-1, 1, 0.5), (-1, 1, 0.86), (-1, 0.92, 0.96), (-1, 0.78, 1), (1, 0.78, 1), (1, 0.92, 0.96), (1, 1, 0.86), (1, 1, 0.5), (1, 1, 0))]
    rings = [[(x, y, z + e * 0.45 * i / 8) for x, y in pr(0.08 if i % 2 else 0.0)] for i in range(9)]
    out = lambda q: (q[0], (q[1] - 2.1) * 0.8, 0)
    b.on(0x2c3035).grid(rings, out)
    b.on(INNEN + 0x8a8d90).grid([[(x * 0.95, lerp(2.1, y, 0.96), zz) for x, y, zz in r] for r in rings], lambda q: tuple(-c for c in out(q)))
    b.on(FLOOR).rbox((2.2, 0.05, 0.47), (0, FL - 0.03, z + e * 0.22), 0.01)
    b.on(BLACK).rbox((0.4, 0.24, 0.47), (0, 0.72, z + e * 0.22), 0.03)


def leaf():
    """Türflügel, Mitte bei z = 0, außen +x (beidseitig gleich): Rahmen in Linienfarbe, hohe Scheibe, Schließkante."""
    p, h, y0, y1 = Teile(), 0.37, 0.98, HI - 0.01
    fr = p.on('stripe')
    for z in (-h + 0.045, h - 0.045):
        fr.rbox((0.045, y1 - y0, 0.09), (0, (y0 + y1) / 2, z), 0.012)
    for y, t in ((y0 + 0.2, 0.4), (y1 - 0.06, 0.12)):
        fr.rbox((0.045, t, 2 * h - 0.17), (0, y, 0), 0.012)
    for o in (-1, 1):
        x = 0.005 * o
        p.on('glass').face([(x, y0 + 0.39, -h + 0.08), (x, y0 + 0.39, h - 0.08), (x, y1 - 0.11, h - 0.08), (x, y1 - 0.11, -h + 0.08)], (o, 0, 0))
        p.on(WHITE).rbox((0.004, 0.09, 0.3), (0.0235 * o, y0 + 0.24, 0), 0.002)
        p.on(YELLOW).rbox((0.004, y1 - y0, 0.022), (0.0235 * o, (y0 + y1) / 2, h - 0.014), 0.0015)
        p.on(YELLOW).rbox((0.004, y1 - y0, 0.022), (0.0235 * o, (y0 + y1) / 2, -h + 0.014), 0.0015)
    return dict(META), p.skins


def main():
    sc = scene()
    models = {}
    for name, (meta, skins) in {'Zug-ende': car(15, True), 'Zug-mitte': car(14, False), 'Zug-tuer': leaf()}.items():
        objects = {}
        for mat, skin in skins.items():
            ob = objects[mat] = make(sc, f'{name}_{mat}', skin)
            if mat in ('stripe', LACK, ROOF, UNDER, 'glass') and name != 'Zug-tuer':
                thin(ob, 0.15)
        models[name] = (meta, objects)
    size = export(models, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'trains', 'zug.bin')))
    print('ZUG', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})


if __name__ == '__main__':
    main()
