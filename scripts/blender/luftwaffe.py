"""Kampfjet, bewaffneter Turboprop, Kampfhubschrauber, Rotoren und Außenlasten; `militaer.py` schreibt sie nach military.bin.

Maßstab 1, Boden bei y = 0, Nase +z. Lackteile tragen Namen, die Farbe setzt `vehicles/aircraftModels.ts`: 'paint' (Lack),
'wing', 'dark', 'under' (abgedunkelt), 'prop' dreht sich. `plates` trägt die Nabe des Propellers (y, z).
"""
import math

from autos import CY, FDARK, FGREEN, FMETAL, FRED, TAU, clamp, fin, lerp, main_gear, nose_gear, plane_wheel, positions, prism, shell, wing
from karosserie import Teile

GLASS, FRAME, BLACK, STEEL, SEAT = 0x20344a, 0x2c312c, 0x111214, 0x7c8288, 0x3a3d36
MISSILE, BAND, TIP = 0xd7d9dc, 0xc9a227, 0xc9302c


def meta(y=CY, z=0.0):
    return {'plates': [[y, z]], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 3000}


def canopy(on, rows, bars, seg=16, power=0.95, mat=GLASS):
    """Kanzel mit Rahmenspanten bei `bars` und Rahmenfuß."""
    shell(on, rows, lambda z, deg: mat, seg, power)

    def at(z):
        for a, b in zip(rows, rows[1:]):
            if a[0] <= z <= b[0]:
                t = (z - a[0]) / (b[0] - a[0])
                return [lerp(a[i], b[i], t) for i in (1, 2, 3)]
        return rows[-1][1:]
    for z in bars:
        w, y0, y1 = at(z)
        cy, h = (y0 + y1) / 2, (y1 - y0) / 2
        pts = []
        for k in range(9):
            a = k / 8 * math.pi
            c, s = math.cos(a), math.sin(a)
            pts.append(((w + 0.004) * math.copysign(abs(c) ** power, c), cy + (h + 0.004) * abs(s) ** power, z))
        on(FRAME).tube(pts, 0.022, seg=4)


def slab(skin, pts, y, th):
    """Dünne Platte aus einem Umriss (x, z)."""
    prism(skin, [(x, y - th / 2, z) for x, z in pts], [(x, y + th / 2, z) for x, z in pts])


def loft(skin, sections, caps=(True, True)):
    rings = [[(x, y, z) for x, y in r] + [(r[0][0], r[0][1], z)] for z, r in sections]
    for (z0, r0), a, b in zip(sections, rings, rings[1:]):
        cx, cy = sum(p[0] for p in r0) / len(r0), sum(p[1] for p in r0) / len(r0)
        for k in range(1, len(a)):
            q = [a[k - 1], a[k], b[k], b[k - 1]]
            e = (q[1][0] - q[0][0], q[1][1] - q[0][1])
            m = ((q[0][0] + q[1][0]) / 2 - cx, (q[0][1] + q[1][1]) / 2 - cy)
            n = (e[1], -e[0]) if e[1] * m[0] - e[0] * m[1] > 0 else (-e[1], e[0])
            skin.face(q, (n[0], n[1], 0))
    for i, use in enumerate(caps):
        if use:
            skin.face(rings[0 if i == 0 else -1][:-1], (0, 0, sections[0][0] - sections[1][0] if i == 0 else sections[-1][0] - sections[-2][0]))


def box_ring(x0, x1, y0, y1, r):
    out = []
    for cx, cy, a0 in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        out += [(cx + r * math.cos(math.radians(a0 + d)), cy + r * math.sin(math.radians(a0 + d))) for d in (0, 45, 90)]
    return out


def roundel(t, place, r=0.3):
    """Hoheitszeichen: Ring mit Stern."""
    out = t.out_of(place, 0, 0)
    pts = lambda rr, o: [place(rr * math.cos(k / 20 * TAU), rr * math.sin(k / 20 * TAU), o) for k in range(20)]
    t.on('dark').face(pts(r, 0.012), out)
    star = [place(r * (0.86 if k % 2 == 0 else 0.34) * math.sin(k / 10 * TAU), r * (0.86 if k % 2 == 0 else 0.34) * math.cos(k / 10 * TAU), 0.02) for k in range(10)]
    c = place(0, 0, 0.02)
    for k in range(10):
        t.on('under').face([c, star[k], star[(k + 1) % 10]], out)


