"""Denkmäler und Kunstwerke der Rheinaue nach Fotos und dem amtlichen Luftbild. Jedes Modell liegt genordet um seinen Standort (x nach Osten,
z nach Süden, y = 0 auf der Bodenhöhe aus `ORT`); `aue.ts` stellt sie mit denselben Werten auf."""
import math
import random

from mathutils import Vector

import bonn_garten as Q
from autos import TAU, lerp
from bauwerk import Bau, lit, schrift
from bonn_gelaende import boden

# Standort und Bodenhöhe; dieselben Zahlen stehen in `src/bonn/aue.ts`
ORT = {'totem': (-7735.0, 1994.0, 11.42), 'bismarck': (-7405.2, 1741.1, 4.84), 'krieg': (-7593.0, 1678.0, 4.34), 'kugel': (-7993.0, 1512.0, 5.08), 'frauen': (-7896.6, 1812.4, 8.36),
       'blind': (-7674.25, 2041.5, 11.8), 'beethoven': (-7265.0, 2352.0, 19.25), 'kreuz': (-7048.0, 1988.0, 6.87), 'wald': (-8117.0, 1451.0, 4.69), 'findling': (-7125.0, 2658.0, 18.49),
       'mammut': (-7707.0, 1838.0, 7.8), 'uhr': (-7518.6, 1845.3, 5.0), 'semikolon': (-7731.0, 1823.0, 7.86)}
BRONZE, STAHL, BETON = 0x4d4f48, 0xb4b9bc, 0xb5afa0


def ort(name):
    """Bodenhöhe um einen Standort im Modellmaß."""
    x0, z0, y0 = ORT[name]
    return lambda x, z: boden(x0 + x, z0 + z) - y0


def steller(x, y, z, dreh=0.0, k=1.0):
    """Eigenes Maß → Modell: um `dreh` gedreht (0 = Blick nach +z), k-fach."""
    c, s = math.cos(dreh), math.sin(dreh)
    return lambda a, v, d: (x + (a * c + d * s) * k, y + v * k, z + (-a * s + d * c) * k)


def stufen(*r):
    """Halbmesser, die sich gleichmäßig über einen Pfad verteilen."""
    n = len(r) - 1
    return lambda t: lerp(r[min(n - 1, int(t * n))], r[min(n - 1, int(t * n)) + 1], t * n - min(n - 1, int(t * n)))


def ringe(s, st, n=12, zu=True):
    """Körper aus waagerechten Ellipsen (Mitte x, y, z, rx, rz) von unten nach oben."""
    s.grid([[(x + a * math.cos(i / n * TAU), y, z + c * math.sin(i / n * TAU)) for i in range(n + 1)] for x, y, z, a, c in st], lambda p: (p[0] - st[0][0], 1e-3, p[2] - sum(q[2] for q in st) / len(st)))
    if zu:
        x, y, z, a, c = st[-1]
        s.face([(x + a * math.cos(i / n * TAU), y, z + c * math.sin(i / n * TAU)) for i in range(n)], (0, 1, 0))


def mauer(on, mat, kappe, pts, H, h, d=0.36, zu=False, unten=0.5):
    """Mauer mit Deckplatten entlang eines Linienzugs [(x, z)]; die Krone liegt `h` über dem höchsten Punkt des Bodens."""
    p = [Vector((a, b)) for a, b in pts]
    n = len(p)
    y1 = max(H(a, b) for a, b in pts) + h
    def quer(i):
        a, b = (p[i - 1], p[(i + 1) % n]) if zu else (p[max(0, i - 1)], p[min(n - 1, i + 1)])
        t = (b - a).normalized()
        return Vector((-t.y, t.x))
    P = lambda i, s, y: (p[i].x + quer(i).x * s, y, p[i].y + quer(i).y * s)
    for i in range(n if zu else n - 1):
        j = (i + 1) % n
        q = quer(i)
        for s in (-1, 1):
            on(mat).face([P(i, s * d / 2, H(*pts[i]) - unten), P(j, s * d / 2, H(*pts[j]) - unten), P(j, s * d / 2, y1), P(i, s * d / 2, y1)], (q.x * s, 0, q.y * s))
            on(kappe).face([P(i, s * (d / 2 + 0.05), y1 - 0.02), P(j, s * (d / 2 + 0.05), y1 - 0.02), P(j, s * (d / 2 + 0.05), y1 + 0.12), P(i, s * (d / 2 + 0.05), y1 + 0.12)], (q.x * s, 0, q.y * s))
        on(kappe).face([P(i, -d / 2 - 0.05, y1 + 0.12), P(j, -d / 2 - 0.05, y1 + 0.12), P(j, d / 2 + 0.05, y1 + 0.12), P(i, d / 2 + 0.05, y1 + 0.12)], (0, 1, 0))
    if not zu:
        for i, k in ((0, 1), (n - 1, n - 2)):
            t = p[i] - p[k]
            on(mat).face([P(i, -d / 2, H(*pts[i]) - unten), P(i, d / 2, H(*pts[i]) - unten), P(i, d / 2, y1), P(i, -d / 2, y1)], (t.x, 0, t.y))
            on(kappe).face([P(i, -d / 2 - 0.05, y1 - 0.02), P(i, d / 2 + 0.05, y1 - 0.02), P(i, d / 2 + 0.05, y1 + 0.12), P(i, -d / 2 - 0.05, y1 + 0.12)], (t.x, 0, t.y))
    return y1


# ---------------------------------------------------------------- Wappenpfahl

