"""Rettungsdienst: Hecktüren mit Patientenraum, Großraum-Rettungswagen, Trage, Leichentuch, Notfallrucksack.

Wird von `nutzfahrzeuge.py` aufgerufen. Die Türflügel sind Bauteile (`gateL`, `gateR`, links = +x), die das Spiel um ihre
Außenkante dreht. Der Patientenraum trägt die Kennung `gateL!`: Er wird nur gezeichnet, solange die Türen offen sind.
"""
import math

from mathutils import Vector

from autos import BLACK, CHROME, LINING, SEAM, SEAT, TAU, TRIM, curve, lerp
from karosserie import ALU, BLUE, GREY, NEON, RED, RUBBER, WHITE, YELLOW, Body, Teile, chevrons, star_of_life, stripes
from unterboden import underbody

WALL, FLOOR, CUPBOARD, CUSHION = 0xe4e8ea, 0x5b6670, 0xcdd6dc, 0x2f6f9a
INSIDE = 'gateL!'


def strip(p, mat, a, b, out):
    """Schmales Band zwischen zwei gleich langen Punktreihen."""
    p.on(mat).grid([a, b], out)


def box(p, mat, x0, x1, y0, y1, z0, z1, r=0.012):
    p.on(mat).rbox((abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), r)


def gates(b, window, handle):
    """Innenseite, Kanten, Fenster, Griffe und Scharniere der beiden Türflügel. Die Außenhaut schneidet `Body.build` zu (`b.gate`)."""
    x1, y0, y1 = b.gate
    r, n, D = b.r, 8, -0.055
    ys = [lerp(y0 + 0.012, y1 - 0.012, k / n) for k in range(n + 1)]
    for sx in (-1, 1):
        with b.of('gateL' if sx > 0 else 'gateR'):
            u0, u1 = sx * 0.006, sx * (x1 - 0.012)
            b.on(LINING).grid([[r(lerp(u0, u1, i / 3), y, D) for i in range(4)] for y in ys], (0, 0, 1))
            for u, out in ((u0, (-sx, 0, 0)), (u1, (sx, 0, 0))):
                strip(b, RUBBER, [r(u, y, 0.001) for y in ys], [r(u, y, D) for y in ys], out)
            for y, out in ((ys[0], (0, -1, 0)), (ys[-1], (0, 1, 0))):
                strip(b, RUBBER, [r(lerp(u0, u1, i / 3), y, 0.001) for i in range(4)], [r(lerp(u0, u1, i / 3), y, D) for i in range(4)], out)
            cy, w, h = window
            cu = sx * x1 * 0.5
            b.panel('dark', r, cu, cy, w, h, 0.07, 0.012, RUBBER)
            inner = lambda u, y, off: r(u, y, D - off)
            b.panel('dark', inner, cu, cy, w * 0.96, h * 0.96, 0.07, 0.006, RUBBER)
            # Innenverkleidung mit Fach, Griffstange und Warnstreifen für den nachfolgenden Verkehr
            b.panel(WALL, inner, cu, lerp(y0, cy - h / 2, 0.52), x1 * 0.82, (cy - h / 2 - y0) * 0.8, 0.05, 0.01, GREY, 0.006)
            stripes(b, inner, sx * 0.05, sx * (x1 - 0.05), y0 + 0.05, y0 + 0.13, (RED, NEON), 6, 0.016)
            b.on(YELLOW).tube([inner(sx * 0.1, cy - h * 0.4, 0.0), inner(sx * 0.1, cy - h * 0.4 + 0.03, 0.05), inner(sx * 0.1, cy + h * 0.4 - 0.03, 0.05), inner(sx * 0.1, cy + h * 0.4, 0.0)], 0.013, seg=6)
            for y in (lerp(y0, y1, 0.12), lerp(y0, y1, 0.88)):  # Scharniere außen
                b.on(CHROME).rbox((0.12, 0.05, 0.02), r(sx * (x1 - 0.05), y, 0.012), 0.006)
                b.on(CHROME).tube([r(sx * (x1 + 0.004), y - 0.045, 0.016), r(sx * (x1 + 0.004), y + 0.045, 0.016)], 0.012, seg=6)
    with b.of('gateR'):  # Griff mit Mulde, Verriegelungsstange
        b.panel(TRIM, r, -0.12, handle, 0.12, 0.2, 0.03, 0.012)
        b.on(CHROME).tube([r(-0.12, handle - 0.07, 0.03), r(-0.12, handle + 0.07, 0.03)], 0.012, seg=6)
    # Fuge ringsum: ein dunkler Falz im Rahmen, der auch bei offener Tür stehen bleibt
    loop = [(-x1, y0), (x1, y0), (x1, y1), (-x1, y1), (-x1, y0)]
    b.line(SEAM, r, loop, 0.007, -0.002)
    with b.of('gateL'):
        b.line(SEAM, r, [(0.002, y0), (0.002, y1)], 0.006)


