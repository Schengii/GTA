"""Anlagen der Rheinaue: Kaskade am Auensee mit Stützmauer und Balustrade, Löffelwald (Windspiel), Römische Gräberstraße mit Jupitersäule und
Freilichtbühne. Genordet um den Standort in `ORT` (x nach Osten, z nach Süden); `aue.ts` stellt sie mit denselben Werten auf."""
import math
import random

from mathutils import Vector

import bonn_barock as B
import bonn_garten as Q
from autos import TAU, lerp
from bauwerk import Bau, lit, schrift
from bonn_denkmal import mauer, stufen, steller
from bonn_gelaende import boden

ORT = {'kaskade': (-7493.0, 2011.0, 10.2), 'loeffel': (-7496.2, 2039.0, 10.69), 'graeber': (-7528.0, 2062.0, 10.9), 'buehne': (-7581.3, 2073.7, 6.9)}


def ort(name):
    x0, z0, y0 = ORT[name]
    return lambda x, z: boden(x0 + x, z0 + z) - y0


def versetzt(p, o):
    """Linienzug um `o` zur Seite versetzt (nach rechts von der Laufrichtung in der Karte: aus Ost wird Süd), Ecken auf Gehrung."""
    out = []
    for i in range(len(p)):
        n = Vector((0, 0))
        for a, b in ((i - 1, i), (i, i + 1)):
            if 0 <= a and b < len(p):
                d = (Vector(p[b]) - Vector(p[a])).normalized()
                n += Vector((-d.y, d.x))
        n = n.normalized() if n.length > 1e-6 else n
        k = 1.0
        if 0 < i < len(p) - 1:
            d = (Vector(p[i + 1]) - Vector(p[i])).normalized()
            k = 1 / max(0.6, abs(n.dot(Vector((-d.y, d.x)))))
        out.append((p[i][0] + n.x * o * k, p[i][1] + n.y * o * k))
    return out


def dicht(p, s):
    """Punkte entlang eines Linienzugs in höchstens `s` Metern Abstand."""
    out = [p[0]]
    for a, b in zip(p, p[1:]):
        n = max(1, math.ceil(math.dist(a, b) / s))
        out += [(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)) for k in range(1, n + 1)]
    return out


def band(on, mat, a, b, y0, y1, aus, kappe=None):
    """Leiste zwischen zwei gleich langen Linienzügen (vorn a, hinten b): Vorderseite, Oberseite, Unterseite."""
    f = (lambda v, i: v[i]) if isinstance(y0, (list, tuple)) else (lambda v, i: v)
    for i in range(len(a) - 1):
        n = ((a[i][0] - b[i][0]) * aus, 0, (a[i][1] - b[i][1]) * aus)
        on(mat).face([(a[i][0], f(y0, i), a[i][1]), (a[i + 1][0], f(y0, i + 1), a[i + 1][1]), (a[i + 1][0], f(y1, i + 1), a[i + 1][1]), (a[i][0], f(y1, i), a[i][1])], n)
        on(mat).face([(b[i][0], f(y0, i), b[i][1]), (b[i + 1][0], f(y0, i + 1), b[i + 1][1]), (b[i + 1][0], f(y1, i + 1), b[i + 1][1]), (b[i][0], f(y1, i), b[i][1])], (-n[0], 0, -n[2]))
        for y, s in ((y1, 1), (y0, -1)):
            on(kappe or mat if s > 0 else mat).face([(a[i][0], f(y, i), a[i][1]), (a[i + 1][0], f(y, i + 1), a[i + 1][1]), (b[i + 1][0], f(y, i + 1), b[i + 1][1]), (b[i][0], f(y, i), b[i][1])], (0, s, 0))


# ---------------------------------------------------------------- Kaskade

MAUER = [(36.2, -8.7), (35.3, -8.2), (26.8, -3.8), (26.1, -3.5), (23.9, -5.5), (23.1, -5.2), (21.9, -5.2), (20.8, -5.5), (20.3, -6.2), (16, -4.7), (11.4, -3.9), (6.7, -3.5), (6.2, -2.9), (5.3, -1.9), (4.4, -1.2), (3.5, -0.7), (2.3, -0.2), (1.2, 0), (-0.3, 0), (-1, -0.1), (-2.8, -0.8),
         (-4.5, -1.8), (-6, -3), (-7.3, -5), (-19.6, -10.1), (-20.2, -9.8), (-21.1, -9.6), (-22, -9.6), (-23.5, -10.1), (-25.2, -8.8), (-33.9, -15.3)]
