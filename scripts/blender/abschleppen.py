"""Modelliert und animiert das Abschleppen und schreibt src/traffic/tow.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/abschleppen.py
Teile: Kranaufbau des kleinen Abschleppers, Hubbrille (Klapparm, Ausleger, Radgabel, Hydraulikzylinder), Radgurt, Zusatzleuchte,
dazu für den großen Wagen Hilfsrahmen, Kippzylinder, Seilwinde, Haken, Kettenstrang und Bedienpult. Maße wie in `traffic/towDims.ts`.
Abläufe (`ABLAUF`): Schlüsselbilder auf einem leeren Objekt je Ablauf, von Blender interpoliert, mit 30 Bildern je Sekunde abgetastet.
Das Spiel (`traffic/towModels.ts`, `towClip`) liest daraus Stellung der Hydraulik und Körperhaltung der Mannschaft.
"""
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, lerp, make, scene  # noqa: E402
from baustelle import beam  # noqa: E402
from karosserie import Teile  # noqa: E402

BLACK, DARK, STEEL, GREY, ALU, CHROME = 0x15171a, 0x24282d, 0x4a5057, 0x7a8087, 0xb4bac0, 0xd4d9dd
YELLOW, WHITE, RED, AMBER, WEB = 0xf2c200, 0xf0f0ee, 0xc21f18, 0xe88a1c, 0xe8741a
LACK = 'stoff'  # Farbe des Wagens
FPS = 30


def bolt(t, p, axis, r=0.012, h=0.012, mat=GREY):
    q = [p[i] + axis[i] * h for i in range(3)]
    t.on(mat).tube([p, q], r, seg=6)


def hazard(t, z0, z1, x, y, n, d):
    """Schräge Warnstreifen auf den beiden Seiten eines Kastenrohrs längs z."""
    for sx in (-1, 1):
        for k in range(n):
            a, b = lerp(z0, z1, k / n), lerp(z0, z1, (k + 1) / n)
            s = (b - a) * 0.45
            t.on(BLACK if k % 2 else YELLOW).face([(sx * x, y - d, a), (sx * x, y - d, b), (sx * x, y + d, b + s if k < n - 1 else b), (sx * x, y + d, a + s if k else a)], (sx, 0, 0))


# ---------- Kleiner Abschlepper ----------