def shell(b, floor, top, z0, z1, wall):
    """Ausgekleideter Laderaum: Boden, Wände (`wall(y)` = halbe Breite), Decke, Trennwand und Türrahmen."""
    x1, y0, y1 = b.gate
    n, m = 6, 6
    hs = [lerp(floor, top - 0.12, k / n) for k in range(n + 1)]
    zs = [lerp(z0, z1, k / m) for k in range(m + 1)]
    b.on(FLOOR).grid([[(u * wall(floor), floor, z) for u in (-1, 0, 1)] for z in zs], (0, 1, 0))
    for sx in (-1, 1):
        b.on(WALL).grid([[(sx * wall(y), y, z) for z in zs] for y in hs], (-sx, 0, 0))
        b.on(WALL).grid([[(sx * lerp(wall(top - 0.12), wall(top - 0.12) - 0.16, k / 2), lerp(top - 0.12, top, k / 2), z) for z in zs] for k in range(3)], (-sx, -1, 0))
    xc = wall(top - 0.12) - 0.16
    b.on(WALL).grid([[(u * xc, top, z) for u in (-1, 0, 1)] for z in zs], (0, -1, 0))
    b.on(WALL).grid([[(u * wall(y), y, z1) for u in (-1, 0, 1)] for y in hs + [top]], (0, 0, -1))
    # Türrahmen: von der Außenhaut bis zur Auskleidung
    r = b.r
    ys = [lerp(y0, y1, k / 6) for k in range(7)]
    for sx in (-1, 1):
        strip(b, TRIM, [r(sx * x1, y, 0.0) for y in ys], [(sx * x1, y, z0 + 0.02) for y in ys], (-sx, 0, 0))
        strip(b, WALL, [(sx * x1, y, z0 + 0.02) for y in ys], [(sx * wall(max(y, floor)), y, z0 + 0.02) for y in ys], (0, 0, 1))
        b.on(YELLOW).tube([(sx * (x1 + 0.02), floor + 0.55, z0 + 0.02), (sx * (x1 - 0.03), floor + 0.6, z0 + 0.06), (sx * (x1 - 0.03), floor + 1.1, z0 + 0.06), (sx * (x1 + 0.02), floor + 1.15, z0 + 0.02)], 0.014, seg=6)
    us = [lerp(-x1, x1, k / 4) for k in range(5)]
    strip(b, TRIM, [r(u, y1, 0.0) for u in us], [(u, y1, z0 + 0.02) for u in us], (0, -1, 0))
    strip(b, WALL, [(u, y1, z0 + 0.02) for u in us], [(u, top, z0 + 0.02) for u in us], (0, 0, 1))
    strip(b, ALU, [r(u, y0, 0.0) for u in us], [(u, floor, z0 + 0.02) for u in us], (0, 1, 0))
    for sx in (-1, 1):  # Lichtbänder und Haltestange
        b.on('head').rbox((0.09, 0.02, (z1 - z0) * 0.82), (sx * xc * 0.55, top - 0.008, (z0 + z1) / 2), 0.008)
    b.on(YELLOW).tube([(0, top - 0.09, z0 + 0.3), (0, top - 0.09, z1 - 0.3)], 0.016, seg=6)
    for z in (z0 + 0.35, (z0 + z1) / 2, z1 - 0.35):
        b.on(GREY).tube([(0, top, z), (0, top - 0.09, z)], 0.01, seg=5)
    for sx in (-1, 1):  # Schienen der Trage
        b.on(ALU).tube([(sx * 0.24, floor + 0.012, z0 + 0.06), (sx * 0.24, floor + 0.012, z1 - 0.9)], 0.018, seg=4, squash=(1.6, 0.6))


def housings(b, floor, axles, wall, h=0.27):
    """Radkästen im Laderaum."""
    for a in axles:
        for sx in (-1, 1):
            box(b, CUPBOARD, sx * b.hw * 0.48, sx * (wall(floor) - 0.005), floor, floor + h, a - 0.5, a + 0.5, 0.03)


