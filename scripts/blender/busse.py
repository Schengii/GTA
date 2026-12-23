"""Linienbus, Reisebus und Shuttlebus. Wird von `nutzfahrzeuge.py` aufgerufen.

Maße folgen `busShape` und `busSeats` (vehicles/heavyBody.ts, serviceBody.ts). Die gleitenden Türflügel, ihre Rahmen und die
Fahrgäste setzt das Spiel; hier bleiben die Türöffnungen (rechts, -x) offen.
"""
import math

from autos import BLACK, CHROME, LINING, SEAM, SEAT, TAU, TRIM, curve, lerp
from karosserie import ALU, GREY, RUBBER, WHITE, YELLOW, Body, Teile, headlight

CLOTH, FLOOR, WALL = 0x2a4a86, 0x4a5058, 0xc9ccd0
ORANGE = 0xe8902a


def tail(b, sx, d0, d1, y0, y1):
    """Heckleuchten als runde Einsätze in schwarzer Blende: Brems-/Schlusslicht, Blinker, Rückfahrlicht."""
    r, u = b.r, sx * (d0 + d1) / 2
    w = d1 - d0
    b.panel(BLACK, r, u, (y0 + y1) / 2, w, y1 - y0, 0.05, 0.01, TRIM, 0.01)
    n = 4
    with b.of('tailL' if sx > 0 else 'tailR'):
        for k, m in enumerate(('tail', 'tail', 'amber', WHITE)):
            y = lerp(y1, y0, (k + 0.5) / n)
            s = min(w, (y1 - y0) / n) * 0.8
            b.panel(CHROME, r, u, y, s, s, s * 0.48, 0.016)
            b.panel(m, r, u, y, s * 0.86, s * 0.86, s * 0.42, 0.02, None, 0, 0.012)
            lamp = {0: 'brake', 1: 'brake', 2: 'blinkL' if sx > 0 else 'blinkR'}.get(k)
            if lamp:
                b.panel(lamp, r, u, y, s * 0.88, s * 0.88, s * 0.43, 0.034)


def seats(L, doors):
    """Sitzreihen wie `busSeats`: (Seite, z)."""
    out = []
    for sx in (-1, 1):
        z = -L * 0.38
        while z <= L * 0.3 + 1e-9:
            if sx > 0 or not any(abs(z - dz) < dw / 2 + 0.3 for dz, dw in doors):
                out.append((sx, z))
            z += 1.05
    return out


