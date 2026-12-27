"""Modelliert Kastenwagen und Wohnmobil (Lastwagen: `lastwagen.py`) und schreibt src/vehicles/service.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/nutzfahrzeuge.py
Maße wie im Spiel: Meter, y nach oben, Fahrtrichtung +z, links = +x. Kabine und Achsen folgen `vanShape` in
vehicles/heavyBody.ts. Varianten (Krankenwagen ausgenommen) bestehen aus dem Grundmodell (`use`) und eigenen Teilen.
"""
import math
import os
import sys

from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import BLACK, CHROME, LINING, SEAM, SEAT, TAU, TRIM, curve, export, lerp, make, paint_preview, scene  # noqa: E402
from karosserie import ALU, BLUE, GREY, NEON, RED, RUBBER, WHITE, YELLOW, Body, chevrons, grip, broken, headlight, star_of_life, stripes, thin  # noqa: E402
import busse  # noqa: E402
import lastwagen  # noqa: E402
import rettung  # noqa: E402
import rettungsheli  # noqa: E402
from unterboden import underbody  # noqa: E402


# ---------- Kabine der Kastenwagen ----------

def van_body(W, zF, zR, t, R, zCab, axles, press=(), extra=(), gate=None, tone=None, rows=()):
    """tone(Abschnitt, y, z): eigene Farbe statt Lack (Beklebung ohne aufgesetzte Flächen), rows: Höhen ihrer Kanten."""
    belt, cowl, wT = t + 0.13, t + 0.25, R - 0.2
    front = lambda y: curve([(0.33, -0.09), (0.4, -0.02), (0.5, 0.0), (0.62, 0.0), (0.66, -0.018), (t - 0.15, -0.03), (t, -0.06), (t + 0.06, -0.12), (t + 0.13, -0.28),
                             (t + 0.2, -0.48), (cowl, -0.64), (wT, -1.22), (R - 0.1, -1.36), (R - 0.05, -1.5), (R - 0.02, -1.65), (R, -1.85)], y)
    inset = lambda y: curve([(0.33, 0.06), (0.42, 0.015), (0.55, 0.0), (t - 0.07, 0.0), (t - 0.035, 0.014), (t, 0.002), (t + 0.1, 0.01), (wT, 0.085), (R - 0.1, 0.12),
                             (R - 0.05, 0.16), (R - 0.02, 0.21), (R, 0.31)], y)
    rear = lambda y: curve([(t, 0.0), (wT, 0.03), (R - 0.1, 0.05), (R - 0.05, 0.075), (R - 0.02, 0.11), (R, 0.18)], y)
    cF, cR = zF - 0.5, zCab + 0.1

    def cell(seg, y, z):
        if y < 0.5 and seg != 'S':
            return TRIM
        if seg in 'FC' and cowl < y < wT:
            return 'glass' if seg == 'F' else 'paint'
        if seg == 'S' and belt < y < wT and cR < z < cF:
            return 'glass'
        return tone(seg, y, z) if tone else 'paint'

    ys = [*rows, *(gate[1:] if gate else ()), 0.33, 0.37, 0.42, 0.5, 0.56, 0.62, 0.66, 0.72, t - 0.15, t - 0.07, t - 0.035, t, t + 0.03, t + 0.06, t + 0.1, belt, t + 0.165, t + 0.2, cowl,
          lerp(cowl, wT, 0.33), lerp(cowl, wT, 0.67), wT, R - 0.15, R - 0.1, R - 0.07, R - 0.05, R - 0.03, R - 0.02, R]
    b = Body(W, zF, zR, ys, [cF, cR, zCab - 0.1, *extra], front, inset, rear, axles, piv=cR, press=press, cell=cell)
    b.panes, b.gate, b.bunt = 'alle', gate, tone is not None
    b.t, b.R, b.belt, b.cowl, b.wT, b.zCab, b.cF, b.cR = t, R, belt, cowl, wT, zCab, cF, cR
    b.build()
    cab(b)
    return b


