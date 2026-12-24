"""Modelliert Leisten, Täfelung, Decken, Leuchten, Fenster und Türen der Innenräume und schreibt src/world/shell.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/raumhuelle.py
Meter. Wandteile haben die Rückseite bei z = 0 und zeigen nach +z, Fuß bei y = 0; Deckenteile hängen von y = 0 nach unten.
Leisten, Balken und Rohre sind 1 m lang (entlang x) und werden im Spiel gestreckt, Täfelung und Kassetten werden wiederholt
(`world/roomShell.ts`). Die Ausblicke hinter den Fenstern und die Glasflächen der Ladentür setzt das Spiel.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from karosserie import Teile  # noqa: E402
from stadttechnik import lathe  # noqa: E402

BLACK, DARK, STEEL, CHROME, WHITE = 0x17181a, 0x2a2d31, 0x8d949b, 0xc9ced3, 0xf0efe8
BRASS, ZINC, IRON = 0xb8924a, 0xa4abb1, 0x2c2a28
T, T2 = 'stoff', 'stoff2'


def rail(skin, prof, x0=-0.5, x1=0.5, caps=True):
    """Leiste: Querschnitt (z, y) entlang x; der Umriss läuft von der Wand über die Sichtseite zurück zur Wand."""
    cz, cy = sum(p[0] for p in prof) / len(prof), sum(p[1] for p in prof) / len(prof)
    for (z0, y0), (z1, y1) in zip(prof, prof[1:]):
        n = (0, z0 - z1, y1 - y0)
        mz, my = (z0 + z1) / 2 - cz, (y0 + y1) / 2 - cy
        if n[1] * my + n[2] * mz < 0:
            n = (0, -n[1], -n[2])
        skin.face([(x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1)], n)
    if caps:
        for x, s in ((x0, -1), (x1, 1)):
            skin.face([(x, y, z) for z, y in prof], (s, 0, 0))


def arc(z, y, r, a0, a1, n=4):
    """Viertelbogen für Profile: Mittelpunkt (z, y), Winkel in Grad."""
    return [(z + r * math.cos(math.radians(a0 + (a1 - a0) * k / n)), y + r * math.sin(math.radians(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]


def boxy(on, mat, x0, x1, y0, y1, z0, z1, r=0.0):
    on(mat).rbox((x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), r)


# --- Leisten -------------------------------------------------------------------------------------------------------------------

def skirting():
    t = Teile()
    rail(t.on(T), [(0, 0), (0.016, 0), (0.016, 0.085), (0.011, 0.098), (0.0, 0.1)], caps=False)
    return t.skins


def skirting_high():
    """Hohe Altbauleiste mit Karnies und Viertelstab am Boden."""
    t = Teile()
    rail(t.on(T), [(0, 0), (0.032, 0), *arc(0.022, 0.0, 0.012, 20, 90, 3), (0.021, 0.012), (0.021, 0.128), (0.026, 0.134), (0.026, 0.142), (0.019, 0.15), (0.012, 0.166), (0.012, 0.178), (0.0, 0.18)], caps=False)
    return t.skins


def crown_profile(on):
    rail(on(T), [(0, -0.17), (0.012, -0.17), (0.016, -0.156), (0.022, -0.15), (0.022, -0.138), *[(0.022 + 0.075 * math.sin(a * math.pi / 8), -0.138 + 0.085 * (1 - math.cos(a * math.pi / 8))) for a in range(1, 5)],
                 (0.105, -0.053), (0.105, -0.043), (0.12, -0.034), (0.134, -0.018), (0.134, 0.0)], caps=False)


def crown():
    """Stuckleiste mit Hohlkehle."""
    t = Teile()
    crown_profile(t.on)
    return t.skins


def crown_dentil():
    """Stuckleiste mit Zahnschnitt und Fries darunter."""
    t = Teile()
    crown_profile(t.on)
    rail(t.on(T), [(0, -0.33), (0.01, -0.33), (0.02, -0.32), (0.02, -0.308), (0.008, -0.3), (0.008, -0.225), (0.02, -0.218), (0.02, -0.17)], caps=False)
    for k in range(10):
        boxy(t.on, T, -0.48 + k * 0.1, -0.42 + k * 0.1, -0.21, -0.166, 0.0, 0.05)
    return t.skins


def shelf_board():
    """Wandbord mit gedrechselten Konsolen (1 m)."""
    t = Teile()
    rail(t.on(T), [(0, -0.035), (0.3, -0.035), *arc(0.302, -0.0175, 0.0175, -90, 90, 4), (0, 0.0)])
    for x in (-0.3, 0.3):
        rail(t.on(T2), [(0, -0.26), (0.03, -0.26), *[(0.03 + 0.2 * (k / 6) ** 1.6, -0.26 + 0.2 * (k / 6) ** 0.7) for k in range(1, 7)], (0.24, -0.036), (0, -0.036)], x - 0.02, x + 0.02)
    return t.skins


# --- Täfelung ------------------------------------------------------------------------------------------------------------------

def wainscot():
    """Kassettentäfelung 1 x 1,02 m: Sockel, zwei Füllungen mit umlaufendem Profil, Abdeckleiste."""
    t = Teile()
    on = t.on
    rail(on(T), [(0, 0), (0.036, 0), (0.036, 0.13), (0.03, 0.14), (0.03, 0.15), (0.022, 0.158)], caps=False)
    Z = 0.022
    s = on(T)
    # Rahmenwerk als Fläche mit Aussparungen: Rahmen (Friese) aus Rechtecken
    y0, y1, fy0, fy1 = 0.158, 0.96, 0.25, 0.87
    fx = [(-0.44, -0.06), (0.06, 0.44)]
    q = lambda xa, xb, ya, yb, z=Z: s.face([(xa, ya, z), (xb, ya, z), (xb, yb, z), (xa, yb, z)], (0, 0, 1))
    q(-0.5, 0.5, y0, fy0)
    q(-0.5, 0.5, fy1, y1)
    for xa, xb in ((-0.5, -0.44), (-0.06, 0.06), (0.44, 0.5)):
        q(xa, xb, fy0, fy1)
    for xa, xb in fx:
        steps = [(0.0, Z), (0.006, Z + 0.006), (0.016, Z + 0.004), (0.026, Z - 0.012), (0.036, Z - 0.012), (0.075, Z - 0.002), (0.08, Z - 0.002)]
        loops = [[(xa + d, fy0 + d, z), (xb - d, fy0 + d, z), (xb - d, fy1 - d, z), (xa + d, fy1 - d, z)] for d, z in steps]
        for (d0, z0), (d1, z1), a, b in zip(steps, steps[1:], loops, loops[1:]):
            for k, side in enumerate(((0, -1), (1, 0), (0, 1), (-1, 0))):
                slope = (z1 - z0) / (d1 - d0)
                s.face([a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]], (side[0] * slope, side[1] * slope, 1))
        s.face(loops[-1], (0, 0, 1))
    rail(on(T), [(Z, 0.945), (Z + 0.01, 0.95), (Z + 0.014, 0.965), (Z + 0.028, 0.98), *arc(Z + 0.03, 0.995, 0.015, -80, 90, 4), (0, 1.02)], caps=False)
    return t.skins


def beadboard():
    """Nut- und Federbretter 1 x 1,12 m mit Sockel und Abdeckbrett."""
    t = Teile()
    s = t.on(T)
    rail(s, [(0, 0), (0.03, 0), (0.03, 0.12), (0.024, 0.13), (0.014, 0.132)], caps=False)
    for k in range(10):
        x0 = -0.5 + k * 0.1
        prof = [(x0, 0.005), (x0 + 0.004, 0.014), (x0 + 0.09, 0.014), (x0 + 0.094, 0.008), (x0 + 0.097, 0.012), (x0 + 0.1, 0.005)]
        for (xa, za), (xb, zb) in zip(prof, prof[1:]):
            s.face([(xa, 0.13, za), (xb, 0.13, zb), (xb, 1.06, zb), (xa, 1.06, za)], (za - zb, 0, xb - xa))
    rail(s, [(0.014, 1.04), (0.02, 1.045), (0.02, 1.09), (0.052, 1.095), *arc(0.052, 1.108, 0.012, -80, 90, 3), (0, 1.12)], caps=False)
    return t.skins


def pilaster():
    """Wandpfeiler 0,5 x 3,9 m: Sockel, Kanneluren, Kapitell mit Voluten."""
    t = Teile()
    on = t.on
    s = on(T)
    boxy(on, T, -0.25, 0.25, 0.0, 0.22, 0, 0.13, 0.008)
    for h, w, y0, y1 in ((0.122, 0.24, 0.22, 0.25), (0.112, 0.228, 0.25, 0.27), (0.12, 0.236, 0.27, 0.3)):
        boxy(on, T, -w, w, y0, y1, 0, h, 0.006)
    Y0, Y1, D, W = 0.3, 3.38, 0.09, 0.2
    pts = [(-W, 0.0), (-W, D), (-W + 0.025, D)]
    n = 5
    pitch = (2 * W - 0.05) / n
    for k in range(n):  # Kanneluren als Viertelrunden nach innen
        x0 = -W + 0.025 + k * pitch + 0.012
        x1 = x0 + pitch - 0.024
        pts += [(x0, D)] + [((x0 + x1) / 2 - (x1 - x0) / 2 * math.cos(a * math.pi / 4), D - 0.022 * math.sin(a * math.pi / 4)) for a in range(1, 4)] + [(x1, D)]
    pts += [(W - 0.025, D), (W, D), (W, 0.0)]
    for (xa, za), (xb, zb) in zip(pts, pts[1:]):
        if abs(xa - xb) + abs(za - zb) > 1e-6:
            s.face([(xa, Y0, za), (xb, Y0, zb), (xb, Y1, zb), (xa, Y1, za)], (za - zb, 0, xb - xa) if abs(xb - xa) > 1e-6 else (1 if xa > 0 else -1, 0, 0))
    boxy(on, T, -0.215, 0.215, Y1, Y1 + 0.03, 0, 0.105, 0.006)
    boxy(on, T, -0.205, 0.205, Y1 + 0.03, Y1 + 0.16, 0, 0.095)
    for sx in (-1, 1):  # Voluten
        c = (sx * 0.2, Y1 + 0.2)
        spiral = [(c[0] + sx * (0.075 - 0.06 * k / 14) * math.cos(k / 14 * TAU * 1.6 + 1.6), c[1] + (0.075 - 0.06 * k / 14) * math.sin(k / 14 * TAU * 1.6 + 1.6), 0.115) for k in range(15)]
        on(T).tube(spiral, 0.013, seg=5)
        on(T).tube([(c[0], c[1], 0.0), (c[0], c[1], 0.112)], 0.07, seg=14)
        on(T).ellipsoid((c[0], c[1], 0.118), (0.02, 0.02, 0.012), 8, 4)
    on(T).tube([(-0.2, Y1 + 0.268, 0.112), (0.2, Y1 + 0.268, 0.112)], 0.012, seg=5)
    for k in range(5):  # Eierstab zwischen den Voluten
        on(T).ellipsoid((-0.088 + k * 0.044, Y1 + 0.185, 0.095), (0.017, 0.03, 0.018), 8, 5)
    boxy(on, T, -0.27, 0.27, Y1 + 0.28, Y1 + 0.33, 0, 0.14, 0.01)
    boxy(on, T, -0.29, 0.29, Y1 + 0.33, 3.9, 0, 0.16, 0.012)
    return t.skins


def rib():
    """Steinerne Wandvorlage 0,42 x 3,9 m mit Sockel, Schaftring und Kämpfer (Kirche)."""
    t = Teile()
    on = t.on
    boxy(on, T, -0.21, 0.21, 0.0, 0.3, 0, 0.2, 0.012)
    rail(on(T), [(0, 0.3), (0.19, 0.3), (0.16, 0.35), (0.14, 0.36), (0, 0.36)], -0.18, 0.18)
    boxy(on, T, -0.13, 0.13, 0.36, 3.5, 0, 0.11, 0.02)
    for x, r in ((-0.13, 0.035), (0.13, 0.035), (0.0, 0.05)):
        z = 0.11 if x == 0 else 0.07
        on(T).tube([(x, 0.36, z), (x, 3.5, z)], r, seg=10, caps=False)
        for y in (0.4, 1.9, 3.42):
            on(T).tube([(x, y - 0.025, z), (x, y + 0.025, z)], r + 0.016, seg=10)
    rail(on(T), [(0, 3.5), (0.14, 3.5), (0.17, 3.56), (0.21, 3.6), (0.21, 3.68), (0, 3.68)], -0.2, 0.2)
    boxy(on, T, -0.23, 0.23, 3.68, 3.9, 0, 0.24, 0.015)
    return t.skins


# --- Decke ---------------------------------------------------------------------------------------------------------------------

def coffer():
    """Kassettendecke, Feld 1,6 x 1,4 m: Randbalken mit Karnies, vertiefter Spiegel mit Rosette."""
    t = Teile()
    s = t.on(T)
    hx, hz = 0.8, 0.7
    steps = [(0.0, -0.14), (0.075, -0.14), (0.082, -0.132), (0.09, -0.12), (0.12, -0.1), (0.13, -0.085), (0.13, -0.05), (0.15, -0.045), (0.165, -0.02), (0.165, -0.004)]
    loops = [[(-hx + d, y, -hz + d), (hx - d, y, -hz + d), (hx - d, y, hz - d), (-hx + d, y, hz - d)] for d, y in steps]
    for (d0, y0), (d1, y1), a, b in zip(steps, steps[1:], loops, loops[1:]):
        for k, (ox, oz) in enumerate(((0, 1), (-1, 0), (0, -1), (1, 0))):
            s.face([a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]], (ox * (y1 - y0), -(d1 - d0), oz * (y1 - y0)))
    s.face(loops[-1], (0, -1, 0))
    for k in range(8):  # Rosette
        a = k / 8 * TAU
        s.ellipsoid((0.07 * math.cos(a), -0.012, 0.07 * math.sin(a)), (0.035, 0.014, 0.035), 7, 4)
    s.ellipsoid((0, -0.02, 0), (0.04, 0.022, 0.04), 10, 5)
    return t.skins


def wood_beam():
    """Deckenbalken 1 m, 0,18 x 0,22 m, gefast."""
    t = Teile()
    h, w, c = 0.22, 0.09, 0.022
    rail(t.on(T), [(-w, 0), (-w, -h + c), (-w + c, -h), (w - c, -h), (w, -h + c), (w, 0)], caps=True)
    return t.skins


def steel_beam():
    """Doppel-T-Träger 1 m, 0,2 x 0,24 m."""
    t = Teile()
    h, w, f, s = 0.24, 0.1, 0.018, 0.006
    rail(t.on(T), [(-w, -0.0), (-w, -f), (-s, -f - 0.006), (-s, -h + f + 0.006), (-w, -h + f), (-w, -h), (w, -h), (w, -h + f), (s, -h + f + 0.006), (s, -f - 0.006), (w, -f), (w, 0)], caps=False)
    return t.skins


def duct():
    """Wickelfalzrohr 1 m, Durchmesser 0,34 m, mit Falzen, Muffe und Schelle; Achse bei y = -0,3."""
    t = Teile()
    on = t.on
    Y, r = -0.3, 0.17
    n = 18
    prof = []
    for k in range(8):
        x = -0.5 + k * 0.125
        prof += [(x, r), (x + 0.115, r), (x + 0.12, r + 0.004)]
    prof.append((0.5, r))
    rows = [[(x, Y + q * math.cos(k / n * TAU), q * math.sin(k / n * TAU)) for k in range(n + 1)] for x, q in prof]
    on(ZINC).grid(rows, lambda p: (0, p[1] - Y, p[2]))
    for x in (-0.42,):
        on(STEEL).tube([(x - 0.02, Y, 0), (x + 0.02, Y, 0)], r + 0.01, seg=n)
        for s in (-1, 1):
            on(STEEL).tube([(x, Y + 0.02, s * (r + 0.012)), (x, 0, s * (r + 0.012))], 0.005, seg=4, caps=False)
    return t.skins


def duct_vent():
    """Auslass am Rohr: Stutzen mit Lamellengitter nach unten."""
    t = Teile()
    on = t.on
    boxy(on, ZINC, -0.26, 0.26, -0.52, -0.42, -0.11, 0.11)
    boxy(on, STEEL, -0.29, 0.29, -0.545, -0.52, -0.14, 0.14, 0.006)
    boxy(on, BLACK, -0.25, 0.25, -0.55, -0.544, -0.1, 0.1)
    for k in range(7):
        on(STEEL).rbox((0.5, 0.004, 0.026), (0, -0.549, -0.084 + k * 0.028), 0, 0.6)
    return t.skins


def diffuser():
    """Deckenluftauslass 0,6 x 0,6 m mit vier gestuften Rahmen."""
    t = Teile()
    on = t.on
    boxy(on, DARK, -0.27, 0.27, -0.012, -0.002, -0.27, 0.27)
    for k in range(4):
        a, b, y = 0.295 - k * 0.07, 0.25 - k * 0.07, -0.014 - k * 0.004
        for s, (ox, oz) in (((-1), (0, 1)), ((1), (0, -1))):
            on(WHITE).face([(-a, y, s * a), (a, y, s * a), (b, y + 0.012, s * b), (-b, y + 0.012, s * b)], (0, -1, oz * 0.2))
            on(WHITE).face([(s * a, y, -a), (s * a, y, a), (s * b, y + 0.012, b), (s * b, y + 0.012, -b)], (0, -1, 0))
    return t.skins


def smoke_alarm():
    t = Teile()
    lathe(t.on(WHITE), [(0.06, 0.0), (0.06, -0.012), (0.052, -0.016), (0.05, -0.034), (0.03, -0.044), (0.0, -0.046)], seg=16)
    lathe(t.on(DARK), [(0.0515, -0.02), (0.051, -0.028)], seg=16)
    t.on(0xc8281c).ellipsoid((0.02, -0.044, 0.012), (0.004, 0.004, 0.004), 6, 4)
    return t.skins


# --- Leuchten ------------------------------------------------------------------------------------------------------------------

def troffer():
    """Rasterleuchte 1,2 x 0,6 m: Rahmen, Leuchtfläche, Spiegelraster."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        boxy(on, WHITE, -0.6, 0.6, -0.035, 0.0, s * 0.285 - 0.015, s * 0.285 + 0.015, 0.004)
        boxy(on, WHITE, s * 0.585 - 0.015, s * 0.585 + 0.015, -0.035, 0.0, -0.27, 0.27, 0.004)
    on('licht').face([(-0.57, -0.008, -0.27), (0.57, -0.008, -0.27), (0.57, -0.008, 0.27), (-0.57, -0.008, 0.27)], (0, -1, 0))
    for z in (-0.09, 0.09):
        rail(on(CHROME), [(z - 0.012, -0.01), (z, -0.034), (z + 0.012, -0.01)], -0.57, 0.57, caps=False)
    for k in range(11):
        x = -0.475 + k * 0.095
        on(CHROME).face([(x, -0.01, -0.27), (x, -0.01, 0.27), (x, -0.032, 0.27), (x, -0.032, -0.27)], (1, 0, 0))
        on(CHROME).face([(x, -0.01, -0.27), (x, -0.01, 0.27), (x, -0.032, 0.27), (x, -0.032, -0.27)], (-1, 0, 0))
    return t.skins


