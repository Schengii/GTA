"""Modelliert das Gefängnis: Zellentrakt, Aufnahme und Requisiten der Haft (src/world/prison.bin), dazu Mauer, Tor, Portal, Flügel und
Hof für `sonderbau.py` (`AUSSEN`, landet in special.bin).

Aufruf:  blender -b --factory-startup -P scripts/blender/gefaengnis.py
Meter, Fuß bei y = 0. Der Zellentrakt ist 22 x 11,2 m groß (Ursprung Mitte, Osten = Schleuse zur Aufnahme); die Maße der Zellen stehen
auch in src/world/prisonLayout.ts.
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from baustelle import beam  # noqa: E402
from bauwerk import Bau, L, Loch, Wand, lit  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import disc, lathe  # noqa: E402

BLACK, DARK, IRON, STEEL, CHROME, WHITE = 0x17181a, 0x2a2d31, 0x3a3e44, 0x8d949b, 0xc9ced3, 0xecebe4
CONC, CONC2, CONC3, BAND, YELLOW, ORANGE, RED = 0x9a9ea2, 0x84888d, 0x6d7177, 0x48574f, 0xe0a21f, 0xe8641c, 0xc8281c
T, T2 = 'stoff', 'stoff2'
# Zellentrakt: halbe Maße, Höhe der Galerie, Zellenbreite, Anfang der ersten Zelle, Tiefe bis zur Gitterfront
HX, HZ, HH, GAL, CELL, CELL0, FRONT, RAIL, N = 11.0, 5.6, 6.6, 3.2, 3.6, -7.0, 2.5, 1.3, 5
DOOR = 0.95  # Mitte der Zellentür gegenüber der Zellenmitte


def kasten(on, mat, x0, x1, y0, y1, z0, z1, ohne=''):
    """Quader; `ohne` lässt Seiten weg (x X y Y z Z: klein = untere Grenze)."""
    s = on(mat)
    for k, pts, n in (('x', [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], (-1, 0, 0)), ('X', [(x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0)], (1, 0, 0)),
                      ('y', [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0)), ('Y', [(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, 1, 0)),
                      ('z', [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], (0, 0, -1)), ('Z', [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1))):
        if k not in ohne:
            s.face(pts, n)


def gitter(on, x0, x1, y0, y1, z, step=0.125, mat=IRON, r=0.013, quer=()):
    """Gitterfeld aus senkrechten Stäben mit Querriegeln."""
    n = max(1, round((x1 - x0) / step))
    for k in range(n + 1):
        x = x0 + (x1 - x0) * k / n
        on(mat).tube([(x, y0, z), (x, y1, z)], r, seg=5, caps=False)
    for y in quer:
        kasten(on, DARK, x0, x1, y - 0.025, y + 0.025, z - 0.018, z + 0.018, 'xX')


# ---------------------------------------------------------------- Zellentrakt

def trakt():
    """Zweistöckiger Zellentrakt: je Seite und Stock fünf Zellen, Galerien mit Geländer, Mitteltreppe, Oberlichter, Stirnfenster."""
    t = Teile()
    on = t.on
    # Boden: geschliffener Beton in Platten, Sperrlinien vor den Zellen, Abflussrinnen
    for i in range(10):
        for j in range(5):
            a, b = -HX + i * 2.2, -HZ + j * 2.24
            c = (0x74777b, 0x6e7175, 0x797c80, 0x717478)[(i * 3 + j * 5) % 4]
            on(c).face([(a, 0.0, b), (a + 2.2, 0.0, b), (a + 2.2, 0.0, b + 2.24), (a, 0.0, b + 2.24)], (0, 1, 0))
            kasten(on, 0x5c5f63, a - 0.008, a + 0.008, 0, 0.003, b, b + 2.24, 'xXyzZ')
            kasten(on, 0x5c5f63, a, a + 2.2, 0, 0.003, b - 0.008, b + 0.008, 'xXyzZ')
    for s in (-1, 1):
        kasten(on, YELLOW, CELL0, HX - 0.1, 0, 0.006, s * 1.95 - 0.05, s * 1.95 + 0.05, 'y')
        kasten(on, 0x3f4246, CELL0, HX - 0.1, 0, 0.004, s * 2.28 - 0.06, s * 2.28 + 0.06, 'y')
        for k in range(36):
            kasten(on, 0x1d1f22, CELL0 + 0.2 + k * 0.5, CELL0 + 0.55 + k * 0.5, 0.004, 0.006, s * 2.28 - 0.03, s * 2.28 + 0.03, 'yxXzZ')
    # Außenwände von innen, Sockelanstrich, Zierlinie
    for s in (-1, 1):
        for y0, y1, c in ((0, 1.25, BAND), (1.25, 1.31, YELLOW), (1.31, GAL - 0.16, CONC), (GAL, HH, CONC)):
            on(c).face([(-HX, y0, s * HZ), (HX, y0, s * HZ), (HX, y1, s * HZ), (-HX, y1, s * HZ)], (0, 0, -s))
    for y0, y1, c in ((0, 1.25, BAND), (1.25, 1.31, YELLOW), (1.31, HH, CONC)):
        on(c).face([(-HX, y0, -HZ), (-HX, y0, HZ), (-HX, y1, HZ), (-HX, y1, -HZ)], (1, 0, 0))
    # Ostwand mit der Öffnung der Schleuse (2,4 x 2,6 m)
    for y0, y1, z0, z1, c in ((0, 1.25, -HZ, -1.2, BAND), (0, 1.25, 1.2, HZ, BAND), (1.25, HH, -HZ, -1.2, CONC), (1.25, HH, 1.2, HZ, CONC), (2.6, HH, -1.2, 1.2, CONC)):
        on(c).face([(HX, y0, z0), (HX, y0, z1), (HX, y1, z1), (HX, y1, z0)], (-1, 0, 0))
    for s in (-1, 1):
        kasten(on, 0x3a4a6a, HX - 0.1, HX, 0, 2.72, s * 1.26 - 0.07, s * 1.26 + 0.07, 'Xy')
    kasten(on, 0x3a4a6a, HX - 0.1, HX, 2.6, 2.74, -1.33, 1.33, 'X')
    # Stirnfenster im Westen: hohes vergittertes Fensterfeld mit Tageslicht
    for j in range(3):
        a = -1.95 + j * 1.35
        kasten(on, 'schirm', -HX, -HX + 0.02, 4.1, 6.0, a, a + 1.2, 'xyYzZ')
        for z in (a, a + 1.2):
            kasten(on, DARK, -HX, -HX + 0.1, 4.04, 6.06, z - 0.03, z + 0.03, 'x')
        for y in (4.1, 4.73, 5.37, 6.0):
            kasten(on, DARK, -HX, -HX + 0.08, y - 0.025, y + 0.025, a, a + 1.2, 'xzZ')
        for k in range(1, 9):
            on(IRON).tube([(-HX + 0.13, 4.0, a + k * 0.133), (-HX + 0.13, 6.1, a + k * 0.133)], 0.012, seg=5, caps=False)
    # Decke mit Unterzügen, Oberlichtern und Industrieleuchten
    on(CONC2).face([(-HX, HH, -HZ), (HX, HH, -HZ), (HX, HH, HZ), (-HX, HH, HZ)], (0, -1, 0))
    for i in range(6):
        x = -HX + 1.0 + i * 4.0
        kasten(on, CONC3, x - 0.14, x + 0.14, HH - 0.34, HH, -HZ, HZ, 'YzZ')
    for i in range(5):
        x = -HX + 3.0 + i * 4.0
        kasten(on, 0x5a6068, x - 1.3, x + 1.3, HH - 0.12, HH, -0.62, 0.62, 'Y')
        kasten(on, 'licht', x - 1.2, x + 1.2, HH - 0.13, HH - 0.12, -0.52, 0.52, 'xXYzZ')
        for k in (-0.4, 0.4):
            kasten(on, DARK, x + k - 0.02, x + k + 0.02, HH - 0.15, HH - 0.12, -0.6, 0.6, 'Y')
        for s in (-1, 1):  # Leuchten unter der Galerie, vergittert
            kasten(on, DARK, x - 0.42, x + 0.42, GAL - 0.24, GAL - 0.16, s * 1.9 - 0.1, s * 1.9 + 0.1, 'Y')
            kasten(on, 'licht', x - 0.38, x + 0.38, GAL - 0.27, GAL - 0.24, s * 1.9 - 0.07, s * 1.9 + 0.07, 'Y')
    # Galerien, Westbrücke, Decke der unteren Zellen
    for s in (-1, 1):
        z0, z1 = sorted((s * RAIL, s * HZ))
        kasten(on, CONC2, -HX, HX, GAL - 0.16, GAL, z0, z1, 'xX')
        kasten(on, YELLOW, -HX, HX, GAL - 0.1, GAL - 0.04, s * RAIL - 0.004 * (s < 0) - (0.004 if s > 0 else 0), s * RAIL + 0.004, 'xXyY')
    kasten(on, CONC2, -HX, -9.8, GAL - 0.16, GAL, -RAIL, RAIL, 'xzZ')
    # Geländer: Holm, Zwischenstäbe, Netzpfosten
    def gelaender(a, b):
        for y, r in ((GAL + 1.05, 0.026), (GAL + 0.12, 0.016), (GAL + 0.6, 0.014)):
            on(YELLOW if r > 0.02 else STEEL).tube([(a[0], y, a[1]), (b[0], y, b[1])], r, seg=6)
        d = math.hypot(b[0] - a[0], b[1] - a[1])
        n = max(1, round(d / 0.16))
        for k in range(n + 1):
            x, z = a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n
            on(STEEL).tube([(x, GAL, z), (x, GAL + 1.05, z)], 0.022 if k % 10 == 0 else 0.008, seg=4, caps=False)
    for s in (-1, 1):
        gelaender((-9.8, s * RAIL), (HX - 0.05, s * RAIL))
        gelaender((-9.8, s * 0.62), (-9.8, s * RAIL))
    # Mitteltreppe aus Stahl: 16 Stufen von der Westbrücke nach Osten hinab
    steps, x0, x1 = 16, -9.8, -5.6
    for k in range(steps):
        y = GAL - (k + 1) * GAL / (steps + 1)
        a = x0 + (x1 - x0) * k / steps
        kasten(on, 0x565c63, a, a + 0.3, y - 0.03, y, -0.56, 0.56)
        kasten(on, YELLOW, a + 0.26, a + 0.302, y - 0.002, y + 0.003, -0.55, 0.55, 'y')
    for s in (-1, 1):
        beam(on(DARK), (x0, GAL - 0.12, s * 0.6), (x1 + 0.1, 0.1, s * 0.6), 0.05, 0.24)
        for o, r, c in ((1.02, 0.024, YELLOW), (0.55, 0.013, STEEL)):
            on(c).tube([(x0, GAL + o, s * 0.6), (x1 + 0.1, 0.15 + o, s * 0.6), (x1 + 0.1, 0.0 if o > 1 else 0.15 + o, s * 0.6)], r, seg=6)
        for k in range(1, 8):
            f = k / 8
            on(STEEL).tube([(x0 + (x1 - x0) * f, GAL * (1 - f) + 0.05, s * 0.6), (x0 + (x1 - x0) * f, GAL * (1 - f) + 1.02, s * 0.6)], 0.012, seg=4, caps=False)
    for s in (-1, 1):  # Stützen der Westbrücke
        kasten(on, IRON, -9.9, -9.76, 0, GAL - 0.16, s * 1.2 - 0.07, s * 1.2 + 0.07, 'yY')
    # Zellen: Trennwände, Gitterfront mit Türöffnung, Nummern, Fensterschlitz, Rohre
    nr = 0
    for stock in (0, 1):
        y = GAL * stock
        top = GAL - 0.16 if stock == 0 else HH - 0.34
        for s in (-1, 1):
            zf = s * FRONT
            z0, z1 = sorted((s * FRONT, s * HZ))
            for k in range(N + 1):
                x = CELL0 + k * CELL
                kasten(on, CONC2, x - 0.09, x + 0.09, y, top if stock == 0 else HH, z0, z1, 'yY')
                kasten(on, BAND, x - 0.094, x + 0.094, y, y + 1.2, z0, z1, 'yY')
            if stock:  # Sturz über den oberen Gittern
                kasten(on, CONC2, CELL0, CELL0 + N * CELL, y + 2.7, HH, zf - 0.07, zf + 0.07, 'xXY')
            for k in range(N):
                nr += 1
                a, b = CELL0 + k * CELL + 0.09, CELL0 + (k + 1) * CELL - 0.09
                m = (a + b) / 2
                d0, d1, hi = m + DOOR - 0.5, m + DOOR + 0.5, y + (2.7 if stock else top)
                gitter(on, a + 0.06, d0 - 0.08, y + 0.06, hi - 0.08, zf, quer=(y + 0.95, y + 1.9))
                gitter(on, d1 + 0.08, b - 0.03, y + 0.06, hi - 0.08, zf, quer=(y + 0.95, y + 1.9))
                gitter(on, d0, d1, y + 2.24, hi - 0.08, zf)
                for x in (d0 - 0.04, d1 + 0.04):
                    kasten(on, 0x3a4a6a, x - 0.04, x + 0.04, y, hi, zf - 0.06, zf + 0.06, 'yY')
                kasten(on, 0x3a4a6a, d0, d1, y + 2.14, y + 2.24, zf - 0.06, zf + 0.06, 'xX')
                kasten(on, DARK, a, d0 - 0.08, y, y + 0.06, zf - 0.05, zf + 0.05, 'xXy')
                kasten(on, DARK, a, b, hi - 0.08, hi, zf - 0.05, zf + 0.05, 'xX')
                kasten(on, STEEL, a + 0.1, d1 + 0.06, y + 2.27, y + 2.33, zf - s * 0.1 - 0.02, zf - s * 0.1 + 0.02)  # Laufschiene der Schiebetür
                # Nummernschild an der Galeriekante bzw. am Sturz
                pl = (lambda u, v, o, m=m, s=s, zf=zf: (m - 0.95 - s * u, v, zf - s * (0.075 + o)))
                yn = y + (2.5 if stock == 0 else 2.92)
                t.patch(WHITE, pl, (-0.24, 0.24, yn - 0.11, yn - 0.11, yn + 0.11, yn + 0.11), 0.004, 1, 1, out=(0, 0, -s))
                t.text(BLACK, pl, str((stock + 1) * 100 + k + 1 + (0 if s < 0 else N)), 0, yn, 0.2, 0.008)
                # Fensterschlitz mit Gitter in der Rückwand, Heizrohr
                yw = y + 1.95
                kasten(on, 'schirm', m - 0.45, m + 0.45, yw, yw + 0.55, s * HZ - 0.02, s * HZ + 0.02, 'xXyY')
                for q in range(6):
                    on(IRON).tube([(m - 0.375 + q * 0.15, yw - 0.03, s * (HZ - 0.05)), (m - 0.375 + q * 0.15, yw + 0.58, s * (HZ - 0.05))], 0.011, seg=5, caps=False)
                kasten(on, CONC3, m - 0.55, m + 0.55, yw - 0.1, yw - 0.04, s * HZ - 0.12, s * HZ + 0.12)
                on(0xb8a890).tube([(a, y + 0.16, s * (HZ - 0.06)), (b, y + 0.16, s * (HZ - 0.06))], 0.022, seg=6, caps=False)
            # Kabelkanal und Rohre über den Zellen
            if stock:
                on(0x6a7078).tube([(-HX, HH - 0.5, s * (FRONT - 0.25)), (HX, HH - 0.5, s * (FRONT - 0.25))], 0.05, seg=7, caps=False)
                on(0xa8462c).tube([(-HX, HH - 0.42, s * (FRONT - 0.42)), (HX, HH - 0.42, s * (FRONT - 0.42))], 0.032, seg=6, caps=False)
    for s, a in ((-1, 'A'), (1, 'B')):  # Blockbuchstaben auf der Westwand unter den Galerien
        pl = lambda u, v, o, s=s: (-HX + 0.01 + o, v, s * 3.9 - u)
        t.text(0xd8dadb, pl, a, 0, 2.15, 1.1, 0.004)
        t.text(0xd8dadb, pl, a, 0, 4.8, 1.3, 0.004)
    return t.skins


def zellentuer():
    """Schiebetür der Zelle, 1,0 x 2,14 m (Ursprung Mitte unten, Blick +z): Rahmen, Stäbe, Durchreiche, Schlosskasten, Laufrollen."""
    t = Teile()
    on = t.on
    for x in (-0.47, 0.47):
        on(T).rbox((0.07, 2.1, 0.06), (x, 1.07, 0), 0.008)
    for y in (0.05, 0.98, 1.16, 2.09):
        on(T).rbox((0.98, 0.07, 0.055), (0, y, 0), 0.008)
    for k in range(7):
        x = -0.36 + k * 0.12
        if 1 < k < 5:
            on(0x565b62).tube([(x, 0.08, 0), (x, 0.96, 0)], 0.015, seg=6, caps=False)
            on(0x565b62).tube([(x, 1.18, 0), (x, 2.07, 0)], 0.015, seg=6, caps=False)
        else:
            on(0x565b62).tube([(x, 0.08, 0), (x, 2.07, 0)], 0.015, seg=6, caps=False)
    on(STEEL).rbox((0.42, 0.02, 0.2), (0, 1.0, 0.1), 0.004)
    on(STEEL).rbox((0.16, 0.34, 0.12), (0.42, 1.4, 0.03), 0.014)
    on(BLACK).rbox((0.025, 0.06, 0.006), (0.42, 1.37, 0.093), 0)
    on(CHROME).tube([(0.34, 1.52, 0.08), (0.34, 1.52, 0.13), (0.34, 1.28, 0.13), (0.34, 1.28, 0.08)], 0.011, seg=6)
    for x in (-0.34, 0.34):
        on(DARK).rbox((0.06, 0.2, 0.03), (x, 2.2, 0.04), 0.004)
        on(CHROME).tube([(x, 2.3, 0.03), (x, 2.3, 0.075)], 0.045, seg=12)
    return t.skins


def schleuse():
    """Schleusentor zwischen Aufnahme und Trakt: Schiebegitter 2,4 x 2,55 m (Ursprung Mitte unten, Blick +z) mit Schild."""
    t = Teile()
    on = t.on
    for x in (-1.16, 1.16):
        on(T).rbox((0.09, 2.5, 0.08), (x, 1.26, 0), 0.01)
    for y in (0.05, 1.15, 2.5):
        on(T).rbox((2.4, 0.09, 0.075), (0, y, 0), 0.01)
    gitter(on, -1.02, 1.02, 0.08, 2.46, 0, 0.128, 0x565b62, 0.017)
    on(YELLOW).rbox((1.1, 0.3, 0.02), (0, 1.7, 0.05), 0.004)
    on(YELLOW).rbox((1.1, 0.3, 0.02), (0, 1.7, -0.05), 0.004)
    for s in (-1, 1):
        t.text(BLACK, lambda u, v, o, s=s: (s * u, v, s * (0.06 + o)), 'ZELLENTRAKT', 0, 1.7, 0.15, 0.003)
    on(STEEL).rbox((0.18, 0.4, 0.14), (1.06, 1.3, 0), 0.015)
    for x in (-0.9, 0.9):
        on(DARK).tube([(x, 0.03, -0.05), (x, 0.03, 0.05)], 0.05, seg=12)
    return t.skins


def tisch():
    """Verschraubter Edelstahltisch mit vier Hockern an Auslegern und eingelegtem Schachbrett."""
    t = Teile()
    on = t.on
    lathe(on(0x5a6068), [(0.3, 0.0), (0.3, 0.02), (0.09, 0.04), (0.08, 0.7), (0.24, 0.72)], seg=14)
    on(0xa9b0b6).rbox((1.15, 0.045, 1.15), (0, 0.75, 0), 0.02)
    on(0x7d848a).rbox((1.17, 0.02, 1.17), (0, 0.735, 0), 0.008)
    for i in range(8):
        for j in range(8):
            a, b = -0.24 + i * 0.06, -0.24 + j * 0.06
            on(0x2c2e31 if (i + j) % 2 else 0xe4e2d8).face([(a, 0.7735, b), (a + 0.06, 0.7735, b), (a + 0.06, 0.7735, b + 0.06), (a, 0.7735, b + 0.06)], (0, 1, 0))
    for i, j, c in ((0, 1, WHITE), (1, 1, WHITE), (3, 3, WHITE), (6, 1, WHITE), (2, 6, 0x33363a), (4, 4, 0x33363a), (7, 6, 0x33363a), (5, 7, 0x33363a)):
        lathe(on(c), [(0.018, 0.774), (0.012, 0.785), (0.01, 0.81), (0.015, 0.82), (0.0, 0.835)], -0.21 + i * 0.06, -0.21 + j * 0.06, seg=7)
    for k in range(4):
        c, s = math.cos(k * TAU / 4), math.sin(k * TAU / 4)
        on(0x5a6068).tube([(c * 0.1, 0.18, s * 0.1), (c * 0.72, 0.18, s * 0.72), (c * 0.86, 0.24, s * 0.86), (c * 0.86, 0.42, s * 0.86)], 0.03, seg=7)
        lathe(on(0xa9b0b6), [(0.0, 0.42), (0.17, 0.42), (0.18, 0.44), (0.17, 0.47), (0.0, 0.475)], c * 0.86, s * 0.86, seg=16)
    for k in range(6):
        a = k * TAU / 6
        lathe(on(CHROME), [(0.018, 0.02), (0.018, 0.035), (0.0, 0.038)], 0.24 * math.cos(a), 0.24 * math.sin(a), seg=6)
    return t.skins


def pult():
    """Wandtisch der Zelle mit Hocker und Bord (Rückseite z = 0): Bücher, Becher, Radio, Zahnputzglas, Familienfoto."""
    t = Teile()
    on = t.on
    on(0x9aa0a6).rbox((0.8, 0.04, 0.45), (0, 0.76, 0.225), 0.01)
    for x in (-0.34, 0.34):
        beam(on(0x5a6068), (x, 0.74, 0.4), (x, 0.42, 0.02), 0.035, 0.035)
    on(0x5a6068).tube([(0.0, 0.1, 0.02), (0.0, 0.24, 0.5), (0.0, 0.44, 0.62)], 0.028, seg=7)
    lathe(on(0x9aa0a6), [(0.0, 0.43), (0.16, 0.43), (0.165, 0.46), (0.0, 0.47)], 0, 0.62, seg=14)
    on(0x9aa0a6).rbox((0.8, 0.03, 0.2), (0, 1.36, 0.1), 0.008)
    x = -0.36
    for w, h, c in ((0.04, 0.2, 0x7a2a24), (0.03, 0.22, 0x2a4a6a), (0.05, 0.18, 0x3a5a3a), (0.035, 0.21, 0xb08a3a), (0.04, 0.19, 0x5a3a5a)):
        on(c).rbox((w, h, 0.15), (x + w / 2, 1.375 + h / 2, 0.1), 0.004)
        on(WHITE).rbox((w - 0.012, h - 0.012, 0.005), (x + w / 2, 1.375 + h / 2, 0.176), 0)
        x += w + 0.004
    on(DARK).rbox((0.26, 0.14, 0.1), (0.2, 1.445, 0.1), 0.012)
    disc(on(0x4a4e55), (0.13, 1.44), 0.045, 0.151)
    on(0xc8c4b0).rbox((0.1, 0.03, 0.004), (0.25, 1.47, 0.152), 0)
    on(CHROME).tube([(0.31, 1.51, 0.1), (0.38, 1.78, 0.1)], 0.003, seg=4)
    lathe(on(0xd8dadb), [(0.0, 0.78), (0.035, 0.78), (0.04, 0.87), (0.034, 0.87), (0.03, 0.79)], 0.26, 0.16, seg=12)
    on(WHITE).rbox((0.2, 0.006, 0.28), (-0.14, 0.783, 0.24), 0)
    on(0x2a4a9a).tube([(-0.2, 0.79, 0.2), (-0.09, 0.792, 0.3)], 0.005, seg=5)
    on(0x5a3a22).rbox((0.16, 0.2, 0.012), (-0.2, 1.72, 0.008), 0)
    on(0x9ac0dc).rbox((0.13, 0.17, 0.004), (-0.2, 1.72, 0.016), 0)
    for dx, c in ((-0.025, 0xc8743c), (0.025, 0x3a6a9a)):
        on(c).rbox((0.04, 0.07, 0.003), (-0.2 + dx, 1.68, 0.02), 0)
        disc(on(0xe0b48c), (-0.2 + dx, 1.735), 0.018, 0.0215, seg=10)
    return t.skins


def fotowand():
    """Messwand für das Erkennungsfoto, 2,2 x 2,35 m (Rückseite z = 0): Höhenlinien 120 bis 210 cm, Fußmarken, zwei Leuchten."""
    t = Teile()
    on = t.on
    on(0x33373c).rbox((2.26, 2.36, 0.05), (0, 1.2, 0.025), 0.008)
    on(0xdad9d2).rbox((2.16, 2.26, 0.012), (0, 1.2, 0.055), 0)
    pl = lambda u, v, o: (u, v, 0.062 + o)
    for k in range(19):
        y = 1.2 + k * 0.05
        if y > 2.25:
            break
        big = k % 2 == 0
        on(BLACK if big else 0x8a8d90).rbox((2.1 if big else 0.9, 0.012 if big else 0.006, 0.002), (0, y, 0.0625), 0)
        if big:
            for x in (-0.93, 0.93):
                on(0xdad9d2).rbox((0.24, 0.06, 0.002), (x, y, 0.0635), 0)
                t.text(BLACK, pl, str(round(y * 100)), x, y, 0.085, 0.004)
    for x in (-0.85, 0.85):
        on(DARK).rbox((0.5, 0.06, 0.12), (x, 2.42, 0.12), 0.01)
        on('licht').rbox((0.44, 0.01, 0.08), (x, 2.386, 0.13), 0)
    for s in (-1, 1):  # Fußmarken am Boden
        on(YELLOW).face([(s * 0.13 + 0.055 * math.cos(k / 12 * TAU), 0.004, 0.55 + 0.14 * math.sin(k / 12 * TAU)) for k in range(12)], (0, 1, 0))
    return t.skins


def kamera():
    """Kamera der Erkennungsstelle auf Stativ mit Blitzschirm (Blick +z)."""
    t = Teile()
    on = t.on
    for k in range(3):
        a = k * TAU / 3 + 0.5
        on(DARK).tube([(0, 1.05, 0), (0.42 * math.cos(a), 0.02, 0.42 * math.sin(a))], 0.016, seg=6)
    on(DARK).tube([(0, 0.9, 0), (0, 1.38, 0)], 0.02, seg=8)
    on(BLACK).rbox((0.17, 0.13, 0.1), (0, 1.46, 0), 0.018)
    on(DARK).rbox((0.07, 0.04, 0.06), (0, 1.545, 0.01), 0.01)
    for z0, z1, r in ((0.05, 0.1, 0.05), (0.1, 0.17, 0.045)):
        on(BLACK).tube([(0, 1.45, z0), (0, 1.45, z1)], r, seg=16)
    disc(on(0x3a5a8a), (0, 1.45), 0.036, 0.171, seg=14)
    on(DARK).tube([(0.0, 1.3, 0), (0.34, 1.62, 0)], 0.012, seg=6)
    ring = [(math.cos(k / 8 * TAU), math.sin(k / 8 * TAU)) for k in range(9)]
    on(WHITE).grid([[(0.36 + c * r, 1.72 + s * r, z) for c, s in ring] for r, z in ((0.02, -0.06), (0.2, 0.0), (0.32, 0.12))], (0, 0, 1))
    on(0x3a3d42).grid([[(0.36 + c * r, 1.72 + s * r, z - 0.008) for c, s in ring] for r, z in ((0.02, -0.06), (0.2, 0.0), (0.32, 0.12))], (0, 0, -1))
    on('licht').tube([(0.36, 1.72, -0.04), (0.36, 1.72, 0.03)], 0.035, seg=10)
    return t.skins


def kleidung():
    """Regal der Kleiderkammer, 1,8 x 2,0 m (Rückseite z = 0): Stapel orangefarbener Anstaltskleidung, Schuhe, Effektenkisten."""
    t = Teile()
    on = t.on
    for x in (-0.9, 0.0, 0.9):
        on(0x5a6470).rbox((0.04, 2.0, 0.42), (x, 1.0, 0.21), 0.004)
    for y in (0.12, 0.6, 1.08, 1.56, 1.98):
        on(0x6a7480).rbox((1.84, 0.03, 0.44), (0, y, 0.22), 0.004)
    for r, y in enumerate((0.135, 0.615, 1.095, 1.575)):
        for k in range(4):
            x = -0.68 + k * 0.45
            if r == 0:
                on(0x8a7a5a).rbox((0.36, 0.26, 0.34), (x, y + 0.13, 0.22), 0.012)
                on(WHITE).rbox((0.16, 0.08, 0.004), (x, y + 0.15, 0.392), 0)
            elif r == 3:
                for q in (-0.07, 0.07):
                    on(0x2a2c30).rbox((0.1, 0.09, 0.28), (x + q, y + 0.045, 0.22), 0.03)
            else:
                n = 4 + (k * 2 + r) % 3
                for q in range(n):
                    on((ORANGE, 0xdc5c18, 0xf07428)[(q + k) % 3] if r == 1 else (0xd8dadb, 0xc4c8cc)[q % 2]).rbox((0.34, 0.048, 0.3), (x + 0.008 * ((q * 7) % 3 - 1), y + 0.026 + q * 0.05, 0.22), 0.016)
    return t.skins


def telefone():
    """Drei Besuchertelefone an der Wand (Rückseite z = 0), 2,4 m breit, mit Trennscheiben."""
    t = Teile()
    on = t.on
    on(0x5a6470).rbox((2.4, 0.9, 0.04), (0, 1.35, 0.02), 0.006)
    for x in (-1.18, -0.4, 0.4, 1.18):
        on(0x9aa0a6).rbox((0.03, 0.9, 0.4), (x, 1.35, 0.22), 0.006)
    for k in range(3):
        x = -0.79 + k * 0.79
        on(BLACK).rbox((0.24, 0.4, 0.09), (x, 1.4, 0.085), 0.016)
        on(0x9aa0a6).rbox((0.13, 0.16, 0.006), (x + 0.03, 1.35, 0.132), 0)
        for i in range(12):
            on(WHITE).rbox((0.026, 0.024, 0.006), (x - 0.012 + (i % 3) * 0.042, 1.405 - (i // 3) * 0.037, 0.137), 0)
        on(0x23262a).rbox((0.05, 0.22, 0.05), (x - 0.085, 1.43, 0.15), 0.018)
        on(CHROME).tube([(x - 0.085, 1.31, 0.15), (x - 0.1, 1.05, 0.17), (x - 0.04, 0.98, 0.13), (x, 1.2, 0.1)], 0.008, seg=5)
        on(0x9aa0a6).rbox((0.6, 0.03, 0.26), (x, 0.92, 0.15), 0.006)
    return t.skins


def tafel():
    """Namenstafel für das Erkennungsfoto, 0,42 x 0,28 m (Ursprung Mitte, Schrift nach +z)."""
    t = Teile()
    on = t.on
    on(BLACK).rbox((0.42, 0.28, 0.015), (0, 0, 0), 0.004)
    on(0xb0a890).rbox((0.44, 0.02, 0.022), (0, 0.14, 0), 0.003)
    on(0xb0a890).rbox((0.44, 0.02, 0.022), (0, -0.14, 0), 0.003)
    pl = lambda u, v, o: (u, v, 0.008 + o)
    t.text(WHITE, pl, 'POLIZEI NEUSTADT', 0, 0.09, 0.04, 0.002)
    t.text(WHITE, pl, '41 0815', 0, 0.01, 0.085, 0.002)
    t.text(WHITE, pl, 'HAFTANSTALT', 0, -0.08, 0.045, 0.002)
    return t.skins


def handschellen():
    """Handschellen: zwei Bügel im Abstand von 0,16 m (längs x), Kette; Ursprung in der Mitte."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        x = s * 0.075
        for z in (-0.012, 0.012):
            on(CHROME).tube([(x + 0.047 * math.cos(k / 14 * TAU), 0.047 * math.sin(k / 14 * TAU), z) for k in range(15)], 0.0075, seg=5, caps=False)
        on(0xa8aeb4).rbox((0.03, 0.05, 0.034), (x - s * 0.047, 0, 0), 0.006)
    for k in range(3):
        on(CHROME).tube([(-0.012 + k * 0.012 + 0.009 * math.cos(q / 8 * TAU), 0.009 * math.sin(q / 8 * TAU) * (k % 2), 0.009 * math.sin(q / 8 * TAU) * ((k + 1) % 2)) for q in range(9)], 0.003, seg=4, caps=False)
    return t.skins


