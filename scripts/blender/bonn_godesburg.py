"""Godesburg über Bad Godesberg: Bergfried mit Wehrgang-Konsolen, Reste von Palas, Eckturm und Ringmauer aus Basalt und Trachyt, dazwischen die
Betonbauten von Gottfried Böhm (Restaurant, Terrassenhalle mit rundem Loch für den Baum, Wohnflügel) und der Aufzugturm. Genordet um die Achse des
Bergfrieds (x nach Osten, z nach Süden), y = 0 ist der Burghof. Lage und Höhen aus Luftbild und Oberflächenmodell, Einzelheiten nach freien Fotos."""
import math
import random

from mathutils import Vector

import bonn_garten as Q
import bonn_werk as W
from autos import TAU, lerp
from bauwerk import HALLE, L, Bau, Loch, Wand, lit
from bonn_gast import dachschirm, gelaender, kiste, tisch
from bonn_innenstadt import Rundwand

MAUER, MAUER2, TURM, TURM2 = lit('bruch', 0x8f7d66), lit('bruch', 0x86745f), lit('bruch', 0xa8967a), lit('bruch', 0xa18e72)
KRONE, TRACHYT, KONSOLE = lit('fels', 0x7f735f), 0xb0a48e, 0x4b4744
# Steine der Mauern: Basalt, Tuff und Trachyt durcheinander; am Turm nach der Sanierung heller
BUNT = tuple(lit('fels', c) for c in (0x6d5e4c, 0x5c5248, 0x7f6d57, 0x4f4a45, 0x877660, 0x665746, 0x746453))
HELL = tuple(lit('fels', c) for c in (0x9a876b, 0x8a795f, 0xa99678, 0x76695a, 0xb3a184, 0x937f63, 0x857257))
BETON, BETON2, BETON3 = lit('fels', 0xb2a48c), 0x9d917c, 0x8a7f6e
RAHMEN, KIES, MOOS, STAHL = 0x2b2a29, 0x6b6a69, lit('rasen', 0x87695a), 0x23262a
EFEU = lit('laub', 0x3f5c2a)
r = random.Random(1583)


def hof(x, z):
    """Höhe des Burghofs: steigt nach Osten um 40 cm."""
    return -0.12 + 0.4 * max(0.0, min(1.0, (x + 14) / 24))


def basalt(w, u0, u1, y0, y1, frei=lambda u, y: True, reihe=0.42, o=0.0, keim=1, dichte=0.92, farben=BUNT):
    """Vorstehende Bruchsteine in unregelmäßigen Lagen: gerundete Vierecke, in der Mitte leicht gewölbt."""
    z = random.Random(keim * 131)
    n = max(1, round((y1 - y0) / (reihe * 0.8)))
    for j in range(n):
        y, h = y0 + (j + 0.5) * (y1 - y0) / n, (y1 - y0) / n
        u = u0 + z.uniform(0.0, 0.3)
        while u < u1 - 0.2:
            br = h * z.uniform(0.9, 2.1)
            if u + br > u1:
                break
            if z.random() < dichte and frei(u + br / 2, y):
                a, c, k = br / 2 - 0.018, h / 2 - 0.016, z.uniform(0.86, 1.0)
                m = (u + br / 2, y + z.uniform(-0.012, 0.012))
                p = [(m[0] + a * s * z.uniform(0.86, 1.0), m[1] + c * t * k * z.uniform(0.82, 1.0)) for s, t in ((-1, -0.8), (-0.1, -1), (0.95, -0.8), (1, 0.7), (0.2, 1), (-0.9, 0.85))]
                mat, q = farben[z.randrange(len(farben))], w.P(*m, o + z.uniform(0.035, 0.07))
                for e, f in zip(p, p[1:] + p[:1]):
                    v = [q, w.P(*e, o + 0.008), w.P(*f, o + 0.008)]
                    aus = w.V((e[0] + f[0]) / 2 - m[0], (e[1] + f[1]) / 2 - m[1], 0.25)
                    w.on(mat).face(v, aus(v[0]) if callable(aus) else aus)
            u += br + 0.012


class Weg:
    """Mauerflucht entlang eines Linienzugs (von außen gesehen links nach rechts), Ecken auf Gehrung; gleiche Aufrufe wie `Wand`."""

    def __init__(self, on, pts, zu=False):
        self.on, self.p, n = on, pts, len(pts)
        self.s = [0.0]
        for a, b in zip(pts, pts[1:]):
            self.s.append(self.s[-1] + math.dist(a, b))
        self.L = self.s[-1]
        d = [((b[0] - a[0]) / math.dist(a, b), (b[1] - a[1]) / math.dist(a, b)) for a, b in zip(pts, pts[1:])]
        self.n = []
        for i in range(n):
            a, b = d[i - 1 if i else (n - 2 if zu else 0)], d[i if i < n - 1 else (0 if zu else n - 2)]
            u = (-(a[1] + b[1]), a[0] + b[0])
            l = math.hypot(*u) or 1
            k = max(0.5, (u[0] * -b[1] + u[1] * b[0]) / l)
            self.n.append((u[0] / l / k, u[1] / l / k))

    def P(self, u, y, o=0.0):
        i = next((i for i in range(len(self.p) - 1) if u <= self.s[i + 1] + 1e-9), len(self.p) - 2)
        t = (u - self.s[i]) / (self.s[i + 1] - self.s[i])
        a, b, m, q = self.p[i], self.p[i + 1], self.n[i], self.n[i + 1]
        return (lerp(a[0], b[0], t) + lerp(m[0], q[0], t) * o, y, lerp(a[1], b[1], t) + lerp(m[1], q[1], t) * o)

    def V(self, u, y, o):  # Richtung einer Fläche: hängt von der Stelle ab
        def f(p):
            i = min(range(len(self.p) - 1), key=lambda i: math.dist(((self.p[i][0] + self.p[i + 1][0]) / 2, (self.p[i][1] + self.p[i + 1][1]) / 2), (p[0], p[2])))
            a, b = self.p[i], self.p[i + 1]
            l = math.dist(a, b)
            c, s = (b[0] - a[0]) / l, (b[1] - a[1]) / l
            return (c * u - s * o, y, s * u + c * o)
        return f