def cab(b):
    """Gesicht, Türen, Spiegel, Innenraum."""
    t, R, hw, zF = b.t, b.R, b.hw, b.zF
    f = b.f
    # Scheibenrahmen und Wischer
    a = lambda y: hw - b.inset(y) - b.rF
    ys = [lerp(b.cowl, b.wT, k / 5) for k in range(6)]
    for y in (b.cowl, b.wT):
        b.on(RUBBER).tube([f(a(y) * k / 5, y, 0.002) for k in range(-5, 6)], 0.016, seg=5)
    for sx in (-1, 1):
        b.on(RUBBER).tube([f(sx * a(y), y, 0.002) for y in ys], 0.018, seg=5)
        b.on(RUBBER).tube([f(sx * 0.06, b.cowl - 0.012, 0.012), f(sx * 0.36, b.cowl + 0.045, 0.02), f(sx * 0.68, b.cowl + 0.03, 0.02)], 0.009, seg=4)
        s = b.s(sx)
        # Rahmen der Seitenscheibe: vorn läuft er mit der A-Säule
        front_edge = [s(b.side_z(b.cF, y), y, 0.002) for y in (b.belt, *ys[1:], )]
        back_edge = [s(b.cR, y, 0.002) for y in (b.belt, *ys[1:])]
        n = 6
        low = [s(lerp(b.cR, b.side_z(b.cF, b.belt), k / n), b.belt, 0.002) for k in range(n + 1)]
        top = [s(lerp(b.cR, b.side_z(b.cF, b.wT), k / n), b.wT, 0.002) for k in range(n + 1)]
        for path in (front_edge, back_edge, low, top):
            b.on(RUBBER).tube(path, 0.014, seg=4)
        zq = lerp(b.cR, b.side_z(b.cF, b.belt), 0.78)  # Dreiecksscheibe
        yq = max(y for y in (lerp(b.belt, b.wT, k / 24) for k in range(25)) if b.side_z(b.cF, y) >= zq - 0.01)  # endet an der A-Säule
        b.on(RUBBER).tube([s(zq, lerp(b.belt, yq, k / 3), 0.0) for k in range(4)], 0.016, seg=4)
        # Fahrertür: Fugen, Griff, Schutzleiste
        z0, z1 = b.cR - 0.05, b.axles[0] + 0.06
        b.line(SEAM, s, [(z0, b.wT + 0.02), (z0, 0.42), (b.axles[0] - b.arch - 0.03, 0.42)], 0.006)
        b.line(SEAM, s, [(z1 - 0.02, b.belt - 0.02), (z1, 0.81)], 0.006)
        grip(b, sx, z0 + 0.15, t - 0.005)
        if not b.bunt:
            b.patch(TRIM, s, (b.axles[1] + b.arch + 0.05 if len(b.axles) > 1 else b.zR + 0.05, b.axles[0] - b.arch - 0.05, 0.56, 0.56, 0.64, 0.64), 0.012, 12, 1)
        # Spiegel: Arm, zweiteiliges Gehäuse, Glas nach hinten
        mz = b.side_z(b.cF, b.belt) - 0.06
        x = hw - b.inset(b.belt)
        with b.of('mirrorL' if sx > 0 else 'mirrorR'):
            b.on(BLACK).tube([(sx * (x - 0.03), b.belt + 0.03, mz), (sx * (x + 0.07), b.belt + 0.06, mz + 0.02), (sx * (x + 0.12), b.belt + 0.1, mz + 0.01)], 0.028, seg=6)
            b.on(BLACK).rbox((0.19, 0.31, 0.12), (sx * (x + 0.15), b.belt + 0.2, mz), 0.045)
            b.on('dark').rbox((0.15, 0.17, 0.012), (sx * (x + 0.15), b.belt + 0.25, mz - 0.058), 0.005)
            b.on('dark').rbox((0.15, 0.07, 0.012), (sx * (x + 0.15), b.belt + 0.105, mz - 0.058), 0.005)
            b.on('amber').rbox((0.012, 0.03, 0.06), (sx * (x + 0.245), b.belt + 0.2, mz + 0.01), 0.004)
        with b.of(('mirrorL' if sx > 0 else 'mirrorR') + '!'):  # abgerissener Arm
            b.on(BLACK).tube([(sx * (x - 0.03), b.belt + 0.03, mz), (sx * (x + 0.045), b.belt + 0.052, mz + 0.012)], 0.027, seg=6)
            b.on(0xa02020).tube([(sx * (x + 0.04), b.belt + 0.05, mz + 0.01), (sx * (x + 0.075), b.belt - 0.05, mz)], 0.006, seg=4)
        # Scheinwerfer um die Ecke gezogen
        d1 = a(t - 0.1) + b.rF * 1.05
        lamp = (0.53, d1, t - 0.2, t - 0.15, t - 0.05, t + 0.015)
        headlight(b, sx, lamp)
        # Nebelscheinwerfer und Stoßfängerecken
        b.panel(BLACK, f, sx * 0.72, 0.455, 0.2, 0.09, 0.035, 0.012)
        b.on('head').ellipsoid(f(sx * 0.72, 0.455, 0.014), (0.034, 0.034, 0.014), 10, 4)
    # Kühlergrill mit Rahmen, Lamellen und Emblem; Lufteinlass
    g = b.patch(BLACK, f, (-0.5, 0.5, t - 0.2, t - 0.2, t - 0.05, t - 0.05), 0.01, 10, 2)
    b.frame(CHROME, g, 0.01)
    for k in (0.3, 0.68):
        y = lerp(t - 0.2, t - 0.05, k)
        b.patch(CHROME, f, (-0.48, 0.48, y - 0.011, y - 0.011, y + 0.011, y + 0.011), 0.022, 10, 1)
    b.on(CHROME).tube([(math.cos(k / 16 * TAU) * 0.062, t - 0.125 + math.sin(k / 16 * TAU) * 0.062, f(0, t - 0.125, 0.034)[2]) for k in range(17)], 0.008, seg=4, caps=False)
    b.panel(TRIM, f, 0, t - 0.125, 0.11, 0.11, 0.054, 0.03)
    b.panel(BLACK, f, 0, 0.45, 1.12, 0.1, 0.04, 0.01)
    for k in range(3):
        b.patch(TRIM, f, (-0.54, 0.54, 0.418 + 0.028 * k, 0.418 + 0.028 * k, 0.428 + 0.028 * k, 0.428 + 0.028 * k), 0.017, 8, 1)
    # Haubenfuge
    yh = t + 0.045
    d = a(yh) + b.rF * 0.75
    b.line(SEAM, f, [(-d, yh + 0.02), (-0.5, yh - 0.02), (0.5, yh - 0.02), (d, yh + 0.02)], 0.006)
    interior(b)