def linear():
    """Lichtband 1,5 m an zwei Seilen (0,5 m)."""
    t = Teile()
    on = t.on
    rail(on(T), [(-0.045, -0.5), (-0.03, -0.44), (0.03, -0.44), (0.045, -0.5)], -0.76, 0.76)
    boxy(on, T, -0.76, -0.74, -0.53, -0.44, -0.046, 0.046, 0.004)
    boxy(on, T, 0.74, 0.76, -0.53, -0.44, -0.046, 0.046, 0.004)
    on('licht').rbox((1.48, 0.028, 0.082), (0, -0.512, 0), 0.013)
    for x in (-0.55, 0.55):
        on(STEEL).tube([(x, -0.44, 0), (x, 0, 0)], 0.003, seg=4, caps=False)
        lathe(on(T), [(0.0, -0.022), (0.03, -0.02), (0.034, 0.0)], x=x, seg=12)
    on(BLACK).tube([(0.55, -0.44, 0.02), (0.56, -0.2, 0.03), (0.55, 0, 0.012)], 0.004, seg=4, caps=False)
    return t.skins


def highbay():
    """Hallenstrahler: Kühlrippen, Glocke, Schutzring, Kette."""
    t = Teile()
    on = t.on
    on(STEEL).tube([(0, 0, 0), (0, -0.28, 0)], 0.008, seg=5, caps=False)
    lathe(on(DARK), [(0.0, -0.27), (0.05, -0.27), (0.05, -0.3), (0.085, -0.31), (0.085, -0.46), (0.05, -0.47)], seg=16)
    for k in range(14):
        a = k / 14 * TAU
        c, s = math.cos(a), math.sin(a)
        on(DARK).face([(0.085 * c, -0.315, 0.085 * s), (0.115 * c, -0.32, 0.115 * s), (0.115 * c, -0.45, 0.115 * s), (0.085 * c, -0.455, 0.085 * s)], (-s, 0, c))
        on(DARK).face([(0.085 * c, -0.315, 0.085 * s), (0.115 * c, -0.32, 0.115 * s), (0.115 * c, -0.45, 0.115 * s), (0.085 * c, -0.455, 0.085 * s)], (s, 0, -c))
    lathe(on(T), [(0.05, -0.465), (0.1, -0.48), (0.17, -0.54), (0.21, -0.64), (0.215, -0.66), (0.205, -0.66)], seg=24)
    lathe(on(CHROME), [(0.19, -0.625), (0.15, -0.545), (0.08, -0.5)][::-1], seg=24)
    n = 24
    ring = [(0.19 * math.cos(k / n * TAU), -0.628, 0.19 * math.sin(k / n * TAU)) for k in range(n)]
    on('licht').face(ring, (0, -1, 0))
    return t.skins