SITZ = [(-15.9, 9.4), (-12.6, 7.9), (-12, 10.2), (-9.6, 9.3), (-6.7, 8.7), (-4.3, 8.6), (-1.9, 8.6), (0.4, 8.8), (2.7, 9.4), (5.4, 10.3), (8.4, 12), (9.3, 10.2), (11.9, 12.1)]


def kaskade():
    """Stützmauer aus Basalt mit Balustrade, Bogennische mit Wasserfall, Trittplatten im Wasser, Terrasse mit zwei Achteckbecken."""
    b = Bau()
    on, H, r = b.on, ort('kaskade'), random.Random(7)
    STEIN, HELL, GEL = lit('bruch', 0x5a5751), 0x8d887d, 0x9c978b
    boden_ = lambda x: -5.65 if abs(x) < 7 else lerp(-5.3, -4.1, min(1, (abs(x) - 7) / 28))
    krone = lambda x: 0.0 if -25 < x < 26.5 else lerp(0.0, -3.3, min(1, (x - 26.5) / 9.5)) if x > 0 else lerp(0.0, -2.9, min(1, (-25 - x) / 9))
    p = dicht(MAUER, 3.0)
    vorn, hint = versetzt(p, 0.14), versetzt(p, -0.35)
    for i in range(len(p) - 1):
        a, c = vorn[i], vorn[i + 1]
        n = (a[0] - hint[i][0], 0, a[1] - hint[i][1])
        on(STEIN).face([(a[0], boden_(a[0]) - 0.3, a[1]), (c[0], boden_(c[0]) - 0.3, c[1]), (c[0], krone(c[0]) - 0.2, c[1]), (a[0], krone(a[0]) - 0.2, a[1])], n)
    ks = [krone(q[0]) for q in p]
    band(on, HELL, versetzt(p, 0.3), versetzt(p, -0.35), [k - 0.22 for k in ks], [k + 0.02 for k in ks], 1)
    # Balustrade zwischen den Treppen
    q = [v for v in MAUER if -23.6 < v[0] < 26.2]
    s = dicht(q, 0.36)
    band(on, GEL, versetzt(q, 0.17), versetzt(q, -0.17), 0.02, 0.14, 1)
    band(on, GEL, versetzt(q, 0.2), versetzt(q, -0.2), 0.86, 1.02, 1)
    weg, letzter = 0.0, -9.0
    for i, (x, z) in enumerate(s):
        if i:
            weg += math.dist(s[i - 1], s[i])
        if weg - letzter > 3.3 or i == len(s) - 1:
            letzter = weg
            d = Vector(s[min(i + 1, len(s) - 1)]) - Vector(s[max(0, i - 1)])
            P = steller(x, 0, z, -math.atan2(d.y, d.x))
            on(GEL).moved(lambda: on(GEL).rbox((0.42, 1.06, 0.42), (0, 0.55, 0), 0.02), P)
            on(HELL).moved(lambda: on(HELL).rbox((0.52, 0.1, 0.52), (0, 1.12, 0), 0.02), P)
        else:
            Q.drehung(on, GEL, x, z, [(0.055, 0.13), (0.09, 0.3), (0.085, 0.42), (0.045, 0.62), (0.06, 0.87)], 6, oben=False)
    # Parabelbogen aus glatten Basaltquadern mit runder Wasserschale im Scheitel, davor der breite Wasserfall
    M, W, Z, y0, ys = 0.2, 3.3, -1.1, -5.9, -0.95
    x0, x1, yo = M - 4.3, M + 4.3, -0.2
    f = on(STEIN)
    bogen = [(M + W * (k / 12 - 1), ys + (y0 - ys) * (k / 12 - 1) ** 2) for k in range(25)]
    for u0, u1 in ((x0, M - W), (M + W, x1)):
        f.face([(u0, y0, Z), (u1, y0, Z), (u1, yo, Z), (u0, yo, Z)], (0, 0, -1))
    nass = lit('bruch', 0x3f3d3a)
    for (a, c), (d, e) in zip(bogen, bogen[1:]):
        f.face([(a, c, Z), (d, e, Z), (d, yo, Z), (a, yo, Z)], (0, 0, -1))
        on(nass).face([(a, c, Z), (d, e, Z), (d, e, -0.22), (a, c, -0.22)], (M - (a + d) / 2, -1, 0))
        on(nass).face([(a, y0, -0.24), (d, y0, -0.24), (d, e, -0.24), (a, c, -0.24)], (0, 0, -1))
    def quer(k):  # Punkt der Bogenlinie und Richtung nach außen
        t = k / 11.5 - 1
        n = Vector((-2 * t * (y0 - ys) / W, 1)).normalized()
        return Vector((M + W * t, ys + (y0 - ys) * t * t)), n
    for k in range(23):
        (p0, n0), (p1, n1) = quer(k + 0.03), quer(k + 0.97)
        g, v = 0.5 if k % 2 else 0.42, Z - 0.05
        a0, a1, b0, b1 = p0, p1, p0 + n0 * g, p1 + n1 * g
        if min(b0.y, b1.y) > yo:
            continue
        b0.y, b1.y = min(b0.y, yo), min(b1.y, yo)
        HQ = lit('stein', (0x6f6c66, 0x7b7871, 0x66635e)[k % 3])
        on(HQ).face([(q.x, q.y, v) for q in (a0, a1, b1, b0)], (0, 0, -1))
        on(HQ).face([(b0.x, b0.y, v), (b1.x, b1.y, v), (b1.x, b1.y, Z), (b0.x, b0.y, Z)], (n0.x, n0.y, 0))
        on(HQ).face([(a0.x, a0.y, v), (a1.x, a1.y, v), (a1.x, a1.y, Z), (a0.x, a0.y, Z)], (-n0.x, -n0.y, 0))
    for u, n in ((x0, -1), (x1, 1)):
        f.face([(u, y0, Z), (u, y0, 0.0), (u, yo, 0.0), (u, yo, Z)], (n, 0, 0))
        for k in range(12):  # helle Eckquader der Vorlage
            t = 0.34 if k % 2 else 0.24
            b.quader(HELL, min(u, u - n * t * 1.3), max(u, u - n * t * 1.3), y0 + k * 0.47 + 0.02, y0 + k * 0.47 + 0.45, Z - 0.03, Z, True)
    on(HELL).face([(x0 - 0.1, 0.02, Z - 0.16), (x1 + 0.1, 0.02, Z - 0.16), (x1 + 0.1, 0.02, 0.1), (x0 - 0.1, 0.02, 0.1)], (0, 1, 0))
    b.quader(HELL, x0 - 0.1, x1 + 0.1, -0.22, 0.02, Z - 0.16, Z + 0.1, True)
    WA, S_ = Q.WASSER, lit('stein', 0x77736b)
    # Schale: halbrund, wulstiger Rand, steht aus dem Bogenscheitel vor
    schale = [(0.12, -1.95), (0.42, -1.86), (0.72, -1.66), (0.92, -1.42), (0.98, -1.34), (0.95, -1.27), (0.86, -1.27)]
    on(S_).grid([[(M + q * math.cos(i / 20 * TAU), y, -1.0 + q * 0.8 * math.sin(i / 20 * TAU)) for i in range(21)] for q, y in schale], lambda p: (p[0] - M, -0.4, p[2] + 1.0))
    on(WA).face([(M + 0.87 * math.cos(i / 20 * TAU), -1.3, -1.0 + 0.7 * math.sin(i / 20 * TAU)) for i in range(20)], (0, 1, 0))
    on(0x55585a).tube([(M, -1.05, -0.25), (M, -1.02, -0.7), (M, -1.12, -0.86)], 0.07, seg=8)
    on(WA).tube([(M, -1.1, -0.86), (M, -1.3, -0.92)], 0.05, seg=7)
    FALL = lit('wasser', 0xa9bcbd)
    for k in range(23):  # einzelne Wasserfäden über den Schalenrand
        a = lerp(math.pi * 1.06, math.pi * 1.94, k / 22) + r.uniform(-0.03, 0.03)
        x, z = M + 0.97 * math.cos(a), -1.0 + 0.8 * math.sin(a)
        d, g = Vector((math.cos(a), 0, math.sin(a))), r.uniform(0.02, 0.065)
        q = Vector((-d.z, 0, d.x)) * g
        weit, ende = r.uniform(0.18, 0.42), -5.5 if r.random() < 0.8 else r.uniform(-4.6, -3.4)
        rows = [[Vector((x, lerp(-1.27, ende, t * t), z)) + d * (weit * t) + q * s * (1 + 0.5 * t + 0.3 * math.sin(t * 9 + k)) for s in (-1, 1)] for t in (j / 7 for j in range(8))]
        on(0xdfe8e7 if k % 3 == 0 else FALL).grid(rows, d + Vector((0, 0.2, 0)))
        on(FALL).grid([[p - d * 0.01 for p in row] for row in rows], -d)
    for k in range(16):  # nasse Felsbrocken und Gischt am Fuß
        a = r.uniform(0, TAU)
        Q.fels(on, M + r.uniform(-2.4, 2.4), -5.5, -0.75 + r.uniform(-0.3, 0.2), 0.42, r.uniform(0.2, 0.42), 0.32, 60 + k, lit('fels', 0x4b4a45), 7, 5)
        on(0xe3eae8).ellipsoid((M + 0.95 * math.cos(a), -5.49, -1.95 + 0.45 * math.sin(a)), (r.uniform(0.14, 0.3), 0.05, r.uniform(0.12, 0.22)), 7, 4)
    # Wasserbecken und Trittplatten vor der Nische
    teil = [v for v in versetzt(dicht(MAUER, 1.0), 0.1) if -6 <= v[0] <= 5.9]
    on(WA).face([(5.9, -5.5, -9.2)] + [(x, -5.5, z) for x, z in teil] + [(-6.0, -5.5, -10.6), (-2, -5.5, -9.3), (2, -5.5, -9.0)], (0, 1, 0))
    for i in range(5):  # große Trittplatten, von Reihe zu Reihe versetzt
        for j in range(3):
            x, z = -4.7 + i * 2.32 + (0.55 if j % 2 else -0.1), -4.9 - j * 1.75 - 0.1 * abs(i - 2) * j
            on(lit('fels', (0xa39d8f, 0x969184, 0xada795)[(i + 2 * j) % 3])).rbox((1.9 + 0.16 * ((i + j) % 2), 0.32, 1.35), (x, -5.5 + 0.02 * ((i * j) % 3), z), 0.04)
    # Rhododendren vor der Mauer
    for k in range(17):
        re = k < 9
        x = r.uniform(8, 12) + k * 2.7 if re else -8.6 - (k - 9) * 2.5
        z = (-6.6 if x < 20 else -8.6 if x < 26 else -7.2 - (x - 26) * 0.45) if re else -8.2 - (-8.6 - x) * 0.36
        g = r.uniform(1.0, 1.5)
        Q.busch(on, x, boden_(x) - 0.1, z - 0.4 * (k % 2), g * 1.25, g * r.uniform(1.1, 1.5), g, 700 + k, ((0x3b5c2d, 0x476a35), (0x44662f, 0x52763b))[k % 2], 0.5, 0.16)
    # Terrasse: zwei Achteckbecken, niedrige Sitzmauer
    for x, z, keim in ((-5.5, 3.9, 1), (4.5, 4.9, 2)):
        y = H(x, z)
        acht = lambda q, v: [(x + q * math.cos(TAU * (i + 0.5) / 8), v, z + q * math.sin(TAU * (i + 0.5) / 8)) for i in range(9)]
        for a, c, n in ((acht(2.2, y - 0.3), acht(2.2, y + 0.42), 1), (acht(1.85, y + 0.1), acht(1.85, y + 0.42), -1)):
            on(lit('bruch', 0x6e6a62)).grid([a, c], lambda v, n=n: ((v[0] - x) * n, 0, (v[2] - z) * n))
        on(HELL).grid([acht(1.82, y + 0.45), acht(2.25, y + 0.45)], (0, 1, 0))
        on(HELL).grid([acht(2.25, y + 0.4), acht(2.25, y + 0.45)], lambda v: (v[0] - x, 0, v[2] - z))
        on(0x4a3b2c).face(acht(1.86, y + 0.28)[:-1], (0, 1, 0))
        for k in range(15):
            a, q = k * 2.4, 1.5 * math.sqrt((k + 0.5) / 15)
            Q.busch(on, x + q * math.cos(a), y + 0.2, z + q * math.sin(a), 0.36, 0.4, 0.36, keim * 50 + k, ((0x8f3f52, 0xa95568), (0xb9a13f, 0xc7b257), (0x5f7a3f, 0x6d8a4a))[k % 3], 0.7, 0.09)
    mauer(on, lit('bruch', 0x6e6a62), HELL, SITZ, H, 0.42, 0.4)
    return b.t.skins


