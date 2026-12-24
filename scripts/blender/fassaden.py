"""Modelliert die Fassadenteile gewöhnlicher Häuser und schreibt src/world/facade.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/fassaden.py
Maße in Metern: Wand bei z = 0, nach außen +z, Unterkante bei y = 0, Mitte bei x = 0. `stoff` ist weiß und nimmt die Farbe der
Aufstellung an, `glas` spiegelt und leuchtet nachts (facadeScene.ts). Rückseiten fehlen, die Teile stecken in der Wand.
Nennmaße stehen als `NOMINAL` in src/world/facade.ts; die Teile werden leicht auf Achse und Geschoss gestreckt.
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from bauwerk import schrift  # noqa: E402
from karosserie import Teile  # noqa: E402

T, G = 'stoff', 'glas'
IRON, STEEL, ZINC, DARK, WHITE = 0x2a2d31, 0x8f969c, 0xa9b0b5, 0x3a3f45, 0xe6e4dd
CLAY, SOIL, SLATE = 0x9c5238, 0x3a2c20, 0x4b5058
LEAF = (0x4f7a38, 0x5f8c42, 0x436b32)
FLOWERS = (0xc8324a, 0xe0b23c, 0xd873a0, 0xe8e4da)


def box(skin, x0, x1, y0, y1, z0, z1, back=False, bottom=True, top=True):
    """Kantiger Quader ohne Rückseite (die steckt in der Wand)."""
    skin.face([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1))
    skin.face([(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], (-1, 0, 0))
    skin.face([(x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0)], (1, 0, 0))
    if top:
        skin.face([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, 1, 0))
    if bottom:
        skin.face([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0))
    if back:
        skin.face([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], (0, 0, -1))


def profile(skin, pts, x0, x1, ends=True):
    """Profil aus (z, y) von oben nach unten entlang x, Enden geschlossen."""
    for (za, ya), (zb, yb) in zip(pts, pts[1:]):
        skin.face([(x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)], (0, zb - za, ya - yb))
    if ends:
        for x, e in ((x0, -1), (x1, 1)):
            for (za, ya), (zb, yb) in zip(pts, pts[1:]):
                skin.face([(x, ya, 0), (x, ya, za), (x, yb, zb), (x, yb, 0)], (e, 0, 0))


def upright(skin, pts, y0, y1, caps=True):
    """Profil aus (x, z) von links nach rechts, senkrecht gezogen."""
    for (xa, za), (xb, zb) in zip(pts, pts[1:]):
        skin.face([(xa, y0, za), (xb, y0, zb), (xb, y1, zb), (xa, y1, za)], (za - zb, 0, xb - xa))
    if caps:
        skin.face([(x, y1, z) for x, z in pts], (0, 1, 0))
        skin.face([(x, y0, z) for x, z in pts], (0, -1, 0))


def surround(skin, w, h, b, d, y0=0.0):
    """Umlaufende Einfassung einer Öffnung w × h: seitliche Gewände mit Fase."""
    for s in (-1, 1):
        a, c = s * w / 2, s * (w / 2 + b)
        lo, hi = min(a, c), max(a, c)
        upright(skin, [(lo, 0), (lo, d), (hi, d), (hi, 0)], y0, h, False)


def sill(skin, w, d=0.16, t=0.09, y=0.0):
    profile(skin, [(0, y), (d, y - 0.025), (d, y - t), (d - 0.05, y - t), (0, y - t - 0.02)], -w / 2, w / 2)


def sash(on, w, h, cols, rows, mat=WHITE, b=0.05, z=0.035, y0=0.0):
    """Fensterflügel: Rahmen und Sprossen, dazwischen bleibt die Öffnung frei (dahinter malt der Shader den Raum)."""
    for x in [-w / 2 + b / 2, w / 2 - b / 2] + [w * (k / cols - 0.5) for k in range(1, cols)]:
        box(on(mat), x - b / 2, x + b / 2, y0, y0 + h, 0, z, bottom=False, top=False)
    for y in [b / 2, h - b / 2] + [h * r for r in rows]:
        box(on(mat), -w / 2, w / 2, y0 + y - b / 2, y0 + y + b / 2, 0, z * 0.9)


def window_old(gable):
    """Altbaufenster 1,2 × 2,2: Gewände, Bank auf Konsolen, Verdachung (Dreiecksgiebel oder Gesims mit Schlussstein)."""
    t = Teile()
    on = t.on
    w, h = 1.2, 2.2
    surround(on(T), w, h + 0.02, 0.15, 0.09)
    sill(on(T), w + 0.44, 0.2, 0.1)
    for s in (-1, 1):
        profile(on(T), [(0, -0.12), (0.13, -0.12), (0.12, -0.2), (0.03, -0.32), (0, -0.33)], s * 0.62 - 0.06, s * 0.62 + 0.06)
    box(on(T), -w / 2 - 0.15, w / 2 + 0.15, h, h + 0.17, 0, 0.09, top=False)
    y = h + 0.26
    profile(on(T), [(0, y + 0.1), (0.25, y + 0.07), (0.25, y + 0.01), (0.17, y - 0.03), (0.11, y - 0.1), (0, y - 0.1)], -w / 2 - 0.3, w / 2 + 0.3)
    for s in (-1, 1):
        profile(on(T), [(0, y - 0.1), (0.15, y - 0.1), (0.13, y - 0.24), (0.04, y - 0.4), (0, y - 0.41)], s * 0.68 - 0.055, s * 0.68 + 0.055)
    if gable:
        a, top = w / 2 + 0.3, y + 0.52
        on(T).face([(-a, y + 0.08, 0.12), (a, y + 0.08, 0.12), (0, top - 0.05, 0.12)], (0, 0, 1))
        for s in (-1, 1):
            q = [(s * a, y + 0.07), (0, top), (0, top - 0.11), (s * (a - 0.2), y + 0.07)]
            on(T).face([(x, v, 0.25) for x, v in q], (0, 0, 1))
            on(T).face([(s * a, y + 0.07, 0), (s * a, y + 0.07, 0.25), (0, top, 0.25), (0, top, 0)], (s * 0.4, 1, 0))
            on(T).face([(s * (a - 0.2), y + 0.07, 0.12), (s * (a - 0.2), y + 0.07, 0.25), (0, top - 0.11, 0.25), (0, top - 0.11, 0.12)], (-s * 0.4, -1, 0))
    else:
        on(T).face([(-0.12, h + 0.19, 0.14), (0.12, h + 0.19, 0.14), (0.08, h - 0.05, 0.11), (-0.08, h - 0.05, 0.11)], (0, 0, 1))
        for s in (-1, 1):
            on(T).face([(s * 0.12, h + 0.19, 0.14), (s * 0.12, h + 0.19, 0), (s * 0.08, h - 0.05, 0), (s * 0.08, h - 0.05, 0.11)], (s, 0, 0))
    sash(on, w, h, 2, (0.68,))
    return t.skins


def window_shutter():
    """Fenster 1,2 × 2,2 mit aufgeklappten Lamellenläden in Farbe."""
    t = Teile()
    on = t.on
    w, h = 1.2, 2.2
    surround(on(WHITE), w, h + 0.1, 0.09, 0.05)
    box(on(WHITE), -w / 2 - 0.09, w / 2 + 0.09, h, h + 0.12, 0, 0.06)
    sill(on(WHITE), w + 0.24, 0.17, 0.07)
    sash(on, w, h, 2, (0.68,))
    for s in (-1, 1):
        c = s * (w / 2 + 0.09 + 0.3)
        for x in (c - 0.26, c + 0.26):
            box(on(T), x - 0.035, x + 0.035, 0.02, h + 0.02, 0.0, 0.075)
        for y in (0.06, h / 2, h - 0.03):
            box(on(T), c - 0.23, c + 0.23, y - 0.05, y + 0.05, 0.0, 0.07)
        n = 11
        for k in range(n):
            y = 0.13 + (h - 0.22) * k / n
            if abs(y + 0.05 - h / 2) > 0.1:
                on(T).face([(c - 0.23, y + 0.16, 0.025), (c + 0.23, y + 0.16, 0.025), (c + 0.23, y + 0.03, 0.065), (c - 0.23, y + 0.03, 0.065)], (0, 0.4, 1))
        for y in (0.3, h - 0.35):
            box(on(IRON), c - s * 0.26 - 0.06, c - s * 0.26 + 0.06, y, y + 0.05, 0.07, 0.085)
    return t.skins


def window_brick():
    """Breites Klinkerfenster 2,4 × 2,1: Betonsturz, Rollschicht als Bank, Stahlsprossen."""
    t = Teile()
    on = t.on
    w, h = 2.4, 2.1
    box(on(T), -w / 2 - 0.2, w / 2 + 0.2, h, h + 0.26, 0, 0.09)
    box(on(T), -w / 2 - 0.2, w / 2 + 0.2, h + 0.26, h + 0.32, 0, 0.14)
    sill(on(T), w + 0.3, 0.17, 0.12)
    for s in (-1, 1):  # verzahnte Laibungssteine
        for k in range(5):
            b = 0.17 if k % 2 else 0.09
            x = s * w / 2
            box(on(T), min(x, x + s * b), max(x, x + s * b), h * k / 5 + 0.01, h * (k + 1) / 5 - 0.01, 0, 0.05)
    for x in (-w / 2 + 0.03, -w / 6, w / 6, w / 2 - 0.03):
        box(on(IRON), x - 0.03, x + 0.03, 0, h, 0, 0.05, bottom=False, top=False)
    for y in (0.03, h * 0.5, h - 0.03):
        box(on(IRON), -w / 2, w / 2, y - 0.03, y + 0.03, 0, 0.045)
    return t.skins


def window_flat():
    """Wohnhausfenster 1,5 × 1,5: Putzfasche, Rollladenkasten, Blechbank."""
    t = Teile()
    on = t.on
    w, h = 1.5, 1.5
    surround(on(T), w, h, 0.09, 0.05)
    box(on(T), -w / 2 - 0.09, w / 2 + 0.09, h - 0.03, h + 0.18, 0, 0.13)
    box(on(DARK), -w / 2, w / 2, h - 0.055, h - 0.03, 0.02, 0.1)
    sill(on(ZINC), w + 0.2, 0.18, 0.05)
    sash(on, w, h, 2, (), WHITE, 0.07, 0.045)
    for s in (-1, 1):
        box(on(ZINC), s * (w / 2 - 0.0) - 0.02, s * (w / 2) + 0.02, 0, h - 0.05, 0, 0.075, bottom=False, top=False)
    return t.skins


def leaves(on, x0, x1, y, z, n, rnd, size=0.1, blossom=True):
    for _ in range(n):
        c = (rnd.uniform(x0, x1), y + rnd.uniform(-0.03, 0.12), z + rnd.uniform(-0.1, 0.12))
        a = rnd.uniform(0, TAU)
        d = (math.cos(a) * size, rnd.uniform(-0.2, 0.9) * size, abs(math.sin(a)) * size)
        s = (-math.sin(a) * size * 0.5, 0.02, math.cos(a) * size * 0.5)
        p = [c, tuple(c[i] + d[i] * 0.5 + s[i] for i in range(3)), tuple(c[i] + d[i] for i in range(3)), tuple(c[i] + d[i] * 0.5 - s[i] for i in range(3))]
        on(rnd.choice(LEAF)).face(p, (0, 1, 0.6))
        if blossom and rnd.random() < 0.45:
            q, f = p[2], on(rnd.choice(FLOWERS))
            for k in range(2):
                b = k * math.pi / 2
                u = (math.cos(b) * 0.045, 0.02 - 0.04 * k, math.sin(b) * 0.045)
                f.face([tuple(q[i] - u[i] for i in range(3)), (q[0], q[1] + 0.05, q[2]), tuple(q[i] + u[i] for i in range(3)), (q[0], q[1] - 0.03, q[2] + 0.03)], (0, 0.5, 1))


def flower_box():
    """Blumenkasten auf der Fensterbank, 1,1 m."""
    t = Teile()
    on = t.on
    for (y0, a), (y1, b) in (((-0.02, 0.1), (0.18, 0.13)),):
        z = 0.17
        on(CLAY).face([(-0.55, y0, z + a), (0.55, y0, z + a), (0.55, y1, z + b), (-0.55, y1, z + b)], (0, 0, 1))
        for s in (-1, 1):
            on(CLAY).face([(s * 0.55, y0, 0.05), (s * 0.55, y0, z + a), (s * 0.55, y1, z + b), (s * 0.55, y1, 0.05)], (s, 0, 0))
        on(CLAY).face([(-0.55, y0, 0.05), (0.55, y0, 0.05), (0.55, y0, z + a), (-0.55, y0, z + a)], (0, -1, 0))
        on(SOIL).face([(-0.55, y1 - 0.02, 0.05), (0.55, y1 - 0.02, 0.05), (0.55, y1 - 0.02, z + b), (-0.55, y1 - 0.02, z + b)], (0, 1, 0))
    leaves(on, -0.5, 0.5, 0.2, 0.2, 26, random.Random(4))
    return t.skins


def slab(on, w, d, mat=T):
    """Balkonplatte mit Tropfkante, Unterkante bei y = -0,18."""
    profile(on(mat), [(0, 0), (d, 0), (d, -0.05), (d - 0.03, -0.07), (d - 0.03, -0.18), (0, -0.18)], -w / 2, w / 2)


def balcony_bars():
    """Balkon 2,7 × 1,15 mit Stabgeländer auf Konsolen, Blumenkasten und Klappstuhl."""
    t = Teile()
    on = t.on
    w, d, h = 2.7, 1.15, 1.02
    slab(on, w, d)
    for s in (-1, 1):
        profile(on(T), [(0, -0.18), (0.8, -0.18), (0.7, -0.26), (0.3, -0.36), (0.08, -0.62), (0, -0.66)], s * 0.95 - 0.08, s * 0.95 + 0.08)
    e = d - 0.06
    for y, r in ((h, 0.03), (0.1, 0.016), (h - 0.12, 0.014)):
        box(on(IRON), -w / 2 + 0.03, w / 2 - 0.03, y - r, y + r, e - r, e + r, back=True)
        for s in (-1, 1):
            x = s * (w / 2 - 0.05)
            box(on(IRON), x - r, x + r, y - r, y + r, 0, e)
    n = 19
    for k in range(n):
        x = -w / 2 + 0.05 + (w - 0.1) * k / (n - 1)
        r = 0.024 if k in (0, n - 1) else 0.009
        box(on(IRON), x - r, x + r, 0, h, e - r, e + r, back=True, bottom=False, top=False)
    for s in (-1, 1):
        for k in range(7):
            z, x = 0.06 + (e - 0.12) * k / 7, s * (w / 2 - 0.05)
            box(on(IRON), x - 0.009, x + 0.009, 0, h, z, z + 0.018, back=True, bottom=False, top=False)
    box(on(CLAY), -1.1, 0.35, h - 0.26, h - 0.08, e + 0.02, e + 0.2, back=True)
    leaves(on, -1.05, 0.3, h - 0.06, e + 0.12, 30, random.Random(9))
    for x in (0.45, 0.85):
        box(on(WHITE), x - 0.015, x + 0.015, 0, 0.46, 0.35, 0.38, back=True)
        box(on(WHITE), x - 0.015, x + 0.015, 0, 0.9, 0.72, 0.75, back=True)
    box(on(0x9a6d40), 0.45, 0.85, 0.44, 0.47, 0.33, 0.74, back=True)
    box(on(0x9a6d40), 0.45, 0.85, 0.64, 0.86, 0.73, 0.755, back=True)
    return t.skins


def balcony_glass():
    """Balkon 2,7 × 1,3 mit Glasbrüstung, Sichtschutz an einer Seite und Kübelpflanze."""
    t = Teile()
    on = t.on
    w, d, h = 2.7, 1.3, 1.02
    slab(on, w, d)
    e = d - 0.05
    box(on(STEEL), -w / 2, w / 2, h - 0.02, h + 0.025, e - 0.035, e + 0.035, back=True)
    for s in (-1, 1):
        x = s * (w / 2 - 0.03)
        box(on(STEEL), x - 0.03, x + 0.03, h - 0.02, h + 0.025, 0, e)
        on(G).face([(x, 0.05, 0.03), (x, 0.05, e - 0.05), (x, h - 0.03, e - 0.05), (x, h - 0.03, 0.03)], (s, 0, 0))
        on(G).face([(x - s * 0.012, 0.05, 0.03), (x - s * 0.012, 0.05, e - 0.05), (x - s * 0.012, h - 0.03, e - 0.05), (x - s * 0.012, h - 0.03, 0.03)], (-s, 0, 0))
    for k in range(4):
        x = -w / 2 + 0.05 + (w - 0.1) * k / 3
        box(on(STEEL), x - 0.022, x + 0.022, -0.12, h, e - 0.022, e + 0.022, back=True, bottom=False, top=False)
        if k < 3:
            a, b = x + 0.05, x + (w - 0.1) / 3 - 0.05
            on(G).face([(a, 0.05, e), (b, 0.05, e), (b, h - 0.05, e), (a, h - 0.05, e)], (0, 0, 1))
            on(G).face([(a, 0.05, e - 0.012), (b, 0.05, e - 0.012), (b, h - 0.05, e - 0.012), (a, h - 0.05, e - 0.012)], (0, 0, -1))
    box(on(T), w / 2 - 0.09, w / 2 - 0.03, 0, 2.05, 0, 0.75)
    x, z = -0.95, 0.55
    ring = [(math.cos(k / 8 * TAU), math.sin(k / 8 * TAU)) for k in range(9)]
    on(CLAY).grid([[(x + c * r, y, z + s * r) for c, s in ring] for y, r in ((0, 0.14), (0.34, 0.19))], lambda p: (p[0] - x, 0, p[2] - z))
    rnd = random.Random(2)
    for _ in range(26):
        a, u = rnd.uniform(0, TAU), rnd.uniform(0.1, 0.34)
        y = 0.4 + rnd.uniform(0, 0.75)
        c = (x + math.cos(a) * 0.05, y, z + math.sin(a) * 0.05)
        tip = (x + math.cos(a) * u, y + 0.2, z + math.sin(a) * u)
        m = tuple((c[i] + tip[i]) / 2 for i in range(3))
        k = (-math.sin(a) * 0.06, 0.03, math.cos(a) * 0.06)
        on(rnd.choice(LEAF)).face([c, tuple(m[i] + k[i] for i in range(3)), tip, tuple(m[i] - k[i] for i in range(3))], (math.cos(a) * 0.3, 1, math.sin(a) * 0.3))
    return t.skins


ERKER = [(-1.25, 0.0), (-0.8, 0.78), (0.8, 0.78), (1.25, 0.0)]  # Grundriss (x, z)


def oriel_ring(k, dz=0.0):
    """Grundriss des Erkers, um k gestreckt."""
    return [(x * k, z * k + (dz if z else 0)) for x, z in ERKER]


def oriel():
    """Erkergeschoss 2,5 × 3,7: drei Seiten mit Brüstungsfeld, Fenster und Pfosten."""
    t = Teile()
    on = t.on
    H = 3.7
    for (xa, za), (xb, zb) in zip(ERKER, ERKER[1:]):
        L = math.hypot(xb - xa, zb - za)
        ux, uz = (xb - xa) / L, (zb - za) / L
        n = (-uz, 0, ux)
        P = lambda u, y, o: (xa + ux * u + n[0] * o, y, za + uz * u + n[2] * o)
        def quad(mat, u0, u1, y0, y1, o):
            on(mat).face([P(u0, y0, o), P(u1, y0, o), P(u1, y1, o), P(u0, y1, o)], n)
        def bar(mat, u0, u1, y0, y1, o0, o1):
            quad(mat, u0, u1, y0, y1, o1)
            for u, s in ((u0, -1), (u1, 1)):
                on(mat).face([P(u, y0, o0), P(u, y0, o1), P(u, y1, o1), P(u, y1, o0)], (s * ux, 0, s * uz))
            on(mat).face([P(u0, y1, o0), P(u1, y1, o0), P(u1, y1, o1), P(u0, y1, o1)], (0, 1, 0))
            on(mat).face([P(u0, y0, o0), P(u1, y0, o0), P(u1, y0, o1), P(u0, y0, o1)], (0, -1, 0))
        b = 0.16
        quad(T, 0, L, 0, 0.92, 0)
        quad(T, 0, L, 3.05, H, 0)
        bar(T, b + 0.05, L - b - 0.05, 0.28, 0.76, 0, 0.035)
        bar(T, -0.03, L + 0.03, 0.88, 1.0, 0, 0.09)
        bar(T, -0.02, L + 0.02, 3.02, 3.14, 0, 0.06)
        bar(T, -0.03, L + 0.03, 0.0, 0.12, 0, 0.08)
        for u in (0, L - b):
            quad(T, u, u + b, 0.92, 3.05, 0)
        quad(G, b, L - b, 1.0, 3.05, -0.07)
        on(T).face([P(b, 1.0, 0), P(L - b, 1.0, 0), P(L - b, 1.0, -0.07), P(b, 1.0, -0.07)], (0, 1, 0))
        for u in (b, L - b):
            on(T).face([P(u, 1.0, 0), P(u, 3.05, 0), P(u, 3.05, -0.07), P(u, 1.0, -0.07)], (ux if u == b else -ux, 0, uz if u == b else -uz))
        bar(WHITE, b, L - b, 2.38, 2.45, -0.07, -0.02)
        for k in range(1, 3 if L > 1.2 else 1):
            u = b + (L - 2 * b) * k / 3
            bar(WHITE, u - 0.035, u + 0.035, 1.0, 3.05, -0.07, -0.02)
    return t.skins


def oriel_foot():
    """Auskragung unter dem Erker: abgetreppte Konsole, Oberkante bei y = 0."""
    t = Teile()
    rows = []
    for y, k in ((0.0, 1.05), (-0.1, 1.05), (-0.14, 0.97), (-0.3, 0.92), (-0.55, 0.72), (-0.85, 0.42), (-1.0, 0.2), (-1.08, 0.06)):
        rows.append([(x, y, z) for x, z in oriel_ring(k)])
    t.on(T).grid(rows, lambda p: (p[0], -0.6, p[2] + 0.2))
    t.on(T).face(rows[0], (0, 1, 0))
    return t.skins


def oriel_roof():
    """Haube auf dem Erker: geschweiftes Blechdach mit Kugel."""
    t = Teile()
    on = t.on
    rows = [[(x, y, z) for x, z in oriel_ring(k)] for y, k in ((0.0, 1.0), (0.0, 1.12), (0.12, 1.12), (0.16, 1.05))]
    on(T).grid(rows, lambda p: (p[0], 0.1, p[2] + 0.2))
    rows = [[(x, y, z) for x, z in oriel_ring(k)] for y, k in ((0.15, 1.06), (0.42, 0.8), (0.72, 0.48), (1.0, 0.24), (1.3, 0.04))]
    on(0x5f9080).grid(rows, lambda p: (p[0], 0.7, p[2] + 0.2))
    on(0x5f9080).ellipsoid((0, 1.36, 0.06), (0.09, 0.09, 0.09), 8, 5)
    return t.skins


def cornice_old():
    """Traufgesims je 2 m: Kehle, Zahnschnitt und Konsolen, Oberkante bei y = 0,75."""
    t = Teile()
    on = t.on
    profile(on(T), [(0, 0.75), (0.56, 0.71), (0.56, 0.62), (0.5, 0.58), (0.45, 0.5), (0.16, 0.46), (0.16, 0.36), (0.1, 0.33), (0.1, 0.1), (0.14, 0.08), (0.14, 0.02), (0, 0)], -1, 1)
    for x in (-0.5, 0.5):
        profile(on(T), [(0.16, 0.49), (0.43, 0.49), (0.42, 0.41), (0.27, 0.34), (0.2, 0.2), (0.1, 0.16)], x - 0.09, x + 0.09)
    for k in range(6):
        x = -1 + (k + 0.5) / 3
        if abs(abs(x) - 0.5) > 0.12:
            box(on(T), x - 0.07, x + 0.07, 0.34, 0.45, 0.1, 0.22, top=False)
    return t.skins


def cornice_brick():
    """Gesims aus vorkragenden Ziegelschichten je 1,9 m mit Rundbogenfries, Oberkante bei y = 0,8."""
    t = Teile()
    on = t.on
    profile(on(T), [(0, 0.8), (0.3, 0.8), (0.3, 0.68), (0.22, 0.68), (0.22, 0.58), (0.14, 0.58), (0.14, 0.5), (0, 0.5)], -0.95, 0.95)
    for k in range(4):
        x = -0.95 + 0.475 * (k + 0.5)
        box(on(T), x - 0.07, x + 0.07, 0.08, 0.5, 0, 0.14, top=False)
        profile(on(T), [(0.14, 0.08), (0.1, 0.02), (0, -0.04)], x - 0.07, x + 0.07)
        for s in (-1, 1):  # halber Bogen zur nächsten Konsole
            for a in range(3):
                g0, g1 = a / 3 * math.pi / 2, (a + 1) / 3 * math.pi / 2
                p = [(x + s * (0.2375 - 0.1675 * math.cos(g)), 0.28 + 0.1675 * math.sin(g)) for g in (g0, g1)]
                on(T).face([(p[0][0], p[0][1], 0.14), (p[1][0], p[1][1], 0.14), (p[1][0], 0.5, 0.14), (p[0][0], 0.5, 0.14)], (0, 0, 1))
                on(T).face([(p[0][0], p[0][1], 0.14), (p[1][0], p[1][1], 0.14), (p[1][0], p[1][1], 0), (p[0][0], p[0][1], 0)], (0, -1, 0))
    return t.skins


def quoins():
    """Eckquader je 3,7 m am linken Wandende (x = 0 ist die Hauskante), abwechselnd lang und kurz."""
    t = Teile()
    n, H = 8, 3.7
    for k in range(n):
        b, y0, y1 = (0.62 if k % 2 else 0.4), H * k / n + 0.015, H * (k + 1) / n - 0.015
        box(t.on(T), -0.065, b, y0, y1, 0, 0.065)
    return t.skins


def pier():
    """Lisene 1 × 1 × 1 (Breite, Höhe, Tiefe) mit gefasten Kanten, wird gestreckt."""
    t = Teile()
    upright(t.on(T), [(-0.5, 0), (-0.5, 0.7), (-0.38, 1), (0.38, 1), (0.5, 0.7), (0.5, 0)], 0, 1)
    return t.skins


def band():
    """Gurtgesims 1 × 1 × 1 (Länge, Höhe, Tiefe) mit Wassernase, wird gestreckt."""
    t = Teile()
    profile(t.on(T), [(0, 1), (1, 0.82), (1, 0.42), (0.7, 0.36), (0.5, 0), (0, 0)], -0.5, 0.5)
    return t.skins


def door_leaf(on, w, h, mat, z=0.03):
    """Zweiflügelige Haustür mit Füllungen, Oberlicht und Griffen."""
    top = h - 0.5
    on(mat).face([(-w / 2, 0, z), (w / 2, 0, z), (w / 2, top, z), (-w / 2, top, z)], (0, 0, 1))
    for s in (-1, 1):
        c = s * w / 4
        for y0, y1, m in ((0.2, 0.78, mat), (0.95, top - 0.16, G)):
            on(m).face([(c - w / 4 + 0.12, y0, z + 0.004), (c + w / 4 - 0.12, y0, z + 0.004), (c + w / 4 - 0.12, y1, z + 0.004), (c - w / 4 + 0.12, y1, z + 0.004)], (0, 0, 1))
            for y in (y0, y1):
                box(on(mat), c - w / 4 + 0.09, c + w / 4 - 0.09, y - 0.03, y + 0.03, z, z + 0.035)
            for x in (c - w / 4 + 0.11, c + w / 4 - 0.11):
                box(on(mat), x - 0.03, x + 0.03, y0, y1, z, z + 0.035)
        box(on(0xc9a24a), s * 0.1 - 0.018, s * 0.1 + 0.018, 0.95, 1.25, z + 0.03, z + 0.09)
    box(on(mat), -w / 2, w / 2, top - 0.04, top + 0.05, z, z + 0.06)
    on(G).face([(-w / 2, top + 0.05, z), (w / 2, top + 0.05, z), (w / 2, h, z), (-w / 2, h, z)], (0, 0, 1))


def portal():
    """Steinportal des Altbaus, Öffnung 1,3 × 2,6: Pilaster mit Kapitell, Gebälk, Bogenfeld, zweiflügelige Tür."""
    t = Teile()
    on = t.on
    w, h = 1.3, 2.6
    door_leaf(on, w, h, 0x4a2e1c)
    for s in (-1, 1):
        c = s * (w / 2 + 0.17)
        box(on(T), c - 0.19, c + 0.19, 0, 0.42, 0, 0.24)
        upright(on(T), [(c - 0.15, 0), (c - 0.15, 0.17), (c - 0.06, 0.17), (c - 0.04, 0.14), (c + 0.04, 0.14), (c + 0.06, 0.17), (c + 0.15, 0.17), (c + 0.15, 0)], 0.42, h - 0.12, False)
        profile(on(T), [(0, h + 0.06), (0.25, h + 0.06), (0.25, h), (0.2, h - 0.05), (0.18, h - 0.14), (0, h - 0.14)], c - 0.2, c + 0.2)
    a = w / 2 + 0.42
    box(on(T), -a + 0.04, a - 0.04, h + 0.06, h + 0.36, 0, 0.18, top=False)
    profile(on(T), [(0, h + 0.54), (0.38, h + 0.5), (0.38, h + 0.43), (0.28, h + 0.38), (0.2, h + 0.34), (0, h + 0.34)], -a - 0.06, a + 0.06)
    n, R = 10, a - 0.12
    arc = [(R * math.cos(math.pi * k / n), h + 0.52 + 0.55 * math.sin(math.pi * k / n)) for k in range(n + 1)]
    on(T).face([(x, y, 0.1) for x, y in arc], (0, 0, 1))
    for (xa, ya), (xb, yb) in zip(arc, arc[1:]):
        k = 0.8
        ia, ib = (xa * k, h + 0.52 + (ya - h - 0.52) * k), (xb * k, h + 0.52 + (yb - h - 0.52) * k)
        on(T).face([(xa, ya, 0.24), (xb, yb, 0.24), (ib[0], ib[1], 0.24), (ia[0], ia[1], 0.24)], (0, 0, 1))
        on(T).face([(xa, ya, 0.24), (xb, yb, 0.24), (xb, yb, 0), (xa, ya, 0)], (xa + xb, ya + yb - 2 * h, 0))
        on(T).face([(ia[0], ia[1], 0.24), (ib[0], ib[1], 0.24), (ib[0], ib[1], 0.1), (ia[0], ia[1], 0.1)], (-xa - xb, -1, 0))
    for s in (-1, 1):  # Laternen neben der Tür
        x = s * (w / 2 + 0.17)
        box(on(IRON), x - 0.02, x + 0.02, 2.0, 2.04, 0.14, 0.32)
        box(on(G), x - 0.055, x + 0.055, 1.78, 2.0, 0.26, 0.37, back=True)
        box(on(IRON), x - 0.075, x + 0.075, 2.0, 2.03, 0.24, 0.39, back=True)
        box(on(IRON), x - 0.06, x + 0.06, 1.755, 1.78, 0.255, 0.375, back=True)
    return t.skins


def entrance():
    """Hauseingang des Wohnhauses: Glastür in Alurahmen, Klingeltafel, Vordach auf Zugstangen, Wandleuchte."""
    t = Teile()
    on = t.on
    w, h = 1.44, 2.55
    for x in (-w / 2, w / 2):
        box(on(T), x - 0.07, x + 0.07, 0, h + 0.07, 0, 0.1)
    box(on(T), -w / 2, w / 2, h - 0.07, h + 0.07, 0, 0.1)
    on(G).face([(-w / 2 + 0.07, 0.05, 0.03), (w / 2 - 0.07, 0.05, 0.03), (w / 2 - 0.07, h - 0.07, 0.03), (-w / 2 + 0.07, h - 0.07, 0.03)], (0, 0, 1))
    for x, b in ((0.26, 0.05), (-w / 2 + 0.11, 0.04), (w / 2 - 0.11, 0.04)):
        box(on(DARK), x - b, x + b, 0.02, h - 0.07, 0.02, 0.07)
    for y, b in ((0.1, 0.08), (2.1, 0.04)):
        box(on(DARK), -w / 2 + 0.07, w / 2 - 0.07, y - b, y + b, 0.02, 0.065)
    box(on(STEEL), 0.13, 0.17, 0.75, 1.6, 0.09, 0.13, back=True)
    box(on(STEEL), 0.8, 0.92, 1.2, 1.65, 0, 0.03)  # Klingeltafel
    for k in range(6):
        box(on(DARK), 0.82, 0.9, 1.23 + 0.05 * k, 1.26 + 0.05 * k, 0.03, 0.036)
    d, y = 1.05, h + 0.2
    profile(on(DARK), [(0, y + 0.1), (d, y + 0.04), (d, y - 0.03), (0, y - 0.03)], -1.25, 1.25)
    for s in (-1, 1):
        a, b = (s * 1.0, y + 0.75, 0.0), (s * 1.0, y + 0.06, d - 0.15)
        on(STEEL).tube([a, b], 0.014, seg=4, caps=False)
    box(on('licht'), -0.3, 0.3, y - 0.06, y - 0.03, 0.35, 0.55, back=True)
    return t.skins


def shop_pier():
    """Pfeiler zwischen Läden, 0,34 × 3,76: Sockel, Kannelur, Konsole unter dem Schild."""
    t = Teile()
    on = t.on
    box(on(T), -0.19, 0.19, 0, 0.45, 0, 0.17)
    upright(on(T), [(-0.15, 0), (-0.15, 0.13), (-0.08, 0.13), (-0.06, 0.1), (0.06, 0.1), (0.08, 0.13), (0.15, 0.13), (0.15, 0)], 0.45, 2.95, False)
    profile(on(T), [(0, 3.05), (0.19, 3.05), (0.19, 2.98), (0.14, 2.92), (0, 2.92)], -0.18, 0.18)
    profile(on(T), [(0, 3.78), (0.3, 3.78), (0.3, 3.66), (0.24, 3.5), (0.17, 3.2), (0.17, 3.05), (0, 3.05)], -0.15, 0.15)
    return t.skins


def shop_ledge():
    """Rahmen des Namensschilds, 5 m breit, Unterkante Schild bei y = 0: Gesims darüber, Leiste darunter, Schwanenhalslampen."""
    t = Teile()
    on = t.on
    profile(on(T), [(0, 0.9), (0.36, 0.84), (0.36, 0.77), (0.28, 0.73), (0.2, 0.66), (0, 0.66)], -2.5, 2.5)
    profile(on(T), [(0, 0.0), (0.1, 0.0), (0.12, -0.05), (0.07, -0.1), (0, -0.1)], -2.3, 2.3)
    for x in (-1.45, 0.0, 1.45):
        on(IRON).tube([(x, 0.8, 0.3), (x, 0.98, 0.36), (x, 1.0, 0.5), (x, 0.9, 0.58)], 0.014, seg=4, caps=False)
        ring = [(math.cos(k / 7 * TAU), math.sin(k / 7 * TAU)) for k in range(8)]
        on(IRON).grid([[(x + c * r, y, 0.58 + s * r) for c, s in ring] for y, r in ((0.92, 0.03), (0.86, 0.06), (0.8, 0.12))], lambda p: (p[0] - x, 0.5, p[2] - 0.58))
        on('licht').face([(x + c * 0.1, 0.805, 0.58 + s * 0.1) for c, s in ring[:-1]], (0, -1, 0))
    return t.skins


def _mode(on, y0, rnd):
    """Auslage Mode: zwei Schaufensterpuppen, Schuhe und Taschen auf Podesten, Rabattscheibe. Halbrelief vor der Scheibe."""
    skin = 0xcdb8a4
    for x, kleid, saum, lang in ((-0.9, 0x8e2f3a, 0x5e1c26, 0.62), (0.9, 0x2f4a6e, 0x1f3048, 0.95)):
        b = y0 + 0.12
        box(on(0xcfc8ba), x - 0.3, x + 0.3, y0 + 0.05, b, 0.03, 0.09)
        for s in (-1, 1):
            on(skin).tube([(x + s * 0.07, b, 0.05), (x + s * 0.075, b + 0.5, 0.05), (x + s * 0.06, b + 0.8, 0.05)], 0.034, seg=4, caps=False)
            on(skin).tube([(x + s * 0.16, b + 1.36, 0.05), (x + s * 0.23, b + 1.12, 0.06), (x + s * (0.17 if s > 0 else 0.26), b + 0.86, 0.085)], 0.026, seg=4, caps=False)
            box(on(saum), x + s * 0.07 - 0.04, x + s * 0.07 + 0.04, b, b + 0.05, 0.04, 0.1)
        rock = 1.45 - lang  # Kleid: Saum, Taille, Brust, Schulter
        rows = [[(x + w * u, b + y, 0.045 + d * (1 - u * u)) for u in (-1, -0.45, 0.45, 1)] for y, w, d in ((rock, 0.24, 0.045), (1.02, 0.12, 0.045), (1.24, 0.165, 0.055), (1.42, 0.15, 0.035), (1.45, 0.07, 0.03))]
        on(kleid).grid(rows, (0, 0, 1))
        box(on(saum), x - 0.125, x + 0.125, b + 1.0, b + 1.05, 0.06, 0.098)
        on(skin).tube([(x, b + 1.42, 0.055), (x, b + 1.53, 0.055)], 0.03, seg=5, caps=False)
        on(skin).ellipsoid((x, b + 1.63, 0.055), (0.075, 0.105, 0.045), 7, 5)
    for x, h, c in ((-0.28, 0.42, 0x9a6a3a), (0.02, 0.62, 0x1f2226), (0.3, 0.3, 0xa8453a)):  # Podeste mit Taschen
        box(on(0xb7ae9e), x - 0.13, x + 0.13, y0 + 0.05, y0 + h, 0.03, 0.085)
        box(on(c), x - 0.1, x + 0.1, y0 + h, y0 + h + 0.15, 0.035, 0.095)
        on(c).tube([(x - 0.06, y0 + h + 0.14, 0.065), (x - 0.045, y0 + h + 0.25, 0.065), (x + 0.045, y0 + h + 0.25, 0.065), (x + 0.06, y0 + h + 0.14, 0.065)], 0.009, seg=3, caps=False)
    on(0xb5291f).face([(0.02 + 0.2 * math.cos(k / 14 * TAU), 2.06 + 0.2 * math.sin(k / 14 * TAU), 0.036) for k in range(14)], (0, 0, 1))
    for a in (-0.06, 0.06):
        on(0xf0ebe0).face([(0.02 + a + 0.038 * math.cos(k / 8 * TAU), 2.06 + a + 0.038 * math.sin(k / 8 * TAU), 0.039) for k in range(8)], (0, 0, 1))
    on(0xf0ebe0).face([(-0.09, 1.95, 0.039), (-0.06, 1.95, 0.039), (0.13, 2.17, 0.039), (0.1, 2.17, 0.039)], (0, 0, 1))


def _regal(on, y0, rnd):
    """Auslage Bücher, Pflanzen und Geschirr auf drei Borden, dazu Lampions."""
    buch = (0x7a2f2a, 0x2c5470, 0xb98a3a, 0x3d6146, 0xb9b09c, 0x5a4570)
    for k, y in enumerate((y0 + 0.1, y0 + 0.62, y0 + 1.14)):
        for a, c in ((-1.26, -0.5), (-0.4, 0.4), (0.5, 1.26)):
            box(on(0x8a6242), a, c, y - 0.04, y, 0.03, 0.1)
            art = (k + (0 if a < -1 else 1 if a < 0 else 2)) % 3
            if art == 0:  # Buchreihe, das letzte lehnt
                x = a + 0.05
                while x < c - 0.2:
                    w, h = rnd.uniform(0.07, 0.12), rnd.uniform(0.24, 0.36)
                    box(on(rnd.choice(buch)), x, x + w, y, y + h, 0.03, 0.082, bottom=False)
                    x += w + 0.006
                on(buch[k]).face([(x + 0.02, y, 0.08), (x + 0.08, y, 0.08), (x + 0.0, y + 0.3, 0.08), (x - 0.06, y + 0.28, 0.08)], (0, 0, 1))
            elif art == 1:  # Topfpflanze zwischen Vasen
                m = (a + c) / 2
                on(0xa8583a).grid([[(m + r * u, y + h, 0.04 + 0.05 * (1 - u * u)) for u in (-1, -0.4, 0.4, 1)] for h, r in ((0, 0.07), (0.15, 0.1), (0.17, 0.11))], (0, 0, 1))
                leaves(on, m - 0.17, m + 0.17, y + 0.24, 0.07, 10, rnd, 0.1, False)
                for s, col, h in ((-1, 0x3f6d82, 0.3), (1, 0xc9bda6, 0.22)):
                    on(col).grid([[(m + s * 0.26 + r * u, y + h * q, 0.04 + 0.05 * (1 - u * u)) for u in (-1, -0.4, 0.4, 1)] for q, r in ((0, 0.04), (0.35, 0.075), (0.75, 0.035), (1.0, 0.045))], (0, 0, 1))
            else:  # Schachteln und Teller
                box(on(0xc7b48c), a + 0.05, a + 0.3, y, y + 0.16, 0.03, 0.09), box(on(0x6d7f5a), a + 0.09, a + 0.27, y + 0.16, y + 0.27, 0.03, 0.085)
                for q in range(2):
                    x = a + 0.43 + q * 0.2
                    on(0xd9d5c9).face([(x + 0.1 * math.cos(j / 12 * TAU), y + 0.11 + 0.1 * math.sin(j / 12 * TAU), 0.07) for j in range(12)], (0, 0, 1))
                    on((0x3f6d82, 0xa8453a)[q]).face([(x + 0.055 * math.cos(j / 10 * TAU), y + 0.11 + 0.055 * math.sin(j / 10 * TAU), 0.073) for j in range(10)], (0, 0, 1))


def _technik(on, y0, rnd):
    """Auslage Technik: laufende Bildschirme, Radios, Lautsprecher, Kartonstapel und Kamera."""
    for x, y, w, h, c in ((-0.88, y0 + 0.75, 0.72, 0.44, '#3f7fb0'), (0.0, y0 + 1.0, 0.74, 0.46, '#4f9a6a'), (0.88, y0 + 0.75, 0.72, 0.44, '#a8603a')):
        box(on(0x17191c), x - w / 2, x + w / 2, y, y + h, 0.03, 0.08)
        on('licht' + c).face([(x - w / 2 + 0.03, y + 0.05, 0.083), (x + w / 2 - 0.03, y + 0.05, 0.083), (x + w / 2 - 0.03, y + h - 0.03, 0.083), (x - w / 2 + 0.03, y + h - 0.03, 0.083)], (0, 0, 1))
        on('licht#c8d8e0').face([(x - w / 2 + 0.03, y + 0.05, 0.085), (x + 0.16, y + 0.05, 0.085), (x + 0.02, y + 0.2, 0.085), (x - 0.14, y + 0.13, 0.085)], (0, 0, 1))
        box(on(0x2b2e32), x - 0.04, x + 0.04, y - 0.08, y, 0.04, 0.07), box(on(0x2b2e32), x - 0.17, x + 0.17, y - 0.1, y - 0.08, 0.03, 0.1)
        box(on(0xb9b2a4), x - 0.4, x + 0.4, y0 + 0.05, y - 0.1, 0.03, 0.06) if x == 0 else None
    for s in (-1, 1):
        x = s * 0.9
        box(on(0xb9b2a4), x - 0.42, x + 0.42, y0 + 0.6, y0 + 0.65, 0.03, 0.1)
        for q, (c, w, h) in enumerate(((0x9a7046, 0.3, 0.3), (0x23272c, 0.24, 0.42), (0x8c3b30, 0.2, 0.2))):
            u = x - 0.27 + q * 0.28
            box(on(c), u - w / 2, u + w / 2, y0 + 0.05, y0 + 0.05 + h, 0.03, 0.088)
            if q == 1:
                for r, v in ((0.07, 0.15), (0.045, 0.31)):
                    on(0x5d646b).face([(u + r * math.cos(j / 10 * TAU), y0 + 0.05 + v + r * math.sin(j / 10 * TAU), 0.091) for j in range(10)], (0, 0, 1))
            else:
                box(on(0xd9d4c6), u - w * 0.32, u + w * 0.32, y0 + 0.05 + h * 0.3, y0 + 0.05 + h * 0.6, 0.088, 0.09)
    box(on(0x7b4a30), -0.2, 0.2, y0 + 0.05 + 0.0, y0 + 0.24, 0.06, 0.1)  # Radio auf dem Mittelsockel
    on(0xc9b27a).face([(-0.17, y0 + 0.08, 0.103), (0.03, y0 + 0.08, 0.103), (0.03, y0 + 0.21, 0.103), (-0.17, y0 + 0.21, 0.103)], (0, 0, 1))
    on(0xe0dccf).face([(0.12 + 0.045 * math.cos(j / 9 * TAU), y0 + 0.145 + 0.045 * math.sin(j / 9 * TAU), 0.103) for j in range(9)], (0, 0, 1))


def show_window(ware=_regal):
    """Schaufenster 3,0 × 3,8 am Haus mit eigenem Laden: gefliester Sockel, tiefer Metallrahmen, Oberlichter, Auslage hinter Glas, Schildfries mit Gesims."""
    t = Teile()
    on = t.on
    w, y0, y1, yt = 2.7, 0.55, 3.05, 2.45
    box(on(T), -w / 2, w / 2, 0, y0 - 0.06, 0, 0.09)
    for k in range(3):  # Kassetten im Sockel
        c = (k - 1) * 0.88
        box(on(DARK), c - 0.36, c + 0.36, 0.13, 0.39, 0.09, 0.105)
    sill(on(T), w + 0.1, 0.17, 0.09, y0 + 0.03)
    on(G).face([(-w / 2, y0, 0.03), (w / 2, y0, 0.03), (w / 2, y1, 0.03), (-w / 2, y1, 0.03)], (0, 0, 1))
    for x, b in ((-w / 2 + 0.04, 0.05), (w / 2 - 0.04, 0.05), (-0.45, 0.03), (0.45, 0.03)):
        box(on(DARK), x - b, x + b, y0, y1, 0.02, 0.11, bottom=False, top=False)
    for y, b in ((yt, 0.035), (y1 - 0.03, 0.04), (y0 + 0.05, 0.03)):
        box(on(DARK), -w / 2, w / 2, y - b, y + b, 0.02, 0.1)
    ware(on, y0, random.Random(ware.__name__))  # Halbrelief vor der Scheibe, von der Straße wie dahinter
    for x in (-0.9, 0.0, 0.9):  # Strahler an der Schiene
        box(on(0x202326), x - 0.03, x + 0.03, yt - 0.11, yt - 0.035, 0.03, 0.09)
        on('licht').face([(x - 0.028, yt - 0.112, 0.035), (x + 0.028, yt - 0.112, 0.035), (x + 0.028, yt - 0.112, 0.088), (x - 0.028, yt - 0.112, 0.088)], (0, -1, 0))
    box(on(T), -w / 2 - 0.05, w / 2 + 0.05, y1 + 0.01, 3.62, 0, 0.1)
    box(on(DARK), -w / 2 + 0.12, w / 2 - 0.12, y1 + 0.13, 3.5, 0.1, 0.115)
    profile(on(T), [(0, 3.8), (0.3, 3.76), (0.3, 3.7), (0.22, 3.64), (0.12, 3.58), (0, 3.58)], -1.5, 1.5)
    box(on('licht'), -0.9, 0.9, 3.55, 3.575, 0.13, 0.2, back=True)
    return t.skins


def awning():
    """Markise 3,6 m breit, 1,25 m tief: gestreiftes Tuch mit gezacktem Volant und Gelenkarmen. y = 0 Vorderkante."""
    t = Teile()
    on = t.on
    W, D, R, n = 3.6, 1.25, 0.42, 12
    for k in range(n):
        x0, x1 = -W / 2 + W * k / n, -W / 2 + W * (k + 1) / n
        c = on(T if k % 2 else WHITE)
        rows = [[(x0, y, z), (x1, y, z)] for z, y in ((0.02, R), (D * 0.5, R * 0.47), (D, 0.0))]
        c.grid(rows, (0, 1, 0.3))
        c.grid([[(x, y - 0.012, z) for x, y, z in r] for r in rows], (0, -1, -0.3))
        m = (x0 + x1) / 2
        for z, e in ((D, 1), (D - 0.008, -1)):
            c.face([(x0, 0, z), (x1, 0, z), (x1, -0.15, z), (m, -0.21, z), (x0, -0.15, z)], (0, 0, e))
    for s in (-1, 1):
        for e in (s, -s):
            x = s * W / 2 - (0.006 * s if e != s else 0)
            on(T).face([(x, R, 0.02), (x, 0, D), (x, -0.13, D), (x, 0.12, 0.02)], (e, 0, 0))
        on(STEEL).tube([(s * 1.2, R - 0.12, 0.05), (s * 0.75, 0.12, D * 0.55), (s * 1.2, -0.02, D - 0.03)], 0.018, seg=4)
    box(on(STEEL), -W / 2, W / 2, R - 0.02, R + 0.07, 0, 0.1)
    return t.skins


# ---------------------------------------------------------------- Rückwand am Hof (Lage wie im Wand-Shader, Mitte der Ladeneinheit)

def yard_door():
    """Stahltür 1,24 × 2,28 mit Sockelblech, Drücker, Türschließer und Blechdach; links Lüftungsgitter, rechts Zählerkasten mit Leerrohr. T = Türfarbe."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        box(on(0x4a4f54), s * 0.59 - 0.05, s * 0.59 + 0.05, 0.1, 2.3, 0, 0.09)
    box(on(0x4a4f54), -0.64, 0.64, 2.2, 2.3, 0, 0.09)
    box(on(T), -0.54, 0.54, 0.1, 2.2, 0, 0.045, bottom=False)
    for y0, y1 in ((0.42, 1.08), (1.32, 1.98)):  # Sicken
        for x0, x1, a, c in ((-0.38, 0.38, y0, y0 + 0.025), (-0.38, 0.38, y1 - 0.025, y1), (-0.38, -0.355, y0, y1), (0.355, 0.38, y0, y1)):
            box(on(T), x0, x1, a, c, 0.045, 0.06)
    on(G).face([(-0.2, 1.5, 0.048), (0.2, 1.5, 0.048), (0.2, 1.88, 0.048), (-0.2, 1.88, 0.048)], (0, 0, 1))
    for x in (-0.12, 0.0, 0.12):
        on(IRON).tube([(x, 1.48, 0.062), (x, 1.9, 0.062)], 0.008, seg=4, caps=False)
    box(on(STEEL), -0.5, 0.5, 0.12, 0.34, 0.045, 0.05)  # Trittblech
    box(on(STEEL), 0.4, 0.46, 0.98, 1.2, 0.045, 0.055)
    on(STEEL).tube([(0.43, 1.12, 0.05), (0.43, 1.12, 0.1), (0.3, 1.12, 0.1)], 0.011, seg=5)
    for y in (0.45, 1.15, 1.95):
        on(IRON).tube([(-0.545, y - 0.06, 0.05), (-0.545, y + 0.06, 0.05)], 0.016, seg=5)
    box(on(IRON), -0.42, -0.12, 2.06, 2.13, 0.045, 0.1)
    on(IRON).tube([(-0.2, 2.1, 0.1), (0.05, 2.12, 0.16), (0.28, 2.22, 0.09)], 0.01, seg=4)
    box(on(0x8f8c84), -0.85, 0.85, 0, 0.1, 0, 0.55)  # Stufe mit Gitterrost
    box(on(0x5b6066), -0.55, 0.55, 0.1, 0.106, 0.1, 0.48)
    for k in range(9):
        box(on(0x25282b), -0.53 + k * 0.12, -0.45 + k * 0.12, 0.106, 0.108, 0.13, 0.45)
    on(0x6d757b).face([(-0.85, 2.62, 0), (0.85, 2.62, 0), (0.85, 2.46, 0.72), (-0.85, 2.46, 0.72)], (0, 1, 0.2))  # Blechdach auf Winkeln
    on(0x565d63).face([(-0.85, 2.6, 0), (0.85, 2.6, 0), (0.85, 2.44, 0.72), (-0.85, 2.44, 0.72)], (0, -1, -0.2))
    box(on(0x565d63), -0.85, 0.85, 2.41, 2.47, 0.71, 0.73, back=True)
    for x in (-0.72, 0.72):
        on(IRON).tube([(x, 2.28, 0.02), (x, 2.46, 0.6)], 0.014, seg=4)
    # Zählerkasten
    x = 1.5
    box(on(0x6b6f6c), x - 0.36, x + 0.36, 0.75, 1.75, 0, 0.16)
    box(on(0x767b77), x - 0.33, x - 0.01, 0.78, 1.72, 0.16, 0.172)
    box(on(0x767b77), x + 0.01, x + 0.33, 0.78, 1.72, 0.16, 0.172)
    for k in range(5):
        box(on(0x3a3e3c), x + 0.07, x + 0.27, 1.45 + k * 0.045, 1.465 + k * 0.045, 0.172, 0.175)
    box(on(IRON), x - 0.055, x - 0.03, 1.18, 1.3, 0.172, 0.195)
    on(0xd8a92c).face([(x - 0.27, 1.4, 0.175), (x - 0.09, 1.4, 0.175), (x - 0.18, 1.57, 0.175)], (0, 0, 1))
    on(0x1c1e20).face([(x - 0.19, 1.43, 0.177), (x - 0.165, 1.48, 0.177), (x - 0.18, 1.48, 0.177), (x - 0.17, 1.54, 0.177), (x - 0.2, 1.475, 0.177), (x - 0.185, 1.475, 0.177)], (0, 0, 1))
    on(0x565d5b).face([(x - 0.38, 1.8, 0), (x + 0.38, 1.8, 0), (x + 0.38, 1.75, 0.2), (x - 0.38, 1.75, 0.2)], (0, 1, 0.2))
    for dx, y1 in ((-0.2, 3.0), (-0.12, 2.6)):
        on(STEEL).tube([(x + dx, 1.78, 0.05), (x + dx, y1, 0.05), (x + dx, y1 + 0.06, 0.0)], 0.022, seg=6, caps=False)
    on(STEEL).tube([(x + 0.2, 0.76, 0.05), (x + 0.2, 0.0, 0.05)], 0.03, seg=6, caps=False)
    for y in (2.0, 2.5):
        box(on(STEEL), x - 0.25, x - 0.07, y, y + 0.025, 0, 0.078)
    # Lüftungsgitter
    x = -1.5
    for x0, x1, a, c in ((-0.36, 0.36, 2.33, 2.38), (-0.36, 0.36, 2.82, 2.87), (-0.36, -0.31, 2.38, 2.82), (0.31, 0.36, 2.38, 2.82)):
        box(on(0x8b9196), x + x0, x + x1, a, c, 0, 0.07)
    on(0x17191b).face([(x - 0.31, 2.38, 0.01), (x + 0.31, 2.38, 0.01), (x + 0.31, 2.82, 0.01), (x - 0.31, 2.82, 0.01)], (0, 0, 1))
    for k in range(6):
        y = 2.39 + k * 0.073
        on(0x7d8388).face([(x - 0.31, y + 0.05, 0.015), (x + 0.31, y + 0.05, 0.015), (x + 0.31, y, 0.06), (x - 0.31, y, 0.06)], (0, 0.7, 0.7))
    return t.skins