def ruine(w, y0, krone, dick, mat, keim, loch=(), anzug=0.0, hoch=2.0, u0=0.0, u1=None, schritt=0.55, zerfall=0.22, kappe=KRONE, enden=(True, True), hinten=True, stufe=0.3):
    """Mauer mit verwitterter Krone: `krone(u)` ist die mittlere Höhe, `anzug` verbreitert den Fuß beidseits über die Höhe `hoch`. Löcher:
    (u, y, Breite, Höhe, bogen)."""
    z, u1, on = random.Random(keim), w.L if u1 is None else u1, w.on
    us = {u0, u1, *(s for s in getattr(w, 's', ()) if u0 < s < u1)}
    for u, y, br, h, bogen in loch:
        us |= {u - br / 2 + br * k / (8 if bogen else 1) for k in range((8 if bogen else 1) + 1)}
    fest = sorted(us)
    us = []
    for a, b in zip(fest, fest[1:]):
        n = max(1, round((b - a) / schritt))
        us += [a] + [lerp(a, b, (k + z.uniform(-0.25, 0.25)) / n) for k in range(1, n)]
    us.append(u1)
    top, zuletzt = [], 0.0
    for u in us:  # Zerfall in Stufen: Nachbarn brechen oft gemeinsam aus
        zuletzt = zuletzt if z.random() < stufe else z.uniform(-zerfall, zerfall)
        top.append(krone(u) + zuletzt)
    aus = lambda y: anzug * max(0.0, 1 - (y - y0) / hoch) ** 1.7

    def band(a, b, ya, yb, yc, yd):
        """Vorder- und Rückseite zwischen den Linien ya→yb (unten) und yc→yd (oben)."""
        st = [t for t in (y0 + hoch * 0.33, y0 + hoch * 0.66, y0 + hoch) if anzug and max(ya, yb) + 0.05 < t < min(yc, yd) - 0.05]
        li = [(ya, yb)] + [(t, t) for t in st] + [(yc, yd)]
        for (p, q), (c, d) in zip(li, li[1:]):
            on(mat).face([w.P(a, p, aus(p)), w.P(b, q, aus(q)), w.P(b, d, aus(d)), w.P(a, c, aus(c))], fl(w, a, b, 1))
            if hinten:
                on(mat).face([w.P(a, p, -dick - aus(p)), w.P(b, q, -dick - aus(q)), w.P(b, d, -dick - aus(d)), w.P(a, c, -dick - aus(c))], fl(w, a, b, -1))

    for (a, ta), (b, tb) in zip(zip(us, top), zip(us[1:], top[1:])):
        m, frei = (a + b) / 2, []
        for u, y, br, h, bogen in loch:
            if u - br / 2 < m < u + br / 2:
                f = lambda t, u=u, y=y, br=br, h=h, bogen=bogen: y + h - (br / 2 - math.sqrt(max(0.0, (br / 2) ** 2 - (t - u) ** 2)) if bogen else 0)
                frei.append((y, y, f(a), f(b)))
        an = (y0, y0)
        for ya, yb, yc, yd in sorted(frei):
            band(a, b, *an, ya, yb)
            on(TRACHYT).face([w.P(a, ya, 0), w.P(b, yb, 0), w.P(b, yb, -dick), w.P(a, ya, -dick)], (0, 1, 0))
            if yc >= min(ta, tb):  # Fenster ohne Sturz: oben ausgebrochen
                an = None
                break
            on(mat).face([w.P(a, yc, 0), w.P(b, yd, 0), w.P(b, yd, -dick), w.P(a, yc, -dick)], (0, -1, 0))
            an = (yc, yd)
        if not an:
            continue
        band(a, b, *an, ta, tb)
        # Krone: in der Mitte höher als an den Rändern
        c, d, h = (ta + z.uniform(0.03, 0.12)), (tb + z.uniform(0.03, 0.12)), -dick / 2
        on(kappe).face([w.P(a, ta, 0), w.P(b, tb, 0), w.P(b, d, h), w.P(a, c, h)], up(w, a, b, 0.5))
        on(kappe).face([w.P(a, ta, -dick), w.P(b, tb, -dick), w.P(b, d, h), w.P(a, c, h)], up(w, a, b, -0.5))
    for u, y, br, h, bogen in loch:  # Laibungen
        for s in (-1, 1):
            e = u + s * br / 2
            o = min(y + h - (br / 2 if bogen else 0), krone(e))
            on(mat).face([w.P(e, y, 0), w.P(e, o, 0), w.P(e, o, -dick), w.P(e, y, -dick)], entlang(w, e, -s))
    for u, t, s, ja in ((u0, top[0], -1, enden[0]), (u1, top[-1], 1, enden[1])):
        if ja:
            li = [y0, y0 + hoch * 0.33, y0 + hoch * 0.66, y0 + hoch, t] if anzug else [y0, t]
            for p, q in zip(li, li[1:]):
                on(mat).face([w.P(u + s * aus(p), p, aus(p)), w.P(u + s * aus(q), q, aus(q)), w.P(u + s * aus(q), q, -dick - aus(q)), w.P(u + s * aus(p), p, -dick - aus(p))], entlang(w, u, s))


def fl(w, a, b, s):
    p, q = w.P((a + b) / 2, 0, 0), w.P((a + b) / 2, 0, 1)
    return ((q[0] - p[0]) * s, 0, (q[2] - p[2]) * s)


def up(w, a, b, s):
    n = fl(w, a, b, s)
    return (n[0], 1.0, n[2])


def entlang(w, u, s):
    e = 0.05
    p, q = w.P(max(0, u - e), 0, 0), w.P(min(w.L, u + e), 0, 0)
    return ((q[0] - p[0]) * s, 0, (q[2] - p[2]) * s)


def efeu(w, u0, u1, y0, y1, keim, o=0.02, dick=0.35, blatt=0.55):
    """Efeupolster an der Mauer: beulige Fläche mit ausgefranstem Rand, davor einzelne Triebe."""
    z = random.Random(keim)
    nu, ny = max(2, round((u1 - u0) / 0.8)), max(2, round((y1 - y0) / 0.8))
    rows = []
    for j in range(ny + 1):
        row = []
        for i in range(nu + 1):
            rand = i in (0, nu) or j in (0, ny)
            u, y = lerp(u0, u1, i / nu), lerp(y0, y1, j / ny)
            if rand:
                u, y = u + z.uniform(-0.3, 0.3), y + z.uniform(-0.35, 0.35)
            row.append(w.P(max(0.0, min(w.L, u)), y, o + (0 if rand else dick * z.uniform(0.35, 1.0))))
        rows.append(row)
    m = fl(w, max(0.0, u0), min(w.L, u1), 1)
    w.on(EFEU).grid(rows, (m[0], 0.25, m[2]))
    for _ in range(int((u1 - u0) * (y1 - y0) * blatt)):
        u, y = z.uniform(u0, u1), z.uniform(y0, y1)
        p = w.P(max(0.0, min(w.L, u)), y, o + dick * 0.95)
        Q.blattflaeche(w.on, (0x4a6b2f, 0x3b5727, 0x587a38)[z.randrange(3)], Vector(p), Vector((m[0], 0.3, m[2])), z.uniform(0.13, 0.24), z)


def scheiben(w, u0, u1, y0, y1, feld=1.6, quer=(), o=0.0, glas=HALLE):
    """Glasfront mit dunklen Stahlprofilen."""
    w.q(glas, u0, u1, y0, y1, o)
    n = max(1, round((u1 - u0) / feld))
    for k in range(n + 1):
        u = lerp(u0, u1, k / n)
        w.bar(RAHMEN, max(u0, u - 0.04), min(u1, u + 0.04), y0, y1, o, o + 0.07, bottom=False)
    for y in (y0 + 0.04, *quer, y1 - 0.04):
        w.bar(RAHMEN, u0, u1, y - 0.04, y + 0.04, o, o + 0.055, ends=False)


