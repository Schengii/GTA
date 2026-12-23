"""Modelliert die Straßenbahn (Kopf-, Mittel- und Heckteil, Türflügel, Faltenbalg) und schreibt src/trains/tram.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/strassenbahn.py
Maße folgen world/tramRoute.ts (Wagenteile 9,5 / 6,5 / 9,5 m, Breite 2,3 m, Tür rechts in der Mitte) und trains/tram.ts.
Materialien: Farbzahl = außen, Farbzahl + INNEN = Innenraum (nachts beleuchtet), 'glass' = Scheiben, 'head' = leuchtend weiß,
'tail' = leuchtend rot, 'amber' = leuchtend gelb. Fahrgäste und Zielanzeigen setzt das Spiel.
"""
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import BLACK, CHROME, SEAM, TAU, TRIM, curve, export, lerp, make, scene  # noqa: E402
from karosserie import ALU, GREY, RUBBER, WHITE, YELLOW, Body, Teile, thin  # noqa: E402

RED, CREAM, ROOF, DARK = 0xc41e2c, 0xf3f1ea, 0xcfd3d7, 0x24282e
INNEN = 1 << 24
FLOOR, WALL, CLOTH, CLOTH2, POLE = (INNEN + c for c in (0x565c63, 0xd9d6cc, 0x2c4f86, 0x3c65a4, 0xe0b62a))
W, BOT, LO, HI, T = 2.3, 0.3, 1.3, 2.36, 2.88
DOOR = 0.66  # halbe Breite der Türöffnung
WIRE = 5.63  # Schleifleiste (WIRE_Y + 0,03)


