"""Modelliert Straßenmöbel, Laternen und Ampeln und schreibt src/world/street.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/moebel.py
Maße in Metern, Boden bei y = 0, Vorderseite (zur Straße) +z, Länge entlang x. Die Farben der Möbel hellt das Spiel auf
(`PROP_BOOST`), sie sind deshalb dunkel gewählt; Laternen und Ampeln (`Laterne…`, `Ampel…`) bleiben unverändert.
Maße je Modell stehen auch in `world/propDims.ts` (`STREET`).
"""
import math
import os
import random
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, lerp, make, prism, scene  # noqa: E402
from karosserie import Teile  # noqa: E402

IRON, STEEL, DARK, BLACK, WHITE = 0x24272b, 0x7c8288, 0x3a3f45, 0x141517, 0xa8a8a4
POSTER = 0x6b5f4d  # Kennfarbe des Plakatbands (`POSTER_BAND` in render/materials.ts), sonst nirgends verwenden


def lathe(skin, pts, x=0.0, z=0.0, seg=16, y0=0.0):
    """Drehkörper um die Hochachse aus (Radius, Höhe)."""
    rows = [[(x + r * math.cos(k / seg * TAU), y0 + y, z + r * math.sin(k / seg * TAU)) for k in range(seg + 1)] for r, y in pts]
    for (r0, ya), (r1, yb), a, b in zip(pts, pts[1:], rows, rows[1:]):
        dr, dy = r1 - r0, yb - ya
        for k in range(1, seg + 1):
            w = (k - 0.5) / seg * TAU
            skin.face([a[k - 1], a[k], b[k], b[k - 1]], (math.cos(w) * dy, -dr, math.sin(w) * dy))


def flat(skin, pts, z, front=True):
    """Fläche aus (x, y) mit Blick nach vorn oder hinten."""
    skin.face([(x, y, z) for x, y in pts], (0, 0, 1 if front else -1))


def disc(skin, c, r, z, front=True, seg=20):
    flat(skin, [(c[0] + r * math.cos(k / seg * TAU), c[1] + r * math.sin(k / seg * TAU)) for k in range(seg)], z, front)


def bolts(on, r, n, y, size=0.014, x=0.0, z=0.0, turn=0.0):
    for k in range(n):
        a = k / n * TAU + turn
        on(STEEL).tube([(x + r * math.cos(a), y, z + r * math.sin(a)), (x + r * math.cos(a), y + size, z + r * math.sin(a))], size, seg=6)


def bench():
    """Parkbank: gusseiserne Wangen mit Armlehne, geschwungene Lattung aus einzelnen Hölzern. Lehne nach -z."""
    t = Teile()
    on = t.on
    for x in (-0.76, 0.76):
        tube = lambda pts, r=0.02: on(IRON).tube([(x, y, z) for z, y in pts], r, seg=6, squash=(1.5, 1.0))
        tube([(0.27, 0.0), (0.235, 0.1), (0.2, 0.24), (0.235, 0.4)])
        tube([(-0.32, 0.0), (-0.26, 0.12), (-0.19, 0.3), (-0.2, 0.42), (-0.27, 0.66), (-0.33, 0.92)])
        tube([(0.235, 0.4), (0.05, 0.385), (-0.2, 0.4)])
        tube([(0.235, 0.4), (0.27, 0.54), (0.2, 0.635), (0.0, 0.64), (-0.255, 0.62)], 0.017)
        tube([(0.2, 0.24), (0.02, 0.19), (-0.19, 0.3)], 0.013)
        for z in (0.27, -0.32):
            on(IRON).rbox((0.09, 0.02, 0.08), (x, 0.01, z), 0.006)
    on(IRON).tube([(-0.76, 0.24, 0.0), (0.76, 0.24, 0.0)], 0.012, seg=6)
    rnd = random.Random(2)
    woods = (0x7a5a3a, 0x725234, 0x826242, 0x6c4e32)
    for k in range(5):
        z = 0.215 - k * 0.095
        on(woods[rnd.randrange(4)]).rbox((1.86, 0.034, 0.078), (0, 0.432 - 0.012 * math.sin(k / 4 * math.pi), z), 0.008)
    for k in range(4):
        y = 0.54 + k * 0.112
        on(woods[rnd.randrange(4)]).rbox((1.86, 0.086, 0.03), (0, y, -0.208 - k * 0.032), 0.008, -0.25)
    for x in (-0.76, 0.76):
        for k in range(4):
            on(STEEL).ellipsoid((x, 0.54 + k * 0.112, -0.19 - k * 0.032), (0.011, 0.011, 0.006), 6, 3)
    return t.skins