def interior(b):
    t, hw, zF, zCab = b.t, b.hw, b.zF, b.zCab
    zs, hip, floor = zF - 1.62, t - 0.12, 0.52
    x = hw - 0.09
    L = b.on(LINING)
    L.face([(-x, floor, zCab - 0.08), (x, floor, zCab - 0.08), (x, floor, zF - 0.5), (-x, floor, zF - 0.5)], (0, 1, 0))
    y1 = b.R - 0.08
    L.grid([[(u * lerp(x, x - 0.14, k / 3), lerp(floor, y1, k / 3), zCab - 0.08) for u in (-1, 0, 1)] for k in range(4)], (0, 0, 1))
    for sx in (-1, 1):  # Türverkleidung
        L.face([(sx * x, floor, zCab - 0.08), (sx * x, b.belt - 0.01, zCab - 0.08), (sx * x, b.belt - 0.01, zF - 0.6), (sx * x, floor, zF - 0.6)], (-sx, 0, 0))
        b.on(TRIM).rbox((0.05, 0.05, 0.5), (sx * (x - 0.03), t - 0.02, zs + 0.15), 0.02)
    b.on(TRIM).rbox((2 * x, 0.24, 0.52), (0, t + 0.06, zF - 0.86), 0.09)
    b.on(BLACK).rbox((0.34, 0.2, 0.05), (hw * 0.44, t + 0.18, zF - 1.02), 0.02, -0.3)  # Instrumente
    b.on(TRIM).rbox((0.24, 0.3, 0.2), (0, t - 0.08, zF - 1.08), 0.05)
    cx, cy, cz = b.W * 0.23, hip + 0.3, zs + 0.5
    b.on(BLACK).tube([(cx + 0.19 * math.cos(k / 16 * TAU), cy + 0.19 * math.sin(k / 16 * TAU) * 0.72, cz - 0.19 * math.sin(k / 16 * TAU) * 0.69) for k in range(17)], 0.018, seg=5, caps=False)
    b.on(BLACK).tube([(cx, cy, cz), (cx, cy - 0.14, cz + 0.2)], 0.035, seg=6)
    for sx in (-1, 1):
        s = b.on(SEAT)
        px = sx * b.W * 0.23
        s.rbox((0.5, 0.15, 0.48), (px, hip - 0.09, zs + 0.06), 0.06)
        s.rbox((0.48, 0.6, 0.13), (px, hip + 0.26, zs - 0.26), 0.06, -0.2)
        s.rbox((0.26, 0.17, 0.1), (px, hip + 0.66, zs - 0.35), 0.045)
        b.on(TRIM).rbox((0.4, hip - floor - 0.14, 0.4), (px, (hip + floor) / 2 - 0.08, zs + 0.04), 0.03)
    b.seat = [cx, hip, zs, min(1, (b.R - 0.12 - hip) / 0.84)]


def tail_lamp(b, sx, d0, d1, y0, y1):
    """Senkrechte Heckleuchte, gewölbt: Bremse und Schluss oben, Blinker, Rückfahrlicht."""
    r = b.r
    q = lambda a, c: (sx * (d0 + 0.012), sx * (d1 - 0.012), lerp(y0, y1, a), lerp(y0, y1, a), lerp(y0, y1, c), lerp(y0, y1, c))
    b.frame(BLACK, b.patch(BLACK, r, (sx * d0, sx * d1, y0, y0, y1, y1), 0.012, 5, 4), 0.01)
    with b.of('tailL' if sx > 0 else 'tailR'):
        b.patch('tail', r, q(0.5, 0.97), 0.024, 4, 2)
        b.patch('amber', r, q(0.27, 0.47), 0.024, 4, 1)
        b.patch(WHITE, r, q(0.04, 0.24), 0.024, 4, 1)
        b.patch('brake', r, q(0.52, 0.86), 0.034, 4, 2)
        b.patch('blinkL' if sx > 0 else 'blinkR', r, q(0.27, 0.47), 0.034, 4, 1)
    with b.of(('tailL' if sx > 0 else 'tailR') + '!'):
        broken(b, sx, r, q(0.03, 0.97), 7)