def yard_windows():
    """Zwei hohe Hoffenster bei ±0,95 (je 1,2 × 1,32 ab 1,42 m): Sohlbank, Metallrahmen mit Kippflügel, Korbgitter; darunter Kellerschächte mit Rost. T = Einfassung."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        c = s * 0.95
        for x0, x1, a, b in ((-0.62, -0.5, 1.5, 2.76), (0.5, 0.62, 1.5, 2.76), (-0.62, 0.62, 2.64, 2.78)):
            box(on(T), c + x0, c + x1, a, b, 0, 0.05)
        profile(on(T), [(0, 1.54), (0.13, 1.51), (0.13, 1.44), (0.09, 1.44), (0, 1.42)], c - 0.66, c + 0.66)
        on(G).face([(c - 0.5, 1.52, 0.01), (c + 0.5, 1.52, 0.01), (c + 0.5, 2.64, 0.01), (c - 0.5, 2.64, 0.01)], (0, 0, 1))
        for x in (-0.475, 0.0, 0.475):
            box(on(DARK), c + x - 0.025, c + x + 0.025, 1.54, 2.64, 0.01, 0.04, bottom=False, top=False)
        for y in (1.56, 2.2, 2.615):
            box(on(DARK), c - 0.5, c + 0.5, y - 0.025, y + 0.025, 0.01, 0.045)
        for k in range(7):  # Korbgitter
            x = c - 0.48 + k * 0.16
            on(IRON).tube([(x, 2.68, 0.06), (x, 2.62, 0.14), (x, 1.75, 0.14), (x, 1.62, 0.2), (x, 1.56, 0.12)], 0.0095, seg=4, caps=False)
        for y in (1.8, 2.2, 2.55):
            on(IRON).tube([(c - 0.56, y, 0.05), (c - 0.5, y, 0.14), (c + 0.5, y, 0.14), (c + 0.56, y, 0.05)], 0.011, seg=4, caps=False)
        box(on(0x8f8c84), c - 0.42, c + 0.42, 0, 0.42, 0, 0.05)  # Kellerfenster mit Lochblech und Lichtschacht
        on(0x121416).face([(c - 0.33, 0.1, 0.052), (c + 0.33, 0.1, 0.052), (c + 0.33, 0.36, 0.052), (c - 0.33, 0.36, 0.052)], (0, 0, 1))
        for k in range(9):
            box(on(0x5b6066), c - 0.32 + k * 0.075, c - 0.29 + k * 0.075, 0.1, 0.36, 0.052, 0.066, top=False, bottom=False)
        box(on(0x8f8c84), c - 0.46, c + 0.46, 0, 0.02, 0, 0.5)
        box(on(0x202326), c - 0.4, c + 0.4, 0.02, 0.022, 0.06, 0.44)
        for k in range(10):
            box(on(0x6a7077), c - 0.4 + k * 0.085, c - 0.37 + k * 0.085, 0.022, 0.03, 0.06, 0.44)
    return t.skins


def yard_gate():
    """Rolltor der Anlieferung 2,6 × 2,95: Führungsschienen, Lamellenpanzer, Rollkasten, Anfahrpuffer, Warnleiste, Schild. T = Torfarbe."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        box(on(0x4a4f54), s * 1.26 - 0.07, s * 1.26 + 0.07, 0, 2.86, 0, 0.12)
        box(on(0x1a1b1d), s * 1.46 - 0.09, s * 1.46 + 0.09, 0.45, 0.95, 0, 0.16)
        for k in range(3):
            y = 0.1 + k * 0.13
            box(on(0xd8a92c if k % 2 == 0 else 0x1c1e20), s * 1.26 - 0.072, s * 1.26 + 0.072, y, y + 0.13, 0, 0.123, top=False, bottom=False)
    n, y0, y1 = 17, 0.16, 2.78
    h = (y1 - y0) / n
    rows = []
    for k in range(n, 0, -1):
        y = y0 + k * h
        rows += [(0.028, y), (0.06, y - h * 0.25), (0.06, y - h * 0.75)]
    profile(on(T), rows + [(0.028, y0)], -1.2, 1.2, ends=False)
    box(on(0x2a2d30), -1.2, 1.2, 0.02, 0.16, 0, 0.07)
    for k in range(12):
        a = -1.2 + k * 0.2
        on(0xd8a92c if k % 2 else 0x1c1e20).face([(a, 0.04, 0.072), (a + 0.2, 0.04, 0.072), (a + 0.2, 0.14, 0.072), (a, 0.14, 0.072)], (0, 0, 1))
    upright(on(0x7a8086), [(-1.38, 0), (-1.38, 0.3), (1.38, 0.3), (1.38, 0)], 2.78, 3.1)
    box(on(0x5f656b), -1.38, 1.38, 2.76, 2.79, 0, 0.31)
    box(on(IRON), 0.05, 0.25, 0.3, 0.34, 0.06, 0.085)
    x = 1.72
    box(on(0x6b6f6c), x - 0.1, x + 0.1, 1.15, 1.5, 0, 0.09)  # Schaltkasten
    for y, c in ((1.41, 0x2f8a4a), (1.32, 0x1c1e20), (1.23, 0xb8201c)):
        on(c).face([(x + 0.03 * math.cos(k / 8 * TAU), y + 0.03 * math.sin(k / 8 * TAU), 0.095) for k in range(8)], (0, 0, 1))
    on(STEEL).tube([(x, 1.5, 0.04), (x, 2.95, 0.04), (1.38, 2.95, 0.04)], 0.018, seg=5, caps=False)
    box(on(0xe4e0d2), -0.55, 0.55, 1.5, 1.92, 0.06, 0.07)
    schrift(on, 0xb8201c, 'EINFAHRT', lambda u, v: (u, 1.74 + v, 0.073), (0, 0, 1), 0.11)
    schrift(on, 0x1c1e20, 'FREIHALTEN', lambda u, v: (u, 1.57 + v, 0.073), (0, 0, 1), 0.09)
    return t.skins


