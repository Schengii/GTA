"""Modelliert die Einrichtung der Läden (Kiosk, Burger-Bude, Juwelier, Werkstatt, Bank, Waffenladen, Kommando) und schreibt src/world/shopfit.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/laden.py
Wie `einrichtung.py`: Meter, Fuß bei y = 0, Vorderseite +z; `stoff` nimmt die Farbe der Aufstellung an. Maße der Kästen aus `world/interior.ts`.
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

BLACK, DARK, STEEL, CHROME, WHITE = 0x17181a, 0x2a2d31, 0x8d949b, 0xc9ced3, 0xf0efe8
RED, YELLOW, BLUE, GREEN, ORANGE = 0xc8281c, 0xf2c200, 0x2a6fd8, 0x2fa84f, 0xe07b1a
GOLD, GOODS = 0xc9a227, [0xd8342a, 0x2a6fd8, 0xf2c200, 0x2fa84f, 0xf07a1a, 0x7a3ab8, 0xeeeeea, 0x3a2a22, 0x1f8f8a, 0xe86a9a]
T, T2 = 'stoff', 'stoff2'


def front(z=0.0):
    """Schriftebene mit Blick nach +z."""
    return lambda u, v, o=0.0: (u, v, z + o)


def bottle(on, x, y, z, c, h=0.3, r=0.036):
    lathe(on(c), [(r, 0), (r, h * 0.22)], x, z, 6, y)
    lathe(on(WHITE), [(r, h * 0.22), (r, h * 0.46)], x, z, 6, y)
    lathe(on(c), [(r, h * 0.46), (r, h * 0.62), (r * 0.42, h * 0.8), (r * 0.42, h * 0.92)], x, z, 6, y)
    lathe(on(RED if c == WHITE else WHITE), [(r * 0.5, h * 0.92), (r * 0.5, h), (0.0, h)], x, z, 4, y)


def can(on, x, y, z, c, h=0.12, r=0.034):
    lathe(on(c), [(r, 0.0), (r, h - 0.006)], x, z, 7, y)
    lathe(on(CHROME), [(r, h - 0.006), (r * 0.9, h), (0.0, h - 0.004)], x, z, 7, y)


def packet(on, x, y, z, c, w, h, d, face=1):
    """Schachtel mit hellem Etikett auf der Vorderseite (z)."""
    on(c).rbox((w, h, d), (x, y + h / 2, z), 0)
    on(WHITE if c != 0xeeeeea else RED).rbox((w * 0.62, h * 0.3, 0.003), (x, y + h * 0.6, z + face * (d / 2 + 0.002)), 0)


def bag(on, x, y, z, c, w=0.17, h=0.24):
    """Aufgeblasene Tüte."""
    rows = []
    for v, k, d in ((0, 1, 0.004), (0.12, 0.92, 0.035), (0.5, 0.88, 0.05), (0.88, 0.92, 0.035), (1, 1, 0.004)):
        rows.append([(x + w / 2 * k * math.cos(a), y + h * v, z + d * math.sin(a)) for a in [i / 8 * TAU for i in range(9)]])
    on(c).grid(rows, lambda p: (p[0] - x, 0, (p[2] - z) * 6))
    on(WHITE if c != 0xeeeeea else RED).rbox((w * 0.5, h * 0.22, 0.004), (x, y + h * 0.55, z + 0.049), 0)
    on(WHITE if c != 0xeeeeea else RED).rbox((w * 0.5, h * 0.22, 0.004), (x, y + h * 0.55, z - 0.049), 0)


def tyre(on, c, axis, r=0.3, w=0.2, rim=True, seg=16):
    """Reifen um c, Achse 'x', 'y' oder 'z', mit Felge und fünf Speichen."""
    def P(a, rr, t):
        u, v = rr * math.cos(a), rr * math.sin(a)
        return {'x': (c[0] + t, c[1] + v, c[2] + u), 'y': (c[0] + u, c[1] + t, c[2] + v), 'z': (c[0] + u, c[1] + v, c[2] + t)}[axis]
    prof = [(0.62, -0.42), (0.8, -0.5), (0.96, -0.4), (1.0, -0.2), (1.0, 0.2), (0.96, 0.4), (0.8, 0.5), (0.62, 0.42)]
    rows = [[P(i / seg * TAU, r * q, w * t) for q, t in prof] for i in range(seg + 1)]
    mid = {'x': 0, 'y': 1, 'z': 2}[axis]

    def out(p):
        d = [p[i] - c[i] for i in range(3)]
        k = math.sqrt(sum(d[i] ** 2 for i in range(3) if i != mid)) or 1
        return [d[i] * (1 - 0.8 * r / k) if i != mid else d[i] * 1.2 for i in range(3)]
    on(0x1b1b1d).grid(rows, out)
    if not rim:
        return
    on(0x9aa0a6).tube([P(0, 0, -w * 0.36), P(0, 0, w * 0.1)], r * 0.64, seg=seg, caps=False)
    on(0x55595e).tube([P(0, 0, -w * 0.05), P(0, 0, 0)], r * 0.63, seg=seg)
    for s in (0.12,):
        for k in range(5):
            a = k / 5 * TAU
            beam(on(CHROME), P(a, r * 0.1, w * s), P(a, r * 0.62, w * s), r * 0.16, w * 0.12)
        on(CHROME).tube([P(0, 0, 0), P(0, 0, w * 0.24)], r * 0.15, seg=8)


# --- Kiosk -----------------------------------------------------------------------------------------------------------------

def gondola():
    """Warenregal, 0,94 (z) x 1,56 x 3,3 m (x), beidseitig drei Böden mit Preisschienen: Tüten, Schachteln, Dosen, Flaschen, Kopfregal."""
    t = Teile()
    on = t.on
    rnd = random.Random(3)
    on(0x3a4652).rbox((3.2, 1.5, 0.05), (0, 0.8, 0), 0)
    on(DARK).rbox((3.22, 0.14, 0.9), (0, 0.07, 0), 0.01)
    for x in (-1.6, 0, 1.6):
        on(0x55616d).rbox((0.05, 1.5, 0.08), (x, 0.79, 0), 0.006)
    on(T).rbox((3.3, 0.1, 0.96), (0, 1.55, 0), 0.02)
    on(WHITE).rbox((3.0, 0.035, 0.966), (0, 1.55, 0), 0)
    for lv in range(3):
        y = 0.18 + lv * 0.45
        on(0xb8bcc0).rbox((3.18, 0.025, 0.9), (0, y, 0), 0.004)
        for s in (-1, 1):
            on(WHITE).rbox((3.18, 0.045, 0.008), (0, y + 0.004, s * 0.454), 0)
            for k in range(9):
                on((YELLOW, RED, WHITE)[(k + lv) % 3] if k % 4 else RED).rbox((0.07, 0.032, 0.004), (-1.42 + k * 0.355, y + 0.004, s * 0.46), 0)
            x, kind = -1.52, (lv + (s > 0)) % 4
            while x < 1.42:
                run = rnd.uniform(0.34, 0.6)
                c, end = rnd.choice(GOODS), min(1.54, x + run)
                yy = y + 0.013
                if kind == 0:
                    while x + 0.17 < end:
                        bag(on, x + 0.09, yy, s * (0.33 + rnd.uniform(-0.02, 0.02)), c, 0.165, rnd.uniform(0.22, 0.26))
                        x += 0.18
                elif kind == 1:
                    w, h = rnd.choice(((0.11, 0.28), (0.15, 0.22), (0.19, 0.16)))
                    while x + w < end:
                        packet(on, x + w / 2, yy, s * 0.32, c, w - 0.008, h, 0.2, s)
                        x += w
                elif kind == 2:
                    while x + 0.075 < end:
                        for hh in (0, 0.121):
                            can(on, x + 0.038, yy + hh, s * 0.38, c)
                        x += 0.078
                else:
                    while x + 0.085 < end:
                        bottle(on, x + 0.042, yy, s * 0.38, c, 0.29)
                        x += 0.09
                x = max(x, end) if x + 0.05 > end else end
                x += 0.02
                kind = (kind + 1) % 4
    return t.skins


def fridge():
    """Kühlschrankwand 5,8 x 2,3 x 0,9 m mit vier Glastüren (Scheibe setzt das Spiel): Rahmen, Griffe, Böden, Flaschen, Blende."""
    t = Teile()
    on = t.on
    rnd = random.Random(8)
    F = 0xdfe3e6
    on(F).rbox((5.8, 0.24, 0.9), (0, 0.12, 0), 0.01)
    for k in range(14):
        on(0x6a7077).rbox((0.3, 0.012, 0.006), (-2.6 + k * 0.4, 0.12, 0.452), 0)
        on(0x6a7077).rbox((0.3, 0.012, 0.006), (-2.6 + k * 0.4, 0.08, 0.452), 0)
    on(T).rbox((5.8, 0.24, 0.92), (0, 2.2, 0), 0.02)
    t.text(WHITE, front(0.462), 'EISKALTE GETRÄNKE', 0, 2.14, 0.15)
    for x in (-2.85, 2.85):
        on(F).rbox((0.1, 2.0, 0.9), (x, 1.15, 0), 0.01)
    for k in range(5):
        x = -2.8 + k * 1.4
        on(CHROME).rbox((0.07, 1.88, 0.05), (max(-2.78, min(2.78, x)), 1.16, 0.445), 0.008)
        if k < 4:
            on(CHROME).rbox((1.36, 0.05, 0.05), (x + 0.7, 0.26, 0.445), 0.008)
            on(CHROME).rbox((1.36, 0.05, 0.05), (x + 0.7, 2.06, 0.445), 0.008)
            on(BLACK).tube([(x + 1.27, 0.85, 0.47), (x + 1.27, 0.9, 0.51), (x + 1.27, 1.4, 0.51), (x + 1.27, 1.45, 0.47)], 0.014, seg=5)
            on(0x6a7077).rbox((0.02, 1.8, 0.7), (x, 1.15, 0.05), 0) if k else None
    for lv in range(4):
        y = 0.3 + lv * 0.45
        on(0xb4babf).rbox((5.6, 0.02, 0.66), (0, y, 0.02), 0)
        on(WHITE).rbox((5.6, 0.035, 0.008), (0, y, 0.355), 0)
        x = -2.68
        while x < 2.66:
            n, c = rnd.randint(3, 6), rnd.choice(GOODS)
            tall = rnd.random() < 0.65 or lv == 0
            for _ in range(n):
                if x > 2.66:
                    break
                if any(abs(x - q) < 0.05 for q in (-1.4, 0, 1.4)):
                    x += 0.06
                if tall:
                    bottle(on, x, y + 0.01, 0.27, c, 0.31, 0.037)
                else:
                    can(on, x, y + 0.01, 0.28, c, 0.13)
                    can(on, x, y + 0.141, 0.28, c, 0.13)
                x += 0.096
    return t.skins


def tobacco():
    """Tabakregal 4,2 x 1,25 x 0,3 m, Unterkante y = 0, Rückseite z = 0: Holzrahmen, vier Reihen Schachteln mit Warnfeld, Preisleisten."""
    t = Teile()
    on = t.on
    rnd = random.Random(5)
    W = 0x5a4632
    on(W).rbox((4.2, 1.25, 0.03), (0, 0.625, 0.015), 0)
    for x in (-2.08, -1.04, 0, 1.04, 2.08):
        on(W).rbox((0.04, 1.25, 0.26), (x, 0.625, 0.13), 0.004)
    on(W).rbox((4.24, 0.06, 0.3), (0, 1.25, 0.14), 0.01)
    for r in range(4):
        y = 0.04 + r * 0.3
        on(0x7a6248).rbox((4.12, 0.02, 0.24), (0, y, 0.13), 0)
        on(WHITE).rbox((4.12, 0.03, 0.006), (0, y, 0.254), 0)
        for b in range(4):
            c = rnd.choice(GOODS)
            for k in range(9):
                if k % 3 == 0:
                    c = rnd.choice(GOODS)
                x = -2.0 + b * 1.04 + k * 0.105
                on(c).rbox((0.09, 0.2, 0.05), (x, y + 0.112, 0.2), 0)
                on(WHITE).rbox((0.084, 0.07, 0.003), (x, y + 0.06, 0.227), 0)
                on(BLACK).rbox((0.06, 0.012, 0.003), (x, y + 0.066, 0.229), 0)
    return t.skins


def coffee_bar():
    """Kaffeestation 2,6 x 0,95 m: Unterschrank, Vollautomat mit Bildschirm, Becherspender, Mikrowelle, Deckel, Mülleinwurf."""
    t = Teile()
    on = t.on
    W = 0x8a6a3c
    on(W).rbox((2.6, 0.86, 0.94), (0, 0.45, 0), 0.01)
    on(BLACK).rbox((2.56, 0.08, 0.9), (0, 0.04, 0), 0)
    on(0x3a3f45).rbox((2.66, 0.05, 1.0), (0, 0.905, 0), 0.012)
    for k in range(4):
        x = -0.96 + k * 0.64
        on(0x9c7a48).rbox((0.6, 0.72, 0.02), (x, 0.47, 0.478), 0.008)
        on(CHROME).tube([(x + 0.2, 0.7, 0.51), (x + 0.2, 0.55, 0.51)], 0.01, seg=5)
    on(BLACK).rbox((0.24, 0.14, 0.012), (0.96, 0.7, 0.49), 0.01)
    x = -0.65  # Vollautomat
    on(DARK).rbox((0.62, 0.86, 0.56), (x, 1.36, -0.08), 0.03)
    on(BLACK).rbox((0.54, 0.36, 0.06), (x, 1.52, 0.2), 0.012)
    on('schirm').rbox((0.4, 0.24, 0.008), (x, 1.54, 0.234), 0)
    on(BLACK).rbox((0.36, 0.3, 0.02), (x, 1.14, 0.205), 0.006)
    on(CHROME).rbox((0.16, 0.05, 0.12), (x, 1.31, 0.24), 0.012)
    for d in (-0.035, 0.035):
        on(CHROME).tube([(x + d, 1.29, 0.26), (x + d, 1.24, 0.26)], 0.01, seg=6)
    on(CHROME).rbox((0.44, 0.03, 0.24), (x, 0.96, 0.28), 0.008)
    lathe(on(WHITE), [(0.028, 0), (0.038, 0.1), (0.041, 0.105)], x, 0.27, 9, 0.978)
    for d in (-0.16, 0.16):
        on(0x4a3020).tube([(x + d, 1.79, -0.1), (x + d, 1.99, -0.1)], 0.12, seg=10)
        on(BLACK).tube([(x + d, 1.99, -0.1), (x + d, 2.01, -0.1)], 0.125, seg=10)
    for k in range(4):  # Becherstapel
        for j in range(5):
            lathe(on(WHITE if k % 2 else 0xb5793a), [(0.03, 0), (0.04, 0.09), (0.043, 0.095)], -0.12 + k * 0.1, -0.15, 8, 0.93 + j * 0.05)
    on(STEEL).rbox((0.56, 0.34, 0.42), (0.68, 1.1, -0.06), 0.015)  # Mikrowelle
    on(BLACK).rbox((0.38, 0.26, 0.012), (0.61, 1.1, 0.155), 0.008)
    on('schirm').rbox((0.09, 0.03, 0.006), (0.89, 1.2, 0.153), 0)
    for r in range(4):
        for c in range(3):
            on(CHROME).rbox((0.02, 0.018, 0.006), (0.862 + c * 0.028, 1.13 - r * 0.028, 0.154), 0)
    on(0x7a5a3a).rbox((0.36, 0.1, 0.22), (0.2, 0.98, 0.26), 0.008)
    for k in range(5):
        on((RED, WHITE, 0x7a4a20, YELLOW, GREEN)[k]).rbox((0.05, 0.08, 0.16), (0.06 + k * 0.07, 1.03, 0.26), 0)
    return t.skins


def newspapers():
    """Zeitungsständer 1,4 x 1,3 x 0,5 m: drei schräge Fächer mit gestaffelten Zeitungen und Magazinen."""
    t = Teile()
    on = t.on
    rnd = random.Random(12)
    for x in (-0.68, 0.68):
        on(0x3a3f47).rbox((0.03, 1.3, 0.46), (x, 0.65, 0), 0.008)
    on(0x3a3f47).rbox((1.36, 1.3, 0.03), (0, 0.65, -0.22), 0)
    on(BLUE).rbox((1.4, 0.16, 0.05), (0, 1.3, -0.18), 0.012)
    t.text(WHITE, front(-0.154), 'PRESSE', 0, 1.26, 0.1)
    for r in range(3):
        y, z = 0.14 + r * 0.38, 0.12 - r * 0.1
        on(0x4a515a).rbox((1.34, 0.02, 0.2), (0, y, z), 0)
        on(CHROME).tube([(-0.66, y + 0.09, z + 0.11), (0.66, y + 0.09, z + 0.11)], 0.008, seg=5)
        for k in range(5):
            x, c = -0.53 + k * 0.265, rnd.choice(GOODS)
            for j in range(3):
                zz = z - 0.02 - j * 0.02
                tilt = lambda v, zz=zz: zz + 0.06 - v * 0.09  # noqa: E731
                a, b = 0.012, 0.32 + j * 0.012
                f = [(x - 0.115, y + a, tilt(0)), (x + 0.115, y + a, tilt(0)), (x + 0.115, y + b, tilt(1)), (x - 0.115, y + b, tilt(1))]
                on(0xe9e4d4 if (k + r) % 2 else c).face(f, (0, 0.2, 1))
                if j == 0:
                    o = 0.004
                    on(BLACK if (k + r) % 2 else WHITE).face([(x - 0.1, y + b * 0.8, tilt(0.78) + o), (x + 0.1, y + b * 0.8, tilt(0.78) + o), (x + 0.1, y + b * 0.93, tilt(0.93) + o), (x - 0.1, y + b * 0.93, tilt(0.93) + o)], (0, 0.2, 1))
                    on(0x8a8f95 if (k + r) % 2 else 0xe8b88a).face([(x - 0.1, y + b * 0.35, tilt(0.33) + o), (x + 0.03, y + b * 0.35, tilt(0.33) + o), (x + 0.03, y + b * 0.72, tilt(0.7) + o), (x - 0.1, y + b * 0.72, tilt(0.7) + o)], (0, 0.2, 1))
    return t.skins


# --- Burger-Bude -----------------------------------------------------------------------------------------------------------

def booth():
    """Diner-Bank 1,3 m (x), Sitz 0,65 m hoch unter der Hüfte der Gäste, Lehne hinten (-z): Steppnähte, Chromleiste, Sockel."""
    t = Teile()
    on = t.on
    on(BLACK).rbox((1.24, 0.1, 0.46), (0, 0.05, -0.02), 0)
    on(T2).rbox((1.3, 0.36, 0.56), (0, 0.28, -0.03), 0.02)
    on(CHROME).rbox((1.31, 0.03, 0.57), (0, 0.44, -0.03), 0.008)
    for k in range(5):
        x = -0.52 + k * 0.26
        on(T).rbox((0.255, 0.12, 0.54), (x, 0.51, -0.0), 0.035)
        on(T).rbox((0.255, 0.6, 0.12), (x, 0.86, -0.24), 0.045)
    on(T).rbox((1.3, 0.12, 0.14), (0, 1.17, -0.245), 0.05)
    on(T2).rbox((1.28, 1.05, 0.05), (0, 0.65, -0.315), 0.015)
    on(CHROME).rbox((1.31, 0.025, 0.02), (0, 1.09, -0.17), 0.006)
    return t.skins


def diner_table():
    """Dinertisch 1,3 x 0,9 m, Oberkante 0,76: Resopal mit Riffelchromkante, Säulenfuß, Serviettenspender, Flaschen, Streuer."""
    t = Teile()
    on = t.on
    on(WHITE).rbox((1.28, 0.035, 0.88), (0, 0.742, 0), 0.015)
    on(CHROME).rbox((1.3, 0.045, 0.9), (0, 0.733, 0), 0.02)
    for d in (-0.012, 0.012):
        on(STEEL).rbox((1.304, 0.006, 0.904), (0, 0.733 + d, 0), 0.02)
    lathe(on(CHROME), [(0.26, 0), (0.25, 0.02), (0.1, 0.05), (0.045, 0.08), (0.042, 0.66), (0.09, 0.71)], seg=14)
    on(CHROME).rbox((0.12, 0.13, 0.1), (0, 0.825, -0.3), 0.012)
    on(WHITE).rbox((0.08, 0.09, 0.104), (0, 0.825, -0.3), 0)
    for x, c in ((-0.12, RED), (0.12, YELLOW)):
        lathe(on(c), [(0.026, 0), (0.028, 0.1), (0.024, 0.12), (0.008, 0.16), (0.004, 0.175)], x, -0.32, 8, 0.76)
    for x in (-0.19, 0.19):
        lathe(on(0xe4e8ea), [(0.018, 0), (0.014, 0.06)], x, -0.28, 7, 0.76)
        lathe(on(CHROME), [(0.016, 0.06), (0.01, 0.078), (0.0, 0.08)], x, -0.28, 7, 0.76)
    on(0xf0e2c0).face([(-0.4, 0.762, 0.06), (-0.16, 0.762, 0.06), (-0.16, 0.762, 0.38), (-0.4, 0.762, 0.38)], (0, 1, 0))
    on(RED).face([(-0.38, 0.764, 0.09), (-0.18, 0.764, 0.09), (-0.18, 0.764, 0.15), (-0.38, 0.764, 0.15)], (0, 1, 0))
    return t.skins


def stool():
    """Barhocker, Sitz 0,82 m: gepolsterter Teller mit Chromring, Säule, Fußring."""
    t = Teile()
    on = t.on
    lathe(on(CHROME), [(0.21, 0), (0.2, 0.02), (0.06, 0.045), (0.03, 0.07), (0.03, 0.7), (0.08, 0.73)], seg=14)
    lathe(on(CHROME), [(0.19, 0.725), (0.2, 0.735), (0.2, 0.765), (0.19, 0.77)], seg=16)
    lathe(on(T), [(0.19, 0.765), (0.205, 0.785), (0.195, 0.815), (0.12, 0.83), (0.0, 0.832)], seg=16)
    on(CHROME).tube([(0.16 * math.cos(k / 12 * TAU), 0.28, 0.16 * math.sin(k / 12 * TAU)) for k in range(13)], 0.011, seg=5, caps=False)
    for a in range(3):
        w = a / 3 * TAU
        on(CHROME).tube([(0.03 * math.cos(w), 0.28, 0.03 * math.sin(w)), (0.16 * math.cos(w), 0.28, 0.16 * math.sin(w))], 0.009, seg=5)
    return t.skins


def pendant():
    """Pendelleuchte, Decke bei y = 0: Baldachin, Kabel 0,7 m, Emailschirm mit heller Innenseite, Birne."""
    t = Teile()
    on = t.on
    lathe(on(DARK), [(0.0, 0.0), (0.06, -0.002), (0.055, -0.025), (0.02, -0.04)], seg=10)
    on(BLACK).tube([(0, -0.04, 0), (0, -0.66, 0)], 0.007, seg=5)
    lathe(on(T), [(0.03, -0.62), (0.05, -0.64), (0.055, -0.72), (0.14, -0.78), (0.26, -0.88), (0.31, -0.96)], seg=18)
    lathe(on(CHROME), [(0.31, -0.955), (0.315, -0.965), (0.31, -0.972)], seg=18)
    lathe(on('licht'), [(0.3, -0.962), (0.2, -0.9), (0.09, -0.84), (0.0, -0.83)], seg=14)
    lathe(on('licht'), [(0.0, -0.96), (0.045, -0.94), (0.055, -0.9), (0.03, -0.84)], seg=10)
    return t.skins


def terminal():
    """Bestellterminal 0,5 x 1,75 m: Säule, großer Bildschirm mit Speisekacheln, Kartenleser, Bonschlitz."""
    t = Teile()
    on = t.on
    on(BLACK).rbox((0.52, 0.04, 0.42), (0, 0.02, 0), 0.01)
    on(0xe8e2d0).rbox((0.46, 0.8, 0.26), (0, 0.44, -0.02), 0.03)
    on(BLACK).rbox((0.52, 0.86, 0.09), (0, 1.27, 0.04), 0.025)
    on(T).rbox((0.52, 0.1, 0.12), (0, 1.72, 0.03), 0.025)
    on('licht').rbox((0.46, 0.76, 0.006), (0, 1.27, 0.087), 0)
    for r in range(3):
        for c in range(2):
            x, y = -0.105 + c * 0.21, 1.47 - r * 0.19
            on(WHITE).rbox((0.19, 0.165, 0.004), (x, y, 0.092), 0)
            on((0xb5702c, 0xf2c200, 0xd8342a, 0x7a3f1c, 0x3f8f4f, 0xe08a3a)[r * 2 + c]).rbox((0.11, 0.07, 0.004), (x, y + 0.025, 0.096), 0)
            on(DARK).rbox((0.12, 0.014, 0.004), (x, y - 0.04, 0.096), 0)
    on(GREEN).rbox((0.4, 0.07, 0.004), (0, 0.95, 0.092), 0)
    on(DARK).rbox((0.1, 0.16, 0.05), (0.13, 0.72, 0.13), 0.01)
    on('schirm').rbox((0.07, 0.04, 0.004), (0.13, 0.765, 0.157), 0)
    on(BLACK).rbox((0.12, 0.012, 0.006), (-0.1, 0.74, 0.112), 0)
    on(WHITE).face([(-0.14, 0.735, 0.114), (-0.06, 0.735, 0.114), (-0.06, 0.66, 0.135), (-0.14, 0.66, 0.135)], (0, 0.2, 1))
    return t.skins


def jukebox():
    """Musikbox 0,8 x 1,6 m: Rundbogen mit Leuchtröhren, Plattenfenster, Tasten, Lautsprechergitter."""
    t = Teile()
    on = t.on
    W = 0x6a2418
    arch = lambda r, h: [(-r, 0.1)] + [(-r * math.cos(a), h + r * math.sin(a)) for a in [i / 14 * math.pi for i in range(15)]] + [(r, 0.1)]  # noqa: E731
    o = arch(0.4, 1.2)
    on(W).face([(x, y, 0.22) for x, y in o], (0, 0, 1))
    on(W).grid([[(x, y, -0.25) for x, y in o], [(x, y, 0.22) for x, y in o]], lambda p: (p[0], max(p[1] - 1.2, 0), 0))
    on(BLACK).rbox((0.84, 0.1, 0.52), (0, 0.05, -0.01), 0.01)
    for r, m in ((0.36, 'licht'), (0.3, CHROME)):
        on(m).tube([(x, max(y, 0.14), 0.235) for x, y in arch(r, 1.2)], 0.024 if m == 'licht' else 0.012, seg=6)
    on(BLACK).rbox((0.5, 0.34, 0.02), (0, 1.12, 0.225), 0.02)
    for k in range(9):
        on((0xd8d4c8, 0xc8281c)[k % 2]).rbox((0.012, 0.22, 0.004), (-0.18 + k * 0.045, 1.12, 0.238), 0)
    on('licht').rbox((0.48, 0.05, 0.012), (0, 1.32, 0.23), 0)
    on(CHROME).rbox((0.52, 0.09, 0.08), (0, 0.86, 0.26), 0.015)
    for k in range(8):
        on(WHITE if k % 3 else RED).rbox((0.04, 0.02, 0.03), (-0.19 + k * 0.054, 0.905, 0.275), 0.004)
    on(GOLD).rbox((0.46, 0.5, 0.012), (0, 0.5, 0.224), 0.01)
    for k in range(9):
        beam(on(CHROME), (-0.2 + k * 0.05, 0.27, 0.236), (-0.2 + k * 0.05, 0.73, 0.236), 0.012, 0.012)
    return t.skins


def kitchen():
    """Küchenzeile 5,0 x 0,85 m an der Rückwand (z = -0,4): Kühlschrank, Grillplatte mit Buletten, Fritteuse mit Körben, Dunstabzug mit Wärmelampen."""
    t = Teile()
    on = t.on
    S = 0xc4c9ce
    x = -2.2
    on(S).rbox((1.3, 1.86, 0.78), (x, 1.03, 0), 0.02)
    for d in (-1, 1):
        on(0xd6dade).rbox((0.62, 1.68, 0.03), (x + d * 0.32, 1.02, 0.4), 0.015)
        on(DARK).tube([(x + d * 0.07, 0.8, 0.44), (x + d * 0.07, 1.4, 0.44)], 0.014, seg=6)
    on(BLACK).rbox((0.2, 0.06, 0.01), (x + 0.32, 1.75, 0.418), 0.004)
    on('schirm').rbox((0.1, 0.03, 0.004), (x + 0.32, 1.75, 0.425), 0)
    for a in (-0.55, 0.55):
        on(BLACK).tube([(x + a, 0, 0.25), (x + a, 0.1, 0.25)], 0.03, seg=6)
    x = 0.0  # Grill
    on(S).rbox((1.7, 0.86, 0.78), (x, 0.48, 0), 0.015)
    on(BLACK).rbox((1.66, 0.06, 0.74), (x, 0.03, 0), 0)
    on(0x3a3c40).rbox((1.6, 0.05, 0.62), (x, 0.93, 0.0), 0.008)
    on(S).rbox((1.7, 0.16, 0.03), (x, 1.0, -0.36), 0.006)
    for k in range(5):
        on(BLACK).tube([(x - 0.6 + k * 0.3, 0.82, 0.39), (x - 0.6 + k * 0.3, 0.82, 0.425)], 0.032, seg=10)
        on(RED).rbox((0.008, 0.03, 0.006), (x - 0.6 + k * 0.3, 0.835, 0.428), 0)
    for r in range(2):
        for k in range(5):
            on(0x5a3220).tube([(x - 0.55 + k * 0.22, 0.955, -0.12 + r * 0.22), (x - 0.55 + k * 0.22, 0.98, -0.12 + r * 0.22)], 0.07, seg=10)
            if k % 2 == r:
                on(YELLOW).rbox((0.11, 0.006, 0.11), (x - 0.55 + k * 0.22, 0.985, -0.12 + r * 0.22), 0)
    beam(on(CHROME), (x + 0.62, 0.965, 0.0), (x + 0.62, 0.985, 0.34), 0.07, 0.006)
    x = 1.6  # Fritteuse
    on(S).rbox((1.0, 0.86, 0.78), (x, 0.48, 0), 0.015)
    on(S).rbox((1.0, 0.36, 0.05), (x, 1.08, -0.35), 0.01)
    for d in (-0.24, 0.24):
        on(0x4a4e53).rbox((0.4, 0.02, 0.5), (x + d, 0.915, 0.0), 0.006)
        on(0xd89a28).rbox((0.35, 0.012, 0.44), (x + d, 0.925, 0.0), 0)
        z0, z1 = -0.18, 0.14
        for zz in (z0, z1):
            on(CHROME).tube([(x + d - 0.13, 0.98, zz), (x + d + 0.13, 0.98, zz)], 0.007, seg=4)
        for xx in (-0.13, 0.13):
            on(CHROME).tube([(x + d + xx, 0.98, z0), (x + d + xx, 0.98, z1)], 0.007, seg=4)
        on(BLACK).tube([(x + d, 0.98, z1), (x + d, 1.06, 0.3), (x + d, 1.07, 0.42)], 0.013, seg=5)
        rnd = random.Random(int(d * 100) + 40)
        for _ in range(14):
            fx, fz, a = x + d + rnd.uniform(-0.1, 0.1), rnd.uniform(-0.15, 0.1), rnd.uniform(0, 3)
            beam(on(0xf0c040), (fx, 0.95, fz), (fx + 0.05 * math.cos(a), 0.99, fz + 0.05 * math.sin(a)), 0.012, 0.012)
        on(BLACK).tube([(x + d, 0.75, 0.39), (x + d, 0.75, 0.42)], 0.03, seg=10)
    rows = [[(-1.0, 2.15, 0.62), (2.2, 2.15, 0.62)], [(-1.0, 2.27, 0.62), (2.2, 2.27, 0.62)], [(-0.8, 2.6, -0.1), (2.0, 2.6, -0.1)], [(-0.8, 2.6, -0.38), (2.0, 2.6, -0.38)]]
    on(S).grid(rows, (0, 0.6, 1))
    for s, xa, xb in ((-1, -1.0, -0.8), (1, 2.2, 2.0)):
        on(S).face([(xa, 2.15, 0.62), (xa, 2.27, 0.62), (xb, 2.6, -0.1), (xb, 2.6, -0.38), (xa, 2.15, -0.38)], (s, 0, 0))
    on(0x5a6066).face([(-1.0, 2.16, -0.38), (2.2, 2.16, -0.38), (2.2, 2.16, 0.6), (-1.0, 2.16, 0.6)], (0, -1, 0))
    for k in range(6):
        on(CHROME).rbox((0.46, 0.012, 0.5), (-0.73 + k * 0.53, 2.15, 0.1), 0.004)
    for k in range(3):
        on('licht').rbox((0.5, 0.02, 0.06), (-0.4 + k * 1.0, 2.14, 0.45), 0.006)
    return t.skins


def buns():
    """Wandregal 1,6 m mit Burgerbrötchen und Papptüten, Unterkante y = 0, Rückseite z = -0,25."""
    t = Teile()
    on = t.on
    on(0x8a6a3c).rbox((1.6, 0.04, 0.5), (0, 0.02, 0), 0.008)
    for x in (-0.65, 0.65):
        beam(on(DARK), (x, 0.0, -0.22), (x, -0.22, -0.24), 0.03, 0.02)
        beam(on(DARK), (x, -0.2, -0.23), (x, 0.0, 0.18), 0.03, 0.02)
    for k in range(5):
        for r in range(2):
            x, z = -0.65 + k * 0.2, -0.08 + r * 0.19
            lathe(on(0xd8953c), [(0.075, 0.0), (0.088, 0.03), (0.08, 0.07), (0.045, 0.1), (0.0, 0.108)], x, z, 10, 0.04)
            for j in range(4):
                a = j * 1.7 + k
                on(0xf4e8c8).rbox((0.01, 0.006, 0.014), (x + 0.035 * math.cos(a), 0.135, z + 0.035 * math.sin(a)), 0)
    for k in range(3):
        on(0xb58a58).rbox((0.13, 0.26, 0.1), (0.42 + k * 0.14, 0.17, 0), 0)
        on(RED).rbox((0.08, 0.08, 0.004), (0.42 + k * 0.14, 0.18, 0.052), 0)
    return t.skins


def trash():
    """Tablett- und Mülltrennstation 0,8 x 1,2 x 0,7 m mit drei beschrifteten Einwürfen und Tablettstapel."""
    t = Teile()
    on = t.on
    on(0x7a5a3a).rbox((0.8, 1.12, 0.68), (0, 0.58, 0), 0.015)
    on(BLACK).rbox((0.76, 0.06, 0.64), (0, 0.03, 0), 0)
    on(DARK).rbox((0.84, 0.05, 0.72), (0, 1.16, 0), 0.012)
    for k, c in enumerate((BLUE, GREEN, YELLOW)):
        x = -0.25 + k * 0.25
        on(BLACK).rbox((0.18, 0.13, 0.012), (x, 0.98, 0.342), 0.01)
        on(c).rbox((0.18, 0.06, 0.012), (x, 0.86, 0.342), 0.004)
        on(0x8a6844).rbox((0.23, 0.72, 0.012), (x, 0.45, 0.342), 0.006)
        on(CHROME).rbox((0.08, 0.014, 0.02), (x, 0.76, 0.352), 0.004)
    for k in range(6):
        on(0xb84030 if k % 3 else 0x9a6a3a).rbox((0.46, 0.014, 0.34), (0.05 + (k % 2) * 0.01, 1.195 + k * 0.018, 0), 0.006)
    return t.skins


# --- Juwelier --------------------------------------------------------------------------------------------------------------

def jewels(on, y, w, d, rnd):
    """Schmuck auf Samt: Büsten mit Ketten, Ringkissen, Uhrenrollen, Ohrstecker."""
    V = 0x23202c
    n = max(3, round(w / 0.24))
    for k in range(n):
        x = -w / 2 + (k + 0.5) * w / n
        kind = k % 3
        if kind == 0:  # Büste
            lathe(on(V), [(0.05, 0), (0.055, 0.01), (0.022, 0.03), (0.03, 0.06), (0.06, 0.13), (0.045, 0.17), (0.02, 0.19), (0.022, 0.23), (0.0, 0.235)], x, -d * 0.18, 9, y)
            pts = [(x + 0.05 * math.cos(a), y + 0.165 + 0.05 * math.sin(a), -d * 0.18 + 0.055 - 0.02 * abs(math.cos(a))) for a in [math.pi + i / 8 * math.pi for i in range(9)]]
            on(GOLD if k % 2 else 0xd8dde2).tube(pts, 0.005, seg=4)
            lathe(on(rnd.choice((0xe0204a, 0x2a6fd8, 0x2fc070))), [(0.0, -0.014), (0.012, 0), (0.0, 0.01)], x, -d * 0.18 + 0.06, 6, y + 0.105)
        elif kind == 1:  # Uhr auf Rolle
            on(V).tube([(x - 0.05, y + 0.045, -d * 0.15), (x + 0.05, y + 0.045, -d * 0.15)], 0.04, seg=9)
            on(0x5a3a24 if k % 2 else GOLD).tube([(x - 0.014, y + 0.045, -d * 0.15), (x + 0.014, y + 0.045, -d * 0.15)], 0.043, seg=10)
            on(GOLD).tube([(x, y + 0.075, -d * 0.15 + 0.024), (x, y + 0.092, -d * 0.15 + 0.034)], 0.024, seg=10)
            on(WHITE).tube([(x, y + 0.092, -d * 0.15 + 0.034), (x, y + 0.094, -d * 0.15 + 0.035)], 0.019, seg=10)
        else:  # Kassette
            on(0x5a1e2a).rbox((0.13, 0.05, 0.1), (x, y + 0.025, -d * 0.18), 0.01)
            on(WHITE).rbox((0.11, 0.012, 0.08), (x, y + 0.052, -d * 0.18), 0.004)
            on(0x5a1e2a).rbox((0.13, 0.09, 0.012), (x, y + 0.09, -d * 0.18 - 0.055), 0.004)
            on(GOLD).tube([(x + 0.02 * math.cos(a), y + 0.075 + 0.02 * math.sin(a), -d * 0.18) for a in [i / 10 * TAU for i in range(11)]], 0.004, seg=4, caps=False)
            lathe(on(0xe8f4ff), [(0.0, -0.01), (0.01, 0.002), (0.0, 0.006)], x, -d * 0.18, 6, y + 0.106)
        # vordere Reihe: Ringkissen
        on(V).rbox((w / n * 0.82, 0.03, d * 0.26), (x, y + 0.015, d * 0.24), 0.01)
        for j in range(3):
            rx = x + (j - 1) * w / n * 0.25
            on(GOLD if (j + k) % 2 else 0xd8dde2).tube([(rx + 0.014 * math.cos(a), y + 0.036 + 0.014 * math.sin(a), d * 0.24) for a in [i / 8 * TAU for i in range(9)]], 0.0035, seg=4, caps=False)
            lathe(on(rnd.choice((0xe0204a, 0x2a6fd8, 0x2fc070, 0xf4f8ff))), [(0.0, -0.008), (0.008, 0.001), (0.0, 0.005)], rx, d * 0.24, 6, y + 0.056)


def showcase():
    """Schmuckvitrine 1,4 x 0,95 (Boden) x 0,9 m: Holzsockel mit Kassetten, Messingfuß, Samtboden, Eckprofile der Haube (Glas setzt das Spiel)."""
    t = Teile()
    on = t.on
    W = 0x3a2418
    on(0x8a6a1a).rbox((1.3, 0.06, 0.8), (0, 0.03, 0), 0.006)
    on(W).rbox((1.4, 0.84, 0.9), (0, 0.48, 0), 0.015)
    for s in (-1, 1):
        for x in (-0.44, 0, 0.44):
            on(0x4c3022).rbox((0.36, 0.62, 0.014), (x, 0.48, s * 0.452), 0.006)
            on(GOLD).rbox((0.3, 0.012, 0.006), (x, 0.74, s * 0.462), 0)
        on(0x4c3022).rbox((0.014, 0.62, 0.7), (s * 0.702, 0.48, 0), 0.006)
    on(GOLD).rbox((1.44, 0.035, 0.94), (0, 0.915, 0), 0.01)
    on(0x5a1e2a).rbox((1.32, 0.012, 0.82), (0, 0.938, 0), 0)
    for x in (-0.675, 0.675):
        for z in (-0.425, 0.425):
            on(GOLD).tube([(x, 0.93, z), (x, 1.405, z)], 0.01, seg=5)
    for z in (-0.425, 0.425):
        on(GOLD).tube([(-0.675, 1.405, z), (0.675, 1.405, z)], 0.01, seg=5)
    for x in (-0.675, 0.675):
        on(GOLD).tube([(x, 1.405, -0.425), (x, 1.405, 0.425)], 0.01, seg=5)
    on('licht').rbox((1.2, 0.012, 0.02), (0, 1.39, -0.41), 0)
    jewels(on, 0.944, 1.2, 0.74, random.Random(4))
    return t.skins


def jewel_counter():
    """Verkaufstheke 5,4 x 0,95 x 0,9 m, Auslage beidseits der Mitte, Samtunterlage, Lupe und Kasse."""
    t = Teile()
    on = t.on
    W = 0x3a2418
    on(0x8a6a1a).rbox((5.2, 0.06, 0.8), (0, 0.03, 0), 0.006)
    on(W).rbox((5.4, 0.84, 0.9), (0, 0.48, 0), 0.015)
    for k in range(9):
        x = -2.36 + k * 0.59
        on(0x4c3022).rbox((0.5, 0.62, 0.014), (x, 0.48, 0.452), 0.006)
        on(GOLD).rbox((0.42, 0.012, 0.006), (x, 0.74, 0.462), 0)
    on(GOLD).rbox((5.5, 0.035, 1.0), (0, 0.915, 0), 0.01)
    on(0x5a1e2a).rbox((5.24, 0.012, 0.8), (0, 0.938, 0), 0)
    for s in (-1, 1):
        x0 = s * 1.4
        sub = Teile()
        jewels(sub.on, 0.944, 2.3, 0.7, random.Random(7 + s))
        for mat, sk in sub.skins.items():
            to = on(mat)
            idx = [to.v((p[0] + x0, p[1], p[2])) for p in sk.verts]
            to.faces += [tuple(idx[i] for i in f) for f in sk.faces]
    return t.skins


def chandelier():
    """Kronleuchter, Decke bei y = 0: Kette, Messingkörper, sechs geschwungene Arme mit Kerzenlampen und Kristallen."""
    t = Teile()
    on = t.on
    lathe(on(GOLD), [(0.0, 0.0), (0.08, -0.002), (0.07, -0.03), (0.02, -0.05)], seg=12)
    on(GOLD).tube([(0, -0.04, 0), (0, -0.4, 0)], 0.01, seg=6)
    lathe(on(GOLD), [(0.0, -0.38), (0.04, -0.4), (0.025, -0.46), (0.07, -0.53), (0.075, -0.58), (0.03, -0.64), (0.045, -0.68), (0.0, -0.73)], seg=12)
    lathe(on(0xe8f2f8), [(0.0, -0.73), (0.03, -0.76), (0.0, -0.83)], seg=8)
    for k in range(6):
        a = k / 6 * TAU
        P = lambda r, y, a=a: (r * math.cos(a), y, r * math.sin(a))  # noqa: E731
        on(GOLD).tube([P(0.06, -0.56), P(0.16, -0.66), P(0.3, -0.67), P(0.39, -0.6), P(0.4, -0.54)], 0.011, seg=5)
        x, _, z = P(0.4, 0)
        lathe(on(GOLD), [(0.0, -0.55), (0.045, -0.54), (0.055, -0.525), (0.018, -0.52)], x, z, 9)
        on(WHITE).tube([(x, -0.52, z), (x, -0.43, z)], 0.014, seg=7)
        lathe(on('licht'), [(0.012, -0.43), (0.024, -0.4), (0.014, -0.36), (0.0, -0.33)], x, z, 8)
        for r, y in ((0.4, -0.56), (0.24, -0.68)):
            x, _, z = P(r, 0)
            lathe(on(0xe8f2f8), [(0.0, y), (0.014, y - 0.03), (0.0, y - 0.075)], x, z, 5)
    return t.skins


def vault(w, h, r):
    """Tresortür w x h, Rückseite z = 0: Rahmen mit Bolzen, runde Panzertür, Handrad, Zahlenschloss, Scharniere."""
    t = Teile()
    on = t.on
    on(0x6a7077).rbox((w, h, 0.14), (0, h / 2, 0.07), 0.03)
    on(0x82898f).rbox((w - 0.2, h - 0.2, 0.06), (0, h / 2, 0.15), 0.02)
    c = h / 2
    n = 28
    ring = lambda rr, z: [(rr * math.cos(k / n * TAU), c + rr * math.sin(k / n * TAU), z) for k in range(n + 1)]  # noqa: E731
    on(0x9aa1a8).grid([ring(r, 0.17), ring(r, 0.26), ring(r * 0.95, 0.3), ring(r * 0.8, 0.3), ring(r * 0.78, 0.27)], lambda p: (p[0], p[1] - c, r * 0.8))
    on(0x7d858c).face(ring(r * 0.78, 0.27)[:-1], (0, 0, 1))
    for k in range(12):
        a = k / 12 * TAU
        on(CHROME).tube([(r * 0.88 * math.cos(a), c + r * 0.88 * math.sin(a), 0.29), (r * 0.88 * math.cos(a), c + r * 0.88 * math.sin(a), 0.325)], 0.032, seg=8)
    on(GOLD).tube([(r * 0.42 * math.cos(k / 20 * TAU), c + r * 0.42 * math.sin(k / 20 * TAU), 0.4) for k in range(21)], 0.022, seg=6, caps=False)
    for k in range(5):
        a = k / 5 * TAU + 0.3
        on(GOLD).tube([(0, c, 0.38), (r * 0.42 * math.cos(a), c + r * 0.42 * math.sin(a), 0.4)], 0.017, seg=6)
    on(GOLD).tube([(0, c, 0.27), (0, c, 0.42)], 0.06, seg=12)
    x, y = r * 0.5, c + r * 0.5
    on(BLACK).tube([(x, y, 0.27), (x, y, 0.31)], 0.07, seg=14)
    on(CHROME).tube([(x, y, 0.31), (x, y, 0.33)], 0.035, seg=12)
    for s in (-1, 1):
        on(0x5a6066).tube([(-w / 2 + 0.1, c + s * r * 0.6 - 0.14, 0.24), (-w / 2 + 0.1, c + s * r * 0.6 + 0.14, 0.24)], 0.055, seg=10)
        on(0x6a7077).rbox((w / 2 - 0.1 - r * 0.72, 0.14, 0.08), (-(w / 2 - 0.1 + r * 0.72) / 2, c + s * r * 0.6, 0.22), 0.01)
    return t.skins


def small_vault():
    """Tresortür des Juweliers 1,6 x 2,2 m."""
    return vault(1.6, 2.2, 0.66)


def bank_vault():
    """Tresortür der Bank 3,2 x 2,3 m."""
    return vault(3.2, 2.3, 0.92)


# --- Werkstatt -------------------------------------------------------------------------------------------------------------

def lift_post():
    """Säule der Hebebühne 3,1 m, Wagen steht auf der Seite +z: C-Profil, Schlitten auf 1,15 m, zwei Tragarme längs x mit Tellern, Hydraulik."""
    t = Teile()
    on = t.on
    on(DARK).rbox((0.62, 0.03, 0.62), (0, 0.015, 0), 0.005)
    for a in range(4):
        x, z = 0.25 * (1 if a % 2 else -1), 0.25 * (1 if a > 1 else -1)
        on(STEEL).tube([(x, 0.03, z), (x, 0.06, z)], 0.022, seg=6)
    on(T).rbox((0.36, 3.05, 0.06), (0, 1.55, -0.14), 0.01)
    for s in (-1, 1):
        on(T).rbox((0.06, 3.05, 0.3), (s * 0.15, 1.55, -0.02), 0.01)
        on(T).rbox((0.09, 3.05, 0.03), (s * 0.12, 1.55, 0.13), 0.006)
        beam(on(T2), (s * 0.12, 0.03, -0.17), (s * 0.12, 0.5, -0.17), 0.03, 0.12)
    on(T2).rbox((0.4, 0.08, 0.36), (0, 3.09, -0.02), 0.012)
    on(CHROME).tube([(0, 0.1, -0.03), (0, 1.1, -0.03)], 0.035, seg=8)
    on(YELLOW).rbox((0.3, 0.44, 0.2), (0, 1.12, 0.03), 0.015)
    for s in (-1, 1):
        beam(on(YELLOW), (s * 0.1, 1.04, 0.14), (s * 1.35, 1.04, 0.62), 0.1, 0.11)
        beam(on(STEEL), (s * 1.1, 1.05, 0.52), (s * 1.62, 1.05, 0.72), 0.07, 0.07)
        on(STEEL).tube([(s * 1.58, 1.05, 0.705), (s * 1.58, 1.14, 0.705)], 0.03, seg=8)
        on(BLACK).tube([(s * 1.58, 1.14, 0.705), (s * 1.58, 1.17, 0.705)], 0.075, seg=12)
    on(0xe8e4d8).rbox((0.16, 0.22, 0.008), (0, 1.95, -0.174), 0)
    on(BLACK).tube([(0.2, 2.9, -0.1), (0.23, 2.2, -0.12), (0.2, 1.4, -0.1)], 0.012, seg=5)
    return t.skins


def tyre_changer():
    """Reifenmontiergerät: Kasten mit Pedalen, Spannteller mit Rad, Säule mit Montagearm, Füllmanometer."""
    t = Teile()
    on = t.on
    on(T).rbox((0.9, 0.72, 0.86), (0, 0.42, 0), 0.03)
    on(BLACK).rbox((0.94, 0.06, 0.9), (0, 0.03, 0), 0.01)
    for k in range(3):
        beam(on(BLACK), (-0.28 + k * 0.14, 0.12, 0.4), (-0.28 + k * 0.14, 0.08, 0.6), 0.09, 0.02)
    on(STEEL).tube([(0, 0.78, 0.05), (0, 0.86, 0.05)], 0.27, seg=16)
    tyre(on, (0, 0.98, 0.05), 'y', 0.33, 0.22)
    on(T).rbox((0.2, 1.3, 0.2), (-0.3, 1.4, -0.34), 0.02)
    on(STEEL).rbox((0.13, 0.13, 0.62), (-0.3, 1.98, -0.06), 0.015)
    beam(on(STEEL), (-0.3, 1.98, 0.2), (0.12, 1.98, 0.2), 0.1, 0.09)
    on(CHROME).tube([(0.1, 2.12, 0.2), (0.1, 1.22, 0.2)], 0.028, seg=8)
    on(BLACK).rbox((0.1, 0.07, 0.07), (0.12, 1.2, 0.2), 0.015)
    on(BLACK).tube([(-0.3, 1.5, -0.2), (-0.3, 1.5, -0.16)], 0.09, seg=14)
    on(WHITE).tube([(-0.3, 1.5, -0.16), (-0.3, 1.5, -0.155)], 0.075, seg=14)
    beam(on(RED), (-0.3, 1.5, -0.15), (-0.255, 1.545, -0.15), 0.008, 0.004)
    on(BLACK).tube([(0.4, 0.7, 0.44), (0.5, 0.45, 0.5), (0.42, 0.25, 0.48), (0.3, 0.5, 0.45)], 0.014, seg=5)
    on(RED).rbox((0.5, 0.1, 0.008), (0.1, 0.62, 0.432), 0)
    return t.skins


def balancer():
    """Wuchtmaschine: Kasten, Welle mit Rad (Achse x), Schutzhaube, Bildschirm, Gewichtefächer."""
    t = Teile()
    on = t.on
    on(T).rbox((0.6, 0.86, 0.8), (-0.2, 0.45, 0), 0.03)
    on(BLACK).rbox((0.64, 0.05, 0.84), (-0.2, 0.025, 0), 0.01)
    on(DARK).rbox((0.64, 0.05, 0.6), (-0.2, 0.9, 0.05), 0.012)
    for k in range(5):
        on(0x4a4e53).rbox((0.09, 0.03, 0.2), (-0.42 + k * 0.11, 0.93, 0.2), 0.004)
        for j in range(3):
            on(CHROME).rbox((0.05, 0.015, 0.03), (-0.42 + k * 0.11, 0.945, 0.14 + j * 0.05), 0)
    on(BLACK).rbox((0.5, 0.36, 0.07), (-0.2, 1.3, -0.16), 0.02)
    on('schirm').rbox((0.43, 0.29, 0.006), (-0.2, 1.3, -0.122), 0)
    on(DARK).tube([(-0.2, 0.92, -0.2), (-0.2, 1.15, -0.2)], 0.035, seg=8)
    on(CHROME).tube([(0.1, 0.66, 0.05), (0.5, 0.66, 0.05)], 0.03, seg=8)
    tyre(on, (0.34, 0.66, 0.05), 'x', 0.32, 0.2)
    rows = []
    for x in (0.18, 0.5):
        rows.append([(x, 0.66 + 0.4 * math.sin(a), 0.05 + 0.4 * math.cos(a)) for a in [0.7 + i / 10 * 2.0 for i in range(11)]])
    on(T).grid(rows, lambda p: (0, p[1] - 0.66, p[2] - 0.05))
    on(DARK).tube([(0.34, 1.02, -0.24), (0.1, 0.9, -0.3)], 0.022, seg=6)
    return t.skins


def compressor():
    """Kompressor: stehender Kessel auf Füßen, Motor mit Keilriemenschutz, Zylinder mit Kühlrippen, Manometer, Schlauch."""
    t = Teile()
    on = t.on
    for a in range(3):
        w = a / 3 * TAU + 0.5
        on(BLACK).tube([(0.3 * math.cos(w), 0, 0.3 * math.sin(w)), (0.28 * math.cos(w), 0.22, 0.28 * math.sin(w))], 0.03, seg=6)
    lathe(on(T), [(0.0, 0.1), (0.25, 0.13), (0.37, 0.22), (0.4, 0.32), (0.4, 1.02), (0.37, 1.12), (0.25, 1.2), (0.0, 1.23)], seg=20)
    on(WHITE).tube([(0, 0.62, 0), (0, 0.72, 0)], 0.402, seg=20, caps=False)
    on(DARK).rbox((0.7, 0.04, 0.42), (0, 1.25, 0), 0.008)
    on(0x3a5a7a).tube([(-0.32, 1.42, 0), (-0.04, 1.42, 0)], 0.13, seg=12)
    for k in range(8):
        on(STEEL).tube([(0.2, 1.36 + k * 0.045, 0), (0.2, 1.38 + k * 0.045, 0)], 0.12 if k % 2 else 0.1, seg=10)
    on(RED).tube([(-0.06, 1.46, 0.17), (-0.06, 1.46, 0.21)], 0.22, seg=18)
    on(DARK).tube([(-0.06, 1.46, 0.21), (-0.06, 1.46, 0.215)], 0.15, seg=16)
    on(STEEL).tube([(0.1, 1.2, 0.34), (0.1, 1.0, 0.42)], 0.018, seg=6)
    on(WHITE).tube([(0.1, 1.0, 0.42), (0.1, 1.0, 0.45)], 0.06, seg=12)
    on(BLACK).tube([(0.3, 0.6, 0.3), (0.42, 0.4, 0.36), (0.44, 0.12, 0.44), (0.3, 0.03, 0.55), (0.05, 0.02, 0.6), (-0.2, 0.02, 0.5)], 0.018, seg=6)
    return t.skins


def diagnosis():
    """Diagnosewagen: Rollen, Schubladen, Bildschirm auf Arm, Tastatur, Kabel mit Stecker."""
    t = Teile()
    on = t.on
    for x in (-0.24, 0.24):
        for z in (-0.18, 0.18):
            on(BLACK).tube([(x - 0.015, 0.05, z), (x + 0.015, 0.05, z)], 0.05, seg=10)
    on(T).rbox((0.58, 0.82, 0.48), (0, 0.53, 0), 0.02)
    for k in range(4):
        on(T2).rbox((0.52, 0.17, 0.014), (0, 0.24 + k * 0.19, 0.243), 0.006)
        on(CHROME).rbox((0.3, 0.018, 0.02), (0, 0.3 + k * 0.19, 0.256), 0.005)
    on(DARK).rbox((0.62, 0.04, 0.52), (0, 0.96, 0), 0.012)
    on(BLACK).rbox((0.4, 0.02, 0.15), (0, 0.99, 0.14), 0.005)
    for r in range(3):
        on(0x4a4e53).rbox((0.36, 0.006, 0.03), (0, 1.002, 0.1 + r * 0.04), 0)
    on(DARK).tube([(0, 0.98, -0.16), (0, 1.2, -0.16)], 0.024, seg=7)
    on(BLACK).rbox((0.5, 0.33, 0.04), (0, 1.36, -0.12), 0.012)
    on('schirm').rbox((0.45, 0.28, 0.005), (0, 1.36, -0.098), 0)
    on(BLACK).tube([(0.3, 0.8, 0.05), (0.38, 0.5, 0.1), (0.4, 0.2, 0.2), (0.34, 0.45, 0.3), (0.31, 0.7, 0.2)], 0.012, seg=5)
    on(YELLOW).rbox((0.05, 0.1, 0.06), (0.31, 0.72, 0.2), 0.01)
    return t.skins


def tyre_rack():
    """Reifenregal 5,2 x 2,0 x 0,65 m mit zwölf Rädern in drei Ebenen, Achse nach vorn."""
    t = Teile()
    on = t.on
    for x in (-2.55, -0.85, 0.85, 2.55):
        for z in (-0.24, 0.24):
            on(0x3b4a6a).rbox((0.06, 2.0, 0.05), (x, 1.0, z), 0.004)
        beam(on(0x3b4a6a), (x, 0.2, -0.22), (x, 1.8, 0.22), 0.025, 0.015)
    for r in range(3):
        y = 0.2 + r * 0.62
        for z in (-0.2, 0.2):
            on(ORANGE).rbox((5.14, 0.07, 0.04), (0, y, z), 0.006)
        for k in range(4):
            tyre(on, (-1.95 + k * 1.3, y + 0.28, 0.02), 'z', 0.28, 0.22)
            if r < 2 and k < 3:
                tyre(on, (-1.95 + k * 1.3 + 0.6, y + 0.27, 0.0), 'z', 0.27, 0.2, rim=False, seg=14)
    return t.skins


def drum():
    """Ölfass 0,95 m, r 0,32: Sicken, Deckel mit Spundlöchern, Etikett."""
    t = Teile()
    on = t.on
    lathe(on(T), [(0.31, 0), (0.33, 0.01), (0.315, 0.03), (0.315, 0.29), (0.335, 0.31), (0.315, 0.33), (0.315, 0.61), (0.335, 0.63), (0.315, 0.65), (0.315, 0.92), (0.33, 0.94), (0.31, 0.95), (0.3, 0.925), (0.0, 0.925)], seg=20)
    for x, r in ((0.17, 0.035), (-0.19, 0.022)):
        on(CHROME).tube([(x, 0.925, 0), (x, 0.945, 0)], r, seg=8)
    on(YELLOW).rbox((0.26, 0.2, 0.02), (0, 0.47, 0.306), 0)
    on(BLACK).rbox((0.16, 0.05, 0.006), (0, 0.5, 0.319), 0)
    return t.skins


def tool_chest():
    """Werkstattwagen 1,6 x 1,25 x 0,7 m: sechs Schubladenreihen, Oberkasten offen mit Einsatz, Griff, Rollen."""
    t = Teile()
    on = t.on
    for x in (-0.68, 0.68):
        for z in (-0.24, 0.24):
            on(BLACK).tube([(x - 0.02, 0.06, z), (x + 0.02, 0.06, z)], 0.06, seg=10)
    on(T).rbox((1.6, 0.96, 0.68), (0, 0.6, 0), 0.02)
    for k in range(5):
        for s in (-1, 1):
            on(T2).rbox((0.75, 0.16, 0.014), (s * 0.39, 0.22 + k * 0.185, 0.343), 0.005)
            on(CHROME).rbox((0.66, 0.02, 0.022), (s * 0.39, 0.285 + k * 0.185, 0.354), 0.006)
    on(BLACK).rbox((1.62, 0.03, 0.7), (0, 1.095, 0), 0.008)
    on(STEEL).rbox((0.5, 0.16, 0.3), (-0.45, 1.19, -0.12), 0.015)
    beam(on(CHROME), (0.1, 1.12, 0.1), (0.42, 1.12, -0.05), 0.035, 0.012)
    on(CHROME).tube([(0.45, 1.115, -0.07), (0.45, 1.13, -0.07)], 0.035, seg=8)
    beam(on(YELLOW), (0.12, 1.125, -0.12), (0.34, 1.125, -0.2), 0.03, 0.03)
    on(0x2f6fd0).rbox((0.16, 0.12, 0.12), (0.62, 1.17, 0.0), 0.012)
    return t.skins


def tool_wall():
    """Lochwand 3,9 x 1,8 m, Mitte y = 0, Rückseite z = 0: Lochraster, Schraubenschlüssel, Hämmer, Zangen, Sägen, Dreher, Umrisse."""
    t = Teile()
    on = t.on
    on(0xb8bcc2).rbox((3.9, 1.8, 0.03), (0, 0, 0.015), 0.006)
    on(STEEL).rbox((3.96, 0.05, 0.05), (0, 0.9, 0.025), 0.006)
    on(STEEL).rbox((3.96, 0.05, 0.05), (0, -0.9, 0.025), 0.006)
    for i in range(24):
        for j in range(10):
            x, y = -1.84 + i * 0.16, -0.76 + j * 0.17
            on(0x6a7077).face([(x - 0.012, y - 0.012, 0.031), (x + 0.012, y - 0.012, 0.031), (x + 0.012, y + 0.012, 0.031), (x - 0.012, y + 0.012, 0.031)], (0, 0, 1))
    z = 0.055
    for k in range(9):  # Ringmaulschlüssel
        x, l = -1.75 + k * 0.13, 0.5 - k * 0.032
        beam(on(CHROME), (x, 0.72, z), (x, 0.72 - l, z), 0.026, 0.012)
        on(CHROME).tube([(x, 0.72, z - 0.008), (x, 0.72, z + 0.01)], 0.032, seg=8)
        for s in (-1, 1):
            beam(on(CHROME), (x + s * 0.012, 0.72 - l, z), (x + s * 0.028, 0.66 - l, z), 0.018, 0.012)
    for k in range(3):  # Hämmer
        x = -0.4 + k * 0.24
        on((0x9a6a3a, RED, 0x9a6a3a)[k]).tube([(x, 0.1, z), (x, 0.6, z)], 0.017, seg=7)
        on(DARK if k < 2 else 0x2a2a2a).rbox((0.19 - k * 0.02, 0.055 + k * 0.01, 0.05), (x, 0.62, z), 0.012)
    for k in range(4):  # Zangen
        x, c = 0.35 + k * 0.22, (RED, BLUE, YELLOW, RED)[k]
        for s in (-1, 1):
            on(c).tube([(x + s * 0.012, 0.5, z), (x + s * 0.05, 0.38, z), (x + s * 0.03, 0.2, z)], 0.013, seg=6)
            beam(on(STEEL), (x + s * 0.01, 0.5, z), (x + s * 0.008, 0.64, z), 0.024, 0.016)
    for k in range(8):  # Schraubendreher
        x, c = -1.75 + k * 0.12, (RED, YELLOW, BLUE, BLACK)[k % 4]
        on(c).tube([(x, -0.2, z), (x, -0.06, z)], 0.018, seg=7)
        on(CHROME).tube([(x, -0.2, z), (x, -0.44 + (k % 3) * 0.05, z)], 0.006, seg=5)
    on(ORANGE).rbox((0.14, 0.12, 0.03), (0.86, -0.2, z), 0.015)  # Fuchsschwanz
    on(CHROME).face([(0.8, -0.13, z), (0.8, -0.27, z), (0.2, -0.2, z), (0.2, -0.14, z)], (0, 0, 1))
    on(DARK).tube([(-0.6 + 0.1 * math.cos(k / 14 * TAU), -0.24 + 0.1 * math.sin(k / 14 * TAU), z) for k in range(15)], 0.018, seg=5, caps=False)
    on(YELLOW).tube([(-0.25 + 0.13 * math.cos(k / 14 * TAU), -0.24 + 0.13 * math.sin(k / 14 * TAU), z) for k in range(15)], 0.022, seg=5, caps=False)
    beam(on(CHROME), (1.35, 0.7, z), (1.35, 0.0, z), 0.05, 0.02)  # Rohrzange
    on(RED).tube([(1.35, -0.25, z), (1.35, 0.1, z)], 0.026, seg=7)
    on(CHROME).rbox((0.14, 0.07, 0.03), (1.38, 0.68, z), 0.01)
    beam(on(CHROME), (1.65, 0.7, z), (1.65, -0.1, z), 0.03, 0.03)  # Radkreuz
    beam(on(CHROME), (1.4, 0.32, z + 0.02), (1.88, 0.32, z + 0.02), 0.03, 0.03)
    for k in range(6):  # Kästen
        x = -1.55 + k * 0.62
        on((BLUE, RED, YELLOW)[k % 3]).rbox((0.5, 0.16, 0.16), (x, -0.72, 0.11), 0.012)
        on(BLACK).rbox((0.44, 0.02, 0.1), (x, -0.638, 0.13), 0)
        on(WHITE).rbox((0.16, 0.05, 0.004), (x, -0.72, 0.192), 0)
    return t.skins


def parts_shelf():
    """Ersatzteilregal 4,0 x 2,1 x 0,45 m: Lochprofile, drei Böden mit Kartons, Ölflaschen, Filtern und Bremsscheiben."""
    t = Teile()
    on = t.on
    rnd = random.Random(21)
    for x in (-1.96, 0, 1.96):
        for z in (-0.19, 0.19):
            on(0x3b4a6a).rbox((0.05, 2.1, 0.04), (x, 1.05, z), 0.004)
    on(0x4a5058).rbox((3.92, 2.05, 0.01), (0, 1.04, -0.2), 0)
    for r in range(4):
        y = 0.12 + r * 0.6
        on(0x9aa0a6).rbox((3.94, 0.035, 0.42), (0, y, 0), 0.005)
        x = -1.86
        while x < 1.75 and r < 4:
            kind = rnd.randint(0, 3)
            yy = y + 0.018
            if kind == 0:
                w, h = rnd.uniform(0.24, 0.4), rnd.uniform(0.2, 0.34)
                on(0xb58a58).rbox((w, h, 0.3), (x + w / 2, yy + h / 2, 0), 0)
                on(rnd.choice((BLUE, RED, YELLOW))).rbox((w * 0.6, 0.08, 0.004), (x + w / 2, yy + h * 0.55, 0.153), 0)
                x += w + 0.03
            elif kind == 1:
                c = rnd.choice((RED, YELLOW, BLACK, GREEN))
                for _ in range(3):
                    on(c).rbox((0.12, 0.2, 0.08), (x + 0.07, yy + 0.1, 0.06), 0)
                    on(BLACK).tube([(x + 0.1, yy + 0.2, 0.06), (x + 0.1, yy + 0.24, 0.06)], 0.018, seg=6)
                    on(WHITE).rbox((0.08, 0.09, 0.004), (x + 0.07, yy + 0.09, 0.102), 0)
                    x += 0.14
                x += 0.02
            elif kind == 2:
                for _ in range(3):
                    lathe(on(rnd.choice((ORANGE, WHITE, BLUE))), [(0.05, 0), (0.055, 0.01), (0.055, 0.13), (0.045, 0.145), (0.0, 0.147)], x + 0.07, 0.05, 10, yy)
                    x += 0.13
                x += 0.02
            else:
                on(STEEL).tube([(x + 0.16, yy + 0.15, 0.02), (x + 0.16, yy + 0.15, 0.05)], 0.145, seg=16)
                on(DARK).tube([(x + 0.16, yy + 0.15, 0.05), (x + 0.16, yy + 0.15, 0.08)], 0.07, seg=12)
                x += 0.35
    return t.skins


def shutter():
    """Rolltor 3,6 x 2,8 m, Rückseite z = 0: gewölbte Lamellen, Führungsschienen, Rollkasten, Fensterreihe, Griff, Warnkante."""
    t = Teile()
    on = t.on
    rows = [[(-1.7, 0.02, 0.06), (1.7, 0.02, 0.06)]]
    y = 0.02
    while y < 2.55:
        rows += [[(-1.7, y + 0.03, 0.09), (1.7, y + 0.03, 0.09)], [(-1.7, y + 0.1, 0.09), (1.7, y + 0.1, 0.09)], [(-1.7, y + 0.13, 0.06), (1.7, y + 0.13, 0.06)]]
        y += 0.13
    on(0x9aa0a6).grid(rows, (0, 0, 1))
    for x in (-1.75, 1.75):
        on(0x5a6066).rbox((0.12, 2.7, 0.13), (x, 1.35, 0.065), 0.008)
        for k in range(8):
            on(YELLOW if k % 2 else BLACK).rbox((0.122, 0.15, 0.132), (x, 0.075 + k * 0.15, 0.065), 0)
    on(0x7a8087).rbox((3.62, 0.34, 0.3), (0, 2.66, 0.15), 0.03)
    for k in range(4):
        on(BLACK).rbox((0.5, 0.17, 0.012), (-1.05 + k * 0.7, 1.65, 0.092), 0.012)
        on(0x8fb4c8).rbox((0.44, 0.12, 0.006), (-1.05 + k * 0.7, 1.65, 0.1), 0)
    on(BLACK).rbox((3.4, 0.05, 0.06), (0, 0.025, 0.075), 0.008)
    on(DARK).tube([(-0.12, 0.7, 0.09), (-0.12, 0.7, 0.13), (0.12, 0.7, 0.13), (0.12, 0.7, 0.09)], 0.012, seg=6)
    on(DARK).rbox((0.12, 0.24, 0.08), (1.95, 1.3, 0.04), 0.012)
    for k, c in enumerate((GREEN, BLACK, RED)):
        on(c).tube([(1.95, 1.37 - k * 0.07, 0.08), (1.95, 1.37 - k * 0.07, 0.095)], 0.022, seg=8)
    return t.skins


# --- Bank, Waffenladen, Kommando ----------------------------------------------------------------------------------------------

def atm():
    """Geldautomat 1,0 x 1,95 x 0,8 m: Leuchtkopf, Sichtblende, Bildschirm, Tastatur, Kartenschlitz, Geldfach."""
    t = Teile()
    on = t.on
    on(BLACK).rbox((0.96, 0.08, 0.76), (0, 0.04, 0), 0.01)
    on(0x3a4048).rbox((1.0, 0.92, 0.8), (0, 0.52, 0), 0.03)
    on(0x3a4048).rbox((1.0, 0.98, 0.5), (0, 1.45, -0.15), 0.03)
    on(T).rbox((1.02, 0.26, 0.6), (0, 1.86, -0.1), 0.03)
    t.text(WHITE, front(0.202), 'GELDAUTOMAT', 0, 1.82, 0.1)
    for s in (-1, 1):
        rows = [[(s * 0.47, 1.0, 0.36), (s * 0.47, 1.0, 0.0)], [(s * 0.47, 1.45, 0.22), (s * 0.47, 1.45, 0.0)], [(s * 0.47, 1.72, 0.12), (s * 0.47, 1.72, 0.0)]]
        on(T2).grid(rows, (s, 0, 0))
    on(0x5a626a).face([(-0.46, 0.985, 0.38), (0.46, 0.985, 0.38), (0.46, 1.06, 0.1), (-0.46, 1.06, 0.1)], (0, 1, 0.3))
    on(BLACK).rbox((0.58, 0.44, 0.04), (-0.08, 1.42, 0.11), 0.015)
    on('schirm').rbox((0.5, 0.36, 0.006), (-0.08, 1.42, 0.133), 0)
    for k in range(4):
        on(WHITE).rbox((0.12, 0.03, 0.004), (0.08, 1.52 - k * 0.075, 0.138), 0)
        for s in (-1, 1):
            on(CHROME).rbox((0.035, 0.03, 0.012), (-0.08 + s * 0.32, 1.53 - k * 0.08, 0.108), 0.004)
    for r in range(4):
        for c in range(4):
            on((RED, YELLOW, GREEN, CHROME)[r] if c == 3 else CHROME).rbox((0.05, 0.016, 0.03), (-0.2 + c * 0.065, 1.056 - r * 0.011, 0.16 + r * 0.045), 0.004)
    on(BLACK).rbox((0.16, 0.1, 0.03), (0.35, 1.35, 0.11), 0.01)
    on(0x3aff7a).rbox((0.1, 0.012, 0.006), (0.35, 1.34, 0.127), 0)
    on(CHROME).rbox((0.44, 0.09, 0.02), (0, 0.84, 0.402), 0.008)
    on(BLACK).rbox((0.36, 0.03, 0.01), (0, 0.84, 0.413), 0)
    on(0x4c545c).rbox((0.86, 0.6, 0.014), (0, 0.42, 0.402), 0.008)
    on(BLACK).tube([(0.34, 0.5, 0.405), (0.34, 0.5, 0.42)], 0.025, seg=8)
    return t.skins


def post():
    """Absperrpfosten 0,97 m aus Messing mit Kugelkopf und Ring."""
    t = Teile()
    on = t.on
    lathe(on(GOLD), [(0.17, 0), (0.17, 0.015), (0.12, 0.035), (0.03, 0.05), (0.024, 0.08), (0.024, 0.86), (0.045, 0.87), (0.045, 0.91), (0.028, 0.92), (0.045, 0.945), (0.03, 0.975), (0.0, 0.98)], seg=14)
    return t.skins


def rope():
    """Samtkordel 1,6 m (x) zwischen zwei Pfosten, Enden auf y = 0,89, hängt durch."""
    t = Teile()
    on = t.on
    pts = [(-0.76 + 1.52 * u, 0.885 - 0.2 * (1 - (2 * u - 1) ** 2), 0) for u in [i / 12 for i in range(13)]]
    on(T).tube(pts, 0.024, seg=7)
    for s, (a, b) in ((-1, (pts[0], pts[1])), (1, (pts[-1], pts[-2]))):
        on(GOLD).tube([a, tuple(a[i] + (b[i] - a[i]) * 0.6 for i in range(3))], 0.03, seg=7)
    return t.skins


def gun_counter():
    """Waffentheke 5,4 x 1,15 x 0,9 m: Stahlsockel mit Rippen, gepolsterte Auslage hinter Glas (Pistolen setzt das Spiel), Deckplatte, Schloss."""
    t = Teile()
    on = t.on
    on(BLACK).rbox((5.3, 0.08, 0.8), (0, 0.04, 0), 0)
    on(0x2c3036).rbox((5.4, 0.68, 0.88), (0, 0.42, 0), 0.015)
    for k in range(9):
        on(0x383d44).rbox((0.52, 0.54, 0.014), (-2.4 + k * 0.6, 0.41, 0.443), 0.008)
    on(0xa8322a).rbox((5.36, 0.02, 0.006), (0, 0.72, 0.444), 0)
    on(0x5a1a18).rbox((5.3, 0.02, 0.8), (0, 0.775, 0), 0)
    for x in (-2.67, -0.9, 0.9, 2.67):
        for z in (-0.42, 0.42):
            on(0x4a4f55).rbox((0.05, 0.36, 0.05), (x, 0.94, z), 0.006)
    on(0x1a1c20).rbox((5.6, 0.07, 1.08), (0, 1.13, 0), 0.02)
    on('licht').rbox((5.0, 0.012, 0.02), (0, 1.088, 0.34), 0)
    for x in (-1.8, 0, 1.8):
        on(CHROME).tube([(x, 0.9, 0.44), (x, 0.9, 0.465)], 0.022, seg=8)
    return t.skins


def vest():
    """Schutzwestenpuppe auf Ständer, Oberkante 1,75 m: Torso, Weste mit Platten, Taschen und Molle-Bändern, Helm."""
    t = Teile()
    on = t.on
    lathe(on(DARK), [(0.24, 0), (0.23, 0.02), (0.05, 0.04), (0.025, 0.06), (0.025, 0.85)], seg=14)
    S = 0x3a3f42
    rows = []
    for y, w, d in ((0.82, 0.19, 0.13), (0.95, 0.18, 0.12), (1.15, 0.21, 0.14), (1.32, 0.23, 0.14), (1.42, 0.2, 0.11), (1.46, 0.08, 0.07), (1.54, 0.06, 0.06)):
        rows.append([(w * math.cos(a), y, d * math.sin(a)) for a in [i / 14 * TAU for i in range(15)]])
    on(S).grid(rows, lambda p: (p[0], 0, p[2]))
    on(S).ellipsoid((0, 1.64, 0.01), (0.085, 0.11, 0.1), 10, 7)
    rows = []
    for y, w, d in ((0.86, 0.225, 0.165), (1.1, 0.235, 0.175), (1.3, 0.245, 0.175), (1.36, 0.22, 0.16)):
        rows.append([(w * math.cos(a), y, d * math.sin(a)) for a in [i / 14 * TAU for i in range(15)]])
    on(T).grid(rows, lambda p: (p[0], 0, p[2]))
    for z in (-1, 1):
        on(T).rbox((0.3, 0.42, 0.05), (0, 1.12, z * 0.17), 0.02)
    for s in (-1, 1):
        on(T).tube([(s * 0.13, 1.34, 0.15), (s * 0.14, 1.45, 0.06), (s * 0.14, 1.45, -0.06), (s * 0.13, 1.34, -0.15)], 0.035, seg=6, squash=(1.0, 0.6))
    for k in range(4):
        on(T2).rbox((0.29, 0.018, 0.006), (0, 1.02 + k * 0.07, 0.198), 0)
    for k in range(3):
        on(T2).rbox((0.085, 0.13, 0.05), (-0.1 + k * 0.1, 0.95, 0.21), 0.01)
        on(BLACK).rbox((0.03, 0.02, 0.01), (-0.1 + k * 0.1, 0.99, 0.238), 0)
    lathe(on(T), [(0.125, 1.63), (0.132, 1.67), (0.12, 1.73), (0.07, 1.775), (0.0, 1.785)], seg=14)
    for s in (-1, 1):
        on(BLACK).tube([(s * 0.115, 1.65, 0.0), (s * 0.08, 1.55, 0.04), (0, 1.52, 0.09)], 0.008, seg=4)
    return t.skins


def server_rack():
    """Serverschrank 0,8 x 2,0 x 0,7 m: Rahmen, Einschübe mit Lampen, Kabel, Lüftungsgitter, Glasrahmen mit Griff."""
    t = Teile()
    on = t.on
    rnd = random.Random(2)
    on(0x1c1e22).rbox((0.8, 2.0, 0.66), (0, 1.0, -0.02), 0.012)
    on(BLACK).rbox((0.66, 1.84, 0.02), (0, 1.0, 0.31), 0)
    y = 0.14
    while y < 1.82:
        h = rnd.choice((0.075, 0.075, 0.15))
        kind = rnd.randint(0, 2)
        on((0x3a4048, 0x2c3138, 0x4a5058)[kind]).rbox((0.62, h - 0.01, 0.02), (0, y + h / 2, 0.325), 0.003)
        for k in range(6):
            if kind == 0:
                on(0x15171a).rbox((0.07, h - 0.03, 0.006), (-0.22 + k * 0.075, y + h / 2, 0.337), 0)
            elif kind == 1:
                on(0x15171a).rbox((0.05, 0.03, 0.006), (-0.24 + k * 0.06, y + h / 2, 0.337), 0)
        for k in range(3):
            on(rnd.choice((0x3aff7a, 0x3aff7a, 0xffb020, 0x40a0ff))).rbox((0.014, 0.014, 0.006), (0.2 + k * 0.03, y + h / 2, 0.338), 0)
        if kind == 1:
            for k in range(3):
                x = -0.24 + k * 0.12
                on(rnd.choice((BLUE, YELLOW, RED))).tube([(x, y + h / 2, 0.34), (x + 0.02, y + h / 2 - 0.05, 0.37), (-0.3, y - 0.02, 0.35)], 0.006, seg=4)
        y += h
    for x in (-0.37, 0.37):
        on(0x2f343a).rbox((0.05, 1.96, 0.04), (x, 1.0, 0.33), 0.006)
    for yy in (0.03, 1.97):
        on(0x2f343a).rbox((0.8, 0.06, 0.04), (0, yy, 0.33), 0.006)
    on(CHROME).rbox((0.02, 0.14, 0.025), (0.37, 1.05, 0.36), 0.005)
    return t.skins


def map_table():
    """Kartentisch 3,6 x 1,9 m, Oberkante 1,03: Stahlgestell, Kantenleiste, Geländekarte im Relief, Fähnchen, Lineal, Leselampe."""
    t = Teile()
    on = t.on
    G = 0x3f4a34
    for x in (-1.6, 1.6):
        for z in (-0.78, 0.78):
            on(DARK).rbox((0.09, 0.9, 0.09), (x, 0.45, z), 0.01)
        on(DARK).rbox((0.06, 0.06, 1.5), (x, 0.2, 0), 0.008)
    on(DARK).rbox((3.2, 0.06, 0.06), (0, 0.2, 0), 0.008)
    on(G).rbox((3.6, 0.1, 1.9), (0, 0.94, 0), 0.02)
    for z in (-0.92, 0.92):
        on(0x5a4a32).rbox((3.6, 0.07, 0.06), (0, 1.0, z), 0.01)
    for x in (-1.77, 1.77):
        on(0x5a4a32).rbox((0.06, 0.07, 1.9), (x, 1.0, 0), 0.01)

    def h(x, z):
        return 0.995 + 0.07 * math.exp(-((x + 0.7) ** 2 * 3 + (z - 0.2) ** 2 * 6)) + 0.09 * math.exp(-((x - 0.8) ** 2 * 4 + (z + 0.25) ** 2 * 7)) + 0.012 * math.sin(x * 5) * math.cos(z * 6)
    nx, nz = 48, 26
    for lo, hi, c in ((0, 1.003, 0x4a7a46), (1.003, 1.03, 0x7a8a4a), (1.03, 2, 0x9a8258)):
        for i in range(nx):
            for j in range(nz):
                q = [(-1.72 + 3.44 * (i + a) / nx, -0.88 + 1.76 * (j + b) / nz) for a, b in ((0, 0), (0, 1), (1, 1), (1, 0))]
                m = sum(h(*p) for p in q) / 4
                if lo <= m < hi:
                    on(c).face([(x, h(x, z), z) for x, z in q], (0, 1, 0))
    river = [(-1.7, -0.5), (-1.0, -0.55), (-0.3, -0.2), (0.2, 0.3), (0.9, 0.45), (1.7, 0.7)]
    for (xa, za), (xb, zb) in zip(river, river[1:]):
        beam(on(0x3a7ab8), (xa, h(xa, za) + 0.004, za), (xb, h(xb, zb) + 0.004, zb), 0.06, 0.006)
    for x, z, c in ((-0.7, 0.2, RED), (0.8, -0.25, BLUE), (0.1, -0.5, RED), (-1.2, 0.55, BLUE), (1.3, 0.2, RED)):
        y = h(x, z)
        on(CHROME).tube([(x, y, z), (x, y + 0.13, z)], 0.004, seg=4)
        on(c).face([(x, y + 0.13, z), (x + 0.07, y + 0.11, z), (x, y + 0.085, z)], (0, 0, 1))
        on(c).face([(x, y + 0.13, z - 0.001), (x + 0.07, y + 0.11, z - 0.001), (x, y + 0.085, z - 0.001)], (0, 0, -1))
    on(0xe8d8a0).rbox((0.5, 0.006, 0.05), (1.1, 1.05, 0.72), 0)
    on(DARK).tube([(-1.6, 1.02, -0.8), (-1.6, 1.45, -0.8), (-1.45, 1.56, -0.65)], 0.012, seg=6)
    on(DARK).tube([(-1.46, 1.57, -0.66), (-1.38, 1.5, -0.58)], lambda u: 0.03 + 0.05 * u, seg=10)
    on('licht').tube([(-1.385, 1.505, -0.585), (-1.38, 1.5, -0.58)], 0.07, seg=10)
    return t.skins


MODELS = {
    'Warenregal': gondola, 'Getraenkewand': fridge, 'Tabakregal': tobacco, 'Kaffeestation': coffee_bar, 'Zeitungsstaender': newspapers,
    'Sitzbank': booth, 'Dinertisch': diner_table, 'Barhocker': stool, 'Pendelleuchte': pendant, 'Bestellterminal': terminal, 'Musikbox': jukebox, 'Imbisskueche': kitchen, 'Broetchenregal': buns, 'Tablettstation': trash,
    'Schmuckvitrine': showcase, 'Schmucktheke': jewel_counter, 'Kronleuchter': chandelier, 'Tresortuer': small_vault, 'Banktresor': bank_vault,
    'Hebesaeule': lift_post, 'Reifenmontage': tyre_changer, 'Wuchtmaschine': balancer, 'Kompressor': compressor, 'Diagnosewagen': diagnosis, 'Reifenregal': tyre_rack, 'Oelfass': drum, 'Werkstattwagen': tool_chest,
    'Werkzeugwand': tool_wall, 'Teileregal': parts_shelf, 'Rolltor': shutter,
    'Geldautomat': atm, 'Absperrpfosten': post, 'Kordel': rope, 'Waffentheke': gun_counter, 'Westenpuppe': vest, 'Serverschrank': server_rack, 'Kartentisch': map_table,
}


def main():
    sc = scene()
    models = {}
    for name, build in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 4000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('SHOP_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'shopfit.bin'))
    print('SHOP', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