def kiste():
    """Effektenkiste mit Geldbörse, Schlüsselbund, Uhr und Handy (0,42 x 0,3 m, Fuß bei y = 0)."""
    t = Teile()
    on = t.on
    on(0x6a7480).rbox((0.42, 0.02, 0.3), (0, 0.01, 0), 0.006)
    for s in (-1, 1):
        on(0x6a7480).rbox((0.42, 0.1, 0.015), (0, 0.06, s * 0.143), 0.004)
        on(0x6a7480).rbox((0.015, 0.1, 0.3), (s * 0.203, 0.06, 0), 0.004)
    on(0x5a3a22).rbox((0.11, 0.022, 0.09), (-0.11, 0.035, 0.05), 0.008)
    on(BLACK).rbox((0.07, 0.012, 0.14), (0.02, 0.03, 0.0), 0.006)
    on(0x3f78ac).rbox((0.06, 0.002, 0.12), (0.02, 0.037, 0.0), 0)
    on(CHROME).tube([(0.12 + 0.022 * math.cos(k / 10 * TAU), 0.028, 0.06 + 0.022 * math.sin(k / 10 * TAU)) for k in range(11)], 0.003, seg=4, caps=False)
    for a in (0.3, 1.2, 2.0):
        on(0xc9a227 if a > 1 else CHROME).rbox((0.014, 0.004, 0.06), (0.12 + 0.05 * math.cos(a), 0.026, 0.06 - 0.05 * math.sin(a)), 0)
    on(0xc9a227).tube([(-0.1 + 0.03 * math.cos(k / 10 * TAU), 0.03, -0.07 + 0.03 * math.sin(k / 10 * TAU)) for k in range(11)], 0.007, seg=5, caps=False)
    return t.skins