def bin_():
    """Abfallbehälter am Pfosten: Lamellenmantel, Einwurfring, Haube auf Streben, Aschenteller."""
    t = Teile()
    on = t.on
    body = 0xb8541a
    lathe(on(0x4a4f55), [(0.09, 0.0), (0.09, 0.015), (0.045, 0.03), (0.045, 0.3)], seg=12)
    bolts(on, 0.068, 4, 0.015, 0.01)
    lathe(on(0x8f4014), [(0.0, 0.27), (0.2, 0.27), (0.235, 0.32), (0.245, 0.86)], seg=20)
    for k in range(20):
        a = k / 20 * TAU
        c, s = math.cos(a), math.sin(a)
        p = lambda r, y, w: (r * c - w * s, y, r * s + w * c)
        on(body).face([p(0.248, 0.33, -0.028), p(0.248, 0.33, 0.028), p(0.262, 0.86, 0.03), p(0.262, 0.86, -0.03)], (c, 0, s))
        for w in (-0.028, 0.028):
            on(body).face([p(0.248, 0.33, w), p(0.232, 0.33, w), p(0.24, 0.86, w * 1.07), p(0.262, 0.86, w * 1.07)], (-s * w, 0, c * w))
    lathe(on(IRON), [(0.246, 0.3), (0.262, 0.31), (0.262, 0.345), (0.246, 0.355)], seg=20)
    lathe(on(IRON), [(0.25, 0.85), (0.28, 0.86), (0.28, 0.91), (0.2, 0.915), (0.19, 0.86), (0.0, 0.84)], seg=20)
    for k in range(3):
        a = k / 3 * TAU + 0.5
        on(STEEL).tube([(0.24 * math.cos(a), 0.9, 0.24 * math.sin(a)), (0.22 * math.cos(a), 1.02, 0.22 * math.sin(a))], 0.01, seg=5)
    lathe(on(body), [(0.0, 1.005), (0.27, 1.0), (0.28, 1.015), (0.24, 1.05), (0.13, 1.085), (0.0, 1.095)], seg=20)
    on(STEEL).rbox((0.1, 0.03, 0.05), (0.0, 0.925, 0.285), 0.01)
    t.panel(WHITE, lambda u, y, o: (math.sin(u / 0.262) * (0.264 + o), y, math.cos(u / 0.262) * (0.264 + o)), 0.0, 0.62, 0.2, 0.15, 0.02, 0.004)
    t.text(0x1d5a2c, lambda u, y, o: (math.sin(u / 0.262) * (0.266 + o), y, math.cos(u / 0.262) * (0.266 + o)), 'BITTE', 0.0, 0.64, 0.06, 0.006)
    return t.skins


def mailbox():
    """Briefkasten: gelber Kasten mit gewölbtem Dach, Einwurfklappe, Leerungsschild und Posthorn."""
    t = Teile()
    on = t.on
    Y = 0xd8ac00
    on(DARK).rbox((0.26, 0.02, 0.22), (0, 0.01, 0), 0.006)
    on(DARK).rbox((0.12, 0.55, 0.09), (0, 0.28, -0.02), 0.012)
    arch = [(-0.28, 0.52), (0.28, 0.52), (0.28, 1.08)] + [(0.28 * math.cos(k / 8 * math.pi), 1.08 + 0.11 * math.sin(k / 8 * math.pi)) for k in range(1, 8)] + [(-0.28, 1.08)]
    prism(on(Y), [(x, y, -0.19) for x, y in arch], [(x, y, 0.19) for x, y in arch])
    rim = arch[2:] + arch[2:3]
    on(Y).tube([(x, y, 0.19) for x, y in arch + arch[:1]], 0.014, seg=5, caps=False)
    on(IRON).tube([(x * 1.02, y + 0.004, 0.0) for x, y in rim[:-1]], 0.01, seg=4)
    on(BLACK).rbox((0.4, 0.05, 0.02), (0, 0.99, 0.192), 0.012)
    on(Y).rbox((0.42, 0.035, 0.075), (0, 1.035, 0.215), 0.012, 0.35)
    on(WHITE).rbox((0.25, 0.17, 0.008), (0, 0.67, 0.195), 0.006)
    for k in range(4):
        on(DARK).rbox((0.2 - 0.04 * (k % 2), 0.01, 0.003), (0, 0.725 - k * 0.035, 0.2), 0.001)
    horn = [(0.075 * math.cos(math.radians(a)) + 0.06, 0.86 + 0.045 * math.sin(math.radians(a)), 0.196) for a in range(200, 520, 32)]
    on(BLACK).tube(horn + [(0.21, 0.905, 0.196)], lambda s: lerp(0.006, 0.016, s ** 3), seg=5)
    on(BLACK).ellipsoid((0.21, 0.62, 0.192), (0.012, 0.012, 0.006), 8, 3)
    t.text(BLACK, lambda u, y, o: (u, y, 0.19 + o), 'POST', -0.15, 0.86, 0.07, 0.004)
    return t.skins


