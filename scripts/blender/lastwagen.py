"""Frontlenker und ihre Aufbauten: LKW, Militär- und Konvoi-LKW, Feuerwehr (vier Bauarten), Müllwagen, Abschleppwagen.

Wird von `nutzfahrzeuge.py` aufgerufen. Fahrerhäuser liegen mit der Front bei z = 0 und werden je Fahrzeug verschoben (`use`);
Maße folgen `cabShape` (vehicles/serviceBody.ts) und den Achsen in `buildCabOver` (vehicles/vehicle.ts).
"""
import math

from mathutils import Vector

from autos import BLACK, CHROME, LINING, SEAM, SEAT, TAU, TRIM, clamp, curve, lerp
from karosserie import ALU, BLUE, GREY, NEON, RED, RUBBER, WHITE, YELLOW, Body, Teile, chevrons, ease, grip, headlight

PLANE = 0x5c5f45  # Militärplane
STEEL = 0x3a3f45
HUB, ARCH = 0.46, 0.58


def side(sx, x):
    """Flicken auf einer senkrechten Seitenwand bei |x|."""
    return lambda z, y, off: (sx * (x + off), y, z)


def back(z0):
    return lambda d, y, off: (d, y, z0 - off)


def ahead(z0):
    return lambda d, y, off: (d, y, z0 + off)


def up(y0):
    """Flicken auf einer waagerechten Fläche: Koordinaten (x, z)."""
    return lambda x, z, off: (x, y0 + off, z)


def rrect(w, y0, y1, r, rb=0.02, n=4):
    """Geschlossenes Rechteckprofil (x, y) mit runden Ecken, oben r, unten rb."""
    out = []
    for cx, cy, rad, g0 in ((w / 2 - r, y1 - r, r, 0), (-w / 2 + r, y1 - r, r, 1), (-w / 2 + rb, y0 + rb, rb, 2), (w / 2 - rb, y0 + rb, rb, 3)):
        k = n if rad > 0.03 else 1
        out += [(cx + rad * math.cos((g0 + i / k) * math.pi / 2), cy + rad * math.sin((g0 + i / k) * math.pi / 2)) for i in range(k + 1)]
    return out


def tunnel(p, mat, prof, zs, caps=(True, True), cap=None):
    """Profil entlang z ziehen; prof: Punktliste oder Funktion(z)."""
    get = prof if callable(prof) else lambda z: prof
    rings = [[(x, y, z) for x, y in get(z)] for z in zs]
    c = Vector((0, sum(q[1] for q in rings[0]) / len(rings[0]), 0))
    for a, b in zip(rings, rings[1:]):
        for i in range(len(a)):
            j = (i + 1) % len(a)
            m = (Vector(a[i]) + Vector(a[j])) / 2 - c
            p.on(mat).face([a[i], a[j], b[j], b[i]], (m.x, m.y, 0))
    s = 1 if zs[-1] > zs[0] else -1
    for ring, use, d in ((rings[0], caps[0], -s), (rings[-1], caps[1], s)):
        if use:  # Fächer um die Mitte, damit auch gewölbte Profile sauber schließen
            m = (0, c.y, ring[0][2])
            for i in range(len(ring)):
                p.on(cap or mat).face([ring[i], ring[(i + 1) % len(ring)], m], (0, 0, d))


def slab(p, mat, prof, x0, x1, cap=None):
    """Seitenprofil (z, y) zwischen x0 und x1; Profil ringsum, konvex."""
    c = Vector((0, sum(q[1] for q in prof) / len(prof), sum(q[0] for q in prof) / len(prof)))
    for i in range(len(prof)):
        (za, ya), (zb, yb) = prof[i], prof[(i + 1) % len(prof)]
        p.on(mat).face([(x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)], (0, (ya + yb) / 2 - c.y, (za + zb) / 2 - c.z))
    for x, d in ((x0, -1), (x1, 1)):
        m = (x, c.y, c.z)
        for i in range(len(prof)):
            (za, ya), (zb, yb) = prof[i], prof[(i + 1) % len(prof)]
            p.on(cap or mat).face([(x, ya, za), (x, yb, zb), m], (d, 0, 0))


# ---------- Fahrerhaus ----------