def bus(L, W, H, kind):
    city, coach, shuttle = kind == 'linie', kind == 'reise', kind == 'shuttle'
    bot, T = 0.32, 0.45 + H
    lo, hi = 0.45 + H * 0.42, T - 0.22
    front_lo = lo - 0.34
    zF, zR, hw = L / 2 - 0.02, -L / 2 + 0.02, W / 2
    doors = [(L / 2 - 0.95, 1.15), (-L * 0.06, 1.25)]
    axles = [min(L * 0.27, L / 2 - 2.145), -L * 0.3]
    edges = sorted(e for z, w in doors for e in (z - w / 2, z + w / 2))
    first, last, P = zF - 0.5, zR + 0.45, 0.05
    n = round((first - last) / (1.75 if coach else 1.35))
    posts = [z for z in (lerp(last, first, k / n) for k in range(1, n)) if not any(abs(z - dz) < dw / 2 + 0.14 for dz, dw in doors)]
    ledge = hi - 0.1  # Unterkante der Zielanzeige

    front = lambda y: curve([(bot, -0.07), (0.42, -0.01), (0.6, 0.0), (front_lo, -0.02), (lo, -0.045), (hi, -0.17 if not coach else -0.3), (T - 0.12, -0.21 if not coach else -0.38),
                             (T - 0.06, -0.28 if not coach else -0.48), (T - 0.02, -0.4 if not coach else -0.62), (T, -0.6 if not coach else -0.85)], y)
    rear = lambda y: curve([(bot, 0.04), (0.5, 0.0), (lo, 0.0), (hi, 0.05), (T - 0.1, 0.08), (T - 0.03, 0.14), (T, 0.26)], y)
    inset = lambda y: curve([(bot, 0.03), (0.5, 0.0), (lo, 0.0), (hi, 0.045), (T - 0.12, 0.06), (T - 0.06, 0.1), (T - 0.02, 0.18), (T, 0.3)], y)
    in_door = lambda z: any(abs(z - dz) < dw / 2 for dz, dw in doors)

    def cell(seg, y, z, sx=0):
        if y < 0.5 and seg != 'S':
            return TRIM
        if seg == 'F':
            return 'glass' if front_lo < y < ledge else BLACK if ledge < y < T - 0.12 else 'paint'
        if seg == 'C' and front_lo < y < T - 0.12:
            return BLACK if y > ledge or y < lo else 'glass'
        if seg == 'S' and lo < y < hi:
            return BLACK if z < last or any(abs(z - q) < P for q in posts) else 'glass'
        if seg == 'D' and lo < y < hi:
            return BLACK
        return 'paint'

    ys = [bot, 0.36, 0.42, 0.5, 0.62, 0.8, front_lo, lo, lerp(lo, ledge, 0.33), lerp(lo, ledge, 0.67), ledge, hi, T - 0.16, T - 0.12, T - 0.09, T - 0.06, T - 0.04, T - 0.02, T - 0.008, T]
    zs = [first, last, *edges, *(q + d for q in posts for d in (-P, P))]
    b = Body(W, zF, zR, ys, zs, front, inset, rear, axles, 0.56, 0.45, rF=0.2, rR=0.14, bow=0.1, piv=zF - 0.4, crown=0.04, cell=cell, lean=0.03, yLean=lo, flare=0.02)
    b.panes = 'vorn'
    b.gap = lambda sx, seg, y, z: seg == 'S' and sx < 0 and 0.62 < y < hi and in_door(z)
    b.build()
    f, r = b.f, b.r
    a = lambda y: hw - b.inset(y) - b.rF
    # Frontscheibe: Gummi, geteilte Wischer, Zielanzeige, Emblem
    b.on(RUBBER).tube([f(a(front_lo) * k / 5, front_lo, 0.002) for k in range(-5, 6)], 0.016, seg=5)
    word = {'linie': '12 HAUPTBAHNHOF', 'reise': 'SONNENKÜSTE', 'shuttle': 'FLUGHAFEN'}[kind]
    b.text('amber', f, word, 0, (ledge + T - 0.12) / 2, 0.19, 0.012, 1, 1.05)
    b.panel(BLACK, f, 0, 0.46, W * 0.42, 0.09, 0.03, 0.01)
    b.panel(CHROME, f, 0, front_lo - 0.12, 0.17, 0.17, 0.08, 0.01)
    b.panel('paint', f, 0, front_lo - 0.12, 0.13, 0.13, 0.06, 0.016)
    b.line(SEAM, f, [(-a(0.8) - 0.1, 0.62), (a(0.8) + 0.1, 0.62)], 0.006)
    for sx in (-1, 1):
        s = b.s(sx)
        b.on(BLACK).tube([f(sx * 0.12, front_lo - 0.03, 0.012), f(sx * 0.35, front_lo + 0.22, 0.02), f(sx * hw * 0.66, front_lo + 0.3, 0.02)], 0.011, seg=4)
        b.on(BLACK).tube([f(sx * hw * 0.3, front_lo + 0.16, 0.022), f(sx * hw * 0.72, front_lo + 0.62, 0.02)], 0.009, seg=4)
        headlight(b, sx, (hw * 0.5, a(0.72) + b.rF * 0.95, 0.66, 0.7, 0.83, 0.9), size=(0.066, 0.058))
        b.on('head').ellipsoid(f(sx * hw * 0.6, 0.47, 0.01), (0.036, 0.036, 0.014), 10, 4)
        # Spiegel an geschwungenen Armen
        x, zm = hw + 0.03, zF + 0.2
        with b.of('mirrorL' if sx > 0 else 'mirrorR'):
            b.on(BLACK).tube([b.wrap(sx * (hw - 0.2), T - 0.14, 0.0), (sx * (hw - 0.03), T - 0.1, zF + 0.05), (sx * x, T - 0.16, zm), (sx * x, T - 0.3, zm)], 0.028, seg=6)
            b.on(BLACK).rbox((0.2, 0.42, 0.12), (sx * x, T - 0.48, zm), 0.05)
            b.on('dark').rbox((0.16, 0.24, 0.012), (sx * x, T - 0.42, zm - 0.06), 0.005)
            b.on('dark').rbox((0.16, 0.1, 0.012), (sx * x, T - 0.61, zm - 0.06), 0.005)
        with b.of(('mirrorL' if sx > 0 else 'mirrorR') + '!'):  # Stumpf des Arms
            b.on(BLACK).tube([b.wrap(sx * (hw - 0.2), T - 0.14, 0.0), (sx * (hw - 0.1), T - 0.115, zF - 0.03)], 0.028, seg=6)
        tail(b, sx, hw - 0.36, hw - 0.17, 0.74, 1.42)
        # Fensterband: Gummi oben und unten, Klappfenster
        runs = [(last, first)] if sx > 0 else [(last, edges[0] - 0.03), (edges[1] + 0.03, edges[2] - 0.03)]
        for z0, z1 in runs:
            for y in (lo, hi):
                b.on(RUBBER).tube([s(lerp(z0, z1, k / 6), y, 0.0) for k in range(7)], 0.012, seg=4)
        if city:
            bounds = [last, *posts, first]
            for z0, z1 in zip(bounds, bounds[1:]):
                if 0.8 < z1 - z0 < 1.7 and not (sx < 0 and any(z0 - 0.1 < e < z1 + 0.1 for e in edges)):
                    b.line(BLACK, s, [(z0 + 0.06, lerp(lo, hi, 0.7)), (z1 - 0.06, lerp(lo, hi, 0.7))], 0.012, 0.0, 4)
        # Klappen, Reflektoren
        z = last + 0.25
        while z < first - 0.7:
            clear = not any(abs(z + d - q) < 0.72 for q in axles for d in (0, 1.15)) and not (sx < 0 and any(z - 0.08 < e < z + 1.23 for e in edges)) and not (sx < 0 and in_door(z + 0.5))
            if clear:
                h = lo - 0.32 - 0.42
                b.panel('paint', s, z + 0.575, 0.42 + h / 2, 1.1, h, 0.03, 0.004, SEAM, 0.005)
                b.on(BLACK).rbox((0.016, 0.035, 0.12), s(z + 0.575, 0.42 + h - 0.08, 0.008), 0.006)
                b.on('amber').rbox((0.014, 0.04, 0.09), s(z + 0.1, 0.5, 0.008), 0.005)
                z += 1.18
            else:
                z += 0.12
        # Beklebung
        zones = [(zR + 0.16, zF - 0.32)] if sx > 0 else [(zR + 0.16, edges[0] - 0.08), (edges[1] + 0.08, edges[2] - 0.08)]
        for z0, z1 in zones:
            if city:
                b.patch(WHITE, s, (z0, z1, lo - 0.125, lo - 0.125, lo - 0.03, lo - 0.03), 0.01, 16, 1)
                b.patch(YELLOW, s, (z0, z1, lo - 0.155, lo - 0.155, lo - 0.137, lo - 0.137), 0.01, 16, 1)
            elif coach:
                b.patch(WHITE, s, (z0, z1, lo - 0.1, lo - 0.1, lo - 0.05, lo - 0.05), 0.007, 8, 1)
        if city:
            b.text(WHITE, s, 'STADTVERKEHR', 0.4, hi + 0.075, 0.115, 0.01, -sx, 1.5)
        elif coach:  # Sonnenstrahlen über dem Hinterrad
            for k in range(5):
                z0 = zR + 0.3 + 0.36 * k
                b.on(ORANGE if k % 2 == 0 else YELLOW).face([s(z0, 1.05, 0.008), s(z0 + 0.2, 1.05, 0.008), s(z0 + 0.42, lo - 0.12, 0.008), s(z0 + 0.22, lo - 0.12, 0.008)], (sx, 0, 0))
            b.text(WHITE, s, 'SONNENREISEN', 1.55 if sx > 0 else 0.98, 1.08, 0.3 if sx > 0 else 0.2, 0.009, -sx)
            b.text(ORANGE, s, 'Fernreisen · Ausflüge', 0.0, hi + 0.075, 0.11, 0.01, -sx, 1.3)
        else:
            for m, y0, y1 in ((0x1f6fb5, lo - 0.085, lo - 0.02), (0x58a6dc, lo - 0.125, lo - 0.1)):  # über den Radläufen
                for z0, z1 in zones:
                    b.patch(m, s, (z0, z1, y0, y0, y1, y1), 0.008, 14, 1)
            b.text(0x1f6fb5, s, 'SHUTTLE', 0.35, hi + 0.075, 0.115, 0.01, -sx, 1.5)
    # Heck: Scheibe, Motorklappe mit Lamellen, Liniennummer
    b.panel('dark', r, 0, (lo + hi) / 2 + 0.08, hw * 1.35, hi - lo - 0.22, 0.09, 0.01, RUBBER, 0.018)
    b.panel('paint', r, 0, 1.0, hw * 1.1, 0.72, 0.05, 0.006, SEAM, 0.007)
    for k in range(6):
        b.patch(BLACK, r, (-hw * 0.46, hw * 0.46, 0.8 + 0.075 * k, 0.8 + 0.075 * k, 0.84 + 0.075 * k, 0.84 + 0.075 * k), 0.012, 1, 1)
    if city:
        b.panel(BLACK, r, 0, hi - 0.03, 0.42, 0.2, 0.03, 0.02)
        b.text('amber', r, '12', 0, hi - 0.03, 0.19, 0.03, -1)
    for sx in (-1, 1):
        b.on('tail').rbox((0.12, 0.04, 0.02), r(sx * 0.5, T - 0.12, 0.006), 0.006)
    # ---------- Innenraum
    iw, floor = hw - 0.055, 0.66
    b.on(FLOOR).face([(-iw, floor, zR + 0.12), (iw, floor, zR + 0.12), (iw, floor, zF - 0.24), (-iw, floor, zF - 0.24)], (0, 1, 0))
    w = b.on(WALL)
    for sx in (-1, 1):
        runs = [(zR + 0.12, zF - 0.3)] if sx > 0 else [(zR + 0.12, edges[0]), (edges[1], edges[2])]
        for z0, z1 in runs:
            w.face([(sx * iw, floor, z0), (sx * iw, floor, z1), (sx * iw, lo, z1), (sx * iw, lo, z0)], (-sx, 0, 0))
        w.face([(sx * (iw - 0.05), hi, zR + 0.2), (sx * (iw - 0.05), hi, zF - 0.5), (sx * (iw - 0.22), T - 0.06, zF - 0.6), (sx * (iw - 0.22), T - 0.06, zR + 0.3)], (-sx, -0.3, 0))
    w.face([(-iw + 0.22, T - 0.06, zR + 0.3), (iw - 0.22, T - 0.06, zR + 0.3), (iw - 0.22, T - 0.06, zF - 0.6), (-iw + 0.22, T - 0.06, zF - 0.6)], (0, -1, 0))
    w.face([(-iw, floor, zR + 0.12), (iw, floor, zR + 0.12), (iw, lo + 0.1, zR + 0.12), (-iw, lo + 0.1, zR + 0.12)], (0, 0, 1))
    cloth = 0x7a2230 if coach else CLOTH
    for sx, z in seats(L, doors):
        x, h, y = sx * (hw - 0.555), 0.8 if coach else 0.64, lo + (0.27 if coach else 0.2)
        b.on(cloth).rbox((0.84, 0.09, 0.42), (x, lo - 0.13, z), 0.03)
        b.on(cloth).rbox((0.83, h, 0.075), (x, y, z - 0.23), 0.03, -0.1)
        b.on(BLACK).rbox((0.03, h * 0.94, 0.085), (x, y, z - 0.23), 0.004, -0.1)
        b.on(BLACK).rbox((0.03, 0.094, 0.38), (x, lo - 0.13, z), 0.004)
        b.on(TRIM).rbox((0.7, lo - 0.2 - floor, 0.08), (sx * (hw - 0.55), (floor + lo - 0.2) / 2, z), 0.012)
        b.on(YELLOW if not coach else CHROME).tube([(sx * (hw - 0.99), lo + 0.36, z - 0.27), (sx * (hw - 1.02), lo + 0.52, z - 0.27), (sx * (hw - 0.8), lo + 0.56, z - 0.27)], 0.014, seg=5)
    if not coach:
        for dz, dw in doors:
            for e in (-1, 1):
                b.on(YELLOW).tube([(-hw + 0.5, floor, dz + e * dw * 0.56), (-hw + 0.5, T - 0.08, dz + e * dw * 0.56)], 0.018, seg=6)
        for sx in (-1, 1):
            b.on(YELLOW).tube([(sx * 0.4, T - 0.22, zR + 0.6), (sx * 0.4, T - 0.22, zF - 1.9)], 0.016, seg=5)
            for k in range(5):
                z = lerp(zR + 0.9, zF - 2.1, k / 4)
                b.on(YELLOW).tube([(sx * 0.4, T - 0.22, z), (sx * 0.4, T - 0.06, z)], 0.012, seg=4)
    # Fahrerplatz: Pult, Lenkrad, Sitz, Trennwand
    zs, hip, xd = zF - 1.35, lo + 0.02, hw * 0.5
    b.on(TRIM).rbox((W - 0.34, 0.26, 0.42), (0, front_lo + 0.1, zF - 0.48), 0.08)
    b.on(BLACK).rbox((0.62, 0.2, 0.08), (xd, lo - 0.02, zF - 0.66), 0.03, -0.4)
    cy, cz = hip + 0.28, zs + 0.5
    b.on(BLACK).tube([(xd + 0.23 * math.cos(k / 16 * TAU), cy + 0.23 * math.sin(k / 16 * TAU) * 0.62, cz - 0.23 * math.sin(k / 16 * TAU) * 0.78) for k in range(17)], 0.018, seg=5, caps=False)
    b.on(BLACK).tube([(xd, cy, cz), (xd, cy - 0.3, cz + 0.22)], 0.04, seg=6)
    b.on(SEAT).rbox((0.5, 0.14, 0.48), (xd, hip - 0.09, zs + 0.05), 0.05)
    b.on(SEAT).rbox((0.48, 0.66, 0.12), (xd, hip + 0.28, zs - 0.25), 0.05, -0.12)
    b.on(SEAT).rbox((0.26, 0.16, 0.09), (xd, hip + 0.68, zs - 0.31), 0.04)
    b.on(TRIM).rbox((0.4, hip - 0.16 - floor, 0.4), (xd, (floor + hip - 0.16) / 2, zs + 0.05), 0.03)
    b.on(LINING).rbox((hw - 0.12, lo + 0.1 - floor, 0.04), (hw / 2 + 0.02, (floor + lo + 0.1) / 2, zs - 0.42), 0.012)
    # ---------- Dach
    top = T + 0.03
    z = -L * 0.08
    b.on(WHITE).rbox((W * 0.62, 0.22, 2.3 if not shuttle else 1.7), (0, top + 0.09, z), 0.08)
    for d in (-0.62, 0.62) if not shuttle else (-0.42, 0.42):
        b.on(BLACK).tube([(0, top + 0.19, z + d), (0, top + 0.21, z + d)], 0.3, seg=16)
        for k in range(3):
            g = k / 3 * math.pi
            b.on(GREY).tube([(0.28 * math.cos(g), top + 0.216, z + d + 0.28 * math.sin(g)), (-0.28 * math.cos(g), top + 0.216, z + d - 0.28 * math.sin(g))], 0.012, seg=4)
    for zz in (L * 0.27, -L * 0.33):  # Dachluken
        b.on(GREY).rbox((0.72, 0.06, 0.62), (0, top + 0.02, zz), 0.025)
        b.on('dark').rbox((0.6, 0.012, 0.5), (0, top + 0.055, zz), 0.004)
    b.on(BLACK).tube([(0.4, top - 0.01, L * 0.36), (0.4, top + 0.13, L * 0.36 - 0.06)], 0.008, seg=4)
    meta = {'plates': [[0.56, round(f(0, 0.56, 0.03)[2], 4)], [0.56, round(zR - 0.02, 4)]], 'seat': [round(xd, 4), round(hip, 4), round(zs, 4), 1], 'sign': False, 'door': [0, 0, 0, 0]}
    return meta, b.skins, ''