def crane():
    """Aufbau auf der Ladewanne des Pickups (Fahrzeugkoordinaten): Riffelblech, Bordkästen, Schutzgitter, Kran mit Winde, Pulte."""
    t = Teile()
    on = t.on
    z0, z1, y = -2.46, -0.34, 1.07
    on(ALU).rbox((1.8, 0.05, z1 - z0), (0, y, (z0 + z1) / 2), 0.012)
    for i in range(19):
        for j in range(15):
            x, z, d = -0.84 + 0.12 * j, lerp(z0 + 0.07, z1 - 0.07, i / 18), 0.022 if (i + j) % 2 else -0.022
            on(GREY).face([(x - 0.03, y + 0.027, z - d - 0.006), (x + 0.03, y + 0.027, z + d - 0.006), (x + 0.03, y + 0.027, z + d + 0.006), (x - 0.03, y + 0.027, z - d + 0.006)], (0, 1, 0))
    for sx in (-1, 1):  # Bordkästen mit Klappen, Griffen, Schriftzug
        x = sx * 0.9
        on(LACK).rbox((0.16, 0.34, z1 - z0 - 0.1), (x, y + 0.15, (z0 + z1) / 2), 0.035)
        for k in range(3):
            zc = lerp(z0 + 0.45, z1 - 0.42, k / 2)
            on(BLACK).tube([(sx * 0.981, y + 0.02, zc - 0.28), (sx * 0.981, y + 0.28, zc - 0.28), (sx * 0.981, y + 0.28, zc + 0.28), (sx * 0.981, y + 0.02, zc + 0.28), (sx * 0.981, y + 0.02, zc - 0.28)], 0.005, seg=3, caps=False)
            on(BLACK).rbox((0.012, 0.03, 0.09), (sx * 0.985, y + 0.245, zc), 0.004)
        t.text(BLACK, lambda u, v, off, s=sx: (s * (0.981 + off), v, u), 'ABSCHLEPPDIENST', (z0 + z1) / 2, y + 0.13, 0.165, 0.004, -sx, 1.05)
        on(CHROME).tube([(x, y + 0.36, z0 + 0.12), (x, y + 0.41, z0 + 0.16), (x, y + 0.41, z1 - 0.2), (x, y + 0.36, z1 - 0.16)], 0.014, seg=6)
        # Bedienpult an der Heckecke mit Schlitzen, Manometer, Not-Aus
        on(DARK).rbox((0.1, 0.24, 0.34), (sx * 1.0, y + 0.13, -2.02), 0.018)
        on(ALU).rbox((0.012, 0.18, 0.28), (sx * 1.052, y + 0.13, -2.02), 0.006)
        for k in range(4):
            on(BLACK).rbox((0.004, 0.075, 0.014), (sx * 1.06, y + 0.11, -2.12 + 0.06 * k), 0)
        on(WHITE).tube([(sx * 1.056, y + 0.185, -1.93), (sx * 1.066, y + 0.185, -1.93)], 0.024, seg=10)
        on(RED).tube([(sx * 1.056, y + 0.185, -2.11), (sx * 1.076, y + 0.185, -2.11)], 0.017, seg=8)
        # Rückleuchten und Reflektoren auf Augenhöhe, Schmutzfänger
        on(RED).rbox((0.12, 0.06, 0.03), (sx * 0.88, y + 0.2, z0 + 0.04), 0.008)
        on(AMBER).rbox((0.05, 0.06, 0.03), (sx * 0.78, y + 0.2, z0 + 0.04), 0.008)
        on(BLACK).rbox((0.26, 0.3, 0.012), (sx * 0.84, 0.34, -2.12), 0.004)
    # Schutzgitter hinter der Kabine mit Arbeitsscheinwerfern
    zg = z1 + 0.02
    on(BLACK).tube([(-0.86, y, zg), (-0.86, 1.68, zg), (-0.78, 1.76, zg), (0.78, 1.76, zg), (0.86, 1.68, zg), (0.86, y, zg)], 0.03, seg=7)
    for k in range(-4, 5):
        on(BLACK).tube([(k * 0.17, y + 0.02, zg), (k * 0.17, 1.74, zg)], 0.009, seg=4)
    for yy in (1.3, 1.52):
        on(BLACK).tube([(-0.86, yy, zg), (0.86, yy, zg)], 0.01, seg=4)
    for sx in (-1, 1):
        on(BLACK).rbox((0.17, 0.12, 0.09), (sx * 0.62, 1.84, zg - 0.02), 0.02)
        on(WHITE).rbox((0.14, 0.09, 0.012), (sx * 0.62, 1.84, zg - 0.07), 0.004)
    # Kranturm, Ausleger zweistufig, Umlenkrolle
    on(LACK).rbox((0.52, 0.4, 0.46), (0, y + 0.22, -0.98), 0.04)
    for sx in (-1, 1):
        on(LACK).face([(sx * 0.15, y + 0.4, -1.2), (sx * 0.15, y + 0.4, -0.78), (sx * 0.12, y + 0.78, -0.86), (sx * 0.12, y + 0.78, -1.02)], (sx, 0, 0))
        on(LACK).face([(sx * 0.12, y + 0.4, -1.2), (sx * 0.12, y + 0.4, -0.78), (sx * 0.12, y + 0.78, -0.86), (sx * 0.12, y + 0.78, -1.02)], (-sx, 0, 0))
        bolt(t, (sx * 0.12, y + 0.7, -0.94), (sx, 0, 0), 0.035, 0.03)
    p0, p1, p2 = (0, y + 0.7, -0.86), (0, 2.08, -2.02), (0, 2.27, -2.62)
    beam(on(LACK), p0, p1, 0.17, 0.2)
    beam(on(ALU), tuple(lerp(a, b, 0.8) for a, b in zip(p0, p1)), p2, 0.115, 0.14)
    on(BLACK).tube([(-0.07, p2[1] - 0.01, p2[2]), (0.07, p2[1] - 0.01, p2[2])], 0.095, seg=14)
    on(CHROME).tube([(-0.085, p2[1] - 0.01, p2[2]), (0.085, p2[1] - 0.01, p2[2])], 0.022, seg=8)
    for sx in (-1, 1):
        on(BLACK).rbox((0.014, 0.2, 0.2), (sx * 0.085, p2[1], p2[2] + 0.03), 0.005)
        # Hubzylinder unter dem Ausleger
        on(STEEL).tube([(sx * 0.16, y + 0.12, -1.3), (sx * 0.16, y + 0.52, -1.52)], 0.042, seg=9)
        on(CHROME).tube([(sx * 0.16, y + 0.52, -1.52), (sx * 0.16, 1.92, -1.78)], 0.022, seg=8)
    # Kranwinde mit Seil bis zum festgezurrten Haken
    on(STEEL).rbox((0.62, 0.05, 0.3), (0, y + 0.05, -0.6), 0.012)
    on(GREY).tube([(-0.2, y + 0.22, -0.6), (0.2, y + 0.22, -0.6)], 0.1, seg=12)
    for sx in (-1, 1):
        on(BLACK).tube([(sx * 0.2, y + 0.22, -0.6), (sx * 0.225, y + 0.22, -0.6)], 0.15, seg=14)
    for k in range(7):
        on(DARK).tube([(-0.17 + 0.056 * k, y + 0.22 + 0.104 * math.sin(g), -0.6 + 0.104 * math.cos(g)) for g in (i / 12 * TAU for i in range(13))], 0.007, seg=3, caps=False)
    on(BLACK).rbox((0.16, 0.2, 0.2), (0.32, y + 0.2, -0.6), 0.03)
    on(BLACK).tube([(0, y + 0.32, -0.6), (0, y + 0.82, -0.8), (0, p1[1] + 0.13, p1[2]), (0, p2[1] + 0.09, p2[2]), (0, p2[1] - 0.02, p2[2] - 0.098), (0, 1.62, -2.58)], 0.009, seg=5)
    on(RED).rbox((0.09, 0.15, 0.09), (0, 1.55, -2.58), 0.03)
    on(CHROME).tube([(0, 1.47 + 0.055 * math.cos(g) - 0.055, -2.58 + 0.055 * math.sin(g)) for g in (lerp(0.0, 4.6, i / 9) for i in range(10))], 0.015, seg=6)
    on(ALU).tube([(0, 1.36, -2.58), (0, 1.2, -2.42)], 0.008, seg=4)  # Sicherungsseil
    # Zubehör: Leitkegel, Feuerlöscher, Besen, Schaufel, Umlenkrollen, Ketten am Haken
    for k in range(3):
        yy = y + 0.05 + k * 0.06
        on(BLACK if k == 0 else WEB).rbox((0.28, 0.025, 0.28), (-0.62, yy, -0.62), 0.006)
    on(WEB).tube([(-0.62, y + 0.18, -0.62), (-0.62, y + 0.6, -0.62)], lambda u: lerp(0.105, 0.03, u), seg=12)
    for u0 in (0.3, 0.62):
        on(WHITE).tube([(-0.62, y + 0.18 + 0.42 * u0, -0.62), (-0.62, y + 0.18 + 0.42 * (u0 + 0.16), -0.62)], lambda u, a=u0: lerp(0.108, 0.033, a + 0.16 * u), seg=12, caps=False)
    on(RED).tube([(0.62, y + 0.06, -0.55), (0.62, y + 0.44, -0.55)], 0.07, seg=12)
    on(BLACK).tube([(0.62, y + 0.44, -0.55), (0.62, y + 0.51, -0.55), (0.68, y + 0.52, -0.57)], 0.018, seg=6)
    for x, m in ((0.44, YELLOW), (0.36, 0x9a6a3a)):
        on(0x9a6a3a).tube([(x, y + 0.05, -0.42), (x, y + 0.92, -0.4)], 0.013, seg=6)
        on(m).rbox((0.24, 0.1, 0.05) if m == YELLOW else (0.18, 0.24, 0.02), (x, y + 0.98, -0.4), 0.01)
    for sx in (-1, 1):
        for k in range(9):  # Ketten in Schlaufen am Turm
            g = lerp(0.2, math.pi - 0.2, k / 8)
            zc, yc = -0.98 + 0.13 * math.cos(g), y + 0.36 - 0.2 * math.sin(g)
            on(CHROME).rbox((0.014 if k % 2 else 0.03, 0.03, 0.045), (sx * 0.275, yc, zc), 0.005)
    # Heck: Warntafel, Kupplungsquerträger, Lager der Hubbrille
    for k in range(12):
        a, b = lerp(-0.7, 0.7, k / 12), lerp(-0.7, 0.7, (k + 1) / 12)
        s = 0.05 if k < 11 else 0
        on(RED if k % 2 else WHITE).face([(a, 1.0, -2.645), (b, 1.0, -2.645), (b + s, 1.09, -2.645), (a + (0.05 if k else 0), 1.09, -2.645)], (0, 0, -1))
    on(BLACK).rbox((1.44, 0.11, 0.03), (0, 1.045, -2.625), 0.008)
    return t.skins