def van(L, W, t, R, plain=True, press=True, flap=-0.2, gate=None, tone=None, rows=(), extra=(), klappe=False):
    """Kastenwagen (`vanShape`): Schiebetür rechts, zwei Hecktüren oder eine Heckklappe."""
    zF, zR = L / 2 - 0.02, -L / 2 + 0.02
    zCab = L / 2 - 1.3 - 0.85
    z1 = zCab - 0.09
    zd = z1 - 1.28  # hintere Kante der Schiebetür
    p0, p1 = t + 0.2, R - 0.3
    fields = [(zd + 0.1, z1 - 0.1, p0, p1, 0.02), (zR + 0.2, zd - 0.1, p0, p1, 0.02)] if press else []
    b = van_body(W, zF, zR, t, R, zCab, [L / 2 - 0.9, -L / 2 + 1.0], fields, [zd, *extra], gate, tone, rows)
    hw = W / 2
    s = b.s(-1)
    b.line(SEAM, s, [(z1, R - 0.17), (z1, 0.45), (zd, 0.45), (zd, R - 0.17), (z1, R - 0.17)], 0.006)
    b.patch(SEAM, s, (zR + 0.24, zd - 0.02, t + 0.13, t + 0.13, t + 0.155, t + 0.155), 0.004, 8, 1)  # Laufschiene
    b.line(TRIM, s, [(zR + 0.24, t + 0.165), (zd - 0.02, t + 0.165)], 0.008, 0.006)
    grip(b, -1, z1 - 0.18, t - 0.005)
    b.panel('paint', b.s(1), flap, t - 0.2, 0.2, 0.2, 0.04, 0.005, SEAM, 0.004)  # Tankklappe
    for sx in (-1, 1):
        for y in () if gate else (0.72, R - 0.34):  # Scharniere
            b.on('paint').rbox((0.05, 0.1, 0.05), (sx * (hw - 0.03 - b.inset(y)), y, zR + b.rear(y) + 0.02), 0.012)
        tail_lamp(b, sx, hw - 0.2, hw + 0.02, t - 0.24, t + 0.34)
        if plain:
            b.panel('dark', b.r, sx * 0.4, lerp(t + 0.18, R - 0.24, 0.52), 0.58, R - t - 0.5, 0.07, 0.012, RUBBER)
    if klappe:
        b.line(SEAM, b.r, [(-hw + 0.22, R - 0.14), (-hw + 0.22, 0.58), (hw - 0.22, 0.58), (hw - 0.22, R - 0.14), (-hw + 0.22, R - 0.14)], 0.006)
        b.panel(TRIM, b.r, 0, t - 0.1, 0.5, 0.06, 0.02, 0.012)
    elif not gate:
        b.line(SEAM, b.r, [(0, 0.5), (0, R - 0.1)], 0.008)
        b.line(SEAM, b.r, [(-hw + 0.23, R - 0.12), (hw - 0.23, R - 0.12)], 0.006)
        b.panel(TRIM, b.r, -0.09, t - 0.03, 0.09, 0.2, 0.03, 0.012)
        b.on(CHROME).tube([b.r(-0.09, t - 0.1, 0.03), b.r(-0.09, t + 0.04, 0.03)], 0.012, seg=6)
    with b.of('bumperR'):
        b.on(TRIM).rbox((W * 0.96, 0.2, 0.17), (0, 0.44, zR - 0.02), 0.05)  # Stoßfänger mit Trittstufe
        b.on(BLACK).rbox((W * 0.5, 0.012, 0.13), (0, 0.544, zR - 0.02), 0.005)
        for sx in (-1, 1):
            b.on('tail').rbox((0.16, 0.04, 0.015), (sx * hw * 0.78, 0.46, zR - 0.108), 0.006)
    with b.of('bumperR!'):
        b.on(0x8f969d).rbox((W * 0.86, 0.1, 0.06), (0, 0.45, zR + 0.0), 0.01)
    if not gate:
        b.on(TRIM).rbox((0.62, 0.05, 0.05), (0, 0.66, zR - 0.02), 0.015)  # Kennzeichenleuchte
    for k in range(-2, 3):  # Sicken im Dach
        x = k * hw * 0.27
        y = lambda z: R + b.crown * (1 - (abs(x) / (hw - 0.31)) ** 2) + 0.004
        b.on('paint').tube([(x, y(0) - 0.014, zCab - 0.2), (x, y(0), zCab - 0.35), (x, y(0), zR + 0.45), (x, y(0) - 0.014, zR + 0.32)], 0.03, seg=5, squash=(1.0, 0.4))
    b.on(BLACK).tube([(0, R + 0.04, zCab + 0.1), (0, R + 0.16, zCab - 0.02)], 0.006, seg=4)
    b.z1, b.zd = z1, zd
    underbody(b, W, 0.32, b.axles, zR + 0.06, zF - 0.16, (-0.32,), True)
    return b


def meta(b, rear):
    py = 0.57
    z0, z1 = b.axles[0] + 0.06, b.cR - 0.05
    return {
        'plates': [[py, round(b.f(0, py, 0.03)[2], 4)], [rear[0], round(rear[1], 4)]],
        'seat': [round(v, 4) for v in b.seat], 'sign': False,
        'door': [round(z0, 4), round(z0 - z1, 4), 0.45, round(b.belt, 4)],
    }