def fighter():
    """Zweistrahliger Kampfjet: Kanzel mit Rahmen, Lufteinläufe, Vorflügel, schräge Leitwerke, Schubdüsen mit Lamellen."""
    t = Teile()
    on = t.on
    rows = [(-6.35, 0.8, 0.74, 1.66), (-5.4, 0.92, 0.7, 1.74), (-4.0, 1.0, 0.64, 1.84), (-2.0, 0.98, 0.6, 1.95), (0.0, 0.86, 0.58, 2.02), (1.6, 0.7, 0.58, 2.0), (3.0, 0.63, 0.6, 1.92),
            (4.2, 0.58, 0.64, 1.84), (5.4, 0.49, 0.72, 1.72), (6.5, 0.36, 0.84, 1.55), (7.3, 0.22, 0.96, 1.4), (7.9, 0.1, 1.08, 1.28), (8.3, 0.02, 1.16, 1.2)]

    def pick(z, deg):
        if z > 6.9:
            return 'dark'
        if 5.0 < z and 48 < deg < 132:
            return FRAME  # Blendschutz
        return 'under' if 196 < deg < 344 else 'paint'
    shell(on, rows, pick, 24, 0.92)
    on(FMETAL).tube([(0, 1.18, 8.25), (0, 1.18, 8.95)], lambda s: 0.022 if s < 0.5 else 0.01, seg=6)
    canopy(on, [(1.3, 0.1, 1.7, 2.0), (2.0, 0.34, 1.66, 2.3), (3.0, 0.44, 1.6, 2.52), (3.9, 0.42, 1.55, 2.44), (4.8, 0.3, 1.52, 2.1), (5.5, 0.06, 1.5, 1.75)], (2.0, 4.3))
    shell(on, [(-3.6, 0.12, 1.8, 1.92), (-1.6, 0.3, 1.8, 2.12), (0.4, 0.38, 1.8, 2.2), (1.5, 0.3, 1.75, 2.16), (2.0, 0.18, 1.75, 2.1)], lambda z, d: 'paint', 14)  # Rückenwulst
    for sx in (-1, 1):
        # Lufteinlauf mit Trennblech, dunkler Öffnung und abgeschrägter Lippe
        sec = lambda x0, x1, y0, y1, r: [(sx * x, y) for x, y in box_ring(x0, x1, y0, y1, r)]
        loft(on('paint'), [(-3.6, sec(0.6, 1.02, 0.72, 1.5, 0.12)), (-1.4, sec(0.6, 1.24, 0.66, 1.56, 0.14)), (1.2, sec(0.62, 1.32, 0.64, 1.58, 0.12)), (2.7, sec(0.7, 1.3, 0.68, 1.56, 0.08))], (False, False))
        on(BLACK).face([(x, y, 2.4) for x, y in sec(0.7, 1.3, 0.68, 1.56, 0.08)], (0, 0, 1))
        on('dark').tube([(x, y, 2.7) for x, y in (lambda r: r + r[:1])(sec(0.7, 1.3, 0.68, 1.56, 0.08))], 0.022, seg=4, caps=False)
        on('dark').rbox((0.03, 0.86, 0.9), (sx * 0.67, 1.12, 2.75), 0.01)
        # Flügelwurzel, Tragfläche, Klappenfugen, Randschiene
        slab(on('wing'), [(sx * 0.5, 4.7), (sx * 0.72, 4.0), (sx * 1.1, 2.2), (sx * 1.5, 1.0), (sx * 1.5, -0.5), (sx * 0.5, -0.5)], 1.36, 0.05)
        wing(on('wing'), sx, [(0.8, 1.2, 1.55, 5.2, 0.17), (2.4, 1.18, 0.05, 3.65, 0.13), (5.0, 1.14, -2.4, 1.35, 0.06)])
        for (xa, za), (xb, zb) in (((1.15, -2.75), (3.2, -3.1)), ((3.3, -3.12), (4.85, -3.38))):
            on('dark').tube([(sx * xa, 1.268, za), (sx * xb, 1.225 if xb < 4 else 1.185, zb)], 0.012, seg=3)
        on('dark').tube([(sx * 3.25, 1.24, -3.1), (sx * 3.25, 1.18, -3.75)], 0.012, seg=3)
        on('dark').tube([(sx * 5.06, 1.12, -3.8), (sx * 5.06, 1.12, -2.0)], 0.055, seg=6)
        on(MISSILE).tube([(sx * 5.17, 1.1, -3.9), (sx * 5.17, 1.1, -1.75), (sx * 5.17, 1.1, -1.5)], lambda s: 0.06 if s < 0.8 else 0.01, seg=8)
        for g in range(4):
            a = g / 4 * TAU + TAU / 8
            for z, h in ((-3.75, 0.17), (-2.1, 0.12)):
                p = (sx * 5.17, 1.1)
                d = (math.cos(a), math.sin(a))
                q = [(p[0], p[1], z + 0.18), (p[0] + d[0] * h, p[1] + d[1] * h, z), (p[0] + d[0] * h, p[1] + d[1] * h, z - 0.1), (p[0], p[1], z - 0.1)]
                on(STEEL).face(q, (-d[1], d[0], 0))
                on(STEEL).face(q, (d[1], -d[0], 0))
        roundel(t, lambda u, v, o, sx=sx: (sx * 3.3 + u, 1.275 - (0.045 if sx else 0) + o + 0.015, -2.1 + v), 0.42)
        # Höhenleitwerk, schräges Seitenleitwerk
        wing(on('wing'), sx, [(0.85, 1.12, -4.7, 2.1, 0.1), (3.0, 1.04, -6.35, 0.85, 0.04)])
        for mat, st in (('paint', [(1.55, -3.2, 2.9), (2.9, -4.6, 1.9)]), ('dark', [(2.9, -4.6, 1.9), (3.6, -5.35, 1.35), (3.78, -5.6, 1.0)])):
            c, s = math.cos(math.radians(20)), math.sin(math.radians(20))
            on(mat).moved(lambda: fin(on(mat), st, 0.075), lambda x, y, z: (sx * 0.72 + x * c + sx * (y - 1.6) * s, 1.6 + (y - 1.6) * c - sx * x * s, z))
        # Schubdüse mit Lamellen
        nx, ny = sx * 0.43, 1.2
        on(STEEL).tube([(nx, ny, -6.25), (nx, ny, -6.7), (nx, ny, -7.3)], lambda s: 0.46 if s < 0.1 else 0.43 if s < 0.7 else 0.32, seg=20, caps=False)
        for k in range(20):
            a = k / 20 * TAU
            on(FRAME).tube([(nx + 0.435 * math.cos(a), ny + 0.435 * math.sin(a), -6.68), (nx + 0.325 * math.cos(a), ny + 0.325 * math.sin(a), -7.3)], 0.013, seg=3, caps=False)
        on(BLACK).face([(nx + 0.4 * math.cos(k / 16 * TAU), ny + 0.4 * math.sin(k / 16 * TAU), -6.8) for k in range(16)], (0, 0, -1))
        on(FMETAL).tube([(nx + 0.22 * math.cos(k / 12 * TAU), ny + 0.22 * math.sin(k / 12 * TAU), -6.84) for k in range(13)], 0.02, seg=4, caps=False)
        on(FRAME).tube([(nx + 0.32 * math.cos(k / 16 * TAU), ny + 0.32 * math.sin(k / 16 * TAU), -7.3) for k in range(17)], 0.022, seg=4, caps=False)
        # Zurrlinien, Fahrwerksklappen, Nummer
        on('dark').rbox((0.03, 0.42, 1.0), (sx * 1.02, 0.5, -1.8), 0.012)
        on('dark').rbox((0.02, 0.36, 0.8), (sx * 0.24, 0.52, 4.5), 0.01)
        t.text('dark', lambda u, y, o, sx=sx: (sx * (0.52 + (5.4 - u) * 0.065 + o), y, u), '214', 5.0, 1.32, 0.34, 0.03, -sx)
        on('dark').rbox((0.02, 0.09, 0.5), (sx * 0.74, 1.62, 0.9), 0.008)
    positions(on, 5.1, 1.17, -2.2)
    on('dark').rbox((0.03, 0.22, 0.26), (0, 2.26, -0.5), 0.01)
    on('dark').rbox((0.025, 0.16, 0.2), (0, 0.52, 2.8), 0.01)
    nose_gear(on, 4.6, 0.75)
    on(0xf4f1dc).ellipsoid((0, 0.62, 4.68), (0.07, 0.07, 0.04), 8, 4)
    main_gear(on, 1.4, -1.8, 0.75)
    return meta(), t.skins