# ---------------------------------------------------------------- Löffelwald

LOEFFEL = [(-4.8, 25.0), (-2.9, 26.0), (-0.8, 25.3), (-4.9, 27.1), (-3.2, 28.1), (-5.1, 28.8), (-1.4, 29.1), (-3.4, 30.0), (-5.4, 30.9), (-1.5, 31.1)]


def loeffelwald():
    """Kinetisches Windspiel: zehn gewölbte Edelstahlscheiben auf Masten, jede in einer anderen Richtung."""
    b = Bau()
    on, H, r = b.on, ort('loeffel'), random.Random(4)
    HELL, MITTE, MAST = 0xb9c3c6, 0xa2aeb3, 0x9aa1a4
    for i, (x, z) in enumerate(LOEFFEL):
        x, z = x + 3.2, z - 28.0
        y, h = H(x, z), 3.35 + 0.28 * ((i * 5) % 4) / 3
        Q.drehung(on, MAST, x, z, [(0.12, y - 0.1), (0.12, y + 0.03), (0.055, y + 0.05), (0.05, y + h - 0.55)], 10)
        P = steller(x, y + h, z, i * 1.93 + 0.4)
        R = 0.68
        for s in (-1, 1):  # flache Schale: außen gewölbt, innen hohl
            m, k = (HELL, 0.1) if s > 0 else (MITTE, 0.085)
            sk = on(m)
            def schale():
                rows = [[(R * q * math.cos(a), R * q * math.sin(a), k * (1 - q * q) - (0.0 if s > 0 else 0.012)) for a in (j / 24 * TAU for j in range(25))] for q in (0.001, 0.35, 0.65, 0.88, 1.0)]
                sk.grid(rows, (0, 0, s))
            sk.moved(schale, P)
        on(MAST).moved(lambda: on(MAST).tube([(0, -R - 0.05, 0.0), (0, -R + 0.25, 0.03)], 0.035, 7), P)
        on(MAST).moved(lambda: on(MAST).tube([(R * math.cos(a), R * math.sin(a), 0) for a in (j / 24 * TAU for j in range(25))], 0.014, 5, caps=False), P)
    return b.t.skins


