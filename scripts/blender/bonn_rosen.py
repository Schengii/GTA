"""Rosengarten der Rheinaue: Rundbrunnen mit Fontänenkranz, zehn Heckenringe mit Hochstammrosen und Kugelbäume; dazu zwei Paare sichelförmiger
Rosenbeete mit Hecken und Bogenpergola. Umrisse der Beete und Hecken aus OpenStreetMap (`bonn/Rosengarten.json`), Reihen, Bäume und Pergolen nach
dem Luftbild. Genordet um den Standort in `ORT`."""
import math
import random

from mathutils import Vector

import bonn_garten as Q
import bonn_werk as W
from autos import TAU, lerp
from bauwerk import Bau, lit
from bonn_denkmal import steller
from bonn_gast import kiste
from bonn_gelaende import boden
from bonn_park import dicht

M = (-7082.0, 2617.0)
ORT = {'brunnen': (-7082.0, 2617.0, 16.4), 'west': (-7122.0, 2587.0, 16.9), 'sued': (-7056.0, 2661.0, 16.8)}
LAUB = (0x5f8238, 0x6d8c3e, 0x567a35, 0x7a9446)
HECKE = lit('laub', 0x3b5e2a)
SORTEN = [(0xc2243a, 0x9d1830), (0xe99ab0, 0xf2b9c6), (0xf3eee2, 0xe9dfc8), (0xe9c03c, 0xf2d774), (0xe8835a, 0xf0a47e), (0x7e1428, 0x5e0f20), (0xd65b8c, 0xe684a8)]
HOLZ = lit('holz', 0x7a6048)


def lage(name):
    """Höhe über dem Standort und Umrisse im Maß des Modells."""
    x0, z0, y0 = ORT[name]
    return (lambda x, z: boden(x0 + x, z0 + z) - y0), (lambda p: [(x + M[0] - x0, z + M[1] - z0) for x, z in p])


def schnitte(ring, c, quer):
    """Abschnitte der Geraden x = c (quer=0) oder z = c (quer=1) im Umriss."""
    s = []
    for a, b in zip(ring, ring[1:] + ring[:1]):
        p, q = a[quer], b[quer]
        if (p > c) != (q > c):
            s.append(lerp(a[1 - quer], b[1 - quer], (c - p) / (q - p)))
    s.sort()
    return list(zip(s[::2], s[1::2]))


def bluete(on, farbe, p, n, g, r):
    """Kleine Blüte: Fünfeck mit dunklerer Mitte."""
    t = n.cross(Vector((0.3, 0.2, 0.93))).normalized()
    q, a0 = n.cross(t), r.uniform(0, TAU)
    on(farbe).face([p + (t * math.cos(a0 + k * TAU / 5) + q * math.sin(a0 + k * TAU / 5)) * g for k in range(5)], n)