def totem():
    """Wappenpfahl von Tony Hunt (1979): unten Häuptling mit Kupferschild, darüber Willkommensfigur zwischen den Leibern der Schlange, oben der Rabe."""
    b = Bau()
    on = b.on
    SCHW, ROT, GRAU, WEISS, GELB, HOLZ, KUPFER = 0x2f3130, 0x743b30, 0x8d8c7b, 0xcdc6b2, 0xbf8b3c, lit('holz', 0x6a4c39), 0xa55f3a
    b.quader(lit('fels', 0xa6a196), -0.75, 0.75, -0.3, 0.72, -0.75, 0.75)
    b.quader(0xc3c8ca, -0.34, 0.34, 0.2, 0.62, 0.75, 0.77)
    for k in range(7):
        b.quader(0x4a4e50, -0.28, 0.28 - 0.09 * (k % 3), 0.255 + k * 0.048, 0.275 + k * 0.048, 0.77, 0.774)
    # Stamm: nach oben schlanker, hinten flach
    R = lambda y: lerp(0.47, 0.37, y / 8.4)
    def stamm(mat, y0, y1, d=0.0):
        rows = [[((R(y) + d) * math.cos(a), y, (R(y) + d) * math.sin(a) * (1 if math.sin(a) > 0 else 0.55)) for a in (i / 18 * TAU for i in range(19))] for y in (y0, (y0 + y1) / 2, y1)]
        on(mat).grid(rows, lambda p: (p[0], 0, p[2]))
        for r, s in ((rows[0], -1), (rows[-1], 1)):
            on(mat).face(r[:-1], (0, s, 0))
    ei = lambda mat, x, y, z, rx, ry, rz, nu=10, nv=6: on(mat).ellipsoid((x, y, z), (rx, ry, rz), nu, nv)
    def auge(x, y, z, g, s, iris=SCHW):  # Formlinien-Auge: helle Mandel mit dunklem Kern und Rand
        ei(SCHW, x, y, z - 0.012, g * 1.35, g * 0.86, 0.05, 12, 5)
        ei(WEISS, x, y, z + 0.012, g * 1.08, g * 0.62, 0.05, 12, 5)
        ei(iris, x - s * g * 0.1, y, z + 0.034, g * 0.5, g * 0.5, 0.04, 8, 5)
    def braue(mat, y, z, br, h):
        for s in (-1, 1):
            on(mat).tube([(s * 0.05, y - h * 0.4, z), (s * br * 0.5, y + h * 0.35, z - 0.01), (s * br, y, z - 0.13), (s * br * 1.08, y - h, z - 0.22)], stufen(0.03, 0.05, 0.045, 0.03), 6)
    stamm(SCHW, 0.72, 1.1)
    # Häuptling: gestreifte Beine, Rumpf, graue Hände am Kupferschild
    stamm(ROT, 1.1, 2.62)
    for s in (-1, 1):
        ei(ROT, s * 0.24, 1.38, 0.36, 0.17, 0.34, 0.15)
        for k in range(4):
            on(WEISS).tube([(s * 0.24 + 0.172 * math.cos(v) * math.sin(w), 1.38 + 0.344 * math.sin(v), 0.36 + 0.153 * math.cos(v) * math.cos(w)) for w, v in ((-1.0 + q * 0.25, -0.7 + k * 0.42 + 0.22 * math.cos((-1.0 + q * 0.25) * 1.4)) for q in range(9))], 0.016, 4)
        on(SCHW).tube([(s * 0.44, 2.55, 0.05), (s * 0.5, 2.15, 0.12), (s * 0.44, 1.82, 0.3)], stufen(0.11, 0.1, 0.08), 7)
        ei(GRAU, s * 0.2, 2.02, 0.5, 0.19, 0.15, 0.07)
        for k in range(4):
            on(GRAU).tube([(s * 0.33, 1.93 + k * 0.07, 0.49), (s * 0.18, 1.93 + k * 0.07, 0.56), (s * 0.03, 1.94 + k * 0.066, 0.54)], 0.034, 6)
    on(KUPFER).face([(-0.24, 2.36, 0.49), (0.24, 2.36, 0.49), (0.17, 2.12, 0.5), (0.17, 1.66, 0.52), (-0.17, 1.66, 0.52), (-0.17, 2.12, 0.5)], (0, 0, 1))
    for u in (-0.012, 0.012):
        on(SCHW).tube([(u, 1.68, 0.525), (u, 2.1, 0.51)], 0.012, 4)
    # großes Gesicht: schwarz mit roten Lippen
    stamm(SCHW, 2.6, 3.62, 0.03)
    ei(ROT, 0, 2.78, 0.47, 0.27, 0.1, 0.1)
    ei(SCHW, 0, 2.785, 0.535, 0.2, 0.03, 0.05)
    ei(GRAU, 0, 3.02, 0.52, 0.1, 0.17, 0.1)
    for s in (-1, 1):
        ei(GRAU, s * 0.085, 2.95, 0.53, 0.06, 0.05, 0.06, 8, 5)
        ei(0x5b7267, s * 0.27, 2.98, 0.4, 0.13, 0.17, 0.08)
        auge(s * 0.2, 3.2, 0.455, 0.105, s)
        on(ROT).tube([(s * 0.46, 2.7, 0.12), (s * 0.5, 3.05, 0.12), (s * 0.45, 3.45, 0.1)], stufen(0.05, 0.08, 0.05), 6)
    braue(SCHW, 3.4, 0.5, 0.38, 0.12)
    # kleines Gesicht in der Kopfbedeckung
    stamm(ROT, 3.6, 4.12, 0.05)
    b.quader(SCHW, -0.17, 0.17, 3.68, 4.02, 0.4, 0.475)
    ei(ROT, 0, 3.76, 0.48, 0.1, 0.035, 0.03, 8, 4)
    for s in (-1, 1):
        ei(WEISS, s * 0.075, 3.9, 0.475, 0.05, 0.035, 0.025, 8, 4)
        ei(ROT, s * 0.32, 3.87, 0.33, 0.1, 0.2, 0.1)
    # Schlange: Gesicht mit gelben Augenfeldern, ihre Leiber rahmen die Figur darüber
    stamm(SCHW, 4.1, 4.72, 0.06)
    ei(ROT, 0, 4.22, 0.5, 0.24, 0.07, 0.09)
    on(ROT).tube([(0, 4.5, 0.46), (0, 4.42, 0.58), (0, 4.28, 0.6)], stufen(0.07, 0.08, 0.05), 7)
    for s in (-1, 1):
        ei(GELB, s * 0.24, 4.45, 0.42, 0.17, 0.12, 0.07)
        auge(s * 0.23, 4.46, 0.47, 0.09, s)
        on(GELB).tube([(s * 0.42, 4.2, 0.25), (s * 0.5, 4.5, 0.16), (s * 0.44, 4.74, 0.1)], 0.045, 6)
        rows = []
        for k in range(9):  # gezahnter Leib seitlich
            y = 4.72 + k * 0.265
            rows.append([(s * (0.3 + 0.03 * math.sin(k)), y, 0.3), (s * 0.47, y, 0.26), (s * 0.5, y, 0.02), (s * 0.4, y, -0.14)])
        on(SCHW).grid(rows, (s, 0, 0.6))
        on(SCHW).face(rows[-1], (0, 1, 0))
        for k in range(9):
            y = 4.78 + k * 0.23
            on(ROT if k % 2 else GELB).tube([(s * 0.33, y, 0.3), (s * 0.48, y + 0.02, 0.24)], 0.035, 5)
    braue(SCHW, 4.62, 0.47, 0.36, 0.1)
    # Willkommensfigur, dunkles Holz, Hände nach vorn gestreckt
    stamm(HOLZ, 4.7, 6.9, -0.12)
    f = on(HOLZ)
    for s in (-1, 1):
        f.tube([(s * 0.13, 4.76, 0.34), (s * 0.13, 5.08, 0.34), (s * 0.14, 5.3, 0.42), (s * 0.12, 5.72, 0.28)], stufen(0.07, 0.085, 0.1, 0.13), 8)
        ei(GRAU, s * 0.13, 4.77, 0.44, 0.08, 0.05, 0.14, 8, 5)
        f.tube([(s * 0.25, 6.38, 0.2), (s * 0.31, 6.08, 0.32), (s * 0.27, 6.0, 0.62), (s * 0.24, 6.04, 0.86)], stufen(0.09, 0.08, 0.065, 0.045), 7)
        ei(HOLZ, s * 0.24, 6.1, 0.93, 0.07, 0.1, 0.035, 8, 5)
        for k in range(4):
            f.tube([(s * 0.24 + (k - 1.5) * 0.034, 6.16, 0.94), (s * 0.24 + (k - 1.5) * 0.042, 6.29, 0.98 - 0.01 * k)], 0.016, 4)
        f.tube([(s * 0.18, 6.07, 0.92), (s * 0.13, 6.15, 0.98)], 0.018, 4)
    ringe(f, [(0, 5.6, 0.2, 0.2, 0.15), (0, 5.8, 0.21, 0.22, 0.17), (0, 6.05, 0.2, 0.19, 0.14), (0, 6.35, 0.18, 0.26, 0.15), (0, 6.5, 0.16, 0.18, 0.12)])
    ei(HOLZ, 0, 6.72, 0.26, 0.19, 0.24, 0.17)
    ei(ROT, 0, 6.62, 0.42, 0.09, 0.03, 0.03, 8, 4)
    ei(HOLZ, 0, 6.72, 0.43, 0.035, 0.07, 0.04, 6, 4)
    for s in (-1, 1):
        ei(WEISS, s * 0.08, 6.8, 0.4, 0.05, 0.025, 0.03, 8, 4)
        ei(SCHW, s * 0.08, 6.8, 0.42, 0.02, 0.022, 0.02, 6, 4)
    stamm(SCHW, 6.88, 7.1, 0.0)
    # Rabe: Leib, Schwanz, Kopf mit Schnabel, waagerechte Schwingen aus Brettern
    ringe(on(SCHW), [(0, 7.05, 0.0, 0.3, 0.26), (0, 7.4, 0.02, 0.33, 0.29), (0, 7.8, 0.04, 0.28, 0.26), (0, 8.05, 0.06, 0.2, 0.2)])
    ei(SCHW, 0, 8.22, 0.12, 0.21, 0.24, 0.27)
    on(SCHW).tube([(0, 8.2, 0.3), (0, 8.16, 0.55), (0, 8.04, 0.76)], stufen(0.13, 0.09, 0.02), 8, (0.7, 1.0))
    on(ROT).tube([(0, 8.1, 0.32), (0, 8.06, 0.52)], stufen(0.07, 0.03), 6, (0.7, 1.0))
    ei(ROT, 0, 7.45, 0.27, 0.17, 0.2, 0.06)
    for s in (-1, 1):
        ei(WEISS, s * 0.17, 8.27, 0.24, 0.04, 0.05, 0.07, 8, 5)
        ei(SCHW, s * 0.195, 8.27, 0.25, 0.025, 0.028, 0.035, 6, 4)
        on(SCHW).tube([(s * 0.14, 7.12, 0.2), (s * 0.15, 6.98, 0.34)], 0.05, 6)
        a, e = s * 0.24, s * 1.46
        lo, hi = sorted((a, e))
        b.quader(HOLZ, lo, hi, 7.98, 8.16, -0.1, 0.0, True)
        for k in range(6):  # Schwungfedern, unten gerundet
            x0 = a + (e - a) * k / 6
            x1 = a + (e - a) * (k + 0.9) / 6
            l, r = sorted((x0, x1))
            u = 7.38 + 0.05 * abs(k - 2.5)
            m = SCHW if k % 2 else HOLZ
            for z, n in ((-0.09, -1), (-0.03, 1)):
                on(m).face([(l, 8.0, z), (r, 8.0, z), (r, u + 0.06, z), ((l + r) / 2, u, z), (l, u + 0.06, z)], (0, 0, n))
            for x, n in ((l, -1), (r, 1)):
                on(m).face([(x, 8.0, -0.09), (x, 8.0, -0.03), (x, u + 0.06, -0.03), (x, u + 0.06, -0.09)], (n, 0, 0))
            on(m).face([(l, u + 0.06, -0.09), (l, u + 0.06, -0.03), ((l + r) / 2, u, -0.03), ((l + r) / 2, u, -0.09)], (-0.3, -1, 0))
            on(m).face([(r, u + 0.06, -0.09), (r, u + 0.06, -0.03), ((l + r) / 2, u, -0.03), ((l + r) / 2, u, -0.09)], (0.3, -1, 0))
            on(ROT if k % 2 else WEISS).face([(l + 0.05, 7.9, -0.026), (r - 0.05, 7.9, -0.026), (r - 0.05, 7.66, -0.026), (l + 0.05, 7.66, -0.026)], (0, 0, 1))
        ei(WEISS, s * 0.42, 8.06, 0.0, 0.1, 0.05, 0.03, 8, 4)
        ei(SCHW, s * 0.42, 8.06, 0.02, 0.045, 0.035, 0.03, 8, 4)
    return b.t.skins