def saege():
    """Kleine Eisensäge für den Ausbruch; Griff am Ursprung, Blatt längs -y (Hand-Lage)."""
    t = Teile()
    on = t.on
    on(RED).rbox((0.03, 0.12, 0.028), (0, 0, 0), 0.012)
    on(0x5a6068).tube([(0, -0.05, 0), (0, -0.09, 0.05), (0, -0.33, 0.05), (0, -0.35, 0.0)], 0.007, seg=6)
    on(CHROME).rbox((0.002, 0.27, 0.014), (0, -0.21, -0.002), 0)
    return t.skins


def tor():
    """Schiebetor der Einfahrt, 5,4 x 3,3 m (Ursprung Mitte unten, Blick +z): Kastenrahmen, Füllstäbe, Warnstreifen, Rollen, Zackenleiste."""
    t = Teile()
    on = t.on
    for y, h in ((0.22, 0.18), (1.55, 0.1), (3.05, 0.14)):
        on(0x3a4048).rbox((5.4, h, 0.12), (0, y, 0), 0.014)
    for x in (-2.64, -0.88, 0.88, 2.64):
        on(0x3a4048).rbox((0.12, 2.95, 0.12), (x, 1.62, 0), 0.014)
    for i in range(3):
        a = -2.58 + i * 1.76
        gitter(on, a + 0.13, a + 1.5, 0.3, 2.98, 0, 0.137, 0x565c64, 0.02)
        beam(on(0x3a4048), (a, 0.3, -0.03), (a + 1.64, 1.5, -0.03), 0.04, 0.06, up=(0, 0, 1))
    for k in range(18):
        x = -2.55 + k * 0.3
        c = RED if k % 2 else WHITE
        for z, n in ((0.064, 1), (-0.064, -1)):
            on(c).face([(x, 0.15, z), (x + 0.2, 0.15, z), (x + 0.3, 0.29, z), (x + 0.1, 0.29, z)], (0, 0, n))
    for k in range(26):
        x = -2.55 + k * 0.204
        on(0x565c64).face([(x - 0.04, 3.12, 0), (x + 0.04, 3.12, 0), (x, 3.36, 0)], (0, 0, 1))
        on(0x565c64).face([(x - 0.04, 3.12, -0.004), (x + 0.04, 3.12, -0.004), (x, 3.36, -0.004)], (0, 0, -1))
    for x in (-1.9, 1.9):
        on(BLACK).tube([(x, 0.08, -0.05), (x, 0.08, 0.05)], 0.08, seg=14)
    on(YELLOW).rbox((0.9, 0.5, 0.02), (-0.0, 2.2, 0.03), 0.006)
    t.text(BLACK, lambda u, v, o: (u, v, 0.041 + o), 'ZUTRITT', 0, 2.31, 0.15, 0.002)
    t.text(BLACK, lambda u, v, o: (u, v, 0.041 + o), 'VERBOTEN', 0, 2.1, 0.13, 0.002)
    return t.skins


