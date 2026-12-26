"""Stadtbus der Bonner Linien: zwölf Meter, Niederflur, zwei Doppeltüren, rot-weiß mit Tupfenmuster. Schreibt src/bonn/stadtbus.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_busse.py
Vorlage: Fotos Bonner Linienbusse vom September 2026 (docs/BONN-VORLAGEN.md); Marken- und Betreiberzeichen fehlen absichtlich.
Maße wie im Spiel: Meter, y nach oben, Fahrtrichtung +z, links = +x. Türen, Achsen und Fensterband folgen `busShape` (vehicles/heavyBody.ts),
Zielanzeigen, Türflügel, Räder und Fahrgäste setzt das Spiel.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import BLACK, CHROME, LINING, SEAM, SEAT, TAU, TRIM, curve, export, lerp, make, scene  # noqa: E402
from busse import CLOTH, FLOOR, WALL, seats, tail  # noqa: E402
from karosserie import GREY, RUBBER, WHITE, YELLOW, Body, headlight, thin  # noqa: E402

L, W, T = 12.0, 2.55, 2.92
BOT, SILL, LO, HI, LED = 0.3, 0.98, 1.12, 2.34, 2.4  # Schürze, Unterkante Frontscheibe, Fensterband, Unterkante Zielanzeige
DOORS, AXLES = [(4.92, 1.25), (-1.25, 1.25)], [3.28, -2.62]
ROT, BLAU, DACH = 0xb8121c, 0x1d4fa0, 0xd5d8da
FL = 0.38
# Weiße Felder der Seitenwand (z0, z1): um das Vorderrad, unter und über den hinteren Fenstern
VORN, HINTEN = (2.3, 4.3), (-5.6, -3.2)


def body():
    zF, zR, hw = L / 2 - 0.02, -L / 2 + 0.02, W / 2
    edges = sorted(e for z, w in DOORS for e in (z - w / 2, z + w / 2))
    first, last, P = edges[-1], zR + 0.4, 0.045
    n = round((first - last) / 1.45)
    posts = [z for z in (lerp(last, first, k / n) for k in range(1, n)) if not any(abs(z - dz) < dw / 2 + 0.14 for dz, dw in DOORS)]
    front = lambda y: curve([(BOT, -0.07), (0.4, -0.01), (0.58, 0.0), (SILL, -0.015), (LO, -0.03), (HI, -0.15), (T - 0.12, -0.2), (T - 0.06, -0.26), (T - 0.02, -0.38), (T, -0.58)], y)
    rear = lambda y: curve([(BOT, 0.04), (0.5, 0.0), (LO, 0.0), (HI, 0.03), (T - 0.1, 0.06), (T - 0.03, 0.12), (T, 0.24)], y)
    inset = lambda y: curve([(BOT, 0.03), (0.5, 0.0), (LO, 0.0), (HI, 0.03), (T - 0.12, 0.05), (T - 0.06, 0.085), (T - 0.02, 0.16), (T, 0.28)], y)
    in_door = lambda z: any(abs(z - dz) < dw / 2 for dz, dw in DOORS)
    innen = lambda z, f: f[0] < z < f[1]

    def cell(seg, y, z):
        if y < 0.36:
            return TRIM
        if seg in 'FC' and y < SILL:
            return 'paint' if y < 0.66 else WHITE
        if seg == 'F':
            return BLACK if y < SILL + 0.06 or y > HI else 'glass'
        if seg == 'S' and LO < y < HI:
            return BLACK if z < last or any(abs(z - q) < P for q in posts) or z > first else 'glass'
        if seg == 'S' and (innen(z, HINTEN) and y < T - 0.12 or innen(z, VORN) and y < LO):
            return WHITE
        return 'paint'

    ys = [BOT, 0.36, 0.42, 0.5, 0.58, 0.66, 0.8, SILL, SILL + 0.06, LO, lerp(LO, HI, 0.33), lerp(LO, HI, 0.67), HI, LED, 2.6, T - 0.12, T - 0.09, T - 0.06, T - 0.04, T - 0.02, T - 0.008, T]
    zs = [last, *edges, *VORN, *HINTEN, *(q + d for q in posts for d in (-P, P))]
    b = Body(W, zF, zR, ys, zs, front, inset, rear, AXLES, 0.56, 0.45, rF=0.17, rR=0.12, bow=0.07, piv=first, crown=0.04, cell=cell, lean=0.03, yLean=LO, flare=0.016)
    b.panes, b.roof = 'vorn', DACH
    b.gap = lambda sx, seg, y, z: seg == 'S' and sx < 0 and 0.36 < y < HI and in_door(z)
    b.build()
    b.last, b.first, b.posts, b.edges = last, first, posts, edges
    return b


def tupfen(b, s, sx, z, y, rz, ry, kipp=0.3, mat=WHITE):
    pts = []
    for k in range(12):
        g = k / 12 * TAU
        u, v = rz * math.cos(g), ry * math.sin(g)
        pts.append(s(z + u * math.cos(kipp) - v * math.sin(kipp), y + u * math.sin(kipp) + v * math.cos(kipp), 0.005))
    b.on(mat).face(pts, (sx, 0, 0))


def scheibe(b, s, sx, cz, cy, r, y0, y1):
    """Kreisfläche der Beklebung, an Fensterband und Schürze abgeschnitten."""
    rows = []
    for k in range(11):
        y = lerp(y0, y1, k / 10)
        w = math.sqrt(max(0.0, r * r - (y - cy) ** 2))
        rows.append([s(cz - w, y, 0.006), s(cz, y, 0.006), s(cz + w, y, 0.006)])
    b.on('paint').grid(rows, (sx, 0, 0))


def beklebung(b):
    for sx in (-1, 1):
        s = b.s(sx)
        free = lambda z, r: sx > 0 or not any(abs(z - dz) < dw / 2 + r + 0.03 for dz, dw in DOORS)
        for k in range(10):  # Tupfen laufen vom weißen Feld nach hinten aus
            z, q = VORN[0] - 0.06 - 0.17 * k, 1 - k / 10
            for j in range(4):
                y = 0.47 + 0.17 * j + (0.085 if k % 2 else 0)
                if y + 0.09 * q < LO - 0.02 and y > 0.4 and free(z, 0.05) and z - 0.05 > DOORS[1][0] + 0.75:
                    tupfen(b, s, sx, z, y, 0.012 + 0.052 * q, 0.016 + 0.07 * q)
        for k in range(14):  # über den vorderen Fenstern
            z, q = 5.5 - 0.17 * k, 1 - k / 14
            for j in range(3):
                y = 2.45 + 0.13 * j + (0.065 if k % 2 else 0)
                if y < T - 0.14:
                    tupfen(b, s, sx, z, y, 0.02 + 0.06 * q, 0.012 + 0.036 * q, 0.7)
        cz, cy, r = -4.6, 1.73, 1.2
        scheibe(b, s, sx, cz, cy, r, cy - r, LO)
        scheibe(b, s, sx, cz, cy, r, HI, T - 0.125)
        b.text(WHITE, s, 'STADTVERKEHR', cz, 0.93, 0.15, 0.011, -sx, 1.25)
        b.text(WHITE, s, 'BONN', cz, 0.77, 0.15, 0.011, -sx, 1.25)


def details(b):
    hw, f, r, zF, zR = b.hw, b.f, b.r, b.zF, b.zR
    a = lambda y: hw - b.inset(y) - b.rF
    # Front: Gummi, Wischer, Schriftzug, Piktogramme, Kühlschlitz
    b.on(RUBBER).tube([f(a(SILL) * k / 5, SILL, 0.002) for k in range(-5, 6)], 0.014, seg=5)
    b.on(RUBBER).tube([f(a(HI) * k / 5, HI, 0.002) for k in range(-5, 6)], 0.01, seg=4)
    b.text(ROT, f, 'STADTVERKEHR BONN', 0.02, 0.83, 0.105, 0.008, 1, 1.1)
    for u, v in ((0, 0), (1, 0), (0, 1), (1, 1)):
        b.panel(BLAU, f, -0.93 + 0.1 * u, 0.85 + 0.1 * v - 0.0, 0.09, 0.09, 0.012, 0.007)
        b.panel(WHITE, f, -0.93 + 0.1 * u, 0.85 + 0.1 * v, 0.045, 0.05, 0.02, 0.011)
    b.panel(BLACK, f, 0, 0.375, W * 0.5, 0.05, 0.02, 0.008)
    b.line(SEAM, f, [(-a(0.66) - 0.14, 0.66), (a(0.66) + 0.14, 0.66)], 0.005)
    b.line(SEAM, f, [(-0.62, 0.38), (-0.72, 0.66)], 0.005)
    b.line(SEAM, f, [(0.62, 0.38), (0.72, 0.66)], 0.005)
    for sx in (-1, 1):
        s = b.s(sx)
        b.on(BLACK).tube([f(sx * 0.1, SILL - 0.02, 0.012), f(sx * 0.32, SILL + 0.16, 0.02), f(sx * hw * 0.7, SILL + 0.24, 0.02)], 0.011, seg=4)
        b.on(BLACK).tube([f(sx * hw * 0.28, SILL + 0.13, 0.022), f(sx * hw * 0.76, SILL + 0.5, 0.02)], 0.009, seg=4)
        headlight(b, sx, (hw * 0.62, a(0.72) + b.rF * 1.1, 0.6, 0.64, 0.75, 0.88), size=(0.06, 0.055))
        b.panel(BLACK, f, sx * hw * 0.68, 0.48, 0.15, 0.075, 0.03, 0.008)
        b.on('head').ellipsoid(f(sx * hw * 0.68, 0.48, 0.012), (0.03, 0.03, 0.012), 10, 4)
        # Spiegel hängen als Ohren vor den Ecken
        x, zm = hw + 0.04, zF + 0.14
        with b.of('mirrorL' if sx > 0 else 'mirrorR'):
            b.on(BLACK).tube([b.wrap(sx * (hw - 0.2), HI + 0.12, 0.0), (sx * (hw + 0.02), HI + 0.16, zF + 0.1), (sx * x, HI + 0.08, zm), (sx * x, HI - 0.04, zm)], 0.05, seg=7)
            b.on(BLACK).rbox((0.23, 0.56, 0.16), (sx * x, HI - 0.28, zm), 0.07)
            b.on('dark').rbox((0.18, 0.3, 0.012), (sx * x, HI - 0.19, zm - 0.08), 0.005)
            b.on('dark').rbox((0.18, 0.13, 0.012), (sx * x, HI - 0.44, zm - 0.08), 0.005)
        with b.of(('mirrorL' if sx > 0 else 'mirrorR') + '!'):
            b.on(BLACK).tube([b.wrap(sx * (hw - 0.2), HI + 0.12, 0.0), (sx * (hw - 0.05), HI + 0.14, zF + 0.0)], 0.045, seg=6)
        tail(b, sx, hw - 0.33, hw - 0.15, 0.72, 1.44)
        # Fensterband: Gummi, Klappfenster, Fugen der Bleche
        e = b.edges
        runs = [(b.last, b.first)] if sx > 0 else [(b.last, e[0] - 0.03), (e[1] + 0.03, e[2] - 0.03)]
        for z0, z1 in runs:
            for y in (LO, HI):
                b.on(RUBBER).tube([s(lerp(z0, z1, k / 6), y, 0.0) for k in range(7)], 0.01, seg=4)
        bounds = [b.last, *b.posts, b.first]
        for z0, z1 in zip(bounds, bounds[1:]):
            if 0.8 < z1 - z0 < 1.8 and not (sx < 0 and any(z0 - 0.1 < q < z1 + 0.1 for q in e)):
                b.line(BLACK, s, [(z0 + 0.05, lerp(LO, HI, 0.74)), (z1 - 0.05, lerp(LO, HI, 0.74))], 0.012, 0.0, 4)
        for z in (-5.05, -4.1, -3.3, -0.3, 0.6, 1.5, 2.45, 4.15):
            if sx > 0 or not any(abs(z - dz) < dw / 2 + 0.05 for dz, dw in DOORS):
                b.line(SEAM, s, [(z, 0.38), (z, LO - 0.02)], 0.004, 0.0)
        for z in (-4.4, -2.9, -1.4, 0.1, 1.6, 3.1):
            b.line(SEAM, s, [(z, HI + 0.03), (z, T - 0.13)], 0.004, 0.0)
        for z in (-5.3, -3.35, 0.2, 2.2, 4.12):
            b.on('amber').rbox((0.014, 0.045, 0.1), s(z, 0.52, 0.008), 0.005)
        b.on('amber').rbox((0.02, 0.07, 0.12), s(3.95, 0.98, 0.01), 0.006)  # seitlicher Blinker
        if sx < 0:  # Haltewunsch- und Hinweiszeichen neben den Türen
            for dz, dw in DOORS:
                b.panel(BLAU, s, dz - dw / 2 - 0.16, 1.3, 0.12, 0.12, 0.055, 0.008)
                b.on(YELLOW).rbox((0.1, 0.02, dw), (-hw + 0.08, FL + 0.005, dz), 0.004)
            b.panel(ROT, s, DOORS[1][0] - DOORS[1][1] / 2 - 0.16, 1.5, 0.12, 0.12, 0.055, 0.008)
    beklebung(b)
    # Heck: Scheibe, Motorklappe mit Lamellen, dritte Bremsleuchte
    b.panel('dark', r, 0, 1.88, hw * 1.5, 0.74, 0.1, 0.01, RUBBER, 0.018)
    b.panel('paint', r, 0, 0.98, hw * 1.2, 0.78, 0.05, 0.006, SEAM, 0.007)
    for k in range(7):
        b.patch(BLACK, r, (-hw * 0.5, hw * 0.5, 0.74 + 0.075 * k, 0.74 + 0.075 * k, 0.78 + 0.075 * k, 0.78 + 0.075 * k), 0.012, 1, 1)
    b.panel(TRIM, r, 0, 0.4, W * 0.8, 0.12, 0.04, 0.012)
    b.on('tail').rbox((0.34, 0.04, 0.02), r(0, T - 0.16, 0.006), 0.006)


def innenraum(b):
    hw, zF, zR, e = b.hw, b.zF, b.zR, b.edges
    iw = hw - 0.055
    w, nab, R = b.on(WALL), hw * 0.5 - 0.01, 0.6  # Radkästen: dort bleibt der Boden schmal
    kanten = [zR + 0.12, AXLES[1] - R, AXLES[1] + R, AXLES[0] - R, AXLES[0] + R, zF - 0.24]
    for k, (z0, z1) in enumerate(zip(kanten, kanten[1:])):
        x = nab if k % 2 else iw
        b.on(FLOOR).face([(-x, FL, z0), (x, FL, z0), (x, FL, z1), (-x, FL, z1)], (0, 1, 0))
        if k % 2:
            for sx in (-1, 1):
                w.face([(sx * nab, FL, z0), (sx * nab, FL, z1), (sx * nab, 0.98, z1), (sx * nab, 0.98, z0)], (-sx, 0, 0))
                w.face([(sx * nab, 0.98, z0), (sx * iw, 0.98, z0), (sx * iw, 0.98, z1), (sx * nab, 0.98, z1)], (0, 1, 0))
                for z, n in ((z0, -1), (z1, 1)):
                    w.face([(sx * nab, FL, z), (sx * iw, FL, z), (sx * iw, 0.98, z), (sx * nab, 0.98, z)], (0, 0, n))
    for sx in (-1, 1):
        runs = [(zR + 0.12, zF - 0.3)] if sx > 0 else [(zR + 0.12, e[0]), (e[1], e[2])]
        for z0, z1 in runs:
            w.face([(sx * iw, FL, z0), (sx * iw, FL, z1), (sx * iw, LO, z1), (sx * iw, LO, z0)], (-sx, 0, 0))
        w.face([(sx * (iw - 0.03), HI, zR + 0.2), (sx * (iw - 0.03), HI, zF - 0.4), (sx * (iw - 0.26), T - 0.08, zF - 0.6), (sx * (iw - 0.26), T - 0.08, zR + 0.3)], (-sx, -0.3, 0))
        # Podeste unter den Sitzen, hinter der zweiten Tür durchgehend
        for z0, z1 in ([(-2.0, 2.66)] if sx > 0 else [(-0.55, 2.66)]):
            b.on(FLOOR).rbox((0.88, 0.24, z1 - z0), (sx * (iw - 0.44), FL + 0.12, (z0 + z1) / 2), 0.012)
    b.on(FLOOR).rbox((2 * iw, 0.24, 2.6), (0, FL + 0.12, zR + 1.44), 0.012)
    b.on(FLOOR).rbox((2 * nab, 0.24, 1.26), (0, FL + 0.12, AXLES[1]), 0.012)
    w.face([(-iw + 0.26, T - 0.08, zR + 0.3), (iw - 0.26, T - 0.08, zR + 0.3), (iw - 0.26, T - 0.08, zF - 0.6), (-iw + 0.26, T - 0.08, zF - 0.6)], (0, -1, 0))
    w.face([(-iw, FL, zR + 0.12), (iw, FL, zR + 0.12), (iw, LO + 0.4, zR + 0.12), (-iw, LO + 0.4, zR + 0.12)], (0, 0, 1))
    for sx, z in seats(L, DOORS):
        x, y = sx * (hw - 0.52), LO + 0.18
        b.on(CLOTH).rbox((0.84, 0.09, 0.42), (x, LO - 0.13, z), 0.03)
        b.on(CLOTH).rbox((0.83, 0.62, 0.075), (x, y, z - 0.23), 0.03, -0.1)
        b.on(BLACK).rbox((0.03, 0.58, 0.085), (x, y, z - 0.23), 0.004, -0.1)
        b.on(TRIM).rbox((0.6, 0.34, 0.08), (x, 0.77, z), 0.012)
        b.on(YELLOW).tube([(sx * (hw - 0.94), LO + 0.34, z - 0.27), (sx * (hw - 0.97), LO + 0.5, z - 0.27), (sx * (hw - 0.75), LO + 0.53, z - 0.27)], 0.014, seg=5)
        b.on(YELLOW).tube([(sx * (hw - 0.97), LO + 0.48, z - 0.27), (sx * (hw - 0.92), T - 0.12, z - 0.27)], 0.014, seg=5) if round(z * 10) % 2 == 0 else None
    for dz, dw in DOORS:
        for q in (-1, 1):
            b.on(YELLOW).tube([(-hw + 0.5, FL, dz + q * dw * 0.56), (-hw + 0.5, T - 0.1, dz + q * dw * 0.56)], 0.018, seg=6)
            b.on(YELLOW).tube([(-hw + 0.16, 0.72, dz + q * dw * 0.4), (-hw + 0.2, 1.05, dz + q * dw * 0.3), (-hw + 0.2, 1.5, dz + q * dw * 0.3)], 0.014, seg=5)
    for sx in (-1, 1):
        b.on(YELLOW).tube([(sx * 0.42, 2.12, zR + 0.6), (sx * 0.42, 2.12, zF - 1.9)], 0.016, seg=5)
        for k in range(6):
            z = lerp(zR + 0.9, zF - 2.1, k / 5)
            b.on(YELLOW).tube([(sx * 0.42, 2.12, z), (sx * 0.42, T - 0.09, z)], 0.012, seg=4)
    # Fahrerplatz auf dem Podest: Pult, Lenkrad, Sitz, Kabinentür
    zs, hip, xd = zF - 1.3, LO + 0.06, hw * 0.5
    b.on(TRIM).rbox((W - 0.3, 0.24, 0.4), (0, SILL + 0.02, zF - 0.42), 0.08)
    b.on(BLACK).rbox((0.66, 0.2, 0.08), (xd, LO + 0.03, zF - 0.6), 0.03, -0.4)
    cy, cz = hip + 0.28, zs + 0.5
    b.on(BLACK).tube([(xd + 0.23 * math.cos(k / 16 * TAU), cy + 0.23 * math.sin(k / 16 * TAU) * 0.62, cz - 0.23 * math.sin(k / 16 * TAU) * 0.78) for k in range(17)], 0.018, seg=5, caps=False)
    b.on(BLACK).tube([(xd, cy, cz), (xd, cy - 0.3, cz + 0.22)], 0.04, seg=6)
    b.on(SEAT).rbox((0.5, 0.14, 0.48), (xd, hip - 0.09, zs + 0.05), 0.05)
    b.on(SEAT).rbox((0.48, 0.66, 0.12), (xd, hip + 0.28, zs - 0.25), 0.05, -0.12)
    b.on(SEAT).rbox((0.26, 0.16, 0.09), (xd, hip + 0.68, zs - 0.31), 0.04)
    b.on(TRIM).rbox((1.0, 0.34, 1.7), (hw - 0.6, FL + 0.17, zF - 1.1), 0.02)
    b.on(TRIM).rbox((0.4, hip - 0.16 - FL - 0.3, 0.4), (xd, (FL + 0.3 + hip - 0.16) / 2, zs + 0.05), 0.03)
    b.on(LINING).rbox((hw - 0.12, LO + 0.35 - FL, 0.04), (hw / 2 + 0.02, (FL + LO + 0.35) / 2, zs - 0.42), 0.012)
    b.on(LINING).rbox((0.04, LO + 0.05 - FL, 0.95), (0.1, (FL + LO + 0.05) / 2, zs + 0.1), 0.012)
    b.on(BLACK).rbox((0.1, 0.24, 0.2), (0.16, LO + 0.2, zs + 0.42), 0.02)  # Fahrscheindrucker
    return [round(xd, 4), round(hip, 4), round(zs, 4), 1]


def dach(b):
    top = T + 0.03
    for z, l in ((3.7, 1.9), (-0.9, 1.9)):  # Klimageräte mit schwarzen Lüftungsschlitzen
        b.on(WHITE).rbox((1.8, 0.3, l), (0, top + 0.12, z), 0.12)
        for sx in (-1, 1):
            for k in range(5):
                b.on(BLACK).rbox((0.36, 0.012, 0.22), (sx * 0.58, top + 0.272, z + (k - 2) * 0.31), 0.004)
                b.on(BLACK).rbox((0.012, 0.12, 0.22), (sx * 0.9, top + 0.12, z + (k - 2) * 0.31), 0.004)
    b.on(WHITE).rbox((1.5, 0.16, 1.5), (0, top + 0.05, -4.6), 0.07)
    for zz in (1.4, -2.9):
        b.on(GREY).rbox((0.75, 0.06, 0.65), (0, top + 0.02, zz), 0.025)
        b.on('dark').rbox((0.62, 0.012, 0.52), (0, top + 0.055, zz), 0.004)
    b.on(BLACK).tube([(0.5, top - 0.01, 5.0), (0.5, top + 0.16, 4.93)], 0.008, seg=4)


def stadtbus():
    b = body()
    details(b)
    seat = innenraum(b)
    dach(b)
    meta = {'plates': [[0.5, round(b.f(0, 0.5, 0.03)[2], 4)], [0.56, round(b.zR - 0.02, 4)]], 'seat': seat, 'sign': False, 'door': [0, 0, 0, 0], 'style': ''}
    return meta, b.skins


def main():
    sc = scene()
    models = {}
    for name, (meta, skins) in {'Stadtbus': stadtbus()}.items():
        objects = {}
        for mat, skin in skins.items():
            if skin.faces:
                objects[mat] = make(sc, f'{name}_{mat}', skin)
                if mat in ('paint', WHITE):
                    thin(objects[mat], 1.6)
        models[name] = (meta, objects)
    size = export(models, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'bonn', 'stadtbus.bin')))
    print('BUS', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})


if __name__ == '__main__':
    main()