def yard_posters():
    """Zugemauerte Öffnung hinter einer Bretterwand 3,1 × 2,2 mit überklebten Plakaten, Ecken gelöst."""
    t = Teile()
    on, rnd = t.on, random.Random(12)
    for k in range(9):
        x0 = -1.55 + k * 0.345
        box(on((0x7d6a50, 0x71604a, 0x877257)[k % 3]), x0, x0 + 0.335, 0.72, 2.98, 0, 0.035 + 0.008 * (k % 2))
    for y in (0.95, 2.75):
        box(on(0x66563f), -1.58, 1.58, y - 0.05, y + 0.05, 0.03, 0.06)
    blatt = ((-1.12, 1.95, 0.62, 0.92, 0xb8382c, 0xf2e6c8, ('ROCK', 'NACHT', '24.8.')), (-0.42, 2.0, 0.66, 0.9, 0x24506e, 0xf0e2b0, ('ZIRKUS', 'ROMANI', 'JETZT')), (0.32, 1.98, 0.64, 0.94, 0xd6a63a, 0x2a1c14, ('FLOH', 'MARKT', 'SONNTAG')),
             (1.08, 1.96, 0.66, 0.9, 0x3a5a44, 0xf2ecd8, ('THEATER', 'IM HOF', '19 UHR')), (-0.82, 1.12, 0.7, 0.62, 0xd9d2c0, 0x7a2030, ('KATZE', 'WEG', '555-37')), (0.02, 1.1, 0.62, 0.7, 0x2b2b30, 0xe26a9a, ('DISCO', 'FREITAG', 'BAR 7')), (0.86, 1.1, 0.72, 0.64, 0xc8682c, 0xf6efdc, ('TANZ', 'KURS', 'AB 9 J')))
    for i, (x, y, w, h, c, ink, text) in enumerate(blatt):
        a, z = rnd.uniform(-0.05, 0.05), 0.062 + 0.004 * (i % 3)

        def P(u, v, o=0.0):
            return (x + u * math.cos(a) - v * math.sin(a), y + u * math.sin(a) + v * math.cos(a), z + o)
        on(c).face([P(-w / 2, -h / 2), P(w / 2 - 0.1, -h / 2), P(w / 2, -h / 2 + 0.12), P(w / 2, h / 2), P(-w / 2, h / 2)], (0, 0, 1))
        on(0xb9b2a0).face([P(w / 2 - 0.1, -h / 2), P(w / 2, -h / 2 + 0.12), P(w / 2 - 0.09, -h / 2 + 0.1, 0.035)], (0.4, -0.3, 1))
        if h > 0.8:  # Bildfeld: Kreis und Strahlen
            for k in range(7):
                b = k / 7 * math.pi
                on(ink).face([P(0.03 * math.cos(b), 0.1 + 0.03 * math.sin(b), 0.002), P(0.19 * math.cos(b - 0.1), 0.1 + 0.19 * math.sin(b - 0.1), 0.002), P(0.19 * math.cos(b + 0.1), 0.1 + 0.19 * math.sin(b + 0.1), 0.002)], (0, 0, 1))
        for k, (zeile, hoch) in enumerate(zip(text, (0.13, 0.1, 0.075))):
            v = h / 2 - 0.18 if k == 0 else (-0.13, -0.27)[k - 1] * (h / 0.9)
            hoch = min(hoch, w * 0.9 / (len(zeile) * 0.95) )
            schrift(on, ink, zeile, lambda u, vv: P(u, v + vv, 0.003), (0, 0, 1), hoch, 0.22)
    return t.skins


