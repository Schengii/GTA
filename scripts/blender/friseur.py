"""Einrichtung des Friseurs; `raeume.py` schreibt sie mit nach src/world/rooms.bin. Meter, Fuß bei y = 0, Vorderseite +z; Wandteile
haben die Rückseite bei z = 0. Die Barbiersäule hängt auch draußen an der Ladenfront (`sonderbau.py`)."""
import math
import random

from autos import TAU
from karosserie import Teile
from stadttechnik import lathe

BLACK, DARK, STEEL, CHROME, WHITE = 0x17181a, 0x2a2d31, 0x8d949b, 0xc9ced3, 0xf0efe8
RED, BLUE, WOOD, OAK, BRASS = 0xb5241c, 0x1f3f86, 0x5a3626, 0x8a5c3a, 0xb8903a
MIRROR, SHEEN, CERAMIC = 0xa7b9c3, 0xc3d3db, 0xeef0ee
T, T2 = 'stoff', 'stoff2'


def ring(skin, r, y, x=0.0, z=0.0, tube=0.012, seg=24, thick=5):
    """Liegender Reif."""
    skin.tube([(x + r * math.cos(k / seg * TAU), y, z + r * math.sin(k / seg * TAU)) for k in range(seg + 1)], tube, seg=thick, caps=False)


def chair():
    """Frisierstuhl 0,72 x 1,3 x 1,15 m: verchromter Tellerfuß, Hubsäule mit Pedal, gepolsterter Sitz (Höhe 0,55), Armlehnen, Kopfstütze, Fußraste."""
    t = Teile()
    on = t.on
    lathe(on(CHROME), [(0.33, 0.0), (0.33, 0.02), (0.3, 0.045), (0.16, 0.07), (0.085, 0.1), (0.075, 0.3), (0.06, 0.305), (0.055, 0.42)], seg=28)
    lathe(on(BLACK), [(0.335, 0.0), (0.34, 0.006), (0.336, 0.014)], seg=28)
    on(STEEL).rbox((0.36, 0.05, 0.38), (0, 0.425, 0.02), 0.012)
    on(CHROME).tube([(0.05, 0.16, 0.05), (0.2, 0.19, 0.22), (0.24, 0.2, 0.27)], 0.012, seg=7)  # Pumphebel
    on(BLACK).rbox((0.07, 0.02, 0.09), (0.245, 0.21, 0.28), 0.008)
    on(T).rbox((0.52, 0.11, 0.5), (0, 0.5, 0.03), 0.045)  # Sitz mit Keder
    on(T2).rbox((0.54, 0.03, 0.52), (0, 0.455, 0.03), 0.012)
    for k in range(4):  # Steppnähte
        on(T2).rbox((0.008, 0.004, 0.4), (-0.165 + k * 0.11, 0.556, 0.04), 0)
    # Lehne, leicht nach hinten geneigt
    a = -0.2
    on(T).rbox((0.48, 0.56, 0.1), (0, 0.82, -0.27), 0.042, a)
    on(CHROME).rbox((0.4, 0.5, 0.018), (0, 0.81, -0.328), 0.006, a)
    for k in range(3):
        on(T2).rbox((0.4, 0.008, 0.004), (0, 0.68 + k * 0.14, -0.187 - k * 0.0285), 0, a)
    for s in (-1, 1):
        on(CHROME).tube([(s * 0.07, 1.04, -0.32), (s * 0.07, 1.17, -0.35)], 0.009, seg=6)
    on(T).rbox((0.27, 0.13, 0.085), (0, 1.2, -0.335), 0.036, a)
    for s in (-1, 1):  # Armlehnen auf Chrombügeln
        on(CHROME).tube([(s * 0.29, 0.46, 0.2), (s * 0.325, 0.5, 0.22), (s * 0.325, 0.71, 0.2), (s * 0.325, 0.735, 0.14)], 0.014, seg=8)
        on(CHROME).tube([(s * 0.26, 0.46, -0.16), (s * 0.325, 0.5, -0.17), (s * 0.325, 0.72, -0.15)], 0.014, seg=8)
        on(T).rbox((0.075, 0.05, 0.42), (s * 0.325, 0.755, 0.02), 0.022)
        on(CHROME).rbox((0.012, 0.03, 0.02), (s * 0.325, 0.755, 0.235), 0.004)
    # Fußraste mit Riffelblech
    for s in (-1, 1):
        on(CHROME).tube([(s * 0.15, 0.42, 0.22), (s * 0.15, 0.36, 0.34), (s * 0.15, 0.17, 0.52)], 0.014, seg=8)
    on(CHROME).rbox((0.42, 0.022, 0.2), (0, 0.17, 0.56), 0.008, -0.16)
    for k in range(5):
        on(BLACK).rbox((0.36, 0.006, 0.014), (0, 0.186 + 0.0055 * (k - 2), 0.49 + k * 0.035), 0, -0.16)
    on(CHROME).tube([(-0.23, 0.15, 0.66), (0.23, 0.15, 0.66)], 0.013, seg=8)
    return t.skins