def globe():
    """Opalglaskugel an Messingstange."""
    t = Teile()
    on = t.on
    lathe(on(BRASS), [(0.06, 0.0), (0.06, -0.012), (0.03, -0.03), (0.012, -0.04), (0.012, -0.5), (0.03, -0.52), (0.055, -0.54), (0.06, -0.57), (0.05, -0.575)], seg=16)
    on('licht').ellipsoid((0, -0.72, 0), (0.17, 0.165, 0.17), 20, 12)
    lathe(on(BRASS), [(0.0, -0.9), (0.012, -0.895), (0.018, -0.884), (0.0, -0.878)], seg=8)
    return t.skins


def shade():
    """Pendelleuchte mit Stoffschirm, Metallringen und Leuchtboden."""
    t = Teile()
    on = t.on
    lathe(on(WHITE), [(0.06, 0.0), (0.055, -0.02), (0.0, -0.028)], seg=14)
    on(BLACK).tube([(0, -0.02, 0), (0, -0.55, 0)], 0.004, seg=4, caps=False)
    n = 28
    rows = [[((r + 0.004 * (k % 2)) * math.cos(k / n * TAU), y, (r + 0.004 * (k % 2)) * math.sin(k / n * TAU)) for k in range(n + 1)] for r, y in ((0.2, -0.55), (0.24, -0.65), (0.29, -0.8))]
    on(T).grid(rows, lambda p: (p[0], 0.2, p[2]))
    for r, y in ((0.203, -0.55), (0.293, -0.8)):
        on(BRASS).tube([(r * math.cos(k / n * TAU), y, r * math.sin(k / n * TAU)) for k in range(n + 1)], 0.005, seg=4, caps=False)
    on('licht').face([(0.28 * math.cos(k / n * TAU), -0.795, 0.28 * math.sin(k / n * TAU)) for k in range(n)], (0, -1, 0))
    on('licht').face([(0.195 * math.cos(k / n * TAU), -0.555, 0.195 * math.sin(k / n * TAU)) for k in range(n)], (0, 1, 0))
    return t.skins