# ---------------------------------------------------------------- Römische Gräberstraße

def graeberstrasse():
    """Abgüsse römischer Grab- und Weihesteine zu beiden Seiten des Wegs, Meilenstein, Schuppensäule und die Jupitersäule aus rotem Sandstein."""
    b = Bau()
    on, H, r = b.on, ort('graeber'), random.Random(70)
    KALK = [lit('fels', c) for c in (0xb4ad9c, 0xa9a292, 0xbdb7a7, 0x9f998b)]
    DUNK = 0x5c5648

    def kasten(P, mat, x0, x1, y0, y1, z0, z1):
        s = on(mat)
        s.moved(lambda: s.rbox((x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), 0.025), P)

    def nische(P, mat, u, v, br, h, z, keim, klein=False):  # Bogennische mit halbplastischer Figur
        s = on(DUNK if not klein else 0x6a6353)
        pts = [(u - br / 2, v), (u + br / 2, v)] + [(u + br / 2 * math.cos(a), v + h - br / 2 + br / 2 * math.sin(a)) for a in (k / 8 * math.pi for k in range(9))]
        s.face([P(x, y, z + 0.004) for x, y in pts], tuple(p - q for p, q in zip(P(0, 0, 1), P(0, 0, 0))))
        x, y, d = P(u, v + 0.02, z)
        B.stand(on, mat, x, y, d, h * 0.88, dreh=P.dreh, keim=keim, falten=5, mantel=False)

    def zeilen(P, u0, u1, v0, n, z):  # Inschrift
        s = on(DUNK)
        nr = tuple(p - q for p, q in zip(P(0, 0, 1), P(0, 0, 0)))
        for k in range(n):
            u = u0
            while u < u1 - 0.03:
                w = min(u1 - u, r.uniform(0.03, 0.1))
                s.face([P(u, v0 - k * 0.085, z + 0.003), P(u + w, v0 - k * 0.085, z + 0.003), P(u + w, v0 - k * 0.085 + 0.05, z + 0.003), P(u, v0 - k * 0.085 + 0.05, z + 0.003)], nr)
                u += w + 0.022

    def stein(x, z, dreh, art, keim):
        y = H(x, z) - 0.04
        P = steller(x, y, z, dreh + r.uniform(-0.06, 0.06))
        P = type('Lage', (), {'dreh': dreh, '__call__': staticmethod(P)})()
        m = KALK[keim % 4]
        if art == 'stele':  # Grabstele mit Giebel, Nische und Inschrift
            kasten(P, m, -0.48, 0.48, -0.15, 0.22, -0.26, 0.26)
            kasten(P, m, -0.4, 0.4, 0.2, 2.0, -0.16, 0.16)
            s = on(m)
            for d, n in ((-0.17, -1), (0.17, 1)):
                s.face([P(-0.44, 2.0, d), P(0.44, 2.0, d), P(0, 2.36, d)], tuple(p - q for p, q in zip(P(0, 0, n), P(0, 0, 0))))
            for e in (-1, 1):
                s.face([P(e * 0.44, 2.0, -0.17), P(e * 0.44, 2.0, 0.17), P(0, 2.36, 0.17), P(0, 2.36, -0.17)], tuple(p - q for p, q in zip(P(e, 1, 0), P(0, 0, 0))))
            nische(P, m, 0, 1.0, 0.56, 0.92, 0.16, keim)
            zeilen(P, -0.3, 0.3, 0.78, 6, 0.165)
        elif art == 'altar':  # Weihealtar mit Gesims und Rollen
            kasten(P, m, -0.42, 0.42, -0.15, 0.28, -0.34, 0.34)
            kasten(P, m, -0.32, 0.32, 0.26, 1.12, -0.25, 0.25)
            for k, (g, v) in enumerate(((0.36, 1.1), (0.4, 1.18), (0.44, 1.26))):
                kasten(P, m, -g, g, v, v + 0.1, -g + 0.07, g - 0.07)
            for e in (-1, 1):
                on(m).moved(lambda: on(m).tube([(e * 0.33, 1.42, -0.3), (e * 0.33, 1.42, 0.3)], 0.085, 10), P)
            zeilen(P, -0.24, 0.24, 0.96, 7, 0.255)
        elif art == 'pfeiler':  # hoher Pfeiler mit Rankenrelief, oben abgebrochen
            kasten(P, m, -0.32, 0.32, -0.15, 0.2, -0.28, 0.28)
            kasten(P, m, -0.27, 0.27, 0.18, 2.35, -0.22, 0.22)
            Q.fels(on, *P(0.02, 2.36, 0), 0.27, 0.12, 0.22, keim, m, 8, 5)
            s = on(m)
            for e in (-1, 1):
                s.moved(lambda: s.tube([(e * 0.12 * math.sin(k * 0.8), 0.4 + k * 0.11, 0.225) for k in range(17)], 0.022, 5), P)
                for k in range(8):
                    s.moved(lambda: s.ellipsoid((e * (0.04 + 0.13 * (k % 2)), 0.5 + k * 0.22, 0.225), (0.06, 0.05, 0.03), 7, 4), P)
        else:  # Meilenstein oder Schuppensäule
            h, q = (2.1, 0.27) if art == 'meile' else (1.75, 0.3)
            px, _, pz = P(0, 0, 0)
            Q.drehung(on, m, px, pz, [(q + 0.12, y - 0.15), (q + 0.12, y + 0.2), (q, y + 0.24), (q * 0.94, y + h)], 16)
            if art == 'meile':
                zeilen(P, -0.13, 0.13, 1.6, 9, q + 0.0)
            else:
                for j in range(9):
                    for k in range(12):
                        a = (k + 0.5 * (j % 2)) / 12 * TAU
                        on(m).ellipsoid((px + q * 0.97 * math.cos(a), y + 0.36 + j * 0.15, pz + q * 0.97 * math.sin(a)), (0.07, 0.09, 0.07), 6, 4)
        # Schild am Boden davor
        t = P(0.55, 0.1, 0.42)
        nr = Vector(P(0, 0.8, 0.6)) - Vector(P(0, 0, 0))
        e = [P(0.4, 0.06, 0.5), P(0.74, 0.06, 0.5), P(0.74, 0.17, 0.32), P(0.4, 0.17, 0.32)]
        on(0xc8ccca).face(e, tuple(nr))
        b.quader(0x8d8a82, t[0] - 0.13, t[0] + 0.13, y - 0.05, y + 0.09, t[2] - 0.1, t[2] + 0.1)

    W, O = TAU / 4, -TAU / 4  # Westreihe blickt nach Osten auf den Weg, Ostreihe nach Westen
    for i, (x, z, d, art) in enumerate(((-0.6, 11.9, W, 'meile'), (6.1, 11.8, O, 'schuppen'), (-0.6, 6.0, W, 'pfeiler'), (-0.9, -0.7, W, 'stele'), (3.0, -4.3, O, 'pfeiler'), (-1.3, -6.0, W, 'altar'), (1.9, -8.2, O, 'stele'), (-1.8, -10.2, W, 'stele'), (1.7, -11.7, O, 'altar'), (-2.4, -14.3, W, 'pfeiler'))):
        stein(x, z, d, art, i + 1)
    # Jupitersäule: roter Sandstein, Götterbilder in Nischen übereinander
    ROT = lit('fels', 0x93594a)
    x, z = 2.7, 18.2
    y = H(x, z) - 0.05
    L = type('Lage', (), {'dreh': 0.0, '__call__': staticmethod(steller(x, y, z, 0.0))})()
    kasten(L, ROT, -0.4, 0.4, -0.2, 0.18, -0.34, 0.34)
    kasten(L, ROT, -0.32, 0.32, 0.16, 2.5, -0.25, 0.25)
    kasten(L, ROT, -0.37, 0.37, 2.48, 2.62, -0.3, 0.3)
    for k in range(3):
        nische(L, ROT, 0, 0.3 + k * 0.74, 0.42, 0.68, 0.25, 20 + k, True)
    for tx, tz, d in ((0.2, 20.6, 0.3), (0.6, -13.6, -0.4)):  # Texttafeln auf Granitpfosten
        Q.tafel(on, tx, H(tx, tz), tz, 0.62, 0.5, d)
    return b.t.skins


