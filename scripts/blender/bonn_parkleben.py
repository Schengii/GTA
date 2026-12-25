"""Leben in der Rheinaue: Picknickdecken, Tret- und Ruderboote mit Gästen, Staudenbeete und der Lehrbienenstand neben dem Blindengarten.
Decken, Beete und Bienenhaus sind eigene Entwürfe. Maß: Meter, y nach oben; bei den Booten ist y = 0 der Seespiegel, Bug nach +z."""
import math
import random

from autos import TAU, lerp
from bauwerk import Bau, lit, schrift
from bonn_gast import kiste
from bonn_rhein import figur
from bonn_see import CREME, GRUEN, ruderboot, tretboot
from bonn_ufer import an

KORB, HOLZ = lit('holz', 0xa67c48), lit('holz', 0x7c5f44)


def decke(seed, a, c, karo):
    """Picknickdecke 2,1 × 1,7 m mit leichten Falten, Korb, Flaschen, Tellern, Obst, Rucksack und Schuhen."""
    b, r = Bau(), random.Random(seed)
    on, nx, nz = b.on, 14, 11
    H = lambda x, z: 0.035 + 0.012 * math.sin(x * 5 + seed) * math.cos(z * 4.3) + 0.008 * math.sin(z * 9 + x * 3)
    for i in range(nx):
        for j in range(nz):
            x0, x1, z0, z1 = (lerp(-1.05, 1.05, i / nx), lerp(-1.05, 1.05, (i + 1) / nx), lerp(-0.85, 0.85, j / nz), lerp(-0.85, 0.85, (j + 1) / nz))
            m = (a if (i + j) % 2 else c) if karo else (a if j % 3 else c)
            on(m).face([(x, H(x, z), z) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))], (0, 1, 0))
    with an(on, 0.55, 0.05, 0.35, r.uniform(0, 3)) as o:  # Korb mit Henkel und Deckel
        o(KORB).grid([[(0.24 * k * math.cos(w), y, 0.16 * k * math.sin(w)) for w in (i / 14 * TAU for i in range(15))] for y, k in ((0, 0.85), (0.1, 0.97), (0.2, 1.05), (0.22, 1.08), (0.22, 0.98))], lambda p: (p[0], 0.05, p[2]))
        o(0xe9e2d2).face([(0.23 * math.cos(i / 14 * TAU), 0.215, 0.155 * math.sin(i / 14 * TAU)) for i in range(14)], (0, 1, 0))
        o(KORB).tube([(0.25 * math.cos(w), 0.2 + 0.2 * math.sin(w), 0) for w in (i / 8 * math.pi for i in range(9))], 0.014, seg=5)
    for x, z, m in ((0.15, 0.3, 0x2f5a35), (0.02, 0.42, 0xc77b2e)):  # Flaschen
        on(m).tube([(x, 0.04, z), (x, 0.22, z), (x, 0.27, z), (x, 0.34, z)], lambda t: 0.04 if t < 0.6 else 0.016, seg=8)
    for x, z in ((-0.1, 0.0), (0.35, -0.05), (-0.3, 0.38)):  # Teller mit Essen, Becher
        on(0xf1efe8).tube([(x, 0.045, z), (x, 0.06, z)], 0.11, seg=12)
        for k in range(3):
            on(r.choice((0xb8352c, 0xd9a23c, 0x6d9440, 0xc98a50))).ellipsoid((x + 0.05 * math.cos(k * 2.1), 0.08, z + 0.05 * math.sin(k * 2.1)), (0.03, 0.025, 0.03), 7, 5)
        on(r.choice((0xd34b3f, 0x3f7fb8, 0xf0c544))).tube([(x + 0.17, 0.045, z + 0.04), (x + 0.17, 0.14, z + 0.04)], 0.035, seg=8)
    with an(on, -0.8, 0.04, 0.55, r.uniform(-1, 1)) as o:  # Rucksack
        m = r.choice((0x2f4a6b, 0x5b6b3a, 0x7a2f33))
        o(m).ellipsoid((0, 0.2, 0), (0.17, 0.24, 0.12), 10, 8)
        o(m).ellipsoid((0, 0.13, 0.11), (0.12, 0.1, 0.05), 8, 6)
        for s in (-1, 1):
            o(0x22252a).tube([(s * 0.09, 0.38, -0.06), (s * 0.12, 0.24, -0.15), (s * 0.1, 0.05, -0.1)], 0.014, seg=4)
    for k in range(2):  # Schuhe neben der Decke
        on(r.choice((0xe8e6e0, 0x3a3f48, 0xc4553d))).ellipsoid((-1.3, 0.045, -0.3 + k * 0.13), (0.13, 0.05, 0.047), 8, 5)
    if seed % 2:
        on(0xe5572f).ellipsoid((1.5, 0.12, -0.7), (0.12, 0.12, 0.12), 12, 8)
        on(0xf1efe8).tube([(1.5 + 0.121 * math.cos(i / 12 * TAU), 0.12 + 0.121 * math.sin(i / 12 * TAU), -0.7) for i in range(13)], 0.008, seg=4, caps=False)
    else:
        on(0x3f8fd0).tube([(1.4, 0.03, 0.5), (1.4, 0.055, 0.5)], 0.13, seg=14)
    return b.t.skins