def bergfried(b):
    """31 m hoher Rundturm: bruchsteinerner Fuß, Schaft mit Schlitzen, Konsolkranz des alten Wehrgangs, schmaleres Obergeschoss, Plattform mit Flagge."""
    on, X = b.on, 0.1
    n = 48
    ring = lambda ra, k: (X + ra * math.cos(k / n * TAU), ra * math.sin(k / n * TAU))
    def mantel(mat, prof):
        if '#' not in str(mat):
            on(mat).grid([[(ring(ra, k)[0], y, ring(ra, k)[1]) for k in range(n + 1)] for ra, y in prof], lambda p: (p[0] - X, 1e-3, p[2]))
            return
        for k in range(n):
            on(mat).ids = {}
            on(mat).grid([[(ring(ra, i)[0], y, ring(ra, i)[1]) for i in (k, k + 1)] for ra, y in prof], lambda p: (p[0] - X, 1e-3, p[2]))
        on(mat).ids = {}
    mantel(MAUER, [(5.75, -1.2), (5.6, 0.6), (5.5, 1.95)])
    mantel(TRACHYT, [(5.5, 1.95), (5.62, 1.97), (5.62, 2.12), (5.4, 2.3)])
    mantel(TURM2, [(5.4, 2.3), (5.32, 10.0), (5.28, 18.1)])
    mantel(TRACHYT, [(5.28, 18.72), (5.86, 18.74), (5.86, 18.92), (4.86, 19.06)])
    mantel(TURM, [(5.28, 18.1), (5.28, 18.72)])
    mantel(TURM, [(4.86, 19.06), (4.82, 25.0), (4.78, 30.25)])
    mantel(TRACHYT, [(4.78, 30.55), (5.0, 30.57), (5.0, 30.7)])
    mantel(TURM2, [(5.0, 30.7), (4.98, 31.42)])
    mantel(KONSOLE, [(4.98, 31.42), (5.04, 31.44), (5.04, 31.54), (4.45, 31.56)])
    on(TURM2).grid([[(ring(4.45, k)[0], y, ring(4.45, k)[1]) for k in range(n + 1)] for y in (30.68, 31.56)], lambda p: (X - p[0], 1e-3, -p[2]))
    on(BETON2).face([(*ring(4.45, k)[:1], 30.7, ring(4.45, k)[1]) for k in range(n)], (0, 1, 0))
    for k in range(40):  # doppelte Kragsteine des Wehrgangs
        g = (k + 0.5) / 40 * TAU
        c, s = math.cos(g), math.sin(g)
        for ra, y0, y1, br in ((5.62, 18.0, 18.32, 0.17), (5.82, 18.32, 18.73, 0.19)):
            P = lambda a, y, q: (X + a * c - q * s, y, a * s + q * c)
            on(KONSOLE).face([P(ra, y0 + 0.08, -br), P(ra, y0 + 0.08, br), P(ra, y1, br), P(ra, y1, -br)], (c, 0, s))
            on(KONSOLE).face([P(ra, y0 + 0.08, -br), P(ra, y0 + 0.08, br), P(5.25, y0, br), P(5.25, y0, -br)], (0, -1, 0))
            for q in (-1, 1):
                on(KONSOLE).face([P(5.25, y0, q * br), P(ra, y0 + 0.08, q * br), P(ra, y1, q * br), P(5.25, y1, q * br)], (-s * q, 0, c * q))
    for k in range(44):  # Rundbogenfries unter der Brüstung
        g = (k + 0.5) / 44 * TAU
        c, s = math.cos(g), math.sin(g)
        P = lambda a, y, q: (X + a * c - q * s, y, a * s + q * c)
        for y0, y1, ra in ((30.12, 30.56, 4.97),):
            on(KONSOLE).face([P(ra, y0 + 0.12, -0.1), P(ra, y0 + 0.12, 0.1), P(ra, y1, 0.1), P(ra, y1, -0.1)], (c, 0, s))
            on(KONSOLE).face([P(ra, y0 + 0.12, -0.1), P(ra, y0 + 0.12, 0.1), P(4.76, y0, 0.1), P(4.76, y0, -0.1)], (0, -1, 0))
            for q in (-1, 1):
                on(KONSOLE).face([P(4.76, y0, q * 0.1), P(ra, y0 + 0.12, q * 0.1), P(ra, y1, q * 0.1), P(4.76, y1, q * 0.1)], (-s * q, 0, c * q))
    # Schießscharten und Fenster mit Trachytgewänden
    for g, y, br, h in ((0.95, 12.1, 0.3, 1.1), (2.2, 12.3, 0.3, 1.1), (1.6, 7.6, 0.34, 1.7), (1.75, 15.6, 0.3, 1.0), (3.5, 15.4, 0.3, 1.0), (4.6, 11.0, 0.32, 1.4), (5.6, 14.9, 0.3, 1.0), (4.9, 5.4, 0.32, 1.5), (0.3, 6.4, 0.3, 1.2),
                        (1.35, 20.2, 0.36, 1.2), (2.05, 20.2, 0.36, 1.2), (1.3, 24.0, 0.55, 1.0), (2.1, 24.0, 0.5, 1.0), (1.3, 27.8, 0.55, 0.75), (2.15, 27.8, 0.55, 0.75), (3.4, 24.2, 0.5, 1.0), (3.45, 27.9, 0.5, 0.75), (4.5, 20.4, 0.36, 1.2), (4.55, 24.1, 0.55, 1.0),
                        (4.6, 27.8, 0.55, 0.75), (5.7, 24.0, 0.5, 1.0), (5.75, 27.9, 0.5, 0.75), (0.1, 20.3, 0.36, 1.2), (0.15, 27.9, 0.5, 0.75)):
        ra = (5.4 - 0.0075 * y) if y < 18 else 4.86 - 0.0072 * (y - 19)
        t = Wand(on, (X + ra * math.cos(g) + math.sin(g), ra * math.sin(g) - math.cos(g)), (X + ra * math.cos(g) - math.sin(g), ra * math.sin(g) + math.cos(g)))
        if t.n[0] * math.cos(g) + t.n[2] * math.sin(g) < 0:
            t = Wand(on, (X + ra * math.cos(g) - math.sin(g), ra * math.sin(g) + math.cos(g)), (X + ra * math.cos(g) + math.sin(g), ra * math.sin(g) - math.cos(g)))
        t.q(0x15130f, 1 - br / 2, 1 + br / 2, y, y + h, 0.02)
        for s in (-1, 1):
            t.bar(TRACHYT, *sorted((1 + s * br / 2, 1 + s * (br / 2 + 0.16))), y, y + h, -0.1, 0.035, top=False, bottom=False)
        t.bar(TRACHYT, 1 - br / 2 - 0.3, 1 + br / 2 + 0.3, y + h, y + h + 0.24, -0.1, 0.04)
        t.bar(TRACHYT, 1 - br / 2 - 0.24, 1 + br / 2 + 0.24, y - 0.18, y, -0.1, 0.05)
    for lo, hi, ra, di in ((-0.4, 1.9, 5.55, 0.9), (2.4, 8.4, 5.37, 0.62), (8.4, 17.8, 5.31, 0.2), (19.3, 29.9, 4.83, 0.2)):  # vorstehende Basaltbrocken, unten dicht
        w = Rundwand(on, (X, 0), ra, 0.0, -TAU)
        basalt(w, 0.05, w.L - 0.05, lo, hi, reihe=0.4, keim=int(lo * 7) + 40, dichte=di, farben=BUNT if hi < 2 else HELL)
    # Plattform: Ausstieg mit Glashaube, Mast
    b.quader(BETON3, -1.9, 0.5, 30.7, 31.0, -1.6, 0.7)
    for (x0, x1, z0, z1) in ((-1.8, 0.4, -1.5, 0.6),):
        p = [(x0, z1), (x1, z1), (x1, z0), (x0, z0)]
        for i in range(4):
            scheiben(Wand(on, p[i], p[(i + 1) % 4], 0), 0, math.dist(p[i], p[(i + 1) % 4]), 31.0, 32.0 if i % 2 else 32.0, 1.1)
        b.quader(RAHMEN, x0 - 0.06, x1 + 0.06, 32.0, 32.08, z0 - 0.06, z1 + 0.06, True)
    W.fahne(b, 1.3, 0.9, 9.6, (0xc4232b, 0xf0c21c), y=30.7, br=2.0, lang=3.2, dreh=-0.9, quer=True)