def lift_mount():
    """Träger am Rahmenende mit den beiden Lagerböcken der Hubbrille; Ursprung: Gelenk des Klapparms."""
    t, y, z = Teile(), 0, 0
    on = t.on
    on(DARK).rbox((1.1, 0.14, 0.12), (0, y + 0.12, z + 0.1), 0.02)
    for sx in (-1, 1):
        on(STEEL).rbox((0.03, 0.3, 0.2), (sx * 0.1, y + 0.02, z + 0.02), 0.012)
        on(DARK).rbox((0.08, 0.1, 0.5), (sx * 0.42, y + 0.16, z + 0.34), 0.015)
        bolt(t, (sx * 0.115, y, z), (sx, 0, 0), 0.034, 0.025, CHROME)
    on(CHROME).tube([(-0.12, y, z), (0.12, y, z)], 0.024, seg=8)
    on(BLACK).tube([(0.16, y + 0.16, z + 0.12), (0.2, y - 0.02, z - 0.02), (0.12, y - 0.06, z - 0.12)], 0.013, seg=5)
    on(STEEL).rbox((0.12, 0.09, 0.12), (0, y + 0.28, z + 0.48), 0.012)  # Fuß des Klappzylinders
    return t.skins


def lift_arm():
    """Klapparm der Hubbrille, Gelenk im Ursprung, zeigt ausgeklappt nach -z."""
    t = Teile()
    on = t.on
    on(DARK).rbox((0.15, 0.15, 1.2), (0, 0, -0.55), 0.016)
    for z in (-1.13, -0.78):
        on(BLACK).rbox((0.18, 0.18, 0.05), (0, 0, z), 0.014)
    hazard(t, -1.08, -0.82, 0.0765, 0, 5, 0.062)
    on(CHROME).tube([(-0.09, 0, 0), (0.09, 0, 0)], 0.045, seg=10)
    for sx in (-1, 1):  # Lasche des Klappzylinders, Schmiernippel, Schläuche
        on(STEEL).rbox((0.016, 0.1, 0.12), (sx * 0.035, 0.11, -0.52), 0.008)
        on(BLACK).tube([(sx * 0.06, 0.08, -0.04), (sx * 0.055, 0.09, -0.3), (sx * 0.05, 0.088, -0.9), (sx * 0.045, 0.06, -1.1)], 0.011, seg=5)
        for z in (-1.13, -0.78):
            bolt(t, (sx * 0.09, 0.05, z), (sx, 0, 0))
    on(CHROME).tube([(-0.045, 0.13, -0.52), (0.045, 0.13, -0.52)], 0.014, seg=7)
    return t.skins


def lift_boom():
    """Ausleger, gleitet im Klapparm; an seinem Ende (z = -1,35) sitzt der Drehzapfen des Querträgers."""
    t = Teile()
    on = t.on
    on(ALU).rbox((0.1, 0.1, 1.66), (0, 0, -0.48), 0.012)
    for k in range(9):  # Rastmarken
        on(BLACK).rbox((0.102, 0.012, 0.012), (0, 0.047, -1.2 + 0.17 * k), 0)
    on(DARK).tube([(0, -0.085, -1.35), (0, 0.085, -1.35)], 0.075, seg=12)
    bolt(t, (0, 0.085, -1.35), (0, 1, 0), 0.03, 0.02, CHROME)
    return t.skins


def lift_bar():
    """Querträger mit Leuchtband, dreht sich in Kurven mit dem Wrack um den Zapfen im Ursprung."""
    t = Teile()
    on = t.on
    on(DARK).rbox((1.96, 0.11, 0.11), (0, 0, 0), 0.014)
    for sx in (-1, 1):
        on(BLACK).rbox((0.03, 0.13, 0.13), (sx * 0.985, 0, 0), 0.01)
        for k in range(6):  # Leuchtband rot-weiß
            a, b = sx * lerp(0.3, 0.96, k / 6), sx * lerp(0.3, 0.96, (k + 1) / 6)
            for zz, d in ((-0.056, -1), (0.056, 1)):
                on(RED if k % 2 else WHITE).face([(a, -0.028, zz), (b, -0.028, zz), (b, 0.028, zz), (a, 0.028, zz)], (0, 0, d))
        on(STEEL).rbox((0.05, 0.05, 0.1), (sx * 0.16, 0.0, 0.08), 0.01)
    return t.skins