def cupboards(b, sx, x, z0, z1, floor, top, deep=0.34):
    """Schrankwand: Unterschränke mit Arbeitsplatte, Hängeschränke mit farbigen Klappen, Monitor, Sauerstoff."""
    inner = sx * (x - deep)
    box(b, CUPBOARD, sx * x, inner, floor, floor + 0.74, z0, z1)
    box(b, GREY, sx * x, sx * (x - deep - 0.02), floor + 0.74, floor + 0.77, z0, z1, 0.008)
    n = max(2, round((z1 - z0) / 0.45))
    for k in range(n):
        za, zb = lerp(z0, z1, k / n) + 0.015, lerp(z0, z1, (k + 1) / n) - 0.015
        for ya, yb in ((0.03, 0.36), (0.38, 0.54), (0.56, 0.72)) if k % 2 else ((0.03, 0.72),):
            box(b, WALL, inner, inner - sx * 0.012, floor + ya, floor + yb, za, zb, 0.004)
            b.on(CHROME).rbox((0.012, 0.014, 0.1), (inner - sx * 0.02, floor + yb - 0.04, (za + zb) / 2), 0.004)
        col = (0xc62828, 0x2f6fb5, 0xe0a800, 0x3f8a4d)[k % 4]  # Atmung, Kreislauf, Kinder, Verbände
        ya, yb = top - 0.46, top - 0.13
        box(b, CUPBOARD, sx * (x - 0.03), sx * (x - 0.25), ya, yb, za - 0.012, zb + 0.012)
        box(b, 0xa9c3d1, sx * (x - 0.25), sx * (x - 0.262), ya + 0.02, yb - 0.02, za, zb, 0.004)
        box(b, col, sx * (x - 0.262), sx * (x - 0.268), ya + 0.02, ya + 0.075, za, zb, 0.002)
    zm = lerp(z0, z1, 0.3)  # EKG-Monitor
    y = floor + 0.77
    box(b, 0xe07a1c, sx * (x - 0.05), sx * (x - 0.25), y, y + 0.27, zm - 0.17, zm + 0.17, 0.03)
    box(b, BLACK, sx * (x - 0.25), sx * (x - 0.256), y + 0.06, y + 0.24, zm - 0.14, zm + 0.1, 0.004)
    b.on('amber').tube([(sx * (x - 0.26), y + 0.15 + d, zm - 0.12 + k * 0.026) for k, d in enumerate((0, 0, 0.01, -0.02, 0.06, -0.03, 0, 0.01, 0))], 0.004, seg=3)
    zo = lerp(z0, z1, 0.86)  # Sauerstoffflasche
    b.on(WHITE).tube([(sx * (x - 0.13), y, zo), (sx * (x - 0.13), y + 0.38, zo), (sx * (x - 0.13), y + 0.43, zo)], lambda u: 0.06 if u < 0.6 else 0.03, seg=10)
    b.on(0x2f6fb5).tube([(sx * (x - 0.13), y + 0.43, zo), (sx * (x - 0.13), y + 0.49, zo)], 0.035, seg=8)


def bench(b, sx, x, z0, z1, floor, w=0.46):
    """Sitzbank, auf der ein Verletzter liegen kann."""
    box(b, CUPBOARD, sx * x, sx * (x - w), floor, floor + 0.33, z0, z1, 0.02)
    n = 3
    for k in range(n):
        za, zb = lerp(z0, z1, k / n) + 0.012, lerp(z0, z1, (k + 1) / n) - 0.012
        box(b, CUSHION, sx * x, sx * (x - w - 0.02), floor + 0.33, floor + 0.41, za, zb, 0.03)
        box(b, CUSHION, sx * (x + 0.0), sx * (x - 0.07), floor + 0.5, floor + 0.86, za, zb, 0.03)
        b.on(0xc62828).rbox((0.012, 0.3, 0.035), (sx * (x - 0.075), floor + 0.66, (za + zb) / 2), 0.004)


def seat(b, x, z, floor, face=1):
    """Begleitersitz, Blick nach `face` in z."""
    box(b, TRIM, x - 0.05, x + 0.05, floor, floor + 0.38, z - 0.05, z + 0.05, 0.02)
    b.on(CUSHION).rbox((0.44, 0.11, 0.44), (x, floor + 0.43, z), 0.05)
    b.on(CUSHION).rbox((0.42, 0.56, 0.1), (x, floor + 0.76, z - face * 0.21), 0.045)
    b.on(CUSHION).rbox((0.24, 0.16, 0.08), (x, floor + 1.12, z - face * 0.22), 0.035)