def hydrant():
    """Überflurhydrant: Flansche mit Schrauben, Säule, Kappe mit Vierkant, drei Anschlüsse mit Deckeln und Kette."""
    t = Teile()
    on = t.on
    R, D = 0xb0241a, 0x861a12
    lathe(on(D), [(0.19, 0.0), (0.19, 0.035), (0.125, 0.045), (0.125, 0.06)], seg=16)
    bolts(on, 0.16, 8, 0.035)
    lathe(on(R), [(0.125, 0.06), (0.115, 0.1), (0.108, 0.42), (0.12, 0.46), (0.15, 0.475), (0.15, 0.51), (0.13, 0.52)], seg=16)
    lathe(on(R), [(0.15, 0.51), (0.128, 0.54), (0.118, 0.6), (0.085, 0.665), (0.035, 0.695), (0.0, 0.7)], seg=16)
    bolts(on, 0.137, 8, 0.51, 0.011, turn=0.2)
    for k in range(6):
        a = k / 6 * TAU
        on(D).tube([(0.124 * math.cos(a), 0.55, 0.124 * math.sin(a)), (0.09 * math.cos(a), 0.665, 0.09 * math.sin(a))], 0.009, seg=4)
    on(D).rbox((0.045, 0.06, 0.045), (0, 0.72, 0), 0.008)
    for d, r, y in (((1, 0), 0.05, 0.38), ((-1, 0), 0.05, 0.38), ((0, 1), 0.066, 0.33)):
        p = lambda o: (d[0] * o, y, d[1] * o)
        on(R).tube([p(0.08), p(0.15)], r * 0.9, seg=12)
        on(STEEL).tube([p(0.15), p(0.19)], r * 1.14, seg=8)
        on(DARK).tube([p(0.19), p(0.21)], r * 0.36, seg=5)
    on(STEEL).tube([(0.03, 0.29, 0.175), (0.07, 0.22, 0.15), (0.1, 0.27, 0.06)], 0.006, seg=4)
    return t.skins


def advert():
    """Litfaßsäule: Sockel, Säule mit Plakatband (0,9 bis 2,1 m; die Plakate malt der Shader, `POSTER`), Gesims mit Zahnfries, Kuppel mit Knauf."""
    t = Teile()
    on = t.on
    G, C = 0x2f5a3a, 0xc4bea8
    lathe(on(0x4a4d50), [(0.6, 0.0), (0.6, 0.12), (0.56, 0.16), (0.56, 0.26), (0.52, 0.3), (0.5, 0.34)], seg=28)
    lathe(on(C), [(0.5, 0.34), (0.5, 0.84), (0.525, 0.86), (0.525, 0.88), (0.5, 0.9)], seg=28)
    lathe(on(POSTER), [(0.5, 0.9), (0.5, 2.1)], seg=28)
    lathe(on(C), [(0.5, 2.1), (0.525, 2.12), (0.525, 2.14), (0.5, 2.16), (0.5, 2.44)], seg=28)
    lathe(on(G), [(0.5, 2.38), (0.55, 2.42), (0.55, 2.5), (0.63, 2.56), (0.63, 2.62), (0.56, 2.65), (0.52, 2.74), (0.4, 2.86), (0.22, 2.95), (0.07, 2.99), (0.05, 3.04)], seg=28)
    for k in range(28):
        a = k / 28 * TAU
        on(G).rbox((0.035, 0.05, 0.035), (0.575 * math.cos(a), 2.525, 0.575 * math.sin(a)), 0.004)
    on(G).ellipsoid((0, 3.08, 0), (0.065, 0.07, 0.065), 10, 6)
    for k in range(7):
        a = k / 7 * TAU
        on(G).tube([(0.5 * math.cos(a), 2.77, 0.5 * math.sin(a)), (0.38 * math.cos(a), 2.885, 0.38 * math.sin(a)), (0.2 * math.cos(a), 2.965, 0.2 * math.sin(a))], 0.012, seg=4)
    return t.skins