def wheel_chandelier():
    """Radleuchter aus Schmiedeeisen: Reif, Speichen, Ketten, acht Kerzen."""
    t = Teile()
    on = t.on
    Y, R = -0.95, 0.62
    lathe(on(IRON), [(0.0, -0.035), (0.05, -0.03), (0.07, 0.0)], seg=12)
    on(IRON).tube([(0, 0, 0), (0, -0.4, 0)], 0.01, seg=5, caps=False)
    on(IRON).ellipsoid((0, -0.42, 0), (0.035, 0.035, 0.035), 10, 6)
    n = 32
    for r0, r1, y0, y1 in ((R - 0.012, R + 0.012, Y - 0.035, Y + 0.035),):
        ring = lambda r, y: [(r * math.cos(k / n * TAU), y, r * math.sin(k / n * TAU)) for k in range(n + 1)]
        on(IRON).grid([ring(r1, y0), ring(r1, y1)], lambda p: (p[0], 0, p[2]))
        on(IRON).grid([ring(r0, y0), ring(r0, y1)], lambda p: (-p[0], 0, -p[2]))
        on(IRON).grid([ring(r0, y1), ring(r1, y1)], (0, 1, 0))
        on(IRON).grid([ring(r0, y0), ring(r1, y0)], (0, -1, 0))
    for k in range(4):
        a = k / 4 * TAU
        c, s = math.cos(a), math.sin(a)
        on(IRON).tube([(R * c, Y, R * s), (-0.0 * c, Y, -0.0 * s)], 0.011, seg=5)
        on(IRON).tube([(0, -0.44, 0), (R * 0.97 * c, Y + 0.03, R * 0.97 * s)], 0.006, seg=4)
    on(IRON).ellipsoid((0, Y, 0), (0.05, 0.035, 0.05), 10, 6)
    for k in range(8):
        a = (k + 0.5) / 8 * TAU
        x, z = R * math.cos(a), R * math.sin(a)
        lathe(on(IRON), [(0.0, Y + 0.035), (0.045, Y + 0.05), (0.05, Y + 0.06), (0.03, Y + 0.058)], x=x, z=z, seg=10)
        lathe(on(0xf4ecd8), [(0.018, Y + 0.055), (0.018, Y + 0.15), (0.0, Y + 0.155)], x=x, z=z, seg=8)
        on('licht').ellipsoid((x, Y + 0.185, z), (0.014, 0.034, 0.014), 7, 6)
    return t.skins