PAL = W.links([(-10.1, -13.3), (-7.1, -25.4), (5.9, -23.6), (10.4, -22.6), (19.2, -19.8), (18.5, -15.8), (17.9, -8.9), (12.9, -7.4)])


def palas(b):
    """Nordflügel: außen alte Mauer mit Glasband und Betondach darüber, im Hof die Bruchsteinwand des Palas mit gezackter Krone, im Westen der bewachsene Eckturm."""
    on = b.on
    W.deckel(on, KIES, W.einzug(PAL, 0.3), 6.95)
    for i in range(len(PAL)):
        a, e = PAL[i], PAL[(i + 1) % len(PAL)]
        w = Wand(on, a, e)
        if w.n[2] < -0.7:  # Talseite
            ruine(w, -7.6, lambda u: 2.75 + 0.25 * math.sin(u * 0.9 + i), 0.7, MAUER, 70 + i, enden=(False, False), zerfall=0.16, loch=[(u, -0.4, 0.9, 1.2, False) for u in W_REIHE(w.L)])
            basalt(w, 0.1, w.L - 0.1, -5.6, 2.4, keim=21 + i, dichte=0.4, reihe=0.5)
            for u in W_REIHE(w.L):
                w.q('glas', u - 0.45, u + 0.45, -0.4, 0.8, -0.45)
            scheiben(w, 0, w.L, 2.6, 5.75, 1.75, (3.6,), o=-0.35)
            w.bar(BETON, 0, w.L, 5.75, 7.15, -0.6, 0.3, back=True)
            w.bar(BETON3, 0, w.L, 7.15, 7.22, -0.65, 0.34, back=True)
            on(BETON2).face([w.P(0, 5.75, 0.3), w.P(w.L, 5.75, 0.3), w.P(w.L, 5.75, -0.6), w.P(0, 5.75, -0.6)], (0, -1, 0))
        elif w.n[0] < -0.7:  # Westgiebel am Burgtor
            ruine(w, -6.4, lambda u: 7.35 + 0.9 * (u > w.L - 3.4) + 0.35 * math.sin(u * 1.7), 0.75, MAUER2, 90, zerfall=0.3, loch=[(3.4, -2.6, 1.1, 2.1, False), (5.6, 3.2, 0.8, 1.3, False)], enden=(True, False))
            w.q('glas', 2.85, 3.95, -2.6, -0.5, -0.5), w.q('glas', 5.2, 6.0, 3.2, 4.5, -0.5)
            basalt(w, 0.2, w.L - 3.2, -3.6, 6.9, lambda u, y: not (2.6 < u < 4.2 and -2.9 < y < -0.3 or 4.9 < u < 6.3 and 2.9 < y < 4.8), keim=33, dichte=0.55, reihe=0.5)
        elif w.n[2] > 0.7 and w.L > 10:  # Hofseite: Trachytrahmen und Fenster in der alten Mauer
            fen = [(2.6, 1.0, 1.25, 2.3), (7.4, 1.0, 1.25, 2.3), (12.2, 1.0, 1.25, 2.3), (17.2, 1.0, 1.25, 2.3), (21.6, 0.1, 1.5, 4.6)]
            krone = lambda u: 7.25 + 0.55 * (0.5 + 0.5 * math.sin(u * 2.45)) ** 2 + 0.25 * math.sin(u * 0.6)
            ruine(w, -1.4, krone, 0.8, MAUER, 55, loch=[(u, y, br, h, False) for u, y, br, h in fen], zerfall=0.16, schritt=0.42, enden=(True, True))
            weg = lambda u, y: all(abs(u - f[0]) > f[2] / 2 + 0.38 or not f[1] - 0.45 < y < f[1] + f[3] + 0.45 for f in fen)
            basalt(w, 0.05, w.L - 0.05, -0.3, 6.9, weg, keim=11, dichte=0.94, reihe=0.36)
            for u, y, br, h in fen:
                for s in (-1, 1):
                    w.bar(TRACHYT, *sorted((u + s * br / 2, u + s * (br / 2 + 0.26))), y - 0.1, y + h + 0.24, -0.3, 0.05, bottom=False)
                w.bar(TRACHYT, u - br / 2, u + br / 2, y + h, y + h + 0.24, -0.3, 0.05)
                w.bar(TRACHYT, u - br / 2 - 0.26, u + br / 2 + 0.26, y - 0.22, y, -0.3, 0.1)
                scheiben(w, u - br / 2, u + br / 2, y, y + h, 1.4, (y + h * 0.7,) if h > 3 else (), o=-0.32)
            w.bar(0x4a5a50, 0.7, 1.75, 2.3, 2.85, 0.0, 0.08)  # Bronzetafel
            w.bar(BETON, 18.9, w.L, 5.0, 5.3, 0, 2.6)  # Vordach zur Terrassenhalle
        else:
            w.bar(BETON, 0, w.L, 4.0, 7.15, -0.5, 0.0, bottom=False, back=True)
    # Eckturm am Burgtor, ganz im Efeu
    X, Z, R = -7.5, -23.5, 2.0
    g = lambda ra, y, k: (X + ra * math.cos(k / 20 * TAU), y, Z + ra * math.sin(k / 20 * TAU))
    on(MAUER2).grid([[g(ra, y, k) for k in range(21)] for ra, y in ((2.5, -7.6), (2.15, -4.0), (R, 0.0), (R, 8.3))], lambda p: (p[0] - X, 1e-3, p[2] - Z))
    on(KRONE).face([g(R, 8.3, k) for k in range(20)], (0, 1, 0))
    w = Rundwand(on, (X, Z), R, 0.0, -TAU)
    w.n = None
    z, NU, NY = random.Random(4), 18, 15
    beule = [[z.uniform(0.15, 0.55) for _ in range(NU)] for _ in range(NY + 1)]
    on(EFEU).grid([[(lambda q, y: (X + q * math.cos(k / NU * TAU), y, Z + q * math.sin(k / NU * TAU)))((R + beule[j][k % NU]) if 0 < j < NY else R - 0.3, lerp(-3.6, 9.0, j / NY) + (z.uniform(-0.5, 0.5) if j == 0 else 0)) for k in range(NU + 1)] for j in range(NY + 1)], lambda p: (p[0] - X, 0.3, p[2] - Z))
    on(EFEU).face([(X + (R - 0.3) * math.cos(k / NU * TAU), 9.0, Z + (R - 0.3) * math.sin(k / NU * TAU)) for k in range(NU)], (0, 1, 0))
    for _ in range(260):
        a, y = z.uniform(0, TAU), z.uniform(-3.2, 9.0)
        Q.blattflaeche(on, (0x4a6b2f, 0x3b5727, 0x587a38)[z.randrange(3)], Vector((X + (R + 0.5) * math.cos(a), y, Z + (R + 0.5) * math.sin(a))), Vector((math.cos(a), 0.3, math.sin(a))), z.uniform(0.14, 0.26), z)
    # Rest eines Mauerturms in der Talseite
    w = Wand(on, (10.3, -23.4), (6.2, -24.4))
    ruine(w, -6.6, lambda u: 9.6 - 1.6 * abs(u - 1.9), 1.5, MAUER2, 17, zerfall=0.35, anzug=0.35, hoch=4.0)
    basalt(w, 0.2, w.L - 0.2, -3.0, 7.6, keim=9, dichte=0.5, reihe=0.48, o=0.02)
    # Eisensteg über dem Burgtor
    b.quader(BETON3, -13.2, -8.6, 1.55, 1.75, -18.6, -16.7, True)
    for z0 in (-18.6, -16.7):
        w = Wand(on, (-13.2, z0), (-8.6, z0)) if z0 > -17 else Wand(on, (-8.6, z0), (-13.2, z0))
        w.bar(STAHL, 0, w.L, 3.55, 3.65, -0.03, 0.03, back=True)
        for i in range(24):
            for j in range(9):
                if (i + j) % 2:
                    u, y = i * w.L / 24, 1.75 + j * 0.2
                    w.bar(STAHL, u, u + w.L / 24, y, y + 0.2, -0.02, 0.02, back=True, ends=False, top=False, bottom=False)
        w.bar(STAHL, 0, w.L, 1.55, 1.8, -0.04, 0.04, back=True)