def lift_fork():
    """Radgabel der linken Seite (+x), Gelenk im Ursprung auf dem Querträger; geschlossen greift der kurze Schenkel hinter das Rad."""
    t = Teile()
    on = t.on
    on(BLACK).rbox((0.13, 0.15, 0.15), (0, 0, 0), 0.02)  # Schiebemuffe
    on(CHROME).tube([(0, -0.09, 0), (0, 0.1, 0)], 0.026, seg=8)
    on(YELLOW).rbox((0.055, 0.075, 0.66), (0, 0, -0.33), 0.016)
    on(YELLOW).rbox((0.4, 0.075, 0.055), (-0.17, 0, -0.66), 0.016)
    on(BLACK).tube([(-0.36, 0, -0.655), (-0.02, 0, -0.655)], 0.046, seg=9)  # Gummirolle am Reifen
    on(STEEL).face([(0.0, 0.03, -0.45), (0.0, 0.03, -0.63), (-0.17, 0.03, -0.64)], (0, 1, 0))
    on(STEEL).face([(0.0, -0.03, -0.45), (0.0, -0.03, -0.63), (-0.17, -0.03, -0.64)], (0, -1, 0))
    for z in (-0.12, -0.54):  # Ösen für den Radgurt
        on(CHROME).tube([(0.03, 0.03 * math.sin(g) + 0.02, z + 0.03 * math.cos(g)) for g in (i / 8 * TAU for i in range(9))], 0.006, seg=4, caps=False)
    on(RED).rbox((0.03, 0.03, 0.03), (0.02, 0.0, -0.695), 0.004)
    return t.skins


def ram(length, r):
    """Zylinderrohr längs +z mit Auge im Ursprung, Kopf, Schlauchanschluss."""
    t = Teile()
    on = t.on
    on(STEEL).tube([(-r * 1.1, 0, 0), (r * 1.1, 0, 0)], r * 1.05, seg=10)
    on(DARK).tube([(0, 0, r * 0.7), (0, 0, length)], r, seg=12)
    on(STEEL).tube([(0, 0, length - 0.05), (0, 0, length)], r * 1.18, seg=12)
    on(BLACK).tube([(0, r * 1.1, 0.12), (0, r * 1.5, 0.16), (0, r * 1.5, length * 0.7), (0, r * 1.1, length * 0.8)], r * 0.22, seg=5)
    return t.skins


def rod(length, r):
    """Verchromte Kolbenstange längs +z mit Auge im Ursprung."""
    t = Teile()
    t.on(STEEL).tube([(-r * 1.6, 0, 0), (r * 1.6, 0, 0)], r * 1.9, seg=10)
    t.on(CHROME).tube([(0, 0, r), (0, 0, length)], r, seg=10)
    return t.skins


def pair(skins, x=0.4):
    """Dasselbe Teil links und rechts (beide Zylinder bewegen sich gleich, ein Modell genügt)."""
    for s in skins.values():
        n = len(s.verts)
        s.verts += [(vx + x, vy, vz) for vx, vy, vz in s.verts]
        s.verts[:n] = [(vx - x, vy, vz) for vx, vy, vz in s.verts[:n]]
        s.faces += [tuple(i + n for i in f) for f in s.faces]
    return skins


def strap():
    """Radgurt um einen Reifen (Radius 0,36, Radmitte im Ursprung): Gurtband über die Lauffläche, straff zu den Ösen vor und hinter dem Rad, Ratsche vorn."""
    t = Teile()
    R, w = 0.372, 0.028
    path = [(-0.3, 0.45)] + [(R * math.sin(a), R * math.cos(a)) for a in (lerp(0.225, math.pi - 0.225, k / 14) for k in range(15))] + [(-0.3, -0.45)]
    for sx in (-0.045, 0.045):
        for (y0, z0), (y1, z1) in zip(path, path[1:]):
            my, mz = (y0 + y1) / 2, (z0 + z1) / 2
            t.on(WEB).face([(sx - w, y0, z0), (sx + w, y0, z0), (sx + w, y1, z1), (sx - w, y1, z1)], (0, my + 0.05, mz))
    for k in (4, 8, 12):  # Querbänder mit Gummiklötzen
        a = k / 16 * math.pi
        y, z = (R + 0.006) * math.sin(a), (R + 0.006) * math.cos(a)
        t.on(BLACK).rbox((0.17, 0.022, 0.05) if k == 8 else (0.17, 0.05, 0.022), (0, y, z), 0.006)
    t.on(STEEL).rbox((0.09, 0.13, 0.03), (0.0, -0.11, 0.425), 0.008)  # Ratsche
    t.on(CHROME).tube([(-0.055, -0.11, 0.447), (0.055, -0.11, 0.447)], 0.018, seg=8)
    t.on(RED).rbox((0.07, 0.1, 0.018), (0.0, -0.05, 0.45), 0.006)
    for z in (0.45, -0.45):
        t.on(STEEL).tube([(-0.05, -0.29, z), (0, -0.34, z), (0.05, -0.29, z)], 0.009, seg=5)
    return t.skins


def light_bar():
    """Magnetische Zusatzleuchte fürs Heck des Wracks: Leuchten, Dreiecke, Spiralkabel; leuchtet nach -z."""
    t = Teile()
    on = t.on
    on(BLACK).rbox((1.36, 0.1, 0.04), (0, 0, 0), 0.012)
    on(YELLOW).rbox((0.5, 0.07, 0.008), (0, 0, -0.022), 0.003)
    for sx in (-1, 1):
        on(BLACK).rbox((0.24, 0.13, 0.06), (sx * 0.56, 0, -0.005), 0.018)
        on(0xff2418).rbox((0.1, 0.09, 0.02), (sx * 0.505, 0, -0.04), 0.008)
        on(AMBER).rbox((0.07, 0.09, 0.02), (sx * 0.605, 0, -0.04), 0.008)
        q = [(sx * 0.3 - 0.075, -0.075), (sx * 0.3 + 0.075, -0.075), (sx * 0.3, 0.062)]
        on(RED).face([(x, y, -0.027) for x, y in q], (0, 0, -1))
        on(WHITE).tube([(x, y, -0.028) for x, y in q + q[:1]], 0.005, seg=3, caps=False)
        on(STEEL).tube([(sx * 0.42, 0, 0.02), (sx * 0.42, 0, 0.045)], 0.04, seg=10)
    on(BLACK).tube([(0.64 + 0.02 * math.cos(k * 1.5), -0.03 - 0.013 * k, 0.03 + 0.02 * math.sin(k * 1.5)) for k in range(22)], 0.007, seg=4)
    return t.skins


# ---------- Großer Abschlepper ----------

