"""Modelliert Autobahnausstattung und Stunt-Rampe für die Nähe und schreibt src/world/highway.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/autobahn.py
Plätze und einfache Quader für die Ferne stehen in `world/highway.ts` und `world/rampMesh.ts`, Schriften auf den Tafeln zeichnet das Spiel.
Fahrtrichtung der Autobahn ist x. Die Schutzplanke zeigt mit dem Profil nach -z, die Tafeln der Schilderbrücke nach -x (über z > 0).
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import export, make, scene  # noqa: E402
from baustelle import beam  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import lathe  # noqa: E402

ZINC, ZINC2, STEEL, DARK, WHITE, BLACK = 0xb9bfc4, 0x9aa1a7, 0x70777d, 0x33383d, 0xf2f3f0, 0x17181a
RED, BLUE, YELLOW, ORANGE, AMBER = 0xc22a20, 0x14499a, 0xe8b01c, 0xe8641a, 0xffa21f


def strip(on, mat, prof, x0, x1, shift=None, both=False):
    """Profil (z, y) entlang x ausziehen; `shift(x)` = (dz, faktor_y) für die Enden."""
    n = 1 if shift is None else 6
    for i in range(n):
        xa, xb = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
        P = [[(x, y * (f[1]) + (f[2] if len(f) > 2 else 0), z + f[0]) for z, y in prof] for x, f in ((xa, shift(xa) if shift else (0, 1)), (xb, shift(xb) if shift else (0, 1)))]
        for k in range(len(prof) - 1):
            dz, dy = prof[k + 1][0] - prof[k][0], prof[k + 1][1] - prof[k][1]
            nrm = (0, -dz, dy)
            q = [P[0][k], P[0][k + 1], P[1][k + 1], P[1][k]]
            on(mat(k) if callable(mat) else mat).face(q, nrm)
            if both:
                on(ZINC2).face(q, tuple(-v for v in nrm))


# ---------------------------------------------------------------- Betonschutzwand (New-Jersey-Profil)
WAND = [(0.34, 0), (0.34, 0.08), (0.17, 0.33), (0.1, 0.8), (0.07, 0.86), (-0.07, 0.86), (-0.1, 0.8), (-0.17, 0.33), (-0.34, 0.08), (-0.34, 0)]


def wall(end=False):
    t = Teile()
    on = t.on
    col = lambda k: {0: 0x86847d, 8: 0x86847d, 1: 0xa3a199, 7: 0xa3a199, 4: 0xc9c7bf}.get(k, 0xb7b5ad)  # noqa: E731
    low = [(z, y - 0.25) for z, y in ((0.34, 0), (0.34, 0.25))] + WAND[1:-1] + [(-0.34, 0), (-0.34, -0.25)]
    c2 = lambda k: 0x77756e if k in (0, len(low) - 2) else col(k - 1) if 1 <= k <= 9 else 0xb7b5ad  # noqa: E731
    x1 = 2.985
    if end:  # läuft auf der Seite +x flach aus
        strip(on, c2, low, -2.985, 0.2)
        strip(on, c2, low, 0.2, x1, lambda x: (0, 1 - 0.78 * max(0, (x - 0.2) / 2.785)))
    else:
        strip(on, c2, low, -x1, x1)
    for s in (-1, 1):  # Stirnflächen in der Fuge
        k = 0.22 if end and s > 0 else 1
        on(0x6f6d66).face([(s * x1, y * k, z) for z, y in WAND], (s, 0, 0))
    for x in (-1.5, 1.5):
        if end and x > 0:
            continue
        for s in (-1, 1):
            on(BLACK).rbox((0.5, 0.07, 0.02), (x, 0.045, s * 0.342), 0)  # Entwässerung
    for x in (-2.0, 1.0):
        if end and x > 0:
            continue
        for s in (-1, 1):  # Reflektoren
            on(DARK).rbox((0.1, 0.09, 0.03), (x, 0.66, s * 0.128), 0)
            on(AMBER).rbox((0.075, 0.06, 0.01), (x, 0.66, s * 0.146), 0)
    for x in (-2.4, 2.4):
        if end and x > 0:
            continue
        lathe(on(DARK), [(0.035, 0.86), (0.035, 0.875), (0, 0.875)], x, 0, 8)  # Transportanker
    if not end:  # Laschen über der Fuge
        on(STEEL).rbox((0.06, 0.34, 0.012), (x1 - 0.02, 0.56, 0.139), 0)
        on(STEEL).rbox((0.06, 0.34, 0.012), (x1 - 0.02, 0.56, -0.139), 0)
    return t.skins


# ---------------------------------------------------------------- Schutzplanke
HOLM = [(0.0, 0.44), (-0.055, 0.47), (-0.083, 0.51), (-0.083, 0.545), (-0.01, 0.585), (-0.01, 0.61), (-0.083, 0.65), (-0.083, 0.685), (-0.055, 0.725), (0.0, 0.755)]


def rail(end=0):
    """end = ±1: der Holm senkt sich zur Seite end·x in den Boden."""
    t = Teile()
    on = t.on
    drop = None
    if end:
        def drop(x):
            u = min(1, max(0, (x * end + 1.6) / 4.6))
            u = u * u * (3 - 2 * u)
            return 0.35 * u, 1, -0.78 * u
        strip(on, lambda k: ZINC if k % 2 else 0xc6ccd1, HOLM, -3.0, 3.0, drop, True)
    else:
        strip(on, lambda k: ZINC if k % 2 else 0xc6ccd1, HOLM, -3.0, 3.0, None, True)
    for x in (-1.5, 1.5):
        dz, _, dy = drop(x) if drop else (0, 1, 0)
        if dy < -0.3:
            continue
        # Pfosten aus Sigma-Profil mit Abstandhalter
        top = 0.74 + dy
        for w, d, ox, oz in ((0.012, 0.11, -0.03, 0.19), (0.06, 0.012, 0, 0.135), (0.06, 0.012, 0, 0.245)):
            on(ZINC2).rbox((w, top + 0.3, d), (x + ox, (top - 0.3) / 2, oz + dz), 0)
        on(STEEL).rbox((0.09, 0.2, 0.13), (x, 0.6 + dy, 0.065 + dz), 0)
        on(DARK).rbox((0.035, 0.035, 0.02), (x, 0.598 + dy, -0.022 + dz), 0)
    # Stoß mit Schrauben, Reflektor
    if end <= 0:
        for y in (0.527, 0.668):
            for x in (-2.86, -2.76):
                on(STEEL).rbox((0.026, 0.026, 0.012), (x, y, -0.088), 0)
        on(ZINC2).rbox((0.012, 0.3, 0.004), (-2.68, 0.598, -0.0855), 0)
    if not end:
        on(DARK).rbox((0.09, 0.075, 0.014), (0.0, 0.598, -0.018), 0)
        on(WHITE).rbox((0.07, 0.055, 0.01), (0.0, 0.598, -0.028), 0)
    return t.skins


# ---------------------------------------------------------------- Schilderbrücke
def gantry():
    t = Teile()
    on = t.on
    Z, LO, HI, X = 12.2, 6.25, 7.45, 0.42
    for s in (-1, 1):
        z = s * Z
        on(0xa09d95).rbox((1.5, 0.5, 1.5), (0, 0.12, z), 0.03)  # Fundament
        on(DARK).rbox((1.05, 0.05, 0.85), (0, 0.395, z), 0)
        for x in (-X, X):
            on(ZINC).rbox((0.2, HI + 0.05 - 0.4, 0.22), (x, (HI + 0.45) / 2, z), 0.015)
            for bx in (-0.14, 0.14):
                for bz in (-0.3, 0.3):
                    on(STEEL).rbox((0.05, 0.07, 0.05), (x + bx if abs(x + bx) < 0.55 else x - bx, 0.45, z + bz), 0)
        n = 6
        for k in range(n):  # Ausfachung der Stiele
            a, b = 0.5 + k * (LO - 0.5) / n, 0.5 + (k + 1) * (LO - 0.5) / n
            sx = X if k % 2 else -X
            beam(on(ZINC2), (sx, a, z), (-sx, b, z), 0.07, 0.07)
            beam(on(ZINC2), (-X, b, z), (X, b, z), 0.07, 0.07)
    for x in (-X, X):  # Gurte
        for y in (LO, HI):
            on(ZINC).rbox((0.15, 0.15, 2 * Z + 0.22), (x, y, 0), 0.01)
    n = 18
    for k in range(n):  # Fachwerk
        a, b = -Z + 2 * Z * k / n, -Z + 2 * Z * (k + 1) / n
        up = k % 2 == 0
        for x in (-X, X):
            beam(on(ZINC2), (x, LO if up else HI, a), (x, HI if up else LO, b), 0.075, 0.075)
            beam(on(ZINC2), (x, LO, b), (x, HI, b), 0.06, 0.06)
        beam(on(ZINC2), (-X if up else X, LO, a), (X if up else -X, LO, b), 0.055, 0.055, (1, 0, 0))
        beam(on(ZINC2), (-X, HI, b), (X, HI, b), 0.06, 0.06)
    # Laufsteg hinter den Tafeln
    on(STEEL).rbox((0.62, 0.05, 11.4), (0, LO + 0.11, 5.95), 0)
    for k in range(20):
        on(DARK).rbox((0.6, 0.008, 0.05), (0, LO + 0.14, 0.5 + k * 0.57), 0)
    # Tafel: Rückseite mit Rippen, Rahmen, blaue Fläche (Schrift kommt vom Spiel)
    c, w, y0, y1 = 5.9, 9.4, 5.55, 8.35
    m = (y0 + y1) / 2
    on(0x9ea3a7).rbox((0.05, y1 - y0, w), (-X - 0.24, m, c), 0.01)
    on(WHITE).face([(-X - 0.268, y, c + s * w / 2) for y, s in ((y0, -1), (y0, 1), (y1, 1), (y1, -1))], (-1, 0, 0))
    on(BLUE).face([(-X - 0.274, y, c + s * (w / 2 - 0.07)) for y, s in ((y0 + 0.07, -1), (y0 + 0.07, 1), (y1 - 0.07, 1), (y1 - 0.07, -1))], (-1, 0, 0))
    for y in (y0 + 0.35, m, y1 - 0.35):
        on(ZINC2).rbox((0.06, 0.09, w - 0.2), (-X - 0.185, y, c), 0)
    for k in range(4):
        z = c - w / 2 + 0.8 + k * (w - 1.6) / 3
        on(ZINC2).rbox((0.09, y1 - y0 - 0.2, 0.09), (-X - 0.12, m, z), 0)
        # Leuchte am Ausleger unter der Tafel
        beam(on(STEEL), (-X, LO - 0.1, z), (-X - 1.5, y0 - 0.12, z), 0.06, 0.06)
        on(DARK).rbox((0.34, 0.14, 0.95), (-X - 1.55, y0 - 0.12, z), 0.03)
        on(0xfff4d8).rbox((0.2, 0.012, 0.8), (-X - 1.5, y0 - 0.045, z), 0)
    # Steigleiter mit Rückenschutz am rechten Stiel
    z = Z + 0.16
    for x in (-0.2, 0.2):
        on(STEEL).rbox((0.04, 4.2, 0.04), (x, 4.5, z + 0.12), 0)
    for k in range(14):
        on(STEEL).rbox((0.4, 0.03, 0.03), (0, 2.6 + k * 0.29, z + 0.12), 0)
    on(0x8d9297).rbox((0.4, 0.62, 0.26), (0.5, 1.5, Z + 0.2), 0.02)  # Schaltkasten
    return t.skins


# ---------------------------------------------------------------- Leitpfosten, Notrufsäule
def post():
    t = Teile()
    on = t.on
    w, d = 0.075, 0.05
    for a, b, c in ((-0.15, 0.68, WHITE), (0.68, 0.93, BLACK)):
        on(c).rbox((d * 2, b - a, w * 2), (0, (a + b) / 2, 0), 0)
    on(WHITE).face([(-d, 0.93, -w), (-d, 0.93, w), (d, 1.05, w), (d, 1.05, -w)], (-1, 1, 0))  # schräge Kappe
    on(WHITE).face([(d, 0.93, -w), (d, 0.93, w), (d, 1.05, w), (d, 1.05, -w)], (1, 0, 0))
    for s in (-1, 1):
        on(WHITE).face([(-d, 0.93, s * w), (d, 0.93, s * w), (d, 1.05, s * w)], (0, 0, s))
        on(0xdfe6ea).rbox((0.008, 0.18, 0.055), (s * (d + 0.003), 0.805, 0), 0)
    return t.skins


def sos():
    t = Teile()
    on = t.on
    on(0xa09d95).rbox((0.7, 0.16, 0.6), (0, 0.02, 0), 0.02)
    on(DARK).rbox((0.4, 0.06, 0.3), (0, 0.13, 0), 0)
    on(ORANGE).rbox((0.36, 1.5, 0.26), (0, 0.9, 0), 0.05)
    on(ORANGE).rbox((0.46, 0.09, 0.36), (0, 1.69, 0), 0.04)
    on(WHITE).rbox((0.3, 0.26, 0.012), (0, 1.47, -0.132), 0.0)
    t.text(BLACK, lambda u, v, o=0.0: (-u, v, -0.139 - o), 'SOS', 0, 1.47, 0.15)
    on(DARK).rbox((0.25, 0.5, 0.012), (0, 1.03, -0.132), 0)  # Klappe
    on(ZINC).rbox((0.03, 0.16, 0.03), (0.09, 1.03, -0.15), 0)
    for k in range(4):
        on(BLACK).rbox((0.16, 0.012, 0.008), (0, 0.55 + k * 0.03, -0.132), 0)
    for s in (-1, 1):
        t.text(WHITE, lambda u, v, o=0.0, s=s: (s * (0.182 + o), v, -s * u), 'SOS', 0, 1.35, 0.13)
    on(0x1d2733).rbox((0.4, 0.03, 0.3), (0, 1.8, 0.0), 0)  # Solarfeld
    beam(on(ZINC), (0, 1.72, 0), (0, 1.8, 0), 0.06, 0.06)
    beam(on(ZINC), (0.14, 1.72, 0.1), (0.14, 2.5, 0.1), 0.02, 0.02)
    return t.skins


# ---------------------------------------------------------------- Stunt-Rampe
def ramp():
    """Holzrampe 14 × 6 × 3,2 m (Absprung bei +z), Maße wie in world/ramps.ts; die Fahrfläche liegt genau auf der Rampenhöhe."""
    t = Teile()
    on = t.on
    r = random.Random(5)
    L, W, H = 7.0, 3.0, 3.2
    y = lambda z: H * (z + L) / (2 * L)  # noqa: E731
    WOOD = [0xb98d58, 0xa97d4b, 0xc09a66, 0x9c7242, 0xb0864f]
    n = 40
    for k in range(n):  # Bohlen quer
        a, b = -L + 2 * L * k / n, -L + 2 * L * (k + 1) / n - 0.02
        c = WOOD[r.randrange(5)]
        if k >= n - 3:
            c = YELLOW if k % 2 else 0x22211f
        o = r.uniform(0, 0.05)
        A, B = (y(a), a), (y(b), b)
        on(c).face([(-W - o, A[0], A[1]), (W + o, A[0], A[1]), (W + o, B[0], B[1]), (-W - o, B[0], B[1])], (0, 1, -0.2))
        for s in (-1, 1):
            x = s * (W + o)
            on(0x7d5a33).face([(x, A[0], A[1]), (x, B[0], B[1]), (x, B[0] - 0.07, B[1]), (x, A[0] - 0.07, A[1])], (s, 0, 0))
        on(0x6d4d2a).face([(-W - o, B[0], B[1]), (W + o, B[0], B[1]), (W + o, B[0] - 0.07, B[1]), (-W - o, B[0] - 0.07, B[1])], (0, 0, 1))
    # Pfeile auf der Fahrbahn und abgefahrene Spur
    for z0 in (-3.6, -0.4, 2.8):
        for s in (-1, 1):
            q = [(0, z0 + 1.3), (0, z0 + 0.65), (s * 1.6, z0 - 0.65), (s * 1.6, z0)]
            on(0xf0ead8).face([(x, y(z) + 0.012, z) for x, z in q], (0, 1, 0))
    for s in (-1, 1):
        for k in range(14):
            z = -6.9 + k * 0.92
            on(0x4a3a28).face([(x, y(zz) + 0.008, zz) for x, zz in ((s * 0.86, z), (s * 1.12, z), (s * 1.12, z + r.uniform(0.4, 0.85)), (s * 0.86, z + r.uniform(0.4, 0.85)))], (0, 1, 0))
    on(STEEL).rbox((2 * W + 0.1, 0.09, 0.1), (0, H - 0.05, L), 0.0)  # Absprungkante
    on(STEEL).face([(-W, y(-L) + 0.006, -L - 0.25), (W, y(-L) + 0.006, -L - 0.25), (W, y(-L + 0.4) + 0.006, -L + 0.4), (-W, y(-L + 0.4) + 0.006, -L + 0.4)], (0, 1, 0))  # Auffahrblech
    # Verkleidung der Seiten: liegende Bretter, oben dem Gefälle nach geschnitten
    h = 0.26
    for s in (-1, 1):
        x = s * (W - 0.2)
        for k in range(-3, 12):
            a, b = k * h, k * h + h - 0.018
            z0 = max(-L, a / H * 2 * L - L + 0.35)
            if b > H - 0.12:
                b = H - 0.12
            if b <= a or z0 >= L:
                continue
            z1 = max(-L, b / H * 2 * L - L + 0.35)
            on(WOOD[r.randrange(5)]).face([(x, a, z0), (x, b, min(z1, L)), (x, b, L - 0.1), (x, a, L - 0.1)], (s, 0, 0))
        on(0x3a2c1c).face([(x - s * 0.05, -0.8, -L), (x - s * 0.05, 0, -L), (x - s * 0.05, H - 0.1, L - 0.1), (x - s * 0.05, -0.8, L - 0.1)], (s, 0, 0))
        # Rahmen davor
        for z in (-3.5, -1.0, 1.5, 4.0, 6.85):
            beam(on(0x7d5a33), (s * (W - 0.08), -1.0, z), (s * (W - 0.08), y(z) - 0.08, z), 0.14, 0.14, (0, 0, 1))
        beam(on(0x8a6438), (s * (W - 0.08), y(-L + 0.3) - 0.15, -L + 0.3), (s * (W - 0.08), H - 0.17, L), 0.1, 0.18)
        for z0, z1 in ((-1.0, 1.5), (1.5, 4.0), (4.0, 6.85)):
            beam(on(0x916a3c), (s * (W - 0.02), 0.1, z0), (s * (W - 0.02), y(z1) - 0.3, z1), 0.05, 0.13)
        # Namenstafel vor den Streben
        on(0xefe9da).rbox((0.05, 0.78, 3.1), (s * (W + 0.06), 1.35, 4.25), 0.01)
        for e in (-1, 1):
            on(RED).rbox((0.056, 0.07, 3.1), (s * (W + 0.06), 1.35 + e * 0.355, 4.25), 0)
        t.text(RED, lambda u, v, o=0.0, s=s: (s * (W + 0.086 + o), v, 4.25 - s * u), 'STUNT', 0, 1.35, 0.5)
    # Stirn am Absprung
    for k in range(-3, 12):
        a, b = k * h, min(k * h + h - 0.018, H - 0.1)
        if b > a:
            on(WOOD[r.randrange(5)]).face([(-W + 0.15, a, L - 0.1), (W - 0.15, a, L - 0.1), (W - 0.15, b, L - 0.1), (-W + 0.15, b, L - 0.1)], (0, 0, 1))
    on(0x3a2c1c).face([(-W + 0.15, -0.8, L - 0.14), (W - 0.15, -0.8, L - 0.14), (W - 0.15, H - 0.1, L - 0.14), (-W + 0.15, H - 0.1, L - 0.14)], (0, 0, 1))
    beam(on(0x916a3c), (-W + 0.2, 0.1, L), (W - 0.2, 2.5, L), 0.13, 0.05, (0, 0, 1))
    beam(on(0x916a3c), (W - 0.2, 0.1, L), (-W + 0.2, 2.5, L), 0.13, 0.05, (0, 0, 1))
    # Warnbrett schwarz-gelb
    on(YELLOW).rbox((5.7, 0.34, 0.05), (0, 2.75, L + 0.03), 0)
    for k in range(9):
        x = -2.6 + k * 0.62
        on(0x22211f).face([(x, 2.58, L + 0.058), (x + 0.3, 2.58, L + 0.058), (x + 0.55, 2.92, L + 0.058), (x + 0.25, 2.92, L + 0.058)], (0, 0, 1))
    # Fahnen an den Ecken, Reifenstapel am Fuß
    for s in (-1, 1):
        x = s * (W + 0.12)
        beam(on(ZINC), (x, 1.2, L - 0.3), (x, 5.4, L - 0.3), 0.05, 0.05)
        col = 0xd23a2a if s < 0 else YELLOW
        rows = [[(x + 0.09 * math.sin(k * 1.25), yy - 0.012 * k * k, L - 0.33 - k * 0.2) for k in range(7)] for yy in (4.75, 5.35)]
        for f in (-1, 1):  # zwei Seiten mit Abstand: deckungsgleiche Flächen verwirft Blender
            on(col).grid([[(px + f * 0.005, py, pz) for px, py, pz in q] for q in rows], (f, 0, 0))
        for i, (tz, m) in enumerate(((-L + 0.35, 2), (L - 1.0, 3))):
            for k in range(m):
                lathe(on(0x26272a if k % 2 == 0 or i else 0xe9e4d6), [(0.2, 0.02), (0.36, 0.0), (0.41, 0.06), (0.41, 0.17), (0.36, 0.23), (0.2, 0.21), (0.2, 0.02)], s * (W + 0.62) + r.uniform(-0.04, 0.04), tz + r.uniform(-0.04, 0.04), 14, 0.23 * k - 0.05)
    return t.skins


MODELS = {'Schutzwand': (wall, 9000), 'Schutzwand-Ende': (lambda: wall(True), 9000), 'Schutzplanke': (rail, 9000), 'Planke-Ende-R': (lambda: rail(1), 9000), 'Planke-Ende-L': (lambda: rail(-1), 9000),
          'Schilderbruecke': (gantry, 2400), 'Leitpfosten': (post, 20000), 'Notrufsaeule': (sos, 12000), 'Stunt-Rampe': (ramp, 4000)}


def main():
    sc = scene()
    models = {}
    for name, (build, scale) in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': scale}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('HW_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'highway.bin'))
    print('BAHN', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