# ---------------------------------------------------------------- Bismarckturm

def bismarck():
    """Bismarcksäule nach Wilhelm Kreis (1901): Stufensockel, vier Dreiviertelsäulen, Gebälk und abgetreppter Aufsatz mit Feuerschale."""
    b = Bau()
    on, H = b.on, ort('bismarck')
    LAVA, HELL, SOCKEL = lit('stein', 0x43474b), 0x6f7272, lit('stein', 0x7c7c78)
    q = lambda mat, h, y0, y1: b.quader(mat, -h, h, y0, y1, -h, h, True)
    for h, y in ((3.55, 0.3), (3.1, 0.58), (2.7, 0.86)):
        q(lit('stein', 0x5d5f5f), h, -0.7, y)
    q(SOCKEL, 2.2, 0.86, 2.15)
    q(HELL, 2.28, 2.15, 2.32)
    q(LAVA, 1.5, 2.32, 8.9)
    for x in (-1, 1):
        for z in (-1, 1):
            pr = []
            for k in range(8):  # Trommeln mit Fuge
                y = 2.32 + k * 0.82
                pr += [(0.685, y + 0.02), (0.7, y + 0.06), (0.7, y + 0.77), (0.685, y + 0.81)]
            Q.drehung(on, 0x3f4448, x * 1.32, z * 1.32, pr, 18)
            for k in range(1, 8):
                Q.drehung(on, 0x8c8e8a, x * 1.32, z * 1.32, [(0.688, 2.32 + k * 0.82 - 0.012), (0.688, 2.32 + k * 0.82 + 0.022)], 18, oben=False)
    for h, y0, y1, m in ((2.06, 8.88, 9.5, LAVA), (2.16, 9.5, 9.62, HELL), (2.34, 9.62, 9.86, HELL), (2.1, 9.86, 10.02, HELL), (1.78, 10.02, 10.62, LAVA), (1.92, 10.62, 10.8, HELL), (1.5, 10.8, 11.5, LAVA), (1.66, 11.5, 11.7, HELL), (1.3, 11.7, 12.2, LAVA), (1.4, 12.2, 12.36, HELL)):
        q(m, h, y0, y1)
    for s in range(4):  # Zahnschnitt unter dem Gesims
        for k in range(12):
            u = -2.0 + k * 4.0 / 11
            P = steller(0, 0, 0, s * TAU / 4)
            on(HELL).moved(lambda: on(HELL).rbox((0.17, 0.2, 0.2), (u, 9.52, 2.16), 0.01), P)
    Q.drehung(on, 0x7f9468, 0, 0, [(0.95, 12.36), (1.1, 12.5), (1.12, 12.56), (0.95, 12.52), (0.3, 12.44)], 20)
    # Wappenschild nach Süden, Tür zum Fluss
    P = steller(0, 0, 0, 0)
    ringw = [(-0.55, 7.7), (0.55, 7.7), (0.55, 6.6), (0.3, 6.1), (0, 5.9), (-0.3, 6.1), (-0.55, 6.6)]
    on(0xb9b4a6).face([(x, y, 1.6) for x, y in ringw], (0, 0, 1))
    for (x0, y0), (x1, y1) in zip(ringw, ringw[1:] + ringw[:1]):
        on(0xa39f93).face([(x0, y0, 1.5), (x1, y1, 1.5), (x1, y1, 1.6), (x0, y0, 1.6)], (x0 + x1, y0 + y1 - 13.6, 0))
    for k in range(3):  # Kleeblatt mit Eichenlaub
        a = TAU * (k / 3 + 0.25)
        on(0x8e8a7e).ellipsoid((0.17 * math.cos(a), 6.92 + 0.17 * math.sin(a), 1.6), (0.14, 0.14, 0.05), 10, 5)
        a += TAU / 6
        on(0x9a968a).ellipsoid((0.3 * math.cos(a), 6.92 + 0.3 * math.sin(a), 1.6), (0.07, 0.15, 0.04), 8, 4)
    b.quader(0x2a2724, -0.5, 0.5, 2.32, 4.3, -1.53, -1.45)
    b.quader(HELL, -0.68, 0.68, 4.3, 4.55, -1.62, -1.45, True)
    for s in (-1, 1):
        b.quader(HELL, min(s * 0.5, s * 0.68), max(s * 0.5, s * 0.68), 2.32, 4.3, -1.6, -1.45)
    # Basaltpoller im Geviert
    for s in range(4):
        P = steller(0, 0, 0, s * TAU / 4)
        for k in range(5):
            x, _, z = P(-5.6 + k * 2.8 * 0.8, 0, 5.6)
            y = H(x, z)
            Q.drehung(on, lit('fels', 0x565856), x, z, [(0.21, y - 0.3), (0.2, y + 0.42), (0.1, y + 0.56)], 4, TAU / 8)
    return b.t.skins


# ---------------------------------------------------------------- Denkmal der Kriegsgefangenen