def subframe():
    """Kippbarer Hilfsrahmen unter der Ladefläche (Drehpunktsystem): Längsträger, Gleitrollen, Zylinderlaschen."""
    t = Teile()
    on = t.on
    for sx in (-1, 1):
        on(DARK).rbox((0.09, 0.13, 4.9), (sx * 0.42, -0.235, 1.75), 0.012)
        for z in (-0.6, 0.6, 1.8, 3.0, 4.1):
            on(CHROME).tube([(sx * 0.48, -0.15, z), (sx * 0.56, -0.15, z)], 0.045, seg=9)
        on(STEEL).rbox((0.03, 0.2, 0.22), (sx * 0.36, -0.3, 2.3), 0.012)
        on(CHROME).tube([(sx * 0.33, -0.34, 2.3), (sx * 0.46, -0.34, 2.3)], 0.024, seg=8)
    for z in (-0.62, 0.9, 2.3, 4.12):
        on(DARK).rbox((0.86, 0.1, 0.08), (0, -0.24, z), 0.012)
    on(CHROME).tube([(-0.5, 0, 0), (0.5, 0, 0)], 0.05, seg=10)
    on(CHROME).tube([(0, -0.19, 0.95), (0, -0.19, 3.6)], 0.045, seg=10)  # Schubzylinder
    on(DARK).tube([(0, -0.19, 1.9), (0, -0.19, 4.05)], 0.07, seg=12)
    return t.skins


def drum():
    """Seiltrommel, Achse x, dreht um den Ursprung."""
    t = Teile()
    on = t.on
    on(CHROME).tube([(-0.57, 0, 0), (0.57, 0, 0)], 0.035, seg=9)
    on(DARK).tube([(-0.44, 0, 0), (0.44, 0, 0)], 0.12, seg=16)
    for k in range(26):  # Seillagen
        x = -0.4 + 0.032 * k
        on(GREY if k % 2 else STEEL).tube([(x, 0.13 * math.sin(g), 0.13 * math.cos(g)) for g in (i / 14 * TAU for i in range(15))], 0.017, seg=4, caps=False)
    for sx in (-1, 1):
        on(STEEL).tube([(sx * 0.44, 0, 0), (sx * 0.465, 0, 0)], 0.21, seg=20)
        for k in range(6):
            a = k / 6 * TAU
            on(BLACK).tube([(sx * 0.466, 0.14 * math.sin(a), 0.14 * math.cos(a)), (sx * 0.47, 0.14 * math.sin(a), 0.14 * math.cos(a))], 0.036, seg=8)
        on(RED).rbox((0.008, 0.06, 0.03), (sx * 0.468, 0.18, 0), 0)
    return t.skins


def hook():
    """Sicherheitshaken mit Wirbel, Seilauge bei 0, zeigt nach +z."""
    t = Teile()
    on = t.on
    on(STEEL).tube([(0, 0, 0), (0, 0, 0.07)], 0.02, seg=8)
    on(CHROME).tube([(0, 0, 0.07), (0, 0, 0.11)], 0.032, seg=10)
    on(RED).tube([(0, 0.0, 0.11), (0, 0.0, 0.15)], 0.024, seg=8)
    pts = [(0, 0.055 * math.sin(a) - 0.015, 0.21 + 0.055 * -math.cos(a)) for a in (lerp(-0.2, 4.1, k / 12) for k in range(13))]
    on(RED).tube([(0, 0, 0.14)] + pts, 0.017, seg=8)
    on(CHROME).tube([(0, 0.03, 0.155), (0, -0.045, 0.205)], 0.006, seg=5)
    on(CHROME).tube([(0.0, -0.015 + 0.042 * math.sin(g), 0.255 + 0.042 * math.cos(g)) for g in (i / 12 * TAU for i in range(13))], 0.011, seg=6, caps=False)  # Aufhängering
    return t.skins


def chain():
    """Kettenstrang, 1 m längs +z, am Ende ein Krallenhaken; das Spiel streckt ihn leicht auf die Länge."""
    t = Teile()
    n = 20
    for k in range(n):
        z, ring = (k + 0.5) / n * 0.92, []
        for i in range(11):
            g = i / 10 * TAU
            a, b = 0.02 * math.sin(g), (0.034 if math.cos(g) > 0 else -0.034) * abs(math.cos(g)) ** 0.7
            ring.append((a, 0, z + b) if k % 2 else (0, a, z + b))
        t.on(CHROME if k % 2 else ALU).tube(ring, 0.0062, seg=5, caps=False)
    t.on(YELLOW).tube([(0, 0, 0.91), (0, 0.0, 0.96), (0, 0.035, 0.99), (0, 0.07, 0.975), (0, 0.075, 0.945)], 0.013, seg=6)
    return t.skins


def desk():
    """Bedienpult links am Rahmen des großen Wagens; Ursprung: Achse der Hebel."""
    t = Teile()
    on = t.on
    on(DARK).rbox((0.24, 0.42, 0.5), (-0.13, -0.05, 0), 0.025)
    on(ALU).rbox((0.014, 0.34, 0.42), (-0.005, -0.04, 0), 0.006)
    on(YELLOW).rbox((0.27, 0.03, 0.54), (-0.13, 0.175, 0), 0.01)
    for k in range(4):
        z = -0.15 + 0.1 * k
        on(BLACK).rbox((0.006, 0.1, 0.018), (0.003, 0, z), 0)
        on(WHITE).rbox((0.004, 0.022, 0.05), (0.003, -0.085, z), 0)
    for z in (-0.12, 0.12):
        on(CHROME).tube([(0.0, 0.12, z), (0.014, 0.12, z)], 0.032, seg=12)
        on(WHITE).tube([(0.014, 0.12, z), (0.016, 0.12, z)], 0.026, seg=12)
        on(RED).tube([(0.018, 0.12, z), (0.018, 0.135, z + 0.012)], 0.003, seg=3)
    on(RED).tube([(0.0, -0.16, 0.14), (0.03, -0.16, 0.14)], 0.026, seg=10)
    on(YELLOW).tube([(0.0, -0.16, 0.14), (0.01, -0.16, 0.14)], 0.036, seg=10)
    for k in range(5):  # Hydraulikschläuche nach unten
        z = -0.18 + 0.09 * k
        on(BLACK).tube([(-0.12, -0.25, z), (-0.13, -0.38, z), (-0.2, -0.46, z * 0.7), (-0.36, -0.44, z * 0.6)], 0.014, seg=5)
    return t.skins