def section(L, cab, panto):
    """Wagenteil entlang z; cab = Führerstand in +z. Das Heckteil dreht das Spiel um 180°, seine Tür liegt darum links (+x)."""
    hw, zF, zR = W / 2, L / 2, -L / 2
    ds = 1 if cab == 'heck' else -1  # Türseite
    nose = bool(cab)
    first, last, P = (zF - 1.75 if nose else zF - 0.32), zR + 0.32, 0.045
    front = (lambda y: curve([(BOT, -0.2), (0.45, -0.06), (0.62, 0.0), (0.95, -0.02), (LO - 0.12, -0.1), (HI, -0.62), (2.6, -0.8), (2.74, -0.95), (2.83, -1.15), (T, -1.45)], y)) if nose else (lambda y: 0.0)
    inset = lambda y: curve([(BOT, 0.09), (0.46, 0.02), (0.7, 0.0), (LO, 0.0), (HI, 0.03), (2.6, 0.05), (2.7, 0.1), (2.8, 0.21), (T, 0.36)], y)
    n = max(2, round((first - last) / 1.5))
    posts = [z for z in (lerp(last, first, k / n) for k in range(1, n)) if abs(z) > DOOR + 0.2]
    ledge = HI - 0.02

    def cell(seg, y, z):
        if y < 0.46:
            return DARK
        if seg in 'FC' and nose:
            if LO - 0.12 < y < ledge:
                return 'glass' if seg == 'F' or y > LO else BLACK
            if ledge <= y < 2.62:
                return BLACK
        if seg == 'S' and LO < y < HI:
            if nose and z > first:
                return 'glass' if first + 0.1 < z < zF - 0.95 else BLACK
            return BLACK if z < last or any(abs(z - q) < P for q in posts) else 'glass'
        if seg == 'D' and LO < y < HI:
            return BLACK
        if seg == 'R':
            return None if 0.46 < y < 2.62 else DARK
        if y > 2.62:
            return ROOF
        return CREAM if y > HI else RED if y < 1.2 else CREAM

    ys = [BOT, 0.38, 0.46, 0.54, 0.62, 0.7, 0.8, 0.88, 0.96, 1.04, LO - 0.12, 1.2, LO, 1.6, 1.95, ledge, HI, 2.5, 2.6, 2.62, 2.7, 2.76, 2.83, T]
    zs = [first, last, -DOOR, DOOR, *(q + d for q in posts for d in (-P, P))]
    if nose:
        zs += [first + 0.1, zF - 0.95]
    b = Body(W, zF, zR, ys, zs, front, inset, rF=0.42 if nose else 0.05, rR=0.05, bow=0.22 if nose else 0.0, piv=first, crown=0.05, cell=cell, lean=0.1, yLean=LO - 0.12)
    b.roof = ROOF
    b.gap = lambda sx, seg, y, z: (seg == 'S' and sx == ds and 0.46 < y < HI and abs(z) < DOOR) or (seg == 'F' and not nose and 0.46 < y < 2.62)
    b.build()
    f = b.f
    for sx in (-1, 1):
        s = b.s(sx)
        runs = [(last, first)] if sx != ds else [(last, -DOOR - 0.03), (DOOR + 0.03, first)]
        for z0, z1 in runs:
            for y in (LO, HI):
                b.on(RUBBER).tube([s(z0, y, 0.0), s((z0 + z1) / 2, y, 0.0), s(z1, y, 0.0)], 0.013, seg=4)
            b.patch(ALU, s, (z0 - 0.2, z1, 1.185, 1.185, 1.21, 1.21), 0.004, 1, 1)
        bounds = [last, *posts, first]
        for z0, z1 in zip(bounds, bounds[1:]):
            if z1 - z0 < 1.9 and not (sx == ds and z0 < DOOR and z1 > -DOOR):
                b.line(BLACK, s, [(z0 + 0.06, 2.12), (z1 - 0.06, 2.12)], 0.012, 0.0, 4)
        z = last + 0.1
        while z < zF - (1.6 if nose else 0.5):  # Schürzenfugen und Klappen
            if not (sx == ds and abs(z) < DOOR + 0.05):
                b.line(SEAM, s, [(z, 0.47), (z, 1.17)], 0.005)
            z += 1.45
        b.line(ALU, s, [(zR + 0.05, 2.64), (zF - (1.3 if nose else 0.05), 2.64)], 0.014, 0.004, 4)  # Regenrinne
        if sx == ds:  # Türrahmen, Trittkante, Taster, Rollstuhlzeichen
            for e in (-1, 1):
                b.on(BLACK).tube([s(e * (DOOR + 0.02), 0.46, 0.0), s(e * (DOOR + 0.02), 1.3, 0.0), s(e * (DOOR + 0.02), HI, 0.0)], 0.024, seg=4)
            b.on(BLACK).rbox((0.05, 0.07, 2 * DOOR + 0.1), s(0, HI + 0.02, 0.005), 0.012)
            b.on(YELLOW).rbox((0.09, 0.03, 2 * DOOR), s(0, 0.45, 0.0), 0.008)
            b.on(BLACK).rbox((0.02, 0.15, 0.1), s(0.86, 1.08, 0.008), 0.01)
            b.on(0x38c060).ellipsoid(s(0.86, 1.09, 0.02), (0.012, 0.03, 0.03), 8, 4)
            b.panel(0x1f5fbf, s, -0.98, 0.93, 0.26, 0.26, 0.03, 0.006)
            wheelchair(b, s, -0.98, 0.93, ds)
        b.text(RED, s, 'STADTVERKEHR', -1.9 if cab != 'mitte' else 2.0, 2.49, 0.13, 0.006, -sx, 1.35) if L > 7 else None
        for bz in (L / 2 - 1.8, -L / 2 + 1.8):  # Drehgestelle hinter der Schürze
            for az in (-0.85, 0.85):
                x0, x1 = sx * 0.62, sx * 0.76
                r = 0.23 if abs(bz + az) < DOOR + 0.4 else 0.33  # am Einstieg unter dem Boden bleiben
                b.on(BLACK).tube([(x0, r + 0.01, bz + az), (x1, r + 0.01, bz + az)], r, seg=16)
                b.on(GREY).tube([(x1, r + 0.01, bz + az), (x1 + sx * 0.012, r + 0.01, bz + az)], r * 0.6, seg=12)
            b.on(0x30343a).rbox((0.1, 0.16, 2.2), (sx * 0.86, 0.34, bz), 0.03)
            for az in (-0.85, 0.85):
                b.on(0x30343a).rbox((0.12, 0.2, 0.26), (sx * 0.87, 0.34, bz + az), 0.012)
    if nose:
        cockpit(b, f, cab, zF, hw, first)
    interior(b, L, ds, cab, first, zF, zR, hw)
    roof(b, L, cab, panto)
    return {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': ''}, b.skins


def wheelchair(b, s, z, y, flip):
    """Piktogramm: Rad, Rücken, Beine, Kopf."""
    p = lambda u, v: s(z - flip * u, y + v, 0.012)
    b.on(WHITE).tube([p(-0.015 + 0.055 * math.cos(k / 10 * TAU), -0.045 + 0.055 * math.sin(k / 10 * TAU)) for k in range(11)], 0.007, seg=3, caps=False)
    b.on(WHITE).tube([p(-0.02, 0.055), p(-0.015, -0.01), p(0.045, -0.015), p(0.07, -0.085)], 0.009, seg=3)
    b.on(WHITE).ellipsoid(p(-0.02, 0.083), (0.006, 0.016, 0.016), 7, 4)


def cockpit(b, f, cab, zF, hw, first):
    """Front: Scheinwerferband, Zielanzeigenrahmen, Wischer, Spiegel, Kupplungsklappe; dahinter der Fahrerplatz."""
    lamp = 'head' if cab == 'kopf' else 'tail'
    ax = hw - b.rF
    b.on(RUBBER).tube([f(ax * k / 5, LO - 0.12, 0.002) for k in range(-7, 8)], 0.014, seg=5)
    b.patch(BLACK, f, (-hw * 0.93, hw * 0.93, 0.74, 0.74, 0.98, 0.98), 0.006, 18, 2)  # Leuchtenband
    b.patch(ALU, f, (-hw * 0.5, hw * 0.5, 1.02, 1.02, 1.04, 1.04), 0.008, 8, 1)
    b.panel(RED, f, 0, 0.86, 0.3, 0.17, 0.05, 0.012)
    b.text(WHITE, f, '4', 0, 0.86, 0.16, 0.018, 1)
    b.panel(DARK, f, 0, 0.55, 1.15, 0.15, 0.04, 0.008, SEAM, 0.006)
    b.on(BLACK).tube([f(-0.1, LO - 0.1, 0.014), f(-0.4, LO + 0.42, 0.02)], 0.014, seg=4)
    b.on(BLACK).tube([f(-0.62, LO + 0.1, 0.02), f(-0.18, LO + 0.8, 0.02)], 0.011, seg=4)
    for sx in (-1, 1):
        for k, (u, r) in enumerate(((0.52, 0.075), (0.7, 0.06))):
            b.on(CHROME).ellipsoid(f(sx * u, 0.86, 0.006), (r + 0.012, r + 0.012, 0.014), 14, 4)
            b.on(lamp).ellipsoid(f(sx * u, 0.86, 0.014), (r, r, 0.02), 14, 4)
        b.on('amber').ellipsoid(f(sx * 0.88, 0.86, 0.012), (0.045, 0.045, 0.03), 10, 4)
        b.patch(lamp, f, (sx * 0.42, sx * 0.98, 0.765, 0.765, 0.782, 0.782), 0.014, 8, 1)  # Tagfahrlicht
        b.on(BLACK).tube([b.side(sx, first + 0.2, 2.3), (sx * (hw + 0.14), 2.34, first + 0.42), (sx * (hw + 0.2), 2.2, first + 0.5)], 0.02, seg=5)
        b.on(BLACK).rbox((0.09, 0.36, 0.2), (sx * (hw + 0.2), 2.02, first + 0.52), 0.035)
        b.on(CHROME).rbox((0.066, 0.3, 0.01), (sx * (hw + 0.2), 2.02, first + 0.418), 0.004)
    b.on(lamp).ellipsoid(f(0, 2.68, 0.0), (0.09, 0.035, 0.03), 10, 4)  # drittes Spitzenlicht
    # Pult, Sitz, Trennwand mit Glastür
    b.on(INNEN + 0x3a3f45).rbox((1.7, 0.2, 0.5), (0, LO - 0.14, zF - 0.62), 0.05)
    b.on(INNEN + BLACK).rbox((0.6, 0.2, 0.06), (0.0, LO + 0.05, zF - 0.72), 0.02, -0.5)
    for x in (-0.4, 0.4):
        b.on(INNEN + BLACK).tube([(x, LO - 0.05, zF - 0.78), (x, LO + 0.06, zF - 0.8)], 0.02, seg=6)
    b.on(INNEN + 0x2b2d33).rbox((0.48, 0.12, 0.46), (0, 1.02, zF - 1.32), 0.04)
    b.on(INNEN + 0x2b2d33).rbox((0.46, 0.66, 0.1), (0, 1.4, zF - 1.57), 0.04, -0.1)
    b.on(INNEN + BLACK).tube([(0, 0.5, zF - 1.32), (0, 0.98, zF - 1.32)], 0.05, seg=8)
    x = hw - 0.08
    w = b.on(INNEN + 0xb9b6ac)
    for n in (1, -1):
        for x0, x1, y0, y1 in ((-x, x, 0.48, LO), (-x, -0.32, LO, 2.62), (0.32, x, LO, 2.62), (-0.32, 0.32, 2.2, 2.62)):
            z = first + 0.02 * n
            w.face([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], (0, 0, n))


def interior(b, L, ds, cab, first, zF, zR, hw):
    iw, fl, end = hw - 0.05, 0.48, first if cab else zF - 0.02
    z0 = zR + 0.02
    b.on(FLOOR).face([(-iw, fl, z0), (iw, fl, z0), (iw, fl, zF - 0.3 if cab else end), (-iw, fl, zF - 0.3 if cab else end)], (0, 1, 0))
    w = b.on(WALL)
    for sx in (-1, 1):
        for a, e in [(z0, end)] if sx != ds else [(z0, -DOOR), (DOOR, end)]:
            w.face([(sx * iw, fl, a), (sx * iw, fl, e), (sx * iw, LO, e), (sx * iw, LO, a)], (-sx, 0, 0))
        w.face([(sx * (iw - 0.03), HI, z0), (sx * (iw - 0.03), HI, end), (sx * (iw - 0.32), 2.66, end), (sx * (iw - 0.32), 2.66, z0)], (-sx, -0.5, 0))
        b.on('head').face([(sx * 0.42, 2.652, z0 + 0.2), (sx * 0.5, 2.652, z0 + 0.2), (sx * 0.5, 2.652, end - 0.2), (sx * 0.42, 2.652, end - 0.2)], (0, -1, 0))  # Lichtband
        for bz in (L / 2 - 1.8, -L / 2 + 1.8):  # Podeste über den Drehgestellen
            a, e = max(bz - 1.2, DOOR + 0.16 if bz > 0 else z0), min(bz + 1.2, -DOOR - 0.16 if bz < 0 else end)
            if e - a > 0.5:
                b.on(WALL).rbox((0.5, 0.26, e - a), (sx * (iw - 0.25), fl + 0.13, (a + e) / 2), 0.012)
        b.on(POLE).tube([(sx * 0.42, 2.3, z0 + 0.2), (sx * 0.42, 2.3, end - 0.15)], 0.016, seg=5)
    w.face([(-iw + 0.32, 2.66, z0), (iw - 0.32, 2.66, z0), (iw - 0.32, 2.66, end), (-iw + 0.32, 2.66, end)], (0, -1, 0))
    for e in (-1, 1):  # Haltestangen am Einstieg
        z = e * (DOOR + 0.12)
        b.on(POLE).tube([(ds * (iw - 0.34), fl, z), (ds * (iw - 0.34), 2.62, z)], 0.018, seg=6)
        b.on(INNEN + 0x9fb2ba).rbox((0.4, 0.9, 0.02), (ds * (iw - 0.2), 1.05, z), 0.006)
        b.on(POLE).tube([(-ds * 0.42, fl, z * 0.2 + e * 0.9), (-ds * 0.42, 2.62, z * 0.2 + e * 0.9)], 0.018, seg=6)
    for sx, z, face in seats(L, ds, first, zR, bool(cab)):
        x, y = sx * (hw - 0.5), 0.94
        for d in (-0.21, 0.21):
            b.on(CLOTH).rbox((0.4, 0.07, 0.42), (x + d, y, z), 0.025)
            b.on(CLOTH).rbox((0.4, 0.62, 0.06), (x + d, y + 0.33, z - face * 0.22), 0.025, -0.1 * face)
            b.on(CLOTH2).rbox((0.3, 0.16, 0.064), (x + d, y + 0.52, z - face * 0.24), 0.004, -0.1 * face)
        b.on(INNEN + 0x3a3f45).rbox((0.6, 0.36, 0.08), (x, 0.72, z), 0.01)
        b.on(POLE).tube([(sx * (hw - 0.92), y + 0.3, z - face * 0.24), (sx * (hw - 0.94), y + 0.68, z - face * 0.27), (sx * (hw - 0.74), y + 0.7, z - face * 0.27)], 0.013, seg=5)


def seats(L, ds, first, zR, cab):
    """Doppelsitze: (Seite, z, Blickrichtung). Dieselbe Liste steht als `tramSeats` in trains/tram.ts."""
    out = []
    for sx in (-1, 1):
        for z, face in ((-3.9, 1), (-3.05, 1), (-2.2, 1), (1.45, 1), (2.3, 1)) if cab else ((-2.55, 1), (-1.6, 1), (1.6, -1), (2.55, -1)):
            if not (sx == ds and abs(z) < 1.05):
                out.append((sx, z, face))
        if cab and sx != ds:
            out.append((sx, -0.2, 1))
    return out


def roof(b, L, cab, panto):
    y = T + 0.03

    def ac(z, l=1.9):
        b.on(0xe3e6e8).rbox((1.3, 0.26, l), (0, y + 0.13, z), 0.07)
        for k in (-1, 1):
            c = (0, y + 0.262, z + k * l * 0.25)
            b.on(BLACK).tube([c, (0, y + 0.272, c[2])], 0.27, seg=18)
            for j in range(4):
                g = j / 4 * math.pi
                b.on(GREY).tube([(0.25 * math.cos(g), y + 0.28, c[2] + 0.25 * math.sin(g)), (-0.25 * math.cos(g), y + 0.28, c[2] - 0.25 * math.sin(g))], 0.01, seg=4)
        for k in range(8):
            for sx in (-1, 1):
                b.on(GREY).rbox((0.012, 0.13, 0.05), (sx * 0.652, y + 0.12, z - l * 0.36 + k * l * 0.1), 0.004)
    if cab:
        ac(-L * 0.24)
        b.on(0x8f959b).rbox((1.05, 0.2, 1.3), (0, y + 0.1, L * 0.08), 0.03)
        for k in range(9):
            b.on(DARK).rbox((0.9, 0.012, 0.05), (0, y + 0.205, L * 0.08 - 0.5 + k * 0.125), 0.004)
        b.on(BLACK).tube([(0.4, y, L * 0.22), (0.4, y + 0.28, L * 0.22 - 0.1)], 0.01, seg=4)
    for sx in (-1, 1):  # Dachblende
        l0, l1 = -L / 2 + 0.25, L / 2 - (2.0 if cab else 0.25)
        b.on(CREAM).rbox((0.03, 0.3, l1 - l0), (sx * 0.88, y + 0.09, (l0 + l1) / 2), 0.012)
        b.on(RED).rbox((0.036, 0.05, l1 - l0), (sx * 0.88, y + 0.2, (l0 + l1) / 2), 0.004)
    if not panto:
        return
    # Einholm-Stromabnehmer
    base, top, knee = y + 0.14, WIRE, (0, lerp(y + 0.14, WIRE, 0.48), 0.95)
    for x in (-0.42, 0.42):
        b.on(GREY).tube([(x, base, -0.75), (x, base, 0.65)], 0.035, seg=6)
        for z in (-0.65, 0.55):
            for k in range(3):
                b.on(0x6b3b2a).tube([(x, y + 0.01 + k * 0.036, z), (x, y + 0.03 + k * 0.036, z)], 0.06, seg=10)
            b.on(0x6b3b2a).tube([(x, y, z), (x, base, z)], 0.035, seg=8)
    for z in (-0.6, 0.5):
        b.on(GREY).tube([(-0.42, base, z), (0.42, base, z)], 0.03, seg=6)
    b.on(ALU).tube([(0, base + 0.03, -0.55), knee], 0.045, seg=8)
    b.on(GREY).tube([(0.1, base + 0.02, -0.3), (0.06, knee[1] - 0.08, knee[2] - 0.05)], 0.016, seg=5)
    b.on(BLACK).tube([(-0.09, base + 0.04, -0.2), (-0.05, lerp(base, knee[1], 0.45), 0.2)], 0.035, seg=8)
    b.on(BLACK).ellipsoid(knee, (0.09, 0.06, 0.06), 10, 6)
    for sx in (-1, 1):
        b.on(ALU).tube([(sx * 0.05, knee[1], knee[2]), (sx * 0.24, top - 0.14, -0.12)], 0.024, seg=6)
        b.on(BLACK).tube([(sx * 0.6, top - 0.02, -0.15), (sx * 0.78, top - 0.06, -0.15), (sx * 0.92, top - 0.18, -0.15), (sx * 0.97, top - 0.32, -0.15)], 0.018, seg=5)
    b.on(GREY).tube([(-0.24, top - 0.14, -0.12), (0.24, top - 0.14, -0.12)], 0.02, seg=6)
    for z in (-0.28, 0.0):
        b.on(BLACK).rbox((1.3, 0.035, 0.05), (0, top - 0.02, z), 0.01)
        for sx in (-1, 1):
            b.on(GREY).tube([(sx * 0.24, top - 0.14, -0.12), (sx * 0.24, top - 0.04, z)], 0.012, seg=4)
    b.on(RED).tube([(0, y + 0.02, -0.9), (0.2, y + 0.05, -1.3), (0.5, y + 0.03, -1.6)], 0.025, seg=6)  # Hochspannungskabel


def leaf():
    """Türflügel, Mitte bei z = 0, außen -x: Rahmen, Scheibe bis unten, Gummi, Griffstange innen."""
    p, h, y0, y1 = Teile(), 0.31, 0.5, HI - 0.02
    fr = p.on(RED)
    for z in (-h + 0.035, h - 0.035):
        fr.rbox((0.045, y1 - y0, 0.07), (0, (y0 + y1) / 2, z), 0.012)
    for y, t in ((y0 + 0.09, 0.18), (y1 - 0.05, 0.1), (1.02, 0.05)):
        fr.rbox((0.045, t, 2 * h - 0.13), (0, y, 0), 0.012)
    for x, o in ((-0.004, -1), (0.004, 1)):
        p.on('glass').face([(x, y0 + 0.17, -h + 0.06), (x, y0 + 0.17, h - 0.06), (x, y1 - 0.09, h - 0.06), (x, y1 - 0.09, -h + 0.06)], (o, 0, 0))
    for z in (-h, h):
        p.on(RUBBER).tube([(0, y0, z), (0, y1, z)], 0.018, seg=5)
    p.on(POLE).tube([(0.03, 0.95, h - 0.1), (0.075, 1.0, h - 0.1), (0.075, 1.5, h - 0.1), (0.03, 1.55, h - 0.1)], 0.013, seg=5)
    return {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': ''}, p.skins


def bellows(gap=0.7):
    """Faltenbalg über dem Gelenk: Bögen aus Gummigewebe, innen heller, dazu Drehteller und Boden."""
    p, n = Teile(), 9
    prof = lambda k: [(sx * (W / 2 - 0.13 - k) * a, lerp(0.4, 2.72 - k, v)) for sx, a, v in
                      ((-1, 0.94, 0), (-1, 1, 0.05), (-1, 1, 0.5), (-1, 1, 0.84), (-1, 0.93, 0.95), (-1, 0.8, 1), (1, 0.8, 1), (1, 0.93, 0.95), (1, 1, 0.84), (1, 1, 0.5), (1, 1, 0.05), (1, 0.94, 0))]
    span = gap + 0.16
    rings = []
    for i in range(2 * n + 1):
        z = -span / 2 + span * i / (2 * n)
        rings.append([(x, y, z) for x, y in prof(0.075 if i % 2 else 0.0)])
    out = lambda q: (q[0], (q[1] - 1.5) * 0.8, 0)
    p.on(0x2c3035).grid(rings, out)
    p.on(INNEN + 0x8a8d90).grid([[(x * 0.955, lerp(1.5, y, 0.97), z) for x, y, z in r] for r in rings], lambda q: tuple(-c for c in out(q)))
    p.on(FLOOR).rbox((1.7, 0.05, span), (0, 0.46, 0), 0.01)
    p.on(DARK).tube([(0, 0.3, 0), (0, 0.42, 0)], 0.5, seg=16)
    return {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': ''}, p.skins


def main():
    sc = scene()
    models = {}
    for name, (meta, skins) in {'Tram-kopf': section(9.5, 'kopf', False), 'Tram-mitte': section(6.5, '', True), 'Tram-heck': section(9.5, 'heck', False),
                                'Tram-tuer': leaf(), 'Tram-balg': bellows()}.items():
        objects = {}
        for mat, skin in skins.items():
            ob = objects[mat] = make(sc, f'{name}_{mat}', skin)
            if mat in (RED, CREAM, ROOF, DARK, 'glass') and name not in ('Tram-tuer', 'Tram-balg'):
                thin(ob, 0.15)  # nur Ebenes: sonst taucht die Haut durch aufgesetzte Teile
        models[name] = (meta, objects)
    size = export(models, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'trains', 'tram.bin')))
    print('TRAM', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})


if __name__ == '__main__':
    main()
