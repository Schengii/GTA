"""Modelliert den Wochenmarkt (Stände je Ware, Dächer, Portal, Uhr, Karre, Imbisswagen) und schreibt src/world/market.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/markt.py
Maße in Metern, Boden bei y = 0, Kundenseite +z. Farben über `d()` dunkel, weil das Spiel Props aufhellt (`PROP_BOOST`).
Dächer: Die farbigen Streifen (`Stand-Dach`, `Stand-Dach-Pult`) färbt die Aufstellung, die hellen gehören zum Stand.
"""
import math
import os
import random
import sys

from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import lathe  # noqa: E402


def d(c, k=0.72):
    return sum(min(255, round(((c >> s) & 255) * k)) << s for s in (16, 8, 0))


WOODS = [d(c) for c in (0xa87a4c, 0x9a6c40, 0xb58858, 0x8c6038)]
BEAM, DARK, IRON, STEEL = d(0x7a5232), d(0x3a3f45), d(0x23262a), d(0xaab0b6)
CREAM, PAPER, CHALK, GREEN = d(0xf2ecdc), d(0xc9a878), d(0x24302a), d(0x2c5a3e)
LEAVES = [d(c) for c in (0x4a7a32, 0x3f6b2c, 0x5a8c3c)]
STRIPES = 13


def slab(on, mat, x0, x1, y0, y1, z0, z1):
    on(mat).rbox((x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), 0.008)


def ball(skin, c, r, nu=5, nv=3):
    skin.ellipsoid(c, r if isinstance(r, tuple) else (r, r, r), nu, nv)


def dome(skin, c, r, nu=5):
    """Oberseite einer Frucht (die untere Hälfte liegt verdeckt)."""
    r = r if isinstance(r, tuple) else (r, r, r)
    rows = [[(c[0] + r[0] * q * math.cos(k / nu * TAU), c[1] + r[1] * h, c[2] + r[2] * q * math.sin(k / nu * TAU)) for k in range(nu + 1)] for q, h in ((0.94, -0.35), (0.86, 0.5), (0.0, 1.0))]
    skin.grid(rows, lambda p: (p[0] - c[0], p[1] - c[1] + r[1] * 0.2, p[2] - c[2]))


# ---------------------------------------------------------------- Dächer

def roof_rows(shed):
    """Umriss des Dachs als (y, z) von hinten nach vorn, dazu die Enden der Volants."""
    return [(2.42, -1.12), (2.68, 1.12)] if shed else [(2.4, -1.1), (2.84, 0.0), (2.4, 1.1)]


def roof(on, mat, under, odd, shed):
    """Tuchbahnen über die Länge, jede zweite; Volants mit runden Zacken an Vorder- und Rückseite, Giebel am Satteldach."""
    rows, w = roof_rows(shed), 3.9 / STRIPES
    for k in range(STRIPES):
        if k % 2 != odd:
            continue
        x0, x1 = -1.95 + k * w, -1.95 + (k + 1) * w
        for (ya, za), (yb, zb) in zip(rows, rows[1:]):
            ny, nz = zb - za, -(yb - ya)
            on(mat).face([(x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)], (0, ny, nz))
            on(under).face([(x0, ya - 0.012, za), (x1, ya - 0.012, za), (x1, yb - 0.012, zb), (x0, yb - 0.012, zb)], (0, -ny, -nz))
        for (y, z), s in ((rows[0], -1), (rows[-1], 1)):
            xm = (x0 + x1) / 2
            q = [(x0, y, z), (x1, y, z), (x1, y - 0.13, z + s * 0.012), (xm + w * 0.3, y - 0.185, z + s * 0.012), (xm, y - 0.205, z + s * 0.012), (xm - w * 0.3, y - 0.185, z + s * 0.012), (x0, y - 0.13, z + s * 0.012)]
            on(mat).face(q, (0, 0, s))
            on(under).face([(a, b, c - s * 0.01) for a, b, c in q], (0, 0, -s))


def stall_roof(shed):
    t = Teile()
    roof(t.on, 0xffffff, 0x8c8c8c, 1, shed)
    if not shed:  # Giebeltuch in Farbe
        for s in (-1, 1):
            t.on(0xe0e0e0).face([(s * 1.95, 2.4, -1.1), (s * 1.95, 2.4, 1.1), (s * 1.95, 2.84, 0)], (s, 0, 0))
            t.on(0x8c8c8c).face([(s * 1.94, 2.4, -1.1), (s * 1.94, 2.4, 1.1), (s * 1.94, 2.84, 0)], (-s, 0, 0))
    return t.skins


# ---------------------------------------------------------------- Gestell

def frame(on, shed, skirt):
    """Pfosten mit Gewichten, Rahmen, Tisch mit Lattenfront, helle Tuchbahnen, Schildbretter, Lichterkette, Kisten unter dem Tisch."""
    roof(on, CREAM, d(0xb8b2a2), 0, shed)
    rows = roof_rows(shed)
    for x in (-1.72, 1.72):
        for z in (-0.74, 0.74):
            top = 2.5 if shed and z > 0 else 2.42
            on(BEAM).rbox((0.07, top, 0.07), (x, top / 2, z), 0.01)
            on(IRON).rbox((0.2, 0.07, 0.2), (x, 0.035, z), 0.01)
        for (ya, za), (yb, zb) in zip(rows, rows[1:]):
            on(BEAM).tube([(x, ya - 0.04, za), (x, yb - 0.04, zb)], 0.022, seg=4, caps=False)
        on(BEAM).tube([(x, 1.95, 0.74), (x * 0.86, 2.36, 0.74)], 0.02, seg=4, caps=False)
    for z in (-0.74, 0.74):
        on(BEAM).rbox((3.44, 0.06, 0.05), (0, 2.42 if z < 0 or not shed else 2.52, z), 0.008)
    # Tisch: Platte aus Bohlen, Lattenfront mit Tuch
    for k in range(4):
        on(WOODS[k]).rbox((3.7, 0.045, 0.4), (0, 0.885, -0.63 + k * 0.42), 0.006)
    for k in range(12):
        on(WOODS[(k * 7) % 4]).rbox((0.27, 0.72, 0.025), (-1.625 + k * 0.2955, 0.46, 0.79), 0.006)
    for s in (-1, 1):
        for k in range(3):
            on(WOODS[(k + s) % 4]).rbox((0.025, 0.2, 1.55), (s * 1.78, 0.2 + k * 0.24, 0), 0.006)
    n = 16  # Tuchbahn vor dem Tisch, unten gebogt
    for k in range(n):
        x0, x1 = -1.82 + k * 3.64 / n, -1.82 + (k + 1) * 3.64 / n
        z0, z1 = 0.84 + 0.018 * (k % 2), 0.84 + 0.018 * ((k + 1) % 2)
        on(skirt).face([(x0, 0.87, z0), (x1, 0.87, z1), (x1, 0.6 - 0.05 * ((k + 1) % 2), z1 + 0.02), (x0, 0.6 - 0.05 * (k % 2), z0 + 0.02)], (0, 0, 1))
    # Schildbretter vorn und hinten (die Schrift setzt das Spiel davor)
    for s in (-1, 1):
        z = s * 1.128
        on(BEAM).rbox((1.74, 0.4, 0.024), (0, 2.15, z), 0.008)
        for x in (-0.7, 0.7):
            on(IRON).tube([(x, 2.33, z), (x, 2.62 if shed and s > 0 else 2.42, z - s * 0.02)], 0.006, seg=3, caps=False)
    pts = [(-1.75 + k * 0.35, 2.37 - 0.05 * math.sin((k % 4) / 4 * math.pi), 1.05) for k in range(11)]
    on(IRON).tube(pts, 0.007, seg=3, caps=False)
    for x in (-1.4, 0, 1.4):
        on(IRON).rbox((0.05, 0.07, 0.05), (x, 2.4, 1.05), 0.004)
    for x, c in ((-1.05, 0), (-0.2, 2), (0.75, 1)):  # Vorratskisten hinter dem Tisch
        on(DARK).rbox((0.62, 0.02, 0.38), (x, 0.3, -0.52), 0.002)
        for k in range(3):
            on(WOODS[c]).rbox((0.66, 0.08, 0.4), (x, 0.06 + k * 0.1, -0.52), 0.004)


