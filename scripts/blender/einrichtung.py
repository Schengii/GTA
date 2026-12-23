"""Modelliert die Einrichtung der Innenräume und schreibt src/world/furnishing.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/einrichtung.py
Maße in Metern, Boden bei y = 0, Vorderseite +z, Länge entlang x. `stoff` = Farbe je Aufstellung (Bezug, Front), `stoff2` = dieselbe
Farbe dunkler. Wände stehen hinter dem Möbel (-z). Einbau: `world/furnishing.ts`.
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
from moebel import flat, lathe  # noqa: E402

T, T2 = 'stoff', 'stoff2'
WOOD, OAK, DARKWOOD, STEEL, CHROME, DARK, BLACK, WHITE, CREAM = 0x7a5432, 0xb08850, 0x4a3220, 0x8f969c, 0xc4c9ce, 0x33383e, 0x15171a, 0xe9ecee, 0xe8dfc8
GREEN, SCREEN, GOLD, PAPER = 0x2f6a34, 0x2c5f94, 0xc39a34, 0xf0ece0
BOOKS = (0x9a3228, 0x2a5f9c, 0xc49a30, 0x35784a, 0x6c4690, 0x3a3f48, 0xb8682c, 0xd8d0bc, 0x274a4a)


def legs(on, mat, w, d, h, r=0.022, splay=0.0, seg=8, y0=0.0):
    for sx in (-1, 1):
        for sz in (-1, 1):
            on(mat).tube([(sx * (w + splay), y0, sz * (d + splay)), (sx * w, h, sz * d)], lambda s: lerp(r * 0.75, r, s), seg=seg)


def cushion(skin, size, c, puff=0.03, tilt=0.0):
    """Kissen: gerundeter Quader mit gewölbter Oberseite."""
    skin.rbox(size, c, min(size) * 0.42, tilt)


def books(on, x0, x1, y, z, rnd, depth=0.2, hmax=0.27, fat=1.0):
    """Reihe Bücher mit unterschiedlichen Rücken, ab und zu eines schräg."""
    x = x0
    while x < x1 - 0.03:
        w, h = rnd.uniform(0.022, 0.05) * fat, rnd.uniform(0.6, 1.0) * hmax
        if x + w > x1:
            break
        if rnd.random() < 0.07:  # Lücke
            x += rnd.uniform(0.04, 0.1)
            continue
        c = BOOKS[rnd.randrange(len(BOOKS))]
        on(c).rbox((w - 0.003, h, depth), (x + w / 2, y + h / 2, z), 0.004)
        if fat == 1.0 and rnd.random() < 0.6:
            on(GOLD if rnd.random() < 0.5 else PAPER).rbox((w - 0.008, 0.02, 0.002), (x + w / 2, y + h * 0.72, z + depth / 2 + 0.001), 0.0005)
        x += w


def sofa(w=2.5, seats=3):
    t = Teile()
    on = t.on
    on(T2).rbox((w - 0.1, 0.24, 0.86), (0, 0.23, 0), 0.04)
    legs(on, DARKWOOD, w / 2 - 0.12, 0.36, 0.12, 0.03)
    for sx in (-1, 1):
        on(T).rbox((0.24, 0.5, 0.94), (sx * (w / 2 - 0.12), 0.36, 0), 0.09)
    on(T).rbox((w - 0.3, 0.56, 0.24), (0, 0.55, -0.35), 0.09, -0.12)
    sw = (w - 0.5) / seats
    for k in range(seats):
        x = -((seats - 1) / 2 - k) * sw
        cushion(on(T), (sw - 0.012, 0.17, 0.66), (x, 0.42, 0.09))
        cushion(on(T), (sw - 0.02, 0.4, 0.18), (x, 0.67, -0.2), tilt=-0.22)
        on(T2).tube([(x - sw / 2 + 0.05, 0.42, 0.42), (x + sw / 2 - 0.05, 0.42, 0.42)], 0.007, seg=4)
    if seats > 1:
        cushion(on(0xd8c8a0), (0.42, 0.4, 0.15), (-w / 2 + 0.46, 0.68, 0.0), tilt=-0.4)
        cushion(on(0x8a4a3a), (0.38, 0.36, 0.14), (w / 2 - 0.46, 0.66, 0.02), tilt=-0.45)
    return t.skins


def coffee_table():
    t = Teile()
    on = t.on
    on(WOOD).rbox((1.2, 0.045, 0.66), (0, 0.4, 0), 0.015)
    on(WOOD).rbox((1.02, 0.025, 0.5), (0, 0.16, 0), 0.008)
    legs(on, DARKWOOD, 0.5, 0.24, 0.39, 0.028, 0.03)
    on(0x3a6a8a).rbox((0.3, 0.012, 0.21), (-0.25, 0.43, 0.08), 0.003)
    on(0xb04a3a).rbox((0.28, 0.012, 0.2), (-0.23, 0.442, 0.06), 0.003, 0.0)
    lathe(on(0xd8d2c4), [(0.0, 0.424), (0.05, 0.424), (0.12, 0.47), (0.125, 0.475), (0.1, 0.455), (0.0, 0.44)], 0.28, 0.0, 14)
    for a, c in ((0.3, 0xc23a22), (2.5, 0xd8a020), (4.4, 0x6a9a2c)):
        on(c).ellipsoid((0.28 + 0.045 * math.cos(a), 0.49, 0.045 * math.sin(a)), (0.036, 0.034, 0.036), 8, 6)
    return t.skins


def bed():
    """Doppelbett (2,0 x 2,3 m), Kopfteil an der Wand (-z)."""
    t = Teile()
    on = t.on
    on(WOOD).rbox((2.04, 0.9, 0.09), (0, 0.55, -1.1), 0.03)
    for k in range(5):
        on(DARKWOOD).rbox((0.012, 0.6, 0.012), (-0.72 + k * 0.36, 0.62, -1.053), 0.004)
    for sx in (-1, 1):
        on(WOOD).rbox((0.06, 0.2, 2.16), (sx * 0.98, 0.26, 0.0), 0.015)
    on(WOOD).rbox((2.04, 0.28, 0.07), (0, 0.26, 1.1), 0.02)
    legs(on, DARKWOOD, 0.92, 1.03, 0.2, 0.035)
    on(WHITE).rbox((1.9, 0.24, 2.12), (0, 0.44, 0.0), 0.07)
    n, m = 14, 12  # Bettdecke mit weichen Falten, hängt seitlich über
    rows = []
    for j in range(m + 1):
        z = lerp(-0.42, 1.12, j / m)
        row = []
        for i in range(n + 1):
            u = lerp(-1, 1, i / n)
            edge = max(0, abs(u) - 0.86) / 0.14
            x = u * (1.03 - 0.02 * edge)
            y = 0.61 + 0.018 * math.sin(z * 7 + u * 3) + 0.012 * math.sin(u * 11 + z * 2) - 0.24 * edge ** 1.3
            if j == m:
                y -= 0.16
            row.append((x, y, z))
        rows.append(row)
    on(T).grid(rows, (0, 1, 0))
    fold = [[(x, y + 0.03, z) for (x, y, _), z in ((p, z) for p in rows[0])] for z in (-0.52, -0.22)]
    on(WHITE).grid(fold, (0, 1, 0))
    on(WHITE).grid([[(x, y - 0.035, z) for x, y, z in fold[0]], fold[0]], (0, 0, -1))
    on(WHITE).grid([fold[1], [(x, y - 0.03, z + 0.012) for x, y, z in fold[1]]], (0, 0, 1))
    for sx in (-1, 1):
        cushion(on(WHITE), (0.76, 0.18, 0.46), (sx * 0.47, 0.65, -0.78), tilt=0.22)
        cushion(on(T2), (0.44, 0.13, 0.4), (sx * 0.42, 0.74, -0.66), tilt=0.6)
    return t.skins


def nightstand():
    t = Teile()
    on = t.on
    on(WOOD).rbox((0.46, 0.4, 0.4), (0, 0.3, 0), 0.015)
    legs(on, DARKWOOD, 0.18, 0.15, 0.11, 0.02)
    for y in (0.21, 0.39):
        on(0x86603a).rbox((0.41, 0.155, 0.014), (0, y, 0.2), 0.005)
        on(GOLD).ellipsoid((0, y, 0.22), (0.014, 0.014, 0.012), 8, 5)
    lathe(on(0xb8b2a4), [(0.0, 0.5), (0.07, 0.5), (0.07, 0.512), (0.03, 0.53), (0.05, 0.6), (0.03, 0.67), (0.01, 0.69), (0.01, 0.72)], 0, -0.03, 12)
    lathe(on('licht'), [(0.13, 0.7), (0.08, 0.88)], 0, -0.03, 16)
    return t.skins


def table():
    """Esstisch 1,8 x 0,95 m mit Obstschale und Gedecken."""
    t = Teile()
    on = t.on
    on(OAK).rbox((1.8, 0.045, 0.95), (0, 0.72, 0), 0.015)
    on(0x96703e).rbox((1.6, 0.08, 0.75), (0, 0.66, 0), 0.01)
    legs(on, 0x96703e, 0.8, 0.38, 0.7, 0.04, 0.02)
    for x, z in ((-0.5, 0.26), (0.5, 0.26), (-0.5, -0.26), (0.5, -0.26)):
        lathe(on(WHITE), [(0.0, 0.747), (0.07, 0.747), (0.12, 0.76), (0.122, 0.762), (0.07, 0.752), (0.0, 0.752)], x, z, 16)
        on(CHROME).rbox((0.012, 0.004, 0.17), (x + 0.16, 0.746, z), 0.001)
        on(CHROME).rbox((0.018, 0.004, 0.17), (x - 0.16, 0.746, z), 0.001)
    lathe(on(0x3a6a8a), [(0.0, 0.744), (0.06, 0.744), (0.15, 0.8), (0.155, 0.805), (0.13, 0.79), (0.0, 0.76)], 0, 0, 18)
    for k, c in enumerate((0xc23a22, 0xd8a020, 0x6a9a2c, 0xc2602a)):
        a = k * TAU / 4
        on(c).ellipsoid((0.06 * math.cos(a), 0.815, 0.06 * math.sin(a)), (0.042, 0.04, 0.042), 8, 6)
    return t.skins


def chair(seat=T, frame=WOOD):
    """Stuhl mit gepolstertem Sitz und Sprossenlehne (Sitzhöhe 0,42 m)."""
    t = Teile()
    on = t.on
    on(frame).rbox((0.42, 0.035, 0.41), (0, 0.37, 0), 0.012)
    on(seat).rbox((0.4, 0.045, 0.38), (0, 0.405, 0.005), 0.02)
    for sx in (-1, 1):
        on(frame).tube([(sx * 0.18, 0.0, 0.19), (sx * 0.17, 0.37, 0.165)], 0.018, seg=8)
        on(frame).tube([(sx * 0.18, 0.0, -0.21), (sx * 0.175, 0.38, -0.175), (sx * 0.165, 0.64, -0.195), (sx * 0.155, 0.86, -0.245)], 0.018, seg=8)
    for y, z in ((0.55, -0.187), (0.67, -0.2), (0.8, -0.23)):
        on(frame).rbox((0.32, 0.055, 0.018), (0, y, z), 0.006, -0.2)
    on(frame).tube([(-0.17, 0.17, 0.18), (0.17, 0.17, 0.18)], 0.01, seg=6)
    return t.skins


def shell_chair():
    """Schalenstuhl (Schule, Café, Wartebereich): Kunststoffschale auf Stahlrohr, stapelbar (Sitzhöhe 0,42 m)."""
    t = Teile()
    on = t.on
    prof = [(0.22, 0.375), (0.21, 0.405), (0.12, 0.415), (-0.05, 0.4), (-0.15, 0.415), (-0.195, 0.47), (-0.215, 0.6), (-0.235, 0.74), (-0.25, 0.8)]
    def rows(off):
        out = []
        for k, (z, y) in enumerate(prof):
            w = lerp(0.215, 0.19, k / (len(prof) - 1)) * (0.86 if k in (0, len(prof) - 1) else 1)
            row = []
            for i in range(9):
                u = lerp(-1, 1, i / 8)
                lift = 0.03 * abs(u) ** 2.5
                nz, ny = (0.0, 1.0) if k < 5 else (1.0, 0.1)
                row.append((u * w, y + ny * (lift + off), z + nz * (lift + off)))
            out.append(row)
        return out
    a, b = rows(0.0), rows(0.012)
    on(T).grid(b, lambda p: (0, 1, 0.8))
    on(T2).grid(a, lambda p: (0, -1, -0.8))
    ring = lambda r: [q[0] for q in r] + r[-1][1:] + [q[-1] for q in r[::-1]][1:] + r[0][::-1][1:]
    for p, q, r, s in zip(ring(a), ring(a)[1:], ring(b)[1:], ring(b)):
        m = Vector(p) - Vector((0, 0.5, 0))
        on(T).face([p, q, r, s], tuple(m))
    for sx in (-1, 1):
        on(CHROME).tube([(sx * 0.2, 0.0, 0.2), (sx * 0.17, 0.375, 0.13), (sx * 0.17, 0.375, -0.1), (sx * 0.2, 0.0, -0.22)], 0.012, seg=8)
        for z in (0.2, -0.22):
            on(BLACK).tube([(sx * 0.2, 0.0, z), (sx * 0.199, 0.02, z)], 0.017, seg=8)
    on(CHROME).tube([(-0.17, 0.37, 0.0), (0.17, 0.37, 0.0)], 0.01, seg=6)
    return t.skins


def office_chair():
    t = Teile()
    on = t.on
    for k in range(5):
        a = k / 5 * TAU + 0.3
        c, s = math.cos(a), math.sin(a)
        on(DARK).tube([(0, 0.13, 0), (0.28 * c, 0.075, 0.28 * s)], lambda u: lerp(0.026, 0.016, u), seg=6)
        on(BLACK).tube([(0.28 * c - 0.02 * s, 0.032, 0.28 * s + 0.02 * c), (0.28 * c + 0.02 * s, 0.032, 0.28 * s - 0.02 * c)], 0.032, seg=10)
    on(CHROME).tube([(0, 0.12, 0), (0, 0.38, 0)], 0.026, seg=10)
    on(BLACK).rbox((0.24, 0.04, 0.26), (0, 0.385, 0), 0.015)
    cushion(on(T), (0.49, 0.085, 0.47), (0, 0.445, 0.01))
    on(BLACK).tube([(0, 0.4, -0.18), (0, 0.45, -0.27), (0, 0.72, -0.29)], 0.024, seg=6, squash=(1.8, 0.7))
    rows = []
    for j in range(8):
        y = lerp(0.56, 1.08, j / 7)
        w = 0.215 * (1 - 0.25 * (j / 7) ** 3)
        rows.append([(w * math.sin(lerp(-1, 1, i / 8) * 1.1) / math.sin(1.1), y, -0.255 + 0.05 * (1 - math.cos(lerp(-1, 1, i / 8) * 1.3)) - 0.05 * (j / 7) ** 2 + 0.02 * math.sin(j / 7 * math.pi)) for i in range(9)])
    on(T).grid(rows, (0, 0, 1))
    on(T2).grid([[(x * 1.02, y, z - 0.045) for x, y, z in r] for r in rows], (0, 0, -1))
    outline = [r[0] for r in rows] + rows[-1][1:] + [r[-1] for r in rows[::-1]][1:] + rows[0][::-1][1:]
    on(BLACK).tube([(x * 1.01, y, z - 0.022) for x, y, z in outline], 0.026, seg=6, caps=False)
    for sx in (-1, 1):
        on(BLACK).tube([(sx * 0.2, 0.4, -0.04), (sx * 0.285, 0.44, -0.04), (sx * 0.285, 0.64, -0.02)], 0.015, seg=6)
        on(BLACK).rbox((0.07, 0.03, 0.25), (sx * 0.285, 0.655, 0.02), 0.013)
    return t.skins


def desk():
    """Schreibtisch 1,9 x 0,85 m: Bildschirm, Tastatur, Maus, Lampe, Tasse, Papiere; der Sitzplatz ist vorn (+z)."""
    t = Teile()
    on = t.on
    on(0xb4a48a).rbox((1.9, 0.035, 0.85), (0, 0.72, 0), 0.01)
    for sx in (-1, 1):
        on(DARK).rbox((0.05, 0.68, 0.05), (sx * 0.88, 0.36, -0.3), 0.01)
        on(DARK).rbox((0.05, 0.68, 0.05), (sx * 0.88, 0.36, 0.3), 0.01)
        on(DARK).rbox((0.06, 0.03, 0.76), (sx * 0.88, 0.016, 0), 0.01)
    on(0x9a9ea4).rbox((1.7, 0.3, 0.02), (0, 0.52, -0.33), 0.005)
    on(0xc8ccd0).rbox((0.4, 0.55, 0.55), (0.64, 0.4, -0.05), 0.012)
    for k in range(3):
        on(0xb0b5ba).rbox((0.37, 0.155, 0.012), (0.64, 0.23 + k * 0.175, 0.23), 0.004)
        on(DARK).rbox((0.13, 0.014, 0.018), (0.64, 0.27 + k * 0.175, 0.24), 0.005)
    on(BLACK).rbox((0.26, 0.012, 0.18), (0, 0.744, -0.22), 0.005)
    on(BLACK).rbox((0.05, 0.16, 0.025), (0, 0.82, -0.25), 0.008)
    on(BLACK).rbox((0.62, 0.36, 0.03), (0, 1.05, -0.22), 0.01)
    on('schirm').rbox((0.585, 0.32, 0.004), (0, 1.055, -0.203), 0.001)
    for k, (w, c) in enumerate(((0.3, WHITE), (0.42, 0x9ac0e0), (0.36, 0x9ac0e0), (0.2, 0xe0b040))):
        on(c).rbox((w, 0.014, 0.002), (-0.26 + w / 2, 1.15 - k * 0.05, -0.2), 0.0005)
    on(DARK).rbox((0.44, 0.018, 0.14), (0, 0.748, 0.08), 0.005)
    for r in range(4):
        on(0x5a6068).rbox((0.41, 0.006, 0.022), (0, 0.76, 0.035 + r * 0.03), 0.002)
    on(DARK).ellipsoid((0.31, 0.75, 0.09), (0.028, 0.018, 0.045), 8, 5)
    for k, a in enumerate((0.0, 0.004, 0.009)):
        on(PAPER).rbox((0.21, 0.004, 0.297), (-0.52 + k * 0.02, 0.742 + a, 0.05 + k * 0.012), 0.001)
    lathe(on(T), [(0.0, 0.738), (0.038, 0.738), (0.042, 0.83), (0.036, 0.83), (0.034, 0.75), (0.0, 0.75)], 0.52, 0.2, 14)
    on(T).tube([(0.562, 0.81, 0.2), (0.59, 0.8, 0.2), (0.59, 0.765, 0.2), (0.561, 0.755, 0.2)], 0.006, seg=5)
    lathe(on(DARK), [(0.0, 0.738), (0.08, 0.738), (0.08, 0.75), (0.0, 0.755)], -0.72, -0.24, 14)
    on(DARK).tube([(-0.72, 0.75, -0.24), (-0.8, 0.98, -0.26), (-0.6, 1.16, -0.18)], 0.009, seg=6)
    on(DARK).tube([(-0.62, 1.18, -0.19), (-0.55, 1.1, -0.15)], lambda s: lerp(0.03, 0.07, s), seg=12, caps=False)
    on('licht').ellipsoid((-0.57, 1.12, -0.16), (0.032, 0.032, 0.032), 8, 6)
    return t.skins


def school_desk():
    t = Teile()
    on = t.on
    on(0xc9a56a).rbox((1.2, 0.03, 0.6), (0, 0.66, 0), 0.012)
    on(0x6a7077).rbox((1.1, 0.02, 0.42), (0, 0.55, -0.04), 0.005)
    for sx in (-1, 1):
        on(0x5a6a78).tube([(sx * 0.5, 0.02, 0.26), (sx * 0.5, 0.02, -0.26)], 0.018, seg=8)
        on(0x5a6a78).tube([(sx * 0.5, 0.02, 0.0), (sx * 0.5, 0.64, 0.0)], 0.024, seg=8)
        on(0x5a6a78).tube([(sx * 0.5, 0.64, 0.22), (sx * 0.5, 0.64, -0.24)], 0.016, seg=6)
    on(0x5a6a78).tube([(-0.5, 0.3, 0.0), (0.5, 0.3, 0.0)], 0.014, seg=6)
    for x, c in ((-0.28, 0x2f6aa8), (0.3, 0xb03a2e)):
        on(PAPER).rbox((0.29, 0.008, 0.2), (x, 0.68, 0.06), 0.002)
        on(c).rbox((0.15, 0.012, 0.21), (x + 0.02, 0.68, -0.18), 0.002)
        on(0xe0a820).tube([(x - 0.05, 0.69, 0.14), (x + 0.09, 0.69, 0.02)], 0.005, seg=6)
    return t.skins


def cafe_table():
    t = Teile()
    on = t.on
    lathe(on(0xd8d2c4), [(0.0, 0.7), (0.42, 0.7), (0.44, 0.71), (0.44, 0.725), (0.43, 0.735), (0.0, 0.735)], seg=28)
    lathe(on(DARK), [(0.24, 0.0), (0.24, 0.015), (0.06, 0.05), (0.035, 0.09), (0.035, 0.66), (0.12, 0.7)], seg=16)
    for x, z in ((-0.2, 0.05), (0.2, -0.04)):
        lathe(on(WHITE), [(0.0, 0.737), (0.075, 0.742), (0.08, 0.748), (0.03, 0.744), (0.0, 0.744)], x, z, 16)
        lathe(on(WHITE), [(0.025, 0.745), (0.04, 0.8), (0.036, 0.8), (0.024, 0.755)], x, z, 14)
        lathe(on(0x3a2214), [(0.0, 0.788), (0.037, 0.788)], x, z, 14)
        on(WHITE).tube([(x + 0.038, 0.79, z), (x + 0.062, 0.785, z), (x + 0.058, 0.76, z), (x + 0.032, 0.758, z)], 0.005, seg=5)
    on(BLACK).rbox((0.12, 0.09, 0.06), (0, 0.78, 0.16), 0.008)
    for k in range(5):
        on(WHITE).rbox((0.012, 0.03, 0.045), (-0.04 + k * 0.02, 0.83, 0.16), 0.002)
    lathe(on(0xa8c8d0), [(0.0, 0.737), (0.03, 0.737), (0.032, 0.78), (0.014, 0.82), (0.014, 0.85)], 0.02, -0.17, 12)
    on(0xc8384a).ellipsoid((0.02, 0.9, -0.17), (0.028, 0.026, 0.028), 8, 5)
    on(GREEN).tube([(0.02, 0.83, -0.17), (0.02, 0.89, -0.17)], 0.004, seg=4)
    return t.skins


def espresso():
    t = Teile()
    on = t.on
    on(T).rbox((0.95, 0.42, 0.42), (0, 0.33, -0.06), 0.05)
    on(CHROME).rbox((0.99, 0.05, 0.56), (0, 0.055, 0), 0.015)
    on(CHROME).rbox((0.99, 0.045, 0.5), (0, 0.56, -0.03), 0.015)
    legs(on, BLACK, 0.42, 0.2, 0.04, 0.03)
    on(DARK).rbox((0.88, 0.012, 0.2), (0, 0.085, 0.16), 0.004)
    on(CHROME).rbox((0.9, 0.12, 0.12), (0, 0.42, 0.16), 0.03)
    for x in (-0.22, 0.22):
        on(CHROME).tube([(x, 0.36, 0.17), (x, 0.31, 0.17)], 0.045, seg=14)
        on(BLACK).tube([(x, 0.325, 0.2), (x, 0.31, 0.34)], 0.016, seg=8)
        on(CHROME).tube([(x, 0.31, 0.17), (x, 0.27, 0.17)], 0.012, seg=6)
        lathe(on(WHITE), [(0.0, 0.095), (0.022, 0.095), (0.035, 0.15), (0.03, 0.15), (0.0, 0.11)], x, 0.17, 12)
        for k in range(3):
            on(BLACK).ellipsoid((x - 0.05 + k * 0.05, 0.445, 0.222), (0.012, 0.012, 0.006), 8, 4)
    for x in (-0.44, 0.44):
        on(CHROME).tube([(x, 0.4, 0.2), (x * 1.02, 0.36, 0.26), (x * 1.0, 0.2, 0.25)], 0.008, seg=6)
    lathe(on(WHITE), [(0.0, 0.0), (0.03, 0.0)], 0, 0, 3)
    on(WHITE).tube([(0, 0.42, 0.222), (0, 0.42, 0.226)], 0.03, seg=14)
    for i in range(6):
        for k in range(1 + (i % 2)):
            lathe(on(WHITE), [(0.024, 0.585 + k * 0.045), (0.036, 0.64 + k * 0.045), (0.032, 0.64 + k * 0.045), (0.0, 0.6 + k * 0.045)], -0.35 + i * 0.14, -0.06, 10)
    return t.skins


def bookcase(w=1.3, both=False):
    """Bücherregal 1,3 x 2,2 m, offen nach vorn; both: von beiden Seiten gefüllt (Bibliothek)."""
    t = Teile()
    on = t.on
    d = 0.5 if both else 0.32
    for sx in (-1, 1):
        on(WOOD).rbox((0.035, 2.2, d), (sx * (w / 2 - 0.018), 1.1, 0), 0.008)
    on(WOOD).rbox((w, 0.05, d + 0.03), (0, 2.19, 0), 0.012)
    on(WOOD).rbox((w - 0.04, 0.09, d - 0.02), (0, 0.045, 0), 0.008)
    on(0x5c3e24).rbox((w - 0.05, 2.1, 0.015), (0, 1.1, 0 if both else -d / 2 + 0.01), 0.003)
    rnd = random.Random(11)
    for k in range(6):
        y = 0.1 + k * 0.345
        if k:
            on(WOOD).rbox((w - 0.06, 0.026, d - 0.02), (0, y - 0.013, 0), 0.005)
        for s in ((1, -1) if both else (1,)):
            z = s * 0.125 if both else 0.02
            if k in (1, 4) and s > 0 and not both:  # ein Fach mit Vase oder Kiste
                books(on, -w / 2 + 0.05, w * 0.12, y, z, rnd)
                if k == 1:
                    on(0xb49a70).rbox((0.36, 0.2, 0.22), (w * 0.32, y + 0.1, 0.02), 0.015)
                else:
                    lathe(on(0x3a7a8a), [(0.0, y), (0.05, y), (0.08, y + 0.08), (0.035, y + 0.18), (0.045, y + 0.21)], w * 0.3, 0.02, 14)
            else:
                books(on, -w / 2 + 0.05, w / 2 - 0.05 - rnd.uniform(0, 0.2), y, z, rnd, fat=1.6 if both else 1.0)
    return t.skins


def tv():
    """Lowboard 1,9 m mit Fernseher, Konsole und Lautsprechern."""
    t = Teile()
    on = t.on
    on(WOOD).rbox((1.9, 0.34, 0.42), (0, 0.27, 0), 0.015)
    legs(on, DARK, 0.85, 0.15, 0.11, 0.018)
    for x in (-0.62, 0.0, 0.62):
        on(0x8a6238).rbox((0.59, 0.28, 0.014), (x, 0.27, 0.212), 0.005)
        on(DARK).rbox((0.16, 0.012, 0.02), (x, 0.375, 0.222), 0.004)
    on(BLACK).rbox((0.5, 0.012, 0.22), (0, 0.447, 0), 0.005)
    on(BLACK).rbox((0.08, 0.1, 0.03), (0, 0.49, -0.02), 0.008)
    on(BLACK).rbox((1.5, 0.86, 0.045), (0, 0.96, -0.02), 0.012)
    on('schirm').rbox((1.45, 0.81, 0.004), (0, 0.965, 0.003), 0.001)
    on(BLACK).rbox((0.28, 0.05, 0.2), (0.62, 0.466, 0.02), 0.01)
    on(0x3ad07a).rbox((0.012, 0.006, 0.004), (0.72, 0.47, 0.121), 0.001)
    for sx in (-1, 1):
        on(DARK).rbox((0.12, 0.24, 0.13), (sx * 0.86, 0.56, 0), 0.015)
        on(BLACK).tube([(sx * 0.86, 0.52, 0.064), (sx * 0.86, 0.52, 0.07)], 0.04, seg=14)
        on(BLACK).tube([(sx * 0.86, 0.62, 0.064), (sx * 0.86, 0.62, 0.07)], 0.02, seg=10)
    return t.skins


def plant():
    """Zimmerpflanze (Strelitzie) im Topf, 1,5 m hoch."""
    t = Teile()
    on = t.on
    lathe(on(T), [(0.0, 0.0), (0.15, 0.0), (0.2, 0.34), (0.215, 0.35), (0.215, 0.38), (0.185, 0.38), (0.18, 0.33)], seg=20)
    lathe(on(0x35261a), [(0.0, 0.34), (0.185, 0.34)], seg=16)
    rnd = random.Random(8)
    for i in range(13):
        a = i * 2.399
        up, reach = rnd.uniform(0.75, 1.35) * (1 - 0.02 * i), rnd.uniform(0.18, 0.42)
        d = Vector((math.cos(a), 0, math.sin(a)))
        base = d * 0.05 + Vector((0, 0.33, 0))
        tip = d * reach + Vector((0, up, 0))
        mid = d * reach * 0.35 + Vector((0, up * 0.72, 0))
        on(0x4a7a34).tube([tuple(base), tuple(mid), tuple(tip)], lambda s: lerp(0.012, 0.007, s), seg=5)
        side = d.cross(Vector((0, 1, 0))).normalized()
        fall = (d * 0.75 + Vector((0, rnd.uniform(-0.1, 0.5), 0))).normalized()
        ln, w = rnd.uniform(0.32, 0.46), rnd.uniform(0.08, 0.115)
        nrm = side.cross(fall).normalized()
        if nrm.y < 0:
            nrm = -nrm
        rows = []
        for k in range(7):
            u = k / 6
            wd = w * math.sin(math.pi * min(1, u * 0.93 + 0.05)) ** 0.75
            c = tip + fall * ln * u - Vector((0, 0.14 * u * u, 0))
            rows.append([tuple(c - side * wd + nrm * wd * 0.35), tuple(c), tuple(c + side * wd + nrm * wd * 0.35)])
        col = (0x2f6a34, 0x3a7a3a, 0x2a5c30)[i % 3]
        on(col).grid(rows, tuple(nrm))
        on(0x4f8a48).grid([[(x - nrm.x * 0.004, y - nrm.y * 0.004, z - nrm.z * 0.004) for x, y, z in r] for r in rows], tuple(-nrm))
    return t.skins


def kitchen():
    """Küchenzeile 3,2 m: Unterschränke, Spüle mit Hahn, Herd, Backofen, Hängeschränke, Haube, Kühlschrank rechts."""
    t = Teile()
    on = t.on
    on(DARK).rbox((2.5, 0.1, 0.52), (-0.35, 0.05, -0.02), 0.005)
    on(CREAM).rbox((2.5, 0.76, 0.6), (-0.35, 0.48, 0), 0.008)
    on(0x6a5a48).rbox((2.54, 0.04, 0.66), (-0.35, 0.88, 0.01), 0.01)
    for k in range(4):
        x = -1.29 + k * 0.625
        if k == 2:
            on(BLACK).rbox((0.59, 0.5, 0.02), (x, 0.42, 0.305), 0.008)
            on(0x3a2a20).rbox((0.46, 0.28, 0.006), (x, 0.4, 0.317), 0.003)
            on(CHROME).tube([(x - 0.23, 0.62, 0.34), (x + 0.23, 0.62, 0.34)], 0.01, seg=8)
            for i in range(4):
                on(CHROME).tube([(x - 0.18 + i * 0.12, 0.76, 0.305), (x - 0.18 + i * 0.12, 0.76, 0.335)], 0.02, seg=10)
            continue
        on(T).rbox((0.6, 0.53, 0.018), (x, 0.4, 0.305), 0.006)
        on(T).rbox((0.6, 0.15, 0.018), (x, 0.755, 0.305), 0.006)
        on(CHROME).tube([(x - 0.09, 0.77, 0.33), (x + 0.09, 0.77, 0.33)], 0.007, seg=6)
        on(CHROME).tube([(x + 0.23, 0.48, 0.33), (x + 0.23, 0.62, 0.33)], 0.007, seg=6)
    on(BLACK).rbox((0.56, 0.008, 0.5), (-0.04, 0.905, 0.0), 0.003)
    for x, z, r in ((-0.17, 0.11, 0.085), (0.1, 0.11, 0.07), (-0.17, -0.12, 0.07), (0.1, -0.12, 0.1)):
        on(0x8a3020).tube([(x + r * math.cos(k / 16 * TAU), 0.911, z + r * math.sin(k / 16 * TAU)) for k in range(17)], 0.004, seg=4, caps=False)
    lathe(on(CHROME), [(0.0, 0.915), (0.085, 0.915), (0.09, 1.03), (0.092, 1.035), (0.0, 1.05)], 0.1, -0.12, 16)
    on(BLACK).ellipsoid((0.1, 1.065, -0.12), (0.016, 0.014, 0.016), 8, 5)
    on(STEEL).rbox((0.52, 0.01, 0.42), (-1.29, 0.903, 0.02), 0.004)
    on(0x5c6268).rbox((0.4, 0.006, 0.3), (-1.29, 0.909, 0.05), 0.02)
    on(CHROME).tube([(-1.29, 0.9, -0.18), (-1.29, 1.14, -0.18), (-1.29, 1.2, -0.12), (-1.29, 1.16, 0.0)], 0.012, seg=8)
    on(0xd8d4c8).rbox((2.5, 0.52, 0.012), (-0.35, 1.16, -0.3), 0.003)
    for i in range(13):
        on(0xb8b2a4).rbox((0.006, 0.52, 0.003), (-1.56 + i * 0.2, 1.16, -0.293), 0.001)
    for x in (-1.29, -0.665, 0.585):
        on(T).rbox((0.6, 0.62, 0.32), (x, 1.75, -0.14), 0.01)
        on(CHROME).tube([(x + 0.23, 1.5, 0.035), (x + 0.23, 1.62, 0.035)], 0.007, seg=6)
    on(STEEL).rbox((0.6, 0.07, 0.42), (-0.04, 1.5, -0.08), 0.015)
    on(STEEL).rbox((0.26, 0.52, 0.24), (-0.04, 1.79, -0.16), 0.012)
    on(CHROME).rbox((0.62, 1.9, 0.62), (1.27, 0.97, 0.0), 0.025)
    on(DARK).rbox((0.6, 0.012, 0.006), (1.27, 0.72, 0.31), 0.002)
    for y0, y1 in ((0.42, 0.66), (0.8, 1.3)):
        on(DARK).tube([(1.03, y0, 0.345), (1.03, y1, 0.345)], 0.012, seg=8)
    on(0xe0c040).rbox((0.09, 0.09, 0.003), (1.36, 1.4, 0.312), 0.001)
    on(PAPER).rbox((0.13, 0.18, 0.003), (1.22, 1.44, 0.312), 0.001)
    lathe(on(T2), [(0.0, 0.9), (0.05, 0.9), (0.06, 1.0), (0.05, 1.03), (0.0, 1.05)], 0.72, -0.12, 14)
    on(WOOD).rbox((0.36, 0.02, 0.24), (-0.66, 0.91, 0.06), 0.006)
    on(0xc08a48).ellipsoid((-0.66, 0.95, 0.05), (0.13, 0.05, 0.06), 12, 6)
    return t.skins


def floor_lamp():
    t = Teile()
    on = t.on
    lathe(on(DARK), [(0.0, 0.0), (0.16, 0.0), (0.16, 0.015), (0.03, 0.035), (0.012, 0.05), (0.012, 1.45)], seg=16)
    lathe(on('licht'), [(0.24, 1.38), (0.15, 1.72)], seg=20)
    lathe(on(DARK), [(0.243, 1.375), (0.243, 1.39)], seg=20)
    lathe(on(DARK), [(0.153, 1.71), (0.153, 1.725)], seg=20)
    return t.skins


def wardrobe():
    """Kleiderschrank 2,1 m breit, drei Türen, die mittlere mit Spiegel."""
    t = Teile()
    on = t.on
    on(WOOD).rbox((2.1, 2.2, 0.6), (0, 1.12, 0), 0.012)
    on(DARKWOOD).rbox((2.04, 0.08, 0.54), (0, 0.04, 0), 0.005)
    on(WOOD).rbox((2.18, 0.06, 0.66), (0, 2.24, 0.01), 0.02)
    for k in range(3):
        x = -0.69 + k * 0.69
        on(0x8a6238).rbox((0.67, 2.02, 0.02), (x, 1.14, 0.305), 0.006)
        if k == 1:
            on(0x9ab4c0).rbox((0.54, 1.86, 0.006), (x, 1.14, 0.317), 0.002)
        else:
            for y, h in ((0.62, 0.8), (1.62, 0.86)):
                on(0x7a5432).rbox((0.5, h, 0.014), (x, y, 0.314), 0.012)
        on(GOLD).tube([(x + (0.29 if k < 2 else -0.29), 1.05, 0.34), (x + (0.29 if k < 2 else -0.29), 1.25, 0.34)], 0.009, seg=8)
    return t.skins


def safe():
    t = Teile()
    on = t.on
    on(0x454b52).rbox((1.05, 1.25, 0.9), (0, 0.66, 0), 0.03)
    legs(on, BLACK, 0.42, 0.34, 0.05, 0.05)
    on(0x586068).rbox((0.88, 1.06, 0.05), (0, 0.66, 0.46), 0.025)
    for y in (0.35, 0.97):
        on(STEEL).tube([(-0.47, y - 0.08, 0.47), (-0.47, y + 0.08, 0.47)], 0.03, seg=10)
    on(CHROME).tube([(0.0, 0.85, 0.48), (0.0, 0.85, 0.52)], 0.075, seg=24)
    on(BLACK).tube([(0.0, 0.85, 0.52), (0.0, 0.85, 0.535)], 0.05, seg=20)
    for k in range(12):
        a = k / 12 * TAU
        on(WHITE).rbox((0.006, 0.006, 0.003), (0.062 * math.cos(a), 0.85 + 0.062 * math.sin(a), 0.521), 0.001)
    on(STEEL).tube([(0.0, 0.52, 0.48), (0.0, 0.52, 0.54)], 0.025, seg=10)
    for k in range(3):
        a = k / 3 * TAU + 0.5
        on(CHROME).tube([(0, 0.52, 0.54), (0.13 * math.cos(a), 0.52 + 0.13 * math.sin(a), 0.54)], 0.012, seg=8)
        on(BLACK).ellipsoid((0.14 * math.cos(a), 0.52 + 0.14 * math.sin(a), 0.54), (0.022, 0.022, 0.022), 8, 6)
    return t.skins


def gun_cabinet():
    t = Teile()
    on = t.on
    G = 0x3a4038
    on(DARKWOOD).rbox((2.0, 2.1, 0.03), (0, 1.07, -0.2), 0.005)
    for sx in (-1, 1):
        on(DARKWOOD).rbox((0.05, 2.1, 0.45), (sx * 0.975, 1.07, 0), 0.01)
    on(DARKWOOD).rbox((2.08, 0.07, 0.5), (0, 2.13, 0), 0.02)
    on(DARKWOOD).rbox((2.0, 0.5, 0.45), (0, 0.27, 0), 0.012)
    for sx in (-1, 1):
        on(WOOD).rbox((0.92, 0.38, 0.02), (sx * 0.48, 0.28, 0.23), 0.006)
        on(GOLD).ellipsoid((sx * 0.12, 0.28, 0.25), (0.016, 0.016, 0.014), 8, 5)
    on(WOOD).rbox((1.9, 0.06, 0.1), (0, 1.5, -0.08), 0.012)
    on(0x2a4a34).rbox((1.9, 0.02, 0.4), (0, 0.53, 0), 0.004)
    for k in range(6):
        x = -0.78 + k * 0.312
        stock = WOOD if k % 2 else BLACK
        on(stock).tube([(x, 0.54, 0.05), (x, 0.7, 0.02), (x, 0.84, -0.02)], lambda s: lerp(0.036, 0.024, s), seg=8, squash=(0.6, 1.4))
        on(G).rbox((0.035, 0.24, 0.06), (x, 0.95, -0.035), 0.01)
        on(BLACK).tube([(x, 1.05, -0.04), (x, 1.72 - 0.08 * (k % 2), -0.06)], 0.012, seg=8)
        on(stock).tube([(x, 1.06, -0.03), (x, 1.3, -0.04)], 0.022, seg=8)
        on(BLACK).rbox((0.02, 0.05, 0.13), (x, 0.92, 0.04), 0.006, 0.3)
    on('licht').rbox((1.8, 0.02, 0.05), (0, 2.08, 0.12), 0.005)
    return t.skins


def pew():
    """Kirchenbank 3,2 m: geschnitzte Wangen, Sitz, Lehne mit Buchablage nach hinten, Kniebrett."""
    t = Teile()
    on = t.on
    for x in (-1.6, 0.0, 1.6):
        side = [(-0.27, 0.0), (0.24, 0.0), (0.24, 0.06), (0.2, 0.1), (0.21, 0.4), (0.17, 0.46), (-0.08, 0.5), (-0.13, 0.62), (-0.19, 0.98), (-0.25, 1.03), (-0.31, 0.98), (-0.27, 0.5)]
        prism(on(DARKWOOD), [(x - 0.03, y, z) for z, y in side], [(x + 0.03, y, z) for z, y in side])
    on(WOOD).rbox((3.18, 0.04, 0.4), (0, 0.42, 0.02), 0.012)
    for y, h, z in ((0.62, 0.16, -0.17), (0.82, 0.18, -0.205)):
        on(WOOD).rbox((3.18, h, 0.025), (0, y, z), 0.008, -0.17)
    on(DARKWOOD).rbox((3.24, 0.05, 0.09), (0, 0.96, -0.24), 0.015)
    on(WOOD).rbox((3.1, 0.025, 0.14), (0, 0.76, -0.31), 0.006)
    on(WOOD).rbox((3.1, 0.03, 0.12), (0, 0.13, -0.32), 0.008)
    for x, c in ((-1.1, 0x8a2a22), (-0.4, 0x2a3a5a), (0.7, 0x8a2a22), (1.2, 0x2a3a5a)):
        on(c).rbox((0.13, 0.03, 0.1), (x, 0.79, -0.31), 0.004)
    return t.skins


def altar():
    t = Teile()
    on = t.on
    S = 0xc4beb0
    on(S).rbox((3.2, 0.12, 1.5), (0, 0.06, 0.1), 0.02)
    on(S).rbox((2.7, 0.12, 1.2), (0, 0.18, 0.05), 0.02)
    on(0xb0a898).rbox((1.6, 0.8, 0.6), (0, 0.64, 0), 0.03)
    for x in (-0.55, 0.0, 0.55):
        on(0x8c8474).rbox((0.36, 0.56, 0.02), (x, 0.62, 0.3), 0.02)
    on(S).rbox((1.8, 0.07, 0.76), (0, 1.07, 0), 0.02)
    on(PAPER).rbox((1.84, 0.012, 0.62), (0, 1.112, 0), 0.004)
    n = 24  # Altartuch mit Falten
    row = lambda y, amp: [(lerp(-0.92, 0.92, i / n), y, 0.385 + amp * math.sin(i * 1.7)) for i in range(n + 1)]
    on(PAPER).grid([row(1.115, 0.0), row(1.0, 0.004), row(0.84, 0.012)], (0, 0, 1))
    on(GOLD).grid([[(x, y, z + 0.003) for x, y, z in row(0.88, 0.01)], [(x, y, z + 0.003) for x, y, z in row(0.85, 0.012)]], (0, 0, 1))
    on(GOLD).rbox((0.2, 0.03, 0.12), (0, 1.13, -0.12), 0.01)
    on(GOLD).rbox((0.035, 0.62, 0.035), (0, 1.45, -0.12), 0.01)
    on(GOLD).rbox((0.36, 0.035, 0.035), (0, 1.58, -0.12), 0.01)
    on(0x7a2018).rbox((0.34, 0.05, 0.24), (0, 1.15, 0.14), 0.01, 0.3)
    on(PAPER).rbox((0.31, 0.02, 0.215), (0, 1.18, 0.14), 0.006, 0.3)
    for sx in (-1, 1):
        for x in (0.55, 0.75):
            lathe(on(GOLD), [(0.0, 1.118), (0.055, 1.118), (0.05, 1.135), (0.015, 1.16), (0.022, 1.2), (0.012, 1.24), (0.04, 1.27), (0.04, 1.28)], sx * x, 0, 14)
            on(CREAM).tube([(sx * x, 1.28, 0), (sx * x, 1.28 + (0.24 if x < 0.7 else 0.17), 0)], 0.018, seg=10)
            on('licht').ellipsoid((sx * x, 1.32 + (0.24 if x < 0.7 else 0.17), 0), (0.011, 0.03, 0.011), 6, 6)
        lathe(on(GOLD), [(0.0, 0.0), (0.17, 0.0), (0.16, 0.03), (0.03, 0.08), (0.025, 0.55), (0.05, 0.6), (0.025, 0.65), (0.02, 1.1), (0.09, 1.16), (0.09, 1.18)], sx * 1.85, 0.0, 14)
        on(CREAM).tube([(sx * 1.85, 1.18, 0), (sx * 1.85, 1.55, 0)], 0.04, seg=12)
        on('licht').ellipsoid((sx * 1.85, 1.6, 0), (0.016, 0.045, 0.016), 6, 6)
    return t.skins


def treadmill():
    """Laufband 0,85 x 1,8 m, Pult an der Wandseite (-z)."""
    t = Teile()
    on = t.on
    on(DARK).rbox((0.8, 0.13, 1.7), (0, 0.11, 0.05), 0.03)
    on(BLACK).rbox((0.52, 0.02, 1.56), (0, 0.18, 0.08), 0.008)
    for sx in (-1, 1):
        on(STEEL).rbox((0.12, 0.02, 1.62), (sx * 0.33, 0.183, 0.06), 0.008)
        on(STEEL).tube([(sx * 0.36, 0.12, -0.62), (sx * 0.36, 0.95, -0.76), (sx * 0.34, 1.16, -0.72)], 0.032, seg=8)
        on(BLACK).tube([(sx * 0.36, 0.95, -0.75), (sx * 0.36, 1.0, -0.35), (sx * 0.36, 0.95, -0.28)], 0.022, seg=8)
    on(DARK).rbox((0.8, 0.2, 0.44), (0, 0.17, -0.72), 0.07)
    on(DARK).rbox((0.78, 0.3, 0.06), (0, 1.2, -0.74), 0.025, -0.35)
    on('schirm').rbox((0.4, 0.2, 0.008), (0, 1.215, -0.705), 0.003, -0.35)
    for k in range(4):
        for sx in (-1, 1):
            on((0x3aa05a, 0xc03a2a, 0x9aa0a6, 0x9aa0a6)[k]).rbox((0.035, 0.022, 0.01), (sx * 0.28, 1.12 + k * 0.05, -0.74 + 0.055 - k * 0.018), 0.004, -0.35)
    on(BLACK).tube([(-0.34, 1.02, -0.6), (0.34, 1.02, -0.6)], 0.018, seg=8)
    on(T).rbox((0.5, 0.05, 0.02), (0, 0.24, -0.5), 0.008, -0.6)
    return t.skins


def plates(on, x, y, z, sizes, d):
    for r, w, c in sizes:
        on(c).tube([(x, y, z), (x + d * w, y, z)], r, seg=20)
        on(STEEL).tube([(x + d * w * 0.98, y, z), (x + d * w * 1.06, y, z)], r * 0.32, seg=12)
        x += d * (w + 0.004)


def bench_press():
    """Hantelbank: gepolsterte Liege, Ständer, Langhantel mit Scheiben."""
    t = Teile()
    on = t.on
    on(T).rbox((0.32, 0.08, 1.3), (0, 0.45, 0.1), 0.03)
    on(DARK).rbox((0.24, 0.02, 1.2), (0, 0.4, 0.1), 0.005)
    for z in (-0.4, 0.6):
        on(STEEL).rbox((0.06, 0.38, 0.06), (0, 0.2, z), 0.01)
        on(STEEL).rbox((0.5, 0.05, 0.07), (0, 0.026, z), 0.012)
    on(STEEL).rbox((0.06, 0.05, 1.04), (0, 0.16, 0.1), 0.01)
    for sx in (-1, 1):
        on(STEEL).rbox((0.07, 1.06, 0.07), (sx * 0.52, 0.53, -0.52), 0.012)
        on(STEEL).rbox((0.08, 0.05, 0.6), (sx * 0.52, 0.026, -0.42), 0.012)
        on(BLACK).rbox((0.08, 0.03, 0.14), (sx * 0.52, 1.0, -0.45), 0.008)
        on(BLACK).rbox((0.08, 0.09, 0.025), (sx * 0.52, 1.04, -0.39), 0.006)
        plates(on, sx * 0.68, 1.04, -0.45, ((0.225, 0.045, 0xa82a22), (0.19, 0.035, 0x2a5a9c), (0.13, 0.03, 0xc8a02a)), sx)
        on(CHROME).tube([(sx * 0.66, 1.04, -0.45), (sx * 1.02, 1.04, -0.45)], 0.025, seg=10)
    on(STEEL).rbox((1.0, 0.06, 0.06), (0, 0.4, -0.52), 0.012)
    on(CHROME).tube([(-0.7, 1.04, -0.45), (0.7, 1.04, -0.45)], 0.014, seg=10)
    return t.skins


def dumbbells():
    """Kurzhantelablage: zwei schräge Böden mit je fünf Paaren."""
    t = Teile()
    on = t.on
    for sx in (-1, 1):
        on(DARK).rbox((0.06, 0.95, 0.06), (sx * 0.82, 0.48, -0.14), 0.01, -0.12)
        on(DARK).rbox((0.07, 0.05, 0.56), (sx * 0.82, 0.026, 0.0), 0.01)
    for y, z, r0 in ((0.4, 0.05, 0.075), (0.8, -0.04, 0.058)):
        on(DARK).rbox((1.66, 0.025, 0.32), (0, y, z), 0.006, 0.25)
        for k in range(5):
            x, r = -0.64 + k * 0.32, r0 + 0.004 * k
            for s in (-1, 1):
                a, b = (x + s * 0.045, y + 0.02 + r, z), (x + s * 0.115, y + 0.02 + r, z)
                on(BLACK).tube([a, b], r, seg=6)
                on(T).tube([(x + s * 0.115, y + 0.02 + r, z), (x + s * 0.119, y + 0.02 + r, z)], r * 0.5, seg=10)
            on(CHROME).tube([(x - 0.05, y + 0.02 + r, z), (x + 0.05, y + 0.02 + r, z)], 0.015, seg=8)
    return t.skins


def hospital_bed():
    """Krankenbett 2,1 m entlang x, Kopfende bei +x: Rollen, Gitter, hochgestelltes Kopfteil, Decke, Infusionsständer."""
    t = Teile()
    on = t.on
    for x in (-0.85, 0.85):
        for z in (-0.36, 0.36):
            on(BLACK).tube([(x, 0.06, z - 0.018), (x, 0.06, z + 0.018)], 0.06, seg=14)
            on(STEEL).tube([(x, 0.07, z), (x, 0.34, z)], 0.016, seg=8)
    on(STEEL).rbox((1.9, 0.05, 0.74), (0, 0.34, 0), 0.012)
    on(0xb8c0c6).rbox((1.96, 0.06, 0.86), (0, 0.42, 0), 0.015)
    prof = [(-0.98, 0.0), (0.2, 0.0), (0.38, 0.05), (0.96, 0.34)]
    def slab(skin, w, y0, h, px):
        for sz in (-1, 1):
            skin.grid([[(x, y0 + y, sz * w) for x, y in px], [(x, y0 + y + h, sz * w) for x, y in px]], (0, 0, sz))
        skin.grid([[(x, y0 + y + h, z) for x, y in px] for z in (-w, -w * 0.5, 0, w * 0.5, w)], (0, 1, 0))
        skin.grid([[(x, y0 + y, z) for x, y in px] for z in (-w, w)], (0, -1, 0))
        for (x, y), s in ((px[0], -1), (px[-1], 1)):
            skin.face([(x, y0 + y, -w), (x, y0 + y, w), (x, y0 + y + h, w), (x, y0 + y + h, -w)], (s, 0, 0))
    slab(on(WHITE), 0.42, 0.45, 0.13, prof)
    n = 12
    rows = [[(lerp(-1.0, 0.36, i / n), 0.6 + 0.014 * math.sin(i * 1.3 + v * 4) + 0.055 * math.exp(-((v / 0.6) ** 2)) + (0.04 if i == n else 0) - 0.18 * max(0, abs(v) - 0.85) / 0.15, 0.46 * v) for i in range(n + 1)] for v in (-1, -0.85, -0.5, 0, 0.5, 0.85, 1)]
    on(T).grid(rows, (0, 1, 0))
    on(WHITE).grid([[(0.22, r[-2][1] + 0.03, r[0][2]) for r in rows], [(0.38, r[-1][1] + 0.03, r[0][2]) for r in rows]], (0, 1, 0))
    cushion(on(WHITE), (0.36, 0.12, 0.62), (0.7, 0.83, 0.0))
    for x, h in ((-1.02, 0.86), (1.02, 1.05)):
        on(STEEL).tube([(x, 0.4, -0.4), (x, h, -0.4), (x, h, 0.4), (x, 0.4, 0.4)], 0.02, seg=8)
        on(0xd4dadf).rbox((0.03, h - 0.52, 0.76), (x, (h + 0.48) / 2, 0), 0.01)
    for sz in (-1, 1):
        for y in (0.66, 0.8):
            on(CHROME).tube([(-0.1, y, sz * 0.45), (0.7, y, sz * 0.45)], 0.012, seg=6)
        for x in (-0.1, 0.3, 0.7):
            on(CHROME).tube([(x, 0.42, sz * 0.45), (x, 0.8, sz * 0.45)], 0.01, seg=6)
    lathe(on(STEEL), [(0.0, 0.0), (0.0, 0.0), (0.012, 0.03), (0.012, 1.8)], 1.08, 0.62, 8)
    for k in range(5):
        a = k / 5 * TAU
        on(STEEL).tube([(1.08, 0.07, 0.62), (1.08 + 0.2 * math.cos(a), 0.03, 0.62 + 0.2 * math.sin(a))], 0.012, seg=5)
    on(STEEL).tube([(0.96, 1.79, 0.62), (1.2, 1.79, 0.62)], 0.008, seg=6)
    on(0xc4dce0).rbox((0.12, 0.2, 0.045), (0.98, 1.64, 0.62), 0.018)
    on(0xd8e4e8).tube([(0.98, 1.54, 0.62), (0.97, 1.2, 0.6), (0.85, 0.95, 0.5), (0.5, 0.72, 0.3)], 0.005, seg=4)
    return t.skins


def bunk():
    """Stockbett 2,0 m entlang x, Kopfende bei +x."""
    t = Teile()
    on = t.on
    M = 0x3a4038
    for x in (-0.97, 0.97):
        for z in (-0.44, 0.44):
            on(M).tube([(x, 0.0, z), (x, 1.62, z)], 0.024, seg=8)
        for y in (0.3, 0.66, 1.1, 1.58):
            on(M).tube([(x, y, -0.44), (x, y, 0.44)], 0.016, seg=6)
    for y in (0.32, 1.12):
        for z in (-0.44, 0.44):
            on(M).rbox((1.94, 0.05, 0.03), (0, y, z), 0.006)
        on(0x8a8468).rbox((1.88, 0.13, 0.82), (0, y + 0.08, 0), 0.045)
        cushion(on(WHITE), (0.34, 0.11, 0.58), (0.74, y + 0.2, 0))
        on(T).rbox((1.4, 0.05, 0.88), (-0.24, y + 0.155, 0), 0.022)
        on(WHITE).rbox((0.16, 0.055, 0.885), (0.4, y + 0.158, 0), 0.022)
    for z in (0.44,):
        on(M).tube([(-0.3, 1.36, z), (0.94, 1.36, z)], 0.014, seg=6)
        on(M).tube([(-0.3, 1.14, z), (-0.3, 1.36, z)], 0.014, seg=6)
    for k in range(4):
        on(M).tube([(-0.92, 0.28 + k * 0.28, 0.48), (-0.6, 0.28 + k * 0.28, 0.48)], 0.013, seg=6)
    on(M).tube([(-0.6, 0.0, 0.48), (-0.6, 1.3, 0.48)], 0.016, seg=6)
    on(BLACK).rbox((0.1, 0.1, 0.28), (0.5, 0.05, 0.3), 0.03)
    on(BLACK).rbox((0.1, 0.1, 0.28), (0.64, 0.05, 0.3), 0.03)
    return t.skins


def lockers():
    """Zwei Spinde nebeneinander (0,85 m)."""
    t = Teile()
    on = t.on
    on(T2).rbox((0.86, 1.9, 0.46), (0, 1.0, 0), 0.01)
    on(DARK).rbox((0.82, 0.08, 0.4), (0, 0.04, 0), 0.005)
    for sx in (-1, 1):
        x = sx * 0.212
        on(T).rbox((0.405, 1.84, 0.016), (x, 1.0, 0.234), 0.006)
        for y0 in (0.22, 1.62):
            for k in range(4):
                on(BLACK).rbox((0.2, 0.01, 0.006), (x, y0 + k * 0.03, 0.242), 0.002)
        on(CHROME).rbox((0.022, 0.1, 0.02), (x + 0.15, 1.02, 0.25), 0.006)
        on(WHITE).rbox((0.12, 0.05, 0.003), (x, 1.48, 0.243), 0.001)
    on(CHROME).rbox((0.04, 0.05, 0.02), (0.36, 0.93, 0.262), 0.008)
    return t.skins


def file_cabinet():
    t = Teile()
    on = t.on
    on(T2).rbox((0.6, 1.36, 0.6), (0, 0.7, 0), 0.012)
    on(DARK).rbox((0.56, 0.04, 0.56), (0, 0.02, 0), 0.005)
    for k in range(4):
        y = 0.2 + k * 0.33
        on(T).rbox((0.56, 0.31, 0.018), (0, y, 0.303), 0.006)
        on(CHROME).tube([(-0.09, y + 0.05, 0.315), (-0.09, y + 0.05, 0.34), (0.09, y + 0.05, 0.34), (0.09, y + 0.05, 0.315)], 0.007, seg=6)
        on(PAPER).rbox((0.13, 0.045, 0.004), (0, y + 0.11, 0.313), 0.001)
    on(0x8a6a48).rbox((0.34, 0.06, 0.26), (-0.05, 1.41, 0.02), 0.01)
    on(PAPER).rbox((0.3, 0.05, 0.22), (-0.04, 1.46, 0.02), 0.004)
    return t.skins


def waiting_bench():
    """Wartebank 1,5 m: drei Polsterschalen auf einem Träger (Sitzhöhe 0,4 m)."""
    t = Teile()
    on = t.on
    on(DARK).rbox((1.5, 0.05, 0.07), (0, 0.28, 0), 0.012)
    for sx in (-1, 1):
        on(CHROME).tube([(sx * 0.55, 0.28, 0), (sx * 0.55, 0.05, 0)], 0.028, seg=8)
        on(CHROME).rbox((0.06, 0.04, 0.52), (sx * 0.55, 0.022, 0), 0.015)
    for k in (-1, 0, 1):
        x = k * 0.51
        cushion(on(T), (0.48, 0.09, 0.46), (x, 0.36, 0.03))
        cushion(on(T), (0.48, 0.42, 0.075), (x, 0.62, -0.21), tilt=-0.18)
        on(DARK).rbox((0.44, 0.36, 0.02), (x, 0.61, -0.26), 0.008, -0.18)
    for x in (-0.765, 0.765):
        on(CHROME).tube([(x, 0.3, -0.15), (x, 0.55, -0.17), (x, 0.55, 0.2), (x, 0.3, 0.2)], 0.014, seg=8)
        on(BLACK).rbox((0.05, 0.025, 0.3), (x, 0.565, 0.02), 0.01)
    return t.skins


def counter(w=5.4):
    """Tresen 5,4 (kurz 2,6) x 0,9 m, 1,1 m hoch: Kassettenfront, Fußleiste, Steinplatte, Kasse, Kartenleser, Klingel. Kundschaft steht vorn (+z)."""
    t = Teile()
    on = t.on
    on(T2).rbox((w - 0.04, 0.98, 0.8), (0, 0.51, 0), 0.02)
    on(DARK).rbox((w - 0.1, 0.1, 0.84), (0, 0.05, 0), 0.008)
    n = round(w / 0.77)
    for k in range(n):
        x = (k - (n - 1) / 2) * 0.76
        on(T).rbox((0.68, 0.72, 0.035), (x, 0.55, 0.405), 0.016)
        on(T2).rbox((0.52, 0.56, 0.02), (x, 0.55, 0.42), 0.012)
    on(CHROME).tube([(-w / 2 + 0.1, 0.16, 0.5), (w / 2 - 0.1, 0.16, 0.5)], 0.02, seg=8)
    for x in (-w / 2 + 0.3, 0.0, w / 2 - 0.3):
        on(CHROME).tube([(x, 0.16, 0.5), (x, 0.16, 0.4)], 0.014, seg=6)
    on(0xd8d6d0).rbox((w + 0.22, 0.055, 1.06), (0, 1.035, 0.02), 0.02)
    on(0xb0aca4).rbox((w + 0.18, 0.02, 1.02), (0, 1.0, 0.02), 0.006)
    x = w / 2 - 1.0  # Kasse, Bildschirm zum Personal
    on(DARK).rbox((0.4, 0.1, 0.4), (x, 1.115, -0.12), 0.012)
    on(BLACK).rbox((0.36, 0.26, 0.03), (x, 1.31, -0.05), 0.012, 0.25)
    on('schirm').rbox((0.32, 0.22, 0.004), (x, 1.31, -0.07), 0.001, 0.25)
    on(BLACK).rbox((0.18, 0.08, 0.02), (x, 1.36, 0.06), 0.008)
    on(0x3ad07a).rbox((0.15, 0.045, 0.003), (x, 1.36, 0.071), 0.001)
    on(BLACK).rbox((0.085, 0.03, 0.16), (x + 0.42, 1.085, 0.28), 0.012, 0.25)
    on('schirm').rbox((0.065, 0.004, 0.05), (x + 0.42, 1.105, 0.24), 0.001, 0.25)
    on(PAPER).rbox((0.06, 0.004, 0.14), (x + 0.1, 1.17, 0.02), 0.001, 0.5)
    lathe(on(CHROME), [(0.0, 1.064), (0.05, 1.064), (0.052, 1.075), (0.045, 1.1), (0.02, 1.115), (0.0, 1.117)], x - 0.7, 0.3, 14)
    on(DARK).ellipsoid((x - 0.7, 1.122, 0.3), (0.009, 0.01, 0.009), 6, 4)
    for k, c in enumerate((0x2f6aa8, 0xb03a2e, 0x35784a)):  # Prospekte
        on(c).rbox((0.11, 0.17, 0.02), (-w / 2 + 0.4 + k * 0.13, 1.16, 0.25), 0.003, -0.25)
    on(0xb8c4ca).rbox((0.42, 0.06, 0.1), (-w / 2 + 0.53, 1.09, 0.26), 0.008)
    return t.skins


def crate():
    """Munitions- oder Transportkiste 0,9 m: Bretter, Leisten, Griffe, Schablonenschrift."""
    t = Teile()
    on = t.on
    on(T2).rbox((0.84, 0.6, 0.84), (0, 0.32, 0), 0.01)
    for k in range(4):
        y = 0.11 + k * 0.148
        for sz in (-1, 1):
            on(T).rbox((0.86, 0.136, 0.022), (0, y, sz * 0.43), 0.006)
            on(T).rbox((0.022, 0.136, 0.86), (sz * 0.43, y, 0), 0.006)
    for k in range(6):
        on(T).rbox((0.142, 0.03, 0.9), (-0.375 + k * 0.15, 0.645, 0), 0.007)
    for sx in (-1, 1):
        for sz in (-1, 1):
            on(DARK).rbox((0.05, 0.64, 0.05), (sx * 0.43, 0.33, sz * 0.43), 0.008)
        on(0x6a5a3a).tube([(sx * 0.45, 0.44, -0.12), (sx * 0.49, 0.38, -0.08), (sx * 0.49, 0.38, 0.08), (sx * 0.45, 0.44, 0.12)], 0.012, seg=6)
    t.text(PAPER, lambda u, y, o: (u, y, 0.443 + o), 'NR 47', 0.0, 0.33, 0.1, 0.002)
    return t.skins


def workbench():
    """Werkbank 2,4 m: Holzplatte, Schraubstock, Schubladen, Werkzeugwand."""
    t = Teile()
    on = t.on
    on(OAK).rbox((2.4, 0.07, 0.8), (0, 0.87, 0), 0.012)
    for sx in (-1, 1):
        for z in (-0.32, 0.32):
            on(T2).rbox((0.07, 0.84, 0.07), (sx * 1.12, 0.42, z), 0.01)
    on(T2).rbox((2.2, 0.03, 0.66), (0, 0.2, 0), 0.006)
    on(T).rbox((0.6, 0.6, 0.68), (0.72, 0.52, 0), 0.012)
    for k in range(4):
        on(T2).rbox((0.56, 0.13, 0.016), (0.72, 0.3 + k * 0.146, 0.345), 0.005)
        on(CHROME).rbox((0.3, 0.014, 0.02), (0.72, 0.34 + k * 0.146, 0.36), 0.005)
    on(T).rbox((2.4, 0.9, 0.03), (0, 1.42, -0.38), 0.008)
    rnd = random.Random(4)
    for k in range(8):
        x, h = -1.0 + k * 0.26, rnd.uniform(0.2, 0.32)
        if k % 3 == 0:  # Hammer
            on(OAK).tube([(x, 1.3, -0.345), (x, 1.3 + h, -0.345)], 0.013, seg=6)
            on(STEEL).rbox((0.12, 0.04, 0.035), (x, 1.3 + h, -0.34), 0.01)
        elif k % 3 == 1:  # Schraubenschlüssel
            on(CHROME).rbox((0.022, h, 0.01), (x, 1.32 + h / 2, -0.35), 0.004)
            for y in (1.32, 1.32 + h):
                on(CHROME).tube([(x, y, -0.356), (x, y, -0.344)], 0.026, seg=6)
        else:  # Schraubendreher
            on(0xb03a2e if k % 2 else 0xd8a020).tube([(x, 1.32 + h * 0.55, -0.345), (x, 1.32 + h, -0.345)], 0.016, seg=8)
            on(CHROME).tube([(x, 1.32, -0.345), (x, 1.32 + h * 0.55, -0.345)], 0.006, seg=6)
    on(0x2f5a7a).rbox((0.16, 0.12, 0.24), (-0.85, 0.96, 0.24), 0.02)
    for z in (0.36, 0.42):
        on(STEEL).rbox((0.18, 0.09, 0.035), (-0.85, 1.04, z), 0.008)
    on(CHROME).tube([(-0.85, 0.98, 0.36), (-0.85, 0.98, 0.54)], 0.014, seg=8)
    on(CHROME).tube([(-0.95, 0.98, 0.53), (-0.75, 0.98, 0.53)], 0.008, seg=6)
    on(0xa82a22).rbox((0.4, 0.17, 0.2), (0.0, 0.99, 0.05), 0.015)
    on(BLACK).tube([(-0.1, 1.07, 0.05), (-0.08, 1.12, 0.05), (0.08, 1.12, 0.05), (0.1, 1.07, 0.05)], 0.01, seg=6)
    return t.skins


def luggage():
    """Gepäckwagen des Hotels mit zwei Koffern und Reisetasche."""
    t = Teile()
    on = t.on
    on(0x6a2030).rbox((1.1, 0.05, 0.6), (0, 0.2, 0), 0.015)
    on(GOLD).rbox((1.14, 0.035, 0.64), (0, 0.17, 0), 0.012)
    for x in (-0.45, 0.45):
        for z in (-0.22, 0.22):
            on(BLACK).tube([(x, 0.075, z - 0.02), (x, 0.075, z + 0.02)], 0.075, seg=14)
    for sz in (-1, 1):
        arch = [(-0.52, 0.2), (-0.52, 1.25)] + [(-0.52 * math.cos(k / 8 * math.pi), 1.25 + 0.42 * math.sin(k / 8 * math.pi)) for k in range(1, 8)] + [(0.52, 1.25), (0.52, 0.2)]
        on(GOLD).tube([(x, y, sz * 0.27 * (1 - 0.0 * y)) for x, y in arch], 0.02, seg=8)
    on(GOLD).tube([(-0.0, 1.67, -0.27), (0.0, 1.67, 0.27)], 0.018, seg=8)
    for x, w, h, d, c in ((-0.24, 0.46, 0.62, 0.26, 0x2a4a7a), (0.28, 0.4, 0.44, 0.24, 0x8a3a2a)):
        on(c).rbox((w, h, d), (x, 0.23 + h / 2, 0), 0.05)
        for dx in (-0.12, 0.0, 0.12):
            on(BLACK).rbox((0.012, h * 0.86, d + 0.008), (x + dx, 0.23 + h / 2, 0), 0.003)
        on(BLACK).tube([(x - 0.07, 0.23 + h, 0), (x - 0.06, 0.27 + h, 0), (x + 0.06, 0.27 + h, 0), (x + 0.07, 0.23 + h, 0)], 0.011, seg=6)
    on(0x5a4428).ellipsoid((0.28, 0.82, 0), (0.24, 0.13, 0.13), 14, 8)
    return t.skins


def meeting_table():
    """Besprechungs- oder Lesetisch 3,0 x 1,2 m mit Unterlagen und Leselampe."""
    t = Teile()
    on = t.on
    on(OAK).rbox((3.0, 0.05, 1.2), (0, 0.72, 0), 0.02)
    for sx in (-1, 1):
        on(DARK).rbox((0.09, 0.66, 0.5), (sx * 1.1, 0.37, 0), 0.02)
        on(DARK).rbox((0.12, 0.04, 0.9), (sx * 1.1, 0.02, 0), 0.015)
    on(DARK).rbox((2.2, 0.05, 0.08), (0, 0.6, 0), 0.01)
    for x, z, r in ((-1.0, 0.3, 0), (0.1, 0.32, 0), (1.05, 0.28, 0), (-0.6, -0.32, 0), (0.7, -0.3, 0)):
        on(PAPER).rbox((0.21, 0.006, 0.297), (x, 0.748, z), 0.001)
        on(PAPER).rbox((0.21, 0.006, 0.297), (x + 0.035, 0.754, z - 0.02), 0.001)
        on(0x2a5f9c).tube([(x + 0.17, 0.752, z - 0.08), (x + 0.2, 0.752, z + 0.06)], 0.005, seg=6)
    for k, c in enumerate(BOOKS[:3]):
        on(c).rbox((0.24, 0.035, 0.17), (-0.05, 0.765 + k * 0.036, -0.3), 0.005)
    on(DARK).rbox((0.7, 0.02, 0.1), (0, 0.755, 0.0), 0.006)
    on(GOLD).tube([(0, 0.76, 0), (0, 1.08, 0)], 0.011, seg=8)
    on(0x1f5a3a).tube([(-0.2, 1.1, 0), (0.2, 1.1, 0)], 0.055, seg=12)
    on('licht').rbox((0.36, 0.01, 0.06), (0, 1.045, 0), 0.003)
    return t.skins


def kids_table():
    t = Teile()
    on = t.on
    on(T).rbox((1.4, 0.04, 1.0), (0, 0.45, 0), 0.018)
    on(CREAM).rbox((1.24, 0.05, 0.84), (0, 0.405, 0), 0.01)
    legs(on, CREAM, 0.58, 0.38, 0.4, 0.035, 0.02, 10)
    for x, z, c in ((-0.36, 0.16, 0xf2c200), (0.3, 0.1, 0x2f80c8), (0.0, -0.26, 0x3fa34d)):
        on(PAPER).rbox((0.3, 0.005, 0.22), (x, 0.4725, z), 0.001)
        on(c).ellipsoid((x - 0.05, 0.4755, z), (0.05, 0.002, 0.05), 10, 4)
        on(0xc9473a).rbox((0.11, 0.002, 0.03), (x + 0.05, 0.476, z + 0.05), 0.0008)
    lathe(on(0xc9473a), [(0.0, 0.47), (0.05, 0.47), (0.055, 0.56), (0.048, 0.56), (0.0, 0.5)], 0.05, 0.3, 12)
    for k in range(6):
        a = k / 6 * TAU
        on((0xf2c200, 0x2f80c8, 0x3fa34d, 0xb455e0, 0xe07b1a, 0xf08a9c)[k]).tube([(0.05 + 0.02 * math.cos(a), 0.5, 0.3 + 0.02 * math.sin(a)), (0.05 + 0.045 * math.cos(a), 0.62, 0.3 + 0.045 * math.sin(a))], 0.007, seg=6)
    return t.skins


def water_cooler():
    t = Teile()
    on = t.on
    on(WHITE).rbox((0.34, 1.0, 0.34), (0, 0.52, 0), 0.03)
    on(DARK).rbox((0.24, 0.24, 0.02), (0, 0.78, 0.166), 0.01)
    for x, c in ((-0.05, 0x2f80c8), (0.05, 0xc03a2a)):
        on(c).rbox((0.03, 0.03, 0.05), (x, 0.86, 0.19), 0.006)
    on(STEEL).rbox((0.2, 0.015, 0.08), (0, 0.665, 0.2), 0.004)
    lathe(on(0x7ab4dc), [(0.05, 1.0), (0.06, 1.06), (0.14, 1.12), (0.145, 1.2), (0.135, 1.22), (0.145, 1.24), (0.145, 1.38), (0.13, 1.42), (0.0, 1.43)], seg=18)
    on(WHITE).tube([(0.2, 0.62, 0.0), (0.2, 0.9, 0.0)], 0.04, seg=12)
    return t.skins


def cakes():
    """Zwei Tortenplatten auf Füßen, eine Torte angeschnitten."""
    t = Teile()
    on = t.on
    for x, h, c, top in ((-0.24, 0.16, 0x5a3420, 0xc8384a), (0.24, 0.1, 0xe8c890, 0xf0ece0)):
        lathe(on(WHITE), [(0.0, 0.0), (0.09, 0.0), (0.08, 0.012), (0.018, 0.03), (0.018, h - 0.02), (0.05, h), (0.2, h + 0.005), (0.205, h + 0.018), (0.0, h + 0.014)], x, 0, 20)
        n, cut = 20, 4 if x > 0 else 0
        for k in range(n - cut):
            a, b = k / n * TAU, (k + 1) / n * TAU
            p = lambda r, y, w, x=x: (x + r * math.cos(w), y, r * math.sin(w))
            y0, y1 = h + 0.018, h + 0.12
            on(c).face([p(0.16, y0, a), p(0.16, y0, b), p(0.16, y1, b), p(0.16, y1, a)], (math.cos(a), 0, math.sin(a)))
            on(top).face([p(0, y1, a), p(0.162, y1, a), p(0.162, y1, b)], (0, 1, 0))
            if k % 2 == 0:
                on(0xb0202a if x < 0 else WHITE).ellipsoid(p(0.12, y1 + 0.012, a), (0.018, 0.016, 0.018), 8, 5)
        if cut:
            for w, s in ((0.0, -1), ((n - cut) / n * TAU, 1)):
                on(0xd8a860).face([p(0, y0, w), p(0.16, y0, w), p(0.16, y1, w), p(0, y1, w)], (-s * math.sin(w), 0, s * math.cos(w)))
    return t.skins


MODELS = {
    'Sofa': sofa, 'Sessel': lambda: sofa(1.0, 1), 'Couchtisch': coffee_table, 'Bett': bed, 'Nachttisch': nightstand, 'Esstisch': table, 'Stuhl': chair, 'Schalenstuhl': shell_chair,
    'Buerostuhl': office_chair, 'Schreibtisch': desk, 'Schultisch': school_desk, 'Cafetisch': cafe_table, 'Kaffeemaschine': espresso, 'Buecherregal': bookcase,
    'Buecherwand': lambda: bookcase(1.3, True), 'Fernseher': tv, 'Pflanze': plant, 'Kueche': kitchen, 'Stehlampe': floor_lamp, 'Kleiderschrank': wardrobe, 'Tresor': safe,
    'Waffenschrank': gun_cabinet, 'Kirchenbank': pew, 'Altar': altar, 'Laufband': treadmill, 'Hantelbank': bench_press, 'Kurzhanteln': dumbbells, 'Krankenbett': hospital_bed,
    'Stockbett': bunk, 'Spind': lockers, 'Aktenschrank': file_cabinet, 'Wartebank': waiting_bench, 'Tresen': counter, 'Tresenkurz': lambda: counter(2.6), 'Konferenztisch': meeting_table, 'Kindertisch': kids_table, 'Wasserspender': water_cooler, 'Kuchenplatte': cakes, 'Kiste': crate, 'Werkbank': workbench, 'Gepaeckwagen': luggage,
}


def main():
    sc = scene()
    models = {}
    for name, build in MODELS.items():
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 10000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in build().items()})
    path = os.environ.get('EINRICHTUNG_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'furnishing.bin'))
    print('EINRICHTUNG', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{min(c[i] for c in co):.2f}..{max(c[i] for c in co):.2f}' for i in (0, 2, 1)))


main()