def rtw_inside(b):
    """Patientenraum des Rettungswagens."""
    floor, top, z0, z1 = 0.6, b.R - 0.07, b.zR + 0.07, b.zCab - 0.1
    wall = lambda y: b.hw - b.inset(y) - 0.05
    with b.of(INSIDE):
        shell(b, floor, top, z0, z1, wall)
        housings(b, floor, b.axles[1:], wall)
        x = b.hw - 0.09
        cupboards(b, 1, x, z0 + 1.35, z1 - 0.05, floor, top, 0.33)
        bench(b, -1, x, z0 + 0.42, z0 + 2.4, floor)
        seat(b, -0.2, z1 - 0.32, floor, -1)
        b.panel('dark', lambda u, y, off: (u, y, z1 - off), 0.3, floor + 1.0, 0.5, 0.26, 0.04, 0.008, RUBBER)
        box(b, RED, x, x - 0.16, floor + 0.3, floor + 0.72, z0 + 0.75, z0 + 1.1, 0.04)  # Notfallrucksack im Halter
        b.on(WHITE).rbox((0.01, 0.05, 0.16), (x - 0.165, floor + 0.52, z0 + 0.925), 0.003)
        b.on(WHITE).rbox((0.01, 0.16, 0.05), (x - 0.165, floor + 0.52, z0 + 0.925), 0.003)
    return [[-(x - 0.24), round(floor + 0.41, 3), round(z0 + 1.41, 3)]]


# ---------- Großraum-Rettungswagen ----------