def W_REIHE(laenge, abstand=3.4):
    n = max(1, int(laenge / abstand))
    return [laenge * (k + 0.5) / n for k in range(n)] if laenge > 2.5 else []


WEST = W.links([(-18.3, -20.7), (-16.6, -19.6), (-15.4, -18.3), (-14.3, -17), (-11.6, -9.9), (-14.8, -6.4), (-19.1, 2.6), (-20.5, 5.4), (-23.2, 4.1), (-26.1, 2.7), (-25.7, 1.9), (-27.3, 1.1), (-26.3, -0.9), (-27.7, -1.5), (-26.4, -4.2), (-27.7, -4.8), (-26.2, -8.0), (-25.6, -7.7), (-23.4, -12.4), (-20.9, -17.6)])
RING = [(-15.6, -20.4), (-17.6, -22.2), (-19.6, -21.0), (-22.4, -17.3), (-25.2, -12.8), (-27.6, -8.0), (-29.2, -3.2), (-29.3, 0.4), (-28.2, 4.2), (-26.4, 7.4), (-24.2, 9.3)]


def westfluegel(b):
    """Wohnflügel: sägezahnförmige Betonfront über der alten Ringmauer, flaches Dach; am Südende der Ringmauer der offene Bogen neben dem Aufzugsteg."""
    on = b.on
    ring = WEST
    W.deckel(on, KIES, W.einzug(ring, 0.25), 6.4)
    W.deckel(on, BETON2, W.einzug(ring, -0.45), 5.55, -1)
    W.gesims(on, BETON, ring, [(0.0, 6.42), (0.0, 6.62), (0.5, 6.6), (0.45, 5.55)])
    W.gesims(on, BETON3, W.einzug(ring, 0.3), [(0.0, 6.4), (0.0, 6.62), (0.3, 6.62)])
    for i in range(len(ring)):
        w = Wand(on, ring[i], ring[(i + 1) % len(ring)])
        aussen = w.n[0] < -0.35 or w.n[2] < -0.6
        y0 = 2.0 if aussen and w.n[0] < -0.35 and w.P(0, 0)[2] > -19 else -6.0
        if w.L > 2.2 and not (w.n[0] < 0 and w.n[2] > 0.5):
            m, br = w.L / 2, min(w.L - 0.9, 2.4)
            fen = [Loch(m, 3.5, br, 1.75, 'glas', cols=2, rahmen=RAHMEN)]
            if w.L > 6 and not aussen:
                n = int(w.L / 2.9)
                fen = [Loch(w.L * (k + 0.5) / n, y, 1.7, h, 'glas', cols=2, rahmen=RAHMEN) for k in range(n) for y, h in ((3.4, 1.85), (0.15, 2.3)) if y > 3 or w.P(w.L * (k + 0.5) / n, 0)[2] > -7]
            w.flaeche(BETON, y0, 5.6, fen, t=0.25, laibung=BETON2)
            if not aussen and w.L > 6:
                w.bar(BETON2, 0, w.L, 2.75, 3.05, 0, 0.12)
        if y0 < -5 and w.P(w.L / 2, 0)[2] < -9:  # alter Mauersockel am Burgtor
            w.bar(MAUER2, 0, w.L, -6.0, 2.45, 0, 0.14, bottom=False)
            basalt(w, 0.05, w.L - 0.05, -4.6, 2.3, keim=80 + i, dichte=0.6, reihe=0.42, o=0.14)
        else:
            w.q(BETON, 0, w.L, y0, 5.6)
    w = Weg(on, RING)
    fen = [w.L - q for q in (11.6, 15.6, 19.8, 24.4)]
    def krone(u):
        u = w.L - u
        return 1.2 + 2.6 * min(1.0, u / 3.2) if u < 3.2 else 4.0 + 0.2 * math.sin(u * 0.8) if u < 30 else 3.3
    ruine(w, -10.2, krone, 0.9, MAUER2, 7, zerfall=0.3, anzug=0.5, hoch=5.0, loch=[(w.L - 3.9, 0.5, 1.5, 2.5, True)] + [(u, 1.0, 1.15, 1.35, False) for u in fen])
    for u in fen:
        for s in (-1, 1):
            w.on(TRACHYT).grid([[w.P(u + s * 0.575, y, o) for o in (0.05, -0.4)] for y in (1.0, 2.35)], entlang(w, u, -s))
            w.on(TRACHYT).grid([[w.P(u + s * q, y, 0.05) for q in (0.575, 0.8)] for y in (0.8, 2.6)], fl(w, u - 0.1, u + 0.1, 1))
        w.on(TRACHYT).grid([[w.P(u + q, y, 0.05) for q in (-0.575, 0.575)] for y in (2.35, 2.6)], fl(w, u - 0.1, u + 0.1, 1))
        w.on('glas').grid([[w.P(u + q, y, -0.4) for q in (-0.575, 0.575)] for y in (1.0, 2.35)], fl(w, u - 0.1, u + 0.1, 1))
    frei = lambda u, y: all(abs(u - q) > 1.0 or not 0.5 < y < 2.9 for q in fen) and not (2.9 < w.L - u < 4.9 and 0.2 < y < 3.3)
    basalt(w, w.L - 25.6, w.L - 0.6, -4.9, 3.5, lambda u, y: frei(u, y) and (w.L - u > 3.4 or y < 0.8), keim=3, dichte=0.6, reihe=0.46, o=0.02)
    efeu(w, 0.1, w.L - 25.4, -4.2, 6.2, 5, dick=0.8)
    efeu(w, w.L - 9.2, w.L - 5.6, -4.6, 2.2, 6)
    w = Wand(on, WEST[0], WEST[1])
    # Aufzugturm aus Waschbeton mit Tür und Steg
    X, Z, R = -27.5, 14.5, 1.65
    b.dreh(lit('fels', 0xaca598), X, Z, [(R, -11.8), (R, -7.0)], 24, False)
    b.dreh(lit('fels', 0xb1aa9d), X, Z, [(R + 0.012, -7.0), (R + 0.012, -2.9)], 24, False)
    b.dreh(lit('fels', 0xaca598), X, Z, [(R, -2.9), (R, 1.3)], 24, False)
    b.dreh(lit('fels', 0xb1aa9d), X, Z, [(R + 0.012, 1.3), (R + 0.012, 4.0)], 24)
    dx, dz = 0.72, -0.694
    P = lambda s, q, y: (X + dx * s - dz * q, y, Z + dz * s + dx * q)
    for q0, q1, y0, y1, s0, s1, mat in ((-0.9, 0.9, -0.2, 2.5, 1.2, 1.85, RAHMEN), (-0.62, 0.62, -0.1, 2.15, 1.85, 1.87, 0x8f7f68), (-1.05, 1.05, 2.5, 2.62, 1.2, 2.5, BETON3)):
        c = [P(s, q, y) for y in (y0, y1) for s, q in ((s0, q0), (s1, q0), (s1, q1), (s0, q1))]
        for f, n in (((0, 1, 5, 4), (dz, 0, -dx)), ((1, 2, 6, 5), (dx, 0, dz)), ((2, 3, 7, 6), (-dz, 0, dx)), ((4, 5, 6, 7), (0, 1, 0)), ((0, 1, 2, 3), (0, -1, 0))):
            on(mat).face([c[i] for i in f], n)
    on(RAHMEN).face([P(1.88, -0.02, -0.1), P(1.88, 0.02, -0.1), P(1.88, 0.02, 2.15), P(1.88, -0.02, 2.15)], (dx, 0, dz))
    for y, mat, o in ((-0.13, 0x8d8a84, 1), (-0.42, STAHL, -1)):
        on(mat).face([P(1.5, -0.85, y), P(8.0, -0.85, y), P(8.0, 0.85, y), P(1.5, 0.85, y)], (0, o, 0))
    for q in (-0.85, 0.85):
        on(STAHL).face([P(1.5, q, -0.42), P(8.0, q, -0.42), P(8.0, q, -0.1), P(1.5, q, -0.1)], (-dz * q, 0, dx * q))
        gelaender(on, [P(1.7, q, 0)[::2], P(6.7, q, 0)[::2]], lambda x, z: -0.12, 1.05, STAHL, 1.7)
        for k in range(38):
            s = 1.8 + k * 0.13
            on(STAHL).tube([P(s, q, -0.1), P(s, q, 0.93)], 0.008, seg=3, caps=False)


