"""Modelliert Einsatzmittel von Rettungsdienst, Polizei und Feuerwehr und schreibt src/traffic/gear.bin.

Aufruf:  blender -b --factory-startup -P scripts/blender/einsatz.py
Maße und Ursprünge wie die einfachen Teile, die sie ersetzen (`traffic/stretcher.ts`, `npc/roadblockDecor.ts`, `npc/spikeStrips.ts`).
"""
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import absperrung  # noqa: E402
import spurensicherung  # noqa: E402
from autos import TAU, export, make, scene  # noqa: E402
from baustelle import beam  # noqa: E402
from karosserie import Teile  # noqa: E402
from moebel import lathe  # noqa: E402

DARK, BLACK, STEEL, ALU, WHITE = 0x34383d, 0x17181a, 0x8f969c, 0xb8bec6, 0xf2f2f0
T, T2 = 'stoff', 'stoff2'


def bed():
    """Liegefläche der Trage, Kopf +z, 2,0 x 0,62 m: Polster in drei Teilen, Kissen, Gurte mit Schnallen, Seitenbügel, Griffe."""
    t = Teile()
    on = t.on
    for z, l in ((-0.62, 0.68), (0.06, 0.64), (0.67, 0.56)):
        on(T).rbox((0.55, 0.09, l - 0.02), (0, 0.055, z), 0.028)
        on(T2).tube([(-0.272, 0.07, z - l / 2 + 0.03), (-0.272, 0.07, z + l / 2 - 0.03)], 0.008, seg=4)
        on(T2).tube([(0.272, 0.07, z - l / 2 + 0.03), (0.272, 0.07, z + l / 2 - 0.03)], 0.008, seg=4)
    on(WHITE).rbox((0.46, 0.09, 0.3), (0, 0.135, 0.73), 0.035)
    for z in (-0.6, -0.05, 0.4):
        on(BLACK).rbox((0.57, 0.012, 0.05), (0, 0.104, z), 0.004)
        for s in (-1, 1):
            on(BLACK).rbox((0.012, 0.1, 0.05), (s * 0.284, 0.055, z), 0.004)
        on(0xc4c8cc).rbox((0.07, 0.016, 0.06), (0.06, 0.112, z), 0.005)
        on(0xc4281c).rbox((0.024, 0.006, 0.03), (0.06, 0.122, z), 0)
    for s in (-1, 1):
        x = s * 0.31
        on(ALU).tube([(x, 0.02, -1.0), (x, 0.02, 1.0)], 0.02, seg=8)
        pts = [(x, 0.03, -0.42), (x * 1.03, 0.2, -0.38), (x * 1.03, 0.22, -0.3), (x * 1.03, 0.22, 0.3), (x * 1.03, 0.2, 0.38), (x, 0.03, 0.42)]
        on(ALU).tube(pts, 0.012, seg=6)
        for z in (-0.13, 0.13):
            on(ALU).tube([(x, 0.03, z), (x * 1.03, 0.22, z)], 0.009, seg=5)
        for e in (-1, 1):  # Griffe
            on(ALU).tube([(x, 0.02, e * 0.98), (x * 0.92, 0.03, e * 1.06)], 0.018, seg=6)
            on(BLACK).tube([(x * 0.9, 0.03, e * 1.06), (x * 0.45, 0.03, e * 1.075)], 0.02, seg=6)
    for z in (-1.0, -0.45, 0.35, 1.0):
        on(ALU).tube([(-0.31, 0.02, z), (0.31, 0.02, z)], 0.015, seg=6)
    on(0xe87a20).rbox((0.012, 0.09, 0.2), (0.3, -0.03, -0.72), 0.004)
    on(DARK).tube([(0.2, 0.02, 0.98), (0.2, 0.42, 1.03), (0.2, 0.46, 0.98)], 0.009, seg=5)  # Infusionsständer
    on(0xd8e6ea).rbox((0.07, 0.12, 0.03), (0.2, 0.39, 0.97), 0.012)
    return t.skins


def bed_legs():
    """Scherengestell, Höhe 1 um y = 0; das Spiel streckt es auf die Beinhöhe."""
    t = Teile()
    on = t.on
    for s in (-1, 1):
        x = s * 0.25
        for x1, a, b in ((x, -0.7, 0.62), (x * 0.88, 0.7, -0.62)):
            beam(on(ALU), (x1, -0.5, a), (x1, 0.5, b), 0.022, 0.034)
        on(DARK).tube([(x * 0.82, 0, 0.0), (x * 1.08, 0, 0.0)], 0.022, seg=8)
        on(ALU).tube([(x, -0.5, -0.72), (x, -0.5, 0.72)], 0.016, seg=6)
    for z in (-0.7, 0.7):
        on(ALU).tube([(-0.25, -0.5, z), (0.25, -0.5, z)], 0.014, seg=6)
    return t.skins