def downpipe():
    """Standrohr am Hof, 3 m: gusseiserner Fuß mit Reinigungsklappe, Zinkrohr mit Schellen, oben Bogen in die Wand."""
    t = Teile()
    on = t.on
    on(0x54504a).tube([(0, 0, 0.09), (0, 1.05, 0.09)], 0.062, seg=8)
    for y in (0.0, 1.0):
        on(0x54504a).tube([(0, y, 0.09), (0, y + 0.07, 0.09)], 0.076, seg=8)
    box(on(0x47443f), -0.035, 0.035, 0.4, 0.62, 0.14, 0.158)
    on(ZINC).tube([(0, 1.05, 0.09), (0, 2.78, 0.09), (0, 2.95, 0.02)], 0.05, seg=8, caps=False)
    for y in (1.5, 2.45):
        on(STEEL).tube([(0, y, 0.09), (0, y + 0.035, 0.09)], 0.058, seg=8)
        box(on(STEEL), -0.012, 0.012, y + 0.005, y + 0.03, 0, 0.05)
    return t.skins


def fire_escape():
    """Feuerleiter je Geschoss (4 m), 2,9 × 1,05: Podest aus Gitterrost, Geländer, Treppe zum nächsten Podest."""
    t = Teile()
    on = t.on
    W, D, H = 2.9, 1.05, 4.0
    c = on(T)
    for z in (0.04, D - 0.04):
        box(c, -W / 2, W / 2, -0.09, 0, z - 0.035, z + 0.035, back=True)
    for k in range(17):
        x = -W / 2 + 0.03 + (W - 0.06) * k / 16
        if not -0.95 < x < 0.95:
            box(c, x - 0.03, x + 0.03, -0.035, -0.005, 0.05, D - 0.05)
    for k in range(6):  # Laufrost neben der Treppenöffnung
        z = 0.06 + 0.075 * k
        box(c, -0.95, 0.95, -0.03, -0.005, z, z + 0.045, back=True)
    for y in (0.5, 1.0):
        box(c, -W / 2, W / 2, y - 0.02, y + 0.02, D - 0.05, D - 0.01, back=True)
        for s in (-1, 1):
            box(c, s * (W / 2 - 0.02) - 0.02, s * (W / 2 - 0.02) + 0.02, y - 0.02, y + 0.02, 0, D - 0.03)
    for k in range(15):
        x = -W / 2 + 0.02 + (W - 0.04) * k / 14
        r = 0.022 if k % 7 == 0 else 0.009
        box(c, x - r, x + r, 0, 1.0, D - 0.03 - r, D - 0.03 + r, back=True, bottom=False, top=False)
    for s in (-1, 1):  # Konsolen in die Wand
        c.tube([(s * 1.25, -0.06, D - 0.1), (s * 1.25, -0.85, 0.02)], 0.024, seg=4, caps=False)
    n = 14
    for k in range(1, n):  # Stufen von links unten nach rechts oben
        u = k / n
        x, y = -0.95 + 1.9 * u, H * u - 0.02
        box(c, x - 0.11, x + 0.11, y - 0.02, y + 0.01, 0.56, 0.98, back=True)
    for z in (0.55, 0.99):
        for off, r in ((0.0, 0.03), (0.85, 0.016)):
            c.tube([(-0.95, off, z), (0.95, H + off - 0.02 if off == 0 else H + 0.3, z)], r, seg=4, caps=False)
    return t.skins