def grtw(van_body, tail_lamp, meta):
    """Koffer auf Tiefrahmen hinter einer Transporterkabine: sechs Liegeplätze in Etagen, zwei Hecktüren, Tür rechts."""
    L, W = 8.4, 2.5
    zF, zR, t, R, T = L / 2 - 0.02, -L / 2 + 0.02, 1.12, 2.22, 3.05
    zCab, cw, hw = zF - 2.13, W - 0.22, W / 2
    axles = [zR + 1.3, zR + 2.3]
    c = van_body(cw, zF, zCab - 0.45, t, R, zCab, [zF - 0.9])
    bF, base = zCab - 0.02, 0.4
    nose = lambda y: curve([(base, 0.0), (2.08, 0.0), (2.14, 0.04), (2.24, 0.5), (2.32, 0.72), (2.46, 0.74), (2.7, 0.56), (2.9, 0.3), (3.0, 0.1), (T, -0.12)], y)
    inset = lambda y: curve([(base, 0.03), (0.5, 0.0), (T - 0.2, 0.0), (T - 0.1, 0.03), (T - 0.04, 0.09), (T, 0.2)], y)
    rear = lambda y: curve([(0.5, 0.0), (T - 0.35, 0.0), (T - 0.12, 0.04), (T - 0.04, 0.1), (T, 0.2)], y)
    gate = (0.92, 0.58, 2.72)
    ys = [base, 0.45, 0.5, gate[1], 0.64, 0.8, 1.1, 1.4, 1.7, 1.95, 2.08, 2.11, 2.14, 2.19, 2.24, 2.28, 2.32, 2.39, 2.46, 2.58, gate[2], 2.82, 2.9, 2.96, 3.0, 3.03, T]
    b = Body(W, bF, zR, ys, [bF - 0.3 - 0.5 * k for k in range(12)], nose, inset, rear, axles, rF=0.1, rR=0.1, bow=0.04, piv=bF - 0.28, crown=0.03,
             lean=0.0, yLean=2.05, cell=lambda seg, y, z: TRIM if y < 0.58 else 'paint', skins=c.skins)
    b.gate = gate
    b.build()
    underbody(b, W, 0.32, [zF - 0.9, *reversed(axles)], zR + 0.06, zF - 0.16, (-0.32,), True)
    f, r = b.f, b.r
    for sx in (-1, 1):
        s = b.s(sx)
        b.on(ALU).tube([b.r(sx * (hw - b.inset(y) - 0.02), y, 0.004) for y in (0.62, 1.2, 1.8, 2.4, 2.82)], 0.016, seg=5)
        z0, z1 = zR + 0.14, bF - 0.14
        stripes(b, s, z0, z1, 1.12, 1.5, (NEON, RED), 15, 0.01, 2)
        for y, h, m in ((0.66, 0.07, RED), (2.74, 0.05, NEON)):
            b.patch(m, s, (z0, z1, y, y, y + h, y + h), 0.009, 12, 1)
        b.text(RED, s, 'RETTUNGSDIENST', -0.55 if sx > 0 else -0.95, 2.44, 0.36, 0.011, -sx)
        b.text(0x1b4fa8, s, 'GROSSRAUM-RETTUNGSWAGEN', -0.6 if sx > 0 else -1.75, 0.93, 0.155, 0.011, -sx)
        star_of_life(b, sx, zR + 0.62, 2.12 if sx > 0 else 2.0, 0.34)
        # Milchglasfenster mit Klarsichtstreifen
        for z, w in ((-2.4, 1.1), (-1.0, 1.1), (0.4, 1.1)) if sx > 0 else ((-2.4, 1.1), (-1.0, 1.1)):
            b.panel(0xc4d2da, s, z, 1.93, w, 0.46, 0.07, 0.014, RUBBER, 0.016)
            for k in range(1, 5):
                b.line(0xe4ecf0, s, [(z - w / 2 + 0.05, 1.7 + 0.09 * k), (z + w / 2 - 0.05, 1.7 + 0.09 * k)], 0.006, 0.016)
        # Staufächer unten, Umfeldleuchten, Blaulichter an den Ecken
        for z, w in ((-0.75, 0.95), (0.35, 0.95), (1.35, 0.8)) if sx > 0 else ((-0.75, 0.95),):
            b.panel('paint', s, z, 0.86, w, 0.34, 0.03, 0.004, SEAM, 0.005)
            b.on(BLACK).rbox((0.016, 0.03, 0.12), b.side(sx, z, 0.98, 0.01), 0.006)
        for z in (zR + 0.5, -1.7, 0.4, bF - 0.4):
            b.on(WHITE).rbox((0.04, 0.07, 0.24), b.side(sx, z, 2.66, 0.012), 0.012)
        for z in (zR + 0.3, bF - 0.5):
            b.on(TRIM).rbox((0.3, 0.05, 0.42), (sx * (hw - 0.34), T + 0.0, z), 0.015)
            b.on(BLUE).rbox((0.24, 0.13, 0.36), (sx * (hw - 0.34), T + 0.08, z), 0.045)
        for k in range(4):
            b.on('amber').rbox((0.02, 0.04, 0.1), b.side(sx, lerp(zR + 0.25, bF - 0.25, k / 3), 0.6, 0.008), 0.006)
        tail_lamp(b, sx, hw - 0.27, hw - 0.05, 0.74, 1.36)
        b.on('tail').rbox((0.14, 0.05, 0.03), r(sx * (hw - 0.32), 2.86, 0.01), 0.01)
        b.on(BLUE).rbox((0.2, 0.08, 0.05), r(sx * (hw - 0.2), 1.52, 0.02), 0.02)
        b.on(BLUE).rbox((0.13, 0.035, 0.03), c.f(sx * 0.22, t - 0.17, 0.03), 0.01)
    # Tür rechts mit Fenster, Griff, ausgeklappter Stufe
    s, dz = b.s(-1), 0.75
    b.panel('paint', s, dz, 1.58, 0.92, 1.96, 0.07, 0.007, TRIM, 0.012)
    stripes(b, s, dz - 0.44, dz + 0.44, 1.12, 1.5, (RED, NEON), 3, 0.013, 2)
    b.panel('dark', s, dz, 2.02, 0.62, 0.62, 0.08, 0.016, RUBBER, 0.014)
    b.on(BLACK).rbox((0.03, 0.05, 0.16), b.side(-1, dz - 0.34, 1.56, 0.02), 0.012)
    b.on(YELLOW).tube([b.side(-1, dz - 0.55, 1.1, 0.0), b.side(-1, dz - 0.55, 1.14, 0.05), b.side(-1, dz - 0.55, 1.8, 0.05), b.side(-1, dz - 0.55, 1.84, 0.0)], 0.015, seg=6)
    b.on(TRIM).rbox((0.3, 0.05, 0.84), (-hw + 0.02, 0.36, dz), 0.012)
    for k in range(3):
        b.on(YELLOW).rbox((0.02, 0.006, 0.8), (-hw - 0.1 + 0.07 * k, 0.388, dz), 0.002)
    # Front über der Kabine
    b.text(RED, f, 'RETTUNG', 0, 2.42, 0.2, 0.012, 1)
    for sx in (-1, 1):
        b.on(BLUE).rbox((0.26, 0.09, 0.06), f(sx * 0.82, 2.4, 0.02), 0.025)
    c.text(RED, c.f, 'AMBULANZ', 0, t + 0.1, 0.09, 0.012, 1, 1.35)
    # Heck
    chevrons(b, 0.03, gate[0] - 0.02, 0.68, 1.5, NEON, RED, 0.15)
    b.text(RED, r, '112', 0, 2.88, 0.17, 0.012, -1)
    with b.of('gateL'):
        b.text(RED, r, 'NOTRUF', 0.46, 2.54, 0.15, 0.012, -1)
    with b.of('gateR'):
        b.text(RED, r, 'GRTW', -0.46, 2.54, 0.15, 0.012, -1)
    gates(b, (2.06, 0.6, 0.62), 1.5)
    with b.of('bumperR'):
        b.on(TRIM).rbox((W * 0.96, 0.18, 0.2), (0, 0.42, zR - 0.03), 0.05)
        b.on(ALU).rbox((W * 0.72, 0.014, 0.17), (0, 0.516, zR - 0.03), 0.005)
        for sx in (-1, 1):
            b.on('tail').rbox((0.2, 0.05, 0.015), (sx * hw * 0.78, 0.43, zR - 0.135), 0.006)
    with b.of('bumperR!'):
        b.on(0x8f969d).rbox((W * 0.86, 0.1, 0.07), (0, 0.43, zR), 0.01)
    # Dach: Klimageräte, Lüfter, Antenne
    top = T + 0.02
    for z in (-2.5, -0.4):
        b.on(WHITE).rbox((1.0, 0.18, 1.0), (0, top + 0.09, z), 0.07)
        for k in range(5):
            b.on(GREY).rbox((0.66, 0.012, 0.035), (0, top + 0.18, z - 0.26 + 0.13 * k), 0.004)
    b.on(TRIM).rbox((0.5, 0.08, 0.5), (0, top + 0.04, 1.1), 0.03)
    b.on(BLACK).tube([(0.5, top, 1.3), (0.5, top + 0.5, 1.2)], 0.007, seg=4)
    racks = grtw_inside(b, bF)
    m = meta(c, (0.44, zR - 0.15))
    return {**m, 'racks': racks, 'gate': list(gate)}, b.skins