def track():
    """Stromschiene 2 m mit vier schwenkbaren Strahlern."""
    t = Teile()
    on = t.on
    boxy(on, T, -1.0, 1.0, -0.035, 0.0, -0.018, 0.018, 0.004)
    a = 0.55
    for k in range(4):
        x = -0.75 + k * 0.5
        on(T).tube([(x, -0.035, 0), (x, -0.1, 0)], 0.012, seg=8)
        boxy(on, T, x - 0.05, x + 0.05, -0.06, -0.035, -0.016, 0.016, 0.004)
        d = (0, -math.cos(a), -math.sin(a))  # nach hinten zur Wand gedreht
        c0 = (x, -0.12, 0.03)
        p = lambda s: (c0[0], c0[1] + d[1] * s, c0[2] + d[2] * s)
        on(T).tube([p(-0.05), p(0.11)], 0.042, seg=14)
        on('licht').tube([p(0.105), p(0.1125)], 0.034, seg=14)
    return t.skins


# --- Fenster -------------------------------------------------------------------------------------------------------------------

def window():
    """Fenster 1,5 x 1,5 m (lichtes Maß 1,36 x 1,36): Bekleidung, zwei Flügel mit Sprosse, Oliven, Fensterbank."""
    t = Teile()
    on = t.on
    W, H = 0.75, 1.5
    for s in (-1, 1):  # Bekleidung mit Fase
        boxy(on, T, s * 0.755 - 0.055, s * 0.755 + 0.055, -0.02, H + 0.05, 0, 0.035, 0.006)
    boxy(on, T, -0.85, 0.85, H - 0.01, H + 0.09, 0, 0.042, 0.008)
    for s in (-1, 1):  # Blendrahmen und Flügel
        x0 = 0.0 if s > 0 else -0.7
        boxy(on, T, x0, x0 + 0.06, 0.06, H - 0.06, 0.012, 0.05, 0.006)
        boxy(on, T, x0 + 0.64, x0 + 0.7, 0.06, H - 0.06, 0.012, 0.05, 0.006)
        for y in (0.03, H - 0.09):
            boxy(on, T, x0 + 0.05, x0 + 0.65, y, y + 0.06, 0.012, 0.05, 0.006)
        boxy(on, T, x0 + 0.05, x0 + 0.65, 0.96, 0.99, 0.012, 0.04, 0.004)
    boxy(on, T, -0.028, 0.028, 0.05, H - 0.05, 0.045, 0.062, 0.006)
    on(CHROME).rbox((0.026, 0.07, 0.01), (0, 0.72, 0.066), 0.004)
    on(CHROME).tube([(0, 0.72, 0.07), (0, 0.72, 0.1), (0, 0.6, 0.104)], 0.009, seg=6)
    rail(on(T), [(0, -0.075), (0.02, -0.075), (0.02, -0.02)], -0.78, 0.78)
    rail(on(T), [(0, -0.02), (0.17, -0.02), *arc(0.172, 0.0, 0.02, -90, 90, 4), (0, 0.022)], -0.87, 0.87)
    return t.skins


def curtains():
    """Gardinenstange mit Endknöpfen und zwei gerafften Schals (Fenster 1,5 m, Oberkante bei y = 1,72, Länge bis -0,95)."""
    t = Teile()
    on = t.on
    Y, Z = 1.72, 0.12
    on(BRASS).tube([(-1.12, Y, Z), (1.12, Y, Z)], 0.012, seg=8)
    for s in (-1, 1):
        on(BRASS).ellipsoid((s * 1.14, Y, Z), (0.03, 0.026, 0.026), 10, 6)
        on(BRASS).tube([(s * 0.92, Y, 0), (s * 0.92, Y, Z)], 0.008, seg=6)
        n = 30
        rows = []
        for j, (y, w, amp) in enumerate(((Y + 0.02, 0.46, 0.022), (Y - 0.1, 0.44, 0.03), (1.0, 0.36, 0.036), (0.35, 0.27, 0.034), (0.28, 0.25, 0.03), (0.2, 0.28, 0.034), (-0.4, 0.37, 0.04), (-0.95, 0.4, 0.042))):
            x1 = s * 1.08
            rows.append([(x1 - s * w * k / n, y, Z + amp * math.sin(k / n * TAU * 5 + j * 0.25) + 0.004) for k in range(n + 1)])
        on(T).grid(rows, (0, 0, 1))
        on(T).grid([[(x, y, z - 0.006) for x, y, z in r] for r in rows], (0, 0, -1))
        x = s * (1.08 - 0.125)
        on(T2).tube([(x - 0.14, 0.27, Z - 0.02), (x - 0.1, 0.262, Z + 0.05), (x, 0.258, Z + 0.062), (x + 0.1, 0.262, Z + 0.05), (x + 0.14, 0.27, Z - 0.02)], 0.022, seg=6)
        for k in range(6):
            q = s * (1.05 - k * 0.075)
            on(BRASS).tube([(q + 0.018 * math.cos(a / 8 * TAU) * 0.3, Y + 0.02 * math.sin(a / 8 * TAU), Z + 0.02 * math.cos(a / 8 * TAU)) for a in range(9)], 0.003, seg=3, caps=False)
    return t.skins