def krieg():
    """Block mit Weltkugel, dahinter Stele zwischen Buchsbüschen und ein schwarzes Kreuz."""
    b = Bau()
    on, H = b.on, ort('krieg')
    KALK, HELL = lit('fels', 0xa9a594), 0xb7b3a3
    z0, y = -4.0, H(0, -4.0)
    b.quader(KALK, -1.55, 1.55, y - 0.3, y + 0.2, z0 - 0.62, z0 + 0.62)
    b.quader(KALK, -1.32, 1.32, y + 0.2, y + 1.78, z0 - 0.4, z0 + 0.4)
    b.quader(HELL, -1.38, 1.38, y + 1.78, y + 1.95, z0 - 0.46, z0 + 0.46, True)
    for s in (-1, 1):
        for d in (-1, 1):
            b.quader(KALK, min(s * 0.84, s * 1.34), max(s * 0.84, s * 1.34), y + 0.2, y + 1.78, min(z0 + d * 0.39, z0 + d * 0.45), max(z0 + d * 0.39, z0 + d * 0.45))
    on(KALK).ellipsoid((0, y + 2.27, z0), (0.36, 0.36, 0.36), 18, 12)
    for k in range(6):  # Längen- und Breitengrade
        a = k / 6 * math.pi
        on(HELL).tube([(0.362 * math.cos(t) * math.cos(a), y + 2.27 + 0.362 * math.sin(t), z0 + 0.362 * math.cos(t) * math.sin(a)) for t in (i / 16 * TAU for i in range(17))], 0.007, 3, caps=False)
    for v in (-0.17, 0, 0.17):
        r = math.sqrt(0.362 ** 2 - v * v)
        on(HELL).tube([(r * math.cos(t), y + 2.27 + v, z0 + r * math.sin(t)) for t in (i / 16 * TAU for i in range(17))], 0.007, 3, caps=False)
    F = lambda x, v: lambda a, c: (-(x + a), y + v + c, z0 - 0.402 - (0.05 if abs(x) > 0.8 else 0))
    n, T = (0, 0, -1), 0x4b483f
    schrift(on, T, 'UNSEREN TOTEN KAMERADEN', F(0, 1.18), n, 0.095, 0.2, eng=0.8)
    schrift(on, T, 'ZUM GEDENKEN', F(0, 0.98), n, 0.095, 0.2, eng=0.8)
    for x, v, t in ((-1.09, 1.42, '1914'), (1.09, 1.42, '1918'), (-1.09, 1.06, '1939'), (1.09, 1.06, '1945')):
        schrift(on, T, t, F(x, v), n, 0.11, 0.2, eng=0.7)
    b.quader(T, -0.07, 0.07, y + 1.5, y + 1.53, z0 - 0.406, z0 - 0.4)
    # Efeubeet um den Sockel
    r = random.Random(3)
    for k in range(26):
        a = k / 26 * TAU
        x, z = 2.05 * math.cos(a), z0 + 1.15 * math.sin(a)
        Q.busch(on, x, H(x, z) - 0.05, z, 0.42, r.uniform(0.16, 0.26), 0.36, 300 + k, (0x35502a, 0x426032), 0.5, 0.09)
    # Stele zwischen zwei Buchskugeln, Kreuz
    x, z = 3.0, 3.0
    v = H(x, z)
    b.quader(0x35383a, x - 0.28, x + 0.28, v - 0.2, v + 0.75, z - 0.09, z + 0.09)
    b.quader(0xa9a99f, x - 0.12, x + 0.12, v + 0.42, v + 0.6, z - 0.1, z - 0.09)
    for s in (-1, 1):
        Q.busch(on, x + s * 0.95, H(x + s * 0.95, z), z + 0.1, 0.78, 1.45, 0.75, 40 + s, (0x3f6230, 0x4c7238), 0.5, 0.1)
    x, z = -2.0, 6.0
    v = H(x, z)
    b.quader(0x24282a, x - 0.11, x + 0.11, v - 0.3, v + 4.1, z - 0.11, z + 0.11)
    b.quader(0x24282a, x - 0.95, x + 0.95, v + 3.05, v + 3.27, z - 0.1, z + 0.1, True)
    return b.t.skins


# ---------------------------------------------------------------- Integration '76

def kugel():
    """Integration ’76: Edelstahlkugel aus zwei Hälften, deren schräge Bänder gegeneinander versetzt sind; auf gepflastertem Fuß."""
    b = Bau()
    on, H = b.on, ort('kugel')
    R, I, M = 1.75, 1.36, Vector((0, 2.05, 0))
    achse, trenn = Vector((0.62, 0.72, 0.31)).normalized(), Vector((0.75, -0.3, 0.6))
    trenn = (trenn - achse * trenn.dot(achse)).normalized()
    quer = achse.cross(trenn)
    HELL, DUNK = STAHL, 0x8d9295
    n = 9
    def P(r, v, a):
        k = math.sqrt(max(0.0, r * r - v * v))
        p = M + achse * v + (trenn * math.cos(a) + quer * math.sin(a)) * k
        return tuple(p)
    for halb in (0, 1):
        a0 = -math.pi / 2 + halb * math.pi
        for i in range(n):
            if (i + halb) % 2:
                continue
            v0, v1 = -R + 2 * R * i / n, -R + 2 * R * (i + 1) / n
            m = 16
            A = [a0 + math.pi * k / m for k in range(m + 1)]
            innen = lambda v: max(-I + 0.03, min(I - 0.03, v))
            vs = [lerp(v0, v1, k / 3) for k in range(4)]
            on(HELL).grid([[P(R, v, a) for a in A] for v in vs], lambda p: Vector(p) - M)
            on(DUNK).grid([[P(I, innen(v), a) for a in A] for v in vs], lambda p: M - Vector(p))
            for v, s in ((v0, -1), (v1, 1)):  # Bandkanten
                on(HELL).grid([[P(R, v, a) for a in A], [P(I, innen(v), a) for a in A]], achse * s)
            for a, s in ((A[0], -1), (A[-1], 1)):
                t = -trenn * math.sin(a) + quer * math.cos(a)
                on(HELL).grid([[P(R, v, a) for v in vs], [P(I, innen(v), a) for v in vs]], t * s)
    Q.drehung(on, 0x6d7275, 0, 0, [(0.26, -0.1), (0.26, 0.16), (0.14, 0.2), (0.14, 0.5)], 14)
    ring = [(2.9 * math.cos(k / 4 * TAU + 0.5) * (1.0 if k % 2 else 0.86), 2.9 * math.sin(k / 4 * TAU + 0.5) * (1.0 if k % 2 else 0.86)) for k in range(4)]
    Q.auf_boden(on, lit('bruch', 0xb0a792), ring, H, 0.035, 1.0)
    return b.t.skins


# ---------------------------------------------------------------- FrauenDeFormation

def frauen():
    """FrauenDeFormation: 27 kräftige Bronzefiguren im Kreis, einzelne mit zwei Köpfen, auf Betonplatten."""
    b = Bau()
    on, H, r = b.on, ort('frauen'), random.Random(27)
    s = on(BRONZE)
    for i in range(27):
        a = i / 27 * TAU + 0.05
        x, z = 5.1 * math.cos(a), 5.1 * math.sin(a)
        y = H(x, z)
        dreh, k = math.atan2(math.cos(a), math.sin(a)), r.uniform(0.95, 1.04)
        P = steller(x, y, z, dreh)
        on(BETON).moved(lambda: on(BETON).rbox((0.62, 0.2, 0.56), (0, 0.0, 0.02), 0.02), P)
        F = steller(x, y + 0.1, z, dreh, k)
        dick, hand, zwei = r.uniform(0.92, 1.1), r.uniform(-0.05, 0.1), i % 7 == 3
        def bau():
            for e in (-1, 1):
                s.tube([(e * 0.1, 0.03, 0.0), (e * 0.105, 0.22, -0.02), (e * 0.11, 0.42, 0.01), (e * 0.12, 0.66, 0.0), (e * 0.12, 0.84, -0.01)], stufen(0.055, 0.085, 0.075, 0.13 * dick, 0.15 * dick), 9, caps=False)
                s.ellipsoid((e * 0.105, 0.035, 0.06), (0.055, 0.045, 0.12), 7, 4)
                s.tube([(e * 0.21, 1.33, -0.01), (e * 0.31, 1.1, 0.0), (e * 0.3, 0.9 + hand, 0.09), (e * 0.2, 0.74 + hand, 0.17 * dick)], stufen(0.075, 0.075, 0.055, 0.045), 7)
            ringe(s, [(0, 0.7, -0.01, 0.2 * dick, 0.15), (0, 0.82, -0.02, 0.255 * dick, 0.2 * dick), (0, 0.96, 0.02, 0.26 * dick, 0.215 * dick), (0, 1.08, 0.03, 0.22 * dick, 0.19 * dick), (0, 1.2, 0.03, 0.205, 0.17), (0, 1.31, 0.01, 0.215, 0.135), (0, 1.39, 0.0, 0.15, 0.1), (0, 1.44, 0.0, 0.06, 0.06)], 12)
            for q in ((-0.075, 0.075) if zwei else (0.0,)):
                s.tube([(q * 0.5, 1.4, 0), (q, 1.52, 0.01)], 0.052, 7, caps=False)
                s.ellipsoid((q, 1.61, 0.02), (0.08 if zwei else 0.092, 0.115, 0.105), 10, 7)
                s.ellipsoid((q, 1.65, -0.02), (0.09 if zwei else 0.103, 0.1, 0.105), 9, 6)
                s.ellipsoid((q, 1.6, 0.125), (0.017, 0.03, 0.02), 5, 4)
        s.moved(bau, F)
    return b.t.skins