def bed_wheels():
    """Vier Lenkrollen mit Gabel und Bremshebel."""
    t = Teile()
    on = t.on
    for sx in (-1, 1):
        for z in (-0.7, 0.7):
            x = sx * 0.24
            on(BLACK).tube([(x - 0.018, 0.06, z), (x + 0.018, 0.06, z)], 0.06, seg=14)
            on(0x9aa0a6).tube([(x - 0.02, 0.06, z), (x + 0.02, 0.06, z)], 0.032, seg=10)
            for e in (-1, 1):
                on(STEEL).rbox((0.007, 0.075, 0.032), (x + e * 0.027, 0.088, z), 0)
            on(STEEL).rbox((0.066, 0.012, 0.05), (x, 0.125, z), 0.003)
            on(0xc4281c).rbox((0.03, 0.01, 0.05), (x, 0.13, z - 0.045), 0.003)
    return t.skins


def cover():
    """Abdecktuch über einem Liegenden, 0,82 x 0,34 x 2,0 m um den Ursprung, Kopf +z: Körperform, Falten, aufliegender Saum."""
    t = Teile()
    rnd = random.Random(5)
    nx, nz = 14, 22
    ph = [rnd.uniform(0, TAU) for _ in range(6)]

    def h(x, z):
        body = 0.0
        for cz, cx, rx, rz, a in ((0.8, 0, 0.13, 0.15, 0.27), (0.35, 0, 0.27, 0.32, 0.25), (-0.12, 0, 0.23, 0.32, 0.22), (-0.55, 0.1, 0.11, 0.5, 0.16), (-0.55, -0.1, 0.11, 0.5, 0.16), (-0.83, 0.09, 0.15, 0.14, 0.22), (-0.83, -0.09, 0.15, 0.14, 0.22)):
            body = max(body, a * max(0, 1 - ((x - cx) / rx) ** 4 * 0.35 - abs((x - cx) / rx) ** 2 * 0.3 - ((z - cz) / rz) ** 2 * 0.45))
        fold = 0.012 * math.sin(x * 21 + z * 6 + ph[0]) + 0.01 * math.sin(z * 17 - x * 9 + ph[1])
        return max(0.012, body + 0.02 + fold * (0.5 + body * 3))
    rows = []
    for j in range(nz + 1):
        v = -1 + 2 * j / nz
        row = []
        for i in range(nx + 1):
            u = -1 + 2 * i / nx
            edge = max(abs(u), abs(v))
            x = 0.41 * u * (1 - 0.03 * math.sin(v * 9 + ph[2])) + (0.008 * math.sin(v * 25) if abs(u) == 1 else 0)
            z = 1.0 * v * (1 - 0.012 * math.sin(u * 7 + ph[3]))
            row.append((x, -0.17 + (h(x, z) if edge < 0.999 else 0.0), z))
        rows.append(row)
    t.on(T).grid(rows, lambda p: (p[0] * 0.2, 1, p[2] * 0.05))
    return t.skins


def foot():
    """Fußplatte aus Recyclinggummi 0,3 (x) x 0,75 (z) x 0,1 m mit Griffmulden und Pfostenaufnahme."""
    t = Teile()
    on = t.on
    R = 0x26282b
    rows = []
    for y, w, d in ((0.0, 0.15, 0.375), (0.06, 0.15, 0.375), (0.1, 0.125, 0.35)):
        c = 0.04
        rows.append([(-w, y, -d + c), (-w + c, y, -d), (w - c, y, -d), (w, y, -d + c), (w, y, d - c), (w - c, y, d), (-w + c, y, d), (-w, y, d - c), (-w, y, -d + c)])
    on(R).grid(rows, lambda p: (p[0], 0, p[2]))
    on(R).face(rows[-1][:-1], (0, 1, 0))
    for z in (-0.25, 0.25):
        on(BLACK).rbox((0.13, 0.004, 0.05), (0, 0.101, z), 0)
        on(0xd8a818).rbox((0.2, 0.004, 0.02), (0, 0.101, z * 1.24), 0)
    on(BLACK).rbox((0.1, 0.03, 0.1), (0, 0.112, 0), 0.006)
    return t.skins