def dormer():
    """Dachgaube 1,5 m breit: Fenster vorn, Schleppwangen, Satteldach. Ursprung vorn unten, steckt nach -z im Dach."""
    t = Teile()
    on = t.on
    w, h, L, r = 1.5, 1.35, 3.4, 0.55
    on(0xe2dccf).face([(-w / 2, -0.3, 0), (w / 2, -0.3, 0), (w / 2, h, 0), (0, h + r, 0), (-w / 2, h, 0)], (0, 0, 1))
    for s in (-1, 1):
        on(SLATE).face([(s * w / 2, -0.3, 0), (s * w / 2, h, 0), (s * w / 2, h, -L), (s * w / 2, -0.3, -L)], (s, 0, 0))
        e = 0.16  # Überstand
        a, b = (s * (w / 2 + e), h - e * r / (w / 2)), (0, h + r)
        for off, out in ((0.07, 1), (0.0, -1)):
            on('dach').face([(a[0], a[1] + off, 0.2), (b[0], b[1] + off, 0.2), (b[0], b[1] + off, -L), (a[0], a[1] + off, -L)], (s * 0.6 * out, out, 0))
        on(WHITE).face([(a[0], a[1], 0.2), (b[0], b[1], 0.2), (b[0], b[1] + 0.07, 0.2), (a[0], a[1] + 0.07, 0.2)], (0, 0, 1))
        on(WHITE).face([(a[0], a[1] - 0.09, 0.19), (b[0], b[1] - 0.12, 0.19), (b[0], b[1], 0.19), (a[0], a[1], 0.19)], (0, 0, 1))
        on(ZINC).face([(a[0], a[1], 0.2), (a[0], a[1] + 0.07, 0.2), (a[0], a[1] + 0.07, -L), (a[0], a[1], -L)], (s, 0, 0))
    ww, wh, y0 = 1.0, 1.05, 0.12
    on(G).face([(-ww / 2, y0, 0.01), (ww / 2, y0, 0.01), (ww / 2, y0 + wh, 0.01), (-ww / 2, y0 + wh, 0.01)], (0, 0, 1))
    for x in (-ww / 2, 0, ww / 2):
        box(on(WHITE), x - 0.04, x + 0.04, y0, y0 + wh, 0, 0.055)
    for y in (y0, y0 + wh * 0.66, y0 + wh):
        box(on(WHITE), -ww / 2 - 0.04, ww / 2 + 0.04, y - 0.035, y + 0.035, 0, 0.05)
    box(on(ZINC), -ww / 2 - 0.12, ww / 2 + 0.12, y0 - 0.1, y0 - 0.05, 0, 0.16)
    return t.skins