def blinds():
    """Jalousie, zur Hälfte herabgelassen: Kasten, Lamellen, Leitern, Wendestab."""
    t = Teile()
    on = t.on
    boxy(on, WHITE, -0.72, 0.72, 1.42, 1.48, 0.055, 0.105, 0.006)
    for k in range(17):
        on(T).rbox((1.4, 0.003, 0.046), (0, 1.395 - k * 0.04, 0.08), 0, 0.5)
    boxy(on, WHITE, -0.7, 0.7, 0.715, 0.735, 0.062, 0.098, 0.004)
    for x in (-0.5, 0.0, 0.5):
        for z in (0.058, 0.102):
            on(WHITE).tube([(x, 1.42, z), (x, 0.73, z)], 0.0022, seg=3, caps=False)
    on(CHROME).tube([(0.62, 1.42, 0.11), (0.62, 0.62, 0.112)], 0.005, seg=6)
    return t.skins


def radiator():
    """Heizkörper 1,1 x 0,55 m: Gliederplatte mit Sicken, Gitterabdeckung, Ventil und Rohre."""
    t = Teile()
    on = t.on
    s = on(0xeeeeea)
    y0, y1, Z = 0.14, 0.66, 0.1
    n = 22
    pts = []
    for k in range(n):
        x = -0.53 + k * 1.06 / n
        w = 1.06 / n
        pts += [(x, Z - 0.012), (x + w * 0.2, Z), (x + w * 0.8, Z), (x + w, Z - 0.012)]
    for (xa, za), (xb, zb) in zip(pts, pts[1:]):
        if xb - xa > 1e-6:
            s.face([(xa, y0 + 0.03, za), (xb, y0 + 0.03, zb), (xb, y1 - 0.03, zb), (xa, y1 - 0.03, za)], (za - zb, 0, xb - xa))
    for y in (y0, y1 - 0.03):
        boxy(on, 0xeeeeea, -0.55, 0.55, y, y + 0.03, 0.035, Z + 0.002, 0.004)
    for sx in (-1, 1):
        boxy(on, 0xeeeeea, sx * 0.54 - 0.01, sx * 0.54 + 0.01, y0, y1, 0.035, Z + 0.002, 0.004)
    boxy(on, 0x9a9a96, -0.52, 0.52, y1 - 0.001, y1 + 0.002, 0.045, 0.09)
    for k in range(26):
        boxy(on, 0xeeeeea, -0.52 + k * 0.0408, -0.508 + k * 0.0408, y1, y1 + 0.006, 0.045, 0.09)
    on(0xeeeeea).tube([(0.55, 0.19, 0.07), (0.62, 0.19, 0.07), (0.62, 0.0, 0.07)], 0.011, seg=7, caps=False)
    on(0xeeeeea).tube([(-0.55, 0.19, 0.07), (-0.6, 0.19, 0.07), (-0.6, 0.0, 0.07)], 0.011, seg=7, caps=False)
    on(WHITE).tube([(0.62, 0.19, 0.07), (0.62, 0.19, 0.16)], 0.024, seg=12)
    on(CHROME).tube([(0.62, 0.19, 0.085), (0.62, 0.19, 0.1)], 0.027, seg=12)
    return t.skins


def church_window():
    """Spitzbogenfenster 1,3 x 2,5 m: Steinplatte mit Laibung, Mittelpfosten, Maßwerk. Das Glas setzt das Spiel dahinter."""
    t = Teile()
    on = t.on
    W, H, w, spring = 0.65, 2.5, 0.48, 1.45
    R = 2 * w  # gleichseitiger Spitzbogen
    apex = spring + math.sqrt(R * R - w * w)

    def outline(ww, dy=0.0, n=10):
        """Lichte Öffnung von links unten über den Scheitel nach rechts unten."""
        r = 2 * w + (ww - w)
        a = math.acos(w / r)
        left = [(w - r * math.cos(a * k / n), spring + dy + r * math.sin(a * k / n)) for k in range(n + 1)]
        return [(-ww, 0.1 - (ww - w))] + left + [(-x, y) for x, y in left[::-1][1:]] + [(ww, 0.1 - (ww - w))]
    inner, rim = outline(w), outline(w + 0.07)
    s = on(T)
    for a, b, zi, zo in ((inner, rim, 0.03, 0.09),):
        for k in range(len(a) - 1):
            mid = ((a[k][0] + a[k + 1][0]) / 2, (a[k][1] + a[k + 1][1]) / 2 - 1.2)
            s.face([(*a[k], zi), (*a[k + 1], zi), (*b[k + 1], zo), (*b[k], zo)], (-mid[0], -mid[1], 1.2))
            s.face([(*a[k], -0.03), (*a[k + 1], -0.03), (*a[k + 1], zi), (*a[k], zi)], (-mid[0], -mid[1], 0))
    # Steinplatte um die Öffnung
    outer = []
    for x, y in rim:
        if y <= spring:
            outer.append((-W if x < 0 else W, y))
        else:
            outer.append((-W if x < -0.33 else W if x > 0.33 else x, min(H, max(y + 0.02, H if abs(x) <= 0.33 else y))))
    for k in range(len(rim) - 1):
        s.face([(*rim[k], 0.09), (*rim[k + 1], 0.09), (*outer[k + 1], 0.09), (*outer[k], 0.09)], (0, 0, 1))
    top = [p for p in outer if p[1] > spring]
    for sx in (-1, 1):
        s.face([(sx * 0.33, H, 0.09), (sx * W, H, 0.09), (sx * W, max(y for x, y in top if abs(x) == W), 0.09)], (0, 0, 1))
        s.face([(sx * W, 0.0, 0.0), (sx * W, H, 0.0), (sx * W, H, 0.09), (sx * W, 0.0, 0.09)], (sx, 0, 0))
    s.face([(-W, H, 0), (W, H, 0), (W, H, 0.09), (-W, H, 0.09)], (0, 1, 0))
    rail(s, [(0, -0.06), (0.14, -0.06), (0.17, -0.03), (0.17, 0.0), (0.06, 0.1), (0, 0.1)], -W - 0.05, W + 0.05)
    # Maßwerk: Mittelpfosten, zwei Lanzetten, Kreis mit Vierpass
    bar = lambda pts, r=0.022: on(T).tube([(x, y, 0.02) for x, y in pts], r, seg=6, caps=False)
    bar([(0, 0.1), (0, spring)])
    for sx in (-1, 1):
        q = w / 2
        r = 2 * q
        n = 6
        a = math.pi / 3
        bar([(sx * q + (q - r * math.cos(a * k / n)), spring + r * math.sin(a * k / n)) for k in range(n + 1)] + [(sx * q - (q - r * math.cos(a * k / n)), spring + r * math.sin(a * k / n)) for k in range(n - 1, -1, -1)], 0.016)
    cy, cr = spring + 0.5, 0.17
    bar([(cr * math.cos(k / 20 * TAU), cy + cr * math.sin(k / 20 * TAU)) for k in range(21)], 0.018)
    for k in range(4):
        a = k / 4 * TAU
        c = (0.085 * math.cos(a), cy + 0.085 * math.sin(a))
        bar([(c[0] + 0.07 * math.cos(b / 10 * TAU), c[1] + 0.07 * math.sin(b / 10 * TAU)) for b in range(11)], 0.008)
    for y in (0.5, 0.95, 1.4):  # Windeisen
        on(IRON).tube([(-w, y, 0.012), (w, y, 0.012)], 0.007, seg=4, caps=False)
    assert apex < H
    return t.skins