INNEN = {
    'Zellentrakt': trakt, 'Zellentuer': zellentuer, 'Schleusentor': schleuse, 'Hafttisch': tisch, 'Zellenpult': pult, 'Fotowand': fotowand, 'Fotostativ': kamera, 'Kleiderkammer': kleidung,
    'Besuchertelefon': telefone, 'Namenstafel': tafel, 'Handschellen': handschellen, 'Effektenkiste': kiste, 'Eisensaege': saege, 'Gefaengnistor': tor,
}


# ---------------------------------------------------------------- Außenanlage (für sonderbau.py)

HALF, WH, GAP = 21.0, 5.2, 5.0


def drahtrolle(w, u0, u1, y, o=0.0, r=0.3):
    """Rolle aus Klingendraht entlang einer Wand samt Auslegern."""
    n = max(4, int((u1 - u0) / 0.55))
    w.on(0xa8adb3).tube([w.P(u0 + (u1 - u0) * q / (n * 5), y + r + r * math.sin(q * TAU / 5), o + r * math.cos(q * TAU / 5)) for q in range(n * 5 + 1)], 0.012, seg=3, caps=False)
    for q in range(n * 2):
        u, a = u0 + (u1 - u0) * (q + 0.3) / (n * 2), q * 1.9
        p = (y + r + r * math.sin(a), o + r * math.cos(a))
        w.on(0xc4c9ce).face([w.P(u - 0.05, p[0], p[1]), w.P(u, p[0] + 0.035, p[1]), w.P(u + 0.05, p[0], p[1]), w.P(u, p[0] - 0.035, p[1])], w.V(0, 0, 1))


