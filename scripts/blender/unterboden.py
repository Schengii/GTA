"""Unterboden für Pkw und Kastenwagen: Längsträger, Achsen mit Federn, Getriebe, Abgasanlage, Tank, Leitungen.

Wird von `autos.py` und `nutzfahrzeuge.py` eingebunden. Alles sind Feinheiten (Kennung `+`): Das Spiel zeichnet sie nur aus
der Nähe. Maße wie dort: Meter, y nach oben, Fahrtrichtung +z.
"""
import math

HUB = 0.33
TAU = math.pi * 2
FRAME, STEEL, CAST, PIPE, SHIELD, RUBBER, TANK = 0x565c63, 0x80868c, 0x969ca1, 0x94866f, 0xb0b4b7, 0x1b1c1f, 0x44494f


def lerp(a, b, t):
    return a + (b - a) * t


def box(skin, size, c):
    """Schlichter Quader ohne Oberseite (die liegt am Bodenblech an)."""
    (hx, hy, hz), (x, y, z) = (s / 2 for s in size), c
    for sx in (-1, 1):
        skin.face([(x + sx * hx, y - hy, z - hz), (x + sx * hx, y - hy, z + hz), (x + sx * hx, y + hy, z + hz), (x + sx * hx, y + hy, z - hz)], (sx, 0, 0))
        skin.face([(x - hx, y - hy, z + sx * hz), (x + hx, y - hy, z + sx * hz), (x + hx, y + hy, z + sx * hz), (x - hx, y + hy, z + sx * hz)], (0, 0, sx))
    skin.face([(x - hx, y - hy, z - hz), (x + hx, y - hy, z - hz), (x + hx, y - hy, z + hz), (x - hx, y - hy, z + hz)], (0, -1, 0))


def spring(skin, x, y0, y1, z, r=0.052, turns=4):
    """Schraubenfeder als gewickelter Draht."""
    n = turns * 7
    skin.tube([(x + math.cos(k / 7 * TAU) * r, lerp(y0, y1, k / n), z + math.sin(k / 7 * TAU) * r) for k in range(n + 1)], 0.0095, seg=3, caps=False)


def bend(points, r=0.07, steps=2):
    """Rohrverlauf mit runden Bögen an den Ecken."""
    out = [points[0]]
    for a, b, c in zip(points, points[1:], points[2:]):
        la, lc = math.dist(a, b), math.dist(b, c)
        p = [b[i] + (a[i] - b[i]) * min(0.45, r / la) for i in range(3)]
        q = [b[i] + (c[i] - b[i]) * min(0.45, r / lc) for i in range(3)]
        for k in range(steps + 1):
            t = k / steps
            out.append(tuple((1 - t) ** 2 * p[i] + 2 * t * (1 - t) * b[i] + t * t * q[i] for i in range(3)))
    return out + [points[-1]]