def reihe(on, a, b, H, h, br, gruen, sorte, r, blueten=6.5, unten=0.0):
    """Rosen in einer Reihe: buschiger Rücken mit unruhiger Kontur, darauf Blüten."""
    L = math.dist(a, b)
    n = max(2, round(L / 0.55))
    d = Vector((b[0] - a[0], 0, b[1] - a[1])) / L
    s = Vector((-d.z, 0, d.x))
    rows, K = [], []
    for i in range(n + 1):
        t = i / n
        x, z = lerp(a[0], b[0], t), lerp(a[1], b[1], t)
        e = 0.35 if i in (0, n) else 1.0
        w, k = br * e * r.uniform(0.78, 1.2), h * (0.5 if i in (0, n) else 1) * r.uniform(0.8, 1.15)
        c = Vector((x, H(x, z) + unten, z)) + s * r.uniform(-0.06, 0.06)
        K.append((c, w, k))
        rows.append([c + s * (u * w) + Vector((0, v * k, 0)) for u, v in ((-0.7, -0.1), (-1.0, 0.45), (-0.55, 0.88), (0.1, 1.0), (0.75, 0.82), (1.0, 0.4), (0.7, -0.1))])
    m = [(p[0].x, p[0].y, p[0].z) for p in K]
    achse = lambda p: min(m, key=lambda q: (q[0] - p[0]) ** 2 + (q[2] - p[2]) ** 2)
    on(gruen).grid([[tuple(p) for p in row] for row in rows], lambda p: (lambda q: (p[0] - q[0], p[1] - q[1] - 0.1, p[2] - q[2]))(achse(p)))
    for _ in range(int(L * blueten)):
        i = min(n - 1, int(r.random() * n))
        (c, w, k), (c2, w2, k2), t = K[i], K[i + 1], r.random()
        g = r.uniform(0.15, 0.85) * math.pi
        nn = (s * math.cos(g) + Vector((0, math.sin(g) * 0.9, 0))).normalized()
        p = c.lerp(c2, t) + s * (math.cos(g) * lerp(w, w2, t) * 0.92) + Vector((0, (0.35 + 0.66 * math.sin(g)) * lerp(k, k2, t), 0))
        bluete(on, r.choice(sorte), p + nn * 0.02, (nn + Vector((r.uniform(-0.4, 0.4), 0.3, r.uniform(-0.4, 0.4)))).normalized(), r.uniform(0.05, 0.085), r)
    for _ in range(int(L * 5)):  # einzelne Triebe lockern die Kontur
        i = min(n - 1, int(r.random() * n))
        (c, w, k), g = K[i], r.uniform(0.1, 0.9) * math.pi
        nn = (s * math.cos(g) + Vector((0, math.sin(g), 0))).normalized()
        Q.blattflaeche(on, gruen, c + d * r.uniform(-0.3, 0.3) + s * (math.cos(g) * w) + Vector((0, (0.35 + 0.72 * math.sin(g)) * k, 0)), nn, r.uniform(0.08, 0.14), r)