def boot(art, farbe, seed):
    """Boot auf dem See mit zwei Gästen."""
    b, r = Bau(), random.Random(seed)
    on = b.on
    hemd = [(0xb8443a, 0x3b6ea5), (0xe9e4d8, 0x4d7d52), (0xd8a13a, 0x7a4f86)][seed % 3]
    if art == 'tret':
        tretboot(on, 0, 0, 0, farbe, r)
        for s, m in zip((-1, 1), hemd):
            figur(on, s * 0.32, 0.4, 0.12, 0, m, r.choice((0x2d3a52, 0x8b8272)), haar=r.choice((0x2a1d15, 0xb08d52)))
    else:
        ruderboot(on, 0, 0, 0, farbe, r)
        figur(on, 0, 0.3, -0.35, 0, hemd[0], 0x5b5146)
        figur(on, 0, 0.3, 0.95, math.pi, hemd[1], 0x2d3a52, haar=0x8a5a2c)
        for s in (-1, 1):  # Riemen
            on(HOLZ).tube([(s * 0.12, 0.62, 0.55), (s * 0.68, 0.45, 0.45), (s * 2.0, 0.02, 0.2)], 0.022, seg=5)
            on(HOLZ).grid([[(s * u, y + 0.006 * f, 0.2 - (u - 2.0) * 0.18 + w) for w in (-0.08, 0.08)] for f in (1,) for u, y in ((1.9, 0.05), (2.35, -0.08))], lambda p: (0, 1, 0))
    for s in (-1, 1):  # kleine Kräuselwelle
        for k in range(9):
            t = k / 9
            x, z = s * (0.55 + 1.3 * t), 1.5 - 3.4 * t
            on(0x9fb09a).face([(x, 0.03, z), (x + s * 0.05, 0.03, z - 0.02), (x + s * 0.2, 0.03, z - 0.38), (x + s * 0.13, 0.03, z - 0.36)], (0, 1, 0))
    return b.t.skins


def staude(seed, bluete, mitte, art):
    """Ein Tuff Stauden, 1,7 m breit: Blattschopf und Blüten als Kerzen, Dolden oder Körbchen."""
    b, r = Bau(), random.Random(seed)
    on = b.on
    for i in range(72):  # Blätter
        w, q = r.uniform(0, TAU), 0.85 * math.sqrt(r.random())
        x, z, h, a = q * math.cos(w), q * math.sin(w), r.uniform(0.18, 0.42), r.uniform(0, TAU)
        c, s, n = math.cos(a), math.sin(a), 0.055
        on(r.choice((0x4f6f2f, 0x5f7d38, 0x43612c, 0x6d8642))).face([(x - s * n, 0, z + c * n), (x + s * n, 0, z - c * n), (x + c * 0.12 + s * n * 0.8, h * 0.7, z + s * 0.12 - c * n * 0.8), (x + c * 0.2, h, z + s * 0.2), (x + c * 0.12 - s * n * 0.8, h * 0.7, z + s * 0.12 + c * n * 0.8)], (-c, 0.8, -s))
    for i in range({'kerze': 20, 'dolde': 15, 'korb': 26}[art]):
        w, q = i * 2.39996, 0.8 * math.sqrt((i + 0.5) / {'kerze': 20, 'dolde': 15, 'korb': 26}[art])
        x, z = q * math.cos(w) + r.uniform(-0.05, 0.05), q * math.sin(w) + r.uniform(-0.05, 0.05)
        h = r.uniform(0.5, 0.75) * (1.25 if art == 'kerze' else 1)
        x1, z1 = x + r.uniform(-0.07, 0.07), z + r.uniform(-0.07, 0.07)
        on(0x5b7436).tube([(x, 0.1, z), (x1, h, z1)], 0.008, seg=3, caps=False)
        m = r.choice(bluete)
        if art == 'kerze':
            for k in range(4):
                on(m).tube([(x1, h - 0.27 + k * 0.08, z1), (x1, h - 0.18 + k * 0.08, z1)], lambda t, k=k: lerp(0.046, 0.02, t) - k * 0.006, seg=4)
        elif art == 'dolde':
            on(m).ellipsoid((x1, h, z1), (0.105, 0.07, 0.105), 7, 5)
        else:
            blatt = [(x1 + 0.062 * math.cos(k / 9 * TAU) * (1 if k % 2 else 0.75), h + 0.008, z1 + 0.062 * math.sin(k / 9 * TAU) * (1 if k % 2 else 0.75)) for k in range(9)]
            on(m).face(blatt, (0, 1, 0))
            on(m).face([(p[0], p[1] - 0.012, p[2]) for p in blatt], (0, -1, 0))
            on(mitte).tube([(x1, h, z1), (x1, h + 0.022, z1)], 0.018, seg=5)
    return b.t.skins