def lamp_body():
    """Gehäuse der Warnleuchte 0,15 x 0,12 m, Fuß bei y = 0; die Leuchte (r 0,075, y 0,05 bis 0,22) setzt das Spiel."""
    t = Teile()
    on = t.on
    on(0xd8a818).rbox((0.16, 0.1, 0.09), (0, 0.0, 0), 0.02)
    on(DARK).rbox((0.05, 0.05, 0.01), (0, 0.0, 0.048), 0.004)
    lathe(on(DARK), [(0.06, 0.05), (0.082, 0.055), (0.082, 0.07), (0.07, 0.075)], seg=12)
    on(BLACK).tube([(-0.055, 0.05, 0), (-0.09, 0.14, 0), (-0.075, 0.24, 0), (0, 0.27, 0), (0.075, 0.24, 0), (0.09, 0.14, 0), (0.055, 0.05, 0)], 0.008, seg=5)
    return t.skins


def bags():
    """Zwei Sandsäcke übereinander, 0,56 (x) x 0,38 (y) x 0,55 (z) m, mit zugebundenen Zipfeln."""
    t = Teile()
    on = t.on
    for k, (y, tilt) in enumerate(((0.095, 0.0), (0.285, 0.04))):
        rows = []
        n = 12
        for u, w, h in ((-0.285, 0.2, 0.03), (-0.26, 0.245, 0.07), (-0.13, 0.265, 0.098), (0.02, 0.27, 0.102), (0.15, 0.262, 0.096), (0.24, 0.23, 0.066), (0.275, 0.12, 0.03)):
            rows.append([(u, y + tilt * u + h * math.copysign(abs(math.sin(a)) ** 0.7, math.sin(a)), w * math.copysign(abs(math.cos(a)) ** 0.7, math.cos(a))) for a in [j / n * TAU for j in range(n + 1)]])
        m = T if k == 0 else 0x857750
        on(m).grid(rows, lambda p, y=y: (p[0] * 0.3, p[1] - y, p[2]))
        on(m).face(rows[0][:-1], (-1, 0, 0))
        on(m).face(rows[-1][:-1], (1, 0, 0))
        on(0x4f482f).tube([(-0.25, y + 0.066, -0.2), (-0.255, y + 0.075, 0), (-0.25, y + 0.066, 0.2)], 0.007, seg=4)
    return t.skins


def flare():
    """Signalfackel auf der Straße, Hülse entlang x mit Standbügel; die Flamme setzt das Spiel bei x = 0."""
    t = Teile()
    on = t.on
    on(0xc4281c).tube([(-0.34, 0.03, 0), (-0.06, 0.05, 0)], 0.02, seg=8)
    on(WHITE).tube([(-0.24, 0.037, 0), (-0.16, 0.043, 0)], 0.0215, seg=8, caps=False)
    on(0x4a4038).tube([(-0.06, 0.05, 0), (0.0, 0.054, 0)], 0.017, seg=8)
    lathe(on(0xff8a3a), [(0.0, 0.05), (0.02, 0.058), (0.012, 0.085), (0.0, 0.11)], seg=6)
    on(STEEL).tube([(-0.1, 0.0, -0.07), (-0.1, 0.045, 0), (-0.1, 0.0, 0.07)], 0.005, seg=4)
    return t.skins


def strip():
    """Nagelsperre 7,5 x 0,5 m entlang x: Scherengitter aus Flachstahl, hohle Dorne in zwei Reihen, Gelenke, Endgriffe."""
    t = Teile()
    on = t.on
    n, L = 25, 7.5
    d = L / n
    for k in range(n):
        x = -L / 2 + k * d
        for s in (-1, 1):
            beam(on(0x2c3034 if s > 0 else 0x3a3f44), (x, 0.022 + 0.008 * s, -0.21 * s), (x + d, 0.022 + 0.008 * s, 0.21 * s), 0.034, 0.008)
        on(STEEL).tube([(x + d / 2, 0.008, 0), (x + d / 2, 0.04, 0)], 0.017, seg=6)
    for k in range(n + 1):
        x = -L / 2 + k * d
        for z in (-0.21, 0.21):
            on(0x2c3034).tube([(x, 0.0, z), (x, 0.05, z)], 0.026, seg=6)
            on(0xc4c9cf).tube([(x, 0.05, z), (x + 0.012 * (1 if k % 2 else -1), 0.2, z)], lambda u: 0.015 * (1 - u) + 0.002, seg=5)
        if k < n:
            on(0xc4c9cf).tube([(x + d / 2, 0.04, 0), (x + d / 2, 0.19, 0)], lambda u: 0.014 * (1 - u) + 0.002, seg=5)
    for s in (-1, 1):
        x = s * L / 2
        on(0xd8a818).tube([(x, 0.03, -0.21), (x + s * 0.1, 0.03, -0.12), (x + s * 0.1, 0.03, 0.12), (x, 0.03, 0.21)], 0.016, seg=6)
    return t.skins


