"""Bonn: Schiffe und Anleger am Rhein → `src/bonn/rhein.bin`. Schiffe nach üblichen Maßen der Rheinschifffahrt (Fahrgastschiff 48 m, Motorschiffe
105 m × 11,4 m), Name und Reederei erfunden. Anleger mit Lage und Länge aus OpenStreetMap; dieselben Zahlen stehen in `rhein.ts`.
Maß: Meter, y nach oben, y = 0 ist der Wasserspiegel, Bug nach +z.
blender -b --factory-startup -P scripts/blender/bonn_rhein.py   (Probe: NUR=<Modell,…> BONN_OUT=<Datei>)"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bonn_werk as W  # noqa: E402
from autos import TAU, lerp  # noqa: E402
from bauwerk import Bau, lit, schrift  # noqa: E402
from bonn_gast import kiste  # noqa: E402
from bonn_ufer import an  # noqa: E402

WEISS, GLAS, STAHL, ROST, GUMMI = 0xeceae3, 'glas', 0x7d858a, 0x6b2f26, 0x1d1f21
SCHAUM = (0xc3cfcb, 0xaebcb8, 0xd6dedb)


def rumpf(on, spanten, baender, deck):
    """Rumpf aus Spanten [(z, halbe Breite, Höhe, Einzug unten)] vom Heck zum Bug; `baender` = [(Baustoff, v0, v1)] von unten (−0,7 m) nach oben."""
    U = -0.7
    P = lambda s, v, q: (s * q[1] * (1 - q[3] * (1 - v) ** 1.4), lerp(U, q[2], v), q[0] + (q[4] if len(q) > 4 else 0) * v)
    for mat, v0, v1 in baender:
        n = max(1, round((v1 - v0) * 6))
        for s in (-1, 1):
            on(mat).grid([[P(s, lerp(v0, v1, i / n), q) for i in range(n + 1)] for q in spanten], lambda p, s=s: (s, -0.1, 0.0))
        reihe = [P(-1, lerp(v0, v1, i / n), spanten[0]) for i in range(n + 1)]
        on(mat).face(reihe + [(-x, y, z) for x, y, z in reversed(reihe)], (0, 0, -1))
    for a, b in zip(spanten, spanten[1:]):
        f = [P(-1, 1, a), P(1, 1, a), P(1, 1, b), P(-1, 1, b)]
        on(deck).face(f if b[1] > 0.05 else f[:3], (0, 1, 0))
    return lambda z: next((lerp(a[1], b[1], (z - a[0]) / (b[0] - a[0])) for a, b in zip(spanten, spanten[1:]) if a[0] <= z <= b[0]), 0.05)


def reling(on, pts, h=1.0, mat=WEISS, holme=3, abstand=1.6, r=0.022):
    for a, b in zip(pts, pts[1:]):
        L = math.dist(a, b)
        n = max(1, round(L / abstand))
        for k in range(1, holme + 1):
            on(mat).tube([(p[0], p[1] + h * k / holme, p[2]) for p in (a, b)], r if k == holme else r * 0.6, seg=4, caps=False)
        for i in range(n + 1):
            p = [lerp(a[j], b[j], i / n) for j in range(3)]
            on(mat).tube([tuple(p), (p[0], p[1] + h, p[2])], r * 0.9, seg=4, caps=False)


def figur(on, x, y, z, w, hemd, hose, haut=0xc99a78, haar=0x3a281c):
    """Sitzender Mensch, für Boote und Decks aus einiger Entfernung; (x, y, z) = Sitzfläche."""
    with an(on, x, y, z, w) as o:
        o(hemd).ellipsoid((0, 0.3, 0), (0.19, 0.31, 0.13), 8, 6)
        o(haut).ellipsoid((0, 0.73, 0.02), (0.085, 0.115, 0.1), 8, 6)
        o(haar).ellipsoid((0, 0.77, -0.012), (0.094, 0.1, 0.1), 8, 5)
        for s in (-1, 1):
            o(hose).tube([(s * 0.09, 0.06, 0), (s * 0.1, 0.09, 0.42)], 0.075, seg=6)
            o(hose).tube([(s * 0.1, 0.09, 0.42), (s * 0.1, -0.33, 0.5)], 0.055, seg=6)
            o(hemd).tube([(s * 0.2, 0.5, 0), (s * 0.25, 0.27, 0.07)], 0.05, seg=6)
            o(haut).tube([(s * 0.25, 0.27, 0.07), (s * 0.15, 0.2, 0.32)], 0.038, seg=6)


def leute(on, plaetze, seed):
    r = random.Random(seed)
    for x, y, z, w in plaetze:
        figur(on, x, y, z, w, r.choice((0xb8443a, 0x3b6ea5, 0xe9e4d8, 0x4d7d52, 0xd8a13a, 0x7a4f86, 0x2c3440)), r.choice((0x2d3a52, 0x5b5146, 0x8b8272, 0x23262b)), r.choice((0xd2a583, 0xc1906c, 0x8a5c3e, 0xe0b797)), r.choice((0x2a1d15, 0x5d3f25, 0xb08d52, 0x8d8a85)))


def welle(on, breit, z0, z1, heck, seed, lang=1.0):
    """Schaum: Bugwelle, Streifen am Rumpf und Kielwasser, viele kurze flache Fetzen dicht über dem Wasser."""
    r = random.Random(seed)
    def fetzen(x, z, w, l, b, y=0.05):
        c, s = math.cos(w), math.sin(w)
        q = [(-b, -l), (b * 0.4, -l * 0.8), (b, l * 0.2), (b * 0.3, l), (-b * 0.7, l * 0.5)]
        on(r.choice(SCHAUM)).face([(x + a * c + d * s, y, z - a * s + d * c) for a, d in q], (0, 1, 0))
    for s in (-1, 1):
        for i in range(int(46 * lang)):  # Bugwelle läuft schräg nach hinten weg
            t = (i / (46 * lang)) ** 1.3
            fetzen(s * (breit * lerp(0.15, 1.0, min(1, t * 4)) + 11 * t * lang + r.uniform(-0.5, 0.5)), z1 - 34 * t * lang, s * -0.35 + r.uniform(-0.2, 0.2), lerp(1.3, 0.5, t), lerp(0.42, 0.12, t))
        for i in range(int((z1 - z0) / 2.6)):  # am Rumpf entlang
            fetzen(s * (breit + 0.15 + r.uniform(0, 0.35)), lerp(z0, z1 - 6, r.random()), r.uniform(-0.1, 0.1), r.uniform(0.5, 1.4), 0.11)
    for i in range(int(120 * lang)):  # Kielwasser
        t = r.random() ** 1.5
        fetzen(r.gauss(0, 0.5) * breit * lerp(0.8, 1.35, t), z0 - heck * t, r.uniform(-0.5, 0.5), r.uniform(0.5, 1.6) * (1 - 0.6 * t), r.uniform(0.15, 0.5) * (1 - 0.7 * t))


def fenster(on, x, y0, y1, za, zb, s, teil=1.7):
    """Fensterband an der Bordwand x: Scheiben mit weißen Pfosten."""
    n = max(1, round((zb - za) / teil))
    for i in range(n):
        a, b = lerp(za, zb, i / n) + 0.07, lerp(za, zb, (i + 1) / n) - 0.07
        on(GLAS).face([(x, y0, a), (x, y0, b), (x, y1, b), (x, y1, a)], (s, 0, 0))


def fahrgastschiff():
    b = Bau()
    on = b.on
    BLAU, TEAK, SONNE = 0x1d4e82, lit('holz', 0x94775a), 0xdfe6ea
    sp = [(-24, 3.5, 1.5, 0.45), (-22, 4.1, 1.5, 0.25), (-16, 4.3, 1.45, 0.08), (0, 4.3, 1.45, 0.05), (10, 4.3, 1.5, 0.08), (16, 3.7, 1.65, 0.25, 0.3), (20, 2.5, 1.95, 0.45, 0.8), (22.6, 1.15, 2.2, 0.6, 1.3), (23.8, 0.02, 2.35, 0.8, 1.7)]
    breite = rumpf(on, sp, ((ROST, 0, 0.36), (BLAU, 0.36, 0.72), (WEISS, 0.72, 1)), TEAK)
    for s in (-1, 1):  # Scheuerleiste
        on(GUMMI).tube([(s * (q[1] + 0.04) * (1 - q[3] * 0.1), lerp(-0.7, q[2], 0.72), q[0] + (q[4] if len(q) > 4 else 0) * 0.72) for q in sp], 0.07, seg=5, caps=False)
    def haus(x, y0, y1, za, zb, schraeg=0.0):
        """Aufbau mit weißen Wänden, Fensterband und Dachkante."""
        f = [(-x, za), (x, za), (x, zb), (-x, zb)]
        for i in range(4):
            (ax, az), (bx, bz) = f[i], f[(i + 1) % 4]
            n = ((0, 0, -1), (1, 0, 0), (0, 0, 1), (-1, 0, 0))[i]
            vor = schraeg if i == 2 else 0
            on(WEISS).face([(ax, y0, az + vor), (bx, y0, bz + vor), (bx, y1, bz), (ax, y1, az)], n)
        for s in (-1, 1):
            fenster(on, s * (x + 0.015), y0 + 0.8, y1 - 0.32, za + 0.5, zb - 0.4, s)
        m = max(3, round(2 * x / 1.3))
        for i in range(m):  # Front und Heck
            a, c = lerp(-x, x, i / m) + 0.08, lerp(-x, x, (i + 1) / m) - 0.08
            v = lambda y: zb + 0.02 + schraeg * (y1 - y) / (y1 - y0)
            on(GLAS).face([(a, y0 + 0.8, v(y0 + 0.8)), (c, y0 + 0.8, v(y0 + 0.8)), (c, y1 - 0.32, v(y1 - 0.32)), (a, y1 - 0.32, v(y1 - 0.32))], (0, 0, 1))
            on(GLAS).face([(a, y0 + 0.8, za - 0.015), (c, y0 + 0.8, za - 0.015), (c, y1 - 0.32, za - 0.015), (a, y1 - 0.32, za - 0.015)], (0, 0, -1))
        kiste(on, WEISS, (2 * x + 0.5, 0.14, zb - za + 0.6), (0, y1 + 0.07, (za + zb) / 2))
    haus(3.7, 1.45, 3.95, -20, 13.5, 0.7)
    on(TEAK).face([(-3.9, 4.15, -20.2), (3.9, 4.15, -20.2), (3.9, 4.15, 13.7), (-3.9, 4.15, 13.7)], (0, 1, 0))
    haus(3.0, 4.15, 6.5, -6, 6.5, 0.5)
    haus(1.7, 4.15, 6.75, 8.0, 10.6, 0.35)  # Steuerhaus
    on(BLAU).face([(-3.72, 1.9, z) for z in (-19.5, 13)] + [(-3.72, 2.12, z) for z in (13, -19.5)], (-1, 0, 0))
    on(BLAU).face([(3.72, 1.9, z) for z in (-19.5, 13)] + [(3.72, 2.12, z) for z in (13, -19.5)], (1, 0, 0))
    reling(on, [(-3.75, 4.15, 13.5), (-3.75, 4.15, -20), (3.75, 4.15, -20), (3.75, 4.15, 13.5), (-3.75, 4.15, 13.5)])
    reling(on, [(-2.95, 6.6, -5.8), (2.95, 6.6, -5.8), (2.95, 6.6, 6.2), (-2.95, 6.6, 6.2), (-2.95, 6.6, -5.8)], 0.95)
    reling(on, [(-3.45, 1.55, -20.3), (-3.3, 1.55, -23.6), (3.3, 1.55, -23.6), (3.45, 1.55, -20.3)])
    reling(on, [(3.5, 1.7, 15.4), (2.3, 2.05, 20.4), (1.0, 2.3, 23.4), (-1.0, 2.3, 23.4), (-2.3, 2.05, 20.4), (-3.5, 1.7, 15.4)])
    # Sonnensegel über dem Achterdeck, Tische und Bänke mit Gästen
    for x in (-3.3, 3.3):
        for z in (-19, -14.8, -10.6, -6.8):
            on(WEISS).tube([(x, 4.15, z), (x, 6.55, z)], 0.04, seg=6)
    for i in range(6):
        za, zb = lerp(-19.3, -6.4, i / 6), lerp(-19.3, -6.4, (i + 1) / 6)
        for f in (1, -1):
            on(SONNE if i % 2 else 0x3b6f9c).grid([[(x, 6.55 + 0.42 * (1 - (x / 3.4) ** 2) + 0.01 * f, z) for x in (-3.4, -1.7, 0, 1.7, 3.4)] for z in (za, zb)], lambda p, f=f: (0, f, 0))
    gaeste, r = [], random.Random(4)
    for i in range(6):
        for s in (-1, 1):
            x, z = s * 1.95, -18 + i * 2.05
            kiste(on, TEAK, (1.5, 0.05, 0.7), (x, 4.88, z))
            on(STAHL).tube([(x, 4.15, z), (x, 4.86, z)], 0.04, seg=6)
            for d in (-1, 1):
                kiste(on, TEAK, (1.5, 0.05, 0.34), (x, 4.6, z + d * 0.68))
                kiste(on, STAHL, (1.3, 0.4, 0.05), (x, 4.37, z + d * 0.68))
                for q in (-0.4, 0.4):
                    if r.random() < 0.5:
                        gaeste.append((x + q, 4.62, z + d * 0.68, 0 if d < 0 else math.pi))
    for i in range(3):
        for q in (-1.6, 1.6):
            kiste(on, TEAK, (1.6, 0.05, 0.4), (q, 7.05, -4.2 + i * 2.6))
            kiste(on, STAHL, (1.4, 0.4, 0.05), (q, 6.84, -4.2 + i * 2.6))
            if r.random() < 0.8:
                gaeste.append((q + r.uniform(-0.4, 0.4), 7.07, -4.2 + i * 2.6, 0))
    leute(on, gaeste, 9)
    on(WEISS).tube([(0, 6.9, 8.8), (0, 10.2, 8.4)], 0.06, seg=6)  # Mast mit Radar, Lampen und Flaggen
    kiste(on, WEISS, (1.6, 0.12, 0.2), (0, 8.4, 8.75))
    kiste(on, 0xd23b2f, (0.12, 0.16, 0.12), (0.7, 8.55, 8.75))
    kiste(on, 0x2f8f4e, (0.12, 0.16, 0.12), (-0.7, 8.55, 8.75))
    on(WEISS).tube([(0, 1.55, -23.6), (0, 4.0, -24.6)], 0.035, seg=5)
    for i, c in enumerate((0x1d1d1d, 0xc22d26, 0xe2b13c)):  # Bundesflagge am Heck
        for f in (1, -1):
            on(c).grid([[(0.05 * math.sin(k * 1.4) + 0.006 * f, 3.9 - i * 0.24 - j * 0.24 - 0.03 * k, -24.6 - k * 0.3) for k in range(6)] for j in (0, 1)], lambda p, f=f: (f, 0, 0))
    for k in range(26):  # Wimpelkette vom Bug über den Mast zum Achterdeck
        t = k / 25
        z = lerp(23.6, 8.4, t / 0.45) if t < 0.45 else lerp(8.4, -19, (t - 0.45) / 0.55)
        y = lerp(3.4, 10.1, t / 0.45) if t < 0.45 else lerp(10.1, 7.1, (t - 0.45) / 0.55)
        for f in (1, -1):
            on((0xc8382f, 0xe8c23c, 0x2f6fae, 0xf0eee6)[k % 4]).face([(0.01 * f, y, z - 0.18), (0.01 * f, y, z + 0.18), (0.01 * f, y - 0.42, z)], (f, 0, 0))
    for s in (-1, 1):
        schrift(on, 0xf0eee6, 'RHEINPERLE', lambda u, v, s=s: (s * 4.33, 0.12 + v, -4 - s * u), (s, 0, 0), 0.52)
        for z in (-16, 4):  # Rettungsringe
            for k in range(10):
                a0, a1 = k / 10 * TAU, (k + 1) / 10 * TAU
                on(0xd8432e if k % 5 else 0xf0ede4).tube([(s * 3.82, 4.75 + 0.3 * math.sin(a), z + 0.3 * math.cos(a)) for a in (a0, a1)], 0.05, seg=5, caps=False)
        on(0x3a3f44).tube([(s * 2.0, 2.0, 21.2), (s * 2.12, 1.2, 21.3)], 0.13, seg=6)  # Anker
    return b


def motorschiff(art, farbe, seed):
    """Rheinschiff, 105 m: Laderaum mit Lukendeckeln, Containern oder Tankdeck; Steuerhaus und Wohnung hinten, Auto auf dem Dach."""
    b = Bau()
    on, r = b.on, random.Random(seed)
    H = 1.35 if art == 'schuett' else 1.6
    sp = [(-52.5, 3.9, H + 0.5, 0.5), (-50, 5.1, H + 0.35, 0.3), (-45, 5.7, H + 0.1, 0.06), (-30, 5.7, H, 0.02), (0, 5.7, H, 0.02), (32, 5.7, H, 0.02), (41, 5.7, H + 0.2, 0.08), (46, 4.9, H + 0.75, 0.24, 0.3), (50, 3.0, H + 1.4, 0.42, 0.7), (52, 1.35, H + 1.75, 0.6, 1.0), (52.8, 0.02, H + 1.9, 0.8, 1.2)]
    DECK = lit('stein', 0x6d4a40)
    rumpf(on, sp, ((ROST, 0, 0.4), (farbe, 0.4, 0.88), (WEISS, 0.88, 1)), DECK)
    for s in (-1, 1):  # Schanzkleid am Bug
        on(farbe).grid([[(s * q[1], q[2] + v * 0.75, q[0] + (q[4] if len(q) > 4 else 0) * (1 + 0.15 * v)) for v in (0, 1)] for q in sp[7:]], lambda p, s=s: (s, 0, 0.2))
        on(WEISS).grid([[(s * max(0.01, q[1] - 0.08), q[2] + v * 0.75, q[0] - 0.05 + (q[4] if len(q) > 4 else 0) * (1 + 0.15 * v)) for v in (0, 1)] for q in sp[7:]], lambda p, s=s: (-s, 0, -0.2))
        reling(on, [(s * 5.5, H, -44), (s * 5.5, H, 0), (s * 5.5, H + 0.1, 40)], 0.9, 0xc9ccc8, 2, 3.2, 0.016)
        on(0x33383c).tube([(s * 3.5, H + 0.9, 49.4), (s * 3.75, H - 0.1, 49.6)], 0.2, seg=6)
        for z in (-47, -25, 0, 25, 43):  # Poller
            for d in (-0.25, 0.25):
                on(GUMMI).tube([(s * 5.1, H, z + d), (s * 5.1, H + 0.5, z + d)], 0.12, seg=6)
    if art in ('schuett', 'container'):
        LUKE = lit('blech', 0x9aa3a6)
        kiste(on, farbe if art == 'container' else 0x59666d, (9.4, 1.2, 74), (0, H + 0.6, 3))
        if art == 'schuett':
            n = 12
            for i in range(n):  # Lukendeckel, dachförmig und schuppig übereinander
                za, zb = lerp(-33.8, 39.8, i / n) + 0.05, lerp(-33.8, 39.8, (i + 1) / n) - 0.05
                y = H + (1.42 if i % 2 else 1.3)
                on(LUKE).grid([[(x, y + 0.45 * (1 - abs(x) / 4.8), z) for x in (-4.8, 0, 4.8)] for z in (za, zb)], lambda p: (p[0] * 0.1, 1, 0))
                for x, nx in ((-4.8, -1), (4.8, 1)):
                    on(LUKE).face([(x, y - 0.3, za), (x, y - 0.3, zb), (x, y, zb), (x, y, za)], (nx, 0, 0))
                for z, nz in ((za, -1), (zb, 1)):
                    on(LUKE).face([(-4.8, y - 0.2, z), (4.8, y - 0.2, z), (4.8, y, z), (0, y + 0.45, z), (-4.8, y, z)], (0, 0, nz))
        else:
            for i in range(11):
                for k in range(4):
                    for e in range(r.choice((1, 2, 2, 3))):
                        c = r.choice((0x8a2f28, 0x2b5d86, 0x3b6b4a, 0xb86a2c, 0x9a9c98, 0x5d4a7a, 0xc9b78f, 0x7f3f35))
                        x, y, z = -3.66 + k * 2.44, H + 1.25 + e * 2.6 + 1.28, -30.4 + i * 6.55
                        kiste(on, lit('blech', c), (2.38, 2.54, 6.06), (x, y, z))
                        for q in (-1, 1):  # Türen mit Stangen
                            on(0xc9ccc8).tube([(x + q * 0.35, y - 1.1, z - 3.05), (x + q * 0.35, y + 1.1, z - 3.05)], 0.025, seg=4, caps=False)
    else:
        kiste(on, 0x8d3a30, (8.6, 0.55, 74), (0, H + 0.27, 3))
        for x in (-0.75, -0.25, 0.25, 0.75):  # Rohrleitungen, Domdeckel, Laufsteg
            on(0xb9bfbe if x < 0 else 0xc7a64a).tube([(x, H + 1.0, -33), (x, H + 1.0, 39)], 0.13, seg=7)
        for i in range(10):
            z = -29 + i * 7.2
            for s in (-1, 1):
                on(0xb9bfbe).tube([(s * 2.9, H + 0.5, z), (s * 2.9, H + 1.15, z)], 0.62, seg=12)
                on(0x4c5357).tube([(s * 2.9, H + 1.15, z), (s * 2.9, H + 1.25, z)], 0.5, seg=12)
                on(0xb9bfbe).tube([(s * 0.75, H + 1.0, z + 1.8), (s * 3.1, H + 1.0, z + 1.8), (s * 3.1, H + 0.5, z + 1.8)], 0.08, seg=6)
            kiste(on, 0x6b7276, (2.4, 0.1, 0.12), (0, H + 0.82, z + 3.4))
        kiste(on, lit('blech', 0x8b9294), (1.0, 0.06, 72), (1.75, H + 1.35, 3))
        reling(on, [(2.2, H + 1.38, -33), (2.2, H + 1.38, 39)], 0.95, 0xd9c14a, 2, 3.0, 0.02)
        for s in (-1, 1):  # Verladestutzen in Schiffsmitte
            for d in (-0.8, 0, 0.8):
                on(0xc7a64a).tube([(0, H + 1.0, 2 + d), (s * 4.9, H + 1.0, 2 + d)], 0.14, seg=7)
                on(0xa33a2f).tube([(s * 4.9, H + 1.0, 2 + d), (s * 5.05, H + 1.0, 2 + d)], 0.24, seg=10)
        kiste(on, 0x2f7fc4, (0.08, 1.0, 1.0), (0, H + 3.4, 41))  # blauer Kegel als Tafel
        on(STAHL).tube([(0, H, 41), (0, H + 5, 41)], 0.06, seg=6)
    # Wohnung und Steuerhaus
    y = H + 0.1
    kiste(on, WEISS, (9.2, 2.1, 9.5), (0, y + 1.05, -41.2))
    kiste(on, farbe, (9.7, 0.18, 10), (0, y + 2.18, -41.2))
    for s in (-1, 1):
        fenster(on, s * 4.615, y + 0.75, y + 1.6, -45.2, -37.2, s, 2.0)
    for i in range(4):
        a = -3.8 + i * 2.05
        for z, n in ((-36.43, 1), (-45.97, -1)):
            on(GLAS).face([(a, y + 0.75, z), (a + 1.4, y + 0.75, z), (a + 1.4, y + 1.6, z), (a, y + 1.6, z)], (0, 0, n))
    h0, h1 = y + 2.27, y + 4.75
    ring = [(-1.9, -40.6), (1.9, -40.6), (2.3, -38.6), (1.4, -37.2), (-1.4, -37.2), (-2.3, -38.6)]
    for (ax, az), (bx, bz) in zip(ring, ring[1:] + ring[:1]):
        n = (bz - az, 0, -(bx - ax))
        n = n if n[0] * (ax + bx) + n[2] * (az + bz + 78) > 0 else (-n[0], 0, -n[2])
        l = math.dist((ax, az), (bx, bz))
        k = lambda t, yy, o=0.0: (lerp(ax, bx, t) + n[0] / l * o, yy, lerp(az, bz, t) + n[2] / l * o)
        on(WEISS).face([k(0, h0), k(1, h0), k(1, h1), k(0, h1)], n)
        on(GLAS).face([k(0.07, h0 + 0.95, 0.015), k(0.93, h0 + 0.95, 0.015), k(0.93, h1 - 0.2, 0.015), k(0.07, h1 - 0.2, 0.015)], n)
    kiste(on, WEISS, (5.4, 0.14, 4.4), (0, h1 + 0.07, -39))
    on(WEISS).tube([(0, h1, -39.6), (0, h1 + 2.8, -39.9)], 0.06, seg=6)
    kiste(on, WEISS, (2.2, 0.14, 0.2), (0, h1 + 1.6, -39.7))
    reling(on, [(-4.6, y + 2.27, -36.5), (-4.6, y + 2.27, -46), (4.6, y + 2.27, -46), (4.6, y + 2.27, -36.5)], 0.95, 0xd8dbd6, 2, 1.9, 0.018)
    # Auto des Schiffers auf dem Wohnungsdach, Ladebaum
    c = r.choice((0x9d2b26, 0x31527a, 0xb9bcbd, 0x2f3336))
    on(c).grid([[(x * 0.86, y + 2.27 + v, -43.6 + z) for x, v in ((-1, 0.25), (-1, 0.75), (-0.86, 1.0), (0.86, 1.0), (1, 0.75), (1, 0.25))] for z in (-2.1, -1.9, 1.5, 2.1)], lambda p: (p[0], p[1] - y - 2.9, 0))
    for z, nz in ((-45.7, -1), (-41.5, 1)):
        on(c).face([(-0.86, y + 2.52, z), (0.86, y + 2.52, z), (0.86, y + 3.02, z), (0.74, y + 3.27, z), (-0.74, y + 3.27, z), (-0.86, y + 3.02, z)], (0, 0, nz))
    on(GLAS).grid([[(x * 0.72, y + 2.27 + v, -43.9 + z) for x, v in ((-1, 1.0), (-0.86, 1.42), (0.86, 1.42), (1, 1.0))] for z in (-1.5, -1.1, 0.9, 1.4)], lambda p: (p[0], 0.5, 0))
    for x in (-0.8, 0.8):
        for z in (-1.35, 1.35):
            on(GUMMI).tube([(x - 0.09, y + 2.58, -43.6 + z), (x + 0.09, y + 2.58, -43.6 + z)], 0.31, seg=10)
    on(0xd9a83a).tube([(3.4, y + 2.27, -46.2), (3.4, y + 5.0, -46.2), (0.6, y + 5.6, -46.4)], 0.09, seg=6)
    on(WEISS).tube([(0, H + 1.9, 49.6), (0, H + 5.2, 49.4)], 0.05, seg=6)  # Buglicht
    on(0x4a5055).tube([(-1.1, H + 1.55, 46.6), (1.1, H + 1.55, 46.6)], 0.4, seg=10)  # Ankerwinde
    kiste(on, 0x2f7fc4, (0.06, 1.2, 1.2), (2.75, h1 - 0.7, -38.4))  # blaue Tafel
    return b


def mit_welle(b, *a):
    welle(b.on, *a)
    return b.t.skins


# Anfang am Ufer (x, z, Höhe über dem Wasser) und Mitte des Pontons; dieselben Zahlen stehen in `rhein.ts`
ANLEGER = [
    (-8053.4, 1450.2, 4.6, -8045.0, 1428.1), (-7952.3, 1492.3, 4.2, -7941.0, 1462.4), (-8149.1, 1412.9, 5.7, -8141.0, 1392.9),
    (-9524.8, -572.0, 6.1, -9502.4, -575.7), (-9535.9, -641.1, 6.1, -9516.6, -643.9), (-9549.4, -722.3, 5.9, -9528.5, -726.0),
]
FREIBORD = 0.9


def anleger(nr):
    """Ponton 22 × 6,4 m an zwei Dalben, Zugangsbrücke als Stahlfachwerk, Wartehäuschen, Schild. Genordet um die Mitte des Pontons."""
    b = Bau()
    ax, az, h, px, pz = ANLEGER[nr]
    dx, dz = ax - px, az - pz
    L, w = math.hypot(dx, dz), math.atan2(dx, dz)  # eigenes Maß: +z zum Ufer, x stromauf und stromab
    BLAU, ROSTIG, BELAG = 0x2a5078, lit('blech', 0x5f5a54), lit('holz', 0x7f7262)
    with an(b.on, w=w) as on:
        for a, c, y0, y1, m in ((11, 3.2, -0.5, FREIBORD - 0.12, BLAU), (11.08, 3.28, FREIBORD - 0.35, FREIBORD - 0.1, GUMMI)):
            kiste(on, m, (2 * a, y1 - y0, 2 * c), (0, (y0 + y1) / 2, 0))
        for i in range(44):  # Bohlen
            x = -10.95 + i * 0.498
            on(BELAG).face([(x, FREIBORD, -3.2), (x + 0.47, FREIBORD, -3.2), (x + 0.47, FREIBORD, 3.2), (x, FREIBORD, 3.2)], (0, 1, 0))
        on(0x2b2a28).face([(-11, FREIBORD - 0.03, -3.2), (11, FREIBORD - 0.03, -3.2), (11, FREIBORD - 0.03, 3.2), (-11, FREIBORD - 0.03, 3.2)], (0, 1, 0))
        G = 0xd5d9d6
        reling(on, [(-1.2, FREIBORD, 3.1), (-10.9, FREIBORD, 3.1), (-10.9, FREIBORD, -3.1), (-9.4, FREIBORD, -3.1)], 1.1, G, 4)
        reling(on, [(1.2, FREIBORD, 3.1), (10.9, FREIBORD, 3.1), (10.9, FREIBORD, -3.1), (9.4, FREIBORD, -3.1)], 1.1, G, 4)
        for x in (-8, -3, 3, 8):  # Poller und Reifen als Fender
            on(GUMMI).tube([(x - 0.3, FREIBORD, -2.75), (x - 0.3, FREIBORD + 0.45, -2.75)], 0.13, seg=8)
            on(GUMMI).tube([(x + 0.3, FREIBORD, -2.75), (x + 0.3, FREIBORD + 0.45, -2.75)], 0.13, seg=8)
            on(GUMMI).tube([(x + 0.36 * math.cos(k / 10 * TAU), 0.3 + 0.36 * math.sin(k / 10 * TAU), -3.36) for k in range(11)], 0.12, seg=6, caps=False)
        for s in (-1, 1):  # Dalben
            on(ROSTIG).tube([(s * 11.7, -6.5, 1.2), (s * 11.7, 5.2, 1.2)], 0.38, seg=12)
            on(0xe8e6de).tube([(s * 11.7, 5.2, 1.2), (s * 11.7, 5.55, 1.2)], 0.42, seg=12)
            kiste(on, STAHL, (1.3, 0.18, 1.3), (s * 11.6, FREIBORD + 0.1, 1.2))
        # Wartehäuschen mit Glaswänden und Bank
        for x in (5.2, 9.2):
            for z in (0.9, 2.7):
                on(0x3b4248).tube([(x, FREIBORD, z), (x, FREIBORD + 2.5, z)], 0.05, seg=6)
        kiste(on, 0x3b4248, (4.8, 0.12, 2.6), (7.2, FREIBORD + 2.56, 1.75))
        for f in (1, -1):
            on(0x9fb6bd).face([(5.3, FREIBORD + 0.25, 2.7 + 0.01 * f), (9.1, FREIBORD + 0.25, 2.7 + 0.01 * f), (9.1, FREIBORD + 2.3, 2.7 + 0.01 * f), (5.3, FREIBORD + 2.3, 2.7 + 0.01 * f)], (0, 0, f))
        kiste(on, BELAG, (3.4, 0.06, 0.45), (7.2, FREIBORD + 0.46, 2.3))
        for x in (5.9, 8.5):
            kiste(on, STAHL, (0.08, 0.44, 0.4), (x, FREIBORD + 0.22, 2.3))
        # Schild mit Ortsnamen über dem Zugang
        for x in (-6.2, -2.6):
            on(0x3b4248).tube([(x, FREIBORD, 2.6), (x, FREIBORD + 3.5, 2.6)], 0.06, seg=6)
        kiste(on, 0x1d4e82, (4.2, 0.95, 0.08), (-4.4, FREIBORD + 3.0, 2.6))
        for f in (1, -1):
            schrift(on, 0xf2f0ea, 'BONN', lambda u, v, f=f: (-4.4 + f * u, FREIBORD + 2.74 + v, 2.6 + 0.045 * f), (0, 0, f), 0.52)
        for k in range(12):  # Rettungsring
            on(0xd8432e if k % 3 else 0xf0ede4).tube([(-9.0 + 0.3 * math.cos(a), FREIBORD + 0.7 + 0.3 * math.sin(a), 3.0) for a in (k / 12 * TAU, (k + 1) / 12 * TAU)], 0.05, seg=6, caps=False)
        # Zugangsbrücke: Fachwerk links und rechts, Riffelbelag
        z0, z1, n = 2.4, L, max(8, round((L - 2.4) / 1.9))
        Y = lambda t: lerp(FREIBORD + 0.08, h, t)
        for i in range(n):
            a, c = i / n, (i + 1) / n
            za, zc = lerp(z0, z1, a), lerp(z0, z1, c)
            on(lit('blech', 0x7c8487)).face([(-0.95, Y(a), za), (0.95, Y(a), za), (0.95, Y(c), zc), (-0.95, Y(c), zc)], (0, 1, 0))
            on(0x3b4248).face([(-0.95, Y(a) - 0.06, za), (0.95, Y(a) - 0.06, za), (0.95, Y(c) - 0.06, zc), (-0.95, Y(c) - 0.06, zc)], (0, -1, 0))
            for s in (-1.02, 1.02):
                for v, q in ((-0.1, 0.075), (1.15, 0.06), (0.55, 0.025)):
                    on(G).tube([(s, Y(a) + v, za), (s, Y(c) + v, zc)], q, seg=5, caps=False)
                on(G).tube([(s, Y(a) - 0.1, za), (s, Y(a) + 1.15, za)], 0.045, seg=5, caps=False)
                on(G).tube([(s, Y(a) + (1.15 if i % 2 else -0.1), za), (s, Y(c) + (-0.1 if i % 2 else 1.15), zc)], 0.035, seg=4, caps=False)
        for s in (-1.02, 1.02):
            on(G).tube([(s, h - 0.1, L), (s, h + 1.15, L)], 0.05, seg=5)
        kiste(on, lit('stein', 0x9a958a), (3.4, 2.2, 1.6), (0, h - 1.2, L + 0.55))  # Widerlager am Ufer
    return b.t.skins


def tonne(farbe):
    """Fahrrinnentonne: rot und stumpf rechts, grün und spitz links."""
    b = Bau()
    on = b.on
    on(farbe).tube([(0, -0.3, 0), (0, 0.55, 0)], 0.75, seg=14)
    on(farbe).tube([(0, 0.55, 0), (0, 2.1, 0)], lambda t: lerp(0.5, 0.42 if farbe == 0xb8332b else 0.08, t), seg=12)
    on(0xe9e6dc).tube([(0, 1.2, 0), (0, 1.38, 0)], 0.45 if farbe == 0xb8332b else 0.36, seg=12)
    on(STAHL).tube([(0, 2.1, 0), (0, 2.6, 0)], 0.04, seg=5)
    on(farbe).ellipsoid((0, 2.7, 0), (0.12, 0.16, 0.12), 8, 6)
    return b.t.skins


def kilometer(zahl):
    """Kilometertafel am Ufer: weiße Tafel mit schwarzer Zahl auf zwei Pfosten."""
    b = Bau()
    on = b.on
    for x in (-0.8, 0.8):
        on(STAHL).tube([(x, -0.5, 0), (x, 3.1, 0)], 0.06, seg=6)
    kiste(on, 0xefede6, (2.6, 1.35, 0.14), (0, 2.5, 0))
    for f in (1, -1):
        schrift(on, 0x15171a, zahl, lambda u, v, f=f: (f * u, 2.08 + v, 0.076 * f), (0, 0, f), 0.82)
    return b.t.skins


MODELS = {
    'Rhein-Fahrgastschiff': lambda: mit_welle(fahrgastschiff(), 4.3, -24, 23, 45, 1, 0.8),
    'Rhein-Fahrgastschiff-liegt': lambda: fahrgastschiff().t.skins,
    'Rhein-Frachter': lambda: mit_welle(motorschiff('schuett', 0x23344a, 3), 5.7, -52, 52, 60, 2),
    'Rhein-Container': lambda: mit_welle(motorschiff('container', 0x2d4a3c, 5), 5.7, -52, 52, 60, 3),
    'Rhein-Tanker': lambda: mit_welle(motorschiff('tank', 0x20242b, 8), 5.7, -52, 52, 60, 4),
    **{f'Rhein-Anleger-{i + 1}': (lambda i=i: anleger(i)) for i in range(len(ANLEGER))},
    'Rhein-Tonne-rot': lambda: tonne(0xb8332b), 'Rhein-Tonne-gruen': lambda: tonne(0x2c7d4a), 'Rheinkilometer-651': lambda: kilometer('651'), 'Rheinkilometer-652': lambda: kilometer('652'),
}

if __name__ == '__main__':
    W.schreibe(MODELS, 'rhein.bin')