def bienenhaus():
    """Lehrbienenstand: Holzhaus 8 × 4 m mit bunten Beuten in der Südwand, Vordach, Schautafel; daneben freistehende Magazinbeuten."""
    b, r = Bau(), random.Random(12)
    on = b.on
    BRETT, BALKEN, DACH = lit('holz', 0x8a6442), lit('holz', 0x5b4330), lit('ziegel', 0x8b4a36)
    FARBEN = (0xd9b13b, 0x3f78ae, 0xc6533c, 0xe8e2d0, 0x5d9150)
    X, Z, H = 4.0, 2.0, 2.5
    kiste(on, lit('stein', 0x9d988c), (2 * X + 0.3, 0.5, 2 * Z + 0.3), (0, -0.1, 0))
    for n, (p, q) in (((0, 0, -1), ((-X, -Z), (X, -Z))), ((-1, 0, 0), ((-X, -Z), (-X, Z))), ((1, 0, 0), ((X, -Z), (X, Z)))):
        L = math.dist(p, q)
        m = round(L / 0.2)
        for i in range(m):  # senkrechte Bretter mit Fugen
            a, c = (i + 0.04) / m, (i + 0.96) / m
            P = lambda t, y, o: (lerp(p[0], q[0], t) + n[0] * o, y, lerp(p[1], q[1], t) + n[2] * o)
            on(BRETT).face([P(a, 0.15, 0.02), P(c, 0.15, 0.02), P(c, H, 0.02), P(a, H, 0.02)], n)
        on(0x3a2c20).face([(p[0], 0.15, p[1]), (q[0], 0.15, q[1]), (q[0], H, q[1]), (p[0], H, p[1])], n)
    for s in (-1, 1):  # Giebel
        on(BRETT).face([(s * X, H, -Z), (s * X, H, Z), (s * X, H + 1.25, 0)], (s, 0, 0))
    # Südwand: drei Reihen Beuten mit Flugbrettern, unten geschlossen
    on(BRETT).face([(-X, 0.15, Z), (X, 0.15, Z), (X, 0.6, Z), (-X, 0.6, Z)], (0, 0, 1))
    on(0x2b221a).face([(-X, 0.6, Z - 0.25), (X, 0.6, Z - 0.25), (X, H, Z - 0.25), (-X, H, Z - 0.25)], (0, 0, 1))
    for i in range(11):
        for j in range(3):
            x, y = -3.45 + i * 0.69, 0.92 + j * 0.6
            m = FARBEN[(i * 2 + j * 3) % 5]
            kiste(on, m, (0.6, 0.52, 0.4), (x, y, Z - 0.15))
            on(0x1c1712).face([(x - 0.17, y - 0.19, Z + 0.056), (x + 0.17, y - 0.19, Z + 0.056), (x + 0.17, y - 0.15, Z + 0.056), (x - 0.17, y - 0.15, Z + 0.056)], (0, 0, 1))
            kiste(on, BALKEN, (0.44, 0.025, 0.13), (x, y - 0.215, Z + 0.11))
            for k in range(3):  # Bienen am Flugloch
                on(0x4a3312).ellipsoid((x + r.uniform(-0.2, 0.2), y - 0.19 + r.uniform(0, 0.2), Z + r.uniform(0.07, 0.2)), (0.012, 0.009, 0.016), 5, 3)
    for x in (-X, -1.33, 1.33, X):
        kiste(on, BALKEN, (0.14, H, 0.14), (x, H / 2 + 0.1, Z + 0.02))
        kiste(on, BALKEN, (0.12, H - 0.1, 0.12), (x, H / 2, Z + 1.15))
    for f, m in ((1, DACH), (-1, BALKEN)):  # Satteldach, vorn als Vordach verlängert
        for z0, y0, n in ((-Z - 0.45, H - 0.28, (0, 1, -0.6)), (Z + 1.45, H - 0.28, (0, 1, 0.42))):
            on(m).face([(-X - 0.45, y0 + 0.05 * f, z0), (X + 0.45, y0 + 0.05 * f, z0), (X + 0.45, H + 1.3 + 0.05 * f, 0), (-X - 0.45, H + 1.3 + 0.05 * f, 0)], tuple(v * f for v in n))
    on(DACH).tube([(-X - 0.45, H + 1.36, 0), (X + 0.45, H + 1.36, 0)], 0.09, seg=6)
    # Tür an der Westseite, Schild, Tafel, Bank
    kiste(on, 0x3f6b4f, (0.06, 2.0, 0.95), (-X - 0.04, 1.15, -0.6))
    kiste(on, 0x23262a, (0.05, 0.04, 0.12), (-X - 0.09, 1.15, -0.25))
    kiste(on, HOLZ, (3.0, 0.42, 0.06), (0, H + 0.02, Z + 1.24))
    schrift(on, 0xf3ecd6, 'BIENENHAUS', lambda u, v: (u, H - 0.1 + v, Z + 1.275), (0, 0, 1), 0.25)
    for x in (4.9, 6.5):
        on(BALKEN).tube([(x, 0, 3.4), (x, 1.75, 3.4)], 0.05, seg=6)
    kiste(on, 0xefe9d8, (1.5, 0.95, 0.05), (5.7, 1.2, 3.4))
    for i in range(5):  # Waben auf der Schautafel
        for j in range(3):
            on((0xd99a28, 0xe9b94a, 0xc77f1e)[(i + j) % 3]).face([(5.7 - 0.5 + i * 0.25 + (0.125 if j % 2 else 0) + 0.12 * math.cos(k * TAU / 6 + TAU / 12), 0.98 + j * 0.215 + 0.12 * math.sin(k * TAU / 6 + TAU / 12), 3.43) for k in range(6)], (0, 0, 1))
    for i, (x, z) in enumerate(((6.4, 0.6), (7.6, -0.2), (6.5, -1.5), (7.8, -2.1))):  # Magazinbeuten auf Böcken
        for d in (-0.2, 0.2):
            kiste(on, BALKEN, (0.08, 0.3, 0.5), (x + d, 0.13, z))
        for k in range(2 + i % 2):
            kiste(on, FARBEN[(i + k) % 5], (0.52, 0.27, 0.52), (x, 0.42 + k * 0.28, z))
        kiste(on, lit('blech', 0x9aa0a2), (0.58, 0.06, 0.58), (x, 0.32 + (2 + i % 2) * 0.28, z))
    return b.t.skins


LEBEN = {
    'Picknickdecke-rot': lambda: decke(3, 0xb23a33, 0xeae4d6, True), 'Picknickdecke-blau': lambda: decke(4, 0x3a6291, 0xdfe3e2, True), 'Picknickdecke-gelb': lambda: decke(7, 0xd4a63e, 0x7b8f5a, False),
    'Tretboot-faehrt': lambda: boot('tret', GRUEN, 1), 'Tretboot-faehrt-hell': lambda: boot('tret', CREME, 2), 'Ruderboot-faehrt': lambda: boot('ruder', GRUEN, 3),
    'Staude-Salbei': lambda: staude(1, (0x5b4a9c, 0x7562b4, 0x4a3f86), 0, 'kerze'), 'Staude-Phlox': lambda: staude(2, (0xc45a86, 0xd77fa3, 0xe9e2e4), 0, 'dolde'), 'Staude-Sonnenhut': lambda: staude(3, (0xdfa928, 0xe8bd3d, 0xc9562c), 0x4a2c16, 'korb'),
    'Bienenhaus': bienenhaus,
}
