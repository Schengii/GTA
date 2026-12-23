"""Modelliert die Ausstattung von Parkhaus und Ringbahnhof und schreibt src/world/deck.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/parkhaus.py
Maße und Ursprünge wie die einfachen Teile, die sie ersetzen (`world/deckDetail.ts`, `trains/viaduct.ts`).
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from autos import TAU, export, make, scene  # noqa: E402
from baustelle import beam  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import lathe  # noqa: E402

DARK, BLACK, STEEL, ALU, WHITE, RED, YELLOW = 0x2a3a44, 0x1d1f22, 0x4a5259, 0xaeb4ba, 0xf0f0ea, 0xc4281c, 0xe6b422
GREEN = 0x1f8f62


def front(z=0.0):
    """Schriftebene mit Blick nach +z."""
    return lambda u, v, o=0.0: (u, v, z + o)


def stop():
    """Radstopper 1,7 x 0,1 x 0,16 m aus Gummi mit gelben Reflexfeldern und Schrauben."""
    t = Teile()
    on = t.on
    prof = [(-0.08, 0), (-0.07, 0.07), (-0.045, 0.1), (0.045, 0.1), (0.07, 0.07), (0.08, 0)]
    rows = [[(x, y * s, z * s) for z, y in prof] for x, s in ((-0.85, 0.86), (-0.82, 1), (0.82, 1), (0.85, 0.86))]
    on(0x2b2d30).grid(rows, lambda p: (0, p[1], p[2]))
    for r, d in ((rows[0], -1), (rows[-1], 1)):
        on(0x2b2d30).face(r, (d, 0, 0))
    for x in (-0.6, -0.2, 0.2, 0.6):
        on(YELLOW).face([(x - 0.09, 0.102, -0.042), (x + 0.09, 0.102, -0.042), (x + 0.09, 0.102, 0.042), (x - 0.09, 0.102, 0.042)], (0, 1, 0))
        for s in (-1, 1):
            on(YELLOW).face([(x - 0.09, 0.012, s * 0.081), (x + 0.09, 0.012, s * 0.081), (x + 0.09, 0.066, s * 0.0735), (x - 0.09, 0.066, s * 0.0735)], (0, 0.2, s))
    for x in (-0.4, 0.4):
        on(ALU).tube([(x, 0.095, 0), (x, 0.106, 0)], 0.018, seg=6)
    return t.skins


def lamp():
    """Feuchtraumleuchte unter der Decke (y = 0), Rahmen 1,95 x 0,4 m über der Leuchtfläche des Spiels, Endkappen, Verschlüsse, Kabelrohr."""
    t = Teile()
    on = t.on
    G = 0xc9ced2
    on(G).rbox((1.95, 0.045, 0.4), (0, -0.0225, 0), 0.01)
    for s in (-1, 1):
        on(0xb4babf).rbox((0.05, 0.06, 0.36), (s * 0.94, -0.03, 0), 0.012)
        for x in (-0.6, 0, 0.6):  # Verschlüsse der Wanne
            on(STEEL).rbox((0.035, 0.045, 0.02), (x, -0.045, s * 0.168), 0.004)
    on(0x9aa1a7).tube([(0.96, -0.03, 0.05), (1.7, -0.03, 0.05), (1.78, -0.03, 0.05)], 0.014, seg=5)
    on(0x7d858b).rbox((0.1, 0.05, 0.1), (1.8, -0.028, 0.05), 0.008)
    return t.skins


def pipe():
    """Sprinklerrohr 2,6 m entlang x um y = 0: rotes Rohr mit Kupplung, Rohrschelle, Abzweig und Sprühkopf."""
    t = Teile()
    on = t.on
    R = 0xa83226
    on(R).tube([(-1.3, 0, 0), (1.3, 0, 0)], 0.05, seg=8, caps=False)
    on(0x8c2a20).tube([(-1.3, 0, 0), (-1.18, 0, 0)], 0.066, seg=8)
    for s in (-1, 1):
        on(STEEL).rbox((0.03, 0.03, 0.03), (-1.24, 0.0, s * 0.075), 0.004)
    on(STEEL).tube([(-0.5, 0.15, 0), (-0.5, 0.05, 0)], 0.008, seg=4)
    on(STEEL).tube([(-0.52, 0, 0), (-0.48, 0, 0)], 0.057, seg=8)
    on(R).tube([(0.4, -0.04, 0), (0.4, -0.1, 0)], 0.018, seg=6)
    lathe(on(0xc8a04a), [(0.012, -0.1), (0.018, -0.115), (0.008, -0.13), (0.03, -0.15), (0.028, -0.155), (0.0, -0.155)][::-1], x=0.4, seg=8)
    return t.skins


def mast():
    """Dachleuchte auf der Brüstung, Höhe 3,75 m, Ausleger nach +z bis 1,0 m; die Leuchtfläche ist Teil des Modells."""
    t = Teile()
    on = t.on
    on(STEEL).rbox((0.24, 0.03, 0.24), (0, 0.015, 0), 0.006)
    for a in range(4):
        x, z = 0.085 * (1 if a % 2 else -1), 0.085 * (1 if a > 1 else -1)
        on(ALU).tube([(x, 0.03, z), (x, 0.05, z)], 0.013, seg=6)
    on(STEEL).tube([(0, 0.03, 0), (0, 0.8, 0)], 0.062, seg=10)
    on(0x3a4148).rbox((0.07, 0.24, 0.012), (0, 0.55, 0.062), 0.004)
    on(STEEL).tube([(0, 0.8, 0), (0, 3.3, 0), (0, 3.58, 0.06), (0, 3.7, 0.22), (0, 3.73, 0.42)], lambda u: 0.052 - 0.014 * u, seg=8)
    rows = []
    for z, w, h in ((0.36, 0.05, 0.03), (0.44, 0.11, 0.05), (0.7, 0.14, 0.055), (0.95, 0.12, 0.04), (1.02, 0.07, 0.02)):
        rows.append([(-w, 3.7, z), (-w * 0.8, 3.7 + h, z), (0, 3.7 + h * 1.3, z), (w * 0.8, 3.7 + h, z), (w, 3.7, z)])
    on(STEEL).grid(rows, lambda p: (p[0], p[1] - 3.68, 0))
    on(0x3a4148).face([(-0.11, 3.7, 0.44), (0.11, 3.7, 0.44), (0.12, 3.7, 0.95), (-0.12, 3.7, 0.95)], (0, -1, 0))
    on('licht').rbox((0.17, 0.012, 0.36), (0, 3.695, 0.71), 0.003)
    return t.skins


def portal():
    """Höhenbegrenzung 5,4 m entlang z um x = 0: Kastenträger auf y 2,95 bis 3,9 mit Leuchtpfeil, Balken gelb-schwarz an Ketten, Schrift."""
    t = Teile()
    on = t.on
    on(DARK).rbox((0.16, 0.95, 5.4), (0, 3.425, 0), 0.02)
    for y in (2.97, 3.88):
        on(ALU).rbox((0.18, 0.03, 5.42), (0, y, 0), 0.006)
    for k in range(10):
        on(BLACK if k % 2 else YELLOW).tube([(0, 2.38, -2.7 + k * 0.54), (0, 2.38, -2.16 + k * 0.54)], 0.075, seg=10, caps=k in (0, 9))
    for z in (-2, 2):
        for k in range(6):
            y = 2.47 + k * 0.085
            on(ALU).tube([(-0.012 if k % 2 else 0, y - 0.04, z + (0 if k % 2 else -0.012)), (0.012 if k % 2 else 0, y + 0.04, z + (0 if k % 2 else 0.012))], 0.012, seg=4)
    side = lambda u, v, o=0.0: (0.082 + o, v, -u)  # noqa: E731
    t.text(WHITE, side, 'Einfahrt', -1.45, 3.03, 0.16)
    t.text(WHITE, side, '2,10 m', 1.5, 3.03, 0.16)
    return t.skins


def gate():
    """Parkschranke mit hochgestelltem Baum: Kasten 0,34 x 1,05 x 0,3 m, Bedienfeld nach +x, Baum mit Lichtpunkten, Säule mit Kartenleser."""
    t = Teile()
    on = t.on
    on(0x3a4148).rbox((0.42, 0.05, 0.38), (0, 0.025, 0), 0.01)
    on(YELLOW).rbox((0.33, 0.96, 0.3), (0, 0.53, 0), 0.03)
    on(BLACK).rbox((0.37, 0.05, 0.34), (0, 1.03, 0), 0.015)
    on(0xc89a1a).rbox((0.012, 0.42, 0.22), (0.166, 0.27, 0), 0.004)
    for k in range(4):
        on(BLACK).rbox((0.01, 0.012, 0.15), (0.172, 0.12 + k * 0.03, 0), 0)
    on(BLACK).rbox((0.014, 0.3, 0.2), (0.168, 0.74, 0), 0.006)
    on('schirm').rbox((0.008, 0.09, 0.14), (0.176, 0.82, 0), 0)
    on(0xd8dce0).rbox((0.012, 0.035, 0.12), (0.176, 0.72, 0), 0.002)
    on(BLACK).rbox((0.012, 0.01, 0.09), (0.182, 0.72, 0), 0)
    on(0x38c060).tube([(0.17, 0.645, 0), (0.186, 0.645, 0)], 0.022, seg=8)
    on(STEEL).tube([(0.1, 0.92, 0), (0.29, 0.92, 0)], 0.06, seg=10)
    on(STEEL).rbox((0.07, 0.3, 0.14), (0.25, 0.96, 0), 0.015)
    for k in range(5):
        y = 1.1 + k * 0.42
        on(WHITE if k % 2 == 0 else RED).rbox((0.05, 0.42, 0.1), (0.25, y + 0.21, 0), 0.012)
        on(0xff5a3c).rbox((0.012, 0.03, 0.03), (0.279, y + 0.21, 0), 0.004)
    on(BLACK).rbox((0.055, 0.04, 0.105), (0.25, 3.2, 0), 0.01)
    on(0x6a7077).tube([(0.0, 0.62, 0.17), (0.0, 0.62, 0.2)], 0.03, seg=8)
    return t.skins


def extinguisher():
    """Feuerlöscher im Halter an der Pfeilerfläche z = 0 (Blick +z), Mitte auf y = 0,85, Schild darüber."""
    t = Teile()
    on = t.on
    on(STEEL).rbox((0.12, 0.04, 0.03), (0, 0.98, 0.015), 0.004)
    on(STEEL).rbox((0.16, 0.03, 0.12), (0, 0.57, 0.07), 0.004)
    lathe(on(RED), [(0.055, 0.585), (0.075, 0.6), (0.078, 0.95), (0.066, 1.02), (0.03, 1.06)], z=0.09, seg=12)
    on(0xe8e4d8).rbox((0.09, 0.14, 0.004), (0, 0.8, 0.169), 0.001)
    on(BLACK).tube([(0, 1.05, 0.09), (0, 1.11, 0.09)], 0.024, seg=8)
    beam(on(BLACK), (0, 1.115, 0.08), (0, 1.15, 0.2), 0.022, 0.012)
    beam(on(ALU), (0, 1.1, 0.08), (0, 1.105, 0.2), 0.022, 0.01)
    on(BLACK).tube([(0.02, 1.08, 0.09), (0.1, 1.06, 0.1), (0.105, 0.9, 0.11), (0.09, 0.68, 0.12)], 0.011, seg=5)
    on(RED).rbox((0.24, 0.24, 0.006), (0, 1.62, 0.005), 0.001)
    on(WHITE).rbox((0.05, 0.12, 0.004), (0.03, 1.6, 0.009), 0)
    on(WHITE).tube([(-0.05, 1.68, 0.01), (-0.05, 1.54, 0.01)], 0.006, seg=4)
    on(WHITE).tube([(0.03, 1.67, 0.01), (-0.05, 1.7, 0.01)], 0.007, seg=4)
    return t.skins


def exit_sign():
    """Rettungszeichenleuchte 0,5 x 0,25 m an der Fläche z = 0, beschriftet nach +z, Unterkante y = 0."""
    t = Teile()
    on = t.on
    on(0xe8eaec).rbox((0.54, 0.28, 0.05), (0, 0.13, 0.025), 0.008)
    on(0x1f9a58).rbox((0.5, 0.24, 0.006), (0, 0.13, 0.052), 0)
    f = 0.057
    on(WHITE).face([(-0.2, 0.05, f), (-0.1, 0.05, f), (-0.1, 0.21, f), (-0.2, 0.21, f)], (0, 0, 1))
    on(WHITE).face([(0.02, 0.115, f), (0.14, 0.115, f), (0.14, 0.145, f), (0.02, 0.145, f)], (0, 0, 1))
    on(WHITE).face([(0.02, 0.07, f), (0.02, 0.19, f), (-0.05, 0.13, f)], (0, 0, 1))
    return t.skins


def cashier():
    """Kassenautomat an der Wandfläche z = 0, 0,62 x 1,75 x 0,26 m: Bildschirm, Kartenleser, Münzschlitz, Ausgabefach, Kopfschild."""
    t = Teile()
    on = t.on
    on(0x2f5d8a).rbox((0.62, 1.3, 0.24), (0, 0.8, 0.12), 0.025)
    on(0x3a4148).rbox((0.58, 0.12, 0.2), (0, 0.07, 0.11), 0.01)
    on(0xd8dce0).rbox((0.52, 0.72, 0.012), (0, 1.03, 0.245), 0.008)
    on(BLACK).rbox((0.3, 0.22, 0.012), (-0.07, 1.22, 0.253), 0.006)
    on('schirm').rbox((0.27, 0.19, 0.006), (-0.07, 1.22, 0.26), 0)
    on(BLACK).rbox((0.12, 0.16, 0.02), (0.17, 1.2, 0.255), 0.008)
    for r in range(4):
        for c in range(3):
            on(ALU).rbox((0.02, 0.02, 0.008), (0.138 + c * 0.032, 1.255 - r * 0.034, 0.268), 0.002)
    on(BLACK).rbox((0.12, 0.015, 0.012), (-0.12, 1.03, 0.254), 0)
    on(BLACK).rbox((0.012, 0.05, 0.012), (0.08, 1.02, 0.254), 0)
    on(0x38c060).rbox((0.15, 0.03, 0.012), (0.16, 0.98, 0.254), 0.003)
    on(BLACK).rbox((0.24, 0.12, 0.012), (0, 0.8, 0.252), 0.01)
    on(0x8d9398).rbox((0.24, 0.09, 0.006), (0, 0.79, 0.26), 0.004)
    on(YELLOW).rbox((0.62, 0.22, 0.2), (0, 1.58, 0.1), 0.02)
    t.text(BLACK, front(0.2), 'KASSE', 0, 1.53, 0.13)
    return t.skins


def ring_column():
    """Dachstütze am Ringbahnsteig, y 0 bis 3,45; das Dach liegt auf der Gleisseite (-x) bis 3,0 m: Mast, geschwungener Arm, Lautsprecher, Kamera."""
    t = Teile()
    on = t.on
    C = 0x59616a
    on(C).rbox((0.3, 0.025, 0.3), (0, 0.012, 0), 0.006)
    for a in range(4):
        x, z = 0.11 * (1 if a % 2 else -1), 0.11 * (1 if a > 1 else -1)
        on(ALU).tube([(x, 0.02, z), (x, 0.045, z)], 0.015, seg=6)
    lathe(on(C), [(0.11, 0.025), (0.09, 0.06), (0.075, 0.12), (0.07, 0.2)], seg=12)
    on(C).tube([(0, 0.2, 0), (0, 2.5, 0)], 0.07, seg=12, caps=False)
    on(GREEN).tube([(0, 1.5, 0), (0, 1.62, 0)], 0.073, seg=12, caps=False)
    on(C).tube([(0, 2.5, 0), (-0.08, 2.95, 0), (-0.42, 3.24, 0), (-1.2, 3.42, 0), (-2.9, 3.51, 0)], lambda u: 0.07 - 0.032 * u, seg=8)
    on(C).tube([(0, 2.5, 0), (0.04, 3.1, 0), (0.2, 3.36, 0)], lambda u: 0.068 - 0.02 * u, seg=8)
    for x, y in ((-0.6, 3.4), (-1.6, 3.5), (-2.6, 3.54)):
        on(C).rbox((0.08, 0.05, 0.36), (x, y, 0), 0.008)
    on(0xd8dce0).tube([(-0.07, 2.62, 0.09), (-0.16, 2.58, 0.18)], lambda u: 0.035 + 0.045 * u, seg=10)
    on(0xd8dce0).rbox((0.16, 0.07, 0.07), (-0.14, 2.72, -0.1), 0.015)
    on(BLACK).tube([(-0.22, 2.715, -0.1), (-0.235, 2.71, -0.1)], 0.026, seg=8)
    return t.skins


def lift_door():
    """Aufzugportal an der Turmfläche z = 0 (Blick +z), y ab Schwelle: Edelstahlrahmen, zwei Glasflügel, Rufsäule, Anzeige, Schild, Licht."""
    t = Teile()
    on = t.on
    S = 0xc3c9d0
    for s in (-1, 1):
        on(S).rbox((0.14, 2.3, 0.12), (s * 0.72, 1.15, 0.05), 0.015)
        x = s * 0.33
        on(0x7d868e).rbox((0.62, 2.12, 0.025), (x, 1.07, 0.03), 0.006)
        on(0x9cc4d6).rbox((0.44, 1.5, 0.006), (x, 1.25, 0.046), 0)
        on(0xaeb4ba).rbox((0.5, 0.2, 0.008), (x, 0.17, 0.045), 0.002)
        on(BLACK).tube([(s * 0.05, 0.95, 0.06), (s * 0.05, 1.35, 0.06)], 0.012, seg=5)
    on(S).rbox((1.6, 0.3, 0.14), (0, 2.42, 0.05), 0.015)
    on(BLACK).rbox((0.34, 0.14, 0.012), (0, 2.42, 0.125), 0.004)
    on(0xf0a030).face([(-0.07, 2.385, 0.133), (0.07, 2.385, 0.133), (0, 2.46, 0.133)], (0, 0, 1))
    on('licht').rbox((1.3, 0.02, 0.1), (0, 2.262, 0.06), 0.003)
    on(0x8d9398).rbox((1.6, 0.02, 0.4), (0, 0.008, 0.2), 0.004)
    for k in range(5):
        on(0x5a6066).rbox((1.5, 0.006, 0.02), (0, 0.02, 0.08 + k * 0.06), 0)
    on(S).tube([(1.02, 0, 0.35), (1.02, 1.0, 0.35)], 0.055, seg=12)
    on(BLACK).rbox((0.13, 0.26, 0.05), (1.02, 1.08, 0.36), 0.012)
    on(0xe8eaec).tube([(1.02, 1.13, 0.38), (1.02, 1.13, 0.395)], 0.03, seg=12)
    on(0x3f8fd0).tube([(1.02, 1.04, 0.38), (1.02, 1.04, 0.392)], 0.024, seg=10)
    on(0x2a62b0).rbox((0.36, 0.36, 0.02), (-1.0, 1.95, 0.03), 0.006)
    on(WHITE).face([(-1.1, 1.82, 0.042), (-0.9, 1.82, 0.042), (-0.9, 1.98, 0.042), (-1.1, 1.98, 0.042)], (0, 0, 1))
    for s, d in ((-0.05, 1), (0.05, -1)):
        on(WHITE).face([(-1.0 + s - 0.035, 2.035 - d * 0.03, 0.042), (-1.0 + s + 0.035, 2.035 - d * 0.03, 0.042), (-1.0 + s, 2.035 + d * 0.04, 0.042)], (0, 0, 1))
    return t.skins


def glass_wall():
    """Glasrückwand 4 m entlang z um x = 0, y 0,1 bis 1,35: Pfosten, Punkthalter, Handlauf, zwei Scheiben mit Streifenmuster."""
    t = Teile()
    on = t.on
    for z in (-1.97, 0, 1.97):
        on(0x59616a).rbox((0.05, 1.3, 0.06), (0.03, 0.65, z), 0.01)
        on(0x59616a).rbox((0.12, 0.02, 0.14), (0.03, 0.01, z), 0.004)
    for s in (-1, 1):
        z = s * 0.985
        on(0x9cc4d6).rbox((0.012, 1.1, 1.84), (-0.02, 0.7, z), 0.003)
        for y in (0.98, 1.08):
            on(0xeef4f6).rbox((0.004, 0.05, 1.8), (-0.028, y, z), 0)
        for zz in (z - 0.84, z + 0.84):
            for y in (0.35, 1.08):
                on(ALU).tube([(-0.035, y, zz), (0.02, y, zz)], 0.022, seg=8)
    on(ALU).tube([(-0.0, 1.32, -2.0), (-0.0, 1.32, 2.0)], 0.032, seg=8)
    return t.skins


MODELS = {
    'Radstopper': stop, 'Deckenleuchte': lamp, 'Sprinklerrohr': pipe, 'Dachmast': mast, 'Hoehenbegrenzung': portal, 'Parkschranke': gate, 'Feuerloescher': extinguisher, 'Fluchtwegschild': exit_sign,
    'Kassenautomat': cashier, 'Ringstuetze': ring_column, 'Aufzugportal': lift_door, 'Ringglaswand': glass_wall,
}


def main():
    sc = scene()
    models = {}
    for name, build in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 4000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('DECK_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'world', 'deck.bin'))
    print('DECK', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