OST = [(12.9, -7.4), (18.0, -8.9), (18.6, -15.6), (34.8, -15.3), (34.3, -7.0), (32.1, -3.0), (31.2, 0.2), (30.0, 3.0), (29.1, 6.2), (17.6, 21.3), (9.6, 20.8), (11.5, 8.0), (12.9, 2.8)]
LOCH = (16.9, 11.2, 3.4)


def terrassenhalle(b):
    """Böhms Terrassenhalle: Betonplatte auf wenigen Stützen über dem alten Mauerring, im Norden verglast, im Süden offen, in der Platte ein rundes Loch für den Baum."""
    on, X, Z, R = b.on, *LOCH
    ring = W.links(OST)
    n = 32
    kreis = [(X + R * math.cos(k / n * TAU), Z + R * math.sin(k / n * TAU)) for k in range(n)]
    # Platte mit Loch: Streifen zwischen Kreis und Umriss (Umriss auf dieselben Winkel gebracht), der Rest als eigene Fläche
    sued = [(11.5, 8.0), (12.75, 3.4), (29.9, 3.4), (29.1, 6.2), (17.6, 21.3), (9.6, 20.8)]
    def rand(g):
        c, s = math.cos(g), math.sin(g)
        best = 99
        for (ax, az), (bx, bz) in zip(sued, sued[1:] + sued[:1]):
            ex, ez = bx - ax, bz - az
            det = c * -ez + s * ex
            if abs(det) > 1e-9:
                t = ((ax - X) * -ez + (az - Z) * ex) / det
                v = (c * (az - Z) - s * (ax - X)) / det
                if t > 0 and -1e-6 <= v <= 1 + 1e-6:
                    best = min(best, t)
        return (X + best * c, Z + best * s)
    gs = sorted({*(k / n * TAU for k in range(n)), *(math.atan2(z - Z, x - X) % TAU for x, z in sued)})
    nord = [(12.75, 3.4), (12.9, 2.8), (12.9, -7.4), (18.0, -8.9), (18.6, -15.6), (34.8, -15.3), (34.3, -7.0), (32.1, -3.0), (31.2, 0.2), (30.0, 3.0), (29.9, 3.4)]
    for y, o, mat in ((4.12, 1, MOOS), (3.2, -1, BETON2)):
        W.deckel(on, mat, nord, y, o)
        for a, e in zip(gs, gs[1:] + [gs[0] + TAU]):
            i, j = (X + R * math.cos(a), Z + R * math.sin(a)), (X + R * math.cos(e), Z + R * math.sin(e))
            p, q = rand(a), rand(e)
            on(mat).face([(*i[:1], y, i[1]), (j[0], y, j[1]), (q[0], y, q[1]), (p[0], y, p[1])], (0, o, 0))
    for a, e in zip(kreis, kreis[1:] + kreis[:1]):
        m = ((a[0] + e[0]) / 2, (a[1] + e[1]) / 2)
        on(BETON).face([(a[0], 3.2, a[1]), (e[0], 3.2, e[1]), (e[0], 4.3, e[1]), (a[0], 4.3, a[1])], (X - m[0], 0, Z - m[1]))
        f = lambda p, q=1 + 0.22 / R: (X + (p[0] - X) * q, Z + (p[1] - Z) * q)
        on(BETON3).face([(a[0], 4.3, a[1]), (e[0], 4.3, e[1]), (f(e)[0], 4.3, f(e)[1]), (f(a)[0], 4.3, f(a)[1])], (0, 1, 0))
        on(BETON).face([(f(a)[0], 4.1, f(a)[1]), (f(e)[0], 4.1, f(e)[1]), (f(e)[0], 4.3, f(e)[1]), (f(a)[0], 4.3, f(a)[1])], (m[0] - X, 0, m[1] - Z))
    W.gesims(on, BETON, ring, [(-0.25, 4.1), (-0.25, 4.3), (0.0, 4.3), (0.06, 3.15), (-0.3, 3.15)])
    for u, w in ((6.0, Wand(on, OST[-1], OST[0])), (3.0, Wand(on, OST[11], OST[12])), (9.0, Wand(on, OST[10], OST[11]))):  # Wasserspeier mit Bund
        P = lambda a, y, o: w.P(a, y, o)
        w.bar(BETON2, u - 0.22, u + 0.22, 3.55, 3.95, 0, 0.9)
        on(BETON2).tube([P(u, 3.5, 0.72), P(u, 3.5, 0.9)], 0.17, seg=10)
    # Boden, Stützen, Glas
    boden = 0.32
    W.deckel(on, lit('klinker', 0x9a6a52), ring, boden)
    for a, e, y0 in ((OST[11], OST[12], -1.0), (OST[12], OST[0], -1.0), (OST[10], OST[11], -1.0)):
        Wand(on, a, e).q(BETON3, 0, math.dist(a, e), y0, boden)
    for x, z in ((13.6, 3.6), (12.6, 8.6), (11.2, 14.2), (10.6, 19.6), (16.6, 20.1), (21.2, 14.6), (25.2, 9.3), (28.0, 5.4), (21.0, 5.0), (24.6, 4.6), (20.9, 9.4)):
        b.quader(BETON, x - 0.2, x + 0.2, boden, 3.2, z - 0.2, z + 0.2)
    glas = Wand(on, (13.0, 3.5), (30.0, 3.5))
    scheiben(glas, 0, glas.L, boden, 3.2, 1.9, (boden + 2.3,))
    w = Wand(on, OST[-1], OST[0])
    scheiben(w, 0, w.L, boden, 3.2, 1.7, (boden + 2.3,), o=-0.35)
    for a, e in zip(ring, ring[1:] + ring[:1]):  # alte Mauer unter der Platte, oben Brüstung (Süden) oder Glas (Norden)
        w = Wand(on, a, e)
        m = w.P(w.L / 2, 0)
        if w.n[0] < -0.5 or w.L < 1 or (m[0] < 18.8 and m[2] < 0):
            continue
        offen = m[2] > 3.0
        ruine(w, -8.6, lambda u: 1.15 if offen else 0.7, 0.55, MAUER, 200 + int(m[0] * 3), zerfall=0.05, anzug=0.4, hoch=5, enden=(False, False), kappe=TRACHYT)
        basalt(w, 0.05, w.L - 0.05, -5.8, 0.9 if offen else 0.4, keim=int(m[0] * 5), dichte=0.45, reihe=0.5, o=0.02)
        if offen:
            gelaender(on, [w.P(0.1, 0, -0.27)[::2], w.P(w.L - 0.1, 0, -0.27)[::2]], lambda x, z: 1.1, 0.45, STAHL, 1.9)
        else:
            scheiben(w, 0, w.L, 0.7, 3.2, 1.9, (2.5,), o=-0.3)
    # Baum im Loch: niedrige Bank rundum, knorriger Stamm, breite Krone
    b.dreh(BETON, X, Z, [(1.25, boden), (1.25, boden + 0.45)], 20, False)
    on(lit('rasen', 0x5c4a35)).face([(X + 1.25 * math.cos(k / 20 * TAU), boden + 0.42, Z + 1.25 * math.sin(k / 20 * TAU)) for k in range(20)], (0, 1, 0))
    ST = lit('holz', 0x5a4c3c)
    on(ST).tube([(X, boden, Z), (X + 0.1, boden + 1.2, Z), (X + 0.04, boden + 2.3, Z + 0.1)], lambda t: 0.34 - 0.08 * t, 9)
    z = random.Random(8)
    for k in range(7):
        a = k / 7 * TAU + z.uniform(-0.3, 0.3)
        q, h = z.uniform(1.5, 2.9), z.uniform(5.0, 7.4)
        on(ST).tube([(X + 0.04, boden + 2.2, Z + 0.1), (X + q * 0.45 * math.cos(a), boden + 3.6, Z + q * 0.45 * math.sin(a)), (X + q * math.cos(a), h - 0.4, Z + q * math.sin(a))], lambda t: 0.16 - 0.12 * t, 6)
        Q.krone(on, X + q * math.cos(a), h, Z + q * math.sin(a), 1.7, 1.15, 300 + k, (0x4d7031, 0x5b8039, 0x3f5f2a), 170, 0.24)
    Q.krone(on, X, 7.6, Z, 2.0, 1.2, 311, (0x4d7031, 0x5b8039, 0x6a8f45), 220, 0.24)
    for k, (x, z0) in enumerate(((13.5, 14.0), (12.6, 17.6), (15.5, 18.0), (21.8, 11.4), (24.2, 7.0), (20.6, 6.6), (26.6, 5.0), (15.4, 5.8), (18.6, 16.6))):
        tisch(on, x, boden, z0, k * 0.7, r)