def ambulance():
    L, W, t, R = 5.4, 2.1, 1.05, 2.0
    gate = (0.8, 0.575, R - 0.12)
    b = van(L, W, t, R, plain=False, press=False, flap=-2.42, gate=gate)
    hw, zR = b.hw, b.zR
    z0, z1 = zR + 0.12, b.cR - 0.08
    for sx in (-1, 1):
        s = b.s(sx)
        stripes(b, s, z0, z1, t - 0.13, t + 0.13, (NEON, RED), 9, 0.012, 2)
        b.patch(RED, s, (b.cR + 0.0, b.axles[0] + 0.4, t - 0.13, t - 0.13, t - 0.06, t - 0.06), 0.008, 6, 1)
        b.patch(NEON, s, (z0, z1, R - 0.26, R - 0.26, R - 0.22, R - 0.22), 0.01, 10, 1)
        b.panel(0xc4d2da, s, z1 - 0.72, t + 0.5, 0.95, 0.38, 0.06, 0.012, RUBBER)  # Milchglas
        for k in range(1, 4):
            b.line(0xe4ecf0, s, [(z1 - 1.16, t + 0.5 - 0.19 + 0.095 * k), (z1 - 0.28, t + 0.5 - 0.19 + 0.095 * k)], 0.006, 0.013)
        star_of_life(b, sx, z0 + 0.62, t + 0.46, 0.25)
        b.text(RED, s, 'RETTUNGSDIENST', sum(b.axles) / 2 - 0.05, t - 0.225, 0.15, 0.009, -sx)
        for z in (zR + 0.3, zR + 1.7):  # Umfeldleuchten
            b.on(WHITE).rbox((0.03, 0.05, 0.16), b.side(sx, z, R - 0.16, 0.01), 0.01)
        # Blaulichter in der Dachkante hinten
        b.on(TRIM).rbox((0.36, 0.05, 0.2), (sx * (hw - 0.4), R + 0.02, zR + 0.24), 0.015)
        b.on(BLUE).rbox((0.32, 0.11, 0.15), (sx * (hw - 0.4), R + 0.08, zR + 0.24), 0.04)
        for d in (0.22,):  # Frontblitzer im Grill
            b.on(BLUE).rbox((0.13, 0.035, 0.03), b.f(sx * d, t - 0.17, 0.03), 0.01)
    chevrons(b, 0.03, gate[0] - 0.02, 0.66, t + 0.14, NEON, RED)
    with b.of('gateR'):
        b.text(RED, b.r, '112', -0.4, R - 0.19, 0.11, 0.012, -1)
    with b.of('gateL'):
        b.text(RED, b.r, 'NOTRUF', 0.4, R - 0.19, 0.1, 0.012, -1)
    rettung.gates(b, (t + 0.44, 0.56, 0.44), t + 0.03)
    racks = rettung.rtw_inside(b)
    b.text(RED, b.f, 'AMBULANZ', 0, t + 0.1, 0.08, 0.012, 1, 1.35)
    b.on(TRIM).rbox((W * 0.62, 0.05, 0.3), (0, R + 0.03, -0.9), 0.02)  # Dachlüfter
    b.on(WHITE).rbox((0.5, 0.1, 0.5), (0, R + 0.08, -0.9), 0.04)
    return {**meta(b, (0.44, zR - 0.12)), 'racks': racks, 'gate': list(gate)}, b.skins


def only(b):
    """Neue, leere Teileliste für eine Variante auf derselben Haut."""
    b.skins = {}
    return b


def transporter(b, word, mat):
    """Geld- und Schmucktransporter: Panzerplatten, Sehschlitze, Dachlüfter, Rammschutz."""
    t, R, hw = b.t, b.R, b.hw
    z0, z1 = b.zR + 0.16, b.zCab - 0.12
    for sx in (-1, 1):
        s = b.s(sx)
        zm = (z0 + b.zd) / 2 + 0.02
        for c, w in (((b.zd + b.z1) / 2, 1.06), (zm, b.zd - z0 - 0.24)):
            b.panel('paint', s, c, (t + R) / 2 - 0.05, w, R - t - 0.46, 0.05, 0.004, TRIM, 0.01)
            for u in (-1, 1):  # Nieten
                for k in range(4):
                    b.on(CHROME).ellipsoid(s(c + u * (w / 2 - 0.05), lerp(t + 0.24, R - 0.34, k / 3), 0.006), (0.008, 0.014, 0.014), 5, 2)
        c = (b.zd + b.z1) / 2
        b.panel(BLACK, s, c, t + 0.62, 0.5, 0.13, 0.03, 0.012, TRIM, 0.014)
        b.panel('dark', s, c, t + 0.62, 0.42, 0.07, 0.02, 0.018)
        b.patch(mat, s, (z0, z1, t - 0.035, t - 0.035, t + 0.1, t + 0.1), 0.009, 14, 1)
        b.text(mat, s, word, zm + 0.02, t + 0.46, 0.16 if len(word) < 10 else 0.105, 0.012, -sx)
        b.on(BLACK).tube([b.f(sx * 0.42, 0.42, 0.03), b.f(sx * 0.42, 0.5, 0.11), b.f(sx * 0.42, t - 0.1, 0.1)], 0.028, seg=6)  # Rammschutz
    for y in (0.56, t - 0.12):
        b.on(BLACK).tube([b.f(d, y, 0.11) for d in (-0.62, -0.42, 0, 0.42, 0.62)], 0.026, seg=6)
    b.on(GREY).rbox((0.62, 0.13, 0.62), (0, R + 0.09, -0.6), 0.04)
    for k in range(5):
        b.on(BLACK).rbox((0.5, 0.02, 0.04), (0, R + 0.16, -0.82 + 0.11 * k), 0.006)
    b.text(mat, b.r, 'KEIN BARGELD AN BORD', 0, t + 0.13, 0.085, 0.012, -1)
    return b.skins