def grtw_inside(b, bF):
    floor, top, z0, z1 = 0.64, b.ys[-1] - 0.1, b.zR + 0.07, bF - 0.16
    wall = lambda y: b.hw - b.inset(y) - 0.05
    x = b.hw - 0.08
    racks = []
    with b.of(INSIDE):
        shell(b, floor, top, z0, z1, wall)
        housings(b, floor, b.axles, wall, 0.2)
        za, zb = z0 + 0.3, z0 + 2.35
        for sx in (-1, 1):
            for z in (za, (za + zb) / 2, zb):  # Ständer der Etagen
                for d in (0.03, 0.6):
                    b.on(ALU).tube([(sx * (x - d), floor, z), (sx * (x - d), top - 0.1, z)], 0.018, seg=6)
            for y in (0.26, 0.88, 1.5):
                h = floor + y
                b.on(ALU).rbox((0.62, 0.03, zb - za + 0.04), (sx * (x - 0.31), h, (za + zb) / 2), 0.008)
                b.on(CUSHION).rbox((0.56, 0.08, zb - za - 0.06), (sx * (x - 0.31), h + 0.055, (za + zb) / 2), 0.03)
                b.on(WHITE).rbox((0.4, 0.06, 0.26), (sx * (x - 0.31), h + 0.115, zb - 0.2), 0.028)
                for z in (za + 0.6, zb - 0.75):  # Gurte
                    b.on(0xc62828).rbox((0.58, 0.012, 0.05), (sx * (x - 0.31), h + 0.1, z), 0.003)
                racks.append([round(sx * (x - 0.31), 3), round(h + 0.095, 3), round((za + zb) / 2, 3)])
        cupboards(b, 1, x, zb + 0.35, z1 - 0.1, floor, top, 0.36)
        seat(b, -(x - 0.3), zb + 0.55, floor, 1)
        seat(b, -0.25, z1 - 0.4, floor, -1)
    racks.sort(key=lambda p: p[1])  # unten zuerst
    return racks