def bottle(on, c, cap, x, y, z, r=0.028, h=0.17, pump=False):
    """Flasche mit Etikett und Verschluss oder Pumpspender."""
    lathe(on(c), [(r, 0.0), (r, h * 0.72), (r * 0.8, h * 0.82), (r * 0.42, h * 0.88)], x, z, 7, y)
    lathe(on(WHITE), [(r * 1.03, h * 0.2), (r * 1.03, h * 0.56)], x, z, 7, y)
    lathe(on(cap), [(r * 0.5, h * 0.86), (r * 0.5, h), (0.001, h * 1.01)], x, z, 7, y)
    if pump:
        on(cap).tube([(x, y + h, z), (x, y + h * 1.16, z), (x, y + h * 1.17, z + 0.035)], 0.006, seg=5)


def tin(on, c, lid, x, y, z, r=0.034, h=0.035):
    lathe(on(c), [(r, 0.0), (r, h * 0.6)], x, z, 8, y)
    lathe(on(lid), [(r * 1.05, h * 0.55), (r * 1.05, h), (0.001, h * 1.02)], x, z, 8, y)


def dryer(on, x, y, z, c=BLACK):
    """Föhn, Düse nach unten, Griff nach vorn (steckt in der Halterung)."""
    lathe(on(c), [(0.024, -0.13), (0.03, -0.1), (0.043, -0.03), (0.046, 0.03), (0.036, 0.065), (0.001, 0.07)], x, z, 8, y)
    lathe(on(STEEL), [(0.02, -0.15), (0.026, -0.12), (0.026, -0.1)], x, z, 10, y)
    on(c).tube([(x, y + 0.02, z + 0.03), (x, y + 0.0, z + 0.1), (x, y - 0.03, z + 0.16)], 0.016, seg=8)
    on(RED).rbox((0.012, 0.03, 0.008), (x, y - 0.006, z + 0.125), 0)