def cab(W, T, kind):
    """Fahrerhaus, Front bei z = 0. kind: zivil, muell, feuer (mit Mannschaftskabine), militaer; für Bonn feuerbonn (weißer Stoßfänger, gelbe Linie) und nieder (tiefe Kabine der Müllwagen)."""
    bonn, tief = kind == 'feuerbonn', kind == 'nieder'
    fire, army = kind == 'feuer' or bonn, kind == 'militaer'
    length = 2.9 if fire else 2.1
    belt, wT, bot, zR, hw = T - (1.46 if tief else 1.28), T - 0.34, 0.62, -length, W / 2
    front = lambda y: curve([(bot, -0.07), (0.7, -0.012), (0.78, 0.0), (1.06, 0.0), (1.1, -0.02), (belt - 0.06, -0.03), (belt, -0.045), (wT, -0.24), (T - 0.16, -0.31),
                             (T - 0.08, -0.39), (T - 0.03, -0.5), (T, -0.68)], y)
    inset = lambda y: curve([(bot, 0.03), (0.76, 0.0), (belt, 0.0), (wT, 0.05), (T - 0.16, 0.08), (T - 0.08, 0.12), (T - 0.03, 0.19), (T, 0.3)], y)
    rear = lambda y: curve([(T - 0.2, 0.0), (T - 0.08, 0.05), (T - 0.03, 0.1), (T, 0.2)], y)
    d0, d1, r0, r1 = -0.42, -1.4, zR + 1.06, zR + 0.28

    def cell(seg, y, z):
        if y < 1.08 and seg in 'FC':
            return WHITE if fire else 'paint' if army or y > 0.8 else TRIM
        if y < 0.78 and seg == 'S':
            return TRIM
        if belt < y < wT and (seg == 'F' or seg == 'S' and (d1 < z < d0 or fire and r1 < z < r0)):
            return 'glass'
        return 'paint'

    ys = [bot, 0.66, 0.7, 0.78, 0.92, 1.06, 1.1, 1.3, belt - 0.06, belt, lerp(belt, wT, 0.33), lerp(belt, wT, 0.67), wT, T - 0.22, T - 0.16, T - 0.11, T - 0.08, T - 0.05, T - 0.03, T - 0.014, T]
    b = Body(W, 0.0, zR, ys, [d0, d1, *((r0, r1) if fire else ())], front, inset, rear, [-1.2], ARCH, HUB, rF=0.2, rR=0.07, bow=0.08, piv=d1, crown=0.05, cell=cell, lean=0.045, yLean=belt)
    b.panes = 'alle'
    b.build()
    f = b.f
    a = lambda y: hw - b.inset(y) - b.rF
    ws = [lerp(belt, wT, k / 5) for k in range(6)]
    for y in (belt, wT):
        b.on(RUBBER).tube([f(a(y) * k / 5, y, 0.002) for k in range(-5, 6)], 0.018, seg=5)
    if army:
        b.on(RUBBER).tube([f(0, y, 0.002) for y in ws], 0.022, seg=4)
    # Kühlergrill: schwarzes Feld mit Lamellen, Emblem
    g0, g1, gw = (0.93 if tief else 1.14), belt - (0.27 if bonn else 0.13), hw * (0.62 if army else 0.44 if tief else 0.76)
    b.frame(CHROME if kind == 'zivil' else WHITE if fire else BLACK, b.patch(BLACK, f, (-gw, gw, g0, g0, g1, g1), 0.008, 10, 2), 0.012)
    if army:
        for k in range(-5, 6):
            b.patch('paint', f, (k * gw / 6 - 0.025, k * gw / 6 + 0.025, g0 + 0.02, g0 + 0.02, g1 - 0.02, g1 - 0.02), 0.02, 1, 2)
    else:
        n = 4
        for k in range(n):
            y = lerp(g0, g1, (k + 0.5) / n)
            b.patch({'zivil': 'paint', 'muell': GREY, 'nieder': TRIM, 'feuerbonn': TRIM}.get(kind, ALU), f, (-gw + 0.03, gw - 0.03, y - 0.026, y - 0.026, y + 0.014, y + 0.014), 0.022, 10, 1)
        b.panel(CHROME, f, 0, (g0 + g1) / 2, 0.2, 0.2, 0.095, 0.03)
        b.panel(TRIM, f, 0, (g0 + g1) / 2, 0.15, 0.15, 0.07, 0.036)
    b.panel(BLACK, f, 0, 0.74, hw * 0.9, 0.09, 0.03, 0.01)
    b.line(SEAM, f, [(-gw - 0.1, 1.09), (gw + 0.1, 1.09)], 0.006)
    for sx in (-1, 1):
        s = b.s(sx)
        b.on(RUBBER).tube([f(sx * a(y), y, 0.002) for y in ws], 0.02, seg=5)
        b.on(RUBBER).tube([f(sx * 0.1, belt - 0.02, 0.012), f(sx * 0.4, belt + 0.05, 0.022), f(sx * 0.82, belt + 0.035, 0.022)], 0.01, seg=4)
        if army:
            for r, m, off in ((0.13, BLACK, 0.012), (0.105, CHROME, 0.02)):
                b.panel(m, f, sx * hw * 0.78, 0.93, 2 * r, 2 * r, r * 0.96, off)
            with b.of('headL' if sx > 0 else 'headR'):
                b.on('head').ellipsoid(f(sx * hw * 0.78, 0.93, 0.014), (0.085, 0.085, 0.035), 12, 5)
            b.on('amber').rbox((0.13, 0.07, 0.04), f(sx * hw * 0.78, 1.14, 0.02), 0.012)
            b.on('blinkL' if sx > 0 else 'blinkR').rbox((0.14, 0.08, 0.04), f(sx * hw * 0.78, 1.14, 0.028), 0.012)
        else:
            headlight(b, sx, (hw * 0.52, a(0.94) + b.rF * 0.95, 0.84, 0.86, 0.99, 1.04), size=(0.068, 0.056))
            b.panel(BLACK, f, sx * hw * 0.62, 0.74, 0.2, 0.09, 0.035, 0.012)
            b.on('head').ellipsoid(f(sx * hw * 0.62, 0.74, 0.012), (0.036, 0.036, 0.014), 10, 4)
        window(b, sx, d1, d0, belt, wT)
        # Fahrertür: Fugen bis zum Radlauf, Griff, Haltestange, Seitenblinker
        zf = lambda y: b.side_z(d0, y) + 0.045
        b.line(SEAM, s, [(d1 - 0.05, wT + 0.03), (d1 - 0.05, 1.04)], 0.007)
        b.line(SEAM, s, [(zf(wT) , wT + 0.03), (zf(belt), belt), (zf(belt), 0.8)], 0.007)
        b.line(SEAM, s, [(d1 - 0.05, wT + 0.03), (zf(wT), wT + 0.03)], 0.007)
        grip(b, sx, d1 + 0.12, belt - 0.15)
        b.on(BLACK).tube([s(d1 - 0.13, belt - 0.05, 0.0), s(d1 - 0.13, belt, 0.05), s(d1 - 0.13, wT - 0.1, 0.05), s(d1 - 0.13, wT - 0.04, 0.0)], 0.016, seg=5)
        b.on('amber').rbox((0.02, 0.05, 0.1), s(-0.32, 1.3, 0.008), 0.008)
        # Trittstufen vor dem Rad
        for y in (0.68, 0.94):
            b.on(BLACK).rbox((0.05, 0.13, 0.3), (sx * (hw - 0.012), y + 0.05, -0.45), 0.008)
            b.on(ALU).rbox((0.09, 0.02, 0.28), (sx * (hw - 0.02), y, -0.45), 0.004)
        if fire:
            window(b, sx, r1, r0, belt, wT)
            b.line(SEAM, s, [(r1 - 0.06, wT + 0.03), (r1 - 0.06, 0.66), (-1.2 - ARCH - 0.06, 0.66)], 0.007)
            b.line(SEAM, s, [(r0 + 0.05, wT + 0.03), (r0 + 0.05, 1.04)], 0.007)
            grip(b, sx, r1 + 0.12, belt - 0.15)
            if bonn:
                b.patch(WHITE, s, (zR + 0.06, -0.24, 1.09, 1.09, 1.13, 1.13), 0.006, 10, 1)
                b.patch(YELLOW, s, (zR + 0.06, -0.24, 1.26, 1.26, 1.31, 1.31), 0.006, 10, 1)
            else:
                b.patch(WHITE, s, (zR + 0.06, -0.24, 1.1, 1.1, 1.27, 1.27), 0.006, 10, 1)
                b.patch(NEON, s, (zR + 0.06, -0.24, 1.29, 1.29, 1.33, 1.33), 0.006, 10, 1)
            b.text(WHITE, s, '112', zR + 0.68, belt - 0.22, 0.2, 0.009, -sx)
        # Spiegel: zwei Arme, Haupt- und Weitwinkelspiegel
        x, y, z = hw + 0.17, belt + 0.38, -0.2
        with b.of('mirrorL' if sx > 0 else 'mirrorR'):
            for dy in (-0.26, 0.3):
                b.on(BLACK).tube([(sx * (hw - 0.09), y + dy, z - 0.12), (sx * (x - 0.06), y + dy, z + 0.02), (sx * x, y + dy, z)], 0.018, seg=5)
            b.on(BLACK).rbox((0.23, 0.42, 0.13), (sx * x, y + 0.08, z), 0.05)
            b.on(BLACK).rbox((0.23, 0.2, 0.13), (sx * x, y - 0.25, z), 0.05)
            b.on('dark').rbox((0.19, 0.34, 0.012), (sx * x, y + 0.08, z - 0.063), 0.005)
            b.on('dark').rbox((0.19, 0.14, 0.012), (sx * x, y - 0.25, z - 0.063), 0.005)
        with b.of(('mirrorL' if sx > 0 else 'mirrorR') + '!'):  # abgerissene Arme
            for dy in (-0.26, 0.3):
                b.on(BLACK).tube([(sx * (hw - 0.09), y + dy, z - 0.12), (sx * (hw + 0.02), y + dy - 0.02 * dy, z - 0.05)], 0.018, seg=5)
        if kind in ('zivil', 'muell', 'nieder'):  # Windabweiser an der A-Säule
            b.patch(TRIM, f, (sx * (a(1.3) + b.rF * 0.75), sx * (a(1.3) + b.rF * 1.25), 1.12, 1.12, belt - 0.04, belt - 0.04), 0.012, 3, 3)
    # Dach: Sonnenblende, Positionsleuchten, Druckluftfanfaren
    if kind != 'militaer':
        if not fire:
            b.on(TRIM).grid([[(x, wT + 0.12 + 0.02 * k - 0.04 * abs(x / hw) ** 3, f(x, wT + 0.05, 0.0)[2] + 0.03 + 0.17 * (1 - k)) for x in [hw * 0.88 * i / 5 for i in range(-5, 6)]] for k in (0, 1)], (0, 1, 0))
            b.on(TRIM).grid([[(x, wT + 0.1 + 0.02 * k - 0.04 * abs(x / hw) ** 3, f(x, wT + 0.05, 0.0)[2] + 0.03 + 0.17 * (1 - k)) for x in [hw * 0.88 * i / 5 for i in range(-5, 6)]] for k in (0, 1)], (0, -1, 0))
            b.on(BLACK).tube([(hw * 0.88 * i / 5, wT + 0.11 - 0.04 * abs(i / 5 * 0.88) ** 3, f(hw * 0.88 * i / 5, wT + 0.05, 0.0)[2] + 0.2) for i in range(-5, 6)], 0.014, seg=5)
        for k in (-2, 2) if fire else range(-2, 3):
            b.on('amber').ellipsoid((k * 0.36, T + 0.02 - 0.01 * abs(k), -0.74), (0.07, 0.035, 0.05), 8, 4)
        for x in (-0.18, 0.1):
            b.on(CHROME).tube([(x, T + 0.1, -0.8), (x, T + 0.1, -1.1), (x, T + 0.1, -1.3)], lambda u: lerp(0.055, 0.022, min(1, u * 2)), seg=8)
            b.on(CHROME).tube([(x, T + 0.02, -1.15), (x, T + 0.1, -1.15)], 0.014, seg=4)
    else:
        b.on(BLACK).rbox((0.62, 0.05, 0.62), (0.3, T + 0.05, -1.25), 0.02)  # Dachluke
        for sx in (-1, 1):
            b.on(BLACK).tube([f(sx * 0.6, 0.72, 0.02), f(sx * 0.6, 0.76, 0.13), f(sx * 0.6, 1.5, 0.13), f(sx * 0.6, 1.56, 0.03)], 0.03, seg=6)
        for y in (0.86, 1.1, 1.36):
            b.on(BLACK).tube([f(d, y, 0.13) for d in (-0.95, -0.6, 0, 0.6, 0.95)], 0.024, seg=6)
    if bonn:
        b.text(WHITE, f, 'FEUERWEHR', 0, belt - 0.16, 0.17, 0.012, 1, 1.35)
    cockpit(b, W, T, belt, zR, fire, 0.9 if tief else 1.16)
    b.info = {'plate': f(0, 0.94, 0.03)[2], 'seat': [round(W * 0.23, 4), round(belt - 0.04, 4), -1.32, 1.02], 'door': [d0 + 0.04, d0 - d1 + 0.08, 1.08, round(belt, 4)]}
    return b


def window(b, sx, zr, zf, y0, y1):
    """Gummirahmen einer Seitenscheibe; die Vorderkante folgt der Frontscheibe."""
    s = b.s(sx)
    path = [s(lerp(zr, b.side_z(zf, y0), k / 4), y0, 0.002) for k in range(5)]
    path += [s(b.side_z(zf, lerp(y0, y1, k / 4)), lerp(y0, y1, k / 4), 0.002) for k in range(1, 5)]
    path += [s(lerp(b.side_z(zf, y1), zr, k / 4), y1, 0.002) for k in range(1, 5)]
    path += [s(zr, lerp(y1, y0, k / 4), 0.002) for k in range(1, 5)]
    b.on(RUBBER).tube(path, 0.016, seg=4, caps=False)