def mauer():
    """Ringmauer 42 x 42 m aus Betonfertigteilen mit Krone, Klingendraht, Strebepfeilern, Innenleuchten und Torbau im Süden (+z)."""
    b = Bau()
    on = b.on
    bet, hell, dunkel = lit('stein', 0x92969a), lit('stein', 0x7e8288), lit('stein', 0x686c72)
    aussen, innen = HALF + 0.56, HALF - 0.56
    ecken = lambda h: [(-h, h), (h, h), (h, -h), (-h, -h)]
    for sicht, h in ((1, aussen), (-1, innen)):
        k = ecken(h)
        for i in range(4):
            a, c = k[i], k[(i + 1) % 4]
            w = Wand(on, a, c) if sicht > 0 else Wand(on, c, a)
            stuecke = [(0, w.L)] if i else [(0, w.L / 2 - GAP / 2), (w.L / 2 + GAP / 2, w.L)]
            for u0, u1 in stuecke:
                w.q(bet, u0, u1, 0, WH)
                w.prof(dunkel, [(0, 0.62), (0.1, 0.55), (0.1, 0)], u0, u1)
                w.prof(dunkel, [(0.0, WH + 0.34), (0.2, WH + 0.3), (0.2, WH + 0.06), (0, WH)], u0, u1)
                n = max(1, round((u1 - u0) / 3.0))
                for q in range(n + 1):  # Fugen der Fertigteile
                    u = u0 + (u1 - u0) * q / n
                    if 0.3 < u - u0 and u1 - u > 0.3:
                        w.bar(0x5c6066, u - 0.02, u + 0.02, 0.6, WH, 0, 0.012, ends=False, top=False, bottom=False)
                    if sicht > 0 and q < n:
                        m = u + (u1 - u0) / n / 2
                        for y in (1.7, 3.6):
                            for e in (-0.9, 0.9):
                                w.bar(0x74787e, m + e - 0.04, m + e + 0.04, y - 0.04, y + 0.04, 0, 0.012)
                if sicht > 0:
                    for q in range(1, n):  # Strebepfeiler
                        u = u0 + (u1 - u0) * q / n
                        if q % 2 == 0:
                            w.bar(hell, u - 0.42, u + 0.42, 0, 4.4, 0, 0.34, top=False, bottom=False)
                            w.prof(hell, [(0, 5.0), (0.34, 4.4)], u - 0.42, u + 0.42)
                    drahtrolle(w, u0 + 0.4, u1 - 0.4, WH + 0.36, -0.55)
                    drahtrolle(w, u0 + 0.4, u1 - 0.4, WH + 0.86, -0.9, 0.24)
                    for q in range(n * 2 + 1):  # Ausleger
                        u = u0 + (u1 - u0) * q / (n * 2)
                        w.on(IRON).tube([w.P(u, WH + 0.3, -0.55), w.P(u, WH + 1.0, -0.55), w.P(u, WH + 1.45, -1.0)], 0.03, seg=4)
                    for y, o in ((WH + 1.0, -0.55), (WH + 1.22, -0.78), (WH + 1.44, -1.0)):
                        w.on(0x9aa0a6).tube([w.P(u0, y, o), w.P(u1, y, o)], 0.009, seg=3, caps=False)
                else:
                    for q in range(3):  # Peitschenleuchten an der Innenseite
                        u = u0 + (u1 - u0) * (q + 0.5) / 3
                        w.on(IRON).tube([w.P(u, 3.6, 0.0), w.P(u, 4.5, 0.14), w.P(u, 4.75, 0.7)], 0.035, seg=6)
                        w.bar(DARK, u - 0.28, u + 0.28, 4.66, 4.78, 0.55, 1.0, back=True)
                        w.bar(L, u - 0.24, u + 0.24, 4.64, 4.66, 0.6, 0.96, back=True)
            on(dunkel)
        # Mauerkrone oben schließen
    for i in range(4):
        a, c = ecken(aussen + 0.2)[i], ecken(aussen + 0.2)[(i + 1) % 4]
        a2, c2 = ecken(innen - 0.2)[i], ecken(innen - 0.2)[(i + 1) % 4]
        s = on(dunkel)
        if i:
            s.face([(a[0], WH + 0.32, a[1]), (c[0], WH + 0.32, c[1]), (c2[0], WH + 0.32, c2[1]), (a2[0], WH + 0.32, a2[1])], (0, 1, 0))
        else:
            g = GAP / 2
            s.face([(a[0], WH + 0.32, a[1]), (-g, WH + 0.32, a[1]), (-g, WH + 0.32, a2[1]), (a2[0], WH + 0.32, a2[1])], (0, 1, 0))
            s.face([(g, WH + 0.32, a[1]), (c[0], WH + 0.32, c[1]), (c2[0], WH + 0.32, c2[1]), (g, WH + 0.32, a2[1])], (0, 1, 0))
    # Torbau: zwei Pfeiler mit Laibung, Sturz für die Schrift, Rollenkasten, Ampel, Kamera, Gegensprechanlage
    for s in (-1, 1):
        x0, x1 = sorted((s * GAP / 2, s * (GAP / 2 + 1.3)))
        kasten(on, hell, x0, x1, 0, 6.2, HALF - 0.95, HALF + 0.95, 'yY')
        kasten(on, dunkel, x0 - 0.08, x1 + 0.08, 6.2, 6.45, HALF - 1.05, HALF + 1.05, 'y')
        kasten(on, dunkel, x0 - 0.06, x1 + 0.06, 0, 0.6, HALF - 1.0, HALF + 1.0, 'y')
        for k in range(8):  # Warnstreifen an der Laibung
            y = 0.62 + k * 0.24
            on(YELLOW if k % 2 else BLACK).face([(s * (GAP / 2 - 0.004), y, HALF - 0.4), (s * (GAP / 2 - 0.004), y, HALF + 0.4), (s * (GAP / 2 - 0.004), y + 0.24, HALF + 0.4), (s * (GAP / 2 - 0.004), y + 0.24, HALF - 0.4)], (-s, 0, 0))
        kasten(on, L, s * (GAP / 2 + 0.65) - 0.2, s * (GAP / 2 + 0.65) + 0.2, 3.5, 3.72, HALF + 0.95, HALF + 1.04)
        kasten(on, IRON, s * (GAP / 2 + 0.65) - 0.26, s * (GAP / 2 + 0.65) + 0.26, 3.72, 3.8, HALF + 0.95, HALF + 1.12)
    kasten(on, dunkel, -GAP / 2 - 1.5, GAP / 2 + 1.5, 4.3, 6.0, HALF - 0.74, HALF + 0.74, '')
    kasten(on, hell, -GAP / 2 - 1.6, GAP / 2 + 1.6, 6.0, 6.2, HALF - 0.85, HALF + 0.85, '')
    kasten(on, IRON, 3.1, 3.4, 1.15, 1.6, HALF + 0.95, HALF + 1.02, 'z')
    kasten(on, 0x9aa0a6, 3.16, 3.34, 1.35, 1.55, HALF + 1.02, HALF + 1.03, 'z')
    on(0xd8dadb).tube([(-3.1, 4.5, HALF + 0.96), (-3.1, 4.5, HALF + 1.3), (-3.05, 4.42, HALF + 1.75)], 0.05, seg=8)
    kasten(on, BLACK, 2.72, 2.98, 2.5, 3.1, HALF + 0.95, HALF + 1.08, 'z')
    kasten(on, 'licht#ff5a40', 2.78, 2.92, 2.86, 3.0, HALF + 1.08, HALF + 1.09, 'z')
    kasten(on, 0x1f3a26, 2.78, 2.92, 2.6, 2.74, HALF + 1.08, HALF + 1.09, 'z')
    kasten(on, 0x555a60, -GAP / 2, 9.0, 0, 0.05, HALF - 1.42, HALF - 1.3, 'y')  # Laufschiene
    for x in (3.3, 8.6):
        kasten(on, 0x3a4048, x - 0.06, x + 0.06, 0, 3.6, HALF - 1.62, HALF - 1.5, 'y')
    return b.t.skins