# ---------------------------------------------------------------- Blindengarten

def blinde():
    """Blindenbrunnen: Bronze-Elefant, von vier Blinden ertastet, auf gemauertem Sockel; zwei Hochbeete und Lavendelbeete ringsum."""
    b = Bau()
    on, H, r = b.on, ort('blind'), random.Random(5)
    STEIN, KAPPE = lit('bruch', 0x746a5d), lit('fels', 0x7f796f)
    for x, z, k, h in ((0, 0.1, 1.15, 0.62), (0.95, 0.45, 0.62, 0.62), (1.35, -0.25, 0.5, 0.56), (-0.8, -0.35, 0.72, 0.66)):
        Q.drehung(on, STEIN, x, z, [(k, -0.2), (k, h), (k - 0.05, h + 0.05)], 16)
    s = on(BRONZE)
    # Elefant blickt nach Osten (Modellmaß: eigene z-Achse nach vorn)
    E = steller(-0.05, 0.64, 0.05, TAU / 4)
    def tier():
        s.ellipsoid((0, 1.02, -0.18), (0.52, 0.56, 0.78), 16, 12)
        s.ellipsoid((0, 0.85, 0.3), (0.42, 0.46, 0.45), 14, 10)
        for e in (-1, 1):
            s.tube([(e * 0.28, 0.0, 0.42), (e * 0.29, 0.3, 0.42), (e * 0.27, 0.78, 0.36)], stufen(0.17, 0.14, 0.21), 10)
            s.tube([(e * 0.28, 0.0, -0.55), (e * 0.3, 0.32, -0.53), (e * 0.28, 0.85, -0.42)], stufen(0.18, 0.15, 0.25), 10)
            rows = [[(e * (0.24 + 0.32 * u * math.sin(0.4 + v * 2.2)), 1.32 - 0.62 * v, 0.72 - 0.16 * u - 0.12 * u * u + 0.03 * math.sin(v * 7)) for u in (0, 0.35, 0.7, 1.0)] for v in (i / 7 for i in range(8))]
            for d, n in ((0.0, 1), (-0.045, -1)):  # Ohren
                s.grid([[(x, y, z + d) for x, y, z in q] for q in rows], (e * 0.3, 0, n))
            s.ellipsoid((e * 0.17, 1.17, 0.98), (0.035, 0.04, 0.04), 6, 4)
            s.tube([(e * 0.15, 0.92, 1.0), (e * 0.17, 0.84, 1.2), (e * 0.16, 0.87, 1.33)], stufen(0.05, 0.04, 0.015), 6)
        s.ellipsoid((0, 1.12, 0.82), (0.29, 0.34, 0.29), 14, 10)
        s.tube([(0, 1.02, 1.0), (0, 0.75, 1.2), (0.03, 0.5, 1.28), (0.08, 0.38, 1.45), (0.14, 0.46, 1.62)], stufen(0.17, 0.13, 0.1, 0.075, 0.055), 10)
        for k in range(5):
            s.tube([(0.115 * math.cos(q), 0.93 - k * 0.08 + 0.02 * math.sin(q), 1.08 + k * 0.03 + (0.13 - k * 0.006) * math.sin(q)) for q in (i / 8 * math.pi for i in range(9))], 0.014, 3, caps=False)
        s.tube([(0, 1.2, -0.93), (0, 0.85, -1.05), (0, 0.55, -1.0)], stufen(0.04, 0.025, 0.035), 5)
    s.moved(tier, E)
    def mensch(x, z, dreh, h, arme, beuge=0.15):  # Gewandfigur, Kopf leicht vorgebeugt
        def bau():
            falten = lambda y, a, c, mz: [((a * (1 + 0.07 * math.cos(6 * q + y))) * math.cos(q), y, mz + c * (1 + 0.07 * math.cos(6 * q + y)) * math.sin(q)) for q in (i / 14 * TAU for i in range(15))]
            s.grid([falten(0, 0.21, 0.19, 0), falten(0.35, 0.2, 0.17, 0), falten(0.75, 0.21, 0.17, 0.02), falten(1.05, 0.2, 0.15, 0.04 + beuge * 0.4), falten(1.25, 0.19, 0.12, 0.02 + beuge * 0.8), falten(1.34, 0.07, 0.07, beuge)], lambda p: (p[0], 0.02, p[2] - 0.05))
            s.ellipsoid((0, 1.47, 0.05 + beuge), (0.1, 0.135, 0.12), 10, 8)
            s.ellipsoid((0, 1.51, 0.02 + beuge), (0.115, 0.12, 0.12), 9, 6)
            s.ellipsoid((0, 1.46, 0.17 + beuge), (0.02, 0.035, 0.025), 5, 4)
            for e, (el, ha) in zip((-1, 1), arme):
                s.tube([(e * 0.18, 1.2, beuge * 0.7), el, ha], stufen(0.07, 0.065, 0.045), 7)
                s.ellipsoid(ha, (0.05, 0.035, 0.065), 6, 4)
                s.ellipsoid((e * 0.08, 0.03, 0.17), (0.055, 0.045, 0.11), 6, 4)
        s.moved(bau, steller(x, 0.63, z, dreh, h / 1.6))
    vor = ((-0.26, 1.1, 0.38), (-0.12, 1.18, 0.62)), ((0.26, 1.08, 0.38), (0.14, 1.02, 0.62))
    mensch(0.1, 0.82, math.pi, 1.25, vor)
    mensch(1.55, 0.35, -2.2, 0.85, (((-0.24, 1.2, 0.3), (-0.1, 1.35, 0.55)), ((0.25, 1.05, 0.3), (0.14, 1.2, 0.5))), 0.05)
    mensch(-1.15, -0.1, TAU / 4, 1.1, vor, 0.25)
    mensch(0.25, -0.85, 0.0, 1.2, (((-0.26, 1.2, 0.36), (-0.14, 1.4, 0.6)), ((0.28, 1.0, 0.3), (0.2, 0.9, 0.55))))
    # Hochbeete: Umriss nach dem Luftbild, Mauer zum Weg hin
    px = lambda p: [((x - 309) / 12, (z - 258) / 12) for x, z in p]
    west = px([(248, 240), (205, 236), (160, 242), (120, 254), (92, 272), (78, 290), (84, 310), (108, 324), (150, 330), (200, 326), (238, 312), (247, 286)])
    ost = px([(368, 268), (402, 276), (442, 294), (480, 326), (506, 360), (510, 384), (490, 402), (455, 397), (420, 381), (382, 349), (344, 308), (360, 290)])
    KRAUT = ((0x8f9466, 0xa3a877), (0x6c7a4a, 0x7f8d58), (0xa99a62, 0xbba970), (0x5b6e3f, 0x6d8149), (0x8a7a9c, 0x7a6a90))
    for ring, keim in ((west, 1), (ost, 2)):
        y1 = mauer(on, STEIN, KAPPE, ring, H, 0.62, zu=True)
        mx, mz = sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
        on(0x4b3b2c).face([(x, y1 - 0.06, z) for x, z in ring], (0, 1, 0))
        for k in range(78):  # Stauden in der Fläche, niedrige Polster am Rand entlang
            t, i = (0.8 * math.sqrt(r.uniform(0.02, 1.0)), r.randrange(len(ring))) if k < 44 else (0.88, k % len(ring))
            a, c = ring[i], ring[(i + 1) % len(ring)]
            q = r.random()
            x, z = lerp(mx, lerp(a[0], c[0], q), t), lerp(mz, lerp(a[1], c[1], q), t)
            g = r.uniform(0.28, 0.6) if k < 44 else r.uniform(0.2, 0.34)
            Q.busch(on, x, y1 - 0.2, z, g, g * r.uniform(0.9, 1.5), g, keim * 100 + k, KRAUT[(k + keim) % 5], 0.8, 0.12)
    Q.auf_boden(on, lit('bruch', 0x74716c), [(5.0 * math.cos(k / 28 * TAU), 5.0 * math.sin(k / 28 * TAU)) for k in range(28)], H, 0.03, 1.0)
    # Lavendel in den kleinen Beeten im Norden
    for p, keim in ((px([(236, 206), (238, 190), (252, 174), (274, 162), (302, 160)]), 1), (px([(348, 170), (366, 180), (388, 202), (400, 226)]), 2)):
        for i, (a, c) in enumerate(zip(p, p[1:])):
            n = max(1, round(math.dist(a, c) / 0.55))
            for k in range(n):
                x, z = lerp(a[0], c[0], k / n), lerp(a[1], c[1], k / n)
                Q.busch(on, x, H(x, z) - 0.03, z, 0.4, 0.46, 0.38, keim * 1000 + i * 40 + k, (0x9aa08a, 0x8c9a80), 0.5, 0.08)
    return b.t.skins