def cockpit(b, W, T, belt, zR, fire, floor=1.16):
    hw, zs, hip = W / 2, -1.32, belt - 0.04
    x = hw - 0.09
    L = b.on(LINING)
    L.face([(-x, floor, zR + 0.07), (x, floor, zR + 0.07), (x, floor, -0.12), (-x, floor, -0.12)], (0, 1, 0))
    L.grid([[(u * lerp(x, x - 0.12, k / 3), lerp(floor, T - 0.1, k / 3), zR + 0.07) for u in (-1, 0, 1)] for k in range(4)], (0, 0, 1))
    for sx in (-1, 1):
        L.face([(sx * x, floor, zR + 0.07), (sx * x, belt - 0.01, zR + 0.07), (sx * x, belt - 0.01, -0.3), (sx * x, floor, -0.3)], (-sx, 0, 0))
        px, s = sx * W * 0.23, b.on(SEAT)
        s.rbox((0.52, 0.15, 0.48), (px, hip - 0.09, zs + 0.06), 0.06)
        s.rbox((0.5, 0.62, 0.13), (px, hip + 0.27, zs - 0.26), 0.06, -0.15)
        s.rbox((0.26, 0.16, 0.1), (px, hip + 0.66, zs - 0.33), 0.045)
        b.on(TRIM).rbox((0.36, hip - floor - 0.15, 0.36), (px, (hip + floor) / 2 - 0.08, zs + 0.04), 0.03)
    b.on(TRIM).rbox((2 * x - 0.04, 0.3, 0.42), (0, belt - 0.1, -0.36), 0.08)
    b.on(BLACK).rbox((0.5, 0.18, 0.06), (W * 0.23, belt + 0.06, -0.56), 0.025, -0.35)
    b.on(TRIM).rbox((0.5, 0.24, 0.5), (0, floor + 0.12, -0.75), 0.06)
    cx, cy, cz = W * 0.23, hip + 0.3, zs + 0.52
    b.on(BLACK).tube([(cx + 0.23 * math.cos(k / 16 * TAU), cy + 0.23 * math.sin(k / 16 * TAU) * 0.55, cz - 0.23 * math.sin(k / 16 * TAU) * 0.83) for k in range(17)], 0.019, seg=5, caps=False)
    b.on(BLACK).tube([(cx, cy, cz), (cx, cy - 0.24, cz + 0.16)], 0.04, seg=6)
    if fire:  # Bank der Mannschaftskabine mit Atemschutzgeräten
        b.on(SEAT).rbox((W - 0.5, 0.15, 0.45), (0, hip - 0.08, zR + 0.42), 0.05)
        b.on(SEAT).rbox((W - 0.5, 0.7, 0.12), (0, hip + 0.3, zR + 0.17), 0.05)
        for k in (-1, 0, 1):
            b.on(YELLOW).tube([(k * 0.62, hip + 0.12, zR + 0.27), (k * 0.62, hip + 0.55, zR + 0.27)], 0.075, seg=8)


# ---------- Fahrgestell ----------

def chassis(p, L, W, cabR, axles, ty, guards=True, zEnd=None):
    """Rahmen, Achsen, Kotflügel, Heckleuchten, Unterfahrschutz."""
    zE = -L / 2 if zEnd is None else zEnd
    hw = W / 2
    for sx in (-1, 1):
        p.on(TRIM).rbox((0.09, 0.24, cabR + 1.9 - zE), (sx * 0.42, 0.84, (cabR + 1.9 + zE) / 2), 0.012)
    for k in range(5):
        p.on(TRIM).rbox((0.84, 0.16, 0.08), (0, 0.84, lerp(zE + 0.15, cabR - 0.2, k / 4)), 0.01)
    for z in axles:
        p.on(BLACK).tube([(-hw + 0.3, HUB, z), (hw - 0.3, HUB, z)], 0.075, seg=8)
        p.on(BLACK).ellipsoid((0, HUB, z), (0.2, 0.21, 0.24), 10, 6)
        for sx in (-1, 1):
            p.on(TRIM).tube([(sx * 0.42, 0.7, z + 0.55), (sx * 0.42, 0.56, z), (sx * 0.42, 0.7, z - 0.55)], 0.035, seg=4)  # Blattfeder
    if guards:
        for sx in (-1, 1):
            x0, x1 = sx * (hw - 0.42), sx * (hw - 0.015)
            for z in axles:
                arc = [(z + 0.55 * math.cos(g), HUB + 0.55 * math.sin(g)) for g in (lerp(0.25, math.pi - 0.25, k / 9) for k in range(10))]
                for (za, ya), (zb, yb) in zip(arc, arc[1:]):
                    q = [(x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)]
                    n = (0, (ya + yb) / 2 - HUB, (za + zb) / 2 - z)
                    p.on(BLACK).face([(x, y + 0.02 * (y - HUB), zz) for x, y, zz in q], n)
                    p.on(BLACK).face(q, (0, -n[1], -n[2]))
                p.on(BLACK).tube([(x1, y, zz) for zz, y in arc], 0.014, seg=4)
    for sx in (-1, 1):  # Schmutzfänger
        p.on(BLACK).rbox((0.38, 0.46, 0.02), (sx * (hw - 0.22), 0.45, axles[-1] - 0.6), 0.005)
        x = sx * W * 0.37
        p.on(BLACK).rbox((0.52, 0.2, 0.08), (x, ty, zE - 0.02), 0.03)
        with p.of('tailL' if sx > 0 else 'tailR'):
            for dx, m in ((0.15, 'amber'), (0.0, 'tail'), (-0.15, WHITE)):
                p.on(m).rbox((0.13, 0.13, 0.04), (x + sx * dx, ty, zE - 0.055), 0.015)
            p.on('brake').rbox((0.14, 0.14, 0.03), (x, ty, zE - 0.068), 0.006)
            p.on('blinkL' if sx > 0 else 'blinkR').rbox((0.14, 0.14, 0.03), (x + sx * 0.15, ty, zE - 0.068), 0.006)
        p.on(TRIM).rbox((0.07, 0.34, 0.06), (sx * 0.5, 0.66, zE - 0.03), 0.01)
    p.on(TRIM).rbox((W * 0.92, 0.13, 0.09), (0, 0.52, zE - 0.06), 0.025)
    n = 10
    for k in range(n):
        x0, x1 = lerp(-0.45, 0.45, k / n) * W, lerp(-0.45, 0.45, (k + 1) / n) * W
        p.patch(WHITE if k % 2 else RED, back(zE - 0.105), (x0, x1, 0.475, 0.475, 0.565, 0.565), 0.003, 1, 1)


def flank(p, W, z0, z1, tanks=True):
    """Zwischen den Achsen: Dieseltank, Luftkessel, Batteriekasten, Seitenschutz."""
    hw, zt = W / 2, z1 - 0.95
    if tanks:
        for sx in (-1, 1):
            tunnel(p, ALU, [(sx * (hw - 0.31) + x, y) for x, y in rrect(0.54, 0.45, 1.0, 0.12, 0.12, 3)], [zt - 0.6, zt - 0.58, zt + 0.58, zt + 0.6])
            for z in (zt - 0.35, zt + 0.35):
                tunnel(p, BLACK, [(sx * (hw - 0.31) + x, y) for x, y in rrect(0.555, 0.442, 1.008, 0.125, 0.125, 3)], [z - 0.03, z + 0.03], (False, False))
            p.on(BLACK).tube([(sx * (hw - 0.14), 0.98, zt + 0.45), (sx * (hw - 0.12), 1.04, zt + 0.45)], 0.05, seg=8)
        p.on(BLACK).rbox((0.4, 0.4, 0.5), (hw - 0.3, 0.74, zt - 0.95), 0.03)
        for z in (zt - 0.85, zt - 1.1):
            p.on(GREY).tube([(-hw + 0.5, 0.72, z), (-hw + 0.12, 0.72, z)], 0.1, seg=10)
        z1 = zt - 1.25
    for sx in (-1, 1):
        for y in (0.55, 0.85):
            p.on(ALU).rbox((0.03, 0.1, z1 - z0), (sx * (hw - 0.03), y, (z0 + z1) / 2), 0.01)
        for k in range(3):
            p.on(TRIM).rbox((0.05, 0.42, 0.05), (sx * (hw - 0.07), 0.72, lerp(z0 + 0.12, z1 - 0.12, k / 2)), 0.01)


# ---------- Aufbauten ----------