def crate(on, p, w, dd, h, tone, slats=2, tilt=0.0):
    """Holzsteige: Boden, Latten rundum, Eckleisten; p = Mitte unten."""
    x, y, z = p
    c, s = math.cos(tilt), math.sin(tilt)
    at = lambda v, n: (y + n * c - v * s, z + n * s + v * c)
    yy, zz = at(0, 0.012)
    on(d(0x6a4a2c)).rbox((w - 0.02, 0.015, dd - 0.02), (x, yy, zz), 0.004, tilt)
    sh = h / slats
    for k in range(slats):
        for e in (-1, 1):
            yy, zz = at(e * dd / 2, (k + 0.5) * sh)
            on(tone).rbox((w, sh * 0.78, 0.014), (x, yy, zz), 0.003, tilt)
            yy, zz = at(0, (k + 0.5) * sh)
            on(tone).rbox((0.014, sh * 0.78, dd), (x + e * w / 2, yy, zz), 0.003, tilt)


def tag(on, x, y, z, w=0.2, h=0.13, tilt=-0.25):
    """Preistafel auf Spieß."""
    on(IRON).tube([(x, y - 0.12, z), (x, y, z)], 0.004, seg=3, caps=False)
    on(CHALK).rbox((w, h, 0.01), (x, y + h / 2, z), 0.003, tilt)
    on(CREAM).rbox((w * 0.72, h * 0.16, 0.004), (x, y + h * 0.72, z + 0.008), 0, tilt)
    on(d(0xf2c21a)).rbox((w * 0.5, h * 0.3, 0.004), (x, y + h * 0.36, z + 0.01), 0, tilt)


def scale_(on, x, z, y=0.91):
    """Marktwaage mit rundem Zifferblatt und Schale."""
    on(d(0xb8302a)).rbox((0.26, 0.1, 0.24), (x, y + 0.05, z), 0.02)
    on(d(0xb8302a)).rbox((0.09, 0.22, 0.07), (x, y + 0.2, z), 0.01)
    on(STEEL).tube([(x, y + 0.4, z - 0.035), (x, y + 0.4, z + 0.035)], 0.13, seg=12)
    on(CREAM).tube([(x, y + 0.4, z + 0.03), (x, y + 0.4, z + 0.041)], 0.11, seg=14)
    on(IRON).tube([(x, y + 0.4, z + 0.044), (x + 0.05, y + 0.47, z + 0.044)], 0.006, seg=3)
    lathe(on(STEEL), [(0.0, 0.52), (0.02, 0.53), (0.16, 0.56), (0.17, 0.6), (0.0, 0.565)], x, z, 10, y)


def bags(on, x, z, y=0.91):
    """Stapel Papiertüten und Geldkassette."""
    for k in range(3):
        on(PAPER).rbox((0.24, 0.02, 0.32), (x + 0.008 * k, y + 0.012 + k * 0.021, z), 0.003)
    on(PAPER).rbox((0.17, 0.26, 0.1), (x, y + 0.2, z - 0.02), 0.006)
    on(d(0x3f6a58)).rbox((0.3, 0.12, 0.22), (x + 0.36, y + 0.06, z), 0.012)
    on(STEEL).tube([(x + 0.28, y + 0.12, z), (x + 0.3, y + 0.16, z), (x + 0.42, y + 0.16, z), (x + 0.44, y + 0.12, z)], 0.008, seg=4)


def board(on, x, z, ry=0.0, tone=0xd9b13a):
    """Klapptafel mit Kreideschrift neben dem Stand."""
    c, s = math.cos(ry), math.sin(ry)
    P = lambda u, y, v: (x + u * c + v * s, y, z - u * s + v * c)
    for e in (1, -1):
        on(CHALK).face([P(-0.27, 0.1, e * 0.2), P(0.27, 0.1, e * 0.2), P(0.27, 0.95, e * 0.02), P(-0.27, 0.95, e * 0.02)], (s * e, 0.2, c * e))
        for u in (-0.27, 0.27):
            on(WOODS[1]).tube([P(u, 0.0, e * 0.22), P(u, 1.0, e * 0.012)], 0.02, seg=4)
        on(WOODS[1]).tube([P(-0.27, 0.95, e * 0.02), P(0.27, 0.95, e * 0.02)], 0.018, seg=4)
        for k, (w, col) in enumerate(((0.32, d(tone)), (0.4, CREAM), (0.26, CREAM), (0.36, CREAM))):
            y = 0.8 - k * 0.15
            v = e * (0.2 - (y - 0.1) / 0.85 * 0.18 + 0.006)
            on(col).face([P(-w / 2, y, v), P(w / 2, y, v), P(w / 2, y + 0.05, v - e * 0.0106), P(-w / 2, y + 0.05, v - e * 0.0106)], (s * e, 0.2, c * e))


# ---------------------------------------------------------------- Ware

TILT, Y0, Z0 = 0.36, 1.16, 0.12  # schräge Auslage: Drehpunkt in der Mitte


def slope(x, v, n):
    c, s = math.cos(TILT), math.sin(TILT)
    return (x, Y0 + n * c - v * s, Z0 + n * s + v * c)


def display(on, goods, seed):
    """Schräge Auslage mit zwei Reihen Steigen; `goods` = je Steige eine Ware (Funktion)."""
    rnd = random.Random(seed)
    _, y, z = slope(0, 0, -0.02)
    on(WOODS[3]).rbox((3.5, 0.03, 1.2), (0, y, z), 0.006, TILT)
    for x in (-1.7, -0.6, 0.6, 1.7):
        for v in (-0.52, 0.5):
            _, y, z = slope(x, v, -0.03)
            on(BEAM).rbox((0.05, y - 0.9, 0.05), (x, (y + 0.9) / 2, z), 0.004)
    w = 0.68
    for i, ware in enumerate(goods):
        row, k = divmod(i, 5)
        x, v = -1.4 + k * 0.7, 0.3 - row * 0.58
        _, y, z = slope(x, v, 0.0)
        crate(on, (x, y, z), w - 0.04, 0.52, 0.12, WOODS[(i * 3) % 4], 1, TILT)
        ware(on, rnd, x, v)
        _, y, z = slope(x, v - 0.24, 0.24)
        tag(on, x + 0.12 * (-1) ** i, y, z)


def heap(col, r, nx=4, nz=3, shape=(1, 1, 1), bed=None, top=True):
    """Schütte: Lage aus Früchten, dazu einige obenauf. `col` = Farben."""
    def put(on, rnd, x, v):
        _, y, z = slope(x, v, 0.05)
        on(bed if bed is not None else d(col[0], 0.45)).rbox((0.6, 0.06, 0.48), (x, y, z), 0.004, TILT)
        for i in range(nx):
            for j in range(nz):
                p = slope(x + (i - (nx - 1) / 2) * 0.58 / nx + rnd.uniform(-0.012, 0.012) + (0.03 if j % 2 else -0.03), v + (j - (nz - 1) / 2) * 0.46 / nz, 0.075 + r * shape[1] * 0.75)
                k = rnd.uniform(0.9, 1.08)
                dome(on(d(rnd.choice(col))), p, tuple(r * k * q for q in shape))
        if top:
            for i in range(nx - 1):
                p = slope(x + (i - (nx - 2) / 2) * 0.5 / nx, v + rnd.uniform(-0.07, 0.07), 0.075 + r * shape[1] * 2.0)
                dome(on(d(rnd.choice(col))), p, tuple(r * q for q in shape))
    return put


