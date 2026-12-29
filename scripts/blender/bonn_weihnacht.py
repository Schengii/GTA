"""Bonner Weihnachtsmarkt → `src/bonn/weihnacht.bin`: Holzhütten mit Giebel und Tannengirlande, Imbiss, Glühweinhütte mit Hirsch und Nussknacker, der schlanke Baum
mit rundem Ausschank vom Münsterplatz, das kleine Riesenrad, Stehtische und der Lichterbogen der Poststraße. Vorlagen: `docs/BONN-VORLAGEN.md`.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_weihnacht.py
Maß: Mitte im Ursprung, y = 0 Boden, Theke nach +z. `WM-hell-…` sind die beleuchteten Teile zum gleichnamigen Modell (im Spiel ohne Schatten gezeichnet),
`WM-laden-…` die geschlossenen Klappen. Lage der Glühbirnen: `src/bonn/weihnachtsplan.ts` (gleiche Maße).
"""
import math
import os
import random
import sys

import bpy  # noqa: F401

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import lathe  # noqa: E402

BRAUN, BRAUN2, BALKEN, DACH, TANNE, TANNE2 = 0x8a5530, 0x7b4a29, 0x5d3820, 0x4c4440, 0x24452a, 0x305a35
GOLD, ROT, WEISS, WARM, WARM2 = 0xd9ac3e, 0xb3261f, 0xf2efe6, 0xffc268, 0xe89a45


def girlande(on, pts, r=0.085, seed=1):
    """Tannengirlande: dicker Schlauch mit abstehenden Zweigen, dazwischen rote und goldene Kugeln."""
    rnd = random.Random(seed)
    on(TANNE).tube(pts, r, seg=5)
    for a, b in zip(pts, pts[1:]):
        L = math.dist(a, b)
        n = max(1, int(L / 0.2))
        for k in range(n):
            t = (k + rnd.random()) / n
            p = [a[i] + (b[i] - a[i]) * t for i in range(3)]
            w, l = rnd.uniform(0, TAU), rnd.uniform(1.5, 2.1) * r
            d = (rnd.uniform(-0.5, 0.5) * r, math.sin(w) * l, math.cos(w) * l)
            on(TANNE2).tube([p, (p[0] + d[0], p[1] + d[1], p[2] + d[2])], r * 0.32, seg=3, caps=False)
            if rnd.random() < 0.16:
                on(rnd.choice((ROT, GOLD, 0xb9bfc4))).ellipsoid((p[0], p[1] - r * 0.6, p[2] + r * 0.95), (0.05, 0.05, 0.05), 6, 4)


def stern(skin, c, R, dick=0.05):
    P = [(c[0] + math.sin(TAU * k / 10) * (R if k % 2 == 0 else R * 0.42), c[1] + math.cos(TAU * k / 10) * (R if k % 2 == 0 else R * 0.42)) for k in range(10)]
    for k in range(10):
        a, b = P[k], P[(k + 1) % 10]
        for e in (-1, 1):
            skin.face([(c[0], c[1], c[2] + e * dick), (a[0], a[1], c[2]), (b[0], b[1], c[2])], (0, 0, e))


# -------------------------------------------------------------- Hütten
W, D, H = 3.0, 2.2, 2.35


def huelle(on, w, d, h, giebel, putz=None):
    """Boden, Pfosten, Bretterwände, Theke. `giebel`: Höhe des Giebels über der Traufe (Giebel nach vorn), 0 = Pultdach."""
    on(BALKEN).rbox((w, 0.12, d), (0, 0.06, 0), 0.01)
    for sx in (-1, 1):
        for sz in (-1, 1):
            on(BALKEN).rbox((0.14, h, 0.14), (sx * (w / 2 - 0.07), h / 2, sz * (d / 2 - 0.07)), 0.01)
    for k in range(int(h / 0.2)):
        y = 0.1 + k * 0.2
        ton = putz or (BRAUN if k % 2 else BRAUN2)
        on(ton).rbox((w - 0.1, 0.192, 0.05), (0, y, -d / 2 + 0.05), 0.006)
        for e in (-1, 1):
            on(ton).rbox((0.05, 0.192, d - 0.1), (e * (w / 2 - 0.05), y, 0), 0.006)
        if y < 0.95:
            on(ton).rbox((w - 0.1, 0.192, 0.05), (0, y, d / 2 - 0.05), 0.006)
    for x in [w * (k / 3 - 0.5) for k in range(4)]:  # Kreuze auf der Front
        on(BALKEN).rbox((0.08, 0.92, 0.04), (max(-w / 2 + 0.06, min(w / 2 - 0.06, x)), 0.52, d / 2), 0.006)
    on(0xa8713f).rbox((w + 0.12, 0.06, 0.55), (0, 1.03, d / 2), 0.012)
    on(BALKEN).rbox((w, 0.14, 0.12), (0, h - 0.07, d / 2 - 0.06), 0.01)
    u = 0.32
    if giebel:
        for s in (-1, 1):
            P = [(s * (w / 2 + u), h - 0.14, -d / 2 - 0.15), (s * (w / 2 + u), h - 0.14, d / 2 + 0.6), (0, h + giebel, d / 2 + 0.6), (0, h + giebel, -d / 2 - 0.15)]
            n = (s * giebel, w / 2, 0)
            on(DACH).face(P, n)
            on(BALKEN).face([(x, y - 0.07, z) for x, y, z in P], (-n[0], -n[1], 0))
            for k in range(1, 7):  # Schindelreihen
                t = k / 7
                a = [P[0][i] + (P[3][i] - P[0][i]) * t for i in range(3)]
                on(0x3f3835).rbox((0.03, 0.03, d + 0.75), (a[0], a[1] + 0.01, 0.225), 0.004)
            on(BALKEN).tube([(s * (w / 2 + u), h - 0.17, d / 2 + 0.6), (0, h + giebel - 0.03, d / 2 + 0.6)], 0.06, seg=4)
        on(BRAUN).face([(-w / 2, h - 0.02, d / 2 + 0.02), (w / 2, h - 0.02, d / 2 + 0.02), (0, h + giebel - 0.1, d / 2 + 0.02)], (0, 0, 1))
        on(BRAUN2).face([(-w / 2, h - 0.02, -d / 2 + 0.03), (w / 2, h - 0.02, -d / 2 + 0.03), (0, h + giebel - 0.1, -d / 2 + 0.03)], (0, 0, -1))
    else:
        P = [(-w / 2 - 0.2, h + 0.35, d / 2 + 0.75), (w / 2 + 0.2, h + 0.35, d / 2 + 0.75), (w / 2 + 0.2, h - 0.02, -d / 2 - 0.15), (-w / 2 - 0.2, h - 0.02, -d / 2 - 0.15)]
        on(DACH).face(P, (0, 1, -0.1))
        on(BALKEN).face([(x, y - 0.08, z) for x, y, z in P], (0, -1, 0.1))
        on(BALKEN).rbox((w + 0.44, 0.2, 0.06), (0, h + 0.27, d / 2 + 0.75), 0.01)
        for e in (-1, 1):
            on(BRAUN).face([(e * (w / 2 - 0.03), h - 0.06, -d / 2), (e * (w / 2 - 0.03), h - 0.06, d / 2), (e * (w / 2 - 0.03), h + 0.24, d / 2)], (e, 0, 0))