def underbody(o, W, floor, axles, z0, z1, pipes, rear_drive=False, tail_z=None):
    """o: Bauteil mit `on(Material)` und `of(Kennung)`; floor: Höhe der Bodenplatte; z0/z1: Heck und Bug der Platte;
    pipes: Querlage der Endrohre; tail_z: Beginn der sichtbaren Endrohre."""
    f, r = axles[0], axles[-1]
    y = floor
    tail_z = z0 + 0.06 if tail_z is None else tail_z
    with o.of('+'):
        # Bodenbleche mit Sicken, Längsträger, Querträger, Schweller mit Wagenheberaufnahmen
        for sx in (-1, 1):
            box(o.on(FRAME), (0.075, 0.055, z1 - z0 - 0.5), (sx * W * 0.2, y - 0.022, (z0 + z1) / 2))
            n = max(3, round((f - r - 0.9) / 0.34))
            for k in range(n):
                z = lerp(r + 0.55, f - 0.55, (k + 0.5) / n)
                box(o.on(TANK), (W * 0.13, 0.018, 0.2), (sx * W * 0.31, y - 0.004, z))
            for z in (f - 0.56, r + 0.56):
                box(o.on(RUBBER), (0.07, 0.035, 0.12), (sx * W * 0.385, y - 0.012, z))
        for z in (f - 0.5, (f + r) / 2, r + 0.5):
            box(o.on(FRAME), (W * 0.72, 0.03, 0.07), (0, y - 0.01, z))
        # Vorderachse: Hilfsrahmen, Ölwanne, Getriebe, Querlenker, Spurstangen, Federbeine
        sub = o.on(FRAME)
        for z in (f - 0.24, f + 0.24):
            box(sub, (W * 0.5, 0.05, 0.075), (0, y - 0.045, z))
        for sx in (-1, 1):
            box(sub, (0.07, 0.05, 0.48), (sx * W * 0.2, y - 0.045, f))
        o.on(CAST).rbox((W * 0.23, 0.12, 0.3), (-W * 0.05, y - 0.055, f + 0.04), 0.03)
        o.on(STEEL).tube([(-W * 0.05, y - 0.116, f + 0.12), (-W * 0.05, y - 0.13, f + 0.12)], 0.014, seg=6)  # Ablassschraube
        gear = o.on(0x9ba0a4)
        gear.tube([(0.0, y - 0.02, f - 0.1), (0.0, y - 0.02, f - 0.26), (0.0, y - 0.01, f - 0.5), (0.0, y, f - 0.72)], lambda t: lerp(0.13, 0.06, t), seg=8, squash=(1.0, 0.75))
        for k in range(4):
            box(gear, (0.23 - k * 0.03, 0.014, 0.014), (0, y - 0.105 + k * 0.013, f - 0.16 - k * 0.1))
        for sx in (-1, 1):
            hx = sx * W * 0.345
            for z in (f - 0.2, f + 0.17):
                o.on(STEEL).tube([(sx * W * 0.2, y - 0.045, z), (hx, HUB - 0.13, f)], 0.021, seg=5)
            o.on(RUBBER).ellipsoid((hx, HUB - 0.12, f), (0.032, 0.026, 0.032), 5, 3)
            box(o.on(CAST), (0.05, 0.2, 0.08), (hx + sx * 0.012, HUB, f))
            o.on(STEEL).tube([(sx * W * 0.1, y - 0.02, f - 0.14), (hx, HUB - 0.04, f - 0.12)], 0.013, seg=5)
            o.on(RUBBER).tube([(sx * W * 0.12, HUB - 0.01, f), (sx * W * 0.17, HUB - 0.005, f), (hx, HUB, f)], lambda t: 0.034 if t < 0.6 else 0.02, seg=7)
        # Hinterachse: Verbundlenker oder Differenzial mit Halbwellen
        if rear_drive:
            o.on(CAST).ellipsoid((0, y - 0.02, r), (0.11, 0.095, 0.13), 8, 5)
            o.on(STEEL).tube([(0, y - 0.01, f - 0.7), (0, y - 0.015, (f + r) / 2), (0, y - 0.02, r + 0.1)], 0.036, seg=6)
            for z in (f - 0.72, r + 0.13):
                o.on(CAST).ellipsoid((0, y - 0.015, z), (0.052, 0.052, 0.04), 6, 4)
            for sx in (-1, 1):
                o.on(STEEL).tube([(sx * 0.08, y - 0.02, r), (sx * W * 0.345, HUB, r)], 0.024, seg=6)
        else:
            o.on(FRAME).tube([(-W * 0.33, y - 0.05, r + 0.1), (W * 0.33, y - 0.05, r + 0.1)], 0.046, seg=8, squash=(1.0, 0.8))
        for sx in (-1, 1):
            o.on(FRAME).tube([(sx * W * 0.27, y - 0.01, r + 0.5), (sx * W * 0.31, y - 0.045, r + 0.2), (sx * W * 0.335, HUB - 0.03, r)], 0.03, seg=6)
            box(o.on(CAST), (0.05, 0.15, 0.09), (sx * W * 0.35, HUB, r))
        # Federn und Dämpfer in den Radkästen, gerade vor deren Rückwand
        for a in axles:
            for sx in (-1, 1):
                x = sx * (W * 0.27 + 0.062)
                o.on(0x9a3b2c).tube([(x, HUB + 0.05, a), (x, HUB + 0.17, a)], 0.024, seg=7)
                o.on(STEEL).tube([(x, HUB + 0.17, a), (x, HUB + 0.38, a)], 0.012, seg=6)
                spring(o.on(0x4b5157), x, HUB + 0.13, HUB + 0.36, a)
                o.on(RUBBER).tube([(x, HUB + 0.12, a), (x, HUB + 0.135, a)], 0.062, seg=7)
        # Tank vor der Hinterachse mit Spannbändern, Hitzeblech im Tunnel
        tz, tw = r + 0.52, W * 0.3
        o.on(TANK).rbox((tw, 0.1, 0.4), (W * 0.21, y - 0.045, tz), 0.035)
        for dx in (-0.3, 0.3):
            box(o.on(STEEL), (0.03, 0.108, 0.41), (W * 0.21 + dx * tw, y - 0.045, tz))
        box(o.on(SHIELD), (0.19, 0.008, f - r - 1.5), (-W * 0.1, y - 0.006, (f + r) / 2 + 0.05))
        # Abgasanlage: Krümmerrohr, Katalysator, Mittelschalldämpfer, Bogen über die Achse, Endtopf
        px, py = -W * 0.1, y - 0.045
        pipe = o.on(PIPE)
        pipe.tube(bend([(-W * 0.03, y - 0.03, f - 0.05), (px, py, f - 0.32), (px, py, f - 0.52)]), 0.026, seg=6)
        o.on(SHIELD).tube([(px, py, f - 0.5), (px, py, f - 0.56), (px, py, f - 0.82), (px, py, f - 0.88)], lambda t: 0.066 if 0.2 < t < 0.8 else 0.028, seg=8, squash=(1.25, 0.8))
        mid = lerp(f - 0.88, r + 0.4, 0.62)
        pipe.tube([(px, py, f - 0.86), (px, py, mid + 0.22)], 0.025, seg=6)
        pipe.tube([(px, py, mid + 0.23), (px, py, mid + 0.17), (px, py, mid - 0.17), (px, py, mid - 0.23)], lambda t: 0.072 if 0.2 < t < 0.8 else 0.027, seg=8, squash=(1.3, 0.75))
        end = tail_z + 0.17
        room = max(0.0, r - 0.16 - end)  # Platz hinter der Achse für den Endtopf
        ex = pipes[0] * W if len(pipes) == 1 else 0
        pipe.tube(bend([(px, py, mid - 0.22), (px, py, r + 0.3), (px, y - 0.115, r + 0.12), (px, y - 0.115, r - 0.1), (ex * 0.7 + px * 0.3, py, end + 0.05)]), 0.025, seg=6)
        mw = W * 0.26 if len(pipes) == 1 else W * 0.62
        o.on(SHIELD).rbox((mw, 0.11, min(0.24, 0.14 + room * 0.3)), (ex, y - 0.04, end), 0.045)
        for k in (-1, 1):
            box(o.on(PIPE), (mw * 1.01, 0.118, 0.012), (ex, y - 0.04, end + k * 0.045))
        for u in pipes:
            pipe.tube([(u * W, y - 0.03, end - 0.06), (u * W, y + 0.005, tail_z)], 0.032, seg=6)
        for x, z in ((px, mid - 0.3), (px, f - 0.95), (ex + mw * 0.4, end)):  # Gummiaufhängungen
            o.on(RUBBER).tube([(x + 0.05, y + 0.005, z), (x + 0.06, y - 0.03, z), (x + 0.03, y - 0.04, z)], 0.009, seg=5)
        # Reserveradmulde, Leitungen, Abschleppöse
        if len(pipes) == 1 and room > 0.12:
            o.on(TANK).tube([(W * 0.17, y + 0.01, end + 0.06), (W * 0.17, y - 0.03, end + 0.06), (W * 0.17, y - 0.045, end + 0.06)], lambda t: 0.2 if t < 0.6 else 0.17, seg=12)
        for i, c in enumerate((0x9a6a3c, 0x55595e)):
            x = W * (0.245 + 0.012 * i)
            o.on(c).tube([(x, y - 0.008, f - 0.4), (x, y - 0.008, r + 0.76), (x + 0.02, y - 0.03, r + 0.3)], 0.006, seg=4)
        zt = z1 - 0.06
        o.on(STEEL).tube([(W * 0.2 + math.cos(k / 10 * TAU) * 0.035, y - 0.045 + math.sin(k / 10 * TAU) * 0.03, zt) for k in range(11)], 0.009, seg=3, caps=False)
