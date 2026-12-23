"""Modelliert Straßenbahnhalte, Ausstattung der Bushaltestellen und Bahnsteigmöbel und schreibt src/world/stops.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/halte.py
Maße in Metern, Fuß bei y = 0, Vorderseite +z. `Tramhalle` steht im Rahmen von stopDecor.ts (x zum Gleis hin, Bordstein bei x = 0,6;
Plakate, Netzplan, Name, Glas und Abfahrtstafel legt das Spiel darüber). Bahnsteigmöbel sind beidseitig (Vorder- und Rückseite ±z).
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import lathe  # noqa: E402

FRAME, DARK, BLACK, STEEL, LIGHT = 0x2b3036, 0x23282e, 0x15181c, 0x9aa0a6, 0xd8dadb
RED, BLUE, WHITE, WOOD, WOOD2, TACTILE = 0xc41e2c, 0x1f5fbf, 0xe9ebee, 0x9a6b3f, 0x86592f, 0xe6d27a


def machine_face(on, z, s=1, w=0.6, col=BLUE):
    """Bedienseite eines Automaten bei z (s = Blickrichtung): Bildschirm, Tasten, Karten- und Münzschlitz, Ausgabe."""
    on(0xdfe2e5).rbox((w * 0.86, 1.26, 0.02), (0, 0.98, z), 0.012)
    on(BLACK).rbox((w * 0.66, 0.36, 0.02), (-w * 0.05, 1.3, z + s * 0.012), 0.01)
    on('schirm').rbox((w * 0.6, 0.3, 0.01), (-w * 0.05, 1.3, z + s * 0.022), 0.004)
    for k in range(3):
        on(0xf2f4f6).rbox((w * 0.5, 0.045, 0.004), (-w * 0.05, 1.21 + k * 0.08, z + s * 0.028), 0.001)
    for i in range(3):
        for j in range(4):
            on(0x50565c).rbox((0.032, 0.026, 0.012), (-w * 0.2 + i * 0.042, 0.92 + j * 0.036, z + s * 0.014), 0.003)
    on(BLACK).rbox((0.1, 0.014, 0.012), (w * 0.2, 1.04, z + s * 0.012), 0.002)
    on(0x3fbf5a).rbox((0.1, 0.01, 0.012), (w * 0.2, 1.062, z + s * 0.012), 0.002)
    on(STEEL).ellipsoid((w * 0.2, 0.96, z + s * 0.012), (0.03, 0.03, 0.01), 10, 4)
    on(BLACK).rbox((0.006, 0.03, 0.012), (w * 0.2, 0.96, z + s * 0.02), 0.001)
    on(DARK).rbox((w * 0.62, 0.19, 0.025), (0, 0.62, z + s * 0.006), 0.014)
    on(STEEL).rbox((w * 0.56, 0.13, 0.012), (0, 0.64, z + s * 0.02), 0.006, 0.12 * s)
    on(0xffd24a).rbox((w * 0.8, 0.075, 0.015), (0, 1.53, z + s * 0.006), 0.004)


def ticket():
    """Fahrkartenautomat 0,6 x 1,78 x 0,45 m an Haltestellen."""
    t = Teile()
    on = t.on
    on(BLUE).rbox((0.62, 1.66, 0.42), (0, 0.9, 0), 0.05)
    on(DARK).rbox((0.56, 0.1, 0.38), (0, 0.05, 0), 0.01)
    on(DARK).rbox((0.68, 0.06, 0.5), (0, 1.74, 0.02), 0.02)
    machine_face(on, 0.212)
    on(DARK).rbox((0.012, 1.3, 0.012), (-0.312, 0.95, -0.1), 0.002)
    return t.skins


def rail_ticket():
    """Bahnsteigautomat 0,8 x 1,85 x 0,55 m, beidseitig bedienbar."""
    t = Teile()
    on = t.on
    on(0xc4281c).rbox((0.8, 1.7, 0.52), (0, 0.93, 0), 0.05)
    on(DARK).rbox((0.76, 0.1, 0.48), (0, 0.05, 0), 0.01)
    on(DARK).rbox((0.88, 0.08, 0.64), (0, 1.82, 0), 0.025)
    for s in (1, -1):
        machine_face(on, s * 0.262, s, 0.76)
    return t.skins


def board_mast():
    """Mast mit Gehäuse der Abfahrtstafel (Bildfläche 1,1 x 0,69 m bei z = ±0,055, Mitte y = 2,3)."""
    t = Teile()
    on = t.on
    on(STEEL).tube([(0, 0, 0), (0, 2.86, 0)], 0.05, seg=12)
    lathe(on(DARK), [(0.13, 0.0), (0.13, 0.02), (0.07, 0.04), (0.055, 0.12)], seg=14)
    on(BLACK).rbox((1.16, 0.75, 0.1), (0, 2.3, 0), 0.004)
    for s in (-1, 1):
        on(FRAME).rbox((1.24, 0.04, 0.17), (0, 2.3 + s * 0.375, 0), 0.012)
        on(FRAME).rbox((0.04, 0.78, 0.17), (s * 0.6, 2.3, 0), 0.012)
    on(FRAME).rbox((1.28, 0.03, 0.24), (0, 2.71, 0), 0.01)
    on(STEEL).ellipsoid((0, 2.87, 0), (0.055, 0.03, 0.055), 10, 4)
    on(DARK).rbox((0.11, 0.3, 0.06), (0, 1.1, 0.05), 0.01)
    return t.skins


def tram_hall():
    """Wartehalle der Straßenbahn mit Leitstreifen, Bank, Vitrine, Abfallbehälter, Automat, Zeichen- und Tafelmast."""
    t = Teile()
    on = t.on
    B, L = -1.38, 2.75
    # Boden: Formstein, Rillenplatten, Auffindestreifen
    for k in range(27):
        z = -13 + k
        on(0xcfcbc1 if k % 2 else 0xc6c2b7).rbox((0.26, 0.05, 0.985), (0.46, 0.027, z), 0.012)
        on(TACTILE).rbox((0.3, 0.012, 0.97), (0.16, 0.012, z), 0.003)
        for j in range(5):
            on(0xd4bf64).rbox((0.022, 0.008, 0.95), (0.05 + j * 0.055, 0.021, z), 0)
    for i in range(4):
        on(TACTILE).rbox((0.29, 0.012, 0.5), (-1.05 + i * 0.3, 0.01, 0), 0.003)
        for a in range(4):
            for b in range(3):
                on(0xd4bf64).rbox((0.034, 0.01, 0.034), (-1.155 + i * 0.3 + b * 0.09 + 0.015, 0.02, -0.18 + a * 0.12), 0)
    # Dach: flacher Bogen, nach hinten geneigt
    n = 10
    arc = [(B - 0.14 + k / n * 1.86, 2.46 + 0.3 * k / n + 0.1 * math.sin(k / n * math.pi)) for k in range(n + 1)]
    e = L + 0.15
    top = [[(x, y + 0.07, z) for z in (-e, e)] for x, y in arc]
    bot = [[(x, y, z) for z in (-e, e)] for x, y in arc]
    on(0x3a4149).grid(top, lambda p: (0, 1, 0))
    on(LIGHT).grid(bot, lambda p: (0, -1, 0))  # das Spiel legt seine beleuchtete Decke knapp darunter (tramCeiling)
    for s in (-1, 1):
        for (x0, y0), (x1, y1) in zip(arc, arc[1:]):
            on(FRAME).face([(x0, y0, s * e), (x1, y1, s * e), (x1, y1 + 0.07, s * e), (x0, y0 + 0.07, s * e)], (0, 0, s))
        on(FRAME).tube([(x, y + 0.035, s * e) for x, y in arc], 0.045, seg=7)
    for k in range(5):  # Stehfalze oben, Fugen unten
        z = -2.2 + k * 1.1
        on(0x4a525b).tube([(x, y + 0.075, z) for x, y in arc], 0.012, seg=4)
        on(0xb9bdc2).tube([(x, y - 0.002, z) for x, y in arc], 0.006, seg=3)
    on(RED).rbox((0.05, 0.2, 2 * e), (arc[-1][0] - 0.0, arc[-1][1] + 0.005, 0), 0.015)
    on(FRAME).tube([(arc[0][0], arc[0][1] + 0.0, -e), (arc[0][0], arc[0][1] + 0.0, e)], 0.055, seg=8)
    on(FRAME).tube([(arc[0][0], arc[0][1], e - 0.15), (B - 0.03, 2.3, e - 0.15), (B - 0.03, 0.05, e - 0.15)], 0.025, seg=6)
    on(FRAME).rbox((0.16, 0.04, 2 * L - 0.7), (-0.45, 2.69, 0), 0.01)
    on('licht').rbox((0.11, 0.025, 2 * L - 0.8), (-0.45, 2.665, 0), 0.008)
    # Tragwerk
    for z in (-L, 0, L):
        on(FRAME).rbox((0.09, 2.52, 0.09), (B, 1.26, z), 0.015)
        on(STEEL).rbox((0.24, 0.025, 0.24), (B, 0.0125, z), 0.006)
        for dx in (-0.08, 0.08):
            for dz in (-0.08, 0.08):
                on(DARK).tube([(B + dx, 0.02, z + dz), (B + dx, 0.045, z + dz)], 0.013, seg=6)
        on(FRAME).tube([(B, 2.05, z), (B + 0.35, 2.38, z), (-0.35, 2.66, z)], lambda u: 0.045 - 0.018 * u, seg=7)
    for y in (0.22, 2.24):
        on(FRAME).rbox((0.05, 0.05, 2 * L), (B, y, 0), 0.01)
        on(FRAME).rbox((1.0, 0.05, 0.05), (B + 0.5, y, L), 0.01)
    on(FRAME).rbox((0.06, 2.62, 0.06), (B + 1, 1.31, L), 0.012)
    for z in (-2.05, -0.7, 0.7, 2.05):  # Glashalter und Sichtstreifen
        for k in range(9):
            on(WHITE).rbox((0.008, 0.05, 0.07), (B + 0.012, 1.34, z - 0.52 + k * 0.13), 0)
        for y in (0.3, 2.16):
            for s in (-1, 1):
                on(STEEL).rbox((0.05, 0.05, 0.07), (B + 0.01, y, z + s * 0.6), 0.01)
    # Leuchtvitrine als Seitenwand, Fahrplanrahmen an der Rückwand
    on(FRAME).rbox((1.26, 2.1, 0.16), (B + 0.62, 1.17, -L), 0.03)
    for s in (-1, 1):
        for y in (0.24, 2.16):
            on(STEEL).rbox((1.14, 0.03, 0.02), (B + 0.62, y, -L + s * 0.085), 0.006)
        for x in (-0.575, 0.575):
            on(STEEL).rbox((0.025, 1.94, 0.02), (B + 0.62 + x, 1.2, -L + s * 0.085), 0.006)
    on(DARK).rbox((1.0, 0.14, 0.12), (B + 0.62, 0.07, -L), 0.01)
    on(FRAME).rbox((0.05, 1.02, 1.3), (B + 0.05, 1.42, 1.35), 0.015)
    # Bank mit einzelnen Leisten, Gusswangen und Armlehnen; Anlehnbügel
    for k in range(5):
        on(WOOD if k % 2 else WOOD2).rbox((0.07, 0.032, 2.3), (B + 0.24 + k * 0.082, 0.478 - 0.004 * k * (4 - k), -0.9), 0.01)
    for k in range(3):
        on(WOOD if k % 2 else WOOD2).rbox((0.03, 0.075, 2.3), (B + 0.165 - k * 0.012, 0.6 + k * 0.095, -0.9), 0.01)
    for z in (-1.95, -0.9, 0.15):
        on(FRAME).tube([(B + 0.5, 0.0, z), (B + 0.42, 0.24, z), (B + 0.44, 0.44, z), (B + 0.2, 0.45, z), (B + 0.14, 0.56, z), (B + 0.12, 0.86, z)], 0.02, seg=7)
        on(FRAME).tube([(B + 0.3, 0.44, z), (B + 0.26, 0.2, z), (B + 0.18, 0.0, z)], 0.018, seg=6)
        on(FRAME).tube([(B + 0.55, 0.47, z), (B + 0.56, 0.68, z), (B + 0.5, 0.71, z), (B + 0.16, 0.7, z)], 0.017, seg=6)
    on(STEEL).tube([(B + 0.03, 0.85, 0.75), (B + 0.22, 0.87, 0.75), (B + 0.22, 0.87, 1.95), (B + 0.03, 0.85, 1.95)], 0.028, seg=8)
    # Abfallbehälter
    x, z = -0.95, 3.35
    lathe(on(0x39424a), [(0.0, 0.12), (0.19, 0.12), (0.21, 0.16), (0.21, 0.72)], x, z, 18)
    lathe(on(0x39424a), [(0.21, 0.86), (0.215, 0.9), (0.15, 0.98), (0.0, 1.0)], x, z, 18)
    lathe(on(BLACK), [(0.17, 0.72), (0.17, 0.86)], x, z, 14)
    for a in range(4):
        w = (a + 0.5) / 4 * TAU
        on(FRAME).tube([(x + 0.2 * math.cos(w), 0.7, z + 0.2 * math.sin(w)), (x + 0.2 * math.cos(w), 0.88, z + 0.2 * math.sin(w))], 0.016, seg=5)
    lathe(on(FRAME), [(0.09, 0.0), (0.09, 0.02), (0.05, 0.12)], x, z, 12)
    on(STEEL).rbox((0.012, 0.1, 0.12), (x + 0.208, 0.5, z), 0.003)
    # Fahrkartenautomat, Bedienseite zum Gleis (+x)
    sub = Teile()
    sub.on(0x31383f).rbox((0.64, 1.64, 0.5), (0, 0.86, 0), 0.05)
    sub.on(DARK).rbox((0.58, 0.08, 0.44), (0, 0.04, 0), 0.01)
    sub.on(RED).rbox((0.7, 0.07, 0.58), (0, 1.71, 0.01), 0.025)
    machine_face(sub.on, 0.252, 1, 0.6)
    put(t, sub, -0.75, 4.4, math.pi / 2)
    # Haltestellenmast mit Liniennummernfeld und Fahrplankasten
    on(STEEL).tube([(0.05, 0, 5.1), (0.05, 3.2, 5.1)], 0.045, seg=12)
    lathe(on(DARK), [(0.12, 0.0), (0.12, 0.02), (0.06, 0.05)], 0.05, 5.1, 14)
    on(RED).rbox((0.05, 0.22, 0.62), (0.05, 2.25, 5.1), 0.015)
    on(WHITE).rbox((0.054, 0.12, 0.44), (0.05, 2.25, 5.1), 0.004)
    on(WHITE).rbox((0.05, 0.72, 0.48), (0.08, 1.45, 5.1), 0.012)
    for s in (-1, 1):
        on(STEEL).rbox((0.066, 0.02, 0.5), (0.08, 1.45 + s * 0.36, 5.1), 0.004)
        on(STEEL).rbox((0.066, 0.74, 0.02), (0.08, 1.45, 5.1 + s * 0.245), 0.004)
    on(DARK).tube([(0.05, 2.75, 5.105 - 0.055), (0.05, 2.75, 5.105 + 0.045)], 0.34, seg=24)
    mast = Teile()
    for mat, s in board_mast().items():
        mast.skins[mat] = s
    put(t, mast, -0.2, -3.5, 0)
    return t.skins


def put(t, sub, x, z, ry):
    """Fügt die Teile von `sub` um y gedreht bei (x, z) in `t` ein."""
    c, s = math.cos(ry), math.sin(ry)
    for mat, sk in sub.skins.items():
        to = t.on(mat)
        base = len(to.verts)
        to.verts += [(x + p[0] * c + p[2] * s, p[1], z - p[0] * s + p[2] * c) for p in sk.verts]
        to.faces += [[base + i for i in f] for f in sk.faces]


def column():
    """Bahnsteigstütze 0..3,44 m: Rundrohr auf Fußplatte, Y-Arme längs z bis ±1,7."""
    t = Teile()
    on = t.on
    C, h = 0x3f4a55, COL
    lathe(on(C), [(0.24, 0.0), (0.24, 0.03), (0.17, 0.05), (0.145, 0.16), (0.13, 0.2), (0.12, h - 0.62), (0.15, h - 0.58), (0.15, h - 0.5), (0.09, h - 0.46), (0.08, h)], seg=16)
    lathe(on(0xe0ab10), [(0.134, 1.42), (0.134, 1.5)], seg=16)
    lathe(on(0xf2f2ee), [(0.133, 1.32), (0.133, 1.42)], seg=16)
    for a in range(6):
        w = a / 6 * TAU
        on(DARK).tube([(0.2 * math.cos(w), 0.03, 0.2 * math.sin(w)), (0.2 * math.cos(w), 0.055, 0.2 * math.sin(w))], 0.018, seg=6)
    for o in (-1, 1):
        on(C).tube([(0, h - 0.68, o * 0.05), (0, h - 0.5, o * 0.5), (0, h - 0.16, o * 1.2), (0, h + 0.06, o * 1.7)], lambda u: 0.075 - 0.03 * u, seg=9)
        on(C).rbox((0.2, 0.03, 0.26), (0, h + 0.06, o * 1.68), 0.008, -0.15 * o)
    return t.skins


def bench():
    """Doppelbank 1,75 m: Lattensitz beidseitig, gemeinsame Lehne, Stahlwangen mit Armlehnen."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        for k in range(4):
            on(WOOD if k % 2 else WOOD2).rbox((1.78, 0.032, 0.075), (0, 0.45 - 0.006 * (3 - k) * k, s * (0.11 + k * 0.088)), 0.01)
        for k in range(3):
            on(WOOD2 if k % 2 else WOOD).rbox((1.78, 0.08, 0.026), (0, 0.58 + k * 0.1, s * (0.075 - k * 0.012)), 0.01)
        for x in (-0.72, 0, 0.72):
            on(FRAME).tube([(x, 0.0, s * 0.34), (x, 0.22, s * 0.27), (x, 0.42, s * 0.36), (x, 0.42, s * 0.08), (x, 0.84, s * 0.035)], 0.02, seg=7)
        for x in (-0.86, 0.86):
            on(FRAME).tube([(x, 0.43, s * 0.4), (x, 0.65, s * 0.4), (x, 0.68, s * 0.34), (x, 0.66, 0.0)], 0.017, seg=6)
    for x in (-0.72, 0, 0.72):
        on(FRAME).rbox((0.09, 0.015, 0.76), (x, 0.0075, 0), 0.004)
    return t.skins