def station():
    """Frisierplatz 1,5 x 2,35 x 0,46 m: Spiegel im Holzrahmen mit Glühlampen, Ablage mit Flaschen, Kämmen im Glas, Pinsel und Maschine, Schubladen,
    Föhn in der Halterung, Handtuchfach."""
    t = Teile()
    on = t.on
    on(WOOD).rbox((1.5, 1.52, 0.03), (0, 1.58, 0.015), 0)  # Rückwand
    for y in (1.32, 1.84):
        on(0x4a2a1e).rbox((1.5, 0.012, 0.006), (0, y, 0.032), 0)
    for s in (-1, 1):
        on(OAK).rbox((0.09, 1.56, 0.06), (s * 0.73, 1.58, 0.03), 0.012)
        lathe(on(BRASS), [(0.03, 2.36), (0.036, 2.375), (0.02, 2.4), (0.026, 2.425), (0.001, 2.45)], s * 0.73, 0.045, 10)
    on(OAK).rbox((1.62, 0.09, 0.1), (0, 2.34, 0.05), 0.014)
    on(OAK).rbox((1.54, 0.04, 0.08), (0, 2.275, 0.04), 0.01)
    # Spiegel: helle Fläche mit schrägen Lichtbahnen, Facette ringsum
    x0, x1, y0, y1 = -0.44, 0.44, 0.98, 2.16
    on(BRASS).rbox((x1 - x0 + 0.1, y1 - y0 + 0.1, 0.03), (0, (y0 + y1) / 2, 0.045), 0.01)
    on(MIRROR).face([(x0, y0, 0.062), (x1, y0, 0.062), (x1, y1, 0.062), (x0, y1, 0.062)], (0, 0, 1))
    for a, w in ((-0.3, 0.12), (-0.12, 0.05), (0.16, 0.2)):
        lo, hi = a, a + 0.24
        on(SHEEN).face([(max(lo, x0), y0 + 0.03, 0.0635), (min(lo + w, x1), y0 + 0.03, 0.0635), (min(hi + w, x1 - 0.02), y1 - 0.03, 0.0635), (min(hi, x1 - 0.02), y1 - 0.03, 0.0635)], (0, 0, 1))
    for s in (-1, 1):  # Glühlampen in Messingfassungen
        on(BRASS).rbox((0.09, 1.16, 0.02), (s * 0.58, 1.57, 0.04), 0.006)
        for k in range(5):
            y = 1.1 + k * 0.235
            lathe_front(on(BRASS), s * 0.58, y, 0.05, [(0.034, 0.0), (0.03, 0.02), (0.022, 0.026)], 9)
            on('licht').ellipsoid((s * 0.58, y, 0.105), (0.04, 0.04, 0.042), 9, 6)
    # Unterschrank mit Schubladen, darüber die Steinplatte
    on(WOOD).rbox((1.5, 0.62, 0.36), (0, 0.51, 0.18), 0.008)
    on(BLACK).rbox((1.44, 0.18, 0.3), (0, 0.1, 0.16), 0)
    on(0x33353a).rbox((1.56, 0.045, 0.46), (0, 0.845, 0.23), 0.012)
    on(0x6d7076).rbox((1.5, 0.004, 0.4), (0, 0.8695, 0.23), 0)
    for r in range(2):
        for c in range(3):
            x, y = -0.49 + c * 0.49, 0.36 + r * 0.29
            on(OAK).rbox((0.45, 0.26, 0.018), (x, y, 0.366), 0.006)
            on(BRASS).tube([(x - 0.07, y + 0.03, 0.375), (x - 0.06, y + 0.03, 0.4), (x + 0.06, y + 0.03, 0.4), (x + 0.07, y + 0.03, 0.375)], 0.007, seg=6)
    y = 0.8715
    for k, (c, cap, h) in enumerate(((0x2f6b4c, BLACK, 0.2), (0xb8762c, WHITE, 0.17), (0x3a2a5a, BRASS, 0.19), (0xe8e2d2, BLACK, 0.22))):
        bottle(on, c, cap, -0.66 + k * 0.075, y, 0.12 + 0.03 * (k % 2), h=h, pump=k == 3)
    # Glas mit blauer Lösung, Kämme darin
    lathe(on(0x3d8fc4), [(0.036, 0.0), (0.038, 0.12)], -0.32, 0.13, 12, y)
    lathe(on(CHROME), [(0.041, 0.0), (0.041, 0.014)], -0.32, 0.13, 12, y)
    lathe(on(CHROME), [(0.041, 0.12), (0.041, 0.135), (0.03, 0.14)], -0.32, 0.13, 12, y)
    for q, (dx, dz) in enumerate(((-0.014, 0.0), (0.004, 0.012), (0.014, -0.008))):
        on((BLACK, WHITE, RED)[q]).rbox((0.024, 0.17, 0.004), (-0.32 + dx, y + 0.15, 0.13 + dz), 0, 0.06 * (q - 1))
    tin(on, 0x2a2d31, BRASS, -0.2, y, 0.2)
    tin(on, 0x7a2a22, WHITE, -0.11, y, 0.16)
    # Rasierpinsel, Haarschneidemaschine in der Ladeschale, Bürste
    lathe(on(OAK), [(0.018, 0.0), (0.02, 0.02), (0.012, 0.045)], 0.02, 0.15, 10, y)
    lathe(on(0xd8cdb6), [(0.012, 0.045), (0.024, 0.085), (0.02, 0.1), (0.001, 0.104)], 0.02, 0.15, 10, y)
    on(DARK).rbox((0.09, 0.03, 0.12), (0.2, y + 0.015, 0.17), 0.01)
    on(BLACK).rbox((0.05, 0.16, 0.042), (0.2, y + 0.1, 0.155), 0.016, -0.2)
    on(CHROME).rbox((0.046, 0.03, 0.03), (0.2, y + 0.192, 0.137), 0.004, -0.2)
    on(RED).rbox((0.014, 0.024, 0.006), (0.2, y + 0.1, 0.179), 0, -0.2)
    on(OAK).tube([(0.36, y + 0.014, 0.26), (0.46, y + 0.014, 0.2)], 0.011, seg=7)
    on(BLACK).rbox((0.11, 0.026, 0.045), (0.32, y + 0.015, 0.285), 0.008)
    dryer(on, 0.66, 0.82, 0.5)
    on(CHROME).tube([(0.66, 0.84, 0.44), (0.66, 0.84, 0.46)], 0.02, seg=8)
    ring(on(CHROME), 0.052, 0.835, 0.66, 0.5, 0.006, 16, 4)
    on(BLACK).tube([(0.66, 0.79, 0.655), (0.68, 0.5, 0.6), (0.7, 0.3, 0.42), (0.7, 0.24, 0.37)], 0.006, seg=5, caps=False)
    for k in range(3):  # gerollte Handtücher auf der Ablage
        on((WHITE, 0xdcd6c8, WHITE)[k]).tube([(0.5 + (0.045 if k == 2 else k * 0.09), y + (0.115 if k == 2 else 0.042), 0.06), (0.5 + (0.045 if k == 2 else k * 0.09), y + (0.115 if k == 2 else 0.042), 0.24)], 0.042, seg=12)
    return t.skins