def cabinet():
    """Verteilerkasten: Betonsockel, zwei Türen mit Lüftungsschlitzen, Griffmulde, überstehendes Dach, Warnzeichen."""
    t = Teile()
    on = t.on
    G = 0x868b8e
    on(0x6a6862).rbox((0.92, 0.14, 0.4), (0, 0.07, 0), 0.015)
    on(G).rbox((0.9, 1.0, 0.38), (0, 0.64, 0), 0.02)
    on(0x6c7174).rbox((0.98, 0.05, 0.46), (0, 1.16, 0), 0.018)
    on(0x6c7174).rbox((0.8, 0.03, 0.3), (0, 1.195, 0), 0.012)
    front = lambda u, y, o: (u, y, 0.19 + o)
    for x in (-0.222, 0.222):
        t.panel(G, front, x, 0.64, 0.42, 0.92, 0.02, 0.012, 0x4a4e52, 0.006)
        for y0 in (0.27, 0.95):
            for k in range(5):
                on(0x3c4043).rbox((0.24, 0.012, 0.012), (x, y0 + k * 0.026, 0.204), 0.003)
        for y in (0.3, 0.98):
            on(STEEL).tube([(x * 1.93, y - 0.03, 0.2), (x * 1.93, y + 0.03, 0.2)], 0.01, seg=6)
    on(BLACK).rbox((0.03, 0.13, 0.012), (0.05, 0.66, 0.206), 0.006)
    on(STEEL).rbox((0.016, 0.09, 0.014), (0.05, 0.665, 0.216), 0.005)
    tri = [(-0.3, 0.66), (-0.14, 0.66), (-0.22, 0.8)]
    flat(on(0xc49a00), tri, 0.206)
    flat(on(BLACK), [(-0.215, 0.775), (-0.245, 0.715), (-0.222, 0.72), (-0.232, 0.675), (-0.195, 0.735), (-0.218, 0.73)], 0.208)
    flat(on(WHITE), [(0.16, 0.7), (0.34, 0.7), (0.34, 0.82), (0.16, 0.82)], 0.2055)
    return t.skins


def meter():
    """Parkscheinautomat: Mast, gerundetes Gehäuse, Anzeige, Tasten, Ausgabeschacht, Solarfläche und P-Schild."""
    t = Teile()
    on = t.on
    B, P = 0x244f86, 0x1d4c9a
    lathe(on(DARK), [(0.11, 0.0), (0.11, 0.015), (0.055, 0.03), (0.055, 0.6)], seg=12)
    bolts(on, 0.085, 4, 0.015, 0.01, turn=0.78)
    on(B).rbox((0.33, 0.86, 0.24), (0, 0.98, 0), 0.045)
    on(0x5c6268).rbox((0.27, 0.72, 0.02), (0, 0.99, 0.118), 0.02)
    on(BLACK).rbox((0.2, 0.13, 0.012), (0, 1.23, 0.128), 0.01)
    on(0x7ab4c8).rbox((0.17, 0.1, 0.006), (0, 1.23, 0.134), 0.004)
    for i in range(3):
        for j in range(2):
            on((0x9aa0a4, 0x2c7a3a)[(i == 2) & (j == 1)]).rbox((0.032, 0.026, 0.012), (-0.06 + i * 0.045, 1.1 - j * 0.04, 0.13), 0.005)
    on(BLACK).rbox((0.012, 0.045, 0.01), (0.095, 1.09, 0.13), 0.003)
    on(BLACK).rbox((0.12, 0.02, 0.01), (0, 0.985, 0.13), 0.004)
    on(BLACK).rbox((0.16, 0.09, 0.012), (0, 0.8, 0.127), 0.012)
    on(STEEL).rbox((0.17, 0.02, 0.03), (0, 0.85, 0.135), 0.006)
    flat(on(WHITE), [(-0.1, 0.9), (0.1, 0.9), (0.1, 0.96), (-0.1, 0.96)], 0.1295)
    on(DARK).tube([(0, 1.4, 0), (0, 1.53, 0)], 0.03, seg=8)
    on(0x14213a).rbox((0.3, 0.02, 0.24), (0, 1.43, 0), 0.008, 0.25)
    on(P).rbox((0.28, 0.28, 0.025), (0, 1.66, 0), 0.02)
    for s in (1, -1):
        t.text(WHITE, lambda u, y, o, s=s: (s * u, y, s * (0.0125 + o)), 'P', 0, 1.66, 0.25, 0.002)
    return t.skins


def hoop():
    """Fahrradbügel: gebogenes Rohr mit Querholm und Fußplatten (Ebene quer zur Kante)."""
    t = Teile()
    on = t.on
    r, h = 0.1, 0.82
    pts = [(-0.31, 0.0), (-0.31, h - r)] + [(-0.31 + r - r * math.cos(k / 5 * math.pi / 2), h - r + r * math.sin(k / 5 * math.pi / 2)) for k in range(1, 6)]
    pts += [(-z, y) for z, y in pts[::-1]]
    on(STEEL).tube([(0, y, z) for z, y in pts], 0.026, seg=10)
    on(STEEL).tube([(0, 0.42, -0.31), (0, 0.42, 0.31)], 0.016, seg=8)
    for z in (-0.31, 0.31):
        lathe(on(DARK), [(0.07, 0.0), (0.07, 0.012), (0.03, 0.02)], z=z, seg=12)
    return t.skins