def strip_roll():
    """Zusammengefaltete Nagelsperre in der Hand, 0,55 m entlang y: Gitterpaket, Dornspitzen, Gurte, Griff."""
    t = Teile()
    on = t.on
    for k in range(9):
        x = -0.088 + k * 0.022
        on(0x2c3034 if k % 2 else 0x3a3f44).rbox((0.012, 0.52, 0.15), (x, 0, 0), 0)
    for k in range(5):
        for y in (-0.2, 0.0, 0.2):
            x = -0.088 + k * 0.044
            on(0xc4c9cf).tube([(x, y, 0.075), (x, y, 0.13)], lambda u: 0.011 * (1 - u) + 0.002, seg=5)
    for y in (-0.17, 0.17):
        on(0xd8a818).rbox((0.21, 0.035, 0.17), (0, y, 0), 0.006)
    on(BLACK).tube([(0, 0.09, -0.075), (0, 0.08, -0.12), (0, -0.08, -0.12), (0, -0.09, -0.075)], 0.013, seg=6)
    return t.skins


def nozzle():
    """Hohlstrahlrohr 0,6 m entlang z (Strahl nach +z): Pistolengriff, Schaltbügel, Kupplung, Gummikranz."""
    t = Teile()
    on = t.on
    R = 0xb02a1c
    on(STEEL).tube([(0, 0, -0.3), (0, 0, -0.22)], 0.058, seg=12)
    for k in range(4):
        a = k / 4 * TAU
        on(STEEL).rbox((0.03, 0.03, 0.05), (0.058 * math.cos(a), 0.058 * math.sin(a), -0.26), 0.006)
    on(DARK).tube([(0, 0, -0.22), (0, 0, 0.06)], 0.042, seg=12)
    on(R).tube([(0, 0, -0.1), (0, 0, -0.02)], 0.052, seg=12)
    on(R).tube([(0, 0, 0.06), (0, 0, 0.2)], lambda u: 0.05 + 0.018 * u, seg=14)
    for k in range(10):
        a = k / 10 * TAU
        on(BLACK).rbox((0.018, 0.018, 0.09), (0.066 * math.cos(a), 0.066 * math.sin(a), 0.14), 0.004)
    on(BLACK).tube([(0, 0, 0.2), (0, 0, 0.3)], 0.07, seg=14)
    on(0xd8c84a).tube([(0, 0, 0.24), (0, 0, 0.256)], 0.0715, seg=14, caps=False)
    on(STEEL).tube([(0, 0, 0.301), (0, 0, 0.303)], 0.045, seg=12)
    beam(on(BLACK), (0, -0.03, -0.1), (0, -0.17, -0.14), 0.035, 0.05)
    on(STEEL).tube([(-0.055, 0.0, -0.04), (-0.058, 0.09, -0.12), (0.058, 0.09, -0.12), (0.055, 0.0, -0.04)], 0.01, seg=6)
    return t.skins


def camera():
    """Spiegelreflexkamera der Spurensicherung, Objektiv nach +z."""
    t = Teile()
    on = t.on
    on(BLACK).rbox((0.15, 0.1, 0.06), (0, 0, 0), 0.014)
    on(0x222427).rbox((0.04, 0.11, 0.08), (-0.06, 0, 0.005), 0.014)
    on(BLACK).rbox((0.06, 0.035, 0.055), (0.005, 0.062, 0), 0.012)
    on(0x222427).tube([(0.01, -0.005, 0.025), (0.01, -0.005, 0.1)], 0.036, seg=14)
    on(0x3a3f44).tube([(0.01, -0.005, 0.06), (0.01, -0.005, 0.08)], 0.039, seg=14)
    on(0x3f5a78).tube([(0.01, -0.005, 0.1), (0.01, -0.005, 0.102)], 0.028, seg=12)
    on(BLACK).rbox((0.07, 0.05, 0.05), (0.005, 0.105, 0.005), 0.01)
    on(0xe8ecef).rbox((0.056, 0.034, 0.006), (0.005, 0.107, 0.031), 0.002)
    on(0x5a86a0).rbox((0.07, 0.05, 0.004), (0.02, -0.005, -0.031), 0)
    on(0xc4281c).tube([(-0.06, 0.055, 0.01), (-0.06, 0.063, 0.01)], 0.009, seg=8)
    return t.skins