def lathe_front(skin, x, y, z, pts, seg=12):
    """Drehteil um die Achse +z: pts = (Radius, Tiefe)."""
    rows = [[(x + r * math.cos(k / seg * TAU), y + r * math.sin(k / seg * TAU), z + d) for k in range(seg + 1)] for r, d in pts]
    skin.grid(rows, lambda p: (p[0] - x, p[1] - y, 0.02))


def washer():
    """Rückwärtswaschbecken 0,72 x 1,05 x 1,35 m: Keramikbecken mit Nackenmulde, Mischbatterie und Schlauchbrause, davor ein Sessel mit Beinauflage."""
    t = Teile()
    on = t.on
    on(DARK).rbox((0.5, 0.72, 0.32), (0, 0.36, -0.46), 0.03)
    n = 28
    # Becken: außen gewölbt, innen Mulde, vorn für den Nacken abgesenkt
    def rim(r, y, dip=0.0):
        out = []
        for k in range(n + 1):
            a = k / n * TAU
            front = max(0.0, math.sin(a)) ** 6
            out.append((0.31 * r * math.cos(a), y - dip * front, -0.42 + 0.26 * r * math.sin(a)))
        return out
    on(CERAMIC).grid([rim(0.62, 0.7), rim(0.92, 0.8), rim(1.0, 0.9, 0.05), rim(1.0, 0.95, 0.09), rim(0.95, 0.962, 0.09)], lambda p: (p[0], 0.1, p[2] + 0.42))
    on(CERAMIC).grid([rim(0.95, 0.962, 0.09), rim(0.88, 0.95, 0.09), rim(0.8, 0.85, 0.02), rim(0.5, 0.79), rim(0.08, 0.78)], (0, 1, 0))
    lathe(on(CHROME), [(0.026, 0.782), (0.022, 0.786), (0.001, 0.785)], 0, -0.42, 12)
    on(CHROME).tube([(0, 0.94, -0.64), (0, 1.03, -0.64), (0, 1.045, -0.6), (0, 1.02, -0.56)], 0.014, seg=8)
    for s in (-1, 1):
        on(CHROME).tube([(s * 0.03, 0.97, -0.64), (s * 0.075, 0.975, -0.64)], 0.012, seg=8)
    on(CHROME).rbox((0.03, 0.05, 0.05), (0, 0.955, -0.64), 0.008)
    on(BLACK).tube([(0.16, 0.95, -0.6), (0.18, 1.02, -0.58), (0.17, 1.05, -0.52)], 0.012, seg=7)  # Handbrause
    lathe(on(CHROME), [(0.012, 1.02), (0.028, 1.035), (0.028, 1.05)], 0.168, -0.5, 10)
    # Sessel
    on(BLACK).rbox((0.52, 0.06, 0.56), (0, 0.1, 0.1), 0.012)
    for s in (-1, 1):
        for z in (-0.12, 0.32):
            lathe(on(BLACK), [(0.03, 0.0), (0.03, 0.07)], s * 0.22, z, 10)
    on(T2).rbox((0.56, 0.22, 0.56), (0, 0.24, 0.1), 0.03)
    on(T).rbox((0.54, 0.13, 0.58), (0, 0.42, 0.12), 0.05)
    on(T).rbox((0.52, 0.52, 0.12), (0, 0.68, -0.18), 0.05, -0.3)
    for s in (-1, 1):
        on(T).rbox((0.09, 0.3, 0.54), (s * 0.31, 0.5, 0.1), 0.035)
        on(OAK).rbox((0.075, 0.02, 0.4), (s * 0.31, 0.66, 0.1), 0.008)
    on(T).rbox((0.46, 0.09, 0.3), (0, 0.36, 0.52), 0.035, 0.35)
    on(CHROME).tube([(-0.15, 0.3, 0.36), (-0.15, 0.31, 0.52), (0.15, 0.31, 0.52), (0.15, 0.3, 0.36)], 0.012, seg=6, caps=False)
    return t.skins