def box_body(p, W, zF, zR, zCab):
    """Kofferaufbau: Alu-Profile, Sicken, Firmenband, Hecktüren mit Stangenverschluss, Leuchten."""
    y0, y1, w = 1.05, 3.7, W * 0.99
    hw = w / 2
    tunnel(p, WHITE, rrect(w, y0, y1, 0.06, 0.02, 3), [zR, zR + 0.6, lerp(zR, zF, 0.5), zF - 0.6, zF])
    for sx in (-1, 1):
        s = side(sx, hw)
        n = round((zF - zR - 0.2) / 0.55)
        for k in range(1, n):
            z = lerp(zR + 0.1, zF - 0.1, k / n)
            p.patch(0xd3d7db, s, (z - 0.012, z + 0.012, y0 + 0.16, y0 + 0.16, y1 - 0.12, y1 - 0.12), 0.006, 1, 1)
        p.on(ALU).rbox((0.05, 0.14, zF - zR), (sx * (hw - 0.005), y0 + 0.07, (zF + zR) / 2), 0.02)
        p.on(ALU).rbox((0.05, 0.08, zF - zR), (sx * (hw - 0.02), y1 - 0.05, (zF + zR) / 2), 0.02)
        for z in (zR + 0.03, zF - 0.03):
            p.on(ALU).rbox((0.05, y1 - y0, 0.07), (sx * (hw - 0.012), (y0 + y1) / 2, z), 0.02)
        # Firmenband: schräg auslaufend, mit Schriftzug
        p.patch('paint', s, (zR + 0.12, zF - 1.7, 1.75, 1.75, 2.55, 2.55), 0.009, 1, 1)
        p.patch('paint', s, (zF - 1.7, zF - 0.55, 1.75, 1.75, 2.55, 2.55 - 0.79), 0.009, 1, 1)
        p.patch(ORANGE_L, s, (zR + 0.12, zF - 1.62, 1.66, 1.66, 1.72, 1.72), 0.009, 1, 1)
        p.text(WHITE, s, 'NORDFRACHT', (zR + 0.12 + zF - 1.7) / 2, 2.13, 0.62, 0.015, -sx)
        p.text(GREY, s, 'SPEDITION · LOGISTIK', (zR + 0.12 + zF - 1.7) / 2, 1.48, 0.2, 0.012, -sx)
        for k in range(4):
            p.on('amber').rbox((0.02, 0.04, 0.09), (sx * (hw + 0.022), y0 + 0.07, lerp(zR + 0.4, zF - 0.4, k / 3)), 0.006)
        p.on('tail').rbox((0.12, 0.05, 0.03), (sx * (hw - 0.14), y1 - 0.06, zR - 0.03), 0.01)
    r = back(zR)
    for x0, x1 in ((-hw + 0.07, -0.012), (0.012, hw - 0.07)):  # Türflügel
        p.panel(0xdfe3e6, r, (x0 + x1) / 2, (y0 + y1) / 2 + 0.02, x1 - x0, y1 - y0 - 0.24, 0.03, 0.016, SEAM, 0.012)
        for u in (0.27, 0.66):
            x = lerp(x0, x1, u if x0 > 0 else 1 - u)
            p.on(ALU).tube([(x, y0 + 0.12, zR - 0.05), (x, y1 - 0.12, zR - 0.05)], 0.018, seg=6)
            for y in (y0 + 0.2, 1.75, 2.5, y1 - 0.2):
                p.on(GREY).rbox((0.08, 0.06, 0.05), (x, y, zR - 0.035), 0.012)
            p.on(CHROME).rbox((0.34, 0.045, 0.02), (x + (0.12 if x0 > 0 else -0.12), 1.62, zR - 0.075), 0.006)
        xh = hw - 0.05 if x0 > 0 else -hw + 0.05
        for k in range(4):
            p.on(GREY).rbox((0.14, 0.09, 0.03), (xh, lerp(y0 + 0.3, y1 - 0.3, k / 3), zR - 0.025), 0.008)
    p.on(ALU).rbox((w, 0.08, 0.06), (0, y1 - 0.04, zR - 0.005), 0.02)
    p.on(ALU).rbox((w, 0.12, 0.06), (0, y0 + 0.05, zR - 0.005), 0.02)
    for k in (-1, 0, 1):
        p.on('tail').rbox((0.1, 0.035, 0.03), (k * 0.2, y1 - 0.04, zR - 0.045), 0.01)


ORANGE_L = 0xe08a1e


def deflector(p, W, z0, z1, y, h):
    """Windleitblech: gewölbt von z0 (vorn) bis z1 auf Höhe h."""
    hw, rows = W / 2, []
    for k in range(9):
        u = k / 8
        t = y + h * (1 - (1 - u) ** 2.2)
        w = lerp(hw * 0.86, hw, ease(u))
        r = min(0.16, max(0.02, (t - y) * 0.6))
        half = [(w, y - 0.05), (w, t - r), *[(w - r + r * math.cos(g), t - r + r * math.sin(g)) for g in (math.pi / 8, math.pi / 4, math.pi * 3 / 8, math.pi / 2)], (w * 0.45, t + 0.012)]
        z = lerp(z0, z1, u)
        rows.append([(x, yy, z) for x, yy in half] + [(0, t + 0.015, z)] + [(-x, yy, z) for x, yy in half[::-1]])
    p.on('paint').grid(rows, lambda q: (q[0] * 0.6, 0.5, 0.4))
    p.on(TRIM).grid([[(x * 0.98, y1 - 0.01, z1 + 0.002) for x, y1, _ in rows[-1]], [(x * 0.9, y, z1 + 0.002) for x, y1, _ in rows[-1]]], (0, 0, -1))


def tarp(p, W, zF, zR, cloth=PLANE):
    """Plane auf Spriegeln über Bordwänden; zwischen den Bögen hängt sie leicht durch, unten Kordel und Ösen."""
    hw, bows, sub = W / 2, 5, 4
    prof = [(1.0, 1.62), (1.0, 2.1), (1.0, 2.6), (0.985, 2.82), (0.93, 3.0), (0.83, 3.12), (0.66, 3.2), (0.34, 3.26), (0, 3.28)]
    prof = [(x * hw, y) for x, y in prof] + [(-x * hw, y) for x, y in prof[-2::-1]]
    rows = []
    for k in range(bows * sub + 1):
        u = k / (bows * sub)
        d = math.sin((k % sub) / sub * math.pi) ** 0.7
        row = []
        for i, (x, y) in enumerate(prof):
            m = 0 if i in (0, len(prof) - 1) else 1
            top = clamp((y - 2.6) / 0.6)
            wrinkle = 0.012 * math.sin(i * 1.9 + k * 2.3) * m
            row.append((x * (1 - 0.028 * d * m) + wrinkle, y - 0.055 * d * top * m, lerp(zR, zF, u)))
        rows.append(row)
    p.on(cloth).grid(rows, lambda q: (q[0], 0.6, 0))
    for z, d, mat in ((zR + 0.02, -1, 0x1c1e17), (zF, 1, cloth)):
        c = (0, 2.2, z)
        ring = [(x * 0.995, y, z) for x, y in prof]
        for a, b in zip(ring, ring[1:] + ring[:1]):
            p.on(mat).face([a, b, c], (0, 0, d))
    p.on(cloth).tube([(-hw * 0.8, 3.08, zR - 0.02), (0, 3.16, zR - 0.03), (hw * 0.8, 3.08, zR - 0.02)], 0.075, seg=7)  # aufgerollte Heckplane
    for x in (-0.6, 0.6):
        p.on(0x2e2f24).rbox((0.05, 0.26, 0.17), (x, 3.12, zR - 0.03), 0.01)
    p.on(TRIM).rbox((W * 0.98, 0.1, zF - zR), (0, 1.0, (zF + zR) / 2), 0.02)
    for sx in (-1, 1):  # Bordwände aus drei Klappen mit Sicken und Rungen
        for k in range(3):
            a, b = lerp(zR, zF, k / 3) + 0.03, lerp(zR, zF, (k + 1) / 3) - 0.03
            p.on('paint').rbox((0.06, 0.6, b - a), (sx * (hw - 0.02), 1.35, (a + b) / 2), 0.02)
            for y in (1.2, 1.35, 1.5):
                p.on('paint').rbox((0.03, 0.05, b - a - 0.14), (sx * (hw + 0.014), y, (a + b) / 2), 0.013)
            for z in (a + 0.2, b - 0.2):
                p.on(BLACK).rbox((0.03, 0.12, 0.05), (sx * (hw + 0.012), 1.08, z), 0.008)
        for k in range(4):
            p.on(BLACK).rbox((0.07, 0.66, 0.07), (sx * (hw - 0.01), 1.36, lerp(zR + 0.03, zF - 0.03, k / 3)), 0.014)
        n = 16
        p.on(0x2e2f24).tube([(sx * (hw + 0.018), 1.7 + (0.05 if k % 2 else -0.05), lerp(zR + 0.1, zF - 0.1, k / n)) for k in range(n + 1)], 0.007, seg=3)
    p.on('paint').rbox((W * 0.97, 0.6, 0.06), (0, 1.35, zR - 0.005), 0.02)
    for x in (-0.7, 0, 0.7):
        p.on('paint').rbox((0.06, 0.52, 0.03), (x, 1.35, zR - 0.045), 0.012)


def shutter(b, sx, z0, z1, y0, y1, depth):
    """Rollladen im eingeprägten Feld: Lamellen, Griffstange, Rahmen."""
    s = b.s(sx)
    b.patch(ALU, s, (z0 + 0.037, z1 - 0.037, y0 + 0.037, y0 + 0.037, y1 - 0.037, y1 - 0.037), 0.004, 1, 1)
    n = round((y1 - y0) / 0.1)
    for k in range(1, n):
        y = lerp(y0 + 0.037, y1 - 0.037, k / n)
        b.patch(GREY, s, (z0 + 0.037, z1 - 0.037, y - 0.008, y - 0.008, y + 0.008, y + 0.008), 0.008, 1, 1)
    b.on(CHROME).tube([s(z0 + 0.12, y0 + 0.12, 0.01), s(z0 + 0.14, y0 + 0.12, 0.03), s(z1 - 0.14, y0 + 0.12, 0.03), s(z1 - 0.12, y0 + 0.12, 0.01)], 0.014, seg=5)