# ---------- Ausrüstung ----------

FRAME, PAD, BELT = 0xe8b400, 0x2b3138, 0xd8401c


def stretcher():
    """Liegefläche der Trage: Ursprung auf Rahmenhöhe, Kopfende +z, Oberkante der Matratze y = 0,1."""
    p = Teile()
    hw, hl = 0.31, 1.0
    for sx in (-1, 1):
        p.on(FRAME).tube([(sx * 0.24, 0.0, -hl - 0.1), (sx * (hw - 0.02), 0.0, -hl), (sx * hw, 0.0, -hl + 0.1), (sx * hw, 0.0, hl - 0.1), (sx * (hw - 0.02), 0.0, hl), (sx * 0.24, 0.0, hl + 0.1)], 0.02, seg=8)
        p.on(CHROME).tube([(sx * hw, 0.02, -0.5), (sx * (hw + 0.02), 0.13, -0.44), (sx * (hw + 0.02), 0.13, 0.3), (sx * hw, 0.02, 0.36)], 0.011, seg=6)  # Seitengitter
        p.on(CHROME).tube([(sx * (hw + 0.02), 0.075, -0.46), (sx * (hw + 0.02), 0.075, 0.32)], 0.008, seg=5)
        for z in (-hl - 0.1, hl + 0.1):  # Griffe
            p.on(BLACK).tube([(sx * 0.24, 0.0, z), (sx * 0.24, 0.0, z + math.copysign(0.1, z))], 0.024, seg=8)
    for z in (-hl, -0.5, 0.0, 0.5, hl):
        p.on(FRAME).tube([(-hw + 0.02, -0.005, z), (hw - 0.02, -0.005, z)], 0.015, seg=6)
    for za, zb in ((-0.95, -0.36), (-0.35, 0.24), (0.25, 0.95)):  # dreiteilige Matratze
        p.on(PAD).rbox((0.56, 0.085, zb - za), (0, 0.056, (za + zb) / 2), 0.035)
        p.on(0x3d454e).rbox((0.3, 0.012, zb - za - 0.12), (0, 0.096, (za + zb) / 2), 0.004)
    p.on(WHITE).rbox((0.42, 0.08, 0.27), (0, 0.13, 0.78), 0.036)
    box(p, BELT, -0.12, 0.12, -0.12, -0.03, 0.55, 0.85, 0.03)  # Tasche unter dem Kopfende
    return p.skins


def belts():
    """Drei Gurte über dem Liegenden, dazu die hochgeklappte Decke an den Beinen."""
    p = Teile()
    for z, h in ((0.42, 0.27), (-0.02, 0.325), (-0.5, 0.3)):
        arc = [(-0.31, 0.02), (-0.29, 0.12 + h * 0.4), (-0.19, 0.1 + h * 0.95), (0, 0.105 + h), (0.19, 0.1 + h * 0.95), (0.29, 0.12 + h * 0.4), (0.31, 0.02)]
        p.on(BELT).grid([[(x, y, z + d) for x, y in arc] for d in (-0.027, 0.027)], lambda q: (q[0], q[1] - 0.1, 0))
        p.on(CHROME).rbox((0.07, 0.018, 0.075), (0.06, 0.11 + h, z), 0.006)
    rows = [[(u * 0.34, 0.03, -1.05) for u in (-1, -0.85, -0.6, -0.3, 0, 0.3, 0.6, 0.85, 1)]]  # am Fußende heruntergeschlagen
    for k in range(9):  # Decke bis zur Brust
        z = lerp(-1.0, 0.12, k / 8)
        h = curve([(-1.0, 0.27), (-0.86, 0.3), (-0.45, 0.255), (-0.1, 0.28), (0.12, 0.26)], z)
        rows.append([(u * 0.34, 0.03 + (0.075 + h) * (1 - abs(u) ** 3.2) + 0.012 * math.sin(k * 2.1 + u * 7), z) for u in (-1, -0.85, -0.6, -0.3, 0, 0.3, 0.6, 0.85, 1)])
    p.on(0x9fb8c8).grid(rows, lambda q: (q[0], 0.35, 0))
    return p.skins