def hood():
    """Trockenhaube auf Rollenstativ 0,62 x 1,6 x 0,7 m, Haube nach vorn (+z) über dem Sitzplatz."""
    t = Teile()
    on = t.on
    for k in range(5):
        a = k / 5 * TAU + 0.3
        on(CHROME).tube([(0, 0.1, -0.2), (0.27 * math.cos(a), 0.07, -0.2 + 0.27 * math.sin(a))], 0.015, seg=6)
        on(BLACK).ellipsoid((0.27 * math.cos(a), 0.035, -0.2 + 0.27 * math.sin(a)), (0.032, 0.035, 0.032), 9, 6)
    on(CHROME).tube([(0, 0.08, -0.2), (0, 0.8, -0.2)], 0.022, seg=10)
    on(CHROME).tube([(0, 0.8, -0.2), (0, 1.42, -0.2), (0, 1.5, -0.16), (0, 1.52, -0.06)], 0.015, seg=8)
    lathe(on(BLACK), [(0.03, 0.78), (0.036, 0.79), (0.036, 0.84), (0.03, 0.85)], 0, -0.2, 12)
    n = 24
    prof = [(0.21, 1.27), (0.232, 1.29), (0.24, 1.38), (0.235, 1.5), (0.2, 1.62), (0.13, 1.7), (0.05, 1.73), (0.001, 1.733)]
    on(T).grid([[(r * math.cos(k / n * TAU), y, 0.1 + r * 1.08 * math.sin(k / n * TAU)) for k in range(n + 1)] for r, y in prof], lambda p: (p[0], (p[1] - 1.4) * 0.8, p[2] - 0.1))
    on(0x3a3f46).grid([[(r * math.cos(k / n * TAU), y, 0.1 + r * 1.08 * math.sin(k / n * TAU)) for k in range(n + 1)] for r, y in ((0.21, 1.27), (0.2, 1.4), (0.14, 1.56), (0.001, 1.6))], lambda p: (-p[0], -0.4, 0.1 - p[2]))
    on(CHROME).tube([(0.236 * math.cos(k / n * TAU), 1.3, 0.1 + 0.236 * 1.08 * math.sin(k / n * TAU)) for k in range(n + 1)], 0.008, seg=5, caps=False)
    on(DARK).rbox((0.13, 0.07, 0.03), (0, 1.52, 0.342), 0.008, -0.25)
    on('schirm').rbox((0.05, 0.03, 0.004), (-0.025, 1.525, 0.36), 0, -0.25)
    lathe_front(on(WHITE), 0.035, 1.522, 0.355, [(0.014, 0.0), (0.012, 0.012), (0.001, 0.013)], 10)
    for k in range(3):
        on(BLACK).rbox((0.12, 0.006, 0.004), (0, 1.45 - k * 0.025, 0.353), 0)
    for skin in t.skins.values():  # Haube bis über die Stirn einer sitzenden Kundin
        skin.verts[:] = [(x, y - 0.13 if y > 0.86 else y, z) for x, y, z in skin.verts]
    return t.skins