def eckturm(b):
    """Ruine des nordöstlichen Turms am Ende der Palaswand, höchster Punkt 13 m über dem Hof; dahinter ein Raum mit flachem Dach und die alte Sirene."""
    on = b.on
    w = Wand(on, (18.6, -16.2), (18.6, -4.4))  # Westwand (Außenseite nach Westen)
    w = Wand(on, (18.6, -4.4), (18.6, -16.2)) if w.n[0] > 0 else w
    h = lambda z: 13.2 if -9.6 < z < -6.0 else 11.2 if -6.0 <= z < -5.0 else 8.6 if z >= -5.0 else 9.8 + 0.35 * (-9.6 - z) * -0.6 if z > -13 else 8.9
    ruine(w, -1.2, lambda u: h(w.P(u, 0)[2]), 1.7, MAUER2, 61, zerfall=0.35, loch=[(u, y, 0.6, 0.9, False) for u, y in ((w.L * 0.72 if w.d[1] > 0 else w.L * 0.28, 7.2), (w.L * 0.7 if w.d[1] > 0 else w.L * 0.3, 10.4))], schritt=0.45)
    basalt(w, 0.1, w.L - 0.1, 4.4, 9.4, keim=71, dichte=0.6, reihe=0.44)
    w = Wand(on, (20.2, -6.6), (24.8, -7.2))
    ruine(w, 3.9, lambda u: 12.6 - 1.05 * u - 0.12 * u * u, 1.5, MAUER, 62, zerfall=0.4, schritt=0.42)
    basalt(w, 0.1, w.L - 0.1, 4.4, 8.4, keim=72, dichte=0.6, reihe=0.44)
    for a, e in (((24.8, -9.0), (24.9, -16.0)), ((24.9, -16.0), (18.6, -16.2))):
        w = Wand(on, a, e)
        ruine(w, -8.0 if w.n[2] < -0.5 else 3.9, lambda u: 9.6 + 0.25 * math.sin(u * 2.2), 0.7, MAUER, 63 + int(a[1]), zerfall=0.3)
        basalt(w, 0.1, w.L - 0.1, 4.3, 9.0, keim=int(-a[1]), dichte=0.55, reihe=0.46)
    b.quader(KIES, 20.2, 24.3, 9.2, 9.35, -15.6, -8.5)
    x, z = 19.4, -8.2
    on(0x74787b).tube([(x, 11.0, z), (x, 15.3, z)], 0.06, seg=8)
    b.dreh(0x5c6165, x, z, [(0.12, 15.2), (0.62, 15.32), (0.66, 15.4), (0.3, 15.62), (0.05, 15.75)], 14)