def fire_body(L, W, zF, zR, T, axles, word='FEUERWEHR', bonn=False):
    """Geräteaufbau: Rollläden in vertieften Feldern, Klappen unten, Warnmuster, Dachkante mit Umfeldbeleuchtung."""
    n = 3
    a0 = zR + 0.16
    fl = (zF - a0 - 0.08) / n
    y0, y1 = 1.32, T - 0.3
    fields = [(a0 + fl * k + 0.05, a0 + fl * (k + 1) - 0.05, y0, y1, 0.035) for k in range(n)]
    inset = lambda y: curve([(0.62, 0.02), (0.7, 0.0), (T - 0.08, 0.0), (T - 0.03, 0.02), (T, 0.06)], y)
    rear = lambda y: curve([(T - 0.08, 0.0), (T - 0.03, 0.02), (T, 0.06)], y)
    b = Body(W * 0.995, zF, zR, [0.62, 0.7, 0.8, 1.02, 1.2, T - 0.2, T - 0.08, T - 0.05, T - 0.03, T], [lerp(zR, zF, k / 6) for k in range(7)], lambda y: 0.0, inset, rear, axles, 0.54, HUB, rF=0.05, rR=0.07,
             bow=0.0, piv=zR, press=fields, crown=0.01, cell=lambda seg, y, z: TRIM if y < 0.8 else 'paint', lean=0.0, yLean=9, flare=0.012)
    b.build()
    hw = b.hw
    for sx in (-1, 1):
        s = b.s(sx)
        for z0, z1, _, _, d in fields:
            shutter(b, sx, z0, z1, y0, y1, d)
        if bonn:
            b.patch(YELLOW, s, (zR + 0.1, zF - 0.05, 1.26, 1.26, 1.31, 1.31), 0.006, 12, 1)
        else:
            b.patch(WHITE, s, (zR + 0.1, zF - 0.05, 1.1, 1.1, 1.27, 1.27), 0.006, 12, 1)
            b.patch(NEON, s, (zR + 0.1, zF - 0.05, T - 0.115, T - 0.115, T - 0.085, T - 0.085), 0.006, 6, 1)
        b.text(WHITE, s, word, (zR + zF) / 2, T - 0.215, 0.2, 0.008, -sx, 1.25)
        for k in range(4):
            b.on(WHITE).rbox((0.03, 0.035, 0.16), s(lerp(zR + 0.4, zF - 0.4, k / 3), T - 0.045, 0.01), 0.01)
        za, zb = axles[0] + 0.62, zF - 0.1  # Klappe zwischen den Achsen
        if zb - za > 0.5:
            b.panel(TRIM, s, (za + zb) / 2, 0.86, zb - za - 0.1, 0.3, 0.03, 0.006, SEAM, 0.006)
            grip(b, sx, (za + zb) / 2, 0.93)
        b.on(TRIM).rbox((0.32, 0.05, 0.2), (sx * (hw - 0.26), T + 0.02, zR + 0.2), 0.015)
        b.on(('blauA' if sx > 0 else 'blauB') if bonn else BLUE).rbox((0.29, 0.13, 0.16), (sx * (hw - 0.26), T + 0.09, zR + 0.2), 0.05)
        b.on(WHITE).rbox((0.24, 0.09, 0.05), (sx * 0.72, T - 0.09, zR - 0.02), 0.015)
        b.on(BLUE).rbox((0.14, 0.05, 0.03), (sx * (hw - 0.2), T - 0.24, zR - 0.012), 0.01)
    chevrons(b, 0.5, hw - 0.08, 1.12, T - 0.3, NEON, RED, 0.16)
    r = b.r
    b.panel(ALU, r, 0, (1.12 + T - 0.22) / 2, 0.94, T - 0.22 - 1.12, 0.03, 0.006, BLACK, 0.016)
    for k in range(1, 13):
        y = lerp(1.14, T - 0.24, k / 13)
        b.patch(GREY, r, (-0.45, 0.45, y - 0.006, y - 0.006, y + 0.006, y + 0.006), 0.012, 1, 1)
    b.on(CHROME).tube([r(-0.3, 1.22, 0.03), r(0.3, 1.22, 0.03)], 0.014, seg=5)
    for x in (hw - 0.42, hw - 0.12):  # Leiter zum Dach
        b.on(ALU).tube([(x, 0.9, zR - 0.05), (x, T + 0.1, zR - 0.05), (x, T + 0.16, zR + 0.05)], 0.016, seg=5)
    for k in range(7):
        b.on(ALU).tube([(hw - 0.42, 1.0 + 0.28 * k, zR - 0.05), (hw - 0.12, 1.0 + 0.28 * k, zR - 0.05)], 0.013, seg=5)
    return b


def fold_ladder(p, z0, z1, y, w=0.62):
    """Tragbare Leiter flach auf dem Dach: zwei Teile übereinander."""
    for j, k in ((0, 1.0), (1, 0.84)):
        yy = y + 0.1 * j
        for sx in (-1, 1):
            p.on(ALU).rbox((0.05, 0.08, z1 - z0), (sx * w / 2 * k, yy, (z0 + z1) / 2), 0.0125)
        n = round((z1 - z0) / 0.32)
        for i in range(n):
            z = z0 + 0.16 + 0.32 * i
            p.on(ALU).tube([(-w / 2 * k, yy, z), (w / 2 * k, yy, z)], 0.015, seg=4)


def roof_rail(p, hw, z0, z1, y):
    for sx in (-1, 1):
        x = sx * hw
        p.on(ALU).tube([(x, y - 0.02, z0), (x, y + 0.17, z0 + 0.03), (x, y + 0.17, z1 - 0.03), (x, y - 0.02, z1)], 0.017, seg=5)
        for k in range(1, 4):
            p.on(ALU).tube([(x, y, lerp(z0, z1, k / 4)), (x, y + 0.17, lerp(z0, z1, k / 4))], 0.012, seg=4)


def turntable(p, y, z):
    """Drehkranz mit Lagerböcken, Hubzylindern und Bedienstand; Leiterlager bei y + 0,55."""
    disc = lambda r0, r1, a, b, mat: p.on(mat).grid([[(math.cos(k / 20 * TAU) * r, yy, z + math.sin(k / 20 * TAU) * r) for k in range(21)] for r, yy in ((r0, a), (r1, b), (0.001, b + 0.002))], lambda q: (q[0], 0.3, q[2] - z))
    disc(0.8, 0.8, y, y + 0.09, STEEL)
    disc(0.72, 0.68, y + 0.09, y + 0.2, GREY)
    for sx in (-1, 1):
        slab(p, RED, [(z - 0.42, y + 0.18), (z + 0.55, y + 0.18), (z + 0.2, y + 0.66), (z - 0.08, y + 0.68), (z - 0.2, y + 0.6)], sx * 0.54 - 0.04, sx * 0.54 + 0.04)
        p.on(CHROME).tube([(sx * 0.4, y + 0.24, z + 0.5), (sx * 0.4, y + 0.5, z + 1.3)], 0.045, seg=7)
        p.on(BLACK).tube([(sx * 0.4, y + 0.2, z + 0.4), (sx * 0.4, y + 0.36, z + 0.88)], 0.065, seg=7)
    p.on(TRIM).rbox((0.46, 0.06, 0.6), (0.92, y + 0.2, z - 0.1), 0.015)  # Bedienstand links
    p.on(SEAT).rbox((0.4, 0.1, 0.38), (0.92, y + 0.45, z - 0.18), 0.04)
    p.on(SEAT).rbox((0.4, 0.42, 0.09), (0.92, y + 0.7, z - 0.38), 0.04)
    p.on(BLACK).rbox((0.36, 0.3, 0.12), (0.92, y + 0.55, z + 0.24), 0.03, -0.4)