def bananas(on, rnd, x, v):
    for j in range(2):
        for i in range(4):
            cx = x - 0.2 + i * 0.115
            pts = [slope(cx + 0.02 * i, v - 0.12 + j * 0.2 + u, 0.07 + 0.06 * math.sin((u + 0.09) / 0.18 * math.pi) + 0.02 * j) for u in (-0.09, -0.03, 0.04, 0.1)]
            on(d(0xf0c832 if (i + j) % 3 else 0xd8c040)).tube(pts, lambda s: 0.008 + 0.017 * math.sin(max(0.06, s) * math.pi) ** 0.5, seg=4, caps=False)


def melons(on, rnd, x, v):
    for i, (u, q) in enumerate(((-0.17, 0.02), (0.15, -0.05))):
        ball(on(d((0x3f7a34, 0x4c8a3c)[i])), slope(x + u, v + q, 0.17), (0.15, 0.14, 0.17), 10, 6)
        for k in range(5):
            a = k / 5 * TAU + 0.3
            c = slope(x + u, v + q, 0.17)
            on(d(0x24522a)).tube([(c[0] + 0.152 * math.cos(a) * math.sin(g), c[1] + 0.142 * math.sin(a) * math.sin(g), c[2] + 0.172 * math.cos(g)) for g in (0.4, 1.0, 1.57, 2.1)], 0.01, seg=3, caps=False)
    c = slope(x + 0.02, v + 0.17, 0.12)
    on(d(0xd8403a)).ellipsoid(c, (0.13, 0.08, 0.05), 8, 4)
    on(d(0x4c8a3c)).ellipsoid((c[0], c[1] - 0.025, c[2] - 0.012), (0.14, 0.07, 0.05), 8, 4)


def carrots(on, rnd, x, v):
    for i in range(7):
        cx = x - 0.25 + i * 0.083
        on(d(rnd.choice((0xe8781e, 0xf08a2a, 0xd96c18)))).tube([slope(cx, v - 0.06, 0.1), slope(cx + 0.01, v + 0.08, 0.1), slope(cx, v + 0.23, 0.085)], lambda s: 0.034 - 0.028 * s, seg=5)
        for q in (-1, 1):
            on(LEAVES[i % 3]).face([slope(cx, v - 0.06, 0.1), slope(cx + q * 0.045, v - 0.17, 0.15), slope(cx + q * 0.015, v - 0.25, 0.12)], (0, 1, 0.3))


def greens(col, n=3):
    """Salat- und Kohlköpfe: Kugel mit abstehenden Blättern."""
    def put(on, rnd, x, v):
        for i in range(n):
            for j in range(2):
                p = slope(x + (i - (n - 1) / 2) * 0.58 / n, v + (j - 0.5) * 0.24, 0.12)
                r = 0.1
                dome(on(d(col[0])), p, (r, r * 0.85, r), 6)
                for k in range(6):
                    a = k / 6 * TAU + rnd.uniform(0, 0.5)
                    u, w = math.cos(a), math.sin(a)
                    b = lambda f, h, s: (p[0] + u * r * f - w * r * s, p[1] + h * r, p[2] + w * r * f + u * r * s)
                    on(d(col[1 + k % 2])).face([b(0.55, -0.4, -0.3), b(1.25, 0.25, -0.5), b(1.35, 0.55, 0), b(1.25, 0.25, 0.5), b(0.55, -0.4, 0.3)], (u, 0.6, w))
    return put


def cucumbers(col, n=6):
    def put(on, rnd, x, v):
        for i in range(n):
            cx = x - 0.25 + i * 0.5 / (n - 1)
            on(d(rnd.choice(col))).tube([slope(cx, v - 0.2, 0.09), slope(cx, v - 0.12, 0.1), slope(cx, v + 0.12, 0.1), slope(cx, v + 0.2, 0.09)], lambda s: 0.018 + 0.022 * math.sin(max(0.05, min(0.95, s)) * math.pi) ** 0.4, seg=5)
    return put


def stall_fruit():
    t = Teile()
    on = t.on
    frame(on, False, d(0x3f7a4a))
    display(on, [heap((0xc8281e, 0xd84a2a), 0.056), heap((0xf0902a, 0xe88020), 0.058), bananas, heap((0x7ab03c, 0x8cbc4a), 0.056), heap((0xf0d028, 0xe8c820), 0.05, 4, 3, (1.25, 0.9, 0.9)),
                 heap((0xc01e30, 0xd02a34), 0.036, 5, 4, top=False), melons, heap((0x5a2a5e, 0x6a3468), 0.04, 5, 4, (1, 0.9, 1.2), top=False), heap((0xe8a03c, 0xe0803c), 0.054), heap((0x6e9a34, 0xa8b83c), 0.05, 4, 3, (0.85, 1, 1.25))], 3)
    scale_(on, 1.45, -0.66)
    bags(on, -1.5, -0.7)
    board(on, 2.12, 0.62, 0.5)
    for k in range(3):  # Netze mit Zwiebeln und Knoblauch am Querholz
        x = -1.2 + k * 0.35
        on(d(0xb84a2a)).tube([(x, 2.38, -0.7), (x, 1.9, -0.7)], 0.008, seg=3, caps=False)
        for q in range(4):
            ball(on(d((0xd8b890, 0xb8683c, 0xe8e0d0)[k])), (x + 0.035 * (-1) ** q, 1.84 + q * 0.09, -0.7), 0.045)
    return t.skins


def stall_veg():
    t = Teile()
    on = t.on
    frame(on, True, d(0xb8482a))
    display(on, [heap((0xc8261c, 0xd83a24), 0.052), cucumbers((0x2f6a2c, 0x3a7a34)), carrots, heap((0xe8b820, 0xc8301e, 0x3f8a34), 0.056, 4, 3, (0.9, 1.05, 1.05)), greens((0x8cb848, 0x6a9c38, 0x7cac40)),
                 cucumbers((0x3e2048, 0x4a2854), 5), greens((0x5a2c58, 0x6e3868, 0x4a6a44), 2), heap((0xa8804c, 0x98703e), 0.05, 5, 3, (1.15, 0.85, 1)), heap((0xc88a3a, 0xb87430), 0.05), greens((0xe8e4d0, 0x5a8c3a, 0x6a9c44), 2)], 5)
    scale_(on, -1.45, -0.66)
    bags(on, 1.0, -0.7)
    board(on, -2.12, 0.62, -0.5, 0x6ab04c)
    crate(on, (1.1, 0.0, 1.12), 0.62, 0.42, 0.3, WOODS[2], 3)  # Kürbisse vor dem Stand
    for u, z, r in ((0.95, 1.05, 0.14), (1.24, 1.16, 0.15), (1.08, 1.2, 0.11)):
        for k in range(6):
            a = k / 6 * TAU
            ball(on(d((0xe07a1e, 0xd06c18)[k % 2])), (u + 0.45 * r * math.cos(a), 0.3 + r * 0.55, z + 0.45 * r * math.sin(a)), (r * 0.62, r * 0.8, r * 0.62), 5, 3)
        on(d(0x5a6a34)).tube([(u, 0.3 + r * 1.2, z), (u + 0.02, 0.3 + r * 1.75, z)], 0.015, seg=4)
    return t.skins