def levers():
    """Vier Hebel mit farbigen Knäufen, schwenken gemeinsam um die z-Achse durch den Ursprung."""
    t = Teile()
    for k, c in enumerate((RED, 0x20a040, YELLOW, 0x2a62c8)):
        z = -0.15 + 0.1 * k
        t.on(CHROME).tube([(0, 0, z), (0.13, 0.05, z)], 0.0085, seg=6)
        t.on(c).tube([(0.125, 0.048, z), (0.165, 0.064, z)], lambda u: 0.016 + 0.009 * math.sin(u * math.pi), seg=8)
    return t.skins


MODELS = {
    'Abschlepp-Kranaufbau': crane, 'Hubbrille-Träger': lift_mount, 'Hubbrille-Arm': lift_arm, 'Hubbrille-Ausleger': lift_boom, 'Hubbrille-Querträger': lift_bar, 'Hubbrille-Gabel': lift_fork,
    'Hubbrille-Zylinder': lambda: ram(0.48, 0.042), 'Hubbrille-Stange': lambda: rod(0.62, 0.02), 'Radgurt': strap, 'Zusatzleuchte': light_bar,
    'Abschlepp-Hilfsrahmen': subframe, 'Kippzylinder': lambda: pair(ram(0.7, 0.075)), 'Kippzylinder-Stange': lambda: pair(rod(0.86, 0.042)),
    'Seiltrommel': drum, 'Abschlepphaken': hook, 'Kettenstrang': chain, 'Bedienpult': desk, 'Bedienhebel': levers,
}