def ladder_model(z1):
    """Ausfahrbare Leiter der Drehleiter mit Korb; Ursprung im Lager, z nach vorn. Drei Schüsse ineinander."""
    p = Teile()
    z0 = -0.4
    for j in range(3):
        w, y = 0.84 - 0.13 * j, 0.0 + 0.045 * j
        for sx in (-1, 1):
            x = sx * w / 2
            p.on(WHITE).rbox((0.05, 0.12, z1 - z0 - 0.25 * j), (x, y, (z0 + z1 + 0.25 * j) / 2), 0.012)
            if j:
                continue
            p.on(WHITE).tube([(x, y + 0.34, z0 + 0.3), (x, y + 0.34, z1 - 0.2)], 0.022, seg=5)
            n = 14
            for k in range(n):
                a, b = lerp(z0 + 0.3, z1 - 0.2, k / n), lerp(z0 + 0.3, z1 - 0.2, (k + 1) / n)
                p.on(WHITE).tube([(x, y + (0.33 if k % 2 else 0.04), a), (x, y + (0.04 if k % 2 else 0.33), b)], 0.013, seg=4)
        if j == 0:
            n = round((z1 - z0) / 0.33)
            for k in range(n):
                p.on(ALU).tube([(-w / 2, y, z0 + 0.2 + 0.33 * k), (w / 2, y, z0 + 0.2 + 0.33 * k)], 0.018, seg=5)
    # Korb
    z, y = z1 + 0.5, 0.06
    p.on(TRIM).rbox((0.98, 0.06, 0.98), (0, y, z), 0.02)
    for h, r in ((0.42, 0.016), (0.8, 0.024)):
        p.on(WHITE).tube([(-0.46, y + h, z - 0.46), (-0.46, y + h, z + 0.4), (-0.4, y + h, z + 0.46), (0.4, y + h, z + 0.46), (0.46, y + h, z + 0.4), (0.46, y + h, z - 0.46), (-0.46, y + h, z - 0.46)], r, seg=5)
    for x in (-0.46, 0, 0.46):
        for zz in (-0.46, 0, 0.46):
            if x or zz:
                p.on(WHITE).tube([(x, y, z + zz), (x, y + 0.8, z + zz)], 0.016, seg=5)
    p.on(RED).rbox((0.86, 0.36, 0.03), (0, y + 0.22, z + 0.475), 0.012)
    p.text(WHITE, ahead(z + 0.49), '112', 0, y + 0.22, 0.26, 0.004)
    p.on(ALU).tube([(0.2, y + 0.84, z + 0.42), (0.2, y + 0.92, z + 0.6), (0.2, y + 0.92, z + 0.82)], 0.035, seg=7)  # Wenderohr
    p.on(WHITE).rbox((0.2, 0.14, 0.1), (-0.25, y + 0.9, z + 0.46), 0.03)
    return p


def fire(L, kind, zShift):
    W, T = 2.4, 2.85
    zF, zR = L / 2 - 0.02 - 2.9 - 0.1, -L / 2
    axles = [-L * 0.22, -L * 0.36]
    b = fire_body(L, W, zF, zR, T, axles[::1], 'RÜSTWAGEN' if kind == 'rescue' else 'FEUERWEHR')
    chassis(b, L, W, zF + 0.1, axles, 0.94, guards=False)
    hw = b.hw
    if kind == 'pump':
        roof_rail(b, hw - 0.1, zR + 0.45, zF - 0.1, T)
        fold_ladder(b, zR + 0.5, zF - 0.15, T + 0.1)
        for z in (zR + 0.9, zF - 0.6):
            b.on(TRIM).rbox((0.9, 0.06, 0.08), (0, T + 0.04, z), 0.012)
        b.on(ALU).rbox((0.5, 0.3, 1.7), (-hw + 0.42, T + 0.16, (zR + zF) / 2 + 0.2), 0.03)  # Gerätekiste
        b.on(BLACK).rbox((0.03, 0.05, 0.2), (-hw + 0.155, T + 0.22, (zR + zF) / 2 + 0.2), 0.01)
        for k in range(3):  # Saugschläuche
            b.on(BLACK).tube([(hw - 0.62 + 0.15 * k, T + 0.09, zR + 0.7), (hw - 0.62 + 0.15 * k, T + 0.09, zF - 0.5)], 0.06, seg=8)
        b.on(STEEL).rbox((0.3, 0.12, 0.3), (0, T + 0.05, zF - 0.02), 0.03)  # Lichtmast, eingefahren
        b.on(WHITE).rbox((0.62, 0.16, 0.14), (0, T + 0.3, zF - 0.02), 0.04)
        b.on(GREY).tube([(0, T + 0.1, zF - 0.02), (0, T + 0.24, zF - 0.02)], 0.04, seg=7)
    elif kind == 'ladder':
        turntable(b, T, zR + 1.0)
        for sx in (-1, 1):
            for z in (zR + 0.62, zF - 0.45):
                b.on(STEEL).rbox((0.36, 0.1, 0.42), (sx * (hw - 0.2), 0.5, z), 0.03)
                b.on(CHROME).tube([(sx * (hw - 0.2), 0.54, z), (sx * (hw - 0.2), 0.7, z)], 0.05, seg=7)
        b.on(TRIM).rbox((0.9, 0.42, 0.14), (0, T + 0.21, zF - 0.4), 0.03)
    elif kind == 'tanker':
        z0, z1 = zR + 0.42, zF - 0.12
        oval = lambda k: [(math.cos(g) * 1.0 * k, T + 0.12 + math.sin(g) * 0.68 * k) for g in (i / 24 * TAU for i in range(24))]
        zs = [z0, z0 + 0.03, z0 + 0.1, z1 - 0.1, z1 - 0.03, z1]
        ks = {z0: 0.84, z0 + 0.03: 0.93, z0 + 0.1: 1.0, z1 - 0.1: 1.0, z1 - 0.03: 0.93, z1: 0.84}
        tunnel(b, 'paint', lambda z: oval(ks[z]), zs)
        for u in (0.18, 0.5, 0.82):
            z = lerp(z0, z1, u)
            tunnel(b, ALU, oval(1.012), [z - 0.05, z + 0.05], (False, False))
        for u in (0.33, 0.67):
            z = lerp(z0, z1, u)
            b.on(STEEL).tube([(0, T + 0.78, z), (0, T + 0.86, z)], 0.27, seg=14)
            b.on(CHROME).tube([(-0.2, T + 0.89, z), (0.2, T + 0.89, z)], 0.016, seg=5)
        for sx in (-1, 1):
            b.on(ALU).rbox((0.3, 0.03, z1 - z0 - 0.3), (sx * 0.5, T + 0.76, (z0 + z1) / 2), 0.01)
            b.text(WHITE, lambda zz, y, off, sx=sx: (sx * (math.cos(math.asin(clamp((y - T - 0.12) / 0.68, -1, 1))) * 1.0 + off), y, zz), 'WASSER 9000 L', (z0 + z1) / 2, T + 0.33, 0.21, 0.014, -sx)
        z = z1 - 0.35  # Dachmonitor
        b.on(STEEL).tube([(0, T + 0.76, z), (0, T + 1.02, z)], 0.11, seg=9)
        b.on(RED).tube([(0, T + 1.06, z - 0.15), (0, T + 1.1, z + 0.2), (0, T + 1.2, z + 0.75)], lambda u: lerp(0.085, 0.05, u), seg=9)
        b.on(CHROME).tube([(0, T + 1.2, z + 0.72), (0, T + 1.215, z + 0.84)], 0.06, seg=9)
    else:
        z = zR + 0.55  # Ladekran, zusammengelegt
        b.on(STEEL).tube([(0, T, z), (0, T + 0.2, z)], 0.32, seg=12)
        b.on(RED).rbox((0.3, 0.72, 0.3), (0, T + 0.5, z), 0.05)
        b.on(RED).tube([(0, T + 0.82, z - 0.08), (0, T + 0.94, z + 1.85)], 0.14, seg=4, squash=(1.0, 1.1))
        b.on(RED).tube([(0, T + 1.12, z + 1.95), (0, T + 0.98, z + 0.5)], 0.1, seg=4)
        b.on(BLACK).tube([(0, T + 0.36, z + 0.2), (0, T + 0.62, z + 0.52)], 0.065, seg=8)
        b.on(CHROME).tube([(0, T + 0.62, z + 0.52), (0, T + 0.85, z + 0.8)], 0.038, seg=7)
        b.on(STEEL).tube([(0, T + 0.98, z + 0.6), (0, T + 0.78, z + 0.6), (0.04, T + 0.7, z + 0.6), (0, T + 0.66, z + 0.55)], 0.022, seg=5)
        roof_rail(b, hw - 0.1, zR + 1.2, zF - 0.1, T)
        l0, l1 = lerp(zR, zF, 0.5), zF - 0.15
        for x in (-0.5, 0.5):
            b.on(ALU).rbox((0.82, 0.42, l1 - l0), (x, T + 0.23, (l0 + l1) / 2), 0.04)
            for u in (0.25, 0.75):
                b.on(STEEL).rbox((0.84, 0.44, 0.04), (x, T + 0.23, lerp(l0, l1, u)), 0.01)
                b.on(BLACK).rbox((0.05, 0.08, 0.1), (x * 1.86, T + 0.33, lerp(l0, l1, u)), 0.012)
    return vehicle(b, 'Kabine-Feuer', L, 0.92, 'fire')