def turboprop():
    """Bewaffneter Schulterdecker mit Turbine: lange Nase mit Auspuffen, Kabinenfenster, Schiebetür, Flügelstreben, Sensorkugel."""
    t = Teile()
    on = t.on
    rows = [(-7.2, 0.05, 1.45, 1.6), (-6.0, 0.24, 1.2, 1.78), (-4.4, 0.52, 0.85, 2.0)]
    zs = [-3.0, -2.5, -2.05, -1.6, -1.15, -0.7, -0.25, 0.2, 0.65, 1.1]
    rows += [(z, 0.82, 0.52, 2.5 if z > -1.6 else lerp(2.22, 2.5, clamp((z + 3.0) / 1.4))) for z in zs]
    rows += [(1.75, 0.82, 0.52, 2.54), (2.55, 0.78, 0.54, 2.06), (3.6, 0.66, 0.6, 1.88), (4.9, 0.52, 0.7, 1.72), (6.0, 0.4, 0.82, 1.58)]

    def pick(z, deg):
        side = deg if deg < 90 else 180 - deg if deg < 180 else -1
        if 1.75 < z < 2.55 and 28 < side:
            return GLASS
        if 1.1 < z < 1.75 and 12 < side < 62:
            return GLASS
        k = round((z + 2.275) / 0.45, 3)
        if -2.1 < z < 1.0 and 14 < side < 44 and int(k) % 2 == 0:
            return GLASS
        if 2.6 < z and 48 < deg < 132:
            return FRAME
        return 'under' if 200 < deg < 340 else 'paint'
    shell(on, rows, pick, 24, 0.78)
    for x in (-0.38, 0.0, 0.38):  # Scheibenrahmen
        on(FRAME).tube([(x, 2.09 - abs(x) * 0.08, 2.52), (x, 2.55 - abs(x) * 0.06, 1.78)], 0.022, seg=4)
    for sx in (-1, 1):
        wing(on('wing'), sx, [(0.2, 2.6, 1.35, 1.95, 0.22), (3.6, 2.66, 1.25, 1.75, 0.18), (6.8, 2.73, 1.1, 1.35, 0.12), (7.9, 2.77, 0.85, 0.85, 0.06)])
        on('dark').tube([(sx * 0.95, 2.7, -0.12), (sx * 4.0, 2.73, -0.1), (sx * 7.4, 2.78, 0.05)], 0.012, seg=3)
        on('paint').tube([(sx * 0.74, 0.85, 0.45), (sx * 3.3, 2.58, 0.45)], 0.06, seg=8, squash=(0.6, 1.9))
        on(STEEL).tube([(sx * 0.5, 1.05, 4.7), (sx * 0.72, 1.0, 4.5), (sx * 0.8, 0.98, 4.1)], 0.1, seg=9)
        on(BLACK).ellipsoid((sx * 0.803, 0.98, 4.09), (0.075, 0.075, 0.03), 8, 4)
        side = lambda u, y, o, sx=sx: (sx * (0.822 + o), y, u)
        for a, b in (((-2.05, 0.8), (-2.05, 2.1)), ((-0.7, 0.8), (-0.7, 2.1)), ((-2.05, 0.8), (-0.7, 0.8)), ((1.1, 0.8), (1.1, 1.75)), ((1.75, 0.8), (1.75, 1.75))):
            on('dark').tube([side(*a, 0.0), side(*b, 0.0)], 0.013, seg=3)
        on(FMETAL).tube([side(-2.1, 0.74, 0.02), side(0.0, 0.74, 0.02)], 0.018, seg=4)
        roundel(t, lambda u, v, o, sx=sx: side(-1.38 + u * -sx, 1.3 + v, o), 0.24)
        roundel(t, lambda u, v, o, sx=sx: (sx * 5.2 + u, 2.83 + o, 0.45 + v), 0.42)
        t.text('dark', lambda u, y, o, sx=sx: (sx * (lerp(0.52, 0.24, clamp((-4.4 - u) / 1.6)) + 0.02 + o), y, u), 'LW-08', -4.65, 1.5, 0.3, 0.02, -sx)
        for z in (3.0, 3.35, 3.7):
            on('dark').rbox((0.02, 0.24, 0.05), (sx * (0.725 - (z - 3.0) * 0.1), 1.35, z), 0.006)
        wing(on('wing'), sx, [(0.1, 1.72, -5.9, 1.4, 0.1), (2.2, 1.72, -6.25, 1.0, 0.07), (3.0, 1.72, -6.5, 0.65, 0.04)])
    positions(on, 7.92, 2.77, 0.45)
    fin(on('paint'), [(1.7, -5.2, 2.0), (3.1, -6.15, 1.2), (3.3, -6.3, 1.05)])
    fin(on('dark'), [(3.3, -6.3, 1.05), (3.75, -6.65, 0.7)], 0.085)
    on(FRED).ellipsoid((0, 3.8, -7.0), (0.05, 0.07, 0.11), 8, 4)
    on(FRAME).ellipsoid((0, 0.42, 2.9), (0.24, 0.24, 0.24), 14, 9)  # Sensorkugel
    on(GLASS).ellipsoid((0, 0.4, 3.08), (0.11, 0.11, 0.08), 10, 5)
    on('dark').tube([(0, 0.6, 2.9), (0, 0.5, 2.9)], 0.17, seg=12)
    on(BLACK).rbox((0.5, 0.2, 0.05), (0, 0.8, 5.98), 0.04)
    for z in (-0.4, -1.6):
        on('dark').rbox((0.02, 0.24, 0.16), (0, 2.85 if z > -1 else 2.6, z), 0.008)
    nose_gear(on, 4.1, 0.7)
    main_gear(on, 1.4, -0.3, 0.72)
    hub = 6.35
    on('dark').tube([(0, CY, hub - 0.4), (0, CY, hub - 0.15), (0, CY, hub + 0.15), (0, CY, hub + 0.42)], lambda s: 0.34 * (1.0 if s < 0.2 else 0.9 if s < 0.5 else 0.6 if s < 0.9 else 0.06), seg=16)
    blades = on('prop')
    for k in range(4):
        a = k / 4 * TAU
        d, n = (-math.sin(a), math.cos(a)), (math.cos(a), math.sin(a))
        for side in (-1, 1):
            rows = [[(d[0] * r + n[0] * w * u, d[1] * r + n[1] * w * u, side * 0.02 * (1 - u * u) + lerp(0.09, 0.02, r / 1.14) * u) for u in (-1, 0, 1)] for r, w in ((0.2, 0.06), (0.42, 0.12), (0.92, 0.13), (1.1, 0.1), (1.14, 0.04))]
            blades.grid(rows, (0, 0, side))
    return meta(CY, hub), t.skins