def timetable():
    """Fahrplanvitrine auf zwei Beinen, beidseitig: Aushang mit Zeilen, Liniennetz, Dachleiste."""
    t = Teile()
    on = t.on
    for x in (-0.55, 0.55):
        on(FRAME).tube([(x, 0, 0), (x, 2.08, 0)], 0.032, seg=10)
        lathe(on(FRAME), [(0.1, 0.0), (0.1, 0.02), (0.04, 0.04)], x, 0, 12)
        on(STEEL).ellipsoid((x, 2.09, 0), (0.036, 0.02, 0.036), 8, 4)
    on(BLUE).rbox((1.08, 1.27, 0.08), (0, 1.38, 0), 0.02)
    on(BLUE).rbox((1.14, 0.06, 0.2), (0, 2.04, 0), 0.02)
    for s in (-1, 1):
        z = s * 0.042
        on(0xf4f4ee).rbox((0.98, 0.98, 0.006), (0, 1.32, z), 0)
        on(WHITE).rbox((0.98, 0.09, 0.006), (0, 1.9, z), 0)
        on(BLUE).rbox((0.5, 0.045, 0.004), (-s * 0.2, 1.9, z + s * 0.005), 0)
        for sx in (-1, 1):
            on(STEEL).rbox((0.02, 1.18, 0.018), (sx * 0.5, 1.39, z + s * 0.004), 0.004)
        for k in range(11):
            on(0xc4281c if k == 10 else 0x8a8f96 if k % 2 else 0x5c6269).rbox((0.46 - (k % 3) * 0.05, 0.022, 0.003), (-s * 0.22 - s * (k % 3) * -0.025, 0.9 + k * 0.075, z + s * 0.005), 0)
        on(0xdfeadf).rbox((0.3, 0.72, 0.003), (s * 0.28, 1.36, z + s * 0.004), 0)
        for col, pts in ((0xc41e2c, ((0.17, 1.1), (0.24, 1.3), (0.38, 1.4), (0.4, 1.62))), (0x1f5fbf, ((0.17, 1.55), (0.28, 1.45), (0.3, 1.2), (0.4, 1.08))), (0x2f8a50, ((0.16, 1.32), (0.4, 1.32)))):
            on(col).tube([(s * x, y, z + s * 0.007) for x, y in pts], 0.007, seg=4)
            for x, y in pts:
                on(WHITE).ellipsoid((s * x, y, z + s * 0.012), (0.014, 0.014, 0.005), 7, 3)
        on(STEEL).tube([(s * 0.46, 1.36, z + s * 0.012), (s * 0.46, 1.36, z + s * 0.03)], 0.014, seg=8)
    return t.skins


