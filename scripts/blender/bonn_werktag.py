"""Bonner Werktag → `src/bonn/werktag.bin`: Baumaschinen, Werkzeug und Absperrungen der Tagesbaustellen und der Stadtreinigung, dazu die in Blender mit
Schlüsselbildern animierten Abläufe (Bagger, Schaufeln, Fegen, Rechen, Laubblasen, Presslufthammer, Rüttelplatte, Einweiser).
Aufgestellt und bewegt von `src/bonn/werktag.ts`.

Aufruf:  blender -b --factory-startup -P scripts/blender/bonn_werktag.py
Maß: Meter, y = 0 Boden, vorn +z. Bewegliche Teile haben ihren Drehpunkt im Ursprung; Arme zeigen bei Winkel null nach +z, positive Winkel um x senken sie.
Werkzeug: Spitze im Ursprung, Stiel nach oben (+y). Die Spuren `x y z` der Figurenabläufe sind die Lage der Spitze vor den Füßen, `kipp dreh roll` ihre Winkel
(um x, y, z), `lean` und `twist` der Oberkörper, `down` die Hocke; die Hände führt das Spiel
an die Griffpunkte (`GRIFFE` in `werktag.ts`).
"""
import math
import os
import random
import sys

import bpy  # noqa: F401
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from abschleppen import animate, sample  # noqa: E402
import abschleppen  # noqa: E402
from autos import TAU, export, make, scene  # noqa: E402
from baustelle import beam  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import lathe  # noqa: E402

FPS = abschleppen.FPS
L, S = 'LINEAR', 'SINE'
DARK, BLACK, RUBBER, STEEL, LIGHT = 0x34383d, 0x1b1d20, 0x232528, 0x8f969c, 0xd8dadb
GELB, GELB2, GLAS, ROT, WEISS = 0xe6a400, 0xb98208, 0x2d4256, 0xc4261d, 0xf0f0ec
HOLZ, ORANGE = 0xb08a58, 0xe8641c
# Arm des Baggers: Höhe und Lage des Auslegerfußes über dem Boden, Längen bis zum nächsten Drehpunkt. Dieselben Zahlen stehen in `werktag.ts` (`ARM`).
FUSS, ARM1, ARM2, KRANZ = (1.72, 0.62), 3.25, 1.75, 1.08


def rad_x(on, x, y, z, r, b, felge=GELB2):
    """Reifen quer zur Fahrtrichtung (Achse x) mit Stollen und Felge."""
    n = 18
    prof = [(-b / 2, r * 0.62), (-b / 2, r * 0.93), (-b / 2 * 0.8, r), (b / 2 * 0.8, r), (b / 2, r * 0.93), (b / 2, r * 0.62)]
    for (xa, ra), (xb, rb) in zip(prof, prof[1:]):
        for k in range(n):
            g, h = k / n * TAU, (k + 1) / n * TAU
            q = lambda xx, rr, w: (x + xx, y + rr * math.sin(w), z + rr * math.cos(w))
            on(RUBBER).face([q(xa, ra, g), q(xb, rb, g), q(xb, rb, h), q(xa, ra, h)], ((xa + xb) * 2, math.sin(g), math.cos(g)))
    for k in range(n):  # Stollen
        g = k / n * TAU
        on(BLACK).tube([(x - b * 0.42, y + r * math.sin(g), z + r * math.cos(g)), (x, y + r * math.sin(g + 0.12), z + r * math.cos(g + 0.12)), (x + b * 0.42, y + r * math.sin(g), z + r * math.cos(g))], 0.022, seg=4)
    on(felge).tube([(x - b * 0.36, y, z), (x + b * 0.36, y, z)], r * 0.62, seg=n)
    on(DARK).tube([(x - b * 0.46, y, z), (x + b * 0.46, y, z)], r * 0.26, seg=10)


def bagger_unten():
    """Fahrgestell des Mobilbaggers: vier Zwillingsreifen, Rahmen, Pratzen am Boden, Tritt, Werkzeugkasten."""
    t = Teile()
    on = t.on
    for z in (-1.3, 1.3):
        for s in (-1, 1):
            rad_x(on, s * 0.98, 0.47, z, 0.47, 0.44)
        on(DARK).tube([(-0.8, 0.47, z), (0.8, 0.47, z)], 0.1, seg=8)
    on(DARK).rbox((1.05, 0.3, 3.5), (0, 0.72, 0), 0.05)
    on(GELB).rbox((1.5, 0.16, 1.25), (0, 0.86, 0), 0.05)
    lathe(on(BLACK), [(0.55, 0.92), (0.55, KRANZ)], seg=20)
    for s in (-1, 1):
        on(DARK).rbox((0.34, 0.36, 1.1), (s * 1.0, 0.66, 0), 0.03)
        for k in range(2):
            on(STEEL).rbox((0.12, 0.03, 0.5), (s * 1.2, 0.42 + 0.25 * k, 0), 0.008)
        beam(on(GELB), (s * 0.35, 0.62, -2.0), (s * 1.12, 0.2, -2.08), 0.14, 0.18)  # Pratzen
        on(DARK).rbox((0.42, 0.06, 0.34), (s * 1.16, 0.05, -2.08), 0.02)
        on(LIGHT).tube([(s * 0.55, 0.85, -2.02), (s * 1.08, 0.3, -2.06)], 0.035, seg=6)
    beam(on(GELB), (-1.1, 0.36, 2.12), (1.1, 0.36, 2.12), 0.07, 0.5)  # Räumschild
    for s in (-1, 1):
        beam(on(DARK), (s * 0.4, 0.62, 1.7), (s * 0.4, 0.4, 2.1), 0.1, 0.12)
        on('licht').rbox((0.12, 0.09, 0.03), (s * 0.85, 0.72, 1.95), 0.01)
        on(DARK).tube([(s * 0.85, 0.5, 1.95), (s * 0.85, 0.72, 1.93)], 0.02, seg=5)
    return t.skins