def gunship():
    """Kampfhubschrauber: zwei Sitze hintereinander, Triebwerke außen, Kinnkanone, Sensorkopf."""
    t = Teile()
    on = t.on
    rows = [(-2.9, 0.26, 1.4, 2.05), (-2.0, 0.52, 1.02, 2.25), (-0.8, 0.6, 0.78, 2.3), (0.5, 0.6, 0.72, 1.95), (1.5, 0.55, 0.74, 1.72), (2.3, 0.47, 0.8, 1.55), (2.85, 0.36, 0.9, 1.42), (3.1, 0.2, 1.02, 1.3)]
    shell(on, rows, lambda z, deg: 'belly' if 212 < deg < 328 else 'paint', 20, 0.7)
    # Stufenkanzel aus ebenen Scheiben, Rahmen auf jeder Kante
    sec = lambda w0, w1, y0, y1: [(-w0, y0), (w0, y0), (w1, y1), (-w1, y1)]
    cab = [(-0.75, sec(0.5, 0.34, 1.75, 2.42)), (-0.3, sec(0.55, 0.42, 1.7, 2.62)), (0.55, sec(0.56, 0.42, 1.6, 2.58)), (0.95, sec(0.55, 0.42, 1.55, 2.2)), (1.75, sec(0.52, 0.38, 1.45, 2.12)), (2.45, sec(0.44, 0.34, 1.4, 1.56))]
    loft(on(GLASS), cab)
    for z, r in cab[1:-1]:
        on('dark').tube([(x, y, z) for x, y in (r[1], r[2], r[3], r[0])], 0.026, seg=5)
    for i in range(4):
        on('dark').tube([(r[i][0], r[i][1], z) for z, r in cab], 0.028, seg=5)
    # Triebwerke, Mastverkleidung, Mast
    shell(on, [(-2.3, 0.14, 2.1, 2.42), (-1.5, 0.46, 2.1, 2.72), (-0.4, 0.5, 2.1, 2.8), (0.25, 0.3, 2.1, 2.66)], lambda z, d: 'paint', 16, 0.75)
    on(FMETAL).tube([(0, 2.7, 0), (0, 3.02, 0)], 0.11, seg=12)
    on(FRAME).tube([(0, 2.78, 0), (0, 2.86, 0)], 0.24, seg=16)
    for sx in (-1, 1):
        ex = sx * 0.78
        on('paint').tube([(ex, 2.2, -2.1), (ex, 2.22, -1.7), (ex, 2.22, -0.5), (ex, 2.2, -0.2)], lambda s: 0.24 if s < 0.1 else 0.33 if s < 0.95 else 0.27, seg=16, squash=(1, 1.05))
        on(BLACK).ellipsoid((ex, 2.2, -0.2), (0.21, 0.22, 0.05), 14, 4)
        on(FMETAL).ellipsoid((ex, 2.2, -0.16), (0.08, 0.08, 0.1), 8, 5)
        on('dark').rbox((0.42, 0.36, 0.5), (sx * 0.92, 2.24, -2.2), 0.05)
        on(BLACK).rbox((0.32, 0.26, 0.02), (sx * 0.94, 2.24, -2.455), 0.03)
        for z in (-1.5, -1.0):
            on('dark').tube([(ex + 0.336 * math.cos(math.radians(d)), 2.22 + 0.35 * math.sin(math.radians(d)), z) for d in range(-90, 271, 24)], 0.01, seg=3, caps=False)
        # seitliche Ausrüstungskästen
        loft(on('paint'), [(-2.1, [(sx * x, y) for x, y in box_ring(0.4, 0.62, 1.05, 1.3, 0.05)]), (-1.6, [(sx * x, y) for x, y in box_ring(0.4, 0.84, 0.86, 1.36, 0.1)]), (1.2, [(sx * x, y) for x, y in box_ring(0.4, 0.8, 0.86, 1.34, 0.1)]), (2.1, [(sx * x, y) for x, y in box_ring(0.38, 0.55, 0.98, 1.24, 0.05)])])
        # Hauptfahrwerk, Tür- und Wartungsfugen, Kennung
        on('paint').tube([(sx * 0.62, 1.0, 0.75), (sx * 0.98, 0.4, 0.45)], 0.08, seg=8)
        plane_wheel(on, sx * 1.02, 0.35, 0.45, 0.35, 0.22)
        side = lambda u, y, o, sx=sx: (sx * (lerp(0.4, 0.2, clamp((-2.9 - u) / 3.4)) + o), y, u)
        t.text('dark', side, 'HEER', -3.55, 1.88, 0.26, 0.02, -sx)
        wing(on('wing'), sx, [(0.1, 1.98, -5.9, 0.8, 0.08), (1.55, 1.98, -6.05, 0.6, 0.05)])
    on('paint').tube([(0, 1.78, -2.5), (0, 1.86, -4.2), (0, 2.02, -6.9)], lambda s: 0.42 - 0.24 * s, seg=16, squash=(0.85, 1.1))
    fin(on('paint'), [(1.9, -6.0, 1.4), (3.0, -6.75, 0.95), (3.4, -6.95, 0.8)], 0.09)
    fin(on('dark'), [(1.35, -6.75, 0.6), (1.95, -6.2, 1.1)], 0.07)
    on(FRED).ellipsoid((0, 3.42, -7.3), (0.05, 0.06, 0.09), 8, 4)
    on(FMETAL).tube([(0, 1.7, -5.0), (0, 0.55, -5.7)], 0.05, seg=6)  # Heckrad
    plane_wheel(on, 0, 0.24, -5.75, 0.24, 0.16)
    on(FMETAL).tube([(-0.12, 0.24, -5.75), (-0.1, 0.55, -5.7), (0.1, 0.55, -5.7), (0.12, 0.24, -5.75)], 0.03, seg=5)
    # Kinnkanone, Sensorkopf
    on('dark').tube([(0, 0.8, 1.55), (0, 0.58, 1.55)], 0.24, seg=14)
    on(FRAME).rbox((0.24, 0.24, 0.6), (0, 0.5, 1.6), 0.05)
    on(BLACK).tube([(0, 0.48, 1.85), (0, 0.48, 3.0)], 0.035, seg=8)
    on(BLACK).tube([(0, 0.48, 2.9), (0, 0.48, 3.08)], 0.052, seg=8)
    on(FRAME).tube([(-0.32, 1.1, 3.15), (0.32, 1.1, 3.15)], 0.18, seg=14)
    for x, r in ((-0.18, 0.1), (0.16, 0.12)):
        on(GLASS).ellipsoid((x, 1.1, 3.3), (r, r, 0.05), 12, 5)
    on(FRAME).ellipsoid((0, 1.42, 3.0), (0.16, 0.14, 0.18), 10, 6)
    on(FMETAL).tube([(0.3, 1.45, 2.7), (0.36, 1.5, 3.2)], 0.014, seg=5)
    return meta(), t.skins