def chimney():
    """Gemauerter Schornstein 0,95 × 0,65, 1,7 m über dem First, mit Kranz und zwei Tonrohren."""
    t = Teile()
    on = t.on
    w, d, h = 0.95, 0.65, 1.7
    box(on(0x8a4a38), -w / 2, w / 2, -2.2, h, -d / 2, d / 2, back=True, bottom=False)
    for y0, y1, k in ((h - 0.42, h - 0.32, 0.05), (h - 0.12, h, 0.08)):
        box(on(0x9c5a44), -w / 2 - k, w / 2 + k, y0, y1, -d / 2 - k, d / 2 + k, back=True)
    box(on(0x9a968c), -w / 2 - 0.03, w / 2 + 0.03, h, h + 0.06, -d / 2 - 0.03, d / 2 + 0.03, back=True)
    ring = [(math.cos(k / 9 * TAU), math.sin(k / 9 * TAU)) for k in range(10)]
    for x in (-0.22, 0.22):
        on(CLAY).grid([[(x + c * r, y, s * r) for c, s in ring] for y, r in ((h + 0.05, 0.13), (h + 0.42, 0.11), (h + 0.42, 0.14), (h + 0.48, 0.14))], lambda p: (p[0] - x, 0, p[2]))
        on(0x1b1d20).face([(x + c * 0.14, h + 0.48, s * 0.14) for c, s in ring[:-1]], (0, 1, 0))
    return t.skins