def bagger_oben():
    """Oberwagen, Drehkranz im Ursprung (y = 0 ist die Oberkante des Fahrgestells): Kabine links, Motorhaube, rundes Heck, Warnstreifen, Rundumleuchte."""
    t = Teile()
    on = t.on
    rows = []
    for y, k in ((0.05, 0.97), (0.12, 1.0), (0.62, 1.0), (0.86, 0.95), (0.96, 0.84)):
        rows.append([(1.16 * k * math.cos(a), y, -0.62 - 1.0 * k * math.sin(a)) for a in [math.pi * j / 14 for j in range(15)]])
    on(GELB).grid(rows, lambda p: (p[0], 0.1, p[2] + 0.62))
    on(GELB).face(rows[-1], (0, 1, 0))
    on(DARK).face(rows[0], (0, -1, 0))
    band = [[(1.168 * math.cos(a), y, -0.62 - 1.008 * math.sin(a)) for a in [math.pi * j / 28 for j in range(29)]] for y in (0.2, 0.36)]
    for j in range(28):  # rot-weißer Warnstreifen am Heck
        on(ROT if (j // 2) % 2 else WEISS).face([band[0][j], band[0][j + 1], band[1][j + 1], band[1][j]], (band[0][j][0], 0, band[0][j][2] + 0.62))
    on(GELB).rbox((2.3, 0.14, 1.5), (0, 0.1, 0.1), 0.05)
    on(GELB).rbox((0.95, 0.72, 1.35), (0.66, 0.5, 0.02), 0.08)
    for k in range(6):
        on(BLACK).rbox((0.012, 0.03, 0.7), (1.146, 0.42 + k * 0.055, -0.1), 0)
        on(BLACK).rbox((0.7, 0.026, 0.012), (0, 0.5 + k * 0.05, -1.6), 0)
    on(DARK).tube([(0.75, 0.9, -0.75), (0.75, 1.22, -0.75), (0.75, 1.3, -0.84)], 0.045, seg=8)
    for a in ((1.1, 0.95, -0.55), (1.1, 0.95, 0.55)):
        on(DARK).tube([(a[0], 0.86, a[2]), (a[0], 1.22, a[2])], 0.016, seg=5)
    on(DARK).tube([(1.1, 1.22, -0.55), (1.1, 1.22, 0.55)], 0.016, seg=5)
    cx, w, z0, z1, y0, y1 = -0.66, 0.92, -0.62, 0.92, 0.2, 1.86
    for x in (cx - w / 2, cx + w / 2):
        for z, zt in ((z0, z0 + 0.05), (z1, z1 - 0.22), (0.1, 0.1)):
            beam(on(DARK), (x, y0, z), (x, y1, zt), 0.06, 0.06)
        on(GLAS).face([(x, 0.62, z0), (x, 0.62, z1 - 0.05), (x, y1, z1 - 0.22), (x, y1, z0 + 0.05)], (x - cx, 0, 0))
        on(GELB).rbox((0.05, 0.44, z1 - z0), (x, 0.4, (z0 + z1) / 2), 0.015)
    on(GLAS).face([(cx - w / 2, 0.5, z1), (cx + w / 2, 0.5, z1), (cx + w / 2, y1, z1 - 0.22), (cx - w / 2, y1, z1 - 0.22)], (0, 0.1, 1))
    on(GLAS).face([(cx - w / 2, 0.9, z0), (cx + w / 2, 0.9, z0), (cx + w / 2, y1, z0 + 0.05), (cx - w / 2, y1, z0 + 0.05)], (0, 0, -1))
    on(GELB).rbox((w, 0.3, 0.06), (cx, 0.36, z1), 0.02)
    on(GELB).rbox((w + 0.12, 0.1, 1.56), (cx, y1 + 0.05, 0.1), 0.04)
    on(BLACK).tube([(cx + 0.12, 0.62, z1 + 0.02), (cx - 0.2, 1.5, z1 - 0.12)], 0.012, seg=4)
    # Fahrer: Sitz, Oberkörper in Orange, Helm
    on(DARK).rbox((0.5, 0.75, 0.14), (cx, 0.95, -0.28), 0.05)
    on(ORANGE).rbox((0.42, 0.56, 0.26), (cx, 0.98, -0.06), 0.1)
    on(0xd9a07c).ellipsoid((cx, 1.42, 0.0), (0.1, 0.13, 0.11), 10, 7)
    lathe(on(WEISS), [(0.15, 1.46), (0.145, 1.53), (0.09, 1.6), (0.0, 1.62)], cx, -0.01, 12)
    for s in (-1, 1):
        on(ORANGE).tube([(cx + s * 0.22, 1.18, -0.06), (cx + s * 0.3, 0.92, 0.08), (cx + s * 0.24, 0.9, 0.36)], 0.06, seg=6)
        on(DARK).tube([(cx + s * 0.24, 0.7, 0.4), (cx + s * 0.24, 0.92, 0.4)], 0.02, seg=5)
    for x in (cx - 0.34, cx + 0.34):
        on(DARK).rbox((0.15, 0.11, 0.08), (x, y1 + 0.15, 0.74), 0.02)
        on('licht').rbox((0.12, 0.08, 0.01), (x, y1 + 0.15, 0.785), 0.003)
    on(DARK).tube([(cx, y1 + 0.1, -0.45), (cx, y1 + 0.16, -0.45)], 0.075, seg=10)
    on('rundum').ellipsoid((cx, y1 + 0.24, -0.45), (0.07, 0.1, 0.07), 10, 6)
    # Lagerbock des Auslegers
    for s in (-1, 1):
        on(GELB).face([(s * 0.16, 0.12, 0.2), (s * 0.16, 0.12, 0.95), (s * 0.16, FUSS[0] - KRANZ + 0.14, FUSS[1] + 0.14), (s * 0.16, FUSS[0] - KRANZ + 0.14, FUSS[1] - 0.14)], (s, 0, 0))
    on(STEEL).tube([(-0.2, FUSS[0] - KRANZ, FUSS[1]), (0.2, FUSS[0] - KRANZ, FUSS[1])], 0.09, seg=10)
    return t.skins


def kasten(on, pts, breite, mat):
    """Kastenträger entlang z mit wechselnder Höhe: pts = (z, y Mitte, Höhe)."""
    for (za, ya, ha), (zb, yb, hb) in zip(pts, pts[1:]):
        w = breite / 2
        on(mat).face([(-w, ya + ha / 2, za), (w, ya + ha / 2, za), (w, yb + hb / 2, zb), (-w, yb + hb / 2, zb)], (0, 1, 0))
        on(mat).face([(-w, ya - ha / 2, za), (w, ya - ha / 2, za), (w, yb - hb / 2, zb), (-w, yb - hb / 2, zb)], (0, -1, 0))
        for s in (-1, 1):
            on(mat).face([(s * w, ya - ha / 2, za), (s * w, ya + ha / 2, za), (s * w, yb + hb / 2, zb), (s * w, yb - hb / 2, zb)], (s, 0, 0))
    for (z, y, h), e in ((pts[0], -1), (pts[-1], 1)):
        on(mat).face([(-breite / 2, y - h / 2, z), (breite / 2, y - h / 2, z), (breite / 2, y + h / 2, z), (-breite / 2, y + h / 2, z)], (0, 0, e))


def ausleger():
    t = Teile()
    on = t.on
    kasten(on, [(-0.12, 0, 0.22), (0.5, 0.2, 0.34), (1.35, 0.5, 0.46), (1.8, 0.52, 0.42), (2.7, 0.24, 0.3), (ARM1 + 0.1, 0, 0.22)], 0.26, GELB)
    on(STEEL).tube([(-0.17, 0, ARM1), (0.17, 0, ARM1)], 0.09, seg=10)
    for s in (-1, 1):
        on(DARK).tube([(s * 0.16, 0.16, 0.2), (s * 0.16, 0.74, 1.5), (s * 0.16, 0.48, 2.5), (s * 0.15, 0.2, ARM1 - 0.1)], 0.02, seg=5)
        on(DARK).rbox((0.05, 0.16, 0.2), (s * 0.14, 0.32, 1.3), 0.02)
    beam(on(DARK), (0, 0.66, 1.45), (0, 0.84, 1.6), 0.12, 0.16)
    on('licht').rbox((0.1, 0.08, 0.02), (-0.18, 0.62, 1.6), 0.005)
    return t.skins


def stiel():
    t = Teile()
    on = t.on
    kasten(on, [(-0.55, 0.2, 0.14), (-0.1, 0.06, 0.36), (0.4, 0.03, 0.3), (ARM2 + 0.08, 0, 0.17)], 0.2, GELB)
    on(STEEL).tube([(-0.14, 0, ARM2), (0.14, 0, ARM2)], 0.07, seg=10)
    beam(on(DARK), (0, 0.16, 0.25), (0, 0.18, 0.95), 0.12, 0.12)  # Löffelzylinder
    on(LIGHT).tube([(0, 0.18, 0.9), (0, 0.17, ARM2 - 0.32)], 0.032, seg=6)
    for s in (-1, 1):
        beam(on(DARK), (s * 0.09, 0.17, ARM2 - 0.32), (s * 0.09, 0.0, ARM2 - 0.05), 0.03, 0.06)
    return t.skins


LOEFFEL = [(0.16, -0.06), (0.24, 0.2), (0.12, 0.52), (-0.1, 0.68), (-0.36, 0.7), (-0.62, 0.52)]


def loeffel(erde):
    """Tieflöffel, 0,8 m breit: Drehpunkt im Ursprung, Zähne zeigen zurück zum Bagger; `erde` ist nur die Füllung."""
    def bau():
        t = Teile()
        on = t.on
        w = 0.4
        if erde:
            r = random.Random(4)
            rows = [[(x * (w - 0.03), 0.02 - 0.12 * (1 - x * x) * (1 - v * v) * -1.0 - 0.6 * (v * 0.5 + 0.5) + r.uniform(-0.03, 0.03), 0.06 + 0.5 * (v * 0.5 + 0.5) + r.uniform(-0.03, 0.03)) for x in (-1, -0.6, -0.2, 0.2, 0.6, 1)] for v in (-1, -0.5, 0, 0.5, 1)]
            on(0x6a5138).grid(rows, (0, -0.4, -1))
            on(0x5c452f).grid([[(p[0] * 0.96, p[1] * 0.98, p[2] + 0.05) for p in row] for row in rows], (0, 0.4, 1))
            for k in range(14):
                x, v = r.uniform(-0.8, 0.8) * w, r.uniform(-0.8, 0.8)
                on(0x7a6248 if k % 3 else 0x8d8a83).ellipsoid((x, -0.24 - 0.28 * v, 0.24 + 0.24 * v), (0.05, 0.045, 0.05), 6, 4)
            return t.skins
        for x0, m, k in ((w, DARK, 1), (w - 0.02, BLACK, -1)):
            for (ya, za), (yb, zb) in zip(LOEFFEL, LOEFFEL[1:]):
                out = ((ya + yb) / 2 + 0.2, (za + zb) / 2 - 0.2)
                on(m).face([(-x0, ya, za), (x0, ya, za), (x0, yb, zb), (-x0, yb, zb)], (0, out[0] * k, out[1] * k))
        for s in (-1, 1):
            for d, m in ((0, DARK), (0.012, BLACK)):
                on(m).face([(s * (w - d), y, z) for y, z in LOEFFEL], (s if d == 0 else -s, 0, 0))
            beam(on(DARK), (s * 0.12, 0.0, 0.0), (s * 0.12, 0.2, 0.12), 0.04, 0.16)
        for k in range(5):  # Zähne
            x = -0.34 + k * 0.17
            beam(on(STEEL), (x, -0.58, 0.55), (x, -0.76, 0.38), 0.07, 0.035)
        return t.skins
    return bau


def zylinder(kolben):
    """Hydraulikzylinder entlang +z, Länge 1: Rohr oder blanke Stange (das Spiel streckt sie)."""
    def bau():
        t = Teile()
        if kolben:
            t.on(LIGHT).tube([(0, 0, 0), (0, 0, 1)], 0.036, seg=8)
        else:
            t.on(DARK).tube([(0, 0, 0), (0, 0, 1)], 0.065, seg=10)
        return t.skins
    return bau


def walze(bandage):
    """Tandemwalze, 2,6 m lang: Rahmen mit Fahrerstand und Überrollbügel; `bandage` ist eine der beiden Stahlwalzen (Achse x im Ursprung)."""
    def bau():
        t = Teile()
        on = t.on
        if bandage:
            n = 28
            for k in range(n):
                g, h = k / n * TAU, (k + 1) / n * TAU
                q = lambda x, r, w: (x, r * math.sin(w), r * math.cos(w))
                on(0xa9adb0 if k % 7 else 0x8d9194).face([q(-0.6, 0.36, g), q(0.6, 0.36, g), q(0.6, 0.36, h), q(-0.6, 0.36, h)], (0, math.sin(g), math.cos(g)))
                for s in (-1, 1):
                    on(GELB2 if k % 7 else DARK).face([q(s * 0.6, 0.36, g), q(s * 0.6, 0.36, h), q(s * 0.55, 0.1, h), q(s * 0.55, 0.1, g)], (s, 0, 0))
            return t.skins
        for z in (-0.88, 0.88):
            for s in (-1, 1):
                beam(on(GELB), (s * 0.68, 0.36, z), (s * 0.68, 0.92, z * 0.9), 0.07, 0.26)
            on(GELB).rbox((1.44, 0.2, 0.86), (0, 0.9, z), 0.06)
            on(DARK).rbox((1.2, 0.05, 0.05), (0, 0.6, z + (0.36 if z > 0 else -0.36)), 0.01)
        on(DARK).rbox((0.5, 0.4, 0.9), (0, 0.72, 0), 0.05)
        on(GELB).rbox((1.24, 0.36, 0.72), (0, 1.12, 0.82), 0.09)
        for k in range(5):
            on(BLACK).rbox((0.8, 0.03, 0.012), (0, 1.0 + k * 0.055, 1.185), 0)
        on(DARK).rbox((1.25, 0.05, 0.85), (0, 1.0, -0.3), 0.01)
        on(BLACK).rbox((0.5, 0.12, 0.46), (0, 1.43, -0.55), 0.05)
        on(DARK).rbox((0.36, 0.36, 0.34), (0, 1.2, -0.55), 0.03)
        on(BLACK).rbox((0.48, 0.44, 0.1), (0, 1.7, -0.78), 0.04)
        beam(on(DARK), (0, 1.1, 0.42), (0, 1.74, 0.04), 0.14, 0.1)
        on(BLACK).tube([(0.19 * math.cos(k / 14 * TAU), 1.78 + 0.09 * math.sin(k / 14 * TAU), 0.0 - 0.16 * math.sin(k / 14 * TAU)) for k in range(15)], 0.016, seg=5, caps=False)
        for s in (-1, 1):
            on(DARK).tube([(s * 0.6, 1.0, -0.95), (s * 0.6, 2.53, -0.9), (s * 0.55, 2.6, -0.6)], 0.035, seg=7)
            on('licht').rbox((0.16, 0.1, 0.03), (s * 0.4, 1.14, 1.19), 0.01)
            on('ruecklicht').rbox((0.1, 0.07, 0.03), (s * 0.55, 0.92, -1.32), 0.01)
        on(GELB).rbox((1.3, 0.07, 1.3), (0, 2.64, -0.25), 0.03)
        for s in (-1, 1):
            on(DARK).tube([(s * 0.55, 1.28, 0.55), (s * 0.55, 2.62, 0.3)], 0.03, seg=6)
        on(DARK).tube([(0.4, 2.66, -0.7), (0.4, 2.74, -0.7)], 0.07, seg=10)
        on('rundum').ellipsoid((0.4, 2.81, -0.7), (0.065, 0.09, 0.065), 10, 6)
        for j in range(8):
            on(ROT if j % 2 else WEISS).rbox((0.17, 0.12, 0.01), (-0.6 + j * 0.171, 0.92, -1.315), 0)
        return t.skins
    return bau


def stange(on, y0, y1, r=0.016, mat=HOLZ):
    on(mat).tube([(0, y0, 0), (0, y1, 0)], r, seg=7)


def schaufel():
    """Schaufel: Blatt unten nach vorn gewölbt, Stiel 1,35 m."""
    t = Teile()
    on = t.on
    rows = [[(x * w, y, 0.05 * x * x + z) for x in (-1, -0.5, 0, 0.5, 1)] for y, w, z in ((0.0, 0.06, 0.03), (0.08, 0.115, 0.015), (0.2, 0.125, 0.0), (0.29, 0.1, 0.0), (0.33, 0.03, 0.0))]
    on(STEEL).grid(rows, (0, 0, 1))
    on(DARK).grid([[(a, b, c - 0.006) for a, b, c in r] for r in rows], (0, 0, -1))
    stange(on, 0.3, 1.38)
    on(DARK).tube([(0, 0.26, 0), (0, 0.46, 0)], 0.021, seg=7)
    return t.skins


def erdklumpen():
    """Eine Schaufel voll, sitzt auf dem Blatt."""
    t = Teile()
    r = random.Random(9)
    for k in range(9):
        t.on((0x6a5138, 0x7a6248, 0x5c452f)[k % 3]).ellipsoid((r.uniform(-0.08, 0.08), 0.15 + r.uniform(-0.08, 0.1), 0.05 + r.uniform(0, 0.05)), (0.055, 0.05, 0.045), 6, 4)
    return t.skins


def besen():
    """Straßenbesen: Querholz mit Borsten, Stiel schräg im Rücken (der Besen fegt quer, die Borsten zeigen nach unten)."""
    t = Teile()
    on = t.on
    on(0x9a3b22).rbox((0.46, 0.05, 0.075), (0, 0.12, 0), 0.012)
    for k in range(15):
        for z in (-0.024, 0.0, 0.024):
            x = -0.21 + k * 0.03
            on(0xc9782a if (k + int(z * 100)) % 2 else 0xb0641e).tube([(x, 0.1, z), (x * 1.06, 0.0, z * 1.6)], 0.011, seg=4)
    stange(on, 0.12, 1.5, 0.014)
    return t.skins


def rechen():
    """Asphaltrechen (Lute): Aluschild mit Zähnen, langer Stiel."""
    t = Teile()
    on = t.on
    on(LIGHT).rbox((0.8, 0.09, 0.014), (0, 0.06, 0), 0.004)
    for k in range(17):
        on(STEEL).rbox((0.01, 0.05, 0.012), (-0.38 + k * 0.0475, 0.02, 0), 0)
    for s in (-1, 1):
        on(LIGHT).tube([(s * 0.2, 0.08, 0), (0, 0.34, 0)], 0.01, seg=5)
    stange(on, 0.28, 1.95, 0.015, LIGHT)
    return t.skins


def hammer(meissel):
    """Drucklufthammer: Gehäuse mit Griffen, Schlauchanschluss; `meissel` ist nur der Meißel (bewegt sich im Takt)."""
    def bau():
        t = Teile()
        on = t.on
        if meissel:
            on(STEEL).tube([(0, 0.0, 0), (0, 0.05, 0), (0, 0.5, 0)], lambda u: 0.006 + 0.016 * min(1, u * 3), seg=6)
            return t.skins
        lathe(on(GELB), [(0.0, 0.42), (0.045, 0.42), (0.05, 0.5), (0.075, 0.56), (0.08, 0.86), (0.06, 0.94), (0.0, 0.95)], 0, 0, 12)
        for y in (0.6, 0.66, 0.72):
            lathe(on(DARK), [(0.079, y), (0.086, y + 0.015), (0.079, y + 0.03)], 0, 0, 12)
        on(DARK).rbox((0.16, 0.09, 0.09), (0, 0.98, 0), 0.03)
        on(DARK).tube([(-0.28, 1.03, 0), (0.28, 1.03, 0)], 0.017, seg=7)
        for s in (-1, 1):
            on(BLACK).tube([(s * 0.15, 1.03, 0), (s * 0.29, 1.03, 0)], 0.024, seg=7)
        on(STEEL).tube([(0, 0.9, 0.06), (0, 0.92, 0.15)], 0.02, seg=6)
        return t.skins
    return bau


def ruettelplatte():
    """Rüttelplatte: Platte, Motor, Griffbügel nach hinten (Griff bei y 0,98, z −0,98)."""
    t = Teile()
    on = t.on
    on(GELB).rbox((0.5, 0.05, 0.62), (0, 0.045, 0), 0.015)
    on(DARK).grid([[(x, y, z) for x in (-0.25, 0.25)] for y, z in ((0.03, 0.3), (0.09, 0.38), (0.16, 0.4))], (0, -0.5, 1))
    on(DARK).rbox((0.36, 0.08, 0.4), (0, 0.13, 0), 0.02)
    on(ROT).rbox((0.32, 0.26, 0.3), (0, 0.33, 0.05), 0.05)
    on(BLACK).tube([(-0.17, 0.34, 0.05), (-0.22, 0.34, 0.05)], 0.09, seg=12)
    on(LIGHT).rbox((0.12, 0.08, 0.16), (0.12, 0.49, 0.05), 0.02)
    on(BLACK).rbox((0.2, 0.07, 0.16), (-0.05, 0.49, 0.05), 0.02)
    for s in (-1, 1):
        on(DARK).tube([(s * 0.2, 0.14, -0.2), (s * 0.2, 0.5, -0.45), (s * 0.24, 0.98, -0.95)], 0.017, seg=6)
    on(BLACK).tube([(-0.25, 0.98, -0.97), (0.25, 0.98, -0.97)], 0.02, seg=7)
    return t.skins


def laubblaeser():
    """Rohr des Laubbläsers: Düse im Ursprung (bläst nach unten), Griff am Rohr."""
    t = Teile()
    on = t.on
    on(BLACK).tube([(0, 0.0, 0), (0, 0.3, 0), (0, 0.98, 0)], lambda u: 0.05 - 0.008 * u, seg=9)
    on(0xd9631c).tube([(0, 0.62, 0), (0, 0.72, 0)], 0.05, seg=9)
    on(DARK).tube([(0, 0.86, 0.03), (0, 0.9, 0.12), (0, 1.0, 0.12)], 0.018, seg=6)
    for k in range(5):
        on(DARK).tube([(0, 0.98 + k * 0.03, 0), (0, 0.995 + k * 0.03, 0)], 0.052, seg=9)
    return t.skins


def blaeserruecken():
    """Motor des Laubbläsers auf dem Rücken (Ursprung zwischen den Schulterblättern, −z nach hinten), mit Tragegurten."""
    t = Teile()
    on = t.on
    on(DARK).rbox((0.32, 0.42, 0.05), (0, -0.05, -0.14), 0.02)
    on(0xd9631c).rbox((0.32, 0.3, 0.18), (0, -0.02, -0.25), 0.07)
    on(BLACK).tube([(0.0, -0.05, -0.34), (0.0, -0.05, -0.37)], 0.12, seg=14)
    on(WEISS).rbox((0.26, 0.12, 0.16), (0, -0.23, -0.24), 0.04)
    on(BLACK).tube([(0.12, -0.12, -0.25), (0.26, -0.18, -0.16), (0.3, -0.24, 0.02)], 0.045, seg=8)
    for s in (-1, 1):
        on(DARK).tube([(s * 0.12, 0.14, -0.12), (s * 0.14, 0.2, 0.0), (s * 0.13, 0.08, 0.13), (s * 0.15, -0.18, 0.1), (s * 0.15, -0.22, -0.12)], 0.018, seg=5)
    return t.skins


def fahne():
    """Warnflagge des Einweisers, Stab nach oben."""
    t = Teile()
    on = t.on
    stange(on, 0.0, 0.85, 0.012)
    for f in (1, -1):
        rows = [[(0.012 * f + 0.02 * math.sin(u * 5), 0.42 + 0.42 * v, u * 0.5) for u in [k / 6 for k in range(7)]] for v in (0, 0.5, 1)]
        for a, m in ((0, ROT), (1, WEISS)):
            on(m).grid(rows[a:a + 2], (f, 0, 0))
    return t.skins


def karre():
    """Kehrkarren der Handreinigung: zwei Tonnen auf Rädern, Bügel, Besen und Schaufel eingesteckt."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        lathe(on(ORANGE), [(0.0, 0.2), (0.18, 0.2), (0.22, 0.86), (0.235, 0.88), (0.235, 0.92), (0.0, 0.92)], s * 0.25, 0.0, 14)
        lathe(on(BLACK), [(0.2, 0.921), (0.0, 0.921)], s * 0.25, 0.0, 14)
        rad_x(on, s * 0.46, 0.2, -0.05, 0.2, 0.07, STEEL)
        on(DARK).tube([(s * 0.36, 0.24, 0.2), (s * 0.4, 0.24, -0.28), (s * 0.3, 1.0, -0.52)], 0.016, seg=6)
    on(DARK).tube([(-0.44, 0.2, -0.05), (0.44, 0.2, -0.05)], 0.018, seg=6)
    on(DARK).tube([(-0.3, 1.0, -0.52), (0.3, 1.0, -0.52)], 0.02, seg=6)
    on(DARK).tube([(-0.36, 0.24, 0.2), (0.36, 0.24, 0.2)], 0.016, seg=6)
    on(HOLZ).tube([(0.0, 0.3, 0.14), (0.04, 1.5, 0.05)], 0.014, seg=6)
    return t.skins


def kompressor():
    """Baukompressor auf Anhänger: Haube, Lüftungsgitter, Deichsel, Schlauchtrommel (Anschluss bei x 0,75, y 0,5, z −0,7)."""
    t = Teile()
    on = t.on
    rows = [[(x * 0.68 * k, y, z * 0.95 * (0.96 if k < 1 else 1)) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))] for y, k in ((0.42, 1), (0.95, 1), (1.18, 0.9), (1.24, 0.75))]
    on(GELB).grid(rows, lambda p: (p[0], 0.1, p[2]))
    on(GELB).face(rows[-1][:4], (0, 1, 0))
    on(DARK).rbox((1.3, 0.1, 1.86), (0, 0.4, 0), 0.02)
    for s in (-1, 1):
        rad_x(on, s * 0.8, 0.3, -0.05, 0.3, 0.16, LIGHT)
        on(DARK).grid([[(s * x, 0.32 + 0.36 * math.sin(g), -0.05 + 0.36 * math.cos(g)) for x in (0.7, 0.9)] for g in [math.pi * k / 8 for k in range(9)]], lambda p: (0, p[1] - 0.3, p[2] + 0.05))
        for k in range(6):
            on(BLACK).rbox((0.012, 0.03, 0.8), (s * 0.684, 0.62 + k * 0.05, 0.2), 0)
    on(BLACK).tube([(0.3, 1.22, 0.5), (0.3, 1.36, 0.5)], 0.05, seg=8)
    on(DARK).tube([(0, 0.4, 0.9), (0, 0.42, 1.8)], 0.045, seg=7)
    on(STEEL).ellipsoid((0, 0.46, 1.84), (0.06, 0.06, 0.08), 8, 5)
    on(DARK).tube([(0.12, 0.0, 1.5), (0.12, 0.55, 1.5)], 0.025, seg=6)
    lathe(on(BLACK), [(0.0, 0.0), (0.1, 0.0), (0.1, 0.05), (0.0, 0.05)], 0.12, 1.5, 10)
    for s in (-1, 1):
        on('ruecklicht').rbox((0.12, 0.08, 0.02), (s * 0.5, 0.5, -0.96), 0.01)
        on(STEEL).tube([(s * 0.3, 0.52, -0.95), (s * 0.3, 0.52, -1.02)], 0.03, seg=7)
    return t.skins


def graben(lang=4.2, breit=1.0):
    """Aufgebrochene Fahrbahn: gesägte Kante, dunkle Tiefe, Asphaltbrocken und Erde am Rand (liegt flach auf der Straße)."""
    t = Teile()
    on = t.on
    r = random.Random(21)
    a, b = breit / 2, lang / 2
    ring = lambda k, y, j=0.0: [(x * (a - k) + r.uniform(-j, j), y, z * (b - k) + r.uniform(-j, j)) for x, z in ((-1, -1), (0, -1), (1, -1), (1, -0.5), (1, 0), (1, 0.5), (1, 1), (0, 1), (-1, 1), (-1, 0.5), (-1, 0), (-1, -0.5))]
    rs = [ring(-0.1, 0.012), ring(0.0, 0.016), ring(0.05, 0.02), ring(0.14, 0.022, 0.02), ring(0.26, 0.024, 0.03)]
    for (p, q), m in zip(zip(rs, rs[1:]), (0x6f6c66, 0x24262a, 0x4d3b29, 0x2b2118)):
        for k in range(12):
            on(m).face([p[k], p[(k + 1) % 12], q[(k + 1) % 12], q[k]], (0, 1, 0))
    on(0x120e0b).face(rs[-1], (0, 1, 0))
    on(0xd9731f).tube([(-0.12, 0.032, -b + 0.4), (-0.1, 0.032, b - 0.35)], 0.05, seg=6)  # freigelegtes Rohr
    for k in range(46):
        s = r.choice((-1, 1))
        x, z = s * (a + r.uniform(0.02, 0.28)), r.uniform(-b, b)
        q = r.uniform(0.02, 0.075)
        on((0x3a3c40, 0x5c452f, 0x6a5138, 0x8a867d)[k % 4]).ellipsoid((x, q * 0.5, z), (q * 1.3, q * 0.8, q), 6, 4)
    return t.skins


def aushub():
    """Haufen Aushub mit Asphaltbrocken, 2,2 m breit, 0,85 m hoch."""
    t = Teile()
    on = t.on
    r = random.Random(5)
    n, m = 18, 6
    h = lambda u: 0.85 * (1 - u) ** 1.15
    P = [[(1.1 * u * math.cos(k / n * TAU) * (1 + 0.1 * math.sin(k * 1.7)), max(0.0, h(u) + (r.uniform(-0.05, 0.05) if 0 < u < 1 else 0)), 1.2 * u * math.sin(k / n * TAU) * (1 + 0.1 * math.cos(k * 2.3))) for k in range(n)] for u in [j / m for j in range(m + 1)]]
    for j in range(m):
        for k in range(n):
            on(r.choice((0x6a5138, 0x6d543a, 0x674e36))).face([P[j][k], P[j][(k + 1) % n], P[j + 1][(k + 1) % n], P[j + 1][k]], (P[j + 1][k][0], 0.8, P[j + 1][k][2]))
    for k in range(34):
        u, w = r.uniform(0.25, 1.05), r.uniform(0, TAU)
        q = r.uniform(0.04, 0.12)
        on((0x3a3c40, 0x8a867d, 0x5c452f)[k % 3]).rbox((q * 1.7, q, q * 1.3), (1.1 * u * math.cos(w), h(min(1, u)) + q * 0.3, 1.2 * u * math.sin(w)), q * 0.25, r.uniform(-0.6, 0.6))
    return t.skins


def deckschicht():
    """Frische Asphaltdecke, 2,6 × 11 m, mit gerader Naht und feuchter Glanzkante."""
    t = Teile()
    r = random.Random(3)
    nx, nz = 5, 22
    for i in range(nx):
        for j in range(nz):
            P = [(-1.3 + 2.6 * a / nx, 0.018, -5.5 + 11 * b / nz) for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]
            t.on((0x2b2c2e, 0x303133, 0x27282a)[r.randrange(3)]).face(P, (0, 1, 0))
    for s in (-1, 1):
        t.on(0x1c1d1f).face([(s * 1.3, 0.02, -5.5), (s * 1.34, 0.02, -5.5), (s * 1.34, 0.02, 5.5), (s * 1.3, 0.02, 5.5)], (0, 1, 0))
    return t.skins


def rohre():
    """Orange Kanalrohre auf Kanthölzern."""
    t = Teile()
    on = t.on
    for z in (-0.9, 0.9):
        on(HOLZ).rbox((1.2, 0.08, 0.1), (0, 0.04, z), 0.01)
    for x, y in ((-0.42, 0), (-0.14, 0), (0.14, 0), (0.42, 0), (-0.28, 1), (0, 1), (0.28, 1), (-0.14, 2), (0.14, 2)):
        yy = 0.21 + y * 0.235
        on(0xd9731f).tube([(x, yy, -1.5), (x, yy, 1.35)], 0.125, seg=12, caps=False)
        on(0xc4631a).tube([(x, yy, 1.35), (x, yy, 1.5)], 0.14, seg=12, caps=False)
        for z, e in ((-1.5, -1), (1.5, 1)):
            on(BLACK).face([(x + 0.118 * math.cos(k / 12 * TAU), yy + 0.118 * math.sin(k / 12 * TAU), z - e * 0.03) for k in range(12)], (0, 0, e))
    for z in (-0.6, 0.7):
        on(BLACK).tube([(-0.56, 0.16, z), (-0.4, 0.56, z), (-0.16, 0.81, z), (0.16, 0.81, z), (0.4, 0.56, z), (0.56, 0.16, z)], 0.012, seg=4)
    return t.skins


def trommel():
    """Kabeltrommel aus Holz mit orangem Leerrohr."""
    t = Teile()
    on = t.on
    n = 20
    for s in (-1, 1):
        for e in (0, 1):
            x = s * (0.36 + 0.05 * e)
            on(HOLZ if e else 0x8f6c42).face([(x, 0.7 + 0.7 * math.cos(k / n * TAU), 0.7 * math.sin(k / n * TAU)) for k in range(n)], (s if e else -s, 0, 0))
        for k in range(n):
            g, h = k / n * TAU, (k + 1) / n * TAU
            on(0x8f6c42).face([(s * 0.36, 0.7 + 0.7 * math.cos(g), 0.7 * math.sin(g)), (s * 0.41, 0.7 + 0.7 * math.cos(g), 0.7 * math.sin(g)), (s * 0.41, 0.7 + 0.7 * math.cos(h), 0.7 * math.sin(h)), (s * 0.36, 0.7 + 0.7 * math.cos(h), 0.7 * math.sin(h))], (0, math.cos(g), math.sin(g)))
        on(DARK).tube([(s * 0.41, 0.7, 0), (s * 0.425, 0.7, 0)], 0.09, seg=8)
        for z in (-0.72, 0.72):
            on(HOLZ).rbox((0.2, 0.12, 0.16), (s * 0.38, 0.06, z * 0.42 * 1.4), 0.02)
    for k in range(6):
        on(0xd9731f if k % 2 else 0xc4631a).tube([(-0.35 + k * 0.12, 0.7, 0), (-0.25 + k * 0.12, 0.7, 0)], 0.46, seg=16)
    on(0xd9731f).tube([(0.1, 0.26, 0.42), (0.1, 0.06, 0.9), (0.0, 0.04, 1.7), (-0.2, 0.04, 2.6)], 0.05, seg=6)
    return t.skins


def kappen(P, y, s):
    """Vieleck (x, y) an der Höhe y abschneiden; s = 1 behält oben, −1 unten."""
    q = []
    for (xa, ya), (xb, yb) in zip(P, P[1:] + P[:1]):
        if (ya - y) * s >= 0:
            q.append((xa, ya))
        if (ya - y) * (yb - y) < 0:
            q.append((xa + (xb - xa) * (y - ya) / (yb - ya), y))
    return q


def bake(licht):
    """Leitbake (Zeichen 605) auf Fußplatte: schräge rot-weiße Streifen, Warnleuchte oben; `licht` ist nur die Leuchte."""
    def bau():
        t = Teile()
        on = t.on
        if licht:
            on('blitz').tube([(0, 1.2, -0.03), (0, 1.2, 0.03)], 0.085, seg=14)
            return t.skins
        on(RUBBER).rbox((0.4, 0.09, 0.8), (0, 0.045, 0), 0.02)
        on(GELB).rbox((0.2, 0.03, 0.1), (0, 0.1, 0), 0.01)
        on(DARK).tube([(0, 0.05, 0), (0, 0.2, 0)], 0.03, seg=6)
        w, y0, y1 = 0.125, 0.14, 1.12
        for e in (-1, 1):
            z = e * 0.018
            on(WEISS).face([(-w, y0, z), (w, y0, z), (w, y1, z), (-w, y1, z)], (0, 0, e))
            for k in range(-1, 5):  # Schrägstreifen, am Rand abgeschnitten
                a = y0 + 0.02 + k * 0.25
                P = [(-w, a), (w, a + 0.25), (w, a + 0.375), (-w, a + 0.125)]
                q = kappen(kappen(P, y0, 1), y1, -1)
                if len(q) > 2:
                    on(ROT).face([(x, y, z + e * 0.002) for x, y in q], (0, 0, e))
        for s in (-1, 1):
            on(WEISS).face([(s * w, y0, -0.018), (s * w, y0, 0.018), (s * w, y1, 0.018), (s * w, y1, -0.018)], (s, 0, 0))
        on(WEISS).face([(-w, y1, -0.018), (w, y1, -0.018), (w, y1, 0.018), (-w, y1, 0.018)], (0, 1, 0))
        on(GELB2).rbox((0.14, 0.12, 0.09), (0, 1.17, 0), 0.03)
        return t.skins
    return bau


def schranke():
    """Absperrschranke (Zeichen 600), 2,5 m: rot-weißes Brett in 1 m Höhe, Tastleiste unten, Pfosten auf Fußplatten."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        on(RUBBER).rbox((0.4, 0.09, 0.8), (s * 1.05, 0.045, 0), 0.02)
        on(LIGHT).tube([(s * 1.05, 0.05, 0), (s * 1.05, 1.12, 0)], 0.022, seg=6)
        on(GELB2).rbox((0.14, 0.12, 0.09), (s * 1.05, 1.17, 0), 0.03)
    for y, h in ((0.9, 0.25), (0.22, 0.1)):
        for e in (-1, 1):
            for k in range(10):
                x = -1.25 + k * 0.25
                on(ROT if k % 2 else WEISS).face([(x, y - h / 2, e * 0.03), (x + 0.25, y - h / 2, e * 0.03), (x + 0.25, y + h / 2, e * 0.03), (x, y + h / 2, e * 0.03)], (0, 0, e))
        on(WEISS).face([(-1.25, y + h / 2, -0.03), (1.25, y + h / 2, -0.03), (1.25, y + h / 2, 0.03), (-1.25, y + h / 2, 0.03)], (0, 1, 0))
        for s in (-1, 1):
            on(WEISS).face([(s * 1.25, y - h / 2, -0.03), (s * 1.25, y - h / 2, 0.03), (s * 1.25, y + h / 2, 0.03), (s * 1.25, y + h / 2, -0.03)], (s, 0, 0))
    return t.skins


def tafel(pfeil):
    """Fahrbare Absperrtafel (Zeichen 616) auf Anhänger, Rückseite −z: rot-weiße Schraffur, blaue Pfeilscheibe; `pfeil` sind nur die gelben Lampen."""
    def bau():
        t = Teile()
        on = t.on
        lampen = [(-0.55, 0)] + [(-0.55 + 0.17 * k, s * 0.17 * k) for k in (1, 2) for s in (-1, 1)] + [(-0.55 + 0.24 * k, 0) for k in range(1, 6)]
        if pfeil:
            for x, y in lampen:
                on('blitz').tube([(-x, 2.72 + y, -0.13), (-x, 2.72 + y, -0.16)], 0.065, seg=12)
            for s in (-1, 1):
                on('blitz').tube([(s * 0.95, 3.72, -0.05), (s * 0.95, 3.72, -0.12)], 0.12, seg=14)
            return t.skins
        for s in (-1, 1):
            rad_x(on, s * 0.95, 0.32, 0.15, 0.32, 0.2, LIGHT)
            on(DARK).tube([(s * 0.6, 0.45, -0.1), (s * 0.6, 3.5, 0.0)], 0.04, seg=6)
            on(DARK).tube([(s * 0.6, 0.45, 1.1), (s * 0.6, 2.2, 0.02)], 0.03, seg=6)
        on(DARK).rbox((1.7, 0.12, 1.7), (0, 0.45, 0.5), 0.03)
        on(DARK).tube([(0, 0.45, 1.3), (0, 0.45, 2.5)], 0.05, seg=7)
        on(LIGHT).rbox((1.2, 0.35, 0.6), (0, 0.68, 0.6), 0.05)
        w, y0, y1, z = 1.1, 0.75, 3.55, -0.06
        on(WEISS).rbox((2 * w, y1 - y0, 0.05), (0, (y0 + y1) / 2, z + 0.03), 0.01)
        n = 9
        for j in range(5):  # schräge Felder als Raute aus Vierecken
            for k in range(n):
                xa, xb = -w + 2 * w * k / n, -w + 2 * w * (k + 1) / n
                ya, yb = y0 + (y1 - y0) * j / 5, y0 + (y1 - y0) * (j + 1) / 5
                if (k + j) % 2:
                    on(ROT).face([(xa, ya, z), (xb, ya, z), (xb, yb, z), (xa, yb, z)], (0, 0, -1))
        r = 0.86
        on(WEISS).tube([(0, 2.72, z), (0, 2.72, z - 0.03)], r + 0.05, seg=32)
        on(0x1f4f9e).tube([(0, 2.72, z), (0, 2.72, z - 0.045)], r, seg=32)
        for x, y in lampen:
            on(BLACK).tube([(-x, 2.72 + y, z - 0.04), (-x, 2.72 + y, z - 0.07)], 0.085, seg=12)
        for s in (-1, 1):
            on(BLACK).tube([(s * 0.95, 3.72, 0.02), (s * 0.95, 3.72, -0.05)], 0.15, seg=14)
            on(DARK).tube([(s * 0.95, 3.5, 0), (s * 0.95, 3.62, 0)], 0.03, seg=5)
        return t.skins
    return bau


def teller():
    """Tellerbesen der Kehrmaschine, Achse y im Ursprung, Borsten am Boden bei y = −0,13."""
    t = Teile()
    on = t.on
    lathe(on(ORANGE), [(0.0, 0.115), (0.245, 0.115), (0.25, 0.06), (0.21, 0.055)], 0, 0, 18)
    for k in range(4):
        on(DARK).rbox((0.05, 0.02, 0.05), (0.16 * math.cos(k * TAU / 4), 0.125, 0.16 * math.sin(k * TAU / 4)), 0.005)
    n = 34
    for k in range(n):
        g = k / n * TAU
        a = lambda q, r, y: (math.cos(q) * r, y, math.sin(q) * r)
        for flip in (1, -1):
            on((0x25282b, 0x5a5f64, 0xb9742c)[k % 3]).face([a(g, 0.21, 0.07), a(g + 0.13, 0.21, 0.07), a(g + 0.3, 0.4 - 0.02 * (k % 2), -0.12), a(g + 0.17, 0.41, -0.12)], (math.cos(g) * flip, 0.6 * flip, math.sin(g) * flip))
    return t.skins


MODELS = KINDS = {
    'WT-bagger-unten': bagger_unten, 'WT-bagger-oben': bagger_oben, 'WT-ausleger': ausleger, 'WT-stiel': stiel, 'WT-loeffel': loeffel(False), 'WT-loeffel-erde': loeffel(True),
    'WT-zylinder': zylinder(False), 'WT-kolben': zylinder(True), 'WT-walze': walze(False), 'WT-bandage': walze(True), 'WT-schaufel': schaufel, 'WT-klumpen': erdklumpen,
    'WT-besen': besen, 'WT-rechen': rechen, 'WT-hammer': hammer(False), 'WT-meissel': hammer(True), 'WT-ruettelplatte': ruettelplatte, 'WT-laubblaeser': laubblaeser,
    'WT-blaeserruecken': blaeserruecken, 'WT-fahne': fahne, 'WT-karre': karre, 'WT-kompressor': kompressor, 'WT-graben': graben, 'WT-aushub': aushub, 'WT-deckschicht': deckschicht,
    'WT-rohre': rohre, 'WT-trommel': trommel, 'WT-bake': bake(False), 'WT-bake-licht': bake(True), 'WT-schranke': schranke, 'WT-tafel': tafel(False), 'WT-tafel-licht': tafel(True), 'WT-teller': teller,
}


def clip(dur, **tracks):
    return dur, {'loop': 1, **tracks}


def stiel_clip(lang, dur, **tracks):
    """Ablauf eines Stielwerkzeugs, angegeben über die Mitte zwischen den Händen (`gx gy gz`, `lang` m über der Spitze) und die Höhe `y` der Spitze: So bleibt der Griff vor dem Körper."""
    d, t = clip(dur, **tracks)
    t['lang'] = [(0, lang), (dur, lang)]
    return d, t


def vom_griff(s):
    """Lage der Spitze und Neigung des Stiels aus Griffmitte und Spitzenhöhe; `dreh` schwenkt die Spitze um die Hochachse (negativ zur rechten Hand der Figur)."""
    n, lang = len(s['gx']), s['lang'][0]
    kipp = [-math.acos(max(0.05, min(1, (s['gy'][i] - s['y'][i]) / lang))) for i in range(n)]
    x = [round(s['gx'][i] - lang * math.sin(s['dreh'][i]) * math.sin(kipp[i]), 3) for i in range(n)]
    z = [round(s['gz'][i] - lang * math.cos(s['dreh'][i]) * math.sin(kipp[i]), 3) for i in range(n)]
    return {'x': x, 'z': z, 'kipp': [round(k, 3) for k in kipp], **{k: v for k, v in s.items() if k not in ('gx', 'gy', 'gz', 'lang')}}


def fest(v, dur):
    return [(0, v), (dur, v)]


# `r y w`: Löffeldrehpunkt vor dem Drehkranz (m), Höhe über dem Boden, Winkel des Löffels (0 = Öffnung nach hinten, positiv = eingerollt)
BAGGER = {
    'bagger-graben': (14.0, dict(
        r=[(0, 4.2), (1.5, 4.55), (2.0, 4.5), (4.0, 3.05, S), (4.5, 2.95), (5.7, 2.15), (7.5, 2.15), (8.5, 3.4), (10.1, 3.4), (11.1, 2.2), (12.6, 2.3), (14.0, 4.2)],
        y=[(0, 1.7), (1.5, 0.62), (2.0, 0.42), (4.0, 0.3, S), (4.5, 0.55), (5.7, 2.35), (7.5, 2.4), (8.5, 2.2), (10.1, 2.2), (11.1, 2.4), (12.6, 2.2), (14.0, 1.7)],
        w=[(0, -0.55), (1.5, -0.5), (2.0, -0.35), (4.0, 0.75, S), (4.6, 1.25), (8.4, 1.25), (9.2, -0.5, S), (9.45, -0.3), (9.6, -0.6), (9.8, -0.4), (10.2, -0.55), (14.0, -0.55)],
        dreh=[(0, 0), (4.9, 0), (5.5, 0.12), (7.9, 2.86, L), (8.5, 3.0), (10.1, 3.0), (10.7, 2.85), (13.1, 0.12, L), (13.7, 0), (14.0, 0)],
        last=[(0, 0), (2.4, 0), (4.2, 1), (8.5, 1), (9.2, 0), (14.0, 0)],
        ruck=[(0, 0), (1.5, 0), (1.9, 1), (2.2, 0.35), (3.9, 0.6), (4.4, 0), (8.5, 0), (9.2, 0.7), (9.5, 0.2), (9.7, 0.6), (10.1, 0), (13.1, 0), (13.6, 0.35), (14.0, 0)])),
}
CLIPS = {
    'schaufeln': stiel_clip(1.15, 3.6,
        gx=[(0, -0.04), (1.2, -0.04), (1.9, -0.08), (2.4, -0.1), (3.6, -0.04)], gy=[(0, 0.97), (0.55, 0.9), (1.2, 1.0), (1.9, 1.07), (2.3, 1.1), (3.0, 1.02), (3.6, 0.97)], gz=[(0, 0.32), (0.55, 0.44), (1.2, 0.34), (1.9, 0.27), (2.3, 0.3), (3.0, 0.3), (3.6, 0.32)],
        y=[(0, 0.1), (0.55, -0.02), (1.2, 0.4), (1.9, 0.62), (2.3, 0.66), (3.0, 0.34), (3.6, 0.1)], dreh=[(0, 0), (1.2, 0), (1.95, -0.85), (2.3, -1.05), (3.0, -0.3), (3.6, 0)], wende=[(0, 0), (1.9, 0), (2.25, -1.7), (2.6, -1.5), (3.2, 0), (3.6, 0)],
        lean=[(0, 0.42), (0.55, 0.55), (1.2, 0.34), (1.9, 0.22), (3.0, 0.3), (3.6, 0.42)], twist=[(0, -0.28), (1.2, -0.25), (2.1, 0.22), (3.0, -0.1), (3.6, -0.28)], down=[(0, 0.12), (0.55, 0.24), (1.3, 0.06), (3.0, 0.07), (3.6, 0.12)], last=[(0, 0), (0.5, 0), (0.7, 1), (2.05, 1), (2.25, 0), (3.6, 0)]),
    'fegen': stiel_clip(1.22, 1.5,
        gx=fest(-0.05, 1.5), gy=[(0, 1.05), (0.7, 0.99), (1.5, 1.05)], gz=[(0, 0.24), (0.7, 0.42, S), (0.85, 0.42), (1.4, 0.25), (1.5, 0.24)], y=[(0, 0.0), (0.72, 0.0), (0.95, 0.09), (1.3, 0.07), (1.5, 0.0)], dreh=[(0, -0.22), (0.7, -0.14), (1.5, -0.22)],
        lean=[(0, 0.1), (0.7, 0.26), (1.5, 0.1)], twist=[(0, -0.1), (0.7, -0.32), (1.5, -0.1)], down=fest(0.04, 1.5)),
    'rechen': stiel_clip(1.67, 2.8,
        gx=fest(-0.05, 2.8), gy=[(0, 0.95), (1.3, 1.06), (2.5, 0.96), (2.8, 0.95)], gz=[(0, 0.47), (1.3, 0.25, S), (1.55, 0.26), (2.5, 0.45), (2.8, 0.47)], y=[(0, 0.0), (1.3, 0.0), (1.55, 0.12), (2.5, 0.1), (2.8, 0.0)], dreh=[(0, -0.1), (1.3, -0.04), (1.8, 0.1), (2.8, -0.1)],
        lean=[(0, 0.4), (1.3, 0.1), (2.5, 0.36), (2.8, 0.4)], twist=[(0, -0.38), (1.3, -0.1), (2.8, -0.38)], down=[(0, 0.1), (1.3, 0.04), (2.8, 0.1)]),
    'hammern': clip(5.0,
        x=fest(0.0, 5.0), y=[(0, 0.02), (3.4, -0.1, L), (3.8, 0.12), (4.4, 0.12), (4.7, 0.02), (5.0, 0.02)], z=[(0, 0.5), (3.4, 0.48), (3.8, 0.46), (4.4, 0.48), (5.0, 0.5)],
        kipp=[(0, -0.1), (3.4, -0.16), (4.4, -0.05), (5.0, -0.1)], dreh=fest(0, 5.0), roll=[(0, 0.0), (1.2, 0.04), (2.6, -0.04), (5.0, 0.0)],
        lean=[(0, 0.3), (3.4, 0.38), (3.8, 0.2), (4.4, 0.24), (5.0, 0.3)], twist=fest(0, 5.0), down=[(0, 0.08), (3.4, 0.14), (3.8, 0.02), (5.0, 0.08)], zittern=[(0, 1), (3.4, 1), (3.5, 0), (4.7, 0), (4.8, 1), (5.0, 1)]),
    'ruetteln': clip(1.0, x=fest(0, 1.0), y=fest(0, 1.0), z=fest(1.33, 1.0), kipp=fest(0, 1.0), dreh=fest(0, 1.0), roll=fest(0, 1.0), lean=fest(0.24, 1.0), twist=fest(0, 1.0), down=fest(0.02, 1.0), zittern=fest(1, 1.0)),
    'blasen': clip(3.0,
        x=[(0, -0.62), (1.4, 0.3, S), (3.0, -0.62)], y=[(0, 0.12), (0.7, 0.07), (1.4, 0.12), (2.2, 0.07), (3.0, 0.12)], z=[(0, 0.66), (0.7, 0.8), (1.4, 0.7), (2.2, 0.8), (3.0, 0.66)],
        kipp=[(0, -0.72), (0.7, -0.8), (3.0, -0.72)], dreh=[(0, -0.5), (1.4, 0.55), (3.0, -0.5)], roll=fest(0, 3.0), lean=fest(0.06, 3.0), twist=[(0, -0.12), (1.4, 0.14), (3.0, -0.12)], down=fest(0, 3.0)),
    'winken': clip(2.2,
        x=[(0, 0.42), (0.55, 0.5), (1.1, 0.3), (1.65, 0.5), (2.2, 0.42)], y=[(0, 0.92), (0.55, 1.2), (1.1, 1.36), (1.65, 1.12), (2.2, 0.92)], z=[(0, 0.24), (0.55, 0.38), (1.1, 0.28), (1.65, 0.36), (2.2, 0.24)],
        kipp=[(0, 0.75), (0.55, 0.35), (1.1, -0.15), (1.65, 0.4), (2.2, 0.75)], dreh=fest(0, 2.2), roll=[(0, -0.5), (0.55, -0.25), (1.1, 0.1), (1.65, -0.3), (2.2, -0.5)], lean=fest(0, 2.2), twist=[(0, 0), (1.1, 0.08), (2.2, 0)], down=fest(0, 2.2)),
}


def gelenke(spuren):
    """Aus dem Weg des Löffels die Winkel von Ausleger, Stiel und Löffel (um x, positiv senkt), jeweils gegenüber dem Glied davor."""
    a1, a2, a3 = [], [], []
    for r, y, w in zip(spuren['r'], spuren['y'], spuren['w']):
        dz, dy = r - FUSS[1], y - FUSS[0]
        d = min(ARM1 + ARM2 - 0.05, max(abs(ARM1 - ARM2) + 0.05, math.hypot(dz, dy)))
        hoch = math.atan2(dy, dz) + math.acos((ARM1 ** 2 + d ** 2 - ARM2 ** 2) / (2 * ARM1 * d))
        ez, ey = ARM1 * math.cos(hoch), ARM1 * math.sin(hoch)
        st = math.atan2(dy - ey, dz - ez)
        a1.append(round(-hoch, 3))
        a2.append(round(hoch - st, 3))
        a3.append(round(st + w, 3))
    return {'ausleger': a1, 'stiel': a2, 'loeffel': a3, **{k: v for k, v in spuren.items() if k not in 'ryw'}}


def main():
    sc = scene()
    sc.render.fps = FPS
    models, kopf = {}, {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 4000}
    for name, build in KINDS.items():
        models[name] = (dict(kopf), {mat: make(sc, f'{name}_{mat}', s) for mat, s in build().items()})
    clips = {}
    for name, (dur, tracks) in {**BAGGER, **CLIPS}.items():
        s = sample(animate(sc, name, tracks), dur)
        clips[name] = {'dur': dur, 'loop': 1, 'tracks': gelenke(s) if name in BAGGER else vom_griff(s) if 'gx' in s else s}
    models['Werktag-Ablauf'] = ({**kopf, 'fps': FPS, 'clips': clips}, {})
    size = export(models, os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'bonn', 'werktag.bin')))
    print('BONN', size, {n: sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons) for n, (_, objs) in models.items()})
    for n in BAGGER:
        print('ABLAUF', n, {k: (min(v), max(v)) for k, v in clips[n]['tracks'].items()})


if __name__ == '__main__':
    main()