# --- Türen ---------------------------------------------------------------------------------------------------------------------

def frame(on, mat, W, H, d, w):
    for s in (-1, 1):
        boxy(on, mat, s * (W + w / 2) - w / 2, s * (W + w / 2) + w / 2, 0, H + w, 0, d, 0.008)
    boxy(on, mat, -W - w, W + w, H, H + w, 0, d, 0.008)


def shop_door():
    """Ladentür 2,2 x 2,6 m: Aluprofile, zwei Glasflügel (Glas setzt das Spiel), Stoßgriffe, Oberlicht, Türschließer."""
    t = Teile()
    on = t.on
    frame(on, T, 1.03, 2.52, 0.12, 0.08)
    boxy(on, T, -1.03, 1.03, 2.14, 2.2, 0.01, 0.1, 0.006)
    for s in (-1, 1):
        x0, x1 = (0.006, 1.02) if s > 0 else (-1.02, -0.006)
        boxy(on, T, x0, x0 + 0.075, 0.02, 2.13, 0.03, 0.085, 0.008)
        boxy(on, T, x1 - 0.075, x1, 0.02, 2.13, 0.03, 0.085, 0.008)
        boxy(on, T, x0 + 0.07, x1 - 0.07, 0.02, 0.24, 0.03, 0.085, 0.008)
        boxy(on, T, x0 + 0.07, x1 - 0.07, 2.05, 2.13, 0.03, 0.085, 0.008)
        boxy(on, CHROME, x0 + 0.02, x1 - 0.02, 0.05, 0.2, 0.086, 0.089)
        gx = s * 0.16
        on(CHROME).tube([(gx, 0.85, 0.15), (gx, 1.45, 0.15)], 0.016, seg=10)
        for y in (0.93, 1.37):
            on(CHROME).tube([(gx - s * 0.1, y, 0.085), (gx, y, 0.15)], 0.009, seg=6)
        on(DARK).rbox((0.3, 0.06, 0.05), (s * 0.72, 2.09, 0.115), 0.008)
        on(DARK).tube([(s * 0.6, 2.1, 0.14), (s * 0.4, 2.12, 0.2), (s * 0.72, 2.17, 0.11)], 0.008, seg=5)
    boxy(on, 0x3a3d40, -1.0, 1.0, 0.0, 0.015, 0.0, 0.14)
    return t.skins


def wood_door():
    """Zweiflügelige Kassettentür 2,2 x 2,6 m mit Bekleidung, Gesims und Messingdrückern."""
    t = Teile()
    on = t.on
    W, H = 0.98, 2.4
    for s in (-1, 1):
        rail_v = [(0, 0.0), (0.05, 0.0)]
        boxy(on, T, s * 1.045 - 0.065, s * 1.045 + 0.065, 0, H + 0.02, 0, 0.05, 0.012)
        boxy(on, T, s * 1.045 - 0.075, s * 1.045 + 0.075, 0, 0.2, 0, 0.062, 0.008)
        del rail_v
        x0, x1 = (0.004, W) if s > 0 else (-W, -0.004)
        boxy(on, T, x0, x1, 0.01, H, 0.0, 0.03)
        for ya, yb in ((0.12, 0.82), (0.94, 1.12), (1.24, 2.28)):  # Füllungen
            fa, fb = x0 + 0.13, x1 - 0.13
            steps = [(0.0, 0.03), (0.0, 0.042), (0.014, 0.044), (0.03, 0.022), (0.07, 0.034)]
            loops = [[(fa + d, ya + d, z), (fb - d, ya + d, z), (fb - d, yb - d, z), (fa + d, yb - d, z)] for d, z in steps] if yb - ya > 0.2 else [[(fa + d * 0.8, ya + d * 0.8, z), (fb - d * 0.8, ya + d * 0.8, z), (fb - d * 0.8, yb - d * 0.8, z), (fa + d * 0.8, yb - d * 0.8, z)] for d, z in steps]
            for a, b, (d0, z0), (d1, z1) in zip(loops, loops[1:], steps, steps[1:]):
                for k, (ox, oy) in enumerate(((0, -1), (1, 0), (0, 1), (-1, 0))):
                    dd, dz = d1 - d0, z1 - z0
                    on(T).face([a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]], (ox * dz, oy * dz, dd) if dd > 0 else (ox, oy, 0))
            on(T).face(loops[-1], (0, 0, 1))
        gx = s * 0.075
        on(BRASS).rbox((0.045, 0.24, 0.008), (gx, 1.04, 0.036), 0.003)
        on(BRASS).tube([(gx, 1.08, 0.036), (gx, 1.08, 0.085), (gx + s * 0.03, 1.082, 0.092), (gx + s * 0.13, 1.075, 0.09)], 0.011, seg=7)
        on(BLACK).rbox((0.008, 0.02, 0.003), (gx, 0.98, 0.041), 0)
        for y in (0.3, 1.2, 2.1):
            on(BRASS).tube([(s * W, y - 0.05, 0.034), (s * W, y + 0.05, 0.034)], 0.009, seg=6)
    boxy(on, T, -0.02, 0.02, 0.01, H, 0.028, 0.044, 0.006)
    boxy(on, T, -1.12, 1.12, H + 0.02, H + 0.14, 0, 0.05, 0.008)
    rail(on(T), [(0, H + 0.14), (0.055, H + 0.14), (0.07, H + 0.16), (0.1, H + 0.175), (0.105, H + 0.2), (0, H + 0.205)], -1.16, 1.16)
    return t.skins