def garbage(L=7.2, W=2.4, cabin='Kabine-Müll', bonn=False):
    cabR = L / 2 - 0.02 - 2.1
    zF, zR = cabR - 0.25, -L / 2
    axles = [-L * 0.22, -L * 0.36]
    p = Teile()
    chassis(p, L, W, cabR, axles, 0.94, zEnd=zR)
    pR, y0, y1, w = zR + 1.5, 1.05, 3.12, W * 0.98
    hw = w / 2
    # Sammelbehälter mit bauchigen Seiten
    prof = [(hw * x, y) for x, y in ((0.9, y0), (0.96, y0 + 0.12), (1.0, y0 + 0.5), (1.0, 2.2), (0.985, 2.6), (0.93, 2.88), (0.82, 3.03), (0.6, y1 - 0.02), (0.3, y1))]
    prof = prof + [(-x, y) for x, y in prof[::-1]]
    k0 = lambda z: 1 - 0.03 * (z >= zF - 0.001) - 0.0 * z
    tunnel(p, 'paint', lambda z: [(x * k0(z), y0 + (y - y0) * k0(z)) for x, y in prof], [pR, lerp(pR, zF, 0.5), zF - 0.08, zF])
    n = 5
    for k in range(n):
        z = lerp(pR + 0.12, zF - 0.2, k / (n - 1))
        tunnel(p, 'paint', [(x * 1.022, y0 + (y - y0) * 1.012) for x, y in prof], [z - 0.045, z + 0.045], (True, True))
    for sx in (-1, 1):
        s = side(sx, hw * 1.0)
        for k in range(n - 1):
            a, b = (lerp(pR + 0.12, zF - 0.2, (k + d) / (n - 1)) + e for d, e in ((0, 0.05), (1, -0.05)))
            if not bonn:
                p.patch(WHITE, s, (a, b, 1.62, 1.62, 1.72, 1.72), 0.006, 1, 1)
        if bonn:  # Werbetafel wie an den Bonner Wagen, Inhalt erfunden
            t, zm = side(sx, hw * 1.02), (pR + zF) / 2
            p.on(ALU).rbox((0.05, 1.12, 2.3), (sx * hw * 1.015, 1.95, zm), 0.01)
            p.patch(0x2f7fc0, t, (zm - 1.1, zm + 1.1, 1.44, 1.44, 2.46, 2.46), 0.024, 1, 1)
            p.patch(WHITE, t, (zm - 1.1, zm + 1.1, 1.44, 1.44, 1.6, 1.6), 0.028, 1, 1)
            p.text(WHITE, t, 'RICHTIG', zm, 2.22, 0.3, 0.031, -sx)
            p.text(WHITE, t, 'TRENNEN', zm, 1.92, 0.3, 0.031, -sx)
            p.text(0x2f7fc0, t, 'für Bonn', zm, 1.52, 0.14, 0.034, -sx)
        else:
            p.text(WHITE, side(sx, hw * 1.02), 'STADTREINIGUNG', (pR + zF) / 2, 2.12, 0.26, 0.006, -sx)
            p.text(WHITE, side(sx, hw * 1.02), 'Sauber für alle', (pR + zF) / 2, 1.86, 0.15, 0.006, -sx)
        p.on('amber').rbox((0.02, 0.05, 0.1), (sx * (hw * 0.96), 1.14, zF - 0.4), 0.008)
    # Schüttung: Seitenwangen mit schräger Oberkante, dunkle Öffnung, Presskolben
    wall = [(pR + 0.04, 0.98), (pR + 0.04, 3.2), (pR - 0.42, 3.2), (zR + 0.42, 2.92), (zR + 0.12, 2.55), (zR + 0.08, 1.75), (zR + 0.02, 1.3), (zR + 0.25, 0.98)]
    for sx in (-1, 1):
        x = sx * (hw - 0.03)
        slab(p, 'paint', wall, x - 0.05, x + 0.05)
        p.on('paint').tube([(sx * (hw + 0.025), y, z) for z, y in wall[1:7]], 0.03, seg=5)
        q = back(zR + 0.1)
        for k in range(6):
            y = 1.62 + 0.15 * k
            p.on(RED if k % 2 else WHITE).rbox((0.1, 0.15, 0.03), (sx * (hw - 0.03), y, lerp(zR + 0.06, zR + 0.1, k / 5)), 0.004)
    top = [w_ for w_ in wall[1:5]]
    x = hw - 0.08
    for (za, ya), (zb, yb) in zip(top, top[1:]):
        p.on('paint').face([(-x, ya - 0.02, za), (x, ya - 0.02, za), (x, yb - 0.02, zb), (-x, yb - 0.02, zb)], (0, 1, -0.4))
    p.on(STEEL).face([(-x, 2.55, zR + 0.13), (x, 2.55, zR + 0.13), (x, 2.1, zR + 0.3), (-x, 2.1, zR + 0.3)], (0, 0, -1))
    p.on(BLACK).face([(-x, 2.1, zR + 0.3), (x, 2.1, zR + 0.3), (x, 1.5, pR - 0.3), (-x, 1.5, pR - 0.3)], (0, 0, -1))
    p.on(STEEL).grid([[(u, y, z) for u in (-x, x)] for y, z in ((1.3, zR + 0.04), (1.22, zR + 0.3), (1.2, zR + 0.8), (1.5, pR - 0.3))], (0, 1, -0.2))
    p.on(STEEL).face([(-x, 1.3, zR + 0.04), (x, 1.3, zR + 0.04), (x, 1.0, zR + 0.22), (-x, 1.0, zR + 0.22)], (0, 0, -1))
    for k in range(5):  # Heckplatte: Warnbalken
        p.patch(NEON if k % 2 else RED, lambda d, y, off: (d, y, zR + 0.13 - off + (2.55 - y) * 0.17 / 0.45 * 1.0), (lerp(-0.8, 0.8, k / 5), lerp(-0.8, 0.8, (k + 1) / 5), 2.24, 2.24, 2.42, 2.42), 0.008, 1, 1)
    # Tonnenlifter: Rahmen, Kamm, Hubarme
    for sx in (-1, 1):
        p.on(GREY).tube([(sx * 0.72, 1.7, zR + 0.12), (sx * 0.72, 1.42, zR - 0.14), (sx * 0.72, 0.98, zR - 0.16)], 0.04, seg=6)
        p.on(CHROME).tube([(sx * 0.95, 1.15, zR + 0.05), (sx * 0.95, 1.6, zR - 0.02)], 0.03, seg=6)
        p.on(ALU).rbox((0.46, 0.04, 0.36), (sx * (W / 2 - 0.28), 0.5, zR - 0.17), 0.012)  # Trittbrett
        p.on(YELLOW).tube([(sx * (hw + 0.035), 1.35, zR + 0.12), (sx * (hw + 0.075), 1.4, zR + 0.06), (sx * (hw + 0.075), 2.0, zR + 0.06), (sx * (hw + 0.035), 2.05, zR + 0.12)], 0.018, seg=5)
        p.on('amber').ellipsoid((sx * 0.85, 3.02, zR + 0.62), (0.08, 0.11, 0.08), 10, 6)
        p.on(TRIM).rbox((0.2, 0.05, 0.2), (sx * 0.85, 2.96, zR + 0.62), 0.012)
    p.on(GREY).rbox((1.6, 0.1, 0.06), (0, 1.38, zR - 0.15), 0.02)
    for k in range(9):
        p.on(CHROME).rbox((0.05, 0.09, 0.05), (-0.7 + 0.175 * k, 1.46, zR - 0.15), 0.01)
    p.on(GREY).rbox((1.5, 0.07, 0.05), (0, 1.02, zR - 0.16), 0.02)
    flank(p, W, axles[0] + 0.7, cabR + 0.12)
    p.on('amber').rbox((0.55, 0.12, 0.2), (0, 2.96, cabR + 1.05), 0.04)
    p.on(TRIM).rbox((0.66, 0.05, 0.26), (0, 2.88, cabR + 1.05), 0.015)
    return vehicle(p, cabin, L, 0.92, 'garbage')


def truck(kind):
    L, W = 9.0, 2.5
    cabR = L / 2 - 0.02 - 2.1
    zF, zR = cabR - 0.25, -L / 2
    axles = [-L * 0.245, -L * 0.37]
    p = Teile()
    chassis(p, L, W, cabR, axles, 0.85)
    flank(p, W, axles[0] + 0.72, cabR + 0.2)
    if kind == 'koffer':
        box_body(p, W, zF, zR, cabR)
        deflector(p, W * 0.86, L / 2 - 0.62, cabR + 0.04, 2.98, 0.66)
        for sx in (-1, 1):  # Seitenverkleidung hinter dem Fahrerhaus
            p.on('paint').rbox((0.04, 2.0, 0.16), (sx * (W / 2 - 0.06), 1.95, cabR - 0.06), 0.015)
        p.on(CHROME).tube([(W / 2 - 0.3, 0.9, cabR - 0.12), (W / 2 - 0.3, 3.3, cabR - 0.12), (W / 2 - 0.3, 3.42, cabR - 0.18)], 0.055, seg=8)
    else:
        tarp(p, W * 0.98, zF, zR, PLANE if kind == 'militaer' else 0x7a6a48)
        if kind == 'militaer':  # Ersatzrad und Kanister hinter dem Fahrerhaus
            p.on(0x1b1c1e).tube([(0.35, 1.75, cabR - 0.2), (0.35, 1.75, cabR - 0.02)], 0.45, seg=16)
            for k in (0, 1):
                p.on('paint').rbox((0.32, 0.44, 0.15), (-0.45 - 0.37 * k, 1.5, cabR - 0.12), 0.03)
    return vehicle(p, 'Kabine-Militär' if kind == 'militaer' else 'Kabine', L, 0.83, 'truck')


