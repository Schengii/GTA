"""Modelliert die Sondergebäude (Kirche, Schule, Bank, Hotel, Wachen, Krankenhaus, Wohnhäuser ...) und schreibt src/world/special.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/sonderbau.py
Jedes Modell ersetzt in der Nähe den einfachen Quaderbau aus `civic.ts`/`city.ts` samt Gesimsen (`Special` in src/world/specials.ts):
gleicher Grundriss, gleiche Türlage, Vorderseite +z, Ursprung in der Mitte des Hauptbaus auf dem Gehweg. Schilder, Leuchten und
Türmechanik bleiben beim Spiel; vor Schildern ist die Wand deshalb glatt. Werkzeuge: `bauwerk.py`, Fensterteile aus `fassaden.py`.
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
import fassaden as F  # noqa: E402
from bauwerk import DARK, G, GOLD, IRON, L, STEEL, WHITE, ZINC, Bau, Loch, Wand, lit, schrift  # noqa: E402
import bruecken  # noqa: E402
from karosserie import Teile, clamp  # noqa: E402
from gehweg import show_scooter  # noqa: E402
from friseur import CHROME, pole  # noqa: E402
import gefaengnis  # noqa: E402
import verkehrsbau  # noqa: E402

T = 'stoff'
SAND, KALK, BETON = 0xd9d0bd, 0xe6dfd0, 0xa9aaa6


def fenster(w, u, y, b, h, mat=WHITE, **k):
    return Loch(u, y, b, h, rahmen=mat, **k)


def reihe(us, y, w, h, **k):
    return [Loch(u, y, w, h, **k) for u in us]


# ---------------------------------------------------------------- Kirche

def kirche():
    b = Bau()
    on = b.on
    st, hell, schiefer = 'stein', lit('stein', 0xcdc6b6), lit('schiefer', 0x4a4e58)
    W, D, H = 10, 17, 8
    w = b.haus(W, D)
    joch = [2.6, 6.0, 9.4]
    for i, wand in enumerate(w):
        loch = []
        if i in (1, 3):
            us = [D - u for u in (4.9 + 0, 8.4, 11.9, 15.1)] if i == 1 else [4.9, 8.4, 11.9, 15.1]
            us = [u if i == 3 else u for u in us]
            loch = [Loch(u, 1.9, 1.5, 4.6, cols=3, rows=(0.22, 0.44, 0.66), bogen=True, rahmen=IRON, fasche=(hell, 0.2, 0.06), b=0.06) for u in us]
        elif i == 2:
            loch = [Loch(5, 4.4, 2.6, 2.6, cols=4, rows=(0.25, 0.5, 0.75), bogen=True, rahmen=IRON, fasche=(hell, 0.25, 0.08), b=0.06)]
        else:
            loch = [Loch(u, 2.0, 0.9, 3.6, cols=2, rows=(0.33, 0.66), bogen=True, rahmen=IRON, fasche=(hell, 0.16, 0.06)) for u in (1.2, 8.8)]
        wand.flaeche(st, 0, H, loch, t=0.3, laibung=hell)
        for h in loch:
            wand.prof(hell, [(0, h.y0), (0.2, h.y0 - 0.06), (0.2, h.y0 - 0.16), (0, h.y0 - 0.2)], h.u0 - 0.2, h.u1 + 0.2)
        if i in (1, 3):  # Strebepfeiler mit Schrägen
            for u in ([D - 3.1, D - 6.65, D - 10.15, D - 13.5, D - 16.7] if i == 1 else [3.1, 6.65, 10.15, 13.5, 16.7]):
                wand.bar(st, u - 0.32, u + 0.32, 0, 3.6, 0, 0.75, top=False, bottom=False)
                wand.prof(hell, [(0.45, 4.1), (0.82, 3.6), (0.82, 3.5), (0, 3.5)], u - 0.36, u + 0.36)
                wand.bar(st, u - 0.28, u + 0.28, 3.6, 6.3, 0, 0.45, top=False, bottom=False)
                wand.prof(hell, [(0, 7.1), (0.5, 6.3), (0.5, 6.2), (0, 6.2)], u - 0.32, u + 0.32)
    b.rund(hell, W, D, [(0, 0.75), (0.16, 0.65), (0.16, 0)])
    b.rund(hell, W, D, [(0.3, H + 0.02), (0.3, H - 0.12), (0.12, H - 0.3), (0.12, H - 0.42), (0, H - 0.5)])
    b.satteldach(W, D, H, 4.0, lit('schiefer', 0x5a4038), st, u=0.4, trauf=hell)
    for z in (-7.6, -3.4, 0.8):  # Gauben für die Dachlüftung
        for s in (-1, 1):
            Wd = Wand(on, (s * 3.7, z - s * -0.4) if s > 0 else (s * 3.7, z - 0.4), (s * 3.7, z - 0.4) if s > 0 else (s * 3.7, z + 0.4))
            Wd.poly(DARK, [(0, 9.0), (0.8, 9.0), (0.4, 9.9)], 0)
            for e, f in ((0, 1), (0.8, -1)):
                p, q = Wd.P(e, 9.0, 0.08), Wd.P(0.4, 9.95, 0.08)
                on(lit('schiefer', 0x5a4038)).face([p, q, (s * 2.55, 9.95, q[2]), (s * 2.55, 9.95, p[2])], (0, 1, -f if s < 0 else f))
    # Turm
    tz, R = 7.5, 2.7
    tw = b.haus(5.4, 5.4, 0, tz)
    for i, wand in enumerate(tw):
        loch = [Loch(2.7, 10.9, 1.7, 2.9, 'leer', bogen=True, fasche=(hell, 0.2, 0.08))]
        if i == 0:
            loch += [Loch(2.7, 0.1, 1.9, 3.25, 'tuer', bogen=True, tuer=0x4a2c1a)]
        elif i != 2:
            loch += [Loch(2.7, 5.0, 0.6, 2.2, cols=1, rows=(0.5,), bogen=True, rahmen=IRON, fasche=(hell, 0.14, 0.05))]
        wand.flaeche(st, 0, 15, loch, t=0.35, laibung=hell)
        for k in range(9):  # Schallläden
            y = 11.05 + k * 0.27
            half = 0.82 if y < 12.95 else math.sqrt(max(0.05, 0.85 ** 2 - (y - 12.95) ** 2)) - 0.03
            wand.on(0x5a4a3a).face([wand.P(2.7 - half, y, -0.1), wand.P(2.7 + half, y, -0.1), wand.P(2.7 + half, y + 0.2, -0.33), wand.P(2.7 - half, y + 0.2, -0.33)], wand.V(0, 1, 1))
        wand.poly(DARK, [(1.85, 10.9), (3.55, 10.9), (3.55, 13.8), (1.85, 13.8)], -0.36)
        for s in (0, 1):  # Ecklisenen, nach oben schmaler
            for y0, y1, br, d in ((0, 5.6, 0.75, 0.34), (5.6, 10.1, 0.62, 0.22), (10.1, 14.4, 0.5, 0.14)):
                a, c = (0, br) if s == 0 else (5.4 - br, 5.4)
                a, c = (a - d, c) if s == 0 else (a, c + d)
                wand.bar(st, a, c, y0, y1 - 0.25, 0, d, ends=True, bottom=False, top=False)
                wand.prof(hell, [(0, y1), (d + 0.05, y1 - 0.25), (d + 0.05, y1 - 0.33), (0, y1 - 0.33)], a - 0.04 * (s == 0), c + 0.04 * (s == 1))
        # Zifferblatt
        c, y, n = 2.7, 9.35, 20
        ring = lambda r: [(c + r * math.cos(k / n * TAU), y + r * math.sin(k / n * TAU)) for k in range(n)]
        wand.poly(0xf4f1e6, ring(0.72), 0.07)
        a, e = ring(0.72), ring(0.84)
        for k in range(n):
            j = (k + 1) % n
            wand.poly(GOLD, [a[k], a[j], e[j], e[k]], 0.11)
            wand.on(GOLD).face([wand.P(*e[k], 0.11), wand.P(*e[j], 0.11), wand.P(*e[j], 0), wand.P(*e[k], 0)], wand.V(e[k][0] - c, e[k][1] - y, 0))
        for k in range(12):
            g = k / 12 * TAU
            p0, p1 = (c + 0.54 * math.cos(g), y + 0.54 * math.sin(g)), (c + 0.67 * math.cos(g), y + 0.67 * math.sin(g))
            dx, dy = -math.sin(g) * 0.022, math.cos(g) * 0.022
            wand.poly(0x22252a, [(p0[0] - dx, p0[1] - dy), (p1[0] - dx, p1[1] - dy), (p1[0] + dx, p1[1] + dy), (p0[0] + dx, p0[1] + dy)], 0.08)
        for g, r, q in ((2.2, 0.42, 0.035), (0.6, 0.6, 0.025)):
            dx, dy = -math.sin(g) * q, math.cos(g) * q
            wand.poly(0x22252a, [(c - dx, y - dy), (c + r * math.cos(g), y + r * math.sin(g)), (c + dx, y + dy), (c - 0.12 * math.cos(g), y - 0.12 * math.sin(g))], 0.09)
    b.rund(hell, 5.4, 5.4, [(0, 0.75), (0.42, 0.6), (0.42, 0)], 0, tz) if False else None
    b.rund(hell, 5.4, 5.4, [(0.0, 15.35), (0.5, 15.25), (0.5, 15.05), (0.32, 14.9), (0.22, 14.6), (0, 14.5)], 0, tz)
    # Helm: Vierkant mit Knick, darauf achteckige Spitze, vier Wimperge
    k = [[(s * r, y, tz + e * r) for s, e in ((-1, 1), (1, 1), (1, -1), (-1, -1), (-1, 1))] for y, r in ((15.3, 3.05), (16.0, 2.35))]
    on(schiefer).grid(k, lambda p: (p[0], 0.5, p[2] - tz))
    a8 = lambda y, r: [(r * math.cos(math.pi / 8 + i / 8 * TAU), y, tz + r * math.sin(math.pi / 8 + i / 8 * TAU)) for i in range(9)]
    on(schiefer).face([(s * 2.35, 16.0, tz + e * 2.35) for s, e in ((-1, 1), (1, 1), (1, -1), (-1, -1))], (0, 1, 0))
    on(schiefer).grid([a8(16.0, 2.3), a8(17.4, 1.8), a8(24.0, 0.09)], lambda p: (p[0], 0.4, p[2] - tz))
    for i in range(8):
        g = math.pi / 8 + i / 8 * TAU
        on(ZINC).tube([(2.3 * math.cos(g), 16.02, tz + 2.3 * math.sin(g)), (1.8 * math.cos(g), 17.42, tz + 1.8 * math.sin(g)), (0.09 * math.cos(g), 24.0, tz + 0.09 * math.sin(g))], 0.05, seg=4, caps=False)
    for i, wand in enumerate(tw):
        wand.poly(st, [(1.5, 15.3), (3.9, 15.3), (2.7, 17.6)], 0.15)
        wand.poly(DARK, [(2.45, 15.7), (2.95, 15.7), (2.95, 16.3), (2.7, 16.65), (2.45, 16.3)], 0.17)
        for s in (-1, 1):
            p, q = (2.7 + s * 1.4, 15.25), (2.7, 17.85)
            wand.on(schiefer).face([wand.P(*p, 0.3), wand.P(*q, 0.3), wand.P(*q, -1.4), wand.P(*p, -1.0)], wand.V(s, 0.6, 0))
            wand.poly(hell, [p, q, (2.7, 17.55), (2.7 + s * 1.2, 15.25)], 0.3)
    on(GOLD).ellipsoid((0, 24.15, tz), (0.22, 0.22, 0.22), 10, 6)
    b.quader(GOLD, -0.05, 0.05, 24.3, 25.9, tz - 0.05, tz + 0.05)
    b.quader(GOLD, -0.45, 0.45, 25.2, 25.3, tz - 0.05, tz + 0.05, True)
    # Portal: gestufte Archivolten auf Säulchen, zwei Stufen
    v = tw[0]
    for q, (r0, r1, d) in enumerate(((0.95, 1.15, 0.12), (1.15, 1.38, 0.26), (1.38, 1.62, 0.4))):
        y, n = 2.4, 10
        arc = lambda r: [(2.7 + r * math.cos(math.pi * i / n), y + r * math.sin(math.pi * i / n)) for i in range(n + 1)]
        p, e = arc(r0), arc(r1)
        for i in range(n):
            v.poly(hell, [p[i], p[i + 1], e[i + 1], e[i]], d)
            v.on(hell).face([v.P(*p[i], d), v.P(*p[i + 1], d), v.P(*p[i + 1], 0), v.P(*p[i], 0)], v.V(2.7 - p[i][0], y - p[i][1] - 0.01, 0))
            if q == 2:
                v.on(hell).face([v.P(*e[i], d), v.P(*e[i + 1], d), v.P(*e[i + 1], 0), v.P(*e[i], 0)], v.V(e[i][0] - 2.7, e[i][1] - y + 0.01, 0))
        for s in (-1, 1):
            a, c = sorted((2.7 + s * r0, 2.7 + s * r1))
            v.bar(hell, a, c, 0, y, 0, d, bottom=False, top=False)
            x, _, z = v.P((a + c) / 2, 0, d)
            b.dreh(hell, x, z, [(0.1, 0.2), (0.075, 0.3), (0.075, 2.15), (0.12, 2.32), (0.13, 2.42)], 8)
    b.treppe(hell, -1.9, 1.9, tz + R + 0.4, 1, 0.5, 0.1)
    for s in (-1, 1):  # Laternen
        v.on(IRON).tube([v.P(2.7 + s * 2.05, 2.9, 0.34), v.P(2.7 + s * 2.05, 3.0, 0.66)], 0.02, seg=4)
        x, _, z = v.P(2.7 + s * 2.05, 0, 0.66)
        b.dreh(L, x, z, [(0.07, 2.55), (0.11, 2.85)], 6)
        b.dreh(IRON, x, z, [(0.15, 2.85), (0.03, 3.05)], 6)
    for s in (1, 3):
        b.fallrohr(w[s], 0.5 if s == 1 else 16.5, 7.7) if False else None
    return b.t.skins


# ---------------------------------------------------------------- Schule, Kindergarten, Bibliothek

def schule():
    b = Bau()
    on = b.on
    k, hell = lit('klinker', 0xa6503a), lit('stein', 0xddd2bd)
    W, D, H = 17, 9, 9
    for i, w in enumerate(b.haus(W, D)):
        eg, og, loch = 1.15, 5.15, []
        achsen = [1.7, 4.3, 7.0, None, 14.6] if i == 0 else [2.0, 4.5, 7.0] if i in (1, 3) else [1.7, 4.4, 7.1, 9.9, 12.6, 15.3]
        opt = dict(rahmen=WHITE, fasche=(hell, 0.13, 0.05), cols=3, rows=(0.34, 0.67), b=0.055)
        loch += [Loch(u, eg, 1.75, 2.45, **opt) for u in achsen if u]
        if i == 0:
            loch += [Loch(11.5, 0.05, 2.0, 3.0, 'tuer', tuer=0x2f5a48), Loch(2.0, og, 1.75, 2.6, **opt), Loch(15.0, og, 1.75, 2.6, **opt)]
        elif i == 1:
            loch += [Loch(u, og, 1.75, 2.6, **opt) for u in (1.0 + 0.1, 7.9)]
        else:
            loch += [Loch(u, og, 1.75, 2.6, **opt) for u in achsen if u]
        w.flaeche(k, 0, H, loch, t=0.22, laibung=hell)
        for h in loch:
            if h.art == 'fenster':
                w.prof(hell, [(0, h.y0), (0.17, h.y0 - 0.03), (0.17, h.y0 - 0.14), (0, h.y0 - 0.16)], h.u0 - 0.2, h.u1 + 0.2)
                w.poly(hell, [(h.u - 0.14, h.y1 - 0.02), (h.u + 0.14, h.y1 - 0.02), (h.u + 0.2, h.y1 + 0.32), (h.u - 0.2, h.y1 + 0.32)], 0.09)
        L_ = w.L
        for u in ([0.45, L_ - 0.45] + ([4.6, 12.4] if i == 0 else [])):  # Lisenen im Obergeschoss, Eckquader unten
            for q in range(8):
                br = 0.4 if q % 2 else 0.28
                w.bar(hell, max(0, u - br) if u < 1 else u - br if u > L_ - 1 else u - 0.3, u + br if u < 1 else L_ if u > L_ - 1 else u + 0.3, 0.82 + q * 0.41, 0.82 + q * 0.41 + 0.36, 0, 0.07) if (u < 1 or u > L_ - 1) else None
            if 1 < u < L_ - 1 and i == 0:
                w.bar(k, u - 0.3, u + 0.3, 4.7, 8.55, 0, 0.12, top=False, bottom=False)
    b.rund(hell, W, D, [(0, 0.85), (0.14, 0.76), (0.14, 0)])
    b.rund(hell, W, D, [(0, 4.72), (0.2, 4.66), (0.2, 4.54), (0.1, 4.46), (0.1, 4.2), (0, 4.16)])
    b.rund(hell, W, D, [(0.3, H), (0.3, H - 0.12), (0.18, H - 0.26), (0.18, H - 0.4), (0.06, H - 0.55), (0, H - 0.6)])
    dach = lit('ziegel', 0x8a4a38)
    b.walmdach(W, D, H, 2.7, dach, 0.35, trauf=hell)
    v = b.haus(W, D)[0]
    # Portal mit Bogenfeld und Laternen
    for s in (-1, 1):
        a = 11.5 + s * 1.22
        v.bar(hell, a - 0.2, a + 0.2, 0, 3.15, 0, 0.32, bottom=False)
        v.prof(hell, [(0, 3.35), (0.42, 3.35), (0.42, 3.22), (0.32, 3.1), (0, 3.1)], a - 0.26, a + 0.26)
        b.dreh(L, v.P(11.5 + s * 1.75, 0, 0.22)[0], v.P(0, 0, 0.22)[2], [(0.06, 2.3), (0.13, 2.42), (0.13, 2.62), (0.05, 2.74)], 8)
    v.prof(hell, [(0, 3.95), (0.5, 3.85), (0.5, 3.7), (0.38, 3.6), (0.34, 3.35), (0, 3.35)], 9.95, 13.05)
    b.treppe(hell, v.P(10.1, 0)[0], v.P(12.9, 0)[0], D / 2, 1, 0.7, 0.05)
    # Uhrturm mit Laterne
    for i, w in enumerate(b.haus(3, 3, 0, 0, H)):
        w.flaeche(k, 0.4, 3.9, [], 0.1)
        n, c, y = 16, 1.5, 2.95
        ring = [(c + 0.62 * math.cos(q / n * TAU), y + 0.62 * math.sin(q / n * TAU)) for q in range(n)]
        w.poly(0x3a3f45, [(c + (x - c) * 1.18, y + (z - y) * 1.18) for x, z in ring], 0.05)
        w.poly(0xf6f3e8, ring, 0.07)
        for q in range(12):
            g = q / 12 * TAU
            w.poly(0x22252a, [(c + r * math.cos(g + e), y + r * math.sin(g + e)) for r, e in ((0.46, -0.05), (0.57, -0.04), (0.57, 0.04), (0.46, 0.05))], 0.08)
        for g, r in ((1.9, 0.34), (0.2, 0.5)):
            dx, dy = -math.sin(g) * 0.03, math.cos(g) * 0.03
            w.poly(0x22252a, [(c - dx, y - dy), (c + r * math.cos(g), y + r * math.sin(g)), (c + dx, y + dy)], 0.085)
        for u in (0.16, 2.84):
            w.bar(hell, u - 0.16, u + 0.16, 0.4, 3.9, 0, 0.06, top=False, bottom=False)
    b.rund(hell, 3, 3, [(0.0, H + 4.1), (0.32, H + 4.0), (0.32, H + 3.86), (0.12, H + 3.7), (0, H + 3.66)])
    on(hell).face([(s * 1.5, H + 4.1, e * 1.5) for s, e in ((-1, 1), (1, 1), (1, -1), (-1, -1))], (0, 1, 0))
    for q in range(8):
        g = q / 8 * TAU + math.pi / 8
        b.dreh(WHITE, 0.85 * math.cos(g), 0.85 * math.sin(g), [(0.07, H + 4.1), (0.07, H + 5.1)], 6, False)
    b.dreh(0x5f9080, 0, 0, [(1.15, H + 5.08), (1.15, H + 5.2), (1.0, H + 5.3), (0.92, H + 5.6), (0.62, H + 6.05), (0.2, H + 6.4), (0.06, H + 6.6), (0.04, H + 7.4)], 12)
    b.dreh(GOLD, 0, 0, [(0.02, H + 7.3), (0.12, H + 7.42), (0.12, H + 7.5), (0.02, H + 7.62)], 8)
    on(GOLD).ellipsoid((0, H + 4.6, 0), (0.3, 0.32, 0.3), 9, 6)  # Schulglocke
    for x in (-6.5, 6.2):
        z = -0.6
        b.quader(k, x - 0.45, x + 0.45, H + 1.5, H + 3.7, z - 0.35, z + 0.35)
        b.quader(hell, x - 0.53, x + 0.53, H + 3.7, H + 3.85, z - 0.43, z + 0.43, True)
    return b.t.skins


def kindergarten():
    b = Bau()
    on = b.on
    W, D, H = 13, 7, 4
    rot, gelb, blau, gruen = 0xd2483a, 0xf2bd2e, 0x3f86c8, 0x58a65a
    farben = (rot, gelb, blau, gruen)
    for i, w in enumerate(b.haus(W, D)):
        loch = []
        if i == 0:
            loch = [Loch(1.5, 0.75, 1.5, 1.5, cols=2, rows=(0.5,), rahmen=rot, fasche=(WHITE, 0.12, 0.05), b=0.08), Loch(3.9, 0.75, 1.5, 1.5, cols=2, rows=(0.5,), rahmen=blau, fasche=(WHITE, 0.12, 0.05), b=0.08),
                    Loch(6.5, 0.6, 1.7, 1.9, cols=2, rows=(0.5,), bogen=True, rahmen=gruen, fasche=(WHITE, 0.14, 0.05), b=0.08), Loch(10.5, 0.05, 1.7, 2.45, 'tuer', tuer=rot)]
        elif i in (1, 3):
            loch = [Loch(u, 0.9, 1.5, 1.6, cols=2, rows=(0.6,), rahmen=farben[(i + q) % 4], fasche=(WHITE, 0.12, 0.05), b=0.08) for q, u in enumerate((1.7, 5.3))]
        else:
            loch = [Loch(u, 0.9, 2.0, 1.6, cols=3, rahmen=WHITE, b=0.07) for u in (2.2, 6.5, 10.8)]
        w.flaeche(T, 0, H, loch, t=0.15)
        for h in loch:
            if h.art == 'fenster':
                w.prof(WHITE, [(0, h.y0), (0.14, h.y0 - 0.02), (0.14, h.y0 - 0.09), (0, h.y0 - 0.1)], h.u0 - 0.15, h.u1 + 0.15)
        for q in range(int(w.L / 0.5)):  # bunter Sockel aus Holzlatten
            u = 0.25 + q * 0.5
            if any(h.u0 - 0.2 < u < h.u1 + 0.2 and h.y0 < 0.4 for h in loch):
                continue
            w.bar(farben[q % 4], u - 0.21, u + 0.21, 0, 0.52 + (0.06 if q % 2 else 0), 0, 0.06, bottom=False)
    b.satteldach(W, D, H, 2.2, lit('ziegel', 0xb8452f), T, u=0.5, trauf=WHITE)
    v = b.haus(W, D)[0]
    # Sonne im Giebel
    c, y = 6.5, 4.85
    ring = lambda r, n=16, d=0: [(c + r * math.cos((q + d) / n * TAU), y + r * math.sin((q + d) / n * TAU)) for q in range(n)]
    v.poly(gelb, ring(0.42), 0.06)
    for q in range(12):
        g = q / 12 * TAU
        v.poly(gelb if q % 2 else 0xf08a2e, [(c + 0.48 * math.cos(g - 0.16), y + 0.48 * math.sin(g - 0.16)), (c + 0.78 * math.cos(g), y + 0.78 * math.sin(g)), (c + 0.48 * math.cos(g + 0.16), y + 0.48 * math.sin(g + 0.16))], 0.05)
    for s in (-1, 1):
        v.poly(0x4a2a1a, [(c + s * 0.15 + 0.05 * math.cos(q / 6 * TAU), y + 0.1 + 0.07 * math.sin(q / 6 * TAU)) for q in range(6)], 0.07)
    for q in range(6):
        g0, g1 = math.pi * (1.2 + 0.6 * q / 6), math.pi * (1.2 + 0.6 * (q + 1) / 6)
        v.poly(0xc0392b, [(c + r * math.cos(g), y + r * math.sin(g)) for r, g in ((0.2, g0), (0.26, g0), (0.26, g1), (0.2, g1))], 0.07)
    for q, (u, yy) in enumerate(((3.6, 4.3), (9.4, 4.3), (2.4, 4.12), (10.6, 4.12))):  # Blumen
        for p in range(6):
            g = p / 6 * TAU
            v.poly(farben[(q + 2) % 4], [(u + 0.05 * math.cos(g), yy + 0.05 * math.sin(g)), (u + 0.17 * math.cos(g - 0.4), yy + 0.17 * math.sin(g - 0.4)), (u + 0.2 * math.cos(g), yy + 0.2 * math.sin(g)), (u + 0.17 * math.cos(g + 0.4), yy + 0.17 * math.sin(g + 0.4))], 0.04)
        v.poly(gelb, [(u + 0.07 * math.cos(p / 8 * TAU), yy + 0.07 * math.sin(p / 8 * TAU)) for p in range(8)], 0.05)
    # Vordach auf bunten Stiften
    x, z = 4.0, D / 2
    for s, f in ((-1, blau), (1, gruen)):
        b.dreh(f, x + s * 1.35, z + 1.25, [(0.13, 0), (0.13, 2.45)], 8, False)
        b.dreh(0xe8cfa0, x + s * 1.35, z + 1.25, [(0.13, 2.45), (0.05, 2.7)], 8, False)
    on(lit('ziegel', 0xb8452f)).face([(x - 1.7, 2.62, z + 1.6), (x + 1.7, 2.62, z + 1.6), (x + 1.7, 3.0, z), (x - 1.7, 3.0, z)], (0, 1, 0.2))
    on(WHITE).face([(x - 1.7, 2.52, z + 1.6), (x + 1.7, 2.52, z + 1.6), (x + 1.7, 2.9, z), (x - 1.7, 2.9, z)], (0, -1, -0.2))
    for s in (-1, 1):
        on(WHITE).face([(x + s * 1.7, 2.52, z + 1.6), (x + s * 1.7, 2.62, z + 1.6), (x + s * 1.7, 3.0, z), (x + s * 1.7, 2.9, z)], (s, 0, 0))
    on(WHITE).face([(x - 1.7, 2.52, z + 1.6), (x + 1.7, 2.52, z + 1.6), (x + 1.7, 2.62, z + 1.6), (x - 1.7, 2.62, z + 1.6)], (0, 0, 1))
    for x, s in ((-3.6, -1), (3.6, 1), (-3.6 + 0, -1)):  # Dachfenster
        for z in (-1.4, 1.2):
            t = 2.2 / 6.5
            p = lambda dx, dz, o: (x + dx, 4 + 2.2 - abs(x + dx) * t + 0.12 + o, z + dz)
            on(DARK).face([p(-0.5, -0.4, 0.05), p(0.5, -0.4, 0.05), p(0.5, 0.4, 0.05), p(-0.5, 0.4, 0.05)], (0, 1, 0))
            on(G).face([p(-0.42, -0.32, 0.06), p(0.42, -0.32, 0.06), p(0.42, 0.32, 0.06), p(-0.42, 0.32, 0.06)], (s * 0.3, 1, 0))
    b.quader(lit('klinker', 0x9c5a44), -2.2, -1.5, 5.2, 7.0, -2.2, -1.6)
    b.quader(0x9a968c, -2.28, -1.42, 7.0, 7.12, -2.28, -1.52, True)
    return b.t.skins


def bibliothek():
    b = Bau()
    on = b.on
    k, hell = 'klinker', lit('stein', 0xe2dac8)
    W, D, H = 15, 12, 7
    for i, w in enumerate(b.haus(W, D)):
        opt = dict(cols=3, rows=(0.3, 0.6), bogen=True, rahmen=IRON, fasche=(hell, 0.17, 0.07), b=0.055)
        us = [1.75, 13.25] if i == 0 else [2.0, 4.7, 7.3, 10.0] if i in (1, 3) else [2.2, 4.85, 7.5, 10.15, 12.8]
        loch = [Loch(u, 1.5, 1.6, 4.0, **opt) for u in us]
        if i == 0:
            loch += [Loch(7.5, 0.12, 2.0, 3.5, 'tuer', bogen=True, tuer=0x3f2818, fasche=(hell, 0.2, 0.1))] + [Loch(u, 1.5, 1.1, 3.2, cols=2, rows=(0.33, 0.66), rahmen=IRON, fasche=(hell, 0.14, 0.06)) for u in (5.2, 9.8)]
        w.flaeche(k, 0, H, loch, t=0.28, laibung=hell)
        for h in loch:
            if h.y0 > 1:
                w.prof(hell, [(0, h.y0), (0.2, h.y0 - 0.04), (0.2, h.y0 - 0.16), (0, h.y0 - 0.2)], h.u0 - 0.22, h.u1 + 0.22)
            if h.bogen:
                w.poly(hell, [(h.u - 0.13, h.y1 - 0.03), (h.u + 0.13, h.y1 - 0.03), (h.u + 0.2, h.y1 + 0.34), (h.u - 0.2, h.y1 + 0.34)], 0.13)
        for u in ([0.35, w.L - 0.35] + ([3.35, 6.0, 8.65] if i in (1, 3) else [3.52, 6.17, 8.83, 11.48] if i == 2 else [])):
            w.bar(k, u - 0.3, u + 0.3, 0.9, 6.0, 0, 0.12, top=False, bottom=False)
            w.prof(hell, [(0, 6.2), (0.2, 6.2), (0.2, 6.08), (0.14, 5.98), (0, 5.98)], u - 0.36, u + 0.36)
    b.rund(hell, W, D, [(0, 0.95), (0.2, 0.84), (0.2, 0)])
    b.rund(hell, W, D, [(0.0, H + 0.1), (0.5, H + 0.02), (0.5, H - 0.16), (0.36, H - 0.3), (0.16, H - 0.42), (0.16, H - 0.62), (0, H - 0.68)])
    b.flachdach(W, D, H + 0.75, 0.75, wand=hell, kante=hell)
    for i, w in enumerate(b.haus(W, D, y=H)):
        w.q(hell, 0, w.L, 0.08, 0.7)
    # Säulenvorhalle mit Dreiecksgiebel
    z0 = D / 2
    for x in (-3, -1, 1, 3):
        b.saeule(hell, x, z0 + 1.2 + (0.45), 0.12, 6.0, 0.3)
        b.on(hell)
    for x in (-3.55, 3.55):
        p = Wand(on, (x - 0.25, z0), (x + 0.25, z0))
        p.bar(hell, 0, 0.5, 0.1, 6.0, 0, 0.18)
    b.quader(hell, -3.9, 3.9, 6.0, 6.95, z0 - 0.02, z0 + 2.28, True)
    g = Wand(on, (-4.2, z0 + 2.28), (4.2, z0 + 2.28))
    for s, a in ((0, None),):
        g.prof(hell, [(0, 7.12), (0.3, 7.1), (0.3, 6.98), (0.14, 6.9), (0, 6.88)], 0, 8.4)
    g.poly(hell, [(0.3, 7.1), (8.1, 7.1), (4.2, 8.55)], 0.02)
    for s in (-1, 1):
        p, q = (4.2 + s * 4.35, 7.1), (4.2, 8.75)
        g.poly(hell, [p, q, (4.2, 8.45), (4.2 + s * 3.55, 7.1)], 0.3)
        on(hell).face([g.P(*p, 0.3), g.P(*q, 0.3), g.P(q[0], q[1], -2.3), g.P(p[0], p[1], -2.3)], (s * 0.4, 1, 0))
        on(hell).face([g.P(4.2 + s * 3.55, 7.1, 0.3), g.P(4.2, 8.45, 0.3), g.P(4.2, 8.45, 0.02), g.P(4.2 + s * 3.55, 7.1, 0.02)], (-s * 0.4, -1, 0))
    # aufgeschlagenes Buch im Giebelfeld
    for s in (-1, 1):
        g.poly(GOLD, [(4.2, 7.36), (4.2 + s * 0.75, 7.46), (4.2 + s * 0.75, 7.98), (4.2, 7.88)], 0.09)
        for r in range(3):
            g.poly(0x7a5a18, [(4.2 + s * 0.1, 7.5 + r * 0.11), (4.2 + s * 0.65, 7.57 + r * 0.11), (4.2 + s * 0.65, 7.6 + r * 0.11), (4.2 + s * 0.1, 7.53 + r * 0.11)], 0.1)
    b.quader(hell, -4.1, 4.1, 0, 0.12, z0, z0 + 2.45)
    b.quader(hell, -4.1, 4.1, 0, 0.06, z0 + 2.45, z0 + 2.95)
    for s in (-1, 1):  # Kandelaber
        b.dreh(IRON, s * 2.0, z0 + 2.1, [(0.16, 0.12), (0.12, 0.3), (0.045, 0.42), (0.04, 1.9), (0.09, 1.96)], 8, False)
        on(L).ellipsoid((s * 2.0, 2.12, z0 + 2.1), (0.17, 0.17, 0.17), 9, 6)
    # Glaslaterne auf dem Dach
    y = H + 0.05
    b.quader(hell, -2.6, 2.6, y - 0.1, y + 0.9, -3.2, 1.2)
    on(G).face([(-2.45, y + 0.9, 1.05), (2.45, y + 0.9, 1.05), (0, y + 2.1, 0.0), (0, y + 2.1, 0.0)], (0, 1, 1))
    p = [(-2.45, y + 0.9, 1.05), (2.45, y + 0.9, 1.05), (2.45, y + 0.9, -3.05), (-2.45, y + 0.9, -3.05)]
    r = [(-1.2, y + 2.1, -1.0), (1.2, y + 2.1, -1.0)]
    for q, n in (([p[0], p[1], r[1], r[0]], (0, 1, 1)), ([p[2], p[3], r[0], r[1]], (0, 1, -1)), ([p[1], p[2], r[1]], (1, 1, 0)), ([p[3], p[0], r[0]], (-1, 1, 0))):
        on(G).face(q, n)
    for s in range(6):
        x = -2.45 + 4.9 * s / 5
        xr = max(-1.2, min(1.2, x))
        for z in (1.05, -3.05):
            on(WHITE).tube([(x, y + 0.92, z), (xr, y + 2.12, -1.0)], 0.03, seg=4, caps=False)
    on(WHITE).tube([r[0], r[1]], 0.05, seg=5)
    b.klima(5.2, -3.5, H)
    return b.t.skins


# ---------------------------------------------------------------- Café, Fitness, Makler, Bank, Hotel, Juwelier

def cafe():
    b = Bau()
    on = b.on
    W, D, H = 11, 8, 4.2
    holz, sch = 0x2f4a3c, lit('schiefer', 0x565c64)
    w = b.haus(W, D)
    for i, v in enumerate(w):
        if i == 0:
            loch = [Loch(u, 0.65, 1.62, 2.35, cols=2, rows=(0.76,), rahmen=holz, b=0.07) for u in (1.6, 3.4, 5.2)] + [Loch(8.0, 0.05, 1.5, 2.95, 'tuer', tuer=holz), Loch(9.95, 0.9, 1.0, 2.05, cols=1, rows=(0.76,), rahmen=holz, b=0.07)]
        else:
            us = (2.0, 6.0) if i in (1, 3) else (2.2, 5.5, 8.8)
            loch = [Loch(u, 1.0, 1.15, 1.9, cols=2, rows=(0.68,), rahmen=WHITE, fasche=(WHITE, 0.1, 0.04)) for u in us]
        v.flaeche(T, 0, H, loch, t=0.18, laibung=holz if i == 0 else None)
        for h in loch:
            if i:
                v.prof(WHITE, [(0, h.y0), (0.14, h.y0 - 0.02), (0.14, h.y0 - 0.09), (0, h.y0 - 0.1)], h.u0 - 0.15, h.u1 + 0.15)
                if i in (1, 3):
                    for s in (-1, 1):
                        c = h.u + s * 0.96
                        v.bar(holz, c - 0.26, c + 0.26, h.y0, h.y1, 0, 0.05)
                        for q in range(9):
                            v.bar(0x263c31, c - 0.2, c + 0.2, h.y0 + 0.12 + q * 0.19, h.y0 + 0.2 + q * 0.19, 0.05, 0.07, ends=False)
    v = w[0]
    v.bar(holz, 0.6, 6.2, 0, 0.62, 0, 0.09, bottom=False)  # Holztäfelung unter den Fenstern
    for q in range(6):
        u = 1.05 + q * 0.94
        v.bar(0x3c5c4b, u - 0.36, u + 0.36, 0.14, 0.52, 0.09, 0.11)
    for u in (0.68, 2.5, 4.3, 6.12, 7.1, 8.9):
        v.bar(holz, u - 0.09, u + 0.09, 0, 3.12, 0, 0.11, bottom=False)
    v.prof(holz, [(0, 3.26), (0.2, 3.22), (0.2, 3.12), (0.1, 3.05), (0, 3.05)], 0.5, 9.1)
    b.rund(0x8a8478, W, D, [(0, 0.4), (0.07, 0.36), (0.07, 0)])
    b.rund(WHITE, W, D, [(0.32, H + 0.02), (0.32, H - 0.08), (0.16, H - 0.16), (0.1, H - 0.02 - 0.24), (0, H - 0.28)]) if False else b.rund(WHITE, W, D, [(0.3, H + 0.14), (0.3, H + 0.02), (0.1, H - 0.02), (0, H - 0.04)])
    b.walmdach(W, D, H + 0.14, 2.5, sch, 0.3, trauf=WHITE, oben=(1.0, ZINC))
    for i, us in ((0, (2.2, 5.5, 8.8)), (1, (4.0,)), (3, (4.0,)), (2, (2.8, 8.2))):
        for u in us:
            w[i].teil(F.dormer(), u, H + 0.75, 0.82, 0.86, 0.5, o=0.02, farbe={'dach': sch})
    b.quader(lit('klinker', 0x9c5a44), 3.4, 4.3, H + 2.0, H + 4.4, -2.3, -1.6)
    b.quader(0x9a968c, 3.32, 4.38, H + 4.4, H + 4.52, -2.38, -1.52, True)
    b.rohr(3.85, -1.95, H + 4.5, 0.35, 0.12, 0x9c5238)
    for q in (0, 1):
        v.teil(F.awning(), 2.0 + q * 2.8, 2.72, 0.77, 1.0, 1.0, o=0.1, farbe={T: 0x2f7a4a})
    for dx in (-3.5, -1.0, 5.0):  # Terrasse: Bistrotisch, zwei Stühle, Schirm
        z = D / 2 + 3.2
        b.dreh(IRON, dx, z, [(0.24, 0), (0.22, 0.04), (0.03, 0.08), (0.03, 0.7)], 8, False)
        b.dreh(0xe9e2d2, dx, z, [(0.02, 0.68), (0.42, 0.69), (0.42, 0.74)], 14)
        b.dreh(0xf4f2ea, dx + 0.18, z + 0.1, [(0.03, 0.74), (0.05, 0.82)], 7)
        for s in (-1, 1):
            x = dx + s * 0.82
            for ex in (-0.18, 0.18):
                for ez in (-0.18, 0.18):
                    top = 0.95 if ex * s > 0 else 0.46
                    on(IRON).tube([(x + ex, 0, z + ez), (x + ex, top, z + ez)], 0.016, seg=4)
            for r in range(5):
                b.quader(0x9a6d40, x - 0.2 + r * 0.084, x - 0.2 + r * 0.084 + 0.066, 0.45, 0.475, z - 0.21, z + 0.21, True)
            for r in range(3):
                b.quader(0x9a6d40, x + s * 0.18 - 0.012, x + s * 0.18 + 0.012, 0.62 + r * 0.12, 0.7 + r * 0.12, z - 0.21, z + 0.21, True)
        b.dreh(0xd8d4c8, dx, z, [(0.022, 0.7), (0.022, 2.75)], 6, False)
        R = lambda k, r, y: (dx + r * math.cos((k + 0.5) / 8 * TAU), y, z + r * math.sin((k + 0.5) / 8 * TAU))
        for k in range(8):
            col = 0x2f7a4a if k % 2 else 0xf0ece0
            for o, e in ((0, 1), (-0.02, -1)):
                on(col).face([R(k, 1.25, 2.3 + o), R(k + 1, 1.25, 2.3 + o), (dx, 2.8 + o, z)], (0, e, 0))
                m = [R(k, 1.25, 2.3), R(k + 1, 1.25, 2.3), R(k + 1, 1.27, 2.14), R(k, 1.27, 2.14)]
                on(col).face(m, (e * (m[0][0] + m[1][0] - 2 * dx), 0, e * (m[0][2] + m[1][2] - 2 * z)))
    for x in (1.72, 3.3):  # Buchsbaumkugeln neben der Tür
        z = D / 2 + 0.38
        b.dreh(0x5a5f64, x, z, [(0.16, 0), (0.22, 0.42), (0.24, 0.42), (0.24, 0.47)], 10)
        on(0x4c7238).ellipsoid((x, 0.8, z), (0.3, 0.34, 0.3), 10, 7)
    nz = D / 2  # Nasenschild mit Tasse
    v.on(IRON).tube([v.P(10.6, 3.55, 0), v.P(10.6, 3.55, 0.85)], 0.02, seg=4)
    v.on(IRON).tube([v.P(10.6, 3.2, 0), v.P(10.6, 3.5, 0.6)], 0.014, seg=4)
    c = v.P(10.6, 3.12, 0.5)
    b.dreh(0x5a3420, c[0], c[2], [(0.02, 2.82), (0.2, 2.86), (0.26, 3.2), (0.22, 3.2)], 10)
    on(0x5a3420).tube([(c[0], 2.95, c[2] + 0.23), (c[0], 3.0, c[2] + 0.36), (c[0], 3.12, c[2] + 0.36), (c[0], 3.15, c[2] + 0.25)], 0.022, seg=4)
    return b.t.skins


def fitness():
    b = Bau()
    on = b.on
    W, D, H = 15, 11, 5.5
    blech, akz = 'blech', 0xe2571e
    w = b.haus(W, D)
    for i, v in enumerate(w):
        if i == 0:
            loch = [Loch(4.5, 0.3, 8.0, 3.35, cols=5, rows=(0.72,), rahmen=DARK, b=0.08), Loch(12.0, 0.05, 2.0, 2.75, 'glastuer', rahmen=DARK)]
        elif i in (1, 3):
            loch = [Loch(5.5, 2.6, 8.4, 1.3, cols=6, rahmen=DARK, b=0.07)]
        else:
            loch = [Loch(3.0, 0.05, 1.1, 2.2, 'blind', rahmen=0x5a6068)] + [Loch(u, 3.0, 2.0, 0.9, cols=2, rahmen=DARK) for u in (6.5, 9.5, 12.5)]
        v.flaeche(blech, 0, H, loch, t=0.25, laibung=DARK)
    b.rund(0x4a4d52, W, D, [(0, 0.3), (0.06, 0.28), (0.06, 0)])
    b.flachdach(W, D, H + 0.4, 0.5, kante=DARK, wand=DARK)
    v = w[0]
    v.q(blech, 0, W, H - 0.02, H + 0.38)
    for i in (1, 2, 3):
        w[i].q(blech, 0, w[i].L, H - 0.02, H + 0.38)
    # schräger Rahmen um die Glasfront, orange Kante
    for u0, u1, y0, y1 in ((0.1, 0.42, 0, 4.0), (8.58, 8.9, 0, 4.0), (0.1, 8.9, 3.75, 4.05)):
        v.bar(DARK, u0, u1, y0, y1, 0, 0.55)
    v.bar(akz, 0.1, 8.9, 4.05, 4.12, 0, 0.58)
    v.bar(akz, 8.9, 8.97, 0, 4.12, 0, 0.58)
    # Windfang am Eingang
    for s in (-1, 1):
        v.bar(akz, 12.0 + s * 1.3 - 0.13, 12.0 + s * 1.3 + 0.13, 0, 3.05, 0, 0.9)
    v.bar(akz, 10.57, 13.43, 3.05, 3.33, 0, 1.0)
    v.bar(L, 11.2, 12.8, 3.02, 3.05, 0.3, 0.6)
    for u in (9.35, 9.75, 10.15):  # Leuchtstreifen
        v.bar(L, u - 0.03, u + 0.03, 0.5, 5.0 if u < 9.5 else 4.6 if u < 9.9 else 4.2, 0, 0.05)
    # Geräte hinter der Scheibe als Schattenriss auf dem Glas
    for q in range(4):
        u = 1.7 + q * 1.75
        for a, c, e, f in ((-0.5, 0.5, 0.34, 0.5), (0.36, 0.44, 0.5, 1.5), (0.1, 0.44, 1.42, 1.5), (-0.12, 0.1, 0.95, 1.5), (-0.1, 0.0, 0.5, 0.95), (0.05, 0.15, 0.5, 0.95)):
            v.q(0x181b20, u + a, u + c, e, f, -0.232)
        v.poly(0x181b20, [(u + 0.1 * math.cos(k / 8 * TAU), 1.63 + 0.12 * math.sin(k / 8 * TAU)) for k in range(8)], -0.232)
    # Hantel über dem Rahmen (Logo) neben dem Schild
    for s in (-1, 1):
        c = 13.4
        v.bar(akz, c + s * 0.32 - 0.07, c + s * 0.32 + 0.07, 4.35, 5.05, 0, 0.12)
        v.bar(akz, c + s * 0.47 - 0.06, c + s * 0.47 + 0.06, 4.47, 4.93, 0, 0.12)
    v.bar(STEEL, 13.08, 13.72, 4.66, 4.74, 0.02, 0.09)
    for x in (-4, 0, 4):
        b.klima(x, -2.5, H - 0.1)
    b.rohr(5.8, 1.0, H - 0.1, 0.9, 0.2)
    b.quader(ZINC, -4, 4.2, H + 0.05, H + 0.35, -1.3, -0.9)
    for i in (1, 3):
        b.fallrohr(w[i], 0.35 if i == 1 else 10.65, H - 0.2, 0x5a6068)
        for q in range(4):  # Fahrradbügel
            pass
    return b.t.skins


def makler():
    b = Bau()
    on = b.on
    W, D, H = 13, 9, 7
    hell, gold = lit('stein', 0xf0ead8), 0xc9a227
    w = b.haus(W, D)
    for i, v in enumerate(w):
        if i == 0:
            loch = [Loch(3.1, 0.95, 4.2, 2.45, cols=3, rows=(0.8,), rahmen=0x5a4a22, b=0.08), Loch(9.1, 0.05, 1.7, 2.9, 'tuer', tuer=0x2c3d4c), Loch(11.75, 1.1, 1.0, 2.1, cols=1, rows=(0.75,), rahmen=0x5a4a22),
                    Loch(1.2, 4.45, 1.15, 1.75, cols=2, rows=(0.66,), fasche=(hell, 0.13, 0.05)), Loch(11.8, 4.45, 1.15, 1.75, cols=2, rows=(0.66,), fasche=(hell, 0.13, 0.05))]
        else:
            us = (1.8, 4.5, 7.2) if i in (1, 3) else (2.0, 5.0, 8.0, 11.0)
            loch = [Loch(u, y, 1.2, h, cols=2, rows=(0.66,), fasche=(hell, 0.13, 0.05)) for y, h in ((1.2, 1.9), (4.45, 1.75)) for u in us]
        v.flaeche(T, 0, H, loch, t=0.18, laibung=hell)
        for h in loch:
            if h.y0 > 0.5:
                v.prof(hell, [(0, h.y0), (0.16, h.y0 - 0.02), (0.16, h.y0 - 0.1), (0, h.y0 - 0.12)], h.u0 - 0.17, h.u1 + 0.17)
            if h.fasche:
                v.prof(hell, [(0, h.y1 + 0.3), (0.2, h.y1 + 0.26), (0.2, h.y1 + 0.2), (0.08, h.y1 + 0.13), (0, h.y1 + 0.13)], h.u0 - 0.2, h.u1 + 0.2)
        for u in (0, v.L):
            for q in range(14):
                br = 0.5 if q % 2 else 0.34
                a, c = (0, br) if u == 0 else (u - br, u)
                v.bar(hell, a, c, 0.88 + q * 0.42, 0.88 + q * 0.42 + 0.38, 0, 0.05, top=True)
    v = w[0]
    b.rund(lit('stein', 0x8a8068), W, D, [(0, 0.86), (0.12, 0.78), (0.12, 0)]) if False else None
    b.rund(hell, W, D, [(0, 4.05), (0.18, 4.0), (0.18, 3.9), (0.08, 3.8), (0, 3.78)])
    b.rund(hell, W, D, [(0.32, H), (0.32, H - 0.12), (0.18, H - 0.24), (0.1, H - 0.42), (0, H - 0.46)])
    b.walmdach(W, D, H, 2.3, lit('schiefer', 0x4c535b), 0.32, trauf=hell)
    # Schaufensterrahmen, Aushang mit Angeboten
    for u0, u1, y0, y1 in ((0.75, 0.97, 0, 3.6), (5.23, 5.45, 0, 3.6), (0.75, 5.45, 3.42, 3.72), (0.97, 5.23, 0, 0.9)):
        v.bar(0x3c4a3e, u0, u1, y0, y1, 0, 0.12, bottom=False)
    v.bar(gold, 0.75, 5.45, 3.38, 3.42, 0, 0.14)
    for r in range(2):
        for q in range(5):
            u, y = 1.5 + q * 0.8, 1.2 + r * 0.85
            v.q(0xf4f0e4, u - 0.3, u + 0.3, y, y + 0.7, -0.12)
            v.q((0xa86a48, 0x7a9a6a, 0xc9b48a, 0x8a9ab0, 0xb8563c)[(q + 2 * r) % 5], u - 0.25, u + 0.25, y + 0.28, y + 0.64, -0.115)
            v.q(0x2a5aa0, u - 0.25, u + 0.12, y + 0.17, y + 0.22, -0.115)
            v.q(0x888888, u - 0.25, u + 0.25, y + 0.08, y + 0.12, -0.115)
    # Portal und Gelbes Vordach
    for s in (-1, 1):
        v.bar(hell, 9.1 + s * 1.1 - 0.17, 9.1 + s * 1.1 + 0.17, 0, 3.05, 0, 0.22, bottom=False)
    v.prof(0xe8c64a, [(0, 3.72), (1.05, 3.45), (1.05, 3.3), (0, 3.3)], 7.6, 10.6)
    v.bar(L, 8.6, 9.6, 3.26, 3.3, 0.35, 0.6)
    b.treppe(hell, v.P(8.1, 0)[0], v.P(10.1, 0)[0], D / 2, 1, 0.6, 0.05)
    # Haus-Logo als Dachreiter
    b.quader(IRON, -0.05, 0.05, H + 0.4, H + 1.4, D / 2 - 0.35, D / 2 - 0.25)
    g = Wand(on, (-1.0, D / 2 - 0.2), (1.0, D / 2 - 0.2), H + 0.55)
    for o, e in ((0.06, 1), (-0.06, -1)):
        g.poly(gold, [(0.25, 0), (1.75, 0), (1.75, 0.75), (1.0, 1.5), (0.25, 0.75)], o, e)
    g.poly(gold, [(0.02, 0.62), (1.0, 1.62), (1.98, 0.62), (1.98, 0.84), (1.0, 1.84), (0.02, 0.84)][:3] + [(1.0, 1.84)], 0.07)
    for x0, x1, y0, y1 in ((0.8, 1.2, 0, 0.55),):
        g.q(0x4a3a10, x0, x1, y0, y1, 0.07)
    b.quader(lit('klinker', 0x9c5a44), -4.4, -3.6, H + 0.8, H + 3.3, -1.2, -0.5)
    b.quader(0x9a968c, -4.48, -3.52, H + 3.3, H + 3.42, -1.28, -0.42, True)
    b.fallrohr(v, 6.5, H - 0.4) if False else None
    b.fallrohr(w[1], 0.75, H - 0.4)
    b.fallrohr(w[3], 8.25, H - 0.4)
    return b.t.skins


def bank():
    b = Bau()
    on = b.on
    W, D, H = 15, 10, 9
    st, hell, gruen = 'stein', lit('stein', 0xeceae0), 0x5f9080
    w = b.haus(W, D)
    for i, v in enumerate(w):
        opt = dict(cols=2, rows=(0.33, 0.66), rahmen=IRON, fasche=(hell, 0.15, 0.06), b=0.055)
        if i == 0:
            loch = [Loch(u, 1.7, 1.3, 2.5, **opt) for u in (3.5, 11.5)] + [Loch(u, 5.3, 1.3, 2.0, **opt) for u in (3.5, 11.5)] + [Loch(7.5, 0.05, 2.2, 3.7, 'tuer', tuer=0x6a4a24)]
            loch += [Loch(u, 5.05, 0.01, 0.01, 'leer') for u in ()]
        else:
            us = (2.0, 5.0, 8.0) if i in (1, 3) else (2.0, 4.75, 7.5, 10.25, 13.0)
            loch = [Loch(u, y, 1.3, h, **opt) for y, h in ((1.7, 2.5), (5.3, 2.0)) for u in us]
        v.flaeche(st, 0, H, loch, t=0.25, laibung=hell)
        for h in loch:
            if h.art == 'fenster':
                v.prof(hell, [(0, h.y0), (0.2, h.y0 - 0.03), (0.2, h.y0 - 0.14), (0, h.y0 - 0.17)], h.u0 - 0.22, h.u1 + 0.22)
                if h.y0 < 3:  # Gitter vor den unteren Fenstern, Verdachung
                    v.prof(hell, [(0, h.y1 + 0.42), (0.26, h.y1 + 0.38), (0.26, h.y1 + 0.3), (0.12, h.y1 + 0.2), (0, h.y1 + 0.2)], h.u0 - 0.26, h.u1 + 0.26)
                    for q in range(6):
                        x = h.u0 + 0.12 + q * (h.w - 0.24) / 5
                        v.bar(IRON, x - 0.012, x + 0.012, h.y0, h.y1, -0.06, -0.035, top=False, bottom=False)
        if i:
            for u in [0.4, v.L - 0.4] + ([3.5, 6.5] if i in (1, 3) else [3.38, 6.12, 8.88, 11.62]):
                v.bar(hell, u - 0.3, u + 0.3, 1.1, 7.7, 0, 0.14, top=False, bottom=False)
                v.prof(hell, [(0, 7.95), (0.24, 7.95), (0.24, 7.8), (0.15, 7.65), (0, 7.65)], u - 0.38, u + 0.38)
    b.rund(hell, W, D, [(0, 1.15), (0.2, 1.05), (0.2, 0)])
    b.rund(hell, W, D, [(0.0, H + 0.05), (0.55, H - 0.04), (0.55, H - 0.2), (0.4, H - 0.34), (0.2, H - 0.42), (0.2, H - 0.9), (0.1, H - 0.96), (0.1, H - 1.08), (0, H - 1.1)])
    v = w[0]
    z = D / 2
    for x in (-5.4, -2.6, 2.6, 5.4):  # Kolossalordnung
        v.bar(hell, x + 7.5 - 0.46, x + 7.5 + 0.46, 0, 1.12, 0, 0.92, bottom=False)
        b.saeule(hell, x, z + 0.46, 1.12, H - 1.05, 0.34, 14)
    v.bar(hell, 1.4, 13.6, H - 1.05, H - 0.42, 0, 0.88)
    v.prof(hell, [(0, H + 0.05), (1.2, H - 0.04), (1.2, H - 0.2), (1.05, H - 0.32), (0.88, H - 0.42), (0, H - 0.42)], 1.1, 13.9)
    for q in range(24):
        u = 1.5 + q * 0.522
        v.bar(hell, u - 0.09, u + 0.09, H - 0.42, H - 0.3, 0.88, 1.02)
    # Giebel mit Wappen, Balustrade
    g = Wand(on, (-4.2, z), (4.2, z), H)
    g.poly(st, [(0.2, 0), (8.2, 0), (4.2, 1.75)], 0.75)
    for s in (-1, 1):
        p, q = (4.2 + s * 4.5, 0.02), (4.2, 2.05)
        g.poly(hell, [p, q, (4.2, 1.7), (4.2 + s * 3.6, 0.02)], 1.1)
        on(hell).face([g.P(*p, 1.1), g.P(*q, 1.1), g.P(*q, -0.6), g.P(*p, -0.6)], (s * 0.45, 1, 0))
        on(hell).face([g.P(4.2 + s * 3.6, 0.02, 1.1), g.P(4.2, 1.7, 1.1), g.P(4.2, 1.7, 0.75), g.P(4.2 + s * 3.6, 0.02, 0.75)], (-s * 0.4, -1, 0))
        g.poly(st, [(4.2 + s * 4.3, 0.0), (4.2, 1.9), (4.2, 0)], -0.6, -1)
    ring = [(4.2 + 0.52 * math.cos(q / 14 * TAU), 0.75 + 0.52 * math.sin(q / 14 * TAU)) for q in range(14)]
    g.poly(GOLD, ring, 0.82)
    g.poly(0x2e7d52, [(4.2 + (x - 4.2) * 0.8, 0.75 + (y - 0.75) * 0.8) for x, y in ring], 0.83)
    for y0, y1, x0, x1 in ((0.42, 1.08, -0.05, 0.05), (0.5, 0.58, -0.2, 0.2), (0.71, 0.79, -0.2, 0.2), (0.92, 1.0, -0.2, 0.2), (0.75, 1.0, -0.22, -0.14), (0.5, 0.75, 0.14, 0.22)):
        g.q(GOLD, 4.2 + x0, 4.2 + x1, y0, y1, 0.84)
    for i, v2 in enumerate(b.haus(W, D, y=H)):
        n = int(v2.L / 0.42)
        for q in range(n):
            u = 0.25 + (v2.L - 0.5) * (q + 0.5) / n
            if i == 0 and 3.2 < u < 11.8:
                continue
            big = q % 6 == 0
            x, _, zz = v2.P(u, 0, -0.16)
            if big:
                v2.bar(hell, u - 0.16, u + 0.16, 0, 0.92, -0.34, 0.02)
            else:
                b.dreh(hell, x, zz, [(0.07, H + 0.12), (0.045, H + 0.2), (0.085, H + 0.4), (0.04, H + 0.66), (0.07, H + 0.74)], 6, False)
        for a, c in (((0, 3.3), (11.7, v2.L)) if i == 0 else ((0, v2.L),)):
            v2.bar(hell, a, c, 0.0, 0.12, -0.32, 0.0, back=True)
            v2.bar(hell, a, c, 0.74, 0.9, -0.34, 0.03, back=True)
    on(0x6b6e70).face([(-W / 2, H + 0.02, -D / 2), (W / 2, H + 0.02, -D / 2), (W / 2, H + 0.02, D / 2), (-W / 2, H + 0.02, D / 2)], (0, 1, 0))
    # Portal: Bronzetür mit Verdachung, Laternen
    for s in (-1, 1):
        v.bar(hell, 7.5 + s * 1.32 - 0.2, 7.5 + s * 1.32 + 0.2, 0, 3.95, 0, 0.26, bottom=False)
        x, _, zz = v.P(7.5 + s * 1.32, 0, 0.42)
        v.on(IRON).tube([v.P(7.5 + s * 1.32, 2.95, 0.26), v.P(7.5 + s * 1.32, 3.05, 0.42)], 0.018, seg=4)
        b.dreh(L, x, zz, [(0.06, 2.5), (0.1, 2.85)], 6)
        b.dreh(IRON, x, zz, [(0.13, 2.85), (0.02, 3.05)], 6)
    v.prof(hell, [(0, 4.6), (0.55, 4.5), (0.55, 4.36), (0.4, 4.22), (0.3, 3.95), (0, 3.95)], 5.75, 9.25)
    v.poly(0x6a4a24, [(5.95 + 0.6, 4.08), (8.45, 4.08), (8.45, 4.2), (6.55, 4.2)], 0.31)
    # Kuppel über der Schalterhalle
    b.dreh(hell, 0, -1.2, [(2.3, H), (2.3, H + 1.0), (2.45, H + 1.05), (2.45, H + 1.2), (2.2, H + 1.25)], 20, False)
    b.dreh(gruen, 0, -1.2, [(2.2, H + 1.25), (2.05, H + 1.75), (1.6, H + 2.35), (0.9, H + 2.75), (0.35, H + 2.88)], 20, False)
    b.dreh(hell, 0, -1.2, [(0.42, H + 2.86), (0.42, H + 3.3), (0.5, H + 3.35), (0.5, H + 3.42)], 10)
    b.dreh(gruen, 0, -1.2, [(0.45, H + 3.42), (0.25, H + 3.7), (0.04, H + 3.85), (0.03, H + 4.5)], 10)
    for q in range(10):
        g0 = q / 10 * TAU
        x, zz = 2.31 * math.cos(g0), -1.2 + 2.31 * math.sin(g0)
        t = (-math.sin(g0) * 0.22, math.cos(g0) * 0.22)
        n = (math.cos(g0) * 0.02, math.sin(g0) * 0.02)
        on(G).face([(x + n[0] - t[0], H + 0.3, zz + n[1] - t[1]), (x + n[0] + t[0], H + 0.3, zz + n[1] + t[1]), (x + n[0] + t[0], H + 0.85, zz + n[1] + t[1]), (x + n[0] - t[0], H + 0.85, zz + n[1] - t[1])], (n[0], 0, n[1]))
    return b.t.skins


def hotel():
    b = Bau()
    on = b.on
    W, D, H = 18, 12, 24
    hell, flieder = lit('stein', 0xf3ecdc), 0x6a4a8a
    w = b.haus(W, D)
    G0, S, n = 4.4, 3.2, 6
    for i, v in enumerate(w):
        us = [1.7, 4.1, 6.5, 9.0, 11.5, 13.9, 16.3] if i in (0, 2) else [2.0, 4.65, 7.35, 10.0]
        loch, balk = [], []
        for f in range(n):
            y = G0 + f * S
            for q, u in enumerate(us):
                if i == 0 and f == 4 and 4.6 < u < 13.4 or i == 0 and f == 5 and 4.6 < u < 13.4 and False:
                    continue
                gross = i == 0 and q in (1, 3, 5) and f < 4
                loch.append(Loch(u, y + (0.12 if gross else 0.75), 1.35, 2.35 if gross else 1.72, cols=2, rows=(0.72,) if gross else (), rahmen=WHITE, fasche=(hell, 0.12, 0.05) if i in (0,) or f % 2 == 0 else None))
                if gross:
                    balk.append((u, y))
        if i == 0:
            loch += [Loch(u, 0.75, 2.5, 2.7, cols=3, rows=(0.78,), rahmen=0x5a4a22, b=0.07, fasche=(hell, 0.14, 0.07)) for u in (2.2, 15.8)] + [Loch(9, 0.05, 2.5, 3.2, 'glastuer', rahmen=GOLD)] + [Loch(u, 0.5, 1.5, 2.75, cols=1, rahmen=0x5a4a22, b=0.07) for u in (6.1, 11.9)]
        else:
            loch += [Loch(u, 1.2, 1.5, 2.1, cols=2, rows=(0.75,), rahmen=0x5a4a22) for u in us]
        v.flaeche(T, G0 - 0.3, H, [h for h in loch if h.y0 > G0 - 0.3], t=0.16)
        v.flaeche(hell, 0, G0 - 0.3, [h for h in loch if h.y0 < G0 - 0.3], t=0.22)
        for h in loch:
            if h.y0 > G0 and h.y1 - h.y0 < 2:
                v.prof(hell, [(0, h.y0), (0.14, h.y0 - 0.02), (0.14, h.y0 - 0.1), (0, h.y0 - 0.11)], h.u0 - 0.14, h.u1 + 0.14)
        for u, y in balk:  # Balkone mit Gitter
            v.prof(hell, [(0, y + 0.1), (0.95, y + 0.08), (0.95, y - 0.04), (0.8, y - 0.1), (0, y - 0.1)], u - 1.05, u + 1.05)
            for s in (-1, 1):
                v.prof(hell, [(0, y - 0.1), (0.6, y - 0.1), (0.5, y - 0.2), (0.1, y - 0.5), (0, y - 0.5)], u + s * 0.75 - 0.07, u + s * 0.75 + 0.07)
                v.bar(IRON, u + s * 1.0 - 0.02, u + s * 1.0 + 0.02, y + 1.02, y + 1.07, 0, 0.9, back=False)
                for q in range(4):
                    v.bar(IRON, u + s * 1.0 - 0.01, u + s * 1.0 + 0.01, y + 0.1, y + 1.03, 0.15 + q * 0.2, 0.17 + q * 0.2, top=False, bottom=False)
            v.bar(IRON, u - 1.02, u + 1.02, y + 1.02, y + 1.07, 0.86, 0.91, back=True)
            for q in range(13):
                x = u - 1.0 + q * 2.0 / 12
                v.bar(IRON, x - 0.01, x + 0.01, y + 0.1, y + 1.03, 0.875, 0.895, top=False, bottom=False)
        for u in (0, v.L):  # Eckquader
            for q in range(30):
                br = 0.62 if q % 2 else 0.4
                a, c = (0, br) if u == 0 else (u - br, u)
                y = G0 + 0.1 + q * 0.62
                if y < H - 1.4:
                    v.bar(hell, a, c, y, y + 0.57, 0, 0.06)
    b.rund(lit('stein', 0x7a6a80), W, D, [(0, 0.5), (0.12, 0.44), (0.12, 0)])
    b.rund(hell, W, D, [(0, G0 + 0.02), (0.3, G0 - 0.05), (0.3, G0 - 0.2), (0.15, G0 - 0.32), (0, G0 - 0.4)])
    b.rund(hell, W, D, [(0, G0 + 2 * S + 0.05), (0.18, G0 + 2 * S), (0.18, G0 + 2 * S - 0.1), (0, G0 + 2 * S - 0.18)])
    b.rund(hell, W, D, [(0.6, H), (0.6, H - 0.16), (0.42, H - 0.3), (0.2, H - 0.42), (0.2, H - 0.8), (0, H - 0.86)])
    for i, v in enumerate(w):
        for q in range(int(v.L / 0.75)):
            u = 0.4 + q * (v.L - 0.8) / (int(v.L / 0.75) - 1)
            v.prof(hell, [(0.2, H - 0.36), (0.5, H - 0.36), (0.46, H - 0.5), (0.3, H - 0.72), (0.2, H - 0.78)], u - 0.09, u + 0.09)
    sch = lit('schiefer', 0x4d4a5c)
    b.walmdach(W, D, H, 3.0, sch, 0.45, trauf=hell, oben=(1.1, ZINC))
    for i, us in ((0, (2.6, 5.8, 9.0, 12.2, 15.4)), (2, (3.6, 9.0, 14.4)), (1, (3.4, 8.6)), (3, (3.4, 8.6))):
        for u in us:
            w[i].teil(F.dormer(), u, H + 0.65, 1.0, 1.0, 0.5, o=0.12, farbe={'dach': sch, 0xe2dccf: hell})
    # Vordach aus Glas und Messing auf vier Säulen, roter Teppich
    v, z = w[0], D / 2
    for s in (-1, 1):
        for zz in (2.15,):
            b.dreh(GOLD, s * 3.0, z + zz, [(0.2, 0), (0.2, 0.1), (0.1, 0.2), (0.09, 3.2), (0.16, 3.42), (0.16, 3.5)], 10)
    v.bar(flieder, 5.9, 12.1, 3.5, 3.95, 0, 2.4)
    v.bar(GOLD, 5.86, 12.14, 3.9, 3.98, 0, 2.44)
    v.bar(GOLD, 5.86, 12.14, 3.46, 3.53, 0, 2.44)
    for q in range(5):
        for o in (0.8, 1.7):
            v.bar(L, 6.9 + q * 1.05 - 0.16, 6.9 + q * 1.05 + 0.16, 3.44, 3.47, o, o + 0.3)
    v.bar(0x8a1c24, 8.0, 10.0, 0, 0.035, 0, 2.9)
    for q in range(5):  # fünf Sterne auf der Blende
        c = 9 + (q - 2) * 0.55
        pts = [(c + r * math.sin(k / 10 * TAU), 3.72 + r * math.cos(k / 10 * TAU)) for k, r in ((k, 0.15 if k % 2 == 0 else 0.062) for k in range(10))]
        for k in range(5):
            a, d, e = pts[2 * k - 1], pts[2 * k], pts[2 * k + 1]
            v.poly(GOLD, [a, d, e, (c, 3.72)], 2.42)
    for s in (-1, 1):  # Buchsbaumkegel und Fahnen
        x, zz = s * 2.0, z + 0.5
        b.dreh(DARK, x, zz, [(0.2, 0), (0.26, 0.5), (0.28, 0.5), (0.28, 0.56)], 8)
        b.dreh(0x3f6a34, x, zz, [(0.3, 0.55), (0.34, 0.75), (0.2, 1.4), (0.03, 2.1)], 9, False)
        p, q = v.P(9 + s * 5.0, 5.0, 0.05), v.P(9 + s * 5.0, 6.3, 1.7)
        on(STEEL).tube([p, q], 0.028, seg=5)
        for k in range(3):
            m = [tuple(p[i] + (q[i] - p[i]) * f for i in range(3)) for f in (0.45, 0.98)]
            h0, h1 = 0.4 * k, 0.4 * (k + 1)
            for e in (1, -1):
                on((0x6a4a8a, 0xf2f2f2, 0xc9a227)[k]).face([(m[0][0], m[0][1] - h0, m[0][2]), (m[1][0], m[1][1] - h0, m[1][2]), (m[1][0], m[1][1] - h1, m[1][2]), (m[0][0], m[0][1] - h1, m[0][2])], (e, 0, 0))
    b.klima(-4, -1, H + 3.0)
    b.klima(3.5, -1.5, H + 3.0)
    b.quader(hell, -1.6, 1.6, H + 3.0, H + 5.2, -2.6, 0.2)
    b.quader(ZINC, -1.75, 1.75, H + 5.2, H + 5.35, -2.75, 0.35, True)
    return b.t.skins


SAMT, SAMTHELL, CREME = 0x4a1424, 0x6a2236, 'licht#f3dfb8'
STEINE = (0x9adcf0, 0x2fa36a, 0xc8283c, 0x2f55c8, 0xe8f6fc)


def _ring(b, P, u, y, o, col, r=0.022):
    """Ring auf einem Kissen: Reif und gefasster Stein."""
    x, yy, z = P(u, y, o)
    b.on(GOLD).tube([(x + r * math.cos(k / 8 * TAU), yy + r + r * math.sin(k / 8 * TAU), z) for k in range(9)], 0.005, seg=4, caps=False)
    b.on(col).ellipsoid((x, yy + 2.3 * r, z), (0.012, 0.011, 0.012), 6, 4)


def _kissen(b, v, u, y, o, w, d, col):
    """Schräges Samtkissen mit Goldkante; liefert die Höhe an der Stelle t (0 vorn, 1 hinten)."""
    P, s = v.P, v.on(col)
    s.face([P(u - w / 2, y + 0.03, o), P(u + w / 2, y + 0.03, o), P(u + w / 2, y + 0.11, o - d), P(u - w / 2, y + 0.11, o - d)], v.V(0, 1, 0.3))
    s.face([P(u - w / 2, y, o), P(u + w / 2, y, o), P(u + w / 2, y + 0.03, o), P(u - w / 2, y + 0.03, o)], v.V(0, 0, 1))
    for e in (-1, 1):
        s.face([P(u + e * w / 2, y, o), P(u + e * w / 2, y + 0.03, o), P(u + e * w / 2, y + 0.11, o - d), P(u + e * w / 2, y, o - d)], v.V(e, 0, 0))
    v.bar(GOLD, u - w / 2, u + w / 2, y + 0.024, y + 0.034, o, o + 0.006, ends=False)
    return lambda t: y + 0.03 + 0.08 * t


def _bueste(b, v, u, y, o, h, stoff, kette, stein):
    """Halsbüste mit Kollier: Kette liegt auf der Brust, Anhänger mit Stein."""
    x, yy, z = v.P(u, y, o)
    k = h / 0.6
    b.dreh(stoff, x, z, [(0.1 * k, yy), (0.1 * k, yy + 0.02), (0.04 * k, yy + 0.06 * k), (0.06 * k, yy + 0.14 * k), (0.15 * k, yy + 0.28 * k), (0.165 * k, yy + 0.36 * k), (0.12 * k, yy + 0.43 * k), (0.055 * k, yy + 0.48 * k), (0.05 * k, yy + 0.6 * k)], 12)
    for r, tief, dick in ((1.0, 0.13, 0.008), (0.8, 0.07, 0.006))[:1 + kette]:
        pts = []
        for q in range(9):
            g = (q / 8 - 0.5) * 2.5
            yk = 0.455 - tief * math.cos(g * 0.62) ** 2 * 1.35 * r
            rad = (0.06 + clamp((0.47 - yk) / 0.13) * 0.105) * k + 0.008
            pts.append((x + rad * math.sin(g), yy + yk * k, z + rad * math.cos(g)))
        b.on(GOLD).tube(pts, dick * k, seg=4, caps=False)
        m = pts[4]
        b.on(stein).ellipsoid((m[0], m[1] - 0.022 * k, m[2] + 0.004), (0.017 * k, 0.022 * k, 0.012 * k), 8, 5)
        for q in (2, 3, 5, 6):
            b.on(0xe8f6fc).ellipsoid(pts[q], (0.01 * k, 0.012 * k, 0.01 * k), 6, 4)


def _uhr(b, v, u, y, o, col):
    """Armbanduhr um ein stehendes Röllchen."""
    x, yy, z = v.P(u, y, o)
    pts = [(x, yy + 0.055 + 0.045 * math.sin(k / 10 * TAU), z + 0.035 * math.cos(k / 10 * TAU)) for k in range(11)]
    b.on(col).tube(pts, 0.012, seg=4, caps=False)
    ring = [(0.03 * math.cos(k / 12 * TAU), 0.03 * math.sin(k / 12 * TAU)) for k in range(12)]
    b.on(GOLD).face([(x + p * 1.15, yy + 0.055 + q * 1.15, z + 0.049) for p, q in ring], (0, 0, 1))
    b.on(0xf4f1e6).face([(x + p * 0.9, yy + 0.055 + q * 0.9, z + 0.051) for p, q in ring], (0, 0, 1))
    b.on(DARK).face([(x - 0.003, yy + 0.05, z + 0.053), (x + 0.003, yy + 0.05, z + 0.053), (x + 0.003, yy + 0.077, z + 0.053), (x - 0.003, yy + 0.077, z + 0.053)], (0, 0, 1))
    b.on(DARK).face([(x, yy + 0.052, z + 0.053), (x + 0.02, yy + 0.058, z + 0.053), (x, yy + 0.058, z + 0.053)], (0, 0, 1))


VITRINEN = [Loch(6.75, 1.15, 0.9, 1.55, 'leer'), Loch(11.05, 1.15, 0.9, 1.55, 'leer')]


def juwelierware():
    """Schmuck in Schaufenster und Vitrinen, eigenes Modell: wird nur aus der Nähe gezeichnet (`specialShare`)."""
    b = Bau()
    on, v = b.on, b.haus(12, 8)[0]
    for q in range(5):
        _bueste(b, v, 1.2 + q * 0.9, 1.36, -0.655 + 0.02, 0.62 if q % 2 else 0.74, 0x17181c if q % 2 else 0xe9e0d0, q % 2, STEINE[q])
    for q in range(4):
        hoehe = _kissen(b, v, 1.65 + q * 0.9, 1.16, -0.41, 0.5, 0.13, 0xe9e0d0 if q % 2 else 0x17181c)
        for k in range(4):
            _ring(b, v.P, 1.47 + q * 0.9 + k * 0.12, hoehe(0.45), -0.41 - 0.06, STEINE[(q + k) % 5])
    for q in range(7):
        u = 1.05 + q * 0.65
        if q % 2:
            _kissen(b, v, u, 0.98, -0.21, 0.4, 0.14, 0xe9e0d0)
            on(STEINE[q % 5]).ellipsoid(v.P(u, 1.07, -0.28), (0.035, 0.025, 0.03), 6, 4)
            for e in (-1, 1):
                on(STEINE[(q + 2) % 5]).ellipsoid(v.P(u + e * 0.12, 1.06, -0.28), (0.02, 0.016, 0.02), 6, 4)
        else:
            for k in range(3):
                _uhr(b, v, u - 0.13 + k * 0.13, 0.98, -0.27, (0x5a3420, 0x17181c, STEEL)[(q // 2 + k) % 3])
        v.q(0xf4f1e6, u + 0.24, u + 0.32, 0.985, 1.03, -0.17)  # Preisschild
    for q, h in enumerate(VITRINEN):
        if q == 0:
            _bueste(b, v, h.u, h.y0 + 0.22, -0.25, 0.95, 0x17181c, 1, STEINE[1])
        else:
            x, y, z = v.P(h.u, h.y0 + 0.22, -0.25)
            b.dreh(SAMT, x, z, [(0.2, y), (0.2, y + 0.04), (0.06, y + 0.08), (0.06, y + 0.5), (0.2, y + 0.56), (0.2, y + 0.6)], 12)
            b.dreh(GOLD, x, z, [(0.15, y + 0.61), (0.16, y + 0.63), (0.155, y + 0.7)], 16, False)
            for k in range(8):
                g = k / 8 * TAU
                p = lambda g, r, yy: (x + r * math.cos(g), y + yy, z + r * math.sin(g))
                n = (math.cos(g), 0, math.sin(g))
                for e in (1, -1):
                    on(GOLD).face([p(g - 0.36, 0.156, 0.69), p(g + 0.36, 0.156, 0.69), p(g, 0.18, 0.86)], tuple(e * c for c in n))
                on(0xe8f6fc).ellipsoid(p(g, 0.182, 0.875), (0.016, 0.016, 0.016), 6, 4)
                on(STEINE[k % 4]).ellipsoid(p(g, 0.16, 0.665), (0.017, 0.02, 0.017), 6, 4)
    return b.t.skins


def juwelier():
    b = Bau()
    on = b.on
    W, D, H = 12, 8, 6
    marmor, fuge, hell, glatt = 0x1d3a34, 0x10211e, lit('stein', 0xeeeae0), 0xe9e3d4
    w = b.haus(W, D)
    fenster, tuer = Loch(3.0, 0.85, 4.5, 2.35, 'leer'), Loch(9.0, 0.05, 1.7, 2.9, 'glastuer', rahmen=GOLD)
    for i, v in enumerate(w):
        if i == 0:
            v.flaeche(fuge, 0, 3.55, [fenster], t=0.75, u1=5.7, laibung=0x2a1a1e)
            v.flaeche(fuge, 0, 3.55, [VITRINEN[0]], t=0.42, u0=5.7, u1=7.6, laibung=0x2a1a1e)
            v.flaeche(fuge, 0, 3.55, [tuer], t=0.3, u0=7.6, u1=10.3, laibung=0x3a3c44)
            v.flaeche(fuge, 0, 3.55, [VITRINEN[1]], t=0.42, u0=10.3, laibung=0x2a1a1e)
            v.flaeche(hell, 3.55, H, [Loch(u, 4.3, 0.8, 1.2, cols=1, rahmen=GOLD, fasche=(glatt, 0.1, 0.05)) for u in (1.15, 10.85)], t=0.2)
        else:
            us = (2.0, 4.0, 6.0) if i in (1, 3) else (2.4, 6.0, 9.6)
            v.flaeche(hell, 0, H, [Loch(u, y, 0.9, h, cols=1, rows=(0.5,), rahmen=DARK, fasche=(0xd8d2c2, 0.1, 0.05)) for y, h in ((1.2, 1.7), (3.95, 1.3)) for u in us], t=0.2)
        for s in (0, 1):  # Eckpfeiler, dreifach gestuft, um die Ecke geschlossen
            for br, d in ((0.5, 0.06), (0.38, 0.12), (0.26, 0.18)):
                a, c = (-d, br) if s == 0 else (v.L - br, v.L + d)
                v.bar(glatt, a, c, 0.4, H + 0.35 + (0.06 - d), 0, d, bottom=False)
            u = 0.04 if s == 0 else v.L - 0.04
            v.bar(GOLD, u - 0.04, u + 0.04, H - 1.1, H + 0.3, 0.18, 0.21)
            for q in range(3):
                v.bar(GOLD, u - 0.12, u + 0.12, H - 1.2 - q * 0.12, H - 1.14 - q * 0.12, 0.18, 0.2)
    b.rund(0x2b2e33, W, D, [(0, 0.45), (0.08, 0.42), (0.08, 0)])
    b.rund(GOLD, W, D, [(0, 3.72), (0.12, 3.7), (0.12, 3.62), (0, 3.6)])
    b.flachdach(W, D, H + 0.35, 0.55, kante=GOLD, wand=hell)
    for v2 in w:
        v2.q(hell, 0, v2.L, H - 0.01, H + 0.33)
    v = w[0]
    for q, (a, y) in enumerate(((3.0, 0.35), (2.1, 0.75), (1.2, 1.15))):  # gestufter Giebel mit Diamant
        v.bar(hell, 6 - a, 6 + a, H + 0.3, H + 0.3 + y, -0.3, 0.06 + q * 0.05, back=True)
        v.bar(GOLD, 6 - a, 6 + a, H + 0.3 + y, H + 0.36 + y, -0.3, 0.09 + q * 0.05, back=True)
    c, y = 6, H + 0.72
    top = [(c - 0.55, y + 0.12), (c - 0.32, y + 0.4), (c + 0.32, y + 0.4), (c + 0.55, y + 0.12)]
    for q, (p, col) in enumerate((([top[0], top[1], (c - 0.2, y + 0.12)], 0x9adcf0), ([top[1], top[2], (c + 0.2, y + 0.12), (c - 0.2, y + 0.12)], 0xd8f4fc), ([top[2], top[3], (c + 0.2, y + 0.12)], 0x9adcf0),
                                  ([top[0], (c - 0.2, y + 0.12), (c, y - 0.4)], 0x6cc0dc), ([(c - 0.2, y + 0.12), (c + 0.2, y + 0.12), (c, y - 0.4)], 0xb4e8f6), ([(c + 0.2, y + 0.12), top[3], (c, y - 0.4)], 0x5aaac8))):
        v.poly(col, p, 0.22)
    # Marmorplatten mit Fugen, jede leicht anders im Ton; Goldleisten dazwischen
    toene = (0x1d3a34, 0x21413a, 0x1a352f, 0x24463e)
    for q, (u0, u1, y0, y1) in enumerate([(0.55, 5.6, 0.47, 0.72), (0.55, 5.6, 3.33, 3.55)]
                                         + [(a, c, y, z) for a, c in ((5.72, 6.2), (7.3, 7.72), (10.28, 10.5), (11.6, 11.72)) for y, z in ((0.47, 1.45), (1.48, 2.46), (2.49, 3.55))]
                                         + [(a, c, y, z) for a, c in ((6.23, 7.27), (10.53, 11.57)) for y, z in ((0.47, 1.02), (2.83, 3.55))]):
        v.bar(toene[q * 7 % 4], u0, u1, y0, y1, 0, 0.03)
    for u in (5.66, 0.6):
        v.bar(GOLD, u - 0.025, u + 0.025, 0.47, 3.55, 0, 0.05, top=False, bottom=False)

    def rahmen(h, br, d):
        for a, c, y, z in ((h.u0 - br, h.u1 + br, h.y0 - br, h.y0), (h.u0 - br, h.u1 + br, h.y1, h.y1 + br), (h.u0 - br, h.u0, h.y0, h.y1), (h.u1, h.u1 + br, h.y0, h.y1)):
            v.bar(GOLD, a, c, y, z, -0.04, d)
    rahmen(fenster, 0.09, 0.08)
    v.prof(glatt, [(0, 0.78), (0.2, 0.74), (0.2, 0.68), (0, 0.62)], 0.62, 5.38)
    # Schaufenster: heller Rückwandbogen in Feldern, Samtstufen, Ware, Strahler
    v.q(CREME, 0.75, 5.25, 0.85, 3.2, -0.75)
    for q in range(6):
        v.bar(SAMT, 0.75 + q * 0.9 - 0.05, 0.75 + q * 0.9 + 0.05, 0.85, 3.2, -0.75, -0.72, top=False, bottom=False)
    v.bar(SAMT, 0.75, 5.25, 2.86, 3.2, -0.12, -0.08, top=False)
    for q in range(15):  # Bogenkante der Schabracke
        u = 0.9 + q * 0.3
        v.poly(SAMT, [(u - 0.15, 2.87), (u + 0.15, 2.87), (u + 0.1, 2.79), (u, 2.76), (u - 0.1, 2.79)], -0.08)
        v.bar(GOLD, u - 0.15, u + 0.15, 2.88, 2.895, -0.08, -0.07, ends=False)
    for y, o in ((0.98, -0.18), (1.16, -0.38), (1.36, -0.56)):
        v.bar(SAMT if o != -0.38 else SAMTHELL, 0.75, 5.25, 0.85, y, -0.75, o, ends=False, bottom=False)
        v.bar(GOLD, 0.75, 5.25, y - 0.012, y + 0.002, o, o + 0.008, ends=False)
    for q in range(5):
        x, y, z = v.P(1.2 + q * 0.9, 3.14, -0.3)
        b.dreh(0x2b2e33, x, z, [(0.05, y - 0.12), (0.05, y + 0.05)], 8)
        on(L).face([(x + 0.045 * math.cos(k / 8 * TAU), y - 0.125, z + 0.045 * math.sin(k / 8 * TAU)) for k in range(8)], (0, -1, 0))
    for u in (2.25, 3.75):  # Sprossen, oben Fächer
        v.bar(GOLD, u - 0.02, u + 0.02, 0.85, 3.2, -0.05, -0.02, top=False, bottom=False)
    # Zwei Wandvitrinen: ein großes Kollier, eine Krone
    for q, h in enumerate(VITRINEN):
        rahmen(h, 0.07, 0.07)
        v.q(CREME, h.u0, h.u1, h.y0, h.y1, -0.42)
        v.bar(SAMTHELL, h.u0, h.u1, h.y0, h.y0 + 0.22, -0.42, -0.08, ends=False, bottom=False)
        v.bar(GOLD, h.u0, h.u1, h.y0 + 0.2, h.y0 + 0.222, -0.08, -0.07, ends=False)
        v.bar(L, h.u0 + 0.05, h.u1 - 0.05, h.y1 - 0.05, h.y1 - 0.01, -0.3, -0.12)
    # Tafel mit Goldrahmen; der Schriftzug ist ein Schild des Spiels (gespiegelte Häuser hätten sonst Spiegelschrift)
    v.bar(marmor, 2.35, 9.65, 4.12, 5.3, 0, 0.06)
    for a, c, y, z in ((2.35, 9.65, 4.12, 4.17), (2.35, 9.65, 5.25, 5.3), (2.35, 2.4, 4.17, 5.25), (9.6, 9.65, 4.17, 5.25)):
        v.bar(GOLD, a, c, y, z, 0.06, 0.09)
    for s in (-1, 1):
        v.poly(GOLD, [(6 + s * 3.32 - 0.1, 4.71), (6 + s * 3.32, 4.56), (6 + s * 3.32 + 0.1, 4.71), (6 + s * 3.32, 4.86)], 0.08)
    # Portal
    for s in (-1, 1):
        v.bar(0x14151a, 9.0 + s * 1.05 - 0.17, 9.0 + s * 1.05 + 0.17, 0, 3.2, 0, 0.2, bottom=False)
        for e in (-0.09, 0, 0.09):
            v.bar(GOLD, 9.0 + s * 1.05 + e - 0.015, 9.0 + s * 1.05 + e + 0.015, 0.3, 1.9 if e else 3.1, 0.2, 0.215)
        v.bar(GOLD, 9.0 + s * 1.05 - 0.12, 9.0 + s * 1.05 + 0.12, 2.04, 2.1, 0.2, 0.34)
        v.bar(L, 9.0 + s * 1.05 - 0.08, 9.0 + s * 1.05 + 0.08, 2.1, 2.5, 0.2, 0.3)
        v.bar(GOLD, 9.0 + s * 1.05 - 0.12, 9.0 + s * 1.05 + 0.12, 2.5, 2.56, 0.2, 0.34)
    v.prof(0x1c1d22, [(0, 3.5), (0.85, 3.42), (0.85, 3.3), (0, 3.22)], 7.6, 10.4)
    v.bar(GOLD, 7.58, 10.42, 3.34, 3.4, 0, 0.88)
    b.klima(3, -1.5, H - 0.2)
    return b.t.skins


# ---------------------------------------------------------------- Wachen

def tore(b, v, laibung, blatt, rahmen, bogen=False):
    return [Loch(11 + u, 0.02, 5.0, 3.7, 'tor', rahmen=blatt) for u in (-6.5, 0, 6.5)]


def feuerwache():
    b = Bau()
    on = b.on
    W, D, H = 22, 12, 7
    k, hell, rot = lit('klinker', 0x9c3a2c), lit('stein', 0xe6dfd2), 0xc8281c
    w = b.haus(W, D)
    for i, v in enumerate(w):
        if i == 0:
            loch = tore(b, v, hell, rot, hell) + [Loch(1.0, 0.05, 1.3, 2.5, 'tuer', tuer=0x7a1a16)]
        else:
            us = (2.0, 4.7, 7.3, 10.0) if i in (1, 3) else (2.0, 5.0, 8.0, 11.0, 14.0, 17.0, 20.0)
            loch = [Loch(u, 1.2, 1.4, 1.9, cols=2, rows=(0.66,), fasche=(hell, 0.13, 0.05)) for u in us] + [Loch(u, 4.4, 1.4, 1.6, cols=2, rows=(0.6,), fasche=(hell, 0.13, 0.05)) for u in us]
        v.flaeche(k, 0, H, loch, t=0.32, laibung=hell)
        for h in loch:
            if h.art == 'fenster':
                v.prof(hell, [(0, h.y0), (0.16, h.y0 - 0.03), (0.16, h.y0 - 0.13), (0, h.y0 - 0.15)], h.u0 - 0.18, h.u1 + 0.18)
    v = w[0]
    for u in (4.5, 11, 17.5):  # Torrahmen mit Prellsteinen und Schlussstein
        for s in (-1, 1):
            a = u + s * 2.68
            for q in range(7):
                br = 0.26 if q % 2 else 0.18
                v.bar(hell, a - br if s < 0 else a - 0.18, a + 0.18 if s < 0 else a + br, 0.5 + q * 0.46, 0.5 + q * 0.46 + 0.43, 0, 0.1)
            x, _, z = v.P(u + s * 2.72, 0, 0.16)
            b.dreh(0xf2c200, x, z, [(0.13, 0), (0.13, 0.5), (0.08, 0.6)], 8)
        v.bar(hell, u - 2.9, u + 2.9, 3.74, 4.0, 0, 0.12)
        v.poly(hell, [(u - 0.22, 3.7), (u + 0.22, 3.7), (u + 0.3, 4.1), (u - 0.3, 4.1)], 0.18)
    for u in (7.75, 14.25, 0.12 + 1.75, 21.6):  # Lisenen
        d = 0.2
        v.bar(k, u - 0.24, u + 0.24, 0, 6.2, 0, d, bottom=False)
        v.prof(hell, [(0, 6.4), (d + 0.1, 6.4), (d + 0.1, 6.25), (d, 6.15), (0, 6.15)], u - 0.3, u + 0.3)
    b.rund(hell, W, D, [(0, 0.45), (0.09, 0.4), (0.09, 0)]) if False else None
    for i in (1, 2, 3):
        w[i].prof(hell, [(0, 0.6), (0.12, 0.52), (0.12, 0)], 0, w[i].L)
        w[i].prof(hell, [(0, 3.95), (0.16, 3.9), (0.16, 3.78), (0, 3.7)], 0, w[i].L)
    b.rund(hell, W, D, [(0.0, H + 0.02), (0.36, H - 0.04), (0.36, H - 0.2), (0.22, H - 0.34), (0.12, H - 0.5), (0, H - 0.54)])
    b.flachdach(W, D, H + 0.6, 0.65, kante=hell, wand=k)
    for v2 in b.haus(W, D):
        v2.q(k, 0, v2.L, H, H + 0.56)
    # gestufter Mittelgiebel mit Feuerwehrkreuz
    for a, y in ((3.6, 1.0), (2.5, 1.6), (1.3, 2.1)):
        v.bar(k, 11 - a, 11 + a, H + 0.3, H + y, -0.35, 0.05, back=True)
        for s in (-1, 1):
            v.bar(hell, 11 + s * a - 0.18, 11 + s * a + 0.18, H + y, H + y + 0.14, -0.42, 0.12, back=True)
        v.bar(hell, 11 - a, 11 + a, H + y, H + y + 0.1, -0.4, 0.1, back=True)
    c, y = 11, H + 1.25
    for q in range(4):  # Malteserkreuz
        g = q * math.pi / 2
        R = lambda x, z: (c + x * math.cos(g) - z * math.sin(g), y + x * math.sin(g) + z * math.cos(g))
        v.poly(rot, [R(0.1, 0.06), R(0.62, 0.36), R(0.5, 0), R(0.62, -0.36), R(0.1, -0.06)][:3], 0.1)
        v.poly(rot, [R(0.1, -0.06), R(0.62, -0.36), R(0.5, 0)], 0.1)
        v.poly(rot, [R(0.1, 0.06), R(0.5, 0), R(0.1, -0.06)], 0.1)
    v.poly(GOLD, [(c + 0.2 * math.cos(q / 12 * TAU), y + 0.2 * math.sin(q / 12 * TAU)) for q in range(12)], 0.12)
    # Mannschaftstür
    v.bar(rot, 0.1, 1.95, 2.75, 2.92, 0, 1.15)
    v.bar(L, 0.6, 1.5, 2.72, 2.75, 0.3, 0.6)
    # Schlauchturm
    x0, z0, h = 9.3, -4.2, 16.6
    for i, v2 in enumerate(b.haus(3.2, 3.2, x0, z0)):
        loch = [Loch(1.6, H + 1.3 + q * 2.5, 0.5, 1.5, cols=1, rows=(0.5,), rahmen=IRON, fasche=(hell, 0.12, 0.05)) for q in range(3 if i else 2)] + ([] if i == 5 else [Loch(1.6, 14.4, 1.3, 1.5, 'leer', bogen=True, fasche=(hell, 0.14, 0.06))])
        v2.flaeche(k, H - 0.2, h, loch, t=0.25, laibung=hell)
        v2.q(DARK, 0.9, 2.3, 14.3, 16.0, -0.26)
        for q in range(5):
            yy = 14.5 + q * 0.26
            half = 0.62 if yy < 15.2 else 0.5
            v2.on(0x5a4a3a).face([v2.P(1.6 - half, yy, -0.06), v2.P(1.6 + half, yy, -0.06), v2.P(1.6 + half, yy + 0.18, -0.24), v2.P(1.6 - half, yy + 0.18, -0.24)], v2.V(0, 1, 1))
        for u in (0.22, 2.98):
            v2.bar(k, u - 0.22, u + 0.22, H - 0.2, h - 0.5, 0, 0.12, bottom=False)
    b.rund(hell, 3.2, 3.2, [(0, 14.1), (0.24, 14.05), (0.24, 13.92), (0.12, 13.8), (0, 13.76)], x0, z0)
    b.rund(hell, 3.2, 3.2, [(0.0, h + 0.05), (0.5, h), (0.5, h - 0.16), (0.3, h - 0.32), (0.12, h - 0.5), (0, h - 0.55)], x0, z0)
    b.pyramide(0x5f9080, x0, z0, h, 2.85, 2.6)
    b.dreh(GOLD, x0, z0, [(0.05, h + 2.5), (0.05, h + 3.3), (0.12, h + 3.36), (0.02, h + 3.55)], 7)
    b.klima(-5, -2, H - 0.05)
    b.klima(1, -2, H - 0.05)
    b.dreh(0xb9bec2, -8.5, 1.5, [(0.06, H), (0.06, H + 2.4)], 6, False)  # Sirene
    b.dreh(rot, -8.5, 1.5, [(0.2, H + 2.4), (0.42, H + 2.5), (0.42, H + 2.62), (0.15, H + 2.72), (0.42, H + 2.84), (0.42, H + 2.96), (0.1, H + 3.15)], 10)
    return b.t.skins


def rettungswache():
    b = Bau()
    on = b.on
    W, D, H = 22, 12, 7
    weiss, rot, grau = 'blech', 0xd8392f, 0x4c545c
    w = b.haus(W, D)
    for i, v in enumerate(w):
        if i == 0:
            loch = tore(b, v, grau, 0xe4e8ea, grau) + [Loch(1.0, 0.05, 1.4, 2.5, 'glastuer', rahmen=rot)]
        elif i == 3:
            loch = [Loch(u, 0.8, 2.2, 2.0, cols=2, rahmen=grau) for u in (2.2, 6.0)] + [Loch(6.0, 4.5, 10.4, 1.4, cols=7, rahmen=grau)] + [Loch(9.9, 0.8, 2.6, 2.0, cols=2, rahmen=grau)]
        elif i == 1:
            loch = [Loch(6.0, 4.5, 10.4, 1.4, cols=7, rahmen=grau), Loch(3.0, 0.05, 1.1, 2.2, 'blind', rahmen=grau), Loch(7.5, 1.0, 4.4, 1.6, cols=3, rahmen=grau)]
        else:
            loch = [Loch(11.0, 4.5, 20.0, 1.4, cols=13, rahmen=grau)] + [Loch(u, 1.0, 3.2, 1.7, cols=2, rahmen=grau) for u in (3.5, 9.0, 14.5, 19.0)]
        v.flaeche(weiss, 0, H, loch, t=0.25, laibung=grau)
    b.rund(grau, W, D, [(0, 0.35), (0.05, 0.33), (0.05, 0)]) if False else None
    b.rund(rot, W, D, [(0, 4.42), (0.07, 4.4), (0.07, 4.02), (0, 4.0)])
    b.rund(rot, W, D, [(0.14, H + 0.45), (0.14, H - 0.45), (0, H - 0.5)])
    b.flachdach(W, D, H + 0.45, 0.5, kante=rot, wand=grau)
    v = w[0]
    for u in (4.5, 11, 17.5):  # Torportale
        for s in (-1, 1):
            a = u + s * 2.72
            v.bar(grau, a - 0.2, a + 0.2, 0, 3.98, 0, 0.32, bottom=False)
            for q in range(5):
                v.q(0xf2c200 if q % 2 else 0x22252a, a - 0.2, a + 0.2, 0.15 + q * 0.2, 0.35 + q * 0.2, 0.325)
        v.bar(grau, u - 2.92, u + 2.92, 3.74, 4.0, 0, 0.34)
        v.q(rot, u - 2.5, u + 2.5, 2.0, 2.24, -0.2)
    # Vordach mit Zugstangen am Eingang, Stern des Lebens
    v.bar(rot, 0.1, 1.95, 2.72, 2.86, 0, 1.25)
    v.bar(L, 0.55, 1.45, 2.69, 2.72, 0.3, 0.7)
    c, y = 20.4, 5.35
    for q in range(3):
        g = q * math.pi / 3
        dx, dy = math.cos(g), math.sin(g)
        v.poly(0x2560b8, [(c + dx * 0.62 * e - dy * 0.17 * f, y + dy * 0.62 * e + dx * 0.17 * f) for e, f in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 0.05 + q * 0.004)
    on(WHITE).tube([v.P(c, y - 0.42, 0.075), v.P(c, y + 0.42, 0.075)], 0.03, seg=5)
    on(WHITE).tube([v.P(c + 0.12 * math.sin(k * 1.1), y - 0.32 + k * 0.08, 0.075) for k in range(9)], 0.022, seg=4)
    for x, z in ((-6, -2), (0, -2.5), (6, -2)):
        b.klima(x, z, H)
    # Funkmast
    for s in range(3):
        g = s / 3 * TAU
        on(STEEL).tube([(8.8 + 0.4 * math.cos(g), H, -3.5 + 0.4 * math.sin(g)), (8.8 + 0.1 * math.cos(g), H + 6.5, -3.5 + 0.1 * math.sin(g))], 0.03, seg=4)
    for q in range(8):
        y = H + 0.5 + q * 0.75
        r = 0.4 - 0.3 * (y - H) / 6.5
        p = [(8.8 + r * math.cos(s / 3 * TAU), y, -3.5 + r * math.sin(s / 3 * TAU)) for s in range(3)]
        for s in range(3):
            on(STEEL).tube([p[s], p[(s + 1) % 3]], 0.014, seg=3, caps=False)
    for q in range(8):  # Solarmodule
        x = -9 + q * 1.25
        on(0x1c2c48).face([(x - 0.55, H + 0.35, 4.0), (x + 0.55, H + 0.35, 4.0), (x + 0.55, H + 1.0, 2.5), (x - 0.55, H + 1.0, 2.5)], (0, 1, 0.5))
        on(STEEL).face([(x - 0.55, H + 0.33, 4.0), (x + 0.55, H + 0.33, 4.0), (x + 0.55, H + 0.98, 2.5), (x - 0.55, H + 0.98, 2.5)], (0, -1, -0.5))
    return b.t.skins


def polizei():
    b = Bau()
    on = b.on
    W, D, H = 14, 12, 6
    put, blau, hell = T, 0x1b3d7a, lit('stein', 0xe4e6e6)
    w = b.haus(W, D)
    for i, v in enumerate(w):
        grid = i == 2
        opt = dict(cols=2, rahmen=0x3a4654, b=0.055)
        if i == 0:
            loch = [Loch(u, 1.25, 1.7, 1.35, **opt) for u in (1.6, 4.2, 6.8, 9.3)] + [Loch(u, 3.95, 1.5, 1.3, **opt) for u in (1.5, 3.5, 10.6, 12.6)]
        elif i in (1, 3):
            loch = [Loch(u, 1.25, 1.5, 1.35, **opt) for u in (1.6, 4.5, 7.5, 10.4)] + [Loch(u, 3.95, 1.5, 1.3, **opt) for u in (1.6, 10.4)]
        else:
            loch = [Loch(u, 1.9, 0.9, 0.6, cols=1, rahmen=0x3a4654) for u in (2, 4, 6, 8, 10, 12)] + [Loch(u, 3.95, 1.4, 1.3, **opt) for u in (2, 5, 9, 12)]
        v.flaeche(put, 0, H, loch, t=0.2, laibung=hell)
        for h in loch:
            v.prof(hell, [(0, h.y0), (0.13, h.y0 - 0.02), (0.13, h.y0 - 0.1), (0, h.y0 - 0.12)], h.u0 - 0.13, h.u1 + 0.13)
            if grid and h.y0 < 3:
                for q in range(4):
                    x = h.u0 + 0.15 + q * 0.2
                    v.bar(IRON, x - 0.013, x + 0.013, h.y0, h.y1, -0.07, -0.045, top=False, bottom=False)
        if i == 0:
            v.prof(lit('klinker', 0x5a6474), [(0, 0.95), (0.1, 0.9), (0.1, 0)], 0, 11.4)
            for s, u in ((0, 11.45),):
                pass
        else:
            v.prof(lit('klinker', 0x5a6474), [(0, 0.95), (0.1, 0.9), (0.1, 0)], 0, v.L)
        for u in (0, v.L):
            a, c = (0, 0.35) if u == 0 else (u - 0.35, u)
            v.bar(hell, a, c, 0.95, H - 0.6, 0, 0.09, top=False)
    b.rund(blau, W, D, [(0, 3.26), (0.06, 3.25), (0.06, 2.95), (0, 2.94)])
    b.rund(0xf2f2f2, W, D, [(0, 2.93), (0.05, 2.92), (0.05, 2.84), (0, 2.83)])
    b.rund(blau, W, D, [(0.28, H + 0.05), (0.28, H - 0.3), (0.1, H - 0.42), (0, H - 0.46)])
    b.flachdach(W, D, H + 0.12, 0.2, kante=blau, wand=blau, t=0.4)
    v = w[0]
    # Polizeistern am Eingang über dem Vordach
    c, y = 12.9 - 1.0 + 1.35, 3.35
    b.fallrohr(w[1], 11.6, H - 0.5, 0x5a6474)
    b.fallrohr(w[3], 0.4, H - 0.5, 0x5a6474)
    b.quader(0xb8c0c8, -5.6, -3.2, H, H + 1.9, -5.0, -2.8)
    b.quader(blau, -5.7, -3.1, H + 1.9, H + 2.02, -5.1, -2.7, True)
    return b.t.skins


def praesidium():
    b = Bau()
    on = b.on
    W, D, H = 36, 26, 15
    put, blau, hell, glasr = lit('stein', 0xc6cdd4), 0x1b3d7a, lit('stein', 0xe6e8e8), 0x33404e
    w = b.haus(W, D)
    for i, v in enumerate(w):
        n = 12 if i in (0, 2) else 9
        a = v.L / n
        mid = v.L / 2
        loch = []
        for f, y in enumerate((1.3, 4.75, 8.15, 11.55)):
            for q in range(n):
                u = (q + 0.5) * a
                if i == 0 and f == 0 and abs(u - 30) < 3.0:
                    continue
                if f == 2 and i != 2 and abs(u - mid) < 5.2:
                    continue
                loch.append(Loch(u, y, a - 0.7, 1.95 if f else 2.1, cols=2, rows=(0.7,) if f else (), rahmen=glasr, b=0.06))
        v.flaeche(put, 0, H, loch, t=0.25, laibung=hell)
        for q in range(n + 1):  # durchlaufende Pfeiler
            u = min(max(q * a, 0.2), v.L - 0.2)
            y0 = 4.1
            if i == 0 and abs(u - 30) < 2.2:
                continue
            lab = i != 2 and abs(u - mid) < 5.0
            for y0, y1 in (((4.1, 7.75), (10.45, 14.3)) if lab else ((4.1, 14.3),)):
                v.bar(hell, u - 0.2, u + 0.2, y0, y1, 0, 0.22, top=lab, bottom=lab)
        for h in loch:
            v.bar(hell, h.u0 - 0.05, h.u1 + 0.05, h.y0 - 0.12, h.y0, 0, 0.1)
        if i == 0:
            v.prof(lit('klinker', 0x5a6474), [(0, 1.1), (0.12, 1.02), (0.12, 0)], 0, 28.0)
            v.prof(lit('klinker', 0x5a6474), [(0, 1.1), (0.12, 1.02), (0.12, 0)], 32.0, 36)
        else:
            v.prof(lit('klinker', 0x5a6474), [(0, 1.1), (0.12, 1.02), (0.12, 0)], 0, v.L)
    b.rund(blau, W, D, [(0, 4.2), (0.34, 4.14), (0.34, 3.72), (0, 3.66)])
    b.rund(0xf2f2f2, W, D, [(0.0, 3.62), (0.2, 3.6), (0.2, 3.5), (0, 3.48)])
    b.rund(blau, W, D, [(0.5, H + 0.05), (0.5, H - 0.5), (0.24, H - 0.7), (0, H - 0.72)])
    b.flachdach(W, D, H + 0.12, 0.15, kante=blau, wand=blau, t=0.5)
    # Treppenhaus aus Glas an der Rückseite, Technik auf dem Dach
    v = w[2]
    for x in (3, 7, 11):
        b.klima(x, -4.0, H, 2.4, 1.5, 1.2)
    b.quader(0xb8c0c8, 2.0, 6.0, H, H + 2.4, 5.0, 9.0)
    b.quader(blau, 1.85, 6.15, H + 2.4, H + 2.55, 4.85, 9.15, True)
    for i in (1, 3):
        b.fallrohr(w[i], 0.65 if i == 1 else 25.35, H - 0.7, 0x5a6474)
    return b.t.skins


# ---------------------------------------------------------------- Krankenhaus, Büro, FBI, Gefängnis

def krankenhaus():
    b = Bau()
    on = b.on
    W, D, H = 38, 22, 22
    put, rot, hell, fr = 'stoff', 0xc0262c, 0xf4f6f7, 0x5d6b76
    w = b.haus(W, D)
    G0, S = 4.6, 3.35
    for i, v in enumerate(w):
        n = 10 if i in (0, 2) else 6
        a = v.L / n
        mid = v.L / 2
        loch = []
        for f in range(5):
            y = G0 + f * S + (0.9 if f < 2 else 1.1)
            for q in range(n):
                u = (q + 0.5) * a
                if i == 0 and (f == 1 and abs(u - mid) < 7 or f in (2, 3, 4) and abs(u - mid) < 3.0 or f == 0 and abs(u - 27) < 3.2):
                    continue
                if i == 1 and f == 1 and abs(u - mid) < 6:
                    continue
                loch.append(Loch(u, y, a - 0.95, 1.65, cols=3, rahmen=fr, b=0.06))
        if i == 0:
            loch += [Loch(u, 1.7, 2.3, 1.5, cols=2, rahmen=fr) for u in (6.2, 19.0)] if False else [Loch(19.0, 0.6, 4.6, 2.6, cols=4, rows=(0.75,), rahmen=fr, b=0.06)]
            loch += [Loch(u, 1.65, 1.2, 1.4, cols=1, rahmen=fr) for u in (6.1, 32.2)]
        else:
            loch += [Loch((q + 0.5) * a, 1.3, a - 1.2, 1.9, cols=2, rahmen=fr) for q in range(n)]
        v.flaeche(put, 0, H, loch, t=0.22, laibung=hell)
        for h in loch:
            if h.y0 > 4:  # Sonnenschutzlamellen über den Fenstern
                v.bar(0xc9d0d5, h.u0 - 0.05, h.u1 + 0.05, h.y1 + 0.06, h.y1 + 0.11, 0, 0.42)
                v.bar(hell, h.u0 - 0.08, h.u1 + 0.08, h.y0 - 0.1, h.y0, 0, 0.12)
        for q in range(n + 1):
            u = min(max(q * a, 0.22), v.L - 0.22)
            if i == 0 and abs(u - mid) < 3.2:
                continue
            tab = (i == 0 and abs(u - mid) < 6.4) or (i == 1 and abs(u - mid) < 5.4)
            for y0, y1 in (((4.6, 7.05), (9.1, 10.9)) if tab else ((4.6, 10.9),)) + ((11.8, 21.3),):
                v.bar(0xdfe5e9, u - 0.16, u + 0.16, y0, y1, 0, 0.1, top=tab, bottom=tab)
    b.rund(lit('stein', 0x7a8a96), W, D, [(0, 0.6), (0.09, 0.55), (0.09, 0)]) if False else None
    b.rund(0x7a8a96, W, D, [(0, 4.35), (0.16, 4.3), (0.16, 4.02), (0, 3.98)])
    b.rund(rot, W, D, [(0, 11.72), (0.2, 11.68), (0.2, 11.04), (0, 11.0)])
    b.rund(rot, W, D, [(-0.35, H + 0.12), (0.22, H + 0.12), (0.22, H - 0.5), (0, H - 0.54)])
    b.rund(0xd8dde0, W, D, [(-0.35, H + 0.02), (-0.35, H + 0.12)])
    on(0x7f868b).face([(-W / 2, H + 0.02, -D / 2), (W / 2, H + 0.02, -D / 2), (W / 2, H + 0.02, D / 2), (-W / 2, H + 0.02, D / 2)], (0, 1, 0))
    # Patientenbalkone an der Ostseite oben, Bettenaufzug als Glasturm hinten
    v = w[2]
    v.bar(0xd5dbe0, 24.5, 28.5, 0, H + 1.6, 0, 0.9)
    for f in range(6):
        v.bar(G, 24.9, 28.1, 0.8 + f * 3.5, 3.6 + f * 3.5, 0.9, 0.93, ends=False, top=False, bottom=False)
        for q in range(1, 4):
            v.bar(fr, 24.9 + q * 0.8 - 0.03, 24.9 + q * 0.8 + 0.03, 0.8 + f * 3.5, 3.6 + f * 3.5, 0.93, 0.98, top=False, bottom=False)
    # Seitenflügel hinten links (Mitte -12 | -15), 14 x 8 x 10
    fx, fz = -12, -15
    fl = b.haus(14, 8, fx, fz)
    for i, v in enumerate(fl):
        if i == 0:
            continue
        n = 4 if i == 2 else 2
        a = v.L / n
        v.flaeche(put, 0, 10, [Loch((q + 0.5) * a, y, a - 1.1, 1.65, cols=2, rahmen=fr) for y in (1.3, 4.6, 7.7) for q in range(n)], t=0.2, laibung=hell)
        for y in (4.05, 7.2):
            v.bar(0xc9d0d5, 0, v.L, y, y + 0.16, 0, 0.12)
    b.flachdach(14, 8, 10.3, 0.35, kante=rot, x=fx, z=fz)
    for v in fl[1:]:
        v.bar(rot, 0, v.L, 9.7, 10.3, 0, 0.1, top=False)
    b.klima(fx - 3, fz, 9.95)
    b.klima(fx + 2, fz, 9.95)
    return b.t.skins


def buero(W, D, H, etagen, rahmen, glas_hoehe=0.68, pfeiler=1.5, tuer=None, kopf=2.4, eg=4.6, dunkel=DARK, frei=(), stein=None, oben=True):
    """Verwaltungsbau mit Vorhangfassade: Fensterbänder in Metallrahmen, senkrechte Schwerter, Lobby, Technikgeschoss. frei: (Wand, y0, y1, u0, u1) ohne Schwerter."""
    b = Bau()
    w = b.haus(W, D)
    S = (H - eg) / etagen
    for i, v in enumerate(w):
        n = max(2, round(v.L / pfeiler))
        a = v.L / n
        v.q(G, 0, v.L, eg, H, -0.05)
        for f in range(etagen):
            y = eg + f * S
            v.bar(rahmen, 0, v.L, y, y + S * (1 - glas_hoehe), -0.05, 0.02, ends=False)
            v.bar(dunkel, 0, v.L, y + S * (1 - glas_hoehe), y + S * (1 - glas_hoehe) + 0.07, -0.05, 0.05, ends=False)
        for q in range(n + 1):
            u = min(max(q * a, 0.07), v.L - 0.07)
            teile = [(eg, H)]
            for fi, y0, y1, u0, u1 in frei:
                if fi == i and u0 < u < u1:
                    teile = [(eg, y0), (y1, H)]
            for y0, y1 in teile:
                v.bar(dunkel if q % 2 else rahmen, u - (0.07 if q % 2 == 0 else 0.03), u + (0.07 if q % 2 == 0 else 0.03), y0, y1, -0.05, 0.26 if q % 2 == 0 else 0.08, top=len(teile) > 1, bottom=len(teile) > 1)
        # Lobby
        loch = []
        m = max(2, round(v.L / 3))
        c = v.L / m
        for q in range(m):
            u = (q + 0.5) * c
            if tuer and tuer[0] == i and abs(u - tuer[1]) < c / 2 + tuer[2] / 2:
                continue
            loch.append(Loch(u, 0.5, c - 0.55, eg - 1.35, cols=2, rows=(0.72,), rahmen=dunkel, b=0.06))
        if tuer and tuer[0] == i and tuer[3]:
            loch.append(Loch(tuer[1], 0.05, tuer[2], 2.95, 'glastuer', rahmen=dunkel))
        v.flaeche(stein or dunkel, 0, eg, loch, t=0.35)
        v.prof(rahmen, [(0, eg + 0.05), (0.3, eg), (0.3, eg - 0.25), (0, eg - 0.32)], 0, v.L)
    b.rund(dunkel, W, D, [(0.0, H + 0.62), (0.3, H + 0.6), (0.3, H - 0.08), (0, H - 0.1)])
    b.flachdach(W, D, H + 0.6, 0.6, kante=rahmen, wand=dunkel)
    if oben:
        tw = b.haus(W * 0.55, D * 0.5, 0, 0, H)
        for v in tw:
            for q in range(int(kopf / 0.22)):
                v.bar(0x8a9299, 0, v.L, 0.1 + q * 0.22, 0.24 + q * 0.22, 0, 0.05, ends=True)
            v.q(DARK, 0, v.L, 0, kopf + 0.05)
        b.flachdach(W * 0.55, D * 0.5, H + kopf + 0.2, 0.2, kante=dunkel)
    return b, w


def bueroturm_a():
    b, w = buero(14, 11, 38, 10, 0xaab6c2, stein=lit('stein', 0x5a6470))
    b.klima(4.8, 3.6, 38.0)
    b.klima(-4.8, -3.6, 38.0)
    return b.t.skins


def bueroturm_b():
    b, w = buero(14, 9, 22, 5, 0xc2ccd4, stein=lit('stein', 0x6a747e), tuer=(0, 3.0, 2.6, True), frei=((0, 4.6, 7.4, 3.0, 11.0),))
    v = w[0]
    v.bar(0x2a3440, 1.0, 5.0, 3.35, 3.6, 0, 1.0)
    v.bar(L, 2.2, 3.8, 3.32, 3.35, 0.3, 0.6)
    for s in (1.15, 4.85):
        x, _, z = v.P(s, 0, 0.85)
        b.dreh(STEEL, x, z, [(0.06, 0), (0.06, 3.35)], 8, False)
    b.klima(4.8, 2.6, 22.0)
    return b.t.skins


def fbi():
    """Podium 44 x 16 x 12 mit Mittelportal; der Turm ist `FBI-Turm`."""
    b = Bau()
    on = b.on
    W, D, H = 44, 16, 12
    st, dk, hell = lit('stein', 0x59636f), 0x1d2128, 0xdfe6ee
    w = b.haus(W, D)
    for i, v in enumerate(w):
        n = 14 if i in (0, 2) else 5
        a = v.L / n
        loch = []
        for q in range(n):
            u = (q + 0.5) * a
            if i == 0 and abs(u - 22) < 3.4:
                continue
            loch.append(Loch(u, 1.2, a - 1.1, 2.6, cols=2, rows=(0.72,), rahmen=dk, b=0.07))
            loch.append(Loch(u, 4.9, a - 1.1, 3.2 if not (i == 0 and abs(u - 22) < 8.6) else 3.2, cols=2, rows=(0.5,), rahmen=dk, b=0.07))
        if i == 0:
            loch.append(Loch(22, 4.6, 5.2, 3.6, cols=5, rows=(0.5,), rahmen=dk, b=0.07))
        v.flaeche(st, 0, H, loch, t=0.4, laibung=lit('stein', 0x454e58))
        for q in range(n + 1):
            u = min(max(q * a, 0.35), v.L - 0.35)
            if i == 0 and abs(u - 22) < 2.6:
                continue
            lab = i == 0 and abs(u - 22) < 8.4
            v.bar(lit('stein', 0x737e8a), u - 0.35, u + 0.35, 0, 9.2 if lab else 11.2, 0, 0.3, bottom=False, top=lab)
        v.prof(dk, [(0, 4.5), (0.4, 4.45), (0.4, 4.2), (0, 4.1)], 0, 18.5 if i == 0 else v.L) if i != 0 else None
    b.rund(dk, W, D, [(0.45, H + 0.02), (0.45, H - 0.45), (0.2, H - 0.62), (0, H - 0.66)])
    b.flachdach(W, D, H + 0.5, 0.5, kante=dk, wand=dk)
    for v2 in b.haus(W, D):
        v2.q(dk, 0, v2.L, H, H + 0.48)
    for x in (-18.5, -16, 16, 18.5):
        b.klima(x, -3, H)
    return b.t.skins


def fbi_turm():
    b, w = buero(28, 14, 66, 15, 0x4b5763, stein=0x1d2128, eg=13.0, dunkel=0x1d2128, pfeiler=1.75, frei=((0, 24.2, 27.9, 7.6, 20.4), (1, 26.6, 29.6, 2.6, 11.4), (3, 26.6, 29.6, 2.6, 11.4)))
    b.klima(10, 4.5, 66.0, 2.4, 1.6, 1.3)
    b.klima(-10, -4.5, 66.0, 2.4, 1.6, 1.3)
    return b.t.skins


def zellenblock():
    b = Bau()
    W, D, H = 24, 14, 12
    bet, hell = lit('stein', 0x9a9da2), lit('stein', 0x84878c)
    w = b.haus(W, D)
    for i, v in enumerate(w):
        loch = []
        us = [2.0 + q * 2.5 for q in range(9)] if i in (0, 2) else [2.0 + q * 2.5 for q in range(5)]
        for y in (2.2, 5.6, 9.1):
            for u in us:
                if i == 0 and y < 3 and abs(u - 12) < 2.8:
                    continue
                loch.append(Loch(u, y, 1.0, 1.25, cols=1, rahmen=DARK))
        v.flaeche(bet, 0, H, loch, t=0.35, laibung=hell)
        for h in loch:
            v.prof(hell, [(0, h.y0), (0.12, h.y0 - 0.03), (0.12, h.y0 - 0.12), (0, h.y0 - 0.14)], h.u0 - 0.12, h.u1 + 0.12)
            for q in range(4):
                x = h.u0 + 0.17 + q * 0.22
                v.bar(0x80848a, x - 0.016, x + 0.016, h.y0, h.y1, -0.12, -0.085, top=False, bottom=False)
            v.bar(0x80848a, h.u0, h.u1, (h.y0 + h.y1) / 2 - 0.02, (h.y0 + h.y1) / 2 + 0.02, -0.13, -0.08, ends=False)
        for q in range(len(us) + 1):
            u = 0.3 if q == 0 else v.L - 0.3 if q == len(us) else (us[q - 1] + us[q]) / 2
            if i == 0 and abs(u - 12) < 2.0:
                continue
            v.bar(hell, u - 0.24, u + 0.24, 0, 11.4, 0, 0.18, top=False, bottom=False)
    for y in (4.0, 8.0):
        b.rund(hell, W, D, [(0, y + 0.3), (0.26, y + 0.26), (0.26, y + 0.02), (0, y)])
    b.rund(0x44484e, W, D, [(0.4, H + 0.6), (0.4, H + 0.05), (0.18, H - 0.2), (0, H - 0.22)])
    b.flachdach(W, D, H + 0.58, 0.05, kante=0x44484e, t=0.4)
    for v in b.haus(W, D):
        n = int(v.L / 2)
        for q in range(n + 1):
            u = q * v.L / n
            v.on(IRON).tube([v.P(u, H + 0.55, 0.1), v.P(u, H + 1.2, 0.1), v.P(u, H + 1.5, 0.45)], 0.03, seg=4)
        for y, o in ((0.85, 0.1), (1.15, 0.1), (1.35, 0.28), (1.5, 0.45)):
            v.bar(0x9aa0a6, 0, v.L, H + y, H + y + 0.02, o - 0.01, o + 0.01, back=True)
        turns = int(v.L / 0.55)
        v.on(0xa8adb3).tube([v.P(v.L * q / (turns * 4), H + 1.45 + 0.26 * math.sin(q * math.pi / 2), 0.3 + 0.26 * math.cos(q * math.pi / 2)) for q in range(turns * 4 + 1)], 0.012, seg=3, caps=False)
    return b.t.skins


# ---------------------------------------------------------------- Wohnhäuser

def garten_a():
    """Landhaus: Putz, Klappläden, Ziegeldach, Holzveranda."""
    b = Bau()
    on = b.on
    W, D, H = 10, 8, 4.2
    lade, ziegel = 0x47695a, lit('ziegel', 0x9a4a38)
    w = b.haus(W, D)
    for i, v in enumerate(w):
        us = (2.0, 8.0) if i == 0 else (2.2, 5.8) if i in (1, 3) else (2.0, 5.0, 8.0)
        loch = [Loch(u, 1.05, 1.25, 1.45, cols=2, rows=(0.65,), fasche=(WHITE, 0.1, 0.04)) for u in us]
        if i == 0:
            loch.append(Loch(5.0, 0.05, 1.15, 2.4, 'tuer', tuer=0x7a3a26, fasche=(WHITE, 0.12, 0.06)))
        v.flaeche(T, 0, H, loch, t=0.16)
        for h in loch:
            if h.art != 'fenster':
                continue
            v.prof(WHITE, [(0, h.y0), (0.16, h.y0 - 0.02), (0.16, h.y0 - 0.09), (0, h.y0 - 0.1)], h.u0 - 0.15, h.u1 + 0.15)
            for s in (-1, 1):
                c = h.u + s * 1.02
                v.bar(lade, c - 0.3, c + 0.3, h.y0, h.y1, 0, 0.05)
                for q in range(6):
                    v.bar(0x38554a, c - 0.23, c + 0.23, h.y0 + 0.1 + q * 0.215, h.y0 + 0.2 + q * 0.215, 0.05, 0.075, ends=False)
            if i == 0:
                v.teil(F.flower_box(), h.u, h.y0, 1.0, 1.0, 1.0)
    b.rund(lit('stein', 0x9a948a), W, D, [(0, 0.5), (0.08, 0.45), (0.08, 0)]) if False else None
    for i, v in enumerate(w):
        for a, c in (((0, 4.2), (5.8, 10)) if i == 0 else ((0, v.L),)):
            v.prof(lit('stein', 0x9a948a), [(0, 0.5), (0.08, 0.45), (0.08, 0)], a, c)
    b.satteldach(W, D, H, 3.0, ziegel, T, u=0.45)
    v = w[0]
    for i in (0, 2):  # Fenster im Giebel
        w[i].bar(WHITE, 4.35, 5.65, 4.75, 6.05, 0, 0.05)
        w[i].q(G, 4.46, 5.54, 4.86, 5.94, 0.055)
        w[i].bar(WHITE, 4.97, 5.03, 4.86, 5.94, 0.05, 0.08)
        w[i].bar(WHITE, 4.46, 5.54, 5.5, 5.55, 0.05, 0.08, ends=False)
        for q in range(5):  # Holzverschalung in der Giebelspitze
            y = 6.25 + q * 0.17
            half = (7.2 - y) / 3.0 * 5
            w[i].bar(0x7a5636, 5 - half, 5 + half, y, y + 0.13, 0, 0.04)
    # Veranda
    z = D / 2
    b.quader(lit('holz', 0x8a6a48), -1.7, 1.7, 0, 0.1, z, z + 1.5)
    for s in (-1, 1):
        b.quader(WHITE, s * 1.55 - 0.07, s * 1.55 + 0.07, 0.1, 2.6, z + 1.3, z + 1.44)
        on(WHITE).tube([(s * 1.55, 2.2, z + 1.37), (s * 1.1, 2.58, z + 1.37)], 0.04, seg=4)
        b.quader(WHITE, s * 1.55 - 0.03, s * 1.55 + 0.03, 0.9, 0.97, z, z + 1.35, True)
        for q in range(6):
            b.quader(WHITE, s * 1.55 - 0.015, s * 1.55 + 0.015, 0.1, 0.92, z + 0.12 + q * 0.2, z + 0.15 + q * 0.2)
    on(ziegel).face([(-1.9, 2.7, z + 1.65), (1.9, 2.7, z + 1.65), (1.9, 3.35, z), (-1.9, 3.35, z)], (0, 1, 0.3))
    on(WHITE).face([(-1.9, 2.6, z + 1.65), (1.9, 2.6, z + 1.65), (1.9, 3.25, z), (-1.9, 3.25, z)], (0, -1, -0.3))
    on(WHITE).face([(-1.9, 2.58, z + 1.66), (1.9, 2.58, z + 1.66), (1.9, 2.72, z + 1.66), (-1.9, 2.72, z + 1.66)], (0, 0, 1))
    for s in (-1, 1):
        on(WHITE).face([(s * 1.9, 2.58, z + 1.66), (s * 1.9, 2.72, z + 1.66), (s * 1.9, 3.36, z), (s * 1.9, 3.2, z)], (s, 0, 0))
    b.quader(lit('klinker', 0x9c5a44), 2.2, 2.95, 5.2, 7.9, -1.6, -1.0)
    b.quader(0x9a968c, 2.12, 3.03, 7.9, 8.02, -1.68, -0.92, True)
    for s, i in ((-1, 3), (1, 1)):
        b.fallrohr(w[i], 7.7 if i == 3 else 0.3, H - 0.25)
    beet(b, -4.7, -2.1, z)
    beet(b, 2.1, 4.7, z)
    return b.t.skins


def garten_b():
    """Fachwerkhaus: dunkles Gebälk auf hellem Putz, steiles Dach mit Gauben."""
    b = Bau()
    on = b.on
    W, D, H = 10, 8, 4.2
    holz, ziegel = 0x4a3222, lit('ziegel', 0x7c4030)
    w = b.haus(W, D)
    for i, v in enumerate(w):
        us = (2.0, 8.0) if i == 0 else (2.2, 5.8) if i in (1, 3) else (2.0, 5.0, 8.0)
        loch = [Loch(u, 1.25, 1.3, 1.35, cols=2, rows=(0.5,), rahmen=WHITE) for u in us]
        if i == 0:
            loch.append(Loch(5.0, 0.05, 1.2, 2.5, 'tuer', tuer=0x35563f))
        v.flaeche(T, 0, H, loch, t=0.14, laibung=holz)
        d = 0.05
        B = lambda u0, u1, y0, y1: v.bar(holz, u0, u1, y0, y1, 0, d)
        for y in (0.45, 3.0, H - 0.22):
            seg = [(0, v.L)] if y > 2 or i else [(0, 4.4), (5.6, 10)]
            for a, c in seg:
                B(a, c, y, y + 0.2)
        pf = sorted({0.1, v.L - 0.1, *(h.u0 - 0.1 for h in loch), *(h.u1 + 0.1 for h in loch)})
        for u in pf:
            B(u - 0.1, u + 0.1, 0.65 if not (i == 0 and 4 < u < 6) else 0, H - 0.22)
        for h in loch:
            if h.art == 'fenster':
                B(h.u0, h.u1, h.y0 - 0.16, h.y0)
                B(h.u0, h.u1, h.y1, h.y1 + 0.14)
                v.poly(holz, [(h.u0, 0.65), (h.u0 + 0.16, 0.65), (h.u1, 1.09), (h.u1 - 0.16, 1.09)], d)  # Andreaskreuz
                v.poly(holz, [(h.u1, 0.65), (h.u1 - 0.16, 0.65), (h.u0, 1.09), (h.u0 + 0.16, 1.09)], d + 0.002)
        for a, c in zip(pf, pf[1:]):  # Streben in den Gefachen
            if c - a > 0.9 and not any(h.u0 < (a + c) / 2 < h.u1 for h in loch):
                v.poly(holz, [(a + 0.1, 0.65), (a + 0.3, 0.65), (c - 0.1, 3.0), (c - 0.3, 3.0)], d)
        for a, c in (((0, 4.3), (5.7, 10)) if i == 0 else ((0, v.L),)):
            v.prof(lit('stein', 0x8c867a), [(0, 0.45), (0.1, 0.42), (0.1, 0)], a, c)
    b.satteldach(W, D, H, 3.7, ziegel, T, u=0.5, trauf=0x6a4a30)
    for i in (0, 2):
        v = w[i]
        for y in (5.35, 6.5):
            half = (7.9 - y) / 3.7 * 5 - 0.1
            v.bar(holz, 5 - half, 5 + half, y, y + 0.18, 0, 0.05)
        for u in (5, 3.2, 6.8):
            top = 4.2 + 3.7 * (1 - abs(u - 5) / 5) - 0.1
            v.bar(holz, u - 0.09, u + 0.09, 4.2, top, 0, 0.045)
        for s in (-1, 1):
            v.poly(holz, [(5 + s * 1.7, 4.2), (5 + s * 1.5, 4.2), (5 + s * 0.09, 5.35), (5 + s * 0.29, 5.35)], 0.045)
            v.bar(WHITE, 5 + s * 0.95 - 0.42, 5 + s * 0.95 + 0.42, 5.55, 6.35, 0, 0.05)
            v.q(G, 5 + s * 0.95 - 0.34, 5 + s * 0.95 + 0.34, 5.62, 6.28, 0.055)
            v.bar(WHITE, 5 + s * 0.95 - 0.02, 5 + s * 0.95 + 0.02, 5.62, 6.28, 0.05, 0.075)
    for i in (1, 3):
        for u in (2.2, 5.8):
            w[i].teil(F.dormer(), u, H + 0.62, 0.8, 0.85, 0.7, o=-0.45, farbe={'dach': ziegel})
    z = D / 2  # Vordach auf Knaggen
    on(ziegel).face([(-1.1, 2.75, z + 1.0), (1.1, 2.75, z + 1.0), (1.1, 3.2, z), (-1.1, 3.2, z)], (0, 1, 0.3))
    on(holz).face([(-1.1, 2.67, z + 1.0), (1.1, 2.67, z + 1.0), (1.1, 3.1, z), (-1.1, 3.1, z)], (0, -1, -0.3))
    on(holz).face([(-1.1, 2.62, z + 1.01), (1.1, 2.62, z + 1.01), (1.1, 2.77, z + 1.01), (-1.1, 2.77, z + 1.01)], (0, 0, 1))
    for s in (-1, 1):
        on(holz).tube([(s * 0.95, 2.05, z + 0.05), (s * 0.95, 2.68, z + 0.85)], 0.055, seg=4)
    beet(b, -4.7, -1.5, z)
    beet(b, 1.5, 4.7, z)
    b.quader(lit('klinker', 0x8a4a38), -2.6, -1.8, 5.6, 8.9, -1.9, -1.2)
    b.quader(0x9a968c, -2.68, -1.72, 8.9, 9.02, -1.98, -1.12, True)
    return b.t.skins


def garten_c():
    """Moderner Bungalow: Putzkuben, Holzlamellen, große Scheiben, flaches Dach mit Oberlicht."""
    b = Bau()
    on = b.on
    W, D, H = 10, 8, 4.2
    holz, gr = lit('holz', 0xa87a4a), 0x3a3f45
    w = b.haus(W, D)
    for i, v in enumerate(w):
        if i == 0:
            loch = [Loch(2.2, 0.35, 3.0, 2.6, cols=2, rahmen=gr, b=0.07), Loch(5.0, 0.05, 1.2, 2.6, 'tuer', tuer=0x5a3c26), Loch(8.0, 1.2, 2.6, 1.3, cols=2, rahmen=gr, b=0.07)]
        elif i in (1, 3):
            loch = [Loch(2.2, 0.35, 2.4, 2.6, cols=2, rahmen=gr, b=0.07), Loch(6.0, 1.9, 2.2, 0.8, cols=2, rahmen=gr, b=0.07)]
        else:
            loch = [Loch(3.5, 0.35, 5.0, 2.6, cols=4, rahmen=gr, b=0.07), Loch(8.2, 1.2, 1.4, 1.3, cols=1, rahmen=gr, b=0.07)]
        v.flaeche(T, 0, 3.4, loch, t=0.25, laibung=gr)
        v.q(T, 0, v.L, 3.4, H)
    v = w[0]
    v.bar(holz, 3.85, 4.35, 0, 3.35, 0, 0.09, bottom=False)
    v.bar(holz, 5.65, 6.5, 0, 3.35, 0, 0.09, bottom=False)
    v.bar(holz, 4.35, 5.65, 2.7, 3.35, 0, 0.09)
    b.rund(gr, W, D, [(0, 0.3), (0.04, 0.29), (0.04, 0)]) if False else None
    b.rund(gr, W, D, [(0.6, 3.62), (0.6, 3.4), (0, 3.36)])  # auskragendes Dach
    b.rund(0x8f959a, W, D, [(0, 3.7), (0.6, 3.62)])
    b.flachdach(W, D, H + 0.05, 0.45, kante=gr, wand=T)
    for v2 in w:
        v2.bar(holz, 0, v2.L, 3.75, H - 0.02, 0, 0.05, bottom=False)
    z = D / 2
    v.bar(L, 4.6, 5.4, 3.3, 3.34, 0.2, 0.45)
    b.quader(0x8f959a, -1.0, 1.0, 0, 0.06, z, z + 1.1)
    b.quader(0xc8c4ba, 1.75, 4.6, 0, 0.45, z + 0.1, z + 0.75)  # Hochbeet
    for q in range(9):
        x = 1.95 + q * 0.3
        on((0x5f8c42, 0x4f7a38, 0x8a9a4a)[q % 3]).ellipsoid((x, 0.6, z + 0.42 + 0.1 * (q % 2)), (0.19, 0.24, 0.2), 7, 5)
    b.quader(ZINC, -3.6, -1.6, H - 0.3, H + 0.15, -1.5, 0.5)
    on(G).face([(-3.5, H + 0.18, -1.4), (-1.7, H + 0.18, -1.4), (-1.7, H + 0.3, 0.4), (-3.5, H + 0.3, 0.4)], (0, 1, 0))
    for q in range(5):
        x = 0.4 + q * 0.85
        on(0x1c2c48).face([(x - 0.38, H + 0.05, 1.2), (x + 0.38, H + 0.05, 1.2), (x + 0.38, H + 0.6, -0.2), (x - 0.38, H + 0.6, -0.2)], (0, 1, 0.4))
        on(STEEL).face([(x - 0.38, H + 0.03, 1.2), (x + 0.38, H + 0.03, 1.2), (x + 0.38, H + 0.58, -0.2), (x - 0.38, H + 0.58, -0.2)], (0, -1, -0.4))
    b.rohr(3.8, -2.2, H - 0.4, 1.3, 0.12, gr)
    return b.t.skins


def beet(b, x0, x1, z):
    """Blumenbeet vor der Hauswand: Einfassung, Erde, Stauden und Blüten."""
    rnd = random.Random(int(x0 * 10) + 77)
    b.quader(0x9a948a, x0, x1, 0, 0.14, z, z + 0.75)
    b.on(0x3a2c20).face([(x0 + 0.08, 0.145, z), (x1 - 0.08, 0.145, z), (x1 - 0.08, 0.145, z + 0.67), (x0 + 0.08, 0.145, z + 0.67)], (0, 1, 0))
    n = int((x1 - x0) / 0.42)
    for k in range(n):
        x = x0 + 0.25 + (x1 - x0 - 0.5) * k / max(1, n - 1)
        if k % 3 == 0:
            b.on((0x4c7238, 0x5f8c42)[k % 2]).ellipsoid((x, 0.36, z + 0.28), (0.24, 0.27, 0.22), 7, 5)
        F.leaves(b.on, x - 0.14, x + 0.14, 0.2, z + 0.42, 9, rnd, 0.17)


def schuppen():
    """Geräteschuppen 2,2 x 2: Bretterwände, Tür mit Bändern, Pultdach."""
    b = Bau()
    on = b.on
    holz, dk = lit('holz', 0x9a7650), 0x5a4430
    for i, v in enumerate(b.haus(2.2, 2.0)):
        v.q(holz, 0, v.L, 0, 1.9)
        for u in (0.05, v.L - 0.05):
            v.bar(dk, u - 0.05, u + 0.05, 0, 1.9, 0, 0.03, bottom=False)
        if i == 0:
            v.bar(0x6f8a5a, 0.55, 1.45, 0.04, 1.8, 0, 0.04)
            for y in (0.3, 1.4):
                v.bar(IRON, 0.55, 1.2, y, y + 0.06, 0.04, 0.05)
            v.bar(IRON, 1.33, 1.38, 0.85, 1.0, 0.04, 0.09)
        elif i == 3:
            v.bar(WHITE, 0.6, 1.4, 1.0, 1.55, 0, 0.04)
            v.q(G, 0.66, 1.34, 1.06, 1.49, 0.045)
    for s, r in ((1, 0),):
        on(lit('schiefer', 0x4a4f55)).face([(-1.3, 2.28, 1.3), (1.3, 2.28, 1.3), (1.3, 1.92, -1.25), (-1.3, 1.92, -1.25)], (0, 1, 0))
        on(dk).face([(-1.3, 2.2, 1.3), (1.3, 2.2, 1.3), (1.3, 1.84, -1.25), (-1.3, 1.84, -1.25)], (0, -1, 0))
        on(dk).face([(-1.3, 2.2, 1.3), (1.3, 2.2, 1.3), (1.3, 2.28, 1.3), (-1.3, 2.28, 1.3)], (0, 0, 1))
        for e in (-1, 1):
            on(dk).face([(e * 1.3, 2.2, 1.3), (e * 1.3, 2.28, 1.3), (e * 1.3, 1.92, -1.25), (e * 1.3, 1.84, -1.25)], (e, 0, 0))
            on(holz).face([(e * 1.1, 1.9, 1.0), (e * 1.1, 1.9, -1.0), (e * 1.1, 2.2, 1.0)], (e, 0, 0))
        on(holz).face([(-1.1, 1.9, 1.0), (1.1, 1.9, 1.0), (1.1, 2.2, 1.0), (-1.1, 2.2, 1.0)], (0, 0, 1))
    return b.t.skins


# Immobilien des Spielers: 12 breit (Vorderseite), 14 tief. (Name, Höhe, Stil)
IMMO = {'home': (5.2, 'garage'), 'penthouse': (28, 'modern'), 'loft': (9, 'loft'), 'villa': (7, 'villa'), 'studio': (10, 'modern'), 'apartment': (15, 'modern'), 'hillvilla': (8, 'hang'), 'manor': (11, 'villa')}
STOCK = 3.0


def immo_wand(b, w, stil, y0, y1, n, eg):
    """Eine Zone aus n gleich hohen Geschossen; eg: Erdgeschoss mit Tür in der Mitte der Vorderseite."""
    S = (y1 - y0) / n
    hell = lit('stein', 0xece6d8)
    for i, v in enumerate(w):
        us = [1.6, 4.0, 8.0, 10.4] if i in (0, 2) else [1.8, 5.2, 8.8, 12.2]
        loch, balk = [], []
        for f in range(n):
            y = y0 + f * S
            unten = eg and f == 0
            for u in us:
                if stil == 'modern':
                    if i == 0 and not unten and u in (4.0, 8.0):
                        loch.append(Loch(u, y + 0.12, 2.0, min(2.4, S - 0.5), cols=2, rahmen=DARK, b=0.06))
                        balk.append((u, y))
                    else:
                        loch.append(Loch(u, y + 0.85, 1.7, S - 1.3, cols=2, rahmen=DARK, b=0.06))
                elif stil == 'loft':
                    loch.append(Loch(u, y + 0.7, 2.0, S - 1.25, cols=4, rows=(0.25, 0.5, 0.75), rahmen=IRON, b=0.04))
                elif stil == 'garage':
                    if i == 0:
                        continue
                    loch.append(Loch(u, y + 2.2, 1.6, 1.2, cols=3, rows=(0.5,), rahmen=IRON, b=0.04))
                elif stil == 'hang':
                    loch.append(Loch(u, y + 0.35, 2.1, S - 0.95, cols=2, rahmen=DARK, b=0.06))
                else:
                    loch.append(Loch(u, y + 0.85, 1.2, S - 1.45, cols=2, rows=(0.66,), fasche=(hell, 0.13, 0.05)))
            if unten and i == 0:
                loch = [h for h in loch if h.y0 > y + S - 0.2 or abs(h.u - 6) > 1.3 + h.w / 2]
                if stil == 'garage':
                    loch += [Loch(2.4, 0.02, 3.6, 3.0, 'tor', rahmen=0x9aa2a8), Loch(9.9, 1.1, 2.0, 1.5, cols=2, rows=(0.5,), rahmen=IRON)]
                loch.append(Loch(6, 0.05, 1.5, 2.6, 'glastuer' if stil in ('modern', 'hang') else 'tuer', rahmen=DARK, tuer=0x5a3420 if stil == 'villa' else 0x33424e))
        if eg and i == 0:  # vor dem Namensschild (5 m breit, Mitte) bleibt die Wand glatt
            sy = min(4.6, y1 - 0.95)
            zu = lambda u, br, a, c: c > sy - 0.42 and a < sy + 0.42 and abs(u - 6) < 2.55 + br / 2
            loch = [h for h in loch if not zu(h.u, h.w, h.y0, h.y1)]
            balk = [p for p in balk if not zu(p[0], 2.6, p[1] - 0.1, p[1] + 2.0)]  # von unten gesehen verdeckt sonst die Brüstung das Schild
        mat = 'klinker' if stil in ('loft', 'garage') else T
        v.flaeche(mat, y0, y1, loch, t=0.2, laibung=hell if stil in ('villa', 'loft') else None)
        for h in loch:
            if h.art == 'fenster' and stil in ('villa', 'loft', 'garage'):
                v.prof(hell, [(0, h.y0), (0.15, h.y0 - 0.02), (0.15, h.y0 - 0.11), (0, h.y0 - 0.12)], h.u0 - 0.15, h.u1 + 0.15)
            if h.art == 'fenster' and stil == 'loft':
                v.bar(IRON, h.u0 - 0.2, h.u1 + 0.2, h.y1, h.y1 + 0.2, 0, 0.07)
        for u, y in balk:
            v.bar(0xd8dadb, u - 1.3, u + 1.3, y - 0.08, y + 0.1, 0, 1.2)
            v.bar(STEEL, u - 1.3, u + 1.3, y + 1.08, y + 1.14, 1.14, 1.2, back=True)
            v.bar(G, u - 1.27, u + 1.27, y + 0.16, y + 1.05, 1.155, 1.175, back=True)
            for s in (-1, 1):
                v.bar(G, u + s * 1.27 - 0.01, u + s * 1.27 + 0.01, y + 0.16, y + 1.05, 0.02, 1.15)
                v.bar(STEEL, u + s * 1.27 - 0.03, u + s * 1.27 + 0.03, y + 1.08, y + 1.14, 0, 1.14)
        if stil == 'villa':
            for e in (0, v.L):
                for q in range(int((y1 - y0) / 0.45)):
                    br = 0.5 if q % 2 else 0.34
                    a, c = (0, br) if e == 0 else (e - br, e)
                    v.bar(hell, a, c, y0 + q * 0.45 + 0.02, y0 + q * 0.45 + 0.43, 0, 0.05)
    for f in range(n + (0 if eg else 1)):
        y = y0 + f * S
        if (f == 0 and eg) or stil in ('garage',):
            continue
        if stil == 'villa':
            b.rund(hell, 12, 14, [(0, y + 0.1), (0.14, y + 0.06), (0.14, y - 0.06), (0, y - 0.12)])
        elif stil == 'loft':
            for i, v in enumerate(w):
                for a, c in (((0, 3.4), (8.6, 12)) if i == 0 and abs(y - 4.6) < 0.6 else ((0, v.L),)):
                    v.prof(lit('klinker', 0x8a5a40), [(0, y + 0.12), (0.1, y + 0.1), (0.1, y - 0.1), (0, y - 0.12)], a, c)
        elif stil == 'hang':
            b.rund(0xe9e7e0, 12, 14, [(0, y + 0.1), (0.55, y + 0.05), (0.55, y - 0.15), (0, y - 0.18)])
        else:
            b.rund(0x5d6670, 12, 14, [(0, y + 0.05), (0.05, y + 0.04), (0.05, y - 0.04), (0, y - 0.05)])


def immo_haus(h, stil):
    b = Bau()
    w = b.haus(12, 14)
    n = {'garage': 1, 'loft': 2, 'villa': max(2, round(h / 3.6)), 'hang': 2, 'modern': max(3, round(h / 3.1))}[stil]
    immo_wand(b, w, stil, 0, h, n, True)
    v, z = w[0], 7.0
    sockel = {'villa': lit('stein', 0xa8a296), 'loft': lit('stein', 0x8a867c), 'garage': lit('stein', 0x7d8084)}.get(stil, 0x4a5058)
    for i, x in enumerate(w):
        for a, c in (((0.65 if stil != 'garage' else 0, 4.95) if stil != 'garage' else (4.35, 5.05), (6.95, 12)) if i == 0 else ((0, x.L),)):
            x.prof(sockel, [(0, 0.6), (0.1, 0.54), (0.1, 0)], a, c)
    # Eingang je Stil; er bleibt 1,9 m breit frei
    if stil == 'villa':
        hell = lit('stein', 0xece6d8)
        for s in (-1, 1):
            b.saeule(hell, s * 1.45, z + 1.35, 0.0, 3.1, 0.17, 10)
        v.bar(hell, 4.15, 7.85, 3.1, 3.42, 0, 1.75)
        v.prof(hell, [(0, 3.58), (1.95, 3.54), (1.95, 3.44), (0, 3.42)], 4.0, 8.0)
        v.bar(L, 5.7, 6.3, 3.06, 3.1, 0.6, 1.0)
    elif stil == 'loft':
        v.bar(IRON, 4.7, 7.3, 2.95, 3.15, 0, 1.2)
        for s in (-1, 1):
            b.on(IRON).tube([v.P(6 + s * 1.2, 3.12, 1.1), v.P(6 + s * 1.2, 3.75, 0)], 0.018, seg=4)
        v.bar(L, 5.6, 6.4, 2.92, 2.95, 0.4, 0.7)
    elif stil == 'garage':
        v.bar(DARK, 4.8, 7.2, 2.85, 3.0, 0, 1.1)
        v.bar(L, 5.6, 6.4, 2.82, 2.85, 0.4, 0.7)
        for a in (0.42, 4.38):
            v.bar(0xd8dadb, a - 0.12, a + 0.12, 0, 3.15, 0, 0.1, bottom=False)
        v.bar(0xd8dadb, 0.3, 4.5, 3.02, 3.25, 0, 0.12)
    else:
        v.bar(DARK, 4.7, 7.3, 2.95, 3.12, 0, 1.4)
        v.bar(L, 5.4, 6.6, 2.92, 2.95, 0.4, 0.8)
        v.bar(lit('holz', 0xa87a4a), 6.85, 7.3, 0, 2.95, 0, 1.3, bottom=False)
    return b.t.skins


def immo_stock(stil):
    b = Bau()
    immo_wand(b, b.haus(12, 14), stil, 0, STOCK, 1, False)
    return b.t.skins


def immo_dach(stil, h):
    b = Bau()
    on = b.on
    hell = lit('stein', 0xece6d8)
    if stil == 'villa':
        b.rund(hell, 12, 14, [(0.3, 0.02), (0.3, -0.12), (0.16, -0.24), (0.08, -0.42), (0, -0.46)])
        d = lit('schiefer', 0x4c535b) if h > 9 else lit('ziegel', 0x8f4a34)
        b.walmdach(12, 14, 0, 3.4, d, 0.35, trauf=hell)
        w = b.haus(12, 14)
        for i, us in ((0, (3.2, 8.8)), (2, (6.0,)), (1, (4.5, 9.5)), (3, (4.5, 9.5))):
            for u in us:
                w[i].teil(F.dormer(), u, 0.55, 0.95, 0.95, 0.75, o=-0.55, farbe={'dach': d, 0xe2dccf: hell})
        for x, z in ((-3.2, -3.0), (3.2, 2.0)):
            b.quader(lit('klinker', 0x9c5a44), x - 0.45, x + 0.45, 1.2, 4.6, z - 0.3, z + 0.3)
            b.quader(0x9a968c, x - 0.53, x + 0.53, 4.6, 4.72, z - 0.38, z + 0.38, True)
        return b.t.skins
    if stil == 'loft':
        b.rund(lit('klinker', 0x8a5a40), 12, 14, [(0, 0.7), (0.24, 0.68), (0.24, 0.52), (0.14, 0.4), (0.14, 0.12), (0, 0.0)])
        b.flachdach(12, 14, 0.7, 0.7, kante=ZINC, wand='klinker')
        for v in b.haus(12, 14):
            v.q('klinker', 0, v.L, -0.01, 0.66)
        for x in (-3.2, 3.0):  # Sägezahn-Oberlichter
            for z in (-4, 0, 4):
                on(G).face([(x - 1.6, 0.1, z + 0.9), (x + 1.6, 0.1, z + 0.9), (x + 1.6, 1.4, z + 0.5), (x - 1.6, 1.4, z + 0.5)], (0, 0.3, 1))
                on(lit('blech', 0x7d868d)).face([(x - 1.6, 1.4, z + 0.5), (x + 1.6, 1.4, z + 0.5), (x + 1.6, 0.1, z - 1.2), (x - 1.6, 0.1, z - 1.2)], (0, 1, -0.6))
                for s in (-1, 1):
                    on(DARK).face([(x + s * 1.6, 0.1, z + 0.9), (x + s * 1.6, 1.4, z + 0.5), (x + s * 1.6, 0.1, z - 1.2)], (s, 0, 0))
        # Wassertank auf Stelzen
        for s, r in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
            on(IRON).tube([(s * 0.75, 0, -5.6 + r * 0.6), (s * 0.6, 2.0, -5.6 + r * 0.5)], 0.05, seg=4)
        b.dreh(lit('holz', 0x7a5a3c), 0, -5.6, [(1.0, 2.0), (1.05, 3.0), (1.0, 4.0)], 14, False)
        for y in (2.2, 2.8, 3.4, 3.85):
            b.dreh(IRON, 0, -5.6, [(1.06, y), (1.07, y + 0.05)], 14, False)
        b.dreh(DARK, 0, -5.6, [(1.15, 3.98), (0.05, 4.7)], 14, False)
        return b.t.skins
    kante = DARK if stil != 'garage' else 0x5a6068
    b.rund(kante, 12, 14, [(0, 0.5), (0.3 if stil == 'hang' else 0.12, 0.48), (0.3 if stil == 'hang' else 0.12, 0.0), (0, -0.04)])
    b.flachdach(12, 14, 0.5, 0.5, kante=kante, wand=kante)
    b.klima(-3.4, -4.2, 0)
    if stil in ('modern', 'hang'):  # Dachterrasse: Holzdeck, Glasbrüstung, Liegen, Pflanzen, Aufbau
        b.quader(lit('holz', 0xa07a50), -5.0, 5.0, 0, 0.12, 1.6, 6.2)
        b.quader(0xd8dadb, 1.4, 5.0, 0, 2.6, -3.4, 0.6)
        b.quader(DARK, 1.1, 5.3, 2.6, 2.78, -3.7, 1.2, True)
        on(G).face([(1.7, 0.15, 0.62), (4.7, 0.15, 0.62), (4.7, 2.4, 0.62), (1.7, 2.4, 0.62)], (0, 0, 1))
        for x in (1.7, 3.2, 4.7):
            b.quader(DARK, x - 0.04, x + 0.04, 0.12, 2.45, 0.6, 0.68)
        for v in b.haus(11.2, 13.2)[:1]:
            v.bar(G, 0, v.L, 0.55, 1.15, -0.02, 0, back=True)
            v.bar(STEEL, 0, v.L, 1.15, 1.2, -0.04, 0.02, back=True)
        for x in (-3.6, -2.2):
            b.quader(0xf0ece2, x - 0.35, x + 0.35, 0.35, 0.45, 2.6, 4.4, True)
            on(0xf0ece2).face([(x - 0.35, 0.45, 2.6), (x + 0.35, 0.45, 2.6), (x + 0.35, 1.0, 2.05), (x - 0.35, 1.0, 2.05)], (0, 0.6, 1))
            for z in (2.7, 4.3):
                b.quader(STEEL, x - 0.32, x + 0.32, 0.12, 0.35, z - 0.03, z + 0.03)
        for x, z in ((-4.5, 5.6), (4.4, 5.6), (0.4, 5.7)):
            b.dreh(0x4a5058, x, z, [(0.22, 0.12), (0.3, 0.62), (0.32, 0.62)], 8)
            on(0x4f7a38).ellipsoid((x, 0.98, z), (0.4, 0.46, 0.4), 8, 6)
    else:
        b.rohr(2.5, -3, 0, 0.8, 0.16)
        b.rohr(3.4, -3, 0, 0.5, 0.12)
        for s in (-1, 1):  # Oberlichtband der Werkhalle
            on(G).face([(s * 1.1, 0.35, -3), (s * 1.1, 0.35, 5), (0, 1.0, 5), (0, 1.0, -3)], (s, 1, 0))
        for z in (-3, 5):
            on(DARK).face([(-1.1, 0.35, z), (1.1, 0.35, z), (0, 1.0, z)], (0, 0, 1 if z > 0 else -1))
        b.quader(ZINC, -1.2, 1.2, 0, 0.35, -3.1, 5.1)
    return b.t.skins


# ---------------------------------------------------------------- Ladenfronten (Tür in der Mitte, Wand bei z = 0)

def ladenfront(art):
    b = Bau()
    on = b.on
    v = Wand(on, (-3.4, 0), (3.4, 0))
    mat, akz = {'food': (0x7a2418, 0xf2c200), 'gun': (0x3a3f36, 0xc8281c), 'garage': (0x1f4f9f, 0xf2c200), 'dealer': (0x20333c, 0x20b2aa), 'barber': (0x1b2a44, 0xc9a24a)}[art]
    # Rückwand vor der gemalten Fassade, Öffnungen für Tür und Schaufenster
    links, rechts = Loch(1.35, 0.6, 2.2, 2.05, cols=2, rows=(0.8,), rahmen=mat, b=0.06), Loch(5.45, 0.6, 2.2, 2.05, cols=2, rows=(0.8,), rahmen=mat, b=0.06)
    if art == 'garage':
        rechts = Loch(1.45, 0.03, 2.6, 2.6, 'tor', rahmen=0xaeb4b9)
        links = Loch(5.45, 0.9, 2.0, 1.7, cols=2, rows=(0.5,), rahmen=mat, b=0.06)
    loch = [links, rechts, Loch(3.4, 0.03, 1.5, 2.6, 'glastuer' if art in ('food', 'dealer', 'barber') else 'tuer', rahmen=mat, tuer=mat)]
    wand = {'food': 0xe9dcc0, 'gun': lit('klinker', 0x6a5a4c), 'garage': 0xc9ced2, 'dealer': 0xe8ecee, 'barber': 0xe6ded0}[art]
    v.flaeche(wand, 0, 3.1, loch, t=0.14, o=0.2, laibung=mat)
    for u, e in ((0, -1), (6.8, 1)):
        on(wand).face([v.P(u, 0, 0), v.P(u, 0, 0.2), v.P(u, 3.1, 0.2), v.P(u, 3.1, 0)], (e, 0, 0))
    for u in (0.1, 2.52, 4.28, 6.7):
        if art == 'garage' and u == 2.52:
            u = 2.62 if False else 2.7
        v.bar(mat, u - 0.1, u + 0.1, 0, 3.1, 0.2, 0.28, bottom=False)
    v.prof(mat, [(0, 4.2), (0.42, 4.14), (0.42, 4.06), (0.17, 4.04), (0.17, 3.2), (0.36, 3.14), (0.36, 3.06), (0, 3.04)], -0.05, 6.85)  # Blende hinter dem Schild
    if art != 'garage':
        for u in (1.35, 5.45):
            v.bar(mat, u - 1.08, u + 1.08, 0, 0.56, 0.2, 0.26, bottom=False)
            v.bar(akz if art in ('food', 'barber') else 0x565c60, u - 0.85, u + 0.85, 0.14, 0.44, 0.26, 0.28)
    if art == 'food':  # Theke, Speisekarten, Lampen hinter der Scheibe
        for u in (0.75, 1.35, 1.95):
            v.q(0xf6e6b8, u - 0.24, u + 0.24, 1.35, 2.1, 0.085)
            v.q((0xc8321f, 0xe0a030, 0x6a8a3a)[int(u * 2) % 3], u - 0.18, u + 0.18, 1.6, 2.02, 0.09)
        for u in (4.9, 5.45, 6.0):
            x, _, z = v.P(u, 0, 0.13)
            on(L).ellipsoid((x, 2.28, z), (0.1, 0.1, 0.04), 8, 5)
        for q in range(9):
            v.q(0xc8321f if q % 2 else 0xf6f0e0, 4.45 + q * 0.222, 4.45 + (q + 1) * 0.222, 0.62, 0.9, 0.09)
    elif art == 'gun':
        for u in (1.35, 5.45):  # Scherengitter
            for q in range(6):
                a = u - 1.05 + q * 0.36
                for s in (0, 1):
                    p = [(a + 0.3 * s, 0.65), (a + 0.3 * (1 - s), 2.6)]
                    v.on(0x8a9096).tube([v.P(*p[0], 0.23 + 0.012 * s), v.P(*p[1], 0.23 + 0.012 * s)], 0.013, seg=3, caps=False)
            for q in range(3):  # Gewehre als Umriss
                y = 1.05 + q * 0.42
                v.q(0x4a3018, u - 0.75, u - 0.3, y - 0.06, y + 0.05, 0.09)
                v.q(0x1a1c1e, u - 0.32, u + 0.75, y, y + 0.045, 0.09)
        c, y = 3.4, 2.86  # Fadenkreuz über der Tür
    elif art == 'garage':
        for q in range(4):  # Reifen und Werkzeug im Fenster
            x, _, z = v.P(4.75 + q * 0.47, 0, 0.1)
            on(0x1b1b1d).tube([(x + 0.17 * math.cos(k / 12 * TAU), 1.22 + 0.17 * math.sin(k / 12 * TAU), z) for k in range(13)], 0.05, seg=5, caps=False)
        for q in range(5):
            v.bar(0xb8bec4, 4.7 + q * 0.36, 4.74 + q * 0.36, 1.85, 2.3 - 0.05 * (q % 3), 0.07, 0.09)
        for q in range(9):
            v.q(0x24262a if q % 2 else 0xf2c200, 0.2 + q * 0.267, 0.2 + (q + 1) * 0.267, 2.7, 2.92, 0.215)
    elif art == 'barber':
        for u in (1.35, 5.45):  # Frisierplätze hinter der Scheibe: Spiegel mit Glühlampen, Stuhl von hinten, halbhoher Vorhang an Messingstange
            for s in (-0.52, 0.52):
                v.q(0xc9a24a, u + s - 0.3, u + s + 0.3, 1.28, 2.36, 0.082)
                v.q(0xa9bcc6, u + s - 0.26, u + s + 0.26, 1.32, 2.32, 0.085)
                v.poly(0xc6d6de, [(u + s - 0.16, 1.34), (u + s - 0.04, 1.34), (u + s + 0.2, 2.3), (u + s + 0.08, 2.3)], 0.0865)
                for q in range(4):
                    for e in (-0.36, 0.36):
                        x, _, z = v.P(u + s + e, 0, 0.095)
                        on(L).ellipsoid((x, 1.42 + q * 0.27, z), (0.028, 0.028, 0.02), 6, 4)
                v.poly(0x7a1f1c, [(u + s - 0.17, 1.1), (u + s + 0.17, 1.1), (u + s + 0.15, 1.6), (u + s - 0.15, 1.6)], 0.1)
                v.q(0x7a1f1c, u + s - 0.09, u + s + 0.09, 1.65, 1.78, 0.1)
                v.q(0xc9ced3, u + s - 0.015, u + s + 0.015, 1.58, 1.67, 0.099)
            v.bar(0xc9a24a, u - 1.0, u + 1.0, 1.16, 1.18, 0.112, 0.128)
            for q in range(20):
                v.bar(0xf0ead8 if q % 2 else 0xe2d9c2, u - 1.0 + q * 0.1, u - 0.9 + q * 0.1, 0.66, 1.15 + 0.01 * (q % 2), 0.11, 0.118 + 0.006 * (q % 2))
        v.bar(0xc9a24a, 0.3, 6.5, 3.0, 3.03, 0.3, 0.33)
    else:
        for u in (1.35, 5.45):
            v.q(0x9ad8d4, u - 0.7, u + 0.7, 2.28, 2.4, 0.09)
            for s, r in ((-0.45, 0.17), (0.45, 0.17)):  # Wagenumriss
                v.poly(0x16181b, [(u + s + r * math.cos(k / 10 * TAU), 0.92 + r * math.sin(k / 10 * TAU)) for k in range(10)], 0.095)
            v.poly(0xc9302c if u < 3 else 0x2f80c8, [(u - 0.85, 0.95), (u + 0.85, 0.95), (u + 0.82, 1.2), (u + 0.42, 1.27), (u + 0.12, 1.56), (u - 0.42, 1.56), (u - 0.68, 1.27), (u - 0.85, 1.22)], 0.09)
        v.bar(L, 0.3, 6.5, 3.0, 3.04, 0.3, 0.34)
    return b.t.skins


# ---------------------------------------------------------------- Tankstelle, Gefängnistürme

def _kioskregal(on, rnd):
    """Regal 2,3 m breit, drei Borde: Flaschen, Chipstüten, Dosenstapel und Zeitschriften als Halbrelief."""
    bunt = (0xa8342a, 0xc09a34, 0x2f6a94, 0x3f7a4a, 0xb8642c, 0x5a4a7a, 0xb9b4a6)

    def relief(c, x, y, prof):  # halbe Drehform aus (Radius, Höhe)
        on(c).grid([[(x + r * u, y + h, 0.035 + 0.055 * (1 - u * u)) for u in (-1, -0.4, 0.4, 1)] for r, h in prof], (0, 0, 1))
    for k, y in enumerate((0.04, 0.58, 1.12)):
        F.box(on(0xb9b5aa), -1.18, 1.18, y - 0.035, y, 0.03, 0.1)
        F.box(on(0xc8551a), -1.18, 1.18, y - 0.03, y - 0.005, 0.1, 0.103)
        for j, (a, c) in enumerate(((-1.14, -0.42), (-0.36, 0.36), (0.42, 1.14))):
            art = (k * 2 + j) % 4
            if art == 0:
                for q in range(6):
                    x, f = a + 0.06 + q * 0.12, bunt[(q // 2 + k) % 7]
                    relief(f, x, y, ((0.042, 0), (0.045, 0.2), (0.016, 0.3), (0.016, 0.34)))
                    relief(0xe6e2d6, x, y, ((0.0465, 0.08), (0.0465, 0.15)))
            elif art == 1:
                for q in range(4):
                    x, f = a + 0.09 + q * 0.18, bunt[(q + j) % 7]
                    on(f).grid([[(x - 0.075, y + h, 0.045), (x, y + h, d), (x + 0.075, y + h, 0.045)] for h, d in ((0, 0.05), (0.05, 0.095), (0.2, 0.09), (0.27, 0.05))], (0, 0, 1))
                    on(0xe6e2d6).face([(x - 0.04, y + 0.11, 0.095), (x + 0.04, y + 0.11, 0.095), (x + 0.04, y + 0.17, 0.095), (x - 0.04, y + 0.17, 0.095)], (0, 0, 1))
            elif art == 2:
                for r in range(3):
                    for q in range(6 - r):
                        relief(bunt[(r + k) % 7], a + 0.06 + 0.06 * r + q * 0.12, y + r * 0.125, ((0.05, 0), (0.05, 0.1), (0.04, 0.12)))
            else:
                for q in range(4):
                    x, f = a + 0.09 + q * 0.18, bunt[(q * 3 + k) % 7]
                    F.box(on(f), x - 0.075, x + 0.075, y, y + 0.24, 0.04, 0.055)
                    F.box(on(0xded9cc), x - 0.06, x + 0.06, y + 0.19, y + 0.225, 0.055, 0.057)
                    F.box(on(0xc9a78a), x - 0.035, x + 0.035, y + 0.05, y + 0.15, 0.055, 0.057)


def kioskschrift():
    """Schriftzug am Kiosk, eigenes Modell: Der Kiosk wird auf einer Straßenseite gespiegelt, Schrift darf das nicht."""
    b = Bau()
    schrift(b.on, 'licht#fbf3dc', 'TANKSTELLE', lambda u, y: (u, 3.52 + y, 3.306), (0, 0, 1), 0.36, 0.25)
    return b.t.skins


def tankkiosk():
    """Kiosk 8 × 6 × 4: Glasfront mit Auslage, umlaufende Blende, Kühltruhe, Gasflaschen; Tür bei x = 0."""
    b = Bau()
    on = b.on
    w = b.haus(8, 6)
    rot, orange = 0xc8161d, 0xe07b1a
    for i, v in enumerate(w):
        loch = []
        if i == 0:
            loch = [Loch(1.65, 0.72, 2.5, 1.95, cols=3, rows=(0.78,), rahmen=DARK, b=0.05), Loch(6.35, 0.72, 2.5, 1.95, cols=3, rows=(0.78,), rahmen=DARK, b=0.05), Loch(4, 0.03, 1.5, 2.5, 'glastuer', rahmen=STEEL)]
        elif i == 2:
            loch = [Loch(1.6, 0.05, 1.0, 2.1, 'tuer', rahmen=STEEL, tuer=0x6a7077), Loch(5.4, 2.0, 1.2, 0.7, cols=2, rahmen=DARK)]
        else:
            loch = [Loch(3.0, 1.9, 1.6, 0.8, cols=2, rahmen=DARK)]
        v.flaeche(T, 0, 3.35, loch, t=0.2)
        if i:
            v.bar(lit('klinker', 0x8a5a3a), 0, v.L, 0, 0.7 if i != 2 else 0.02, 0, 0.06, bottom=False)
    v = w[0]
    for a, c in ((0, 3.2), (4.8, 8)):  # Sockel und Bank unter den Scheiben
        v.bar(lit('klinker', 0x8a5a3a), a, c, 0, 0.66, 0, 0.08, bottom=False)
        v.prof(0xd8d8d8, [(0, 0.74), (0.18, 0.72), (0.18, 0.66), (0, 0.64)], a + 0.1, c - 0.1)
    for u in (1.65, 6.35):  # Regale hinter der Scheibe: Getränke, Tüten, Dosen
        r = Teile()
        _kioskregal(r.on, random.Random(u))
        v.teil(r.skins, u, 0.78, o=-0.17)
    b.rund(orange, 8, 6, [(0, 4.04), (0.3, 4.04), (0.3, 3.38), (0, 3.34)])
    b.rund(0xf2f2f2, 8, 6, [(0.3, 4.02), (0.33, 4.01), (0.33, 3.97), (0.3, 3.96)])
    b.rund('licht', 8, 6, [(0.3, 3.45), (0.33, 3.44), (0.33, 3.4), (0.3, 3.39)])
    b.flachdach(8, 6, 3.95, attika=0.12)
    b.klima(-1.8, -0.8, 3.98, 1.5, 1.0, 0.8)
    b.rohr(2.2, -1.4, 3.95, 0.8, 0.1)
    b.fallrohr(w[1], 5.6, 3.3)
    for x in (-0.9, 0.9):
        b.quader(L, x - 0.06, x + 0.06, 2.62, 2.8, 3.0, 3.1)
    x, z = -3.0, 3.7  # Eistruhe mit Schiebedeckeln
    b.quader(0xf2f2f2, x - 0.7, x + 0.7, 0.08, 0.8, z - 0.33, z + 0.33)
    b.quader(DARK, x - 0.66, x + 0.66, 0, 0.08, z - 0.3, z + 0.3)
    on(G).face([(x - 0.64, 0.82, z + 0.27), (x + 0.64, 0.82, z + 0.27), (x + 0.64, 0.9, z - 0.27), (x - 0.64, 0.9, z - 0.27)], (0, 1, 0.1))
    b.quader(STEEL, x - 0.7, x - 0.64, 0.8, 0.92, z - 0.33, z + 0.33), b.quader(STEEL, x + 0.64, x + 0.7, 0.8, 0.92, z - 0.33, z + 0.33), b.quader(STEEL, x - 0.03, x + 0.03, 0.82, 0.93, z - 0.33, z + 0.33)
    on(0x2f80e0).face([(x - 0.6, 0.3, z + 0.335), (x + 0.6, 0.3, z + 0.335), (x + 0.6, 0.68, z + 0.335), (x - 0.6, 0.68, z + 0.335)], (0, 0, 1))
    on(0xf6d6dc).face([(x + 0.14 * math.cos(k / 12 * TAU), 0.5 + 0.14 * math.sin(k / 12 * TAU), z + 0.34) for k in range(12)], (0, 0, 1))
    x = 3.1  # Käfig mit Gasflaschen
    for dx in (-0.5, 0.5):
        for dz in (-0.35, 0.35):
            on(STEEL).tube([(x + dx, 0, z + dz), (x + dx, 1.42, z + dz)], 0.022, seg=5)
    for y in (0.05, 0.75, 1.4):
        on(STEEL).tube([(x - 0.5, y, z + 0.35), (x + 0.5, y, z + 0.35), (x + 0.5, y, z - 0.35), (x - 0.5, y, z - 0.35), (x - 0.5, y, z + 0.35)], 0.014, seg=4, caps=False)
    for k in range(1, 8):
        on(STEEL).tube([(x - 0.5 + k * 0.125, 0.05, z + 0.35), (x - 0.5 + k * 0.125, 1.4, z + 0.35)], 0.006, seg=3, caps=False)
    b.quader(STEEL, x - 0.52, x + 0.52, 1.42, 1.46, z - 0.37, z + 0.37)
    for dx, c in ((-0.25, 0xc8281c), (0.25, 0x2f80e0)):
        b.dreh(c, x + dx, z, [(0.15, 0.06), (0.17, 0.12), (0.17, 0.78), (0.12, 0.92), (0.05, 0.96), (0.05, 1.04)], 11)
        b.dreh(STEEL, x + dx, z, [(0.1, 0.98), (0.1, 1.1)], 9, False)
    return b.t.skins


def tankdach():
    """Zapfdach 14 × 9,5 auf 4,6 m mit zwei Inseln: Blende mit Streifen, Leuchtenfelder, Säulen mit Schläuchen. Die Stützen setzt das Spiel."""
    b = Bau()
    on = b.on
    W, D, y = 13.6, 9.1, 4.45
    b.rund(0xe07b1a, W, D, [(0, 5.12), (0.24, 5.12), (0.3, 5.06), (0.3, 4.62), (0.2, 4.5), (0, y)])
    b.rund(0xc8161d, W, D, [(0.302, 4.98), (0.315, 4.97), (0.315, 4.84), (0.302, 4.83)])
    b.rund(0xf2f2f2, W, D, [(0.302, 4.8), (0.315, 4.79), (0.315, 4.7), (0.302, 4.69)])
    on(0x7a7e82).face([(-W / 2, 5.1, -D / 2), (W / 2, 5.1, -D / 2), (W / 2, 5.1, D / 2), (-W / 2, 5.1, D / 2)], (0, 1, 0))
    n = 12
    for k in range(n):  # Deckenpaneele
        a, c = -W / 2 + W * k / n, -W / 2 + W * (k + 1) / n
        on(0xe4e6e6 if k % 2 else 0xd8dbdc).face([(a, y, -D / 2), (c, y, -D / 2), (c, y, D / 2), (a, y, D / 2)], (0, -1, 0))
    for x in (-4.5, 0, 4.5):
        for z in (-2.6, 2.6):
            b.quader(STEEL, x - 1.18, x + 1.18, y - 0.05, y, z - 0.52, z + 0.52, True)
            on(L).face([(x - 1.1, y - 0.055, z - 0.44), (x + 1.1, y - 0.055, z - 0.44), (x + 1.1, y - 0.055, z + 0.44), (x - 1.1, y - 0.055, z + 0.44)], (0, -1, 0))
    b.rohr(5, -3, 5.1, 0.5, 0.07)
    for px in (-3, 3):
        b.quader(0xbdb8ae, px - 0.75, px + 0.75, 0, 0.15, -3.2, 3.2)
        b.rund(0xe0b22a, 1.5, 6.4, [(0, 0.155), (0.03, 0.15), (0.03, 0.0)], px, 0)
        for s in (-1, 1):
            b.dreh(0xf2c200, px, s * 3.0, [(0.13, 0.15), (0.13, 0.18), (0.1, 0.2), (0.1, 1.05), (0.07, 1.12), (0.02, 1.14)], 11, False)
            for q in (0.45, 0.8):
                b.dreh(0x1e2226, px, s * 3.0, [(0.101, q), (0.104, q + 0.01), (0.104, q + 0.13), (0.101, q + 0.14)], 11, False)
        _koerper(b, 0x3b4046, px, 0, 0.24, 0.24, 0.06, [(0.15, 0), (0.92, 0), (0.95, 0.02), (1.02, 0.02), (1.06, -0.04)])  # Abfalleimer mit Tuchspender
        for s in (-1, 1):
            on(0x101214).face([(px + s * 0.243, 0.74, -0.15), (px + s * 0.243, 0.74, 0.15), (px + s * 0.243, 0.88, 0.15), (px + s * 0.243, 0.88, -0.15)], (s, 0, 0))
            on(0x3a78b4).face([(px + s * 0.243, 0.4, -0.13), (px + s * 0.243, 0.4, 0.13), (px + s * 0.243, 0.62, 0.13), (px + s * 0.243, 0.62, -0.13)], (s, 0, 0))
        b.dreh(0x3a78b4, px, 0.52, [(0.1, 0.15), (0.12, 0.4), (0.13, 0.41)], 9, False)  # Eimer mit Scheibenwischer
        b.on(0x2f3a44).face([(px + 0.115 * math.cos(k / 9 * TAU), 0.36, 0.52 + 0.115 * math.sin(k / 9 * TAU)) for k in range(9)], (0, 1, 0))
        on(0x2a2a2a).tube([(px, 0.3, 0.5), (px + 0.06, 1.0, 0.62)], 0.012, seg=4)
        b.quader(0x15171a, px - 0.06, px + 0.18, 0.98, 1.02, 0.59, 0.65)
    return b.t.skins


def _koerper(b, mat, x, z, hx, hz, r, ys, deckel=True):
    """Gerundeter Kasten: ys = (y, Zugabe) von unten nach oben."""
    ecke = [(sx * (hx - r) + r * math.cos(w), sz * (hz - r) + r * math.sin(w)) for sx, sz, w0 in ((1, 1, 0), (-1, 1, TAU / 4), (-1, -1, TAU / 2), (1, -1, TAU * 3 / 4)) for w in (w0 + k * TAU / 12 for k in range(4))]
    ecke.append(ecke[0])
    b.on(mat).grid([[(x + cx * (1 + o / hx), y, z + cz * (1 + o / hz)) for cx, cz in ecke] for y, o in ys], lambda p: ((p[0] - x) / hx ** 3 * abs(p[0] - x), 1e-4, (p[2] - z) / hz ** 3 * abs(p[2] - z)))
    if deckel:
        y, o = ys[-1]
        b.on(mat).face([(x + cx * (1 + o / hx), y, z + cz * (1 + o / hz)) for cx, cz in ecke[:-1]], (0, 1, 0))


SORTEN = ((0x2f8a4a, 'SUPER'), (0x3a78b4, 'E10'), (0x1c1e21, 'DIESEL'))


def zapfsaeule(nr):
    """Zapfsäule 0,6 × 1,3 × 2,1: Edelstahlfuß, gerundeter Korpus mit Wartungsklappe, Preisanzeige, Kartenleser, je Seite drei Zapfpistolen im Halter, Schläuche am Mast."""
    b = Bau()
    on, x, y, z = b.on, 0, 0, 0
    grau, hell, marke = 0x30353b, 0xd6d9db, 0xc8551a
    _koerper(b, 0x1b1e22, x, z, 0.33, 0.67, 0.05, [(y, 0), (y + 0.09, 0), (y + 0.1, -0.02)])
    _koerper(b, hell, x, z, 0.29, 0.63, 0.08, [(y + 0.1, 0), (y + 0.86, 0)], False)
    _koerper(b, grau, x, z, 0.29, 0.63, 0.08, [(y + 0.86, 0.0), (y + 0.87, 0.012), (y + 1.58, 0.012), (y + 1.62, -0.01)])
    for s in (-1, 1):  # Schlauchmasten an den Enden, darüber der Leuchtkopf
        b.quader(STEEL, x - 0.09, x + 0.09, y + 0.86, y + 1.98, z + s * 0.6 - 0.035, z + s * 0.6 + 0.035)
    _koerper(b, marke, x, z, 0.24, 0.7, 0.06, [(y + 1.72, -0.02), (y + 1.74, 0), (y + 1.95, 0), (y + 1.98, -0.03)])
    b.on(0x24282c).face([(x - 0.2, y + 1.72, z - 0.66), (x + 0.2, y + 1.72, z - 0.66), (x + 0.2, y + 1.72, z + 0.66), (x - 0.2, y + 1.72, z + 0.66)], (0, -1, 0))
    for s in (-1, 1):
        n = (s, 0, 0)

        def P(u, yy, o=0.0):  # u nach rechts, von dieser Seite aus gesehen
            return (x + s * (0.302 + o), y + yy, z - s * u)

        def platte(mat, u0, u1, y0, y1, o):
            on(mat).face([P(u0, y0, o), P(u1, y0, o), P(u1, y1, o), P(u0, y1, o)], n)

        def kasten(mat, u0, u1, y0, y1, o0, o1):
            platte(mat, u0, u1, y0, y1, o1)
            for p, q, nn in (((u0, y0), (u0, y1), (0, 0, s)), ((u1, y0), (u1, y1), (0, 0, -s)), ((u0, y1), (u1, y1), (0, 1, 0)), ((u0, y0), (u1, y0), (0, -1, 0))):
                on(mat).face([P(*p, o0), P(*q, o0), P(*q, o1), P(*p, o1)], nn)
        # Leuchtkopf mit Schriftzug und Nummer
        platte('licht#e8e2d0', -0.62, 0.62, 1.775, 1.92, -0.058)
        schrift(on, marke, 'TANKEN', lambda u, v: P(u - 0.13, 1.805 + v, -0.054), n, 0.085)
        schrift(on, 0x202428, str(nr), lambda u, v: P(u + 0.5, 1.8 + v, -0.054), n, 0.1)
        # Anzeige: Betrag, Liter, Preis je Sorte
        kasten(0x15181b, -0.54, 0.12, 1.14, 1.56, 0.0, 0.03)
        platte('licht#1f3a30', -0.5, 0.08, 1.35, 1.53, 0.032)
        schrift(on, 'licht#c8f0c0', '52.30', lambda u, v: P(u - 0.13, 1.45 + v, 0.034), n, 0.06, 0.15)
        schrift(on, 'licht#c8f0c0', '29.22', lambda u, v: P(u - 0.13, 1.365 + v, 0.034), n, 0.045, 0.15)
        for k, (c, name) in enumerate(SORTEN):
            u = -0.49 + k * 0.2
            platte(c if c != 0x1c1e21 else 0x3a3d40, u, u + 0.17, 1.17, 1.31, 0.033)
            schrift(on, WHITE, name, lambda a, v: P(a + u + 0.085, 1.27 + v, 0.035), n, 0.024 if len(name) > 5 else 0.028, 0.16)
            schrift(on, 'licht#f4d9a0', ('1.79', '1.73', '1.69')[k], lambda a, v: P(a + u + 0.085, 1.195 + v, 0.035), n, 0.04, 0.16)
        # Kartenleser mit Tastenfeld und Belegschlitz
        kasten(0x8b9298, 0.2, 0.54, 1.02, 1.56, 0.0, 0.035)
        platte('licht#27506a', 0.24, 0.5, 1.4, 1.53, 0.037)
        for q in range(12):
            u, v = 0.27 + (q % 3) * 0.055, 1.32 - (q // 3) * 0.05
            platte(0x2b2f33, u, u + 0.042, v, v + 0.036, 0.04)
        platte(0x14161a, 0.45, 0.51, 1.14, 1.34, 0.038), platte(0x14161a, 0.26, 0.48, 1.06, 1.085, 0.038)
        # Wartungsklappe mit Lüftungsschlitzen, Schloss, Markenstreifen
        platte(marke, -0.55, 0.55, 0.8, 0.84, 0.002)
        for u0, u1, v0, v1 in ((-0.52, 0.52, 0.14, 0.15), (-0.52, 0.52, 0.5, 0.51), (-0.52, -0.51, 0.14, 0.51), (0.51, 0.52, 0.14, 0.51)):
            platte(0x7d8388, u0, u1, v0, v1, 0.002)
        for q in range(5):
            platte(0x5f656a, 0.1, 0.42, 0.2 + q * 0.045, 0.218 + q * 0.045, 0.003)
        platte(0x2b2f33, -0.46, -0.42, 0.31, 0.35, 0.004)
        platte(0xe0b22a, -0.35, -0.2, 0.26, 0.4, 0.004)
        on(0x1a1a1a).face([P(-0.33, 0.28, 0.006), P(-0.22, 0.28, 0.006), P(-0.275, 0.38, 0.006)], n)
        # Zapfpistolen: Halter, Tülle, Griff mit Bügel, Schlauch über den Mast
        for k, (c, _) in enumerate(SORTEN):
            u = -0.4 + k * 0.4 if k else -0.4
            kasten(0x1f2327, u - 0.075, u + 0.075, 0.6, 1.0, 0.0, 0.05)
            platte(c if c != 0x1c1e21 else 0x44484c, u - 0.06, u + 0.06, 0.93, 0.985, 0.052)
            on(STEEL).tube([P(u, 0.86, 0.05), P(u, 0.9, 0.09), P(u, 0.87, 0.135)], 0.014, seg=5)
            on(c).tube([P(u, 0.88, 0.12), P(u, 0.8, 0.165), P(u, 0.66, 0.16)], 0.03, seg=6)
            on(0x26292d).tube([P(u, 0.8, 0.17), P(u, 0.76, 0.225), P(u, 0.66, 0.215), P(u, 0.62, 0.17)], 0.009, seg=3, caps=False)
            m = 0.6 if u > 0.1 else -0.6
            on(0x15171a).tube([P(u, 0.66, 0.16), P(u, 0.4, 0.17), P(u + (m - u) * 0.25, 0.22, 0.17), P(u + (m - u) * 0.6, 0.3, 0.13), P(u + (m - u) * 0.88, 0.75, 0.07), P(m * 0.97 - math.copysign(0.03 * k, m), 1.72, -0.02)], 0.016, seg=5, caps=False)
    return b.t.skins


def tankstuetze():
    """Dachstütze 0,36 m dick, 4,46 m hoch: Stahlhülse mit Schattenfugen, Anprallring, Fallrohr, Feuerlöscher und Hinweis."""
    b = Bau()
    on = b.on
    _koerper(b, 0x9da3a8, 0, 0, 0.27, 0.27, 0.06, [(0, 0), (0.12, 0), (0.13, -0.05)])
    _koerper(b, 0xc8551a, 0, 0, 0.18, 0.18, 0.05, [(0.13, 0), (1.02, 0)], False)
    _koerper(b, 0xe2e4e4, 0, 0, 0.18, 0.18, 0.05, [(1.02, 0.0), (1.03, -0.012), (1.06, -0.012), (1.07, 0), (2.72, 0), (2.73, -0.012), (2.76, -0.012), (2.77, 0), (4.3, 0), (4.34, 0.05), (4.46, 0.05)], False)
    for y in (0.55, 0.75):
        _koerper(b, 0xf0efe9, 0, 0, 0.183, 0.183, 0.05, [(y, 0), (y + 0.1, 0)], False)
    on(ZINC).tube([(-0.21, 4.4, 0.0), (-0.21, 0.28, 0.0), (-0.27, 0.16, 0.0)], 0.035, seg=7)
    for y in (0.6, 2.2, 3.8):
        b.quader(STEEL, -0.25, -0.17, y, y + 0.03, -0.045, 0.045)
    b.quader(0x23272b, -0.1, 0.1, 1.2, 1.24, 0.18, 0.3)  # Feuerlöscher auf der Konsole
    b.dreh(0xb8201c, 0, 0.245, [(0.055, 1.24), (0.065, 1.26), (0.065, 1.6), (0.03, 1.67), (0.02, 1.7)], 10)
    on(0x1a1c1f).tube([(0.0, 1.7, 0.245), (0.06, 1.72, 0.25), (0.085, 1.6, 0.27), (0.075, 1.36, 0.28)], 0.011, seg=4)
    on(0xe9e4d2).face([(-0.045, 1.36, 0.3115), (0.045, 1.36, 0.3115), (0.045, 1.5, 0.3115), (-0.045, 1.5, 0.3115)], (0, 0, 1))
    on(0xb8201c).face([(-0.12, 1.9, 0.183), (0.12, 1.9, 0.183), (0.12, 2.14, 0.183), (-0.12, 2.14, 0.183)], (0, 0, 1))
    on(WHITE).face([(-0.04, 1.93, 0.186), (0.04, 1.93, 0.186), (0.04, 2.06, 0.186), (-0.04, 2.06, 0.186)], (0, 0, 1))
    return b.t.skins


def preistafel():
    """Preismast 2,5 × 7,2: zwei Stahlstützen im Pflanztrog, Markenkopf, vier Preiszeilen mit Leuchtziffern, beidseitig."""
    b = Bau()
    on = b.on
    b.quader(0xa7a49c, -1.35, 1.35, 0, 0.36, -0.42, 0.42)
    b.quader(0x4a3a2a, -1.25, 1.25, 0.36, 0.37, -0.32, 0.32)
    F.leaves(on, -1.15, 1.15, 0.42, 0.0, 60, random.Random(7), 0.17)
    for s in (-1, 1):
        b.quader(STEEL, s * 0.95 - 0.08, s * 0.95 + 0.08, 0.36, 7.0, -0.1, 0.1)
    _koerper(b, 0x2a2f35, 0, 0, 1.25, 0.19, 0.06, [(1.9, 0), (5.72, 0)])
    b.on(0x1c2024).face([(-1.2, 1.9, -0.17), (1.2, 1.9, -0.17), (1.2, 1.9, 0.17), (-1.2, 1.9, 0.17)], (0, -1, 0))
    _koerper(b, 0xc8551a, 0, 0, 1.33, 0.23, 0.07, [(5.72, 0), (7.12, 0), (7.2, -0.05)])
    for s in (-1, 1):
        n = (0, 0, s)

        def P(u, v, o=0.0):
            return (s * u, v, s * (0.192 + o))

        def feld(mat, u0, u1, v0, v1, o):
            on(mat).face([P(u0, v0, o), P(u1, v0, o), P(u1, v1, o), P(u0, v1, o)], n)
        feld('licht#f1ead8', -1.2, 1.2, 5.86, 7.0, 0.04)
        schrift(on, 0xc8551a, 'TANKEN', lambda u, v: P(u, 6.02 + v, 0.044), n, 0.42)
        on(0xc8551a).face([P(0.0 + 0.0, 6.92, 0.044), P(-0.16, 6.68, 0.044), P(-0.12, 6.56, 0.044), P(0.0, 6.52, 0.044), P(0.12, 6.56, 0.044), P(0.16, 6.68, 0.044)], n)
        for k, (c, name, preis) in enumerate(((0x2f8a4a, 'SUPER', '1.79'), (0x3a78b4, 'E10', '1.73'), (0x3f4347, 'DIESEL', '1.69'), (0xc09428, 'LPG', '0.89'))):
            y = 4.86 - k * 0.92
            feld(c, -1.14, 1.14, y, y + 0.76, 0.004)
            schrift(on, WHITE, name, lambda u, v: P(u - 0.62, y + 0.28 + v, 0.008), n, 0.2)
            feld(0x0f1113, 0.0, 1.06, y + 0.08, y + 0.68, 0.008)
            schrift(on, 'licht#ffd9a0', preis, lambda u, v: P(u + 0.46, y + 0.19 + v, 0.012), n, 0.38, 0.13)
            schrift(on, 'licht#ffd9a0', '9', lambda u, v: P(u + 0.96, y + 0.41 + v, 0.012), n, 0.16, 0.14)
    return b.t.skins


def luftstation():
    """Luft und Wasser: Säule mit Druckanzeige, aufgerolltem Schlauch, Wasserkanne und Abfallfach."""
    b = Bau()
    on = b.on
    b.quader(0xa7a49c, -0.5, 0.5, 0, 0.1, -0.36, 0.36)
    _koerper(b, 0x2f5f9a, 0, 0, 0.26, 0.2, 0.06, [(0.1, 0), (1.5, 0), (1.54, -0.03)])
    b.dreh(0xe9e9e4, 0, 0, [(0.03, 1.54), (0.03, 1.62)], 8)
    for s in (-1, 1):
        n = (0, 0, s)

        def P(u, v, o=0.0):
            return (s * u, v, s * (0.202 + o))
        on(0xe9e9e4).face([P(0.17 * math.cos(k / 18 * TAU), 1.25 + 0.17 * math.sin(k / 18 * TAU), 0.004) for k in range(18)], n)
        for k in range(9):
            a = (225 - k * 33.75) / 360 * TAU
            on(0x202428).face([P(0.13 * math.cos(a) - 0.006 * math.sin(a), 1.25 + 0.13 * math.sin(a) + 0.006 * math.cos(a), 0.006), P(0.13 * math.cos(a) + 0.006 * math.sin(a), 1.25 + 0.13 * math.sin(a) - 0.006 * math.cos(a), 0.006), P(0.155 * math.cos(a) + 0.006 * math.sin(a), 1.25 + 0.155 * math.sin(a) - 0.006 * math.cos(a), 0.006), P(0.155 * math.cos(a) - 0.006 * math.sin(a), 1.25 + 0.155 * math.sin(a) + 0.006 * math.cos(a), 0.006)], n)
        on(0xb8201c).face([P(-0.012, 1.24, 0.008), P(0.012, 1.26, 0.008), P(0.1, 1.33, 0.008)], n)
        schrift(on, WHITE, 'LUFT', lambda u, v: P(u, 0.9 + v, 0.004), n, 0.1)
    ring = [(0.2 + 0.012 * (k // 14), k / 14 * TAU) for k in range(44)]
    on(0x17191c).tube([(0.3, 0.62 + r * math.sin(a), r * math.cos(a) * 0.75) for r, a in ring], 0.016, seg=4)
    b.quader(STEEL, 0.255, 0.32, 0.8, 0.84, -0.05, 0.05)
    b.dreh(0x3f8f5a, -0.38, 0.05, [(0.1, 0.1), (0.11, 0.12), (0.11, 0.3), (0.06, 0.36)], 10)
    on(0x3f8f5a).tube([(-0.38, 0.2, 0.15), (-0.38, 0.38, 0.32)], 0.016, seg=5)
    on(0x3f8f5a).tube([(-0.38, 0.34, -0.03), (-0.38, 0.45, 0.0), (-0.38, 0.45, 0.09), (-0.38, 0.35, 0.12)], 0.011, seg=4, caps=False)
    return b.t.skins


def dachfahne():
    """Fahne des eigenen Zuhauses: Mast 9 m mit Seil und Kugel, grünes Tuch in Falten mit weißem Haus, unten verspannt."""
    b = Bau()
    on = b.on
    b.dreh(ZINC, 0, 0, [(0.16, -1.2), (0.16, 0.25), (0.07, 0.3), (0.045, 9.0), (0.09, 9.03), (0.11, 9.12), (0.07, 9.21), (0.01, 9.24)], 9, False)
    for k in range(3):
        a = k / 3 * TAU + 0.4
        on(STEEL).tube([(0, 2.6, 0), (1.3 * math.cos(a), -0.1, 1.3 * math.sin(a))], 0.012, seg=3, caps=False)
    on(0xd8d8d0).tube([(0.09, 0.9, 0), (0.08, 8.95, 0)], 0.008, seg=3, caps=False)
    N, W, H, y0 = 16, 3.6, 2.2, 6.7

    def tuch(u, v, e):
        s, c = u / W, 0.34 * u / W
        return (0.07 + u * 0.965, y0 + v - 0.18 * s * s, c * math.sin(u * 2.3 + v * 0.35) + 0.012 * e)
    for e in (-1, 1):
        on(0x2f9e62).grid([[tuch(W * k / N, H * q / 4, e * 0.4) for k in range(N + 1)] for q in range(5)], (0, 0, e))
        for form in ([(1.05, 0.45), (1.55, 0.45), (1.55, 1.15), (1.05, 1.15)], [(1.95, 0.45), (2.45, 0.45), (2.45, 1.15), (1.95, 1.15)], [(1.55, 0.9), (1.95, 0.9), (1.95, 1.15), (1.55, 1.15)], [(0.85, 1.15), (1.75, 1.15), (1.75, 1.8)], [(1.75, 1.15), (2.65, 1.15), (1.75, 1.8)]):
            on(0xf2f1ea).face([tuch(u, v, e) for u, v in form], (0, 0, e))
        for v in (0.06, H - 0.06):
            on(0x237a4b).grid([[tuch(W * k / N, v + d, e * 0.8) for k in range(N + 1)] for d in (-0.05, 0.05)], (0, 0, e))
    return b.t.skins


def wachturm():
    """Wachturm 3,4 × 3,4, Schaft bis 11 m, Kanzel mit Rundumblick, Umgang, Leiter an der Hofseite (+x), Suchscheinwerfer."""
    b = Bau()
    on = b.on
    bet, dunkel = lit('stein', 0x7c8086), lit('stein', 0x666a70)
    w = b.haus(3.5, 3.5)
    for i, v in enumerate(w):
        loch = [Loch(1.75, y, 0.4, 1.1, cols=1, rahmen=DARK, b=0.03) for y in (4.6, 8.4)] if i != 1 else [Loch(0.7, 0.05, 0.9, 2.1, 'tuer', rahmen=DARK, tuer=0x3f474f)]
        v.flaeche(bet, 0, 10.6, loch, t=0.2)
    b.rund(dunkel, 3.5, 3.5, [(0, 0.6), (0.14, 0.52), (0.14, 0), (0, 0)])
    for y in (3.5, 7.5):
        b.rund(dunkel, 3.5, 3.5, [(0, y + 0.2), (0.08, y + 0.16), (0.08, y + 0.02), (0, y - 0.02)])
    b.rund(bet, 3.5, 3.5, [(0.62, 11.0), (0.62, 10.86), (0, 10.3)])  # auskragende Konsole
    b.rund(0x4a4f55, 3.5, 3.5, [(0, 11.0), (0.62, 11.0)])
    for s in (-1, 1):  # Geländer am Umgang
        for y in (11.4, 11.75, 12.05):
            on(STEEL).tube([(-2.3, y, s * 2.3), (2.3, y, s * 2.3)], 0.025, seg=4)
            on(STEEL).tube([(s * 2.3, y, -2.3), (s * 2.3, y, 2.3)], 0.025, seg=4)
        for k in range(5):
            q = -2.3 + 1.15 * k
            on(STEEL).tube([(q, 11.0, s * 2.3), (q, 12.05, s * 2.3)], 0.022, seg=4)
            on(STEEL).tube([(s * 2.3, 11.0, q), (s * 2.3, 12.05, q)], 0.022, seg=4)
    k = b.haus(3.2, 3.2)
    for v in k:
        v.flaeche(0x3f474f, 11.0, 13.3, [Loch(1.6, 11.85, 2.8, 1.25, cols=3, rahmen=IRON, b=0.05)], t=0.14)
    b.rund(0x33383e, 3.2, 3.2, [(0, 13.75), (0.85, 13.52), (0.85, 13.36), (0, 13.3)])
    b.pyramide(0x33383e, 0, 0, 13.74, 1.62 * math.sqrt(2) / math.sqrt(2) * 1.41, 0.35, r1=0.4)
    on(STEEL).tube([(0, 14.0, 0), (0, 15.45, 0)], 0.03, seg=5)
    on(STEEL).tube([(-0.35, 14.9, 0), (0.35, 14.9, 0)], 0.014, seg=4)
    for s in (-1, 1):  # Suchscheinwerfer auf dem Dach
        x, z, y = 1.3, s * 1.3, 13.98
        on(IRON).tube([(x, 13.5, z), (x, y - 0.1, z)], 0.05, seg=6)
        ring = [(math.cos(q / 12 * TAU), math.sin(q / 12 * TAU)) for q in range(13)]
        on(DARK).grid([[(x + o, y + c * r - o * 0.35, z + e * r) for c, e in ring] for o, r in ((-0.28, 0.1), (-0.12, 0.24), (0.22, 0.27))], lambda p: (0, p[1] - y, p[2] - z))
        on(L).face([(x + 0.2, y + c * 0.25 - 0.07, z + e * 0.25) for c, e in ring[:-1]], (1, -0.3, 0))
        on(DARK).face([(x - 0.28, y + c * 0.1 + 0.1, z + e * 0.1) for c, e in ring[:-1]], (-1, 0, 0))
    for s in (-0.24, 0.24):  # Steigleiter mit Rückenschutz
        on(STEEL).tube([(1.93, 0.3, 0.75 + s), (1.93, 11.0, 0.75 + s)], 0.025, seg=4)
    for q in range(35):
        on(STEEL).tube([(1.93, 0.5 + q * 0.3, 0.51), (1.93, 0.5 + q * 0.3, 0.99)], 0.013, seg=3, caps=False)
    for q in range(9):
        y = 2.6 + q * 0.9
        on(STEEL).tube([(1.93, y, 0.45), (2.3, y, 0.42), (2.5, y, 0.75), (2.3, y, 1.08), (1.93, y, 1.05)], 0.013, seg=3, caps=False)
    for zz in (0.45, 1.05):
        on(STEEL).tube([(2.3, 2.6, zz), (2.3, 9.8, zz)], 0.012, seg=3, caps=False)
    return b.t.skins


def pfoertner():
    """Pförtnerhaus 2,8 × 2,8 × 3,1 mit Schiebefenster nach +x."""
    b = Bau()
    w = b.haus(2.8, 2.8)
    for i, v in enumerate(w):
        loch = [Loch(1.4, 1.0, 2.1, 1.35, cols=2, rahmen=DARK, b=0.05)] if i in (0, 1) else [Loch(1.4, 0.04, 0.95, 2.15, 'tuer', rahmen=DARK, tuer=0x3f474f)] if i == 2 else [Loch(1.4, 1.5, 0.9, 0.8, cols=1, rahmen=DARK)]
        v.flaeche(lit('klinker', 0x8a6a58), 0, 3.1, loch, t=0.16)
        if i == 1:
            v.bar(STEEL, 0.4, 2.4, 0.9, 0.96, 0, 0.3)
    b.rund(0x7e8288, 2.8, 2.8, [(0, 0.3), (0.06, 0.28), (0.06, 0), (0, 0)])
    b.rund(0x3a3e44, 2.8, 2.8, [(0, 3.42), (0.42, 3.42), (0.42, 3.16), (0, 3.06)])
    b.flachdach(2.8, 2.8, 3.38, attika=0.04)
    b.quader(L, 1.42, 1.5, 2.6, 2.72, -0.5, 0.5)
    b.on(IRON).tube([(-0.8, 3.4, -0.8), (-0.8, 4.6, -0.8)], 0.018, seg=4)
    return b.t.skins


# ---------------------------------------------------------------- Ausstattung vor den Läden

def _tafel(b, x, z, farbe, zeilen, dreh=0.0):
    """Klappaufsteller, 0,66 × 1,05, zur Straße geneigt, beidseitig beschriftet."""
    for s in (-1, 1):
        def P(u, y, o=0.0):
            t = 0.24 * (1 - y / 1.05) + 0.012 + o
            return (x + u, y, z + s * t)
        n = (0, 0.23, s)
        b.on(0x3a2c20).face([P(-0.33, 0.06), P(0.33, 0.06), P(0.33, 1.05), P(-0.33, 1.05)], n)
        b.on(farbe).face([P(-0.28, 0.14, 0.008), P(0.28, 0.14, 0.008), P(0.28, 1.0, 0.008), P(-0.28, 1.0, 0.008)], n)
        for y0, y1, br, c in zeilen:
            b.on(c).face([P(-br, y0, 0.014), P(br, y0, 0.014), P(br, y1, 0.014), P(-br, y1, 0.014)], n)
        for u in (-0.31, 0.31):
            b.on(0x3a2c20).tube([P(u, 0.0), P(u, 1.07)], 0.02, seg=4)


def _tonne(b, x, z, farbe):
    """Abfallbehälter mit Haube und Einwurf."""
    b.dreh(farbe, x, z, [(0.19, 0.0), (0.21, 0.04), (0.225, 0.7), (0.24, 0.72), (0.24, 0.78)], 12, False)
    b.dreh(DARK, x, z, [(0.25, 0.78), (0.24, 0.86), (0.14, 0.96), (0.02, 0.99)], 12, False)
    for y in (0.2, 0.5):
        b.dreh(DARK, x, z, [(0.222, y), (0.232, y + 0.01), (0.232, y + 0.05), (0.224, y + 0.06)], 12, False)
    b.on(0x111214).face([(x - 0.1, 0.8, z + 0.248), (x + 0.1, 0.8, z + 0.248), (x + 0.08, 0.87, z + 0.24), (x - 0.08, 0.87, z + 0.24)], (0, 0, 1))


def _nase(b, farbe, bild):
    """Nasenschild an schmiedeeisernem Ausleger, quer zur Wand bei x = -2,9."""
    x = -2.9
    b.on(IRON).tube([(x, 3.62, 0), (x, 3.62, 1.55)], 0.022, seg=5)
    b.on(IRON).tube([(x, 3.95, 0), (x, 3.9, 0.35), (x, 3.66, 0.8)], 0.014, seg=4, caps=False)
    b.quader(IRON, x - 0.06, x + 0.06, 3.5, 4.02, 0, 0.03)
    for z in (0.9, 1.4):
        b.on(IRON).tube([(x, 3.6, z), (x, 3.5, z)], 0.012, seg=4, caps=False)
    c, r = (3.05, 1.15), 0.45
    for s, k in ((1, 1.0), (1, 0.9), (-1, 1.0), (-1, 0.9)):
        b.on(DARK if k == 1.0 else farbe).face([(x + s * (0.05 if k == 1.0 else 0.056), c[0] + r * k * math.sin(q / 18 * TAU), c[1] + r * k * math.cos(q / 18 * TAU)) for q in range(18)], (s, 0, 0))
    b.on(DARK).grid([[(x + e, c[0] + r * math.sin(q / 18 * TAU), c[1] + r * math.cos(q / 18 * TAU)) for q in range(19)] for e in (-0.05, 0.05)], lambda p: (0, p[1] - c[0], p[2] - c[1]))
    for s in (-1, 1):
        for farb, pts in bild:
            b.on(farb).face([(x + s * 0.064, c[0] + y, c[1] - s * u) for u, y in pts], (s, 0, 0))


def _kreis(u, y, r, n=12):
    return [(u + r * math.cos(k / n * TAU), y + r * math.sin(k / n * TAU)) for k in range(n)]


def _vordach(b, x0, x1, y, tief, farbe, volant=None, stuetzen=True):
    """Markise mit Fall, Volant in Zacken und Gelenkarmen; farbe = eine oder zwei Farben im Wechsel."""
    f = farbe if isinstance(farbe, tuple) else (farbe, farbe)
    n = max(4, round((x1 - x0) / 0.3))
    for k in range(n):
        a, c, m = x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n, f[k % 2]
        s = b.on(m)
        s.face([(a, y + 0.42, 0.02), (c, y + 0.42, 0.02), (c, y, tief), (a, y, tief)], (0, 1, 0.4))
        s.face([(a, y + 0.4, 0.02), (c, y + 0.4, 0.02), (c, y - 0.02, tief - 0.02), (a, y - 0.02, tief - 0.02)], (0, -1, -0.4))
        s.face([(a, y, tief), (c, y, tief), (c, y - 0.17, tief), ((a + c) / 2, y - 0.23, tief), (a, y - 0.17, tief)], (0, 0, 1))
    for x in (x0, x1):
        b.on(f[0]).face([(x, y + 0.42, 0.02), (x, y, tief), (x, y - 0.12, tief), (x, y + 0.28, 0.02)], (-1 if x == x0 else 1, 0, 0))
    b.on(STEEL).tube([(x0, y + 0.44, 0.06), (x1, y + 0.44, 0.06)], 0.05, seg=6)
    b.on(STEEL).tube([(x0, y - 0.01, tief - 0.01), (x1, y - 0.01, tief - 0.01)], 0.022, seg=5)
    if stuetzen:
        for x in (x0 + 0.25, x1 - 0.25):
            b.on(STEEL).tube([(x, y + 0.3, 0.05), (x, y + 0.08, tief * 0.5), (x, y - 0.02, tief - 0.05)], 0.016, seg=4, caps=False)


def _reifen(b, x, y, z, r=0.36, h=0.22):
    """Liegender Reifen mit Flanken und Loch."""
    b.dreh(0x1b1b1d, x, z, [(r * 0.58, y + h * 0.2), (r * 0.62, y), (r * 0.92, y), (r, y + h * 0.22), (r, y + h * 0.78), (r * 0.92, y + h), (r * 0.62, y + h), (r * 0.58, y + h * 0.8)], 14, False)


def ladenhof(art, eng=False):
    """Alles, was vor und an der Ladenfront hängt oder steht. Lage wie in `decorateShops` (city.ts): x = -a, z = b + 1; Türstreifen |x| < 0,9 bleibt frei.
    eng: schmaler Gang neben einer Rampe, dort fehlt alles, was frei auf dem Gehweg steht."""
    b = Bau()
    on = b.on
    frei = Bau() if eng else b  # nimmt Freistehendes auf und wird bei `eng` verworfen
    rnd = random.Random(art)
    b.on(IRON).tube([(-1.15, 3.1, 0.05), (-1.15, 3.22, 0.3), (-1.15, 3.12, 0.5)], 0.018, seg=4, caps=False)
    b.dreh(DARK, -1.15, 0.5, [(0.12, 2.98), (0.11, 3.03), (0.04, 3.12)], 9)
    if art == 'barber':
        _vordach(b, -1.75, 1.75, 2.55, 1.2, (0x1b2a44, 0xf1ece0))
        for x in (-1.0, 1.0):  # Barbiersäulen beiderseits der Tür
            pole(on, x, 1.05, 0.33, 0.085, 0.72)
            b.quader(CHROME, x - 0.04, x + 0.04, 1.2, 1.24, 0.1, 0.3)
            b.quader(CHROME, x - 0.04, x + 0.04, 1.86, 1.9, 0.1, 0.3)
        _tafel(frei, -1.95, 1.2, 0x23282a, [(0.84, 0.92, 0.2, 0xc9a24a), (0.7, 0.735, 0.22, 0xf2f2e8), (0.6, 0.635, 0.17, 0xf2f2e8), (0.5, 0.535, 0.22, 0xf2f2e8), (0.28, 0.4, 0.13, 0xc8321f)])
        x, z = 3.0, 0.62  # Wartebank mit Kissen, daneben ein Buchskübel
        for s in (-1, 1):
            for e in (-0.16, 0.16):
                frei.quader(IRON, x + s * 0.55 - 0.02, x + s * 0.55 + 0.02, 0, 0.42, z + e - 0.02, z + e + 0.02)
            frei.quader(IRON, x + s * 0.55 - 0.02, x + s * 0.55 + 0.02, 0.42, 0.86, z - 0.2, z - 0.17)
        for k in range(4):
            frei.quader(lit('holz', 0x8a5c3a), x - 0.66, x + 0.66, 0.42, 0.455, z - 0.19 + k * 0.1, z - 0.105 + k * 0.1)
        for k in range(3):
            frei.quader(lit('holz', 0x8a5c3a), x - 0.66, x + 0.66, 0.54 + k * 0.12, 0.63 + k * 0.12, z - 0.17, z - 0.145)
        x, z = 4.35, 0.7
        frei.dreh(0x3a3f45, x, z, [(0.17, 0), (0.19, 0.02), (0.25, 0.46), (0.27, 0.48), (0.27, 0.52), (0.22, 0.52)], 14, False)
        frei.dreh(0x3a2c20, x, z, [(0.23, 0.5), (0.01, 0.51)], 14, False)
        frei.on(0x3f6b34).ellipsoid((x, 0.8, z), (0.31, 0.33, 0.31), 14, 9)
        for k in range(46):
            a, h = k * 2.4, -0.8 + 1.7 * k / 45
            r = 0.31 * math.sqrt(max(0.0, 1 - h * h))
            frei.on((0x4f8040, 0x355c2c, 0x5b8f48)[k % 3]).ellipsoid((x + r * math.cos(a), 0.8 + 0.33 * h, z + r * math.sin(a)), (0.055, 0.05, 0.055), 5, 3)
        schere = []
        for s in (-1, 1):
            schere.append((0xf1ece0, [(s * 0.03, -0.02), (-s * 0.17, 0.3), (-s * 0.125, 0.31), (s * 0.075, -0.02)]))
            schere.append((0xc9a24a, _kreis(s * 0.12, -0.17, 0.115, 14)))
            schere.append((0x1b2a44, _kreis(s * 0.12, -0.17, 0.066, 12)))
        _nase(b, 0x1b2a44, schere)
    elif art == 'food':
        _vordach(b, -1.85, 1.85, 2.5, 1.35, (0xc8321f, 0xf4f0e4))
        _tafel(frei, -1.95, 1.15, 0x23282a, [(0.84, 0.92, 0.2, 0xf2c200), (0.68, 0.72, 0.22, 0xf2f2e8), (0.56, 0.6, 0.17, 0xf2f2e8), (0.44, 0.48, 0.22, 0xf2f2e8), (0.22, 0.36, 0.12, 0xc8321f)])
        z = 0.5  # Riesenburger auf dem Schild
        b.quader(DARK, -0.5, 0.5, 4.2, 4.28, 0.1, 0.9)
        b.dreh(0xd9994e, 0, z, [(0.5, 4.28), (0.62, 4.33), (0.64, 4.45), (0.6, 4.52)], 18, False)
        b.dreh(0x5a2e1a, 0, z, [(0.6, 4.52), (0.68, 4.55), (0.68, 4.68), (0.6, 4.72)], 18, False)
        ring = [(math.cos(k / 24 * TAU), math.sin(k / 24 * TAU), 0.03 * (k % 2)) for k in range(25)]
        on(0x5fae42).grid([[(c * r, y + w, z + s * r) for c, s, w in ring] for r, y in ((0.55, 4.75), (0.74, 4.71), (0.55, 4.78))], lambda p: (p[0], 1, p[2] - z))
        for s, c in ((0, 0xf2c200),):
            on(c).face([(-0.62, 4.79, z - 0.62), (0.62, 4.79, z - 0.62), (0.62, 4.75, z + 0.68), (-0.62, 4.75, z + 0.68)], (0, 1, 0))
            on(c).face([(-0.62, 4.75, z + 0.68), (0.62, 4.75, z + 0.68), (0.1, 4.62, z + 0.69)], (0, 0, 1))
        b.dreh(0xe0a458, 0, z, [(0.62, 4.79), (0.66, 4.86), (0.62, 5.02), (0.48, 5.16), (0.26, 5.24), (0.02, 5.27)], 18, False)
        for k in range(22):
            a, r = rnd.random() * TAU, 0.12 + 0.42 * rnd.random()
            on(0xf6ecd0).ellipsoid((r * math.cos(a), 5.265 - 0.55 * r * r, z + r * math.sin(a)), (0.028, 0.016, 0.028), 4, 3)
        for x in (3.4, 4.6):  # Stehtische mit Barhockern
            zt = 1.8
            frei.dreh(IRON, x, zt, [(0.24, 0), (0.23, 0.03), (0.05, 0.06), (0.035, 0.12), (0.035, 0.96), (0.14, 1.0)], 10, False)
            frei.dreh(0x8a5a34, x, zt, [(0.37, 1.0), (0.38, 1.02), (0.36, 1.045)], 16)
            frei.dreh(0xf2efe6, x + 0.1, zt - 0.05, [(0.1, 1.045), (0.12, 1.06)], 9)
            frei.dreh(0xc8321f, x - 0.13, zt + 0.1, [(0.03, 1.045), (0.038, 1.16)], 7)
            for s in (-1, 1):
                h = x + s * 0.6
                frei.dreh(0xc8321f, h, zt, [(0.13, 0.7), (0.165, 0.72), (0.165, 0.77), (0.13, 0.8)], 11)
                frei.dreh(STEEL, h, zt, [(0.15, 0.675), (0.15, 0.7)], 10, False)
                for k in range(4):
                    a = (k + 0.5) / 4 * TAU
                    frei.on(STEEL).tube([(h + 0.1 * math.cos(a), 0.69, zt + 0.1 * math.sin(a)), (h + 0.18 * math.cos(a), 0.0, zt + 0.18 * math.sin(a))], 0.012, seg=4, caps=False)
                frei.on(STEEL).tube([(h + 0.155 * math.cos(k / 10 * TAU), 0.28, zt + 0.155 * math.sin(k / 10 * TAU)) for k in range(11)], 0.01, seg=3, caps=False)
        _nase(b, 0xc8321f, [(0xe0a458, [(-0.26, 0.04), (0.26, 0.04), (0.22, 0.17), (0.1, 0.25), (-0.1, 0.25), (-0.22, 0.17)]), (0x5fae42, [(-0.29, -0.03), (0.29, -0.03), (0.29, 0.02), (-0.29, 0.02)]), (0x5a2e1a, [(-0.27, -0.12), (0.27, -0.12), (0.27, -0.05), (-0.27, -0.05)]), (0xe0a458, [(-0.24, -0.24), (0.24, -0.24), (0.27, -0.14), (-0.27, -0.14)])])
    elif art == 'gun':
        _vordach(b, -1.35, 1.35, 2.72, 1.15, 0x3b463a)
        for s in (-1, 1):  # Sandsäcke im Verband
            for r, n in enumerate((3, 2, 2, 1)):
                for k in range(n):
                    frei.on((0xb5a27a, 0xa89870, 0xbcab86)[(k + r) % 3]).ellipsoid((s * 1.55 + (k - (n - 1) / 2) * 0.36, 0.11 + r * 0.19, 1.25 + 0.03 * (r % 2)), (0.225, 0.115, 0.26), 9, 5)
        x, z = 2.4, 1.1  # Munitionskiste mit Beschlägen
        frei.quader(lit('holz', 0x5c6240), x - 0.42, x + 0.42, 0.04, 0.6, z - 0.3, z + 0.3)
        frei.quader(lit('holz', 0x4d5236), x - 0.45, x + 0.45, 0.6, 0.7, z - 0.33, z + 0.33)
        for u in (-0.3, 0.3):
            frei.quader(IRON, x + u - 0.03, x + u + 0.03, 0.02, 0.72, z - 0.34, z + 0.34)
        frei.on(0xd9d2b0).face([(x - 0.2, 0.26, z + 0.303), (x + 0.2, 0.26, z + 0.303), (x + 0.2, 0.42, z + 0.303), (x - 0.2, 0.42, z + 0.303)], (0, 0, 1))
        frei.quader(lit('holz', 0x6a5236), x - 0.3, x + 0.3, 0.7, 0.98, z - 0.22, z + 0.22)
        for s in (-1, 1):  # Poller
            frei.dreh(0x7a8088, s * 1.15, 2.1, [(0.15, 0), (0.15, 0.04), (0.11, 0.06), (0.11, 0.78), (0.09, 0.85), (0.03, 0.88)], 12, False)
            frei.dreh(0xc8281c, s * 1.15, 2.1, [(0.112, 0.56), (0.115, 0.57), (0.115, 0.68), (0.112, 0.69)], 12, False)
        zeichen = []
        for a in range(4):
            c, e = math.cos(a * TAU / 4), math.sin(a * TAU / 4)
            zeichen.append((0xf2f2ee, [(c * 0.1 - e * 0.02, e * 0.1 + c * 0.02), (c * 0.1 + e * 0.02, e * 0.1 - c * 0.02), (c * 0.36 + e * 0.02, e * 0.36 - c * 0.02), (c * 0.36 - e * 0.02, e * 0.36 + c * 0.02)]))
        for k in range(16):
            a, c = k / 16 * TAU, (k + 1) / 16 * TAU
            zeichen.append((0xc8281c, [(0.24 * math.cos(a), 0.24 * math.sin(a)), (0.29 * math.cos(a), 0.29 * math.sin(a)), (0.29 * math.cos(c), 0.29 * math.sin(c)), (0.24 * math.cos(c), 0.24 * math.sin(c))]))
        _nase(b, 0x23262b, zeichen)
    elif art == 'garage':
        _vordach(b, -1.35, 1.35, 2.72, 1.15, (0x1f5fbf, 0xe9e7e0))
        for k in range(4):  # Reifenstapel
            _reifen(frei, -2.3 + 0.03 * (k % 2), k * 0.225, 1.3 + 0.02 * (k % 3))
        x, z = -1.5, 1.55  # Ölfass
        frei.dreh(0x1f5fbf, x, z, [(0.27, 0), (0.29, 0.02), (0.28, 0.3), (0.3, 0.32), (0.28, 0.34), (0.28, 0.62), (0.3, 0.64), (0.28, 0.66), (0.28, 0.9), (0.295, 0.92), (0.27, 0.94)], 14)
        frei.dreh(STEEL, x + 0.12, z + 0.08, [(0.04, 0.94), (0.04, 0.97)], 7)
        frei.on(0xf2c200).face([(x - 0.12, 0.4, z + 0.285), (x + 0.12, 0.4, z + 0.285), (x + 0.12, 0.6, z + 0.285), (x - 0.12, 0.6, z + 0.285)], (0, 0, 1))
        x, z = 4.7, 1.3  # Werkzeugwagen
        frei.quader(0xc8281c, x - 0.35, x + 0.35, 0.14, 0.92, z - 0.24, z + 0.24)
        frei.quader(DARK, x - 0.37, x + 0.37, 0.92, 0.96, z - 0.26, z + 0.26)
        for k in range(5):
            y = 0.18 + k * 0.148
            frei.quader(0xa92017, x - 0.32, x + 0.32, y, y + 0.128, z + 0.24, z + 0.252)
            frei.quader(STEEL, x - 0.24, x + 0.24, y + 0.085, y + 0.1, z + 0.252, z + 0.275)
        for sx in (-0.28, 0.28):
            for sz in (-0.18, 0.18):
                frei.dreh(0x1b1b1d, x + sx, z + sz, [(0.05, 0.02), (0.05, 0.12)], 8)
        frei.on(STEEL).tube([(x + 0.36, 0.7, z - 0.18), (x + 0.46, 0.78, z - 0.18), (x + 0.46, 0.78, z + 0.18), (x + 0.36, 0.7, z + 0.18)], 0.014, seg=4, caps=False)
        frei.on(STEEL).tube([(x - 0.2, 0.98, z - 0.05), (x + 0.12, 0.98, z + 0.06)], 0.016, seg=5)
        frei.quader(0x2f80c8, x - 0.02, x + 0.24, 0.96, 1.08, z - 0.2, z - 0.04)
        _tafel(frei, 5.5, 2.1, 0xf2c200, [(0.8, 0.9, 0.2, 0x1a1a1a), (0.64, 0.7, 0.23, 0x1a1a1a), (0.54, 0.6, 0.16, 0x1a1a1a), (0.22, 0.42, 0.1, 0x1a1a1a)])
        _nase(b, 0x1f5fbf, [(0x1b1b1d, _kreis(0, 0, 0.3, 16)), (0x9aa2a8, _kreis(0, 0, 0.17, 12)), (0x1b1b1d, _kreis(0, 0, 0.05, 8))])
    else:
        for s in (-1, 1):  # Glasvordach auf zwei Stützen
            b.dreh(STEEL, s * 2.1, 1.35, [(0.09, 0), (0.09, 0.03), (0.045, 0.05), (0.045, 2.85)], 10, False)
            on(STEEL).tube([(s * 2.1, 2.86, 0.0), (s * 2.1, 2.86, 1.45)], 0.035, seg=5)
        for k in range(5):
            on(STEEL).tube([(-2.2 + k * 1.1, 2.9, 0.02), (-2.2 + k * 1.1, 2.9, 1.42)], 0.02, seg=4)
        on(STEEL).tube([(-2.25, 2.87, 1.42), (2.25, 2.87, 1.42)], 0.03, seg=5)
        on(0xa8d4dc).face([(-2.25, 2.93, 0.02), (2.25, 2.93, 0.02), (2.25, 2.92, 1.45), (-2.25, 2.92, 1.45)], (0, 1, 0))
        on(0x88b8c2).face([(-2.25, 2.91, 0.02), (2.25, 2.91, 0.02), (2.25, 2.9, 1.45), (-2.25, 2.9, 1.45)], (0, -1, 0))
        for s in (-1, 1):  # Wimpelkette
            frei.dreh(STEEL, s * 3.6, 1.5, [(0.08, 0), (0.08, 0.03), (0.035, 0.05), (0.03, 3.3), (0.05, 3.32), (0.01, 3.38)], 8, False)
        kette = [(-3.6 + 7.2 * k / 24, 3.24 - 0.34 * math.sin(k / 24 * math.pi), 1.5) for k in range(25)]
        frei.on(0xd8d8d0).tube(kette, 0.008, seg=3, caps=False)
        for k in range(1, 24):
            x, y, z = kette[k]
            for e in (-1, 1):
                frei.on((0xc9302c, 0xf2c200, 0x2f80c8, 0xf4f4f0)[k % 4]).face([(x - 0.11, y, z + 0.004 * e), (x + 0.11, y, z + 0.004 * e), (x, y - 0.27, z + 0.012 * e)], (0, 0, e))
        _roller(frei, -3.3, 1.7)
        x, z = 4.3, 1.8  # Fahnenmast
        frei.dreh(ZINC, x, z, [(0.13, 0), (0.13, 0.05), (0.055, 0.08), (0.035, 5.0), (0.06, 5.03), (0.05, 5.1), (0.01, 5.14)], 9, False)
        for e in (-1, 1):
            rows = [[(x - 0.05 - 1.05 * q / 6, 4.92 - h * 0.66 - 0.05 * q / 6, z + 0.07 * math.sin(q * 1.5) + 0.004 * e) for q in range(7)] for h in (0, 0.33, 0.34, 0.66, 0.67, 1)]
            for j, c in ((1, 0x2f80c8), (3, 0xf4f4f0), (5, 0x2f80c8)):
                frei.on(c).grid(rows[j - 1:j + 1], (0, 0, e))
        _tafel(frei, 4.9, 2.1, 0xf2c200, [(0.8, 0.9, 0.2, 0x1a1a1a), (0.64, 0.7, 0.23, 0x1a1a1a), (0.5, 0.56, 0.16, 0x1a1a1a), (0.24, 0.4, 0.2, 0xc9302c)])
        _nase(b, 0x20b2aa, [(0xf4f4f0, [(-0.3, -0.12), (0.3, -0.12), (0.3, 0.0), (0.16, 0.03), (0.06, 0.15), (-0.14, 0.15), (-0.24, 0.02), (-0.3, 0.0)]), (0x1b1b1d, _kreis(-0.17, -0.12, 0.07, 9)), (0x1b1b1d, _kreis(0.17, -0.12, 0.07, 9))])
    if art != 'dealer':
        _tonne(frei, -3.6, 1.2, 0x3a7a4a)
    return b.t.skins


def _roller(b, x, z):
    """Motorroller auf dem Podest (`show_scooter` in gehweg.py) in unveränderten Farben."""
    for mat, skin in show_scooter(lambda c, k=1.0: c).items():
        out = b.on(mat)
        ids = [out.v((px + x, py, pz + z)) for px, py, pz in skin.verts]
        out.faces += [[ids[k] for k in f] for f in skin.faces]


MODELS = {
    'Kirche': kirche, 'Schule': schule, 'Kindergarten': kindergarten, 'Bibliothek': bibliothek, 'Cafe': cafe, 'Fitness': fitness, 'Makler': makler, 'Bankhaus': bank, 'Hotel': hotel, 'Juwelier': juwelier, 'Juwelierware': juwelierware,
    'Feuerwache': feuerwache, 'Rettungswache': rettungswache, 'Polizeiwache': polizei, 'Polizeipraesidium': praesidium, 'Krankenhaus': krankenhaus,
    'Bueroturm-A': bueroturm_a, 'Bueroturm-B': bueroturm_b, 'FBI-Podium': fbi, 'FBI-Turm': fbi_turm, 'Zellenblock': zellenblock, 'Tankkiosk': tankkiosk, 'Kioskschrift': kioskschrift, 'Zapfdach': tankdach, **{f'Zapfsaeule-{n}': (lambda n=n: zapfsaeule(n)) for n in (1, 2, 3, 4)}, 'Tankstuetze': tankstuetze, 'Preistafel': preistafel, 'Luftstation': luftstation, 'Dachfahne': dachfahne, 'Wachturm': wachturm, 'Pfoertnerhaus': pfoertner,
    'Gartenhaus-A': garten_a, 'Gartenhaus-B': garten_b, 'Gartenhaus-C': garten_c, 'Schuppen': schuppen,
    **{f'Immobilie-{n}': (lambda h=h, s=s: immo_haus(h, s)) for n, (h, s) in IMMO.items()},
    **{f'Stockwerk-{s}': (lambda s=s: immo_stock(s)) for s in sorted({s for _, s in IMMO.values()})},
    **{f'Dach-{s}': (lambda s=s: immo_dach(s, 7)) for s in sorted({s for _, s in IMMO.values()})}, 'Dach-Herrenhaus': lambda: immo_dach('villa', 11),
    **{f'Ladenfront-{a}': (lambda a=a: ladenfront(a)) for a in ('food', 'gun', 'garage', 'dealer', 'barber')},
    **{f'Ladenhof-{a}': (lambda a=a: ladenhof(a)) for a in ('food', 'gun', 'garage', 'dealer', 'barber')},
    **{f'Ladenhof-{a}-eng': (lambda a=a: ladenhof(a, True)) for a in ('food', 'gun', 'garage', 'dealer', 'barber')},
    **verkehrsbau.MODELS,
    **bruecken.MODELS,
    **gefaengnis.AUSSEN,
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
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': int(min(2000, 32000 / co))}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items() if s.faces})
    path = os.environ.get('SONDERBAU_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'special.bin'))
    print('SONDERBAU', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        b = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{c:.2f}' for a, c in b))


if __name__ == '__main__':
    main()