def fluegel():
    """Seitenflügel (Küche, Werkstatt) 6,4 x 12 x 6 m, Hofseite +x: Fensterbänder, Rolltor, Lüftungsrohre auf dem Dach."""
    b = Bau()
    W, D, H = 6.4, 12.0, 6.0
    bet, hell = lit('stein', 0xa4a7ac), lit('stein', 0x84878c)
    for i, v in enumerate(b.haus(W, D)):
        if i == 1:
            loch = [Loch(2.0 + k * 2.65, 3.6, 1.9, 1.1, cols=3, rahmen=DARK) for k in range(4)] + [Loch(3.2, 0.05, 2.6, 2.6, 'tor', rahmen=0x5a6470), Loch(7.4, 0.05, 1.0, 2.15, 'tuer', rahmen=DARK, tuer=0x3f474f)]
        elif i == 3:
            loch = [Loch(2.0 + k * 2.65, 3.8, 1.6, 0.8, cols=3, rahmen=DARK) for k in range(4)]
        else:
            loch = [Loch(u, 3.7, 1.1, 1.0, cols=2, rahmen=DARK) for u in (1.7, 4.7)]
        v.flaeche(bet, 0, H, loch, t=0.25, laibung=hell)
        for h in loch:
            if h.art != 'fenster':
                continue
            v.prof(hell, [(0, h.y0), (0.12, h.y0 - 0.03), (0.12, h.y0 - 0.12), (0, h.y0 - 0.14)], h.u0 - 0.12, h.u1 + 0.12)
            for q in range(1, int(h.w / 0.22)):
                x = h.u0 + q * 0.22
                v.bar(0x80848a, x - 0.014, x + 0.014, h.y0, h.y1, -0.1, -0.07, top=False, bottom=False)
        n = 4 if i in (1, 3) else 2
        for q in range(n + 1):
            u = 0.25 + (v.L - 0.5) * q / n
            v.bar(hell, u - 0.2, u + 0.2, 2.9, H - 0.3, 0, 0.12, top=False, bottom=False)
    b.rund(hell, W, D, [(0, 2.95), (0.16, 2.9), (0.16, 2.72), (0, 2.68)])
    b.rund(0x44484e, W, D, [(0.3, H + 0.45), (0.3, H + 0.05), (0.12, H - 0.15), (0, H - 0.17)])
    b.flachdach(W, D, H + 0.43, 0.05, kante=0x44484e, t=0.3)
    for z in (-3.4, 0.4):
        kasten(b.on, 0x9aa0a6, -1.1, 1.1, H + 0.38, H + 1.25, z - 0.8, z + 0.8, 'y')
        for q in range(5):
            kasten(b.on, 0x5a6068, -0.9, 0.9, H + 0.5 + q * 0.14, H + 0.56 + q * 0.14, z + 0.8, z + 0.83, 'z')
        lathe(b.on(0x4a4e55), [(0.5, H + 1.25), (0.5, H + 1.36), (0.42, H + 1.4), (0.0, H + 1.34)], 0, z, seg=16)
    b.on(0xa9b0b5).tube([(1.8, H + 0.3, 3.6), (1.8, H + 1.5, 3.6), (0.2, H + 1.5, 3.6), (0.2, H + 0.3, 3.6)], 0.22, seg=10)
    return b.t.skins