def passenger():
    """Sitzender Fahrgast, Ursprung an der Hüfte; Material 1 Oberteil, 2 Haut, 3 Haar, 4 Hose (Farben setzt das Spiel)."""
    p = Teile()
    top, skin, hair, legs = (p.on(k) for k in (1, 2, 3, 4))
    ring = lambda y, w, d, z: [(w * math.cos(k / 10 * TAU), y, z + d * math.sin(k / 10 * TAU)) for k in range(11)]
    top.grid([ring(0.0, 0.165, 0.12, 0.0), ring(0.14, 0.155, 0.11, -0.01), ring(0.32, 0.18, 0.115, -0.02), ring(0.42, 0.175, 0.095, -0.03), ring(0.475, 0.09, 0.065, -0.025), ring(0.49, 0.05, 0.05, -0.02)],
             lambda q: (q[0], (q[1] - 0.25) * 0.4, q[2] + 0.02))
    skin.tube([(0, 0.46, -0.02), (0, 0.55, -0.005)], 0.05, seg=7)
    skin.ellipsoid((0, 0.64, 0.01), (0.078, 0.108, 0.095), 10, 7)
    skin.ellipsoid((0, 0.625, 0.105), (0.014, 0.022, 0.018), 5, 3)
    hair.ellipsoid((0, 0.68, -0.018), (0.088, 0.09, 0.097), 10, 6)
    for sx in (-1, 1):
        top.tube([(sx * 0.185, 0.4, -0.03), (sx * 0.215, 0.26, -0.01), (sx * 0.2, 0.14, 0.06), (sx * 0.13, 0.1, 0.22)], lambda u: lerp(0.058, 0.038, u), seg=6)
        skin.ellipsoid((sx * 0.11, 0.095, 0.26), (0.035, 0.026, 0.05), 6, 4)
        legs.tube([(sx * 0.085, 0.0, 0.0), (sx * 0.1, 0.02, 0.36), (sx * 0.1, -0.06, 0.42), (sx * 0.1, -0.4, 0.4)], lambda u: lerp(0.085, 0.05, u), seg=6)
        p.on(BLACK).rbox((0.09, 0.07, 0.22), (sx * 0.1, -0.42, 0.45), 0.012)
    return {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False}, p.skins, ''


def models():
    return {'Fahrgast': passenger(), 'Linienbus': bus(10, 2.6, 1.9, 'linie'), 'Reisebus': bus(11, 2.6, 2.2, 'reise'), 'Shuttlebus': bus(7.5, 2.4, 1.8, 'shuttle')}
