"""Modelliert Strand, Pier und Promenade für die Nähe und schreibt src/world/beach.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/strand.py
Plätze und einfache Quader für die Ferne stehen in `world/beach.ts` und `world/wild.ts`, die Badegäste sind Spielfiguren (`world/beachLife.ts`).
Weiße Teile mit `-Farbe` im Namen färbt das Spiel ein (`Furniture.tint`). Ursprung: Mitte am Boden, Vorderseite nach +z; Pierstück längs z.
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
from ufer import ring_buoy, rowboat  # noqa: E402

WHITE, CREAM, DARK, BLACK, STEEL, ZINC = 0xf4f2ea, 0xe9e2d0, 0x33383d, 0x1b1c1e, 0x80878d, 0xb4babf
RED, ROPE, GLASS, SAND = 0xc8352a, 0xcdb98c, 0x22333c, 0xd9c08c
DECK = [0xa38a66, 0x978060, 0xad9470, 0x8d7657, 0xa08763]
OLD, OLD2 = 0x6f5b43, 0x5a4934
PIER = 86 / 14  # Länge eines Pierstücks wie in wild.ts


def cloth(on, mat, rows, n, back=None, d=0.008):
    """Dünner Stoff mit zwei Seiten; die Rückseite liegt `d` dahinter (deckungsgleiche Flächen verwirft Blender)."""
    on(mat).grid(rows, n)
    ln = math.sqrt(sum(c * c for c in n))
    on(back or mat).grid([[tuple(p[i] - n[i] / ln * d for i in range(3)) for p in r] for r in rows], tuple(-c for c in n))


# ---------------------------------------------------------------- Sonnenschirm, Handtuch, Liege
def canopy(on, mat, keep, y=2.12, r=1.32, h=0.5, n=8):
    """Bespannung aus acht Bahnen; `keep(k)` wählt die Bahnen, dazu der Volant am Rand."""
    def pt(a, u):
        sag = 1 - 0.045 * u * math.sin((a * n / TAU % 1) * math.pi)  # zwischen den Streben hängt der Stoff durch
        return (r * u * sag * math.cos(a), y + h * (1 - u ** 1.7) - (0.05 * u * u * math.sin((a * n / TAU % 1) * math.pi)), r * u * sag * math.sin(a))
    for k in range(n):
        if not keep(k):
            continue
        a0 = k / n * TAU
        aa = [a0 + j / 4 * TAU / n for j in range(5)]
        rows = [[pt(a, u) for a in aa] for u in (0.03, 0.35, 0.7, 1.0)]
        cloth(on, mat, rows, (0, 1, 0), 0xd6d1c4 if mat == WHITE else 0xd4d4d4, 0.012)
        rim = rows[-1]
        low = [(p[0] * 1.012, p[1] - (0.09 if j % 2 else 0.13), p[2] * 1.012) for j, p in enumerate(rim)]
        mid = a0 + TAU / n / 2
        cloth(on, mat, [rim, low], (math.cos(mid), 0, math.sin(mid)))


def parasol():
    t = Teile()
    on = t.on
    canopy(on, WHITE, lambda k: k % 2 == 0)
    on(WHITE).tube([(0, -0.3, 0), (0, 1.25, 0)], 0.024, seg=8)
    on(0xd8dbdc).tube([(0, 1.2, 0), (0, 2.62, 0)], 0.018, seg=8)
    on(DARK).tube([(0, 1.18, 0), (0, 1.3, 0)], 0.032, seg=8)
    on(DARK).rbox((0.09, 0.03, 0.02), (0.05, 1.24, 0), 0)
    lathe(on(WHITE), [(0.035, 2.6), (0.03, 2.66), (0.012, 2.72), (0, 2.73)], seg=8)
    for k in range(8):
        a = k / 8 * TAU
        on(STEEL).tube([(0.02 * math.cos(a), 2.58, 0.02 * math.sin(a)), (0.66 * math.cos(a), 2.44, 0.66 * math.sin(a)), (1.29 * math.cos(a), 2.12, 1.29 * math.sin(a))], 0.007, seg=3)
        on(STEEL).tube([(0.02 * math.cos(a), 1.95, 0.02 * math.sin(a)), (0.6 * math.cos(a), 2.43, 0.6 * math.sin(a))], 0.006, seg=3)
    r = random.Random(3)
    rows = [[(q * math.cos(a) * (1 + 0.12 * math.sin(3 * a)), y, q * math.sin(a) * (1 + 0.12 * math.sin(3 * a))) for a in [k / 12 * TAU for k in range(13)]] for q, y in ((0.4, -0.06), (0.27, 0.05), (0.12, 0.13), (0.02, 0.14))]
    on(SAND).grid(rows, (0, 1, 0))  # angehäufter Sand am Fuß
    # Strandtasche, Kühlbox, Badelatschen
    x, z = 0.42, -0.35
    on(0x3a7fb0).rbox((0.42, 0.26, 0.28), (x, 0.13, z), 0.03)
    on(WHITE).rbox((0.44, 0.07, 0.3), (x, 0.29, z), 0.025)
    on(WHITE).tube([(x - 0.18, 0.3, z), (x - 0.18, 0.4, z), (x + 0.18, 0.4, z), (x + 0.18, 0.3, z)], 0.012, seg=5)
    x, z = -0.42, -0.3
    on(0xe0b45a).rbox((0.4, 0.28, 0.16), (x, 0.14, z), 0.04, 0.12)
    for s in (-1, 1):
        on(0x8a5a2c).tube([(x - 0.12, 0.26, z + s * 0.07), (x - 0.07, 0.43, z + s * 0.08), (x + 0.07, 0.43, z + s * 0.08), (x + 0.12, 0.26, z + s * 0.07)], 0.01, seg=5)
    on(0xf0efe8).tube([(x + 0.05, 0.28, z - 0.02), (x + 0.12, 0.33, z)], 0.045, seg=7)
    for s in (0, 1):
        on(0xe5672c).rbox((0.09, 0.025, 0.25), (-0.12 + s * 0.13, 0.02, 0.35 + 0.05 * s + r.uniform(0, 0.03)), 0.01)
    return t.skins


def parasol_cloth():
    t = Teile()
    canopy(t.on, 0xffffff, lambda k: k % 2 == 1)
    return t.skins


def towel():
    t = Teile()
    on = t.on
    W, L = 0.45, 1.0
    f = lambda x, z: 0.035 + 0.012 * math.sin(z * 5 + x * 3) + 0.01 * math.sin(x * 9) + (0.02 if abs(z) > 0.95 else 0)  # noqa: E731
    cuts = [-L, -0.86, -0.78, -0.5, -0.42, -0.1, 0.1, 0.42, 0.5, 0.78, 0.86, L]
    for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
        rows = [[(x, f(x, z), z) for x in (-W, -W / 2, 0, W / 2, W)] for z in (a, b)]
        on(0x8f8f8f if i in (1, 9) else 0xc4c4c4 if i in (3, 7, 5) else 0xffffff).grid(rows, (0, 1, 0))
    for s in (-1, 1):
        on(0xd0d0d0).grid([[(s * W, f(s * W, z), z) for z in cuts], [(s * W, -0.03, z) for z in cuts]], (s, 0, 0))
        on(0xd0d0d0).grid([[(x, f(x, s * L), s * L) for x in (-W, 0, W)], [(x, -0.03, s * L) for x in (-W, 0, W)]], (0, 0, s))
        for k in range(16):  # Fransen
            x = -W + 0.03 + k * (2 * W - 0.06) / 15
            on(0xe8e8e8).face([(x - 0.012, 0.03, s * L), (x + 0.012, 0.03, s * L), (x + 0.008, 0.005, s * (L + 0.05)), (x - 0.008, 0.005, s * (L + 0.05))], (0, 1, 0))
    return t.skins


def lounger():
    """Holzliege 0,7 × 1,9 m mit Polster, Kopfteil (nach -z) hochgestellt."""
    t = Teile()
    on = t.on
    wood = 0xb98f5c
    for s in (-1, 1):
        beam(on(wood), (s * 0.32, 0.27, -0.25), (s * 0.32, 0.27, 0.95), 0.05, 0.07)
        beam(on(wood), (s * 0.32, 0.29, -0.25), (s * 0.32, 0.72, -0.9), 0.045, 0.06)
        for z in (-0.2, 0.85):
            beam(on(wood), (s * 0.32, -0.05, z), (s * 0.32, 0.25, z), 0.06, 0.06, (0, 0, 1))
        beam(on(wood), (s * 0.3, 0.05, -0.75), (s * 0.3, 0.6, -0.72), 0.04, 0.04, (0, 0, 1))
        beam(on(wood), (s * 0.3, 0.06, -0.75), (s * 0.3, 0.06, -0.2), 0.04, 0.04)
    for k in range(7):
        on(wood).rbox((0.66, 0.025, 0.1), (0, 0.31, -0.12 + k * 0.17), 0.0)
    on(WHITE).rbox((0.6, 0.075, 1.14), (0, 0.36, 0.36), 0.03)
    rows = [[(x, 0.39 + u * 0.66 * 0.68 + o, -0.23 - u * 0.68) for x in (-0.3, 0.3)] for u, o in ((0, 0.0), (0.5, 0.012), (1, 0.0))]
    on(WHITE).grid(rows, (0, 1, 0.6))
    low = [[(x, y - 0.07, z - 0.04) for x, y, z in r] for r in rows]
    on(CREAM).grid(low, (0, -1, -0.6))
    for i in (0, 1):
        on(CREAM).grid([[r[i] for r in rows], [r[i] for r in low]], (-1 if i == 0 else 1, 0, 0))
    on(CREAM).face([rows[2][0], rows[2][1], low[2][1], low[2][0]], (0, 1, -1))
    on(0x5fb0c8).rbox((0.44, 0.09, 0.2), (0, 0.83, -0.76), 0.035, 0.6)
    for z in (0.05, 0.45, 0.8):
        on(0xd6d2c6).rbox((0.605, 0.004, 0.012), (0, 0.4, z), 0)
    return t.skins


# ---------------------------------------------------------------- Volleyballnetz, Rettungsturm
def volleyball():
    t = Teile()
    on = t.on
    H0, H1 = 1.62, 2.43
    for s in (-1, 1):
        x = s * 4.5
        on(0x2f6fb5).tube([(x, -0.2, 0), (x, 1.75, 0)], 0.085, seg=10)  # Prallschutz
        on(STEEL).tube([(x, 1.7, 0), (x, 2.55, 0)], 0.045, seg=8)
        lathe(on(DARK), [(0.055, 2.55), (0.055, 2.59), (0, 2.6)], x, 0, 8)
        for z in (-1.5, 1.5):  # Abspannung
            on(ROPE).tube([(x, 2.45, 0), (x + s * 1.1, 0.02, z)], 0.008, seg=3)
            on(0xe8641a).rbox((0.05, 0.12, 0.05), (x + s * 1.1, 0.03, z), 0)
    sag = lambda x: -0.05 * (1 - (x / 4.4) ** 2)  # noqa: E731
    xs = [-4.4 + k * 0.4 for k in range(23)]
    for f in (-1, 1):
        for y, h, m in ((H1, 0.08, 0xf2d21e), (H0 + 0.05, 0.05, 0xf2d21e)):
            on(m).grid([[(x, y + sag(x), f * 0.006) for x in xs[::2]], [(x, y - h + sag(x), f * 0.006) for x in xs[::2]]], (0, 0, f))
        for s in (-1, 1):
            on(0xf2d21e).face([(s * 4.4, H0, f * 0.006), (s * 4.34, H0, f * 0.006), (s * 4.34, H1, f * 0.006), (s * 4.4, H1, f * 0.006)], (0, 0, f))
        for x in xs[1:-1]:
            on(0x2b2e31).face([(x - 0.008, H0 + sag(x), f * 0.003), (x + 0.008, H0 + sag(x), f * 0.003), (x + 0.008, H1 - 0.06 + sag(x), f * 0.003), (x - 0.008, H1 - 0.06 + sag(x), f * 0.003)], (0, 0, f))
        for k in range(1, 7):
            y = H0 + 0.05 + k * 0.1
            on(0x2b2e31).grid([[(x, y + 0.007 + sag(x), f * 0.003) for x in xs[::2]], [(x, y - 0.007 + sag(x), f * 0.003) for x in xs[::2]]], (0, 0, f))
    for s in (-1, 1):
        for y in (H0 + 0.05, H1 - 0.03):
            on(ROPE).tube([(s * 4.4, y, 0), (s * 4.5, y + 0.03, 0)], 0.01, seg=4)
    return t.skins


def tower():
    """Rettungsturm: Kabine 2,8 m auf Pfählen, umlaufende Plattform 3,6 m in 2,6 m Höhe, Rampe nach +z, Fahne."""
    t = Teile()
    on = t.on
    B = 2.7
    for sx in (-1, 1):
        for sz in (-1, 1):
            on(OLD).tube([(sx * 1.4, -0.6, sz * 1.4), (sx * 1.3, B, sz * 1.3)], 0.11, seg=8)
        beam(on(OLD2), (sx * 1.38, 0.5, -1.38), (sx * 1.32, 2.4, 1.32), 0.05, 0.13)
        beam(on(OLD2), (sx * 1.38, 0.5, 1.38), (sx * 1.32, 2.4, -1.32), 0.05, 0.13)
    beam(on(OLD2), (-1.38, 0.5, -1.38), (1.32, 2.4, -1.32), 0.13, 0.05)
    beam(on(OLD2), (1.38, 0.5, -1.38), (-1.32, 2.4, -1.32), 0.13, 0.05)
    for z in (-1.3, 0, 1.3):
        beam(on(OLD), (-1.8, B - 0.1, z), (1.8, B - 0.1, z), 0.12, 0.14)
    for k in range(18):
        on(DECK[k % 5]).rbox((3.6, 0.05, 0.185), (0, B + 0.015, -1.7 + k * 0.2), 0)
    # Geländer (Öffnung vorn für die Rampe rechts)
    top = B + 1.0
    posts = [(-1.75, -1.75), (0, -1.75), (1.75, -1.75), (-1.75, 0), (1.75, 0), (-1.75, 1.75), (0.35, 1.75), (1.75, 1.75)]
    for x, z in posts:
        on(WHITE).rbox((0.08, 1.02, 0.08), (x, B + 0.53, z), 0)
    for a, b in (((-1.75, -1.75), (1.75, -1.75)), ((-1.75, -1.75), (-1.75, 1.75)), ((1.75, -1.75), (1.75, 1.75)), ((-1.75, 1.75), (0.35, 1.75))):
        for y, w in ((top + 0.05, 0.1), (B + 0.55, 0.05)):
            beam(on(WHITE), (a[0], y, a[1]), (b[0], y, b[1]), w, 0.05)
    # Rampe
    for x in (0.45, 1.65):
        beam(on(OLD), (x, B - 0.08, 1.8), (x, -0.2, 4.6), 0.09, 0.14)
        beam(on(WHITE), (x, B + 0.95, 1.8), (x, 0.85, 4.45), 0.06, 0.06)
        for u in (0.33, 0.66, 0.97):
            z, y = 1.8 + 2.7 * u, B - 0.05 - 2.65 * u
            on(WHITE).rbox((0.06, 0.95, 0.06), (x, y + 0.5, z), 0)
    for k in range(13):
        z, y = 1.9 + k * 0.205, B - 0.05 - k * 0.2
        on(DECK[(k * 3) % 5]).rbox((1.2, 0.045, 0.17), (1.05, y + 0.02, z), 0, 0.72)
    # Kabine: stehende Bretter, rot mit weißem Band
    w, y0, y1 = 1.05, B + 0.04, B + 1.95
    r = random.Random(4)
    for s in (-1, 1):
        for axis in (0, 1):
            n = 14
            for k in range(n):
                a, b = -w + 2 * w * k / n, -w + 2 * w * (k + 1) / n - 0.012
                c = (0xcf3d2f, 0xc4382b, 0xd84838)[r.randrange(3)]
                q = [(a, y0), (b, y0), (b, y1), (a, y1)]
                on(c).face([((u, y, s * w) if axis else (s * w, y, u)) for u, y in q], (0, 0, s) if axis else (s, 0, 0))
            on(0x7c211a).face([((u, y, s * (w - 0.006)) if axis else (s * (w - 0.006), y, u)) for u, y in ((-w, y0), (w, y0), (w, y1), (-w, y1))], (0, 0, s) if axis else (s, 0, 0))
            # Fenster mit hochgeklapptem Laden
            on(GLASS).face([((u, y, s * (w + 0.012)) if axis else (s * (w + 0.012), y, u)) for u, y in ((-0.62, B + 0.95), (0.62, B + 0.95), (0.62, B + 1.6), (-0.62, B + 1.6))], (0, 0, s) if axis else (s, 0, 0))
            for u, y, pw, ph in ((0, B + 0.92, 1.4, 0.07), (0, B + 1.63, 1.4, 0.07), (-0.66, B + 1.28, 0.07, 0.76), (0.66, B + 1.28, 0.07, 0.76), (0, B + 1.28, 0.05, 0.7)):
                on(WHITE).rbox((pw, ph, 0.05) if axis else (0.05, ph, pw), (u, y, s * (w + 0.02)) if axis else (s * (w + 0.02), y, u), 0)
            if not (axis and s > 0):
                a, b = (B + 1.66, w + 0.05), (B + 1.86, w + 0.62)
                pts = [(-0.68, *a), (0.68, *a), (0.68, *b), (-0.68, *b)]
                q = [((u, y, s * o) if axis else (s * o, y, u)) for u, y, o in pts]
                cloth(on, WHITE, [[q[0], q[1]], [q[3], q[2]]], (0, 1, 0), None, 0.02)
    for sx in (-1, 1):
        for sz in (-1, 1):
            on(WHITE).rbox((0.1, y1 - y0, 0.1), (sx * w, (y0 + y1) / 2, sz * w), 0)
    # Dach: flache Pyramide mit Blechtafel
    e, ya, yb = 1.72, y1 + 0.02, y1 + 0.62
    for k in range(4):
        a = k * TAU / 4
        c, s = round(math.cos(a)), round(math.sin(a))
        R = lambda u, v: (c * u - s * v, s * u + c * v)  # noqa: E731,B023
        p, q = R(e, -e), R(e, e)
        on(0xe7e4da).face([(p[0], ya, p[1]), (q[0], ya, q[1]), (0, yb, 0)], (c, 1.5, s))
        on(0x9d998e).face([(p[0], ya, p[1]), (q[0], ya, q[1]), (0, ya, 0)], (0, -1, 0))
        p2, q2 = R(e + 0.004, -e), R(e + 0.004, e)
        on(RED).face([(p2[0], ya - 0.1, p2[1]), (q2[0], ya - 0.1, q2[1]), (q2[0], ya + 0.02, q2[1]), (p2[0], ya + 0.02, p2[1])], (c, 0, s))
        for j in (-1, 1):  # Kreuz im Kreis auf der Schmalseite wäre zu klein: rote Sparren
            m = R(e * 0.98, j * e * 0.5)
            on(RED).tube([(m[0], ya + 0.03, m[1]), (m[0] * 0.5, (ya + yb) / 2 + 0.02, m[1] * 0.5)], 0.018, seg=4)
    on(WHITE).tube([(0, yb - 0.1, 0), (0, yb + 1.7, 0)], 0.03, seg=6)
    for y, col in ((yb + 1.4, 0xd23a2a), (yb + 1.13, 0xf2c81e)):
        rows = [[(0.03 + k * 0.13, y + d - 0.008 * k * k, 0.07 * math.sin(k * 1.1)) for k in range(7)] for d in (0, 0.27)]
        cloth(on, col, rows, (0, 0, 1))
    # Rettungsring, Brett, Schild
    ring_buoy(on, (1.84, B + 0.6, -0.8), 0.27, 'x', 0.055)
    on(0xf0b52a).rbox((0.5, 1.75, 0.07), (-1.93, B - 0.6, 0.6), 0.03)
    on(RED).rbox((0.52, 0.12, 0.075), (-1.93, B - 0.3, 0.6), 0)
    on(WHITE).rbox((1.94, 0.5, 0.04), (-0.7, B + 0.56, 1.82), 0.01)  # Tafeln am Geländer
    t.text(RED, lambda u, v, o=0.0: (u, v, 1.842 + o), 'RETTUNG', -0.7, B + 0.56, 0.36)
    on(WHITE).rbox((0.04, 0.5, 1.7), (1.82, B + 0.56, 0.8), 0.01)
    t.text(RED, lambda u, v, o=0.0: (1.842 + o, v, 0.8 - u), 'RETTUNG', 0, B + 0.56, 0.33)
    return t.skins


# ---------------------------------------------------------------- Strandkiosk
def kiosk():
    """Kiosk 4,4 × 3,4 × 2,7 m: Fensterfront nach +z, Tresen, Dach mit Überstand, Reklame; Bretterwand und Markise sind eigene Modelle."""
    t = Teile()
    on = t.on
    r = random.Random(6)
    Z = 1.76
    # Eckpfosten, Sockel
    for sx in (-1, 1):
        for sz in (-1, 1):
            on(WHITE).rbox((0.16, 2.72, 0.16), (sx * 2.2, 1.36, sz * 1.72), 0.01)
    on(0x6a5a48).rbox((4.56, 0.22, 3.56), (0, 0.06, 0), 0.0)
    # Verkaufsfenster: dunkle Öffnung mit Regal voller Flaschen und Gläser
    on(0x2a211a).face([(-1.75, 1.0, Z + 0.012), (1.75, 1.0, Z + 0.012), (1.75, 2.2, Z + 0.012), (-1.75, 2.2, Z + 0.012)], (0, 0, 1))
    for y in (1.36, 1.74):
        on(0x9c7746).rbox((3.4, 0.03, 0.09), (0, y, Z + 0.05), 0)
        x = -1.62
        while x < 1.62:
            c = (0x3f8f4e, 0xc8352a, 0xe8a02c, 0x4aa3c8, 0xf0efe8, 0x7a3a20)[r.randrange(6)]
            h = r.uniform(0.13, 0.24)
            on(c).rbox((0.06, h, 0.05), (x, y + 0.015 + h / 2, Z + 0.05), 0)
            if h > 0.17:
                on(c).rbox((0.026, 0.05, 0.026), (x, y + 0.04 + h, Z + 0.05), 0)
            x += r.uniform(0.09, 0.17)
    for w, h, x, y in ((3.7, 0.1, 0, 2.24), (0.1, 1.3, -1.8, 1.6), (0.1, 1.3, 1.8, 1.6), (0.07, 1.2, 0, 1.6)):
        on(WHITE).rbox((w, h, 0.1), (x, y, Z + 0.04), 0)
    # Tresen
    on(0xb98a55).rbox((3.9, 0.07, 0.56), (0, 1.05, 2.36), 0.015)
    for k in range(20):
        on(DECK[(k * 2) % 5]).rbox((0.18, 0.96, 0.03), (-1.85 + k * 0.195, 0.52, 2.5), 0)
    for s in (-1, 1):
        on(OLD).rbox((0.05, 1.0, 0.44), (s * 1.93, 0.5, 2.3), 0)
    # Auf dem Tresen: Serviettenspender, Becher, Senf und Ketchup, Glas mit Strohhalmen, Früchteschale
    on(ZINC).rbox((0.2, 0.14, 0.12), (-1.5, 1.16, 2.35), 0.01)
    for x, c in ((-1.2, 0xd23a2a), (-1.1, 0xf0c22a)):
        lathe(on(c), [(0.035, 0), (0.035, 0.13), (0.012, 0.17), (0, 0.2)], x, 2.32, 8, 1.085)
    for k in range(3):
        lathe(on(WHITE), [(0.032, 0), (0.042, 0.13), (0.036, 0.13), (0.03, 0.02), (0, 0.02)], 1.05 + k * 0.12, 2.35, 8, 1.085)
    lathe(on(0xc9a06a), [(0.08, 0), (0.17, 0.09), (0.15, 0.09), (0.05, 0.02), (0, 0.02)], 1.62, 2.34, 12, 1.085)
    for a, c in ((0, 0xf0932a), (2.1, 0xe5c52c), (4.2, 0xc83a2c)):
        on(c).ellipsoid((1.62 + 0.065 * math.cos(a), 1.17, 2.34 + 0.065 * math.sin(a)), (0.055, 0.055, 0.055), 8, 6)
    # Dach: Bretter mit Reet darüber
    for k in range(3):
        o = 0.52 - k * 0.17
        y = 2.74 + k * 0.15
        for side, (hw, hd) in enumerate(((2.2 + o, 1.7 + o),)):
            ring = [(-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd)]
            ins = [(x * 0.86, z * 0.8) for x, z in ring]
            for i in range(4):
                a, b, c, d = ring[i], ring[(i + 1) % 4], ins[(i + 1) % 4], ins[i]
                nx, nz = (b[1] - a[1]), -(b[0] - a[0])
                ln = math.hypot(nx, nz)
                n = 16
                for j in range(n):  # ausgefranste Halme am Rand
                    u0, u1 = j / n, (j + 1) / n
                    P = lambda q, w, u: q[0] + (w[0] - q[0]) * u  # noqa: E731
                    Q = lambda q, w, u: q[1] + (w[1] - q[1]) * u  # noqa: E731
                    dy = r.uniform(0.0, 0.07)
                    col = (0xc2a264, 0xb39355, 0xcdb077)[r.randrange(3)]
                    on(col).face([(P(a, b, u0), y - dy, Q(a, b, u0)), (P(a, b, u1), y - dy, Q(a, b, u1)), (P(d, c, u1), y + 0.3, Q(d, c, u1)), (P(d, c, u0), y + 0.3, Q(d, c, u0))], (nx / ln, 1.2, nz / ln))
                    on(0x7d6434).face([(P(a, b, u0), y - dy, Q(a, b, u0)), (P(a, b, u1), y - dy, Q(a, b, u1)), (P(a, b, u1) * 0.95, y + 0.02, Q(a, b, u1) * 0.95), (P(a, b, u0) * 0.95, y + 0.02, Q(a, b, u0) * 0.95)], (0, -1, 0))
    on(0xb39355).rbox((3.1, 0.12, 2.0), (0, 3.36, 0), 0.03)
    on(0x7a5f3c).rbox((5.1, 0.06, 4.1), (0, 2.7, 0), 0)
    # Tafel mit Eiskarte an der Seite, Surfbrett, Kisten, Gasflasche hinten
    on(0x8a6a3c).rbox((0.05, 1.1, 0.8), (2.31, 1.35, 0.5), 0)
    on(0x23302a).face([(2.34, 0.86, 0.14), (2.34, 0.86, 0.86), (2.34, 1.84, 0.86), (2.34, 1.84, 0.14)], (1, 0, 0))
    t.text(0xf2efe2, lambda u, v, o=0.0: (2.345 + o, v, 0.5 - u), 'EIS', 0, 1.62, 0.26)
    for k in range(4):
        on(0xd8d4c4).rbox((0.004, 0.02, 0.5), (2.345, 1.38 - k * 0.12, 0.5), 0)
    rows = [[(2.36 + 0.09 * abs(u), y, -0.75 + u * 0.27 * math.sqrt(max(0, 1 - ((y - 1.15) / 1.16) ** 2))) for u in (-1, 0, 1)] for y in [0.0 + k * 0.23 for k in range(11)]]
    cloth(on, 0x3aa6b0, rows, (1, 0, 0), None, 0.03)
    on(WHITE).tube([(2.372, 0.05, -0.75), (2.372, 2.25, -0.75)], 0.012, seg=3)
    for x, y, c in ((-2.62, 0.16, 0xc8352a), (-2.62, 0.47, 0x2f6fb5), (-2.62, 0.16, 0xe8b02c)):
        z = 0.6 if c != 0xe8b02c else 0.1
        on(c).rbox((0.42, 0.29, 0.44), (x, y, z), 0.01)
        on(BLACK).rbox((0.36, 0.01, 0.38), (x, y + 0.146, z), 0)
    return t.skins


def kiosk_wall():
    """Stehende Bretter der Kioskwand (weiß, wird eingefärbt) und Tresenleiste."""
    t = Teile()
    on = t.on
    r = random.Random(8)
    tone = lambda: (0xffffff, 0xf1f1f1, 0xe2e2e2)[r.randrange(3)]  # noqa: E731
    for s in (-1, 1):
        n = 22
        for k in range(n):
            a, b = -2.2 + 4.4 * k / n, -2.2 + 4.4 * (k + 1) / n - 0.012
            for lo, hi in (((0.15, 0.98), (2.2, 2.7)) if s > 0 and -1.8 < (a + b) / 2 < 1.8 else ((0.15, 2.7),)):
                on(tone()).face([(a, lo, s * 1.76), (b, lo, s * 1.76), (b, hi, s * 1.76), (a, hi, s * 1.76)], (0, 0, s))
        on(0x6a6a6a).face([(x, y, s * 1.752) for x, y in ((-2.2, 0.15), (2.2, 0.15), (2.2, 2.7), (-2.2, 2.7))], (0, 0, s))
        n = 17
        for k in range(n):
            a, b = -1.7 + 3.4 * k / n, -1.7 + 3.4 * (k + 1) / n - 0.012
            on(tone()).face([(s * 2.26, 0.15, a), (s * 2.26, 0.15, b), (s * 2.26, 2.7, b), (s * 2.26, 2.7, a)], (s, 0, 0))
        on(0x6a6a6a).face([(s * 2.252, y, z) for z, y in ((-1.7, 0.15), (1.7, 0.15), (1.7, 2.7), (-1.7, 2.7))], (s, 0, 0))
    return t.skins


def awning(mat, pick):
    t = Teile()
    on = t.on
    n, W = 14, 2.5
    for k in range(n):
        if k % 2 != pick:
            continue
        a, b = -W + 2 * W * k / n, -W + 2 * W * (k + 1) / n
        prof = [(1.78, 2.62), (2.6, 2.46), (3.4, 2.24)]
        cloth(on, mat, [[(a, y, z), (b, y, z)] for z, y in prof], (0, 1, 0.2), None, 0.012)
        m = (a + b) / 2
        for f in (1, -1):
            o = 0 if f > 0 else -0.01
            on(mat).face([(a, 2.24, 3.4 + o), (b, 2.24, 3.4 + o), (b, 2.06, 3.41 + o), (m, 1.99, 3.415 + o), (a, 2.06, 3.41 + o)], (0, 0, f))
    if pick == 0:
        for s in (-1, 1):
            on(WHITE).tube([(s * 2.35, 0, 3.3), (s * 2.35, 2.24, 3.3)], 0.035, seg=8)
            on(DARK).tube([(s * 2.35, -0.05, 3.3), (s * 2.35, 0.05, 3.3)], 0.06, seg=8)
        on(WHITE).tube([(-2.45, 2.22, 3.32), (2.45, 2.22, 3.32)], 0.025, seg=6)
    return t.skins


def table():
    """Bistrotisch mit zwei Hockern, Schirmstange und weißen Bahnen; die farbigen Bahnen sind `Strandschirm-Farbe`, 0,2 m höher gestellt."""
    t = Teile()
    on = t.on
    canopy(on, WHITE, lambda k: k % 2 == 0, 2.32)
    on(0xd8dbdc).tube([(0, 0.05, 0), (0, 2.85, 0)], 0.022, seg=8)
    for k in range(8):
        a = k / 8 * TAU
        on(STEEL).tube([(0.02 * math.cos(a), 2.78, 0.02 * math.sin(a)), (0.66 * math.cos(a), 2.64, 0.66 * math.sin(a)), (1.29 * math.cos(a), 2.32, 1.29 * math.sin(a))], 0.007, seg=3)
    lathe(on(WHITE), [(0, 0.72), (0.43, 0.72), (0.45, 0.735), (0.45, 0.755), (0.43, 0.77), (0, 0.77)], seg=20)
    lathe(on(DARK), [(0.27, 0), (0.27, 0.03), (0.06, 0.07), (0.04, 0.12), (0.04, 0.72)], seg=14)
    for a, c in ((0.6, 0xe8a02c), (3.5, 0x5cbf8a)):  # Cocktailgläser
        x, z = 0.24 * math.cos(a), 0.24 * math.sin(a)
        lathe(on(c), [(0.02, 0), (0.035, 0.13), (0, 0.13)], x, z, 8, 0.77)
        on(RED).tube([(x, 0.8, z), (x + 0.04, 0.99, z)], 0.005, seg=4)
    for s in (-1, 1):
        x = s * 0.78
        lathe(on(0xb98a55), [(0, 0.44), (0.17, 0.44), (0.18, 0.455), (0.17, 0.48), (0, 0.48)], x, 0.1, 12)
        for k in range(4):
            a = k * TAU / 4 + 0.6
            on(DARK).tube([(x + 0.12 * math.cos(a), 0.45, 0.1 + 0.12 * math.sin(a)), (x + 0.19 * math.cos(a), 0, 0.1 + 0.19 * math.sin(a))], 0.012, seg=4)
    return t.skins


# ---------------------------------------------------------------- Pier und Promenade
def pier():
    """Pierstück: 24 Bohlen, Längs- und Querbalken, zwei Pfahlpaare mit Verstrebung, Geländer mit Tauen. Decksoberfläche y = 0."""
    t = Teile()
    on = t.on
    r = random.Random(12)
    L, W = PIER / 2, 2.4
    n = 24
    for k in range(n):
        a, b = -L + PIER * k / n, -L + PIER * (k + 1) / n - 0.022
        o, y = r.uniform(-0.04, 0.05), r.uniform(-0.006, 0.0)
        c = DECK[r.randrange(5)]
        on(c).rbox((2 * W + 0.12 + o, 0.06, b - a), (o / 2, y - 0.03, (a + b) / 2), 0)
        for s in (-1, 1):
            for x in (0.55, 2.1):
                on(0x4c4238).rbox((0.018, 0.004, 0.018), (s * x, y + 0.001, (a + b) / 2), 0)
    for x in (-2.05, -0.7, 0.7, 2.05):
        beam(on(OLD), (x, -0.17, -L), (x, -0.17, L), 0.14, 0.2)
    z = 0.0
    beam(on(OLD2), (-2.75, -0.4, z), (2.75, -0.4, z), 0.26, 0.28)
    for s in (-1, 1):
        x = s * 2.2
        on(OLD2).tube([(x + s * 0.12, -6.0, z), (x, -0.25, z)], 0.17, seg=9)
        lathe(on(0x3f4a34), [(0.186, 0.0), (0.19, 0.4), (0.182, 0.7)], x + s * 0.045, z, 9, -2.35)  # Algenrand an der Wasserlinie
        beam(on(OLD2), (x, -2.6, z + 0.1), (-x * 0.95, -0.6, z + 0.1), 0.06, 0.16) if s > 0 else beam(on(OLD2), (x, -2.6, z - 0.1), (-x * 0.95, -0.6, z - 0.1), 0.06, 0.16)
        # Geländer
        for k in range(3):
            pz = -L + PIER * (k + 0.5) / 3
            on(0xe4dfd0).rbox((0.11, 1.22, 0.11), (s * W, 0.38, pz), 0.012)
            on(0xc9c3b2).rbox((0.14, 0.035, 0.14), (s * W, 1.0, pz), 0)
            on(STEEL).rbox((0.012, 0.06, 0.06), (s * (W + 0.058), -0.08, pz), 0)
        beam(on(0xe4dfd0), (s * W, 1.04, -L), (s * W, 1.04, L), 0.16, 0.05)
        for y in (0.36, 0.68):  # Taue, zwischen den Pfosten durchhängend
            pts = []
            for k in range(-1, 3):
                for j in range(4):
                    pz = -L + PIER * (k + 0.5 + j / 4) / 3
                    if -L - 0.01 <= pz <= L + 0.01:
                        pts.append((s * W, y - 0.05 * math.sin(j / 4 * math.pi), pz))
            e = y - 0.05
            on(ROPE).tube([(s * W, e, -L)] + [p for p in pts if abs(p[2]) < L - 0.02] + [(s * W, e, L)], 0.017, seg=5, caps=False)
    return t.skins


def pier_lamp():
    """Laterne am Geländer (Ausleger nach +x); das Licht sitzt im Spiel 0,25 m weit bei y = 3,1..3,4."""
    t = Teile()
    on = t.on
    on(DARK).tube([(0, -0.3, 0), (0, 0.9, 0)], 0.075, seg=8)
    on(DARK).tube([(0, 0.9, 0), (0, 3.0, 0)], 0.045, seg=8)
    for y in (0.9, 2.2, 3.0):
        lathe(on(DARK), [(0.05, -0.04), (0.085, -0.02), (0.085, 0.02), (0.05, 0.04)], 0, 0, 8, y)
    on(DARK).tube([(0, 3.0, 0), (0.03, 3.62, 0), (0.12, 3.74, 0), (0.25, 3.7, 0)], 0.025, seg=6)
    lathe(on(DARK), [(0, 0.27), (0.06, 0.24), (0.3, 0.06), (0.31, 0.03), (0.0, 0.03)], 0.25, 0, 10, 3.4)
    for k in range(4):
        a = k * TAU / 4 + TAU / 8
        on(DARK).tube([(0.25 + 0.28 * math.cos(a), 3.43, 0.28 * math.sin(a)), (0.25 + 0.26 * math.cos(a), 3.08, 0.26 * math.sin(a))], 0.014, seg=4)
    lathe(on(DARK), [(0, -0.02), (0.29, -0.02), (0.29, 0.02), (0, 0.02)], 0.25, 0, 10, 3.08)
    return t.skins


def lamp_ring():
    """Rettungsring für die Laternen auf dem Pier."""
    t = Teile()
    ring_buoy(t.on, (0.0, 1.35, 0.1), 0.24, 'z', 0.05, 12)
    return t.skins


def pier_end():
    """Endplattform 10 × 6 m (Mitte am Deck), Poller, Leiter, Fernrohr, Fischkisten."""
    t = Teile()
    on = t.on
    r = random.Random(14)
    n = 24
    for k in range(n):
        a = -3 + k * 0.25
        o = r.uniform(-0.05, 0.05)
        on(DECK[r.randrange(5)]).rbox((10.05 + o, 0.06, 0.228), (o / 2, -0.03, a + 0.125), 0)
    for x in (-4.6, -2.3, 0, 2.3, 4.6):
        beam(on(OLD), (x, -0.17, -3), (x, -0.17, 3), 0.15, 0.2)
        for z in (-2.4, 2.4):
            if x in (-4.6, 0, 4.6):
                on(OLD2).tube([(x * 1.02, -6.5, z * 1.05), (x, -0.2, z)], 0.18, seg=9)
                lathe(on(0x3f4a34), [(0.196, 0), (0.2, 0.4), (0.19, 0.7)], x * 1.008, z * 1.02, 9, -2.35)
    for z in (-2.4, 2.4):
        beam(on(OLD2), (-5, -0.4, z), (5, -0.4, z), 0.26, 0.28)
    for x, z in ((-4.5, 2.5), (4.5, 2.5), (0, 2.8)):  # Poller mit Tau
        lathe(on(0x2b2e32), [(0.2, 0), (0.2, 0.03), (0.11, 0.07), (0.1, 0.32), (0.18, 0.38), (0.19, 0.45), (0.13, 0.5), (0, 0.51)], x, z, 12)
        for k in range(3):
            on(ROPE).tube([(x + 0.125 * math.cos(a / 10 * TAU), 0.13 + 0.05 * k, z + 0.125 * math.sin(a / 10 * TAU)) for a in range(11)], 0.024, seg=5, caps=False)
    for k in range(3):  # Tauschnecke
        on(ROPE).tube([(-3.4 + (0.16 + 0.09 * k) * math.cos(a / 12 * TAU), 0.03, 2.2 + (0.16 + 0.09 * k) * math.sin(a / 12 * TAU)) for a in range(13)], 0.03, seg=5, caps=False)
    for s in (-1, 1):  # Badeleiter
        on(ZINC).tube([(5.02 + 0.1, -2.4, s * 0.24), (5.12, 0.7, s * 0.24), (5.0, 0.95, s * 0.24), (4.75, 0.95, s * 0.24), (4.62, 0.7, s * 0.24), (4.62, 0.0, s * 0.24)], 0.025, seg=6)
    for k in range(7):
        on(ZINC).tube([(5.12, -2.1 + k * 0.32, -0.24), (5.12, -2.1 + k * 0.32, 0.24)], 0.018, seg=5)
    # Münzfernrohr, Fischkisten, Bank am Rand
    lathe(on(0x2f5f7a), [(0.2, 0), (0.2, 0.04), (0.07, 0.08), (0.06, 1.15), (0.1, 1.2), (0, 1.22)], 2.6, 2.4, 10)
    on(ZINC).tube([(2.6, 1.32, 2.1), (2.6, 1.42, 2.75)], 0.09, seg=10)
    on(BLACK).tube([(2.6, 1.415, 2.74), (2.6, 1.43, 2.79)], 0.1, seg=10)
    on(ZINC).rbox((0.16, 0.14, 0.2), (2.6, 1.27, 2.4), 0.02)
    for x, y, c in ((-4.4, 0.13, 0x3a6f9a), (-4.35, 0.38, 0xc9c4b4), (-3.85, 0.13, 0x3a6f9a)):
        for dx, dz, w, d in ((0, 0.28, 0.4, 0.03), (0, -0.28, 0.4, 0.03), (0.2, 0, 0.03, 0.56), (-0.2, 0, 0.03, 0.56)):
            on(c).rbox((w, 0.22, d), (x + dx, y, -2.2 + dz), 0)
        on(c).rbox((0.4, 0.02, 0.56), (x, y - 0.1, -2.2), 0)
    return t.skins


def rod():
    """Angel, Eimer und Gerätekasten: Griff bei (0, 1,0, 0), Spitze nach +z über das Geländer."""
    t = Teile()
    on = t.on
    on(0x2a2320).tube([(0, 0.88, -0.32), (0, 1.03, 0.06)], 0.017, seg=6)
    on(0x7a3f22).tube([(0, 1.03, 0.06), (0, 1.75, 1.7)], 0.009, seg=5)
    on(0x7a3f22).tube([(0, 1.75, 1.7), (0, 2.1, 2.9)], 0.005, seg=4)
    lathe(on(ZINC), [(0, -0.03), (0.045, -0.03), (0.045, 0.03), (0, 0.03)], 0.03, 0.02, 10, 0.95)
    on(0xe8e8e8).tube([(0, 2.1, 2.9), (0, -1.9, 3.35)], 0.003, seg=3)
    on(RED).ellipsoid((0, -1.88, 3.35), (0.05, 0.07, 0.05), 8, 6)
    lathe(on(ZINC), [(0.11, 0), (0.15, 0.3), (0.135, 0.3), (0.1, 0.03), (0, 0.03)], 0.55, -0.25, 14)
    lathe(on(0x4d7f96), [(0.128, 0.21), (0, 0.21)], 0.55, -0.25, 14)
    on(STEEL).tube([(0.41, 0.29, -0.25), (0.45, 0.42, -0.25), (0.65, 0.42, -0.25), (0.69, 0.29, -0.25)], 0.008, seg=4)
    on(0x2f6a4a).rbox((0.42, 0.2, 0.24), (-0.6, 0.1, -0.35), 0.015)
    on(0x3f8a60).rbox((0.44, 0.07, 0.26), (-0.6, 0.235, -0.35), 0.015)
    on(DARK).tube([(-0.7, 0.27, -0.35), (-0.7, 0.33, -0.35), (-0.5, 0.33, -0.35), (-0.5, 0.27, -0.35)], 0.01, seg=5)
    return t.skins


def walk():
    """Bohlenweg der Promenade, 2 m lang (x), 4 m breit (z), Oberseite y = 0: zehn Bohlen, Randhölzer, Unterzüge."""
    t = Teile()
    on = t.on
    r = random.Random(17)
    for k in range(10):
        x = -0.9 + k * 0.2
        o = r.uniform(-0.05, 0.05)
        on(DECK[r.randrange(5)]).rbox((0.182, 0.05, 3.98 + o), (x, -0.025 - r.uniform(0, 0.006), o / 2), 0)
        for z in (-1.6, 0, 1.6):
            on(0x4c4238).rbox((0.02, 0.004, 0.02), (x, 0.0, z), 0)
    for z in (-1.75, 0, 1.75):
        beam(on(OLD), (-1.0, -0.13, z), (1.0, -0.13, z), 0.12, 0.16)
    for s in (-1, 1):
        beam(on(OLD2), (-1.0, 0.03, s * 1.97), (1.0, 0.03, s * 1.97), 0.1, 0.1)
        on(OLD2).tube([(0, -1.2, s * 1.9), (0, 0.0, s * 1.9)], 0.08, seg=7)
    return t.skins


MODELS = {'Strandschirm': (parasol, 9000), 'Strandschirm-Farbe': (parasol_cloth, 9000), 'Handtuch-Farbe': (towel, 20000), 'Strandliege': (lounger, 16000), 'Volleyballnetz': (volleyball, 5000),
          'Rettungsturm': (tower, 4000), 'Strandkiosk': (kiosk, 7000), 'Kioskwand-Farbe': (kiosk_wall, 8000), 'Kioskmarkise': (lambda: awning(WHITE, 0), 7000), 'Kioskmarkise-Farbe': (lambda: awning(0xffffff, 1), 7000),
          'Kiosktisch': (table, 9000), 'Pierstueck': (pier, 5000), 'Pierlaterne': (pier_lamp, 8000), 'Laternenring': (lamp_ring, 16000), 'Pierende': (pier_end, 4600), 'Steg-Ruderboot': (rowboat, 12000), 'Angelplatz': (rod, 9000), 'Bohlenweg': (walk, 14000)}


def main():
    sc = scene()
    models = {}
    for name, (build, scale) in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': scale}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('STRAND_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'beach.bin'))
    print('STRAND', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