def recycling():
    """Trennmülleimer 0,85 m: drei Behälter mit farbigen Einwurfhauben auf gemeinsamem Fuß."""
    t = Teile()
    on = t.on
    on(FRAME).rbox((0.72, 0.1, 0.28), (0, 0.05, 0), 0.02)
    for k, c in ((-1, 0x2f7a46), (0, BLUE), (1, 0xd9b01c)):
        x = k * 0.28
        on(0x9aa1a7).rbox((0.262, 0.74, 0.36), (x, 0.48, 0), 0.035)
        on(c).rbox((0.27, 0.2, 0.38), (x, 0.92, 0), 0.05)
        for s in (-1, 1):
            on(BLACK).tube([(x, 0.92, s * 0.186), (x, 0.92, s * 0.194)], 0.062, seg=14)
            on(LIGHT).tube([(x + 0.066 * math.cos(a / 14 * TAU), 0.92 + 0.066 * math.sin(a / 14 * TAU), s * 0.194) for a in range(15)], 0.007, seg=4, caps=False)
            on(c).rbox((0.15, 0.16, 0.004), (x, 0.58, s * 0.182), 0.001)
            on(0xf4f4f0).rbox((0.08, 0.08, 0.004), (x, 0.58, s * 0.185), 0.001)
    return t.skins


COL = 3.44
MODELS = {
    'Tramhalle': tram_hall, 'Fahrkartenautomat': ticket, 'Tafelmast': board_mast, 'Bahnsteigautomat': rail_ticket, 'Bahnsteigstuetze': column, 'Bahnsteigbank': bench, 'Fahrplanvitrine': timetable, 'Trennmuell': recycling,
}


def main():
    sc = scene()
    models = {}
    for name, build in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 2300 if name == 'Tramhalle' else 6000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('HALTE_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'stops.bin'))
    print('HALTE', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