# ---------------------------------------------------------------- Beethoven

def beethoven():
    """Beethoven-Denkmal von Peter Breuer (1938): der Komponist lehnt mit bloßem Oberkörper zwischen zwei Blöcken, ein Tuch fällt über die Beine."""
    b = Bau()
    G, H = lit('fels', 0x9d978d), ort('beethoven')
    P = steller(0, H(0, 0) - 0.05, 0, 1.25)  # Blick nach Ost-Südost auf die Lichtung
    s = b.on(G)
    def bau():
        def block(x0, x1, y0, y1, z0, z1):
            s.rbox((x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), 0.05)
        for e in (-1, 1):
            block(*sorted((e * 0.82, e * 1.62)), -0.3, 1.18, -0.6, 0.95)
            block(*sorted((e * 0.8, e * 1.72)), -0.3, 1.5, -2.6, -0.55)
            block(*sorted((e * 0.78, e * 1.8)), 1.5, 1.72, -2.66, -0.5)
        block(-0.85, 0.85, -0.3, 1.72, -2.6, -1.75)
        block(-0.95, 0.95, -0.3, 1.1, -1.9, 0.2)
        block(-1.15, 1.15, -0.3, 0.14, 0.6, 2.05)
        # Tuch: von der Hüfte über die Knie bis auf die Füße
        weg = [(0.13, 1.95, 1.05), (0.4, 1.62, 0.95), (0.85, 1.38, 0.88), (1.25, 1.24, 0.84), (1.56, 1.02, 0.8), (1.68, 0.66, 0.78), (1.66, 0.2, 0.78), (1.62, -0.3, 0.76), (1.66, -0.75, 0.66)]
        rows = []
        for j, (y, z, w) in enumerate(weg):
            q0, q1 = weg[max(0, j - 1)], weg[min(len(weg) - 1, j + 1)]
            t = Vector((q1[0] - q0[0], q1[1] - q0[1])).normalized()
            n = Vector((-t[1], t[0]))
            row = []
            for i in range(25):
                u = i / 24 * 2 - 1
                kante = max(0.0, abs(u) - 0.8) / 0.2
                bein = 0.13 * math.exp(-((abs(u) - 0.42) / 0.24) ** 2)
                falte = 0.05 * math.sin(u * 21 + j * 0.35) * (1 - j / 10) + 0.025 * math.sin(u * 11 - j)
                d = bein + falte - 0.55 * kante ** 1.5
                row.append((u * w, y + n[0] * d, z + n[1] * d))
            rows.append(row)
        s.grid(rows, lambda p: (p[0] * 0.2, 0.6, 0.8))
        for e in (-1, 1):
            s.ellipsoid((e * 0.32, 0.2, 2.0), (0.15, 0.12, 0.33), 10, 6)
            for k in range(5):
                s.ellipsoid((e * 0.32 + (k - 2) * 0.058, 0.17, 2.31 - abs(k - (1 if e > 0 else 3)) * 0.02), (0.034, 0.045, 0.07), 6, 4)
        # Oberkörper, nach hinten gelehnt
        ringe(s, [(0, 1.5, -0.62, 0.55, 0.42), (0, 1.75, -0.72, 0.53, 0.38), (0, 2.02, -0.9, 0.51, 0.35), (0, 2.32, -1.08, 0.58, 0.38), (0, 2.6, -1.25, 0.66, 0.37), (0, 2.8, -1.36, 0.6, 0.3), (0, 2.92, -1.4, 0.32, 0.24), (0, 3.02, -1.38, 0.19, 0.19), (0, 3.2, -1.34, 0.165, 0.17)], 18)
        for e in (-1, 1):
            s.ellipsoid((e * 0.27, 2.52, -0.96), (0.27, 0.2, 0.13), 12, 8)
            s.ellipsoid((e * 0.68, 2.64, -1.3), (0.24, 0.23, 0.25), 12, 8)
            for k in range(3):
                s.ellipsoid((e * 0.13, 2.26 - k * 0.17, -0.745 + k * 0.085), (0.15, 0.1, 0.07), 10, 6)
            s.tube([(e * 0.72, 2.62, -1.32), (e * 0.98, 2.22, -1.5), (e * 1.2, 1.92, -1.48)], stufen(0.2, 0.19, 0.15), 10)
            s.tube([(e * 1.2, 1.92, -1.5), (e * 1.24, 1.9, -1.1), (e * 1.18, 1.88, -0.72)], stufen(0.16, 0.15, 0.1), 10)
            s.ellipsoid((e * 1.16, 1.88, -0.62), (0.15, 0.13, 0.17), 10, 7)
            for k in range(4):
                s.tube([(e * 1.16 + (k - 1.5) * 0.07, 1.95, -0.52), (e * 1.16 + (k - 1.5) * 0.068, 1.88, -0.43), (e * 1.16 + (k - 1.5) * 0.06, 1.79, -0.49)], 0.036, 6)
        # Kopf mit wildem Haar
        s.ellipsoid((0, 3.3, -1.3), (0.2, 0.27, 0.24), 16, 12)
        s.ellipsoid((0, 3.13, -1.14), (0.12, 0.09, 0.1), 10, 6)
        s.ellipsoid((0, 3.27, -1.05), (0.042, 0.09, 0.055), 8, 6)
        s.ellipsoid((0, 3.165, -1.055), (0.075, 0.022, 0.03), 8, 4)
        for e in (-1, 1):
            s.tube([(e * 0.02, 3.35, -1.08), (e * 0.09, 3.375, -1.075), (e * 0.17, 3.34, -1.14)], stufen(0.02, 0.028, 0.018), 5)
            s.ellipsoid((e * 0.085, 3.31, -1.09), (0.034, 0.018, 0.02), 6, 4)
        r = random.Random(9)
        s.ellipsoid((0, 3.4, -1.36), (0.25, 0.24, 0.25), 14, 10)
        for k in range(46):  # Strähnen vom Scheitel nach außen, unten nach vorn geschwungen
            a = (k + r.uniform(-0.3, 0.3)) / 46 * TAU
            vorn = math.cos(a) > 0.55
            l = 0.32 if vorn else r.uniform(0.75, 1.15)
            pts = []
            for t in (0.0, 0.3, 0.6, 0.85, 1.0):
                w = 0.25 + t * l * 1.55
                q = 0.27 + 0.035 * math.sin(t * 7 + k) + 0.05 * t
                pts.append((q * math.sin(a + 0.18 * math.sin(t * 5 + k)) * math.sin(w), 3.4 + 0.27 * math.cos(w), -1.35 + q * math.cos(a) * math.sin(w) * 0.96))
            s.tube(pts, stufen(0.035, 0.055, 0.055, 0.045, 0.018), 6)
    s.moved(bau, P)
    return b.t.skins