def portal():
    """Portal des Zellenblocks, 4,8 m breit (Ursprung in der Fassade am Boden, Blick +z): Pfeiler, Sturz, Stahltür, Vergitterung, Stufen."""
    b = Bau()
    on = b.on
    dunkel, hell = lit('stein', 0x6d7177), lit('stein', 0x8f9398)
    for s in (-1, 1):
        kasten(on, dunkel, s * 2.0 - 0.42, s * 2.0 + 0.42, 0, 3.7, 0, 0.62, 'yz')
        kasten(on, hell, s * 2.0 - 0.5, s * 2.0 + 0.5, 0, 0.5, 0, 0.72, 'yz')
        kasten(on, hell, s * 2.0 - 0.5, s * 2.0 + 0.5, 3.45, 3.7, 0, 0.72, 'yz')
        kasten(on, L, s * 2.0 - 0.11, s * 2.0 + 0.11, 2.35, 2.75, 0.62, 0.76, 'z')
        kasten(on, IRON, s * 2.0 - 0.15, s * 2.0 + 0.15, 2.75, 2.82, 0.62, 0.8, 'z')
        kasten(on, 0x3a4550, s * 0.68 - 0.66, s * 0.68 + 0.66, 0.24, 2.9, 0.1, 0.18, 'yz')
        for y in (0.5, 1.45, 2.55):
            kasten(on, 0x2a333c, s * 0.68 - 0.6, s * 0.68 + 0.6, y - 0.05, y + 0.05, 0.18, 0.22, 'z')
        kasten(on, 'glas', s * 0.68 - 0.24, s * 0.68 + 0.24, 1.72, 2.3, 0.18, 0.19, 'z')
        for q in range(4):
            x = s * 0.68 - 0.18 + q * 0.12
            on(0x80848a).tube([(x, 1.7, 0.21), (x, 2.32, 0.21)], 0.011, seg=5, caps=False)
        on(0x9aa0a6).tube([(s * 0.12, 1.0, 0.18), (s * 0.12, 1.0, 0.27), (s * 0.12, 1.5, 0.27), (s * 0.12, 1.5, 0.18)], 0.016, seg=6)
        for q in range(5):
            for y in (0.35, 2.75):
                lathe(on(0x9aa0a6), [(0.022, 0.0), (0.0, 0.0)], s * 0.68 - 0.5 + q * 0.25, 0.185, seg=6, y0=y)
    kasten(on, dunkel, -2.5, 2.5, 3.7, 4.35, 0, 0.8, 'z')
    kasten(on, YELLOW, -2.5, 2.5, 3.62, 3.7, 0, 0.86, 'z')
    kasten(on, hell, -2.6, 2.6, 4.35, 4.5, 0, 0.92, 'z')
    kasten(on, IRON, -1.5, 1.5, 2.9, 3.62, 0.02, 0.1, 'yYz')
    gitter(on, -1.42, 1.42, 2.95, 3.6, 0.14, 0.14, 0x80848a, 0.012)
    for k in range(3):
        kasten(on, hell, -1.9 - k * 0.12, 1.9 + k * 0.12, 0, 0.24 - k * 0.08, 0, 0.95 + k * 0.38, 'yz')
    kasten(on, 0xd8dadb, 2.75, 2.95, 3.1, 3.2, 0.0, 0.3)
    on(0xd8dadb).tube([(2.85, 3.15, 0.25), (2.7, 3.0, 0.75)], 0.055, seg=8)
    return b.t.skins