def hofmauern(b):
    """Südrand des Burghofs: niedrige Brüstung, der frei stehende Pfeiler mit geböschtem Fuß und die Palaswand mit dem leeren Fenster."""
    on = b.on
    w = Weg(on, [(8.9, 20.1), (4.0, 19.75), (-0.9, 19.55)][::-1])
    ruine(w, -4.2, lambda u: 6.75 - 0.5 * (u < 0.9) + 0.25 * math.sin(u * 1.3), 1.15, MAUER, 41, zerfall=0.28, anzug=0.55, hoch=4.6 + 0.9, loch=[(5.1, 3.65, 1.15, 5.0, False)], schritt=0.42)
    seite = Weg(on, [(8.9, 18.95), (4.0, 18.6), (-0.9, 18.4)])
    basalt(seite, 0.5, 9.3, 1.4, 6.3, lambda u, y: not (abs(u - 4.72) < 0.8 and y > 3.4), keim=43, dichte=0.72, reihe=0.42, o=0.02)
    basalt(w, 0.5, 9.3, 1.4, 6.3, lambda u, y: not (abs(u - 5.1) < 0.8 and y > 3.4), keim=44, dichte=0.72, reihe=0.42, o=0.02)
    for q, y in ((1.7, 2.35), (7.6, 2.5)):  # zugesetzte Balkenlöcher
        a = seite.P(q, y, 0.025)
        kiste(on, 0x2a2119, (0.5, 0.42, 0.06), a)
    # Pfeiler
    w = Weg(on, [(-15.9, 15.0), (-11.0, 17.3)])
    ruine(w, -4.6, lambda u: 9.1 - 0.35 * abs(u - 2.4), 1.25, MAUER2, 45, zerfall=0.35, anzug=1.25, hoch=6.4, schritt=0.42)
    rueck = Weg(on, [(-11.0 + 0.53, 17.3 - 1.13), (-15.9 + 0.53, 15.0 - 1.13)])
    for v, k in ((w, 46), (rueck, 47)):
        basalt(v, 0.15, v.L - 0.15, 2.0, 8.6, keim=k, dichte=0.85, reihe=0.42, o=0.015)
        for i in range(3):  # Gerüstlöcher
            kiste(on, 0x191511, (0.32, 0.34, 0.32), v.P(0.9 + i * 1.75, 3.6, -0.12))
    for pts, keim in (([(-22.75, 11.95), (-20.2, 13.0), (-16.1, 14.8)], 48), ([(-10.8, 17.4), (-7.6, 18.4), (-4.8, 18.9)], 49)):
        w = Weg(on, pts)
        ruine(w, -5.4, lambda u: 0.75 + hof(-10, 0), 0.5, MAUER, keim, zerfall=0.08, anzug=0.3, hoch=4)
        basalt(w, 0.1, w.L - 0.1, -3.0, 0.4, keim=keim, dichte=0.5, reihe=0.46)
        gelaender(on, [w.P(s + 0.05 if s < 1 else s - 0.05, 0, -0.25)[::2] for s in w.s], lambda x, z: 0.6, 0.5, STAHL, 1.9)


def hofleben(b):
    """Schirme, Tische, Buchskübel und Laternen im Burghof."""
    on = b.on
    for k, (x, z, w) in enumerate(((6.7, -2.1, 0.1), (7.0, 1.3, 0.05), (6.9, 4.2, 0.0), (5.6, 6.6, -0.5), (7.6, 11.2, 0.05), (6.8, 13.9, 0.0))):
        y = hof(x, z)
        dachschirm(on, x, y, z, 1.62, 0xeeebe2, 4, w + math.pi / 4)
        tisch(on, x + 0.05, y, z + 0.75, w, r)
    P = Wand(on, (-10.1, -13.3), (12.9, -7.4))
    for u in (0.8, 4.4, 5.6, 9.2, 10.4, 14.4, 15.4, 19.3):
        x, _, z = P.P(u, 0, 0.75)
        y = hof(x, z) if x > -6 else lerp(-1.9, -0.1, max(0.0, (x + 10) / 4))
        b.dreh(0x5a5c5e if int(u) % 2 else 0xa9603c, x, z, [(0.22, y), (0.3, y + 0.45), (0.3, y + 0.5)], 10)
        if int(u) % 3:
            Q.busch(on, x, y + 0.88, z, 0.4, 0.42, 0.4, int(u * 9), (0x3f5f2a, 0x4d7031, 0x35522a), 0.8, 0.1)
        else:
            Q.saeule(on, x, y + 0.45, z, 1.3, 0.3, int(u * 7))
    for x, z in ((-13.5, 9.4), (-6.2, 13.6)):
        on(STAHL).tube([(x, -0.2, z), (x, 3.3, z)], 0.05, seg=7)
        b.dreh(L, x, z, [(0.1, 3.3), (0.19, 3.45), (0.19, 3.75), (0.06, 3.85)], 10)
    for u in (5.0, 9.8, 14.8, 19.4):  # Wandleuchten am Palas
        x, _, z = P.P(u, 0, 0.22)
        kiste(on, STAHL, (0.12, 0.34, 0.12), (x, 3.72, z))
        kiste(on, L, (0.17, 0.26, 0.17), (x, 3.45, z))
    # Bronzemodell der Burg auf Steinsockel
    b.quader(lit('fels', 0xa39c8f), -11.1, -9.7, -0.3, 0.75, 6.2, 7.2)
    kiste(on, 0x3a342d, (1.3, 0.05, 0.9), (-10.4, 0.79, 6.7))
    b.dreh(0x3a342d, -10.5, 6.6, [(0.26, 0.81), (0.24, 0.98), (0.1, 0.99), (0.06, 1.0), (0.055, 1.28), (0.0, 1.29)], 9)


def godesburg():
    b = Bau()
    bergfried(b), palas(b), westfluegel(b), terrassenhalle(b), eckturm(b), hofmauern(b), hofleben(b)
    return b.t.skins