# ---------------------------------------------------------------- Freilichtbühne

INNEN = [(-25.7, -8.5), (-24.9, -2.7), (-22.9, 2.8), (-19.9, 7.9), (-17.5, 10.6), (-14.7, 12.8), (-11.9, 14.4), (-9.0, 15.9), (-5.4, 17.1), (-1.8, 17.8), (1.8, 17.8), (5.4, 17.5), (8.8, 16.8), (11.9, 15.8), (15.2, 14.0), (21.4, 8.8), (24.5, 4.4), (26.7, -0.9), (28.0, -4.7)]
AUSSEN = [(28.9, -2.3), (28.8, 1.1), (27.8, 5.3), (26.0, 9.6), (24.3, 12.9), (21.9, 16.4), (19.7, 19.1), (17.7, 20.8), (15.1, 21.9), (10.7, 23.7), (6.0, 24.8), (1.3, 25.0), (-4.7, 24.6), (-8.9, 23.7), (-12.6, 22.1), (-16.4, 20.1), (-19.5, 18.0), (-21.4, 16.4), (-23.0, 14.9), (-23.9, 13.1), (-25.0, 10.5), (-26.1, 7.6), (-26.8, 4.3), (-27.2, 1.8), (-27.6, -1.7), (-27.7, -6.5)]
TIEF, STUFE, REIHEN = 0.82, 0.44, 9