def stub_wings():
    """Stummelflügel mit Raketenbehältern und Lenkflugkörpern (Kampf- und Transporthubschrauber)."""
    t = Teile()
    on = t.on
    for sx in (-1, 1):
        wing(on('wing'), sx, [(0.5, 1.55, 0.35, 1.25, 0.16), (2.35, 1.45, 0.2, 0.95, 0.11)])
        for x in (1.3, 1.95):
            on('dark').rbox((0.08, 0.2, 0.7), (sx * x, 1.38, -0.25), 0.02)
        px, py = sx * 1.95, 1.08
        on('dark').tube([(px, py, -1.1), (px, py, -0.95), (px, py, 0.55), (px, py, 0.62)], lambda s: 0.2 if s in (0, 1) else 0.24, seg=16)
        for r, n in ((0.0, 1), (0.085, 6), (0.165, 12)):
            for k in range(n):
                a = k / n * TAU
                on(BLACK).ellipsoid((px + r * math.cos(a), py + r * math.sin(a), 0.622), (0.031, 0.031, 0.008), 6, 3)
        for dx in (-0.14, 0.14):  # Lenkflugkörper im Viererpack
            for dy in (-0.13, 0.13):
                q = (sx * 1.3 + dx, 1.08 + dy)
                on(FRAME).tube([(*q, -1.0), (*q, 0.45), (*q, 0.62)], lambda s: 0.085 if s < 0.95 else 0.03, seg=8)
                on(BAND).tube([(*q, 0.2), (*q, 0.25)], 0.088, seg=8, caps=False)
        on('dark').rbox((0.1, 0.1, 1.2), (sx * 1.3, 1.08, -0.3), 0.01)
    positions(on, 2.37, 1.45, -0.15)
    return meta(), t.skins