def hell(w, d, h):
    """Innenraum im Lampenlicht: Rückwand mit Regalen, Decke, zwei Lampen."""
    def bau():
        t = Teile()
        on = t.on
        z = -d / 2 + 0.09
        for k in range(8):  # oben heller, unten im Schatten der Theke
            on((0x6d4020, 0x87522a, 0xa26532, 0xb9783b, 0xcb8743, 0xd8944b, 0xdf9c52, 0xe0a058)[k]).face([(-w / 2 + 0.1, 0.2 + k * (h - 0.35) / 8, z), (w / 2 - 0.1, 0.2 + k * (h - 0.35) / 8, z), (w / 2 - 0.1, 0.2 + (k + 1) * (h - 0.35) / 8, z), (-w / 2 + 0.1, 0.2 + (k + 1) * (h - 0.35) / 8, z)], (0, 0, 1))
        for e in (-1, 1):
            on(0xa8683a).face([(e * (w / 2 - 0.09), 1.05, -d / 2 + 0.1), (e * (w / 2 - 0.09), 1.05, d / 2 - 0.15), (e * (w / 2 - 0.09), h - 0.15, d / 2 - 0.15), (e * (w / 2 - 0.09), h - 0.15, -d / 2 + 0.1)], (-e, 0, 0))
        on(0xd9995a).face([(-w / 2 + 0.1, h - 0.14, -d / 2 + 0.1), (w / 2 - 0.1, h - 0.14, -d / 2 + 0.1), (w / 2 - 0.1, h - 0.14, d / 2 - 0.14), (-w / 2 + 0.1, h - 0.14, d / 2 - 0.14)], (0, -1, 0))
        for x in (-w / 4, w / 4):
            on(0xfff0c4).ellipsoid((x, h - 0.32, 0.25), (0.1, 0.12, 0.1), 8, 6)
        rnd = random.Random(int(w * 10))
        for y in (1.25, 1.62):  # Regalbretter mit Kleinkram
            on(0x9a5d30).rbox((w - 0.3, 0.03, 0.18), (0, y, z + 0.1), 0.004)
            for k in range(int((w - 0.4) / 0.16)):
                s = rnd.uniform(0.05, 0.13)
                on(rnd.choice((0xe04a34, 0xf0c24e, 0xf6ead0, 0x4f8a55, 0xc77b3c, 0xa53a3a))).rbox((s, s * 1.4, 0.09), (-w / 2 + 0.28 + k * 0.16, y + 0.015 + s * 0.7, z + 0.1), 0.01)
        return t.skins
    return bau


def laden(w, d, h):
    def bau():
        t = Teile()
        for k in range(6):
            t.on(BRAUN if k % 2 else BRAUN2).rbox((w - 0.26, 0.192, 0.05), (0, 1.17 + k * 0.2, d / 2 - 0.09), 0.006)
        for x in (-w / 4, w / 4):
            t.on(BALKEN).rbox((0.1, 1.15, 0.03), (x, 1.66, d / 2 - 0.05), 0.006)
        return t.skins
    return bau