def beet(on, ring, quer, H, r, start, abstand=1.05, je=6, blueten=6.5):
    """Beet aus Reihen quer zur Länge, alle `je` Reihen eine andere Sorte; dazwischen bleibt ein Pflegegang frei."""
    lo, hi = min(p[quer] for p in ring), max(p[quer] for p in ring)
    c, i = lo + 0.8, 0
    h = br = 0.6
    while c < hi - 0.5:
        if i % je == 0:
            sorte = SORTEN[(start + (i // je) * 3) % len(SORTEN)]
            h, br, gruen = r.uniform(0.42, 0.72), r.uniform(0.3, 0.42), lit('laub', LAUB[(i // je + start) % len(LAUB)])
        for u, v in schnitte(ring, c, quer):
            if v - u > 1.3:
                a, b = ((c, u + 0.35), (c, v - 0.35)) if quer == 0 else ((u + 0.35, c), (v - 0.35, c))
                reihe(on, a, b, H, h, br, gruen, sorte, r, blueten)
        i += 1
        c += abstand if i % je else abstand * 1.7


def hecke(on, ring, H, h, r, dichte=11):
    """Geschnittene Hecke über einem Umriss: senkrechte Seiten, ebene Krone, an den Kanten einzelne Blätter."""
    ring = W.links(ring)
    p = dicht(ring + ring[:1], 1.6)
    for a, b in zip(p, p[1:]):
        L = math.dist(a, b)
        if L < 1e-3:
            continue
        n = (-(b[1] - a[1]) / L, 0, (b[0] - a[0]) / L)
        on(HECKE).face([(a[0], H(*a) - 0.12, a[1]), (b[0], H(*b) - 0.12, b[1]), (b[0], H(*b) + h, b[1]), (a[0], H(*a) + h, a[1])], n)
        for _ in range(int(L * dichte)):
            t, y = r.random(), h * (1 - 0.75 * r.random() ** 2.2)
            x, z = lerp(a[0], b[0], t), lerp(a[1], b[1], t)
            Q.blattflaeche(on, HECKE, Vector((x + n[0] * 0.02, H(x, z) + y, z + n[2] * 0.02)), Vector((n[0], 0.5, n[2])), r.uniform(0.06, 0.1), r)
    W.deckel(lambda m: Schraege(on(m), H, h), HECKE, [q for q in p[:-1]], 0)


class Schraege:
    """Legt waagerechte Flächen auf das Gelände (Höhe `h` darüber)."""

    def __init__(self, s, H, h):
        self.s, self.H, self.h = s, H, h

    def face(self, pts, n):
        self.s.face([(x, self.H(x, z) + self.h, z) for x, _, z in pts], n)


def pergola(on, linie, H, r):
    """Laubengang aus Kantholz im Bogen: Stützenpaare, Längsbalken, Querhölzer, Kletterrosen an den Stützen."""
    L = sum(math.dist(a, b) for a, b in zip(linie, linie[1:]))
    n = round(L / 2.9)
    p, weg, k = [], 0.0, 0
    for a, b in zip(linie, linie[1:]):
        d = math.dist(a, b)
        while k <= n and k * L / n <= weg + d + 1e-6:
            t = (k * L / n - weg) / d
            p.append((lerp(a[0], b[0], t), lerp(a[1], b[1], t)))
            k += 1
        weg += d
    paare = []
    for i, (x, z) in enumerate(p):
        a, b = p[max(0, i - 1)], p[min(len(p) - 1, i + 1)]
        d = Vector((b[0] - a[0], b[1] - a[1])).normalized()
        y = H(x, z)
        q = [(x - d.y * s * 1.15, z + d.x * s * 1.15) for s in (-1, 1)]
        paare.append((q, y + 2.35))
        for u, v in q:
            P = steller(u, H(u, v), v, -math.atan2(d.y, d.x))
            on(HOLZ).moved(lambda: kiste(on, HOLZ, (0.13, y + 2.35 - H(u, v), 0.13), (0, (y + 2.35 - H(u, v)) / 2, 0)), P)
            on(0x55585b).moved(lambda: kiste(on, 0x55585b, (0.16, 0.22, 0.16), (0, 0.08, 0)), P)
        P = steller(x, y + 2.53, z, -math.atan2(d.y, d.x))
        on(HOLZ).moved(lambda: kiste(on, HOLZ, (0.09, 0.17, 3.1), (0, 0, 0)), P)
        if i % 2 == 0:  # Kletterrose
            u, v = q[(i // 2) % 2]
            sorte = SORTEN[(i // 2) % len(SORTEN)]
            for j in range(5):
                yy = 0.45 + j * 0.5
                g = Vector((u + r.uniform(-0.12, 0.12), H(u, v) + yy, v + r.uniform(-0.12, 0.12)))
                for _ in range(20):
                    n_ = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized()
                    Q.blattflaeche(on, lit('laub', LAUB[j % 4]), g + Vector((n_.x * 0.3, n_.y * 0.33, n_.z * 0.3)), n_, r.uniform(0.09, 0.15), r, True)
                for _ in range(7):
                    n_ = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized()
                    bluete(on, r.choice(sorte), g + Vector((n_.x * 0.37, n_.y * 0.36, n_.z * 0.37)), n_, r.uniform(0.05, 0.085), r)
    for ((a, b), y0), ((c, d), y1) in zip(paare, paare[1:]):
        for (x0, z0), (x1, z1) in ((a, c), (b, d)):
            for w in (0,):
                L_ = math.hypot(x1 - x0, z1 - z0)
                e = Vector((x1 - x0, 0, z1 - z0)) / L_
                P0, P1, s = Vector((x0, y0, z0)) - e * 0.12, Vector((x1, y1, z1)) + e * 0.12, Vector((-e.z, 0, e.x)) * 0.045
                for v, m_ in ((s, 1), (-s, -1)):
                    on(HOLZ).face([P0 + v, P1 + v, P1 + v + Vector((0, 0.16, 0)), P0 + v + Vector((0, 0.16, 0))], s * m_)
                on(HOLZ).face([P0 + s, P1 + s, P1 - s, P0 - s], (0, -1, 0))
        for t in (0.25, 0.5, 0.75):  # Querlatten
            u, v = Vector((lerp(a[0], c[0], t), lerp(y0, y1, t) + 0.19, lerp(a[1], c[1], t))), Vector((lerp(b[0], d[0], t), lerp(y0, y1, t) + 0.19, lerp(b[1], d[1], t)))
            q = (v - u).normalized()
            on(HOLZ).tube([tuple(u - q * 0.35), tuple(v + q * 0.35)], 0.035, seg=4)


def hochstamm(on, x, y, z, sorte, r, h=1.0, k=0.27):
    """Stammrose: dünner Stamm am Stab, runde Krone voller Blüten."""
    on(0x6b5638).tube([(x, y - 0.05, z), (x + r.uniform(-0.03, 0.03), y + h, z)], 0.016, seg=4, caps=False)
    on(0x9b8a62).tube([(x + 0.05, y, z), (x + 0.05, y + h * 0.95, z)], 0.012, seg=4)
    c = Vector((x, y + h + k * 0.5, z))
    on(lit('laub', LAUB[1])).ellipsoid(tuple(c), (k, k * 0.85, k), 8, 5)
    for i in range(34):
        n = Vector((r.gauss(0, 1), r.gauss(0.1, 1), r.gauss(0, 1))).normalized()
        p = c + Vector((n.x * k, n.y * k * 0.87, n.z * k))
        if i % 3:
            Q.blattflaeche(on, lit('laub', LAUB[i % 4]), p, n, r.uniform(0.06, 0.1), r)
        else:
            bluete(on, r.choice(sorte), p + n * 0.03, n, r.uniform(0.045, 0.07), r)


def ringhecke(on, x, z, H, r, sorte):
    """Buchsring mit fünf Stammrosen in der Mitte."""
    y, n = H(x, z), 18
    prof = [(1.55, -0.1), (1.56, 0.44), (1.48, 0.52), (1.12, 0.52), (1.04, 0.44), (1.04, 0.05)]
    ring = [(math.cos(k / n * TAU), math.sin(k / n * TAU)) for k in range(n + 1)]
    on(HECKE).grid([[(x + c * q, y + v, z + s * q) for c, s in ring] for q, v in prof], lambda p: ((p[0] - x) * (math.hypot(p[0] - x, p[2] - z) - 1.3), 0.1, (p[2] - z) * (math.hypot(p[0] - x, p[2] - z) - 1.3)))
    for _ in range(120):
        a, q, v = r.uniform(0, TAU), *r.choice(((1.57, r.uniform(0.1, 0.5)), (1.5, 0.52), (1.1, 0.52)))
        Q.blattflaeche(on, HECKE, Vector((x + math.cos(a) * q, y + v, z + math.sin(a) * q)), Vector((math.cos(a) * 0.6, 0.8, math.sin(a) * 0.6)), r.uniform(0.05, 0.09), r)
    on(0x4b3a29).face([(x + c * 1.05, y + 0.06, z + s * 1.05) for c, s in ring[:-1]], (0, 1, 0))
    for k in range(5):
        a = k * TAU / 4 + 0.4
        q = 0.62 if k < 4 else 0
        hochstamm(on, x + q * math.cos(a), y + 0.05, z + q * math.sin(a), sorte, r, r.uniform(0.85, 1.05))


def kugelbaum(on, x, z, H, r, k=1.0):
    """Kugelförmig geschnittener Trompetenbaum: kurzer Stamm, dichte flachrunde Krone."""
    y, f = H(x, z), Q.rauschen(r.randrange(999))
    on(lit('holz', 0x6d5b48)).tube([(x, y - 0.1, z), (x + 0.04, y + 1.3 * k, z - 0.03), (x, y + 2.7 * k, z)], lambda t: lerp(0.15, 0.1, t) * k, seg=8, caps=False)
    for j in range(6):
        a = j * TAU / 6 + 0.3
        on(0x6d5b48).tube([(x, y + 2.1 * k, z), (x + 1.0 * k * math.cos(a), y + 2.9 * k, z + 1.0 * k * math.sin(a))], lambda t: lerp(0.06, 0.03, t) * k, seg=5, caps=False)
    R, HK, cy = 2.35 * k, 1.75 * k, y + 3.75 * k
    gr = lit('laub', 0x3d6426)
    def P(th, a):
        n = Vector((math.cos(th) * math.cos(a), math.sin(th), math.cos(th) * math.sin(a)))
        q = 1 + 0.13 * f(n * 1.6)
        return Vector((x + n.x * R * q, cy + (n.y * HK if n.y > 0 else n.y * HK * 0.62) * q, z + n.z * R * q)), n
    on(gr).grid([[tuple(P(-math.pi / 2 + math.pi * j / 9, (i % 16) / 16 * TAU)[0]) for i in range(17)] for j in range(10)], lambda p: (p[0] - x + 1e-4, p[1] - cy, p[2] - z))
    for i in range(330):
        p, n = P(math.asin(r.uniform(-0.9, 1)), r.uniform(0, TAU))
        Q.blattflaeche(on, lit('laub', (0x4a7a2c, 0x3d6426, 0x568534)[i % 3]), p + n * r.uniform(-0.04, 0.12), (n + Vector((0, 0.35, 0))).normalized(), r.uniform(0.2, 0.36) * k, r, i % 3 == 0)


RINGE = [(-20.1, 6.8), (-17.9, -1.5), (-13.3, -8.5), (-6.9, -14.1), (0.9, -17.7), (17.4, -0.7), (13.5, 7.3), (7.6, 13.0), (0.2, 17.5), (-8.3, 19.0)]
BAEUME = [(-12.5, 19.9), (-21.9, 19.7), (-21.5, 10.6), (-21.1, 2.3), (-17.5, -5.3), (-11.9, -12.4), (-4.1, -17.2), (4.8, -20.1), (17.0, 4.2), (11.8, 11.2), (-3.5, 20.3), (20.1, -4.2), (4.8, 16.8)]
B0 = (0.3, -1.0)


def brunnen():
    b, r = Bau(), random.Random(79)
    on, (H, hier) = b.on, lage('brunnen')
    D = W.vorlage('Rosengarten')
    x0, z0 = B0
    STEIN, WEISS = lit('stein', 0x7a7064), 0xe9f1f3
    Q.drehung(on, STEIN, x0, z0, [(8.62, -0.35), (8.62, 0.14), (8.56, 0.19), (8.14, 0.19), (8.1, 0.14), (8.1, -0.6)], 56, oben=False)
    on(Q.WASSER).face([(x0 + 8.11 * math.cos(k / 56 * TAU), -0.1, z0 + 8.11 * math.sin(k / 56 * TAU)) for k in range(56)], (0, 1, 0))
    for a in (0.35, 0.35 + math.pi / 2):  # Rohrkreuz knapp unter der Oberfläche
        on(0x6d7a7c).tube([(x0 - 7.9 * math.cos(a), -0.1, z0 - 7.9 * math.sin(a)), (x0 + 7.9 * math.cos(a), -0.1, z0 + 7.9 * math.sin(a))], 0.05, seg=6)
    def strahl(p, dick, tropfen):
        on(WEISS).tube(p, lambda t: dick * (0.7 + 0.9 * t), seg=4, caps=False)
        for _ in range(tropfen):
            i = r.randrange(len(p) // 3, len(p) - 1)
            q, s = Vector(p[i]).lerp(Vector(p[i + 1]), r.random()), r.uniform(0.018, 0.04)
            on(WEISS).ellipsoid((q.x + r.uniform(-0.06, 0.06), q.y + r.uniform(-0.09, 0.05), q.z + r.uniform(-0.06, 0.06)), (s, s * 1.4, s), 4, 3)
    n = 30
    for k in range(n):  # Kranz: Bögen vom Rand nach innen
        a = k / n * TAU
        w, hoch = r.uniform(2.6, 3.0), r.uniform(1.05, 1.25)
        P = [(x0 + (7.95 - w * t) * math.cos(a + 0.05 * t), -0.08 + 4 * hoch * t * (1 - t), z0 + (7.95 - w * t) * math.sin(a + 0.05 * t)) for t in (j / 10 for j in range(11))]
        strahl(P, 0.012, 7)
        on(0x5b6365).tube([(P[0][0], -0.3, P[0][2]), P[0]], 0.03, seg=5)
        on(WEISS).ellipsoid((P[-1][0], -0.09, P[-1][2]), (0.2, 0.03, 0.2), 7, 3)
    for k in range(9):  # Mittelfontäne
        a, q = k * TAU / 8, (0.0 if k == 8 else 0.55)
        hoch = 2.7 if k == 8 else r.uniform(1.8, 2.3)
        x, z = x0 + q * math.cos(a), z0 + q * math.sin(a)
        ab = 0.16 if q else 0.0
        P = [(x + ab * t * t * math.cos(a), -0.1 + hoch * (1 - (1 - t) ** 2), z + ab * t * t * math.sin(a)) for t in (j / 7 for j in range(8))]
        strahl(P, 0.034 if q else 0.055, 16)
        P = [(x + (ab + 0.3 * t) * math.cos(a + 0.4), hoch - 0.1 - hoch * t * t, z + (ab + 0.3 * t) * math.sin(a + 0.4)) for t in (j / 6 for j in range(7))]
        strahl(P, 0.014, 12)
    for k in range(16):  # Schaum
        a, q = r.uniform(0, TAU), r.uniform(0.2, 1.3)
        on(WEISS).ellipsoid((x0 + q * math.cos(a), -0.09, z0 + q * math.sin(a)), (r.uniform(0.12, 0.3), 0.04, r.uniform(0.12, 0.3)), 7, 3)
    beet(on, hier(D['beet'][0]), 0, H, r, 1, 0.8, 99, 9.0)
    for i, (x, z) in enumerate(RINGE):
        ringhecke(on, x, z, H, r, SORTEN[(i * 2 + 1) % len(SORTEN)])
    for x, z in BAEUME:
        kugelbaum(on, x, z, H, r, r.uniform(0.92, 1.08))
    # Rundbank um den Baum auf der Wegeinsel
    x, z = BAEUME[1]
    y = H(x, z)
    for k in range(12):
        a0, a1 = (k + 0.03) / 12 * TAU, (k + 0.97) / 12 * TAU
        for q0, q1 in ((0.95, 1.12), (1.15, 1.32), (1.35, 1.52)):
            p = [(x + q * math.cos(a), y + 0.45, z + q * math.sin(a)) for q, a in ((q0, a0), (q0, a1), (q1, a1), (q1, a0))]
            on(HOLZ).face(p, (0, 1, 0))
            on(HOLZ).face([p[3], p[2], (p[2][0], y + 0.4, p[2][2]), (p[3][0], y + 0.4, p[3][2])], (math.cos((a0 + a1) / 2), 0, math.sin((a0 + a1) / 2)))
        c, s = math.cos(a0), math.sin(a0)
        on(0x3c4043).tube([(x + 1.45 * c, y - 0.05, z + 1.45 * s), (x + 1.45 * c, y + 0.41, z + 1.45 * s), (x + 1.0 * c, y + 0.41, z + 1.0 * s), (x + 1.0 * c, y - 0.05, z + 1.0 * s)], 0.022, seg=4)
    for i in (5, 6):
        beet(on, hier(D['beet'][i]), 1, H, r, i, 1.0, 5)
    for i in (0, 1):
        hecke(on, hier(D['hecke'][i]), H, 0.8, r)
    return b.t.skins


def beete(name, nr, hk, quer, linie, keim, rund=()):
    b, r = Bau(), random.Random(keim)
    on, (H, hier) = b.on, lage(name)
    D = W.vorlage('Rosengarten')
    for j, i in enumerate(nr):
        beet(on, hier(D['beet'][i]), quer, H, r, keim + j * 2)
    for i in hk:
        hecke(on, hier(D['hecke'][i]), H, 0.8, r)
    pergola(on, dicht(hier(linie), 1.0), H, r)
    for x, z in hier(rund):  # kleine Rundbeete im Rasen
        on(0x4b3a29).face([(x + 1.45 * math.cos(k / 14 * TAU), H(x, z) + 0.05, z + 1.45 * math.sin(k / 14 * TAU)) for k in range(14)], (0, 1, 0))
        s = SORTEN[r.randrange(len(SORTEN))]
        for v in (-0.85, 0, 0.85):
            w = math.sqrt(1.3 ** 2 - v * v)
            reihe(on, (x - w, z + v), (x + w, z + v), H, 0.55, 0.36, lit('laub', LAUB[0]), s, r, 9.0)
    return b.t.skins


def west():
    return beete('west', (3, 4), (4, 5), 1, [(-59.4, -26.6), (-58.6, -21.5), (-57.2, -16.8), (-55.4, -12), (-53.2, -8), (-50.6, -4.2), (-47.6, -0.9), (-43.6, 2.4)], 3, [(-55.5, -61.9), (-53.7, -54.8), (-58.8, -46.4), (-59.6, -41.2)])


def sued():
    return beete('sued', (1, 2), (2, 3), 0, [(-5.6, 44.3), (-3.5, 47.2), (-1.2, 50), (1.7, 52.4), (5, 54.8), (8.8, 57), (13.2, 58.9), (18.9, 60.6)], 4)