def pole(on, x=0.0, y=0.0, z=0.13, r=0.075, h=0.62):
    """Barbiersäule an der Wand: gedrehte Streifen in Rot, Weiß und Blau zwischen verchromten Kuppeln; y = Unterkante, Rückseite z = 0."""
    y0, y1 = y + 0.14, y + 0.14 + h
    stripes = ((RED, 0.16), (WHITE, 0.34), (BLUE, 0.16), (WHITE, 0.34))
    at, rows = 0.0, 10
    for c, w in stripes:
        cols = 3 if w < 0.2 else 5
        on(c).grid([[(x + r * math.cos(TAU * (at + w * q / cols) + 5.2 * j / rows), y0 + h * j / rows, z + r * math.sin(TAU * (at + w * q / cols) + 5.2 * j / rows)) for q in range(cols + 1)] for j in range(rows + 1)],
                   lambda p: (p[0] - x, 0, p[2] - z))
        at += w
    for s, yy in ((1, y1), (-1, y0)):
        lathe(on(CHROME), [(r * 1.04, 0.0), (r * 1.3, s * 0.008), (r * 1.3, s * 0.034), (r * 1.08, s * 0.045), (r * 0.98, s * 0.08), (r * 0.6, s * 0.115), (r * 0.18, s * 0.125), (r * 0.24, s * 0.145), (0.001, s * 0.165)][::s], x, z, 16, yy)
    for yy in (y0 + 0.02, y1 - 0.02):
        on(CHROME).rbox((0.05, 0.035, z), (x, yy + (0.0 if yy > y0 + 0.1 else 0.0), z / 2), 0.008)
    on(CHROME).rbox((0.09, h + 0.12, 0.016), (x, (y0 + y1) / 2, 0.008), 0.006)


def barber_pole():
    t = Teile()
    pole(t.on)
    return t.skins