def deko(on, w, d, h, giebel, seed):
    z = d / 2 + 0.66
    if giebel:
        girlande(on, [(-w / 2 - 0.34, h - 0.2, z), (0, h + giebel - 0.02, z), (w / 2 + 0.34, h - 0.2, z)], 0.09, seed)
        stern(on(GOLD), (0, h + giebel + 0.2, z), 0.24)
    else:
        girlande(on, [(-w / 2 - 0.2, h + 0.36, z + 0.14), (w / 2 + 0.2, h + 0.36, z + 0.14)], 0.1, seed)
    girlande(on, [(-w / 2, 0.98, d / 2 + 0.3), (-w / 4, 0.86, d / 2 + 0.31), (0, 0.98, d / 2 + 0.3), (w / 4, 0.86, d / 2 + 0.31), (w / 2, 0.98, d / 2 + 0.3)], 0.05, seed + 9)


def huette(ware, putz=None):
    def bau():
        t = Teile()
        on = t.on
        huelle(on, W, D, H, 1.0, putz)
        deko(on, W, D, H, 1.0, ware + 3)
        rnd = random.Random(ware)
        z = D / 2 + 0.02
        if ware == 1:  # Christbaumkugeln in Kästen
            for k in range(5):
                x = -1.2 + k * 0.6
                on(0xc69a62).rbox((0.52, 0.09, 0.44), (x, 1.1, z), 0.008)
                c = (ROT, GOLD, 0x2f5f8f, 0xc8ccd0, 0x3b7a48)[k]
                for i in range(12):
                    on(c).ellipsoid((x - 0.18 + (i % 4) * 0.12, 1.18, z - 0.13 + (i // 4) * 0.13), (0.056, 0.056, 0.056), 6, 4)
        elif ware == 2:  # Lebkuchenherzen am Balken, gebrannte Mandeln in Tüten
            for k in range(9):
                x = -1.25 + k * 0.31
                y = 1.98 - 0.12 * (k % 2)
                on(0xeae3d2).tube([(x, H - 0.1, D / 2 - 0.02), (x, y + 0.12, D / 2 + 0.03)], 0.006, seg=3)
                for e in (-1, 1):
                    on(0x6d3a1c).ellipsoid((x + e * 0.055, y + 0.05, D / 2 + 0.03), (0.075, 0.085, 0.02), 8, 5)
                on(0x6d3a1c).face([(x - 0.12, y + 0.03, D / 2 + 0.045), (x + 0.12, y + 0.03, D / 2 + 0.045), (x, y - 0.14, D / 2 + 0.045)], (0, 0, 1))
                on(rnd.choice((0xf4e6ea, 0xe8a0b4, 0x9fd0e0))).rbox((0.13, 0.025, 0.01), (x, y + 0.03, D / 2 + 0.055), 0.003)
            for k in range(14):
                x, zz = -1.2 + (k % 7) * 0.4, z - 0.1 + (k // 7) * 0.22
                on(rnd.choice((ROT, WEISS, 0x2f5f8f))).tube([(x, 1.07, zz), (x, 1.25, zz)], 0.05, seg=6)
                on(0x7a3f1c).ellipsoid((x, 1.26, zz), (0.055, 0.035, 0.055), 6, 4)
        elif ware == 3:  # Mützen, Schals und Handschuhe
            for k in range(7):
                x = -1.2 + k * 0.4
                c = (0xa33232, 0x2f4f7a, 0xe4dcc8, 0x4a6b4f, 0x7d5a8a, 0xc98a2f, 0x55585c)[k]
                on(c).rbox((0.2, 0.62, 0.035), (x, 1.88, D / 2 - 0.02), 0.012)
                on(WEISS).rbox((0.205, 0.05, 0.04), (x, 1.66, D / 2 - 0.02), 0.006)
                on(c).ellipsoid((x + 0.05, 1.16, z), (0.13, 0.12, 0.13), 9, 6)
                on(WEISS).ellipsoid((x + 0.05, 1.3, z), (0.045, 0.045, 0.045), 6, 5)
        else:  # Holzspielzeug: Schwibbögen, Pyramiden, Figuren
            for x in (-1.0, 0.0, 1.0):
                on(0xd8ab68).tube([(x - 0.32, 1.07, z)] + [(x + 0.32 * math.cos(math.pi - math.pi * k / 10), 1.1 + 0.3 * math.sin(math.pi * k / 10), z) for k in range(11)] + [(x + 0.32, 1.07, z)], 0.02, seg=4)
                on(0xd8ab68).rbox((0.7, 0.05, 0.1), (x, 1.085, z), 0.006)
                for k in range(3):
                    on(rnd.choice((ROT, 0x3b7a48, 0x2f5f8f))).tube([(x - 0.14 + k * 0.14, 1.1, z), (x - 0.14 + k * 0.14, 1.22, z)], 0.022, seg=6)
                    on(0xe9c49a).ellipsoid((x - 0.14 + k * 0.14, 1.245, z), (0.026, 0.026, 0.026), 6, 5)
                for k in range(7):
                    a = math.pi * (k + 0.5) / 7
                    on(WEISS).tube([(x + 0.32 * math.cos(a), 1.1 + 0.3 * math.sin(a), z), (x + 0.32 * math.cos(a), 1.17 + 0.3 * math.sin(a), z)], 0.01, seg=4)
            for x in (-0.5, 0.5):
                lathe(on(0xd8ab68), [(0.0, 1.06), (0.16, 1.06), (0.16, 1.09), (0.02, 1.1), (0.02, 1.25), (0.11, 1.25), (0.11, 1.27), (0.015, 1.28), (0.015, 1.42), (0.0, 1.42)], x, z, 10)
                for k in range(8):
                    a = TAU * k / 8
                    on(0xe6c68e).face([(x, 1.42, z), (x + 0.19 * math.cos(a), 1.45, z + 0.19 * math.sin(a)), (x + 0.19 * math.cos(a + 0.5), 1.41, z + 0.19 * math.sin(a + 0.5))], (0, 1, 0))
        return t.skins
    return bau


IW, ID, IH = 4.4, 2.4, 2.45


def imbiss():
    t = Teile()
    on = t.on
    huelle(on, IW, ID, IH, 0)
    deko(on, IW, ID, IH, 0, 5)
    z = ID / 2 - 0.05
    on(0x33363a).rbox((1.5, 0.2, 0.6), (-1.1, 1.1, z - 0.3), 0.02)  # Rost mit Würsten
    for k in range(10):
        on(0x8d4522 if k % 3 else 0xb06a3a).tube([(-1.72 + k * 0.14, 1.225, z - 0.5), (-1.72 + k * 0.14, 1.225, z - 0.14)], 0.026, seg=6)
    for k in range(3):  # Pfannen mit Reibekuchen, Pilzen, Mandeln
        x = 0.1 + k * 0.72
        lathe(on(0x2b2d30), [(0.0, 1.08), (0.27, 1.08), (0.31, 1.16), (0.29, 1.16), (0.26, 1.1)], x, z - 0.15, 14)
        for i in range(12):
            a, r = i * 2.4, 0.07 * math.sqrt(i)
            on((0xd99a3c, 0xb98a5c, 0x8a4a20)[k]).ellipsoid((x + r * math.cos(a), 1.12, z - 0.15 + r * math.sin(a)), (0.06, 0.025, 0.06), 7, 4)
    for x in (-0.18, 1.98):
        on(ROT if x < 0 else GOLD).tube([(x, 1.06, z + 0.18), (x, 1.24, z + 0.18), (x, 1.3, z + 0.18)], 0.035, seg=7)
    on(BALKEN).rbox((2.2, 0.36, 0.05), (0, IH + 0.72, ID / 2 + 0.72), 0.03)  # Schild ohne Namen: Brezel und Sterne
    on(GOLD).tube([(0.2 * math.cos(a) * (1 + 0.25 * math.cos(3 * a)), IH + 0.72 + 0.12 * math.sin(a), ID / 2 + 0.77) for a in [TAU * k / 18 for k in range(19)]], 0.024, seg=5, caps=False)
    for x in (-0.7, 0.7):
        stern(on(GOLD), (x, IH + 0.72, ID / 2 + 0.77), 0.13, 0.03)
    return t.skins


GW, GD, GH = 5.6, 2.8, 2.5


def hirsch(on, x, y, z):
    fell, hell_ = 0x8a5a33, 0xd9c19a
    on(fell).ellipsoid((x, y + 0.95, z), (0.52, 0.27, 0.22), 14, 9)
    on(hell_).ellipsoid((x - 0.02, y + 0.86, z), (0.42, 0.2, 0.17), 12, 8)
    for dx in (-0.36, 0.34):
        for dz in (-0.11, 0.11):
            on(fell).tube([(x + dx, y + 0.85, z + dz), (x + dx * 1.08, y + 0.42, z + dz), (x + dx, y, z + dz)], 0.045, seg=6)
            on(0x2c211a).ellipsoid((x + dx, y + 0.03, z + dz), (0.06, 0.045, 0.05), 6, 4)
    on(fell).tube([(x + 0.4, y + 1.05, z), (x + 0.56, y + 1.32, z), (x + 0.62, y + 1.52, z)], 0.12, seg=8)
    on(fell).ellipsoid((x + 0.72, y + 1.6, z), (0.2, 0.11, 0.1), 10, 7)
    on(0x2c211a).ellipsoid((x + 0.92, y + 1.57, z), (0.035, 0.035, 0.04), 6, 5)
    on(ROT).tube([(x + 0.5, y + 1.3, z - 0.13), (x + 0.62, y + 1.22, z), (x + 0.5, y + 1.3, z + 0.13), (x + 0.42, y + 1.34, z), (x + 0.5, y + 1.3, z - 0.13)], 0.04, seg=5, caps=False)
    for s in (-1, 1):
        on(fell).ellipsoid((x + 0.6, y + 1.68, z + s * 0.12), (0.05, 0.035, 0.08), 6, 4)
        P = [(x + 0.64, y + 1.68, z + s * 0.05), (x + 0.52, y + 1.95, z + s * 0.2), (x + 0.5, y + 2.25, z + s * 0.32), (x + 0.6, y + 2.52, z + s * 0.36)]
        on(0xd8c39a).tube(P, 0.026, seg=5)
        for k, (a, b) in enumerate(((0.24, 0.12), (0.26, 0.16), (0.2, 0.14))):
            q = P[1] if k == 0 else P[2] if k == 1 else ((P[1][0] + P[2][0]) / 2, (P[1][1] + P[2][1]) / 2, (P[1][2] + P[2][2]) / 2)
            on(0xd8c39a).tube([q, (q[0] + a * 0.7, q[1] + a, q[2] + s * b * 0.4)], 0.018, seg=4)


def nussknacker(on, x, y, z):
    for s in (-1, 1):
        on(0x1f2022).tube([(x + s * 0.13, y, z), (x + s * 0.13, y + 0.55, z)], 0.1, seg=9)
        on(0x1f2022).ellipsoid((x + s * 0.13, y + 0.05, z + 0.08), (0.11, 0.06, 0.18), 9, 5)
        on(WEISS).tube([(x + s * 0.13, y + 0.5, z), (x + s * 0.13, y + 0.8, z)], 0.095, seg=9)
        on(GOLD).tube([(x + s * 0.31, y + 1.38, z), (x + s * 0.37, y + 1.05, z + 0.04), (x + s * 0.3, y + 0.82, z + 0.1)], 0.075, seg=7)
        on(0xe7c3a0).ellipsoid((x + s * 0.3, y + 0.77, z + 0.11), (0.07, 0.07, 0.07), 7, 5)
        on(ROT).rbox((0.2, 0.05, 0.2), (x + s * 0.28, y + 1.45, z), 0.02)
    lathe(on(GOLD), [(0.0, y + 0.72), (0.27, y + 0.72), (0.25, y + 0.95), (0.29, y + 1.42), (0.12, y + 1.5), (0.0, y + 1.5)], x, z, 14)
    lathe(on(0x1f2022), [(0.265, y + 0.9), (0.27, y + 0.98)], x, z, 14)
    for k in range(3):
        on(ROT).ellipsoid((x, y + 1.08 + k * 0.13, z + 0.275), (0.03, 0.03, 0.02), 6, 4)
    lathe(on(0xe7c3a0), [(0.0, y + 1.48), (0.17, y + 1.5), (0.19, y + 1.7), (0.18, y + 1.88), (0.0, y + 1.9)], x, z, 14)
    on(WEISS).rbox((0.2, 0.2, 0.06), (x, y + 1.52, z + 0.17), 0.03)
    on(WEISS).rbox((0.12, 0.05, 0.04), (x, y + 1.63, z + 0.19), 0.004)
    for s in (-1, 1):
        on(0x1f2022).ellipsoid((x + s * 0.07, y + 1.77, z + 0.175), (0.024, 0.03, 0.016), 6, 4)
        on(WEISS).tube([(x, y + 1.68, z + 0.2), (x + s * 0.12, y + 1.67, z + 0.18)], 0.022, seg=5)
    lathe(on(ROT), [(0.2, y + 1.86), (0.21, y + 1.92), (0.2, y + 2.05), (0.0, y + 2.05)], x, z, 14)
    for k in range(8):
        a = TAU * k / 8
        on(GOLD).face([(x + 0.215 * math.cos(a - 0.36), y + 2.0, z + 0.215 * math.sin(a - 0.36)), (x + 0.215 * math.cos(a + 0.36), y + 2.0, z + 0.215 * math.sin(a + 0.36)), (x + 0.24 * math.cos(a), y + 2.24, z + 0.24 * math.sin(a))], (math.cos(a), 0, math.sin(a)))


def gluehwein():
    t = Teile()
    on = t.on
    huelle(on, GW, GD, GH, 0)
    deko(on, GW, GD, GH, 0, 7)
    z = GD / 2
    on(0xa8713f).rbox((GW - 0.4, 0.08, 0.8), (0, GH + 0.36, GD / 2 + 0.15), 0.01)  # Podest für die Figuren
    hirsch(on, -0.95, GH + 0.4, z + 0.15)
    nussknacker(on, 1.5, GH + 0.4, z + 0.15)
    for x in (-2.35, 0.45, 2.45):  # Tännchen
        lathe(on(TANNE2), [(0.0, GH + 0.4), (0.3, GH + 0.45), (0.18, GH + 0.75), (0.24, GH + 0.75), (0.12, GH + 1.05), (0.17, GH + 1.05), (0.0, GH + 1.5)], x, z + 0.1, 9)
    for k in range(3):  # Kessel
        lathe(on(0xb87333), [(0.0, 1.06), (0.2, 1.06), (0.22, 1.12), (0.22, 1.45), (0.18, 1.52), (0.04, 1.56), (0.04, 1.62), (0.0, 1.62)], -1.9 + k * 0.62, z - 0.35, 14)
        on(GOLD).tube([(-1.9 + k * 0.62, 1.18, z - 0.13), (-1.9 + k * 0.62, 1.18, z - 0.03), (-1.9 + k * 0.62, 1.12, z - 0.03)], 0.018, seg=5)
    for k in range(22):  # Tassen
        x, zz = 0.3 + (k % 11) * 0.2, z + 0.02 + (k // 11) * 0.16
        c = (ROT, 0x2f4f7a, 0x3b7a48)[k % 3]
        on(c).tube([(x, 1.06, zz), (x, 1.17, zz)], 0.042, seg=8)
        on(c).tube([(x + 0.04, 1.15, zz), (x + 0.075, 1.12, zz), (x + 0.04, 1.08, zz)], 0.009, seg=3, caps=False)
    return t.skins


def tassentisch():
    """Stehtisch: Fass mit runder Platte, Tassen, Teelicht."""
    t = Teile()
    on = t.on
    lathe(on(BRAUN), [(0.0, 0.0), (0.25, 0.0), (0.3, 0.35), (0.3, 0.6), (0.25, 0.98), (0.0, 0.98)], 0, 0, 14)
    for y in (0.14, 0.34, 0.66, 0.86):
        lathe(on(0x3a3c3f), [(0.27 + 0.04 * (0.3 < y < 0.7), y), (0.285 + 0.04 * (0.3 < y < 0.7), y + 0.005), (0.285 + 0.04 * (0.3 < y < 0.7), y + 0.04), (0.27 + 0.04 * (0.3 < y < 0.7), y + 0.045)], 0, 0, 14)
    lathe(on(0xa8713f), [(0.0, 1.0), (0.44, 1.0), (0.45, 1.03), (0.44, 1.05), (0.0, 1.05)], 0, 0, 18)
    for k, c in enumerate((ROT, 0x2f4f7a, ROT, 0x3b7a48)):
        a = 0.5 + k * 1.6
        x, z = 0.29 * math.cos(a), 0.29 * math.sin(a)
        on(c).tube([(x, 1.05, z), (x, 1.15, z)], 0.04, seg=8)
        on(c).tube([(x + 0.038, 1.14, z), (x + 0.07, 1.1, z), (x + 0.038, 1.07, z)], 0.009, seg=3, caps=False)
    lathe(on(TANNE2), [(0.05, 1.05), (0.1, 1.05), (0.11, 1.09), (0.06, 1.1)], 0, 0, 9)
    on(WARM).tube([(0, 1.05, 0), (0, 1.12, 0)], 0.035, seg=7)
    return t.skins


# -------------------------------------------------------------- Baum
def baum():
    """Schlanker Baum über einem runden Ausschank, rund 17 m bis zur Sternspitze (Fotos 2023 und 2025)."""
    t = Teile()
    on = t.on
    rnd = random.Random(4)
    n = 8
    lathe(on(BRAUN), [(0.0, 0.0), (1.2, 0.0), (1.2, 2.9), (0.0, 2.9)], 0, 0, n)  # Kern
    lathe(on(BRAUN2), [(2.5, 0.0), (2.6, 0.0), (2.6, 1.0), (2.5, 1.0)], 0, 0, n)  # Tresen
    lathe(on(0xa8713f), [(2.3, 1.0), (2.85, 1.0), (2.85, 1.07), (2.3, 1.07)], 0, 0, n)
    for k in range(n):
        a = TAU * k / n
        on(BALKEN).tube([(2.75 * math.sin(a), 0, 2.75 * math.cos(a)), (2.75 * math.sin(a), 2.95, 2.75 * math.cos(a))], 0.07, seg=6)
    lathe(on(DACH), [(3.5, 2.85), (1.6, 3.75)], 0, 0, 24)  # Dach
    lathe(on(BALKEN), [(1.2, 2.88), (3.45, 2.78), (3.52, 2.8), (3.52, 3.0), (3.46, 3.0)], 0, 0, 24)
    girlande(on, [(3.54 * math.sin(TAU * k / 24), 3.03, 3.54 * math.cos(TAU * k / 24)) for k in range(25)], 0.1, 3)
    prof = []
    stufen = 17
    for k in range(stufen):  # viele kurze Astkränze
        y0, y1 = 3.5 + 11.3 * k / stufen, 3.5 + 11.3 * (k + 1) / stufen
        r0, r1 = 2.0 * (1 - k / stufen) + 0.2, 2.0 * (1 - (k + 1) / stufen) + 0.2
        prof += [(r0 + 0.1, y0), (r1 - 0.06, y1)]
    lathe(on(TANNE), prof + [(0.0, 15.0)], 0, 0, 20)
    for i in range(620):  # abstehende Zweige brechen die glatte Form
        u = rnd.random() ** 1.25
        y, a = 3.6 + 11.0 * u, rnd.uniform(0, TAU)
        r = 2.0 * (1 - u) + 0.22
        l = rnd.uniform(0.18, 0.4)
        s, c = math.sin(a), math.cos(a)
        on(TANNE2 if i % 3 else TANNE).tube([(r * s * 0.95, y, r * c * 0.95), ((r + l) * s, y - l * 0.35, (r + l) * c)], 0.065, seg=3, caps=False)
    for k in range(22):  # rote Laternen und goldene Kugeln
        u = (k + 0.5) / 22
        y, a = 4.0 + 9.6 * u, k * 2.4
        r = 2.0 * (1 - u * 0.96) + 0.34
        x, z = r * math.sin(a), r * math.cos(a)
        if k % 2 == 0:
            on(ROT).rbox((0.22, 0.42, 0.22), (x, y, z), 0.03)
            on(0x6d1410).rbox((0.27, 0.06, 0.27), (x, y + 0.24, z), 0.02)
        else:
            on(GOLD).ellipsoid((x, y, z), (0.15, 0.15, 0.15), 9, 7)
    on(0x55585c).tube([(0, 14.9, 0), (0, 15.6, 0)], 0.05, seg=6)
    return t.skins


def baum_hell():
    t = Teile()
    on = t.on
    lathe(on(0xd08a45), [(1.24, 1.0), (1.24, 2.0)], 0, 0, 8)
    lathe(on(0xf0b566), [(1.24, 2.0), (1.24, 2.86), (2.6, 2.76)], 0, 0, 8)
    for q in (0, 1):  # Stern als Neonrohr, von allen Seiten zu sehen: zwei gekreuzte Umrisse
        P = []
        for k in range(11):
            a, r = TAU * k / 10, 0.95 if k % 2 == 0 else 0.4
            x = r * math.sin(a)
            P.append((x if q == 0 else 0, 16.35 + r * math.cos(a), 0 if q == 0 else x))
        on(0x4aa8ff).tube(P, 0.055, seg=5, caps=False)
    return t.skins


# -------------------------------------------------------------- Riesenrad (für Kinder)
RAD, NABE = 3.9, 5.0


def rad_gestell():
    t = Teile()
    on = t.on
    on(0x6d2320).rbox((8.6, 0.35, 3.4), (0, 0.18, 0), 0.04)
    on(0xa8713f).rbox((8.4, 0.04, 3.2), (0, 0.37, 0), 0.01)
    for sz in (-1, 1):
        for sx in (-1, 1):
            on(WEISS).tube([(sx * 2.6, 0.35, sz * 1.25), (0, NABE, sz * 0.75)], 0.09, seg=8)
        on(WEISS).tube([(-1.45, 2.4, sz * 1.02), (1.45, 2.4, sz * 1.02)], 0.05, seg=6)
        lathe_z(on(GOLD), 0, NABE, sz * 0.8, 0.26, 0.12)
    for x in [-4.1 + k * 0.82 for k in range(11)]:  # Geländer mit Durchgang vorn
        on(WEISS).tube([(x, 0.38, -1.55), (x, 1.35, -1.55)], 0.025, seg=5)
        if abs(x) > 1:
            on(WEISS).tube([(x, 0.38, 1.55), (x, 1.35, 1.55)], 0.025, seg=5)
    on(GOLD).tube([(-4.1, 1.35, -1.55), (4.1, 1.35, -1.55)], 0.035, seg=5)
    for s in (-1, 1):
        on(GOLD).tube([(s * 4.1, 1.35, 1.55), (s * 1.6, 1.35, 1.55)], 0.035, seg=5)
        on(GOLD).tube([(s * 4.1, 1.35, 1.55), (s * 4.1, 1.35, -1.55)], 0.035, seg=5)
    on(BRAUN).rbox((1.2, 2.2, 1.1), (-3.6, 1.45, 0), 0.03)  # Kasse
    on(ROT).face([(-4.35, 2.55, 0.7), (-2.85, 2.55, 0.7), (-3.6, 3.15, 0)], (0, 0.5, 1))
    on(ROT).face([(-4.35, 2.55, -0.7), (-2.85, 2.55, -0.7), (-3.6, 3.15, 0)], (0, 0.5, -1))
    on(ROT).face([(-4.35, 2.55, 0.7), (-4.35, 2.55, -0.7), (-3.6, 3.15, 0)], (-1, 0.5, 0))
    on(ROT).face([(-2.85, 2.55, 0.7), (-2.85, 2.55, -0.7), (-3.6, 3.15, 0)], (1, 0.5, 0))
    on(0x2b2521).rbox((0.7, 0.7, 0.03), (-3.6, 1.8, 0.56), 0.02)
    return t.skins


def lathe_z(skin, x, y, z, r, d):
    P = [(x + r * math.cos(TAU * k / 14), y + r * math.sin(TAU * k / 14)) for k in range(14)]
    for k in range(14):
        a, b = P[k], P[(k + 1) % 14]
        skin.face([(a[0], a[1], z - d), (b[0], b[1], z - d), (b[0], b[1], z + d), (a[0], a[1], z + d)], (a[0] - x, a[1] - y, 0))
        for e in (-1, 1):
            skin.face([(x, y, z + e * d), (a[0], a[1], z + e * d), (b[0], b[1], z + e * d)], (0, 0, e))


def rad_lauf():
    """Mitte der Nabe im Ursprung, dreht um z."""
    t = Teile()
    on = t.on
    for sz in (-0.55, 0.55):
        for r, c in ((RAD, GOLD), (RAD * 0.72, WEISS)):
            on(c).tube([(r * math.cos(TAU * k / 32), r * math.sin(TAU * k / 32), sz) for k in range(33)], 0.055, seg=6, caps=False)
        for k in range(8):
            a = TAU * k / 8
            on(WEISS).tube([(0, 0, sz), (RAD * math.cos(a), RAD * math.sin(a), sz)], 0.04, seg=6)
            m = a + TAU / 16
            on(GOLD).tube([(RAD * 0.72 * math.cos(m), RAD * 0.72 * math.sin(m), sz), (RAD * math.cos(m), RAD * math.sin(m), sz)], 0.03, seg=5)
            stern(on(GOLD), (RAD * 0.45 * math.cos(m), RAD * 0.45 * math.sin(m), sz), 0.26, 0.04)
    for k in range(8):
        a = TAU * k / 8
        on(0x8f969c).tube([(RAD * math.cos(a), RAD * math.sin(a), -0.55), (RAD * math.cos(a), RAD * math.sin(a), 0.55)], 0.035, seg=6)
    on(0x8f969c).tube([(0, 0, -0.85), (0, 0, 0.85)], 0.1, seg=8)
    return t.skins


def lauf_hell():
    t = Teile()
    for k in range(40):
        a = TAU * k / 40
        for sz in (-0.6, 0.6):
            t.on(0xffdf9a).ellipsoid((RAD * math.cos(a), RAD * math.sin(a), sz), (0.07, 0.07, 0.07), 6, 4)
    return t.skins


def gondel():
    """Hängt an der Achse im Ursprung: Schlitten mit geschwungenem Bug."""
    t = Teile()
    on = t.on
    for sz in (-1, 1):
        on(GOLD).tube([(0, 0, sz * 0.46), (0.3, -0.62, sz * 0.42)], 0.025, seg=5)
        on(GOLD).tube([(0, 0, sz * 0.46), (-0.3, -0.62, sz * 0.42)], 0.025, seg=5)
        P = [(-0.62, -0.62), (-0.55, -1.05), (0.42, -1.05), (0.62, -0.8), (0.8, -0.42), (0.6, -0.55), (0.35, -0.72)]
        on(0x5b3a86).face([(x, y, sz * 0.42) for x, y in P], (0, 0, sz))
        on(0x4a2f70).face([(x, y, sz * 0.4) for x, y in P], (0, 0, -sz))
        on(WEISS).tube([(x, y, sz * 0.43) for x, y in P + P[:1]], 0.022, seg=5, caps=False)
        stern(on(GOLD), (0.0, -0.86, sz * 0.45), 0.13, 0.02)
    for (a, b), (c, d) in (((-0.62, -0.62), (-0.55, -1.05)), ((-0.55, -1.05), (0.42, -1.05)), ((0.42, -1.05), (0.8, -0.42))):
        n = (d - b, a - c, 0)
        on(0x5b3a86).face([(a, b, -0.42), (c, d, -0.42), (c, d, 0.42), (a, b, 0.42)], (n[0], n[1], 0) if n[1] < 0 or n[0] < 0 else (1, -1, 0))
        on(0x4a2f70).face([(a, b + 0.02, -0.41), (c, d + 0.02, -0.41), (c, d + 0.02, 0.41), (a, b + 0.02, 0.41)], (0, 1, 0) if b == d else (0.7 if a < 0 else -0.7, 0.7, 0))
    on(ROT).rbox((0.34, 0.08, 0.78), (-0.34, -0.8, 0), 0.03)
    return t.skins


# -------------------------------------------------------------- Lichterbogen
BW, BH = 7.6, 5.0


def bogen():
    t = Teile()
    on = t.on
    for s in (-1, 1):
        on(BRAUN).rbox((0.7, 0.9, 0.7), (s * BW / 2, 0.45, 0), 0.03)
        on(0xa8713f).rbox((0.8, 0.07, 0.8), (s * BW / 2, 0.93, 0), 0.02)
        for a in (-0.16, 0.16):
            on(WEISS).tube([(s * (BW / 2 + a), 0.9, 0), (s * (BW / 2 + a), 3.4, 0)], 0.045, seg=6)
        girlande(on, [(s * BW / 2, 0.95, 0.06), (s * BW / 2, 3.4, 0.06)], 0.16, 4 + s)
    P = [(-BW / 2 * math.cos(math.pi * k / 20), 3.4 + (BH - 3.4) * math.sin(math.pi * k / 20), 0) for k in range(21)]
    for d in (-0.16, 0.16):
        on(WEISS).tube([(x, y + d, 0) for x, y, _ in P], 0.045, seg=6)
    girlande(on, [(x, y, 0.06) for x, y, _ in P], 0.17, 8)
    for k in (4, 7, 10, 13, 16):
        x, y, _ = P[k]
        on(0x55585c).tube([(x, y - 0.15, 0), (x, y - 0.45, 0)], 0.012, seg=4)
    return t.skins


def bogen_hell():
    t = Teile()
    for k in (4, 7, 10, 13, 16):
        x, y = -BW / 2 * math.cos(math.pi * k / 20), 3.4 + (BH - 3.4) * math.sin(math.pi * k / 20)
        stern(t.on(0xffd98a), (x, y - 0.75, 0), 0.42 if k == 10 else 0.32, 0.06)
    return t.skins


KINDS = {
    'WM-huette-1': huette(1), 'WM-huette-2': huette(2), 'WM-huette-3': huette(3, 0x9b6a44), 'WM-huette-4': huette(4), 'WM-hell-huette': hell(W, D, H), 'WM-laden-huette': laden(W, D, H),
    'WM-imbiss': imbiss, 'WM-hell-imbiss': hell(IW, ID, IH), 'WM-laden-imbiss': laden(IW, ID, IH), 'WM-gluehwein': gluehwein, 'WM-hell-gluehwein': hell(GW, GD, GH), 'WM-laden-gluehwein': laden(GW, GD, GH),
    'WM-tisch': tassentisch, 'WM-baum': baum, 'WM-hell-baum': baum_hell, 'WM-rad': rad_gestell, 'WM-rad-lauf': rad_lauf, 'WM-hell-lauf': lauf_hell, 'WM-gondel': gondel, 'WM-bogen': bogen, 'WM-hell-bogen': bogen_hell,
}


def main():
    sc = scene()
    models = {}
    for name, build in KINDS.items():
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 1500}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in build().items()})
    size = export(models, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'bonn', 'weihnacht.bin')))
    print('BONN', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})


if __name__ == '__main__':
    main()
