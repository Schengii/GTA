"""Modelliert die Bauten im Umland (Gehöft, Windrad, Landtankstelle, Ruine, Dorf, Rastplatz, Strommasten, Tunnel) und schreibt src/world/country.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/umland.py   (einzeln ansehen: NUR=Scheune,Windrad UMLAND_OUT=probe.bin)
Aufgestellt über `special()` in `world/country.ts`, gezeichnet wie die Sonderbauten (`world/specialScene.ts`, Baustoffe siehe `bauwerk.py`).
Ursprung in der Mitte am Boden, Vorderseite +z. Alle Bauten reichen unter den Boden, weil das Gelände uneben ist.
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from baustelle import beam  # noqa: E402
from bauwerk import DARK, G, IRON, L, STEEL, WHITE, ZINC, Bau, Loch, lit  # noqa: E402

T = 'stoff'
HOLZ, ALT, BALKEN = lit('holz', 0x8a6a45), lit('holz', 0x6f5a42), 0x4a3524
NATUR, SOCKEL = lit('stein', 0x9a9284), lit('stein', 0x8b8478)
STROH, STROH2 = 0xc9a552, 0xb08c3e
BETON, DUNKEL = 0xb4b2aa, 0x5d6064


def rohr(on, mat, a, b, r, seg=8):
    on(mat).tube([a, b], r, seg=seg)


def laden(w, h, mat, br=0.36):
    """Zwei Klappläden neben einem Fenster."""
    for s in (-1, 1):
        a = h.u0 - br - 0.03 if s < 0 else h.u1 + 0.03
        w.bar(mat, a, a + br, h.y0 - 0.04, h.y1 + 0.04, 0, 0.05)
        for k in range(6):
            y = h.y0 + 0.08 + (h.y1 - h.y0 - 0.12) * k / 6
            w.bar(mat, a + 0.05, a + br - 0.05, y, y + 0.07, 0.05, 0.065, ends=False)


def kasten(w, h, rng):
    """Blumenkasten vor dem Fenster."""
    w.bar(ALT, h.u0, h.u1, h.y0 - 0.3, h.y0 - 0.08, 0.02, 0.24)
    for k in range(9):
        u, o = h.u0 + 0.08 + (h.w - 0.16) * k / 8, 0.13 + rng.uniform(-0.05, 0.05)
        w.on(0x4c7a35).ellipsoid(w.P(u, h.y0 - 0.02, o), (0.09, 0.09, 0.09), 6, 4)
        w.on(rng.choice([0xd23b3b, 0xe8e2ea, 0xd65a92])).ellipsoid(w.P(u + rng.uniform(-0.04, 0.04), h.y0 + 0.07, o + 0.03), (0.045, 0.04, 0.045), 5, 3)


def kamin(b, x, z, y0, y1, mat=lit('klinker', 0x8a4a38)):
    b.quader(mat, x - 0.32, x + 0.32, y0, y1, z - 0.32, z + 0.32)
    b.rund(BETON, 0.64, 0.64, [(-0.32, y1 + 0.12), (0.08, y1 + 0.12), (0.08, y1), (0, y1)], x, z)
    b.dreh(0x7d3f2e, x, z, [(0.13, y1 + 0.12), (0.11, y1 + 0.45)], 8)


def bodenplatte(b, W, D, mat=SOCKEL, h=0.4, tief=1.2, o=0.06):
    b.rund(mat, W, D, [(0, h + 0.03), (o, h), (o, -tief)])


# ---------------------------------------------------------------- Gehöft
def bauernhaus():
    """Fachwerkhaus 9 x 7 m, Giebel nach vorn."""
    b, rng = Bau(), random.Random(3)
    W, D, H, R = 9, 7, 4.2, 2.4
    ws = b.haus(W, D)
    bodenplatte(b, W, D)
    for i, w in enumerate(ws):
        if i == 0:
            loch = [Loch(1.85, 1.15, 1.3, 1.35, rows=(0.5,)), Loch(7.15, 1.15, 1.3, 1.35, rows=(0.5,)), Loch(4.5, 0.12, 1.3, 2.3, 'tuer', tuer=0x35563f)]
            pf = [0.12, 0.85, 2.85, 3.6, 5.4, 6.15, 8.15, W - 0.12]
        elif i == 2:
            loch = [Loch(2.4, 1.15, 1.3, 1.35, rows=(0.5,)), Loch(6.6, 1.15, 1.3, 1.35, rows=(0.5,))]
            pf = [0.12, 1.4, 3.4, 4.5, 5.6, 7.6, W - 0.12]
        else:
            loch = [Loch(2.0, 1.15, 1.2, 1.35, rows=(0.5,)), Loch(5.0, 1.15, 1.2, 1.35, rows=(0.5,))]
            pf = [0.12, 1.05, 2.95, 4.05, 5.95, D - 0.12]
        w.flaeche(T, 0, H, loch, t=0.2)
        for u in pf:
            w.bar(BALKEN, u - 0.1, u + 0.1, 0.4, H, 0, 0.035, top=False, bottom=False)
        for y in (0.42, 2.72, H - 0.2):
            seg = [(0, w.L)] if y > 1 else [(0, 3.75), (5.25, w.L)] if i == 0 else [(0, w.L)]
            for u0, u1 in seg:
                w.bar(BALKEN, u0, u1, y, y + 0.18, 0, 0.04)
        for h in loch:
            if h.art == 'tuer':
                continue
            laden(w, h, 0x35563f)
            w.bar(BALKEN, h.u0 - 0.06, h.u1 + 0.06, h.y0 - 0.16, h.y0, 0, 0.07)
            if i in (0, 3):
                kasten(w, h, rng)
        for u0, u1 in zip(pf, pf[1:]):  # Streben im oberen Feld
            if u1 - u0 < 1.4 and u1 - u0 > 0.8 or (u0 < 0.2 or u1 > w.L - 0.2):
                s = 1 if (u0 + u1) / 2 < w.L / 2 else -1
                a, e = (u0 + 0.12, u1 - 0.12) if s > 0 else (u1 - 0.12, u0 + 0.12)
                beam(w.on(BALKEN), w.P(a, 2.9, 0.015), w.P(e, H - 0.2, 0.015), 0.14, 0.05, w.n)
    b.satteldach(W, D, H, R, lit('ziegel', 0x8a3b2b), T, u=0.45, trauf=BALKEN)
    for r, w in ((1, ws[0]), (-1, ws[2])):  # Giebel: Pfosten, Riegel, Fenster
        wy = lambda u: H + R * (1 - abs(u - W / 2) / (W / 2))
        for u in (2.2, 3.3, 5.7, 6.8):
            w.bar(BALKEN, u - 0.09, u + 0.09, H, wy(u) - 0.02, 0, 0.035, top=False, bottom=False)
        w.bar(BALKEN, 1.9, W - 1.9, H + 0.95, H + 1.1, 0, 0.04)
        w.q(G, 4.0, 5.0, H + 0.12, H + 0.92, 0.012)
        for u in (3.96, 4.47, 4.98):
            w.bar(WHITE, u, u + 0.06, H + 0.1, H + 0.94, 0, 0.05)
        for y in (H + 0.08, H + 0.9):
            w.bar(WHITE, 3.96, 5.04, y, y + 0.06, 0, 0.05)
    v = ws[0]
    for s in (-1, 1):  # Vordach auf Holzstützen
        rohr(b.on, BALKEN, (s * 0.95, 0, D / 2 + 1.15), (s * 0.95, 2.5, D / 2 + 1.15), 0.06, 6)
        beam(b.on(BALKEN), (s * 0.95, 2.52, D / 2), (s * 0.95, 2.52, D / 2 + 1.35), 0.1, 0.12)
        b.on(lit('ziegel', 0x8a3b2b)).face([(0, 3.12, D / 2), (s * 1.25, 2.55, D / 2), (s * 1.25, 2.55, D / 2 + 1.45), (0, 3.12, D / 2 + 1.45)], (s * 0.4, 1, 0))
        b.on(BALKEN).face([(0, 3.06, D / 2), (s * 1.25, 2.49, D / 2), (s * 1.25, 2.49, D / 2 + 1.45), (0, 3.06, D / 2 + 1.45)], (-s * 0.4, -1, 0))
        beam(b.on(BALKEN), (0, 3.08, D / 2 + 1.46), (s * 1.27, 2.5, D / 2 + 1.46), 0.05, 0.14)
    v.bar(BALKEN, 3.4, 5.6, 2.44, 2.56, 1.1, 1.2)
    b.quader(NATUR, -1.2, 1.2, -1.2, 0.1, D / 2, D / 2 + 1.5)
    v.bar(L, 5.32, 5.46, 2.0, 2.25, 0.05, 0.2)
    kamin(b, 1.6, -1.4, H + 0.8, H + R + 0.9)
    for s in (-1, 1):  # Bank neben der Tür
        b.on(HOLZ).rbox((0.07, 0.42, 0.34), (2.6 + s * 0.6, 0.21, D / 2 + 0.3), 0)
    b.on(HOLZ).rbox((1.5, 0.05, 0.38), (2.6, 0.45, D / 2 + 0.3), 0.01)
    b.on(HOLZ).rbox((1.5, 0.3, 0.04), (2.6, 0.78, D / 2 + 0.12), 0.01)
    for i in (1, 3):
        b.fallrohr(ws[i], 0.25 if i == 3 else D - 0.25, H - 0.1)
    return b.t.skins


def scheune():
    """Rote Scheune 12 (x) x 10 m, Tor im Giebel nach vorn."""
    b = Bau()
    W, D, H, R = 12, 10, 6, 3.4
    ws = b.haus(W, D)
    bodenplatte(b, W, D, h=0.5)
    for i, w in enumerate(ws):
        if i == 0:
            loch = [Loch(1.7, 1.9, 1.0, 1.1, rows=(0.5,)), Loch(W - 1.7, 1.9, 1.0, 1.1, rows=(0.5,)), Loch(6, 0.05, 4.4, 4.2, 'blind', rahmen=0x2a221b)]
        elif i == 2:
            loch = [Loch(3, 2.2, 1.0, 1.1, rows=(0.5,)), Loch(9, 2.2, 1.0, 1.1, rows=(0.5,)), Loch(6, 0.05, 1.3, 2.3, 'tuer', tuer=0x7d2f27)]
        else:
            loch = [Loch(u, 2.4, 1.1, 0.9) for u in (2, 5, 8)]
        w.flaeche('holz', 0, H, loch, t=0.14)
        for u in (0.09, w.L - 0.09):  # Eckbretter, Fries
            w.bar(WHITE, u - 0.09, u + 0.09, 0.5, H, 0, 0.035, top=False, bottom=False)
        w.bar(WHITE, 0, w.L, H - 0.22, H, 0, 0.035)
        for h in loch:
            if h.art == 'blind':
                continue
            for u in (h.u0 - 0.12, h.u1):
                w.bar(WHITE, u, u + 0.12, h.y0 - 0.1, h.y1 + 0.12, 0, 0.04)
            w.bar(WHITE, h.u0 - 0.12, h.u1 + 0.12, h.y1, h.y1 + 0.14, 0, 0.05)
            w.bar(WHITE, h.u0 - 0.12, h.u1 + 0.12, h.y0 - 0.12, h.y0, 0, 0.07)
    b.satteldach(W, D, H, R, lit('blech', 0x707a80), 'holz', u=0.5, trauf=WHITE)
    v = ws[0]
    v.bar(IRON, 2.6, 9.4, 4.42, 4.52, 0.05, 0.16)  # Laufschiene
    for s, auf in ((-1, 0.0), (1, 1.15)):  # zwei Schiebetore, das rechte steht einen Spalt offen
        u0 = 6 + (0 if s > 0 else -2.25) + auf
        u1 = u0 + 2.25
        v.bar('holz', u0, u1, 0.12, 4.36, 0.05, 0.12)
        for a, c in ((u0, u0 + 0.16), (u1 - 0.16, u1)):
            v.bar(WHITE, a, c, 0.12, 4.36, 0.12, 0.15)
        for y in (0.12, 2.1, 4.2):
            v.bar(WHITE, u0, u1, y, y + 0.16, 0.12, 0.15)
        for y0, y1 in ((0.28, 2.1), (2.26, 4.2)):
            for p, q in ((u0 + 0.12, u1 - 0.12), (u1 - 0.12, u0 + 0.12)):
                beam(v.on(WHITE), v.P(p, y0, 0.13), v.P(q, y1, 0.13), 0.13, 0.03, v.n)
        for u in (u0 + 0.4, u1 - 0.4):
            v.bar(IRON, u - 0.04, u + 0.04, 4.2, 4.6, 0.12, 0.17)
        v.bar(IRON, (u0 + 0.22) if s > 0 else (u1 - 0.26), (u0 + 0.26) if s > 0 else (u1 - 0.22), 1.0, 1.5, 0.15, 0.2)
    v.q(0x1b1613, 5.2, 6.8, H + 0.35, H + 2.1, 0.012)  # Heuluke mit Ballen
    for u in (5.08, 6.8):
        v.bar(WHITE, u, u + 0.12, H + 0.25, H + 2.2, 0, 0.05)
    for y in (H + 0.23, H + 2.1):
        v.bar(WHITE, 5.08, 6.92, y, y + 0.12, 0, 0.05)
    v.bar(STROH, 5.3, 6.7, H + 0.35, H + 0.85, 0.01, 0.1)
    for s in (-1, 1):
        u0 = 6 + s * 0.92
        a, e = sorted((u0, u0 + s * 0.8))
        v.bar('holz', a, e, H + 0.35, H + 2.1, 0.05, 0.09)
        beam(v.on(WHITE), v.P(a + 0.06, H + 0.42, 0.1), v.P(e - 0.06, H + 2.02, 0.1), 0.1, 0.03, v.n)
    beam(b.on(BALKEN), (0, H + 2.75, D / 2 - 0.2), (0, H + 2.75, D / 2 + 1.25), 0.18, 0.2)  # Kranbalken mit Rolle
    rohr(b.on, IRON, (0, H + 2.62, D / 2 + 1.05), (0, H + 2.3, D / 2 + 1.05), 0.02, 5)
    b.on(IRON).ellipsoid((0, H + 2.24, D / 2 + 1.05), (0.05, 0.13, 0.13), 8, 6)
    rohr(b.on, 0xb39a6a, (0, H + 2.2, D / 2 + 1.14), (0, 2.2, D / 2 + 1.14), 0.014, 4)
    y = H + R + 0.05  # Dachreiter mit Wetterhahn
    b.quader('holz', -0.6, 0.6, y - 0.6, y + 0.85, -0.6, 0.6)
    for n, (nx, nz) in enumerate(((0, 1), (1, 0), (0, -1), (-1, 0))):
        for k in range(4):
            yy = y + 0.12 + k * 0.16
            p = lambda u, o, h: (nx * (0.6 + o) + nz * u, h, nz * (0.6 + o) + nx * u)
            b.on(WHITE).face([p(-0.42, 0.05, yy), p(0.42, 0.05, yy), p(0.42, 0.005, yy + 0.12), p(-0.42, 0.005, yy + 0.12)], (nx, 0.4, nz))
    b.pyramide(lit('blech', 0x707a80), 0, 0, y + 0.85, 1.12, 0.65)
    rohr(b.on, IRON, (0, y + 1.4, 0), (0, y + 2.3, 0), 0.02, 5)
    rohr(b.on, IRON, (0, y + 2.0, -0.4), (0, y + 2.0, 0.4), 0.014, 4)
    b.on(IRON).face([(0.01, y + 2.05, 0.4), (0.01, y + 2.05, -0.05), (0.01, y + 2.35, -0.1), (0.01, y + 2.2, 0.12), (0.01, y + 2.4, 0.32)], (1, 0, 0))
    b.on(IRON).face([(-0.01, y + 2.05, 0.4), (-0.01, y + 2.05, -0.05), (-0.01, y + 2.35, -0.1), (-0.01, y + 2.2, 0.12), (-0.01, y + 2.4, 0.32)], (-1, 0, 0))
    b.on(BETON).face([(-2.4, 0.12, D / 2), (2.4, 0.12, D / 2), (2.4, -0.25, D / 2 + 2.2), (-2.4, -0.25, D / 2 + 2.2)], (0, 1, 0.1))  # Auffahrt
    for s in (-1, 1):
        b.on(BETON).face([(s * 2.4, 0.12, D / 2), (s * 2.4, -0.25, D / 2 + 2.2), (s * 2.4, -1, D / 2 + 2.2), (s * 2.4, -1, D / 2)], (s, 0, 0))
        b.fallrohr(ws[1 if s > 0 else 3], 0.3 if s < 0 else D - 0.3, H - 0.15)
    return b.t.skins


def silo():
    b = Bau()
    r, h = 1.8, 8.0
    m = lit('blech', 0xc3c9cc)
    b.dreh(BETON, 0, 0, [(r + 0.15, -1.2), (r + 0.15, 0.3), (r, 0.32)], 20, False)
    b.dreh(m, 0, 0, [(r, 0.3), (r, h)], 24, False)
    for k in range(9):
        y = 0.4 + k * (h - 0.5) / 8
        b.dreh(ZINC, 0, 0, [(r, y - 0.04), (r + 0.045, y), (r, y + 0.04)], 24, False)
    b.dreh(m, 0, 0, [(r + 0.12, h - 0.02), (r * 0.72, h + 0.62), (0.3, h + 1.15), (0.3, h + 1.35), (0.02, h + 1.5)], 24, False)
    for s in (-1, 1):  # Leiter mit Rückenbügeln
        rohr(b.on, STEEL, (s * 0.22, 0.4, r + 0.16), (s * 0.22, h + 0.5, r + 0.16), 0.022, 5)
    for k in range(26):
        rohr(b.on, STEEL, (-0.22, 0.6 + k * 0.3, r + 0.16), (0.22, 0.6 + k * 0.3, r + 0.16), 0.014, 4)
    for k in range(6):
        y = 2.6 + k * 1.1
        b.on(STEEL).tube([(0.36 * math.cos(math.pi * i / 6), y, r + 0.16 + 0.62 * math.sin(math.pi * i / 6)) for i in range(7)], 0.014, seg=4)
    for i in (1, 3, 5):
        a = math.pi * i / 6
        rohr(b.on, STEEL, (0.36 * math.cos(a), 2.6, r + 0.16 + 0.62 * math.sin(a)), (0.36 * math.cos(a), 8.1, r + 0.16 + 0.62 * math.sin(a)), 0.012, 4)
    b.on(STEEL).tube([(-0.9, h + 0.55, 0.6), (-1.5, h + 0.9, 1.0), (-1.85, h + 0.5, 1.25), (-1.85, 0.6, 1.25)], 0.09, seg=8)
    b.on(0x9b3329).rbox((0.8, 1.0, 0.08), (0.9, 0.95, r * 0.88), 0.02)
    return b.t.skins


def traktor():
    """Alter Schlepper, Front +z, rund 3,3 m lang."""
    b = Bau()
    on, rot, reifen = b.on, 0xb5342b, 0x1d1d1f
    def rad(x, y, z, r, br, stollen):
        prof = [(x + s * br * 0.5, q) for s, q in ((-1, 0.62), (-1, 0.93), (-0.6, 1.0), (0.6, 1.0), (1, 0.93), (1, 0.62))]
        n = 22
        rows = [[(px, y + r * q * math.sin(k / n * TAU), z + r * q * math.cos(k / n * TAU)) for k in range(n + 1)] for px, q in prof]
        on(reifen).grid(rows, lambda p: ((p[0] - x) * 3, p[1] - y, p[2] - z))
        for s in (-1, 1):
            sch = [(x + s * br * 0.42, y + r * 0.63 * math.sin(k / 16 * TAU), z + r * 0.63 * math.cos(k / 16 * TAU)) for k in range(16)]
            on(0xd9b23a).face(sch, (s, 0, 0))
            on(DARK).ellipsoid((x + s * br * 0.44, y, z), (0.05, r * 0.16, r * 0.16), 8, 4)
        for k in range(stollen):
            a = k / stollen * TAU
            for s in (-1, 1):
                c = lambda u, e: (x + s * br * u, y + r * 1.03 * math.sin(a + e), z + r * 1.03 * math.cos(a + e))
                beam(on(reifen), c(0.04, 0.0), c(0.48, 0.13), 0.06, 0.07, (0, math.sin(a), math.cos(a)))
    for s in (-1, 1):
        rad(s * 0.78, 0.78, -0.75, 0.78, 0.42, 16)
        rad(s * 0.66, 0.42, 1.25, 0.42, 0.22, 12)
        rows = [[(s * (0.55 + 0.52 * u), 0.78 + 0.9 * math.sin(a), -0.75 + 0.9 * math.cos(a)) for u in (0, 1)] for a in [math.radians(20 + 14 * k) for k in range(10)]]  # Kotflügel
        on(rot).grid(rows, lambda p: (0, p[1] - 0.78, p[2] + 0.75))
        on(rot).grid([[(x, y - 0.04, z) for x, y, z in r] for r in rows], lambda p: (0, 0.78 - p[1], -0.75 - p[2]))
        on(0xf4e7b8).ellipsoid((s * 0.3, 1.18, 1.62), (0.1, 0.1, 0.06), 10, 6)
        on(DARK).rbox((0.12, 0.05, 0.5), (s * 0.45, 0.62, 0.1), 0.01)
    on(DARK).rbox((0.46, 0.5, 2.2), (0, 0.72, 0.35), 0.05)
    rohr(on, DARK, (-0.62, 0.42, 1.25), (0.62, 0.42, 1.25), 0.06)
    rohr(on, DARK, (-0.75, 0.78, -0.75), (0.75, 0.78, -0.75), 0.12)
    on(rot).rbox((0.56, 0.56, 1.45), (0, 1.16, 0.92), 0.1)
    on(rot).rbox((0.62, 0.36, 0.35), (0, 1.2, 0.05), 0.05)
    on(IRON).rbox((0.44, 0.46, 0.04), (0, 1.12, 1.65), 0.02)
    for k in range(6):
        on(ZINC).rbox((0.42, 0.018, 0.02), (0, 0.94 + k * 0.075, 1.68), 0)
    for s in (-1, 1):
        for k in range(5):
            on(IRON).rbox((0.012, 0.24, 0.05), (s * 0.284, 1.12, 0.5 + k * 0.14), 0)
        on(0xe8e2d0).rbox((0.01, 0.06, 0.9), (s * 0.285, 1.34, 0.95), 0)
    on(IRON).tube([(0.16, 1.42, 1.05), (0.16, 2.1, 1.05), (0.16, 2.2, 0.98)], 0.035, seg=8)
    rohr(on, DARK, (0, 1.3, 0.0), (0, 1.62, -0.22), 0.025, 6)
    on(DARK).tube([(0.2 * math.cos(k / 14 * TAU), 1.64 + 0.09 * math.sin(k / 14 * TAU), -0.24 + 0.18 * math.sin(k / 14 * TAU)) for k in range(15)], 0.018, seg=5)
    on(DARK).rbox((0.46, 0.07, 0.4), (0, 1.12, -0.72), 0.03)
    on(DARK).rbox((0.46, 0.3, 0.06), (0, 1.3, -0.93), 0.03)
    rohr(on, IRON, (0, 0.8, -0.7), (0, 1.1, -0.72), 0.05)
    rohr(on, IRON, (0, 0.5, -0.9), (0, 0.5, -1.65), 0.04)
    for s in (-1, 1):
        rohr(on, IRON, (s * 0.35, 0.55, -1.1), (s * 0.4, 0.42, -1.75), 0.03)
    return b.t.skins


def ballen(on, x, y, z, r=0.72, br=1.2, dreh=0.0, seed=1):
    """Liegender Rundballen, Achse in x (um `dreh` um y gedreht)."""
    rng, n = random.Random(seed), 20
    c, s = math.cos(dreh), math.sin(dreh)
    def P(u, a, q):
        return (x + u * c + q * math.cos(a) * s, y + q * math.sin(a), z - u * s + q * math.cos(a) * c)
    def N(u, a):
        return (u * c + math.cos(a) * s, math.sin(a), -u * s + math.cos(a) * c)
    rr = [r * rng.uniform(0.97, 1.02) for _ in range(n)]
    us = [-0.5, -0.44, -0.2, 0.0, 0.2, 0.44, 0.5]
    for i in range(n):
        a0, a1, r0, r1 = i / n * TAU, (i + 1) / n * TAU, rr[i], rr[(i + 1) % n]
        for k, (u0, u1) in enumerate(zip(us, us[1:])):
            f0, f1 = 0.94 if k == 0 else 1, 0.94 if k == 5 else 1
            on(STROH if (k + i // 5) % 2 else 0xc29d4a).face([P(u0 * br, a0, r0 * f0), P(u1 * br, a0, r0 * f1), P(u1 * br, a1, r1 * f1), P(u0 * br, a1, r1 * f0)], N(0, (a0 + a1) / 2))
    for e in (-1, 1):
        for k, (q0, q1) in enumerate(((0, 0.2), (0.2, 0.45), (0.45, 0.72), (0.72, 0.94))):
            for i in range(n):
                a0, a1 = i / n * TAU, (i + 1) / n * TAU
                m = STROH2 if k % 2 else 0xd2b064
                pts = [P(e * br / 2, a0, rr[i] * q0), P(e * br / 2, a0, rr[i] * q1), P(e * br / 2, a1, rr[(i + 1) % n] * q1), P(e * br / 2, a1, rr[(i + 1) % n] * q0)]
                on(m).face(pts if q0 else pts[1:], N(e * 1000, 0))
    for u in (-0.26, 0.0, 0.26):  # Bindung
        on(0xe9e4d2).tube([P(u * br, i / n * TAU, rr[i % n] + 0.004) for i in range(n + 1)], 0.008, seg=3)


def strohballen():
    b = Bau()
    ballen(b.on, 0, 0.68, 0)
    return b.t.skins


def strohstapel():
    """Fünf Rundballen übereinander, einer daneben, dazu die Heugabel."""
    b = Bau()
    for k, (x, y, z) in enumerate(((0, 0.7, -1.44), (0, 0.7, 0), (0, 0.7, 1.44), (0, 1.94, -0.72), (0, 1.94, 0.72))):
        ballen(b.on, x + (0.06 if k % 2 else -0.05), y, z, seed=k + 2)
    rohr(b.on, HOLZ, (0.95, 0.0, 1.0), (0.72, 1.65, 0.75), 0.018, 6)
    for s in (-1, 0, 1):
        b.on(STEEL).tube([(0.72, 1.62, 0.75), (0.71 + s * 0.02, 1.75, 0.74 + s * 0.09), (0.66 + s * 0.02, 2.0, 0.7 + s * 0.09)], 0.008, seg=4)
    return b.t.skins


def weidezaun():
    """Vier Meter Holzzaun längs z."""
    b, rng = Bau(), random.Random(9)
    for z in (-1, 1):
        b.dreh(ALT, 0, z, [(0.075, -0.8), (0.07, 1.12), (0.045, 1.2)], 7)
    for y in (0.35, 0.68, 1.0):
        d = [rng.uniform(-0.02, 0.02) for _ in range(5)]
        b.on(HOLZ).tube([(0.085, y + d[k % 4], -2 + k) for k in range(5)], 0.042, seg=6)
    return b.t.skins


# ---------------------------------------------------------------- Windrad
def windrad():
    """Turm 30 m mit Gondel; Rotor sitzt als eigenes Modell bei y = 30,7 vor der Gondel (-z)."""
    b = Bau()
    on, weiss = b.on, 0xeff0ec
    b.dreh(BETON, 0, 0, [(2.1, -1.5), (2.1, 0.12), (1.95, 0.2)], 24)
    b.dreh(weiss, 0, 0, [(0.95, 0.2), (0.8, 10), (0.66, 20), (0.5, 30)], 24, False)
    for y in (0.24, 10, 20):
        r = 0.95 - (0.95 - 0.5) * y / 30
        b.dreh(0xcfd2d0, 0, 0, [(r + 0.0, y - 0.05), (r + 0.05, y - 0.04), (r + 0.05, y + 0.04), (r, y + 0.05)], 24, False)
    on(0x5d6a72).rbox((0.8, 1.9, 0.08), (0, 1.55, 0.92), 0.05, 0.0)
    on(STEEL).rbox((0.05, 0.2, 0.05), (0.28, 1.5, 0.98), 0.01)
    for k in range(3):
        b.quader(STEEL, -0.55, 0.55, 0.0, 0.2 * (3 - k), 0.95 + 0.3 * k, 0.95 + 0.3 * (k + 1))
    for s in (-1, 1):
        on(STEEL).tube([(s * 0.55, 0.0, 1.8), (s * 0.55, 1.0, 1.8), (s * 0.55, 1.6, 0.98)], 0.022, seg=5)
    b.dreh(0xcfd2d0, 0, 0, [(0.62, 29.9), (0.62, 30.15)], 20)
    n = 16  # Gondel aus Querschnitten
    rows = [[(w * math.copysign(abs(math.cos(a)) ** 0.6, math.cos(a)), 30.75 + dy + h * math.copysign(abs(math.sin(a)) ** 0.6, math.sin(a)), z) for a in [k / n * TAU for k in range(n + 1)]]
            for z, w, h, dy in ((-1.55, 0.5, 0.5, 0), (-1.3, 0.66, 0.66, 0), (0, 0.78, 0.76, 0.05), (1.8, 0.74, 0.7, 0.08), (2.6, 0.55, 0.5, 0.12), (2.75, 0.3, 0.25, 0.12))]
    on(weiss).grid(rows, lambda p: (p[0], p[1] - 30.75, 0.0001))
    on(weiss).face(rows[-1][:-1], (0, 0, 1))
    on(weiss).face(rows[0][:-1], (0, 0, -1))
    for s in (-1, 1):
        for k in range(5):
            on(DARK).rbox((0.02, 0.05, 0.7), (s * 0.77, 30.6 + k * 0.1, 1.3), 0)
    on(0xc8352a).rbox((0.012, 0.16, 3.0), (0.785, 31.05, 0.35), 0)
    on(0xc8352a).rbox((0.012, 0.16, 3.0), (-0.785, 31.05, 0.35), 0)
    rohr(on, DARK, (0, 31.4, 2.0), (0, 32.2, 2.0), 0.025, 5)  # Windmesser und Warnlicht
    rohr(on, DARK, (-0.25, 32.15, 2.0), (0.25, 32.15, 2.0), 0.015, 4)
    b.dreh('licht#ff3a2a', 0.0, 0.9, [(0.1, 31.55), (0.12, 31.7), (0.05, 31.82)], 8)
    return b.t.skins


def rotor():
    """Drei Blätter, Radius 9 m, Achse z, Drehpunkt im Ursprung der Höhe."""
    b = Bau()
    on, weiss = b.on, 0xf3f4f0
    zc = -2.15
    n = 18
    rows = [[(r * math.cos(k / n * TAU), r * math.sin(k / n * TAU), zc + z) for k in range(n + 1)] for z, r in ((0.6, 0.48), (0.1, 0.56), (-0.35, 0.44), (-0.62, 0.2), (-0.68, 0.02))]
    on(weiss).grid(rows, lambda p: (p[0], p[1], -0.15))
    st = [(0.4, 0.19, 0.19, 90), (1.2, 0.24, 0.2, 70), (2.2, 0.46, 0.13, 26), (4.0, 0.38, 0.09, 14), (6.2, 0.27, 0.06, 7), (8.2, 0.16, 0.035, 3), (8.9, 0.07, 0.015, 1), (9.0, 0.02, 0.006, 0)]
    prof = [(1.0, 0.0), (0.55, 0.62), (0.0, 1.0), (-0.45, 0.9), (-0.72, 0.35), (-0.72, -0.35), (-0.45, -0.8), (0.0, -0.7), (0.55, -0.3), (1.0, 0.0)]
    for bl in range(3):
        a = bl / 3 * TAU + math.pi / 2
        ex, ey = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
        rows = []
        for r, c, d, tw in st:
            t = math.radians(tw)
            ring = []
            for u, v in prof:
                q, w = u * c * math.cos(t) - v * d * math.sin(t), u * c * math.sin(t) + v * d * math.cos(t)
                ring.append((ex[0] * r + ey[0] * q, ex[1] * r + ey[1] * q, zc - w))
            rows.append(ring)
        for k in range(len(rows) - 1):
            r0 = st[k][0]
            m = 0xc8352a if 6.0 < r0 < 8 else weiss
            cen = [sum(p[i] for p in rows[k][:-1] + rows[k + 1][:-1]) / (2 * len(prof) - 2) for i in range(3)]
            on(m).grid([rows[k], rows[k + 1]], lambda p, c=cen: (p[0] - c[0] - ex[0] * ((p[0] - c[0]) * ex[0] + (p[1] - c[1]) * ex[1]), p[1] - c[1] - ex[1] * ((p[0] - c[0]) * ex[0] + (p[1] - c[1]) * ex[1]), p[2] - c[2]))
    return b.t.skins


# ---------------------------------------------------------------- Landtankstelle
def tankstelle():
    """Ladenbau 10 x 6 m bei z = -8, Dach 14 x 9 m über zwei Säulen bei z = 4 (Maße wie in country.ts)."""
    b = Bau()
    on = b.on
    rot, creme, blau = 0xc63a2c, 0xf0e6cd, 0x2d6f86
    b.quader(0x8d8c86, -7.9, 7.9, -1.0, 0.05, -1.4, 9.6)  # Betonplatte mit Fugen
    for x in (-4, 0, 4):
        b.quader(0x66665f, x - 0.02, x + 0.02, 0.05, 0.056, -1.4, 9.6)
    for z in (1.0, 4.0, 7.0):
        b.quader(0x66665f, -7.9, 7.9, 0.05, 0.056, z - 0.02, z + 0.02)
    b.quader(0x9a988f, -5.6, 5.6, -1.0, 0.12, -5.0, -3.6)
    # Laden
    W, D, H, zc = 10, 6, 3.6, -8
    ws = b.haus(W, D, 0, zc)
    for i, w in enumerate(ws):
        if i == 0:
            loch = [Loch(3.0, 0.75, 4.6, 1.9, 'glas', cols=3, rows=(0.72,), rahmen=0xd9dcdc), Loch(6.55, 0.12, 1.2, 2.4, 'glastuer', rahmen=0xd9dcdc), Loch(8.6, 1.1, 1.3, 1.3, cols=2)]
        elif i == 2:
            loch = [Loch(2.5, 0.1, 1.0, 2.2, 'tuer', tuer=0x7a7f7c), Loch(7, 2.2, 1.6, 0.6)]
        else:
            loch = [Loch(3, 1.1, 1.6, 1.3)]
        w.flaeche(T, -1, H + 0.55, loch, t=0.16)
        w.bar(blau, 0, w.L, 0.0, 0.55, 0, 0.02) if i != 0 else [w.bar(blau, a, c, 0, 0.55, 0, 0.02) for a, c in ((0, 5.9), (7.2, 10))]
        w.prof(rot, [(0, H + 0.18), (0.05, H + 0.16), (0.05, H - 0.1), (0, H - 0.12)], -0.05, w.L + 0.05)
    b.flachdach(W, D, H + 0.55, 0.45, x=0, z=zc, wand=creme, kante=0xd9dcdc)
    v = ws[0]
    on(creme).rbox((5.4, 0.95, 0.14), (0, H + 1.0, zc + D / 2 - 0.1), 0.06)  # Schriftzug auf der Attika
    on(rot).rbox((5.56, 1.1, 0.1), (0, H + 1.0, zc + D / 2 - 0.15), 0.08)
    b.t.text(rot, lambda u, y, o: (u, y, zc + D / 2 - 0.03 + o), 'OASE', -1.25, H + 1.0, 0.86)
    b.t.text(blau, lambda u, y, o: (u, y, zc + D / 2 - 0.03 + o), 'IMBISS · KAFFEE', 1.25, H + 1.12, 0.26)
    b.t.text(blau, lambda u, y, o: (u, y, zc + D / 2 - 0.03 + o), 'REIFENDIENST', 1.25, H + 0.82, 0.26)
    v.bar(rot, 0.3, 7.6, 2.86, 2.96, 0, 1.35)  # Vordach
    v.bar(creme, 0.3, 7.6, 2.96, 3.0, 0, 1.3)
    v.bar(L, 0.6, 7.3, 2.835, 2.862, 0.5, 0.62)
    for u in (0.45, 7.45):
        on(STEEL).tube([v.P(u, 2.96, 1.25), v.P(u, 3.5, 0.02)], 0.016, seg=4)
    b.klima(-2.6, zc - 0.8, H + 0.1)
    b.rohr(3.4, zc - 1.6, H + 0.1, 0.9)
    # vor dem Laden: Eistruhe, Getränkeautomat, Reifen, Feuerlöscher
    z0 = zc + D / 2
    on(0xe9edee).rbox((1.35, 0.95, 0.6), (-3.9, 0.6, z0 + 0.42), 0.05)
    on(0x5aa7cf).rbox((1.2, 0.36, 0.01), (-3.9, 0.66, z0 + 0.725), 0)
    b.t.text(WHITE, lambda u, y, o: (u, y, z0 + 0.735 + o), 'EIS', -3.9, 0.66, 0.34)
    on(0xb3261f).rbox((0.8, 1.85, 0.62), (3.72, 1.05, z0 + 0.4), 0.05)
    on(L).rbox((0.6, 0.95, 0.01), (3.66, 1.38, z0 + 0.715), 0)
    b.t.text(rot, lambda u, y, o: (u, y, z0 + 0.722 + o), 'COLA', 3.66, 1.5, 0.22)
    on(DARK).rbox((0.4, 0.14, 0.02), (3.66, 0.5, z0 + 0.715), 0)
    for k in range(4):  # Reifenstapel
        b.dreh(0x1f1f21, 4.75, z0 + 0.45, [(0.2, 0.12 + k * 0.2), (0.33, 0.13 + k * 0.2), (0.36, 0.21 + k * 0.2), (0.33, 0.3 + k * 0.2), (0.2, 0.31 + k * 0.2)], 14, False)
    # Dach über den Säulen
    zs, X, Z = 4, 7, 4.5
    b.quader(0xe9e7df, -X, X, 4.3, 4.72, zs - Z, zs + Z, True)
    b.rund(rot, 2 * X, 2 * Z, [(0, 4.82), (0.06, 4.8), (0.06, 4.52), (0, 4.5)], 0, zs)
    b.rund(blau, 2 * X, 2 * Z, [(0, 4.44), (0.045, 4.42), (0.045, 4.34), (0, 4.32)], 0, zs)
    b.rund(0xd9dcdc, 2 * X, 2 * Z, [(-0.2, 4.72), (-0.2, 4.82), (0, 4.82)], 0, zs)
    for s in (1, -1):
        b.t.text(creme, lambda u, y, o, s=s: (s * u, y, zs + s * (Z + 0.065 + o)), 'OASE TANKSTELLE', 0, 4.655, 0.24)
    for x in (-5, 5):
        for z in (0.5, 7.5):
            b.quader(0xdfe0dc, x - 0.17, x + 0.17, -0.8, 4.3, z - 0.17, z + 0.17)
            b.quader(rot, x - 0.18, x + 0.18, 0.9, 1.25, z - 0.18, z + 0.18)
            b.dreh(0xd9b23a, x, z, [(0.34, 0.05), (0.34, 0.35), (0.28, 0.4)], 10)
    for x in (-3.6, 0, 3.6):
        for z in (2.2, 5.8):
            on(L).rbox((1.1, 0.04, 0.45), (x, 4.29, z), 0.01)
            on(0xc9ccca).rbox((1.24, 0.05, 0.6), (x, 4.285, z), 0.01) if False else None
    for x in (-2.5, 2.5):  # Zapfinsel mit Säule
        b.quader(0xb9b7ae, x - 0.6, x + 0.6, 0.05, 0.2, zs - 1.5, zs + 1.5)
        on(creme).rbox((0.62, 1.5, 0.95), (x, 0.95, zs), 0.07)
        on(rot).rbox((0.66, 0.34, 0.99), (x, 1.68, zs), 0.08)
        b.dreh(L, x, zs, [(0.12, 1.85), (0.24, 1.98), (0.27, 2.14), (0.2, 2.3), (0.04, 2.38)], 12)
        for s in (-1, 1):
            on(IRON).rbox((0.01, 0.4, 0.62), (x + s * 0.315, 1.24, zs), 0)
            for k in range(2):
                on(0xe8f0e2).rbox((0.01, 0.12, 0.5), (x + s * 0.322, 1.34 - k * 0.18, zs), 0)
            on(DARK).rbox((0.08, 0.22, 0.09), (x + s * 0.36, 1.0, zs + 0.34), 0.015)
            on(0x111214).tube([(x + s * 0.34, 1.62, zs + 0.4), (x + s * 0.5, 1.2, zs + 0.56), (x + s * 0.48, 0.45, zs + 0.52), (x + s * 0.38, 0.9, zs + 0.36)], 0.018, seg=5)
        for z in (zs - 1.35, zs + 1.35):
            b.dreh(0xd9b23a, x, z, [(0.07, 0.2), (0.07, 0.95), (0.03, 1.0)], 8)
        on(0x3d6b52).rbox((0.32, 0.5, 0.32), (x, 0.45, zs - 0.85), 0.03)
    return b.t.skins


# ---------------------------------------------------------------- Ruine
def ruinenwand(h, seed, fenster=False):
    """Gebrochene Mauer 5 x 0,6 m aus Quadern: Zellen einer Wand, der obere Rand ist abgebröckelt."""
    b, rng = Bau(), random.Random(seed)
    nx, zeile, tief = 10, 0.42, 0.3
    ny = max(3, round(h / zeile)) + 2
    zeile = h / (ny - 2)
    top = []
    cur = rng.uniform(0.5, 1.0)
    for i in range(nx):
        cur = min(1, max(0.3, cur + rng.uniform(-0.2, 0.19)))
        top.append(cur)
    m = max(top)
    voll = {(i, j) for i in range(nx) for j in range(ny) if j < 2 + (ny - 2) * top[i] / m - 0.4}
    if fenster:
        voll -= {(i, j) for i in (4, 5) for j in range(4, 7)}
    for i in range(nx):  # einzelne Lücken am Rand
        if rng.random() < 0.25:
            t = max((j for j in range(ny) if (i, j) in voll), default=0)
            if t > 3:
                voll.discard((i, t))
    jit = {}
    def P(i, j, s):
        k = (i, j, s)
        if k not in jit:
            a = 0.0 if j <= 2 else 0.05 + 0.05 * j / ny
            jit[k] = (-2.5 + i * 0.5 + rng.uniform(-a, a), (j - 2) * zeile + rng.uniform(-a, a) * 0.8, s * (tief - 0.012 * max(0, j - 2)) + rng.uniform(-a, a) * 0.6)
        return jit[k]
    st = [lit('stein', c) for c in (0xb59c72, 0xb0976d, 0xbaa278)]
    for (i, j) in voll:
        m = st[(i * 7 + j * 5 + seed) % 3]
        for s in (-1, 1):
            b.on(m).face([P(i, j, s), P(i + 1, j, s), P(i + 1, j + 1, s), P(i, j + 1, s)], (0, 0, s))
        for (di, dj), pts, n in (((0, 1), [(i, j + 1), (i + 1, j + 1)], (0, 1, 0)), ((0, -1), [(i, j), (i + 1, j)], (0, -1, 0)), ((-1, 0), [(i, j), (i, j + 1)], (-1, 0, 0)), ((1, 0), [(i + 1, j), (i + 1, j + 1)], (1, 0, 0))):
            if (i + di, j + dj) in voll or j + dj < 0:
                continue
            (a, c), (e, f) = pts
            b.on(0xa8906a).face([P(a, c, 1), P(e, f, 1), P(e, f, -1), P(a, c, -1)], n)
    if fenster:  # Sturzbalken
        b.quader(ALT, -0.75, 0.75, 5 * zeile, 5 * zeile + 0.18, -0.24, 0.24, True)
    for k in range(13):  # Schutt am Fuß
        x, z, r = rng.uniform(-2.7, 2.7), rng.choice([-1, 1]) * rng.uniform(0.45, 1.3), rng.uniform(0.1, 0.27)
        c = [(x + r * math.cos(a) * rng.uniform(0.8, 1.2), z + r * math.sin(a) * rng.uniform(0.8, 1.2)) for a in [q / 5 * TAU + k for q in range(5)]]
        mm, hh = [0xb59c72, 0x9f8963, 0xc0a980][k % 3], r * rng.uniform(0.7, 1.2)
        ob = [(x + (p - x) * 0.7, hh * rng.uniform(0.8, 1.1), z + (q - z) * 0.7) for p, q in c]
        for q in range(5):
            (p0, z0), (p1, z1) = c[q], c[(q + 1) % 5]
            b.on(mm).face([(p0, -0.3, z0), (p1, -0.3, z1), ob[(q + 1) % 5], ob[q]], ((p0 + p1) / 2 - x, 0.05, (z0 + z1) / 2 - z))
        b.on(mm).face(ob, (0, 1, 0))
    return b.t.skins


def ruinenhof():
    """Boden der Ruine: gesprungene Platten, zwei Säulen (eine umgestürzt), Tonkrüge."""
    b, rng = Bau(), random.Random(4)
    for i in range(-4, 4):
        for j in range(-4, 4):
            if rng.random() < 0.35 or math.hypot(i + 0.5, j + 0.5) > 4.4:
                continue
            x, z, h = i * 1.2 + rng.uniform(-0.05, 0.05), j * 1.2 + rng.uniform(-0.05, 0.05), rng.uniform(0.02, 0.09)
            b.quader([0xb8a27c, 0xa9946f, 0xc2ad87][(i + j) % 3], x, x + 1.12, -0.5, h, z, z + 1.12)
    st = 0xc4b08a
    b.saeule(st, 1.6, -1.2, 0.05, 2.7, 0.3, 10, False)
    b.quader(st, -2.4, -1.5, -0.3, 0.3, 0.9, 1.8)
    n = 14
    for k, (x0, x1) in enumerate(((-1.3, 0.1), (0.25, 1.5))):  # liegende Trommeln
        rows = [[(x, 0.32 + 0.3 * math.sin(a), 1.5 + 0.25 * k + 0.3 * math.cos(a)) for a in [q / n * TAU for q in range(n + 1)]] for x in (x0, x1)]
        b.on(st).grid(rows, lambda p, k=k: (0, p[1] - 0.32, p[2] - 1.5 - 0.25 * k))
        for r, s in ((rows[0], -1), (rows[1], 1)):
            b.on(0xb09b76).face(r[:-1], (s, 0, 0))
    for x, z, s in ((-2.9, -1.6, 1.0), (-2.4, -2.1, 0.7)):
        b.dreh(0x9c5a3c, x, z, [(0.12 * s, 0), (0.27 * s, 0.22 * s), (0.28 * s, 0.4 * s), (0.13 * s, 0.62 * s), (0.17 * s, 0.7 * s)], 12, False)
    return b.t.skins


# ---------------------------------------------------------------- Dorf
def dorfhaus(art):
    """Giebelhaus 8,5 x 7,5 m, Traufe 4 m; reicht 2,4 m unter den Boden (Hanglage)."""
    b, rng = Bau(), random.Random(ord(art))
    W, D, H, R = 8.5, 7.5, 4.0, 2.2
    dach, holz, stein = {'A': (lit('ziegel', 0x8a3b2b), 0x3d5a6b, True), 'B': (lit('ziegel', 0x7a3a2a), 0x6b3a2a, False), 'C': (lit('schiefer', 0x5a4a40), 0x35563f, True)}[art]
    ws = b.haus(W, D)
    b.rund(SOCKEL, W, D, [(0, 0.55), (0.07, 0.5), (0.07, -2.4)])
    for i, w in enumerate(ws):
        if i == 0:
            tu = {'A': 4.25, 'B': 2.3, 'C': 6.2}[art]
            fe = {'A': (1.6, 6.9), 'B': (4.9, 7.1), 'C': (1.4, 3.6)}[art]
            loch = [Loch(tu, 0.05, 1.1, 2.25, 'tuer', tuer=holz)] + [Loch(u, 1.1, 1.05, 1.35, rows=(0.5,)) for u in fe]
        else:
            loch = [Loch(u * w.L, 1.1, 1.0, 1.35, rows=(0.5,)) for u in ((0.27, 0.73) if i != 2 else (0.3, 0.7))]
        w.flaeche(T, 0, H, loch, t=0.22)
        for h in loch:
            if h.art == 'tuer':
                w.bar(stein and NATUR or BETON, h.u0 - 0.18, h.u1 + 0.18, h.y1, h.y1 + 0.2, 0, 0.05)
                w.bar(NATUR, h.u0 - 0.35, h.u1 + 0.35, -2.4, 0.04, 0, 0.9)
                w.bar(NATUR, h.u0 - 0.35, h.u1 + 0.35, -2.4, -0.16, 0.9, 1.25)
                w.bar(NATUR, h.u0 - 0.35, h.u1 + 0.35, -2.4, -0.36, 1.25, 1.6)
                w.bar(L, h.u1 + 0.24, h.u1 + 0.38, 1.85, 2.1, 0, 0.16)
            else:
                laden(w, h, holz, 0.3)
                w.prof(NATUR, [(0, h.y0), (0.12, h.y0 - 0.02), (0.12, h.y0 - 0.1), (0, h.y0 - 0.12)], h.u0 - 0.08, h.u1 + 0.08)
        if stein:  # Eckquader
            for k in range(9):
                y, l = 0.55 + k * 0.38, 0.5 if k % 2 else 0.3
                w.bar(NATUR, 0, l, y, y + 0.35, 0, 0.03)
                w.bar(NATUR, w.L - (0.8 - l), w.L, y, y + 0.35, 0, 0.03)
    b.satteldach(W, D, H, R, dach, T, u=0.4, trauf=ALT if art != 'B' else 0xcfc6b4)
    for i in (0, 2):
        w = ws[i]
        w.q(G, 3.85, 4.65, H + 0.35, H + 1.15, 0.012)
        for u in (3.8, 4.22, 4.63):
            w.bar(WHITE, u, u + 0.06, H + 0.32, H + 1.18, 0, 0.05)
        for y in (H + 0.3, H + 1.14):
            w.bar(WHITE, 3.8, 4.69, y, y + 0.06, 0, 0.05)
    kamin(b, -1.5 if art != 'C' else 1.5, -1.0, H + 0.9, H + R + 0.75, NATUR if art == 'B' else lit('klinker', 0x8a4a38))
    for i in (1, 3):
        b.fallrohr(ws[i], 0.22 if i == 3 else D - 0.22, H - 0.12)
    if art == 'B':  # Holzstapel an der Seitenwand
        w = ws[3]
        for r in range(6):
            for k in range(11):
                u, y = 0.7 + k * 0.17 + (r % 2) * 0.08, 0.1 + r * 0.15
                w.on(0x7b5a3c).tube([w.P(u, y, 0.08), w.P(u, y, 0.48)], 0.075, seg=6)
                w.on(0xd1ac78).face([w.P(u + 0.07 * math.cos(q / 6 * TAU), y + 0.07 * math.sin(q / 6 * TAU), 0.483) for q in range(6)], w.n)
        w.bar(ALT, 0.5, 2.9, 1.1, 1.16, 0, 0.62)
    elif art == 'A':
        for h in (Loch(1.6, 1.1, 1.05, 1.35), Loch(6.9, 1.1, 1.05, 1.35)):
            kasten(ws[0], h, rng)
    return b.t.skins


def lehmhaus(art):
    """Lehmhaus der Wüste 8,5 x 7,5 m mit runder Brüstung, Balkenköpfen und Leiter; Dach 4 m."""
    b = Bau()
    on = b.on
    W, D, H = 8.5, 7.5, 4.0
    tuer, tief = (0x2f7f93, 0x2f7f93) if art == 'A' else (0x7a4a2c, 0x8a5a34)
    ws = b.haus(W, D)
    b.rund(T, W, D, [(0, 0.9), (0.16, 0.0), (0.28, -2.4)])  # geböschter Fuß
    for i, w in enumerate(ws):
        if i == 0:
            tu = 4.25 if art == 'A' else 2.6
            loch = [Loch(tu, 0.05, 1.1, 2.2, 'tuer', tuer=tuer), Loch(1.7 if art == 'A' else 5.0, 1.3, 0.9, 1.0, rahmen=tief), Loch(6.8 if art == 'A' else 7.0, 1.3, 0.9, 1.0, rahmen=tief)]
        else:
            loch = [Loch(u * w.L, 1.4, 0.75, 0.85, rahmen=tief) for u in ((0.3, 0.7) if i != 2 else (0.5,))]
        w.flaeche(T, 0, H - 0.1, loch, t=0.34)
        for h in loch:
            w.bar(ALT, h.u0 - 0.2, h.u1 + 0.2, h.y1, h.y1 + 0.17, -0.02, 0.05)
            if h.art == 'tuer':
                for k, y in enumerate((0.02, -0.18, -0.38)):
                    w.bar(BETON if False else T, h.u0 - 0.35, h.u1 + 0.35, -2.4, y, 0 if k == 0 else 0.55 + 0.35 * k, 0.9 + 0.35 * k)
                w.bar(L, h.u1 + 0.25, h.u1 + 0.4, 1.8, 2.05, 0, 0.16)
        if i in (0, 2):
            for k in range(9):  # Balkenköpfe
                u = 0.55 + k * (w.L - 1.1) / 8
                on(ALT).tube([w.P(u, H - 0.55, 0), w.P(u, H - 0.57, 0.52)], 0.095, seg=8)
        else:
            for u in (2.0, w.L - 2.0):  # Speier
                w.bar(ALT, u - 0.12, u + 0.12, H - 0.35, H - 0.3, -0.1, 0.55)
                for s in (-1, 1):
                    w.bar(ALT, u + s * 0.12 - 0.02, u + s * 0.12 + 0.02, H - 0.35, H - 0.18, -0.1, 0.55)
    p = [(0, H - 0.1), (-0.04, H + 0.12), (-0.16, H + 0.24), (-0.3, H + 0.2), (-0.38, H + 0.02), (-0.4, H - 0.4)]
    for (o0, y0), (o1, y1) in zip(p, p[1:]):  # runde Brüstung
        b.rund(T, W, D, [(o1, y1), (o0, y0)] if y1 > y0 else [(o1, y1), (o0, y0)])
    on(0xb79f78).face([(-W / 2 + 0.3, H - 0.38, -D / 2 + 0.3), (W / 2 - 0.3, H - 0.38, -D / 2 + 0.3), (W / 2 - 0.3, H - 0.38, D / 2 - 0.3), (-W / 2 + 0.3, H - 0.38, D / 2 - 0.3)], (0, 1, 0))
    if art == 'B':  # zurückgesetzter Dachraum
        z0, z1, x0, x1 = -D / 2 + 0.6, 0.4, -W / 2 + 0.6, 0.2
        b.quader(T, x0, x1, H - 0.4, H + 1.5, z0, z1)
        b.quader(tuer, (x0 + x1) / 2 - 0.4, (x0 + x1) / 2 + 0.4, H - 0.38, H + 1.2, z1, z1 + 0.04)
    b.dreh(T, 2.7, -2.2, [(0.36, H - 0.4), (0.3, H + 0.9), (0.22, H + 1.05)], 10, False)
    b.dreh(0x2a2522, 2.7, -2.2, [(0.2, H + 0.9), (0.2, H + 0.95)], 10)
    w = ws[0]
    u0 = 5.6 if art == 'A' else 3.9
    for s in (-1, 1):  # Leiter aufs Dach
        rohr(on, ALT, w.P(u0 + s * 0.22, 0.0, 0.95), w.P(u0 + s * 0.2, H + 0.75, 0.08), 0.035, 6)
    for k in range(12):
        t = (k + 0.7) / 13
        rohr(on, ALT, w.P(u0 - 0.24, (H + 0.75) * t, 0.95 - 0.87 * t), w.P(u0 + 0.24, (H + 0.75) * t, 0.95 - 0.87 * t), 0.024, 5)
    for k, (u, s) in enumerate(((0.55, 1.0), (0.95, 0.65))):  # Krüge
        q = w.P(u, 0, 0.55 + 0.2 * k)
        b.dreh(0xa35f3e, q[0], q[2], [(0.13 * s, 0), (0.27 * s, 0.25 * s), (0.28 * s, 0.42 * s), (0.14 * s, 0.66 * s), (0.18 * s, 0.74 * s)], 12, False)
    for k in range(5):  # Chili-Schnüre an der Wand
        on(0xb52a1f).ellipsoid(w.P(7.75 if art == 'A' else 1.4, 2.3 - k * 0.16, 0.07), (0.08, 0.12, 0.07), 7, 4)
    return b.t.skins


def dorfbrunnen():
    b = Bau()
    on = b.on
    n = 14
    for r in range(3):  # Steinkranz aus einzelnen Quadern
        for k in range(n):
            a0, a1 = (k + 0.04 + 0.5 * (r % 2)) / n * TAU, (k + 0.96 + 0.5 * (r % 2)) / n * TAU
            y0, y1 = (-0.9 if r == 0 else r * 0.28), (r + 1) * 0.28 - 0.015
            q = lambda a, rr, y: (rr * math.cos(a), y, rr * math.sin(a))
            m, am = [0x9a958a, 0x88837a, 0xa6a196][(k * 5 + r * 3) % 3], (a0 + a1) / 2
            for rr, s in ((1.02, 1), (0.72, -1)):
                on(m).face([q(a0, rr, y0), q(a1, rr, y0), q(a1, rr, y1), q(a0, rr, y1)], (s * math.cos(am), 0, s * math.sin(am)))
            on(m).face([q(a0, 0.72, y1), q(a1, 0.72, y1), q(a1, 1.02, y1), q(a0, 1.02, y1)], (0, 1, 0))
    b.dreh(0xb3aea2, 0, 0, [(0.68, 0.84), (1.08, 0.84), (1.08, 0.94), (0.68, 0.94), (0.68, 0.5)], 28, False)
    on(0x24424f).face([(0.75 * math.cos(k / 20 * TAU), 0.42, 0.75 * math.sin(k / 20 * TAU)) for k in range(20)], (0, 1, 0))
    for s in (-1, 1):
        beam(on(ALT), (s * 0.92, 0.5, 0), (s * 0.92, 2.35, 0), 0.13, 0.13, (0, 0, 1))
        on(lit('schiefer', 0x6b4a36)).face([(-1.35, 2.85, 0), (1.35, 2.85, 0), (1.35, 2.2, s * 0.95), (-1.35, 2.2, s * 0.95)], (0, 1, s * 0.6))
        on(ALT).face([(-1.35, 2.8, 0), (1.35, 2.8, 0), (1.35, 2.15, s * 0.95), (-1.35, 2.15, s * 0.95)], (0, -1, -s * 0.6))
        for e in (-1, 1):
            beam(on(ALT), (e * 1.36, 2.84, 0), (e * 1.36, 2.17, s * 0.97), 0.05, 0.1)
            beam(on(ALT), (e * 0.92, 1.95, 0), (e * 0.92, 2.3, s * 0.6), 0.07, 0.07)
    rohr(on, HOLZ, (-0.98, 1.75, 0), (0.98, 1.75, 0), 0.09, 10)
    on(IRON).tube([(0.98, 1.75, 0), (1.12, 1.75, 0), (1.12, 1.45, 0), (1.32, 1.45, 0)], 0.018, seg=5)
    for k in range(7):
        on(0xc2ab7a).tube([(-0.16 + k * 0.045 + 0.0, 1.75 + 0.105 * math.cos(q / 8 * TAU), 0.105 * math.sin(q / 8 * TAU)) for q in range(9)], 0.02, seg=4)
    rohr(on, 0xc2ab7a, (0, 1.66, 0.1), (0, 1.34, 0.1), 0.014, 4)
    b.dreh(HOLZ, 0, 0.1, [(0.13, 0.98), (0.17, 1.24)], 10, False)
    b.dreh(IRON, 0, 0.1, [(0.158, 1.14), (0.17, 1.15), (0.17, 1.18), (0.162, 1.19)], 10, False)
    on(IRON).tube([(0.16 * math.cos(math.pi * k / 6), 1.24 + 0.12 * math.sin(math.pi * k / 6), 0.1) for k in range(7)], 0.01, seg=4)
    b.dreh(HOLZ, 1.35, 0.75, [(0.16, 0), (0.2, 0.32)], 10, False)
    b.dreh(0x24424f, 1.35, 0.75, [(0.18, 0.2), (0.18, 0.24)], 10)
    return b.t.skins


# ---------------------------------------------------------------- Rastplatz
def tisch(b, x, z):
    on = b.on
    for k in range(5):
        on(HOLZ).rbox((1.9, 0.05, 0.165), (x, 0.76, z - 0.36 + k * 0.18), 0.01)
    for s in (-1, 1):
        for k in range(2):
            on(HOLZ).rbox((1.9, 0.05, 0.17), (x, 0.46, z + s * (0.92 + k * 0.19)), 0.01)
        for e in (-1, 1):
            beam(on(ALT), (x + s * 0.68, 0.0, z + e * 0.78), (x + s * 0.68, 0.74, z + e * 0.26), 0.05, 0.11)
        beam(on(ALT), (x + s * 0.68, 0.4, z - 1.12), (x + s * 0.68, 0.4, z + 1.12), 0.05, 0.1)
        beam(on(ALT), (x + s * 0.68, 0.7, z - 0.42), (x + s * 0.68, 0.7, z + 0.42), 0.05, 0.08)


def schotterplatz():
    """Schotterfläche 13 x 11 m; das Spiel neigt sie mit dem Gelände."""
    b, rng = Bau(), random.Random(12)
    on = b.on
    rand = []
    for k in range(36):
        a = k / 36 * TAU
        c, s = math.cos(a), math.sin(a)
        q = 1 / (abs(c / 6.9) ** 5 + abs(s / 5.9) ** 5) ** 0.2 + rng.uniform(-0.22, 0.22)
        rand.append((q * c, q * s))
    ring = lambda f, y: [(x * f, y, z * f) for x, z in rand + rand[:1]]
    for f0, y0, f1, y1, m in ((1.05, -1.3, 1.0, -0.06, 0x75705f), (1.0, -0.06, 0.95, 0.05, 0x7f7869), (0.95, 0.05, 0.6, 0.075, 0x918a7c), (0.6, 0.075, 0.02, 0.085, 0x989183)):
        on(m).grid([ring(f0, y0), ring(f1, y1)], (0, 1, 0))
    for k in range(150):  # Schotterkörner
        x, z, r = rng.uniform(-6.2, 6.2), rng.uniform(-5.2, 5.2), rng.uniform(0.03, 0.075)
        a = rng.uniform(0, 1)
        q = [(x + r * math.cos(a + i * TAU / 3), 0.06, z + r * math.sin(a + i * TAU / 3)) for i in range(3)]
        for i in range(3):
            on([0xb1aa9b, 0x7a7467, 0xa09888][k % 3]).face([q[i], q[(i + 1) % 3], (x, 0.08 + r * 0.8, z)], (q[i][0] + q[(i + 1) % 3][0] - 2 * x, r, q[i][2] + q[(i + 1) % 3][2] - 2 * z))
    return b.t.skins


def picknicktisch():
    b = Bau()
    tisch(b, 0, 0)
    return b.t.skins


def schutzhuette():
    b = Bau()
    on, zs = b.on, 0.0
    for x in (-2.2, 2.2):  # Schutzhütte
        for z in (-2.4, 2.4):
            beam(on(ALT), (x, -0.6, zs + z), (x, 2.5, zs + z), 0.17, 0.17, (0, 0, 1))
            b.quader(NATUR, x - 0.2, x + 0.2, -0.6, 0.35, zs + z - 0.2, zs + z + 0.2)
            for d in (-1, 1):
                if abs(z + d) < 2.4:
                    beam(on(ALT), (x, 1.85, zs + z), (x, 2.45, zs + z + d * 0.6), 0.09, 0.09)
            beam(on(ALT), (x, 1.85, zs + z), (x - math.copysign(0.6, x), 2.45, zs + z), 0.09, 0.09)
        beam(on(ALT), (x, 2.56, zs - 2.75), (x, 2.56, zs + 2.75), 0.16, 0.18)
    for z in (-2.4, 0, 2.4):
        beam(on(ALT), (-2.35, 2.5, zs + z), (2.35, 2.5, zs + z), 0.12, 0.14)
        beam(on(ALT), (0, 2.5, zs + z), (0, 3.5, zs + z), 0.12, 0.12, (0, 0, 1))
        for s in (-1, 1):
            beam(on(ALT), (0, 3.62, zs + z), (s * 2.7, 2.6, zs + z), 0.1, 0.13)
    for s in (-1, 1):
        on(lit('schiefer', 0x7a4638)).face([(0, 3.76, zs - 2.8), (s * 2.95, 2.62, zs - 2.8), (s * 2.95, 2.62, zs + 2.8), (0, 3.76, zs + 2.8)], (s * 0.4, 1, 0))
        on(HOLZ).face([(0, 3.69, zs - 2.8), (s * 2.95, 2.55, zs - 2.8), (s * 2.95, 2.55, zs + 2.8), (0, 3.69, zs + 2.8)], (-s * 0.4, -1, 0))
        for e in (-1, 1):
            beam(on(ALT), (0, 3.73, zs + e * 2.82), (s * 2.97, 2.58, zs + e * 2.82), 0.05, 0.17)
        beam(on(ALT), (s * 2.96, 2.58, zs - 2.8), (s * 2.96, 2.58, zs + 2.8), 0.05, 0.12)
    tisch(b, 0, 0.2)
    return b.t.skins


def abfallkorb():
    b = Bau()
    on = b.on
    for x, z in ((0, 0),):
        for k in range(12):
            a = k / 12 * TAU
            on(0x3f6b4d).rbox((0.09, 0.78, 0.03), (x + 0.24 * math.cos(a), 0.47, z + 0.24 * math.sin(a)), 0) if k % 3 == 0 else rohr(on, 0x3f6b4d, (x + 0.24 * math.cos(a), 0.08, z + 0.24 * math.sin(a)), (x + 0.24 * math.cos(a), 0.86, z + 0.24 * math.sin(a)), 0.02, 5)
        for y in (0.12, 0.5, 0.86):
            b.dreh(0x2f5540, x, z, [(0.25, y - 0.02), (0.275, y), (0.25, y + 0.02)], 14, False)
        b.dreh(0x2f5540, x, z, [(0.32, 1.02), (0.2, 1.1), (0.03, 1.12)], 14, False)
        for s in (-1, 1):
            rohr(on, 0x2f5540, (x + s * 0.24, 0.86, z), (x + s * 0.24, 1.04, z), 0.015, 4)
        b.dreh(0x26292b, x, z, [(0.21, 0.1), (0.21, 0.8)], 12)
    return b.t.skins


def grill():
    b = Bau()
    on, gx, gz = b.on, 0.0, 0.0
    b.quader(NATUR, gx - 0.6, gx + 0.6, -0.4, 0.7, gz - 0.45, gz + 0.3)
    b.quader(0x2b2725, gx - 0.42, gx + 0.42, 0.7, 0.72, gz - 0.3, gz + 0.22)
    for s in (-1, 1):
        b.quader(NATUR, gx + s * 0.52 - 0.09, gx + s * 0.52 + 0.09, 0.7, 0.95, gz - 0.45, gz + 0.3)
    b.quader(NATUR, gx - 0.61, gx + 0.61, 0.7, 1.3, gz - 0.5, gz - 0.32)
    for k in range(9):
        rohr(on, STEEL, (gx - 0.42 + k * 0.105, 0.9, gz - 0.32), (gx - 0.42 + k * 0.105, 0.9, gz + 0.3), 0.009, 4)
    return b.t.skins


def wandertafel():
    b = Bau()
    on, tx, tz = b.on, 0.0, 0.0
    for s in (-1, 1):
        beam(on(ALT), (tx, -0.5, tz + s * 0.85), (tx, 2.05, tz + s * 0.85), 0.11, 0.11, (0, 0, 1))
        on(ALT).face([(tx, 2.42, tz - 1.15), (tx + s * 0.42, 2.1, tz - 1.15), (tx + s * 0.42, 2.1, tz + 1.15), (tx, 2.42, tz + 1.15)], (s, 1, 0))
        on(BALKEN).face([(tx, 2.38, tz - 1.15), (tx + s * 0.42, 2.06, tz - 1.15), (tx + s * 0.42, 2.06, tz + 1.15), (tx, 2.38, tz + 1.15)], (-s, -1, 0))
    on(HOLZ).rbox((0.05, 1.1, 1.62), (tx, 1.4, tz), 0.01)
    on(0xe6e2cf).rbox((0.01, 0.92, 1.42), (tx + 0.03, 1.4, tz), 0)
    pl = lambda u, y, o: (tx + 0.036 + o * 0.3, 1.4 + y, tz - u)
    b.t.on(0x9cc08a).face([pl(u, y, 0) for u, y in ((-0.66, -0.4), (0.1, -0.4), (0.2, 0.05), (-0.2, 0.22), (-0.66, 0.1))], (1, 0, 0))
    b.t.on(0x7fb0cf).face([pl(u, y, 0) for u, y in ((0.14, -0.4), (0.3, -0.4), (0.45, 0.2), (0.32, 0.2))], (1, 0, 0))
    on(0xc8352a).tube([pl(u, y, 0.02) for u, y in ((-0.6, -0.3), (-0.3, -0.12), (-0.1, -0.2), (0.12, 0.08), (0.5, 0.12))], 0.008, seg=3)
    b.t.text(0x35563f, pl, 'WANDERWEGE', 0, 0.35, 0.14)
    return b.t.skins


def baumstamm():
    """Liegender Stamm, 2,2 m längs x."""
    b, n = Bau(), 12
    b.on(0x5d4a36).tube([(-1.1, 0.19, 0), (-0.4, 0.2, 0.02), (0.3, 0.2, -0.01), (1.1, 0.19, 0)], 0.2, seg=n)
    b.on(0x5d4a36).tube([(0.4, 0.3, 0), (0.52, 0.5, 0.06)], 0.05, seg=6)
    for e in (-1, 1):
        for q, m in ((0.185, 0xc09a68), (0.11, 0xb08a58), (0.05, 0xc7a475)):
            b.on(m).face([(e * (1.106 + 0.004 * (0.2 - q) / 0.05), 0.19 + q * math.sin(k / n * TAU), q * math.cos(k / n * TAU)) for k in range(n)], (e, 0, 0))
    return b.t.skins


# ---------------------------------------------------------------- Strommast
DRAHT = [(-1.15, 0.0), (1.15, 0.0), (0.0, 0.72)]  # x, Höhe über der Traverse (8,55 m)


def strommast(trafo):
    b = Bau()
    on = b.on
    b.dreh(lit('holz', 0x6a4f35), 0, 0, [(0.17, -1.0), (0.155, 0.5), (0.115, 9.0), (0.1, 9.05)], 12)
    beam(on(lit('holz', 0x5a4330)), (-1.35, 8.3, 0.12), (1.35, 8.3, 0.12), 0.1, 0.14)
    for s in (-1, 1):
        beam(on(STEEL), (s * 0.75, 8.27, 0.13), (0, 7.55, 0.11), 0.04, 0.012, (0, 0, 1))
        on(STEEL).ellipsoid((0, 8.3, s * 0.18), (0.03, 0.03, 0.03), 6, 4)
    for x, y in DRAHT:
        y0 = 8.37 if y == 0 else 9.03
        z = 0.12 if y == 0 else 0
        rohr(on, STEEL, (x, y0 - 0.02, z), (x, y0 + 0.07, z), 0.016, 5)
        b.dreh(0x7c3b22, x, z, [(0.03, y0 + 0.04), (0.06, y0 + 0.06), (0.035, y0 + 0.09), (0.055, y0 + 0.12), (0.03, y0 + 0.15), (0.045, y0 + 0.18), (0.03, y0 + 0.22)], 10)
    for k in range(5):  # Steigbügel, Nummernschild
        s = 1 if k % 2 else -1
        rohr(on, STEEL, (s * 0.1, 3.0 + k * 0.42, 0), (s * 0.3, 3.0 + k * 0.42, 0), 0.013, 4)
    on(0xe8c33a).rbox((0.16, 0.22, 0.012), (0, 1.8, 0.152), 0)
    b.t.on(IRON).face([(0.02, 1.88, 0.161), (-0.035, 1.79, 0.161), (0.0, 1.79, 0.161), (-0.02, 1.71, 0.161), (0.04, 1.82, 0.161), (0.005, 1.82, 0.161)], (0, 0, 1))
    if trafo:
        b.dreh(0x9aa0a2, 0.42, 0, [(0.24, 6.25), (0.27, 6.3), (0.27, 7.2), (0.22, 7.27)], 16)
        for k in range(10):
            a = k / 10 * TAU
            on(0x8a9092).rbox((0.05, 0.7, 0.05), (0.42 + 0.29 * math.cos(a), 6.75, 0.29 * math.sin(a)), 0)
        for y in (6.5, 7.05):
            beam(on(STEEL), (0, y, 0), (0.25, y, 0), 0.12, 0.05)
        for z in (-0.1, 0.1):
            b.dreh(0x7c3b22, 0.42, z, [(0.03, 7.27), (0.05, 7.32), (0.03, 7.37), (0.045, 7.42), (0.02, 7.47)], 8)
            on(IRON).tube([(0.42, 7.47, z), (0.7, 7.95, z), (1.12 if z > 0 else 0.1, 8.35, 0.1)], 0.01, seg=3)
        on(IRON).tube([(0.42, 6.27, 0.2), (0.2, 5.9, 0.17), (0.03, 5.7, 0.15), (0.03, 0.2, 0.17)], 0.018, seg=4)
        on(0x8f9698).rbox((0.32, 0.5, 0.2), (0, 1.25, -0.24), 0.02)
    return b.t.skins


def stromleitung():
    """Drei Drähte von Mast zu Mast, 62 m nach +z; Ursprung auf Höhe der Traverse, das Spiel neigt sie mit dem Gelände."""
    b = Bau()
    n = 14
    for x, y in DRAHT:
        on = b.on(0x26282a)
        on.tube([(x, y + 0.02 - 1.25 * 4 * (k / n) * (1 - k / n), 62 * k / n) for k in range(n + 1)], 0.017, seg=3)
    return b.t.skins


# ---------------------------------------------------------------- Tunnel
TI, TH = 5.5, 6.4  # halbe Breite, Höhe wie in terrain.ts


def tunnelportal():
    """Portalwand 33 m breit vor dem Hang; Ursprung auf der Fahrbahn in der Portalebene, Außenseite +z."""
    b = Bau()
    on, st, hell = b.on, lit('stein', 0xa59d8d), lit('stein', 0xbdb5a4)
    X, top = 16.4, 8.3
    n = 20
    bogen = [(TI * math.cos(math.pi * k / n), 3.9 + 2.35 * math.sin(math.pi * k / n)) for k in range(n + 1)]
    rand = [(TI, -0.9)] + bogen + [(-TI, -0.9)]
    zv, zh = 0.7, -8.2
    for s in (-1, 1):  # Wandfläche neben und über dem Bogen
        half = [p for p in bogen if p[0] * s >= -1e-6]
        half.sort(key=lambda p: -abs(p[0]))
        on(st).face([(s * X, -0.9, zv), (s * TI, -0.9, zv), (s * TI, 3.9, zv), (s * X, 3.9, zv)], (0, 0, 1))
        for (x0, y0), (x1, y1) in zip(half, half[1:]):
            on(st).face([(x0, y0, zv), (x1, y1, zv), (x1, top, zv), (x0, top, zv)], (0, 0, 1))
        on(st).face([(s * X, 3.9, zv), (s * TI, 3.9, zv), (s * TI, top, zv), (s * X, top, zv)], (0, 0, 1))
        on(st).face([(s * X, -0.9, zv), (s * X, top, zv), (s * X, top, zh), (s * X, -0.9, zh)], (s, 0, 0))
        for x in (6.95, 11.4, X - 0.55):  # Pfeiler mit Abdeckung
            b.quader(hell, s * x - 0.5, s * x + 0.5, -0.9, top, zv - 0.1, zv + 0.35)
            b.quader(hell, s * x - 0.62, s * x + 0.62, top + 0.55, top + 0.95, zv - 0.85, zv + 0.5, True)
            b.quader(hell, s * x - 0.6, s * x + 0.6, -0.9, 0.55, zv - 0.1, zv + 0.48)
        on(L).rbox((0.34, 0.5, 0.22), (s * 6.95, 4.3, zv + 0.46), 0.03)
        on(IRON).rbox((0.4, 0.06, 0.28), (s * 6.95, 4.58, zv + 0.46), 0.01)
        on(IRON).rbox((0.4, 0.06, 0.28), (s * 6.95, 4.02, zv + 0.46), 0.01)
    for (x0, y0), (x1, y1) in zip(rand, rand[1:]):  # Laibung
        on(0x8b8579).face([(x0, y0, zv), (x1, y1, zv), (x1, y1, -0.9), (x0, y0, -0.9)], (-(x0 + x1), 3.0 - (y0 + y1) / 2 if y0 > 3.8 else 0, 0))
    m = 17  # Keilsteine
    for k in range(m):
        a0, a1 = math.pi * (k + 0.04) / m, math.pi * (k + 0.96) / m
        d = 0.75 if k != m // 2 else 1.15
        q = lambda a, e: (TI * math.cos(a) + e * math.cos(a), 3.9 + 2.35 * math.sin(a) + e * math.sin(a))
        vor = zv + (0.16 if k != m // 2 else 0.3)
        p = [q(a0, 0), q(a1, 0), q(a1, d), q(a0, d)]
        mat = 0xc6beac if k % 2 else 0xb9b19f
        on(mat).face([(x, y, vor) for x, y in p], (0, 0, 1))
        for (x0, y0), (x1, y1) in zip(p, p[1:] + p[:1]):
            mx, my = (x0 + x1) / 2 - sum(e[0] for e in p) / 4, (y0 + y1) / 2 - sum(e[1] for e in p) / 4
            on(mat).face([(x0, y0, zv), (x1, y1, zv), (x1, y1, vor), (x0, y0, vor)], (mx, my, 0))
    b.rund(hell, 2 * X, zv - zh, [(-0.5, top + 0.04), (0.28, top), (0.28, top - 0.22), (0.12, top - 0.4), (0, top - 0.44)], 0, (zv + zh) / 2)  # Gesims, Brüstung
    b.quader(st, -X, X, top, top + 0.62, zv - 0.55, zv + 0.02)
    b.quader(hell, -X - 0.08, X + 0.08, top + 0.62, top + 0.78, zv - 0.63, zv + 0.1, True)
    on(0x6f7a4c).face([(-X, top + 0.02, zv - 0.5), (X, top + 0.02, zv - 0.5), (X, top + 0.02, zh), (-X, top + 0.02, zh)], (0, 1, 0))
    b.quader(0x3b3f43, -2.6, 2.6, top - 0.72 + 0.86, top + 0.55 + 0.4, zv + 0.02, zv + 0.12, True)
    b.t.text(0xe7e2d2, lambda u, y, o: (u, y, zv + 0.125 + o), 'GRATTUNNEL', 0, top + 0.6, 0.52)
    b.t.text(0xe7e2d2, lambda u, y, o: (u, y, zv + 0.125 + o), '170 m', 0, top + 0.27, 0.22)
    return b.t.skins


def tunnelstueck():
    """Zehn Meter Röhre längs z: Fahrbahn, Gehwege, Wandplatten, Voute, Kabel, Lüfter, Notruf; Leuchten setzt das Spiel."""
    b = Bau()
    on = b.on
    l = 5.02
    def streif(mat, pts, n):
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            on(mat).face([(x0, y0, -l), (x1, y1, -l), (x1, y1, l), (x0, y0, l)], n)
    on(0x5b5e62).face([(-TI, 0.02, -l), (TI, 0.02, -l), (TI, 0.02, l), (-TI, 0.02, l)], (0, 1, 0))
    for z in (-3.4, 1.6):  # Leitlinie alle fünf Meter
        on(0xe6e2d0).face([(-0.07, 0.028, z), (0.07, 0.028, z), (0.07, 0.028, z + 2.4), (-0.07, 0.028, z + 2.4)], (0, 1, 0))
    for s in (-1, 1):
        on(0xe6e2d0).face([(s * 4.55, 0.028, -l), (s * 4.67, 0.028, -l), (s * 4.67, 0.028, l), (s * 4.55, 0.028, l)], (0, 1, 0))
        streif(0xa3a199, [(s * 4.85, 0.0), (s * 4.85, 0.13)], (-s, 0, 0))
        streif(0x8f8d86, [(s * 4.85, 0.13), (s * TI, 0.15)], (0, 1, 0))
        streif(0x77756f, [(s * 5.46, 0.1), (s * 5.46, 0.55)], (-s, 0, 0))
        for k in range(4):  # Wandplatten mit Fugen
            z0, z1 = -5 + k * 2.5 + 0.02, -5 + (k + 1) * 2.5 - 0.02
            for y0, y1, m in ((0.55, 1.75, 0xd9d8cf), (1.79, 3.0, 0xe2e1d9)):
                on(m).face([(s * 5.4, y0, z0), (s * 5.4, y0, z1), (s * 5.4, y1, z1), (s * 5.4, y1, z0)], (-s, 0, 0))
        streif(0x55575a, [(s * 5.43, 0.5), (s * 5.43, 3.05)], (-s, 0, 0))
        streif(0x2d6f86, [(s * 5.385, 3.0), (s * 5.385, 3.14)], (-s, 0, 0))
        streif(0xa9a79f, [(s * 5.44, 3.05), (s * 5.4, 4.3), (s * 5.0, 5.35), (s * 4.1, 6.05), (s * 2.6, 6.3), (0, 6.36)], (-s, -0.9, 0))
        on(0x8b8f92).rbox((0.34, 0.05, 2 * l), (s * 4.85, 4.95, 0), 0)  # Kabeltrasse
        for k in range(3):
            on([0x1f2123, 0x3a3d40, 0x8a3a2a][k]).tube([(s * (4.74 + k * 0.1), 5.02, -l), (s * (4.74 + k * 0.1), 5.02, l)], 0.03, seg=5)
        for z in (-2.5, 2.5):
            beam(on(STEEL), (s * 4.85, 4.95, z), (s * 5.1, 5.3, z), 0.04, 0.04)
            on('licht#7dff9a').rbox((0.02, 0.1, 0.2), (s * 5.38, 0.85, z), 0)  # Fluchtweglicht
        on(0x8b8f92).rbox((0.08, 0.62, 1.8), (s * 5.36, 3.45, 0), 0.02)  # Gehäuse der Wandleuchte
    for z in (-5, 0):
        on(0x8f8d86).tube([(5.42, 0.6, z), (5.4, 4.3, z), (5.0, 5.35, z), (4.1, 6.05, z), (2.6, 6.3, z), (0, 6.36, z), (-2.6, 6.3, z), (-4.1, 6.05, z), (-5.0, 5.35, z), (-5.4, 4.3, z), (-5.42, 0.6, z)], 0.035, seg=4)
    on(0x8b8f92).rbox((1.2, 0.14, 2.6), (0, 6.33, 0), 0.03)  # Gehäuse der Deckenleuchte
    on(0xd97a2a).rbox((0.12, 0.95, 0.7), (5.34, 1.3, -2.5), 0.03)  # Notruf und Feuerlöscher
    b.t.text(WHITE, lambda u, y, o: (5.275 - o * 0.2, y, -2.5 + u), 'SOS', 0, 1.5, 0.26)
    on(0xc8352a).rbox((0.12, 0.6, 0.35), (5.34, 1.2, -1.8), 0.03)
    return b.t.skins


MODELS = {
    'Bauernhaus': bauernhaus, 'Scheune': scheune, 'Silo': silo, 'Traktor': traktor, 'Strohballen': strohballen, 'Strohstapel': strohstapel, 'Weidezaun': weidezaun,
    'Windrad': windrad, 'Windrad-Rotor': rotor, 'Landtankstelle': tankstelle,
    'Ruinenwand-A': lambda: ruinenwand(1.7, 1), 'Ruinenwand-B': lambda: ruinenwand(2.6, 2), 'Ruinenwand-C': lambda: ruinenwand(3.5, 5, True), 'Ruinenhof': ruinenhof,
    'Dorfhaus-A': lambda: dorfhaus('A'), 'Dorfhaus-B': lambda: dorfhaus('B'), 'Dorfhaus-C': lambda: dorfhaus('C'), 'Lehmhaus-A': lambda: lehmhaus('A'), 'Lehmhaus-B': lambda: lehmhaus('B'),
    'Dorfbrunnen': dorfbrunnen, 'Schotterplatz': schotterplatz, 'Wandertisch': picknicktisch, 'Schutzhuette': schutzhuette, 'Abfallkorb': abfallkorb, 'Grillstelle': grill, 'Wandertafel': wandertafel, 'Baumstamm': baumstamm, 'Holzmast': lambda: strommast(False), 'Holzmast-Trafo': lambda: strommast(True), 'Stromleitung': stromleitung,
    'Tunnelportal': tunnelportal, 'Tunnelstueck': tunnelstueck,
}


def main():
    sc = scene()
    models = {}
    nur = os.environ.get('NUR')
    for name, build in MODELS.items():
        if nur and not any(n in name for n in nur.split(',')):
            continue
        skins = build()
        co = max(abs(c) for s in skins.values() for v in s.verts for c in v)
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': int(min(4000, 32000 / co))}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items() if s.faces})
    path = os.environ.get('UMLAND_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'country.bin'))
    print('UMLAND', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        b = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{c:.2f}' for a, c in b))


if __name__ == '__main__':
    main()