def helm():
    """Feuerwehrhelm im Raum der Figur (Kopfmitte y = 1,55, Blick nach +z): helle Schale mit umlaufendem Rand, roter Streifen, Visier, Nackenschutz."""
    b = Teile()
    n = 18

    def ring(y, rx, rz, dz=0.0, von=0.0, bis=math.tau, k=n):
        return [(math.sin(von + (bis - von) * i / k) * rx, y, 0.004 + dz + math.cos(von + (bis - von) * i / k) * rz) for i in range(k + 1)]

    def band(mat, a, c, nach=1):
        for i in range(len(a) - 1):
            m = [sum(p[q] for p in (a[i], a[i + 1], c[i], c[i + 1])) / 4 for q in range(3)]
            b.on(mat).face([a[i], a[i + 1], c[i + 1], c[i]], (m[0] * nach, (m[1] - 1.56) * nach, m[2] * nach))
    lagen = [(1.572, 0.128, 0.146, 0.0), (1.578, 0.146, 0.172, -0.004), (1.588, 0.146, 0.172, -0.004), (1.598, 0.128, 0.146, 0.0), (1.64, 0.122, 0.139, 0.0), (1.68, 0.1, 0.115, 0.0), (1.704, 0.066, 0.076, 0.0), (1.714, 0.026, 0.03, 0.0), (1.715, 0.001, 0.001, 0.0)]
    ringe = [ring(*l) for l in lagen]
    for a, c in zip(ringe, ringe[1:]):
        band(0xe3e6c4, a, c)
    band(0xb8281c, ring(1.604, 0.1292, 0.1472), ring(1.614, 0.1282, 0.1462))
    # Kamm von der Stirn zum Nacken
    kamm = [(0.0, 1.55 + 0.169 * math.cos(w), 0.004 + 0.146 * math.sin(w)) for w in [x * 0.2 for x in range(-5, 6)]]
    b.on(0xd6d9b6).tube(kamm, 0.009, seg=6)
    # hochgeklapptes Visier an der Stirn, Kinnriemen, Nackenschutz
    band(0x59636a, ring(1.606, 0.136, 0.158, 0, -1.0, 1.0, 10), ring(1.662, 0.128, 0.144, 0, -1.0, 1.0, 10))
    band(0x1b1f28, ring(1.45, 0.13, 0.142, -0.01, 1.75, math.tau - 1.75, 12), ring(1.574, 0.127, 0.145, 0, 1.75, math.tau - 1.75, 12))
    band(0x1b1f28, ring(1.45, 0.126, 0.138, -0.01, 1.75, math.tau - 1.75, 12), ring(1.574, 0.123, 0.141, 0, 1.75, math.tau - 1.75, 12), -1)
    for e in (-1, 1):
        b.on(0x22262c).tube([(e * 0.118, 1.575, 0.02), (e * 0.088, 1.49, 0.045), (0.0, 1.434, 0.07)], 0.006, seg=5)
    return b.skins


MODELS = {
    'Trage-Liege': bed, 'Trage-Beine': bed_legs, 'Trage-Rollen': bed_wheels, 'Abdecktuch': cover, 'Fussplatte': foot, 'Warnleuchte': lamp_body, 'Sandsackpaar': bags, 'Fackel': flare,
    'Nagelsperre': strip, 'Nagelsperre-gefaltet': strip_roll, 'Strahlrohr': nozzle, 'Fotokamera': camera, 'Feuerwehrhelm': helm,
    **absperrung.MODELS,
    **spurensicherung.MODELS,
}


def main():
    sc = scene()
    models = {}
    for name, build in MODELS.items():
        skins = build()
        models[name] = ({'plates': [], 'seat': [0, 0, 0, 0], 'sign': False, 'style': '', 'scale': 4000}, {mat: make(sc, f'{name}_{mat}', s) for mat, s in skins.items()})
    path = os.environ.get('GEAR_OUT') or os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'traffic', 'gear.bin'))
    print('GEAR', export(models, path))
    for n, (_, objs) in models.items():
        co = [v.co for o in objs.values() for v in o.data.vertices]
        box = [(min(c[i] for c in co), max(c[i] for c in co)) for i in (0, 2, 1)]
        print('MASS', n, sum(len(p.vertices) - 2 for o in objs.values() for p in o.data.polygons), ' '.join(f'{a:.2f}..{b:.2f}' for a, b in box))


if __name__ == '__main__':
    main()