def rotor(n=4, r=5.5):
    """Hauptrotor (Ursprung am Mast): Nabe mit Blattgriffen und Gelenkstangen, Blätter mit Profil, leicht hängend, gelbe Spitzen."""
    t = Teile()
    on = t.on
    on(FMETAL).tube([(0, -0.3, 0), (0, 0.16, 0)], 0.09, seg=10)
    on(STEEL).tube([(0, -0.05, 0), (0, 0.07, 0)], 0.24, seg=14)
    on(FDARK).ellipsoid((0, 0.14, 0), (0.17, 0.09, 0.17), 12, 6)
    for k in range(n):
        a = k / n * TAU
        rot = lambda x, y, z, a=a: (x * math.cos(a) + z * math.sin(a), y, -x * math.sin(a) + z * math.cos(a))
        droop = lambda z: 0.02 - 0.16 * (z / r) ** 2
        on(STEEL).tube([rot(0, 0.01, 0.15), rot(0, 0.015, 0.75)], 0.055, seg=8, squash=(1.5, 0.8))
        on(FMETAL).tube([rot(0.14, -0.22, 0.1), rot(0.14, 0.0, 0.42)], 0.02, seg=5)
        prof = [(-0.17, 0.0), (-0.09, 0.028), (0.17, 0.004), (0.17, -0.004), (-0.09, -0.016)]
        prof += prof[:1]
        zs = [0.62, 0.95, 3.0, r - 0.38, r]
        rings = [[rot(x * (0.45 if z < 0.7 else 1.0 if z < r - 0.1 else 0.7) + (0 if z < r - 0.1 else 0.04), droop(z) + y, z) for x, y in prof] for z in zs]
        for i in range(1, len(rings)):
            mat = BAND if i == len(rings) - 1 else FDARK
            for j in range(1, len(prof)):
                up = (prof[j][1] + prof[j - 1][1]) / 2
                e = rot((prof[j][0] + prof[j - 1][0]) / 2, 0, 0)
                on(mat).face([rings[i - 1][j - 1], rings[i - 1][j], rings[i][j], rings[i][j - 1]], (e[0] * 0.2, up * 20 + 1e-4, e[2] * 0.2))
        on(BAND).face(rings[-1][:-1], rot(0, 0, 1))
    return meta(), t.skins


