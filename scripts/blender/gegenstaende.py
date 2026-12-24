"""Modelliert Gegenstände der Aufträge (Päckchen, Granate, Rakete, Beute, Angel, Zielscheibe, Kopfgeldbüro ...) und schreibt src/gameplay/items.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/gegenstaende.py
Maße und Ursprünge wie die einfachen Teile, die sie ersetzen; eingesetzt über `gearMesh`/`gearGeometry` (`traffic/gearModels.ts`).
`stoff` nimmt die Farbe der Aufstellung an, `stoff2` dieselbe dunkler.
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from baustelle import beam  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import lathe  # noqa: E402

DARK, BLACK, STEEL, ALU, WHITE, GOLD = 0x34383d, 0x17181a, 0x8f969c, 0xb8bec6, 0xf2f2f0, 0xc9a227
KARTON, KARTON2, KLEBE = 0xc99a5f, 0xb58549, 0xe3cf9e
HOLZ, HOLZ2, HOLZ3 = 0x7a5836, 0x674829, 0x8d6841
T, T2 = 'stoff', 'stoff2'


def achse(p, axis):
    """Drehkörper liegen in `lathe` auf y; hier nach z legen."""
    return (p[0], p[2], p[1]) if axis == 'z' else p


def dreh(on, mat, prof, n=16, axis='y', c=(0, 0, 0), caps=True):
    """Drehkörper aus (r, h) entlang der Achse y oder z durch c."""
    ring = [(math.cos(k / n * TAU), math.sin(k / n * TAU)) for k in range(n + 1)]
    def P(r, h, a, b):
        return (c[0] + a * r, c[1] + b * r, c[2] + h) if axis == 'z' else (c[0] + a * r, c[1] + h, c[2] + b * r)
    rows = [[P(r, h, a, b) for a, b in ring] for r, h in prof]
    on(mat).grid(rows, (lambda p: (p[0] - c[0], p[1] - c[1], 1e-4)) if axis == 'z' else (lambda p: (p[0] - c[0], 1e-4, p[2] - c[2])))
    if caps:
        for (r, h), s in ((prof[0], -1), (prof[-1], 1)):
            if r > 0.002:
                on(mat).face([P(r, h, a, b) for a, b in ring[:-1]], (0, 0, s) if axis == 'z' else (0, s, 0))


# ---------------------------------------------------------------- Päckchen
def paeckchen():
    """Paket 0,55 x 0,42 x 0,55 m, Mitte im Ursprung: Klebeband, Schnur mit Knoten, Aufkleber."""
    t = Teile()
    on = t.on
    w, h = 0.275, 0.21
    on(KARTON).rbox((2 * w, 2 * h, 2 * w), (0, 0, 0), 0.012)
    for s in (-1, 1):  # Deckelklappen, ein Spalt unter dem Band
        on(KARTON2).rbox((w - 0.006, 0.006, 2 * w - 0.01), (s * (w / 2), h + 0.002, 0), 0.002)
    on(KLEBE).rbox((0.07, 0.004, 2 * w + 0.004), (0, h + 0.006, 0), 0.001)
    for s in (-1, 1):
        on(KLEBE).rbox((0.07, 0.13, 0.004), (0, h - 0.06, s * (w + 0.001)), 0.001)
    r = 0.007
    e = 0.006
    for a in (0, 1):  # Schnur über Kreuz
        pts = [(-w - e, -h - e, 0), (w + e, -h - e, 0), (w + e, h + e + 0.004, 0), (-w - e, h + e + 0.004, 0), (-w - e, -h - e, 0)]
        on(0xb9462f).tube([(0.1 + z, y, x) if a else (x, y, -0.1 + z) for x, y, z in pts], r, seg=5)
    on(0xb9462f).ellipsoid((0.1, h + 0.016, -0.1), (0.02, 0.014, 0.02), 8, 5)
    for s in (-1, 1):  # Schleife
        on(0xb9462f).tube([(0.1, h + 0.016, -0.1), (0.1 + s * 0.05, h + 0.045, -0.12), (0.1 + s * 0.085, h + 0.03, -0.1), (0.1 + s * 0.05, h + 0.016, -0.08), (0.1, h + 0.016, -0.1)], 0.006, seg=5)
        on(0xb9462f).tube([(0.1, h + 0.016, -0.1), (0.1 + s * 0.03, h + 0.012, -0.05), (0.1 + s * 0.06, h + 0.01, -0.02)], 0.005, seg=4)
    on(WHITE).rbox((0.17, 0.004, 0.12), (-0.13, h + 0.008, 0.14), 0.001)
    for k in range(3):
        on(BLACK).rbox((0.12 - k * 0.025, 0.002, 0.008), (-0.14 + k * 0.012 * -1, h + 0.0115, 0.11 + k * 0.024), 0)
    for k in range(9):
        on(BLACK).rbox((0.004 if k % 3 else 0.008, 0.002, 0.028), (-0.19 + k * 0.014, h + 0.0115, 0.182), 0)
    for s in (-1, 1):  # Pfeile „oben“ auf zwei Seiten
        for d in (-0.035, 0.035):
            x = s * (w + 0.0025)
            on(0x4a3218).face([(x, -0.13, 0.17 + d - 0.005), (x, -0.13, 0.17 + d + 0.005), (x, -0.07, 0.17 + d + 0.005), (x, -0.07, 0.17 + d - 0.005)], (s, 0, 0))
            on(0x4a3218).face([(x, -0.075, 0.17 + d - 0.018), (x, -0.075, 0.17 + d + 0.018), (x, -0.045, 0.17 + d)], (s, 0, 0))
        on(0x4a3218).face([(s * (w + 0.0025), -0.15, 0.115), (s * (w + 0.0025), -0.15, 0.225), (s * (w + 0.0025), -0.142, 0.225), (s * (w + 0.0025), -0.142, 0.115)], (s, 0, 0))
    return t.skins


# ---------------------------------------------------------------- Waffen im Flug
def handgranate():
    """Eierhandgranate, 0,2 m hoch, Mitte im Ursprung."""
    t = Teile()
    on = t.on
    ol, ol2 = 0x46553a, 0x38452f
    n, m = 14, 9
    rows = []
    for j in range(m + 1):
        a = -math.pi / 2 + math.pi * j / m
        rows.append([(0.072 * math.cos(a) * math.cos(k / n * TAU), 0.088 * math.sin(a) - 0.015, 0.072 * math.cos(a) * math.sin(k / n * TAU)) for k in range(n + 1)])
    on(ol).grid(rows, lambda p: (p[0], p[1] + 0.015, p[2] + 1e-5))
    for y in (-0.055, -0.015, 0.025):  # Splitterrillen
        r = 0.072 * math.sqrt(max(0, 1 - ((y + 0.015) / 0.088) ** 2)) + 0.001
        on(ol2).tube([(r * math.cos(k / n * TAU), y, r * math.sin(k / n * TAU)) for k in range(n + 1)], 0.0035, seg=4)
    for k in range(8):
        a = k / 8 * TAU
        on(ol2).tube([(0.073 * math.cos(b) * math.cos(a), 0.089 * math.sin(b) - 0.015, 0.073 * math.cos(b) * math.sin(a)) for b in [-1.1 + 2.2 * q / 6 for q in range(7)]], 0.0033, seg=4)
    dreh(on, 0xd8c23a, [(0.0475, 0.047), (0.0445, 0.053)], 14, caps=False)
    dreh(on, 0x6c7176, [(0.03, 0.062), (0.03, 0.074), (0.02, 0.078), (0.02, 0.1), (0.013, 0.106)], 12)
    on(0x5c6447).tube([(0.0, 0.108, 0.0), (0.03, 0.106, 0.0), (0.06, 0.085, 0.0), (0.079, 0.04, 0.0), (0.085, -0.02, 0.0), (0.08, -0.05, 0.0)], 0.0085, seg=5)  # Sicherungsbügel
    on(STEEL).tube([(-0.02, 0.09, -0.02), (0.0, 0.09, 0.026)], 0.0028, seg=4)
    on(STEEL).tube([(0.022 * math.cos(k / 12 * TAU) - 0.036, 0.09 + 0.022 * math.sin(k / 12 * TAU), -0.03) for k in range(13)], 0.0026, seg=4)
    return t.skins


def luftrakete():
    """Rakete der Kampfflugzeuge, Spitze +z, Länge rund 2 m."""
    t = Teile()
    on = t.on
    r = 0.105
    dreh(on, 0xdcdedf, [(r * 0.86, -0.78), (r, -0.74), (r, 0.62)], 18, 'z')
    dreh(on, 0x3a3f45, [(r, 0.62), (r * 0.97, 0.74), (r * 0.78, 0.9), (r * 0.5, 1.02)], 18, 'z', caps=False)
    dreh(on, 0x1b2530, [(r * 0.5, 1.02), (r * 0.36, 1.07), (0.004, 1.1)], 14, 'z', caps=False)
    for z, m in ((0.52, 0xc9302c), (0.12, 0xd9b23a), (-0.42, 0x6f767c)):
        dreh(on, m, [(r + 0.002, z), (r + 0.002, z + 0.045)], 18, 'z', caps=False)
    dreh(on, 0x2a2c2f, [(r * 0.62, -0.79), (r * 0.8, -0.86)], 16, 'z', caps=False)
    dreh(on, 0x141516, [(r * 0.62, -0.785), (r * 0.6, -0.78)], 14, 'z')
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        c, s = math.cos(a), math.sin(a)
        for pts in ([(r, -0.72), (0.34, -0.76), (0.34, -0.6), (r, -0.34)], [(r, 0.3), (0.21, 0.34), (0.21, 0.4), (r, 0.5)]):
            for e in (-1, 1):
                q = [(c * u - s * 0.008 * e * (1 if u <= r else 0.4), s * u + c * 0.008 * e * (1 if u <= r else 0.4), z) for u, z in pts]
                on(0x9ea4a8 if pts[1][0] > 0.3 else 0xb9bec2).face(q, (-s * e, c * e, 0))
        for s2 in (-1, 1):
            on(0x7d8388).face([(c * 0.34 - s * 0.0032 * d, s * 0.34 + c * 0.0032 * d, z) for z, d in ((-0.76, -1), (-0.76, 1), (-0.6, 1), (-0.6, -1))], (c, s, 0)) if s2 > 0 else None
    for z in (0.2, -0.2):
        on(DARK).rbox((0.03, 0.03, 0.1), (0, r + 0.008, z), 0.006)
    return t.skins


# ---------------------------------------------------------------- Beute
def geldsack():
    """Beutesack 0,5 x 0,34 x 0,36 m, Mitte im Ursprung: praller Stoff, zugeschnürter Hals, Scheine."""
    t = Teile()
    on, rng = t.on, random.Random(3)
    n = 18
    st = [(0.0, -0.17), (0.2, -0.168), (0.245, -0.13), (0.252, -0.05), (0.225, 0.03), (0.15, 0.09), (0.075, 0.115), (0.06, 0.128), (0.09, 0.155), (0.105, 0.18)]
    buckel = [rng.uniform(0.94, 1.05) for _ in range(n)]
    rows = [[(r * buckel[k % n] * math.cos(k / n * TAU), y + (0.006 * math.sin(k * 2.1) if r > 0.1 else 0), r * 0.74 * buckel[(k * 3) % n] * math.sin(k / n * TAU)) for k in range(n + 1)] for r, y in st]
    on(T).grid(rows, lambda p: (p[0], (p[1] + 0.02) * 0.7, p[2] + 1e-5))
    on(T2).grid([[(x * 0.96, y, z * 0.96) for x, y, z in rows[-1]], [(0.0, 0.14, 0.0)] * (n + 1)], (0, 1, 0))
    for k in range(3):
        on(0xd9c79a).tube([(0.068 * math.cos(q / 12 * TAU), 0.122 + k * 0.007, 0.052 * math.sin(q / 12 * TAU)) for q in range(13)], 0.0055, seg=4)
    for s in (-1, 1):
        on(0xd9c79a).tube([(0.06, 0.125, 0.02), (0.1, 0.1 + s * 0.02, 0.07 + s * 0.02), (0.14, 0.05, 0.12 + s * 0.02)], 0.005, seg=4)
    for k in range(4):  # Bündel schauen oben heraus
        a = k * 1.7
        x, z = 0.045 * math.cos(a), 0.03 * math.sin(a)
        beam(on(0x86b483), (x, 0.13, z), (x * 2.2, 0.225 + 0.015 * (k % 2), z * 2.2), 0.075, 0.016, (math.sin(a), 0, math.cos(a)))
        beam(on(WHITE), (x * 1.55, 0.178, z * 1.55), (x * 1.75, 0.192, z * 1.75), 0.078, 0.019, (math.sin(a), 0, math.cos(a)))
    for s in (-1, 1):  # Zeichen auf beiden Seiten
        t.text(WHITE, lambda u, v, o, s=s: (s * u, v, s * (0.178 - 0.9 * v * v - 0.62 * u * u + o)), '$', 0, -0.055, 0.17, 0.012)
    return t.skins


def schmuckkoffer():
    """Alukoffer 0,5 x 0,34 x 0,18 m, liegt auf dem Rücken wie der Sack (Mitte im Ursprung)."""
    t = Teile()
    on = t.on
    on(0xaeb5bc).rbox((0.5, 0.15, 0.34), (0, -0.09, 0), 0.014)
    on(0x1d1f22).rbox((0.505, 0.008, 0.345), (0, -0.075, 0), 0.002)
    for k in range(7):
        for y in (-0.012, -0.168):
            on(0x949ca4).rbox((0.012, 0.006, 0.3), (-0.21 + k * 0.07, y, 0), 0.002)
    for sx in (-1, 1):
        for sz in (-1, 1):
            for sy in (-0.022, -0.158):
                on(0x6b7278).rbox((0.045, 0.026, 0.045), (sx * 0.23, sy, sz * 0.15), 0.008)
        on(GOLD).rbox((0.05, 0.05, 0.012), (sx * 0.15, -0.075, 0.174), 0.004)
        on(0x6b7278).rbox((0.026, 0.026, 0.02), (sx * 0.075, -0.09, 0.178), 0.004)
    on(BLACK).tube([(-0.075, -0.09, 0.18), (-0.07, -0.09, 0.215), (0.07, -0.09, 0.215), (0.075, -0.09, 0.18)], 0.011, seg=7)
    t.text(0x2b3036, lambda u, v, o: (u, -0.0085 + o * 0.3, -v), 'JUWELIER', 0, 0, 0.05)
    return t.skins


def handtasche():
    """Leder-Handtasche 0,34 x 0,26 x 0,14 m, Mitte im Ursprung, Bügel nach oben."""
    t = Teile()
    on = t.on
    le, le2, na = 0x7a3f22, 0x5f2f18, 0xd8b98a
    rows = []
    for y, w, d in ((-0.13, 0.155, 0.058), (-0.12, 0.17, 0.068), (-0.03, 0.166, 0.066), (0.06, 0.145, 0.05), (0.1, 0.13, 0.03)):
        rows.append([(w * math.copysign(abs(math.cos(a)) ** 0.45, math.cos(a)), y, d * math.copysign(abs(math.sin(a)) ** 0.45, math.sin(a))) for a in [k / 24 * TAU for k in range(25)]])
    on(le).grid(rows, lambda p: (p[0], 1e-4, p[2] * 3))
    on(le2).face(rows[0][:-1], (0, -1, 0))
    on(le2).face(rows[-1][:-1], (0, 1, 0))
    fl = [(0.0, 0.106, 0.0), (0.0, 0.1, 0.045), (0.0, 0.05, 0.064), (0.0, -0.005, 0.074), (0.0, -0.03, 0.075)]
    for (a, b), (w0, w1) in zip(zip(fl, fl[1:]), ((0.128, 0.138), (0.138, 0.15), (0.15, 0.15), (0.15, 0.115))):  # Überschlag
        on(le2).face([(-w0, a[1], a[2] + 0.004), (w0, a[1], a[2] + 0.004), (w1, b[1], b[2] + 0.004), (-w1, b[1], b[2] + 0.004)], (0, 0.4, 1))
    on(na).tube([(-0.127, 0.095, 0.052), (-0.142, 0.05, 0.071), (-0.143, -0.004, 0.081), (-0.107, -0.024, 0.0815), (0.107, -0.024, 0.0815), (0.143, -0.004, 0.081), (0.142, 0.05, 0.071), (0.127, 0.095, 0.052)], 0.0022, seg=3)
    on(GOLD).rbox((0.05, 0.034, 0.012), (0, -0.022, 0.084), 0.005)
    on(0x8a6d17).rbox((0.012, 0.02, 0.006), (0, -0.022, 0.092), 0.002)
    for s in (-1, 1):
        on(GOLD).tube([(s * 0.12 + 0.014 * math.cos(k / 10 * TAU), 0.108 + 0.014 * math.sin(k / 10 * TAU), 0) for k in range(11)], 0.003, seg=4)
    on(le2).tube([(-0.12 * math.cos(math.pi * k / 10), 0.115 + 0.15 * math.sin(math.pi * k / 10), 0) for k in range(11)], 0.0085, seg=6)
    return t.skins


# ---------------------------------------------------------------- Angel
def angelrute():
    """Rute 2,6 m entlang -y (Griff am Ursprung, Spitze unten in Handlage), Rolle unter dem Griff (+z)."""
    t = Teile()
    on = t.on
    seg = [(0.42, 0.014), (-0.35, 0.011), (-1.2, 0.0065), (-2.0, 0.0035), (-2.6, 0.0016)]
    for (a, r0), (b, r1) in zip(seg, seg[1:]):
        dreh(on, 0x2b3a4a if a > -1.2 else 0x7a2a22, [(r1, b), (r0, a)], 9)
    dreh(on, 0xb98d5a, [(0.019, -0.16), (0.021, 0.0), (0.019, 0.1)], 12)
    dreh(on, 0xb98d5a, [(0.019, 0.24), (0.021, 0.34), (0.021, 0.43)], 12)
    dreh(on, BLACK, [(0.022, 0.43), (0.02, 0.46)], 12)
    dreh(on, 0x8f969c, [(0.017, 0.1), (0.017, 0.24)], 12)
    for a, r0 in ((-0.5, 0.02), (-1.0, 0.014), (-1.5, 0.011), (-1.95, 0.008), (-2.3, 0.0065), (-2.6, 0.005)):
        on(ALU).tube([(r0 * math.cos(k / 10 * TAU), a, r0 + 0.006 + r0 * math.sin(k / 10 * TAU)) for k in range(11)], 0.0018, seg=4)
        on(0xb3382c).tube([(0.0, a - 0.02, 0.0075), (0.0, a, 0.007), (0.0, a + 0.02, 0.0085)], 0.003, seg=4)
    on(DARK).rbox((0.012, 0.03, 0.05), (0, 0.17, 0.045), 0.004)
    on(DARK).rbox((0.03, 0.05, 0.045), (0, 0.17, 0.085), 0.012)
    dreh(on, 0xc3c9cf, [(0.03, 0.1), (0.033, 0.105), (0.022, 0.112), (0.022, 0.14), (0.033, 0.147), (0.033, 0.152)], 14, c=(0, 0, 0.088))
    on(STEEL).tube([(0.0, 0.17, 0.088), (0.045, 0.17, 0.088), (0.06, 0.17, 0.12), (0.062, 0.17, 0.135)], 0.004, seg=5)
    on(BLACK).ellipsoid((0.074, 0.17, 0.137), (0.016, 0.009, 0.009), 8, 5)
    on(STEEL).tube([(-0.038 * math.cos(math.pi * k / 8), 0.1 - 0.03 * math.sin(math.pi * k / 8), 0.088) for k in range(9)], 0.0022, seg=4)
    return t.skins


def schwimmer():
    """Pose 0,24 m, Wasserlinie im Ursprung, fünffach vergrößert sichtbar bleibt sie auch auf 8 m."""
    t = Teile()
    dreh(t.on, 0xe8452e, [(0.003, 0.0), (0.05, 0.01), (0.046, 0.05), (0.02, 0.085), (0.009, 0.1)], 14)
    dreh(t.on, WHITE, [(0.02, -0.07), (0.044, -0.035), (0.05, 0.01)], 14)
    dreh(t.on, 0xf2d23a, [(0.008, 0.1), (0.008, 0.19), (0.012, 0.195), (0.004, 0.21)], 8)
    dreh(t.on, DARK, [(0.005, -0.14), (0.01, -0.07)], 8)
    return t.skins


def fisch():
    """Fisch 0,45 m, hängt am Maul (Ursprung) nach unten; `stoff` = Schuppenfarbe."""
    t = Teile()
    on = t.on
    n = 14
    st = [(0.0, 0.006, 0.01), (-0.03, 0.022, 0.03), (-0.09, 0.034, 0.055), (-0.18, 0.036, 0.066), (-0.28, 0.024, 0.045), (-0.36, 0.01, 0.018), (-0.385, 0.006, 0.016)]
    rows = [[(w * math.cos(k / n * TAU), y, h * math.sin(k / n * TAU)) for k in range(n + 1)] for y, w, h in st]
    for a, b in zip(rows, rows[1:]):
        for k in range(n):
            mz = (a[k][2] + a[k + 1][2]) / 2
            m = T2 if mz > 0.02 else 0xe9ecec if mz < -0.02 else T
            on(m).face([a[k], a[k + 1], b[k + 1], b[k]], (a[k][0] + a[k + 1][0], 1e-4, (a[k][2] + a[k + 1][2]) * 0.5))
    def flosse(pts, m=T2):
        for s in (-1, 1):
            on(m).face([(s * 0.0015, y, z) for y, z in pts], (s, 0, 0))
    flosse([(-0.375, 0.012), (-0.47, 0.075), (-0.435, 0.0), (-0.47, -0.075), (-0.375, -0.012)])
    flosse([(-0.12, 0.062), (-0.15, 0.1), (-0.25, 0.085), (-0.27, 0.045)])
    flosse([(-0.24, -0.052), (-0.27, -0.085), (-0.31, -0.035)])
    for s in (-1, 1):
        on(T2).face([(s * 0.034, -0.1, -0.01), (s * 0.058, -0.17, -0.035), (s * 0.05, -0.16, 0.0)], (s, 0, 0))
        on(WHITE).ellipsoid((s * 0.022, -0.042, 0.014), (0.006, 0.009, 0.009), 8, 5)
        on(BLACK).ellipsoid((s * 0.0265, -0.042, 0.014), (0.003, 0.005, 0.005), 7, 4)
        on(T2).tube([(s * 0.03, -0.075, 0.035), (s * 0.036, -0.085, 0.0), (s * 0.03, -0.075, -0.035)], 0.0018, seg=3)
    return t.skins


# ---------------------------------------------------------------- Übungsziel der Kampfflieger
def zielscheibe():
    """Scheibe 8 m vor Holzgestell, Mitte 8,5 m hoch, sichtbar nach ±x; Sandsäcke am Fuß."""
    t = Teile()
    on, rng = t.on, random.Random(8)
    R, cy, n = 4.0, 8.5, 40
    ringe = [(4.0, WHITE), (3.2, 0xd8322a), (2.4, WHITE), (1.6, 0xd8322a), (0.8, WHITE), (0.28, 0x1c1c1e)]
    for s in (-1, 1):
        for i, (r, m) in enumerate(ringe):
            r1 = ringe[i + 1][0] if i + 1 < len(ringe) else 0
            for k in range(n):
                a0, a1 = k / n * TAU, (k + 1) / n * TAU
                q = [(s * 0.1, cy + r * math.sin(a0), r * math.cos(a0)), (s * 0.1, cy + r * math.sin(a1), r * math.cos(a1))]
                q += [(s * 0.1, cy + r1 * math.sin(a1), r1 * math.cos(a1)), (s * 0.1, cy + r1 * math.sin(a0), r1 * math.cos(a0))] if r1 else [(s * 0.1, cy, 0)]
                on(m).face(q, (s, 0, 0))
        for k in range(14):  # Einschusslöcher
            a, r = rng.uniform(0, TAU), rng.uniform(0.3, 3.7)
            y, z, w = cy + r * math.sin(a), r * math.cos(a), rng.uniform(0.05, 0.11)
            on(0x2a2320).face([(s * 0.106, y + w * math.sin(q / 7 * TAU), z + w * math.cos(q / 7 * TAU)) for q in range(7)], (s, 0, 0))
        for j in range(-4, 5):  # Brettfugen
            z = j * 0.8
            h = math.sqrt(max(0, R * R - z * z)) - 0.02
            on(0x9c9890).face([(s * 0.104, cy - h, z - 0.012), (s * 0.104, cy - h, z + 0.012), (s * 0.104, cy + h, z + 0.012), (s * 0.104, cy + h, z - 0.012)], (s, 0, 0))
    on(0x8b8f93).tube([(0, cy + 4.03 * math.sin(k / n * TAU), 4.03 * math.cos(k / n * TAU)) for k in range(n + 1)], 0.12, seg=6)
    for s in (-1, 1):  # Gestell
        beam(on(HOLZ2), (0, 0, s * 1.5), (0, 8.2, s * 1.5), 0.3, 0.3, (0, 0, 1))
        for e in (-1, 1):
            beam(on(HOLZ), (e * 2.6, 0, s * 1.5), (e * 0.16, 5.4, s * 1.5), 0.2, 0.2, (0, 0, 1))
            beam(on(HOLZ), (e * 2.6, 0.12, -1.5), (e * 2.6, 0.12, 1.5), 0.2, 0.2)
        beam(on(HOLZ), (-2.6, 0.12, s * 1.5), (2.6, 0.12, s * 1.5), 0.2, 0.2)
    beam(on(HOLZ), (0, 0.6, -1.5), (0, 4.2, 1.5), 0.16, 0.16, (1, 0, 0))
    beam(on(HOLZ), (0, 0.6, 1.5), (0, 4.2, -1.5), 0.16, 0.16, (1, 0, 0))
    for e in (-1, 1):  # Sandsäcke
        for r in range(2):
            for k in range(5 - r):
                z = (k - (4 - r) / 2) * 0.72
                on([0xb09a6c, 0xa48e61, 0xbaa477][(k + r) % 3]).ellipsoid((e * 2.6 + rng.uniform(-0.05, 0.05), 0.34 + r * 0.24, z), (0.24, 0.15, 0.4), 10, 6)
    return t.skins


# ---------------------------------------------------------------- Kopfgeldbüro
def kopfgeldbuero():
    """Ladenfront 3,3 m breit an der Wand der Wache, Ursprung am Boden vor der Wand (Wand bei z = 0): Tür rechts, Tafel links, Vordach, Schild."""
    t = Teile()
    on, rng = t.on, random.Random(5)
    for k in range(11):  # Bretterverkleidung
        x = -1.65 + 0.15 + k * 0.3
        on([HOLZ, HOLZ2, HOLZ3][(k * 2) % 3]).rbox((0.294, 3.15, 0.05), (x, 1.575, 0.0), 0.006)
    for x in (-1.68, 1.68):
        on(HOLZ2).rbox((0.14, 3.2, 0.12), (x, 1.6, 0.03), 0.01)
    on(HOLZ2).rbox((3.5, 0.14, 0.14), (0, 3.2, 0.04), 0.01)
    dx = 0.85  # Tür mit Oberlicht und Beschlag
    for s in (-1, 1):
        on(HOLZ2).rbox((0.12, 2.24, 0.13), (dx + s * 0.57, 1.12, 0.05), 0.01)
    on(HOLZ2).rbox((1.26, 0.13, 0.13), (dx, 2.26, 0.05), 0.01)
    for k in range(5):
        on(0x4a2f1a if k % 2 else 0x412815).rbox((0.196, 2.16, 0.05), (dx - 0.4 + k * 0.2, 1.1, 0.045), 0.006)
    for y in (0.35, 1.15):
        on(BLACK).rbox((0.86, 0.06, 0.014), (dx - 0.05, y, 0.075), 0.003)
        for k in range(4):
            on(STEEL).ellipsoid((dx - 0.4 + k * 0.22, y, 0.084), (0.012, 0.012, 0.006), 6, 4)
    on(0x1a232b).rbox((0.42, 0.42, 0.01), (dx, 1.72, 0.072), 0)
    for k in range(4):
        on(BLACK).tube([(dx - 0.15 + k * 0.1, 1.5, 0.085), (dx - 0.15 + k * 0.1, 1.94, 0.085)], 0.011, seg=6)
    for s in (-1, 1):
        on(BLACK).rbox((0.03, 0.48, 0.03), (dx + s * 0.225, 1.72, 0.08), 0.004)
        on(BLACK).rbox((0.48, 0.03, 0.03), (dx, 1.72 + s * 0.225, 0.08), 0.004)
    on(GOLD).ellipsoid((dx + 0.4, 1.05, 0.1), (0.035, 0.035, 0.035), 10, 7)
    on(GOLD).rbox((0.06, 0.16, 0.01), (dx + 0.4, 1.0, 0.074), 0.004)
    on(0x8f8b82).rbox((1.3, 0.1, 0.42), (dx, 0.05, 0.2), 0.015)
    bx = -0.55  # Rahmen der Tafel; das Blatt zeichnet das Spiel (1,3 x 1,05 bei y = 1,55)
    for s in (-1, 1):
        on(HOLZ3).rbox((0.09, 1.24, 0.08), (bx + s * 0.695, 1.55, 0.05), 0.01)
        on(HOLZ3).rbox((1.48, 0.09, 0.08), (bx, 1.55 + s * 0.57, 0.05), 0.01)
    on(HOLZ).rbox((1.36, 1.1, 0.02), (bx, 1.55, 0.03), 0)
    for s in (-1, 1):  # Reißzwecken
        for e in (-1, 1):
            on(0xc8352a).ellipsoid((bx + s * 0.6, 1.55 + e * 0.47, 0.082), (0.02, 0.02, 0.014), 8, 5)
    for x, y, r in ((-1.44, 1.86, 0.1), (-1.45, 1.4, -0.07), (-1.43, 0.96, 0.05)):  # alte Steckbriefe daneben
        c, s = math.cos(r), math.sin(r)
        P = lambda u, v, o=0.0: (x + u * c - v * s, y + u * s + v * c, 0.034 + o)
        on(0xd9c38f).face([P(-0.11, -0.16), P(0.11, -0.16), P(0.11, 0.16), P(-0.11, 0.16)], (0, 0, 1))
        on(0x8a7a58).face([P(-0.06, -0.05, 0.002), P(0.06, -0.05, 0.002), P(0.06, 0.08, 0.002), P(-0.06, 0.08, 0.002)], (0, 0, 1))
        on(0x3a1d0a).face([P(-0.08, 0.105, 0.002), P(0.08, 0.105, 0.002), P(0.08, 0.13, 0.002), P(-0.08, 0.13, 0.002)], (0, 0, 1))
        on(0x3a1d0a).face([P(-0.05, -0.12, 0.002), P(0.05, -0.12, 0.002), P(0.05, -0.095, 0.002), P(-0.05, -0.095, 0.002)], (0, 0, 1))
    for k in range(14):  # Vordach: Stoffbahnen mit Volant
        x0, x1 = -1.75 + k * 0.25, -1.5 + k * 0.25
        m, m2 = (0x7a1f1a, 0x5d1612) if k % 2 else (0xe2d3ae, 0xbcae8c)
        a, b = (2.62, 0.05), (2.32, 0.95)
        for mm, d, nn in ((m, 0.012, 1), (m2, -0.012, -1)):
            on(mm).face([(x0, a[0] + d, a[1]), (x1, a[0] + d, a[1]), (x1, b[0] + d, b[1]), (x0, b[0] + d, b[1])], (0, nn, 0.3 * nn))
        for mm, d, nn in ((m, 0.957, 1), (m2, 0.943, -1)):
            on(mm).face([(x0, 2.33, d), (x1, 2.33, d), (x1, 2.17, d), ((x0 + x1) / 2, 2.12, d), (x0, 2.17, d)], (0, 0, nn))
    for x in (-1.74, 1.74):
        on(BLACK).tube([(x, 2.6, 0.05), (x, 2.3, 0.95)], 0.016, seg=6)
        on(BLACK).tube([(x, 2.05, 0.05), (x, 2.3, 0.93)], 0.014, seg=6)
    on(0x2a1a0c).rbox((3.0, 0.5, 0.07), (0, 2.92, 0.09), 0.02)  # Schild
    for s in (-1, 1):
        on(0xb98a2c).rbox((2.94, 0.03, 0.02), (0, 2.92 + s * 0.21, 0.125), 0.004)
        on(0xb98a2c).rbox((0.03, 0.44, 0.02), (s * 1.45, 2.92, 0.125), 0.004)
    t.text(0xffcf4a, lambda u, v, o: (u, 2.92 + v, 0.126 + o), 'KOPFGELDBÜRO', 0, 0, 0.32)
    for s in (-1, 1):  # Laternen
        on(BLACK).tube([(s * 1.68, 2.02, 0.08), (s * 1.68, 2.06, 0.26), (s * 1.68, 1.98, 0.3)], 0.014, seg=6)
        dreh(on, BLACK, [(0.09, 1.92), (0.05, 1.97), (0.015, 2.0)], 8, c=(s * 1.68, 0, 0.3))
        dreh(on, 'licht', [(0.055, 1.7), (0.065, 1.92)], 8, c=(s * 1.68, 0, 0.3))
        dreh(on, BLACK, [(0.03, 1.65), (0.075, 1.7)], 8, c=(s * 1.68, 0, 0.3))
        for k in range(4):
            a = k * math.pi / 2 + math.pi / 4
            on(BLACK).tube([(s * 1.68 + 0.062 * math.cos(a), 1.7, 0.3 + 0.062 * math.sin(a)), (s * 1.68 + 0.072 * math.cos(a), 1.92, 0.3 + 0.072 * math.sin(a))], 0.006, seg=4)
    return t.skins


# ---------------------------------------------------------------- Türblatt, Fahrerarm
def tuerblatt():
    """Ladentür 1,2 x 2,4 m, Angel bei x = 0, Mitte der Dicke bei z = 0: Rahmen (`stoff`), Glas, Griffstange, Aufkleber."""
    t = Teile()
    on = t.on
    for x in (0.06, 1.14):
        on(T).rbox((0.12, 2.4, 0.07), (x, 1.2, 0), 0.008)
    for y, h in ((0.14, 0.28), (2.33, 0.14)):
        on(T).rbox((0.98, h, 0.07), (0.6, y, 0), 0.008)
    on(0x5b7686).rbox((0.97, 2.0, 0.016), (0.6, 1.27, 0), 0)
    for s in (-1, 1):
        on(0x86a3b2).face([(0.2, 2.2, s * 0.0095), (0.5, 2.2, s * 0.0095), (0.95, 0.35, s * 0.0095), (0.65, 0.35, s * 0.0095)], (0, 0, s))
        on(ALU).tube([(1.0, 0.85, s * 0.04), (1.0, 0.85, s * 0.09), (1.0, 1.55, s * 0.09), (1.0, 1.55, s * 0.04)], 0.016, seg=8)
        on(ALU).rbox((0.9, 0.2, 0.004), (0.6, 0.14, s * 0.037), 0.002)
        on(0x2f8f4e).rbox((0.24, 0.12, 0.003), (0.36, 1.62, s * 0.0105), 0)
        t.text(WHITE, lambda u, v, o, s=s: (0.36 + s * u, 1.62 + v, s * (0.0125 + o * 0.2)), 'OFFEN', 0, 0, 0.055)
    for y in (0.3, 1.2, 2.1):
        dreh(on, STEEL, [(0.018, y - 0.07), (0.018, y + 0.07)], 8, c=(-0.012, 0, 0))
    on(DARK).rbox((0.34, 0.06, 0.05), (0.28, 2.33, 0.055), 0.01)
    return t.skins


def fahrerarm():
    """Arm aus dem Autofenster, Schulter bei z = -0,1, Faust bei z = 0,62; Ärmel `stoff`, Haut `stoff2` ersetzt das Spiel nicht."""
    t = Teile()
    on, haut, haut2 = t.on, 0xf0c8a0, 0xdcae86
    n = 14
    def rohr(mat, st):
        rows = [[(x + r * math.cos(k / n * TAU), y + r * 0.95 * math.sin(k / n * TAU), z) for k in range(n + 1)] for z, r, x, y in st]
        on(mat).grid(rows, lambda p: (p[0], p[1], 1e-4))
        return rows
    a = rohr(T, [(-0.12, 0.092, 0, 0), (0.0, 0.09, 0, -0.004), (0.12, 0.084, 0, -0.008), (0.2, 0.087, 0, -0.01), (0.27, 0.088, 0, -0.01), (0.285, 0.08, 0, -0.01)])
    on(T2).face(a[-1][:-1], (0, 0, 1))
    on(T2).tube([(0.0885 * math.cos(k / n * TAU), -0.01 + 0.084 * math.sin(k / n * TAU), 0.262) for k in range(n + 1)], 0.004, seg=4)
    rohr(haut, [(0.2, 0.062, 0, -0.01), (0.32, 0.06, 0, -0.01), (0.42, 0.05, 0, -0.01), (0.52, 0.037, 0, -0.008), (0.56, 0.038, 0, -0.006)])
    on(BLACK).tube([(0.043 * math.cos(k / n * TAU), -0.008 + 0.041 * math.sin(k / n * TAU), 0.505) for k in range(n + 1)], 0.008, seg=5)
    on(0xd8dde2).ellipsoid((0, 0.038, 0.505), (0.022, 0.009, 0.022), 12, 6)
    on(haut).ellipsoid((0, -0.005, 0.605), (0.043, 0.05, 0.062), 12, 8)
    for k in range(4):  # Finger um den Griff
        y = 0.028 - k * 0.022
        on(haut).tube([(-0.032, y, 0.6), (-0.04, y, 0.65), (-0.008, y - 0.002, 0.675), (0.028, y - 0.002, 0.655), (0.03, y, 0.628)], 0.0115, seg=6)
    on(haut2).tube([(0.038, 0.03, 0.59), (0.04, 0.042, 0.64), (0.018, 0.045, 0.675)], 0.0125, seg=6)
    return t.skins


MODELS = {
    'Paeckchen': paeckchen, 'Handgranate': handgranate, 'Luftrakete': luftrakete, 'Geldsack': geldsack, 'Schmuckkoffer': schmuckkoffer, 'Handtasche': handtasche,
    'Angelrute': angelrute, 'Schwimmer': schwimmer, 'Fisch': fisch, 'Zielscheibe': zielscheibe, 'Kopfgeldbuero': kopfgeldbuero, 'Tuerblatt': tuerblatt, 'Fahrerarm': fahrerarm,
}


def main():
    sc = scene()
    models = {}
    for name, build in MODELS.items():
        skins = build()
        co = max(abs(c) for s in skins.values() for v in s.verts for c in v)
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': int(min(40000, 32000 / co))}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items() if s.faces})
    path = os.environ.get('ITEMS_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'gameplay', 'items.bin'))
    print('ITEMS', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