def steel_door():
    """Stahltür 2,2 x 2,6 m: Zarge, zwei Blätter mit Panikstangen, Sichtfenstern, Trittblechen und Nietreihen."""
    t = Teile()
    on = t.on
    frame(on, T2, 1.0, 2.46, 0.1, 0.09)
    for s in (-1, 1):
        x0, x1 = (0.004, 0.996) if s > 0 else (-0.996, -0.004)
        boxy(on, T, x0, x1, 0.012, 2.455, 0.0, 0.06, 0.006)
        boxy(on, STEEL, x0 + 0.05, x1 - 0.05, 0.05, 0.32, 0.06, 0.063)
        c = (x0 + x1) / 2
        boxy(on, DARK, c - 0.14, c + 0.14, 1.45, 1.95, 0.058, 0.066, 0.003)
        boxy(on, 0x8fa8b4, c - 0.11, c + 0.11, 1.48, 1.92, 0.066, 0.068)
        for k in range(4):  # Drahtglas
            boxy(on, STEEL, c - 0.11, c + 0.11, 1.56 + k * 0.09, 1.563 + k * 0.09, 0.068, 0.069)
        for k in range(3):
            boxy(on, STEEL, c - 0.056 + k * 0.055, c - 0.053 + k * 0.055, 1.48, 1.92, 0.068, 0.069)
        on(0xc8281c).tube([(x0 + 0.1, 1.02, 0.13), (x1 - 0.1, 1.02, 0.13)], 0.02, seg=10)
        for x in (x0 + 0.1, x1 - 0.1):
            boxy(on, DARK, x - 0.035, x + 0.035, 0.94, 1.1, 0.06, 0.145, 0.01)
        for y in (0.45, 2.38):
            for k in range(6):
                on(T).ellipsoid((x0 + 0.08 + k * 0.166, y, 0.06), (0.011, 0.011, 0.006), 6, 3)
        for y in (0.35, 1.25, 2.15):
            on(STEEL).tube([(s * 0.998, y - 0.06, 0.066), (s * 0.998, y + 0.06, 0.066)], 0.012, seg=7)
    boxy(on, 0xe0b400, -1.0, 1.0, 0.0, 0.012, 0.0, 0.12)
    return t.skins


# --- Schilder, Kleinteile -------------------------------------------------------------------------------------------------------

def sign():
    """Ladenschild 4,6 x 0,95 m: gerahmter Kasten in Ladenfarbe, drei Schwanenhalsleuchten. Die Schrift setzt das Spiel bei z = 0,1."""
    t = Teile()
    on = t.on
    boxy(on, T, -2.3, 2.3, -0.475, 0.475, 0.0, 0.085, 0.012)
    for s in (-1, 1):
        rail(on(BRASS), [(0.08, s * 0.435), (0.105, s * 0.44), (0.105, s * 0.465), (0.08, s * 0.47)], -2.29, 2.29)
        on(BRASS).rbox((0.03, 0.9, 0.026), (s * 2.275, 0, 0.093), 0.004)
    for x in (-1.5, 0.0, 1.5):
        on(IRON).tube([(x, 0.4, 0.0), (x, 0.56, 0.05), (x, 0.66, 0.18), (x, 0.66, 0.32), (x, 0.6, 0.38)], 0.012, seg=7)
        lathe_at = [(0.02, 0.0), (0.03, -0.02), (0.085, -0.07), (0.09, -0.085), (0.08, -0.085)]
        lathe(on(IRON), [(r, 0.61 + y) for r, y in lathe_at], x=x, z=0.38, seg=14)
        on('licht').ellipsoid((x, 0.54, 0.38), (0.035, 0.03, 0.035), 10, 6)
    return t.skins


def exit_sign():
    """Gehäuse des Fluchtwegschilds 0,62 x 0,24 m; das Bild setzt das Spiel bei z = 0,066."""
    t = Teile()
    on = t.on
    boxy(on, WHITE, -0.33, 0.33, 0.0, 0.26, 0.0, 0.06, 0.008)
    boxy(on, 0xd8dad8, -0.34, 0.34, 0.25, 0.28, 0.0, 0.066, 0.006)
    return t.skins


def switch():
    t = Teile()
    on = t.on
    on(WHITE).rbox((0.084, 0.084, 0.012), (0, 0, 0.006), 0.004)
    on(WHITE).rbox((0.056, 0.056, 0.01), (0, 0, 0.014), 0.003, 0.09)
    return t.skins


def socket():
    t = Teile()
    on = t.on
    for x in (-0.042, 0.042):
        on(WHITE).rbox((0.082, 0.082, 0.012), (x, 0, 0.006), 0.004)
        on(0xd6d6d0).tube([(x, 0, 0.0125), (x, 0, 0.0135)], 0.024, seg=14)
        for s in (-1, 1):
            on(BLACK).tube([(x + s * 0.0095, 0, 0.0135), (x + s * 0.0095, 0, 0.0142)], 0.003, seg=6)
    return t.skins


MODELS = {
    'Fussleiste': skirting, 'Fussleiste-hoch': skirting_high, 'Stuck': crown, 'Zahnstuck': crown_dentil, 'Wandbord': shelf_board,
    'Kassettenwand': wainscot, 'Bretterwand': beadboard, 'Wandpfeiler': pilaster, 'Steinvorlage': rib,
    'Deckenkassette': coffer, 'Holzbalken': wood_beam, 'Stahltraeger': steel_beam, 'Luftrohr': duct, 'Luftauslass': duct_vent, 'Luftgitter': diffuser, 'Rauchmelder': smoke_alarm,
    'Rasterleuchte': troffer, 'Lichtband': linear, 'Hallenstrahler': highbay, 'Kugelleuchte': globe, 'Schirmleuchte': shade, 'Radleuchter': wheel_chandelier, 'Strahlerschiene': track,
    'Innenfenster': window, 'Gardinen': curtains, 'Jalousie': blinds, 'Heizkoerper': radiator, 'Kirchenfenster': church_window,
    'Ladentuer': shop_door, 'Holztuer': wood_door, 'Stahltuer': steel_door,
    'Wandschild': sign, 'Fluchtweg': exit_sign, 'Lichtschalter': switch, 'Steckdose': socket,
}


def main():
    sc = scene()
    models = {}
    for name, build in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 6000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('SHELL_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'shell.bin'))
    print('SHELL', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