# ---------- Abläufe ----------
# Schlüsselbilder: (Zeit in s, Wert[, Interpolation[, Easing]]). Ohne Angabe weich (BEZIER). `loop`: läuft im Kreis.
# Hydraulik läuft gleichmäßig (LINEAR in der Mitte), fährt weich an und schlägt am Ende kurz nach (BACK, ELASTIC).
L, S, B, E = 'LINEAR', 'SINE', 'BACK', 'ELASTIC'
CLIPS = {
    # Hubbrille: `fold` 1 hochgeklappt, `reach` 0..1 ausgefahren, `fork` 0 Gabel zu, 1 offen, `lift` 0 am Boden, 1 Fahrhöhe
    'brille-ausklappen': (3.4, dict(
        fold=[(0, 1), (0.25, 0.985), (0.6, 0.9, L), (2.1, 0.1, L), (2.45, 0.0, B, 'EASE_OUT'), (3.4, 0)],
        fork=[(0, 0), (1.7, 0), (2.9, 1, S), (3.4, 1)],
        lift=[(0, 0.35), (2.2, 0.35), (3.3, 0, S), (3.4, 0)])),
    'brille-unterfahren': (2.8, dict(
        reach=[(0, 0), (0.2, 0.02), (1.45, 0.96, L), (1.7, 1), (2.8, 1)],
        fork=[(0, 1), (1.6, 1), (2.55, 0.03, S), (2.8, 0, B, 'EASE_OUT')])),
    'brille-anheben': (4.4, dict(
        lift=[(0, 0), (0.35, 0.03), (0.6, 0.1), (0.75, 0.09), (2.5, 0.98, L), (2.8, 1.03), (3.1, 0.985), (3.4, 1), (4.4, 1)],
        reach=[(0, 1), (2.7, 1), (2.9, 0.98), (4.15, 0.02, L), (4.4, 0)])),
    'brille-absetzen': (3.6, dict(
        lift=[(0, 1), (0.2, 0.97), (1.35, 0.06, L), (1.5, 0.0), (1.62, 0.03), (1.75, 0.0), (3.6, 0)],
        fork=[(0, 0), (1.8, 0), (2.5, 1, S), (3.6, 1)],
        reach=[(0, 0), (3.6, 0)])),
    'brille-einklappen': (3.2, dict(
        fork=[(0, 1), (0.9, 0, S), (3.2, 0)],
        lift=[(0, 0), (0.7, 0.35), (3.2, 0.35)],
        fold=[(0, 0), (0.6, 0), (0.9, 0.05), (2.7, 0.94, L), (3.05, 1.0, B, 'EASE_OUT'), (3.2, 1)])),
    # Kippfläche: erst nach hinten schieben, dann kippen, bis die Kante aufsetzt; `shake` rüttelt das Fahrgestell
    'flaeche-ausfahren': (4.6, dict(
        slide=[(0, 0), (0.25, 0.01), (1.9, 0.95, L), (2.2, 1), (4.6, 1)],
        tilt=[(0, 0), (1.1, 0), (1.45, 0.03), (3.95, 0.95, L), (4.2, 1.0), (4.35, 0.985), (4.6, 1)],
        shake=[(0, 0), (0.15, 1), (0.5, 0.2), (2.1, 0.3), (2.25, 0.8), (2.6, 0.2), (4.1, 0.2), (4.2, 1), (4.6, 0)])),
    'flaeche-einfahren': (4.4, dict(
        tilt=[(0, 1), (0.25, 0.985), (2.6, 0.04, L), (2.95, 0), (4.4, 0)],
        slide=[(0, 1), (1.6, 1), (1.9, 0.97), (3.95, 0.05, L), (4.4, 0)],
        shake=[(0, 0), (0.15, 1), (0.5, 0.2), (2.9, 0.2), (3.0, 0.6), (3.4, 0.2), (4.2, 0.2), (4.3, 0.9), (4.4, 0)])),
    # Winde: `slack` Durchhang des Seils, `pull` Weg des Wracks 0..1, `sway` Wanken des Wracks beim Auffahren
    'winde-aufziehen': (7.4, dict(
        slack=[(0, 1), (0.9, 0.05, L), (1.0, 0), (7.4, 0)],
        pull=[(0, 0), (0.95, 0), (1.35, 0.018), (1.6, 0.03), (3.0, 0.24, L), (3.35, 0.285), (3.7, 0.33), (6.6, 0.95, L), (7.05, 1), (7.4, 1)],
        sway=[(0, 0), (1.0, 0), (1.2, 0.7), (1.5, -0.4), (2.0, 0.1), (3.0, 0.1), (3.35, 1), (3.75, -0.7), (4.2, 0.45), (4.8, -0.2), (5.6, 0.1), (7.0, 0.0), (7.12, -0.5), (7.3, 0.2), (7.4, 0)])),
    'winde-ablassen': (5.2, dict(
        slack=[(0, 0), (4.6, 0), (5.2, 0.6)],
        pull=[(0, 1), (0.3, 0.985), (3.1, 0.34, L), (3.5, 0.28), (4.4, 0.03, L), (4.8, 0), (5.2, 0)],
        sway=[(0, 0), (0.2, 0.5), (0.6, -0.2), (3.0, 0.1), (3.3, 1), (3.7, -0.6), (4.3, 0.2), (4.85, -0.5), (5.2, 0)])),
    # Mannschaft: Arme (x vor, z zur Seite, e Ellbogen, y Drehung), `lean` Oberkörper, `down` Hocke, `knee` Knie
    'figur-hebel': (2.4, dict(loop=1,
        rx=[(0, -0.95), (0.5, -0.8), (1.2, -1.08), (1.9, -0.85), (2.4, -0.95)], re=[(0, -0.85), (0.5, -1.1), (1.2, -0.62), (1.9, -1.0), (2.4, -0.85)], rz=[(0, 0.05), (2.4, 0.05)],
        lx=[(0, -0.35), (1.2, -0.4), (2.4, -0.35)], le=[(0, -1.25), (2.4, -1.25)], lz=[(0, 0.16), (2.4, 0.16)],
        lean=[(0, 0.1), (1.2, 0.17), (2.4, 0.1)], down=[(0, 0), (2.4, 0)], knee=[(0, 0), (2.4, 0)])),
    'figur-einweisen': (1.3, dict(loop=1,
        rx=[(0, -2.0), (0.65, -1.7), (1.3, -2.0)], re=[(0, -0.35), (0.45, -1.7), (0.75, -1.8), (1.3, -0.35)], rz=[(0, 0.28), (0.65, 0.12), (1.3, 0.28)],
        lx=[(0, -1.95), (0.65, -1.65), (1.3, -1.95)], le=[(0, -0.4), (0.45, -1.7), (0.75, -1.8), (1.3, -0.4)], lz=[(0, 0.28), (0.65, 0.12), (1.3, 0.28)],
        lean=[(0, 0.02), (0.65, 0.07), (1.3, 0.02)], down=[(0, 0), (1.3, 0)], knee=[(0, 0), (1.3, 0)])),
    # Radgurt: hinknien, Band über den Reifen legen, dann ratschen
    'figur-gurt': (4.0, dict(
        knee=[(0, 0), (0.55, 0.9), (0.7, 1), (3.35, 1), (4.0, 0)], down=[(0, 0), (4.0, 0)],
        lean=[(0, 0.05), (0.6, 0.35), (1.0, 0.16), (1.35, 0.5), (1.7, 0.55), (3.3, 0.5), (4.0, 0.05)],
        rx=[(0, -0.2), (0.6, -0.8), (0.95, -1.75), (1.3, -1.25), (1.7, -1.1), (1.9, -1.4), (2.1, -1.05), (2.3, -1.4), (2.5, -1.05), (2.7, -1.4), (2.9, -1.05), (3.1, -1.35), (3.3, -1.05), (4.0, -0.15)],
        re=[(0, -0.3), (0.6, -1.0), (0.95, -0.35), (1.3, -0.3), (1.7, -0.75), (1.9, -0.2), (2.1, -0.8), (2.3, -0.2), (2.5, -0.8), (2.7, -0.2), (2.9, -0.8), (3.1, -0.25), (3.3, -0.7), (4.0, -0.25)],
        rz=[(0, 0.05), (4.0, 0.05)],
        lx=[(0, -0.2), (0.6, -0.8), (0.95, -1.7), (1.3, -1.25), (1.7, -1.2), (3.3, -1.2), (4.0, -0.15)],
        le=[(0, -0.3), (0.6, -1.0), (0.95, -0.4), (1.3, -0.35), (1.7, -0.45), (3.3, -0.45), (4.0, -0.25)], lz=[(0, 0.05), (1.7, 0.02), (4.0, 0.05)],
        band=[(0, 0), (0.8, 0), (1.35, 1), (4.0, 1)])),
    # dasselbe im Stehen an der hohen Ladefläche
    'figur-gurt-hoch': (3.0, dict(
        knee=[(0, 0), (3.0, 0)], down=[(0, 0), (3.0, 0)], lean=[(0, 0.04), (0.5, -0.05), (0.9, 0.12), (2.6, 0.14), (3.0, 0.04)],
        rx=[(0, -0.3), (0.45, -2.3), (0.8, -1.75), (1.1, -1.5), (1.3, -1.8), (1.5, -1.45), (1.7, -1.8), (1.9, -1.45), (2.1, -1.8), (2.3, -1.45), (2.6, -1.5), (3.0, -0.2)],
        re=[(0, -0.4), (0.45, -0.5), (0.8, -0.3), (1.1, -0.8), (1.3, -0.25), (1.5, -0.85), (1.7, -0.25), (1.9, -0.85), (2.1, -0.25), (2.3, -0.85), (2.6, -0.6), (3.0, -0.25)],
        rz=[(0, 0.05), (3.0, 0.05)], lx=[(0, -0.3), (0.45, -2.2), (0.8, -1.7), (1.1, -1.55), (2.6, -1.55), (3.0, -0.2)],
        le=[(0, -0.4), (0.45, -0.5), (0.8, -0.3), (1.1, -0.4), (2.6, -0.4), (3.0, -0.25)], lz=[(0, 0.05), (3.0, 0.05)],
        band=[(0, 0), (0.45, 0), (0.95, 1), (3.0, 1)])),
    # Haken einhängen: auf ein Knie, beide Hände tief, zweimal nachfassen, aufstehen
    'figur-haken': (3.0, dict(
        knee=[(0, 0), (0.6, 1), (2.45, 1), (3.0, 0)], down=[(0, 0), (3.0, 0)], lean=[(0, 0.08), (0.6, 0.55), (1.2, 0.78), (1.6, 0.66), (2.0, 0.8), (2.4, 0.5), (3.0, 0.05)],
        rx=[(0, -0.35), (0.7, -1.0), (1.2, -1.45), (1.6, -1.2), (2.0, -1.5), (2.4, -0.9), (3.0, -0.1)], re=[(0, -0.5), (0.7, -0.7), (1.2, -0.25), (1.6, -0.6), (2.0, -0.2), (2.4, -0.6), (3.0, -0.25)], rz=[(0, 0.02), (3.0, 0.05)],
        lx=[(0, -0.3), (0.7, -0.95), (1.2, -1.4), (1.6, -1.25), (2.0, -1.45), (2.4, -0.9), (3.0, -0.1)], le=[(0, -0.5), (0.7, -0.7), (1.2, -0.3), (1.6, -0.5), (2.0, -0.25), (2.4, -0.6), (3.0, -0.25)], lz=[(0, 0.02), (3.0, 0.05)])),
    # Seil über der Schulter ziehen: vorgebeugt, rechte Hand vorn, linke greift nach
    'figur-seil': (1.1, dict(loop=1,
        rx=[(0, -0.7), (0.55, -0.62), (1.1, -0.7)], re=[(0, -1.9), (0.55, -1.8), (1.1, -1.9)], rz=[(0, 0.05), (1.1, 0.05)],
        lx=[(0, -0.5), (0.55, -0.72), (1.1, -0.5)], le=[(0, -1.75), (0.55, -1.6), (1.1, -1.75)], lz=[(0, -0.05), (1.1, -0.05)],
        lean=[(0, 0.24), (0.55, 0.3), (1.1, 0.24)], down=[(0, 0), (1.1, 0)], knee=[(0, 0), (1.1, 0)])),
    # Leuchte vor dem Bauch tragen
    'figur-tragen': (1.0, dict(loop=1, rx=[(0, -0.75), (1, -0.75)], re=[(0, -1.1), (1, -1.1)], rz=[(0, 0.1), (1, 0.1)], lx=[(0, -0.75), (1, -0.75)], le=[(0, -1.1), (1, -1.1)], lz=[(0, 0.1), (1, 0.1)],
        lean=[(0, 0.08), (0.5, 0.1), (1, 0.08)], down=[(0, 0), (1, 0)], knee=[(0, 0), (1, 0)])),
    # Leuchte ansetzen: beide Arme vor, andrücken
    'figur-leuchte': (1.9, dict(
        rx=[(0, -0.75), (0.7, -1.15), (1.2, -1.25), (1.9, -0.1)], re=[(0, -1.1), (0.7, -0.6), (1.2, -0.4), (1.9, -0.25)], rz=[(0, 0.1), (1.9, 0.05)],
        lx=[(0, -0.75), (0.7, -1.15), (1.2, -1.25), (1.9, -0.1)], le=[(0, -1.1), (0.7, -0.6), (1.2, -0.4), (1.9, -0.25)], lz=[(0, 0.1), (1.9, 0.05)],
        lean=[(0, 0.08), (0.7, 0.3), (1.2, 0.4), (1.9, 0.04)], down=[(0, 0), (0.7, 0.25), (1.2, 0.3), (1.9, 0)], knee=[(0, 0), (1.9, 0)])),
}