def bloom(on, c, r, col, turn=0, out=(0, 1, 0.5)):
    """Offene Blüte: fünf Blütenblätter als flacher Kelch mit Blick nach `out`, gelbe Mitte."""
    n = Vector(out).normalized()
    u = n.cross(Vector((0.3, 0.2, -1))).normalized()
    w = n.cross(u)
    P = lambda q, a, h: tuple(Vector(c) + (u * math.cos(a) + w * math.sin(a)) * r * q + n * h)
    for q in range(5):
        m = q / 5 * TAU + turn
        on(d(col)).face([P(0, 0, -0.014), P(0.8, m - TAU / 10, 0.012), P(1.15, m, 0.004), P(0.8, m + TAU / 10, 0.012)], out)
    on(d(0xe8c040)).face([P(0.3, q / 4 * TAU, 0.008) for q in range(4)], out)


def bouquet(on, rnd, x, y, z, cols, r=0.15, n=10, tall=0.3, bucket=0x6a8494):
    lathe(on(d(bucket)), [(0.0, 0.01), (0.085, 0.0), (0.12, 0.25), (0.128, 0.255), (0.115, 0.24), (0.0, 0.2)], x, z, 8, y)
    for k in range(9):
        a, q = k / 9 * TAU + rnd.uniform(-0.2, 0.2), rnd.uniform(0.6, 1.0)
        u, w = math.cos(a), math.sin(a)
        p = (x + u * r * 0.45, y + 0.2, z + w * r * 0.45)
        e = (x + u * r * 1.15 * q, y + 0.2 + tall * rnd.uniform(0.55, 0.85), z + w * r * 1.15 * q)
        m = tuple((p[i] + e[i]) / 2 for i in range(3))
        on(LEAVES[k % 3]).face([p, (m[0] - w * 0.045, m[1] + 0.02, m[2] + u * 0.045), e, (m[0] + w * 0.045, m[1] + 0.02, m[2] - u * 0.045)], (u, 0.7, w))
    for k in range(n):
        f = math.sqrt((k + 0.5) / n)
        a = k * 2.399
        c = (x + r * f * math.cos(a), y + 0.2 + tall * (1.12 - 0.35 * f * f), z + r * f * math.sin(a))
        bloom(on, c, 0.058, cols[k % len(cols)], k, (f * math.cos(a), 0.75, f * math.sin(a) + 0.55))