def hof():
    """Ausstattung des Hofs (Ursprung Blockmitte, y = Gehweg): Beläge, Basketballfeld mit Käfig, Hantelecke, Sitztische, Reck, Container, Rampe."""
    b = Bau()
    on = b.on
    def flach(mat, x0, x1, z0, z1, y):
        on(mat).face([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], (0, 1, 0))
    flach(0x515459, -19.6, 19.6, 5.4, 20.2, 0.03)
    flach(0x515459, -19.6, 19.6, -20.2, -10.4, 0.03)
    for i in range(6):
        for j in range(2):
            flach((0xb0ada4, 0xa8a59c, 0xb6b3aa)[(i + j * 2) % 3], -2.4 + j * 2.42, -0.02 + j * 2.42, 5.2 + i * 2.5, 7.66 + i * 2.5, 0.045)
    for s in (-1, 1):
        flach(YELLOW, s * 2.62 - 0.05, s * 2.62 + 0.05, 5.2, 20.2, 0.05)
        flach(YELLOW, s * 18.8 - 0.09, s * 18.8 + 0.09, 5.6, 19.0, 0.045)
    # Basketballfeld
    cx, cz, cw, cl = 12.0, 13.2, 12.0, 13.0
    flach(0x3f6a8a, cx - cw / 2, cx + cw / 2, cz - cl / 2, cz + cl / 2, 0.05)
    weiss = 0xe8e8e2
    def linie(x0, x1, z0, z1):
        flach(weiss, x0, x1, z0, z1, 0.058)
    x0, x1, z0, z1 = cx - cw / 2 + 0.3, cx + cw / 2 - 0.3, cz - cl / 2 + 0.3, cz + cl / 2 - 0.3
    linie(x0, x1, z0, z0 + 0.07); linie(x0, x1, z1 - 0.07, z1); linie(x0, x0 + 0.07, z0, z1); linie(x1 - 0.07, x1, z0, z1); linie(x0, x1, cz - 0.035, cz + 0.035)
    def bogen(zc, r, a0, a1, n=24):
        for k in range(n):
            a, c = a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n
            on(weiss).face([(cx + (r + o) * math.cos(q), 0.058, zc + (r + o) * math.sin(q)) for q, o in ((a, 0), (c, 0), (c, 0.07), (a, 0.07))], (0, 1, 0))
    bogen(cz, 1.6, 0, TAU)
    for s in (-1, 1):
        zk = cz + s * (cl / 2 - 0.9)
        flach(0x8a4a34, cx - 1.6, cx + 1.6, min(zk + s * 0.5, zk - s * 3.6), max(zk + s * 0.5, zk - s * 3.6), 0.054)
        bogen(zk - s * 3.6, 1.5, 0 if s < 0 else math.pi, math.pi if s < 0 else TAU, 14)
        for e in (-1, 1):
            linie(cx + e * 1.6 - 0.035, cx + e * 1.6 + 0.035, min(zk + s * 0.5, zk - s * 3.6), max(zk + s * 0.5, zk - s * 3.6))
        # Korbanlage: gebogener Mast, Brett, Ring, Kettennetz
        on(0x3a4048).tube([(cx, 0, zk + s * 1.0), (cx, 2.7, zk + s * 1.0), (cx, 3.15, zk + s * 0.75), (cx, 3.2, zk + s * 0.1)], 0.075, seg=8)
        kasten(on, 0xe4e6e4, cx - 0.9, cx + 0.9, 2.75, 3.85, zk - 0.03, zk + 0.03)
        for a0, a1, y0, y1 in ((-0.3, 0.3, 2.98, 3.02), (-0.3, 0.3, 3.4, 3.44), (-0.3, -0.26, 3.0, 3.42), (0.26, 0.3, 3.0, 3.42), (-0.88, 0.88, 2.76, 2.82), (-0.88, 0.88, 3.79, 3.84), (-0.88, -0.83, 2.8, 3.8), (0.83, 0.88, 2.8, 3.8)):
            kasten(on, RED, cx + a0, cx + a1, y0, y1, zk - s * 0.036 - 0.004, zk - s * 0.036 + 0.004)
        ring = [(cx + 0.23 * math.cos(k / 16 * TAU), 3.05, zk - s * 0.32 + 0.23 * math.sin(k / 16 * TAU)) for k in range(17)]
        on(ORANGE).tube(ring, 0.016, seg=5, caps=False)
        for k in range(10):
            a, c = k / 10 * TAU, (k + 1) / 10 * TAU
            p = lambda q, r, y: (cx + r * math.cos(q), y, zk - s * 0.32 + r * math.sin(q))
            on(0xb8bcc0).tube([p(a, 0.22, 3.04), p(c, 0.17, 2.84), p(a, 0.13, 2.64)], 0.006, seg=3, caps=False)
    # Käfig aus Maschendraht (Tor zur Wegseite)
    fx0, fx1, fz0, fz1 = cx - cw / 2 - 0.6, cx + cw / 2 + 0.6, cz - cl / 2 - 0.6, cz + cl / 2 + 0.6
    def zaun(a, c, luecke=False):
        d = math.hypot(c[0] - a[0], c[1] - a[1])
        w = Wand(on, a, c)
        n = round(d / 2.4)
        teile = [(0, d)] if not luecke else [(0, d / 2 - 1.6), (d / 2 + 1.6, d)]
        for u0, u1 in teile:
            m = max(1, round((u1 - u0) / 2.4))
            for k in range(m + 1):
                u = u0 + (u1 - u0) * k / m
                w.on(0x4a4f55).tube([w.P(u, 0, 0), w.P(u, 3.6, 0), w.P(u, 3.95, 0.3)], 0.035, seg=6)
            for y in (0.1, 1.8, 3.55):
                w.on(0x5a6068).tube([w.P(u0, y, 0), w.P(u1, y, 0)], 0.02, seg=5, caps=False)
            k = int((u1 - u0 + 3.4) / 0.34)
            for q in range(k):  # Rautengeflecht
                for e in (1, -1):
                    p0 = u0 - 3.4 + q * 0.34 if e > 0 else u0 + q * 0.34
                    uA, yA, uB, yB = p0, 0.1, p0 + e * 3.45, 3.55
                    lo, hi = max(u0, min(uA, uB)), min(u1, max(uA, uB))
                    if hi - lo < 0.02:
                        continue
                    f = lambda u: yA + (u - uA) / (uB - uA) * (yB - yA)
                    w.on(0x9aa0a6).tube([w.P(lo, f(lo), 0), w.P(hi, f(hi), 0)], 0.0055, seg=3, caps=False)
            drahtrolle(w, u0, u1, 3.75, 0.1, 0.2)
        return n
    zaun((fx0, fz1), (fx1, fz1)); zaun((fx1, fz1), (fx1, fz0)); zaun((fx1, fz0), (fx0, fz0)); zaun((fx0, fz0), (fx0, fz1), True)
    # Hantelecke unter einem Wellblechdach
    gx, gz = -14.4, 15.6
    flach(0x3a3d40, gx - 3.0, gx + 3.0, gz - 2.4, gz + 2.4, 0.045)
    for sx in (-1, 1):
        for sz in (-1, 1):
            kasten(on, IRON, gx + sx * 2.9 - 0.06, gx + sx * 2.9 + 0.06, 0, 2.7 + 0.25 * (sz > 0), gz + sz * 2.3 - 0.06, gz + sz * 2.3 + 0.06, 'yY')
    for k in range(20):
        a = -3.15 + k * 0.315
        on('blech#7c8a94').face([(gx + a, 2.7, gz - 2.6), (gx + a + 0.16, 2.76, gz - 2.6), (gx + a + 0.16, 3.04, gz + 2.6), (gx + a, 2.98, gz + 2.6)], (-0.3, 1, 0))
        on('blech#7c8a94').face([(gx + a + 0.16, 2.76, gz - 2.6), (gx + a + 0.315, 2.7, gz - 2.6), (gx + a + 0.315, 2.98, gz + 2.6), (gx + a + 0.16, 3.04, gz + 2.6)], (0.3, 1, 0))
    on(0x5c666e).face([(gx - 3.15, 2.69, gz - 2.6), (gx + 3.15, 2.69, gz - 2.6), (gx + 3.15, 2.97, gz + 2.6), (gx - 3.15, 2.97, gz + 2.6)], (0, -1, 0))
    for k, x in enumerate((gx - 1.4, gx + 1.4)):  # Drückbänke mit Hantelstangen
        kasten(on, 0x23272d, x - 0.15, x + 0.15, 0.42, 0.5, gz - 0.6, gz + 0.6)
        for z in (gz - 0.45, gz + 0.45):
            kasten(on, IRON, x - 0.03, x + 0.03, 0, 0.42, z - 0.03, z + 0.03, 'yY')
            kasten(on, IRON, x - 0.28, x + 0.28, 0, 0.05, z - 0.03, z + 0.03, 'y')
        for s in (-1, 1):
            kasten(on, IRON, x + s * 0.55 - 0.035, x + s * 0.55 + 0.035, 0, 1.08, gz - 0.66, gz - 0.59, 'y')
        on(0xb8bcc2).tube([(x - 1.0, 1.1, gz - 0.62), (x + 1.0, 1.1, gz - 0.62)], 0.016, seg=7)
        for s in (-1, 1):
            for q, r in ((0.72, 0.23), (0.79, 0.23), (0.86, 0.17)):
                on(BLACK).tube([(x + s * q, 1.1, gz - 0.62), (x + s * (q + 0.05), 1.1, gz - 0.62)], r, seg=16)
    for k in range(5):  # Hantelablage
        for s in (-1, 1):
            on(BLACK).tube([(gx - 1.0 + k * 0.5 + s * 0.1, 0.72, gz - 2.0), (gx - 1.0 + k * 0.5 + s * 0.17, 0.72, gz - 2.0)], 0.05 + 0.012 * k, seg=10)
        on(0xb8bcc2).tube([(gx - 1.0 + k * 0.5 - 0.1, 0.72, gz - 2.0), (gx - 1.0 + k * 0.5 + 0.1, 0.72, gz - 2.0)], 0.014, seg=6)
    kasten(on, IRON, gx - 1.3, gx + 1.3, 0.6, 0.65, gz - 2.15, gz - 1.85)
    for x in (gx - 1.2, gx + 1.2):
        kasten(on, IRON, x - 0.03, x + 0.03, 0, 0.6, gz - 2.03, gz - 1.97, 'yY')
    # Reckstangen, Sitztische
    for k in range(3):
        x = -17.0 + k * 1.5
        on(0x5a6068).tube([(x, 0, 9.4), (x, 2.35, 9.4)], 0.045, seg=8)
    on(CHROME).tube([(-17.0, 2.3, 9.4), (-14.0, 2.3, 9.4)], 0.024, seg=8)
    for x, z in ((-7.6, 8.8), (-7.6, 13.2), (-7.6, 17.4)):
        kasten(on, 0x9a9da2, x - 0.9, x + 0.9, 0.7, 0.78, z - 0.4, z + 0.4)
        for s in (-1, 1):
            kasten(on, 0x7e8288, x + s * 0.6 - 0.1, x + s * 0.6 + 0.1, 0, 0.7, z - 0.3, z + 0.3, 'yY')
            kasten(on, 0x9a9da2, x - 0.9, x + 0.9, 0.4, 0.47, z + s * 0.75 - 0.15, z + s * 0.75 + 0.15)
            for e in (-1, 1):
                kasten(on, 0x7e8288, x + e * 0.65 - 0.08, x + e * 0.65 + 0.08, 0, 0.4, z + s * 0.75 - 0.12, z + s * 0.75 + 0.12, 'yY')
    # Hinterhof: Laderampe mit Rolltor-Puffer, Container, Stapel Kisten
    kasten(on, lit('stein', 0x8a8e92), 3.4, 8.6, 0, 1.0, -18.6, -16.2, 'y')
    kasten(on, YELLOW, 3.4, 8.6, 0.94, 1.02, -16.24, -16.18, 'y')
    for x in (4.2, 6.0, 7.8):
        kasten(on, BLACK, x - 0.12, x + 0.12, 0.35, 0.9, -16.2, -16.05, 'z')
    for k, c in ((0, 0x3a4a6a), (1, 0x2d5a3a)):
        x = -5 + k * 2.6
        kasten(on, c, x - 1.05, x + 1.05, 0.14, 1.2, -18.1, -16.9, 'y')
        on(0x24282d).face([(x - 1.1, 1.2, -18.15), (x + 1.1, 1.2, -18.15), (x + 1.1, 1.36, -17.5), (x - 1.1, 1.36, -17.5)], (0, 1, -0.2))
        on(0x24282d).face([(x - 1.1, 1.36, -17.5), (x + 1.1, 1.36, -17.5), (x + 1.1, 1.2, -16.85), (x - 1.1, 1.2, -16.85)], (0, 1, 0.2))
        for s in (-1, 1):
            for z in (-17.9, -17.1):
                on(BLACK).tube([(x + s * 0.9 - 0.03, 0.08, z), (x + s * 0.9 + 0.03, 0.08, z)], 0.08, seg=10)
            for q in range(3):
                kasten(on, c, x - 0.7 + q * 0.7 - 0.03, x - 0.7 + q * 0.7 + 0.03, 0.2, 1.15, -16.9, -16.86, 'z')
    return b.t.skins


AUSSEN = {'Gefaengnismauer': mauer, 'Gefaengnisfluegel': fluegel, 'Gefaengnisportal': portal, 'Gefaengnishof': hof}


def main():
    sc = scene()
    models = {}
    for name, build in INNEN.items():
        skins = build()
        co = max(abs(c) for s in skins.values() for v in s.verts for c in v)
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': int(min(4000, 32000 / co))}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items() if s.faces})
    path = os.environ.get('GEFAENGNIS_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'prison.bin'))
    print('GEFAENGNIS', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