def curves(action, ob):
    """F-Kurven einer Aktion (Blender 5: Ebenen und Kanalsätze, davor direkt an der Aktion)."""
    if hasattr(action, 'fcurves'):
        return list(action.fcurves)
    return [c for layer in action.layers for strip in layer.strips for c in strip.channelbag(ob.animation_data.action_slot).fcurves]


def animate(sc, name, tracks):
    """Schlüsselbilder setzen: ein leeres Objekt je Ablauf, jede Spur eine eigene Eigenschaft."""
    ob = bpy.data.objects.new(f'Ablauf {name}', None)
    sc.collection.objects.link(ob)
    for key, points in tracks.items():
        if key == 'loop':
            continue
        for p in points:
            ob[key] = float(p[1])
            ob.keyframe_insert(data_path=f'["{key}"]', frame=p[0] * FPS)
        c = next(c for c in curves(ob.animation_data.action, ob) if c.data_path == f'["{key}"]')
        for k, p in zip(c.keyframe_points, points):
            k.handle_left_type = k.handle_right_type = 'AUTO_CLAMPED'
        for k, p in zip(c.keyframe_points, points[1:]):  # Interpolation gilt ab dem vorigen Schlüssel
            k.interpolation = p[2] if len(p) > 2 else 'BEZIER'
            k.easing = p[3] if len(p) > 3 else 'AUTO'
        c.update()
    return ob


def sample(ob, dur):
    """Jede Spur mit `FPS` Bildern je Sekunde abtasten, wie Blender sie abspielt."""
    n = round(dur * FPS)
    return {c.data_path[2:-2]: [round(c.evaluate(i), 3) for i in range(n + 1)] for c in curves(ob.animation_data.action, ob)}


def main():
    sc = scene()
    sc.render.fps = FPS
    models, head = {}, {'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 4000}
    for name, build in MODELS.items():
        models[name] = (dict(head), {mat: make(sc, f'{name}_{mat}', s) for mat, s in build().items()})
    clips = {}
    for name, (dur, tracks) in CLIPS.items():
        clips[name] = {'dur': dur, 'tracks': sample(animate(sc, name, tracks), dur), **({'loop': 1} if 'loop' in tracks else {})}
    models['Abschlepp-Ablauf'] = ({**head, 'fps': FPS, 'clips': clips}, {})
    path = os.environ.get('TOW_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'traffic', 'tow.bin'))
    print('TOW', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        if co:
            box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
            print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))
    for n, c in clips.items():
        print('ABLAUF', n, c['dur'], ' '.join(f"{k}:{min(v):.2f}..{max(v):.2f}" for k, v in c['tracks'].items()))


if __name__ == '__main__':
    main()