def legs():
    """Scherenbeine mit Einheitshöhe (y -0,5 bis 0,5); das Spiel streckt sie auf die Arbeitshöhe."""
    p = Teile()
    for sx in (-1, 1):
        x = sx * 0.25
        for a, d in ((1, 0.0), (-1, 0.035)):
            p.on(CHROME).tube([(x - sx * d, 0.5, a * 0.72), (x - sx * d, -0.5, -a * 0.6)], 0.017, seg=6)
        p.on(BLACK).tube([(x + sx * 0.012, 0, 0.06), (x - sx * 0.05, 0, 0.06)], 0.028, seg=8)
    for z, y in ((0.6, -0.5), (-0.6, -0.5), (0.36, 0.23), (-0.36, 0.23)):
        p.on(CHROME).tube([(-0.25, y, z), (0.25, y, z)], 0.013, seg=5)
    return p.skins


def casters():
    p = Teile()
    for sx in (-1, 1):
        for z in (-0.6, 0.6):
            p.on(0x1a1a1c).tube([(sx * 0.25 - 0.02, 0.075, z), (sx * 0.25 + 0.02, 0.075, z)], 0.075, seg=14)
            p.on(CHROME).tube([(sx * 0.25 - 0.024, 0.075, z), (sx * 0.25 + 0.024, 0.075, z)], 0.03, seg=8)
            for d in (-0.03, 0.03):
                p.on(GREY).tube([(sx * 0.25 + d, 0.075, z), (sx * 0.25 + d * 0.6, 0.17, z)], 0.01, seg=5)
    return p.skins


def sheet():
    """Tuch über einem Toten (Kopf bei -z): folgt Kopf, Brust, Knien und Füßen, am Rand mit Falten."""
    p = Teile()
    ridge = lambda z: curve([(-1.12, 0.03), (-1.0, 0.2), (-0.86, 0.285), (-0.72, 0.21), (-0.62, 0.2), (-0.42, 0.285), (-0.1, 0.25), (0.15, 0.24), (0.5, 0.19), (0.75, 0.16), (0.9, 0.27), (1.0, 0.24), (1.1, 0.03)], z)
    wide = lambda z: curve([(-1.12, 0.5), (-0.85, 0.42), (-0.5, 0.56), (0.0, 0.52), (0.6, 0.44), (1.1, 0.46)], z)
    rows = []
    nz, nu = 34, 20
    for k in range(nz + 1):
        z = lerp(-1.12, 1.1, k / nz)
        row = []
        for i in range(nu + 1):
            u = i / nu * 2 - 1
            a = abs(u)
            fold = 0.02 * a * math.sin(z * 13 + u * 5) + 0.012 * a * math.sin(z * 29 - u * 9)
            h = ridge(z) * (1 - min(1, a * 1.12) ** 2.6) + 0.012 + fold * (0.5 + ridge(z))
            row.append((u * wide(z) + 0.03 * a * math.sin(z * 17 + 2 * u), max(0.008, h), z + 0.02 * math.sin(u * 8) * (1 if k in (0, nz) else 0)))
        rows.append(row)
    p.on(0xe2e0d8).grid(rows, lambda q: (q[0] * 0.6, 0.4, 0))
    return p.skins


def bag():
    """Notfallrucksack, Boden bei y = 0, Vorderseite +z."""
    p = Teile()
    p.on(0xc81e1e).rbox((0.36, 0.44, 0.2), (0, 0.22, 0), 0.06)
    p.on(0xa81616).rbox((0.28, 0.2, 0.08), (0, 0.15, 0.12), 0.035)
    p.on(0xe4e8ea).rbox((0.365, 0.035, 0.205), (0, 0.3, 0), 0.012)
    for w, h in ((0.12, 0.04), (0.04, 0.12)):
        p.on(WHITE).rbox((w, h, 0.012), (0, 0.16, 0.162), 0.003)
    p.on(BLACK).tube([(-0.05, 0.43, 0), (-0.045, 0.485, 0), (0.045, 0.485, 0), (0.05, 0.43, 0)], 0.013, seg=6)
    for sx in (-1, 1):
        p.on(BLACK).tube([(sx * 0.1, 0.4, -0.09), (sx * 0.12, 0.33, -0.15), (sx * 0.12, 0.14, -0.14), (sx * 0.1, 0.06, -0.09)], 0.018, seg=5, squash=(1.6, 0.6))
    return p.skins


def equipment():
    return {'Rolltrage': stretcher(), 'Rolltrage-Gurte': belts(), 'Rolltrage-Beine': legs(), 'Rolltrage-Rollen': casters(), 'Leichentuch': sheet(), 'Sanitaetsrucksack': bag()}