def stall_flowers():
    t = Teile()
    on = t.on
    rnd = random.Random(11)
    frame(on, True, d(0x7a4a86))
    for k, (y, z) in enumerate(((1.02, 0.05), (1.2, -0.38))):  # Stufen
        on(WOODS[k]).rbox((3.4, 0.035, 0.42), (0, y, z), 0.006)
        for x in (-1.6, 0, 1.6):
            on(BEAM).rbox((0.05, y - 0.9, 0.36), (x, (y + 0.89) / 2, z), 0.004)
    sorts = [(0xd83a6a, 0xe86a90), (0xf0c020, 0xe8a818), (0xe8e4e8, 0xf0ece0), (0x9a48c0, 0xb868d8), (0xe87a2a, 0xf09a48), (0xc82030, 0xd8404a), (0xf0b0c4, 0xe890ac)]
    i = 0
    for (y, z, n, x0, dx) in ((0.905, 0.52, 6, -1.5, 0.58), (1.035, 0.05, 6, -1.38, 0.55), (1.215, -0.38, 5, -1.45, 0.62)):
        for k in range(n):
            bouquet(on, rnd, x0 + k * dx, y, z, sorts[(i * 3) % 7], 0.15 + 0.02 * (i % 2), 9, 0.26 + 0.06 * (i % 3), (0x6a8494, 0x5a7a5c, 0xa8a49a)[i % 3])
            i += 1
    for x in (-1.3, 1.3):  # Blumenampeln
        for a in range(3):
            u = a / 3 * TAU
            on(IRON).tube([(x, 2.48, 0.72), (x + 0.13 * math.cos(u), 1.98, 0.72 + 0.13 * math.sin(u))], 0.004, seg=3, caps=False)
        lathe(on(d(0x8a5a34)), [(0.0, 1.84), (0.08, 1.85), (0.15, 1.98), (0.0, 1.98)], x, 0.72, 8)
        for k in range(14):
            a, q = k * 2.399, 0.06 + 0.13 * math.sqrt(k / 14)
            p = (x + q * math.cos(a), 2.0 + 0.05 * (1 - k / 14), 0.72 + q * math.sin(a))
            on(LEAVES[k % 3]).face([p, (p[0] + 0.05 * math.cos(a + 0.7), p[1] - 0.03, p[2] + 0.05 * math.sin(a + 0.7)), (p[0] + 0.1 * math.cos(a), p[1] - 0.12, p[2] + 0.1 * math.sin(a)), (p[0] + 0.05 * math.cos(a - 0.7), p[1] - 0.03, p[2] + 0.05 * math.sin(a - 0.7))], (math.cos(a), 0.8, math.sin(a)))
            if k % 2:
                bloom(on, (p[0], p[1] + 0.03, p[2]), 0.04, (0xd83a6a, 0xe8e4e8)[k % 4 // 2], k)
    on(d(0x4a7a56)).tube([(1.2, 0.95, -0.72), (1.72, 0.95, -0.72)], 0.05, seg=8)  # Papierrolle
    for x, c in ((-0.55, (0xe87a2a, 0xf0c020)), (0.62, (0xd83a6a, 0xe8e4e8))):  # Eimer am Boden vor dem Tuch
        bouquet(on, rnd, x, 0.0, 1.05, c, 0.17, 10, 0.34, 0x4a4f55)
    board(on, 2.12, 0.62, 0.5, 0xe86a90)
    return t.skins


def loaf(on, c, r, tone, cuts=2, along=True):
    """Brotlaib mit hellen Einschnitten."""
    dome(on(d(tone)), (c[0], c[1] - r[1] * 0.3, c[2]), (r[0], r[1] * 1.3, r[2]), 8)
    for k in range(cuts):
        u = (k - (cuts - 1) / 2) * (r[0] if along else r[2]) * 0.6
        q = 1 - (u / (r[0] if along else r[2])) ** 2
        h = r[1] * math.sqrt(q) + 0.004
        a, b = (0.02, r[2] * 0.42) if along else (r[0] * 0.42, 0.02)
        x, z = (c[0] + u, c[2]) if along else (c[0], c[2] + u)
        on(d(0xecd2a0)).face([(x - a, c[1] + h * 0.86, z - b), (x + a, c[1] + h * 0.86, z - b), (x + a + 0.01, c[1] + h, z), (x + a, c[1] + h * 0.86, z + b), (x - a, c[1] + h * 0.86, z + b), (x - a - 0.01, c[1] + h, z)], (0, 1, 0))


def basket(on, x, y, z, w, dd, h, tone=0xb88a50):
    for k in range(3):
        g = 0.02 * k
        on(d(tone if k % 2 == 0 else 0xa07440)).tube([(x + sx * (w / 2 + g), y + h * (k + 0.5) / 3, z + sz * (dd / 2 + g)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))], h / 5.4, seg=5, caps=False)
    on(d(0x8a6236)).rbox((w, 0.02, dd), (x, y + 0.012, z), 0.003)
    on(CREAM).rbox((w * 0.94, 0.02, dd * 0.94), (x, y + h * 0.5, z), 0.003)


def pretzel(on, x, y, z, s=0.1):
    pts = [(0, -0.15), (0.45, 0.35), (0.95, 0.15), (0.85, -0.5), (0.3, -0.75), (0, -0.78), (-0.3, -0.75), (-0.85, -0.5), (-0.95, 0.15), (-0.45, 0.35), (0, -0.15)]
    on(d(0x9a5524)).tube([(x + u * s, y + v * s, z) for u, v in pts], s * 0.16, seg=5, caps=False)


def stall_bread():
    t = Teile()
    on = t.on
    rnd = random.Random(7)
    frame(on, False, d(0xd8c498))
    # Regal an der Rückwand: zwei Böden mit Laiben, Bäckerbrett
    for x in (-1.3, 0, 1.3):
        on(BEAM).rbox((0.05, 1.0, 0.3), (x, 1.4, -0.56), 0.006)
    for y in (1.24, 1.6):
        on(WOODS[2]).rbox((2.7, 0.03, 0.36), (0, y, -0.56), 0.006)
    i = 0
    for y in (1.255, 1.615):
        for k in range(7):
            x = -1.14 + k * 0.38 + (0.06 if k > 3 else -0.06 if k < 3 else 0)
            big = (i * 5) % 3
            tone = (0x9a5e2c, 0xb87838, 0x7a4826, 0xc88a48)[(i * 3) % 4]
            loaf(on, (x, y + 0.075, -0.55), ((0.15, 0.08, 0.13), (0.12, 0.09, 0.12), (0.16, 0.07, 0.11))[big], tone, 3 if big != 1 else 2)
            i += 1
    # Körbe auf dem Tisch: Brötchen, Laugengebäck, Hörnchen, Stangen
    for k, x in enumerate((-1.45, -0.75, -0.05, 0.65)):
        basket(on, x, 0.91, 0.38, 0.52, 0.5, 0.14)
        for q in range(9):
            p = (x - 0.16 + (q % 3) * 0.16 + rnd.uniform(-0.015, 0.015), 1.04 + 0.03 * (q % 2), 0.23 + (q // 3) * 0.15)
            if k == 0:
                loaf(on, p, (0.07, 0.045, 0.055), 0xc88c48, 1)
            elif k == 1:
                loaf(on, p, (0.075, 0.04, 0.045), 0x7a4020, 1)
            elif k == 2:
                on(d(0xc8843c)).tube([(p[0] - 0.065, p[1], p[2] + 0.035), (p[0] - 0.035, p[1] + 0.02, p[2]), (p[0] + 0.035, p[1] + 0.02, p[2]), (p[0] + 0.065, p[1], p[2] + 0.035)], lambda s: 0.012 + 0.026 * math.sin(max(0.02, min(0.98, s)) * math.pi), seg=5)
            else:
                dome(on(d((0xb87434, 0xd8a868)[q % 2])), p, (0.06, 0.04, 0.06), 6)
        tag(on, x + 0.08, 1.12, 0.68)
    basket(on, 1.4, 0.91, 0.3, 0.36, 0.34, 0.3)
    for q in range(7):  # Stangenbrote stehen im Korb
        a = q / 7 * TAU
        x, z = 1.4 + 0.1 * math.cos(a), 0.3 + 0.1 * math.sin(a)
        on(d((0xc88844, 0xb87838)[q % 2])).tube([(x, 0.94, z), (x + 0.03 * math.cos(a), 1.3, z + 0.03 * math.sin(a)), (x + 0.07 * math.cos(a), 1.56, z + 0.07 * math.sin(a))], lambda s: 0.034 - 0.014 * max(0, s - 0.6) / 0.4, seg=6)
    # Kuchen auf Ständern in der zweiten Reihe
    for x, tone, deco in ((-1.1, 0x5a3420, 0xe8dcd0), (-0.3, 0xe8d8a8, 0xc83040), (0.5, 0xd89a4a, 0xf0e8d8)):
        lathe(on(CREAM), [(0.0, 0.91), (0.08, 0.91), (0.02, 0.94), (0.02, 1.0), (0.19, 1.02), (0.19, 1.03), (0.0, 1.03)], x, -0.12, 12)
        lathe(on(d(tone)), [(0.165, 1.03), (0.165, 1.12), (0.155, 1.13), (0.0, 1.13)], x, -0.12, 14)
        for k in range(8):
            a = k / 8 * TAU
            dome(on(d(deco)), (x + 0.12 * math.cos(a), 1.13, -0.12 + 0.12 * math.sin(a)), 0.024, 4)
    on(IRON).tube([(-1.68, 2.08, 0.72), (1.68, 2.08, 0.72)], 0.01, seg=4)
    for k in range(5):  # Brezeln an der Stange
        x = -1.5 + k * 0.17
        on(IRON).tube([(x, 2.08, 0.72), (x, 1.99, 0.72)], 0.004, seg=3, caps=False)
        pretzel(on, x, 1.95, 0.72)
    bags(on, 1.05, -0.2)
    board(on, -2.12, 0.62, -0.5, 0xd8a050)
    return t.skins


# ---------------------------------------------------------------- Ausstattung

def portal():
    """Eingang: zwei Holzpfeiler auf Steinsockeln, Balken mit Schildfeld 7,2 × 1,5 m, Eisenbogen, Laternen, Girlande."""
    t = Teile()
    on = t.on
    STONE = d(0x9b968a)
    for s in (-1, 1):
        x = s * 3.85
        on(STONE).rbox((0.62, 0.5, 0.62), (x, 0.25, 0), 0.03)
        on(d(0x8b867b)).rbox((0.7, 0.07, 0.7), (x, 0.53, 0), 0.015)
        on(BEAM).rbox((0.3, 4.1, 0.3), (x, 2.6, 0), 0.025)
        on(WOODS[0]).rbox((0.4, 0.08, 0.4), (x, 4.68, 0), 0.012)
        on(GREEN).rbox((0.32, 0.3, 0.32), (x, 4.87, 0), 0.02)
        ball(on(d(0xd8a830)), (x, 5.08, 0), 0.09, 10, 6)
        on(BEAM).tube([(x - s * 0.1, 2.1, 0), (x - s * 0.8, 2.98, 0)], 0.055, seg=6)  # Kopfband
        # Laterne am Arm nach vorn
        on(IRON).tube([(x, 2.75, 0.14), (x, 2.92, 0.35), (x, 2.88, 0.5)], 0.016, seg=5)
        lathe(on(IRON), [(0.0, 2.88), (0.12, 2.76), (0.12, 2.74), (0.0, 2.74)], x, 0.5, 6)
        lathe(on(d(0xf8dc90, 0.95)), [(0.06, 2.48), (0.1, 2.74)], x, 0.5, 6)
        lathe(on(IRON), [(0.0, 2.44), (0.07, 2.46), (0.07, 2.49), (0.0, 2.49)], x, 0.5, 6)
        # Kübel mit Buchskugel am Fuß
        on(d(0x7a5a3a)).rbox((0.44, 0.4, 0.44), (x - s * 0.62, 0.2, 0.05), 0.015)
        ball(on(LEAVES[1]), (x - s * 0.62, 0.62, 0.05), 0.27, 10, 6)
    on(BEAM).rbox((7.9, 0.2, 0.22), (0, 3.02, 0), 0.02)
    on(BEAM).rbox((7.9, 0.16, 0.2), (0, 4.56, 0), 0.02)
    for k in range(6):  # Schildfeld aus Brettern
        on(GREEN if k % 2 else d(0x2a5238)).rbox((7.3, 0.23, 0.07), (0, 3.24 + k * 0.236, -0.03), 0.008)
    n = 14  # Eisenbogen mit Ranken
    arc = [(-3.7 + 7.4 * k / n, 4.66 + 0.62 * math.sin(k / n * math.pi), 0) for k in range(n + 1)]
    on(IRON).tube(arc, 0.03, seg=6)
    for k in range(1, n):
        x, y, _ = arc[k]
        on(IRON).tube([(x, 4.62, 0), (x, y, 0)], 0.013, seg=4)
        if k % 2 and 2 < k < n - 2:
            r = 0.09
            on(IRON).tube([(x + 0.26 + r * math.cos(a), 4.85 + r * math.sin(a), 0) for a in [q * TAU / 8 for q in range(9)]], 0.01, seg=4, caps=False)
    ball(on(d(0xd8a830)), (0, 5.36, 0), (0.1, 0.13, 0.1), 8, 5)
    rnd = random.Random(4)
    for k in range(48):  # Girlande am unteren Balken
        x = -3.6 + 7.2 * k / 47
        y = 2.9 - 0.22 * abs(math.sin(k / 47 * math.pi * 4))
        a = rnd.uniform(0, TAU)
        p = (x, y, 0.12)
        on(LEAVES[k % 3]).face([(x - 0.07, y, 0.12), (x + 0.05 * math.sin(a), y + 0.08, 0.16), (x + 0.09, y + 0.02 * math.cos(a), 0.13), (x, y - 0.09, 0.17)], (0, 0.3, 1))
        if k % 5 == 2:
            ball(on(d((0xd83a6a, 0xf0c020, 0xe8e4e8)[k // 5 % 3])), (x, y, 0.19), (0.05, 0.05, 0.03), 6, 2)
    t.text(CREAM, lambda u, y, o: (-u, y, -0.066 - o), 'BIS BALD!', 0.0, 3.83, 0.8, 0.004)
    return t.skins


def clock():
    """Gusseiserne Standuhr mit vier Zifferblättern, 4,1 m."""
    t = Teile()
    on = t.on
    G, GOLD = d(0x2a4a3c), d(0xc89a30)
    lathe(on(G), [(0.3, 0.0), (0.3, 0.12), (0.24, 0.16), (0.22, 0.5), (0.25, 0.56), (0.16, 0.66), (0.1, 0.8), (0.075, 2.3), (0.11, 2.38), (0.08, 2.46), (0.07, 2.9), (0.16, 2.98)], seg=12)
    for y, r in ((0.6, 0.255), (2.4, 0.115), (1.5, 0.092)):
        lathe(on(GOLD), [(r - 0.02, y - 0.03), (r + 0.006, y - 0.015), (r + 0.006, y + 0.015), (r - 0.02, y + 0.03)], seg=12)
    on(G).rbox((0.62, 0.7, 0.62), (0, 3.33, 0), 0.03)
    for k in range(4):  # Zifferblätter
        a = k * math.pi / 2
        c, s = round(math.cos(a)), round(math.sin(a))
        P = lambda u, v, o: (u * c + (0.312 + o) * s, 3.33 + v, -u * s + (0.312 + o) * c)
        out = (s, 0, c)
        circle = lambda r, o, n=18: [P(r * math.cos(q / n * TAU), r * math.sin(q / n * TAU), o) for q in range(n)]
        on(GOLD).face(circle(0.285, 0.002), out)
        on(CREAM).face(circle(0.262, 0.006), out)
        for q in range(12):
            g = q / 12 * TAU
            r0, r1, w = 0.2, 0.245, 0.012 if q % 3 == 0 else 0.006
            on(IRON).face([P(r * math.sin(g) + e * w * math.cos(g), r * math.cos(g) - e * w * math.sin(g), 0.009) for r, e in ((r0, -1), (r0, 1), (r1, 1), (r1, -1))], out)
        for g, l, w in ((math.radians(305), 0.13, 0.013), (math.radians(60), 0.2, 0.009)):  # zehn nach zehn
            on(IRON).face([P(r * math.sin(g) + e * w * math.cos(g), r * math.cos(g) - e * w * math.sin(g), 0.012) for r, e in ((-0.03, -1), (-0.03, 1), (l, 1), (l, -1))], out)
    on(G).rbox((0.74, 0.07, 0.74), (0, 3.71, 0), 0.012)
    hi, tip = [(-0.32, 3.745, -0.32), (0.32, 3.745, -0.32), (0.32, 3.745, 0.32), (-0.32, 3.745, 0.32)], (0, 4.02, 0)
    for k in range(4):
        a, b = hi[k], hi[(k + 1) % 4]
        on(G).face([a, b, tip], ((a[0] + b[0]), 0.4, (a[2] + b[2])))
    ball(on(GOLD), (0, 4.06, 0), 0.05, 8, 5)
    return t.skins


def wheel(on, x, z, r, tone, side):
    """Speichenrad aus Holz mit Eisenreifen, Achse längs x."""
    ring = lambda q, n=16: [(x, r + q * math.sin(k / n * TAU), z + q * math.cos(k / n * TAU)) for k in range(n + 1)]
    on(IRON).tube(ring(r - 0.012), 0.022, seg=5, caps=False)
    on(tone).tube(ring(r - 0.045), 0.026, seg=5, caps=False)
    for k in range(8):
        a = k / 8 * TAU
        on(tone).tube([(x, r, z), (x, r + (r - 0.05) * math.sin(a), z + (r - 0.05) * math.cos(a))], 0.014, seg=4, caps=False)
    on(IRON).tube([(x - 0.06, r, z), (x + 0.06, r, z)], 0.045, seg=8)


def cart():
    """Handkarre mit Kohl, Kürbissen und Milchkanne: Räder an ±x, Deichsel nach -z."""
    t = Teile()
    on = t.on
    R = d(0x9a3a28)
    for s in (-1, 1):
        wheel(on, s * 0.52, 0.12, 0.36, R, s)
        on(BEAM).tube([(s * 0.36, 0.5, 0.75), (s * 0.36, 0.52, -0.6), (s * 0.3, 0.72, -1.3)], 0.03, seg=6)
        on(BEAM).rbox((0.05, 0.5, 0.05), (s * 0.36, 0.25, -0.62), 0.008)
        for k in range(2):
            on(WOODS[k]).rbox((0.03, 0.15, 1.42), (s * 0.44, 0.63 + k * 0.17, 0.08), 0.006)
    on(BEAM).tube([(-0.32, 0.72, -1.28), (0.32, 0.72, -1.28)], 0.022, seg=6)
    on(IRON).tube([(-0.5, 0.36, 0.12), (0.5, 0.36, 0.12)], 0.022, seg=6)
    for k in range(5):
        on(WOODS[k % 4]).rbox((0.168, 0.03, 1.4), (-0.35 + k * 0.175, 0.54, 0.08), 0.004)
    for z in (-0.63, 0.79):
        for k in range(2):
            on(WOODS[2 + k]).rbox((0.88, 0.15, 0.03), (0, 0.63 + k * 0.17, z), 0.006)
    rnd = random.Random(2)
    for i in range(3):
        for j in range(3):  # Kohlköpfe
            p = (-0.27 + i * 0.27, 0.72 + rnd.uniform(0, 0.03), 0.02 + j * 0.27)
            dome(on(d((0x8cb868, 0x7aa858)[(i + j) % 2])), p, (0.13, 0.115, 0.13), 7)
            for k in range(6):
                a = k / 6 * TAU + i
                u, w = math.cos(a), math.sin(a)
                b = lambda f, h, s: (p[0] + 0.13 * (u * f - w * s), p[1] + 0.13 * h, p[2] + 0.13 * (w * f + u * s))
                on(LEAVES[k % 3]).face([b(0.6, -0.4, -0.35), b(1.1, 0.3, -0.5), b(1.2, 0.6, 0), b(1.1, 0.3, 0.5), b(0.6, -0.4, 0.35)], (u, 0.5, w))
    lathe(on(STEEL), [(0.0, 0.56), (0.12, 0.56), (0.12, 0.86), (0.07, 0.95), (0.07, 1.0), (0.09, 1.02), (0.0, 1.05)], -0.24, -0.42, 12)
    on(d(0x9a8458)).ellipsoid((0.18, 0.72, -0.42), (0.2, 0.2, 0.17), 9, 6)  # Kartoffelsack
    on(d(0x7a6640)).tube([(0.18, 0.88, -0.42), (0.18, 0.96, -0.42)], 0.05, seg=6)
    return t.skins


def crates(seed):
    """Stapel aus Obststeigen, oben eine gefüllte."""
    t = Teile()
    on = t.on
    rnd = random.Random(seed)
    top = 0
    for k in range(3 if seed % 2 else 2):
        crate(on, (rnd.uniform(-0.03, 0.03), 0.31 * k, rnd.uniform(-0.03, 0.03)), 0.76, 0.52, 0.29, WOODS[(seed + k) % 4], 3)
        top = 0.31 * k
    col = ((0xc8281e, 0xd84a2a), (0xf0902a, 0xe88020), (0x7ab03c, 0x8cbc4a))[seed % 3]
    on(d(col[0], 0.45)).rbox((0.7, 0.03, 0.46), (0, top + 0.19, 0), 0.004)
    for i in range(6):
        for j in range(4):
            dome(on(d(rnd.choice(col))), (-0.28 + i * 0.112, top + 0.235 + rnd.uniform(0, 0.03), -0.17 + j * 0.113), 0.056)
    if seed % 2 == 0:
        crate(on, (0.62, 0.0, 0.08), 0.42, 0.52, 0.29, WOODS[1], 3)
        for i in range(3):
            on(d(0x9a8458)).ellipsoid((0.62, 0.24 + i * 0.05, -0.08 + i * 0.13), (0.17, 0.1, 0.12), 7, 4)
    return t.skins


def high_table():
    """Stehtisch auf einem Fass mit Schirm (Farbe der Aufstellung nicht nötig: creme und grün)."""
    t = Teile()
    on = t.on
    lathe(on(WOODS[1]), [(0.0, 0.0), (0.24, 0.0), (0.3, 0.3), (0.31, 0.45), (0.3, 0.6), (0.25, 0.9), (0.0, 0.9)], seg=14)
    for y, r in ((0.12, 0.27), (0.32, 0.31), (0.58, 0.31), (0.78, 0.28)):
        lathe(on(IRON), [(r, y - 0.02), (r + 0.004, y + 0.02)], seg=14)
    lathe(on(WOODS[2]), [(0.0, 1.06), (0.42, 1.06), (0.44, 1.045), (0.42, 1.03), (0.0, 1.03)], seg=18)
    on(WOODS[3]).rbox((0.3, 0.13, 0.3), (0, 0.965, 0), 0.01)
    on(d(0xe0d8c8)).tube([(0, 1.0, 0), (0, 2.5, 0)], 0.024, seg=7)
    n, R = 8, 1.15
    for k in range(n):
        a0, a1 = k / n * TAU, (k + 1) / n * TAU
        am, c = (a0 + a1) / 2, GREEN if k % 2 else CREAM
        P = lambda r, y, a: (r * math.cos(a), y, r * math.sin(a))
        out = (math.cos(am) * 0.4, 1, math.sin(am) * 0.4)
        on(c).face([(0, 2.5, 0), P(0.6, 2.36, a0), P(0.6, 2.36, a1)], out)
        on(c).face([P(0.6, 2.36, a0), P(R, 2.12, a0), P(R, 2.12, a1), P(0.6, 2.36, a1)], out)
        on(c).face([P(R, 2.12, a0), P(R, 1.98, a0), P(R, 1.98, a1), P(R, 2.12, a1)], (math.cos(am), 0, math.sin(am)))
        on(d(0x8a8474)).face([(0, 2.485, 0), P(0.6, 2.345, a0), P(R, 2.105, a0), P(R, 2.105, a1), P(0.6, 2.345, a1)], (0, -1, 0))
        on(BEAM).tube([(0, 2.46, 0), P(R, 2.1, a0)], 0.008, seg=3, caps=False)
    for x, z, c in ((0.18, 0.1, 0xe8e4dc), (-0.12, 0.2, 0xe8e4dc)):
        lathe(on(d(c)), [(0.0, 1.065), (0.035, 1.065), (0.045, 1.15), (0.035, 1.15), (0.0, 1.13)], x, z, 8)
    on(CREAM).rbox((0.2, 0.012, 0.12), (-0.08, 1.07, -0.18), 0.003)
    on(d(0xb86a34)).tube([(-0.17, 1.095, -0.18), (0.01, 1.095, -0.18)], 0.018, seg=6)
    return t.skins


def snack_wagon():
    """Imbissanhänger 4,2 × 2,1 m: gerundeter Kasten, Verkaufsklappe nach +z offen, Theke, Grill, Räder, Deichsel, Dachwurst."""
    t = Teile()
    on = t.on
    RED, WHITE = d(0xb83028), d(0xefe8da)
    y0, y1, L, W = 0.45, 2.55, 2.1, 1.0
    # Kasten: Boden, Rückwand, Stirnwände, Front mit Öffnung x -1,6..1,2 / y 1,25..2,15
    prof = [(y0, W), (y1 - 0.2, W), (y1 - 0.06, W - 0.06), (y1, W - 0.22)]
    for s in (-1, 1):  # Stirnwände
        side = [(s * L, y, z) for y, z in prof] + [(s * L, y, -z) for y, z in prof[::-1]]
        on(WHITE).face(side, (s, 0, 0))
        on(RED).face([(s * (L + 0.006), 0.45, W), (s * (L + 0.006), 1.15, W), (s * (L + 0.006), 1.15, -W), (s * (L + 0.006), 0.45, -W)], (s, 0, 0))
    q = lambda mat, x0, x1, a, b, z, o: on(mat).face([(x0, a, z), (x1, a, z), (x1, b, z), (x0, b, z)], (0, 0, o))
    q(WHITE, -L, L, y0, y1 - 0.2, -W, -1)
    q(RED, -L, L, 0.45, 1.15, -W - 0.006, -1)
    q(RED, -L, L, y0, 1.2, W, 1)
    q(WHITE, -L, -1.6, 1.2, y1 - 0.2, W, 1)
    q(WHITE, 1.2, L, 1.2, y1 - 0.2, W, 1)
    q(WHITE, -1.6, 1.2, 2.15, y1 - 0.2, W, 1)
    for s in (-1, 1):
        for (ya, za), (yb, zb) in zip(prof[1:], prof[2:]):
            on(WHITE).face([(-L, ya, s * za), (L, ya, s * za), (L, yb, s * zb), (-L, yb, s * zb)], (0, 0.5, s))
    on(WHITE).face([(-L, y1, -W + 0.22), (L, y1, -W + 0.22), (L, y1, W - 0.22), (-L, y1, W - 0.22)], (0, 1, 0))
    on(DARK).face([(-L, y0, -W), (L, y0, -W), (L, y0, W), (-L, y0, W)], (0, -1, 0))
    # Innenraum: Rückwand mit Kacheln, Tafel, Dunstabzug, Theke, Grillwürste
    q(d(0xc8d0d4), -1.95, 1.95, 1.0, 2.3, -0.92, 1)
    for s in (-1.95, 1.6):
        on(d(0xaab4b8)).face([(s, 1.0, -0.92), (s, 2.3, -0.92), (s, 2.3, W), (s, 1.0, W)], (-1 if s > 0 else 1, 0, 0))
    on(d(0x9aa4a8)).face([(-1.95, 2.3, -0.92), (1.6, 2.3, -0.92), (1.6, 2.3, W), (-1.95, 2.3, W)], (0, -1, 0))
    on(d(0x8a9296)).face([(-1.95, 1.0, -0.92), (1.6, 1.0, -0.92), (1.6, 1.0, W), (-1.95, 1.0, W)], (0, 1, 0))
    on(CHALK).rbox((1.3, 0.55, 0.03), (-0.9, 1.92, -0.89), 0.008)
    for k in range(4):
        on(CREAM).rbox((0.7 - 0.12 * (k % 2), 0.035, 0.01), (-1.12, 2.1 - k * 0.115, -0.87), 0)
        on(d(0xf2c21a)).rbox((0.16, 0.035, 0.01), (-0.42, 2.1 - k * 0.115, -0.87), 0)
    on(STEEL).rbox((1.0, 0.3, 0.6), (0.6, 2.05, -0.6), 0.02)
    on(STEEL).rbox((2.8, 0.05, 0.5), (-0.2, 1.22, 0.95), 0.012)  # Theke nach draußen
    on(STEEL).rbox((1.0, 0.26, 0.55), (0.55, 1.13, 0.4), 0.012)
    on(IRON).rbox((0.92, 0.02, 0.48), (0.55, 1.27, 0.4), 0.004)
    for k in range(7):
        on(d((0xa8502a, 0x8a3c20)[k % 2])).tube([(0.2 + k * 0.115, 1.3, 0.24), (0.21 + k * 0.115, 1.305, 0.4), (0.2 + k * 0.115, 1.3, 0.55)], 0.024, seg=6)
    for k, c in enumerate((0xc8281e, 0xf0c020, 0xe8e4dc)):  # Soßenflaschen
        lathe(on(d(c)), [(0.0, 1.245), (0.035, 1.245), (0.035, 1.38), (0.01, 1.42), (0.0, 1.46)], -1.35 + k * 0.1, 1.02, 7)
    on(CREAM).rbox((0.22, 0.09, 0.16), (-0.85, 1.29, 1.0), 0.008)
    # Klappe mit Streifen und Stützen
    for k in range(10):
        x0, x1 = -1.6 + k * 0.28, -1.32 + k * 0.28
        on(RED if k % 2 else WHITE).face([(x0, 2.2, W), (x1, 2.2, W), (x1, 2.42, W + 0.95), (x0, 2.42, W + 0.95)], (0, 1, -0.2))
        on(d(0xc0b8a8)).face([(x0, 2.18, W), (x1, 2.18, W), (x1, 2.4, W + 0.95), (x0, 2.4, W + 0.95)], (0, -1, 0.2))
        on(RED if k % 2 else WHITE).face([(x0, 2.42, W + 0.95), (x1, 2.42, W + 0.95), (x1, 2.3, W + 0.96), ((x0 + x1) / 2, 2.25, W + 0.96), (x0, 2.3, W + 0.96)], (0, 0, 1))
    for x in (-1.55, 1.15):
        on(STEEL).tube([(x, 1.5, W), (x, 2.38, W + 0.8)], 0.014, seg=5)
    # Rahmen, Räder, Deichsel, Stützen, Trittstufe, Gasflasche
    for s in (-1, 1):
        for z in (0.0,):
            on(IRON).tube([(z, 0.31, s * 0.86), (z, 0.31, s * 1.02)], 0.31, seg=16)
            on(STEEL).tube([(z, 0.31, s * 1.02), (z, 0.31, s * 1.035)], 0.17, seg=12)
        fender = [(0.4 * math.cos(a), 0.34 + 0.4 * math.sin(a), s * 1.0) for a in [q * math.pi / 8 for q in range(9)]]
        on(d(0x8a241e)).tube(fender, 0.035, seg=4, squash=(3.0, 0.6))
        for x in (-1.85, 1.85):
            on(STEEL).rbox((0.06, 0.45, 0.06), (x, 0.225, s * 0.85), 0.006)
            on(STEEL).rbox((0.16, 0.02, 0.16), (x, 0.012, s * 0.85), 0.004)
        on(DARK).tube([(L, 0.42, s * 0.6), (L + 0.95, 0.42, 0)], 0.035, seg=5)
    on(STEEL).tube([(L + 0.9, 0.42, 0), (L + 1.12, 0.42, 0)], 0.045, seg=7)
    on(STEEL).tube([(L + 0.7, 0.0, 0), (L + 0.7, 0.62, 0)], 0.03, seg=6)
    lathe(on(d(0x3a7a4a)), [(0.0, 0.46), (0.13, 0.46), (0.14, 0.9), (0.08, 0.98), (0.0, 0.99)], L + 0.24, 0.0, 10)
    on(DARK).rbox((0.7, 0.04, 0.35), (-1.0, 0.22, -W - 0.22), 0.006)
    q(d(0xd8d0c0), -1.35, -0.65, 0.5, 2.3, -W - 0.012, -1)  # Tür hinten
    on(IRON).rbox((0.12, 0.03, 0.04), (-0.75, 1.35, -W - 0.03), 0.004)
    # Wurst im Brötchen auf dem Dach
    ball(on(d(0xd89a4c)), (-0.2, 2.78, 0.12), (0.85, 0.2, 0.2), 12, 6)
    ball(on(d(0xd89a4c)), (-0.2, 2.78, -0.2), (0.85, 0.2, 0.2), 12, 6)
    on(d(0x9a3c22)).tube([(-1.2, 2.9, -0.04), (-0.9, 2.95, -0.04), (0.5, 2.95, -0.04), (0.8, 2.9, -0.04)], lambda s: 0.14 if 0.02 < s < 0.98 else 0.09, seg=9)
    on(d(0xf0c020)).tube([(-1.0 + k * 0.16, 3.09, -0.04 + 0.07 * (-1) ** k) for k in range(11)], 0.022, seg=4)
    t.text(CREAM, lambda u, y, o: (u, y, W + o), 'IMBISS', -0.2, 0.82, 0.42, 0.006)
    return t.skins


MODELS = {
    'Stand-Obst': stall_fruit, 'Stand-Gemuese': stall_veg, 'Stand-Blumen': stall_flowers, 'Stand-Brot': stall_bread,
    'Stand-Dach': lambda: stall_roof(False), 'Stand-Dach-Pult': lambda: stall_roof(True),
    'Marktportal': portal, 'Standuhr': clock, 'Marktkarre': cart, 'Steigen-1': lambda: crates(1), 'Steigen-2': lambda: crates(2), 'Fasstisch': high_table, 'Imbisswagen': snack_wagon,
}


def write(models, target, env, word):
    """Baut alle Modelle, schreibt die Datei und gibt Dreiecke und Maße aus (auch für `gehweg.py`)."""
    sc = scene()
    built = {}
    for name, build in models.items():
        built[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 5000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in build().items()})
    path = os.environ.get(env) or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', target))
    print(word, export(built, path))
    for n, (_, objs) in built.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    write(MODELS, 'market.bin', 'MARKT_OUT', 'MARKT')