def innen(x, z, ring):
    on = False
    for (ax, az), (cx, cz) in zip(ring, ring[1:] + ring[:1]):
        if (az > z) != (cz > z) and x < (cx - ax) * (z - az) / (cz - az) + ax:
            on = not on
    return on


def buehne():
    """Freilichtbühne: neun Sitzstufen im Halbrund am Hang, zwei Treppen, Hecke auf der Krone."""
    b = Bau()
    on, H, r = b.on, ort('buehne'), random.Random(3)
    KANTE, SETZ, TRITT = lit('fels', 0x9d988b), lit('bruch', 0x857f73), lit('rasen', 0x7c7a55)
    basis = dicht(INNEN, 1.15)
    ring = INNEN + AUSSEN
    for k in range(REIHEN):
        a, m, c = versetzt(basis, k * TIEF), versetzt(basis, k * TIEF + 0.36), versetzt(basis, (k + 1) * TIEF + 0.02)
        y0, y1 = 0.1 + k * STUFE, 0.1 + (k + 1) * STUFE
        drin = [innen(*versetzt(basis, k * TIEF + 0.4)[i], ring) for i in range(len(basis))]
        for i in range(len(basis) - 1):
            if not (drin[i] and drin[i + 1]):
                continue
            n = (a[i][0] - c[i][0], 0, a[i][1] - c[i][1])
            V = lambda q, y: (q[0], y, q[1])
            on(SETZ).face([V(a[i], y0 - 0.35), V(a[i + 1], y0 - 0.35), V(a[i + 1], y1 - 0.12), V(a[i], y1 - 0.12)], n)
            v0, v1 = versetzt([a[i], a[i + 1]], -0.04)
            on(KANTE).face([V(v0, y1 - 0.13), V(v1, y1 - 0.13), V(v1, y1), V(v0, y1)], n)
            on(KANTE).face([V(v0, y1), V(v1, y1), V(m[i + 1], y1), V(m[i], y1)], (0, 1, 0))
            on(KANTE).face([V(v0, y1 - 0.13), V(v1, y1 - 0.13), V(a[i + 1], y1 - 0.13), V(a[i], y1 - 0.13)], (0, -1, 0))
            on(TRITT).face([V(m[i], y1 - 0.015), V(m[i + 1], y1 - 0.015), V(c[i + 1], y1 - 0.015), V(c[i], y1 - 0.015)], (0, 1, 0))
            for j, e in ((i, i - 1), (i + 1, i + 2)):  # Wangen an den Enden
                if not (0 <= e < len(basis) and drin[e]):
                    t = (a[j][0] - a[i if j != i else i + 1][0], 0, a[j][1] - a[i if j != i else i + 1][1])
                    on(SETZ).face([V(a[j], y0 - 0.5), V(c[j], y0 - 0.5), V(c[j], y1), V(a[j], y1)], t)
    # zwei Treppen: halbe Zwischenstufen in Laufrichtung
    for p0, p1 in (((13.5, 15.1), (16.6, 21.3)), ((-17.5, 10.6), (-22.0, 15.6))):
        d = (Vector(p1) - Vector(p0)).normalized()
        for k in range(REIHEN):
            x, z = p0[0] + d.x * (k * TIEF - 0.2), p0[1] + d.y * (k * TIEF - 0.2)
            y = 0.1 + k * STUFE
            P = steller(x, y, z, math.atan2(d.x, d.y))
            on(KANTE).moved(lambda: on(KANTE).rbox((1.9, STUFE / 2 + 0.3, 0.42), (0, STUFE / 4 - 0.15, 0), 0.015), P)
    # geschnittene Hecke auf der Krone zwischen den Treppen
    q = [v for v in versetzt(basis, REIHEN * TIEF + 1.5) if -17 < v[0] < 14.5]
    L = lit('laub', 0x3f6230)
    vo, hi = versetzt(q, -0.4), versetzt(q, 0.4)
    y0, y1 = [H(*v) - 0.1 for v in q], [H(*v) + 1.15 for v in q]
    band(on, L, vo, hi, y0, y1, 1)
    for i, e in ((0, 1), (len(q) - 1, len(q) - 2)):
        on(L).face([(vo[i][0], y0[i], vo[i][1]), (hi[i][0], y0[i], hi[i][1]), (hi[i][0], y1[i], hi[i][1]), (vo[i][0], y1[i], vo[i][1])], (q[i][0] - q[e][0], 0, q[i][1] - q[e][1]))
    return b.t.skins