def eave():
    """Traufe 1 m lang: vorgehängte Rinne, Stirnbrett und Sparrenköpfe; wird gestreckt."""
    t = Teile()
    on = t.on
    arc = [(0.16 + 0.085 * math.cos(math.pi * k / 5), -0.085 * math.sin(math.pi * k / 5)) for k in range(6)]
    for (za, ya), (zb, yb) in zip(arc, arc[1:]):
        m = ((za + zb) / 2 - 0.16, (ya + yb) / 2)
        on(ZINC).face([(-0.5, ya, za), (0.5, ya, za), (0.5, yb, zb), (-0.5, yb, zb)], (0, m[1], m[0]))
        on(0x7d848a).face([(-0.5, ya + 0.006, za), (0.5, ya + 0.006, za), (0.5, yb + 0.006, zb), (-0.5, yb + 0.006, zb)], (0, -m[1], -m[0]))
    box(on(WHITE), -0.5, 0.5, -0.2, 0.05, -0.05, 0.06)
    return t.skins


def gable_window():
    """Bogenfenster im Giebel, 0,9 × 1,5: Einfassung mit Schlussstein, Sprossen."""
    t = Teile()
    on = t.on
    r, h, n = 0.42, 0.95, 8
    arc = lambda k: [(k * r * math.cos(math.pi * i / n), h + k * r * math.sin(math.pi * i / n)) for i in range(n + 1)]
    inner, outer = [(r, 0)] + arc(1) + [(-r, 0)], [(r * 1.3, 0)] + arc(1.3) + [(-r * 1.3, 0)]
    on(G).face([(x, y, 0.02) for x, y in inner], (0, 0, 1))
    for (a, b), (c, e) in zip(zip(inner, inner[1:]), zip(outer, outer[1:])):
        m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - h if a[1] > h or b[1] > h else 0)
        on(T).face([(*a, 0.09), (*b, 0.09), (*e, 0.09), (*c, 0.09)], (0, 0, 1))
        on(T).face([(*c, 0.09), (*e, 0.09), (*e, 0), (*c, 0)], (m[0], m[1], 0))
        on(T).face([(*a, 0.09), (*b, 0.09), (*b, 0.02), (*a, 0.02)], (-m[0], -m[1], 0))
    sill(on(T), 1.25, 0.17, 0.09)
    box(on(WHITE), -0.025, 0.025, 0, h + r - 0.02, 0.02, 0.05)
    for y in (0.48, h):
        box(on(WHITE), -r, r, y - 0.025, y + 0.025, 0.02, 0.05)
    return t.skins