def planter():
    """Blumenkübel: konischer Betontrog mit Fugen und Rand, Erde, Laub und Blüten."""
    t = Teile()
    on = t.on
    C = 0x8a8680
    sec = lambda w, y: [(-w, y, -w), (w, y, -w), (w, y, w), (-w, y, w)]
    for (w0, y0, w1, y1, mat) in ((0.36, 0.03, 0.42, 0.5, C), (0.46, 0.5, 0.46, 0.6, 0x77746d)):
        a, b = sec(w0, y0), sec(w1, y1)
        for k in range(4):
            j = (k + 1) % 4
            m = ((a[k][0] + a[j][0]), 0, (a[k][2] + a[j][2]))
            on(mat).face([a[k], a[j], b[j], b[k]], m)
    on(0x55524c).face(sec(0.42, 0.5)[::1], (0, -1, 0))
    rim, inner = sec(0.46, 0.6), sec(0.38, 0.6)
    for k in range(4):
        j = (k + 1) % 4
        on(0x8f8b84).face([rim[k], rim[j], inner[j], inner[k]], (0, 1, 0))
        low = sec(0.38, 0.54)
        on(0x5a5751).face([inner[k], inner[j], low[j], low[k]], (-inner[k][0] - inner[j][0], 0, -inner[k][2] - inner[j][2]))
        for d in (-0.2, 0.0, 0.2):  # Schattenfugen im Beton
            p = lambda y, off: (lambda w: (d * w / 0.4, y, w + off))(lerp(0.36, 0.42, (y - 0.03) / 0.47))
            q = [p(0.1, 0.002), p(0.44, 0.002)]
            for i in range(k):
                q = [(z, y, -x) for x, y, z in q]
            on(0x4e4b46).tube(q, 0.008, seg=3)
    on(0x3a2c1e).face(sec(0.38, 0.56), (0, 1, 0))
    on(0x4a4844).rbox((0.6, 0.03, 0.6), (0, 0.015, 0), 0.01)
    rnd = random.Random(6)
    greens, blooms = (0x2f5a26, 0x3a6a2c, 0x284e22), (0xb5302a, 0xd9a21f, 0xb8b4ac, 0x8a3fb5)
    on(0x1e3a1a).ellipsoid((0, 0.6, 0), (0.33, 0.22, 0.33), 10, 6)
    for i in range(110):
        z = rnd.uniform(0.0, 1)
        a = i * 2.399
        d = Vector((math.sqrt(1 - z * z) * math.cos(a), z, math.sqrt(1 - z * z) * math.sin(a)))
        p = Vector((d.x * 0.33, 0.6 + d.y * 0.23, d.z * 0.33))
        u = d.cross(Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))).normalized()
        w = d.cross(u)
        ln = rnd.uniform(0.06, 0.1)
        on(greens[i % 3]).face([tuple(p - u * ln * 0.3), tuple(p + w * 0.024 + d * 0.03), tuple(p + u * ln + d * 0.05), tuple(p - w * 0.024 + d * 0.03)], tuple(d))
        if i % 5 == 0:
            c = p + d * 0.055
            on(blooms[(i // 5) % 4]).face([tuple(c + (u * math.cos(k / 6 * TAU) + w * math.sin(k / 6 * TAU)) * 0.042) for k in range(6)], tuple(d))
            on(0xd8b030).face([tuple(c + d * 0.004 + (u * math.cos(k / 5 * TAU) + w * math.sin(k / 5 * TAU)) * 0.014) for k in range(5)], tuple(d))
    return t.skins


def stop_sign():
    """Haltestellenschild: Mast, rundes Schild mit grünem H, Linientafel und Fahrplankasten."""
    t = Teile()
    on = t.on
    lathe(on(STEEL), [(0.08, 0.0), (0.08, 0.02), (0.035, 0.04), (0.032, 2.72), (0.0, 2.74)], seg=12)
    c = (0, 2.45)
    on(0x1c5a2e).tube([(0, c[1], -0.055), (0, c[1], -0.035)], 0.27, seg=28)
    on(0x1c5a2e).tube([(0, c[1], 0.035), (0, c[1], 0.055)], 0.27, seg=28)
    for s in (1, -1):
        disc(on(0xd8ac00), c, 0.235, s * 0.057, s > 0, 28)
        t.text(0x1c5a2e, lambda u, y, o, s=s: (s * u, y, s * (0.058 + o)), 'H', 0, c[1], 0.4, 0.002)
        on(0xd8ac00).rbox((0.44, 0.14, 0.02), (0, 2.08, s * 0.045), 0.012)
        on(BLACK).rbox((0.36, 0.03, 0.003), (0, 2.1, s * 0.057), 0.001)
        on(BLACK).rbox((0.24, 0.02, 0.003), (-0.05 * s, 2.05, s * 0.057), 0.001)
    on(DARK).rbox((0.4, 0.52, 0.05), (0, 1.5, 0.055), 0.015)
    on(WHITE).rbox((0.34, 0.46, 0.006), (0, 1.5, 0.081), 0.003)
    for k in range(7):
        on(0x5a5f64).rbox((0.28 - 0.03 * (k % 3), 0.012, 0.002), (0, 1.66 - k * 0.045, 0.085), 0.001)
    return t.skins


def shelter():
    """Wartehäuschen: Stahlprofile mit Fußplatten, flach gewölbtes Dach mit Rinne und Blende, Rahmen für die Scheiben."""
    t = Teile()
    on = t.on
    S = 0x343a42
    for x in (-1.7, 1.7):
        for z in (0.57, -0.58):
            on(S).rbox((0.09, 2.46, 0.09), (x, 1.23, z), 0.014)
            on(0x5c6268).rbox((0.18, 0.02, 0.18), (x, 0.01, z), 0.005)
            bolts(on, 0.075, 4, 0.02, 0.009, x, z, 0.78)
        on(S).rbox((0.06, 0.1, 1.24), (x, 2.42, 0), 0.012)
        on(S).rbox((0.05, 0.05, 1.08), (x, 0.1, 0), 0.01)
    n = 8  # gewölbtes Dach
    prof = [(lerp(0.92, -0.9, k / n), 2.5 + 0.1 * math.sin(k / n * math.pi)) for k in range(n + 1)]
    on(0x3c434b).grid([[(x, y + 0.035, z) for z, y in prof] for x in (-1.98, 1.98)], (0, 1, 0))
    on(0x565d64).grid([[(x, y, z) for z, y in prof] for x in (-1.98, 1.98)], (0, -1, 0))
    for x in (-1.98, 1.98):
        on(S).tube([(x, y + 0.017, z) for z, y in prof], 0.026, seg=6)
    for x in (-1.0, 0.0, 1.0):
        on(S).tube([(x, y - 0.012, z) for z, y in prof], 0.018, seg=5)
    on(0x1a4e9c).rbox((3.96, 0.2, 0.05), (0, 2.45, 0.93), 0.015)
    on(WHITE).rbox((3.9, 0.012, 0.004), (0, 2.375, 0.957), 0.002)
    t.text(WHITE, lambda u, y, o: (u, y, 0.955 + o), 'STADTBUS', -1.2, 2.46, 0.15, 0.004)
    on(S).tube([(-1.98, 2.49, -0.93), (1.98, 2.49, -0.93)], 0.035, seg=8)
    on(S).tube([(1.8, 2.47, -0.93), (1.72, 2.3, -0.7), (1.72, 0.1, -0.66)], 0.022, seg=7)
    for y in (0.1, 1.12, 2.34):  # Rahmen der Rückwand
        on(S).rbox((3.32, 0.05, 0.05), (0, y, -0.58), 0.01)
    for x in (-0.57, 0.57):
        on(S).rbox((0.045, 2.24, 0.05), (x, 1.22, -0.58), 0.01)
    for k in range(12):  # Vogelschutzpunkte im Glas
        on(WHITE).rbox((0.12, 0.05, 0.006), (-1.5 + k * 0.272, 1.62, -0.58), 0.002)
    return t.skins


def showcase():
    """Werbevitrine: Rahmen um die Leuchtfläche (die setzt das Spiel), Fuß und Schloss."""
    t = Teile()
    on = t.on
    S = 0x23282e
    for z in (-0.5, 0.5):
        on(S).rbox((0.19, 1.95, 0.1), (0, 1.12, z), 0.02)
    for y, h in ((0.22, 0.16), (2.03, 0.14)):
        on(S).rbox((0.19, h, 1.1), (0, y, 0), 0.02)
    on(S).rbox((0.1, 0.16, 0.9), (0, 0.08, 0), 0.015)
    for s in (-1, 1):
        on(STEEL).ellipsoid((s * 0.096, 1.1, 0.5), (0.006, 0.02, 0.02), 8, 4)
    return t.skins


def cone():
    """Leitkegel (0,42 x 0,75 m): Gummifuß mit Fase, Mantel mit zwei Reflexbändern, offene Spitze. Farben unverändert (auch `render/trafficKit.ts`)."""
    t = Teile()
    on = t.on
    O, W, R = 0xf2500c, 0xf4f4ee, 0x1c1d1f
    foot = lambda w, c: [(w, -c), (c, -w), (-c, -w), (-w, -c), (-w, c), (-c, w), (c, w), (w, c)]
    prism(on(R), [(x, 0.0, z) for x, z in foot(0.21, 0.17)], [(x, 0.06, z) for x, z in foot(0.2, 0.16)])
    lathe(on(R), [(0.175, 0.06), (0.17, 0.075), (0.15, 0.085)], seg=14)
    r = lambda y: 0.15 - (y - 0.05) * 0.115 / 0.7
    for y0, y1, mat in ((0.08, 0.29, O), (0.29, 0.42, W), (0.42, 0.52, O), (0.52, 0.63, W), (0.63, 0.745, O)):
        lathe(on(mat), [(r(y0), y0), (r(y1), y1)], seg=14)
    lathe(on(0x7a2806), [(r(0.745), 0.745), (0.022, 0.75), (0.018, 0.7)], seg=14)
    return t.skins


# ---------- Laternen und Ampeln ----------

POLE = 0x444a50


def lamp():
    """Peitschenleuchte: konischer Mast mit Tür und Fußplatte, geschwungener Ausleger, flacher LED-Kopf mit Kühlrippen."""
    t = Teile()
    on = t.on
    lathe(on(POLE), [(0.2, 0.0), (0.2, 0.025), (0.125, 0.035), (0.12, 0.95), (0.1, 1.02), (0.082, 3.0), (0.064, 5.8)], seg=12)
    bolts(on, 0.165, 4, 0.025, 0.016, turn=0.78)
    on(0x3a4046).rbox((0.1, 0.36, 0.02), (0, 0.55, 0.115), 0.012)
    on(STEEL).ellipsoid((0.03, 0.68, 0.127), (0.01, 0.01, 0.006), 6, 3)
    on(0xb8b8b0).rbox((0.07, 0.1, 0.006), (0, 1.75, 0.098), 0.004)
    path = [(0.0, 5.75), (0.012, 5.95), (0.07, 6.1), (0.2, 6.2), (0.45, 6.25), (0.8, 6.25), (1.22, 6.22)]
    on(POLE).tube([(x, y, 0) for x, y in path], lambda s: lerp(0.062, 0.036, s), seg=9)
    on(POLE).tube([(1.12, 6.225, 0), (1.26, 6.212, 0)], 0.05, seg=10)
    on(POLE).rbox((0.8, 0.075, 0.32), (1.56, 6.2, 0), 0.035)
    on(0x33383d).rbox((0.7, 0.05, 0.29), (1.56, 6.145, 0), 0.012)
    for k in range(9):
        on(POLE).rbox((0.014, 0.035, 0.22), (1.38 + k * 0.05, 6.245, 0), 0.004)
    on(0x1c1f23).tube([(1.26, 6.235, 0), (1.26, 6.275, 0)], 0.026, seg=8)
    return t.skins


def old_lamp():
    """Altstadtlaterne: gusseiserner Mast mit Sockelstufen und Ringen, Rankenausleger, hängende Glocke."""
    t = Teile()
    on = t.on
    G = 0x2f3a36
    lathe(on(G), [(0.25, 0.0), (0.25, 0.08), (0.2, 0.12), (0.2, 0.42), (0.225, 0.46), (0.19, 0.52), (0.12, 0.66), (0.105, 0.95), (0.13, 0.98), (0.13, 1.03), (0.09, 1.08),
                  (0.07, 3.4), (0.1, 3.44), (0.1, 3.5), (0.066, 3.55), (0.058, 6.05), (0.09, 6.1), (0.09, 6.18), (0.055, 6.24), (0.05, 6.55), (0.085, 6.6), (0.085, 6.64), (0.03, 6.7), (0.05, 6.76), (0.03, 6.82), (0.0, 6.9)], seg=12)
    for k in range(8):
        a = k / 8 * TAU
        on(G).tube([(0.197 * math.cos(a), 0.13, 0.197 * math.sin(a)), (0.197 * math.cos(a), 0.41, 0.197 * math.sin(a))], 0.02, seg=5)
    on(G).tube([(0.04, 6.45, 0), (0.6, 6.5, 0), (1.2, 6.52, 0), (1.55, 6.5, 0)], 0.026, seg=8)
    sp = [(0.06 + 0.02 * k, 5.95 + 0.03 * k) for k in range(3)]
    sp += [(0.45 + 0.4 * math.cos(math.radians(a)) * 0.95, 6.45 - 0.42 * abs(math.sin(math.radians(a)))) for a in (170, 150, 125, 100, 70, 45, 20)]
    on(G).tube([(x, y, 0) for x, y in sp], 0.017, seg=6)
    curl = [(0.55 + (0.13 - 0.0042 * k) * math.cos(k * 0.5), 6.34 + (0.13 - 0.0042 * k) * math.sin(k * 0.5), 0) for k in range(24)]
    on(G).tube(curl, 0.012, seg=5)
    on(G).tube([(1.55, 6.5, 0), (1.55, 6.42, 0)], 0.022, seg=8)
    lathe(on(G), [(0.0, 6.47), (0.05, 6.46), (0.07, 6.42), (0.12, 6.4), (0.24, 6.32), (0.33, 6.2), (0.36, 6.13), (0.365, 6.11), (0.34, 6.115)][::-1], x=1.55, seg=18)
    lathe(on(0x8a8468), [(0.335, 6.118), (0.22, 6.28), (0.0, 6.34)][::-1], x=1.55, seg=18)
    return t.skins


def signal_mast():
    """Ampelmast: Fußplatte, Tür, konischer Mast, Taster für Fußgänger."""
    t = Teile()
    on = t.on
    lathe(on(POLE), [(0.2, 0.0), (0.2, 0.025), (0.13, 0.035), (0.13, 0.8), (0.1, 0.86), (0.08, 4.62), (0.085, 4.63), (0.085, 4.66), (0.0, 4.7)], seg=12)
    bolts(on, 0.165, 4, 0.025, 0.016, turn=0.78)
    on(0x3a4046).rbox((0.1, 0.32, 0.02), (0, 0.48, 0.125), 0.012)
    on(0xd8ac00).rbox((0.13, 0.24, 0.1), (0, 1.12, 0.13), 0.025)
    on(0x15171a).tube([(0, 1.08, 0.175), (0, 1.08, 0.19)], 0.036, seg=12)
    on(0xb02018).tube([(0, 1.08, 0.19), (0, 1.08, 0.196)], 0.025, seg=12)
    on(0x15171a).rbox((0.07, 0.045, 0.006), (0, 1.18, 0.181), 0.004)
    for y in (3.25, 4.25):
        lathe(on(0x2a2e33), [(0.1, y - 0.03), (0.105, y - 0.025), (0.105, y + 0.025), (0.1, y + 0.03)], seg=12)
    return t.skins


def visor(skin, at, r, d0, d1):
    """Schute: nach vorn schräg abgeschnittene Röhre, unten offen; at(a, b, tiefe) setzt die Punkte."""
    n = 12
    ang = [lerp(-28, 208, k / n) for k in range(n + 1)]
    pts = []
    for a in ang:
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        reach = lerp(0.45, 1.0, max(0, min(1, (s + 0.47) / 1.47)))
        pts.append((c, s, lerp(d0, d1, reach)))
    for (c0, s0, e0), (c1, s1, e1) in zip(pts, pts[1:]):
        q = [at(c0 * r, s0 * r, d0), at(c1 * r, s1 * r, d0), at(c1 * r, s1 * r, e1), at(c0 * r, s0 * r, e0)]
        m = Vector(at((c0 + c1) / 2, (s0 + s1) / 2, 0)) - Vector(at(0, 0, 0))
        skin.face(q, tuple(m))
        ri = r - 0.008
        q = [at(c0 * ri, s0 * ri, d0), at(c1 * ri, s1 * ri, d0), at(c1 * ri, s1 * ri, e1), at(c0 * ri, s0 * ri, e0)]
        skin.face(q, tuple(-m))


def signal_head():
    """Signalgeber: drei gerundete Kammern mit Schuten, Kontrastblende mit weißem Rand, Fußgängerkopf nach -x. Linsen setzt das Spiel."""
    t = Teile()
    on = t.on
    D, V = 0x1c1f23, 0x131517

    def plate(w, h, r, z, mat, front):
        pts = []
        for cx, cy, a0 in ((w - r, h - r, 0), (-w + r, h - r, 90), (-w + r, -h + r, 180), (w - r, -h + r, 270)):
            pts += [(cx + r * math.cos(math.radians(a0 + d)), 3.77 + cy + r * math.sin(math.radians(a0 + d))) for d in (0, 30, 60, 90)]
        flat(on(mat), pts, z, front)
    plate(0.37, 0.8, 0.1, -0.05, 0xe8e8e2, True)
    plate(0.335, 0.765, 0.08, -0.044, D, True)
    plate(0.37, 0.8, 0.1, -0.056, D, False)
    for k in range(3):
        y = 4.105 - k * 0.4
        on(D).rbox((0.38, 0.385, 0.33), (0, y, 0.052), 0.04)
        on(V).tube([(0.152 * math.cos(g / 18 * TAU), y + 0.152 * math.sin(g / 18 * TAU), 0.222) for g in range(19)], 0.013, seg=4, caps=False)
        visor(on(V), lambda a, b, d, y=y: (a, y + b, d), 0.162, 0.215, 0.44)
        on(STEEL).ellipsoid((0.17, y - 0.15, 0.216), (0.01, 0.01, 0.006), 6, 3)
    for k in range(2):
        y = 2.78 - k * 0.3
        on(D).rbox((0.24, 0.29, 0.29), (-0.055, y, 0), 0.03)
        visor(on(V), lambda a, b, d, y=y: (-d, y + b, a), 0.118, 0.172, 0.32)
    on(D).tube([(0, 2.35, 0), (0, 2.28, 0)], 0.09, seg=10)
    return t.skins


MODELS = {
    'Bank': bench, 'Muelleimer': bin_, 'Briefkasten': mailbox, 'Hydrant': hydrant, 'Litfass': advert, 'Verteiler': cabinet, 'Parkautomat': meter, 'Radbuegel': hoop,
    'Kuebel': planter, 'Haltestelle': stop_sign, 'Wartehaus': shelter, 'Vitrine': showcase, 'Leitkegel': cone,
    'Laterne': lamp, 'Laterne-alt': old_lamp, 'Ampelmast': signal_mast, 'Ampelkopf': signal_head,
}


def main():
    sc = scene()
    models = {}
    for name, build in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 4000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('MOEBEL_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'street.bin'))
    size = export(models, path)
    print('MOEBEL', size)
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