def products():
    """Produktregal 1,7 x 1,95 x 0,3 m, Unterkante y = 0, Rückseite z = 0: vier beleuchtete Borde mit Flaschen, Dosen, Tuben und Bürsten."""
    t = Teile()
    on = t.on
    rnd = random.Random(23)
    on(0x3a241a).rbox((1.7, 1.95, 0.02), (0, 0.975, 0.01), 0)
    for s in (-1, 1):
        on(WOOD).rbox((0.05, 1.95, 0.28), (s * 0.825, 0.975, 0.14), 0.008)
    on(OAK).rbox((1.8, 0.07, 0.33), (0, 1.97, 0.165), 0.014)
    on(WOOD).rbox((1.6, 0.14, 0.24), (0, 0.07, 0.12), 0)
    colors = ((0x2f6b4c, 0xe8e2d2), (0xb8762c, 0x2a2d31), (0x7a2a22, 0xe8e2d2), (0x33548a, 0xc9ced3), (0xd8cdb6, 0x2a2d31))
    for j in range(4):
        y = 0.16 + j * 0.45
        on(OAK).rbox((1.6, 0.03, 0.27), (0, y, 0.145), 0.006)
        on('licht').rbox((1.5, 0.012, 0.012), (0, y + 0.42, 0.262), 0)
        x = -0.72
        while x < 0.7:
            kind, (c, cap) = rnd.randrange(4), colors[(j * 2 + rnd.randrange(3)) % 5]
            if kind == 0:
                for q in range(3):
                    bottle(on, c, cap, x + q * 0.07, y + 0.015, 0.17, 0.028, 0.2)
                x += 0.24
            elif kind == 1:
                for q in range(4):
                    tin(on, c, cap, x + 0.012 + (q % 2) * 0.078, y + 0.015 + (q // 2) * 0.05, 0.18, 0.036, 0.048)
                x += 0.2
            elif kind == 2:
                for q in range(2):
                    bottle(on, c, cap, x + q * 0.09, y + 0.015, 0.16, 0.036, 0.25, True)
                x += 0.22
            else:
                for q in range(3):
                    on(c).rbox((0.05, 0.16, 0.03), (x + q * 0.066, y + 0.1, 0.17), 0.01, 0.1)
                    on(cap).rbox((0.036, 0.03, 0.026), (x + q * 0.066, y + 0.026, 0.162), 0.006)
                x += 0.24
    return t.skins


def trolley():
    """Friseurwagen 0,42 x 0,95 x 0,36 m: fünf Schübe mit Lockenwicklern, Scheren, Bürsten; oben Ablage, Rollen."""
    t = Teile()
    on = t.on
    rnd = random.Random(5)
    for sx in (-0.19, 0.19):
        for sz in (-0.15, 0.15):
            on(CHROME).tube([(sx, 0.07, sz), (sx, 0.92, sz)], 0.009, seg=6)
            lathe(on(BLACK), [(0.02, 0.0), (0.028, 0.02), (0.028, 0.05), (0.014, 0.07)], sx, sz, 9)
    for k in range(5):
        y = 0.12 + k * 0.155
        on(T).rbox((0.37, 0.085, 0.3), (0, y + 0.045, 0), 0.012)
        on(BLACK).rbox((0.33, 0.004, 0.26), (0, y + 0.089, 0), 0)
        on(CHROME).tube([(-0.05, y + 0.05, 0.158), (0.05, y + 0.05, 0.158)], 0.006, seg=5)
    on(T2).rbox((0.42, 0.03, 0.36), (0, 0.925, 0), 0.012)
    ring(on(CHROME), 0.03, 0.965, -0.13, -0.08, 0.004, 12, 4)
    for k in range(9):  # Lockenwickler
        x, z, c = -0.06 + 0.055 * (k % 4), -0.1 + 0.05 * (k // 4), (0xd46a8a, 0x4aa0b8, 0xe0b24a)[rnd.randrange(3)]
        on(c).tube([(x, 0.957, z), (x + 0.04, 0.957, z + 0.01)], 0.017, seg=8)
    for s in (-1, 1):  # Schere
        on(CHROME).tube([(0.1 + s * 0.012, 0.944, 0.12), (0.12 - s * 0.006, 0.944, 0.02)], 0.004, seg=4)
        ring(on(BLACK), 0.014, 0.944, 0.1 + s * 0.02, 0.135, 0.004, 10, 4)
    on(OAK).tube([(-0.14, 0.952, 0.12), (-0.03, 0.952, 0.09)], 0.009, seg=7)
    on(BLACK).tube([(-0.03, 0.952, 0.09), (0.03, 0.952, 0.075)], 0.02, seg=9)
    return t.skins


def cape():
    """Umhang über einer sitzenden Kundin oder einem Kunden (Hüfte bei y = 0,5): eng am Hals, fällt über Schultern und Knie in Falten."""
    t = Teile()
    n = 36
    prof = [(1.085, 0.062, 0.06, 0.012), (1.06, 0.085, 0.075, 0.012), (1.015, 0.16, 0.105, 0.01), (0.965, 0.225, 0.135, 0.015), (0.88, 0.3, 0.2, 0.05), (0.77, 0.385, 0.29, 0.12), (0.66, 0.4, 0.37, 0.21), (0.52, 0.405, 0.41, 0.24), (0.36, 0.42, 0.44, 0.26)]
    rows = []
    for j, (y, rx, rz, cz) in enumerate(prof):
        fold = 0.07 * max(0.0, (j - 3) / 5)
        row = []
        for k in range(n + 1):
            a = k / n * TAU
            f = 1 + fold * math.sin(a * 9 + 0.6)
            row.append((rx * f * math.cos(a), y - (0.1 * max(0.0, -math.sin(a)) if j == 8 else 0.0), cz + rz * f * math.sin(a)))
        rows.append(row)
    t.on(T).grid(rows, lambda p: (p[0], 0.25, p[2] - 0.12))
    t.on(WHITE).tube([(0.064 * math.cos(k / 16 * TAU), 1.088, 0.012 + 0.062 * math.sin(k / 16 * TAU)) for k in range(17)], 0.012, seg=5, caps=False)
    return t.skins


def clippings():
    """Abgeschnittene Haare auf dem Boden rund um den Stuhl, 1,1 x 1,1 m, flach."""
    t = Teile()
    rnd = random.Random(8)
    for k in range(34):
        a, r = rnd.random() * TAU, 0.36 + 0.22 * rnd.random()
        x, z, d, s = r * math.cos(a), r * math.sin(a), rnd.random() * TAU, 0.018 + 0.03 * rnd.random()
        pts = [(x + s * u * math.cos(d) - v * s * math.sin(d), 0.005 + 0.0004 * k, z + s * u * math.sin(d) + v * s * math.cos(d)) for u, v in ((-1.2, 0.0), (-0.5, -0.3), (0.4, -0.34), (1.2, 0.1), (0.4, 0.02), (-0.4, 0.06))]
        t.on((0x2a1c12, 0x3b2616, 0x5a3a1e)[k % 3]).face(pts, (0, 1, 0))
    return t.skins


FRISEUR = {
    'Frisierstuhl': chair, 'Frisierplatz': station, 'Waschsessel': washer, 'Trockenhaube': hood, 'Barbiersaeule': barber_pole, 'Produktregal': products, 'Friseurwagen': trolley, 'Friseurumhang': cape, 'Haarreste': clippings,
}