def ridge():
    """Firstziegel 1 m: drei überlappende Halbschalen; wird entlang x gestreckt."""
    t = Teile()
    for k in range(3):
        x0, x1 = -0.5 + k / 3, -0.5 + (k + 1) / 3 + 0.03
        rows = [[(x, 0.02 + q * math.sin(math.pi * a / 6) * 0.9, q * math.cos(math.pi * a / 6)) for a in range(7)] for x, q in ((x0, 0.17), (x1, 0.145))]
        t.on('dach').grid(rows, lambda p: (0, p[1] + 0.01, p[2]))
        t.on('dach').face(rows[0], (-1, 0, 0))
    return t.skins


MODELS = {
    'Altbaufenster': lambda: window_old(False), 'Altbaufenster-Giebel': lambda: window_old(True), 'Ladenfenster': window_shutter, 'Klinkerfenster': window_brick, 'Wohnfenster': window_flat, 'Blumenkasten': flower_box,
    'Balkon-Stab': balcony_bars, 'Balkon-Glas': balcony_glass, 'Erker': oriel, 'Erkerfuss': oriel_foot, 'Erkerdach': oriel_roof,
    'Gesims-Altbau': cornice_old, 'Gesims-Klinker': cornice_brick, 'Eckquader': quoins, 'Lisene': pier, 'Gurtgesims': band,
    'Hausportal': portal, 'Hauseingang': entrance, 'Ladenpfeiler': shop_pier, 'Ladengesims': shop_ledge, 'Schaufenster': show_window, 'Schaufenster-Mode': lambda: show_window(_mode), 'Schaufenster-Technik': lambda: show_window(_technik), 'Ladenmarkise': awning, 'Feuerleiter': fire_escape,
    'Hoftuer': yard_door, 'Hoffenster': yard_windows, 'Hoftor': yard_gate, 'Plakatwand': yard_posters, 'Standrohr': downpipe,
    'Dachgaube': dormer, 'Schornstein-Ziegel': chimney, 'Traufe': eave, 'Firstziegel': ridge, 'Giebelfenster': gable_window,
}


def main():
    sc = scene()
    models = {}
    for name, build in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 5000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('FASSADEN_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'facade.bin'))
    print('FASSADEN', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        b = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{c:.2f}' for a, c in b))


if __name__ == '__main__':
    main()