# ---------------------------------------------------------------- kleine Zeichen

def kreuz():
    """Donatus-Kreuz: schlichtes Holzkreuz auf Steinfuß."""
    b = Bau()
    HOLZ = lit('holz', 0x6b4e37)
    Q.fels(b.on, 0, 0.05, 0, 0.62, 0.34, 0.5, 4)
    b.quader(HOLZ, -0.11, 0.11, 0.1, 3.4, -0.1, 0.1)
    b.quader(HOLZ, -0.85, 0.85, 2.4, 2.62, -0.09, 0.11, True)
    b.quader(0xa9a69a, -0.17, 0.17, 1.25, 1.5, 0.1, 0.12)
    b.on(0x8f9290).face([(-0.24, 3.42, -0.24), (0.24, 3.42, -0.24), (0.24, 3.42, 0.24), (-0.24, 3.42, 0.24)], (0, 1, 0))
    return b.t.skins


def wald():
    """Gedenkstein „Rettet den Wald“: behauener Block mit rundem Baumrelief."""
    b = Bau()
    on = b.on
    Q.fels(on, 0, 0.75, 0, 0.62, 1.02, 0.36, 21, lit('fels', 0xa8a79f), 12, 9, 0.5)
    c = (-0.12, 1.12, 0.335)
    on(0x7d7d76).face([(c[0] + 0.27 * math.cos(a), c[1] + 0.27 * math.sin(a), c[2]) for a in (i / 24 * TAU for i in range(24))], (0, 0, 1))
    on(0xb9b8ae).tube([(c[0] + 0.27 * math.cos(a), c[1] + 0.27 * math.sin(a), c[2]) for a in (i / 24 * TAU for i in range(25))], 0.02, 5, caps=False)
    on(0xb9b8ae).tube([(c[0], c[1] - 0.2, c[2]), (c[0], c[1] + 0.05, c[2])], 0.022, 5)
    for x, y, q in ((0, 0.1, 0.1), (-0.1, 0.03, 0.07), (0.1, 0.03, 0.07)):
        on(0xb9b8ae).ellipsoid((c[0] + x, c[1] + y, c[2]), (q, q * 0.8, 0.035), 10, 5)
    for k, t in enumerate(('RETTET', 'DEN WALD')):
        schrift(on, 0x55554f, t, lambda u, v, k=k: (0.02 + u, 0.62 - k * 0.14 + v, 0.375 - k * 0.0), (0, 0, 1), 0.085, 0.2, eng=0.8)
    return b.t.skins


def findling():
    """Findling aus der Uckermark, auf einem flacheren Stein gelagert."""
    b = Bau()
    M = lit('fels', 0xa08c74)
    Q.fels(b.on, 0.15, 0.1, 0.05, 0.85, 0.34, 0.6, 8, lit('fels', 0x9b8270), 12, 8)
    Q.fels(b.on, 0, 1.25, 0, 1.75, 1.05, 1.1, 31, M, 18, 12, 0.42)
    return b.t.skins


def mammut():
    """Scheibe eines Mammutbaums: aufrecht im Holzbock, innen ausgebrochen, kleine Tafeln an den Jahresringen; daneben ein Rundholz mit Tafel."""
    b = Bau()
    on, H = b.on, ort('mammut')
    r = random.Random(17)
    HOLZ, RINDE, HELL = 0x9c8a74, lit('holz', 0x5b4635), 0xb3a48c
    n, y0 = 40, 1.62
    aus = [1.38 + 0.07 * math.sin(3 * a + 1) + 0.05 * math.sin(7 * a) + r.uniform(-0.05, 0.05) for a in (i / n * TAU for i in range(n))]
    loch = [0.3 + 0.08 * math.sin(4 * a) + r.uniform(-0.07, 0.09) for a in (i / n * TAU for i in range(n))]
    P = lambda i, q, z: (q * math.cos(i / n * TAU), y0 + q * math.sin(i / n * TAU), z)
    for s in (-1, 1):
        z = s * 0.24
        ringe_ = [0.0, 0.12, 0.3, 0.5, 0.7, 0.88, 1.0]
        for k in range(len(ringe_) - 1):  # Jahresringe in wechselnden Tönen
            m = (HOLZ, HELL, 0x8d7b66, 0xa79780, HOLZ, 0x7b6853)[k]
            on(m).grid([[P(i % n, lerp(loch[i % n], aus[i % n], ringe_[k + q]), z) for i in range(n + 1)] for q in (0, 1)], (0, 0, s))
        for k in range(11):  # Trockenrisse
            a = r.randrange(n)
            q0, q1 = loch[a] * 0.95, loch[a] + r.uniform(0.15, 0.75)
            c, d = math.cos(a / n * TAU), math.sin(a / n * TAU)
            on(0x3a2e24).face([(q0 * c - d * 0.03, y0 + q0 * d + c * 0.03, z + s * 0.004), (q0 * c + d * 0.03, y0 + q0 * d - c * 0.03, z + s * 0.004), (q1 * c, y0 + q1 * d, z + s * 0.004)], (0, 0, s))
    on(RINDE).grid([[P(i % n, aus[i % n] + (0.04 if abs(z) < 0.2 else 0), z) for i in range(n + 1)] for z in (-0.24, -0.1, 0.1, 0.24)], lambda p: (p[0], p[1] - y0, 0))
    on(0x3a2e24).grid([[P(i % n, loch[i % n], z) for i in range(n + 1)] for z in (-0.24, 0.24)], lambda p: (-p[0], y0 - p[1], 0))
    b.quader(0xd8d2bd, -0.62, -0.16, 2.42, 2.76, 0.245, 0.255)
    for k, (x, y) in enumerate(((0.75, 2.45), (0.95, 2.05), (0.92, 1.6), (0.85, 1.2), (-0.9, 2.2), (-1.0, 1.75), (-0.95, 1.35), (0.6, 0.85))):
        b.quader(0xc9b98c if k % 2 else 0x8a7a4a, x - 0.16, x + 0.16, y - 0.035, y + 0.035, 0.245, 0.255)
    for z in (-0.42, 0.42):  # Balkenbock
        b.quader(lit('holz', 0x8a7a63), -1.35, 1.35, 0.0, 0.26, z - 0.13, z + 0.13)
    b.quader(lit('holz', 0x8a7a63), -0.95, 0.95, 0.2, 0.36, -0.3, 0.3)
    ring = [(-1.9, -1.0), (1.9, -1.0), (1.9, 2.8), (-2.3, 2.8)]
    Q.auf_boden(on, lit('bruch', 0x908e88), ring, H, 0.035, 1.0)
    Q.drehung(on, RINDE, -2.4, 2.3, [(0.21, H(-2.4, 2.3) - 0.2), (0.21, 0.95)], 12, oben=False)
    on(HELL).face([(-2.4 + 0.21 * math.cos(a), 0.95 + 0.1 * -math.sin(a), 2.3 + 0.21 * math.sin(a)) for a in (i / 12 * TAU for i in range(12))], (0, 1, 0.5))
    return b.t.skins