def works(b):
    """Baustellenwagen: Warnband, Dachträger mit Leiter und Rohr, Rundumleuchten."""
    t, R, hw = b.t, b.R, b.hw
    z0, z1 = b.zR + 0.16, b.zCab - 0.12
    for sx in (-1, 1):
        s = b.s(sx)
        stripes(b, s, z0, z1, t - 0.02, t + 0.11, (RED, WHITE), 10, 0.009)
        b.text(WHITE, s, 'BAUHOF', (z0 + b.zd) / 2, t + 0.48, 0.2, 0.012, -sx)
        b.on(TRIM).rbox((0.16, 0.03, 0.16), (sx * hw * 0.55, R + 0.05, b.zCab + 0.28), 0.01)
        b.on('amber').ellipsoid((sx * hw * 0.55, R + 0.11, b.zCab + 0.28), (0.065, 0.08, 0.065), 12, 7)
    for sx in (-1, 1):  # Träger: Längsholme auf Füßen
        x = sx * hw * 0.68
        b.on(TRIM).tube([(x, R + 0.1, 0.35), (x, R + 0.1, -2.15)], 0.02, seg=6)
    for z in (0.3, -0.5, -1.3, -2.1):
        b.on(TRIM).tube([(-hw * 0.7, R - 0.02, z), (-hw * 0.68, R + 0.1, z), (hw * 0.68, R + 0.1, z), (hw * 0.7, R - 0.02, z)], 0.017, seg=5)
    for x in (0.06, 0.5):
        b.on(ALU).tube([(x, R + 0.155, 0.55), (x, R + 0.155, -2.3)], 0.026, seg=4, squash=(0.8, 1.4))
    for k in range(10):
        b.on(ALU).tube([(0.06, R + 0.155, 0.42 - k * 0.285), (0.5, R + 0.155, 0.42 - k * 0.285)], 0.015, seg=5)
    b.on(0xd8dadc).tube([(-0.45, R + 0.19, 0.4), (-0.45, R + 0.19, -2.2)], 0.075, seg=12)
    b.on(TRIM).tube([(-0.45, R + 0.19, 0.4), (-0.45, R + 0.19, 0.43)], 0.08, seg=12)
    chevrons(b, 0.03, hw - 0.24, 0.72, t - 0.08, WHITE, RED)
    return b.skins


# ---------- Wohnmobil ----------