def tail_rotor():
    """Heckrotor (Ursprung an der Nabe, dreht um x)."""
    t = Teile()
    on = t.on
    on(FMETAL).tube([(-0.16, 0, 0), (0.14, 0, 0)], 0.055, seg=8)
    on(STEEL).tube([(0.05, 0, 0), (0.15, 0, 0)], 0.1, seg=10)
    for k in range(4):
        a = k / 4 * TAU + 0.3
        rot = lambda x, y, z, a=a: (x, y * math.cos(a) - z * math.sin(a), y * math.sin(a) + z * math.cos(a))
        for s in (-1, 1):
            for mat, y0, y1 in ((FDARK, 0.12, 0.54), (BAND, 0.54, 0.66)):
                rows = [[rot(0.1 + s * 0.012 * (1 - u * u) + u * 0.02, y, u * (0.05 if y < 0.2 else 0.085)) for u in (-1, 0, 1)] for y in (y0, y1)]
                on(mat).grid(rows, (s, 0, 0))
    return meta(), t.skins


def missile():
    """Luft-Boden-Rakete (Ursprung in der Mitte): Suchkopf, gelber Ring, Flügel und Heckflossen."""
    t = Teile()
    on = t.on
    on(MISSILE).tube([(0, 0, -1.0), (0, 0, 1.05)], 0.13, seg=12)
    on(TIP).tube([(0, 0, 1.05), (0, 0, 1.25), (0, 0, 1.4), (0, 0, 1.5)], lambda s: 0.13 if s < 0.1 else 0.115 if s < 0.6 else 0.08 if s < 0.9 else 0.015, seg=12)
    for z in (0.55, -0.35):
        on(BAND).tube([(0, 0, z), (0, 0, z + 0.06)], 0.133, seg=12, caps=False)
    on(BLACK).tube([(0, 0, -1.03), (0, 0, -0.98)], 0.09, seg=10)
    for k in range(4):
        a = k / 4 * TAU + TAU / 8
        d = (math.cos(a), math.sin(a))
        for z0, z1, z2, h in ((0.35, -0.1, -0.25, 0.3), (-0.65, -0.88, -0.98, 0.28)):
            q = [(d[0] * 0.12, d[1] * 0.12, z0), (d[0] * h, d[1] * h, z1), (d[0] * h, d[1] * h, z2), (d[0] * 0.12, d[1] * 0.12, z2)]
            for s in (-1, 1):
                on(STEEL).face([(x - d[1] * 0.008 * s, y + d[0] * 0.008 * s, z) for x, y, z in q], (-d[1] * s, d[0] * s, 0))
    return meta(), t.skins


def pylon():
    """Aufhängung unter dem Flügel (Ursprung = Mitte der Rakete)."""
    t = Teile()
    prism(t.on(FRAME), [(-0.04, y, z) for z, y in ((-0.5, 0.13), (0.42, 0.13), (0.62, 0.42), (-0.6, 0.42))], [(0.04, y, z) for z, y in ((-0.5, 0.13), (0.42, 0.13), (0.62, 0.42), (-0.6, 0.42))])
    t.on(STEEL).rbox((0.12, 0.05, 0.9), (0, 0.14, 0), 0.015)
    return meta(), t.skins


def luft():
    return {'Luft-jet': fighter(), 'Luft-prop': turboprop(), 'Luft-heli': gunship(), 'Luft-stummel': stub_wings(), 'Luft-rotor': rotor(), 'Luft-heckrotor': tail_rotor(), 'Luft-rakete': missile(), 'Luft-pylon': pylon()}