def sonnenuhr():
    """Bodensonnenuhr am Seeufer: gepflastertes Rund mit Stundensteinen, Datumsplatte und niedriger Kante über dem Wasser."""
    b = Bau()
    on, H = b.on, ort('uhr')
    PFL, KANTE, HELL = lit('bruch', 0x8d8a82), lit('fels', 0xa9a396), 0xd3cfc2
    R, n, y = 5.4, 48, 0.12
    ring = [(R * math.cos(i / n * TAU), R * math.sin(i / n * TAU)) for i in range(n + 1)]
    for k0, k1, m in ((0.0, 0.22, lit('bruch', 0x98958c)), (0.22, 0.62, PFL), (0.62, 0.86, lit('bruch', 0x7d7b75)), (0.86, 1.0, PFL)):
        on(m).grid([[(x * k, y, z * k) for x, z in ring] for k in (k0, k1)], (0, 1, 0))
    on(KANTE).grid([[(x * k, v, z * k) for x, z in ring] for k, v in ((1.0, -1.4), (1.0, y))], lambda p: (p[0], 0, p[2]))
    sued = [i for i in range(n + 1) if ring[i][1] > -0.6]  # Kante zum Wasser: niedrige Steinbank
    for k, s, v0, v1 in ((1.0, 1, -1.4, 0.5), (0.93, -1, y, 0.5)):
        for i, j in zip(sued, sued[1:]):
            if j == i + 1:
                p, q = ring[i], ring[j]
                on(KANTE).face([(p[0] * k, v0, p[1] * k), (q[0] * k, v0, q[1] * k), (q[0] * k, v1, q[1] * k), (p[0] * k, v1, p[1] * k)], (p[0] * s, 0, p[1] * s))
    for i, j in zip(sued, sued[1:]):
        if j == i + 1:
            p, q = ring[i], ring[j]
            on(0xbdb7a8).face([(p[0], 0.5, p[1]), (q[0], 0.5, q[1]), (q[0] * 0.93, 0.5, q[1] * 0.93), (p[0] * 0.93, 0.5, p[1] * 0.93)], (0, 1, 0))
    # Datumsplatte und Stunden auf einer Ellipse (analemmatisch, Breite 50,7°)
    b.quader(HELL, -0.42, 0.42, y, y + 0.025, -1.25, 1.25)
    for k in range(1, 12):
        b.quader(0x6c6a64, -0.4, 0.4, y + 0.025, y + 0.03, -1.25 + k * 2.5 / 12 - 0.012, -1.25 + k * 2.5 / 12 + 0.012)
    b.quader(0x6c6a64, -0.012, 0.012, y + 0.025, y + 0.03, -1.25, 1.25)
    for h in range(5, 21):
        a = (h - 12) / 24 * TAU
        x, z = 3.9 * math.sin(a), -3.9 * math.sin(math.radians(50.7)) * math.cos(a)
        t = math.atan2(z, x)
        P = steller(x, y, z, -t + TAU / 4)
        q = [P(-0.09, 0.02, -0.42), P(0.09, 0.02, -0.42), P(0.09, 0.02, 0.42), P(-0.09, 0.02, 0.42)]
        on(HELL).face(q, (0, 1, 0))
    for k, name in enumerate(('NEW ORLEANS', 'MEXICO C.', 'TOKYO', 'KAIRO', 'MOSKAU', 'NEW YORK')):  # Ortsnamen am Rand
        a = math.pi * (0.12 + 0.76 * k / 5)
        P = steller(4.55 * math.cos(a), y, 4.55 * math.sin(a), TAU / 4 - a + math.pi)
        q = [P(-0.62, 0.02, -0.13), P(0.62, 0.02, -0.13), P(0.62, 0.02, 0.13), P(-0.62, 0.02, 0.13)]
        on(HELL).face(q, (0, 1, 0))
        schrift(on, 0x4d4b46, name, lambda u, v, P=P: P(u, 0.026, 0.07 - v), (0, 1, 0), 0.14, 0.2, eng=0.62)
    return b.t.skins


def semikolon():
    """Semikolonsäule: sechs Betonwürfel mit Fugen, jede Seite mit Reliefs, Mosaiken und Metallbildern von Schülern."""
    b = Bau()
    on, r = b.on, random.Random(12)
    BET, FUGE = lit('fels', 0xa79b80), 0x5e574a
    W, h = 0.42, 0.86
    b.quader(FUGE, -0.36, 0.36, -0.3, 5.4, -0.36, 0.36)
    P4 = [steller(0, 0, 0, k * TAU / 4) for k in range(4)]
    for k in range(6):
        y = 0.04 + k * (h + 0.05)
        b.quader(BET if k else lit('fels', 0x7f7867), -W, W, y, y + h, -W, W, True)
    y = 0.04 + 6 * (h + 0.05)
    b.quader(lit('fels', 0x857c69), -W - 0.02, W + 0.02, y, y + 0.17, -W - 0.02, W + 0.02, True)
    def platte(P, mat, u0, u1, v0, v1, o=0.02):
        s = on(mat)
        q = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        n = P(0, 0, 1)
        s.face([P(u, v, W + o) for u, v in q], n)
        for (a, c), (d, e) in zip(q, q[1:] + q[:1]):
            m = P((a + d) / 2 - (u0 + u1) / 2, (c + e) / 2 - (v0 + v1) / 2, 0)
            s.face([P(a, c, W - 0.02), P(d, e, W - 0.02), P(d, e, W + o), P(a, c, W + o)], m)
    BUNT = (0x4d6780, 0x8fa3b0, 0xd0cfc4, 0x5a4a44, 0x7a8f94, 0xa8b7bd, 0x39485a)
    for k in range(6):
        v0 = 0.04 + k * (h + 0.05)
        for j, P in enumerate(P4):
            art = (k * 5 + j * 3) % 7
            if art == 0:  # Mosaikband
                for a in range(6):
                    for c in range(3):
                        platte(P, BUNT[r.randrange(7)], -0.4 + a * 0.134, -0.4 + a * 0.134 + 0.125, v0 + 0.22 + c * 0.13, v0 + 0.22 + c * 0.13 + 0.12, 0.008)
            elif art == 1:  # drei Schlitze
                for a in (-0.15, 0, 0.15):
                    platte(P, 0x33302c, a - 0.05, a + 0.05, v0 + 0.25, v0 + 0.62, 0.006)
            elif art == 2:  # Relief aus Klötzchen
                platte(P, lit('fels', 0x857b66), -0.36, 0.36, v0 + 0.16, v0 + 0.62, 0.05)
                for a in range(5):
                    platte(P, lit('fels', 0x978c75), -0.33 + a * 0.135, -0.23 + a * 0.135, v0 + 0.22 + 0.05 * (a % 2), v0 + 0.5 + 0.04 * (a % 3), 0.09)
            elif art == 3:  # weiße Tafel mit Dreieck
                platte(P, 0xd9d6cc, -0.17, 0.17, v0 + 0.16, v0 + 0.66, 0.015)
                on(0x8a6f45).face([P(-0.13, v0 + 0.19, W + 0.018), P(0.13, v0 + 0.19, W + 0.018), P(0, v0 + 0.62, W + 0.018)], P(0, 0, 1))
            elif art == 4:  # Rostplatte
                platte(P, 0x6d3f33, -0.17, 0.17, v0 + 0.14, v0 + 0.7, 0.03)
                platte(P, 0x4c2c25, -0.03, 0.1, v0 + 0.3, v0 + 0.6, 0.045)
            elif art == 5:  # Blech
                platte(P, 0xa9b3b8, -0.3, 0.3, v0 + 0.24, v0 + 0.62, 0.012)
            else:  # geschwungener Draht
                on(0xc9b7c2).tube([P(-0.38 + 0.076 * q, v0 + 0.42 + 0.14 * math.sin(q * 1.7 + k), W + 0.012) for q in range(11)], 0.018, 5)
    return b.t.skins