def camper():
    L, W = 6.6, 2.3
    zF, zR, t, R, T = L / 2 - 0.02, -L / 2 + 0.02, 1.0, 2.02, 2.85
    zCab, cw, hw = zF - 2.13, W - 0.16, W / 2
    c = van_body(cw, zF, zCab - 0.45, t, R, zCab, [zF - 0.88])
    bF, BAND, SAND = zCab - 0.02, 0x2f5f9a, 0xb9ab8c
    nose = lambda y: curve([(0.42, 0.0), (1.9, 0.0), (1.97, 0.05), (2.05, 0.8), (2.1, 1.22), (2.18, 1.38), (2.32, 1.42), (2.5, 1.36), (2.66, 1.2), (2.77, 0.98), (2.82, 0.8), (T, 0.55)], y)
    inset = lambda y: curve([(0.42, 0.03), (0.5, 0.0), (T - 0.16, 0.0), (T - 0.08, 0.025), (T - 0.03, 0.08), (T, 0.18)], y)
    rear = lambda y: curve([(0.5, 0.0), (T - 0.4, 0.02), (T - 0.1, 0.07), (T - 0.04, 0.11), (T, 0.2)], y)
    ys = [0.42, 0.46, 0.5, 0.6, 0.66, 0.8, 1.1, 1.4, 1.7, 1.9, 1.94, 1.97, 2.01, 2.05, 2.075, 2.1, 2.14, 2.18, 2.24, 2.32, 2.42, 2.5, 2.58, 2.66, 2.72, 2.77, 2.8, 2.82, T]
    b = Body(W, bF, zR, ys, [bF - 0.2 - 0.45 * k for k in range(9)], nose, inset, rear, [zR + 1.25], rF=0.09, rR=0.12, bow=0.03, piv=bF - 0.25, crown=0.03,
             lean=0.0, yLean=1.9, cell=lambda seg, y, z: TRIM if y < 0.6 else 'paint', skins=c.skins)
    b.build()
    underbody(b, W, 0.32, [zF - 0.88, zR + 1.25], zR + 0.06, zF - 0.16, (-0.32,), True)
    f, r = b.f, b.r
    # Kantenprofile aus Aluminium
    for sx in (-1, 1):
        b.on(ALU).tube([b.r(sx * (hw - b.inset(y) - b.rR + 0.1), y, 0.004) for y in (0.62, 1.2, 1.8, 2.4, 2.66)], 0.014, seg=5)
        s = b.s(sx)
        # Zierstreifen: vorn hochgezogen
        for mat, y, h, up in ((BAND, 1.2, 0.17, 0.55), (SAND, 1.1, 0.06, 0.5), (0x7fa3c9, 1.42, 0.035, 0.5)):
            b.patch(mat, s, (zR + 0.14, bF - 1.0, y, y, y + h, y + h), 0.008, 8, 1)
            b.patch(mat, s, (bF - 1.0, bF - 0.12, y, y + up, y + h, y + h + up * 0.9), 0.008, 5, 1)
        b.text(BAND, s, 'NORDWIND', -1.14 if sx > 0 else zR + 1.25, 0.92 if sx > 0 else 0.98, 0.14 if sx > 0 else 0.115, 0.009, -sx)
        tail_lamp(b, sx, hw - 0.26, hw - 0.06, 0.72, 1.24)
        b.on('amber').rbox((0.02, 0.05, 0.12), b.side(sx, zR + 0.3, 2.5, 0.008), 0.008)
        b.on(0xd8dadc).rbox((0.02, 0.04, 0.1), b.side(sx, -0.6, 0.72, 0.006), 0.006)
        # Staufachklappen
        for z, w in ((bF - 0.55, 0.62), (bF - 1.35, 0.7)) if sx > 0 else ((bF - 0.6, 0.7),):
            b.panel('paint', s, z, 0.86, w, 0.36, 0.03, 0.004, SEAM, 0.004)
            b.on(BLACK).rbox((0.016, 0.03, 0.09), b.side(sx, z, 0.99, 0.01), 0.006)
    # Fenster: Aufstellfenster mit Rahmen, dahinter helle Gardine
    def window(sx, z, w, h=0.58, y=1.88):
        s = b.s(sx)
        b.panel('dark', s, z, y, w, h, 0.07, 0.018, RUBBER, 0.02, 0.012)
        b.line(0x3a4048, s, [(z - w / 2 + 0.06, y - h / 2 + 0.05), (z + w / 2 - 0.06, y - h / 2 + 0.05)], 0.008, 0.026)
        for k in (-1, 1):
            b.patch(0xd8d2c4, s, (z + k * (w / 2 - 0.03), z + k * (w / 2 - 0.15), y - h / 2 + 0.06, y - h / 2 + 0.06, y + h / 2 - 0.05, y + h / 2 - 0.05), 0.024, 2, 1)
    window(1, bF - 1.65, 1.05)
    window(1, zR + 0.75, 0.8)
    window(-1, bF - 0.95, 0.85, 0.5, 2.0)
    window(-1, zR + 0.85, 0.9)
    for sx in (-1, 1):  # Alkovenfenster
        window(sx, bF + 0.38, 0.6, 0.3, 2.42)
    b.panel('dark', f, 0, 2.42, 1.1, 0.24, 0.07, 0.012, RUBBER, 0.014)
    # Aufbautür rechts mit Fenster, Griff, Vorzeltleuchte, Trittstufe; Markise
    s, dz = b.s(-1), -0.75
    b.panel('paint', s, dz, 1.52, 0.66, 1.76, 0.07, 0.006, TRIM, 0.01)
    b.panel('dark', s, dz, 1.96, 0.42, 0.5, 0.06, 0.014, RUBBER, 0.013)
    b.on(BLACK).rbox((0.03, 0.05, 0.14), b.side(-1, dz + 0.24, 1.42, 0.018), 0.012)
    b.on(WHITE).rbox((0.04, 0.06, 0.2), b.side(-1, dz + 0.5, 2.2, 0.016), 0.015)
    b.on(TRIM).rbox((0.32, 0.04, 0.6), (-hw + 0.02, 0.38, dz), 0.012)
    for k in range(4):
        b.on(ALU).rbox((0.03, 0.006, 0.56), (-hw - 0.1 + 0.06 * k, 0.403, dz), 0.002)
    b.on(WHITE).tube([(-hw - 0.05, 2.6, 0.55), (-hw - 0.05, 2.6, -2.05)], 0.062, seg=10)
    for z in (0.57, -2.07):
        b.on(GREY).rbox((0.13, 0.15, 0.05), (-hw - 0.045, 2.6, z), 0.02)
    # Heck: Fenster, Leiter, Ersatzrad in Hülle, Stoßfänger
    b.panel('dark', r, -hw * 0.3, 1.98, 0.95, 0.5, 0.08, 0.014, RUBBER, 0.018, 0.012)
    zl = zR - 0.1
    for x in (hw * 0.45, hw * 0.75):
        b.on(ALU).tube([(x, 0.85, zR + 0.01), (x, 0.9, zl), (x, 2.7, zl), (x, 2.98, zl + 0.1), (x, 2.98, zl + 0.35), (x, 2.86, zl + 0.42)], 0.018, seg=6)
    for k in range(7):
        b.on(ALU).tube([(hw * 0.45, 1.0 + k * 0.27, zl), (hw * 0.75, 1.0 + k * 0.27, zl)], 0.014, seg=5)
    disc = lambda rad, z: [(-hw * 0.25 + math.cos(k / 20 * TAU) * rad, 1.22, z) for k in range(21)]
    rows = [[(-hw * 0.25 + math.cos(k / 20 * TAU) * rad, 1.22 + math.sin(k / 20 * TAU) * rad, z) for k in range(21)] for rad, z in ((0.33, zR), (0.345, zR - 0.06), (0.345, zR - 0.17), (0.32, zR - 0.21), (0.0001, zR - 0.225))]
    cx = Vector((-hw * 0.25, 1.22, zR - 0.1))
    b.on(WHITE).grid(rows, lambda p: (p[0] - cx.x + 1e-4, p[1] - cx.y, -0.25 if p[2] < zR - 0.18 else 0))
    b.on(TRIM).rbox((W * 0.96, 0.18, 0.14), (0, 0.5, zR - 0.02), 0.05)
    b.line(SEAM, r, [(-hw + 0.3, 0.66), (hw - 0.3, 0.66)], 0.006)
    # Dach: Klimagerät, Hebefenster, Solarfeld, Reling, Antenne
    top = T + 0.03
    b.on(WHITE).rbox((0.8, 0.2, 0.95), (0, top + 0.1, 0.35), 0.08)
    for k in range(4):
        b.on(GREY).rbox((0.5, 0.012, 0.03), (0, top + 0.2, 0.15 + 0.12 * k), 0.004)
    b.on(0x9fb4c0).rbox((0.5, 0.09, 0.5), (0.45, top + 0.03, -2.5), 0.04)
    b.on(ALU).rbox((1.02, 0.03, 1.5), (-0.1, top + 0.045, -1.3), 0.008)
    b.on(0x16233c).rbox((0.96, 0.012, 1.44), (-0.1, top + 0.064, -1.3), 0.004)
    for k in range(1, 6):
        b.on(0x8fa0b4).rbox((0.96, 0.004, 0.008), (-0.1, top + 0.071, -2.02 + 0.24 * k), 0.001)
    for sx in (-1, 1):
        x = sx * (hw - 0.24)
        b.on(ALU).tube([(x, top - 0.05, 0.2), (x, top + 0.08, 0.1), (x, top + 0.08, -2.7), (x, top - 0.05, -2.8)], 0.017, seg=6)
    m = meta(c, (0.5, zR - 0.11))
    return m, b.skins