def flatbed():
    """Abschleppwagen: Fahrgestell; die bewegliche Fläche ist ein eigenes Modell."""
    L, W = 9.2, 2.5
    cabR = L / 2 - 0.02 - 2.1
    axles = [-L * 0.22, -L * 0.36]
    p = Teile()
    chassis(p, L, W, cabR, axles, 0.94)
    flank(p, W, axles[0] + 0.66, -0.35, tanks=False)
    hw = W / 2
    for sx in (-1, 1):  # Werkzeugkästen, Luftkessel
        p.on('paint').rbox((0.46, 0.5, 1.3), (sx * (hw - 0.25), 0.76, 0.4), 0.03)
        p.panel(ALU, side(sx, hw - 0.02), 0.4, 0.76, 1.16, 0.38, 0.03, 0.006, BLACK, 0.008)
        p.on(BLACK).rbox((0.03, 0.05, 0.16), (sx * (hw + 0.0), 0.86, 0.4), 0.01)
        tunnel(p, ALU, [(sx * (hw - 0.31) + x, y) for x, y in rrect(0.5, 0.48, 0.98, 0.12, 0.12, 3)], [1.2, 1.22, 2.02, 2.04])
        p.on('amber').rbox((0.02, 0.05, 0.1), (sx * (hw + 0.0), 0.6, -0.8), 0.008)
    # Lichtbalken auf dem Dach
    p.on(TRIM).rbox((1.5, 0.06, 0.28), (0, 3.09, cabR + 1.0), 0.02)
    for x in (-0.5, 0.5):
        p.on('amber').rbox((0.46, 0.15, 0.24), (x, 3.18, cabR + 1.0), 0.05)
    p.on(WHITE).rbox((0.44, 0.13, 0.2), (0, 3.17, cabR + 1.0), 0.04)
    for sx in (-1, 1):
        p.text(BLACK, side(sx, hw), 'ABSCHLEPPDIENST', cabR + 0.98, 1.36, 0.115, 0.008, -sx, 1.1)
    return vehicle(p, 'Kabine', L, 0.92, 'flatbed')


def bed():
    """Kippladefläche im Drehpunktsystem (`flatbedDims.ts`): Riffelblech, Schienen, Kopfwand mit Winde, Warnkante."""
    W, z0, z1, top = 2.5, -0.9, 6.0, 0.1
    hw, zm = W / 2, (z0 + z1) / 2
    p = Teile()
    p.on(STEEL).rbox((W * 0.98, 0.1, z1 - z0), (0, top - 0.05, zm), 0.012)
    for k in range(11):  # Querträger unter der Fläche
        p.on(BLACK).rbox((W * 0.9, 0.09, 0.07), (0, top - 0.14, lerp(z0 + 0.3, z1 - 0.3, k / 10)), 0.01)
    for sx in (-1, 1):
        p.on(BLACK).rbox((0.1, 0.16, z1 - z0 - 0.2), (sx * 0.55, top - 0.17, zm), 0.012)
    n = 24
    for k in range(n):  # Riffelung im Fischgrätmuster
        z = lerp(z0 + 0.25, z1 - 0.45, k / (n - 1))
        for j in range(8):
            x, d = -1.02 + 0.29 * j, 0.05 if (j + k) % 2 else -0.05
            p.on(GREY).face([(x - 0.08, top + 0.004, z - d - 0.012), (x + 0.08, top + 0.004, z + d - 0.012), (x + 0.08, top + 0.004, z + d + 0.012), (x - 0.08, top + 0.004, z - d + 0.012)], (0, 1, 0))
    for sx in (-1, 1):
        x = sx * (hw - 0.05)
        p.on(YELLOW).rbox((0.1, 0.2, z1 - z0), (x, top + 0.08, zm), 0.025)
        p.on(CHROME).tube([(x, top + 0.24, z0 + 0.1), (x, top + 0.24, z1 - 0.2)], 0.028, seg=6)
        for k in range(8):
            z = lerp(z0 + 0.3, z1 - 0.5, k / 7)
            p.on(CHROME).tube([(x, top + 0.17, z), (x, top + 0.24, z)], 0.018, seg=5)
            p.on(BLACK).tube([(sx * (hw - 0.12), top + 0.06 + 0.05 * math.sin(g), z + 0.4 + 0.05 * math.cos(g)) for g in (i / 8 * TAU for i in range(9))], 0.012, seg=4, caps=False)
        for k in range(3):
            p.on('amber').rbox((0.02, 0.05, 0.1), (sx * (hw + 0.002), top + 0.08, lerp(z0 + 0.8, z1 - 0.8, k / 2)), 0.006)
        p.on(BLACK).rbox((0.34, 0.16, 0.06), (sx * (hw - 0.3), top - 0.12, z0 - 0.27), 0.02)
        p.on('tail').rbox((0.16, 0.11, 0.03), (sx * (hw - 0.36), top - 0.12, z0 - 0.3), 0.01)
        p.on('amber').rbox((0.11, 0.11, 0.03), (sx * (hw - 0.21), top - 0.12, z0 - 0.3), 0.01)
    slab(p, YELLOW, [(z0 + 0.06, top), (z0 + 0.06, top - 0.13), (z0 - 0.24, top - 0.13), (z0 - 0.29, top - 0.1), (z0 - 0.1, top - 0.005)], -hw * 0.98, hw * 0.98)
    n = 10
    for k in range(n):
        x0, x1 = lerp(-0.98, 0.98, k / n) * hw, lerp(-0.98, 0.98, (k + 1) / n) * hw
        q = lambda x, zz: (x, top + 0.006 - max(0, z0 - 0.1 - zz) * 0.5, zz)
        p.on(BLACK if k % 2 else 0xd8d8d0).face([q(x0, z0 + 0.05), q(x1, z0 + 0.05), q(x1, z0 - 0.1), q(x0, z0 - 0.1)], (0, 1, 0))
    # Kopfwand: Rohrrahmen mit Gitter, Arbeitsscheinwerfer, Seilwinde
    z = z1 - 0.09
    p.on(YELLOW).tube([(-hw * 0.94, top, z), (-hw * 0.94, top + 1.12, z), (-hw * 0.86, top + 1.24, z), (hw * 0.86, top + 1.24, z), (hw * 0.94, top + 1.12, z), (hw * 0.94, top, z)], 0.05, seg=7)
    p.on(YELLOW).rbox((W * 0.92, 0.36, 0.06), (0, top + 0.18, z), 0.02)
    for k in range(-5, 6):
        p.on(BLACK).tube([(k * 0.2, top + 0.34, z), (k * 0.2, top + 1.22, z)], 0.013, seg=4)
    for y in (0.62, 0.92):
        p.on(BLACK).tube([(-hw * 0.93, top + y, z), (hw * 0.93, top + y, z)], 0.015, seg=4)
    for sx in (-1, 1):
        p.on(BLACK).rbox((0.2, 0.15, 0.1), (sx * 0.8, top + 1.36, z), 0.03)
        p.on(WHITE).rbox((0.16, 0.11, 0.02), (sx * 0.8, top + 1.36, z - 0.055), 0.008)
        slab(p, STEEL, [(5.05, top), (5.05, top + 0.5), (5.2, top + 0.62), (5.45, top + 0.62), (5.6, top + 0.5), (5.6, top)], sx * 0.6 - 0.03, sx * 0.6 + 0.03)
    p.on(BLACK).rbox((0.24, 0.3, 0.3), (0.76, 0.45, 5.3), 0.04)  # Motor der Winde; die Trommel dreht sich und steckt in `abschleppen.py`
    return p


def vehicle(p, cabin, L, plateY, style):
    """Kopfdaten eines zusammengesetzten Fahrzeugs."""
    c, dz = CABS[cabin].info, L / 2 - 0.02
    x, y, z, s = c['seat']
    d = c['door']
    m = {'plates': [[0.94, round(c['plate'] + dz, 4)], [plateY, round(-L / 2 - 0.075, 4)]], 'seat': [x, y, round(z + dz, 4), s], 'sign': False,
         'door': [round(d[0] + dz, 4), round(d[1], 4), d[2], d[3]], 'use': [[cabin, round(dz, 4)]], 'keep': getattr(p, 'press', ())}
    return m, p.skins, style


CABS = {}


def models():
    empty = lambda **k: {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, **k}
    CABS.update({'Kabine': cab(2.5, 3.0, 'zivil'), 'Kabine-Militär': cab(2.5, 3.0, 'militaer'), 'Kabine-Feuer': cab(2.4, 3.0, 'feuer'), 'Kabine-Müll': cab(2.4, 2.85, 'muell')})
    out = {n: (empty(), b.skins, '') for n, b in CABS.items()}
    out['LKW'] = truck('koffer')
    out['Militär-LKW'] = truck('militaer')
    out['Konvoi-LKW'] = truck('konvoi')
    for name, L, kind in (('Feuerwehr', 8.2, 'pump'), ('Drehleiter', 10.4, 'ladder'), ('Tanklöschfahrzeug', 9.2, 'tanker'), ('Rüstwagen', 7.6, 'rescue')):
        out[name] = fire(L, kind, 0)
    out['Müllwagen'] = garbage()
    out['Abschleppwagen'] = flatbed()
    out['Abschlepp-Fläche'] = (empty(), bed().skins, '')
    out['Drehleiter-Leiter'] = (empty(scale=3000), ladder_model(8.75).skins, '')
    return out