def main():
    sc = scene()
    built = {}
    b = van(5.2, 2.1, 0.95, 1.95)
    m = {**meta(b, (0.44, b.zR - 0.12)), 'keep': b.press}
    built['Lieferwagen'] = (m, b.skins, '')
    empty_part = {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'scale': 12000}
    empty = {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'use': [['Lieferwagen', 0]]}
    built['Geldtransporter'] = (dict(empty), transporter(only(b), 'WERTTRANSPORT', YELLOW), '')
    built['Schmucktransporter'] = (dict(empty), transporter(only(b), 'JUWELEN', 0xb08d3a), '')
    built['Baustellenwagen'] = (dict(empty), works(only(b)), '')
    built['Krankenwagen'] = (*ambulance(), 'ambulance')
    built['Großraum-Rettungswagen'] = (*rettung.grtw(van_body, tail_lamp, meta), 'ambulance')
    built['Wohnmobil'] = (*camper(), 'camper')
    built.update(lastwagen.models())
    built.update(busse.models())
    built.update({n: (dict(empty_part), skins, '') for n, skins in rettung.equipment().items()})
    built.update(rettungsheli.models(empty_part))
    models = {}
    for i, (name, (m, skins, style)) in enumerate(built.items()):
        m['style'] = style
        objects = {}
        for mat, skin in skins.items():
            if skin.faces:
                objects[mat] = make(sc, f'{name}_{mat}', skin)
                if mat in ('paint', WHITE, lastwagen.PLANE):
                    thin(objects[mat], 1.6, m.get('keep', ()))
                paint_preview(mat, objects[mat])
                objects[mat].location.x = i * 3.2
        m.pop('keep', None)
        models[name] = (m, objects)
    out = lambda name: os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'vehicles', name))
    heli = {n: models.pop(n) for n in list(models) if n.startswith('Rettungshubschrauber')}
    size = export(models, out('service.bin')), export(heli, out('rescueheli.bin'))  # der Hubschrauber wird erst mit den Fluggeräten geladen
    print('NUTZ', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})


if __name__ == '__main__':
    main()
